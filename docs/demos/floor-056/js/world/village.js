/**
 * 第 56 層 帕尼村與巨樹古道 — 帕尼村
 * 職責：岩鑿屋、市集、鐵匠鋪、羊圈、小門
 * 來源：原單檔 index.html 第 1463–1728 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CONE, CYL, HOUSES, M4, MAT, PLANE, RB, SPH, TAU, THREE, TOR,
 *   WELL, archPlane, barrel, beam, bigGlowPts, chimneys, collide, collideBox,
 *   collideRock, collideSeg, composeM, crate, fenceRun, fireSrc, glowPts, groundH,
 *   lanternHead, lanternPost, lathe, lerp, mulberry, pop, prep, push, put, rng,
 *   rockGeo, rr, sack, supportCircle, tube, woodPile, worldPt
 * 匯出（kernel 共享）：archTrim, buildVillage, canopy, cart, flags, houseDoorTrims,
 *   houseFacades, leafCards, smallTree
 */

let kernel;



/* ══════════ rock-cut dwellings ══════════ */
function archTrim(w,h,z,mat,collect){ // voussoir stones around an arch
  // collect 給定時零件不進全域 bucket，交呼叫端合併成獨立 mesh（門框柱隨牆淡出）
  const put=(key,geo,x,y,zz,o)=>collect?collect(key,geo,x,y,zz,o):kernel.put(key,geo,x,y,zz,o);
  const r=w/2+.14,n=9;
  for(let i=0;i<n;i++){const a=Math.PI-(i+.5)/n*Math.PI;
    put(mat||"stone",kernel.RB(.34,.46,.24,.04),Math.cos(a)*r,(h-w/2)+Math.sin(a)*r,z,{rz:a-Math.PI/2,uv:1.2})}
  [-1,1].forEach(s=>{for(let y=.3;y<h-w/2;y+=.62)
    put(mat||"stone",kernel.RB(.36,.58,.24,.04),s*(w/2+.16),y,z,{uv:1.2})});
  put("stone",kernel.RB(w+.9,.2,.34,.04),0,h+.32,z,{uv:1.4});                    // drip lintel
}

function houseWindow(x,y,z,w,h,shutters){
  kernel.push(x,y,z,{});
  kernel.put("dark",kernel.archPlane(w+.16,h+.16),0,-.06,.01);
  kernel.put("window",kernel.archPlane(w,h),0,0,.05);
  kernel.archTrim(w,h,.08);
  kernel.put("stone",kernel.RB(w+.55,.14,.34,.03),0,-.1,.12,{uv:1.2});                  // sill
  if(shutters)[-1,1].forEach(s=>{
    kernel.put("wood",kernel.RB(w*.52,h*.86,.06,.015),s*(w/2+.42),h*.44,.1,{ry:s*.5,uvx:.5,uvy:1.2,uv:1});
    kernel.put("iron",kernel.RB(.3,.07,.04,.01),s*(w/2+.14),h*.72,.14)});
  const p=kernel.worldPt(0,h*.5,.4);kernel.glowPts.push(p);
  kernel.pop();
}

