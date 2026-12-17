import { getHaidouCombosForHero, mayhem } from "@/data/haidouData";
import { ITEMS_DB, resolveItemIdByName } from "@/data/knowledgeBase";
import snapshot from "@/data/generatedMayhem.json";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { ChampionMeta } from "@/types/domain";

export type SeaStarterMode = "guardian" | "rush" | "custom" | "off";

export interface SeaStarterOptions {
  mode?: SeaStarterMode;
  customItems?: string[];
}

export const SEA_STARTER_CANDIDATES: ReadonlyArray<{ name: string; group: "守护者(950)" | "直憋散件" }> = [
  { name: "守护者战锤", group: "守护者(950)" },
  { name: "守护者之刃", group: "守护者(950)" },
  { name: "守护者法球", group: "守护者(950)" },
  { name: "守护者号角", group: "守护者(950)" },
  { name: "正午箭袋", group: "直憋散件" },
  { name: "遗失的章节", group: "直憋散件" },
  { name: "锯齿短匕", group: "直憋散件" },
  { name: "吸血鬼节杖", group: "直憋散件" },
  { name: "耀光", group: "直憋散件" },
  { name: "十字镐", group: "直憋散件" },
  { name: "暴风之剑", group: "直憋散件" },
  { name: "无用大棒", group: "直憋散件" },
  { name: "班德尔玻璃镜", group: "直憋散件" },
  { name: "斑比的熔渣", group: "直憋散件" },
  { name: "反曲之弓", group: "直憋散件" },
  { name: "恶魔法典", group: "直憋散件" },
  { name: "锁子甲", group: "直憋散件" },
  { name: "负极斗篷", group: "直憋散件" },
  { name: "女神之泪", group: "直憋散件" },
  { name: "鞋子", group: "直憋散件" },
];

const ITEM_BY_ID_MAP = new Map(ITEMS_DB.map((item) => [item.id, item]));
const EXCLUDED_SEA_STARTER = new Set(["红水晶", "生命药水", "复用型药水"]);

const seaIds: Record<string, number> = snapshot.shop;

export interface BuildPreset {
  id: string;
  label: string;
  tag: string;
  items: string[];
  isSea: boolean;
}

const CURATED_ALT_BUILDS: Record<
  number,
  Array<{ id: string; label: string; tag: string; items: string[] }>
> = {
  // 卡特琳娜：区分 AP 法爆流 与 AD 特效流
  55: [
    {
      id: "kata-ad",
      label: "AD 特效收割流",
      tag: "AD",
      items: ["破败王者之刃", "海妖杀手", "智慧末刃", "界弓", "死亡之舞", "铁板靴"],
    },
    {
      id: "kata-ap",
      label: "AP 爆发秒杀流",
      tag: "AP",
      items: ["巫妖之祸", "纳什之牙", "影焰", "灭世者的死亡之帽", "中娅沙漏", "法师之靴"],
    },
  ],
  145: [
    {
      id: "kaisa-ap",
      label: "AP 远程 Poke 流",
      tag: "AP",
      items: ["卢登的回声", "魔宗", "纳什之牙", "影焰", "灭世者的死亡之帽", "法师之靴"],
    },
  ],
  54: [
    {
      id: "malph-ap",
      label: "AP 核爆大招流",
      tag: "AP",
      items: ["残疫", "风暴狂涌", "影焰", "灭世者的死亡之帽", "中娅沙漏", "法师之靴"],
    },
  ],
  110: [
    {
      id: "varus-poke",
      label: "穿甲 Q 消耗流",
      tag: "穿甲",
      items: ["幽梦之灵", "魔宗", "赛瑞尔达的怨恨", "公理圆弧", "夜之锋刃", "明朗之靴"],
    },
  ],
  64: [
    {
      id: "leesin-lethality",
      label: "穿甲爆发秒杀流",
      tag: "穿甲",
      items: ["幽梦之灵", "星蚀", "夜之锋刃", "赛瑞尔达的怨恨", "守护天使", "明朗之靴"],
    },
  ],
  103: [
    {
      id: "ahri-burst",
      label: "高爆法刺秒人流",
      tag: "爆发",
      items: ["残疫", "巫妖之祸", "影焰", "灭世者的死亡之帽", "中娅沙漏", "法师之靴"],
    },
  ],
  99: [
    {
      id: "lux-support",
      label: "软辅功能保排流",
      tag: "软辅",
      items: ["月石再生器", "帝国指令", "炽热香炉", "舒瑞娅的战歌", "米凯尔的祝福", "明朗之靴"],
    },
  ],
  43: [
    {
      id: "karma-support",
      label: "团队盾奶保排流",
      tag: "软辅",
      items: ["月石再生器", "舒瑞娅的战歌", "炽热香炉", "帝国指令", "米凯尔的祝福", "明朗之靴"],
    },
  ],
  18: [
    {
      id: "trist-crit",
      label: "暴击秒杀收割流",
      tag: "爆发",
      items: ["收集者", "无尽之刃", "多米尼克领主的致意", "守护天使", "夜之锋刃", "狂战士胫甲"],
    },
  ],
  21: [
    {
      id: "mf-crit",
      label: "穿甲暴击大招流",
      tag: "穿甲",
      items: ["幽梦之灵", "收集者", "无尽之刃", "赛瑞尔达的怨恨", "夜之锋刃", "明朗之靴"],
    },
  ],
  32: [
    {
      id: "amumu-ap",
      label: "AP 半肉灼烧流",
      tag: "AP",
      items: ["残疫", "日炎圣盾", "影焰", "中娅沙漏", "灭世者的死亡之帽", "法师之靴"],
    },
  ],
};

