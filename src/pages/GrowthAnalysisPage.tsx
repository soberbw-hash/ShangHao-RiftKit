import { useMemo } from "react";
import { EmptyState, SectionCard } from "@/design-system/components";
import { GrowthRadarCard } from "@/components/GrowthRadarCard";
import { aggregatePlayerScore, scoreSingleMatch } from "@/features/scoring/engine";
import { buildAccountGrowthProfile, listPlayedChampions } from "@/features/growth/profile";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

/**
 * 个人分析。
 *
 * 全部数据来自本地对局缓存；样本不足时明确标注，不编造趋势。
 */
export const GrowthAnalysisPage = () => {
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const account = useAppStore(getActiveAccount);

  const agg = useMemo(
    () => aggregatePlayerScore(cachedMatches, account.horseTiers),
    [cachedMatches, account.horseTiers],
  );
  const profile = useMemo(() => buildAccountGrowthProfile(cachedMatches), [cachedMatches]);
  const champions = useMemo(() => listPlayedChampions(cachedMatches, 6), [cachedMatches]);

  /** 最近 20 场单局评分，用于趋势折线（按时间正序） */
  const trend = useMemo(() => {
    const ordered = [...cachedMatches]
      .sort((a, b) => (a.playedAt ?? "").localeCompare(b.playedAt ?? ""))
      .slice(-20);
    return ordered.map((m) => scoreSingleMatch(m, account.horseTiers).score);
  }, [cachedMatches, account.horseTiers]);

  const modeSplit = useMemo(() => {
    const map = new Map<string, { games: number; wins: number }>();
    for (const m of cachedMatches) {
      const entry = map.get(m.mode) ?? { games: 0, wins: 0 };
      entry.games += 1;
      if (m.win) entry.wins += 1;
      map.set(m.mode, entry);
    }
    return [...map.entries()]
      .map(([mode, v]) => ({ mode, ...v, winRate: Math.round((v.wins / v.games) * 100) }))
      .sort((a, b) => b.games - a.games)
      .slice(0, 5);
  }, [cachedMatches]);

  if (cachedMatches.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <EmptyState
          title="数据积累中"
          description="还没有本地对局记录。启动客户端打一局后，这里会按英雄、模式与能力维度统计；样本少于 4 场只给出「数据积累中」提示。"
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionCard className="shrink-0" title="总览">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          {[
            { label: "样本场次", value: `${agg.sampleCount}` },
            { label: "有效场次", value: `${agg.validCount}` },
            { label: "胜率", value: `${agg.winRate}%` },
            { label: "综合评分", value: `${agg.adjustedScore}` },
            { label: "评级", value: agg.tier.label },
            { label: "平均 KDA", value: agg.avgKda },
          ].map((item) => (
            <div key={item.label}>
              <div className="text-[11px] text-[var(--sg-ink-2)]">{item.label}</div>
              <div className="mt-0.5 text-[17px] font-semibold tabular-nums text-[var(--sg-ink-0)]">
                {item.value}
              </div>
            </div>
          ))}
          <div className="ml-auto text-[11px] text-[var(--sg-ink-2)]">规则 {agg.ruleVersion.replace("sh-lol-score-", "")}</div>
        </div>
      </SectionCard>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1fr_1fr]">
        {profile ? <GrowthRadarCard profile={profile} className="min-h-0" /> : <div />}

        <div className="flex min-h-0 flex-col gap-3">
          <SectionCard title="近期评分趋势" description={trend.length > 1 ? `最近 ${trend.length} 场` : "样本不足"}>
            {trend.length > 1 ? (
              <svg viewBox="0 0 240 48" className="h-[52px] w-full" role="img" aria-label="近期单局评分趋势">
                <polyline
                  fill="none"
                  stroke="var(--sg-blue)"
                  strokeWidth={1.6}
                  strokeLinejoin="round"
                  points={trend
                    .map((v, i) => {
                      const x = (i / (trend.length - 1)) * 236 + 2;
                      const y = 44 - ((Math.max(0, Math.min(100, v)) / 100) * 40 + 2);
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(" ")}
                />
              </svg>
            ) : (
              <p className="text-[12px] text-[var(--sg-ink-2)]">数据积累中：至少 2 场才能画趋势。</p>
            )}
          </SectionCard>

          <SectionCard title="常用英雄" className="min-h-0 flex-1">
            <div className="space-y-1">
              {champions.map((c) => (
                <div key={c.championId} className="flex items-center justify-between gap-2 py-1 text-[12px]">
                  <span className="truncate text-[var(--sg-ink-0)]">{c.championName}</span>
                  <span className="shrink-0 tabular-nums text-[var(--sg-ink-2)]">{c.sample} 场</span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="模式分布">
            <div className="space-y-1">
              {modeSplit.map((m) => (
                <div key={m.mode} className="flex items-center gap-2 text-[12px]">
                  <span className="w-[110px] shrink-0 truncate text-[var(--sg-ink-1)]">{m.mode}</span>
                  <div className="h-1.5 flex-1 rounded-full bg-[var(--sg-fill-1)]">
                    <div
                      className="h-1.5 rounded-full bg-[var(--sg-blue)]"
                      style={{ width: `${Math.min(100, (m.games / cachedMatches.length) * 100)}%` }}
                    />
                  </div>
                  <span className="w-[86px] shrink-0 text-right tabular-nums text-[var(--sg-ink-2)]">
                    {m.games} 场 · {m.winRate}%
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
};
