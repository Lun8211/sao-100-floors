/**
 * 第 55 層 格朗札姆 — 經濟＋交易系統（2026-12-31 Cardinal 定價試點）
 * 職責：存檔遷移（只換一次）、每日可重複收入上限 8,800、bound 特級結晶、
 *       商人 NPC 交易（買/賣/賣回）、閒聊親密度與殺價、素材庫存閉環。
 * 價格全部引用 economy-config.js。存檔：floor055_world（版本/每日/交易/綁定），
 * 珂爾餘額與既有 sao055-expansion-v1 同寫（addCol/spendCol 一次寫兩邊）。
 * 四任務 42,000 核對 3D 頁未發放，本模組不新增發放（避免重複計算）。
 */
import {
  ECO55, GOODS55, goodsById, goodsByName, ARMORS55, armorById, ARMOR_SLOTS,
  MATERIAL_PRICES55, TRADERS55, isTrader55, migrateCol, dailyGrant,
  affinityDiscount, haggleRoll, buyPrice, sellBackPrice, materialPrice,
  weaponSellBackPrice, isLegacyWeaponId, materialSellPlan,
  isBoundItem, canSellItem, canCarryOut,
} from "./economy-config.js";

let kernel;
const SAVE_KEY = "floor055_world";
const CHAT_COOLDOWN_MS = 45000;
let S = null;               // floor055_world state
let buffs = { atkMul: 1, atkUntil: 0, lampUntil: 0 };
let capToastDay = null;

/* 共用算法（Cardinal #1122）：Asia/Taipei 00:00 換日，dayIndex 現算不存全塔欄位；
   各項進度各自存上次結算日序，只在新日序更大時重置（分開記進度、防倒退刷）。 */
export const dayIndex55 = (nowMs = Date.now()) => Math.floor((nowMs + 8 * 3600e3) / 86400e3);
export const dayKeyOfIndex55 = idx => {
  const d = new Date(idx * 86400e3);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
};
const indexOfDayKey55 = key => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
  return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400e3) : null;
};
export function todayStr(nowMs = Date.now()) {
  return dayKeyOfIndex55(dayIndex55(nowMs instanceof Date ? nowMs.getTime() : nowMs));
}
function defaults() {
  return { version: 0, col: null, daily: { day: dayIndex55(), date: todayStr(), earned: 0 },
    affDay: { day: -1, chat: {}, gift: {} },
    materials: {}, inventory: {}, affinity: {}, chatAt: {}, tradeSeen: {},
    ownedArmors: ["cloth-wrap"], equippedArmor: { body: "cloth-wrap" },
    legacyWeapons: [],   // 遷移時標記的舊有武器（賣回按舊價四成，Cardinal #1169）
    boundPremium: 0, dragonFirstDone: false };
}
function loadRaw() {
  try { const r = localStorage.getItem(SAVE_KEY); return r ? JSON.parse(r) : null; }
  catch (e) { return null; }
}
function st() {
  if (!S) { const raw = loadRaw();
    S = { ...defaults(), ...(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) }; }
  const d = defaults();
  for (const k of Object.keys(d)) if (S[k] === undefined) S[k] = d[k];
  for (const k of ["daily", "affDay", "materials", "inventory", "affinity", "chatAt", "tradeSeen", "equippedArmor"])
    if (!S[k] || typeof S[k] !== "object" || Array.isArray(S[k])) S[k] = d[k];
  if (!Number.isFinite(S.daily.earned)) S.daily.earned = 0;
  if (!Array.isArray(S.ownedArmors)) S.ownedArmors = ["cloth-wrap"];
  if (!Array.isArray(S.legacyWeapons)) S.legacyWeapons = [];
  S.legacyWeapons = [...new Set(S.legacyWeapons)].filter(isLegacyWeaponId);
  if (!S.ownedArmors.includes("cloth-wrap")) S.ownedArmors.unshift("cloth-wrap");
  S.ownedArmors = [...new Set(S.ownedArmors)].filter(id => armorById(id));
  for (const slot of ARMOR_SLOTS) {
    const id = S.equippedArmor[slot];
    if (id && (!armorById(id) || armorById(id).slot !== slot || !S.ownedArmors.includes(id)))
      delete S.equippedArmor[slot];
  }
  if (!S.equippedArmor.body) S.equippedArmor.body = "cloth-wrap";
  return S;
}
function saveWorld() {
  const s = st();
  if (kernel.player && Number.isFinite(kernel.player.col)) s.col = kernel.player.col;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* 略過 */ }
}
function persist() {          // 兩邊存檔同一次寫入
  saveWorld();
  if (kernel._persistColOrig) kernel._persistColOrig();
  if (kernel.refreshHUD) kernel.refreshHUD();
}
function rollDaily(nowMs = Date.now()) {
  const s = st(), today = dayIndex55(nowMs);
  const stored = Number.isFinite(s.daily.day) ? Math.floor(s.daily.day)
    : indexOfDayKey55(s.daily.date);
  if (stored == null) { s.daily.day = today; s.daily.date = dayKeyOfIndex55(today); }
  else if (today > stored) s.daily = { day: today, date: dayKeyOfIndex55(today), earned: 0 };
  else { s.daily.day = stored; s.daily.date = dayKeyOfIndex55(stored); } // 倒退不重置
  return s.daily;
}
/* 親密度每日額度（Jimmy 定：閒聊 +3、送花 +5、交易不加），自有日序只前進 */
function affRecord(kind) {
  const s = st(), today = dayIndex55();
  if (!s.affDay.chat || typeof s.affDay.chat !== "object") s.affDay.chat = {};
  if (!s.affDay.gift || typeof s.affDay.gift !== "object") s.affDay.gift = {};
  if (!Number.isFinite(s.affDay.day) || today > s.affDay.day)
    s.affDay = { day: today, chat: {}, gift: {} };
  return s.affDay[kind];
}
/**
 * 發放珂爾。repeat=true 計入每日上限（滿額回 0、素材照掉）；
 * 一次性收入 repeat=false 不受上限。回傳實際發放額。
 */
