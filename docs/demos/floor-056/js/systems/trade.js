/**
 * 第 56 層 帕尼村 — 交易系統（2026-12-30）
 * 職責：商人 NPC 交易（買/賣/賣回）、閒聊親密度與殺價、雜貨效果 Buff、
 *       防具彙總（減傷/重量）、素材庫存閉環、要塞巡邏敵對化微調。
 * 價格全部引用 trade-data.js PRICE_TABLE_56（待 Cardinal 定案，只改表）。
 * 存檔：expState.materials/affinity/ownedArmors/equippedArmor/tradeSeen
 *       隨 minigames save() 一起寫入 sao56-expansion-v1。
 * 依賴（kernel 共享）：expState, saveExpansion, P, npcs, toast, subtitle, SFX,
 *   startDialogue/closeDialogue（包裝）、weaponCatalog/buyWeapon/equipWeapon/
 *   weaponOwned、expUI.refresh、groundH、burst、V3
 * 匯出（kernel 共享）：openTrade, openTradeByName, tradeState, addMaterial,
 *   armorStats, armorDamageMul, atkBuffMul, applyGoodsEffect, buyGoods,
 *   sellMaterial, sellBack, buyArmor, equipArmor, unequipArmor, useGoods,
 *   goodsInUse56, updateTrade
 */

import {
  PRICE_TABLE_56, GOODS56, goodsById, goodsByName, ARMORS56, armorById,
  ARMOR_SLOTS, MATERIAL_PRICES56, TRADERS56, isTrader,
  affinityDiscount, haggleRoll, buyPrice, sellBackPrice, materialPrice,
} from "./trade-data.js";

let kernel;
const CHAT_COOLDOWN_MS = 45000;   // 同一商人閒聊親密度冷卻（防連點刷）
/* Buff 只存單一倍率＋到期時間＋來源雜貨 id：重複使用只刷新/取較強，
   不相乘疊加；來源 id 供「使用中不可賣」判定。 */
let buffs = { atkMul: 1, atkUntil: 0, atkGoodsId: null,
  lampUntil: 0, lampGoodsId: null,
  defMul: 1, defUntil: 0, defGoodsId: null };
let fortAlert = { warnedAt: 0, shoveCd: 0 };

function st(){
  const s = kernel.expState || (kernel.expState = {});
  if(!s.materials || typeof s.materials !== "object") s.materials = {};
  if(!s.affinity || typeof s.affinity !== "object") s.affinity = {};
  if(!Array.isArray(s.ownedArmors)) s.ownedArmors = [];
  if(!s.ownedArmors.includes("cloth-wrap")) s.ownedArmors.unshift("cloth-wrap");
  s.ownedArmors = [...new Set(s.ownedArmors)].filter(id => armorById(id));
  if(!s.equippedArmor || typeof s.equippedArmor !== "object") s.equippedArmor = {};
  for(const slot of ARMOR_SLOTS){
    const id = s.equippedArmor[slot];
    if(id && (!armorById(id) || armorById(id).slot !== slot || !s.ownedArmors.includes(id)))
      delete s.equippedArmor[slot];
  }
  /* body 為 undefined（新存檔/舊存檔無欄位）才補起始衣；
     null 是玩家主動卸下，不可自動換回，否則脫裝數值不會掉。 */
  if(s.equippedArmor.body === undefined) s.equippedArmor.body = "cloth-wrap";
  if(!s.tradeSeen || typeof s.tradeSeen !== "object") s.tradeSeen = {};
  if(!s.inventory || typeof s.inventory !== "object") s.inventory = {};
  return s;
}
function persist(){
  if(typeof kernel.saveExpansion === "function") kernel.saveExpansion();
  if(kernel.expUI) kernel.expUI.refresh();
}
/* Asia/Taipei 換日；殺價種子用有效日序（ext daily 已結算日序與今天取大，防倒退換種子） */
const dayIndex56 = (nowMs = Date.now()) => Math.floor((nowMs + 8 * 3600e3) / 86400e3);
const dayKeyOfIndex56 = idx => {
  const d = new Date(idx * 86400e3);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") +
    "-" + String(d.getUTCDate()).padStart(2, "0");
};
function todayStr(nowMs = Date.now()){ return dayKeyOfIndex56(dayIndex56(nowMs)); }
function effectiveDayKey56(){
  const stored = kernel.expState?.daily?.day;
  const idx = Number.isFinite(stored) ? Math.max(Math.floor(stored), dayIndex56()) : dayIndex56();
  return dayKeyOfIndex56(idx);
}
function affRecord56(kind){
  const s = st(), today = dayIndex56();
  if(!s.affDay || typeof s.affDay !== "object") s.affDay = { day:-1, chat:{}, gift:{} };
  if(!s.affDay.chat || typeof s.affDay.chat !== "object") s.affDay.chat = {};
  if(!s.affDay.gift || typeof s.affDay.gift !== "object") s.affDay.gift = {};
  if(!Number.isFinite(s.affDay.day) || today > s.affDay.day)
    s.affDay = { day:today, chat:{}, gift:{} };
  return s.affDay[kind];
}
function affinityOf(name){ return (st().affinity[name] | 0); }
function haggleOf(name){ return haggleRoll(name, affinityOf(name), effectiveDayKey56()); }
function priceFor(name, base, goodsId){
  let p = buyPrice(base, affinityOf(name), haggleOf(name));
  /* 每日特價牌 -20%（ext-life 判定，疊折後最低原價 60%） */
  if(goodsId && kernel.dailySaleFor && kernel.dailySaleFor(name, goodsId) > 0)
    p = Math.max(Math.round(base * 0.6), Math.round(p * 0.8));
  return p;
}

