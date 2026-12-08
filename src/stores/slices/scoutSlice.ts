import type { StateCreator } from "zustand";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats, OptimizationTransaction, PerformanceSnapshot } from "@/types/domain";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

export interface ScoutSlice {
  cachedMatches: MatchParticipantStats[];
  isMatchesSandboxSample: boolean;
  devPreviewMatchesEnabled: boolean;
  liveLobbySlots: LobbySlotAnalysis[];
  perfSnapshot: PerformanceSnapshot | null;
  optimizationTxs: OptimizationTransaction[];
  setDevPreviewMatchesEnabled: (enabled: boolean) => void;
  setLiveLobbySlots: (slots: LobbySlotAnalysis[]) => void;
  refreshMatches: () => Promise<void>;
  refreshLiveLobbyScout: () => Promise<void>;
  refreshPerformance: () => Promise<void>;
  addOptimizationTx: (tx: OptimizationTransaction) => void;
  markTxRestored: (id: string) => void;
}

export const createScoutSlice = (): StateCreator<AppState, [], [], ScoutSlice> => (set, get) => ({
  cachedMatches: [],
  isMatchesSandboxSample: false,
  devPreviewMatchesEnabled: false,
  liveLobbySlots: [],
  perfSnapshot: null,
  optimizationTxs: [],

  setDevPreviewMatchesEnabled: (devPreviewMatchesEnabled) => {
    set({ devPreviewMatchesEnabled });
    void get().refreshMatches();
  },

  setLiveLobbySlots: (liveLobbySlots) => set({ liveLobbySlots }),

  refreshMatches: async () => {
    const res = await desktopBridge.getCachedMatches(get().devPreviewMatchesEnabled);
    set({ cachedMatches: res.matches, isMatchesSandboxSample: res.isSandboxSample });
  },

  refreshLiveLobbyScout: async () => {
    const slots = await desktopBridge.getLiveLobbyScout();
    set({ liveLobbySlots: slots });
  },

  refreshPerformance: async () => {
    const perfSnapshot = await desktopBridge.samplePerformance();
    set({ perfSnapshot });
  },

  addOptimizationTx: (tx) => set((s) => ({ optimizationTxs: [tx, ...s.optimizationTxs] })),

  markTxRestored: (id) =>
    set((s) => ({
      optimizationTxs: s.optimizationTxs.map((t) => (t.id === id ? { ...t, status: "restored" } : t)),
    })),
});
