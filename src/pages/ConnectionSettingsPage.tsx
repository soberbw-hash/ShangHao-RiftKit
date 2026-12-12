import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, Input, SectionCard, StatusPill } from "@/design-system/components";
import { Stethoscope } from "lucide-react";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/** 连接：账号、大区、客户端路径与探测；技术细节折叠，不占主界面 */
type Diagnostics = {
  processes: { pid: number; name: string; exe: string | null }[];
  lcuRunning: boolean;
  lcuRunningWin32: boolean;
  installDir: string | null;
  lockfile: string;
  cmdlineSource: "win32" | "native" | "cim" | "none" | null;
  cmdlinePort: number | null;
  cmdlineToken: string | null;
  httpsOk: boolean;
  httpsError: string | null;
  champSelectConversation: string | null;
};

export const ConnectionSettingsPage = () => {
  const clientStatus = useAppStore((s) => s.clientStatus);
  const customPath = useAppStore((s) => s.customClientPath);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const accounts = useAppStore((s) => s.accounts);
  const activeAccountKey = useAppStore((s) => s.activeAccountKey);
  const switchAccount = useAppStore((s) => s.switchAccount);
  const pushToast = useAppStore((s) => s.pushToast);
  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);

  const runDiagnostics = async () => {
    setDiagBusy(true);
    try {
      const res = (await desktopBridge.clientDiagnostics()) as Diagnostics | null;
      if (!res) {
        pushToast({ tone: "info", title: "浏览器预览无法诊断", detail: "需要在桌面客户端里运行" });
        return;
      }
      setDiag(res);
    } finally {
      setDiagBusy(false);
    }
  };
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
            <span className="text-[11px] text-[var(--sg-ink-2)]">
              客户端以管理员权限运行，正在等待可读取
            </span>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => void runDiagnostics()} disabled={diagBusy}>
            <Stethoscope className="h-3.5 w-3.5" /> {diagBusy ? "诊断中…" : "连接诊断"}
          </Button>
        </div>
        {diag ? (
          <div className="mt-2 rounded-[10px] bg-[var(--sg-fill-1)] p-2.5 text-[11px] leading-[18px] text-[var(--sg-ink-1)]">
            <div className="mb-1 font-medium text-[var(--sg-ink-0)]">诊断结果</div>
            <div>客户端进程：{diag.lcuRunning ? "已发现" : "未发现"}</div>
            <div>Win32 进程枚举：{diag.lcuRunningWin32 ? "已发现" : "未发现"}</div>
            <div>安装目录：{diag.installDir ?? "未识别"}</div>
            <div>lockfile：{diag.lockfile}</div>
            <div>
              命令行凭据：
              {diag.cmdlinePort
                ? `端口 ${diag.cmdlinePort} · 令牌 ${diag.cmdlineToken} · 来源 ${
                    diag.cmdlineSource === "win32"
                      ? "Win32 直读"
                      : diag.cmdlineSource === "native"
                        ? "原生读取"
                        : diag.cmdlineSource === "cim"
                          ? "WMI 兜底"
                          : "未知"
                  }`
                : "读不到"}
            </div>
            <div>
              聊天接口：{diag.httpsOk ? "可用" : `不可用${diag.httpsError ? `（${diag.httpsError}）` : ""}`}
            </div>
            <div>选人聊天室：{diag.champSelectConversation ?? "未找到（不在选人阶段）"}</div>
            <div className="mt-1 border-t border-[var(--sg-divider)] pt-1">
              相关进程：
              {diag.processes.slice(0, 6).map((proc) => (
                <div key={proc.pid} className="truncate">
                  · {proc.name}（{proc.pid}）{proc.exe ? ` ${proc.exe}` : " 路径不可读"}
                </div>
              ))}
            </div>
            <div className="mt-1 text-[var(--sg-ink-2)]">把这段内容发给我，就能判断卡在哪一步。</div>
          </div>
        ) : null}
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
