/**
 * 海斗「流派」数据层：把虎牙海斗组合数据整理成带评级（SSS~C）、玩法说明、
 * 核心海克斯、核心出装的流派列表，供出装面板、攻略页、自动导装与局内出装跟随共用。
 *
 * 评级口径：用该流派核心海克斯在「本英雄」上的海斗实测胜率，相对本英雄整体胜率的差值分档；
 * 样本不足 100 场时降档处理，避免小样本极端值霸榜；没有实测数据时退回全英雄均值 / 中性 B。
 */
import { HAIDOU_AUGMENT_STATS, HAIDOU_COMBINATIONS } from "@/data/generatedHaidou";
import { haidouHeroName, mayhem } from "@/data/haidouData";
import type { ChampionMeta } from "@/types/domain";

export type StyleGrade = "SSS" | "SS" | "S" | "A" | "B" | "C";

const STYLE_GRADE_ORDER: Record<StyleGrade, number> = {
  SSS: 6,
  SS: 5,
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

interface HaidouStyle {
  id: string;
  title: string;
  /** 模式 / 定位短标签，如「海斗」「战士流」 */
  tag: string;
  grade: StyleGrade;
  /** 一句话怎么玩 */
  summary: string;
  /** 完整流派说明（含锻体优先度等） */
  brief: string;
  /** 核心海克斯（按核心程度 + 实测强度排序，最多 3 个） */
  coreAugments: string[];
  /** 核心出装（仅核心装，最多 6 件） */
  coreItems: string[];
  /** 供商店 / 出装跟随使用的装备顺序（同样只保留核心范围） */
  items: string[];
  winRate?: number;
  pickRate?: number;
  sample?: number;
}

interface RawItem {
  name?: string;
  reason?: string;
  core?: boolean;
}
interface RawAugment {
  name?: string;
  reason?: string;
  core?: boolean;
}
interface RawVariant {
  name?: string;
  description?: string;
  items?: RawItem[];
  augments?: RawAugment[];
  heros?: string[];
}
interface RawCombo {
  name?: string;
  description?: string;
  augments?: RawAugment[];
  combinations?: RawVariant[];
}

function stripAugPrefix(name: string): string {
  return name.replace(/^(任务|升级)\s*[:：]\s*/, "").trim();
}

function cleanItemName(name: string): string {
  return name.replace(/\s*[xX×]\s*\d+$/, "").trim();
}

function firstSentence(text: string, maxLen = 96): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const m = clean.match(/^.+?[。！？!?]/);
  const sentence = (m ? m[0] : clean).trim();
  return sentence.length > maxLen ? sentence.slice(0, maxLen - 1) + "…" : sentence;
}

/** 评级：差值（本英雄该海克斯胜率 - 本英雄整体胜率）分档，样本不足降档 */
function gradeForStyle(
  winRate: number | undefined,
  heroWin: number,
  sample: number,
): StyleGrade {
  if (typeof winRate !== "number" || !Number.isFinite(winRate)) return "B";
  const delta = winRate - heroWin;
  const reliable = sample === 0 || sample >= 100;
  if (!reliable) {
    if (delta >= 2.5) return "B";
    return "C";
  }
  if (delta >= 5) return "SSS";
  if (delta >= 3.5) return "SS";
  if (delta >= 2) return "S";
  if (delta >= 0) return "A";
  if (delta >= -2.5) return "B";
  return "C";
}

/** 峡谷流派评级：按英雄 OP.GG 档位映射到同一套 SSS~C 体系 */
export function canyonGrade(champ: ChampionMeta, isMain: boolean): StyleGrade {
  const base: StyleGrade =
    champ.tier === "T1" ? "S" : champ.tier === "T2" ? "A" : champ.tier === "T3" ? "B" : "C";
  if (isMain) return base;
  const order: StyleGrade[] = ["C", "B", "A", "S"];
  return order[Math.min(order.length - 1, order.indexOf(base) + 1)] ?? base;
}

export function canyonSummary(champ: ChampionMeta, title: string): string {
  return `按「${title}」走常规峡谷路线：优先凑齐核心装，再按局势补防装或穿透装。${champ.archetype === "tank" ? "前排先手开团、稳住承伤。" : champ.archetype === "support" ? "跟团保排，优先保证技能循环。" : "对线期稳住发育，中期围绕核心装打团。"}`;
}

