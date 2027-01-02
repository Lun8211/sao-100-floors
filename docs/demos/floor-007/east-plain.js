// east-plain.js — 東部平原：海岸線、河流、萊克西奧台地、三條道路（世界座標，x 東、z 南，公尺）。
// 地貌邏輯由北往南：山前沖積平原以約 3% 緩降入海；河從北面水口出山，沿平原最低處南流，
// 水位只降不升，在南岸入海；城建在高於河岸的台地上，路在窄處過橋。純函式、無 Three 依賴。
import { curveRoad } from './road-curve.js';
import { SITE_ROADS, brookInfo } from './map-sites.js'; // 商隊大道、北路、逆風之路、西段與巨岩小徑

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export const SEA_Y = -0.38;                    // 全層同一海面（與 terrain.js seaLevelM 同值）
export const PLAIN = { grade: 0.029, beachM: 15, x0: 96, x1: 456, z0: -340, z1: 206 };
export const LECTIO_CORE = { x: 255, z: -150, r: 52, blend: 66, y: 9, name: 'Lectio', name_zh: '萊克西奧' };

// 海岸線 z＝f(x)：西南低岸 → 主城南灘 → 河口小灣 → 山城岬角 → 東港灣
const COAST = [[-460, 300], [-290, 285], [-225, 250], [-190, 110], [-140, 78], [0, 66], [120, 70], [150, 84], [172, 92],
  [205, 118], [228, 158], [262, 166], [312, 158], [336, 124], [352, 104], [400, 96], [460, 112]];
export function coastZ(x) {
  let i = 0; while (i < COAST.length - 2 && x > COAST[i + 1][0]) i++;
  const [ax, az] = COAST[i], [bx, bz] = COAST[i + 1];
  return lerp(az, bz, smoothstep(ax, bx, x));
}
/** 離岸距離（公尺，陸側為正）。近岸處除以岸線斜率，斜岸的灘坡才不會被拉成崖。 */
export function shoreDistance(x, z) {
  const c = coastZ(x), s = (coastZ(x + 4) - coastZ(x - 4)) / 8;
  const d = c - z;
  return d * lerp(1 / Math.sqrt(1 + s * s), 1, smoothstep(0, 80, d));
}
// 未切河、未修路的平原面
function rawPlain(x, z) {
  const d = shoreDistance(x, z);
  if (d < 0) return SEA_Y + Math.max(-9, d * 0.085);
  const rise = smoothstep(105, 175, x); // 西半部維持低平（遠景物件以 y≈0 為基準）
  const roll = rise * (Math.sin(x * .031 + z * .017) * .34 + Math.sin(x * .013 - z * .027 + 2) * .42) * smoothstep(20, 70, d);
  return SEA_Y + Math.min(d * 0.06, lerp(0.2, 0.9, rise)) + rise * Math.max(0, d - PLAIN.beachM) * PLAIN.grade + roll;
}

// 折線最近點查詢：線段先分到 16m 格，查詢只看附近幾段。超過 REACH 一律視為很遠。
const CELL = 16, REACH = 24;
function lineIndex(line) {
  const cells = new Map();
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    for (let cx = Math.floor((Math.min(ax, bx) - REACH) / CELL); cx <= Math.floor((Math.max(ax, bx) + REACH) / CELL); cx++)
      for (let cz = Math.floor((Math.min(az, bz) - REACH) / CELL); cz <= Math.floor((Math.max(az, bz) + REACH) / CELL); cz++) {
        const k = cx * 4096 + cz; const list = cells.get(k); if (list) list.push(i); else cells.set(k, [i]);
      }
  }
  return (x, z) => {
    const list = cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (!list) return FAR;
    let q = Infinity, y = 0;
    for (const i of list) {
      const a = line[i], b = line[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
      const e = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
      if (e < q) { q = e; y = lerp(a[2], b[2], t); }
    }
    return q > REACH * REACH ? FAR : { d: Math.sqrt(q), y };
  };
}
const FAR = { d: 1e9, y: 0 };

// ── 河流 ──
const RIVER_CONTROL = [[212, -352], [203, -304], [214, -258], [196, -216], [181, -172], [183, -132], [180, -93], [188, -54],
  [176, -20], [171, 14], [160, 44], [166, 72], [178, 100], [182, 134]].map(([x, z]) => [x, z, 0]);
export const RIVER = (() => {
  const line = curveRoad(RIVER_CONTROL, { radius: 26, bow: 2.6, step: 4 });
  // 水位＝沿途地面往下切 1.25m，且只降不升；到河口等於海面
  let y = Infinity;
  return line.map(([x, z]) => { y = Math.max(SEA_Y, Math.min(y - 0.002, rawPlain(x, z) - 1.25)); return [x, z, y]; });
})();
export const RIVER_HALF = 5.2; // 水面半寬
export const riverInfo = lineIndex(RIVER);

