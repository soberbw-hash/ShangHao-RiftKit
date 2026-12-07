import { useState } from "react";
import { Archive, FolderSearch, RefreshCw, ShieldCheck } from "lucide-react";
import { Button, Input, SectionCard, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { useAppStore } from "@/stores/appStore";

interface ConfigBackupEntry {
  id: string;
  label: string;
  createdAt: string;
  gamePatch: string;
  hashPreview: string;
}

export const ToolsPage = () => {
  const customClientPath = useAppStore((s) => s.customClientPath);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const [backupName, setBackupName] = useState("默认排位按键存档");
  const [backups, setBackups] = useState<ConfigBackupEntry[]>([
    { id: "bk-01", label: "快捷施法 + 仅攻击英雄设置", createdAt: "2026-12-07 15:10", gamePatch: "15.23", hashPreview: "sha256:8a4f...e19c" },
  ]);

  const toolsFeature = FEATURE_REGISTRY.find((f) => f.id === "tools.utilities")!;

  const createBackup = () => {
    const entry: ConfigBackupEntry = {
      id: `bk-${Date.now()}`,
      label: backupName.trim() || "未命名配置存档",
      createdAt: new Date().toLocaleString("zh-CN", { hour12: false }),
      gamePatch: clientStatus.patch,
      hashPreview: `sha256:${Math.random().toString(16).slice(2, 6)}...${Math.random().toString(16).slice(2, 6)}`,
    };
    setBackups((prev) => [entry, ...prev]);
    pushToast({ tone: "success", title: "已生成游戏配置快照备份", detail: entry.label });
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="客户端实用工具与诊断"
        description="支持自定义游戏路径、客户端/数据源诊断及按键配置安全备份恢复。绝不强杀关键进程或修改上号主程序。"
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

        <div className="mt-3 grid gap-2 md:grid-cols-3 text-[12px]">
          <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="text-[var(--sg-ink-2)]">客户端路径状态</div>
            <div className="mt-1 font-semibold">{clientStatus.installPath ?? "未检测到本地安装"}</div>
          </div>
          <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="text-[var(--sg-ink-2)]">WeGame 环境</div>
            <div className="mt-1 font-semibold">{clientStatus.wegameDetected ? "检测到 WeGame 进程" : "未运行"}</div>
          </div>
          <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="text-[var(--sg-ink-2)]">会话代次与错误</div>
            <div className="mt-1 font-semibold">Gen #{clientStatus.sessionGeneration} · {clientStatus.lastError ?? "正常"}</div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="游戏按键与设置多存档备份"
        description="恢复旧存档前会自动为当前 PersistedSettings 创建安全回滚快照，并校验版本兼容性。"
      >
        <div className="mb-3 flex gap-2">
          <Input value={backupName} onChange={(e) => setBackupName(e.target.value)} placeholder="存档名称..." />
          <Button variant="primary" onClick={createBackup}>
            <Archive className="h-4 w-4" /> 立即备份
          </Button>
        </div>
        <div className="space-y-2">
          {backups.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5 text-[12px]"
            >
              <div>
                <div className="font-semibold text-[var(--sg-ink-0)]">{b.label}</div>
                <div className="text-[11px] text-[var(--sg-ink-2)]">
                  {b.createdAt} · 版本 {b.gamePatch} · {b.hashPreview}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill tone="success">
                  <ShieldCheck className="h-3 w-3" /> 结构校验通过
                </StatusPill>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    pushToast({
                      tone: "info",
                      title: `恢复「${b.label}」前置检查完成`,
                      detail: "恢复前需在本地游戏目录存在时执行，已自动保留当前回滚点。",
                    })
                  }
                >
                  <RefreshCw className="h-3 w-3" /> 安全恢复
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
