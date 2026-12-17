import { readRewards } from "./owned";
import { notifyOwned } from "./BuildLab";
import { RecentMatches } from "@/features/prophet/RecentMatches";
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { badge, teamBox, teamCard, cardBox, benchBox, type TeamCardSpec } from "./hudBadge";
import { draftSecondLine, recentDots } from "./hudText";
import { mayhem } from "@/data/haidouData";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import { cardLabels } from "./augmentOcrMatch";

type Frame = { x: number; y: number; width: number; height: number; team: boolean; scan: boolean; draft: boolean; tab?: boolean; epoch: number; lobby?: string; match_id?: string; generation: number; champion?: number };
type Cards = ReturnType<typeof cardLabels>;
type Spec = Parameters<typeof badge>[0];

/** 海斗 / 极地大乱斗队列：备战席有 10 格可选英雄 */
const BENCH_QUEUE_IDS = new Set([2400, 450]);

function useGameHud() {
  const [frame, setFrame] = useState<Frame | null>(null);
  const [cards, setCards] = useState<Cards>([]);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let busy = false;
    let key = "";
    let epoch = 0;
    const unsubs = [
      desktopBridge.onLobbySlots((payload) => useAppStore.getState().applyLobbySlotsEvent(payload)),
      listen<Frame | null>("riftkit://hud-frame", async ({ payload: f }) => {
        const next = JSON.stringify(f);
        if (next !== key) {
          epoch++;
          key = next;
          setCards([]);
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
            const nextCards = f.draft || hero ? cardLabels(capture, hero, f.draft) : [];
            setCards(nextCards);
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
    ];
    return () => {
      epoch++;
      for (const off of unsubs) void off.then((fn) => fn());
    };
  }, []);
  return { frame, cards };
}

export function AugmentOverlay() {
  const { frame, cards } = useGameHud();
  return frame ? <GameHud key={frame.epoch} frame={frame} cards={cards} /> : null;
}

function GameHud({ frame, cards }: { frame: Frame; cards: Cards }) {
  const slots = useAppStore(s => s.liveLobbySlots);
  const queueId = useAppStore(s => s.clientStatus.currentQueueId);
  const tiers = useAppStore(getActiveAccount).horseTiers;
  const session = useAppStore(s => s.slotsSessionId);
  const own = slots.find(s => s.isSelf)?.team ?? "blue";
  const [floor, setFloor] = useState<number | null>(null);
  /** 选人备战席：「可用」栏当前英雄 id + 本局队列（用于决定是否显示胜率药丸） */
  const [bench, setBench] = useState<{ ids: number[]; queueId: number }>({ ids: [], queueId: 0 });
  const showTeam = frame.draft && frame.team && !cards.length && (!frame.lobby || session === frame.lobby);
  const rows = showTeam ? slots
    .filter(s => s.team === own && s.floorIndex >= 1 && s.floorIndex <= 5 && !s.isAnonymous)
    .map(slot => ({ slot, agg: aggregateScoutScore(selectQueueMatches(slot.matches, queueId), tiers) }))
    .filter(r => r.agg.validCount > 0) : [];
  const inspecting = rows.find(r => r.slot.floorIndex === floor);

  // 选人期间轮询备战席（10 格「可用」英雄），其它阶段清空
  useEffect(() => {
    if (!frame.draft) { setBench({ ids: [], queueId: 0 }); return; }
    let alive = true;
    const load = async () => {
      try {
        const snap = await desktopBridge.getDraftSnapshot();
        if (!alive) return;
        setBench({
          ids: (snap.bench ?? []).map((b) => b.championId).filter((id) => id > 0).slice(0, 10),
          queueId: snap.queueId ?? 0,
        });
      } catch {
        // 单次读取失败不影响下一次轮询
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 1500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [frame.draft]);

  useEffect(() => {
    if (!showTeam) { setFloor(null); return; }
    const off = listen<number>("riftkit://portrait", e => setFloor(prev => prev === e.payload ? null : e.payload));
    return () => { void off.then(fn => fn()); };
  }, [showTeam]);
  const previous = useRef("");
  const lastDraw = useRef(0);
  useLayoutEffect(() => {
    // 备战席胜率药丸：海斗/大乱斗选人、顶部「可用」头像下沿
    const benchSpecs: Spec[] = showTeam && BENCH_QUEUE_IDS.has(bench.queueId)
      ? bench.ids
          .map((id, i) => {
            const sample = mayhem(id);
            if (!sample || typeof sample.win !== "number") return null;
            const rate = sample.win;
            const color = rate >= 52 ? "aqua" : rate >= 48 ? "gold" : "danger";
            return { ...benchBox(frame, i), color, first: rate.toFixed(1) + "%", second: "" };
          })
          .filter((s): s is Spec => s !== null)
      : [];

    // 选人界面队友卡片：档位 + 胜率 / 最近 5 场红绿点 + KDA（或本英雄场次）
    const teamCards: TeamCardSpec[] = rows.map(({slot,agg}) => {
      const personal = aggregateScoutScore(slot.matches.filter(m => slot.championId && m.championId === slot.championId), tiers);
      return { ...teamBox(frame,slot.floorIndex), tone: toneOfTier(agg.tier.label),
        tier: (slot.isSelf ? "我 · " : "") + agg.tier.label,
        rate: agg.winRate + "%",
        dots: recentDots(slot.matches, 5),
        note: draftSecondLine(personal, agg.kdaRatio).replace("KDA  ", "KDA ") };
    });

    const cardSpecs: Spec[] = cards.map((m,i) => {
      const box = cardBox(frame, cards, i);
      const grade = m.trap ? "避坑" : m.tier ?? m.grade ?? "—";
      const color = m.trap ? "danger" : ["S","T1"].includes(grade) ? "gold" : "aqua";
      const rate = m.winRate !== undefined ? m.winRate.toFixed(1)+"%" : "暂无样本";
      const detail = m.route ?? m.caution ?? (m.pick !== undefined ? "选取率 "+m.pick+"%" : "选取率 —");
      return { ...box, color, card:true, first:grade+"  胜率 "+rate, second:detail };
    });

    const kind = inspecting ? "history"
      : cards.length ? "cards"
      : rows.length || benchSpecs.length ? "team"
      : "clear";
    const key = JSON.stringify([kind, cardSpecs, teamCards, benchSpecs]);
    if (previous.current === key) {
      if (kind !== "cards") return;
      if (performance.now() - lastDraw.current < 1800) {
        lastDraw.current = performance.now();
        void invoke("present_hud", {epoch:frame.epoch,kind:"renew",labels:[]}).catch(() => { previous.current = ""; });
        return;
      }
    }
    lastDraw.current = performance.now();
    previous.current = key;
    const labels = kind === "team"
      ? [...teamCards.map(teamCard), ...benchSpecs.map(badge)]
      : kind === "cards"
        ? cardSpecs.map(badge)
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
