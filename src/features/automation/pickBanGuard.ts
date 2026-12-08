export interface BanPickDecision {
  action: "pick" | "ban" | "skip";
  championId: number | null;
  reason: string;
}

/**
 * 智能禁用决策（内置队友预选防误 Ban 保护）
 * 若候选禁选英雄正被任一队友预选（hover），自动跳过并继续向下顺位查找安全替代，绝不误 Ban 队友。
 */
export function resolveSafeBanTarget(params: {
  banCandidates: number[];
  allyHoverChampionIds: number[];
  unavailableChampionIds: number[];
}): BanPickDecision {
  const allySet = new Set(params.allyHoverChampionIds.filter((id) => id > 0));
  const unavailableSet = new Set(params.unavailableChampionIds.filter((id) => id > 0));

  for (const cid of params.banCandidates) {
    if (cid <= 0) continue;
    if (allySet.has(cid)) {
      continue;
    }
    if (unavailableSet.has(cid)) {
      continue;
    }
    return {
      action: "ban",
      championId: cid,
      reason: "安全禁用目标（已避让所有队友预选）",
    };
  }

  const allBlockedByAllies =
    params.banCandidates.length > 0 &&
    params.banCandidates.some((cid) => allySet.has(cid));

  return {
    action: "skip",
    championId: null,
    reason: allBlockedByAllies ? "队友已预选目标英雄，已自动跳过防误 Ban" : "无可用安全禁用目标",
  };
}

/**
 * 智能顺位预选/锁定决策（支持 1～3 顺位池）
 */
export function resolveSafePickTarget(params: {
  pickPriorityIds: number[];
  unavailableChampionIds: number[];
}): BanPickDecision {
  const unavailableSet = new Set(params.unavailableChampionIds.filter((id) => id > 0));
  for (let i = 0; i < params.pickPriorityIds.length; i++) {
    const cid = params.pickPriorityIds[i];
    if (cid > 0 && !unavailableSet.has(cid)) {
      return {
        action: "pick",
        championId: cid,
        reason: `命中第 ${i + 1} 顺位预设英雄`,
      };
    }
  }
  return {
    action: "skip",
    championId: null,
    reason: "1～3 顺位候选英雄均已被选或被禁",
  };
}

/**
 * 计算 D/F 闪现自适应后的召唤师技能槽位 [D槽, F槽]
 */
export function resolveAdaptiveSpells(params: {
  flashKey: "D" | "F";
  secondarySpellId?: number;
}): [number, number] {
  const FLASH = 4;
  const secondary = params.secondarySpellId && params.secondarySpellId !== FLASH ? params.secondarySpellId : 14;
  return params.flashKey === "D" ? [FLASH, secondary] : [secondary, FLASH];
}
