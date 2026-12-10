export type ClientPhase =
  | "not-installed"
  | "stopped"
  | "launching"
  | "login"
  | "lobby"
  | "matchmaking"
  | "ready-check"
  | "champ-select"
  | "loading"
  | "in-game"
  | "post-game"
  | "reconnecting";

export type FeatureRuntimeState =
  | "disabled"
  | "enabled"
  | "waiting-client"
  | "waiting-login"
  | "waiting-phase"
  | "running"
  | "paused"
  | "unavailable"
  | "permission-denied"
  | "incompatible"
  | "error";

export type VerificationLevel =
  | "planned"
  | "implemented-unverified"
  | "verified-local"
  | "verified-cn-live"
  | "blocked"
  | "excluded";

export type GameModeId = "ranked_solo" | "ranked_flex" | "normal" | "aram" | "aram_hex" | "arena" | "urf";
export type LaneRole = "TOP" | "JUNGLE" | "MID" | "ADC" | "SUPPORT" | "FLEX";
export type ChampionArchetype = "tank" | "fighter" | "assassin" | "mage" | "marksman" | "support";

export interface DataProvenance {
  source: string;
  region: string;
  patch: string;
  sampleSize?: number;
  updatedAt: string;
  authorization: string;
  ttlSeconds: number;
  isStale: boolean;
}

export interface ClientStatusSnapshot {
  phase: ClientPhase;
  runtimeSource: "tauri-live" | "preview-sandbox";
  installPath: string | null;
  wegameDetected: boolean;
  summonerName: string | null;
  summonerTag: string | null;
  /** 真实账号标识：本地战绩按它隔离 */
  puuid: string | null;
  region: string;
  patch: string;
  rankedTier: string | null;
  rankedLp: number | null;
  currentChampionId?: number | null;
  currentQueueId?: number | null;
  availability?: "chat" | "away" | "offline" | null;
  needAdmin?: boolean;
  sessionGeneration: number;
  lastError: string | null;
  updatedAt: string;
}

export interface MatchParticipantStats {
  puuid: string;
  summonerName: string;
  tag: string;
  isAnonymous?: boolean;
  isSelf?: boolean;
  teamId: 100 | 200;
  championId: number;
  championName: string;
  role: LaneRole;
  archetype: ChampionArchetype;
  mode: GameModeId;
  win: boolean;
  durationSec: number;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  gold: number;
  damageDealt: number;
  damageTaken: number;
  /** 功能类数据。字段缺失时为 null/undefined，表示客户端未提供，而非真实的 0 */
  healingDone?: number | null;
  shieldDone?: number | null;
  ccScore?: number | null;
  visionScore: number;
  teamKills: number;
  teamDamage: number;
  firstBlood?: boolean;
  multiKillMax?: number;
  items: number[];
  summonerSpells: [number, number];
  keystoneRune: number;
  playedAt: string;
}

export interface ScoreBreakdownItem {
  label: string;
  delta: number;
  detail: string;
}

export interface PlayerScoreResult {
  score: number;
  confidence: number;
  ruleVersion: string;
  tierLabel: string;
  isShortGame: boolean;
  heuristicNotice: string;
  breakdown: ScoreBreakdownItem[];
}

export interface HorseTierRule {
  id: string;
  label: string;
  minScore: number;
  color: string;
  description: string;
}

export interface ChampionMeta {
  id: number;
  key: string;
  name: string;
  title: string;
  tier: "T1" | "T2" | "T3";
  roles: LaneRole[];
  archetype: ChampionArchetype;
  damageType: "AD" | "AP" | "MIXED";
  aramModifier: {
    damageDealtPct: number;
    damageTakenPct: number;
    healingPct?: number;
    shieldPct?: number;
    abilityHaste?: number;
  };
  spells: Array<{ slot: "P" | "Q" | "W" | "E" | "R"; name: string; summary: string }>;
  recommendedRunes: {
    primaryTree: string;
    keystone: string;
    subRunes: string[];
    secondaryTree: string;
    /** 副系的 2 个具体符文；静态库未收录时缺省，符文写入会因此被拒绝而不是写入错误配置 */
    secondaryRunes?: string[];
    shards: string[];
  };
  recommendedBuilds: {
    starter: string[];
    core: string[];
    situational: string[];
    skillOrder: string;
  };
  counters: string[];
  synergies: string[];
  patchNotes: string;
  skins: Array<{ id: string; name: string; series: string; rarity: string }>;
}

export interface AugmentMeta {
  id: string;
  name: string;
  tier: "银色" | "金色" | "棱彩";
  mode: "海克斯大乱斗" | "斗魂竞技场";
  category: string;
  description: string;
  fitRoles: string;
  iconUrl?: string;
  cdnFallbackUrl?: string;
}

export interface PerformanceSnapshot {
  sampledAt: string;
  source: string;
  cpuUsagePct: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  gameProcessCpuPct: number | null;
  gameProcessMemMb: number | null;
  shanghaoProcessMemMb: number | null;
  gpuName: string;
  gpuTempC: number | null;
  cpuTempC: number | null;
  fpsEstimateNote: string;
  networkAdapter: string;
  gatewayPingMs: number | null;
  publicPingMs: number | null;
  jitterMs: number | null;
  packetLossPct: number | null;
  networkDisclaimer: string;
  gameModeEnabled: boolean | null;
  activePowerPlan: string;
}

export interface OptimizationTransaction {
  id: string;
  target: string;
  originalValue: string;
  targetValue: string;
  appliedAt: string;
  restoreCondition: string;
  status: "applied" | "restored" | "failed" | "dry-run";
  note: string;
}

export interface FriendLiveStatus {
  puuid: string;
  name: string;
  availability: "chat" | "away" | "dnd" | "offline" | "mobile";
  gameStatus: string;
  queueLabel: string;
  elapsedText: string;
  championName?: string;
}

export interface PlayerNoteRecord {
  playerKey: string;
  alias: string;
  tags: string[];
  pinned: boolean;
  updatedAt: string;
}

export interface RuneSyncPayload {
  championId: number;
  pageName: string;
  primaryStyleId: number;
  subStyleId: number;
  selectedPerkIds: number[];
  flashKey: "D" | "F";
  secondarySpellId?: number;
}
