/** 第 56 層導航引導邏輯測試（Node 直跑，不需瀏覽器）
 * 執行：node docs/demos/floor-056/tests/nav-guide.test.mjs
 * 驗：直線通暢不改道、被房屋/圓柱/牆段擋住規劃繞行 waypoint 且兩段可達、
 *     全封死回 null（呼叫端停止+提示）、小道具/低矮物不觸發改道、
 *     八方位、距離格式 x.x m / xx cm、邊緣箭頭、
 *     任務解析（護送/搬箱/NPC/地標/收集/自由探索無座標提示）。 */
import assert from "node:assert";
import { pointBlocked, segmentBlocked, planDetour, compassLabel,
         formatDistance, edgeArrow, resolveQuestTarget, register }
  from "../js/systems/nav-guide.js";

let n = 0;
const ok = (c, m) => { assert(c, m); n++; console.log("  ✓", m); };

console.log("改道規劃");
const house = [{type:"box", x:0, z:0, hx:4, hz:3, ry:0}];
ok(planDetour({x:-12,z:0}, {x:12,z:0}, []) === null, "無障礙直線通暢 → 不改道");
const wp = planDetour({x:-12,z:0}, {x:12,z:0}, house);
ok(wp && Math.abs(wp.z) > 3, "房屋擋路 → waypoint 繞到屋側 z=" + wp.z.toFixed(1));
ok(!segmentBlocked({x:-12,z:0}, wp, house, .3) &&
   !segmentBlocked(wp, {x:12,z:0}, house, .3), "玩家→waypoint→目標兩段皆不穿屋");
const rock = [{type:"circle", x:0, z:0, r:2.2}];
const wp2 = planDetour({x:0,z:-10}, {x:0,z:10}, rock);
ok(wp2 && Math.abs(wp2.x) > 2.2 && wp2.clear, "圓形岩擋路 → 繞行且第二段通暢");
const wall = [{type:"segment", x1:-6, z1:0, x2:6, z2:0, r:.3}];
const wp3 = planDetour({x:0,z:-8}, {x:0,z:8}, wall);
ok(wp3 && Math.abs(wp3.x) > 6, "牆段擋路 → 繞到牆端外 x=" + wp3.x.toFixed(1));
/* 全封死：目標被大圓環狀多個圓柱包住且候選全在封鎖內 → null */
const sealed = [];
for(let i = 0; i < 24; i++){ const a = i / 24 * Math.PI * 2;
  sealed.push({type:"circle", x:Math.cos(a) * 3, z:Math.sin(a) * 3, r:1.6}); }
sealed.push({type:"box", x:0, z:0, hx:9, hz:9, ry:0});
const wpSealed = planDetour({x:-20,z:0}, {x:0,z:0}, sealed);
ok(wpSealed && wpSealed.clear === false,
   "目標在封死建築內 → 只給建築外最佳努力點（clear=false，改道次數耗盡後停止+提示）");
ok(planDetour({x:0,z:0}, {x:20,z:0},
     [{type:"box", x:0, z:0, hx:2, hz:2, ry:0}]) === null,
   "玩家被封在建築內、候選全不可達 → 回 null（停止+提示，不硬闖）");
ok(planDetour({x:-8,z:0}, {x:8,z:0},
     [{type:"circle", x:0, z:0, r:.35}]) === null, "小桶（r<.55）滑移可過 → 不改道");
ok(planDetour({x:-8,z:0}, {x:8,z:0},
     [{type:"box", x:0, z:0, hx:3, hz:3, ry:0, y0:0, y1:.3}], {y:0}) === null,
   "低矮物（y1<玩家y+.45）→ 不改道");
ok(planDetour({x:-8,z:0}, {x:8,z:0}, [], {force:true}) !== null,
   "force（卡住但直線未判擋）→ 仍給扇形繞行點");
const fenceHouse = [{type:"segment", x1:-6, z1:2, x2:6, z2:2, r:.3},
                    {type:"box", x:0, z:10, hx:4, hz:3, ry:0}];
const wpFH = planDetour({x:0,z:-8}, {x:0,z:16}, fenceHouse);
ok(wpFH && Math.abs(wpFH.x) > 4 &&
   Math.hypot(wpFH.x, wpFH.z - 16) < 24 - .5,
   "柵欄在前、屋在後 → waypoint 繞柵欄端且有進展（之後重規劃繞屋）x=" + wpFH.x.toFixed(1));
