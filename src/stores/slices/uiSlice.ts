import type { StateCreator } from "zustand";
import type { ToastItem } from "@/design-system/components";
import { applyThemeToDocument, type ThemeMode } from "@/design-system/tokens";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { desktopBridge } from "@/services/bridge";
import type {
  AppState,
  GuidesModeTabId,
  PrimaryNavId,
  RecordsTabId,
  SettingsTabId,
  ClientTabId,
} from "@/stores/appStore";

export type CloseBehavior = "minimize-to-tray" | "exit";

export interface UiSlice {
  activePage: NavPageId;
  activePrimaryNav: PrimaryNavId;
  subTabs: {
    records: RecordsTabId;
    guides: GuidesModeTabId;
    client: ClientTabId;
    settings: SettingsTabId;
  };
  sidebarCollapsed: boolean;
  globalSearch: string;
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
    guides: "rift",
    client: "hostLink",
    settings: "general",
  },
  sidebarCollapsed: false,
  globalSearch: "",
  ...initial,
  toasts: [],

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
        nextTabs.records = activePage;
      } else if (activePage === "guides") {
        primary = "library";
        nextTabs.guides = "rift";
      } else if (activePage === "specialModes") {
        primary = "library";
        nextTabs.guides = "aram";
      } else if (activePage === "aiCoach") {
        primary = "records";
        nextTabs.records = "aiCoach";
      } else if (
        activePage === "automation" ||
        activePage === "tools" ||
        activePage === "hostLink" ||
        activePage === "collection"
      ) {
        primary = "client";
        nextTabs.client = activePage === "automation" ? "hostLink" : activePage;
      } else if (
        activePage === "settings" ||
        activePage === "personalization" ||
        activePage === "featureManager" ||
        activePage === "about"
      ) {
        primary = "settings";
        nextTabs.settings = activePage === "settings" ? "general" : activePage;
      }
      return { activePage, activePrimaryNav: primary, subTabs: nextTabs };
    }),

  setPrimaryAndTab: (primary, tab) =>
    set((s) => {
      const nextTabs = { ...s.subTabs };
      if (
        primary === "records" &&
        (tab === "matches" || tab === "aiCoach")
      ) {
        nextTabs.records = tab;
      }
      if (primary === "library" && (tab === "rift" || tab === "aram" || tab === "arena")) {
        nextTabs.guides = tab;
      }
      if (primary === "client" && (tab === "hostLink" || tab === "collection" || tab === "tools")) {
        nextTabs.client = tab;
      }
      if (
        primary === "settings" &&
        (tab === "general" || tab === "personalization" || tab === "featureManager" || tab === "about")
      ) {
        nextTabs.settings = tab;
      }
      return { activePrimaryNav: primary, subTabs: nextTabs };
    }),

  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setGlobalSearch: (globalSearch) => set({ globalSearch }),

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
