import { useEffect, useState } from "react";
import { Archive, FolderSearch, RefreshCw, ShieldCheck } from "lucide-react";
import { Button, EmptyState, Input, SectionCard, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { desktopBridge, type ConfigBackupEntry } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

export const ToolsPage = () => {
  const customClientPath = useAppStore((s) => s.customClientPath);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const [backupName, setBackupName] = useState("");
  const [backups, setBackups] = useState<ConfigBackupEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const toolsFeature = FEATURE_REGISTRY.find((f) => f.id === "tools.utilities")!;

  const reloadBackups = async () => {
    const list = await desktopBridge.listConfigBackups();
    setBackups(list);
  };

  useEffect(() => {
    void reloadBackups();
  }, []);

  const createBackup = async () => {
    setBusy(true);
    try {
      const res = await desktopBridge.createConfigBackup(backupName, customClientPath);
      if (!res.ok || !res.entry) {
        pushToast({
          tone: "warning",
          title: "备份未创建",
          detail: res.message ?? "未知原因",
        });
        return;
      }
      await reloadBackups();
      setBackupName("");
      pushToast({
        tone: "success",
        title: "已备份客户端设置",
        detail: `${res.entry.label} · ${(res.entry.byteSize / 1024).toFixed(1)} KB`,
      });
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = async (entry: ConfigBackupEntry) => {
    setBusy(true);
    try {
      const res = await desktopBridge.restoreConfigBackup(entry.id, customClientPath);
      await reloadBackups();
      pushToast({
        tone: res.ok ? "success" : "warning",
        title: res.ok ? "已恢复客户端设置" : "恢复失败",
        detail: res.message,
      });
    } finally {
      setBusy(false);
    }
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

      <SectionCard
        title="游戏按键与设置存档备份"
        description="直接备份客户端 Config/PersistedSettings.json，并记录真实 SHA-256；恢复前会自动为当前设置再留一份回滚点。"
        headerAction={
          <Button size="sm" variant="ghost" onClick={() => void reloadBackups()}>
            <RefreshCw className="h-3.5 w-3.5" /> 刷新列表
          </Button>
        }
      >
        <div className="mb-3 flex gap-2">
          <Input
            value={backupName}
            onChange={(e) => setBackupName(e.target.value)}
            placeholder="存档名称（可选）..."
          />
          <Button variant="primary" onClick={() => void createBackup()} disabled={busy}>
            <Archive className="h-4 w-4" /> 立即备份
          </Button>
        </div>

        {backups.length === 0 ? (
          <EmptyState
            title="还没有本地配置备份"
            description="首次点击「立即备份」会读取客户端 Config/PersistedSettings.json 并留存快照。"
          />
        ) : (
          <div className="space-y-2">
            {backups.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[var(--sg-fill-1)] px-3.5 py-2.5 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[var(--sg-ink-0)]">{b.label}</div>
                  <div className="text-[11px] tabular-nums text-[var(--sg-ink-2)]">
                    {b.createdAt} · {(b.byteSize / 1024).toFixed(1)} KB · sha256:{b.sha256.slice(0, 8)}…
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusPill tone="success">
                    <ShieldCheck className="h-3 w-3" /> 已校验
                  </StatusPill>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void restoreBackup(b)}
                  >
                    <RefreshCw className="h-3 w-3" /> 安全恢复
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
