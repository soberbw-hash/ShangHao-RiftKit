import type { StateCreator } from "zustand";
import { setFeatureEnabled, setFeaturesEnabled } from "@/features/registry/featureState";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { DEFAULT_HORSE_TIERS } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { CONFIG_KEYS, isApplyingRemoteConfig, saveConfig } from "@/services/configStore";
import type { HorseTierRule } from "@/types/domain";
import type { AppState } from "@/stores/appStore";

export type ProfilePresetId = "light" | "balanced" | "rich" | "custom";

/** AI 复盘配置：按账号隔离，密钥单独存系统安全存储 */
interface AiReviewConfig {
  endpoint: string;
  model: string;
  /** 用户已确认上传范围（每次生成仍需确认，这里只记默认值） */
  consentAccepted: boolean;
}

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
  /** 播报里是否带「本局英雄」。默认不带：英雄名紧挨数据会被读成该英雄的胜率 */
  includeSlotChampion: boolean;
  autoOpenOverview: boolean;
  sendTierIds: string[];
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
  /** AI 复盘配置（endpoint / 模型名）；空值表示还没配置 */
  aiReview: AiReviewConfig;
}

const DEFAULT_FEATURE_TOGGLES: Record<string, boolean> = Object.fromEntries(
  FEATURE_REGISTRY.map((f) => [f.id, f.defaultEnabled]),
);

/**
 * 首次启动的默认值（产品定义，由 tests/contracts.test.ts 守着）：
 * - 只读 / 无需替玩家做选择的：默认开启（接受对局、查询队友段位、战报附带自身标签、自动播报、进对局唤醒）
 * - 会替玩家做选择的：默认关闭，必须手动开（自动预选/锁定、自动禁选、大乱斗替补秒抢）
 */
const DEFAULT_PROPHET_CONFIG: ProphetOptionsConfig = {
  autoAccept: true,
  autoPick: false,
  autoPickChampionId: 103,
  autoPickPriorityIds: [103, 777, 145],
  autoBan: false,
  autoBanChampionId: 777,
  autoBanPriorityIds: [777, 157, 238],
  autoSendLobbyMsg: true,
  includeSelfHorse: true,
  includeSlotChampion: false,
  autoOpenOverview: true,
  sendTierIds: ["tongtian", "xiaodai", "shang", "zhong"],
  aramWishlist: [103, 145, 222, 81],
  aramAutoGrab: false,
  aramSwapDelayMs: 350,
  rankLookupEnabled: true,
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
  // 默认给 DeepSeek：地址与模型名都填好，用户只需要贴一个 Key
  aiReview: {
    endpoint: "https://api.deepseek.com/v1/chat/completions",
    model: "deepseek-chat",
    consentAccepted: false,
  },
};

const DEFAULT_AI_REVIEW: AiReviewConfig = {
  endpoint: "http://127.0.0.1:11434/v1/chat/completions",
  model: "",
  consentAccepted: false,
};

