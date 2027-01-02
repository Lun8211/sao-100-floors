/**
 * 第 56 層 帕尼村與巨樹古道 — 植被散佈
 * 職責：松樹、岩石、草叢、花、旗幟
 * 來源：原單檔 index.html 第 2107–2119 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：FORT, MAT, PLANE, TAU, TREE, closestSeg, collide, collideRock, composeM, fbm, flags, groundH, leafCards, mergeList, pick, rng, rockGeo, rr, scene, supportCircle
 * 匯出（kernel 共享）：scatterNature
 */

let kernel;
let ROAD_LINES;


function roadDist(x,z){
  let d=999;
  for(const line of ROAD_LINES)for(let i=0;i<line.length-1;i++){
    const q=kernel.closestSeg(x,z,line[i][0],line[i][1],line[i+1][0],line[i+1][1]);
    d=Math.min(d,Math.hypot(x-q.x,z-q.z));
  }
  return d;
}

/* Gemini 美術修正：松樹改 3 層交錯倒角錐群（截頂錐＝倒角）＋頂點噪點，
   取代交叉 alpha 卡片。單一幾何供 InstancedMesh 共用，420 株仍 1 draw call；
   每株約 340 三角面。頂點色在 #3D6B35（暗層）/#4E8040（亮層）間依噪點混合。 */
function pinePart(geo,cx,cy,cz,seed,colA,colB,noiseAmp){
  const p=geo.attributes.position,col=new Float32Array(p.count*3);
  const A=new kernel.THREE.Color(colA),B=new kernel.THREE.Color(colB),C=new kernel.THREE.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    // 位置雜湊噪點：同座標頂點位移一致，封閉幾何不裂縫
    const h=Math.sin((x+cx)*12.9898+(y+cy)*78.233+(z+cz)*37.719+seed*17.17)*43758.5453;
    const n=h-Math.floor(h),r=Math.hypot(x,z)||1;
    const d=(n-.5)*noiseAmp;
    p.setXYZ(i,x+x/r*d,y+(n-.5)*noiseAmp*.45,z+z/r*d);
    C.copy(A).lerp(B,Math.min(1,Math.max(0,n*.75+(y>0?.25:0))));
    col[i*3]=C.r;col[i*3+1]=C.g;col[i*3+2]=C.b;
  }
  geo.setAttribute("color",new kernel.THREE.BufferAttribute(col,3));
  geo.computeVertexNormals();
  return geo;
}
function pineGeometry(){
  const T=kernel.THREE,parts=[];
  // 樹幹：微傾斜收分圓柱 + 根盤 + 下層枝幹（垂枝骨架）
  parts.push([pinePart(new T.CylinderGeometry(.14,.34,3.0,8,2),0,1.3,0,1,0x4c3826,0x6b4e33,.05),0,1.3,0,{rz:.03}]);
  for(let k=0;k<5;k++){const a=k/5*kernel.TAU+.4;
    parts.push([pinePart(new T.CylinderGeometry(.035,.07,1.9,6,1),Math.cos(a)*.8,2.5,Math.sin(a)*.8,k+11,0x4c3826,0x5c4630,.03),
      Math.cos(a)*.8,2.5,Math.sin(a)*.8,{ry:a,rx:Math.sin(a)*.5,rz:-Math.cos(a)*.5}]);}
  // 4 層交錯垂裙：主截頂錐（開底）+ 3 顆外傾衛星錐，色階下暗上亮
  const tiers=[
    {r:2.7,h:3.2,y:3.0,ry:0,   a:0x2e5230,b:0x46683a},
    {r:2.25,h:2.9,y:4.9,ry:.38, a:0x33582f,b:0x4e7440},
    {r:1.7,h:2.6,y:6.7, ry:.76, a:0x3a6334,b:0x5a8148},
    {r:1.15,h:2.3,y:8.3,ry:1.14,a:0x46683a,b:0x6b8f52},
  ];
  tiers.forEach((t,ti)=>{
    parts.push([pinePart(new T.CylinderGeometry(t.r*.28,t.r,t.h,11,2,true),0,t.y,0,ti+2,t.a,t.b,t.r*.18),
      0,t.y,0,{ry:t.ry}]);
    // 垂裙下緣：扁錐環製造層次陰影線
    parts.push([pinePart(new T.CylinderGeometry(t.r*.86,t.r*1.04,.55,11,1,true),0,t.y-t.h*.42,0,ti+21,t.a,t.a,t.r*.14),
      0,t.y-t.h*.42,0,{ry:t.ry+.2}]);
    for(let k=0;k<3;k++){
      const a=t.ry+k*(kernel.TAU/3)+.5,sx=Math.cos(a)*t.r*.6,sz=Math.sin(a)*t.r*.6;
      parts.push([pinePart(new T.CylinderGeometry(t.r*.15,t.r*.48,t.h*.6,8,1,true),sx,t.y-t.h*.18,sz,ti*3+k+5,t.a,t.b,t.r*.13),
        sx,t.y-t.h*.18,sz,{ry:a,rx:Math.sin(a)*.38,rz:-Math.cos(a)*.38}]);
    }
  });
  // 樹梢尖錐 + 頂芽
  parts.push([pinePart(new T.ConeGeometry(.5,1.9,9,2),0,9.9,0,9,0x5a8148,0x46683a,.09),0,9.9,0,{ry:.4}]);
  return kernel.mergeList(parts);
}

