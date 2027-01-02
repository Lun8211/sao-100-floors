/**
 * 第 56 層 帕尼村 — 延伸玩法邏輯（2026-12-31）
 * 職責：每日事件進度/領獎（收入上限）、巡邏商隊（移動貨車+停靠領補給）、
 *       特價牌（3D 木牌+折扣判定）、生活技能（採集經驗/釣魚/烹飪/使魔跟隨餵食）、
 *       親密度支線交付、S07 語言狀態。
 * 資料表在 ext-data.js（純函數）；面板在 ui/ext-ui.js。
 * 存檔：expState.lang/daily/life/quests 隨 minigames save() 寫入 sao56-expansion-v1。
 * 依賴（kernel）：expState, saveExpansion, P, npcs, toast, subtitle, SFX, groundH,
 *   addInteractPoint, addMaterial, burst, V3, THREE, scene, Col/RB/CYL/CONE/SPH/TOR,
 *   cnv, collide, tradeAffinityOf, applyGoodsEffect（料理攻擊 Buff 走自有計時）
 * 匯出（kernel）：updateExt, extState, lang56, setLang56, itemName56, npcName56,
 *   shopName56, t56, dailyInfo56, dailySaleFor, claimDaily56, lifeGain56,
 *   cook56, useDish56, adoptFamiliar56, feedFamiliar56, turnInQuest56,
 *   nearCook56, caravanState56, openExt56（由 ext-ui 注入）
 */
import {
  t56, bi56, itemName56, npcName56, shopName56, dailyFor56, cappedReward56,
  SALE_OFF, SALE_FLOOR, SALE_LIMIT, levelFromXp56, rollFish56, RECIPES56,
  recipeById56, QUESTS56, questKey56,
} from "./ext-data.js";

let kernel;
let caravan = null;      // {group, point, wp, wait, pos}
let familiar = null;     // {group, tail, earL, earR, bell}
let fishing = null;      // {spot, state:"wait"|"bite", t, biteAt}
let dishBuff = { atkMul:1, until:0 };
const CAMPFIRE = { x:-18.5, z:1.5 };
const GOAT_PEN = { x:-24.5, z:16.8 };
const FISH_SPOTS = [
  { id:"pond", x:30, z:23.4, zh:"水車池畔釣魚", en:"Fish at the waterwheel pond" },
  { id:"stream", x:33.5, z:96, zh:"南溪谷釣魚", en:"Fish in the south stream" },
];
const CARAVAN_ROUTE = [
  { x:-12, z:6, zh:"廣場營火旁", en:"Plaza Campfire" },
  { x:18, z:-6, zh:"市集邊", en:"Market Edge" },
  { x:40, z:12, zh:"雲帆驛站前", en:"Yunfan Station" },
  { x:24, z:58, zh:"南路水車溪谷口", en:"South Valley Entrance" },
];

/* Asia/Taipei 換日＋分開記進度：daily 自存 day 日序，只前進不後退（防倒退刷） */
const dayIndex56 = (nowMs = Date.now()) => Math.floor((nowMs + 8 * 3600e3) / 86400e3);
const dayKeyOfIndex56 = idx => {
  const d = new Date(idx * 86400e3);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") +
    "-" + String(d.getUTCDate()).padStart(2, "0");
};
function todayStr(nowMs = Date.now()){ return dayKeyOfIndex56(dayIndex56(nowMs)); }
const indexOfDayKey56 = key => {   // 相容舊未補零格式 2026-1-5
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key || "");
  return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400e3) : null;
};
function st(){
  const s = kernel.expState || (kernel.expState = {});
  if(s.lang !== "en" && s.lang !== "zh") s.lang = "zh";
  if(!s.daily || typeof s.daily !== "object") s.daily = {};
  const today = dayIndex56();
  const stored = Number.isFinite(s.daily.day) ? Math.floor(s.daily.day)
    : indexOfDayKey56(s.daily.date);
  if(stored == null){
    if(!s.daily.date) s.daily = { progress:0, chatNpcs:[], claimed:false,
                caravanClaimed:false, earned:0, saleBought:0 };
    s.daily.day = today; s.daily.date = dayKeyOfIndex56(today);
  } else if(today > stored)
    s.daily = { day:today, date:dayKeyOfIndex56(today), progress:0, chatNpcs:[],
                claimed:false, caravanClaimed:false, earned:0, saleBought:0 };
  else { s.daily.day = stored; s.daily.date = dayKeyOfIndex56(stored); } // 倒退不重置
  if(!s.life || typeof s.life !== "object") s.life = {};
  if(!s.life.xp || typeof s.life.xp !== "object") s.life.xp = {};
  if(!s.life.familiar || typeof s.life.familiar !== "object")
    s.life.familiar = { adopted:false };
  if(!s.quests || typeof s.quests !== "object") s.quests = {};
  if(!s.materials || typeof s.materials !== "object") s.materials = {};
  if(!s.inventory || typeof s.inventory !== "object") s.inventory = {};
  return s;
}
function persist(){
  if(typeof kernel.saveExpansion === "function") kernel.saveExpansion();
  if(kernel.expUI) kernel.expUI.refresh();
  if(kernel.extUI) kernel.extUI.refresh();
}
const lang = () => st().lang;
const T = key => t56(key, lang());
const daily = () => dailyFor56(st().daily.date); // 有效日序，倒退不換事件/特價

