import React from "react";
import ReactDOM from "react-dom/client";
import "@/design-system/tokens.css";
import { setGameDataSeed } from "@/data/gameDataPackage";
import { desktopBridge } from "@/services/bridge";

const isOverlayMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("mode") === "overlay";

// 悬浮窗需要透明窗口 + CSS 圆角，主界面保留不透明底色
if (isOverlayMode) {
  document.documentElement.setAttribute("data-shell", "overlay");
}

// 仅开发环境：?demoLobby=1 注入一局假数据（主界面与悬浮窗共用）
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("demoLobby")) {
  const { seedDemoLobby } = await import("@/dev/demoLobby");
  seedDemoLobby();
}

/**
 * 启动顺序很关键：
 * 1. 先读外部数据包并播种（没有包则为 null，使用内置数据）
 * 2. 再**动态** import 页面模块 —— 这样 knowledgeBase 等模块求值时数据已生效，
 *    模块级派生索引（id→meta、名称→id）天然正确，运行时不需要重建任何缓存。
 */
async function bootstrap() {
  try {
    const pkg = await desktopBridge.loadGameDataPackage();
    if (pkg) {
      const manifest = pkg.manifest as Record<string, unknown>;
      setGameDataSeed({
        version: typeof manifest.version === "string" ? manifest.version : undefined,
        patch: typeof manifest.patch === "string" ? manifest.patch : undefined,
        source: typeof manifest.source === "string" ? manifest.source : undefined,
        generatedAt:
          typeof manifest.generatedAt === "string" ? manifest.generatedAt : undefined,
        champions: pkg.datasets.champions as unknown[] | undefined,
        items: pkg.datasets.items as unknown[] | undefined,
        runes: pkg.datasets.runes as unknown[] | undefined,
        augments: pkg.datasets.augments as unknown[] | undefined,
        skins: pkg.datasets.skins,
      });
    }
  } catch {
    // 数据包读取失败不阻塞启动：内置数据永远可用
  }

  // 设计系统检查页：仅开发环境 + ?ds=1，正式构建里这段不会命中
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("ds")) {
    const { DesignSystemPage } = await import("@/pages/DesignSystemPage");
  ReactDOM.createRoot(document.getElementById("root")!).render(<DesignSystemPage />);
    return;
  }

  const [{ App }, { OverlayWindow }] = await Promise.all([
    import("./App"),
    import("@/pages/OverlayWindow"),
  ]);

  if (import.meta.env.DEV) {
    // 仅开发环境：暴露 store 供自动化验收读真实状态
    const m = await import("@/stores/appStore");
    (window as unknown as { __APP_STORE__: unknown }).__APP_STORE__ = m.useAppStore;
  }

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      {isOverlayMode ? <OverlayWindow /> : <App />}
    </React.StrictMode>,
  );
}

void bootstrap();
