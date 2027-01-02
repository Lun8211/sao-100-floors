/**
 * 第 56 層 帕尼村與巨樹古道 — 玩法系統（世界大擴充）
 * 職責：金幣/物品/買賣、石匠鑿石節奏小遊戲、夜井打水/聽歌/許願/井底、
 *       糧倉搬箱計數、商隊護送任務、寶箱/石碑/觀景收集、可控物件開關、
 *       全部擴充互動點（expansionPrompt）與按鍵路由（expansionKey）、存檔。
 * 依賴（kernel 共享）：EXP56, P, SFX, V3, buildings, buildingAt, burst, clamp,
 *   escortState, expUI, explore, groundH, lulu, masonStatue, night, npcs, playLullaby,
 *   ringBell, rr, rng, scene, spawnNote, startDialogue, subtitle, toast,
 *   updateExploration, updateInteriors, updateVillageLife, updateWell, watchBell, wellState
 * 匯出（kernel 共享）：expState, expansionPrompt, expansionKey, updateExpansion,
 *   rhythmHit, cancelMinigame, rhythmJudge, buyItem, sellItem, startEscort,
 *   startChiselGame, startWellDraw, openChestById, resetExpansionSave
 *
 * 接入點：combat.js updatePrompts 先問 expansionPrompt；input.js 先問
 * expansionKey（節奏命中/地圖/Esc）；loop.js 每幀呼叫 updateExpansion。
 */

let kernel, points = [], rhythm = null, carryMesh = null, crateSpawns = [], questPillar = null;
let trackerT = 0, escortWarnT = 0; // 追蹤列/護送警告計時
const SAVE_KEY = "sao56-expansion-v1";

function save(){
  try{
    const st = kernel.expState, ex = kernel.explore;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coins:st.coins, inventory:st.inventory, escortDone:st.escortDone,
      ownedWeapons:st.ownedWeapons||["watch-sword"], equippedWeapon:st.equippedWeapon||"watch-sword",
      materials:st.materials||{}, affinity:st.affinity||{}, chatAt:st.chatAt||{},
      ownedArmors:st.ownedArmors||["cloth-wrap"], equippedArmor:st.equippedArmor||{body:"cloth-wrap"},
      tradeSeen:st.tradeSeen||{},
      lang:st.lang||"zh", daily:st.daily||{}, life:st.life||{},
      quests:st.quests||{},
      clueLullaby:st.clueLullaby, statueStage:st.statueStage,
      chests:ex.chests.filter(c=>c.opened).map(c=>c.id),
      stelae:ex.stelae.filter(s=>s.done).map(s=>s.id),
      views:ex.viewpoints.filter(v=>v.done).map(v=>v.id),
    }));
  }catch(e){}
}
function load(){ try{ return JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); }catch(e){ return null; } }
function refresh(){ if(kernel.expUI) kernel.expUI.refresh(); }
function addCoins(n, why){
  kernel.expState.coins = Math.max(0, kernel.expState.coins + n);
  if(n>0 && kernel.SFX) kernel.SFX.coin();
  if(why) kernel.toast(why+"　珂爾 "+(n>=0?"+":"")+n, 3.2);
  save(); refresh();
}
function addItem(name, n){
  const inv = kernel.expState.inventory;
  inv[name] = (inv[name]||0) + (n||1);
  save(); refresh();
}

/* ── 節奏判定（純函數，邏輯測試直接驗）── */
function rhythmJudge(offsetSec, cfg){
  const a = Math.abs(offsetSec);
  if(a <= cfg.perfect) return "perfect";
  if(a <= cfg.good) return "good";
  return "miss";
}
/* ── 互動點高度判定（純函數，邏輯測試直接驗）──
   |Δy| 必須 < 1.8：井底（floorY -3.3）不觸發井口打水、2F 閣樓
   （floorY+2.72）不觸發 1F 櫃台；門點更嚴，半徑與 |Δy| 皆 1.6m。 */
