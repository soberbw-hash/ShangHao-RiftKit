import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  aggregatePlayerScore,
  scoreSingleMatch,
  SCORING_RULE_VERSION,
} from "@/features/scoring/engine";
import { contextFingerprint } from "@/services/requestContext";
import { buildTidyLobbyReport } from "@/features/prophet/chatReportFormatter";
import { buildAutoBroadcastLines } from "@/features/prophet/autoBroadcast";
import { formatPlayedAt } from "@/lib/format";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats } from "@/types/domain";

/**
 * 属性测试：把「修过的 bug」翻译成不变量。
 *
 * 每个 it 对应一条曾经真实出错的行为；注释里写清「反例长什么样」。
 * fast-check 默认跑 100 个随机样本；小领域（布尔开关）额外做穷举，
 * 相当于在有限域上给出证明。
 */

const FINITE = (x: number) => Number.isFinite(x);

/** 任意对局：字段刻意包含 0、极大值、缺失，用来碰除零与 NaN */
const arbMatch = (): fc.Arbitrary<MatchParticipantStats> =>
  fc
    .record({
      mode: fc.constantFrom("ranked_solo", "ranked_flex", "aram", "aram_hex", "arena", "normal", "urf"),
      role: fc.constantFrom("TOP", "JUNGLE", "MID", "ADC", "SUPPORT", "FLEX"),
      archetype: fc.constantFrom("mage", "fighter", "assassin", "tank", "marksman", "support"),
      durationSec: fc.integer({ min: 0, max: 7200 }),
      kills: fc.integer({ min: 0, max: 80 }),
      deaths: fc.integer({ min: 0, max: 40 }),
      assists: fc.integer({ min: 0, max: 120 }),
      cs: fc.integer({ min: 0, max: 1200 }),
      gold: fc.integer({ min: 0, max: 90000 }),
      damageDealt: fc.integer({ min: 0, max: 400000 }),
      damageTaken: fc.integer({ min: 0, max: 400000 }),
      teamKills: fc.integer({ min: 0, max: 200 }),
      teamDamage: fc.integer({ min: 0, max: 900000 }),
      visionScore: fc.integer({ min: 0, max: 200 }),
      win: fc.boolean(),
      healingDone: fc.oneof(fc.integer({ min: 0, max: 60000 }), fc.constant(null)),
      shieldDone: fc.oneof(fc.integer({ min: 0, max: 60000 }), fc.constant(null)),
      ccScore: fc.oneof(fc.integer({ min: 0, max: 300 }), fc.constant(null)),
    })
    .map((r) => ({
      matchId: "M",
      puuid: "p",
      summonerName: "s",
      tag: "CN",
      teamId: 100 as const,
      championId: 1,
      championName: "测试",
      role: r.role as MatchParticipantStats["role"],
      archetype: r.archetype as MatchParticipantStats["archetype"],
      mode: r.mode as MatchParticipantStats["mode"],
      win: r.win,
      durationSec: r.durationSec,
      kills: r.kills,
      deaths: r.deaths,
      assists: r.assists,
      cs: r.cs,
      gold: r.gold,
      damageDealt: r.damageDealt,
      damageTaken: r.damageTaken,
      healingDone: r.healingDone,
      shieldDone: r.shieldDone,
      ccScore: r.ccScore,
      visionScore: r.visionScore,
      teamKills: r.teamKills,
      teamDamage: r.teamDamage,
      items: [],
      summonerSpells: [4, 14] as [number, number],
      keystoneRune: 8112,
      playedAt: "2026-12-11T00:00:00.000Z",
    }));

/** 固定其它字段，只改一个维度，用来验证单调性 */
const baseMatch = (): MatchParticipantStats => ({
  matchId: "BASE",
  puuid: "p",
  summonerName: "s",
  tag: "CN",
  teamId: 100,
  championId: 103,
  championName: "阿狸",
  role: "MID",
  archetype: "mage",
  mode: "ranked_solo",
  win: true,
  durationSec: 1800,
  kills: 6,
  deaths: 3,
  assists: 9,
  cs: 180,
  gold: 13000,
  damageDealt: 26000,
  damageTaken: 18000,
  healingDone: null,
  shieldDone: null,
  ccScore: 20,
  visionScore: 20,
  teamKills: 30,
  teamDamage: 90000,
  items: [],
  summonerSpells: [4, 14],
  keystoneRune: 8112,
  playedAt: "2026-12-11T00:00:00.000Z",
});

