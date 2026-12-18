import { useEffect, useState } from "react";

/**
 * 局内浮窗的「设计稿等比缩放」。
 *
 * 浮窗的物理尺寸跟着游戏窗口走（4K 是 1080p 的两倍），但 WebView 里的 CSS 像素
 * 还受系统缩放影响：固定 px 的排版在 4K 100% 下会缩成一小块、留下大片空白，
 * 在 1080p / 高 DPI 下又会溢出被裁掉。这里统一按「设计稿高度」铺满窗口：
 * 内容始终用同一套 px 排版，再整体 zoom 到窗口高度，字号随屏幕等比放大。
 */
export function useOverlayCanvas(designHeight: number, fallbackWidth: number) {
  const [canvas, setCanvas] = useState({ zoom: 1, width: fallbackWidth });
  useEffect(() => {
    const update = () => {
      const innerH = window.innerHeight;
      const innerW = window.innerWidth;
      // 窗口隐藏时 WebView 可能报 0×0，先按 1:1 设计稿占位，等显示/尺寸变化再换算
      const next =
        innerH < 40 || innerW < 40
          ? { zoom: 1, width: fallbackWidth }
          : { zoom: innerH / designHeight, width: innerW / (innerH / designHeight) };
      setCanvas((prev) =>
        Math.abs(prev.zoom - next.zoom) < 1e-4 && Math.abs(prev.width - next.width) < 0.5 ? prev : next,
      );
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [designHeight, fallbackWidth]);
  return canvas;
}
