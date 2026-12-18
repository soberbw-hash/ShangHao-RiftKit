import book from "@/data/spellCooldowns.json";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";

type SkillSlot = "Q" | "W" | "E" | "R";

export interface SkillPriority {
  /** 主升技能 */
  primary: SkillSlot;
  /** 次升技能 */
  secondary: SkillSlot;
  /** 有大点大 */
  hasUlt: boolean;
}

/**
 * 把「主Q副E，有R点R」解析为结构化优先级。
 * 只解析来源实际提供的主副优先级，不据此杜撰 1~18 级学习顺序。
 */
export function parseSkillPriority(skillOrder: string | null | undefined): SkillPriority | null {
  if (!skillOrder) return null;
  const m = /主\s*([QWE])\s*副\s*([QWE])/.exec(skillOrder);
  if (!m) return null;
  return {
    primary: m[1] as SkillSlot,
    secondary: m[2] as SkillSlot,
    hasUlt: skillOrder.includes("有R点R"),
  };
}

interface SkillMechanic {
  slot: "P" | SkillSlot;
  name: string;
  summary: string;
  /** 各等级冷却秒数；被动为空数组 */
  cooldownByRank: number[];
  /** 展示用：14 / 12 / 10 / 8 / 6 秒 */
  cooldownText: string;
}

export function formatCooldown(cd: number[]): string {
  return cd.length ? `${cd.join(" / ")} 秒` : "";
}

type CooldownBook = { patch: string; skills: Record<string, Array<{ name: string; cd: number[] }>> };
const cooldowns = book as CooldownBook;

/** 英雄技能数值（带版本）：冷却取自 Data Dragon，伤害/加成等暂缺的字段不编造 */
export function championSkillMechanics(championId: number): {
  patch: string;
  source: string;
  skills: SkillMechanic[];
} | null {
  const meta = CHAMPIONS_DB.find((c) => c.id === championId);
  if (!meta) return null;
  const row = cooldowns.skills[String(championId)] ?? [];
  const bySlot: Record<string, number[]> = {
    Q: row[0]?.cd ?? [],
    W: row[1]?.cd ?? [],
    E: row[2]?.cd ?? [],
    R: row[3]?.cd ?? [],
  };
  return {
    patch: cooldowns.patch,
    source: `Data Dragon ${cooldowns.patch}`,
    skills: meta.spells.map((sp) => {
      const cd = sp.slot === "P" ? [] : (bySlot[sp.slot] ?? []);
      return {
        slot: sp.slot,
        name: sp.name,
        summary: sp.summary,
        cooldownByRank: cd,
        cooldownText: formatCooldown(cd),
      };
    }),
  };
}
