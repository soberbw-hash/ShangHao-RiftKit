import { useMemo, useRef, useState } from "react";
import { Calculator, ChevronDown, ChevronUp, RotateCcw, Sparkles, X } from "lucide-react";
import { ChampionPicker } from "@/components/ChampionPicker";
import { ItemIcon } from "@/components/LoLAssets";
import { ITEMS_DB } from "@/data/knowledgeBase";
import data from "@/data/spellCooldowns.json";

const book: Record<string, { name: string; cd: number[] }[]> = data.skills;
const keys: readonly string[] = ["Q", "W", "E", "R"];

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

const PACE_PRESETS = [
  { label: "极限手速 (0.25s)", value: 0.25 },
  { label: "正常连招 (0.45s)", value: 0.45 },
  { label: "轻松按 (0.7s)", value: 0.7 },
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
  /** 直接单步互刷/刷新关系，例如「R(返12.0s) → 直接刷好 Q / W / E」 */
  oneStepResets: Array<{ casterIdx: number; targets: number[]; refund: number }>;
  /** 双向互刷（A⇄B 或主技能 2 技能轮转无空档，或者只差少量急速） */
  bestPair: {
    indices: [number, number];
    cycleSec: number;
    effectiveWaitSec: number;
    neededExtraHaste: number;
    ready: boolean;
  } | null;
  /** 三基础技能循环 Q+W+E 轮转检测 */
  trioReady: boolean;
  trioNeededExtraHaste: number;
}

