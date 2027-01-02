/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 城鎮生活區
 * 職責：民房、鍛冶巷、訓練場、倉庫、商隊驛站、廣場
 * 來源：原單檔 index.html 第 1183–1462 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：MAT, V3, bannerPole, barrel, box, cone, crate, cyl, flag, groundPlane, lampPost, lampPts, lathe, lerp, makeTex, mergeStatic, pine, prismGeo, put, rbox, rr, scene, signTex, solid, speckle, sph, stains, std, texBannerDDA, texBannerKoB, texBannerRed, texBoard, texDoor, texRoute, texSand, texWood, windowUnit
 * 匯出（kernel 共享）：dummies, forgeFire
 */

let kernel;



/* ============ town buildings ============ */
/* 室內家具（擴充 2026-12-15）：依 interior 類型佈置，全部走 merged buckets，
   主要家具加碰撞；門口動線（dx 附近）保持暢通。B=本地座標 box，S=碰撞 */
function furnish(opt,L,w,d,h,ry,dx){
  function B(mat,lx,y,lz,bw,bh,bd,o){var p=L(lx,lz);o=o||{};o.ry=(o.ry||0)+ry;
    return kernel.box(mat,p[0],y,p[1],bw,bh,bd,o);}
  function S(lx,lz,bw,bd,y1){var p=L(lx,lz);kernel.solid(p[0],p[1],bw,bd,0,y1||1.2,ry);}
  function CY(mat,lx,y,lz,rt,rb,hh,seg){var p=L(lx,lz);kernel.cyl(mat,p[0],y,p[1],rt,rb,hh,seg||12);}
  function table(lx,lz,r){CY("darkWood",lx,0.42,lz,0.09,0.13,0.84,8);
    CY("wood",lx,0.92,lz,r,r*0.94,0.1,16);S(lx,lz,r*1.5,r*1.5,1.0);
    var p=L(lx,lz);if(kernel.addFurniture)kernel.addFurniture("item",p[0],0,p[1],ry,"桌上物品",
      {desc:"桌上放著水杯與一小包乾糧，補充一下體力。"});}
  function stool(lx,lz){CY("wood",lx,0.46,lz,0.24,0.24,0.09,10);
    CY("darkWood",lx,0.22,lz,0.05,0.07,0.44,6);
    var p=L(lx,lz);if(kernel.addFurniture)kernel.addFurniture("chair",p[0],0,p[1],ry,"凳子",{seatY:0.5});}
  function bed(lx,lz,alongX,blanket){
    var bw=alongX?2.3:1.15,bd=alongX?1.15:2.3;
    B("darkWood",lx,0.32,lz,bw,0.5,bd);B("cream",lx,0.66,lz,bw-0.12,0.22,bd-0.12);
    B(blanket||"red",lx+(alongX?0.32:0),0.8,lz+(alongX?0:0.32),alongX?1.5:bw-0.16,0.12,alongX?bd-0.16:1.5);
    B("cream",lx-(alongX?0.85:0),0.82,lz-(alongX?0:0.85),alongX?0.5:bw-0.3,0.16,alongX?bd-0.3:0.5);
    S(lx,lz,bw,bd,0.95);
    var p=L(lx,lz);if(kernel.addFurniture)kernel.addFurniture("bed",p[0],0,p[1],
      ry+(alongX?Math.PI/2:0),"床",{topY:0.88});}
  function shelf(lx,lz,len,alongX){
    var bw=alongX?len:0.42,bd=alongX?0.42:len;
    [-0.5,0.5].forEach(function(t){B("cabinetWood",lx+(alongX?t*len:0),1.15,lz+(alongX?0:t*len),alongX?0.1:bw,2.3,alongX?bd:0.1);});
    [0.35,1.05,1.75,2.32].forEach(function(y){B("cabinetWood",lx,y,lz,bw,0.09,bd);});
    var cols=["red","cream","brass","steel","canvas"];
    for(var i=0;i<Math.floor(len/0.34);i++){var t=-len/2+0.25+i*0.34;
      if(i%4===3)continue;
      B(cols[i%5],lx+(alongX?t:0),0.72,lz+(alongX?0:t),alongX?0.24:0.3,0.62,alongX?0.3:0.24,{nouv:1});
      B(cols[(i+2)%5],lx+(alongX?t:0),1.42,lz+(alongX?0:t),alongX?0.2:0.28,0.55,alongX?0.28:0.2,{nouv:1});}
    S(lx,lz,bw+0.15,bd+0.15,2.4);
    var p=L(lx,lz);if(kernel.addFurniture)kernel.addFurniture("cabinet",p[0],0,p[1],ry,"櫃子/書架",
      {desc:"架上是帳本、備品與幾本攻略筆記，翻到夾著乾花的一頁。"});}
  function counter(lx,lz,len){
    B("cabinetWood",lx,0.55,lz,len,1.1,0.92);B("darkWood",lx,1.16,lz,len+0.18,0.12,1.06);
    B("red",lx,0.62,lz+0.48,len*0.7,0.5,0.05,{nouv:1});S(lx,lz,len,1.0,1.25);
    var p=L(lx,lz);if(kernel.addFurniture)kernel.addFurniture("cabinet",p[0],0,p[1],ry,"櫃台",
      {desc:"櫃台抽屜裡是找零的柯爾與今日的訂單，別亂動店家的帳。"});}
  var type=opt.interior||"generic",back=-d/2+0.95;
  if(type==="diner"){
    counter(w*0.14,back,w*0.62);
    B("darkSteel",-w/2+1.15,1.0,back-0.1,1.7,2.0,1.1);           /* stove */
    B("black",-w/2+1.15,0.75,back+0.48,0.95,0.8,0.08,{nouv:1});
    if(kernel.registerFlame){var fp=L(-w/2+1.15,back+0.62);kernel.registerFlame(fp[0],0.42,fp[1],0.55);} /* fix29 爐火火焰 */
    CY("darkSteel",-w/2+1.15,3.4,back-0.25,0.24,0.3,3.2,10);S(-w/2+1.15,back,1.8,1.2,2.1);
    [[-w*0.3,0.9],[w*0.02,1.7],[w*0.27,0.35]].forEach(function(t,i){
      table(t[0],t[1],0.78);stool(t[0]-1.1,t[1]);stool(t[0],t[1]+1.1);
      if(i<2)stool(t[0]+1.1,t[1]); /* 右桌椅子避開樓梯 */
      CY("cream",t[0]-0.3,1.0,t[1]+0.15,0.17,0.13,0.05,12);
      CY("brass",t[0]+0.35,1.04,t[1]-0.2,0.07,0.06,0.13,8);});
    shelf(-w/2+0.75,-0.2,3.8,false);   /* 右牆讓給上閣樓樓梯 */
  }else if(type==="inn"){
    counter(-w*0.22,back,w*0.5);
    var fx=-w/2+0.85;                   /* 壁爐移左牆前段，右牆讓給樓梯 */
    B("stoneTile",fx,1.25,2.3,1.1,2.5,2.6);                /* fireplace 石磚 */
    B("black",fx+0.57,0.72,2.3,0.1,1.15,1.5,{nouv:1});
    if(kernel.registerFlame){var fp2=L(fx+0.72,2.3);kernel.registerFlame(fp2[0],0.28,fp2[1],0.72);} /* fix29 壁爐火焰 */
    B("darkWood",fx,2.62,2.3,1.3,0.16,2.9);S(fx,2.3,1.2,2.7,2.6);
    table(-w*0.24,0.9,0.85);stool(-w*0.24-1.1,0.9);stool(-w*0.24+1.1,0.9);
    table(w*0.08,1.3,0.78);stool(w*0.08,2.35);stool(w*0.08-1.05,1.3);
    bed(w*0.22,back+0.35,true,"red");bed(-w/2+1.0,-0.9,false,"canvas"); /* 右床避樓梯 */
  }else if(type==="bath"){
    B("stoneTile",0,0.55,-0.2,w*0.66,1.1,d*0.5);                 /* big tub 石磚（fix29b 東移，更衣區加寬） */
    B("crystal",0,1.08,-0.2,w*0.58,0.1,d*0.42,{nouv:1});
    B("darkWood",0,1.16,-0.2+d*0.25,w*0.7,0.12,0.3);
    S(0,-0.2,w*0.68,d*0.52,1.25);
    [[-0.5,d/2-0.8],[1.9,d/2-0.8]].forEach(function(t){   /* 右前角讓給樓梯口 */
      B("wood",t[0],0.45,t[1],2.2,0.14,0.55);
      [-0.9,0.9].forEach(function(o){B("darkWood",t[0]+o,0.2,t[1],0.14,0.4,0.5);});
      B("cream",t[0]-0.5,0.6,t[1],0.7,0.16,0.42,{nouv:1});S(t[0],t[1],2.3,0.65,0.6);
      var p=L(t[0],t[1]);if(kernel.addFurniture)kernel.addFurniture("chair",p[0],0,p[1],ry,"浴場長椅",{seatY:0.55});});
    CY("wood",-w/2+0.95,0.32,back,0.34,0.28,0.64,12);
    CY("wood",w/2-0.95,0.32,back,0.34,0.28,0.64,12);
    B("canvas",w*0.3,1.7,back-0.35,2.4,2.6,0.08);                 /* screen */
    B("red",w*0.3,2.2,back-0.3,0.5,0.14,0.05,{nouv:1});
    B("red",w*0.3,2.2,back-0.3,0.14,0.5,0.05,{nouv:1});
  }else if(type==="barracks"){
    [-w*0.32,0,w*0.32].forEach(function(lx,i){                    /* bunks */
      bed(lx,back+0.4,true,i%2?"canvas":"red");
      B("cream",lx,1.78,back+0.4,2.18,0.2,1.03);
      B(i%2?"red":"canvas",lx+0.32,1.92,back+0.4,1.5,0.12,0.99);
      [-1.08,1.08].forEach(function(o){B("darkWood",lx+o,1.05,back+0.4,0.12,2.1,1.1);});});
    B("darkWood",0,0.78,0.7,3.4,0.14,1.5);                        /* map table */
    [-1.5,1.5].forEach(function(o){B("darkWood",o,0.38,0.7,0.16,0.76,1.3);});
    B("cream",0,0.88,0.7,2.7,0.04,1.15,{nouv:1});
    B("red",-0.5,0.92,0.55,0.5,0.05,0.12,{nouv:1});S(0,0.7,3.5,1.6,0.95);
    var mp=L(0,0.7);if(kernel.addFurniture)kernel.addFurniture("item",mp[0],0,mp[1],ry,"兵營地圖桌物品",
      {desc:"地圖桌上是峽谷巡邏路線與值勤表。"});
    shelf(-w/2+0.75,-1.5,3.6,false);   /* 左牆後段；中段留機關門通道 */
    B("darkWood",-w/2+0.7,1.15,2.6,0.35,2.3,2.2);                /* weapon rack（機關門旁） */
    for(var i=0;i<4;i++){var lz=-0.78+i*0.52;
      B("silver",-w/2+0.95,1.2,2.6+lz,0.07,1.75,0.17,{nouv:1});
      B("brass",-w/2+0.95,2.1,2.6+lz,0.1,0.09,0.42);}
    S(-w/2+0.7,2.6,0.7,2.3,2.4);
    [[-2.2,2.2],[2.2,2.2]].forEach(function(t){B("darkSteel",t[0],0.42,t[1],1.5,0.84,0.8);S(t[0],t[1],1.6,0.9,0.95);});
  }else if(type==="apartment"){
    bed(-w*0.3,back+0.4,true,"canvas");bed(w*0.2,back+0.4,true,"red"); /* 右床避樓梯 */
    shelf(-w/2+0.75,0.2,3.8,false);
    B("wood",w*0.08,0.78,0.9,2.2,0.12,1.0);                       /* desk（避開右牆樓梯） */
    [-0.95,0.95].forEach(function(o){B("darkWood",w*0.08+o,0.38,0.9,0.14,0.76,0.9);});
    B("cream",w*0.08-0.4,0.88,0.9,0.7,0.05,0.5,{nouv:1});S(w*0.08,0.9,2.3,1.1,0.9);
    table(-w*0.18,1.2,0.72);stool(-w*0.18-1.0,1.2);stool(-w*0.18+1.0,1.2);
  }else{ /* shop / generic */
    counter(w*0.08,back,w*0.58);
    shelf(-w/2+0.75,-0.3,3.6,false);   /* 右牆讓給上閣樓樓梯 */
    table(-w*0.05,1.0,0.7);stool(-w*0.05-0.95,1.0);
    [[-w*0.38,1.9],[-w*0.38,0.65]].forEach(function(t){
      var p=L(t[0],t[1]);kernel.crate(p[0],p[1],0.95,ry+0.15);});
    /* 展示台兩座（間距拉開、避門口動線與樓梯） */
    [[w*0.26,0.7],[w*0.02,2.3]].forEach(function(t){
      B("darkWood",t[0],0.5,t[1],1.7,1.0,0.85);B("cream",t[0],1.04,t[1],1.55,0.08,0.72,{nouv:1});
      B("steel",t[0]-0.4,1.22,t[1],0.5,0.28,0.4);B("crystal",t[0]+0.42,1.24,t[1],0.34,0.32,0.34,{nouv:1});
      S(t[0],t[1],1.8,0.95,1.1);
      var p2=L(t[0],t[1]);if(kernel.addFurniture)kernel.addFurniture("item",p2[0],0,p2[1],ry,"展示台商品",
        {desc:"展示台上是當季裝備，標價牌寫得清清楚楚。"});});
    var bp=L(w*0.3,back+1.7);kernel.barrel(bp[0],bp[1]);
  }
}

