/**
 * 第 56 層 帕尼村 — 交易價格表與目錄（2026-12-30 交易/野外擴充）
 * 職責：全部售價/收購價/防具/商人目錄集中一表（價格表驅動），
 *       純函數計價（親密度折扣、殺價、賣回價）供邏輯測試直接驗。
 * 定價依據（待 Cardinal 定案）：progression-curve Act VI（55/56）旅館一晚
 *       1800–3600 Col 為錨；武器由舊 260–880 上修至約 0.4–1.5 晚旅館價，
 *       雜貨/素材同步上修，讓「賣素材→買裝備」在數趟野外內成立。
 *       Cardinal 統一定價表公布後只改本檔 PRICE_TABLE_56 數字，不改邏輯。
 * 授權：全部原創名稱/數值/程序化圖示，無外部素材。
 */

export const PRICE_TABLE_56 = {
  version: "2026-12-30-draft",
  status: "待 Cardinal 定案（Act VI 旅館帶 1800–3600 為錨，武器 260–880 上修方向）",
  innNight: [1800, 3600],
  startCoins: 1200,
  sellBackRate: 0.4,          // 裝備/雜貨賣回 = 售價 40%
  affinityPerChat: 1,         // 閒聊一次 +1（每位商人冷卻見 trade.js）
  affinityDiscountPerPoint: 0.02,
  affinityDiscountCap: 0.15,
  haggleMinAffinity: 2,       // 親密度達標後，開店有機會殺價
  haggleChance: 0.35,
  haggleExtra: [0.05, 0.10],  // 殺價成功額外折扣區間
};

/* 雜貨/消耗品：effect 由 trade.js applyGoodsEffect 執行（買入先入庫存，使用才生效） */
export const GOODS56 = [
  { id:"ration", name:"松脂乾糧", kind:"food", price:90, icon:"ration", hue:"#c98a4a",
    desc:"松脂香的乾糧，野外補給基本款。", effect:"使用：回復 35 HP", stats:{回復:35} },
  { id:"well-water", name:"夜井甜水", kind:"drink", price:60, icon:"flask", hue:"#7fd4e8",
    desc:"夜裡打的井水，甜得像歌。", effect:"使用：耐力全滿", stats:{耐力:100} },
  { id:"whetstone", name:"上等磨石", kind:"tool", price:180, icon:"stone", hue:"#9fb4c8",
    desc:"石匠鋪的細目磨石，刃口立刻醒過來。", effect:"使用：攻擊 +12%，持續 180 秒", stats:{攻擊:12,秒數:180} },
  { id:"lamp-oil", name:"燈油一壺", kind:"tool", price:120, icon:"lamp", hue:"#ffb968",
    desc:"添進路燈與提燈，夜路亮一圈。", effect:"使用：夜間燈火範圍/亮度提升 300 秒", stats:{照明:40,秒數:300} },
  { id:"wool", name:"山羊毛毯", kind:"cloth", price:240, icon:"blanket", hue:"#d8c9a4",
    desc:"帕尼村手工毯，休息時蓋著回血更快。", effect:"使用：休息回復（HP +25、耐力全滿）", stats:{回復:25,耐力:100} },
  { id:"heal-crystal", name:"回復結晶（小）", kind:"crystal", price:420, icon:"crystal", hue:"#7df2c8",
    desc:"雲帆商隊跨層寄售的結晶，捏碎即用。", effect:"使用：回復 60 HP", stats:{回復:60} },
  { id:"spice", name:"高山香料包", kind:"food", price:150, icon:"spice", hue:"#c44a52",
    desc:"市集攤主的私房香料，乾糧也變好吃。", effect:"使用：回復 20 HP＋耐力全滿", stats:{回復:20,耐力:100} },
  { id:"fodder", name:"驛站草料捆", kind:"tool", price:80, icon:"fodder", hue:"#8fce7a",
    desc:"馬伕配的草料，山羊也愛吃。", effect:"使用：回復 15 HP（人也能嚼）", stats:{回復:15} },
  { id:"horseshoe", name:"備用馬蹄鐵", kind:"tool", price:200, icon:"horseshoe", hue:"#b8c4cc",
    desc:"驛站鐵匠打的蹄鐵，掛腰間護身應急。", effect:"使用：受傷 -15%，持續 180 秒", stats:{減傷:15,秒數:180} },
  { id:"chisel-tool", name:"石匠鑿刀", kind:"tool", price:320, icon:"chisel", hue:"#a8b8c4",
    desc:"鑿石小遊戲同款鑿刀，手感紮實。", effect:"使用：攻擊 +6%，持續 120 秒", stats:{攻擊:6,秒數:120} },
  { id:"dyed-cloth", name:"染布一匹", kind:"cloth", price:260, icon:"cloth", hue:"#7a9ac4",
    desc:"洗衣村民染的山藍布，撕一角包紮傷口。", effect:"使用：回復 18 HP（包紮）", stats:{回復:18} },
  { id:"trap-kit", name:"獵人陷阱組", kind:"tool", price:300, icon:"trap", hue:"#8a6a3a",
    desc:"年輕獵人教的套索陷阱組。", effect:"使用：攻擊 +8%，持續 150 秒（伏擊準備）", stats:{攻擊:8,秒數:150} },
];
export const goodsById = id => GOODS56.find(g => g.id === id) || null;
export const goodsByName = name => GOODS56.find(g => g.name === name) || null;

