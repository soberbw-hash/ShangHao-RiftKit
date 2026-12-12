import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import { cardLabels } from "./augmentOcrMatch";

type Frame = { x: number; y: number; width: number; height: number; team: boolean; scan: boolean; draft?: boolean; champion?: number };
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
          if (token === epoch) setCards(f.draft || hero ? cardLabels(capture, hero, f.draft) : []);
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
  const team = slots.filter((s) => s.team === own && !s.isSelf).slice(0, 4);
  const spacing = cards.reduce((d, c, i) => i ? Math.min(d, c.centerX - cards[i - 1].centerX) : d, 0.34);
  const labelWidth = Math.min(174, width * 0.72 * spacing - 4);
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
    const key = JSON.stringify([bounds, boxes]);
    if (previous.current === key) return;
    previous.current = key;
    void invoke("present_hud", { bounds, boxes }).catch(() => { previous.current = ""; });
  });
  return (
    <div ref={root} className="rift-hud" style={{ position:"fixed", left:0, top:0, width, height }}>
      {frame.team && team.length > 0 && !cards.length && (
        <div className="rift-squad" style={{ top: height * 0.09, width: Math.max(206, Math.min(284, width * 0.31)) }}>
          <div className="rift-hud-title"><b>我方队友</b><span>近期胜率 · 本局 K/D/A</span></div>
          {team.map((s) => {
            const n = s.matches.length;
            const win = n ? Math.round(100 * s.matches.filter((m) => m.win).length / n) : null;
            const hero = CHAMPIONS_DB.find((c) => c.id === s.championId)?.name ?? s.championName;
            return (
              <div className="rift-ally" key={s.slotId}>
                <ChampionAvatar champRef={s.championId} name={hero} size="xs" />
                <div className="min-w-0">
                  <div className="truncate font-semibold">{hero} {s.live ? "Lv." + s.live.level : ""}</div>
                  <div className="truncate text-[var(--sg-ink-2)]">{s.isAnonymous ? "匿名" : s.displayName.split("#")[0]} · {s.rankTier}</div>
                </div>
                <div className="text-right">
                  <b className="text-[var(--sg-blue)]">{win === null || s.isAnonymous ? "—" : win + "%"}</b>
                  <div className="text-[var(--sg-ink-2)]">{n ? n + " 场" : "无样本"}</div>
                </div>
                <div className="text-right">
                  {s.live ? <>{s.live.kills}/{s.live.deaths}/{s.live.assists}
                    <div className={s.live.dead ? "text-[var(--sg-warning)]" : "text-[var(--sg-success)]"}>{s.live.dead ? "复活中" : "存活"}</div></> : "—"}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {cards.map((m) => (
        <div key={m.name} aria-label={m.name} className="rift-card-label" data-grade={m.trap ? "trap" : m.tier || m.grade} style={{
          width: labelWidth,
          left: width * (0.14 + m.centerX * 0.72) - labelWidth / 2,
          top: height * ((frame.draft ? 0.36 : 0.31) + m.centerY * 0.36) + Math.max(19, height * (frame.draft ? 0.052 : 0.068)),
        }}>
          <b>{m.tier ?? m.grade ?? (m.caution ? "◇" : "—")}</b>
          <div className="min-w-0">
            <span className="block truncate">{m.tier ? m.name : m.trap ? "避坑" : m.caution ?? (m.grade ? "英雄胜率" : "暂无样本")}</span>
            <small className="block truncate">{m.route ?? (m.pick !== undefined ? "选取 " + m.pick + "%" : "本版海斗")}</small>
          </div>
          <strong>{m.winRate !== undefined ? m.winRate.toFixed(1) + "%" : "—"}</strong>
        </div>
      ))}
    </div>
  );
}
