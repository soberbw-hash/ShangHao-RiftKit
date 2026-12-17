type Bounds = { width:number; height:number; draft:boolean };
type Anchor = { centerX:number; centerY:number };
type Spec = {x:number; y:number; w:number; h:number; first:string; second:string; color:string; card?:boolean};

// 物理像素布局，避开头像、换位按钮、召唤师技能和下一行的分割线。
// 高度取 .024H（Rust 侧上限 H/40），两行信息：档位+胜率 / 红绿点+备注。
export function teamBox({width,height}:Bounds, floor:number) {
  return {x:Math.round(width*.1),y:Math.round(height*(.218+(floor-1)*.108)),
    w:Math.min(460,Math.round(width*.137)),h:Math.min(54,Math.round(height*.024))};
}

/**
 * 徽章相对「卡中心距」的收窄比例。
 *
 * space 量的是相邻两张卡「中心到中心」的距离（含卡间缝隙），直接拿它当徽章宽度
 * 会让徽章比卡片本体还宽、左右探出卡框。收窄到 0.82 后徽章落在卡片正下方边框内，
 * 相邻徽章之间也留出呼吸缝。选人三选一与局内强化三选一共用同一比例。
 */
const CARD_BADGE_RATIO = 0.82;

/**
 * 选人顶部「可用」备战席（最多 10 格）头像正下方的胜率小药丸。
 *
 * 备战席在客户端窗口中上部（y 约 0.075~0.145 是头像本体），
 * 药丸紧贴头像下沿：y 落在 0.148H，整颗高度不超过 0.175H，
 * 不压下方紧挨着的倒计时数字与换人点击区。
 */
export function benchBox({width,height}:Bounds,index:number) {
  const slots=10;
  const left=.16, span=.68;
  const slotW=width*span/slots;
  const w=Math.min(124,Math.floor(slotW*.92));
  const h=Math.min(22,Math.round(height*.018));
  const x=Math.round(width*left+(index+.5)*slotW-w/2);
  const y=Math.round(height*.148);
  return {x,y,w,h};
}

export function cardBox({width,height,draft}:Bounds,cards:Anchor[],index:number) {
  const c=cards[index];
  const space=cards.reduce((gap,m,i)=>i ? Math.min(gap,m.centerX-cards[i-1].centerX) : gap,.30);
  const w=Math.min(430,Math.floor(width*.72*space*CARD_BADGE_RATIO)-6);
  const h=Math.min(68,Math.round(height*.035));
  // OCR 名称中心是局部坐标。统一取本排最靠上的标题，标签放在图标和标题之间。
  const title=.31+Math.min(...cards.map(m=>m.centerY))*.36;
  return {x:Math.round(width*(.14+c.centerX*.72)-w/2),
    y:Math.round(height*(draft ? .412+c.centerY*.36 : Math.max(.25,title-.066))),w,h};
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
  tier:string; rate:string;
  /** 最近几场胜负（true=胜）；按时间倒序，最多 5 个 */
  dots:boolean[];
  note:string;
}

/**
 * 选人界面左侧的队友卡片：马力档位 + 胜率在上，红绿战绩点 + 备注在下。
 * 配色沿用 --hud-* 色板：胜点海克斯青、负点危险红，档位色条与 Tab 附着条一致。
 */
