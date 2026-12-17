import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { selectQueueMatches } from "@/features/scoring/engine";
import type { HorseTierRule, MatchParticipantStats } from "@/types/domain";
import type { LobbySlotAnalysis } from "./types";

export interface ComputedScoutSlot {
  slot: LobbySlotAnalysis;
  agg: {
    calculation?: { sum: number; weight: number };
    wins?: number;
    avgScore: number;
    adjustedScore: number;
    winRate: number;
    kdaRatio: number;
    power: number;
    sampleCount: number;
    validCount: number;
    confidence: number;
    tier: HorseTierRule;
    streak: { type: "win" | "loss" | "none"; count: number };
  };
}

export type LobbyReportPresetId = "standard" | "detail" | "custom";

export type LobbyReportBlockId = "floor" | "role" | "score" | "tier" | "winRate" | "kda";

export const DEFAULT_REPORT_BLOCK_ORDER: readonly LobbyReportBlockId[] = [
  "floor",
  "role",
  "score",
  "tier",
  "winRate",
  "kda",
];

const VALID_BLOCK_IDS = new Set<LobbyReportBlockId>(DEFAULT_REPORT_BLOCK_ORDER);

export interface LobbyReportFormatConfig {
  preset: LobbyReportPresetId;
  showRole: boolean;
  scoreMode: "full" | "short" | "off";
  tierMode: "icon" | "text" | "off";
  winRateMode: "decimal" | "int" | "off";
  kdaMode: "label" | "short" | "off";
  separator: "｜" | "·" | " ";
  /** 自定义拼图顺序（缺省时按默认顺序与开关状态推导） */
  blockOrder?: LobbyReportBlockId[];
}

export const LOBBY_REPORT_PRESETS: Array<{
  id: Exclude<LobbyReportPresetId, "custom">;
  label: string;
  badge?: string;
  config: Omit<LobbyReportFormatConfig, "preset">;
}> = [
  {
    id: "standard",
    label: "极简单行",
    badge: "默认",
    config: {
      showRole: true,
      scoreMode: "full",
      tierMode: "text",
      winRateMode: "int",
      kdaMode: "label",
      separator: "｜",
    },
  },
  {
    id: "detail",
    label: "双行战绩",
    config: {
      showRole: true,
      scoreMode: "full",
      tierMode: "text",
      winRateMode: "int",
      kdaMode: "label",
      separator: "｜",
    },
  },
];

export const DEFAULT_LOBBY_REPORT_FORMAT: LobbyReportFormatConfig = {
  preset: "standard",
  ...LOBBY_REPORT_PRESETS[0].config,
};

function resolveCustomBlockOrder(raw: Partial<LobbyReportFormatConfig>): LobbyReportBlockId[] {
  const seen = new Set<LobbyReportBlockId>();
  const normalized: LobbyReportBlockId[] = [];
  if (Array.isArray(raw.blockOrder)) {
    for (const id of raw.blockOrder) {
      if (VALID_BLOCK_IDS.has(id) && !seen.has(id)) {
        seen.add(id);
        normalized.push(id);
      }
    }
  }
  if (normalized.length > 0) {
    return normalized;
  }
  const derived: LobbyReportBlockId[] = ["floor"];
  if (raw.showRole ?? true) derived.push("role");
  if ((raw.scoreMode ?? "full") !== "off") derived.push("score");
  if ((raw.tierMode ?? "text") !== "off") derived.push("tier");
  if ((raw.winRateMode ?? "int") !== "off") derived.push("winRate");
  if ((raw.kdaMode ?? "label") !== "off") derived.push("kda");
  return derived;
}

export function resolveEffectiveReportFormat(
  raw?: Partial<LobbyReportFormatConfig> | null,
): LobbyReportFormatConfig {
  if (!raw) {
    return {
      ...DEFAULT_LOBBY_REPORT_FORMAT,
      blockOrder: getPresetBlockOrder(DEFAULT_LOBBY_REPORT_FORMAT),
    };
  }
  const rawPreset = raw.preset as string | undefined;
  const preset =
    rawPreset === "compact" || rawPreset === "minimal" || rawPreset === "kda" || !rawPreset
      ? "detail"
      : rawPreset;
  if (preset !== "custom") {
    const found = LOBBY_REPORT_PRESETS.find((p) => p.id === preset);
    if (found) {
      return {
        preset: found.id,
        ...found.config,
        blockOrder: getPresetBlockOrder(found.config),
      };
    }
  }
  const blockOrder = resolveCustomBlockOrder(raw);
  return {
    preset: "custom",
    showRole: raw.blockOrder ? blockOrder.includes("role") : (raw.showRole ?? true),
    scoreMode: raw.blockOrder && !blockOrder.includes("score") ? "off" : (raw.scoreMode ?? "full"),
    tierMode: raw.blockOrder && !blockOrder.includes("tier") ? "off" : (raw.tierMode ?? "text"),
    winRateMode: raw.blockOrder && !blockOrder.includes("winRate") ? "off" : (raw.winRateMode ?? "int"),
    kdaMode: raw.blockOrder && !blockOrder.includes("kda") ? "off" : (raw.kdaMode ?? "label"),
    separator: raw.separator ?? "｜",
    blockOrder,
  };
}

