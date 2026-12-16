import { useMemo, useRef, useState } from "react";
import {
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { ChampionPicker } from "@/components/ChampionPicker";
import { ItemIcon } from "@/components/LoLAssets";
import { ITEMS_DB } from "@/data/knowledgeBase";
import data from "@/data/spellCooldowns.json";

const book: Record<string, { name: string; cd: number[] }[]> = data.skills;
const keys: readonly string[] = ["Q", "W", "E", "R"];

/** 统一按正常连招/轻松按节奏（每技能间约 0.5s 抬手间隔）计算，免去多余手速档位选择 */
const DEFAULT_CAST_GAP = 0.5;

const gear = ITEMS_DB.map((i) => ({
  ...i,
  haste: Number(i.stats.match(/(\d+)技能急速/)?.[1] ?? 0),
}))
  .filter((i) => i.haste && ["传说", "鞋类"].includes(i.tier))
  .sort((a, b) => b.haste - a.haste);

const boosts = [
  ["循环往复", 60, -1],
  ["面包和黄油", 100, 0],
  ["面包和果酱", 100, 1],
  ["面包和奶酪", 100, 2],
  ["终极唤醒", 30, 3],
] as const;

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

export function Archmage({ hero }: { hero: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id, setId] = useState(hero);
  const [ranks, setRanks] = useState<number[]>([]);
  const [manual, setManual] = useState(0);
  const [bonus, setBonus] = useState<string[]>([]);
  const [items, setItems] = useState<number[]>([]);

  const skills = book[id] ?? [];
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

  const recommendedNextGear = useMemo(() => {
    if (!summary.bestPair || summary.bestPair.ready || summary.bestPair.neededExtraHaste > 150) {
      return null;
    }
    const avail = gear.filter((g) => !items.includes(g.id));
    return (
      avail.find((g) => g.haste >= summary.bestPair!.neededExtraHaste) ?? avail[0] ?? null
    );
  }, [items, summary]);

  const stepSkillRank = (idx: number, delta: number, maxRank: number) => {
    const next = [...currentRanks];
    next[idx] = Math.max(0, Math.min(maxRank, (next[idx] ?? maxRank) + delta));
    setRanks(next);
  };

  return (
    <>
      <button
        className="rk-tool-btn"
        onClick={() => {
          if (id !== hero) {
            setId(hero);
            setRanks([]);
          }
          dialog.current?.showModal();
        }}
      >
        <Calculator size={14} />
        大法师计算器
      </button>

      <dialog ref={dialog} className="archmage" aria-label="大法师计算器">
        <header className="mb-3 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <strong className="text-[15px] text-[var(--sg-blue-deep)]">大法师互刷计算器</strong>
              <span className="rounded-full bg-[var(--sg-blue-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--sg-blue-deep)]">
                放技能返还另一技能 30% 冷却
              </span>
            </div>
            <p className="!mt-0.5 text-[11px] text-[var(--sg-ink-2)]">
              ① 选英雄、海克斯和急速装 → ② 看上方能否互刷 / 还差多少急速 → ③ 点下方左右箭头控技能等级
            </p>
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

        {/* ① 先配条件：英雄 + 装备 + 额外急速 + 海克斯（可多选） */}
        <div className="mb-3 space-y-2 rounded-[12px] bg-[var(--sg-fill-1)] p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[165px] flex-1">
              <ChampionPicker
                value={id}
                onChange={(v) => {
                  setId(v);
                  setRanks([]);
                }}
                ariaLabel="计算英雄"
              />
            </div>

            <select
              aria-label="选择急速装备"
              value=""
              disabled={items.length >= 6}
              onChange={(e) => {
                if (e.target.value) setItems([...items, Number(e.target.value)]);
              }}
              className="h-9 rounded-[9px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] px-2.5 py-0 text-[12px] leading-none"
            >
              <option value="">+ 添加急速装 ({items.length}/6)</option>
              {gear.map((i) => (
                <option key={i.id} value={i.id} disabled={items.includes(i.id)}>
                  {i.name} (+{i.haste})
                </option>
              ))}
            </select>

            <label className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] px-2.5 text-[11px] text-[var(--sg-ink-1)]">
              <span>额外急速</span>
              <input
                type="number"
                min={0}
                max={999}
                value={manual}
                onChange={(e) => setManual(Math.max(0, Math.min(999, Number(e.target.value))))}
                className="h-6 !w-[54px] rounded-[6px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] !px-1.5 !py-0 text-center text-[12px] font-semibold tabular-nums"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setItems([]);
                setBonus([]);
                setManual(0);
                setRanks([]);
              }}
              className="inline-flex h-9 items-center gap-1 rounded-[9px] px-2.5 text-[11px] text-[var(--sg-ink-2)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]"
              title="重置全部条件"
            >
              <RotateCcw size={12} /> 重置
            </button>
          </div>

          {/* 明确标出「可多选叠加」的勾选式海克斯按钮 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--sg-ink-1)]">
              海克斯 <span className="text-[var(--sg-ink-2)]">(可多选)</span>：
            </span>
            {boosts.map(([name, n, i]) => {
              const active = bonus.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBonus(active ? bonus.filter((x) => x !== name) : [...bonus, name])}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border px-2 py-1 text-[11px] font-medium transition-all ${
                    active
                      ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)] shadow-xs"
                      : "border-[var(--sg-blue)]/25 bg-[var(--sg-surface-elevated)] text-[var(--sg-ink-0)] shadow-2xs hover:border-[var(--sg-blue)]/55"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition-colors ${
                      active
                        ? "border-[var(--sg-blue)] bg-[var(--sg-blue)] text-white"
                        : "border-[var(--sg-ink-2)]/45 bg-transparent"
                    }`}
                  >
                    {active ? <Check size={10} strokeWidth={3} /> : null}
                  </span>
                  <span>
                    {name} ({i >= 0 ? keys[i] : "全"}+{n})
                  </span>
                </button>
              );
            })}
          </div>

          {items.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-[var(--sg-ink-2)]">
              <span>已选装备：</span>
              {items.map((n) => (
                <button
                  key={n}
                  type="button"
                  title="点击移除该装备"
                  onClick={() => setItems(items.filter((x) => x !== n))}
                  className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-surface-elevated)] p-0.5 pr-1.5 transition-opacity hover:opacity-75"
                >
                  <ItemIcon itemRef={n} size="xs" />
                  <X size={10} />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* ② 核心互刷结论：第一眼看到「能不能互刷 / 还差多少急速」 */}
        <div className="mb-3 rounded-[12px] border border-[var(--sg-blue)]/20 bg-[var(--sg-blue-soft)]/55 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--sg-ink-0)]">
              <Sparkles size={15} className="text-[var(--sg-blue)]" />
              <span>当前互刷结论（面板基础急速 +{total}）</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              {[50, 100, 150].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setManual(v)}
                  className={`rounded-[6px] px-2 py-0.5 font-medium transition-colors ${
                    manual === v
                      ? "bg-[var(--sg-blue)] text-white"
                      : "bg-[var(--sg-surface-elevated)] text-[var(--sg-blue-deep)] hover:bg-white"
                  }`}
                >
                  额外+{v}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div className="rounded-[9px] bg-[var(--sg-surface-elevated)] px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--sg-ink-2)]">最优双技能对刷</div>
              {summary.bestPair ? (
                <div className="mt-0.5">
                  <div className="text-[13px] font-bold text-[var(--sg-ink-0)]">
                    {keys[summary.bestPair.indices[0]]} ⇄ {keys[summary.bestPair.indices[1]]}（
                    {skills[summary.bestPair.indices[0]]?.name} /{" "}
                    {skills[summary.bestPair.indices[1]]?.name}）
                  </div>
                  <div className="mt-1 text-[11px]">
                    {summary.bestPair.ready ? (
                      <span className="font-semibold text-[var(--sg-success)]">
                        ✓ 当前已可无缝互刷（按正常连招不断档）
                      </span>
                    ) : summary.bestPair.neededExtraHaste < 450 ? (
                      <span className="text-[var(--sg-ink-1)]">
                        还差 <b className="text-[var(--sg-blue-deep)]">+{summary.bestPair.neededExtraHaste}</b>{" "}
                        急速可无限对刷
                        {recommendedNextGear ? (
                          <button
                            type="button"
                            onClick={() => setItems([...items, recommendedNextGear.id])}
                            className="ml-1.5 font-medium text-[var(--sg-blue-deep)] underline decoration-dotted"
                          >
                            + 补{recommendedNextGear.name}(+{recommendedNextGear.haste})
                          </button>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-[var(--sg-ink-2)]">基础冷却偏长，需配合上方「面包类」+100急速海克斯</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-[12px] text-[var(--sg-ink-2)]">至少保留 2 个已加点基础技能</div>
              )}
            </div>

            <div className="rounded-[9px] bg-[var(--sg-surface-elevated)] px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--sg-ink-2)]">三技能滚键盘 & 大招刷新</div>
              <div className="mt-0.5 text-[12px] text-[var(--sg-ink-0)]">
                {summary.trioReady ? (
                  <div className="font-semibold text-[var(--sg-success)]">✓ Q → W → E 三技能轮转无缝！</div>
                ) : summary.trioNeededExtraHaste < 450 ? (
                  <div>
                    Q+W+E 轮转还差{" "}
                    <b className="text-[var(--sg-blue-deep)]">+{summary.trioNeededExtraHaste}</b> 急速
                  </div>
                ) : (
                  <div className="text-[var(--sg-ink-2)]">三技能均较长，建议主打双技能互刷</div>
                )}
              </div>
              {summary.oneStepResets.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-1 text-[11px]">
                  {summary.oneStepResets.map((r) => (
                    <span
                      key={r.casterIdx}
                      className="rounded bg-[var(--sg-success-soft)] px-1.5 py-0.5 font-medium text-[var(--sg-success)]"
                    >
                      放 {keys[r.casterIdx]} 直接刷好 {r.targets.map((t) => keys[t]).join("/")}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">暂无单发直接清零另一技能的组合</div>
              )}
            </div>
          </div>
        </div>

        {/* ③ 技能控等级：左右箭头快点调级，实时看实际冷却与返还时间 */}
        <div className="space-y-1.5">
          {plan.map(({ value, refund, coverage }, i) => {
            const rank = currentRanks[i];
            const maxRank = skills[i].cd.length;
            const directResets = coverage
              .map((cov, j) => (cov !== null && cov >= 1 ? keys[j] : null))
              .filter(Boolean);
            return (
              <div
                key={i}
                className="grid grid-cols-[minmax(120px,1.2fr)_102px_88px_92px_minmax(120px,1.2fr)] items-center gap-2 rounded-[9px] bg-[var(--sg-fill-1)] px-3 py-1.5 text-[12px] tabular-nums"
              >
                <span className="truncate font-semibold text-[var(--sg-ink-0)]">
                  {keys[i]} · {skills[i].name}
                </span>

                {/* 等级步进器：左减右加，方便快速控等级对比冷却差 */}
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
                  实际 <b>{value ? `${value.toFixed(1)}s` : "—"}</b>
                </span>
                <span className="text-[var(--sg-blue-deep)]">
                  返还 <b>{refund ? `${refund.toFixed(1)}s` : "—"}</b>
                </span>
                <span className="truncate text-right text-[11px]">
                  {directResets.length > 0 ? (
                    <span className="font-semibold text-[var(--sg-success)]">
                      可直接刷好 {directResets.join(" / ")}
                    </span>
                  ) : value > 0 ? (
                    <span className="text-[var(--sg-ink-2)]">帮其它减 {refund.toFixed(1)}s</span>
                  ) : (
                    <span className="text-[var(--sg-ink-2)]">未加点</span>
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
