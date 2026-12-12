import type { StateCreator } from "zustand";
import type { ClientStatusSnapshot, FriendLiveStatus } from "@/types/domain";
import { desktopBridge, type GameStateSnapshot } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

let friendsInFlight = false;

export type ClientAvailability = "chat" | "away" | "offline";

export interface LcuSlice {
  customClientPath: string;
  clientStatus: ClientStatusSnapshot;
  /** 状态中心版本号与会话代次：用于丢弃过期异步结果 */
  stateVersion: number;
  sessionId: number;
  clientAvailability: ClientAvailability;
  friendsLive: FriendLiveStatus[];
  setCustomClientPath: (path: string) => void;
  setClientStatus: (snap: ClientStatusSnapshot) => void;
  /** 应用状态中心推送的快照（事件或首屏拉取） */
  applyGameState: (snapshot: GameStateSnapshot) => void;
  /** 读 Rust 内存快照，不触发 LCU 探测 */
  refreshClientStatus: () => Promise<void>;
  /** 用户主动要求重新探测一次 */
  requestClientRefresh: () => Promise<void>;
  setClientAvailability: (status: ClientAvailability) => Promise<{ ok: boolean; message: string }>;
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
  clientStatus: {
    phase: "stopped",
    runtimeSource: "preview-sandbox",
    installPath: null,
    wegameDetected: false,
    summonerName: null,
    summonerTag: null,
    puuid: null,
    region: "HN1 · 艾欧尼亚",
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
      return {
        ...((snapshot.sessionId !== s.sessionId ||
          (status.lobbySessionId && s.slotsSessionId && status.lobbySessionId !== s.slotsSessionId) ||
          !["champ-select", "loading", "in-game", "reconnecting", "post-game"].includes(status.phase))
          ? { liveLobbySlots: [], slotsSessionId: null } : {}),
        clientStatus: status,
        stateVersion: snapshot.version,
        sessionId: snapshot.sessionId,
        clientAvailability:
          status.availability === "chat" ||
          status.availability === "away" ||
          status.availability === "offline"
            ? status.availability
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

  refreshFriendsLive: async () => {
    if (friendsInFlight) return;
    friendsInFlight = true;
    try {
      const friendsLive = await desktopBridge.getFriendsLiveStatus();
      set({ friendsLive });
    } finally {
      friendsInFlight = false;
    }
  },
});
