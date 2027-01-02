/**
 * 第 55 層 格朗札姆 — Cardinal 定價＋交易目錄集中表（2026-12-31）
 * 來源：#1122 Cardinal 定價（1 晚旅店 = 2,200 Col 為錨）、Jimmy 接受定價表，
 *       鑄鐵君主之錘只 Boss 掉落、商店不賣。全部價格只改本檔。
 * 純函數（遷移/每日上限/殺價/防具彙總）無 DOM/Three 依賴，Node 可直接測。
 * 四個任務 42,000：核對 3D 頁目前未發放（只在設計文件），本檔只記錄、
 * 不新增發放，避免重複計算；日後任務系統落地時再接 once 發放。
 */
export const ECO55 = {
  version: 1,                       // 存檔遷移版本（只換一次）
  innNight: 2200,                   // 1 晚錨點
  startCol: 0,                      // 起始 128,400 → 0（全塔新手包另案）
  legacyStartCol: 128400,
  migrateCap: 110000,               // 50 晚上限
  potion: 40, healCrystal: 1600, premiumCrystal: 5500,
  diner: [600, 900], repair: 2000,  // 不動
  weapons: { "snow-warhammer": 33000, "rift-greatsword": 44000,
    "ironlord-hammer": null },      // null = 商店不賣、只 Boss 掉落
  legacyWeaponPrices: { "snow-warhammer": 4500, "rift-greatsword": 9600 },
  // Cardinal #1169：遷移前已持有的舊武器只按舊價四成賣回（1,800/3,840），
  // 賣掉後再以新價買入者才按新價四成（13,200/17,600）。
  oneTime: { bossFirst: 26400, dragonFirst: 8800, iceAll: 2200,
    questsTotal: 42000,             // 未發放（見檔頭），不新增發放
    chests: { vault: 6400, tower: 3500, bath: 2200, snow: 4400, canyon: 5500 } },
  dailyCap: 8800,                   // 可重複收入每日總額上限（4 晚）
  daily: { bossRepeat: 4400, dragonRepeat: 2200, iceChallenge: 800,
    training: 600, ingotPile: 240, slagPillar: 80, minion: 160,
    ration: 1500,                   // 乾糧折現不動
    wildMonster: [330, 550], fishDivisor: 4 },
  sellBackRate: 0.4,
  affinityPerChat: 1, affinityDiscountPerPoint: 0.02, affinityDiscountCap: 0.15,
  haggleMinAffinity: 2, haggleChance: 0.35, haggleExtra: [0.05, 0.10],
  armorDefCap: 0.45,                // 防具減傷上限 45%
  boundPremiumName: "特級回復結晶（綁定）",
};

/* ── 純函數 ── */
/** 舊存檔遷移：min(max(舊-128400,0),110000)；新玩家（oldCol=null）不扣、給 0 */
export function migrateCol(oldCol) {
  if (oldCol === null || oldCol === undefined || !Number.isFinite(oldCol))
    return ECO55.startCol;
  return Math.min(Math.max(oldCol - ECO55.legacyStartCol, 0), ECO55.migrateCap);
}
/** 每日上限發放：回傳實際可給（滿額 0，素材照掉） */
export function dailyGrant(amount, earnedToday, cap = ECO55.dailyCap) {
  const left = Math.max(0, cap - Math.max(0, earnedToday || 0));
  return Math.max(0, Math.min(Math.round(amount) || 0, left));
}
export function affinityDiscount(a) {
  return Math.min(ECO55.affinityDiscountCap,
    Math.max(0, a | 0) * ECO55.affinityDiscountPerPoint);
}
/** 殺價：日期+商人雜湊，同日同人不重擲（防刷）；親密度未達標 0 */
export function haggleRoll(npcName, affinity, dateStr) {
  if ((affinity | 0) < ECO55.haggleMinAffinity) return 0;
  const s = String(dateStr || "") + "|" + npcName;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  const u = ((h >>> 0) % 10000) / 10000;
  if (u >= ECO55.haggleChance) return 0;
  const [lo, hi] = ECO55.haggleExtra;
  return lo + (u / ECO55.haggleChance) * (hi - lo);
}
export function buyPrice(base, affinity, haggleExtra) {
  const off = Math.min(0.3, affinityDiscount(affinity) + (haggleExtra || 0));
  return Math.max(1, Math.round(base * (1 - off)));
}
export const sellBackPrice = base => Math.max(1, Math.round(base * ECO55.sellBackRate));
/** 武器賣回價：legacy=true（遷移時標記的舊有武器）按舊價、否則按新價，皆四成。
 *  商店不賣/未知武器回 0（君主之錘不可賣，由 trade.js 另擋）。 */