interface HeroAugStat {
  win: number;
  pick: number;
  count: number;
  name: string;
}

function matchHeroStats(
  stats: Record<string, number[]>,
  candidates: string[],
): HeroAugStat | null {
  const wanted = candidates.map(stripAugPrefix).filter(Boolean);
  if (!wanted.length) return null;
  const hits: HeroAugStat[] = [];
  for (const [key, tuple] of Object.entries(stats)) {
    const [win, pick, count] = tuple;
    const k = stripAugPrefix(key);
    if (!Number.isFinite(win) || !Number.isFinite(count) || count <= 0) continue;
    const matched = wanted.some(
      (c) => c === k || k.includes(c) || c.includes(k) || (k.length >= 2 && c.endsWith(k)),
    );
    if (matched) hits.push({ name: key, win, pick: Number.isFinite(pick) ? pick : 0, count });
  }
  if (!hits.length) return null;
  const reliable = hits.filter((h) => h.count >= 100);
  const pool = reliable.length ? reliable : hits;
  pool.sort((a, b) => b.win - a.win || b.count - a.count);
  return pool[0];
}

function globalWinRate(candidates: string[]): number | undefined {
  const entries = Object.entries(HAIDOU_AUGMENT_STATS);
  for (const raw of candidates) {
    const want = stripAugPrefix(raw);
    if (!want) continue;
    const exact = HAIDOU_AUGMENT_STATS[raw] ?? HAIDOU_AUGMENT_STATS[want];
    if (exact) return exact.winRate;
    const hit = entries.find(([k]) => {
      const key = stripAugPrefix(k);
      return key === want || key.includes(want) || want.includes(key);
    });
    if (hit) return hit[1].winRate;
  }
  return undefined;
}

function variantAugmentCandidates(variant: RawVariant, combo: RawCombo): string[] {
  const core = [
    ...(variant.augments ?? []).filter((a) => a?.core === true).map((a) => a.name ?? ""),
    ...(combo.augments ?? []).filter((a) => a?.core === true).map((a) => a.name ?? ""),
  ];
  const all = [
    ...(variant.augments ?? []).map((a) => a.name ?? ""),
    ...(combo.augments ?? []).map((a) => a.name ?? ""),
  ];
  const tokens = (combo.name ?? "").split(/[+＋]/).map((s) => s.trim());
  const ordered = [...core, ...all, ...tokens].map((s) => s.trim()).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of ordered) {
    const k = stripAugPrefix(name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(name);
  }
  return out;
}

function cleanComboName(name: string): string {
  return name
    .replace(/推荐玩法$/, "")
    .replace(/^【常规玩法】/, "")
    .replace(/（[^）]*海斗[^）]*）/g, "")
    .trim();
}

function buildStyleTitle(combo: RawCombo, variant: RawVariant, variantCount: number): string {
  const comboName = cleanComboName(combo.name ?? "");
  const variantName = (variant.name ?? "").trim();
  if (!variantName) return comboName || "海斗流派";
  if (!comboName) return variantName;
  if (comboName === variantName || variantName.includes(comboName)) return variantName;
  if (comboName.includes(variantName)) return comboName;
  // 同一个组合有多个流派分支时：把「XX流」拆成前缀 + 分支名，避免出现重名或「XX流YY流」
  if (variantCount > 1 && comboName.endsWith("流")) {
    const base = comboName.slice(0, -1);
    if (variantName.includes(base)) return variantName;
    return `${base}${variantName}`;
  }
  // 单个分支：组合名本身已经是完整玩法名（如「自爆流」「踢踏舞跑酷流」）就直接用
  if (variantCount === 1 && (comboName.endsWith("流") || comboName.length >= 6)) return comboName;
  return `${comboName}${variantName}`;
}

function buildCoreItems(variant: RawVariant): string[] {
  const items = (variant.items ?? [])
    .map((it) => ({ name: cleanItemName(it?.name ?? ""), core: it?.core === true }))
    .filter((it) => it.name);
  const core = items.filter((it) => it.core).map((it) => it.name);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of core.length ? core : items.map((it) => it.name)) {
    if (seen.has(name)) continue;
    seen.add(name);
    out.push(name);
    if (out.length >= 6) break;
  }
  return out;
}

