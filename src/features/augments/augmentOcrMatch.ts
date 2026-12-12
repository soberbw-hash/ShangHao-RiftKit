import { HAIDOU_AUGMENT_STATS } from "@/data/generatedHaidou";
import {
  getHaidouAugmentStat,
  haidouAugmentGrade,
} from "@/data/haidouData";
import type { OcrCapture, OcrLine } from "@/services/bridge";

/** 一个候选海克斯的评级结果 */
interface AugmentOcrMatch {
  /** OCR 识别出的原文 */
  raw: string;
  /** 匹配到的海克斯名（未匹配到时为空） */
  name: string;
  matched: boolean;
  grade?: "S" | "A" | "B" | "C";
  winRate?: number;
  description?: string;
  icon?: string;
  /** 匹配置信度 0–1，用于过滤明显错误的匹配 */
  confidence: number;
}

export interface AugmentOcrResult {
  available: boolean;
  message: string;
  matches: AugmentOcrMatch[];
  /** 三选一里评级最高的那一个（按胜率），供 UI 标「首选」 */
  recommendedIndex: number;
}

/** 归一化：去空白/标点/全角，OCR 常把中文之间插空格或用错标点。 */
export function normalizeOcrText(input: string): string {
  return input
    .replace(/[\s\u3000]/g, "")
    .replace(/[，。！？、；：""''（）《》【】()[\]"'.,!?;:]/g, "")
    .toLowerCase();
}

/** 莱文斯坦编辑距离，用于容错 OCR 的个别错字。 */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

interface NameEntry {
  name: string;
  key: string;
}

let cachedNames: NameEntry[] | null = null;
function allAugmentNames(): NameEntry[] {
  if (!cachedNames) {
    const seen = new Set<string>();
    cachedNames = [];
    for (const key of Object.keys(HAIDOU_AUGMENT_STATS)) {
      const norm = normalizeOcrText(key);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      cachedNames.push({ name: key, key: norm });
    }
  }
  return cachedNames;
}

/** 把一段 OCR 文字匹配到最接近的海克斯名。
 * 规则：完全相等 > 包含（OCR 行里常带序号/多余字）> 编辑距离容错。
 * 短名字（≤2 字）要求严格相等，避免「双刀」误配一堆。
 */
export function matchAugmentName(raw: string): { name: string; confidence: number } | null {
  const key = normalizeOcrText(raw);
  if (!key) return null;
  const names = allAugmentNames();

  // 1) 完全相等
  const exact = names.find((e) => e.key === key);
  if (exact) return { name: exact.name, confidence: 1 };

  // 2) 包含：OCR 行可能是「1 双刀流」或「双刀流 增伤」
  const containing = names.filter((e) => e.key.length >= 2 && key.includes(e.key));
  if (containing.length === 1) {
    return { name: containing[0].name, confidence: 0.9 };
  }
  if (containing.length > 1) {
    // 取最长的那个，避免短名抢匹配
    containing.sort((a, b) => b.key.length - a.key.length);
    return { name: containing[0].name, confidence: 0.82 };
  }

  // 3) 编辑距离容错：只在长度接近时比较，长名字允许 1–2 个错字
  let best: { name: string; dist: number; ratio: number } | null = null;
  for (const e of names) {
    const lenDiff = Math.abs(e.key.length - key.length);
    if (lenDiff > 2) continue;
    const dist = editDistance(key, e.key);
    const ratio = dist / Math.max(e.key.length, key.length);
    if (ratio > 0.34) continue;
    if (!best || ratio < best.ratio) best = { name: e.name, dist, ratio };
  }
  if (best) {
    return { name: best.name, confidence: Math.max(0.4, 1 - best.ratio) };
  }
  return null;
}

/** 把一次 OCR 抓图结果转成可直接展示的评级列表。 */
export function buildAugmentOcrResult(capture: OcrCapture): AugmentOcrResult {
  const matches: AugmentOcrMatch[] = capture.lines.map((line: OcrLine) => {
    const hit = matchAugmentName(line.text);
    if (!hit) {
      return {
        raw: line.text,
        name: "",
        matched: false,
        confidence: 0,
      };
    }
    const stat = getHaidouAugmentStat(hit.name);
    return {
      raw: line.text,
      name: hit.name,
      matched: true,
      confidence: hit.confidence,
      grade: stat ? haidouAugmentGrade(stat.winRate) : undefined,
      winRate: stat?.winRate,
      description: stat?.description,
      icon: stat?.icon,
    };
  });

  // 推荐 = 匹配成功里胜率最高的那张卡的原始行序号
  let recommendedIndex = -1;
  let bestRate = -Infinity;
  matches.forEach((m, i) => {
    if (m.matched && typeof m.winRate === "number" && m.winRate > bestRate) {
      bestRate = m.winRate;
      recommendedIndex = i;
    }
  });

  return {
    available: capture.available,
    message: capture.message,
    matches,
    recommendedIndex,
  };
}
