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
    floorIndex: index,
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
  it("每行包含楼层、位置、档位、胜率与评分", () => {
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

    expect(lines[0]).toContain("战力速览");
    expect(lines).toHaveLength(6);
    expect(lines[0 + 1]).toContain("上单");
    expect(lines[1 + 1]).toContain("打野");
    for (const line of lines.slice(1)) {
      expect(line).toContain("楼｜");
      expect(line).toContain("胜率");
      expect(line).toContain("评分");
    }
  });

  it("没有对局数据时不生成任何行（不会发空消息）", () => {
    expect(buildAutoBroadcastLines([], { horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true })).toEqual(
      [],
    );
  });
});
