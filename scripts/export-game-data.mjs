#!/usr/bin/env node
/**
 * 导出可运行时可替换的游戏数据包。
 *
 * 用法：
 *   node scripts/export-game-data.mjs                 # 输出到 release/game-data
 *   node scripts/export-game-data.mjs --out D:\pkg     # 指定目录
 *   node scripts/export-game-data.mjs --patch 16.24    # 标注适用的游戏版本
 *
 * 产物结构：
 *   game-data/manifest.json + champions.json / items.json / runes.json / augments.json / skins.json
 *
 * 把整个目录放到 `%LOCALAPPDATA%\ShangHao-LoL\game-data\` 并重启应用即可生效，
 * 不需要重新打包 exe。Rust 侧会校验每个文件的 SHA-256 与条目数。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const args = process.argv.slice(2);
const readArg = (name, fallback) => {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const outDir = path.resolve(root, readArg("out", "release/game-data"));
const patch = readArg("patch", "unknown");
const pkgVersion = readArg("version", "1");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

/** 用 Vite 的库模式把数据模块打成 node 可执行模块（项目已装 vite，无需额外依赖） */
async function loadDatasets() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "riftkit-data-"));
  const entry = path.join(tmpDir, "entry.ts");
  const outfile = path.join(tmpDir, "bundle.mjs");

  fs.writeFileSync(
    entry,
    `import { CHAMPIONS_DB, ITEMS_DB, RUNES_DB, AUGMENTS_DB } from "@/data/knowledgeBase";
import { CHAMPION_SKINS } from "@/data/skinsDb";
export const datasets = {
  champions: CHAMPIONS_DB,
  items: ITEMS_DB,
  runes: RUNES_DB,
  augments: AUGMENTS_DB,
  skins: CHAMPION_SKINS,
};
`,
    "utf8",
  );

  await build({
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@": path.join(root, "src") } },
    build: {
      lib: { entry, formats: ["es"], fileName: () => "bundle.mjs" },
      outDir: tmpDir,
      emptyOutDir: false,
      minify: false,
      write: true,
      target: "node20",
    },
  });

  const mod = await import(pathToFileURL(outfile).href);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return mod.datasets;
}

const datasets = await loadDatasets();
fs.mkdirSync(outDir, { recursive: true });

const files = {};
for (const [name, value] of Object.entries(datasets)) {
  const json = `${JSON.stringify(value)}\n`;
  const buf = Buffer.from(json, "utf8");
  fs.writeFileSync(path.join(outDir, `${name}.json`), buf);
  const count = Array.isArray(value) ? value.length : Object.keys(value).length;
  files[name] = { sha256: sha256(buf), count };
  console.log(`  ${name.padEnd(10)} ${String(count).padStart(6)} 条  ${(buf.length / 1024 / 1024).toFixed(2)} MB`);
}

const manifest = {
  schemaVersion: 1,
  version: pkgVersion,
  patch,
  source: "RiftKit bundled datasets (Data Dragon + curated)",
  generatedAt: new Date().toISOString(),
  files,
};
fs.writeFileSync(path.join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`\n数据包已生成：${outDir}`);
console.log("安装到：%LOCALAPPDATA%\\ShangHao-LoL\\game-data\\ 后重启应用生效。");