/**
 * 以玩家「能不能连续按技能不停手」视角计算大法师效果：
 * - 单步秒刷：施放 A 返还 30% CD >= B 实际冷却 - 施法间隔
 * - 闭环互刷/轮转：在选定的技能组中轮流按每个技能（每次间隔 gap），自然经过的时间 + 其它技能平均返还 >= 各自冷却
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
    // 轮流按 I 和 J：按 I → 过 gap → 按 J → 过 gap 再回 I（经过 2*gap），加上对方返还 30% CD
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
        (needed < bestPair.neededExtraHaste) ||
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
    // 3 技能轮流按：每个技能等待期间历经 2 次间隔 (2*gap) + 平均另外 2 个技能的返还期望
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
  const [gap, setGap] = useState(0.45);
  const [bonus, setBonus] = useState<string[]>([]);
  const [items, setItems] = useState<number[]>([]);
  const [showMatrix, setShowMatrix] = useState(false);

  const skills = book[id] ?? [];
  const total = gear.filter((i) => items.includes(i.id)).reduce((n, i) => n + i.haste, manual);
  const haste = skills.map((_, i) =>
    boosts.reduce(
      (n, [name, amount, idx]) => n + (bonus.includes(name) && (idx === -1 || idx === i) ? amount : 0),
      total,
    ),
  );
  const base = skills.map((spell, i) => spell.cd[(ranks[i] ?? spell.cd.length) - 1] ?? 0);
  const plan = useMemo(() => cooldownPlan(base, haste, gap), [base, haste, gap]);
  const summary = useMemo(() => analyzeArchmageLoops(base, haste, gap), [base, haste, gap]);

  const recommendedNextGear = useMemo(() => {
    if (!summary.bestPair || summary.bestPair.ready || summary.bestPair.neededExtraHaste > 150) return null;
    const avail = gear.filter((g) => !items.includes(g.id));
    return (
      avail.find((g) => g.haste >= summary.bestPair!.neededExtraHaste) ??
      avail[0] ??
      null
    );
  }, [items, summary]);

  const applyQuickCombo = (presetHaste: number, withLoop: boolean) => {
    setBonus(withLoop ? ["循环往复"] : []);
    setManual(presetHaste);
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
              选好英雄和急速装，直接告诉你<b className="font-semibold text-[var(--sg-ink-0)]">哪几个技能能互刷</b>、<b className="font-semibold text-[var(--sg-ink-0)]">还差多少急速无限连</b>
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

        {/* 1. 选英雄 & 连招节奏 */}
        <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-[10px] bg-[var(--sg-fill-1)] p-2">
          <div className="min-w-[180px] flex-1">
            <ChampionPicker
              value={id}
              onChange={(v) => {
                setId(v);
                setRanks([]);
              }}
              ariaLabel="计算英雄"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {PACE_PRESETS.map((p) => {
              const active = Math.abs(gap - p.value) < 0.05;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setGap(p.value)}
                  className={`rounded-[7px] px-2 py-1 text-[11px] transition-colors ${
                    active
                      ? "bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                      : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setItems([]);
              setBonus([]);
              setManual(0);
              setGap(0.45);
              setRanks([]);
            }}
            className="inline-flex items-center gap-1 rounded-[7px] px-2 py-1 text-[11px] text-[var(--sg-ink-2)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]"
            title="重置全部条件"
          >
            <RotateCcw size={12} /> 重置
          </button>
        </div>

        {/* 2. 直觉结论卡片：第一眼看到「能不能互刷 / 怎么凑急速」 */}
        <div className="mb-3 rounded-[12px] border border-[var(--sg-blue)]/20 bg-[var(--sg-blue-soft)]/55 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--sg-ink-0)]">
              <Sparkles size={15} className="text-[var(--sg-blue)]" />
              <span>当前互刷结论（总装备/面板急速 +{total}）</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => applyQuickCombo(100, false)}
                className="rounded-[6px] bg-white/80 px-2 py-0.5 font-medium text-[var(--sg-blue-deep)] hover:bg-white"
              >
                试算 100 急速
              </button>
              <button
                type="button"
                onClick={() => applyQuickCombo(120, true)}
                className="rounded-[6px] bg-white/80 px-2 py-0.5 font-medium text-[var(--sg-blue-deep)] hover:bg-white"
              >
                试算成型(循环往复+120急速)
              </button>
            </div>
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {/* 双技能互刷卡片 */}
            <div className="rounded-[9px] bg-white/85 px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--sg-ink-2)]">双技能对刷（最优推荐）</div>
              {summary.bestPair ? (
                <div className="mt-0.5">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--sg-ink-0)]">
                    <span>
                      {keys[summary.bestPair.indices[0]]} ⇄ {keys[summary.bestPair.indices[1]]}（
                      {skills[summary.bestPair.indices[0]]?.name} / {skills[summary.bestPair.indices[1]]?.name}）
                    </span>
                  </div>
                  <div className="mt-1 text-[11px]">
                    {summary.bestPair.ready ? (
                      <span className="font-semibold text-[var(--sg-success)]">
                        已可无空档互刷（双技能轮流按基本不断档）
                      </span>
                    ) : summary.bestPair.neededExtraHaste < 450 ? (
                      <span className="text-[var(--sg-ink-1)]">
                        还差 <b className="text-[var(--sg-blue-deep)]">+{summary.bestPair.neededExtraHaste}</b> 急速可连续对刷
                        {recommendedNextGear ? (
                          <button
                            type="button"
                            onClick={() => setItems([...items, recommendedNextGear.id])}
                            className="ml-1.5 underline decoration-dotted text-[var(--sg-blue-deep)]"
                          >
                            + 补一件{recommendedNextGear.name}(+{recommendedNextGear.haste})
                          </button>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-[var(--sg-ink-2)]">基础冷却较长，建议搭配面包类 +100 急速海克斯</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-[12px] text-[var(--sg-ink-2)]">请启用至少 2 个基础技能</div>
              )}
            </div>

            {/* 三技能循环 & 大招重置卡片 */}
            <div className="rounded-[9px] bg-white/85 px-3 py-2">
              <div className="text-[11px] font-medium text-[var(--sg-ink-2)]">Q+W+E 三技能轮转 & 一键刷新</div>
              <div className="mt-0.5 text-[12px] text-[var(--sg-ink-0)]">
                {summary.trioReady ? (
                  <div className="font-semibold text-[var(--sg-success)]">Q → W → E 三技能滚键盘基本无缝！</div>
                ) : summary.trioNeededExtraHaste < 450 ? (
                  <div>
                    Q+W+E 轮转还差{" "}
                    <b className="text-[var(--sg-blue-deep)]">+{summary.trioNeededExtraHaste}</b> 急速
                  </div>
                ) : (
                  <div className="text-[var(--sg-ink-2)]">三技能均偏长，建议重点刷单套主副技能</div>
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

        {/* 3. 海克斯 + 装备急速快捷选择 */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--sg-ink-2)]">海克斯：</span>
          {boosts.map(([name, n, i]) => {
            const active = bonus.includes(name);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => setBonus(active ? bonus.filter((x) => x !== name) : [...bonus, name])}
                className={`rounded-[7px] border px-2 py-0.5 text-[11px] transition-colors ${
                  active
                    ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                    : "border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] text-[var(--sg-ink-1)]"
                }`}
              >
                {name} ({i >= 0 ? keys[i] : "全"}+{n})
              </button>
            );
          })}
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select
            aria-label="选择急速装备"
            value=""
            disabled={items.length >= 6}
            onChange={(e) => {
              if (e.target.value) setItems([...items, Number(e.target.value)]);
            }}
            className="h-8 rounded-[8px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] px-2.5 py-0 text-[12px] leading-none"
          >
            <option value="">+ 添加急速装备 ({items.length}/6)</option>
            {gear.map((i) => (
              <option key={i.id} value={i.id} disabled={items.includes(i.id)}>
                {i.name} (+{i.haste} 急速)
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1 text-[11px] text-[var(--sg-ink-1)]">
            额外急速
            <input
              type="number"
              min={0}
              max={999}
              value={manual}
              onChange={(e) => setManual(Math.max(0, Math.min(999, Number(e.target.value))))}
              className="h-7 w-[60px] rounded-[7px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-fill-1)] px-2 text-center text-[11px] tabular-nums"
            />
          </label>
          <div className="flex flex-wrap items-center gap-1">
            {items.map((n) => (
              <button
                key={n}
                type="button"
                title="点击移除该装备"
                onClick={() => setItems(items.filter((x) => x !== n))}
                className="rounded-md transition-opacity hover:opacity-75"
              >
                <ItemIcon itemRef={n} size="sm" />
              </button>
            ))}
          </div>
        </div>

        {/* 4. 玩家直觉 4 行技能条 */}
        <div className="space-y-1.5">
          {plan.map(({ value, refund, coverage }, i) => {
            const directResets = coverage
              .map((cov, j) => (cov !== null && cov >= 1 ? keys[j] : null))
              .filter(Boolean);
            return (
              <div
                key={i}
                className="grid grid-cols-[minmax(120px,1.2fr)_64px_92px_96px_minmax(130px,1.3fr)] items-center gap-2 rounded-[9px] bg-[var(--sg-fill-1)] px-3 py-1.5 text-[12px] tabular-nums"
              >
                <span className="truncate font-semibold text-[var(--sg-ink-0)]">
                  {keys[i]} · {skills[i].name}
                </span>
                <select
                  aria-label={keys[i] + " 技能等级"}
                  value={ranks[i] ?? skills[i].cd.length}
                  onChange={(e) => setRanks({ ...ranks, [i]: Number(e.target.value) })}
                  className="h-7 rounded-[6px] border border-[var(--sg-glass-stroke)] bg-white/85 px-1.5 py-0 text-[11px] leading-none"
                >
                  {Array.from({ length: skills[i].cd.length + 1 }, (_, j) => (
                    <option key={j} value={j}>
                      {j ? `${j} 级` : "未点"}
                    </option>
                  ))}
                </select>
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
                    <span className="text-[var(--sg-ink-2)]">帮其它技能减 {refund.toFixed(1)}s</span>
                  ) : (
                    <span className="text-[var(--sg-ink-2)]">未启用</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* 可折叠的详细比例矩阵，给想看精确数据的玩家 */}
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setShowMatrix((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sg-ink-2)] hover:text-[var(--sg-blue)]"
          >
            {showMatrix ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {showMatrix ? "收起完整抵消矩阵" : "展开完整抵消百分比表"}
          </button>
          {showMatrix ? (
            <table className="mt-2">
              <thead>
                <tr>
                  {["施放技能", "急速", "冷却", "返还", ...keys].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plan.map(({ value, refund, coverage }, i) => (
                  <tr key={i}>
                    <th>
                      {keys[i]} · {skills[i].name}
                    </th>
                    <td>{haste[i]}</td>
                    <td>{value ? value.toFixed(2) : "—"}</td>
                    <td>
                      <b>{refund ? refund.toFixed(2) : "—"}</b>
                    </td>
                    {coverage.map((v, j) => (
                      <td key={j} data-ready={v !== null && v >= 1}>
                        {v === null ? "·" : v >= 1 ? "可刷新" : Math.floor(100 * v) + "%"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
