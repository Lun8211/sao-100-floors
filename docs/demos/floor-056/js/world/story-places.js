/**
 * 第 56 層 帕尼村與巨樹古道 — 劇情地點
 * 職責：會議桌、公告欄、商隊驛站、迷宮塔封印門等
 * 來源：原單檔 index.html 第 2199–2561 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CONE, CYL, MAT, PLANE, RB, SPH, TAU, TOR, archPlane, archTrim, barrel, beam, bigGlowPts, brazier, cart, cnv, collide, collideBox, collideRock, crate, crystalCluster, fenceRun, glowPts, groundH, lanternHead, lanternPost, lathe, lerp, pop, push, put, rng, rockGeo, rr, sack, standingStone, std, supportBox, supportRamp, tube, wavyBanner, woodC, woodPile, worldPt
 * 匯出（kernel 共享）：buildStoryAndLife
 */

let kernel;
let signAtlasC;


function signPlane(index,w,h){
  const g=kernel.PLANE(w,h),u=g.attributes.uv,col=index%3,row=(index/3)|0;
  for(let i=0;i<u.count;i++)u.setXY(i,(col+u.getX(i))/3,(row?0:.5)+u.getY(i)*.5);
  return g;
}

function hangingSign(x,z,ry,index,s){
  s=s||1;const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry,s:s});
  [-1.35,1.35].forEach(px=>{
    kernel.put("log",kernel.CYL(.09,.13,3.5,9),px,1.75,0);
    kernel.put("stone",kernel.CYL(.3,.42,.38,9),px,.19,0,{uv:1.3});
    const w=kernel.worldPt(px,0,0);
    kernel.collide(w.x,w.z,.2*s,{y1:y+3.5*s,kind:"signpost",los:false});
  });
  kernel.put("log",kernel.CYL(.075,.085,3.25,9),0,3.38,0,{rz:Math.PI/2});
  kernel.put("wood",kernel.RB(2.45,1.08,.1,.025),0,2.55,0,{uv:1.2});
  kernel.put("storySign",signPlane(index,2.32,1.0),0,2.55,.065);
  kernel.put("storySign",signPlane(index,2.32,1.0),0,2.55,-.065,{ry:Math.PI});
  [-.9,.9].forEach(px=>{for(let i=0;i<3;i++)
    kernel.put("iron",kernel.TOR(.07,.018),px,3.28-i*.12,0,{ry:i%2?Math.PI/2:0})});
  kernel.lanternHead(1.55,3.05,.18,.9);
  kernel.pop();
}

function lanternString(a,b,sag,n){
  const pts=[];
  for(let i=0;i<=10;i++){const t=i/10;
    pts.push([kernel.lerp(a[0],b[0],t),kernel.lerp(a[1],b[1],t)-Math.sin(t*Math.PI)*(sag||.55),kernel.lerp(a[2],b[2],t)])}
  kernel.put("rope",kernel.tube(pts,.025,28,5),0,0,0);
  for(let i=1;i<=(n||5);i++){const t=i/((n||5)+1);
    kernel.lanternHead(kernel.lerp(a[0],b[0],t),kernel.lerp(a[1],b[1],t)-Math.sin(t*Math.PI)*(sag||.55)-.28,
      kernel.lerp(a[2],b[2],t),.82)}
}

function stringPole(x,z,h){
  const y=kernel.groundH(x,z);
  kernel.put("log",kernel.CYL(.07,.11,h,8),x,y+h/2,z);
  kernel.put("stone",kernel.CYL(.28,.4,.36,8),x,y+.18,z,{uv:1.2});
  kernel.collide(x,z,.18,{y1:y+h,kind:"pole",los:false});
  return [x,y+h,z];
}

function laundryLine(x1,z1,x2,z2){
  const a=stringPole(x1,z1,3.55),b=stringPole(x2,z2,3.55);
  const pts=[];
  for(let i=0;i<=10;i++){const t=i/10;
    pts.push([kernel.lerp(a[0],b[0],t),kernel.lerp(a[1],b[1],t)-Math.sin(t*Math.PI)*.28,kernel.lerp(a[2],b[2],t)])}
  kernel.put("rope",kernel.tube(pts,.018,24,5),0,0,0);
  const ry=Math.atan2(-(z2-z1),x2-x1),cols=[0xd8c9a4,0x7a4a3a,0x2e4a52,0xb8a888,0x6d3f46,0xe0d2b2];
  const n=Math.max(4,Math.floor(Math.hypot(x2-x1,z2-z1)/1.25));
  for(let i=0;i<n;i++){
    const t=(i+.5)/n,x=kernel.lerp(a[0],b[0],t),z=kernel.lerp(a[2],b[2],t);
    const y=kernel.lerp(a[1],b[1],t)-Math.sin(t*Math.PI)*.28;
    const g=new kernel.THREE.PlaneGeometry(kernel.rr(.68,1.0),kernel.rr(.82,1.18),6,5),pp=g.attributes.position;
    for(let j=0;j<pp.count;j++){
      const px=pp.getX(j),py=pp.getY(j);
      pp.setZ(j,Math.sin(px*7+i)*.07*(.5-py)+Math.sin(py*5+i*2)*.035);
    }
    g.computeVertexNormals();
    kernel.put("fabric",g,x,y-.55,z,{ry:ry,rx:.05,col:cols[i%cols.length]});
  }
}