export function weaponSellBackPrice(id, legacy = false) {
  const base = legacy ? ECO55.legacyWeaponPrices[id] : ECO55.weapons[id];
  return Number.isFinite(base) && base > 0 ? sellBackPrice(base) : 0;
}
export const isLegacyWeaponId = id =>
  Object.prototype.hasOwnProperty.call(ECO55.legacyWeaponPrices, id);
/** 素材整件付款計畫（Cardinal #1169）：先算今日額度買得起幾整件，
 *  不足一件 qty=0 拒收，絕不截斷金額扣件。回傳 {qty, amount}。 */
export function materialSellPlan(unit, wantQty, have, leftToday) {
  const u = Math.floor(unit) || 0;
  if (u <= 0) return { qty: 0, amount: 0 };
  const want = wantQty === "all" ? have : Math.max(0, Math.floor(wantQty) || 0);
  const qty = Math.max(0, Math.min(want, Math.max(0, Math.floor(have) || 0),
    Math.floor(Math.max(0, leftToday || 0) / u)));
  return { qty, amount: qty * u };
}
export function materialPrice(name, affinity) {
  const base = MATERIAL_PRICES55[name];
  if (!base) return 0;
  return Math.round(base * (1 + Math.min(0.10, Math.max(0, affinity | 0) * 0.01)));
}
/** 防具彙總：defPct 合計封頂 45% */
export function armorTotals(pieces) {
  let defPct = 0, defFlat = 0, weight = 0;
  for (const a of pieces || []) {
    if (!a) continue;
    defPct += a.defPct || 0; defFlat += a.defFlat || 0; weight += a.weight || 0;
  }
  return { defPct: Math.min(ECO55.armorDefCap, defPct), defFlat, weight };
}
export const armorDamage = (amount, totals) => {
  if (!Number.isFinite(amount) || amount <= 0) return amount; // 非傷害不被減傷改成 1
  const pct = Math.min(ECO55.armorDefCap, Math.max(0, totals?.defPct || 0));
  return Math.max(1, Math.round(amount * (1 - pct) - (totals?.defFlat || 0)));
};
/** bound 結晶：不可賣、不可帶出 55 層 */
export const isBoundItem = name => name === ECO55.boundPremiumName;
export const canSellItem = name => !isBoundItem(name);
export const canCarryOut = name => !isBoundItem(name);

/* ── 雜貨（effect 由 trade.js 執行；service 買入即用、不入庫存）── */
export const GOODS55 = [
  { id: "potion", name: "回復藥水", kind: "food", price: ECO55.potion, icon: "flask", hue: "#e86a7a",
    desc: "格朗札姆制式藥水，苦得很有存在感。", effect: "使用：回復 900 HP", stats: { 回復: 900 } },
  { id: "heal-crystal", name: "高階回復結晶", kind: "crystal", price: ECO55.healCrystal, icon: "crystal", hue: "#7df2c8",
    desc: "捏碎即用的高階結晶，攻略組標配。", effect: "使用：回復 5,200 HP", stats: { 回復: 5200 } },
  { id: "premium-crystal", name: "特級回復結晶", kind: "crystal", price: ECO55.premiumCrystal, icon: "crystal", hue: "#ffd75e",
    desc: "55 層特級結晶（2.5 晚）。買的可以賣回；軍需送/撿的綁定不可賣。",
    effect: "使用：回復 9,000 HP", stats: { 回復: 9000 } },
  { id: "ration", name: "軍用乾糧", kind: "food", price: 220, icon: "ration", hue: "#c98a4a",
    desc: "能放三個月的乾糧，味道也像放了三個月。", effect: "使用：回復 600 HP＋耐力全滿", stats: { 回復: 600, 耐力: 100 } },
  { id: "whetstone", name: "重鍛鋼磨石", kind: "tool", price: 360, icon: "stone", hue: "#9fb4c8",
    desc: "布洛克爐邊的磨石，刃口立刻醒過來。", effect: "使用：攻擊 +12%，持續 180 秒", stats: { 攻擊: 12, 秒數: 180 } },
  { id: "rope", name: "峽谷攀繩", kind: "tool", price: 440, icon: "rope", hue: "#b8a888",
    desc: "裂谷邊緣的保險，收藏兼應急。", effect: "收藏品（可賣回）", stats: {} },
  { id: "waterskin", name: "雪原水袋", kind: "drink", price: 180, icon: "flask", hue: "#7fd4e8",
    desc: "西山融雪水，冰得牙疼。", effect: "使用：耐力全滿", stats: { 耐力: 100 } },
  { id: "lamp-oil", name: "要塞燈油", kind: "tool", price: 260, icon: "lamp", hue: "#ffb968",
    desc: "廣場路燈同款，夜路亮一圈。", effect: "使用：夜間燈火提升 300 秒", stats: { 照明: 40, 秒數: 300 } },
  { id: "pine-resin", name: "松脂火種", kind: "tool", price: 150, icon: "stone", hue: "#d88a3a",
    desc: "南松林的松脂，雪原篝火的好朋友。", effect: "使用：回復 300 HP", stats: { 回復: 300 } },
  { id: "inn-night", name: "鋼鐵旅店 · 一晚", kind: "service", price: ECO55.innNight, icon: "blanket", hue: "#c44a52",
    desc: "標準房一晚 2,200（定價錨點）。艾瑪保證不吵你。", effect: "買入即休息：HP/耐力全滿",
    stats: { 回復: 9999 }, noDiscount: true },
];
export const goodsById = id => GOODS55.find(g => g.id === id) || null;
export const goodsByName = name => GOODS55.find(g => g.name === name) || null;

