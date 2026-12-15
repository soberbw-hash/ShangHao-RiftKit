import { describe, expect, it } from "vitest";
import { computeFixedTooltipPos, computePointerTooltipPos } from "../src/design-system/components";

describe("tooltip cursor avoidance", () => {
  it("places explanation tooltips above the anchor and cursor tip when space allows", () => {
    const pos = computeFixedTooltipPos(
      { left: 260, top: 340, bottom: 360 },
      280,
      72,
      { x: 350, y: 350 },
    );
    expect(pos.placeAbove).toBe(true);
    expect(pos.top).toBeLessThanOrEqual(340 - 14);
  });

  it("shifts right of an enlarged cursor when near the top of the window", () => {
    const pos = computeFixedTooltipPos(
      { left: 260, top: 24, bottom: 44 },
      280,
      72,
      { x: 320, y: 36 },
    );
    expect(pos.placeAbove).toBe(false);
    expect(pos.left).toBeGreaterThanOrEqual(320 + 48);
  });

  it("shifts left of the cursor when near top-right and right side would overflow", () => {
    const pos = computeFixedTooltipPos(
      { left: 980, top: 24, bottom: 44 },
      280,
      72,
      { x: 1020, y: 36 },
    );
    expect(pos.placeAbove).toBe(false);
    expect(pos.left + 280).toBeLessThanOrEqual(1020 - 18);
  });

  it("places pointer-following rune tips above the cursor by default", () => {
    const pos = computePointerTooltipPos({ x: 520, y: 420 }, 264, 120);
    expect(pos.placeAbove).toBe(true);
    expect(pos.top).toBeLessThanOrEqual(420 - 14);
  });
});