function bench(x,z,ry){
  const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry});
  kernel.put("wood",kernel.RB(1.85,.1,.46,.02),0,.52,0,{uv:1.1});
  kernel.put("wood",kernel.RB(1.85,.09,.12,.02),0,.92,-.24,{rx:-.12});
  [-.72,.72].forEach(px=>{
    kernel.put("log",kernel.RB(.13,.52,.42,.02),px,.26,0);
    kernel.beam("log",[px,.5,-.18],[px,1.0,-.28],.045);
  });
  kernel.pop();kernel.collideBox(x,z,.95,.28,ry,{y1:y+1.0,kind:"bench",los:false});
  kernel.supportBox(x,z,.9,.24,ry,y+.58,{kind:"bench"});
  if(kernel.addFurniture)kernel.addFurniture("chair",x,y,z,ry,"木長凳",{seatY:.58});
}

function trough(x,z,ry){
  const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry});
  kernel.put("wood",kernel.RB(2.2,.5,.72,.05),0,.32,0,{uv:1.2});
  kernel.put("dark",kernel.RB(1.95,.08,.5,.02),0,.58,0);
  [-.9,.9].forEach(px=>kernel.put("log",kernel.RB(.14,.28,.62,.02),px,.12,0));
  kernel.pop();kernel.collideBox(x,z,1.12,.4,ry,{y1:y+.66,kind:"trough",los:false});
}

function gardenBed(x,z,ry){
  const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry});
  kernel.put("dark",kernel.RB(3.2,.24,1.25,.04),0,.12,0);
  [-.68,.68].forEach(pz=>kernel.put("log",kernel.RB(3.35,.22,.12,.02),0,.2,pz));
  [-1.65,1.65].forEach(px=>kernel.put("log",kernel.RB(.12,.22,1.4,.02),px,.2,0));
  for(let i=0;i<18;i++){
    const px=-1.4+(i%6)*.56,pz=-.38+((i/6)|0)*.38;
    kernel.put("leaf",kernel.PLANE(.62,.72),px,.58,pz,{ry:kernel.rr(0,3)});
    kernel.put("leaf",kernel.PLANE(.62,.72),px,.58,pz,{ry:kernel.rr(0,3)+1.5});
  }
  kernel.pop();kernel.collideBox(x,z,1.68,.72,ry,{y1:y+.42,kind:"garden",los:false});
}

function tent(x,z,ry,col){
  const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry});
  [-1,1].forEach(s=>{
    kernel.put("fabric",kernel.RB(3.6,.07,2.35,.02),0,1.28,s*.82,{rx:s*.78,col:col||0x8a7a60});
    kernel.put("log",kernel.CYL(.05,.07,2.5,7),s*1.72,1.25,0);
    kernel.beam("rope",[s*1.72,2.35,0],[s*2.65,.05,1.35],.018);
    kernel.beam("rope",[s*1.72,2.35,0],[s*2.65,.05,-1.35],.018);
  });
  kernel.put("log",kernel.CYL(.06,.06,3.9,8),0,2.48,0,{rz:Math.PI/2});
  const sh=new kernel.THREE.Shape();sh.moveTo(-1.55,0);sh.lineTo(1.55,0);sh.lineTo(0,2.42);sh.closePath();
  kernel.put("fabric",new kernel.THREE.ShapeGeometry(sh),-1.78,0,0,{ry:-Math.PI/2,col:0x77664e});
  kernel.put("dark",kernel.archPlane(1.05,1.75),1.8,0,0,{ry:Math.PI/2});
  kernel.pop();
  /* 帳篷可進入：只擋兩側斜面與後牆，前端拱門開口留空 */
  {const fx=Math.sin(ry),fz=Math.cos(ry),rx2=Math.cos(ry),rz2=-Math.sin(ry);
   const P=(lx,lz)=>[x+rx2*lx+fx*lz,z+rz2*lx+fz*lz];
   [-1.55,1.55].forEach(lz=>{const a=P(-1.8,lz),b=P(1.8,lz);
     kernel.collideSeg(a[0],a[1],b[0],b[1],.14,{y0:y-.2,y1:y+2.1,kind:"tent"})});
   const a=P(-1.8,-1.55),b=P(-1.8,1.55);
   kernel.collideSeg(a[0],a[1],b[0],b[1],.14,{y0:y-.2,y1:y+2.45,kind:"tent"});}
}

