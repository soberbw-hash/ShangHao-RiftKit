import type { StateCreator } from "zustand";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { DEFAULT_HORSE_TIERS } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import type { HorseTierRule } from "@/types/domain";
import type { AppState } from "@/stores/appStore";

export type ProfilePresetId = "light" | "balanced" | "rich" | "custom";

export interface ProphetOptionsConfig {
  autoAccept: boolean;
  autoPick: boolean;
  autoPickChampionId: number;
  autoPickPriorityIds: number[];
  autoBan: boolean;
  autoBanChampionId: number;
  autoBanPriorityIds: number[];
  autoSendLobbyMsg: boolean;
  includeSelfHorse: boolean;
  autoOpenOverview: boolean;
  sendTierIds: string[];
  flashKey: "D" | "F";
  aramWishlist: number[];
  aramAutoGrab: boolean;
  aramSwapDelayMs: number;
  /** 是否允许向客户端查询队友段位；关闭时后端不会请求 /lol-ranked/v1/ranked-stats */
  rankLookupEnabled: boolean;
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

export const DEFAULT_FEATURE_TOGGLES: Record<string, boolean> = Object.fromEntries(
  FEATURE_REGISTRY.map((f) => [f.id, f.defaultEnabled]),
);

export const DEFAULT_PROPHET_CONFIG: ProphetOptionsConfig = {
  autoAccept: false,
  autoPick: false,
  autoPickChampionId: 103,
  autoPickPriorityIds: [103, 777, 145],
  autoBan: false,
  autoBanChampionId: 777,
  autoBanPriorityIds: [777, 157, 238],
  autoSendLobbyMsg: false,
  includeSelfHorse: false,
  autoOpenOverview: true,
  sendTierIds: ["tongtian", "xiaodai", "shang", "zhong"],
  flashKey: "F",
  aramWishlist: [103, 145, 222, 81],
  aramAutoGrab: false,
  aramSwapDelayMs: 350,
  rankLookupEnabled: false,
};

export const DEFAULT_ACCOUNT_CONFIG: AccountProfileConfig = {
  accountKey: "default-standalone",
  region: "HN1",
  featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
  horseTiers: DEFAULT_HORSE_TIERS,
  prophetConfig: { ...DEFAULT_PROPHET_CONFIG },
  favoriteChampions: [],
  wishlistSkins: ["103001", "64001"],
  favoriteAugments: ["aug-mystic-punch", "aug-jeweled-gauntlet"],
  quickMessages: [
    "这把稳住前期发育，6 级打小龙团。",
    "大家看下阵容，缺前排开团我补坦辅。",
    "对局结束辛苦啦，先去喝口水再开。",
  ],
  playerNotes: {},
  lanePresets: {
    TOP: { primary: [122], backup: [777], bans: [122] },
    JUNGLE: { primary: [64], backup: [122], bans: [64] },
    MID: { primary: [103, 777], backup: [145], bans: [777] },
    ADC: { primary: [145, 222], backup: [103], bans: [222] },
    SUPPORT: { primary: [412, 117], backup: [412], bans: [412] },
  },
};

export function normalizeAccount(raw: Partial<AccountProfileConfig> | undefined, key: string): AccountProfileConfig {
  return {
    ...DEFAULT_ACCOUNT_CONFIG,
    ...(raw ?? {}),
    accountKey: key,
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES, ...(raw?.featureToggles ?? {}) },
    horseTiers: raw?.horseTiers?.length === 6 ? raw.horseTiers : DEFAULT_HORSE_TIERS,
    prophetConfig: { ...DEFAULT_PROPHET_CONFIG, ...(raw?.prophetConfig ?? {}) },
  };
}

export interface AutomationSlice {
  profilePreset: ProfilePresetId;
  activeAccountKey: string;
  accounts: Record<string, AccountProfileConfig>;
  pinnedFeatures: string[];
  toggleFeature: (featureId: string, nextValue: boolean) => void;
  applyPresetScheme: (scheme: "light" | "balanced" | "rich") => void;
  disableAllFeatures: () => void;
  resetAllFeatures: () => void;
  togglePinFeature: (featureId: string) => void;
  updateActiveAccount: (updater: (acc: AccountProfileConfig) => AccountProfileConfig) => void;
  switchAccount: (accountKey: string) => void;
  exportConfigJson: () => string;
  importConfigJson: (raw: string) => { ok: boolean; message: string };
}