/* 可進入建築（擴充）：空心牆體＋門洞＋可開關門＋室內。外觀 trim/招牌/雨棚沿用原設計 */
function house(x,z,w,d,h,ry,opt){
  opt=opt||{};
  var c=Math.cos(ry),s=Math.sin(ry);
  function L(lx,lz){return [x+lx*c+lz*s, z-lx*s+lz*c]}
  var p;
  var dx=opt.doorX!==undefined?opt.doorX:-w*0.26;
  var wallMat=opt.steel?"steel":"plaster";
  /* wall segments: [lx,lz,len,alongX]；前牆留門洞，門上楣牆補滿 */
  function wallSeg(lx,lz,len,alongX,y0,y1,mat){
    p=L(lx,lz);
    kernel.box(mat,p[0],(y0+y1)/2,p[1],alongX?len:0.36,y1-y0,alongX?0.36:len,{ry:ry});
  }
  function wallCol(lx,lz,len,alongX,y0,y1){
    p=L(lx,lz);kernel.solid(p[0],p[1],alongX?len:0.5,alongX?0.5:len,y0||0,y1||(h+0.4),ry);
  }
  var fz=d/2-0.18,bz=-d/2+0.18,sx=w/2-0.18;
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(opt.name||"建築"); /* fix29 外殼分桶透視 */
  var segs=[
    [(-w/2+dx-0.95)/2,fz,(dx-0.95)-(-w/2),true],
    [(dx+0.95+w/2)/2,fz,w/2-(dx+0.95),true],
    [0,bz,w,true],[sx,0,d-0.36,false]];
  if(opt.secretAt!==undefined){ /* 機關門：左牆留洞，面板由擴充系統滑動 */
    var sa=opt.secretAt,half=(d-0.36)/2;
    segs.push([-sx,(-half+sa-0.72)/2,(sa-0.72)-(-half),false]);
    segs.push([-sx,(sa+0.72+half)/2,half-(sa+0.72),false]);
  }else segs.push([-sx,0,d-0.36,false]);
  segs.forEach(function(sg){
    if(sg[2]<=0.05)return;
    wallSeg(sg[0],sg[1],sg[2],sg[3],0,h*0.44,"stone");
    wallSeg(sg[0],sg[1],sg[2],sg[3],h*0.44,h,wallMat);
    wallCol(sg[0],sg[1],sg[2],sg[3]);
  });
  wallSeg(dx,fz,1.9,true,3.05,h,wallMat);                        /* lintel over door */
  wallCol(dx,fz,1.9,true,3.05,h+0.4);
  /* perimeter skirt + trim bands (split at door) */
  [[0,bz-0.12,w+0.3,true],[-sx-0.12,0,d+0.3,false],[sx+0.12,0,d+0.3,false]].forEach(function(sg){
    p=L(sg[0],sg[1]);kernel.box("darkSteel",p[0],0.4,p[1],sg[3]?sg[2]:0.34,0.8,sg[3]?0.34:sg[2],{ry:ry});});
  segs.slice(0,2).forEach(function(sg){
    p=L(sg[0],fz+0.12);kernel.box("darkSteel",p[0],0.4,p[1],sg[2]+0.2,0.8,0.34,{ry:ry});
    p=L(sg[0],fz+0.05);kernel.box("darkWood",p[0],h*0.45,p[1],sg[2],0.24,0.46,{ry:ry});});
  p=L(0,bz-0.05);kernel.box("darkWood",p[0],h*0.45,p[1],w,0.24,0.46,{ry:ry});
  [-sx-0.05,sx+0.05].forEach(function(lx){
    p=L(lx,0);kernel.box("darkWood",p[0],h*0.45,p[1],0.46,0.24,d,{ry:ry});});
  kernel.box("darkWood",x,h+0.02,z,w+0.2,0.26,d+0.2,{ry:ry});     /* ceiling slab */
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  /* interior floor / rug / beams / hanging lamps / back-wall banner */
  p=L(0,0);kernel.box("wood",p[0],0.07,p[1],w-0.5,0.14,d-0.5,{ry:ry});
  var deckW=Math.abs(s)>0.7?d-0.5:w-0.5,deckD=Math.abs(s)>0.7?w-0.5:d-0.5;
  kernel.deck(x,z,deckW,deckD,0.14);
  p=L(w*0.08,0.5);kernel.box("red",p[0],0.16,p[1],w*0.5,0.045,d*0.42,{ry:ry,nouv:1});
  [-w*0.3,0,w*0.3].forEach(function(lx){
    p=L(lx,0);kernel.box("darkWood",p[0],h-0.32,p[1],0.26,0.34,d-0.5,{ry:ry});});
  [-w*0.22,w*0.22].forEach(function(lx){
    p=L(lx,0);kernel.cyl("darkSteel",p[0],h-0.85,p[1],0.03,0.03,1.1,6);
    kernel.sph("lampGlow",p[0],h-1.55,p[1],0.21,{sy:1.25});});
  /* 後牆旗幟掛在閣樓上方，不穿閣樓地板 */
  var banH=Math.min(2.3,h-4.15),banY=3.72+banH/2;
  p=L(w*0.18,bz+0.24);kernel.box("red",p[0],banY,p[1],1.7,banH,0.07,{ry:ry,nouv:1});
  p=L(w*0.18,bz+0.3);kernel.box("cream",p[0],banY+0.08,p[1],0.34,banH*0.6,0.05,{ry:ry,nouv:1});
  p=L(w*0.18,bz+0.3);kernel.box("cream",p[0],banY+banH*0.22,p[1],1.0,0.34,0.05,{ry:ry,nouv:1});
  furnish(opt,L,w,d,h,ry,dx);
  /* ===== 二樓閣樓 + 實體樓梯（Jimmy 2026-12-15：可上樓建築要有樓梯）=====
     樓梯沿右牆由前（門側）向後爬升，閣樓占後半部；欄杆防跌落/頭穿地板。
     surfaces 為世界軸對齊矩形：依 ry 把本地 ramp 轉成世界 axis/h0/h1。 */
  (function(){
    var LY=3.56;                                   /* 閣樓地板面高 */
    var sx=w/2-1.05,sw=1.35;                       /* 樓梯中心/寬（本地 lx） */
    var lzB=d/2-1.55,lzT=-d/2+1.55;                /* 梯底/梯頂本地 lz */
    function LB(mat,lx,y,lz,bw,bh,bd){var q=L(lx,lz);kernel.box(mat,q[0],y,q[1],bw,bh,bd,{ry:ry});}
    function LS(lx,lz,bw,bd,y0,y1){var q=L(lx,lz);
      if(Math.abs(s)>0.7){var t=bw;bw=bd;bd=t;}
      kernel.solid(q[0],q[1],bw,bd,y0,y1);}
    function LD(lx,lz,bw,bd,hh){var q=L(lx,lz);
      if(Math.abs(s)>0.7){var t=bw;bw=bd;bd=t;}
      kernel.deck(q[0],q[1],bw,bd,hh);}
    /* 閣樓地板：主區（左+中）+ 梯側平台（後段），梯井上方留空 */
    var loftFront=d/2-2.3,loftBack=-d/2+0.25; /* fix29 二樓擴大：近完整樓面（前留挑空看門廳） */
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(opt.name||"建築"); /* 樓板/欄杆透視 */
    var mainCx=(-w/2+0.25+(w/2-1.5))/2,mainW=(w/2-1.5)-(-w/2+0.25);
    LB("wood",mainCx,LY-0.09,(loftFront+loftBack)/2,mainW,0.18,loftFront-loftBack);
    LD(mainCx,(loftFront+loftBack)/2,mainW,loftFront-loftBack,LY);
    LB("darkWood",mainCx,LY-0.24,loftFront-0.06,mainW,0.3,0.16);      /* 前緣樑 */
    var landBack=loftBack,landFront=lzT+0.25;
    LB("wood",sx,LY-0.09,(landFront+landBack)/2,1.3,0.18,landFront-landBack);
    LD(sx,(landFront+landBack)/2,1.3,landFront-landBack,LY);
    /* 牆邊托樑（不用落地柱，避免撞家具/浴池/床） */
    LB("darkWood",-w/2+0.32,LY-0.26,(loftFront+loftBack)/2,0.18,0.3,loftFront-loftBack);
    LB("darkWood",mainCx,LY-0.26,loftBack+0.08,mainW,0.3,0.18);
    /* 樓梯踏階 + ramp surface */
    var steps=13;
    for(var i=0;i<steps;i++){var t=i/(steps-1);
      var lz=lzB+(lzT-lzB)*t,hh=0.14+(LY-0.14)*t;
      LB(i%2?"darkWood":"wood",sx,hh-0.08,lz,sw,0.16,(lzB-lzT)/steps+0.1);
      if(i%4===2){var q2=L(sx+sw/2-0.12,lz);
        kernel.cyl("darkWood",q2[0],hh/2,q2[1],0.07,0.09,hh,8);}}
    var a=L(sx,lzB),b=L(sx,lzT);
    if(Math.abs(s)>0.7)kernel.surfaces.push({x1:Math.min(a[0],b[0])-0.3,x2:Math.max(a[0],b[0])+0.3,
      z1:Math.min(a[1],b[1])-sw/2,z2:Math.max(a[1],b[1])+sw/2,axis:"x",
      h0:a[0]<b[0]?0.14:LY,h1:a[0]<b[0]?LY:0.14});
    else kernel.surfaces.push({x1:Math.min(a[0],b[0])-sw/2,x2:Math.max(a[0],b[0])+sw/2,
      z1:Math.min(a[1],b[1])-0.3,z2:Math.max(a[1],b[1])+0.3,axis:"z",
      h0:a[1]<b[1]?0.14:LY,h1:a[1]<b[1]?LY:0.14});
    /* 欄杆：閣樓前緣 + 梯井側（平台入口留缺口）+ 樓梯開放側分段 */
    function rail(lx,lz,len,alongX,yBase){
      LB("darkWood",lx,yBase+0.92,lz,alongX?len:0.09,0.09,alongX?0.09:len);
      var n=Math.max(2,Math.round(len/0.55));
      for(var j=0;j<=n;j++){var tt=-len/2+len*j/n;
        LB("darkWood",lx+(alongX?tt:0),yBase+0.46,lz+(alongX?0:tt),0.07,0.92,0.07);}
      LS(lx,lz,alongX?len:0.2,alongX?0.2:len,yBase,yBase+0.98);
    }
    rail(mainCx,loftFront+0.08,mainW-0.2,true,LY);
    rail(w/2-1.5,(loftFront+landFront)/2,loftFront-landFront,false,LY);
    for(var k=1;k<5;k++){var t0=k/5,t1=(k+1)/5;   /* 梯底留入口缺口 */
      var lz0=lzB+(lzT-lzB)*t0,lz1=lzB+(lzT-lzB)*t1;
      if(lz1<landFront+0.55)continue;              /* 梯頂轉入平台處不擋 */
      var hMid=0.14+(LY-0.14)*(t0+t1)/2;
      LB("darkWood",w/2-1.58,hMid+0.88,(lz0+lz1)/2,0.08,0.08,Math.abs(lz1-lz0)+0.06);
      LB("darkWood",w/2-1.58,hMid+0.44,lz0,0.07,0.9,0.07);
      LS(w/2-1.58,(lz0+lz1)/2,0.12,Math.abs(lz1-lz0),hMid-0.15,hMid+0.95);}
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    /* fix29 二樓隔間：左臥室 / 右書房，隔牆留後段門洞（樓梯上來先進書房） */
    (function(){
      var px2=0.2,gapZ=loftBack+1.55;
      [[(loftBack+gapZ-0.55)/2,(gapZ-0.55)-loftBack],[(gapZ+0.55+loftFront)/2,loftFront-(gapZ+0.55)]].forEach(function(sg){
        if(sg[1]<=0.1)return;
        LB("plaster",px2,LY+1.3,sg[0],0.16,2.6,sg[1]);
        LB("darkWood",px2,LY+2.68,sg[0],0.22,0.16,sg[1]);
        LS(px2,sg[0],0.24,sg[1],LY,LY+2.6);});
      LB("darkWood",px2,LY+2.68,gapZ,0.22,0.16,1.3); /* 門洞楣 */
      /* 臥室衣櫃（左牆）+ 書房書架（隔牆右側，避開門洞） */
      LB("cabinetWood",-w/2+0.62,LY+1.05,loftFront-1.1,0.55,2.1,1.9);
      LS(-w/2+0.62,loftFront-1.1,0.65,2.0,LY,LY+2.15);
      var wp=L(-w/2+0.62,loftFront-1.1);
      if(kernel.addFurniture)kernel.addFurniture("cabinet",wp[0],LY,wp[1],ry,"二樓衣櫃",
        {desc:"衣櫃裡掛著換洗衣物與一件備用斗篷。"});
      LB("cabinetWood",px2+0.42,LY+1.0,loftFront-1.15,0.5,2.0,2.0);
      LS(px2+0.42,loftFront-1.15,0.6,2.1,LY,LY+2.05);
      var sp2=L(px2+0.42,loftFront-1.15);
      if(kernel.addFurniture)kernel.addFurniture("cabinet",sp2[0],LY,sp2[1],ry,"二樓書架",
        {desc:"書架上是樓層攻略筆記與舊地圖，邊角都翻捲了。"});
    })();
    /* 閣樓佈置：床、書桌、書架、地毯、吊燈（碰撞只在閣樓高度） */
    var bedX=-w/2+1.55;
    LB("darkWood",bedX,LY+0.22,loftBack+0.85,2.3,0.44,1.15);
    LB("cream",bedX,LY+0.52,loftBack+0.85,2.18,0.2,1.03);
    LB("red",bedX+0.32,LY+0.66,loftBack+0.85,1.5,0.12,0.99);
    LB("cream",bedX-0.85,LY+0.68,loftBack+0.85,0.5,0.16,0.7);
    LS(bedX,loftBack+0.85,2.3,1.15,LY,LY+0.85);
    if(kernel.addFurniture){var bp=L(bedX,loftBack+0.85);
      kernel.addFurniture("bed",bp[0],LY,bp[1],ry+Math.PI/2,"閣樓床",{topY:LY+0.72});
      var dp=L(1.9,loftBack+0.75);
      kernel.addFurniture("item",dp[0],LY,dp[1],ry,"書桌物品",
        {desc:"桌上有寫到一半的信與地圖草稿，墨跡還沒乾。"});
      var sp=L(1.9,loftBack+1.95);
      kernel.addFurniture("chair",sp[0],LY,sp[1],ry,"閣樓椅子",{seatY:0.5});}
    LB("wood",1.9,LY+0.46,loftBack+1.95,0.52,0.09,0.52); /* 書房椅 */
    LB("darkWood",1.9,LY+0.22,loftBack+1.95,0.12,0.44,0.12);
    LB("wood",1.9,LY+0.74,loftBack+0.75,2.0,0.12,0.95);
    [1.05,2.75].forEach(function(lx){LB("darkWood",lx,LY+0.37,loftBack+0.75,0.14,0.74,0.85);});
    LB("cream",1.6,LY+0.84,loftBack+0.75,0.7,0.05,0.5);
    LS(1.9,loftBack+0.75,2.1,1.05,LY,LY+0.9);
    LB("red",mainCx,LY+0.03,(loftFront+loftBack)/2+0.3,mainW*0.55,0.045,1.7);
    var q3=L(mainCx,(loftFront+loftBack)/2);
    kernel.sph("lampGlow",q3[0],LY+2.15,q3[1],0.19,{sy:1.25});
    kernel.cyl("darkSteel",q3[0],LY+2.75,q3[1],0.025,0.025,1.05,6);
    /* 食堂煙囪穿閣樓處加收邊（穿樓板是正常構造，不裸穿） */
    if(opt.interior==="diner")LB("darkSteel",-w/2+1.15,LY+0.02,back0(d),0.72,0.22,0.72);
    function back0(dd){return -dd/2+0.7;}
  })();
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(opt.name||"建築");
  /* timber frame on the front (skip door opening) */
  var tfz=d/2+0.02;
  for(var i=0;i<=4;i++){var lx=-w/2+0.3+i*(w-0.6)/4;
    if(Math.abs(lx-dx)<1.0)continue;p=L(lx,tfz);
    kernel.box("darkWood",p[0],h*0.72,p[1],0.18,h*0.56,0.1,{ry:ry});}
  [-1,1].forEach(function(q){p=L(q*(w/2-1.0),tfz);
    kernel.box("darkWood",p[0],h*0.72,p[1],0.15,h*0.62,0.09,{ry:ry,rz:q*0.6});});
  kernel.put("roof",kernel.prismGeo(w+1.1,opt.roofH||2.6,d+1.2),x,h+0.14,z,{ry:ry});
  kernel.cyl("trim",x,h+0.14+(opt.roofH||2.6)+0.06,z,0.12,0.12,w+1.1,8,{rz:Math.PI/2,ry:ry}); /* 稜線鑲邊 #8FA4BC */
  p=L(w*0.28,0);
  kernel.box("stone",p[0],h+1.6,p[1],0.85,3.2,0.85,{ry:ry});
  kernel.box("darkSteel",p[0],h+3.3,p[1],1.1,0.3,1.1,{ry:ry});
  /* 二級細節（Gemini）：前立面角扶壁（階梯石墩＋trim 帽＋雪帽）、屋脊/屋簷雪積、簷下冰柱。
     全部進 merged buckets，不增加 draw call（trim/ice 各多一個合併桶）；扶壁加碰撞防穿模。 */
  [-1,1].forEach(function(sd){
    var bp=L(sd*(w/2-0.35),d/2+0.16);
    kernel.box("stone",bp[0],h*0.31,bp[1],0.72,h*0.62,0.58,{ry:ry});
    kernel.box("stone",bp[0],h*0.76,bp[1],0.58,h*0.3,0.44,{ry:ry});
    kernel.box("trim",bp[0],h*0.93,bp[1],0.8,0.16,0.66,{ry:ry});
    kernel.box("snow",bp[0],h*0.93+0.14,bp[1],0.84,0.12,0.7,{ry:ry});
    kernel.solid(bp[0],bp[1],0.8,0.66,0,h*0.95,ry);});
  kernel.box("snow",x,h+0.16+(opt.roofH||2.6),z,w+0.7,0.16,0.85,{ry:ry}); /* ridge snow */
  [-1,1].forEach(function(sd){var ep=L(0,sd*(d/2+0.42));
    kernel.box("snow",ep[0],h+0.2,ep[1],w+1.0,0.13,0.55,{ry:ry});});    /* eave snow */
  for(var ii=0,lx2=-w/2+0.45;lx2<w/2-0.2;lx2+=1.15,ii++){
    if(Math.abs(lx2-dx)<0.95)continue;                                  /* 門口上方不掛冰柱 */
    var ip=L(lx2,d/2+0.55),ih=0.45+(ii*37%3)*0.15;                      /* 確定性長度 */
    kernel.cone("ice",ip[0],h+0.14-ih/2,ip[1],0.07,ih,6,{rx:Math.PI});}
  /* door jambs + swinging door (registered for expansion door system) */
  [-1.03,1.03].forEach(function(o){p=L(dx+o,d/2+0.05);
    kernel.box("stone",p[0],1.6,p[1],0.34,3.2,0.42,{ry:ry});});
  p=L(dx,d/2+0.05);kernel.box("stone",p[0],3.28,p[1],2.4,0.42,0.42,{ry:ry});
  var hinge=L(dx-0.88,d/2-0.05);
  var pivot=new kernel.THREE.Group();pivot.position.set(hinge[0],0,hinge[1]);pivot.rotation.y=ry;
  var dm=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.76,2.98,0.13),
    kernel.std({map:kernel.texDoor,roughness:.7}));
  dm.position.set(0.88,1.56,0);dm.castShadow=true;dm.receiveShadow=true;pivot.add(dm);
  var knob=new kernel.THREE.Mesh(new kernel.THREE.SphereGeometry(0.075,10,8),kernel.MAT.brass);
  knob.position.set(1.58,1.5,0.13);pivot.add(knob);
  var band=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.76,0.16,0.17),kernel.MAT.darkSteel);
  band.position.set(0.88,2.55,0);pivot.add(band);
  var band2=band.clone();band2.position.y=0.6;band2.position.x=0.88;pivot.add(band2);
  kernel.scene.add(pivot);
  kernel.put("darkSteel",kernel.prismGeo(2.1,0.65,0.85),L(dx,d/2+0.2)[0],3.55,L(dx,d/2+0.2)[1],{ry:ry});
  var lp=L(dx+1.25,d/2+0.45);
  kernel.sph("lampGlow",lp[0],2.9,lp[1],0.17,{sy:1.35,seg:10}); /* 統一球形燈罩 */
  kernel.cone("darkSteel",lp[0],3.28,lp[1],0.32,0.3,4,{ry:Math.PI/4});
  var doorC=L(dx,d/2-0.05);
  var doorCol=kernel.solid(doorC[0],doorC[1],1.9,0.44,0,3.05,ry);
  kernel.xDoors=kernel.xDoors||[];
  kernel.xDoors.push({kind:"swing",pivot:pivot,baseRy:ry,x:doorC[0],z:doorC[1],y:0,
    open:0,target:0,col:doorCol,name:opt.name||"建築",swing:2.75});
  kernel.xInteriors=kernel.xInteriors||[];
  kernel.xInteriors.push({name:opt.name||"建築",x:x,z:z,w:deckW,d:deckD,h:h,doorX:doorC[0],doorZ:doorC[1],
    floors:2,ry:ry,loftY:3.56,hw:w,hd:d});
  if(opt.secretAt!==undefined){
    var sc=L(-sx,opt.secretAt);
    wallSeg(-sx,opt.secretAt,1.44,false,2.6,h,wallMat);
    wallCol(-sx,opt.secretAt,1.44,false,2.6,h+0.4);
    var panel=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.16,2.6,1.44),
      kernel.std({map:kernel.texWood,color:0x8a7a68,roughness:.85}));
    panel.position.set(sc[0],1.3,sc[1]);panel.rotation.y=ry;panel.castShadow=true;
    kernel.scene.add(panel);
    var scol=kernel.solid(sc[0],sc[1],0.5,1.5,0,2.6,ry);
    kernel.xSecretDoor={panel:panel,col:scol,x:sc[0],z:sc[1],ry:ry,open:0,target:0,
      closedX:sc[0],closedZ:sc[1]};
  }
  /* windows */
  var n=Math.max(2,Math.round(w/3));
  for(var k=0;k<n;k++){var wx=-w/2+(k+0.5)*w/n;
    var wp=L(wx,d/2+0.06);
    kernel.windowUnit(wp[0],h*0.74,wp[1],ry,0.92,1.45,(k+(opt.lit||0))%2===0);
    if(Math.abs(wx-dx)>1.9){var wp2=L(wx,d/2+0.08);
      kernel.windowUnit(wp2[0],1.9,wp2[1],ry,opt.shop?1.5:0.9,opt.shop?1.5:1.3,k%2===1);}}
  if(opt.shop){ /* striped awning + counter */
    var ap=L(w*0.16,d/2+1.0);
    var awnTex=kernel.makeTex(256,128,function(g,ww,hh){
      for(var i=0;i<8;i++){g.fillStyle=i%2?(opt.awn||"#b8252a"):"#e6ddc9";g.fillRect(i*ww/8,0,ww/8,hh);}
      kernel.stains(g,ww,hh,8,"rgba(60,50,40,1)",0.2);
      g.fillStyle="rgba(0,0,0,.18)";g.fillRect(0,hh-16,ww,16);
    },false);
    var awn=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(w*0.58,0.09,2.2),kernel.std({map:awnTex,roughness:.92}));
    awn.position.set(ap[0],3.35,ap[1]);awn.rotation.y=ry;awn.rotateX(0.38);
    awn.castShadow=true;kernel.scene.add(awn);
    awn.userData.fadeShell=opt.name||"建築";(kernel.fadeShellMeshes=kernel.fadeShellMeshes||[]).push(awn);
    [-1,1].forEach(function(q){var pp=L(w*0.16+q*w*0.27,d/2+1.95);
      kernel.cyl("darkWood",pp[0],1.45,pp[1],0.06,0.06,2.9,8);kernel.solid(pp[0],pp[1],0.3,0.3,0,3);});
    var cp=L(w*0.16,d/2+1.15);
    kernel.box("wood",cp[0],0.55,cp[1],w*0.52,1.1,0.9,{ry:ry});
    kernel.box("darkWood",cp[0],1.16,cp[1],w*0.56,0.12,1.05,{ry:ry});
    kernel.solid(cp[0],cp[1],Math.abs(Math.cos(ry))>0.7?w*0.56:1.1,Math.abs(Math.cos(ry))>0.7?1.1:w*0.56,0,1.3);
  }
  if(opt.sign){
    var sp=L(opt.signX||0,d/2+0.34);
    var sm=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(opt.signW||4.6,(opt.signW||4.6)*0.31),
      kernel.std({map:kernel.signTex(opt.sign,opt.sub),roughness:.55,metalness:.2}));
    sm.position.set(sp[0],opt.signY||(h*0.45+0.75),sp[1]);sm.rotation.y=ry;kernel.scene.add(sm);
    sm.userData.fadeShell=opt.name||"建築"; /* fix29 招牌跟著外殼淡出，不擋室內視野 */
    (kernel.fadeShellMeshes=kernel.fadeShellMeshes||[]).push(sm);
    var sb=L(opt.signX||0,d/2+0.24);
    kernel.box("darkSteel",sb[0],(opt.signY||(h*0.45+0.75)),sb[1],(opt.signW||4.6)+0.2,(opt.signW||4.6)*0.31+0.2,0.08,{ry:ry});
  }
  if(opt.banner){var bp=L(w/2-0.9,d/2+0.5);kernel.bannerPole(bp[0],h-0.3,bp[1],ry,opt.banner,0.85);}
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  return L;
}