/* ── S07 語言 ── */
function setLang56(next){
  const s = st();
  s.lang = next === "en" ? "en" : "zh";
  document.documentElement.lang = s.lang === "en" ? "en" : "zh-Hant";
  persist();
  return s.lang;
}

/* ── 每日事件進度/領獎（收入上限）── */
function dailyProgress(kind, npcName){
  const s = st(), ev = daily().event;
  if(s.daily.claimed || ev.kind !== kind) return;
  const prev = s.daily.progress || 0;
  if(kind === "chat"){
    if(!npcName || s.daily.chatNpcs.includes(npcName)) return;
    s.daily.chatNpcs.push(npcName);
    s.daily.progress = Math.min(ev.target, s.daily.chatNpcs.length);
  }else if(kind === "patrol"){
    s.daily.progress = 1;
  }else{
    s.daily.progress = Math.min(ev.target, prev + 1);
  }
  if(prev < ev.target && s.daily.progress >= ev.target)
    kernel.toast(bi56("每日事件完成 · 到「今日」面板領獎",
      "Daily event complete · claim it in the Today panel", lang()), 3.4);
  persist();
}
function grantDailyCoins(want, whyZh, whyEn){
  const s = st();
  const got = cappedReward56(s.daily.earned, want);
  if(got <= 0){
    kernel.toast(bi56("今日獎勵已達上限 " + daily().cap + " 珂爾",
      "Daily reward cap reached (" + daily().cap + " Col)", lang()), 3);
    return 0;
  }
  s.daily.earned = (s.daily.earned || 0) + got;
  s.coins = (s.coins || 0) + got;
  if(kernel.SFX) kernel.SFX.coin();
  kernel.toast(bi56(whyZh, whyEn, lang()) + " · " + T("coins") + " +" + got +
    (got < want ? bi56("（達每日上限）", " (daily cap)", lang()) : ""), 3.4);
  persist();
  return got;
}
function claimDaily56(){
  const s = st(), d = daily();
  if(s.daily.claimed || (s.daily.progress || 0) < d.event.target) return false;
  s.daily.claimed = true;
  grantDailyCoins(d.event.reward, "每日事件獎勵", "Daily event reward");
  persist();
  return true;
}

/* ── 特價牌：折扣判定（trade.js priceFor 呼叫）── */
function dailySaleFor(npcName, goodsId){
  if(!goodsId) return 0;
  const s = st(), sale = daily().sale;
  if(sale.npc !== npcName || sale.goodsId !== goodsId) return 0;
  if((s.daily.saleBought || 0) >= SALE_LIMIT) return 0;
  return SALE_OFF;
}
function noteSaleBuy(npcName, goodsId, qty){
  if(dailySaleFor(npcName, goodsId) > 0){
    st().daily.saleBought = Math.min(SALE_LIMIT,
      (st().daily.saleBought || 0) + Math.max(0, qty | 0));
    persist();
  }
}
function dailySaleLeft(npcName, goodsId){
  if(dailySaleFor(npcName, goodsId) <= 0) return 0;
  return Math.max(0, SALE_LIMIT - (st().daily.saleBought || 0));
}

/* ── 生活技能經驗 ── */
function lifeGain56(skill, xp){
  const s = st();
  const before = levelFromXp56(s.life.xp[skill] || 0);
  s.life.xp[skill] = (s.life.xp[skill] || 0) + (xp || 10);
  const after = levelFromXp56(s.life.xp[skill]);
  if(after > before){
    kernel.toast(bi56("生活技能升級 · ", "Life skill up · ", lang()) +
      T(skill) + " " + T("level") + after, 3.2);
    if(kernel.SFX) kernel.SFX.success();
  }
  if(skill === "gather") dailyProgress("gather");
  if(skill === "fishing") dailyProgress("fishing");
  if(skill === "cooking") dailyProgress("cooking");
  persist();
  return after;
}
/* 使魔額外採集機率：羈絆等級每級 +3%，上限 30% */
function familiarBonusChance(){
  const s = st();
  if(!s.life.familiar.adopted) return 0;
  return Math.min(0.30, levelFromXp56(s.life.xp.familiar || 0) * 0.03);
}