/* ── 素材庫存（掉落/採集入庫，與舊 P.loot 顯示同步）── */
function addMaterial(name, n){
  const s = st();
  s.materials[name] = (s.materials[name] || 0) + (n || 1);
  if(kernel.P){
    kernel.P.loot = kernel.P.loot || {};
    kernel.P.loot[name] = s.materials[name];
  }
  persist();
  return s.materials[name];
}
function syncLootFromMaterials(){
  if(!kernel.P) return;
  kernel.P.loot = Object.assign({}, st().materials);
}

/* ── 防具彙總（快取：combat 每幀讀耐力回復倍率）── */
let _armorCache = null, _armorCacheKey = "";
function armorStats(){
  const s = st();
  const key = ARMOR_SLOTS.map(slot => s.equippedArmor[slot] || "").join("|");
  if(_armorCache && key === _armorCacheKey) return _armorCache;
  let defPct = 0, defFlat = 0, weight = 0;
  const pieces = {};
  for(const slot of ARMOR_SLOTS){
    const a = armorById(s.equippedArmor[slot]);
    if(!a) continue;
    pieces[slot] = a;
    defPct += a.defPct; defFlat += a.defFlat; weight += a.weight;
  }
  defPct = Math.min(0.45, defPct);   // 減傷上限 45%，防疊滿無敵
  /* 重量生效：總重超過 3kg 起拖慢耐力回復（每 kg -2%，下限 78%） */
  const stamRegenMul = Math.max(0.78, 1 - Math.max(0, weight - 3) * 0.02);
  _armorCacheKey = key;
  return (_armorCache = { defPct, defFlat, weight, pieces, stamRegenMul });
}
/* movement.damagePlayer 呼叫：回傳實際傷害（至少 1） */
function armorDamageMul(amount){
  if(!(amount > 0)) return amount || 0;
  const a = armorStats();
  const defBuff = (kernel.perfTime || 0) < buffs.defUntil ? buffs.defMul : 1;
  return Math.max(1, Math.round((amount * (1 - a.defPct) - a.defFlat) * defBuff));
}

/* ── 防具外觀（2026-12-31 補：買後裝備要看得見）──
   每件防具一組程序化模型，掛 rig.chest/head/legL.knee/legR.knee，
   裝備時只顯示該欄位選中件；起始布裹衣也有纏布帶，換回看得出差別。 */
