import { useState } from "react";
import { Check, PanelLeft, PlugZap, ShieldAlert, X } from "lucide-react";
import { Button } from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

const DISMISS_KEY = "shanghao-onboarding-dismissed-v2";

const LOGGED_IN_PHASES = new Set([
  "lobby",
  "matchmaking",
  "ready-check",
  "champ-select",
  "loading",
  "in-game",
  "post-game",
  "reconnecting",
]);

/**
 * 上手引导：只占一行。三步用行内编号，右侧只给「当前最该做的一件事」。
 * 之前是三张卡片 + 两行链接，首屏被引导吃掉一半，信息密度过高。
 */
export const OnboardingGuide = () => {
  const clientStatus = useAppStore((s) => s.clientStatus);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const connected = Boolean(clientStatus.summonerName) || LOGGED_IN_PHASES.has(clientStatus.phase);
  const needAdmin = clientStatus.needAdmin;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // 存不了就只在本次会话隐藏
    }
  };

  const steps = [
    { label: "连接客户端", done: connected },
    { label: "打开悬浮窗", done: false },
    { label: "按需开自动化", done: false },
  ];

  return (
    <section className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] border border-[var(--sg-blue)]/18 bg-[var(--sg-blue-soft)]/70 px-3.5 py-2">
      <span className="shrink-0 text-[12px] font-semibold text-[var(--sg-blue-deep)]">三步上手</span>

      <ol className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--sg-ink-1)]">
        {steps.map((step, idx) => (
          <li key={step.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={
                step.done
                  ? "inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--sg-success)] text-white"
                  : "inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--sg-glass-bg-strong)] text-[10px] font-bold tabular-nums text-[var(--sg-blue-deep)]"
              }
            >
              {step.done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
            </span>
            <span className={step.done ? "text-[var(--sg-ink-2)]" : undefined}>{step.label}</span>
          </li>
        ))}
      </ol>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        {needAdmin ? (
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
            <ShieldAlert className="h-3.5 w-3.5" /> 管理员重启
          </Button>
        ) : connected ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void (async () => {
                const res = await desktopBridge.toggleOverlayWindow(true);
                pushToast({ tone: res.ok ? "info" : "warning", title: res.message });
              })();
            }}
          >
            <PanelLeft className="h-3.5 w-3.5" /> 打开悬浮窗
          </Button>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void refreshClientStatus();
              pushToast({ tone: "info", title: "已重新探测客户端" });
            }}
          >
            <PlugZap className="h-3.5 w-3.5" /> 探测客户端
          </Button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="关闭上手引导"
          className="rounded-[8px] p-1 text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};
