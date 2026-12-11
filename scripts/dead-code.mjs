#!/usr/bin/env node
/**
 * 死代码扫描：用 TypeScript 编译器 API 找「导出了但没人引用」的符号。
 *
 * 为什么不用 knip / ts-prune：它们会顺带把动态导入、字符串引用误判成死代码，
 * 而这个仓库里 `@/pages/*` 全是动态 import。这里只做一件事：
 * 对每个 exported 名字，在「其它文件」的源码文本里做精确单词匹配。
 * 命中规则保守——宁可漏报，也不给你删掉仍在用的代码。
 *
 * 用法：
 *   node scripts/dead-code.mjs            # 输出报告
 *   node scripts/dead-code.mjs --json     # 机器可读（供测试断言用）
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(process.cwd());
const SRC = join(ROOT, "src");
const SKIP_DIRS = new Set(["node_modules", "dist", "target", "artifacts", "bench"]);
const EXT = /\.(ts|tsx)$/;

/** 收集源码文件 */
function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (EXT.test(entry)) out.push(full);
  }
  return out;
}

const files = [...walk(SRC), join(ROOT, "tests")].flatMap((p) => {
  try {
    return statSync(p).isDirectory() ? walk(p) : [p];
  } catch {
    return [];
  }
});

/** 每个文件的源码与「去掉自身」后的全局文本 */
const sources = new Map();
for (const f of files) sources.set(f, readFileSync(f, "utf8"));

const exported = [];
for (const [file, text] of sources) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  for (const stmt of sf.statements) {
    const mods = ts.canHaveModifiers(stmt) ? ts.getModifiers(stmt) ?? [] : [];
    const isExported = mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!isExported) continue;

    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      exported.push({ file, name: stmt.name.text, kind: "function", line: sf.getLineAndCharacterOfPosition(stmt.getStart()).line + 1 });
    } else if (ts.isClassDeclaration(stmt) && stmt.name) {
      exported.push({ file, name: stmt.name.text, kind: "class", line: sf.getLineAndCharacterOfPosition(stmt.getStart()).line + 1 });
    } else if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) || ts.isEnumDeclaration(stmt)) {
      exported.push({ file, name: stmt.name.text, kind: "type", line: sf.getLineAndCharacterOfPosition(stmt.getStart()).line + 1 });
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          exported.push({ file, name: decl.name.text, kind: "const", line: sf.getLineAndCharacterOfPosition(decl.getStart()).line + 1 });
        }
      }
    }
  }
}

/** 精确单词匹配：其它文件里出现过这个标识符就算「被引用」 */
const wordCache = new Map();
function referencedElsewhere(name, selfFile) {
  if (!wordCache.has(name)) {
    const re = new RegExp(`(^|[^A-Za-z0-9_$])${name.replace(/[$]/g, "\\$")}([^A-Za-z0-9_$]|$)`);
    wordCache.set(name, re);
  }
  const re = wordCache.get(name);
  for (const [file, text] of sources) {
    if (file === selfFile) continue;
    if (re.test(text)) return true;
  }
  return false;
}

const dead = exported.filter((e) => !referencedElsewhere(e.name, e.file));

/** 统计被删掉后能省下的行数（粗略：符号声明所在行起 3 行内） */
const report = dead.map((d) => ({ ...d, file: relative(ROOT, d.file).replace(/\\/g, "/") }));
report.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ exportedCount: exported.length, deadCount: report.length, dead: report }, null, 2));
} else {
  console.log(`导出符号 ${exported.length} 个，其中 ${report.length} 个未被任何其它文件引用：\n`);
  let last = "";
  for (const d of report) {
    if (d.file !== last) {
      console.log(`\n${d.file}`);
      last = d.file;
    }
    console.log(`  L${String(d.line).padEnd(5)} ${d.kind.padEnd(8)} ${d.name}`);
  }
}
