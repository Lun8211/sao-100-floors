/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 建築零件庫
 * 職責：尖頂、燈籠籠、岩石碰撞等共用零件
 * 來源：原單檔 index.html 第 737–825 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：V3, box, cone, cyl, deck, lathe, prismGeo, put, rbox, rnd, rr, scene, solid, sph, std, torus
 * 匯出（kernel 共享）：bannerPole, barrel, crate, crystalCluster, flag, flagMeshes, lampPost, lampPts, pine, rock, windowUnit
 */

let kernel;


function flag(x,y,z,ry,tex,w,h,phase){
  var geo=new kernel.THREE.PlaneGeometry(w||1.7,h||2.6,10,12);
  geo.translate(0,-(h||2.6)/2,0);
  var m=new kernel.THREE.Mesh(geo,kernel.std({map:tex,roughness:.9,side:kernel.THREE.DoubleSide}));
  m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=true;
  m.userData={base:geo.attributes.position.array.slice(),phase:phase||kernel.rnd()*6.28,h:h||2.6,amp:1};
  kernel.scene.add(m);kernel.flagMeshes.push(m);return m;
}

function bannerPole(x,y,z,ry,tex,scale){
  scale=scale||1;
  var dx=Math.cos(ry),dz=-Math.sin(ry);
  kernel.cyl("darkSteel",x,y,z,0.05,0.05,2.2*scale,8,{rz:Math.PI/2,ry:ry});
  kernel.sph("brass",x+dx*1.12*scale,y,z+dz*1.12*scale,0.11*scale);
  kernel.sph("brass",x-dx*1.12*scale,y,z-dz*1.12*scale,0.11*scale);
  kernel.flag(x,y-0.06,z,ry,tex,1.9*scale,2.9*scale);
}

function windowUnit(x,y,z,ry,w,h,lit){
  w=w||0.95;h=h||1.5;
  var nx=Math.sin(ry),nz=Math.cos(ry),rx=Math.cos(ry),rz=-Math.sin(ry);
  /* 確定性種子（位置 hash）：約 60% 窗夜間亮燈 #FFBA66（winLit），與呼叫端 lit 參數脫鉤、重載不變 */
  var seed=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;
  var isLit=(seed-Math.floor(seed))<0.6;
  kernel.box("darkSteel",x,y,z,w+0.22,h+0.22,0.14,{ry:ry,nouv:1});
  kernel.box(isLit?"winLit":"glass",x+nx*0.06,y,z+nz*0.06,w,h,0.1,{ry:ry,nouv:1,uv:[1,1]});
  /* 外凸十字窗框＋外框（darkWood 鐵木框）：全部進 merged bucket，不增加 draw call */
  var fx=x+nx*0.15,fz=z+nz*0.15,bt=Math.min(0.11,w*0.13);
  kernel.box("darkWood",fx,y,fz,bt,h,0.08,{ry:ry,nouv:1});                 /* cross vertical */
  kernel.box("darkWood",fx,y,fz,w,bt,0.08,{ry:ry,nouv:1});                 /* cross horizontal */
  kernel.box("darkWood",fx,y+h/2,fz,w+bt,bt,0.09,{ry:ry,nouv:1});
  kernel.box("darkWood",fx,y-h/2,fz,w+bt,bt,0.09,{ry:ry,nouv:1});
  [-1,1].forEach(function(sd){
    kernel.box("darkWood",fx+rx*sd*w/2,y,fz+rz*sd*w/2,bt,h+bt,0.09,{ry:ry,nouv:1});});
  kernel.box("stone",x+nx*0.1,y-h/2-0.14,z+nz*0.1,w+0.4,0.14,0.3,{ry:ry});
  kernel.box("stone",x+nx*0.06,y+h/2+0.18,z+nz*0.06,w+0.36,0.18,0.24,{ry:ry});
  /* pointed steel hood */
  kernel.put("darkSteel",kernel.prismGeo(w+0.44,0.42,0.34),x+nx*0.08,y+h/2+0.26,z+nz*0.08,{ry:ry});
}

function lampPost(x,z,h){
  /* fix29 統一路燈：全層同一設計/高度 4.6m（原 4.4/4.8/廣場球燈/花環柱不一致）。
     h 參數保留相容舊呼叫但不再改變造型；燈罩改球形（原透明方塊）。 */
  h=4.6;
  kernel.lathe("darkSteel",x,0,z,[[0.34,0],[0.3,0.14],[0.13,0.3],[0.1,0.7],[0.16,0.85],[0.09,1.0]],12);
  kernel.cyl("darkSteel",x,h/2+0.4,z,0.055,0.085,h-0.6,10);
  kernel.torus("brass",x,h-0.55,z,0.16,0.035,{rx:Math.PI/2});
  /* lantern cage */
  kernel.box("darkSteel",x,h+0.32,z,0.52,0.08,0.52);
  kernel.cone("darkSteel",x,h+0.62,z,0.46,0.5,4,{ry:Math.PI/4});
  kernel.sph("brass",x,h+0.95,z,0.08);
  kernel.sph("lampGlow",x,h,z,0.21,{sy:1.35,seg:12});
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(s){
    kernel.box("darkSteel",x+s[0]*0.21,h,z+s[1]*0.21,0.05,0.66,0.05);});
  kernel.box("darkSteel",x,h-0.34,z,0.48,0.07,0.48);
  kernel.solid(x,z,0.55,0.55,0,4);
  return new kernel.V3(x,h,z);
}

