import { bench, describe } from "vitest";
import { aggregatePlayerScore, scoreSingleMatch, resolveHorseTier } from "@/features/scoring/engine";
import { buildGrowthProfile } from "@/features/growth/profile";
import { buildLocalChampionStats, buildRecentChampionGames } from "@/features/tiering/localTiering";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import type { MatchParticipantStats } from "@/types/domain";

/** 构造一份真实规模的样本：30 场对局，覆盖多种模式与位置 */
function makeMatches(count: number): MatchParticipantStats[] {
  const modes: MatchParticipantStats["mode"][] = ["ranked_solo", "aram", "ranked_flex", "arena"];
  const roles: MatchParticipantStats["role"][] = ["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"];
  return Array.from({ length: count }, (_, i) => ({
    matchId: `B${i}`,
    puuid: "bench",
    summonerName: "bench",
    tag: "CN",
    teamId: 100,
    championId: CHAMPIONS_DB[i % CHAMPIONS_DB.length].id,
    championName: CHAMPIONS_DB[i % CHAMPIONS_DB.length].name,
    role: roles[i % roles.length],
    archetype: "mage",
    mode: modes[i % modes.length],
    win: i % 3 !== 0,
    durationSec: 1500 + (i % 7) * 60,
    kills: 3 + (i % 11),
    deaths: 1 + (i % 6),
    assists: 4 + (i % 13),
    cs: 120 + ((i * 7) % 180),
    gold: 9000 + ((i * 311) % 6000),
    damageDealt: 15000 + ((i * 977) % 20000),
    damageTaken: 12000 + ((i * 733) % 18000),
    healingDone: i % 4 === 0 ? 3000 : null,
    shieldDone: i % 5 === 0 ? 4000 : null,
    ccScore: i % 3 === 0 ? 30 : null,
    visionScore: 10 + (i % 40),
    teamKills: 30 + (i % 20),
    teamDamage: 90000 + ((i * 1301) % 60000),
    items: [6655, 4645, 3089],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt: new Date(Date.UTC(2026, 11, 10, 12, 0, i)).toISOString(),
  }));
}

const matches = makeMatches(30);
const one = matches[0];

describe("计分热路径", () => {
  bench("scoreSingleMatch ×1", () => {
    scoreSingleMatch(one);
  });
  bench("scoreSingleMatch ×30（列表每行一次）", () => {
    for (const m of matches) scoreSingleMatch(m);
  });
  bench("aggregatePlayerScore(30)", () => {
    aggregatePlayerScore(matches);
  });
  bench("列表 + 聚合（战绩页一次渲染）", () => {
    aggregatePlayerScore(matches);
    for (const m of matches) scoreSingleMatch(m);
  });
});

describe("画像与英雄列表", () => {
  bench("buildGrowthProfile(30)", () => {
    buildGrowthProfile(matches, matches[0].championId);
  });
  bench("buildLocalChampionStats(30)", () => {
    buildLocalChampionStats(matches);
  });
  bench("buildRecentChampionGames(30)", () => {
    buildRecentChampionGames(matches);
  });
  bench("全英雄档位解析（列表排序）", () => {
    for (const c of CHAMPIONS_DB) resolveHorseTier(c.tier === "T1" ? 85 : c.tier === "T2" ? 70 : 55);
  });
});