/* ── 釣魚：拋竿 → 等待 → 浮標下沉窗口內再按 E ── */
function fishInteract(spot){
  const now = kernel.perfTime || 0;
  if(!fishing){
    fishing = { spot, state:"wait", biteAt:now + 1.6 + Math.random() * 2.6,
                expires:0 };
    kernel.toast(bi56("拋竿…盯著浮標（下沉時再按 E）",
      "Cast… watch the bobber (press E when it dips)", lang()), 2.6);
    if(kernel.SFX) kernel.SFX.ui();
    return;
  }
  if(fishing.spot.id !== spot.id) return;
  if(fishing.state === "bite" && now <= fishing.expires){
    const fish = rollFish56(Math.random(), (kernel.night || 0) > .55);
    fishing = null;
    if(kernel.addMaterial) kernel.addMaterial(fish.name, 1);
    lifeGain56("fishing", 14);
    if(kernel.SFX) kernel.SFX.success();
    if(kernel.burst) kernel.burst(
      new kernel.V3(spot.x, kernel.groundH(spot.x, spot.z) + .7, spot.z), 18,
      { cols:[0x7fd4e8, 0xcfeef8, 0xffffff], s0:.8, s1:3, g:5, life:.8 });
    kernel.toast(bi56("釣起 ", "Caught ", lang()) +
      itemName56(fish.name, lang()) + " ×1 · " +
      bi56(fish.zh, fish.en, lang()), 3.4);
  }else{
    fishing = null;
    kernel.toast(bi56("太早收竿，魚跑了。再試一次。",
      "Too early — it got away. Try again.", lang()), 2.6);
  }
  persist();
}

/* ── 烹飪/料理 ── */
function nearCook56(){
  if(!kernel.P) return false;
  return Math.hypot(kernel.P.pos.x - CAMPFIRE.x, kernel.P.pos.z - CAMPFIRE.z) < 5;
}
function haveOf(name){
  const s = st();
  return (s.materials[name] || 0) + (s.inventory[name] || 0);
}
function consumeOf(name, n){
  const s = st();
  let left = n;
  const fromMat = Math.min(left, s.materials[name] || 0);
  if(fromMat){ s.materials[name] -= fromMat; left -= fromMat;
    if(s.materials[name] <= 0) delete s.materials[name]; }
  if(left > 0){
    s.inventory[name] = (s.inventory[name] || 0) - left;
    if(s.inventory[name] <= 0) delete s.inventory[name];
  }
  if(kernel.P) kernel.P.loot = Object.assign({}, s.materials);
}
function cook56(recipeId){
  const r = recipeById56(recipeId), s = st();
  if(!r) return false;
  if(!nearCook56()){
    kernel.toast(T("nearFire"), 2.8); return false;
  }
  for(const [name, n] of Object.entries(r.need))
    if(haveOf(name) < n){
      kernel.toast(bi56("材料不足：", "Missing: ", lang()) +
        itemName56(name, lang()) + " ×" + n, 2.8);
      return false;
    }
  for(const [name, n] of Object.entries(r.need)) consumeOf(name, n);
  s.inventory[r.dish] = (s.inventory[r.dish] || 0) + 1;
  lifeGain56("cooking", 16);
  if(kernel.SFX) kernel.SFX.success();
  kernel.toast(bi56("完成料理 ", "Cooked ", lang()) +
    itemName56(r.dish, lang()) + " ×1（" + bi56(r.dzh, r.den, lang()) + "）", 3.4);
  persist();
  return true;
}
function useDish56(dishName){
  const r = RECIPES56.find(x => x.dish === dishName), s = st(), P = kernel.P;
  if(!r || !(s.inventory[dishName] > 0)) return false;
  if(P.hp >= P.maxHp && !r.atk){
    kernel.toast(bi56("現在用不上，先留著。", "No need right now; save it.", lang()), 2.6);
    return false;
  }
  s.inventory[dishName]--;
  if(s.inventory[dishName] <= 0) delete s.inventory[dishName];
  P.hp = Math.min(P.maxHp, P.hp + (r.heal || 0));
  if(r.stam) P.stamina = P.maxStamina;
  if(r.atk){ dishBuff = { atkMul:r.atk, until:(kernel.perfTime || 0) + r.atkSec }; }
  if(kernel.SFX) kernel.SFX.ui();
  kernel.toast(itemName56(dishName, lang()) + " · " + bi56(r.dzh, r.den, lang()), 3.2);
  persist();
  return true;
}

