import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const playwrightPath =
  "C:\\Users\\sober\\.cache\\codex-runtimes\\codex-primary-runtime\\dependencies\\node\\node_modules\\playwright";
const { chromium } = require(playwrightPath);

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "artifacts", "verification");
fs.mkdirSync(outDir, { recursive: true });

const nodeExe = process.execPath;
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");

const server = spawn(nodeExe, [viteBin, "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], {
  cwd: root,
  stdio: "ignore",
});

async function waitForServer(url, retries = 30) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Vite preview server failed to start");
}

try {
  const url = "http://127.0.0.1:4173/";
  await waitForServer(url);

  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  });
  const context = await browser.newContext({ viewport: { width: 1220, height: 820 } });
  const page = await context.newPage();

  const errors = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });

  const navClick = async (label) => {
    const start = page.getByRole("button", { name: "开始使用", exact: true });
    if (await start.isVisible()) await start.click();
    await page.locator('aside[aria-label="助手主导航"]').getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(220);
  };

  // 1. 默认落地页：战局洞察（首次上手引导 + 未连接时干净空状态）
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(320);
  await page.screenshot({ path: path.join(outDir, "v2-01-prophet-dark.png") });

  await page.getByRole("button", { name: "开始使用", exact: true }).click();
  // 2. 选禁自动化（独立主入口：自动接受 / 预置 / 战力档位 / 大乱斗秒抢）
  await navClick("自动化");
  await page.screenshot({ path: path.join(outDir, "v2-02-autorules-dark.png") });

  // 不隐藏主区滚动条来掩盖挤出边界的控件，同时检查模板区。
  for (const [width, height] of [[980, 680], [1080, 720], [1366, 768], [1220, 820]]) {
    await page.setViewportSize({ width, height });
    const overflow = await page.locator("main").evaluate((main) =>
      [main, ...main.querySelectorAll(".quick-templates *")].some((el) =>
        el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY) &&
        el.scrollHeight > el.clientHeight + 1));
    if (overflow) throw new Error("默认自动化选项超出面板 " + width);
  }

  // 3. 战绩与车队（个人战绩 / 避坑名单）
  await navClick("战绩");
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-04-records-dark.png") });

  // 4. 出装与英雄（峡谷 T 级 / 279 装备 / 62 符文 + 海克斯大乱斗强化 / 斗魂）
  await navClick("攻略");
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-05-guides-dark.png") });
  await page.getByRole("button", { name: "装备", exact: true }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-05i-items-dark.png") });
  await page.getByRole("button", { name: "符文", exact: true }).click();
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-05r-runes-dark.png") });
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("搜索英雄、装备、符文、海克斯或页面…").fill("珠光护手");
  await page.getByRole("button", { name: /珠光护手.*海克斯大乱斗/ }).first().click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-05b-aram-dark.png") });
  await page.locator("[data-augment-card]").first().hover();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-05c-augment-hover.png") });

  // 5. 设置：上号联动 / 数据 / 外观
  await navClick("设置");
  await page.getByRole("button", { name: "上号联动", exact: true }).click();
  await page.waitForTimeout(240);
  await page.screenshot({ path: path.join(outDir, "v2-06-hostlink-dark.png") });

  await page.getByRole("button", { name: "数据", exact: true }).click();
  await page.waitForTimeout(240);
  await page.screenshot({ path: path.join(outDir, "v2-06d-tools-dark.png") });

  await page.getByRole("button", { name: "通用", exact: true }).click();
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "浅色", exact: true }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, "v2-07-settings-light.png") });

  await page.getByRole("button", { name: "关于", exact: true }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-07b-about-light.png") });

  await navClick("对局");
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "v2-08-prophet-light.png") });

  // 6b. 最小窗口尺寸（980 × 680，与 tauri.conf minWidth/minHeight 一致）适配检查
  await page.setViewportSize({ width: 980, height: 680 });
  const overflowPages = [];
  const minShots = {
    对局: "prophet",
    战绩: "records",
    攻略: "library",
    自动化: "authorules",
    设置: "settings",
  };
  for (const [label, slug] of Object.entries(minShots)) {
    await navClick(label);
    await page.waitForTimeout(240);
    const overflow = await page.evaluate(() => {
      const main = document.querySelector("main");
      if (!main) return 0;
      return main.scrollWidth - main.clientWidth;
    });
    if (overflow > 1) overflowPages.push(`${label} + ${overflow}px`);
    await page.screenshot({ path: path.join(outDir, `v2-10-min-${slug}.png`) });
  }
  await navClick("对局");
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "v2-10-prophet-min.png") });
  if (overflowPages.length > 0) {
    throw new Error(`窄屏横向溢出: ${overflowPages.join(", ")}`);
  }

  // 7. 独立游戏悬浮窗验证 (?mode=overlay, 370x620)
  await page.setViewportSize({ width: 370, height: 620 });
  await page.goto(`${url}?mode=overlay`, { waitUntil: "networkidle" });
  await page.waitForTimeout(240);
  const panel = page.locator(".rift-panel");
  const fitPanel = async () => {
    const { height, overflow } = await panel.evaluate((el) => ({ height: el.offsetHeight, overflow: el.scrollWidth - el.clientWidth }));
    if (overflow > 1) throw new Error("悬浮窗内容横向溢出");
    await page.setViewportSize({width: 370, height: Math.min(height, 720)});
  };
  await fitPanel();
  await page.screenshot({ path: path.join(outDir, "v2-09-overlay-team.png") });
  await page.getByRole("button", { name: "海克斯", exact: true }).click();
  await page.waitForTimeout(240);
  await fitPanel();
  await page.screenshot({ path: path.join(outDir, "v2-09b-overlay-augments.png") });

  // 模拟系统尚未调整窗口大小的一帧，检查旧高度下不会生成滚动条。
  await page.setViewportSize({ width: 370, height: 210 });
  for (const name of ["攻略", "海克斯", "选人", "队伍"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const stable = await page.locator(".rift-scroll").evaluate((el) => {
      const style = getComputedStyle(el);
      return style.overflowY === "clip" || style.scrollbarWidth === "none";
    });
    if (!stable) throw new Error(name + " 切换时可能出现滚动条");
    await fitPanel();
    if (await panel.evaluate((el) => el.offsetHeight > innerHeight + 1)) throw new Error(name + " 未完整显示");
  }

  // 8. 宽屏适配：1440 / 1920 / 2560，逐页检查横向溢出
  const wideShots = [
    { w: 1440, h: 900 },
    { w: 1920, h: 1080 },
    { w: 2560, h: 1440 },
  ];
  const wideOverflow = [];
  for (const vp of wideShots) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(320);
    for (const label of ["对局", "战绩", "攻略", "自动化", "设置"]) {
      await navClick(label);
      await page.waitForTimeout(200);
      const overflow = await page.evaluate(() => {
        const main = document.querySelector("main");
        return main ? main.scrollWidth - main.clientWidth : 0;
      });
      if (overflow > 1) wideOverflow.push(`${vp.w}px/${label} + ${overflow}px`);
    }
    await navClick("对局");
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, `v3-wide-${vp.w}.png`) });
  }
  if (wideOverflow.length > 0) {
    throw new Error(`宽屏横向溢出: ${wideOverflow.join(", ")}`);
  }

  // 9. 高 DPI（200%）：980 逻辑像素 @ deviceScaleFactor=2
  await page.setViewportSize({ width: 980, height: 680 });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v3-hidpi-prophet.png") });



  // 检查页面中所有可见 <img> 是否加载成功 (complete && naturalWidth > 0)
  const brokenImages = await page.evaluate(() => {
    return Array.from(document.querySelectorAll("img"))
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute("src"));
  });
  if (brokenImages.length > 0) {
    throw new Error(`Broken images detected: ${JSON.stringify(brokenImages)}`);
  }

  await browser.close();

  if (errors.length > 0) {
    console.error("Browser errors detected:", errors);
    process.exitCode = 1;
  } else {
    console.log("Phase 5 visual verification passed: 0 broken images, 0 console/page errors!");
  }
} finally {
  server.kill();
}
