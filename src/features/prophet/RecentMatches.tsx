import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { ChampionAvatar, ItemSlotRow, SpellRuneCluster } from "@/components/LoLAssets";
import { PowerNote } from "@/features/scoring/PowerNote";
import { aggregateScoutScore } from "@/features/scoring/engine";
import type { GameModeId } from "@/types/domain";
import type { ComputedScoutSlot } from "./chatReportFormatter";

const modes: Record<GameModeId, string> = {
  ranked_solo: "单双排", ranked_flex: "灵活组排", aram: "大乱斗",
  aram_hex: "海斗", arena: "斗魂", normal: "匹配", urf: "无限火力",
};
const short = (n: number) => n > 999 ? (n / 1000).toFixed(1) + "k" : String(n ?? "—");

export function RecentMatches({ item: { slot, agg }, onClose }: { item: ComputedScoutSlot; onClose?: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(5);
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState("全部");
  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    const ro = new ResizeObserver(() => setSize(Math.max(1, Math.floor(node.clientHeight / 47))));
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  const matches = slot.isAnonymous ? [] : slot.matches;
  const filtered = matches.filter(m => mode === "全部" || (mode === "本英雄" ? m.championId === slot.championId : mode === "排位" ? m.mode.startsWith("ranked") : modes[m.mode] === mode));
  const stats = mode === "全部" ? agg : aggregateScoutScore(filtered);
  const personal = aggregateScoutScore(matches.filter(m => m.championId === slot.championId));
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages - 1);
  const wins = stats.wins ?? 0;
  return <section className="rk-history" aria-label="近期战绩">
    <header>
      <b className="truncate">{slot.isAnonymous ? "匿名保护" : slot.displayName}</b>
      {agg.validCount > 0 && <><strong>战力 {agg.power}</strong><PowerNote sample={agg} /></>}
      {onClose && <button aria-label="关闭战绩" onClick={onClose}><X size={16} /></button>}
    </header>
    <div className="rk-filters">
      {["全部", "本英雄", "排位", "海斗", "大乱斗"].map(label =>
        <button key={label} aria-pressed={mode === label} onClick={() => { setMode(label); setPage(0); }}>{label}</button>)}
      <span>{filtered.length} 场</span>
    </div>
    <div className="rk-summary">{stats.validCount ?
      <><strong>{stats.winRate}%</strong> {wins} 胜 {stats.validCount - wins} 负 KDA {stats.kdaRatio.toFixed(1)}
        {mode === "全部" && !!slot.championId && <b className="rk-personal">本英雄 {personal.validCount}场 {personal.validCount ? personal.winRate+"%" : "—"}</b>}</> : "暂无有效样本"}</div>
    <div className="rk-matches" ref={list}>
      {!filtered.length && <div className="m-auto">暂无公开对局</div>}
      {filtered.slice(current * size, (current + 1) * size).map((m, i) => {
        const date = new Date(m.playedAt);
        const stamp = Number.isFinite(date.getTime()) ? (date.getMonth()+1) + "/" + date.getDate() : "—";
        return <div key={m.matchId || m.playedAt + i} className="rk-match" data-won={m.win} title={m.championName + " · " + (m.playedAt || "时间未知")}>
          <ChampionAvatar champRef={m.championId} name={m.championName} size="sm" />
          <div className="truncate"><b>{m.win ? "胜利" : "失败"}</b><span className="rk-name"> {m.championName}</span><small>{modes[m.mode] ?? "对局"}</small></div>
          <div className="rk-spells">{m.summonerSpells?.every(Boolean) && <SpellRuneCluster spells={m.summonerSpells} size="xs" />}</div>
          <div className="rk-gear"><ItemSlotRow items={m.items ?? []} size="xs" /></div>
          <div><strong>{m.kills} / {m.deaths} / {m.assists}</strong><small>{m.cs} 刀</small></div>
          <div className="rk-totals">经济 {short(m.gold)}<small>伤害 {short(m.damageDealt)}</small></div>
          <div className="rk-time">{stamp}<small>{Math.floor(m.durationSec / 60)}分</small></div>
        </div>;
      })}
    </div>
    <footer><button disabled={!current} aria-label="上一页" onClick={() => setPage(current-1)}><ChevronLeft size={15} /></button>
      <span>{current+1} / {pages}</span>
      <button disabled={current+1 >= pages} aria-label="下一页" onClick={() => setPage(current+1)}><ChevronRight size={15} /></button>
    </footer>
  </section>;
}