/* ── 防具（三欄位 body/head/feet；價格以 1 晚 2,200 為單位）── */
export const ARMORS55 = [
  { id: "cloth-wrap", name: "攻略組布裹衣", slot: "body", price: 0, starter: true, icon: "armor-cloth", hue: "#a89878",
    defPct: 0.03, defFlat: 0, weight: 1.2, desc: "起始布衣，聊勝於無。", stats: { 減傷: 3, 重量: 1.2 } },
  { id: "wool-cloak", name: "防寒羊毛斗篷", slot: "body", price: 2200, icon: "cloak", hue: "#7a8a6a",
    defPct: 0.08, defFlat: 10, weight: 2.4, desc: "一晚的價，雪原夜風不透。", stats: { 減傷: 8, 固定: 10, 重量: 2.4 } },
  { id: "leather-hunter", name: "松林獵人皮甲", slot: "body", price: 4400, icon: "armor-leather", hue: "#8a5a34",
    defPct: 0.13, defFlat: 20, weight: 3.6, desc: "南松林獵人硝製，輕便耐刮。", stats: { 減傷: 13, 固定: 20, 重量: 3.6 } },
  { id: "iron-plate", name: "格朗札姆鐵胸甲", slot: "body", price: 8800, icon: "armor-iron", hue: "#9fb4c8",
    defPct: 0.20, defFlat: 40, weight: 7.5, desc: "四晚的價，血盟制式胸甲。", stats: { 減傷: 20, 固定: 40, 重量: 7.5 } },
  { id: "frost-scale", name: "霜鱗鎧", slot: "body", price: 13200, icon: "armor-scale", hue: "#5d8aa8",
    defPct: 0.27, defFlat: 60, weight: 6.2, desc: "凍骨與冰晶層疊的鱗鎧，六晚的價。", stats: { 減傷: 27, 固定: 60, 重量: 6.2 } },
  { id: "forge-helm", name: "鍛爐護額盔", slot: "head", price: 3300, icon: "helm", hue: "#b8a888",
    defPct: 0.05, defFlat: 10, weight: 1.6, desc: "防落石也防火星。", stats: { 減傷: 5, 固定: 10, 重量: 1.6 } },
  { id: "sentinel-helm", name: "鋼門哨兵銀盔", slot: "head", price: 5500, icon: "helm-silver", hue: "#c8d4dc",
    defPct: 0.09, defFlat: 20, weight: 2.8, desc: "仿城門哨兵的銀盔（無公會紋章）。", stats: { 減傷: 9, 固定: 20, 重量: 2.8 } },
  { id: "trail-boots", name: "松林登山靴", slot: "feet", price: 2200, icon: "boots", hue: "#6a4a2e",
    defPct: 0.04, defFlat: 0, weight: 1.4, desc: "南松林濕土也不滑。", stats: { 減傷: 4, 重量: 1.4 } },
  { id: "iron-greaves", name: "鐵脛甲靴", slot: "feet", price: 4400, icon: "boots-iron", hue: "#8d99a5",
    defPct: 0.08, defFlat: 20, weight: 3.2, desc: "灰狼咬上來先崩牙。", stats: { 減傷: 8, 固定: 20, 重量: 3.2 } },
];
export const armorById = id => ARMORS55.find(a => a.id === id) || null;
export const ARMOR_SLOTS = ["body", "head", "feet"];
export const ARMOR_SLOT_LABEL = { body: "身體", head: "頭部", feet: "腳部" };