function getPresetBlockOrder(cfg: Omit<LobbyReportFormatConfig, "preset">): LobbyReportBlockId[] {
  const order: LobbyReportBlockId[] = ["floor"];
  if (cfg.showRole) order.push("role");
  if (cfg.scoreMode !== "off") order.push("score");
  if (cfg.tierMode !== "off") order.push("tier");
  if (cfg.winRateMode !== "off") order.push("winRate");
  if (cfg.kdaMode !== "off") order.push("kda");
  return order;
}

export function reportFormatLabel(raw?: Partial<LobbyReportFormatConfig> | null): string {
  const eff = resolveEffectiveReportFormat(raw);
  if (eff.preset === "custom") return "自定义";
  return LOBBY_REPORT_PRESETS.find((p) => p.id === eff.preset)?.label ?? "极简单行";
}

const ROLE_LABEL: Record<string, string> = {
  TOP: "上单",
  JUNGLE: "打野",
  MID: "中单",
  ADC: "下路",
  SUPPORT: "辅助",
  MIDDLE: "中单",
  BOTTOM: "下路",
  UTILITY: "辅助",
};

export function estimateDisplayUnits(line: string): number {
  let units = 0;
  for (const ch of line) {
    units += ch.charCodeAt(0) > 127 ? 2 : 1;
  }
  return units;
}

function buildRecentMatchDetailLine(
  matches: MatchParticipantStats[],
  streak?: { type: "win" | "loss" | "none"; count: number },
): string {
  const valid = matches.filter((m) => {
    const minSec = m.mode === "arena" ? 180 : m.mode === "aram" || m.mode === "aram_hex" || m.mode === "urf" ? 240 : 300;
    return m.durationSec >= minSec;
  });
  if (valid.length === 0) return "";
  const prefix =
    streak && streak.type === "win" && streak.count >= 3
      ? `🔥${streak.count}连胜`
      : streak && streak.type === "loss" && streak.count >= 3
        ? `💔${streak.count}连败`
        : "近期";
  let line = prefix;
  let added = 0;
  for (const m of valid.slice(0, 5)) {
    const token = `${m.kills}/${m.deaths}/${m.assists}${m.win ? "胜" : "负"}`;
    const candidate = `${line} ${token}`;
    if (added > 0 && estimateDisplayUnits(candidate) > 38) {
      break;
    }
    line = candidate;
    added++;
  }
  return line.replace(/[\r\n]/g, "");
}

interface LobbyCompTip {
  tone: "warning" | "ok";
  summary: string;
  chatLine: string;
}

/**
 * 选人阶段实况阵容分析（供悬浮窗展示，由玩家按需手动点击发送进队伍聊天）。
 * 只基于已亮出/锁定的英雄，至少 3 名队友选定后才给出明确判断。
 */
export function buildLobbyCompTip(allySlots: LobbySlotAnalysis[]): LobbyCompTip | null {
  const picked = allySlots.filter((s) => s.championId > 0);
  if (picked.length < 3) return null;

  let ad = 0;
  let ap = 0;
  let mixed = 0;
  let frontline = 0;
  for (const slot of picked) {
    const meta = CHAMPIONS_DB.find((c) => c.id === slot.championId);
    const dmg = meta?.damageType ?? slot.damageType;
    if (dmg === "AD") ad++;
    else if (dmg === "AP") ap++;
    else mixed++;
    if (meta && (meta.archetype === "tank" || meta.archetype === "fighter")) {
      frontline++;
    }
  }

  const warnings: string[] = [];
  if (ad >= 3 && ap === 0 && mixed === 0) {
    warnings.push(`已有 ${ad} 个 AD · 缺法术伤害`);
  } else if (ap >= 3 && ad === 0 && mixed === 0) {
    warnings.push(`已有 ${ap} 个 AP · 缺物理伤害`);
  }
  if (picked.length >= 4 && frontline === 0) {
    warnings.push("缺少前排开团");
  }

  if (warnings.length > 0) {
    const summary = warnings.join(" · ");
    return {
      tone: "warning",
      summary,
      chatLine: `【RiftKit｜阵容提示】${summary.replace(/ · /g, "，")}，看情况补一手`,
    };
  }
  if (picked.length >= 4) {
    return {
      tone: "ok",
      summary: "阵容伤害与前排较为均衡",
      chatLine: "【RiftKit｜阵容提示】当前阵容伤害与前排比较均衡，稳扎稳打即可",
    };
  }
  return null;
}

