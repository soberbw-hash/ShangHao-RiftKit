#!/usr/bin/env node
/**
 * 版本单一真源。
 *
 * 唯一来源是 package.json 的 version，其余位置一律由它生成：
 * - src-tauri/Cargo.toml（决定 exe 文件版本与运行时的 appVersion）
 * - src-tauri/tauri.conf.json（安装包元数据）
 * - integration/manifest/toolbox-manifest.json（宿主发现与协议协商）
 *
 * 用法：
 *   node scripts/version.mjs check   # 不一致则退出码 1（构建 / CI 前置检查）
 *   node scripts/version.mjs sync    # 把唯一版本写进其它文件
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const write = (p, s) => fs.writeFileSync(path.join(root, p), s, "utf8");

const pkg = JSON.parse(read("package.json"));
const VERSION = pkg.version;

/** 每个目标：读当前值、写新值 */
const targets = [
  {
    file: "src-tauri/Cargo.toml",
    read: (text) => text.match(/^version = "([^"]+)"/m)?.[1] ?? null,
    write: (text, v) => text.replace(/^version = "[^"]+"/m, `version = "${v}"`),
  },
  {
    file: "src-tauri/tauri.conf.json",
    read: (text) => JSON.parse(text).version ?? null,
    write: (text, v) => {
      const json = JSON.parse(text);
      json.version = v;
      return `${JSON.stringify(json, null, 2)}\n`;
    },
  },
  {
    file: "integration/manifest/toolbox-manifest.json",
    read: (text) => JSON.parse(text).appVersion ?? null,
    write: (text, v) => {
      const json = JSON.parse(text);
      json.appVersion = v;
      return `${JSON.stringify(json, null, 2)}\n`;
    },
  },
];

const mode = process.argv[2] ?? "check";

if (mode === "sync") {
  let changed = 0;
  for (const target of targets) {
    const text = read(target.file);
    if (target.read(text) === VERSION) continue;
    write(target.file, target.write(text, VERSION));
    console.log(`已同步 ${target.file} → ${VERSION}`);
    changed += 1;
  }
  console.log(changed === 0 ? `全部文件已是 ${VERSION}` : `共更新 ${changed} 个文件`);
  process.exit(0);
}

// check：任何不一致都视为阻塞发布
const mismatches = [];
for (const target of targets) {
  const actual = target.read(read(target.file));
  if (actual !== VERSION) {
    mismatches.push(`${target.file}: ${actual ?? "缺失"} ≠ ${VERSION}`);
  }
}

const changelog = read("CHANGELOG.md");
if (!changelog.includes(`## [${VERSION}]`)) {
  mismatches.push(`CHANGELOG.md: 缺少 "## [${VERSION}]" 段落`);
}

if (mismatches.length > 0) {
  console.error(`版本不一致（以 package.json ${VERSION} 为准）：`);
  for (const m of mismatches) console.error(`  - ${m}`);
  console.error("运行 `node scripts/version.mjs sync` 修正后再发布。");
  process.exit(1);
}
console.log(`版本一致：${VERSION}`);
