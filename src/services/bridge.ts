import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import type { ChampionMeta } from "@/types/domain";
import type {
  ClientStatusSnapshot,
  FriendLiveStatus,
  MatchParticipantStats,
  OptimizationTransaction,
  PerformanceSnapshot,
  PlayerNoteRecord,
  RuneSyncPayload,
} from "@/types/domain";

/** Rust 状态中心推送的完整快照：version 用于解决初始化期间的竞争 */
/** 与 Rust updater::service::UpdateStatus 对应 */
export interface UpdateStatus {
  phase: "idle" | "checking" | "available" | "downloading" | "staged" | "failed";
  currentVersion: string;
  latestVersion: string | null;
  changelog: string | null;
  signatureVerified: boolean;
  stagedPath: string | null;
  message: string | null;
  checkedAt: string | null;
}

export interface GameStateSnapshot {
  sessionId: number;
  version: number;
  status: ClientStatusSnapshot;
}

export interface ConfigBackupEntry {
  id: string;
  label: string;
  createdAt: string;
  gamePatch: string;
  byteSize: number;
  sha256: string;
}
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

const CHAMP_BY_ID = new Map<number, ChampionMeta>(CHAMPIONS_DB.map((c) => [c.id, c]));

/**
 * 用本地静态英雄库补全后端未提供的字段。
 * 后端只给 championId，archetype / damageType / 英雄名都在前端静态库里；
 * role 为 FLEX 时用英雄主定位兜底（启发式），避免评分引擎 6 档角色权重全部失效。
 */
function enrichMatch(m: MatchParticipantStats): MatchParticipantStats {
  const meta = CHAMP_BY_ID.get(m.championId);
  if (!meta) return m;
  return {
    ...m,
    championName: meta.name,
    archetype: meta.archetype,
    role: m.role === "FLEX" && meta.roles.length > 0 ? meta.roles[0] : m.role,
  };
}

function enrichSlot(s: LobbySlotAnalysis): LobbySlotAnalysis {
  const meta = CHAMP_BY_ID.get(s.championId);
  const matches = s.matches.map(enrichMatch);
  if (!meta) return { ...s, matches };
  return {
    ...s,
    championName: meta.name,
    damageType: meta.damageType,
    matches,
  };
}

