import type { ChampionMeta } from "@/types/domain";
import { RUNES_DB } from "@/data/knowledgeBase";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import {
  getActiveSeaStarterOptions,
  ITEM_SET_TITLE,
  type SeaStarterOptions,
  shopBlocks,
} from "./shop";

const secondary: Record<string, string[]> = {
  精密: ["凯旋", "传说：急速"],
  主宰: ["血之滋味", "终极猎人"],
  巫术: ["法力流系带", "超然"],
  坚决: ["骸骨镀层", "过度生长"],
  启迪: ["神奇之鞋", "星界洞悉"],
};

interface RuneSpec {
  id: string;
  label?: string;
  styleTag?: string;
  primaryTree: string;
  secondaryTree: string;
  keystone: string;
  subRunes: string[];
  secondaryRunes?: string[];
  shards: string[];
}

interface CompiledRunePlan {
  id: string;
  label: string;
  styleTag?: string;
  primaryTree: string;
  secondaryTree: string;
  keystone: string;
  subRunes: string[];
  primary: number;
  secondary: number;
  runes: Array<(typeof RUNES_DB)[number]>;
  perks: number[];
  shardText: string;
}

function compileRuneSpec(spec: RuneSpec): CompiledRunePlan | null {
  const main = [spec.keystone, ...spec.subRunes].map((name, slot) =>
    RUNES_DB.find((a) => a.name === name && a.tree === spec.primaryTree && a.slotIndex === slot),
  );
  const customSub = spec.secondaryRunes?.length === 2
    ? spec.secondaryRunes.map((name) =>
        RUNES_DB.find((a) => a.name === name && a.tree === spec.secondaryTree && !a.isKeystone),
      )
    : null;
  const sub =
    customSub &&
    customSub.length === 2 &&
    !customSub.some((a) => !a) &&
    customSub[0]?.slotIndex !== customSub[1]?.slotIndex
      ? customSub
      : secondary[spec.secondaryTree]?.map((name) =>
          RUNES_DB.find((a) => a.name === name && a.tree === spec.secondaryTree && !a.isKeystone),
        );
  if (
    main.length !== 4 ||
    main.some((a) => !a) ||
    !sub ||
    sub.length !== 2 ||
    sub.some((a) => !a) ||
    sub[0]?.slotIndex === sub[1]?.slotIndex ||
    spec.primaryTree === spec.secondaryTree
  ) {
    return null;
  }
  const runes = [...main, ...sub].map((rune) => rune!);
  const shards = [
    spec.shards[0] === "攻速" ? 5005 : spec.shards[0] === "技能急速" ? 5007 : 5008,
    spec.shards[1] === "适应之力" ? 5008 : spec.shards[1] === "移动速度" ? 5010 : 5001,
    spec.shards[2] === "固定生命" ? 5011 : spec.shards[2] === "韧性" ? 5013 : 5001,
  ];
  return {
    id: spec.id,
    label: spec.label ?? `${spec.primaryTree} · ${spec.keystone}`,
    styleTag: spec.styleTag,
    primaryTree: spec.primaryTree,
    secondaryTree: spec.secondaryTree,
    keystone: spec.keystone,
    subRunes: spec.subRunes,
    primary: runes[0].treeId,
    secondary: runes[4].treeId,
    runes,
    perks: [...runes.map((a) => a.id), ...shards],
    shardText: [spec.shards[0], shards[1] === 5008 ? "适应之力" : "成长生命", spec.shards[2]].join(" · "),
  };
}

