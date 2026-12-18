import type { DataProvenance, DataQualityStatus } from "@/types/domain";

/** 质量状态的中文标签（与产品定义的五个处置等级一致） */
export const QUALITY_STATUS_LABEL: Record<DataQualityStatus, string> = {
  trusted: "可信",
  normal: "正常",
  review: "待核验",
  anomaly: "异常",
  conflict: "数据冲突",
};

/**
 * Wilson 95% 置信区间下限（传入胜率百分数 0–100 与样本数）。
 *
 * 用于推荐排序与证据强度判断：小样本的极端胜率不会因为数字高就排在
 * 大样本稳定胜率前面。
 */
export function wilsonLowerBound(winRatePct: number, sampleSize: number, z = 1.96): number {
  if (!Number.isFinite(winRatePct) || !Number.isFinite(sampleSize) || sampleSize <= 0) return 0;
  const p = Math.min(1, Math.max(0, winRatePct / 100));
  const n = sampleSize;
  const denom = 1 + (z * z) / n;
  const center = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n);
  return Math.max(0, (center - margin) / denom) * 100;
}

/** 检查一条来源记录缺少哪些关键字段（返回字段名，空数组表示完整） */
export function provenanceGaps(p: Partial<DataProvenance>): string[] {
  const gaps: string[] = [];
  if (!p.source?.trim()) gaps.push("source");
  if (!p.patch?.trim()) gaps.push("patch");
  if (!p.region || p.region === "UNKNOWN" || p.region === "MIXED") gaps.push("region");
  if (!p.updatedAt?.trim() && !p.collectedAt?.trim()) gaps.push("updatedAt");
  return gaps;
}

/**
 * 两份数据能否直接比较胜率。
 *
 * 必须同源、同版本、同地区、同模式/段位/样本口径——例如 ARAMKit 的组合胜率
 * 不能拿 Alunhex 的英雄平均胜率当基准，KR 数据不能和 Global 数据混算。
 */
export function canCompareProvenance(
  a: Partial<DataProvenance>,
  b: Partial<DataProvenance>,
): boolean {
  if (!a.source || !b.source) return false;
  return (
    a.source === b.source &&
    a.patch === b.patch &&
    a.region === b.region &&
    (a.mode ?? "all") === (b.mode ?? "all") &&
    (a.rankTier ?? "") === (b.rankTier ?? "") &&
    (a.sampleUnit ?? "") === (b.sampleUnit ?? "")
  );
}

/** 根据字段完整度与显式标记给出数据质量状态 */
export function classifyProvenance(p: Partial<DataProvenance>): DataQualityStatus {
  if (p.status) return p.status;
  const gaps = provenanceGaps(p);
  if (gaps.includes("source") || gaps.includes("patch")) return "anomaly";
  if (gaps.length > 0) return "review";
  return "normal";
}

/**
 * 检测数据集里的技能加点集中度：大量英雄共用同一套加点，可能是上游统计/采集异常。
 * 返回占比最高的一套及其占比（0–1），不预设阈值，由调用方决定是否告警。
 */
export function skillOrderConcentration(orders: string[]): {
  top: string;
  count: number;
  total: number;
  share: number;
} {
  const counts = new Map<string, number>();
  let total = 0;
  for (const raw of orders) {
    const key = raw.trim();
    if (!key) continue;
    total++;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let top = "";
  let count = 0;
  for (const [k, v] of counts) {
    if (v > count) {
      top = k;
      count = v;
    }
  }
  return { top, count, total, share: total > 0 ? count / total : 0 };
}

/** 中位数（空数组返回 NaN） */
function median(values: number[]): number {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return Number.NaN;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 胜率离群检测：与中位数偏离超过阈值（百分点）且样本足够大的条目。
 * 用于发现统计/采集异常，不直接下结论。
 */
export function winRateOutliers(
  rows: Array<{ name: string; winRate: number; sampleSize?: number }>,
  opts: { threshold?: number; minSample?: number } = {},
): Array<{ name: string; winRate: number; delta: number }> {
  const threshold = opts.threshold ?? 12;
  const minSample = opts.minSample ?? 1000;
  const mid = median(rows.map((r) => r.winRate));
  if (!Number.isFinite(mid)) return [];
  return rows
    .filter((r) => (r.sampleSize ?? Infinity) >= minSample && Math.abs(r.winRate - mid) >= threshold)
    .map((r) => ({ name: r.name, winRate: r.winRate, delta: Math.round((r.winRate - mid) * 10) / 10 }));
}

/** 缺失检测：期望列表里没出现的名字 */
export function missingNames(expected: string[], present: Iterable<string>): string[] {
  const set = new Set(present);
  return expected.filter((n) => !set.has(n));
}
