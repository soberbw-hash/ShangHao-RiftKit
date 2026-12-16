import { describe, expect, it } from "vitest";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import type { MatchParticipantStats } from "@/types/domain";

/**
 * 时间衰减：参考对局先知「最近 5 小时占 80% 权重」的思路，但做成平滑衰减。
 * 这几条守的是「别把一周前的表现当成今天的水平」。
 */
const NOW = Date.parse("2026-12-11T12:00:00.000Z");

const match = (hoursAgo: number, win = true): MatchParticipantStats => ({
  puuid: "p",
  summonerName: "s",
  tag: "CN",
  teamId: 100,
  championId: 1,
  championName: "A",
  role: "MID",
  archetype: "mage",
  mode: "ranked_solo",
  win,
  durationSec: 1800,
  kills: 10,
  deaths: 2,
  assists: 8,
  cs: 210,
  gold: 14000,
  damageDealt: 28000,
  damageTaken: 15000,
  healingDone: 0,
  shieldDone: 0,
  ccScore: 20,
  visionScore: 30,
  teamKills: 30,
  teamDamage: 90000,
  items: [],
  summonerSpells: [4, 14],
  keystoneRune: 8112,
  playedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
});

describe("时间衰减加权", () => {
  it("同样的战绩，越新分越高（旧局向基线收缩）", () => {
    const fresh = aggregatePlayerScore([0, 1, 2, 3, 4].map((h) => match(h)), undefined, NOW);
    const old = aggregatePlayerScore([120, 121, 122, 123, 124].map((h) => match(h)), undefined, NOW);
    expect(fresh.adjustedScore).toBeGreaterThan(old.adjustedScore);
    // 两者都不该跌破基线太多，也不该被撑到满分
    expect(old.adjustedScore).toBeGreaterThan(500);
    expect(fresh.adjustedScore).toBeLessThanOrEqual(999);
  });

  it("新旧混排时，结果落在两端之间", () => {
    const fresh = aggregatePlayerScore([0, 1, 2, 3, 4].map((h) => match(h)), undefined, NOW);
    const mixed = aggregatePlayerScore([0, 1, 100, 120, 140].map((h) => match(h)), undefined, NOW);
    const old = aggregatePlayerScore([100, 110, 120, 130, 140].map((h) => match(h)), undefined, NOW);
    expect(mixed.adjustedScore).toBeLessThan(fresh.adjustedScore);
    expect(mixed.adjustedScore).toBeGreaterThan(old.adjustedScore);
  });

  it("全是当天对局时，与不加权结果一致（不回退既有口径）", () => {
    const matches = [1, 2, 3, 4, 5].map((h) => match(h));
    const weighted = aggregatePlayerScore(matches, undefined, NOW);
    const near = aggregatePlayerScore(
      matches.map((m) => ({ ...m, playedAt: new Date(NOW - 60_000).toISOString() })),
      undefined,
      NOW,
    );
    // 同一天内几小时差别不大，且档位一致
    expect(Math.abs(weighted.adjustedScore - near.adjustedScore)).toBeLessThanOrEqual(30);
    expect(weighted.tier.id).toBe(near.tier.id);
  });

  it("胜率也按权重算：旧败局不该压过新胜局太多", () => {
    const heavyNew = aggregatePlayerScore(
      [match(1, true), match(2, true), match(100, false), match(110, false), match(120, false)],
      undefined,
      NOW,
    );
    // 新局占多数权重，胜率应高于一半
    expect(heavyNew.winRate).toBeGreaterThan(50);
  });

  it("单场隔天对局的均值与胜率不被权重分母误拉低", () => {
    const oldWin = aggregatePlayerScore([match(30, true)], undefined, NOW);
    expect(oldWin.winRate).toBe(100);
    const freshWin = aggregatePlayerScore([match(0, true)], undefined, NOW);
    expect(oldWin.avgScore).toBe(freshWin.avgScore);
  });
});
