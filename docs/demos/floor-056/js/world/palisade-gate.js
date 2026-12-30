/**
 * 第 56 層 帕尼村與巨樹古道 — 木樁牆與西門
 * 職責：不可破壞木樁牆、牆上走道、瞭望台、木門
 * 來源：原單檔 index.html 第 1279–1429 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CONE, CYL, GATE_X, HOUSES, MAT, PLANE, RB, SPH, TAU, TOR, WALL_R, beam, brazier, collide, collideRock, collideSeg, composeM, fbm, flushBuckets, groundH, lanternHead, lathe, lerp, mergeList, pop, push, put, rng, rockGeo, rr, scene, supportBox, supportRamp, tube, worldPt
 * 匯出（kernel 共享）：buildDoorLeaf, buildGate, buildPalisade, inGap
 */

let kernel;
let wallGaps;

 // west gate, east, north postern
function inGap(a){return wallGaps.some(gp=>{let d=Math.abs(((a-gp.a+Math.PI*3)%kernel.TAU)-Math.PI);return d<gp.w})}

/* 2026-12-29b 岩屋室內深 14.2m 後後段越過木樁牆環（r36），
   牆體在房屋 footprint 內中斷（岩體即牆），避免木樁穿進室內。 */
function inHouse(x,z,margin){
  for(const hs of kernel.HOUSES||[]){
    const c=Math.cos(hs[2]),s=Math.sin(hs[2]),dx=x-hs[0],dz=z-hs[1];
    const lx=dx*c-dz*s,lz=dx*s+dz*c;
    if(Math.abs(lx)<(hs[3]+1.05)/2+margin&&lz<margin&&lz>-14.2-margin)return true;
  }
  return false;
}
function buildPalisade(){
  const logGeo=kernel.mergeList([
    [kernel.CYL(.155,.20,5.6,7),0,2.8,0,{uvy:2.2,uv:1}],
    [kernel.CONE(.155,.85,8),0,6.0,0,{uv:1}]]);
  const mats=[],cols=[],C=new kernel.THREE.Color();
  const n=430;
  for(let i=0;i<n;i++){const a=i/n*kernel.TAU;if(kernel.inGap(a))continue;
    const r=kernel.WALL_R+(kernel.fbm(Math.cos(a)*4+9,Math.sin(a)*4)-.5)*1.1;
    const x=Math.cos(a)*r,z=Math.sin(a)*r,y=kernel.groundH(x,z);
    if(inHouse(x,z,.5))continue;
    const hs=.9+kernel.fbm(a*7,3.3)*.34;
    mats.push(kernel.composeM(x,y-.35,z,{ry:-a+kernel.rr(-.1,.1),rz:(kernel.rng()-.5)*.045,rx:(kernel.rng()-.5)*.045,sy:hs,sx:kernel.rr(.88,1.18),sz:kernel.rr(.88,1.18)}));
    C.setHSL(.07+kernel.rng()*.02,.24+kernel.rng()*.16,.42+kernel.rng()*.3);cols.push(C.clone())}
  const im=new kernel.THREE.InstancedMesh(logGeo,kernel.MAT.log,mats.length);
  mats.forEach((m,i)=>{im.setMatrixAt(i,m);im.setColorAt(i,cols[i])});
  im.castShadow=im.receiveShadow=true;kernel.scene.add(im);
  // inner rails + diagonal braces + walkway planks, following the ring
  let prev=null,prevWalk=null;
  for(let i=0;i<=180;i++){const a=i/180*kernel.TAU;
    if(kernel.inGap(a)){prev=null;prevWalk=null;continue}
    const r=kernel.WALL_R-0.42,x=Math.cos(a)*r,z=Math.sin(a)*r,y=kernel.groundH(x,z);
    if(inHouse(x,z,.9)){prev=null;prevWalk=null;continue}
    if(prev){[1.7,3.6].forEach(h=>kernel.beam("log",[prev[0],prev[2]+h,prev[1]],[x,y+h,z],.085));
      if(i%3===0)kernel.beam("log",[prev[0],prev[2]+1.7,prev[1]],[x,y+3.6,z],.06);
      // wall-walk planks — and a real support ribbon under them
      const mx=(prev[0]+x)/2,mz=(prev[1]+z)/2,my=(prev[2]+y)/2;
      const wx=mx-Math.cos(a)*.55,wz=mz-Math.sin(a)*.55,wy=my+4.12;
      kernel.put("wood",kernel.RB(1.35,.09,1.15,.02),wx,my+4.05,wz,{ry:-a,uv:1});
      if(prevWalk)kernel.supportRamp(prevWalk[0],prevWalk[1],prevWalk[2],wx,wz,wy,1.28,{kind:"wallwalk"});
      prevWalk=[wx,wz,wy];}
    if(i%6===0){const ix=Math.cos(a)*(kernel.WALL_R-2.2),iz=Math.sin(a)*(kernel.WALL_R-2.2);
      if(!inHouse(ix,iz,.5))kernel.beam("log",[ix,kernel.groundH(ix,iz),iz],[x,y+3.9,z],.09); // 2026-12-30 HD: 斜撐不插室內
      const px=Math.cos(a)*(kernel.WALL_R-1.5),pz=Math.sin(a)*(kernel.WALL_R-1.5);
      if(!inHouse(px,pz,.5)){kernel.put("log",kernel.CYL(.09,.11,4.1,8),px,y+2,pz);
      kernel.collide(px,pz,.17,{y1:y+4.1,kind:"wallpost",los:false})}}
    prev=[x,z,y]}
  // stone footing ring
  for(let i=0;i<150;i++){const a=i/150*kernel.TAU;if(Math.abs(((a-Math.PI+Math.PI*3)%kernel.TAU)-Math.PI)<.17)continue; /* 村口淨空：門洞兩側 ±6m 無基腳巨石 */
    const x=Math.cos(a)*(kernel.WALL_R+.5),z=Math.sin(a)*(kernel.WALL_R+.5),gy=kernel.groundH(x,z);
    if(inHouse(x,z,.5))continue;
    const g=kernel.rockGeo(i*1.7,10,.4,.3),o={sx:kernel.rr(.7,1.2),sy:kernel.rr(.4,.7),sz:kernel.rr(.6,.95),ry:kernel.rr(0,3),uv:1.4};
    kernel.put("rock",g,x,gy+.18,z,o);
    kernel.collideRock(g,x,gy+.18,z,o,{y1:gy+.18+o.sy*.95,kind:"footingrock",los:false})}
}

