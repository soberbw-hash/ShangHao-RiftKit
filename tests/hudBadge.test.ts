import { describe, expect, it } from "vitest";
import { teamBox, cardBox } from "@/features/augments/hudBadge";

describe("选人提示的物理像素边界", () => {
  it.each([[1280,720],[1600,900],[1920,1080],[2400,1350],[2560,1440],[3840,2160]])("%i × %i 不压头像或下一楼", (width,height) => {
    for(let floor=1; floor<=5; floor++) {
      const bounds={width,height,draft:true};
      const r=teamBox(bounds,floor);
      expect(r.x).toBeGreaterThan(width*.09);
      expect(r.x+r.w).toBeLessThan(width*.24);
      expect(r.y+r.h).toBeLessThan(height*(.246+(floor-1)*.108));
      expect(r.h).toBeLessThanOrEqual(height/40);
      expect(r.y+r.h).toBeLessThan(teamBox(bounds,floor+1).y);
    }
  });
  it.each([720,1080,1440,2160])("局内 %i 标签在标题上方留白，避开多行说明",height=>{
    const cards=[.2,.5,.8].map((centerX,i)=>({centerX,centerY:.32+i*.01}));
    const rows=cards.map((_,i)=>cardBox({width:Math.round(height*16/9),height,draft:false},cards,i));
    expect(new Set(rows.map(r=>r.y)).size).toBe(1);
    expect(rows[0].y+rows[0].h).toBeLessThan(height*(.31+.32*.36-.025));
  });
  it("强化卡标签各自独立",()=>{
    const cards=[.2,.5,.8].map(centerX=>({centerX,centerY:.5}));
    const labels=cards.map((_,i)=>cardBox({width:1920,height:1080,draft:false},cards,i));
    expect(labels[0].x+labels[0].w).toBeLessThan(labels[1].x);
    expect(labels[1].x+labels[1].w).toBeLessThan(labels[2].x);
    expect(labels[1].x+labels[1].w/2).toBeCloseTo(960,0);
  });
});
