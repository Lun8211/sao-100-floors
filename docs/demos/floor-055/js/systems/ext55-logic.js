/**
 * 第 55 層 格朗札姆 — 延伸玩法純邏輯（2026-12-31）
 * 每日事件 / 特價牌 / 巡邏商隊時刻 / 烹飪食譜 / 生活技能等級 /
 * NPC 親密度支線。全部確定性（日期雜湊），無 DOM/Three 依賴，Node 可測。
 * 經濟紅線：所有 Col 獎勵一律經 kernel.addCol(..., {repeat:true})，
 * 計入 Cardinal 每日可重複收入上限 8,800（economy-config ECO55.dailyCap）；
 * 特價折扣是退款（非收入），不計上限。
 */
export function hashStr(s) {
  let h = 2166136261;
  const str = String(s || "");
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0);
}
export const pickByDate = (list, dateStr, salt = "") =>
  list[hashStr(dateStr + "|" + salt) % list.length];

/* ── 每日事件（依日期輪替；counter 為 ext55 今日計數鍵）── */
export const DAILY_EVENTS55 = [
  { id: "caravan-sale", counter: "deliver", need: 3, rewardCol: 600,
    zh: "商隊補給日", en: "Caravan Supply Day",
    descZh: "向商隊交付 3 份素材（在「今日」頁交付），嘉蓮加付運費補貼。",
    descEn: "Deliver 3 materials to the caravan for a freight bonus." },
  { id: "fishing-day", counter: "fish", need: 3, rewardCol: 600,
    zh: "釣魚大會", en: "Fishing Meet",
    descZh: "在西北釣魚池釣到 3 條魚，食堂收購新鮮漁獲。",
    descEn: "Catch 3 fish at the northwest pond." },
  { id: "herb-day", counter: "gather", need: 4, rewardCol: 500,
    zh: "藥草豐收", en: "Herb Harvest",
    descZh: "採集 4 次（藥草/松脂/水晶碎片皆可），無名村與伐木營都在收。",
    descEn: "Gather 4 times (herbs, resin or crystal shards)." },
  { id: "kitchen-day", counter: "cook", need: 2, rewardCol: 500,
    zh: "食堂幫廚日", en: "Kitchen Helper Day",
    descZh: "烹飪 2 道料理，艾瑪請你吃員工餐（獎勵柯爾）。",
    descEn: "Cook 2 dishes for Emma's kitchen." },
  { id: "patrol-day", counter: "caravan", need: 1, rewardCol: 400,
    zh: "巡邏商隊護送", en: "Caravan Escort",
    descZh: "找到巡邏中的商隊車並與它互動一次，確認補給線暢通。",
    descEn: "Find the patrolling caravan cart and interact with it once." },
];
export const dailyEvent55 = dateStr => pickByDate(DAILY_EVENTS55, dateStr, "event55");

/* ── 特價牌：每日一位商人、一件雜貨 8 折（退款式折扣，非收入）── */
export const SALE_POOL55 = [
  { trader: "奧黛特", goodsId: "potion" }, { trader: "嘉蓮", goodsId: "ration" },
  { trader: "艾瑪", goodsId: "waterskin" }, { trader: "布洛克", goodsId: "whetstone" },
  { trader: "米洛", goodsId: "lamp-oil" }, { trader: "悠里", goodsId: "pine-resin" },
  { trader: "葛倫", goodsId: "potion" }, { trader: "學徒・鐵生", goodsId: "whetstone" },
];
export const SALE_OFF55 = 0.2;
export const saleOfDay55 = dateStr => ({ ...pickByDate(SALE_POOL55, dateStr, "sale55"), off: SALE_OFF55 });
export const saleRefund55 = (paidUnitPrice, qty = 1) =>
  Math.max(0, Math.round(paidUnitPrice * SALE_OFF55) * Math.max(1, qty | 0));

/* ── 巡邏商隊：依遊戲時鐘決定狀態（座標在 ext55.js 路徑表）── */
export function caravanState55(clockH) {
  const h = ((clockH % 24) + 24) % 24;
  if (h >= 7.5 && h < 18.5) return "patrol";   // 白天巡邏大道
  if (h >= 18.5 && h < 22) return "parked";    // 黃昏停商隊驛站
  return "rest";                               // 夜裡休整（車停驛站、不可交易）
}

