import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { X } from "lucide-react";
import { AugmentCrest, ItemIcon } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB, ITEMS_DB } from "@/data/knowledgeBase";
import { mayhem } from "@/data/haidouData";
import { getItemIconUrl } from "@/data/lolAssets";
import { isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import { normalizeOcrText } from "./augmentOcrMatch";

const augments = Array.from(new Map(AUGMENTS_DB.filter(a=>a.mode==="海克斯大乱斗").map(a=>[a.name,a])).values());
const byName = new Map(augments.map(a=>[normalizeOcrText(a.name),a]));
const found = (s:string) => byName.get(normalizeOcrText(s));
type Choice = { name:string; from?:string };
type Update = { hero:number; choices:Choice[]; session:string };
const change = "riftkit://build-update";
const signal = "riftkit://owned";
// 三选一只是候选。仅接受含已获标记的完整结果行或明确的质变方向。
export function ownedFromText(lines:string[]):Choice | undefined {
  for (const raw of lines) {
    const text = raw.replace(/\s/g,"");
    const pair = text.match(/^(?:已选|已获得)?(质变[：:].+?)(?:→|->|变为|变成|获得)(.+)$/);
    if (pair) {
      const from = found(pair[1]), to = found(pair[2]);
      if (from && to && from.name!==to.name && (!from.name.endsWith("阶") || from.name.slice(3,5)===to.tier)) return {name:to.name,from:from.name};
    }
    const direct = text.match(/^(?:已选择|已获得|已选|你获得了)[：:]?(.+)$/);
    const hit = direct && found(direct[1]);
    if (hit) return {name:hit.name};
  }
}
export function notifyOwned(hero:number, lines:string[]) {
  const choice = ownedFromText(lines);
  if (choice) void emit(signal,{hero,choice}).catch(()=>{});
}

const sets = new Map<number, Choice[]>();
const redraw = new EventTarget();
export function useBuildSync() {
  const status = useAppStore(s=>s.clientStatus);
  const stage = status.phase;
  const session = status.matchSessionId || status.lobbySessionId || stage;
  useEffect(()=>{
    sets.clear();
    redraw.dispatchEvent(new Event("change"));
    if (!isTauriRuntime()) return;
    let active = true;
    const unsubs = [
      listen<Update>(change,({payload:p})=>{
        if (active && p.session===session) {
          sets.set(p.hero,p.choices);
          redraw.dispatchEvent(new Event("change"));
        }
      }),
      listen<{hero:number;choice:Choice}>(signal,({payload:{hero,choice}})=>{
        if (!active || stage!=="in-game" || !hero) return;
        const previous = sets.get(hero) ?? [];
        if (previous.some(a=>a.name===choice.name)) return;
        const next = previous.filter(a=>a.name!==choice.from);
        if (next.length>=6) return;
        sets.set(hero,[...next,choice]);
        redraw.dispatchEvent(new Event("change"));
      }),
    ];
    return ()=>{active=false; for (const off of unsubs) void off.then(fn=>fn());};
  },[session,stage]);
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
  const [query,setQuery] = useState("");
  const [,refresh] = useState(0);
  const session = useAppStore(s=>s.clientStatus.matchSessionId || s.clientStatus.lobbySessionId || s.clientStatus.phase);
  useEffect(()=>{
    const render=()=>refresh(i=>i+1);
    redraw.addEventListener("change",render);
    return ()=>redraw.removeEventListener("change",render);
  },[]);
  const choices = sets.get(hero) ?? [];
  const update = (next:Choice[])=>{
    sets.set(hero,next);
    redraw.dispatchEvent(new Event("change"));
    if (isTauriRuntime()) void emit(change,{hero,choices:next,session}).catch(()=>{});
  };
  const suggestions = suggestGear(hero,choices);
  const crest = (name:string)=>{
    const a=found(name);
    return a && <AugmentCrest augmentId={a.id} name={a.name} tier={a.tier} iconUrl={a.iconUrl} cdnFallbackUrl={a.cdnFallbackUrl}/>;
  };
  return <>
    <button type="button" className="rk-lab-open" onClick={()=>dialog.current?.showModal()}>已选 {choices.length} · 配装</button>
    <dialog className="rk-lab" ref={dialog} aria-label="强化配装">
      <header><strong>{CHAMPIONS_DB.find(c=>c.id===hero)?.name} · 强化配装</strong>
        <button aria-label="关闭配装" onClick={()=>dialog.current?.close()}><X size={16}/></button></header>
      <p>识别到明确的已选或质变文字后同步。可手动补充，点击已选项移除。</p>
      <div className="rk-picked">{choices.map(c=><button key={c.name} title="移除" onClick={()=>update(choices.filter(x=>x!==c))}>
        {c.from && <>{crest(c.from)} → </>}{crest(c.name)}{c.name} ×</button>)}
        {!choices.length && <span>还没有已选强化</span>}</div>
      <div className="rk-controls">
        <input placeholder="搜索海克斯" aria-label="搜索海克斯" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="补充已选强化" value="" disabled={choices.length>=6} onChange={e=>{
          const name=e.target.value;
          if (!name) return;
          const pending=choices.find(a=>a.name.startsWith("质变：") && a.name.endsWith("阶") && a.name.slice(3,5)===found(name)?.tier);
          update([...choices.filter(c=>c!==pending),{name,from:pending?.name}]);
          setQuery("");
        }}>
          <option value="">＋ 补充已选</option>
          {augments.filter(a=>a.name.includes(query.trim()) && !choices.some(c=>c.name===a.name)).map(a=>
            <option key={a.id} value={a.name}>{a.name}</option>)}
        </select>
      </div>
      <h3>建议装备 <small>按机制与英雄常规路线匹配</small></h3>
      {suggestions.slice(0,3).map(i=><div className="rk-suggestion" key={i.name}><ItemIcon itemRef={i.name}/>
        <div><b>{i.name}</b><p><GameText text={i.reason}/></p></div></div>)}
      {!suggestions.length && <p>当前英雄缺少可核对的装备数据。</p>}
    </dialog>
  </>;
}
