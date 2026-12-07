export const SHANGHAO_TOKENS = {
  version: "3.4.25-aligned",
  colors: {
    light: {
      bg0: "#f3f7fc",
      bg1: "#eaf1f8",
      ink0: "#172235",
      ink1: "#42536a",
      ink2: "#78879a",
      blue: "#4da3ff",
      blueDeep: "#2f6fcc",
      success: "#18b66a",
      warning: "#f59e0b",
      danger: "#ff5a5a",
    },
    dark: {
      bg0: "#0f1622",
      bg1: "#162030",
      ink0: "#eef4fc",
      ink1: "#b8c7dc",
      ink2: "#7e92ad",
      blue: "#5cadff",
      blueDeep: "#89c3ff",
      success: "#24c979",
      warning: "#fbbf24",
      danger: "#ff6b6b",
    },
  },
  radii: {
    sm: "12px",
    md: "16px",
    lg: "22px",
    xl: "30px",
    pill: "999px",
  },
  motion: {
    easeOut: [0.22, 1, 0.36, 1] as const,
    durationFastMs: 150,
    durationNormalMs: 280,
    tooltipDelayMs: 360,
  },
} as const;

export type ThemeMode = "light" | "dark" | "system" | "host";

export function sanitizeHexAccent(color?: string): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : null;
}

export function applyThemeToDocument(
  mode: ThemeMode,
  hostTheme?: "light" | "dark",
  accentHex?: string,
  glassOpacityPercent?: number,
): "light" | "dark" {
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const resolved: "light" | "dark" =
    mode === "host"
      ? hostTheme ?? "light"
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
      const clamped = Math.max(40, Math.min(96, glassOpacityPercent)) / 100;
      const baseRgb = resolved === "dark" ? "22, 31, 46" : "252, 254, 255";
      root.style.setProperty("--sg-glass-bg", `rgba(${baseRgb}, ${clamped.toFixed(2)})`);
    } else {
      root.style.removeProperty("--sg-glass-bg");
    }
  }
  return resolved;
}
