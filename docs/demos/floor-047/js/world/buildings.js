/**
 * 第 47 層 回憶之丘與繁花之城 — 建築與街道家具
 * 職責：建築零件、攤位、燈柱等
 * 來源：原單檔 index.html 第 862–1162 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：BOX, CONE, CYL, M, MM, RBOX, SPH, TAU, TOR, V3, colBox, colCircle, gableGeo, groundH, hedgeGeo, lathe, lerp, pick, put, rng, rr, scaleUV, scene, signCanvas, tex, tube
 * 匯出（kernel 共享）：STALL_GOODS, addSign, bench, crate, fenceRun, flowerBed, flowerBucket, house, lampPost, lanternPts, stall, vineArch
 */

let kernel;
let HOUSE_COLS, ROOF_COLS, signs, signAtlasMesh, leafPool, leafFlushed;

 // 夜間光源候選
function windowUnit(base,x,y,z,ry,s,flowerCol){
  const m=kernel.MM(base,kernel.M(x,y,z,ry));
  kernel.put("beamShell",kernel.BOX(1.06*s,1.5*s,.1),kernel.MM(m,kernel.M(0,0,.01)),0x8a6a48);
  kernel.put("winShell",new kernel.THREE.PlaneGeometry(.92*s,1.36*s),kernel.MM(m,kernel.M(0,0,.075)),0xffffff);
  kernel.put("stoneShell",kernel.BOX(1.24*s,.1,.24),kernel.MM(m,kernel.M(0,-.8*s,.07)),0xe8e0cc); // 窗台
  kernel.put("beamShell",kernel.BOX(1.2*s,.12,.16),kernel.MM(m,kernel.M(0,.82*s,.05)),0x6a4e2e);  // 楣
  for(const sd of [-1,1]){ // 百葉窗
    kernel.put("woodShell",kernel.BOX(.44*s,1.42*s,.05),kernel.MM(m,kernel.M(sd*.78*s,0,.05,sd*.32)),flowerCol===undefined?0x5d7d6a:flowerCol);
    for(let i=0;i<5;i++)kernel.put("beamShell",kernel.BOX(.4*s,.05,.03),kernel.MM(m,kernel.M(sd*.78*s,-.55*s+i*.27*s,.09,sd*.32,.5)),0x4a3826);
  }
  if(flowerCol!==undefined){ // 窗台花箱
    kernel.put("wood",kernel.RBOX(1.14*s,.24,.3,.04),kernel.MM(m,kernel.M(0,-.94*s,.17)),0x7a5a38);
    for(let i=0;i<7;i++){const fx=(-.48+i*.16)*s;
      kernel.put("canopy",kernel.SPH(.13,8,6),kernel.MM(m,kernel.M(fx,-.78*s,.18,0,0,0,1,.78,1)),0x5d7d46);
      kernel.put("solid",kernel.SPH(.085,8,6),kernel.MM(m,kernel.M(fx+.05,-.7*s,.24)),kernel.pick([0xff8fb8,0xffd23e,0xe86a5e,0xf4e3ea,0x9a7fc9]));
      kernel.put("solid",kernel.SPH(.065,8,6),kernel.MM(m,kernel.M(fx-.06,-.74*s,.13)),kernel.pick([0xff8fb8,0xffffff,0xf2a0c0]));}
  }
}

function doorUnit(base,x,y,z,ry,s,col,lampSide){ // lampSide: 門燈避開門口淨空區的一側（2026-12-27）
  const m=kernel.MM(base,kernel.M(x,y,z,ry));
  // 門框兩柱 + 楣（中間留真門洞；門板由 expansion 的 InstancedMesh 統一開關）
  for(const sd of [-1,1])kernel.put("stoneShell",kernel.BOX(.22*s,2.62*s,.2),kernel.MM(m,kernel.M(sd*.79*s,1.28*s,.02)),0xe2d8c2);
  kernel.put("stoneShell",kernel.BOX(1.8*s,.26*s,.2),kernel.MM(m,kernel.M(0,2.66*s,.02)),0xe2d8c2);
  kernel.put("gold",kernel.SPH(.07*s,8,6),kernel.MM(m,kernel.M(0,2.86*s,.06)),0xe8b84d);
  // 門口兩階（頂面相對地面 .18/.30，與 house() 登記的平台支撐一致；舊版高 .71/.83 會埋腿）
  kernel.put("stone",kernel.BOX(1.8*s,.18,.72),kernel.MM(m,kernel.M(0,-.46,.34)),0xd8cdb4);
  kernel.put("stone",kernel.BOX(1.5*s,.3,.46),kernel.MM(m,kernel.M(0,-.4,.16)),0xe2d8c2);
  // 門燈（移至淨空區外 1.28m）
  const ls=(lampSide||1)*1.28*s;
  kernel.put("metal",kernel.tube([[0,0,0],[0,.16,.22],[0,.1,.4]],.025,8),kernel.MM(m,kernel.M(ls,2.5*s,.1)),0x3a3230);
  kernel.put("lamp",kernel.lathe([[.001,-.17],[.1,-.13],[.13,0],[.1,.13],[.001,.17]],10),kernel.MM(m,kernel.M(ls,2.34*s,.5)),0xffd9a0);
  kernel.put("metal",kernel.CONE(.17,.14,10),kernel.MM(m,kernel.M(ls,2.56*s,.5)),0x3a3230);
}

function chimney(base,x,y,z,s){
  const m=kernel.MM(base,kernel.M(x,y,z));
  kernel.put("stone",kernel.scaleUV(kernel.BOX(.72*s,2.2*s,.72*s),.7,1.4),kernel.MM(m,kernel.M(0,.8*s,0)),0xc9a894);
  kernel.put("stone",kernel.BOX(.96*s,.2*s,.96*s),kernel.MM(m,kernel.M(0,1.98*s,0)),0xe2d8c2);
  kernel.put("solid",kernel.CYL(.2*s,.24*s,.5*s,10),kernel.MM(m,kernel.M(0,2.3*s,0)),0x9a5f48);
  kernel.put("solid",kernel.CYL(.16*s,.16*s,.06,10),kernel.MM(m,kernel.M(0,2.56*s,0)),0x2a2018);
}

