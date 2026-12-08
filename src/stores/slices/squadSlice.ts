import type { StateCreator } from "zustand";
import type { HostRoomContext } from "@shanghao-lol/host-sdk";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

export interface SquadSlice {
  hostContext: HostRoomContext;
  setHostContext: (ctx: HostRoomContext) => void;
  upsertPlayerNote: (playerKey: string, alias: string, tags: string[], pinned?: boolean) => Promise<void>;
  removePlayerNote: (playerKey: string) => Promise<void>;
}

export const createSquadSlice = (): StateCreator<AppState, [], [], SquadSlice> => (set, get) => ({
  hostContext: {
    connected: false,
    hostVersion: "未连接",
    roomId: "",
    roomName: "独立运行模式",
    members: [],
    authorizedCapabilities: {
      roomContext: false,
      friendsStatus: false,
      recordingMetadata: false,
      transcriptAlignment: false,
      themeSync: false,
      audioPresetSync: false,
    },
  },

  setHostContext: (hostContext) => set({ hostContext }),

  upsertPlayerNote: async (playerKey, alias, tags, pinned = false) => {
    get().updateActiveAccount((acc) => ({
      ...acc,
      playerNotes: {
        ...acc.playerNotes,
        [playerKey]: { alias, tags, pinned },
      },
    }));
    await desktopBridge.upsertPlayerNote(playerKey, alias, tags, pinned);
  },

  removePlayerNote: async (playerKey) => {
    get().updateActiveAccount((acc) => {
      const next = { ...acc.playerNotes };
      delete next[playerKey];
      return { ...acc, playerNotes: next };
    });
    await desktopBridge.deletePlayerNote(playerKey);
  },
});