function archeryTarget(x,z,ry){
  const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry});
  [-.55,.55].forEach(px=>kernel.beam("log",[px,0,-.35],[px*.55,1.55,0],.06));
  kernel.put("wood",kernel.CYL(.82,.82,.14,20),0,1.62,0,{rx:Math.PI/2,uv:1.2});
  kernel.put("fabric",kernel.CYL(.68,.68,.16,20),0,1.62,.02,{rx:Math.PI/2,col:0xe0d2b2});
  kernel.put("fabric",kernel.CYL(.46,.46,.18,20),0,1.62,.04,{rx:Math.PI/2,col:0x24466b});
  kernel.put("fabric",kernel.CYL(.22,.22,.2,16),0,1.62,.06,{rx:Math.PI/2,col:0xb8543f});
  kernel.pop();kernel.collideBox(x,z,.85,.28,ry,{y1:y+2.45,kind:"target",los:false});
}

function buildCouncil(){
  const x=5.2,z=11.2,y=kernel.groundH(x,z);
  kernel.push(x,y,z,{ry:-.08});
  kernel.put("fabric",kernel.PLANE(7.4,4.6),0,.035,0,{rx:-Math.PI/2,col:0x4a3a32});
  kernel.put("fabric",kernel.PLANE(6.8,4.0),0,.05,0,{rx:-Math.PI/2,col:0x6d4a3a});
  for(let i=0;i<5;i++)kernel.put("wood",kernel.RB(4.8,.12,.34,.02),0,.92,-.72+i*.36,{uv:1.3});
  [[-2.15,-.68],[2.15,-.68],[-2.15,.68],[2.15,.68]].forEach(p=>
    kernel.put("log",kernel.CYL(.09,.12,.92,8),p[0],.46,p[1]));
  kernel.put("fabric",kernel.PLANE(3.5,1.35),-.25,1.0,0,{rx:-Math.PI/2,ry:.04,col:0xd8c9a4});
  // carved floor markers: village, canyon serpent, tree, fortress, tower
  [[-1.35,.18,0x7a4a3a],[-.45,-.25,0x2e6d78],[.25,.28,0x354f36],[1.05,-.18,0x24466b],[1.55,.3,0x5d6873]].forEach((p,i)=>{
    kernel.put("fabric",kernel.CONE(.13,.38+i*.05,8),p[0],1.2,p[1],{col:p[2]});
    kernel.put("brass",kernel.SPH(.045,8,6),p[0],1.43+i*.05,p[1]);
  });
  for(let i=0;i<7;i++)kernel.put("fabric",kernel.RB(.28,.035,.18,.008),-1.7+i*.48,1.02,.58,
    {ry:kernel.rr(-.4,.4),col:i%2?0xb8543f:0x24466b});
  kernel.lanternHead(-2.25,1.45,.72,.9);kernel.lanternHead(2.25,1.45,-.72,.9);
  // sword rack and guild standards
  kernel.push(3.25,0,1.25,{ry:-.5});
  [-.8,.8].forEach(px=>kernel.put("log",kernel.CYL(.06,.08,1.45,7),px,.72,0));
  kernel.put("log",kernel.CYL(.05,.05,1.85,7),0,1.32,0,{rz:Math.PI/2});
  for(let i=0;i<5;i++){
    const px=-.68+i*.34;
    kernel.put("iron",kernel.RB(.055,1.08,.025,.006),px,.78,.08,{rz:.1});
    kernel.put("brass",kernel.RB(.24,.045,.05,.008),px+.05,1.34,.08);
    kernel.put("log",kernel.CYL(.025,.03,.28,7),px+.07,1.5,.08,{rz:.1});
  }
  kernel.pop();
  [-3.4,3.4].forEach(px=>{
    kernel.put("log",kernel.CYL(.07,.1,4.6,8),px,2.3,-1.7);
    kernel.put("banner",kernel.wavyBanner(1.05,2.5,.16),px,3.15,-1.62,{ry:.12});
    kernel.put("brass",kernel.SPH(.1,9,7),px,4.72,-1.7);
  });
  kernel.pop();
  kernel.collideBox(x,z,2.45,.92,-.08,{y1:y+1.05,kind:"counciltable"});
  bench(x-.4,z-1.75,.08);bench(x+.4,z+1.8,Math.PI+.08);
  hangingSign(0.6,12,.35,1,.92); // 北移避開出生點左前景
  kernel.crate(9.4,12.8,1,.4);kernel.barrel(10.3,11.6,.92);
}

