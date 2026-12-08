import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { getChampionDisplayName } from "@/data/lolAssets";
import type {
  ClientPhase,
  ClientStatusSnapshot,
  FriendLiveStatus,
  MatchParticipantStats,
  OptimizationTransaction,
  PerformanceSnapshot,
  PlayerNoteRecord,
  RuneSyncPayload,
} from "@/types/domain";
import type { HostRoomContext } from "@shanghao-lol/host-sdk";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

const PREVIEW_SAMPLE_MATCHES: MatchParticipantStats[] = [
  {
    puuid: "self-preview-01",
    summonerName: "霜刃微凉",
    tag: "2026",
    isSelf: true,
    teamId: 100,
    championId: 103,
    championName: "阿狸",
    role: "MID",
    archetype: "mage",
    mode: "ranked_solo",
    win: true,
    durationSec: 1842,
    kills: 11,
    deaths: 2,
    assists: 9,
    cs: 231,
    gold: 14680,
    damageDealt: 32400,
    damageTaken: 16200,
    healingDone: 4100,
    shieldDone: 0,
    ccScore: 28,
    visionScore: 31,
    teamKills: 29,
    teamDamage: 104000,
    firstBlood: true,
    multiKillMax: 3,
    items: [6655, 3020, 4645, 3157, 3089, 1056],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt: "2026-12-07 19:20",
  },
  {
    puuid: "self-preview-01",
    summonerName: "霜刃微凉",
    tag: "2026",
    isSelf: true,
    teamId: 100,
    championId: 777,
    championName: "永恩",
    role: "MID",
    archetype: "assassin",
    mode: "ranked_solo",
    win: false,
    durationSec: 2110,
    kills: 8,
    deaths: 6,
    assists: 5,
    cs: 248,
    gold: 15100,
    damageDealt: 28900,
    damageTaken: 26800,
    healingDone: 5200,
    shieldDone: 6100,
    ccScore: 22,
    visionScore: 24,
    teamKills: 24,
    teamDamage: 98000,
    multiKillMax: 2,
    items: [3153, 6673, 3031, 3006, 6333, 1054],
    summonerSpells: [4, 12],
    keystoneRune: 8008,
    playedAt: "2026-12-07 18:10",
  },
  {
    puuid: "self-preview-01",
    summonerName: "霜刃微凉",
    tag: "2026",
    isSelf: true,
    teamId: 200,
    championId: 412,
    championName: "锤石",
    role: "SUPPORT",
    archetype: "support",
    mode: "ranked_flex",
    win: true,
    durationSec: 1715,
    kills: 2,
    deaths: 2,
    assists: 19,
    cs: 38,
    gold: 9600,
    damageDealt: 8900,
    damageTaken: 19400,
    healingDone: 2800,
    shieldDone: 8400,
    ccScore: 44,
    visionScore: 68,
    teamKills: 28,
    teamDamage: 87000,
    items: [3869, 3190, 3109, 3158, 2055, 0],
    summonerSpells: [4, 14],
    keystoneRune: 8439,
    playedAt: "2026-12-06 23:05",
  },
  {
    puuid: "self-preview-01",
    summonerName: "霜刃微凉",
    tag: "2026",
    isSelf: true,
    teamId: 100,
    championId: 145,
    championName: "卡莎",
    role: "ADC",
    archetype: "marksman",
    mode: "aram_hex",
    win: true,
    durationSec: 1210,
    kills: 17,
    deaths: 5,
    assists: 18,
    cs: 76,
    gold: 16200,
    damageDealt: 41200,
    damageTaken: 17300,
    healingDone: 3600,
    shieldDone: 4200,
    ccScore: 6,
    visionScore: 4,
    teamKills: 48,
    teamDamage: 142000,
    multiKillMax: 4,
    items: [6672, 3124, 3115, 3157, 3006, 3302],
    summonerSpells: [4, 32],
    keystoneRune: 9923,
    playedAt: "2026-12-06 22:15",
  },
];