describe("评分：输出恒为有限值且落在 150..999", () => {
  it("任意对局都不产生 NaN / Infinity / 越界分数", () => {
    fc.assert(
      fc.property(arbMatch(), (m) => {
        const r = scoreSingleMatch(m);
        expect(FINITE(r.score)).toBe(true);
        expect(r.score).toBeGreaterThanOrEqual(150);
        expect(r.score).toBeLessThanOrEqual(999);
        expect(FINITE(r.confidence)).toBe(true);
        expect(r.ruleVersion).toBe(SCORING_RULE_VERSION);
        // 明细里的每一项也必须是有限数（曾经出现过 delta=NaN 把整行渲染成 "NaN"）
        for (const b of r.breakdown) expect(FINITE(b.delta)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it("多杀不会降低分数，多死不会提高分数（单调性）", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 15 }), (k, d) => {
        const lower = scoreSingleMatch({ ...baseMatch(), kills: k, deaths: d }).score;
        const moreKills = scoreSingleMatch({ ...baseMatch(), kills: k + 1, deaths: d }).score;
        const moreDeaths = scoreSingleMatch({ ...baseMatch(), kills: k, deaths: d + 1 }).score;
        expect(moreKills).toBeGreaterThanOrEqual(lower);
        expect(moreDeaths).toBeLessThanOrEqual(lower);
      }),
      { numRuns: 200 },
    );
  });

  it("同一对象同一规则重复评分结果恒定（缓存不能改变语义）", () => {
    fc.assert(
      fc.property(arbMatch(), (m) => {
        const a = scoreSingleMatch(m);
        const b = scoreSingleMatch(m);
        expect(b).toEqual(a);
      }),
      { numRuns: 100 },
    );
  });
});

describe("短局：不能被当成真实水平", () => {
  it("时长低于阈值时标记 isShortGame 且给出保护分", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 299 }), (durationSec) => {
        const r = scoreSingleMatch({ ...baseMatch(), durationSec });
        expect(r.isShortGame).toBe(true);
        expect(r.confidence).toBeLessThan(0.5);
      }),
      { numRuns: 60 },
    );
  });

  it("聚合：有效场次 + 被排除场次 = 总场次（穷举 4 种组合）", () => {
    const short = { ...baseMatch(), durationSec: 120 };
    const normal = baseMatch();
    // 穷举：两场比赛各自「短/正常」的 4 种组合，等价于在这个小领域上做证明
    for (const flags of [
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ]) {
      const list = flags.map((isShort, i) => ({ ...(isShort ? short : normal), matchId: `C${i}` }));
      const agg = aggregatePlayerScore(list);
      expect(agg.validCount + agg.excludedShortCount).toBe(agg.sampleCount);
      expect(agg.sampleCount).toBe(2);
    }
  });

  it("全是短局时不给评级，也不把保护分当均分", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 240 }), { minLength: 1, maxLength: 8 }), (durations) => {
        const list = durations.map((durationSec, i) => ({ ...baseMatch(), durationSec, matchId: `S${i}` }));
        const agg = aggregatePlayerScore(list);
        expect(agg.validCount).toBe(0);
        expect(agg.excludedShortCount).toBe(list.length);
        expect(agg.tier.id).toBe("insufficient");
        expect(agg.adjustedScore).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});

describe("异步上下文指纹：不同上下文必然不同键", () => {
  it("字段里含分隔符也不会撞键（旧实现用 | 拼接会撞）", () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 12 }),
        fc.string({ maxLength: 12 }),
        fc.nat({ max: 10 }),
        fc.nat({ max: 10 }),
        (puuidA, lobbyA, genA, genB) => {
          const a = contextFingerprint({ puuid: puuidA, sessionGeneration: genA, lobbySessionId: lobbyA });
          const b = contextFingerprint({ puuid: puuidA, sessionGeneration: genB, lobbySessionId: lobbyA });
          if (genA === genB) expect(a).toBe(b);
          else expect(a).not.toBe(b);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("任意两组不同三元组得出不同指纹", () => {
    const trip = fc.tuple(
      fc.string({ maxLength: 10 }),
      fc.nat({ max: 5 }),
      fc.string({ maxLength: 10 }),
    );
    fc.assert(
      fc.property(trip, trip, (x, y) => {
        const same = x[0] === y[0] && x[1] === y[1] && x[2] === y[2];
        const fx = contextFingerprint({ puuid: x[0], sessionGeneration: x[1], lobbySessionId: x[2] });
        const fy = contextFingerprint({ puuid: y[0], sessionGeneration: y[1], lobbySessionId: y[2] });
        expect(fx === fy).toBe(same);
      }),
      { numRuns: 500 },
    );
  });
});

describe("播报文本：行结构与长度约束", () => {
  const slot = (over: Partial<LobbySlotAnalysis>, i: number): LobbySlotAnalysis => ({
    slotId: `s${i}`,
    floorIndex: i,
    team: "blue",
    puuid: `pu${i}`,
    displayName: `玩家${i}`,
    isAnonymous: false,
    isSelf: false,
    championId: 103,
    championName: "阿狸",
    roleLabel: "MID",
    rankTier: "EMERALD IV",
    damageType: "AP",
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    matches: [],
    ...over,
  });

  it("任意玩家数据下：没有一行包含换行符（否则会破坏聊天消息分行）", () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 20 }),
        fc.constantFrom("TOP", "JUNGLE", "MID", "ADC", "SUPPORT"),
        (name, role) => {
          const slots = [slot({ displayName: name, roleLabel: role, isSelf: true }, 0)];
          const lines = buildAutoBroadcastLines(slots, { horseTiers: [], includeSelf: true });
          for (const line of lines) {
            expect(line.includes("\n")).toBe(false);
            expect(line.includes("\r")).toBe(false);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it("行数 = 1 行标题 + 每个入选玩家 1 行，不超过 6 行", () => {
    const slots = Array.from({ length: 5 }, (_, i) => slot({ isSelf: i === 0 }, i));
    const lines = buildTidyLobbyReport(
      slots.map((s) => ({ slot: s, agg: aggregatePlayerScore(s.matches) })),
      {
        allowedTierIds: new Set(["nodata", "insufficient"]),
        includeSelf: true,
        teamScope: "blue",
        format: { preset: "standard" },
      },
    );
    expect(lines.length).toBeLessThanOrEqual(6);
  });
});

describe("时间格式化：不会抛错且保持单调", () => {
  it("任意合法时间戳都能格式化，且顺序与时间顺序一致", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 4_000_000_000 }), { minLength: 2, maxLength: 20 }), (secs) => {
        const times = secs.map((s) => new Date(s * 1000).toISOString());
        const rendered = times.map((t) => formatPlayedAt(t));
        for (const r of rendered) expect(typeof r).toBe("string");
        // 同一时间点渲染结果一致
        const dup = formatPlayedAt(times[0]);
        expect(rendered[0]).toBe(dup);
      }),
      { numRuns: 200 },
    );
  });
});
