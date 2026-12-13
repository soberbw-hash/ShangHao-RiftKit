import { notifyOwned } from "./BuildLab";
import { RecentMatches } from "@/features/prophet/RecentMatches";
import { aggregateScoutScore } from "@/features/scoring/engine";
import { haidouHeroTier, mayhem } from "@/data/haidouData";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import { cardLabels } from "./augmentOcrMatch";

type Frame = { x: number; y: number; width: number; height: number; team: boolean; scan: boolean; draft?: boolean; generation?: number; champion?: number };
type Cards = ReturnType<typeof cardLabels>;

export function useGameHud() {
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
          if (f) void useAppStore.getState().restoreLobbySlots();
        }
        if (!f?.scan || busy) return;
        const token = epoch;
        busy = true;
        try {
          const capture = await desktopBridge.ocrCaptureRegion(f.x + f.width * 0.14, f.y + f.height * (f.draft ? 0.36 : 0.31),
            f.width * 0.72, f.height * 0.36, [f.x, f.y, f.width, f.height]);
          const hero = f.champion || useAppStore.getState().liveLobbySlots.find((s) => s.isSelf)?.championId;
          if (token === epoch) {
            const nextCards = f.draft || hero ? cardLabels(capture, hero, f.draft) : [];
            setCards(nextCards);
            if (!f.draft && hero && !nextCards.length && capture.available) notifyOwned(hero, capture.lines.map(l=>l.text));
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

export function GameHud({ frame, cards }: { frame: Frame; cards: Cards }) {
  const slots = useAppStore((s) => s.liveLobbySlots);
  const root = useRef<HTMLDivElement>(null);
  const [dpi, setDpi] = useState(window.devicePixelRatio || 1);
  useEffect(() => {
    const update = () => setDpi(window.devicePixelRatio || 1);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const width = frame.width / dpi;
  const height = frame.height / dpi;
  const own = slots.find((s) => s.isSelf)?.team ?? "blue";
  const tiers = useAppStore(getActiveAccount).horseTiers;
  const [floor, setFloor] = useState<number | null>(null);
  const session = useAppStore(s => s.slotsSessionId);
  useEffect(() => setFloor(null), [session]);
  const rows = frame.draft && frame.team && !cards.length
    ? slots.filter(s => s.team === own && s.floorIndex >= 1 && s.floorIndex <= 5)
      .map(slot => ({ slot, agg: aggregateScoutScore(slot.isAnonymous ? [] : slot.matches, tiers) }))
    : [];
  const inspecting = rows.find(r => r.slot.floorIndex === floor && !r.slot.isAnonymous);
  useEffect(() => {
    if (!frame.draft || !frame.team || cards.length) {
      setFloor(null);
      return;
    }
    if (!isTauriRuntime()) return;
    const off = listen<number>("riftkit://portrait", e => setFloor(prev => prev === e.payload ? null : e.payload));
    return () => { void off.then(fn => fn()); };
  }, [frame.draft, frame.team, cards.length]);
  const spacing = cards.reduce((d, c, i) => i ? Math.min(d, c.centerX - cards[i - 1].centerX) : d, 0.34);
  const labelWidth = Math.min(204, width * 0.72 * spacing - 4);
  const previous = useRef("");
  useLayoutEffect(() => {
    if (!root.current || !isTauriRuntime()) return;
    const layer = root.current;
    const origin = layer.getBoundingClientRect();
    const boxes = Array.from(layer.children, (child) => {
      const r = child.getBoundingClientRect();
      return [Math.floor((r.left - origin.left) * dpi), Math.floor((r.top - origin.top) * dpi), Math.ceil((r.right - origin.left) * dpi), Math.ceil((r.bottom - origin.top) * dpi)];
    });
    const left = boxes.length ? Math.min(...boxes.map(b => b[0])) : 0;
    const top = boxes.length ? Math.min(...boxes.map(b => b[1])) : 0;
    layer.style.transform = 'translate(' + (-left / dpi) + 'px,' + (-top / dpi) + 'px)';
    const bounds = [frame.x, frame.y, frame.width, frame.height];
    const key = JSON.stringify([bounds, boxes, frame.draft]);
    if (previous.current === key) return;
    previous.current = key;
    void invoke("present_hud", { bounds, boxes }).catch(() => { previous.current = ""; });
  });
  return (
    <div ref={root} className="rift-hud" style={{ position:"fixed", left:0, top:0, width, height }}>
      {inspecting ? (
        <div className="rk-draft-history" style={{
          top: (height - Math.min(height * 0.7, 604)) / 2, left: (width - Math.min(width * 0.58, 864)) / 2,
          width: Math.min(width * 0.58, 864), height: Math.min(height * 0.7, 604),
        }}>
          <RecentMatches key={inspecting.slot.slotId} item={inspecting} onClose={() => setFloor(null)} />
        </div>
      ) : rows.map(({ slot, agg }) => {
        const sample = frame.scan && slot.championId ? mayhem(slot.championId) : undefined;
        const hero = CHAMPIONS_DB.find(c => c.id === slot.championId)?.name;
        const personal = aggregateScoutScore(slot.isAnonymous ? [] : slot.matches.filter(m => m.championId === slot.championId), tiers);
        const hint = agg.validCount ? (agg.wins ?? 0) + "胜" + (agg.validCount - (agg.wins ?? 0)) + "负 · KDA " + agg.kdaRatio.toFixed(1) : "";

        const size = Math.min(15, Math.max(9, width * 0.009));
        return <button key={slot.slotId} disabled={slot.isAnonymous} type="button" className="rk-portrait"
          aria-label={slot.floorIndex + "楼近期战绩"} title={slot.isAnonymous ? "匿名保护" : slot.displayName + " · " + hint + (sample ? " · 海斗 " + haidouHeroTier(sample.win) + " " + sample.win + "%" : "")}
          style={{ left: width * 0.05, top: height * (0.222 + (slot.floorIndex - 1) * 0.108),
            width: width * 0.186, fontSize: size, height: Math.max(16, size * 1.8) }}
          onClick={() => setFloor(slot.floorIndex)}>
          {agg.validCount ? <>
            <span>近{agg.validCount}场</span><b data-form={agg.winRate >= 50 ? "up" : "down"}>{agg.winRate}%</b>
            {hero ? <><span className="truncate">{hero} {personal.validCount}场</span>
              <strong>{personal.validCount ? personal.winRate + "%" : "—"}</strong></> :
              <span>KDA {agg.kdaRatio.toFixed(1)}</span>}
          </> : <span>{slot.isAnonymous ? "匿名保护" : "暂无公开战绩"}</span>}
        </button>;
      })}
      {cards.map((m) => (
        <div key={m.name} aria-label={m.name} className="rift-card-label" data-grade={m.trap ? "trap" : m.tier || m.grade} style={{
          width: labelWidth,
          left: width * (0.14 + m.centerX * 0.72) - labelWidth / 2,
          top: height * ((frame.draft ? 0.36 : 0.31) + m.centerY * 0.36) + Math.max(19, height * (frame.draft ? 0.052 : 0.068)),
        }}>
          <b>{m.tier ?? m.grade ?? (m.caution ? "◇" : "—")}</b>
          <div className="min-w-0">
            <span className="block truncate">{m.tier ? "海斗 · " + m.name : m.trap ? "避坑" : m.caution ?? (m.grade ? m.name : "暂无样本")}</span>
            <small className="block truncate">{m.route ?? (m.pick !== undefined ? "选取 " + m.pick + "%" : "本版海斗")}</small>
          </div>
          <strong>{m.winRate !== undefined ? m.winRate.toFixed(1) + "%" : "—"}</strong>
        </div>
      ))}
    </div>
  );
}
