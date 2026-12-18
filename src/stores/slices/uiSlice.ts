import type { StateCreator } from "zustand";
import type { ToastItem } from "@/design-system/components";
import { applyThemeToDocument } from "@/design-system/tokens";
import type { NavPageId } from "@/features/registry/featureRegistry";
import { GUIDES_TAB_SET, PAGE_ROUTES } from "@/features/registry/pageRoutes";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { CONFIG_KEYS, loadConfig, saveConfig } from "@/services/configStore";
import { normalizeHotkeys, type HudHotkeysConfig } from "@/features/hud/hotkeys";
import { normalizeAccount, type AccountProfileConfig } from "@/stores/slices/automationSlice";
import type {
  AppState,
  GuidesTabId,
  PrimaryNavId,
  RecordsTabId,
  SettingsTabId,
} from "@/stores/appStore";

/** 全局搜索的跳转目标：能表达「打开哪个对象」，而不只是「去哪个页面」 */
type FocusTarget =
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
  /** 攻略工作区当前选中的英雄（供顶部固定的海斗图鉴 / 大法师计算器联动） */
  guideChampionId: number;
  setGuideChampionId: (id: number) => void;
  /** 从 Rust 载入跨窗口配置，没有就把本地缓存推到 Rust */
  hydrateSharedConfig: () => Promise<void>;
  /** 应用其它窗口广播过来的配置 */
  applySharedConfig: (key: string, value: unknown) => void;
  minimalMode: boolean;
  wallpaperUrl: string;
  wallpaperKind: "none" | "image" | "video";
  particlesEnabled: boolean;
  entertainmentRank: string;
  nicknameGlow: boolean;
  closeBehavior: CloseBehavior;
  alwaysOnTop: boolean;
  /** 局内快捷键（设置页可改，Rust 钩子只读） */
  hudHotkeys: HudHotkeysConfig;
  setHudHotkeys: (config: HudHotkeysConfig) => void;
  toasts: ToastItem[];
  navigate: (page: NavPageId) => void;
  setPrimaryAndTab: (primary: PrimaryNavId, tab?: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGlobalSearch: (q: string) => void;
  setCloseBehavior: (behavior: CloseBehavior) => void;
  setAlwaysOnTop: (pinned: boolean) => void;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

export const createUiSlice = (
  initial: {
    minimalMode: boolean;
    wallpaperUrl: string;
    wallpaperKind: "none" | "image" | "video";
    particlesEnabled: boolean;
    entertainmentRank: string;
    nicknameGlow: boolean;
    closeBehavior: CloseBehavior;
    alwaysOnTop: boolean;
    hudHotkeys: HudHotkeysConfig;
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
  guideChampionId: 103,
  ...initial,
  toasts: [],

  // 页面 id 沿用内部命名，这里统一映射成「一级 + 二级」
  navigate: (activePage) =>
    set((s) => {
      const nextTabs = { ...s.subTabs };
      // 映射表是唯一真源：新增页面只需补一张表项，类型与测试会强制覆盖完整
      const route = PAGE_ROUTES[activePage];
      if (route.records) nextTabs.records = route.records;
      if (route.guides) nextTabs.guides = route.guides;
      if (route.settings) nextTabs.settings = route.settings;
      return { activePage, activePrimaryNav: route.primary, subTabs: nextTabs };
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
      if (primary === "library" && tab && tab in GUIDES_TAB_SET) {
        nextTabs.guides = tab as GuidesTabId;
      }
      if (
        primary === "settings" &&
        (tab === "general" || tab === "host" || tab === "data" || tab === "about")
      ) {
        nextTabs.settings = tab;
      } else if (primary === "settings" && tab === "connection") {
        nextTabs.settings = "general";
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
  setGuideChampionId: (guideChampionId) => set({ guideChampionId }),

  hydrateSharedConfig: async () => {
    if (!isTauriRuntime()) return;
    const raw = await loadConfig<{
      profile?: Partial<AccountProfileConfig>;
      activeAccountKey?: string;
      accounts?: Record<string, Partial<AccountProfileConfig>>;
    }>(CONFIG_KEYS.accounts);

    if (!raw) {
      await saveConfig(CONFIG_KEYS.accounts, { profile: get().profile });
      return;
    }

    const extracted =
      raw.profile ??
      (raw.accounts && raw.activeAccountKey ? raw.accounts[raw.activeAccountKey] : undefined) ??
      (raw.accounts ? Object.values(raw.accounts)[0] : undefined);
    if (!extracted) return;

    set({ profile: normalizeAccount(extracted) });
    applyThemeToDocument();
  },

  applySharedConfig: (key, value) => {
    if (key !== CONFIG_KEYS.accounts || !value || typeof value !== "object") return;
    const payload = value as {
      profile?: Partial<AccountProfileConfig>;
      activeAccountKey?: string;
      accounts?: Record<string, Partial<AccountProfileConfig>>;
    };
    const extracted =
      payload.profile ??
      (payload.accounts && payload.activeAccountKey ? payload.accounts[payload.activeAccountKey] : undefined) ??
      (payload.accounts ? Object.values(payload.accounts)[0] : undefined);
    if (!extracted) return;
    set({ profile: normalizeAccount(extracted) });
  },

  setCloseBehavior: (closeBehavior) => {
    void desktopBridge.setCloseBehavior(closeBehavior);
    // 记住这是用户明确选择，下次启动不再按默认覆盖
    try {
      localStorage.setItem("shanghao-close-behavior-explicit-v2", "1");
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

  setHudHotkeys: (hudHotkeys) => {
    const config = normalizeHotkeys(hudHotkeys);
    void desktopBridge.setHudHotkeys(config);
    set((s) => {
      const next = { ...s, hudHotkeys: config };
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
