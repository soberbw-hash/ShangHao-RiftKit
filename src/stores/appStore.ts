import { create } from "zustand";
import type { ToastItem } from "@/design-system/components";
import { applyThemeToDocument, type ThemeMode } from "@/design-system/tokens";
import {
  FEATURE_REGISTRY,
  type NavPageId,
} from "@/features/registry/featureRegistry";
import { DEFAULT_HORSE_TIERS } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import type {
  ClientPhase,
  ClientStatusSnapshot,
  HorseTierRule,
  MatchParticipantStats,
  OptimizationTransaction,
  PerformanceSnapshot,
} from "@/types/domain";
import type { HostRoomContext } from "@shanghao-lol/host-sdk";

export type CloseBehavior = "minimize-to-tray" | "exit";
export type ProfilePresetId = "light" | "balanced" | "rich" | "custom";

export interface ProphetOptionsConfig {
  autoAccept: boolean;
  autoPick: boolean;
  autoPickChampionId: number;
  autoBan: boolean;
  autoBanChampionId: number;
  autoSendLobbyMsg: boolean;
  includeSelfHorse: boolean;
  autoOpenOverview: boolean;
  sendTierIds: string[];
}

export interface AccountProfileConfig {
  accountKey: string;
  region: string;
  featureToggles: Record<string, boolean>;
  horseTiers: HorseTierRule[];
  prophetConfig: ProphetOptionsConfig;
  favoriteChampions: number[];
  wishlistSkins: string[];
  favoriteAugments: string[];
  quickMessages: string[];
  playerNotes: Record<string, { alias: string; tags: string[]; pinned: boolean }>;
  lanePresets: Record<string, { primary: number[]; backup: number[]; bans: number[] }>;
}

const DEFAULT_FEATURE_TOGGLES: Record<string, boolean> = Object.fromEntries(
  FEATURE_REGISTRY.map((f) => [f.id, f.defaultEnabled]),
);

const DEFAULT_PROPHET_CONFIG: ProphetOptionsConfig = {
  autoAccept: false,
  autoPick: false,
  autoPickChampionId: 103,
  autoBan: false,
  autoBanChampionId: 777,
  autoSendLobbyMsg: false,
  includeSelfHorse: false,
  autoOpenOverview: false,
  sendTierIds: ["tongtian", "xiaodai", "shang", "zhong"],
};

const DEFAULT_ACCOUNT_CONFIG: AccountProfileConfig = {
  accountKey: "default-standalone",
  region: "HN1",
  featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
  horseTiers: DEFAULT_HORSE_TIERS,
  prophetConfig: { ...DEFAULT_PROPHET_CONFIG },
  favoriteChampions: [103, 64, 145],
  wishlistSkins: ["103001", "64001"],
  favoriteAugments: ["aug-mystic-punch", "aug-jeweled-gauntlet"],
  quickMessages: [
    "这把稳住前期发育，6 级打小龙团。",
    "大家看下阵容，缺前排开团我补坦辅。",
    "对局结束辛苦啦，先去喝口水再开。",
  ],
  playerNotes: {
    "好友示例#8821": { alias: "固定打野搭档", tags: ["指挥", "节奏稳"], pinned: true },
  },
  lanePresets: {
    TOP: { primary: [122], backup: [777], bans: [122] },
    JUNGLE: { primary: [64], backup: [122], bans: [64] },
    MID: { primary: [103, 777], backup: [145], bans: [777] },
    ADC: { primary: [145, 222], backup: [103], bans: [222] },
    SUPPORT: { primary: [412, 117], backup: [412], bans: [412] },
  },
};

const STORAGE_KEY = "shanghao-lol-config-v1";

function normalizeAccount(raw: Partial<AccountProfileConfig> | undefined, key: string): AccountProfileConfig {
  return {
    ...DEFAULT_ACCOUNT_CONFIG,
    ...(raw ?? {}),
    accountKey: key,
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES, ...(raw?.featureToggles ?? {}) },
    horseTiers: raw?.horseTiers?.length === 6 ? raw.horseTiers : DEFAULT_HORSE_TIERS,
    prophetConfig: { ...DEFAULT_PROPHET_CONFIG, ...(raw?.prophetConfig ?? {}) },
  };
}