/* 岩體裁切：主岩/肩岩只留在室內牆外，避免球體凸進可進入室內與樓梯 */
function clipRock(g,axis,limit,keepLess){
  const p=g.attributes.position,ai=axis==="x"?0:2;
  for(let i=0;i<p.count;i++){
    const v=p.getComponent(i,ai);
    if(keepLess ? v>limit : v<limit) p.setComponent(i,ai,limit);
  }
  p.needsUpdate=true;g.computeVertexNormals();return g;
}
function buildHouse(hs,idx){
  const[x,z,ry,w,h]=hs;const R=kernel.mulberry(200+idx*17);
  kernel.push(x,0,z,{ry:ry});
  // the crag it is carved from, plus shoulders — colliders measured from
  // the same geometry; the crag's front is clipped flat so the carved
  // facade, door and porch stay reachable while the back and sides are solid
  /* 主岩體後移讓出可進入室內（interiors.js 建內牆/家具/門）；
     碰撞改由室內牆段承擔（kind:"house"，含防翻牆高度），不再用整顆岩體徑向碰撞擋門。 */
  /* 2026-12-29b 室內深 14.2m、內寬 w+1.05：主岩後移到後牆之後，
     肩岩拉長（sz 4.8→7.6）覆蓋深室兩側、裁切面退到內牆外 0.28m，
     外部看仍是岩體、內部不凸岩。 */
  {const g=clipRock(kernel.rockGeo(idx*3.1+2,30,.36,.42),"z",.16,true),
     o=Object.assign({sx:w*.95,sy:h*.98,sz:5.6},kernel.wallUV(w*1.9,h*1.96,5.6));
   kernel.put("rock",g,0,h*.36,-15.6,o);}
  {const g=clipRock(kernel.rockGeo(idx*5.7+8,20,.44,.4),"x",(.28*w-.28)/3.2,true),
     o={sx:3.2,sy:h*.55,sz:7.6,uv:2};
   kernel.put("rock",g,-w*.78,h*.2,-7.6,o);
   kernel.collideRock(g,-w*.78,h*.2,-7.6,o,{y0:-1,y1:h*.8,kind:"houserock",surfY:-.2});}
  {const g=clipRock(kernel.rockGeo(idx*7.3+4,20,.44,.4),"x",(-.3*w+.28)/2.8,false),
     o={sx:2.8,sy:h*.46,sz:7.4,uv:2};
   kernel.put("rock",g,w*.8,h*.16,-7.6,o);
   kernel.collideRock(g,w*.8,h*.16,-7.6,o,{y0:-1,y1:h*.72,kind:"houserock",surfY:-.2});}
  kernel.put("rock",clipRock(kernel.rockGeo(idx*9.1,16,.4,.35),"z",-.05,true),
    w*.2,h*.92,-13.4,{sx:3.8,sy:1.7,sz:3.2,uv:1.8});
  // chiselled facade with an irregular brow; 拱門洞真開口（門扇由 interiors.js 動態掛載）
  const dx=(idx%3-1)*1.5;
  const sh=new kernel.THREE.Shape();const hw=w/2;
  sh.moveTo(-hw,0);sh.lineTo(-hw,h*.62);
  sh.quadraticCurveTo(-hw*.92,h*.94,-hw*.42,h*.99);
  sh.quadraticCurveTo(0,h*1.06,hw*.45,h*.97);
  sh.quadraticCurveTo(hw*.95,h*.9,hw,h*.58);sh.lineTo(hw,0);sh.closePath();
  {const hole=new kernel.THREE.Path();
   hole.moveTo(dx-.72,0);hole.lineTo(dx-.72,2.24);
   hole.absarc(dx,2.24,.72,Math.PI,0,true);
   hole.lineTo(dx+.72,0);hole.closePath();sh.holes.push(hole);}
  const fg=new kernel.THREE.ExtrudeGeometry(sh,{depth:.9,bevelEnabled:true,bevelThickness:.22,bevelSize:.2,bevelSegments:2,curveSegments:10});
  /* Gemini 二包：立面獨立 mesh（室內過肩鏡頭時 interiors 淡出牆面/門框），UV 依牆寬高 */
  {const g2=kernel.prep(fg,{uv:1,uvx:.21,uvy:.21}); // Extrude UV 本身以公尺計，固定比例即不拉伸
   g2.applyMatrix4(kernel.M4.clone().multiply(kernel.composeM(0,0,-.75,{})));
   const fm=new kernel.THREE.Mesh(g2,kernel.MAT.chisel.clone());
   fm.material.transparent=true;fm.castShadow=true;fm.receiveShadow=true;
   kernel.scene.add(fm);
   (kernel.houseFacades=kernel.houseFacades||[])[idx]=fm;}
  // timber eaves shelf over the facade, mossy shingles（獨立 mesh 供室內透視淡出）
  const roofGeos=[];
  const roofPut=(geo,x,y,z,o)=>{const g=kernel.prep(geo,o||{});
    g.applyMatrix4(kernel.M4.clone().multiply(kernel.composeM(x,y,z,o||{})));
    roofGeos.push(g);};
  roofPut(kernel.RB(w*.94,.13,1.7,.04),0,h*.86,.62,{rx:.42,uvx:4,uvy:1.1,uv:1});
  for(let i=0;i<7;i++){const bx=kernel.lerp(-w*.42,w*.42,i/6);
    kernel.beam("log",[bx,h*.72,.1],[bx,h*.8,1.25],.07)}
  // door: deep reveal, stone trim, steps（可開門扇見 interiors.js）
  kernel.push(dx,0,.16,{});
  { // 門框柱獨立 mesh（克隆材質）：interiors 註冊淡出，與立面/門扇同步 0.15
   const geos=[];
   archTrim(1.62,3.1,.1,null,(key,geo,x,y,z,o)=>{
     const g=kernel.prep(geo,o||{});
     g.applyMatrix4(kernel.M4.clone().multiply(kernel.composeM(x,y,z,o||{})));
     geos.push(g);});
   const tm=new kernel.THREE.Mesh(
     kernel.THREE.BufferGeometryUtils.mergeGeometries(geos,false),
     kernel.MAT.stone.clone());
   tm.castShadow=true;tm.receiveShadow=true;kernel.scene.add(tm);
   (kernel.houseDoorTrims=kernel.houseDoorTrims||[])[idx]=tm;}
  for(let i=0;i<3;i++)kernel.put("stone",kernel.RB(2.3-i*.3,.17,.62,.04),0,.08+i*.13,.95-i*.3,{uv:1.3});
  kernel.lanternHead(1.35,2.5,.55,.95);
  kernel.beam("iron",[1.35,3.05,.1],[1.35,2.95,.55],.03);
  kernel.pop();
  // windows: two low, one small high in the rock
  const wy=1.55;
  houseWindow(dx>0?-w*.3:w*.3,wy,.2,.95,1.5,idx%2===0);
  if(idx%3!==2)houseWindow(dx>0?w*.34:-w*.34,wy+.15,.2,.8,1.3,idx%2===1);
  kernel.push((idx%2?1:-1)*w*.16,h*.66,.24,{});
  kernel.put("dark",new kernel.THREE.CircleGeometry(.52,20),0,0,.01);
  kernel.put("window",new kernel.THREE.CircleGeometry(.44,20),0,0,.05);
  kernel.put("stone",kernel.TOR(.52,.1),0,0,.06,{uv:1.4});
  kernel.put("iron",kernel.RB(.06,.9,.05,.01),0,0,.09);kernel.put("iron",kernel.RB(.9,.06,.05,.01),0,0,.09);
  kernel.glowPts.push(kernel.worldPt(0,0,.4));kernel.pop();
  // stone chimney with a clay pot, pine smoke
  const cx=w*.3*(idx%2?1:-1);
  kernel.put("stone",kernel.CYL(.34,.48,2.6,11),cx,h+.7,-11.8,{uv:1.8});
  kernel.put("stone",kernel.CYL(.5,.42,.26,11),cx,h+2.05,-11.8,{uv:1.5});
  kernel.put("dark",kernel.CYL(.3,.3,.1,11),cx,h+2.2,-11.8);
  kernel.chimneys.push(kernel.worldPt(cx,h+2.3,-11.8));
  // porch on some: posts, lean-to roof, bench, hanging herbs
  if(idx%2===0){
    [-2.2,2.2].forEach(px=>{kernel.put("log",kernel.CYL(.1,.13,2.9,9),dx+px,1.45,2.1);
      kernel.put("stone",kernel.CYL(.3,.4,.35,9),dx+px,.17,2.1,{uv:1.4});
      kernel.beam("log",[dx+px,2.5,2.1],[dx+px*.82,3.05,1.2],.06)});
    kernel.put("log",kernel.CYL(.09,.1,5.2,9),dx,2.95,2.1,{rz:Math.PI/2});
    roofPut(kernel.RB(5.6,.1,2.6,.03),dx,3.3,1.15,{rx:.3,uvx:3.4,uvy:1.3,uv:1});
    kernel.put("wood",kernel.RB(1.7,.09,.45,.02),dx-1.6,.52,.75);
    [-.7,.7].forEach(o=>kernel.put("log",kernel.RB(.12,.5,.38,.02),dx-1.6+o,.26,.75));
    {const bp=kernel.worldPt(dx-1.6,0,.75); // 門廊長凳可坐（家具互動）
     if(kernel.addFurniture)kernel.addFurniture("chair",bp.x,
       kernel.groundH(bp.x,bp.z),bp.z,ry,"門廊長凳",{seatY:.56});}
    for(let i=0;i<4;i++){const hx=dx+1.1+i*.42;
      kernel.put("rope",kernel.CYL(.012,.012,.5,5),hx,2.7,2.05);
      kernel.put("leaf",kernel.PLANE(.34,.55),hx,2.25,2.05,{ry:R()*3});
      kernel.put("leaf",kernel.PLANE(.34,.55),hx,2.25,2.05,{ry:R()*3+1.5})}
  }
  {const rm=new kernel.THREE.Mesh(
     kernel.THREE.BufferGeometryUtils.mergeGeometries(roofGeos,false),
     kernel.MAT.shingle.clone());
   rm.castShadow=true;rm.receiveShadow=true;kernel.scene.add(rm);
   (kernel.houseRoofs=kernel.houseRoofs||[])[idx]=rm;}
  // yard dressing
  const side=idx%2?1:-1;
  kernel.pop();
  const fx=Math.sin(ry),fz=Math.cos(ry),rx2=Math.cos(ry),rz2=-Math.sin(ry);
  const P=(lx,lz)=>[x+rx2*lx+fx*lz, z+rz2*lx+fz*lz];
  let p=P(side*w*.42,1.6);kernel.woodPile(p[0],p[1],ry,6);
  /* 庭院桶避開門口通道（dx±1.6 內不放，糧倉實測擋門） */
  const barrelLx=Math.abs(dx-(-side*w*.4))<1.9?-dx+(dx>=0?-2.9:2.9):-side*w*.4;
  p=P(barrelLx,1.3);kernel.barrel(p[0],p[1],1);p=P(barrelLx+(barrelLx>=0?.8:-.8),1.7);kernel.barrel(p[0],p[1],.88);
  // 庭院雜物避開門口通道（dx 門心 ±1.3m 內不放碰撞物，否則擋進出）
  const crateLx = Math.abs(dx-(-side*2.2))<1.6 ? -dx+ (dx>=0?-2.6:2.6) : -side*2.2;
  p=P(crateLx,2.6);kernel.crate(p[0],p[1],1,ry+.3);
  if(idx%3===0){const sackLx=Math.abs(dx-side*2.6)<1.6?-side*2.6:side*2.6;
    p=P(sackLx,3.2);kernel.sack(p[0],p[1],1.1);
    p=P(sackLx+(sackLx>=0?.7:-.7),2.7);kernel.sack(p[0],p[1],.9)}
  p=P(0,4.6);
  for(let i=0;i<5;i++){const q=P(dx+(kernel.rng()-.5)*.5,1.6+i*.85);
    kernel.put("stone",kernel.CYL(kernel.rr(.42,.6),kernel.rr(.5,.68),.09,9),q[0],kernel.groundH(q[0],q[1])+.04,q[1],{uv:1.2,ry:kernel.rr(0,3)})}
  if(idx%2===0)[-2.2,2.2].forEach(o=>{const q=P(dx+o,2.1);
    kernel.collide(q[0],q[1],.2,{y0:-.3,y1:3.1,kind:"porchpost",los:false})});
}

