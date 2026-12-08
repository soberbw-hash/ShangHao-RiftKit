import React from "react";
import {
  BookOpen,
  Compass,
  Crosshair,
  History,
  Minus,
  PanelLeft,
  Pin,
  Settings,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark, cn, IconButton, ToastStack } from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { type PrimaryNavId, useAppStore } from "@/stores/appStore";

interface PrimaryNavItem {
  id: PrimaryNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  { id: "overview", label: "概览", icon: Compass },
  { id: "prophet", label: "战局", icon: Crosshair },
  { id: "records", label: "战绩", icon: History },
  { id: "guides", label: "出装", icon: BookOpen },
  { id: "toolbox", label: "工具箱", icon: Wrench },
];

const PHASE_COPY: Record<string, { label: string; dotClass: string }> = {
  "not-installed": { label: "未识别客户端", dotClass: "bg-[var(--sg-ink-2)]" },
  stopped: { label: "客户端待机", dotClass: "bg-[var(--sg-ink-2)]" },
  launching: { label: "启动中", dotClass: "bg-[var(--sg-blue)]" },
  login: { label: "等待登录", dotClass: "bg-[var(--sg-warning)]" },
  lobby: { label: "大厅在线", dotClass: "bg-[var(--sg-success)]" },
  matchmaking: { label: "匹配中", dotClass: "bg-[var(--sg-blue)]" },
  "ready-check": { label: "对局就绪", dotClass: "bg-[var(--sg-warning)]" },
  "champ-select": { label: "选人中", dotClass: "bg-[var(--sg-blue)]" },
  loading: { label: "加载中", dotClass: "bg-[var(--sg-blue)]" },
  "in-game": { label: "对局中", dotClass: "bg-[var(--sg-success)]" },
  "post-game": { label: "结算", dotClass: "bg-[var(--sg-success)]" },
  reconnecting: { label: "重连中", dotClass: "bg-[var(--sg-warning)]" },
};

