type Bounds = { width:number; height:number; draft:boolean };
type Anchor = { centerX:number; centerY:number };
type Spec = {x:number; y:number; w:number; h:number; first:string; color:string};

// 物理像素布局，避开头像、换位按钮、召唤师技能和下一行的分割线。
// 单行战绩条：近 N 场胜率 / 近 5 场红绿点 / KDA，字号跟游戏内文字比例走（1350p 约 46px 高、20px 大字）。
export function teamBox({width,height}:Bounds, floor:number) {
  return {x:Math.round(width*.1),y:Math.round(height*(.218+(floor-1)*.108)),
    w:Math.min(460,Math.round(width*.137)),h:Math.min(64,Math.round(height*.034))};
}

/**
 * 徽章相对「卡中心距」的收窄比例。
 *
 * space 量的是相邻两张卡「中心到中心」的距离（含卡间缝隙），直接拿它当徽章宽度
 * 会让徽章比卡片本体还宽、左右探出卡框。收窄到 0.82 后徽章落在卡片正下方边框内，
 * 相邻徽章之间也留出呼吸缝。选人三选一与局内强化三选一共用同一比例。
 */
const CARD_BADGE_RATIO = 0.74;
/** 三选一卡片的固定中心间距（归一化到 72% 取景宽）。整个取景宽里三张卡均匀排布时恒为 0.235。 */
const CARD_SLOT_SPACING = 0.235;

/**
 * 顶部「可用」备战席实机标定（2400×1350 客户端窗口）：
 * 首格左 0.2705W、槽宽 92、间距 107、顶 23、槽高 90（均随 H 等比缩放）。
 */
const BENCH_LEFT = 0.2705;
const BENCH_SLOT_W = 92 / 1350;
const BENCH_PITCH = 107 / 1350;
const BENCH_TOP = 23 / 1350;
const BENCH_H = 90 / 1350;

function benchLayout(width: number, height: number) {
  const slotW = height * BENCH_SLOT_W;
  const pitch = height * BENCH_PITCH;
  return { slotW, pitch, left: width * BENCH_LEFT, top: height * BENCH_TOP, slotH: height * BENCH_H };
}

/**
 * 选人顶部「可用」备战席（10 格）每格头像正下方的小胜率条。
 * 位置与游戏内实际槽位对齐：槽底下方 3px，宽度与槽同宽。
 */
export function benchBox({ width, height }: Bounds, index: number) {
  const g = benchLayout(width, height);
  const w = Math.max(44, Math.round(g.slotW));
  const h = Math.max(18, Math.round(height * 0.026));
  const x = Math.round(g.left + index * g.pitch + (g.slotW - w) / 2);
  const y = Math.round(g.top + g.slotH + height * 0.007);
  return { x, y, w, h };
}

/**
 * 备战席每格头像左上角的档位角标（T1~T5）。
 * 压在槽位左上角，尺寸随分辨率缩放且不超过安全高度。
 */
export function benchCornerBox({ width, height }: Bounds, index: number) {
  const g = benchLayout(width, height);
  const size = Math.max(16, Math.round(g.slotW * 0.42));
  const x = Math.round(g.left + index * g.pitch + 2);
  const y = Math.round(g.top + 2);
  return { x, y, w: size, h: size };
}

/**
 * 单人自定义（队伍里只有自己）时，自己的战绩条紧贴左侧「英雄名 + 玩家名」右边，
 * 纵向与那一行居中（2400×1350 实测行中心 0.404H、名字右侧约 0.155W）。
 */
export function teamBoxSolo({ width, height }: { width: number; height: number }) {
  const w = Math.min(460, Math.round(width * 0.168));
  const h = Math.min(64, Math.max(34, Math.round(height * 0.036)));
  const centerY = Math.round(height * 0.404);
  return { x: Math.round(width * 0.155), y: centerY - Math.round(h / 2), w, h };
}

/** 三选一/四选一卡片中心间距（相对屏高） */
const INGAME_CARD_STEP_3 = 0.304;
const INGAME_CARD_STEP_4 = 0.324;