export const desktopBridge = {
  async getClientStatus(customPath?: string | null): Promise<ClientStatusSnapshot> {
    if (isTauriRuntime()) {
      return tauriInvoke<ClientStatusSnapshot>("get_client_status", { customPath: customPath ?? null });
    }
    return {
      phase: "stopped",
      runtimeSource: "preview-sandbox",
      installPath: customPath || null,
      wegameDetected: false,
      summonerName: null,
      summonerTag: null,
      region: "HN1 · 艾欧尼亚",
      patch: "15.23",
      rankedTier: null,
      rankedLp: null,
      sessionGeneration: 1,
      lastError: null,
      updatedAt: new Date().toISOString(),
    };
  },

  async simulatePreviewPhase(phase: ClientPhase): Promise<ClientStatusSnapshot> {
    return {
      phase,
      runtimeSource: "preview-sandbox",
      installPath: "C:\\WeGameApps\\英雄联盟 (沙盒演示路径)",
      wegameDetected: true,
      summonerName: phase === "stopped" || phase === "not-installed" || phase === "login" ? null : "霜刃微凉",
      summonerTag: phase === "stopped" || phase === "not-installed" || phase === "login" ? null : "2026",
      region: "HN1 · 艾欧尼亚",
      patch: "15.23",
      rankedTier: phase === "stopped" ? null : "璀璨钻石 IV · 48 LP",
      rankedLp: 48,
      sessionGeneration: 2,
      lastError: null,
      updatedAt: new Date().toISOString(),
    };
  },

  async getCachedMatches(includeDevPreview = false): Promise<{ matches: MatchParticipantStats[]; isSandboxSample: boolean }> {
    if (isTauriRuntime()) {
      const matches = await tauriInvoke<MatchParticipantStats[]>("get_cached_matches");
      if (matches.length === 0 && includeDevPreview) {
        return { matches: PREVIEW_SAMPLE_MATCHES, isSandboxSample: true };
      }
      return { matches, isSandboxSample: false };
    }
    return includeDevPreview
      ? { matches: PREVIEW_SAMPLE_MATCHES, isSandboxSample: true }
      : { matches: [], isSandboxSample: false };
  },

  async samplePerformance(): Promise<PerformanceSnapshot> {
    if (isTauriRuntime()) {
      return tauriInvoke<PerformanceSnapshot>("sample_performance");
    }
    return {
      sampledAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
      source: "浏览器预览沙盒（请在 Tauri 桌面客户端采集真实 Windows API 数据）",
      cpuUsagePct: 0,
      memoryUsedMb: 0,
      memoryTotalMb: 0,
      gameProcessCpuPct: null,
      gameProcessMemMb: null,
      shanghaoProcessMemMb: null,
      gpuName: "浏览器受限（桌面版读取 DXGI/WMI）",
      gpuTempC: null,
      cpuTempC: null,
      fpsEstimateNote: "当前处于浏览器预览模式；Tauri 桌面版通过 Windows API/PresentMon 可选接入采集",
      networkAdapter: "N/A（预览模式）",
      gatewayPingMs: null,
      publicPingMs: null,
      jitterMs: null,
      packetLossPct: null,
      networkDisclaimer: "普通公网 ping 仅作本地连通参考，不等于腾讯国服真实游戏延迟。",
      gameModeEnabled: null,
      activePowerPlan: "未知（预览模式）",
    };
  },

  async applyOptimization(target: string, targetValue: string, dryRun: boolean): Promise<OptimizationTransaction> {
    if (isTauriRuntime()) {
      return tauriInvoke<OptimizationTransaction>("apply_optimization", { target, targetValue, dryRun });
    }
    return {
      id: `tx-${Date.now()}`,
      target,
      originalValue: "平衡 (Balanced)",
      targetValue,
      appliedAt: new Date().toISOString(),
      restoreCondition: "退出游戏 / 关闭功能 / 退出助手 / 更新前自动恢复",
      status: dryRun ? "dry-run" : "applied",
      note: dryRun ? "沙盒演练：已校验原值与事务回滚结构，未修改真实系统" : "预览沙盒记录",
    };
  },

  async restoreOptimization(txId: string): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("restore_optimization", { txId });
    }
    return { ok: true, message: `沙盒事务 ${txId} 已恢复原始状态` };
  },

  async saveAiApiKey(provider: string, apiKey: string): Promise<{ ok: boolean; masked: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; masked: string }>("save_ai_key_secure", { provider, apiKey });
    }
    const masked = apiKey.length > 8 ? `${apiKey.slice(0, 4)}****${apiKey.slice(-4)}` : "****";
    return { ok: true, masked };
  },

  async getHostRoomContext(): Promise<HostRoomContext> {
    if (isTauriRuntime()) {
      return tauriInvoke<HostRoomContext>("get_host_room_context");
    }
    return {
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
    };
  },

  async windowControl(action: "minimize" | "toggleMaximize" | "close" | "exit" | "setAlwaysOnTop", value?: boolean): Promise<void> {
    if (isTauriRuntime()) {
      await tauriInvoke("window_control", { action, value: value ?? false });
    }
  },

  async toggleOverlayWindow(open?: boolean): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("toggle_overlay_window", { open: open ?? null });
    }
    return {
      ok: true,
      message: "当前为网页预览模式；可在地址栏后加 ?mode=overlay 直接预览悬浮窗效果。",
    };
  },

  async setCloseBehavior(behavior: "minimize-to-tray" | "exit"): Promise<void> {
    if (isTauriRuntime()) {
      await tauriInvoke("set_close_behavior", { behavior });
    }
  },

  async relaunchAsAdmin(): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("relaunch_as_admin");
    }
    return { ok: false, message: "仅桌面客户端支持以管理员身份重启" };
  },

  async setLcuAvailability(availability: "chat" | "away" | "offline"): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("set_lcu_availability", { availability });
    }
    return { ok: true, message: `沙盒模式：已切换显示状态为 ${availability}` };
  },

  async setLcuProfileBackground(skinId: number): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("set_lcu_profile_background", { skinId });
    }
    return { ok: true, message: `预览沙盒：已模拟将生涯主页背景设置为皮肤 #${skinId}` };
  },

  async getFriendsLiveStatus(): Promise<FriendLiveStatus[]> {
    if (isTauriRuntime()) {
      return tauriInvoke<FriendLiveStatus[]>("get_lcu_friends_live");
    }
    return [];
  },

  async getLiveLobbyScout(): Promise<LobbySlotAnalysis[]> {
    if (isTauriRuntime()) {
      const slots = await tauriInvoke<LobbySlotAnalysis[]>("get_live_lobby_scout");
      return slots.map((s) => ({
        ...s,
        championName: s.championId > 0 ? getChampionDisplayName(s.championId) : s.championName,
        matches: s.matches.map((m) => ({
          ...m,
          championName: m.championId > 0 ? getChampionDisplayName(m.championId) : m.championName,
        })),
      }));
    }
    return [];
  },

  async lookupSummonerMatches(
    query: string,
  ): Promise<{ ok: boolean; message?: string; slot?: LobbySlotAnalysis }> {
    if (isTauriRuntime()) {
      const res = await tauriInvoke<{ ok: boolean; message?: string; slot?: LobbySlotAnalysis }>(
        "lookup_summoner_matches",
        { query },
      );
      if (res.ok && res.slot) {
        return {
          ok: true,
          slot: {
            ...res.slot,
            championName:
              res.slot.championId > 0 ? getChampionDisplayName(res.slot.championId) : res.slot.championName,
            matches: res.slot.matches.map((m) => ({
              ...m,
              championName: m.championId > 0 ? getChampionDisplayName(m.championId) : m.championName,
            })),
          },
        };
      }
      return res;
    }
    const { DEV_PREVIEW_SLOTS } = await import("@/features/prophet/previewData");
    const q = query.trim().toLowerCase();
    const matched =
      DEV_PREVIEW_SLOTS.find((s) => !s.isAnonymous && (!q || s.displayName.toLowerCase().includes(q))) ??
      DEV_PREVIEW_SLOTS[0];
    return {
      ok: true,
      slot: matched,
      message: "预览沙盒：已返回示例玩家近期战绩面板",
    };
  },

  async sendLcuLobbyChat(lines: string[]): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("send_lcu_lobby_chat", { lines });
    }
    return { ok: false, message: "当前处于预览沙盒，无法发送到实机选人聊天室" };
  },

  async applyLcuRunesAndSpells(payload: RuneSyncPayload): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("apply_lcu_runes_and_spells", { payload });
    }
    return {
      ok: true,
      message: `预览沙盒：已模拟为 ${payload.pageName} 同步符文与 ${payload.flashKey} 闪现`,
    };
  },

  async grabAramBenchChampion(championId: number): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("grab_aram_bench_champion", { championId });
    }
    return { ok: false, message: "仅实机大乱斗选人阶段支持自动换入替补席英雄" };
  },

  async syncAutomationRules(config: {
    autoAccept: boolean;
    autoPick: boolean;
    autoBan: boolean;
    pickCandidates: number[];
    banCandidates: number[];
    aramWishlist: number[];
    aramSwapDelayMs: number;
  }): Promise<void> {
    if (isTauriRuntime()) {
      await tauriInvoke("sync_automation_rules", { config });
    }
  },

  async listPlayerNotes(): Promise<PlayerNoteRecord[]> {
    if (isTauriRuntime()) {
      return tauriInvoke<PlayerNoteRecord[]>("list_player_notes");
    }
    return [];
  },

  async upsertPlayerNote(playerKey: string, alias: string, tags: string[], pinned: boolean): Promise<void> {
    if (isTauriRuntime()) {
      await tauriInvoke("upsert_player_note", { playerKey, alias, tags, pinned });
    }
  },

  async deletePlayerNote(playerKey: string): Promise<void> {
    if (isTauriRuntime()) {
      await tauriInvoke("delete_player_note", { playerKey });
    }
  },

  async publishGameStatusToHost(summary: {
    phase: string;
    championName?: string;
    scoreLabel?: string;
  }): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("publish_host_game_status", { summary });
    }
    return { ok: true, message: "已准备对局摘要供上号语音房展示" };
  },
};
