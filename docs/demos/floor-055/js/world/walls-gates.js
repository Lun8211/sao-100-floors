/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 城牆與城門
 * 職責：環城牆、東西門、塔樓、牆上走道
 * 來源：原單檔 index.html 第 838–977 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：MAT, V3, bannerPole, box, cone, cyl, deck, flag, lampPts, lathe, lerp, makeTex, mergeStatic, prismGeo, put, scene, solid, sph, std, surfaces, texBannerKoB, texDoor
 * 匯出（kernel 共享）：gates
 */

let kernel;
let WALL_H, GATE_Z, GATE_W;


function wallRun(x1,z1,x2,z2,gaps){ /* gaps: 女牆開口座標（外側巡邏橋接口，2026-12-27） */
  gaps=gaps||[];
  var inGap=function(v){return gaps.some(function(g){return Math.abs(v-g)<1.35;});};
  var len=Math.hypot(x2-x1,z2-z1),cx=(x1+x2)/2,cz=(z1+z2)/2;
  var ry=Math.atan2(x2-x1,z2-z1)+Math.PI/2;
  var horiz=Math.abs(x2-x1)>Math.abs(z2-z1);
  kernel.box("stone",cx,WALL_H/2-0.3,cz,len,WALL_H-0.6,3.2,{ry:ry});
  kernel.box("steel",cx,WALL_H-1.5,cz,len,1.5,3.42,{ry:ry});            /* steel band: 50% steel */
  kernel.box("stone",cx,WALL_H-0.18,cz,len,0.36,3.6,{ry:ry});           /* walkway slab */
  kernel.box("darkSteel",cx,0.55,cz,len,1.1,3.5,{ry:ry});               /* steel skirt */
  var n=Math.floor(len/2.2);
  for(var i=0;i<=n;i++){var t=n?i/n:0.5,x=kernel.lerp(x1,x2,t),z=kernel.lerp(z1,z2,t);
    var ox=horiz?0:(cx<0?-1.62:1.62),oz=horiz?(cz<0?-1.62:1.62):0;
    if(!inGap(horiz?x:z))
      kernel.box("stone",x+ox,WALL_H+0.55,z+oz,horiz?1.25:0.42,1.1,horiz?0.42:1.25);   /* merlons（接口處留缺口） */
    if(i%3===0){ /* buttress ribs */
      var bx=horiz?x:cx+(cx<0?-1.95:1.95),bz=horiz?cz+(cz<0?-1.95:1.95):z;
      kernel.box("stone",bx,2.4,bz,horiz?0.9:0.8,4.8,horiz?0.8:0.9);
      kernel.put("steel",kernel.prismGeo(horiz?1.0:0.9,0.8,horiz?0.9:1.0),bx,4.8,bz,{});
    }
    if(i%4===2){var lx=horiz?x:cx+(cx<0?1.78:-1.78),lz=horiz?cz+(cz<0?1.78:-1.78):z;
      kernel.sph("lampGlow",lx,4.5,lz,0.2,{sy:1.3}); /* fix29 統一球形燈罩 */
      kernel.cone("darkSteel",lx,4.9,lz,0.34,0.34,4,{ry:Math.PI/4});}
  }
  /* 女牆碰撞分段，接口缺口不擋（巡邏橋由此接出） */
  var parapetSegs=function(a0,a1){
    var cuts=[a0];gaps.slice().sort(function(p,q){return p-q;}).forEach(function(g){
      cuts.push(g-1.35,g+1.35);});cuts.push(a1);var out=[];
    for(var ci=0;ci<cuts.length;ci+=2){
      var s0=Math.max(a0,cuts[ci]),s1=Math.min(a1,cuts[ci+1]);
      if(s1-s0>0.2)out.push([(s0+s1)/2,s1-s0]);}return out;};
  if(horiz){kernel.solid(cx,cz,len,3.4,0,WALL_H);kernel.deck(cx,cz,len,3.5,WALL_H);
    parapetSegs(Math.min(x1,x2),Math.max(x1,x2)).forEach(function(sg){
      kernel.solid(sg[0],cz+(cz<0?-1.62:1.62),sg[1],0.5,WALL_H,WALL_H+1.15);});}
  else{kernel.solid(cx,cz,3.4,len,0,WALL_H);kernel.deck(cx,cz,3.5,len,WALL_H);
    parapetSegs(Math.min(z1,z2),Math.max(z1,z2)).forEach(function(sg){
      kernel.solid(cx+(cx<0?-1.62:1.62),sg[0],0.5,sg[1],WALL_H,WALL_H+1.15);});}
}

