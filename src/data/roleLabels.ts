/** 分路中文名：界面统一显示中文，不把 LCU 的 MID/JUNGLE 直接抛给用户 */
export const ROLE_LABELS: Record<string, string> = {
  TOP: "上单",
  JUNGLE: "打野",
  MID: "中单",
  ADC: "下路",
  SUPPORT: "辅助",
  FILL: "补位",
};

/** 窄空间用的单字缩写 */
export const ROLE_SHORT: Record<string, string> = {
  TOP: "上",
  JUNGLE: "野",
  MID: "中",
  ADC: "下",
  SUPPORT: "辅",
  FILL: "补",
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_LABELS[role] ?? role;
}

export function roleShort(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_SHORT[role] ?? role.slice(0, 1);
}
