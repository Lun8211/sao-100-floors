/**
 * 第 56 層 帕尼村與巨樹古道 — 樓層佈局常數
 * 職責：牆半徑、房屋/巨樹/要塞座標等佈局常數（公尺）
 * 來源：原單檔 index.html 第 302–308 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：（無）
 * 匯出（kernel 共享）：FORT, GATE_X, HOUSES, LULU, SNAKE, TREE, WALL_R, WELL
 */

let kernel;


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ══════════ layout (metres; x east, z south) ══════════ */
kernel.WALL_R = 36;
kernel.GATE_X = -36;

kernel.HOUSES = [ // x,z, facing(ry: facade normal = +z rotated), w, h, seed-tint
  [-20,23.5,Math.PI+.12,7.4,5.6],[-7,26.5,Math.PI-.05,8.4,6.4],[6,26.5,Math.PI+.04,7.8,6.0],[18.5,22.5,Math.PI-.35,7.2,5.4],
  [4,-26.5,-.06,8.2,6.2],[16.5,-23.5,-.35,7.4,5.6],[27.5,-9.5,-Math.PI/2+.15,7.6,5.8],[27.5,9.5,-Math.PI/2-.12,7.2,5.4],
  [-24.5,-17.5,.95,6.6,5.0]];

kernel.TREE = {x:-24,z:-80};
kernel.FORT = {x:100,z:-16};
kernel.WELL = {x:-10,z:8.5};
kernel.LULU = {x:-11.4,z:7.0}; // Gemini：往井側前方偏移 (+1.2,+0.8)（原 -12.6,6.2）；距井心 2.05m > 井碰撞 1.52+NPC 半徑 .38，不穿模不擋路

kernel.SNAKE = {x:-84,z:5};

/* ══════════ 守門巨像 Boss 戰數值（Demo 原創，非原作 Boss）══════════
   競技場放在地圖外獨立空間（傳送進出），floorY 高於地形邊緣高度，
   玩家腳下支撐面以 supportCircle 為準；半徑 24m = 直徑 48m（boss.md 規範）。 */
kernel.BOSS56 = {
  arena: {x:0, z:-320, floorY:60, radius:34},   // 2026-12-23 擴大（原 30）：機關/邊界全依 radius 相對定位
  gate: {x:-30, z:-123.5},              // 迷宮塔南門封印門互動點
  village: {x:-15.5, z:3.2},            // 死亡/離開重生點（帕尼村廣場）
  maxHp: 6300, hpBase: 4200, hpMul: 1.5, bars: 7, // 2026-12-29 血量加強：4200×1.5=6300（UI 明示倍率）；7 血條分段顯示
  phase2At: .60, phase3At: .25,         // 階段門檻（剩餘血量比例）
  height: 7.8, bodyRadius: 1.9,
  walkSpeed: [1.55, 1.95, 2.5],         // 各階段追擊速度 m/s
  turnRate: [0.85, 1.05, 1.35],
  playerHit: {light:150, heavy:265},    // 玩家劍技對 Boss 基礎傷害
  weakMul: 2.0,                         // 核心暴露弱點倍率
  counterMul: 1.5,                      // 彈反成功後反擊倍率
  moves: {                              // telegraph 前搖一律 ≥0.7s（鐵律 6）
    sweep:  {telegraph:.85, strike:.30, recover:.95, range:9.2, arc:1.15, dmg:16, cd:2.6},
    slam:   {telegraph:.95, strike:.34, recover:1.1, radius:6.2, waveSpeed:11.5, waveMax:14, dmg:18, cd:4.2, coreExpose:3.6},
    summon: {telegraph:.8,  strike:.3,  recover:1.2, maxMinions:3, cd:17},
    combo:  {telegraph:.72, strike:.3,  recover:.55, hits:3, radius:6.6, dmg:15, cd:9, coreExpose:4.6},
    throw:  {telegraph:.9,  strike:.5,  recover:1.0, minRange:9, range:27, dmg:14, cd:7.5, speed:25, radius:1.7}, // P2 門閂投擲（預警線→投擲→飛回）
  },
  minion: {hp:320, dmg:8, speed:3.4, telegraph:.7, range:2.6},
  guard: {parryWindow:.18, guardMul:.25, staminaCost:22},
  dodge: {time:.34, iframe:.30, speed:13.5, staminaCost:15, cd:.45},
  hitstop: {hit:.055, heavy:.075, parry:.065, weak:.085},  // 45–65ms 基準，弱點略長
  props: {                              // 可控機關（戰術作用見 boss.js）
    pillars: 4, pillarDmg: 520, pillarStagger: 3.2,   // 推倒石柱砸 Boss：大傷+硬直露核
    braziers: 4, brazierDmgBonus: .10, brazierDur: 25,   // 火盆限時增益（秒），熄滅可重點                // 每座點燃火盆：對 Boss 傷害 +10%
    chandeliers: 2, chandelierDmg: 380, chandelierStagger: 2.2, chandelierCd: 14, chandelierOnce: true, // 吊燈一次性（本場不升回）
    crates: 2, crateHeal: 42,                         // 補給箱：每場各一次回血
  },
  laName: "門閂大劍・守望者",
  bossName: "守門巨像・門閂守望者",
  bossNameEn: "THE GATEKEEPER COLOSSUS",
};

