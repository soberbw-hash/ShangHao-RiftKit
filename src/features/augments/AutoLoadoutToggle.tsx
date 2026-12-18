import { Switch } from "@/design-system/components";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

/** 悬浮窗/快捷区共用：滑块开关，与主界面「自动化 → 导入全部装备与符文」双向实时同步 */
export function AutoLoadoutToggle() {
  const enabled = useAppStore((s) => getActiveAccount(s).prophetConfig.autoApplyLoadout);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const change = (next: boolean) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, autoApplyLoadout: next },
    }));
    pushToast({
      tone: next ? "success" : "info",
      title: next ? "已开启导入全部装备与符文" : "已关闭导入全部装备与符文",
      detail: next ? "选人选中或锁定英雄后自动导入全部流派配装与主推符文" : undefined,
    });
  };

  return (
    <div className="flex items-center justify-between gap-2 px-1 text-[12px] text-[var(--sg-ink-1)]">
      <span className="min-w-0 truncate font-medium">导入全部装备与符文</span>
      <Switch checked={enabled} onChange={change} ariaLabel="导入全部装备与符文" />
    </div>
  );
}