export function normalizeAccount(raw: Partial<AccountProfileConfig> | undefined, key: string): AccountProfileConfig {
  return {
    ...DEFAULT_ACCOUNT_CONFIG,
    ...(raw ?? {}),
    accountKey: key,
    featureToggles: { ...DEFAULT_FEATURE_TOGGLES, ...(raw?.featureToggles ?? {}) },
    horseTiers: raw?.horseTiers?.length === 6 ? raw.horseTiers : DEFAULT_HORSE_TIERS,
    prophetConfig: { ...DEFAULT_PROPHET_CONFIG, ...(raw?.prophetConfig ?? {}) },
    // 老配置没有 aiReview，补默认值而不是留 undefined
    aiReview: { ...DEFAULT_AI_REVIEW, ...(raw?.aiReview ?? {}) },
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
}

/** 把账号里的自动化配置推给 Rust。任何改动开关的路径都必须经过它，否则 UI 与后端会脱节 */
function syncRules(account: AccountProfileConfig) {
  void desktopBridge.syncAutomationRules({
    autoAccept: account.prophetConfig.autoAccept,
    autoChatEnabled: account.prophetConfig.autoSendLobbyMsg,
    autoPick: account.prophetConfig.autoPick,
    autoBan: account.prophetConfig.autoBan,
    pickCandidates: account.prophetConfig.autoPickPriorityIds,
    banCandidates: account.prophetConfig.autoBanPriorityIds,
    aramWishlist: account.prophetConfig.aramWishlist,
    aramAutoGrab: account.prophetConfig.aramAutoGrab,
    aramSwapDelayMs: account.prophetConfig.aramSwapDelayMs,
    scoutRankLookup: Boolean(
      account.prophetConfig.rankLookupEnabled || account.prophetConfig.autoSendLobbyMsg,
    ),
  });
}

export const createAutomationSlice = (
  initial: {
    profilePreset: ProfilePresetId;
    activeAccountKey: string;
    accounts: Record<string, AccountProfileConfig>;
    pinnedFeatures?: string[];
  },
  persist: (state: AppState) => void,
): StateCreator<AppState, [], [], AutomationSlice> => (set) => ({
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
      // 由 prophetConfig 驱动的功能会写进真实配置，而不是只改 UI 开关
      const updated = setFeatureEnabled(acc, featureId, nextValue);
      const next: AppState = {
        ...s,
        profilePreset: "custom",
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persist(next);
      syncRules(updated);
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
      const updated = setFeaturesEnabled(acc, toggles);
      const next: AppState = {
        ...s,
        profilePreset: scheme,
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persist(next);
      syncRules(updated);
      return next;
    }),

  disableAllFeatures: () =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      // 「全部关闭」必须让后端真正停下来：自动化项会被写成 false 并推给 Rust
      const toggles = Object.fromEntries(FEATURE_REGISTRY.map((f) => [f.id, false]));
      const updated = setFeaturesEnabled(acc, toggles);
      const next: AppState = {
        ...s,
        profilePreset: "custom",
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persist(next);
      syncRules(updated);
      return next;
    }),

  resetAllFeatures: () =>
    set((s) => {
      const acc = s.accounts[s.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
      const updated = setFeaturesEnabled(
        { ...acc, featureToggles: { ...acc.featureToggles } },
        { ...DEFAULT_FEATURE_TOGGLES },
      );
      const next: AppState = {
        ...s,
        profilePreset: "balanced",
        accounts: { ...s.accounts, [s.activeAccountKey]: updated },
      };
      persist(next);
      syncRules(updated);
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
        autoChatEnabled: updated.prophetConfig.autoSendLobbyMsg,
        autoPick: updated.prophetConfig.autoPick,
        autoBan: updated.prophetConfig.autoBan,
        pickCandidates: updated.prophetConfig.autoPickPriorityIds,
        banCandidates: updated.prophetConfig.autoBanPriorityIds,
        aramWishlist: updated.prophetConfig.aramWishlist,
        aramAutoGrab: updated.prophetConfig.aramAutoGrab,
        aramSwapDelayMs: updated.prophetConfig.aramSwapDelayMs,
        scoutRankLookup: Boolean(
          updated.prophetConfig.rankLookupEnabled || updated.prophetConfig.autoSendLobbyMsg,
        ),
      });
      // 业务配置进 Rust 真源：悬浮窗与主窗口不会再各用一份
      if (!isApplyingRemoteConfig()) {
        void saveConfig(CONFIG_KEYS.accounts, {
          activeAccountKey: next.activeAccountKey,
          accounts: next.accounts,
        });
      }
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
      if (!isApplyingRemoteConfig()) {
        void saveConfig(CONFIG_KEYS.accounts, {
          activeAccountKey: next.activeAccountKey,
          accounts: next.accounts,
        });
      }
      return next;
    }),

});
