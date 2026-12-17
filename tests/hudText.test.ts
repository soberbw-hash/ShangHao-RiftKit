import { describe, expect, it } from "vitest";
import { draftSecondLine, recentDots, DRAFT_PERSONAL_MIN_GAMES } from "@/features/augments/hudText";

describe("选人浮层战绩条右侧文案", () => {
  it("本英雄样本不足 3 场时固定显示 KDA", () => {
    expect(draftSecondLine({ validCount: 0, winRate: 0 }, 10.6)).toBe("KDA  10.6");
    expect(draftSecondLine({ validCount: 1, winRate: 0 }, 4.2)).toBe("KDA  4.2");
    expect(draftSecondLine({ validCount: 2, winRate: 100 }, 3.0)).toBe("KDA  3.0");
  });

  it("样本达到门槛才换成带场次的本英雄胜率", () => {
    expect(DRAFT_PERSONAL_MIN_GAMES).toBe(3);
    expect(draftSecondLine({ validCount: 3, winRate: 67 }, 5.1)).toBe("本3场 67%");
    expect(draftSecondLine({ validCount: 12, winRate: 58 }, 2.4)).toBe("本12场 58%");
  });
});

describe("选人界面最近战绩圆点", () => {
  it("按时间倒序取最近 5 场，胜为绿( true )负为红( false )", () => {
    const matches = [
      { win: false, playedAt: "2026-12-01T10:00:00Z" },
      { win: true, playedAt: "2026-12-05T10:00:00Z" },
      { win: true, playedAt: "2026-12-03T10:00:00Z" },
      { win: true, playedAt: "2026-12-07T10:00:00Z" },
      { win: false, playedAt: "2026-12-02T10:00:00Z" },
      { win: true, playedAt: "2026-12-06T10:00:00Z" },
      { win: false, playedAt: "2026-12-04T10:00:00Z" },
    ];
    expect(recentDots(matches)).toEqual([true, true, true, false, true]);
  });
  it("不足 5 场或空数据时只给实际场次", () => {
    expect(recentDots([])).toEqual([]);
    expect(recentDots([{ win: true, playedAt: "2026-12-07T00:00:00Z" }])).toEqual([true]);
  });
});