export function cardBox({width,height,draft}:Bounds,cards:Anchor[],index:number) {
  const c=cards[index];
  // 固定按三张卡的标准间距算宽度：OCR 偶尔只识别到 2 张或框抖动时宽度也不会忽长忽短
  const rawW=Math.min(560,Math.max(120,Math.floor(width*.72*CARD_SLOT_SPACING*CARD_BADGE_RATIO)-6));
  const w=rawW%2?rawW-1:rawW; // 偶数宽保证以卡片中心为轴对称，不出现 0.5px 偏移
  const h=Math.min(64,Math.round(height*.032));
  if (!draft) {
    // 局内强化三选一/四选一：横向按固定槽位对齐（OCR 抖动/悬停放大都不移动），纵向贴着卡内标题上方
    const count=cards.length>=4?4:3;
    const step=count===4?INGAME_CARD_STEP_4:INGAME_CARD_STEP_3;
    const centers=Array.from({length:count},(_,i)=>width/2+(i-(count-1)/2)*step*height);
    const globalX=width*(.14+c.centerX*.72);
    let slot=0;
    let best=Infinity;
    centers.forEach((cx,i)=>{const d=Math.abs(globalX-cx); if(d<best){best=d;slot=i;}});
    const titleY=.31+Math.min(...cards.map(m=>m.centerY))*.36;
    return {
      x:Math.round(centers[slot]-w/2),
      y:Math.round(height*(titleY-.058)),
      w,h,
    };
  }
  // 选人三选一：三张卡用同一行基准 Y，OCR 单个字框抖动也不会让底部标签高低不齐
  const draftCenterY=cards.reduce((sum,m)=>sum+m.centerY,0)/cards.length;
  const baseY=Math.round(height*(.412+draftCenterY*.36));
  // 往下让开卡牌底边框/选中光效（悬停放大后的位置也够），不再压在边框线上
  const y=baseY+Math.round(h*1.35);
  return {x:Math.round(width*(.14+c.centerX*.72)-w/2), y, w, h};
}

/** 按宽度截断文本并加省略号（canvas 的 maxWidth 会挤压字形，不好看） */
function fitText(ctx:CanvasRenderingContext2D,text:string,maxW:number):string {
  if(maxW<=0) return "";
  if(ctx.measureText(text).width<=maxW) return text;
  let lo=0,hi=text.length;
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    if(ctx.measureText(text.slice(0,mid)+"…").width<=maxW) lo=mid; else hi=mid-1;
  }
  return lo<=0?"":text.slice(0,lo)+"…";
}

export interface TeamCardSpec {
  x:number; y:number; w:number; h:number;
  tone:"gold"|"aqua"|"slate"|"danger";
  /** 近期样本场数 */
  games:number;
  /** 近期胜率，例如 "36.7%" */
  rate:string;
  /** 最近几场胜负（true=胜）；按时间倒序，最多 5 个 */
  dots:boolean[];
  /** KDA 文本，例如 "10.8" */
  kda:string;
}

/**
 * 选人界面左侧的队友卡片：近 N 场胜率（左）· 最近 5 场红绿点（中）· KDA（右）。
 * 三块横向均分整个卡片宽度，不再显示「上等马/大腿」这类文字标签。
 */
export function teamCard({x,y,w,h,tone,games,rate,dots,kda}:TeamCardSpec) {
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const theme=getComputedStyle(document.documentElement);
  const ink=(t:string)=>theme.getPropertyValue("--hud-"+t).trim();
  const toneColor=ink(tone)||ink("aqua");
  const font=(weight:number,size:number)=>`${weight} ${size}px "HarmonyOS Sans SC", "Microsoft YaHei UI", sans-serif`;
  const r=Math.max(5,Math.round(h*.26));

  // 底：深色渐变胶囊 + 顶部微高光 + 左侧档位色条
  ctx.beginPath(); ctx.roundRect(.5,.5,w-1,h-1,r);
  const bg=ctx.createLinearGradient(0,0,w,0);
  bg.addColorStop(0,ink("start")); bg.addColorStop(1,ink("end"));
  ctx.fillStyle=bg; ctx.fill();
  ctx.save(); ctx.clip();
  const sheen=ctx.createLinearGradient(0,0,0,h);
  sheen.addColorStop(0,"rgba(255,255,255,.07)"); sheen.addColorStop(.5,"rgba(255,255,255,0)");
  ctx.fillStyle=sheen; ctx.fillRect(0,0,w,h);
  ctx.fillStyle=toneColor;
  ctx.fillRect(0,0,Math.max(4,Math.round(h*.095)),h);
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(.5,.5,w-1,h-1,r);
  ctx.strokeStyle=ink("divider"); ctx.lineWidth=1; ctx.stroke();

  const barW=Math.max(4,Math.round(h*.095));
  const padL=barW+Math.round(h*.24);
  const padR=Math.round(h*.26);
  const big=Math.max(12,Math.round(h*.45));
  const small=Math.max(9,Math.round(h*.29));
  const gap=Math.max(4,Math.round(h*.12));
  const cy=Math.round(h*.51);
  ctx.textBaseline="middle";

  // 左：近 N 场 + 胜率
  ctx.textAlign="left";
  ctx.font=font(500,small);
  ctx.fillStyle=ink("sub");
  const label=`近 ${games} 场`;
  ctx.fillText(label,padL,cy);
  const labelEnd=padL+ctx.measureText(label).width;
  const rateNum=Number.parseFloat(rate);
  ctx.font=font(800,big);
  ctx.fillStyle=Number.isFinite(rateNum)&&rateNum>=50?ink("aqua"):ink("danger");
  const rateX=labelEnd+gap;
  ctx.fillText(rate,rateX,cy);
  const leftEnd=rateX+ctx.measureText(rate).width;

  // 右：KDA + 数值
  ctx.textAlign="right";
  ctx.font=font(800,big);
  ctx.fillStyle=ink("ink");
  ctx.fillText(kda,w-padR,cy);
  const kdaW=ctx.measureText(kda).width;
  const kdaLabelX=w-padR-kdaW-gap;
  ctx.font=font(500,small);
  ctx.fillStyle=ink("sub");
  ctx.fillText("KDA",kdaLabelX,cy);
  const rightStart=kdaLabelX-ctx.measureText("KDA").width;

  // 中：最近 5 场红绿点，居中在左右两组之间的空档
  const dotR=Math.max(3,Math.round(h*.14));
  const dotGap=Math.max(dotR*2+2,Math.round(h*.4));
  const mid=(leftEnd+rightStart)/2;
  let cx=Math.round(mid-((dots.length-1)*dotGap)/2);
  for(const win of dots){
    ctx.beginPath(); ctx.arc(cx,cy,dotR,0,Math.PI*2);
    ctx.fillStyle=win?ink("aqua"):ink("danger");
    ctx.fill();
    cx+=dotGap;
  }

  const data=ctx.getImageData(0,0,w,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x,y,w,h,pixels:btoa(raw)};
}

