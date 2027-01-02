/**
 * 第 56 層 帕尼村 — 武器選擇＋購買（2026-12-23 Jimmy 定案）
 * 職責：四把武器目錄（守望直劍起始／獵人匕首・夜井 780／門閂長槍・巡邏 1560／
 *       門閂大劍・守望者 2640（2026-12-30 由 260–880 上修，價格表驅動待 Cardinal 定案） 且保留 Boss 掉落）、雲帆櫃台購買、選單切換、
 *       程序化武器模型、劍光顏色、攻速/距離/單發倍率供戰鬥讀取。
 * 存檔：ownedWeapons[]／equippedWeapon 存在 expState，隨 minigames 存檔
 *       （sao56-expansion-v1）一起寫入；舊存檔無此欄位時自動補起始武器。
 * 依賴（kernel 共享）：THREE, rig, expState, expUI, saveExpansion, toast, SFX,
 *   RB, CYL, CONE, SPH, TOR, cseg, K, BRASS, CRIMSON, bossInArena, bossCombat
 * 匯出（kernel 共享）：WEAPONS56, weaponCatalog, currentWeapon, weaponStats,
 *   buyWeapon, equipWeapon, unequipWeapon, grantWeapon, weaponOwned
 */

let kernel;
let variants = {};   // id -> Group（掛在 rig.sword 底下，同一時間只顯示一把）
let built = false;

const WEAPONS56 = [
  { id:"watch-sword", name:"守望直劍", category:"單手直劍", price:0, starter:true,
    weight_kg:1.15, durability_max:420, balance:"中性均衡", smith:"帕尼村石匠鋪",
    enhance_level:0, trail:0x53d8ec, trailCss:"#53d8ec",
    speedMul:1, rangeMul:1, dmgMul:1, tipY:1.14,
    desc:"村莊守望的制式直劍，攻守均衡。", feel:"攻速 基準 · 距離 基準 · 單發 基準" },
  { id:"nightwell-dagger", name:"獵人匕首・夜井", category:"匕首", price:780,
    weight_kg:0.42, durability_max:260, balance:"後重靈活", smith:"年輕獵人手工",
    enhance_level:0, trail:0x7df2c8, trailCss:"#7df2c8",
    speedMul:1.35, rangeMul:0.75, dmgMul:0.82, tipY:0.58, backMul:1.15,
    desc:"夜井邊磨出的短刃，貼身快斬，背後攻擊更狠。",
    feel:"攻速 +35% · 距離 -25% · 單發 -18% · 背後 +15%" },
  { id:"patrol-spear", name:"門閂長槍・巡邏", category:"雙手長槍", price:1560,
    weight_kg:2.35, durability_max:520, balance:"前重突刺", smith:"雲帆商隊寄售",
    enhance_level:0, trail:0xffd75e, trailCss:"#ffd75e",
    speedMul:0.85, rangeMul:1.45, dmgMul:1.08, tipY:1.72,
    desc:"門閂木芯配鋼槍尖，巡邏隊的長距突刺。",
    feel:"攻速 -15% · 距離 +45% · 單發 +8%" },
  { id:"gatekeeper-greatsword", name:"門閂大劍・守望者", category:"雙手巨劍", price:2640,
    weight_kg:3.9, durability_max:760, balance:"前重劈砍", smith:"守門巨像 LA／雲帆寄售",
    enhance_level:0, trail:0xffa63e, trailCss:"#ffa63e",
    speedMul:0.78, rangeMul:1.18, dmgMul:1.35, tipY:1.34, colossusMul:1.12,
    desc:"門板意象的寬刃大劍，對巨像系更有效。商店可買，Boss 也掉落。",
    feel:"攻速 -22% · 距離 +18% · 單發 +35% · 對巨像 +12%" },
];
const byId = id => WEAPONS56.find(w => w.id === id) || WEAPONS56[0];

