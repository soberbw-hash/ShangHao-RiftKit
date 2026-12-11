#!/usr/bin/env node
/**
 * 重复代码检测：按「归一化后的连续行窗口」找跨文件克隆块。
 *
 * 目的不是追求 0 重复，而是拿到证据：哪几处是真的复制粘贴、
 * 合并后能同时减少行数与分叉风险。使用前先看报告再动手。
 *
 * 用法：node scripts/duplicate-report.mjs [--min-lines 12] [--json]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(process.cwd());
const MIN_LINES = Number(process.argv[process.argv.indexOf("--min-lines") + 1]) || 12;
const JSON_OUT = process.argv.includes("--json");
const EXT = /\.(ts|tsx)$/;
const SKIP = new Set(["node_modules", "dist", "target", "artifacts", "bench", "generated"]);

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    if (SKIP.has(e)) continue;
    const full = join(dir, e);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (EXT.test(e)) out.push(full);
  }
  return out;
}

const files = [...walk(join(ROOT, "src")), ...(statSyncSafe(join(ROOT, "tests")) ? walk(join(ROOT, "tests")) : [])];
function statSyncSafe(p) {
  try {
    return statSync(p);
  } catch {
    return null;
  }
}

/** 归一化：去掉空白差异，让「只改了缩进/变量名以外的复制」也能命中 */
function normalize(line) {
  return line
    .replace(/\/\/.*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

const blocks = new Map();
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n").map(normalize);
  for (let i = 0; i + MIN_LINES <= lines.length; i++) {
    const window = lines.slice(i, i + MIN_LINES);
    // 跳过「几乎全是括号/空行」的窗口
    const meaningful = window.filter((l) => l.length > 3 && !/^[)\]};,]+$/.test(l));
    if (meaningful.length < MIN_LINES * 0.6) continue;
    const key = window.join("\n");
    const list = blocks.get(key) ?? [];
    list.push({ file: relative(ROOT, file).replace(/\\/g, "/"), line: i + 1 });
    blocks.set(key, list);
  }
}

const dupes = [...blocks.values()]
  .filter((v) => new Set(v.map((x) => x.file)).size > 1)
  .sort((a, b) => b.length - a.length);

/** 同一个克隆可能被连续窗口重复报告，按文件组去重 */
const seen = new Set();
const merged = [];
for (const group of dupes) {
  const key = group.map((g) => `${g.file}:${g.line}`).join("|");
  if (seen.has(key)) continue;
  seen.add(key);
  merged.push(group);
}

if (JSON_OUT) {
  console.log(JSON.stringify({ minLines: MIN_LINES, groups: merged.length, merged }, null, 2));
} else {
  console.log(`跨文件重复块（≥${MIN_LINES} 行）：${merged.length} 组\n`);
  for (const group of merged.slice(0, 25)) {
    console.log(`· ${group.length} 处 × ${MIN_LINES} 行`);
    for (const g of group) console.log(`    ${g.file}:${g.line}`);
  }
}