export const INTERACT_DY = 1.8;
export const DOOR_RANGE = 1.6;
export function pointInRange(p, pos){
  if(!p || !pos) return false;
  const dy = p.dy==null ? INTERACT_DY : p.dy;
  return Math.hypot(pos.x-p.x, pos.z-p.z) < p.r &&
    Math.abs(pos.y-(p.y||0)) < dy;
}
export function pickPoint(points, pos){
  let best = null, bd = 1e9;
  for(const p of points){
    if(p.when && !p.when()) continue;
    if(!pointInRange(p, pos)) continue;
    const d = Math.hypot(pos.x-p.x, pos.z-p.z) - (p.pri||0);
    if(d < bd){ bd = d; best = p; }
  }
  return best ? {point:best, dist:bd} : null;
}
export function doorLabel(b, pos){
  const open = b.door.open > .5;
  const l = pos && b.toLocal ? b.toLocal(pos.x, pos.z) : null;
  const inside = !!(l && Math.abs(l.x) < b.w/2 && l.z < 0 && l.z > -b.d-.3);
  if(inside) return (open ? "關門 · 離開" : "推開門 · 離開") + b.name;
  return (open ? "關上" : "推開") + b.name + "的門";
}
function startRhythm(kind){
  const cfg = kind==="chisel" ? kernel.EXP56.chisel : kernel.EXP56.wellDraw;
  rhythm = {kind:kind, cfg:cfg, total:cfg.notes, done:0, perfect:0, good:0, miss:0,
    t0:kernel.perfTime+.55, pass:0, hitPass:-1};
  if(kind==="chisel" && kernel.masonStatue){
    kernel.masonStatue.stage = 0;
    kernel.masonStatue.stages.forEach((m,i)=>m.visible = i===0);
  }
  if(kind==="well" && kernel.wellState) kernel.wellState.bucketTarget = .18;
  kernel.expUI.rhythmShow(
    kind==="chisel" ? "鑿石 · 節奏敲擊" : "夜井打水 · 搖轆轤",
    (kind==="chisel" ? "照石匠的節奏敲出石像" : "照節奏搖轆轤把水桶提上來")+
    "（0 / "+cfg.notes+"）");
  kernel.toast(kind==="chisel" ? "石匠：手腕放鬆，聽石頭的聲音。" : "握住搖柄，節奏別亂。", 2.6);
}
function passTime(k){ return rhythm.t0 + rhythm.cfg.period*.25 + k*rhythm.cfg.period/2; }
function rhythmHit(){
  if(!rhythm) return false;
  const now = kernel.perfTime;
  let k = Math.round((now - rhythm.t0 - rhythm.cfg.period*.25) / (rhythm.cfg.period/2));
  k = kernel.clamp(k, 0, rhythm.total-1);
  if(k === rhythm.hitPass) return true;
  const judge = rhythmJudge(now - passTime(k), rhythm.cfg);
  rhythm.hitPass = k;
  applyRhythmJudge(judge);
  return true;
}
function applyRhythmJudge(judge){
  const r = rhythm; if(!r) return;
  r.done++;
  if(judge==="perfect") r.perfect++; else if(judge==="good") r.good++; else r.miss++;
  kernel.expUI.rhythmFlash(judge==="perfect"?"完美":judge==="good"?"好":"偏了", judge);
  const hits = r.perfect + r.good;
  if(r.kind==="chisel"){
    if(kernel.SFX) kernel.SFX.chisel(judge==="perfect");
    const st = kernel.masonStatue;
    if(st){
      if(judge!=="miss") kernel.burst(new kernel.V3(st.x, st.y+1.5, st.z),
        judge==="perfect"?26:14, {cols:[0xffc26a,0xd8c9a4,0xffffff], s0:1, s1:4.5, g:8, life:.7});
      const stage = hits >= r.total*.72 ? 2 : hits >= r.total*.36 ? 1 : 0;
      if(stage !== st.stage){
        st.stage = stage;
        st.stages.forEach((m,i)=>m.visible = i===stage);
        kernel.expState.statueStage = stage;
        kernel.toast(stage===2 ? "石像輪廓出來了！" : "石坯開始成形…", 2.4);
      }
    }
  }else{
    if(kernel.SFX){ kernel.SFX.crank(); if(judge!=="miss") kernel.SFX.splash(false); }
    const ws = kernel.wellState;
    if(ws){
      ws.crankVel += judge==="perfect" ? 7.5 : judge==="good" ? 5.5 : 1.6;
      ws.bucketTarget = .18 + .82*(hits/r.total);
      if(judge!=="miss") kernel.burst(new kernel.V3(ws.x, ws.gy+1.15, ws.z), 12,
        {cols:[0x9fe4f4,0xbdf0fa,0xffffff], s0:.8, s1:3, g:7, life:.7});
    }
  }
  if(r.done >= r.total) finishRhythm();
}
function finishRhythm(){
  const r = rhythm; rhythm = null;
  kernel.expUI.rhythmHide();
  const score = r.perfect*2 + r.good, max = r.total*2, ratio = score/max;
  if(r.kind==="chisel"){
    const grade = ratio>=.88?"S":ratio>=.68?"A":ratio>=.42?"B":"C";
    const reward = kernel.EXP56.chisel.rewards[grade];
    kernel.subtitle("石匠", grade==="S" ? "好手藝！這尊像能立在村口了。" :
      grade==="A" ? "不錯，石頭聽你的話。" : grade==="B" ? "有模有樣，再練練手腕。" :
      "別灰心，石頭本來就固執。", 4.2);
    if(kernel.SFX) kernel.SFX.success();
    addCoins(reward, "鑿石評分 "+grade+"（完美 "+r.perfect+"／好 "+r.good+"／偏 "+r.miss+"）");
    kernel.expState.questText = "鑿石完成 · 評分 "+grade+"（可再挑戰）";
  }else{
    if(kernel.wellState) kernel.wellState.bucketTarget = 1;
    if(kernel.SFX) kernel.SFX.splash(true);
    addItem("夜井甜水", 1);
    kernel.P.stamina = kernel.P.maxStamina;
    kernel.subtitle("", kernel.night>.55 ? "夜井的水甜得像歌。耐力回復，取得夜井甜水。" :
      "水桶滿了。取得夜井甜水，耐力回復。", 4);
    addCoins(kernel.EXP56.wellDraw.reward, "打水工錢");
    kernel.expState.questText = "打水完成 · 井邊還能聽歌/許願/下井底";
  }
  save(); refresh();
}
function cancelMinigame(){
  if(!rhythm) return false;
  const kind = rhythm.kind; rhythm = null;
  kernel.expUI.rhythmHide();
  if(kind==="well" && kernel.wellState) kernel.wellState.bucketTarget = .18;
  kernel.toast("先停手，隨時可以再來。", 2.2);
  return true;
}
function updateRhythm(){
  if(!rhythm) return;
  /* 走離互動點自動取消（原會鎖住提示直到打完，屬互動卡死） */
  const anchor = rhythm.kind==="chisel" ? kernel.masonStatue : kernel.wellState;
  if(anchor && Math.hypot(kernel.P.pos.x-anchor.x, kernel.P.pos.z-anchor.z) > 6.5){
    cancelMinigame(); return;
  }
  const now = kernel.perfTime, cfg = rhythm.cfg;
  const phase = ((now - rhythm.t0)/cfg.period) % 1;
  const pos = phase < .5 ? phase*2 : 2-phase*2;
  kernel.expUI.rhythmSet(kernel.clamp(pos,0,1));
  // 過了判定窗還沒敲 = 偏了
  while(rhythm && rhythm.pass < rhythm.total && now > passTime(rhythm.pass) + cfg.good){
    const pass = rhythm.pass;
    if(rhythm.hitPass !== pass) applyRhythmJudge("miss");
    if(!rhythm) return;               // 最後一拍結算後 rhythm 已清空
    rhythm.pass = pass + 1;
  }
}