// 画完再交给 Windows 显示，WebView 无需先显示空白帧。
function hexToRgba(hex: string, alpha: number): string {
  let h = hex.trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = Number.parseInt(h.slice(0, 6), 16);
  const fn = "rgb" + "a";
  if (!Number.isFinite(n) || h.length < 6) return `${fn}(6, 22, 32, ${alpha})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `${fn}(${r}, ${g}, ${b}, ${alpha})`;
}

// 画完再交给 Windows 显示，WebView 无需先显示空白帧。
// 宽度按文字自适应（不再整条铺满卡宽，避免压到卡牌紫色边框），左右边缘羽化淡出。
export function badge({x,y,w,h,first,color}:Spec) {
  const theme=getComputedStyle(document.documentElement);
  const ink=(token:string)=>theme.getPropertyValue("--hud-"+token).trim();
  const probe=document.createElement("canvas").getContext("2d")!;
  const pad=Math.max(8,Math.round(h*.38));
  const split=first.indexOf(" · ");
  const head=split>0?first.slice(0,split):first;
  const tail=split>0?first.slice(split):"";
  const font=(size:number)=>`700 ${size}px "HarmonyOS Sans SC", "Microsoft YaHei UI", sans-serif`;
  let size=Math.max(12,Math.round(h*.5));
  const maxText=Math.max(24,w-pad*2);
  for(;size>=10;size--){
    probe.font=font(size);
    const tw=probe.measureText(head).width+probe.measureText(tail).width;
    if(tw<=maxText) break;
  }
  size=Math.max(10,size);
  probe.font=font(size);
  let headText=head;
  let tailText=tail;
  let totalW=probe.measureText(headText).width+probe.measureText(tailText).width;
  if(totalW>maxText&&tailText){
    const room=Math.max(12,maxText-probe.measureText(headText).width);
    tailText=fitText(probe,tailText,room);
    totalW=probe.measureText(headText).width+probe.measureText(tailText).width;
  }else if(totalW>maxText){
    headText=fitText(probe,headText,maxText);
    tailText="";
    totalW=probe.measureText(headText).width;
  }
  const aw=Math.min(w,Math.max(40,Math.ceil(totalW)+pad*2));
  const ax=x+Math.round((w-aw)/2);

  const canvas=document.createElement("canvas");
  canvas.width=aw;
  canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const r=Math.max(3,Math.round(h*.3));

  // 左右羽化淡出：中间实、两端渐隐，不再是一条硬黑框
  ctx.beginPath();
  ctx.roundRect(.5,.5,aw-1,h-1,r);
  const fill=ctx.createLinearGradient(0,0,aw,0);
  const startHex=ink("start"), endHex=ink("end"), dividerHex=ink("divider");
  fill.addColorStop(0,hexToRgba(startHex,.22));
  fill.addColorStop(.08,hexToRgba(startHex,.94));
  fill.addColorStop(.92,hexToRgba(endHex,.94));
  fill.addColorStop(1,hexToRgba(endHex,.22));
  ctx.fillStyle=fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const border=ctx.createLinearGradient(0,0,aw,0);
  border.addColorStop(0,hexToRgba(dividerHex,0));
  border.addColorStop(.12,hexToRgba(dividerHex,.55));
  border.addColorStop(.88,hexToRgba(dividerHex,.55));
  border.addColorStop(1,hexToRgba(dividerHex,0));
  ctx.strokeStyle=border;
  ctx.lineWidth=1;
  ctx.beginPath();
  ctx.roundRect(.5,.5,aw-1,h-1,r);
  ctx.stroke();
  ctx.restore();

  ctx.font=font(size);
  ctx.textBaseline="middle";
  ctx.textAlign="left";
  let tx=Math.round((aw-totalW)/2);
  ctx.fillStyle=ink(color)||ink("aqua");
  ctx.fillText(headText,tx,h*.53);
  tx+=ctx.measureText(headText).width;
  if(tailText){
    ctx.fillStyle=ink("ink");
    ctx.fillText(tailText,tx,h*.53);
  }
  const data=ctx.getImageData(0,0,aw,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x:ax,y,w:aw,h,pixels:btoa(raw)};
}

/**
 * 备战席头像左上角档位角标：实心色块 + T1~T5。
 * 色块用档位色，字形粗壮，缩到 20px 仍可辨认。
 */
export function benchCorner({x,y,w,h,grade,color}:{x:number;y:number;w:number;h:number;grade:string;color:string}) {
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const theme=getComputedStyle(document.documentElement);
  const ink=(t:string)=>theme.getPropertyValue("--hud-"+t).trim();
  const r=Math.max(4,Math.round(h*.24));
  const base=ink(color)||ink("aqua");
  // 档位色渐变块 + 深色外描边：压在任意英雄头像上都醒目
  ctx.beginPath(); ctx.roundRect(.5,.5,w-1,h-1,r);
  const grad=ctx.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,base);
  grad.addColorStop(1,hexToRgba(base,.82));
  ctx.fillStyle=grad; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle="rgba(255,255,255,.2)"; ctx.fillRect(0,0,w,Math.round(h*.42));
  ctx.restore();
  ctx.lineWidth=Math.max(1.5,Math.round(h*.06));
  ctx.strokeStyle=ink("start"); ctx.beginPath(); ctx.roundRect(.5,.5,w-1,h-1,r); ctx.stroke();
  ctx.fillStyle=ink("start");
  ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.font=`800 ${Math.round(h*(grade.length>1?.54:.68))}px "HarmonyOS Sans SC", "Microsoft YaHei UI", sans-serif`;
  ctx.fillText(grade,w*.5,h*.54,w*.9);
  const data=ctx.getImageData(0,0,w,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x,y,w,h,pixels:btoa(raw)};
}

/**
 * 备战席头像下方的胜率：无底条，仅带深色描边的粗字（绿=高/红=低）。
 * 字号跟「可用」等客户端文字比例走，并按槽宽自动收窄，长数字也不裁切。
 */
export function benchRate({x,y,w,h,rate,color}:{x:number;y:number;w:number;h:number;rate:number;color:string}) {
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const theme=getComputedStyle(document.documentElement);
  const ink=(t:string)=>theme.getPropertyValue("--hud-"+t).trim();
  ctx.textAlign="center"; ctx.textBaseline="middle";
  const text=rate.toFixed(1)+"%";
  const font=(size:number)=>`800 ${size}px "HarmonyOS Sans SC", "Microsoft YaHei UI", sans-serif`;
  let size=Math.max(12,Math.round(h*.78));
  for(;size>10;size--){
    ctx.font=font(size);
    if(ctx.measureText(text).width<=w*.96) break;
  }
  ctx.font=font(size);
  // 深色描边 + 轻阴影，压在游戏画面上也读得清
  ctx.lineJoin="round";
  ctx.shadowColor="rgba(2,8,14,.75)";
  ctx.shadowBlur=Math.max(2,Math.round(h*.1));
  ctx.shadowOffsetY=Math.max(1,Math.round(h*.04));
  ctx.lineWidth=Math.max(2.5,Math.round(size*.2));
  ctx.strokeStyle=ink("start");
  ctx.strokeText(text,w*.5,h*.52);
  ctx.shadowColor="transparent";
  ctx.shadowBlur=0; ctx.shadowOffsetY=0;
  ctx.fillStyle=ink(color)||ink("aqua");
  ctx.fillText(text,w*.5,h*.52);
  const data=ctx.getImageData(0,0,w,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x,y,w,h,pixels:btoa(raw)};
}
