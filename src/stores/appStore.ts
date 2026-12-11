import { create } from "zustand";
import { DEFAULT_ACCENT_HEX, LEGACY_ACCENT_HEX, type ThemeMode } from "@/design-system/tokens";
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

/** 一级导航：对局 / 战绩 / 攻略 / 自动化 + 设置（设置固定在底部） */
export type PrimaryNavId = "prophet" | "records" | "library" | "autoRules" | "settings";

export type RecordsTabId = "matches" | "players" | "analysis" | "squad";
/** 攻略：英雄 / 装备 / 符文 / 海克斯 */
export type GuidesTabId = "heroes" | "items" | "runes" | "augments";
export type SettingsTabId = "general" | "connection" | "appearance" | "host" | "data" | "about";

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

/**
 * 已执行的配置迁移标记。
 * 迁移必须是幂等的、只跑一次——不能每次启动都去「纠正」用户数据。
 */
let appliedMigrations: Record<string, boolean> = {};

const MIGRATION_FAVORITE_CLEANUP = "favoriteDefaultCleanupV1";

/** 把迁移标记写回磁盘配置（与主快照共用同一份 JSON） */
function persistMigrations(migrations: Record<string, boolean>) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed.migrations = migrations;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // 存储不可用时忽略：下一次成功持久化会补上
  }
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
        // 旧版本把 [阿狸, 盲僧, 卡莎] 当作默认收藏写进了配置。这是一次性迁移：
        // 只清空「完全等于旧默认值」的那一组，已执行过就跳过，绝不每次启动都动用户数据。
        const migrations: Record<string, boolean> = {
          ...(parsed.migrations && typeof parsed.migrations === "object" ? parsed.migrations : {}),
        };
        if (!migrations[MIGRATION_FAVORITE_CLEANUP]) {
          const LEGACY_DEFAULT_FAV = [103, 64, 145];
          for (const acc of Object.values(normalizedAccounts)) {
            const fav = acc.favoriteChampions;
            if (
              Array.isArray(fav) &&
              fav.length === LEGACY_DEFAULT_FAV.length &&
              LEGACY_DEFAULT_FAV.every((id) => fav.includes(id))
            ) {
              acc.favoriteChampions = [];
            }
          }
          migrations[MIGRATION_FAVORITE_CLEANUP] = true;
          persistMigrations(migrations);
        }
        appliedMigrations = migrations;

        const activeKey = parsed.activeAccountKey ?? "default-standalone";
        if (!normalizedAccounts[activeKey]) {
          normalizedAccounts[activeKey] = normalizeAccount(undefined, activeKey);
        }
        return {
          themeMode: parsed.themeMode ?? "dark",
          // 自定义强调色 / 玻璃透明度 / 壁纸 / 粒子 / 流光已移除：
          // 旧配置一律不再生效，统一回落到设计 Token 的中性默认值
          accentHex: DEFAULT_ACCENT_HEX,
          glassOpacity: 90,
          minimalMode: true,
          wallpaperUrl: "",
          wallpaperKind: "none",
          particlesEnabled: false,
          entertainmentRank: parsed.entertainmentRank ?? "冰蓝领航员",
          nicknameGlow: false,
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
    // 全新安装沿用旧默认值，保持与历史截图/文档一致的观感
    accentHex: LEGACY_ACCENT_HEX,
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
        migrations: appliedMigrations,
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
