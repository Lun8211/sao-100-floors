/**
 * 第 56 層 帕尼村與巨樹古道 — 峽谷與遠景
 * 職責：峽谷岩壁、拱門、落石、遠山
 * 來源：原單檔 index.html 第 2029–2037 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CONE, TAU, TREE, V3, collide, collideRock, collideSeg, glowPts, groundH, pop, push, put, rng, rockGeo, rr, standingStone, steelColumn, supportBox, tube
 * 匯出（kernel 共享）：buildCanyon, crystalCluster
 */

let kernel;


/* ══════════ canyon, crags, far rim ══════════ */
function crystalCluster(x,z,s){
  const y=kernel.groundH(x,z);
  for(let i=0;i<7;i++){const a=kernel.rr(0,kernel.TAU),d=kernel.rr(0,1.1)*s,h=kernel.rr(.8,2.6)*s*(i?1:1.7);
    kernel.put("crystal",kernel.CONE(kernel.rr(.16,.34)*s,h,6),x+Math.cos(a)*d,y+h/2-.1,z+Math.sin(a)*d,
      {rx:(kernel.rng()-.5)*.55,rz:(kernel.rng()-.5)*.55,ry:kernel.rr(0,3)})}
  kernel.glowPts.push(new kernel.V3(x,y+1.2*s,z));
  kernel.collide(x,z,1.32*s,{y1:y+2.5*s,kind:"crystal"});   // shards lean to 1.1s + cone radius
}

