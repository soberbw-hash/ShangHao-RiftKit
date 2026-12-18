import { describe, expect, it } from "vitest";
import { kdaTone, kdaToneClass, kdaToneHint, matchTags } from "@/features/prophet/matchDisplay";
import type { MatchParticipantStats } from "@/types/domain";

const base = (patch: Partial<MatchParticipantStats> = {}): MatchParticipantStats => ({
  puuid: "p",
  summonerName: "A",
  tag: "CN",
  teamId: 100,
  championId: 103,
  championName: "阿狸",
  role: "MID",
  archetype: "mage",
  mode: "ranked_solo",
  win: true,
  durationSec: 1800,
  kills: 3,
  deaths: 4,
  assists: 5,
  cs: 150,
  gold: 9000,
  damageDealt: 15000,
  damageTaken: 15000,
  visionScore: 15,
  teamKills: 20,
  teamDamage: 40000,
  items: [],
  summonerSpells: [4, 14],
  keystoneRune: 8112,
  playedAt: "2026-12-18T00:00:00Z",
  ...patch,
});

describe("单局战绩标注与 KDA 高亮", () => {
  it("按最高连杀标注双杀/三杀/四杀/五杀，没连杀不标", () => {
    expect(matchTags(base({ multiKillMax: 1 })).map((t) => t.label)).toEqual([]);
    expect(matchTags(base({ multiKillMax: 2 })).map((t) => t.label)).toEqual(["双杀"]);
    expect(matchTags(base({ multiKillMax: 3 })).map((t) => t.label)).toEqual(["三杀"]);
    expect(matchTags(base({ multiKillMax: 4 })).map((t) => t.label)).toEqual(["四杀"]);
    expect(matchTags(base({ multiKillMax: 5 })).map((t) => t.label)).toEqual(["五杀"]);
  });

  it("MVP / SVP / 一血按字段标注，MVP 与 SVP 不同时出现", () => {
    expect(matchTags(base({ mvp: true, svp: true, firstBlood: true })).map((t) => t.label)).toEqual([
      "MVP",
      "一血",
    ]);
    expect(matchTags(base({ svp: true, multiKillMax: 3 })).map((t) => t.label)).toEqual(["SVP", "三杀"]);
  });

  it("KDA 字色：杀得多=红、只死 1 次/零阵亡=金、高 KDA=蓝、普通不变色", () => {
    expect(kdaTone(base({ kills: 12, deaths: 1, assists: 5 }))).toBe("hot");
    expect(kdaTone(base({ kills: 10, deaths: 3, assists: 2 }))).toBe("hot");
    expect(kdaTone(base({ kills: 3, deaths: 1, assists: 6 }))).toBe("clean");
    expect(kdaTone(base({ kills: 4, deaths: 0, assists: 8 }))).toBe("clean");
    expect(kdaToneHint(base({ kills: 4, deaths: 0, assists: 8 }))).toContain("零阵亡");
    expect(kdaToneHint(base({ kills: 3, deaths: 1, assists: 6 }))).toContain("1 次");
    // 数据太少时不给颜色（0 杀 0 死 2 助不算「只死一次」的高光）
    expect(kdaTone(base({ kills: 0, deaths: 0, assists: 2 }))).toBe("normal");
    expect(kdaTone(base({ kills: 5, deaths: 2, assists: 7 }))).toBe("good");
    expect(kdaToneClass(base({ kills: 12, deaths: 1, assists: 5 }))).toBe("rk-kda-hot");
    expect(kdaToneClass(base({ kills: 1, deaths: 0, assists: 2 }))).toBe("");
  });
});