function state(){
  const st = kernel.expState || (kernel.expState = {});
  if(!Array.isArray(st.ownedWeapons)) st.ownedWeapons = [];
  if(!st.ownedWeapons.includes("watch-sword")) st.ownedWeapons.unshift("watch-sword");
  st.ownedWeapons = [...new Set(st.ownedWeapons)].filter(id => WEAPONS56.some(w => w.id === id));
  if(!st.ownedWeapons.includes(st.equippedWeapon)) st.equippedWeapon = "watch-sword";
  return st;
}
function weaponOwned(id){ return state().ownedWeapons.includes(id); }
function currentWeapon(){ return byId(state().equippedWeapon); }
function weaponStats(){
  const w = currentWeapon();
  return { id:w.id, name:w.name, speedMul:w.speedMul, rangeMul:w.rangeMul,
    dmgMul:w.dmgMul, trail:w.trail, tipY:w.tipY,
    backMul:w.backMul||1, colossusMul:w.colossusMul||1 };
}
function persist(){
  if(typeof kernel.saveExpansion === "function") kernel.saveExpansion();
  if(kernel.expUI) kernel.expUI.refresh();
}

/* ── 程序化模型（threejs_game_art_quality：倒角造型／二三級細節／
   程序化 CanvasTexture／PBR 分級；直劍沿用既有 makeSword，其餘三把新建）── */
