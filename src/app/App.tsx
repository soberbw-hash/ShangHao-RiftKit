import { useEffect, useRef } from "react";
import { applyThemeToDocument } from "@/design-system/tokens";
import { AppShell } from "@/layouts/AppShell";
import { AutomationConfigPage } from "@/pages/AutomationConfigPage";
import { ProphetPage } from "@/pages/ProphetPage";
import { EncyclopediaWorkspace } from "@/pages/workspaces/EncyclopediaWorkspace";
import { RecordsWorkspace } from "@/pages/workspaces/RecordsWorkspace";
import { SettingsWorkspace } from "@/pages/workspaces/SettingsWorkspace";
import { ClientWorkspace } from "@/pages/workspaces/ClientWorkspace";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { buildTidyLobbyReport } from "@/features/prophet/chatReportFormatter";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const App = () => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const clientPhase = useAppStore((s) => s.clientStatus.phase);
  const customClientPath = useAppStore((s) => s.customClientPath);
  const activeAccount = useAppStore(getActiveAccount);
  const prophetConfig = activeAccount.prophetConfig;
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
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
    // 启动时把前端的关闭行为同步给 Rust，避免「点 X」与「任务栏关闭窗口」两套逻辑不一致
    if (!isTauriRuntime()) return;
    void desktopBridge.setCloseBehavior(closeBehavior);
  }, [closeBehavior]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void desktopBridge.syncAutomationRules({
      autoAccept: prophetConfig.autoAccept,
      autoPick: prophetConfig.autoPick,
      autoBan: prophetConfig.autoBan,
      pickCandidates: prophetConfig.autoPickPriorityIds,
      banCandidates: prophetConfig.autoBanPriorityIds,
      aramWishlist: prophetConfig.aramWishlist,
      aramAutoGrab: prophetConfig.aramAutoGrab,
      aramSwapDelayMs: prophetConfig.aramSwapDelayMs,
    });
  }, [prophetConfig]);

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

  const autoSentKeyRef = useRef<string | null>(null);

  // 自动发战报：进入选人且队员数据到齐后发一次（同一批阵容不重复发）
  useEffect(() => {
    if (!isTauriRuntime() || !prophetConfig.autoSendLobbyMsg) return;
    if (clientPhase !== "champ-select" || liveLobbySlots.length === 0) return;

    const key = liveLobbySlots
      .map((slot) => slot.displayName ?? slot.slotId ?? "")
      .join("|");
    if (!key || autoSentKeyRef.current === key) return;

    const slots = liveLobbySlots.map((slot) => ({
      slot,
      agg: aggregatePlayerScore(slot.matches, activeAccount.horseTiers),
    }));

    // 没勾选任何档位时，默认按全部档位发送（此前空集合会把所有人过滤掉，导致一条都发不出去）
    const allowedTierIds =
      prophetConfig.sendTierIds.length > 0
        ? new Set(prophetConfig.sendTierIds)
        : new Set(activeAccount.horseTiers.map((tier) => tier.id));

    const lines = buildTidyLobbyReport(slots, {
      allowedTierIds,
      includeSelf: prophetConfig.includeSelfHorse,
      teamScope: "blue",
    });

    if (lines.length <= 1) {
      // 只解析出表头说明没有可发送的玩家：提示一次，不反复刷
      autoSentKeyRef.current = key;
      useAppStore.getState().pushToast({
        tone: "warning",
        title: "战报内容为空，未发送",
        detail: "当前没有可统计的己方队员（或所有档位被过滤），请检查网络与队友数据。",
      });
      return;
    }

    // 只有真正发出去才记为"本局已发"，失败时下次刷新还能重试
    autoSentKeyRef.current = key;
    void desktopBridge.sendLcuLobbyChat(lines).then((res) => {
      if (!res.ok) autoSentKeyRef.current = null;
      useAppStore.getState().pushToast({
        tone: res.ok ? "success" : "warning",
        title: res.ok ? "已自动发送战力战报到选人界面" : "自动发战报未成功",
        detail: res.ok ? undefined : res.message,
      });
    });
  }, [activeAccount.horseTiers, clientPhase, liveLobbySlots, prophetConfig]);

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
      case "client":
        return <ClientWorkspace />;
      case "settings":
        return <SettingsWorkspace />;
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
};
