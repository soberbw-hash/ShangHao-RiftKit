import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { briefText } from "@/lib/text";

/**
 * 截断规则的不变量：宁可短，也不能在词中间断开。
 * 这是从「奈德丽技能说明显示成半句话」那个真实问题反推出来的约束。
 */
describe("briefText：只在标点处收尾", () => {
  it("不超过上限时原样返回", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), (text) => {
        const trimmed = text.trim();
        expect(briefText(trimmed, 40)).toBe([...trimmed].length <= 40 ? trimmed : briefText(trimmed, 40));
      }),
      { numRuns: 200 },
    );
  });

  it("结果必须以句末标点或省略号结尾，不能停在半句", () => {
    const punctuation = ["。", "！", "？", "…"];
    fc.assert(
      fc.property(fc.string({ minLength: 41, maxLength: 200 }), (text) => {
        const out = briefText(text, 40);
        if (out === text.trim()) return;
        const last = out.at(-1) ?? "";
        // 截断后必须以标点或省略号收尾，或者本来就没超过上限
        expect(punctuation.includes(last) || out === text.trim()).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it("真实长句：在句末标点处收尾", () => {
    const real =
      "亚恒对敌方英雄打出的攻击和技能会为他提供【果决】层数，每层获得额外攻击力。当叠满【果决】时，亚恒获得攻击力提升并且能够复活。";
    const out = briefText(real);
    expect([...out].length).toBeLessThanOrEqual(69);
    // 要么整句结束，要么明确标出「还有下文」
    expect(/[。！？…]$/.test(out) || out === real).toBe(true);
    expect(out.endsWith("，")).toBe(false);
  });

  it("没有标点时也必须带省略号，让人知道还有下文", () => {
    const noPunct = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const out = briefText(noPunct, 20, 30);
    expect(out.endsWith("…")).toBe(true);
    expect([...out].length).toBeLessThanOrEqual(21);
  });
});
