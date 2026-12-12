/**
 * 海斗选人助手的纯计算层。
 *
 * 只做三件事：把公开数据按胜率排序、把本地英雄库的平衡调整转成可读文本、
 * 从已缓存的真实对局里算近期战绩。所有「没有数据」的情况都明确返回空值，
 * 不编造胜率或战绩。
 */
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { getHaidouHeroRank } from "@/data/haidouData";
import type { DraftChampionCard } from "@/services/bridge";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { MatchParticipantStats } from "@/types/domain";

interface RecentForm {
  wins: number;
  losses: number;
  text: string;
  winRate: number | null;
}

const EMPTY_FORM: RecentForm = {
  wins: 0,
  losses: 0,
  text: "近 5 场暂无记录",
  winRate: null,
};

/** 把 100 为基线的百分比写成「输出 +8% / 承伤 -5%」这种短标签 */
function signedPct(value: number, label: string): string | null {
  if (!Number.isFinite(value)) return null;
  const delta = Math.round(value - 100);
  if (delta === 0) return null;
  return `${label} ${delta > 0 ? "+" : ""}${delta}%`;
}

/** 海斗/大乱斗专属平衡调整，来自本地英雄库，不是推算的胜率 */
export function formatBalanceAdjustment(championId: number): string {
  const meta = CHAMPIONS_DB.find((c) => c.id === championId);
  if (!meta) return "";
  const m = meta.aramModifier;
  return [
    signedPct(m.damageDealtPct, "输出"),
    signedPct(m.damageTakenPct, "承伤"),
    m.healingPct === undefined ? null : signedPct(m.healingPct, "治疗"),
    m.shieldPct === undefined ? null : signedPct(m.shieldPct, "护盾"),
    m.abilityHaste === undefined ? null : signedPct(m.abilityHaste, "急速"),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" · ");
}

/** 候选卡按海斗胜率从高到低排；没有公开数据的英雄排在最后 */
export function sortDraftCandidates(cards: DraftChampionCard[]): DraftChampionCard[] {
  return [...cards].sort((a, b) => {
    const ar = getHaidouRankValue(a.championId);
    const br = getHaidouRankValue(b.championId);
    if (ar === null && br === null) return a.championId - b.championId;
    if (ar === null) return 1;
    if (br === null) return -1;
    return br - ar;
  });
}

function getHaidouRankValue(championId: number): number | null {
  if (championId <= 0) return null;
  return getHaidouHeroRank(championId)?.winRate ?? null;
}

/** 推荐首选：候选卡里海斗胜率最高的英雄，没有任何公开数据时保持空 */
export function recommendDraftPick(cards: DraftChampionCard[]): number | null {
  const sorted = sortDraftCandidates(cards);
  const first = sorted[0];
  if (!first || getHaidouRankValue(first.championId) === null) return null;
  return first.championId;
}

/** 最近 N 场的胜负；输入按时间从新到旧 */
export function recentFormFromMatches(matches: MatchParticipantStats[], limit = 5): RecentForm {
  const recent = matches.slice(0, Math.max(1, limit));
  if (recent.length === 0) return { ...EMPTY_FORM };
  const wins = recent.filter((m) => m.win).length;
  const losses = recent.length - wins;
  return {
    wins,
    losses,
    text: `近 ${recent.length} 场 ${wins}胜${losses}负`,
    winRate: Number(((wins / recent.length) * 100).toFixed(0)),
  };
}

function findLobbySlot(card: DraftChampionCard, slots: LobbySlotAnalysis[]): LobbySlotAnalysis | null {
  if (card.puuid) {
    const byPuuid = slots.find((s) => s.puuid && s.puuid === card.puuid);
    if (byPuuid) return byPuuid;
  }
  if (card.displayName) {
    const name = card.displayName.toLowerCase();
    const byName = slots.find((s) => s.displayName.toLowerCase() === name);
    if (byName) return byName;
  }
  if (card.championId > 0) {
    return slots.find((s) => s.championId === card.championId) ?? null;
  }
  return null;
}

/**
 * 队友栏：优先用该召唤师在选人快照里的真实近期对局。
 * 备战席：LCU 只给英雄 id，没有玩家信息；用本人缓存里该英雄的近期对局，
 * 这样展示的仍然是本地真实缓存，而不是编造的"近期战绩"。
 */
export function recentFormForDraftCard(
  card: DraftChampionCard,
  lobbySlots: LobbySlotAnalysis[],
  selfMatches: MatchParticipantStats[],
): RecentForm {
  const slot = findLobbySlot(card, lobbySlots);
  if (slot && slot.matches.length > 0) {
    return recentFormFromMatches([...slot.matches].sort((a, b) => b.playedAt.localeCompare(a.playedAt)));
  }
  if (card.championId > 0) {
    const byChampion = selfMatches.filter((m) => m.championId === card.championId);
    if (byChampion.length > 0) {
      return recentFormFromMatches(
        [...byChampion].sort((a, b) => b.playedAt.localeCompare(a.playedAt)),
      );
    }
  }
  return { ...EMPTY_FORM };
}
