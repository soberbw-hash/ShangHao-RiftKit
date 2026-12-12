import { AUGMENTS_DB, CHAMPIONS_DB } from "@/data/knowledgeBase";
import {
  getHaidouAugmentStat,
  getHaidouHeroStat,
  haidouAugmentGrade,
} from "@/data/haidouData";
import type { AugmentMeta, ChampionMeta } from "@/types/domain";

/** 带海斗真实数据的推荐项：在原有 AugmentMeta 上补充胜率、评级和适配理由 */
interface AugmentRecommendation extends AugmentMeta {
  haidouWinRate?: number;
  haidouGrade?: "S" | "A" | "B" | "C";
  haidouReason?: string;
}

interface ChampionAugmentRecommendation {
  champion: ChampionMeta;
  prismatic: AugmentRecommendation[];
  gold: AugmentRecommendation[];
  silver: AugmentRecommendation[];
  reason: string;
  /** 虎牙数据是否命中（未命中时退回关键词评分） */
  haidouBacked: boolean;
  /** 该英雄海斗胜率 */
  haidouWinRate?: number;
}

const ARCHETYPE_KEYWORDS: Record<ChampionMeta["archetype"], string[]> = {
  mage: ["魔法", "法术", "技能", "冷却", "暴击", "回归", "递归", "大法师", "珠光", "巫术", "蓝", "法强"],
  assassin: ["穿甲", "爆发", "位移", "冲刺", "隐身", "暴击", "欺诈", "处决", "斩杀", "冷却", "全凭身法"],
  marksman: ["攻速", "暴击", "普攻", "射手", "踢踏", "双重", "灵巧", "风筝", "攻击", "瞄准", "射程"],
  fighter: ["攻击", "吸血", "全能", "技能", "冲拳", "护盾", "生命", "格斗", "物理", "重伤", "持续"],
  tank: ["生命", "护甲", "魔抗", "护盾", "巨像", "巨人", "体型", "控制", "回复", "心之钢", "反伤"],
  support: ["护盾", "治疗", "辅助", "队友", "冷却", "加速", "唤醒", "龙魂", "增益", "减速"],
};

const ARCHETYPE_REASON: Record<ChampionMeta["archetype"], string> = {
  mage: "优先「技能循环 / 技能暴击 / 法强转化」流派，大幅拉高远程消耗与爆发上限。",
  assassin: "优先「高爆发 / 位移突进 / 技能冷却重置」海克斯，提升切入与收割容错。",
  marksman: "优先「攻速上限 / 普攻特效 / 射程机动」海克斯，拉满持续走 A 输出。",
  fighter: "优先「普攻减 CD / 续航吸血 / 坦度半肉」海克斯，兼顾粘人与拼刺刀能力。",
  tank: "优先「体型血量 / 控制护盾 / 承伤回复」海克斯，稳固前排开团与抗伤。",
  support: "优先「治疗护盾增益 / 技能急速 / 团队光环」海克斯，放大保护与控制收益。",
};

function scoreAugmentFit(aug: AugmentMeta, champ: ChampionMeta): number {
  let score = 0;
  const hay = `${aug.name} ${aug.category} ${aug.description} ${aug.fitRoles}`.toLowerCase();
  const kws = ARCHETYPE_KEYWORDS[champ.archetype] ?? [];
  for (const kw of kws) {
    if (hay.includes(kw)) score += 12;
  }
  if (champ.damageType === "AP" && (hay.includes("法") || hay.includes("魔") || hay.includes("技能"))) {
    score += 14;
  }
  if (champ.damageType === "AD" && (hay.includes("物理") || hay.includes("攻击") || hay.includes("攻速") || hay.includes("暴击"))) {
    score += 14;
  }
  if (champ.damageType === "MIXED" && (hay.includes("混") || hay.includes("物理转魔法") || hay.includes("法术射手"))) {
    score += 18;
  }
  if (hay.includes(champ.name.toLowerCase())) score += 40;
  if (aug.category.includes("通用")) score += 4;
  return score;
}

/** 为任意英雄生成当前模式专属的 棱彩 / 金色 / 银色 海克斯强化推荐。
 *
 * 排序优先级（海克斯大乱斗）：
 *   1. 虎牙数据里该英雄的「专属海克斯」——真实对局统计，最高优先
 *   2. 虎牙海克斯胜率 + S/A/B/C 评级——用真实数据重排
 *   3. 关键词/羁绊评分——虎牙数据未收录时的兜底
 * 斗魂竞技场仍走原关键词逻辑（虎牙数据只覆盖海斗）。
 */
export function recommendAugmentsForChampion(
  championId: number,
  mode: "海克斯大乱斗" | "斗魂竞技场" = "海克斯大乱斗",
): ChampionAugmentRecommendation {
  const champ = CHAMPIONS_DB.find((c) => c.id === championId) ?? CHAMPIONS_DB[0];
  const pool = AUGMENTS_DB.filter((a) => a.mode === mode);

  // 虎牙海斗数据（仅海斗模式）
  const heroStat = mode === "海克斯大乱斗" ? getHaidouHeroStat(champ.id) : null;
  const special = new Map<string, string>();
  const trap = new Set<string>();
  if (heroStat) {
    for (const ref of heroStat.specialAugments ?? []) special.set(ref.name, ref.reason ?? "");
    for (const ref of heroStat.trapAugments ?? []) trap.add(ref.name);
  }

  const enriched = pool.map((aug) => {
    const stat = mode === "海克斯大乱斗" ? getHaidouAugmentStat(aug.name) : null;
    const item: AugmentRecommendation = { ...aug };
    if (stat) {
      item.haidouWinRate = stat.winRate;
      item.haidouGrade = haidouAugmentGrade(stat.winRate);
    }
    if (special.has(aug.name)) item.haidouReason = special.get(aug.name);
    return item;
  });

  const score = (item: AugmentRecommendation) => {
    let s = scoreAugmentFit(item, champ);
    if (special.has(item.name)) s += 200; // 英雄专属：压倒性优先
    if (trap.has(item.name)) s -= 150; // 避坑：强降权
    if (typeof item.haidouWinRate === "number") s += item.haidouWinRate; // 胜率作为排序权重
    return s;
  };

  const scored = enriched
    .map((aug) => ({ aug, score: score(aug) }))
    .sort((a, b) => b.score - a.score);

  const pickByTier = (tier: AugmentMeta["tier"], count: number) =>
    scored.filter((x) => x.aug.tier === tier).slice(0, count).map((x) => x.aug);

  return {
    champion: champ,
    prismatic: pickByTier("棱彩", 4),
    gold: pickByTier("金色", 4),
    silver: pickByTier("银色", 4),
    reason: heroStat
      ? `虎牙海斗数据：胜率 ${heroStat.winRate?.toFixed(2) ?? "--"}%，优先专属强化并避开坑选项。`
      : ARCHETYPE_REASON[champ.archetype],
    haidouBacked: Boolean(heroStat),
    haidouWinRate: heroStat?.winRate,
  };
}