function cart(x,z,ry,loaded){
  var g=new kernel.THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;kernel.scene.add(g);
  function M(geo,mat,px,py,pz,o){var m=new kernel.THREE.Mesh(geo,mat);m.position.set(px,py,pz);
    if(o)m.rotation.set(o[0]||0,o[1]||0,o[2]||0);m.castShadow=true;m.receiveShadow=true;g.add(m);return m}
  M(new kernel.THREE.BoxGeometry(3.4,0.18,1.9),kernel.MAT.wood,0,1.05,0);
  [-1,1].forEach(function(s){
    M(new kernel.THREE.BoxGeometry(3.4,0.85,0.12),kernel.MAT.wood,0,1.55,s*0.95);
    for(var i=0;i<6;i++)M(new kernel.THREE.BoxGeometry(0.12,0.95,0.16),kernel.MAT.darkWood,-1.5+i*0.6,1.58,s*0.97);
    var wheel=new kernel.THREE.Group();wheel.position.set(-0.3,0.85,s*1.08);g.add(wheel);
    var rimM=new kernel.THREE.Mesh(new kernel.THREE.TorusGeometry(0.82,0.09,8,26),kernel.MAT.darkWood);
    rimM.castShadow=true;wheel.add(rimM);
    var tyre=new kernel.THREE.Mesh(new kernel.THREE.TorusGeometry(0.88,0.045,8,26),kernel.MAT.darkSteel);wheel.add(tyre);
    for(var k=0;k<7;k++){var a=k/7*6.283;
      var sp=new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.045,0.045,1.56,6),kernel.MAT.wood);
      sp.rotation.z=a;wheel.add(sp);}
    var hub=new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.2,0.2,0.24,12),kernel.MAT.darkSteel);
    hub.rotation.x=Math.PI/2;wheel.add(hub);
    M(new kernel.THREE.CylinderGeometry(0.06,0.06,2.6,8),kernel.MAT.darkWood,2.6,0.92,s*0.62,[0,0,Math.PI/2-0.1]);
  });
  M(new kernel.THREE.BoxGeometry(0.12,0.85,1.9),kernel.MAT.wood,-1.7,1.55,0);
  M(new kernel.THREE.BoxGeometry(0.12,0.6,1.9),kernel.MAT.wood,1.7,1.42,0);
  M(new kernel.THREE.CylinderGeometry(0.07,0.07,2.3,8),kernel.MAT.darkSteel,-0.3,0.85,0,[Math.PI/2,0,0]);
  if(loaded){
    [[-1.05,1.65,-0.42,1.05],[-1.05,1.65,0.48,0.95],[0.05,1.6,-0.4,0.95],[0.1,1.62,0.5,1.0],[-0.5,2.55,0.05,0.9]].forEach(function(p){
      var c=M(new kernel.THREE.RoundedBoxGeometry(p[3],p[3]*0.9,p[3]*0.9,2,0.05),kernel.MAT.wood,p[0],p[1],p[2],[0,kernel.rr(-.14,.14),0]);
      M(new kernel.THREE.BoxGeometry(p[3]+0.04,0.1,p[3]*0.9+0.04),kernel.MAT.darkWood,p[0],p[1]+p[3]*0.28,p[2]);});
    var tarp=M(new kernel.THREE.SphereGeometry(1.15,16,10,0,6.3,0,1.25),kernel.MAT.canvas,1.05,1.35,0);
    tarp.scale.set(0.85,0.72,0.85);
    var pole=M(new kernel.THREE.CylinderGeometry(0.04,0.04,2.6,8),kernel.MAT.darkWood,-1.75,2.6,-0.85);
  }
  kernel.solid(x,z,Math.abs(Math.cos(ry))>0.7?4.4:2.6,Math.abs(Math.cos(ry))>0.7?2.6:4.4,0,2.2);
  kernel.mergeStatic(g);
  return g;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* south avenue: outfitters for three climates
   2026-12-27 室內擴大：南街五棟 w+1~1.2/d+1/h+0.6（巷寬仍 >=1m、後牆距城牆 >=1.1m，
   門位/NPC 路徑/食堂互動點仍在門寬與室內範圍內）；西北公寓/浴場 w+1/d+1；
   兵營只加深 d+1（w 受北牆密室限制不加）；閣樓前緣由 -0.55 擴至 0.25。 */