function loadInitialPersisted(): {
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
  customClientPath: string;
  activeAccountKey: string;
  accounts: Record<string, AccountProfileConfig>;
  profilePreset: ProfilePresetId;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.schemaVersion === 1) {
        const rawAccounts = (parsed.accounts ?? {}) as Record<string, Partial<AccountProfileConfig>>;
        const normalizedAccounts: Record<string, AccountProfileConfig> = {};
        for (const [k, v] of Object.entries(rawAccounts)) {
          normalizedAccounts[k] = normalizeAccount(v, k);
        }
        const activeKey = parsed.activeAccountKey ?? "default-standalone";
        if (!normalizedAccounts[activeKey]) {
          normalizedAccounts[activeKey] = normalizeAccount(undefined, activeKey);
        }
        return {
          themeMode: parsed.themeMode ?? "light",
          accentHex: parsed.accentHex ?? "#4da3ff",
          glassOpacity: parsed.glassOpacity ?? 78,
          minimalMode: true,
          wallpaperUrl: "",
          wallpaperKind: "none",
          particlesEnabled: Boolean(parsed.particlesEnabled),
          entertainmentRank: parsed.entertainmentRank ?? "冰蓝领航员",
          nicknameGlow: true,
          closeBehavior: parsed.closeBehavior ?? "minimize-to-tray",
          alwaysOnTop: Boolean(parsed.alwaysOnTop),
          customClientPath: parsed.customClientPath ?? "",
          activeAccountKey: activeKey,
          accounts: normalizedAccounts,
          profilePreset: parsed.profilePreset ?? "balanced",
        };
      }
    }
  } catch {
    // 损坏本地缓存回退默认，不抛出崩溃
  }
  return {
    themeMode: "light",
    accentHex: "#4da3ff",
    glassOpacity: 78,
    minimalMode: true,
    wallpaperUrl: "",
    wallpaperKind: "none",
    particlesEnabled: false,
    entertainmentRank: "冰蓝领航员",
    nicknameGlow: true,
    closeBehavior: "minimize-to-tray",
    alwaysOnTop: false,
    customClientPath: "",
    activeAccountKey: "default-standalone",
    accounts: { "default-standalone": DEFAULT_ACCOUNT_CONFIG },
    profilePreset: "balanced",
  };
}

export type PrimaryNavId =
  | "overview"
  | "matchPrep"
  | "records"
  | "encyclopedia"
  | "toolbox"
  | "hostLink"
  | "settings";

export interface AppState {
  activePage: NavPageId;
  activePrimaryNav: PrimaryNavId;
  subTabs: {
    matchPrep: "prophet" | "automation";
    records: "matches" | "aiCoach" | "squadArchive";
    encyclopedia: "guides" | "specialModes" | "collection";
    toolbox: "tools" | "performance" | "funTraining";
    settings: "general" | "personalization" | "featureManager" | "about";
  };
  devPreviewMatchesEnabled: boolean;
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
  customClientPath: string;
  profilePreset: ProfilePresetId;

  activeAccountKey: string;
  accounts: Record<string, AccountProfileConfig>;
  pinnedFeatures: string[];

  clientStatus: ClientStatusSnapshot;
  hostContext: HostRoomContext;
  cachedMatches: MatchParticipantStats[];
  isMatchesSandboxSample: boolean;
  perfSnapshot: PerformanceSnapshot | null;
  optimizationTxs: OptimizationTransaction[];
  toasts: ToastItem[];