/* ── 使魔「霧霧」：原創程序化小獸（無外部素材）── */
function buildFamiliar(){
  const g = new kernel.THREE.Group();
  const c = new kernel.Col();
  const cream = 0xf2e4c8, mist = 0x9fc3d2, scarf = 0xc44a52;
  c.put(kernel.SPH(.30, 20, 14), cream, 0, .34, 0, { sy:.92, sz:1.05 });       // 身
  c.put(kernel.SPH(.235, 20, 14), cream, 0, .58, .20, {});                    // 頭
  c.put(kernel.SPH(.13, 14, 10), 0xfff6e0, 0, .50, .38, { sz:.7 });           // 口鼻
  [-1, 1].forEach(sgn => {
    c.put(kernel.CONE(.10, .30, 10), mist, sgn * .14, .86, .16,
      { rz:-sgn * .28 });                                                     // 耳
    c.put(kernel.CONE(.055, .18, 8), 0xf6c8c8, sgn * .145, .84, .20,
      { rz:-sgn * .28 });
    c.put(kernel.SPH(.035, 10, 8), 0x2a2018, sgn * .085, .62, .40, {});       // 眼
    c.put(kernel.SPH(.045, 10, 8), 0xf0a8a8, sgn * .16, .52, .36, { sz:.5 }); // 腮
    c.put(kernel.CYL(.055, .065, .22, 10), cream, sgn * .15, .11, .14, {});   // 前腳
    c.put(kernel.CYL(.055, .065, .22, 10), cream, sgn * .15, .11, -.18, {});  // 後腳
  });
  c.put(kernel.SPH(.045, 10, 8), 0x8a4a52, 0, .55, .47, { sz:.6 });           // 鼻
  c.put(kernel.TOR(.20, .055), scarf, 0, .46, .18, { rx:Math.PI / 2.25 });    // 圍巾
  c.put(kernel.RB(.10, .22, .035, .015), scarf, .16, .34, .30, { rz:.25 });
  c.put(kernel.SPH(.05, 12, 9), 0xffd75e, 0, .38, .36, {});                   // 鈴鐺
  const mesh = c.mesh(new kernel.THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.8 }));
  mesh.castShadow = true;
  g.add(mesh);
  const tail = new kernel.THREE.Group();
  tail.position.set(0, .42, -.30);
  const tc = new kernel.Col();
  tc.put(kernel.CONE(.11, .42, 10), mist, 0, .16, -.08, { rx:-.9 });
  tc.put(kernel.SPH(.09, 12, 9), 0xffffff, 0, .30, -.24, {});
  const tailMesh = tc.mesh(new kernel.THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.85 }));
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  g.add(tail);
  g.visible = false;
  kernel.scene.add(g);
  return { group:g, tail };
}
function adoptFamiliar56(){
  const s = st();
  if(s.life.familiar.adopted) return false;
  s.life.familiar = { adopted:true, name:"霧霧" };
  if(familiar) familiar.group.visible = true;
  lifeGain56("familiar", 10);
  kernel.toast(bi56("小使魔「霧霧」跟上你了 · 餵食可提升羈絆",
    "Mumu the familiar follows you · feed it to raise your bond", lang()), 3.6);
  if(kernel.SFX) kernel.SFX.success();
  persist();
  return true;
}
function feedFamiliar56(){
  const s = st();
  if(!s.life.familiar.adopted) return false;
  const food = haveOf("驛站草料捆") > 0 ? "驛站草料捆"
    : haveOf("梯田藥草") > 0 ? "梯田藥草" : null;
  if(!food){
    kernel.toast(bi56("沒有可餵的食物（驛站草料捆/梯田藥草）",
      "No food to give (fodder bundle / terrace herb)", lang()), 3);
    return false;
  }
  consumeOf(food, 1);
  lifeGain56("familiar", 18);
  kernel.toast(bi56("霧霧吃下", "Mumu eats the ", lang()) +
    itemName56(food, lang()) + bi56("，羈絆加深。", "; your bond deepens.", lang()), 3);
  persist();
  return true;
}