function watchPlatform(sx){ // local to gate; sx = ±1
  kernel.push(sx*7.4,0,-.4,{});
  const deckY=4.38,topY=4.46,ladderX=sx*1.22;
  [[-1.7,-1.5],[1.7,-1.5],[-1.7,1.5],[1.7,1.5]].forEach(p=>{
    kernel.put("log",kernel.CYL(.17,.22,7.6,10),p[0],3.8,p[1],{uvy:2.4,uv:1});
    kernel.put("stone",kernel.CYL(.5,.68,.8,9),p[0],.35,p[1],{uv:1.6});
    const w=kernel.worldPt(p[0],0,p[1]);
    kernel.collide(w.x,w.z,.34,{y0:-.5,y1:8.7,kind:"watchpost",los:false})});
  // cross bracing
  [-1.5,1.5].forEach(z=>{kernel.beam("log",[-1.7,.7,z],[1.7,3.95,z],.08);kernel.beam("log",[1.7,.7,z],[-1.7,3.95,z],.08)});
  [-1.7,1.7].forEach(x=>{kernel.beam("log",[x,.7,-1.5],[x,3.95,1.5],.08);kernel.beam("log",[x,.7,1.5],[x,3.95,-1.5],.08)});
  for(let i=0;i<9;i++)kernel.put("wood",kernel.RB(4.3,.11,.42,.02),0,deckY,-1.8+i*.45,{uv:1.2});   // deck planks
  kernel.put("log",kernel.RB(4.5,.16,.18,.03),0,deckY-.12,-1.95);
  kernel.put("log",kernel.RB(4.5,.16,.18,.03),0,deckY-.12,1.95);
  // railing with pointed balusters; the inner rail leaves a real ladder gap
  function railX(z,gapX){
    const spans=gapX==null?[[-2.12,2.12]]:
      [[-2.12,gapX-.58],[gapX+.58,2.12]].filter(s=>s[1]-s[0]>.18);
    spans.forEach(s=>{
      kernel.put("log",kernel.CYL(.06,.06,s[1]-s[0],8),(s[0]+s[1])/2,topY+1.12,z,{rz:Math.PI/2});
      kernel.put("log",kernel.CYL(.04,.04,s[1]-s[0],7),(s[0]+s[1])/2,topY+.58,z,{rz:Math.PI/2});
      const a=kernel.worldPt(s[0],topY,z),b=kernel.worldPt(s[1],topY,z);
      kernel.collideSeg(a.x,a.z,b.x,b.z,.07,{y0:topY+.05,y1:topY+1.18,kind:"rail",los:false});
    });
    for(let i=0;i<=10;i++){const x=-2.05+i*.41;
      if(gapX!=null&&Math.abs(x-gapX)<.58)continue;
      kernel.put("log",kernel.CYL(.045,.055,1.12,7),x,topY+.56,z);
      kernel.put("log",kernel.CONE(.05,.16,7),x,topY+1.18,z)}
  }
  railX(1.95,null);railX(-1.95,ladderX);
  [-2.1,2.1].forEach(x=>{
    kernel.put("log",kernel.CYL(.06,.06,3.9,8),x,topY+1.12,0,{rx:Math.PI/2});
    kernel.put("log",kernel.CYL(.04,.04,3.9,7),x,topY+.58,0,{rx:Math.PI/2});
    for(let i=0;i<=9;i++)kernel.put("log",kernel.CYL(.045,.055,1.12,7),x,topY+.56,-1.85+i*.41);
    const a=kernel.worldPt(x,topY,-1.95),b=kernel.worldPt(x,topY,1.95);
    kernel.collideSeg(a.x,a.z,b.x,b.z,.07,{y0:topY+.05,y1:topY+1.18,kind:"rail",los:false});
  });
  // hipped shingle roof on tall posts
  [[-1.7,-1.5],[1.7,-1.5],[-1.7,1.5],[1.7,1.5]].forEach(p=>kernel.put("log",kernel.CYL(.1,.12,4.25,8),p[0],6.52,p[1]));
  kernel.put("shingle",kernel.CONE(3.55,2.0,4),0,9.5,0,{ry:Math.PI/4,uvx:4,uvy:1.6,uv:1,sx:1.12,sz:1.0});
  kernel.put("log",kernel.CYL(.07,.07,1.1,7),0,10.8,0);
  kernel.put("brass",kernel.SPH(.13,10,8),0,11.4,0);
  kernel.brazier(sx*-1.2,topY+.03,1.15,.92);
  const bw=kernel.worldPt(sx*-1.2,topY,1.15);
  kernel.collide(bw.x,bw.z,.58,{y0:topY,y1:topY+1.25,kind:"brazier",los:false});
  // a steep, honest ladder: rails, rungs and a matching climb ramp
  const baseZ=-4.45,headZ=-2.02;
  [-.34,.34].forEach(o=>kernel.beam("log",[ladderX+o,.05,baseZ],[ladderX+o,topY+.72,headZ+.08],.065));
  for(let i=0;i<13;i++){const t=i/12,y=.32+t*(topY-.18),z=kernel.lerp(baseZ+.08,headZ,t);
    kernel.put("log",kernel.CYL(.04,.04,.72,7),ladderX,y,z,{rz:Math.PI/2})}
  const c=kernel.worldPt(0,topY,0),lb=kernel.worldPt(ladderX,0,baseZ),lt=kernel.worldPt(ladderX,topY,headZ);
  kernel.supportBox(c.x,c.z,1.98,2.16,0,topY,{kind:"watchdeck",thick:.18});
  kernel.supportRamp(lb.x,lb.z,kernel.groundH(lb.x,lb.z)+.1,lt.x,lt.z,topY,1.02,{kind:"ladder",thick:.12});
  kernel.pop();
}

