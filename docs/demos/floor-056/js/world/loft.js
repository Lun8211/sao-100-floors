/**
 * 第 56 層 帕尼村與巨樹古道 — 閣樓與實體樓梯（世界大擴充）
 * 職責：每棟可進入建築的 2F 閣樓平台、沿側牆實體樓梯（踏階/扶手/
 *       斜坡支撐可走）、平台欄杆與樓梯側封口碰撞、閣樓小物。
 * 依賴（kernel 共享）：RB, CYL, beam, collideSeg, lanternHead, pop, push,
 *   put, supportBox, supportRamp
 * 匯出（kernel 共享）：buildLoft（interiors.js buildShell 呼叫）
 */

let kernel;
const ROLE_TINT = {home:0x7a4a3a, granary:0x8a6a3a, mason:0x5a4a38,
  gatekeeper:0x3d4a42, lodge:0x354a52, station:0x2e4a52};
function localToWorld(b, lx, lz){
  const c = Math.cos(b.ry), s = Math.sin(b.ry);
  return {x: b.x + lx*c + lz*s, z: b.z - lx*s + lz*c};
}

/* 閣樓+實體樓梯：側牆樓梯爬升後段平台，欄杆/側封口碰撞 */

function buildLoft(b){
  const hw = b.w/2, hd = b.d;
  const side = b.stairSide || 1;
  const loftY = 2.72, platD = 4.4;                  // 平台深度（2026-12-29b 擴大 2.6→4.4，後段整區閣樓）
  const stairX = side*(hw-1.02), z0 = -.55, z1 = -hd+platD;
  for(let i=0;i<10;i++)
    kernel.put("wood", kernel.RB(b.w-1.0,.1,.44,.015), 0,loftY-.05,-hd+.24+i*.44,{uvx:3,uv:1});
  kernel.put("log", kernel.RB(b.w-1.0,.2,.16,.02), 0,loftY-.16,z1);
  [-hw+.75,0,hw-.75].forEach(px=>{
    if(Math.abs(px-stairX)<.8) return;
    kernel.put("log", kernel.CYL(.09,.11,loftY,9), px,loftY/2,z1);
  });
  const gapX = side*(hw-1.7);
  const railSpans = side>0 ? [[-hw+.5,gapX]] : [[gapX,hw-.5]];
  railSpans.forEach(sp=>{
    const len = sp[1]-sp[0]; if(len<.3) return;
    kernel.put("log", kernel.CYL(.05,.05,len,8), (sp[0]+sp[1])/2,loftY+.92,z1,{rz:Math.PI/2});
    kernel.put("log", kernel.CYL(.035,.035,len,7), (sp[0]+sp[1])/2,loftY+.48,z1,{rz:Math.PI/2});
    for(let x=sp[0]+.15;x<sp[1];x+=.55)
      kernel.put("log", kernel.CYL(.035,.045,.92,7), x,loftY+.46,z1);
  });
  const ox = -side*(hw-1.25);
  kernel.put("fabric", kernel.RB(.9,.16,1.9,.05), ox,loftY+.1,-hd+1.15,{col:ROLE_TINT[b.kind]||0x7a4a3a});
  kernel.put("fabric", kernel.RB(.6,.12,.42,.04), ox,loftY+.24,-hd+.55,{col:0xe8dcc2});
  kernel.put("fabric", kernel.RB(2.2,.05,1.5,.02), side*.4,loftY+.03,-hd+3.1,{col:ROLE_TINT[b.kind]||0x7a4a3a});
  kernel.put("wood", kernel.RB(.62,.5,.62,.02), -side*(hw-2.5),loftY+.25,-hd+.75,{uv:1});
  kernel.put("wood", kernel.RB(.9,.62,.5,.02), side*(hw-1.5),loftY+.31,-hd+.6,{uv:1});
  kernel.lanternHead(0,loftY+1.15,-hd+1.6,.85);
  kernel.put("iron", kernel.CYL(.016,.016,.7,6), 0,loftY+1.55,-hd+1.6);
  const steps = 18, run = z0-z1;
  for(let i=0;i<steps;i++){
    const t = (i+.5)/steps;
    kernel.put("wood", kernel.RB(.95,.09,run/steps+.09,.015),
      stairX,(i+1)/steps*loftY-.045, z0-t*run,{uv:1.1});
  }
  [-.46,.46].forEach(o=>{
    kernel.beam("log",[stairX+o,.02,z0+.1],[stairX+o,loftY-.12,z1-.05],.07);
  });
  const railX = stairX-side*.5;
  kernel.beam("log",[railX,.95,z0],[railX,loftY+.92,z1],.045);
  for(let i=0;i<=4;i++){
    const t=i/4, y=t*loftY, z=z0-t*run;
    kernel.put("log", kernel.CYL(.035,.045,.95,7), railX,y+.47,z);
  }
  const pc = localToWorld(b, 0, -hd+platD/2);
  kernel.supportBox(pc.x, pc.z, hw-.5, platD/2, b.ry, b.floorY+loftY, {kind:"loft", thick:.16});
  const sa = localToWorld(b, stairX, z0), sb = localToWorld(b, stairX, z1);
  kernel.supportRamp(sa.x, sa.z, b.floorY+.1, sb.x, sb.z, b.floorY+loftY, 1.02,
    {kind:"stairs", thick:.14});
  railSpans.forEach(sp=>{
    const A = localToWorld(b, sp[0], z1), B = localToWorld(b, sp[1], z1);
    kernel.collideSeg(A.x, A.z, B.x, B.z, .07,
      {y0:b.floorY+loftY, y1:b.floorY+loftY+1.0, kind:"rail", los:false});
  });
  const eA = localToWorld(b, stairX-side*.55, -1.7), eB = localToWorld(b, stairX-side*.55, z1);
  kernel.collideSeg(eA.x, eA.z, eB.x, eB.z, .06,
    {y0:b.floorY, y1:b.floorY+loftY-.15, kind:"stairside", los:false});
  if(kernel.addFurniture){ // 閣樓床卷可躺（y=閣樓面，提示高度門檻隔離地面）
    const p = localToWorld(b, ox, -hd+1.15);
    kernel.addFurniture("bed", p.x, b.floorY+loftY, p.z, b.ry,
      b.name+"閣樓床卷", {topY:b.floorY+loftY+.22});
  }
  b.loftY = loftY;
  b.stair = {side:side, base:sa, top:sb, loft:localToWorld(b, -side*(hw-1.6), -hd+1.15)};
  if(b.spots) b.spots.loft = b.stair.loft;
}


export function register(context) {
  kernel = context;
  kernel.buildLoft = buildLoft;
}
export async function init(context) { kernel = context; }
