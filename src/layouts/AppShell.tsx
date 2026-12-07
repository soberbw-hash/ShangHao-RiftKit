import React from "react";
import {
  BookOpen,
  Compass,
  Crosshair,
  History,
  LayoutGrid,
  Link2,
  Minus,
  Pin,
  Search,
  Settings,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark, cn, IconButton, Input, StatusPill, ToastStack } from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { type PrimaryNavId, useAppStore } from "@/stores/appStore";

interface PrimaryNavItem {
  id: PrimaryNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  { id: "overview", label: "概览", icon: Compass },
  { id: "matchPrep", label: "对局", icon: Crosshair },
  { id: "records", label: "战绩", icon: History },
  { id: "encyclopedia", label: "百科", icon: BookOpen },
  { id: "toolbox", label: "工具箱", icon: Wrench },
];

const PHASE_COPY: Record<string, { label: string; tone: "neutral" | "blue" | "success" | "warning" }> = {
  "not-installed": { label: "未识别游戏目录", tone: "neutral" },
  stopped: { label: "客户端待机", tone: "neutral" },
  launching: { label: "客户端启动中", tone: "blue" },
  login: { label: "等待登录", tone: "warning" },
  lobby: { label: "大厅空闲", tone: "success" },
  matchmaking: { label: "队列匹配中", tone: "blue" },
  "ready-check": { label: "匹配就绪", tone: "warning" },
  "champ-select": { label: "英雄选择中", tone: "blue" },
  loading: { label: "对局加载中", tone: "blue" },
  "in-game": { label: "对局进行中（低扰动）", tone: "success" },
  "post-game": { label: "对局结算", tone: "success" },
  reconnecting: { label: "重连中", tone: "warning" },
};

export const AppShell = ({ children }: { children: React.ReactNode }) => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const globalSearch = useAppStore((s) => s.globalSearch);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const alwaysOnTop = useAppStore((s) => s.alwaysOnTop);
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const minimalMode = useAppStore((s) => s.minimalMode);
  const wallpaperUrl = useAppStore((s) => s.wallpaperUrl);
  const wallpaperKind = useAppStore((s) => s.wallpaperKind);
  const entertainmentRank = useAppStore((s) => s.entertainmentRank);
  const nicknameGlow = useAppStore((s) => s.nicknameGlow);
  const toasts = useAppStore((s) => s.toasts);

  const navigate = useAppStore((s) => s.navigate);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  const setGlobalSearch = useAppStore((s) => s.setGlobalSearch);
  const setAlwaysOnTop = useAppStore((s) => s.setAlwaysOnTop);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const pushToast = useAppStore((s) => s.pushToast);

  const phaseMeta = PHASE_COPY[clientStatus.phase] ?? PHASE_COPY.stopped;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden text-[var(--sg-ink-0)]">
      {wallpaperKind === "image" && wallpaperUrl ? (
        <img
          src={wallpaperUrl}
          alt=""
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-28"
        />
      ) : null}
      {wallpaperKind === "video" && wallpaperUrl && clientStatus.phase !== "in-game" ? (
        <video
          src={wallpaperUrl}
          autoPlay
          loop
          muted
          playsInline
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-24"
        />
      ) : null}

      {/* 顶部标题栏：极简净透，聚焦核心身份与状态 */}
      <header className="drag-region flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[var(--sg-divider)] bg-[var(--sg-glass-bg)] px-5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark size="sm" />
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "truncate text-[14.5px] font-semibold tracking-[-0.01em]",
                nicknameGlow
                  ? "bg-[linear-gradient(90deg,#2f6fcc,#4da3ff,#18b66a)] bg-clip-text text-transparent"
                  : "text-[var(--sg-ink-0)]",
              )}
              title="ShangHao RiftKit · 你的英雄联盟国服对局工具箱"
            >
              上号 · 峡谷工具箱
            </span>
            {!minimalMode ? (
              <StatusPill tone={phaseMeta.tone} dot>
                {phaseMeta.label}
              </StatusPill>
            ) : null}
          </div>
        </div>

        <div className="no-drag flex items-center gap-2">
          {!minimalMode ? (
            <div className="relative hidden w-48 md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--sg-ink-2)]" />
              <Input
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (e.target.value.trim()) {
                    navigate("featureManager");
                  }
                }}
                placeholder="快速直达功能..."
                aria-label="全局功能搜索"
                className="h-8 rounded-full border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] pl-8 text-[12px]"
              />
            </div>
          ) : null}

          <IconButton
            title={hostContext.connected ? `已联接上号：${hostContext.roomName}` : "查看上号联动功能"}
            aria-label="宿主联动状态"
            onClick={() => navigate("hostLink")}
            className={hostContext.connected ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]" : undefined}
          >
            <Link2 className="h-3.5 w-3.5" />
          </IconButton>

          {!minimalMode && entertainmentRank && entertainmentRank !== "冰蓝领航员" ? (
            <span
              className="hidden rounded-full border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-2.5 py-0.5 text-[11px] text-[var(--sg-ink-1)] lg:inline-flex"
              title="纯本地个性化娱乐称号（非游戏真实段位）"
            >
              {entertainmentRank}
            </span>
          ) : null}

          <IconButton
            title={alwaysOnTop ? "取消窗口置顶" : "窗口置顶"}
            aria-label="窗口置顶"
            onClick={() => setAlwaysOnTop(!alwaysOnTop)}
            className={alwaysOnTop ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]" : undefined}
          >
            <Pin className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            title="功能开关矩阵"
            aria-label="功能管理"
            onClick={() => navigate("featureManager")}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </IconButton>

          <div className="ml-1 flex items-center gap-0.5 border-l border-[var(--sg-divider)] pl-2">
            <IconButton
              aria-label="最小化窗口"
              onClick={() => void desktopBridge.windowControl("minimize")}
            >
              <Minus className="h-4 w-4" />
            </IconButton>
            <IconButton
              aria-label="最大化或还原窗口"
              onClick={() => void desktopBridge.windowControl("toggleMaximize")}
            >
              <Square className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton
              aria-label="关闭窗口"
              className="hover:bg-[#FEF2F2] hover:text-[#DC2626]"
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
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* 主体：极简 6 大主入口（常驻展开） */}
      <div className="flex min-h-0 flex-1 gap-3.5 p-3.5">
        <aside
          aria-label="助手主导航"
          className="sg-glass-panel flex w-[164px] shrink-0 flex-col justify-between rounded-[20px] p-2.5"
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
                    "flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-[13.5px] font-semibold transition-colors duration-150",
                    active
                      ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                      : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-[var(--sg-divider)] pt-2">
            <button
              type="button"
              aria-current={activePrimaryNav === "hostLink" ? "page" : undefined}
              onClick={() => setPrimaryAndTab("hostLink")}
              className={cn(
                "flex w-full items-center justify-between rounded-[14px] px-3 py-2.5 text-[13.5px] font-semibold transition-colors duration-150",
                activePrimaryNav === "hostLink"
                  ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                  : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
              )}
            >
              <span className="flex items-center gap-3">
                <Link2 className="h-4 w-4 shrink-0" />
                <span>上号联动</span>
              </span>
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  hostContext.connected ? "bg-[var(--sg-success)]" : "bg-[var(--sg-ink-2)]/35",
                )}
              />
            </button>

            <button
              type="button"
              aria-current={activePrimaryNav === "settings" ? "page" : undefined}
              onClick={() => setPrimaryAndTab("settings")}
              className={cn(
                "flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-[13.5px] font-semibold transition-colors duration-150",
                activePrimaryNav === "settings"
                  ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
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