  navigate: (page: NavPageId) => void;
  setPrimaryAndTab: (primary: PrimaryNavId, tab?: string) => void;
  setDevPreviewMatchesEnabled: (enabled: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGlobalSearch: (q: string) => void;
  setThemeConfig: (patch: Partial<{
    themeMode: ThemeMode;
    accentHex: string;
    glassOpacity: number;
    minimalMode: boolean;
    wallpaperUrl: string;
    wallpaperKind: "none" | "image" | "video";
    particlesEnabled: boolean;
    entertainmentRank: string;
    nicknameGlow: boolean;
  }>) => void;
  toggleFeature: (featureId: string, nextValue: boolean) => void;
  applyPresetScheme: (scheme: "light" | "balanced" | "rich") => void;
  disableAllFeatures: () => void;
  resetAllFeatures: () => void;
  togglePinFeature: (featureId: string) => void;
  updateActiveAccount: (updater: (acc: AccountProfileConfig) => AccountProfileConfig) => void;
  switchAccount: (accountKey: string) => void;
  exportConfigJson: () => string;
  importConfigJson: (raw: string) => { ok: boolean; message: string };
  setCloseBehavior: (behavior: CloseBehavior) => void;
  setAlwaysOnTop: (pinned: boolean) => void;
  setCustomClientPath: (path: string) => void;

  refreshClientStatus: () => Promise<void>;
  setPreviewPhase: (phase: ClientPhase) => Promise<void>;
  refreshMatches: () => Promise<void>;
  refreshPerformance: () => Promise<void>;
  addOptimizationTx: (tx: OptimizationTransaction) => void;
  markTxRestored: (id: string) => void;
  setHostContext: (ctx: HostRoomContext) => void;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

const init = loadInitialPersisted();

function persistSnapshot(state: AppState) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        themeMode: state.themeMode,
        accentHex: state.accentHex,
        glassOpacity: state.glassOpacity,
        minimalMode: state.minimalMode,
        wallpaperUrl: state.wallpaperUrl,
        wallpaperKind: state.wallpaperKind,
        particlesEnabled: state.particlesEnabled,
        entertainmentRank: state.entertainmentRank,
        nicknameGlow: state.nicknameGlow,
        closeBehavior: state.closeBehavior,
        alwaysOnTop: state.alwaysOnTop,
        customClientPath: state.customClientPath,
        activeAccountKey: state.activeAccountKey,
        accounts: state.accounts,
        profilePreset: state.profilePreset,
      }),
    );
  } catch {
    // ignore storage quota
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  activePage: "overview",
  activePrimaryNav: "overview",
  subTabs: {
    matchPrep: "prophet",
    records: "matches",
    encyclopedia: "guides",
    toolbox: "tools",
    settings: "general",
  },
  devPreviewMatchesEnabled: false,
  sidebarCollapsed: false,
  globalSearch: "",

  ...init,
  pinnedFeatures: ["prophet.panel", "matches.center", "guides.encyclopedia", "auto.matchNotify"],

  clientStatus: {
    phase: "stopped",
    runtimeSource: "preview-sandbox",
    installPath: null,
    wegameDetected: false,
    summonerName: null,
    summonerTag: null,
    region: "HN1 · 艾欧尼亚",
    patch: "15.23",
    rankedTier: null,
    rankedLp: null,
    sessionGeneration: 1,
    lastError: null,
    updatedAt: new Date().toISOString(),
  },
  hostContext: {
    connected: false,
    hostVersion: "未连接",
    roomId: "",
    roomName: "独立运行模式",
    members: [],
    authorizedCapabilities: {
      roomContext: false,
      friendsStatus: false,
      recordingMetadata: false,
      transcriptAlignment: false,
      themeSync: false,
      audioPresetSync: false,
    },
  },
  cachedMatches: [],
  isMatchesSandboxSample: true,
  perfSnapshot: null,
  optimizationTxs: [],
  toasts: [],

  navigate: (activePage) =>
    set((s) => {
      const nextTabs = { ...s.subTabs };
      let primary: PrimaryNavId = "overview";
      if (activePage === "prophet" || activePage === "automation") {
        primary = "matchPrep";
        nextTabs.matchPrep = activePage;
      } else if (activePage === "matches" || activePage === "aiCoach" || activePage === "squadArchive") {
        primary = "records";
        nextTabs.records = activePage;
      } else if (activePage === "guides" || activePage === "specialModes" || activePage === "collection") {
        primary = "encyclopedia";
        nextTabs.encyclopedia = activePage;
      } else if (activePage === "tools" || activePage === "performance" || activePage === "funTraining") {
        primary = "toolbox";
        nextTabs.toolbox = activePage;
      } else if (activePage === "hostLink") {
        primary = "hostLink";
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
      if (primary === "matchPrep" && (tab === "prophet" || tab === "automation")) nextTabs.matchPrep = tab;
      if (primary === "records" && (tab === "matches" || tab === "aiCoach" || tab === "squadArchive"))
        nextTabs.records = tab;
      if (primary === "encyclopedia" && (tab === "guides" || tab === "specialModes" || tab === "collection"))
        nextTabs.encyclopedia = tab;
      if (primary === "toolbox" && (tab === "tools" || tab === "performance" || tab === "funTraining"))
        nextTabs.toolbox = tab;
      if (
        primary === "settings" &&
        (tab === "general" || tab === "personalization" || tab === "featureManager" || tab === "about")
      ) {
        nextTabs.settings = tab;
      }
      return { activePrimaryNav: primary, subTabs: nextTabs };
    }),
  setDevPreviewMatchesEnabled: (devPreviewMatchesEnabled) => {
    set({ devPreviewMatchesEnabled });
    void get().refreshMatches();
  },
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setGlobalSearch: (globalSearch) => set({ globalSearch }),

  setThemeConfig: (patch) => {
    set((s) => {
      const next = { ...s, ...patch };
      applyThemeToDocument(
        next.themeMode,
        next.hostContext.connected ? "light" : undefined,
        next.accentHex,
        next.glassOpacity,
      );
      persistSnapshot(next);
      return next;
    });
  },

  toggleFeature: (featureId, nextValue) => {
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const updated: AccountProfileConfig = {
        ...acc,
        featureToggles: { ...acc.featureToggles, [featureId]: nextValue },
      };
      const next = {
        ...s,
        profilePreset: "custom" as ProfilePresetId,
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persistSnapshot(next);
      return next;
    });
  },

  applyPresetScheme: (scheme) => {
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const toggles: Record<string, boolean> = {};
      for (const f of FEATURE_REGISTRY) {
        if (f.requiresConfirmationToEnable) {
          toggles[f.id] = false; // 批量方案绝不跳过高风险/合规二次确认
        } else if (scheme === "light") {
          toggles[f.id] = ["overview.clientMonitor", "matches.center", "guides.encyclopedia"].includes(f.id);
        } else if (scheme === "balanced") {
          toggles[f.id] = f.defaultEnabled;
        } else {
          toggles[f.id] = !f.requiresNetwork && !f.requiresConfirmationToEnable;
        }
      }
      const next = {
        ...s,
        profilePreset: scheme,
        accounts: { ...s.accounts, [s.activeAccountKey]: { ...acc, featureToggles: toggles } },
      };
      persistSnapshot(next);
      return next;
    });
  },

  disableAllFeatures: () => {
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const toggles = Object.fromEntries(FEATURE_REGISTRY.map((f) => [f.id, false]));
      const next = {
        ...s,
        profilePreset: "custom" as ProfilePresetId,
        accounts: { ...s.accounts, [s.activeAccountKey]: { ...acc, featureToggles: toggles } },
      };
      persistSnapshot(next);
      return next;
    });
  },

  resetAllFeatures: () => {
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const next = {
        ...s,
        profilePreset: "balanced" as ProfilePresetId,
        accounts: {
          ...s.accounts,
          [s.activeAccountKey]: { ...acc, featureToggles: { ...DEFAULT_FEATURE_TOGGLES } },
        },
      };
      persistSnapshot(next);
      return next;
    });
  },

  togglePinFeature: (featureId) => {
    set((s) => ({
      pinnedFeatures: s.pinnedFeatures.includes(featureId)
        ? s.pinnedFeatures.filter((id) => id !== featureId)
        : [...s.pinnedFeatures, featureId],
    }));
  },

  updateActiveAccount: (updater) => {
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const next = {
        ...s,
        accounts: { ...s.accounts, [s.activeAccountKey]: updater(acc) },
      };
      persistSnapshot(next);
      return next;
    });
  },

  switchAccount: (accountKey) => {
    set((s) => {
      const existing = s.accounts[accountKey] ?? {
        ...DEFAULT_ACCOUNT_CONFIG,
        accountKey,
        featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
      };
      const next = {
        ...s,
        activeAccountKey: accountKey,
        accounts: { ...s.accounts, [accountKey]: existing },
      };
      persistSnapshot(next);
      return next;
    });
  },

  exportConfigJson: () => {
    const s = get();
    return JSON.stringify(
      {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        themeMode: s.themeMode,
        accentHex: s.accentHex,
        glassOpacity: s.glassOpacity,
        activeAccountKey: s.activeAccountKey,
        account: s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG,
      },
      null,
      2,
    );
  },

  importConfigJson: (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || parsed.schemaVersion !== 1 || !parsed.account) {
        return { ok: false, message: "配置 Schema 版本不匹配或缺少 account 字段" };
      }
      const safeToggles: Record<string, boolean> = { ...DEFAULT_FEATURE_TOGGLES };
      const incomingToggles = parsed.account.featureToggles ?? {};
      for (const f of FEATURE_REGISTRY) {
        if (typeof incomingToggles[f.id] === "boolean") {
          // 需二次确认的功能导入时强制保持关闭，需用户手动作出授权
          safeToggles[f.id] = f.requiresConfirmationToEnable ? false : incomingToggles[f.id];
        }
      }
      set((s) => {
        const key = typeof parsed.activeAccountKey === "string" ? parsed.activeAccountKey : s.activeAccountKey;
        const nextAcc: AccountProfileConfig = {
          ...DEFAULT_ACCOUNT_CONFIG,
          ...parsed.account,
          accountKey: key,
          featureToggles: safeToggles,
        };
        const next = {
          ...s,
          themeMode: parsed.themeMode === "dark" || parsed.themeMode === "system" ? parsed.themeMode : "light",
          activeAccountKey: key,
          accounts: { ...s.accounts, [key]: nextAcc },
        };
        persistSnapshot(next);
        return next;
      });
      return { ok: true, message: "已校验并导入配置（高风险自动项保持关闭）" };
    } catch {
      return { ok: false, message: "JSON 格式无效，已忽略导入" };
    }
  },

  setCloseBehavior: (closeBehavior) =>
    set((s) => {
      const next = { ...s, closeBehavior };
      persistSnapshot(next);
      return next;
    }),

  setAlwaysOnTop: (alwaysOnTop) => {
    void desktopBridge.windowControl("setAlwaysOnTop", alwaysOnTop);
    set((s) => {
      const next = { ...s, alwaysOnTop };
      persistSnapshot(next);
      return next;
    });
  },

  setCustomClientPath: (customClientPath) => {
    set((s) => {
      const next = { ...s, customClientPath };
      persistSnapshot(next);
      return next;
    });
  },

  refreshClientStatus: async () => {
    const snap = await desktopBridge.getClientStatus(get().customClientPath);
    set({ clientStatus: snap });
  },

  setPreviewPhase: async (phase) => {
    const snap = await desktopBridge.simulatePreviewPhase(phase);
    set({ clientStatus: snap });
  },

  refreshMatches: async () => {
    const res = await desktopBridge.getCachedMatches(get().devPreviewMatchesEnabled);
    set({ cachedMatches: res.matches, isMatchesSandboxSample: res.isSandboxSample });
  },

  refreshPerformance: async () => {
    const perfSnapshot = await desktopBridge.samplePerformance();
    set({ perfSnapshot });
  },

  addOptimizationTx: (tx) =>
    set((s) => ({ optimizationTxs: [tx, ...s.optimizationTxs] })),

  markTxRestored: (id) =>
    set((s) => ({
      optimizationTxs: s.optimizationTxs.map((t) => (t.id === id ? { ...t, status: "restored" } : t)),
    })),

  setHostContext: (hostContext) => set({ hostContext }),

  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => get().dismissToast(id), 4200);
    }
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function getActiveAccount(state: AppState): AccountProfileConfig {
  return state.accounts[state.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
}
