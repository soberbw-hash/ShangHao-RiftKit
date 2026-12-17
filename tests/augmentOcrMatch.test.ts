import { describe, expect, it } from "vitest";
import {
  buildAugmentOcrResult,
  cardLabels,
  editDistance,
  matchAugmentName,
  normalizeOcrText,
} from "@/features/augments/augmentOcrMatch";
import type { OcrCapture } from "@/services/bridge";

describe("OCR 文字归一化", () => {
  it("去掉空白、全角空格与常见标点", () => {
    expect(normalizeOcrText("  巨 人　杀 手，")).toBe("巨人杀手");
    expect(normalizeOcrText("尤里卡！")).toBe("尤里卡");
  });
});

describe("编辑距离", () => {
  it("相同字符串为 0，单字差异为 1", () => {
    expect(editDistance("珠光护手", "珠光护手")).toBe(0);
    expect(editDistance("珠光护手", "珠光手")).toBe(1);
  });
});

describe("海克斯名称匹配", () => {
  it("精确匹配", () => {
    const hit = matchAugmentName("巨人杀手");
    expect(hit?.name).toBe("巨人杀手");
    expect(hit?.confidence).toBe(1);
  });

  it("OCR 行带序号时能靠包含关系匹配", () => {
    const hit = matchAugmentName("1 双刀流");
    expect(hit?.name).toBe("双刀流");
    expect(hit?.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it("个别错字时靠编辑距离容错", () => {
    const hit = matchAugmentName("珠光护手".replace("护", "沪"));
    expect(hit?.name).toBe("珠光护手");
  });

  it("无关文字不硬凑", () => {
    expect(matchAugmentName("欢迎来到英雄联盟")).toBeNull();
  });
});

describe("OCR 结果到评级的转换", () => {
  const cap = (lines: string[]): OcrCapture => ({
    available: true,
    text: lines.join("\n"),
    lines: lines.map((text, i) => ({ text, centerX: (i + 0.5) / lines.length, centerY: 0.5 })),
    message: "",
    width: 1000,
    height: 300,
  });

  it("三选一里胜率最高的标为首选", () => {
    const result = buildAugmentOcrResult(cap(["巨人杀手", "尤里卡", "歌利亚巨人"]));
    expect(result.matches).toHaveLength(3);
    expect(result.matches.every((m) => m.matched)).toBe(true);
    expect(result.matches.every((m) => m.grade === "S")).toBe(true);
    // 尤里卡胜率 60.99，歌利亚 60.95，巨人杀手 57.97
    expect(result.matches[result.recommendedIndex].name).toBe("尤里卡");
  });

  it("OCR 不可用时透传状态和提示", () => {
    const result = buildAugmentOcrResult({
      available: false,
      text: "",
      lines: [],
      message: "系统未安装中文识别语言包",
      width: 0,
      height: 0,
    });
    expect(result.available).toBe(false);
    expect(result.message).toContain("中文");
    expect(result.matches).toHaveLength(0);
  });

  it("未识别到文字时返回空匹配", () => {
    const result = buildAugmentOcrResult(cap([]));
    expect(result.matches).toHaveLength(0);
    expect(result.recommendedIndex).toBe(-1);
  });
});

describe("三选一：英雄样本缺失时的兜底", () => {
  const cap = (lines: string[]): OcrCapture => ({
    available: true,
    text: lines.join("\n"),
    lines: lines.map((text, i) => ({ text, centerX: (i + 0.5) / lines.length, centerY: 0.5 })),
    message: "",
    width: 1000,
    height: 300,
  });

  it("阿狸没有「歌利亚巨人」的英雄样本时，用全英雄均值补齐胜率与评级并标注口径", () => {
    const result = buildAugmentOcrResult(cap(["歌利亚巨人", "尤里卡", "巨人杀手"]), 103);
    const fallback = result.matches[0];
    expect(fallback.matched).toBe(true);
    expect(typeof fallback.winRate).toBe("number");
    expect(fallback.grade).toBeTruthy();
    expect(fallback.route).toBe("全英雄均值");
    // 有英雄实测的仍走英雄样本，不标均值
    expect(result.matches[1].route).toBeUndefined();
    expect(typeof result.matches[1].winRate).toBe("number");
  });

  it("三张都能匹配时三张都出标签：哪怕某张连全局数据都没有，也不丢掉中间那张", () => {
    const labels = cardLabels(cap(["史莱姆时间", "尤里卡", "歌利亚巨人"]), 103);
    expect(labels).toHaveLength(3);
    expect(labels.map((l) => l.name)).toEqual(["史莱姆时间", "尤里卡", "歌利亚巨人"]);
  });
});
