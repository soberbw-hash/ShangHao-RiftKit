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

  // 1. 默认落地页：战局洞察（首次上手引导 + 未连接时干净空状态）
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(320);
  await page.screenshot({ path: path.join(outDir, "v2-01-prophet-dark.png") });

  // 2. 选禁自动化（独立主入口：自动接受 / 预置 / 战力档位 / 大乱斗秒抢）
  await navClick("选禁自动化");
  await page.screenshot({ path: path.join(outDir, "v2-02-autorules-dark.png") });

  // 3. 战绩与车队（个人战绩 / 避坑名单）
  await navClick("战绩");
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-04-records-dark.png") });

  // 4. 出装与英雄（峡谷 T 级 / 279 装备 / 62 符文 + 海克斯大乱斗强化 / 斗魂）
  await navClick("资料");
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-05-guides-dark.png") });
  await page.getByRole("button", { name: /装备百科/ }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-05i-items-dark.png") });
  await page.getByRole("button", { name: /符文库/ }).click();
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-05r-runes-dark.png") });
  await page.getByRole("button", { name: "海克斯大乱斗", exact: true }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-05b-aram-dark.png") });
  await page.getByRole("button", { name: "斗魂竞技场", exact: true }).click();
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, "v2-05c-augments-dark.png") });
  await page.locator("[data-augment-card]").first().hover();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-05c-augment-hover.png") });

  // 5. 工具箱（上号联动 5 人位 & 皮肤生涯背景）
  await navClick("客户端");
  await page.waitForTimeout(240);
  await page.screenshot({ path: path.join(outDir, "v2-06-hostlink-dark.png") });
  await page.waitForLoadState("networkidle").catch(() => {});
  // 皮肤缩略图走 ddragon CDN 懒加载，多等一会避免截到未加载的占位
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(outDir, "v2-06b-skins-dark.png") });
  await navClick("战绩");
  await page.getByRole("button", { name: "单局复盘" }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-06c-aicoach-dark.png") });
  await navClick("客户端");
  await page.getByRole("button", { name: "路径与保险箱" }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-06d-tools-dark.png") });

  // 6. 设置（切回上号浅色模式并检查浅色截图）
  await navClick("设置");
  // 标题栏也有一个「功能总览」按钮，这里限定在内容区，避免两个同名元素命中
  await page.getByRole("main").getByRole("button", { name: "功能总览", exact: true }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-06e-featuremap-dark.png") });
  await page.getByRole("button", { name: "外观个性化" }).click();
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "上号浅色" }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, "v2-07-settings-light.png") });

  await page.getByRole("button", { name: "关于与更新" }).click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(outDir, "v2-07b-about-light.png") });

  await navClick("战局洞察");
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "v2-08-prophet-light.png") });

  // 6b. 最小窗口尺寸（980 × 680，与 tauri.conf minWidth/minHeight 一致）适配检查
  await page.setViewportSize({ width: 980, height: 680 });
  const overflowPages = [];
  const minShots = {
    战局洞察: "prophet",
    选禁自动化: "autorules",
    战绩: "records",
    资料: "library",
    客户端: "client",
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
  await navClick("战局洞察");
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "v2-10-prophet-min.png") });
  if (overflowPages.length > 0) {
    throw new Error(`窄屏横向溢出: ${overflowPages.join(", ")}`);
  }

  // 7. 独立游戏悬浮窗验证 (?mode=overlay, 370x620)
  await page.setViewportSize({ width: 370, height: 620 });
  await page.goto(`${url}?mode=overlay`, { waitUntil: "networkidle" });
  await page.waitForTimeout(240);
  await page.screenshot({ path: path.join(outDir, "v2-09-overlay-team.png") });
  await page.getByRole("button", { name: "海克斯推荐" }).click();
  await page.waitForTimeout(240);
  await page.screenshot({ path: path.join(outDir, "v2-09b-overlay-augments.png") });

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
