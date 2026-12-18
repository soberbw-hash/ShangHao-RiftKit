import { readRewards } from "./owned";
import { notifyOwned } from "./BuildLab";
import { RecentMatches } from "@/features/prophet/RecentMatches";
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { badge, teamBox, teamBoxSolo, teamCard, cardBox, benchBox, benchCornerBox, benchCorner, benchRate, type TeamCardSpec } from "./hudBadge";
import { recentDots } from "./hudText";
import { benchGradeOf, benchToneOf, rateToneOf } from "./benchGrade";
import { buildTabLabels } from "./tabNotes";
import { lobbyCard, type LobbyCardScout } from "./lobbyCard";
import { mayhem } from "@/data/haidouData";
import { parseLiveGame, type LiveGame } from "@/features/prophet/liveTactics";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import { cardLabels } from "./augmentOcrMatch";

type Frame = { x: number; y: number; width: number; height: number; team: boolean; scan: boolean; draft: boolean; tab?: boolean; lobby_card?: boolean; epoch: number; lobby?: string; match_id?: string; generation: number; champion?: number };
type Cards = ReturnType<typeof cardLabels>;
type Spec = Parameters<typeof badge>[0];
/** 后端按住计分板键时推送的状态（Tab=文字注释 / Tab+Space=下方同宽长框） */
type TabState = { held: boolean; detail: boolean; scale: number; mirrored: boolean };

function useGameHud() {
  const [frame, setFrame] = useState<Frame | null>(null);
  const [cards, setCards] = useState<Cards>([]);
  const [tab, setTab] = useState<TabState | null>(null);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let busy = false;
    let key = "";
    let epoch = 0;
    const lastGood = { current: 0 };
    /** 已识别到的卡牌锚点：悬停放大/OCR 轻微抖动时沿用第一次的位置，不让徽章跟着跑 */
    const anchors = new Map<string, { centerX: number; centerY: number }>();
    const unsubs = [
      desktopBridge.onLobbySlots((payload) => useAppStore.getState().applyLobbySlotsEvent(payload)),
      listen<Frame | null>("riftkit://hud-frame", async ({ payload: f }) => {
        const next = JSON.stringify(f);
        if (next !== key) {
          epoch++;
          key = next;
          setCards([]);
          lastGood.current = 0;
          anchors.clear();
          setFrame(f);
          if (f?.draft) void useAppStore.getState().restoreLobbySlots();
        }
        if (!f?.scan || busy) return;
        const token = epoch;
        busy = true;
        try {
          const started = performance.now();
          const capture = await desktopBridge.ocrCaptureRegion(f.x + f.width * 0.14, f.y + f.height * (f.draft ? 0.36 : 0.31),
            f.width * 0.72, f.height * 0.36, [f.x, f.y, f.width, f.height]);
          const hero = f.champion || undefined;
          if (token === epoch) {
            if (performance.now() - started > 2000) { setCards([]); return; }
            const rawCards = f.draft || hero ? cardLabels(capture, hero, f.draft) : [];
            const nextCards = rawCards.map((card) => {
              const key = (f.draft ? "d:" : "g:") + card.name;
              const frozen = anchors.get(key);
              if (frozen) return { ...card, ...frozen };
              anchors.set(key, { centerX: card.centerX, centerY: card.centerY });
              return card;
            });
            if (!f.draft) {
              // 局内悬停卡牌放大会让 OCR 偶发少识别一张/读不到字：短时间内沿用上一组稳定结果，避免徽章闪烁
              if (nextCards.length === 0 && lastGood.current > 0 && performance.now() - lastGood.current < 1600) {
                return;
              }
              if (nextCards.length > 0) lastGood.current = performance.now();
              setCards((prev) => {
                if (nextCards.length === 0) return [];
                if (prev.length >= nextCards.length) return nextCards;
                // 少了某张卡：只更新识别到的槽位，保留上一组里其余槽位，直到整组消失
                const kept = prev.filter((p) => !nextCards.some((n) => n.name === p.name || Math.abs(n.centerX - p.centerX) < 0.08));
                const merged = [...nextCards, ...kept];
                return merged.length <= 4 ? merged.sort((a, b) => a.centerX - b.centerX) : nextCards;
              });
            } else {
              setCards(nextCards);
            }
            if (!f.draft && hero && f.match_id && !nextCards.length && capture.available) {
              notifyOwned({hero,match:f.match_id,generation:f.generation,rewards:readRewards(capture.lines)});
            }
          }
        } catch {
          if (token === epoch) setCards([]);
        } finally {
          busy = false;
        }
      }),
      listen<TabState>("riftkit://tab-state", ({ payload }) => setTab(payload)),
    ];
    return () => {
      epoch++;
      for (const off of unsubs) void off.then((fn) => fn());
    };
  }, []);
  return { frame, cards, tab };
}

export function AugmentOverlay() {
  const { frame, cards, tab } = useGameHud();
  return frame ? <GameHud key={frame.epoch} frame={frame} cards={cards} tab={tab} /> : null;
}