function buildWell(){
  const[x,z]=[kernel.WELL.x,kernel.WELL.z];kernel.push(x,0,z,{ry:.5});
  kernel.put("stone",kernel.lathe([[1.35,0],[1.42,.2],[1.3,.75],[1.38,1.02],[1.5,1.12],[1.24,1.18],[1.12,1.05],[1.1,.4]],22),0,0,0,{uvx:5,uv:1});
  /* 井水面改動態反射 shader（world/well.js） */
  [-1.45,1.45].forEach(px=>{kernel.put("log",kernel.CYL(.12,.16,3.6,10),px,1.8,0,{uvy:1.6,uv:1});
    kernel.beam("log",[px,2.6,0],[px*.55,3.5,0],.07)});
  kernel.put("log",kernel.CYL(.13,.13,3.1,11),0,2.75,0,{rz:Math.PI/2});                 // windlass
  for(let i=0;i<7;i++)kernel.put("rope",kernel.TOR(.15,.032),-.3+i*.1,2.75,0,{ry:Math.PI/2});
  /* 轆轤搖柄/繩/水桶改動態（world/well.js 打水小遊戲驅動） */
  [-1,1].forEach(s=>kernel.put("shingle",kernel.RB(4.0,.1,1.9,.03),0,4.0,s*.78,{rx:s*.66,uvx:2.6,uvy:1.1,uv:1}));
  kernel.put("log",kernel.CYL(.09,.1,4.2,9),0,4.62,0,{rz:Math.PI/2});
  kernel.lanternHead(1.7,3.1,.5,1);
  kernel.pop();kernel.collide(x,z,1.52,{y0:-.3,y1:1.2,kind:"well"});kernel.supportCircle(x,z,1.28,1.2,{kind:"well"});
  kernel.barrel(x+2.3,z+1.2,1);kernel.barrel(x+2.9,z+.3,.9);
}

