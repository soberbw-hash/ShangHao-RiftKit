import type { StateCreator } from "zustand";
import type { ClientStatusSnapshot, FriendLiveStatus } from "@/types/domain";
import { desktopBridge, type GameStateSnapshot } from "@/services/bridge";
import {
  reconcileWatchedFriends,
  type WatchedFriendEntry,
} from "@/features/squad/friendLive";
import type { AppState } from "@/stores/appStore";

let friendsInFlight = false;
const WATCHED_FRIENDS_KEY = "rk.watchedFriends";

function loadInitialWatchedFriends(): Record<string, WatchedFriendEntry> {
  try {
    const raw = localStorage.getItem(WATCHED_FRIENDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, WatchedFriendEntry> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, Partial<WatchedFriendEntry>>)) {
      if (k && v && typeof v.name === "string") {
        out[k] = {
          puuid: k,
          name: v.name,
          queueLabel: typeof v.queueLabel === "string" ? v.queueLabel : "",
          watchedAt: typeof v.watchedAt === "number" ? v.watchedAt : Date.now(),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveWatchedFriends(next: Record<string, WatchedFriendEntry>) {
  try {
    localStorage.setItem(WATCHED_FRIENDS_KEY, JSON.stringify(next));
  } catch {
    // 忽略存储受限异常
  }
}

export type ClientAvailability = "chat" | "away" | "offline";

export interface LcuSlice {
  customClientPath: string;
  clientStatus: ClientStatusSnapshot;
  /** 状态中心版本号与会话代次：用于丢弃过期异步结果 */
  stateVersion: number;
  sessionId: number;
  clientAvailability: ClientAvailability;
  friendsLive: FriendLiveStatus[];
  watchedFriends: Record<string, WatchedFriendEntry>;
  setCustomClientPath: (path: string) => void;
  setClientStatus: (snap: ClientStatusSnapshot) => void;
  /** 应用状态中心推送的快照（事件或首屏拉取） */
  applyGameState: (snapshot: GameStateSnapshot) => void;
  /** 读 Rust 内存快照，不触发 LCU 探测 */
  refreshClientStatus: () => Promise<void>;
  /** 用户主动要求重新探测一次 */
  requestClientRefresh: () => Promise<void>;
  setClientAvailability: (status: ClientAvailability) => Promise<{ ok: boolean; message: string }>;
  toggleWatchFriend: (friend: FriendLiveStatus) => void;
  refreshFriendsLive: () => Promise<void>;
}

export const createLcuSlice = (
  initialCustomPath: string,
  persist: (state: AppState) => void,
): StateCreator<AppState, [], [], LcuSlice> => (set, get) => ({
  customClientPath: initialCustomPath,
  clientAvailability: "chat",
  stateVersion: 0,
  sessionId: 0,
  friendsLive: [],
  watchedFriends: loadInitialWatchedFriends(),
  clientStatus: {
    phase: "stopped",
    runtimeSource: "preview-sandbox",
    installPath: null,
    wegameDetected: false,
    summonerName: null,
    summonerTag: null,
    puuid: null,
    region: "国服",
    patch: "16.24",
    rankedTier: null,
    rankedLp: null,
    availability: null,
    needAdmin: false,
    sessionGeneration: 1,
    lastError: null,
    updatedAt: new Date().toISOString(),
  },

  setCustomClientPath: (customClientPath) =>
    set((s) => {
      const next = { ...s, customClientPath };
      persist(next);
      return next;
    }),

  setClientStatus: (clientStatus) => set({ clientStatus }),

  applyGameState: (snapshot) =>
    set((s) => {
      // 版本号回退说明是乱序到达的旧事件，直接丢弃
      if (snapshot.version < s.stateVersion) return {};
      const status = snapshot.status;
      // 同账号偶发段位接口抖动为空时保留上次段位，不让徽章闪烁
      const stableStatus =
        status.puuid &&
        status.puuid === s.clientStatus.puuid &&
        !status.rankedTier &&
        s.clientStatus.rankedTier
          ? {
              ...status,
              rankedTier: s.clientStatus.rankedTier,
              rankedLp: status.rankedLp ?? s.clientStatus.rankedLp,
            }
          : status;
      return {
        ...((snapshot.sessionId !== s.sessionId ||
          (stableStatus.lobbySessionId && s.slotsSessionId && stableStatus.lobbySessionId !== s.slotsSessionId) ||
          !["champ-select", "loading", "in-game", "reconnecting", "post-game"].includes(stableStatus.phase))
          ? { liveLobbySlots: [], slotsSessionId: null } : {}),
        clientStatus: stableStatus,
        stateVersion: snapshot.version,
        sessionId: snapshot.sessionId,
        clientAvailability:
          stableStatus.availability === "chat" ||
          stableStatus.availability === "away" ||
          stableStatus.availability === "offline"
            ? stableStatus.availability
            : s.clientAvailability,
      };
    }),

  refreshClientStatus: async () => {
    const snapshot = await desktopBridge.getGameState();
    if (snapshot) get().applyGameState(snapshot);
  },

  requestClientRefresh: async () => {
    const snapshot = await desktopBridge.refreshGameState();
    if (snapshot) get().applyGameState(snapshot);
  },

  setClientAvailability: async (clientAvailability) => {
    const res = await desktopBridge.setLcuAvailability(clientAvailability);
    if (res.ok) {
      set({ clientAvailability });
    }
    return res;
  },

  toggleWatchFriend: (friend) => {
    if (!friend.puuid) return;
    const current = get().watchedFriends;
    const next = { ...current };
    const already = Boolean(next[friend.puuid]);
    if (already) {
      delete next[friend.puuid];
    } else {
      next[friend.puuid] = {
        puuid: friend.puuid,
        name: friend.name,
        queueLabel: friend.queueLabel,
        watchedAt: Date.now(),
      };
    }
    saveWatchedFriends(next);
    set({ watchedFriends: next });
    get().pushToast({
      tone: "info",
      title: already ? `已取消「${friend.name}」的完局提醒` : `已设提醒：等「${friend.name}」打完`,
      detail: already ? undefined : "对方一回到大厅就会弹出提醒，通知你喊他上车。",
    });
  },

  refreshFriendsLive: async () => {
    if (friendsInFlight) return;
    friendsInFlight = true;
    try {
      const watchedPuuids = Object.keys(get().watchedFriends);
      const rawList = await desktopBridge.getFriendsLiveStatus(watchedPuuids);
      const clientConnected = get().clientStatus.phase !== "stopped";
      const { nextWatched, finishedFriends, offlineFriends } = reconcileWatchedFriends(
        get().watchedFriends,
        rawList,
        clientConnected,
      );
      const activeLive = rawList.filter((f) => f.gameStatus !== "outOfGame");
      const watchedChanged =
        finishedFriends.length > 0 ||
        offlineFriends.length > 0 ||
        Object.keys(nextWatched).length !== watchedPuuids.length;
      if (watchedChanged) {
        saveWatchedFriends(nextWatched);
        set({ friendsLive: activeLive, watchedFriends: nextWatched });
      } else {
        set({ friendsLive: activeLive });
      }
      for (const fin of finishedFriends) {
        get().pushToast({
          tone: "success",
          title: `${fin.name} 刚打完这局`,
          detail: `${fin.queueLabel ? `${fin.queueLabel} · ` : ""}已回到大厅，可以喊他拉队了。`,
          action: {
            label: "看开黑档案",
            onClick: () => get().setPrimaryAndTab("records", "squad"),
          },
        });
      }
      for (const off of offlineFriends) {
        get().pushToast({
          tone: "info",
          title: `${off.name} 已离线`,
          detail: "对方已下线，已自动取消完局提醒。",
        });
      }
    } finally {
      friendsInFlight = false;
    }
  },
});
