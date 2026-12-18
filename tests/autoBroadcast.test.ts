import { describe, expect, it } from "vitest";
import { buildAutoBroadcastLines } from "@/features/prophet/autoBroadcast";
import {
  buildLobbyCompTip,
  estimateDisplayUnits,
  LOBBY_REPORT_PRESETS,
  resolveEffectiveReportFormat,
} from "@/features/prophet/chatReportFormatter";
import { DEFAULT_ACCOUNT_CONFIG, normalizeAccount } from "@/stores/slices/automationSlice";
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
    floorIndex: index + 1,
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
  it("楼层与分路同时显示、战力、档位、胜率与单值 KDA", () => {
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

    expect(lines[0].length).toBeLessThanOrEqual(15);
    // 固定首行品牌标题（不暴露后台查询场次）
    expect(lines[0]).toBe("【RiftKit｜峡谷工具箱】");
    // 默认「极简单行」：表头 + 5 人各 1 行
    expect(lines).toHaveLength(6);
    expect(lines[1]).toContain("1楼 上单");
    expect(lines[2]).toContain("2楼 打野");
    for (const line of lines.slice(1)) {
      expect(line).toMatch(/^\d楼 /);
      expect(line).toContain("战力 ");
      expect(line).toContain("%");
      expect(line).not.toMatch(/[\r\n]/);
      // KD 只展示一个比值，不再出现 "a/b/c"
      expect(line).toMatch(/KD \d+\.\d/);
      expect(line).not.toMatch(/KD \d+\/\d+/);
      expect(line).not.toContain("评分");
    }
    // 显式选择「双行战绩」时才追加第二行近期战绩
    const detailed = buildAutoBroadcastLines(slots, {
      horseTiers: DEFAULT_HORSE_TIERS,
      includeSelf: true,
      format: { preset: "detail" },
    });
    expect(detailed).toHaveLength(11);
    for (const detailLine of detailed.slice(1).filter((_, i) => i % 2 === 1)) {
      expect(detailLine).toMatch(/^(近期|🔥\d+连胜|💔\d+连败) /);
    }
  });

  it("没有对局数据时不生成任何行（不会发空消息）", () => {
    expect(buildAutoBroadcastLines([], { horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true })).toEqual(
      [],
    );
  });
});

it("按分路发战报时保留补位玩家的原楼层", () => {
  const lines = buildAutoBroadcastLines([slot(0, "TOP"), slot(2, "FLEX")], {
    horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true,
  });
  expect(lines[1]).toMatch(/^1楼 上单｜/);
  expect(lines[2]).toMatch(/^3楼｜/);
});

it("战报中时间只影响战力，普通胜率排除短局", () => {
  const player = slot(0, "TOP");
  player.matches = [
    { ...match(1), win:true, playedAt:new Date().toISOString() },
    { ...match(2), win:false, playedAt:"2020-01-01T00:00:00Z" },
    { ...match(3), win:true, durationSec:50 },
  ];
  const lines = buildAutoBroadcastLines([player], { horseTiers: DEFAULT_HORSE_TIERS, includeSelf: true });
  expect(lines[0]).toBe("【RiftKit｜峡谷工具箱】");
  expect(lines[1]).toContain("50%");
});

it("支持标准/自定义排版，旧预设名自动迁移到标准，且固定保留首行标题不被移除", () => {
  const players = [slot(0, "TOP", true), slot(1, "JUNGLE")];
  const standard = buildAutoBroadcastLines(players, {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    format: { preset: "standard" },
  });
  expect(standard[0]).toBe("【RiftKit｜峡谷工具箱】");
  expect(standard[1]).toContain("战力 ");
  expect(standard[1]).toContain("KD ");
  expect(standard[1]).not.toMatch(/[★◆▲●▽]/);

  const customMinimal = buildAutoBroadcastLines(players, {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    format: {
      preset: "custom",
      showRole: false,
      scoreMode: "off",
      tierMode: "off",
      winRateMode: "off",
      kdaMode: "off",
      separator: "·",
    },
  });
  // 自定义即使把可选字段全关也保留固定首行与保底战力数字
  expect(customMinimal[0]).toBe("【RiftKit｜峡谷工具箱】");
  expect(customMinimal[1]).toMatch(/^1楼·\d+/);
});

it("支持拼图顺序自定义字段排列，分路/楼层/称号/胜率可自由拖动组合", () => {
  const players = [slot(0, "JUNGLE", true)];
  const lines = buildAutoBroadcastLines(players, {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    format: {
      preset: "custom",
      showRole: true,
      scoreMode: "short",
      tierMode: "icon",
      winRateMode: "int",
      kdaMode: "off",
      separator: "｜",
      blockOrder: ["role", "floor", "tier", "winRate"],
    },
  });
  expect(lines[1]).toMatch(/^打野｜1楼｜[★◆▲●▽]\S+｜100%$/);
});

it("按当前队列隔离战绩池：排位房不混入大乱斗，无同类战绩时兜底全模式", () => {
  const player = slot(0, "MID", true);
  player.matches = [
    { ...match(1), mode: "ranked_solo", win: true },
    { ...match(2), mode: "aram_hex", win: false },
    { ...match(3), mode: "aram_hex", win: false },
    { ...match(4), mode: "aram_hex", win: false },
  ];
  // 进单双排(420)：仅算峡谷对局，不被3场海斗败局拉低到25%胜率
  const rankedLines = buildAutoBroadcastLines([player], {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    queueId: 420,
  });
  expect(rankedLines[1]).toContain("100%");

  // 进海斗(2400)：有3场海斗有效局，只算海斗战绩(0%胜率)
  const hexLines = buildAutoBroadcastLines([player], {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    queueId: 2400,
  });
  expect(hexLines[1]).toContain("0%");

  // 进斗魂竞技场(1700)：没有斗魂记录时兜底全模式(1胜3负 -> 25%)
  const arenaFallback = buildAutoBroadcastLines([player], {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    queueId: 1700,
  });
  expect(arenaFallback[1]).toContain("25%");
});

