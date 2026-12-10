import { useEffect, useRef } from "react";
import { applyThemeToDocument } from "@/design-system/tokens";
import { GlobalSearch } from "@/components/GlobalSearch";
import { AppShell } from "@/layouts/AppShell";
import { AutomationConfigPage } from "@/pages/AutomationConfigPage";
import { ProphetPage } from "@/pages/ProphetPage";
import { EncyclopediaWorkspace } from "@/pages/workspaces/EncyclopediaWorkspace";
import { RecordsWorkspace } from "@/pages/workspaces/RecordsWorkspace";
import { SettingsWorkspace } from "@/pages/workspaces/SettingsWorkspace";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import { buildAutoBroadcastLines } from "@/features/prophet/autoBroadcast";

export const App = () => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const clientPhase = useAppStore((s) => s.clientStatus.phase);
  const sessionId = useAppStore((s) => s.sessionId);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
  const customClientPath = useAppStore((s) => s.customClientPath);
  const activeAccount = useAppStore(getActiveAccount);
  const prophetConfig = activeAccount.prophetConfig;
  const autoOpenOverview = prophetConfig.autoOpenOverview;
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshMatches = useAppStore((s) => s.refreshMatches);
  const syncSelfMatches = useAppStore((s) => s.syncSelfMatches);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const refreshFriendsLive = useAppStore((s) => s.refreshFriendsLive);
  const loadPlayerNotes = useAppStore((s) => s.loadPlayerNotes);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  useEffect(() => {
    applyThemeToDocument(themeMode, "dark", accentHex, glassOpacity);
  }, [accentHex, glassOpacity, themeMode]);

  useEffect(() => {
    // 仅开发环境：?demoLobby=1 注入一局假数据，便于检查选人页布局
    if (!import.meta.env.DEV) return;
    if (!new URLSearchParams(window.location.search).has("demoLobby")) return;
    void import("@/dev/demoLobby").then((m) => m.seedDemoLobby());
  }, []);

  useEffect(() => {
    // 启动时把前端的关闭行为同步给 Rust，避免「点 X」与「任务栏关闭窗口」两套逻辑不一致
    if (!isTauriRuntime()) return;
    void desktopBridge.setCloseBehavior(closeBehavior);
  }, [closeBehavior]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void desktopBridge.syncAutomationRules({
      autoAccept: prophetConfig.autoAccept,
      autoChatEnabled: prophetConfig.autoSendLobbyMsg,
      autoPick: prophetConfig.autoPick,
      autoBan: prophetConfig.autoBan,
      pickCandidates: prophetConfig.autoPickPriorityIds,
      banCandidates: prophetConfig.autoBanPriorityIds,
      aramWishlist: prophetConfig.aramWishlist,
      aramAutoGrab: prophetConfig.aramAutoGrab,
      aramSwapDelayMs: prophetConfig.aramSwapDelayMs,
    });
  }, [prophetConfig]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    // 选人阶段把当前战报交给 Rust：后台只在进入选人时发一次，前端不直接发聊天
    const selfTeam = liveLobbySlots.find((s) => s.isSelf)?.team ?? "blue";
    const teamSize = liveLobbySlots.filter((s) => s.team === selfTeam).length;
    // 人没齐时先不推：否则会把「只有两个人」的半份战报发出去，且本局不会再补发
    if (teamSize < 5) {
      void desktopBridge.setAutoBroadcast([]);
      return;
    }
    const lines = buildAutoBroadcastLines(liveLobbySlots, {
      horseTiers: activeAccount.horseTiers,
      includeSelf: prophetConfig.includeSelfHorse,
    });
    void desktopBridge.setAutoBroadcast(lines);
  }, [liveLobbySlots, activeAccount.horseTiers, prophetConfig.includeSelfHorse]);

  // 初始化：先订阅状态事件，再拉一次快照。版本号会丢弃初始化期间乱序到达的事件。
  useEffect(() => {
    if (!isTauriRuntime()) {
      void refreshClientStatus();
      void refreshMatches();
      return;
    }
    let disposed = false;
    let unlisten: (() => void) | null = null;

    void (async () => {
      await desktopBridge.setClientPath(useAppStore.getState().customClientPath || null);
      if (disposed) return;
      unlisten = await desktopBridge.onGameState((snapshot) => {
        useAppStore.getState().applyGameState(snapshot);
      });
      await useAppStore.getState().refreshClientStatus();
      void refreshMatches();
      void loadPlayerNotes();
      void refreshFriendsLive();
    })();

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [loadPlayerNotes, refreshClientStatus, refreshFriendsLive, refreshMatches]);

  // 自定义客户端路径变化：交给状态中心并立即重探
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void desktopBridge.setClientPath(customClientPath || null).then(() => {
      void useAppStore.getState().requestClientRefresh();
    });
  }, [customClientPath]);

  // 只在阶段切换 / 窗口可见时按需拉取，不再定时轮询
  useEffect(() => {
    if (!isTauriRuntime() || document.hidden) return;
    if (clientPhase === "champ-select" || clientPhase === "loading" || clientPhase === "in-game") {
      void refreshLiveLobbyScout();
    }
    if (clientPhase === "lobby" || clientPhase === "matchmaking" || clientPhase === "champ-select") {
      void refreshFriendsLive();
    }
    if (clientPhase === "lobby" || clientPhase === "post-game") {
      void syncSelfMatches();
    }
  }, [clientPhase, refreshFriendsLive, refreshLiveLobbyScout, syncSelfMatches]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (autoOpenOverview && clientPhase === "champ-select") {
      setPrimaryAndTab("prophet");
      void desktopBridge.toggleOverlayWindow(true);
    }
  }, [autoOpenOverview, clientPhase, setPrimaryAndTab]);

  useEffect(() => {
    const root = document.documentElement;
    if (clientPhase === "in-game") {
      root.classList.add("is-low-power-mode");
    } else {
      root.classList.remove("is-low-power-mode");
    }
    const onVisibility = () => {
      root.classList.toggle("is-window-hidden", document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [clientPhase]);


  // 宿主协议的真实落到界面：openPage / setTheme 会推这两个事件，
  // 没有监听时宿主那边「成功」了却什么都不会发生——那等于假成功。
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    void (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      const offNavigate = await listen<{ pageId: string }>("riftkit://navigate", (event) => {
        const pageId = event.payload?.pageId;
        if (!pageId) return;
        // 宿主传来的 pageId 已由 Rust 侧白名单校验，这里只做类型收窄
        useAppStore.getState().navigate(pageId as NavPageId);
      });
      const offTheme = await listen<{ theme: "light" | "dark" | "system"; accent: string | null }>(
        "riftkit://theme",
        (event) => {
          const { theme, accent } = event.payload ?? {};
          if (!theme) return;
          useAppStore.getState().setThemeConfig({
            themeMode: theme,
            ...(accent ? { accentHex: accent } : {}),
          });
        },
      );

      if (disposed) {
        offNavigate();
        offTheme();
        return;
      }
      unlisteners.push(offNavigate, offTheme);
    })();

    return () => {
      disposed = true;
      unlisteners.forEach((off) => off());
    };
  }, []);

  // 进入选人后记录一次同队玩家（本机存档，供「开黑档案」使用；不发网络）
  const recordedSessionRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (clientPhase !== "champ-select" || liveLobbySlots.length === 0) return;
    if (recordedSessionRef.current === sessionId) return;
    recordedSessionRef.current = sessionId;
    const mates = liveLobbySlots
      .filter((slot) => !slot.isSelf && (slot.puuid ?? "") !== "")
      .map((slot) => ({
        puuid: slot.puuid as string,
        displayName: slot.displayName,
        championId: slot.championId,
      }));
    void desktopBridge.recordTeammates(mates);
  }, [clientPhase, liveLobbySlots, sessionId]);

  const renderPage = () => {
    switch (activePrimaryNav) {
      case "prophet":
        return <ProphetPage />;
      case "autoRules":
        return <AutomationConfigPage />;
      case "records":
        return <RecordsWorkspace />;
      case "library":
        return <EncyclopediaWorkspace />;
      case "settings":
        return <SettingsWorkspace />;
    }
  };

  return (
    <AppShell>
      <GlobalSearch />
      {renderPage()}
    </AppShell>
  );
};
