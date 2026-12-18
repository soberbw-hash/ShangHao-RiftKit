import { describe, expect, it } from "vitest";
import { tabDetailRect, tabGeometry, tabNoteParts, tierTagBox } from "@/features/augments/tabNotes";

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

describe("Tab 行外小字：只写胜率与 KD", () => {
  it("有选人战绩：胜率 + KD，不再带「我」和档位、近 N 场", () => {
    const parts = tabNoteParts({ tier: "纯大腿", winRate: 58.4, kd: 10.82 }, undefined);
    const text = parts.map((p) => p.text).join("");
    expect(text).toBe("胜率 58% · KD 10.8");
    expect(parts.find((p) => p.text === "58%")?.color).toBe("aqua");
    const low = tabNoteParts({ tier: "下等马", winRate: 41.2, kd: 2.6 }, undefined).map((p) => p.text).join("");
    expect(low).toBe("胜率 41% · KD 2.6");
    expect(tabNoteParts({ tier: "下等马", winRate: 41.2, kd: 2.6 }, undefined).find((p) => p.text === "41%")?.color).toBe("danger");
  });

  it("KD 封顶 99+；没有选人战绩时退回海斗英雄胜率；完全没有数据时给出提示而不是空白", () => {
    expect(tabNoteParts({ tier: "通天代", winRate: 66.6, kd: 128.4 }, undefined).map((p) => p.text).join("")).toBe("胜率 67% · KD 99+");
    const hero = tabNoteParts(null, 52.4).map((p) => p.text).join("");
    expect(hero).toBe("英雄胜率 52%");
    const none = tabNoteParts(null, undefined).map((p) => p.text).join("");
    expect(none).toBe("暂无战绩");
  });
});

describe("计分板行内称号：贴在玩家 ID 右侧，敌方镜像", () => {
  const bounds = { width: 3840, height: 2160 };

  it("左侧面板：称号在 ID 右侧，落在第一行 ID 线上方安全位置", () => {
    const box = tierTagBox(bounds, "left", 0, 112, 84)!;
    // ID 中心距面板左边 0.2242×面板宽（4 字 ID 左缘落在 ≈0.200×处）；称号紧跟 ID 右缘
    expect(box.x).toBe(Math.round(765 + 2311 * 0.2242 + 56 + 12));
    expect(box.w).toBe(84 + 28);
    expect(box.h).toBe(42);
    // 第一行中心 698，ID 线在行中心上方 0.277×行高（125.28）
    expect(box.y).toBe(Math.round(698 - 125.28 * 0.277 - 21));
    // 远离屏幕边缘，满足 Rust accepts("tab") 的中段安全带
    expect(box.y).toBeGreaterThan(2160 / 6);
    expect(box.y + box.h).toBeLessThan((2160 * 5) / 6);
  });

  it("左右两侧互为镜像：右半面板称号落在 ID 左侧", () => {
    const left = tierTagBox(bounds, "left", 2, 112, 84)!;
    const right = tierTagBox(bounds, "right", 2, 112, 84)!;
    const center = bounds.width / 2;
    // 左侧 [x, x+w] 关于面板中线镜像 = 右侧 [x', x'+w]
    expect(right.x + right.w).toBeCloseTo(2 * center - left.x, -1);
    expect(right.x).toBeGreaterThan(center);
    expect(right.y).toBe(left.y);
    expect(right.w).toBe(left.w);
  });

  it("长 ID 也不会跨过计分板中线；各分辨率都留在屏幕内", () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]] as const) {
      const b = { width: w, height: h };
      const g = tabGeometry(w, h);
      const mid = w / 2;
      const left = tierTagBox(b, "left", 4, w * 0.2, h * 0.05)!;
      const right = tierTagBox(b, "right", 4, w * 0.2, h * 0.05)!;
      expect(left.x + left.w).toBeLessThanOrEqual(mid);
      expect(right.x).toBeGreaterThanOrEqual(mid);
      expect(right.x + right.w).toBeLessThanOrEqual(g.panelRight);
      expect(left.x).toBeGreaterThanOrEqual(g.panelLeft);
      expect(left.y).toBeGreaterThanOrEqual(0);
      expect(left.y + left.h).toBeLessThanOrEqual(h);
    }
  });
});
