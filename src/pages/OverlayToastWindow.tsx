import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { ToastStack, type ToastItem } from "@/design-system/components";
import { applyThemeToDocument } from "@/design-system/tokens";
import { onConfigChange } from "@/services/configStore";
import { isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

interface WireToast {
  id: string;
  title: string;
  detail?: string | null;
  tone?: string | null;
}

const TONES: ToastItem["tone"][] = ["info", "success", "warning", "danger"];

function toItems(list: WireToast[]): ToastItem[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((t) => t && typeof t.id === "string" && typeof t.title === "string")
    .map((t) => ({
      id: t.id,
      tone: TONES.includes(t.tone as ToastItem["tone"])
        ? (t.tone as ToastItem["tone"])
        : "info",
      title: t.title,
      ...(t.detail ? { detail: t.detail } : {}),
    }));
}

/**
 * 悬浮窗通知独立小窗（mode=overlay-toast）：贴在「战局洞察」悬浮窗正下方，同宽、上沿紧贴。
 * 它只负责渲染通知并把自己的内容高度回报给 Rust 定位；主悬浮窗不再随通知出现/消失改变尺寸，
 * 因此不会出现窗口突然变大变小、掉帧的体感。
 */
const DEMO_TOASTS: WireToast[] = [
  { id: "demo-1", title: "已自动接受对局", detail: "准备进入英雄选择", tone: "success" },
  { id: "demo-2", title: "已导入海斗流派配装", detail: "首选：虚幻武器法坦流 · 辅助备选已排到空行下方", tone: "info" },
];

export const OverlayToastWindow = () => {
  const demo =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("demo") === "1";
  const [items, setItems] = useState<ToastItem[]>(demo ? toItems(DEMO_TOASTS) : []);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyThemeToDocument();
    if (demo || !isTauriRuntime()) return;
    let disposed = false;
    let offNotice: (() => void) | null = null;
    let offConfig: (() => void) | null = null;
    const apply = (list: WireToast[]) => setItems(toItems(list));
    void (async () => {
      // 先订阅并回读最近一次通知（不等待配置同步，窗口事件到达后立刻出 UI）
      offNotice = await listen<WireToast[]>("riftkit://overlay-toast", (event) => {
        apply(event.payload);
      });
      try {
        const latest = await invoke<WireToast[]>("latest_overlay_toasts");
        if (!disposed && latest?.length) apply(latest);
      } catch {
        // 回读失败时等下一次事件
      }
      offConfig = await onConfigChange((key, value) => {
        useAppStore.getState().applySharedConfig(key, value);
      });
      void useAppStore.getState().hydrateSharedConfig().catch(() => {});
    })();
    return () => {
      disposed = true;
      offConfig?.();
      offNotice?.();
    };
  }, [demo]);

  // 内容高度变化时让 Rust 按新高度重新贴合；通知条数增多 / 文案换行时窗口自己变高，主悬浮窗不动
  useLayoutEffect(() => {
    if (demo || !isTauriRuntime()) return;
    const node = host.current;
    if (!node || items.length === 0) return;
    const fit = () => {
      const height = Math.ceil(node.getBoundingClientRect().height);
      if (height > 0) void invoke("layout_overlay_toast", { height }).catch(() => {});
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [demo, items]);

  const dismiss = (id: string) => {
    const next = items.filter((t) => t.id !== id);
    setItems(next);
    if (!isTauriRuntime()) return;
    // 最后一条被关掉时立刻隐藏本窗口（不等悬浮窗往返），再把关闭动作同步回队列真源
    if (next.length === 0) void invoke("hide_overlay_toast").catch(() => {});
    void emitTo("overlay", "riftkit://overlay-toast-dismiss", id).catch(() => {});
  };

  return (
    <div ref={host} className="w-screen overflow-hidden bg-[var(--sg-bg-1)]">
      {items.length > 0 ? <ToastStack items={items} onDismiss={dismiss} inline /> : null}
    </div>
  );
};
