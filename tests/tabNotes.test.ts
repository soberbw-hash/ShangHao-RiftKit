import { describe, expect, it } from "vitest";
import { tabDetailRect, tabGeometry, tabNoteParts } from "@/features/augments/tabNotes";
import type { LivePlayer } from "@/features/prophet/liveTactics";

const player = (over: Partial<LivePlayer> = {}): LivePlayer => ({
  championName: "Yasuo",
  championCn: "疾风剑豪",
  team: "ORDER",
  name: "不进女色",
  level: 12,
  isDead: false,
  respawnTimer: 0,
  kills: 0,
  deaths: 0,
  assists: 0,
  cs: 100,
  goldSpent: 0,
  items: [],
  ...over,
});

describe("Tab 文字注释几何（按 4K 实机截图校准）", () => {
  it("3840×2160：计分板水平居中，宽度/行位与实机一致", () => {
    const geo = tabGeometry(3840, 2160);
    expect(geo.panelW).toBe(2311);
    expect(geo.panelLeft).toBe(765);
    expect(geo.panelRight).toBe(3076);
    expect(geo.panelTop).toBe(492);
    expect(geo.panelBottom).toBe(1393);
    expect(geo.rows).toEqual([698, 823, 948, 1074, 1199]);
    const detail = tabDetailRect(3840, 2160);
    // 比计分板略窄（0.965H）且水平居中，高度收到 0.21H，避开底部英雄/技能栏
    expect(detail.w).toBe(2084);
    expect(detail.x).toBe(878);
    expect(detail.x + detail.w / 2).toBeCloseTo(1920, 0);
    expect(detail.y).toBe(geo.panelBottom - 2);
    expect(detail.h).toBe(454);
  });

  it.each([
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
    [2560, 1600],
    [3840, 2160],
  ])("%i×%i：行对齐、左右留白足够、长框不超出屏幕", (width, height) => {
    const geo = tabGeometry(width, height);
    expect(geo.rows).toHaveLength(5);
    for (let i = 0; i < 5; i++) {
      // Rust accepts("tab") 的安全带：y ∈ [H/6, 5H/6]
      expect(geo.rows[i]).toBeGreaterThan(height / 6);
      expect(geo.rows[i]).toBeLessThan((height * 5) / 6);
      if (i > 0) expect(geo.rows[i] - geo.rows[i - 1]).toBeGreaterThan(0);
    }
    expect(geo.panelLeft).toBeGreaterThan(40);
    expect(width - geo.panelRight).toBeGreaterThan(40);
    const detail = tabDetailRect(width, height);
    expect(detail.y + detail.h).toBeLessThanOrEqual(height);
    expect(detail.x + detail.w).toBeLessThanOrEqual(width);
  });
});

describe("Tab 单行注释文案", () => {
  it("有选人战绩：我 · 档位 胜率 · 近 N 场 x 胜 y 负", () => {
    const parts = tabNoteParts(player({ isDead: true, respawnTimer: 7.2 }), {
      tier: "纯大腿",
      winRate: 58.4,
      dots: [true, true, false, true, true],
    }, true, false, undefined);
    const text = parts.map((p) => p.text).join("");
    expect(text).toBe("我 · 纯大腿 58% · 近5场4胜1负 · 阵亡8s");
    expect(parts.find((p) => p.text === "纯大腿")?.color).toBe("gold");
  });

  it("敌方通天/大腿追加「重点盯防」，敌方其他档位不加", () => {
    const scout = { tier: "通天代", winRate: 62.2, dots: [true, true, true, true, true] };
    expect(tabNoteParts(player({ team: "CHAOS" }), scout, false, true, undefined).map((p) => p.text).join("")).toContain("重点盯防");
    expect(tabNoteParts(player({ team: "CHAOS" }), { ...scout, tier: "上等马" }, false, true, undefined).map((p) => p.text).join("")).not.toContain("重点盯防");
  });

  it("没有选人战绩时退回海斗英雄胜率；完全没有数据时给出提示而不是空白", () => {
    const hero = tabNoteParts(player(), null, false, true, 52.4).map((p) => p.text).join("");
    expect(hero).toBe("疾风剑豪 52%");
    const none = tabNoteParts(player(), null, false, false, undefined).map((p) => p.text).join("");
    expect(none).toBe("疾风剑豪 · 暂无战绩");
  });
});
