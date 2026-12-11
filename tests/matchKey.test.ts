import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { matchKey } from "@/pages/MatchHistoryPage";
import type { MatchParticipantStats } from "@/types/domain";

/**
 * 回归：真实缓存里没有 matchId（早于该字段的对局），
 * 之前选中态只认 matchId，导致「点左边的战绩没反应、切不了」。
 */
const base = (over: Partial<MatchParticipantStats> = {}): MatchParticipantStats => ({
  puuid: "p",
  summonerName: "s",
  tag: "CN",
  teamId: 100,
  championId: 805,
  championName: "洛克",
  role: "MID",
  archetype: "mage",
  mode: "aram_hex",
  win: true,
  durationSec: 1080,
  kills: 12,
  deaths: 10,
  assists: 11,
  cs: 25,
  gold: 23000,
  damageDealt: 26000,
  damageTaken: 18000,
  visionScore: 0,
  teamKills: 40,
  teamDamage: 90000,
  items: [1, 2, 3],
  summonerSpells: [4, 14],
  keystoneRune: 8112,
  playedAt: "2026-12-10T17:25:00.000Z",
  ...over,
});

describe("对局选中键", () => {
  it("没有 matchId 也能给出稳定且唯一的键", () => {
    const a = base();
    expect(matchKey(a)).toBe(matchKey({ ...a }));
    // 三场真实缓存里最常见的差异：时间 / 英雄 / 战绩
    const b = base({ playedAt: "2026-12-09T22:35:00.000Z" });
    const c = base({ championId: 105, championName: "菲兹" });
    const d = base({ kills: 13 });
    expect(new Set([matchKey(a), matchKey(b), matchKey(c), matchKey(d)]).size).toBe(4);
  });

  it("有 matchId 时优先用它，不受其它字段变化影响", () => {
    const a = base({ matchId: "12345" });
    expect(matchKey(a)).toBe("12345");
    expect(matchKey({ ...a, kills: 99 })).toBe("12345");
  });

  it("任意对局：键非空且同内容同键（属性）", () => {
    fc.assert(
      fc.property(
        fc.record({
          matchId: fc.option(fc.string({ minLength: 1, maxLength: 12 }), { nil: undefined }),
          championId: fc.integer({ min: 1, max: 999 }),
          kills: fc.integer({ min: 0, max: 40 }),
          deaths: fc.integer({ min: 0, max: 20 }),
          assists: fc.integer({ min: 0, max: 60 }),
          playedAt: fc.constantFrom("2026-12-10T00:00:00.000Z", "2026-12-09T12:00:00.000Z"),
        }),
        (r) => {
          const m = base(r as Partial<MatchParticipantStats>);
          const key = matchKey(m);
          expect(key.length).toBeGreaterThan(0);
          expect(matchKey({ ...m })).toBe(key);
        },
      ),
      { numRuns: 200 },
    );
  });
});
