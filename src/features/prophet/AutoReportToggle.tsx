import { getActiveAccount, useAppStore } from "@/stores/appStore";

export function AutoReportToggle({ compact = false }: { compact?: boolean }) {
  const account = useAppStore(getActiveAccount);
  return (<label className="flex cursor-pointer items-center gap-1.5 px-1 text-[11px] text-[var(--sg-ink-1)]" title="进入英雄选择后，自动把上面这份队内战报发到选人聊天室（每局一次）；连接上号后同一频道同一局只会由一个人发送，不会重复刷屏">
    <input type="checkbox" className="accent-[var(--sg-blue)]" checked={account.prophetConfig.autoSendLobbyMsg}
      onChange={(e) => {
        const enabled = e.currentTarget.checked;
        useAppStore.getState().updateActiveAccount((a) => ({ ...a, prophetConfig: { ...a.prophetConfig,
          autoSendLobbyMsg: enabled, rankLookupEnabled: enabled || a.prophetConfig.rankLookupEnabled } }));
      }} />
    选人时自动发战报
    {!compact && <span className="ml-auto text-[var(--sg-ink-2)]" title="仅英雄选择阶段生效">{account.prophetConfig.autoSendLobbyMsg ? "每局一次" : "仅手动"}</span>}
  </label>);
}