/* 防具系統（v1）：三欄位 body/head/feet，defPct 直接減傷、defFlat 固定減傷，
   weight 影響耐力回復（trade.js armorStats 彙總，movement/combat 只讀彙總值）。
   之後加欄位/套裝效果只擴本表與彙總，不改存檔形狀（ownedArmors[]/equippedArmor{slot:id}）。 */
export const ARMORS56 = [
  { id:"cloth-wrap", name:"村民布裹衣", slot:"body", price:0, starter:true, icon:"armor-cloth", hue:"#a89878",
    defPct:0.03, defFlat:0, weight:1.2, desc:"帕尼村日常布衣，聊勝於無。", stats:{減傷:3,重量:1.2} },
  { id:"wool-cloak", name:"防寒羊毛斗篷", slot:"body", price:980, icon:"cloak", hue:"#7a8a6a",
    defPct:0.08, defFlat:1, weight:2.4, desc:"洗衣村民與市集攤主合製，高空夜風不透。", stats:{減傷:8,固定:1,重量:2.4} },
  { id:"leather-hunter", name:"獵人皮甲", slot:"body", price:1750, icon:"armor-leather", hue:"#8a5a34",
    defPct:0.13, defFlat:1, weight:3.6, desc:"年輕獵人硝製的皮甲，輕便耐刮。", stats:{減傷:13,固定:1,重量:3.6} },
  { id:"iron-plate", name:"門閂鐵胸甲", slot:"body", price:2900, icon:"armor-iron", hue:"#9fb4c8",
    defPct:0.20, defFlat:2, weight:7.5, desc:"石匠鋪與雲帆寄售的鐵胸甲，約一晚旅館價。", stats:{減傷:20,固定:2,重量:7.5} },
  { id:"dragonscale", name:"鐵甲鱗鎧", slot:"body", price:4600, icon:"armor-scale", hue:"#5d7a8a",
    defPct:0.27, defFlat:3, weight:6.2, desc:"鐵甲碎片層疊的鱗鎧，Geocrawler 的影子。", stats:{減傷:27,固定:3,重量:6.2} },
  { id:"mason-helm", name:"石匠護額盔", slot:"head", price:860, icon:"helm", hue:"#b8a888",
    defPct:0.05, defFlat:1, weight:1.6, desc:"鑿石防落石的護額盔。", stats:{減傷:5,固定:1,重量:1.6} },
  { id:"sentinel-helm", name:"哨兵式銀盔", slot:"head", price:2100, icon:"helm-silver", hue:"#c8d4dc",
    defPct:0.09, defFlat:1, weight:2.8, desc:"仿聖龍哨兵的銀盔（無公會紋章）。", stats:{減傷:9,固定:1,重量:2.8} },
  { id:"trail-boots", name:"古道登山靴", slot:"feet", price:720, icon:"boots", hue:"#6a4a2e",
    defPct:0.04, defFlat:0, weight:1.4, desc:"驛站馬伕推薦，溪谷濕石也不滑。", stats:{減傷:4,重量:1.4} },
  { id:"iron-greaves", name:"鐵脛甲靴", slot:"feet", price:1680, icon:"boots-iron", hue:"#8d99a5",
    defPct:0.08, defFlat:1, weight:3.2, desc:"野犬咬上來先崩牙。", stats:{減傷:8,固定:1,重量:3.2} },
];
export const armorById = id => ARMORS56.find(a => a.id === id) || null;
export const ARMOR_SLOTS = ["body", "head", "feet"];
export const ARMOR_SLOT_LABEL = { body:"身體", head:"頭部", feet:"腳部" };