function house(x,z,ry,o){
  o=o||{};
  const w=o.w||kernel.rr(11,13), d=o.d||kernel.rr(10.5,12.5), floors=o.floors||(kernel.rng()>.35?2:2); // 2026-12-29b 再大幅擴大：預設 footprint 約 +55% 面積（rng 呼叫數不變）
  const fh=3.7, // 層高 3.25→3.7 挑高（與 expansion-logic FLOOR_H 同步）
   h=floors*fh+.5, col=o.col||kernel.pick(HOUSE_COLS), roof=o.roof||kernel.pick(ROOF_COLS);
  const base=kernel.M(x,kernel.groundH(x,z),z,ry);
  const doorX=o.noDoor?0:(o.doorX!==undefined?o.doorX:kernel.rr(-w/5,w/5));
  const gy=kernel.groundH(x,z);
  // 空心建築（2026-12-15 世界擴充）：石基與牆改分段，留真門洞可進室內。
  // 牆厚 .3、門洞寬 1.36；碰撞同樣分段（見檔尾 colLocal），不再整棟實心。
  const wallY=h/2+.55, gap=1.36;
  const seg=(mat,geo,lx,ly,lz,c)=>kernel.put(mat,geo,kernel.MM(base,kernel.M(lx,ly,lz)),c);
  // 石基周邊（門口留缺口當門檻）
  // 石基加寬為凸出牆面 .47m 的台座（頂面 .785，平台支撐可站、不半身埋牆；2026-12-27 修復 4）
  seg("stone",kernel.scaleUV(kernel.BOX(w+.62,.85,.62),w*.22,.5),0,.36,-d/2-.16,0xcfc2a8);
  for(const sd of [-1,1]){
    seg("stone",kernel.scaleUV(kernel.BOX(.62,.85,d+.62),.5,.5),sd*(w/2+.16),.36,0,0xcfc2a8);
    const fl=(w/2)-(doorX+sd*gap/2), cx=doorX+sd*gap/2+sd*Math.abs(fl)/2;
    if(Math.abs(fl)>.05)seg("stone",kernel.scaleUV(kernel.BOX(Math.abs(fl),.85,.62),Math.abs(fl)*.22,.5),cx,.36,d/2+.16,0xcfc2a8);
  }
  seg("stone",kernel.BOX(gap,.13,.5),doorX,.05,d/2+.05,0xd8cdb4); // 門檻（頂 .115，與台階 .18 差 .065 防閃爍）
  // 牆面：後牆 / 側牆 / 前牆兩段 + 門楣上牆
  seg("plasterShell",kernel.scaleUV(kernel.BOX(w,h,.3),w*.2,h*.2),0,wallY,-d/2+.15,col);
  for(const sd of [-1,1])seg("plasterShell",kernel.scaleUV(kernel.BOX(.3,h,d-.6),d*.2,h*.2),sd*(w/2-.15),wallY,0,col);
  for(const sd of [-1,1]){
    const edge=doorX+sd*gap/2, len=Math.abs(sd*w/2-edge);
    if(len>.05)seg("plasterShell",kernel.scaleUV(kernel.BOX(len,h,.3),len*.2,h*.2),edge+sd*len/2,wallY,d/2-.15,col);
  }
  if(!o.noDoor)seg("plasterShell",kernel.scaleUV(kernel.BOX(gap,h-2.5,.3),.3,(h-2.5)*.2),doorX,.55+2.5+(h-2.5)/2,d/2-.15,col);
  else seg("plasterShell",kernel.scaleUV(kernel.BOX(gap,h,.3),.3,h*.2),doorX,wallY,d/2-.15,col);
  // 室內：木地板、地毯、天花+樑、踢腳、內窗（發光面）、掛畫、吊燈
  // 室內地板抬高 +0.04（頂面約 .09）＋門檻條，防室外石板穿入 / z-fight
  seg("wood",kernel.scaleUV(kernel.BOX(w-.4,.1,d-.4),w*.3,d*.3),0,.04,0,0xa87e52);
  if(!o.noDoor)seg("stone",kernel.BOX(gap+.24,.09,.62),doorX,.075,d/2-.18,0xd8cdb4); // 門檻條頂 .12（地板頂 .09 差 .03 防閃爍）
  const isInn=o.type==="inn";
  seg(isInn?"carpetInn":"cloth",kernel.BOX(Math.min(w-2.8,6.4),.035,Math.min(d-3.2,5.2)),0,.145,-.3, // 地毯底 .1275（地板頂 .09 差 .0375）
    isInn?0x7e5e82:kernel.pick([0xc44f5e,0x2e6e66,0x7a4fa3,0xb85a42,0x3f6e8a]));
  if(isInn){ // 旅館腰板 y0–0.95m #5A3D2B（內牆周邊，門洞留缺口）+ 上緣壓條
    seg("wainscot",kernel.BOX(w-.62,.95,.06),0,.475,-d/2+.33,0x5a3d2b);
    for(const sd of [-1,1]){
      seg("wainscot",kernel.BOX(.06,.95,d-.62),sd*(w/2-.33),.475,0,0x5a3d2b);
      const edge=doorX+sd*gap/2,len=Math.abs(sd*w/2-edge)-.3;
      if(len>.1)seg("wainscot",kernel.BOX(len,.95,.06),edge+sd*len/2,.475,d/2-.33,0x5a3d2b);
    }
    seg("wainscot",kernel.BOX(w-.56,.07,.1),0,.985,-d/2+.33,0x6a4a33);
  }
  const ceilY=floors>1?.55+floors*fh-.05:Math.min(3.85,.55+h-.3); /* 多層：頂層天花，中間樓板+樓梯在 interiors */
  seg("woodShell",kernel.scaleUV(kernel.BOX(w-.5,.14,d-.5),w*.3,d*.3),0,ceilY,0,0x8a6844); // 天花透視
  const nearFade=o.featured||o.type==="flowershop"||o.type==="teahouse"||o.type==="inn";
  if(!nearFade)for(let i=0;i<3;i++)seg("beamShell",kernel.BOX(w-.6,.16,.18),0,ceilY-.14,-d/4+i*d/4,0x5a4026);
  for(const sd of [-1,1]){
    if(sd>0&&!o.noDoor){ // 室內踢腳板正面在門洞分段，不橫跨通道（2026-12-27 夜）
      for(const s2 of [-1,1]){
        const edge=doorX+s2*.78, len=Math.abs(s2*(w/2-.35)-edge);
        if(len>.08)seg("beam",kernel.BOX(len,.34,.06),edge+s2*len/2,.32,sd*(d/2-.34),0x6a4c2c);
      }
    }else seg("beam",kernel.BOX(w-.7,.34,.06),0,.32,sd*(d/2-.34),0x6a4c2c);
    seg("beam",kernel.BOX(.06,.34,d-.7),sd*(w/2-.34),.32,0,0x6a4c2c);
    // 內窗發光面（夜間跟 win 材質一起亮）
    kernel.put("winShell",new kernel.THREE.PlaneGeometry(1.0,1.4),
      kernel.MM(base,kernel.M(sd*(w/2-.32),2.05,kernel.rr(-d/6,d/6),sd>0?-Math.PI/2:Math.PI/2)),0xffffff);
    // 掛畫
    const px=sd*w/4;
    seg("beam",kernel.BOX(.94,1.14,.06),px,2.0,-d/2+.36,0x5a4026);
    seg("cloth",kernel.BOX(.8,1.0,.07),px,2.0,-d/2+.37,kernel.pick([0xffb7cf,0xa8d4e8,0xf6e3a8,0xc4e2c4,0xe2c4f2]));
  }
  const lampY=Math.min(ceilY,4.35);
  if(nearFade){ // 橫樑＋吊燈獨立 mesh：距相機 <1.8m opacity 0.15 淡出，不擋花坊斜樑視線
    const items=[],pts=[];
    for(let i=0;i<3;i++){const bz=-d/4+i*d/4;
      items.push([kernel.BOX(w-.6,.16,.18),kernel.M(0,ceilY-.14,bz),0x5a4026]);
      // 沿樑取樣（樑是長條，只取中心會漏掉樑端擋鏡）：x 三點近似 mesh 距離
      for(const bx of [-(w-.6)/4,0,(w-.6)/4])
        pts.push(new kernel.V3(bx,ceilY-.14,bz).applyMatrix4(base));}
    items.push([kernel.CYL(.018,.018,.62,6),kernel.M(0,lampY-.42,0),0x3a3230]);
    const mat=kernel.MAT.beam.clone();mat.transparent=true;
    const mesh=kernel.partMesh(items,mat);mesh.applyMatrix4(base);kernel.scene.add(mesh);
    const lmat=kernel.MAT.lamp.clone();lmat.transparent=true;
    const lamp=kernel.partMesh([[kernel.lathe([[.001,-.2],[.15,-.14],[.2,0],[.15,.14],[.001,.2]],11),
      kernel.M(0,lampY-.85,0),0xffd9a0]],lmat);
    lamp.applyMatrix4(base);kernel.scene.add(lamp);
    pts.push(new kernel.V3(0,lampY-.85,0).applyMatrix4(base));
    (kernel.nearFadeMeshes=kernel.nearFadeMeshes||[]).push({meshes:[mesh,lamp],mats:[mat,lmat],pts});
  }else{
    seg("beam",kernel.CYL(.018,.018,.62,6),0,lampY-.42,0,0x3a3230);
    seg("lamp",kernel.lathe([[.001,-.2],[.15,-.14],[.2,0],[.15,.14],[.001,.2]],11),0,lampY-.85,0,0xffd9a0);
  }
  kernel.lanternPts.push(new kernel.V3(x,gy+lampY-.85,z));
  // 木構架（半木構造）
  const beam=0x6a4c2c;
  /* 門洞結構淨空（2026-12-27 夜實玩回報）：正面半木構架立柱/斜撐/低橫樑
     不得穿過門洞（門心 ±1.02m、門頂 3.45m 以下全淨空，含門框外緣）。 */
  const doorClear=1.02, doorTop=3.45;
  for(const fz of [d/2+.045,-d/2-.045]){
    const front=fz>0&&!o.noDoor;
    for(let f=0;f<=floors;f++){
      const hy=.72+f*fh;
      if(front&&hy<doorTop){ // 低橫樑在門洞處分段，左右各留淨空
        for(const sd of [-1,1]){
          const edge=doorX+sd*doorClear, len=Math.abs(sd*(w/2+.06)-edge);
          if(len>.08)kernel.put("beamShell",kernel.BOX(len,.2,.09),
            kernel.MM(base,kernel.M(edge+sd*len/2,hy,fz)),beam);
        }
      }else kernel.put("beamShell",kernel.BOX(w+.12,.2,.09),kernel.MM(base,kernel.M(0,hy,fz)),beam);
    }
    const n=Math.max(3,Math.round(w/1.7));
    for(let i=0;i<=n;i++){const bx=-w/2+i*w/n;
      if(front&&Math.abs(bx-doorX)<doorClear){ // 立柱落入門洞：只保留門頂以上段
        const topY=h+.5, len=topY-doorTop;
        if(len>.1)kernel.put("beamShell",kernel.BOX(.17,len,.09),
          kernel.MM(base,kernel.M(bx,doorTop+len/2,fz)),beam);
      }else kernel.put("beamShell",kernel.BOX(.17,h-.1,.09),kernel.MM(base,kernel.M(bx,h/2+.55,fz)),beam);
      if(i<n&&floors>1)for(let f=0;f<floors;f++){
        const seg=w/n;
        // 一樓斜撐區間與門洞淨空相交就整根跳過（不穿門洞）
        if(front&&f===0&&bx+seg>doorX-doorClear&&bx<doorX+doorClear)continue;
        kernel.put("beamShell",kernel.BOX(.13,Math.hypot(seg,fh)*.92,.07),
          kernel.MM(base,kernel.M(bx+seg/2,.82+f*fh+fh/2,fz,0,0,(i+f)%2?Math.atan2(seg,fh):-Math.atan2(seg,fh))),beam);
      }}
  }
  for(const fx of [w/2+.045,-w/2-.045]){
    for(let f=0;f<=floors;f++)kernel.put("beamShell",kernel.BOX(.09,.2,d+.12),kernel.MM(base,kernel.M(fx,.72+f*fh,0)),beam);
    for(let i=0;i<=3;i++)kernel.put("beamShell",kernel.BOX(.09,h-.1,.17),kernel.MM(base,kernel.M(fx,h/2+.55,-d/2+i*d/3)),beam);
  }
  // 屋頂：山牆 + 出簷 + 屋脊瓦 + 封簷板
  const rh=o.rh||kernel.rr(2.4,3.4), ry2=h+.55;
  const gableSide=o.gableFront;
  const rw=(gableSide?d:w)+1.15, rd=(gableSide?w:d)+1.15;
  const roofM=kernel.MM(base,kernel.M(0,ry2,0,gableSide?Math.PI/2:0));
  kernel.put("plasterShell",kernel.gableGeo(rw-1.1,rh-.12,rd-1.16,.2),kernel.MM(roofM,kernel.M(0,.02,0)),col);
  kernel.put("roofShell",kernel.gableGeo(rw,rh,rd,.34),kernel.MM(roofM,kernel.M(0,.1,0)),roof);
  for(let i=0;i<Math.floor(rd/.52);i++) // 屋脊筒瓦
    kernel.put("roofShell",kernel.CYL(.17,.17,.5,9),kernel.MM(roofM,kernel.M(0,rh+.14,-rd/2+.3+i*.52,0,Math.PI/2)),new kernel.THREE.Color(roof).multiplyScalar(1.18).getHex());
  for(const s of [-1,1]){
    kernel.put("beamShell",kernel.BOX(.1,.3,rd),kernel.MM(roofM,kernel.M(s*rw/2,.02,0)),0x543c20); // 封簷
    for(let i=0;i<7;i++)kernel.put("beamShell",kernel.BOX(.72,.1,.12),kernel.MM(roofM,kernel.M(s*(rw/2-.28),-.06,-rd/2+.7+i*(rd-1.4)/6,0,0,s*.5)),0x543c20); // 椽尾
  }
  if(kernel.rng()>.25)chimney(base,kernel.rr(-w/4,w/4),ry2+rh*.55,kernel.rr(-d/5,d/5),1);
  // 老虎窗
  if(floors>1&&kernel.rng()>.35&&!gableSide){
    const dx=kernel.rr(-w/4,w/4), m=kernel.MM(base,kernel.M(dx,ry2+rh*.34,d/2-.6));
    kernel.put("plasterShell",kernel.BOX(1.3,1.5,1.5),kernel.MM(m,kernel.M(0,.4,-.3)),col);
    kernel.put("roofShell",kernel.gableGeo(1.7,.8,1.9,.4),kernel.MM(m,kernel.M(0,1.12,-.3,Math.PI/2)),roof);
    windowUnit(m,0,.45,.48,0,.72);
  }
  // 正面門窗
  const fz=d/2;
  if(!o.noDoor)doorUnit(base,doorX,.55,fz,0,1,doorX>0.4?-1:1);
  const shutter=kernel.pick([0x5d7d6a,0x7a9ab0,0xa86a5e,0x6a7d9a,0x8a9a5d]);
  for(let f=0;f<floors;f++){
    const wy=1.15+f*fh+1.05, n=Math.max(2,Math.round(w/2.5));
    for(let i=0;i<n;i++){const wx=-w/2+(i+.5)*w/n;
      if(f===0&&Math.abs(wx-doorX)<1.3&&!o.noDoor)continue;
      windowUnit(base,wx,wy,fz,0,1,shutter)}
    windowUnit(base,w/2,wy,kernel.rr(-d/5,d/5),Math.PI/2,.92,shutter);
    windowUnit(base,-w/2,wy,kernel.rr(-d/5,d/5),-Math.PI/2,.92);
    windowUnit(base,kernel.rr(-w/4,w/4),wy,-fz,Math.PI,.92);
  }
  // 藤蔓爬牆
  if(kernel.rng()>.3){ // 爬牆藤蔓：主藤 Tube .06 + 扁葉片 InstancedMesh（取代圓球串）
    // 藤蔓避門側＋擺幅鉗制在門口淨空區外（門心左右 1.25m；2026-12-27 修復 1）
    const vRoll=kernel.rng()>.5?1:-1;
    const vx=(Math.abs(doorX)>.4?(doorX>0?-1:1):vRoll)*(w/2-.7), vinePts=[], leafItems=[];
    const clearX=(px,mg)=>o.noDoor?px:(vx>=doorX?Math.max(px,doorX+mg):Math.min(px,doorX-mg));
    for(let i=0;i<=26;i++){const t=i/26;
      vinePts.push([clearX(vx+Math.sin(t*9+vx)*.85*(1-t*.4),1.25),.82+t*(h-.7),fz+.3]);}
    kernel.put("canopy",kernel.tube(vinePts,.06,36),base,0x4a6a3a);
    for(let i=0;i<42;i++){const t=i/42, vy=.82+t*(h-.7), vxx=vx+Math.sin(t*9+vx)*.85*(1-t*.4);
      leafItems.push({x:clearX(vxx+kernel.rr(-.28,.28),1.18),y:vy+kernel.rr(-.18,.18),z:fz+kernel.rr(.34,.54), // 葉片全在牆外 .34m+，不穿室內（2026-12-29）
        ry:kernel.rr(0,3.14),rx:kernel.rr(-.7,.7),rz:kernel.rr(-.7,.7),s:kernel.rr(.9,1.4),
        col:kernel.rng()>.78?kernel.pick([0xff8fb8,0xf2a0c0,0xc44f7a,0xffffff])
          :kernel.pick([0x4f7040,0x5d7d46,0x6d8f52])});}
    vineLeaves(base,leafItems);
  }
  // 門前花盆
  // 門前花盆移至門側 1.85m 外（淨空區左右 1.1m＋前方 1.6m 不放；2026-12-27 修復 1）
  for(const s of [-1,1])if(kernel.rng()>.2){
    const px=kernel.clamp(doorX+s*1.85,-w/2+.6,w/2-.6);
    if(!o.noDoor&&Math.abs(px-doorX)<1.7)continue; // 立面太窄擠不下就跳過該側
    kernel.put("solid",kernel.lathe([[.2,0],[.3,.06],[.34,.42],[.38,.5],[.34,.56]],12),kernel.MM(base,kernel.M(px,.02,fz+1.05)),0xa86448);
    kernel.put("canopy",kernel.hedgeGeo(),kernel.MM(base,kernel.M(px,.78,fz+1.05,0,0,0,.36,.34,.36)),0x527242);
    for(let i=0;i<9;i++){const a=kernel.rr(0,kernel.TAU),e=kernel.rr(.1,1.1);
      kernel.put("solid",kernel.SPH(.075,7,5),kernel.MM(base,kernel.M(px+Math.cos(a)*.32*Math.sin(e),.78+Math.cos(e)*.3,fz+1.05+Math.sin(a)*.32*Math.sin(e))),kernel.pick([0xff8fb8,0xffd23e,0xe86a5e,0xffffff,0x9a7fc9]));}
  }
  // 牆碰撞分段（門洞可通行）；家具碰撞由 interiors.js 另外加
  // 牆碰撞分上下段帶 y 範圍：下段（石基，y1=台座頂 .78）站上台座後不再水平推出；
  // 上段貼牆面（hd .15）全高阻擋，跳躍不能穿牆（2026-12-27 修復 4）
  const colLocal=(lx,lz,hw,hd,y0,y1)=>{
    const wx=x+lx*Math.cos(ry)+lz*Math.sin(ry), wz=z-lx*Math.sin(ry)+lz*Math.cos(ry);
    kernel.colBox(wx,wz,hw,hd,ry,y0,y1);
  };
  const platLocal=(lx,lz,hw,hd,top)=>{
    const wx=x+lx*Math.cos(ry)+lz*Math.sin(ry), wz=z-lx*Math.sin(ry)+lz*Math.cos(ry);
    if(kernel.addPlatform)kernel.addPlatform({x:wx,z:wz,hw,hd,ry,top:gy+top});
  };
  colLocal(0,-d/2+.15,w/2+.12,.26,gy-.1,gy+.78);
  colLocal(0,-d/2+.15,w/2+.05,.15,gy+.78,gy+h+.55);
  platLocal(0,-d/2-.16,w/2+.31,.31,.785); // 後台座頂
  for(const sd of [-1,1]){
    colLocal(sd*(w/2-.15),0,.26,d/2+.05,gy-.1,gy+.78);
    colLocal(sd*(w/2-.15),0,.15,d/2-.05,gy+.78,gy+h+.55);
    platLocal(sd*(w/2+.16),0,.31,d/2+.31,.785); // 側台座頂
    const edge=doorX+sd*gap/2, len=Math.abs(sd*w/2-edge);
    if(len>.05){colLocal(edge+sd*len/2,d/2-.15,len/2+.06,.26,gy-.1,gy+.78);
      colLocal(edge+sd*len/2,d/2-.15,len/2,.15,gy+.78,gy+h+.55);
      platLocal(edge+sd*len/2,d/2+.16,len/2,.31,.785);} // 前台座頂（門側）
  }
  if(o.noDoor)colLocal(doorX,d/2-.15,gap/2,.26);
  else platLocal(doorX,d/2+.3,.88,.42,.30); // 門口台階頂（兩階取高階，步上 .3 再進室內）
  const bld={id:'b'+(kernel.buildings.length),x,z,ry,w,d,h,base,doorX,floors,gy,
    type:o.type||'house',name:o.name||'',featured:!!o.featured,ceilY};
  kernel.buildings.push(bld);
  return bld;
}