function marketStall(x,z,ry,tint){
  kernel.push(x,kernel.groundH(x,z),z,{ry:ry});
  [[-1.8,-1],[1.8,-1],[-1.8,1.1],[1.8,1.1]].forEach((p,i)=>
    kernel.put("log",kernel.CYL(.08,.1,i<2?3.3:2.7,8),p[0],(i<2?3.3:2.7)/2,p[1]));
  // sagging striped canopy
  const cg=new kernel.THREE.PlaneGeometry(4.4,3.0,16,10);
  const cp=cg.attributes.position;
  for(let i=0;i<cp.count;i++){const px=cp.getX(i),py=cp.getY(i);
    cp.setZ(i,-Math.cos(px/4.4*Math.PI)*.16-Math.cos(py/3*Math.PI)*.12+Math.sin(px*4.2)*.035)}
  cg.computeVertexNormals();
  kernel.put("awning",cg,0,3.18,.05,{rx:-Math.PI/2+.24,uv:1});
  kernel.put("log",kernel.CYL(.06,.06,4.4,8),0,3.32,-1.05,{rz:Math.PI/2});
  kernel.put("log",kernel.CYL(.06,.06,4.4,8),0,2.72,1.15,{rz:Math.PI/2});
  for(let i=0;i<9;i++)kernel.put("awning",kernel.PLANE(.46,.34),-2+i*.5,2.5,1.22,{rx:.1});  // valance
  // counter of planks on trestles, goods
  for(let i=0;i<5;i++)kernel.put("wood",kernel.RB(3.7,.07,.34,.015),0,1.06,-.55+i*.36,{uv:1.2});
  [-1.6,1.6].forEach(px=>{kernel.beam("log",[px,0,-.7],[px,1.05,.2],.07);kernel.beam("log",[px,0,.9],[px,1.05,.1],.07)});
  for(let i=0;i<3;i++){const bx=-1.25+i*1.2;
    kernel.put("wood",kernel.RB(1.0,.3,.8,.02),bx,1.26,.1,{ry:(kernel.rng()-.5)*.15});
    for(let j=0;j<14;j++)kernel.put("rope",kernel.SPH(kernel.rr(.09,.13),9,7),
      bx+(kernel.rng()-.5)*.78,1.46+((j/5)|0)*.13,.1+(kernel.rng()-.5)*.55)}
  for(let i=0;i<4;i++)kernel.put("brass",kernel.lathe([[.02,0],[.13,.03],[.16,.2],[.08,.34],[.1,.42]],11),1.15+i*.3,1.1,-.62);
  kernel.put("iron",kernel.tube([[-1.7,2.6,1.1],[-1.7,2.2,1.1]],.02,4,5),0,0,0);
  kernel.lanternHead(-1.7,1.95,1.1,.9);kernel.lanternHead(1.7,1.95,1.1,.9);
  kernel.pop();kernel.collideBox(x,z,1.85,.62,ry,{y1:kernel.groundH(x,z)+1.45,kind:"stall"}); /* 只擋櫃台，棚下可進入 */
  kernel.crate(x+2.6,z+.6,1.1,ry+.4);kernel.crate(x+2.6,z+.6,.9,ry+.9,kernel.groundH(x+2.6,z+.6)+.8);
  kernel.sack(x-2.7,z+.4,1.15);kernel.barrel(x-2.4,z+1.5,1);
}