function buildMasonYard(){
  hangingSign(15.6,19.6,-.45,4,.9); // 避開糧倉門口通道
  const blocks=[[23,19,1.5,.8,.2],[25,18.2,1.1,.65,-.3],[23.8,21,1.8,.7,.7],[20.8,18.6,.9,.55,.1],[26,20.4,1.25,.9,.4]];
  blocks.forEach(b=>{
    const y=kernel.groundH(b[0],b[1]);
    kernel.put("stone",kernel.RB(b[2],b[3],b[2]*.68,.06),b[0],y+b[3]/2,b[1],{ry:b[4],uv:1.5});
    kernel.put("chisel",kernel.RB(b[2]*.82,.08,b[2]*.5,.02),b[0],y+b[3]+.03,b[1],{ry:b[4],uv:1.2});
    kernel.collideBox(b[0],b[1],b[2]/2,b[2]*.36,b[4],{y1:y+b[3]+.08,kind:"stoneblock"});
    kernel.supportBox(b[0],b[1],b[2]/2,b[2]*.36,b[4],y+b[3]+.08,{kind:"stoneblock"});
  });
  // tripod crane with a hanging lintel
  const x=22.2,z=17.2,y=kernel.groundH(x,z);
  for(let i=0;i<3;i++){const a=i/3*kernel.TAU+.4;
    kernel.beam("log",[x+Math.cos(a)*1.7,y,z+Math.sin(a)*1.7],[x,y+4.6,z],.09);
    kernel.collide(x+Math.cos(a)*1.7,z+Math.sin(a)*1.7,.18,{y1:y+2,kind:"crane",los:false});
  }
  kernel.put("rope",kernel.CYL(.025,.025,2.2,6),x,y+3.5,z);
  kernel.put("stone",kernel.RB(1.7,.42,.62,.05),x,y+2.25,z,{ry:.35,uv:1.4});
  kernel.put("iron",kernel.TOR(.22,.035),x,y+4.45,z,{ry:.4});
  kernel.woodPile(17.8,20.5,.5,6);kernel.crate(18.7,18.2,.9,.2);
}

function buildCaravanStation(){
  const x=47,z=10.5,y=kernel.groundH(x,z);
  hangingSign(42.5,5.2,.18,0,1.08);
  kernel.cart(43.5,9.2,-.25);kernel.cart(52.5,7.2,.35);
  // long stable lean-to with stalls, hay and a tack wall
  kernel.push(50.5,kernel.groundH(50.5,15),15,{ry:-.08});
  for(let i=0;i<6;i++){
    const px=-5+i*2;
    kernel.put("log",kernel.CYL(.1,.14,3.6,9),px,1.8,-1.7);
    kernel.put("log",kernel.CYL(.1,.14,4.4,9),px,2.2,1.8);
    if(i<5){
      kernel.beam("log",[px,.65,1.8],[px+2,.65,1.8],.06);
      kernel.beam("log",[px,1.35,1.8],[px+2,1.35,1.8],.06);
    }
  }
  kernel.put("shingle",kernel.RB(11.6,.13,4.7,.04),0,4.18,0,{rx:-.2,uvx:6,uvy:1.7,uv:1});
  for(let i=0;i<12;i++)kernel.put("log",kernel.CYL(.055,.07,4.7,7),-5.5+i,4.02,0,{rx:Math.PI/2-.2});
  for(let i=0;i<5;i++){
    const px=-4+i*2;
    kernel.put("rope",kernel.rockGeo(20+i,12,.2,.35),px,.42,1.15,{sx:.78,sy:.48,sz:.55,uv:1.6});
    kernel.put("fabric",kernel.RB(.72,.08,.5,.02),px+.55,1.72,1.72,{rx:.18,col:[0x7a4a3a,0x2e4a52,0x6d3f46,0x354f36,0x8a6a3a][i]});
  }
  kernel.lanternHead(-4.8,3.15,-1.85,1);kernel.lanternHead(0,3.15,-1.85,1);kernel.lanternHead(4.8,3.15,-1.85,1);
  kernel.pop();
  kernel.collideBox(50.5,16.7,5.7,.28,-.08,{y1:kernel.groundH(50.5,15)+2.2,kind:"stable"});
  for(let i=0;i<6;i++)kernel.collide(45.7+i*1.98,13.35-i*.16,.2,{y1:y+3.7,kind:"stablepost",los:false});
  trough(46.5,12.2,-.08);trough(53.5,11.4,-.08);
  // hitching rails, cargo stacks, water barrels and a night fire
  kernel.fenceRun(41.5,13.5,46,14.2);kernel.fenceRun(54,13.8,58,12.8);
  [[44,12.2],[45.2,12.8],[55.5,9.5],[56.6,10.3],[48.5,6.2]].forEach((p,i)=>{
    kernel.crate(p[0],p[1],1.05,kernel.rr(0,3));
    if(i%2===0)kernel.crate(p[0]+.15,p[1]-.1,.82,kernel.rr(0,3),kernel.groundH(p[0],p[1])+.84);
    kernel.barrel(p[0]+1.15,p[1]+.35,.95);
  });
  kernel.sack(47.2,7.2,1.2);kernel.sack(48.1,7.7,1);kernel.woodPile(57.5,15.5,.4,6);
  const fy=kernel.groundH(49.5,9.2);
  for(let i=0;i<9;i++){const a=i/9*kernel.TAU;
    kernel.put("rock",kernel.rockGeo(60+i,9,.42,.3),49.5+Math.cos(a)*1.05,fy+.22,9.2+Math.sin(a)*1.05,
      {sx:.38,sy:.3,sz:.34,ry:a,uv:1.2})}
  kernel.brazier(49.5,fy+.05,9.2,1.08);
  kernel.collide(49.5,9.2,1.42,{y1:fy+1.35,kind:"campfire",los:false});
  bench(47.2,9.4,Math.PI/2);bench(51.8,9.0,-Math.PI/2);
  const p1=stringPole(42.8,7.2,4.2),p2=stringPole(48.5,5.8,4.2),p3=stringPole(54.5,6.4,4.2);
  lanternString(p1,p2,.5,5);lanternString(p2,p3,.5,5);
  tent(58.5,17.5,-.55,0x7d6c50);tent(61.5,13.5,-.9,0x6d6250);
}