/**
 * 某英雄的全部海斗流派（按评级 + 胜率排序）。
 * 数据来自虎牙海斗组合表 + 该英雄海克斯实测；没有组合数据的英雄用实测出装兜底，保证人人有流派。
 */
export function haidouStylesForHero(championId: number): HaidouStyle[] {
  const sample = mayhem(championId);
  const heroName = haidouHeroName(championId);
  const heroWin = sample?.win ?? 50;
  const styleMap = new Map<string, HaidouStyle>();
  if (sample && heroName) {
    for (const raw of HAIDOU_COMBINATIONS as RawCombo[]) {
      const variants = (raw.combinations ?? []).filter(
        (v) => (v.items?.length ?? 0) > 0 && v.heros?.includes(heroName),
      );
      const variantCount = variants.length;
      for (const variant of variants) {
        const coreItems = buildCoreItems(variant);
        if (!coreItems.length) continue;
        const augCandidates = variantAugmentCandidates(variant, raw);
        const coreAugments: string[] = [];
        for (const a of [
          ...(variant.augments ?? []).filter((x) => x?.core === true).map((x) => x.name ?? ""),
          ...(raw.augments ?? []).filter((x) => x?.core === true).map((x) => x.name ?? ""),
          ...augCandidates,
        ]) {
          const name = a.trim();
          if (!name || coreAugments.includes(name)) continue;
          coreAugments.push(name);
          if (coreAugments.length >= 3) break;
        }
        const stat = matchHeroStats(sample.stats, augCandidates);
        const winRate = stat?.win ?? globalWinRate(augCandidates);
        const pickRate = stat?.pick;
        const count = stat?.count ?? 0;
        const grade = gradeForStyle(winRate, heroWin, count);
        const brief = (variant.description || raw.description || "").trim();
        const title = buildStyleTitle(raw, variant, variantCount);
        const summary =
          firstSentence(brief) ||
          `围绕「${coreAugments[0] ?? title}」走${variant.name ? `「${variant.name}」` : title}路线，按核心装顺序出装。`;
        const key = `${title}|${coreItems.join(",")}`;
        const style: HaidouStyle = {
          id: `sea-${styleMap.size}-${title}`,
          title,
          tag: "海斗",
          grade,
          summary,
          brief: brief || summary,
          coreAugments,
          coreItems,
          items: coreItems,
          winRate,
          pickRate,
          sample: count || undefined,
        };
        const prev = styleMap.get(key);
        if (!prev || STYLE_GRADE_ORDER[grade] > STYLE_GRADE_ORDER[prev.grade]) styleMap.set(key, style);
      }
    }
  }
  let styles = [...styleMap.values()];
  if (!styles.length && sample?.items?.length) {
    // 兜底：没有流派组合的英雄，用实测出装 + 推荐海克斯生成一条保底流派
    const items = sample.items.slice(0, 6);
    const grade = gradeForStyle(heroWin, 50, sample.count ?? 0);
    styles = [
      {
        id: `sea-fallback-${championId}`,
        title: `${sample.route || "主流"}流派`,
        tag: "海斗",
        grade,
        summary: `按海斗实测出装走「${sample.route || "主流"}」路线，先凑齐核心装再按局势补装。`,
        brief: `本英雄海斗实测出装：${items.join("、")}。`,
        coreAugments: [],
        coreItems: items,
        items,
        winRate: heroWin,
        sample: sample.count,
      },
    ];
  }
  styles.sort(
    (a, b) =>
      STYLE_GRADE_ORDER[b.grade] - STYLE_GRADE_ORDER[a.grade] ||
      (b.winRate ?? 0) - (a.winRate ?? 0) ||
      (b.sample ?? 0) - (a.sample ?? 0),
  );
  // 只保留评级最高的几个流派，避免同质变体堆满面板（仍保证每个英雄至少 1 个）
  styles = styles.slice(0, 6);
  return styles.map((s, idx) => ({ ...s, id: `sea-${idx}-${s.title}` }));
}