function cart(x,z,ry){
  kernel.push(x,kernel.groundH(x,z),z,{ry:ry,rz:.02});
  for(let i=0;i<6;i++)kernel.put("wood",kernel.RB(3.2,.08,.3,.015),0,1.02,-.8+i*.32,{uv:1.2});
  [-1,1].forEach(s=>{
    for(let i=0;i<6;i++)kernel.put("log",kernel.CYL(.045,.055,.85,7),-1.5+i*.6,1.45,s*.95,{rx:s*.16});
    kernel.put("log",kernel.CYL(.055,.055,3.3,8),0,1.86,s*1.02,{rz:Math.PI/2});
    kernel.put("log",kernel.CYL(.05,.05,3.3,8),0,1.35,s*.98,{rz:Math.PI/2});
    // spoked wheel with iron tyre
    kernel.push(.2,.92,s*1.08,{});
    kernel.put("iron",kernel.TOR(.92,.055),0,0,0);
    kernel.put("wood",kernel.TOR(.84,.075),0,0,0);
    for(let i=0;i<12;i++){const a=i/12*kernel.TAU;
      kernel.beam("log",[0,0,0],[Math.cos(a)*.82,Math.sin(a)*.82,0],.04)}
    kernel.put("log",kernel.CYL(.2,.2,.3,12),0,0,0,{rx:Math.PI/2});
    kernel.put("iron",kernel.TOR(.2,.04),0,0,.14);
    kernel.pop();
    kernel.beam("log",[1.5,1.0,s*.6],[3.6,.35,s*.45],.07);});
  kernel.put("log",kernel.CYL(.08,.08,2.2,9),.2,.92,0,{rx:Math.PI/2});
  // hay load + sacks
  kernel.put("rope",kernel.rockGeo(4.2,16,.22,.3),-.5,1.65,0,{sx:1.5,sy:.72,sz:.95,uv:2});
  kernel.pop();kernel.collideBox(x,z,1.82,1.14,ry,{y1:kernel.groundH(x,z)+2.0,kind:"cart"});
  kernel.sack(x+2.2,z-1.4,1.1);kernel.crate(x-2.4,z+1.2,1,ry);
}

