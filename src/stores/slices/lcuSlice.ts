import type { StateCreator } from "zustand";
import type { ClientPhase, ClientStatusSnapshot, FriendLiveStatus } from "@/types/domain";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

export type ClientAvailability = "chat" | "away" | "offline";

export interface LcuSlice {
  customClientPath: string;
  clientStatus: ClientStatusSnapshot;
  clientAvailability: ClientAvailability;
  friendsLive: FriendLiveStatus[];
  setCustomClientPath: (path: string) => void;
  setClientStatus: (snap: ClientStatusSnapshot) => void;
  refreshClientStatus: () => Promise<void>;
  setPreviewPhase: (phase: ClientPhase) => Promise<void>;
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
    const snap = await desktopBridge.getClientStatus(get().customClientPath);
    set((s) => ({
      clientStatus: snap,
      clientAvailability:
        snap.availability === "chat" || snap.availability === "away" || snap.availability === "offline"
          ? snap.availability
          : s.clientAvailability,
    }));
  },

  setPreviewPhase: async (phase) => {
    const snap = await desktopBridge.simulatePreviewPhase(phase);
    set({ clientStatus: snap });
  },

  setClientAvailability: async (clientAvailability) => {
    const res = await desktopBridge.setLcuAvailability(clientAvailability);
    if (res.ok) {
      set({ clientAvailability });
    }
    return res;
  },

  refreshFriendsLive: async () => {
    const friendsLive = await desktopBridge.getFriendsLiveStatus();
    set({ friendsLive });
  },
});