house(-34,28.5,13.2,11.5,9.0,Math.PI,{name:"雪原裝備店",interior:"shop",shop:true,sign:"雪原裝備",sub:"西山 · 防寒 · 水晶",awn:"#2c4a6a",banner:kernel.texBannerKoB});

house(-19.5,29,12,11,10.0,Math.PI,{name:"結晶與藥水店",interior:"shop",shop:true,sign:"結晶與藥水",sub:"回復 · 解毒 · 轉移",awn:"#2e5a44"});

house(-6,28.5,13,11.5,8.6,Math.PI,{name:"鐵砧食堂",interior:"diner",shop:true,sign:"鐵砧食堂",sub:"攻略組的早餐",awn:"#b8252a",lit:1});

house(8,29,12,11,10.6,Math.PI,{name:"鋼鐵旅店",interior:"inn",sign:"鋼鐵旅店",sub:"長租 · 浴場 · 情報",banner:kernel.texBannerRed});

house(20.5,28.5,11,11.5,9.2,Math.PI,{name:"峽谷補給店",interior:"shop",shop:true,sign:"峽谷補給",sub:"水袋 · 乾糧 · 繩索",awn:"#8a6a2e"});

/* north-west life quarter + forge lane */
/* fix29b 大幅擴建：公寓 11x12.5→14x15（+53%）、浴場 10.5x11.5→13.5x14（+57%）、
   兵營 10.4x12.5→13.9x13 東擴（北牆密室/南訓練場限制，+39% 地面+閣樓多區）；
   doorX 釘住門位，NPC 進門路徑不破壞。 */
