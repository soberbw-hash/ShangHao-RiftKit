import { describe, expect, it } from "vitest";
import { lobbyCardBox } from "@/features/augments/lobbyCard";

describe("大厅战绩卡几何（按 1920×1080 实机大厅截图标定）", () => {
  it("1920×1080：居中于玩家卡牌列，落在徽章下沿与底座上沿之间", () => {
    const box = lobbyCardBox(1920, 1080);
    expect(box).toEqual({ x: 647, y: 710, w: 300, h: 91 });
    // 卡牌列中心 0.41536W；徽章下沿 ~705、底座上沿 ~806，卡面中心 755.5 居中
    expect(Math.abs(box.x + box.w / 2 - 797.5)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.h / 2 - 755.5)).toBeLessThanOrEqual(1);
  });

  it.each([
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ])("%i×%i：始终居中于卡牌列、留在屏幕内且满足 Rust 校验区域", (width, height) => {
    const box = lobbyCardBox(width, height);
    // 水平中心与卡牌列中心 0.41536W、纵向中心 0.6995H 对齐（±1px 取整误差）
    expect(Math.abs(box.x + box.w / 2 - width * 0.41536)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.h / 2 - height * 0.6995)).toBeLessThanOrEqual(1);
    // 高宽比保持 300:91，不会随窗口比例变形
    expect(box.w / box.h).toBeCloseTo(3.3, 1);
    // Rust accepts("lobby")：0.25W..0.6W、0.6H..0.8H、w<=W/5、h<=H/10
    expect(box.x).toBeGreaterThanOrEqual(width * 0.25);
    expect(box.x + box.w).toBeLessThanOrEqual(width * 0.6);
    expect(box.y).toBeGreaterThanOrEqual(height * 0.6);
    expect(box.y + box.h).toBeLessThanOrEqual(height * 0.8);
    expect(box.w).toBeLessThanOrEqual(width * 0.2);
    expect(box.h).toBeLessThanOrEqual(height * 0.1);
  });
});
