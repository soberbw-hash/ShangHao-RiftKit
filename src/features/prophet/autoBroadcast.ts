import { aggregatePlayerScore } from "@/features/scoring/engine";
import type { HorseTierRule } from "@/types/domain";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "./chatReportFormatter";
import type { LobbySlotAnalysis } from "./types";

/**
 * 自动播报内容：当前对局所有人的「位置 / 档位 / 英雄 / 胜率 / KDA / 评分」。
 *
 * 与手动「发送队内」不同：自动播报不做档位筛选，队友与对手里有数据的都会列出来，
 * 否则会出现「开了自动播报却什么都没发」。
 */
export function buildAutoBroadcastLines(
  slots: LobbySlotAnalysis[],
  options: { horseTiers: HorseTierRule[]; includeSelf: boolean; includeSlotChampion?: boolean },
): string[] {
  if (slots.length === 0) return [];

  const items: ComputedScoutSlot[] = slots.map((slot) => ({
    slot,
    agg: aggregatePlayerScore(slot.matches, options.horseTiers),
  }));

  const selfTeam = slots.find((s) => s.isSelf)?.team;
  const teamScope = selfTeam === "red" ? "red" : "blue";

  return buildTidyLobbyReport(items, {
    // 自动播报不做档位裁剪：低分也是一条真实信息，漏人反而让人以为功能坏了
    allowedTierIds: new Set(options.horseTiers.map((t) => t.id)),
    includeSelf: options.includeSelf,
    includeSlotChampion: options.includeSlotChampion,
    teamScope,
    titlePrefix: `[峡谷工具箱 · 我方战力速览]`,
  });
}