/* ── 買賣 ── */
function buyItem(id){
  const item = kernel.EXP56.shop.find(i=>i.id===id);
  const st = kernel.expState;
  if(!item || st.coins < item.price){ kernel.toast("珂爾不夠。", 2.2); return false; }
  st.coins -= item.price;
  if(id==="ration"){ kernel.P.hp = Math.min(kernel.P.maxHp, kernel.P.hp+35); kernel.toast("吃下松脂乾糧 · HP +35", 2.6); }
  else if(id==="well-water"){ kernel.P.stamina = kernel.P.maxStamina; kernel.toast("喝下夜井甜水 · 耐力全滿", 2.6); }
  else { addItem(item.name, 1); kernel.toast("買入 "+item.name+"（交易面板「持有物品」可使用）", 2.8); }
  if(kernel.SFX) kernel.SFX.coin();
  save(); refresh();
  return true;
}
function sellItem(name){
  const price = kernel.EXP56.sellPrices[name];
  const have = (kernel.expState.materials && kernel.expState.materials[name]) ||
    (kernel.P.loot && kernel.P.loot[name]) || 0;
  if(!price || !(have>0)) return false;
  if(kernel.sellMaterial) return kernel.sellMaterial("雲帆商隊領隊", name, 1);
  kernel.P.loot[name]--;
  if(kernel.P.loot[name]<=0) delete kernel.P.loot[name];
  addCoins(price, "賣出 "+name);
  return true;
}

/* ── 護送任務 ── */
function startEscort(){
  const st = kernel.expState;
  if(st.escortDone){ kernel.toast("護送委託已完成，領隊在櫃台道謝。", 3); return false; }
  if(kernel.escortState && kernel.escortState.stage==="follow"){
    kernel.toast("護送進行中：帶領隊到東邊要塞路口光柱處。", 3.2); return false;
  }
  kernel.escortState = {stage:"follow"};
  const t = kernel.EXP56.escort.to;
  if(!questPillar){
    questPillar = new kernel.THREE.Mesh(
      new kernel.THREE.CylinderGeometry(.5,.8,11,14,1,true),
      new kernel.THREE.MeshBasicMaterial({color:0xffd75e, transparent:true, opacity:.22,
        depthWrite:false, blending:kernel.THREE.AdditiveBlending, side:kernel.THREE.DoubleSide}));
    questPillar.position.set(t.x, kernel.groundH(t.x,t.z)+5.5, t.z);
    kernel.scene.add(questPillar);
  }
  questPillar.visible = true;
  st.questText = "護送雲帆領隊到要塞路口光柱（別離太遠）";
  kernel.subtitle("雲帆商隊領隊", "人和貨，一起回來。路上野犬多，你走前面，我跟著。", 4.6);
  kernel.toast("接下護送委託", 3);
  refresh();
  return true;
}
function updateEscort(dt){
  if(!kernel.escortState || kernel.escortState.stage!=="follow") return;
  const merchant = kernel.npcs.find(n=>n.name==="雲帆商隊領隊");
  const t = kernel.EXP56.escort.to;
  if(questPillar) questPillar.material.opacity = .16+Math.sin(kernel.perfTime*2.4)*.07;
  if(!merchant) return;
  const dMerchant = Math.hypot(merchant.pos.x-t.x, merchant.pos.z-t.z);
  const dPlayer = Math.hypot(kernel.P.pos.x-t.x, kernel.P.pos.z-t.z);
  const dApart = Math.hypot(kernel.P.pos.x-merchant.pos.x, kernel.P.pos.z-merchant.pos.z);
  escortWarnT = Math.max(0, escortWarnT-dt);
  if(dApart > kernel.EXP56.escort.waitDist && escortWarnT<=0){
    escortWarnT = 14;
    kernel.subtitle("雲帆商隊領隊", "劍士，等等我——貨車跟不上你的衝刺！", 3.6);
  }
  if(dMerchant < 6.5 && dPlayer < 11){
    kernel.escortState = {stage:"done"};
    kernel.expState.escortDone = true;
    if(questPillar) questPillar.visible = false;
    merchant.sched.mode = "route"; merchant.sched.timer = 40;
    kernel.subtitle("雲帆商隊領隊", "到了。要塞的路通了，帕尼村的貨能往下一層送——謝謝你沒丟下我。", 5);
    if(kernel.SFX) kernel.SFX.success();
    addCoins(kernel.EXP56.escort.reward, "護送委託完成");
    kernel.expState.questText = "護送完成 · 自由探索（M 開地圖）";
    save(); refresh();
  }
}

