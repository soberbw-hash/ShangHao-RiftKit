import { aggregateScoutScore } from "@/features/scoring/engine";
import type { HorseTierRule } from "@/types/domain";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "./chatReportFormatter";
import type { LobbySlotAnalysis } from "./types";

/** 只汇总己方公开、有效且符合档位设置的近期战绩。 */
export function buildAutoBroadcastLines(
  slots: LobbySlotAnalysis[],
  options: { horseTiers: HorseTierRule[]; includeSelf: boolean; sendTierIds?: string[] },
): string[] {
  if (slots.length === 0) return [];

  const items: ComputedScoutSlot[] = slots.map((slot) => ({
    slot,
    agg: aggregateScoutScore(slot.matches, options.horseTiers),
  }));

  const selfTeam = slots.find((s) => s.isSelf)?.team;
  const teamScope = selfTeam === "red" ? "red" : "blue";

  return buildTidyLobbyReport(items, {
    allowedTierIds: new Set(options.sendTierIds ?? options.horseTiers.map((t) => t.id)),
    includeSelf: options.includeSelf,
    teamScope,
  });
}
