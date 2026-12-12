import { useEffect, useRef } from "react";
import { applyThemeToDocument } from "@/design-system/tokens";
import { GlobalSearch } from "@/components/GlobalSearch";
import { FirstRunGuide } from "@/features/onboarding/FirstRunGuide";
import { AppShell } from "@/layouts/AppShell";
import { AutomationConfigPage } from "@/pages/AutomationConfigPage";
import { ProphetPage } from "@/pages/ProphetPage";
import { EncyclopediaWorkspace } from "@/pages/workspaces/EncyclopediaWorkspace";
import { RecordsWorkspace } from "@/pages/workspaces/RecordsWorkspace";
import { SettingsWorkspace } from "@/pages/workspaces/SettingsWorkspace";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { onConfigChange } from "@/services/configStore";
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
  const refreshFriendsLive = useAppStore((s) => s.refreshFriendsLive);
  const loadPlayerNotes = useAppStore((s) => s.loadPlayerNotes);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  const hostTheme = useAppStore((s) => s.hostContext?.theme);

  useEffect(() => {
    applyThemeToDocument(themeMode, hostTheme ?? "dark", accentHex, glassOpacity);
    // 主题通过「共享配置」通道广播（setThemeConfig 里写入 Rust 真源）
  }, [accentHex, glassOpacity, themeMode, hostTheme]);

  useEffect(() => {
    // 启动时把前端的关闭行为同步给 Rust，避免「点 X」与「任务栏关闭窗口」两套逻辑不一致
    if (!isTauriRuntime()) return;
    void desktopBridge.setCloseBehavior(closeBehavior);
  }, [closeBehavior]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    // 候选列表历史上分两套字段：新的 autoPickPriorityIds 数组，和旧的单个
    // autoPickChampionId。只认数组的话，老配置里设过英雄也会被当成「没选人」，
    // 后台拿到空数组就静默不动作——表现为「开关开了但不选人」。
    const pickList = (isBan: boolean): number[] => {
      const arr = isBan ? prophetConfig.autoBanPriorityIds : prophetConfig.autoPickPriorityIds;
      const single = isBan ? prophetConfig.autoBanChampionId : prophetConfig.autoPickChampionId;
      const merged = [...(arr ?? []), single ?? 0].filter((id) => Number.isFinite(id) && id > 0);
      return Array.from(new Set(merged));
    };
    void desktopBridge.syncAutomationRules({
      autoAccept: prophetConfig.autoAccept,
      autoChatEnabled: prophetConfig.autoSendLobbyMsg,
      autoPick: prophetConfig.autoPick,
      autoBan: prophetConfig.autoBan,
      pickCandidates: pickList(false),
      banCandidates: pickList(true),
      aramWishlist: prophetConfig.aramWishlist,
      aramAutoGrab: prophetConfig.aramAutoGrab,
      aramSwapDelayMs: prophetConfig.aramSwapDelayMs,
      // 播报需要队友数据；只要其中一个开关打开就拉取，交由 Rust 统一判断
      scoutRankLookup: Boolean(
        prophetConfig.rankLookupEnabled || prophetConfig.autoSendLobbyMsg,
      ),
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
    let lobbyUnlisten: (() => void) | null = null;
    let configUnlisten: (() => void) | null = null;

    void (async () => {
      await desktopBridge.setClientPath(useAppStore.getState().customClientPath || null);
      if (disposed) return;
      unlisten = await desktopBridge.onGameState((snapshot) => {
        useAppStore.getState().applyGameState(snapshot);
      });
      // 先从 Rust 真源载入主题与账号配置，再订阅其它窗口的变更
      await useAppStore.getState().hydrateSharedConfig();
      configUnlisten = await onConfigChange((key, value) => {
        useAppStore.getState().applySharedConfig(key, value);
      });
      // 双方阵容由 Rust 集中探测后广播，主窗口只消费
      lobbyUnlisten = await desktopBridge.onLobbySlots((payload) => {
        useAppStore.getState().applyLobbySlotsEvent(payload);
      });
      // 首屏必须强制探测一次：状态服务的事件可能在前端订阅之前就发完了，
      // 之后状态不变不会再推，只读内存快照会一直停在初始「待机」。
      await useAppStore.getState().requestClientRefresh();
      void refreshMatches();
      void loadPlayerNotes();
      void refreshFriendsLive();
    })();

    return () => {
      disposed = true;
      unlisten?.();
      lobbyUnlisten?.();
      configUnlisten?.();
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
    // 双方阵容由 Rust 状态中心集中探测并广播，这里不再单独查一次 LCU
    if (clientPhase === "lobby" || clientPhase === "matchmaking" || clientPhase === "champ-select") {
      void refreshFriendsLive();
    }
    if (clientPhase === "lobby") {
      void syncSelfMatches();
    }
    // 结算后必须绕过 120 秒缓存，否则刚打完那场要等两分钟才看得到
    if (clientPhase === "post-game") {
      void syncSelfMatches({ force: true });
    }
  }, [clientPhase, refreshFriendsLive, syncSelfMatches]);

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

  // 进入选人后记录同队玩家（本机存档，供「开黑档案」使用；不发网络）
  //
  // 两个关键点：
  // 1. 去重键必须是「这一场选人」的会话标识，不能用客户端代次——
  //    同一个客户端连打十场，代次不变，会导致只有第一场被记录；
  // 2. 必须按队伍字段确认是己方，不能只排除自己（否则敌方会混进同队档案）。
  const recordedSessionRef = useRef<string | null>(null);
  const lobbySessionId = useAppStore((s) => s.clientStatus.lobbySessionId ?? null);
  const accountPuuid = useAppStore((s) => s.clientStatus.puuid ?? null);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (clientPhase !== "champ-select" || liveLobbySlots.length === 0) return;
    const me = liveLobbySlots.find((slot) => slot.isSelf);
    // 连自己在哪一队都确认不了，就不记录，避免把敌方写进同队档案
    if (!me) return;
    const sessionKey = lobbySessionId ?? `live-${clientPhase}-${sessionId}`;
    if (recordedSessionRef.current === sessionKey) return;
    recordedSessionRef.current = sessionKey;
    const mates = liveLobbySlots
      .filter(
        (slot) =>
          !slot.isSelf && slot.team === me.team && (slot.puuid ?? "") !== "",
      )
      .map((slot) => ({
        puuid: slot.puuid as string,
        displayName: slot.displayName,
        championId: slot.championId,
        team: slot.team,
      }));
    if (mates.length === 0) return;
    void desktopBridge.recordTeammates({
      accountPuuid: accountPuuid ?? "",
      matchKey: sessionKey,
      selfTeam: me.team,
      entries: mates,
    });
  }, [clientPhase, liveLobbySlots, lobbySessionId, sessionId, accountPuuid]);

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
      <FirstRunGuide />
      {renderPage()}
    </AppShell>
  );
};