/* ── 巡邏商隊：移動貨車（原創程序化）── */
function buildCaravan(){
  const g = new kernel.THREE.Group();
  const c = new kernel.Col();
  c.put(kernel.RB(2.6, .28, 1.5, .05), 0x7a5c38, 0, .95, 0, {});              // 車台
  c.put(kernel.RB(2.6, .5, .1, .03), 0x8a6a42, 0, 1.3, .72, {});
  c.put(kernel.RB(2.6, .5, .1, .03), 0x8a6a42, 0, 1.3, -.72, {});
  [[-.85, .78], [.85, .78], [-.85, -.78], [.85, -.78]].forEach(p => {
    c.put(kernel.TOR(.42, .07), 0x5a4632, p[0], .44, p[1], {});
    c.put(kernel.CYL(.09, .09, .12, 10), 0xb08a4a, p[0], .44, p[1], { rx:Math.PI / 2 });
    for(let i = 0; i < 4; i++)
      c.put(kernel.CYL(.03, .03, .78, 6), 0x8a6a42, p[0], .44, p[1],
        { rx:Math.PI / 2, rz:i * Math.PI / 4 });
  });
  [[-.7, .3, 0xc9a96e], [.1, -.25, 0xa89878], [.75, .28, 0x7a9ac4]].forEach(p => {
    c.put(kernel.RB(.62, .55, .62, .04), p[2], p[0], 1.38, p[1], { ry:.12 });
    c.put(kernel.RB(.66, .08, .66, .02), 0x5a4632, p[0], 1.68, p[1], { ry:.12 });
  });
  [[-1.15, .62], [1.15, .62], [-1.15, -.62], [1.15, -.62]].forEach(p =>
    c.put(kernel.CYL(.045, .055, 1.5, 8), 0x5a4632, p[0], 1.85, p[1], {}));
  c.put(kernel.RB(2.9, .12, 1.7, .05), 0x3f6a7a, 0, 2.66, 0, {});             // 篷頂
  c.put(kernel.RB(2.9, .3, .08, .03), 0x355a68, 0, 2.5, .82, {});
  c.put(kernel.RB(2.9, .3, .08, .03), 0x355a68, 0, 2.5, -.82, {});
  c.put(kernel.CYL(.035, .045, 1.3, 8), 0x5a4632, 1.32, 3.1, 0, {});          // 旗桿
  c.put(kernel.RB(.62, .34, .03, .01), 0xc44a52, 1.66, 3.55, 0, {});         // 雲帆旗
  c.put(kernel.SPH(.09, 12, 9), 0xffb95a, 1.38, 1.7, .6, {});                // 車燈
  c.put(kernel.SPH(.09, 12, 9), 0xffb95a, 1.38, 1.7, -.6, {});
  c.put(kernel.CYL(.05, .06, 1.1, 8), 0x5a4632, 1.75, .75, .35, { rz:1.15 }); // 車轅
  c.put(kernel.CYL(.05, .06, 1.1, 8), 0x5a4632, 1.75, .75, -.35, { rz:1.15 });
  const mesh = c.mesh(new kernel.THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.75 }));
  mesh.castShadow = true;
  g.add(mesh);
  kernel.scene.add(g);
  const start = CARAVAN_ROUTE[0];
  g.position.set(start.x, kernel.groundH(start.x, start.z), start.z);
  const point = { id:"caravan56", x:start.x, y:g.position.y, z:start.z, r:4.2,
    label:() => bi56("巡邏商隊 · 領取補給", "Patrol caravan · claim supplies", lang()),
    fn:() => claimCaravan() };
  if(kernel.addInteractPoint) kernel.addInteractPoint(point);
  return { group:g, point, wp:1, wait:8, moving:false,
           x:start.x, z:start.z, yaw:0 };
}
function claimCaravan(){
  const s = st();
  if(caravan && caravan.moving){
    kernel.toast(bi56("商隊移動中，停靠時再領補給。",
      "The caravan is moving; claim supplies when it stops.", lang()), 2.6);
    return false;
  }
  if(s.daily.caravanClaimed){
    kernel.subtitle(bi56("巡邏商隊", "Patrol Caravan", lang()),
      bi56("今天的補給領過了。南路暢通，明天見。",
        "Today's supplies are claimed. South road is clear — see you tomorrow.", lang()), 3.6);
    return false;
  }
  s.daily.caravanClaimed = true;
  dailyProgress("patrol");
  grantDailyCoins(daily().caravanReward, "巡邏商隊補給", "Caravan supplies");
  kernel.subtitle(bi56("巡邏商隊", "Patrol Caravan", lang()),
    bi56("補給拿好。特價牌在市集邊，別錯過今天的。",
      "Take the supplies. Today's sale sign is by the market.", lang()), 3.8);
  persist();
  return true;
}
function updateCaravan(dt, time){
  if(!caravan) return;
  if(caravan.wait > 0){
    caravan.wait -= dt;
    caravan.moving = false;
  }else{
    const target = CARAVAN_ROUTE[caravan.wp % CARAVAN_ROUTE.length];
    const dx = target.x - caravan.x, dz = target.z - caravan.z;
    const d = Math.hypot(dx, dz);
    if(d < 1.2){
      caravan.wp++;
      caravan.wait = 14;
    }else{
      const speed = 2.1;
      caravan.x += dx / d * speed * dt;
      caravan.z += dz / d * speed * dt;
      caravan.yaw = Math.atan2(dx, dz) - Math.PI / 2;
      caravan.moving = true;
    }
  }
  const y = kernel.groundH(caravan.x, caravan.z);
  caravan.group.position.set(caravan.x, y + (caravan.moving ? Math.abs(Math.sin(time * 5)) * .04 : 0), caravan.z);
  caravan.group.rotation.y = caravan.yaw;
  caravan.point.x = caravan.x; caravan.point.z = caravan.z; caravan.point.y = y;
}