export const desktopBridge = {
  /** 记录一次同队遇到的玩家（只写本机，不发网络） */
  async recordTeammates(
    entries: Array<{ puuid: string; displayName: string; championId: number }>,
  ): Promise<number> {
    if (!isTauriRuntime() || entries.length === 0) return 0;
    return tauriInvoke<number>("record_teammates", { entries });
  },

  async listTeammates(): Promise<
    Array<{ displayName: string; encounters: number; lastSeen: string; championId: number | null }>
  > {
    if (!isTauriRuntime()) return [];
    return tauriInvoke("list_teammates");
  },

  /** 读取外部游戏数据包；无包或校验失败时返回 null（继续用内置数据） */
  async loadGameDataPackage(): Promise<{
    manifest: Record<string, unknown>;
    datasets: Record<string, unknown>;
  } | null> {
    if (!isTauriRuntime()) return null;
    try {
      return await tauriInvoke<{
        manifest: Record<string, unknown>;
        datasets: Record<string, unknown>;
      } | null>("load_game_data_package");
    } catch {
      return null;
    }
  },

  async gameDataDir(): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<string>("game_data_dir");
  },

  async updateStatus(): Promise<UpdateStatus | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<UpdateStatus>("update_status");
  },

  async updateCheck(): Promise<UpdateStatus | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<UpdateStatus>("update_check");
  },

  async updateDownload(): Promise<UpdateStatus | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<UpdateStatus>("update_download");
  },

  /** 应用已暂存的更新：辅助进程替换后重启，只有工具箱自己退出 */
  async updateRestart(): Promise<{ ok: boolean; message: string }> {
    if (!isTauriRuntime()) {
      return { ok: false, message: "仅桌面客户端可应用更新" };
    }
    return tauriInvoke<{ ok: boolean; message: string }>("update_restart");
  },

  async updateConfigure(
    feedUrl: string | null,
    publicKeyHex: string | null,
  ): Promise<{ ok: boolean; message: string }> {
    if (!isTauriRuntime()) {
      return { ok: false, message: "仅桌面客户端可配置更新源" };
    }
    return tauriInvoke<{ ok: boolean; message: string }>("update_configure", {
      feedUrl,
      publicKeyHex,
    });
  },

  /** 读取状态中心的内存快照，不触发 IO */
  async getGameState(): Promise<GameStateSnapshot | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<GameStateSnapshot>("get_game_state");
  },

  /** 主动要求 Rust 立刻探测一次（用户点「重新探测」时用） */
  async refreshGameState(): Promise<GameStateSnapshot | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<GameStateSnapshot>("refresh_game_state");
  },

  /** 把自定义客户端路径交给状态中心 */
  async setClientPath(path: string | null): Promise<void> {
    if (!isTauriRuntime()) return;
    await tauriInvoke<void>("set_client_path", { path: path || null });
  },

  /**
   * 订阅状态变化。返回取消订阅函数。
   * 调用方必须在组件卸载/窗口关闭时调用返回值，避免重复注册监听器。
   */
  async onGameState(handler: (snapshot: GameStateSnapshot) => void): Promise<() => void> {
    if (!isTauriRuntime()) return () => {};
    const { listen } = await import("@tauri-apps/api/event");
    const unlisten = await listen<GameStateSnapshot>("riftkit://game-state", (event) => {
      handler(event.payload);
    });
    return unlisten;
  },

  async getClientStatus(customPath?: string | null): Promise<ClientStatusSnapshot> {
    if (isTauriRuntime()) {
      return tauriInvoke<ClientStatusSnapshot>("get_client_status", { customPath: customPath ?? null });
    }
    // 非桌面环境不伪造任何客户端状态，一律如实返回“未识别”
    return {
      phase: "stopped",
      runtimeSource: "preview-sandbox",
      installPath: customPath || null,
      wegameDetected: false,
      summonerName: null,
      summonerTag: null,
    puuid: null,
      region: "未连接",
      patch: "-",
      rankedTier: null,
      rankedLp: null,
      sessionGeneration: 1,
      lastError: null,
      updatedAt: new Date().toISOString(),
    };
  },

  async getCachedMatches(puuid?: string | null, region?: string | null): Promise<MatchParticipantStats[]> {
    if (!isTauriRuntime()) return [];
    const matches = await tauriInvoke<MatchParticipantStats[]>("get_cached_matches", {
      puuid: puuid ?? null,
      region: region ?? null,
    });
    return matches.map(enrichMatch);
  },

  /** 实机拉取本人近期对局并写入本地 SQLite 缓存；返回本次落库条数 */
  async syncSelfMatches(): Promise<number> {
    if (!isTauriRuntime()) return 0;
    return tauriInvoke<number>("sync_self_matches");
  },

  async samplePerformance(): Promise<PerformanceSnapshot> {
    if (isTauriRuntime()) {
      return tauriInvoke<PerformanceSnapshot>("sample_performance");
    }
    return {
      sampledAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
      source: "需要桌面客户端才能采集 Windows 性能计数器",
      cpuUsagePct: 0,
      memoryUsedMb: 0,
      memoryTotalMb: 0,
      gameProcessCpuPct: null,
      gameProcessMemMb: null,
      shanghaoProcessMemMb: null,
      gpuName: "未采集",
      gpuTempC: null,
      cpuTempC: null,
      fpsEstimateNote: "网页环境不采集帧时间",
      networkAdapter: "未采集",
      gatewayPingMs: null,
      publicPingMs: null,
      jitterMs: null,
      packetLossPct: null,
      networkDisclaimer: "普通公网 ping 仅作本地连通参考，不等于腾讯国服真实游戏延迟。",
      gameModeEnabled: null,
      activePowerPlan: "未采集",
    };
  },

  async applyOptimization(target: string, targetValue: string, dryRun: boolean): Promise<OptimizationTransaction> {
    if (isTauriRuntime()) {
      return tauriInvoke<OptimizationTransaction>("apply_optimization", { target, targetValue, dryRun });
    }
    return {
      id: `tx-${Date.now()}`,
      target,
      originalValue: "",
      targetValue,
      appliedAt: new Date().toISOString(),
      restoreCondition: "",
      status: "failed",
      note: "需要桌面客户端才能读写系统电源方案；网页环境未做任何修改",
    };
  },

  async restoreOptimization(txId: string): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("restore_optimization", { txId });
    }
    return { ok: false, message: "仅桌面客户端可执行系统优化回滚" };
  },

  async saveAiApiKey(
    provider: string,
    apiKey: string,
    endpoint?: string | null,
  ): Promise<{ ok: boolean; masked: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; masked: string }>("save_ai_key_secure", {
        provider,
        apiKey,
        endpoint: endpoint ?? null,
      });
    }
    return { ok: false, masked: "" };
  },

  async getAiKeyStatus(provider: string): Promise<{ configured: boolean; masked: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ configured: boolean; masked: string }>("ai_key_status", { provider });
    }
    return { configured: false, masked: "" };
  },

  /** 调用用户自配的 OpenAI 兼容接口；未配置密钥时也可用于本地模型 */
  async analyzeMatchWithAi(
    endpoint: string,
    model: string,
    facts: string,
  ): Promise<{ ok: boolean; content?: string; message?: string }> {
    if (isTauriRuntime()) {
      try {
        const content = await tauriInvoke<string>("analyze_match_with_ai", { endpoint, model, facts });
        return { ok: true, content };
      } catch (err) {
        return { ok: false, message: String(err) };
      }
    }
    return { ok: false, message: "需要桌面客户端才能调用模型服务" };
  },

  /** 当前运行的可执行文件路径与文件时间，用于确认是否最新构建 */
  async getRuntimeInfo(): Promise<{ exePath: string; exeModifiedMs: number; appVersion: string } | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke<{ exePath: string; exeModifiedMs: number; appVersion: string }>("runtime_info");
  },

  async listConfigBackups(): Promise<ConfigBackupEntry[]> {
    if (!isTauriRuntime()) return [];
    return tauriInvoke<ConfigBackupEntry[]>("list_config_backups");
  },

  async createConfigBackup(
    label: string,
    customPath?: string | null,
  ): Promise<{ ok: boolean; entry?: ConfigBackupEntry; message?: string }> {
    if (!isTauriRuntime()) {
      return { ok: false, message: "需要桌面客户端才能读取本地客户端设置" };
    }
    try {
      const entry = await tauriInvoke<ConfigBackupEntry>("create_config_backup", {
        label,
        customPath: customPath ?? null,
      });
      return { ok: true, entry };
    } catch (err) {
      return { ok: false, message: String(err) };
    }
  },

  async restoreConfigBackup(
    backupId: string,
    customPath?: string | null,
  ): Promise<{ ok: boolean; message: string }> {
    if (!isTauriRuntime()) {
      return { ok: false, message: "需要桌面客户端才能恢复本地客户端设置" };
    }
    return tauriInvoke<{ ok: boolean; message: string }>("restore_config_backup", {
      backupId,
      customPath: customPath ?? null,
    });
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

  /** 从悬浮窗回到主界面：显示、取消最小化并聚焦主窗口 */
  async focusMainWindow(): Promise<void> {
    if (isTauriRuntime()) {
      await tauriInvoke("focus_main_window");
    }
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
      ok: false,
      message: "需要桌面客户端的独立悬浮窗；网页环境不支持",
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
    return { ok: false, message: "需要桌面客户端连接游戏后才能切换在线状态" };
  },

  async setLcuProfileBackground(skinId: number): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("set_lcu_profile_background", { skinId });
    }
    return { ok: false, message: "需要桌面客户端连接游戏后才能设置生涯背景" };
  },

  async getFriendsLiveStatus(): Promise<FriendLiveStatus[]> {
    if (isTauriRuntime()) {
      return tauriInvoke<FriendLiveStatus[]>("get_lcu_friends_live");
    }
    return [];
  },

  async getLiveLobbyScout(rankLookup = false): Promise<LobbySlotAnalysis[]> {
    if (isTauriRuntime()) {
      const slots = await tauriInvoke<LobbySlotAnalysis[]>("get_live_lobby_scout", { rankLookup });
      return slots.map(enrichSlot);
    }
    return [];
  },

  async lookupSummonerMatches(
    query: string,
    rankLookup = false,
  ): Promise<{ ok: boolean; message?: string; slot?: LobbySlotAnalysis }> {
    if (isTauriRuntime()) {
      const res = await tauriInvoke<{ ok: boolean; message?: string; slot?: LobbySlotAnalysis }>(
        "lookup_summoner_matches",
        { query, rankLookup },
      );
      if (res.ok && res.slot) {
        return { ok: true, slot: enrichSlot(res.slot) };
      }
      return res;
    }
    return { ok: false, message: "需要桌面客户端连接游戏后才能查询战绩" };
  },
  /** 自动化最近一次真实执行结果（用于解释为什么没有动作） */
  async automationDiagnostics(): Promise<{
    report: {
      at: string | null;
      phase: string;
      rulesActive: boolean;
      action: string | null;
      reason: string;
    };
    rules: {
      autoAccept: boolean;
      autoPick: boolean;
      autoBan: boolean;
      pickCandidates: number[];
      banCandidates: number[];
      autoChatEnabled: boolean;
      autoChatMessage: string;
    };
    phase: string;
    needAdmin: boolean;
    summonerName: string | null;
  } | null> {
    if (!isTauriRuntime()) return null;
    return tauriInvoke("automation_diagnostics");
  },

  async sendLcuLobbyChat(lines: string[]): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("send_lcu_lobby_chat", { lines });
    }
    return { ok: false, message: "需要桌面客户端且进入选人阶段才能发送聊天室消息" };
  },

  async applyLcuRunesAndSpells(payload: RuneSyncPayload): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("apply_lcu_runes_and_spells", { payload });
    }
    return { ok: false, message: "需要桌面客户端连接游戏后才能写入符文页" };
  },

  /** 仅同步 D/F 闪现与技能栏，不触碰符文页（符文数据不完整时的安全降级） */
  async applyLcuSpellsOnly(
    flashKey: "D" | "F",
    secondarySpellId = 14,
  ): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("apply_lcu_spells_only", {
        flashKey,
        secondarySpellId,
      });
    }
    return { ok: false, message: "需要桌面客户端且进入选人阶段才能同步闪现键位" };
  },

  async grabAramBenchChampion(championId: number): Promise<{ ok: boolean; message: string }> {
    if (isTauriRuntime()) {
      return tauriInvoke<{ ok: boolean; message: string }>("grab_aram_bench_champion", { championId });
    }
    return { ok: false, message: "仅实机大乱斗选人阶段支持自动换入替补席英雄" };
  },

  async syncAutomationRules(config: {
    autoAccept: boolean;
    autoChatEnabled: boolean;
    autoChatMessage: string;
    autoPick: boolean;
    autoBan: boolean;
    pickCandidates: number[];
    banCandidates: number[];
    aramWishlist: number[];
    aramAutoGrab: boolean;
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
    return { ok: false, message: "仅桌面客户端支持对局状态上报" };
  },
};
