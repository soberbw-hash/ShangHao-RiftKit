import { useEffect } from "react";
import { Cpu, HardDrive, RefreshCw, RotateCcw, Wifi } from "lucide-react";
import { Button, SectionCard, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const PerformancePage = () => {
  const perfSnapshot = useAppStore((s) => s.perfSnapshot);
  const optimizationTxs = useAppStore((s) => s.optimizationTxs);
  const account = useAppStore(getActiveAccount);

  const refreshPerformance = useAppStore((s) => s.refreshPerformance);
  const addOptimizationTx = useAppStore((s) => s.addOptimizationTx);
  const markTxRestored = useAppStore((s) => s.markTxRestored);
  const pushToast = useAppStore((s) => s.pushToast);

  const fMonitor = FEATURE_REGISTRY.find((f) => f.id === "perf.monitor")!;
  const fOpt = FEATURE_REGISTRY.find((f) => f.id === "perf.reversibleOpt")!;
  const optEnabled = Boolean(account.featureToggles[fOpt.id]);

  useEffect(() => {
    if (!perfSnapshot) {
      void refreshPerformance();
    }
  }, [perfSnapshot, refreshPerformance]);

  const handleRunOptimization = async (dryRun: boolean) => {
    const tx = await desktopBridge.applyOptimization("power_plan_high_perf", "高性能电源计划", dryRun);
    addOptimizationTx(tx);
    pushToast({
      tone: dryRun ? "info" : "success",
      title: dryRun ? "已完成事务演练 (Dry-Run)" : "已记录事务并应用高性能方案",
      detail: tx.note,
    });
  };

  const handleRestore = async (id: string) => {
    const res = await desktopBridge.restoreOptimization(id);
    if (res.ok) {
      markTxRestored(id);
      pushToast({ tone: "success", title: "已恢复原始系统设置", detail: res.message });
    }
  };

  const parsePowerPlan = (raw?: string) => {
    if (!raw) return { label: "读取中", guid: null as string | null };
    const guidMatch = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    const guid = guidMatch?.[0] ?? null;
    const parenMatch = raw.match(/\(([^)]+)\)\s*$/);
    let label = parenMatch?.[1]?.trim() ?? raw;
    if (guid) {
      const lower = guid.toLowerCase();
      if (lower === "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c") label = "高性能";
      else if (lower === "381b4222-f694-41f0-9685-ff5bb260df2e") label = "平衡";
      else if (lower === "a1841308-3541-4fab-bc81-f71556f20b4a") label = "节能";
      else if (lower === "e9a42b02-d5df-448d-aa00-03f14749eb61") label = "卓越性能";
      else if (raw.includes(" (")) label = raw.split(" (")[0].trim();
    }
    return { label: label.replace(/\uFFFD/g, "").trim() || "当前方案", guid };
  };

  const powerPlanInfo = parsePowerPlan(perfSnapshot?.activePowerPlan);

  return (
    <div className="space-y-3">
      <SectionCard
        title="系统性能与电源状态"
        description="实时查看 CPU、物理内存、游戏进程占用与当前 Windows 电源计划"
        headerAction={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="sm" variant="secondary" onClick={() => void refreshPerformance()}>
              <RefreshCw className="h-3.5 w-3.5" /> 立即采样
            </Button>
            <div className="flex items-center gap-1.5 rounded-full border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] pl-2.5 pr-1 py-0.5 text-[11.5px] text-[var(--sg-ink-2)]">
              <span>采集</span>
              <CompactFeatureControl feature={fMonitor} />
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] pl-2.5 pr-1 py-0.5 text-[11.5px] text-[var(--sg-ink-2)]">
              <span>可逆优化</span>
              <CompactFeatureControl feature={fOpt} />
            </div>
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5 text-[12.5px]">
            <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">CPU 与内存负载</div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-[var(--sg-ink-2)]">
                <Cpu className="h-3.5 w-3.5" /> 全局 CPU
              </span>
              <span className="tabular-nums font-semibold text-[var(--sg-ink-0)]">
                {perfSnapshot ? `${perfSnapshot.cpuUsagePct}%` : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-[var(--sg-ink-2)]">
                <HardDrive className="h-3.5 w-3.5" /> 物理内存
              </span>
              <span className="tabular-nums font-semibold text-[var(--sg-ink-0)]">
                {perfSnapshot && perfSnapshot.memoryTotalMb > 0
                  ? `${perfSnapshot.memoryUsedMb} / ${perfSnapshot.memoryTotalMb} MB`
                  : "N/A（待桌面采集）"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[var(--sg-ink-2)]">采集接口</span>
              <span className="truncate font-medium text-[var(--sg-ink-1)]" title={perfSnapshot?.source}>
                Windows 官方 API
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5 text-[12.5px]">
            <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">进程与传感器状态</div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--sg-ink-2)]">英雄联盟进程内存</span>
              <span className="tabular-nums font-semibold text-[var(--sg-ink-0)]">
                {perfSnapshot?.gameProcessMemMb !== null && perfSnapshot?.gameProcessMemMb !== undefined
                  ? `${perfSnapshot.gameProcessMemMb} MB`
                  : "未运行"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--sg-ink-2)]">上号进程内存（只读）</span>
              <span className="tabular-nums font-semibold text-[var(--sg-ink-0)]">
                {perfSnapshot?.shanghaoProcessMemMb !== null && perfSnapshot?.shanghaoProcessMemMb !== undefined
                  ? `${perfSnapshot.shanghaoProcessMemMb} MB`
                  : "未运行"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--sg-ink-2)]">CPU / GPU 温度</span>
              <span className="tabular-nums font-semibold text-[var(--sg-ink-0)]">
                {perfSnapshot?.cpuTempC ? `${perfSnapshot.cpuTempC}°C` : "N/A（未暴露）"}
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5 text-[12.5px]">
            <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">网络与电源策略</div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[var(--sg-ink-2)]">
                <Wifi className="h-3.5 w-3.5" /> 当前电源方案
              </span>
              <StatusPill tone="blue">{powerPlanInfo.label}</StatusPill>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 whitespace-nowrap text-[var(--sg-ink-2)]">方案 GUID</span>
              <span
                className="truncate font-mono text-[11px] text-[var(--sg-ink-1)]"
                title={powerPlanInfo.guid ?? undefined}
              >
                {powerPlanInfo.guid ? `${powerPlanInfo.guid.slice(0, 8)}…${powerPlanInfo.guid.slice(-6)}` : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 whitespace-nowrap text-[var(--sg-ink-2)]">公网延迟说明</span>
              <span
                className="truncate text-[11px] text-[var(--sg-ink-2)]"
                title={perfSnapshot?.networkDisclaimer}
              >
                仅作本地波动参考（非游戏服）
              </span>
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="电源优化与还原"
        description="切换高性能方案前自动保存原方案，支持随时一键恢复"
        headerAction={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void handleRunOptimization(true)}>
              事务演练 (Dry-Run)
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!optEnabled}
              onClick={() => void handleRunOptimization(false)}
            >
              应用高性能电源方案
            </Button>
          </div>
        }
      >
        {optimizationTxs.length === 0 ? (
          <div className="text-[12px] text-[var(--sg-ink-2)]">
            尚无优化事务记录。你可以先点击「事务演练」验证原值保存与回滚机制。
          </div>
        ) : (
          <div className="space-y-2">
            {optimizationTxs.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5 text-[12px]"
              >
                <div>
                  <div className="font-semibold">
                    {tx.target}：{tx.originalValue} → {tx.targetValue}
                  </div>
                  <div className="text-[11px] text-[var(--sg-ink-2)]">
                    {tx.note} · 恢复条件：{tx.restoreCondition}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill
                    tone={
                      tx.status === "restored"
                        ? "success"
                        : tx.status === "dry-run"
                          ? "blue"
                          : "warning"
                    }
                  >
                    {tx.status === "restored" ? "已恢复原值" : tx.status === "dry-run" ? "演练记录" : "已应用"}
                  </StatusPill>
                  {tx.status === "applied" ? (
                    <Button size="sm" variant="secondary" onClick={() => void handleRestore(tx.id)}>
                      <RotateCcw className="h-3 w-3" /> 立即恢复
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
