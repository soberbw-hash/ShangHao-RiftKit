import { describe, expect, it } from "vitest";
import {
  DEFAULT_HUD_HOTKEYS,
  HOTKEY_FIELD,
  HUD_HOTKEY_ACTIONS,
  hotkeyLabel,
  keyEventToVk,
  normalizeHotkeys,
} from "@/features/hud/hotkeys";

const key = (code: string) => ({ code });

describe("局内快捷键", () => {
  it("把浏览器按键码映射到 Windows VK", () => {
    expect(keyEventToVk(key("Tab"))).toBe(0x09);
    expect(keyEventToVk(key("Space"))).toBe(0x20);
    expect(keyEventToVk(key("KeyA"))).toBe(0x41);
    expect(keyEventToVk(key("Digit7"))).toBe(0x37);
    expect(keyEventToVk(key("F8"))).toBe(0x77);
    expect(keyEventToVk(key("ArrowUp"))).toBe(0x26);
    expect(keyEventToVk(key("NumpadEnter"))).toBe(0x0d);
  });

  it("拒绝 Esc、修饰键和不认识的键", () => {
    expect(keyEventToVk(key("Escape"))).toBeNull();
    expect(keyEventToVk(key("ControlLeft"))).toBeNull();
    expect(keyEventToVk(key("ShiftRight"))).toBeNull();
    expect(keyEventToVk(key("Unidentified"))).toBeNull();
  });

  it("默认战况键跟随游戏设置，另外两个键是 Space / F8", () => {
    expect(DEFAULT_HUD_HOTKEYS).toEqual({
      enabled: true,
      scoreboardVk: 0,
      detailVk: 0x20,
      buildVk: 0x77,
    });
    expect(hotkeyLabel(0)).toBe("Tab");
    expect(hotkeyLabel(0x20)).toBe("Space");
    expect(hotkeyLabel(0x77)).toBe("F8");
  });

  it("旧配置或损坏配置收敛成合法值", () => {
    expect(normalizeHotkeys(undefined)).toEqual(DEFAULT_HUD_HOTKEYS);
    expect(normalizeHotkeys({ enabled: false, detailVk: 999, buildVk: 0, scoreboardVk: -1 })).toEqual({
      enabled: false,
      scoreboardVk: 0,
      detailVk: 0x20,
      buildVk: 0x77,
    });
    expect(normalizeHotkeys({ enabled: true, scoreboardVk: 0x09, detailVk: 0x41, buildVk: 0x78 })).toEqual({
      enabled: true,
      scoreboardVk: 0x09,
      detailVk: 0x41,
      buildVk: 0x78,
    });
  });

  it("三个动作各自对应唯一配置字段", () => {
    expect(HUD_HOTKEY_ACTIONS.map((a) => HOTKEY_FIELD[a.id])).toEqual([
      "scoreboardVk",
      "detailVk",
      "buildVk",
    ]);
  });
});
