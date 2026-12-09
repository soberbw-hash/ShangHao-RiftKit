import { describe, expect, it } from "vitest";
import { aggregatePlayerScore, normalizeLaneRole, scoreSingleMatch } from "@/features/scoring/engine";
import type { MatchParticipantStats } from "@/types/domain";

const baseMatch: MatchParticipantStats = {
  puuid: "u1",
  summonerName: "Test",
  tag: "1001",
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
  gold: 13800,
  damageDealt: 28000,
  damageTaken: 15000,
  healingDone: 2500,
  shieldDone: 0,
  ccScore: 22,
  visionScore: 28,
  teamKills: 28,
  teamDamage: 98000,
  items: [],
  summonerSpells: [4, 14],
  keystoneRune: 8112,
  playedAt: "2026-12-07",
};

describe("评分引擎确定性与边界处理", () => {
  it("同输入同版本输出完全确定", () => {
    const r1 = scoreSingleMatch(baseMatch);
    const r2 = scoreSingleMatch(baseMatch);
    expect(r1).toEqual(r2);
    expect(r1.score).toBeGreaterThan(60);
    expect(r1.score).toBeLessThanOrEqual(99.5);
  });

  it("0 死亡不产生除零或 NaN，且辅助高助攻高视野获得合理高分", () => {
    const supportZeroDeath: MatchParticipantStats = {
      ...baseMatch,
      championId: 412,
      championName: "锤石",
      role: "SUPPORT",
      archetype: "support",
      kills: 1,
      deaths: 0,
      assists: 22,
      cs: 35,
      gold: 9200,
      damageDealt: 7800,
      damageTaken: 21000,
      shieldDone: 9200,
      ccScore: 46,
      visionScore: 72,
    };
    const res = scoreSingleMatch(supportZeroDeath);
    expect(Number.isFinite(res.score)).toBe(true);
    expect(res.score).toBeGreaterThan(75);
  });

  it("短局与重开保护不给出极端低分", () => {
    const remake: MatchParticipantStats = {
      ...baseMatch,
      durationSec: 180,
      kills: 0,
      deaths: 2,
      assists: 0,
      win: false,
    };
    const res = scoreSingleMatch(remake);
    expect(res.isShortGame).toBe(true);
    expect(res.score).toBe(60);
  });

  it("缺团队字段时重归一并降低可信度，空数组不评级", () => {
    const missingTeam = scoreSingleMatch({ ...baseMatch, teamKills: 0, teamDamage: 0 });
    expect(Number.isFinite(missingTeam.score)).toBe(true);
    expect(missingTeam.confidence).toBeLessThan(0.7);

    const emptyAgg = aggregatePlayerScore([]);
    expect(emptyAgg.sampleCount).toBe(0);
    expect(emptyAgg.tier.id).toBe("nodata");
  });

  it("LCU 原始位置字符串归一后不再退化成最低分", () => {
    // 回归：LCU 返回 middle/bottom/utility，直接大写会查不到权重表，
    // composite 变 NaN 并被 clamp 成 15 分（表现为「数据再好也判最低档」）
    expect(normalizeLaneRole("middle")).toBe("MID");
    expect(normalizeLaneRole("BOTTOM")).toBe("ADC");
    expect(normalizeLaneRole("utility")).toBe("SUPPORT");
    expect(normalizeLaneRole("top")).toBe("TOP");
    expect(normalizeLaneRole("jungle")).toBe("JUNGLE");
    expect(normalizeLaneRole("")).toBe("FLEX");
    expect(normalizeLaneRole(undefined)).toBe("FLEX");

    for (const raw of ["middle", "bottom", "utility", "garbage"]) {
      const res = scoreSingleMatch({
        ...baseMatch,
        role: raw as MatchParticipantStats["role"],
      });
      expect(Number.isFinite(res.score)).toBe(true);
      expect(res.score).toBeGreaterThan(15);
    }
  });
});