/* 城牆塔樓：空心可進入（Jimmy 2026-12-15 逐棟可探索）
   門朝城內、螺旋實體樓梯上巡邏廊（箭窗高度）、欄杆防跌落。
   外殼下段留門洞（theta gap）、內殼 BackSide 避免進塔看穿牆面。 */
function wallTower(x,z,r,h,spire,name,doorAng){
  kernel.xDoors=kernel.xDoors||[];kernel.xInteriors=kernel.xInteriors||[];
  var PY=h-3.1;                                   /* 巡邏廊地板高 */
  var dx=Math.cos(doorAng),dz=Math.sin(doorAng);  /* 門朝外方向 */
  var tx=-dz,tz=dx;                               /* 切線方向 */
  var thetaD=Math.atan2(dx,dz);                   /* CylinderGeometry theta 換算 */
  var gap=Math.asin(Math.min(0.92/r,0.9));
  /* 外殼：下段留門洞、上段整圈；內殼同形縮小 */
  kernel.put("stone",new kernel.THREE.CylinderGeometry(r*1.0,r*1.06,3.1,18,1,true,thetaD+gap,Math.PI*2-gap*2),
    x,1.55,z,{uv:[Math.PI*2*r/4.2,3.1/4.2]});
  kernel.put("stone",new kernel.THREE.CylinderGeometry(r*0.92,r*1.0,h-3.95,18,1,true),
    x,(3.1+h-0.85)/2,z,{uv:[Math.PI*2*r/4.2,(h-3.95)/4.2]});
  kernel.put("stoneInner",new kernel.THREE.CylinderGeometry(r*0.94,r*1.0,3.1,18,1,true,thetaD+gap,Math.PI*2-gap*2),
    x,1.55,z,{uv:[Math.PI*2*r/4.2,3.1/4.2]});
  kernel.put("stoneInner",new kernel.THREE.CylinderGeometry(r*0.87,r*0.94,h-3.95,18,1,true),
    x,(3.1+h-0.85)/2,z,{uv:[Math.PI*2*r/4.2,(h-3.95)/4.2]});
  kernel.cyl("steel",x,h-1.7,z,r*1.0,r*0.96,1.7,18);
  kernel.cyl("stone",x,h-0.2,z,r*1.18,r*1.02,0.5,18);
  for(var i=0;i<12;i++){var a=i/12*6.283;
    kernel.box("stone",x+Math.cos(a)*r*1.1,h+0.42,z+Math.sin(a)*r*1.1,0.72,0.95,0.36,{ry:-a+Math.PI/2});
    if(i%3===0)kernel.box("black",x+Math.cos(a)*r*0.99,h-1.7,z+Math.sin(a)*r*0.99,0.24,1.15,0.16,{ry:-a+Math.PI/2,nouv:1});
    if(i%2===0){var bx=x+Math.cos(a)*r*1.12,bz=z+Math.sin(a)*r*1.12;
      kernel.box("darkSteel",bx,h-0.85,bz,0.3,0.9,0.3,{ry:-a});}}
  if(spire){
    kernel.cone("roof",x,h+2.6,z,r*0.94,5.4,18);
    kernel.cyl("darkSteel",x,h+5.9,z,0.05,0.05,2.2,8);
    kernel.sph("brass",x,h+6.6,z,0.2);
    kernel.flag(x,h+6.9,z,0.5,kernel.texBannerKoB,1.15,1.7);
  }
  /* 牆體碰撞環（門洞段只留楣上） */
  var segs=24;
  for(var si=0;si<segs;si++){var sa=si/segs*Math.PI*2;
    var cx2=x+Math.cos(sa)*(r-0.18),cz2=z+Math.sin(sa)*(r-0.18);
    var segLen=Math.PI*2*r/segs+0.15;
    var da=Math.atan2(Math.sin(sa-doorAng),Math.cos(sa-doorAng));
    if(Math.abs(da)<gap+0.12)kernel.solid(cx2,cz2,segLen,0.36,3.1,h,-sa-Math.PI/2);
    else kernel.solid(cx2,cz2,segLen,0.36,0,h,-sa-Math.PI/2);}
  /* 地面、中央柱、桌與吊燈 */
  kernel.cyl("wood",x,0.07,z,r*0.95,r*0.95,0.14,18);
  kernel.deck(x,z,r*1.7,r*1.7,0.14);
  kernel.cyl("darkWood",x,PY/2,z,0.16,0.2,PY,10);
  kernel.solid(x,z,0.45,0.45,0,PY);
  kernel.box("wood",x-dx*0.75,0.78,z-dz*0.75,1.3,0.12,0.9,{ry:-doorAng});   /* 桌在塔後，不擋門→樓梯動線 */
  kernel.solid(x-dx*0.75,z-dz*0.75,0.8,0.8,0,0.95);
  /* 塔內行軍床＋家具互動（桌/床） */
  kernel.box("darkWood",x+tx*(r-1.15),0.32,z+tz*(r-1.15),0.95,0.5,2.1,{ry:-doorAng});
  kernel.box("canvas",x+tx*(r-1.15),0.62,z+tz*(r-1.15),0.85,0.16,1.95,{ry:-doorAng});
  kernel.solid(x+tx*(r-1.15),z+tz*(r-1.15),1.0,2.1,0,0.8,-doorAng);
  if(kernel.addFurniture){
    kernel.addFurniture("item",x-dx*0.75,0,z-dz*0.75,doorAng,name+"桌上物品",
      {desc:"桌上是巡邏日誌與一盞油燈，字跡工整。"});
    kernel.addFurniture("bed",x+tx*(r-1.15),0,z+tz*(r-1.15),doorAng,name+"行軍床",{topY:0.72});}
  kernel.sph("lampGlow",x,2.75,z,0.2,{sy:1.25});
  /* 螺旋樓梯（實體踏階 + 每階 deck + 內側欄杆柱） */
  var steps=Math.ceil((PY-0.14)/0.34),startAng=doorAng+1.6,   /* 梯底避開門扇內開掃掠範圍 */arrAng=startAng+(steps-1)*0.30;
  for(var i2=0;i2<steps;i2++){
    var ang=startAng+i2*0.30,yy=0.14+(PY-0.14)*(i2+1)/steps;
    var px=x+Math.cos(ang)*(r-0.88),pz=z+Math.sin(ang)*(r-0.88);
    kernel.box(i2%2?"darkWood":"wood",px,yy-0.08,pz,0.98,0.16,1.05,{ry:-ang-Math.PI/2});
    kernel.deck(px,pz,0.98,0.98,yy);
    if(i2>=2){var rx2=x+Math.cos(ang)*(r-1.52),rz2=z+Math.sin(ang)*(r-1.52);
      kernel.cyl("darkSteel",rx2,yy+0.47,rz2,0.04,0.04,0.95,6);
      kernel.solid(rx2,rz2,0.3,0.3,yy,yy+0.98);}}
  /* 巡邏廊：環形地板（梯口留缺口）+ 分段 deck + 內緣欄杆 */
  /* 梯井缺口不對稱：向下降方向延伸，否則下樓會被廊地板面吸回上層 */
  kernel.put("wood",new kernel.THREE.RingGeometry(r-1.3,r-0.1,26,1,-(arrAng-1.15),Math.PI*2-1.7),
    x,PY-0.05,z,{rx:-Math.PI/2});
  for(var gi=0;gi<24;gi++){var ga=gi/24*Math.PI*2;
    var gda=Math.atan2(Math.sin(ga-arrAng),Math.cos(ga-arrAng));
    var gx=x+Math.cos(ga)*(r-0.72),gz=z+Math.sin(ga)*(r-0.72);
    if(gda>0.2||gda<-1.1)kernel.deck(gx,gz,1.35,1.35,PY);   /* 24 段重疊，環廊地板無缺口 */
    if(gi%2===0&&(gda>0.62||gda<-1.1)){
      var grx=x+Math.cos(ga)*(r-1.38),grz=z+Math.sin(ga)*(r-1.38);
      kernel.cyl("darkSteel",grx,PY+0.47,grz,0.04,0.04,0.95,6);
      kernel.box("darkWood",grx,PY+0.95,grz,Math.PI*2*(r-1.34)/12+0.1,0.08,0.08,{ry:-ga-Math.PI/2});
      kernel.solid(grx,grz,0.3,0.3,PY,PY+0.98);}}
  kernel.deck(x+Math.cos(arrAng)*(r-0.72),z+Math.sin(arrAng)*(r-0.72),1.7,1.7,PY); /* 梯頂平台 */
  /* 門框 + 門扇（靠近自動開，動畫+碰撞） */
  [-0.98,0.98].forEach(function(o){
    kernel.box("stone",x+dx*(r-0.02)+tx*o,1.6,z+dz*(r-0.02)+tz*o,0.34,3.2,0.55,{ry:-doorAng-Math.PI/2});});
  kernel.box("stone",x+dx*(r-0.02),3.32,z+dz*(r-0.02),2.3,0.45,0.55,{ry:-doorAng-Math.PI/2});
  var pivot=new kernel.THREE.Group();
  pivot.position.set(x+dx*(r-0.05)+tx*0.88,0,z+dz*(r-0.05)+tz*0.88);
  pivot.rotation.y=Math.PI/2-doorAng;kernel.scene.add(pivot);
  var leaf=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.76,2.95,0.14),
    kernel.std({map:kernel.texDoor,roughness:.62,metalness:.3}));
  leaf.position.set(0.88,1.55,0);leaf.castShadow=true;pivot.add(leaf);
  var knob=new kernel.THREE.Mesh(new kernel.THREE.SphereGeometry(0.075,10,8),kernel.MAT.brass);
  knob.position.set(1.55,1.5,0.13);pivot.add(knob);
  var doorCx=x+dx*(r-0.05),doorCz=z+dz*(r-0.05);
  var dcol=kernel.solid(doorCx,doorCz,1.85,0.5,0,3.05,-doorAng-Math.PI/2);
  kernel.xDoors.push({kind:"swing",pivot:pivot,baseRy:Math.PI/2-doorAng,x:doorCx,z:doorCz,y:0,
    open:0,target:0,col:dcol,name:name+"門",swing:2.75});
  kernel.xInteriors.push({name:name,x:x,z:z,w:r*1.8,d:r*1.8,h:h,
    doorX:doorCx,doorZ:doorCz,floors:2,loftY:PY,r:r,doorAng:doorAng});
}

