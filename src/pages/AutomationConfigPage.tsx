import { useEffect, useState } from "react";
import { Button, InfoHint, Input, SectionCard, Select, Switch } from "@/design-system/components";
import { ChampionPicker } from "@/components/ChampionPicker";
import { PickBanQuickConfig } from "@/features/automation/PickBanQuickConfig";
import { AutomationPage } from "@/pages/AutomationPage";
import { DEFAULT_HORSE_TIERS } from "@/features/scoring/engine";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import { desktopBridge } from "@/services/bridge";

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
  const [diag, setDiag] = useState<Awaited<ReturnType<typeof desktopBridge.automationDiagnostics>>>(null);
  const [sendingChat, setSendingChat] = useState(false);

  // 每 2 秒读一次真实执行结果：开关打开但没动作时，这里会明确写出原因
  useEffect(() => {
    let disposed = false;
    const tick = async () => {
      const next = await desktopBridge.automationDiagnostics();
      if (!disposed) setDiag(next);
    };
    void tick();
    const timer = window.setInterval(tick, 2000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, []);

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

          <div className="flex items-center justify-between gap-3 md:col-span-2">
            <span>战报附带自身战力标签</span>
            <Switch
              checked={cfg.includeSelfHorse}
              onChange={(v) => handleToggle("includeSelfHorse", v, "自身战力标签")}
              ariaLabel="是否发送自身战力标签"
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="选人与禁选预置"
      >
        <PickBanQuickConfig />
      </SectionCard>

      <SectionCard
        title="执行状态"
        description="这里显示的是真实执行结果；如果一直停在某一句，就是客户端没有推进或没有轮到你。"
      >
        <div className="grid gap-2 text-[12px] md:grid-cols-2">
          <div className="rounded-[10px] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--sg-ink-0)]">当前阶段</span>
              <span className="font-mono text-[11px] text-[var(--sg-ink-1)]">
                {diag?.phase ?? "未连接"}
                {diag?.needAdmin ? " · 需要管理员权限" : ""}
              </span>
            </div>
            <div className="mt-1 text-[var(--sg-ink-1)]">
              {diag?.summonerName ? `账号：${diag.summonerName}` : "未登录或未读取到账号"}
            </div>
          </div>
          <div className="rounded-[10px] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="font-semibold text-[var(--sg-ink-0)]">最近一次动作</div>
            <div className="mt-1 text-[var(--sg-ink-1)]">{diag?.report.action ?? "还没有执行过操作"}</div>
            <div className="mt-0.5 text-[11px] text-[var(--sg-ink-2)]">
              {diag?.report.reason ?? "尚未进入选人阶段"}
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="选人期自动播报"
        description="进入选人后向队伍聊天发送一句配置好的话术，走客户端官方聊天接口。"
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1 text-[13px]">
              进入选人自动发送
              <InfoHint text="每个对局只发一次，不会刷屏；只使用 LCU 聊天接口，不模拟键盘输入。" />
            </span>
            <Switch
              checked={cfg.autoSendLobbyMsg}
              onChange={(v) => updateProphetCfg({ autoSendLobbyMsg: v })}
              ariaLabel="是否在进入选人时自动发送话术"
            />
          </div>
          <Input
            value={cfg.autoChatMessage ?? ""}
            aria-label="选人自动播报内容"
            placeholder="例如：上等马，这把稳了"
            onChange={(e) => updateProphetCfg({ autoChatMessage: e.target.value })}
          />
          <div className="flex flex-wrap items-center gap-2">
            {["上等马，这把稳了", "中等马，正常发挥", "不等马，先稳住"].map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant="ghost"
                onClick={() => updateProphetCfg({ autoChatMessage: preset })}
              >
                {preset}
              </Button>
            ))}
            <Button
              size="sm"
              variant="secondary"
              disabled={sendingChat || !(cfg.autoChatMessage ?? "").trim()}
              onClick={async () => {
                setSendingChat(true);
                const res = await desktopBridge.sendLcuLobbyChat([(cfg.autoChatMessage ?? "").trim()]);
                pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
                setSendingChat(false);
              }}
            >
              立即发送到选人聊天室
            </Button>
          </div>
        </div>
      </SectionCard>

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
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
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

      <SectionCard
        title="大乱斗替补秒抢"
        headerAction={
          <Switch
            checked={cfg.aramAutoGrab}
            onChange={(v) => handleToggle("aramAutoGrab", v, "大乱斗替补自动换人")}
            ariaLabel="是否开启大乱斗自动换人"
          />
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[var(--sg-ink-1)]">首选英雄</span>
            <div className="w-52">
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
            <span className="shrink-0 text-[var(--sg-ink-1)]">换人延迟</span>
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

          <span className="text-[12px] text-[var(--sg-ink-2)]">
            候选池共 {cfg.aramWishlist.length} 个英雄，按顺序尝试
          </span>
        </div>
      </SectionCard>

      {/* 话术与 BP 预设：原先单独占「工具箱 → BP 与话术」一个入口，现并入本页 */}
      <AutomationPage />
    </div>
  );
};
