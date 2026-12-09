import { describe, expect, it } from "vitest";
import { CHAMPIONS_DB, ITEMS_DB } from "@/data/knowledgeBase";
import { resolveItemId } from "@/data/lolAssets";

describe("装备静态库完整性", () => {
  it("覆盖召唤师峡谷商店在售全部装备", () => {
    // Data Dragon 16.23.1 item.json 中 map 11 且商店可购买的装备为 279 件
    expect(ITEMS_DB.length).toBe(279);
  });

  it("每件装备都有唯一 ID、名称与售价", () => {
    const ids = new Set<number>();
    for (const item of ITEMS_DB) {
      expect(item.id).toBeGreaterThan(0);
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.gold).toBeGreaterThan(0);
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
    }
  });

  it("合成配件与可合成目标都指向库内装备", () => {
    const validIds = new Set(ITEMS_DB.map((i) => i.id));
    for (const item of ITEMS_DB) {
      for (const partId of item.buildsFrom) {
        expect(validIds.has(partId)).toBe(true);
      }
      for (const nextId of item.buildsInto) {
        expect(validIds.has(nextId)).toBe(true);
      }
    }
  });

  it("全部 173 位英雄的推荐出装都能解析为真实装备", () => {
    const unresolved: string[] = [];
    for (const champ of CHAMPIONS_DB) {
      const { starter, core, situational } = champ.recommendedBuilds;
      for (const name of [...starter, ...core, ...situational]) {
        if (resolveItemId(name) === null) {
          unresolved.push(`${champ.name}: ${name}`);
        }
      }
    }
    expect(unresolved).toEqual([]);
  });
});
