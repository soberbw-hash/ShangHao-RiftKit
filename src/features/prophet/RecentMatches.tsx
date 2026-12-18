import { useState } from "react";
import { ChevronLeft, X } from "lucide-react";
import { ChampionAvatar, ItemSlotRow, SpellRuneCluster } from "@/components/LoLAssets";
import type { GameModeId, MatchParticipantStats } from "@/types/domain";
import type { ComputedScoutSlot } from "./chatReportFormatter";
import { kdaToneClass, kdaToneHint, MatchTags } from "./matchDisplay";

const modes: Record<GameModeId, string> = {
  ranked_solo: "单双排", ranked_flex: "灵活组排", aram: "大乱斗",
  aram_hex: "海斗", arena: "斗魂", normal: "匹配", urf: "无限火力",
};
const short = (n: number) => n > 999 ? (n / 1000).toFixed(1) + "k" : String(n ?? "—");

export function RecentMatches({ item: { slot }, onClose }: { item: ComputedScoutSlot; onClose?: () => void }) {
  const [detail, show] = useState<MatchParticipantStats | null>(null);
  const [mode, setMode] = useState("全部");
  const matches = slot.isAnonymous ? [] : slot.matches;
  const filtered = matches.filter(m => mode === "全部" || (mode === "本英雄" ? m.championId === slot.championId : mode === "排位" ? m.mode.startsWith("ranked") : modes[m.mode] === mode));

  return <section className="rk-history" aria-label="近期战绩">
    <header>
      <b className="truncate rk-player-id">{slot.isAnonymous ? "匿名保护" : slot.displayName}</b>
      {!detail ? (
        <div className="rk-filters" role="group" aria-label="战绩筛选">
          {["全部", "本英雄", "排位", "海斗", "大乱斗"].map(label =>
            <button key={label} aria-pressed={mode === label} onClick={() => setMode(label)}>{label}</button>)}
          <span>{filtered.length} 场</span>
        </div>
      ) : null}
      {onClose && <button aria-label="关闭战绩" onClick={onClose}><X size={16} /></button>}
    </header>
    {detail ? <div className="rk-game-detail">
      <button onClick={() => show(null)}><ChevronLeft size={15}/>返回战绩列表</button>
      <div className="flex items-center gap-3">
        <ChampionAvatar champRef={detail.championId} name={detail.championName} size="lg"/>
        <div><div className="flex flex-wrap items-center gap-1.5"><strong>{detail.championName} · {detail.win ? "胜利" : "失败"} · {modes[detail.mode]}</strong><MatchTags match={detail} /></div>
          <p>{detail.playedAt ? new Date(detail.playedAt).toLocaleString() : "时间未知"} · {Math.floor(detail.durationSec/60)}分{detail.durationSec%60}秒</p></div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries({"击杀 / 死亡 / 助攻":[detail.kills,detail.deaths,detail.assists].join(" / "),"补刀":detail.cs,"经济":detail.gold,"英雄伤害":detail.damageDealt,"承受伤害":detail.damageTaken,"视野得分":detail.visionScore,"治疗":detail.healingDone,"护盾":detail.shieldDone,"控制":detail.ccScore}).map(([k,v])=>
          <div key={k} className="rounded-lg bg-[var(--sg-fill-1)] p-2">{k}<strong className={`block ${k === "击杀 / 死亡 / 助攻" ? kdaToneClass(detail) : ""}`} title={k === "击杀 / 死亡 / 助攻" ? kdaToneHint(detail) : undefined}>{v??"—"}</strong></div>)}
      </div>
      <div className="flex flex-wrap gap-3"><ItemSlotRow items={detail.items ?? []} size="sm"/>
        {detail.summonerSpells?.every(Boolean) && <SpellRuneCluster spells={detail.summonerSpells} keystoneRune={detail.keystoneRune} size="sm"/>}</div>
    </div> : <>
    <div className="rk-matches sg-scroll" aria-label="对局列表">
      {!filtered.length && <div className="m-auto">暂无公开对局</div>}
      {filtered.map((m, i) => {
        const date = new Date(m.playedAt);
        const stamp = Number.isFinite(date.getTime()) ? (date.getMonth()+1) + "/" + date.getDate() : "—";
        return <button type="button" onClick={() => show(m)} key={m.matchId || m.playedAt + i} className="rk-match" data-won={m.win} title={m.championName + " · " + (m.playedAt || "时间未知")}>
          <ChampionAvatar champRef={m.championId} name={m.championName} size="sm" />
          <div className="truncate"><b>{m.win ? "胜利" : "失败"}</b><span className="rk-name"> {m.championName}</span><small>{modes[m.mode] ?? "对局"}</small></div>
          <div className="rk-spells">{m.summonerSpells?.every(Boolean) && <SpellRuneCluster spells={m.summonerSpells} size="xs" />}</div>
          <div className="rk-gear"><ItemSlotRow items={m.items ?? []} size="xs" /></div>
          <div className="rk-kda">
            <strong className={kdaToneClass(m)} title={kdaToneHint(m)}>{m.kills} / {m.deaths} / {m.assists}</strong>
            <MatchTags match={m} limit={2} />
            <small>{m.cs} 刀</small>
          </div>
          <div className="rk-totals">经济 {short(m.gold)}<small>伤害 {short(m.damageDealt)}</small></div>
          <div className="rk-time">{stamp}<small>{Math.floor(m.durationSec / 60)}分</small></div>
        </button>;
      })}
    </div></>}
  </section>;
}