let armorVisuals = null;   // id -> Group[]
function armorMat(hex, rough, metal){
  return new kernel.THREE.MeshStandardMaterial({
    color: parseInt(hex.slice(1), 16), roughness: rough, metalness: metal,
    envMapIntensity: metal > .5 ? 1.05 : .55 });
}
function aPart(geo, mat, x, y, z, o){
  o = o || {};
  const m = new kernel.THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
  m.castShadow = true;
  return m;
}
function torsoShell(mat, grow, backOnly){
  const g = grow || 0;
  const rings = [
    { y:.30, x:.155 + g, z:.105 + g }, { y:.20, x:.205 + g, z:.130 + g },
    { y:.10, x:.200 + g, z:.130 + g }, { y:.00, x:.172 + g, z:.120 + g },
    { y:-.10, x:.162 + g, z:.117 + g }, { y:-.17, x:.168 + g, z:.120 + g }];
  const geo = kernel.loft ? kernel.loft(rings, 26,
    backOnly ? { p:.84, u0:.56, u1:1.44 } : { p:.84 })
    : kernel.CYL(.20, .17, .47, 20);
  const m = new kernel.THREE.Mesh(geo, mat);
  if(!kernel.loft){ m.position.y = .06; m.scale.z = .64; }
  m.castShadow = true;
  return m;
}
function buildBodyVisual(a){
  const g = new kernel.THREE.Group();
  const mat = armorMat(a.hue, a.id === "iron-plate" || a.id === "dragonscale" ? .32 : .82,
    a.id === "iron-plate" || a.id === "dragonscale" ? .88 : .05);
  const brass = armorMat("#c9973f", .3, .9);
  if(a.id === "cloth-wrap"){
    [.20, .07, -.06].forEach((y, i) => {
      const band = aPart(kernel.TOR(.196 - i * .012, .030), mat, 0, y, 0,
        { rx:Math.PI / 2, rz:.10 - i * .08, sz:.66 });
      g.add(band);
    });
    g.add(aPart(kernel.SPH(.038, 14, 10), mat, .07, -.02, .125, { sx:1.25, sy:.8, sz:.7 }));
  }else if(a.id === "wool-cloak"){
    g.add(torsoShell(mat, .022, true));                    // 背後垂褶斗篷
    g.add(aPart(kernel.TOR(.105, .034), mat, 0, .335, -.01, { rx:Math.PI / 2 + .18, sz:1.05 }));
    g.add(aPart(kernel.SPH(.030, 14, 10), brass, 0, .27, .128, { sz:.55 }));
    g.add(aPart(kernel.TOR(.085, .007), brass, 0, .285, .105, { rx:.5, sz:.6 }));
  }else{
    g.add(torsoShell(mat, .006, false));
    if(a.id === "leather-hunter"){
      g.add(aPart(kernel.RB(.055, .46, .020, .008), armorMat("#4a2f18", .8, .05),
        0, .07, .132, { rz:.62 }));
      g.add(aPart(kernel.RB(.075, .060, .024, .008), brass, -.02, .02, .140, { rz:.62 }));
      [.20, .02].forEach(y => g.add(aPart(kernel.TOR(.202, .012),
        armorMat("#4a2f18", .8, .05), 0, y, 0, { rx:Math.PI / 2, sz:.65 })));
    }else if(a.id === "iron-plate"){
      [-1, 1].forEach(s => {
        g.add(aPart(kernel.SPH(.082, 18, 12), mat, s * .088, .17, .085,
          { sx:1.05, sy:1.25, sz:.62 }));
        g.add(aPart(kernel.SPH(.088, 18, 12), mat, s * .215, .27, 0,
          { sy:.72, sz:1.05 }));
      });
      g.add(aPart(kernel.RB(.020, .34, .018, .006), brass, 0, .08, .136, {}));
      [-.06, -.12, -.18].forEach((y, i) => g.add(aPart(
        kernel.TOR(.178 + i * .010, .016), mat, 0, y, 0, { rx:Math.PI / 2, sz:.68 })));
    }else if(a.id === "dragonscale"){
      for(let r = 0; r < 6; r++) for(let i = -3; i <= 3; i++){
        const x = i * .052 + (r % 2) * .026, y = .24 - r * .068;
        const z = .132 * Math.sqrt(Math.max(.1, 1 - (x / .21) * (x / .21))) + .004;
        g.add(aPart(kernel.SPH(.034, 12, 9),
          armorMat((r + i) % 2 ? "#6d8d9c" : "#4d6878", .38, .8),
          x, y, z, { sx:1.05, sy:.82, sz:.42, rx:.25 }));
      }
      [-1, 1].forEach(s => g.add(aPart(kernel.SPH(.080, 16, 11), mat,
        s * .212, .27, 0, { sy:.7, sz:1.02 })));
      g.add(aPart(kernel.TOR(.112, .014), brass, 0, .315, 0, { rx:Math.PI / 2, sz:.82 }));
    }
  }
  return g;
}
function buildHeadVisual(a){
  const g = new kernel.THREE.Group();
  const silver = a.id === "sentinel-helm";
  const mat = armorMat(a.hue, silver ? .24 : .55, silver ? .92 : .45);
  const brass = armorMat("#c9973f", .3, .9);
  const dome = aPart(new kernel.THREE.SphereGeometry(1, 26, 16, 0, Math.PI * 2, 0, 1.95),
    mat, 0, .028, -.004, { sx:.108, sy:.118, sz:.114 });
  dome.material = mat.clone(); dome.material.side = kernel.THREE.DoubleSide;
  g.add(dome);
  g.add(aPart(kernel.TOR(.106, .015), mat, 0, .012, -.004, { rx:Math.PI / 2, sz:1.06 }));
  g.add(aPart(kernel.RB(.026, .085, .014, .005), mat, 0, -.045, .104, { rx:.08 }));
  [-1, 1].forEach(s => g.add(aPart(kernel.SPH(.052, 14, 10), mat,
    s * .082, -.045, .018, { sx:.42, sy:1.15, sz:.95 })));
  if(silver){
    g.add(aPart(kernel.RB(.014, .055, .150, .005), brass, 0, .145, -.006, {}));
    g.add(aPart(new kernel.THREE.OctahedronGeometry(.020, 0),
      armorMat("#7df2c8", .15, .2), 0, .055, .112, { sy:1.35, sz:.55 }));
  }else{
    g.add(aPart(kernel.TOR(.104, .010), brass, 0, .052, -.004, { rx:Math.PI / 2, sz:1.06 }));
  }
  return g;
}
function buildFeetVisual(a){
  const iron = a.id === "iron-greaves";
  const mat = armorMat(a.hue, iron ? .3 : .85, iron ? .88 : .05);
  const brass = armorMat("#c9973f", .3, .9);
  return [kernel.rig.legL.knee, kernel.rig.legR.knee].map(knee => {
    const g = new kernel.THREE.Group();
    const shin = kernel.loft ? new kernel.THREE.Mesh(kernel.loft([
      { y:.03, x:.078, z:.084, zo:-.004 }, { y:-.14, x:.072, z:.078, zo:-.004 },
      { y:-.30, x:.060, z:.066, zo:0 }, { y:-.41, x:.056, z:.062, zo:.004 }], 16), mat)
      : aPart(kernel.CYL(.072, .056, .44, 16), mat, 0, -.19, 0, { sz:1.08 });
    shin.castShadow = true;
    g.add(shin);
    g.add(aPart(kernel.TOR(.076, .013), iron ? brass : armorMat("#4a3421", .85, .05),
      0, .015, -.004, { rx:Math.PI / 2, sz:1.08 }));
    if(iron){
      [-.12, -.24].forEach(y => g.add(aPart(kernel.TOR(.068, .009), mat,
        0, y, -.002, { rx:Math.PI / 2, sz:1.08 })));
      g.add(aPart(kernel.RB(.016, .34, .012, .004), brass, 0, -.18, .076, { rx:.04 }));
    }else{
      g.add(aPart(kernel.RB(.020, .30, .010, .004), armorMat("#e8d9b8", .9, 0),
        0, -.18, .074, { rz:.0 }));
    }
    g.add(aPart(kernel.SPH(.056, 16, 11), mat, 0, -.435, .075,
      { sx:.95, sy:.55, sz:1.25 }));
    knee.add(g);
    return g;
  });
}
function applyArmorAppearance(){
  if(!kernel.rig || !kernel.THREE) return null;
  if(!armorVisuals){
    armorVisuals = {};
    for(const a of ARMORS56){
      if(a.slot === "body"){
        const g = buildBodyVisual(a);
        kernel.rig.chest.add(g);
        armorVisuals[a.id] = [g];
      }else if(a.slot === "head"){
        const g = buildHeadVisual(a);
        kernel.rig.head.add(g);
        armorVisuals[a.id] = [g];
      }else{
        armorVisuals[a.id] = buildFeetVisual(a);
      }
    }
  }
  const eq = st().equippedArmor;
  for(const a of ARMORS56)
    for(const g of armorVisuals[a.id]) g.visible = eq[a.slot] === a.id;
  return Object.assign({}, eq);
}
function atkBuffMul(){
  const base = (kernel.perfTime || 0) < buffs.atkUntil ? buffs.atkMul : 1;
  const dish = kernel.dishAtkMul56 ? kernel.dishAtkMul56() : 1;
  return Math.max(base, dish);
}
function lampOilActive(){ return (kernel.perfTime || 0) < buffs.lampUntil; }
/* 雜貨是否正在使用（持續型效果進行中）：回傳剩餘秒數，未使用回 0。
   即時型（回復/耐力）使用當下即消耗完畢，不在此列。 */
