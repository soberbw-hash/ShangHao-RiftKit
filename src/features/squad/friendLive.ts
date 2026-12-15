import type { TeammateRecord } from "@/services/bridge";
import type { FriendLiveStatus } from "@/types/domain";

export interface WatchedFriendEntry {
  puuid: string;
  name: string;
  queueLabel: string;
  watchedAt: number;
}

interface FinishedWatchedFriend extends WatchedFriendEntry {
  availability: string;
}

interface FriendLiveProgress {
  elapsedMinutes: number | null;
  phaseText: string;
  endingSoon: boolean;
  badgeText?: string;
}

const FAST_MODE_QUEUES = new Set(["ARAM", "KIWI", "CHERRY", "URF", "SWIFTPLAY"]);

function parseElapsedMinutes(startedAtMs?: number, nowMs = Date.now()): number | null {
  if (typeof startedAtMs !== "number" || !Number.isFinite(startedAtMs) || startedAtMs <= 0) {
    return null;
  }
  const diffMs = nowMs - startedAtMs;
  if (diffMs < 0) return 0;
  const mins = Math.floor(diffMs / 60_000);
  // 超过 5 小时通常是客户端异常残留时间戳，不误报为 300+ 分钟
  if (mins > 300) return null;
  return mins;
}

function isFastMode(friend: Pick<FriendLiveStatus, "queueLabel" | "gameQueueType">): boolean {
  const queueType = (friend.gameQueueType ?? "").toUpperCase();
  if (FAST_MODE_QUEUES.has(queueType)) return true;
  const label = friend.queueLabel ?? "";
  return (
    label.includes("大乱斗") ||
    label.includes("海克斯") ||
    label.includes("斗魂") ||
    label.includes("无限")
  );
}

/**
 * 格式化好友当前对局进度与「快结束了」判断：
 * - 选人中：刚开一局，建议别傻等
 * - 极速/大乱斗/海克斯/斗魂：≥15 分钟提示「快结束了」
 * - 峡谷匹配/排位：≥25 分钟提示「快结束了」
 */
export function formatFriendLiveProgress(
  friend: Pick<FriendLiveStatus, "gameStatus" | "queueLabel" | "gameQueueType" | "startedAtMs">,
  nowMs = Date.now(),
): FriendLiveProgress {
  if (friend.gameStatus === "championSelect") {
    return {
      elapsedMinutes: null,
      phaseText: "选人中 · 刚开",
      endingSoon: false,
    };
  }
  const elapsedMinutes = parseElapsedMinutes(friend.startedAtMs, nowMs);
  if (elapsedMinutes === null) {
    return {
      elapsedMinutes: null,
      phaseText: "对局中",
      endingSoon: false,
    };
  }
  const threshold = isFastMode(friend) ? 15 : 25;
  const endingSoon = elapsedMinutes >= threshold;
  const phaseText = elapsedMinutes === 0 ? "刚进对局" : `已开 ${elapsedMinutes} 分`;
  return {
    elapsedMinutes,
    phaseText,
    endingSoon,
    badgeText: endingSoon ? "快结束了" : undefined,
  };
}

function normalizeBaseName(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const hashIdx = trimmed.indexOf("#");
  return hashIdx > 0 ? trimmed.slice(0, hashIdx) : trimmed;
}

/**
 * 把当前在打的好友与本地 SQLite 同队历史档案对齐：
 * 1. 优先用唯一 PUUID 精准命中
 * 2. 缺失 PUUID 时回退到昵称/无后缀名匹配
 */
export function matchFriendToTeammate(
  friend: Pick<FriendLiveStatus, "puuid" | "name">,
  teammates: TeammateRecord[],
): TeammateRecord | null {
  if (teammates.length === 0) return null;
  if (friend.puuid) {
    const byPuuid = teammates.find((t) => t.puuid && t.puuid === friend.puuid);
    if (byPuuid) return byPuuid;
  }
  const exactName = friend.name.trim().toLowerCase();
  if (!exactName) return null;
  const byExact = teammates.find((t) => t.displayName.trim().toLowerCase() === exactName);
  if (byExact) return byExact;

  const baseName = normalizeBaseName(friend.name);
  const byBase = teammates.filter((t) => normalizeBaseName(t.displayName) === baseName);
  return byBase.length === 1 ? byBase[0] : null;
}

/**
 * 仅依据真实 SQLite 已落库字段生成开黑同队摘要，不编造胜率。
 */
export function formatTeammateSynergy(record: TeammateRecord): string | null {
  const decided = record.decided ?? 0;
  const wins = record.wins ?? 0;
  if (decided > 0) {
    const winRate = Math.round((wins / decided) * 100);
    return `曾同队 ${decided} 场 · ${wins} 胜 (${winRate}%)`;
  }
  if (record.encounters > 0) {
    return `曾同队过 ${record.encounters} 次`;
  }
  return null;
}

/**
 * 核对「等他打完」关注列表与最新 LCU 返回状态：
 * - 客户端离线时不误触发、不清空关注列表
 * - 好友从 inGame/championSelect 回到 outOfGame（大厅在线）→ 触发完局提醒
 * - 好友直接从在线列表中消失（已离线）→ 静默归档到 offlineFriends 避免假报可拉人
 */
export function reconcileWatchedFriends(
  watched: Record<string, WatchedFriendEntry>,
  liveList: FriendLiveStatus[],
  clientConnected: boolean,
): {
  nextWatched: Record<string, WatchedFriendEntry>;
  finishedFriends: FinishedWatchedFriend[];
  offlineFriends: WatchedFriendEntry[];
} {
  const entries = Object.entries(watched);
  if (!clientConnected || entries.length === 0) {
    return { nextWatched: watched, finishedFriends: [], offlineFriends: [] };
  }

  const byPuuid = new Map<string, FriendLiveStatus>();
  for (const item of liveList) {
    if (item.puuid) byPuuid.set(item.puuid, item);
  }

  const nextWatched: Record<string, WatchedFriendEntry> = {};
  const finishedFriends: FinishedWatchedFriend[] = [];
  const offlineFriends: WatchedFriendEntry[] = [];

  for (const [puuid, entry] of entries) {
    const hit = byPuuid.get(puuid);
    if (!hit) {
      offlineFriends.push(entry);
      continue;
    }
    if (hit.gameStatus === "outOfGame") {
      finishedFriends.push({
        ...entry,
        name: hit.name || entry.name,
        availability: hit.availability,
      });
      continue;
    }
    nextWatched[puuid] = {
      ...entry,
      name: hit.name || entry.name,
      queueLabel: hit.queueLabel || entry.queueLabel,
    };
  }

  return { nextWatched, finishedFriends, offlineFriends };
}
