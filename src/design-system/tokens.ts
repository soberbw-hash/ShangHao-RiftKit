/**
 * 统一应用浅色液态玻璃主题。
 * 磨砂模式、深色模式与宿主配色同步已移除，固定为浅色液态玻璃质感。
 */
export function applyThemeToDocument(): void {
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.setAttribute("data-theme", "light");
    root.setAttribute("data-glass-style", "liquid");
    root.style.removeProperty("--sg-blue");
    root.style.removeProperty("--sg-glass-bg");
  }
}
