import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { AugmentCrest, ItemIcon } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB } from "@/data/knowledgeBase";
import { GameText } from "./GameText";
import { suggestGear } from "./suggestGear";
import { rewardRedraw as redraw, rewardSets as sets } from "./rewardSync";
import { matchingGear, matchingPairs, rates, sourceLine, count } from "./seaStats";
import { normalizeOcrText } from "./augmentOcrMatch";

const augments = Array.from(new Map(AUGMENTS_DB.filter(a=>a.mode==="海克斯大乱斗").map(a=>[a.name,a])).values());
const byName = new Map(augments.map(a=>[normalizeOcrText(a.name),a]));
const found = (s:string) => byName.get(normalizeOcrText(s));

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