function addSign(x,y,z,ry,w,h,text,sub,bg,fg){ // 雙平面背對背，背面文字不鏡像（競技場牌共用）
  /* 2026-12-27 合批：招牌先登記，flushSigns 把全部招牌 canvas 拼成一張圖集、
     全部雙面平面合併成 1 個 mesh（舊版每招牌 2 個 draw call，約 19 牌=38）。
     圖集已建後再加的牌（Boss 門牌）會觸發重建圖集，仍維持 1 個 mesh。 */
  signs.push({x,y,z,ry,w,h,canvas:kernel.signCanvas(text,sub,bg,fg)});
  if(signAtlasMesh)flushSigns();
  return null;
}
function flushSigns(){
  if(!signs.length)return;
  const COLS=4,TW=512,TH=256,PAD=8;
  const rows=Math.ceil(signs.length/COLS), AH=rows*TH;
  const atlas=kernel.cnv?kernel.cnv(COLS*TW,AH,()=>{}):document.createElement("canvas");
  if(!kernel.cnv){atlas.width=COLS*TW;atlas.height=AH;}
  const g=atlas.getContext("2d");
  g.fillStyle="#4c3620";g.fillRect(0,0,atlas.width,AH);
  signs.forEach((sg,i)=>{
    g.drawImage(sg.canvas,(i%COLS)*TW+PAD,Math.floor(i/COLS)*TH+PAD,TW-PAD*2,TH-PAD*2);});
  const items=[];
  signs.forEach((sg,i)=>{
    const col=i%COLS,row=Math.floor(i/COLS);
    for(const sd of [0,Math.PI]){
      const geo=new kernel.THREE.PlaneGeometry(sg.w,sg.h);
      const uv=geo.attributes.uv;
      for(let k=0;k<uv.count;k++){
        uv.setXY(k,(col*TW+PAD+uv.getX(k)*(TW-PAD*2))/(COLS*TW),
          1-(row*TH+PAD+(1-uv.getY(k))*(TH-PAD*2))/AH);}
      const m=kernel.MM(kernel.M(sg.x,sg.y,sg.z,sg.ry),kernel.M(0,0,sd?-.035:.035,sd));
      items.push([geo,m,0xffffff]);
    }});
  const mesh=kernel.partMesh(items,new kernel.THREE.MeshStandardMaterial({
    map:kernel.tex(atlas,false),roughness:.8}));
  mesh.name="sign-atlas";
  if(signAtlasMesh){kernel.scene.remove(signAtlasMesh);
    signAtlasMesh.geometry.dispose();signAtlasMesh.material.map.dispose();signAtlasMesh.material.dispose();}
  signAtlasMesh=mesh;kernel.scene.add(mesh);
  kernel.signCount=signs.length;
}


