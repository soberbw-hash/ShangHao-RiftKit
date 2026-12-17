import { getActiveAccount, useAppStore } from "@/stores/appStore";

/** 悬浮窗/快捷区共用：勾选后与主界面「自动化 → 选定自动导入装备与符文」双向实时同步 */
export function AutoLoadoutToggle({ compact = false }: { compact?: boolean }) {
  const enabled = useAppStore((s) => getActiveAccount(s).prophetConfig.autoApplyLoadout);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <label className="flex cursor-pointer items-center gap-1.5 px-1 text-[11px] text-[var(--sg-ink-1)]">
      <input
        type="checkbox"
        className="accent-[var(--sg-blue)]"
        checked={enabled}
        onChange={(e) => {
          const next = e.currentTarget.checked;
          updateActiveAccount((a) => ({
            ...a,
            prophetConfig: { ...a.prophetConfig, autoApplyLoadout: next },
          }));
          pushToast({
            tone: next ? "success" : "info",
            title: next ? "已开启选定自动导入" : "已关闭选定自动导入",
            detail: next ? "选人选中或锁定英雄后自动导入全流派配装与主推符文" : undefined,
          });
        }}
      />
      <span>选定自动导入全流派与符文</span>
      {!compact && (
        <span className="ml-auto text-[var(--sg-ink-2)]">
          {enabled ? "已开启" : "已关闭"}
        </span>
      )}
    </label>
  );
}
