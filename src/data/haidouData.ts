/**
 * 海斗专属数据查询层。
 *
 * 把 scripts/fetch_haidou_data.py 抓下来的公开数据接到现有数据体系：
 * - 主库（CHAMPIONS_DB / AUGMENTS_DB / ITEMS_DB）继续负责 id、图标、技能等基础信息
 * - 本模块补充海斗模式专属的胜率、评级、英雄×海克斯适配、组合玩法与出装流派
 *
 * 数据源与抓取方式见 scripts/fetch_haidou_data.py。
 */
import {
  HAIDOU_ARTICLES,
  HAIDOU_AUGMENT_STATS,
  HAIDOU_CHANGELOGS,
  HAIDOU_COMBINATIONS,
  HAIDOU_COMMON,
  HAIDOU_DATA_META,
  HAIDOU_HERO_STATS,
  HAIDOU_ITEM_STATS,
  type HaidouAugmentStat,
  type HaidouCombination,
  type HaidouHeroStat,
  type HaidouItemStat,
} from "@/data/generatedHaidou";
import { GENERATED_CHAMPION_ALIASES } from "@/data/generatedChampions";

export { HAIDOU_DATA_META, HAIDOU_COMMON, HAIDOU_CHANGELOGS, HAIDOU_ARTICLES };

/** 中文英雄名（虎牙数据集的 key） */
const heroNames = Object.keys(HAIDOU_HERO_STATS);

/**
 * 把各种英雄标识（中文名 / 别名 / 英文 key / 数字 id）统一解析成虎牙数据集的中文名。
 */
function resolveHaidouHeroName(input: string | number): string | null {
  const raw = String(input ?? "").trim();
  if (!raw) return null;

  // 数字 id / 英文 key 先过别名表（generatedChampions 里是 name -> LolName）
  const english = GENERATED_CHAMPION_ALIASES[raw];
  if (english) {
    const hit = heroNames.find((cn) => cn === english || GENERATED_CHAMPION_ALIASES[cn] === english);
    if (hit) return hit;
  }

  // 直接命中中文名
  if (HAIDOU_HERO_STATS[raw]) return raw;

  // 命中中文别名（如「火女」-> 黑暗之女）
  const hit = heroNames.find((cn) => {
    const stat = HAIDOU_HERO_STATS[cn];
    return stat.alias?.includes(raw);
  });
  return hit ?? null;
}

/** 取某英雄的海斗数据（胜率、强度变化、专属/避坑海克斯） */
export function getHaidouHeroStat(champion: string | number): HaidouHeroStat | null {
  const name = resolveHaidouHeroName(champion);
  return name ? HAIDOU_HERO_STATS[name] ?? null : null;
}

/**
 * 英雄强度评级：按胜率分档，对齐官方页面的 T1–T5 直觉。
 * 胜率越高档位越小；具体阈值仅为展示分层，不代表官方分级口径。
 */
export function haidouHeroTier(winRate: number): "T1" | "T2" | "T3" | "T4" | "T5" {
  if (winRate >= 53) return "T1";
  if (winRate >= 51) return "T2";
  if (winRate >= 49) return "T3";
  if (winRate >= 47) return "T4";
  return "T5";
}

/** 按胜率全量排一次名，只算一次；选人卡片需要「第几名 / 共多少英雄」 */
const HERO_RANKING = heroNames
  .map((name) => ({ name, winRate: HAIDOU_HERO_STATS[name].winRate }))
  .sort((a, b) => b.winRate - a.winRate)
  .map((item, index) => ({ ...item, rank: index + 1 }));

const HERO_RANK_BY_NAME = new Map(HERO_RANKING.map((item) => [item.name, item]));

interface HaidouHeroRank {
  rank: number;
  total: number;
  winRate: number;
  /** 相对上一期排名变化，正数代表名次上升 */
  rankChange: number;
}

/** 海斗英雄胜率排名；找不到该英雄时返回 null（不能伪造数据） */
export function getHaidouHeroRank(champion: string | number): HaidouHeroRank | null {
  const name = resolveHaidouHeroName(champion);
  if (!name) return null;
  const row = HERO_RANK_BY_NAME.get(name);
  if (!row) return null;
  return {
    rank: row.rank,
    total: HERO_RANKING.length,
    winRate: row.winRate,
    rankChange: HAIDOU_HERO_STATS[name].winRateRankChange,
  };
}

/** 取某海克斯的海斗数据（胜率、稀有度、适配位置、推荐/避坑装备、版本变更） */
export function getHaidouAugmentStat(name: string): HaidouAugmentStat | null {
  return HAIDOU_AUGMENT_STATS[name] ?? null;
}

/** 海克斯 S/A/B/C 评级：按胜率分档，供三选一浮层展示 */
export function haidouAugmentGrade(winRate: number): "S" | "A" | "B" | "C" {
  if (winRate >= 57) return "S";
  if (winRate >= 54) return "A";
  if (winRate >= 51) return "B";
  return "C";
}

/** 取某装备的海斗专属信息（价格、图标、类型、别名） */
export function getHaidouItemStat(name: string): HaidouItemStat | null {
  return HAIDOU_ITEM_STATS[name] ?? null;
}

/**
 * 给某个英雄挑一套「真的适用于他」的海斗出装。
 *
 * 组合玩法是多人共用的，同一套组合里不同英雄对应不同分支（穿甲流 / 奶盾流 / 攻速流…）。
 * 只取「第一套带装备的分支」会把阿狸配成穿甲刺客流，所以这里要求分支的英雄名单
 * 明确包含当前英雄；只有当顶层 heroes 命中、又没有专属分支时，才退回主推分支。
 */
interface HaidouComboPick {
  comboName: string;
  variantName: string;
  items: string[];
  /** true = 命中了该英雄专属分支；false = 用的是组合主推分支 */
  exact: boolean;
}

export function getHaidouComboForHero(champion: string | number): HaidouComboPick | null {
  const name = resolveHaidouHeroName(champion);
  if (!name) return null;

  const combos: HaidouCombination[] = HAIDOU_COMBINATIONS;
  for (const combo of combos) {
    const variants = combo.combinations as Array<{
      name?: string;
      items?: Array<{ name: string }>;
      heros?: string[];
    }>;
    const withItems = variants.filter((v) => (v.items?.length ?? 0) > 0);

    const own = withItems.find((v) => v.heros?.includes(name));
    const fallback = combo.heroes?.includes(name) ? withItems[0] : undefined;
    const pick = own ?? fallback;
    if (!pick) continue;

    return {
      comboName: combo.name.replace(/推荐玩法$/, ""),
      variantName: pick.name ?? "",
      items: (pick.items ?? []).map((i) => i.name),
      exact: Boolean(own),
    };
  }
  return null;
}