/* 戶外道具建築淨空（2026-12-29 修復 2）：花壇/柵欄/拱門/長椅/路燈/攤位
 * 中心落入任一已登記建築 footprint+radius 內就跳過，不再穿進室內。
 * （buildTown 順序：建築先蓋、街道家具後放，登記表已完整。） */
function clearOfBuildings(x,z,radius){
  if(!kernel.buildings||!kernel.ExpansionLogic)return true;
  return kernel.ExpansionLogic.clearOfBuildings(kernel.buildings,x,z,radius);
}

function lampPost(x,z,h){
  if(!clearOfBuildings(x,z,.7))return;
  h=h||3.6;const y=kernel.groundH(x,z),base=kernel.M(x,y,z);
  kernel.put("stone",kernel.lathe([[.34,0],[.3,.14],[.18,.3],[.15,.5]],12),base,0xd8cdb4);
  kernel.put("metal",kernel.CYL(.05,.085,h,10),kernel.MM(base,kernel.M(0,h/2+.3,0)),0x333a3c);
  kernel.put("metal",kernel.TOR(.13,.03),kernel.MM(base,kernel.M(0,h*.55,0,0,Math.PI/2)),0x333a3c);
  for(let i=0;i<4;i++){const a=i/4*kernel.TAU+.78;
    kernel.put("metal",kernel.tube([[0,h-.15,0],[Math.cos(a)*.34,h+.16,Math.sin(a)*.34],[Math.cos(a)*.52,h+.02,Math.sin(a)*.52]],.022,10),base,0x333a3c);}
  kernel.put("lamp",kernel.lathe([[.001,-.34],[.17,-.26],[.23,-.05],[.23,.14],[.15,.3],[.001,.36]],12),kernel.MM(base,kernel.M(0,h+.55,0)),0xffe0b0);
  kernel.put("metal",kernel.CONE(.34,.3,12),kernel.MM(base,kernel.M(0,h+1.02,0)),0x2e3a3c);
  kernel.put("gold",kernel.SPH(.07,10,8),kernel.MM(base,kernel.M(0,h+1.24,0)),0xe8b84d);
  // 花籃
  for(const s of [-1,1]){
    kernel.put("metal",kernel.tube([[0,h-.5,0],[s*.5,h-.28,0],[s*.72,h-.42,0]],.02,8),base,0x333a3c);
    kernel.put("solid",kernel.lathe([[.06,-.3],[.26,-.24],[.32,-.02],[.3,.04]],12),kernel.MM(base,kernel.M(s*.72,h-.42,0)),0x5a4630);
    kernel.put("canopy",kernel.hedgeGeo(),kernel.MM(base,kernel.M(s*.72,h-.3,0,0,0,0,.34,.285,.34)),0x527242);
    for(let i=0;i<10;i++){const a=kernel.rr(0,kernel.TAU),e=kernel.rr(.2,1.3);
      kernel.put("solid",kernel.SPH(.07,7,5),kernel.MM(base,kernel.M(s*.72+Math.cos(a)*.3*Math.sin(e),h-.3+Math.cos(e)*.24,Math.sin(a)*.3*Math.sin(e))),kernel.pick([0xff8fb8,0xe86a5e,0xffd23e,0xffffff]));}
  }
  kernel.lanternPts.push(new kernel.V3(x,y+h+.55,z));
  kernel.colCircle(x,z,.26);
}

