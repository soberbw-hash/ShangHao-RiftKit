import { useState } from "react";
import { RefreshCw, Stethoscope } from "lucide-react";
import { Button, Input, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import { formatClientPhaseLabel } from "@/features/client/phaseLabels";
import { HudHotkeySettings } from "@/features/hud/HotkeyControls";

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

/**
 * 通用：窗口行为 + 客户端连接与诊断 + 游戏安装路径。
 */
export const SettingsPage = () => {
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const setCloseBehavior = useAppStore((s) => s.setCloseBehavior);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const customPath = useAppStore((s) => s.customClientPath);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const pushToast = useAppStore((s) => s.pushToast);

  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);
  const [pathDraft, setPathDraft] = useState(customPath);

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

  const phaseText =
    clientStatus.phase === "not-installed"
      ? "未识别安装目录"
      : clientStatus.phase === "stopped"
        ? "客户端未启动"
        : clientStatus.needAdmin
          ? "客户端以管理员权限运行"
          : `阶段：${formatClientPhaseLabel(clientStatus.phase)}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      <SectionCard title="当前连接" description="查看当前游戏客户端与登录账号连接状态。">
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
            <div className="mb-1 font-medium text-[var(--sg-ink-0)]">连接排查结果</div>
            <div>游戏客户端进程：{diag.lcuRunning || diag.lcuRunningWin32 ? "已运行" : "未检测到"}</div>
            <div>识别安装目录：{diag.installDir ?? "未识别（可在下方手动指定）"}</div>
            <div>本地客户端通信：{diag.httpsOk ? "正常" : `连接异常${diag.httpsError ? `（${diag.httpsError}）` : ""}`}</div>
            <div>选人聊天室：{diag.champSelectConversation ? "已进入选人房间" : "当前不在选人阶段"}</div>
            {!diag.cmdlinePort && (diag.lcuRunning || diag.lcuRunningWin32) ? (
              <div className="mt-1 text-[var(--sg-warning)]">
                提示：游戏客户端似乎以管理员权限运行，若无法读取战绩请尝试用管理员权限运行本工具箱。
              </div>
            ) : null}
          </div>
        ) : null}
      </SectionCard>

      <HudHotkeySettings />

      <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <SectionCard title="安装路径" description="自动检测失败时手动指定英雄联盟安装目录。">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={pathDraft}
              onChange={(e) => setPathDraft(e.target.value)}
              placeholder="例如 D:\WeGameApps\英雄联盟"
              className="h-9 min-w-[220px] flex-1 text-[12px]"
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

        <SectionCard title="窗口行为" description="设置点击右上角关闭按钮时的动作。">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="font-medium text-[var(--sg-ink-0)]">关闭主窗口时</span>
            <SegmentedControl
              value={closeBehavior}
              onChange={setCloseBehavior}
              options={[
                { value: "minimize-to-tray", label: "最小化到托盘" },
                { value: "exit", label: "直接退出" },
              ]}
            />
          </div>
        </SectionCard>
      </div>

    </div>
  );
};
