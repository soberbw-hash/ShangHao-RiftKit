import { useState } from "react";
import { ShieldAlert, Sparkles, Star, Wand2, X } from "lucide-react";
import { Button, Input, SegmentedControl, StatusPill } from "@/design-system/components";
import { AugmentCrest, ChampionAvatar, ItemIcon, RankCrestBadge, RuneBadge } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import type { ComputedScoutSlot } from "./chatReportFormatter";

export const PlayerDetailDrawer = ({
  item,
  existingNote,
  flashKey,
  onChangeFlashKey,
  onSaveNote,
  onApplyChampionBuild,
  onClose,
}: {
  item: ComputedScoutSlot;
  existingNote?: { alias: string; tags: string[]; pinned: boolean };
  flashKey: "D" | "F";
  onChangeFlashKey: (k: "D" | "F") => void;
  onSaveNote: (playerKey: string, alias: string, tag: "大腿" | "避坑") => void;
  onApplyChampionBuild: (championId: number, championName: string, flashKey: "D" | "F") => void;
  onClose: () => void;
}) => {
  const [noteDraft, setNoteDraft] = useState(existingNote?.alias ?? "");
  const [noteTag, setNoteTag] = useState<"大腿" | "避坑">(
    existingNote?.tags.includes("避坑") ? "避坑" : "大腿",
  );

  const champMeta =
    CHAMPIONS_DB.find((c) => c.id === item.slot.championId || c.name === item.slot.championName) ?? null;
  const augRec = champMeta ? recommendAugmentsForChampion(champMeta.id, "海克斯大乱斗") : null;

  return (
    <div className="relative z-10 shrink-0 rounded-[12px] border border-[var(--sg-hairline)] bg-[var(--sg-content-surface)] p-4 shadow-[var(--sg-content-shadow)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sg-divider)] pb-3">
        <div className="flex items-center gap-3">
          <ChampionAvatar
            champRef={item.slot.championId}
            name={item.slot.championName}
            size="lg"
            teamBorder={item.slot.team}
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[16px] font-semibold text-[var(--sg-ink-0)]">
                {item.slot.displayName}
              </span>
              {!item.slot.isAnonymous ? <RankCrestBadge tierText={item.slot.rankTier} compact /> : null}
              <StatusPill tone="blue">{item.slot.championName}</StatusPill>
            </div>
            <div className="mt-0.5 tabular-nums text-[12px] text-[var(--sg-ink-2)]">
              综合评分 {item.agg.adjustedScore}（{item.agg.tier.label}）· 近期胜率 {item.agg.winRate}% · 均 KDA{" "}
              {item.agg.avgKda}
            </div>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose} aria-label="关闭详情抽屉">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {/* 近期详细战绩（最多 10 场） */}
        <div className="space-y-2">
          <div className="text-[12px] font-semibold text-[var(--sg-ink-0)]">
            近期对局明细（{item.slot.matches.length} 场）
          </div>
          {item.slot.matches.length === 0 ? (
            <div className="rounded-[10px] bg-[var(--sg-fill-2)] p-3 text-[12px] text-[var(--sg-ink-2)]">
              匿名保护或无公开对局记录
            </div>
          ) : (
            <div className="space-y-1.5">
              {item.slot.matches.slice(0, 10).map((m, idx) => (
                <div
                  key={`${m.playedAt}-${idx}`}
                  className="flex items-center justify-between rounded-[8px] bg-[var(--sg-fill-2)] px-3 py-1.5 text-[12px] tabular-nums"
                >
                  <div className="flex items-center gap-2">
                    <ChampionAvatar champRef={m.championId} name={m.championName} size="xs" />
                    <span className="font-medium text-[var(--sg-ink-0)]">{m.championName}</span>
                    <span className="text-[var(--sg-ink-2)]">{m.cs} 刀</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-[var(--sg-ink-0)]">
                      {m.kills}/{m.deaths}/{m.assists}
                    </span>
                    <span
                      className={`font-semibold ${
                        m.win ? "text-[var(--sg-success)]" : "text-[var(--sg-danger)]"
                      }`}
                    >
                      {m.win ? "胜" : "负"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 右侧：避坑/大腿快速标记 + 对局实时符文出装联动 */}
        <div className="space-y-3">
          {!item.slot.isAnonymous ? (
            <div className="space-y-2 rounded-[10px] bg-[var(--sg-fill-2)] p-3">
              <div className="flex items-center justify-between text-[12px] font-semibold">
                <span>本地避坑小本本 / 大腿标记</span>
                <SegmentedControl
                  value={noteTag}
                  onChange={setNoteTag}
                  options={[
                    { value: "大腿", label: "大腿" },
                    { value: "避坑", label: "避坑" },
                  ]}
                />
              </div>
              <div className="flex gap-2">
                <Input
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="一句备注（下次排到自动提醒）..."
                  className="h-8 text-[12px]"
                />
                <Button
                  size="sm"
                  variant={noteTag === "避坑" ? "danger" : "primary"}
                  onClick={() => onSaveNote(item.slot.displayName, noteDraft, noteTag)}
                >
                  {noteTag === "避坑" ? <ShieldAlert className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                  保存
                </Button>
              </div>
            </div>
          ) : null}

          {champMeta ? (
            <div className="space-y-2 rounded-[10px] bg-[var(--sg-fill-2)] p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> {champMeta.name} 配装与符文同步
                </span>
                <div className="flex items-center gap-1.5">
                  <SegmentedControl
                    value={flashKey}
                    onChange={onChangeFlashKey}
                    options={[
                      { value: "D", label: "D 闪现" },
                      { value: "F", label: "F 闪现" },
                    ]}
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => onApplyChampionBuild(champMeta.id, champMeta.name, flashKey)}
                  >
                    <Wand2 className="h-3.5 w-3.5" /> 同步闪现
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[12px]">
                <RuneBadge runeRef={champMeta.recommendedRunes.primaryTree} size="sm" />
                <RuneBadge runeRef={champMeta.recommendedRunes.keystone} size="sm" />
                <span className="font-medium text-[var(--sg-ink-0)]">
                  {champMeta.recommendedRunes.primaryTree} · {champMeta.recommendedRunes.keystone}
                </span>
                <span className="truncate text-[var(--sg-ink-2)]">
                  ({champMeta.recommendedRunes.subRunes.join(" / ")})
                </span>
              </div>

              <div className="text-[11px] text-[var(--sg-ink-2)]">
                推荐符文仅供参考，不会写入客户端；此处只同步 D/F 闪现与技能栏。
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {champMeta.recommendedBuilds.core.map((it) => (
                  <span
                    key={it}
                    className="inline-flex items-center gap-1 rounded bg-[var(--sg-fill-2)] px-1.5 py-0.5 text-[11px]"
                  >
                    <ItemIcon itemRef={it} size="xs" /> {it}
                  </span>
                ))}
              </div>

              {augRec ? (
                <div className="border-t border-[var(--sg-divider)] pt-2">
                  <div className="mb-1.5 text-[11px] font-semibold text-[var(--sg-blue-deep)]">
                    海克斯大乱斗推荐强化：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...augRec.prismatic.slice(0, 2), ...augRec.gold.slice(0, 2)].map((aug) => (
                      <div
                        key={aug.id}
                        className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--sg-fill-2)] px-1.5 py-1 text-[11px]"
                        title={aug.description}
                      >
                        <AugmentCrest
                          augmentId={aug.id}
                          name={aug.name}
                          tier={aug.tier}
                          iconUrl={aug.iconUrl}
                          cdnFallbackUrl={aug.cdnFallbackUrl}
                        />
                        <span>{aug.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
