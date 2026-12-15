import { aggregateScoutScore } from "@/features/scoring/engine";
import { ShieldAlert, ShieldCheck, Star } from "lucide-react";
import { roleShort } from "@/data/roleLabels";
import { ChampionAvatar, RankCrestBadge, SpellRuneCluster } from "@/components/LoLAssets";
import type { ComputedScoutSlot } from "./chatReportFormatter";
import { getPremadeStyle, PremadeBadge } from "./PremadeBadge";

export interface PlayerNoteEntry {
  alias: string;
  tags: string[];
  pinned: boolean;
}

function buildShortTags(
  item: ComputedScoutSlot,
  note?: PlayerNoteEntry,
): Array<{ label: string; tone: "success" | "warning" | "danger" | "blue" }> {
  const tags: Array<{ label: string; tone: "success" | "warning" | "danger" | "blue" }> = [];
  if (note) {
    if (note.tags.includes("避坑")) tags.push({ label: `避坑 · ${note.alias}`, tone: "danger" });
    else if (note.tags.includes("大腿")) tags.push({ label: `大腿 · ${note.alias}`, tone: "success" });
    else tags.push({ label: note.alias, tone: "blue" });
  }
  const { streak, winRate, sampleCount } = item.agg;
  if (streak.type === "win" && streak.count >= 2) {
    tags.push({ label: `${streak.count}连胜`, tone: "success" });
  } else if (streak.type === "loss" && streak.count >= 2) {
    tags.push({ label: `${streak.count}连败`, tone: "warning" });
  }
  if (sampleCount >= 3 && winRate >= 65) {
    tags.push({ label: `近期胜率 ${winRate}%`, tone: "blue" });
  }
  return tags.slice(0, 3);
}