/** 个性化多流派符文页（只收录玩法截然不同的备选基石，如卡特电刑 vs 征服者） */
const CURATED_ALT_RUNES: Record<number, Omit<RuneSpec, "id">[]> = {
  55: [
    {
      label: "精密 · 征服者（AD / 持续收割）",
      styleTag: "持续收割",
      primaryTree: "精密",
      keystone: "征服者",
      subRunes: ["凯旋", "传说：欢欣", "坚毅不倒"],
      secondaryTree: "主宰",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    {
      label: "主宰 · 电刑（AP 爆发）",
      styleTag: "AP 爆发",
      primaryTree: "主宰",
      keystone: "电刑",
      subRunes: ["猛然冲击", "可怖纪念品", "无情猎手"],
      secondaryTree: "精密",
      shards: ["适应之力", "适应之力", "固定生命"],
    },
  ],
  145: [
    {
      label: "精密 · 致命节奏（特效走A）",
      styleTag: "持续输出",
      primaryTree: "精密",
      keystone: "致命节奏",
      subRunes: ["气定神闲", "传说：血统", "砍倒"],
      secondaryTree: "启迪",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    {
      label: "巫术 · 奥术彗星（AP Poke）",
      styleTag: "AP 消耗",
      primaryTree: "巫术",
      keystone: "奥术彗星",
      subRunes: ["法力流系带", "超然", "焦灼"],
      secondaryTree: "启迪",
      shards: ["技能急速", "适应之力", "固定生命"],
    },
  ],
  64: [
    {
      label: "主宰 · 电刑（穿甲爆发）",
      styleTag: "穿甲爆发",
      primaryTree: "主宰",
      keystone: "电刑",
      subRunes: ["猛然冲击", "可怖纪念品", "终极猎人"],
      secondaryTree: "精密",
      shards: ["适应之力", "适应之力", "固定生命"],
    },
  ],
  54: [
    {
      label: "巫术 · 奥术彗星（AP 核爆）",
      styleTag: "AP 核爆",
      primaryTree: "巫术",
      keystone: "奥术彗星",
      subRunes: ["法力流系带", "超然", "焦灼"],
      secondaryTree: "启迪",
      shards: ["技能急速", "适应之力", "固定生命"],
    },
  ],
  103: [
    {
      label: "启迪 · 先攻（发育消耗）",
      styleTag: "先攻发育",
      primaryTree: "启迪",
      keystone: "先攻",
      subRunes: ["神奇之鞋", "饼干配送", "星界洞悉"],
      secondaryTree: "巫术",
      shards: ["技能急速", "适应之力", "固定生命"],
    },
  ],
  110: [
    {
      label: "巫术 · 奥术彗星（穿甲 Q 消耗）",
      styleTag: "穿甲消耗",
      primaryTree: "巫术",
      keystone: "奥术彗星",
      subRunes: ["法力流系带", "超然", "焦灼"],
      secondaryTree: "启迪",
      shards: ["适应之力", "适应之力", "固定生命"],
    },
  ],
  81: [
    {
      label: "精密 · 强攻（对拼爆发）",
      styleTag: "对拼爆发",
      primaryTree: "精密",
      keystone: "强攻",
      subRunes: ["气定神闲", "传说：急速", "恩赐解脱"],
      secondaryTree: "启迪",
      shards: ["攻速", "适应之力", "固定生命"],
    },
  ],
  157: [
    {
      label: "精密 · 征服者（拉扯持续）",
      styleTag: "持续对拼",
      primaryTree: "精密",
      keystone: "征服者",
      subRunes: ["凯旋", "传说：欢欣", "坚毅不倒"],
      secondaryTree: "坚决",
      shards: ["攻速", "适应之力", "固定生命"],
    },
  ],
  777: [
    {
      label: "精密 · 征服者（长线换血）",
      styleTag: "持续对拼",
      primaryTree: "精密",
      keystone: "征服者",
      subRunes: ["凯旋", "传说：欢欣", "坚毅不倒"],
      secondaryTree: "坚决",
      shards: ["攻速", "适应之力", "固定生命"],
    },
  ],
  99: [
    {
      label: "巫术 · 召唤：艾黎（护盾保排）",
      styleTag: "保排消耗",
      primaryTree: "巫术",
      keystone: "召唤：艾黎",
      subRunes: ["法力流系带", "超然", "焦灼"],
      secondaryTree: "坚决",
      shards: ["技能急速", "适应之力", "固定生命"],
    },
  ],
};

function fallbackAltSpecForChampion(champ: ChampionMeta): Omit<RuneSpec, "id"> | null {
  const k = champ.recommendedRunes.keystone;
  switch (champ.archetype) {
    case "mage":
      return k === "电刑" || k === "黑暗收割"
        ? {
            label: "巫术 · 奥术彗星（持续消耗）",
            styleTag: "持续消耗",
            primaryTree: "巫术",
            keystone: "奥术彗星",
            subRunes: ["法力流系带", "超然", "焦灼"],
            secondaryTree: "启迪",
            shards: ["技能急速", "适应之力", "固定生命"],
          }
        : {
            label: "主宰 · 电刑（单体爆发）",
            styleTag: "爆发",
            primaryTree: "主宰",
            keystone: "电刑",
            subRunes: ["血之滋味", "可怖纪念品", "终极猎人"],
            secondaryTree: "巫术",
            shards: ["适应之力", "适应之力", "固定生命"],
          };
    case "assassin":
      return k === "征服者"
        ? {
            label: "主宰 · 电刑（瞬秒爆发）",
            styleTag: "爆发",
            primaryTree: "主宰",
            keystone: "电刑",
            subRunes: ["猛然冲击", "可怖纪念品", "终极猎人"],
            secondaryTree: "精密",
            shards: ["适应之力", "适应之力", "固定生命"],
          }
        : {
            label: "精密 · 征服者（拉扯收割）",
            styleTag: "持续",
            primaryTree: "精密",
            keystone: "征服者",
            subRunes: ["凯旋", "传说：急速", "坚毅不倒"],
            secondaryTree: "主宰",
            shards: ["攻速", "适应之力", "固定生命"],
          };
    case "marksman":
      return k === "致命节奏"
        ? {
            label: "精密 · 强攻（前期抢线）",
            styleTag: "爆发",
            primaryTree: "精密",
            keystone: "强攻",
            subRunes: ["气定神闲", "传说：血统", "恩赐解脱"],
            secondaryTree: "启迪",
            shards: ["攻速", "适应之力", "固定生命"],
          }
        : {
            label: "精密 · 致命节奏（团战走A）",
            styleTag: "持续",
            primaryTree: "精密",
            keystone: "致命节奏",
            subRunes: ["气定神闲", "传说：欢欣", "砍倒"],
            secondaryTree: "启迪",
            shards: ["攻速", "适应之力", "固定生命"],
          };
    case "fighter":
      return k === "征服者"
        ? {
            label: "坚决 · 不灭之握（线上换血）",
            styleTag: "坦度换血",
            primaryTree: "坚决",
            keystone: "不灭之握",
            subRunes: ["爆破", "骸骨镀层", "过度生长"],
            secondaryTree: "精密",
            shards: ["攻速", "适应之力", "固定生命"],
          }
        : {
            label: "精密 · 征服者（长线拼杀）",
            styleTag: "持续输出",
            primaryTree: "精密",
            keystone: "征服者",
            subRunes: ["凯旋", "传说：欢欣", "坚毅不倒"],
            secondaryTree: "坚决",
            shards: ["攻速", "适应之力", "固定生命"],
          };
    case "tank":
      return k === "余震"
        ? {
            label: "坚决 · 不灭之握（对线续航）",
            styleTag: "续航",
            primaryTree: "坚决",
            keystone: "不灭之握",
            subRunes: ["护盾猛击", "骸骨镀层", "过度生长"],
            secondaryTree: "启迪",
            shards: ["技能急速", "成长生命", "固定生命"],
          }
        : {
            label: "坚决 · 余震（先手开团）",
            styleTag: "开团坦度",
            primaryTree: "坚决",
            keystone: "余震",
            subRunes: ["生命源泉", "骸骨镀层", "坚定"],
            secondaryTree: "启迪",
            shards: ["技能急速", "成长生命", "固定生命"],
          };
    case "support":
      return k === "守护者" || k === "余震"
        ? {
            label: "巫术 · 召唤：艾黎（消耗保排）",
            styleTag: "消耗",
            primaryTree: "巫术",
            keystone: "召唤：艾黎",
            subRunes: ["法力流系带", "超然", "焦灼"],
            secondaryTree: "坚决",
            shards: ["技能急速", "适应之力", "固定生命"],
          }
        : {
            label: "坚决 · 守护者（稳健反手）",
            styleTag: "保排",
            primaryTree: "坚决",
            keystone: "守护者",
            subRunes: ["生命源泉", "骸骨镀层", "复苏"],
            secondaryTree: "启迪",
            shards: ["技能急速", "成长生命", "固定生命"],
          };
  }
}

/** 同基石符文合并（例如两套电刑只会保留 1 套「电刑」），只保留流派真正不同的基石页 */
export function dedupeRunePresetsByKeystone(specs: RuneSpec[]): CompiledRunePlan[] {
  const seenKeystones = new Set<string>();
  const compiled: CompiledRunePlan[] = [];
  for (const spec of specs) {
    const key = spec.keystone.trim();
    if (seenKeystones.has(key)) continue;
    const plan = compileRuneSpec(spec);
    if (!plan) continue;
    seenKeystones.add(key);
    compiled.push(plan);
  }
  return compiled;
}

export function buildRunePresets(champ: ChampionMeta): CompiledRunePlan[] {
  const r = champ.recommendedRunes;
  const specs: RuneSpec[] = [
    {
      id: "rune-main",
      label: `${r.primaryTree} · ${r.keystone}`,
      styleTag: "主推",
      primaryTree: r.primaryTree,
      secondaryTree: r.secondaryTree,
      keystone: r.keystone,
      subRunes: r.subRunes,
      secondaryRunes: r.secondaryRunes,
      shards: r.shards,
    },
  ];
  const curated = CURATED_ALT_RUNES[champ.id] ?? [];
  curated.forEach((alt, idx) => {
    specs.push({ id: `rune-alt-${idx}`, ...alt });
  });
  const genericAlt = fallbackAltSpecForChampion(champ);
  if (genericAlt) {
    specs.push({ id: "rune-archetype", ...genericAlt });
  }
  return dedupeRunePresetsByKeystone(specs);
}

export function buildRunes(hero: ChampionMeta) {
  return buildRunePresets(hero)[0] ?? null;
}

export function spellPair(hero: ChampionMeta, role?: string, sea = false) {
  if (sea) return [4, ["tank", "fighter", "assassin"].includes(hero.archetype) ? 32 : 21];
  const lane = !role || role === "FLEX" ? hero.roles[0] : role;
  const other =
    lane === "JUNGLE"
      ? 11
      : lane === "ADC"
        ? 21
        : lane === "SUPPORT"
          ? hero.archetype === "support"
            ? 3
            : 14
          : lane === "TOP"
            ? 12
            : hero.archetype === "assassin"
              ? 14
              : 12;
  return [4, other];
}

export async function importRunes(
  hero: ChampionMeta,
  options?: { allowOutsideChampSelect?: boolean; plan?: CompiledRunePlan },
): Promise<boolean> {
  const notify = useAppStore.getState().pushToast;
  if (!isTauriRuntime()) {
    notify({ tone: "info", title: "浏览器预览无法写入客户端" });
    return false;
  }
  const plan = options?.plan ?? buildRunes(hero);
  if (!plan) {
    notify({ tone: "warning", title: `${hero.name} 暂无完整推荐符文` });
    return false;
  }
  try {
    await desktopBridge.applyRunes(
      hero.id,
      plan.primary,
      plan.secondary,
      plan.perks,
      options?.allowOutsideChampSelect ?? false,
    );
    notify({
      tone: "success",
      title: `已导入 ${hero.name} 符文页`,
      detail: `${plan.label}（RiftKit · 赛前配置）`,
    });
    return true;
  } catch (error) {
    notify({ tone: "warning", title: "导入符文失败", detail: String(error) });
    return false;
  }
}

const BUILD_RUNE_HINTS: Array<[RegExp, RegExp]> = [
  [/\bAP\b|法爆|核爆|秒杀|法刺/i, /\bAP\b|电刑|彗星|黑暗收割|爆发|消耗/i],
  [/\bAD\b|特效|走A|攻速/i, /\bAD\b|征服者|致命节奏|强攻|持续/i],
  [/穿甲|Poke|消耗/i, /穿甲|彗星|电刑|先攻|消耗/i],
  [/软辅|保排|护盾/i, /艾黎|守护者|保排|消耗/i],
  [/半肉|坦|前排/i, /不灭|余震|征服者|坦度/i],
];

/** 切换出装流派时，若存在风格一致的符文页则联动选中，强化「选流派 = 定主思路」 */
export function matchRunePlanForBuild(
  build: { label: string; tag: string } | null | undefined,
  runePlans: CompiledRunePlan[],
): CompiledRunePlan | null {
  if (!build || runePlans.length <= 1) return null;
  const buildText = `${build.label} ${build.tag}`;
  for (const [buildPattern, runePattern] of BUILD_RUNE_HINTS) {
    if (!buildPattern.test(buildText)) continue;
    const hit = runePlans.find((plan) => runePattern.test(`${plan.label} ${plan.styleTag ?? ""} ${plan.keystone}`));
    if (hit) return hit;
  }
  return null;
}

export async function importLoadout(
  hero: ChampionMeta,
  options?: {
    allowOutsideChampSelect?: boolean;
    silentPrefix?: string;
    runePlan?: CompiledRunePlan;
    buildPresetId?: string;
    preferSea?: boolean;
    seaStarter?: SeaStarterOptions;
  },
): Promise<{ ok: boolean; detail: string }> {
  const notify = useAppStore.getState().pushToast;
  if (!isTauriRuntime()) {
    notify({ tone: "info", title: "浏览器预览无法写入客户端" });
    return { ok: false, detail: "浏览器预览无法写入客户端" };
  }
  const results: string[] = [];
  let hasError = false;
  const starterOpts = options?.seaStarter ?? getActiveSeaStarterOptions();
  try {
    const res = await desktopBridge.applyItemSet(
      ITEM_SET_TITLE,
      hero.id,
      shopBlocks(champOrHero(hero), options?.buildPresetId, options?.preferSea ?? false, starterOpts),
    );
    results.push(res ? "全流派配装已导入" : "装备未确认");
  } catch (error) {
    hasError = true;
    results.push("装备失败：" + String(error));
  }
  const plan = options?.runePlan ?? buildRunes(hero);
  if (plan) {
    try {
      await desktopBridge.applyRunes(
        hero.id,
        plan.primary,
        plan.secondary,
        plan.perks,
        options?.allowOutsideChampSelect ?? false,
      );
      results.push(`${plan.keystone}符文已启用`);
    } catch (error) {
      hasError = true;
      results.push("符文失败：" + String(error));
    }
  }
  const detail = results.join(" · ");
  notify({
    tone: hasError ? "warning" : "success",
    title: `${options?.silentPrefix ?? "已应用"}「${hero.name}」配置`,
    detail,
  });
  return { ok: !hasError, detail };
}

function champOrHero(hero: ChampionMeta): ChampionMeta {
  return hero;
}
