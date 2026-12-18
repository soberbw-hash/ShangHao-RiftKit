import { CHAMPIONS_DB, STATIC_KNOWLEDGE_META } from "@/data/knowledgeBase";

export type BalanceMode = "aram" | "aram_hex";

export interface ModeBalanceModifier {
  championId: number;
  mode: BalanceMode;
  patch: string;
  damageDealtPct: number;
  damageTakenPct: number;
  healingPct?: number;
  shieldPct?: number;
  abilityHaste?: number;
}

export function currentDataPatch(): string {
  return STATIC_KNOWLEDGE_META.patch.replace(/\s*\(.*\)$/, "").trim();
}

/**
 * 模式平衡修正：按「模式 + 英雄 + 版本」查询，独立于英雄基础资料。
 *
 * 目前数据来自本地英雄库快照（海克斯大乱斗/大乱斗共用同一套修正）；
 * 版本不同直接返回 null，避免拿旧版本修正当当前版本。
 */
export function getModeBalance(
  championId: number,
  mode: BalanceMode = "aram",
  patch: string = currentDataPatch(),
): ModeBalanceModifier | null {
  if (patch !== currentDataPatch()) return null;
  const meta = CHAMPIONS_DB.find((c) => c.id === championId);
  if (!meta) return null;
  const m = meta.aramModifier;
  return {
    championId,
    mode,
    patch,
    damageDealtPct: m.damageDealtPct,
    damageTakenPct: m.damageTakenPct,
    healingPct: m.healingPct,
    shieldPct: m.shieldPct,
    abilityHaste: m.abilityHaste,
  };
}
