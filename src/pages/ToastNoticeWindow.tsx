import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { CheckCircle2, Sparkles, X } from "lucide-react";
import { ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPION_BRIEF } from "@/data/championNames";
import { applyThemeToDocument } from "@/design-system/tokens";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { onConfigChange } from "@/services/configStore";
import { useAppStore } from "@/stores/appStore";

export interface DesktopNoticeEvent {
  title: string;
  detail?: string | null;
  badge?: string | null;
  tone?: "success" | "info" | "warning" | string;
  championId?: number | null;
  seq?: number;
}

const DEMO_NOTICE: DesktopNoticeEvent = {
  title: "已自动接受对局",
  detail: "准备进入英雄选择",
  badge: "自动接受",
  tone: "success",
  championId: 55,
};

export const ToastNoticeWindow = () => {
  const demo =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("demo") === "1";
  // 初始不放假文案：以前默认写死「已接受对局」，一旦隐藏窗口漏收事件，任何提醒都会错显示成已接受对局。
  const [notice, setNotice] = useState<DesktopNoticeEvent | null>(demo ? DEMO_NOTICE : null);
  const seenEpoch = useRef(0);

  useEffect(() => {
    applyThemeToDocument();
    if (demo || !isTauriRuntime()) return;
    let disposed = false;
    let unlistenConfig: (() => void) | null = null;
    let unlistenNotice: (() => void) | null = null;
    let timer = 0;

    const applyEpoch = (epoch: number, payload: DesktopNoticeEvent) => {
      if (!payload || epoch <= seenEpoch.current) return;
      seenEpoch.current = epoch;
      setNotice({ ...payload, seq: epoch });
    };
    const pullLatest = async () => {
      try {
        const latest = await invoke<[number, DesktopNoticeEvent] | null>("latest_desktop_notice");
        if (!disposed && latest) applyEpoch(latest[0], latest[1]);
      } catch {
        // 单次失败等下一次轮询
      }
    };

    void (async () => {
      await useAppStore.getState().hydrateSharedConfig();
      if (disposed) return;
      unlistenConfig = await onConfigChange((key, value) => {
        useAppStore.getState().applySharedConfig(key, value);
      });
      const { listen } = await import("@tauri-apps/api/event");
      unlistenNotice = await listen<DesktopNoticeEvent>("riftkit://desktop-notice", (event) => {
        if (!event.payload) return;
        setNotice({ ...event.payload, seq: Date.now() });
      });
      await pullLatest();
      // 轮询兜底：隐藏的 WebView 偶发收不到事件时，用它拿到最新一条提醒的真实内容
      timer = window.setInterval(() => void pullLatest(), 300);
      if (disposed) {
        unlistenConfig?.();
        unlistenNotice?.();
        window.clearInterval(timer);
      }
    })();

    return () => {
      disposed = true;
      unlistenConfig?.();
      unlistenNotice?.();
      window.clearInterval(timer);
    };
  }, [demo]);

  // 新提醒内容画到隐藏窗口后立刻让后端显示，避免窗口先亮旧内容/空白
  useLayoutEffect(() => {
    if (demo || !notice || !isTauriRuntime()) return;
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (!cancelled) void invoke("notice_ready").catch(() => {});
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [demo, notice]);

  if (!notice) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--sg-bg-0)] text-[12px] text-[var(--sg-ink-2)]">
        正在读取提醒…
      </div>
    );
  }

  const champ = notice.championId ? CHAMPION_BRIEF[notice.championId] : undefined;
  const fullTitle = champ ? `${notice.title} · ${champ.name}` : notice.title;
  const isSuccess = notice.tone !== "warning" && notice.tone !== "info";
  const isWarning = notice.tone === "warning";

  return (
    <div className="relative flex h-screen w-screen items-stretch overflow-hidden bg-[var(--sg-bg-0)] text-[var(--sg-ink-0)]">
      <div className="sg-ambient-mesh" aria-hidden="true" />
      <div className="sg-liquid-chrome relative z-10 flex w-full items-center gap-3 px-3.5 py-2.5">
        {/* 左侧状态条 */}
        <span
          className={
            isSuccess
              ? "h-9 w-[3px] shrink-0 rounded-full bg-[var(--sg-success)]"
              : isWarning
                ? "h-9 w-[3px] shrink-0 rounded-full bg-[var(--sg-warning)]"
                : "h-9 w-[3px] shrink-0 rounded-full bg-[var(--sg-blue)]"
          }
        />

        {/* 英雄头像或状态图标 */}
        {champ ? (
          <ChampionAvatar champRef={notice.championId ?? 0} name={champ.name} size="md" />
        ) : (
          <div
            className={
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full " +
              (isSuccess
                ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                : isWarning
                  ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
                  : "bg-[var(--sg-blue-soft)] text-[var(--sg-blue)]")
            }
          >
            {isSuccess ? <CheckCircle2 className="h-4.5 w-4.5" /> : <Sparkles className="h-4.5 w-4.5" />}
          </div>
        )}

        {/* 文本内容 */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {notice.badge ? (
              <span
                className={
                  "shrink-0 rounded-[5px] px-1.5 py-0.5 text-[10px] font-semibold " +
                  (isSuccess
                    ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                    : isWarning
                      ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
                      : "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]")
                }
              >
                {notice.badge}
              </span>
            ) : null}
            <span className="truncate text-[13px] font-semibold text-[var(--sg-ink-0)]">
              {fullTitle}
            </span>
          </div>
          {notice.detail ? (
            <div className="mt-0.5 truncate text-[11px] text-[var(--sg-ink-2)]">
              {notice.detail}
            </div>
          ) : null}
        </div>

        {/* 轻量关闭按钮 */}
        <button
          type="button"
          aria-label="关闭提醒"
          onClick={() => void desktopBridge.dismissDesktopNotice()}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-fill-2)] hover:text-[var(--sg-ink-0)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
