import { readRewards } from "./owned";
import { notifyOwned } from "./BuildLab";
import { RecentMatches } from "@/features/prophet/RecentMatches";
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { badge, teamBox, cardBox } from "./hudBadge";
import { draftSecondLine } from "./hudText";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import { cardLabels } from "./augmentOcrMatch";

type Frame = { x: number; y: number; width: number; height: number; team: boolean; scan: boolean; draft: boolean; epoch: number; lobby?: string; match_id?: string; generation: number; champion?: number };
type Cards = ReturnType<typeof cardLabels>;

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
  const showTeam = frame.draft && frame.team && !cards.length && (!frame.lobby || session === frame.lobby);
  const rows = showTeam ? slots
    .filter(s => s.team === own && s.floorIndex >= 1 && s.floorIndex <= 5 && !s.isAnonymous)
    .map(slot => ({ slot, agg: aggregateScoutScore(selectQueueMatches(slot.matches, queueId), tiers) }))
    .filter(r => r.agg.validCount > 0) : [];
  const inspecting = rows.find(r => r.slot.floorIndex === floor);
  useEffect(() => {
    if (!showTeam) { setFloor(null); return; }
    const off = listen<number>("riftkit://portrait", e => setFloor(prev => prev === e.payload ? null : e.payload));
    return () => { void off.then(fn => fn()); };
  }, [showTeam]);
  const previous = useRef("");
  const lastDraw = useRef(0);
  useLayoutEffect(() => {
    const specs = inspecting ? [] : cards.length ? cards.map((m,i) => {
      const box = cardBox(frame, cards, i);
      const grade = m.trap ? "避坑" : m.tier ?? m.grade ?? "—";
      const color = m.trap ? "danger" : ["S","T1"].includes(grade) ? "gold" : "aqua";
      const rate = m.winRate !== undefined ? m.winRate.toFixed(1)+"%" : "暂无样本";
      const detail = m.route ?? m.caution ?? (m.pick !== undefined ? "选取率 "+m.pick+"%" : "选取率 —");
      return { ...box, color, card:true, first:grade+"  胜率 "+rate, second:detail };
    }) : rows.map(({slot,agg}) => {
      const personal = aggregateScoutScore(slot.matches.filter(m => slot.championId && m.championId === slot.championId), tiers);
      return { ...teamBox(frame,slot.floorIndex), color:agg.winRate >= 50 ? "aqua" : "danger",
        first:"近"+agg.validCount+"局  "+agg.winRate+"%",
        second:draftSecondLine(personal, agg.kdaRatio) };
    });
    const kind = inspecting ? "history" : cards.length ? "cards" : rows.length ? "team" : "clear";
    const key = JSON.stringify([kind,specs]);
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
    const labels = specs.map(badge);
    void invoke("present_hud", { epoch: frame.epoch, kind, labels }).catch(() => { previous.current = ""; });
  });
  return inspecting ? <div className="rk-draft-history">
    <RecentMatches key={inspecting.slot.slotId} item={inspecting} onClose={() => setFloor(null)} />
  </div> : null;
}