function goodsInUse56(idOrName){
  const g = goodsById(idOrName) || goodsByName(idOrName);
  if(!g) return 0;
  const now = kernel.perfTime || 0;
  if(buffs.atkGoodsId === g.id && now < buffs.atkUntil) return buffs.atkUntil - now;
  if(buffs.defGoodsId === g.id && now < buffs.defUntil) return buffs.defUntil - now;
  if(buffs.lampGoodsId === g.id && now < buffs.lampUntil) return buffs.lampUntil - now;
  return 0;
}

/* ── 雜貨效果（補齊原 3 件無效果：磨石/燈油/毛毯，及新雜貨）── */
function applyGoodsEffect(id){
  const P = kernel.P, now = kernel.perfTime || 0;
  const heal = n => { P.hp = Math.min(P.maxHp, P.hp + n); };
  switch(id){
    case "ration": heal(35); return "吃下松脂乾糧 · HP +35";
    case "well-water": P.stamina = P.maxStamina; return "喝下夜井甜水 · 耐力全滿";
    case "whetstone":
      buffs.atkMul = Math.max(atkBuffMul(), 1.12); buffs.atkUntil = now + 180;
      buffs.atkGoodsId = id;
      return "磨利劍刃 · 攻擊 +12%（180 秒）";
    case "chisel-tool":
      buffs.atkMul = Math.max(atkBuffMul(), 1.06); buffs.atkUntil = now + 120;
      buffs.atkGoodsId = id;
      return "鑿刀上手 · 攻擊 +6%（120 秒）";
    case "trap-kit":
      buffs.atkMul = Math.max(atkBuffMul(), 1.08); buffs.atkUntil = now + 150;
      buffs.atkGoodsId = id;
      return "伏擊準備完成 · 攻擊 +8%（150 秒）";
    case "lamp-oil":
      buffs.lampUntil = now + 300; buffs.lampGoodsId = id;
      return "添了燈油 · 夜間燈火更亮更遠（300 秒）";
    case "wool":
      heal(25); P.stamina = P.maxStamina;
      return "裹著毛毯休息 · HP +25、耐力全滿";
    case "heal-crystal": heal(60); return "捏碎回復結晶 · HP +60";
    case "spice": heal(20); P.stamina = P.maxStamina; return "香料下肚 · HP +20、耐力全滿";
    case "fodder": heal(15); return "嚼了草料（意外的香）· HP +15";
    case "horseshoe":
      buffs.defMul = 0.85; buffs.defUntil = now + 180; buffs.defGoodsId = id;
      return "掛上護身蹄鐵 · 受傷 -15%（180 秒）";
    case "dyed-cloth": heal(18); return "撕下染布包紮 · HP +18";
    default: return null;
  }
}
const GOODS_ATK = { whetstone:1.12, "chisel-tool":1.06, "trap-kit":1.08 };
const GOODS_HEAL = { ration:35, wool:25, "heal-crystal":60, spice:20, fodder:15, "dyed-cloth":18 };
const GOODS_STAM = { "well-water":1, wool:1, spice:1 };
function useGoods(name){
  const g = goodsByName(name), s = st(), P = kernel.P, now = kernel.perfTime || 0;
  if(!g || !P || !(s.inventory[name] > 0)) return false;
  /* 防浪費：滿血/滿耐力/更強 Buff 進行中不消耗 */
  const healFull = !GOODS_HEAL[g.id] || P.hp >= P.maxHp;
  const stamFull = !GOODS_STAM[g.id] || P.stamina >= P.maxStamina;
  if((GOODS_HEAL[g.id] || GOODS_STAM[g.id]) && healFull && stamFull){
    kernel.toast("現在用不上「" + name + "」（HP/耐力已滿），先留著", 2.6);
    return false;
  }
  if(GOODS_ATK[g.id] && atkBuffMul() > GOODS_ATK[g.id]){
    kernel.toast("已有更強的攻擊加成（+" + Math.round((atkBuffMul() - 1) * 100) +
      "%，剩 " + Math.ceil(buffs.atkUntil - now) + " 秒），不消耗「" + name + "」", 3);
    return false;
  }
  if(g.id === "lamp-oil" && buffs.lampUntil - now > 270){
    kernel.toast("燈油還很足（剩 " + Math.ceil(buffs.lampUntil - now) + " 秒），不消耗", 2.6);
    return false;
  }
  if(g.id === "horseshoe" && buffs.defUntil - now > 150){
    kernel.toast("護身蹄鐵還在生效（剩 " + Math.ceil(buffs.defUntil - now) + " 秒），不消耗", 2.6);
    return false;
  }
  const msg = applyGoodsEffect(g.id);
  if(!msg){ kernel.toast(name + "無法直接使用，可在商人處賣回", 2.4); return false; }
  s.inventory[name]--;
  if(s.inventory[name] <= 0) delete s.inventory[name];
  if(kernel.SFX) kernel.SFX.ui();
  kernel.toast(msg, 3);
  persist();
  return true;
}

