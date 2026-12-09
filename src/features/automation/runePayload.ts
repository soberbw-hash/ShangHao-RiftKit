/**
 * 符文页载荷构建与校验。
 *
 * 现状：符文写入已从界面下线（本地静态库缺少每个英雄副系的 2 个具体符文，
 * 且部分推荐引用的是旧版本已移除的符文）。为保证不覆盖用户真实符文页，
 * 界面只提供 D/F 闪现同步。
 *
 * 本模块保留下来作为「将来补全数据后重新上线符文写入」的安全闸门：
 * 任何一环无法解析都返回 ok:false，绝不允许拼出半个符文页写进客户端。
 */
import { resolveRuneId } from "@/data/lolAssets";
import type { ChampionMeta, RuneSyncPayload } from "@/types/domain";

/**
 * Data Dragon 属性碎片 ID。
 * 第三行只有「固定生命 / 护甲 / 魔法抗性」，不存在「成长生命」，
 * 静态库里出现过的该值已在 knowledgeBase 中修正为「固定生命」。
 */
const RUNE_SHARD_IDS: Record<string, number> = {
  攻速: 5008,
  适应之力: 5005,
  技能急速: 5007,
  固定生命: 5001,
};

export type RunePayloadResult =
  | { ok: true; payload: RuneSyncPayload }
  | { ok: false; reason: string };

/**
 * 从英雄静态推荐拼出可写入客户端的符文页。
 * 任何一环无法解析都直接拒绝——宁可不动用户的符文页，也不写入错误配置。
 */
export function buildRuneSyncPayload(
  champ: ChampionMeta,
  flashKey: "D" | "F",
): RunePayloadResult {
  const r = champ.recommendedRunes;

  const primaryStyleId = resolveRuneId(r.primaryTree);
  const subStyleId = resolveRuneId(r.secondaryTree);
  if (!primaryStyleId || !subStyleId) {
    return { ok: false, reason: `无法识别符文系「${r.primaryTree} / ${r.secondaryTree}」` };
  }
  if (primaryStyleId === subStyleId) {
    return { ok: false, reason: "主系与副系不能是同一棵符文树" };
  }

  const keystone = resolveRuneId(r.keystone);
  if (!keystone) {
    return { ok: false, reason: `无法识别基石符文「${r.keystone}」` };
  }

  const primaries: number[] = [];
  for (const name of r.subRunes) {
    const id = resolveRuneId(name);
    if (!id) return { ok: false, reason: `无法识别主系符文「${name}」` };
    primaries.push(id);
  }
  if (primaries.length !== 3) {
    return { ok: false, reason: `主系符文应为 3 个，当前 ${primaries.length} 个` };
  }

  const secondaries: number[] = [];
  for (const name of r.secondaryRunes ?? []) {
    const id = resolveRuneId(name);
    if (!id) return { ok: false, reason: `无法识别副系符文「${name}」` };
    secondaries.push(id);
  }
  if (secondaries.length !== 2) {
    return {
      ok: false,
      reason: `「${champ.name}」的推荐符文缺少副系（${r.secondaryTree}）的 2 个具体符文，本地静态库未收录；为避免覆盖你现有的符文页，已取消符文写入`,
    };
  }

  const shards: number[] = [];
  for (const name of r.shards) {
    const id = RUNE_SHARD_IDS[name];
    if (!id) return { ok: false, reason: `无法识别属性碎片「${name}」` };
    shards.push(id);
  }
  if (shards.length !== 3) {
    return { ok: false, reason: `属性碎片应为 3 个，当前 ${shards.length} 个` };
  }

  return {
    ok: true,
    payload: {
      championId: champ.id,
      pageName: `RiftKit · ${champ.name}`,
      primaryStyleId,
      subStyleId,
      selectedPerkIds: [keystone, ...primaries, ...secondaries, ...shards],
      flashKey,
      secondarySpellId: 14,
    },
  };
}