house(-37,-24.5,15,14,10.4,Math.PI/2,{name:"圈內公寓",interior:"apartment",doorX:-3.25,sign:"圈內公寓",sub:"生活玩家長租"});

house(-37,-9.5,14,13.5,9.4,Math.PI/2,{name:"浴場",interior:"bath",shop:true,doorX:-3.0,sign:"浴場",sub:"雪原回來先泡湯",awn:"#3a5a6e"});

house(39.45,-26.75,13,13.9,10.8,-Math.PI/2,{name:"兵營",interior:"barracks",secretAt:1,doorX:-3.35,sign:"兵營",sub:"血盟騎士團 · 前鋒隊",steel:true,banner:kernel.texBannerKoB});


/* forge: open smithy with furnace */


(function(){
  var x=-31,z=17;
  /* fix29b 再擴建：15.6x9.6→19.0x12.2（+55%，前牆北移至 z=10.6、側牆外推至 ±9.6），
     鐵砧/武器架/任務座標不動；正門北移，NPC 路徑同步（npc-schedule）。 */
  if(kernel.setBucketSuffix)kernel.setBucketSuffix("鍛造鋪");
  kernel.box("stone",x,2.6,z+5.8,19.6,5.2,1.2);
  kernel.box("stone",x-9.6,2.6,z-0.1,1.2,5.2,12.6);
  kernel.box("stone",x+9.6,2.6,z-0.1,1.2,5.2,12.6);
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  kernel.box("wood",x,0.07,z-0.3,19.0,0.14,12.2);
  kernel.deck(x,z-0.3,19.0,12.2,0.14);
  if(kernel.setBucketSuffix)kernel.setBucketSuffix("鍛造鋪");
  [-9.6,-2.2,2.2,9.6].forEach(function(o){
    kernel.cyl("darkWood",x+o,2.6,z-6.4,0.17,0.2,5.2,10);kernel.solid(x+o,z-6.4,0.5,0.5,0,5);});
  kernel.put("roof",kernel.prismGeo(21.2,3.8,15.0),x,5.5,z-0.1,{});
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  kernel.box("darkWood",x,5.15,z-6.4,19.4,0.3,0.3);
  var sm=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(5.6,1.75),
    kernel.std({map:kernel.signTex("鍛爐巷 · 重鍛鋼工坊","格朗札姆重鍛鋼 / 暗銀合金"),roughness:.55}));
  sm.position.set(x,6.3,z-7.15);sm.rotation.y=Math.PI;kernel.scene.add(sm);
  /* furnace */
  kernel.lathe("stoneTile",x-3.6,0,z+1.6,[[1.7,0],[1.55,0.5],[1.25,1.8],[0.95,3.0],[0.55,4.4],[0.62,5.6],[0.5,5.9]],16);
  kernel.box("black",x-3.6,1.05,z+0.35,1.35,1.5,0.7,{nouv:1});
  /* fix29 爐火改 shader 火焰+餘燼（原黃球）；forgeFire 保留為燈光錨點相容 loop */
  kernel.forgeFire=new kernel.THREE.Object3D();
  kernel.forgeFire.position.set(x-3.6,0.95,z+0.25);kernel.scene.add(kernel.forgeFire);
  if(kernel.registerFlame)kernel.registerFlame(x-3.6,0.42,z+0.12,1.2);
  var fl=new kernel.THREE.PointLight(0xff7a29,42,19,1.9); /* 2.4×17.5 本層尺度，呼吸±12% 在 loop */fl.position.set(x-3.6,1.6,z-0.6);kernel.scene.add(fl);
  kernel.forgeFire.userData.light=fl;
  kernel.solid(x-3.6,z+1.6,3.2,3.2,0,6);
  /* anvil, quench trough, weapon racks, ingots */
  kernel.lathe("darkWood",x+0.4,0,z+0.4,[[0.5,0],[0.44,0.55],[0.5,0.7]],12);
  kernel.box("darkSteel",x+0.4,0.98,z+0.4,1.35,0.34,0.46);
  kernel.cone("darkSteel",x+1.35,0.98,z+0.4,0.2,0.7,10,{rz:-Math.PI/2});
  kernel.box("darkSteel",x+0.4,0.76,z+0.4,0.55,0.22,0.4);
  kernel.solid(x+0.4,z+0.4,1.3,0.9,0,1.3);
  kernel.box("wood",x+2.6,0.42,z+0.6,1.9,0.84,0.8);
  kernel.box("crystal",x+2.6,0.86,z+0.6,1.7,0.07,0.62,{nouv:1});
  kernel.solid(x+2.6,z+0.6,2.0,0.9,0,1.0);
  [x+4.6,x-0.6].forEach(function(rx,ri){
    var rz=ri?z+2.9:z+1.2;
    kernel.box("darkWood",rx,1.15,rz,2.6,2.3,0.18);
    kernel.box("darkWood",rx,2.2,rz-0.25,2.6,0.14,0.5);
    for(var i=0;i<6;i++){var sx=rx-1.05+i*0.42;
      kernel.box("silver",sx,1.25,rz-0.32,0.07,1.7,0.16,{nouv:1});
      kernel.box("brass",sx,2.14,rz-0.32,0.4,0.08,0.1);
      kernel.cyl("darkWood",sx,2.36,rz-0.32,0.045,0.045,0.34,6);}
    kernel.solid(rx,rz,2.7,0.8,0,2.4);
  });
  for(var i=0;i<9;i++)kernel.rbox("steel",x-6.6+ (i%3)*0.62,0.18+Math.floor(i/3)*0.3,z-1.6,0.56,0.26,0.3,{ry:kernel.rr(-.1,.1)});
  kernel.barrel(x+8.7,z-2.6);kernel.barrel(x+7.8,z-2.9);kernel.crate(x-8.9,z-2.8,1.1,0.3);
  kernel.solid(x,z+5.8,19.8,1.4,0,5.4);kernel.solid(x-9.6,z-0.1,1.4,12.8,0,5.4);kernel.solid(x+9.6,z-0.1,1.4,12.8,0,5.4);
  kernel.lampPts.push(new kernel.V3(x-3.6,2,z-1));
  /* 鍛造鋪正門雙扇門（擴充）：中央開間，靠近自動開 */
  kernel.xDoors=kernel.xDoors||[];
  [-2.2,2.2].forEach(function(o){
    var hingeX=x+o+(o<0?0:0), pivot=new kernel.THREE.Group();
    pivot.position.set(hingeX,0,z-6.4);pivot.rotation.y=Math.PI;
    var leaf=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(2.05,2.7,0.13),
      kernel.std({map:kernel.texDoor,roughness:.65,metalness:.25}));
    leaf.position.set(o<0?-1.05:1.05,1.42,0);leaf.castShadow=true;pivot.add(leaf);
    var band=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(2.05,0.18,0.18),kernel.MAT.darkSteel);
    band.position.set(o<0?-1.05:1.05,2.35,0);pivot.add(band);
    kernel.scene.add(pivot);
    var dcx=x+(o<0?-1.15:1.15); /* 門扇中心世界座標 */
    var dcol=kernel.solid(dcx,z-6.4,2.15,0.44,0,2.8);
    kernel.xDoors.push({kind:"swing",pivot:pivot,baseRy:Math.PI,x:dcx,z:z-6.4,y:0,
      open:0,target:0,col:dcol,name:"鍛造鋪",swing:(o<0?-2.75:2.75)});
  });
  kernel.xInteriors=kernel.xInteriors||[];
  /* 東側儲藏閣樓（擴大後新增二樓）：武器架上方夾層＋實體樓梯，家具可互動 */
  (function(){
    var LY=3.3;
    if(kernel.setBucketSuffix)kernel.setBucketSuffix("鍛造鋪");
    kernel.box("wood",x+6.9,LY-0.09,z+3.4,4.6,0.18,4.8);
    kernel.deck(x+6.9,z+3.4,4.6,4.8,LY);
    kernel.box("darkWood",x+4.65,LY+0.92,z+3.4,0.09,0.09,4.6);
    kernel.solid(x+4.65,z+3.4,0.2,4.6,LY,LY+0.98);
    kernel.box("darkWood",x+6.9,LY+0.92,z+1.05,4.5,0.09,0.09);
    kernel.solid(x+5.9,z+1.05,2.5,0.2,LY,LY+0.98); /* 前緣欄杆，樓梯口留缺口 */
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    var steps=12,zB=z-3.8,zT=z+1.6;
    for(var i=0;i<steps;i++){var t=i/(steps-1);
      kernel.box(i%2?"darkWood":"wood",x+7.9,0.14+(LY-0.14)*t-0.08,zB+(zT-zB)*t,1.3,0.16,(zT-zB)/steps+0.1);}
    kernel.surfaces.push({x1:x+7.25,x2:x+8.55,z1:zB-0.3,z2:zT+0.3,axis:"z",h0:0.14,h1:LY});
    kernel.crate(x+8.2,z+4.9,0.9,0.15,LY);kernel.crate(x+7.0,z+5.0,0.8,-0.1,LY);
    kernel.solid(x+7.6,z+4.95,2.2,1.0,LY,LY+1.1);
    kernel.box("darkWood",x+5.5,LY+0.55,z+4.9,1.9,1.1,0.5); /* 閣樓工具櫃 */
    kernel.solid(x+5.5,z+4.9,2.0,0.6,LY,LY+1.2);
    if(kernel.addFurniture){
      kernel.addFurniture("cabinet",x+5.5,LY,z+4.9,Math.PI,"閣樓工具櫃",
        {desc:"櫃裡是備用錘頭、皮圍裙與一包鉚釘。"});
      kernel.addFurniture("item",x+7.6,LY,z+4.95,0,"閣樓儲藏箱",
        {desc:"箱裡是待鍛的鋼錠與油布，沉甸甸的。"});
      kernel.addFurniture("chair",x+5.6,LY,z+2.4,Math.PI,"閣樓凳子",{seatY:0.5});}
    kernel.box("wood",x+5.6,LY+0.46,z+2.4,0.52,0.09,0.52);
    kernel.box("darkWood",x+5.6,LY+0.22,z+2.4,0.12,0.44,0.12);
  })();
  kernel.xInteriors.push({name:"鍛造鋪",x:x,z:z-0.3,w:19.0,d:12.2,h:5.5,doorX:x,doorZ:z-6.4,floors:2,loftY:3.3});
})();


