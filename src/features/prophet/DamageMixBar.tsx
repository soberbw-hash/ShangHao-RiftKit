import type { LobbySlotAnalysis } from "./types";

function computeMix(slots: LobbySlotAnalysis[]) {
  // 无数据时返回 null，绝不返回编造的比例
  if (slots.length === 0) return null;
  let ad = 0;
  let ap = 0;
  for (const s of slots) {
    // 混合伤害并入 AP 侧展示：之前单独计了 mixed 却没人用，是纯粹的无效计算
    if (s.damageType === "AD") ad++;
    else ap++;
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
    <div className="flex min-w-0 flex-col gap-1.5 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className={`shrink-0 text-[11px] font-semibold ${accentText}`}>{label}</span>
        {mix === null ? (
          <span className="truncate text-[11px] text-[var(--sg-ink-2)]">暂无公开数据</span>
        ) : (
          <span className="shrink-0 tabular-nums text-[11px] text-[var(--sg-ink-2)]">
            AD {mix.ad}% · AP {mix.ap}% · 混 {mix.mixed}%
          </span>
        )}
      </div>
      {mix !== null ? (
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--sg-fill-1)]">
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
      ) : null}
    </div>
  );

  return (
    <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-4">
      {renderBar("我方伤害构成", "text-[#4da3ff]", blue)}
      {renderBar("敌方抗性建议", "text-[#e25c69]", red)}
    </div>
  );
};