it("双行战绩方案每层输出完整 2 行：第 1 行总览，第 2 行按单行宽度自动排入近几场 K/D/A 胜负", () => {
  const players = [0, 1, 2, 3, 4].map((i) => {
    const p = slot(i, i === 0 ? "JUNGLE" : "MID", i === 0);
    p.matches = [
      { ...match(1), kills: 8, deaths: 2, assists: 7, win: true },
      { ...match(2), kills: 12, deaths: 1, assists: 6, win: true },
      { ...match(3), kills: 5, deaths: 4, assists: 9, win: false },
      { ...match(4), kills: 9, deaths: 3, assists: 11, win: true },
      { ...match(5), kills: 4, deaths: 5, assists: 6, win: false },
    ];
    return p;
  });

  const lines = buildAutoBroadcastLines(players, {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    format: { preset: "detail" },
  });

  // 1 行标题 + 5 名玩家 × 2 行 = 11 行
  expect(lines).toHaveLength(11);
  expect(lines[0]).toBe("【RiftKit｜峡谷工具箱】");
  expect(lines[1]).toMatch(/^1楼 打野｜战力 /);
  expect(lines[2]).toBe("近期 8/2/7胜 12/1/6胜 5/4/9负 9/3/11胜");

  // 有 4 连胜时第 2 行自动替换前缀并保持单行不折行（<= 38 半角位）
  const streakPlayer = slot(0, "JUNGLE", true);
  streakPlayer.matches = [
    { ...match(1), kills: 8, deaths: 2, assists: 7, win: true },
    { ...match(2), kills: 12, deaths: 1, assists: 6, win: true },
    { ...match(3), kills: 9, deaths: 3, assists: 11, win: true },
    { ...match(4), kills: 7, deaths: 2, assists: 8, win: true },
    { ...match(5), kills: 5, deaths: 4, assists: 9, win: false },
  ];
  const streakLines = buildAutoBroadcastLines([streakPlayer], {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    format: { preset: "detail" },
  });
  expect(streakLines[2]).toMatch(/^🔥4连胜 /);
  expect(estimateDisplayUnits(streakLines[2])).toBeLessThanOrEqual(38);

  const lossPlayer = slot(1, "TOP");
  lossPlayer.matches = [
    { ...match(1), kills: 2, deaths: 6, assists: 4, win: false },
    { ...match(2), kills: 1, deaths: 5, assists: 3, win: false },
    { ...match(3), kills: 3, deaths: 7, assists: 5, win: false },
    { ...match(4), kills: 8, deaths: 2, assists: 7, win: true },
  ];
  const lossLines = buildAutoBroadcastLines([lossPlayer], {
    horseTiers: DEFAULT_HORSE_TIERS,
    includeSelf: true,
    format: { preset: "detail" },
  });
  expect(lossLines[2]).toMatch(/^💔3连败 /);
  expect(estimateDisplayUnits(lossLines[2])).toBeLessThanOrEqual(38);
});

it("悬浮窗阵容提示：不足 3 人亮英雄时不提示，3 名 AD 缺 AP 时给出发送提示", () => {
  expect(buildLobbyCompTip([slot(0, "TOP"), { ...slot(1, "JUNGLE"), championId: 0 }])).toBeNull();

  const allAd = [
    { ...slot(0, "TOP"), championId: 122, damageType: "AD" as const },
    { ...slot(1, "JUNGLE"), championId: 64, damageType: "AD" as const },
    { ...slot(2, "MID"), championId: 157, damageType: "AD" as const },
    { ...slot(3, "ADC"), championId: 222, damageType: "AD" as const },
  ];
  const tip = buildLobbyCompTip(allAd);
  expect(tip?.tone).toBe("warning");
  expect(tip?.summary).toContain("AD");
  expect(tip?.chatLine).toContain("【RiftKit｜阵容提示】");
});

describe("战报格式默认迁移只执行一次", () => {
  const detailFormat = () => {
    const found = LOBBY_REPORT_PRESETS.find((p) => p.id === "detail");
    if (!found) throw new Error("缺少双行战绩预设");
    return resolveEffectiveReportFormat({ preset: "detail", ...found.config });
  };

  it("不带迁移标记的老账号（旧默认双行战绩）迁到极简单行并打上标记", () => {
    const legacy = normalizeAccount({
      prophetConfig: { ...DEFAULT_ACCOUNT_CONFIG.prophetConfig, lobbyReportFormat: detailFormat() },
    });
    expect(legacy.prophetConfig.lobbyReportFormat?.preset).toBe("standard");
    expect(legacy.reportDefaultMigrated).toBe(true);
  });

  it("用户手动切到双行战绩后，广播回来的配置不会被改回极简", () => {
    const chosen = {
      ...DEFAULT_ACCOUNT_CONFIG,
      reportDefaultMigrated: true,
      prophetConfig: { ...DEFAULT_ACCOUNT_CONFIG.prophetConfig, lobbyReportFormat: detailFormat() },
    };
    const saved = normalizeAccount(chosen);
    expect(saved.prophetConfig.lobbyReportFormat?.preset).toBe("detail");
    expect(normalizeAccount(saved).prophetConfig.lobbyReportFormat?.preset).toBe("detail");
  });
});
