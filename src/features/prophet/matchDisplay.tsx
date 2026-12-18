import type { MatchParticipantStats } from "@/types/domain";

const num = (v?: number | null) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** KDA 字色高亮：乱杀 / 几乎不死 / 高 KDA，让亮眼战绩一眼跳出来 */
type KdaTone = "hot" | "clean" | "good" | "normal";

export function kdaTone(m: MatchParticipantStats): KdaTone {
  const k = num(m.kills);
  const d = num(m.deaths);
  const a = num(m.assists);
  if (k >= 12 || (k >= 10 && d <= 3)) return "hot";
  if (d <= 1 && k + a >= 5) return "clean";
  if (d <= 3 && k + a >= 10 && (k + a) / Math.max(1, d) >= 4.5) return "good";
  return "normal";
}

export function kdaToneClass(m: MatchParticipantStats): string {
  switch (kdaTone(m)) {
    case "hot":
      return "rk-kda-hot";
    case "clean":
      return "rk-kda-clean";
    case "good":
      return "rk-kda-good";
    default:
      return "";
  }
}

export function kdaToneHint(m: MatchParticipantStats): string | undefined {
  switch (kdaTone(m)) {
    case "hot":
      return "击杀很多，本局收割表现突出";
    case "clean":
      return m.deaths === 0 ? "整局零阵亡" : "整局只死了 1 次";
    case "good":
      return "高 KDA，失误很少";
    default:
      return undefined;
  }
}

type MatchTagTone = "gold" | "silver" | "red" | "blue" | "muted";
interface MatchTag {
  label: string;
  tone: MatchTagTone;
  hint: string;
}

/** 单局标注：MVP / SVP、多杀、一血 */
export function matchTags(m: MatchParticipantStats): MatchTag[] {
  const tags: MatchTag[] = [];
  if (m.mvp) {
    tags.push({
      label: "MVP",
      tone: "gold",
      hint: "本局队内综合表现最佳（按 KDA、伤害、经济、视野与承伤/治疗/控制综合计算）",
    });
  } else if (m.svp) {
    tags.push({
      label: "SVP",
      tone: "silver",
      hint: "败方队内综合表现最佳（按 KDA、伤害、经济、视野与承伤/治疗/控制综合计算）",
    });
  }
  const mk = num(m.multiKillMax);
  if (mk >= 5) tags.push({ label: "五杀", tone: "red", hint: "本局拿到五杀" });
  else if (mk === 4) tags.push({ label: "四杀", tone: "red", hint: "本局拿到四杀" });
  else if (mk === 3) tags.push({ label: "三杀", tone: "blue", hint: "本局拿到三杀" });
  else if (mk === 2) tags.push({ label: "双杀", tone: "blue", hint: "本局拿到双杀" });
  if (m.firstBlood) tags.push({ label: "一血", tone: "muted", hint: "本局拿到一血" });
  return tags;
}

const TONE_CLASS: Record<MatchTagTone, string> = {
  gold: "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]",
  silver: "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]",
  red: "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]",
  blue: "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]",
  muted: "bg-[var(--sg-fill-2)] text-[var(--sg-ink-1)]",
};

export function MatchTags({
  match,
  limit,
  className = "",
}: {
  match: MatchParticipantStats;
  limit?: number;
  className?: string;
}) {
  const tags = matchTags(match);
  if (tags.length === 0) return null;
  const shown = limit ? tags.slice(0, limit) : tags;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {shown.map((t) => (
        <span
          key={t.label}
          title={t.hint}
          className={`shrink-0 rounded-[5px] px-1 py-[1px] text-[9px] font-bold leading-[13px] ${TONE_CLASS[t.tone]}`}
        >
          {t.label}
        </span>
      ))}
    </span>
  );
}