/* 分區 InstancedMesh：依象限拆 4 組，frustum culling 可剔除畫面外半數，
   draw call +3 但 triangles 大幅下降（效能最佳化，2026-12-27） */
function chunkedInstanced(geo,mat,items,shadow,quads){
  const groups=quads?[[],[],[],[]]:[[],[]];
  items.forEach(it=>groups[quads?(it.x>=0?1:0)+(it.z>=0?2:0):(it.x>=0?1:0)].push(it));
  const meshes=[];
  groups.forEach(g=>{
    if(!g.length)return;
    const im=new kernel.THREE.InstancedMesh(geo,mat,g.length);
    g.forEach((it,i)=>{im.setMatrixAt(i,it.m);if(it.c)im.setColorAt(i,it.c);});
    im.castShadow=!!shadow;im.receiveShadow=true;
    im.onBeforeRender=()=>{if(kernel.windTime)kernel.windTime.value=performance.now()/1000};
    im.instanceMatrix.needsUpdate=true;
    kernel.scene.add(im);meshes.push(im);
  });
  return meshes;
}

/* 草叢/花叢/松樹/散石排除建築 footprint＋階梯外擴 1.0m。
   2026-12-29b 室內再擴大：岩屋深 14.2、內寬 w+1.05；驛站 16.4x14.6。
   散石 r>=38、松樹 r>=42 會落進擴大後後段（實測驛站門口/露露家睡位
   有 boulder 碰撞），一併用同一排除函數擋下。 */
