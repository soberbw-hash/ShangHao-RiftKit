import { useEffect, useState } from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";
import { ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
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

const DEFAULT_NOTICE: DesktopNoticeEvent = {
  title: "已接受对局",
  detail: "匹配就绪已确认，正在进入选人",
  badge: "自动对局",
  tone: "success",
  seq: 0,
};

export const ToastNoticeWindow = () => {
  const [notice, setNotice] = useState<DesktopNoticeEvent>(DEFAULT_NOTICE);

  useEffect(() => {
    applyThemeToDocument();
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlistenConfig: (() => void) | null = null;
    let unlistenNotice: (() => void) | null = null;

    void (async () => {
      await useAppStore.getState().hydrateSharedConfig();
      if (disposed) return;
      unlistenConfig = await onConfigChange((key, value) => {
        useAppStore.getState().applySharedConfig(key, value);
      });
      const { listen } = await import("@tauri-apps/api/event");
      unlistenNotice = await listen<DesktopNoticeEvent>("riftkit://desktop-notice", (event) => {
        if (!event.payload) return;
        setNotice({
          ...event.payload,
          seq: Date.now(),
        });
      });
      if (disposed) {
        unlistenConfig?.();
        unlistenNotice?.();
      }
    })();

    return () => {
      disposed = true;
      unlistenConfig?.();
      unlistenNotice?.();
    };
  }, []);

  const champ = notice.championId
    ? CHAMPIONS_DB.find((c) => c.id === notice.championId)
    : undefined;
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
          <ChampionAvatar champRef={champ.id} name={champ.name} size="md" />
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
