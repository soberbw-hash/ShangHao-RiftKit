import { useEffect, useState, type ReactNode } from "react";
import { Eye, Keyboard, Plus, Settings2 } from "lucide-react";
import { Button, SectionCard, Switch } from "@/design-system/components";
import { useAppStore } from "@/stores/appStore";
import {
  DEFAULT_HUD_HOTKEYS,
  HOTKEY_FIELD,
  HUD_HOTKEY_ACTIONS,
  hotkeyLabel,
  keyEventToVk,
  type HudHotkeyAction,
} from "@/features/hud/hotkeys";

const Keycap = ({ children, faint }: { children: ReactNode; faint?: boolean }) => (
  <kbd
    className={
      faint
        ? "inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-1.5 text-[11px] font-semibold text-[var(--sg-ink-2)]"
        : "inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-[6px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-1.5 text-[11px] font-semibold text-[var(--sg-ink-0)]"
    }
  >
    {children}
  </kbd>
);

/** 主界面常驻提示：让玩家一眼看到局内有哪些快捷键，点设置直达修改页 */
export const HudHotkeyStrip = ({ demo = false }: { demo?: boolean } = {}) => {
  const stored = useAppStore((s) => s.hudHotkeys);
  const navigate = useAppStore((s) => s.navigate);
  const hudHotkeys = demo ? DEFAULT_HUD_HOTKEYS : stored;
  const scoreboard = hotkeyLabel(hudHotkeys.scoreboardVk);
  const detail = hotkeyLabel(hudHotkeys.detailVk);
  const build = hotkeyLabel(hudHotkeys.buildVk);

  const divider = <span aria-hidden className="hidden h-3.5 w-px shrink-0 bg-[var(--sg-divider)] sm:block" />;

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[12px] bg-[var(--sg-glass-bg-soft)] px-4 py-3">
      <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--sg-ink-1)]">
        <Keyboard className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
        局内快捷键
        {!hudHotkeys.enabled ? <span className="text-[var(--sg-warning)]">已关闭</span> : null}
      </div>
      {divider}
      <div className="flex items-center gap-2 text-[11px] text-[var(--sg-ink-2)]">
        <Keycap faint={!hudHotkeys.enabled}>{scoreboard}</Keycap>
        <span>本局战力</span>
      </div>
      {divider}
      <div className="flex items-center gap-2 text-[11px] text-[var(--sg-ink-2)]">
        <Keycap faint={!hudHotkeys.enabled}>{scoreboard}</Keycap>
        <Plus className="h-3 w-3 text-[var(--sg-ink-2)]" />
        <Keycap faint={!hudHotkeys.enabled}>{detail}</Keycap>
        <span>战况分析</span>
      </div>
      {divider}
      <div className="flex items-center gap-2 text-[11px] text-[var(--sg-ink-2)]">
        <Keycap faint={!hudHotkeys.enabled}>{build}</Keycap>
        <span>出装跟随</span>
      </div>
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          title="设置局内快捷键"
          onClick={() => { if (!demo) navigate("settings"); }}
          className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-[11px] text-[var(--sg-blue-deep)] transition hover:bg-[var(--sg-row-hover)]"
        >
          <Settings2 className="h-3.5 w-3.5" />
          设置
        </button>
      </div>
    </div>
  );
};

/** 设置页：总开关 + 三个可改键位。捕获浏览器 keydown，只保存 VK。 */
export const HudHotkeySettings = () => {
  const hudHotkeys = useAppStore((s) => s.hudHotkeys);
  const setHudHotkeys = useAppStore((s) => s.setHudHotkeys);
  const pushToast = useAppStore((s) => s.pushToast);
  const [capturing, setCapturing] = useState<HudHotkeyAction | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === "Escape") {
        setCapturing(null);
        return;
      }
      const vk = keyEventToVk(event);
      if (vk === null) return;
      const occupied = HUD_HOTKEY_ACTIONS.find((action) => {
        if (action.id === capturing) return false;
        const other = hudHotkeys[HOTKEY_FIELD[action.id]];
        return (action.id === "scoreboard" ? other || 0x09 : other) === vk;
      });
      if (occupied) {
        pushToast({
          tone: "warning",
          title: `这个键已经被「${occupied.label}」占用`,
          detail: "换一个键，或先取消原来的绑定。",
        });
        return;
      }
      setHudHotkeys({ ...hudHotkeys, [HOTKEY_FIELD[capturing]]: vk });
      setCapturing(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturing, hudHotkeys, pushToast, setHudHotkeys]);

  return (
    <SectionCard
      title="局内快捷键"
      description="只读取按键状态，不模拟按键、不改游戏设置。"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-[var(--sg-ink-0)]">启用局内快捷键</div>
          <div className="mt-0.5 text-[11px] text-[var(--sg-ink-2)]">
            关闭后局内面板不再显示。
          </div>
        </div>
        <Switch
          checked={hudHotkeys.enabled}
          onChange={(enabled) => setHudHotkeys({ ...hudHotkeys, enabled })}
          ariaLabel="开关局内快捷键"
        />
      </div>

      {hudHotkeys.enabled ? (
        <div className="mt-3 space-y-1.5 border-t border-[var(--sg-divider)] pt-3">
          {HUD_HOTKEY_ACTIONS.map((action) => {
            const vk = hudHotkeys[HOTKEY_FIELD[action.id]];
            const active = capturing === action.id;
            return (
              <div
                key={action.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[var(--sg-ink-0)]">{action.label}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--sg-ink-2)]">{action.description}</div>
                </div>
                <button
                  type="button"
                  aria-label={`修改${action.label}快捷键`}
                  onClick={() => setCapturing(active ? null : action.id)}
                  className={
                    active
                      ? "rounded-[8px] border border-[var(--sg-blue)] bg-[var(--sg-blue)]/10 px-2.5 py-1 text-[11px] font-medium text-[var(--sg-blue-deep)]"
                      : "rounded-[8px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--sg-ink-0)] transition hover:border-[var(--sg-blue)]"
                  }
                >
                  {active ? "请按任意键…" : hotkeyLabel(vk)}
                </button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="max-w-[420px] text-[11px] leading-[17px] text-[var(--sg-ink-2)]">
              战况键默认跟随计分板（Tab）；Esc 用于收起面板，不能绑定。
            </p>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="验收用：不用开局查看所有游戏叠加界面"
                onClick={() => { window.location.href = `${window.location.pathname}?mode=panel-preview`; }}
              >
                <Eye className="h-3.5 w-3.5" /> 界面预览
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCapturing(null);
                  setHudHotkeys({ ...DEFAULT_HUD_HOTKEYS });
                  pushToast({ tone: "info", title: "快捷键已恢复默认" });
                }}
              >
                恢复默认
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </SectionCard>
  );
};
