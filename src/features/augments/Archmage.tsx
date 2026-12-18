import { useMemo, useRef, useState } from "react";
import {
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { ChampionPicker } from "@/components/ChampionPicker";
import { AbilityIcon, AugmentCrest, ItemIcon } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB, ITEMS_DB } from "@/data/knowledgeBase";
import data from "@/data/spellCooldowns.json";

const book: Record<string, { name: string; cd: number[] }[]> = data.skills;
const keys = ["Q", "W", "E", "R"] as const;

/** 统一按正常连招节奏（每技能间约 0.5s 抬手间隔）计算 */
const DEFAULT_CAST_GAP = 0.5;

/** 按装备名称去重（优先保留标准商店 ID），避免出现多件同名的重复大天使/炽天使 */
const gear = (() => {
  const byName = new Map<string, (typeof ITEMS_DB)[number] & { haste: number }>();
  const sorted = [...ITEMS_DB]
    .map((i) => ({
      ...i,
      haste: Number(i.stats.match(/(\d+)技能急速/)?.[1] ?? 0),
    }))
    .filter((i) => i.haste > 0 && ["传说", "鞋类"].includes(i.tier))
    .sort((a, b) => a.id - b.id);
  for (const item of sorted) {
    if (!byName.has(item.name)) byName.set(item.name, item);
  }
  return [...byName.values()].sort((a, b) => b.haste - a.haste || a.id - b.id);
})();

const boosts = [
  ["循环往复", 60, -1],
  ["面包和黄油", 100, 0],
  ["面包和果酱", 100, 1],
  ["面包和奶酪", 100, 2],
  ["终极唤醒", 30, 3],
] as const;

function findBoostAugment(name: string) {
  return (
    AUGMENTS_DB.find((a) => a.name === name && a.mode === "海克斯大乱斗") ??
    AUGMENTS_DB.find((a) => a.name === name) ??
    AUGMENTS_DB.find((a) => a.name.includes(name))
  );
}

export function cooldownPlan(base: number[], haste: number[], gap: number) {
  const cd = base.map((value, i) => (value * 100) / (100 + Math.max(0, haste[i] || 0)));
  return cd.map((value, i) => ({
    value,
    refund: value * 0.3,
    coverage: cd.map((target, j) =>
      i === j || !target || !value || target <= gap ? null : (value * 0.3) / (target - gap),
    ),
  }));
}

interface ArchmageLoopSummary {
  oneStepResets: Array<{ casterIdx: number; targets: number[]; refund: number }>;
  bestPair: {
    indices: [number, number];
    cycleSec: number;
    effectiveWaitSec: number;
    neededExtraHaste: number;
    ready: boolean;
  } | null;
  trioReady: boolean;
  trioNeededExtraHaste: number;
}

/**
 * 以玩家「能不能连续按技能不停手」视角计算大法师效果：
 * - 单步秒刷：施放 A 返还 30% CD >= B 实际冷却 - 施法间隔
 * - 闭环互刷/轮转：在选定的技能组中轮流按每个技能（每次间隔 gap），自然经过的时间 + 其它技能返还 >= 各自冷却
 */
