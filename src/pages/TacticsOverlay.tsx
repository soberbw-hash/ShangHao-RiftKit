import { useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import {
  buildAdvice,
  estimateWinOdds,
  formatClock,
  formatGold,
  matchupRows,
  parseLiveGame,
  type LiveGame,
} from "@/features/prophet/liveTactics";

const POLL_MS = 1200;

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[10px] border border-[var(--hud-divider)] bg-[var(--hud-end)] p-3">
      <h2 className="mb-1.5 text-[12px] font-semibold tracking-wide text-[var(--hud-gold)]">{title}</h2>
      {children}
    </section>
  );
}

/**
 * 局内 Tab + Space 的详细战况面板。
 *
 * 只展示公开数据算出来的东西（装备估值 / 等级 / 资源事件 / 英雄强度先验），
 * 不包含任何战争迷雾里的信息；胜率预测口径写在 liveTactics.ts 里。
 */
export const TacticsOverlay = () => {
  const [live, setLive] = useState<LiveGame | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let alive = true;
    let timer: number | null = null;

    const tick = async () => {
      const parsed = parseLiveGame(await desktopBridge.liveGameData());
      if (!alive) return;
      setLive(parsed);
      setFailed(!parsed);
    };
    const start = () => {
      if (timer !== null) return;
      void tick();
      timer = window.setInterval(() => {
        if (!document.hidden) void tick();
      }, POLL_MS);
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const off = listen<{ show: boolean }>("riftkit://tactics-show", (e) => {
      if (e.payload.show) {
        start();
      } else {
        stop();
        setLive(null);
      }
    });
    return () => {
      alive = false;
      stop();
      void off.then((fn) => fn());
    };
  }, []);

  const allyTeam = useMemo(() => {
    const me = live?.players.find((p) => p.name === live.activeName);
    return me?.team ?? "ORDER";
  }, [live]);

  const odds = live ? estimateWinOdds(live, allyTeam) : null;
  const advice = live ? buildAdvice(live, allyTeam) : null;
  const rows = live ? matchupRows(live, allyTeam) : [];

  if (!live || !odds || !advice) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--hud-start)] text-[13px] text-[var(--hud-muted)]">
        {failed ? "暂时读不到对局数据（对局刚开始或已结束）" : "正在读取对局数据…"}
      </div>
    );
  }

  const goldLead = formatGold(odds.edge.gold);

  return (
    <div className="flex h-screen flex-col gap-2.5 overflow-hidden bg-[var(--hud-start)] p-4 text-[var(--hud-muted)]">
      <header className="flex items-center justify-between gap-4 rounded-[10px] border border-[var(--hud-divider)] bg-[var(--hud-end)] px-3 py-2">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[var(--hud-gold)]">上号 · 局中战况与战术洞察</div>
          <div className="mt-0.5 text-[12px] text-[var(--hud-aqua)]">
            {advice.summary} · {formatClock(live.gameTime)} · 装备估算 {goldLead}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[12px]">
          <span className="text-[var(--hud-aqua)]">己方 {odds.ally}%</span>
          <div className="h-2 w-44 overflow-hidden rounded-full bg-[var(--hud-divider)]" title="基于公开面板的估算">
            <div className="h-full rounded-full bg-[var(--hud-gold)]" style={{ width: `${odds.ally}%` }} />
          </div>
          <span className="text-[var(--hud-danger)]">敌方 {odds.enemy}%</span>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[1.05fr_1fr] gap-2.5">
        <div className="flex min-h-0 flex-col gap-2.5 overflow-hidden">
          <Panel title="1. 接下来怎么赢">
            <ul className="space-y-1 text-[12px] leading-[18px]">
              {advice.objectives.map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
          </Panel>
          <Panel title="2. 重点关照与突破口">
            <ul className="space-y-1 text-[12px] leading-[18px]">
              {advice.threats.map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
          </Panel>
          <Panel title="3. 针对出装建议">
            <ul className="space-y-1 text-[12px] leading-[18px]">
              {advice.items.map((line) => (
                <li key={line}>· {line}</li>
              ))}
              <li className="text-[11px] text-[var(--hud-muted)] opacity-70">
                敌方构成：AD {advice.damage.ad} · AP {advice.damage.ap} · 混合 {advice.damage.mixed}
              </li>
            </ul>
          </Panel>
        </div>

        <Panel title="五路对位（实时 · 已花装备估算）">
          <div className="space-y-1">
            {rows.map((r) => (
              <div
                key={r.floor}
                className="grid grid-cols-[18px_1fr_54px_1fr] items-center gap-1.5 rounded-[8px] px-1.5 py-1 text-[11px] odd:bg-[var(--hud-start)]"
              >
                <span className="text-[var(--hud-muted)] opacity-60">{r.floor}</span>
                <div className="min-w-0">
                  <div className="truncate font-medium text-[var(--hud-aqua)]">
                    {r.ally ? `${r.ally.championCn} · Lv${r.ally.level}` : "—"}
                  </div>
                  <div className="truncate opacity-75">
                    {r.ally ? `${r.ally.kills}/${r.ally.deaths}/${r.ally.assists} · ${r.ally.cs} 刀 · ${formatGold(r.ally.goldSpent).replace("+", "")}` : ""}
                  </div>
                </div>
                <span
                  className={`text-center tabular-nums ${
                    r.goldDiff >= 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-danger)]"
                  }`}
                >
                  {formatGold(r.goldDiff)}
                </span>
                <div className="min-w-0 text-right">
                  <div className="truncate font-medium text-[var(--hud-danger)]">
                    {r.enemy ? `${r.enemy.championCn} · Lv${r.enemy.level}` : "—"}
                  </div>
                  <div className="truncate opacity-75">
                    {r.enemy ? `${r.enemy.kills}/${r.enemy.deaths}/${r.enemy.assists} · ${r.enemy.cs} 刀 · ${formatGold(r.enemy.goldSpent).replace("+", "")}` : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-[14px] opacity-60">
            胜率预测 = 已花装备估值差 + 等级差 + 资源事件 + 英雄强度先验（仅大乱斗/海斗），限制在 20%~80%；不含视野内不可见信息。
          </p>
        </Panel>
      </div>
    </div>
  );
};
