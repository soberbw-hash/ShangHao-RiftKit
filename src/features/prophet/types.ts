import type { LaneRole, MatchParticipantStats } from "@/types/domain";

export interface LobbySlotAnalysis {
  slotId: string;
  floorIndex: number;
  team: "blue" | "red";
  puuid?: string;
  displayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  isShangHaoMate?: boolean;
  duoGroup?: string;
  championId: number;
  championName: string;
  roleLabel: LaneRole | string;
  rankTier: string;
  damageType: "AD" | "AP" | "MIXED";
  summonerSpells?: [number, number];
  keystoneRune?: number;
  matches: MatchParticipantStats[];
  noDataReason?: string;
}