function grassExcluded(x,z,extra){
  const m=1.0+(extra||0);
  const test=(bx,bz,ry,hw,front,back)=>{
    const c=Math.cos(ry),s=Math.sin(ry),dx=x-bx,dz=z-bz;
    const lx=dx*c-dz*s, lz=dx*s+dz*c;
    return Math.abs(lx)<hw+m && lz<front+m*.5 && lz>-back-m;
  };
  for(const hs of kernel.HOUSES||[])
    if(test(hs[0],hs[1],hs[2],(hs[3]+1.05)/2,2.3,14.2))return true;
  const sh=kernel.EXP56&&kernel.EXP56.stationHall;
  if(sh&&test(sh.x,sh.z,sh.ry,sh.w/2,3.9,sh.d))return true;
  return false;
}
function scatterNature(){
  // pines on the slopes (3-tier beveled cone clusters, instanced)
  const pineGeo=pineGeometry();
  const mats=[],C=new kernel.THREE.Color();let guard=0;
  while(mats.length<380&&guard++<6000){
    const a=kernel.rr(0,kernel.TAU),r=42+Math.pow(kernel.rng(),.72)*150,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const zc=4+7*Math.sin((x+40)*.018);
    if(x<-36&&Math.abs(z-zc)<15)continue;
    if(Math.hypot(x-kernel.TREE.x,z-kernel.TREE.z)<17||Math.hypot(x-kernel.FORT.x,z-kernel.FORT.z)<26)continue;
    if(roadDist(x,z)<5.2||Math.hypot(x-47,z-10)<13||Math.hypot(x+30,z+132)<23)continue;
    if(x>-58&&x<-28&&Math.abs(z)<8.5)continue; // 村口通道淨空（修復第 4 項）
    if(z>30&&Math.abs(x-(30+6*Math.sin(z*.03)))<20)continue; // 2026-12-30 南溪谷溪流/梯田淨空
    if(Math.hypot(x-96,z+84)<23||Math.hypot(x-104,z-86)<23||Math.hypot(x+96,z-84)<23)continue; // 對角區平台淨空
    if(grassExcluded(x,z,4.5))continue; // 擴大後建築 footprint 不長樹（樹冠半徑大，邊距加大）
    if(kernel.fbm(x*.02+30,z*.02)<.42)continue;
    const s=kernel.rr(.75,1.7);
    const v=.82+kernel.rng()*.3,warm=kernel.rng()*.06;
    mats.push({x:x,z:z,m:kernel.composeM(x,kernel.groundH(x,z)-.3,z,
      {ry:kernel.rr(0,kernel.TAU),s:s,sy:s*kernel.rr(.9,1.25)}),
      c:new kernel.THREE.Color(v+warm,v,v-warm*.6)}); // 明度+暖色微差
    kernel.collide(x,z,.34*s,{y1:kernel.groundH(x,z)+9*s,kind:"pine"});}
  chunkedInstanced(pineGeo,kernel.MAT.pine,mats,true,true); // 松樹面數最高，4 象限
  // boulders
  const boulderGeo=kernel.rockGeo(3.3,12,.46,.3);
  const bm=[];guard=0;
  while(bm.length<260&&guard++<3000){const a=kernel.rr(0,kernel.TAU),r=38+Math.pow(kernel.rng(),.8)*140;
    const x=Math.cos(a)*r,z=Math.sin(a)*r,zc=4+7*Math.sin((x+40)*.018);
    if(x<-36&&Math.abs(z-zc)<6)continue;
    if(x>-58&&x<-28&&Math.abs(z)<8.5)continue; // 村口通道淨空
    if(grassExcluded(x,z,1.6))continue; // 擴大後建築 footprint 不落石
    if(roadDist(x,z)<3.4||Math.hypot(x-47,z-10)<11||Math.hypot(x+30,z+132)<19||
       Math.hypot(x-kernel.TREE.x,z-kernel.TREE.z)<15||Math.hypot(x-kernel.FORT.x,z-kernel.FORT.z)<24)continue;
    const s=kernel.rr(.35,1.9),gy=kernel.groundH(x,z);
    const o={ry:kernel.rr(0,kernel.TAU),rx:(kernel.rng()-.5)*.5,sx:s,sy:s*kernel.rr(.55,.9),sz:s*kernel.rr(.7,1.1)};
    bm.push({x:x,z:z,m:kernel.composeM(x,gy+s*.22,z,o)});
    kernel.collideRock(boulderGeo,x,gy+s*.22,z,o,{y0:gy-1,y1:gy+s*1.08,kind:"boulder"});
    if(s>.95)kernel.supportCircle(x,z,.58*s,gy+s*1.08,{kind:"boulder"})}
  chunkedInstanced(boulderGeo,kernel.MAT.rock,bm,true);
  // grass tufts
  /* 草叢：3 面 60° 交叉（取代十字）+ 高度錯落，貼圖升級見 textures.js */
  const grassGeo=kernel.mergeList([
    [kernel.PLANE(1.05,.72),0,.33,0,{}],
    [kernel.PLANE(1.05,.72),0,.33,0,{ry:Math.PI/3}],
    [kernel.PLANE(.9,.6),0,.28,0,{ry:2*Math.PI/3}]]);
  const gm=[];guard=0;
  while(gm.length<1750&&guard++<14000){const a=kernel.rr(0,kernel.TAU),r=Math.pow(kernel.rng(),.62)*125;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.hypot(x+11,z-1)<14)continue;                                  // not on the cobbles
    if(Math.abs(z)<3.4&&x>-40&&x<70)continue;
    const zc=4+7*Math.sin((x+40)*.018);if(x<-36&&Math.abs(z-zc)<4.4)continue;
    if(kernel.groundH(x,z)>15)continue;
    if(grassExcluded(x,z))continue;
    const gv=.78+kernel.rng()*.45; // 顏色層次：深淺+微黃綠差
    gm.push({x:x,z:z,m:kernel.composeM(x,kernel.groundH(x,z)-.03,z,
      {ry:kernel.rr(0,kernel.TAU),s:kernel.rr(.55,1.25),sy:kernel.rr(.7,1.3)}),
      c:new kernel.THREE.Color(gv*(0.92+kernel.rng()*.14),gv,gv*.82)});}
  chunkedInstanced(grassGeo,kernel.MAT.grass,gm,false);
  // Gemini：花叢縮小 0.7x（原 scale .65–1.25 → .45–.88），3–5 株群聚靠牆角/井邊，
  // 空出中央步道（roadDist 淨空 2.1→2.6m，廣場中心半徑 7m 不種）
  const fm=[];guard=0;
  const flowerAnchors=[ // 井邊、屋牆角、柵欄邊（村內）+ 古道/驛站坡地
    [-13.4,11.2],[-6.8,11.4],[-13.8,5.0],[-16,19.5],[-3,22.5],[10,22.8],[15,18.5],
    [8,-22.5],[20,-20],[24,-5],[24,6],[-21,-14],[-20,-68],[-13,-46],[43,14],[58,-8],[-31,20],[24,20]];
  while(fm.length<430&&guard++<11000){
    const c=kernel.pick(flowerAnchors);
    const cx=c[0]+kernel.rr(-2.2,2.2),cz=c[1]+kernel.rr(-1.6,1.6);
    const cluster=3+Math.floor(kernel.rng()*3); // 每叢 3–5 株
    for(let k=0;k<cluster&&fm.length<430;k++){
      const x=cx+kernel.rr(-.55,.55),z=cz+kernel.rr(-.55,.55);
      if(roadDist(x,z)<2.6||kernel.groundH(x,z)>13||grassExcluded(x,z))continue;
      if(Math.hypot(x+11,z-1)<7)continue; // 廣場中央步道淨空
      fm.push(kernel.composeM(x,kernel.groundH(x,z),z,{ry:kernel.rr(0,kernel.TAU),s:kernel.rr(.45,.88)}));
    }
  }
  const flowers=new kernel.THREE.InstancedMesh(grassGeo,kernel.MAT.flower,fm.length);
  const _fp=[0xffffff,0xffd9e8,0xfff2c4,0xd9e4ff,0xffc9b8];
  fm.forEach((m,i)=>{flowers.setMatrixAt(i,m);
    flowers.setColorAt(i,C.setHex(_fp[(kernel.rng()*_fp.length)|0]))});
  flowers.receiveShadow=true;kernel.scene.add(flowers);
  // leaf cards for the giant tree + village trees
  const leaves=new kernel.THREE.InstancedMesh(kernel.PLANE(1,1),kernel.MAT.leaf,kernel.leafCards.length);
  kernel.leafCards.forEach((c,i)=>{leaves.setMatrixAt(i,kernel.composeM(c.x,c.y,c.z,{ry:c.ry,rx:c.rx,s:c.s}));
    C.setHSL(.29+c.t*.06,.38,Math.min(.72,.34+c.t*.38));leaves.setColorAt(i,C)});
  leaves.castShadow=true;leaves.receiveShadow=true;
  leaves.onBeforeRender=()=>{if(kernel.windTime)kernel.windTime.value=performance.now()/1000};
  kernel.scene.add(leaves);
  // animated guild flags
  kernel.flags.forEach(f=>{
    const g=new kernel.THREE.PlaneGeometry(3.0*f.s,1.65*f.s,16,8);
    g.translate(1.5*f.s,0,0);
    const m=new kernel.THREE.Mesh(g,kernel.MAT.banner);
    m.position.set(f.x,f.y,f.z);m.rotation.y=f.ry;m.castShadow=false;
    m.userData.base=g.attributes.position.array.slice();
    m.userData.s=f.s;kernel.scene.add(m);f.mesh=m});
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.scatterNature = scatterNature;
  kernel.grassExcluded = grassExcluded;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

ROAD_LINES = [
  [[40,2],[14,1],[-10,0],[-36,0],[-52,1],[-68,4],[-86,7],[-112,12],[-150,16]],
  [[-8,-3],[-10,-18],[-11,-35],[-15,-52],[-20,-66],[-24,-72],[-35,-78],[-37,-90],[-34,-106],[-31,-118],[-30,-125]],
  [[36,2],[52,1],[68,-3],[84,-9],[96,-13]]];
}
