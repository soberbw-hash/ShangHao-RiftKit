export type ThemeMode = "light" | "dark" | "system" | "host";

/**
 * 默认强调色。以前在 appStore 里写了两份字面量（#3b7be0 / #4da3ff），
 * 迁移时很容易只改一处；现在统一从这里取。
 */
export const DEFAULT_ACCENT_HEX = "#3b7be0";
/** 旧版本遗留的默认值，仅用于识别「用户从未改过」的历史配置 */
export const LEGACY_ACCENT_HEX = "#4da3ff";

function sanitizeHexAccent(color?: string): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : null;
}

export function applyThemeToDocument(
  mode: ThemeMode,
  hostTheme?: "light" | "dark" | "system",
  accentHex?: string,
  glassOpacityPercent?: number,
): "light" | "dark" {
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const resolved: "light" | "dark" =
    mode === "host"
      ? hostTheme === "system" ? (prefersDark ? "dark" : "light") : hostTheme ?? "dark"
      : mode === "system"
        ? prefersDark
          ? "dark"
          : "light"
        : mode;

  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.setAttribute("data-theme", resolved);
    const validAccent = sanitizeHexAccent(accentHex);
    if (validAccent) {
      root.style.setProperty("--sg-blue", validAccent);
    } else {
      root.style.removeProperty("--sg-blue");
    }
    if (typeof glassOpacityPercent === "number") {
      const clamped = Math.max(50, Math.min(98, glassOpacityPercent)) / 100;
      const baseRgb = resolved === "dark" ? "21, 24, 31" : "255, 255, 255";
      root.style.setProperty("--sg-glass-bg", `rgba(${baseRgb}, ${clamped.toFixed(2)})`);
    } else {
      root.style.removeProperty("--sg-glass-bg");
    }
  }
  return resolved;
}