function bench(x,z,ry){
  if(!clearOfBuildings(x,z,1.15))return {x,z,ry,y:kernel.groundH(x,z),skipped:true};
  const y=kernel.groundH(x,z),base=kernel.M(x,y,z,ry);
  for(const s of [-1,1]){
    kernel.put("metal",kernel.tube([[s*.85,0,.3],[s*.85,.44,.3],[s*.85,.5,.05],[s*.85,.5,-.24],[s*.85,.98,-.34]],.045,14),base,0x2e3a3c);
    kernel.put("metal",kernel.CYL(.04,.05,.46,8),kernel.MM(base,kernel.M(s*.85,.23,-.26)),0x2e3a3c);
    kernel.put("metal",kernel.SPH(.07,8,6),kernel.MM(base,kernel.M(s*.85,.52,.32)),0x2e3a3c);
  }
  for(let i=0;i<4;i++)kernel.put("wood",kernel.RBOX(1.95,.07,.13,.03),kernel.MM(base,kernel.M(0,.47,.28-i*.17)),0x9a7450);
  for(let i=0;i<3;i++)kernel.put("wood",kernel.RBOX(1.95,.14,.06,.025),kernel.MM(base,kernel.M(0,.68+i*.19,-.3-i*.045,0,-.16)),0x9a7450);
  kernel.colBox(x,z,1.02,.36,ry,y-.1,y+.5);
  if(kernel.addPlatform)kernel.addPlatform({x,z,hw:.98,hd:.3,ry,top:y+.51}); // 椅面可站
  return {x,z,ry,y};
}

function crate(base,x,y,z,ry,s,fill){
  const m=kernel.MM(base,kernel.M(x,y,z,ry));
  kernel.put("wood",kernel.scaleUV(kernel.BOX(.72*s,.46*s,.52*s),.8,.6),kernel.MM(m,kernel.M(0,.23*s,0)),0xb08a5c);
  for(const sy of [.06,.44])for(const sz of [-1,1])kernel.put("beam",kernel.BOX(.78*s,.08*s,.06),kernel.MM(m,kernel.M(0,sy*s,sz*.27*s)),0x6a4c2c);
  for(const sx of [-1,1])for(const sz of [-1,1])kernel.put("beam",kernel.BOX(.08*s,.5*s,.08*s),kernel.MM(m,kernel.M(sx*.35*s,.24*s,sz*.25*s)),0x6a4c2c);
  if(fill)for(let i=0;i<12;i++){
    kernel.put("canopy",kernel.SPH(.11*s,7,5),kernel.MM(m,kernel.M(kernel.rr(-.28,.28)*s,.5*s,kernel.rr(-.17,.17)*s)),0x527242);
    kernel.put("solid",kernel.SPH(.085*s,7,5),kernel.MM(m,kernel.M(kernel.rr(-.3,.3)*s,.58*s,kernel.rr(-.18,.18)*s)),fill);}
}