function buildGate(){
  kernel.push(kernel.GATE_X,0,0,{ry:-Math.PI/2});   // local +z = west/outward, +x = south
  [-1,1].forEach(s=>{
    // stone pier + triple-log gate post, iron-bound
    kernel.put("stone",kernel.RB(2.5,1.5,2.9,.1),s*4.55,.7,0,{uv:1.6});
    kernel.put("stone",kernel.RB(2.9,.5,3.3,.08),s*4.55,.22,0,{uv:1.6});
    [[0,0,.42],[.62,.5,.3],[-.62,.5,.3],[.62,-.5,.3],[-.62,-.5,.3]].forEach((p,i)=>{
      kernel.put("log",kernel.CYL(p[2]*.86,p[2],9.6-(i?1.1:0),13),s*4.55+p[0],(9.6-(i?1.1:0))/2+.6,p[1],{uvy:3,uv:1});
      if(!i)kernel.put("log",kernel.CONE(p[2]*.86,.9,13),s*4.55,10.65,0)});
    [1.9,4.6,7.3].forEach(y=>{kernel.put("iron",kernel.TOR(.86,.075),s*4.55,y,0,{rx:Math.PI/2});
      for(let i=0;i<12;i++){const a=i/12*kernel.TAU;
        kernel.put("iron",kernel.SPH(.085,8,6),s*4.55+Math.cos(a)*.94,y,Math.sin(a)*.94)}});
    watchPlatform(s);
    // brazier piers flanking the road, both faces
    [[s*5.4,3.6],[s*5.4,-3.8]].forEach(p=>{
      kernel.put("stone",kernel.CYL(.62,.85,1.7,11),p[0],.85,p[1],{uv:1.8});
      kernel.put("stone",kernel.CYL(.78,.7,.24,11),p[0],1.8,p[1],{uv:1.6});
      kernel.brazier(p[0],1.9,p[1],1.05)});
    kernel.lanternHead(s*3.9,5.4,-1.15,1.15);
    kernel.collide(kernel.GATE_X,s*4.55,1.04,{y0:-.6,y1:10.8,kind:"gatepost"});
    kernel.collide(kernel.GATE_X-3.6,s*5.4,.84,{y0:-.4,y1:3.25,kind:"brazier"});
    kernel.collide(kernel.GATE_X+3.8,s*5.4,.84,{y0:-.4,y1:3.25,kind:"brazier"});
  });
  // double lintel, king post, gable roof, hanging sign
  kernel.put("log",kernel.CYL(.34,.38,12.6,13),0,7.55,.55,{rz:Math.PI/2,uvy:4,uv:1});
  kernel.put("log",kernel.CYL(.34,.38,12.6,13),0,7.55,-.55,{rz:Math.PI/2,uvy:4,uv:1});
  kernel.put("log",kernel.CYL(.26,.3,11.4,12),0,8.6,0,{rz:Math.PI/2,uvy:4,uv:1});
  [-4.55,0,4.55].forEach(x=>{kernel.put("log",kernel.RB(.4,1.5,1.5,.05),x,8.05,0);
    kernel.put("iron",kernel.TOR(.44,.06),x,7.55,.55,{ry:Math.PI/2});kernel.put("iron",kernel.TOR(.44,.06),x,7.55,-.55,{ry:Math.PI/2})});
  [-1,1].forEach(s=>{ // curved braces
    kernel.put("log",kernel.tube([[s*4.4,4.4,.55],[s*3.6,6.2,.55],[s*2.2,7.3,.55]],.15,12,8),0,0,0);
    kernel.put("log",kernel.tube([[s*4.4,4.4,-.55],[s*3.6,6.2,-.55],[s*2.2,7.3,-.55]],.15,12,8),0,0,0);
    // roof slopes
    kernel.put("shingle",kernel.RB(13.6,.16,3.3,.04),0,9.95,s*1.32,{rx:s*.62,uvx:6,uvy:1.6,uv:1});
    for(let i=0;i<13;i++)kernel.put("log",kernel.CYL(.06,.07,3.4,7),-6+i,9.82,s*1.35,{rx:Math.PI/2+s*.62});
    kernel.put("wood",kernel.RB(3.6,1.12,.1,.03),0,6.55,s*.86);                       // sign board
    kernel.put("sign",kernel.PLANE(3.45,1.0),0,6.55,s*.93,{ry:s>0?0:Math.PI});
    [-1.4,1.4].forEach(x=>{for(let i=0;i<4;i++)
      kernel.put("iron",kernel.TOR(.075,.02),x,7.28-i*.13,s*.86,{ry:i%2?Math.PI/2:0})});});
  kernel.put("log",kernel.CYL(.17,.19,13.8,11),0,10.85,0,{rz:Math.PI/2,uvy:4,uv:1});  // ridge
  [-6.6,6.6].forEach(x=>{kernel.put("iron",kernel.CONE(.3,.9,9),x,11.2,0,{rz:x>0?-.5:.5})});
  // gable infill + wind bell
  [-1,1].forEach(s=>{const sh=new kernel.THREE.Shape();
    sh.moveTo(-5.4,0);sh.lineTo(5.4,0);sh.lineTo(0,1.9);sh.closePath();
    kernel.put("wood",new kernel.THREE.ShapeGeometry(sh),0,8.75,s*.55,{ry:s>0?0:Math.PI,uv:.35})});
  kernel.put("rope",kernel.CYL(.02,.02,.7,6),0,10.3,0);
  kernel.put("brass",kernel.lathe([[.02,.42],[.16,.4],[.2,.24],[.24,.05],[.27,0]],14),0,9.5,0);
  // threshold stones + worn steps
  for(let i=0;i<9;i++)kernel.put("stone",kernel.RB(.92,.2,2.6,.06),-3.6+i*.9,.08,(kernel.rng()-.5)*.14,{ry:(kernel.rng()-.5)*.06,uv:1.2});
  kernel.pop();
}