export function analyzeArchmageLoops(
  base: number[],
  haste: number[],
  gap: number,
): ArchmageLoopSummary {
  const plan = cooldownPlan(base, haste, gap);
  const cds = plan.map((p) => p.value);

  const oneStepResets = plan
    .map((row, casterIdx) => ({
      casterIdx,
      refund: row.refund,
      targets: row.coverage
        .map((cov, j) => (cov !== null && cov >= 1 ? j : -1))
        .filter((j) => j >= 0),
    }))
    .filter((r) => r.refund > 0 && r.targets.length > 0);

  const pairWaitAtHaste = (i: number, j: number, extra: number) => {
    const cdI = (base[i] * 100) / (100 + Math.max(0, (haste[i] || 0) + extra));
    const cdJ = (base[j] * 100) / (100 + Math.max(0, (haste[j] || 0) + extra));
    const remainI = cdI - (gap * 2 + cdJ * 0.3);
    const remainJ = cdJ - (gap * 2 + cdI * 0.3);
    return Math.max(remainI, remainJ, 0);
  };

  let bestPair: ArchmageLoopSummary["bestPair"] = null;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      if (base[i] <= 0 || base[j] <= 0) continue;
      const waitNow = pairWaitAtHaste(i, j, 0);
      let needed = 0;
      if (waitNow > 0.05) {
        needed = 999;
        for (let add = 5; add <= 450; add += 5) {
          if (pairWaitAtHaste(i, j, add) <= 0.05) {
            needed = add;
            break;
          }
        }
      }
      const cycleSec = Math.max(gap * 2, cds[i] - cds[j] * 0.3, cds[j] - cds[i] * 0.3);
      if (
        !bestPair ||
        needed < bestPair.neededExtraHaste ||
        (needed === bestPair.neededExtraHaste && waitNow < bestPair.effectiveWaitSec)
      ) {
        bestPair = {
          indices: [i, j],
          cycleSec,
          effectiveWaitSec: waitNow,
          neededExtraHaste: needed,
          ready: waitNow <= 0.05,
        };
      }
    }
  }

  const trioWaitAtHaste = (extra: number) => {
    const valid = [0, 1, 2].filter((idx) => base[idx] > 0);
    if (valid.length < 3) return 999;
    const trioCds = valid.map((idx) => (base[idx] * 100) / (100 + Math.max(0, (haste[idx] || 0) + extra)));
    const worstRemain = trioCds.map((cd, idx) => {
      const othersRefund = trioCds
        .filter((_, k) => k !== idx)
        .reduce((acc, o) => acc + o * 0.3 * 0.5, 0);
      return cd - (gap * 2 + othersRefund);
    });
    return Math.max(...worstRemain, 0);
  };

  const trioWaitNow = trioWaitAtHaste(0);
  const trioReady = trioWaitNow <= 0.05;
  let trioNeededExtraHaste = 0;
  if (!trioReady && base[0] > 0 && base[1] > 0 && base[2] > 0) {
    trioNeededExtraHaste = 999;
    for (let add = 5; add <= 450; add += 5) {
      if (trioWaitAtHaste(add) <= 0.05) {
        trioNeededExtraHaste = add;
        break;
      }
    }
  }

  return { oneStepResets, bestPair, trioReady, trioNeededExtraHaste };
}

interface SelectedSkillDetail {
  idx: number;
  currentCd: number;
  refundByOthers: number;
  remainingWait: number;
  neededExtraHaste: number;
  targetTotalHaste: number;
  ready: boolean;
}

/** 针对用户勾选的那组技能（通常是 2 个或 3 个），直白算出每个技能还差多少急速才能被其余技能无缝刷好 */
export function evaluateSelectedLoop(
  base: number[],
  haste: number[],
  gap: number,
  selectedIndices: number[],
): {
  validIndices: number[];
  ready: boolean;
  neededExtraHaste: number;
  details: SelectedSkillDetail[];
} {
  const validIndices = [...new Set(selectedIndices)]
    .filter((i) => i >= 0 && i < 3 && i < base.length && base[i] > 0)
    .sort((a, b) => a - b);
  if (validIndices.length < 2) {
    return { validIndices, ready: false, neededExtraHaste: 999, details: [] };
  }

  const skillWaitAt = (targetIdx: number, extra: number) => {
    const cdTarget = (base[targetIdx] * 100) / (100 + Math.max(0, (haste[targetIdx] || 0) + extra));
    const othersRefund = validIndices
      .filter((j) => j !== targetIdx)
      .reduce((sum, j) => {
        const cdOther = (base[j] * 100) / (100 + Math.max(0, (haste[j] || 0) + extra));
        return sum + cdOther * 0.3;
      }, 0);
    const castWindow = validIndices.length * gap;
    return {
      cdTarget,
      othersRefund,
      remain: Math.max(0, cdTarget - (castWindow + othersRefund)),
    };
  };

  const details: SelectedSkillDetail[] = validIndices.map((idx) => {
    const now = skillWaitAt(idx, 0);
    let needed = 0;
    if (now.remain > 0.05) {
      needed = 999;
      for (let add = 5; add <= 500; add += 5) {
        if (skillWaitAt(idx, add).remain <= 0.05) {
          needed = add;
          break;
        }
      }
    }
    return {
      idx,
      currentCd: now.cdTarget,
      refundByOthers: now.othersRefund,
      remainingWait: now.remain,
      neededExtraHaste: needed,
      targetTotalHaste: (haste[idx] || 0) + needed,
      ready: now.remain <= 0.05,
    };
  });

  const ready = details.every((d) => d.ready);
  const neededExtraHaste = ready ? 0 : Math.max(...details.map((d) => d.neededExtraHaste));
  return { validIndices, ready, neededExtraHaste, details };
}

