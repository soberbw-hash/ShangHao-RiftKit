import { useState } from "react";
import { Button, InfoHint, Input, SectionCard, Select, Switch } from "@/design-system/components";
import { ChampionPicker } from "@/components/ChampionPicker";
import { PickBanQuickConfig } from "@/features/automation/PickBanQuickConfig";
import { AutomationPage } from "@/pages/AutomationPage";
import { DEFAULT_HORSE_TIERS } from "@/features/scoring/engine";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

/**
 * 选禁与自动化：从原「战局洞察」里的配置视图独立出来的主入口。
 * 这里只改行为（开关、预置、档位），查看对局数据请去「战局洞察」。
 */
export const AutomationConfigPage = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const cfg = account.prophetConfig;
  const [tierDrafts, setTierDrafts] = useState(account.horseTiers);
  const updateProphetCfg = (patch: Partial<typeof cfg>) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, ...patch },
    }));
  };

  const handleToggle = (
    key: "autoAccept" | "includeSelfHorse" | "rankLookupEnabled" | "autoOpenOverview" | "aramAutoGrab",
    next: boolean,
    label: string,
  ) => {
    updateProphetCfg({ [key]: next });
    pushToast({
      tone: next ? "success" : "info",
      title: `${label}已${next ? "开启" : "关闭"}`,
    });
  };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1.35fr_1fr]">
      <div className="space-y-3">
      <SectionCard
        title="选禁与自动化"
      >

        <div className="mt-3 grid gap-x-6 gap-y-3 rounded-[10px] bg-[var(--sg-glass-bg-soft)] p-4 text-[13px] md:grid-cols-2">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1">
              自动接受对局
              <InfoHint text="仅通过允许接口准备触发，绝不模拟键鼠点击。" />
            </span>
            <Switch
              checked={cfg.autoAccept}
              onChange={(v) => handleToggle("autoAccept", v, "自动接受对局")}
              ariaLabel="是否自动接受对局"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>进对局自动唤醒面板</span>
            <Switch
              checked={cfg.autoOpenOverview}
              onChange={(v) => handleToggle("autoOpenOverview", v, "进对局自动唤醒面板")}
              ariaLabel="进入对局自动唤醒面板"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1">
              查询队友段位
              <InfoHint text="开启后才会向客户端请求队友排位段位；关闭时不发送任何 ranked-stats 请求，段位显示为「未查询」。" />
            </span>
            <Switch
              checked={cfg.rankLookupEnabled}
              onChange={(v) => handleToggle("rankLookupEnabled", v, "队友段位查询")}
              ariaLabel="是否查询队友段位"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>战报附带自身战力标签</span>
            <Switch
              checked={cfg.includeSelfHorse}
              onChange={(v) => handleToggle("includeSelfHorse", v, "自身战力标签")}
              ariaLabel="是否发送自身战力标签"
            />
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--sg-divider)] pt-2.5">
          <span className="text-[13px] font-medium text-[var(--sg-ink-0)]">自动播报</span>
          <Switch
            checked={cfg.autoSendLobbyMsg}
            onChange={(v) =>
              updateProphetCfg({
                autoSendLobbyMsg: v,
                // 没有队友数据就没什么可播报的，开启时顺带打开段位/战绩查询
                ...(v ? { rankLookupEnabled: true } : {}),
              })
            }
            ariaLabel="自动播报"
          />
        </div>
      </SectionCard>

      <SectionCard
        title="选人与禁选预置"
      >
        <PickBanQuickConfig />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sg-divider)] pt-3">
          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <span className="font-semibold text-[var(--sg-ink-0)]">大乱斗替补秒抢</span>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[var(--sg-ink-1)]">首选</span>
              <div className="w-44">
                <ChampionPicker
                  ariaLabel="选择大乱斗秒抢首选英雄"
                  value={cfg.aramWishlist[0] ?? 103}
                  onChange={(championId) => {
                    const rest = cfg.aramWishlist.filter((id) => id !== championId);
                    updateProphetCfg({ aramWishlist: [championId, ...rest].slice(0, 5) });
                  }}
                  className="h-8 text-[12px]"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[var(--sg-ink-1)]">延迟</span>
              <Select
                aria-label="大乱斗换人延迟"
                value={String(cfg.aramSwapDelayMs)}
                onChange={(e) => updateProphetCfg({ aramSwapDelayMs: Number(e.target.value) })}
                className="h-8 w-24 text-[12px]"
              >
                <option value="200">200 ms</option>
                <option value="350">350 ms</option>
                <option value="600">600 ms</option>
              </Select>
            </div>
          </div>
          <Switch
            checked={cfg.aramAutoGrab}
            onChange={(v) => handleToggle("aramAutoGrab", v, "大乱斗替补自动换人")}
            ariaLabel="是否开启大乱斗自动换人"
          />
        </div>
      </SectionCard>

      </div>

      <div className="space-y-3">
      <SectionCard
        title="战力评价标签（6 档自定义）"
      >
        <div className="mb-2 flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setTierDrafts(DEFAULT_HORSE_TIERS);
              updateActiveAccount((a) => ({ ...a, horseTiers: DEFAULT_HORSE_TIERS }));
              pushToast({ tone: "info", title: "已恢复默认 6 档标签" });
            }}
          >
            恢复默认
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              updateActiveAccount((a) => ({ ...a, horseTiers: tierDrafts }));
              pushToast({ tone: "success", title: "已保存 6 档战力标签配置" });
            }}
          >
            保存
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tierDrafts.map((tier, idx) => (
            <div key={tier.id} className="space-y-1">
              <Input
                value={tier.label}
                aria-label={`战力档位 ${idx + 1}`}
                onChange={(e) =>
                  setTierDrafts((prev) =>
                    prev.map((t) => (t.id === tier.id ? { ...t, label: e.target.value } : t)),
                  )
                }
                className="h-8 text-center text-[12px] font-semibold"
              />
              <div className="text-center tabular-nums text-[11px] text-[var(--sg-ink-2)]">
                ≥ {tier.minScore} 分
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sg-divider)] pt-3">
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <span className="font-semibold text-[var(--sg-ink-0)]">发送哪些评价标签：</span>
            {account.horseTiers.map((tier) => {
              const checked = cfg.sendTierIds.includes(tier.id);
              return (
                <label key={tier.id} className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-[var(--sg-blue)]"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...cfg.sendTierIds, tier.id]
                        : cfg.sendTierIds.filter((id) => id !== tier.id);
                      updateProphetCfg({ sendTierIds: next });
                    }}
                  />
                  <span>{tier.label}</span>
                </label>
              );
            })}
          </div>
          <span className="text-[11px] text-[var(--sg-ink-2)]">仅发送勾选档位的中性战绩摘要</span>
        </div>
      </SectionCard>

      {/* 话术与 BP 预设：原先单独占「工具箱 → BP 与话术」一个入口，现并入本页 */}
      <AutomationPage />
      </div>
    </div>
  );
};
