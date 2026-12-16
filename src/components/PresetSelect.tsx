import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/design-system/components";

interface PresetOption {
  id: string;
  label: string;
  tag?: string;
  preview?: React.ReactNode;
}

/** WeGame 风格方案下拉选择器：展示当前方案 + 小箭头，展开可切换流派并配合一键应用 */
export const PresetSelect = ({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: PresetOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = options.find((o) => o.id === value) ?? options[0];
  const hasMultiple = options.length > 1;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!active) return null;

  return (
    <div ref={rootRef} className={cn("relative min-w-0", className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={hasMultiple ? open : undefined}
        disabled={!hasMultiple}
        onClick={() => hasMultiple && setOpen((v) => !v)}
        className={cn(
          "flex h-7 w-full min-w-0 items-center justify-between gap-1.5 rounded-[8px] border px-2 text-left text-[11px] transition-colors",
          hasMultiple
            ? "cursor-pointer border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] text-[var(--sg-ink-0)] hover:border-[var(--sg-blue)]/45 hover:bg-[var(--sg-row-hover)]"
            : "cursor-default border-transparent bg-[var(--sg-glass-bg-soft)] text-[var(--sg-ink-1)]",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {active.tag ? (
            <span className="shrink-0 rounded bg-[var(--sg-blue-soft)] px-1 py-0.5 text-[10px] font-semibold leading-none text-[var(--sg-blue-deep)]">
              {active.tag}
            </span>
          ) : null}
          <span className="truncate font-medium">{active.label}</span>
        </span>
        {hasMultiple ? (
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 text-[var(--sg-ink-2)] transition-transform",
              open && "rotate-180",
            )}
          />
        ) : null}
      </button>

      {open && hasMultiple ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="rk-dropdown-surface sg-scroll absolute left-0 top-[calc(100%+4px)] z-[95] max-h-[280px] min-w-[260px] max-w-[min(360px,calc(100vw-24px))] overflow-y-auto rounded-[11px] p-1"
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
                  "flex w-full items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-left text-[11px] transition-colors",
                  selected
                    ? "bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                    : "text-[var(--sg-ink-0)] hover:bg-[var(--sg-row-hover)]",
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    {opt.tag ? (
                      <span className="shrink-0 rounded bg-[var(--sg-fill-2)] px-1 py-0.5 text-[10px] font-medium leading-none text-[var(--sg-ink-1)]">
                        {opt.tag}
                      </span>
                    ) : null}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {opt.preview ? <span className="flex items-center gap-1">{opt.preview}</span> : null}
                </span>
                {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
