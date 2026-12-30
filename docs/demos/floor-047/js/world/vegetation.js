/**
 * 第 47 層 回憶之丘與繁花之城 — 樹木
 * 職責：櫻花、綠樹、丘頂大樹、巨大花森林
 * 來源：原單檔 index.html 第 1704–1705 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：BOX, CONE, CYL, HILL, M, MAT, MM, POND, SPH, TAU, blobGeo, colCircle, fieldAt, groundH, lathe, mulberry, pathX, pick, prepGeo, put, rng, rr, scaleUV, scene, tube
 * 匯出（kernel 共享）：buildTrees, treeSpots
 */

let kernel;


function buildTrees(){
  const trunkParts=[],canopyGeos=[];
  // 樹幹原型：彎曲主幹 + 分枝
  function trunkGeo(seed,bend){
    const R=kernel.mulberry(seed),items=[];
    const top=[bend,4.6,rr2(R,-.4,.4)];
    items.push([kernel.tube([[0,-.3,0],[bend*.2,1.4,0],[bend*.55,2.9,top[2]*.5],top],.3,14),kernel.M(),0xffffff]);
    items.push([kernel.lathe([[.72,-.25],[.52,.15],[.36,.7]],12),kernel.M(),0xffffff]);
    for(let i=0;i<6;i++){const a=i/6*kernel.TAU+R(),h0=2.6+R()*1.7;
      const sx=bend*(h0/4.6),ex=sx+Math.cos(a)*(1.6+R()*1.5),ez=Math.sin(a)*(1.6+R()*1.5);
      items.push([kernel.tube([[sx,h0,0],[sx+Math.cos(a)*.9,h0+.8,Math.sin(a)*.9],[ex,h0+1.5+R(),ez]],.11,9),kernel.M(),0xffffff]);
      items.push([kernel.tube([[ex,h0+1.5,ez],[ex+Math.cos(a+.6)*.8,h0+2.3,ez+Math.sin(a+.6)*.8]],.05,6),kernel.M(),0xffffff]);
    }
    return kernel.THREE.BufferGeometryUtils.mergeGeometries(items.map(([g,m,c])=>kernel.prepGeo(g,m,c)),false);
  }
  function rr2(R,a,b){return a+R()*(b-a)}
  function canopyGeo(seed,spread,top,inner){
    /* Gemini 美術審查：Icosahedron detail=1、頂點擾動振幅 .22–.32、每棵 12 簇（9–14 內）
       半徑 .7–1.6m；頂層 top、內暗層 inner。頂點色存 inner/top 比值、實例色存 top，
       相乘還原兩色（櫻：頂 #FFB7D5、內暗 #D46A92）；同樹種共用一份幾何 + InstancedMesh。 */
    const R=kernel.mulberry(seed),items=[];
    const tc=new kernel.THREE.Color(top),ic=new kernel.THREE.Color(inner);
    const innerRatio=new kernel.THREE.Color(ic.r/tc.r,ic.g/tc.g,ic.b/tc.b);
    const amp=()=>.22+R()*.10; // .22–.32
    // 內暗層：4 簇低位大簇（半徑 1.2–1.6）
    for(let i=0;i<4;i++){const a=i/4*kernel.TAU+R()*.8,d=(.7+R()*.8)*spread;
      items.push([kernel.blobGeo(1.2+R()*.4,seed+i*3,amp(),1),
        kernel.M(Math.cos(a)*d,5.35+R()*.75,Math.sin(a)*d,R()*3),innerRatio]);}
    // 頂/外層：7 簇環繞（半徑 .7–1.35）
    for(let i=0;i<7;i++){const a=i/7*kernel.TAU+R()*.6,d=(1.9+R()*1.0)*spread;
      items.push([kernel.blobGeo(.7+R()*.65,seed+20+i*3,amp(),1),
        kernel.M(Math.cos(a)*d,6.15+R()*1.15-Math.abs(d)*.14,Math.sin(a)*d,R()*3),0xffffff]);}
    // 冠頂：1 簇（半徑 1.1–1.6）
    items.push([kernel.blobGeo(1.1+R()*.5,seed+40,amp(),1),
      kernel.M(rr2(R,-.6,.6),7.75,rr2(R,-.6,.6)),0xffffff]);
    return kernel.THREE.BufferGeometryUtils.mergeGeometries(items.map(([g,m,c])=>kernel.prepGeo(g,m,c)),false);
  }
  // 佈點
  const spots=[];
  function addTree(x,z,kind,s){
    const sc=s||kernel.rr(.85,1.3);
    // 門前淨空：樹不擋建築門口進出（逐棟探針修正）
    if(kernel.buildings&&kernel.localToWorld)for(const b of kernel.buildings){
      const dp=kernel.localToWorld(b,b.doorX||0,b.d/2+1.3);
      if(Math.hypot(x-dp.x,z-dp.z)<3.4)return;
    }
    // 樹冠淨空（2026-12-29 修復 2）：樹冠簇最遠約 4.3m*scale，
    // 樹幹距任一建築 footprint < 樹冠半徑+0.4 就不種，綠樹冠/樹枝不再穿天花板與床。
    if(kernel.buildings&&kernel.ExpansionLogic&&
      !kernel.ExpansionLogic.clearOfBuildings(kernel.buildings,x,z,4.3*sc+0.4))return;
    spots.push({x,z,kind,s:sc,ry:kernel.rr(0,kernel.TAU)})}
  // 城鎮行道櫻
  for(const z of [8,-6,-16])for(const s of [-1,1])addTree(s*9.8,z+kernel.rr(-1,1),"sakura",kernel.rr(.95,1.15));
  for(let i=0;i<7;i++){const a=i/7*kernel.TAU+.5;if(Math.abs(Math.sin(a))>.9)continue;
    addTree(Math.cos(a)*16.5,20+Math.sin(a)*16.5,"sakura",1.1)}
  addTree(-18,-13,"sakura",1.25);addTree(18.5,8,"sakura",1.2);addTree(-24,8,"green",1.2);
  addTree(25,-12,"green",1.15);addTree(-14,36,"sakura",1.1);addTree(14.5,37,"sakura",1.05);
  // 花道兩側櫻花隧道
  for(let z=-26;z>=-76;z-=6.5){
    const x=kernel.pathX(z);
    addTree(x-6.4+kernel.rr(-1,1),z+kernel.rr(-1.5,1.5),kernel.rng()>.22?"sakura":"white",kernel.rr(1,1.35));
    addTree(x+6.4+kernel.rr(-1,1),z-3+kernel.rr(-1.5,1.5),kernel.rng()>.22?"sakura":"white",kernel.rr(1,1.35));
  }
  // 丘頂守護大樹群
  addTree(-11.5,-95,"sakura",1.85);addTree(11.5,-96,"white",1.65);addTree(17,-80,"sakura",1.45);
  addTree(-17,-79,"green",1.5);addTree(2,-102,"sakura",1.6);
  // 野外散佈
  for(let i=0;i<130;i++){
    const x=kernel.rr(-150,150),z=kernel.rr(-165,95);
    if(Math.abs(x)<44&&z>-30&&z<62)continue;
    if(Math.hypot(x-kernel.HILL.x,z-kernel.HILL.z)<17)continue;
    if(z<-16&&z>-84&&Math.abs(x-kernel.pathX(z))<9)continue;
    if(Math.hypot(x-kernel.POND.x,z-kernel.POND.z)<kernel.POND.r+3)continue;
    if(Math.hypot(x,z+146)<36)continue; /* 巨花競技場淨空 */
    if(kernel.fieldAt(x,z)&&kernel.rng()>.22)continue;
    addTree(x,z,kernel.rng()>.52?"green":kernel.rng()>.5?"sakura":"white",kernel.rr(.9,1.7));
  }
  // 池畔垂柳感（綠樹壓低）
  addTree(kernel.POND.x-13,kernel.POND.z-4,"willow",1.35);addTree(kernel.POND.x+12,kernel.POND.z+6,"willow",1.2);addTree(kernel.POND.x+4,kernel.POND.z-13,"sakura",1.25);
  const kinds={ // top=頂層色（實例色）/ inner=內暗層色（頂點色比值還原）
    sakura:{top:0xffb7d5,inner:0xd46a92,seed:31}, // Gemini 指定 #FFB7D5 / #D46A92
    white:{top:0xf8f0e2,inner:0xcdb49c,seed:47},
    green:{top:0x66b84c,inner:0x3b7a4a,seed:61}, // 草受光/暗部
    willow:{top:0x66b84c,inner:0x357044,seed:73},
  };
  const trunkG=trunkGeo(301,.7), trunkG2=trunkGeo(307,-.9);
  const byKind={};
  spots.forEach(s2=>(byKind[s2.kind]=byKind[s2.kind]||[]).push(s2));
  const allTrunks=spots;
  for(const [gi,tg] of [[0,trunkG],[1,trunkG2]]){
    const list=allTrunks.filter((s2,i)=>i%2===gi);
    const im=new kernel.THREE.InstancedMesh(tg,kernel.MAT.bark,list.length);
    list.forEach((s2,i)=>im.setMatrixAt(i,kernel.M(s2.x,kernel.groundH(s2.x,s2.z)-.15,s2.z,s2.ry,0,0,s2.s,s2.s*kernel.rr(.92,1.12),s2.s)));
    im.castShadow=true;im.receiveShadow=true;kernel.scene.add(im);
  }
  for(const k in byKind){
    const list=byKind[k], cfg=kinds[k];
    const cg=canopyGeo(cfg.seed,k==="willow"?1.25:1,cfg.top,cfg.inner);
    const im=new kernel.THREE.InstancedMesh(cg,kernel.MAT.canopy,list.length);
    const c=new kernel.THREE.Color();
    list.forEach((s2,i)=>{
      im.setMatrixAt(i,kernel.M(s2.x,kernel.groundH(s2.x,s2.z)-.15,s2.z,s2.ry,0,0,s2.s,s2.s*(k==="willow"?.82:1),s2.s));
      im.setColorAt(i,c.set(cfg.top).offsetHSL(kernel.rr(-.012,.012),kernel.rr(-.04,.04),kernel.rr(-.03,.03)));
      if(Math.hypot(s2.x,s2.z+18)<165)kernel.colCircle(s2.x,s2.z,.55*s2.s);
      kernel.treeSpots.push(s2);
    });
    im.castShadow=true;im.receiveShadow=true;kernel.scene.add(im);
  }
  // 巨大花森林（北端）：十餘公尺巨花
  const giantStems=[],giantHeads=[];
  for(let i=0;i<46;i++){
    const x=kernel.rr(-135,95),z=kernel.rr(-185,-128)-(Math.abs(x)<30?14:0);
    if(Math.hypot(x-kernel.HILL.x,z-kernel.HILL.z)<46)continue;
    if(Math.hypot(x,z+146)<34)continue; /* 巨花競技場淨空（柱陣自建） */
    giantStems.push({x,z,h:kernel.rr(13,26),lean:kernel.rr(-.14,.14),ry:kernel.rr(0,kernel.TAU),col:kernel.pick([0xff6b9d,0xffc83d,0xa882f5,0x63b3ff,0xfff9f0])});
  }
  for(const g2 of giantStems){
    const y=kernel.groundH(g2.x,g2.z),base=kernel.M(g2.x,y-1,g2.z,g2.ry,0,g2.lean);
    kernel.put("solid",kernel.tube([[0,0,0],[g2.lean*8,g2.h*.55,0],[g2.lean*16,g2.h,0]],.34,12),base,0x3f6e3a);
    for(let i=0;i<4;i++){const t=.18+i*.2,a=i*2.4;
      kernel.put("canopy",kernel.SPH(2.2,12,8),kernel.MM(base,kernel.M(g2.lean*16*t+Math.cos(a)*2.2,g2.h*t,Math.sin(a)*2.2,-a,0,.55,1.5,.16,.62)),0x4a7538);}
    const hx=g2.lean*16;
    for(let i=0;i<10;i++){const a=i/10*kernel.TAU;
      kernel.put("solid",kernel.SPH(2.6,14,10),kernel.MM(base,kernel.M(hx+Math.cos(a)*2.5,g2.h+.6,Math.sin(a)*2.5,-a,0,0),kernel.M(0,0,0,0,0,-.5),kernel.M(0,0,0,0,0,0,1.3,.2,.66)),g2.col);}
    kernel.put("solid",kernel.SPH(1.35,16,12),kernel.MM(base,kernel.M(hx,g2.h+.75,0,0,0,0,1,.62,1)),0xe8a83c);
    for(let i=0;i<16;i++){const a=kernel.rr(0,kernel.TAU),d=kernel.rr(0,1.05);
      kernel.put("solid",kernel.SPH(.2,8,6),kernel.MM(base,kernel.M(hx+Math.cos(a)*d,g2.h+1.35-Math.abs(d)*.3,Math.sin(a)*d)),0x9a6a1c);}
  }
  // 迷宮塔遠景（東北）
  {
    const x=128,z=-158,y=kernel.groundH(x,z),base=kernel.M(x,y-4,z,.4);
    kernel.put("stone",kernel.scaleUV(kernel.CYL(13,17,86,18),6,10),kernel.MM(base,kernel.M(0,43,0)),0x9aa4ae);
    for(let i=0;i<6;i++)kernel.put("stone",kernel.CYL(14.6-i*.55,15.2-i*.55,2.2,18),kernel.MM(base,kernel.M(0,10+i*14,0)),0x848e9a);
    kernel.put("stone",kernel.CYL(16.5,13.5,5,18),kernel.MM(base,kernel.M(0,88,0)),0x8a94a0);
    for(let i=0;i<12;i++){const a=i/12*kernel.TAU;
      kernel.put("stone",kernel.BOX(2.4,5.5,1.4),kernel.MM(base,kernel.M(Math.cos(a)*15.4,93,Math.sin(a)*15.4,-a)),0x9aa4ae);
      kernel.put("solid",kernel.BOX(1.1,2.6,.3),kernel.MM(base,kernel.M(Math.cos(a+.26)*14.2,30+(i%4)*15,Math.sin(a+.26)*14.2,-a-.26+Math.PI/2)),0x2c343e);}
    kernel.put("roof",kernel.CONE(9,15,18),kernel.MM(base,kernel.M(0,98,0)),0x5d6f8a);
    kernel.put("crystal",kernel.lathe([[.001,0],[1.1,2.4],[.001,6.4]],10),kernel.MM(base,kernel.M(0,104,0)),0x7fc8f2);
  }
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.buildTrees = buildTrees;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 樹木（櫻花 / 綠樹 / 丘頂大樹 / 巨大花森林） ---------- */
kernel.treeSpots = [];
}
