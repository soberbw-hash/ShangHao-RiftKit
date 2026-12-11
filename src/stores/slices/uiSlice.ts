import type { StateCreator } from "zustand";
import type { ToastItem } from "@/design-system/components";
import { applyThemeToDocument, type ThemeMode } from "@/design-system/tokens";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { desktopBridge } from "@/services/bridge";
import type {
  AppState,
  GuidesTabId,
  PrimaryNavId,
  RecordsTabId,
  SettingsTabId,
} from "@/stores/appStore";

/** 全局搜索的跳转目标：能表达「打开哪个对象」，而不只是「去哪个页面」 */
export type FocusTarget =
  | { kind: "champion"; id: number }
  | { kind: "item"; id: string }
  | { kind: "rune"; id: string; tree?: string }
  | { kind: "augment"; id: string }
  | { kind: "match"; id: string }
  | { kind: "setting"; tab: string };


export type CloseBehavior = "minimize-to-tray" | "exit";

export interface UiSlice {
  activePage: NavPageId;
  activePrimaryNav: PrimaryNavId;
  subTabs: {
    records: RecordsTabId;
    guides: GuidesTabId;
    settings: SettingsTabId;
  };
  sidebarCollapsed: boolean;
  globalSearch: string;
  /** 全局搜索选中的英雄：攻略页据此切换选中项 */
  focusChampionId: number | null;
  setFocusChampionId: (id: number | null) => void;
  /** 全局搜索的通用目标：装备 / 符文 / 海克斯等，页面据此直接定位并选中 */
  focusTarget: FocusTarget | null;
  setFocusTarget: (target: FocusTarget | null) => void;
  themeMode: ThemeMode;
  accentHex: string;
  glassOpacity: number;
  minimalMode: boolean;
  wallpaperUrl: string;
  wallpaperKind: "none" | "image" | "video";
  particlesEnabled: boolean;
  entertainmentRank: string;
  nicknameGlow: boolean;
  closeBehavior: CloseBehavior;
  alwaysOnTop: boolean;
  toasts: ToastItem[];
  navigate: (page: NavPageId) => void;
  setPrimaryAndTab: (primary: PrimaryNavId, tab?: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGlobalSearch: (q: string) => void;
  setThemeConfig: (
    patch: Partial<{
      themeMode: ThemeMode;
      accentHex: string;
      glassOpacity: number;
      minimalMode: boolean;
      wallpaperUrl: string;
      wallpaperKind: "none" | "image" | "video";
      particlesEnabled: boolean;
      entertainmentRank: string;
      nicknameGlow: boolean;
    }>,
  ) => void;
  setCloseBehavior: (behavior: CloseBehavior) => void;
  setAlwaysOnTop: (pinned: boolean) => void;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

export const createUiSlice = (
  initial: {
    themeMode: ThemeMode;
    accentHex: string;
    glassOpacity: number;
    minimalMode: boolean;
    wallpaperUrl: string;
    wallpaperKind: "none" | "image" | "video";
    particlesEnabled: boolean;
    entertainmentRank: string;
    nicknameGlow: boolean;
    closeBehavior: CloseBehavior;
    alwaysOnTop: boolean;
  },
  persist: (state: AppState) => void,
): StateCreator<AppState, [], [], UiSlice> => (set, get) => ({
  activePage: "prophet",
  activePrimaryNav: "prophet",
  subTabs: {
    records: "matches",
    guides: "heroes",
    settings: "general",
  },
  sidebarCollapsed: false,
  globalSearch: "",
  focusChampionId: null,
  focusTarget: null,
  ...initial,
  toasts: [],

  // 页面 id 沿用内部命名，这里统一映射成「一级 + 二级」
  navigate: (activePage) =>
    set((s) => {
      const nextTabs = { ...s.subTabs };
      let primary: PrimaryNavId = "prophet";
      if (activePage === "prophet") {
        primary = "prophet";
      } else if (activePage === "autoRules") {
        primary = "autoRules";
      } else if (activePage === "matches") {
        primary = "records";
        nextTabs.records = "matches";
      } else if (activePage === "players") {
        primary = "records";
        nextTabs.records = "players";
      } else if (activePage === "analysis") {
        primary = "records";
        nextTabs.records = "analysis";
      } else if (activePage === "squad") {
        primary = "records";
        nextTabs.records = "squad";
      } else if (activePage === "aiCoach") {
        primary = "records";
        nextTabs.records = "matches";
      } else if (activePage === "guides") {
        primary = "library";
        nextTabs.guides = "heroes";
      } else if (activePage === "specialModes") {
        primary = "library";
        nextTabs.guides = "augments";
      } else if (activePage === "collection") {
        primary = "library";
        nextTabs.guides = "heroes";
      } else if (activePage === "hostLink") {
        primary = "settings";
        nextTabs.settings = "host";
      } else if (activePage === "tools") {
        primary = "settings";
        nextTabs.settings = "data";
      } else if (activePage === "personalization") {
        primary = "settings";
        nextTabs.settings = "appearance";
      } else if (activePage === "featureManager" || activePage === "settings") {
        primary = "settings";
        nextTabs.settings = "general";
      } else if (activePage === "about") {
        primary = "settings";
        nextTabs.settings = "about";
      }
      return { activePage, activePrimaryNav: primary, subTabs: nextTabs };
    }),

  setPrimaryAndTab: (primary, tab) =>
    set((s) => {
      const nextTabs = { ...s.subTabs };
      if (
        primary === "records" &&
        (tab === "matches" || tab === "players" || tab === "analysis" || tab === "squad")
      ) {
        nextTabs.records = tab;
      }
      if (
        primary === "library" &&
        (tab === "heroes" || tab === "items" || tab === "runes" || tab === "augments")
      ) {
        nextTabs.guides = tab;
      }
      if (
        primary === "settings" &&
        (tab === "general" ||
          tab === "connection" ||
          tab === "appearance" ||
          tab === "host" ||
          tab === "data" ||
          tab === "about")
      ) {
        nextTabs.settings = tab;
      }
      return {
        activePrimaryNav: primary,
        subTabs: nextTabs,
        activePage: (primary === "records"
          ? nextTabs.records
          : primary === "library"
            ? "guides"
            : primary === "settings"
              ? "settings"
              : "prophet") as never,
      };
    }),

  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setGlobalSearch: (globalSearch) => set({ globalSearch }),
  setFocusChampionId: (focusChampionId) => set({ focusChampionId }),
  setFocusTarget: (focusTarget) => set({ focusTarget }),

  setThemeConfig: (patch) =>
    set((s) => {
      const next = { ...s, ...patch };
      applyThemeToDocument(
        next.themeMode,
        next.hostContext.connected ? "dark" : undefined,
        next.accentHex,
        next.glassOpacity,
      );
      persist(next);
      return next;
    }),

  setCloseBehavior: (closeBehavior) => {
    void desktopBridge.setCloseBehavior(closeBehavior);
    // 记住这是用户明确选择，下次启动不再按默认覆盖
    try {
      localStorage.setItem("shanghao-close-behavior-explicit", "1");
    } catch {
      // 忽略存储失败
    }
    set((s) => {
      const next = { ...s, closeBehavior };
      persist(next);
      return next;
    });
  },

  setAlwaysOnTop: (alwaysOnTop) => {
    void desktopBridge.windowControl("setAlwaysOnTop", alwaysOnTop);
    set((s) => {
      const next = { ...s, alwaysOnTop };
      persist(next);
      return next;
    });
  },

  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    if (typeof window !== "undefined") {
      // 带操作按钮的通知留更久，避免还没点就消失了
      const ttl = toast.action ? 12000 : 4200;
      window.setTimeout(() => get().dismissToast(id), ttl);
    }
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
});