function buildCanyon(){
  // wall massifs closing the gorge, strata catching the west light
  for(let i=0;i<26;i++){const x=-40-i*4.6+kernel.rr(-2,2);
    [-1,1].forEach(s=>{const zc=4+7*Math.sin((x+40)*.018);
      // Gemini：峽谷壁巨岩外推約 3.5m（原距中心線 15–21 → 18.5–24.5），鏡頭不貼岩遮蔽
      const z=zc+s*kernel.rr(18.5,24.5),h=kernel.rr(9,17)+i*.22,gy=kernel.groundH(x,z);
      const sx=kernel.rr(6,9.5),sz=kernel.rr(5,8),ry=kernel.rr(0,3);
      const g=kernel.rockGeo(i*2.3+s*7,22,.4,.38),o=Object.assign({sx:sx,sy:h*.72,sz:sz,ry:ry},kernel.wallUV(Math.PI*(sx+sz),h*1.44,5.2));
      kernel.put("rock",g,x,gy+h*.28,z,o);
      if(i%3===0)kernel.put("rock",kernel.rockGeo(i*3.9+s,16,.46,.35),x+kernel.rr(-3,3),gy+h*.78,z+s*2,
        {sx:kernel.rr(3,5),sy:kernel.rr(3,5.5),sz:kernel.rr(3,4.5),ry:kernel.rr(0,3),uv:2});
      kernel.collideRock(g,x,gy+h*.28,z,o,{y0:gy-2,y1:gy+h,kind:"canyonrock"})})}
  // natural arch over the road — the canyon's door
  const ax=-63,az=4+7*Math.sin((-63+40)*.018);
  [-1,1].forEach(s=>{const g=kernel.rockGeo(31+s*5,24,.36,.36);
    /* Gemini 二包：峽谷拱門柱腳同對齊 groundH-0.5，保柱頂 13.8 接拱石（flat=.36 底係數 .475） */
    const gy=kernel.groundH(ax,az+s*10.5),footY=gy-.5,topY=13.8,bf=.475;
    const sy=(topY-footY)/(1+bf),cy=footY+bf*sy;
    const o=Object.assign({sx:4.6,sy:sy,sz:4.2},kernel.wallUV(Math.PI*(4.6+4.2),topY-footY,5.2));
    kernel.put("rock",g,ax,cy,az+s*10.5,o);
    kernel.collideRock(g,ax,cy,az+s*10.5,o,{y0:gy-1,y1:14,kind:"archrock"})});
  for(let i=0;i<=11;i++){const t=i/11,a=Math.PI*t;
    const pz=az+Math.cos(a)*10.5,py=9.5+Math.sin(a)*5.6;
    kernel.put("rock",kernel.rockGeo(40+i*2.7,16,.42,.3),ax+(kernel.rng()-.5)*1.4,py,pz,
      {sx:kernel.rr(2.6,3.6),sy:kernel.rr(1.7,2.5),sz:kernel.rr(2.4,3.2),ry:kernel.rr(0,3),uv:2})}
  // fallen slabs, scree, dead pines, an old ribcage
  for(let i=0;i<34;i++){const x=kernel.rr(-125,-38),zc=4+7*Math.sin((x+40)*.018);
    /* 2026-12-27 修復第 4 項：村口通道淨空——西門外 x>-56 段落石
       推到距路心 10.5m 外，入口留清楚通道（原 5.5m 巨石擋門） */
    const z=zc+(kernel.rng()>.5?1:-1)*(x>-56?kernel.rr(10.5,14):kernel.rr(5.5,12)),gy=kernel.groundH(x,z);
    const sx=kernel.rr(.7,2.4),sy=kernel.rr(.5,1.6),sz=kernel.rr(.7,2),ry=kernel.rr(0,3),cy=gy+kernel.rr(.2,.8);
    const g=kernel.rockGeo(i*4.1,12,.48,.3),o={sx:sx,sy:sy,sz:sz,ry:ry,rz:(kernel.rng()-.5)*.4,uv:1.8};
    kernel.put("rock",g,x,cy,z,o);
    kernel.collideRock(g,x,cy,z,o,{y0:gy-1,y1:gy+sy*1.25,kind:"slab"});
    if(sy>.85)kernel.supportBox(x,z,sx*.62,sz*.62,ry,gy+sy*1.25,{kind:"slab"})}
  [[-50,13],[-72,-6],[-94,17],[-58,-9],[-104,2]].forEach((p,i)=>{
    const y=kernel.groundH(p[0],p[1]);kernel.push(p[0],y,p[1],{ry:kernel.rr(0,3),rz:(kernel.rng()-.5)*.14,s:kernel.rr(.9,1.4)});
    kernel.put("bark",kernel.tube([[0,-.4,0],[.3,2.6,0],[.1,5.2,.2],[.7,7.6,.1]],.2,12,7),0,0,0,{uv:2});
    for(let j=0;j<8;j++){const a=j/8*kernel.TAU+kernel.rr(-.4,.4),h=3+j*.55,L=kernel.rr(1.4,2.6)*(1-j/14);
      kernel.put("bark",kernel.tube([[.15,h,0],[Math.cos(a)*L*.6,h+.5,Math.sin(a)*L*.6],
        [Math.cos(a)*L,h+.2-kernel.rng()*.7,Math.sin(a)*L]],.055,8,5),0,0,0)}
    kernel.pop();kernel.collide(p[0],p[1],.34,{y1:y+8,kind:"deadpine",los:false})});
  const bx=-76,bz=15.5,by=kernel.groundH(bx,bz);
  for(let i=0;i<8;i++){const t=i/7,px=bx-4.5+t*9,r=2.2+Math.sin(t*Math.PI)*1.7;
    kernel.put("bone",kernel.tube([[px,by+.2,bz-1.6],[px+.3,by+r,bz-.6],[px+.5,by+r+.7,bz+.8],[px+.4,by+r*.55,bz+1.9]],.11,16,7),0,0,0)}
  kernel.put("bone",kernel.tube([[bx-5.4,by+.5,bz+.2],[bx,by+1.0,bz],[bx+5.6,by+.4,bz+.3]],.17,14,7),0,0,0);
  {const g=kernel.rockGeo(9.4,14,.18,.3),o={sx:1.5,sy:.85,sz:.8,ry:.6};
   kernel.put("bone",g,bx+7,by+.7,bz+.6,o);
   kernel.collideRock(g,bx+7,by+.7,bz+.6,o,{y0:by-.5,y1:by+1.6,kind:"skull",los:false});}
  kernel.collideSeg(bx-5,bz,bx+5.5,bz+.2,.55,{y0:by-.5,y1:by+1.25,kind:"ribcage",los:false});
  kernel.crystalCluster(-55,12.5,1.2);kernel.crystalCluster(-88,-3.5,1.5);kernel.crystalCluster(-70,14.5,.9);
  kernel.crystalCluster(-100,15,1.3);kernel.crystalCluster(-46,-6,.8);kernel.crystalCluster(-18,-58,1.1);
  kernel.crystalCluster(52,-14,1);kernel.crystalCluster(-32,26,.8);
  kernel.standingStone(-48,10.5,4.2,.4,true);kernel.standingStone(-49.5,-6.5,3.4,-.2,false);
  // crags cradling the village bowl
  for(let i=0;i<30;i++){const a=i/30*kernel.TAU+.1;
    if(Math.abs(((a-Math.PI+Math.PI*3)%kernel.TAU)-Math.PI)<.34)continue;      // keep the canyon mouth open
    if(Math.abs(a-(-1.85+kernel.TAU))<.2||Math.abs(a-.05)<.16)continue;
    const r=kernel.rr(50,66),x=Math.cos(a)*r,z=Math.sin(a)*r,h=kernel.rr(7,15),gy=kernel.groundH(x,z);
    const sx=kernel.rr(7,12),sz=kernel.rr(6,10),ry=kernel.rr(0,3);
    if(Math.hypot(x-47,z-10)<17||Math.hypot(x-kernel.TREE.x,z-kernel.TREE.z)<20)continue;
    /* 2026-12-29b 建築擴大後 crag 不壓 footprint：驛站中心距離與岩屋後段 */
    if(Math.hypot(x-43,z-27)<22)continue;
    if((kernel.HOUSES||[]).some(hs=>{const c=Math.cos(hs[2]),s=Math.sin(hs[2]),
      dx=x-hs[0],dz=z-hs[1],lx=dx*c-dz*s,lz=dx*s+dz*c;
      return Math.abs(lx)<(hs[3]+1.05)/2+7&&lz<3&&lz>-21.2;}))continue;
    const g=kernel.rockGeo(i*6.1+3,20,.42,.38),o=Object.assign({sx:sx,sy:h*.68,sz:sz,ry:ry},kernel.wallUV(Math.PI*(sx+sz),h*1.36,5.2));
    kernel.put("rock",g,x,gy+h*.26,z,o);
    kernel.collideRock(g,x,gy+h*.26,z,o,{y0:gy-2,y1:gy+h,kind:"crag"})}
  // far rim: snow-dusted silhouettes in the haze
  for(let i=0;i<46;i++){const a=i/46*kernel.TAU+kernel.rr(-.05,.05),r=kernel.rr(178,232);
    const x=Math.cos(a)*r,z=Math.sin(a)*r,h=kernel.rr(26,58)*(1+Math.max(0,-Math.sin(a))*.3);
    const g=kernel.rockGeo(i*8.3+11,16,.5,.45),o={sx:kernel.rr(20,34),sy:h*.72,sz:kernel.rr(17,28),ry:kernel.rr(0,3),uv:3};
    kernel.put("rock",g,x,h*.3-4,z,o);
    kernel.collideRock(g,x,h*.3-4,z,o,{y1:h*.3-4+h*.66,kind:"rimrock",
      surfY:Math.min(kernel.groundH(x,z),h*.3-4)-.2});
    if(h>38)kernel.put("snow",kernel.rockGeo(i*8.3+11,12,.5,.45),x,h*.66-4,z,
      {sx:kernel.rr(9,14),sy:h*.3,sz:kernel.rr(8,12),ry:kernel.rr(0,3)})}
  kernel.steelColumn(168,-128,5.5,94,-4);
  kernel.steelColumn(-58,-196,6.5,94,-4);
  kernel.steelColumn(196,86,5,94,-4);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.crystalCluster = crystalCluster;
  kernel.buildCanyon = buildCanyon;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;
}
