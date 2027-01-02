// map-sites.js — 地圖地標的唯一座標來源（世界座標，x 東、z 南，公尺）。純資料與純函式，無 Three 依賴。
// 每個地標同時記下「規劃圖該在哪」與「Demo 蓋在哪」，差多少、為什麼差，由 tests/map-position.test.mjs 逐項檢查。
// 地形成因：地標旁的整地、鞍部兩側的丘、西溪溝谷、走廊坡地的梯田，都在 siteLand() 一次合成。
import { curveRoad } from './road-curve.js';
import { leisureDeckAt } from './leisure-data.js'; // 沃爾普塔看台、舞台、聖堂基座
import { megaLand, inMega } from './mega-data.js'; // 萊克西奧行政巨構：基座整地與切崖缺口
import { cliffLand, onCliffTop } from './white-cliffs.js'; // 西南岸白堊崖：座標與剖面在 white-cliffs.js，高度在此合成

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// 規劃圖對位：want＝規劃圖座標換算值，at＝Demo 實作位置，tol＝容許偏差（公尺），why＝偏差原因。
// 東半部依規劃圖等比換算；西半部依 floors/floor-007/map.yaml 的公尺座標（z＝-y）。
export const MAP_SITES = [
  { pin: 1, id: 'tower', name_zh: '迷宮塔', name_en: 'Labyrinth Tower', want: [-136, -29], at: [-150, -30], tol: 15, why: '沿用既有塔位，塔前留 21m 場地' },
  { pin: 2, id: 'skeleton', name_zh: '骸骨草原', name_en: 'Skeleton Prairie', want: [-118, -18], at: [-119, -24], tol: 10, why: '頭骨落在兩路交會點，身軀順逆風路往北' },
  { pin: 3, id: 'boulders', name_zh: '搖晃巨岩之森', name_en: 'Shaking Rocks', want: [-84, -134], at: [-86, -132], tol: 6 },
  { pin: 4, id: 'treePalace', name_zh: '哈林樹宮', name_en: 'Halin Tree Palace', want: [-60, -150], at: [-60, -150], tol: 1 },
  { pin: 5, id: 'tribula', name_zh: '特里布拉', name_en: 'Tribula', want: [-107, -98], at: [-107, -98], tol: 1 },
  { pin: 6, id: 'saddle', name_zh: '鞍部山口', name_en: 'Saddle Pass', want: [-125, -82], at: [-126, -70], tol: 14, why: '讓開村莊墓園與環路，移到村南第一個鞍點' },
  { pin: 7, id: 'prairie', name_zh: '韋爾迪亞草原', name_en: 'Verdia Prairie', want: [25, -107], at: [40, -142], tol: 40, why: '面狀地名，標在北側開闊處' },
  { pin: 8, id: 'arena', name_zh: '沃爾普塔', name_en: 'Volupta', want: [0, 0], at: [0, 0], tol: 1 },
  { pin: 9, id: 'saltpans', name_zh: '港灣鹽田', name_en: 'Salt Pans', want: [-72, 80], at: [-60, 104], tol: 28, why: '讓出主城環港步道 r99，移到步道外的低平岸' },
  { pin: 10, id: 'pavilion', name_zh: '驛站涼亭', name_en: 'Waystation Pavilion', want: [128, -20], at: [131, -20], tol: 5 },
  { pin: 11, id: 'lectio', name_zh: '萊克西奧', name_en: 'Lectio', want: [255, -150], at: [255, -150], tol: 1 },
  { pin: 12, id: 'windmills', name_zh: '風車台', name_en: 'Windmill Terrace', want: [175, -148], at: [165, -150], tol: 12, why: '退到河岸漫灘之外' },
  { pin: 13, id: 'spring', name_zh: '邊界泉源', name_en: 'Boundary Spring', want: [145, -500], at: [212, -350], tol: 170, why: 'Demo 平原北緣止於 z=-340，水口壓縮到可視範圍' },
  { pin: 14, id: 'fishmarket', name_zh: '港區魚市', name_en: 'Fish Market', want: [103, 112], at: [111, 92], tol: 24, why: '岸線在 z≈95，建物留在岸上、棧橋伸到 z=110' },
];
export const site = (id) => { const s = MAP_SITES.find((q) => q.id === id); return { x: s.at[0], z: s.at[1] }; };

