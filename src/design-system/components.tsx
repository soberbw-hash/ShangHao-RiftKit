import React, { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Info, Loader2, Sparkles, X } from "lucide-react";

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export const BrandMark = ({ size = "sm" }: { size?: "sm" | "md" | "lg" }) => {
  const dim =
    size === "lg"
      ? "h-12 w-12 rounded-[14px]"
      : size === "md"
        ? "h-9 w-9 rounded-[11px]"
        : "h-7 w-7 rounded-[9px]";
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden border border-white/35 bg-[#09142c] shadow-[0_6px_16px_rgba(12,26,56,0.28)]",
        dim,
      )}
      aria-label="上号 · 峡谷工具箱"
    >
      <img
        src="/icon.png"
        alt="上号 · 峡谷工具箱"
        className="h-full w-full object-cover"
        draggable={false}
      />
    </div>
  );
};

export const GlassPanel = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  /**
   * 内容面板：实心表面 + 1px 发丝线，不做 backdrop blur、不加投影。
   * 玻璃材质只留给窗口 chrome（标题栏 / 侧栏 / 悬浮窗），
   * 否则每一层卡片都在"模糊+描边+投影"，界面会和内容抢注意力。
   */
  <div
    className={cn(
      "rounded-[12px] border border-[var(--sg-hairline)] bg-[var(--sg-content-surface)] shadow-[var(--sg-content-shadow)] transition-colors duration-200",
      className,
    )}
  >
    {children}
  </div>
);

export const InfoHint = ({ text, label = "详细说明" }: { text: string; label?: string }) => {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [placeAbove, setPlaceAbove] = useState(false);
  const timerRef = useRef<number | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const show = (immediate = false) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const updateAndOpen = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (rect) {
        setAlignRight(rect.left + 296 > window.innerWidth - 16);
        setPlaceAbove(window.innerHeight - rect.bottom < 140);
      }
      setOpen(true);
    };
    if (immediate) updateAndOpen();
    else timerRef.current = window.setTimeout(updateAndOpen, 220);
  };
  const hide = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setOpen(false);
  };
  useEffect(() => () => { if (timerRef.current !== null) window.clearTimeout(timerRef.current); }, []);
  return (
    <span
      ref={anchorRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => show(false)}
      onMouseLeave={hide}
      onFocus={() => show(true)}
      onBlur={hide}
    >
      <button
        type="button"
        aria-label={label}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-blue-soft)] hover:text-[var(--sg-blue-deep)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <span
          role="tooltip"
          className={cn(
            "sg-glass-panel-strong pointer-events-none absolute z-50 w-[280px] max-w-[calc(100vw-32px)] rounded-[12px] px-3 py-2 text-[12px] font-normal leading-relaxed text-[var(--sg-ink-1)]",
            // 往右让开一个图标宽度，避免鼠标压在气泡首字上
            alignRight ? "right-[26px]" : "left-[26px]",
            placeAbove ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
          )}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
};

/**
 * 单行/多行截断文本：默认收起，鼠标悬停或键盘聚焦时用浮层展示完整内容。
 * 用途是让说明文字"缩进去"——不因为一句长解释把卡片撑高、也不在末尾掉一个孤字。
 * 只有真的被截断时才可悬停（未截断时不该有可交互暗示）。
 */
