import { useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { mayhem } from "@/data/haidouData";
import { getChampionDisplayName } from "@/data/lolAssets";
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { recentDots } from "@/features/augments/hudText";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import {
  buildAdvice,
  estimateWinOdds,
  formatClock,
  formatGold,
  matchupRows,
  parseLiveGame,
  type LiveGame,
  type LivePlayer,
  type LiveTeam,
} from "@/features/prophet/liveTactics";

/** 从中文称号（如「戏命师」）拿到英雄 id / 中文名 */
function championOf(player: LivePlayer): { id: number; name: string } | null {
  const cn = getChampionDisplayName(player.championName);
  const meta = CHAMPIONS_DB.find((c) => c.name === cn);
  return meta ? { id: meta.id, name: meta.name } : null;
}

function toneClass(label: string): string {
  if (/通天|大腿/.test(label)) return "text-[var(--hud-gold)]";
  if (/上等/.test(label)) return "text-[var(--hud-aqua)]";
  if (/中等/.test(label)) return "text-[var(--hud-sub)]";
  return "text-[var(--hud-danger)]";
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[8px] border border-[var(--hud-divider)] bg-[var(--hud-end)] p-2.5">
      <h2 className="mb-1.5 text-[12px] font-semibold tracking-wide text-[var(--hud-gold)]">{title}</h2>
      {children}
    </section>
  );
}

/**
 * 局内 Tab 面板（一个窗口，两种形态）：
 * - 按住 Tab：紧凑「本局战力」——双方十人的马力档位、胜率、最近 5 场红绿点、KDA
 * - Tab + 空格：详细「战况分析」——胜率预测、接下来怎么赢、五路对位
 *
 * 数据由后端进入对局后就开始预加载（riftkit://live-game），面板一打开就是现成的，不出现加载态。
 */