function buildGate(side){ /* side -1 west, +1 east */
  var x=side*48;
  [GATE_Z-GATE_W/2-3.3,GATE_Z+GATE_W/2+3.3].forEach(function(z){
    wallTower(x,z,2.5,11.5,true,(side<0?"西門":"東門")+(z<GATE_Z?"北塔":"南塔"),side<0?0:Math.PI);
  });
  /* gate jambs: stone cheeks the doors close against, clear of the towers */
  [-1,1].forEach(function(s){
    kernel.box("stone",x,3.6,GATE_Z+s*(GATE_W/2+0.55),3.6,7.2,1.1);
    kernel.box("steel",x,6.4,GATE_Z+s*(GATE_W/2+0.55),3.8,0.9,1.25);
    kernel.box("darkSteel",x,0.6,GATE_Z+s*(GATE_W/2+0.55),3.9,1.2,1.3);
    kernel.solid(x,GATE_Z+s*(GATE_W/2+0.55),3.8,1.3,0,7.2);
  });
  /* arch bridge over the passage */
  kernel.box("stone",x,8.6,GATE_Z,4.0,3.4,GATE_W+5.4);
  kernel.box("steel",x,10.7,GATE_Z,4.3,1.0,GATE_W+5.8);
  kernel.box("stone",x,11.4,GATE_Z,4.5,0.45,GATE_W+6.0);
  for(var i=0;i<7;i++){var z=GATE_Z-GATE_W/2-2.2+i*(GATE_W+4.4)/6;
    kernel.box("stone",x+side*2.0,12.15,z,0.42,1.05,1.2);}
  /* arch voussoirs both faces */
  [-1,1].forEach(function(f){
    for(var i=0;i<=12;i++){var a=Math.PI*(i/12);
      var z=GATE_Z+Math.cos(a)*(GATE_W/2+0.35),y=4.6+Math.sin(a)*2.9;
      kernel.box(i%2?"steel":"stone",x+f*2.02,y,z,0.4,1.05,0.92,{rx:a-Math.PI/2});}
    kernel.box("darkSteel",x+f*2.05,7.9,GATE_Z,0.34,0.7,GATE_W+1.6);
  });
  /* portcullis teeth, raised */
  for(var k=0;k<11;k++){var zz=GATE_Z-GATE_W/2+0.4+k*(GATE_W-0.8)/10;
    kernel.cyl("darkSteel",x+side*1.5,7.6,zz,0.07,0.02,1.7,6);}
  /* crest shield + banners + braziers */
  var crest=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(1.25,28),
    kernel.std({map:kernel.makeTex(256,256,function(g){
      g.fillStyle="#f5efe6";g.beginPath();g.arc(128,128,126,0,7);g.fill();
      g.strokeStyle="#b08a3e";g.lineWidth=12;g.beginPath();g.arc(128,128,116,0,7);g.stroke();
      g.fillStyle="#b8252a";g.fillRect(108,34,40,188);g.fillRect(48,84,160,40);
      g.strokeStyle="#8f1d22";g.lineWidth=4;g.strokeRect(108,34,40,188);
    },false),roughness:.5,metalness:.3}));
  crest.position.set(x+side*2.24,9.2,GATE_Z);crest.rotation.y=side<0?-Math.PI/2:Math.PI/2;
  kernel.scene.add(crest);
  [GATE_Z-3.4,GATE_Z+3.4].forEach(function(z){
    kernel.bannerPole(x-side*2.35,10.4,z,Math.PI/2,kernel.texBannerKoB,1.05);});
  [GATE_Z-GATE_W/2-0.4,GATE_Z+GATE_W/2+0.4].forEach(function(z){
    kernel.lathe("darkSteel",x-side*3.4,0,z,[[0.4,0],[0.16,0.2],[0.12,1.0],[0.52,1.25],[0.58,1.45],[0.4,1.5]],12);
    kernel.sph("lampGlow",x-side*3.4,1.62,z,0.36,{sy:0.62});
    kernel.solid(x-side*3.4,z,0.9,0.9,0,1.8);
    kernel.lampPts.push(new kernel.V3(x-side*3.4,1.9,z));
  });
  /* double steel doors (animated) */
  var doors=[];
  [-1,1].forEach(function(s){
    var pivot=new kernel.THREE.Group();
    pivot.position.set(x,0,GATE_Z+s*GATE_W/2);
    var dg=new kernel.THREE.Group();
    var leaf=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.32,6.4,GATE_W/2),
      kernel.std({map:kernel.texDoor,roughness:.62,metalness:.35}));
    leaf.position.set(0,3.2,-s*GATE_W/4);leaf.castShadow=true;leaf.receiveShadow=true;
    dg.add(leaf);
    for(var i=0;i<4;i++){
      var band=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.44,0.3,GATE_W/2-0.2),kernel.MAT.darkSteel);
      band.position.set(0,0.7+i*1.75,-s*GATE_W/4);band.castShadow=true;dg.add(band);}
    for(var k=0;k<7;k++){
      var spike=new kernel.THREE.Mesh(new kernel.THREE.ConeGeometry(0.13,0.8,8),kernel.MAT.silver);
      spike.position.set(0,6.75,-s*(0.4+k*(GATE_W/2-0.8)/6));dg.add(spike);}
    var ring=new kernel.THREE.Mesh(new kernel.THREE.TorusGeometry(0.42,0.06,8,22),kernel.MAT.brass);
    ring.position.set(-side*0.32,3.0,-s*(GATE_W/2-0.7));ring.rotation.y=Math.PI/2;dg.add(ring);
    var cross1=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.1,2.6,0.5),kernel.MAT.red);
    cross1.position.set(-side*0.22,4.3,-s*GATE_W/4);dg.add(cross1);
    var cross2=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.1,0.5,1.8),kernel.MAT.red);
    cross2.position.set(-side*0.22,4.75,-s*GATE_W/4);dg.add(cross2);
    kernel.mergeStatic(dg);pivot.add(dg);kernel.scene.add(pivot);
    doors.push({pivot:pivot,s:s});
  });
  /* winch lever inside */
  var lx=x-side*4.6,lz=GATE_Z+GATE_W/2+1.6;
  kernel.box("stone",lx,0.5,lz,1.3,1.0,1.0);
  kernel.cyl("darkSteel",lx,1.25,lz,0.42,0.42,0.8,14,{rx:Math.PI/2});
  for(var i=0;i<8;i++){var a=i/8*6.283;
    kernel.cyl("darkWood",lx+Math.cos(a)*0.62,1.25+Math.sin(a)*0.62,lz,0.045,0.045,0.9,6,{rz:a+Math.PI/2});}
  kernel.solid(lx,lz,1.4,1.2,0,1.6);
  var col=kernel.solid(x,GATE_Z,1.2,GATE_W,0,7);col.off=true;
  kernel.gates[side<0?"west":"east"]={side:side,doors:doors,open:1,target:1,col:col,lever:new kernel.V3(lx,0,lz),
    name:side<0?"西門（雪原）":"東門（峽谷）"};
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ city walls, gates, towers ============ */
WALL_H = 6.6;
GATE_Z = 4;
GATE_W = 9;

