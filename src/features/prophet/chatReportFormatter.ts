import type { HorseTierRule } from "@/types/domain";
import type { LobbySlotAnalysis } from "./types";

export interface ComputedScoutSlot {
  slot: LobbySlotAnalysis;
  agg: {
    avgScore: number;
    adjustedScore: number;
    winRate: number;
    avgKda: string;
    sampleCount: number;
    validCount: number;
    confidence: number;
    tier: HorseTierRule;
    streak: { type: "win" | "loss" | "none"; count: number };
  };
}

/**
 * 上号·峡谷工具箱 独有整齐选人聊天简报排版（参考 Camille/Sona 清晰竖列格式，零依赖 Pengu Loader）
 * 遵守 docs/COMPLIANCE.md：仅输出勾选档位的中性战绩摘要，不发送攻击性/违规信息。
 */
export function buildTidyLobbyReport(
  items: ComputedScoutSlot[],
  options: {
    allowedTierIds: Set<string>;
    includeSelf: boolean;
    teamScope?: "blue" | "red" | "all";
    titlePrefix?: string;
  },
): string[] {
  const scope = options.teamScope ?? "blue";
  const filtered = items
    .filter((item) => {
      if (scope !== "all" && item.slot.team !== scope) return false;
      if (item.slot.isAnonymous || item.agg.sampleCount === 0) return false;
      if (!options.includeSelf && item.slot.isSelf) return false;
      return options.allowedTierIds.has(item.agg.tier.id);
    })
    .sort((a, b) => a.slot.floorIndex - b.slot.floorIndex);

  if (filtered.length === 0) return [];

  const header =
    options.titlePrefix ??
    `[RiftKit · ${scope === "red" ? "敌方情报" : "我方战力"}速览（近 ${filtered[0]?.agg.validCount ?? 0}+ 场）]`;

  const ROLE_LABEL: Record<string, string> = {
    TOP: "上单",
    JUNGLE: "打野",
    MID: "中单",
    ADC: "下路",
    SUPPORT: "辅助",
  };

  const lines = filtered.map((item) => {
    const kdaCompact = item.agg.avgKda.replace(/\s*\/\s*/g, "/");
    const role = ROLE_LABEL[item.slot.roleLabel] ?? item.slot.roleLabel;
    const premade = item.slot.duoGroup ? ` · ${item.slot.duoGroup}` : "";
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
    return `${item.slot.floorIndex}楼｜${role}｜${tagIcon} ${item.agg.tier.label}｜${item.slot.championName}｜胜率 ${item.agg.winRate}%｜KDA ${kdaCompact}｜评分 ${item.agg.adjustedScore}${premade}`;
  });

  return [header, ...lines];
}