/* ── 買賣 ── */
function spendCoins(npcName, price){
  const s = st();
  if((s.coins || 0) < price){
    const t = TRADERS56[npcName];
    if(t) kernel.subtitle(npcName, t.noMoney, 3.6);
    kernel.toast("珂爾不夠（需要 " + price + "，持有 " + (s.coins || 0) + "）", 2.6);
    return false;
  }
  s.coins -= price;
  return true;
}
function firstBuyLine(npcName){
  const s = st(), t = TRADERS56[npcName];
  if(t && !s.tradeSeen[npcName]){
    s.tradeSeen[npcName] = 1;
    kernel.subtitle(npcName, t.firstBuy, 3.8);
  }
}
function buyGoods(npcName, goodsId, qty){
  const g = goodsById(goodsId);
  if(!g) return false;
  qty = Math.max(1, Math.min(20, qty | 0 || 1));
  /* 特價限購：只有剩餘限購件數享特價，其餘照一般折扣價（不可一次買 20 件全特價） */
  const saleQty = kernel.dailySaleLeft56
    ? Math.min(qty, kernel.dailySaleLeft56(npcName, goodsId)) : 0;
  const price = priceFor(npcName, g.price, goodsId) * saleQty +
    priceFor(npcName, g.price) * (qty - saleQty);
  if(!spendCoins(npcName, price)) return false;
  if(saleQty > 0 && kernel.noteSaleBuy56)
    kernel.noteSaleBuy56(npcName, goodsId, saleQty);
  const s = st();
  s.inventory[g.name] = (s.inventory[g.name] || 0) + qty;
  if(kernel.SFX) kernel.SFX.coin();
  kernel.toast("買入 " + g.name + " ×" + qty + "（-" + price + " 珂爾）· 在交易面板「使用」", 3);
  firstBuyLine(npcName);
  persist();
  return true;
}
function buyArmor(npcName, armorId){
  const a = armorById(armorId), s = st();
  if(!a) return false;
  if(s.ownedArmors.includes(armorId)){ kernel.toast("已持有「" + a.name + "」", 2.4); return false; }
  const price = priceFor(npcName, a.price);
  if(!spendCoins(npcName, price)) return false;
  s.ownedArmors.push(armorId);
  if(kernel.SFX) kernel.SFX.coin();
  kernel.toast("買入防具「" + a.name + "」· 點「裝備」穿上", 3.2);
  firstBuyLine(npcName);
  persist();
  return true;
}
function equipArmor(armorId){
  const a = armorById(armorId), s = st();
  if(!a || !s.ownedArmors.includes(armorId)) return false;
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可更換防具", 2.4); return false;
  }
  s.equippedArmor[a.slot] = armorId;
  applyArmorAppearance();
  if(kernel.SFX) kernel.SFX.ui();
  const sum = armorStats();
  kernel.toast("已裝備「" + a.name + "」（外觀已換上）· 總減傷 " +
    Math.round(sum.defPct * 100) + "%＋固定 " + sum.defFlat +
    " · 重量 " + sum.weight.toFixed(1) + "kg（耐力回復 " +
    Math.round(sum.stamRegenMul * 100) + "%）", 3.4);
  persist();
  return true;
}
/* 卸下防具：欄位留空（null），armorStats 只彙總裝備中欄位，
   減傷/重量立刻下降；外觀同步隱藏。Boss 戰中不可更換（同 equipArmor）。 */
