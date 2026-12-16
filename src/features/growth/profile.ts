import { aggregatePlayerScore, scoreSingleMatch } from "@/features/scoring/engine";
import type { HorseTierRule, MatchParticipantStats } from "@/types/domain";

/**
 * 个人英雄成长画像。
 *
 * 所有数值都由本地真实对局计算，没有任何演示数据、也没有伪造的胜率或强度排名。
 * 样本不足时会显式标注可信度，而不是给一个看起来很确定的分数。
 */
interface GrowthDimension {
  key: string;
  label: string;
  /** 0..1，用于雷达图半径 */
  ratio: number;
  /** 展示用的原始说明，例如「每分钟 812 伤害」 */
  detail: string;
}

export interface ChampionGrowthProfile {
  /** champion = 单个英雄；account = 该账号全部英雄的汇总 */
  scope: "champion" | "account";
  championId: number;
  championName: string;
  sample: number;
  winRate: number;
  avgKda: number;
  /** 与对局引擎一致的 400..3000 综合评分 */
  overall: number;
  dims: GrowthDimension[];
  confidence: "low" | "medium" | "high";
}

const DIMENSION_LABELS = [
  "输出效率",
  "生存能力",
  "经济发育",
  "团队贡献",
  "参团能力",
  "稳定程度",
] as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

/** 大乱斗/斗魂没有补刀概念，发育维度改用金币效率 */
const isAramLike = (mode: string) => mode.startsWith("aram") || mode.startsWith("arena");

function perMinute(total: number, durationSec: number): number {
  if (durationSec <= 0) return 0;
  return (total / durationSec) * 60;
}

