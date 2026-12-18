import { describe, expect, it } from "vitest";
import {
  augmentSynergy,
  synergyTooltip,
  type AugmentSynergy,
  type SynergyItem,
} from "@/features/augments/augmentSynergy";

describe("海克斯联动与推荐装备（借鉴 ARAM Hextech Wiki）", () => {
  it("有双海克斯组合数据时给出最强组合，并在样本够厚时打「联动」标", () => {
    const syn: AugmentSynergy = augmentSynergy(22, "大法师");
    expect(syn.pair).not.toBeNull();
    expect(syn.pair!.partner.length).toBeGreaterThan(0);
    expect(syn.pair!.n).toBeGreaterThanOrEqual(200);
    expect(syn.strong).toBe(true);
  });

  it("推荐装备最多 3 件、不重复，且都带理由", () => {
    const syn = augmentSynergy(266, "装甲冲击");
    const items: SynergyItem[] = syn.items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(3);
    expect(new Set(items.map((i) => i.name)).size).toBe(items.length);
    for (const it of items) {
      expect(it.name.length).toBeGreaterThan(0);
      expect(it.reason.length).toBeGreaterThan(0);
    }
  });

  it("查不到数据的海克斯返回空结构，不编造", () => {
    const syn = augmentSynergy(22, "根本不存在的海克斯");
    expect(syn.pair).toBeNull();
    expect(syn.strong).toBe(false);
    expect(syn.items).toEqual([]);
    expect(synergyTooltip(syn, "根本不存在的海克斯")).toBe("");
  });

  it("悬停文案只说「同时拿到另一张时会怎样」，不再罗列装备与差值", () => {
    const syn = augmentSynergy(22, "大法师");
    const text = synergyTooltip(syn, "大法师");
    expect(text).toMatch(/^同时拿到「.+」时，胜率约 \d+\.\d%（[\d,]+ 场）$/);
    expect(text).not.toContain("推荐装备");
  });
});
