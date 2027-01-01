/**
 * 第 56 層 帕尼村 — 延伸系統資料表（2026-12-31）
 * 職責：S07 雙語（UI/物品名/NPC名 zh-Hant + en）、每日事件/特價牌、
 *       生活技能（採集/釣魚/烹飪/使魔）食譜與魚表、親密度支線、
 *       NPC 日程板標籤。全部純函數/純資料，Node 邏輯測試可直接驗。
 * 定價仍以 trade-data.js PRICE_TABLE_56 為準（待 Cardinal 定案）；
 * 每日獎勵有收入上限（DAILY_COIN_CAP），防刷。
 */
import { TRADERS56, GOODS56 } from "./trade-data.js";

export const DAILY_COIN_CAP = 600;      // 每日事件+商隊獎勵合計上限（珂爾/日）
export const SALE_OFF = 0.20;           // 特價牌折扣
export const SALE_LIMIT = 3;            // 特價品每日限購件數
export const SALE_FLOOR = 0.60;         // 疊折後最低 = 原價 60%

/* ── S07 雙語：UI 字串 ── */
export const STR56 = {
  extTitle:   ["帕尼村 · 今日與生活", "Pani Village · Today & Life"],
  tabDaily:   ["今日", "Today"],
  tabLife:    ["生活技能", "Life Skills"],
  tabQuest:   ["親密度支線", "Affinity Quests"],
  tabSched:   ["NPC 日程", "NPC Schedule"],
  langBtn:    ["EN", "中文"],
  dailyEvent: ["每日事件", "Daily Event"],
  saleSign:   ["今日特價牌", "Today's Sale"],
  caravan:    ["巡邏商隊", "Patrol Caravan"],
  caravanHint:["商隊沿村道巡邏，停靠時可領取巡邏補給（每日一次）。",
               "The caravan patrols the village road; claim supplies when it stops (once a day)."],
  claim:      ["領取", "Claim"],
  claimed:    ["已領取", "Claimed"],
  progress:   ["進度", "Progress"],
  reward:     ["獎勵", "Reward"],
  capNote:    ["每日獎勵上限", "Daily reward cap"],
  off:        ["特價", "SALE"],
  limitLeft:  ["今日限購剩", "Daily limit left"],
  gather:     ["採集", "Gathering"],
  fishing:    ["釣魚", "Fishing"],
  cooking:    ["烹飪", "Cooking"],
  familiar:   ["使魔", "Familiar"],
  level:      ["等級", "Lv."],
  cook:       ["烹飪", "Cook"],
  use:        ["使用", "Use"],
  feed:       ["餵食", "Feed"],
  adopt:      ["領養小使魔「霧霧」", "Adopt the familiar “Mumu”"],
  adoptHint:  ["羊圈旁的小傢伙。領養後跟隨你，採集有機會多得一份。",
               "A little one by the goat pen. It follows you and may find extra gathers."],
  bond:       ["羈絆", "Bond"],
  nearFire:   ["需在廣場營火旁烹飪", "Cook beside the plaza campfire"],
  questNeed:  ["需要", "Needs"],
  questAff:   ["親密度", "Affinity"],
  turnIn:     ["交付", "Turn in"],
  done:       ["已完成", "Done"],
  locked:     ["親密度不足", "Affinity too low"],
  nearNpc:    ["需靠近該 NPC 交付", "Stand near the NPC to turn in"],
  nowAt:      ["現在", "Now"],
  dayPlan:    ["白天", "Day"],
  nightPlan:  ["夜間", "Night"],
  coins:      ["珂爾", "Col"],
  close:      ["關閉", "Close"],
  fishHint:   ["水車池畔與南溪谷可釣魚：按 E 拋竿，浮標下沉時再按 E。",
               "Fish at the waterwheel pond or south stream: press E to cast, E again when the bobber dips."],
  gatherHint: ["野外採集點採集提升採集等級；使魔羈絆越高，額外收穫機率越高。",
               "Gather in the wild to level up; a stronger familiar bond raises bonus yield."],
};
export const t56 = (key, lang) => {
  const row = STR56[key];
  if(!row) return key;
  return lang === "en" ? row[1] : row[0];
};
export const bi56 = (zh, en, lang) => lang === "en" ? (en || zh) : zh;