function addCol(amount, opts = {}) {
  const s = st();
  let grant = Math.max(0, Math.round(amount) || 0);
  if (opts.repeat) {
    const daily = rollDaily();
    grant = dailyGrant(grant, daily.earned);
    daily.earned += grant;
    if (grant < amount && capToastDay !== daily.date) {
      capToastDay = daily.date;
      kernel.toast?.("今日收入已達上限",
        `可重複收入每日上限 ${ECO55.dailyCap.toLocaleString("en-US")} 珂爾（4 晚）；素材照樣掉落，明天再來。`, 4);
    }
  }
  kernel.player.col += grant;
  persist();
  return grant;
}
function spendCol(amount) {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  if (kernel.player.col < amount) return false;
  kernel.player.col -= amount;
  persist();
  return true;
}
function dailyState() {
  const d = rollDaily();
  return { day: d.day, date: d.date, earned: d.earned, cap: ECO55.dailyCap,
    left: Math.max(0, ECO55.dailyCap - d.earned) };
}
/* bound 特級結晶：軍需送/鑄錠堆撿/寶箱，綁定本層 */
function addBoundPremium(n = 1) { st().boundPremium += n; persist(); return st().boundPremium; }
function useBoundPremium() {
  const s = st();
  if (!(s.boundPremium > 0)) return false;
  s.boundPremium--;
  kernel.player.hp = Math.min(kernel.player.maxHp, kernel.player.hp + 9000);
  kernel.sfx?.("heal"); persist();
  kernel.toast?.("特級回復結晶（綁定）", "HP +9,000 · 綁定結晶不可賣、不可帶出 55 層", 3);
  return true;
}

/* ── 親密度/殺價 ── */
const affinityOf = name => st().affinity[name] | 0;
const haggleOf = name => haggleRoll(name, affinityOf(name), rollDaily().date); // 有效日序（倒退不換殺價種子）
const priceFor = (name, base) => buyPrice(base, affinityOf(name), haggleOf(name));