function flowerBucket(base,x,y,z,col,s){
  s=s||1;const m=kernel.MM(base,kernel.M(x,y,z));
  kernel.put("metal",kernel.lathe([[.17*s,0],[.2*s,.04],[.26*s,.52*s],[.28*s,.58*s]],14),m,0x8a9498);
  kernel.put("metal",kernel.TOR(.27*s,.02),kernel.MM(m,kernel.M(0,.58*s,0,0,Math.PI/2)),0x6a7478);
  for(let i=0;i<11;i++){const a=kernel.rr(0,kernel.TAU),d=kernel.rr(0,.17)*s,hh=kernel.rr(.86,1.22)*s;
    const tx=Math.cos(a)*d*1.7,tz=Math.sin(a)*d*1.7;
    kernel.put("solid",kernel.tube([[Math.cos(a)*d*.4,.5*s,Math.sin(a)*d*.4],[tx*.7,hh*.78,tz*.7],[tx,hh,tz]],.014,6),m,0x3d6330);
    kernel.put("canopy",kernel.SPH(.075*s,7,5),kernel.MM(m,kernel.M(tx*.75,hh*.8,tz*.75,0,0,0,1.5,.5,.8)),0x4a7538);
    for(let k=0;k<6;k++){const pa=k/6*kernel.TAU;
      kernel.put("solid",kernel.SPH(.062*s,7,5),kernel.MM(m,kernel.M(tx+Math.cos(pa)*.07*s,hh+.03,tz+Math.sin(pa)*.07*s,0,0,0,1,.55,1)),col);}
    kernel.put("solid",kernel.SPH(.045*s,7,5),kernel.MM(m,kernel.M(tx,hh+.06,tz)),0xffd23e);}
}

function stall(x,z,ry,awn,name){
  if(!clearOfBuildings(x,z,2.1))return {x,z,ry,base:kernel.M(x,kernel.groundH(x,z),z,ry),cols:[],skipped:true};
  const y=kernel.groundH(x,z),base=kernel.M(x,y,z,ry);
  // 櫃台
  kernel.put("wood",kernel.scaleUV(kernel.BOX(3.2,.12,1.5),1.6,.8),kernel.MM(base,kernel.M(0,1.02,0)),0xa87e52);
  kernel.put("wood",kernel.scaleUV(kernel.BOX(3,.92,1.24),1.5,.6),kernel.MM(base,kernel.M(0,.52,-.05)),0x8a6844);
  for(let i=0;i<5;i++)kernel.put("beam",kernel.BOX(.09,.92,.06),kernel.MM(base,kernel.M(-1.4+i*.7,.52,.6)),0x5a4026);
  kernel.put("beam",kernel.BOX(3.06,.1,.07),kernel.MM(base,kernel.M(0,.94,.6)),0x5a4026);
  // 四柱 + 條紋遮陽棚（波浪邊）
  for(const sx of [-1,1])for(const sz of [-1,1]){
    kernel.put("beam",kernel.CYL(.055,.07,3.1,9),kernel.MM(base,kernel.M(sx*1.62,1.55,sz*.92)),0x6a4c2c);
    kernel.put("gold",kernel.SPH(.085,9,7),kernel.MM(base,kernel.M(sx*1.62,3.28,sz*.92)),0xe8b84d);
  }
  const cg=new kernel.THREE.PlaneGeometry(3.9,2.5,20,10);
  {const p=cg.attributes.position;
   for(let i=0;i<p.count;i++){const px=p.getX(i),py=p.getY(i);
     const t=Math.abs(py)/1.25;
     p.setZ(i,(1-t*t)*.62+Math.sin(px*4.4)*.045*t+Math.sin(px*2.2+py*3)*.03);}
   cg.computeVertexNormals();}
  kernel.put("awn"+awn,kernel.scaleUV(cg,1.6,1),kernel.MM(base,kernel.M(0,3.02,0,0,-Math.PI/2+.1)),0xffffff);
  // 垂簾荷葉邊
  const vg=new kernel.THREE.PlaneGeometry(3.9,.42,28,2);
  {const p=vg.attributes.position;
   for(let i=0;i<p.count;i++){const px=p.getX(i),py=p.getY(i);
     if(py<0)p.setY(i,py+Math.abs(Math.sin(px*4.03))*.17);
     p.setZ(i,Math.sin(px*4.4)*.05);}
   vg.computeVertexNormals();}
  kernel.put("awn"+awn,kernel.scaleUV(vg,1.6,.3),kernel.MM(base,kernel.M(0,2.86,1.28,0,.1)),0xffffff);
  // 貨品：花桶、花束、陶罐、花環
  const cols=[kernel.pick(kernel.STALL_GOODS),kernel.pick(kernel.STALL_GOODS),kernel.pick(kernel.STALL_GOODS),kernel.pick(kernel.STALL_GOODS)];
  kernel.flowerBucket(base,-1.25,1.08,.28,cols[0],.92);
  kernel.flowerBucket(base,-.42,1.08,-.3,cols[1],1);
  kernel.flowerBucket(base,.45,1.08,.3,cols[2],.88);
  kernel.flowerBucket(base,1.3,1.08,-.24,cols[3],.96);
  kernel.flowerBucket(base,-1.95,0,.95,cols[1],1.12);
  kernel.flowerBucket(base,1.95,0,.9,cols[0],1.05);
  kernel.crate(base,1.5,0,-.9,.3,1,cols[2]); kernel.crate(base,-1.6,0,-.85,-.2,.9,cols[3]);
  kernel.crate(base,1.45,.5,-.92,.55,.82,cols[0]);
  for(let i=0;i<3;i++){ // 吊掛花環
    const hx=-1.1+i*1.1;
    kernel.put("solid",kernel.CYL(.012,.012,.4,5),kernel.MM(base,kernel.M(hx,2.78,.95)),0x6a5a42);
    kernel.put("canopy",kernel.TOR(.27,.085),kernel.MM(base,kernel.M(hx,2.32,.95)),0x4f7040);
    for(let k=0;k<9;k++){const a=k/9*kernel.TAU;
      kernel.put("solid",kernel.SPH(.065,7,5),kernel.MM(base,kernel.M(hx+Math.cos(a)*.28,2.32+Math.sin(a)*.28,1.02)),cols[k%4]);}
  }
  // 天秤 + 錢箱 + 包裝紙
  kernel.put("metal",kernel.CYL(.02,.03,.62,8),kernel.MM(base,kernel.M(1.05,1.4,.52)),0x8a7a4a);
  kernel.put("metal",kernel.BOX(.72,.03,.03),kernel.MM(base,kernel.M(1.05,1.72,.52,0,0,.07)),0x8a7a4a);
  for(const s of [-1,1])kernel.put("gold",kernel.lathe([[.01,0],[.13,.02],[.16,.07]],12),kernel.MM(base,kernel.M(1.05+s*.34,1.5-s*.025,.52)),0xc9a04d);
  kernel.put("wood",kernel.RBOX(.46,.26,.34,.04),kernel.MM(base,kernel.M(-.95,1.22,.52,.2)),0x6a4c2c);
  kernel.put("gold",kernel.BOX(.48,.05,.08),kernel.MM(base,kernel.M(-.95,1.36,.52,.2)),0xc9a04d);
  for(let i=0;i<4;i++)kernel.put("cloth",kernel.CYL(.055,.055,.72,9),kernel.MM(base,kernel.M(.08+i*.13,1.16,.56,0,0,Math.PI/2.15)),kernel.pick([0xf2d3dc,0xd8e4f0,0xf6ecd2,0xdcead2]));
  if(name){
    const sp=new kernel.V3(0,2.42,1.34).applyMatrix4(base);
    kernel.addSign(sp.x,sp.y,sp.z,ry,1.7,.62,name,"");
  }
  kernel.colBox(x,z,1.85,1.05,ry,y-.1,y+1.07);
  if(kernel.addPlatform)kernel.addPlatform({x,z,hw:1.6,hd:.75,ry,top:y+1.08}); // 櫃台頂可站
  return {x,z,ry,base,cols};
}