/* perimeter with west + east gates（牆段在塔樓處斷開，塔身補滿外觀、
   碰撞不堵塔門與塔內） */
wallRun(-44.5,-36,-3.2,-36,[-43.9,-4.6]);
wallRun(3.2,-36,44.5,-36,[4.6,43.9]);
wallRun(-44.5,36,-27.2,36,[-43.9,-28.6]);
wallRun(-20.8,36,20.7,36,[-19.4,19.4]);
wallRun(27.3,36,44.5,36,[28.6,43.9]);
wallRun(-48,-32.5,-48,-6.6,[-30.6,-8.2]);
wallRun(-48,14.6,-48,32.5,[16.2,30.6]);
wallRun(48,-32.5,48,-6.6,[-30.6,-8.2]);
wallRun(48,14.6,48,32.5,[16.2,30.6]);

/* ===== 外側巡邏橋：繞塔樓/城門連通整圈城牆走道（2026-12-27）=====
   塔內環廊與牆道高度不一、內側繞行會撞總部/南街民房，故走外側：
   橋面與牆道同高 6.6，女牆接口留缺口（wallRun gaps），外緣女牆防跌，
   石柱落地支撐。幾何走 merged buckets，不增加 draw calls。 */
(function(){
  function bridge(cx,cz,w,d,parapet){ /* parapet: 'N'|'S'|'E'|'W'|null 外緣女牆側 */
    kernel.box("stone",cx,WALL_H-0.18,cz,w,0.36,d);
    kernel.box("steel",cx,WALL_H-0.62,cz,w===2.4?2.0:w,0.55,d===2.4?2.0:d);
    kernel.deck(cx,cz,w,d,WALL_H);
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(c){
      var px=cx+c[0]*(w/2-0.55),pz=cz+c[1]*(d/2-0.55);
      if(Math.abs(px)>50&&Math.abs(pz-4)<3)return; /* 城門外大道不落柱擋路 */
      kernel.box("stone",px,(WALL_H-0.8)/2,pz,0.85,WALL_H-0.8,0.85);
      kernel.solid(px,pz,0.95,0.95,0,WALL_H-0.8);});
    if(!parapet)return;
    var horiz=(parapet==="N"||parapet==="S");
    var ex=horiz?cx:cx+(parapet==="E"?w/2-0.25:-w/2+0.25);
    var ez=horiz?cz+(parapet==="S"?d/2-0.25:-d/2+0.25):cz;
    var len=horiz?w:d,n=Math.floor(len/2.2);
    for(var i=0;i<=n;i++){var t=n?i/n:0.5,off=(t-0.5)*(len-1.2);
      kernel.box("stone",horiz?ex+off:ex,WALL_H+0.55,horiz?ez:ez+off,
        horiz?1.25:0.42,1.1,horiz?0.42:1.25);}
    kernel.solid(ex,ez,horiz?len:0.5,horiz?0.5:len,WALL_H,WALL_H+1.15);
  }
  [-1,1].forEach(function(sx){[-1,1].forEach(function(sz){ /* 四角塔繞行 */
    bridge(43.9*sx,38.3*sz,2.4,6.8,null);
    bridge(48.15*sx,40.4*sz,10.9,2.4,sz>0?"S":"N");
    bridge(52.4*sx,35.5*sz,2.4,12.2,sx>0?"E":"W");
    bridge(49.9*sx,30.6*sz,7.4,2.4,null);
  });});
  [-4.6,4.6].forEach(function(x){bridge(x,-38.3,2.4,6.8,null);}); /* 北牆塔 */
  bridge(0,-40.4,11.6,2.4,"N");
  [-24,24].forEach(function(tx){ /* 南牆雙塔 */
    bridge(tx-4.6,38.3,2.4,6.8,null);bridge(tx+4.6,38.3,2.4,6.8,null);
    bridge(tx,40.4,11.6,2.4,"S");});
  [-1,1].forEach(function(sx){ /* 東西城門外橋（跨門洞大道上方） */
    bridge(52.4*sx,4,2.4,23.6,sx>0?"E":"W");
    bridge(49.9*sx,-8.2,7.4,2.4,null);
    bridge(49.9*sx,16.2,7.4,2.4,null);});
})();

