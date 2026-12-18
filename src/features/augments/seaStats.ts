import raw from "@/data/aramKit.json?raw";
import type { Choice } from "./owned";

type Sheet = {stats:number[]; pool:number[][]; stages:number[][][]; pairs:number[][]; links:number[][]};
const data = JSON.parse(raw) as {source:string;names:Record<number,string>;items:Record<number,string>;heroes:Record<number,Sheet>;patch:string;date:string};
export const sheets:Record<number,Sheet> = data.heroes;
const aNames:Record<number,string> = data.names;
const itemNames:Record<number,string> = data.items;
export const sourceLine="ARAMKit · "+data.patch+" · "+data.date+" · 全分段";
export const aramMeta={source:data.source,patch:data.patch,date:data.date,heroes:Object.keys(data.heroes).length};
export const rates=(n:number)=>n.toFixed(2)+"%";
export const count=(n:number)=>n.toLocaleString("zh-CN")+" 场";
export const byAugment=(id:number)=>aNames[id];
/** 该英雄在 ARAMKit 同源的基准胜率（%）；同源组合胜率必须以它为比较基准 */
export const aramHeroBase=(id:number):number|undefined=>sheets[id]?.stats?.[0];

export function matchingPairs(hero:number, choices:Choice[]) {
  const owned=new Set(choices.map(c=>c.name));
  return (sheets[hero]?.pairs??[]).map(([a,b,win,pick,n])=>({
    first:aNames[a],second:aNames[b],win,pick,n,
    hits:Number(owned.has(aNames[a]))+Number(owned.has(aNames[b])),
  })).filter(p=>!owned.size || p.hits).sort((a,b)=>b.hits-a.hits || b.win-a.win);
}

export function matchingGear(hero:number,choices:Choice[]) {
  const owned=new Set(choices.map(c=>c.name));
  return (sheets[hero]?.links??[]).map(([a,id,win,pick,n,delta])=>({
    augment:aNames[a],item:itemNames[id],id,win,pick,n,delta,
  })).filter(row=>!owned.size || owned.has(row.augment))
    .sort((a,b)=>Number(b.n>=100)-Number(a.n>=100) || b.delta-a.delta || b.n-a.n);
}

// 两种属性相互转换，系数为用户输入的边际换算率，不把它当作游戏内实际结算。
export function conversion(a:number,b:number,ab:number,ba:number) {
  const gain=ab*ba;
  if (![a,b,ab,ba].every(n=>Number.isFinite(n)&&n>=0) || gain>=1) return null;
  return {a:(a+b*ba)/(1-gain), b:(b+a*ab)/(1-gain),gain};
}