export const createAutomationSlice = (
  initial: {
    profilePreset: ProfilePresetId;
    activeAccountKey: string;
    accounts: Record<string, AccountProfileConfig>;
    pinnedFeatures?: string[];
  },
  persist: (state: AppState) => void,
): StateCreator<AppState, [], [], AutomationSlice> => (set, get) => ({
  profilePreset: initial.profilePreset,
  activeAccountKey: initial.activeAccountKey,
  accounts: initial.accounts,
  pinnedFeatures: initial.pinnedFeatures ?? [
    "prophet.panel",
    "matches.center",
    "guides.encyclopedia",
    "auto.matchNotify",
  ],

  toggleFeature: (featureId, nextValue) =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const updated: AccountProfileConfig = {
        ...acc,
        featureToggles: { ...acc.featureToggles, [featureId]: nextValue },
      };
      const next: AppState = {
        ...s,
        profilePreset: "custom",
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persist(next);
      return next;
    }),

  applyPresetScheme: (scheme) =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const toggles: Record<string, boolean> = {};
      for (const f of FEATURE_REGISTRY) {
        if (f.requiresConfirmationToEnable) {
          toggles[f.id] = false;
        } else if (scheme === "light") {
          toggles[f.id] = ["overview.clientMonitor", "matches.center", "guides.encyclopedia"].includes(f.id);
        } else if (scheme === "balanced") {
          toggles[f.id] = f.defaultEnabled;
        } else {
          toggles[f.id] = !f.requiresNetwork && !f.requiresConfirmationToEnable;
        }
      }
      const next: AppState = {
        ...s,
        profilePreset: scheme,
        accounts: { ...s.accounts, [s.activeAccountKey]: { ...acc, featureToggles: toggles } },
      };
      persist(next);
      return next;
    }),

  disableAllFeatures: () =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const toggles = Object.fromEntries(FEATURE_REGISTRY.map((f) => [f.id, false]));
      const next: AppState = {
        ...s,
        profilePreset: "custom",
        accounts: { ...s.accounts, [s.activeAccountKey]: { ...acc, featureToggles: toggles } },
      };
      persist(next);
      return next;
    }),

  resetAllFeatures: () =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const next: AppState = {
        ...s,
        profilePreset: "balanced",
        accounts: {
          ...s.accounts,
          [s.activeAccountKey]: { ...acc, featureToggles: { ...DEFAULT_FEATURE_TOGGLES } },
        },
      };
      persist(next);
      return next;
    }),

  togglePinFeature: (featureId) =>
    set((s) => {
      // 置顶会影响「功能总览」的排序，属于用户偏好，必须落盘，否则重启就丢
      const pinnedFeatures = s.pinnedFeatures.includes(featureId)
        ? s.pinnedFeatures.filter((id) => id !== featureId)
        : [...s.pinnedFeatures, featureId];
      const next: AppState = { ...s, pinnedFeatures };
      persist(next);
      return { pinnedFeatures };
    }),

  updateActiveAccount: (updater) =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const updated = updater(acc);
      const next: AppState = {
        ...s,
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persist(next);
      void desktopBridge.syncAutomationRules({
        autoAccept: updated.prophetConfig.autoAccept,
        autoPick: updated.prophetConfig.autoPick,
        autoBan: updated.prophetConfig.autoBan,
        pickCandidates: updated.prophetConfig.autoPickPriorityIds,
        banCandidates: updated.prophetConfig.autoBanPriorityIds,
        aramWishlist: updated.prophetConfig.aramWishlist,
        aramAutoGrab: updated.prophetConfig.aramAutoGrab,
        aramSwapDelayMs: updated.prophetConfig.aramSwapDelayMs,
      });
      return next;
    }),

  switchAccount: (accountKey) =>
    set((s) => {
      const existing = s.accounts[accountKey] ?? {
        ...DEFAULT_ACCOUNT_CONFIG,
        accountKey,
        featureToggles: { ...DEFAULT_FEATURE_TOGGLES },
      };
      const next: AppState = {
        ...s,
        activeAccountKey: accountKey,
        accounts: { ...s.accounts, [accountKey]: existing },
      };
      persist(next);
      return next;
    }),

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
        const next: AppState = {
          ...s,
          themeMode: parsed.themeMode === "light" || parsed.themeMode === "system" ? parsed.themeMode : "dark",
          activeAccountKey: key,
          accounts: { ...s.accounts, [key]: nextAcc },
        };
        persist(next);
        return next;
      });
      return { ok: true, message: "已校验并导入配置（高风险自动项保持关闭）" };
    } catch {
      return { ok: false, message: "JSON 格式无效，已忽略导入" };
    }
  },
});
