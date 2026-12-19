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
import { GENERATED_CHAMPION_SKINS } from "@/data/generatedSkins";
import snapshot from "@/data/generatedMayhem.json";

interface HeroSample {
  win: number;
  count: number;
  route: string;
  items: string[];
  stats: Record<string, number[]>;
}
const samples: Record<string, HeroSample> = snapshot.heroes;
const byKey = new Map(Object.values(GENERATED_CHAMPION_SKINS).flatMap((c) =>
  [[c.key.toLowerCase(), c.title], [c.name, c.title]] as const));
export function mayhem(champion: string | number): HeroSample | undefined {
  return samples[resolveHaidouHeroName(champion) ?? ""];
}

// 同品质基线按该英雄各强化的样本数加权。分母是选择记录，不等同于独立对局。
const tierCache = new WeakMap<HeroSample, Record<string, number>>();
const tierByName: Record<string, string> = snapshot.tiers;
function tierRate(sample: HeroSample, tier: string) {
  let rates = tierCache.get(sample);
  if (!rates) {
    const totals = new Map<string, { weighted: number; n: number }>();
    for (const [name, [wr, , n]] of Object.entries(sample.stats)) {
      const key = tierByName[name];
      const row = totals.get(key) ?? { weighted: 0, n: 0 };
      row.weighted += wr * n;
      row.n += n;
      totals.set(key, row);
    }
    rates = Object.fromEntries([...totals].map(([key, row]) => [key, row.weighted / row.n]));
    tierCache.set(sample, rates);
  }
  return rates[tier];
}

/**
 * 把攻略备注改成直白的「什么情况 / 会怎样」：去掉来源口吻，含糊的重叠类备注直接说清后果。
 */
function plainNote(reason: string | undefined): string | undefined {
  if (!reason) return undefined;
  const text = reason.replace(/^虎牙攻略观点\s*·\s*/, "").trim();
  if (!text) return undefined;
  if (text.includes("和大招效果重叠")) {
    return "大招本身已经免控、开大就进免疫状态，再拿它效果重叠，基本等于白占一个强化位，不建议选。";
  }
  if (text.includes("重叠")) {
    return "和英雄本身的效果重叠，再拿收益很低，通常不如换成别的强化。";
  }
  return text;
}

export function cardInsight(champion: number, name: string) {
  const hero = getHaidouHeroStat(champion);
  const warning = hero?.trapAugments.find((a) => a.name === name);
  const sample = mayhem(champion);
  const [win, pick, count] = sample?.stats[name] ?? [];
  const reliable = count >= 100;
  const delta = sample ? win - sample.win : NaN;
  const sameTier = sample && tierRate(sample, tierByName[name]);
  // 编辑规则，非因果推断。单独一条攻略意见不决定评级。
  const trap = Boolean(warning && count >= 1000 && delta <= -4 &&
    sameTier !== undefined && sameTier - win >= 3);
  const caution = warning && !trap ? (reliable ? "按需" : "待核") : undefined;
  const grade = !reliable || caution ? undefined :
    delta >= 3 ? "S" : delta >= 1 ? "A" : delta >= -2 ? "B" : "C";
  const note = warning?.reason ?? hero?.specialAugments.find((a) => a.name === name)?.reason;
  const reason = champion === 145 && name === "老练狙神"
    ? "只在远程消耗流里考虑：W 丢出去后走出圈也能减冷却；如果更依赖技能急速循环，收益会小一些。"
    : plainNote(note);
  return { trap, caution, win, pick, count, grade, reason, reliable, sameTier } as const;
}

/** 悬停提示用的一句话说明：先讲什么情况，再给一条胜率，不堆统计口径 */
export function insightText(champion: number, name: string) {
  const r = cardInsight(champion, name);
  if (!mayhem(champion)) return "";
  const lines: string[] = [];
  if (r.reason) lines.push(r.reason);
  if (r.count > 0) {
    lines.push(
      `该英雄拿它胜率 ${r.win.toFixed(1)}%${r.count ? `（${r.count.toLocaleString("zh-CN")} 场）` : ""}`,
    );
  } else {
    lines.push("该英雄还没有这个强化的样本");
  }
  if (r.trap) lines.push("胜率明显偏低，不建议选。");
  return lines.join("\n");
}

export { HAIDOU_DATA_META, HAIDOU_COMMON, HAIDOU_CHANGELOGS, HAIDOU_ARTICLES };

/** 中文英雄名（虎牙数据集的 key） */
const heroNames = Object.keys(HAIDOU_HERO_STATS);

/** 公开的解析入口：把英雄标识解析成虎牙数据集里的中文名 */
export function haidouHeroName(champion: string | number): string | null {
  return resolveHaidouHeroName(champion);
}

/**
 * 把各种英雄标识（中文名 / 别名 / 英文 key / 数字 id）统一解析成虎牙数据集的中文名。
 */
function resolveHaidouHeroName(input: string | number): string | null {
  const raw = String(input ?? "").trim();
  if (!raw) return null;

  const title = GENERATED_CHAMPION_SKINS[Number(raw)]?.title ?? byKey.get(raw.toLowerCase());
  if (title && HAIDOU_HERO_STATS[title]) return title;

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
  if (!name) return null;
  const stat = HAIDOU_HERO_STATS[name];
  return samples[name] ? { ...stat, winRate: samples[name].win,
    trapAugments: stat.trapAugments.filter((a) => Object.hasOwn(snapshot.tiers, a.name)),
  } : stat;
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
  .map((name) => ({ name, winRate: samples[name]?.win ?? HAIDOU_HERO_STATS[name].winRate }))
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
    rankChange: samples[name] ? 0 : HAIDOU_HERO_STATS[name].winRateRankChange,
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
 * 明确包含当前英雄；不跨英雄套用其他分支。
 */
interface HaidouComboPick {
  comboName: string;
  variantName: string;
  items: string[];
  /** true = 命中了该英雄专属分支；false = 用的是组合主推分支 */
  exact: boolean;
}

export function getHaidouCombosForHero(champion: string | number): HaidouComboPick[] {
  const name = resolveHaidouHeroName(champion);
  if (!name) return [];

  const picks: HaidouComboPick[] = [];
  const combos: HaidouCombination[] = HAIDOU_COMBINATIONS;
  for (const combo of combos) {
    const variants = combo.combinations as Array<{
      name?: string;
      items?: Array<{ name: string }>;
      heros?: string[];
    }>;
    for (const pick of variants) {
      if (!(pick.items?.length ?? 0) || !pick.heros?.includes(name)) continue;
      picks.push({
        comboName: combo.name.replace(/推荐玩法$/, ""),
        variantName: pick.name ?? "",
        items: (pick.items ?? []).map((i) => i.name),
        exact: true,
      });
    }
  }
  return picks;
}

export function getHaidouComboForHero(champion: string | number): HaidouComboPick | null {
  return getHaidouCombosForHero(champion)[0] ?? null;
}