function buildFortressCamp(){
  tent(67,9.5,-.35,0x5d6873);tent(72.5,13,-.7,0x4a5a68);tent(76,7.5,-.2,0x68727a);
  archeryTarget(70,2.5,-.5);archeryTarget(73.5,.5,-.5);archeryTarget(77,-1.2,-.5);
  kernel.fenceRun(64,15,70,17);kernel.fenceRun(70,17,77,15.5);
  kernel.crate(66,13.5,1.1,.3);kernel.crate(67.2,14.2,.9,.8);kernel.barrel(75,11,1);kernel.barrel(76,11.7,.9);
  kernel.woodPile(79,12.5,.2,6);
  const p1=stringPole(65.5,6.5,4.3),p2=stringPole(72,4.8,4.3),p3=stringPole(78.5,4.2,4.3);
  lanternString(p1,p2,.45,5);lanternString(p2,p3,.45,5);
}

function gatekeeperStatue(x,z,ry,flip){
  /* 2026-12-27 修復第 10 項：基座下沉+裙座台階，斜坡上不懸空 */
  const y=kernel.groundH(x,z)-.3;kernel.push(x,y,z,{ry:ry});
  kernel.put("stone",kernel.RB(4.6,1.3,4.2,.1),0,-.55,.1,{uv:1.9}); // 裙座埋入斜坡
  kernel.put("stone",kernel.RB(4.0,.65,3.6,.09),0,.02,.12,{uv:1.8});
  kernel.put("stone",kernel.RB(3.4,1.0,3.0,.12),0,.5,0,{uv:1.8});
  kernel.put("stone",kernel.RB(2.7,.55,2.4,.08),0,1.25,0,{uv:1.6});
  [-1,1].forEach(s=>{
    kernel.put("stone",kernel.CYL(.42,.58,3.4,12),s*.62,3.1,0,{uv:1.7});
    kernel.put("stone",kernel.RB(.78,.55,1.25,.08),s*.62,1.65,.28,{uv:1.3});
    kernel.put("iron",kernel.TOR(.52,.07),s*.62,4.55,0,{rx:Math.PI/2});
  });
  kernel.put("stone",kernel.lathe([[.72,0],[1.05,.5],[1.18,1.7],[1.02,2.8],[.72,3.45]],18),0,4.55,0,{sz:.72,uvx:4,uv:1});
  kernel.put("iron",kernel.TOR(1.02,.09),0,5.05,0,{rx:Math.PI/2,sz:.72});
  kernel.put("steel",kernel.RB(.28,2.5,.14,.04),0,6.55,.78,{uv:1.2});
  kernel.put("crystal",new kernel.THREE.OctahedronGeometry(.34,0),0,7.15,.9,{sy:1.5,sz:.45});
  // one arm bears a door-shield, the other the great bolt
  kernel.beam("stone",[flip*.95,7.55,0],[flip*1.65,6.2,.35],.34);
  kernel.beam("stone",[-flip*.95,7.55,0],[-flip*1.45,6.7,.25],.34);
  kernel.push(flip*1.85,1.55,.55,{ry:flip*.12});
  for(let i=0;i<5;i++)kernel.put("wood",kernel.RB(.52,5.6-Math.abs(i-2)*.25,.22,.035),-1.05+i*.52,2.8,0,{uvy:2.2,uv:1});
  [1.0,2.8,4.6].forEach(yy=>{
    kernel.put("iron",kernel.RB(2.75,.34,.08,.02),0,yy,.16,{uvx:2,uv:1});
    for(let i=0;i<7;i++)kernel.put("iron",kernel.SPH(.09,8,6),-1.15+i*.38,yy,.24,{sz:.6});
  });
  kernel.put("iron",kernel.TOR(.34,.055),flip*.75,2.9,.28,{rx:.15});
  kernel.pop();
  kernel.put("log",kernel.CYL(.16,.2,6.8,12),-flip*1.55,4.7,.35,{uvy:2.4,uv:1});
  kernel.put("iron",kernel.CONE(.3,.9,10),-flip*1.55,8.45,.35);
  [2.2,4.7,7.1].forEach(yy=>kernel.put("iron",kernel.TOR(.23,.045),-flip*1.55,yy,.35,{rx:Math.PI/2}));
  // helm, calm face and crystal eyes
  kernel.put("stone",kernel.SPH(.68,18,13),0,8.65,.02,{sy:1.14,sz:.92,uv:1.5});
  kernel.put("steel",kernel.SPH(.76,18,12),0,8.92,-.08,{sy:1.02,sz:.96,uv:1.5});
  kernel.put("steel",kernel.RB(.18,1.15,1.05,.04),0,9.75,-.05,{uv:1.1});
  [-1,1].forEach(s=>{
    kernel.put("steel",kernel.tube([[s*.55,9.15,-.05],[s*1.15,9.65,-.2],[s*1.45,10.25,-.35]],.11,10,7),0,0,0);
    kernel.put("crystal",kernel.SPH(.085,10,8),s*.25,8.72,.62,{sz:.55,sy:1.3});
  });
  kernel.put("stone",kernel.rockGeo(77,12,.16,.25),0,7.95,.42,{sx:.48,sy:.72,sz:.36,uv:1.3});
  kernel.pop();
  kernel.collide(x,z,2.05,{y0:y-1,y1:y+10.6,kind:"gatekeeperstatue"});
}