function GameHud({ frame, cards, tab }: { frame: Frame; cards: Cards; tab: TabState | null }) {
  const slots = useAppStore(s => s.liveLobbySlots);
  const queueId = useAppStore(s => s.clientStatus.currentQueueId);
  const tiers = useAppStore(getActiveAccount).horseTiers;
  const session = useAppStore(s => s.slotsSessionId);
  const own = slots.find(s => s.isSelf)?.team ?? "blue";
  const [floor, setFloor] = useState<number | null>(null);
  /** 选人备战席：「可用」栏当前英雄 id */
  const [bench, setBench] = useState<{ ids: number[] }>({ ids: [] });
  /** 局内公开对局数据（按住 Tab 时才轮询） */
  const [live, setLive] = useState<LiveGame | null>(null);
  /** 客户端匹配大厅：本人近期战绩（大厅战绩卡用） */
  const [lobbyScout, setLobbyScout] = useState<LobbyCardScout | null>(null);
  const isLobby = Boolean(frame.lobby_card);
  const tabHeld = !frame.draft && Boolean(tab?.held);
  const showTeam = frame.draft && frame.team && !cards.length && (!frame.lobby || session === frame.lobby);
  const soloAlly =
    showTeam &&
    slots.filter((s) => s.team === own && s.floorIndex >= 1 && s.floorIndex <= 5 && !s.isAnonymous).length === 1;
  const rows = showTeam ? slots
    .filter(s => s.team === own && s.floorIndex >= 1 && s.floorIndex <= 5 && !s.isAnonymous)
    .map(slot => ({ slot, agg: aggregateScoutScore(selectQueueMatches(slot.matches, queueId), tiers) }))
    .filter(r => r.agg.validCount > 0) : [];
  const inspecting = rows.find(r => r.slot.floorIndex === floor);

  // 客户端匹配大厅：拉取本人近期战绩（进入大厅/换大厅时立即拉，停留期间 8 秒刷新一次）
  useEffect(() => {
    if (!isLobby) { setLobbyScout(null); return; }
    let alive = true;
    const load = async () => {
      try {
        const res = await invoke<LobbyCardScout | null>("lobby_card_scout");
        if (alive) setLobbyScout(res ?? { queueId: null, matches: [] });
      } catch {
        if (alive) setLobbyScout((prev) => prev ?? { queueId: null, matches: [] });
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 8000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [isLobby]);

  // 选人期间轮询备战席（10 格「可用」英雄），其它阶段清空
  useEffect(() => {
    if (!frame.draft) { setBench({ ids: [] }); return; }
    let alive = true;
    const load = async () => {
      try {
        const snap = await desktopBridge.getDraftSnapshot();
        if (!alive) return;
        setBench({
          ids: (snap.bench ?? []).map((b) => b.championId).filter((id) => id > 0).slice(0, 10),
        });
      } catch {
        // 单次读取失败不影响下一次轮询
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 1500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [frame.draft]);

  // 按住 Tab：拉取公开对局数据，给每行文字注释用（松开清空，下一次保持新鲜）
  useEffect(() => {
    if (!tabHeld) { setLive(null); return; }
    let alive = true;
    void useAppStore.getState().restoreLobbySlots().catch(() => {});
    const load = async () => {
      try {
        const parsed = parseLiveGame(await desktopBridge.liveGameData());
        if (alive && parsed) setLive(parsed);
      } catch {
        // 单次失败不影响下一次轮询
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 1200);
    return () => { alive = false; window.clearInterval(timer); };
  }, [tabHeld]);

  const tabLabels = useMemo(
    () => (tabHeld && live ? buildTabLabels(frame, live, {
      slots, queueId, tiers, mirrored: Boolean(tab?.mirrored),
    }) : []),
    [tabHeld, live, frame, slots, queueId, tiers, tab?.mirrored],
  );

  // 客户端匹配大厅：玩家卡牌下方的战绩卡（胜率 / KD / 最近几场红绿点）
  const lobby = useMemo(() => {
    if (!frame.lobby_card || !lobbyScout) return null;
    const pool = selectQueueMatches(lobbyScout.matches, lobbyScout.queueId);
    const agg = aggregateScoutScore(pool, tiers);
    if (agg.validCount <= 0) {
      return { label: lobbyCard(frame, null), sig: "none" };
    }
    const dots = recentDots(pool, 5);
    return {
      label: lobbyCard(frame, { winRate: agg.winRate, kd: agg.kdaRatio, dots }),
      sig: `${Math.round(agg.winRate)}|${agg.kdaRatio.toFixed(1)}|${dots.map((d) => (d ? 1 : 0)).join("")}`,
    };
  }, [frame, lobbyScout, tiers]);

  useEffect(() => {
    if (!showTeam) { setFloor(null); return; }
    const off = listen<number>("riftkit://portrait", e => setFloor(prev => prev === e.payload ? null : e.payload));
    return () => { void off.then(fn => fn()); };
  }, [showTeam]);
  const previous = useRef("");
  const lastDraw = useRef(0);
  useLayoutEffect(() => {
    // 备战席：参考用户给的图——头像左上角档位角标 + 头像下方小胜率（绿/红二分）。
    // 两个元素是分离的原生 label，各画各的 canvas，都落在顶部安全带内。
    type Corner = Parameters<typeof benchCorner>[0];
    type Rate = Parameters<typeof benchRate>[0];
    const benchCorners: Corner[] = [];
    const benchRates: Rate[] = [];
    // 不再限制队列 ID：自定义/训练等有备战席的模式，只要读到「可用」英雄就贴
    if (showTeam && bench.ids.length > 0) {
      bench.ids.forEach((id, i) => {
        const sample = mayhem(id);
        if (!sample || typeof sample.win !== "number") return;
        const rate = sample.win;
        benchCorners.push({ ...benchCornerBox(frame, i), grade: benchGradeOf(rate), color: benchToneOf(rate) });
        benchRates.push({ ...benchBox(frame, i), rate, color: rateToneOf(rate) });
      });
    }
    const benchSpecs = [...benchCorners, ...benchRates];

    // 选人界面队友卡片：档位 + 胜率 / 最近 5 场红绿点 + KDA（或本英雄场次）
    const teamCards: TeamCardSpec[] = rows.map(({slot,agg}) => ({
      ...(soloAlly ? teamBoxSolo(frame) : teamBox(frame, slot.floorIndex)),
      tone: toneOfTier(agg.tier.label),
      games: agg.validCount,
      rate: agg.winRate + "%",
      dots: recentDots(slot.matches, 5),
      kda: agg.kdaRatio > 99.9 ? "99+" : agg.kdaRatio.toFixed(1),
    }));

    const cardSpecs: Spec[] = cards.map((m,i) => {
      const box = cardBox(frame, cards, i);
      const grade = m.trap ? "避坑" : m.tier ?? m.grade ?? "—";
      const color = m.trap ? "danger" : ["S","T1"].includes(grade) ? "gold" : "aqua";
      const rate = m.winRate !== undefined ? m.winRate.toFixed(1)+"%" : "暂无样本";
      const pick = typeof m.pick === "number" && Number.isFinite(m.pick) ? m.pick.toFixed(1)+"%" : "—";
      // 选人英雄牌面只说「T 级 + 胜率」；局内海克斯牌保留选取率
      const first = frame.draft
        ? `${grade} · 胜率 ${rate}`
        : `${grade} · 胜率 ${rate} · 选取 ${pick}`;
      return { ...box, color, first };
    });

    const lobbyLabel = lobby?.label ?? null;
    const kind = inspecting ? "history"
      : tabHeld ? "tab"
      : frame.lobby_card ? (lobbyLabel ? "lobby" : "clear")
      : cards.length ? "cards"
      : rows.length || benchSpecs.length ? "team"
      : "clear";
    const tabSig = tabHeld
      ? `${tabLabels.map((l) => `${l.x},${l.y},${l.w},${l.h},${l.pixels.length}`).join(";")}|${live?.players.map((p) => `${p.kills}/${p.deaths}/${p.assists}/${p.isDead ? Math.ceil(p.respawnTimer) : 0}`).join(",") ?? ""}`
      : "";
    const key = JSON.stringify([kind, cardSpecs, teamCards, benchCorners, benchRates, tabSig, lobby?.sig ?? ""]);
    if (previous.current === key) {
      if (kind !== "cards") return;
      // 同样的三选一内容只续期，不销毁重建原生窗口，避免周期性闪一下
      void invoke("present_hud", {epoch:frame.epoch,kind:"renew",labels:[]}).catch(() => { previous.current = ""; });
      return;
    }
    lastDraw.current = performance.now();
    previous.current = key;
    const labels = kind === "team"
      ? [...teamCards.map(teamCard), ...benchCorners.map(benchCorner), ...benchRates.map(benchRate)]
      : kind === "cards"
        ? cardSpecs.map(badge)
        : kind === "tab"
          ? tabLabels
          : kind === "lobby" && lobbyLabel
            ? [lobbyLabel]
            : [];
    void invoke("present_hud", { epoch: frame.epoch, kind, labels }).catch(() => { previous.current = ""; });
  });
  return inspecting ? <div className="rk-draft-history">
    <RecentMatches key={inspecting.slot.slotId} item={inspecting} onClose={() => setFloor(null)} />
  </div> : null;
}

/** 马力档位 → 附着条强调色（对齐原型的 gold / 默认 aqua / danger / 中性 slate） */
function toneOfTier(label: string): TeamCardSpec["tone"] {
  if (/通天|大腿/.test(label)) return "gold";
  if (/上等/.test(label)) return "aqua";
  if (/中等/.test(label)) return "slate";
  return "danger";
}