/** 单局综合表现，用于计算稳定性（缺队内总数据时按分钟产量兜底，避免全退化成 0） */
function matchRating(m: MatchParticipantStats): number {
  const kp =
    m.teamKills > 0
      ? (m.kills + m.assists) / m.teamKills
      : perMinute(m.kills + m.assists, m.durationSec) / 0.85;
  const damageShare =
    m.teamDamage > 0
      ? m.damageDealt / m.teamDamage
      : perMinute(m.damageDealt, m.durationSec) / 1450;
  const deathsPerMin = perMinute(m.deaths, m.durationSec);
  const survival = clamp01(1 - deathsPerMin / 0.4);
  return 0.4 * clamp01(damageShare * 2.2) + 0.3 * clamp01(kp * 1.6) + 0.3 * survival;
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance =
    values.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * 生成某个英雄的成长画像。
 * @param matches 该账号的本地对局（只取 `isSelf` 的场次）
 * @param championId 不传则取使用场次最多的英雄
 */
export function buildGrowthProfile(
  matches: MatchParticipantStats[],
  championId?: number,
  tierRules?: HorseTierRule[],
): ChampionGrowthProfile | null {
  const selfMatches = matches.filter((m) => m.isSelf !== false);
  if (selfMatches.length === 0) return null;

  let targetId = championId;
  if (!targetId) {
    const counts = new Map<number, number>();
    for (const m of selfMatches) {
      counts.set(m.championId, (counts.get(m.championId) ?? 0) + 1);
    }
    targetId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  if (!targetId) return null;

  const samples = selfMatches.filter((m) => m.championId === targetId);
  if (samples.length === 0) return null;

  return summarizeProfile(samples, targetId, samples[0].championName, "champion", tierRules);
}

/** 账号级汇总：不区分英雄，模式差异按每局分别归一后再平均 */
export function buildAccountGrowthProfile(
  matches: MatchParticipantStats[],
  tierRules?: HorseTierRule[],
): ChampionGrowthProfile | null {
  const selfMatches = matches.filter((m) => m.isSelf !== false);
  if (selfMatches.length === 0) return null;
  return summarizeProfile(selfMatches, 0, "全部英雄", "account", tierRules);
}

function summarizeProfile(
  samples: MatchParticipantStats[],
  championId: number,
  championName: string,
  scope: "champion" | "account",
  tierRules?: HorseTierRule[],
): ChampionGrowthProfile {
  const n = samples.length;
  const sum = (pick: (m: MatchParticipantStats) => number) =>
    samples.reduce((s, m) => s + pick(m), 0);

  const durationMin = Math.max(1, sum((m) => m.durationSec) / 60);
  const damagePerMin = sum((m) => m.damageDealt) / durationMin;
  const deathsPerMin = sum((m) => m.deaths) / durationMin;
  const csPerMin = sum((m) => m.cs) / durationMin;
  const goldPerMin = sum((m) => m.gold) / durationMin;
  const assistsPerMin = sum((m) => m.assists) / durationMin;
  const visionPerMin = sum((m) => m.visionScore) / durationMin;
  const withTeamKills = samples.filter((m) => m.teamKills > 0);
  const hasTeamKills = withTeamKills.length > 0;
  const kpRaw = hasTeamKills
    ? withTeamKills.reduce((s, m) => s + (m.kills + m.assists) / m.teamKills, 0) / withTeamKills.length
    : 0;
  const killParticipationPerMin =
    sum((m) => perMinute(m.kills + m.assists, m.durationSec)) / n;
  const winRate = sum((m) => (m.win ? 1 : 0)) / n;
  const avgKda =
    sum((m) => (m.deaths === 0 ? m.kills + m.assists : (m.kills + m.assists) / m.deaths)) / n;

  const ratings = samples.map(matchRating);
  const ratingMean = ratings.reduce((s, v) => s + v, 0) / n;
  // 波动越小越稳定；样本只有 1 场时不给满分
  const consistency = n < 2 ? 0.5 : clamp01(1 - stdev(ratings) / Math.max(0.08, ratingMean));

  // 大乱斗/斗魂没有补刀概念：按每局各自的模式归一，混合模式汇总时才不会失真
  const aramCount = samples.filter((m) => isAramLike(m.mode)).length;
  const farmingPerMatch = samples.map((m) => {
    const gold = perMinute(m.gold, m.durationSec);
    const cs = perMinute(m.cs, m.durationSec);
    return isAramLike(m.mode)
      ? clamp01(gold / 520)
      : clamp01(cs / 8.5) * 0.6 + clamp01(gold / 430) * 0.4;
  });
  const farming = farmingPerMatch.reduce((s, v) => s + v, 0) / n;
  const mostlyAram = aramCount * 2 >= n;

  // 缺队内总击杀时改用「助攻频率 + 视野控制 + 治疗/护盾」，避免直接判成 0 分
  const teamContribFallback =
    samples.reduce((s, m) => {
      const durMin = Math.max(1, m.durationSec / 60);
      const aPerMin = m.assists / durMin;
      const vPerMin = m.visionScore / durMin;
      const util =
        ((m.healingDone ?? 0) + (m.shieldDone ?? 0)) / 12000 + (m.ccScore ?? 0) / 45;
      const ratio = isAramLike(m.mode)
        ? clamp01(aPerMin / 0.9) * 0.7 + clamp01(util) * 0.3
        : clamp01(aPerMin / 0.55) * 0.55 + clamp01(vPerMin / 1.4) * 0.3 + clamp01(util) * 0.15;
      return s + ratio;
    }, 0) / n;

  const dims: GrowthDimension[] = [
    {
      key: "damage",
      label: DIMENSION_LABELS[0],
      ratio: clamp01(damagePerMin / 1100),
      detail: `每分钟 ${Math.round(damagePerMin)} 伤害`,
    },
    {
      key: "survival",
      label: DIMENSION_LABELS[1],
      ratio: clamp01(1 - deathsPerMin / 0.45),
      detail: `每分钟 ${deathsPerMin.toFixed(2)} 次阵亡`,
    },
    {
      key: "farming",
      label: DIMENSION_LABELS[2],
      ratio: farming,
      detail: mostlyAram
        ? `每分钟 ${Math.round(goldPerMin)} 金币`
        : `每分钟 ${csPerMin.toFixed(1)} 补刀 · ${Math.round(goldPerMin)} 金币`,
    },
    {
      key: "teamfight",
      label: DIMENSION_LABELS[3],
      ratio: hasTeamKills ? clamp01(kpRaw / 0.72) : teamContribFallback,
      detail: hasTeamKills
        ? `参团率 ${Math.round(kpRaw * 100)}%`
        : mostlyAram
          ? `每分钟 ${assistsPerMin.toFixed(2)} 次助攻`
          : `每分钟 ${assistsPerMin.toFixed(2)} 助攻 · ${visionPerMin.toFixed(1)} 视野/分`,
    },
    {
      key: "participation",
      label: DIMENSION_LABELS[4],
      ratio: clamp01(killParticipationPerMin / 1.1),
      detail: `每分钟 ${killParticipationPerMin.toFixed(2)} 次击杀参与`,
    },
    {
      key: "consistency",
      label: DIMENSION_LABELS[5],
      ratio: consistency,
      detail: n < 2 ? "样本不足" : `单局波动 ${(stdev(ratings) * 100).toFixed(1)}`,
    },
  ];

  // 与对局流水 / 总览采用同一套 400..3000 评分口径，避免页面上下出现两套冲突分制
  const agg = aggregatePlayerScore(samples, tierRules);
  const overall =
    agg.validCount > 0
      ? scope === "champion" && n < 4
        ? agg.avgScore
        : agg.adjustedScore
      : Math.round(
          samples.reduce((acc, m) => acc + scoreSingleMatch(m, tierRules).score, 0) / n,
        );

  return {
    scope,
    championId,
    championName,
    sample: n,
    winRate: Math.round(winRate * 100),
    avgKda: Math.round(avgKda * 10) / 10,
    overall,
    dims,
    confidence: n >= 10 ? "high" : n >= 4 ? "medium" : "low",
  };
}

/** 返回该账号使用最多的几个英雄，供切换查看 */
export function listPlayedChampions(
  matches: MatchParticipantStats[],
  limit = 5,
): Array<{ championId: number; championName: string; sample: number }> {
  const map = new Map<number, { championId: number; championName: string; sample: number }>();
  for (const m of matches) {
    if (m.isSelf === false) continue;
    const existing = map.get(m.championId);
    if (existing) existing.sample += 1;
    else
      map.set(m.championId, {
        championId: m.championId,
        championName: m.championName,
        sample: 1,
      });
  }
  return [...map.values()].sort((a, b) => b.sample - a.sample).slice(0, limit);
}
