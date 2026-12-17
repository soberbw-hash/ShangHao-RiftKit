type Bounds = { width:number; height:number; draft:boolean };
type Anchor = { centerX:number; centerY:number };
type Spec = {x:number; y:number; w:number; h:number; first:string; second:string; color:string; card?:boolean};

// 物理像素布局，避开头像、换位按钮、召唤师技能和下一行的分割线。
export function teamBox({width,height}:Bounds, floor:number) {
  return {x:Math.round(width*.1),y:Math.round(height*(.223+(floor-1)*.108)),
    w:Math.min(460,Math.round(width*.137)),h:Math.min(42,Math.round(height*.019))};
}

/**
 * 徽章相对「卡中心距」的收窄比例。
 *
 * space 量的是相邻两张卡「中心到中心」的距离（含卡间缝隙），直接拿它当徽章宽度
 * 会让徽章比卡片本体还宽、左右探出卡框。收窄到 0.82 后徽章落在卡片正下方边框内，
 * 相邻徽章之间也留出呼吸缝。选人三选一与局内强化三选一共用同一比例。
 */
const CARD_BADGE_RATIO = 0.82;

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
  ctx.fillStyle=ink("divider");
  ctx.fillRect(Math.floor(w*.5),h*.22,1,h*.56);
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.font="600 "+Math.round(h*(card ? .52 : .68))+"px Microsoft YaHei UI, sans-serif";
  ctx.fillStyle=ink(color);
  ctx.fillText(first,w*.26,h*.51,w*.43);
  ctx.fillStyle=ink("muted");
  ctx.fillText(second,w*.75,h*.51,w*.45);
  const data=ctx.getImageData(0,0,w,h).data;
  let raw="";
  for(let i=0;i<data.length;i+=8192) raw+=String.fromCharCode(...data.subarray(i,i+8192));
  return {x,y,w,h,pixels:btoa(raw)};
}