/* training ground (NE): sparring ring, dummies, targets */
kernel.dummies = [];

(function(){
  var x=31,z=-13;
  kernel.groundPlane(kernel.texSand,x,z,24,17,0.025,[5,3.6]);
  var ring=new kernel.THREE.Mesh(new kernel.THREE.RingGeometry(4.4,4.85,44),
    kernel.std({color:0xe8e2d2,roughness:.9}));
  ring.rotation.x=-Math.PI/2;ring.position.set(x-2,0.06,z);ring.receiveShadow=true;kernel.scene.add(ring);
  var ring2=new kernel.THREE.Mesh(new kernel.THREE.RingGeometry(1.1,1.32,32),kernel.std({color:0x8c1d18,roughness:.9}));
  ring2.rotation.x=-Math.PI/2;ring2.position.set(x-2,0.06,z);kernel.scene.add(ring2);
  /* fence with two openings */
  function fence(x1,z1,x2,z2){
    var len=Math.hypot(x2-x1,z2-z1),n=Math.max(1,Math.floor(len/1.9)), /* fix29 短段 n=0 會 NaN */ry=Math.atan2(x2-x1,z2-z1)+Math.PI/2;
    for(var i=0;i<=n;i++){var t=i/n,px=kernel.lerp(x1,x2,t),pz=kernel.lerp(z1,z2,t);
      kernel.box("darkWood",px,0.72,pz,0.16,1.45,0.16,{ry:ry});
      kernel.cone("darkWood",px,1.58,pz,0.15,0.3,4,{ry:Math.PI/4});}
    [0.55,1.18].forEach(function(y){
      kernel.box("wood",(x1+x2)/2,y,(z1+z2)/2,len,0.13,0.08,{ry:ry});});
    kernel.solid((x1+x2)/2,(z1+z2)/2,Math.abs(x2-x1)>Math.abs(z2-z1)?len:0.4,
      Math.abs(x2-x1)>Math.abs(z2-z1)?0.4:len,0,1.5);
  }
  fence(x-12,z-8.5,x-3,z-8.5); /* fix29 北牆東段原穿兵營南牆，移除（東側開口） */
  fence(x+12,z-6.8,x+12,z+8.5); /* fix29b 兵營南擴，圍欄北端退至 z=-19.8 */
  fence(x-12,z+8.5,x-3,z+8.5);fence(x+2.5,z+8.5,x+12,z+8.5);
  fence(x-12,z-8.5,x-12,z-2.5);fence(x-12,z+2.5,x-12,z+8.5);
  /* training dummies: straw torso, steel helm, target rings */
  [[x+6.5,z-5.5,-0.6],[x+9.2,z-2.2,-1.1],[x+9.2,z+2.6,-1.7],[x+6.5,z+5.8,-2.3]].forEach(function(p,i){
    var g=new kernel.THREE.Group();g.position.set(p[0],0,p[1]);g.rotation.y=p[2];kernel.scene.add(g);
    var body=new kernel.THREE.Group();g.add(body);
    function M(geo,mat,px,py,pz,o){var m=new kernel.THREE.Mesh(geo,mat);m.position.set(px,py,pz);
      if(o){m.rotation.set(o[0]||0,o[1]||0,o[2]||0)}m.castShadow=true;body.add(m);return m}
    M(new kernel.THREE.CylinderGeometry(0.09,0.13,1.15,10),kernel.MAT.darkWood,0,0.57,0);
    M(new kernel.THREE.CylinderGeometry(0.55,0.7,0.22,14),kernel.MAT.stone,0,0.11,0);
    var straw=kernel.std({map:kernel.texWood,color:0xd8bc82,roughness:.95});
    var torso=M(new kernel.THREE.CapsuleGeometry(0.34,0.62,6,14),straw,0,1.62,0);torso.scale.set(1.12,1,0.78);
    [1.28,1.62,1.96].forEach(function(y){
      var t=M(new kernel.THREE.TorusGeometry(0.37,0.035,6,20),kernel.MAT.darkWood,0,y,0,[Math.PI/2,0,0]);t.scale.set(1.1,0.8,1);});
    var plate=M(new kernel.THREE.CylinderGeometry(0.4,0.44,0.72,14,1,true,-0.9,1.8),kernel.MAT.steel,0,1.72,0.02);
    plate.material=kernel.MAT.steel;
    var tgt=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(0.27,24),kernel.std({map:kernel.makeTex(128,128,function(gg){
      [[62,"#e8e2d2"],[48,"#2c333c"],[34,"#e8e2d2"],[21,"#b8252a"],[9,"#e8c46a"]].forEach(function(r){
        gg.fillStyle=r[1];gg.beginPath();gg.arc(64,64,r[0],0,7);gg.fill();});
    },false),roughness:.8}));
    tgt.position.set(0,1.72,0.42);body.add(tgt);
    M(new kernel.THREE.SphereGeometry(0.24,16,12),straw,0,2.42,0);
    var helm=M(new kernel.THREE.SphereGeometry(0.28,16,10,0,6.3,0,1.7),kernel.MAT.steel,0,2.46,0);
    M(new kernel.THREE.BoxGeometry(0.08,0.34,0.5),kernel.MAT.red,0,2.82,-0.05,[0.3,0,0]);
    [-1,1].forEach(function(s){
      M(new kernel.THREE.CylinderGeometry(0.07,0.09,0.95,8),kernel.MAT.darkWood,s*0.62,1.98,0,[0,0,s*1.25]);
      M(new kernel.THREE.SphereGeometry(0.17,10,8),straw,s*1.02,1.8,0);});
    kernel.solid(p[0],p[1],0.9,0.9,0,2.6);
    kernel.mergeStatic(body);
    kernel.dummies.push({g:g,body:body,x:p[0],z:p[1],wob:0,hp:9999,name:"訓練假人"});
  });
  /* archery targets + racks + banner arch */
  [x-8.5,x-5.5].forEach(function(tx){
    kernel.cyl("darkWood",tx,0.9,z-7.2,0.08,0.1,1.8,8);
    kernel.cyl("canvas",tx,2.0,z-7.2,0.85,0.85,0.18,22,{rx:Math.PI/2});
    var t=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(0.82,26),kernel.std({map:kernel.makeTex(192,192,function(gg){
      [[94,"#e8e2d2"],[74,"#2c333c"],[54,"#3a6a9c"],[36,"#b8252a"],[17,"#e8c46a"]].forEach(function(r){
        gg.fillStyle=r[1];gg.beginPath();gg.arc(96,96,r[0],0,7);gg.fill();});
      kernel.speckle(gg,192,192,300,["#6a5a40"],1,3,.5);
    },false),roughness:.9}));
    t.position.set(tx,2.0,z-7.08);kernel.scene.add(t);
    kernel.solid(tx,z-7.2,1.2,0.6,0,2.6);
  });
  var sm=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(5.2,1.6),
    kernel.std({map:kernel.signTex("訓練場","血盟騎士團 · 每日對練"),roughness:.55}));
  sm.position.set(x-0.2,4.6,z+8.7);kernel.scene.add(sm);
  [x-3.2,x+2.8].forEach(function(px){
    kernel.cyl("darkSteel",px,2.5,z+8.7,0.09,0.13,5.0,10);
    kernel.sph("brass",px,5.2,z+8.7,0.17);kernel.solid(px,z+8.7,0.4,0.4,0,5);});
  kernel.bannerPole(x-3.2,4.9,z+8.9,0,kernel.texBannerKoB,0.8);
  kernel.bannerPole(x+2.8,4.9,z+8.9,0,kernel.texBannerRed,0.8);
  kernel.crate(x-10.5,z+6.8,1.0,0.2);kernel.barrel(x-9.2,z+7.2);kernel.barrel(x+10.8,z+7.4);
})();