/* ── 糧倉搬箱 ── */
function setupCrateJob(){
  const granary = kernel.buildings.find(b=>b.id==="granary");
  if(!granary) return;
  const spots = [[-1.7,-3.15],[1.2,-4.65],[-1.7,-7.65]]; // 2026-12-29b 糧袋列拉開後，搬箱點放列間走道
  crateSpawns = spots.map(s=>{
    const p = granary.local(s[0], s[1]);
    const g = new kernel.THREE.Group();
    g.position.set(p.x, granary.floorY, p.z); g.rotation.y = granary.ry+.3;
    const c = new kernel.Col();
    c.put(kernel.RB(.78,.62,.78,.02), 0x8a6a42, 0,.32,0,{});
    c.put(kernel.RB(.84,.09,.84,.01), 0x5a4632, 0,.64,0,{});
    c.put(kernel.RB(.1,.7,.05,.01), 0x5a4632, 0,.34,.41,{rz:.7});
    const m = c.mesh(); m.castShadow = true; g.add(m);
    kernel.scene.add(g);
    return {x:p.x, z:p.z, y:granary.floorY, group:g, taken:false};
  });
  carryMesh = new kernel.THREE.Group();
  const cc = new kernel.Col();
  cc.put(kernel.RB(.72,.58,.72,.02), 0x8a6a42, 0,0,0,{});
  cc.put(kernel.RB(.78,.09,.78,.01), 0x5a4632, 0,.32,0,{});
  const cm = cc.mesh(); cm.castShadow = true; carryMesh.add(cm);
  carryMesh.visible = false;
  kernel.scene.add(carryMesh);
  kernel.expState.crateDelivery = granary.local(2.6, 4.6);
}
function pickupCrate(spawn){
  const st = kernel.expState;
  if(st.carrying) return;
  spawn.taken = true; spawn.group.visible = false;
  st.carrying = true;
  if(!st.crateActive){
    st.crateActive = true; st.crateCount = 0;
  }
  st.questText = "搬箱子到糧倉門外貨車（"+st.crateCount+" / "+kernel.EXP56.crateJob.goal+"）";
  kernel.toast("扛起箱子 · 移動變慢，送到糧倉門外貨車旁", 3);
  if(kernel.SFX) kernel.SFX.ui();
  refresh();
}
function dropCrate(){
  const st = kernel.expState;
  if(!st.carrying) return false;
  st.carrying = false;
  const spawn = crateSpawns.find(s=>s.taken);
  if(spawn){ /* 箱子放回玩家腳邊（可再扛起），不消失不卡任務 */
    spawn.taken = false;
    spawn.x = kernel.P.pos.x + Math.sin(kernel.P.yaw)*.9;
    spawn.z = kernel.P.pos.z + Math.cos(kernel.P.yaw)*.9;
    spawn.y = kernel.groundH(spawn.x, spawn.z);
    spawn.group.position.set(spawn.x, spawn.y, spawn.z);
    spawn.group.visible = true;
  }
  kernel.toast("放下糧箱 · 需要時再扛起", 2.2);
  refresh();
  return true;
}
function deliverCrate(){
  const st = kernel.expState;
  if(!st.carrying) return;
  st.carrying = false;
  st.crateCount = (st.crateCount||0)+1;
  // 箱子回到生成點（可重複搬，計數累積）
  const spawn = crateSpawns.find(s=>s.taken);
  if(spawn){ spawn.taken = false; spawn.group.visible = true; }
  if(kernel.SFX) kernel.SFX.success();
  if(st.crateCount >= kernel.EXP56.crateJob.goal){
    st.crateActive = false;
    addCoins(kernel.EXP56.crateJob.reward, "糧倉搬運完成 "+st.crateCount+" 箱");
    kernel.subtitle("井邊村民", "五箱都齊了，冬天不怕餓肚子。謝謝你，劍士。", 4.2);
    st.questText = "搬運完成 · 自由探索（M 開地圖）";
    st.crateCount = 0;
  }else{
    kernel.toast("已送達 "+st.crateCount+" / "+kernel.EXP56.crateJob.goal+" 箱", 2.8);
    st.questText = "搬箱子到糧倉門外貨車（"+st.crateCount+" / "+kernel.EXP56.crateJob.goal+"）";
  }
  refresh();
}