function forge(x,z,ry){
  kernel.push(x,kernel.groundH(x,z),z,{ry:ry});
  kernel.put("stone",kernel.RB(2.6,1.1,2.0,.12),0,.55,0,{uv:1.8});
  kernel.put("stone",kernel.rockGeo(7.7,18,.2,.3),0,1.7,-.3,{sx:1.35,sy:1.15,sz:1.0,uv:1.6});
  kernel.put("dark",kernel.archPlane(1.1,1.15),0,.95,.72);
  kernel.put("stone",kernel.CYL(.26,.4,2.6,10),.5,3.4,-.5,{uv:1.6});
  kernel.chimneys.push(kernel.worldPt(.5,4.8,-.5));
  const fp=kernel.worldPt(0,1.25,.85);kernel.fireSrc.push({p:fp,s:1.25});kernel.bigGlowPts.push(fp);
  // bellows, anvil, quench barrel, tool rack
  kernel.push(-1.9,.9,.3,{rz:.2,ry:.4});
  kernel.put("wood",kernel.RB(1.3,.16,.8,.06),0,.18,0);kernel.put("wood",kernel.RB(1.3,.16,.8,.06),0,-.1,0);
  kernel.put("rope",kernel.RB(1.15,.2,.66,.08),0,.03,0);
  kernel.beam("log",[-.6,.2,0],[-1.5,.55,0],.05);kernel.pop();
  kernel.put("log",kernel.CYL(.34,.4,.62,11),1.8,.31,1.0);
  kernel.put("iron",kernel.RB(.95,.2,.3,.04),1.8,.82,1.0);
  kernel.put("iron",kernel.CONE(.15,.5,9),2.42,.82,1.0,{rz:-Math.PI/2});
  kernel.put("iron",kernel.RB(.4,.24,.26,.03),1.8,.62,1.0);
  [-1,1].forEach(s=>kernel.put("log",kernel.CYL(.07,.09,3.4,8),s*2.2,1.7,-.6));
  kernel.put("shingle",kernel.RB(5.6,.1,3.0,.03),0,3.75,-.2,{rx:.22,uvx:3.4,uvy:1.4,uv:1});
  kernel.pop();kernel.collideBox(x,z,1.35,.95,ry,{y1:kernel.groundH(x,z)+3.2,kind:"forge"}); /* 只擋爐體，棚下可走動 */
  kernel.barrel(x+2.6,z+1.6,1);kernel.woodPile(x-3,z+1.2,ry+.5,5);
}

