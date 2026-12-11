import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { comparePatch, parsePatch, patchBadgeLabel, patchStatus } from "@/features/gamedata/patchStatus";

/**
 * 版本比较的不变量：必须按数字比，不能按字符串。
 * 16.10 比 16.9 新——字符串比较会得出反的结论，这正是「落后提醒」最容易错的地方。
 */
describe("补丁版本比较", () => {
  it("解析各种真实形态", () => {
    expect(parsePatch("16.23")).toEqual({ major: 16, minor: 23 });
    expect(parsePatch("16.23.1")).toEqual({ major: 16, minor: 23 });
    expect(parsePatch("16.23 (静态离线快照)")).toEqual({ major: 16, minor: 23 });
    expect(parsePatch("")).toBeNull();
    expect(parsePatch(null)).toBeNull();
  });

  it("16.10 比 16.9 新（字符串比较会错）", () => {
    expect(comparePatch("16.10", "16.9")).toBe("behind");
    expect(comparePatch("16.9", "16.10")).toBe("ahead");
  });

  it("主版本变化优先于次版本", () => {
    expect(comparePatch("17.0", "16.99")).toBe("behind");
  });

  it("缺失任一侧都判 unknown，不乱报警", () => {
    expect(comparePatch(null, "16.23")).toBe("unknown");
    expect(comparePatch("16.23", null)).toBe("unknown");
  });

  it("任意补丁对：比较结果与数值顺序一致（属性）", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        (a, b, c, d) => {
          const client = `${a}.${b}`;
          const data = `${c}.${d}`;
          const rel = comparePatch(client, data);
          const cmp = a !== c ? Math.sign(a - c) : Math.sign(b - d);
          if (cmp === 0) expect(rel).toBe("match");
          else if (cmp > 0) expect(rel).toBe("behind");
          else expect(rel).toBe("ahead");
        },
      ),
      { numRuns: 300 },
    );
  });

  it("落后时文案同时给出两个版本号", () => {
    const status = patchStatus("16.24", "16.23");
    expect(status.relation).toBe("behind");
    const label = patchBadgeLabel(status);
    expect(label).toContain("16.24");
    expect(label).toContain("16.23");
    expect(label).toContain("落后");
  });

  it("一致时文案不出现「落后」", () => {
    const label = patchBadgeLabel(patchStatus("16.23.1", "16.23"));
    expect(label).not.toContain("落后");
    expect(label).toContain("已匹配");
  });
});