/* ── 特價牌 3D 木牌（市集邊）── */
function buildSaleSign(){
  const sale = daily().sale;
  const x = 17, z = -13.5, y = kernel.groundH(x, z);
  const g = new kernel.THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = Math.PI - .6;
  const c = new kernel.Col();
  c.put(kernel.CYL(.07, .1, 2.2, 10), 0x5a4632, -.55, 1.1, 0, {});
  c.put(kernel.CYL(.07, .1, 2.2, 10), 0x5a4632, .55, 1.1, 0, {});
  c.put(kernel.RB(1.9, 1.05, .09, .03), 0x7a5c38, 0, 1.75, 0, {});
  c.put(kernel.RB(2.02, .13, .14, .03), 0xc44a52, 0, 2.34, 0, {});
  const mesh = c.mesh(new kernel.THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.8 }));
  mesh.castShadow = true;
  g.add(mesh);
  const texCanvas = kernel.cnv(512, 288, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#8a6a42"); gr.addColorStop(1, "#6e5232");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3c2612"; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd75e";
    ctx.font = "900 52px 'Noto Serif TC',serif";
    ctx.fillText("今日特價 -20%", w / 2, 78);
    ctx.fillStyle = "#f2e7d5";
    ctx.font = "700 44px 'Noto Sans TC',sans-serif";
    ctx.fillText(sale.goodsName, w / 2, 148);
    ctx.font = "600 34px 'Noto Sans TC',sans-serif";
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(sale.npc + " · 限購 " + SALE_LIMIT + " 件", w / 2, 204);
    ctx.font = "500 26px 'Noto Sans TC',sans-serif";
    ctx.fillStyle = "rgba(242,231,213,.85)";
    ctx.fillText(itemName56(sale.goodsName, "en") + " · SALE -20%", w / 2, 250);
  });
  const tex = new kernel.THREE.CanvasTexture(texCanvas);
  tex.colorSpace = kernel.THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const face = new kernel.THREE.Mesh(
    new kernel.THREE.PlaneGeometry(1.8, 1.0),
    new kernel.THREE.MeshStandardMaterial({ map:tex, roughness:.85 }));
  face.position.set(0, 1.75, .052);
  g.add(face);
  kernel.scene.add(g);
  if(kernel.collide) kernel.collide(x, z, .4, { y0:y - .2, y1:y + 2.3, kind:"signpost" });
  if(kernel.addInteractPoint) kernel.addInteractPoint({
    id:"sale-sign56", x, y, z, r:3.4,
    label:() => T("saleSign") + " · " + itemName56(sale.goodsName, lang()),
    fn:() => {
      kernel.toast(T("saleSign") + "：" + itemName56(sale.goodsName, lang()) +
        " -20% @ " + npcName56(sale.npc, lang()) + " · " + T("limitLeft") + " " +
        Math.max(0, SALE_LIMIT - (st().daily.saleBought || 0)), 3.6);
      if(kernel.openTradeByName) kernel.openTradeByName(sale.npc);
    },
  });
  return g;
}

