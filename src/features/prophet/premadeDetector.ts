import type { LobbySlotAnalysis } from "@/features/prophet/types";

export interface PremadeDetectionInput {
  slotId: string;
  displayName: string;
  team: "blue" | "red";
  recentCoPlayers?: string[];
  existingGroup?: string;
}

const GROUP_LABELS = ["双排 A", "双排 B", "开黑 C", "车队 D"];

/**
 * 识别疑似开黑小队与上号语音房车队成员
 */
export function detectPremadeGroups(
  slots: PremadeDetectionInput[],
  shangHaoMemberNames: string[] = [],
): Map<string, { duoGroup?: string; isShangHaoMate: boolean }> {
  const hostSet = new Set(shangHaoMemberNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const result = new Map<string, { duoGroup?: string; isShangHaoMate: boolean }>();

  const teamBuckets: Record<"blue" | "red", PremadeDetectionInput[]> = {
    blue: slots.filter((s) => s.team === "blue"),
    red: slots.filter((s) => s.team === "red"),
  };

  let groupIdx = 0;
  for (const teamSlots of [teamBuckets.blue, teamBuckets.red]) {
    const assigned = new Set<string>();
    for (let i = 0; i < teamSlots.length; i++) {
      const a = teamSlots[i];
      if (assigned.has(a.slotId)) continue;
      if (a.existingGroup) {
        result.set(a.slotId, {
          duoGroup: a.existingGroup,
          isShangHaoMate: hostSet.has(a.displayName.split("#")[0].toLowerCase()) || hostSet.has(a.displayName.toLowerCase()),
        });
        continue;
      }
      const peers = new Set((a.recentCoPlayers ?? []).map((x) => x.toLowerCase()));
      const cluster = [a];
      for (let j = i + 1; j < teamSlots.length; j++) {
        const b = teamSlots[j];
        if (assigned.has(b.slotId)) continue;
        const bName = b.displayName.toLowerCase();
        const bPeers = new Set((b.recentCoPlayers ?? []).map((x) => x.toLowerCase()));
        if (peers.has(bName) || bPeers.has(a.displayName.toLowerCase())) {
          cluster.push(b);
        }
      }
      if (cluster.length >= 2) {
        const label = cluster.length >= 3 ? `车队 ${String.fromCharCode(65 + groupIdx)}` : GROUP_LABELS[groupIdx % GROUP_LABELS.length];
        groupIdx++;
        for (const member of cluster) {
          assigned.add(member.slotId);
          result.set(member.slotId, {
            duoGroup: label,
            isShangHaoMate: hostSet.has(member.displayName.split("#")[0].toLowerCase()) || hostSet.has(member.displayName.toLowerCase()),
          });
        }
      } else {
        result.set(a.slotId, {
          duoGroup: undefined,
          isShangHaoMate: hostSet.has(a.displayName.split("#")[0].toLowerCase()) || hostSet.has(a.displayName.toLowerCase()),
        });
      }
    }
  }

  return result;
}

export function applyPremadeAnnotations(
  slots: LobbySlotAnalysis[],
  shangHaoMemberNames: string[] = [],
): LobbySlotAnalysis[] {
  const detected = detectPremadeGroups(
    slots.map((s) => ({
      slotId: s.slotId,
      displayName: s.displayName,
      team: s.team,
      existingGroup: s.duoGroup,
    })),
    shangHaoMemberNames,
  );
  return slots.map((s) => {
    const info = detected.get(s.slotId);
    if (!info) return s;
    return {
      ...s,
      duoGroup: info.duoGroup ?? s.duoGroup,
      isShangHaoMate: info.isShangHaoMate || s.isShangHaoMate,
    };
  });
}
