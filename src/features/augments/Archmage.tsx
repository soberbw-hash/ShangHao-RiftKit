import { useRef, useState } from "react";
import { Calculator, X } from "lucide-react";
import { ChampionPicker } from "@/components/ChampionPicker";
import { ItemIcon } from "@/components/LoLAssets";
import { ITEMS_DB } from "@/data/knowledgeBase";
import data from "@/data/spellCooldowns.json";

const book: Record<string, {name: string; cd: number[]}[]> = data.skills;
const keys = ["Q", "W", "E", "R"];
const gear = ITEMS_DB.map(i => ({ ...i, haste: Number(i.stats.match(/(\d+)技能急速/)?.[1] ?? 0) }))
  .filter(i => i.haste && ["传说", "鞋类"].includes(i.tier)).sort((a,b) => b.haste - a.haste);
const boosts = [["循环往复", 60, -1], ["面包和黄油",100,0], ["面包和果酱",100,1], ["面包和奶酪",100,2], ["终极唤醒",30,3]] as const;

export function cooldownPlan(base: number[], haste: number[], gap: number) {
  const cd = base.map((value,i) => value * 100 / (100 + Math.max(0, haste[i] || 0)));
  return cd.map((value, i) => ({
    value, refund: value * 0.3,
    coverage: cd.map((target,j) => i === j || !target || !value || target <= gap ? null : value * 0.3 / (target-gap)),
  }));
}

export function Archmage({ hero }: { hero:number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id, setId] = useState(hero);
  const [ranks, setRanks] = useState<number[]>([]);
  const [manual, setManual] = useState(0);
  const [gap, setGap] = useState(0.25);
  const [bonus, setBonus] = useState<string[]>([]);
  const [items, setItems] = useState<number[]>([]);
  const skills = book[id] ?? [];
  const total = gear.filter(i => items.includes(i.id)).reduce((n,i) => n+i.haste, manual);
  const haste = skills.map((_, i) => boosts.reduce((n,[name, amount, idx]) =>
    n + (bonus.includes(name) && (idx === -1 || idx === i) ? amount : 0), total));
  const base = skills.map((spell,i) => spell.cd[(ranks[i] ?? spell.cd.length)-1] ?? 0);
  const plan = cooldownPlan(base, haste, gap);
  return <>
    <button className="rk-tool-btn" onClick={() => { if (id !== hero) { setId(hero); setRanks([]); } dialog.current?.showModal(); }}>
      <Calculator size={14} />大法师计算器
    </button>
    <dialog ref={dialog} className="archmage" aria-label="大法师计算器">
      <header><div><strong>大法师</strong> · 技能冷却试算</div>
        <button aria-label="关闭计算器" onClick={() => dialog.current?.close()}><X size={18}/></button></header>
      <div className="rk-controls">
        <div className="min-w-0 flex-1"><ChampionPicker value={id} onChange={v => { setId(v); setRanks([]); }} ariaLabel="计算英雄" /></div>
        <label>额外急速 <input type="number" min={0} max={999} value={manual} onChange={e=>setManual(Math.max(0,Math.min(999,Number(e.target.value))))}/></label>
        <label>间隔（秒） <input type="number" min={0} max={10} step={0.05} value={gap} onChange={e=>setGap(Math.max(0,Math.min(10,Number(e.target.value))))}/></label>
      </div>
      <div className="rk-boosts">{boosts.map(([name,n,i])=><button key={name} aria-pressed={bonus.includes(name)}
        onClick={()=>setBonus(bonus.includes(name)?bonus.filter(x=>x!==name):[...bonus,name])}>{name} · {keys[i] ?? "全"} +{n}</button>)}</div>
      <div className="rk-controls">
        <select aria-label="选择急速装备" value="" disabled={items.length>=6} onChange={e=>{ if(e.target.value) setItems([...items,Number(e.target.value)]); }}>
          <option value="">急速装备 · {items.length}/6</option>
          {gear.map(i=><option key={i.id} value={i.id} disabled={items.includes(i.id)}>{i.name} +{i.haste}</option>)}
        </select>
        {items.map(n=><button key={n} title="点击移除" onClick={()=>setItems(items.filter(x=>x!==n))}><ItemIcon itemRef={n} size="sm"/></button>)}
        <button className="ml-auto" onClick={()=>{setItems([]);setBonus([]);setManual(0);setGap(0.25);setRanks([]);}}>重置</button>
      </div>
      <table><thead><tr>{["施放技能","等级","急速","冷却","返还",...keys].map(k=><th key={k}>{k}</th>)}</tr></thead>
        <tbody>{plan.map(({value,refund,coverage},i)=><tr key={i}>
          <th>{keys[i]} · {skills[i].name}</th>
          <td><select aria-label={keys[i]+" 技能等级"} value={ranks[i] ?? skills[i].cd.length}
            onChange={e=>setRanks({...ranks,[i]:Number(e.target.value)})}>
            {Array.from({length:skills[i].cd.length+1},(_,j)=><option key={j} value={j}>{j||"关"}</option>)}</select></td>
          <td>{haste[i]}</td><td>{value ? value.toFixed(2) : "—"}</td><td><b>{refund ? refund.toFixed(2) : "—"}</b></td>
          {coverage.map((v,j)=><td key={j} data-ready={v!==null && v>=1}>{v===null ? "·" : v>=1 ? "可刷新" : Math.floor(100*v)+"%"}</td>)}
        </tr>)}</tbody>
      </table>
      <p>读横行看施放，读竖列看目标。实际冷却 = 基础冷却 × 100 ÷（100 + 急速）。返还按 30% 试算，比例表示能抵消目标剩余冷却的多少。</p>
      <p>仅在随机命中该目标时成立。未模拟自身重置、条件被动和特殊充能。技能数据来自 Riot {data.patch}，默认满级。</p>
    </dialog>
  </>;
}