/* ── 素材庫存 ── */
function addMaterial(name, n = 1) {
  const s = st();
  s.materials[name] = (s.materials[name] || 0) + n;
  persist();
  return s.materials[name];
}
function atkBuffMul() {
  return (performance.now() / 1000) < buffs.atkUntil ? buffs.atkMul : 1;
}
function lampBuffActive() { return (performance.now() / 1000) < buffs.lampUntil; }
/* 雜貨 buff 生效中視為「正在使用」：同名雜貨不可販售（用掉的那件已消耗，
   擋的是生效期間把同名存貨賣掉造成效果與物品同時變現）。 */
function goodsBuffActive(id) {
  if (id === "whetstone") return atkBuffMul() > 1;
  if (id === "lamp-oil") return lampBuffActive();
  return false;
}

/* ── 雜貨效果 ── */
function applyGoodsEffect(id) {
  const p = kernel.player, now = performance.now() / 1000;
  const heal = n => { p.hp = Math.min(p.maxHp, p.hp + n); };
  switch (id) {
    case "potion": heal(900); return "喝下回復藥水 · HP +900";
    case "heal-crystal": heal(5200); return "捏碎高階回復結晶 · HP +5,200";
    case "premium-crystal": heal(9000); return "捏碎特級回復結晶 · HP +9,000";
    case "ration": heal(600); p.stamina = 100; return "吃下軍用乾糧 · HP +600、耐力全滿";
    case "waterskin": p.stamina = 100; return "喝下雪原水 · 耐力全滿";
    case "pine-resin": heal(300); return "松脂暖身 · HP +300";
    case "whetstone": buffs.atkMul = 1.12; buffs.atkUntil = now + 180;
      return "磨利劍刃 · 攻擊 +12%（180 秒）";
    case "lamp-oil": buffs.lampUntil = now + 300; kernel.applySky?.();
      return "添了燈油 · 夜間燈火更亮（300 秒）";
    case "inn-night": p.hp = p.maxHp; p.stamina = 100;
      return "在鋼鐵旅店睡了一晚 · HP/耐力全滿";
    default: return null;
  }
}
function useGoods(name) {
  if (isBoundItem(name)) return useBoundPremium();
  const g = goodsByName(name), s = st();
  if (!g || !(s.inventory[name] > 0)) return false;
  const msg = applyGoodsEffect(g.id);
  if (!msg) { kernel.toast?.(name, "收藏品，可在商人處賣回", 2.4); return false; }
  s.inventory[name]--;
  if (s.inventory[name] <= 0) delete s.inventory[name];
  kernel.sfx?.("heal"); kernel.toast?.(msg, "", 3); persist();
  return true;
}

/* ── 買賣 ── */
function firstBuyLine(npcName) {
  const s = st(), t = TRADERS55[npcName];
  if (t && !s.tradeSeen[npcName]) {
    s.tradeSeen[npcName] = 1;
    kernel.toast?.(npcName, t.firstBuy, 3.8);
  }
}
function noMoney(npcName, price) {
  const t = TRADERS55[npcName];
  kernel.toast?.("珂爾不夠",
    `${t ? t.noMoney + " " : ""}需要 ${price.toLocaleString("en-US")}，持有 ${kernel.player.col.toLocaleString("en-US")}`, 3.4);
}
function buyGoods(npcName, goodsId, qty = 1) {
  const g = goodsById(goodsId);
  if (!g) return false;
  qty = g.kind === "service" ? 1 : Math.max(1, Math.min(20, qty | 0 || 1));
  const unit = g.noDiscount ? g.price : priceFor(npcName, g.price);
  if (!spendCol(unit * qty)) { noMoney(npcName, unit * qty); return false; }
  if (g.kind === "service") {
    const msg = applyGoodsEffect(g.id);
    kernel.toast?.(g.name, `${msg}（-${unit.toLocaleString("en-US")} 珂爾）`, 3.4);
  } else {
    const s = st();
    s.inventory[g.name] = (s.inventory[g.name] || 0) + qty;
    kernel.toast?.(`買入 ${g.name} ×${qty}`,
      `-${(unit * qty).toLocaleString("en-US")} 珂爾 · 在交易面板「持有」使用`, 3);
  }
  kernel.sfx?.("chime"); firstBuyLine(npcName); persist();
  return true;
}
function buyArmor(npcName, armorId) {
  const a = armorById(armorId), s = st();
  if (!a) return false;
  if (s.ownedArmors.includes(armorId)) { kernel.toast?.(`已持有「${a.name}」`, "", 2.4); return false; }
  const price = priceFor(npcName, a.price);
  if (!spendCol(price)) { noMoney(npcName, price); return false; }
  s.ownedArmors.push(armorId);
  kernel.sfx?.("chime");
  kernel.toast?.(`買入防具「${a.name}」`, `-${price.toLocaleString("en-US")} 珂爾 · 點「裝備」穿上`, 3.2);
  firstBuyLine(npcName); persist();
  return true;
}
function equipArmor(armorId) {
  const a = armorById(armorId), s = st();
  if (!a || !s.ownedArmors.includes(armorId)) return false;
  if (kernel.bossFightActive || kernel.bossState?.active) {
    kernel.toast?.("Boss 戰中不可更換防具", "", 2.4); return false;
  }
  s.equippedArmor[a.slot] = armorId;
  const sum = kernel.armorStats ? kernel.armorStats() : { defPct: 0, defFlat: 0 };
  kernel.sfx?.("chime");
  kernel.toast?.(`已裝備「${a.name}」`,
    `總減傷 ${Math.round(sum.defPct * 100)}%＋固定 ${sum.defFlat}（上限 45%）`, 3);
  persist();
  return true;
}
/** 卸下防具：head/feet 清空欄位、body 回起始布衣；數值由 armorStats
 *  依 equippedArmor 即時彙總，卸下即掉數值（無累加狀態）。 */
