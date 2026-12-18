import { describe, expect, it } from "vitest";
import { benchGradeOf, benchToneOf, rateToneOf } from "@/features/augments/benchGrade";

describe("备战席胜率 → T1~T5 档位", () => {
  it("五档边界按大乱斗胜率分布划分", () => {
    expect(benchGradeOf(58)).toBe("T1");
    expect(benchGradeOf(53)).toBe("T1");
    expect(benchGradeOf(52.9)).toBe("T2");
    expect(benchGradeOf(51)).toBe("T2");
    expect(benchGradeOf(50.9)).toBe("T3");
    expect(benchGradeOf(49)).toBe("T3");
    expect(benchGradeOf(48.9)).toBe("T4");
    expect(benchGradeOf(47)).toBe("T4");
    expect(benchGradeOf(46.9)).toBe("T5");
  });

  it("档位与色条 token 一一对应", () => {
    expect(benchToneOf(58)).toBe("gold");
    expect(benchToneOf(52)).toBe("aqua");
    expect(benchToneOf(50)).toBe("slate");
    expect(benchToneOf(48)).toBe("muted");
    expect(benchToneOf(46)).toBe("danger");
  });

  it("胜率小字按 50% 二分绿/红", () => {
    expect(rateToneOf(58.3)).toBe("aqua");
    expect(rateToneOf(50)).toBe("aqua");
    expect(rateToneOf(49.9)).toBe("danger");
    expect(rateToneOf(44.2)).toBe("danger");
    expect(rateToneOf(Number.NaN)).toBe("danger");
  });

  it("异常输入落到 T5 档，不产生脏数据", () => {
    expect(benchGradeOf(Number.NaN)).toBe("T5");
    expect(benchGradeOf(Number.POSITIVE_INFINITY)).toBe("T5");
    expect(benchToneOf(Number.NaN)).toBe("danger");
  });
});
