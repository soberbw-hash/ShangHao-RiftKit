import { create } from "zustand";
import type { ThemeMode } from "@/design-system/tokens";
import {
  createAutomationSlice,
  DEFAULT_ACCOUNT_CONFIG,
  normalizeAccount,
  type AccountProfileConfig,
  type AutomationSlice,
  type ProfilePresetId,
  type ProphetOptionsConfig,
} from "@/stores/slices/automationSlice";
import { createLcuSlice, type ClientAvailability, type LcuSlice } from "@/stores/slices/lcuSlice";
import { createScoutSlice, type ScoutSlice } from "@/stores/slices/scoutSlice";
import { createSquadSlice, type SquadSlice } from "@/stores/slices/squadSlice";
import { createUiSlice, type CloseBehavior, type UiSlice } from "@/stores/slices/uiSlice";

export type { CloseBehavior, ProfilePresetId, AccountProfileConfig, ProphetOptionsConfig, ClientAvailability };

export type PrimaryNavId =
  | "prophet"
  | "autoRules"
  | "records"
  | "library"
  | "client"
  | "settings";

export type RecordsTabId = "matches" | "aiCoach";
export type GuidesModeTabId = "rift" | "aram" | "arena";
/** 客户端工作区的子标签 */
export type ClientTabId = "hostLink" | "collection" | "tools";
export type SettingsTabId = "general" | "personalization" | "featureManager" | "about";

export type AppState = UiSlice & LcuSlice & AutomationSlice & ScoutSlice & SquadSlice;

const STORAGE_KEY = "shanghao-lol-config-v1";
/** 用户是否在设置里明确选过关闭行为；没选过就按「直接退出」处理 */
const CLOSE_BEHAVIOR_EXPLICIT_KEY = "shanghao-close-behavior-explicit";

function readCloseBehavior(parsed: Record<string, unknown> | null): CloseBehavior {
  try {
    const explicit = localStorage.getItem(CLOSE_BEHAVIOR_EXPLICIT_KEY) === "1";
    if (explicit && parsed?.closeBehavior === "minimize-to-tray") {
      return "minimize-to-tray";
    }
  } catch {
    // 读不到就按默认处理
  }
  // 默认：点关闭按钮直接退出，避免「点了 X 却还活着」的困惑
  return "exit";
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
  pinnedFeatures: string[];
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
        // 旧版本把 [阿狸, 盲僧, 卡莎] 当作默认收藏写进了配置，
        // 用户从未收藏过却显示三颗星；读到这组默认值时清空（只清完全一致的，保留真实收藏）
        const LEGACY_DEFAULT_FAV = [103, 64, 145];
        for (const acc of Object.values(normalizedAccounts)) {
          if (
            Array.isArray(acc.favoriteChampions) &&
            acc.favoriteChampions.length === LEGACY_DEFAULT_FAV.length &&
            LEGACY_DEFAULT_FAV.every((id) => acc.favoriteChampions.includes(id))
          ) {
            acc.favoriteChampions = [];
          }
        }

        const activeKey = parsed.activeAccountKey ?? "default-standalone";
        if (!normalizedAccounts[activeKey]) {
          normalizedAccounts[activeKey] = normalizeAccount(undefined, activeKey);
        }
        return {
          themeMode: parsed.themeMode ?? "dark",
          accentHex: parsed.accentHex ?? "#4da3ff",
          glassOpacity: parsed.glassOpacity ?? 90,
          minimalMode: true,
          wallpaperUrl: "",
          wallpaperKind: "none",
          particlesEnabled: Boolean(parsed.particlesEnabled),
          entertainmentRank: parsed.entertainmentRank ?? "冰蓝领航员",
          nicknameGlow: true,
          closeBehavior: readCloseBehavior(parsed),
          alwaysOnTop: Boolean(parsed.alwaysOnTop),
          customClientPath: parsed.customClientPath ?? "",
          activeAccountKey: activeKey,
          accounts: normalizedAccounts,
          profilePreset: parsed.profilePreset ?? "balanced",
          pinnedFeatures: Array.isArray(parsed.pinnedFeatures) ? parsed.pinnedFeatures : [],
        };
      }
    }
  } catch {
    // 损坏本地缓存回退默认
  }
  return {
    themeMode: "dark",
    accentHex: "#4da3ff",
    glassOpacity: 90,
    minimalMode: true,
    wallpaperUrl: "",
    wallpaperKind: "none",
    particlesEnabled: false,
    entertainmentRank: "冰蓝领航员",
    nicknameGlow: true,
    closeBehavior: "exit",
    alwaysOnTop: false,
    customClientPath: "",
    activeAccountKey: "default-standalone",
    accounts: { "default-standalone": DEFAULT_ACCOUNT_CONFIG },
    profilePreset: "balanced",
    pinnedFeatures: [],
  };
}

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
        pinnedFeatures: state.pinnedFeatures,
      }),
    );
  } catch {
    // ignore storage quota
  }
}

const init = loadInitialPersisted();

export const useAppStore = create<AppState>()((...a) => ({
  ...createUiSlice(init, persistSnapshot)(...a),
  ...createLcuSlice(init.customClientPath, persistSnapshot)(...a),
  ...createAutomationSlice(init, persistSnapshot)(...a),
  ...createScoutSlice()(...a),
  ...createSquadSlice()(...a),
}));

export function getActiveAccount(state: AppState): AccountProfileConfig {
  return state.accounts[state.activeAccountKey] ?? DEFAULT_ACCOUNT_CONFIG;
}