/* ── 烹飪食譜：inputs 來源 fish=魚獲庫存 / mat=素材 / goods=雜貨庫存 ── */
export const RECIPES55 = [
  { id: "trout-grill", zh: "雪原鱒鹽烤", en: "Salt-Grilled Snow Trout",
    inputs: [{ src: "fish", name: "雪原鱒", n: 1 }, { src: "mat", name: "松脂塊", n: 1 }],
    heal: 1800, regen: 6, xp: 14, descZh: "融雪養大的鱒魚，鹽烤最對味。", descEn: "Snowmelt trout, best salt-grilled." },
  { id: "carp-soup", zh: "鋼鱗鯉味噌湯", en: "Steel Carp Miso Soup",
    inputs: [{ src: "fish", name: "鋼鱗鯉", n: 1 }, { src: "mat", name: "無名村藥草", n: 1 }],
    heal: 2200, regen: 8, xp: 16, descZh: "鱗硬肉鮮，藥草去腥。", descEn: "Hard scales, tender meat, herbs cut the fishiness." },
  { id: "herb-stew", zh: "藥草燉乾糧", en: "Herb Ration Stew",
    inputs: [{ src: "goods", name: "軍用乾糧", n: 1 }, { src: "mat", name: "無名村藥草", n: 2 }],
    heal: 2600, regen: 8, xp: 18, descZh: "乾糧的第二人生，艾瑪認證。", descEn: "A ration's second life, Emma approved." },
  { id: "koi-sashimi", zh: "水晶錦鯉刺身", en: "Crystal Koi Sashimi",
    inputs: [{ src: "fish", name: "水晶錦鯉", n: 1 }],
    heal: 4200, regen: 12, xp: 30, descZh: "冷光般的魚肉，攻略組的奢侈。", descEn: "Cold-light flesh; a clearer's luxury." },
  { id: "eel-rice", zh: "月光鰻丼", en: "Moonlight Eel Bowl",
    inputs: [{ src: "fish", name: "月光鰻", n: 1 }, { src: "goods", name: "軍用乾糧", n: 1 }],
    heal: 4800, regen: 14, xp: 34, descZh: "夜釣的獎勵，銀光閃閃。", descEn: "The night-fishing prize, silver and shining." },
  { id: "pine-tea", zh: "松脂暖茶", en: "Pine Resin Tea",
    inputs: [{ src: "mat", name: "松脂塊", n: 2 }, { src: "goods", name: "雪原水袋", n: 1 }],
    heal: 1200, regen: 10, xp: 10, descZh: "雪原回來先喝這個，再泡湯。", descEn: "Drink this after the snowfield, then bathe." },
];
export const recipeById55 = id => RECIPES55.find(r => r.id === id) || null;
/** 檢查食材是否足夠；stock = {fish:{}, mat:{}, goods:{}} */
export function canCook55(recipe, stock) {
  if (!recipe) return false;
  return recipe.inputs.every(i => ((stock[i.src] || {})[i.name] || 0) >= i.n);
}

/* ── 生活技能等級：xp → level（門檻遞增，上限 20）── */
export function skillLevel55(xp) {
  const x = Math.max(0, xp | 0);
  let lv = 1, need = 20, acc = 0;
  while (lv < 20 && x >= acc + need) { acc += need; lv++; need = Math.round(need * 1.45); }
  return { level: lv, xp: x, into: x - acc, next: lv >= 20 ? 0 : need };
}
export const SKILLS55 = [
  { id: "fish", zh: "釣魚", en: "Fishing" },
  { id: "cook", zh: "烹飪", en: "Cooking" },
  { id: "gather", zh: "採集", en: "Gathering" },
  { id: "bond", zh: "使魔羈絆", en: "Familiar Bond" },
];