/* ── 收集 ── */
function openChest(ch){
  if(ch.opened){ kernel.toast(ch.name+"（已開啟）", 2); return; }
  ch.opened = true;
  kernel.burst(new kernel.V3(ch.x, ch.y+1.0, ch.z), 42,
    {cols:[0xffd75e,0xffe9a8,0xffffff], s0:1.2, s1:5, g:5, life:1.1});
  if(kernel.SFX) kernel.SFX.success();
  addItem(ch.item, 1);
  addCoins(ch.coins, ch.name+" · 取得 "+ch.item);
  kernel.expState.questText = "發現"+ch.name+"（M 看收集進度）";
  save(); refresh();
}
function rubStele(s){
  if(s.done){ kernel.subtitle(s.name, s.text, 4); return; }
  s.done = true;
  if(kernel.SFX) kernel.SFX.echo();
  kernel.burst(new kernel.V3(s.x, s.y+1.8, s.z), 24,
    {cols:[0x7fd4e8,0xbdf0fa,0xffffff], s0:.8, s1:3.4, g:-1, life:1.2});
  kernel.subtitle("拓印 · "+s.name, s.text, 5);
  kernel.toast("石碑拓印圖鑑 +1（M 查看）", 3);
  save(); refresh();
}
function visitViewpoint(v){
  if(!v.done){
    v.done = true;
    if(kernel.SFX) kernel.SFX.success();
    kernel.toast("觀景點收集 · "+v.name, 3.4);
    save(); refresh();
  }
  kernel.subtitle(v.name, v.text, 4.8);
  /* 觀景點望遠鏡：鏡頭拉近環視（view-watch/view-tree 無三腳架本體，
     以觀景點座標為眼位同樣有效；巨樹台另有 combat 的專屬提示） */
  if(kernel.startTelescope && v.id!=="view-tree")
    kernel.startTelescope(v.x, v.y+1.55, v.z, Math.atan2(-v.x,-v.z), v.name+"望遠鏡");
}

