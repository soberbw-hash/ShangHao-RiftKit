import { useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { Button, Input, SectionCard, StatusPill } from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/** 连接：账号、大区、客户端路径与探测；技术细节折叠，不占主界面 */
export const ConnectionSettingsPage = () => {
  const clientStatus = useAppStore((s) => s.clientStatus);
  const customPath = useAppStore((s) => s.customClientPath);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const accounts = useAppStore((s) => s.accounts);
  const activeAccountKey = useAppStore((s) => s.activeAccountKey);
  const switchAccount = useAppStore((s) => s.switchAccount);
  const pushToast = useAppStore((s) => s.pushToast);
  const [pathDraft, setPathDraft] = useState(customPath);

  const phaseText =
    clientStatus.phase === "not-installed"
      ? "未识别安装目录"
      : clientStatus.phase === "stopped"
        ? "客户端未启动"
        : clientStatus.needAdmin
          ? "客户端以管理员权限运行"
          : `阶段：${clientStatus.phase}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard title="当前连接" description="客户端状态由 Rust 状态中心统一提供，这里只做展示与操作。">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">账号</div>
            <div className="mt-0.5 text-[14px] font-medium text-[var(--sg-ink-0)]">
              {clientStatus.summonerName
                ? `${clientStatus.summonerName}${clientStatus.summonerTag ? `#${clientStatus.summonerTag}` : ""}`
                : "未登录"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">大区</div>
            <div className="mt-0.5 text-[14px] text-[var(--sg-ink-0)]">{clientStatus.region}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">客户端版本</div>
            <div className="mt-0.5 text-[14px] tabular-nums text-[var(--sg-ink-0)]">
              {clientStatus.patch || "未知"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">状态</div>
            <div className="mt-1">
              <StatusPill tone={clientStatus.needAdmin ? "warning" : clientStatus.phase === "stopped" ? "neutral" : "success"}>
                {phaseText}
              </StatusPill>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void useAppStore.getState().requestClientRefresh();
              pushToast({ tone: "info", title: "已重新探测客户端" });
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" /> 重新探测
          </Button>
          {clientStatus.needAdmin ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                void (async () => {
                  const res = await desktopBridge.relaunchAsAdmin();
                  if (!res.ok) pushToast({ tone: "warning", title: res.message });
                })();
              }}
            >
              <ShieldAlert className="h-3.5 w-3.5" /> 以管理员身份重启
            </Button>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="安装路径" description="自动检测失败时手动指定英雄联盟安装目录。">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={pathDraft}
            onChange={(e) => setPathDraft(e.target.value)}
            placeholder="例如 D:\\WeGameApps\\英雄联盟"
            className="h-9 min-w-[280px] flex-1 text-[12px]"
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setCustomClientPath(pathDraft.trim());
              void desktopBridge.setClientPath(pathDraft.trim() || null).then(() => {
                void useAppStore.getState().requestClientRefresh();
              });
              pushToast({ tone: "success", title: "路径已保存，正在重新探测" });
            }}
          >
            保存并探测
          </Button>
        </div>
        <p className="mt-2 text-[11px] text-[var(--sg-ink-2)]">
          当前识别：{clientStatus.installPath ?? "未识别"}
        </p>
      </SectionCard>

      <SectionCard title="账号配置" description="每个账号独立保存自动化预设、收藏与战力档位。">
        <div className="flex flex-wrap gap-2">
          {Object.keys(accounts).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => switchAccount(key)}
              className={
                key === activeAccountKey
                  ? "rounded-[8px] border border-[var(--sg-blue)]/40 bg-[var(--sg-blue-soft)] px-3 py-1.5 text-[12px] text-[var(--sg-blue-deep)]"
                  : "rounded-[8px] border border-[var(--sg-hairline)] px-3 py-1.5 text-[12px] text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]"
              }
            >
              {key === "default-standalone" ? "默认（独立运行）" : key}
            </button>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
