import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { ChampionPicker } from "@/components/ChampionPicker";
import {
  AugmentCrest,
  ChampionAvatar,
  ItemIcon,
  RankCrestBadge,
  RuneBadge,
} from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { BrandMark, Button, IconButton, SegmentedControl, StatusPill, ToastStack } from "@/design-system/components";
import { applyThemeToDocument } from "@/design-system/tokens";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "@/features/prophet/chatReportFormatter";
import { DraftAssistPanel } from "@/features/prophet/DraftAssistPanel";
import { applyPremadeAnnotations } from "@/features/prophet/premadeDetector";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { onConfigChange } from "@/services/configStore";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

/** 折叠态高度：与顶栏一致，收起后只剩一条工具栏 */
const COLLAPSED_HEIGHT = 44;
/** 窗口几何记忆键：位置/尺寸都按逻辑像素存 */
const GEOMETRY_KEY = "riftkit-overlay-geometry-v1";

interface OverlayGeometry {
  /** 展开态尺寸：折叠不得覆盖它 */
  width: number;
  height: number;
  x: number;
  y: number;
  /** 记录当时的显示器名，插拔后据此判断原屏是否还在 */
  monitor?: string | null;
}

const DEFAULT_EXPANDED = { width: 370, height: 620 };
/** 任务栏/边框预留：Windows 工作区高度通常是屏幕高度减去一条任务栏 */
const WORK_AREA_MARGIN = 48;