export const PlayerScoutCard = ({
  item,
  note,
  selected,
  onSelect,
}: {
  item: ComputedScoutSlot;
  note?: PlayerNoteEntry;
  selected: boolean;
  onSelect: () => void;
}) => {
  const { slot, agg } = item;
  const personal = aggregateScoutScore(slot.isAnonymous ? [] : slot.matches.filter(m=>m.championId===slot.championId));
  const premadeStyle = getPremadeStyle(slot.duoGroup);
  const shortTags = buildShortTags(item, note);
  const hasAvoidNote = Boolean(note?.tags.includes("避坑"));
  const hasAceNote = Boolean(note?.tags.includes("大腿"));


  const shortRole = roleShort(slot.roleLabel);

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      title="查看个人详细战绩"
      onClick={onSelect}
      className={`group relative flex h-[82px] w-full flex-col justify-between gap-1.5 overflow-hidden rounded-[10px] px-3 py-2.5 text-left transition-colors ${
        selected
          ? "bg-[var(--sg-blue-soft)] ring-1 ring-[var(--sg-blue)]/45"
          : "bg-[var(--sg-fill-2)] hover:bg-[var(--sg-row-hover)]"
      }`}
    >
      {/* 开黑同车左侧高亮竖条 */}
      {premadeStyle ? (
        <span className={`absolute inset-y-1.5 left-0 w-[3px] rounded-r ${premadeStyle.bar}`} />
      ) : null}

      <div className="grid grid-cols-[auto_minmax(0,1fr)_84px_162px] items-center gap-2">
        {/* 左侧：英雄头像 + 分路角标 + 技能符文 */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="relative shrink-0">
            <ChampionAvatar
              champRef={slot.championId}
              name={slot.championName}
              size="md"
              teamBorder={slot.team}
            />
            {shortRole ? (
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--sg-glass-bg-strong)] text-[11px] font-bold text-[var(--sg-ink-0)] shadow-xs">
                {shortRole}
              </span>
            ) : null}
          </div>

          <SpellRuneCluster
            spells={slot.summonerSpells ?? [4, 14]}
            keystoneRune={slot.keystoneRune ?? 8112}
            size="xs"
          />
        </div>

        {/* 中部：单行召唤师名 + 英雄与本英雄胜率 */}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="truncate text-[13px] font-semibold text-[var(--sg-ink-0)]"
              title={slot.displayName}
            >
              {slot.displayName}
            </span>
            {slot.isSelf ? (
              <span className="inline-flex h-[18px] shrink-0 items-center rounded bg-[var(--sg-blue-soft)] px-1.5 text-[10px] font-semibold text-[var(--sg-blue-deep)]">
                我
              </span>
            ) : null}
            <PremadeBadge duoGroup={slot.duoGroup} isShangHaoMate={slot.isShangHaoMate} />
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--sg-ink-2)]">
            <span className="truncate font-medium text-[var(--sg-ink-1)]">{slot.championName}</span>
            {personal.validCount > 0 && (
              <span className="shrink-0 tabular-nums text-[var(--sg-blue)]">
                {personal.validCount}场 {personal.winRate}%
              </span>
            )}
          </div>
        </div>

        {/* 独立定宽段位列：保证 5 名玩家段位纵向对齐，不因名字或胜率长短左右飘移 */}
        <div className="flex w-[84px] shrink-0 items-center justify-center">
          {!slot.isAnonymous ? (
            <RankCrestBadge
              tierText={slot.rankTier}
              compact
              className="w-full justify-center px-1.5"
            />
          ) : null}
        </div>

        {/* 右侧定宽：醒目综合战力 + 等宽胜率与 KDA + 评价档位 */}
        {slot.isAnonymous || agg.validCount === 0 ? (
          <div className="flex w-[162px] shrink-0 items-center justify-end">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-[11px] text-[var(--sg-ink-2)]">
              <ShieldCheck className="h-3.5 w-3.5" /> {slot.isAnonymous ? "匿名保护" : "暂无战绩"}
            </span>
          </div>
        ) : (
          <div className="flex w-[162px] shrink-0 items-center justify-end gap-2">
            <div className="min-w-0 text-right">
              <div className="tabular-nums whitespace-nowrap text-[12px] font-semibold text-[var(--sg-ink-0)]">
                战力 {agg.power} <span className="font-normal text-[var(--sg-ink-2)]">· 胜率 {agg.winRate}%</span>
              </div>
              <div className="tabular-nums whitespace-nowrap text-[11px] text-[var(--sg-ink-2)]">
                KDA {agg.kdaRatio.toFixed(1)} · 近 {agg.validCount} 场
              </div>
            </div>
            <span
              className="inline-flex h-6 min-w-[52px] shrink-0 items-center justify-center rounded-[8px] px-1.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: agg.tier.color }}
            >
              {agg.tier.label}
            </span>
          </div>
        )}
      </div>

      {/* 底部：最多 3 个高信噪比短标签（固定一行，保证左右两列逐行对齐） */}
      {slot.isAnonymous ? (
        <div className="h-[18px] truncate text-[11px] leading-[18px] text-[var(--sg-ink-2)]">
          {slot.noDataReason ?? "排位选人匿名机制保护中"}
        </div>
      ) : slot.live ? (
        <div className="h-[18px] truncate text-[11px] tabular-nums text-[var(--sg-ink-1)]">
          <span className={slot.live.dead ? "text-[var(--sg-warning)]" : "text-[var(--sg-success)]"}>{slot.live.dead ? "复活中" : "存活"}</span>
          {" · "}{slot.live.level} 级 · 本局 {slot.live.kills}/{slot.live.deaths}/{slot.live.assists}
        </div>
      ) : shortTags.length > 0 ? (
        <div className="flex h-[18px] flex-nowrap items-center gap-1.5 overflow-hidden pl-0.5">
          {shortTags.map((tag) => (
            <span
              key={tag.label}
              className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                tag.tone === "danger"
                  ? "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]"
                  : tag.tone === "success"
                    ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                    : tag.tone === "warning"
                      ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
                      : "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
              }`}
            >
              {hasAvoidNote && tag.tone === "danger" ? <ShieldAlert className="h-3 w-3" /> : null}
              {hasAceNote && tag.tone === "success" ? <Star className="h-3 w-3" /> : null}
              {tag.label}
            </span>
          ))}
        </div>
      ) : (
        <div className="h-[18px]" />
      )}
    </button>
  );
};