/* ── NPC 親密度支線：affinity 門檻 + 交付需求；獎勵 Col 計每日上限 ── */
export const AFFINITY_QUESTS55 = [
  { npc: "布洛克", npcEn: "Brock", stages: [
    { needAff: 2, give: { src: "mat", name: "霜紋鋼片", n: 2 }, rewardCol: 300, rewardMat: null,
      zh: "爐邊的鋼片", en: "Steel by the Forge",
      descZh: "布洛克想看野外鋼片的成色，帶 2 片霜紋鋼片給他。",
      descEn: "Brock wants to check wild steel: bring 2 Frost Steel Shards." },
    { needAff: 5, give: { src: "mat", name: "鑄鐵甲殼", n: 2 }, rewardCol: 500, rewardMat: "水晶碎片",
      zh: "甲殼與錘", en: "Shell and Hammer",
      descZh: "鑄鐵甲殼的弧度讓布洛克手癢，帶 2 片來換水晶碎片。",
      descEn: "Bring 2 Cast-Iron Shells; Brock trades a Crystal Shard." } ] },
  { npc: "艾瑪", npcEn: "Emma", stages: [
    { needAff: 2, give: { src: "fish", name: "雪原鱒", n: 1 }, rewardCol: 300, rewardMat: null,
      zh: "今晚的魚湯", en: "Tonight's Fish Soup",
      descZh: "艾瑪缺一條雪原鱒，釣一條給食堂。",
      descEn: "Emma needs a Snow Trout for tonight's soup." },
    { needAff: 5, give: { src: "dish", name: "藥草燉乾糧", n: 1 }, rewardCol: 500, rewardMat: "無名村藥草",
      zh: "員工餐評鑑", en: "Staff Meal Review",
      descZh: "做一份藥草燉乾糧給艾瑪評鑑，她回贈藥草。",
      descEn: "Cook Herb Ration Stew for Emma's review." } ] },
  { npc: "悠里", npcEn: "Yuri", stages: [
    { needAff: 2, give: { src: "mat", name: "禿鷹羽", n: 1 }, rewardCol: 300, rewardMat: null,
      zh: "峽谷的羽毛", en: "Canyon Feather",
      descZh: "悠里在收集峽谷禿鷹羽做箭羽，帶 1 根給她。",
      descEn: "Yuri collects vulture feathers for fletching." },
    { needAff: 5, give: { src: "mat", name: "冰元素核心", n: 1 }, rewardCol: 600, rewardMat: "水晶碎片",
      zh: "雪原的冷光", en: "Snowfield Cold Light",
      descZh: "冰元素核心的冷光，悠里想帶回瞭望塔研究。",
      descEn: "An Ice Elemental Core for Yuri's lookout research." } ] },
  { npc: "嘉蓮", npcEn: "Jialian", stages: [
    { needAff: 2, give: { src: "mat", name: "伐木營木材", n: 3 }, rewardCol: 300, rewardMat: null,
      zh: "車轅要換木", en: "New Cart Shaft",
      descZh: "商隊車轅裂了，帶 3 份伐木營木材來。",
      descEn: "The caravan shaft cracked: bring 3 Logging Camp Timber." },
    { needAff: 5, give: { src: "mat", name: "狼王獠牙", n: 1 }, rewardCol: 600, rewardMat: "凍骨碎片",
      zh: "帕尼的訂單", en: "Pani's Order",
      descZh: "帕尼村指名狼王獠牙，嘉蓮出高價收。",
      descEn: "Pani ordered a Wolf King Fang; Jialian pays well." } ] },
  { npc: "葛倫", npcEn: "Glen", stages: [
    { needAff: 2, give: { src: "mat", name: "松林狼牙", n: 2 }, rewardCol: 300, rewardMat: null,
      zh: "訓練場的證明", en: "Proof of Training",
      descZh: "葛倫要看南松林的狼牙，證明你沒偷懶。",
      descEn: "Glen wants Pine Wolf Fangs as proof of training." },
    { needAff: 5, give: { src: "dish", name: "雪原鱒鹽烤", n: 1 }, rewardCol: 500, rewardMat: null,
      zh: "教官的晚餐", en: "The Instructor's Dinner",
      descZh: "訓練後的一份鹽烤鱒，葛倫難得放鬆。",
      descEn: "Salt-grilled trout after training; Glen relaxes, rarely." } ] },
  { npc: "奧黛特", npcEn: "Odette", stages: [
    { needAff: 2, give: { src: "mat", name: "凍骨碎片", n: 2 }, rewardCol: 300, rewardMat: null,
      zh: "帳本外的碎片", en: "Off-Ledger Shards",
      descZh: "奧黛特私下收凍骨碎片做標本，別寫進帳本。",
      descEn: "Odette quietly collects Frozen Bone Shards as specimens." },
    { needAff: 5, give: { src: "mat", name: "水晶碎片", n: 2 }, rewardCol: 500, rewardMat: "霜紋鋼片",
      zh: "結晶的去向", en: "Where Crystals Go",
      descZh: "每一顆結晶都要有去向——帶 2 片水晶碎片登記。",
      descEn: "Every crystal needs a destination: register 2 shards." } ] },
];
/** 目前可做的支線階段（affinity 達標且未完成）；stageDone = 已完成段數 */
export function questStage55(npcName, affinity, stageDone) {
  const q = AFFINITY_QUESTS55.find(x => x.npc === npcName);
  if (!q) return null;
  const idx = stageDone | 0;
  if (idx >= q.stages.length) return { done: true, total: q.stages.length };
  const st = q.stages[idx];
  return { done: false, idx, total: q.stages.length, stage: st,
    unlocked: (affinity | 0) >= st.needAff };
}
