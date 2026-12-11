#!/usr/bin/env node
/**
 * 上下文审计：哪些「写给 AI 看的文字」真的值得占用上下文。
 *
 * 判定口径（全部可复核，不靠感觉）：
 *   tokens     中文按 1 字 1 token、非中文按 4 字符 1 token 估算（保守偏高）
 *   代码引用   仓库源码/测试里引用该文件名的次数（被引用=可能是活契约）
 *   可执行覆盖 该文件里的规则是否已有对应 lint/test（人工标注，见 COVERED_BY）
 *   结论       keep / shrink / archive / delete
 *
 * 用法：
 *   node scripts/context-audit.mjs           # 表格
 *   node scripts/context-audit.mjs --json    # 机器可读
 *   node scripts/context-audit.mjs --budget  # 只输出总 token（供测试断言）
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(process.cwd());
const AI_DOCS_DIR = join(ROOT, "docs");
const ARCHIVE_DIR = join(AI_DOCS_DIR, "archive");

/** 估算 token：CJK 1 字 ≈ 1 token，其余 4 字符 ≈ 1 token */
function estimateTokens(text) {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    if (/[\u3400-\u9fff\u3040-\u30ff\uff00-\uffef]/.test(ch)) cjk++;
    else other++;
  }
  return cjk + Math.ceil(other / 4);
}

function collect(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith(".md"))
    .map((n) => join(dir, n));
}

/** 源码与测试文本（用于统计「被代码引用」） */
function sourceCorpus() {
  const exts = /\.(ts|tsx|rs|mjs|json|yml|yaml)$/;
  const skip = new Set(["node_modules", "dist", "target", "artifacts", ".git"]);
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir)) {
      if (skip.has(e)) continue;
      const full = join(dir, e);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (exts.test(e)) out.push(readFileSync(full, "utf8"));
    }
  };
  walk(ROOT);
  return out.join("\n");
}

/**
 * 已由代码/测试承接的规则：这些文档内容属于「可删除」，
 * 因为约定已经变成会失败的检查。
 */
const COVERED_BY = {
  "DESIGN_SYSTEM.md": "tokens.css + 设计 Token 测试（tests/contracts.test.ts）",
  "FEATURE_MATRIX.md": "FEATURE_REGISTRY + 注册表不变量测试",
  "PROGRESS.md": "git log + CHANGELOG",
  "IMPLEMENTATION_PLAN.md": "git history（已完成的历史计划）",
  "RESEARCH.md": "一次性调研，结论已体现在实现里",
  "ACCEPTANCE.md": "tests/ + CI",
};

const corpus = sourceCorpus();

function audit() {
  const files = [
    ...collect(AI_DOCS_DIR),
    ...collect(ARCHIVE_DIR),
  ];
  const agents = join(ROOT, "AGENTS.md");
  if (existsSync(agents)) files.push(agents);

  return files.map((file) => {
    const rel = relative(ROOT, file).replace(/\\/g, "/");
    const text = readFileSync(file, "utf8");
    const name = rel.split("/").pop();
    // 引用次数：按文件名在源码里出现次数（排除自身）
    const refs = (corpus.split(name).length - 1) || 0;
    const archived = rel.includes("docs/archive/");
    const covered = COVERED_BY[name] ?? null;
    let verdict;
    if (archived) verdict = "archive";
    else if (covered) verdict = "delete";
    else if (refs === 0) verdict = "shrink";
    else verdict = "keep";
    return {
      file: rel,
      tokens: estimateTokens(text),
      bytes: Buffer.byteLength(text),
      refs,
      coveredBy: covered,
      verdict,
    };
  });
}

const rows = audit().sort((a, b) => b.tokens - a.tokens);

if (process.argv.includes("--budget")) {
  const active = rows.filter((r) => r.verdict !== "delete" && r.verdict !== "archive");
  console.log(active.reduce((s, r) => s + r.tokens, 0));
} else if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ rows, total: rows.reduce((s, r) => s + r.tokens, 0) }, null, 2));
} else {
  const pad = (s, n) => String(s).padEnd(n);
  const padL = (s, n) => String(s).padStart(n);
  console.log(`${pad("文件", 34)}${padL("tokens", 8)}${padL("引用", 6)}  ${pad("结论", 8)}依据`);
  console.log("-".repeat(96));
  for (const r of rows) {
    const reason = r.coveredBy ? `已由 ${r.coveredBy} 承接` : r.refs === 0 ? "无代码引用" : "被代码引用";
    console.log(`${pad(r.file, 34)}${padL(r.tokens, 8)}${padL(r.refs, 6)}  ${pad(r.verdict, 8)}${reason}`);
  }
  const total = rows.reduce((s, r) => s + r.tokens, 0);
  const deletable = rows.filter((r) => r.verdict === "delete").reduce((s, r) => s + r.tokens, 0);
  console.log("-".repeat(96));
  console.log(`合计 ${total} tokens；其中可由代码承接的 ${deletable} tokens（${((deletable / total) * 100).toFixed(1)}%）`);
}
