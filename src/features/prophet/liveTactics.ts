/**
 * 局内「战况分析」的纯计算层：解析 127.0.0.1:2999 的公开数据，给出胜率预测、
 * 接下来怎么赢的建议与五路对位表。
 *
 * 全部是确定性纯函数，方便单测；估算只基于公开面板（装备估值 / 等级 / 资源事件 /
 * 英雄强度先验），不读取、不猜测任何战争迷雾里的信息。
 */
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { getChampionDisplayName } from "@/data/lolAssets";
import { mayhem } from "@/data/haidouData";

export type LiveTeam = "ORDER" | "CHAOS";

export interface LivePlayer {
  championName: string;
  championCn: string;
  team: LiveTeam;
  name: string;
  level: number;
  isDead: boolean;
  respawnTimer: number;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  goldSpent: number;
  items: string[];
}

export interface LiveEvent {
  name: string;
  time: number;
  team: LiveTeam | null;
}

export interface LiveGame {
  gameMode: string;
  gameTime: number;
  /** 当前客户端玩家名（用于判断「己方」是 ORDER 还是 CHAOS） */
  activeName: string;
  /** 当前玩家手头金币（activePlayer.currentGold），出装跟随面板用来算「还差多少金」 */
  activeGold: number;
  players: LivePlayer[];
  events: LiveEvent[];
}

/* ------------------------------ 解析 ------------------------------ */

const num = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const parseTeam = (v: unknown): LiveTeam => (str(v).toUpperCase() === "CHAOS" ? "CHAOS" : "ORDER");

function parsePlayer(raw: unknown): LivePlayer | null {
  const p = obj(raw);
  const championName = str(p.championName);
  if (!championName) return null;
  const scores = obj(p.scores);
  const items = arr(p.items).map((i) => obj(i));
  const goldSpent = items.reduce((sum, it) => sum + num(it.price) * Math.max(1, num(it.count, 1)), 0);
  return {
    championName,
    championCn: getChampionDisplayName(championName),
    team: parseTeam(p.team),
    name: str(p.riotIdGameName) || str(p.summonerName) || championName,
    level: num(p.level),
    isDead: p.isDead === true,
    respawnTimer: num(p.respawnTimer),
    kills: num(scores.kills),
    deaths: num(scores.deaths),
    assists: num(scores.assists),
    cs: num(scores.creepScore),
    goldSpent,
    items: items.map((it) => str(it.displayName)).filter(Boolean),
  };
}

/** 击杀者名字（riotId / 召唤师名 / 英雄名）反查所属队伍；查不到就归为中立 */
function teamOfKiller(players: LivePlayer[], killer: string): LiveTeam | null {
  const k = killer.trim().toLowerCase();
  if (!k) return null;
  const head = k.split("#")[0];
  for (const p of players) {
    const name = p.name.toLowerCase();
    if (name === k || name.split("#")[0] === head || p.championName.toLowerCase() === k) {
      return p.team;
    }
  }
  return null;
}

const OBJECTIVE_EVENTS = new Set(["DragonKill", "BaronKill", "HeraldKill", "HordeKill", "TurretKilled"]);

export function parseLiveGame(raw: unknown): LiveGame | null {
  const root = obj(raw);
  const data = obj(root.gameData);
  const players = arr(root.allPlayers)
    .map(parsePlayer)
    .filter((p): p is LivePlayer => p !== null);
  if (players.length === 0) return null;
  const events = arr(obj(root.events).Events)
    .map((e) => obj(e))
    .filter((e) => OBJECTIVE_EVENTS.has(str(e.EventName)))
    .map((e) => ({
      name: str(e.EventName),
      time: num(e.EventTime),
      team: teamOfKiller(players, str(e.KillerName)),
    }));
  const active = obj(root.activePlayer);
  return {
    gameMode: str(data.gameMode) || "CLASSIC",
    gameTime: Math.max(0, num(data.gameTime)),
    activeName: str(active.riotIdGameName) || str(active.summonerName),
    activeGold: Math.max(0, num(active.currentGold)),
    players,
    events,
  };
}

/**
 * 找「当前客户端玩家」。对局数据里 activePlayer 与 allPlayers 的名字格式并不总是完全一致
 * （带不带 #标签、大小写），严格相等会让自定义/海斗里找不到自己；这里按去标签、忽略大小写逐级回退，
 * 单人自定义直接取唯一玩家。
 */
export function findSelfPlayer(live: LiveGame): LivePlayer | null {
  const active = live.activeName.trim().toLowerCase();
  const head = active.split("#")[0];
  if (active) {
    const exact = live.players.find((p) => p.name.trim().toLowerCase() === active);
    if (exact) return exact;
    if (head) {
      const byBase = live.players.find((p) => p.name.trim().toLowerCase().split("#")[0] === head);
      if (byBase) return byBase;
    }
  }
  return live.players.length === 1 ? live.players[0] : null;
}