// ── 路線骨架（[x, z, 路面 y]）：順風走低地、逆風翻北側山脊，兩條在骸骨草原會合到迷宮塔 ──
export const SITE_ROADS = [
  { id: 'caravan', name_zh: '商隊大道', name_en: 'Caravan Road', width: 6.2, blend: 19, grade: .13, route: 'fair',
    control: [[92, -7, .15], [104, -8, 1.7], [118, -11, 3.5], [131, -10, 4.3], [146, -7, 4.3], [160, -5, 4.4], [177, -4, 4.5], [194, -3, 4.6], [209, 1, 4.5]] },
  { id: 'north', name_zh: '北路', name_en: 'North Track', width: 5.2, blend: 13, grade: .1, route: 'minor',
    control: [[255, -198, 9], [254, -222, 9.6], [246, -246, 10.4], [236, -272, 11.2], [234, -300, 12], [226, -322, 12.4]] },
  { id: 'headwind', name_zh: '逆風之路', name_en: 'Headwind Road', width: 4.2, blend: 9, grade: .27, route: 'head',
    control: [[102, -121, 2.2], [92, -122, 3.2], [72, -117, 7.2], [50, -115, 11.2], [28, -117, 14.6], [8, -123, 17.8], [-8, -129, 19.6], [-24, -130, 19.6], [-40, -125, 15.2], [-54, -119, 11.2], [-68, -115, 7.4], [-78, -109, 4.1], [-85, -101.5, 1.1]] },
  { id: 'saddle', name_zh: '逆風之路南段', name_en: 'Headwind South', width: 3.8, blend: 11, grade: .27, route: 'head',
    control: [[-118, -78, 1.1], [-126, -70, 3.1], [-124, -58, 2.6], [-121, -46, 1.2], [-119.5, -33, .7], [-120, -19, .75]] },
  { id: 'fairwest', name_zh: '順風之路西段', name_en: 'Tailwind West', width: 4.6, blend: 13, grade: .1, route: 'fair',
    control: [[-88, 38, .1], [-99, 23, .6], [-106, 4, 1.1], [-109.5, -10, 1.3], [-115, -17, 1.15], [-121, -20, .75], [-129, -25.5, .2]] },
  { id: 'boulder', name_zh: '巨岩小徑', name_en: 'Boulder Trail', width: 3, blend: 8, grade: .3, route: 'minor',
    control: [[-78, -109, 4.1], [-87, -118, 2.8], [-90, -130, 3.4], [-81, -141, 1.6], [-67, -145, .1]] },
];
// ── 西溪：村南泉眼 → 骸骨草原東側 → 西南海 ──
export const BROOK = (() => {
  const pts = curveRoad([[-110, -73, 1.2], [-113, -58, .85], [-111.6, -44, .5], [-111.6, -28, .3], [-113.6, -12, .15], [-118, 10, 0], [-116, 36, -.12], [-109, 56, -.22], [-107, 72, -.31], [-110, 94, -.34], [-112, 114, -.36], [-110, 134, -.37]], { radius: 14, bow: 2, step: 3 });
  let y = Infinity; return pts.map(([x, z, h]) => [x, z, y = Math.min(y - .001, h)]);
})();
export const BROOK_HALF = 2.3;
export function brookInfo(x, z) {
  if (x < -140 || x > -88 || z < -96 || z > 142) return { d: 1e9, y: 0 };
  let q = Infinity, y = 0;
  for (let i = 1; i < BROOK.length; i++) {
    const a = BROOK[i - 1], b = BROOK[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
    const e = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2; if (e < q) { q = e; y = lerp(a[2], b[2], t); }
  }
  return { d: Math.sqrt(q), y };
}

// ── 白崖瀑布：崖線西段的崖壁泉。s 為離崖緣的水平距離（往海為正），落點是一池淺水 ──
export const CLIFF_FALL = { x: -136.7, z: 120.04, s0: 3.5, s1: 7.4, top: 18.5, foot: .1, half: 1.5 };
// ── 樹宮擴展帶：未拍板，只保留地。庭院、路牌、裝飾都不得進入（tests/zone-dressing.test.mjs 把關）──
export const TREE_PALACE_BAND = Object.freeze({ x: -60, z: -152, hw: 24, hd: 20, status: 'reserved' });
export const inTreePalaceBand = (x, z, pad = 0) => Math.abs(x - TREE_PALACE_BAND.x) < TREE_PALACE_BAND.hw + pad && Math.abs(z - TREE_PALACE_BAND.z) < TREE_PALACE_BAND.hd + pad;

// ── 整地：[x, z, 半寬, 半長, 轉角, 漸變, 高度] ──
export const SALT = { x: -60, z: 104, hw: 17, hd: 10, ry: -.12, y: .42 };
export const QUAY = { x: 111, z: 91.5, hw: 13, hd: 4.6, ry: 0, y: 1.75, pierZ: 111 };
// 兩家族莊園的整地：商隊大道南側河谷平地，東西各一處（位置為設計選址，非原作座標）
export const ESTATE_PADS = [[148, 31, 8.6, 17, 0, 6, 1.2], [191, 33, 9.4, 17, 0, 8, 1.8]];
export const CASTLE = { x: 0, z: 115.5, hw: 12.4, hd: 8.6, y: 1.7, gateX: 8 }; // 海灣外岬角古堡
/** 海防砲台：半圓石堡，[中心, 半徑, 平台高, 朝海方向]。西守溪口、中守港灣、東守魚市。 */
export const BASTIONS = [{ id: 'west', x: -83, z: 87, r: 6.4, y: 1.35, face: Math.PI * .72 }, { id: 'mid', x: 64.5, z: 81.5, r: 7.2, y: .42, face: Math.PI * .36 }, { id: 'east', x: 135, z: 85.5, r: 6.2, y: 2.35, face: Math.PI * .5 }];
const CLIFF_PADS = [[-141, 109.8, 4.4, 4.2, 0, 5, 24.3], [-89.4, 106.2, 3.6, 3, 0, 4, 14.45], [-153, 103.6, 5.2, 3.4, 0, 3, 22.3],
  [40, -79.6, 22.8, 12.6, 0, 7, -.18], [-39, -81.5, 11, 12.4, 0, 5, -.18]]; // 觀景台與燈塔院地；沃爾普塔馬場、聖堂院地
const PADS = [[SALT.x, SALT.z, SALT.hw + 2, SALT.hd + 2, SALT.ry, 7, SALT.y], [QUAY.x, QUAY.z, QUAY.hw, QUAY.hd, 0, 3.4, QUAY.y], [131, -20, 5.4, 4.6, 0, 9, 4.6],
  ...CLIFF_PADS, ...ESTATE_PADS, [CASTLE.x, CASTLE.z, CASTLE.hw + 1, CASTLE.hd + .6, 0, 4.5, CASTLE.y], ...BASTIONS.filter((b) => b.id !== 'mid').map((b) => [b.x, b.z - 2, 4, 2.5, 0, 5, b.y - .12])];
const boxD = (x, z, p) => { const dx = x - p[0], dz = z - p[1], c = Math.cos(p[4]), s = Math.sin(p[4]); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - p[2]), Math.max(0, Math.abs(dx * s + dz * c) - p[3])); };
// 鞍部兩肩：西肩新起一丘，東肩是既有支脈，路從兩者之間最低處過
const KNOLLS = [[-143, -73, 11, 14], [-139, -50, 5.5, 11], [-104, -140, 4, 13]];
export const TERRACE = { x0: 116, x1: 154, z0: -88, z1: -27, step: 1.6, base: 2.6 };
export const terraceMask = (x, z) => smoothstep(0, 9, Math.min(x - TERRACE.x0, TERRACE.x1 - x, z - TERRACE.z0, TERRACE.z1 - z));
// ── 南灣：木棧道外的白沙灘與港灣，海水真的進到城腳；古堡岬角因此成為隔灣相望的半島 ──
/** 城區鋪面在南側讓出的缺口（白沙灘＋港灣）：缺口內沒有石地，岸線由這條折線決定。 */
export const SHORE_LINE = [[-60, 78.74], [-49, 76.4], [-34.5, 75.6], [-31.5, 66.9], [31.5, 66.9], [34.5, 75.6], [49, 76.4], [60, 78.74]];
export const inCove = (x, z) => { if (z < 66.9 || z > 108 || x < -60 || x > 66) return false; const a = Math.abs(x); return a < 31.5 ? true : z > (a < 34.5 ? lerp(66.9, 75.6, (a - 31.5) / 3) : a < 49 ? lerp(75.6, 76.4, (a - 34.5) / 14.5) : lerp(76.4, 78.74, (a - 49) / 11)); };
/** 離水線的距離（正＝在水裡，公尺）：北岸是緩灘，兩翼貼著石堤，南岸是岬角。 */
export function coveInside(x, z) {
  if (x < -52 || x > 78 || z < 70 || z > 112) return -1e3;
  const a = Math.abs(x), north = a < 30 ? 82.5 - 1.6 * Math.cos(x * .09) : lerp(80.6, 76.6, clamp01((a - 30) / 5)), south = x > 22 ? 118 : 102.8 - 1.5 * Math.sin(x * .16 + 1) + 14 * smoothstep(8, 24, x);
  return Math.min(z - north, south - z, x + 41 - 1.6 * Math.sin(z * .4), 1e3);
}
/** 西溪切穿白崖的沖溝：溝底是溪床，兩側約 45 度草坡，人可以沿溪走到海邊。回傳此點允許的最高高度。 */
export function chineCap(x, z) {
  if (z < 40) return Infinity; const b = brookInfo(x, z); if (b.d > 30) return Infinity;
  const bed = b.y - .55 + .4 * smoothstep(1.1, BROOK_HALF + .4, b.d), bank = lerp(bed, b.y + .5, smoothstep(BROOK_HALF, BROOK_HALF + 2.4, b.d)), wall = Math.max(0, b.d - BROOK_HALF - 3.2);
  return bank + wall * (.55 + .5 * smoothstep(0, 5, wall));
}
/** 在底面 h 上疊加地標整地：丘、梯田、溪溝、整平。 */
export function siteLand(x, z, h) {
  if (x < -88 && z < 10) for (const [kx, kz, kh, kr] of KNOLLS) { const d2 = ((x - kx) ** 2 + (z - kz) ** 2) / (kr * kr); if (d2 < 6) h += kh * Math.exp(-d2) * (.88 + .12 * Math.sin(x * .5 + z * .37)); }
  const tm = terraceMask(x, z);
  if (tm > 0 && h > TERRACE.base) { // 梯田：坡面切成 1.6m 一階，階緣由石牆收邊
    const q = (h - TERRACE.base) / TERRACE.step, n = Math.floor(q);
    h = lerp(h, TERRACE.base + (n + smoothstep(.6, 1, q - n)) * TERRACE.step, tm * .85);
  }
  const b = brookInfo(x, z);
  if (b.d < 13) { // 溪溝：越靠近溪心越低，谷坡緩、溪床淺
    const bed = b.y - .55 + .4 * smoothstep(1.1, BROOK_HALF + .4, b.d), bank = lerp(bed, b.y + .5, smoothstep(BROOK_HALF, BROOK_HALF + 2.4, b.d));
    h = lerp(Math.min(h, bank), h, smoothstep(BROOK_HALF + 2.2, 13, b.d));
  }
  if (z > 64 && z < 112 && x > -56 && x < 80) {
    const w = coveInside(x, z);
    if (z > 66 && Math.abs(x) < 33 && w < 0 && z < 90) h = lerp(.02, -.38, clamp01((z - 67) / 14.5)); // 白沙灘：由棧道緩降到水線
    if (w > -1.5) h = lerp(h, Math.min(h, -.42 - 3.4 * smoothstep(0, 9, w)), smoothstep(-1.5, 1.2, w));
  }
  h = Math.min(cliffLand(x, z, h), chineCap(x, z)); // 白崖：崖頂草原／陡面／碎石灘；西溪沖溝切穿崖體入海。之後由整地墊（砲台、鹽田）壓平
  h = megaLand(x, z, h);
  for (const p of PADS) { const d = boxD(x, z, p); if (d < p[5]) h = lerp(p[6], h, smoothstep(0, p[5], d)); }
  if (x > -104 && x < -91 && Math.abs(z - CLIFF_STAIR.z) < 4.4) { const S = CLIFF_STAIR, t = clamp01((x - S.x0) / (S.x1 - S.x0)); h = Math.min(h, lerp(S.y0, S.y1, t) - .25 + Math.max(0, Math.abs(z - S.z) - 2.6) * 2); } // 東觀景台石階嵌進溝壁
  return h;
}
/** 主城圓區外新增的可走範圍（道路兩側 6m 由 eastRoadInfo 另計）。 */
export const PIER_HALF = 1.7;
export const pierDeckAt = (x, z) => (Math.abs(x - QUAY.x) < PIER_HALF && z > QUAY.z + 2 && z < QUAY.pierZ ? QUAY.y + .12 : null);
/** 白崖崖頂的兩座觀景台：[x, z, 半徑, 台面高]。 */
export const CLIFF_DECKS = [{ id: 'headland', x: -141, z: 111, r: 4.2, y: 24.45 }, { id: 'east', x: -89, z: 106.5, r: 3.4, y: 14.6 }];
export const CLIFF_STAIR = { x0: -99.8, x1: -92.3, z: 106.2, half: 1.15, y0: 7.6, y1: 14.6 }; // 沖溝側壁上東觀景台的石階
export const CLIFF_BRIDGE = { x: -108.8, z: 57, hw: 5.2, half: 1.3, y: .18 }; // 崖頂步道跨西溪的平橋
/** 海岸架高的踏面：石拱橋、港口棧橋、三座砲台。 */
export const BRIDGE = { x: 8, z0: 78.5, z1: 105.8, half: 1.7 }, HARBOUR_PIER = { x: -16, z0: 65.4, z1: 96, half: 2.4, y: .55 };
export function coastDeckAt(x, z) {
  if (Math.abs(x) < 80 && z > -96 && z < 30) return leisureDeckAt(x, z);
  if (Math.abs(x - BRIDGE.x) < BRIDGE.half && z > BRIDGE.z0 && z < BRIDGE.z1) { const t = (z - BRIDGE.z0) / (BRIDGE.z1 - BRIDGE.z0); return lerp(-.1, 1.62, t) + 1.7 * Math.sin(Math.PI * t); }
  if (Math.abs(x - HARBOUR_PIER.x) < HARBOUR_PIER.half && z > HARBOUR_PIER.z0 && z < HARBOUR_PIER.z1) return HARBOUR_PIER.y;
  for (const b of BASTIONS) if (Math.hypot(x - b.x, z - b.z) < b.r) return b.y;
  for (const b of CLIFF_DECKS) if (Math.hypot(x - b.x, z - b.z) < b.r) return b.y;
  { const S = CLIFF_STAIR; if (x > S.x0 && x < S.x1 && Math.abs(z - S.z) < S.half) return lerp(S.y0, S.y1, (x - S.x0) / (S.x1 - S.x0)); }
  if (Math.abs(x - CLIFF_BRIDGE.x) < CLIFF_BRIDGE.hw && Math.abs(z - CLIFF_BRIDGE.z) < CLIFF_BRIDGE.half) return CLIFF_BRIDGE.y;
  return null;
}
export function inSiteWalkable(x, z) {
  return coastDeckAt(x, z) !== null || onCliffTop(x, z) || boxD(x, z, [CASTLE.x, CASTLE.z, 0, 0, 0]) < 21 || boxD(x, z, PADS[0]) < 3 || boxD(x, z, PADS[1]) < .4 || pierDeckAt(x, z) !== null
    || Math.hypot(x + 120, z + 40) < 15 || Math.hypot(x + 86, z + 132) < 19 || Math.hypot(x + 60, z + 150) < 15;
}

