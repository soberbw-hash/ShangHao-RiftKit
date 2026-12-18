#!/usr/bin/env node
/**
 * 数据版本体检：对比本地数据快照与各来源网站/接口当前版本，发现版本落后立即报错。
 * 用法：node scripts/check_data_versions.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { resolveSyncVersions } from "./sync-config.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA = path.join(ROOT, "src", "data");

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), "utf8"));
const parsePatch = (raw) => {
  const m = /(\d{1,3})\.(\d{1,3})/.exec(String(raw ?? ""));
  return m ? `${Number(m[1])}.${Number(m[2])}` : null;
};
const compare = (a, b) => {
  if (!a || !b) return "unknown";
  const [am, an] = a.split(".").map(Number);
  const [bm, bn] = b.split(".").map(Number);
  if (am !== bm) return am > bm ? "ahead" : "behind";
  if (an !== bn) return an > bn ? "ahead" : "behind";
  return "match";
};

async function fetchText(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ShangHaoRiftKit data-sync" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function main() {
  const aram = readJson("aramKit.json");
  const mayhem = readJson("generatedMayhem.json");
  const haidouSrc = fs.readFileSync(path.join(DATA, "generatedHaidou.ts"), "utf8");
  const haidouFetched = /fetchedAt:\s*"([^"]+)"/.exec(haidouSrc)?.[1]?.slice(0, 10) ?? "未知";
  const championsSrc = fs.readFileSync(path.join(DATA, "generatedChampions.ts"), "utf8");
  const ddragonLocal = /Data Dragon[^\d]*(\d+\.\d+\.\d+)/.exec(championsSrc.slice(0, 400))?.[1] ?? null;
  const localPatch = parsePatch(ddragonLocal ?? mayhem.patch);

  const live = await resolveSyncVersions();
  const liveAram = await fetchText("https://aramkit.cn/").then((t) => /v?(\d{2}\.\d{2})/.exec(t)?.[1] ?? null).catch(() => null);
  const liveAlunhex = await fetchText("https://alunhex.com/heroes/").then((t) => /v?(\d{2}\.\d{2})/.exec(t)?.[1] ?? null).catch(() => null);

  const rows = [
    { name: "Data Dragon（英雄/装备/符文）", local: ddragonLocal ?? localPatch, live: live.ddragon, note: "ddragon versions.json" },
    { name: "OP.GG（排位统计）", local: localPatch, live: live.opggPatch ?? live.patch, note: "api meta.version" },
    { name: "ARAMKit（海斗统计）", local: aram.patch, live: liveAram ?? "未知", note: `本地快照 ${aram.date}` },
    { name: "阿伦海斗（社区统计）", local: mayhem.patch, live: liveAlunhex ?? "未知", note: `本地快照 ${mayhem.date}` },
    { name: "虎牙海斗助手", local: mayhem.patch, live: "未知（静态 CDN）", note: `抓取于 ${haidouFetched}` },
  ];

  let behind = 0;
  console.log("\n数据版本体检（本地 vs 来源当前）");
  for (const r of rows) {
    const lp = parsePatch(r.local);
    const rp = parsePatch(r.live);
    const rel = compare(lp, rp);
    if (rel === "behind") behind++;
    const mark = rel === "match" ? "✓ 一致" : rel === "behind" ? "✗ 落后" : rel === "ahead" ? "↑ 本地更新" : "? 未知";
    console.log(`  ${mark.padEnd(8)} ${r.name}：本地 ${r.local} / 来源 ${r.live}（${r.note}）`);
  }
  if (live.errors.length) console.log("  查询异常：" + live.errors.join("；"));
  if (behind > 0) {
    console.error(`\n发现 ${behind} 个来源落后，请先跑对应同步脚本。`);
    process.exitCode = 1;
  } else {
    console.log("\n版本一致或来源未标注，无落后项。");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
