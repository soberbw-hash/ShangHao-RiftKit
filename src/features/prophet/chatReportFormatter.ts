import type { HorseTierRule } from "@/types/domain";
import type { LobbySlotAnalysis } from "./types";

export interface ComputedScoutSlot {
  slot: LobbySlotAnalysis;
  agg: {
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

/**
 * 上号·峡谷工具箱 独有整齐选人聊天简报排版（参考 Camille/Sona 清晰竖列格式，零依赖 Pengu Loader）
 * 遵守 docs/COMPLIANCE.md：仅输出勾选档位的中性战绩摘要，不发送攻击性/违规信息。
 */
export function buildTidyLobbyReport(
  items: ComputedScoutSlot[],
  options: {
    allowedTierIds: Set<string>;
    includeSelf: boolean;
    /** 是否在本行带上本局英雄名（默认不带，避免与「近 N 场综合」混淆） */
    includeSlotChampion?: boolean;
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

  // 样本量取「有效场次」的中位数：各人场次不同，用中位数比用某一个人的更不容易误导
  const counts = filtered.map((i) => i.agg.validCount).sort((a, b) => a - b);
  const medianCount = counts[Math.floor(counts.length / 2)] ?? 0;
  // 无论调用方给不给标题，都要说清口径：这是「近 N 场综合」，不是某个英雄的专属数据
  const base = options.titlePrefix ?? `[RiftKit · ${scope === "red" ? "敌方情报" : "我方战力"}速览]`;
  const header = `${base.replace(/\]$/, "")}｜近 ${medianCount} 场综合]`;

  const ROLE_LABEL: Record<string, string> = {
    TOP: "上单",
    JUNGLE: "打野",
    MID: "中单",
    ADC: "下路",
    SUPPORT: "辅助",
  };

  const lines = filtered.map((item) => {
    const role = ROLE_LABEL[item.slot.roleLabel] ?? item.slot.roleLabel;
    const premade = item.slot.duoGroup ? ` ${item.slot.duoGroup}` : "";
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
    const champ = options.includeSlotChampion ? ` ${item.slot.championName}` : "";
    // 只放「这个人最近怎么样」，默认不放本局英雄。
    // 之前是「2楼 打野 盲僧｜胜率 62%」，英雄名紧挨着数据，谁都会读成
    // 「盲僧的胜率」——而实际是近 N 场综合。英雄属于选人界面，不属于这份战报。
    return `${item.slot.floorIndex}楼 ${role}${champ}｜战力 ${item.agg.power} ${tagIcon}${item.agg.tier.label}｜胜率 ${item.agg.winRate}%｜KDA ${item.agg.kdaRatio.toFixed(1)}${premade}`;
  });

  return [header, ...lines];
}