/* ── S07 雙語：物品名（雜貨/防具/武器/素材/魚/料理）── */
export const ITEM_EN56 = {
  "松脂乾糧":"Pine-Resin Rations", "夜井甜水":"Night-Well Sweet Water",
  "上等磨石":"Fine Whetstone", "燈油一壺":"Pot of Lamp Oil",
  "山羊毛毯":"Goat-Wool Blanket", "回復結晶（小）":"Recovery Crystal (S)",
  "高山香料包":"Alpine Spice Pack", "驛站草料捆":"Station Fodder Bundle",
  "備用馬蹄鐵":"Spare Horseshoe", "石匠鑿刀":"Mason's Chisel",
  "染布一匹":"Bolt of Dyed Cloth", "獵人陷阱組":"Hunter's Trap Kit",
  "村民布裹衣":"Villager's Cloth Wrap", "防寒羊毛斗篷":"Coldproof Wool Cloak",
  "獵人皮甲":"Hunter's Leather Armor", "門閂鐵胸甲":"Gate-Latch Iron Cuirass",
  "鐵甲鱗鎧":"Iron-Scale Armor", "石匠護額盔":"Mason's Brow Helm",
  "哨兵式銀盔":"Sentinel Silver Helm", "古道登山靴":"Old-Road Trail Boots",
  "鐵脛甲靴":"Iron Greaves",
  "守望直劍":"Watch Straight Sword", "獵人匕首・夜井":"Hunter Dagger · Night Well",
  "門閂長槍・巡邏":"Gate-Latch Spear · Patrol",
  "門閂大劍・守望者":"Gate-Latch Greatsword · Gatekeeper",
  "岩蜥鱗片":"Rock-Lizard Scale", "山羊絨毛":"Goat Down", "野犬獠牙":"Wild-Dog Fang",
  "鐵甲碎片":"Iron-Armor Shard", "Geocrawler 鐵甲核":"Geocrawler Iron Core",
  "溪谷苔晶":"Valley Moss Crystal", "梯田藥草":"Terrace Herb",
  "遺跡銅片":"Ruin Copper Fragment", "獸穴骨片":"Den Bone Fragment",
  "夜行蝠翼":"Night-Bat Wing", "鐵甲蛇母鱗":"Iron Serpent-Mother Scale",
  "水車木齒":"Waterwheel Wooden Cog",
  "溪谷銀魚":"Valley Silverfish", "苔紋鯉":"Moss Carp", "夜井鰻":"Night-Well Eel",
  "香煎銀魚":"Pan-Seared Silverfish", "藥草魚湯":"Herb Fish Soup",
  "香料烤鰻":"Spiced Grilled Eel", "苔晶茶凍":"Moss-Crystal Tea Jelly",
};
export const itemName56 = (name, lang) =>
  lang === "en" ? (ITEM_EN56[name] || name) : name;

export const NPC_EN56 = {
  "露露":"Lulu", "守門人":"Gatekeeper", "聖龍聯合哨兵":"Divine Dragon Sentinel",
  "石匠":"Mason", "雲帆商隊領隊":"Yunfan Caravan Leader", "市集攤主":"Market Vendor",
  "井邊村民":"Well Villager", "洗衣村民":"Laundry Villager", "年輕獵人":"Young Hunter",
  "攻略組劍士":"Clearing-Group Swordsman", "驛站馬伕":"Station Groom",
};
export const npcName56 = (name, lang) =>
  lang === "en" ? (NPC_EN56[name] || name) : name;

export const SHOP_EN56 = {
  "帕尼市集攤位":"Pani Market Stall",
  "雲帆商隊 · 跨層寄售":"Yunfan Caravan · Cross-Floor Consignment",
  "石匠鋪":"Mason's Workshop",
  "雲帆驛站 · 馬具雜貨":"Yunfan Station · Tack & Goods",
  "獵人小屋 · 野外裝備":"Hunter's Hut · Field Gear",
  "井邊小攤":"Well-Side Stall",
  "曬衣繩旁 · 布品攤":"Clothesline Cloth Stall",
};
export const shopName56 = (name, lang) =>
  lang === "en" ? (SHOP_EN56[name] || name) : name;