/* 素材收購表（賣出閉環）：野外掉落＋採集點素材，價格表驅動 */
export const MATERIAL_PRICES56 = {
  "岩蜥鱗片":85, "山羊絨毛":65, "野犬獠牙":95, "鐵甲碎片":160,
  "Geocrawler 鐵甲核":1400,
  "溪谷苔晶":110, "梯田藥草":70, "遺跡銅片":130, "獸穴骨片":90,
  "夜行蝠翼":105, "鐵甲蛇母鱗":520, "水車木齒":75,
  "溪谷銀魚":95, "苔紋鯉":150, "夜井鰻":320,
};
export const MATERIAL_ICON = {
  "岩蜥鱗片":"scale", "山羊絨毛":"woolball", "野犬獠牙":"fang", "鐵甲碎片":"shard",
  "Geocrawler 鐵甲核":"core", "溪谷苔晶":"moss-crystal", "梯田藥草":"herb",
  "遺跡銅片":"coin-old", "獸穴骨片":"bone", "夜行蝠翼":"wing",
  "鐵甲蛇母鱗":"scale-big", "水車木齒":"gear-wood",
  "溪谷銀魚":"fish", "苔紋鯉":"fish", "夜井鰻":"eel",
};

/* 商人目錄：每個商城相關 NPC 一份（goods/weapons/armors 引用 id，buyback 素材類別） */
export const TRADERS56 = {
  "市集攤主": {
    shopName:"帕尼市集攤位", goods:["ration","spice","whetstone","lamp-oil","wool"],
    weapons:[], armors:["wool-cloak"],
    buyback:["山羊絨毛","梯田藥草","溪谷苔晶","溪谷銀魚","苔紋鯉"],
    greet:"來看看，今天的磨石不錯。價格寫在牌子上，童叟無欺。",
    firstBuy:"好眼光！這件我自己都捨不得賣——算你識貨。",
    noMoney:"珂爾不夠啊……先去野外賣點素材，或跟我多聊聊，熟了好說話。",
    haggle:"哎，熟客開口了。行，這次給你讓一點，別跟隔壁攤說。",
  },
  "雲帆商隊領隊": {
    shopName:"雲帆商隊 · 跨層寄售", goods:["heal-crystal","ration","lamp-oil","whetstone"],
    weapons:["patrol-spear","gatekeeper-greatsword"], armors:["iron-plate","dragonscale","sentinel-helm"],
    buyback:Object.keys(MATERIAL_PRICES56),
    greet:"雲帆的貨跨層寄售，價格照表。護送委託也在櫃台接。",
    firstBuy:"成交。人和貨，一起回來——這句話也送給你。",
    noMoney:"跨層運費不便宜，珂爾不夠我也沒辦法。素材我全收，先賣再買。",
    haggle:"看在護送的交情上……這次讓你，帳本上我自己補。",
  },
  "石匠": {
    shopName:"石匠鋪", goods:["whetstone","chisel-tool"],
    weapons:[], armors:["mason-helm","iron-plate","iron-greaves"],
    buyback:["岩蜥鱗片","鐵甲碎片","遺跡銅片","水車木齒"],
    greet:"牆要修，劍也要磨。看看有什麼合用的。",
    firstBuy:"好，這件經得起敲。壞了拿回來，我修。",
    noMoney:"石頭不賒帳。去峽谷敲幾片鱗片回來，我收。",
    haggle:"你鑿石的手藝我看在眼裡。行，讓一點。",
  },
  "驛站馬伕": {
    shopName:"雲帆驛站 · 馬具雜貨", goods:["fodder","horseshoe","ration","lamp-oil"],
    weapons:[], armors:["trail-boots"],
    buyback:["山羊絨毛","野犬獠牙","獸穴骨片"],
    greet:"貨車、草料、蹄鐵都有。南邊水車溪谷的路，我熟。",
    firstBuy:"好，路上小心。溪谷那邊野犬多，靴子穿好。",
    noMoney:"驛站小本經營……先賣我點獸骨獠牙，湊湊就夠了。",
    haggle:"領隊不在，我偷偷給你算便宜點。",
  },
  "年輕獵人": {
    shopName:"獵人小屋 · 野外裝備", goods:["trap-kit","ration","whetstone"],
    weapons:["nightwell-dagger"], armors:["leather-hunter"],
    buyback:["野犬獠牙","岩蜥鱗片","夜行蝠翼","獸穴骨片","鐵甲蛇母鱗","夜井鰻"],
    greet:"腳步放輕。裝備都在這，獵物素材我也收，價錢公道。",
    firstBuy:"好刀配好獵人。記住：怪物先聽見你，才看見你。",
    noMoney:"珂爾不夠就先去打獵。南溪谷、對角獸穴都有貨。",
    haggle:"你獵到的東西我都看過了，是同行。讓你一點。",
  },
  "井邊村民": {
    shopName:"井邊小攤", goods:["well-water","ration","wool"],
    weapons:[], armors:[],
    buyback:["梯田藥草","溪谷苔晶"],
    greet:"水剛打好，要喝一口嗎？甜水也賣，夜裡的更甜。",
    firstBuy:"慢慢喝。井邊的歌，聽過的人都睡得好。",
    noMoney:"沒關係，先喝口水。藥草採到可以賣我。",
    haggle:"你常來井邊，算熟人了。便宜一點沒關係。",
  },
  "洗衣村民": {
    shopName:"曬衣繩旁 · 布品攤", goods:["wool","dyed-cloth"],
    weapons:[], armors:["wool-cloak"],
    buyback:["山羊絨毛"],
    greet:"小心，衣服還沒乾。毛毯和染布都在這邊，摸摸看。",
    firstBuy:"這匹布的顏色，巨樹那邊的風都染不出來。",
    noMoney:"先把山羊絨毛賣我吧，攢夠了再來挑布。",
    haggle:"你幫村裡的忙我都聽說了。給你熟人價。",
  },
};
export const isTrader = name => Object.prototype.hasOwnProperty.call(TRADERS56, name);