function resolveItemId(name: string, isSea: boolean): number {
  const base = name.replace(/\s*[xX×]\s*\d+$/, "");
  return (isSea ? seaIds[base] ?? resolveItemIdByName(base) : resolveItemIdByName(base)) ?? 0;
}

/** 合并重复出装方案：同一模式下如果 6 件装里已有 >= 5 件相同，则合并保留更具代表性的一套 */
export function dedupeBuildPresets(presets: BuildPreset[]): BuildPreset[] {
  const kept: BuildPreset[] = [];
  for (const preset of presets) {
    const clean = preset.items.filter((name) => Boolean(resolveItemId(name, preset.isSea))).slice(0, 6);
    if (clean.length === 0) continue;
    const baseSet = new Set(clean.map((n) => n.replace(/\s*[xX×]\s*\d+$/, "")));
    const dup = kept.some((existing) => {
      if (existing.isSea !== preset.isSea) return false;
      if (existing.label === preset.label) return true;
      const otherSet = new Set(existing.items.map((n) => n.replace(/\s*[xX×]\s*\d+$/, "")));
      let overlap = 0;
      for (const item of baseSet) {
        if (otherSet.has(item)) overlap += 1;
      }
      const threshold = Math.max(1, Math.min(baseSet.size, otherSet.size) - 1);
      return overlap >= threshold && Math.abs(baseSet.size - otherSet.size) <= 1;
    });
    if (!dup) {
      kept.push({ ...preset, items: clean });
    }
  }
  return kept;
}

/**
 * 为任意英雄汇总可供选择的出装方案（海斗 16.24 实测 / 虎牙流派 / 峡谷常规 / 特色双修方案），
 * 并自动合并高度重复的出装方案，每套直接以「最多 6 枚核心装备图标」呈现。
 */
export function buildPresets(champ: ChampionMeta, preferSea = false): BuildPreset[] {
  const seaList: BuildPreset[] = [];
  const sample = mayhem(champ.id);
  if (sample?.items?.length) {
    seaList.push({
      id: "sea-main",
      label: `海斗 · ${sample.route || "实测推荐"}`,
      tag: "海斗 16.24",
      items: sample.items.slice(0, 6),
      isSea: true,
    });
  }
  for (const [idx, combo] of getHaidouCombosForHero(champ.id).entries()) {
    const labelName = combo.variantName || combo.comboName;
    seaList.push({
      id: `sea-combo-${idx}`,
      label: `海斗 · ${labelName}`,
      tag: "流派",
      items: combo.items.slice(0, 6),
      isSea: true,
    });
  }

  const { core, situational } = champ.recommendedBuilds;
  const srCoreItems = [...core, ...situational].slice(0, 6);
  const srList: BuildPreset[] = [
    {
      id: "sr-core",
      label: "峡谷 · 常规六神",
      tag: "常规",
      items: srCoreItems,
      isSea: false,
    },
  ];

  const curated = CURATED_ALT_BUILDS[champ.id] ?? [];
  for (const alt of curated) {
    srList.push({
      id: alt.id,
      label: `峡谷 · ${alt.label}`,
      tag: alt.tag,
      items: alt.items.slice(0, 6),
      isSea: false,
    });
  }

  const combined = preferSea ? [...seaList, ...srList] : [...srList, ...seaList];
  return dedupeBuildPresets(combined);
}

