import { describe, expect, it } from "vitest";
import {
  resolveAdaptiveSpells,
  resolveSafeBanTarget,
  resolveSafePickTarget,
} from "@/features/automation/pickBanGuard";
import { buildTidyLobbyReport } from "@/features/prophet/chatReportFormatter";
import { detectPremadeGroups } from "@/features/prophet/premadeDetector";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { matchChampionSearch, SELECTABLE_CHAMPIONS } from "@/data/lolAssets";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import type { MatchParticipantStats } from "@/types/domain";

/** 测试专用fixture：5 个己方席位，1 楼是本人、5 楼匿名 */
function buildFixtureSlot(floorIndex: number, opts: { isSelf?: boolean; isAnonymous?: boolean } = {}): LobbySlotAnalysis {
  const playedAt = "2026-12-07";
  const match: MatchParticipantStats = {
    puuid: `puuid-${floorIndex}`,
    summonerName: `测试${floorIndex}号`,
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
    cs: 200,
    gold: 13000,
    damageDealt: 26000,
    damageTaken: 15000,
    healingDone: 2000,
    shieldDone: 0,
    ccScore: 20,
    visionScore: 26,
    teamKills: 26,
    teamDamage: 95000,
    items: [],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt,
  };
  return {
    slotId: `b${floorIndex}`,
    floorIndex,
    team: "blue",
    puuid: `puuid-${floorIndex}`,
    displayName: `测试${floorIndex}号#CN`,
    isAnonymous: Boolean(opts.isAnonymous),
    isSelf: Boolean(opts.isSelf),
    championId: 103,
    championName: "阿狸",
    roleLabel: "MID",
    rankTier: "未查询",
    damageType: "AP",
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    matches: [match],
  };
}

const FIXTURE_SLOTS: LobbySlotAnalysis[] = [
  buildFixtureSlot(1, { isSelf: true }),
  buildFixtureSlot(2),
  buildFixtureSlot(3),
  buildFixtureSlot(4),
  buildFixtureSlot(5, { isAnonymous: true }),
];

describe("Phase 3 实战自动化决策、开黑识别与战报排版测试", () => {
  it("防误 Ban 保护：自动跳过队友预选英雄并选取下一个安全目标", () => {
    const res = resolveSafeBanTarget({
      banCandidates: [777, 157, 238],
      allyHoverChampionIds: [777],
      unavailableChampionIds: [157],
    });
    expect(res.action).toBe("ban");
    expect(res.championId).toBe(238);
  });

  it("所有 Ban 目标均被队友预选时安全跳过绝不误 Ban", () => {
    const res = resolveSafeBanTarget({
      banCandidates: [103],
      allyHoverChampionIds: [103],
      unavailableChampionIds: [],
    });
    expect(res.action).toBe("skip");
    expect(res.championId).toBeNull();
    expect(res.reason).toContain("跳过");
  });

  it("1-3 顺位选人池按优先级避让已被占英雄", () => {
    const pick = resolveSafePickTarget({
      pickPriorityIds: [103, 777, 145],
      unavailableChampionIds: [103],
    });
    expect(pick.action).toBe("pick");
    expect(pick.championId).toBe(777);
  });

  it("D/F 闪现自适应映射正确槽位", () => {
    expect(resolveAdaptiveSpells({ flashKey: "D", secondarySpellId: 14 })).toEqual([4, 14]);
    expect(resolveAdaptiveSpells({ flashKey: "F", secondarySpellId: 12 })).toEqual([12, 4]);
  });

  it("识别共同对局开黑小队并高亮上号语音队友", () => {
    const map = detectPremadeGroups(
      [
        { slotId: "p1", displayName: "甲#1", team: "blue", recentCoPlayers: ["乙#2"] },
        { slotId: "p2", displayName: "乙#2", team: "blue", recentCoPlayers: ["甲#1"] },
        { slotId: "p3", displayName: "丙#3", team: "blue", recentCoPlayers: [] },
      ],
      ["甲#1"],
    );
    expect(map.get("p1")?.duoGroup).toBeDefined();
    expect(map.get("p1")?.duoGroup).toBe(map.get("p2")?.duoGroup);
    expect(map.get("p1")?.isShangHaoMate).toBe(true);
    expect(map.get("p3")?.duoGroup).toBeUndefined();
  });

  it("生成整齐 1楼~5楼 战报并尊重自身过滤设置", () => {
    const computed = FIXTURE_SLOTS.map((slot) => ({
      slot,
      agg: aggregatePlayerScore(slot.matches),
    }));
    const lines = buildTidyLobbyReport(computed, {
      allowedTierIds: new Set(["tongtian", "xiaodai", "shang", "zhong", "xia", "niuma"]),
      includeSelf: false,
      teamScope: "blue",
    });
    // blue 1号位是自己(isSelf=true)，5号位匿名，因此输出表头 + 2/3/4楼共 4 行
    expect(lines.length).toBe(4);
    expect(lines[1]).toContain("2楼｜");
  });

  it("支持按英雄名字、称号、英文与常见外号检索全量英雄列表", () => {
    const findKeys = (q: string) =>
      SELECTABLE_CHAMPIONS.filter((c) => matchChampionSearch(c, q)).map((c) => c.key);

    expect(findKeys("快乐风男")).toContain("Yasuo");
    expect(findKeys("托儿索")).toContain("Yasuo");
    expect(findKeys("瞎子")).toContain("LeeSin");
    expect(findKeys("诺手")).toContain("Darius");
    expect(findKeys("亚恒")).toContain("Zaahen");
  });

  it("为任意英雄返回海克斯大乱斗三阶强化推荐", () => {
    for (const cid of [103, 122, 222, 904]) {
      const rec = recommendAugmentsForChampion(cid, "海克斯大乱斗");
      expect(rec.prismatic.length).toBeGreaterThan(0);
      expect(rec.gold.length).toBeGreaterThan(0);
      expect(rec.silver.length).toBeGreaterThan(0);
    }
  });
});