/* ── 互動點註冊 ── */
function addPoint(p){ points.push(p); return p; }
function buildPoints(){
  points = [];
  const st = kernel.expState;
  // 建築門
  kernel.buildings.forEach(b=>{
    addPoint({id:"door-"+b.id, x:b.door.cx, y:b.floorY, z:b.door.cz,
      r:DOOR_RANGE, dy:DOOR_RANGE,
      label:()=>doorLabel(b, kernel.P && kernel.P.pos),
      fn:()=>{ b.door.holdT = 5; b.door.holdOpen = !(b.door.open>.5); }});
  });
  const byId = id=>kernel.buildings.find(b=>b.id===id);
  const mason = byId("mason-shop"), granary = byId("granary"),
    station = byId("station-hall"), gatekeeper = byId("gatekeeper-cottage"),
    lodge = byId("council-lodge");
  if(kernel.masonStatue) addPoint({id:"chisel", x:kernel.masonStatue.x, y:kernel.masonStatue.y,
    z:kernel.masonStatue.z, r:3.1, label:()=>"鑿石小遊戲 · 節奏敲出石像",
    fn:()=>startRhythm("chisel")});
  if(station){
    const counter = station.local(0, -station.d+2.3);
    addPoint({id:"shop", x:counter.x, y:station.floorY, z:counter.z, r:3.4,
      label:()=>"雲帆櫃台 · 與領隊交易/護送委託", fn:()=>{ if(kernel.openTradeByName&&kernel.openTradeByName("雲帆商隊領隊"))return; kernel.expUI.showShop(); }});
  }
  if(gatekeeper){
    const table = gatekeeper.local(.15,-7.6);
    addPoint({id:"story", x:table.x, y:gatekeeper.floorY, z:table.z, r:3,
      label:()=>"聽守門人說故事 · 搖籃曲線索",
      fn:()=>{
        st.clueLullaby = true; save();
        kernel.subtitle("守門人", "露露的歌是她媽媽教的。夜裡在井邊聽完，再對井口哼——大蛇會做夢，夢裡沒有獵物。", 6);
        kernel.toast("取得線索 · 夜井聽歌", 3.4);
      }});
  }
  if(lodge){
    const table = lodge.local(.35,-8.0);
    addPoint({id:"lodge-map", x:table.x, y:lodge.floorY, z:table.z, r:3.2,
      label:()=>"看攻略組宿舍地圖",
      fn:()=>kernel.subtitle("攻略組宿舍", "地圖上兩條路：一條引怪入村，一條先取得村民信任。宿舍的床，睡的是輪班的人。", 5)});
  }
  if(granary){
    crateSpawns.forEach((spawn,i)=>{
      addPoint({id:"crate-"+i, x:spawn.x, y:spawn.y, z:spawn.z, r:2.7,
        when:()=>!spawn.taken && !st.carrying,
        label:()=>"扛起糧箱（搬運計數）", fn:()=>pickupCrate(spawn)});
    });
    const d = st.crateDelivery;
    addPoint({id:"crate-deliver", x:d.x, y:kernel.groundH(d.x,d.z), z:d.z, r:3.4,
      when:()=>st.carrying,
      label:()=>"把糧箱放上貨車（"+(st.crateCount||0)+" / "+kernel.EXP56.crateJob.goal+"）",
      fn:deliverCrate});
  }
  // 夜井：打水/聽歌/許願/活板門
  const ws = kernel.wellState;
  if(ws){
    addPoint({id:"well-draw", x:ws.x+2.1, y:ws.gy, z:ws.z+1.2, r:3.2,
      label:()=>"搖轆轤打水（節奏小遊戲）", fn:()=>startRhythm("well")});
    addPoint({id:"well-listen", x:ws.x-2.3, y:ws.gy, z:ws.z-1.4, r:3.2,
      label:()=>kernel.night>.55 ? "井邊聽歌 · 回聲" : "俯身聽井底回聲",
      fn:()=>{
        ws.echoT = 3.6;
        if(kernel.SFX) kernel.SFX.echo();
        for(let i=0;i<7;i++) kernel.spawnNote(new kernel.V3(ws.x, ws.gy+1.4, ws.z));
        if(kernel.night>.55){
          kernel.subtitle("夜井", st.clueLullaby ?
            "歌聲落進井裡，又從峽谷那頭回來。鐵甲的呼吸，慢了。" :
            "井邊有小女孩的歌聲。守門人或許知道這首歌的來歷。", 5);
          if(kernel.playLullaby) kernel.playLullaby();
        }else kernel.subtitle("夜井", "井底傳來水滴的回聲，像很遠很遠的歌。夜裡來聽，會不一樣。", 4.6);
      }});
    addPoint({id:"well-wish", x:ws.x+.6, y:ws.gy, z:ws.z+2.35, r:3,
      label:()=>"投幣許願（"+kernel.EXP56.wishCost+" 珂爾）",
      fn:()=>{
        if(st.coins < kernel.EXP56.wishCost){ kernel.toast("珂爾不夠許願。", 2.4); return; }
        st.coins -= kernel.EXP56.wishCost;
        ws.wishT = 2.6;
        if(kernel.SFX){ kernel.SFX.coin(); setTimeout(()=>kernel.SFX && kernel.SFX.splash(false), 650); }
        kernel.burst(new kernel.V3(ws.x, ws.gy+1.3, ws.z), 30,
          {cols:[0xffd75e,0xffe9a8,0x9fe4f4], s0:.8, s1:3.6, g:-2, life:1.4});
        const roll = kernel.rng();
        if(roll < .4){ kernel.P.hp = kernel.P.maxHp; kernel.toast("許願 · 井水祝福 HP 全滿", 3.4); }
        else if(roll < .75){ kernel.P.stamina = kernel.P.maxStamina; kernel.toast("許願 · 山風祝福 耐力全滿", 3.4); }
        else addCoins(16, "許願 · 井底閃了一下");
        save(); refresh();
      }});
    addPoint({id:"well-hatch", x:ws.hatch.x, y:kernel.groundH(ws.hatch.x,ws.hatch.z), z:ws.hatch.z, r:3,
      label:()=>ws.hatchTarget>.5 ? "關上井底活板門" : "掀開活板門 · 下井底探索",
      fn:()=>{
        ws.hatchTarget = ws.hatchTarget>.5 ? 0 : 1;
        if(kernel.SFX) kernel.SFX.creak();
        kernel.toast(ws.hatchTarget ? "活板門開了，梯子通往井底石室" : "活板門關上了", 3);
      }});
  }
  if(ws && ws.inscription){
    const ins = ws.inscription;
    addPoint({id:"well-inscription", x:ins.x, y:ins.y-1.42, z:ins.z, r:3.1,
      label:()=>"閱讀井底古石刻",
      fn:()=>{
        const first = !st.clueWellInscription;
        st.clueWellInscription = true; save();
        if(kernel.SFX) kernel.SFX.echo();
        for(let i=0;i<5;i++) kernel.spawnNote(new kernel.V3(ins.x, ins.y+.4, ins.z));
        kernel.subtitle("井底古石刻",
          "刻線是五線譜，蛇紋伏在譜下，月紋在右上：「歌落井底，蛇入夢鄉；" +
          "守井的孩子唱，鐵甲的心就軟。」——露露的搖籃曲，原來是給 Geocrawler 的安眠咒，" +
          "比帕尼村還老。" + (st.clueLullaby
            ? "（與守門人說的對上了：聽完三段，再對井口哼。）"
            : "（守門人或許知道這首歌的聽法。）"), 7);
        if(first) kernel.toast("取得線索 · 井底石刻（搖籃曲與 Geocrawler）", 3.6);
      }});
  }
  // 瞭望台警鐘（台上 + 台下拉繩）
  if(kernel.watchBell){
    addPoint({id:"bell-deck", x:kernel.watchBell.x, y:4.46, z:kernel.watchBell.z, r:3.2,
      label:()=>"敲瞭望台警鐘", fn:()=>kernel.expUI.showBell()});
    addPoint({id:"bell-rope", x:kernel.watchBell.x+1.2,
      y:kernel.groundH(kernel.watchBell.x+1.2,kernel.watchBell.z),
      z:kernel.watchBell.z, r:3.2,
      label:()=>"拉警鐘繩", fn:()=>kernel.expUI.showBell()});
  }
  // 收集
  kernel.explore.chests.forEach(ch=>{
    addPoint({id:ch.id, x:ch.x, y:ch.y, z:ch.z, r:3,
      when:()=>ch.id!=="chest-secret" || (kernel.explore.devices && kernel.explore.devices.secretDoor.open), // 門未開不搶石鈕提示
      label:()=>ch.opened ? ch.name+"（已開啟）" : "開啟"+ch.name,
      fn:()=>openChest(ch)});
  });
  kernel.explore.stelae.forEach(s=>{
    addPoint({id:s.id, x:s.x, y:s.y, z:s.z, r:3.2,
      label:()=>s.done ? "重讀"+s.name : "拓印"+s.name, fn:()=>rubStele(s)});
  });
  kernel.explore.viewpoints.forEach(v=>{
    addPoint({id:v.id, x:v.x, y:v.y, z:v.z, r:3.6,
      label:()=>v.done ? "眺望 · "+v.name : "觀景點 · "+v.name, fn:()=>visitViewpoint(v)});
  });
  // 可控物件
  const d = kernel.explore.devices;
  const toggle = (dev, name, onText, offText)=>()=>{
    dev.on = !dev.on;
    if(kernel.SFX) kernel.SFX.creak();
    kernel.toast(name+(dev.on?" · "+onText:" · "+offText), 3);
  };
  addPoint({id:"windmill", x:d.windmill.lever.x, y:d.windmill.y, z:d.windmill.lever.z, r:3.2,
    label:()=>d.windmill.on ? "停下風車" : "轉動風車",
    fn:toggle(d.windmill, "風車", "葉片迎風轉動", "緩緩停下")});
  addPoint({id:"waterwheel", x:d.waterwheel.lever.x, y:d.waterwheel.y, z:d.waterwheel.lever.z, r:3.2,
    label:()=>d.waterwheel.on ? "停下水車" : "轉動水車",
    fn:toggle(d.waterwheel, "水車", "水聲嘩嘩，池面起漣漪", "停了下來")});
  addPoint({id:"campfire", x:d.campfire.x, y:d.campfire.y, z:d.campfire.z, r:3.2,
    label:()=>d.campfire.on ? "熄滅篝火" : "點燃篝火",
    fn:()=>{
      d.campfire.on = !d.campfire.on;
      if(kernel.SFX) kernel.SFX.splash(false);
      kernel.toast(d.campfire.on ? "篝火燃起，暖意散開" : "篝火熄滅，只剩餘燼", 3);
      if(d.campfire.on) kernel.P.hp = Math.min(kernel.P.maxHp, kernel.P.hp+8);
    }});
  d.lamps.forEach((lamp,i)=>{
    addPoint({id:"lamp-"+i, x:lamp.x, y:lamp.y, z:lamp.z, r:3,
      label:()=>lamp.on ? "熄滅路燈" : "點亮路燈",
      fn:toggle(lamp, "路燈", "燈火亮起", "熄滅了")});
  });
  addPoint({id:"secret-door", x:d.secretDoor.lever.x, y:d.secretDoor.y, z:d.secretDoor.lever.z, r:3.2, pri:1.2,
    label:()=>d.secretDoor.open ? "關閉機關門" : "按下水晶石鈕 · 機關門",
    fn:()=>{
      d.secretDoor.open = !d.secretDoor.open;
      if(kernel.SFX){ kernel.SFX.creak(); kernel.SFX.echo(); }
      kernel.toast(d.secretDoor.open ? "石門橫滑，密室露出來了" : "石門合上，岩壁如初", 3.4);
    }});
  addPoint({id:"lift", x:d.lift.lever.x, y:d.lift.y, z:d.lift.lever.z, r:3.4,
    label:()=>d.lift.up ? "降下升降台" : "升起升降台（站上去再拉桿也可）",
    fn:()=>{
      d.lift.up = !d.lift.up;
      if(kernel.SFX) kernel.SFX.creak();
      kernel.toast(d.lift.up ? "升降台往牆上走道升起" : "升降台降回地面", 3.2);
    }});
  addPoint({id:"lift-ride", x:d.lift.x, y:d.lift.highY, z:d.lift.z, r:2.6,
    when:()=>d.lift.up,
    label:()=>"拉桿降下升降台",
    fn:()=>{ d.lift.up = false; if(kernel.SFX) kernel.SFX.creak(); }});
  addPoint({id:"drawbridge", x:d.drawbridge.lever.x, y:d.drawbridge.y, z:d.drawbridge.lever.z, r:3.4,
    label:()=>d.drawbridge.raised ? "放下吊橋" : "升起吊橋",
    fn:()=>{
      d.drawbridge.raised = !d.drawbridge.raised;
      if(kernel.SFX) kernel.SFX.creak();
      kernel.toast(d.drawbridge.raised ? "吊橋升起，池面倒影晃動" : "吊橋放下，可以過池了", 3.2);
    }});
}