export function suggestComplementaryBuild(
  allyDamageTypes: Array<"AD" | "AP" | "MIXED">,
  presets: BuildPreset[],
  currentBuildId?: string,
): { preset: BuildPreset; reason: string } | null {
  if (allyDamageTypes.length < 3 || presets.length <= 1) return null;
  let ad = 0;
  let ap = 0;
  for (const dt of allyDamageTypes) {
    if (dt === "AD") ad++;
    else if (dt === "AP") ap++;
  }
  const apShare = ap / allyDamageTypes.length;
  const adShare = ad / allyDamageTypes.length;
  if (apShare >= 0.65) {
    const adPreset = presets.find((p) => /\bAD\b|穿甲|暴击|特效/i.test(`${p.label} ${p.tag}`));
    if (adPreset && adPreset.id !== currentBuildId) {
      return {
        preset: adPreset,
        reason: `队伍法伤偏高（${Math.round(apShare * 100)}%），可切「${adPreset.label}」补足伤害`,
      };
    }
  }
  if (adShare >= 0.65) {
    const apPreset = presets.find((p) => /\bAP\b|法爆|核爆|消耗/i.test(`${p.label} ${p.tag}`));
    if (apPreset && apPreset.id !== currentBuildId) {
      return {
        preset: apPreset,
        reason: `队伍物伤偏高（${Math.round(adShare * 100)}%），可切「${apPreset.label}」补足法伤`,
      };
    }
  }
  return null;
}

function pickGuardianForHero(champ: ChampionMeta, picked?: BuildPreset): string {
  const hint = `${picked?.label ?? ""} ${picked?.tag ?? ""}`;
  if (/穿甲|刺客/.test(hint) || (champ.archetype === "assassin" && !/AP|法爆|核爆/.test(hint))) {
    return "守护者之刃";
  }
  if (
    /AP|法爆|核爆|消耗|软辅/.test(hint) ||
    ((champ.archetype === "mage" || champ.archetype === "support") && !/AD|暴击|特效|穿甲/.test(hint))
  ) {
    return "守护者法球";
  }
  if (/坦|半肉|肉/.test(hint) || (champ.archetype === "tank" && !/AP|法爆|核爆/.test(hint))) {
    return "守护者号角";
  }
  return "守护者战锤";
}

function extractFirstItemComponents(champ: ChampionMeta, picked?: BuildPreset): string[] {
  const firstItemName = picked?.items[0]?.replace(/\s*[xX×]\s*\d+$/, "");
  const firstId = firstItemName ? resolveItemIdByName(firstItemName) : null;
  const firstMeta = firstId ? ITEM_BY_ID_MAP.get(firstId) : null;
  const partNames: string[] = [];
  if (firstMeta?.buildsFrom.length) {
    const parts = firstMeta.buildsFrom
      .map((id) => ITEM_BY_ID_MAP.get(id))
      .filter(
        (it): it is NonNullable<typeof it> =>
          Boolean(it) && !EXCLUDED_SEA_STARTER.has(it!.name) && it!.gold >= 700,
      )
      .sort((a, b) => b.gold - a.gold);
    for (const part of parts) {
      if (!partNames.includes(part.name)) partNames.push(part.name);
      if (partNames.length >= 2) break;
    }
  }
  if (partNames.length === 0) {
    const isAp = /AP|法爆|核爆|软辅/.test(`${picked?.label ?? ""} ${picked?.tag ?? ""}`) || champ.damageType === "AP";
    partNames.push(isAp ? "恶魔法典" : champ.archetype === "tank" ? "斑比的熔渣" : "十字镐");
  }
  return partNames;
}