/* ── 親密度支線交付 ── */
function turnInQuest56(npcName, stage){
  const q = QUESTS56.find(x => x.npc === npcName && x.stage === stage);
  const s = st();
  if(!q || s.quests[questKey56(q)]) return false;
  const aff = kernel.tradeAffinityOf ? kernel.tradeAffinityOf(npcName) : 0;
  if(aff < q.aff){
    kernel.toast(T("locked") + "（" + aff + "/" + q.aff + "）", 2.8);
    return false;
  }
  const npc = (kernel.npcs || []).find(n => n.name === npcName);
  if(npc && kernel.P &&
     Math.hypot(kernel.P.pos.x - npc.pos.x, kernel.P.pos.z - npc.pos.z) > 7){
    kernel.toast(T("nearNpc") + " · " + npcName56(npcName, lang()), 2.8);
    return false;
  }
  for(const [name, n] of Object.entries(q.need))
    if(haveOf(name) < n){
      kernel.toast(bi56("材料不足：", "Missing: ", lang()) +
        itemName56(name, lang()) + " ×" + n, 2.8);
      return false;
    }
  for(const [name, n] of Object.entries(q.need)) consumeOf(name, n);
  s.quests[questKey56(q)] = 1;
  s.coins = (s.coins || 0) + q.reward;
  s.affinity = s.affinity || {};
  s.affinity[npcName] = Math.min(20, (s.affinity[npcName] | 0) + 2);
  kernel.subtitle(npcName56(npcName, lang()), bi56(q.dzh, q.den, lang()), 4.6);
  kernel.toast(bi56("支線完成「", "Quest complete: ", lang()) +
    bi56(q.zh, q.en, lang()) + "」· " + T("coins") + " +" + q.reward +
    bi56(" · 親密度 +2", " · Affinity +2", lang()), 3.6);
  if(kernel.SFX) kernel.SFX.success();
  persist();
  return true;
}

/* ── 每幀更新 ── */
function updateExt(dt, time){
  st();   // 跨日重置
  updateCaravan(dt, time);
  if(fishing){
    const now = kernel.perfTime || 0;
    if(fishing.state === "wait" && now >= fishing.biteAt){
      fishing.state = "bite";
      fishing.expires = now + 0.95;
      kernel.toast(bi56("浮標下沉！按 E！", "The bobber dips! Press E!", lang()), 1.4);
      if(kernel.SFX) kernel.SFX.ui();
      if(kernel.burst) kernel.burst(new kernel.V3(fishing.spot.x,
        kernel.groundH(fishing.spot.x, fishing.spot.z) + .5, fishing.spot.z), 10,
        { cols:[0x7fd4e8, 0xffffff], s0:.6, s1:2, g:4, life:.6 });
    }else if(fishing.state === "bite" && now > fishing.expires){
      fishing = null;
      kernel.toast(bi56("魚脫鉤了…", "It slipped the hook…", lang()), 2.2);
    }
  }
  if(familiar && st().life.familiar.adopted && kernel.P){
    const P = kernel.P;
    const tx = P.pos.x - Math.sin(P.yaw) * 1.5 + Math.cos(P.yaw) * .8;
    const tz = P.pos.z - Math.cos(P.yaw) * 1.5 - Math.sin(P.yaw) * .8;
    const g = familiar.group;
    g.visible = true;
    const dx = tx - g.position.x, dz = tz - g.position.z;
    const d = Math.hypot(dx, dz);
    if(d > 14){ g.position.x = tx; g.position.z = tz; }
    else if(d > .15){
      const sp = Math.min(5.2, 1.6 + d * 1.8);
      g.position.x += dx / d * sp * dt;
      g.position.z += dz / d * sp * dt;
      g.rotation.y = Math.atan2(dx, dz);
    }
    g.position.y = kernel.groundH(g.position.x, g.position.z) +
      Math.abs(Math.sin(time * 6)) * .07;
    familiar.tail.rotation.y = Math.sin(time * 7) * .55;
    /* 羈絆小加成：耐力緩慢回復 */
    const lv = levelFromXp56(st().life.xp.familiar || 0);
    if(P.started && P.stamina < P.maxStamina)
      P.stamina = Math.min(P.maxStamina, P.stamina + dt * lv * .35);
  }
}
function extState(){
  const s = st(), d = daily();
  return {
    lang:s.lang, date:d.date,
    daily:{ event:d.event.id, kind:d.event.kind, target:d.event.target,
            progress:s.daily.progress || 0, claimed:!!s.daily.claimed,
            caravanClaimed:!!s.daily.caravanClaimed,
            earned:s.daily.earned || 0, cap:d.cap,
            sale:{ npc:d.sale.npc, goodsId:d.sale.goodsId,
                   goodsName:d.sale.goodsName, bought:s.daily.saleBought || 0,
                   limit:SALE_LIMIT } },
    life:{ xp:Object.assign({}, s.life.xp),
           levels:Object.fromEntries(["gather","fishing","cooking","familiar"]
             .map(k => [k, levelFromXp56(s.life.xp[k] || 0)])),
           familiar:{ adopted:!!s.life.familiar.adopted,
                      bonusChance:familiarBonusChance() } },
    quests:Object.assign({}, s.quests),
    caravan: caravan ? { x:+caravan.x.toFixed(1), z:+caravan.z.toFixed(1),
                         moving:caravan.moving, wait:+caravan.wait.toFixed(1) } : null,
    dishAtkMul: (kernel.perfTime || 0) < dishBuff.until ? dishBuff.atkMul : 1,
  };
}

