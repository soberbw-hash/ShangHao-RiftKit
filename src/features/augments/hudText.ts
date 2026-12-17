/**
 * 选人浮层战绩条的文案规则（纯函数，便于单测）。
 *
 * 左侧第一行是「近 N 局 X%」，右侧第二行以前在 KDA 和「本英雄 X%」之间来回跳：
 * 只玩过 1 场输掉就显示「本英雄 0%」，既误导又让整列右边缘参差不齐。
 * 规则改为：右侧默认固定 KDA；只有本英雄样本 ≥ 3 场才换成带场次的「本 N 场 X%」。
 */

/** 本英雄样本少于此数时，不拿它替换 KDA */
export const DRAFT_PERSONAL_MIN_GAMES = 3;

export function draftSecondLine(
  personal: { validCount: number; winRate: number },
  kdaRatio: number,
): string {
  if (personal.validCount >= DRAFT_PERSONAL_MIN_GAMES) {
    return `本${personal.validCount}场 ${personal.winRate}%`;
  }
  return `KDA  ${kdaRatio.toFixed(1)}`;
}

/**
 * 选人界面用的「最近战绩」圆点：按时间倒序取最近 N 场，true = 胜（绿点），false = 负（红点）。
 * 只取有结果的对局；没有时间戳时保持原有顺序。
 */
export function recentDots(
  matches: Array<{ win: boolean; playedAt?: string }>,
  count = 5,
): boolean[] {
  return [...matches]
    .sort((a, b) => {
      const x = a.playedAt ?? "";
      const y = b.playedAt ?? "";
      return x < y ? 1 : x > y ? -1 : 0;
    })
    .slice(0, count)
    .map((m) => m.win === true);
}
