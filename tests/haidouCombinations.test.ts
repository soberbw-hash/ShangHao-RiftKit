import { describe, expect, it } from "vitest";
import { getHaidouComboForHero } from "@/data/haidouData";

describe("海斗组合出装（英雄详情里的「海斗」行）", () => {
  it("给奶盾流体系的英雄挑出专属分支，而不是套用别人的流派", () => {
    // 凯尔（正义天使）属于奶盾流体系：必须命中她自己的分支
    const pick = getHaidouComboForHero("正义天使");
    expect(pick, "凯尔应该能匹配到一套海斗组合").toBeTruthy();
    expect(pick!.items.length).toBeGreaterThanOrEqual(5);
    expect(pick!.items[0].length).toBeGreaterThan(0);
  });

  it("查不到的英雄返回 null，不伪造数据", () => {
    expect(getHaidouComboForHero("这个英雄不存在")).toBeNull();
  });
});
