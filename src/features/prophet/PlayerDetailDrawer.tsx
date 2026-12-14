import { RecentMatches } from "./RecentMatches";
import { useLayoutEffect, useRef, useState } from "react";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { aggregateScoutScore } from "@/features/scoring/engine";
import { useAppStore, getActiveAccount } from "@/stores/appStore";
import type { MatchParticipantStats } from "@/types/domain";
import { ShieldAlert, Sparkles, Star, X } from "lucide-react";
import { Button, Input, SegmentedControl, StatusPill } from "@/design-system/components";
import { AugmentCrest, ChampionAvatar, ItemIcon, RankCrestBadge, RuneBadge } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import type { ComputedScoutSlot } from "./chatReportFormatter";

export const PlayerDetailDrawer = ({
  item: initial,
  existingNote,
  onSaveNote,
  onClose,
}: {
  item: ComputedScoutSlot;
  existingNote?: { alias: string; tags: string[]; pinned: boolean };
  onSaveNote: (playerKey: string, alias: string, tag: "大腿" | "避坑") => void;
  onClose: () => void;
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{dialog.current?.showModal();},[]);
  const [extra,setExtra]=useState<MatchParticipantStats[] | null>(null);
  const [busy,setBusy]=useState(false);
  const [hint,setHint]=useState("");
  const tiers=useAppStore(getActiveAccount).horseTiers;
  const item=extra ? {slot:{...initial.slot,matches:extra},agg:aggregateScoutScore(extra,tiers)} : initial;
  const {slot}=initial;
  const expand=async()=>{
    if (!slot.puuid || slot.isAnonymous || busy) return;
    setBusy(true);
    try {
      const games=await desktopBridge.expandPlayerMatches(slot.slotId,slot.puuid);
      if (games.length>slot.matches.length) setExtra(games);
      setHint("可见 "+Math.max(games.length,slot.matches.length)+" 场");
    } catch { setHint("暂时无法加载，可重试"); }
    finally { setBusy(false); }
  };
  const [noteDraft, setNoteDraft] = useState(existingNote?.alias ?? "");
  const [noteTag, setNoteTag] = useState<"大腿" | "避坑">(
    existingNote?.tags.includes("避坑") ? "避坑" : "大腿",
  );

  const champMeta =
    CHAMPIONS_DB.find((c) => c.id === item.slot.championId || c.name === item.slot.championName) ?? null;
  const augRec = champMeta ? recommendAugmentsForChampion(champMeta.id, "海克斯大乱斗") : null;

  return (
    <dialog className="rk-profile" aria-label="玩家详细战绩" ref={dialog} onCancel={onClose}
      onClick={e=>{if(e.target===e.currentTarget) onClose();}}>
      <div className="p-4">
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
              {slot.isAnonymous ? "匿名玩家 · 不查询个人战绩" : item.agg.validCount ?
                <>近 {item.agg.validCount} 场有效对局 · 胜率 {item.agg.winRate}% · KDA {item.agg.kdaRatio.toFixed(1)}</> : "暂无公开战绩"}
            </div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <span role="status">{hint}</span>
          {!slot.isAnonymous && slot.puuid && isTauriRuntime() && !extra && slot.matches.length<100 &&
            <Button size="sm" variant="secondary" disabled={busy} onClick={()=>void expand()}>{busy ? "加载中…" : "查看近 100 场"}</Button>}
        </div>
        <Button size="sm" variant="ghost" onClick={onClose} aria-label="关闭详情抽屉">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="rk-profile-body mt-3 grid gap-4">
        <div className="rk-profile-list min-w-0"><RecentMatches key={item.slot.slotId} item={item} /></div>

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
                  <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> {champMeta.name} 推荐配装与符文
                </span>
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
    </dialog>
  );
};