function unequipArmor(armorIdOrSlot) {
  const s = st();
  const a = armorById(armorIdOrSlot);
  const slot = a ? a.slot : armorIdOrSlot;
  if (!ARMOR_SLOTS.includes(slot)) return false;
  const cur = s.equippedArmor[slot];
  if (!cur || (a && cur !== armorIdOrSlot)) return false;
  if (kernel.bossFightActive || kernel.bossState?.active) {
    kernel.toast?.("Boss 戰中不可更換防具", "", 2.4); return false;
  }
  if (slot === "body") {
    if (cur === "cloth-wrap") return false; // 已是起始布衣，無可再卸
    s.equippedArmor.body = "cloth-wrap";
  } else delete s.equippedArmor[slot];
  const sum = kernel.armorStats ? kernel.armorStats() : { defPct: 0, defFlat: 0 };
  kernel.sfx?.("chime");
  kernel.toast?.(`已卸下「${armorById(cur)?.name || cur}」`,
    `總減傷 ${Math.round(sum.defPct * 100)}%＋固定 ${sum.defFlat}（上限 45%）`, 3);
  persist();
  return true;
}
/** 賣素材：收入計入每日上限；滿額不收（素材保留） */
function sellMaterial(npcName, name, qty = 1) {
  const s = st();
  if (!canSellItem(name)) {
    kernel.toast?.("不可販售", `${name} 綁定 55 層，不可賣、不可帶出。`, 3); return false;
  }
  const have = s.materials[name] || 0;
  if (!have || !MATERIAL_PRICES55[name]) return false;
  const want = qty === "all" ? have : Math.max(1, Math.min(have, qty | 0 || 1));
  const unit = materialPrice(name, affinityOf(npcName));
  /* 整件付款（Cardinal #1169）：先以今日剩餘額度算可賣件數，不足一件拒收，
     不截斷金額扣件（舊版剩 50、單價 120 會扣 1 件只付 50）。 */
  const plan = materialSellPlan(unit, want, have, dailyState().left);
  if (plan.qty <= 0) {
    kernel.toast?.("今日額度不足",
      `${name} 單價 ${unit.toLocaleString("en-US")}，今日可重複收入只剩 ${dailyState().left.toLocaleString("en-US")}，不足一件不收、素材保留，明天再來。`, 3.4);
    return false;
  }
  const grant = addCol(plan.amount, { repeat: true, source: "sell-material" });
  if (grant !== plan.amount) return false;    // 理論上整件必足額；不符不扣素材
  s.materials[name] -= plan.qty;
  if (s.materials[name] <= 0) delete s.materials[name];
  kernel.sfx?.("chime");
  kernel.toast?.(`賣出 ${name} ×${plan.qty}`,
    `+${grant.toLocaleString("en-US")} 珂爾` +
    (plan.qty < want ? `（今日額度只收 ${plan.qty} 件，其餘保留）` : ""), 3);
  persist();
  return true;
}
function sellBack(npcName, kind, idOrName) {
  const s = st();
  if (!canSellItem(idOrName)) {
    kernel.toast?.("不可販售", `${idOrName} 綁定 55 層，不可賣、不可帶出。`, 3); return false;
  }
  let price = 0, label = idOrName, apply = null;
  if (kind === "goods") {
    const g = goodsByName(idOrName);
    if (!g || !(s.inventory[idOrName] > 0)) return false;
    if (goodsBuffActive(g.id)) {
      kernel.toast?.("使用中的雜貨不可賣", "效果結束後再賣。", 2.6); return false;
    }
    price = sellBackPrice(g.price);
    apply = () => { s.inventory[idOrName]--;
      if (s.inventory[idOrName] <= 0) delete s.inventory[idOrName]; };
  } else if (kind === "armor") {
    const a = armorById(idOrName);
    if (!a || a.starter || !s.ownedArmors.includes(idOrName)) return false;
    if (s.equippedArmor[a.slot] === idOrName) {
      kernel.toast?.("裝備中的防具不可賣", "先換下再賣。", 2.6); return false;
    }
    price = sellBackPrice(a.price); label = a.name;
    apply = () => { s.ownedArmors = s.ownedArmors.filter(x => x !== idOrName); };
  } else if (kind === "weapon") {
    const w = (kernel.weaponShop?.list() || []).find(x => x.id === idOrName);
    if (!w || w.price === 0 || !w.owned) return false;
    if (w.id === "ironlord-hammer") {
      kernel.toast?.("不可販售", "鑄鐵君主之錘只認打贏它的人，不進商店。", 3); return false;
    }
    if (w.equipped) { kernel.toast?.("裝備中的武器不可賣", "先切換再賣。", 2.6); return false; }
    /* 舊有武器（遷移標記）按舊價四成 1,800/3,840；新買的按新價四成。
       賣掉即清除標記，之後以新價再買入者按新價賣回（Cardinal #1169）。 */
    price = weaponSellBackPrice(idOrName, s.legacyWeapons.includes(idOrName));
    label = w.name;
    apply = () => {
      if (!kernel.weaponShop.sell(idOrName)) return false;
      s.legacyWeapons = s.legacyWeapons.filter(x => x !== idOrName);
      return true;
    };
  } else return false;
  /* 賣回是資本回收（買價打折後仍高於賣回價 40%，無套利迴圈），不計每日
     可重複收入上限；否則武器賣回 13,200/17,600 > 每日上限 8,800 永遠賣不掉。
     農場素材 sellMaterial 仍計上限。 */
  if (price <= 0) return false;
  if (apply() === false) return false;        // 先確認物品真的移除才付款
  const grant = addCol(price, { repeat: false, source: "sell-back" });
  if (grant <= 0) return false;
  kernel.sfx?.("chime");
  kernel.toast?.(`賣回 ${label}`, `+${grant.toLocaleString("en-US")} 珂爾`, 2.8);
  persist();
  return true;
}