function expansionPrompt(){
  if(!kernel.P || !kernel.P.started || rhythm) return null;
  /* 家具互動（床/椅/櫃/物品/長凳）與既有互動點最近者優先 */
  const furn = kernel.furniturePrompt ? kernel.furniturePrompt() : null;
  if(kernel.furniturePose && furn) return furn;
  const picked = pickPoint(points, kernel.P.pos);
  if(!picked) return furn;
  const best = picked.point;
  const exp = {txt:best.label(), dist:picked.dist,
    target:new kernel.V3(best.x, (best.y||0)+1.5, best.z), fn:best.fn};
  return (furn && furn.dist < exp.dist - .15) ? furn : exp;
}

function expansionKey(code){
  if(rhythm){
    if(code==="Space" || code==="KeyE" || code==="KeyF" || code==="Enter"){
      rhythmHit(); return true;
    }
    if(code==="Escape"){ cancelMinigame(); return true; }
    return false;
  }
  if(code==="KeyM" && kernel.P && kernel.P.started){
    kernel.expUI.showMap(); return true;
  }
  if(code==="Escape" && kernel.telescopeActive){
    kernel.stopTelescope(); return true;
  }
  if(code==="Escape" && kernel.tradeUI && (kernel.tradeUI.panelOpen() || kernel.tradeUI.choiceOpen())){
    kernel.tradeUI.close(); return true;
  }
  if(code==="Escape" && kernel.expUI && kernel.expUI.panelOpen()){
    kernel.expUI.closePanel(); return true;
  }
  return false;
}

