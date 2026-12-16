import { PACKED_PINYIN_TABLE } from "@/data/hanziPinyinTable";

/**
 * 汉字拼音与同音字匹配工具：
 * 支持精确同音字、平翘舌/前后鼻音模糊音（2 字及以上）、全拼与首字母简拼匹配。
 */
let cachedMap: Map<string, string[]> | null = null;

function getPinyinMap(): Map<string, string[]> {
  if (cachedMap) return cachedMap;
  const map = new Map<string, string[]>();
  for (const entry of PACKED_PINYIN_TABLE.split("|")) {
    const colon = entry.indexOf(":");
    if (colon <= 0) continue;
    const syl = entry.slice(0, colon);
    const chars = entry.slice(colon + 1);
    for (const ch of chars) {
      const list = map.get(ch);
      if (list) list.push(syl);
      else map.set(ch, [syl]);
    }
  }
  cachedMap = map;
  return map;
}

const HANZI_RE = /[\u4e00-\u9fff]/;

function toFuzzySyllable(syl: string): string {
  return syl
    .replace(/^zh/, "z")
    .replace(/^ch/, "c")
    .replace(/^sh/, "s")
    .replace(/eng$/, "en")
    .replace(/ing$/, "in");
}

function textSyllables(text: string): string[][] {
  const map = getPinyinMap();
  const seq: string[][] = [];
  for (const ch of text) {
    if (!HANZI_RE.test(ch)) continue;
    seq.push(map.get(ch) ?? [ch]);
  }
  return seq;
}

function windowMatch(target: string[][], query: string[][], fuzzy: boolean): boolean {
  if (query.length === 0 || target.length < query.length) return false;
  for (let start = 0; start <= target.length - query.length; start += 1) {
    let ok = true;
    for (let k = 0; k < query.length; k += 1) {
      const tSet = target[start + k];
      const qSet = query[k];
      const hit = qSet.some((qs) =>
        tSet.some((ts) => (fuzzy ? toFuzzySyllable(ts) === toFuzzySyllable(qs) : ts === qs)),
      );
      if (!hit) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

export function matchHomophoneOrPinyin(candidates: Array<string | undefined>, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return false;

  if (HANZI_RE.test(q)) {
    const qSeq = textSyllables(q);
    if (qSeq.length === 0) return false;
    const allowFuzzy = qSeq.length >= 2;
    for (const raw of candidates) {
      if (!raw) continue;
      const tSeq = textSyllables(raw);
      if (windowMatch(tSeq, qSeq, false)) return true;
      if (allowFuzzy && windowMatch(tSeq, qSeq, true)) return true;
    }
    return false;
  }

  if (/^[a-z]{2,}$/.test(q)) {
    for (const raw of candidates) {
      if (!raw) continue;
      const tSeq = textSyllables(raw);
      if (tSeq.length === 0) continue;
      const joined = tSeq.map((s) => s[0]).join("");
      if (joined.includes(q)) return true;
      const initials = tSeq.map((s) => s[0][0] ?? "").join("");
      if (initials.includes(q)) return true;
    }
  }
  return false;
}
