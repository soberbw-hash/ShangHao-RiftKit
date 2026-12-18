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
      className={`group relative flex w-full flex-col justify-center overflow-hidden rounded-[10px] px-2.5 py-1.5 text-left transition-colors ${
        selected
          ? "bg-[var(--sg-blue-soft)] ring-1 ring-[var(--sg-blue)]/45"
          : "bg-[var(--sg-fill-2)] hover:bg-[var(--sg-row-hover)]"
      }`}
    >
      {/* 开黑同车左侧高亮竖条 */}
      {premadeStyle ? (
        <span className={`absolute inset-y-1.5 left-0 w-[3px] rounded-r ${premadeStyle.bar}`} />
      ) : null}

      <div className="grid grid-cols-[auto_minmax(0,1fr)_76px_172px] items-center gap-x-2 gap-y-0.5">
        {/* 左侧：英雄头像 + 分路角标 + 技能符文（跨两行居中） */}
        <div className="row-span-2 flex shrink-0 items-center gap-2">
          <div className="relative shrink-0">
            <ChampionAvatar
              champRef={slot.championId}
              name={slot.championName}
              size="sm"
              teamBorder={slot.team}
            />
            {shortRole ? (
              <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--sg-glass-bg-strong)] text-[9px] font-bold text-[var(--sg-ink-0)] shadow-xs">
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

        {/* 第一行中部：单行召唤师名 + 我 + 开黑标识 */}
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
        </div>

        {/* 第一行段位列：定宽居中对齐，不随名字或胜率漂移 */}
        <div className="flex w-[76px] shrink-0 items-center justify-center">
          {!slot.isAnonymous ? (
            <RankCrestBadge
              tierText={slot.rankTier}
              compact
              className="w-full justify-center px-1.5"
            />
          ) : null}
        </div>

        {/* 右侧（跨两行）：定宽右对齐，保证左侧段位列全列对齐 */}
        {slot.isAnonymous || agg.validCount === 0 ? (
          <div className="row-span-2 flex w-[172px] shrink-0 items-center justify-end">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-[11px] text-[var(--sg-ink-2)]">
              <ShieldCheck className="h-3.5 w-3.5" /> {slot.isAnonymous ? "匿名保护" : "暂无战绩"}
            </span>
          </div>
        ) : (
          <div className="row-span-2 flex w-[172px] shrink-0 items-center justify-end gap-1.5">
            <div className="min-w-0 text-right">
              <div className="tabular-nums whitespace-nowrap text-[12px] font-semibold text-[var(--sg-ink-0)]">
                战力 {agg.power} <span className="font-normal text-[var(--sg-ink-2)]">· 胜率 {agg.winRate}%</span>
              </div>
              <div className="tabular-nums whitespace-nowrap text-[11px] text-[var(--sg-ink-2)]">
                KDA {agg.kdaRatio.toFixed(1)} · 近 {agg.validCount} 场
              </div>
            </div>
            <span
              className="inline-flex h-6 min-w-[50px] shrink-0 items-center justify-center rounded-[8px] px-1.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: agg.tier.color }}
            >
              {agg.tier.label}
            </span>
          </div>
        )}

        {/* 第二行通栏（跨姓名与段位列）：英雄与本英雄胜率 + 连胜/连败/备注标签，消灭底部空行 */}
        <div className="col-start-2 col-end-4 flex min-w-0 items-center gap-1.5 overflow-hidden text-[11px]">
          {slot.isAnonymous ? (
            <span className="truncate text-[var(--sg-ink-2)]">
              {slot.noDataReason ?? "排位选人匿名机制保护中"}
            </span>
          ) : slot.live ? (
            <span className="truncate tabular-nums text-[var(--sg-ink-1)]">
              <span className="font-medium text-[var(--sg-ink-0)]">{slot.championName}</span>
              {" · "}
              <span className={slot.live.dead ? "text-[var(--sg-warning)]" : "text-[var(--sg-success)]"}>
                {slot.live.dead ? "复活中" : "存活"}
              </span>
              {" · "}{slot.live.level}级 · {slot.live.kills}/{slot.live.deaths}/{slot.live.assists}
            </span>
          ) : (
            <>
              <span className="shrink-0 font-medium text-[var(--sg-ink-1)]">{slot.championName}</span>
              {personal.validCount > 0 ? (
                <span className="shrink-0 tabular-nums text-[var(--sg-blue)]">
                  {personal.validCount}场 {personal.winRate}%
                </span>
              ) : null}
              {shortTags.map((tag) => (
                <span
                  key={tag.label}
                  className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                    tag.tone === "danger"
                      ? "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]"
                      : tag.tone === "success"
                        ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                        : tag.tone === "warning"
                          ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
                          : "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                  }`}
                >
                  {hasAvoidNote && tag.tone === "danger" ? <ShieldAlert className="h-2.5 w-2.5" /> : null}
                  {hasAceNote && tag.tone === "success" ? <Star className="h-2.5 w-2.5" /> : null}
                  {tag.label}
                </span>
              ))}
            </>
          )}
        </div>
      </div>
    </button>
  );
};