function unequipArmor(armorId){
  const a = armorById(armorId), s = st();
  if(!a || s.equippedArmor[a.slot] !== armorId) return false;
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可更換防具", 2.4); return false;
  }
  s.equippedArmor[a.slot] = null;
  applyArmorAppearance();
  if(kernel.SFX) kernel.SFX.ui();
  const sum = armorStats();
  kernel.toast("已卸下「" + a.name + "」· 總減傷 " +
    Math.round(sum.defPct * 100) + "%＋固定 " + sum.defFlat +
    " · 重量 " + sum.weight.toFixed(1) + "kg（耐力回復 " +
    Math.round(sum.stamRegenMul * 100) + "%）", 3.4);
  persist();
  return true;
}
function sellMaterial(npcName, name, qty){
  const s = st();
  const have = s.materials[name] || 0;
  qty = qty === "all" ? have : Math.max(1, Math.min(have, qty | 0 || 1));
  if(!have || qty <= 0 || !MATERIAL_PRICES56[name]) return false;
  const unit = materialPrice(name, affinityOf(npcName));
  s.materials[name] -= qty;
  if(s.materials[name] <= 0) delete s.materials[name];
  s.coins = (s.coins || 0) + unit * qty;
  syncLootFromMaterials();
  if(kernel.SFX) kernel.SFX.coin();
  kernel.toast("賣出 " + name + " ×" + qty + "（+" + unit * qty + " 珂爾）", 3);
  persist();
  return true;
}
/* 賣回：雜貨/防具/武器（裝備中/使用中不可賣，起始裝備不可賣） */
function sellBack(npcName, kind, idOrName){
  const s = st();
  if(kind === "goods"){
    const g = goodsByName(idOrName);
    if(!g || !(s.inventory[idOrName] > 0)) return false;
    if(goodsInUse56(g.id) > 0){
      kernel.toast("使用中的雜貨不可賣（效果剩 " +
        Math.ceil(goodsInUse56(g.id)) + " 秒）", 2.6); return false;
    }
    const price = sellBackPrice(g.price);
    s.inventory[idOrName]--;
    if(s.inventory[idOrName] <= 0) delete s.inventory[idOrName];
    s.coins = (s.coins || 0) + price;
    kernel.toast("賣回 " + idOrName + "（+" + price + " 珂爾）", 2.8);
  }else if(kind === "armor"){
    const a = armorById(idOrName);
    if(!a || a.starter || !s.ownedArmors.includes(idOrName)) return false;
    if(s.equippedArmor[a.slot] === idOrName){
      kernel.toast("裝備中的防具不可賣，先換下", 2.6); return false;
    }
    const price = sellBackPrice(a.price);
    s.ownedArmors = s.ownedArmors.filter(x => x !== idOrName);
    s.coins = (s.coins || 0) + price;
    kernel.toast("賣回防具「" + a.name + "」（+" + price + " 珂爾）", 2.8);
  }else if(kind === "weapon"){
    const w = (kernel.weaponCatalog ? kernel.weaponCatalog() : [])
      .find(x => x.id === idOrName);
    if(!w || w.starter || !kernel.weaponOwned ||
       !kernel.weaponOwned(idOrName) || !kernel.currentWeapon) return false;
    if(kernel.currentWeapon().id === idOrName){
      kernel.toast("裝備中的武器不可賣，先切換", 2.6); return false;
    }
    const price = sellBackPrice(w.price);
    s.ownedWeapons = (s.ownedWeapons || []).filter(x => x !== idOrName);
    s.coins = (s.coins || 0) + price;
    kernel.toast("賣回武器「" + w.name + "」（+" + price + " 珂爾）", 2.8);
  }else return false;
  if(kernel.SFX) kernel.SFX.coin();
  persist();
  return true;
}