/** 扁葉片 InstancedMesh（0.18x0.04x0.12）取代圓球串：items=[{x,y,z,ry,rx,rz,col}]（本地座標），base 為世界矩陣。 */
function vineLeaves(base,items){
  if(!items.length)return null;
  /* 2026-12-27 合批：全部藤蔓葉片先進全域池，flushVineLeaves 合成單一
     InstancedMesh（舊版每座拱門/祭壇各 1 個，約 7 個 draw call）。 */
  const recs=items.map(it=>({m:kernel.MM(base,kernel.M(it.x,it.y,it.z,it.ry||0,it.rx||0,it.rz||0,it.s||1)),col:it.col}));
  if(leafFlushed){ // flush 後才加的葉片直接成批（罕見路徑）
    const geo=kernel.prepGeo(kernel.BOX(.18,.04,.12),kernel.M(),0xffffff);
    const mesh=new kernel.THREE.InstancedMesh(geo,
      new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.85}),recs.length);
    const c=new kernel.THREE.Color();
    recs.forEach((r,i)=>{mesh.setMatrixAt(i,r.m);mesh.setColorAt(i,c.set(r.col));});
    mesh.castShadow=true;mesh.frustumCulled=false;kernel.scene.add(mesh);return mesh;
  }
  (leafPool=leafPool||[]).push(...recs);return null;
}
function flushVineLeaves(){
  if(leafFlushed||!leafPool||!leafPool.length)return;
  leafFlushed=true;
  const geo=kernel.prepGeo(kernel.BOX(.18,.04,.12),kernel.M(),0xffffff);
  const mesh=new kernel.THREE.InstancedMesh(geo,
    new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.85}),leafPool.length);
  const c=new kernel.THREE.Color();
  leafPool.forEach((r,i)=>{mesh.setMatrixAt(i,r.m);mesh.setColorAt(i,c.set(r.col));});
  mesh.castShadow=true;mesh.frustumCulled=false;mesh.name="vine-leaves-all";
  kernel.scene.add(mesh);kernel.vineLeafCount=leafPool.length;leafPool=[];
}
function vineArch(x,z,ry,w,h,opts){
  opts=opts||{};
  for(const s of [-1,1])if(!clearOfBuildings(x+Math.cos(ry)*s*w/2,z-Math.sin(ry)*s*w/2,1.0))return null; // 拱柱不進建築
  const y=kernel.groundH(x,z),base=kernel.M(x,y,z,ry);
  const leafItems=[];
  for(const s of [-1,1]){
    kernel.put("stone",kernel.lathe([[.52,0],[.46,.2],[.36,.5],[.34,.8]],14),kernel.MM(base,kernel.M(s*w/2,0,0)),0xe2d8c2);
    kernel.put("beam",kernel.CYL(.11,.14,h*.72,10),kernel.MM(base,kernel.M(s*w/2,h*.36+.6,0)),0x5a4630);
    for(let i=0;i<5;i++)kernel.put("beam",kernel.TOR(.16,.035),kernel.MM(base,kernel.M(s*w/2,1+i*h*.15,0,0,Math.PI/2)),0x4a3826);
    // 主藤螺旋（TubeGeometry 半徑 .06）＋扁葉片，取代圓球串
    const vinePts=[];
    for(let i=0;i<=28;i++){const t=i/28,a=t*12+s;
      vinePts.push([s*w/2+Math.cos(a)*.24,.45+t*(h*.8),Math.sin(a)*.24]);}
    kernel.put("canopy",kernel.tube(vinePts,.06,42),base,0x4a6a3a);
    for(let i=0;i<34;i++){const t=i/34,a=t*12+s+kernel.rr(-.5,.5);
      const px=s*w/2+Math.cos(a)*kernel.rr(.2,.36),pz=Math.sin(a)*kernel.rr(.2,.36),py=.5+t*(h*.8);
      leafItems.push({x:px,y:py,z:pz,ry:kernel.rr(0,3.14),rx:kernel.rr(-.7,.7),rz:kernel.rr(-.7,.7),
        s:kernel.rr(.85,1.35),col:kernel.rng()>.72?kernel.pick(opts.cols||[0xe86a7a,0xff8fb8,0xc44f5e,0xf2a0c0])
          :kernel.pick([0x4f7040,0x5d7d46,0x42643a,0x6d8f52])});}
    kernel.colCircle(x+Math.cos(ry)*s*w/2,z-Math.sin(ry)*s*w/2,.55);
  }
  const pts=[];
  for(let i=0;i<=16;i++){const t=i/16,a=Math.PI*(1-t);
    pts.push([Math.cos(a)*w/2,h*.72+.6+Math.sin(a)*(h*.42),0])}
  kernel.put("beam",kernel.tube(pts,.07,32),base,0x5a4630); // 拱骨
  kernel.put("canopy",kernel.tube(pts.map((p,i)=>[p[0],p[1]+Math.sin(i*1.7)*.14,Math.cos(i*1.7)*.16]),.06,40),base,0x4a6a3a); // 主藤 .06
  kernel.put("beam",kernel.tube(pts.map(p=>[p[0],p[1]-.42,p[2]]),.045,32),base,0x5a4630);
  for(let i=0;i<=12;i++){const t=i/12,a=Math.PI*(1-t);
    const px=Math.cos(a)*w/2,py=h*.72+.6+Math.sin(a)*(h*.42);
    kernel.put("beam",kernel.CYL(.035,.035,.46,6),kernel.MM(base,kernel.M(px,py-.21,0,0,0,Math.cos(a)*.5)),0x4a3826);
    for(let k=0;k<9;k++) // 扁葉片 0.18x0.04x0.12（InstancedMesh）取代圓球
      leafItems.push({x:px+kernel.rr(-.45,.45),y:py+kernel.rr(-.32,.3),z:kernel.rr(-.36,.36),
        ry:kernel.rr(0,3.14),rx:kernel.rr(-.8,.8),rz:kernel.rr(-.8,.8),s:kernel.rr(.9,1.5),
        col:kernel.rng()>.7?kernel.pick(opts.cols||[0xe86a7a,0xff8fb8,0xffffff,0xf2a0c0])
          :kernel.pick([0x4f7040,0x5d7d46,0x6d8f52])});
    if(i%2===0&&i>0&&i<12){ // 吊燈籠
      kernel.put("solid",kernel.CYL(.012,.012,.5,5),kernel.MM(base,kernel.M(px,py-.68,0)),0x4a3a28);
      kernel.put("lamp",kernel.lathe([[.001,-.2],[.13,-.14],[.17,0],[.13,.14],[.001,.2]],11),kernel.MM(base,kernel.M(px,py-1.1,0)),kernel.pick([0xffd9a0,0xffc4d4,0xc4e2d4]));
      const wp=new kernel.V3(px,py-1.1,0).applyMatrix4(base);kernel.lanternPts.push(wp);
    }
  }
  vineLeaves(base,leafItems);
  if(opts.sign)kernel.addSign(x,y+h*.72+.6+h*.42-.55,z,ry,2.6,.92,opts.sign,opts.sub||"");
  return base;
}

