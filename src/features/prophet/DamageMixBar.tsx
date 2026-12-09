import type { LobbySlotAnalysis } from "./types";

function computeMix(slots: LobbySlotAnalysis[]) {
  // 无数据时返回 null，绝不返回编造的比例
  if (slots.length === 0) return null;
  let ad = 0;
  let ap = 0;
  let mixed = 0;
  for (const s of slots) {
    if (s.damageType === "AD") ad++;
    else if (s.damageType === "AP") ap++;
    else mixed++;
  }
  const total = slots.length;
  return {
    ad: Math.round((ad / total) * 100),
    ap: Math.round((ap / total) * 100),
    mixed: Math.max(0, 100 - Math.round((ad / total) * 100) - Math.round((ap / total) * 100)),
  };
}

export const DamageMixBar = ({
  blueSlots,
  redSlots,
}: {
  blueSlots: LobbySlotAnalysis[];
  redSlots: LobbySlotAnalysis[];
}) => {
  const blue = computeMix(blueSlots);
  const red = computeMix(redSlots);

  const renderBar = (
    label: string,
    accentText: string,
    mix: { ad: number; ap: number; mixed: number } | null,
  ) => (
    <div className="flex flex-1 items-center gap-3">
      <span className={`shrink-0 text-[11px] font-semibold ${accentText}`}>{label}</span>
      {mix === null ? (
        <span className="text-[11px] text-[var(--sg-ink-2)]">暂无公开数据（未进入选人或对手未公开）</span>
      ) : (
        <>
          <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-[var(--sg-glass-bg-soft)]">
            {mix.ad > 0 ? (
              <div style={{ width: `${mix.ad}%` }} className="bg-[#e5a93b]" title={`物理 AD ${mix.ad}%`} />
            ) : null}
            {mix.ap > 0 ? (
              <div style={{ width: `${mix.ap}%` }} className="bg-[#4da3ff]" title={`法术 AP ${mix.ap}%`} />
            ) : null}
            {mix.mixed > 0 ? (
              <div style={{ width: `${mix.mixed}%` }} className="bg-[#a78bfa]" title={`混合/真实 ${mix.mixed}%`} />
            ) : null}
          </div>
          <span className="shrink-0 tabular-nums text-[11px] text-[var(--sg-ink-2)]">
            AD {mix.ad}% · AP {mix.ap}% · 混 {mix.mixed}%
          </span>
        </>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2 md:flex-row md:items-center md:gap-5">
      {renderBar("我方伤害构成", "text-[#4da3ff]", blue)}
      <div className="hidden h-3 w-px bg-[var(--sg-divider)] md:block" />
      {renderBar("敌方抗性建议", "text-[#e25c69]", red)}
    </div>
  );
};
