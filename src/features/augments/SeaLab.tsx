import { getChampionNicknames, matchChampionSearch } from "@/data/lolAssets";
import { useId, useRef, useState } from "react";
import { ChartNoAxesColumn, Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { AUGMENTS_DB, CHAMPIONS_DB } from "@/data/knowledgeBase";
import { ChampionAvatar, ItemIcon, AugmentCrest } from "@/components/LoLAssets";
import { byAugment, matchingPairs, matchingGear, sheets, rates, count, conversion, sourceLine } from "./seaStats";

const heroes = CHAMPIONS_DB.filter(h=>sheets[h.id]).sort((a,b)=>a.name.localeCompare(b.name,"zh-CN"));
const augments = new Map(AUGMENTS_DB.filter(a=>a.mode==="海克斯大乱斗").map(a=>[a.name,a]));
const tabs = ["组合胜率","装备联动","强化池","英雄对比","属性互转"] as const;
const pctDiff=(n:number)=>(n>=0?"+":"")+n.toFixed(2);
function Crest({name}:{name:string}) {
  const a=augments.get(name);
  return <span className="sea-icon" title={a?.description ?? name}>{a && <AugmentCrest augmentId={a.id} name={name} tier={a.tier} iconUrl={a.iconUrl} cdnFallbackUrl={a.cdnFallbackUrl}/>}<span>{name}</span></span>;
}

function LoopCalculator() {
  const [values,setValues]=useState([0,0,0,0]);
  const [a,b,ab,ba]=values;
  const result=conversion(a,b,ab/100,ba/100);
  return <div className="sea-loop">
    <h3>双向转换试算</h3>
    <p>输入初始属性与两条换算率。按每轮新增部分继续转换，可用于法力和法强等属性的理论试算。</p>
    <div>{["初始属性 A","初始属性 B","A 转为 B (%)","B 转为 A (%)"].map((label,i)=>
      <label key={label}>{label}<input min={0} max={1000000} step="any" type="number" value={values[i] || ""}
        placeholder="0" onChange={e=>setValues(values.map((n,k)=>i===k ? Math.min(1000000,Math.max(0,Number(e.target.value))) : n))}/></label>)}</div>
    <strong>{result ? "最终 A  "+result.a.toFixed(2)+"   ·   最终 B  "+result.b.toFixed(2)+"   ·   每轮保留 "+rates(result.gain*100) : "两项换算率乘积 ≥ 1，模型不收敛"}</strong>
    <p>A = (初始 A + 初始 B × B 转 A) ÷ (1 − 两项换算率乘积)。不包含游戏内上限、取整和特殊被动。</p>
  </div>;
}

type Hero = typeof heroes[number];
function heroRank(h:Hero,q:string) {
  if ([h.name,h.title,h.key,String(h.id),...getChampionNicknames(h.key)].some(s=>s.toLowerCase()===q)) return 0;
  return h.name.startsWith(q) ? 1 : 2;
}

function HeroSearch({value,onChange,label,filter,setFilter,placeholder="搜英雄 / 同音字 / 外号 / 英文"}:{
  value:number; onChange:(id:number)=>void; label:string;
  filter?:string; setFilter?:(text:string)=>void; placeholder?:string;
}) {
  const [local,setLocal]=useState("");
  const [open,setOpen]=useState(false);
  const [index,setIndex]=useState(0);
  const input=useRef<HTMLInputElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const id=useId();
  const text=filter ?? local;
  const query=text.trim().toLowerCase();
  const selected=heroes.find(h=>h.id===value);
  const hits=query ? heroes.filter(h=>matchChampionSearch(h,query))
    .sort((a,b)=>heroRank(a,query)-heroRank(b,query)) : heroes;
  const expanded=open && (hits.length>0 || !setFilter);
  const update=(next:string)=>{
    (setFilter ?? setLocal)(next);
    setIndex(0);
    if(list.current) list.current.scrollTop=0;
  };
  const choose=(h:Hero)=>{
    onChange(h.id);
    update("");
    setOpen(false);
    input.current?.focus();
  };
  return <div className="sea-picker" onBlur={e=>{
    if(!e.currentTarget.contains(e.relatedTarget)) {
      setOpen(false);
      if(!setFilter) update("");
    }
  }}>
    <button type="button" className="sea-current" aria-label={"切换"+label} aria-expanded={expanded}
      title={selected?.title} onClick={()=>{
        if (!expanded) {update("");input.current?.focus();}
        setOpen(!expanded);
      }}>
      <ChampionAvatar champRef={value} size="sm"/>
      <span>{selected?.name}</span><ChevronDown size={13}/>
    </button>
    <Search size={15} aria-hidden/>
    <input ref={input} role="combobox" aria-label={label} autoComplete="off" aria-autocomplete="list"
      aria-controls={expanded?id:undefined} aria-expanded={expanded}
      aria-activedescendant={expanded && hits[index]?id+"-"+index:undefined}
      value={text} placeholder={placeholder}
      onClick={()=>setOpen(true)}
      onChange={e=>{update(e.target.value);setOpen(true);}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing || e.keyCode===229) return;
        if(e.key==="Escape" && (open || text)){
          e.preventDefault();e.stopPropagation();update("");setOpen(false);
        } else if(e.key==="Enter" && expanded && hits[index]){
          e.preventDefault();choose(hits[index]);
        } else if((e.key==="ArrowDown" || e.key==="ArrowUp") && hits.length){
          e.preventDefault();
          const step=e.key==="ArrowDown"?1:-1;
          const next=expanded ? (index+step+hits.length)%hits.length : step>0?0:hits.length-1;
          setOpen(true);setIndex(next);
          requestAnimationFrame(()=>list.current?.children[next]?.scrollIntoView({block:"nearest"}));
        }
      }}/>
    {text && <button aria-label={"清空"+label+"搜索"} onClick={()=>{update("");setOpen(false);input.current?.focus();}}><X size={14}/></button>}
    {expanded && <div className="sea-hits" id={id} ref={list} role="listbox" aria-label={label+"结果"}
      onMouseDown={e=>e.preventDefault()}>
      {hits.map((h,i)=><button key={h.id} role="option" id={id+"-"+i} type="button" tabIndex={-1}
        data-active={index===i} aria-selected={h.id===value} onClick={()=>choose(h)}>
        <ChampionAvatar champRef={h.id} size="sm"/><strong>{h.name}</strong><span>{h.title}</span>
        {h.id===value && <Check size={15}/>}
      </button>)}
      {!hits.length && <p>没有找到英雄，试试外号或英文名</p>}
    </div>}
  </div>;
}

