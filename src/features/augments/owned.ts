import { AUGMENTS_DB } from "@/data/knowledgeBase";
import type { OcrLine } from "@/services/bridge";
import { editDistance, normalizeOcrText } from "./augmentOcrMatch";

export type Choice = { name: string; from?: string };
const names = new Map(AUGMENTS_DB.filter(a => a.mode === "海克斯大乱斗").map(a => [normalizeOcrText(a.name), a]));
const grades: Record<string,string> = { "质变：棱彩阶":"棱彩", "质变：黄金阶":"金色", "质变：白银阶":"银色" };
const marker = /^(?:已选择|已获得|已选|你获得了|获得了|已获取|质变结果)[：:]?/;
const arrow = /^(质变[：:]?(?:棱彩阶|黄金阶|白银阶|混沌))(?:→|->|=>|变为|变成|获得|转化为|乛|一|➜|⇒)(.+)$/;

function resultName(text:string) {
  const key = normalizeOcrText(text);
  const exact = names.get(key);
  if (exact || key.length < 4 || key.length > 12 || key.startsWith("质变")) return exact;
  // 仅限有明确前缀的结果行，且同长度只存在一个一字之差的候选。
  const near = [...names.keys()].filter(k => k.length===key.length && k[0]===key[0] && editDistance(k,key)===1);
  return near.length===1 ? names.get(near[0]) : undefined;
}

function parseLine(raw:string):Choice[] {
  const text = raw.replace(/\s/g,"");
  const value = text.replace(marker,"");
  const pair = value.match(arrow);
  if (pair) {
    const source = names.get(normalizeOcrText(pair[1]))?.name;
    if (!source) return [];
    const parts=pair[2].split(/[、，,+＋]/);
    if (parts.length > (source==="质变：混沌" ? 2 : 1)) return [];
    const results:Choice[]=[];
    for(const part of parts) {
      const hit=resultName(part);
      if (!hit || source===hit.name || (grades[source] && hit.tier!==grades[source])) return [];
      results.push({from:source,name:hit.name});
    }
    return results;
  }
  if (value===text || /[、，,+＋→]/.test(value)) return [];
  const hit=resultName(value);
  return hit ? [{name:hit.name}] : [];
}

export function readRewards(lines:OcrLine[]) {
  const candidates:Choice[]=[];
  for(const l of lines) {
    const text=l.text.replace(/\s/g,"");
    const parsed=parseLine(text);
    if(parsed.length) { candidates.push(...parsed); continue; }
    // 只拼接明确的结果提示与它紧邻的唯一一行，不拼三张候选。
    if(!(marker.test(text) && !text.replace(marker,"")) && !/^质变[：:]?(棱彩阶|黄金阶|混沌)(→|->|变为|变成|乛|一)$/.test(text)) continue;
    const nearby=lines.filter(r=>r!==l && (
      (Math.abs(l.centerY-r.centerY)<.04 && r.centerX>l.centerX && r.centerX-l.centerX<.22) ||
      (r.centerY>l.centerY && r.centerY-l.centerY<.14 && Math.abs(l.centerX-r.centerX)<.075)
    ));
    if(nearby.length===1) candidates.push(...parseLine(text+nearby[0].text));
  }
  return [...new Map(candidates.map(c=>[c.name,c])).values()];
}

export function mergeRewards(previous:Choice[], rewards:Choice[]) {
  let next=previous;
  for(const c of rewards) {
    if (next.some(r=>r.from===c.name)) continue;
    const prior=next.find(r=>r.name===c.name);
    if (prior && (!c.from || prior.from===c.from)) continue;
    const keep=next.filter(r=>r.name!==c.from && r.name!==c.name);
    if(keep.length<6) next=[...keep,c];
  }
  return next;
}