/* ── 純函數計價 ── */
export function affinityDiscount(affinity){
  const a = Math.max(0, affinity | 0);
  return Math.min(PRICE_TABLE_56.affinityDiscountCap,
    a * PRICE_TABLE_56.affinityDiscountPerPoint);
}
/* 殺價判定：以「日期+npc」雜湊決定，同一天同一商人不重擲（防刷） */
export function haggleRoll(npcName, affinity, dateStr){
  if((affinity | 0) < PRICE_TABLE_56.haggleMinAffinity) return 0;
  const s = String(dateStr || "") + "|" + npcName;
  let h = 2166136261;
  for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  const u = ((h >>> 0) % 10000) / 10000;
  if(u >= PRICE_TABLE_56.haggleChance) return 0;
  const [lo, hi] = PRICE_TABLE_56.haggleExtra;
  return lo + (u / PRICE_TABLE_56.haggleChance) * (hi - lo);
}
export function buyPrice(basePrice, affinity, haggleExtra){
  const off = Math.min(0.3, affinityDiscount(affinity) + (haggleExtra || 0));
  return Math.max(1, Math.round(basePrice * (1 - off)));
}
export function sellBackPrice(basePrice){
  return Math.max(1, Math.round(basePrice * PRICE_TABLE_56.sellBackRate));
}
export function materialPrice(name, affinity){
  const base = MATERIAL_PRICES56[name];
  if(!base) return 0;
  /* 熟客收購價略升（親密度每點 +1%，上限 +10%） */
  const up = Math.min(0.10, Math.max(0, affinity | 0) * 0.01);
  return Math.round(base * (1 + up));
}
