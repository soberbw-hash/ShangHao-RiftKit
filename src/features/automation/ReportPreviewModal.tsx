import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Eye, GripVertical, Puzzle, RotateCcw, X } from "lucide-react";
import { Button } from "@/design-system/components";
import {
  buildTidyLobbyReport,
  DEFAULT_LOBBY_REPORT_FORMAT,
  DEFAULT_REPORT_BLOCK_ORDER,
  estimateDisplayUnits,
  LOBBY_REPORT_PRESETS,
  resolveEffectiveReportFormat,
  type ComputedScoutSlot,
  type LobbyReportBlockId,
  type LobbyReportFormatConfig,
} from "@/features/prophet/chatReportFormatter";
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { HorseTierRule, MatchParticipantStats } from "@/types/domain";

function makeSampleMatch(kills: number, deaths: number, assists: number, win: boolean, idx: number): MatchParticipantStats {
  return {
    puuid: `preview-${idx}`,
    summonerName: `示例${idx}`,
    tag: "CN",
    teamId: 100,
    championId: 103,
    championName: "阿狸",
    role: "MID",
    archetype: "mage",
    mode: "ranked_solo",
    win,
    durationSec: 1800,
    kills,
    deaths,
    assists,
    cs: 210,
    gold: 13200,
    damageDealt: 27000,
    damageTaken: 16000,
    visionScore: 26,
    teamKills: 28,
    teamDamage: 92000,
    items: [],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt: new Date(Date.now() - idx * 3600_000).toISOString(),
  };
}

function buildPreviewSlots(horseTiers: HorseTierRule[]): ComputedScoutSlot[] {
  const samples = [
    {
      floor: 1,
      role: "JUNGLE",
      isSelf: true,
      tierIdx: 0,
      score: 815,
      wr: 66.7,
      kda: 12.6,
      recent: [
        [8, 2, 7, true],
        [12, 1, 6, true],
        [9, 3, 11, true],
        [7, 2, 8, true],
        [5, 4, 9, false],
      ] as Array<[number, number, number, boolean]>,
    },
    {
      floor: 2,
      role: "TOP",
      isSelf: false,
      tierIdx: 1,
      score: 710,
      wr: 58.3,
      kda: 10.5,
      recent: [
        [6, 2, 5, true],
        [10, 3, 4, true],
        [4, 5, 6, false],
        [7, 1, 8, true],
      ] as Array<[number, number, number, boolean]>,
    },
    {
      floor: 3,
      role: "MID",
      isSelf: false,
      tierIdx: 2,
      score: 605,
      wr: 53.3,
      kda: 8.7,
      recent: [
        [7, 3, 6, true],
        [3, 5, 4, false],
        [9, 2, 8, true],
        [5, 4, 7, false],
      ] as Array<[number, number, number, boolean]>,
    },
    {
      floor: 4,
      role: "ADC",
      isSelf: false,
      tierIdx: 3,
      score: 505,
      wr: 48.0,
      kda: 7.2,
      recent: [
        [6, 4, 5, false],
        [11, 3, 7, true],
        [4, 6, 3, false],
        [8, 3, 6, true],
      ] as Array<[number, number, number, boolean]>,
    },
    {
      floor: 5,
      role: "SUPPORT",
      isSelf: false,
      tierIdx: 4,
      score: 395,
      wr: 42.5,
      kda: 5.7,
      recent: [
        [0, 6, 9, false],
        [2, 4, 11, false],
        [1, 5, 8, false],
        [1, 2, 15, true],
      ] as Array<[number, number, number, boolean]>,
    },
  ];
  return samples.map((s, idx) => {
    const tier = horseTiers[s.tierIdx] ?? horseTiers[horseTiers.length - 1];
    return {
      slot: {
        slotId: `preview-${s.floor}`,
        floorIndex: s.floor,
        team: "blue",
        puuid: `preview-p-${s.floor}`,
        displayName: `示例队友${s.floor}#CN`,
        isAnonymous: false,
        isSelf: s.isSelf,
        championId: 103,
        championName: "阿狸",
        roleLabel: s.role,
        rankTier: "PLATINUM II",
        damageType: "AP",
        summonerSpells: [4, 14],
        keystoneRune: 8112,
        matches: s.recent.map(([k, d, a, win], mIdx) =>
          makeSampleMatch(k, d, a, win, idx * 10 + mIdx),
        ),
      },
      agg: {
        avgScore: s.score,
        adjustedScore: s.score,
        winRate: s.wr,
        kdaRatio: s.kda,
        power: s.score,
        sampleCount: 30,
        validCount: 30,
        confidence: 0.95,
        tier,
        streak:
          s.floor === 1
            ? { type: "win", count: 4 }
            : s.floor === 5
              ? { type: "loss", count: 3 }
              : { type: "none", count: 0 },
      },
    };
  });
}

