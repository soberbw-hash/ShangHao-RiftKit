import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats } from "@/types/domain";
import { desktopBridge, type DraftSnapshot } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/**
 * 仅开发环境使用：`?demoLobby=1` 注入一局假数据，用来检查选人页的布局。
 *
 * 正式构建里通过 `import.meta.env.DEV` 动态导入，不会进入产物。
 */
const LINES: Array<{ name: string; champ: string; champId: number; role: LobbySlotAnalysis["roleLabel"] }> = [
  { name: "不进女色#86813", champ: "卡特琳娜", champId: 55, role: "MID" },
  { name: "召唤师 1", champ: "菲兹", champId: 105, role: "MID" },
  { name: "召唤师 2", champ: "洛克", champId: 875, role: "TOP" },
  { name: "召唤师 3", champ: "德莱文", champId: 119, role: "ADC" },
  { name: "召唤师 4", champ: "莫甘娜", champId: 25, role: "SUPPORT" },
];

function buildMatch(index: number, champion: string, championId: number): MatchParticipantStats {
  return {
    puuid: `puuid-${index}`,
    summonerName: `测试${index}号`,
    tag: "CN",
    teamId: 100,
    championId,
    championName: champion,
    role: "MID",
    archetype: "mage",
    mode: "aram",
    win: index % 3 !== 0,
    durationSec: 1100,
    kills: 5 + index,
    deaths: 4,
    assists: 7,
    cs: 150 + index * 5,
    gold: 12000,
    damageDealt: 24000,
    damageTaken: 15000,
    healingDone: 0,
    shieldDone: 0,
    ccScore: 12,
    visionScore: 10,
    teamKills: 24,
    teamDamage: 88000,
    items: [6655, 4645],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt: `2026-12-0${(index % 9) + 1}T10:00:00Z`,
  };
}

export function seedDemoLobby() {
  const slots: LobbySlotAnalysis[] = [];
  for (let i = 0; i < 5; i++) {
    const line = LINES[i];
    slots.push({
      slotId: `b${i}`,
      floorIndex: i + 1,
      team: "blue",
      puuid: `puuid-${i}`,
      displayName: line.name,
      isAnonymous: i !== 0,
      isSelf: i === 0,
      championId: line.champId,
      championName: line.champ,
      roleLabel: line.role,
      rankTier: "EMERALD IV",
      damageType: "AP",
      summonerSpells: [4, 14],
      keystoneRune: 8112,
      matches: Array.from({ length: 10 }, (_, k) => buildMatch(k + i, line.champ, line.champId)),
    });
  }
  for (let i = 0; i < 5; i++) {
    slots.push({
      slotId: `r${i}`,
      floorIndex: i + 1,
      team: "red",
      displayName: `召唤师 ${i + 1}（匿名保护）`,
      isAnonymous: true,
      isSelf: false,
      championId: 0,
      championName: "待选英雄",
      roleLabel: "MID",
      rankTier: "未查询",
      damageType: "AD",
      matches: [],
      noDataReason: "排位选人保护：尊重匿名机制",
    });
  }
  const state = useAppStore.getState();
  // 仅开发预览：?clientPatch=16.24 可模拟「客户端比资料新」，用来验收落后提醒
  const forcedPatch =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("clientPatch")
      : null;
  state.setClientStatus({
    ...state.clientStatus,
    phase: "champ-select",
    ...(forcedPatch ? { patch: forcedPatch } : {}),
    summonerName: "不进女色",
    summonerTag: "86813",
    currentChampionId: 55,
  });
  state.setLiveLobbySlots(slots);

  // 战绩页示例：30 场，覆盖不同英雄/模式/胜负，便于检查列表密度与裁切
  const pool: Array<[string, number, MatchParticipantStats["mode"]]> = [
    ["洛克", 875, "aram"],
    ["菲兹", 105, "aram"],
    ["莫甘娜", 25, "ranked_flex"],
    ["卡特琳娜", 55, "ranked_solo"],
    ["德莱文", 119, "aram"],
  ];
  const matches = Array.from({ length: 30 }, (_, i) => {
    const [championName, championId, mode] = pool[i % pool.length];
    const m = buildMatch(i, championName, championId);
    return {
      ...m,
      matchId: `DEMO${String(i).padStart(4, "0")}`,
      puuid: "puuid-demo",
      mode,
      win: i % 3 !== 0,
      kills: 5 + (i % 9),
      deaths: 2 + (i % 6),
      assists: 6 + (i % 7),
      cs: 120 + ((i * 13) % 160),
      playedAt: new Date(Date.UTC(2026, 11, 10 - (i % 10), 12, 30)).toISOString(),
    };
  });
  useAppStore.setState({ cachedMatches: matches });
  // 顺便打开 AI 复盘，便于检查「报告列表撑高时详情能内部滚动」
  useAppStore.getState().updateActiveAccount((acc) => ({
    ...acc,
    featureToggles: { ...acc.featureToggles, "ai.coach": true },
  }));
  // 选人助手示例：让浏览器预览也能看到选人阶段的紧凑布局
  const demoDraft: DraftSnapshot = {
    active: true,
    gameId: 1,
    queueId: 2400,
    candidates: [145, 103, 81, 157, 22, 53, 25, 55, 64].map((id, i) => ({
      championId: id,
      displayName: null,
      puuid: null,
      isSelf: false,
      locked: i === 0,
      onBench: false,
      cellId: -1,
    })),
    alliedTeam: LINES.map((l, i) => ({
      championId: l.champId,
      displayName: l.name,
      puuid: `puuid-${i}`,
      isSelf: i === 0,
      locked: i === 0,
      onBench: false,
      cellId: i,
    })),
    enemyTeam: [],
    bench: [145, 103, 81, 157, 22, 53, 25, 55, 64].map((id) => ({
      championId: id,
      displayName: null,
      puuid: null,
      isSelf: false,
      locked: false,
      onBench: true,
      cellId: -1,
    })),
    myPickActionId: null,
    myBanActionId: null,
  };
  desktopBridge.getDraftSnapshot = async () => demoDraft;
  demoSeedActive = true;
}

/**
 * 演示数据已注入时，别再让「读取本地缓存」把假数据清空：
 * 浏览器里没有 Rust 后端，getCachedMatches 只会返回空数组。
 */
export let demoSeedActive = false;
