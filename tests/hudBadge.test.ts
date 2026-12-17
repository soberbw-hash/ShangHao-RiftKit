import { describe, expect, it } from "vitest";
import { teamBox, cardBox, benchBox, tabBoxes } from "@/features/augments/hudBadge";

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
  it.each([720,1080,1440,2160])("选人三选一 %i 徽章收在卡片正下方、不超出卡距", height=>{
    const width=Math.round(height*16/9);
    const cards=[.2,.5,.8].map(centerX=>({centerX,centerY:.5}));
    // 相邻卡中心距（与 cardBox 内 space 的口径一致：宽度先乘 .72 再乘归一化间距）
    const gap=width*.72*(cards[1].centerX-cards[0].centerX);
    const rows=cards.map((_,i)=>cardBox({width,height,draft:true},cards,i));
    for(const r of rows){
      expect(r.w).toBeLessThanOrEqual(Math.floor(gap*0.85));
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x+r.w).toBeLessThanOrEqual(width);
    }
    expect(rows[0].x+rows[0].w).toBeLessThan(rows[1].x);
    expect(rows[1].x+rows[1].w).toBeLessThan(rows[2].x);
    // 收窄后仍然以对应卡片中心为中心
    expect(rows[1].x+rows[1].w/2).toBeCloseTo(width*(.14+.5*.72),0);
  });
  it.each([720,1080,1440,2160])("备战席 %i 胜率药丸贴头像下沿、不压计时、互不重叠", height=>{
    const width=Math.round(height*16/9);
    const boxes=Array.from({length:10},(_,i)=>benchBox({width,height,draft:true},i));
    for(const b of boxes){
      expect(b.x).toBeGreaterThanOrEqual(width/8);
      expect(b.x+b.w).toBeLessThanOrEqual(width*7/8);
      expect(b.y).toBeGreaterThan(height*0.14);
      expect(b.y+b.h).toBeLessThanOrEqual(height*0.18);
      expect(b.h).toBeLessThanOrEqual(height/40);
      expect(b.h).toBeGreaterThanOrEqual(12);
    }
    for(let i=0;i<9;i++) expect(boxes[i].x+boxes[i].w).toBeLessThan(boxes[i+1].x);
    // 10 格整体在屏幕正中
    expect((boxes[4].x+boxes[4].w+boxes[5].x)/2).toBeCloseTo(width/2,0);
  });

  it.each([[1080, 0.5],[1080, 1],[1080, 1.5],[1440, 1],[2160, 1.25]])("Tab 附着条 %ipx × scale %f 落在安全带内且左右不重叠", (height, scale)=>{
    const width=Math.round(height*16/9);
    const { order, chaos } = tabBoxes({width,height},{scale,mirrored:false});
    expect(order).toHaveLength(5);
    expect(chaos).toHaveLength(5);
    for(const col of [order,chaos]){
      for(let i=0;i<5;i++){
        const b=col[i];
        expect(b.h).toBeLessThanOrEqual(Math.floor(height/16));
        expect(b.y).toBeGreaterThanOrEqual(Math.floor(height/6));
        expect(b.y+b.h).toBeLessThanOrEqual(Math.floor(height*5/6));
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x+b.w).toBeLessThanOrEqual(width);
        if(i) expect(col[i-1].y+col[i-1].h).toBeLessThanOrEqual(b.y);
      }
    }
    // 左列在屏幕左半边、右列在右半边，两列之间留出官方面板的位置
    expect(order[0].x+order[0].w).toBeLessThan(width/2);
    expect(chaos[0].x).toBeGreaterThan(width/2);
    // 五行行距均匀
    expect(order[1].y-order[0].y).toBe(order[2].y-order[1].y);
  });
  it("计分板镜像时交换左右队伍", ()=>{
    const bounds={width:1920,height:1080};
    const normal=tabBoxes(bounds,{scale:1,mirrored:false});
    const mirrored=tabBoxes(bounds,{scale:1,mirrored:true});
    expect(mirrored.order[0].x).toBe(normal.chaos[0].x);
    expect(mirrored.chaos[0].x).toBe(normal.order[0].x);
  });
});
