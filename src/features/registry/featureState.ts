import type { AccountProfileConfig } from "@/stores/appStore";

/**
 * 功能开关的唯一判定入口。
 *
 * 背景：v0.3.0 里「功能总览」的开关存在 `featureToggles`，而真正驱动后端的是
 * `prophetConfig`。两处各存一份，于是「全部关闭」只把 UI 开关关掉，Rust 侧
 * 仍在自动接受/自动选人。这里把两者合并成一条路径：
 *
 * - 由 prophetConfig 驱动的功能，读写都直接落到 prophetConfig（唯一真源）
 * - 纯展示/其它功能，仍走 featureToggles
 *
 * 任何 UI 都不要直接读 `account.featureToggles[id]`，一律经过本模块。
 */
interface ProphetBacked {
  /** 从账号配置解析当前是否启用 */
  get: (account: AccountProfileConfig) => boolean;
  /** 写回启用状态，返回新的账号配置 */
  set: (account: AccountProfileConfig, value: boolean) => AccountProfileConfig;
}

const patchProphet = (
  account: AccountProfileConfig,
  patch: Partial<AccountProfileConfig["prophetConfig"]>,
): AccountProfileConfig => ({
  ...account,
  prophetConfig: { ...account.prophetConfig, ...patch },
});

export const PROPHET_BACKED_FEATURES: Record<string, ProphetBacked> = {
  "auto.accept": {
    get: (a) => Boolean(a.prophetConfig.autoAccept),
    set: (a, v) => patchProphet(a, { autoAccept: v }),
  },
  "auto.pickBan": {
    get: (a) => Boolean(a.prophetConfig.autoPick) || Boolean(a.prophetConfig.autoBan),
    set: (a, v) => patchProphet(a, { autoPick: v, autoBan: v }),
  },
  "auto.aramGrab": {
    get: (a) => Boolean(a.prophetConfig.aramAutoGrab),
    set: (a, v) => patchProphet(a, { aramAutoGrab: v }),
  },
  "auto.sendReport": {
    get: (a) => Boolean(a.prophetConfig.autoSendLobbyMsg),
    set: (a, v) => patchProphet(a, { autoSendLobbyMsg: v }),
  },
};

/** 该功能是否真的处于启用状态（不做客户端可用性判断） */
export function isFeatureEnabled(account: AccountProfileConfig, featureId: string): boolean {
  const backed = PROPHET_BACKED_FEATURES[featureId];
  if (backed) return backed.get(account);
  return Boolean(account.featureToggles[featureId]);
}

/** 写入启用状态；prophetConfig 驱动的功能会同时落到真实配置 */
export function setFeatureEnabled(
  account: AccountProfileConfig,
  featureId: string,
  value: boolean,
): AccountProfileConfig {
  const backed = PROPHET_BACKED_FEATURES[featureId];
  if (backed) return backed.set(account, value);
  return {
    ...account,
    featureToggles: { ...account.featureToggles, [featureId]: value },
  };
}

/** 把一批开关一次性写入（全部关闭 / 套用预设 / 恢复默认） */
export function setFeaturesEnabled(
  account: AccountProfileConfig,
  entries: Record<string, boolean>,
): AccountProfileConfig {
  return Object.entries(entries).reduce(
    (acc, [id, value]) => setFeatureEnabled(acc, id, value),
    account,
  );
}