/** 隨機散佈的樹石要讓開的地方：鹽田、魚市、溪床、獸骨、岩柱。 */
export const siteClear = (x, z) => !inMega(x, z, 3) && !inCove(x, z) && ESTATE_PADS.every((p) => boxD(x, z, [p[0], p[1], p[2] + 1, p[3] + 8, 0]) > 2) && !(Math.abs(x - CASTLE.x) < 17 && Math.abs(z - CASTLE.z) < 13) && BASTIONS.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + 2) && boxD(x, z, PADS[0]) > 4 && boxD(x, z, PADS[1]) > 2 && brookInfo(x, z).d > 3 && !(Math.abs(x + 120) < 9 && z > -64 && z < -14) && !BOULDERS.some((b) => Math.hypot(x - b[0], z - b[1]) < 3.4 * b[2]);

// ── 擺放資料（畫面與碰撞共用）──
export const BOULDERS = [ // [x, z, 尺度, 是否會搖]
  [-97, -126, 1.15, 1], [-80, -127, 1.35, 1], [-98, -137, .95, 0], [-82.5, -134, .8, 1], [-92, -143, 1.25, 1], [-74, -135, 1.05, 0],
  [-101, -131, .7, 0], [-76, -122.5, .85, 1], [-86, -149, .9, 0], [-72, -128.5, .75, 1], [-96, -118.5, .8, 0], [-103, -142, 1.1, 1]];
