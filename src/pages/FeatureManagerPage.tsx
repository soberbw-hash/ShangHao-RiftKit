import { useMemo, useState } from "react";
import { isFeatureEnabled } from "@/features/registry/featureState";
import { Compass, Download, PowerOff, RotateCcw, Search, Sliders, Upload } from "lucide-react";
import {
  Button,
  EmptyState,
  Input,
  SectionCard,
  SegmentedControl,
  StatusPill,
} from "@/design-system/components";
import { FeatureToggleRow } from "@/components/FeatureToggleRow";
import {
  FEATURE_REGISTRY,
  resolveFeatureRuntimeState,
  type FeatureCategoryId,
} from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const FeatureManagerPage = () => {
  const globalSearch = useAppStore((s) => s.globalSearch);
  const setGlobalSearch = useAppStore((s) => s.setGlobalSearch);
  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const profilePreset = useAppStore((s) => s.profilePreset);
  const pinnedFeatures = useAppStore((s) => s.pinnedFeatures);

  const applyPresetScheme = useAppStore((s) => s.applyPresetScheme);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  const disableAllFeatures = useAppStore((s) => s.disableAllFeatures);
  const resetAllFeatures = useAppStore((s) => s.resetAllFeatures);
  const exportConfigJson = useAppStore((s) => s.exportConfigJson);
  const importConfigJson = useAppStore((s) => s.importConfigJson);
  const pushToast = useAppStore((s) => s.pushToast);

  const [catFilter, setCatFilter] = useState<"all" | FeatureCategoryId>("all");
  const [stateFilter, setStateFilter] = useState<"all" | "on" | "off" | "unavailable">("all");

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return FEATURE_REGISTRY.filter((f) => {
      if (catFilter !== "all" && f.category !== catFilter) return false;
      const enabled = isFeatureEnabled(account, f.id);
      const runtime = resolveFeatureRuntimeState(f, enabled, clientStatus.phase, hostContext.connected);
      if (stateFilter === "on" && !enabled) return false;
      if (stateFilter === "off" && enabled) return false;
      if (stateFilter === "unavailable" && runtime !== "unavailable" && runtime !== "waiting-client") {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.shortDescription.toLowerCase().includes(q) ||
        f.aliases.some((a) => a.toLowerCase().includes(q))
      );
    })
      .slice()
      .sort(
        (a, b) =>
          (pinnedFeatures.includes(b.id) ? 1 : 0) - (pinnedFeatures.includes(a.id) ? 1 : 0),
      );
  }, [
    account.featureToggles,
    catFilter,
    clientStatus.phase,
    globalSearch,
    hostContext.connected,
    pinnedFeatures,
    stateFilter,
  ]);

  const handleExport = () => {
    const raw = exportConfigJson();
    const blob = new Blob([raw], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shanghao-lol-config-${account.accountKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: "success", title: "已导出版本化配置 JSON" });
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="功能总览"
        description="这里列出软件的每一项能力、默认状态与依赖条件。找不到某个功能时，先在这里搜关键词（支持别称，如「马匹」「海克斯」「DPAPI」）。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="blue">当前方案：{profilePreset}</StatusPill>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                try {
                  localStorage.removeItem("shanghao-onboarding-dismissed-v2");
                } catch {
                  // 忽略存储失败
                }
                setPrimaryAndTab("prophet");
                pushToast({ tone: "info", title: "已重新显示三步上手引导" });
              }}
            >
              <Compass className="h-3.5 w-3.5" /> 重新显示上手引导
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> 导出配置
            </Button>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 text-[12px] font-medium hover:border-[var(--sg-blue)]/45">
              <Upload className="h-3.5 w-3.5" /> 导入配置
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void file.text().then((text) => {
                    const res = importConfigJson(text);
                    pushToast({ tone: res.ok ? "success" : "danger", title: res.message });
                  });
                }}
              />
            </label>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
              <Input
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="搜索功能名称、别称（如 马匹、海克斯、DPAPI、补刀）..."
                className="pl-9"
              />
            </div>
            <Button size="sm" variant="secondary" onClick={() => applyPresetScheme("light")}>
              轻量方案
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPresetScheme("balanced")}>
              均衡默认
            </Button>
            <Button size="sm" variant="secondary" onClick={() => applyPresetScheme("rich")}>
              丰富本地(免确认项)
            </Button>
            <Button size="sm" variant="ghost" onClick={resetAllFeatures}>
              <RotateCcw className="h-3.5 w-3.5" /> 全局重置
            </Button>
            <Button size="sm" variant="danger" onClick={disableAllFeatures}>
              <PowerOff className="h-3.5 w-3.5" /> 全部关闭
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              value={catFilter}
              onChange={setCatFilter}
              options={[
                { value: "all", label: "全部", badge: FEATURE_REGISTRY.length },
                { value: "common", label: "常用" },
                { value: "assistant", label: "游戏助手" },
                { value: "extensions", label: "扩展能力" },
              ]}
            />
            <SegmentedControl
              value={stateFilter}
              onChange={setStateFilter}
              options={[
                { value: "all", label: "全部状态" },
                { value: "on", label: "已开启" },
                { value: "off", label: "已关闭" },
                { value: "unavailable", label: "等待/受限" },
              ]}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard title={`共匹配 ${filtered.length} 项注册功能`}>
        {filtered.length === 0 ? (
          <EmptyState title="未找到匹配功能" description="请清除搜索关键词或切换状态筛选条件。" />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((f) => (
              <FeatureToggleRow key={f.id} feature={f} icon={<Sliders className="h-4 w-4" />} />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