export const TacticsOverlay = () => {
  const [live, setLive] = useState<LiveGame | null>(null);
  const [view, setView] = useState<{ show: boolean; detail: boolean }>({ show: false, detail: false });
  const slots = useAppStore((s) => s.liveLobbySlots);
  const tiers = useAppStore(getActiveAccount).horseTiers;

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let alive = true;
    const unsubs = [
      listen<unknown>("riftkit://live-game", ({ payload }) => {
        if (!alive) return;
        const parsed = parseLiveGame(payload);
        if (parsed) setLive(parsed);
      }),
      listen<{ show: boolean; detail?: boolean }>("riftkit://tactics-show", ({ payload }) => {
        setView({ show: payload.show, detail: Boolean(payload.detail) });
        // 预加载还没到（极少见）时兜底拉一次
        if (payload.show) {
          void desktopBridge.liveGameData().then((raw) => {
            const parsed = parseLiveGame(raw);
            if (alive && parsed) setLive((prev) => prev ?? parsed);
          });
        }
      }),
      desktopBridge.onLobbySlots((payload) => useAppStore.getState().applyLobbySlotsEvent(payload)),
    ];
    // 这个窗口独立于主窗口，进场时先恢复一次双方阵容（马力档位 / 胜率 / 红绿点的来源）
    void useAppStore.getState().restoreLobbySlots().catch(() => {});
    return () => {
      alive = false;
      for (const off of unsubs) void off.then((fn) => fn());
    };
  }, []);

  const allyTeam: LiveTeam = useMemo(() => {
    const me = live?.players.find((p) => p.name === live.activeName);
    return me?.team ?? "ORDER";
  }, [live]);

  const odds = live ? estimateWinOdds(live, allyTeam) : null;
  const advice = live ? buildAdvice(live, allyTeam) : null;
  const rows = live ? matchupRows(live, allyTeam) : [];

  /** 每个玩家对应的选人期侦察数据（马力档位 / 胜率 / 红绿点） */
  const scout = (p: LivePlayer) => {
    const slot = slots.find((s) => s.championName === p.championCn);
    if (!slot) return null;
    const agg = aggregateScoutScore(selectQueueMatches(slot.matches, useAppStore.getState().clientStatus.currentQueueId), tiers);
    if (agg.validCount <= 0) return null;
    return { tier: agg.tier.label, winRate: agg.winRate, dots: recentDots(slot.matches, 5), isSelf: slot.isSelf };
  };

  if (!view.show) return null;

  const enemyTeam: LiveTeam = allyTeam === "ORDER" ? "CHAOS" : "ORDER";

  // ---------- 形态 ①：按住 Tab 的紧凑战力面板 ----------
  if (!view.detail) {
    const block = (team: LiveTeam, label: string) => (
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <div className="px-0.5 text-[10px] font-semibold tracking-wide text-[var(--hud-sub)]">{label}</div>
        {live?.players
          .filter((p) => p.team === team)
          .slice(0, 5)
          .map((p, i) => {
            const champ = championOf(p);
            const info = scout(p);
            const fallbackRate = mayhem(p.championName)?.win;
            const rate = info?.winRate ?? (typeof fallbackRate === "number" ? Math.round(fallbackRate) : undefined);
            return (
              <div
                key={`${p.name}-${i}`}
                className="flex min-h-0 flex-1 items-center gap-2 rounded-[6px] border border-[var(--hud-divider)]/60 bg-[var(--hud-end)] px-2"
              >
                <span className="w-3 shrink-0 text-[10px] tabular-nums text-[var(--hud-sub)]">{i + 1}</span>
                <ChampionAvatar
                  champRef={champ?.id ?? 0}
                  name={champ?.name ?? p.championCn}
                  size="sm"
                  teamBorder={team === allyTeam ? "blue" : "red"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12px] font-semibold text-[var(--hud-ink)]">
                      {info?.isSelf ? "我 · " : ""}
                      {p.name}
                    </span>
                    <span className="shrink-0 text-[10px] text-[var(--hud-sub)]">{champ?.name ?? p.championCn}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-[3px]">
                    {info && info.dots.length > 0 ? (
                      info.dots.map((win, k) => (
                        <span
                          key={k}
                          className={`h-[5px] w-[5px] rounded-full ${win ? "bg-[var(--hud-aqua)]" : "bg-[var(--hud-danger)]"}`}
                        />
                      ))
                    ) : (
                      <span className="text-[10px] text-[var(--hud-sub)]">暂无近期战绩</span>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-[var(--hud-ink)]">
                  {p.kills}/{p.deaths}/{p.assists}
                </span>
                {info && (
                  <span className={`w-12 shrink-0 text-right text-[11px] font-semibold ${toneClass(info.tier)}`}>
                    {info.tier}
                  </span>
                )}
                <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[var(--hud-ink)]">
                  {rate !== undefined ? `${rate}%` : "—"}
                </span>
              </div>
            );
          })}
      </div>
    );

    return (
      <div className="flex h-screen flex-col border-2 border-[var(--hud-divider)] bg-[var(--hud-start)] text-[var(--hud-ink)]">
        <header className="flex items-center justify-between border-b border-[var(--hud-divider)] bg-[var(--hud-end)] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-bold text-[var(--hud-gold)]">上号 · 本局战力</span>
            {live && <span className="text-[11px] tabular-nums text-[var(--hud-sub)]">{formatClock(live.gameTime)}</span>}
          </div>
          <span className="text-[10px] text-[var(--hud-sub)]">点一下空格看战况分析</span>
        </header>
        {live ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5">
            {block(allyTeam, "我方")}
            {block(enemyTeam, "敌方")}
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center text-[12px] text-[var(--hud-sub)]">对局数据同步中…</div>
        )}
      </div>
    );
  }

  // ---------- 形态 ②：Tab + 空格 的详细战况 ----------
  if (!live || !odds || !advice) {
    return (
      <div className="flex h-screen items-center justify-center border-2 border-[var(--hud-divider)] bg-[var(--hud-start)] text-[12px] text-[var(--hud-sub)]">
        对局数据同步中…
      </div>
    );
  }

  const goldLead = formatGold(odds.edge.gold);

  return (
    <div className="flex h-screen flex-col gap-2 overflow-hidden border-2 border-[var(--hud-divider)] bg-[var(--hud-start)] p-3 text-[var(--hud-ink)]">
      <header className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--hud-divider)] bg-[var(--hud-end)] px-2.5 py-2">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[var(--hud-gold)]">上号 · 局中战况与战术洞察</div>
          <div className="mt-0.5 text-[11px] text-[var(--hud-aqua)]">
            {advice.summary} · {formatClock(live.gameTime)} · 装备估算 {goldLead}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--hud-aqua)]">己方 {odds.ally}%</span>
            <div className="h-2 w-28 overflow-hidden rounded-full bg-[var(--hud-divider)]" title="基于公开面板的估算">
              <div className="h-full rounded-full bg-[var(--hud-gold)]" style={{ width: `${odds.ally}%` }} />
            </div>
            <span className="text-[var(--hud-danger)]">敌方 {odds.enemy}%</span>
          </div>
          <span className="text-[10px] text-[var(--hud-sub)]">再点空格回到本局战力</span>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[1.05fr_1fr] gap-2">
        <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
          <Panel title="1. 接下来怎么赢">
            <ul className="space-y-1 text-[11px] leading-[17px]">
              {advice.objectives.map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
          </Panel>
          <Panel title="2. 重点关照与突破口">
            <ul className="space-y-1 text-[11px] leading-[17px]">
              {advice.threats.map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
          </Panel>
          <Panel title="3. 针对出装建议">
            <ul className="space-y-1 text-[11px] leading-[17px]">
              {advice.items.map((line) => (
                <li key={line}>· {line}</li>
              ))}
              <li className="text-[10px] text-[var(--hud-sub)]">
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
                className="grid grid-cols-[14px_1fr_48px_1fr] items-center gap-1 rounded-[6px] px-1 py-1 text-[10px] odd:bg-[var(--hud-start)]"
              >
                <span className="text-[var(--hud-sub)]">{r.floor}</span>
                <div className="min-w-0">
                  <div className="truncate font-medium text-[var(--hud-aqua)]">
                    {r.ally ? `${r.ally.championCn} · Lv${r.ally.level}` : "—"}
                  </div>
                  <div className="truncate text-[var(--hud-sub)]">
                    {r.ally ? `${r.ally.kills}/${r.ally.deaths}/${r.ally.assists} · ${r.ally.cs} 刀` : ""}
                  </div>
                </div>
                <span
                  className={`text-center tabular-nums ${r.goldDiff >= 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-danger)]"}`}
                >
                  {formatGold(r.goldDiff)}
                </span>
                <div className="min-w-0 text-right">
                  <div className="truncate font-medium text-[var(--hud-danger)]">
                    {r.enemy ? `${r.enemy.championCn} · Lv${r.enemy.level}` : "—"}
                  </div>
                  <div className="truncate text-[var(--hud-sub)]">
                    {r.enemy ? `${r.enemy.kills}/${r.enemy.deaths}/${r.enemy.assists} · ${r.enemy.cs} 刀` : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[9px] leading-[13px] text-[var(--hud-sub)]">
            胜率预测 = 已花装备估值差 + 等级差 + 资源事件 + 英雄强度先验（仅大乱斗/海斗），限制在 20%~80%；不含视野外信息。
          </p>
        </Panel>
      </div>
    </div>
  );
};
