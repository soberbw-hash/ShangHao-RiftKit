import { isLaneMode, modeLabel } from "@/data/modeLabels";

/** 分路中文名：界面统一显示中文，不把 LCU 的 MID/JUNGLE 直接抛给用户 */
const ROLE_LABELS: Record<string, string> = {
  TOP: "上单",
  JUNGLE: "打野",
  MID: "中单",
  ADC: "下路",
  SUPPORT: "辅助",
  FILL: "补位",
  FLEX: "自由",
};

/** 窄空间用的单字缩写（非分路 FLEX 不展示角标） */
const ROLE_SHORT: Record<string, string> = {
  TOP: "上",
  JUNGLE: "野",
  MID: "中",
  ADC: "下",
  SUPPORT: "辅",
  FILL: "补",
  FLEX: "",
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_LABELS[role] ?? role;
}

export function roleShort(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_SHORT[role] ?? role.slice(0, 1);
}

/**
 * 详情标题的副标签：
 * 峡谷分路模式（单双排/灵活/匹配）有明确位置时显示分路；
 * 大乱斗、海克斯大乱斗、斗魂竞技场、无限火力等无分路模式一律显示模式中文名。
 */
export function matchContextLabel(mode: string, role: string | null | undefined): string {
  if (isLaneMode(mode) && role && role !== "FLEX") {
    return roleLabel(role);
  }
  return modeLabel(mode);
}