/* ── 每日事件（日期雜湊決定，同日不重擲）── */
export const DAILY_EVENTS56 = [
  { id:"herb-day", kind:"gather", target:3, reward:180,
    zh:"梯田藥草日", en:"Terrace Herb Day",
    dzh:"採集任意素材 3 次，井邊村民熬藥茶招待全村。",
    den:"Gather any materials 3 times for the well villager's herb tea." },
  { id:"fish-day", kind:"fishing", target:2, reward:220,
    zh:"水車池垂釣日", en:"Waterwheel Pond Fishing Day",
    dzh:"釣起 2 條魚，市集攤主想收新鮮貨。",
    den:"Catch 2 fish; the market vendor wants them fresh." },
  { id:"cook-day", kind:"cooking", target:2, reward:200,
    zh:"廣場營火料理日", en:"Plaza Campfire Cooking Day",
    dzh:"在營火旁完成 2 道料理，香氣會把村民引來。",
    den:"Cook 2 dishes at the campfire; the smell draws the village." },
  { id:"chat-day", kind:"chat", target:3, reward:150,
    zh:"串門子日", en:"Visiting Day",
    dzh:"與 3 位不同村民閒聊，消息比珂爾值錢。",
    den:"Chat with 3 different villagers; news beats Col." },
  { id:"patrol-day", kind:"patrol", target:1, reward:240,
    zh:"商隊巡邏日", en:"Caravan Patrol Day",
    dzh:"找到巡邏商隊並領取補給，順便確認南路暢通。",
    den:"Find the patrol caravan, claim supplies, and check the south road." },
  { id:"gather-big", kind:"gather", target:5, reward:300,
    zh:"野外大採集", en:"Great Wild Gathering",
    dzh:"採集任意素材 5 次，雲帆商隊全收。",
    den:"Gather any materials 5 times; Yunfan buys it all." },
];
export function hash56(s){
  let h = 2166136261;
  const str = String(s || "");
  for(let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0);
}
/* 特價池：各商人雜貨（不含武器/防具，避免大額折扣衝擊定價錨） */
export function salePool56(){
  const pool = [];
  for(const [npc, t] of Object.entries(TRADERS56))
    for(const id of t.goods) pool.push({ npc, goodsId:id });
  return pool;
}
export function dailyFor56(dateStr){
  const h = hash56("daily56|" + dateStr);
  const ev = DAILY_EVENTS56[h % DAILY_EVENTS56.length];
  const pool = salePool56();
  const sale = pool[Math.floor(h / 7) % pool.length];
  const goods = GOODS56.find(g => g.id === sale.goodsId);
  return {
    date: dateStr, event: ev,
    sale: { npc:sale.npc, goodsId:sale.goodsId,
            goodsName: goods ? goods.name : sale.goodsId,
            base: goods ? goods.price : 0, off:SALE_OFF, limit:SALE_LIMIT },
    caravanReward: 160, cap: DAILY_COIN_CAP,
  };
}
/* 每日收入上限：回傳實際可領金額 */
export function cappedReward56(earnedToday, want){
  return Math.max(0, Math.min(want | 0, DAILY_COIN_CAP - (earnedToday | 0)));
}

/* ── 生活技能 ── */
export const LIFE_SKILLS56 = ["gather", "fishing", "cooking", "familiar"];
export const levelFromXp56 = xp => Math.min(10, 1 + Math.floor(Math.sqrt(Math.max(0, xp | 0) / 30)));
export const xpForNext56 = lv => lv >= 10 ? null : 30 * lv * lv;

export const FISH56 = [
  { name:"溪谷銀魚", w:55, price:95,  zh:"溪流裡銀光一閃，就是牠。", en:"A silver flash in the stream." },
  { name:"苔紋鯉",   w:32, price:150, zh:"背上苔紋像梯田的等高線。", en:"Moss stripes like terrace contours." },
  { name:"夜井鰻",   w:13, price:320, zh:"只在夜裡咬鉤，滑得像井水的歌。", en:"Bites only at night; slippery as the well song." },
];
export function rollFish56(u, night){
  const table = FISH56.map(f => ({ ...f, w: f.name === "夜井鰻" && !night ? 2 : f.w }));
  const total = table.reduce((s, f) => s + f.w, 0);
  let r = Math.min(0.9999, Math.max(0, u)) * total;
  for(const f of table){ r -= f.w; if(r < 0) return f; }
  return table[0];
}
/* 食譜：need 為素材/魚（materials）或雜貨（inventory） */
export const RECIPES56 = [
  { id:"seared-fish", dish:"香煎銀魚", en:"Pan-Seared Silverfish",
    need:{ "溪谷銀魚":1 }, heal:45, stam:0,
    dzh:"回復 45 HP", den:"Restore 45 HP" },
  { id:"herb-soup", dish:"藥草魚湯", en:"Herb Fish Soup",
    need:{ "苔紋鯉":1, "梯田藥草":1 }, heal:70, stam:100,
    dzh:"回復 70 HP＋耐力全滿", den:"Restore 70 HP + full stamina" },
  { id:"spiced-eel", dish:"香料烤鰻", en:"Spiced Grilled Eel",
    need:{ "夜井鰻":1, "高山香料包":1 }, heal:40, stam:0, atk:1.15, atkSec:240,
    dzh:"回復 40 HP＋攻擊 +15%（240 秒）", den:"Restore 40 HP + ATK +15% (240s)" },
  { id:"moss-jelly", dish:"苔晶茶凍", en:"Moss-Crystal Tea Jelly",
    need:{ "溪谷苔晶":1, "夜井甜水":1 }, heal:30, stam:100,
    dzh:"回復 30 HP＋耐力全滿", den:"Restore 30 HP + full stamina" },
];
export const recipeById56 = id => RECIPES56.find(r => r.id === id) || null;