/* ══════════ 世界大擴充（2026-12-15）：可進入建築／NPC 作息／水井／探索 ══════════
   數值集中於此：建築角色、收集點、可控物件、小遊戲節奏與獎勵。
   座標公尺，x 東、z 南；房屋角色索引對應 HOUSES 順序。 */
kernel.EXP56 = {
  houseRoles: [
    {id:"lulu-home",      name:"露露家",       kind:"home"},
    {id:"well-home",      name:"井邊村民家",   kind:"home"},
    {id:"laundry-home",   name:"洗衣村民家",   kind:"home"},
    {id:"granary",        name:"帕尼糧倉",     kind:"granary"},
    {id:"hunter-home",    name:"年輕獵人小屋", kind:"home"},
    {id:"vendor-home",    name:"市集攤主家",   kind:"home"},
    {id:"council-lodge",  name:"攻略組宿舍",   kind:"lodge"},
    {id:"mason-shop",     name:"石匠鋪",       kind:"mason"},
    {id:"gatekeeper-cottage", name:"守門人小屋", kind:"gatekeeper"},
  ],
  stationHall: {x:43, z:19.5, ry:Math.PI, w:16.4, d:14.6, h:4.9, /* 2026-12-29b 再擴大：12.4x10.6→16.4x14.6（面積+82%，Jimmy 回報看不出變寬敞） */ name:"雲帆商隊驛站大廳"},
  /* 2026-12-30 交易擴充：價格表驅動（trade-data.js PRICE_TABLE_56，
     Act VI 旅館帶 1800–3600 為錨、待 Cardinal 定案）；此處為舊介面鏡像，
     改價請先改 trade-data.js 再同步本表。 */
  startCoins: 1200,
  shop: [
    {id:"whetstone", name:"上等磨石", price:180, desc:"使用：攻擊 +12%（180 秒）"},
    {id:"ration",    name:"松脂乾糧", price:90, desc:"使用：回復 35 HP"},
    {id:"lamp-oil",  name:"燈油一壺", price:120, desc:"使用：夜間燈火提升 300 秒"},
    {id:"wool",      name:"山羊毛毯", price:240, desc:"使用：休息回復 HP +25、耐力全滿"},
    {id:"well-water",name:"夜井甜水", price:60, desc:"使用：耐力全滿"},
  ],
  sellPrices: {"岩蜥鱗片":85,"山羊絨毛":65,"野犬獠牙":95,"鐵甲碎片":160,"Geocrawler 鐵甲核":1400,
    "溪谷苔晶":110,"梯田藥草":70,"遺跡銅片":130,"獸穴骨片":90,"夜行蝠翼":105,"鐵甲蛇母鱗":520,"水車木齒":75},
  chisel: {notes:12, period:1.05, perfect:.09, good:.2, rewards:{S:90,A:60,B:38,C:18}},
  wellDraw: {notes:8, period:1.25, perfect:.11, good:.24, reward:24},
  crateJob: {goal:5, reward:70},
  escort: {to:{x:66,z:2}, reward:130, followDist:3.2, waitDist:19},
  wishCost: 5,
  chests: [
    {id:"chest-granary", x:23.5, z:20.3, name:"糧倉側院寶箱", coins:45, item:"松脂乾糧"},
    {id:"chest-goat",    x:-24.5, z:16.8, name:"羊圈草棚寶箱", coins:30, item:"山羊毛毯"},
    {id:"chest-mason",   x:26.2, z:21.8, name:"石匠院落寶箱", coins:55, item:"上等磨石"},
    {id:"chest-stable",  x:55.2, z:15.8, name:"驛站馬廄寶箱", coins:60, item:"燈油一壺"},
    {id:"chest-tree",    x:-31.5, z:-72,  name:"巨樹根部寶箱", coins:85, item:"夜井甜水"},
    {id:"chest-canyon",  x:-76, z:12.2,   name:"峽谷肋骨寶箱", coins:110, item:"上等磨石"},
    {id:"chest-well",    x:-11.8, z:10.6, name:"井底寶箱", coins:95, item:"夜井甜水", under:true},
    {id:"chest-secret",  x:-6, z:-33.6,   name:"機關門後寶箱", coins:75, item:"燈油一壺"},
  ],
  stelae: [
    {id:"stele-gate",   x:-31, z:-9,   name:"西門石碑", text:"門拆不掉，人也一樣。——守門人刻"},
    {id:"stele-well",   x:-13.8, z:4.6, name:"夜井石碑", text:"歌聲落進井裡，水就變甜。"},
    {id:"stele-market", x:9, z:-15.5,  name:"市集石碑", text:"價格會漲，信任不該跌。"},
    {id:"stele-tree",   x:-19, z:-64,   name:"古道石碑", text:"鋼柱是樹的骨，棧道是人的膽。"},
    {id:"stele-station",x:40.5, z:6.5, name:"驛站石碑", text:"人和貨，一起回來。"},
    {id:"stele-canyon", x:-46, z:13,    name:"峽谷石碑", text:"聽見呼吸慢下來，就別吵醒牠。"},
  ],
  viewpoints: [
    {id:"view-watch",  x:-36, z:7.4,  y:4.46, name:"西門瞭望台", text:"木門、峽谷與整座帕尼村盡收眼底。"},
    {id:"view-tree",   x:-24, z:-100, y:26,   name:"巨樹瞭望台", text:"南邊帕尼村，東邊要塞，北邊迷宮塔。"},
    {id:"view-arch",   x:-63, z:2,    y:0,    name:"峽谷拱門", text:"天然岩拱框住西邊的天空。"},
    {id:"view-east",   x:36, z:2,     y:0,    name:"東門觀景點", text:"商隊的路從這裡往要塞與下一層延伸。"},
    {id:"view-pond",   x:30, z:21.5,  y:0,    name:"水車池畔", text:"水面把燈火與天幕一起收進來。"},
  ],
  controllables: {
    windmill: {x:-14, z:-27.5},
    waterwheel: {x:33.5, z:26.5},
    pond: {x:30, z:27.5, r:4.6},
    campfire: {x:-18.5, z:1.5},
    secretDoor: {x:-6, z:-32.2},
    lift: {x:32.6, z:-4.5, lowY:0, highY:4.25},
    drawbridge: {x:30, z:23.2},
    rockArch: {x:-24.5, z:3.2},
  },
  npcHomes: {
    "露露":"lulu-home", "守門人":"gatekeeper-cottage", "石匠":"mason-shop",
    "雲帆商隊領隊":"station-hall", "市集攤主":"vendor-home", "井邊村民":"well-home",
    "洗衣村民":"laundry-home", "年輕獵人":"hunter-home", "攻略組劍士":"council-lodge",
    "驛站馬伕":"station-hall",
  },
};
}