function crate(x,z,s,ry,y){
  s=s||1.05;y=y||0;
  kernel.rbox("wood",x,y+s/2,z,s,s,s,{ry:ry||0,uv:[s/1.4,s/1.4]});
  var c=Math.cos(ry||0),sn=Math.sin(ry||0);
  [-0.42,0.42].forEach(function(t){
    kernel.box("darkWood",x+sn*s*0.51,y+s/2+t*s,z+c*s*0.51,s*1.02,0.13,0.05,{ry:ry||0});
    kernel.box("darkWood",x-sn*s*0.51,y+s/2+t*s,z-c*s*0.51,s*1.02,0.13,0.05,{ry:ry||0});});
  kernel.box("darkWood",x+sn*s*0.52,y+s/2,z+c*s*0.52,0.14,s*1.28,0.05,{ry:ry||0,rz:0.72});
  if(y===0)kernel.solid(x,z,s*1.05,s*1.05,0,s+0.4);
}

function barrel(x,z){
  kernel.lathe("wood",x,0,z,[[0.001,0],[0.3,0],[0.38,0.18],[0.42,0.5],[0.38,0.82],[0.3,1.0],[0.001,1.0]],14,{uv:[2.4,0.8]});
  [0.16,0.5,0.86].forEach(function(y,i){kernel.torus("darkSteel",x,y,z,i===1?0.425:0.375,0.028,{rx:Math.PI/2})});
  kernel.solid(x,z,0.8,0.8,0,1.2);
}

function pine(x,z,s,snowy){
  s=s||1;
  kernel.cyl("trunk",x,1.1*s,z,0.13*s,0.22*s,2.2*s,8);
  var mat=snowy?"pineSnow":"pine";
  for(var i=0;i<5;i++){var t=i/4,r=(2.0-t*1.35)*s,y=(1.7+i*1.05)*s;
    kernel.cone(mat,x+kernel.rr(-.08,.08),y+0.85*s,z+kernel.rr(-.08,.08),r,1.9*s,11,{ry:kernel.rnd()*3});
    if(snowy)kernel.cone("cream",x,y+1.28*s,z,r*0.72,0.9*s,11,{ry:kernel.rnd()*3});}
  kernel.solid(x,z,0.7*s,0.7*s,0,6*s);
}

function rock(x,z,s,mat,y){
  var g=new kernel.THREE.IcosahedronGeometry(s,1);
  var p=g.attributes.position,seen={};
  for(var i=0;i<p.count;i++){
    var k=[p.getX(i).toFixed(2),p.getY(i).toFixed(2),p.getZ(i).toFixed(2)].join(",");
    if(!(k in seen))seen[k]=kernel.rr(0.72,1.18);
    var f=seen[k];p.setXYZ(i,p.getX(i)*f,p.getY(i)*f*0.78,p.getZ(i)*f);}
  g.computeVertexNormals();
  kernel.put(mat||"rock",g,x,(y||0)+s*0.42,z,{ry:kernel.rnd()*6.28,uv:[s/2,s/2]});
  if(!y){
    /* collider from the deformed vertices themselves, so edges never clip */
    var mx=0,mz=0;
    for(var i2=0;i2<p.count;i2++){
      if(p.getY(i2)<0.08)continue;
      mx=Math.max(mx,Math.abs(p.getX(i2)-x));mz=Math.max(mz,Math.abs(p.getZ(i2)-z));}
    var rr2=Math.max(mx,mz)*0.92;
    if(s>0.42)kernel.solid(x,z,rr2*2,rr2*2,0,s*1.05);
    else kernel.deck(x,z,rr2*1.7,rr2*1.7,s*0.72);   /* small rocks are steppable */
  }
}

function crystalCluster(x,z,s,n){
  n=n||6;
  for(var i=0;i<n;i++){
    var a=kernel.rnd()*6.28,d=i?kernel.rr(0.4,1.3)*s:0,h=(i?kernel.rr(1.2,2.6):kernel.rr(3.2,4.6))*s,r=kernel.rr(0.16,0.3)*s*(i?1:1.5);
    var g=new kernel.THREE.CylinderGeometry(0.01,r,h,6);
    kernel.put("crystal",g,x+Math.cos(a)*d,h/2-0.15,z+Math.sin(a)*d,
      {rx:Math.sin(a)*kernel.rr(0,0.34),rz:-Math.cos(a)*kernel.rr(0,0.34),ry:kernel.rnd()*3});
  }
  kernel.rock(x,z,0.7*s,"snowRock");
  kernel.solid(x,z,2.9*s,2.9*s,0,4.5*s);   /* covers the leaning outer shards */
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.flag = flag;
  kernel.bannerPole = bannerPole;
  kernel.windowUnit = windowUnit;
  kernel.lampPost = lampPost;
  kernel.crate = crate;
  kernel.barrel = barrel;
  kernel.pine = pine;
  kernel.rock = rock;
  kernel.crystalCluster = crystalCluster;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ shared building grammar ============ */
kernel.flagMeshes = [];

kernel.lampPts = [];
}
