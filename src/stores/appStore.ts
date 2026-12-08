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
  | "overview"
  | "prophet"
  | "records"
  | "guides"
  | "toolbox"
  | "settings";

export type RecordsTabId = "matches" | "squadArchive" | "blacklist";
export type GuidesModeTabId = "rift" | "aram" | "arena";
export type ToolboxTabId =
  | "automation"
  | "aiCoach"
  | "performance"
  | "tools"
  | "hostLink"
  | "collection"
  | "funTraining";
export type SettingsTabId = "general" | "personalization" | "featureManager" | "about";

export type AppState = UiSlice & LcuSlice & AutomationSlice & ScoutSlice & SquadSlice;

const STORAGE_KEY = "shanghao-lol-config-v1";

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
          themeMode: parsed.themeMode ?? "dark",
          accentHex: parsed.accentHex ?? "#4da3ff",
          glassOpacity: parsed.glassOpacity ?? 90,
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
    closeBehavior: "minimize-to-tray",
    alwaysOnTop: false,
    customClientPath: "",
    activeAccountKey: "default-standalone",
    accounts: { "default-standalone": DEFAULT_ACCOUNT_CONFIG },
    profilePreset: "balanced",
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