/* ---------------------------- 胜率预测 ---------------------------- */

export interface OddsEdge {
  /** 已花装备估值差（己方 - 敌方，金） */
  gold: number;
  /** 五人等级和之差 */
  level: number;
  /** 资源事件加权差（小龙/大龙/巢虫/防御塔） */
  objectives: number;
  /** 英雄强度先验差（百分点，仅大乱斗/海斗取数） */
  prior: number;
}

export interface WinOdds {
  ally: number;
  enemy: number;
  edge: OddsEdge;
}

const GOLD_WEIGHT = 3.2; // 每 1000 金装备差 → ±3.2 个百分点
const LEVEL_WEIGHT = 1.2; // 每 1 级等级差
const OBJ_WEIGHT = 2.0; // 每点资源权重
const PRIOR_WEIGHT = 0.9;
const OBJECTIVE_WEIGHTS: Record<string, number> = {
  DragonKill: 3,
  BaronKill: 5,
  HeraldKill: 2,
  HordeKill: 1,
  TurretKilled: 2,
};
const ARAM_LIKE = new Set(["ARAM", "KIWI"]);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 英雄强度先验：仅大乱斗/海斗用海斗胜率，其它模式返回 0（不硬套数据） */
function priorEdge(game: LiveGame, ally: LiveTeam): number {
  if (!ARAM_LIKE.has(game.gameMode.toUpperCase())) return 0;
  const avg = (team: LiveTeam): number | null => {
    const rates = game.players
      .filter((p) => p.team === team)
      .map((p) => mayhem(p.championName)?.win)
      .filter((w): w is number => typeof w === "number" && Number.isFinite(w));
    return rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
  };
  const a = avg(ally);
  const b = avg(ally === "ORDER" ? "CHAOS" : "ORDER");
  if (a === null || b === null) return 0;
  return Math.round((a - b) * 100) / 100;
}

export function estimateWinOdds(game: LiveGame, ally: LiveTeam): WinOdds {
  const enemy: LiveTeam = ally === "ORDER" ? "CHAOS" : "ORDER";
  const sum = (team: LiveTeam, f: (p: LivePlayer) => number) =>
    game.players.filter((p) => p.team === team).reduce((s, p) => s + f(p), 0);

  const gold = sum(ally, (p) => p.goldSpent) - sum(enemy, (p) => p.goldSpent);
  const level = sum(ally, (p) => p.level) - sum(enemy, (p) => p.level);
  const objOf = (team: LiveTeam) =>
    game.events.reduce((s, e) => s + (e.team === team ? OBJECTIVE_WEIGHTS[e.name] ?? 0 : 0), 0);
  const objectives = objOf(ally) - objOf(enemy);
  const prior = priorEdge(game, ally);

  const raw =
    50 +
    (gold / 1000) * GOLD_WEIGHT +
    level * LEVEL_WEIGHT +
    objectives * OBJ_WEIGHT +
    prior * PRIOR_WEIGHT;
  const allyPct = Math.round(clamp(raw, 20, 80));
  return { ally: allyPct, enemy: 100 - allyPct, edge: { gold, level, objectives, prior } };
}