export function Archmage({ hero }: { hero: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id, setId] = useState(hero);
  const [ranks, setRanks] = useState<number[]>([]);
  const [manual, setManual] = useState(0);
  const [bonus, setBonus] = useState<string[]>([]);
  const [items, setItems] = useState<number[]>([]);
  const [gearQuery, setGearQuery] = useState("");
  const [pickedSkills, setPickedSkills] = useState<number[] | null>(null);

  const skills = book[id] ?? [];
  const champMeta = useMemo(() => CHAMPIONS_DB.find((c) => c.id === id), [id]);
  const total = gear.filter((i) => items.includes(i.id)).reduce((n, i) => n + i.haste, manual);
  const haste = skills.map((_, i) =>
    boosts.reduce(
      (n, [name, amount, idx]) => n + (bonus.includes(name) && (idx === -1 || idx === i) ? amount : 0),
      total,
    ),
  );
  const currentRanks = skills.map((spell, i) => ranks[i] ?? spell.cd.length);
  const base = skills.map((spell, i) => {
    const r = currentRanks[i];
    return r <= 0 ? 0 : (spell.cd[r - 1] ?? 0);
  });

  const plan = useMemo(() => cooldownPlan(base, haste, DEFAULT_CAST_GAP), [base, haste]);
  const summary = useMemo(
    () => analyzeArchmageLoops(base, haste, DEFAULT_CAST_GAP),
    [base, haste],
  );

  const activePickedSkills = useMemo(() => {
    if (pickedSkills !== null) return pickedSkills;
    return summary.bestPair?.indices ?? [0, 1];
  }, [pickedSkills, summary.bestPair]);

  const loopEval = useMemo(
    () => evaluateSelectedLoop(base, haste, DEFAULT_CAST_GAP, activePickedSkills),
    [base, haste, activePickedSkills],
  );

  const visibleGear = useMemo(() => {
    const q = gearQuery.trim().toLowerCase();
    if (!q) return gear;
    return gear.filter((g) => g.name.toLowerCase().includes(q) || String(g.haste).includes(q));
  }, [gearQuery]);

  const recommendedNextGear = useMemo(() => {
    if (loopEval.ready || loopEval.neededExtraHaste > 150) return null;
    const avail = gear.filter((g) => !items.includes(g.id));
    return avail.find((g) => g.haste >= loopEval.neededExtraHaste) ?? avail[0] ?? null;
  }, [items, loopEval]);

  const stepSkillRank = (idx: number, delta: number, maxRank: number) => {
    const next = [...currentRanks];
    next[idx] = Math.max(0, Math.min(maxRank, (next[idx] ?? maxRank) + delta));
    setRanks(next);
  };

  const toggleSkill = (idx: number) => {
    const curr = activePickedSkills;
    setPickedSkills(curr.includes(idx) ? curr.filter((x) => x !== idx) : [...curr, idx]);
  };

  const toggleGearItem = (itemId: number) => {
    if (items.includes(itemId)) {
      setItems(items.filter((x) => x !== itemId));
    } else if (items.length < 6) {
      setItems([...items, itemId]);
    }
  };

  return (
    <>
      <button
        className="rk-tool-btn"
        onClick={() => {
          if (id !== hero) {
            setId(hero);
            setRanks([]);
            setPickedSkills(null);
          }
          dialog.current?.showModal();
        }}
      >
        <Calculator size={14} />
        大法师计算器
      </button>

      <dialog ref={dialog} className="archmage" aria-label="大法师计算器">
        <header className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <strong className="text-[15px] text-[var(--sg-blue-deep)]">大法师互刷计算器</strong>
            <span className="rounded-full bg-[var(--sg-blue-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--sg-blue-deep)]">
              放技能减其它技能 30% 冷却
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭计算器"
            onClick={() => dialog.current?.close()}
            className="rounded-full p-1 text-[var(--sg-ink-2)] hover:bg-[var(--sg-fill-2)]"
          >
            <X size={17} />
          </button>
        </header>

        {/* ① 条件配置：英雄 + 额外急速 + 海克斯（带图标）+ 装备网格 */}
        <div className="mb-3 space-y-2 rounded-[12px] bg-[var(--sg-fill-1)] p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[165px] flex-1">
              <ChampionPicker
                value={id}
                onChange={(v) => {
                  setId(v);
                  setRanks([]);
                  setPickedSkills(null);
                }}
                ariaLabel="计算英雄"
              />
            </div>

            <div className="inline-flex h-9 items-center gap-1 rounded-[9px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] px-2 text-[11px] text-[var(--sg-ink-1)]">
              <span>额外急速</span>
              <input
                type="number"
                min={0}
                max={999}
                value={manual}
                onChange={(e) => setManual(Math.max(0, Math.min(999, Number(e.target.value))))}
                className="h-6 !w-[50px] rounded-[6px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] !px-1 !py-0 text-center text-[12px] font-semibold tabular-nums"
              />
              {[50, 100, 150].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setManual(manual === v ? 0 : v)}
                  className={`rounded-[5px] px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    manual === v
                      ? "bg-[var(--sg-blue)] text-white"
                      : "bg-[var(--sg-fill-1)] text-[var(--sg-ink-1)] hover:bg-[var(--sg-blue-soft)] hover:text-[var(--sg-blue-deep)]"
                  }`}
                >
                  +{v}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setItems([]);
                setBonus([]);
                setManual(0);
                setRanks([]);
                setPickedSkills(null);
                setGearQuery("");
              }}
              className="inline-flex h-9 items-center gap-1 rounded-[9px] px-2.5 text-[11px] text-[var(--sg-ink-2)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]"
              title="重置全部条件"
            >
              <RotateCcw size={12} /> 重置
            </button>
          </div>

          {/* 强化多选（带真实强化图标）：去掉标题字样并压成单行 */}
          <div className="flex flex-nowrap items-center gap-1 overflow-hidden" aria-label="海克斯强化">
            {boosts.map(([name, n, i]) => {
              const active = bonus.includes(name);
              const aug = findBoostAugment(name);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBonus(active ? bonus.filter((x) => x !== name) : [...bonus, name])}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[8px] border px-1.5 py-1 text-[10.5px] font-medium leading-none transition-all ${
                    active
                      ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)] shadow-xs"
                      : "border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] text-[var(--sg-ink-0)] hover:border-[var(--sg-blue)]/50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                      active
                        ? "border-[var(--sg-blue)] bg-[var(--sg-blue)] text-white"
                        : "border-[var(--sg-ink-2)]/55 bg-[var(--sg-surface-elevated)]"
                    }`}
                  >
                    {active ? <Check size={9} strokeWidth={3} /> : null}
                  </span>
                  {aug ? (
                    <AugmentCrest
                      augmentId={aug.id}
                      name={aug.name}
                      tier={aug.tier}
                      iconUrl={aug.iconUrl}
                      cdnFallbackUrl={aug.cdnFallbackUrl}
                      size="xs"
                    />
                  ) : null}
                  <span>
                    {name} <span className="tabular-nums opacity-80">{i >= 0 ? keys[i as 0 | 1 | 2 | 3] : "全"}+{n}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* 快捷急速装网格：已选 6 格装备栏 + 图标网格点选（去重、不用下拉） */}
          <div className="rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)]/75 p-2">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--sg-ink-1)]">
                  已选装备 ({items.length}/6)：
                </span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: 6 }, (_, slotIdx) => {
                    const itemId = items[slotIdx];
                    return itemId ? (
                      <button
                        key={`${slotIdx}-${itemId}`}
                        type="button"
                        title="点击卸下该装备"
                        onClick={() => setItems(items.filter((x) => x !== itemId))}
                        className="group relative rounded-[6px] ring-1 ring-[var(--sg-blue)]/35 transition-opacity hover:opacity-75"
                      >
                        <ItemIcon itemRef={itemId} size="sm" />
                      </button>
                    ) : (
                      <span
                        key={`empty-${slotIdx}`}
                        className="inline-block h-6 w-6 rounded-[6px] border border-dashed border-[var(--sg-divider)] bg-[var(--sg-fill-1)]/60"
                      />
                    );
                  })}
                </div>
              </div>

              <div className="relative">
                <Search
                  size={12}
                  className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[var(--sg-ink-2)]"
                />
                <input
                  type="search"
                  value={gearQuery}
                  onChange={(e) => setGearQuery(e.target.value)}
                  placeholder="筛急速装..."
                  aria-label="筛选急速装备"
                  className="h-6 !w-[116px] rounded-[7px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] !pl-6 !pr-2 !py-0 text-[11px]"
                />
              </div>
            </div>

            <div className="sg-scroll grid max-h-[112px] grid-cols-3 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-4">
              {visibleGear.map((item) => {
                const equipped = items.includes(item.id);
                const full = !equipped && items.length >= 6;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={full}
                    onClick={() => toggleGearItem(item.id)}
                    title={equipped ? "点击卸下" : full ? "已满 6 件装备" : `点击装备 ${item.name} (+${item.haste}急速)`}
                    className={`flex min-w-0 items-center gap-1.5 rounded-[7px] border px-1.5 py-1 text-left text-[11px] transition-colors ${
                      equipped
                        ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                        : full
                          ? "cursor-not-allowed border-transparent bg-[var(--sg-fill-1)]/50 opacity-45"
                          : "border-transparent bg-[var(--sg-fill-1)]/75 text-[var(--sg-ink-0)] hover:border-[var(--sg-blue)]/35 hover:bg-[var(--sg-surface-elevated)]"
                    }`}
                  >
                    <ItemIcon itemRef={item.id} size="xs" />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-[10px] font-semibold text-[var(--sg-blue-deep)]">
                      +{item.haste}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ② 核心结论：一眼看懂能不能互刷、各技能还差多少急速 */}
        <div className="mb-3 rounded-[12px] border border-[var(--sg-blue)]/20 bg-[var(--sg-blue-soft)]/55 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-[var(--sg-ink-0)]">
              <Sparkles size={15} className="text-[var(--sg-blue)]" />
              {loopEval.validIndices.length >= 2 ? (
                <span>
                  {loopEval.validIndices.map((idx) => `${keys[idx]}(${currentRanks[idx]}级)`).join(" ⇄ ")}
                </span>
              ) : (
                <span>互刷结果</span>
              )}
              <span className="rounded-full bg-[var(--sg-surface-elevated)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--sg-ink-1)]">
                当前面板急速 +{total}
              </span>
            </div>

            {recommendedNextGear ? (
              <button
                type="button"
                onClick={() => toggleGearItem(recommendedNextGear.id)}
                className="inline-flex items-center gap-1 rounded-[7px] bg-[var(--sg-surface-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--sg-blue-deep)] shadow-2xs hover:opacity-85"
              >
                <ItemIcon itemRef={recommendedNextGear.id} size="2xs" />
                <span>+ 补 {recommendedNextGear.name} (+{recommendedNextGear.haste})</span>
              </button>
            ) : null}
          </div>

          {loopEval.validIndices.length < 2 ? (
            <div className="mt-2 rounded-[9px] bg-[var(--sg-surface-elevated)] px-3 py-2 text-[12px] text-[var(--sg-ink-2)]">
              请在下方至少勾选 <b>2 个已加点技能</b>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[9px] bg-[var(--sg-surface-elevated)] px-3 py-2">
              {loopEval.ready ? (
                <span className="text-[14px] font-bold text-[var(--sg-success)]">
                  ✓ 可以无限互刷！（{loopEval.validIndices.map((idx) => keys[idx]).join(" ⇄ ")} 不停手）
                </span>
              ) : loopEval.neededExtraHaste < 500 ? (
                <span className="text-[14px] font-bold text-[var(--sg-ink-0)]">
                  还差 <b className="text-[var(--sg-blue-deep)]">+{loopEval.neededExtraHaste}</b> 急速就能互刷
                </span>
              ) : (
                <span className="text-[13px] font-semibold text-[var(--sg-ink-1)]">
                  基础冷却太长，需要拿「面包」海克斯
                </span>
              )}

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                {loopEval.details.map((d) => (
                  <span
                    key={d.idx}
                    className={`rounded-[6px] px-2 py-0.5 font-medium ${
                      d.ready
                        ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                        : "bg-[var(--sg-fill-1)] text-[var(--sg-ink-1)]"
                    }`}
                  >
                    {keys[d.idx]}({currentRanks[d.idx]}级)：
                    {d.ready
                      ? "✓ 够刷"
                      : d.neededExtraHaste < 500
                        ? `差 +${d.neededExtraHaste}`
                        : "缺面包"}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ③ 技能勾选与等级控制：只留冷却与结果，彻底去掉容易误解的冗余列 */}
        <div className="space-y-1.5">
          {plan.map(({ value, coverage }, i) => {
            const rank = currentRanks[i];
            const maxRank = skills[i].cd.length;
            const picked = activePickedSkills.includes(i);
            const detail = loopEval.details.find((d) => d.idx === i);
            const directResets = coverage
              .map((cov, j) => (cov !== null && cov >= 1 ? keys[j] : null))
              .filter(Boolean);
            return (
              <div
                key={i}
                className={`grid grid-cols-[auto_minmax(120px,1.4fr)_104px_88px_minmax(118px,1fr)] items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-[12px] tabular-nums transition-colors ${
                  picked ? "bg-[var(--sg-blue-soft)]/70 ring-1 ring-[var(--sg-blue)]/35" : "bg-[var(--sg-fill-1)]"
                }`}
              >
                {i < 3 ? (
                  <button
                    type="button"
                    aria-pressed={picked}
                    disabled={rank <= 0}
                    onClick={() => toggleSkill(i)}
                    title={picked ? "取消参与互刷" : "勾选参与互刷"}
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] border transition-colors ${
                      picked
                        ? "border-[var(--sg-blue)] bg-[var(--sg-blue)] text-white"
                        : "border-[var(--sg-ink-2)]/40 bg-[var(--sg-surface-elevated)]"
                    }`}
                  >
                    {picked ? <Check size={12} strokeWidth={3} /> : null}
                  </button>
                ) : (
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center text-[10px] font-semibold text-[var(--sg-ink-2)]"
                    title="大招冷却较长，不参与无限循环，仅提示能否一发刷好其它技能"
                  >
                    大招
                  </span>
                )}

                <div className="flex min-w-0 items-center gap-2">
                  {champMeta ? (
                    <AbilityIcon champKey={champMeta.key} slot={keys[i]} name={skills[i].name} size="sm" />
                  ) : null}
                  <span className="truncate font-semibold text-[var(--sg-ink-0)]">
                    {keys[i]} · {skills[i].name}
                  </span>
                </div>

                {/* 等级步进器 */}
                <div className="inline-flex h-7 items-center justify-between rounded-[7px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] px-0.5">
                  <button
                    type="button"
                    aria-label={`${keys[i]} 降一级`}
                    disabled={rank <= 0}
                    onClick={() => stepSkillRank(i, -1, maxRank)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] text-[var(--sg-ink-1)] transition-colors hover:bg-[var(--sg-row-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span className="min-w-[34px] text-center text-[11px] font-semibold text-[var(--sg-ink-0)]">
                    {rank > 0 ? `${rank} 级` : "未点"}
                  </span>
                  <button
                    type="button"
                    aria-label={`${keys[i]} 升一级`}
                    disabled={rank >= maxRank}
                    onClick={() => stepSkillRank(i, 1, maxRank)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] text-[var(--sg-ink-1)] transition-colors hover:bg-[var(--sg-row-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>

                <span className="text-[var(--sg-ink-1)]">
                  冷却 <b>{value ? `${value.toFixed(1)}s` : "—"}</b>
                </span>

                <span className="truncate text-right text-[11px]">
                  {rank <= 0 ? (
                    <span className="text-[var(--sg-ink-2)]">未加点</span>
                  ) : detail ? (
                    detail.ready ? (
                      <span className="font-semibold text-[var(--sg-success)]">✓ 够刷</span>
                    ) : detail.neededExtraHaste < 500 ? (
                      <span className="font-semibold text-[var(--sg-blue-deep)]">
                        差 +{detail.neededExtraHaste} 急速
                      </span>
                    ) : (
                      <span className="text-[var(--sg-ink-2)]">需拿面包海克斯</span>
                    )
                  ) : directResets.length > 0 ? (
                    <span className="font-semibold text-[var(--sg-success)]">
                      放它直接刷好 {directResets.join("/")}
                    </span>
                  ) : (
                    <span className="text-[var(--sg-ink-2)]">—</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </dialog>
    </>
  );
}
