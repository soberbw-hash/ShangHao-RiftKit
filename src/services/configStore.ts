import { isTauriRuntime, desktopBridge } from "@/services/bridge";

/**
 * 跨窗口配置真源。
 *
 * 规则：
 * - Rust/SQLite 是唯一真源，localStorage 只作启动缓存；
 * - 写入走 `save_app_config`，后端顺手广播 `riftkit://config`；
 * - 收到广播时把「正在应用远端值」标记置位，避免回环写入。
 */

const THEME_KEY = "theme";
const ACCOUNTS_KEY = "accounts";
const OVERLAY_KEY = "overlay";

export interface ThemeConfigPayload {
  themeMode: string;
  accentHex: string;
  glassOpacity: number;
}

export interface AccountsConfigPayload {
  activeAccountKey: string;
  accounts: unknown;
}

/** 正在应用远端值：此时不触发回写 */
let applyingRemote = false;

/** 给 store 层用：判断当前是否处在「远端应用」阶段 */
export function isApplyingRemoteConfig(): boolean {
  return applyingRemote;
}

export async function loadConfig<T>(key: string): Promise<T | null> {
  if (!isTauriRuntime()) {
    // 浏览器预览没有 Rust：用 localStorage 兜底，行为与桌面端保持一致
    try {
      const raw = localStorage.getItem(`cfg:${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  try {
    return await desktopBridge.loadAppConfig<T>(key);
  } catch {
    return null;
  }
}

export async function saveConfig(key: string, value: unknown): Promise<void> {
  if (applyingRemote) return;
  if (!isTauriRuntime()) {
    try {
      localStorage.setItem(`cfg:${key}`, JSON.stringify(value));
    } catch {
      // 存储不可用时忽略
    }
    return;
  }
  try {
    await desktopBridge.saveAppConfig(key, value);
  } catch {
    // 持久化失败不阻塞界面：下次改动会重试
  }
}

type ConfigListener = (key: string, value: unknown) => void;

export async function onConfigChange(listener: ConfigListener): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  return desktopBridge.onAppConfig((payload) => {
    // 广播会回到自己：标记期间忽略，防止「应用远端 → 再写回 → 再广播」的死循环
    applyingRemote = true;
    try {
      listener(payload.key, payload.value);
    } finally {
      // 同步处理器执行完就解除；异步副作用不在这里负责
      window.setTimeout(() => {
        applyingRemote = false;
      }, 0);
    }
  });
}

export const CONFIG_KEYS = {
  theme: THEME_KEY,
  accounts: ACCOUNTS_KEY,
  overlay: OVERLAY_KEY,
} as const;