const _texCache = {};
function canvasTex(key, w, h, draw, rx, ry){
  if(_texCache[key]) return _texCache[key];
  const c = kernel.cnv(w, h, draw);
  const t = new kernel.THREE.CanvasTexture(c);
  t.colorSpace = kernel.THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = kernel.THREE.RepeatWrapping;
  t.repeat.set(rx||1, ry||1);
  return (_texCache[key] = t);
}
/* 木紋：縱向年輪波紋＋節疤＋風化銀斑（長槍柄／握柄木芯） */
function woodTex(){
  return canvasTex("w56-wood", 256, 512, (g,w,h)=>{
    const R = kernel.mulberry(5601);
    const gr = g.createLinearGradient(0,0,w,0);
    gr.addColorStop(0,"#7a5636"); gr.addColorStop(.5,"#8a653f"); gr.addColorStop(1,"#6e4c2e");
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    for(let i=0;i<90;i++){                       // 年輪縱紋
      const gx = R()*w;
      g.globalAlpha = .12+R()*.38;
      g.strokeStyle = R()>.4 ? "#4a3018" : "#a87f52";
      g.lineWidth = .7+R()*2;
      g.beginPath(); g.moveTo(gx,-6);
      for(let y=0;y<=h;y+=28) g.lineTo(gx+Math.sin(y*.016+i*2.3)*3.2+(R()-.5)*2, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    for(let k=0;k<3;k++){                        // 節疤
      const kx = w*(.2+R()*.6), ky = R()*h;
      for(let r=13;r>1;r-=2.2){ g.globalAlpha=.55; g.strokeStyle="#3c2612"; g.lineWidth=1.7;
        g.beginPath(); g.ellipse(kx,ky,r*.7,r*1.3,.12,0,7); g.stroke(); }
      g.globalAlpha=.95; g.fillStyle="#241608";
      g.beginPath(); g.ellipse(kx,ky,3.2,5.4,.12,0,7); g.fill(); g.globalAlpha=1;
    }
    for(let i=0;i<26;i++){ g.globalAlpha=.10+R()*.16; g.fillStyle="#b8b0a0";   // 風化銀斑
      g.fillRect(R()*w, R()*h, 2+R()*6, 26+R()*110); }
    g.globalAlpha = 1;
  }, 2, 3);
}
/* 纏繩交叉紋：雙向斜紋編織＋高光邊（握柄纏繩） */
function wrapTex(key, base, dark, light){
  return canvasTex(key, 256, 256, (g,w,h)=>{
    const R = kernel.mulberry(5602);
    g.fillStyle = base; g.fillRect(0,0,w,h);
    g.lineWidth = 13;
    for(let d=-h; d<w+h; d+=26){                // 斜紋 A
      g.strokeStyle = dark; g.globalAlpha=.85;
      g.beginPath(); g.moveTo(d,0); g.lineTo(d+h,h); g.stroke();
      g.strokeStyle = light; g.globalAlpha=.5; g.lineWidth=3;
      g.beginPath(); g.moveTo(d+7,0); g.lineTo(d+h+7,h); g.stroke(); g.lineWidth=13;
    }
    for(let d=0; d<w+h; d+=26){                 // 斜紋 B（交叉）
      g.strokeStyle = dark; g.globalAlpha=.55;
      g.beginPath(); g.moveTo(d,0); g.lineTo(d-h,h); g.stroke();
    }
    g.globalAlpha=1;
    for(let i=0;i<900;i++){ g.globalAlpha=.05+R()*.1;
      g.fillStyle = R()>.5 ? "#000" : "#fff"; g.fillRect(R()*w,R()*h,2,1.4); }
    g.globalAlpha=1;
  }, 3, 2);
}
/* 刃面刻紋：拉絲鋼紋＋中央血槽陰影＋符文刻痕＋刃口亮邊 */
function bladeTex(key, accent){
  return canvasTex(key, 256, 512, (g,w,h)=>{
    const R = kernel.mulberry(5603);
    const gr = g.createLinearGradient(0,0,w,0);
    gr.addColorStop(0,"#c9d4dc"); gr.addColorStop(.42,"#eef4f8");
    gr.addColorStop(.5,"#aebcc6"); gr.addColorStop(.58,"#e6eef4"); gr.addColorStop(1,"#bfccd6");
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    for(let i=0;i<240;i++){                      // 拉絲
      g.globalAlpha=.05+R()*.12; g.strokeStyle=R()>.5?"#ffffff":"#7e8e9a";
      g.lineWidth=.8; const x=R()*w;
      g.beginPath(); g.moveTo(x,R()*h*.4); g.lineTo(x+(R()-.5)*6, h*(.5+R()*.5)); g.stroke();
    }
    g.globalAlpha=1;
    const fg = g.createLinearGradient(w*.44,0,w*.56,0);   // 血槽
    fg.addColorStop(0,"rgba(70,84,96,0)"); fg.addColorStop(.5,"rgba(70,84,96,.55)");
    fg.addColorStop(1,"rgba(70,84,96,0)");
    g.fillStyle=fg; g.fillRect(w*.44,0,w*.12,h*.86);
    g.strokeStyle=accent; g.globalAlpha=.8; g.lineWidth=2.4;   // 符文刻痕
    for(let i=0;i<7;i++){
      const y=h*(.14+i*.1), x=w*.5;
      g.beginPath();
      g.moveTo(x-11,y); g.lineTo(x,y-13); g.lineTo(x+11,y); g.lineTo(x,y+13); g.closePath();
      g.stroke();
      g.beginPath(); g.moveTo(x,y-13); g.lineTo(x,y+13); g.stroke();
    }
    g.globalAlpha=.9; g.fillStyle="#ffffff";     // 刃口亮邊
    g.fillRect(0,0,5,h); g.fillRect(w-5,0,5,h);
    g.globalAlpha=1;
  }, 1, 1);
}
/* PBR 分級材質 */
const MAT = {
  blade: accent => new kernel.THREE.MeshStandardMaterial({
    map: bladeTex("w56-blade-"+accent, accent),
    roughness:.18, metalness:.92, envMapIntensity:1.15 }),
  copper: () => new kernel.THREE.MeshStandardMaterial({
    color:0xb07a3e, roughness:.34, metalness:.9, envMapIntensity:1.0 }),
  brass: () => new kernel.THREE.MeshStandardMaterial({
    color:kernel.BRASS, roughness:.26, metalness:.92, envMapIntensity:1.1 }),
  wood: () => new kernel.THREE.MeshStandardMaterial({
    map: woodTex(), roughness:.72, metalness:0, bumpMap: woodTex(), bumpScale:.6 }),
  wrap: (key,base,dark,light) => new kernel.THREE.MeshStandardMaterial({
    map: wrapTex(key,base,dark,light), roughness:.88, metalness:0,
    bumpMap: wrapTex(key,base,dark,light), bumpScale:1.2 }),
  gem: color => new kernel.THREE.MeshPhysicalMaterial({
    color, roughness:.08, metalness:.1, transparent:true, opacity:.82,
    clearcoat:1, clearcoatRoughness:.08,
    emissive:color, emissiveIntensity:.38, flatShading:true, envMapIntensity:1.8 }),
};
function part(geo, mat, x,y,z, o){
  o = o||{};
  const m = new kernel.THREE.Mesh(geo, mat);
  m.position.set(x||0, y||0, z||0);
  m.rotation.set(o.rx||0, o.ry||0, o.rz||0);
  m.scale.set(o.sx||1, o.sy||1, o.sz||1);
  m.castShadow = true;
  return m;
}
const TORH = (r,t)=>new kernel.THREE.TorusGeometry(r,t,10,30);   // 高分段環
function rivetRow(g, n, x, y0, dy, z, r, mat, dx){
  for(let i=0;i<n;i++)
    g.add(part(kernel.SPH(r||.009,14,10), mat||MAT.copper(),
      x+i*(dx||0), y0+i*dy, z, {sz:.55}));
}
function bladeMesh(width, len, accent){
  const sh = new kernel.THREE.Shape();
  sh.moveTo(-width,0); sh.lineTo(-width*.86,len*.78);
  sh.quadraticCurveTo(-width*.66,len*.92,0,len);
  sh.quadraticCurveTo(width*.66,len*.92,width*.86,len*.78);
  sh.lineTo(width,0); sh.closePath();
  const geo = new kernel.THREE.ExtrudeGeometry(sh,{depth:.014,bevelEnabled:true,
    bevelThickness:.006,bevelSize:.008,bevelSegments:3,curveSegments:14});
  geo.translate(0,0,-.007);
  /* Extrude UV 為形狀座標：把刻紋貼圖對齊刃面範圍 */
  const mat = MAT.blade(accent);
  mat.map = mat.map.clone();
  mat.map.repeat.set(1/(width*2.15), 1/(len*1.02));
  mat.map.offset.set(.5, 0);
  mat.map.needsUpdate = true;
  const m = new kernel.THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}
function buildDagger(){
  const g = new kernel.THREE.Group();
  const blade = bladeMesh(.034,.46,"#1d7a5c"); g.add(blade); g.userData.blade = blade;
  /* 杯型護手（Lathe 旋轉體）＋兩端獸首珠＋中央寶石鑲嵌 */
  const cupPts = [];
  [[.012,-.004],[.045,.002],[.072,.014],[.082,.03],[.07,.042],[.04,.046],[.014,.044]]
    .forEach(p=>cupPts.push(new kernel.THREE.Vector2(p[0],p[1])));
  g.add(part(new kernel.THREE.LatheGeometry(cupPts,30), MAT.brass(), 0,-.05,0, {sz:.62}));
  [-1,1].forEach(s=>{
    g.add(part(kernel.SPH(.02,20,14), MAT.brass(), s*.082,-.018,0, {sy:.85,sz:.8}));
    g.add(part(new kernel.THREE.OctahedronGeometry(.011,1), MAT.gem(0x2fb8c9),
      s*.082,-.018,.016, {sy:1.35,sz:.6}));
  });
  rivetRow(g, 3, -.052, -.03, 0, .026, .006, MAT.copper(), .026);
  rivetRow(g, 3,  .0, -.03, 0, .03, .006, MAT.copper(), .026);
  /* 纏繩握柄（交叉紋）＋上下銅箍 */
  g.add(part(kernel.CYL(.02,.023,.15,24),
    MAT.wrap("w56-wrap-teal","#1e4a3c","#123028","#3f9a7c"), 0,-.125,0));
  [-.055,-.195].forEach(y=>g.add(part(TORH(.0245,.006), MAT.copper(), 0,y,0, {rx:Math.PI/2})));
  /* 柄頭：高分段寶石（clearcoat）＋銅爪鑲座 */
  g.add(part(kernel.CYL(.016,.026,.03,24), MAT.copper(), 0,-.212,0));
  g.add(part(new kernel.THREE.OctahedronGeometry(.032,1), MAT.gem(0x2fb8c9),
    0,-.252,0, {sy:1.35}));
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+.4;
    g.add(part(kernel.CONE(.006,.034,10), MAT.copper(),
      Math.cos(a)*.024,-.238,Math.sin(a)*.024, {rz:Math.cos(a)*.5, rx:-Math.sin(a)*.5})); }
  return g;
}
function buildSpear(){
  const g = new kernel.THREE.Group();
  const tip = bladeMesh(.045,.42,"#8a6a1c"); tip.position.y = 1.28; g.add(tip); g.userData.blade = tip;
  /* 木柄：程序化木紋＋bump，高分段圓柱，上下收分 */
  g.add(part(kernel.CYL(.02,.026,1.72,28), MAT.wood(), 0,.42,0));
  /* 槍尖銅套筒＋鉚釘圈＋刻環 */
  g.add(part(kernel.CYL(.033,.03,.11,28), MAT.copper(), 0,1.235,0));
  for(let i=0;i<8;i++){ const a=i/8*Math.PI*2;
    g.add(part(kernel.SPH(.0075,14,10), MAT.brass(),
      Math.cos(a)*.033, 1.21, Math.sin(a)*.033)); }
  [1.185,1.285].forEach(y=>g.add(part(TORH(.032,.0045), MAT.brass(), 0,y,0, {rx:Math.PI/2})));
  /* 紅纓：纏繩環＋垂絲（細圓柱束，微外張） */
  g.add(part(TORH(.031,.009),
    MAT.wrap("w56-wrap-red","#7a1e24","#4a1014","#c44a52"), 0,1.14,0, {rx:Math.PI/2}));
  for(let i=0;i<14;i++){ const a=i/14*Math.PI*2;
    g.add(part(kernel.CYL(.0016,.0026,.17,6),
      new kernel.THREE.MeshStandardMaterial({color:0xa62b34,roughness:.9}),
      Math.cos(a)*.034, 1.045, Math.sin(a)*.034,
      {rz:Math.cos(a)*.22, rx:-Math.sin(a)*.22})); }
  /* 握持段纏繩（交叉紋）＋銅箍分段 */
  g.add(part(kernel.CYL(.027,.028,.42,28),
    MAT.wrap("w56-wrap-brown","#5a4028","#38260f","#9a7448"), 0,-.12,0));
  [.095,-.335].forEach(y=>g.add(part(TORH(.0285,.005), MAT.copper(), 0,y,0, {rx:Math.PI/2})));
  /* 尾鐏：銅錐＋環＋寶石點綴 */
  g.add(part(kernel.CONE(.03,.13,24), MAT.copper(), 0,-.5,0, {rx:Math.PI}));
  g.add(part(TORH(.026,.005), MAT.brass(), 0,-.425,0, {rx:Math.PI/2}));
  g.add(part(new kernel.THREE.OctahedronGeometry(.014,1), MAT.gem(0xffd75e),
    0,-.425,.026, {sy:1.3,sz:.6}));
  return g;
}
function buildGreatsword(){
  const g = new kernel.THREE.Group();
  const blade = bladeMesh(.085,1.24,"#9a5a1c"); g.add(blade); g.userData.blade = blade;
  /* 銅脊（倒角長條）＋雙面鉚釘列＋脊端尖飾 */
  g.add(part(kernel.RB(.02,.98,.032,.006), MAT.copper(), 0,.56,0));
  rivetRow(g, 6, 0, .16, .16, .018, .0095, MAT.brass());
  rivetRow(g, 6, 0, .16, .16, -.018, .0095, MAT.brass());
  g.add(part(kernel.CONE(.016,.07,16), MAT.copper(), 0,1.085,0, {sz:.7}));
  /* 銅護手：倒角橫樑＋端珠＋中央寶石＋鉚釘 */
  g.add(part(kernel.RB(.34,.045,.062,.012), MAT.copper(), 0,-.02,0));
  g.add(part(kernel.RB(.3,.014,.066,.005), MAT.brass(), 0,-.048,0));
  [-1,1].forEach(s=>{
    g.add(part(kernel.SPH(.034,24,16), MAT.copper(), s*.175,-.02,0, {sy:.9,sz:.85}));
    g.add(part(new kernel.THREE.OctahedronGeometry(.013,1), MAT.gem(0xffa63e),
      s*.175,-.02,.03, {sy:1.3,sz:.6}));
  });
  rivetRow(g, 2, -.105, -.02, 0, .033, .007, MAT.brass(), .07);
  rivetRow(g, 2,  .035, -.02, 0, .033, .007, MAT.brass(), .07);
  g.add(part(new kernel.THREE.OctahedronGeometry(.02,1), MAT.gem(0xffa63e),
    0,-.02,.036, {sy:1.35,sz:.55}));
  /* 雙手握柄：深紅交叉纏繩＋銅箍 */
  g.add(part(kernel.CYL(.028,.032,.34,28),
    MAT.wrap("w56-wrap-crimson","#6e1c22","#420e12","#b04048"), 0,-.21,0));
  [-.05,-.37].forEach(y=>g.add(part(TORH(.033,.006), MAT.copper(), 0,y,0, {rx:Math.PI/2})));
  /* 門閂柄頭：倒角銅塊＋刻環＋大寶石（clearcoat）＋爪鑲 */
  g.add(part(kernel.RB(.11,.09,.07,.016), MAT.copper(), 0,-.42,0));
  g.add(part(TORH(.042,.005), MAT.brass(), 0,-.42,.037));
  g.add(part(new kernel.THREE.OctahedronGeometry(.036,1), MAT.gem(0xffa63e),
    0,-.42,.045, {sy:1.3,sz:.6}));
  [[-.045,-.385],[.045,-.385],[-.045,-.455],[.045,-.455]].forEach(p=>
    g.add(part(kernel.SPH(.008,14,10), MAT.brass(), p[0],p[1],.037, {sz:.55})));
  return g;
}
function buildVariants(){
  if(built || !kernel.rig || !kernel.rig.sword) return;
  const sword = kernel.rig.sword;
  const starter = new kernel.THREE.Group();
  [...sword.children].forEach(ch => starter.add(ch));   // 既有直劍整組搬入
  starter.userData.blade = sword.userData.blade;
  sword.add(starter);
  variants = { "watch-sword":starter, "nightwell-dagger":buildDagger(),
    "patrol-spear":buildSpear(), "gatekeeper-greatsword":buildGreatsword() };
  Object.entries(variants).forEach(([id,g])=>{ if(id!=="watch-sword") sword.add(g); });
  built = true;
}
function applyModel(){
  buildVariants();
  const w = currentWeapon();
  Object.entries(variants).forEach(([id,g])=>{ g.visible = id === w.id; });
  const v = variants[w.id];
  if(v && v.userData.blade) kernel.rig.sword.userData.blade = v.userData.blade;
  kernel.weaponTrailColor = w.trail;
  kernel.weaponTipY = w.tipY;
}

/* ── 購買／切換／掉落 ── */
function buyWeapon(id, priceOverride){
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可購買武器",2.4); return false;
  }
  if(!WEAPONS56.some(x => x.id === id)) return false;
  const w = byId(id), st = state();
  if(weaponOwned(id)){ kernel.toast("已持有「"+w.name+"」，到選單裝備頁切換",2.6); return false; }
  /* 交易面板親密度/殺價折扣價由此扣款（不可先以原價檢查、再退差額） */
  const price = Number.isFinite(priceOverride)
    ? Math.max(0, Math.min(w.price, Math.round(priceOverride))) : w.price;
  if((st.coins||0) < price){ kernel.toast("珂爾不夠（"+w.name+" "+price+" 珂爾）",2.4); return false; }
  st.coins -= price;
  st.ownedWeapons.push(id);
  if(kernel.SFX) kernel.SFX.coin();
  kernel.toast("買入「"+w.name+"」· 點「裝備」立刻換上（數值與外觀同步）",3.2);
  persist();
  return true;
}
function equipWeapon(id){
  if(!WEAPONS56.some(x => x.id === id)) return false;
  const w = byId(id), st = state();
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可切換武器",2.4); return false;
  }
  if(!weaponOwned(id)){ kernel.toast("尚未持有「"+w.name+"」",2.4); return false; }
  st.equippedWeapon = id;
  applyModel();
  if(kernel.SFX) kernel.SFX.ui();
  kernel.toast("已裝備「"+w.name+"」",2.6);
  persist();
  return true;
}
/* 卸下武器 = 換回起始守望直劍（不做空手狀態，揮劍模型/判定恆有一把）；
   數值立刻回到基準，卸下的武器才可賣回。Boss 戰中不可更換。 */
