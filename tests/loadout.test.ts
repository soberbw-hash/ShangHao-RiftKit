import { expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { buildRunes, spellPair } from "@/features/augments/loadout";
import { existsSync } from "node:fs";

it("全部英雄可组装两个不同符文系、九个槽位和有效技能图标", () => {
  for (const hero of CHAMPIONS_DB) {
    const plan = buildRunes(hero);
    expect(plan, hero.name).toBeTruthy();
    expect(plan?.perks).toHaveLength(9);
    expect(plan?.primary).not.toBe(plan?.secondary);
    for (const perk of plan!.runes) expect(existsSync("public/lol-assets/runes/" + perk.id + ".png"), perk.name).toBe(true);
    for (const id of [...spellPair(hero), ...spellPair(hero, "", true)]) expect(existsSync("public/lol-assets/spells/" + id + ".png")).toBe(true);
    expect(spellPair(hero, "JUNGLE")).toEqual([4, 11]);
  }
});
