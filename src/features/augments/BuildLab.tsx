import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { X } from "lucide-react";
import { AugmentCrest, ItemIcon } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB, ITEMS_DB } from "@/data/knowledgeBase";
import { mayhem } from "@/data/haidouData";
import { getItemIconUrl } from "@/data/lolAssets";
import { isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import { mergeRewards, type Choice } from "./owned";
import { matchingGear, matchingPairs, rates, sourceLine, count } from "./seaStats";
import { normalizeOcrText } from "./augmentOcrMatch";

const augments = Array.from(new Map(AUGMENTS_DB.filter(a=>a.mode==="海克斯大乱斗").map(a=>[a.name,a])).values());
const byName = new Map(augments.map(a=>[normalizeOcrText(a.name),a]));
const found = (s:string) => byName.get(normalizeOcrText(s));
const signal = "riftkit://owned";
type Rewards = {hero:number; rewards:Choice[]; match:string; generation:number};
export function notifyOwned(event:Rewards) {
  if (event.rewards.length && event.match) void emit(signal,event).catch(()=>{});
}

const sets = new Map<number, Choice[]>();
const redraw = new EventTarget();
export function useBuildSync() {
  const session=useAppStore(s=>s.clientStatus.matchSessionId);
  const generation=useAppStore(s=>s.clientStatus.sessionGeneration);
  useEffect(()=>{
    sets.clear();
    redraw.dispatchEvent(new Event("change"));
    if (!isTauriRuntime() || !session) return;
    let active=true;
    const off=listen<Rewards>(signal,({payload:p})=>{
      const state=useAppStore.getState().clientStatus;
      if (!active || state.phase!=="in-game" || p.match!==session || p.generation!==generation ||
          state.matchSessionId!==session || state.currentChampionId!==p.hero || state.currentQueueId!==2400) return;
      const previous=sets.get(p.hero) ?? [];
      const next=mergeRewards(previous,p.rewards);
      if (next===previous) return;
      sets.set(p.hero,next);
      redraw.dispatchEvent(new Event("change"));
    });
    return ()=>{active=false;void off.then(fn=>fn());};
  },[session,generation]);
}
export function suggestGear(hero:number,choices:Choice[]) {
  const base = mayhem(hero)?.items ?? [];
  const hints = new Map<string,string>();
  function add(name:string,reason:string){
    if (getItemIconUrl(name) && !hints.has(name)) hints.set(name,reason);
  }
  const ap = base.some(name=>ITEMS_DB.find(i=>i.name===name)?.stats.includes("法术强度"));
  for (const {name} of choices) {
    if (name.startsWith("升级：")) {
      const item = name.slice(3);
      add(item==="中娅"?"中娅沙漏":item,"对应装备升级 · "+name);
    }
    if (name==="珠光护手") {
      if (ap) add("灭世者的死亡之帽","高法强提高技能伤害，技能暴击也能受益");
      else add("无尽之刃","走暴击路线时补充暴击概率与暴击伤害");
    }
    if (name==="虚幻武器") add(ap?"纳什之牙":"破败王者之刃","技能附带攻击特效，可利用额外命中伤害");
    if (name==="老练狙神" && (ap || hero===145)) add("卢登的伙伴","远距离技能消耗路线，利用技能命中的额外伤害");
    if (name==="大法师" && ap) add("星界驱驰","技能急速缩短基础循环。可在攻略页试算返还");
    if (name==="炼狱导管" && ap) add("兰德里的折磨","持续技能伤害路线，可搭配装备灼烧");
  }
  for (const item of base) add(item,"英雄常规出装 · "+mayhem(hero)?.route);
  return [...hints].map(([name,reason])=>({name,reason}));
}
// 仅渲染文本片段，不解释外部 HTML。
const cue = /(魔法伤害|法术强度|法强|技能急速|物理伤害|攻击力|攻击特效|暴击伤害|暴击|生命值|护盾|治疗|减速|眩晕|冷却|[0-9]+(?:[.][0-9]+)?%)/g;
export function GameText({text}:{text:string}) {
  return <>{text.split(cue).map((part,i)=>{
    if (i%2===0) return part;
    const tag = /魔法|法强|法术|急速|冷却/.test(part) ? "magic" : /生命|护盾|治疗/.test(part) ? "health" : /攻击|暴击|物理/.test(part) ? "attack" : "effect";
    return <span key={i} className={"rk-text-"+tag}>{part}</span>;
  })}</>;
}

export function BuildLab({hero}:{hero:number}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [,refresh] = useState(0);
  useEffect(()=>{
    const render=()=>refresh(i=>i+1);
    redraw.addEventListener("change",render);
    return ()=>redraw.removeEventListener("change",render);
  },[]);
  const choices = sets.get(hero) ?? [];
  const links = choices.length ? matchingGear(hero,choices) : [];
  const pairs = choices.length ? matchingPairs(hero,choices) : [];
  const ranked=links.filter(l=>l.n>=100 && l.delta>0).filter((l,i,all)=>all.findIndex(r=>r.id===l.id)===i).slice(0,3);
  const suggestions = suggestGear(hero,choices).filter(s=>!links.some(r=>r.item===s.name));
  const crest = (name:string)=>{
    const a=found(name);
    return a && <AugmentCrest augmentId={a.id} name={a.name} tier={a.tier} iconUrl={a.iconUrl} cdnFallbackUrl={a.cdnFallbackUrl}/>;
  };
  return <>
    <button type="button" className="rk-lab-open" onClick={()=>dialog.current?.showModal()}>已选 {choices.length} · 配装</button>
    <dialog className="rk-lab" ref={dialog} aria-label="强化配装">
      <header><strong>{CHAMPIONS_DB.find(c=>c.id===hero)?.name} · 强化配装</strong>
        <button aria-label="关闭配装" onClick={()=>dialog.current?.close()}><X size={16}/></button></header>

      <div className="rk-picked">{choices.map(c=><span className="rk-owned" key={c.name}>
        {c.from && <>{crest(c.from)} → </>}{crest(c.name)}{c.name}</span>)}
        {!choices.length && <span>等待自动识别 · 暂列常规路线</span>}</div>
      {pairs[0] && <div className="rk-match-pair">
        <div>{pairs[0].hits===2 ? "已成组合" : "可搭配"} · {pairs[0].first} ＋ {pairs[0].second}</div>
        <b>{rates(pairs[0].win)}</b> 双强化胜率 · {count(pairs[0].n)}
      </div>}
      <h3>出装路线 <small>{ranked.length ? "联动优先 · 单强化 × 装备" : "机制与常规路线"}</small></h3>
      {ranked.map(l=><div className="rk-suggestion" key={l.id}><ItemIcon itemRef={l.id}/>
        <div><b>{l.item} · {rates(l.win)}</b><p>{l.augment} · {count(l.n)} · 联动差 +{l.delta.toFixed(2)} 个百分点</p></div></div>)}
      {suggestions.slice(0,3-ranked.length).map(i=><div className="rk-suggestion" key={i.name}><ItemIcon itemRef={i.name}/>
        <div><b>{i.name}</b><p><GameText text={i.reason}/></p></div></div>)}
      {!suggestions.length && !ranked.length && <p>当前英雄缺少可核对的装备数据。</p>}
      {(pairs.length>0 || ranked.length>0) && <p className="rk-attribution">{sourceLine}。组合与装备分别统计，联动差不代表必然提升。</p>}
    </dialog>
  </>;
}