function noticeBoard(x,z,ry){
  kernel.push(x,kernel.groundH(x,z),z,{ry:ry});
  [-1.1,1.1].forEach(px=>kernel.put("log",kernel.CYL(.09,.12,2.9,9),px,1.45,0));
  kernel.put("wood",kernel.RB(2.7,1.7,.12,.03),0,1.85,0,{uv:1.4});
  kernel.put("shingle",kernel.RB(3.1,.09,1.0,.03),0,2.95,.12,{rx:.4,uvx:2.4,uv:1});
  const R=kernel.mulberry(311);
  for(let i=0;i<11;i++){const px=-1.1+R()*2.2,py=1.25+R()*1.2;
    kernel.put("rope",kernel.PLANE(.34+R()*.2,.44+R()*.22),px,py,.09,{rz:(R()-.5)*.22})}
  kernel.lanternHead(1.35,2.6,.4,.9);
  kernel.pop();kernel.collideBox(x,z,1.38,.18,ry,{y1:kernel.groundH(x,z)+2.9,kind:"notice"});
}

function buildVillage(){
  kernel.HOUSES.forEach(buildHouse);
  buildWell();
  marketStall(-4,-11.5,.12);marketStall(3.5,-12.5,-.08);marketStall(12,-10.5,-.5);
  kernel.cart(18,6.5,-.7);kernel.cart(-27,-8.5,1.2);
  forge(20.5,15.5,-2.2);
  noticeBoard(-2,10.5,-.4); // 北移避開出生點視線前景
  // lantern posts: plaza ring + roads
  [[-21.5,-9,1.2],[-21.5,9.5,2.2],[-4,-6.5,.4],[2,7,3.4],[12,3,2.8],[22,-3,1.6],[-29,4.5,2.4],
   [-29,-4.5,.8],[-11,-20,1.4],[8,-17,2.6],[16,12,3.8],[-16,14,5.2],[30,4,2.2],
   [-44,4.5,1.2],[-56,-2,.6],[44,4,2.4],[58,2,1.8],[-14,-46,1.2],[-19,-62,.7]
  ].forEach(p=>kernel.lanternPost(p[0],p[1],p[2]));
  // goat pen + fences + hay
  kernel.fenceRun(-26,12,-17,15.5);kernel.fenceRun(-17,15.5,-15,10);kernel.fenceRun(-26,12,-27.5,6);
  kernel.fenceRun(10,17,19,19.5);kernel.fenceRun(24,-16,17,-19);
  [[-21,12.5],[-19,11],[14,18.5]].forEach(p=>{
    kernel.put("rope",kernel.CYL(.75,.75,1.1,14),p[0],kernel.groundH(p[0],p[1])+.75,p[1],{rz:Math.PI/2,ry:kernel.rr(0,3),uv:2});
    kernel.collide(p[0],p[1],.82,{y1:kernel.groundH(p[0],p[1])+1.5,kind:"hay",los:false})});
  // barrels / crates clusters along the road
  [[26,5],[24.5,6.4],[-28.2,11.8],[-6,12.5],[7,13.5],[-14,-14]].forEach((p,i)=>{
    kernel.barrel(p[0],p[1],1);if(i%2)kernel.crate(p[0]+1.1,p[1]+.4,1,kernel.rr(0,3));else kernel.barrel(p[0]+.9,p[1]+.7,.88)});
  // east + north small gates: timber arches with doors ajar
  [[36,2,-Math.PI/2+.055],[-10.2,-34.4,2.72]].forEach(gp=>{
    kernel.push(gp[0],kernel.groundH(gp[0],gp[1]),gp[1],{ry:gp[2]});
    [-1,1].forEach(s=>{
      kernel.put("stone",kernel.RB(1.3,1.0,1.5,.08),s*2.6,.5,0,{uv:1.5});
      kernel.put("log",kernel.CYL(.24,.3,6.4,11),s*2.6,3.2,0,{uvy:2,uv:1});
      kernel.put("log",kernel.CONE(.24,.7,11),s*2.6,6.7,0);
      [1.4,4.4].forEach(y=>kernel.put("iron",kernel.TOR(.34,.05),s*2.6,y,0,{rx:Math.PI/2}));
      kernel.lanternHead(s*2.2,3.6,.7,1);
      const pw=kernel.worldPt(s*2.6,0,0),gy=kernel.groundH(gp[0],gp[1]);
      kernel.collide(pw.x,pw.z,.62,{y0:gy-.4,y1:gy+7,kind:"smallgatepost"});
      // leaf swung open against the wall
      const hinge=kernel.worldPt(s*2.45,0,0);
      kernel.push(s*2.45,0,0,{ry:s*2.25});
      for(let i=0;i<5;i++)kernel.put("wood",kernel.RB(.46,4.4-Math.abs(i-2)*.14,.13,.02),-s*(.26+i*.48),2.25,0,{uvy:1.8,uvx:.3,uv:1});
      [.8,2.3,3.8].forEach(y=>{kernel.put("iron",kernel.RB(2.4,.22,.05,.01),-s*1.22,y,.1);
        for(let i=0;i<6;i++)kernel.put("iron",kernel.SPH(.065,8,6),-s*(.2+i*.42),y,.15,{sz:.6})});
      const leafEnd=kernel.worldPt(-s*2.42,0,0);
      kernel.collideSeg(hinge.x,hinge.z,leafEnd.x,leafEnd.z,.11,{y0:gy-.2,y1:gy+4.55,kind:"door"});
      kernel.pop()});
    kernel.put("log",kernel.CYL(.22,.25,7.4,11),0,5.6,0,{rz:Math.PI/2,uvy:2.6,uv:1});
    kernel.put("log",kernel.CYL(.16,.18,6.4,10),0,6.5,0,{rz:Math.PI/2,uvy:2.6,uv:1});
    [-2.6,0,2.6].forEach(x=>kernel.put("log",kernel.RB(.28,1.1,.5,.04),x,6.05,0));
    kernel.put("shingle",kernel.RB(7.8,.12,2.2,.03),0,7.15,.5,{rx:.55,uvx:4,uv:1});
    kernel.put("shingle",kernel.RB(7.8,.12,2.2,.03),0,7.15,-.5,{rx:-.55,uvx:4,uv:1});
    kernel.pop()});
}

