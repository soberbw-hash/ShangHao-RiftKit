import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import type { HorseTierRule } from "@/types/domain";
import {
  buildTidyLobbyReport,
  type ComputedScoutSlot,
  type LobbyReportFormatConfig,
} from "./chatReportFormatter";
import type { LobbySlotAnalysis } from "./types";

/** 只汇总己方公开、有效且符合档位设置的近期战绩（优先按当前队列隔离战绩池）。 */
export function buildAutoBroadcastLines(
  slots: LobbySlotAnalysis[],
  options: {
    horseTiers: HorseTierRule[];
    includeSelf: boolean;
    sendTierIds?: string[];
    format?: Partial<LobbyReportFormatConfig> | null;
    queueId?: number | null;
  },
): string[] {
  if (slots.length === 0) return [];

  const items: ComputedScoutSlot[] = slots.map((slot) => ({
    slot,
    agg: aggregateScoutScore(
      selectQueueMatches(slot.matches, options.queueId),
      options.horseTiers,
    ),
  }));

  const selfTeam = slots.find((s) => s.isSelf)?.team;
  const teamScope = selfTeam === "red" ? "red" : "blue";

  return buildTidyLobbyReport(items, {
    allowedTierIds: new Set(options.sendTierIds ?? options.horseTiers.map((t) => t.id)),
    includeSelf: options.includeSelf,
    teamScope,
    format: options.format,
    queueId: options.queueId,
  });
}
