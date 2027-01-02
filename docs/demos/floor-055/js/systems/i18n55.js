/**
 * 第 55 層 格朗札姆 — S07 雙語（UI / 物品名中英切換，2026-12-31）
 * 純字典＋查表，無 DOM 依賴（DOM 套用在 ui/ext55-ui.js）。
 * 範圍：HUD/按鈕/面板標題等 UI 字串、雜貨/防具/素材/魚/武器/料理物品名、
 * 延伸面板全文。NPC 對話台詞與長文情報維持中文（S07 文案量分期，見 README）。
 */
export const LANGS55 = ["zh", "en"];
export const STR55 = {
  zh: {
    extBtn: "日常 · 生活", langBtn: "EN", night: "夜幕降臨", dawn: "迎接黎明",
    info: "樓層情報", soundOn: "聲音：開", soundOff: "聲音：關",
    quest: "委託", interact: "互動", locName: "格朗札姆", locSub: "鋼鐵之城 · 轉移門廣場",
    healCrystal: "回復結晶", ingot: "水晶錠", col: "柯爾", useQ: "Q 使用",
    traveler: "旅人", oneHand: "單手劍", kob: "血盟騎士團", dda: "神聖龍聯合",
    jump: "跳躍", skill: "劍技", sprint: "衝刺", dodge: "閃避", block: "格擋",
    gate: "轉移門", board: "廣場公告欄", floorInfo: "第 55 層情報",
    start: "進入格朗札姆", introSub: "GRANZAM — THE STEEL CITY",
    tabToday: "今日", tabLife: "生活技能", tabNpc: "NPC 日程 · 支線",
    dailyEvent: "每日事件", saleSign: "今日特價牌", caravan: "巡邏商隊",
    dailyCap: "今日可重複收入", claim: "領取獎勵", claimed: "已領取",
    deliver: "交付素材", progress: "進度",
    cooking: "烹飪", cook: "烹飪", eat: "食用", familiar: "使魔",
    summon: "召喚使魔", dismiss: "收回使魔", feed: "餵食（魚/藥草）",
    fishStock: "魚獲庫存", dishes: "料理庫存", empty: "（空）",
    scheduleNow: "目前位置", affinity: "親密度", gift: "送藥草 +1 親密度",
    questDone: "支線完成", questLocked: "親密度不足", questGive: "交付完成支線",
    off20: "8 折", saleNote: "向該商人買該商品，成交後退回 2 成（折扣非收入，不計每日上限）",
    capNote: "獎勵柯爾計入每日上限 8,800（Cardinal 定價），滿額只給素材/不給柯爾",
    caravanPatrol: "巡邏中（大道）", caravanParked: "停靠商隊驛站", caravanRest: "夜裡休整（不可交易）",
    close: "關閉", level: "Lv.", regen: "持續回復",
  },
  en: {
    extBtn: "Daily · Life", langBtn: "中文", night: "Nightfall", dawn: "Daybreak",
    info: "Floor Info", soundOn: "Sound: On", soundOff: "Sound: Off",
    quest: "Quest", interact: "Interact", locName: "Granzam", locSub: "Steel City · Teleport Plaza",
    healCrystal: "Healing Crystal", ingot: "Crystal Ingot", col: "Col", useQ: "Q to use",
    traveler: "Traveler", oneHand: "One-Handed Sword", kob: "Knights of the Blood", dda: "Divine Dragon Alliance",
    jump: "Jump", skill: "Sword Skill", sprint: "Sprint", dodge: "Dodge", block: "Block",
    gate: "Teleport Gate", board: "Plaza Bulletin", floorInfo: "Floor 55 Info",
    start: "Enter Granzam", introSub: "GRANZAM — THE STEEL CITY",
    tabToday: "Today", tabLife: "Life Skills", tabNpc: "NPC Schedule · Quests",
    dailyEvent: "Daily Event", saleSign: "Today's Sale", caravan: "Patrol Caravan",
    dailyCap: "Repeatable income today", claim: "Claim Reward", claimed: "Claimed",
    deliver: "Deliver Materials", progress: "Progress",
    cooking: "Cooking", cook: "Cook", eat: "Eat", familiar: "Familiar",
    summon: "Summon Familiar", dismiss: "Dismiss Familiar", feed: "Feed (fish/herb)",
    fishStock: "Fish Stock", dishes: "Dishes", empty: "(empty)",
    scheduleNow: "Now at", affinity: "Affinity", gift: "Gift herb +1 affinity",
    questDone: "Quest complete", questLocked: "Affinity too low", questGive: "Deliver & Complete",
    off20: "20% off", saleNote: "Buy it from that trader; 20% refunded after purchase (a discount, not income; no daily cap)",
    capNote: "Col rewards count toward the 8,800/day repeatable cap (Cardinal pricing)",
    caravanPatrol: "Patrolling (avenue)", caravanParked: "Parked at caravan station", caravanRest: "Resting at night (no trading)",
    close: "Close", level: "Lv.", regen: "regen",
  },
};
export const t55 = (lang, key) => (STR55[lang] || STR55.zh)[key] || STR55.zh[key] || key;

