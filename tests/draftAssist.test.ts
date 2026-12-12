import { describe, expect, it } from "vitest";
import { getHaidouHeroRank } from "@/data/haidouData";
import {
  formatBalanceAdjustment,
  recentFormForDraftCard,
  recentFormFromMatches,
  recommendDraftPick,
  sortDraftCandidates,
} from "@/features/prophet/draftAssist";
import type { DraftChampionCard } from "@/services/bridge";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats } from "@/types/domain";

function card(championId: number, overrides: Partial<DraftChampionCard> = {}): DraftChampionCard {
  return {
    championId,
    displayName: null,
    puuid: null,
    isSelf: false,
    locked: false,
    onBench: true,
    cellId: championId,
    ...overrides,
  };
}

function match(puuid: string, championId: number, win: boolean, playedAt: string): MatchParticipantStats {
  return {
    puuid,
    championId,
    win,
    playedAt,
    summonerName: "测试玩家",
    tag: "CN",
    teamId: 100,
    championName: "测试英雄",
    role: "FLEX",
    archetype: "mage",
    mode: "aram_hex",
    durationSec: 600,
    kills: 1,
    deaths: 1,
    assists: 1,
    cs: 0,
    gold: 0,
    damageDealt: 0,
    damageTaken: 0,
    visionScore: 0,
    teamKills: 0,
    teamDamage: 0,
    items: [],
    summonerSpells: [4, 7],
    keystoneRune: 0,
  };
}

describe("海斗选人助手", () => {
  it("候选卡按海斗胜率排序，并给出推荐首选", () => {
    const cards = [card(1), card(10), card(14)];
    const sorted = sortDraftCandidates(cards);
    expect(sorted.map((c) => c.championId)).toEqual([14, 10, 1]);
    expect(recommendDraftPick(cards)).toBe(14);
  });

  it("没有公开数据时推荐为空，不伪造首选", () => {
    expect(recommendDraftPick([card(0)])).toBeNull();
    expect(recommendDraftPick([])).toBeNull();
  });

  it("英雄排名来自全量胜率排序，不编造总数", () => {
    const rank = getHaidouHeroRank(14);
    expect(rank).not.toBeNull();
    expect(rank?.winRate).toBe(57.85);
    expect(rank?.rank).toBeGreaterThan(0);
    expect(rank?.total).toBe(173);
  });

  it("近期战绩按胜负统计，空数据明确标为暂无", () => {
    const rows = [
      match("p", 14, true, "2026-12-11T10:00:00Z"),
      match("p", 14, false, "2026-12-11T09:00:00Z"),
      match("p", 14, true, "2026-12-11T08:00:00Z"),
    ];
    expect(recentFormFromMatches(rows)).toMatchObject({ wins: 2, losses: 1, winRate: 67 });
    expect(recentFormFromMatches([]).text).toContain("暂无记录");
  });

  it("队友优先使用自己的近期对局，备战席用本人缓存里同英雄的对局", () => {
    const ally = card(1, { puuid: "ally-puuid", displayName: "队友甲" });
    const slot = {
      puuid: "ally-puuid",
      displayName: "队友甲",
      championId: 1,
      matches: [
        match("ally-puuid", 1, false, "2026-12-11T10:00:00Z"),
        match("ally-puuid", 1, true, "2026-12-11T09:00:00Z"),
      ],
    } as LobbySlotAnalysis;
    const selfRows = [match("self-puuid", 10, true, "2026-12-11T10:00:00Z")];

    expect(recentFormForDraftCard(ally, [slot], selfRows)).toMatchObject({ wins: 1, losses: 1 });
    expect(recentFormForDraftCard(card(10), [], selfRows)).toMatchObject({ wins: 1, losses: 0 });
    expect(recentFormForDraftCard(card(999999), [], selfRows).text).toContain("暂无记录");
  });

  it("未知英雄不输出虚构的平衡调整", () => {
    expect(formatBalanceAdjustment(999999)).toBe("");
  });
});