export const OverlayWindow = () => {
  const [tab, setTab] = useState<"team" | "draft" | "augments" | "build">("team");
  const [augMode, setAugMode] = useState<"海克斯大乱斗" | "斗魂竞技场">("海克斯大乱斗");
  const [collapsed, setCollapsed] = useState(false);
  const [selectedChampId, setSelectedChampId] = useState<number>(103);
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  /** 记住展开时的尺寸，收起再展开不会丢失用户手动调整过的大小 */
  const expandedSizeRef = useRef({ width: 370, height: 620 });

  const clientStatus = useAppStore((s) => s.clientStatus);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
  const hostContext = useAppStore((s) => s.hostContext);
  const toasts = useAppStore((s) => s.toasts);
  const account = useAppStore(getActiveAccount);

  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const pushToast = useAppStore((s) => s.pushToast);

  // 主题与主窗口同源：读同一份 store 配置，再跟随 Rust 广播的实时变化
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const hostContextTheme = useAppStore((s) => s.hostContext?.theme);

  useEffect(() => {
    applyThemeToDocument(themeMode, hostContextTheme, accentHex, glassOpacity);
  }, [themeMode, hostContextTheme, accentHex, glassOpacity]);

  // 主题与账号配置统一来自 Rust 真源：先载入，再跟随广播
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void (async () => {
      await useAppStore.getState().hydrateSharedConfig();
      unlisten = await onConfigChange((key, value) => {
        useAppStore.getState().applySharedConfig(key, value);
      });
      if (disposed) unlisten?.();
    })();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // 位置与尺寸记忆：按真实显示器位置计算边界（副屏可能在主屏左侧/上方，坐标为负）
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let saveTimer: number | null = null;
    const unlisteners: Array<() => void> = [];

    void (async () => {
      const { getCurrentWindow, LogicalSize, LogicalPosition, availableMonitors } = await import(
        "@tauri-apps/api/window"
      );
      const win = getCurrentWindow();

      const monitors = await availableMonitors().catch(() => []);
      const rectOf = (m: (typeof monitors)[number]) => {
        const scale = m.scaleFactor || 1;
        const w = m.size.width / scale;
        const h = m.size.height / scale;
        // position 可能是负值（副屏在左/上方），不能 clamp 到 0
        const x = m.position.x / scale;
        const y = m.position.y / scale;
        return { x, y, w, h, name: m.name ?? null };
      };
      const rects = monitors.map(rectOf);

      /** 找出包含该坐标的显示器；找不到就退回第一块（主屏） */
      const monitorFor = (x: number, y: number, name?: string | null) => {
        const byName = name ? rects.find((r) => r.name === name) : undefined;
        if (byName) return byName;
        const contains = rects.find(
          (r) => x >= r.x - 1 && x < r.x + r.w && y >= r.y - 1 && y < r.y + r.h,
        );
        return contains ?? rects[0] ?? null;
      };

      const clampTo = (geo: OverlayGeometry): OverlayGeometry => {
        const target = monitorFor(geo.x, geo.y, geo.monitor);
        if (!target) return geo;
        const maxW = Math.max(300, target.w - 16);
        const maxH = Math.max(COLLAPSED_HEIGHT, target.h - WORK_AREA_MARGIN);
        const width = Math.round(Math.min(Math.max(300, geo.width), maxW));
        const height = Math.round(Math.min(Math.max(COLLAPSED_HEIGHT, geo.height), maxH));
        // 边界以显示器自身原点为基准，负坐标同样成立
        const x = Math.round(Math.min(Math.max(target.x + 4, geo.x), target.x + target.w - width - 4));
        const y = Math.round(Math.min(Math.max(target.y + 4, geo.y), target.y + target.h - height - 8));
        return { width, height, x, y, monitor: target.name };
      };

      let saved: OverlayGeometry | null = null;
      try {
        const raw = localStorage.getItem(GEOMETRY_KEY);
        if (raw) saved = JSON.parse(raw) as OverlayGeometry;
      } catch {
        saved = null;
      }

      if (saved && Number.isFinite(saved.width) && Number.isFinite(saved.height)) {
        // 只恢复「展开态」尺寸；折叠态的窄条不会写回这里
        const expanded = {
          width: saved.width || DEFAULT_EXPANDED.width,
          height: Math.max(200, saved.height || DEFAULT_EXPANDED.height),
          x: saved.x,
          y: saved.y,
          monitor: saved.monitor ?? null,
        };
        const geo = clampTo(expanded);
        expandedSizeRef.current = { width: geo.width, height: geo.height };
        await win.setSize(new LogicalSize(geo.width, geo.height)).catch(() => {});
        await win.setPosition(new LogicalPosition(geo.x, geo.y)).catch(() => {});
      }

      const persist = () => {
        if (saveTimer) window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          void (async () => {
            const size = await win.innerSize().catch(() => null);
            const pos = await win.outerPosition().catch(() => null);
            const scale = await win.scaleFactor().catch(() => 1);
            if (!size || !pos) return;
            const logical = { w: Math.round(size.width / scale), h: Math.round(size.height / scale) };
            const x = Math.round(pos.x / scale);
            const y = Math.round(pos.y / scale);
            // 折叠时只更新位置，保留上一次真实的展开尺寸
            if (logical.h <= COLLAPSED_HEIGHT + 8) {
              try {
                const prev = JSON.parse(
                  localStorage.getItem(GEOMETRY_KEY) ?? "null",
                ) as OverlayGeometry | null;
                const keep = prev && prev.width && prev.height
                  ? prev
                  : { ...expandedSizeRef.current, x, y, monitor: null };
                localStorage.setItem(
                  GEOMETRY_KEY,
                  JSON.stringify({ ...keep, x, y, monitor: monitorFor(x, y, keep.monitor)?.name ?? null }),
                );
              } catch {
                // 忽略存储异常
              }
              return;
            }
            expandedSizeRef.current = { width: logical.w, height: logical.h };
            const geo: OverlayGeometry = {
              width: logical.w,
              height: logical.h,
              x,
              y,
              monitor: monitorFor(x, y, null)?.name ?? null,
            };
            try {
              localStorage.setItem(GEOMETRY_KEY, JSON.stringify(geo));
            } catch {
              // 存储不可用时忽略：下次仍用默认位置
            }
          })();
        }, 400);
      };

      const onSize = await win.onResized(() => persist());
      const onMove = await win.onMoved(() => persist());
      unlisteners.push(onSize, onMove);
      if (disposed) {
        unlisteners.forEach((off) => off());
        unlisteners.length = 0;
      }
    })();

    return () => {
      disposed = true;
      if (saveTimer) window.clearTimeout(saveTimer);
      // 正常卸载同样要摘掉监听，否则多次开关会叠加重复回调
      unlisteners.forEach((off) => off());
      unlisteners.length = 0;
    };
  }, []);

  // 订阅 Rust 状态中心：悬浮窗不再独立轮询 LCU
  useEffect(() => {
    if (!isTauriRuntime()) {
      void refreshClientStatus();
      return;
    }
    let disposed = false;
    let unlisten: (() => void) | null = null;
    let lobbyUnlisten: (() => void) | null = null;
    void (async () => {
      unlisten = await desktopBridge.onGameState((snapshot) => {
        useAppStore.getState().applyGameState(snapshot);
      });
      lobbyUnlisten = await desktopBridge.onLobbySlots((payload) => {
        useAppStore.getState().applyLobbySlotsEvent(payload);
      });
      if (disposed) {
        unlisten?.();
        lobbyUnlisten?.();
        return;
      }
      await useAppStore.getState().refreshClientStatus();
      // 先渲染 Rust 缓存的阵容，再等事件增量，避免刚打开时空白
      const cached = await desktopBridge.getCachedLobbySlots();
      if (!disposed && cached.length > 0) {
        useAppStore.getState().setLiveLobbySlots(cached);
      }
    })();
    return () => {
      disposed = true;
      unlisten?.();
      lobbyUnlisten?.();
    };
  }, [refreshClientStatus]);

  // 阶段切换只补一次缓存快照；真正的探测由 Rust 集中完成
  useEffect(() => {
    if (!isTauriRuntime() || document.hidden) return;
    if (["champ-select", "loading", "in-game", "post-game"].includes(clientStatus.phase)) {
      void desktopBridge.getCachedLobbySlots().then((slots) => {
        if (slots.length > 0) useAppStore.getState().setLiveLobbySlots(slots);
      });
    }
  }, [clientStatus.phase]);

  // 悬浮窗被重新呼出时，若还停在收起状态就自动展开，避免只看到一条窄条
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const onVisibility = () => {
      if (document.hidden) return;
      setCollapsed(false);
      // 呼出时补一次数据，避免长时间隐藏后显示旧内容
      void useAppStore.getState().refreshClientStatus();
      void desktopBridge.getCachedLobbySlots().then((slots) => {
        if (slots.length > 0) useAppStore.getState().setLiveLobbySlots(slots);
      });
      void (async () => {
        const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        const size = await win.innerSize();
        const scale = await win.scaleFactor();
        if (size.height / scale < 100) {
          await win.setSize(new LogicalSize(expandedSizeRef.current.width, expandedSizeRef.current.height));
        }
      })();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // 选人阶段自动同步自己锁定的英雄与对局模式
  useEffect(() => {
    if (clientStatus.currentChampionId && clientStatus.currentChampionId > 0) {
      setSelectedChampId(clientStatus.currentChampionId);
    }
    if (clientStatus.currentQueueId === 1700) {
      setAugMode("斗魂竞技场");
    } else if (clientStatus.currentQueueId === 450 || clientStatus.currentQueueId === 2400) {
      setAugMode("海克斯大乱斗");
    }
  }, [clientStatus.currentChampionId, clientStatus.currentQueueId]);

  // 进选人自动切到抢英雄页；只在阶段变化时触发，不覆盖用户之后再点的页签
  useEffect(() => {
    if (clientStatus.phase === "champ-select") setTab("draft");
  }, [clientStatus.phase]);

  const activeLobby = ["champ-select", "loading", "in-game", "post-game"].includes(clientStatus.phase);
  const rawSlots = activeLobby ? liveLobbySlots : [];
  const hostMembers = useMemo(
    () => (hostContext.connected ? hostContext.members.map((m) => m.nickname) : []),
    [hostContext.connected, hostContext.members],
  );
  const selfTeam = rawSlots.find((s) => s.isSelf)?.team ?? "blue";
  const computedSlots = useMemo<ComputedScoutSlot[]>(() => {
    const annotated = applyPremadeAnnotations(rawSlots, hostMembers);
    return annotated
      .filter((s) => s.team === selfTeam)
      .map((slot) => ({ slot, agg: aggregatePlayerScore(slot.matches, account.horseTiers) }));
  }, [account.horseTiers, hostMembers, rawSlots, selfTeam]);

  /** 敌方 5 人：同样算分，只是不做语音队友标注 */
  const enemySlots = useMemo<ComputedScoutSlot[]>(() => {
    return rawSlots
      .filter((s) => s.team !== selfTeam)
      .map((slot) => ({ slot, agg: aggregatePlayerScore(slot.matches, account.horseTiers) }));
  }, [account.horseTiers, rawSlots, selfTeam]);

  const inspectedSlot =
    [...computedSlots, ...enemySlots].find((x) => x.slot.slotId === inspectSlotId) ?? null;
  const augRec = useMemo(
    () => recommendAugmentsForChampion(selectedChampId, augMode),
    [augMode, selectedChampId],
  );
  const champMeta = useMemo(
    () => CHAMPIONS_DB.find((c) => c.id === selectedChampId) ?? CHAMPIONS_DB[0],
    [selectedChampId],
  );

  const toggleCollapse = async () => {
    const next = !collapsed;
    setCollapsed(next);
    if (!isTauriRuntime()) return;
    const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    if (next) {
      // 收起前记录当前展开尺寸（用户可能手动拖过）
      const size = await win.innerSize();
      const scale = await win.scaleFactor();
      const width = Math.max(280, Math.round(size.width / scale));
      const height = Math.round(size.height / scale);
      if (height > 100) expandedSizeRef.current = { width, height };
      await win.setSize(new LogicalSize(expandedSizeRef.current.width, COLLAPSED_HEIGHT));
    } else {
      await win.setSize(
        new LogicalSize(expandedSizeRef.current.width, expandedSizeRef.current.height),
      );
    }
  };

  const hideOverlay = async () => {
    if (isTauriRuntime()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().hide();
      pushToast({ tone: "info", title: "悬浮窗已隐藏", detail: "可从托盘图标或主界面顶部按钮重新呼出" });
    }
  };

  const sendReport = async () => {
    const lines = buildTidyLobbyReport(computedSlots, {
      allowedTierIds: new Set(account.prophetConfig.sendTierIds),
      includeSelf: account.prophetConfig.includeSelfHorse,
      teamScope: "blue",
    });
    if (lines.length === 0) {
      pushToast({ tone: "warning", title: "暂无可发送队友简报" });
      return;
    }
    if (!activeLobby) {
      void navigator.clipboard?.writeText(lines.join("\n"));
      pushToast({ tone: "info", title: "未进入选人房间，已复制到剪贴板" });
      return;
    }
    const res = await desktopBridge.sendLcuLobbyChat(lines);
    pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[#0f1115]/95 text-[var(--sg-ink-0)]">
      {/* 顶栏（可拖动） */}
      <header
        data-tauri-drag-region
        className="drag-region flex h-[44px] shrink-0 items-center justify-between gap-2 border-b border-[var(--sg-divider)] bg-[var(--sg-sidebar,#191a1e)] px-3"
      >
        <div data-tauri-drag-region className="flex min-w-0 items-center gap-2">
          <BrandMark size="sm" />
          <span data-tauri-drag-region className="truncate text-[12px] font-semibold text-[#6cb4ff]">
            对局悬浮窗
          </span>
          <StatusPill tone={activeLobby ? "success" : "neutral"} dot>
            {activeLobby ? "选人/对局" : "待机"}
          </StatusPill>
        </div>

        <div data-tauri-drag-region="false" className="no-drag flex items-center gap-1">
          <IconButton
            size="sm"
            onClick={() => {
              void refreshLiveLobbyScout();
              pushToast({ tone: "info", title: "已刷新选人/对局快照" });
            }}
            title="刷新实时数据"
            aria-label="刷新实时数据"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            size="sm"
            onClick={() => void toggleCollapse()}
            title={collapsed ? "展开浮窗" : "收起成顶条"}
            aria-label={collapsed ? "展开浮窗" : "收起成顶条"}
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </IconButton>
          <IconButton
            size="sm"
            onClick={() => void desktopBridge.focusMainWindow()}
            title="回到主界面"
            aria-label="回到主界面"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton size="sm" onClick={() => void hideOverlay()} title="隐藏悬浮窗" aria-label="隐藏悬浮窗">
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </header>

      {!collapsed ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-2.5">
          {/* 核心分栏 */}
          <div className="flex items-center justify-between gap-2">
            <SegmentedControl
              value={tab}
              onChange={(v) => {
                setTab(v);
                if (v !== "team") setInspectSlotId(null);
              }}
              options={[
                { value: "team", label: "队伍" },
                { value: "draft", label: "选人" },
                { value: "augments", label: "海克斯" },
                { value: "build", label: "攻略" },
              ]}
            />
          </div>

          {tab === "draft" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <DraftAssistPanel compact />
            </div>
          ) : null}

          {tab === "team" ? (
            inspectedSlot ? (
              /* 点击任意队友后展示的「最近战绩面板」 */
              <div className="sg-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
                <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#15181f] px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => setInspectSlotId(null)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#6cb4ff] hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> 返回 5 人列表
                  </button>
                  <RankCrestBadge tierText={inspectedSlot.slot.rankTier} compact />
                </div>

                <div className="flex items-center gap-2.5 rounded-[10px] bg-[#181c24] p-2.5">
                  <ChampionAvatar
                    champRef={inspectedSlot.slot.championId}
                    name={inspectedSlot.slot.championName}
                    size="md"
                    teamBorder={inspectedSlot.slot.team === "red" ? "red" : "blue"}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{inspectedSlot.slot.displayName}</div>
                    <div className="mt-0.5 tabular-nums text-[12px] text-[var(--sg-ink-2)]">
                      {inspectedSlot.agg.tier.label} · 胜率 {inspectedSlot.agg.winRate}% · 均 KDA{" "}
                      {inspectedSlot.agg.kdaRatio.toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {inspectedSlot.slot.matches.length === 0 ? (
                    <div className="rounded-[10px] bg-[#15181f] p-4 text-center text-[12px] text-[var(--sg-ink-2)]">
                      暂无公开近期对局记录
                    </div>
                  ) : (
                    inspectedSlot.slot.matches.slice(0, 10).map((m, i) => (
                      <div
                        key={`${m.playedAt}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-[9px] border border-[var(--sg-glass-stroke)] bg-[#15181f] px-2.5 py-1.5 text-[12px] tabular-nums"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ChampionAvatar champRef={m.championId} name={m.championName} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[var(--sg-ink-0)]">{m.championName}</div>
                            <div className="text-[11px] text-[var(--sg-ink-2)]">
                              {m.mode === "aram_hex"
                                ? "海克斯大乱斗"
                                : m.mode === "aram"
                                  ? "极地大乱斗"
                                  : m.mode === "ranked_solo"
                                    ? "单双排"
                                    : "对局"}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-semibold">
                            {m.kills}/{m.deaths}/{m.assists}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              m.win
                                ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                                : "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]"
                            }`}
                          >
                            {m.win ? "胜" : "负"}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              /* 左侧 1~5 楼队友列表 */
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                {computedSlots.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[10px] bg-[#15181f] p-4 text-center">
                    <Users className="h-5 w-5 text-[#4da3ff]" />
                    <div className="text-[12px] font-semibold">选人/对局中展示双方战力</div>
                    <div className="text-[11px] text-[var(--sg-ink-2)]">
                      点击任意玩家卡片即可展开他的近 20 场战绩面板
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="sg-scroll flex-1 space-y-1.5 overflow-y-auto pr-1">
                      <div className="px-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--sg-ink-2)]">我方</div>
                      {computedSlots.map(({ slot, agg }) => (
                        <button
                          key={slot.slotId}
                          type="button"
                          onClick={() => setInspectSlotId(slot.slotId)}
                          className="flex w-full items-center gap-2.5 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[#15181f] px-2.5 py-2 text-left transition hover:border-[#4da3ff]/50"
                        >
                          <ChampionAvatar champRef={slot.championId} name={slot.championName} size="md" teamBorder="blue" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] tabular-nums text-[var(--sg-ink-2)]">
                                {slot.floorIndex}L
                              </span>
                              <span className="truncate text-[12px] font-semibold">{slot.displayName}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] tabular-nums text-[var(--sg-ink-2)]">
                              <span>{slot.championName}</span>
                              <span>胜率 {agg.winRate}%</span>
                              <span>KDA {agg.kdaRatio.toFixed(1)}</span>
                            </div>
                          </div>
                          <StatusPill
                            tone={
                              agg.adjustedScore >= 75
                                ? "success"
                                : agg.adjustedScore >= 55
                                  ? "blue"
                                  : "warning"
                            }
                          >
                            {agg.tier.label}
                          </StatusPill>
                        </button>
                      ))}

                      {enemySlots.length > 0 ? (
                        <>
                          <div className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--sg-ink-2)]">敌方</div>
                          {enemySlots.map(({ slot, agg }) => (
                            <button
                              key={slot.slotId}
                              type="button"
                              onClick={() => setInspectSlotId(slot.slotId)}
                              className="flex w-full items-center gap-2.5 rounded-[10px] border border-[#ef4444]/25 bg-[#1a1416] px-2.5 py-2 text-left transition hover:border-[#ef4444]/50"
                            >
                              <ChampionAvatar champRef={slot.championId} name={slot.championName} size="md" teamBorder="red" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] tabular-nums text-[var(--sg-ink-2)]">
                                    {slot.floorIndex}L
                                  </span>
                                  <span className="truncate text-[12px] font-semibold">{slot.displayName}</span>
                                </div>
                                <div className="mt-0.5 flex items-center gap-2 text-[11px] tabular-nums text-[var(--sg-ink-2)]">
                                  <span>{slot.championName}</span>
                                  <span>胜率 {agg.winRate}%</span>
                                  <span>KDA {agg.kdaRatio.toFixed(1)}</span>
                                </div>
                              </div>
                              <StatusPill
                                tone={
                                  agg.adjustedScore >= 75
                                    ? "success"
                                    : agg.adjustedScore >= 55
                                      ? "blue"
                                      : "warning"
                                }
                              >
                                {agg.tier.label}
                              </StatusPill>
                            </button>
                          ))}
                        </>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <Button size="sm" variant="primary" className="flex-1" onClick={() => void sendReport()}>
                        <Send className="h-3.5 w-3.5" /> 发送队内战报
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const lines = buildTidyLobbyReport(computedSlots, {
                            allowedTierIds: new Set(account.prophetConfig.sendTierIds),
                            includeSelf: account.prophetConfig.includeSelfHorse,
                            teamScope: "blue",
                          });
                          void navigator.clipboard?.writeText(lines.join("\n"));
                          pushToast({ tone: "success", title: "已复制战报" });
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> 复制
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )
          ) : null}

          {tab === "augments" ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ChampionPicker
                    ariaLabel="选择当前英雄查看海克斯推荐"
                    value={selectedChampId}
                    onChange={setSelectedChampId}
                    className="h-8 text-[12px]"
                  />
                </div>
                <SegmentedControl
                  value={augMode}
                  onChange={setAugMode}
                  options={[
                    { value: "海克斯大乱斗", label: "海斗" },
                    { value: "斗魂竞技场", label: "斗魂" },
                  ]}
                />
              </div>

              <div className="rounded-[9px] bg-[#15181f] px-2.5 py-2 text-[11px] text-[var(--sg-ink-1)]">
                <div className="flex items-center justify-between font-semibold text-[#6cb4ff]">
                  <span>
                    <Sparkles className="mr-1 inline h-3 w-3" />
                    {augRec.champion.name} · {augMode}核心思路
                  </span>
                  <span className="tabular-nums text-[var(--sg-ink-2)]">
                    输出 {augRec.champion.aramModifier.damageDealtPct}% / 承伤 {augRec.champion.aramModifier.damageTakenPct}%
                  </span>
                </div>
                <div className="mt-0.5 text-[var(--sg-ink-2)]">{augRec.reason}</div>
              </div>

              <div className="sg-scroll flex-1 space-y-2.5 overflow-y-auto pr-1">
                {[
                  { label: "棱彩 T1 首选推荐", items: augRec.prismatic, tone: "danger" as const },
                  { label: "金色 T1 高适配", items: augRec.gold, tone: "warning" as const },
                  { label: "银色 高性价比", items: augRec.silver, tone: "neutral" as const },
                ].map((group) => (
                  <div key={group.label} className="space-y-1.5">
                    <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[var(--sg-ink-2)]">
                      <span>{group.label}</span>
                      <StatusPill tone={group.tone}>{group.items.length} 枚</StatusPill>
                    </div>
                    {group.items.map((aug) => (
                      <div
                        key={aug.id}
                        className="flex items-start gap-2.5 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[#15181f] p-2"
                      >
                        <AugmentCrest
                          augmentId={aug.id}
                          name={aug.name}
                          tier={aug.tier}
                          iconUrl={aug.iconUrl}
                          cdnFallbackUrl={aug.cdnFallbackUrl}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">{aug.name}</div>
                          <div className="mt-0.5 text-[11px] leading-snug text-[var(--sg-ink-2)]">
                            {aug.description}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "build" ? (
            <div className="sg-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ChampionPicker
                    ariaLabel="选择英雄查看出装与符文"
                    value={selectedChampId}
                    onChange={setSelectedChampId}
                    className="h-8 text-[12px]"
                  />
                </div>
              </div>

              <div className="rounded-[10px] bg-[#15181f] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold">
                    {champMeta.name} · {champMeta.recommendedBuilds.skillOrder}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--sg-ink-2)]">推荐符文与出装仅供对照，不会写入客户端。</div>
                <div className="flex items-center gap-2 rounded-[8px] bg-[#181c24] px-2.5 py-1.5 text-[12px]">
                  <RuneBadge runeRef={champMeta.recommendedRunes.primaryTree} size="sm" />
                  <RuneBadge runeRef={champMeta.recommendedRunes.keystone} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                      {champMeta.recommendedRunes.primaryTree} · {champMeta.recommendedRunes.keystone}
                    </div>
                    <div className="truncate text-[11px] text-[var(--sg-ink-2)]">
                      {champMeta.recommendedRunes.subRunes.join(" / ")} · 副系 {champMeta.recommendedRunes.secondaryTree}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-[10px] bg-[#15181f] p-2.5 text-[12px]">
                <div className="font-semibold text-[var(--sg-ink-0)]">推荐出装路线</div>
                {[
                  { label: "出门", items: champMeta.recommendedBuilds.starter },
                  { label: "核心", items: champMeta.recommendedBuilds.core },
                  { label: "备选", items: champMeta.recommendedBuilds.situational },
                ].map((row) => (
                  <div key={row.label} className="flex items-center gap-2">
                    <span className="w-8 shrink-0 text-[var(--sg-ink-2)]">{row.label}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {row.items.map((it) => (
                        <span
                          key={it}
                          className="inline-flex items-center gap-1 rounded-[6px] bg-[#181c24] px-1.5 py-0.5 text-[11px]"
                        >
                          <ItemIcon itemRef={it} size="xs" />
                          <span>{it}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <ToastStack items={toasts} onDismiss={dismissToast} />
    </div>
  );
};
