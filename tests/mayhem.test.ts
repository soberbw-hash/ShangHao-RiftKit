import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { CHAMPIONS_DB, AUGMENTS_DB, RUNES_DB } from "@/data/knowledgeBase";
import { cardInsight, getHaidouHeroStat, insightText, mayhem } from "@/data/haidouData";
import { cardLabels } from "@/features/augments/augmentOcrMatch";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { shopBlocks } from "@/features/augments/shop";

describe("16.24 全英雄检查", () => {
  it("逐英雄检查技能、海斗样本、图标、避坑、商店导入", () => {
    expect(new Set(CHAMPIONS_DB.map((c) => c.id)).size).toBe(173);
    const errors = [];
    for (const c of CHAMPIONS_DB) {
      const r = c.recommendedRunes;
      [r.keystone, ...r.subRunes].forEach((name, index) => {
        if (!RUNES_DB.some((row) => row.name === name && row.tree === r.primaryTree && row.slotIndex === index)) errors.push(c.name + " " + name);
      });
      const rec = recommendAugmentsForChampion(c.id);
      const traps = getHaidouHeroStat(c.id)?.trapAugments.map((i) => i.name) ?? [];
      const picks = [...rec.prismatic,...rec.gold,...rec.silver];
      if (!mayhem(c.id) || !rec.haidouBacked || c.spells.length !== 5 || picks.length < 3) errors.push(c.name);
      if (picks.some((a) => traps.includes(a.name))) errors.push(c.name + " 冲突");
      for (const t of traps) if (![...rec.traps, ...rec.cautions].some((a) => a.name === t && a.iconUrl)) errors.push("避坑缺图 " + t);
      try {
        if (!shopBlocks(c, undefined, true).some((b) => b.type.includes("海斗"))) errors.push(c.name + " 海斗配装为空");
      } catch (e) { errors.push(String(e)); }
    }
    for (const a of AUGMENTS_DB.filter((i) => i.mode === "海克斯大乱斗")) {
      if (a.description.includes("{{") || !a.iconUrl || !existsSync("public" + a.iconUrl)) errors.push(a.name);
    }
    expect([...new Set(errors)]).toEqual([]);
  });
  const capture = (...names: string[]) => ({ available:true, width:1280,height:360,message:"", text:"",
    lines:names.map((text,i) => ({ text,centerX:.2+.3*i,centerY:.43 })) });
  it("卡莎的扳机炼狱只在避坑里，局内不标首选", () => {
    const rec = recommendAugmentsForChampion(145);
    expect(rec.traps.map((a) => a.name)).toContain("扳机炼狱");
    const hits = cardLabels(capture("扳机炼狱","虚幻武器"),145);
    expect(hits[0]).toMatchObject({trap:true,grade:"C"});
    expect(hits[1].pick).toBeGreaterThan(0);
  });
  it("老练狙神显示条件和依据，局内不强判 C", () => {
    const r = cardInsight(145, "老练狙神");
    expect(r).toMatchObject({ caution: "按需", trap: false, count: 40697, win: 45.47, pick: 8.93 });
    expect(r.sameTier).toBeCloseTo(47.89, 2);
    const advice = insightText(145, "老练狙神");
    expect(advice).toContain("远程消耗流");
    expect(advice).toContain("该英雄拿它胜率 45.5%（40,697 场）");
    expect(advice).not.toContain("个百分点");
    expect(advice).not.toContain("虎牙攻略观点");
    expect(cardLabels(capture("老练狙神", "扳机炼狱"), 145)[0]).toMatchObject({ caution: "按需", grade: undefined });
  });
  it("和英雄机制重叠的海克斯（奥拉夫 × 你摸不到）不进候选，提示直接说清后果", () => {
    const rec = recommendAugmentsForChampion(2);
    expect([...rec.prismatic, ...rec.gold, ...rec.silver].map((a) => a.name)).not.toContain("你摸不到");
    expect(rec.cautions.find((a) => a.name === "你摸不到")?.overlap).toBe(true);
    expect(recommendAugmentsForChampion(145).cautions.find((a) => a.name === "老练狙神")?.overlap).toBeFalsy();
    const r = cardInsight(2, "你摸不到");
    expect(r.reason).toContain("重叠");
    expect(r.reason).toContain("不建议");
    expect(r.reason).not.toContain("虎牙攻略观点");
    const advice = insightText(2, "你摸不到");
    expect(advice).toContain("该英雄拿它胜率");
    expect(advice).not.toContain("同品质");
    expect(advice).not.toContain("选取");
  });
  it("全量英雄的避坑判断必须同时满足样本、基线差值和攻略依据", () => {
    let pairs = 0;
    for (const c of CHAMPIONS_DB) {
      const sample = mayhem(c.id)!;
      const warnings = new Set(getHaidouHeroStat(c.id)!.trapAugments.map((a) => a.name));
      for (const name of Object.keys(sample.stats)) {
        pairs++;
        const r = cardInsight(c.id, name);
        if (r.trap) {
          expect(warnings.has(name)).toBe(true);
          expect(r.count).toBeGreaterThanOrEqual(1000);
          expect(sample.win - r.win).toBeGreaterThanOrEqual(4);
          expect(r.sameTier! - r.win).toBeGreaterThanOrEqual(3);
          expect(r.reason).toBeTruthy();
        }
        if (warnings.has(name) && !r.trap) expect(r.caution).toBeTruthy();
        if (!r.reliable || r.caution) expect(r.grade).toBeUndefined();
      }
    }
    expect(pairs).toBe(22928);
  });
  it("双选标签按卡名和坐标匹配，单个名字不触发", () => {
    expect(cardLabels(capture("流光镜影","曙光女神"),undefined,true)).toHaveLength(2);
    expect(cardLabels(capture("流光影","曙光女神"),undefined,true).map((c) => c.name)).toEqual(["梅尔", "蕾欧娜"]);
    expect(cardLabels(capture("双重打击","针插垫","面包和黄油"),145)).toHaveLength(3);
    expect(cardLabels(capture("虚空之女"),undefined,true)).toHaveLength(0);
  });
});
