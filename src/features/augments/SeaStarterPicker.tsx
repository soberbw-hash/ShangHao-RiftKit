import { useMemo, useRef } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { ItemIcon } from "@/components/LoLAssets";
import { ITEMS_DB } from "@/data/knowledgeBase";
import { Button, IconButton } from "@/design-system/components";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { ChampionMeta } from "@/types/domain";
import {
  resolveSeaStarterItems,
  SEA_STARTER_CANDIDATES,
  type BuildPreset,
  type SeaStarterMode,
} from "./shop";

const MODE_OPTIONS: Array<{ id: SeaStarterMode; label: string; desc: string }> = [
  { id: "guardian", label: "950 守护者 + 散件", desc: "按定位配 950G 守护者神器，顺带首件散件与草鞋（默认）" },
  { id: "rush", label: "直憋首件大件", desc: "不放守护者，出门直接展示首件大件与核心合成散件" },
  { id: "custom", label: "自定义自选", desc: "自己勾选最多 6 件海斗出门常用件，绝不混入红药水" },
  { id: "off", label: "不导出门装", desc: "商店第一栏直接排首选六神装，整页全是一水儿六神流派" },
];

const GOLD_BY_NAME = new Map(ITEMS_DB.map((it) => [it.name, it.gold]));

export function SeaStarterPicker({
  hero,
  pickedPreset,
  compact = false,
}: {
  hero: ChampionMeta;
  pickedPreset?: BuildPreset;
  compact?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const prophetConfig = useAppStore((s) => getActiveAccount(s).prophetConfig);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);

  const mode: SeaStarterMode = prophetConfig.seaStarterMode ?? "guardian";
  const customItems = useMemo(() => prophetConfig.seaStarterItems ?? [], [prophetConfig.seaStarterItems]);

  const previewItems = useMemo(
    () => resolveSeaStarterItems(hero, pickedPreset, { mode, customItems }),
    [hero, pickedPreset, mode, customItems],
  );

  const setMode = (nextMode: SeaStarterMode) => {
    updateActiveAccount((acc) => {
      let nextCustom = acc.prophetConfig.seaStarterItems ?? [];
      if (nextMode === "custom" && nextCustom.length === 0) {
        nextCustom = resolveSeaStarterItems(hero, pickedPreset, { mode: "guardian" });
      }
      return {
        ...acc,
        prophetConfig: {
          ...acc.prophetConfig,
          seaStarterMode: nextMode,
          seaStarterItems: nextCustom,
        },
      };
    });
  };

  const toggleCustomItem = (name: string) => {
    updateActiveAccount((acc) => {
      const current = acc.prophetConfig.seaStarterItems ?? [];
      const exists = current.includes(name);
      const next = exists
        ? current.filter((n) => n !== name)
        : current.length < 6
          ? [...current, name]
          : current;
      return {
        ...acc,
        prophetConfig: {
          ...acc.prophetConfig,
          seaStarterMode: "custom",
          seaStarterItems: next,
        },
      };
    });
  };

  const modeLabel = MODE_OPTIONS.find((m) => m.id === mode)?.label ?? "950 守护者";

  return (
    <>
      <div
        className={`flex items-center justify-between gap-2 rounded-[8px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] ${
          compact ? "px-2 py-1" : "px-2.5 py-1.5"
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-[11px] font-medium text-[var(--sg-ink-1)]">海斗出门</span>
          {previewItems.length > 0 ? (
            <div className="flex items-center gap-1">
              {previewItems.slice(0, 5).map((name) => (
                <span key={name} title={`${name}${GOLD_BY_NAME.get(name) ? ` (${GOLD_BY_NAME.get(name)}G)` : ""}`}>
                  <ItemIcon itemRef={name} size="xs" />
                </span>
              ))}
            </div>
          ) : (
            <span className="truncate text-[11px] text-[var(--sg-ink-2)]">已关闭（首栏直出六神）</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--sg-blue-deep)] transition-colors hover:border-[var(--sg-blue)]/45"
          title={`当前：${modeLabel}，点击单独设置海斗出门装`}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>{mode === "custom" ? "自选出门" : mode === "rush" ? "直憋大件" : mode === "off" ? "未导出门" : "单独设置"}</span>
        </button>
      </div>

      <dialog
        ref={dialogRef}
        className="archmage"
        aria-label="海斗出门装单独设置"
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <header>
          <div className="flex items-center gap-2">
            <strong>海斗出门装设置</strong>
            <span className="rounded-full bg-[var(--sg-blue-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--sg-blue-deep)]">
              始终置顶 · 不推红药水与红水晶
            </span>
          </div>
          <IconButton size="sm" aria-label="关闭" onClick={() => dialogRef.current?.close()}>
            <X className="h-4 w-4" />
          </IconButton>
        </header>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`rounded-[10px] border p-2.5 text-left transition-colors ${
                    active
                      ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)]"
                      : "border-[var(--sg-divider)] bg-[var(--sg-fill-1)] hover:bg-[var(--sg-row-hover)]"
                  }`}
                >
                  <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">{opt.label}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[var(--sg-ink-2)]">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--sg-ink-2)]">
              <span>商店第一栏预览（★ {hero.name} · 海斗出门装）</span>
              <span>{previewItems.length} / 6 件</span>
            </div>
            {previewItems.length > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {previewItems.map((name) => (
                  <div
                    key={name}
                    className="flex items-center gap-1.5 rounded-[8px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 py-1 text-[11px]"
                  >
                    <ItemIcon itemRef={name} size="xs" />
                    <span className="font-medium text-[var(--sg-ink-0)]">{name}</span>
                    {GOLD_BY_NAME.get(name) ? (
                      <span className="tabular-nums text-[10px] text-[var(--sg-ink-2)]">{GOLD_BY_NAME.get(name)}G</span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-1.5 text-[12px] text-[var(--sg-ink-1)]">
                已关闭出门栏：商店第一栏直接显示「★ {hero.name} · {pickedPreset?.label ?? "首选流派"}」
              </div>
            )}
          </div>

          {mode === "custom" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--sg-ink-2)]">
                <span>点击选择海斗出门装（已剔除红药水 / 红水晶，最多 6 件）</span>
                <span className="tabular-nums">已选 {customItems.length} / 6</span>
              </div>
              <div className="grid max-h-[220px] grid-cols-4 gap-1.5 overflow-y-auto pr-1">
                {SEA_STARTER_CANDIDATES.map((cand) => {
                  const picked = customItems.includes(cand.name);
                  const gold = GOLD_BY_NAME.get(cand.name);
                  return (
                    <button
                      key={cand.name}
                      type="button"
                      onClick={() => toggleCustomItem(cand.name)}
                      className={`flex items-center gap-1.5 rounded-[8px] border px-2 py-1.5 text-left text-[11px] transition-colors ${
                        picked
                          ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                          : "border-[var(--sg-divider)] bg-[var(--sg-glass-bg-strong)] text-[var(--sg-ink-0)] hover:border-[var(--sg-blue)]/40"
                      }`}
                    >
                      <ItemIcon itemRef={cand.name} size="xs" />
                      <span className="min-w-0 flex-1 truncate font-medium">{cand.name}</span>
                      {gold ? <span className="shrink-0 tabular-nums text-[10px] text-[var(--sg-ink-2)]">{gold}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button size="sm" variant="primary" onClick={() => dialogRef.current?.close()}>
              完成
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