wallTower(-48,-36,3.6,10.5,true,"西北角塔",Math.atan2(36,48));
wallTower(48,-36,3.6,10.5,true,"東北角塔",Math.atan2(36,-48));
wallTower(-48,36,3.6,10.5,true,"西南角塔",Math.atan2(-36,48));
wallTower(48,36,3.6,10.5,true,"東南角塔",Math.atan2(-36,-48));
wallTower(0,-36,3.0,9.5,false,"北牆塔",0.5); /* 門朝東南：正南被總部後牆擋住（巷寬僅 0.5m） */
wallTower(-24,36,3.0,9.5,true,"南牆西塔",Math.atan2(-36,24)); /* 門朝東北巷道，避開南街店屋後牆 */
wallTower(24,36,3.0,9.5,false,"南牆東塔",Math.atan2(-36,-24));


kernel.gates = {};

buildGate(-1);
buildGate(1);

/* stairs to the west wall walk */
(function(){
  var x0=-44.9,z0=-7,z1=-25,steps=22;
  for(var i=0;i<steps;i++){var t=i/(steps-1),z=kernel.lerp(z0,z1,t),h=kernel.lerp(0.3,WALL_H,t);
    kernel.box("stone",x0,h/2,z,2.9,h,1.0);
    kernel.box("steel",x0,h+0.05,z+0.42,2.9,0.1,0.16);}
  kernel.surfaces.push({x1:x0-1.45,z1:z1-0.6,x2:x0+1.45,z2:z0+0.8,axis:"z",h0:WALL_H,h1:0});
  /* railing */
  for(var k=0;k<=8;k++){var t2=k/8,z2=kernel.lerp(z0,z1,t2),h2=kernel.lerp(0,WALL_H,t2);
    kernel.cyl("darkSteel",x0+1.38,h2+0.55,z2,0.05,0.05,1.1,8);}
  var railLen=Math.hypot(z1-z0,WALL_H);
  kernel.cyl("darkSteel",x0+1.38,WALL_H/2+1.1,(z0+z1)/2,0.055,0.055,railLen,8,
    {rx:Math.PI/2-Math.atan2(WALL_H,Math.abs(z1-z0))});
  /* east stairs too */
  var ex=44.9,ez0=15,ez1=33;
  for(var j=0;j<steps;j++){var t3=j/(steps-1),z3=kernel.lerp(ez0,ez1,t3),h3=kernel.lerp(0.3,WALL_H,t3);
    kernel.box("stone",ex,h3/2,z3,2.9,h3,1.0);kernel.box("steel",ex,h3+0.05,z3-0.42,2.9,0.1,0.16);}
  kernel.surfaces.push({x1:ex-1.45,z1:ez0-0.8,x2:ex+1.45,z2:ez1+0.6,axis:"z",h0:0,h1:WALL_H});
  /* landings that meet the wall walk, with end parapets */
  kernel.box("stone",x0,WALL_H/2,-27.2,2.9,WALL_H,3.6);
  kernel.box("steel",x0,WALL_H-0.7,-27.2,3.1,0.7,3.8);
  kernel.deck(x0,-27.2,3.0,3.8,WALL_H);
  kernel.solid(x0,-29.0,3.0,0.45,WALL_H,WALL_H+1.15);
  kernel.box("stone",x0,WALL_H+0.55,-29.0,2.9,1.1,0.4);
  kernel.box("stone",44.0,WALL_H/2,35.0,1.4,WALL_H,2.6);   /* 平台縮窄，不侵入東南角塔室內 */
  kernel.deck(44.0,34.6,1.5,3.2,WALL_H);
  kernel.box("stone",43.95,WALL_H+0.55,36.0,1.3,1.1,0.4);
  kernel.solid(43.95,36.0,1.3,0.45,WALL_H,WALL_H+1.15);
})();
}
