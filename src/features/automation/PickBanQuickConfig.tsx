import { InfoHint, Select, Switch } from "@/design-system/components";
import { ChampionAvatar } from "@/components/LoLAssets";
import { SELECTABLE_CHAMPIONS } from "@/data/lolAssets";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const PickBanQuickConfig = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const cfg = account.prophetConfig;
  const pickPrimary = cfg.autoPickPriorityIds[0] ?? cfg.autoPickChampionId ?? 103;
  const pickBackup = cfg.autoPickPriorityIds[1] ?? 777;
  const banPrimary = cfg.autoBanPriorityIds[0] ?? cfg.autoBanChampionId ?? 777;
  const banBackup = cfg.autoBanPriorityIds[1] ?? 157;

  const setPickSlot = (slotIndex: 0 | 1, championId: number) => {
    const next: [number, number] = [pickPrimary, pickBackup];
    next[slotIndex] = championId;
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        autoPickChampionId: next[0],
        autoPickPriorityIds: next,
      },
    }));
  };

  const setBanSlot = (slotIndex: 0 | 1, championId: number) => {
    const next: [number, number] = [banPrimary, banBackup];
    next[slotIndex] = championId;
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        autoBanChampionId: next[0],
        autoBanPriorityIds: next,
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
            <span>自动预选/锁定</span>
            <InfoHint text="进入你的选人回合时优先锁定首选英雄；若首选被选或被禁，自动顺延备选英雄。" />
          </div>
          <Switch
            checked={cfg.autoPick}
            onChange={(v) => toggleBool("autoPick", v, "自动选人")}
            ariaLabel="是否开启自动选人"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] text-[var(--sg-ink-2)]">首选英雄</span>
            <div className="flex items-center gap-1.5">
              <ChampionAvatar champRef={pickPrimary} size="sm" />
              <Select
                aria-label="自动选人首选英雄"
                value={String(pickPrimary)}
                onChange={(e) => setPickSlot(0, Number(e.target.value))}
                className="h-8 min-w-0 flex-1 text-[12px]"
              >
                {SELECTABLE_CHAMPIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] text-[var(--sg-ink-2)]">备选英雄</span>
            <div className="flex items-center gap-1.5">
              <ChampionAvatar champRef={pickBackup} size="sm" />
              <Select
                aria-label="自动选人备选英雄"
                value={String(pickBackup)}
                onChange={(e) => setPickSlot(1, Number(e.target.value))}
                className="h-8 min-w-0 flex-1 text-[12px]"
              >
                {SELECTABLE_CHAMPIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          </label>
        </div>
      </div>

      {/* 自动禁人：首选 + 备选（避让队友） */}
      <div className="space-y-2.5 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
            <span>自动禁选（避让队友）</span>
            <InfoHint text="若首选禁用目标已被队友亮出预选，自动改用备选禁用；若队友全预选则跳过绝不误 Ban。" />
          </div>
          <Switch
            checked={cfg.autoBan}
            onChange={(v) => toggleBool("autoBan", v, "自动禁选")}
            ariaLabel="是否开启自动禁选"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] text-[var(--sg-ink-2)]">首选禁用</span>
            <div className="flex items-center gap-1.5">
              <ChampionAvatar champRef={banPrimary} size="sm" />
              <Select
                aria-label="自动禁选首选英雄"
                value={String(banPrimary)}
                onChange={(e) => setBanSlot(0, Number(e.target.value))}
                className="h-8 min-w-0 flex-1 text-[12px]"
              >
                {SELECTABLE_CHAMPIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] text-[var(--sg-ink-2)]">备选禁用</span>
            <div className="flex items-center gap-1.5">
              <ChampionAvatar champRef={banBackup} size="sm" />
              <Select
                aria-label="自动禁选备选英雄"
                value={String(banBackup)}
                onChange={(e) => setBanSlot(1, Number(e.target.value))}
                className="h-8 min-w-0 flex-1 text-[12px]"
              >
                {SELECTABLE_CHAMPIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          </label>
        </div>
      </div>
    </div>
  );
};
