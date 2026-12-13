import { describe, it, expect } from "vitest";
import { ownedFromText, suggestGear } from "@/features/augments/BuildLab";
import { cooldownPlan } from "@/features/augments/Archmage";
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
  it("冷却返还分清施放端、目标端和未点技能",()=>{
    const rows=cooldownPlan([10,2,0,100],[100,0,0,0],0.5);
    expect(rows[0]).toMatchObject({value:5,refund:1.5});
    expect(rows[0].coverage.slice(0,3)).toEqual([null,1,null]);
    expect(Object.values(book.skills)).toHaveLength(173);
    expect(Object.values(book.skills).every(s=>s.length===4)).toBe(true);
  });
});
