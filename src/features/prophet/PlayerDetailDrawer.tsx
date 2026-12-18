import { RecentMatches } from "./RecentMatches";
import { useLayoutEffect, useRef, useState } from "react";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { aggregateScoutScore } from "@/features/scoring/engine";
import { useAppStore, getActiveAccount } from "@/stores/appStore";
import type { MatchParticipantStats } from "@/types/domain";
import { Check, Copy, ShieldAlert, Sparkles, Star, X } from "lucide-react";
import { Button, Input, SegmentedControl, StatusPill } from "@/design-system/components";
import { AugmentCrest, ChampionAvatar, ItemIcon, RankCrestBadge, RuneBadge } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import type { ComputedScoutSlot } from "./chatReportFormatter";
import { PowerRadarCard } from "./PowerRadarCard";
import { roleLabel } from "@/data/roleLabels";
import { modeLabel } from "@/data/modeLabels";

const LANE_ROLES = new Set(["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"]);

/** 顶部名字后的彩色小字：一句话概括这个人擅长什么、近期打得怎么样 */
function playerVibeSummary(item: ComputedScoutSlot): string {
  const { slot, agg } = item;
  if (slot.isAnonymous) return "匿名玩家 · 不查询个人战绩";
  if (!agg.validCount) return "暂无公开战绩";
  const matches = slot.matches;
  const roleCounts = new Map<string, number>();
  const modeCounts = new Map<string, number>();
  for (const m of matches) {
    if (LANE_ROLES.has(m.role)) roleCounts.set(m.role, (roleCounts.get(m.role) ?? 0) + 1);
    if (m.mode) modeCounts.set(m.mode, (modeCounts.get(m.mode) ?? 0) + 1);
  }
  const topRoleEntries = [...roleCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  const topRoles = topRoleEntries.map(([role]) => roleLabel(role));
  const topMode = [...modeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const parts: string[] = [];
  if (topRoles.length >= 2 || (topRoleEntries[0]?.[1] ?? 0) >= 2) {
    parts.push(`擅长 ${topRoles.join("/")}`);
  } else if (topMode) {
    parts.push(`常玩 ${modeLabel(topMode)}`);
  }
  parts.push(`近 ${agg.validCount} 场胜率 ${agg.winRate}%`);
  parts.push(`KDA ${agg.kdaRatio.toFixed(1)}`);
  if (slot.championId) {
    const personal = aggregateScoutScore(matches.filter((m) => m.championId === slot.championId));
    parts.push(
      personal.validCount
        ? `本英雄 ${personal.validCount} 场 ${personal.winRate}%`
        : "本英雄 0 场",
    );
  }
  return parts.join(" · ");
}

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
  const [copied,setCopied]=useState(false);
  const pushToast=useAppStore(s=>s.pushToast);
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
  const vibeSummary = playerVibeSummary(item);

  const copyPlayerId = async () => {
    const id = item.slot.displayName;
    if (!id || item.slot.isAnonymous) return;
    try {
      await navigator.clipboard?.writeText(id);
      setCopied(true);
      pushToast({ tone: "success", title: "已复制玩家 ID", detail: id });
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      pushToast({ tone: "warning", title: "复制失败，请手动选择文本复制" });
    }
  };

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
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="rk-player-id text-[16px] font-semibold text-[var(--sg-ink-0)]">
              {item.slot.displayName}
            </span>
            {!slot.isAnonymous ? (
              <button
                type="button"
                onClick={() => void copyPlayerId()}
                title={`复制 ID：${item.slot.displayName}`}
                aria-label="复制玩家 ID"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-fill-2)] hover:text-[var(--sg-blue)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--sg-success)]" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            ) : null}
            {!item.slot.isAnonymous ? <RankCrestBadge tierText={item.slot.rankTier} compact /> : null}
            <StatusPill tone="blue">{item.slot.championName}</StatusPill>
            <span
              className="ml-1.5 min-w-0 truncate text-[11px] font-medium tabular-nums text-[var(--sg-blue-deep)]"
              title={vibeSummary}
            >
              {vibeSummary}
            </span>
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

        {/* 右侧：避坑/大腿快速标记 + 对局实时符文出装联动 + 个人战力总览 */}
        <div className="space-y-2.5">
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

          <PowerRadarCard item={item} />
        </div>
      </div>
      </div>
    </dialog>
  );
};
