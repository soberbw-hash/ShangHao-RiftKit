import { ITEMS_DB } from "@/data/knowledgeBase";
import { mayhem } from "@/data/haidouData";
import { getItemIconUrl } from "@/data/lolAssets";
import type { Choice } from "./owned";

/**
 * 根据已拿海克斯给出互补装备建议（超时空 / 羁绊类强化的常识规则 + 英雄海斗实测出装兜底）。
 * 独立成轻量模块：出装跟随浮窗只需要这几行规则，不必加载整套配装弹窗与海斗图鉴。
 */
export function suggestGear(hero: number, choices: Choice[]) {
  const base = mayhem(hero)?.items ?? [];
  const hints = new Map<string, string>();
  function add(name: string, reason: string) {
    if (getItemIconUrl(name) && !hints.has(name)) hints.set(name, reason);
  }
  const ap = base.some((name) => ITEMS_DB.find((i) => i.name === name)?.stats.includes("法术强度"));
  for (const { name } of choices) {
    if (name.startsWith("升级：")) {
      const item = name.slice(3);
      add(item === "中娅" ? "中娅沙漏" : item, "对应装备升级 · " + name);
    }
    if (name === "珠光护手") {
      if (ap) add("灭世者的死亡之帽", "高法强提高技能伤害，技能暴击也能受益");
      else add("无尽之刃", "走暴击路线时补充暴击概率与暴击伤害");
    }
    if (name === "虚幻武器") add(ap ? "纳什之牙" : "破败王者之刃", "技能附带攻击特效，可利用额外命中伤害");
    if (name === "老练狙神" && (ap || hero === 145)) add("卢登的伙伴", "远距离技能消耗路线，利用技能命中的额外伤害");
    if (name === "大法师" && ap) add("星界驱驰", "技能急速缩短基础循环。可在攻略页试算返还");
    if (name === "炼狱导管" && ap) add("兰德里的折磨", "持续技能伤害路线，可搭配装备灼烧");
  }
  for (const item of base) add(item, "英雄常规出装 · " + mayhem(hero)?.route);
  return [...hints].map(([name, reason]) => ({ name, reason }));
}