function canopy(cx,cy,cz,r,n,s0,s1){
  for(let i=0;i<n;i++){const a=kernel.rr(0,kernel.TAU),e=kernel.rr(-.55,.85),d=r*(.45+Math.pow(kernel.rng(),.5)*.62);
    kernel.leafCards.push({x:cx+Math.cos(a)*Math.cos(e)*d,y:cy+Math.sin(e)*d*.72+kernel.rr(-1,1),
      z:cz+Math.sin(a)*Math.cos(e)*d,s:kernel.rr(s0,s1),ry:kernel.rr(0,kernel.TAU),rx:kernel.rr(-.5,.5),t:kernel.rng()})}}

function smallTree(x,z,s,lean){
  const y=kernel.groundH(x,z);kernel.push(x,y,z,{s:s,rz:lean||0});
  kernel.put("bark",kernel.tube([[0,-.5,0],[.2,2.2,.1],[-.15,4.4,-.1],[.3,6.2,.2]],.34,14,9),0,0,0,{uvy:3,uv:1});
  for(let i=0;i<7;i++){const a=i/7*kernel.TAU+kernel.rr(-.3,.3),h=3.6+kernel.rng()*2.4,L=kernel.rr(2,3.4);
    kernel.put("bark",kernel.tube([[0,h,0],[Math.cos(a)*L*.5,h+.9,Math.sin(a)*L*.5],
      [Math.cos(a)*L,h+1.7+kernel.rng(),Math.sin(a)*L]],.11,10,7),0,0,0,{uv:1.6})}
  for(let i=0;i<5;i++){const a=i/5*kernel.TAU+.4;
    kernel.put("bark",kernel.tube([[0,.5,0],[Math.cos(a)*1.1,.18,Math.sin(a)*1.1],[Math.cos(a)*2.0,-.15,Math.sin(a)*2.0]],.16,8,7),0,0,0)}
  const c=kernel.worldPt(.2,7.4,0);kernel.pop();
  kernel.canopy(c.x,c.y,c.z,3.6*s,90,2.2*s,3.6*s);
  kernel.collide(x,z,.58*s,{y1:y+7*s,kind:"tree"});
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.archTrim = archTrim;
  kernel.cart = cart;
  kernel.buildVillage = buildVillage;
  kernel.canopy = canopy;
  kernel.smallTree = smallTree;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


kernel.MAT.bone=new kernel.THREE.MeshStandardMaterial({color:0xcfc4ae,roughness:.9});

kernel.MAT.crystal=new kernel.THREE.MeshStandardMaterial({color:0x1d4a55,roughness:.18,metalness:.1,
  emissive:0x178a9c,emissiveIntensity:.38,flatShading:true});

kernel.leafCards = [];
kernel.flags = [];
}