/* quartermaster warehouse (SE) — 可進入軍需庫（擴充）：空心牆、滑動大門、貨架室內 */
(function(){
  var x=35.5,z=22,W=21.5,D=18.2,H=6.8; /* fix29b 再擴建：室內 19.4x12.6→21.0x17.6（+51%，前牆北移至10.6、東牆至47），櫃台/樓梯座標不動 */
  /* walls: front (z-5.5) with 3.2m door gap at x 31.9..35.1 */
  function seg(cx,cz,len,alongX,y0,y1,mat){
    kernel.box(mat,cx,(y0+y1)/2,cz,alongX?len:0.4,y1-y0,alongX?0.4:len);}
  function col(cx,cz,len,alongX,y0,y1){
    kernel.solid(cx,cz,alongX?len:0.55,alongX?0.55:len,y0||0,y1||8.6);}
  var fz=z-11.4,bz=z+6.6,lx=x-10.0,rx=x+11.5,cxw=(lx+rx)/2,czw=(fz+bz)/2;
  if(kernel.setBucketSuffix)kernel.setBucketSuffix("軍需倉庫");
  [[(lx+31.9)/2,fz,31.9-lx,true],[(35.1+rx)/2,fz,rx-35.1,true],
   [cxw,bz,W,true],[lx,czw,D-0.4,false],[rx,czw,D-0.4,false]].forEach(function(sg){
    seg(sg[0],sg[1],sg[2],sg[3],0,H,"stone");
    seg(sg[0],sg[1],sg[2],sg[3],H,8.5,"steel");
    col(sg[0],sg[1],sg[2],sg[3]);});
  seg(33.5,fz,3.2,true,5.0,8.5,"steel");col(33.5,fz,3.2,true,5.0,8.6); /* lintel */
  kernel.box("darkSteel",cxw,8.55,czw,W-0.2,0.3,D-0.4);              /* ceiling */
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  kernel.box("wood",cxw,0.07,czw,W-0.5,0.14,D-0.6);
  kernel.deck(cxw,czw,W-0.5,D-0.6,0.14);
  if(kernel.setBucketSuffix)kernel.setBucketSuffix("軍需倉庫");
  kernel.put("roof",kernel.prismGeo(23.0,4.4,19.6),cxw,8.5,czw,{});
  kernel.cyl("darkSteel",cxw,13.05,czw,0.15,0.15,23.0,8,{rz:Math.PI/2});
  [-8.6,-6.2,6.2,8.6].forEach(function(o){   /* 扶壁避開滑門開啟行程（原 ±3.5 會被門扇穿模） */
    kernel.box("stone",cxw+o,3.4,fz-0.35,0.9,6.8,0.7);});
  [-7,-3.5,3.5,7].forEach(function(o){
    kernel.windowUnit(cxw+o*0.85,7.4,fz-0.25,Math.PI,0.85,1.3,false);});
  if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
  /* sliding great doors (registered, expansion animates) */
  kernel.box("darkSteel",33.5,5.35,fz-0.35,10.5,0.32,0.34);
  var leaves=[];
  [32.68,34.32].forEach(function(cx){
    var leaf=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.68,4.95,0.2),
      kernel.std({map:kernel.texDoor,roughness:.6,metalness:.3}));
    leaf.position.set(cx,2.55,fz-0.28);leaf.castShadow=true;leaf.receiveShadow=true;
    kernel.scene.add(leaf);
    var band=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.68,0.24,0.26),kernel.MAT.darkSteel);
    band.position.set(cx,4.4,fz-0.28);kernel.scene.add(band);
    leaves.push({mesh:leaf,band:band,closedX:cx,dir:cx<33.5?-1:1});});
  var doorCol=kernel.solid(33.5,fz,3.3,0.55,0,5.0);
  kernel.xDoors=kernel.xDoors||[];
  kernel.xDoors.push({kind:"slide",leaves:leaves,slide:1.85,x:33.5,z:fz,y:0,
    open:0,target:0,col:doorCol,name:"軍需倉庫"});
  kernel.xInteriors=kernel.xInteriors||[];
  kernel.xInteriors.push({name:"軍需倉庫",x:cxw,z:czw,w:W-0.5,d:D-0.6,h:8.5,doorX:33.5,doorZ:fz,floors:2,loftY:4.16});
  /* interior: shelving rows with stores, counter, crystal cases, lamps, banner */
  function shelfRow(cx,cz,len){
    [-len/2,len/2].forEach(function(o){kernel.box("darkWood",cx+o,1.7,cz,0.16,3.4,1.0);});
    [0.4,1.5,2.6,3.45].forEach(function(y){kernel.box("wood",cx,y,cz,len,0.12,1.05);});
    for(var i=0;i<Math.floor(len/1.15);i++){var px=cx-len/2+0.65+i*1.15;
      if(i%3!==2)kernel.crate(px,cz,0.92,(i%2?0.08:-0.06),0.46);
      if(i%2===0)kernel.crate(px,cz,0.85,0.05,1.56);
      if(i%3===0)kernel.sph("crystal",px,3.05,cz,0.24,{sy:1.5});}
    kernel.solid(cx,cz,len,1.2,0,3.6);
    if(kernel.addFurniture)kernel.addFurniture("cabinet",cx,0,cz,0,"軍需貨架",
      {desc:"貨架上是結晶、乾糧與修理素材，奧黛特的帳本記得清清楚楚。"});}
  shelfRow(x-2.5,z+4.6,13.0);   /* fix29b 貨架排拉開：排距 ≥2.1m 動線 */
  shelfRow(x+3.3,z+1.4,7.0);    /* 東牆讓給上夾層樓梯 */
  shelfRow(x-4.7,z+1.4,5.6);
  kernel.box("cabinetWood",30.2,0.55,19.6,3.6,1.1,1.0);           /* issue counter 木櫃 */
  kernel.box("darkWood",30.2,1.16,19.6,3.8,0.12,1.14);
  kernel.box("red",30.2,0.62,19.06,2.4,0.5,0.05,{nouv:1});
  kernel.solid(30.2,19.6,3.7,1.1,0,1.25);
  if(kernel.addFurniture)kernel.addFurniture("cabinet",30.2,0,19.6,Math.PI,"軍需櫃台",
    {desc:"櫃台上是領用登記簿，今日的份額還沒領完。"});
  kernel.box("cream",29.4,1.28,19.6,0.85,0.07,0.6,{nouv:1});      /* ledger */
  for(var k=0;k<4;k++){
    kernel.rbox("darkSteel",37.6+k*1.15,0.32,18.6,0.95,0.64,0.7,{ry:kernel.rr(-.06,.06)});
    kernel.sph("crystal",37.6+k*1.15,0.8,18.6,0.17,{sy:1.5});}
  kernel.solid(39.3,18.6,4.8,1.0,0,1.0);
  [[27.5,27.3],[44.8,27.3],[44.8,15.5]].forEach(function(t){kernel.barrel(t[0],t[1]);});
  [-6,0,6].forEach(function(o){
    kernel.cyl("darkSteel",cxw+o,7.6,czw,0.03,0.03,1.8,6);
    kernel.sph("lampGlow",cxw+o,6.55,czw,0.26,{sy:1.25});});
  kernel.box("red",x,6.3,bz-0.28,3.2,3.4,0.08,{nouv:1});   /* 旗幟在夾層上方，不穿地板 */
  kernel.box("cream",x,6.45,bz-0.34,0.62,2.3,0.05,{nouv:1});
  kernel.box("cream",x,6.9,bz-0.34,1.9,0.62,0.05,{nouv:1});
  /* ===== 夾層 + 東牆實體樓梯（可上樓）===== */
  (function(){
    var LY=4.16,sx2=x+7.35;                 /* 樓梯中心 x=42.35 */
    if(kernel.setBucketSuffix)kernel.setBucketSuffix("軍需倉庫");
    kernel.box("wood",cxw,LY-0.09,z+3.3,W-0.7,0.18,6.4);          /* fix29b 夾層擴大 z 22.1..28.5 */
    kernel.deck(cxw,z+3.3,W-0.7,6.4,LY);
    kernel.box("darkWood",cxw,LY-0.26,z+0.15,W-0.7,0.34,0.2);      /* 前緣樑 */
    [x-7,x-1.5,x+4].forEach(function(px){                          /* 支撐柱（避開貨架排） */
      kernel.cyl("darkWood",px,LY/2,z+0.4,0.13,0.16,LY,10);
      kernel.solid(px,z+0.4,0.4,0.4,0,LY);});
    var steps=14,zB=z-2.8,zT=z+2.2;                              /* 梯底 z19.2 → 梯頂 z24.2 */
    for(var i=0;i<steps;i++){var t=i/(steps-1);
      var zz=zB+(zT-zB)*t,hh=0.14+(LY-0.14)*t;
      kernel.box(i%2?"darkWood":"wood",sx2,hh-0.08,zz,1.15,0.16,(zT-zB)/steps+0.1);}
    kernel.surfaces.push({x1:sx2-0.58,x2:sx2+0.58,z1:zB-0.3,z2:zT+0.3,axis:"z",h0:0.14,h1:LY});
    /* 欄杆：夾層前緣（樓梯入口留缺口）+ 樓梯開放側分段 */
    kernel.box("darkWood",(lx+0.4+sx2-0.65)/2,LY+0.92,z+0.18,(sx2-0.65)-(lx+0.4),0.09,0.09);
    for(var j=0;j<=18;j++)kernel.box("darkWood",lx+0.6+j*0.92,LY+0.46,z+0.18,0.07,0.92,0.07);
    kernel.solid((lx+0.4+sx2-0.65)/2,z+0.18,(sx2-0.65)-(lx+0.4),0.2,LY,LY+0.98);
    if(kernel.setBucketSuffix)kernel.setBucketSuffix(null);
    for(var k=1;k<5;k++){var t0=k/5,t1=(k+1)/5;   /* 梯底留入口缺口 */
      var zz0=zB+(zT-zB)*t0,zz1=zB+(zT-zB)*t1;
      if(zz1>z+1.4)continue;
      var hMid=0.14+(LY-0.14)*(t0+t1)/2;
      kernel.box("darkWood",sx2-0.62,hMid+0.88,(zz0+zz1)/2,0.08,0.08,Math.abs(zz1-zz0)+0.06);
      kernel.box("darkWood",sx2-0.62,hMid+0.44,zz0,0.07,0.9,0.07);
      kernel.solid(sx2-0.62,(zz0+zz1)/2,0.2,Math.abs(zz1-zz0),hMid-0.15,hMid+0.95);}
    /* 夾層儲藏：箱桶、書桌、吊燈 */
    kernel.crate(x-6.5,z+4.8,0.95,0.15,LY);kernel.crate(x-5.2,z+4.9,0.85,-0.1,LY);
    kernel.solid(x-5.85,z+4.85,2.1,1.05,LY,LY+1.1);
    [x+4.2,x+5.5].forEach(function(bx){
      kernel.cyl("wood",bx,LY+0.5,z+4.9,0.36,0.4,1.0,14);
      kernel.torus("darkSteel",bx,LY+0.5,z+4.9,0.42,0.03,{rx:Math.PI/2});});
    kernel.solid(x+4.85,z+4.9,2.0,0.9,LY,LY+1.1);
    kernel.box("wood",x-0.5,LY+0.74,z+5.0,2.4,0.12,1.1);
    kernel.box("cream",x-0.8,LY+0.84,z+5.0,0.8,0.05,0.55,{nouv:1});
    kernel.solid(x-0.5,z+5.0,2.5,1.2,LY,LY+0.9);
    kernel.sph("lampGlow",x-2,LY+2.3,z+3.6,0.22,{sy:1.25});
  })();
  var sm=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(6.8,2.1),
    kernel.std({map:kernel.signTex("軍需倉庫","結晶 · 乾糧 · 修理素材"),roughness:.55}));
  sm.position.set(cxw,9.6,fz-1.25);sm.rotation.y=Math.PI;kernel.scene.add(sm);
  kernel.bannerPole(lx+1.8,8.2,fz-1.05,Math.PI,kernel.texBannerKoB,1.15); /* fix29 旗離牆0.55防穿牆 */
  kernel.bannerPole(rx-1.8,8.2,fz-1.05,Math.PI,kernel.texBannerKoB,1.15);
  /* yard: crates, barrels, crystal cases（fix29b 隨前牆北移，門口淨空） */
  kernel.crate(lx+0.5,fz-2.4,1.2,0.15);kernel.crate(lx+1.9,fz-2.7,1.05,-0.1);kernel.crate(lx+1.2,fz-2.5,0.95,0.4,1.18);
  kernel.crate(rx-2.0,fz-2.6,1.15,0.05);kernel.crate(rx-0.6,fz-2.2,1.0,0.5);
  kernel.barrel(lx-1.0,fz-1.4);kernel.barrel(lx-0.2,fz-0.6);kernel.barrel(rx-0.3,fz-5.6);kernel.barrel(rx-1.7,fz-5.2);
  for(var k2=0;k2<5;k2++){
    kernel.rbox("darkSteel",lx+2.2+k2*1.15,0.32,fz-2.3,0.95,0.64,0.7,{ry:kernel.rr(-.06,.06)});
    kernel.sph("crystal",lx+2.2+k2*1.15,0.78,fz-2.3,0.17,{sy:1.5});}
  kernel.solid(lx+4.5,fz-2.3,6.2,1.0,0,1.0);
})();

