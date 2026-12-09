import { describe, expect, it } from "vitest";
import {
  buildLocalChampionStats,
  hasEnoughSamples,
  sortChampions,
} from "@/features/tiering/localTiering";
import type { ChampionMeta, MatchParticipantStats } from "@/types/domain";

function champ(id: number, name: string, tier: "T1" | "T2" | "T3"): ChampionMeta {
  return {
    id,
    key: name,
    name,
    title: "称号",
    tier,
    roles: ["MID"],
    archetype: "mage",
    damageType: "AP",
    aramModifier: { damageDealtPct: 100, damageTakenPct: 100 },
    spells: [],
    recommendedRunes: {
      primaryTree: "主宰",
      keystone: "电刑",
      subRunes: [],
      secondaryTree: "巫术",
      shards: [],
    },
    recommendedBuilds: { starter: [], core: [], situational: [], skillOrder: "" },
    counters: [],
    synergies: [],
    patchNotes: "",
    skins: [],
  };
}

function match(championId: number, win: boolean, index: number): MatchParticipantStats {
  return {
    puuid: `p-${championId}-${index}`,
    summonerName: "T",
    tag: "CN",
    teamId: 100,
    championId,
    championName: `英雄${championId}`,
    role: "MID",
    archetype: "mage",
    mode: "ranked_solo",
    win,
    durationSec: 1800,
    kills: win ? 10 : 3,
    deaths: win ? 2 : 7,
    assists: win ? 12 : 4,
    cs: 210,
    gold: 14000,
    damageDealt: 30000,
    damageTaken: 15000,
    healingDone: 2000,
    shieldDone: 0,
    ccScore: 20,
    visionScore: 26,
    teamKills: 30,
    teamDamage: 100000,
    items: [],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt: "2026-12-08",
  };
}

describe("英雄档位排序与本地表现统计", () => {
  it("收藏永远置顶，其余按参考档位 T1→T2→T3", () => {
    const list = [champ(1, "A", "T3"), champ(2, "B", "T1"), champ(3, "C", "T2"), champ(4, "D", "T3")];
    const sorted = sortChampions(list, {
      favoriteIds: [4],
      localStats: new Map(),
      useLocal: false,
    });
    expect(sorted.map((c) => c.id)).toEqual([4, 2, 3, 1]);
  });

  it("本地模式下有样本的英雄整体排在无样本英雄之前", () => {
    const list = [champ(1, "A", "T1"), champ(2, "B", "T3"), champ(3, "C", "T1")];
    // 给 2 号英雄 5 场全胜，1/3 号没有样本
    const matches = Array.from({ length: 5 }, (_, i) => match(2, true, i));
    const stats = buildLocalChampionStats(matches);
    const sorted = sortChampions(list, { favoriteIds: [], localStats: stats, useLocal: true });
    expect(sorted[0].id).toBe(2);
  });

  it("样本不足 3 场不给个人档位", () => {
    const stats = buildLocalChampionStats([match(9, true, 0), match(9, true, 1)]);
    const stat = stats.get(9);
    expect(stat?.games).toBe(2);
    expect(hasEnoughSamples(stat)).toBe(false);

    const full = buildLocalChampionStats([0, 1, 2].map((i) => match(9, true, i)));
    expect(hasEnoughSamples(full.get(9))).toBe(true);
  });

  it("同档位内场次多的排在前面", () => {
    const list = [champ(1, "A", "T1"), champ(2, "B", "T1")];
    const matches = [
      ...Array.from({ length: 6 }, (_, i) => match(1, true, i)),
      ...Array.from({ length: 3 }, (_, i) => match(2, true, i)),
    ];
    const stats = buildLocalChampionStats(matches);
    const sorted = sortChampions(list, { favoriteIds: [], localStats: stats, useLocal: true });
    expect(sorted.map((c) => c.id)).toEqual([1, 2]);
  });

  it("全胜英雄被判为 T1，全败被判为 T3", () => {
    const wins = buildLocalChampionStats([0, 1, 2, 3].map((i) => match(1, true, i)));
    const losses = buildLocalChampionStats([0, 1, 2, 3].map((i) => match(2, false, i)));
    expect(wins.get(1)?.tier).toBe("T1");
    expect(losses.get(2)?.tier).toBe("T3");
  });
});
