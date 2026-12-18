import { describe, expect, it } from "vitest";
import {
  cleanItemName,
  formatNeedGold,
  pickRoute,
  shortRouteName,
  type FollowPreset,
  type FollowRoute,
} from "@/features/augments/followBuild";

const PRESETS: FollowPreset[] = [
  { id: "sea-main", label: "海斗 · 战士流", items: ["三相之力", "斯特拉克的挑战护手", "死亡之舞", "魔宗", "守护天使", "铁板靴"] },
  { id: "alt-ap", label: "海斗 · AP 魔切流", items: ["巫妖之祸", "灭世者的死亡之帽", "虚空之杖", "中娅沙漏", "影焰", "法师之靴"] },
];
const COST: Record<string, number> = {
  三相之力: 3333,
  斯特拉克的挑战护手: 3100,
  死亡之舞: 3300,
  魔宗: 2900,
  守护天使: 3200,
  铁板靴: 1100,
  巫妖之祸: 2900,
  灭世者的死亡之帽: 3500,
};
const costOf = (n: string) => COST[n] ?? 0;

describe("局内出装跟随：路线识别与下一件", () => {
  it("什么都没买时走第一条路线，下一件是第一件", () => {
    const r: FollowRoute = pickRoute(PRESETS, [], 800, costOf)!;
    expect(r.preset.id).toBe("sea-main");
    expect(r.next).toBe("三相之力");
    expect(r.needGold).toBe(3333 - 800);
    expect(formatNeedGold(r)).toBe("还差 2,533 金");
  });

  it("按已购装备自动切到对应路线", () => {
    const r = pickRoute(PRESETS, ["巫妖之祸", "中娅沙漏"], 1200, costOf)!;
    expect(r.preset.id).toBe("alt-ap");
    expect(r.owned).toEqual(["巫妖之祸", "中娅沙漏"]);
    expect(r.next).toBe("灭世者的死亡之帽");
    expect(r.needGold).toBe(3500 - 1200);
  });

  it("装备带数量后缀也能识别；买得起时提示现在可买", () => {
    const r = pickRoute(PRESETS, ["三相之力", "铁板靴"], 4000, costOf)!;
    expect(cleanItemName("生命药水 x2")).toBe("生命药水");
    expect(r.preset.id).toBe("sea-main");
    expect(r.owned).toEqual(["三相之力", "铁板靴"]);
    expect(r.next).toBe("斯特拉克的挑战护手");
    expect(r.needGold).toBe(0);
    expect(formatNeedGold(r)).toBe("现在可买");
  });

  it("六件买齐后 next 为 null，不再要钱", () => {
    const all = PRESETS[0].items;
    const r = pickRoute(PRESETS, all, 500, costOf)!;
    expect(r.next).toBeNull();
    expect(r.ownedCount).toBe(6);
    expect(formatNeedGold(r)).toBe("路线已完成");
  });

  it("同分时优先「从第一件开始连续拥有」的路线", () => {
    const presets: FollowPreset[] = [
      { id: "a", label: "A", items: ["一", "二", "三"] },
      { id: "b", label: "B", items: ["二", "三", "四"] },
    ];
    const r = pickRoute(presets, ["一", "二"], 0, () => 100)!;
    expect(r.preset.id).toBe("a");
    expect(r.next).toBe("三");
  });

  it("海克斯推荐的装备可在同分时把路线切到包含它的那一套", () => {
    const r = pickRoute(PRESETS, [], 0, costOf, ["巫妖之祸"]);
    expect(r?.preset.id).toBe("alt-ap");
    expect(r?.next).toBe("巫妖之祸");
  });

  it("空路线列表返回 null；短名去掉模式前缀", () => {
    expect(pickRoute([], ["三相之力"], 0, costOf)).toBeNull();
    expect(shortRouteName("海斗 · 战士流")).toBe("战士流");
    expect(shortRouteName("峡谷 · 常规六神")).toBe("常规六神");
    expect(shortRouteName("战士流")).toBe("战士流");
  });
});