/* caravan staging by the plaza + route board + checkpoint */
cart(-13.5,13.5,0.35,true);

cart(-18.5,17.5,0.5,true);

cart(23.2,9.8,-1.2,false); /* fix29b 倉庫前牆北移，推車西移出建築 */

kernel.flag(-15.2,4.15,12.6,0.4,kernel.texBannerDDA,0.85,1.3,2.2);

(function(){
  /* route board: Granzam ⇄ Pani */
  var x=-9.5,z=10.5,ry=0.55;
  [-1.5,1.5].forEach(function(o){
    kernel.cyl("darkWood",x+o*Math.cos(ry),1.5,z-o*Math.sin(ry),0.09,0.12,3.0,10);});
  kernel.box("darkWood",x,2.15,z,3.7,2.5,0.16,{ry:ry});
  kernel.put("roof",kernel.prismGeo(4.2,0.7,0.9),x,3.45,z,{ry:ry});
  var m=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(3.4,2.26),kernel.std({map:kernel.texRoute,roughness:.85}));
  m.position.set(x+Math.sin(ry)*0.12,2.15,z+Math.cos(ry)*0.12);m.rotation.y=ry;kernel.scene.add(m);
  kernel.solid(x,z,3.4,0.7,0,3.6,ry);
  /* bulletin board */
  var bx=9,bz=11.5,bry=-0.5;
  [-1.7,1.7].forEach(function(o){
    kernel.cyl("darkSteel",bx+o*Math.cos(bry),1.6,bz-o*Math.sin(bry),0.09,0.13,3.2,10);});
  kernel.box("darkSteel",bx,2.25,bz,4.2,2.8,0.18,{ry:bry});
  kernel.put("roof",kernel.prismGeo(4.8,0.8,1.0),bx,3.7,bz,{ry:bry});
  var bm=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(3.9,2.58),kernel.std({map:kernel.texBoard,roughness:.85}));
  bm.position.set(bx+Math.sin(bry)*0.13,2.25,bz+Math.cos(bry)*0.13);bm.rotation.y=bry;kernel.scene.add(bm);
  kernel.solid(bx,bz,3.8,0.7,0,3.8,bry);
  kernel.lampPts.push(kernel.lampPost(6.4,13.6),kernel.lampPost(-6.6,13.2));
  /* DDA checkpoint pavilion north of plaza */
  var cx=-14,cz2=-7;
  [[-2.6,-2],[2.6,-2],[-2.6,2],[2.6,2]].forEach(function(p){
    kernel.cyl("darkSteel",cx+p[0],1.9,cz2+p[1],0.09,0.12,3.8,10);kernel.solid(cx+p[0],cz2+p[1],0.4,0.4,0,4);});
  var canopy=new kernel.THREE.Mesh(new kernel.THREE.ConeGeometry(4.6,1.9,4),
    kernel.std({map:kernel.makeTex(256,128,function(g,w,h){
      for(var i=0;i<8;i++){g.fillStyle=i%2?"#22365c":"#d8dee8";g.fillRect(i*w/8,0,w/8,h);}
      kernel.stains(g,w,h,6,"rgba(40,44,54,1)",0.2);
    },false),roughness:.92,side:kernel.THREE.DoubleSide}));
  canopy.position.set(cx,4.75,cz2);canopy.rotation.y=Math.PI/4;canopy.scale.set(1.15,1,0.92);
  canopy.castShadow=true;kernel.scene.add(canopy);
  kernel.cyl("darkSteel",cx,6.1,cz2,0.05,0.05,1.4,8);
  kernel.flag(cx,6.75,cz2,0.3,kernel.texBannerDDA,1.0,1.5,0.7);
  kernel.box("wood",cx,0.55,cz2+0.6,3.6,1.1,1.0);
  kernel.box("darkWood",cx,1.16,cz2+0.6,3.85,0.12,1.2);
  kernel.solid(cx,cz2+0.6,3.9,1.3,0,1.3);
  var sm=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(4.4,1.36),
    kernel.std({map:kernel.signTex("神聖龍聯合 · 盤查哨","56F 帕尼駐在所","#1c2a44","#d8e2f0"),roughness:.55}));
  sm.position.set(cx,3.35,cz2+2.15);kernel.scene.add(sm);
  kernel.crate(cx+3.6,cz2+1.6,1.0,0.2);kernel.barrel(cx-3.7,cz2+1.4);
  /* plaza dressing */
  [[-11,-4],[11,-4],[-11,15],[13,16],[-30,-2],[30,-1],[0,19]].forEach(function(p){ /* fix29 去除與噴泉/可控路燈重疊的燈 */
    kernel.lampPts.push(kernel.lampPost(p[0],p[1]));});
  [[-8.5,-8.5],[8.5,-8.5],[-17,9.5],[17,9.5]].forEach(function(p,i){
    kernel.cyl("stone",p[0],0.42,p[1],1.25,1.45,0.84,16);
    kernel.cyl("trunk",p[0],0.9,p[1],1.12,1.12,0.16,16);
    kernel.pine(p[0],p[1],0.92,false);
    kernel.solid(p[0],p[1],2.7,2.7,0,1.0);
  });
  /* benches + banner masts down the avenue */
  [[-7,16.5,0],[7,16.5,0],[-7,-9.5,Math.PI],[7,-9.5,Math.PI],[-24,10.5,0],[24,10.5,0]].forEach(function(p){
    kernel.box("wood",p[0],0.52,p[1],2.4,0.12,0.62,{ry:p[2]});
    kernel.box("wood",p[0],0.98,p[1]-Math.cos(p[2])*0.34,2.4,0.5,0.1,{ry:p[2],rx:-0.16*Math.cos(p[2])});
    [-1,1].forEach(function(s){kernel.box("darkSteel",p[0]+s*1.0,0.26,p[1],0.14,0.52,0.66);});
    kernel.solid(p[0],p[1],2.5,0.9,0,1.0);
  });
  [-38,-26,26,38].forEach(function(x,i){
    [-3.5,11.5].forEach(function(z,j){
      kernel.cyl("darkSteel",x,4.4,z,0.07,0.13,8.8,10);
      kernel.sph("brass",x,9.05,z,0.19);
      kernel.lathe("stone",x,0,z,[[0.55,0],[0.42,0.35],[0.26,0.7]],12);
      kernel.bannerPole(x,8.5,z,0,(i+j)%2?kernel.texBannerKoB:kernel.texBannerRed,1.0);
      kernel.solid(x,z,0.8,0.8,0,9);
    });});
  kernel.crate(-24.5,-5.5,1.1,0.2);kernel.crate(-23.2,-5.9,0.95,-0.15);kernel.barrel(-25.6,-4.4);
  kernel.crate(18.5,-7,1.05,0.4);kernel.barrel(19.7,-6.2);kernel.barrel(19.2,-7.6);
  kernel.crate(12.5,22.5,1.1,0.1);kernel.crate(-13,23,1.0,-0.3);kernel.barrel(-14.2,22.2);
})();
}