interface PuzzleBlockMeta {
  id: LobbyReportBlockId;
  name: string;
  chipClass: string;
  boardPrefix?: (fmt: LobbyReportFormatConfig) => string | null;
  previewText: (fmt: LobbyReportFormatConfig, topTierLabel: string) => string;
  toggleVariant?: (fmt: LobbyReportFormatConfig) => Partial<LobbyReportFormatConfig>;
}

const PUZZLE_BLOCK_META: Record<LobbyReportBlockId, PuzzleBlockMeta> = {
  floor: {
    id: "floor",
    name: "楼层",
    chipClass: "border-sky-500/35 bg-sky-500/10 text-sky-800",
    previewText: () => "1楼",
  },
  role: {
    id: "role",
    name: "分路",
    chipClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-800",
    previewText: () => "打野",
  },
  score: {
    id: "score",
    name: "战力",
    chipClass: "border-blue-500/35 bg-blue-500/10 text-blue-800",
    boardPrefix: (f) => (f.scoreMode === "full" ? null : "战力"),
    previewText: (f) => (f.scoreMode === "full" ? "战力 815" : "815"),
    toggleVariant: (f) => ({ scoreMode: f.scoreMode === "full" ? "short" : "full" }),
  },
  tier: {
    id: "tier",
    name: "称号",
    chipClass: "border-violet-500/35 bg-violet-500/10 text-violet-800",
    previewText: (f, tierLabel) => (f.tierMode === "icon" ? `★${tierLabel}` : tierLabel),
    toggleVariant: (f) => ({ tierMode: f.tierMode === "icon" ? "text" : "icon" }),
  },
  winRate: {
    id: "winRate",
    name: "胜率",
    chipClass: "border-amber-500/35 bg-amber-500/10 text-amber-800",
    boardPrefix: () => "胜率",
    previewText: (f) => (f.winRateMode === "decimal" ? "66.7%" : "67%"),
    toggleVariant: (f) => ({ winRateMode: f.winRateMode === "decimal" ? "int" : "decimal" }),
  },
  kda: {
    id: "kda",
    name: "KD",
    chipClass: "border-rose-500/35 bg-rose-500/10 text-rose-800",
    boardPrefix: (f) => (f.kdaMode === "label" ? null : "KD"),
    previewText: (f) => (f.kdaMode === "label" ? "KD 12.6" : "12.6"),
    toggleVariant: (f) => ({ kdaMode: f.kdaMode === "label" ? "short" : "label" }),
  },
};

interface PuzzleDragState {
  id: LobbyReportBlockId;
  source: "tray" | "board";
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  hoverIndex: number | null;
  overTray: boolean;
}

function enablePatchForBlock(
  id: LobbyReportBlockId,
  fmt: LobbyReportFormatConfig,
): Partial<LobbyReportFormatConfig> {
  switch (id) {
    case "role":
      return { showRole: true };
    case "score":
      return { scoreMode: fmt.scoreMode === "off" ? "short" : fmt.scoreMode };
    case "tier":
      return { tierMode: fmt.tierMode === "off" ? "text" : fmt.tierMode };
    case "winRate":
      return { winRateMode: fmt.winRateMode === "off" ? "int" : fmt.winRateMode };
    case "kda":
      return { kdaMode: fmt.kdaMode === "off" ? "label" : fmt.kdaMode };
    default:
      return {};
  }
}

function disablePatchForBlock(id: LobbyReportBlockId): Partial<LobbyReportFormatConfig> {
  switch (id) {
    case "role":
      return { showRole: false };
    case "score":
      return { scoreMode: "off" };
    case "tier":
      return { tierMode: "off" };
    case "winRate":
      return { winRateMode: "off" };
    case "kda":
      return { kdaMode: "off" };
    default:
      return {};
  }
}