export function register(context){
  kernel = context;
  kernel.updateExt = updateExt;
  kernel.extState = extState;
  kernel.lang56 = lang;
  kernel.setLang56 = setLang56;
  kernel.t56 = T;
  kernel.itemName56 = name => itemName56(name, lang());
  kernel.npcName56 = name => npcName56(name, lang());
  kernel.shopName56 = name => shopName56(name, lang());
  kernel.dailyInfo56 = daily;
  kernel.dailySaleFor = dailySaleFor;
  kernel.dailySaleLeft56 = dailySaleLeft;
  kernel.noteSaleBuy56 = noteSaleBuy;
  kernel.dailyProgress56 = dailyProgress;
  kernel.claimDaily56 = claimDaily56;
  kernel.lifeGain56 = lifeGain56;
  kernel.familiarBonusChance56 = familiarBonusChance;
  kernel.cook56 = cook56;
  kernel.useDish56 = useDish56;
  kernel.adoptFamiliar56 = adoptFamiliar56;
  kernel.feedFamiliar56 = feedFamiliar56;
  kernel.turnInQuest56 = turnInQuest56;
  kernel.nearCook56 = nearCook56;
  kernel.dishAtkMul56 = () =>
    (kernel.perfTime || 0) < dishBuff.until ? dishBuff.atkMul : 1;
}

export async function init(context){
  kernel = context;
  const s = st();
  /* ?lang=en 優先（S07 驗收/分享連結） */
  try{
    const q = new URLSearchParams(location.search).get("lang");
    if(q === "en" || q === "zh") s.lang = q;
  }catch(e){}
  document.documentElement.lang = s.lang === "en" ? "en" : "zh-Hant";
  caravan = buildCaravan();
  familiar = buildFamiliar();
  if(s.life.familiar.adopted && kernel.P){
    familiar.group.visible = true;
    familiar.group.position.set(kernel.P.pos.x + 1.2,
      kernel.groundH(kernel.P.pos.x + 1.2, kernel.P.pos.z), kernel.P.pos.z);
  }
  buildSaleSign();
  for(const spot of FISH_SPOTS){
    if(kernel.addInteractPoint) kernel.addInteractPoint({
      id:"fish-" + spot.id, x:spot.x, y:kernel.groundH(spot.x, spot.z), z:spot.z, r:3.6,
      label:() => fishing && fishing.spot.id === spot.id
        ? bi56("收竿！", "Reel in!", lang())
        : bi56(spot.zh, spot.en, lang()),
      fn:() => fishInteract(spot),
    });
  }
  if(kernel.addInteractPoint){
    kernel.addInteractPoint({
      id:"cook56", x:CAMPFIRE.x, y:kernel.groundH(CAMPFIRE.x, CAMPFIRE.z),
      z:CAMPFIRE.z, r:3.6,
      label:() => bi56("營火烹飪", "Campfire cooking", lang()),
      fn:() => { if(kernel.openExt56) kernel.openExt56("life"); },
    });
    kernel.addInteractPoint({
      id:"familiar56", x:GOAT_PEN.x, y:kernel.groundH(GOAT_PEN.x, GOAT_PEN.z),
      z:GOAT_PEN.z, r:3.8,
      when:() => !st().life.familiar.adopted,
      label:() => T("adopt"),
      fn:() => adoptFamiliar56(),
    });
  }
  /* 閒聊計入每日事件（包裝對話入口，不改原對話邏輯） */
  const origStart = kernel.startDialogue;
  if(typeof origStart === "function" && !origStart._extWrapped){
    const wrapped = function(n, opts){
      /* 商人先出閒聊/交易選擇：選閒聊才計入（trade.js 回報），選交易/離開不算 */
      if(n && n.name &&
         !(kernel.isTrader56 && kernel.isTrader56(n.name) && kernel.tradeUI))
        dailyProgress("chat", n.name);
      return origStart(n, opts);
    };
    wrapped._extWrapped = true;
    kernel.startDialogue = wrapped;
  }
  persist();
}
