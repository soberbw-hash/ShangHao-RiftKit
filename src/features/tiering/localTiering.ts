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

/** 「常玩」口径：最近 20 场里用到 ≥3 场就算常玩（与档位判定的最小样本一致） */
export const RECENT_WINDOW = 20;
export const FREQUENT_GAMES_THRESHOLD = 3;

/** 统计最近 N 场里每个英雄用了几场，用于「常玩」排序与标记 */
export function buildRecentChampionGames(
  matches: MatchParticipantStats[],
  lastN: number = RECENT_WINDOW,
): Map<number, number> {
  const ordered = [...matches]
    .filter((m) => m.isSelf !== false)
    .sort((a, b) => (a.playedAt ?? "").localeCompare(b.playedAt ?? ""))
    .slice(-lastN);
  const out = new Map<number, number>();
  for (const m of ordered) {
    if (!m.championId) continue;
    out.set(m.championId, (out.get(m.championId) ?? 0) + 1);
  }
  return out;
}

/**
 * 排序规则（只按内置 T 级展示，不再切换「我的表现/内置参考」）：
 * 1. 收藏永远置顶
 * 2. 最近 20 场 ≥3 场的算「常玩」，排在收藏之后；常玩内部按场次从多到少
 * 3. 其余按内置档位 T1 → T2 → T3，同档保持静态库顺序
 */
export function sortChampions(
  champs: ChampionMeta[],
  options: {
    favoriteIds: number[];
    recentGames: Map<number, number>;
    frequentThreshold?: number;
  },
): ChampionMeta[] {
  const favSet = new Set(options.favoriteIds);
  const threshold = options.frequentThreshold ?? FREQUENT_GAMES_THRESHOLD;
  const gamesOf = (id: number) => options.recentGames.get(id) ?? 0;
  const isFrequent = (id: number) => gamesOf(id) >= threshold;
  const refRank = (champ: ChampionMeta) => TIER_RANK[champ.tier] ?? 9;

  return champs
    .map((champ, index) => ({ champ, index }))
    .sort((a, b) => {
      const favDiff = (favSet.has(a.champ.id) ? 0 : 1) - (favSet.has(b.champ.id) ? 0 : 1);
      if (favDiff !== 0) return favDiff;

      const aFreq = isFrequent(a.champ.id);
      const bFreq = isFrequent(b.champ.id);
      if (aFreq !== bFreq) return aFreq ? -1 : 1;

      // 常玩之间按最近场次排序；非常玩按内置档位
      if (aFreq && bFreq) {
        const gamesDiff = gamesOf(b.champ.id) - gamesOf(a.champ.id);
        if (gamesDiff !== 0) return gamesDiff;
      }

      const tierDiff = refRank(a.champ) - refRank(b.champ);
      if (tierDiff !== 0) return tierDiff;
      return a.index - b.index;
    })
    .map(({ champ }) => champ);
}

