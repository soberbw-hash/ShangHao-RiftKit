import type { StateCreator } from "zustand";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats, OptimizationTransaction, PerformanceSnapshot } from "@/types/domain";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

// 轮询周期短（选人阶段 1s）而后端探测可能超过 1s，不做在途去重会堆积并发请求
let matchesInFlight = false;
let scoutInFlight = false;
let perfInFlight = false;

export interface ScoutSlice {
  cachedMatches: MatchParticipantStats[];
  liveLobbySlots: LobbySlotAnalysis[];
  perfSnapshot: PerformanceSnapshot | null;
  optimizationTxs: OptimizationTransaction[];
  setLiveLobbySlots: (slots: LobbySlotAnalysis[]) => void;
  refreshMatches: () => Promise<void>;
  syncSelfMatches: () => Promise<void>;
  refreshLiveLobbyScout: () => Promise<void>;
  refreshPerformance: () => Promise<void>;
  addOptimizationTx: (tx: OptimizationTransaction) => void;
  markTxRestored: (id: string) => void;
}

export const createScoutSlice = (): StateCreator<AppState, [], [], ScoutSlice> => (set, get) => ({
  cachedMatches: [],
  liveLobbySlots: [],
  perfSnapshot: null,
  optimizationTxs: [],

  setLiveLobbySlots: (liveLobbySlots) => set({ liveLobbySlots }),

  refreshMatches: async () => {
    if (matchesInFlight) return;
    matchesInFlight = true;
    try {
      const matches = await desktopBridge.getCachedMatches(
        get().clientStatus.puuid ?? null,
        "CN",
      );
      set({ cachedMatches: matches });
    } finally {
      matchesInFlight = false;
    }
  },

  /** 实机把本人近期对局写入 SQLite 缓存后再读回，让「战绩」页真正有数据 */
  syncSelfMatches: async () => {
    if (matchesInFlight) return;
    matchesInFlight = true;
    try {
      await desktopBridge.syncSelfMatches();
      const matches = await desktopBridge.getCachedMatches(
        get().clientStatus.puuid ?? null,
        "CN",
      );
      set({ cachedMatches: matches });
    } finally {
      matchesInFlight = false;
    }
  },

  refreshLiveLobbyScout: async () => {
    if (scoutInFlight) return;
    scoutInFlight = true;
    try {
      const s = get();
      const acc = s.accounts[s.activeAccountKey];
      // 自动播报要用队友战绩：开启播报时即使没勾「查询队友段位」也要取数据
      const rankLookup = Boolean(
        acc?.prophetConfig.rankLookupEnabled || acc?.prophetConfig.autoSendLobbyMsg,
      );
      const slots = await desktopBridge.getLiveLobbyScout(rankLookup);
      const phase = get().clientStatus.phase;
      // 选人阶段的数据在加载/对局中要留着：LCU 此时已不返回 session，
      // 但「双方战力」正好是进游戏后最需要看的
      if (slots.length === 0 && (phase === "loading" || phase === "in-game")) {
        return;
      }
      set({ liveLobbySlots: slots });
    } finally {
      scoutInFlight = false;
    }
  },

  refreshPerformance: async () => {
    if (perfInFlight) return;
    perfInFlight = true;
    try {
      const perfSnapshot = await desktopBridge.samplePerformance();
      set({ perfSnapshot });
    } finally {
      perfInFlight = false;
    }
  },

  addOptimizationTx: (tx) => set((s) => ({ optimizationTxs: [tx, ...s.optimizationTxs] })),

  markTxRestored: (id) =>
    set((s) => ({
      optimizationTxs: s.optimizationTxs.map((t) => (t.id === id ? { ...t, status: "restored" } : t)),
    })),
});