/* ── 親密度支線：每位商人 2 段（親密度 2 / 6 解鎖，一次性）── */
export const QUESTS56 = [
  { npc:"市集攤主", stage:1, aff:2, need:{ "山羊絨毛":2 }, reward:220,
    zh:"攤位的暖手套", en:"Warm Gloves for the Stall",
    dzh:"絨毛夠了，我給你也織一副。冬天擺攤，手先暖，心才熱。",
    den:"Enough down — I'll knit you a pair too." },
  { npc:"市集攤主", stage:2, aff:6, need:{ "香煎銀魚":1 }, reward:420,
    zh:"攤主的午餐", en:"The Vendor's Lunch",
    dzh:"這香味……你釣的你煎的？行，以後你來，我先留最好的磨石。",
    den:"You caught and cooked this? The best whetstone is yours from now on." },
  { npc:"雲帆商隊領隊", stage:1, aff:2, need:{ "鐵甲碎片":2 }, reward:320,
    zh:"貨車的補強", en:"Reinforcing the Wagon",
    dzh:"碎片補在車軸上，南路再顛也不怕。人和貨，一起回來。",
    den:"Shards on the axle — the south road can't shake us now." },
  { npc:"雲帆商隊領隊", stage:2, aff:6, need:{ "遺跡銅片":2 }, reward:640,
    zh:"跨層的舊銅", en:"Old Copper, Cross-Floor",
    dzh:"這銅片的紋路是五十五層的。雲帆的帳本，記你一筆人情。",
    den:"This pattern is from Floor 55. Yunfan owes you one." },
  { npc:"石匠", stage:1, aff:2, need:{ "岩蜥鱗片":3 }, reward:260,
    zh:"牆縫的鱗片", en:"Scales for the Wall Cracks",
    dzh:"鱗片嵌進牆縫，雨水就鑽不進來。你這手，比學徒穩。",
    den:"Scales in the cracks keep the rain out. Steady hands." },
  { npc:"石匠", stage:2, aff:6, need:{ "水車木齒":2 }, reward:520,
    zh:"水車的木齒", en:"Waterwheel Cogs",
    dzh:"木齒換上，水車又唱歌了。石頭和木頭，都認得勤快的人。",
    den:"New cogs, and the waterwheel sings again." },
  { npc:"驛站馬伕", stage:1, aff:2, need:{ "驛站草料捆":1 }, reward:200,
    zh:"馬兒的加餐", en:"Extra Feed for the Horses",
    dzh:"嘿，牠們認得你的腳步聲了。草料我收下，蹄鐵給你留好的。",
    den:"They know your footsteps now. I'll keep the good shoes for you." },
  { npc:"驛站馬伕", stage:2, aff:6, need:{ "野犬獠牙":2 }, reward:480,
    zh:"南路的野犬", en:"Wild Dogs on the South Road",
    dzh:"獠牙掛在驛站門口，南路的野犬繞著走。商隊謝你。",
    den:"Fangs by the station door — the dogs keep their distance." },
  { npc:"年輕獵人", stage:1, aff:2, need:{ "獸穴骨片":2 }, reward:280,
    zh:"骨哨的料", en:"Bone for a Whistle",
    dzh:"骨片磨成哨，吹起來野犬會停步。下次進獸穴，帶上它。",
    den:"A bone whistle stops wild dogs mid-step. Take it to the den." },
  { npc:"年輕獵人", stage:2, aff:6, need:{ "鐵甲蛇母鱗":1 }, reward:900,
    zh:"蛇母的鱗", en:"The Serpent-Mother's Scale",
    dzh:"……你真的去了溪谷深處。這片鱗，我替你鑲在獵刀柄上。",
    den:"You really went deep into the valley. I'll set this in your knife hilt." },
  { npc:"井邊村民", stage:1, aff:2, need:{ "梯田藥草":2 }, reward:200,
    zh:"井邊的藥茶", en:"Herb Tea by the Well",
    dzh:"藥草配井水，夜裡喝一碗，夢都是甜的。給你留一碗。",
    den:"Herbs and well water — sweet dreams in a bowl. One is yours." },
  { npc:"井邊村民", stage:2, aff:6, need:{ "苔晶茶凍":1 }, reward:460,
    zh:"茶凍與歌", en:"Tea Jelly and a Song",
    dzh:"苔晶的光在茶凍裡晃，像井底的星星。露露說，要唱給你聽。",
    den:"Moss-crystal light in jelly, like stars in the well. Lulu will sing for you." },
  { npc:"洗衣村民", stage:1, aff:2, need:{ "山羊絨毛":2 }, reward:210,
    zh:"曬衣繩的新毯", en:"A New Blanket on the Line",
    dzh:"絨毛紡進毯子裡，曬衣繩都變暖了。你的那條，繡了巨樹葉。",
    den:"Down spun into the blanket; yours has a giant-tree leaf stitched in." },
  { npc:"洗衣村民", stage:2, aff:6, need:{ "染布一匹":1 }, reward:440,
    zh:"山藍色的約定", en:"A Mountain-Blue Promise",
    dzh:"這匹布的藍，是我染過最好的一次。做成披風，風都認得你。",
    den:"The best blue I've ever dyed. As a cloak, even the wind will know you." },
];
export const questKey56 = q => q.npc + "#" + q.stage;