/* 物品名 EN（鍵 = 中文名，與 economy-config / expansion-logic / weapon-shop 一致） */
export const ITEM_EN55 = {
  "回復藥水": "Healing Potion", "高階回復結晶": "High Healing Crystal",
  "特級回復結晶": "Premium Healing Crystal", "特級回復結晶（綁定）": "Premium Healing Crystal (Bound)",
  "軍用乾糧": "Military Ration", "重鍛鋼磨石": "Heavy Steel Whetstone",
  "峽谷攀繩": "Canyon Rope", "雪原水袋": "Snowfield Waterskin",
  "要塞燈油": "Fortress Lamp Oil", "松脂火種": "Pine Resin Tinder",
  "鋼鐵旅店 · 一晚": "Steel Inn · One Night",
  "攻略組布裹衣": "Clearer Cloth Wrap", "防寒羊毛斗篷": "Warm Wool Cloak",
  "松林獵人皮甲": "Pine Hunter Leather", "格朗札姆鐵胸甲": "Granzam Iron Breastplate",
  "霜鱗鎧": "Frost Scale Armor", "鍛爐護額盔": "Forge Brow Helm",
  "鋼門哨兵銀盔": "Steel Gate Sentinel Helm", "松林登山靴": "Pine Trail Boots",
  "鐵脛甲靴": "Iron Greaves",
  "凍骨碎片": "Frozen Bone Shard", "霜紋鋼片": "Frost Steel Shard",
  "白狼毛皮": "White Wolf Pelt", "狼王獠牙": "Wolf King Fang",
  "鑄鐵甲殼": "Cast-Iron Shell", "蠍尾毒囊": "Scorpion Venom Sac",
  "風化骨片": "Weathered Bone", "松林狼牙": "Pine Wolf Fang",
  "灰狼毛皮": "Grey Wolf Pelt", "松脂塊": "Pine Resin Chunk",
  "伐木營木材": "Logging Camp Timber", "冰元素核心": "Ice Elemental Core",
  "禿鷹羽": "Vulture Feather", "凍骨將軍徽記": "Frozen General Emblem",
  "無名村藥草": "Nameless Village Herb", "水晶碎片": "Crystal Shard",
  "雪原鱒": "Snow Trout", "鋼鱗鯉": "Steel Carp", "水晶錦鯉": "Crystal Koi",
  "月光鰻": "Moonlight Eel", "凍骨幼魚": "Frozen Bone Fry", "白龍鬚魚": "White Wyrm Whiskerfish",
  "制式直劍": "Standard Straight Sword", "雪原戰錘": "Snowfield Warhammer",
  "裂谷雙手巨劍": "Rift Greatsword", "鑄鐵君主之錘": "Ironlord's Hammer",
  "雪原鱒鹽烤": "Salt-Grilled Snow Trout", "鋼鱗鯉味噌湯": "Steel Carp Miso Soup",
  "藥草燉乾糧": "Herb Ration Stew", "水晶錦鯉刺身": "Crystal Koi Sashimi",
  "月光鰻丼": "Moonlight Eel Bowl", "松脂暖茶": "Pine Resin Tea",
  "水晶錠": "Crystal Ingot", "回復結晶": "Healing Crystal", "柯爾": "Col",
};
export const itemName55 = (name, lang) =>
  lang === "en" ? (ITEM_EN55[name] || name) : name;
/* NPC 名 EN（名牌維持中文，延伸面板日程表用） */
export const NPC_EN55 = {
  "布洛克": "Brock", "艾瑪": "Emma", "奧黛特": "Odette", "米洛": "Milo",
  "葛倫": "Glen", "里歐": "Rio", "菲亞": "Fia", "妮雅": "Nia",
  "悠里": "Yuri", "嘉蓮": "Jialian", "學徒・鐵生": "Apprentice Tiesheng",
  "搬運工・阿石": "Porter A-Shi", "搬運工・小滿": "Porter Xiao-Man",
  "伐木營營長": "Logging Camp Chief", "無名村村長": "Nameless Village Chief",
};
export const PLACE_EN55 = {
  forge: "Forge", diner: "Diner", inn: "Inn", supply: "Supply Depot",
  caravan: "Caravan Station", training: "Training Ground", barracks: "Barracks",
  eastgate: "East Gate", westgate: "West Gate", bath: "Bathhouse", tower: "Watchtower",
};
export const PLACE_ZH55 = {
  forge: "鍛造鋪", diner: "食堂", inn: "旅店", supply: "軍需庫",
  caravan: "商隊驛站", training: "訓練場", barracks: "兵營",
  eastgate: "東門", westgate: "西門", bath: "浴場", tower: "瞭望塔",
};