/* ── 開店/閒聊 ── */
function openTrade(npc) {
  if (!npc || !isTrader55(npc.def ? npc.def.name : npc.name)) return false;
  if (kernel.bossFightActive) { kernel.toast?.("Boss 戰中不可交易", "", 2.4); return false; }
  return kernel.tradeUI ? kernel.tradeUI.open(npc) : false;
}
function openTradeByName(name) {
  const npc = (kernel.npcs || []).find(n => n.def && n.def.name === name) ||
    { def: { name }, name, x: 0, z: 0 };
  return openTrade(npc);
}
function grantChatAffinity(name) {
  const s = st(), now = Date.now();
  if (now - (s.chatAt[name] || 0) < CHAT_COOLDOWN_MS) return;
  const used = affRecord("chat")[name] || 0;
  if (used >= 3) { kernel.toast?.(`與${name}今天聊得夠多了`, "明天再來培養親密度。", 2.6); persist(); return; }
  s.chatAt[name] = now;
  affRecord("chat")[name] = used + ECO55.affinityPerChat;
  s.affinity[name] = Math.min(20, (s.affinity[name] | 0) + ECO55.affinityPerChat);
  const off = Math.round(affinityDiscount(s.affinity[name]) * 100);
  kernel.toast?.(`與${name}親密度 +${ECO55.affinityPerChat}`,
    `現 ${s.affinity[name]}，交易折扣 ${off}%` +
    (s.affinity[name] >= ECO55.haggleMinAffinity ? "，有機會殺價" : ""), 3.2);
  persist();
}
function wrapDialogue() {
  const orig = kernel.openDialogue;
  if (typeof orig !== "function" || orig._tradeWrapped) return;
  const wrapped = function (n) {
    if (n && n.def && isTrader55(n.def.name) && kernel.tradeUI) {
      kernel.tradeUI.choice(n, () => { grantChatAffinity(n.def.name); orig(n); },
        () => openTrade(n));
      return;
    }
    return orig(n);
  };
  wrapped._tradeWrapped = true;
  kernel.openDialogue = wrapped;
}

