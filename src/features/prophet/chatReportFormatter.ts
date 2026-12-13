import type { HorseTierRule } from "@/types/domain";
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

  const count = filtered[0].agg.validCount;
  const mixed = filtered.some(item => item.agg.validCount !== count);
  const header = mixed ? "RiftKit｜近期综合" : "RiftKit｜近" + count + "场综合";

  const ROLE_LABEL: Record<string, string> = {
    TOP: "上单",
    JUNGLE: "打野",
    MID: "中单",
    ADC: "下路",
    SUPPORT: "辅助",
    MIDDLE: "中单", BOTTOM: "下路", UTILITY: "辅助",
  };

  const lines = filtered.map((item) => {
    const floor = item.slot.floorIndex + "楼";
    const lane = ROLE_LABEL[item.slot.roleLabel];
    const label = lane ? floor + " " + lane : floor;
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
    // 限制总宽度，不让自定义长标签和换行进入聊天。用单字符档位符号区分各行。
    const tier = Array.from(item.agg.tier.label.replace(/[\s\p{C}]/gu, "")).slice(0,3).join("");
    const kda = item.agg.kdaRatio > 99.9 ? "99+" : item.agg.kdaRatio.toFixed(1);
    return label + "｜战力 " + item.agg.power + tagIcon + tier + "｜" + item.agg.winRate.toFixed(1) + "%｜KDA " + kda;
  });

  return [header, ...lines];
}