function updateExpansion(dt, time){
  if(kernel.updateInteriors) kernel.updateInteriors(dt, time);
  if(kernel.updateWell) kernel.updateWell(dt, time);
  if(kernel.updateExploration) kernel.updateExploration(dt, time);
  if(kernel.updateVillageLife) kernel.updateVillageLife(dt);
  updateRhythm();
  updateEscort(dt);
  const st = kernel.expState;
  if(carryMesh){
    carryMesh.visible = !!st.carrying;
    if(st.carrying){
      const f = new kernel.V3(Math.sin(kernel.P.yaw),0,Math.cos(kernel.P.yaw));
      carryMesh.position.copy(kernel.P.pos).addScaledVector(f,.62);
      carryMesh.position.y = kernel.P.pos.y+1.02+Math.sin(time*7)*.03;
      carryMesh.rotation.y = kernel.P.yaw;
    }
  }
  kernel.carrySlow = st.carrying ? .55 : 1;
  trackerT -= dt;
  if(trackerT <= 0){ trackerT = .3; refresh(); }
}

function resetExpansionSave(){
  try{ localStorage.removeItem(SAVE_KEY); }catch(e){}
}

export function register(context) {
  kernel = context;
  kernel.INTERACT_DY = INTERACT_DY;
  kernel.expansionPrompt = expansionPrompt;
  kernel.expansionKey = expansionKey;
  kernel.updateExpansion = updateExpansion;
  kernel.rhythmHit = rhythmHit;
  kernel.rhythmState = ()=>rhythm;
  kernel.cancelMinigame = cancelMinigame;
  kernel.dropCrate = dropCrate;
  kernel.rhythmJudge = rhythmJudge;
  kernel.buyItem = buyItem;
  kernel.sellItem = sellItem;
  kernel.startEscort = startEscort;
  kernel.startChiselGame = ()=>startRhythm("chisel");
  kernel.startWellDraw = ()=>startRhythm("well");
  kernel.openChestById = id=>{
    const ch = kernel.explore.chests.find(c=>c.id===id);
    if(ch) openChest(ch);
    return ch;
  };
  kernel.resetExpansionSave = resetExpansionSave;
  kernel.addInteractPoint = p=>{ points.push(p); return p; }; /* 野外擴充採集點等後加互動點 */
  kernel.saveExpansion = save;
}

export async function init(context) {
  kernel = context;
  const saved = load();
  kernel.expState = {
    coins: saved && typeof saved.coins==="number" ? saved.coins : kernel.EXP56.startCoins,
    inventory: (saved && saved.inventory) || {},
    escortDone: !!(saved && saved.escortDone),
    clueLullaby: !!(saved && saved.clueLullaby),
    statueStage: (saved && saved.statueStage) || 0,
    carrying:false, crateActive:false, crateCount:0,
    questText:"自由探索帕尼村（M 開地圖）",
    ownedWeapons:(saved && Array.isArray(saved.ownedWeapons)) ? saved.ownedWeapons : ["watch-sword"],
    equippedWeapon:(saved && saved.equippedWeapon) || "watch-sword",
    materials:(saved && saved.materials) || {}, affinity:(saved && saved.affinity) || {},
    chatAt:(saved && saved.chatAt) || {},
    ownedArmors:(saved && Array.isArray(saved.ownedArmors)) ? saved.ownedArmors : ["cloth-wrap"],
    equippedArmor:(saved && saved.equippedArmor) || {body:"cloth-wrap"},
    tradeSeen:(saved && saved.tradeSeen) || {},
    lang:(saved && saved.lang) || "zh",
    daily:(saved && saved.daily) || {},
    life:(saved && saved.life) || {},
    quests:(saved && saved.quests) || {},
  };
  if(saved){
    kernel.explore.chests.forEach(c=>{ if((saved.chests||[]).includes(c.id)){ c.opened = true; c.open = 1; } });
    kernel.explore.stelae.forEach(s=>{ if((saved.stelae||[]).includes(s.id)) s.done = true; });
    kernel.explore.viewpoints.forEach(v=>{ if((saved.views||[]).includes(v.id)) v.done = true; });
    if(kernel.masonStatue && kernel.expState.statueStage){
      kernel.masonStatue.stage = kernel.expState.statueStage;
      kernel.masonStatue.stages.forEach((m,i)=>m.visible = i===kernel.expState.statueStage);
    }
  }
  setupCrateJob();
  buildPoints();
  refresh();
}
