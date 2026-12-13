import { PowerNote } from "@/features/scoring/PowerNote";
import { useEffect, useState } from "react";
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
  const [greeting, setGreeting] = useState(cfg.lobbyGreeting ?? "");
  useEffect(() => setGreeting(cfg.lobbyGreeting ?? ""), [account.accountKey, cfg.lobbyGreeting]);
  const [tierDrafts, setTierDrafts] = useState(account.horseTiers);
  const updateProphetCfg = (patch: Partial<typeof cfg>) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, ...patch },
    }));
  };

  const handleToggle = (
    key:
      | "autoAccept"
      | "includeSelfHorse"
      | "teamHud"
      | "haidouHud"
      | "rankLookupEnabled"
      | "autoOpenOverview"
      | "aramAutoGrab",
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
    <div className="automation-grid grid min-h-0 flex-1 content-start items-start gap-3">
      <div className="automation-column flex min-w-0 flex-col gap-3">
      <SectionCard
        title="选禁与自动化"
        headerAction={
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-[var(--sg-ink-0)]">自动播报</span>
            <Switch
              checked={cfg.autoSendLobbyMsg}
              onChange={(v) =>
                updateProphetCfg({
                  autoSendLobbyMsg: v,
                  ...(v ? { rankLookupEnabled: true } : {}),
                })
              }
              ariaLabel="自动播报"
            />
          </div>
        }
      >

        <div className="grid gap-x-4 gap-y-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] p-3 text-[13px] md:grid-cols-2">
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
            <span>选人时展开队伍面板</span>
            <Switch
              checked={cfg.autoOpenOverview}
              onChange={(v) => handleToggle("autoOpenOverview", v, "选人时展开队伍面板")}
              ariaLabel="进入对局自动唤醒面板"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1">
              查询队友段位
              <InfoHint text="开启后才会向客户端请求队友排位段位；关闭时不发送任何 ranked-stats 请求，段位显示为「未查询」。自动播报需要队友数据，开启播报会自动打开这一项。" />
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

        {cfg.autoSendLobbyMsg && !cfg.rankLookupEnabled && (
          <p role="status" className="mt-1 text-[11px] text-[var(--sg-warning)]">
            自动播报已开启，需要「查询队友段位」取队友数据
          </p>
        )}
        </SectionCard>

      <SectionCard title="游戏内提示">
        <div className="divide-y divide-[var(--sg-divider)]">
          {([
            ["teamHud", "选人战绩", "仅选人时显示双胜率，点头像看最近 100 场。进入对局自动隐藏。"],
            ["haidouHud", "海斗 · 选人和强化", "自动识别海斗选人和强化卡，卡片消失后隐藏。建议无边框模式。"],
          ] as const).map(([key, label, hint]) => (
            <div key={key} className="flex items-center justify-between gap-3 py-1.5">
              <div><div className="text-[13px] font-medium">{label}</div><p className="mt-1 text-[11px] text-[var(--sg-ink-2)]">{hint}</p></div>
              <Switch checked={cfg[key]} onChange={(v) => handleToggle(key, v, label)} ariaLabel={label} />
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="选人与禁选预置"
      >
        <PickBanQuickConfig />
        <div className="mt-2 border-t border-[var(--sg-divider)] pt-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--sg-ink-0)]">大乱斗替补秒抢</span>
            <Switch
              checked={cfg.aramAutoGrab}
              onChange={(v) => handleToggle("aramAutoGrab", v, "大乱斗替补自动换人")}
              ariaLabel="是否开启大乱斗自动换人"
            />
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="shrink-0 text-[12px] text-[var(--sg-ink-1)]">候选英雄</span>
            <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="min-w-0">
                  <ChampionPicker
                    ariaLabel={`大乱斗候选英雄 ${idx + 1}`}
                    value={cfg.aramWishlist[idx] ?? 0}
                    onChange={(championId) => {
                      const next = [0, 1, 2].map((i) => cfg.aramWishlist[i] ?? 0);
                      next[idx] = championId;
                      const seen = new Set<number>();
                      const cleaned = next.map((id) => {
                        if (!id || seen.has(id)) return 0;
                        seen.add(id);
                        return id;
                      });
                      updateProphetCfg({ aramWishlist: cleaned });
                    }}
                    className="h-8 text-[12px]"
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="shrink-0 text-[12px] text-[var(--sg-ink-1)]">换人延迟</span>
            <Select
              aria-label="大乱斗换人延迟"
              value={String(cfg.aramSwapDelayMs)}
              onChange={(e) => updateProphetCfg({ aramSwapDelayMs: Number(e.target.value) })}
              className="h-8 w-28 text-[12px]"
            >
              <option value="200">200 ms</option>
              <option value="350">350 ms</option>
              <option value="600">600 ms</option>
            </Select>
            <span className="text-[11px] text-[var(--sg-ink-2)]">按 1 → 2 → 3 顺序尝试</span>
          </div>
        </div>

      </SectionCard>

      </div>

      <div className="automation-column flex min-w-0 flex-col gap-3">
      <SectionCard
        title="战力评价标签"
        headerAction={<div className="flex justify-end gap-2"><PowerNote />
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
        </div>}
      >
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

        <div className="mt-2 border-t border-[var(--sg-divider)] pt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[var(--sg-ink-0)]">发送哪些评价标签</span>
            <span className="text-[11px] text-[var(--sg-ink-2)]">仅发送勾选档位的中性战绩摘要</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1.5 text-[12px]">
            {account.horseTiers.map((tier) => {
              const checked = cfg.sendTierIds.includes(tier.id);
              return (
                <label key={tier.id} className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 shrink-0 accent-[var(--sg-blue)]"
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
        </div>

      </SectionCard>

      <SectionCard title="选人消息">
        <div className="flex items-center gap-2">
          <Input className="min-w-0 flex-1" aria-label="自定义选人消息" maxLength={100}
            value={greeting} placeholder="留空自动生成队伍战报"
            onChange={(e) => setGreeting(e.target.value)} />
          <Button size="sm" disabled={greeting.trim() === (cfg.lobbyGreeting ?? "")}
            onClick={() => updateProphetCfg({ lobbyGreeting: greeting.trim() })}>保存</Button>
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--sg-ink-2)]">
          {cfg.autoSendLobbyMsg ? "每局选人发送一次" : "自动播报已关闭"} · {cfg.lobbyGreeting?.trim() ? "仅发送自定义内容" : "队伍齐全后发送近期战报"}
        </p>
      </SectionCard>

      {/* 话术与 BP 预设：原先单独占「工具箱 → BP 与话术」一个入口，现并入本页 */}
      <div className="quick-templates min-w-0">
        <AutomationPage />
      </div>
      </div>
    </div>
  );
};
