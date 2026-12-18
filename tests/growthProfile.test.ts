import { describe, expect, it } from "vitest";
import { buildGrowthProfile, listPlayedChampions } from "@/features/growth/profile";
import type { MatchParticipantStats } from "@/types/domain";

const base = (over: Partial<MatchParticipantStats> = {}): MatchParticipantStats => ({
  puuid: "me",
  summonerName: "我",
  tag: "CN",
  isSelf: true,
  teamId: 100,
  championId: 145,
  championName: "卡莎",
  role: "ADC",
  archetype: "marksman",
  mode: "ranked_solo",
  win: true,
  durationSec: 1800,
  kills: 8,
  deaths: 2,
  assists: 6,
  cs: 220,
  gold: 13000,
  damageDealt: 28000,
  damageTaken: 18000,
  visionScore: 20,
  teamKills: 30,
  teamDamage: 90000,
  items: [],
  summonerSpells: [4, 14],
  keystoneRune: 8005,
  playedAt: "2026-12-01T10:00:00Z",
  ...over,
});

describe("buildGrowthProfile", () => {
  it("没有对局时返回 null，不伪造数据", () => {
    expect(buildGrowthProfile([])).toBeNull();
  });

  it("按使用场次最多的英雄出画像", () => {
    const matches = [
      base({ championId: 145, championName: "卡莎" }),
      base({ championId: 145, championName: "卡莎" }),
      base({ championId: 103, championName: "阿狸" }),
    ];
    const profile = buildGrowthProfile(matches);
    expect(profile?.championId).toBe(145);
    expect(profile?.sample).toBe(2);
  });

  it("六维都在 0..1 之间，综合分与 150..999 评分引擎一致", () => {
    const profile = buildGrowthProfile([base(), base(), base(), base()])!;
    expect(profile.dims).toHaveLength(6);
    for (const dim of profile.dims) {
      expect(dim.ratio).toBeGreaterThanOrEqual(0);
      expect(dim.ratio).toBeLessThanOrEqual(1);
    }
    expect(profile.overall).toBeGreaterThanOrEqual(150);
    expect(profile.overall).toBeLessThanOrEqual(999);
  });

  it("缺少队内总击杀时按助攻与视野兜底团队贡献，不误判为 0 分", () => {
    const support = buildGrowthProfile([
      base({ role: "SUPPORT", kills: 2, deaths: 3, assists: 19, teamKills: 0, teamDamage: 0, visionScore: 50 }),
    ])!;
    const contrib = support.dims.find((d) => d.key === "teamfight")!;
    expect(contrib.ratio).toBeGreaterThan(0.5);
    expect(contrib.detail).toContain("助攻");
  });

  it("样本少于 4 场时标记为低可信度", () => {
    expect(buildGrowthProfile([base()])?.confidence).toBe("low");
    expect(buildGrowthProfile([base(), base(), base(), base()])?.confidence).toBe("medium");
  });

  it("大乱斗不按补刀评价发育，改看金币", () => {
    const aram = buildGrowthProfile([base({ mode: "aram", cs: 0, gold: 15000 })])!;
    const farming = aram.dims.find((d) => d.key === "farming")!;
    expect(farming.detail).toContain("金币");
    expect(farming.ratio).toBeGreaterThan(0);
  });

  it("表现波动大时稳定程度更低", () => {
    const steady = buildGrowthProfile([
      base({ kills: 8, deaths: 2 }),
      base({ kills: 8, deaths: 2 }),
      base({ kills: 8, deaths: 2 }),
    ])!;
    const swingy = buildGrowthProfile([
      base({ kills: 15, deaths: 0, damageDealt: 40000, teamDamage: 60000 }),
      base({ kills: 1, deaths: 9, damageDealt: 8000, teamDamage: 120000 }),
      base({ kills: 8, deaths: 2 }),
    ])!;
    const steadyScore = steady.dims.find((d) => d.key === "consistency")!.ratio;
    const swingyScore = swingy.dims.find((d) => d.key === "consistency")!.ratio;
    expect(swingyScore).toBeLessThan(steadyScore);
  });

  it("六维不再顶成满分：高光数据每条边都 ≤ 95 分", () => {
    const carry = base({
      kills: 20,
      deaths: 0,
      assists: 25,
      cs: 300,
      gold: 20000,
      damageDealt: 60000,
      damageTaken: 30000,
      visionScore: 60,
      teamKills: 30,
      teamDamage: 80000,
    });
    const beast = buildGrowthProfile([carry, carry, carry])!;
    for (const dim of beast.dims) {
      expect(dim.ratio).toBeLessThanOrEqual(0.95);
      expect(Math.round(dim.ratio * 100)).toBeLessThanOrEqual(95);
    }
  });

  it("普通表现与高光表现能拉开梯度", () => {
    const rough = base({
      kills: 1,
      deaths: 8,
      assists: 2,
      cs: 80,
      gold: 6000,
      damageDealt: 9000,
      teamKills: 30,
      teamDamage: 90000,
    });
    const great = base({
      kills: 12,
      deaths: 1,
      assists: 14,
      cs: 260,
      gold: 16000,
      damageDealt: 42000,
      teamKills: 30,
      teamDamage: 90000,
    });
    const avg = (profile: NonNullable<ReturnType<typeof buildGrowthProfile>>) =>
      profile.dims.reduce((s, d) => s + d.ratio, 0) / profile.dims.length;
    const low = buildGrowthProfile([rough, rough, rough])!;
    const high = buildGrowthProfile([great, great, great])!;
    expect(avg(high)).toBeGreaterThan(avg(low) + 0.15);
  });
});

describe("listPlayedChampions", () => {
  it("按场次排序并限制数量", () => {
    const list = listPlayedChampions(
      [
        base({ championId: 1, championName: "A" }),
        base({ championId: 2, championName: "B" }),
        base({ championId: 2, championName: "B" }),
      ],
      1,
    );
    expect(list).toHaveLength(1);
    expect(list[0].championId).toBe(2);
    expect(list[0].sample).toBe(2);
  });
});
