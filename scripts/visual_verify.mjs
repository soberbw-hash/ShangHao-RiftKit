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
    await page.locator('aside[aria-label="助手主导航"]').getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(220);
  };

  const checkOverflow = async (pageName) => {
    const dims = await page.evaluate(() => {
      const main = document.querySelector("main");
      return main ? { scrollHeight: main.scrollHeight, clientHeight: main.clientHeight } : null;
    });
    if (dims) {
      console.log(`[1220x820] ${pageName}: scrollHeight=${dims.scrollHeight}, clientHeight=${dims.clientHeight}`);
    }
  };

  // 1. 概览（默认干净空战绩，同时验证切换近期战绩小眼睛前后卡片高度 0 跳动）
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await checkOverflow("Overview");
  const getOverviewBoxes = () =>
    page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll("main .sg-glass-panel"));
      return cards.map((c) => {
        const r = c.getBoundingClientRect();
        return { top: Math.round(r.top), height: Math.round(r.height) };
      });
    });
  const boxEmpty = await getOverviewBoxes();
  await page.getByRole("button", { name: "预览战绩样本" }).click();
  await page.waitForTimeout(180);
  const boxPreview = await getOverviewBoxes();
  await page.getByRole("button", { name: "清空预览样本" }).click();
  await page.waitForTimeout(180);
  const boxAfterClose = await getOverviewBoxes();
  console.log("Overview layout stability:", JSON.stringify({ boxEmpty, boxPreview, boxAfterClose }));
  if (boxEmpty.length === 0 || JSON.stringify(boxEmpty) !== JSON.stringify(boxPreview) || JSON.stringify(boxEmpty) !== JSON.stringify(boxAfterClose)) {
    throw new Error(`Overview layout shifted! ${JSON.stringify({ boxEmpty, boxPreview, boxAfterClose })}`);
  }
  await page.screenshot({ path: path.join(outDir, "01-overview-light.png") });

  // 2. 对局 -> 默认诚实空状态，随后点开「洞察配置与查询」与「战局实时面板」预览
  await navClick("对局");
  await checkOverflow("Prophet-Empty");
  await page.screenshot({ path: path.join(outDir, "02-prophet-empty-light.png") });

  await page.getByRole("button", { name: "洞察配置与查询", exact: true }).click();
  await page.waitForTimeout(200);
  await checkOverflow("Prophet-Config");
  await page.screenshot({ path: path.join(outDir, "02b-prophet-config-light.png") });

  await page.getByRole("button", { name: "战局实时面板" }).click();
  await page.getByRole("button", { name: "查看开发预览示例" }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "02c-prophet-preview-light.png") });

  await page.getByRole("button", { name: "BP 与智能协同" }).click();
  await page.waitForTimeout(200);
  await page.getByText("准备阶段辅助").first().hover();
  await page.waitForTimeout(420);
  await page.screenshot({ path: path.join(outDir, "02d-automation-hover.png") });

  // 3. 战绩 -> 加载演示样本对比
  await navClick("战绩");
  await page.getByRole("button", { name: "加载开发演示样本" }).first().click();
  await page.waitForTimeout(220);
  await checkOverflow("Records-Matches");
  await page.screenshot({ path: path.join(outDir, "03-matches-light.png") });

  // 4. 百科（出装宝典 & 乱斗实验室）
  await navClick("百科");
  await page.screenshot({ path: path.join(outDir, "08-guides-light.png") });
  await page.getByRole("button", { name: "乱斗实验室" }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "09-special-modes-light.png") });

  // 5. 工具箱 -> 性能仪表盘，并实测右侧「可逆优化」悬停气泡不超出右边界
  await navClick("工具箱");
  await page.getByRole("button", { name: "性能仪表盘" }).click();
  await page.waitForTimeout(200);
  await page.getByRole("button", { name: "事务演练 (Dry-Run)" }).click();
  await page.waitForTimeout(200);
  await checkOverflow("Toolbox-Perf");
  await page.getByText("可逆优化").locator("..").locator('[tabindex="0"]').hover();
  await page.waitForTimeout(420);
  const tooltipBounds = await page.evaluate(() => {
    const tip = document.querySelector('[role="tooltip"]');
    if (!tip) return null;
    const r = tip.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), innerWidth: window.innerWidth };
  });
  console.log("Right-edge tooltip bounds:", JSON.stringify(tooltipBounds));
  if (!tooltipBounds || tooltipBounds.right > tooltipBounds.innerWidth) {
    throw new Error(`Tooltip clipped right edge! ${JSON.stringify(tooltipBounds)}`);
  }
  await page.screenshot({ path: path.join(outDir, "06-performance-dryrun.png") });

  // 5b. 上号联动（独立聚合菜单）
  await navClick("上号联动");
  await checkOverflow("HostLink-Empty");
  await page.screenshot({ path: path.join(outDir, "10-host-link-empty.png") });
  await page.getByRole("button", { name: "查看演示效果" }).click();
  await page.waitForTimeout(200);
  await checkOverflow("HostLink-Connected");
  await page.screenshot({ path: path.join(outDir, "10b-host-link-connected.png") });

  // 6. 设置 -> 功能开关矩阵（悬停气泡）& 夜航深色模式
  await navClick("设置");
  await page.getByRole("button", { name: "功能开关矩阵" }).click();
  await page.waitForTimeout(200);
  await page.getByText("召唤师信号").first().hover();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, "04-feature-manager-hover.png") });

  await page.getByRole("button", { name: "关于与更新" }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "11-about-brand-light.png") });

  await page.getByRole("button", { name: "外观个性化" }).click();
  await page.waitForTimeout(200);
  await page.getByRole("button", { name: "夜航深色" }).click();
  await page.waitForTimeout(220);
  await checkOverflow("Settings-Personalization-Dark");
  await page.screenshot({ path: path.join(outDir, "05-personalization-dark.png") });

  await browser.close();

  if (errors.length > 0) {
    console.error("Browser errors detected:", errors);
    process.exitCode = 1;
  } else {
    console.log("Visual verification passed with 0 console/page errors!");
  }
} finally {
  if (typeof errors !== "undefined" && errors.length > 0) {
    console.error("Captured browser errors:", errors);
  }
  server.kill();
}