// ── 道路（[x, z, 路面 y]）──
// 平原路：主城東北口 → 驛站路口 → 過河 → 萊克西奧西門。前四點沿用原之字路（驛站支路接在上面）。
export const LECTIO_ROAD_CONTROL = [[74, -54, 0], [94, -82, 2.4], [112, -66, 4.2], [136, -90, 6], [154, -76, 6.6],
  [174, -96, 6.9], [193, -94, 7.1], [202, -116, 7.8], [198, -141, 8.8], [210, -150, 9]];
// 縱貫路：萊克西奧南門 → 山城西麓 → 濱海路口
export const SOUTH_ROAD_CONTROL = [[255, -102, 9], [249, -78, 7.9], [228, -54, 6.4], [212, -20, 5], [206, 18, 3.9], [200, 48, 3.1], [205, 75, 2.8]];
// 濱海路：主城東南岬角 → 過河口橋 → 濱海路口（再往上接山城）
export const COAST_ROAD_CONTROL = [[77, 55, -0.1], [90, 73, 1.2], [104, 83, 2.2], [126, 80, 2.3], [146, 73, 2.3], [170, 70, 2.5], [188, 69, 2.6], [205, 75, 2.8]];
// 全層道路同一張表：先東部三條，再接地標道路（西側兩條也在內，名稱沿用）
export const EAST_ROADS = [
  { id: 'lectio', name_zh: '平原路', width: 5.2, blend: 11, pts: curveRoad(LECTIO_ROAD_CONTROL) },
  { id: 'south', name_zh: '縱貫路', width: 5.2, blend: 12, pts: curveRoad(SOUTH_ROAD_CONTROL) },
  { id: 'coast', name_zh: '濱海路', width: 5.2, blend: 17, pts: curveRoad(COAST_ROAD_CONTROL, { radius: 14 }) },
  ...SITE_ROADS.map((r) => ({ ...r, pts: curveRoad(r.control, { radius: 14, bow: 1.8 }) })),
];
EAST_ROADS.forEach((r) => { r.near = lineIndex(r.pts); });
export const ROAD_FLAT = 3.4;
/** 最近的東部道路：d 距離、y 路面高、blend 漸變外緣、w 壓平權重。 */
export function eastRoadInfo(x, z) {
  let best = { d: 1e9, y: 0, blend: 11, width: 5.2, w: 0 };
  for (const r of EAST_ROADS) {
    const i = r.near(x, z);
    if (i.d < best.d) best = { d: i.d, y: i.y, blend: r.blend, width: r.width, w: 0 };
  }
  best.w = 1 - smoothstep(ROAD_FLAT, best.blend, best.d);
  return best;
}
/** 橋：道路跨過河槽的範圍。橋下地面仍是河床，橋面另算一層。 */
export const BRIDGE_CLEAR = 10.5;
export const bridgeDeckAt = (x, z) => {
  const r = eastRoadInfo(x, z);
  if (r.d > r.width / 2 + .3) return null;
  return riverInfo(x, z).d < BRIDGE_CLEAR + 1.5 ? r.y : null;
};

/** 平原高度：含萊克西奧台地，未含河、路。山城山腳以此為底。 */
export function plainHeightAt(x, z) {
  const h = rawPlain(x, z), d = Math.hypot(x - LECTIO_CORE.x, z - LECTIO_CORE.z);
  return d < LECTIO_CORE.blend ? lerp(h, LECTIO_CORE.y, 1 - smoothstep(LECTIO_CORE.r, LECTIO_CORE.blend, d)) : h;
}
/** 在任意底面 h 上切出河槽：河床、緩坡岸、河漫灘。 */
export function carveRiver(x, z, h) {
  const r = riverInfo(x, z);
  if (r.d > 22) return h;
  const mouth = smoothstep(-6, 14, shoreDistance(x, z)); // 出海後河槽併入海床
  const bed = r.y - 1.05 + 0.6 * smoothstep(1.5, RIVER_HALF, r.d);
  const bank = lerp(bed, r.y + .55, smoothstep(RIVER_HALF - 1.2, RIVER_HALF + 3.2, r.d)); // 水線 → 河漫灘
  const w = 1 - smoothstep(RIVER_HALF + 3.2, 20, r.d);
  return lerp(h, Math.min(h, lerp(h, bank, w)), mouth);
}
/** 路基：把底面壓到路面高；跨河處讓開河槽。 */
export function gradeRoads(x, z, h) {
  const r = eastRoadInfo(x, z);
  if (r.w <= 0) return h;
  const b = x < -88 ? brookInfo(x, z).d : 1e9; // 西溪：路堤只在涵洞上方壓過溪溝，其餘讓溪床通過
  const w = b < 7 ? r.w * Math.max(1 - smoothstep(2.5, 4.4, r.d), smoothstep(3.2, 7, b)) : r.w;
  return lerp(h, r.y, w * smoothstep(BRIDGE_CLEAR - 3.5, BRIDGE_CLEAR, riverInfo(x, z).d));
}
