import { AutoReportToggle } from "@/features/prophet/AutoReportToggle";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  RefreshCw,
  Send,
  Users,
  X,
} from "lucide-react";
import { ChampionPicker } from "@/components/ChampionPicker";
import {
  AugmentCrest,
  ChampionAvatar,
  RankCrestBadge,
} from "@/components/LoLAssets";
import { LoadoutPanel } from "@/features/augments/LoadoutPanel";
import { insightText, mayhem, haidouHeroTier } from "@/data/haidouData";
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

const SlotRow = ({
  slot,
  agg,
  team,
  onClick,
}: {
  slot: ComputedScoutSlot["slot"];
  agg: ComputedScoutSlot["agg"];
  team: "blue" | "red";
  onClick: () => void;
}) => {
  const known = !slot.isAnonymous && agg.sampleCount > 0;
  const hero = CHAMPIONS_DB.find((c) => c.id === slot.championId)?.name ?? slot.championName;
  return (
    <button type="button" onClick={onClick} data-side={team} className="rift-row"
      title={[slot.displayName, hero, slot.rankTier, known ? "近 " + agg.sampleCount + " 场" : "暂无公开战绩"].join(" · ")}>
      <span className="text-[var(--sg-ink-2)]">{slot.floorIndex}</span>
      <ChampionAvatar champRef={slot.championId} name={hero} size="sm" teamBorder={team} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{slot.isSelf ? "我 · " : ""}{slot.displayName}</span>
        <span className="block truncate text-[11px] text-[var(--sg-ink-2)]">
          {hero}{!slot.isAnonymous && " · " + slot.rankTier}
        </span>
      </span>
      {known ? <>
        <span className="text-right"><b className="text-[var(--sg-ink-0)]">{agg.winRate}%</b>
          <span className="block text-[10px] text-[var(--sg-ink-2)]">{agg.sampleCount} 场</span>
        </span>
        <span className="text-right">
          <b>{agg.kdaRatio.toFixed(1)}</b>
          <span className="block text-[10px] text-[var(--sg-ink-2)]">KDA</span>
        </span>
        <span className="truncate text-right text-[11px] font-semibold text-[var(--sg-blue)]">{agg.tier.label}</span>
      </> : <span className="col-span-3 text-right text-[11px] text-[var(--sg-ink-2)]">{slot.isAnonymous ? "匿名保护" : "暂无战绩"}</span>}
    </button>
  );
};

type Aug = ReturnType<typeof recommendAugmentsForChampion>["gold"][number];

function AugmentGroup({ label, items, hero }: { label: string; items: Aug[]; hero?: number }) {
  const [tip, setTip] = useState<{ item: Aug; y: number }>();
  const popup = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = popup.current;
    if (!el || !tip) return;
    const h = el.offsetHeight;
    const y = tip.y + 39 + h <= window.innerHeight - 6 ? tip.y + 39 : tip.y - h - 5;
    el.style.top = Math.max(6, Math.min(y, window.innerHeight - h - 6)) + "px";
  }, [tip]);
  if (!items.length) return null;
  return <section className="rift-group" data-tier={label}>
    <h3>{label}</h3>
    <div className="rift-grid">
      {items.map((a) => {
        const show = (node: HTMLElement) => setTip({ item: a, y: node.getBoundingClientRect().top });
        return <button key={a.id} className="rift-chip" type="button"
          onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={() => setTip(undefined)}
          onFocus={(e) => show(e.currentTarget)} onBlur={() => setTip(undefined)}
          onKeyDown={(e) => { if (e.key === "Escape") setTip(undefined); }}
          aria-label={a.name} aria-description={a.description}>
          <span className="rift-mini"><AugmentCrest augmentId={a.id} name={a.name} tier={a.tier} iconUrl={a.iconUrl} cdnFallbackUrl={a.cdnFallbackUrl} /></span>
          <span className="truncate">{a.name}</span>
        </button>;
      })}
    </div>
    {tip && items.includes(tip.item) && <div className="rift-tip" role="tooltip" ref={popup}>
      <b>{tip.item.name} · {tip.item.tier}{tip.item.caution && " · " + tip.item.caution}</b>
      <p>{tip.item.description}</p>
      {hero && <p className="whitespace-pre-line">{insightText(hero, tip.item.name)}</p>}
    </div>}
  </section>;
}

