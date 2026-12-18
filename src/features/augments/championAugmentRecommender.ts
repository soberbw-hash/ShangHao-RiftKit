import { AUGMENTS_DB, CHAMPIONS_DB } from "@/data/knowledgeBase";
import {
  cardInsight,
  getHaidouHeroStat,
} from "@/data/haidouData";
import { wilsonLowerBound } from "@/features/data-quality/quality";
import type { AugmentMeta, ChampionMeta } from "@/types/domain";

/** 带海斗真实数据的推荐项：在原有 AugmentMeta 上补充胜率、评级和适配理由 */
interface AugmentRecommendation extends AugmentMeta {
  haidouWinRate?: number;
  haidouGrade?: "S" | "A" | "B" | "C";
  caution?: "按需" | "待核";
  /** 攻略说明明确提到和英雄机制重叠（如奥拉夫 × 你摸不到）：直接列为不推荐 */
  overlap?: boolean;
  pickRate?: number;
  count?: number;
}

interface ChampionAugmentRecommendation {
  champion: ChampionMeta;
  prismatic: AugmentRecommendation[];
  gold: AugmentRecommendation[];
  silver: AugmentRecommendation[];
  traps: AugmentRecommendation[];
  cautions: AugmentRecommendation[];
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

/** 海斗只使用匹配该英雄的有效样本，斗魂使用定位与技能相性。 */
export function recommendAugmentsForChampion(
  championId: number,
  mode: "海克斯大乱斗" | "斗魂竞技场" = "海克斯大乱斗",
): ChampionAugmentRecommendation {
  const champ = CHAMPIONS_DB.find((c) => c.id === championId) ?? CHAMPIONS_DB[0];
  const pool = AUGMENTS_DB.filter((a) => a.mode === mode);

  // 虎牙海斗数据（仅海斗模式）
  const heroStat = mode === "海克斯大乱斗" ? getHaidouHeroStat(champ.id) : null;
  const traps: AugmentRecommendation[] = [];
  const cautions: AugmentRecommendation[] = [];
  const scored: { aug: AugmentRecommendation; score: number }[] = [];
  for (const a of pool) {
    if (!heroStat) {
      scored.push({ aug: a, score: scoreAugmentFit(a, champ) });
      continue;
    }
    const r = cardInsight(champ.id, a.name);
    const aug = { ...a, haidouWinRate: r.win, haidouGrade: r.grade, caution: r.caution,
      pickRate: r.pick, count: r.count };
    if (r.trap || r.caution) {
      const overlap = !r.trap && /重叠|不建议/.test(r.reason ?? "");
      (r.trap ? traps : cautions).push(overlap ? { ...aug, overlap: true } : aug);
      continue;
    }
    if (!r.reliable || r.grade === "C") continue;
    // Wilson 95% 置信下界排序：样本越少下界越低，避免小样本极端胜率霸榜。
    const score = wilsonLowerBound(r.win, r.count);
    scored.push({ aug, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const pickByTier = (tier: AugmentMeta["tier"], count: number) =>
    scored.filter((x) => x.aug.tier === tier).slice(0, count).map((x) => x.aug);

  return {
    champion: champ,
    traps,
    cautions,
    prismatic: pickByTier("棱彩", 4),
    gold: pickByTier("金色", 4),
    silver: pickByTier("银色", 4),
    reason: heroStat
      ? `海斗胜率 ${heroStat.winRate?.toFixed(2) ?? "--"}%，按英雄实测胜率与样本量排序。`
      : ARCHETYPE_REASON[champ.archetype],
    haidouBacked: Boolean(heroStat),
    haidouWinRate: heroStat?.winRate,
  };
}
