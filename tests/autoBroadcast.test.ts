import { describe, expect, it } from "vitest";
import { buildAutoBroadcastLines } from "@/features/prophet/autoBroadcast";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { DEFAULT_HORSE_TIERS } from "@/features/scoring/engine";
import type { MatchParticipantStats } from "@/types/domain";

function match(index: number): MatchParticipantStats {
  return {
    puuid: `p-${index}`,
    summonerName: `玩家${index}`,
    tag: "CN",
    teamId: 100,
    championId: 103,
    championName: "阿狸",
    role: "MID",
    archetype: "mage",
    mode: "ranked_solo",
    win: true,
    durationSec: 1800,
    kills: 8,
    deaths: 3,
    assists: 10,
    cs: 210,
    gold: 13000,
    damageDealt: 28000,
    damageTaken: 15000,
    healingDone: 0,
    shieldDone: 0,
    ccScore: 20,
    visionScore: 26,
    teamKills: 26,
    teamDamage: 95000,
    items: [],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt: "2026-12-10T10:00:00Z",
  };
}

function slot(index: number, role: string, isSelf = false): LobbySlotAnalysis {
  return {
    slotId: `b${index}`,
    floorIndex: index + 1,
    team: "blue",
    puuid: `p-${index}`,
    displayName: `玩家${index}#CN`,
    isAnonymous: false,
    isSelf,
    championId: 103,
    championName: "阿狸",
    roleLabel: role,
    rankTier: "EMERALD IV",
    damageType: "AP",
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    matches: Array.from({ length: 6 }, (_, k) => match(k)),
  };
}

describe("自动播报内容", () => {
  it("楼层与分路同时显示、战力、档位、胜率与单值 KDA", () => {
    const slots = [
      slot(0, "TOP", true),
      slot(1, "JUNGLE"),
      slot(2, "MID"),
      slot(3, "ADC"),
      slot(4, "SUPPORT"),
    ];
    const lines = buildAutoBroadcastLines(slots, {
      horseTiers: DEFAULT_HORSE_TIERS,
      includeSelf: true,
    });

    expect(lines[0].length).toBeLessThanOrEqual(15);
    // 表头必须说明口径：战绩是最近若干场的综合，不是这个英雄的专属数据
    expect(lines[0]).toMatch(/^RiftKit｜近\d+场综合$/);
    expect(lines).toHaveLength(6);
    expect(lines[1]).toContain("1楼 上单");
    expect(lines[2]).toContain("2楼 打野");
    for (const line of lines.slice(1)) {
      expect(line).toMatch(/^\d楼 /);
      expect(line).toContain("战力 ");
      expect(line).toContain("%");
      expect(line).not.toMatch(/[\r\n]/);
      // KDA 只展示一个比值，不再出现 "a/b/c"
      expect(line).toMatch(/KDA \d+\.\d/);
      expect(line).not.toMatch(/KDA \d+\/\d+/);
      expect(line).not.toContain("评分");
    }
  });

  it("没有对局数据时不生成任何行（不会发空消息）", () => {
    expect(buildAutoBroadcastLines([], { horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true })).toEqual(
      [],
    );
  });
});

it("按分路发战报时保留补位玩家的原楼层", () => {
  const lines = buildAutoBroadcastLines([slot(0, "TOP"), slot(2, "FLEX")], {
    horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true,
  });
  expect(lines[1]).toMatch(/^1楼 上单｜/);
  expect(lines[2]).toMatch(/^3楼｜/);
});

it("战报中时间只影响战力，普通胜率排除短局", () => {
  const player = slot(0, "TOP");
  player.matches = [
    { ...match(1), win:true, playedAt:new Date().toISOString() },
    { ...match(2), win:false, playedAt:"2020-01-01T00:00:00Z" },
    { ...match(3), win:true, durationSec:50 },
  ];
  const lines = buildAutoBroadcastLines([player], { horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true });
  expect(lines[0]).toContain("近2场");
  expect(lines[1]).toContain("50.0%");
});