/** 为海斗/大乱斗生成置顶出门装（彻底排除红药水与红水晶，支持 950 守护者 / 直憋大件 / 自定义 / 关闭） */
export function resolveSeaStarterItems(
  champ: ChampionMeta,
  picked?: BuildPreset,
  options?: SeaStarterOptions,
): string[] {
  const mode: SeaStarterMode = options?.mode ?? "guardian";
  if (mode === "off") return [];
  if (mode === "custom") {
    const validCustom = (options?.customItems ?? [])
      .map((n) => n.trim())
      .filter((n) => n.length > 0 && !EXCLUDED_SEA_STARTER.has(n) && Boolean(resolveItemId(n, true)));
    const deduped = Array.from(new Set(validCustom)).slice(0, 6);
    if (deduped.length > 0) return deduped;
  }

  const out: string[] = [];
  const pushUnique = (name?: string) => {
    if (!name || EXCLUDED_SEA_STARTER.has(name)) return;
    if (!resolveItemId(name, true)) return;
    if (!out.includes(name) && out.length < 6) out.push(name);
  };

  if (mode === "rush") {
    const firstBig = picked?.items[0]?.replace(/\s*[xX×]\s*\d+$/, "");
    pushUnique(firstBig);
    for (const part of extractFirstItemComponents(champ, picked)) pushUnique(part);
  } else {
    pushUnique(pickGuardianForHero(champ, picked));
    for (const part of extractFirstItemComponents(champ, picked)) pushUnique(part);
  }

  const allItemsText = picked?.items.join(" ") ?? "";
  if (/魔宗|大天使之杖|炽天使之拥|末日寒冬/.test(allItemsText)) {
    pushUnique("女神之泪");
  }
  pushUnique("鞋子");
  return out;
}

export function shopBlocks(
  champ: ChampionMeta,
  selectedPresetId?: string,
  preferSea = false,
  seaStarter?: SeaStarterOptions,
) {
  const presets = buildPresets(champ, preferSea);
  const picked = selectedPresetId ? presets.find((p) => p.id === selectedPresetId) : presets[0];

  const toShopItems = (names: string[], isSea: boolean) =>
    names.map((name) => {
      const [, base, qty] = name.match(/^(.*?)(?:\s*[xX×]\s*(\d+))?$/)!;
      const id = resolveItemId(base, isSea);
      if (!id) throw new Error("未知装备 " + base);
      return { id: String(id), count: Number(qty ?? 1) };
    });

  const blocks: Array<{ type: string; items: Array<{ id: string; count: number }> }> = [];
  const starterNames = preferSea
    ? resolveSeaStarterItems(champ, picked, seaStarter)
    : champ.recommendedBuilds.starter;
  const starterItems = starterNames.length ? toShopItems(starterNames, preferSea) : [];

  // 出门装始终排在最顶栏（并带英雄名确认），下面全部是整齐的 6 件套流派，避免长-短-长断层
  if (starterItems.length > 0) {
    blocks.push({
      type: `★ ${champ.name} · ${preferSea ? "海斗出门装" : "出门装"}`,
      items: starterItems,
    });
  }
  if (picked) {
    blocks.push({
      type: starterItems.length > 0 ? `★ ${picked.label}` : `★ ${champ.name} · ${picked.label}`,
      items: toShopItems(picked.items, picked.isSea),
    });
  }
  for (const preset of presets) {
    if (picked && preset.id === picked.id) continue;
    blocks.push({
      type: preset.label,
      items: toShopItems(preset.items, preset.isSea),
    });
  }
  return blocks.filter((b) => b.items.length);
}

export function getActiveSeaStarterOptions(): SeaStarterOptions {
  const cfg = getActiveAccount(useAppStore.getState()).prophetConfig;
  return {
    mode: cfg.seaStarterMode ?? "guardian",
    customItems: cfg.seaStarterItems ?? [],
  };
}

/** 写入游戏客户端商店的配装方案页名称（底层已按 champion_id 隔离，无需再拼接英雄名） */
export const ITEM_SET_TITLE = "峡谷工具箱";

export async function importShop(
  champ: ChampionMeta,
  selectedPresetId?: string,
  preferSea = false,
  seaStarter?: SeaStarterOptions,
) {
  const notify = useAppStore.getState().pushToast;
  const picked = buildPresets(champ, preferSea).find((p) => p.id === selectedPresetId);
  const starterOpts = seaStarter ?? getActiveSeaStarterOptions();
  try {
    const result = await desktopBridge.applyItemSet(
      ITEM_SET_TITLE,
      champ.id,
      shopBlocks(champ, selectedPresetId, preferSea, starterOpts),
    );
    if (result) {
      notify({
        tone: "success",
        title: picked ? `已导入 ${champ.name} 全流派配装` : "已导入全流派配装",
        detail: `${picked ? `首选：${picked.label} · ` : ""}商店 → ${result.title}`,
      });
    } else {
      notify({ tone: "info", title: "浏览器预览无法写入客户端" });
    }
  } catch (error) {
    notify({ tone: "warning", title: "未确认配装写入", detail: String(error) });
  }
}
