import type { GameModeId } from "@/types/domain";

/** 模式中文名：界面只展示中文，不把 LCU 的英文枚举直接抛给用户 */
export const MODE_LABELS: Record<GameModeId, string> = {
  ranked_solo: "单双排",
  ranked_flex: "灵活组排",
  normal: "匹配模式",
  aram: "极地大乱斗",
  aram_hex: "海克斯大乱斗",
  arena: "斗魂竞技场",
  urf: "无限火力",
};

export function modeLabel(mode: string): string {
  return MODE_LABELS[mode as GameModeId] ?? mode;
}
