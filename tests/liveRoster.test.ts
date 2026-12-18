import { describe, expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { reconcileInGameSlots } from "@/features/prophet/liveRoster";
import type { LobbySlotAnalysis } from "@/features/prophet/types";

const idOf = (key: string) => CHAMPIONS_DB.find((c) => c.key === key)?.id ?? 0;

function slot(team: "blue" | "red", floor: number, key: string, name: string): LobbySlotAnalysis {
  return {
    slotId: `${team}-${floor}`,
    floorIndex: floor,
    team,
    puuid: `${team}-${floor}-puuid`,
    displayName: name,
    isAnonymous: false,
    isSelf: false,
    championId: idOf(key),
    championName: key,
    roleLabel: "FLEX",
    rankTier: "未查询",
    damageType: "MIXED",
    matches: [],
  };
}

describe("对局中实时阵容补全", () => {
  it("敌方只有 4 人时从 live allPlayers 补到 5v5，并保留原槽位数据", () => {
    const slots = [
      slot("blue", 1, "Ahri", "我#00001"),
      slot("blue", 2, "Garen", "队友二#00002"),
      slot("blue", 3, "LeeSin", "队友三#00003"),
      slot("blue", 4, "Jinx", "队友四#00004"),
      slot("blue", 5, "Thresh", "队友五#00005"),
      slot("red", 1, "Darius", "对手一#10001"),
      slot("red", 2, "Syndra", "对手二#10002"),
      slot("red", 3, "Caitlyn", "对手三#10003"),
      slot("red", 4, "Leona", "对手四#10004"),
    ];
    const live = {
      activePlayer: { riotIdGameName: "我" },
      allPlayers: [
        { championName: "Ahri", team: "ORDER", level: 13, riotId: "我#00001", scores: { kills: 6, deaths: 2, assists: 7 } },
        { championName: "Garen", team: "ORDER", level: 12, riotId: "队友二#00002", scores: { kills: 3, deaths: 3, assists: 4 } },
        { championName: "LeeSin", team: "ORDER", level: 11, riotId: "队友三#00003", scores: { kills: 2, deaths: 4, assists: 9 } },
        { championName: "Jinx", team: "ORDER", level: 12, riotId: "队友四#00004", scores: { kills: 7, deaths: 3, assists: 5 } },
        { championName: "Thresh", team: "ORDER", level: 10, riotId: "队友五#00005", scores: { kills: 1, deaths: 4, assists: 11 } },
        { championName: "Darius", team: "CHAOS", level: 13, riotId: "对手一#10001", scores: { kills: 8, deaths: 2, assists: 3 } },
        { championName: "Syndra", team: "CHAOS", level: 12, riotId: "对手二#10002", scores: { kills: 4, deaths: 3, assists: 6 } },
        { championName: "Caitlyn", team: "CHAOS", level: 12, riotId: "对手三#10003", scores: { kills: 5, deaths: 2, assists: 4 } },
        { championName: "Leona", team: "CHAOS", level: 10, riotId: "对手四#10004", scores: { kills: 1, deaths: 5, assists: 8 } },
        { championName: "Kaisa", team: "CHAOS", level: 11, isDead: true, respawnTimer: 18.2, riotId: "对手五#10005", scores: { kills: 3, deaths: 5, assists: 4 } },
      ],
    };
    const out = reconcileInGameSlots(slots, live);
    expect(out.filter((s) => s.team === "blue")).toHaveLength(5);
    const red = out.filter((s) => s.team === "red");
    expect(red).toHaveLength(5);
    expect(red.map((s) => s.floorIndex)).toEqual([1, 2, 3, 4, 5]);
    const added = red.find((s) => s.championName !== undefined && s.displayName.includes("对手五"));
    expect(added).toBeTruthy();
    expect(added!.championId).toBe(idOf("Kaisa"));
    expect(added!.live).toMatchObject({ level: 11, kills: 3, deaths: 5, assists: 4, dead: true, respawn: 19 });
    // 原有蓝方槽位保留 puuid / 匹配数据
    const blue = out.filter((s) => s.team === "blue");
    expect(blue[0].puuid).toBe("blue-1-puuid");
    expect(blue[0].displayName).toBe("我#00001");
  });

  it("实时数据为空时保持原列表不变", () => {
    const slots = [slot("blue", 1, "Ahri", "A")];
    expect(reconcileInGameSlots(slots, null)).toBe(slots);
    expect(reconcileInGameSlots(slots, { allPlayers: [] })).toBe(slots);
  });
});
