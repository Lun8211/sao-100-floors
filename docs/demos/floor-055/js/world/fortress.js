/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 血盟騎士團總部
 * 職責：鋼鐵高塔、玫瑰窗、銀槍、雕像騎士
 * fix29b（Jimmy 回報看不出變寬敞）：大廳基座 16.4x10.4→21.2x13.0（+62%）、
 *       兩翼 12.4x8.4→15.6x10.8 並外移至 x=±20.2（+62%）；迴廊/樓梯/長桌
 *       間距同步拉開，門口淨空、外部道具不穿建築（art-polish/beautify 同步移位）。
 * 來源：原單檔 index.html 第 1006–1006 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：bannerPole, box, cone, cyl, deck, flag, lathe, makeTex, prismGeo, put, scene, signTex, solid, sph, std, surfaces, texBannerKoB, texBannerRed, texDoor, torus, windowUnit
 * 匯出（kernel 共享）：（無）
 */

let kernel;


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ Knights of the Blood HQ: the steel tower ============ */
(function(){
  var cz=-27;
  if(kernel.setBucketSuffix)kernel.setBucketSuffix("血盟總部大廳"); /* fix29 外殼透視 */
  /* stepped ceremonial terrace（fix29b 前移配合大廳前牆 z=-19.4） */
  for(var i=0;i<4;i++)kernel.box("stone",0,0.22+i*0.42,-15.9-i*1.05,23-i*2.2,0.44,2.4);
  kernel.surfaces.push({x1:-9.5,z1:-19.6,x2:9.5,z2:-14.6,axis:"z",h0:1.72,h1:0});
  kernel.box("stone",0,1.5,-18.3,21.4,0.44,2.8);
  kernel.deck(0,-18.3,21.4,2.8,1.72);
  /* main keep: stone base（空心接待大廳，Jimmy 2026-12-15 逐棟可探索）, steel shaft */
  /* 基座牆體：前牆留 4.4m 大門洞（楣牆補滿），其餘三面整牆；外觀尺寸不變 */
  var hz=-25.9; /* fix29b 大廳中心（21.2x13.0，前牆-19.4/後牆-32.4） */
  [[-6.4,hz+6.5,8.4,0.5],[6.4,hz+6.5,8.4,0.5],[0,hz-6.5,21.2,0.5],
   [-10.6,hz,0.5,13],[10.6,hz,0.5,13]].forEach(function(wd){
    kernel.box("stone",wd[0],3.4,wd[1],wd[2],6.8,wd[3]);
    kernel.solid(wd[0],wd[1],wd[2],wd[3],0,6.8);});
  kernel.box("stone",0,6.5,hz+6.5,4.4,0.6,0.5);
  kernel.solid(0,hz+6.5,4.4,0.5,6.2,6.8);
  /* 基座鋼裙邊（前段在門洞處分開，不擋門檻） */
  [[-6.9,hz+6.85,7.4,0.5],[6.9,hz+6.85,7.4,0.5],[0,hz-6.85,21.9,0.5],
   [-10.95,hz,0.5,13.7],[10.95,hz,0.5,13.7]].forEach(function(wd){
    kernel.box("darkSteel",wd[0],0.7,wd[1],wd[2],1.4,wd[3]);});
  kernel.box("steel",0,13.5,cz,13.6,13.6,9.6);
  kernel.box("stone",0,20.7,cz,14.6,0.9,10.6);
  kernel.box("steel",0,26.4,cz,10.6,10.6,8.0);
  kernel.box("stone",0,32.1,cz,11.6,0.85,9.0);
  /* corner turrets */
  [[-6.6,-4.2],[6.6,-4.2],[-6.6,4.2],[6.6,4.2]].forEach(function(p){
    kernel.cyl("steel",p[0],15,cz+p[1],1.7,2.0,30,14);
    kernel.cyl("stone",p[0],30.3,cz+p[1],2.15,1.8,0.6,14);
    kernel.cone("roof",p[0],33.6,cz+p[1],2.0,6.2,14);
    kernel.cyl("darkSteel",p[0],37.6,cz+p[1],0.05,0.05,2.4,8);
    kernel.sph("brass",p[0],38.2,cz+p[1],0.22);
  });
  /* central spire + great banner */
  kernel.cyl("steel",0,36.5,cz,3.4,4.4,8.4,8,{ry:Math.PI/8});
  kernel.cone("roof",0,45.5,cz,4.1,10.5,8,{ry:Math.PI/8});
  kernel.cyl("silver",0,53,cz,0.09,0.09,5.5,8);
  kernel.cone("silver",0,56.4,cz,0.42,1.8,8);
  kernel.sph("brass",0,52.2,cz,0.42);
  kernel.flag(0,54.6,cz,0.4,kernel.texBannerRed,2.6,3.6,1.2);
  /* flying buttresses */
  [-1,1].forEach(function(s){[-3.8,0,3.8].forEach(function(zo){
    kernel.box("stone",s*11.15,5.5,hz+zo,1.1,11,1.4);
    kernel.put("steel",kernel.prismGeo(1.3,1.2,1.6),s*11.15,11,hz+zo,{});
    kernel.box("steel",s*9.2,13.4,hz+zo,4.6,0.62,0.8,{rz:-s*0.72});
  });});
  /* tall lancet windows, warm at dusk */
  for(var f=0;f<3;f++){var y=10.5+f*6.4;
    [-4.6,-2.3,2.3,4.6].forEach(function(x,i){
      if(f===2&&Math.abs(x)>3)return;
      kernel.windowUnit(x*(f===2?0.85:1),y,cz+(f===2?4.05:4.85),0,1.05,3.4,(i+f)%2===0);});
    [-1,1].forEach(function(s){[-2.4,1.4].forEach(function(zo,i){
      kernel.windowUnit(s*(f===2?5.35:6.85),y,cz+zo,s*Math.PI/2,1.0,3.2,(i+f)%2===1);});});
  }
  /* rose window */
  var rose=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(2.35,36),
    kernel.std({map:kernel.makeTex(384,384,function(g){
      g.fillStyle="#16222e";g.beginPath();g.arc(192,192,190,0,7);g.fill();
      for(var i=0;i<12;i++){var a=i/12*6.283;
        g.fillStyle=i%2?"rgba(176,42,36,.92)":"rgba(226,196,130,.92)";
        g.beginPath();g.moveTo(192,192);
        g.arc(192,192,178,a+0.03,a+6.283/12-0.03);g.closePath();g.fill();
        g.fillStyle="rgba(120,170,210,.85)";
        g.beginPath();g.arc(192+Math.cos(a+0.26)*118,192+Math.sin(a+0.26)*118,30,0,7);g.fill();}
      g.strokeStyle="#2a333d";g.lineWidth=10;
      [178,140,84].forEach(function(r){g.beginPath();g.arc(192,192,r,0,7);g.stroke()});
      for(var k=0;k<12;k++){var b=k/12*6.283;g.beginPath();g.moveTo(192,192);
        g.lineTo(192+Math.cos(b)*186,192+Math.sin(b)*186);g.stroke();}
      g.fillStyle="#f5efe6";g.beginPath();g.arc(192,192,52,0,7);g.fill();
      g.fillStyle="#b8252a";g.fillRect(180,152,24,80);g.fillRect(158,172,68,24);
    },false),emissive:0xffffff,emissiveIntensity:0.32,emissiveMap:null,roughness:.3}));
  rose.material.emissiveMap=rose.material.map;
  rose.position.set(0,17.6,cz+4.92);kernel.scene.add(rose);
  kernel.torus("brass",0,17.6,cz+4.9,2.5,0.14,{});
  kernel.torus("darkSteel",0,17.6,cz+4.88,2.78,0.12,{});
  /* grand portal: recessed arch, silver spear above (canon), red-cross banners */
  /* 門廊兩頰 + 楣牆，中間留門洞通大廳 */
  [-3.0,3.0].forEach(function(px){
    kernel.box("stone",px,4.6,hz+7.0,1.6,9.2,1.6);
    kernel.solid(px,hz+7.0,1.7,1.7,0,9.2);});
  kernel.box("stone",0,7.7,hz+7.0,7.6,3.0,1.6);
  kernel.solid(0,hz+7.0,7.6,1.7,6.2,9.2);
  kernel.box("steel",0,9.5,hz+7.1,8.2,0.8,1.9);
  kernel.put("roof",kernel.prismGeo(8.6,2.2,2.4),0,9.9,hz+7.1,{});
  /* 總部大門雙扇（靠近自動開，動畫+碰撞開關走擴充門系統） */
  kernel.xDoors=kernel.xDoors||[];kernel.xInteriors=kernel.xInteriors||[];
  [-1,1].forEach(function(sd){
    var pivot=new kernel.THREE.Group();
    pivot.position.set(sd*2.2,1.72,hz+6.75);kernel.scene.add(pivot);
    var leaf=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(2.15,4.5,0.18),
      kernel.std({map:kernel.texDoor,roughness:.55,metalness:.4}));
    var dg=new kernel.THREE.Group();
    leaf.position.set(-sd*1.075,2.25,0);leaf.castShadow=true;leaf.receiveShadow=true;dg.add(leaf);
    [0.7,2.25,3.8].forEach(function(by){
      var band=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(2.15,0.22,0.24),kernel.MAT.darkSteel);
      band.position.set(-sd*1.075,by,0);dg.add(band);});
    var ring=new kernel.THREE.Mesh(new kernel.THREE.TorusGeometry(0.3,0.05,8,20),kernel.MAT.brass);
    ring.position.set(-sd*1.85,2.1,0.18);dg.add(ring);
    kernel.mergeStatic(dg);pivot.add(dg);
    var dcol=kernel.solid(sd*1.1,hz+6.75,2.2,0.55,1.6,6.3);
    kernel.xDoors.push({kind:"swing",pivot:pivot,baseRy:0,x:sd*1.1,z:hz+6.75,y:1.72,
      open:0,target:0,col:dcol,name:"血盟總部大門",swing:-sd*2.75});
  });
  for(var i2=0;i2<=14;i2++){var a=Math.PI*i2/14;
    kernel.box(i2%2?"steel":"stone",Math.cos(a)*2.85,6.2+Math.sin(a)*2.7,hz+8.0,0.78,1.0,0.42,{rz:a-Math.PI/2});}
  [-3.1,3.1].forEach(function(x){
    kernel.cyl("stone",x,4.4,hz+8.1,0.42,0.52,8.8,12);
    kernel.lathe("brass",x,8.6,hz+8.1,[[0.42,0],[0.6,0.25],[0.34,0.55],[0.5,0.8]],12);
    kernel.lathe("stone",x,0,hz+8.1,[[0.72,0],[0.6,0.3],[0.46,0.6]],12);
    kernel.solid(x,hz+8.1,1.0,1.0,0,9);
  });
  /* the silver spear of the Knights */
  kernel.cyl("silver",0,12.6,hz+7.6,0.07,0.07,6.4,10);
  kernel.cone("silver",0,16.6,hz+7.6,0.34,1.9,10,{sz:0.35});
  kernel.torus("brass",0,14.9,hz+7.6,0.52,0.07,{});
  kernel.box("red",0,14.9,hz+7.64,0.16,0.8,0.08,{nouv:1});
  kernel.box("red",0,15.05,hz+7.64,0.58,0.16,0.08,{nouv:1});
  kernel.bannerPole(-5.4,9.2,hz+8.0,0,kernel.texBannerKoB,1.35);
  kernel.bannerPole(5.4,9.2,hz+8.0,0,kernel.texBannerKoB,1.35);
  kernel.bannerPole(-9.6,8.6,hz+7.3,0,kernel.texBannerRed,1.5); /* fix29b 前角旗 */
  kernel.bannerPole(9.6,8.6,hz+7.3,0,kernel.texBannerRed,1.5);
  var sign=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(6.4,2.0),
    kernel.std({map:kernel.signTex("血盟騎士團","KNIGHTS OF THE BLOOD · 總部"),roughness:.5,metalness:.3}));
  sign.position.set(0,8.55,hz+8.18);kernel.scene.add(sign);
  /* statue knights flanking the steps */
  [-12.4,12.4].forEach(function(x){
    kernel.box("stone",x,0.9,-15.9,1.7,1.8,1.7);
    kernel.box("steel",x,1.95,-15.9,1.9,0.3,1.9);
    kernel.cyl("steel",x,3.6,-15.9,0.42,0.58,3.0,12);                 /* armored torso */
    kernel.sph("steel",x,5.5,-15.9,0.42,{sy:1.15});                    /* helm */
    kernel.cone("steel",x,6.15,-15.9,0.3,0.7,10);
    kernel.box("red",x,6.3,-16.2,0.12,0.55,0.85,{rx:0.35,nouv:1});     /* plume */
    [-1,1].forEach(function(s){
      kernel.sph("steel",x+s*0.62,4.9,-15.9,0.34,{sy:0.8});
      kernel.cyl("steel",x+s*0.72,4.0,-15.75,0.14,0.17,1.5,8,{rz:s*0.18,rx:-0.3});
      kernel.cyl("steel",x+s*0.3,2.5,-15.9,0.17,0.2,1.1,8);});
    kernel.box("silver",x,3.2,-15.25,0.09,2.9,0.22,{nouv:1});         /* greatsword point-down */
    kernel.box("brass",x,4.75,-15.25,0.85,0.12,0.14);
    kernel.box("red",x,4.15,-15.38,0.2,1.1,0.06,{nouv:1});
    kernel.box("red",x,4.42,-15.38,0.72,0.2,0.06,{nouv:1});
    kernel.solid(x,-15.9,1.9,1.9,0,7);
  });
  /* 飛扶壁柱碰撞（原只有大實心體罩著，柱本身在罩外可穿模） */
  [-1,1].forEach(function(s){[-3.8,0,3.8].forEach(function(zo){
    kernel.solid(s*11.15,hz+zo,1.2,1.5,0,11);});});
  /* 上層鋼塔實心罩（大廳天花以上不可進入） */
  kernel.solid(0,cz,13.6,9.6,6.7,32);
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  /* ===== 總部接待大廳室內 + 雙側樓梯上迴廊 ===== */
  (function(){
    var FY=1.72,GY=4.7;                       /* 大廳地板 / 迴廊地板高 */
    kernel.box("wood",0,FY-0.09,hz,21.2,0.18,13.0);
    kernel.deck(0,hz,21.2,13.0,FY);
    kernel.box("red",0,FY+0.03,hz+1.1,6.0,0.045,10.5,{nouv:1});       /* 紅毯加寬加長 */
    if(kernel.setBucketSuffix)kernel.setBucketSuffix("血盟總部大廳");
    kernel.box("stone",0,6.95,hz,21.6,0.35,13.4);                     /* 基座屋頂板（透視淡出） */
    kernel.box("trim",0,7.2,hz+6.6,21.6,0.18,0.3);
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    /* 角塔在廳內的柱身碰撞（八角近似：主盒+內盒） */
    [[-6.6,-4.2],[6.6,-4.2],[-6.6,4.2],[6.6,4.2]].forEach(function(p){
      kernel.solid(p[0],cz+p[1],3.0,3.0,0,6.8);
      kernel.solid(p[0]-Math.sign(p[0])*0.9,cz+p[1],1.8,1.8,0,6.8);});
    if(kernel.setBucketSuffix)kernel.setBucketSuffix("血盟總部大廳"); /* 迴廊樓板/欄杆透視 */
    /* 迴廊：兩側廊 + 後橋（角塔柱身穿廊而過，通道在內側） */
    [-1,1].forEach(function(sd){
      kernel.box("wood",sd*8.85,GY-0.09,hz-1.7,3.5,0.18,6.4);
      kernel.deck(sd*8.85,hz-1.7,3.5,6.4,GY);
      kernel.box("wood",sd*6.55,GY-0.09,hz-1.5,2.7,0.18,2.4);          /* 樓梯頂平台接迴廊 */
      kernel.deck(sd*6.55,hz-1.5,2.7,2.4,GY);
      kernel.box("darkWood",sd*7.1,GY-0.24,hz-1.7,0.18,0.3,6.4);
      /* 迴廊內緣欄杆（樓梯入口在後段留缺口） */
      kernel.box("darkWood",sd*7.1,GY+0.92,hz+0.6,0.09,0.09,3.2);
      for(var j=0;j<=6;j++)kernel.box("darkWood",sd*7.1,GY+0.46,hz-0.9+j*0.5,0.07,0.92,0.07);
      kernel.solid(sd*7.1,hz+0.6,0.2,3.2,GY,GY+0.98);
      /* 樓梯：沿迴廊內側由前向後爬升（加寬至1.4m、梯程拉長） */
      var sx2=sd*5.9,zB=hz+5.3,zT=hz-0.9,steps=14;
      for(var i=0;i<steps;i++){var t=i/(steps-1);
        var zz=zB+(zT-zB)*t,hh=FY+(GY-FY)*t;
        kernel.box(i%2?"darkWood":"wood",sx2,hh-0.08,zz,1.4,0.16,(zB-zT)/steps+0.1);}
      kernel.surfaces.push({x1:sx2-0.7,x2:sx2+0.7,z1:zT-0.3,z2:zB+0.3,axis:"z",h0:GY,h1:FY});
      /* 樓梯開放側（朝大廳）分段欄杆 */
      for(var k=1;k<4;k++){var t0=k/4,t1=(k+1)/4;   /* 梯底留入口缺口 */
        var zz0=zB+(zT-zB)*t0,zz1=zB+(zT-zB)*t1;
        var hMid=FY+(GY-FY)*(t0+t1)/2;
        kernel.box("darkWood",sd*5.15,hMid+0.88,(zz0+zz1)/2,0.08,0.08,Math.abs(zz1-zz0)+0.06);
        kernel.box("darkWood",sd*5.15,hMid+0.44,zz0,0.07,0.9,0.07);
        kernel.solid(sd*5.15,(zz0+zz1)/2,0.2,Math.abs(zz1-zz0),hMid-0.15,hMid+0.95);}
    });
    kernel.box("wood",0,GY-0.09,hz-5.0,14.2,0.18,3.0);               /* 後橋加寬（至後牆） */
    kernel.deck(0,hz-5.0,14.2,3.0,GY);
    kernel.box("darkWood",0,GY+0.92,hz-3.55,10.5,0.09,0.09);           /* 欄杆中段，兩側樓梯口留缺口 */
    for(var j2=0;j2<=14;j2++)kernel.box("darkWood",-5.25+j2*0.75,GY+0.46,hz-3.55,0.07,0.92,0.07);
    kernel.solid(0,hz-3.55,10.5,0.2,GY,GY+0.98);
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    /* 大廳佈置：半圓會議長桌、椅、後牆大旗、武器架、火盆、吊燈 */
    kernel.box("darkWood",0,FY+0.78,hz-0.3,7.6,0.16,2.0);
    [-3.4,3.4].forEach(function(px){kernel.box("darkWood",px,FY+0.39,hz-0.3,0.2,0.78,1.8);});
    kernel.box("cream",0,FY+0.9,hz-0.3,6.4,0.05,1.5,{nouv:1});
    kernel.solid(0,hz-0.3,7.7,2.1,FY,FY+0.95);
    if(kernel.addFurniture)kernel.addFurniture("item",0,FY,hz-0.3,0,"會議長桌物品",
      {desc:"長桌上攤著樓層地圖與巡邏排班表，紅筆圈了西山。"});
    [-3.0,-1.5,0,1.5,3.0].forEach(function(px){
      kernel.box("darkWood",px,FY+0.48,hz-1.85,0.55,0.1,0.55);
      kernel.box("darkWood",px,FY+0.95,hz-2.12,0.55,1.05,0.1);});
    kernel.box("red",0,3.1,hz-6.15,4.4,2.6,0.08,{nouv:1});            /* 大旗在後橋下方，不穿地板 */
    kernel.box("cream",0,3.2,hz-6.09,0.8,1.9,0.05,{nouv:1});
    kernel.box("cream",0,3.65,hz-6.09,2.4,0.6,0.05,{nouv:1});
    [-1,1].forEach(function(sd){
      kernel.box("darkWood",sd*10.15,FY+1.15,hz,0.35,2.3,3.6);
      for(var i=0;i<5;i++){var zo=-1.44+i*0.72;
        kernel.box("silver",sd*9.9,FY+1.2,hz+zo,0.17,1.75,0.07,{nouv:1});
        kernel.box("brass",sd*9.9,FY+2.1,hz+zo,0.42,0.09,0.1);}
      kernel.solid(sd*10.1,hz,0.7,3.7,FY,FY+2.4);
      kernel.lathe("darkSteel",sd*4.4,FY,hz+4.6,[[0.4,0],[0.16,0.2],[0.12,1.0],[0.52,1.25],[0.58,1.45]],12);
      if(kernel.registerFlame)kernel.registerFlame(sd*4.4,FY+1.35,hz+4.6,0.85); /* fix29 火盆火焰 */
      kernel.solid(sd*4.4,hz+4.6,0.9,0.9,FY,FY+1.8);
      kernel.sph("lampGlow",sd*3.4,5.95,hz+1.3,0.24,{sy:1.25});
      kernel.cyl("darkSteel",sd*3.4,6.45,hz+1.3,0.03,0.03,0.8,6);});
    [-5,0,5].forEach(function(px){
      kernel.box("darkWood",px,6.55,hz,0.28,0.3,12.4);});            /* 天花樑 */
    /* 迴廊佈置：書架、地圖桌 */
    [-4.6,4.6].forEach(function(px){
      kernel.box("darkWood",px,GY+1.05,hz-5.95,3.2,2.1,0.42);
      [0.45,1.15,1.85].forEach(function(yy){
        kernel.box("wood",px,GY+yy,hz-5.9,3.1,0.09,0.5);});
      kernel.solid(px,hz-5.95,3.3,0.6,GY,GY+2.2);
      if(kernel.addFurniture)kernel.addFurniture("cabinet",px,GY,hz-5.95,0,"迴廊書架",
        {desc:"書架上是歷屆攻略會議紀錄與騎士名冊。"});});
    kernel.box("wood",-4.6,GY+0.74,hz-4.35,2.6,0.12,1.1);
    kernel.box("cream",-4.6,GY+0.84,hz-4.35,2.1,0.05,0.85,{nouv:1});
    kernel.solid(-4.6,hz-4.35,2.7,1.2,GY,GY+0.9);
    kernel.xInteriors.push({name:"血盟總部大廳",x:0,z:hz,w:21.2,d:13.0,h:6.8,
      doorX:0,doorZ:hz+6.75,floors:2,loftY:GY});
  })();
  /* side wings: 西翼會議廳 + 東翼騎士宿舍（空心可進入，閣樓+實體樓梯） */
  [-1,1].forEach(function(s){
    var x=s*20.2,wz=-27.4,doorX=x-s*3.4,name=s<0?"總部西翼會議廳":"總部東翼騎士宿舍"; /* fix29b 15.6x10.8 */
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(name);
    /* 牆體：前牆留門洞（下石上鋼，外觀同原實心翼樓），其餘三面整牆 */
    var fz2=wz+5.4,bz2=wz-5.4;
    [[(x-7.8+doorX-0.95)/2,(doorX-0.95)-(x-7.8)],[(doorX+0.95+x+7.8)/2,(x+7.8)-(doorX+0.95)]]
      .forEach(function(seg){
        kernel.box("stone",seg[0],2.6,fz2,seg[1],5.2,0.5);
        kernel.box("steel",seg[0],7.6,fz2,seg[1],4.8,0.5);
        kernel.solid(seg[0],fz2,seg[1],0.55,0,10);});
    kernel.box("stone",doorX,4.5,fz2,1.9,1.4,0.5);                    /* 門楣石段 */
    kernel.box("steel",doorX,7.6,fz2,1.9,4.8,0.5);
    kernel.solid(doorX,fz2,1.9,0.55,3.8,10);
    [[x,bz2,15.6,0.5],[x-7.55,wz,0.5,10.8],[x+7.55,wz,0.5,10.8]].forEach(function(wd){
      kernel.box("stone",wd[0],2.6,wd[1],wd[2],5.2,wd[3]);
      kernel.box("steel",wd[0],7.6,wd[1],wd[2],4.8,wd[3]);
      kernel.solid(wd[0],wd[1],wd[2],wd[3],0,10);});
    kernel.box("darkSteel",x,10.25,wz,16.0,0.5,11.4);
    kernel.put("roof",kernel.prismGeo(16.4,3.4,11.8),x,10.5,wz,{});
    kernel.cyl("trim",x,14.1,wz,0.14,0.14,16.4,8,{rz:Math.PI/2}); /* 稜線鑲邊 #8FA4BC */
    [-5.8,-2.0,2.0,5.8].forEach(function(o,i){
      kernel.windowUnit(x+o,7.8,wz+5.7,0,1.5,3.0,i%2===0);
      kernel.windowUnit(x+o,3.0,wz+5.7,0,0.95,1.7,i%2===1);});
    kernel.put("darkSteel",kernel.prismGeo(2.6,0.8,0.7),doorX,3.9,wz+5.85,{});
    kernel.bannerPole(x+s*4.6,9.6,wz+6.0,0,s<0?kernel.texBannerKoB:kernel.texBannerRed,1.1); /* fix29 旗離牆 */
    /* 門扇（靠近自動開） */
    var pivot=new kernel.THREE.Group();
    pivot.position.set(doorX-0.88,0,wz+5.55);kernel.scene.add(pivot);
    var leaf=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.76,3.72,0.15),
      kernel.std({map:kernel.texDoor,roughness:.6,metalness:.3}));
    leaf.position.set(0.88,1.93,0);leaf.castShadow=true;pivot.add(leaf);
    var knob=new kernel.THREE.Mesh(new kernel.THREE.SphereGeometry(0.08,10,8),kernel.MAT.brass);
    knob.position.set(1.55,1.85,0.14);pivot.add(knob);
    var dcol=kernel.solid(doorX,wz+5.55,1.9,0.5,0,3.8);
    kernel.xDoors.push({kind:"swing",pivot:pivot,baseRy:0,x:doorX,z:wz+5.55,y:0,
      open:0,target:0,col:dcol,name:name+"門",swing:2.75});
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    /* 室內：地板、閣樓（後半）+ 外牆樓梯、欄杆、佈置 */
    var LY=5.35;
    kernel.box("wood",x,0.07,wz,15.0,0.14,10.2);
    kernel.deck(x,wz,15.0,10.2,0.14);
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(name); /* 閣樓樓板/欄杆透視 */
    var stairX=x+s*6.75,zB=wz+4.7,zT=wz-1.6;
    var loftFront=wz-0.4,loftBack=wz-5.1;
    var mainX1=s<0?x-5.9:x-7.5,mainX2=s<0?x+7.5:x+5.9;
    kernel.box("wood",(mainX1+mainX2)/2,LY-0.09,(loftFront+loftBack)/2,mainX2-mainX1,0.18,loftFront-loftBack);
    kernel.deck((mainX1+mainX2)/2,(loftFront+loftBack)/2,mainX2-mainX1,loftFront-loftBack,LY);
    kernel.box("wood",stairX,LY-0.09,(wz-1.3+loftBack)/2,1.45,0.18,(wz-1.3)-loftBack);
    kernel.deck(stairX,(wz-1.3+loftBack)/2,1.45,(wz-1.3)-loftBack,LY);
    kernel.box("darkWood",(mainX1+mainX2)/2,LY-0.26,loftFront-0.06,mainX2-mainX1,0.34,0.18);
    var steps=15;
    for(var i=0;i<steps;i++){var t=i/(steps-1);
      var zz=zB+(zT-zB)*t,hh=0.14+(LY-0.14)*t;
      kernel.box(i%2?"darkWood":"wood",stairX,hh-0.08,zz,1.2,0.16,(zB-zT)/steps+0.1);}
    kernel.surfaces.push({x1:stairX-0.6,x2:stairX+0.6,z1:zT-0.3,z2:zB+0.3,axis:"z",h0:LY,h1:0.14});
    /* 欄杆：閣樓前緣 + 梯井側 + 樓梯開放側 */
    kernel.box("darkWood",(mainX1+mainX2)/2,LY+0.92,loftFront+0.08,mainX2-mainX1-0.2,0.09,0.09);
    for(var j=0;j<=14;j++)kernel.box("darkWood",mainX1+0.3+j*((mainX2-mainX1-0.6)/14),LY+0.46,loftFront+0.08,0.07,0.92,0.07);
    kernel.solid((mainX1+mainX2)/2,loftFront+0.08,mainX2-mainX1-0.2,0.2,LY,LY+0.98);
    var wellX=s<0?mainX1:mainX2;
    kernel.box("darkWood",wellX,LY+0.92,(loftFront+wz-1.3)/2,0.09,0.09,loftFront-(wz-1.3));
    kernel.solid(wellX,(loftFront+wz-1.3)/2,0.2,loftFront-(wz-1.3),LY,LY+0.98);
    for(var k=1;k<5;k++){var t0=k/5,t1=(k+1)/5;   /* 梯底留入口缺口 */
      var zz0=zB+(zT-zB)*t0,zz1=zB+(zT-zB)*t1;
      if(zz1<wz-0.75)continue;
      var hMid=0.14+(LY-0.14)*(t0+t1)/2;
      kernel.box("darkWood",stairX-s*0.66,hMid+0.88,(zz0+zz1)/2,0.08,0.08,Math.abs(zz1-zz0)+0.06);
      kernel.box("darkWood",stairX-s*0.66,hMid+0.44,zz0,0.07,0.9,0.07);
      kernel.solid(stairX-s*0.66,(zz0+zz1)/2,0.2,Math.abs(zz1-zz0),hMid-0.15,hMid+0.95);}
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    /* 佈置：西翼長桌會議 / 東翼雙層床；閣樓書架+床；後牆旗、吊燈 */
    if(s<0){
      kernel.box("darkWood",x-0.8,0.92,wz+0.9,8.2,0.16,2.2);   /* 會議桌加長、避東端檔案室隔牆 */
      [-3.7,3.7].forEach(function(o){kernel.box("darkWood",x-0.8+o,0.46,wz+0.9,0.2,0.92,2.0);});
      kernel.box("cream",x-0.8,1.04,wz+0.9,7.0,0.05,1.6,{nouv:1});
      kernel.solid(x-0.8,wz+0.9,8.3,2.3,0,1.1);
      if(kernel.addFurniture)kernel.addFurniture("item",x-0.8,0,wz+0.9,0,"會議桌物品",
        {desc:"桌上有茶杯與寫滿字的白板筆記。"});
      [-3.2,-1.6,0,1.6,3.2].forEach(function(o){
        kernel.box("darkWood",x-0.8+o,0.55,wz-0.75,0.55,0.1,0.55);
        kernel.box("darkWood",x-0.8+o,0.55,wz+2.55,0.55,0.1,0.55);});
    }else{
      [-4.9,0,4.9].forEach(function(o){
        kernel.box("darkWood",x+o,0.35,wz-2.6,2.3,0.5,1.15);
        kernel.box("cream",x+o,0.72,wz-2.6,2.18,0.2,1.03);
        kernel.box("red",x+o+0.32,0.86,wz-2.6,1.5,0.12,0.99);
        kernel.box("cream",x+o,1.82,wz-2.6,2.18,0.2,1.03);
        kernel.box("canvas",x+o+0.32,1.96,wz-2.6,1.5,0.12,0.99);
        [-1.08,1.08].forEach(function(po){kernel.box("darkWood",x+o+po,1.05,wz-2.6,0.12,2.1,1.1);});
        kernel.solid(x+o,wz-2.6,2.3,1.15,0,1.0);
        if(kernel.addFurniture)kernel.addFurniture("bed",x+o,0,wz-2.6,Math.PI/2,"騎士宿舍床",{topY:0.95});});
      kernel.box("wood",x,0.92,wz+3.6,2.8,0.12,1.2); /* fix29b 宿舍桌東移，門口動線淨空 */
      kernel.solid(x,wz+3.6,2.9,1.3,0,1.0);
    }
    kernel.box("red",x,3.3,bz2+0.32,3.0,3.4,0.08,{nouv:1});
    kernel.box("cream",x,3.45,bz2+0.38,0.6,2.4,0.05,{nouv:1});
    kernel.box("cream",x,4.0,bz2+0.38,1.7,0.6,0.05,{nouv:1});
    [-3.4,3.4].forEach(function(o){
      kernel.sph("lampGlow",x+o,4.35,wz+2.2,0.22,{sy:1.25});
      kernel.cyl("darkSteel",x+o,4.95,wz+2.2,0.03,0.03,1.0,6);});
    /* 閣樓佈置 */
    var shelfX=x-s*5.4;   /* 靠內牆，避開閣樓床 */
    kernel.box("darkWood",shelfX,LY+1.1,loftBack+0.35,4.2,2.2,0.42);
    [0.5,1.25,2.0].forEach(function(yy){kernel.box("wood",shelfX,LY+yy,loftBack+0.4,4.1,0.09,0.5);});
    kernel.solid(shelfX,loftBack+0.35,4.3,0.6,LY,LY+2.3);
    if(kernel.addFurniture)kernel.addFurniture("cabinet",shelfX,LY,loftBack+0.35,0,"閣樓書架",
      {desc:"閣樓書架放著備用斗篷與舊地圖。"});
    kernel.box("darkWood",x+s*2.6,LY+0.22,loftBack+0.85,2.3,0.44,1.15);
    kernel.box("cream",x+s*2.6,LY+0.52,loftBack+0.85,2.18,0.2,1.03);
    kernel.box(s<0?"canvas":"red",x+s*2.92,LY+0.66,loftBack+0.85,1.5,0.12,0.99);
    kernel.solid(x+s*2.6,loftBack+0.85,2.3,1.15,LY,LY+0.85);
    if(kernel.addFurniture)kernel.addFurniture("bed",x+s*2.6,LY,loftBack+0.85,Math.PI/2,"閣樓床",{topY:LY+0.72});
    kernel.sph("lampGlow",x,LY+2.6,wz-2.2,0.22,{sy:1.25});
    kernel.xInteriors.push({name:name,x:x,z:wz,w:15.0,d:10.2,h:10,
      doorX:doorX,doorZ:wz+5.55,floors:2,loftY:LY});
  });
})();
}