ok(pointBlocked(0, 0, house, .3) && !pointBlocked(0, 6, house, .3),
   "pointBlocked 屋內 true / 屋外 false");

console.log("方位 / 距離 / 邊緣箭頭");
ok(compassLabel(0,-5) === "北" && compassLabel(5,0) === "東" &&
   compassLabel(0,5) === "南" && compassLabel(-5,0) === "西" &&
   compassLabel(5,-5) === "東北" && compassLabel(-5,5) === "西南",
   "八方位（x東 z南，北=-z）");
ok(formatDistance(42.34) === "42.3 m" && formatDistance(1) === "1.0 m" &&
   formatDistance(.85) === "85 cm" && formatDistance(.004) === "0 cm",
   "距離格式 >=1m x.x m / <1m xx cm");
ok(edgeArrow(1900, 540, 1920, 1080) === "→" &&
   edgeArrow(960, 20, 1920, 1080) === "↑" &&
   edgeArrow(30, 1050, 1920, 1080) === "↙", "邊緣方向箭頭八方位");

console.log("任務目標解析");
const base = {player:{x:0,z:0}, buildings:[{id:"granary",name:"帕尼糧倉",x:18.5,z:22.5}],
  npcs:[{name:"露露",x:-11.4,z:7},{name:"守門人",x:-24,z:-14}],
  landmarks:{well:{x:-10,z:8.5}, tree:{x:-24,z:-80}, fort:{x:100,z:-16},
             gate:{x:-30,z:-123.5}, station:{x:43,z:19.5}},
  escortTo:{x:66,z:2}, explore:{chests:[{x:5,z:5,name:"近寶箱",opened:false},
    {x:50,z:50,name:"遠寶箱",opened:false}], stelae:[], viewpoints:[]}};
let t = resolveQuestTarget({...base, questText:"護送雲帆領隊到要塞路口光柱（別離太遠）",
                             escortStage:"follow"});
ok(t.x === 66 && t.z === 2, "護送進行中 → 要塞路口光柱 (66,2)");
t = resolveQuestTarget({...base, questText:"搬箱子到糧倉門外貨車（2 / 5）",
                        carrying:true, crateDelivery:{x:20,z:27}});
ok(t.x === 20 && /貨車/.test(t.name), "扛箱中 → 糧倉門外貨車");
t = resolveQuestTarget({...base, questText:"搬箱子到糧倉門外貨車（2 / 5）", crateActive:true});
ok(t.x === 18.5 && /糧倉/.test(t.name), "搬箱未扛 → 帕尼糧倉");
t = resolveQuestTarget({...base, questText:"去找露露聽搖籃曲"});
ok(t.x === -11.4 && t.name === "露露", "任務文含 NPC 名 → NPC 座標");
t = resolveQuestTarget({...base, questText:"到迷宮塔南門解封封印門"});
ok(t.x === -30 && /封印門/.test(t.name), "地標關鍵字 → 迷宮塔封印門");
t = resolveQuestTarget({...base, questText:"開啟剩下的寶箱"});
ok(t.name === "近寶箱", "寶箱任務 → 最近未開寶箱");
t = resolveQuestTarget({...base, questText:"自由探索帕尼村（M 開地圖）"});
ok(t.none && /自由探索/.test(t.hint) && /M 開地圖/.test(t.hint),
   "自由探索無座標 → 提示說明（不假裝有目標）");
t = resolveQuestTarget({...base, questText:"護送完成 · 自由探索（M 開地圖）"});
ok(t.none, "已完成任務 → 無引導目標");
t = resolveQuestTarget({...base, questText:"某個沒有座標的神秘委託"});
ok(t.none && t.hint.includes("沒有固定座標"), "未知任務 → 無座標提示含任務文");

console.log("受阻改道 / 失敗停止");
const mock = {P:{pos:{x:0,y:0,z:0}}, colliders:[], dynamicColliders:[],
  clickMove:{x:20,z:0,t:0,detours:6}, toast(){}};
register(mock);
ok(mock.navGuide.onStuck() === false,
   "改道次數用完（6）→ onStuck 回 false，呼叫端停止+提示");
mock.clickMove.detours = 0;
ok(mock.navGuide.onStuck() === true && mock.clickMove.wp && mock.clickMove.detours === 1,
   "卡住且有次數 → 改道 waypoint 並計數");

console.log("\nnav-guide 測試全過：" + n + " 項");
