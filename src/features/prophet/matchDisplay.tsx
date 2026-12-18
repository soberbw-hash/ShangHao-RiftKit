import { Crown, Droplet, Flame, Medal, Star, Swords, type LucideIcon } from "lucide-react";
import type { MatchParticipantStats } from "@/types/domain";

const num = (v?: number | null) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** KDA 字色高亮：红=真正杀疯了 / 金=几乎不死 / 蓝=高 KDA，其余保持常色 */
type KdaTone = "hot" | "clean" | "good" | "normal";

/**
 * 红色门槛要给足区分度：只有「20 杀以上」「15 杀且死亡 ≤3」「零阵亡 12 杀以上」才标红，
 * 12 杀出头或死得多的高击杀局不再一律变红，避免满屏都是红的。
 */
export function kdaTone(m: MatchParticipantStats): KdaTone {
  const k = num(m.kills);
  const d = num(m.deaths);
  const a = num(m.assists);
  if (k >= 20 || (k >= 15 && d <= 3) || (d === 0 && k >= 12)) return "hot";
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
      return "本局属于乱杀局（20 杀以上，或 15 杀且死亡 ≤3，或零阵亡 12 杀以上）";
    case "clean":
      return m.deaths === 0 ? "整局零阵亡" : "整局只死了 1 次";
    case "good":
      return "高 KDA，失误很少";
    default:
      return undefined;
  }
}

type MatchTagTone = "gold" | "silver" | "red" | "blue" | "muted";
type MatchTagId = "mvp" | "svp" | "godlike" | "penta" | "quadra" | "triple" | "double" | "firstblood";
interface MatchTag {
  id: MatchTagId;
  label: string;
  tone: MatchTagTone;
  hint: string;
}

/** 单局表现标注：MVP / SVP、超神、五杀~双杀、一血（与 KDA 变色互不绑定） */
export function matchTags(m: MatchParticipantStats): MatchTag[] {
  const tags: MatchTag[] = [];
  if (m.mvp) {
    tags.push({
      id: "mvp",
      label: "MVP",
      tone: "gold",
      hint: "本局队内综合表现最佳（按 KDA、伤害、经济、视野与承伤/治疗/控制综合计算）",
    });
  } else if (m.svp) {
    tags.push({
      id: "svp",
      label: "SVP",
      tone: "silver",
      hint: "败方队内综合表现最佳（按 KDA、伤害、经济、视野与承伤/治疗/控制综合计算）",
    });
  }
  const spree = num(m.killingSpreeMax);
  if (spree >= 8) {
    tags.push({ id: "godlike", label: "超神", tone: "red", hint: `本局最高不死亡连杀 ${spree} 次，达成超神` });
  }
  const mk = num(m.multiKillMax);
  if (mk >= 5) tags.push({ id: "penta", label: "五杀", tone: "red", hint: "本局拿到五杀" });
  else if (mk === 4) tags.push({ id: "quadra", label: "四杀", tone: "red", hint: "本局拿到四杀" });
  else if (mk === 3) tags.push({ id: "triple", label: "三杀", tone: "blue", hint: "本局拿到三杀" });
  else if (mk === 2) tags.push({ id: "double", label: "双杀", tone: "muted", hint: "本局拿到双杀" });
  if (m.firstBlood) {
    tags.push({ id: "firstblood", label: "一血", tone: "muted", hint: "本局拿到一血" });
  }
  return tags;
}

const TAG_ICON: Record<MatchTagId, LucideIcon> = {
  mvp: Crown,
  svp: Medal,
  godlike: Flame,
  penta: Star,
  quadra: Swords,
  triple: Swords,
  double: Swords,
  firstblood: Droplet,
};

const TONE_CLASS: Record<MatchTagTone, string> = {
  gold: "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]",
  silver: "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]",
  red: "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]",
  blue: "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]",
  muted: "bg-[var(--sg-fill-2)] text-[var(--sg-ink-1)]",
};

/** 图标徽章：冠军/奖牌/火焰/星/双剑/水滴 + 短标签，放在战绩行右侧空白区 */
export function MatchBadges({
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
      {shown.map((t) => {
        const Icon = TAG_ICON[t.id];
        return (
          <span
            key={t.id}
            title={t.hint}
            className={`inline-flex h-[19px] shrink-0 items-center gap-1 rounded-[6px] px-1.5 text-[10px] font-bold leading-none ${TONE_CLASS[t.tone]}`}
          >
            <Icon className="h-3 w-3" strokeWidth={2.4} />
            {t.label}
          </span>
        );
      })}
    </span>
  );
}
