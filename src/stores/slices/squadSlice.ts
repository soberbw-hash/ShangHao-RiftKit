import type { StateCreator } from "zustand";
import type { HostRoomContext } from "@shanghao-lol/host-sdk";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

export interface SquadSlice {
  hostContext: HostRoomContext;
  setHostContext: (ctx: HostRoomContext) => void;
  loadPlayerNotes: () => Promise<void>;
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

  /**
   * 启动时从 SQLite 读回玩家标记。
   * 此前只写不读，本地缓存一清空标记就全丢了。
   */
  loadPlayerNotes: async () => {
    const rows = await desktopBridge.listPlayerNotes();
    if (rows.length === 0) return;
    get().updateActiveAccount((acc) => {
      const merged = { ...acc.playerNotes };
      for (const row of rows) {
        merged[row.playerKey] = {
          alias: row.alias,
          tags: row.tags,
          pinned: row.pinned,
        };
      }
      return { ...acc, playerNotes: merged };
    });
  },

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
