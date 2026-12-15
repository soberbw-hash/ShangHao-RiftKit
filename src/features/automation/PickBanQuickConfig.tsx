import { InfoHint, Switch } from "@/design-system/components";
import { ChampionPicker } from "@/components/ChampionPicker";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const PickBanQuickConfig = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const cfg = account.prophetConfig;
  const setSlot = (ban: boolean, index: number, id: number) => {
    const ids = [...(ban ? cfg.autoBanPriorityIds : cfg.autoPickPriorityIds)];
    ids[index] = id;
    const next = [...new Set(ids.filter((x) => x > 0))];
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        ...(ban ? { autoBanChampionId: next[0] ?? 0, autoBanPriorityIds: next }
          : { autoPickChampionId: next[0] ?? 0, autoPickPriorityIds: next }),
      },
    }));
  };

  const toggleBool = (key: "autoPick" | "autoBan", next: boolean, label: string) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, [key]: next },
    }));
    pushToast({ tone: next ? "success" : "info", title: `${label}已${next ? "开启" : "关闭"}` });
  };

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {/* 自动选人：首选 + 备选 */}
      <div className="space-y-2.5 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
            <span>自动选人锁定</span>
            <InfoHint text="进入你的选人回合时，随机延迟 0.4s–0.95s 锁定首选英雄；若首选被选或被禁，自动顺延备选英雄。" />
          </div>
          <Switch
            checked={cfg.autoPick}
            onChange={(v) => toggleBool("autoPick", v, "自动选人")}
            ariaLabel="是否开启自动选人"
          />
        </div>

        <div className="grid min-w-0 gap-1.5">
          {["首选", "备选", "第三顺位"].map((label, index) => (
            <div key={label} className="grid min-w-0 grid-cols-[52px_minmax(0,1fr)] items-center gap-1">
              <span className="text-[11px] text-[var(--sg-ink-2)]">{label}</span>
              <ChampionPicker
                ariaLabel={"自动选人" + label + "英雄"}
                value={cfg.autoPickPriorityIds[index] ?? 0}
                onChange={(id) => setSlot(false, index, id)}
                className="h-8 text-[12px]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 自动禁人：首选 + 备选（避让队友） */}
      <div className="space-y-2.5 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
            <span>自动禁选<span className="hidden lg:inline">（避让队友）</span></span>
            <InfoHint text="进入你的禁用回合时，随机延迟 0.35s–0.95s 禁用目标；若首选已被队友预选则改用备选或跳过，绝不误 Ban。" />
          </div>
          <Switch
            checked={cfg.autoBan}
            onChange={(v) => toggleBool("autoBan", v, "自动禁选")}
            ariaLabel="是否开启自动禁选"
          />
        </div>

        <div className="grid min-w-0 gap-1.5">
          {["首选", "备选", "第三顺位"].map((label, index) => (
            <div key={label} className="grid min-w-0 grid-cols-[52px_minmax(0,1fr)] items-center gap-1">
              <span className="text-[11px] text-[var(--sg-ink-2)]">{label}</span>
              <ChampionPicker
                ariaLabel={"自动禁用" + label + "英雄"}
                value={cfg.autoBanPriorityIds[index] ?? 0}
                onChange={(id) => setSlot(true, index, id)}
                className="h-8 text-[12px]"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