function buildLabyrinth(){
  const x=-30,z=-136,base=8.7;
  // slab road west of the giant tree, with milestones and cold lanterns
  const road=[[-24,-72],[-35,-78],[-37,-90],[-34,-106],[-31,-118],[-30,-124]];
  for(let i=0;i<road.length-1;i++){
    const a=road[i],b=road[i+1],n=Math.hypot(b[0]-a[0],b[1]-a[1])/1.25;
    for(let j=0;j<n;j++){
      const t=j/n,px=kernel.lerp(a[0],b[0],t),pz=kernel.lerp(a[1],b[1],t);
      if(kernel.rng()>.92)continue;
      [-.9,.9].forEach(o=>{
        const qx=px+o+(kernel.rng()-.5)*.25,qz=pz+(kernel.rng()-.5)*.25;
        kernel.put("stone",kernel.RB(kernel.rr(1.25,1.7),.15,kernel.rr(.95,1.25),.05),qx,kernel.groundH(qx,qz)+.07,qz,
          {ry:(kernel.rng()-.5)*.22,rz:(kernel.rng()-.5)*.04,uv:1.2});
      });
    }
  }
  kernel.lanternPost(-35.5,-84,1.1,3.8);kernel.lanternPost(-32.5,-101,2.2,3.8);kernel.lanternPost(-27.5,-114,.5,3.8);
  kernel.standingStone(-38,-96,4.4,.4,true);kernel.standingStone(-29,-108,3.5,-.3,false);
  hangingSign(-25.5,-119,.12,2,1.05);
  // tower shell rising into the next floor
  kernel.put("stone",kernel.CYL(7.2,10.4,86,28),x,base+41,z,{uvx:10,uvy:14,uv:1});
  /* 2026-12-27 修復第 10 項：塔基巨石後移+縮深，前緣退到封印門
     之後（原 sz10.6 前緣 z=-125.4 穿插拱門/木門） */
  {const g=kernel.rockGeo(91,24,.24,.42),o={sx:11.2,sy:8.4,sz:8.4,uv:2.6};
   /* 巨石落地：中心下沉+拉高，石底埋入地形（原底緣在坡面側浮空） */
   kernel.put("rock",g,x,base+2.1,z-4.6,o);
   kernel.collideRock(g,x,base+2.1,z-4.6,o,{y0:base-2,y1:base+8.5,kind:"labyrinth",clipZ:.96,surfY:base-.2});}
  /* 塔基裙石環：逐顆貼合 groundH 落地，封住塔身與坡面接縫 */
  for(let i=0;i<14;i++){
    const a=i/14*kernel.TAU+.22;
    if(Math.abs(((a-Math.PI/2+Math.PI*3)%kernel.TAU)-Math.PI)<.42)continue; // 南門淨空
    const px=x+Math.cos(a)*10.9,pz=z+Math.sin(a)*10.9,gy=kernel.groundH(px,pz);
    const g=kernel.rockGeo(120+i*3.7,14,.4,.35);
    const o={sx:kernel.rr(1.5,2.3),sy:kernel.rr(1.1,1.8),sz:kernel.rr(1.3,2.0),
      ry:kernel.rr(0,3),uv:1.9};
    kernel.put("rock",g,px,gy+o.sy*.18,pz,o);
    kernel.collideRock(g,px,gy+o.sy*.18,pz,o,{y0:gy-1,y1:gy+o.sy*1.1,kind:"labyrinth"});
  }
  for(let i=0;i<7;i++){
    const y=base+9+i*11.5,r=kernel.lerp(10.0,7.5,i/6);
    kernel.put("steel",kernel.TOR(r+.22,.34),x,y,z,{rx:Math.PI/2,uv:4});
    for(let j=0;j<22;j++){const a=j/22*kernel.TAU;
      kernel.put("iron",kernel.SPH(.2,8,6),x+Math.cos(a)*(r+.5),y,z+Math.sin(a)*(r+.5))}
  }
  for(let i=0;i<8;i++){
    const a=i/8*kernel.TAU+.22;
    if(Math.abs(((a-Math.PI/2+Math.PI*3)%kernel.TAU)-Math.PI)<.34)continue;
    /* 扶壁石板/鋼肋向下延伸埋入坡面（原底緣 base-1/base 在低側浮空） */
    kernel.put("stone",kernel.RB(1.25,23,3.2,.14),x+Math.cos(a)*9.6,base+6.2,z+Math.sin(a)*9.6,
      {ry:-a+Math.PI/2,rz:Math.cos(a)*.08,rx:-Math.sin(a)*.08,uv:2});
    kernel.put("steel",kernel.RB(.5,18,.5,.06),x+Math.cos(a)*10.7,base+4.2,z+Math.sin(a)*10.7,{ry:-a,uv:1.4});
  }
  for(let i=0;i<26;i++){
    const a=kernel.rr(0,kernel.TAU),y=base+13+i*2.7,r=kernel.lerp(9.7,7.5,i/25);
    kernel.push(x+Math.cos(a)*(r+.08),y,z+Math.sin(a)*(r+.08),{ry:-a+Math.PI/2});
    kernel.put("dark",kernel.archPlane(.72,1.8),0,0,0);
    kernel.put("window",kernel.archPlane(.46,1.5),0,.08,.05);
    kernel.glowPts.push(kernel.worldPt(0,.8,.55));
    kernel.pop();
  }
  // sealed south gate: timber, iron, one immense bolt and a crystal lock
  kernel.push(x,base+1.2,z+9.65,{});
  kernel.put("stone",kernel.RB(8.6,11.5,1.5,.16),0,5.4,-.45,{uvx:2.4,uvy:2.4,uv:1});
  kernel.put("dark",kernel.archPlane(5.5,8.2),0,0,.38);
  [-1,1].forEach(s=>{
    kernel.push(s*1.32,0,.52,{});
    for(let i=0;i<5;i++)kernel.put("wood",kernel.RB(.5,7.4-Math.abs(i-2)*.28,.2,.035),
      s*(-1.05+i*.52),3.7,0,{uvy:2.8,uv:1});
    kernel.pop();
    kernel.put("banner",kernel.wavyBanner(1.45,5.4,.24),s*3.65,6.4,.55);
    kernel.brazier(s*3.3,.15,1.25,1.18);
  });
  kernel.archTrim(5.4,8.1,.48);
  [1.2,3.2,5.2,7.0].forEach(y=>{
    kernel.put("iron",kernel.RB(5.35,.38,.09,.02),0,y,.72,{uvx:3,uv:1});
    for(let i=0;i<13;i++)kernel.put("iron",kernel.SPH(.1,8,6),-2.45+i*.41,y,.82,{sz:.6});
  });
  kernel.put("log",kernel.CYL(.24,.28,7.2,13),0,4.25,.95,{rz:Math.PI/2,uvy:3,uv:1});
  [-2.6,2.6].forEach(px=>kernel.put("iron",kernel.TOR(.36,.07),px,4.25,.95,{ry:Math.PI/2}));
  kernel.put("crystal",new kernel.THREE.OctahedronGeometry(.62,0),0,4.25,1.18,{sy:1.55,sz:.5});
  kernel.bigGlowPts.push(kernel.worldPt(0,4.25,1.7));
  kernel.put("storySign",signPlane(2,3.5,1.45),0,9.25,.42);
  kernel.pop();
  kernel.collide(x,z,10.42,{y0:base-2,y1:96,kind:"labyrinth"});   // tower shell foot is r=10.4
  gatekeeperStatue(-39.2,-127.5,.1,1);
  gatekeeperStatue(-20.8,-127.5,-.1,-1);
  // broad entrance steps with a matching ramp
  for(let i=0;i<7;i++){
    const zz=-120.5-i*.82,y=8.85+i*.22;
    kernel.put("stone",kernel.RB(7.6-i*.25,.24,1.0,.05),x,y,zz,{uv:1.6});
  }
  kernel.supportRamp(x,-119.8,8.82,x,-126.2,10.28,6.8,{kind:"labyrinthsteps",thick:.2});
  kernel.crystalCluster(-39,-120,1.1);kernel.crystalCluster(-20.5,-121,.95);
}