/* ── NPC 日程板（對應 village-life 作息：白天路線/工作、夜間回家等）── */
export const SCHEDULE56 = {
  "露露":        { day:["村裡玩耍、採花", "Playing and picking flowers"],
                   night:["夜井邊唱搖籃曲", "Singing the lullaby at the night well"] },
  "守門人":      { day:["西門巡牆", "Patrolling the west gate wall"],
                   night:["小屋守夜（牧羊犬相伴）", "Night watch at his hut, dog beside him"] },
  "聖龍聯合哨兵":{ day:["東門/要塞哨位", "East gate / fortress post"],
                   night:["糧倉提燈巡邏或要塞夜守", "Lantern patrol at the granary or fortress night post"] },
  "石匠":        { day:["石匠鋪鑿石、修牆", "Chiseling and wall repair at the workshop"],
                   night:["回家休息（爐火熄）", "Home to rest; forge gone cold"] },
  "雲帆商隊領隊":{ day:["驛站櫃台、護送委託", "Station counter and escort contracts"],
                   night:["驛站大廳圍茶", "Tea at the station hall"] },
  "市集攤主":    { day:["市集攤位叫賣", "Calling wares at the market stall"],
                   night:["回家休息", "Home to rest"] },
  "井邊村民":    { day:["井邊打水、賣甜水", "Drawing water, selling sweet water"],
                   night:["回家休息", "Home to rest"] },
  "洗衣村民":    { day:["曬衣繩旁洗衣染布", "Laundry and dyeing by the clothesline"],
                   night:["回家休息", "Home to rest"] },
  "年輕獵人":    { day:["獵人小屋、野外巡查", "Hunter's hut and wild patrols"],
                   night:["回家休息", "Home to rest"] },
  "攻略組劍士":  { day:["會議小屋研擬攻略", "Planning the clear at the council lodge"],
                   night:["宿舍輪班休息", "Resting in shifts at the lodge"] },
  "驛站馬伕":    { day:["驛站馬廄、貨車整備", "Stable and wagon upkeep"],
                   night:["驛站大廳圍茶", "Tea at the station hall"] },
};
export const MODE_LABEL56 = {
  route:["在村裡走動", "Walking the village"],
  travel:["移動中", "On the move"],
  indoor:["在屋內", "Indoors"],
  gather:["廣場集合", "Gathered at the plaza"],
};
