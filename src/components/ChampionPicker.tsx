import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Check, ChevronDown, Search, X } from "lucide-react";
import { ChampionAvatar } from "@/components/LoLAssets";
import {
  championDisplayName,
  getChampionNicknames,
  matchChampionSearch,
  SELECTABLE_CHAMPIONS,
  type SelectableChampionOption,
} from "@/data/lolAssets";
import { cn } from "@/design-system/components";

interface ChampionPickerProps {
  value: number;
  onChange: (championId: number) => void;
  options?: SelectableChampionOption[];
  ariaLabel?: string;
  placeholder?: string;
  /** 允许把已选槽位腾空（传回 0），用于选禁顺位与大乱斗候选池 */
  allowClear?: boolean;
  /** 下拉列表顶部「留空」选项文案 */
  emptyLabel?: string;
  className?: string;
}

interface PopoverRect {
  top: number;
  left: number;
  width: number;
  maxListHeight: number;
}

export const ChampionPicker: React.FC<ChampionPickerProps> = ({
  value,
  onChange,
  options = SELECTABLE_CHAMPIONS,
  ariaLabel = "选择英雄",
  placeholder = "搜索英雄名字 / 外号 / 同音字 / 英文...",
  allowClear = false,
  emptyLabel = "留空（暂不指定）",
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [popoverRect, setPopoverRect] = useState<PopoverRect | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    // 0 / 无效值表示「未选择」，不要回退到第一个英雄
    () => options.find((c) => c.id === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const hits = options.filter((c) => matchChampionSearch(c, q));
    // 字面精准/直出命中排在最前，同音字/拼音补全紧随其后
    const directScore = (c: SelectableChampionOption) => {
      const display = championDisplayName(c.label).toLowerCase();
      if (display === q || c.key.toLowerCase() === q) return 0;
      if (display.startsWith(q) || c.key.toLowerCase().startsWith(q)) return 1;
      if (display.includes(q) || c.key.toLowerCase().includes(q)) return 2;
      if (getChampionNicknames(c.key).some((a) => a.toLowerCase().includes(q))) return 3;
      return 4;
    };
    return [...hits].sort((a, b) => directScore(a) - directScore(b));
  }, [options, query]);

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 286);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const placeAbove = spaceBelow < 240 && spaceAbove > spaceBelow;
    const availableHeight = placeAbove ? spaceAbove : spaceBelow;
    const panelHeight = Math.min(324, Math.max(180, availableHeight));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const top = placeAbove ? Math.max(12, rect.top - panelHeight - 6) : rect.bottom + 6;
    setPopoverRect({
      top,
      left,
      width,
      maxListHeight: Math.max(120, panelHeight - 52),
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    setQuery("");
    setHighlightIndex(0);
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    // 面板通过 portal 挂到 body，焦点可能在搜索框、列表项或触发按钮上；
    // 在 document 上兜底监听 Esc，避免"焦点不在面板内就关不掉"。
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query]);

  const handleSelect = (champ: SelectableChampionOption) => {
    onChange(champ.id);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (highlightIndex + 1) % filtered.length;
      setHighlightIndex(next);
      listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = (highlightIndex - 1 + filtered.length) % filtered.length;
      setHighlightIndex(next);
      listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[highlightIndex] ?? filtered[0];
      if (target) handleSelect(target);
    }
  };

  const menuPortal =
    open && popoverRect
      ? createPortal(
          <div
            ref={menuRef}
            onKeyDown={handleKeyDown}
            style={{
              top: `${popoverRect.top}px`,
              left: `${popoverRect.left}px`,
              width: `${popoverRect.width}px`,
            }}
            className="fixed z-[95] overflow-hidden rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] shadow-[var(--sg-shadow-popover)] backdrop-blur-xl"
            role="dialog"
            aria-label={`${ariaLabel}搜索面板`}
          >
            {/* 顶部搜索框：支持名称与外号 */}
            <div className="border-b border-[var(--sg-divider)] bg-[var(--sg-surface-panel)] p-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--sg-ink-2)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={placeholder}
                  aria-label="搜索英雄外号或名字"
                  className="h-8 w-full rounded-[8px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-subtle)] pl-8 pr-12 text-[12px] text-[var(--sg-ink-0)] outline-none transition placeholder:text-[var(--sg-ink-2)] focus:border-[var(--sg-blue)]"
                />
                <span className="pointer-events-none absolute right-7 text-[10px] tabular-nums text-[var(--sg-ink-2)]">
                  {filtered.length}
                </span>
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2 rounded p-0.5 text-[var(--sg-ink-2)] hover:text-[var(--sg-ink-0)]"
                    aria-label="清空搜索"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* 英雄滚动列表：支持腾空（顶部置顶），每行前置英雄头像 */}
            <div
              ref={listRef}
              role="listbox"
              aria-label={ariaLabel}
              style={{ maxHeight: `${popoverRect.maxListHeight}px` }}
              className="sg-scroll overflow-y-auto p-1.5"
            >
              {allowClear && (!query.trim() || "留空暂不指定清空无".includes(query.trim())) ? (
                <button
                  type="button"
                  role="option"
                  aria-selected={value <= 0}
                  onClick={() => {
                    onChange(0);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={cn(
                    "mb-1 flex w-full items-center gap-2.5 rounded-[9px] border border-dashed border-[var(--sg-divider)] px-2.5 py-1.5 text-left transition-colors",
                    value <= 0
                      ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                      : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]",
                  )}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--sg-fill-2)] text-[var(--sg-ink-2)]">
                    <Ban className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium leading-tight">{emptyLabel}</div>
                    <div className="mt-0.5 truncate text-[10px] text-[var(--sg-ink-2)]">
                      腾空当前槽位，跳过此顺位
                    </div>
                  </div>
                  {value <= 0 ? <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" /> : null}
                </button>
              ) : null}
              {filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-[12px] text-[var(--sg-ink-2)]">
                  未找到匹配英雄，试试外号（如“风男”“瞎子”“诺手”）或英文名
                </div>
              ) : (
                filtered.map((champ, idx) => {
                  const isSelected = champ.id === value;
                  const isActive = idx === highlightIndex;
                  const aliases = getChampionNicknames(champ.key);
                  return (
                    <button
                      key={champ.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => handleSelect(champ)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-left transition-colors",
                        isSelected
                          ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                          : isActive
                            ? "bg-[var(--sg-row-hover)] text-[var(--sg-ink-0)]"
                            : "text-[var(--sg-ink-0)] hover:bg-[var(--sg-row-hover)]",
                      )}
                    >
                      <ChampionAvatar champRef={champ.id} name={championDisplayName(champ.label)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium leading-tight">
                          {championDisplayName(champ.label)}
                        </div>
                        {aliases.length > 0 ? (
                          <div className="mt-0.5 truncate text-[11px] text-[var(--sg-ink-2)]">
                            外号: {aliases.slice(0, 3).join(" / ")}
                          </div>
                        ) : (
                          <div className="mt-0.5 truncate text-[11px] text-[var(--sg-ink-2)]">
                            {champ.key}
                          </div>
                        )}
                      </div>
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          triggerRef.current?.closest("dialog") ?? document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-9 w-full min-w-0 items-center gap-2 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2.5 text-left text-[12px] text-[var(--sg-ink-0)] outline-none transition hover:border-[var(--sg-blue)]/45 focus-visible:border-[var(--sg-blue)] focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/20",
          open && "border-[var(--sg-blue)] ring-2 ring-[var(--sg-blue)]/20",
          className,
        )}
      >
        {selected ? (
          <ChampionAvatar champRef={selected.id} name={selected.label} size="xs" />
        ) : null}
        <span
          className={cn(
            "min-w-0 flex-1 truncate font-medium",
            !selected && "text-[var(--sg-ink-2)]",
          )}
        >
          {selected ? championDisplayName(selected.label) : allowClear ? "留空 · 点击选英雄" : "选择英雄"}
        </span>
        {allowClear && selected ? (
          <span
            role="button"
            tabIndex={-1}
            title="腾空此栏"
            aria-label={`腾空${ariaLabel}`}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onChange(0);
            }}
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-fill-2)] hover:text-[var(--sg-ink-0)]"
          >
            <X className="h-3 w-3" />
          </span>
        ) : null}
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-[var(--sg-ink-2)] transition-transform duration-150",
            open && "rotate-180 text-[var(--sg-blue)]",
          )}
        />
      </button>
      {menuPortal}
    </>
  );
};
