/**
 * 海克斯「联动」信息（借鉴 ARAM Hextech Wiki 的 Synergy / 推荐出装 思路）：
 * - 联动组合：ARAMKit 里该英雄「本海克斯 + 另一海克斯」双拿的样本胜率
 * - 推荐装备：优先用有胜率证据的「海克斯 × 装备」联动（ARAMKit links），
 *   没有证据时退回机制规则建议（suggestGear），最多 3 件
 *
 * 全部基于已有数据，不新造结论；「联动」标签只在样本够厚且明显高于英雄自身胜率时亮起。
 */
import { suggestGear } from "./BuildLab";
import { aramHeroBase, matchingGear, matchingPairs } from "./seaStats";

export interface SynergyItem {
  name: string;
  id?: number;
  reason: string;
}

export interface AugmentSynergy {
  /** 最强联动组合（双海克斯样本） */
  pair: { partner: string; win: number; n: number } | null;
  /** 是否够格打「联动」标签：样本 ≥ 200 且组合胜率高出该英雄胜率 2 个百分点 */
  strong: boolean;
  /** 推荐装备（最多 3 件，有联动证据优先，其次机制规则） */
  items: SynergyItem[];
}

/** 联动标签的样本门槛与胜率差阈值（写死在一处，方便以后校准） */
const SYNERGY_MIN_GAMES = 200;
const SYNERGY_MIN_DELTA = 2;

export function augmentSynergy(heroId: number, augName: string): AugmentSynergy {
  // 联动组合胜率来自 ARAMKit，必须用 ARAMKit 自己的英雄基础胜率做基准；
  // 不能拿阿伦海斗（Alunhex）的胜率跨源比较（统计口径/人群不同）。
  const heroWin = aramHeroBase(heroId) ?? Number.NaN;

  const pairs = matchingPairs(heroId, [{ name: augName }]).filter((p) => p.hits >= 1 && p.n >= 100);
  pairs.sort((a, b) => b.win - a.win || b.n - a.n);
  const top = pairs[0];
  const pair = top
    ? { partner: top.first === augName ? top.second : top.first, win: top.win, n: top.n }
    : null;
  const strong = Boolean(
    pair &&
      pair.n >= SYNERGY_MIN_GAMES &&
      Number.isFinite(heroWin) &&
      pair.win >= heroWin + SYNERGY_MIN_DELTA,
  );

  const items: SynergyItem[] = [];
  const seen = new Set<string>();
  for (const row of matchingGear(heroId, [{ name: augName }])) {
    if (row.n < 100 || row.delta <= 0) continue;
    if (seen.has(row.item)) continue;
    seen.add(row.item);
    items.push({
      name: row.item,
      id: row.id,
      reason: `联动装备 · 胜率 ${row.win.toFixed(1)}% · 高出 ${row.delta.toFixed(1)} 个百分点 · ${row.n} 场`,
    });
    if (items.length >= 3) break;
  }
  if (items.length < 3) {
    for (const s of suggestGear(heroId, [{ name: augName }])) {
      if (s.reason.startsWith("英雄常规出装")) continue;
      if (seen.has(s.name)) continue;
      seen.add(s.name);
      items.push({ name: s.name, reason: s.reason });
      if (items.length >= 3) break;
    }
  }

  return { pair, strong, items };
}

/** 悬停提示里追加的联动文案（没有数据时返回空串） */
export function synergyTooltip(syn: AugmentSynergy, augName: string): string {
  const lines: string[] = [];
  if (syn.pair) {
    lines.push(
      `联动组合：${augName} + ${syn.pair.partner} · 胜率 ${syn.pair.win.toFixed(1)}%（${syn.pair.n.toLocaleString("zh-CN")} 场）`,
    );
  }
  for (const it of syn.items) lines.push(`推荐装备：${it.name} — ${it.reason}`);
  return lines.join("\n");
}
