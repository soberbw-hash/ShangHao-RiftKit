/**
 * 备战席胜率 → T 级（T1~T5，与英雄推荐里的 haidouHeroTier 同一套阈值）。
 *
 * 头像左上角贴 T 级角标，头像正下方显示具体胜率（绿高红低）。
 */
type BenchGrade = "T1" | "T2" | "T3" | "T4" | "T5";

/** 角标色块 token（对齐 --hud-* 色板） */
type BenchTone = "gold" | "aqua" | "slate" | "muted" | "danger";

const THRESHOLDS: Array<{ min: number; grade: BenchGrade; tone: BenchTone }> = [
  { min: 53, grade: "T1", tone: "gold" },
  { min: 51, grade: "T2", tone: "aqua" },
  { min: 49, grade: "T3", tone: "slate" },
  { min: 47, grade: "T4", tone: "muted" },
  { min: -Infinity, grade: "T5", tone: "danger" },
];

/** 胜率（百分数，如 56.8）→ 档位 */
export function benchGradeOf(winRate: number): BenchGrade {
  if (!Number.isFinite(winRate)) return "T5";
  return THRESHOLDS.find((t) => winRate >= t.min)!.grade;
}

/** 档位 → 色条 token（角标底色） */
export function benchToneOf(winRate: number): BenchTone {
  if (!Number.isFinite(winRate)) return "danger";
  return THRESHOLDS.find((t) => winRate >= t.min)!.tone;
}

/**
 * 胜率小字配色：参考图里高胜率绿、低胜率红（二分，不用五档）。
 * 50% 为界的正负色，比档位色更易一眼判断强弱。
 */
export function rateToneOf(winRate: number): "aqua" | "danger" {
  return Number.isFinite(winRate) && winRate >= 50 ? "aqua" : "danger";
}
