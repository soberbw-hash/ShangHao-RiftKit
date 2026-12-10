import { describe, expect, it, vi } from "vitest";

/**
 * 外部数据包生效链路。
 *
 * 关键点：播种必须发生在 knowledgeBase 求值之前。这里用 resetModules 模拟
 * 「先播种、再加载数据模块」的启动顺序，验证模块级派生索引也基于新数据。
 */
describe("游戏数据包覆盖", () => {
  it("播种后 CHAMPIONS_DB / ITEMS_DB 使用外部数据", async () => {
    vi.resetModules();
    const pkg = await import("@/data/gameDataPackage");
    pkg.setGameDataSeed({
      version: "9",
      patch: "99.9",
      champions: [
        { id: 90001, name: "测试英雄", title: "验证用" },
        { id: 90002, name: "测试英雄二", title: "验证用" },
      ] as never,
      items: [{ id: 99001, name: "测试装备", tier: "传说", gold: 1, tags: [] }] as never,
      runes: [{ id: 99000, name: "测试符文", iconPath: "/x.png" }] as never,
      augments: [{ id: "aug-test", name: "测试强化", tier: "棱彩", mode: "海克斯大乱斗" }] as never,
    });

    const kb = await import("@/data/knowledgeBase");
    expect(kb.CHAMPIONS_DB).toHaveLength(2);
    expect(kb.CHAMPIONS_DB[0].id).toBe(90001);
    expect(kb.ITEMS_DB).toHaveLength(1);
    expect(kb.RUNES_DB[0].id).toBe(99000);
    expect(kb.AUGMENTS_DB[0].id).toBe("aug-test");

    // 派生索引（id → meta）必须同样基于新数据，否则详情页会查不到
    expect(kb.getItemMeta(99001)?.name).toBe("测试装备");
  });

  it("没有数据包时回落到内置数据", async () => {
    vi.resetModules();
    const pkg = await import("@/data/gameDataPackage");
    pkg.setGameDataSeed(null);
    const kb = await import("@/data/knowledgeBase");
    expect(kb.CHAMPIONS_DB.length).toBe(173);
    expect(kb.ITEMS_DB.length).toBeGreaterThan(200);
  });
});
