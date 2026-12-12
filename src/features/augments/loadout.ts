import type { ChampionMeta } from "@/types/domain";
import { RUNES_DB } from "@/data/knowledgeBase";

const secondary: Record<string, string[]> = {
  精密: ["凯旋", "传说：急速"],
  主宰: ["血之滋味", "终极猎人"],
  巫术: ["法力流系带", "超然"],
  坚决: ["骸骨镀层", "过度生长"],
  启迪: ["神奇之鞋", "星界洞悉"],
};

export function buildRunes(hero: ChampionMeta) {
  const r = hero.recommendedRunes;
  const main = [r.keystone, ...r.subRunes].map((name, slot) =>
    RUNES_DB.find((a) => a.name === name && a.tree === r.primaryTree && a.slotIndex === slot));
  const sub = secondary[r.secondaryTree]?.map((name) =>
    RUNES_DB.find((a) => a.name === name && a.tree === r.secondaryTree && !a.isKeystone));
  if (main.length !== 4 || main.some((a) => !a) || !sub || sub.some((a) => !a)
    || sub[0]?.slotIndex === sub[1]?.slotIndex || r.primaryTree === r.secondaryTree) return null;
  const runes = [...main, ...sub].map((rune) => rune!);
  const shards = [r.shards[0] === "攻速" ? 5005 : r.shards[0] === "技能急速" ? 5007 : 5008,
    r.shards[1] === "适应之力" ? 5008 : 5001, r.shards[2] === "固定生命" ? 5011 : 5001];
  return { primary: runes[0].treeId, secondary: runes[4].treeId,
    runes, perks: [...runes.map((a) => a.id), ...shards],
    shardText: [r.shards[0], shards[1] === 5008 ? "适应之力" : "成长生命", r.shards[2]].join(" · ") };
}

export function spellPair(hero: ChampionMeta, role?: string, sea = false) {
  if (sea) return [4, ["tank","fighter","assassin"].includes(hero.archetype) ? 32 : 21];
  const lane = !role || role === "FLEX" ? hero.roles[0] : role;
  const other = lane === "JUNGLE" ? 11 : lane === "ADC" ? 21 : lane === "SUPPORT" ?
    (hero.archetype === "support" ? 3 : 14) : lane === "TOP" ? 12 : hero.archetype === "assassin" ? 14 : 12;
  return [4, other];
}