/* ── 遷移（只換一次）── */
function migrateOnce() {
  const s = st();
  if (s.version >= ECO55.version) {
    // 已遷移：餘額以 expansion 存檔為準（spend 路徑都寫它），無則用鏡像
    let expCol = null;
    try { expCol = JSON.parse(localStorage.getItem("sao055-expansion-v1") || "null")?.col; }
    catch (e) { /* 忽略 */ }
    if (Number.isFinite(expCol)) kernel.player.col = expCol;
    else if (Number.isFinite(s.col)) kernel.player.col = s.col;
    return { migrated: false, col: kernel.player.col };
  }
  let oldCol = null;
  try {
    const exp = JSON.parse(localStorage.getItem("sao055-expansion-v1") || "null");
    if (exp && Number.isFinite(exp.col)) oldCol = exp.col;
    else if (localStorage.getItem("sao055-weapons-v1")) oldCol = ECO55.legacyStartCol;
  } catch (e) { /* 忽略 */ }
  kernel.player.col = migrateCol(oldCol);   // 新玩家 oldCol=null → 0，不扣
  /* 舊有武器標記（Cardinal #1169）：遷移當下已持有的雪原戰錘/裂谷雙手巨劍
     是舊價（4,500/9,600）買的，賣回只按舊價四成；新玩家無舊存檔不標記，
     之後以新價買入者不標記、按新價四成賣回。直接讀武器存檔，不依賴模組順序。 */
  if (oldCol !== null) {
    try {
      const owned = JSON.parse(localStorage.getItem("sao055-weapons-v1") || "null")?.ownedWeapons;
      if (Array.isArray(owned))
        s.legacyWeapons = [...new Set(owned)].filter(isLegacyWeaponId);
    } catch (e) { /* 武器存檔損壞：不標記，不擋遷移 */ }
  }
  s.version = ECO55.version;
  rollDaily();
  persist();                                 // 版本標記與新餘額同寫兩邊
  if (oldCol !== null)
    kernel.toast?.("Cardinal 定價遷移",
      `舊餘額 ${oldCol.toLocaleString("en-US")} → ${kernel.player.col.toLocaleString("en-US")} 珂爾（扣起始 128,400、上限 110,000，只換一次；已購武器保留）`, 5);
  return { migrated: true, oldCol, col: kernel.player.col };
}

function tradeState() {
  const s = st();
  return { col: kernel.player.col, coins: kernel.player.col,
    materials: { ...s.materials }, inventory: { ...s.inventory },
    affinity: { ...s.affinity }, ownedArmors: s.ownedArmors.slice(),
    equippedArmor: { ...s.equippedArmor }, boundPremium: s.boundPremium,
    legacyWeapons: s.legacyWeapons.slice(),
    daily: dailyState(), armor: kernel.armorStats ? kernel.armorStats() : null,
    version: s.version };
}

