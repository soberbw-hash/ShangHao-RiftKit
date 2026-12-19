import { describe, it, expect } from "vitest";
import { suggestGear } from "@/features/augments/suggestGear";
import { readRewards, mergeRewards } from "@/features/augments/owned";
const ownedFromText=(lines:string[])=>readRewards(lines.map((text,i)=>({text, centerX:0,centerY:i})))[0];
import { matchingGear, matchingPairs, sheets, conversion } from "@/features/augments/seaStats";
import { cooldownPlan, analyzeArchmageLoops, evaluateSelectedLoop } from "@/features/augments/Archmage";
import book from "@/data/spellCooldowns.json";

describe("海斗强化配装与冷却试算",()=>{
  it("候选不入账，结果校验品质及名称",()=>{
    expect(ownedFromText(["质变：棱彩阶","珠光护手","老练狙神"])).toBeUndefined();
    expect(ownedFromText(["质变：棱彩阶 → 珠光护手"])).toEqual({name:"珠光护手",from:"质变：棱彩阶"});
    expect(ownedFromText(["质变：棱彩阶 → 老练狙神"])).toBeUndefined();
    expect(ownedFromText(["已获得：珠光护手"])?.name).toBe("珠光护手");
    expect(ownedFromText(["已选择 未知强化"])).toBeUndefined();
    const items=suggestGear(13,[{name:"珠光护手"}]);
    expect(items[0].reason).toContain("暴击");
    expect(new Set(items.map(i=>i.name)).size).toBe(items.length);
  });
  it("冷却返还分清施放端、目标端和未点技能，并能直接给出互刷所需急速结论",()=>{
    const rows=cooldownPlan([10,2,0,100],[100,0,0,0],0.5);
    expect(rows[0]).toMatchObject({value:5,refund:1.5});
    expect(rows[0].coverage.slice(0,3)).toEqual([null,1,null]);
    const loop = analyzeArchmageLoops([4, 4, 8, 60], [100, 100, 100, 100], 0.45);
    expect(loop.bestPair?.ready).toBe(false);
    expect(loop.bestPair?.neededExtraHaste).toBeGreaterThan(0);
    const loopReady = analyzeArchmageLoops([3, 3, 8, 60], [200, 200, 100, 100], 0.45);
    expect(loopReady.bestPair?.ready).toBe(true);
    const sel = evaluateSelectedLoop([7, 6, 12, 100], [50, 50, 50, 50], 0.5, [0, 1]);
    expect(sel.validIndices).toEqual([0, 1]);
    expect(sel.details).toHaveLength(2);
    expect(sel.ready).toBe(false);
    expect(sel.neededExtraHaste).toBeGreaterThan(0);
    const selReady = evaluateSelectedLoop([7, 6, 12, 100], [450, 450, 50, 50], 0.5, [0, 1]);
    expect(selReady.ready).toBe(true);
    expect(Object.values(book.skills)).toHaveLength(173);
    expect(Object.values(book.skills).every(s=>s.length===4)).toBe(true);
  });
});

describe("质变和海斗实测数据",()=>{
  it("识别被 OCR 误读的箭头、黄金品级和混沌双结果",()=>{
    expect(ownedFromText(["质变：棱彩阶乛珠光护手"])?.name).toBe("珠光护手");
    expect(ownedFromText(["质变：黄金阶一老练狙神"])?.name).toBe("老练狙神");
    expect(ownedFromText(["已获得：未知强化"])).toBeUndefined();
    const lines=[{text:"质变：混沌 → 珠光护手、老练狙神",centerX:.5,centerY:.45}];
    const next=mergeRewards([{name:"质变：混沌"}],readRewards(lines));
    expect(next.map(c=>c.name)).toEqual(["珠光护手","老练狙神"]);
    expect(mergeRewards(next,readRewards(lines))).toBe(next);
    expect(mergeRewards(next,[{name:"质变：混沌"}])).toBe(next);
  });
  it("分行奖励必须相邻且唯一",()=>{
    const head={text:"已获得",centerX:.5,centerY:.18};
    const result={text:"大法师",centerX:.5,centerY:.26};
    expect(readRewards([head,result])[0]?.name).toBe("大法师");
    expect(readRewards([head,{...result,centerX:.8}])).toEqual([]);
    expect(readRewards([head,result,{...result,text:"珠光护手"}])).toEqual([]);
  });
  it("英雄和来源分开，装备联动与双卡组合各用独立分母",()=>{
    expect(Object.keys(sheets)).toHaveLength(173);
    for(const hero of Object.keys(sheets).map(Number)) {
      for(const r of [...matchingPairs(hero,[]),...matchingGear(hero,[])]) {
        expect(r.n>0 && r.win>=0 && r.win<=100 && ("first" in r ? !!r.first && !!r.second : !!r.item && !!r.augment)).toBe(true);
      }
    }
    expect(matchingGear(13,[{name:"珠光护手"}])).toContainEqual(expect.objectContaining({item:"毁坏仪式",win:57.34,n:7359}));
    expect(matchingPairs(13,[{name:"由心及物"},{name:"巫妖大脑"}])[0]).toMatchObject({hits:2,win:69.69,n:24649});
    expect(matchingGear(13,[{name:"未知"}])).toEqual([]);
    expect(conversion(100,100,1,1)).toBeNull();
    expect(conversion(100,0,.5,1)).toMatchObject({a:200,b:100});
  });
});