export function formatGold(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  return `${sign}${Math.abs(Math.round(n)).toLocaleString("zh-CN")}G`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

/* ---------------------------- 团队状态 ---------------------------- */

export interface TeamStatus {
  kills: number;
  goldSpent: number;
  towers: number;
  dragons: number;
  barons: number;
  alive: number;
  /** 当前阵亡的玩家与剩余复活秒数 */
  dead: Array<{ championCn: string; remaining: number }>;
}

/** 从公开玩家面板与资源事件汇总一方实时状态（存活/复活、资源数、经济） */
export function teamStatus(game: LiveGame, team: LiveTeam): TeamStatus {
  const players = game.players.filter((p) => p.team === team);
  const eventCount = (name: string) => game.events.filter((e) => e.name === name && e.team === team).length;
  return {
    kills: players.reduce((s, p) => s + p.kills, 0),
    goldSpent: players.reduce((s, p) => s + p.goldSpent, 0),
    towers: eventCount("TurretKilled"),
    dragons: eventCount("DragonKill"),
    barons: eventCount("BaronKill"),
    alive: players.filter((p) => !p.isDead).length,
    dead: players
      .filter((p) => p.isDead)
      .map((p) => ({ championCn: p.championCn, remaining: Math.max(0, Math.ceil(p.respawnTimer)) })),
  };
}

/* ---------------------------- 建议 ---------------------------- */

export interface TacticsAdvice {
  summary: string;
  /** 一句话直接行动建议（基于人数差/资源计时/经济差） */
  call: string;
  objectives: string[];
  threats: string[];
  items: string[];
  /** 敌方物理/法术构成（按英雄伤害类型粗分，用于出装建议） */
  damage: { ad: number; ap: number; mixed: number };
}

function nextSpawn(game: LiveGame, eventName: string, firstAt: number, respawnGap: number) {
  const kills = game.events.filter((e) => e.name === eventName).map((e) => e.time);
  const last = kills.length ? Math.max(...kills) : null;
  if (last === null) {
    if (game.gameTime < firstAt) return { label: "首个刷新", eta: firstAt - game.gameTime, ready: false };
    return { label: "已刷新", eta: 0, ready: true };
  }
  const next = last + respawnGap;
  return next <= game.gameTime
    ? { label: "已刷新", eta: 0, ready: true }
    : { label: "下次刷新", eta: next - game.gameTime, ready: false };
}

/** 敌方伤害构成：按英雄 damageType 粗分（AD / AP / MIXED） */
export function damageMix(players: LivePlayer[]): { ad: number; ap: number; mixed: number } {
  let ad = 0;
  let ap = 0;
  let mixed = 0;
  for (const p of players) {
    const meta = CHAMPIONS_DB.find((c) => c.name === p.championCn);
    const type = meta?.damageType ?? "MIXED";
    if (type === "AD") ad += 1;
    else if (type === "AP") ap += 1;
    else mixed += 1;
  }
  return { ad, ap, mixed };
}

interface ObjectiveTimer {
  key: "dragon" | "baron";
  label: string;
  /** 已刷新在场 */
  ready: boolean;
  /** 距刷新（或已刷新后的下一轮）剩余秒数；已刷新为 0 */
  eta: number;
  /** 预计刷新时间点（游戏内秒）；已刷新时等于当前游戏时间 */
  at: number;
}

/**
 * 小龙 / 大龙刷新节奏：给战况面板显示「还剩多久刷新」。
 * 大乱斗/海斗/斗魂没有这些资源，是否展示由调用方按模式决定。
 */
export function objectiveTimers(game: LiveGame): ObjectiveTimer[] {
  const dragon = nextSpawn(game, "DragonKill", 300, 300);
  const baron = nextSpawn(game, "BaronKill", 1200, 360);
  const toTimer = (
    key: ObjectiveTimer["key"],
    label: string,
    s: { ready: boolean; eta: number },
  ): ObjectiveTimer => {
    const eta = s.ready ? 0 : Math.max(0, Math.floor(s.eta));
    return { key, label, ready: s.ready, eta, at: game.gameTime + eta };
  };
  return [toTimer("dragon", "小龙", dragon), toTimer("baron", "大龙", baron)];
}

function fmtDead(list: Array<{ championCn: string; remaining: number }>): string {
  return list.map((d) => (d.remaining > 0 ? `${d.championCn} ${d.remaining}s` : d.championCn)).join("、");
}

export function buildAdvice(game: LiveGame, ally: LiveTeam): TacticsAdvice {
  const enemy: LiveTeam = ally === "ORDER" ? "CHAOS" : "ORDER";
  const odds = estimateWinOdds(game, ally);
  const self = teamStatus(game, ally);
  const foe = teamStatus(game, enemy);
  const summary =
    odds.ally >= 55 ? "优势局" : odds.ally >= 52 ? "小优局" : odds.ally >= 48 ? "均势局" : odds.ally >= 45 ? "小劣局" : "劣势局";

  const dragon = nextSpawn(game, "DragonKill", 300, 300);
  const baron = nextSpawn(game, "BaronKill", 1200, 360);
  const dragonSoon = dragon.ready || dragon.eta <= 45;
  const baronSoon = game.gameTime >= 900 && (baron.ready || baron.eta <= 45);

  const objectives: string[] = [];
  objectives.push(
    dragon.ready
      ? "小龙已刷新"
      : `小龙 ${dragon.eta <= 45 ? "即将刷新" : "下次刷新"}：${formatClock(game.gameTime + dragon.eta)}`,
  );
  if (game.gameTime >= 900) {
    objectives.push(
      baron.ready ? "大龙已刷新" : `大龙 ${baron.eta <= 45 ? "即将刷新" : "下次刷新"}：${formatClock(game.gameTime + baron.eta)}`,
    );
  }

  const enemies = game.players.filter((p) => p.team === enemy);
  const allies = game.players.filter((p) => p.team === ally);
  const threatScore = (p: LivePlayer) => (p.kills + p.assists * 0.6) * 1.0 + p.goldSpent / 1000;
  const sortedEnemy = [...enemies].sort((a, b) => threatScore(b) - threatScore(a));
  const sortedAlly = [...allies].sort((a, b) => threatScore(b) - threatScore(a));

  const threats: string[] = [];
  const top = sortedEnemy[0];
  if (top) {
    const topItems = top.items.slice(0, 2).join(" / ");
    threats.push(
      `敌方核心：${top.championCn} ${top.kills}/${top.deaths}/${top.assists} · ${Math.round(top.goldSpent).toLocaleString("zh-CN")}G${topItems ? ` · ${topItems}` : ""}`,
    );
  }
  const weak = [...enemies].sort((a, b) => a.goldSpent - b.goldSpent)[0];
  if (weak) {
    const avg = enemies.length ? foe.goldSpent / enemies.length : 0;
    const behind = Math.round((avg - weak.goldSpent) / 100) * 100;
    if (weak.deaths >= 2 || behind >= 500) {
      threats.push(
        `突破口：${weak.championCn}（阵亡 ${weak.deaths} 次${behind >= 500 ? ` · 装备落后约 ${behind.toLocaleString("zh-CN")}G` : ""}）`,
      );
    }
  }
  const carry = sortedAlly[0];
  if (carry) {
    threats.push(`己方核心：${carry.championCn} ${carry.kills}/${carry.deaths}/${carry.assists}，团战围绕他打。`);
  }

  const mix = damageMix(enemies);
  const items: string[] = [];
  if (enemies.length > 0) {
    if (mix.ap > mix.ad) {
      items.push(`敌方法术伤害为主（AP ${mix.ap}）：补魔抗，智慧末刃 / 自然之力。`);
    } else if (mix.ad > mix.ap) {
      items.push(`敌方物理伤害为主（AD ${mix.ad}）：补护甲，兰顿 / 铁板靴 / 反甲。`);
    } else {
      items.push("敌方物法接近对半：补双抗或生命值过渡装。");
    }
  }

  // 一句话行动建议：人数差 > 资源计时 > 局势
  let call: string;
  if (foe.dead.length >= 2 && self.dead.length + 1 < foe.dead.length) {
    const target = baronSoon ? "大龙" : dragonSoon ? "小龙" : "团战或推塔";
    call = `对面 ${foe.dead.length} 人阵亡（${fmtDead(foe.dead)}）——趁人数差直接拿${target}。`;
  } else if (foe.dead.length === 1 && self.dead.length === 0) {
    call = `对面 ${foe.dead[0].championCn} 阵亡${foe.dead[0].remaining > 0 ? ` ${foe.dead[0].remaining}s` : ""}：可以压一波线或开龙。`;
  } else if (self.dead.length >= 2 && foe.dead.length === 0) {
    call = `己方 ${self.dead.length} 人阵亡（${fmtDead(self.dead)}）：先避战发育，等复活再打。`;
  } else if (odds.ally >= 55) {
    const next = baronSoon ? "大龙" : dragonSoon ? "小龙" : "防御塔";
    call = `领先 ${formatGold(odds.edge.gold).replace("+", "")}：逼${next}、抱团推进，别给对面抓单翻盘。`;
  } else if (odds.ally <= 45) {
    call = `落后 ${formatGold(Math.abs(odds.edge.gold))}：别接正面 5v5，抓单 + 换资源，拖核心装。`;
  } else {
    call = dragonSoon ? "小龙即将刷新：先推中线再落位，别让对手白拿。" : "均势：等对手先手失误，控龙扩大优势。";
  }

  return { summary, call, objectives, threats, items, damage: mix };
}

/* ---------------------------- 五路对位 ---------------------------- */

export interface MatchupRow {
  floor: number;
  ally: LivePlayer | null;
  enemy: LivePlayer | null;
  goldDiff: number;
}

/** 按分路（若有 position）或原始顺序排成 5 路，左右逐位配对 */
export function matchupRows(game: LiveGame, ally: LiveTeam): MatchupRow[] {
  const enemy: LiveTeam = ally === "ORDER" ? "CHAOS" : "ORDER";
  const order = (team: LiveTeam) => game.players.filter((p) => p.team === team);
  const allyPlayers = order(ally);
  const enemyPlayers = order(enemy);
  const rows: MatchupRow[] = [];
  for (let i = 0; i < 5; i++) {
    const a = allyPlayers[i] ?? null;
    const e = enemyPlayers[i] ?? null;
    rows.push({
      floor: i + 1,
      ally: a,
      enemy: e,
      goldDiff: (a?.goldSpent ?? 0) - (e?.goldSpent ?? 0),
    });
  }
  return rows;
}