function computeInsertIndex(
  x: number,
  remainingIds: LobbyReportBlockId[],
  slotEls: Record<string, HTMLDivElement | null>,
): number {
  for (let i = 0; i < remainingIds.length; i++) {
    const rect = slotEls[remainingIds[i]]?.getBoundingClientRect();
    if (!rect) continue;
    if (x < rect.left + rect.width / 2) return i;
  }
  return remainingIds.length;
}

export const ReportPreviewModal = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
  const currentQueueId = useAppStore((s) => s.clientStatus.currentQueueId);

  const [narrowChat, setNarrowChat] = useState(true);
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState<PuzzleDragState | null>(null);

  const boardRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const cfg = account.prophetConfig;
  const format = {
    ...resolveEffectiveReportFormat(cfg.lobbyReportFormat ?? DEFAULT_LOBBY_REPORT_FORMAT),
    separator: "｜" as const,
  };
  const boardOrder = format.blockOrder ?? [...DEFAULT_REPORT_BLOCK_ORDER];
  const topTierLabel = account.horseTiers[0]?.label ?? "通天代";

  const commitFormat = (next: LobbyReportFormatConfig) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        lobbyReportFormat: next,
      },
    }));
  };

  const updateFormat = (patch: Partial<LobbyReportFormatConfig>) => {
    commitFormat({
      ...format,
      separator: "｜",
      ...patch,
    });
  };

  const selectPreset = (presetId: Exclude<LobbyReportFormatConfig["preset"], "custom">) => {
    const found = LOBBY_REPORT_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    commitFormat(resolveEffectiveReportFormat({ preset: presetId, ...found.config }));
  };

  const snapBlockAt = (id: LobbyReportBlockId, insertIndex: number) => {
    const nextOrder = boardOrder.filter((x) => x !== id);
    const clamped = Math.max(0, Math.min(insertIndex, nextOrder.length));
    nextOrder.splice(clamped, 0, id);
    updateFormat({
      preset: "custom",
      ...enablePatchForBlock(id, format),
      blockOrder: nextOrder,
    });
  };

  const removeBlock = (id: LobbyReportBlockId) => {
    if (boardOrder.length <= 1) {
      pushToast({ tone: "info", title: "战报至少保留 1 块拼图" });
      return;
    }
    const nextOrder = boardOrder.filter((x) => x !== id);
    updateFormat({
      preset: "custom",
      ...disablePatchForBlock(id),
      blockOrder: nextOrder,
    });
  };

  const resetMinimalCustom = () => {
    updateFormat({
      preset: "custom",
      showRole: false,
      scoreMode: "short",
      tierMode: "off",
      winRateMode: "off",
      kdaMode: "off",
      blockOrder: ["floor"],
    });
  };

  const dragRef = useRef<PuzzleDragState | null>(null);
  dragRef.current = drag;
  const dragActionRef = useRef({ boardOrder, format, snapBlockAt, removeBlock, updateFormat });
  dragActionRef.current = { boardOrder, format, snapBlockAt, removeBlock, updateFormat };
  const isDragging = drag !== null;

  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (e: PointerEvent) => {
      const prev = dragRef.current;
      if (!prev) return;
      const dist = Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY);
      const isActive = prev.active || dist > 5;
      if (!isActive) return;

      const boardRect = boardRef.current?.getBoundingClientRect();
      const trayRect = trayRef.current?.getBoundingClientRect();
      const insideBoard =
        !!boardRect &&
        e.clientX >= boardRect.left - 14 &&
        e.clientX <= boardRect.right + 14 &&
        e.clientY >= boardRect.top - 18 &&
        e.clientY <= boardRect.bottom + 18;
      const insideTray =
        !!trayRect &&
        e.clientX >= trayRect.left - 8 &&
        e.clientX <= trayRect.right + 8 &&
        e.clientY >= trayRect.top - 8 &&
        e.clientY <= trayRect.bottom + 8;

      const remaining = dragActionRef.current.boardOrder.filter((x) => x !== prev.id);
      const hoverIndex = insideBoard
        ? computeInsertIndex(e.clientX, remaining, slotRefs.current)
        : null;
      const overTray = prev.source === "board" && !insideBoard && insideTray;

      const nextDrag: PuzzleDragState = {
        ...prev,
        x: e.clientX,
        y: e.clientY,
        active: true,
        hoverIndex,
        overTray,
      };
      dragRef.current = nextDrag;
      setDrag(nextDrag);
    };

    const handleUp = () => {
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!current) return;

      const {
        boardOrder: curOrder,
        format: curFmt,
        snapBlockAt: snapAt,
        removeBlock: removeAt,
        updateFormat: patchFmt,
      } = dragActionRef.current;

      if (!current.active) {
        if (current.source === "tray") {
          if (curOrder.includes(current.id)) {
            removeAt(current.id);
          } else {
            snapAt(current.id, curOrder.length);
          }
        } else {
          // 点一下拼轨上的拼块，直接切换它的精简/完整样式
          const toggle = PUZZLE_BLOCK_META[current.id].toggleVariant;
          if (toggle) {
            patchFmt({
              preset: "custom",
              ...toggle(curFmt),
              blockOrder: curOrder,
            });
          }
        }
        return;
      }

      if (current.overTray && current.source === "board") {
        removeAt(current.id);
      } else if (current.hoverIndex !== null) {
        snapAt(current.id, current.hoverIndex);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [isDragging]);

  const previewSlots: ComputedScoutSlot[] = useMemo(() => {
    const realAllies = liveLobbySlots.filter((s) => {
      const selfTeam = liveLobbySlots.find((x) => x.isSelf)?.team ?? "blue";
      return s.team === selfTeam;
    });
    if (realAllies.length > 0) {
      return realAllies.map((slot) => ({
        slot,
        agg: aggregateScoutScore(
          selectQueueMatches(slot.matches, currentQueueId),
          account.horseTiers,
        ),
      }));
    }
    return buildPreviewSlots(account.horseTiers);
  }, [liveLobbySlots, currentQueueId, account.horseTiers]);

  const previewLines = useMemo(() => {
    const lines = buildTidyLobbyReport(previewSlots, {
      allowedTierIds: new Set(cfg.sendTierIds),
      includeSelf: cfg.includeSelfHorse,
      teamScope: "blue",
      format,
      queueId: currentQueueId,
    });
    if (lines.length > 0) return lines;
    return buildTidyLobbyReport(previewSlots, {
      allowedTierIds: new Set(account.horseTiers.map((t) => t.id)),
      includeSelf: true,
      teamScope: "blue",
      format,
      queueId: currentQueueId,
    });
  }, [previewSlots, cfg.sendTierIds, cfg.includeSelfHorse, format, account.horseTiers, currentQueueId]);

  const maxRowUnits = useMemo(() => {
    const body = previewLines.slice(1);
    return body.length > 0 ? Math.max(...body.map(estimateDisplayUnits)) : 0;
  }, [previewLines]);

  if (!open) return null;

  const remainingForRender =
    drag?.active && drag.hoverIndex !== null
      ? boardOrder.filter((x) => x !== drag.id)
      : boardOrder;

  const startPointerDrag = (
    e: React.PointerEvent<HTMLElement>,
    id: LobbyReportBlockId,
    source: "tray" | "board",
  ) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-no-drag]")) return;
    e.preventDefault();
    setDrag({
      id,
      source,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      hoverIndex: null,
      overTray: false,
    });
  };

  const sepGlyph = "｜";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="队内战报排版与预览"
    >
      <div
        className="w-full max-w-[740px] rounded-[18px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] p-4 shadow-[var(--sg-shadow-popover)] backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--sg-divider)] pb-2.5">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[var(--sg-blue-deep)]" />
            <h3 className="text-[14px] font-semibold text-[var(--sg-ink-0)]">
              队内战报排版与消息预览
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭排版预览"
            className="rounded-lg p-1 text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. 单行预设切换 */}
        <div className="mt-2.5 flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
          {LOBBY_REPORT_PRESETS.map((p) => {
            const active = format.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-[9px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[var(--sg-blue)]/45 bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                    : "border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]"
                }`}
              >
                <span>{p.label}</span>
                {p.badge ? (
                  <span className="rounded bg-[var(--sg-blue)]/15 px-1 text-[10px] font-semibold text-[var(--sg-blue-deep)]">
                    {p.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => updateFormat({ preset: "custom", blockOrder: boardOrder })}
            className={`inline-flex shrink-0 items-center gap-1 rounded-[9px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              format.preset === "custom"
                ? "border-[var(--sg-blue)]/45 bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                : "border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]"
            }`}
          >
            <Puzzle className="h-3 w-3" />
            自定义拼图
          </button>
        </div>

        {/* 2. 极简拼图拼装区（不换行） */}
        <div className="mt-2.5 space-y-2 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-2.5">
          {/* 上槽：单行拼装结果 */}
          <div
            ref={boardRef}
            className={`rounded-[10px] border px-2.5 py-2 transition-colors ${
              drag?.active && drag.hoverIndex !== null
                ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)]/35"
                : "border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)]"
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--sg-ink-0)]">
                单行战报顺序
                <span className="ml-2 font-normal text-[var(--sg-ink-2)]">
                  拖动调顺序 · 点拼块切精简/完整
                </span>
              </span>
              <button
                type="button"
                onClick={resetMinimalCustom}
                className="inline-flex items-center gap-1 text-[10px] text-[var(--sg-ink-2)] hover:text-[var(--sg-blue-deep)]"
              >
                <RotateCcw className="h-3 w-3" />
                仅留楼层重拼
              </button>
            </div>

            <div className="sg-scroll flex min-h-[36px] flex-nowrap items-center gap-1 overflow-x-auto pb-0.5">
              {remainingForRender.map((id, idx) => {
                const meta = PUZZLE_BLOCK_META[id];
                const sample = meta.previewText(format, topTierLabel);
                const showDropBefore = drag?.active && drag.hoverIndex === idx;
                const isDraggedOriginal = drag?.active && drag.id === id;
                const prevId = idx > 0 ? remainingForRender[idx - 1] : null;
                const noSep =
                  !prevId ||
                  (prevId === "floor" && id === "role") ||
                  (prevId === "score" && id === "tier") ||
                  !sepGlyph;
                return (
                  <div key={id} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                    {showDropBefore ? (
                      <span
                        aria-hidden="true"
                        className="mx-0.5 inline-block h-6 w-1 rounded-full bg-[var(--sg-blue)] shadow-[0_0_6px_var(--sg-blue)]"
                      />
                    ) : !noSep ? (
                      <span className="text-[11px] font-semibold text-[var(--sg-ink-2)] opacity-60">
                        {sepGlyph}
                      </span>
                    ) : null}

                    <div
                      ref={(el) => {
                        slotRefs.current[id] = el;
                      }}
                      onPointerDown={(e) => startPointerDrag(e, id, "board")}
                      title={
                        meta.toggleVariant
                          ? "拖动调整位置，轻点切换精简/完整样式"
                          : "按住拖动调整位置"
                      }
                      className={`inline-flex shrink-0 cursor-grab select-none items-center gap-1 rounded-[9px] border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-transform active:cursor-grabbing ${
                        meta.chipClass
                      } ${isDraggedOriginal ? "opacity-35" : "hover:-translate-y-0.5"}`}
                    >
                      <GripVertical className="h-3 w-3 shrink-0 opacity-50" />
                      {meta.boardPrefix?.(format) ? (
                        <span className="text-[10px] font-normal opacity-65">
                          {meta.boardPrefix(format)}
                        </span>
                      ) : null}
                      <span className="tabular-nums">{sample}</span>
                      <button
                        type="button"
                        data-no-drag
                        onClick={() => removeBlock(id)}
                        aria-label={`移出${meta.name}`}
                        className="rounded p-0.5 opacity-55 transition-colors hover:bg-black/10 hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {drag?.active && drag.hoverIndex === remainingForRender.length ? (
                <span
                  aria-hidden="true"
                  className="mx-0.5 inline-block h-6 w-1 shrink-0 rounded-full bg-[var(--sg-blue)] shadow-[0_0_6px_var(--sg-blue)]"
                />
              ) : null}
            </div>
          </div>

          {/* 下盘：单行可用拼块（拖上去 / 点一下开关） */}
          <div
            ref={trayRef}
            className={`flex flex-nowrap items-center justify-between gap-2 rounded-[10px] border border-dashed px-2.5 py-1.5 transition-colors ${
              drag?.active && drag.overTray
                ? "border-rose-500/60 bg-rose-500/10"
                : "border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)]/65"
            }`}
          >
            <span className="shrink-0 text-[11px] text-[var(--sg-ink-2)] whitespace-nowrap">
              {drag?.active && drag.overTray ? (
                <span className="font-semibold text-rose-600">松手移出</span>
              ) : (
                "拖上去拼装"
              )}
            </span>
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap">
              {DEFAULT_REPORT_BLOCK_ORDER.map((id) => {
                const meta = PUZZLE_BLOCK_META[id];
                const placed = boardOrder.includes(id);
                const sample = meta.previewText(format, topTierLabel);
                return (
                  <div
                    key={id}
                    role="button"
                    tabIndex={0}
                    title={`拖动或点击添加「${meta.name}」（示例：${sample}）`}
                    onPointerDown={(e) => startPointerDrag(e, id, "tray")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (placed) removeBlock(id);
                        else snapBlockAt(id, boardOrder.length);
                      }
                    }}
                    className={`inline-flex shrink-0 cursor-grab select-none items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-all active:cursor-grabbing ${
                      placed
                        ? "border-[var(--sg-blue)]/30 bg-[var(--sg-blue-soft)]/60 text-[var(--sg-blue-deep)]"
                        : meta.chipClass
                    }`}
                  >
                    <GripVertical className="h-3 w-3 opacity-50" />
                    <span>{meta.name}</span>
                    {placed ? <Check className="h-3 w-3 text-[var(--sg-blue-deep)]" /> : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. 客户端聊天窗口仿真预览 */}
        <div className="mt-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-[var(--sg-ink-1)]">
              选人聊天框效果预览
              <span
                className={`ml-2 font-normal ${
                  maxRowUnits <= 40 ? "text-[var(--sg-success)]" : "text-[var(--sg-warning)]"
                }`}
              >
                {maxRowUnits <= 40
                  ? `单行宽度 ${maxRowUnits} 半角位 · 窄窗口不易换行`
                  : `单行宽度 ${maxRowUnits} 半角位 · 客户端窄窗可能折行`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setNarrowChat((v) => !v)}
              className="rounded-md bg-[var(--sg-fill-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--sg-ink-1)] hover:text-[var(--sg-ink-0)]"
            >
              {narrowChat ? "当前：客户端窄框 (268px)" : "当前：宽屏聊天框 (340px)"}
            </button>
          </div>

          <div className="flex justify-center rounded-[12px] border border-slate-700/60 bg-slate-950 p-3 shadow-inner">
            <div
              className="space-y-0.5 rounded-[8px] border border-slate-700/80 bg-slate-900 p-2.5 text-[12px] leading-[1.4] text-slate-200 transition-[width]"
              style={{ width: narrowChat ? 268 : 340 }}
            >
              {previewLines.map((line, i) => (
                <div
                  key={`${i}-${line}`}
                  className={`break-all tabular-nums ${
                    i === 0
                      ? "font-semibold text-amber-300"
                      : format.preset === "detail" && i % 2 === 0
                        ? "text-sky-300/90"
                        : "text-slate-100"
                  }`}
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(previewLines.join("\n"));
              setCopied(true);
              pushToast({ tone: "success", title: "已复制预览战报" });
              window.setTimeout(() => setCopied(false), 1600);
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            复制示例文本
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            完成
          </Button>
        </div>
      </div>

      {/* 跟随鼠标的浮动拼图幽灵 */}
      {drag?.active ? (
        <div
          aria-hidden="true"
          style={{ left: drag.x + 10, top: drag.y + 10 }}
          className={`pointer-events-none fixed z-[80] inline-flex scale-105 items-center gap-1.5 rounded-[9px] border px-2.5 py-1 text-[12px] font-semibold shadow-xl ${
            PUZZLE_BLOCK_META[drag.id].chipClass
          }`}
        >
          <GripVertical className="h-3.5 w-3.5 opacity-60" />
          <span>
            {PUZZLE_BLOCK_META[drag.id].boardPrefix?.(format)
              ? `${PUZZLE_BLOCK_META[drag.id].boardPrefix!(format)} `
              : ""}
            {PUZZLE_BLOCK_META[drag.id].previewText(format, topTierLabel)}
          </span>
        </div>
      ) : null}
    </div>
  );
};