function unequipWeapon(){
  const st = state();
  if(st.equippedWeapon === "watch-sword") return false;
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可切換武器",2.4); return false;
  }
  const prev = byId(st.equippedWeapon);
  st.equippedWeapon = "watch-sword";
  applyModel();
  if(kernel.SFX) kernel.SFX.ui();
  kernel.toast("已卸下「"+prev.name+"」，換回守望直劍",2.6);
  persist();
  return true;
}
function grantWeapon(id){           // Boss 掉落：已持有不重複、不自動切換
  if(!WEAPONS56.some(x => x.id === id)) return false;
  const st = state();
  if(!st.ownedWeapons.includes(id)){ st.ownedWeapons.push(id); persist(); return true; }
  return false;
}

export function register(context){
  kernel = context;
  kernel.WEAPONS56 = WEAPONS56;
  kernel.weaponCatalog = () => WEAPONS56;
  kernel.currentWeapon = currentWeapon;
  kernel.weaponStats = weaponStats;
  kernel.weaponOwned = weaponOwned;
  kernel.buyWeapon = buyWeapon;
  kernel.equipWeapon = equipWeapon;
  kernel.unequipWeapon = unequipWeapon;
  kernel.grantWeapon = grantWeapon;
}
export async function init(context){
  kernel = context;
  state();          // 舊存檔補起始武器
  applyModel();     // rig 已由 player.js 建立（main 順序在後）
  persist();
}