export function teamCard({x,y,w,h,tone,tier,rate,dots,note}:TeamCardSpec) {
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const theme=getComputedStyle(document.documentElement);
  const ink=(t:string)=>theme.getPropertyValue("--hud-"+t).trim();
  const toneColor=ink(tone)||ink("aqua");
  const font=(weight:number,size:number)=>`${weight} ${size}px "Microsoft YaHei UI", sans-serif`;
  const r=Math.max(2,Math.round(h*.16));

  ctx.beginPath(); ctx.roundRect(.5,.5,w-1,h-1,r);
  const bg=ctx.createLinearGradient(0,0,w,0);
  bg.addColorStop(0,ink("start")); bg.addColorStop(1,ink("end"));
  ctx.fillStyle=bg; ctx.fill();

  ctx.save(); ctx.clip();
  ctx.fillStyle=toneColor;
  ctx.fillRect(0,0,Math.max(2,Math.round(h*.075)),h);
  ctx.restore();

  ctx.beginPath(); ctx.roundRect(.5,.5,w-1,h-1,r);
  ctx.strokeStyle=ink("divider"); ctx.lineWidth=1; ctx.stroke();

  const barW=Math.max(2,Math.round(h*.075));
  const padX=barW+Math.round(h*.14);
  const topSize=Math.max(10,Math.round(h*.36));
  const smallSize=Math.max(8,Math.round(h*.24));
  const maxW=w-padX-Math.round(h*.14);

  // 顶行：档位（强调色）+ 胜率（暖白）
  ctx.textBaseline="middle"; ctx.textAlign="left";
  ctx.font=font(700,topSize);
  const tierMax=maxW*.6;
  const tierText=fitText(ctx,tier,tierMax);
  ctx.fillStyle=toneColor;
  ctx.fillText(tierText,padX,Math.round(h*.31));
  const tierW=Math.min(ctx.measureText(tierText).width,tierMax);
  ctx.fillStyle=ink("ink");
  ctx.fillText(rate,Math.round(padX+tierW+h*.14),Math.round(h*.31),Math.max(10,maxW-tierW-h*.14));

  // 底行：红绿圆点 + 备注
  const dotR=Math.max(1.6,h*.07);
  const dotGap=h*.24;
  const y2=Math.round(h*.72);
  let cx=padX+dotR;
  for(const win of dots){
    ctx.beginPath(); ctx.arc(cx,y2,dotR,0,Math.PI*2);
    ctx.fillStyle=win?ink("aqua"):ink("danger");
    ctx.fill();
    cx+=dotGap;
  }
  ctx.font=font(400,smallSize);
  ctx.fillStyle=ink("sub");
  const noteX=dots.length?Math.round(cx-dotR+h*.14):padX;
  ctx.fillText(fitText(ctx,note,Math.max(10,w-noteX-Math.round(h*.1))),noteX,y2);

  const data=ctx.getImageData(0,0,w,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x,y,w,h,pixels:btoa(raw)};
}

// 画完再交给 Windows 显示，WebView 无需先显示空白帧。
export function badge({x,y,w,h,first,second,color,card}:Spec) {
  const canvas=document.createElement("canvas");
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const theme=getComputedStyle(document.documentElement);
  const ink=(token:string)=>theme.getPropertyValue("--hud-"+token).trim();
  ctx.beginPath();
  ctx.roundRect(0,0,w,h,h*.24);
  const fill=ctx.createLinearGradient(0,0,w,0);
  fill.addColorStop(0,ink("start"));
  fill.addColorStop(1,ink("end"));
  ctx.fillStyle=fill;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle=ink(color);
  ctx.fillRect(0,0,Math.ceil(h*.11),h);
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.font="600 "+Math.round(h*(card ? .52 : .68))+"px Microsoft YaHei UI, sans-serif";
  ctx.fillStyle=ink(color);
  if(second){
    ctx.fillStyle=ink("divider");
    ctx.fillRect(Math.floor(w*.5),h*.22,1,h*.56);
    ctx.fillStyle=ink(color);
    ctx.fillText(first,w*.26,h*.51,w*.43);
    ctx.fillStyle=ink("muted");
    ctx.fillText(second,w*.75,h*.51,w*.45);
  } else {
    // 只有一段文字时整条居中，不画中间分隔线（备战席胜率药丸就是这种）
    ctx.fillText(first,w*.5,h*.51,w*.86);
  }
  const data=ctx.getImageData(0,0,w,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x,y,w,h,pixels:btoa(raw)};
}