export function register(context) {
  kernel = context;
  kernel.addCol = addCol;
  kernel.refundCol = n => { kernel.player.col += Math.max(0, Math.round(n) || 0); persist(); };
  kernel.claimDragonFirst = () => { const s = st();
    if (s.dragonFirstDone) return false; s.dragonFirstDone = true; persist(); return true; };
  kernel.spendCol = spendCol;
  kernel.dailyColState = dailyState;
  kernel.addBoundPremium = addBoundPremium;
  kernel.useBoundPremium = useBoundPremium;
  kernel.canCarryOut55 = canCarryOut;
  kernel.openTrade = openTrade;
  kernel.openTradeByName = openTradeByName;
  kernel.tradeState = tradeState;
  kernel.addMaterial = addMaterial;
  kernel.buyGoods = buyGoods;
  kernel.sellMaterial = sellMaterial;
  kernel.sellBack = sellBack;
  kernel.buyArmor = buyArmor;
  kernel.equipArmor = equipArmor;
  kernel.unequipArmor = unequipArmor;
  kernel.lampBuffActive55 = lampBuffActive;
  kernel.useGoods = useGoods;
  kernel.atkBuffMul55 = atkBuffMul;
  kernel.tradePriceFor = priceFor;
  kernel.tradeAffinityOf = affinityOf;
  kernel.addAffinity55 = (name, n = 1, kind = "quest") => {  // 支線不計每日額度；送禮 kind="gift" 每日 +5
    const s = st();
    if (kind === "gift" && n > 0) {
      const used = affRecord("gift")[name] || 0;
      n = Math.min(n, Math.max(0, 5 - used));
      if (n <= 0) { persist(); return s.affinity[name] | 0; }
      affRecord("gift")[name] = used + n;
    }
    s.affinity[name] = Math.min(20, Math.max(0, (s.affinity[name] | 0) + n));
    persist();
    return s.affinity[name];
  };
  kernel.tradeHaggleOf = haggleOf;
  kernel.isTrader55 = isTrader55;
  kernel._armorState = () => st();
  // trade-ui 讀 expState 形狀（coins/materials/inventory/ownedArmors…）
  Object.defineProperty(kernel, "expState", { configurable: true, get() {
    const s = st();
    return { get coins() { return kernel.player.col; },
      materials: s.materials, inventory: s.inventory, affinity: s.affinity,
      ownedArmors: s.ownedArmors, equippedArmor: s.equippedArmor,
      boundPremium: s.boundPremium, legacyWeapons: s.legacyWeapons };
  } });
}
export async function init(context) {
  kernel = context;
  st();
  kernel._persistColOrig = kernel.persistCol || null;
  kernel.persistCol = () => persist();
  migrateOnce();
  // 武器目錄 adapter（trade-ui 用）；君主之錘商店不賣（weapon-shop 已移除販售）
  kernel.weaponCatalog = () => (kernel.weaponShop?.list() || [])
    .filter(w => w.price > 0)
    .map(w => ({ ...w, icon: w.id === "rift-greatsword" ? "greatsword" : "hammer",
      hue: w.id === "rift-greatsword" ? "#ffc46a" : "#bfe6fa",
      desc: w.desc, stats: { 單發: Math.round(w.dmgMul * 100), 攻速: Math.round(w.speedMul * 100),
        距離: Math.round(w.rangeMul * 100) } }));
  kernel.weaponOwned = id => !!(kernel.weaponShop?.list() || []).find(w => w.id === id && w.owned);
  kernel.currentWeapon = () => (kernel.weaponShop?.list() || []).find(w => w.equipped) || { id: "" };
  kernel.buyWeapon = id => {
    const ownedBefore = kernel.weaponOwned(id);
    const r = kernel.weaponShop?.buy(id);
    if (r?.ok && !ownedBefore) {   // 以新價新買入：清除可能殘留的舊標記
      const s = st();
      s.legacyWeapons = s.legacyWeapons.filter(x => x !== id);
    }
    persist(); return !!r?.ok;
  };
  kernel.equipWeapon = id => !!kernel.weaponShop?.equip(id)?.ok;
  kernel.unequipWeapon = () => !!kernel.weaponShop?.equip("standard-sword")?.ok; // 卸下＝切回制式直劍，數值回到基準
  wrapDialogue();
  persist();
  if (window.__game) window.__game.trade55 = { state: tradeState, addCol, dailyState };
}