export const AppShell = ({ children }: { children: React.ReactNode }) => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const alwaysOnTop = useAppStore((s) => s.alwaysOnTop);
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const wallpaperUrl = useAppStore((s) => s.wallpaperUrl);
  const wallpaperKind = useAppStore((s) => s.wallpaperKind);
  const nicknameGlow = useAppStore((s) => s.nicknameGlow);
  const toasts = useAppStore((s) => s.toasts);

  const navigate = useAppStore((s) => s.navigate);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  const setAlwaysOnTop = useAppStore((s) => s.setAlwaysOnTop);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const pushToast = useAppStore((s) => s.pushToast);

  const phaseMeta = PHASE_COPY[clientStatus.phase] ?? PHASE_COPY.stopped;
  const isLiveMode = clientStatus.runtimeSource === "tauri-live";

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--sg-bg-0)] text-[var(--sg-ink-0)]">
      {wallpaperKind === "image" && wallpaperUrl ? (
        <img
          src={wallpaperUrl}
          alt=""
          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover opacity-28"
        />
      ) : null}
      {wallpaperKind === "video" && wallpaperUrl && clientStatus.phase !== "in-game" ? (
        <video
          src={wallpaperUrl}
          autoPlay
          loop
          muted
          playsInline
          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover opacity-22"
        />
      ) : null}

      {/* 顶部标题栏：42px 高度，严格拖拽属性与极简状态点 */}
      <header
        data-tauri-drag-region
        className="drag-region relative z-10 flex h-[42px] min-h-[42px] max-h-[42px] shrink-0 items-center justify-between gap-3 border-b border-[var(--sg-divider)] bg-[var(--sg-glass-bg)] px-4 backdrop-blur-md"
      >
        <div data-tauri-drag-region className="flex min-w-0 items-center gap-2.5">
          <BrandMark size="sm" />
          <span
            data-tauri-drag-region
            className={cn(
              "truncate text-[13.5px] font-semibold tracking-[-0.01em]",
              nicknameGlow
                ? "bg-[linear-gradient(90deg,#4da3ff,#6ec6ff,#18b66a)] bg-clip-text text-transparent"
                : "text-[var(--sg-ink-0)]",
            )}
            title="ShangHao RiftKit · 你的英雄联盟国服对局工具箱"
          >
            上号 · 峡谷工具箱
          </span>
        </div>

        <div data-tauri-drag-region="false" className="no-drag flex items-center gap-1.5">
          {/* 极简状态指示点：LCU + 上号车队 + 运行模式 */}
          <button
            type="button"
            data-tauri-drag-region="false"
            onClick={() => setPrimaryAndTab("overview")}
            title={`LCU 状态：${phaseMeta.label}`}
            className="inline-flex h-6 items-center gap-1.5 rounded-full border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-2.5 text-[11px] font-medium text-[var(--sg-ink-1)] transition-colors hover:text-[var(--sg-ink-0)]"
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", phaseMeta.dotClass)} />
            <span>{phaseMeta.label}</span>
          </button>

          <button
            type="button"
            data-tauri-drag-region="false"
            onClick={() => navigate("hostLink")}
            title={hostContext.connected ? `已联接上号：${hostContext.roomName}` : "点击查看或连接上号车队"}
            className={cn(
              "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
              hostContext.connected
                ? "border-[var(--sg-success)]/35 bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                : "border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] text-[var(--sg-ink-2)] hover:text-[var(--sg-ink-0)]",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                hostContext.connected ? "bg-[var(--sg-success)]" : "bg-[var(--sg-ink-2)]",
              )}
            />
            <span>{hostContext.connected ? hostContext.roomName : "上号未联机"}</span>
          </button>

          <span
            data-tauri-drag-region="false"
            className={cn(
              "inline-flex h-6 items-center rounded-full border px-2 text-[10.5px] font-medium",
              isLiveMode
                ? "border-[var(--sg-blue)]/35 bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                : "border-[var(--sg-warning)]/35 bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]",
            )}
            title={isLiveMode ? "已接入桌面实机采集环境" : "当前处于桌面/浏览器预览模式"}
          >
            {isLiveMode ? "实况" : "演示"}
          </span>

          <div
            data-tauri-drag-region="false"
            className="ml-1 flex items-center gap-0.5 border-l border-[var(--sg-divider)] pl-1.5"
          >
            <IconButton
              size="sm"
              data-tauri-drag-region="false"
              title="开启/隐藏 游戏悬浮洞察窗（队友战绩 / 海克斯推荐）"
              aria-label="切换游戏悬浮窗"
              onClick={() => {
                void (async () => {
                  const res = await desktopBridge.toggleOverlayWindow();
                  pushToast({ tone: res.ok ? "info" : "warning", title: res.message });
                })();
              }}
            >
              <PanelLeft className="h-3.5 w-3.5 text-[var(--sg-blue)]" />
            </IconButton>
            <IconButton
              size="sm"
              data-tauri-drag-region="false"
              title={alwaysOnTop ? "取消窗口置顶" : "窗口置顶"}
              aria-label="窗口置顶"
              onClick={() => setAlwaysOnTop(!alwaysOnTop)}
              className={alwaysOnTop ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]" : undefined}
            >
              <Pin className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton
              size="sm"
              data-tauri-drag-region="false"
              aria-label="最小化窗口"
              onClick={() => void desktopBridge.windowControl("minimize")}
            >
              <Minus className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton
              size="sm"
              data-tauri-drag-region="false"
              aria-label="最大化或还原窗口"
              onClick={() => void desktopBridge.windowControl("toggleMaximize")}
            >
              <Square className="h-3 w-3" />
            </IconButton>
            <IconButton
              size="sm"
              data-tauri-drag-region="false"
              aria-label="关闭窗口"
              className="hover:bg-[#ef4444]/15 hover:text-[#ef4444]"
              onClick={() => {
                void desktopBridge.windowControl(closeBehavior === "exit" ? "exit" : "close");
                if (clientStatus.runtimeSource === "preview-sandbox") {
                  pushToast({
                    tone: "info",
                    title: "桌面关闭动作仅在 Tauri 实机窗口生效",
                    detail: "可在「设置」中配置最小化托盘或直接退出。",
                  });
                }
              }}
            >
              <X className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* 主体：收敛为 5 个高频主入口 + 底部设置齿轮，零嵌套侧栏 */}
      <div className="relative z-10 flex min-h-0 flex-1 gap-3 p-3">
        <aside
          aria-label="助手主导航"
          className="sg-glass-panel flex w-[132px] shrink-0 flex-col justify-between rounded-[14px] p-2"
        >
          <div className="space-y-1">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activePrimaryNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setPrimaryAndTab(item.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13px] font-medium transition-colors duration-150",
                    active
                      ? "bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                      : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[var(--sg-divider)] pt-2">
            <button
              type="button"
              aria-current={activePrimaryNav === "settings" ? "page" : undefined}
              onClick={() => setPrimaryAndTab("settings")}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13px] font-medium transition-colors duration-150",
                activePrimaryNav === "settings"
                  ? "bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                  : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
              )}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="truncate">设置</span>
            </button>
          </div>
        </aside>

        <main className="sg-scroll min-w-0 flex-1 overflow-y-auto pr-0.5">
          <div className="mx-auto max-w-[1180px] space-y-3 pb-2">{children}</div>
        </main>
      </div>

      <ToastStack items={toasts} onDismiss={dismissToast} />
    </div>
  );
};