/* one indestructible door leaf: planks, iron bands, studs, ring, bolt brackets */
function buildDoorLeaf(s){ // s=+1 leaf extends +x from hinge
  const g=new kernel.THREE.Group();
  const W=3.62,H=5.9;
  for(let i=0;i<7;i++){const x=s*(.28+i*.52),hh=H-(i===0||i===6?.25:0)+Math.sin(i*2.3)*.08;
    kernel.put("wood",kernel.RB(.5,hh,.17,.025),x,hh/2+.12,(kernel.rng()-.5)*.03,{uvx:.24,uvy:2.2,uv:1,rz:(kernel.rng()-.5)*.006});
    kernel.put("wood",kernel.CONE(.25,.34,4),x,hh+.28,0,{ry:Math.PI/4,sx:1,sz:.36})}
  [.75,2.5,4.3,5.55].forEach((y,bi)=>{
    kernel.put("log",kernel.RB(W-.1,.34,.1,.03),s*W/2,y,-.15,{uvx:2,uv:1});            // inner ledges
    kernel.put("iron",kernel.RB(W-.04,.3,.055,.015),s*W/2,y+.06,.135,{uvx:2.4,uv:1});  // outer bands
    for(let i=0;i<9;i++){const x=s*(.22+i*.41);
      kernel.put("iron",kernel.SPH(.082,9,7),x,y+.06,.19,{sz:.62});
      kernel.put("iron",kernel.SPH(.06,8,6),x,y-.2,.12,{sz:.6})}});
  kernel.put("log",kernel.RB(4.5,.3,.09,.03),s*W/2,3.0,-.22,{rz:s*.98,uvx:2,uv:1});    // diagonal brace
  kernel.put("iron",kernel.RB(.14,H-.3,.06,.015),s*(W-.08),H/2,.14);                   // meeting stile plate
  [1.1,3.1,5.1].forEach(y=>{                                              // strap hinges
    kernel.put("iron",kernel.RB(1.7,.17,.05,.01),s*.85,y,.17);
    kernel.put("iron",kernel.CYL(.1,.1,.62,10),0,y,.1);
    kernel.put("iron",kernel.SPH(.13,9,7),0,y+.36,.1)});
  // ring handle on a boss plate
  kernel.put("iron",kernel.CYL(.3,.34,.07,14),s*(W-.55),2.9,.16,{rx:Math.PI/2});
  kernel.put("brass",kernel.SPH(.1,10,8),s*(W-.55),2.9,.24);
  kernel.put("iron",kernel.TOR(.3,.045),s*(W-.55),2.56,.26,{rx:.18});
  kernel.put("iron",kernel.CYL(.26,.3,.07,14),s*(W-.55),2.9,-.17,{rx:Math.PI/2});
  kernel.put("iron",kernel.TOR(.27,.042),s*(W-.55),2.6,-.26,{rx:-.18});
  // bolt brackets (the great wooden bolt lives on the closed leaf)
  [0.7,2.0,3.3].forEach(x=>{kernel.put("iron",kernel.TOR(.2,.045,Math.PI),s*x,3.35,-.3,{ry:Math.PI/2,rz:0})});
  if(s>0){kernel.put("log",kernel.CYL(.15,.17,4.6,11),1.55,3.35,-.34,{rz:Math.PI/2,uvy:2,uv:1});
    kernel.put("iron",kernel.TOR(.19,.04),3.6,3.35,-.34,{ry:Math.PI/2});
    kernel.put("log",kernel.CYL(.05,.06,.8,8),2.6,3.0,-.34)}
  kernel.flushBuckets(g,true);
  return g;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.inGap = inGap;
  kernel.buildPalisade = buildPalisade;
  kernel.buildGate = buildGate;
  kernel.buildDoorLeaf = buildDoorLeaf;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ══════════ palisade + the west gate ══════════ */
wallGaps = [{a:Math.PI,w:.128},{a:.055,w:.075},{a:-1.852,w:.07}];
}