/**
 * 上号·峡谷工具箱 选人聊天简报排版。
 * 遵守 docs/COMPLIANCE.md：仅输出勾选档位的中性战绩摘要，不发送攻击性/违规信息。
 * 固定首行标题由系统统一生成，不允许自定义去掉或更改。
 */
export function buildTidyLobbyReport(
  items: ComputedScoutSlot[],
  options: {
    allowedTierIds: Set<string>;
    includeSelf: boolean;
    teamScope?: "blue" | "red" | "all";
    format?: Partial<LobbyReportFormatConfig> | null;
    queueId?: number | null;
  },
): string[] {
  const scope = options.teamScope ?? "blue";
  const filtered = items
    .filter((item) => {
      if (scope !== "all" && item.slot.team !== scope) return false;
      if (item.slot.isAnonymous || item.agg.validCount === 0) return false;
      if (!options.includeSelf && item.slot.isSelf) return false;
      return options.allowedTierIds.has(item.agg.tier.id);
    })
    .sort((a, b) => a.slot.floorIndex - b.slot.floorIndex);

  if (filtered.length === 0) return [];

  const fmt = resolveEffectiveReportFormat(options.format);
  // 固定精简首行品牌头（带方括号边框），不对外暴露后台统计场次数
  const header = "【RiftKit｜峡谷工具箱】";

  const sep = fmt.separator === "·" ? "·" : fmt.separator === " " ? " " : "｜";

  const lines = filtered.map((item) => {
    const floorPart = item.slot.floorIndex + "楼";
    const rolePart = fmt.showRole ? ROLE_LABEL[item.slot.roleLabel] ?? "" : "";
    const tagIcon =
      item.agg.tier.id === "tongtian"
        ? "★"
        : item.agg.tier.id === "xiaodai"
          ? "◆"
          : item.agg.tier.id === "shang"
            ? "▲"
            : item.agg.tier.id === "zhong"
              ? "●"
              : "▽";
    // 限制总宽度，清除控制字符/换行，不让自定义长标签进入聊天
    const tierText = Array.from(item.agg.tier.label.replace(/[\s\p{C}]/gu, ""))
      .slice(0, 3)
      .join("");
    const tierPart =
      fmt.tierMode === "off"
        ? ""
        : fmt.tierMode === "icon"
          ? tagIcon + tierText
          : tierText;
    const scorePart =
      fmt.scoreMode === "off"
        ? ""
        : fmt.scoreMode === "full"
          ? "战力 " + item.agg.power
          : String(item.agg.power);
    const wrPart =
      fmt.winRateMode === "off"
        ? ""
        : fmt.winRateMode === "decimal"
          ? item.agg.winRate.toFixed(1) + "%"
          : Math.round(item.agg.winRate) + "%";
    const kdaRaw = item.agg.kdaRatio > 99.9 ? "99+" : item.agg.kdaRatio.toFixed(1);
    const kdaPart =
      fmt.kdaMode === "off" ? "" : fmt.kdaMode === "label" ? "KD " + kdaRaw : kdaRaw;

    const textByBlock: Record<LobbyReportBlockId, string> = {
      floor: floorPart,
      role: rolePart,
      score: scorePart,
      tier: tierPart,
      winRate: wrPart,
      kda: kdaPart,
    };

    const order = fmt.blockOrder ?? [...DEFAULT_REPORT_BLOCK_ORDER];
    const activeBlocks = order
      .map((id) => ({ id, text: textByBlock[id] }))
      .filter((entry) => Boolean(entry.text));

    // 保底至少带战力数字，避免把所有信息块都移除后只剩干瘪楼层
    const hasMetric = activeBlocks.some((b) => b.id !== "floor" && b.id !== "role");
    if (!hasMetric) {
      activeBlocks.push({ id: "score", text: String(item.agg.power) });
    }

    let line = "";
    for (let i = 0; i < activeBlocks.length; i++) {
      const cur = activeBlocks[i];
      if (i === 0) {
        line = cur.text;
        continue;
      }
      const prev = activeBlocks[i - 1];
      let connector = sep;
      if (prev.id === "floor" && cur.id === "role") {
        connector = " ";
      } else if (prev.id === "score" && cur.id === "tier") {
        connector = fmt.tierMode === "icon" ? "" : " ";
      }
      line += connector + cur.text;
    }

    const overview = line.replace(/[\r\n]/g, "");
    if (fmt.preset === "detail") {
      const scoped = selectQueueMatches(item.slot.matches, options.queueId);
      const recentLine = buildRecentMatchDetailLine(scoped, item.agg.streak);
      return recentLine ? [overview, recentLine] : [overview];
    }
    return [overview];
  });

  return [header, ...lines.flat()];
}