/* ── 素材收購（野外掉落/採集閉環；賣出計入每日上限）── */
export const MATERIAL_PRICES55 = {
  "凍骨碎片": 120, "霜紋鋼片": 220, "白狼毛皮": 160, "狼王獠牙": 480,
  "鑄鐵甲殼": 200, "蠍尾毒囊": 420, "風化骨片": 90,
  "松林狼牙": 140, "灰狼毛皮": 130, "松脂塊": 80, "伐木營木材": 110,
  "冰元素核心": 380, "禿鷹羽": 150, "凍骨將軍徽記": 900,
  "無名村藥草": 95, "水晶碎片": 260,
};
export const MATERIAL_ICON = {
  "凍骨碎片": "bone", "霜紋鋼片": "shard", "白狼毛皮": "woolball", "狼王獠牙": "fang",
  "鑄鐵甲殼": "scale", "蠍尾毒囊": "flask", "風化骨片": "bone",
  "松林狼牙": "fang", "灰狼毛皮": "woolball", "松脂塊": "stone", "伐木營木材": "gear-wood",
  "冰元素核心": "moss-crystal", "禿鷹羽": "wing", "凍骨將軍徽記": "coin-old",
  "無名村藥草": "herb", "水晶碎片": "crystal",
};

/* ── 商人目錄：每個商城相關 NPC 一份 ── */
const ALL_MATS = Object.keys(MATERIAL_PRICES55);
export const TRADERS55 = {
  "布洛克": { shopName: "鍛爐巷 · 布洛克工坊", goods: ["whetstone", "rope"],
    weapons: ["snow-warhammer", "rift-greatsword"],
    armors: ["iron-plate", "frost-scale", "forge-helm", "iron-greaves"],
    buyback: ["霜紋鋼片", "鑄鐵甲殼", "水晶碎片", "凍骨將軍徽記"],
    greet: "爐子正熱。武器在架上、防具在牆邊，君主之錘？那把只認打贏它的人，店裡不賣。",
    firstBuy: "好眼光。這件經得起敲，壞了拿回來我修。",
    noMoney: "珂爾不夠就先去野外賣素材，或跟我多聊聊，熟了好說話。",
    haggle: "你打鐵的節奏我看在眼裡。行，讓一點，別跟奧黛特說。" },
  "奧黛特": { shopName: "軍需庫 · 奧黛特櫃台", goods: ["potion", "heal-crystal", "premium-crystal", "ration"],
    weapons: [], armors: ["iron-plate", "sentinel-helm"],
    buyback: ["凍骨碎片", "霜紋鋼片", "鑄鐵甲殼"],
    greet: "每一顆結晶都要有去向。送的特級結晶綁定本層、不可賣，帳上寫得很清楚。",
    firstBuy: "登記好了。遺失不補，聽清楚了嗎。",
    noMoney: "軍需不賒帳。先賣素材，或去領今日乾糧折現。",
    haggle: "……只此一次。帳本上我自己補，別聲張。" },
  "嘉蓮": { shopName: "商隊 · 格朗札姆⇄帕尼", goods: ["ration", "waterskin", "rope", "lamp-oil", "heal-crystal"],
    weapons: [], armors: ["wool-cloak", "trail-boots"],
    buyback: ALL_MATS,
    greet: "貨要流動，價錢照表。素材我全收，跨層的貨運費另計。",
    firstBuy: "成交。人和貨，一起回來。",
    noMoney: "先賣我素材湊湊，商隊的秤很公道。",
    haggle: "看在護送的交情上，這次讓你。" },
  "艾瑪": { shopName: "鋼鐵旅店 · 艾瑪櫃台", goods: ["inn-night", "ration", "potion", "waterskin"],
    weapons: [], armors: ["wool-cloak"],
    buyback: ["無名村藥草", "松脂塊"],
    greet: "一晚 2,200，標準房。廚房沒熄火，吃飽再上帕尼。",
    firstBuy: "房間在二樓，熱水管夠。好好睡一覺。",
    noMoney: "沒珂爾就先去食堂打工……開玩笑的，賣點藥草給我吧。",
    haggle: "熟客嘛，餐點算你便宜，房價可是公定價喔。" },
  "米洛": { shopName: "後勤搬運站", goods: ["ration", "rope", "lamp-oil"],
    weapons: [], armors: ["trail-boots"],
    buyback: ["伐木營木材", "松脂塊", "風化骨片"],
    greet: "搬運的貨都在這，順手賣你一點補給。",
    firstBuy: "謝啦，這下我少搬一趟。",
    noMoney: "我也沒多少……木材賣我，現結。",
    haggle: "行行行，算你便宜，別讓奧黛特看到。" },
  "學徒・鐵生": { shopName: "鍛爐巷學徒攤", goods: ["whetstone", "pine-resin"],
    weapons: [], armors: ["forge-helm"],
    buyback: ["霜紋鋼片", "松脂塊"],
    greet: "師傅說我打的磨石還行……要看看嗎？",
    firstBuy: "真的買了！我去跟師傅說！",
    noMoney: "沒關係，我也常沒珂爾……",
    haggle: "師傅不在，偷偷算你便宜一點。" },
  "葛倫": { shopName: "訓練場補給", goods: ["ration", "potion", "whetstone"],
    weapons: [], armors: ["leather-hunter", "iron-greaves"],
    buyback: ["松林狼牙", "灰狼毛皮", "凍骨碎片"],
    greet: "腳步先於劍。補給在這，訓練完再來結帳。",
    firstBuy: "裝備齊了就去木樁證明給我看。",
    noMoney: "先去南松林打幾隻狼，素材我收。",
    haggle: "訓練認真的人，值得一點折扣。" },
  "悠里": { shopName: "偵察兵素材收購", goods: ["waterskin", "pine-resin", "rope"],
    weapons: [], armors: ["leather-hunter", "trail-boots"],
    buyback: ["禿鷹羽", "冰元素核心", "白狼毛皮", "狼王獠牙", "蠍尾毒囊"],
    greet: "野外的東西我都收，價錢看稀有度。南松林、北無名村都去過了嗎？",
    firstBuy: "好，路上小心，雪原回來先泡湯。",
    noMoney: "先去野外一趟，回來素材換珂爾。",
    haggle: "同行價，別跟商隊說。" },
  "搬運工・阿石": { shopName: "商隊搬運攤", goods: ["ration", "waterskin"],
    weapons: [], armors: [], buyback: ["伐木營木材", "松脂塊"],
    greet: "順路賣點乾糧水袋，木材也收。",
    firstBuy: "謝啦，路上小心。",
    noMoney: "先賣我木材吧，現結。",
    haggle: "熟人價，就這一次。" },
  "搬運工・小滿": { shopName: "商隊雜貨攤", goods: ["ration", "lamp-oil", "pine-resin"],
    weapons: [], armors: ["wool-cloak"], buyback: ["無名村藥草", "松脂塊"],
    greet: "燈油乾糧都有，夜路別摸黑。",
    firstBuy: "好，記得早點回城。",
    noMoney: "藥草賣我湊湊吧。",
    haggle: "看你常來，便宜一點沒關係。" },
  "伐木營營長": { shopName: "南松林伐木營", goods: ["pine-resin", "ration", "rope"],
    weapons: [], armors: ["leather-hunter", "trail-boots", "iron-greaves"],
    buyback: ["松林狼牙", "灰狼毛皮", "伐木營木材", "松脂塊"],
    greet: "松林灰狼群最近很兇。營地補給在這，狼牙毛皮我收。",
    firstBuy: "好，進林子記得結伴。",
    noMoney: "先幫我清幾隻狼，素材現結。",
    haggle: "你幫營地的忙我都記著，讓一點。" },
  "無名村村長": { shopName: "北無名村雜貨", goods: ["potion", "ration", "waterskin", "lamp-oil"],
    weapons: [], armors: ["wool-cloak", "forge-helm"],
    buyback: ["無名村藥草", "冰元素核心", "凍骨碎片", "禿鷹羽"],
    greet: "村子沒名字，規矩還是有的。藥草結晶都收。",
    firstBuy: "慢慢來，村裡不趕人。",
    noMoney: "先採點藥草，村口就有。",
    haggle: "常來就是自己人，算便宜些。" },
};
export const isTrader55 = name => Object.prototype.hasOwnProperty.call(TRADERS55, name);
