import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/design-system/components";

interface PresetOption {
  id: string;
  label: string;
  tag?: string;
  preview?: ReactNode;
}

/**
 * WeGame 风格方案下拉选择器：一个长条里从左到右是「标签 + 方案名 + 小图标（可选）+ 箭头」。
 * - 默认用 fixed 浮层（portal）：不撑开页面、不触发滚动，空间不够自动向上翻；
 * - inline=true 时在长条下方展开并撑开容器（悬浮窗靠窗口自适应高度来完整显示）。
 */
export const PresetSelect = ({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  icons,
  inline = false,
}: {
  options: PresetOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
  /** 长条内右侧的当前方案小图标 */
  icons?: ReactNode;
  /** 在长条下方内联展开（用于悬浮窗自动长高） */
  inline?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, width: 240, top: 0, bottom: 0, maxH: 300, up: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const active = options.find((o) => o.id === value) ?? options[0];
  const hasMultiple = options.length > 1;

  useLayoutEffect(() => {
    if (!open || inline) return;
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gap = 6;
    const margin = 8;
    const needed = Math.min(360, options.length * 48 + 10);
    const below = window.innerHeight - r.bottom - gap - margin;
    const above = r.top - gap - margin;
    const up = below < needed && above > below;
    const width = Math.max(r.width, 240);
    const left = Math.max(margin, Math.min(r.left, window.innerWidth - width - margin));
    setPos({
      left,
      width,
      top: r.bottom + gap,
      bottom: window.innerHeight - r.top + gap,
      maxH: Math.max(140, Math.min(needed, up ? above : below)),
      up,
    });
  }, [open, inline, options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);

    // inline 模式的下拉会把容器/悬浮窗撑高，窗口随之触发 resize；
    // 在这里监听 resize 会刚展开就被自己关掉（悬浮窗里表现为「点不开符文/出装」）。
    // 非 inline 的 fixed 浮层才需要在窗口尺寸/外部滚动变化时收起。
    let cleanupViewport: (() => void) | undefined;
    if (!inline) {
      const close = () => setOpen(false);
      const onScroll = (e: Event) => {
        const t = e.target as Node | null;
        if (t && (rootRef.current?.contains(t) || menuRef.current?.contains(t))) return;
        close();
      };
      window.addEventListener("resize", close);
      window.addEventListener("scroll", onScroll, true);
      cleanupViewport = () => {
        window.removeEventListener("resize", close);
        window.removeEventListener("scroll", onScroll, true);
      };
    }
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      cleanupViewport?.();
    };
  }, [open, inline]);

  if (!active) return null;

  const menu = open && hasMultiple ? (
    <div
      ref={menuRef}
      role="listbox"
      aria-label={ariaLabel}
      className={cn(
        "rk-dropdown-surface sg-scroll overflow-y-auto rounded-[11px] p-1",
        inline ? "mt-1 w-full" : "fixed z-[130]",
      )}
      style={
        inline
          ? { maxHeight: 300 }
          : ({
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxH,
              ...(pos.up ? { bottom: pos.bottom } : { top: pos.top }),
            } as CSSProperties)
      }
    >
      {options.map((opt) => {
        const selected = opt.id === active.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => {
              onChange(opt.id);
              setOpen(false);
            }}
            className={cn(
              "flex h-[48px] w-full items-center justify-between gap-2 rounded-[8px] px-2 text-left text-[11px] transition-colors",
              selected
                ? "bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                : "text-[var(--sg-ink-0)] hover:bg-[var(--sg-row-hover)]",
            )}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex h-4 min-w-0 items-center gap-1.5">
                {opt.tag ? (
                  <span className="shrink-0 rounded bg-[var(--sg-fill-2)] px-1 py-0.5 text-[10px] font-medium leading-none text-[var(--sg-ink-1)]">
                    {opt.tag}
                  </span>
                ) : null}
                <span className="truncate leading-none">{opt.label}</span>
              </span>
              {opt.preview ? (
                <span className="flex h-5 items-center gap-1 overflow-hidden">{opt.preview}</span>
              ) : null}
            </span>
            {selected ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
            ) : (
              <span className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <div ref={rootRef} className={cn("relative min-w-0", className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={hasMultiple ? open : undefined}
        disabled={!hasMultiple}
        onClick={() => hasMultiple && setOpen((v) => !v)}
        className={cn(
          "flex h-9 w-full min-w-0 items-center gap-1.5 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 text-left text-[11px] text-[var(--sg-ink-0)] transition-colors",
          hasMultiple
            ? "cursor-pointer hover:border-[var(--sg-blue)]/45 hover:bg-[var(--sg-row-hover)]"
            : "cursor-default",
        )}
      >
        {active.tag ? (
          <span className="shrink-0 rounded bg-[var(--sg-blue-soft)] px-1 py-0.5 text-[10px] font-semibold leading-none text-[var(--sg-blue-deep)]">
            {active.tag}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate font-medium">{active.label}</span>
        {icons ? <span className="flex shrink-0 items-center gap-[3px]">{icons}</span> : null}
        {hasMultiple ? (
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 text-[var(--sg-ink-2)] transition-transform",
              open && "rotate-180",
            )}
          />
        ) : null}
      </button>

      {menu ? (inline ? menu : createPortal(menu, document.body)) : null}
    </div>
  );
};
