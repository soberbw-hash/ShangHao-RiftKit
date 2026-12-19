/**
 * 局内「出装跟随」面板的纯计算：根据英雄的候选出装路线 + 当前已购装备 + 当前金币，
 * 判断玩家正在走哪条路线、下一件买什么、还差多少金币。
 *
 * 不依赖 React / Tauri，便于单测；装备价格由调用方传入（线上取 ITEMS_DB）。
 */
export interface FollowPreset {
  id: string;
  label: string;
  items: string[];
}

export interface FollowRoute {
  preset: FollowPreset;
  /** 这条路线里已经买到的装备（按路线顺序） */
  owned: string[];
  /** 下一件该买的装备名；六神齐全时为 null */
  next: string | null;
  /** 下一件的总价（未知为 0） */
  nextCost: number;
  /** 还差多少金币（0 表示现在买得起） */
  needGold: number;
  /** 路线里已买到的件数 */
  ownedCount: number;
}

/** 去掉「x2 / ×2」这类数量后缀，统一名称用于比对 */
export function cleanItemName(name: string): string {
  return name.replace(/\s*[xX×]\s*\d+$/, "").trim();
}

/** 「海斗 · 战士流」→「战士流」：面板上只留玩法本名 */
export function shortRouteName(label: string): string {
  return label.replace(/^(海斗|峡谷)\s*·\s*/, "").trim() || label;
}

export function pickRoute(
  presets: FollowPreset[],
  ownedItemNames: string[],
  currentGold: number,
  costOf: (name: string) => number = () => 0,
  /** 海克斯等外部线索建议的装备：同分时优先走包含它们的路线 */
  preferredItems: string[] = [],
  /** 玩家在攻略/出装面板明确选过的流派 id：没买装备时优先按它走，避免流派乱猜 */
  preferredPresetId?: string,
): FollowRoute | null {
  if (!presets.length) return null;
  const owned = new Set(ownedItemNames.map(cleanItemName).filter(Boolean));

  // 优先选「命中件数最多」的路线；同分时选「从第一件开始连续拥有」最长的（更像在沿这条路线买）；
  // 再同分时保留列表原顺序（第一条即默认推荐）。
  let best = presets[0];
  let bestScore = -1;
  for (const preset of presets) {
    let matched = 0;
    let prefix = 0;
    let prefixBroken = false;
    for (const raw of preset.items) {
      const has = owned.has(cleanItemName(raw));
      if (has) matched++;
      if (!prefixBroken) {
        if (has) prefix++;
        else prefixBroken = true;
      }
    }
    const prefSet = new Set(preferredItems.map(cleanItemName));
    let prefHits = 0;
    if (prefSet.size) {
      for (const raw of preset.items) if (prefSet.has(cleanItemName(raw))) prefHits++;
    }
    const pinned = preferredPresetId && preset.id === preferredPresetId ? 8 : 0;
    const score = matched * 10 + prefix + prefHits * 4 + pinned;
    if (score > bestScore) {
      best = preset;
      bestScore = score;
    }
  }

  const ownedInOrder: string[] = [];
  let next: string | null = null;
  for (const raw of best.items) {
    const name = cleanItemName(raw);
    if (owned.has(name)) {
      if (!ownedInOrder.includes(name)) ownedInOrder.push(name);
    } else if (next === null) {
      next = name;
    }
  }

  const nextCost = next ? Math.max(0, Math.round(costOf(next))) : 0;
  const needGold = next ? Math.max(0, nextCost - Math.max(0, Math.round(currentGold))) : 0;

  return {
    preset: best,
    owned: ownedInOrder,
    next,
    nextCost,
    needGold,
    ownedCount: ownedInOrder.length,
  };
}

/** 金币缺口文案：买得起显示「现在可买」 */
export function formatNeedGold(route: Pick<FollowRoute, "next" | "needGold">): string {
  if (!route.next) return "路线已完成";
  return route.needGold > 0 ? `还差 ${route.needGold.toLocaleString("zh-CN")} 金` : "现在可买";
}
