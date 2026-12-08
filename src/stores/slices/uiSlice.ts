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
  ToolboxTabId,
} from "@/stores/appStore";

export type CloseBehavior = "minimize-to-tray" | "exit";

export interface UiSlice {
  activePage: NavPageId;
  activePrimaryNav: PrimaryNavId;
  subTabs: {
    records: RecordsTabId;
    guides: GuidesModeTabId;
    toolbox: ToolboxTabId;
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
  activePage: "overview",
  activePrimaryNav: "overview",
  subTabs: {
    records: "matches",
    guides: "rift",
    toolbox: "hostLink",
    settings: "general",
  },
  sidebarCollapsed: false,
  globalSearch: "",
  ...initial,
  toasts: [],

  navigate: (activePage) =>
    set((s) => {
      const nextTabs = { ...s.subTabs };
      let primary: PrimaryNavId = "overview";
      if (activePage === "prophet") {
        primary = "prophet";
      } else if (activePage === "matches" || activePage === "squadArchive") {
        primary = "records";
        nextTabs.records = activePage;
      } else if (activePage === "guides") {
        primary = "guides";
        nextTabs.guides = "rift";
      } else if (activePage === "specialModes") {
        primary = "guides";
        nextTabs.guides = "aram";
      } else if (
        activePage === "automation" ||
        activePage === "aiCoach" ||
        activePage === "performance" ||
        activePage === "tools" ||
        activePage === "hostLink" ||
        activePage === "collection" ||
        activePage === "funTraining"
      ) {
        primary = "toolbox";
        nextTabs.toolbox = activePage;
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
      if (primary === "records" && (tab === "matches" || tab === "squadArchive" || tab === "blacklist")) {
        nextTabs.records = tab;
      }
      if (primary === "guides" && (tab === "rift" || tab === "aram" || tab === "arena")) {
        nextTabs.guides = tab;
      }
      if (
        primary === "toolbox" &&
        (tab === "automation" ||
          tab === "aiCoach" ||
          tab === "performance" ||
          tab === "tools" ||
          tab === "hostLink" ||
          tab === "collection" ||
          tab === "funTraining")
      ) {
        nextTabs.toolbox = tab;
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
      window.setTimeout(() => get().dismissToast(id), 4200);
    }
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
});
