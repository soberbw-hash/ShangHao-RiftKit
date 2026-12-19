import { describe, expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { canyonGrade, haidouStylesForHero } from "@/features/augments/buildStyles";
import { buildPresets, shopBlocks } from "@/features/augments/shop";

describe("海斗流派数据（每个英雄都有评级 / 玩法 / 核心海克斯 / 核心出装）", () => {
  it("全部英雄至少 1 个流派、最多 6 个，评级在 SSS~C，只保留核心出装范围", () => {
    const grades = new Set<string>();
    for (const hero of CHAMPIONS_DB) {
      const styles = haidouStylesForHero(hero.id);
      expect(styles.length, hero.name).toBeGreaterThanOrEqual(1);
      expect(styles.length, hero.name).toBeLessThanOrEqual(6);
      for (const style of styles) {
        const label = `${hero.name}/${style.title}`;
        grades.add(style.grade);
        expect(["SSS", "SS", "S", "A", "B", "C"], label).toContain(style.grade);
        expect(style.summary.trim().length, label).toBeGreaterThan(3);
        expect(style.summary, label).not.toContain("推荐玩法");
        expect(style.title, label).not.toContain("推荐玩法");
        expect(style.coreItems.length, label).toBeGreaterThanOrEqual(1);
        expect(style.coreItems.length, label).toBeLessThanOrEqual(6);
        expect(style.items, label).toEqual(style.coreItems);
        expect(style.coreAugments.length, label).toBeLessThanOrEqual(3);
      }
    }
    expect(grades.has("SSS")).toBe(true);
    expect(grades.has("A")).toBe(true);
  });

  it("峡谷流派同样给出 SSS~C 体系内的评级与一句话玩法", () => {
    for (const hero of CHAMPIONS_DB.slice(0, 30)) {
      expect(["SSS", "SS", "S", "A", "B", "C"]).toContain(canyonGrade(hero, true));
      const presets = buildPresets(hero, false).filter((p) => !p.isSea);
      expect(presets.length, hero.name).toBeGreaterThanOrEqual(1);
      for (const p of presets) {
        expect(p.grade, `${hero.name}/${p.label}`).toBeTruthy();
        expect(p.summary, `${hero.name}/${p.label}`).toBeTruthy();
        expect(p.coreItems?.length, `${hero.name}/${p.label}`).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe("商店配装方案：选中流派置顶 + 空行 + 其他流派装备", () => {
  const hero = CHAMPIONS_DB.find((h) => haidouStylesForHero(h.id).length >= 2)!;

  it("选中某个海斗流派：第一栏是该流派核心装，随后两个空行 + 分隔栏，再列出其他全部流派", () => {
    const seaPresets = buildPresets(hero, true).filter((p) => p.isSea);
    expect(seaPresets.length).toBeGreaterThanOrEqual(2);
    const chosen = seaPresets[seaPresets.length - 1];
    const blocks = shopBlocks(hero, chosen.id, true);
    expect(blocks[0].type).toContain(chosen.title!);
    expect(blocks[0].items).toHaveLength(chosen.items.length);
    expect(blocks[1]).toEqual({ type: " ", items: [] });
    expect(blocks[2]).toEqual({ type: " ", items: [] });
    expect(blocks[3].type).toContain("其他流派装备");
    expect(blocks[3].items).toEqual([]);
    const others = blocks.slice(4);
    expect(others).toHaveLength(seaPresets.length - 1);
    for (const p of seaPresets.filter((x) => x.id !== chosen.id)) {
      const block = others.find((b) => b.type.includes(p.title!));
      expect(block, p.title).toBeTruthy();
      expect(block!.items.length).toBe(p.items.length);
    }
    // 空行没有装备，不会被塞进任何道具
    expect(blocks.filter((b) => b.items.length === 0).every((b) => b.type === " " || b.type.includes("其他流派"))).toBe(true);
  });

  it("传入不属于当前模式的流派 id 时退回当前模式首个流派置顶", () => {
    const first = buildPresets(hero, true).filter((p) => p.isSea)[0];
    const blocks = shopBlocks(hero, "sr-core", true);
    expect(blocks[0].type).toContain(first.title!);
    expect(blocks.some((b) => b.type === " ")).toBe(true);
  });

  it("峡谷流派：出门装置顶、当前流派紧随其后", () => {
    const canyon = buildPresets(hero, false).filter((p) => !p.isSea);
    const blocks = shopBlocks(hero, "sr-core", false);
    const hasStarter = hero.recommendedBuilds.starter.length > 0;
    const pickedIndex = hasStarter ? 1 : 0;
    if (hasStarter) expect(blocks[0].type).toContain("出门装");
    expect(blocks[pickedIndex].type).toContain("常规六神");
    if (canyon.length > 1) {
      expect(blocks[pickedIndex + 1]).toEqual({ type: " ", items: [] });
      expect(blocks[pickedIndex + 3].type).toContain("其他流派装备");
    }
  });
});