export const OverlayWindow = () => {
  const [tab, setTab] = useState<"team" | "draft" | "augments" | "build">("team");
  const [augMode, setAugMode] = useState<"海克斯大乱斗" | "斗魂竞技场">("海克斯大乱斗");
  const [collapsed, setCollapsed] = useState(false);
  const [selectedChampId, setSelectedChampId] = useState<number>(103);
  const [inspectSlotId, setInspectSlotId] = useState<string | null>(null);
  const [enemy, setEnemy] = useState(false);
  const [matchPage, setMatchPage] = useState(0);
  const [buildMode, setBuildMode] = useState<"海斗" | "峡谷">("峡谷");
  const panel = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    setTab("team");
    setInspectSlotId(null);
  }, [clientStatus.lobbySessionId]);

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

  // 内容变化直接按自然高度调整窗口，拖动和手动缩放单独合并处理。
  useEffect(() => {
    const node = panel.current;
    if (!node || !isTauriRuntime()) return;
    let closed = false;
    const offs: (() => void)[] = [];
    void (async () => {
      const { getCurrentWindow, currentMonitor, PhysicalSize, PhysicalPosition } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      let running = false;
      let pending = false;
      let timer = 0;
      let lastSize = "";
      const fit = async () => {
        if (closed || !node.offsetHeight) return;
        if (running) { pending = true; return; }
        running = true;
        try {
          const [m, pos, size, scale] = await Promise.all([currentMonitor(), win.outerPosition(), win.innerSize(), win.scaleFactor()]);
          if (closed || !m || !node.offsetHeight) return;
          const area = m.workArea;
          const w = Math.min(size.width, area.size.width - 12);
          const wanted = Math.ceil(node.getBoundingClientRect().height * scale);
          const h = Math.min(wanted, area.size.height - 12);
          const shell = node.parentElement!;
          shell.toggleAttribute("data-short", wanted > h);
          lastSize = w + "/" + h;
          if (size.height !== h || w !== size.width) await win.setSize(new PhysicalSize(w, h));
          const x = Math.max(area.position.x + 4, Math.min(pos.x, area.position.x + area.size.width - w - 4));
          const y = Math.max(area.position.y + 4, Math.min(pos.y, area.position.y + area.size.height - h - 4));
          if (x !== pos.x || y !== pos.y) await win.setPosition(new PhysicalPosition(x, y));
          const saved = JSON.stringify({ x, y, w });
          if (localStorage.getItem("riftkit-panel-v3") !== saved) localStorage.setItem("riftkit-panel-v3", saved);
        } finally {
          running = false;
          if (pending) { pending = false; schedule(); }
        }
      };
      const schedule = () => {
        window.clearTimeout(timer);
        void fit().catch(() => { node.parentElement?.setAttribute("data-short", ""); });
      };
      const settle = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(schedule, 90);
      };
      try {
        const saved = JSON.parse(localStorage.getItem("riftkit-panel-v3") ?? "null");
        if (saved && [saved.w, saved.x, saved.y].every(Number.isFinite) && !(await win.isVisible())) {
          await win.setPosition(new PhysicalPosition(saved.x, saved.y));
          await win.setSize(new PhysicalSize(saved.w, (await win.innerSize()).height));
        }
      } catch { /* 无旧位置时使用启动默认值 */ }
      if (closed) return;
      const observer = new ResizeObserver(schedule);
      observer.observe(node);
      offs.push(() => observer.disconnect(), () => window.clearTimeout(timer));
      offs.push(await win.onMoved(settle), await win.onResized(({ payload }) => {
        if (payload.width + "/" + payload.height !== lastSize) settle();
      }));
      offs.push(await win.listen("riftkit://panel-open", () => {
        setCollapsed(false);
        void useAppStore.getState().restoreLobbySlots();
        schedule();
      }));
      if (closed) offs.forEach((off) => off());
    })();
    return () => { closed = true; offs.forEach((off) => off()); };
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
      if (!disposed) await useAppStore.getState().restoreLobbySlots();
    })();
    return () => {
      disposed = true;
      unlisten?.();
      lobbyUnlisten?.();
    };
  }, [refreshClientStatus]);

  // 选人阶段自动同步自己锁定的英雄与对局模式
  useEffect(() => {
    if (clientStatus.currentChampionId && clientStatus.currentChampionId > 0) {
      setSelectedChampId(clientStatus.currentChampionId);
    }
    setBuildMode(clientStatus.currentQueueId === 2400 ? "海斗" : "峡谷");
    if (clientStatus.currentQueueId === 1700) {
      setAugMode("斗魂竞技场");
    } else if (clientStatus.currentQueueId === 450 || clientStatus.currentQueueId === 2400) {
      setAugMode("海克斯大乱斗");
    }
  }, [clientStatus.currentChampionId, clientStatus.currentQueueId]);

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

  const sample = mayhem(champMeta.id);
  const hero = augMode === "海克斯大乱斗" ? champMeta.id : undefined;
  const showEnemy = enemy && enemySlots.length > 0;
  const toggleCollapse = () => setCollapsed((v) => !v);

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
      teamScope: selfTeam,
    });
    if (lines.length === 0) {
      pushToast({ tone: "warning", title: "暂无可发送队友简报" });
      return;
    }
    if (clientStatus.phase !== "champ-select") {
      void navigator.clipboard?.writeText(lines.join("\n"));
      pushToast({ tone: "info", title: "未进入选人房间，已复制到剪贴板" });
      return;
    }
    const res = await desktopBridge.sendLcuLobbyChat(lines);
    pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
  };

  // 保留两页的图片节点和选择器，切换时不重复解码并挂载整页。
  const augmentPage = useMemo(() => (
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

              {augMode === "海克斯大乱斗" && sample && <div className="rift-stat">
                <b>{haidouHeroTier(sample.win)} · {sample.win.toFixed(2)}%</b><span>{sample.route} · {sample.count.toLocaleString()} 场</span>
              </div>}
              <AugmentGroup hero={hero} label="棱彩" items={augRec.prismatic} />
              <AugmentGroup hero={hero} label="金色" items={augRec.gold} />
              <AugmentGroup hero={hero} label="银色" items={augRec.silver} />
              <AugmentGroup hero={hero} label="避坑" items={augRec.traps} />
              <AugmentGroup hero={hero} label="按需" items={augRec.cautions.filter((a) => a.caution === "按需")} />
              <AugmentGroup hero={hero} label="待核" items={augRec.cautions.filter((a) => a.caution === "待核")} />
            </div>
  ), [augMode, augRec, hero, sample, selectedChampId]);
  const self = rawSlots.find((s) => s.isSelf);
  const selected = clientStatus.phase === "champ-select" && clientStatus.currentChampionId === champMeta.id && ![450,2400,1700].includes(clientStatus.currentQueueId ?? 0);
  const lane = self?.championId === champMeta.id ? self.roleLabel : undefined;
  const buildPage = useMemo(() => (<>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><ChampionPicker ariaLabel="选择当前英雄查看攻略" value={selectedChampId}
                onChange={setSelectedChampId} className="h-8 text-[12px]" /></div>
              <SegmentedControl value={buildMode} onChange={setBuildMode}
                options={[{value:"峡谷",label:"峡谷"}, {value:"海斗",label:"海斗"}]} />
            </div>
            <LoadoutPanel key={champMeta.id + buildMode + clientStatus.lobbySessionId} hero={champMeta} sea={buildMode === "海斗"} lane={lane} selected={selected} />
  </>), [buildMode, champMeta, selectedChampId, lane, selected, clientStatus.lobbySessionId]);

  return (
    <div className="rift-scroll"><div ref={panel} className="rift-panel text-[var(--sg-ink-0)]">
      {/* 顶栏（可拖动） */}
      <header
        data-tauri-drag-region
        className="drag-region flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-[var(--sg-divider)] bg-[var(--sg-bg-1)] px-3"
      >
        <div data-tauri-drag-region className="flex min-w-0 items-center gap-2">
          <BrandMark size="sm" />
          <span data-tauri-drag-region className="truncate text-[12px] font-semibold text-[var(--sg-blue)]">
            战局洞察
          </span>
          <StatusPill tone={activeLobby ? "success" : "neutral"} dot>
            {clientStatus.phase === "champ-select" ? "选人中" : activeLobby ? "对局" : "待机"}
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
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-fill-1)] px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => setInspectSlotId(null)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--sg-blue)] hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> 返回队伍
                  </button>
                  {inspectedSlot.slot.matches.length > 4 && <button className="text-xs" onClick={() => setMatchPage((matchPage + 1) % Math.ceil(inspectedSlot.slot.matches.length / 4))}>
                    {matchPage + 1} / {Math.ceil(inspectedSlot.slot.matches.length / 4)} · 下一页
                  </button>}
                  <RankCrestBadge tierText={inspectedSlot.slot.rankTier} compact />
                </div>

                <div className="flex items-center gap-2.5 rounded-[10px] bg-[var(--sg-fill-1)] p-2.5">
                  <ChampionAvatar
                    champRef={inspectedSlot.slot.championId}
                    name={inspectedSlot.slot.championName}
                    size="md"
                    teamBorder={inspectedSlot.slot.team === "red" ? "red" : "blue"}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{inspectedSlot.slot.displayName}</div>
                    <div className="mt-0.5 tabular-nums text-[12px] text-[var(--sg-ink-2)]">
                      {inspectedSlot.agg.sampleCount ? [inspectedSlot.agg.tier.label, "胜率 " + inspectedSlot.agg.winRate + "%", "KDA " + inspectedSlot.agg.kdaRatio.toFixed(1)].join(" · ") : "暂无公开战绩"}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {inspectedSlot.slot.matches.length === 0 ? (
                    <div className="rounded-[10px] bg-[var(--sg-fill-1)] p-4 text-center text-[12px] text-[var(--sg-ink-2)]">
                      暂无公开近期对局记录
                    </div>
                  ) : (
                    inspectedSlot.slot.matches.slice(matchPage * 4, matchPage * 4 + 4).map((m, i) => (
                      <div
                        key={`${m.playedAt}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-[9px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] px-2.5 py-1.5 text-[12px] tabular-nums"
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
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[10px] bg-[var(--sg-fill-1)] p-4 text-center">
                    <Users className="h-5 w-5 text-[var(--sg-blue)]" />
                    <div className="text-[12px] font-semibold">选人/对局中展示双方战力</div>
                    <div className="text-[11px] text-[var(--sg-ink-2)]">
                      进入选人后自动更新，点击队员可查看近期战绩
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between items-center gap-2 text-[11px] text-[var(--sg-ink-2)]">
                        <SegmentedControl value={showEnemy ? "enemy" : "ally"} onChange={(v) => setEnemy(v === "enemy")}
                          options={[{ value: "ally", label: "我方" }, ...(enemySlots.length ? [{ value: "enemy", label: "敌方" }] : [])]} />
                        <span>近期胜率 · KDA · 评分</span>
                      </div>
                      {(showEnemy ? enemySlots : computedSlots).map(({ slot, agg }) => (
                        <SlotRow key={slot.slotId} slot={slot} agg={agg} team={showEnemy ? "red" : "blue"}
                          onClick={() => { setMatchPage(0); setInspectSlotId(slot.slotId); }} />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      {clientStatus.phase === "champ-select" && <Button size="sm" variant="primary" className="flex-1" onClick={() => void sendReport()}>
                        <Send className="h-3.5 w-3.5" /> 发送队内战报
                      </Button>}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const lines = buildTidyLobbyReport(computedSlots, {
                            allowedTierIds: new Set(account.prophetConfig.sendTierIds),
                            includeSelf: account.prophetConfig.includeSelfHorse,
                            teamScope: selfTeam,
                          });
                          void navigator.clipboard?.writeText(lines.join("\n"));
                          pushToast({ tone: "success", title: "已复制战报" });
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" /> 复制
                      </Button>
                    </div>
                    {clientStatus.phase === "champ-select" && <AutoReportToggle />}
                  </>
                )}
              </div>
            )
          ) : null}

          <div className="rift-tab" hidden={tab !== "augments"}>{augmentPage}</div>
          <div className="rift-tab" hidden={tab !== "build"}>{buildPage}</div>
        </div>
      ) : null}
      </div>
      <ToastStack items={toasts} onDismiss={dismissToast} />
    </div>
  );
};
