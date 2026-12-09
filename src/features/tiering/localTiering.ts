import { aggregatePlayerScore } from "@/features/scoring/engine";
import type { ChampionMeta, MatchParticipantStats } from "@/types/domain";

export type ChampionTier = "T1" | "T2" | "T3";

export interface LocalChampionStat {
  championId: number;
  games: number;
  wins: number;
  winRate: number;
  avgScore: number;
  tier: ChampionTier;
}

/** 少于这个场次不参与档位判定，避免一两局就下结论 */
const MIN_GAMES_FOR_TIER = 3;

/**
 * 用本机缓存的对局，按英雄聚合出真实的个人表现档位。
 *
 * 为什么不用内置 T 级：Data Dragon 只提供静态元数据，没有强度/胜率字段，
 * 内置的 T1/T2/T3 属于无来源的人工标注。本函数给出的是可追溯的本地统计，
 * 随着对局积累自动更新，不需要联网也不需要抓任何第三方站点。
 */
export function buildLocalChampionStats(
  matches: MatchParticipantStats[],
): Map<number, LocalChampionStat> {
  const buckets = new Map<number, MatchParticipantStats[]>();
  for (const match of matches) {
    if (!match.championId) continue;
    const list = buckets.get(match.championId);
    if (list) {
      list.push(match);
    } else {
      buckets.set(match.championId, [match]);
    }
  }

  const out = new Map<number, LocalChampionStat>();
  for (const [championId, list] of buckets) {
    const games = list.length;
    const wins = list.filter((m) => m.win).length;
    const winRate = Math.round((wins / games) * 100);
    const agg = aggregatePlayerScore(list);
    // 档位口径：综合均分 + 胜率双向校正，样本不足时不给档位
    const tier: ChampionTier =
      agg.adjustedScore >= 75 && winRate >= 55
        ? "T1"
        : agg.adjustedScore >= 60 && winRate >= 45
          ? "T2"
          : "T3";
    out.set(championId, {
      championId,
      games,
      wins,
      winRate,
      avgScore: agg.adjustedScore,
      tier,
    });
  }
  return out;
}

/** 是否已有足够样本支撑个人档位 */
export function hasEnoughSamples(stat: LocalChampionStat | undefined): boolean {
  return Boolean(stat && stat.games >= MIN_GAMES_FOR_TIER);
}

export const TIER_RANK: Record<ChampionTier, number> = { T1: 0, T2: 1, T3: 2 };

/**
 * 排序规则：
 * 1. 收藏永远置顶
 * 2. 「我的表现」模式下：有本机样本的英雄整体排在前，样本内按档位 → 场次 → 胜率
 *    没有样本的英雄排在后面，按内置参考档位排列
 * 3. 「内置参考」模式：全部按参考档位排列
 * 同档同条件时保持静态库原顺序，避免每次渲染跳动。
 */
export function sortChampions(
  champs: ChampionMeta[],
  options: {
    favoriteIds: number[];
    localStats: Map<number, LocalChampionStat>;
    useLocal: boolean;
  },
): ChampionMeta[] {
  const favSet = new Set(options.favoriteIds);

  return champs
    .map((champ, index) => ({ champ, index, stat: options.localStats.get(champ.id) }))
    .sort((a, b) => {
      const favDiff = (favSet.has(a.champ.id) ? 0 : 1) - (favSet.has(b.champ.id) ? 0 : 1);
      if (favDiff !== 0) return favDiff;

      const refRank = (champ: ChampionMeta) => TIER_RANK[champ.tier] ?? 9;

      if (options.useLocal) {
        const aHas = hasEnoughSamples(a.stat);
        const bHas = hasEnoughSamples(b.stat);
        if (aHas !== bHas) return aHas ? -1 : 1;

        if (aHas && bHas) {
          const tierDiff = TIER_RANK[a.stat!.tier] - TIER_RANK[b.stat!.tier];
          if (tierDiff !== 0) return tierDiff;
          if (b.stat!.games !== a.stat!.games) return b.stat!.games - a.stat!.games;
          if (b.stat!.winRate !== a.stat!.winRate) return b.stat!.winRate - a.stat!.winRate;
        }

        const refDiff = refRank(a.champ) - refRank(b.champ);
        if (refDiff !== 0) return refDiff;
        return a.index - b.index;
      }

      const tierDiff = refRank(a.champ) - refRank(b.champ);
      if (tierDiff !== 0) return tierDiff;
      return a.index - b.index;
    })
    .map(({ champ }) => champ);
}