/* ── 開店（UI 在 trade-ui.js，經 kernel.tradeUI 注入）── */
function openTrade(npc){
  if(!npc || !isTrader(npc.name)) return false;
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可交易", 2.4); return false;
  }
  if(kernel.tradeUI) return kernel.tradeUI.open(npc);
  if(kernel.expUI) kernel.expUI.showShop();   // UI 未載入時退回舊商店
  return true;
}
function openTradeByName(name){
  const npc = (kernel.npcs || []).find(n => n.name === name);
  return npc ? openTrade(npc) : false;
}

/* ── 閒聊親密度：包裝 startDialogue，商人先出「閒聊/交易」選擇 ── */
function wrapDialogue(){
  const origStart = kernel.startDialogue;
  if(typeof origStart !== "function" || origStart._tradeWrapped) return;
  const wrapped = function(n, opts){
    if(n && isTrader(n.name) && !(opts && opts.chatOnly) && kernel.tradeUI){
      kernel.tradeUI.choice(n, () => {
        grantChatAffinity(n.name);
        if(kernel.dailyProgress56) kernel.dailyProgress56("chat", n.name);
        origStart(n);
      }, () => openTrade(n));
      return;
    }
    if(n && isTrader(n.name)){
      grantChatAffinity(n.name);
      if(kernel.dailyProgress56) kernel.dailyProgress56("chat", n.name);
    }
    return origStart(n);
  };
  wrapped._tradeWrapped = true;
  kernel.startDialogue = wrapped;
}
function grantChatAffinity(name){
  const s = st();
  s.chatAt = s.chatAt || {};
  const now = Date.now();
  if(now - (s.chatAt[name] || 0) < CHAT_COOLDOWN_MS) return;
  const used = affRecord56("chat")[name] || 0;
  if(used >= 3){ kernel.toast("與" + name + "今天聊得夠多了", "明天再來培養親密度。", 2.6); persist(); return; }
  s.chatAt[name] = now;
  affRecord56("chat")[name] = used + PRICE_TABLE_56.affinityPerChat;
  s.affinity[name] = Math.min(20, (s.affinity[name] | 0) + PRICE_TABLE_56.affinityPerChat);
  const off = Math.round(affinityDiscount(s.affinity[name]) * 100);
  kernel.toast("與" + name + "親密度 +" + PRICE_TABLE_56.affinityPerChat +
    "（現 " + s.affinity[name] + "，交易折扣 " + off + "%" +
    (s.affinity[name] >= PRICE_TABLE_56.haggleMinAffinity ? "，有機會殺價" : "") + "）", 3.2);
  persist();
}