function buildStoryAndLife(){
  buildCouncil();buildMasonYard();buildCaravanStation();buildFortressCamp();buildLabyrinth();
  hangingSign(-17.5,-65.5,.35,3,1);
  hangingSign(-43.5,7.5,1.25,5,.95);
  laundryLine(-15.5,18.8,-7.5,20.2);
  laundryLine(7.5,20.5,15.5,18.8);
  laundryLine(-19,-20.5,-11.5,-21.8);
  laundryLine(20,-19.5,26.5,-16.5);
  gardenBed(12.5,18.2,.08);gardenBed(16.2,17.2,.08);gardenBed(-18.5,-18.2,-.25);
  bench(-16.4,9.6,1.15); // 避開露露夜井路線bench(-6.2,12.2,-1.2);bench(15.5,-6.5,2.7);
  trough(-20.5,14.8,.25);
  // market rugs, baskets and overhead lanterns
  [[-4,-8.6,.12,0x6d3f46],[3.5,-9.4,-.08,0x2e4a52],[12,-7.8,-.5,0x7a5a34]].forEach(r=>{
    kernel.put("fabric",kernel.PLANE(4.8,2.5),r[0],kernel.groundH(r[0],r[1])+.04,r[1],{rx:-Math.PI/2,ry:r[2],col:r[3]});
    for(let i=0;i<5;i++){
      const bx=r[0]-1.7+i*.85,bz=r[1]+((i%2)?.55:-.35),by=kernel.groundH(bx,bz);
      kernel.put("wood",kernel.lathe([[.18,0],[.3,.08],[.36,.34],[.4,.42]],12),bx,by,bz,{uvx:2.4,uv:1});
      for(let j=0;j<7;j++)kernel.put("fabric",kernel.SPH(.1,8,6),bx+kernel.rr(-.2,.2),by+.46+kernel.rr(0,.12),bz+kernel.rr(-.18,.18),
        {col:[0xb8543f,0xd8a45c,0x7d8455,0xe0d2b2][(i+j)%4]});
    }
  });
  const m1=stringPole(-8.5,-7.2,4.4),m2=stringPole(-.5,-6.2,4.4),
        m3=stringPole(7.5,-6.8,4.4),m4=stringPole(15.5,-5.8,4.4);
  lanternString(m1,m2,.5,6);lanternString(m2,m3,.5,6);lanternString(m3,m4,.5,6);
  const q1=stringPole(-17,4.2,4.3),q2=stringPole(-9,2.6,4.3),q3=stringPole(-1,3.6,4.3);
  lanternString(q1,q2,.48,6);lanternString(q2,q3,.48,6);
  // buckets and flower pots by the well
  [[-12.8,10.8],[-7.2,10.5],[-12.4,6.2]].forEach(p=>{
    const y=kernel.groundH(p[0],p[1]);
    kernel.put("wood",kernel.lathe([[.22,0],[.3,.08],[.34,.46],[.37,.54]],13),p[0],y,p[1],{uvx:2.4,uv:1});
    kernel.put("leaf",kernel.PLANE(.75,.8),p[0],y+.82,p[1],{ry:kernel.rr(0,3)});
    kernel.collide(p[0],p[1],.38,{y1:y+.6,kind:"pot",los:false});
  });
  // a broken handcart and old warning stones at the canyon mouth
  kernel.cart(-52,-6.5,.65);
  kernel.standingStone(-46,13,3.2,.2,true);kernel.standingStone(-57,10,2.5,-.4,false);
  // goat shelter inside the village pen
  kernel.push(-24.5,kernel.groundH(-24.5,14.5),14.5,{ry:.45});
  [[-1.6,-1],[1.6,-1],[-1.6,1],[1.6,1]].forEach(p=>kernel.put("log",kernel.CYL(.08,.11,2.5,8),p[0],1.25,p[1]));
  kernel.put("shingle",kernel.RB(4.1,.11,2.9,.03),0,2.72,0,{rx:.16,uvx:3,uv:1});
  kernel.put("rope",kernel.rockGeo(35,12,.2,.35),0,.38,.35,{sx:1.25,sy:.5,sz:.75,uv:1.6});
  kernel.pop();kernel.collideBox(-24.5,14.5,1.65,1.05,.45,{y1:kernel.groundH(-24.5,14.5)+1.1,kind:"goatshelter",los:false});
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.buildStoryAndLife = buildStoryAndLife;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;



/* ══════════ story places and village life ══════════
   The design proposal made walkable: council table, caravan station,
   mason's yard, laundry and lantern strings, fortress camp, and the
   labyrinth tower with its sealed gatekeeper statues. */
signAtlasC = kernel.cnv(1536,512,(g,w,h)=>{
  const labels=["雲帆驛站","攻略組會議","迷宮塔","巨樹古道","石匠工坊","西門之外"];
  labels.forEach((label,i)=>{
    const x=(i%3)*512,y=((i/3)|0)*256;
    g.save();g.translate(x,y);
    g.drawImage(kernel.woodC,0,20,512,300);
    g.fillStyle="rgba(24,14,6,.52)";g.fillRect(0,0,512,256);
    g.strokeStyle="rgba(216,180,120,.86)";g.lineWidth=5;g.strokeRect(16,16,480,224);
    g.strokeStyle="rgba(127,212,232,.42)";g.lineWidth=2;g.strokeRect(28,28,456,200);
    g.textAlign="center";g.textBaseline="middle";
    g.font="900 "+(label.length>4?76:92)+"px 'Noto Serif TC',serif";
    g.fillStyle="rgba(8,5,2,.92)";g.fillText(label,259,134);
    g.fillStyle="#ecd7aa";g.fillText(label,256,128);
    g.restore();
  });
});

kernel.MAT.storySign=kernel.std(signAtlasC,{roughness:.86,bump:false});

kernel.MAT.storySign.map.wrapS=kernel.MAT.storySign.map.wrapT=kernel.THREE.ClampToEdgeWrapping;
}
