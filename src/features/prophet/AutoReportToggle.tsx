import { getActiveAccount, useAppStore } from "@/stores/appStore";

export function AutoReportToggle({ compact = false }: { compact?: boolean }) {
  const account = useAppStore(getActiveAccount);
  return (<label className="flex cursor-pointer items-center gap-1.5 px-1 text-[11px] text-[var(--sg-ink-1)]">
    <input type="checkbox" className="accent-[var(--sg-blue)]" checked={account.prophetConfig.autoSendLobbyMsg}
      onChange={(e) => {
        const enabled = e.currentTarget.checked;
        useAppStore.getState().updateActiveAccount((a) => ({ ...a, prophetConfig: { ...a.prophetConfig,
          autoSendLobbyMsg: enabled, rankLookupEnabled: enabled || a.prophetConfig.rankLookupEnabled } }));
      }} />
    {account.prophetConfig.lobbyGreeting?.trim() ? "自动发送自定义消息" : "自动发送队内战报"}
    {!compact && <span className="ml-auto text-[var(--sg-ink-2)]">{account.prophetConfig.autoSendLobbyMsg ? "每局一次" : "仅手动"}</span>}
  </label>);
}
