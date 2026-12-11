import type { StateCreator } from "zustand";
import type { ToastItem } from "@/design-system/components";
import { applyThemeToDocument, type ThemeMode } from "@/design-system/tokens";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { CONFIG_KEYS, isApplyingRemoteConfig, loadConfig, saveConfig } from "@/services/configStore";
import { normalizeAccount } from "@/stores/slices/automationSlice";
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
  /** 从 Rust 载入跨窗口配置（主题 + 账号），没有就把本地缓存推到 Rust */
  hydrateSharedConfig: () => Promise<void>;
  /** 应用其它窗口广播过来的配置 */
  applySharedConfig: (key: string, value: unknown) => void;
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
      // 主题写进 Rust 真源并广播给其它窗口；本地 localStorage 只当启动缓存
      if (!isApplyingRemoteConfig()) {
        void saveConfig(CONFIG_KEYS.theme, {
          themeMode: next.themeMode,
          accentHex: next.accentHex,
          glassOpacity: next.glassOpacity,
        });
      }
      return next;
    }),

  hydrateSharedConfig: async () => {
    if (!isTauriRuntime()) return;
    const [theme, accounts] = await Promise.all([
      loadConfig<{ themeMode: ThemeMode; accentHex: string; glassOpacity: number }>(
        CONFIG_KEYS.theme,
      ),
      loadConfig<{ activeAccountKey: string; accounts: Record<string, unknown> }>(
        CONFIG_KEYS.accounts,
      ),
    ]);

    if (!theme && !accounts) {
      // 首次运行：把 localStorage 里的现状推上去，作为真源初始值（一次性迁移）
      const s = get();
      await saveConfig(CONFIG_KEYS.theme, {
        themeMode: s.themeMode,
        accentHex: s.accentHex,
        glassOpacity: s.glassOpacity,
      });
      await saveConfig(CONFIG_KEYS.accounts, {
        activeAccountKey: s.activeAccountKey,
        accounts: s.accounts,
      });
      return;
    }

    set((s) => {
      const nextAccounts = accounts?.accounts
        ? Object.fromEntries(
            Object.entries(accounts.accounts).map(([key, raw]) => [
              key,
              normalizeAccount(raw as never, key),
            ]),
          )
        : s.accounts;
      const next = {
        ...s,
        ...(theme
          ? {
              themeMode: theme.themeMode ?? s.themeMode,
              accentHex: theme.accentHex ?? s.accentHex,
              glassOpacity: theme.glassOpacity ?? s.glassOpacity,
            }
          : {}),
        ...(accounts
          ? {
              activeAccountKey: accounts.activeAccountKey || s.activeAccountKey,
              accounts: nextAccounts,
            }
          : {}),
      };
      applyThemeToDocument(
        next.themeMode,
        next.hostContext.connected ? "dark" : undefined,
        next.accentHex,
        next.glassOpacity,
      );
      return next;
    });
  },

  applySharedConfig: (key, value) => {
    if (key === CONFIG_KEYS.theme) {
      const payload = value as { themeMode?: ThemeMode; accentHex?: string; glassOpacity?: number };
      set((s) => {
        const next = {
          ...s,
          themeMode: payload.themeMode ?? s.themeMode,
          accentHex: payload.accentHex ?? s.accentHex,
          glassOpacity: payload.glassOpacity ?? s.glassOpacity,
        };
        applyThemeToDocument(
          next.themeMode,
          next.hostContext.connected ? "dark" : undefined,
          next.accentHex,
          next.glassOpacity,
        );
        return next;
      });
    } else if (key === CONFIG_KEYS.accounts) {
      const payload = value as { activeAccountKey?: string; accounts?: Record<string, unknown> };
      if (!payload.accounts) return;
      const normalized = Object.fromEntries(
        Object.entries(payload.accounts).map(([k, raw]) => [k, normalizeAccount(raw as never, k)]),
      );
      set((s) => ({
        activeAccountKey: payload.activeAccountKey || s.activeAccountKey,
        accounts: normalized,
      }));
    }
  },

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
