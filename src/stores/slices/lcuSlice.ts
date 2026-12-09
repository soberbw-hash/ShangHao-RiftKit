import type { StateCreator } from "zustand";
import type { ClientStatusSnapshot, FriendLiveStatus } from "@/types/domain";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

// 选人阶段轮询周期为 1s，单次探测可能超过 1s；不做在途去重会堆积并发请求
let statusInFlight = false;
let friendsInFlight = false;

export type ClientAvailability = "chat" | "away" | "offline";

export interface LcuSlice {
  customClientPath: string;
  clientStatus: ClientStatusSnapshot;
  clientAvailability: ClientAvailability;
  friendsLive: FriendLiveStatus[];
  setCustomClientPath: (path: string) => void;
  setClientStatus: (snap: ClientStatusSnapshot) => void;
  refreshClientStatus: () => Promise<void>;
  setClientAvailability: (status: ClientAvailability) => Promise<{ ok: boolean; message: string }>;
  refreshFriendsLive: () => Promise<void>;
}

export const createLcuSlice = (
  initialCustomPath: string,
  persist: (state: AppState) => void,
): StateCreator<AppState, [], [], LcuSlice> => (set, get) => ({
  customClientPath: initialCustomPath,
  clientAvailability: "chat",
  friendsLive: [],
  clientStatus: {
    phase: "stopped",
    runtimeSource: "preview-sandbox",
    installPath: null,
    wegameDetected: false,
    summonerName: null,
    summonerTag: null,
    region: "HN1 · 艾欧尼亚",
    patch: "16.23",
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

  refreshClientStatus: async () => {
    if (statusInFlight) return;
    statusInFlight = true;
    try {
      const snap = await desktopBridge.getClientStatus(get().customClientPath);
      set((s) => ({
        clientStatus: snap,
        clientAvailability:
          snap.availability === "chat" || snap.availability === "away" || snap.availability === "offline"
            ? snap.availability
            : s.clientAvailability,
      }));
    } finally {
      statusInFlight = false;
    }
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
