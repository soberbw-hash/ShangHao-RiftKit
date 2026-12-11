import type { StateCreator } from "zustand";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats } from "@/types/domain";
import { desktopBridge } from "@/services/bridge";
import type { AppState } from "@/stores/appStore";

// 轮询周期短（选人阶段 1s）而后端探测可能超过 1s，不做在途去重会堆积并发请求
let matchesInFlight = false;
let scoutInFlight = false;

/**
 * 请求代次：每次「换号 / 换客户端 / 换一场」都推进。
 * 异步结果回来时必须再确认一次上下文，否则旧结果会覆盖新数据。
 */
let requestEpoch = 0;
export const bumpScoutEpoch = () => {
  requestEpoch += 1;
};

/** 当前上下文指纹：账号 + 客户端代次 + 选人会话 */
function contextKey(state: {
  clientStatus: { puuid?: string | null; sessionGeneration?: number; lobbySessionId?: string | null };
}): string {
  const s = state.clientStatus;
  return `${s.puuid ?? ""}|${s.sessionGeneration ?? 0}|${s.lobbySessionId ?? ""}`;
}

export interface ScoutSlice {
  cachedMatches: MatchParticipantStats[];
  liveLobbySlots: LobbySlotAnalysis[];
  /** 战绩展示范围（本地库可能远超 30 场） */
  matchLimit: number;
  setMatchLimit: (limit: number) => void;
  setLiveLobbySlots: (slots: LobbySlotAnalysis[]) => void;
  refreshMatches: () => Promise<void>;
  syncSelfMatches: (options?: { limit?: number; force?: boolean }) => Promise<void>;
  refreshLiveLobbyScout: () => Promise<void>;
  /** 消费 Rust 广播的双方阵容；离开选人且不在对局中时清空 */
  applyLobbySlotsEvent: (payload: {
    version: number;
    sessionId: string | null;
    slots: LobbySlotAnalysis[];
  }) => void;
}

export const createScoutSlice = (): StateCreator<AppState, [], [], ScoutSlice> => (set, get) => ({
  cachedMatches: [],
  liveLobbySlots: [],
  matchLimit: 30,

  setMatchLimit: (matchLimit) => set({ matchLimit }),

  setLiveLobbySlots: (liveLobbySlots) => set({ liveLobbySlots }),

  refreshMatches: async () => {
    if (matchesInFlight) return;
    // 开发预览注入了演示数据时不要被空缓存覆盖
    if (import.meta.env.DEV) {
      const demo = await import("@/dev/demoLobby");
      if (demo.demoSeedActive) return;
    }
    matchesInFlight = true;
    const epoch = requestEpoch;
    const ctx = contextKey(get());
    try {
      const matches = await desktopBridge.getCachedMatches(
        get().clientStatus.puuid ?? null,
        "CN",
        get().matchLimit,
      );
      // 期间换了账号 / 换了客户端：结果作废，不能覆盖当前界面
      if (epoch !== requestEpoch || ctx !== contextKey(get())) return;
      set({ cachedMatches: matches });
    } finally {
      matchesInFlight = false;
    }
  },

  /** 实机把本人近期对局写入 SQLite 缓存后再读回，让「战绩」页真正有数据 */
  syncSelfMatches: async (options) => {
    if (matchesInFlight) return;
    matchesInFlight = true;
    const epoch = requestEpoch;
    const ctx = contextKey(get());
    const limit = options?.limit ?? get().matchLimit;
    try {
      await desktopBridge.syncSelfMatches(limit, options?.force ?? false);
      const matches = await desktopBridge.getCachedMatches(
        get().clientStatus.puuid ?? null,
        "CN",
        limit,
      );
      if (epoch !== requestEpoch || ctx !== contextKey(get())) return;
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
      const epoch = requestEpoch;
      const ctx = contextKey(get());
      const slots = await desktopBridge.getLiveLobbyScout(rankLookup);
      // 数据回来时可能已经进入下一场选人（或已换号），旧阵容一律丢弃
      if (epoch !== requestEpoch || ctx !== contextKey(get())) return;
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

  applyLobbySlotsEvent: ({ sessionId, slots }) => {
    const phase = get().clientStatus.phase;
    if (sessionId === null && slots.length === 0) {
      // 已经离开选人：加载/对局中保留上一份双方数据，其余阶段清空
      if (phase !== "loading" && phase !== "in-game" && phase !== "post-game") {
        set({ liveLobbySlots: [] });
      }
      return;
    }
    set({ liveLobbySlots: slots });
  },
});
