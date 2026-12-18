import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import { useOverlayCanvas } from "@/lib/overlayScale";
import {
  buildAdvice,
  estimateWinOdds,
  findSelfPlayer,
  formatClock,
  formatGold,
  matchupRows,
  parseLiveGame,
  teamStatus,
  type LiveGame,
  type LiveTeam,
} from "@/features/prophet/liveTactics";

/** 设计稿尺寸 = 1080p 下浮窗（0.965H × 0.21H）的 CSS 尺寸，再整体 zoom 铺满实际窗口 */
const DESIGN_W = 1042;
const DESIGN_H = 227;

/**
 * 局内 Tab + 空格的「战况分析」：
 * 紧贴官方计分板下沿、比计分板略窄的长框（位置/尺寸由 hud.rs place_tactics 负责），
 * 像计分板延伸出来的下半截。按住 Tab 的简单文字注释不在这里，走原生分层文字。
 *
 * 可见状态与对局数据都由本页轮询，不依赖事件是否恰好送达（隐藏 WebView 偶发漏事件时
 * 以前会停在一片空白）。数据由后端进局后预热，正常 1 秒内就是现成的。
 */
export const TacticsOverlay = ({ demo = false }: { demo?: boolean } = {}) => {
  const [live, setLive] = useState<LiveGame | null>(null);
  const [view, setView] = useState<{ show: boolean }>({ show: demo });
  const canvas = useOverlayCanvas(DESIGN_H, DESIGN_W);

  useEffect(() => {
    if (demo) {
      void import("@/dev/demoPanels").then(({ DEMO_LIVE_RAW }) => {
        const parsed = parseLiveGame(DEMO_LIVE_RAW);
        if (parsed) setLive(parsed);
      });
      return;
    }
    if (!isTauriRuntime()) return;
    let alive = true;
    let shown = false;
    const applyShow = (show: boolean) => {
      setView((prev) => (prev.show === show ? prev : { show }));
      if (show && !shown) void useAppStore.getState().restoreLobbySlots().catch(() => {});
      shown = show;
    };
    const unsubs = [
      listen<unknown>("riftkit://live-game", ({ payload }) => {
        if (!alive) return;
        const parsed = parseLiveGame(payload);
        if (parsed) setLive(parsed);
      }),
      listen<{ show: boolean }>("riftkit://tactics-show", ({ payload }) => {
        if (alive) applyShow(Boolean(payload.show));
      }),
      desktopBridge.onLobbySlots((payload) => useAppStore.getState().applyLobbySlotsEvent(payload)),
    ];
    void useAppStore.getState().restoreLobbySlots().catch(() => {});
    // 轮询可见状态：即使 show 事件在 WebView 就绪前发出也不丢
    const timer = window.setInterval(() => {
      void invoke<boolean>("tactics_state")
        .then((show) => { if (alive) applyShow(Boolean(show)); })
        .catch(() => {});
    }, 120);
    return () => {
      alive = false;
      window.clearInterval(timer);
      for (const off of unsubs) void off.then((fn) => fn());
    };
  }, [demo]);

  // 可见时直接拉公开对局数据（1s 一次，保持时间/人头/复活倒计时新鲜）
  useEffect(() => {
    if (demo || !view.show) return;
    let alive = true;
    const load = async () => {
      try {
        const parsed = parseLiveGame(await desktopBridge.liveGameData());
        if (alive && parsed) setLive(parsed);
      } catch {
        // 单次失败不影响下一次轮询
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 1000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [demo, view.show]);

  if (!view.show) return null;

  if (!live) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--hud-base)] text-[13px] text-[var(--hud-sub)]">
        对局数据同步中…
      </div>
    );
  }

  const allyTeam: LiveTeam = findSelfPlayer(live)?.team ?? "ORDER";
  const enemyTeam: LiveTeam = allyTeam === "ORDER" ? "CHAOS" : "ORDER";
  const odds = estimateWinOdds(live, allyTeam);
  const advice = buildAdvice(live, allyTeam);
  const rows = matchupRows(live, allyTeam);
  const self = teamStatus(live, allyTeam);
  const foe = teamStatus(live, enemyTeam);
  const summaryTone =
    advice.summary === "优势局" || advice.summary === "小优局"
      ? "text-[var(--hud-aqua)]"
      : advice.summary === "均势局"
        ? "text-[var(--hud-ink)]"
        : "text-[var(--hud-danger)]";

  const chip = (label: string, value: string, tone = "text-[var(--hud-ink)]") => (
    <div className="flex items-center gap-1 rounded-[6px] bg-[var(--hud-end)] px-1.5 py-0.5">
      <span className="text-[10px] text-[var(--hud-sub)]">{label}</span>
      <span className={`text-[12px] font-semibold tabular-nums ${tone}`}>{value}</span>
    </div>
  );

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--hud-base)]">
      <div
        style={{ zoom: canvas.zoom, width: canvas.width, height: DESIGN_H }}
        className="flex flex-col overflow-hidden border-2 border-t-0 border-[var(--hud-divider)] bg-[var(--hud-start)] px-3 py-1.5 text-[var(--hud-ink)]"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-[var(--hud-divider)] pb-1.5">
          <span className="text-[14.5px] font-bold text-[var(--hud-gold)]">战况分析</span>
          <span className={`text-[12px] font-semibold ${summaryTone}`}>{advice.summary}</span>
          <span className="mr-1 text-[10.5px] tabular-nums text-[var(--hud-sub)]">{formatClock(live.gameTime)}</span>
          <div className="flex items-center gap-1">
            {chip("经济差", formatGold(odds.edge.gold), odds.edge.gold >= 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-danger)]")}
            {chip("等级差", `${odds.edge.level > 0 ? "+" : ""}${odds.edge.level}`, odds.edge.level >= 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-danger)]")}
            {chip("存活", `${self.alive} : ${foe.alive}`, self.alive >= foe.alive ? "text-[var(--hud-ink)]" : "text-[var(--hud-danger)]")}
            {chip("小龙", `${self.dragons} : ${foe.dragons}`)}
            {chip("推塔", `${self.towers} : ${foe.towers}`)}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-[var(--hud-aqua)]">己方 {odds.ally}%</span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--hud-divider)]">
              <div className="h-full rounded-full bg-[var(--hud-gold)]" style={{ width: `${odds.ally}%` }} />
            </div>
            <span className="font-semibold text-[var(--hud-danger)]">敌方 {odds.enemy}%</span>
          </div>
        </header>

        <div className="mt-1.5 grid min-h-0 flex-1 grid-cols-[1fr_1fr_1.15fr] gap-2.5">
          <div className="flex min-h-0 flex-col gap-1.5">
            <section className="shrink-0 rounded-[7px] border border-[var(--hud-gold)]/45 bg-[var(--hud-end)] px-2.5 py-1.5">
              <div className="mb-0.5 text-[10.5px] font-semibold tracking-wide text-[var(--hud-gold)]">现在怎么打</div>
              <p className="text-[12.5px] font-semibold leading-[16px] text-[var(--hud-ink)]">{advice.call}</p>
            </section>
            <section className="min-h-0 flex-1 overflow-hidden rounded-[7px] bg-[var(--hud-end)] px-2.5 py-1.5">
              <div className="mb-0.5 text-[10.5px] font-semibold tracking-wide text-[var(--hud-gold)]">重点人物</div>
              <ul className="space-y-0.5 text-[11.5px] leading-[15px]">
                {advice.threats.map((line) => (
                  <li key={line}>· {line}</li>
                ))}
              </ul>
            </section>
          </div>

          <section className="min-h-0 overflow-hidden rounded-[7px] bg-[var(--hud-end)] px-2.5 py-1.5">
            <div className="mb-0.5 text-[10.5px] font-semibold tracking-wide text-[var(--hud-gold)]">针对出装</div>
            <ul className="space-y-0.5 text-[11.5px] leading-[15px]">
              {advice.items.map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
            <div className="mt-1.5 text-[10px] text-[var(--hud-sub)]">
              敌方构成：AD {advice.damage.ad} · AP {advice.damage.ap} · 混合 {advice.damage.mixed}
            </div>
          </section>

          <section className="min-h-0 overflow-hidden rounded-[7px] bg-[var(--hud-end)] px-2 py-1.5">
            <div className="mb-0.5 px-0.5 text-[10.5px] font-semibold tracking-wide text-[var(--hud-gold)]">五路对位</div>
            <div className="space-y-[1px]">
              {(rows.some((r) => r.ally || r.enemy) ? rows.filter((r) => r.ally || r.enemy) : rows).map((r) => (
                <div
                  key={r.floor}
                  className="grid grid-cols-[13px_1fr_48px_1fr] items-center gap-1 rounded-[5px] px-1.5 py-[1px] text-[11px] odd:bg-[var(--hud-start)]"
                >
                  <span className="text-[10px] text-[var(--hud-sub)]">{r.floor}</span>
                  <div className="min-w-0">
                    <div className={`truncate font-medium leading-[14px] ${r.ally?.isDead ? "text-[var(--hud-sub)] line-through" : "text-[var(--hud-aqua)]"}`}>
                      {r.ally ? `${r.ally.championCn} · Lv${r.ally.level}` : "—"}
                    </div>
                    <div className="truncate text-[9.5px] leading-[12px] text-[var(--hud-sub)]">
                      {r.ally
                        ? r.ally.isDead
                          ? `阵亡 ${Math.ceil(r.ally.respawnTimer)}s`
                          : `${r.ally.kills}/${r.ally.deaths}/${r.ally.assists} · ${r.ally.cs} 刀`
                        : ""}
                    </div>
                  </div>
                  <span className={`text-center text-[10.5px] tabular-nums ${r.goldDiff >= 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-danger)]"}`}>
                    {formatGold(r.goldDiff)}
                  </span>
                  <div className="min-w-0 text-right">
                    <div className={`truncate font-medium leading-[14px] ${r.enemy?.isDead ? "text-[var(--hud-sub)] line-through" : "text-[var(--hud-danger)]"}`}>
                      {r.enemy ? `${r.enemy.championCn} · Lv${r.enemy.level}` : "—"}
                    </div>
                    <div className="truncate text-[9.5px] leading-[12px] text-[var(--hud-sub)]">
                      {r.enemy
                        ? r.enemy.isDead
                          ? `阵亡 ${Math.ceil(r.enemy.respawnTimer)}s`
                          : `${r.enemy.kills}/${r.enemy.deaths}/${r.enemy.assists} · ${r.enemy.cs} 刀`
                        : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