export const SKULL = { x: -116.7, z: -24.5, r: 3 };
export const RIBS = Array.from({ length: 8 }, (_, i) => { const t = i / 7, z = -30 - i * 3.3; return { x: -119.6 - 1.7 * Math.sin(t * 2.2), z, r: 5.6 * (1 - .42 * t * t) * (.9 + .1 * Math.sin(t * 3.1)), t }; });
export const PAVILION = { x: 131, z: -20.4, y: 4.6 };
export const MARKET_STALLS = [-9.6, -5.2, 4.6, 9].map((dx, i) => ({ x: QUAY.x + dx, z: QUAY.z - .6 + (i % 2) * .5, ry: Math.PI }));
export const SITE_COLLIDERS = [
  ...BOULDERS.map(([x, z, s]) => ({ x, z, r: 1.55 * s })), { ...SKULL, r: 2.7 },
  ...RIBS.flatMap((b) => [-1, 1].map((s) => ({ x: b.x + s * b.r, z: b.z, r: .5 }))),
  ...[-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: PAVILION.x + a * 3.1, z: PAVILION.z + b * 2.4, r: .4 }))),
  ...MARKET_STALLS.map((s) => ({ x: s.x, z: s.z, hw: 1.7, hd: .9, ry: s.ry })),
];