/* ── 要塞巡邏敵對化微調 ──
   聖龍哨兵不主動攻擊（劇情未定案）：靠近要塞吊閘先警告，硬闖警戒圈
   會被哨兵推離（無傷害）＋警戒冷卻；要塞周邊另有巡邏野獸（creatures）。 */
function updateFortPatrol(dt){
  if(!kernel.P || !kernel.P.started || kernel.bossInArena) return;
  fortAlert.shoveCd = Math.max(0, fortAlert.shoveCd - dt);
  const gate = { x: 84, z: -16 };
  const d = Math.hypot(kernel.P.pos.x - gate.x, kernel.P.pos.z - gate.z);
  const now = kernel.perfTime || 0;
  if(d < 17 && d >= 9 && now - fortAlert.warnedAt > 25){
    fortAlert.warnedAt = now;
    kernel.subtitle("聖龍聯合哨兵", "吊閘警戒圈，停步。攻略會議有結論前，誰都不能穿過去。", 4);
  }
  if(d < 9 && fortAlert.shoveCd <= 0){
    fortAlert.shoveCd = 6;
    const dx = kernel.P.pos.x - gate.x, dz = kernel.P.pos.z - gate.z;
    const len = Math.hypot(dx, dz) || 1;
    kernel.P.vel.x += dx / len * 9;
    kernel.P.vel.z += dz / len * 9;
    kernel.P.shake = Math.max(kernel.P.shake || 0, .35);
    kernel.subtitle("聖龍聯合哨兵", "退後！再闖警戒圈，我們就當敵對勢力處理。", 4);
    if(kernel.SFX) kernel.SFX.hurt(false);
    if(kernel.burst) kernel.burst(
      kernel.P.pos.clone().add(new kernel.V3(0, 1.2, 0)), 14,
      { cols:[0x9fb4d8, 0xd8e4f0, 0xffffff], s0:1, s1:4, g:6, life:.6 });
  }
}

function updateTrade(dt){
  updateFortPatrol(dt);
  /* 燈油效果：路燈光暈放大（exploration 每幀寫 opacity，這裡只縮放） */
  const lamps = kernel.explore && kernel.explore.devices && kernel.explore.devices.lamps;
  if(lamps){
    const target = lampOilActive() ? 3.1 : 2.1;
    for(const lamp of lamps)
      if(lamp.sprite) lamp.sprite.scale.set(target, target, 1);
  }
}

function tradeState(){
  const s = st();
  return {
    coins: s.coins || 0, materials: Object.assign({}, s.materials),
    affinity: Object.assign({}, s.affinity),
    ownedArmors: s.ownedArmors.slice(),
    equippedArmor: Object.assign({}, s.equippedArmor),
    armor: armorStats(), atkBuffMul: atkBuffMul(), lampOil: lampOilActive(),
    defBuffMul: (kernel.perfTime || 0) < buffs.defUntil ? buffs.defMul : 1,
    activeGoods: GOODS56.filter(g => goodsInUse56(g.id) > 0).map(g => g.id),
    armorAppearance: applyArmorAppearance(),
    priceTable: PRICE_TABLE_56,
  };
}

export function register(context){
  kernel = context;
  kernel.openTrade = openTrade;
  kernel.openTradeByName = openTradeByName;
  kernel.tradeState = tradeState;
  kernel.addMaterial = addMaterial;
  kernel.armorStats = armorStats;
  kernel.armorDamageMul = armorDamageMul;
  kernel.atkBuffMul = atkBuffMul;
  kernel.applyGoodsEffect = applyGoodsEffect;
  kernel.buyGoods = buyGoods;
  kernel.sellMaterial = sellMaterial;
  kernel.sellBack = sellBack;
  kernel.buyArmor = buyArmor;
  kernel.equipArmor = equipArmor;
  kernel.unequipArmor = unequipArmor;
  kernel.goodsInUse56 = goodsInUse56;
  kernel.applyArmorAppearance = applyArmorAppearance;
  kernel.useGoods = useGoods;
  kernel.updateTrade = updateTrade;
  kernel.tradePriceFor = priceFor;
  kernel.tradeAffinityOf = affinityOf;
  kernel.tradeHaggleOf = haggleOf;
  kernel.isTrader56 = isTrader;
}

export async function init(context){
  kernel = context;
  st();
  /* 舊存檔 P.loot（未持久化）與素材庫存合併一次 */
  if(kernel.P && kernel.P.loot){
    for(const [name, n] of Object.entries(kernel.P.loot))
      if(MATERIAL_PRICES56[name] && !(st().materials[name] > 0))
        st().materials[name] = n;
  }
  syncLootFromMaterials();
  applyArmorAppearance();   // 存檔裝備外觀還原上身
  wrapDialogue();
  persist();
}
