import { expect, it } from "vitest";
import { CHAMPION_BRIEF } from "@/data/championNames";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";

it("轻量英雄名索引覆盖全部内置英雄（供右下角提醒浮窗使用）", () => {
  for (const hero of CHAMPIONS_DB) {
    expect(CHAMPION_BRIEF[hero.id]?.name, `${hero.id}/${hero.name}`).toBe(hero.name);
    expect(CHAMPION_BRIEF[hero.id]?.key, `${hero.id}/${hero.key}`).toBe(hero.key);
  }
  expect(Object.keys(CHAMPION_BRIEF).length).toBeGreaterThanOrEqual(CHAMPIONS_DB.length);
});