export const ClampText = ({
  text,
  lines = 1,
  className,
}: {
  text: string;
  lines?: 1 | 2 | 3;
  className?: string;
}) => {
  const [overflows, setOverflows] = useState(false);
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [placeAbove, setPlaceAbove] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const clampRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = clampRef.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollHeight - el.clientHeight > 1);
    measure();
    // 窗口尺寸变化时重新判断，避免"宽屏没截断却显示可悬停"
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, lines]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const show = () => {
    if (!overflows) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (rect) {
        setAlignRight(rect.left + 320 > window.innerWidth - 16);
        setPlaceAbove(window.innerHeight - rect.bottom < 110);
      }
      setOpen(true);
    }, 180);
  };

  const hide = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setOpen(false);
  };

  return (
    <span
      ref={anchorRef}
      className="relative block min-w-0"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      tabIndex={overflows ? 0 : -1}
    >
      <span
        ref={clampRef}
        className={cn(
          lines === 1 ? "line-clamp-1" : lines === 2 ? "line-clamp-2" : "line-clamp-3",
          "sg-pretty block",
          overflows && "cursor-help",
          className,
        )}
      >
        {text}
      </span>
      {open && overflows ? (
        <span
          role="tooltip"
          className={cn(
            "sg-glass-panel-strong pointer-events-none absolute z-50 w-[300px] max-w-[calc(100vw-32px)] rounded-[12px] px-3 py-2 text-[12px] font-normal leading-relaxed text-[var(--sg-ink-1)]",
            alignRight ? "right-0" : "left-0",
            placeAbove ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
          )}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
};

export const SectionCard = ({
  title,
  description,
  headerAction,
  children,
  className,
}: {
  title: string;
  description?: string;
  headerAction?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) => (
  <GlassPanel className={cn("px-4 py-3.5", className)}>
    <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-2", children ? "mb-3" : "")}>
      <div className="flex min-w-[180px] flex-1 items-center gap-1.5">
        <h3 className="truncate text-[15px] font-semibold tracking-[-0.012em] text-[var(--sg-ink-0)]">
          {title}
        </h3>
        {/* 说明默认不占版面：标题已足够清楚，细节收进 ⓘ */}
        {description ? <InfoHint text={description} label={`${title}说明`} /> : null}
      </div>
      {headerAction ? <div className="shrink-0 pt-0.5">{headerAction}</div> : null}
    </div>
    {children}
  </GlassPanel>
);

/**
 * 可折叠卡片：默认收起，只露标题 + 一行说明 + 右侧摘要。
 * 用于把"不常用但必须存在"的设置收起来，降低首屏信息密度。
 */
export const CollapsibleCard = ({
  title,
  description,
  summary,
  headerAction,
  defaultOpen = false,
  children,
  className,
}: {
  title: string;
  description?: string;
  summary?: string;
  headerAction?: React.ReactNode;
  defaultOpen?: boolean;
  children?: React.ReactNode;
  className?: string;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <GlassPanel className={cn("px-4 py-3", className)}>
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="min-w-0 flex-1 rounded-[8px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40"
        >
          <h3 className="truncate text-[15px] font-semibold tracking-[-0.012em] text-[var(--sg-ink-0)]">
            {title}
          </h3>
          {description ? <InfoHint text={description} label={`${title}说明`} /> : null}
        </button>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {headerAction}
          {!headerAction && summary ? (
            <span className="hidden text-[11px] text-[var(--sg-ink-2)] sm:inline">{summary}</span>
          ) : null}
          <button
            type="button"
            aria-label={open ? "收起" : "展开"}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-[8px] text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40"
          >
            <ChevronDown
              className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")}
            />
          </button>
        </div>
      </div>
      {open ? (
        <div id={panelId} className="sg-pop-in mt-3">
          {children}
        </div>
      ) : null}
    </GlassPanel>
  );
};

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "border border-[#4A96EE] bg-[linear-gradient(180deg,#62B1FF_0%,#438FEA_100%)] text-white shadow-[0_7px_18px_rgba(47,111,204,.2),inset_0_1px_0_rgba(255,255,255,.38)] hover:brightness-[1.03]",
  secondary:
    "border border-transparent bg-[var(--sg-fill-1)] text-[var(--sg-ink-0)] hover:bg-[var(--sg-fill-2)]",
  ghost:
    "border border-transparent bg-transparent text-[var(--sg-ink-1)] hover:border-[var(--sg-glass-stroke)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
  danger:
    "border border-[#E85252] bg-[linear-gradient(180deg,#FF7070,#E94B4B)] text-white shadow-[0_7px_18px_rgba(220,38,38,.18),inset_0_1px_0_rgba(255,255,255,.36)] hover:brightness-[1.03]",
};

export const Button = ({
  variant = "secondary",
  size = "md",
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) => (
  <button
    type={type}
    className={cn(
      "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] font-medium transition-[background,border-color,box-shadow,filter,transform] duration-150 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40",
      size === "sm" ? "h-8 px-3 text-[12px]" : "h-9 px-3.5 text-[13px]",
      variantStyles[variant],
      className,
    )}
    {...props}
  >
    {children}
  </button>
);

export const IconButton = ({
  size = "md",
  className,
  children,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: "xs" | "sm" | "md" | "title" }) => {
  const sizeClass =
    size === "xs"
      ? "h-6 w-6 rounded-[8px]"
      : size === "sm"
        ? "h-7 w-7 rounded-[9px]"
        : size === "title"
          // 标题栏按钮用 px 而不是 rem：根字号是 13px，rem 尺寸会比预期小一圈
          ? "h-[30px] w-[30px] rounded-[9px]"
          : "h-8 w-8 rounded-[10px]";
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-transparent text-[var(--sg-ink-1)] transition-[background,border-color,color,transform] duration-150 hover:border-[var(--sg-glass-stroke)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)] active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40",
        sizeClass,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const Switch = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={cn(
      "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-[background,border-color,opacity] duration-150 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/45",
      checked
        ? "border-[#4A96EE] bg-[linear-gradient(180deg,#62B3FF,#3D8FEE)] shadow-[inset_0_1px_2px_rgba(255,255,255,0.28),0_2px_8px_rgba(61,143,238,0.25)]"
        : "sg-switch-off border-[var(--sg-glass-stroke)]",
    )}
  >
    <span
      className={cn(
        "absolute left-1 h-5 w-5 rounded-full border border-white bg-[linear-gradient(180deg,#fff,#f3f7fb)] shadow-[0_3px_8px_rgba(17,24,39,0.2)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        checked ? "translate-x-5" : "translate-x-0",
      )}
    />
  </button>
);

export const Input = ({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    className={cn(
      "h-9 w-full rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 text-[13px] text-[var(--sg-ink-0)] placeholder:text-[var(--sg-ink-2)] outline-none transition focus:border-[var(--sg-blue)] focus:ring-2 focus:ring-[var(--sg-blue)]/20",
      className,
    )}
    {...props}
  />
);

export const Select = ({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select
    className={cn(
      "h-9 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 text-[13px] text-[var(--sg-ink-0)] outline-none transition focus:border-[var(--sg-blue)] focus:ring-2 focus:ring-[var(--sg-blue)]/20",
      className,
    )}
    {...props}
  >
    {children}
  </select>
);

export const Slider = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  ariaLabel,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (next: number) => void;
  ariaLabel?: string;
}) => {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(Number(e.target.value))}
      className="sg-slider w-full"
      style={{ "--slider-progress": `${pct}%` } as React.CSSProperties}
    />
  );
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  title,
}: {
  options: Array<{ value: T; label: string; badge?: string | number }>;
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex flex-wrap items-center gap-0.5 rounded-[14px] bg-[var(--sg-fill-1)] p-1",
        disabled && "opacity-55",
      )}
      title={title}
      aria-disabled={disabled || undefined}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-[background,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40",
              disabled ? "cursor-not-allowed" : "active:scale-[0.97]",
              active
                ? "bg-[var(--sg-glass-bg-strong)] text-[var(--sg-blue-deep)] shadow-[0_2px_8px_rgba(63,102,160,0.12)] ring-1 ring-[var(--sg-blue)]/15"
                : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
            )}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined ? (
              <span className="rounded-full bg-[var(--sg-blue-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--sg-blue-deep)]">
                {opt.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export type PillTone = "neutral" | "blue" | "success" | "warning" | "danger";

const toneClasses: Record<PillTone, string> = {
  neutral: "border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] text-[var(--sg-ink-1)]",
  blue: "border-[var(--sg-blue)]/30 bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]",
  success: "border-[var(--sg-success)]/30 bg-[var(--sg-success-soft)] text-[var(--sg-success)]",
  warning: "border-[var(--sg-warning)]/35 bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]",
  danger: "border-[var(--sg-danger)]/35 bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]",
};

export const StatusPill = ({
  tone = "neutral",
  dot = false,
  children,
  className,
}: {
  tone?: PillTone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}) => (
  <span
    className={cn(
      "inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium leading-none",
      toneClasses[tone],
      className,
    )}
  >
    {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
    {children}
  </span>
);

export const EmptyState = ({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) => (
  <div className="flex flex-col items-center justify-center rounded-[12px] bg-[var(--sg-glass-bg-soft)] px-6 py-8 text-center">
    <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]">
      {icon ?? <Sparkles className="h-4.5 w-4.5" />}
    </div>
    <div className="text-[14px] font-semibold text-[var(--sg-ink-0)]">{title}</div>
    {/* 空态说明直接可见，但最多两行——更长的解释收进悬停浮层，避免把空态撑成一段散文 */}
    {description ? (
      <ClampText
        text={description}
        lines={2}
        className="mt-1.5 max-w-[46ch] text-center text-[12px] leading-relaxed text-[var(--sg-ink-2)]"
      />
    ) : null}
    {action ? <div className="mt-3">{action}</div> : null}
  </div>
);

export const SkeletonBlock = ({ className }: { className?: string }) => (
  <div
    className={cn(
      "animate-pulse rounded-[12px] bg-[var(--sg-glass-stroke)]/40",
      className,
    )}
  />
);

export interface RichTooltipSection {
  label: string;
  value: string;
}

/**
 * 360ms 悬停延迟 + 键盘 Focus 支持 + 视口边缘自适应，不遮挡右侧开关
 */
export const FeatureHoverPopover = ({
  title,
  summary,
  sections,
  children,
}: {
  title: string;
  summary: string;
  sections: RichTooltipSection[];
  children: React.ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const [placeAbove, setPlaceAbove] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const timerRef = useRef<number | null>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const openWithDelay = (immediate = false) => {
    clearTimer();
    const updatePosition = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (rect) {
        setPlaceAbove(window.innerHeight - rect.bottom < 220);
        setAlignRight(rect.left + 356 > window.innerWidth - 16);
      }
      setOpen(true);
    };
    if (immediate) {
      updatePosition();
    } else {
      timerRef.current = window.setTimeout(updatePosition, 360);
    }
  };

  const closeNow = () => {
    clearTimer();
    setOpen(false);
  };

  useEffect(() => () => clearTimer(), []);

  return (
    <div
      ref={anchorRef}
      className="relative min-w-0 flex-1"
      onMouseEnter={() => openWithDelay(false)}
      onMouseLeave={closeNow}
      onFocus={() => openWithDelay(true)}
      onBlur={closeNow}
      aria-describedby={open ? tooltipId : undefined}
    >
      {children}
      {open ? (
        <div
          id={tooltipId}
          role="tooltip"
          className={cn(
            "sg-glass-panel-strong pointer-events-none absolute z-50 w-[340px] max-w-[calc(100vw-32px)] rounded-[16px] p-3 text-left",
            alignRight ? "right-0" : "left-0",
            placeAbove ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]",
          )}
        >
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
            <span>{title}</span>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-[var(--sg-ink-1)]">{summary}</p>
          <div className="mt-2.5 grid gap-1.5 border-t border-[var(--sg-divider)] pt-2">
            {sections.map((sec) => (
              <div key={sec.label} className="flex gap-2 text-[11px] leading-snug">
                <span className="w-[74px] shrink-0 font-medium text-[var(--sg-ink-2)]">
                  {sec.label}
                </span>
                <span className="min-w-0 flex-1 text-[var(--sg-ink-1)]">{sec.value}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  tone: "info" | "success" | "warning" | "danger";
  title: string;
  detail?: string;
  /** 可选操作按钮，用于「提示 + 一键跳转到该去的地方」 */
  action?: ToastAction;
}

export const ToastStack = ({
  items,
  onDismiss,
}: {
  items: ToastItem[];
  onDismiss: (id: string) => void;
}) => {
  if (items.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[320px] flex-col gap-2"
      aria-live="polite"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className="sg-glass-panel-strong sg-toast-in pointer-events-auto flex items-start gap-2.5 rounded-[16px] p-3"
        >
          {item.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sg-success)]" />
          ) : item.tone === "danger" || item.tone === "warning" ? (
            <AlertCircle
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                item.tone === "danger" ? "text-[var(--sg-danger)]" : "text-[var(--sg-warning)]",
              )}
            />
          ) : (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">{item.title}</div>
            {item.detail ? (
              <div className="sg-pretty mt-0.5 text-[11px] leading-relaxed text-[var(--sg-ink-2)]">
                {item.detail}
              </div>
            ) : null}
            {item.action ? (
              <button
                type="button"
                onClick={() => {
                  item.action?.onClick();
                  onDismiss(item.id);
                }}
                className="mt-1.5 inline-flex items-center gap-1 rounded-[8px] bg-[var(--sg-blue-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--sg-blue-deep)] transition hover:brightness-95"
              >
                {item.action.label}
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            className="text-[var(--sg-ink-2)] hover:text-[var(--sg-ink-0)]"
            aria-label="关闭通知"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
