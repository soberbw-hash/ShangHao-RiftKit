import { FolderSearch } from "lucide-react";
import { Button, Input, SectionCard } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { useAppStore } from "@/stores/appStore";

export const ToolsPage = () => {
  const customClientPath = useAppStore((s) => s.customClientPath);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const toolsFeature = FEATURE_REGISTRY.find((f) => f.id === "tools.utilities")!;

  return (
    <div className="space-y-3">
      <SectionCard
        title="客户端实用工具与诊断"
        description="支持自定义游戏路径与客户端/数据源诊断；绝不强杀关键进程或修改上号主程序。"
        headerAction={<CompactFeatureControl feature={toolsFeature} />}
      >
        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          <Input
            value={customClientPath}
            onChange={(e) => setCustomClientPath(e.target.value)}
            placeholder="可选指定国服安装目录（例如 D:\WeGameApps\英雄联盟）"
          />
          <Button
            variant="primary"
            onClick={() => {
              void refreshClientStatus();
              pushToast({ tone: "info", title: "已应用并重新探测游戏目录" });
            }}
          >
            <FolderSearch className="h-4 w-4" /> 验证并探测
          </Button>
        </div>

        <div className="mt-3 grid gap-2 text-[12px] md:grid-cols-3">
          <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
            <div className="text-[var(--sg-ink-2)]">客户端路径状态</div>
            <div className="mt-1 font-semibold">{clientStatus.installPath ?? "未检测到本地安装"}</div>
          </div>
          <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
            <div className="text-[var(--sg-ink-2)]">WeGame 环境</div>
            <div className="mt-1 font-semibold">
              {clientStatus.wegameDetected ? "检测到 WeGame 进程" : "未运行"}
            </div>
          </div>
          <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
            <div className="text-[var(--sg-ink-2)]">会话代次与错误</div>
            <div className="mt-1 font-semibold">
              Gen #{clientStatus.sessionGeneration} · {clientStatus.lastError ?? "正常"}
            </div>
          </div>
        </div>
      </SectionCard>

    </div>
  );
};