function fenceRun(x1,z1,x2,z2,style){
  for(let i=0;i<=8;i++){const t=i/8;if(!clearOfBuildings(kernel.lerp(x1,x2,t),kernel.lerp(z1,z2,t),.55))return;} // 柵欄不穿建築
  const len=Math.hypot(x2-x1,z2-z1),n=Math.max(2,Math.round(len/1.9));
  const ry=Math.atan2(x2-x1,z2-z1);
  for(let i=0;i<=n;i++){const t=i/n,x=kernel.lerp(x1,x2,t),z=kernel.lerp(z1,z2,t),y=kernel.groundH(x,z);
    if(style==="iron"){
      kernel.put("metal",kernel.CYL(.035,.045,1.25,7),kernel.M(x,y+.62,z),0x2e3a3c);
      kernel.put("gold",kernel.SPH(.07,8,6),kernel.M(x,y+1.32,z),0xc9a04d);
      if(i<n)for(let k=1;k<6;k++){const t2=(i+k/6)/n,px=kernel.lerp(x1,x2,t2),pz=kernel.lerp(z1,z2,t2);
        kernel.put("metal",kernel.CYL(.016,.016,1.05,5),kernel.M(px,kernel.groundH(px,pz)+.55,pz),0x2e3a3c);
        kernel.put("metal",kernel.CONE(.04,.13,6),kernel.M(px,kernel.groundH(px,pz)+1.14,pz),0x2e3a3c);}
    }else{
      kernel.put("beam",kernel.RBOX(.13,1.15,.13,.03),kernel.M(x,y+.55,z,ry),0x7a5f40);
      kernel.put("beam",kernel.SPH(.1,8,6),kernel.M(x,y+1.16,z),0x7a5f40);
    }
    if(i<n){const t2=(i+.5)/n,mx=kernel.lerp(x1,x2,t2),mz=kernel.lerp(z1,z2,t2),my=kernel.groundH(mx,mz),seg=len/n;
      const slope=Math.atan2(kernel.groundH(kernel.lerp(x1,x2,(i+1)/n),kernel.lerp(z1,z2,(i+1)/n))-y,seg);
      for(const hh of style==="iron"?[.32,.98]:[.42,.88])
        kernel.put(style==="iron"?"metal":"wood",kernel.BOX(style==="iron"?.035:.07,style==="iron"?.045:.13,seg+.06),
          kernel.MM(kernel.M(mx,my+hh,mz,ry),kernel.M(0,0,0,0,slope)),style==="iron"?0x2e3a3c:0x9a7a54);
      if(style!=="iron")for(let k=0;k<5;k++){const t3=(i+(k+.5)/5)/n,px=kernel.lerp(x1,x2,t3),pz=kernel.lerp(z1,z2,t3);
        kernel.put("wood",kernel.BOX(.05,1.02,.15),kernel.M(px,kernel.groundH(px,pz)+.5,pz,ry),0xf0e8d8);
        kernel.put("wood",kernel.CONE(.1,.16,4),kernel.M(px,kernel.groundH(px,pz)+1.08,pz,ry+Math.PI/4),0xf0e8d8);}
    }
  }
  // 碰撞：沿線小圓
  const steps=Math.ceil(len/1.1);
  for(let i=0;i<=steps;i++){const t=i/steps;kernel.colCircle(kernel.lerp(x1,x2,t),kernel.lerp(z1,z2,t),.3)}
}

function flowerBed(x,z,ry,w,d,col){
  if(!clearOfBuildings(x,z,Math.max(w,d)/2+.35))return; // 花壇不進室內（2026-12-29）
  const y=kernel.groundH(x,z),base=kernel.M(x,y,z,ry);
  kernel.put("brick",kernel.scaleUV(kernel.BOX(w,.5,d),w*.5,.4),kernel.MM(base,kernel.M(0,.22,0)),0xd8b8a4);
  kernel.put("stone",kernel.BOX(w+.18,.13,d+.18),kernel.MM(base,kernel.M(0,.5,0)),0xe8e0cc);
  kernel.put("solid",kernel.BOX(w-.3,.16,d-.3),kernel.MM(base,kernel.M(0,.56,0)),0x3d2c1e);
  const n=Math.floor(w*d*5);
  for(let i=0;i<n;i++){const px=kernel.rr(-w/2+.25,w/2-.25),pz=kernel.rr(-d/2+.22,d/2-.22),hh=kernel.rr(.82,1.14);
    kernel.put("solid",kernel.CYL(.014,.02,hh-.55,5),kernel.MM(base,kernel.M(px,(hh+.55)/2,pz)),0x3d6330);
    kernel.put("canopy",kernel.SPH(.13,7,5),kernel.MM(base,kernel.M(px,hh-.16,pz,0,0,0,1.3,.55,1)),0x4a7538);
    for(let k=0;k<6;k++){const a=k/6*kernel.TAU+i;
      kernel.put("solid",kernel.SPH(.075,7,5),kernel.MM(base,kernel.M(px+Math.cos(a)*.085,hh,pz+Math.sin(a)*.085,0,0,0,1,.5,1)),col);}
    kernel.put("solid",kernel.SPH(.05,7,5),kernel.MM(base,kernel.M(px,hh+.035,pz)),0xffd23e);}
  kernel.colBox(x,z,w/2+.1,d/2+.1,ry,y-.1,y+.56);
  if(kernel.addPlatform)kernel.addPlatform({x,z,hw:w/2,hd:d/2,ry,top:y+.565}); // 花壇石緣頂可站
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.house = house;
  kernel.addSign = addSign;
  kernel.lampPost = lampPost;
  kernel.bench = bench;
  kernel.crate = crate;
  kernel.flowerBucket = flowerBucket;
  kernel.stall = stall;
  kernel.vineArch = vineArch;
  kernel.vineLeaves = vineLeaves;
  kernel.flushSigns = flushSigns;
  kernel.flushVineLeaves = flushVineLeaves;
  kernel.fenceRun = fenceRun;
  kernel.flowerBed = flowerBed;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ---------- 建築零件 ---------- */
kernel.lanternPts = [];
kernel.buildings = []; // 可進入建築登記（house/chapel/greenhouse）
kernel.nearFadeMeshes = []; // 近相機淡出（吊燈/橫樑，expansion 每幀更新）

HOUSE_COLS = [0xf6e3c8,0xf3cfd8,0xcfe4d2,0xf6e8b8,0xdcd2ee,0xf6d8c2,0xcfe0ee,0xf2e6da]; // 2026-12-23 牆色差異化：奶油/粉/薄荷/鵝黃/薰衣草/蜜桃/霧藍（既有批次）

ROOF_COLS = [0xc96f4b,0xbf6240,0xd07a52,0x5d6f8a,0x7a4a6e,0x4a7d74,0xc96f4b,0xb85a3e]; // 屋頂色輪替加權：陶瓦為主、藍灰/梅紫/青瓷點綴


/* ---------- 街道家具 ---------- */
signs = [];

kernel.STALL_GOODS = [0xff6b9d,0xffc83d,0xa882f5,0x63b3ff,0xfff9f0,0xff6b9d,0xffc83d,0xa882f5];
}