/** 樓層邊緣：海到此為止，外側是鋼鐵護欄與雲海。 */
export const FLOOR_RIM = { x: 8, z: -167, r: 490 };
/** 走廊梯田的石牆與橄欖：沿等高線掃描，牆落在階緣、樹種在牆後平台。 */
export function terraceRows(heightAt, keepOut) {
  const walls = [], olives = [], T = TERRACE;
  for (let k = 0; k < 9; k++) for (const side of [-1, 1]) { // 山脊兩側各掃一次
    const level = T.base + (k + .8) * T.step; let prev = null;
    for (let z = T.z0 + 5; z <= T.z1 - 4; z += 2.4) {
      let hit = null;
      for (let x = side > 0 ? T.x1 : T.x0; side > 0 ? x > T.x0 : x < T.x1; x -= side * .8) if (heightAt(x, z) > level) { hit = x; break; }
      if (hit === null || terraceMask(hit, z) < .5 || keepOut(hit, z)) { prev = null; continue; }
      if (prev && Math.abs(prev[0] - hit) < 4.5) walls.push({ x: (prev[0] + hit) / 2, z: (prev[1] + z) / 2, y: T.base + (k + 1) * T.step, ry: -Math.atan2(z - prev[1], hit - prev[0]), w: Math.hypot(z - prev[1], hit - prev[0]) + .25 });
      if (Math.round(z / 2.4) % 2 === 0 && !keepOut(hit - side * 1.9, z)) olives.push({ x: hit - side * 1.9, z });
      prev = [hit, z];
    }
  }
  return { walls, olives };
}