function HeroCompare({hero,other}:{hero:number;other:number}) {
  const left=sheets[hero].stats,right=sheets[other].stats;
  const format=(v:number,i:number)=>i===0||i===1 ? rates(v) : i===3 ? v.toFixed(2) : v.toLocaleString("zh-CN");
  return <div className="sea-compare">{["胜率","选取率","样本场次","KDA","场均对英雄伤害","场均承伤"].map((label,i)=>{
    const total=left[i]+right[i];
    return <div key={label}><span>{format(left[i],i)}</span><div>{label}
      <div className="sea-bar"><i style={{width:(total ? 100*left[i]/total : 50)+"%"}}/></div></div>
      <span>{format(right[i],i)}</span></div>;
  })}</div>;
}

function Explorer({initial}:{initial:number}) {
  const [hero,setHero]=useState(initial);
  const [other,setOther]=useState(initial===13?145:13);
  const [tab,setTab]=useState<number>(0);
  const [filter,setFilter]=useState("");
  const [stage,setStage]=useState(0);
  const [reverse,setReverse]=useState("");
  const [page,setPage]=useState(0);
  const [sort,setSort]=useState("推荐");
  const sheet=sheets[hero];
  const query=filter.trim();
  const change=()=>{setPage(0);setReverse("");setFilter("");setStage(0);setSort("推荐");};
  const pool=stage ? sheet.stages[stage-1] : sheet.pool;
  const reverseRows=reverse ? heroes.flatMap(h=>{
    const row=sheets[h.id].pool.find(a=>byAugment(a[0])===reverse);
    return row && matchChampionSearch(h,query) ? [{id:h.id,name:h.name,win:row[1],pick:row[2],n:row[3]}] : [];
  }).sort((a,b)=>b.n-a.n) : [];
  const rows=tab===0 ? matchingPairs(hero,[]).map(p=>({...p,search:p.first+p.second,
    body:<><Crest name={p.first}/><span>＋</span><Crest name={p.second}/></>})) :
    tab===1 ? matchingGear(hero,[]).map(l=>({...l,search:l.augment+l.item,
      body:<><Crest name={l.augment}/><span>→</span><ItemIcon itemRef={l.id}/><span>{l.item}</span></>})) :
    reverse ? reverseRows.map(r=>({...r,search:r.name,body:<><ChampionAvatar champRef={r.id} size="sm"/>{r.name}</>})) :
    pool.map(([id,win,pick,n])=>({win,pick,n,search:byAugment(id),
      body:<button title="查看其他英雄的同一强化数据" onClick={()=>{change();setReverse(byAugment(id));}}><Crest name={byAugment(id)}/> <ChevronRight size={14}/></button>}));
  const visible=reverse ? rows : rows.filter(r=>r.search.includes(query));
  if(sort!=="推荐") visible.sort((a,b)=>sort==="胜率" ? b.win-a.win : sort==="选取" ? b.pick-a.pick : b.n-a.n);
  const pages=Math.max(1,Math.ceil(visible.length/5));
  return <>
    <nav>{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>{change();setTab(i);}}>{t}</button>)}</nav>
    {tab!==4 && <div className="sea-options">
      {reverse ? <><button onClick={change}>‹ {reverse} · 返回强化池</button>
        <input type="search" aria-label="反查英雄" placeholder="搜英雄 / 外号 / 英文" value={filter}
          onChange={e=>{setFilter(e.target.value);setPage(0);}}/></> :
        <HeroSearch key={tab} label="海斗英雄" value={hero} onChange={id=>{setPage(0);setHero(id);}}
          filter={tab===3 ? undefined : filter}
          setFilter={tab===3 ? undefined : text=>{setFilter(text);setPage(0);}}
          placeholder={tab===3 ? undefined : tab===1 ? "搜英雄、外号、强化或装备" : "搜英雄、外号或强化"}/>}
      {tab===3 ? <><b>VS</b><HeroSearch label="对比英雄" value={other} onChange={setOther}/></> : <>
        {tab===2 && !reverse && <select aria-label="选择轮次" value={stage} onChange={e=>{setPage(0);setStage(Number(e.target.value));}}>
          <option value={0}>全部轮次</option>{[1,2,3,4].map(k=><option key={k} value={k}>第 {k} 轮 · 前六</option>)}</select>}
        <select aria-label="排序" value={sort} onChange={e=>{setPage(0);setSort(e.target.value);}}>{["推荐","胜率","选取","场次"].map(s=><option key={s}>{s}</option>)}</select>
      </>}
    </div>}
    {tab===4 ? <LoopCalculator/> : tab===3 ? <HeroCompare hero={hero} other={other}/> :
      <><div className="sea-row sea-head"><span>{reverse?"适用英雄":tab===0?"双强化 · 仅收录来源前十":tab===1?"单强化 × 装备":"点击强化反查英雄"}</span><span>胜率</span><span>{tab===1?"联动差¹":"选取率"}</span><span>样本场次</span></div>
      {visible.slice(page*5,page*5+5).map((r,i)=><div className="sea-row" key={i}>
        <div>{r.body}</div><b>{rates(r.win)}</b>
        <span>{"delta" in r && typeof r.delta==="number" ? pctDiff(r.delta) : rates(r.pick)}</span>
        <span title={r.n<100?"样本较少，谨慎参考":count(r.n)}>{r.n<100?"* ":""}{r.n.toLocaleString("zh-CN")}</span></div>)}
      {!visible.length && <p className="sea-empty">没有匹配的记录，请调整筛选条件</p>}
      <footer><span>{tab===1?"¹ 来源提供的差值，单位为百分点。":tab===2?"选取率与刷新概率不同。":"仅统计同英雄、同局选到这两项的记录。"} * 少于 100 场</span>
        <button disabled={!page} aria-label="上页" onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button>{page+1} / {pages}
        <button disabled={page+1>=pages} aria-label="下页" onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button></footer></>}
  </>;
}

export function SeaLab({hero}:{hero:number}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  return <>
    <button className="rk-tool-btn" onClick={()=>{setOpen(true);ref.current?.showModal();}}><ChartNoAxesColumn size={14}/>海斗图鉴</button>
    <dialog ref={ref} className="sea-lab" aria-label="海斗图鉴" onClose={()=>setOpen(false)}>
      <header><strong>海斗图鉴</strong><small>{sourceLine}</small><button aria-label="关闭海斗图鉴" onClick={()=>ref.current?.close()}><X size={18}/></button></header>
      {open && <Explorer initial={hero}/>}
    </dialog>
  </>;
}
