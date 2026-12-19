/**
 * 生成 README 用的功能截图（输出到 docs/readme/*.jpg）。
 *
 * 使用 `?demoLobby=1` 注入演示数据（仅开发环境），截取主界面各页面、弹窗、
 * 悬浮窗、局内浮窗与界面预览中心里的原生 HUD 标注；不连接客户端、不修改游戏。
 *
 * 用法：node scripts/capture_readme.mjs
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const playwrightPath =
  "C:\\Users\\sober\\.cache\\codex-runtimes\\codex-primary-runtime\\dependencies\\node\\node_modules\\playwright";
const { chromium } = require(playwrightPath);

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "docs", "readme");
fs.mkdirSync(outDir, { recursive: true });
const nodeExe = process.execPath;
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");
const port = 1421;
const base = `http://127.0.0.1:${port}`;

let server = null;
async function serverUp() {
  try {
    const res = await fetch(`${base}/`);
    return res.ok;
  } catch {
    return false;
  }
}
if (!(await serverUp())) {
  server = spawn(nodeExe, [viteBin, "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    stdio: "ignore",
  });
  for (let i = 0; i < 80; i++) {
    if (await serverUp()) break;
    await new Promise((r) => setTimeout(r, 250));
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
});
const errors = [];

async function newPage(width, height) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: "zh-CN",
  });
  const page = await ctx.newPage();
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  return page;
}

async function waitApp(page) {
  await page.waitForFunction(() => !document.getElementById("boot-splash"), null, { timeout: 30000 });
  await page.waitForTimeout(700);
}

async function shot(page, name) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, `${name}.jpg`), type: "jpeg", quality: 88 });
  console.log("captured", name);
}

try {
  // ---------- 主界面（带演示数据） ----------
  const page = await newPage(1280, 820);
  await page.goto(`${base}/?demoLobby=1`, { waitUntil: "commit" });
  await waitApp(page);
  const start = page.getByRole("button", { name: "开始使用", exact: true });
  if (await start.isVisible().catch(() => false)) {
    await start.click();
    await page.waitForTimeout(350);
  }
  await shot(page, "01-prophet");

  // 点击玩家打开详情抽屉
  await page.getByText("早睡不熬夜#0412").first().click();
  await page.waitForTimeout(600);
  await shot(page, "02-player-detail");
  const mark = page.getByRole("button", { name: "收藏标记" }).first();
  if (await mark.isVisible().catch(() => false)) {
    await mark.click();
    await page.waitForTimeout(300);
    await shot(page, "03-player-mark");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
  }
  // 关闭抽屉
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  const nav = page.locator('aside[aria-label="助手主导航"]');
  const goNav = async (label) => {
    await nav.getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(450);
  };

  // ---------- 战绩 ----------
  await goNav("战绩");
  await shot(page, "04-match-history");
  await page.getByRole("button", { name: "个人分析", exact: true }).click();
  await page.waitForTimeout(500);
  await shot(page, "05-growth-analysis");
  await page.getByRole("button", { name: "玩家查询", exact: true }).click();
  await page.waitForTimeout(350);
  await page.getByLabel("玩家名称").fill("不进女色");
  await page.getByLabel("编号").fill("86813");
  await page.getByRole("button", { name: "查询", exact: true }).click();
  await page.waitForTimeout(600);
  await shot(page, "06-player-lookup");
  await page.getByRole("button", { name: "开黑档案", exact: true }).click();
  await page.waitForTimeout(700);
  await shot(page, "07-squad-archive");

  // ---------- 攻略 ----------
  await goNav("攻略");
  await waitApp(page).catch(() => {});
  await page.waitForTimeout(500);
  await shot(page, "08-champion-guide");
  // 切到海斗流派，展示流派评级 / 核心海克斯 / 核心出装
  const styleBtns = page.locator(".guide-build button[aria-expanded]");
  if ((await styleBtns.count()) > 1) {
    await styleBtns.nth(1).click();
    await page.waitForTimeout(400);
    await shot(page, "09-build-style");
    await styleBtns.nth(0).click();
  }
  await page.getByRole("button", { name: "装备", exact: true }).click();
  await page.waitForTimeout(450);
  await shot(page, "10-items-codex");
  await page.getByRole("button", { name: "符文", exact: true }).click();
  await page.waitForTimeout(450);
  await shot(page, "11-runes-codex");
  await page.getByRole("button", { name: "英雄", exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "海斗图鉴", exact: true }).click();
  await page.waitForTimeout(600);
  await shot(page, "12-sealab");
  await page.getByRole("button", { name: "关闭海斗图鉴" }).click();
  await page.waitForTimeout(250);
  await page.getByRole("button", { name: "大法师计算器", exact: true }).click();
  await page.waitForTimeout(500);
  await shot(page, "13-archmage");
  await page.getByRole("button", { name: "关闭计算器" }).click();
  await page.waitForTimeout(250);

  // ---------- 自动化 ----------
  await goNav("自动化");
  await page.waitForTimeout(500);
  await shot(page, "14-automation");
  const previewBtn = page.getByRole("button", { name: /格式设置与预览/ });
  if (await previewBtn.isVisible().catch(() => false)) {
    await previewBtn.click();
    await page.waitForTimeout(500);
    await shot(page, "15-report-preview");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
  }

  // ---------- 设置 ----------
  await goNav("设置");
  await page.waitForTimeout(450);
  await shot(page, "16-settings-general");
  await page.getByRole("button", { name: "上号联动", exact: true }).click();
  await page.waitForTimeout(400);
  await shot(page, "17-settings-host");
  await page.getByRole("button", { name: "数据", exact: true }).click();
  await page.waitForTimeout(400);
  await shot(page, "18-settings-data");
  await page.getByRole("button", { name: "关于", exact: true }).click();
  await page.waitForTimeout(400);
  await shot(page, "19-settings-about");

  // ---------- 全局搜索 + 海克斯图鉴 ----------
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(350);
  await page.getByPlaceholder("搜索英雄、装备、符文、海克斯或页面…").fill("珠光护手");
  await page.waitForTimeout(400);
  await shot(page, "20-global-search");
  const augHit = page.getByRole("button", { name: /珠光护手.*海克斯大乱斗/ }).first();
  if (await augHit.isVisible().catch(() => false)) {
    await augHit.click();
    await page.waitForTimeout(700);
    await page.locator("[data-augment-card]").first().hover().catch(() => {});
    await page.waitForTimeout(350);
    await shot(page, "21-augment-codex");
  }
  await page.context().close();

  // ---------- 悬浮窗（战局洞察 · 队伍 / 攻略） ----------
  const overlay = await newPage(414, 820);
  await overlay.goto(`${base}/?mode=overlay&demoLobby=1`, { waitUntil: "commit" });
  await waitApp(overlay);
  const fitOverlay = async () => {
    const h = await overlay.locator(".rift-panel").evaluate((el) => el.offsetHeight);
    await overlay.setViewportSize({ width: 414, height: Math.min(Math.max(h, 120), 1400) });
    await overlay.waitForTimeout(250);
  };
  await overlay.getByRole("button", { name: "队伍", exact: true }).click();
  await overlay.waitForTimeout(450);
  await fitOverlay();
  await overlay.locator(".rift-panel").screenshot({
    path: path.join(outDir, "22-overlay-team.jpg"),
    type: "jpeg",
    quality: 90,
  });
  console.log("captured 22-overlay-team");
  await overlay.getByRole("button", { name: "攻略", exact: true }).click();
  await overlay.waitForTimeout(600);
  await fitOverlay();
  await overlay.locator(".rift-panel").screenshot({
    path: path.join(outDir, "23-overlay-build.jpg"),
    type: "jpeg",
    quality: 90,
  });
  console.log("captured 23-overlay-build");
  await overlay.context().close();

  // ---------- 悬浮窗通知 / 右下角提醒 ----------
  const ot = await newPage(414, 200);
  await ot.goto(`${base}/?mode=overlay-toast&demo=1`, { waitUntil: "commit" });
  await waitApp(ot);
  const oth = await ot.locator(".w-screen").evaluate((el) => el.offsetHeight);
  await ot.setViewportSize({ width: 414, height: Math.max(60, oth) });
  await ot.waitForTimeout(300);
  await ot.screenshot({ path: path.join(outDir, "24-overlay-toast.jpg"), type: "jpeg", quality: 92 });
  console.log("captured 24-overlay-toast");
  await ot.context().close();

  const notice = await newPage(324, 82);
  await notice.goto(`${base}/?mode=toast&demo=1`, { waitUntil: "commit" });
  await waitApp(notice);
  await notice.screenshot({ path: path.join(outDir, "25-toast-notice.jpg"), type: "jpeg", quality: 92 });
  console.log("captured 25-toast-notice");
  await notice.context().close();

  // ---------- 出装跟随浮窗 ----------
  const build = await newPage(345, 203);
  await build.goto(`${base}/?mode=build-overlay&demo=1`, { waitUntil: "commit" });
  await waitApp(build);
  await build.waitForTimeout(500);
  await build.screenshot({ path: path.join(outDir, "26-build-follow.jpg"), type: "jpeg", quality: 92 });
  console.log("captured 26-build-follow");
  await build.context().close();

  // ---------- 战况分析（Tab + Space） ----------
  const tactics = await newPage(1042, 227);
  await tactics.goto(`${base}/?mode=tactics-overlay&demo=1`, { waitUntil: "commit" });
  await waitApp(tactics);
  await tactics.waitForTimeout(700);
  await tactics.screenshot({ path: path.join(outDir, "27-tactics-overlay.jpg"), type: "jpeg", quality: 90 });
  console.log("captured 27-tactics-overlay");
  await tactics.context().close();

  // ---------- 界面预览中心（原生 HUD 标注） ----------
  const preview = await newPage(1280, 820);
  await preview.goto(`${base}/?mode=panel-preview`, { waitUntil: "commit" });
  await waitApp(preview);
  const previewItems = [
    ["大厅战绩卡", "28-hud-lobby-card"],
    ["队友卡片", "29-hud-team-cards"],
    ["海克斯三选一", "30-hud-augments"],
    ["皮肤区英雄说明", "31-hud-skin-info"],
    ["备战席胜率", "32-hud-bench"],
    ["本局战力", "33-hud-tab-notes"],
  ];
  for (const [label, name] of previewItems) {
    await preview.getByRole("button", { name: new RegExp(label) }).first().click();
    await preview.waitForTimeout(300);
    // 用「第二页 · 局部」原尺寸展示文案与字形，README 里放大也清晰
    await preview.getByRole("button", { name: "第二页 · 局部" }).click();
    await preview.waitForTimeout(350);
    await preview.screenshot({ path: path.join(outDir, `${name}.jpg`), type: "jpeg", quality: 90 });
    console.log("captured", name);
  }
  await preview.context().close();
} finally {
  await browser.close();
  if (server) server.kill();
}

if (errors.length) {
  console.error("capture finished with page errors:", errors.slice(0, 6).join("\n"));
  process.exitCode = 1;
} else {
  console.log("README screenshots done.");
}
