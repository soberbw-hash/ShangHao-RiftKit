/**
 * 局内面板预览用的示例数据。结构对齐 127.0.0.1:2999 allgamedata，
 * 走的是和真实对局完全相同的 parseLiveGame / pickRoute / estimateWinOdds 链路。
 * 只在 ?mode=...&demo=1 的预览页里使用，正式对局不会读到它。
 */
import type { Choice } from "@/features/augments/owned";

const item = (displayName: string, price: number) => ({ displayName, price, count: 1 });

export const DEMO_LIVE_RAW = {
  gameData: { gameMode: "CLASSIC", gameTime: 926.8 },
  activePlayer: { riotIdGameName: "峡谷旅人", currentGold: 2650 },
  allPlayers: [
    {
      championName: "Ahri", team: "ORDER", level: 13, riotIdGameName: "峡谷旅人",
      scores: { kills: 6, deaths: 2, assists: 7, creepScore: 186 },
      items: [item("卢登的伙伴", 3000), item("法师之靴", 1100), item("探索者的护臂", 1200)],
    },
    {
      championName: "Garen", team: "ORDER", level: 12, riotIdGameName: "盖伦本伦",
      scores: { kills: 3, deaths: 3, assists: 4, creepScore: 164 },
      items: [item("黑色切割者", 3100), item("抵抗之靴", 1100)],
    },
    {
      championName: "LeeSin", team: "ORDER", level: 11, riotIdGameName: "摸眼怪",
      scores: { kills: 2, deaths: 4, assists: 9, creepScore: 98 },
      items: [item("战士打野刀", 1600), item("铁板靴", 1200)],
    },
    {
      championName: "Jinx", team: "ORDER", level: 12, riotIdGameName: "一枪一个",
      scores: { kills: 7, deaths: 3, assists: 5, creepScore: 221 },
      items: [item("狂风之力", 2900), item("狂战士胫甲", 1100)],
    },
    {
      championName: "Thresh", team: "ORDER", level: 10, riotIdGameName: "钩子不准",
      scores: { kills: 1, deaths: 4, assists: 11, creepScore: 42 },
      items: [item("守望者铠甲", 1000), item("移动靴", 900)],
    },
    {
      championName: "Darius", team: "CHAOS", level: 13, riotIdGameName: "诺克之手",
      scores: { kills: 8, deaths: 2, assists: 3, creepScore: 198 },
      items: [item("斯特拉克的挑战护手", 3100), item("黑色切割者", 3100)],
    },
    {
      championName: "Syndra", team: "CHAOS", level: 12, riotIdGameName: "球女本球",
      scores: { kills: 4, deaths: 3, assists: 6, creepScore: 177 },
      items: [item("卢登的伙伴", 3000), item("法师之靴", 1100)],
    },
    {
      championName: "Kaisa", team: "CHAOS", level: 11, riotIdGameName: "虚空之女",
      scores: { kills: 3, deaths: 5, assists: 4, creepScore: 189 },
      items: [item("狂风之力", 2900), item("狂战士胫甲", 1100)],
    },
    {
      championName: "Elise", team: "CHAOS", level: 10, isDead: true, respawnTimer: 18, riotIdGameName: "蜘蛛精",
      scores: { kills: 2, deaths: 5, assists: 6, creepScore: 76 },
      items: [item("符文回声", 2400)],
    },
    {
      championName: "Leona", team: "CHAOS", level: 10, riotIdGameName: "日光浴",
      scores: { kills: 1, deaths: 6, assists: 8, creepScore: 39 },
      items: [item("日炎斗篷", 2700), item("铁板靴", 1200)],
    },
  ],
  events: {
    Events: [
      { EventName: "GameStart", EventTime: 0 },
      { EventName: "DragonKill", EventTime: 402, KillerName: "峡谷旅人" },
      { EventName: "TurretKilled", EventTime: 558, KillerName: "一枪一个" },
      { EventName: "BaronKill", EventTime: 740, KillerName: "诺克之手" },
      { EventName: "DragonKill", EventTime: 861, KillerName: "球女本球" },
    ],
  },
};

export const DEMO_OWNED: Choice[] = [{ name: "质变：黄金阶" }, { name: "潘多拉的盒子" }];
