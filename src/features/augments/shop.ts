import { getHaidouComboForHero, mayhem } from "@/data/haidouData";
import { resolveItemIdByName } from "@/data/knowledgeBase";
import snapshot from "@/data/generatedMayhem.json";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import type { ChampionMeta } from "@/types/domain";

const seaIds: Record<string, number> = snapshot.shop;

export function buildRows(champ: ChampionMeta, sea: boolean) {
  const { starter, core, situational } = champ.recommendedBuilds;
  if (!sea) return [
    { type: "出门", names: starter }, { type: "核心", names: core }, { type: "备选", names: situational },
  ];
  const sample = mayhem(champ.id);
  const variant = getHaidouComboForHero(champ.id);
  const rows = sample ? [{ type: sample.route, names: sample.items }] : [];
  if (variant && variant.items.every((n) => seaIds[n])) {
    rows.push({ type: variant.variantName || variant.comboName, names: variant.items });
  }
  return rows;
}

export function shopBlocks(champ: ChampionMeta) {
  return [true, false].flatMap((sea) => buildRows(champ, sea).map(({ type, names }) => ({
    type: (sea ? "海斗 · " : "峡谷 · ") + type,
    items: names.map((name) => {
      const [, base, qty] = name.match(/^(.*?)(?:\s*[xX×]\s*(\d+))?$/)!;
      const id = sea ? seaIds[base] : resolveItemIdByName(base);
      if (!id) throw new Error("未知装备 " + base);
      return { id: String(id), count: Number(qty ?? 1) };
    }),
  }))).filter((b) => b.items.length);
}

export async function importShop(champ: ChampionMeta) {
  const notify = useAppStore.getState().pushToast;
  try {
    const result = await desktopBridge.applyItemSet("上号 · " + champ.name, champ.id, shopBlocks(champ));
    if (result) notify({ tone: "success", title: "已导入配装方案", detail: "商店 → 配装方案 → " + result.title });
    else notify({ tone: "info", title: "浏览器预览无法写入客户端" });
  } catch (error) {
    notify({ tone: "warning", title: "未确认配装写入", detail: String(error) });
  }
}
