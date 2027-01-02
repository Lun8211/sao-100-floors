// second-city.js — 港區山城 Harbour Hill（東南岬角，世界中心 300,60；內部沿用區域座標 255,-205）：山體起伏＋海岸灣岬＋嵌進山坡的要塞城鎮，40 棟石屋（外觀在 hill-fortress.js）
// 依 f007_map_v6_3：萊克西奧是東部平原的圓形都城（lectio-plain.js），本城是它的外港。核心功能：入城廣場、旅店、市集、港口勞務。
// 核心功能：城門、旅店、市集、鍛造廠、稜堡、港口勞務。沿盤山路步行可達，渡船直達碼頭。
// 高度分層（總高差 48m）：港區 y3.5 → 住宅嵌坡台面 y11.5/19.5/27.5/35.5/43.5/51.5（每階 8m）→ 瞭望塔基座 y55（塔頂最高）。
// 2026-12-20 山城化：等高線台面只是嵌坡的切台，台面之間是陡坡/高擋土牆；台面外山體有山脊與沖溝起伏、
// 北側背山隆起、東西側翼抬升，海岸線以灣岬調制橢圓收邊（海灣＋岬角＋海崖），不是平地擺台地。
// 房屋沿等高線弧錯落（不排格）、大小高低變化、鉛皮圓頂/板岩坡頂/垛口平頂混、基礎裙牆向下嵌坡。
// 全部 InstancedMesh／合併幾何；碰撞為座標式 OBB（index 讀 CITY2_COLLIDERS）。
// 不改賭場／抗火／Boss 數值。

import { curveRoad } from './road-curve.js';
import { plainHeightAt, SEA_Y } from './east-plain.js';
import { addGroundDetail } from './ground-detail.js';
import { masonryMaterial } from './style-kit.js';
import { inMega } from './mega-data.js';
import { KEEP, keepDecks, keepBlocks } from './hill-keep.js'; // 主堡登頂石階
import { FORGE, HARBOUR_BASTION, bastionDeck, planGate, fortColliders, buildFortress } from './hill-fortress.js'; // 要塞外觀：石屋、主堡、城門、稜堡、鍛造廠

// 本檔所有座標都是「山城區域座標」（中心 255,-205，沿用原數值）；世界座標＝區域座標＋HILL_TOWN。
// 世界座標的入口集中在檔尾（hill*／HILL_*），其他模組只用那一組。
export const HILL_TOWN = { dx: 45, dz: 265, name: 'Harbour Hill', name_zh: '港區山城' }; // 山城中心落在世界 (300, 60)

export const LECTIO = { name: 'Lectio', name_zh: '萊克西奧', role_zh: '原作主城' };
export const SECOND_CITY = { center: [255, -205], rx: 92, rz: 76 }; // 內部代號（檔名/識別字沿用，玩家可見名稱為「港區山城 / Harbour Hill」）
export const CITY2_PORTAL = { x: 262, z: -148, landing: [252, -140] }; // 山城傳送門（港區入口廣場東側）
export const MAIN_PORT = { x: -16, z: 74, boat: [-21.4, 88], landing: [-10, 62] };   // 主城南岸港口（出生棧道西側）
export const CITY2_PORT = { x: 308, z: -150, boat: [331, -128], landing: [302, -154] }; // 山城港（東南沿岸）；船靠棧橋南側
export const MAIN_PORTAL = { x: 6.5, z: 58, landing: [-3.5, 58] };     // 主城傳送門（出生點東側，不擋出生朝向）

// 盤山之字路（switchback）：主城外環 NE → 傳送門廣場 → 住宅坡地 → 瞭望塔，[x, z, 路面 y]；
// 不走直線陡坡、也不走折線尖角：折返彎是連續圓弧髮夾彎，路段本身帶緩彎，
// 全程曲線；轉彎不做平台，燈籠/路牌只作彎道標示，建模避開路徑或作擋土/護欄。
export const CITY2_PORTAL_Y = 14; // 傳送門高台（港區上方第一切台）
// 控制點（之字骨架）：主城外環 NE → 傳送門廣場之字切過山環（舊直線段被
// 山體埋住、且穿過東北遠景聚落屋群），再之字折返上山至瞭望塔
// （舊段坡度達 28.8% 陡坡，拉長折返腿降至 <13%）。
export const CITY2_ROAD_CONTROL = [ // 濱海公路上山段：平原路口（世界 205,75）繞山城南麓臨海而上，到傳送門高台
  [160, -190, 2.8], [167, -153, 5.6], [190, -122, 8.6], [220, -112, 11.2], [240, -124, 13.2], [248, -142, 14],
];
// 上段（傳送門廣場 → 瞭望塔）平行腿 serpentine：腿與腿平行、間距 13.5m，
// 折返是半徑 6.75m 半圓髮夾彎（不抄近路，弧長完整保留，坡度才壓得住）；
// 對角 V 形折返圓弧化會抄掉四成路長、弧段坡度衝上 28%，故不用。
const CITY2_ROAD_UPPER = { xWest: 196, xEast: 242, zFirst: -155.5, zStep: 13.5, legs: 5 };
// 折線骨架 → 連續曲線路心：每個折返點以圓弧（fillet）取代尖角，半徑盡量
// 取大（受相鄰腿長限制）；腿段中段以 sin² 緩彎側偏，兩端切線連續，
// 路面/切山/淨空/BFS 全部讀同一條密取樣曲線，不再有筆直長段。
export { curveRoad } from './road-curve.js'; // 實作移到獨立檔，平原與山城共用、避免循環載入
// 上段 serpentine 路心：入口斜腿 → 半圓髮夾彎＋帶緩彎的平行腿交替 → 出口斜腿；
// y 按全段弧長均分（傳送門 14 → 瞭望塔 54），坡度全程一致、不在彎上陡升。
function upperRoad() {
  const { xWest, xEast, zFirst, zStep, legs } = CITY2_ROAD_UPPER;
  const r = zStep / 2, pts = [];
  const push = (x, z) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) > .4) pts.push([x, z, 0]);
  };
  const leg = (ax, az, bx, bz, side) => { // 帶 sin² 緩彎的腿段，兩端切線連續
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.round(len / 3.2)), bowAmp = Math.min(2.4, len * .06);
    for (let k = 0; k <= n; k++) {
      const t = k / n, off = bowAmp * side * Math.sin(Math.PI * t) ** 2;
      push(ax + dx * t - dz / len * off, az + dz * t + dx / len * off);
    }
  };
  const hairpin = (cx, cz, west) => { // 半圓髮夾彎：由南腿切點繞外側到北腿切點
    const m = 8;
    for (let k = 0; k <= m; k++) {
      const ang = Math.PI / 2 + (west ? 1 : -1) * Math.PI * k / m;
      push(cx + Math.cos(ang) * r, cz + Math.sin(ang) * r);
    }
  };
  leg(248, -142, xWest, zFirst, -1); // 入口斜腿（傳送門廣場西出）
  for (let i = 0; i < legs; i++) {
    const zLeg = zFirst - zStep * (i + 1), east = i % 2 === 0;
    hairpin(east ? xWest : xEast, zLeg + r, east);
    leg(east ? xWest : xEast, zLeg, east ? xEast : xWest, zLeg, i % 2 ? 1 : -1);
  }
  leg(xEast, zFirst - zStep * legs, 255, -250, 1); // 出口斜腿至瞭望塔
  let total = 0;
  const cum = pts.map((p, i) => (total += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  pts.forEach((p, i) => { p[2] = CITY2_PORTAL_Y + (54 - CITY2_PORTAL_Y) * cum[i] / total; });
  return pts;
}
// 接點平滑：傳送門廣場轉向與出口斜腿接點以二次 Bezier 圓弧化，不留尖角
function smoothJunction(pts, idx, trim) {
  const at = (dir) => {
    let d = 0;
    for (let i = idx; dir > 0 ? i < pts.length - 1 : i > 0; i += dir) {
      const seg = Math.hypot(pts[i + dir][0] - pts[i][0], pts[i + dir][1] - pts[i][1]);
      if (d + seg >= trim) {
        const t = (trim - d) / seg;
        return { i: dir > 0 ? i : i + dir, p: [0, 1, 2].map((k) => pts[i][k] + (pts[i + dir][k] - pts[i][k]) * t) };
      }
      d += seg;
    }
    return { i: dir > 0 ? pts.length - 1 : 0, p: pts[dir > 0 ? pts.length - 1 : 0] };
  };
  const A = at(-1), C = at(1), B = pts[idx], arc = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, u = 1 - t;
    arc.push([0, 1, 2].map((j) => u * u * A.p[j] + 2 * u * t * B[j] + t * t * C.p[j]));
  }
  return [...pts.slice(0, A.i + 1), ...arc, ...pts.slice(C.i + 1)];
}
const _lowerRoad = curveRoad(CITY2_ROAD_CONTROL);
let _road = [..._lowerRoad, ...upperRoad().slice(1)];
_road = smoothJunction(_road, _lowerRoad.length - 1, 13);
_road = smoothJunction(_road,
  _road.reduce((bi, p, i) => Math.hypot(p[0] - 242, p[1] + 223) < Math.hypot(_road[bi][0] - 242, _road[bi][1] + 223) ? i : bi, 0), 12);
export const CITY2_ROAD = _road;
// 折返彎頂：只放彎道燈籠/路牌作標示，不做平台建模
export const CITY2_ROAD_BENDS = [
  ...CITY2_ROAD_CONTROL.slice(1, -1).map(([x, z, y]) => ({ x, z, y })),
  ...Array.from({ length: CITY2_ROAD_UPPER.legs }, (_, i) => {
    const east = i % 2 === 0, { xWest, xEast, zFirst, zStep } = CITY2_ROAD_UPPER;
    const x = (east ? xWest : xEast) + (east ? -1 : 1) * zStep / 2;
    const z = zFirst - zStep * (i + .5);
    return { x, z, y: CITY2_ROAD.reduce((best, p) =>
      Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? p : best)[2] };
  }),
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
// 確定性種子 RNG（同 seed 同城，新增內容不漂移既有排布的原則沿用）
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// d＝到最近路心的距離；y＝路面高，依距離加權平均。只取「最近那一段」的話，兩段平行山路
// 正中間會瞬間換邊，路高差 6m 就成了一道斷層；加權後在中線附近連續過渡，貼近路心時等於該段路高。
export function city2RoadInfo(x, z) {
  let d2 = Infinity, sw = 0, sy = 0;
  for (let i = 0; i < CITY2_ROAD.length - 1; i++) {
    const [ax, az, ay] = CITY2_ROAD[i], [bx, bz, by] = CITY2_ROAD[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const q = (x - (ax + dx * t)) ** 2 + (z - (az + dz * t)) ** 2;
    const w = 1 / (q + .01) ** 4;
    sw += w; sy += w * lerp(ay, by, t);
    if (q < d2) d2 = q;
  }
  return { d: Math.sqrt(d2), y: sy / sw };
}

// ── 梯田等高線 ──────────────────────────────────────────────────────────────
// 等高線座標 t = -z + curve(x)：curve 讓台地邊緣呈海灣弧形，房屋/擋土牆/巷道共用同一函式。
export const CITY2_CURVE = (x) => 14 * Math.sin((x - 255) / 48) + 6 * Math.sin((x - 255) / 23 + 1.3);
const curveDeriv = (x) => (14 / 48) * Math.cos((x - 255) / 48) + (6 / 23) * Math.cos((x - 255) / 23 + 1.3);
const contourT = (x, z) => -z + CITY2_CURVE(x);
const contourZ = (x, t) => CITY2_CURVE(x) - t;
// 台面（t 中心→高度）與擋土牆邊界（t→下層高度）：台面平坦、邊界 4m 內陡升 3.5m
export const CITY2_TERRACE_STEP = 8; // 每階高差 8m，港區→上城總高差 48m
export const CITY2_TERRACES = [
  { t: 150, y: 3.5, tier: 'harbour' }, { t: 166, y: 11.5, tier: 'residential' },
  { t: 182, y: 19.5, tier: 'residential' }, { t: 198, y: 27.5, tier: 'residential' },
  { t: 214, y: 35.5, tier: 'residential' }, { t: 230, y: 43.5, tier: 'upper' },
  { t: 244, y: 51.5, tier: 'upper' },
];
const RISERS = [158, 174, 190, 206, 222, 237]; // 擋土牆/陡坡等高線 t
function terraceLevel(t) {
  let h = 3.5;
  for (const b of RISERS) h += CITY2_TERRACE_STEP * smoothstep(b - 2.2, b + 2.2, t);
  return h;
}
export const CITY2_LANE_TS = [154.8, 170.8, 186.8, 202.8, 218.8, 234.8]; // 等高線巷（嵌坡切台邊緣步道）
// 山體起伏：沿坡向的山脊/沖溝（相位隨 t 扭轉，脊線不直）、北側背山、東西側翼。
// 只作用在切台之外；房屋/巷道/市集切台由 padTarget 壓平，城市是嵌進山坡而非山坡遷就城市。
function mountainRelief(x, z) {
  const t = contourT(x, z);
  const inland = clamp01((t - 140) / 100);
  const ridge = Math.sin((x - 255) / 17 + Math.sin(t / 38) * 1.15) * .62
    + Math.sin((x - 255) / 7.3 - t / 55 + 1.2) * .38;
  const gully = -Math.pow(Math.max(0, Math.sin((x - 255) / 27 + 2.1 + Math.sin(t / 60))), 3) * 3.2 * inland;
  const backMountain = smoothstep(242, 268, t) * 13 - smoothstep(272, 294, t) * 9;
  const flanks = Math.pow(Math.abs(x - 255) / 88, 2) * 11 * inland;
  return ridge * (1.4 + inland * 6.4) + gully + backMountain + flanks;
}
const ellipseE = (x, z) => Math.hypot((x - SECOND_CITY.center[0]) / SECOND_CITY.rx, (z - SECOND_CITY.center[1]) / SECOND_CITY.rz);

// 放射階梯巷 x 位置（天階 254 另計）：房屋與擋土牆在巷口留缺口
const ALLEY_X = [238, 270, 296];
const nearAlley = (x, z, pad = 0) =>
  (z < -146 && z > -238 && ALLEY_X.some((ax) => Math.abs(x - ax) < 3.4 + pad)) ||
  (z < -148 && z > -216 && Math.abs(x - 254) < 3.6 + pad);

// ── 40 棟建築：沿等高線弧錯落 ──────────────────────────────────────────────
// 每台面沿弧取位、間距不均、留巷口；大小/高低/屋頂型式逐棟變化，朝向沿等高線法線（面海）。
export const CITY2_STALLS = Array.from({ length: 8 }, (_, i) => {
  const x = 276 + i * 4.4;
  return { x, z: contourZ(x, 170.8), y: 11.5 }; // 市集街：第一住宅台面等高線巷（俯瞰港區）
});
function buildBuildingList() {
  const rng = mulberry(20261220);
  const plan = [ // [台面索引, 棟數, x 範圍]
    [0, 2, 212, 284], [1, 6, 200, 328], [2, 9, 190, 336], [3, 9, 198, 334],
    [4, 8, 200, 332], [5, 4, 224, 308], [6, 2, 228, 284], // 之字路切台面，住宅台面 x 範圍放寬補滿
  ];
  const roofCycle = ['flat', 'flat', 'hip', 'flat', 'flat', 'hip', 'flat', 'dome']; // 平頂為主、橙坡頂次之、藍圓頂地標配給 1/8
  const list = [];
  let ri = Math.floor(rng() * roofCycle.length);
  for (const [ti, count, x0, x1] of plan) {
    const { t, y, tier } = CITY2_TERRACES[ti];
    const cands = [];
    for (let x = x0; x <= x1; x += 1.5) {
      const w = tier === 'harbour' ? 5.6 + rng() * 2.2 : 5.8 + rng() * 4.4;
      const d = 5 + rng() * 2.6, z = contourZ(x, t) + (rng() - .5) * 2.2;
      if (ellipseE(x, z) > .95) continue;
      if (city2RoadInfo(x, z).d < Math.hypot(w, d) / 2 + 1.65) continue;
      if (Math.hypot(x - 248, z + 142) < 13.5) continue;
      if (Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z) < 11) continue;
      if (Math.hypot(x - CITY2_PORT.landing[0], z - CITY2_PORT.landing[1]) < 9.5) continue;
      if (Math.hypot(x - 255, z + 254) < 13) continue;
      if (CITY2_STALLS.some((s2) => Math.hypot(x - s2.x, z - s2.z) < 4.6)) continue;
      if (nearAlley(x, z, w / 2 - 2.2)) continue;
      cands.push({ x, z, w, d, score: rng() - Math.abs(x - 262) / 230 }); // 密度中心密、邊緣疏
    }
    if (cands.length < count * 3) for (let x = x0; x <= x1; x += 1.5) { // 放寬池：小屋補滿
      const w = 5.2 + rng() * 1.6, d = 4.8 + rng() * 1.6, z = contourZ(x, t) + (rng() - .5) * 2.2;
      if (ellipseE(x, z) > .94) continue;
      if (city2RoadInfo(x, z).d < Math.hypot(w, d) / 2 + 1.7) continue;
      if (Math.hypot(x - 248, z + 142) < 13) continue;
      if (Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z) < 10.5) continue;
      if (Math.hypot(x - CITY2_PORT.landing[0], z - CITY2_PORT.landing[1]) < 9) continue;
      if (nearAlley(x, z, w / 2 - 1.8)) continue;
      cands.push({ x, z, w, d, score: rng() * .5 - Math.abs(x - 262) / 230 });
    }
    cands.sort((a, b) => b.score - a.score);
    const placed = [];
    for (const gap of [10.6, 9.6, 8.8, 8.0, 7.4, 6.9, 6.3, 5.8, 5.2, 4.8]) { // 之字路切台面後補滿 40 棟的放寬階梯
      for (const c of cands) {
        if (placed.length >= count) break;
        if (placed.some((b) => Math.abs(c.x - b.x) < gap)) continue;
        if (list.some((b) => Math.hypot(c.x - b.x, c.z - b.z) < (c.w + b.w) / 2 + 1.2)) continue;
        placed.push(c);
      }
      if (placed.length >= count) break;
    }
    placed.sort((a, b) => a.x - b.x);
    for (const c of placed) {
      const tall = rng() < .18;
      const roof = roofCycle[ri++ % roofCycle.length];
      list.push({
        x: c.x, z: c.z, y, tier, w: c.w, d: c.d, roof,
        h: tier === 'harbour' ? 4.2 + rng() * 2.4 : tall ? 7.6 + rng() * 1.6 : 4.4 + rng() * 3.4,
        ry: -Math.atan(curveDeriv(c.x)) + (rng() - .5) * .09,
        roofH: roof === 'dome' ? 1.5 + rng() * 1.1 : roof === 'hip' ? 1.7 + rng() * 1.2 : .32,
        tint: rng(), shutter: Math.floor(rng() * 4), annex: rng() < .42,
        doorSide: (rng() - .5) * .5,
      });
    }
  }
  return list;
}
const CITY2_LOOKOUT_POS = [255, -254];
export const CITY2_BUILDINGS = buildBuildingList();
export const CITY2_LOOKOUT = { x: 255, z: -254, y: 55, r: 4.2 }; // 基座最高，塔頂約 y72 為全城最高
// ── Lectio 主城核心功能錨點 ──
export const LECTIO_PORTAL_PLAZA = { x: CITY2_PORTAL.x, z: CITY2_PORTAL.z, y: 14 };
export const LECTIO_MARKET = { x: CITY2_STALLS.reduce((a, t) => a + t.x, 0) / CITY2_STALLS.length,
  z: CITY2_STALLS.reduce((a, t) => a + t.z, 0) / CITY2_STALLS.length, y: 11.5 };
export const LECTIO_LABOUR = { x: 296, z: -152, y: 3.5 }; // 港區貨箱旁搬貨勞務點
const _innBuilding = CITY2_BUILDINGS
  .filter((b) => b.y === 11.5 || b.y === 19.5)
  .sort((a, b) => Math.hypot(a.x - CITY2_PORTAL.landing[0], a.z - CITY2_PORTAL.landing[1])
    - Math.hypot(b.x - CITY2_PORTAL.landing[0], b.z - CITY2_PORTAL.landing[1]))[0];
_innBuilding.roof = 'dome'; _innBuilding.h = Math.max(_innBuilding.h, 7.4); // 旅店藍圓頂地標
export const LECTIO_INN = { x: _innBuilding.x, z: _innBuilding.z, y: _innBuilding.y,
  doorX: _innBuilding.x + Math.sin(_innBuilding.ry) * (_innBuilding.d / 2 + 2.2),
  doorZ: _innBuilding.z + Math.cos(_innBuilding.ry) * (_innBuilding.d / 2 + 2.2),
  ry: _innBuilding.ry, building: _innBuilding };
export const CITY2_GATE = planGate(CITY2_ROAD); // 要塞城門：盤山路進城前最平的一段
export const CITY2_COLLIDERS = [...CITY2_BUILDINGS.map((b) => ({ x: b.x, z: b.z, hw: b.w / 2 + .35, hd: b.d / 2 + .35, ry: b.ry })),
  ...CITY2_STALLS.map((t) => ({ x: t.x, z: t.z, hw: 1.5, hd: 1.1, ry: 0 })), ...fortColliders(CITY2_GATE)];
// ── 階梯密鋪（Ticket B）：附屬小量體計畫（純資料）──
// 沿等高線屋群以側附小量體＋前露台＋低院牆加密，前排屋頂銜接後排地基的錯落感；
// 不改 40 棟佈局/碰撞/可走範圍，渲染併入既有 InstancedMesh（零新增 draw call）。
// 側附量體逐棟驗淨空（鄰屋/巷口/盤山路），不合者跳過，不硬塞穿模。
export const CITY2_DENSE_ANNEX = CITY2_BUILDINGS.flatMap((b, i) => {
  const aw = 2.3 + ((i * 37) % 10) / 10 * 1.3, ad = b.d * .72, ah = Math.min(b.h * .62, 4.6);
  for (const side of [i % 2 ? 1 : -1, i % 2 ? -1 : 1]) {
    const ox = side * (b.w / 2 + aw / 2 - .35), oz = ((i * 53) % 10) / 10 - .5;
    const cx = b.x + ox * Math.cos(b.ry) + oz * Math.sin(b.ry);
    const cz = b.z - ox * Math.sin(b.ry) + oz * Math.cos(b.ry);
    if (nearAlley(cx, cz, aw / 2 - 1.2)) continue;
    if (city2RoadInfo(cx, cz).d < aw / 2 + 2.2) continue;
    if (CITY2_BUILDINGS.some((o, j) => j !== i
      && Math.abs(cx - o.x) < (aw + o.w) / 2 + .7 && Math.abs(cz - o.z) < (ad + o.d) / 2 + .7)) continue;
    return [{ i, ox, oz, w: aw, d: ad, h: ah }];
  }
  return [];
});
// 觀景點（255,-246）石砌護欄：面向山城與海灣（南側）弧段，高 .95m＋壓頂石；
// 中央留 3.6m 開口不擋通道/觸發站位。前景石欄→中景白屋→遠景海灣三層構圖。
export const CITY2_VIEWPOINT_RAIL = Array.from({ length: 15 }, (_, k) => {
  const x = 248.6 + k * .92;
  return { x, z: -242.7 - Math.pow((x - 255) / 7, 2) * 1.1, len: .98, h: .95,
    ry: Math.atan2(2 * (x - 255) * 1.1 / 49, 1) };
}).filter((seg) => Math.abs(seg.x - 255) > 1.8);

// 階梯路線資料先行（與 Three 解耦）：只借資料先行機制，不複製任何 layout 座標/名稱/常數；
// Lectio 座標（255,-205）與階梯建模皆為本層自有（原作道路為貼地色帶，階梯為自加）。
export const CITY2_SEED = 'f007-city2-20261219';
// 城區內部只留 1 條階梯巷：傳送門（262,-148）東側 x=270 巷，距傳送門 8m、
// 貼廣場東緣，段 2 台階面含與廣場同高 y=14 的接點；其餘兩巷＋原天階（x=254，
// 房屋左側長梯）全改坡道——uyu 2026-12-23 指截圖左邊多一條，即原天階。
const alleySegments = (ax, ai) => {
  const segs = [];
  const top = ax === 296 ? 3 : 5; // 東巷只上到第三台面（港區側）
  for (let i = 0; i < top; i++) {
    const a = CITY2_TERRACES[i], b = CITY2_TERRACES[i + 1];
    segs.push({
      id: `alley-${ax}-${i + 1}`, name_zh: `巷${'一二三'[ai]}段${i + 1}`,
      from: [ax, +contourZ(ax, a.t).toFixed(2), a.y], to: [ax, +contourZ(ax, b.t).toFixed(2), b.y],
      width: 2.6,
    });
  }
  return segs;
};
export const CITY2_STAIRS = [
    // 寬3.4=石板寬,東緣268.7切巷道西緣;平台寬對齊width,石板上不掉落。
  {      id: 'portal-stair-link', name_zh: '傳送門連接段', from: [267, -152, 14], to: [267, -161.13, 14], width: 3.4, stepH: 0.2 },
  { id: 'portal-stair-join', name_zh: '傳送門連接段東接', from: [267, -161.13, 14], to: [269.7, -161.13, 14], width: 2.2, stepH: 0.2 },
  ...alleySegments(270, 1).map((s, i) => ({ ...s, name_zh: `傳送門階梯巷段${i + 1}`, stepH: 0.2 })),
];
export const CITY2_RAMPS = [
  { id: 'sky-ramp', name_zh: '天階坡道', from: [254, -154, 11.5], to: [254, -212, 35.5], width: 3.2 },
  ...ALLEY_X.flatMap((ax, ai) => (ax === 270 ? []
    : alleySegments(ax, ai).map((s) => ({ ...s, name_zh: `坡道${s.name_zh}` })))),
];
export function city2LayoutData() {
  return { seed: CITY2_SEED, center: SECOND_CITY.center, road: CITY2_ROAD,
    buildings: CITY2_BUILDINGS.map((b) => [b.x, b.z, b.y, b.tier]),
    stairs: CITY2_STAIRS, ramps: CITY2_RAMPS, stalls: CITY2_STALLS };
}
function city2RouteInfo(routes, x, z, smooth) {
  let best = null, sum = 0, ySum = 0, wMax = 0;
  for (const r of routes) {
    const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d <= r.width / 2 && (!best || d < best.d)) {
      const rawY = lerp(ay, by, t);
      const y = smooth ? rawY : ay + Math.floor((rawY - ay) / r.stepH) * r.stepH; // 坡道平滑／台階面高度（heightAt 對齊）
      best = { d, y, route: r, t };
    }
  }
  return best;
}
export function city2StairInfo(x, z) { return city2RouteInfo(CITY2_STAIRS, x, z, false); }
export function city2RampInfo(x, z) { return city2RouteInfo(CITY2_RAMPS, x, z, true); }
// 走廊近旁查詢（地形漸入用）：回傳 width/2+pad 內最近路線與其路面高，
// 中心線外高度沿段線性外推（端點夾制），供 heightAt 把切坡/填方漸入山體。
function city2RouteNear(x, z, pad) {
  let best = null, sum = 0, ySum = 0, wMax = 0;
  for (const [routes, smooth] of [[CITY2_STAIRS, false], [CITY2_RAMPS, true]]) {
    for (const r of routes) {
      const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
      const dx = bx - ax, dz = bz - az;
      const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d <= r.width / 2 + pad && (!best || d - r.width / 2 < best.d - best.route.width / 2)) {
        const rawY = lerp(ay, by, t);
        best = { d, route: r, y: smooth ? rawY : ay + Math.floor((rawY - ay) / r.stepH) * r.stepH };
      }
    }
  }
  return best;
}
// Lectio 地形 sheet 權重：城區橢圓內為 1，向外漸降至 0。
// 主地形 mesh 範圍內（兩城之間、驛站後方）sheet 依此權重沉到主地形之下，
// 不再以海床面/複製面穿出主地形；城區與東側海岸仍由本 sheet 呈現。
// 面片範圍（區域座標）：只蓋山體與臨海路，平原由 east-plain.js 的面片負責。
export const HILL_PATCH = { x0: 141, x1: 387, z0: -317, z1: -77 };
export function lectioSheetMask(x, z) {
  return 1 - smoothstep(1.0, 1.28, ellipseE(x, z));
}

// 切台壓平目標：房屋台面/等高線巷/市集/風車台。回傳 {y, w} w=壓平權重（邊緣漸入山坡）。
function padTarget(x, z) {
  let best = null, sum = 0, ySum = 0, wMax = 0;
  let solidSum = 0, solidY = 0, solidW = 0; // 只計房屋／港區／風車（prio>=1）：路脊之後重套用
  const add = (y, w, prio, core) => {
    const a = w + prio * 2 * core, wt = w * w * a ** 4;
    sum += wt; ySum += wt * y; wMax = Math.max(wMax, w);
    if (!best || wt > best.wt) best = { y, w, prio, wt };
    if (prio >= 1) { solidSum += wt; solidY += wt * y; solidW = Math.max(solidW, w); }
  };
  const consider = (d, r, y, prio = 0) => {
    if (d > r + 5) return;
    const w = 1 - smoothstep(r, r + 5, d);
    // 加權混合非勝者全拿, core 連續權重漸變：港區盆地曾以 w=1 平手壓過房屋 pad，東側兩棟浮空 16m
    add(y, w, prio, Math.max(0, 1 - d / r));
  };
  consider(Math.hypot(x - 236, z + 240), 6.5, 50, 3); // 風車台（盤山路山脊肩部，優先於鄰屋台面）
  consider(Math.hypot(x - 305, z + 152), 21, 3.5, 1); // 港區盆地：碼頭/貨箱/渡船落點貼水，不被東側山坡埋掉
  consider(Math.hypot(x - FORGE.x - .4, z - FORGE.z - 1.4), 7.6, 3.5, 2); // 鍛造廠院地：整平，砲架與武器架不被草坡埋住
  for (const b of CITY2_BUILDINGS) consider(Math.hypot(x - b.x, z - b.z), Math.max(b.w, b.d) * .72, b.y, 2);
  for (const st of CITY2_STALLS) consider(Math.hypot(x - st.x, z - st.z), 3.2, st.y, 1);
  const t = contourT(x, z);
  for (const lt of CITY2_LANE_TS) {
    const d = Math.abs(t - lt);
    if (d < 7) { // 往城緣漸弱：原本在橢圓 0.98 處硬切，城牆外緣有一圈 1.4m 斷層
      const w = (1 - smoothstep(2.2, 7, d)) * .92 * (1 - smoothstep(.86, .99, ellipseE(x, z)));
      if (w <= 0) continue;
      add(terraceLevel(lt), w, 0, Math.max(0, 1 - d / 7));
    }
  }
  return best ? { y: ySum / sum, w: wMax, prio: best.prio,
    solidY: solidSum > 0 ? solidY / solidSum : 0, solidW, solidShare: solidSum / sum } : null;
}

function baseHeight(x, z) {
  // 海岸山體：等高線切台高度 + 山脊/沖溝/背山/側翼起伏；海岸線灣岬調制，海崖陡收邊入海。
  const theta = Math.atan2((z - SECOND_CITY.center[1]) / SECOND_CITY.rz, (x - SECOND_CITY.center[0]) / SECOND_CITY.rx);
  const coastMod = 1 + .055 * Math.sin(theta * 5 + 1.7) + .035 * Math.sin(theta * 9 - .6);
  const e = ellipseE(x, z) / coastMod;
  // 海岸邊坡放寬（原 0.98–1.13 約 11m 落差 20–35m 成垂直崖牆，截圖整島如切塊）：
  // 東/南 0.96–1.38 約 34m 緩降入海；西/北面朝兩城之間，提早 0.84–1.18
  // 降坡，山體在主地形 mesh 邊界前已落下，不以整面崖牆切斷兩城之間。
  const west = Math.max(0, -Math.cos(theta)), north = Math.max(0, -Math.sin(theta));
  const edge = 1 - smoothstep(lerp(.96, .74, Math.max(west, north * .7)),
    lerp(1.38, 1.22, west), e);
  let mountain = terraceLevel(contourT(x, z)) + mountainRelief(x, z);
  if (mountain > 57) mountain = 57 + (mountain - 57) * .25; // 背山軟上限：瞭望塔（基座55/塔頂72）仍為最高地標
  const pad = edge > 0 ? padTarget(x, z) : null;
  if (pad) mountain = lerp(mountain, pad.y, pad.w);
  // 山腳以外接平原／海床（原為固定 -2.4 的海床：山城四周全是水，陸側只剩一道崖）
  return lerp(plainHeightAt(x + HILL_TOWN.dx, z + HILL_TOWN.dz), mountain, edge);
}

const _secondCityHeightCache = new Map(); export function secondCityHeightAt(x, z) { const _hk = x + ',' + z; const _cached = _secondCityHeightCache.get(_hk); if (_cached !== undefined) return _cached; if (_secondCityHeightCache.size > 8192) _secondCityHeightCache.clear(); // 快取包裝：每幀同座標多次呼叫只算一次（精確座標鍵、值不變、上限清空防無界成長）
  let h = baseHeight(x, z);
  // 盤山路走廊：路基隆起連主城，路面壓平（邊坡陡收，不埋鄰屋）
  const road = city2RoadInfo(x, z);
  if (road.d < 42) {
    // 盤山路沿西側山脊切出：路基是寬山脊而非窄堤。邊坡放緩（0.48→0.34/m）
    // ＋軟最大值接山體（原硬 max 在交線切出折痕崖面，兩城之間路基如懸空堤）。
    const ridge = road.y - 0.35 - Math.max(0, road.d - 4) * 0.34;
    // 路脊影響 10–27m 漸退回山體：原 42m 硬截斷在路外形成整圈崖環（實測 x140→150 跳 24m）
    const ridgeH = 0.5 * (h + ridge + Math.sqrt((h - ridge) ** 2 + 4)) - 1;
    h = lerp(h, ridgeH, 1 - smoothstep(10, 27, road.d));
    h = lerp(h, road.y, 1 - smoothstep(2.6, 10, road.d));
  }
  const ld = Math.hypot(x - CITY2_LOOKOUT.x, z - CITY2_LOOKOUT.z);
  if (ld < 11) h = lerp(h, CITY2_LOOKOUT.y, 1 - smoothstep(6, 11, ld));
  const pd = Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z);
  if (pd < 9) h = lerp(h, CITY2_PORTAL_Y, 1 - smoothstep(4.5, 9, pd)); // 傳送門石台廣場（高台，擋土牆圍邊）
  // 房屋/港區/風車 pad 在路脊之後重套：路脊曾埋屋 18m、港區 pad 曾浮屋 16m（實測中心高差）。
  const pad = padTarget(x, z);
  // 依這類 pad 的佔比漸入（原用「最近的是不是房屋」開關，巷道與房屋勢均力敵處 0.5m 內跳 23m）；
  // 佔比低就不套，房屋台面不會挖進旁邊的山坡。
  const solid = pad ? smoothstep(.3, .8, pad.solidShare) : 0;
  if (solid > 0) h = lerp(h, pad.solidY, pad.solidW * pad.solidW * solid);
  // 階梯/坡道走廊：路面寬內精確貼合（可走高度不變），寬外 8m 把地形漸入
  // 路面高——原硬切使坡道成白溝、兩側 9–16m 垂直崖（實測 edge jump）。
  // 漸入權重讓房屋 pad（不把屋基拉向坡道）。
  const near = city2RouteNear(x, z, 8);
  if (near) {
    const hw = near.route.width / 2;
    const guard = 1 - (pad ? pad.w * .35 * pad.solidShare : 0) * smoothstep(hw + .6, hw + 3.4, near.d); // 踏面外 0.6m 內貼齊、之後才讓給屋基，不再一步跳 35%
    h = near.d <= hw ? near.y : lerp(h, near.y, (1 - smoothstep(hw, hw + 8, near.d)) * guard);
  }
  // 路廊＋傳送門廣場重申（最後壓回）：pad 重套與 routeNear 漸入曾把路心
  // 與廣場東半拉離路面／廣場高（路心偏差 >1.5m、廣場東半掉 4.8m），故在
  // 一切漸入之後再壓一次。路線寬內不壓：階梯／坡道踏面與路廊交會（橋下
  // 穿行）仍以 routeNear 為準；路廊只保護帶寬 5.2m、肩部漸出至 4.6m，
  // 不回拉路旁房屋台面。廣場平坦至視覺圓盤 r6.3、漸出至 9.5m。
  const onRoute = near && near.d <= near.route.width / 2;
  const rf = near ? smoothstep(near.route.width / 2, near.route.width / 2 + 2.5, near.d) : 1;
  const overpass = near && road.d < 4.6 && road.y - near.y > 2.5; // 路面從巷子上方跨過
  const routeFade = overpass ? 1 : rf * rf * rf;
  if (!onRoute) {
    if (pd < 9.5) h = lerp(h, CITY2_PORTAL_Y, (1 - smoothstep(6.3, 9.5, pd)) * routeFade);
    if (road.d < 4.6) h = lerp(h, road.y, (1 - smoothstep(2.6, 4.6, road.d)) * routeFade);
  }
  _secondCityHeightCache.set(_hk, h);
  return h;
}

export function inSecondCityWalkable(x, z) {
  if (ellipseE(x, z) < 0.98) return true;
  return city2RoadInfo(x, z).d < 13; // 盤山路走廊
}

// ── paper() 材質工廠（紙雕：3 階 toon、陰影面偏冷、flat shading）──
let _toonMap = null;
function paper(THREE, color, opts = {}) {
  if (!_toonMap) {
    _toonMap = new THREE.DataTexture(new Uint8Array([
      77, 94, 138, 255, 171, 176, 184, 255, 255, 252, 242, 255,
    ]), 3, 1, THREE.RGBAFormat);
    _toonMap.minFilter = _toonMap.magFilter = THREE.NearestFilter;
    _toonMap.needsUpdate = true;
  }
  const m = new THREE.MeshToonMaterial({ color, gradientMap: _toonMap, ...opts });
  m.flatShading = true;
  return m;
}

export function buildPortal(THREE, x, y, z, ry = 0, skin = {}) {
  const g = new THREE.Group(); g.name = 'city-portal'; g.position.set(x, y, z); g.rotation.y = ry;
  const stone = paper(THREE, skin.stone ?? 0xe8dfc8);
  const cobalt = paper(THREE, skin.cap ?? 0x2456a6);
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(.7, 4.6, .7), stone);
    pillar.position.set(s * 1.9, 2.3, 0); pillar.castShadow = true; g.add(pillar);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.55, 10, 8), cobalt);
    cap.position.set(s * 1.9, 4.85, 0); g.add(cap);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, .16, 10, 36),
    new THREE.MeshStandardMaterial({ color: 0x7fd4e8, emissive: 0x2a9ec4, emissiveIntensity: .9, roughness: .3 }));
  ring.position.y = 2.5; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.78, 32),
    new THREE.MeshBasicMaterial({ color: 0x9fe4f2, transparent: true, opacity: .38, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.y = 2.5; g.add(disc);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.0, .35, 24), stone);
  step.position.y = .17; step.receiveShadow = true; g.add(step);
  g.userData.ring = ring; g.userData.disc = disc;
  return g;
}

export function buildFerryBoat(THREE, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.name = 'ferry-boat'; g.position.set(x, y, z); g.rotation.y = ry;
  const hullMat = paper(THREE, 0x7a5230);
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.2, 11, 8), hullMat);
  hull.rotation.x = Math.PI / 2; hull.scale.set(1, 1, .55); hull.position.y = .8; hull.castShadow = true; g.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, .35, 9.4), paper(THREE, 0xc9a86a));
  deck.position.y = 1.75; g.add(deck);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 3.4), paper(THREE, 0xebe7df));
  cabin.position.set(0, 2.85, -1.6); cabin.castShadow = true; g.add(cabin);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.3, 4), paper(THREE, 0x2456a6));
  roof.position.set(0, 4.45, -1.6); roof.rotation.y = Math.PI / 4; g.add(roof);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 7.5, 6), hullMat);
  mast.position.set(0, 5.4, 1.8); g.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6),
    paper(THREE, 0xf7f1de, { side: THREE.DoubleSide }));
  sail.position.set(0, 5.6, 1.72); g.add(sail);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.2 }));
  lamp.position.set(0, 9.3, 1.8); g.add(lamp);
  return g;
}

export function buildSecondCity(THREE, scene, { eco = false, surfaceAt = secondCityHeightAt, propAt = surfaceAt, scheduler = null, rimNormals = null } = {}) {
  const groundY = (x, z) => propAt(x, z); // 樹石燈柱都站在畫面那張地形上，不讀函式值（陡坡上兩者會差好幾公尺）
  // 開場分批建構：碰撞/BFS 資料為純資料先載，幾何分 4 步經 frameJobs 分批；
  // 傳送/渡船前 ensureBuilt() 同步補完。不做完整空間分段，鳥瞰靠合併/instanced。
  const group = new THREE.Group(); group.name = 'hill-town'; scene.add(group);
  group.position.set(HILL_TOWN.dx, 0, HILL_TOWN.dz); // 區域座標 → 世界座標
  const dummy = new THREE.Object3D();
  const rng = mulberry(20261220);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  // InstancedMesh 輔助：items = {p:[x,y,z], ry, rx, rz, s:[sx,sy,sz], c:color}
  function im(geo, mat, items, { shadow = true } = {}) {
    if (!items.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const col = new THREE.Color();
    items.forEach((it, i) => {
      dummy.position.set(...it.p);
      dummy.rotation.order = it.order || 'XYZ'; dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(...(it.s || [1, 1, 1]));
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (it.c !== undefined) m.setColorAt(i, col.set(it.c));
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m); return m;
  }
  const local = (b, ox, oy, oz) => [
    b.x + ox * Math.cos(b.ry) + oz * Math.sin(b.ry), b.y + oy,
    b.z - ox * Math.sin(b.ry) + oz * Math.cos(b.ry)];

  let fort = null; const stoneMat = masonryMaterial(THREE, { course: .8, len: 1.7, contrast: .18, joint: .44, pit: .16 }); // 擋土牆、階梯與橋台共用的巨石砌面
  const steps = [];
  steps.push(() => {
    // ── 梯田地形 patch ──
    // 2026-12-20 融合優化（純視覺，不改高度/碰撞/座標）：海岸水深色階→濕沙→乾沙→草地
    // 連續漸層、陡坡岩層分層、沖溝暗/山脊亮、草地 fbm 色斑、路緣塵土暈、背山空氣透視。
    const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = HILL_PATCH, SX = eco ? 100 : 160, SZ = eco ? 98 : 156; // 格距約 1.54m，與 world-height.js 取樣同一張網格
    const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, SX, SZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const hash2 = (ix, iz) => { const v = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return v - Math.floor(v); };
    const vnoise = (x, z) => {
      const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
      return lerp(lerp(hash2(ix, iz), hash2(ix + 1, iz), ux), lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), ux), uz);
    };
    const fbm = (x, z) => vnoise(x, z) * .55 + vnoise(x * 2.13 + 7, z * 2.13 + 3) * .3 + vnoise(x * 4.7 + 13, z * 4.7 + 9) * .15;
    const hs = new Float32Array(pos.count), xs = new Float32Array(pos.count), zs = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (X0 + X1) / 2, z = pos.getZ(i) + (Z0 + Z1) / 2;
      const h = surfaceAt(x, z); // 與平原的交接（含面片邊緣下沉）由 world-height.js 統一處理
      xs[i] = x; zs[i] = z; hs[i] = h;
      pos.setXYZ(i, x, h, z);
    }
    const C = (hex) => new THREE.Color(hex);
    const deepSea = C(0x185a7d), midSea = C(0x2f84a3), shallow = C(0x86c8ba),
      wetSand = C(0xb08a5e), drySand = C(0xe6d3a3), algae = C(0x5d6b52),
      grassA = C(0xa9b878), grassB = C(0x7fa35c), lush = C(0x6f9a58), dry = C(0xcbb98f),
      earth = C(0xa3906f), rockWarm = C(0xab9c80), rockCool = C(0x8d968c), rockDark = C(0x767d72),
      dust = C(0xd6c49c), quay = C(0xcabfa4), haze = C(0xa9c8cf), c = new THREE.Color(), c2 = new THREE.Color();
    const W = SX + 1;
    for (let i = 0; i < pos.count; i++) {
      const x = xs[i], z = zs[i], h = hs[i], t = contourT(x, z);
      const hl = hs[Math.max(0, i - 1)], hr = hs[Math.min(pos.count - 1, i + 1)];
      const hu = hs[Math.max(0, i - W)], hd = hs[Math.min(pos.count - 1, i + W)];
      const slope = Math.max(Math.abs(hr - hl), Math.abs(hd - hu)) / 2; // 每格(~1.65m)高差
      const lap = (hl + hr + hu + hd) / 4 - h; // >0 沖溝/凹、<0 山脊/凸
      const nBig = fbm(x * .021 + 40, z * .021), nMid = fbm(x * .05, z * .05 + 17), nFine = fbm(x * .16 + 9, z * .16);
      if (h < -0.25) { // 水深色階：高度＋離岸距離雙梯度（外海 h 飽和，靠 e 拉開深淺）
        const depthT = smoothstep(-0.25, -2.6, h);
        c.copy(shallow).lerp(midSea, smoothstep(0, .55, depthT)).lerp(deepSea, smoothstep(.45, 1, depthT));
        c.lerp(wetSand, smoothstep(-0.55, -0.25, h) * .45); // 淺灘透沙色
      } else if (h < 2.8 && slope < 1.15) { // 沙灘：濕沙帶→乾沙→草緣
        c.copy(wetSand).lerp(drySand, smoothstep(0.15, 1.5, h));
        c.lerp(grassB, smoothstep(1.9, 2.8, h) * (0.35 + nMid * .65));
        c.lerp(algae, (1 - smoothstep(-0.25, 0.55, h)) * .28); // 水線藻綠暈
      } else {
        // 草地色斑：橄欖基底＋乾黃斑＋濃綠斑（fbm，非台階條紋）
        c.copy(grassB).lerp(grassA, nMid);
        c.lerp(dry, smoothstep(.56, .8, nBig) * .55);
        c.lerp(lush, smoothstep(.6, .85, fbm(x * .03 + 80, z * .03)) * .45);
        c.lerp(dry, clamp01((h - 14) / 36) * .3); // 高處轉乾
        c.lerp(rockCool, smoothstep(40, 56, h) * .42); // 山頂植被退場→岩色
        // 坡面：緩草→陡土→岩層分層（層理隨高度＋噪聲扭曲）
        const strata = .5 + .5 * Math.sin(h * 1.05 + nBig * 5.2);
        c2.copy(rockWarm).lerp(rockCool, strata).lerp(rockDark, smoothstep(.78, .95, strata) * .5);
        c.lerp(earth, smoothstep(.75, 1.7, slope) * .72);
        c.lerp(c2, smoothstep(1.55, 2.9, slope));
        if (h < 1.6) c.lerp(algae, (1 - smoothstep(0.1, 1.6, h)) * smoothstep(1.2, 2.4, slope) * .55); // 海崖水線濕岩/藻帶
        if (lap > .18) c.lerp(lush, Math.min(.4, (lap - .18) * .5)); // 沖溝聚濕偏綠暗
        if (lap < -.18) c.lerp(dry, Math.min(.35, (-lap - .18) * .45)); // 山脊乾燥亮
        // 台地邊緣：牆腳土暈＋台唇草緣
        if (ellipseE(x, z) < 1.02) for (const bt of RISERS) {
          const dFoot = bt - 2.6 - t, dLip = t - bt - 1.6;
          if (dFoot > -1 && dFoot < 3.4) c.lerp(earth, (1 - Math.abs(dFoot - 1.2) / 2.4) * .34);
          if (dLip > -1 && dLip < 3) c.lerp(lush, (1 - Math.abs(dLip - 1) / 2.2) * .3);
        }
        // 路緣/巷緣塵土暈：路面不硬切草地
        const rd = city2RoadInfo(x, z).d;
        if (rd < 5.4) c.lerp(dust, (1 - smoothstep(2.7, 5.4, rd)) * .52);
        if (ellipseE(x, z) < .99) {
          const ld = Math.min(...CITY2_LANE_TS.map((lt) => Math.abs(t - lt)));
          if (ld < 3.6) c.lerp(dust, (1 - smoothstep(1.6, 3.6, ld)) * .38);
        }
        // 港區石岸接地：碼頭周邊轉石鋪色，與沙/草漸入
        const qd = Math.hypot(x - 305, z + 152);
        if (qd < 26 && h < 5.5) c.lerp(quay, (1 - smoothstep(13, 26, qd)) * .58);
        // 背山/側翼空氣透視：與遠景脊線同霾色融合
        if (h > 26) c.lerp(haze, smoothstep(.9, 1.08, ellipseE(x, z)) * .22);
      }
      const n = 0.95 + nFine * 0.1;
      colors[i * 3] = c.r * n; colors[i * 3 + 1] = c.g * n; colors[i * 3 + 2] = c.b * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals(); rimNormals?.(geo, 'hill', HILL_TOWN.dx, HILL_TOWN.dz);
    const terrain = new THREE.Mesh(geo, addGroundDetail(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 }))); // 與平原同一套地表材質，接縫不換質感
    terrain.receiveShadow = true; terrain.name = 'hill-terrain'; group.add(terrain);

    // ── 海岸交界帶：崖腳與港區礁石。淺水與泡沫改由共用海面依真實水深計算 ──
    {
      const coastPt = (theta, targetH) => {
        const dx = Math.cos(theta) * SECOND_CITY.rx, dz = Math.sin(theta) * SECOND_CITY.rz;
        let lo = .5, hi = 1.42;
        if (baseHeight(SECOND_CITY.center[0] + dx * lo, SECOND_CITY.center[1] + dz * lo) < targetH) return null;
        if (baseHeight(SECOND_CITY.center[0] + dx * hi, SECOND_CITY.center[1] + dz * hi) > targetH) return null; // 陸側沒有水線
        for (let k = 0; k < 22; k++) {
          const mid = (lo + hi) / 2;
          if (baseHeight(SECOND_CITY.center[0] + dx * mid, SECOND_CITY.center[1] + dz * mid) > targetH) lo = mid; else hi = mid;
        }
        const s = (lo + hi) / 2;
        return [SECOND_CITY.center[0] + dx * s, SECOND_CITY.center[1] + dz * s];
      };
      // 海崖腳/港區礁石：石岸接地，崖腳密、沙灘疏
      const rngC = mulberry(20261221), rocks = [];
      for (let i = 0; i < 340; i++) {
        const th = rngC() * Math.PI * 2, pt = coastPt(th, 0.25 + rngC() * .8);
        if (!pt) continue;
        const cliff = Math.abs(baseHeight(pt[0], pt[1] + 3) - baseHeight(pt[0], pt[1])) > 1.6;
        if (!cliff && rngC() < .45) continue;
        const s = .55 + rngC() * (cliff ? 2.1 : 1.1);
        const rx = pt[0] + (rngC() - .5) * 2.4, rz = pt[1] + (rngC() - .5) * 2.4;
        rocks.push({ p: [rx, groundY(rx, rz) + .1 + rngC() * .3, rz],
          ry: rngC() * 6.28, rz: (rngC() - .5) * .5, s: [s, s * (.45 + rngC() * .4), s * (.7 + rngC() * .5)],
          c: [0x8d968c, 0x9a8f78, 0x7d8578, 0xa89a80][Math.floor(rngC() * 4)] });
      }
      for (let i = 0; i < 46; i++) { // 港區石岸：碼頭兩側加密
        const a = rngC() * Math.PI * 2, r = 15 + rngC() * 11;
        const x = 308 + Math.cos(a) * r, z = -150 + Math.sin(a) * r * .72;
        const h = baseHeight(x, z);
        if (h > 2.2 || h < -1.6) continue;
        const s = .6 + rngC() * 1.5;
        rocks.push({ p: [x, Math.max(.1, h + .25), z], ry: rngC() * 6.28, s: [s, s * .55, s * .8],
          c: [0x8d968c, 0x9a8f78, 0x7d8578][Math.floor(rngC() * 3)] });
      }
      im(new THREE.DodecahedronGeometry(1, 0), paper(THREE, 0xffffff), rocks);
    }

    // ── 路面/巷道 ribbon 合併一幾何（盤山路＋等高線巷＋港區步道）──
    const P = [], idx = [], SP = [], SI = [];
    const ribbon = (pts, width) => {
      let prev = -1, sPrev = -1;
      const sw = width + 2.1; // 土色路肩：路面→塵土→草地三段過渡
      pts.forEach(([x, y, z], i) => {
        const [px, , pz] = pts[Math.max(0, i - 1)], [nx, , nz] = pts[Math.min(pts.length - 1, i + 1)];
        let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const base = P.length / 3;
        P.push(x - dz * width / 2, y, z + dx * width / 2, x + dz * width / 2, y, z - dx * width / 2);
        if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base);
        prev = base;
        const sBase = SP.length / 3;
        SP.push(x - dz * sw / 2, y - .038, z + dx * sw / 2, x + dz * sw / 2, y - .038, z - dx * sw / 2);
        if (sPrev >= 0) SI.push(sPrev, sPrev + 1, sBase, sPrev + 1, sBase + 1, sBase);
        sPrev = sBase;
      });
    };
    ribbon(CITY2_ROAD.map(([x, z, y]) => [x, y + .07, z]), 5.2);
    for (const lt of CITY2_LANE_TS) {
      const pts = [];
      for (let x = 202; x <= 330; x += 4) {
        const z = contourZ(x, lt);
        if (ellipseE(x, z) > .97 || city2RoadInfo(x, z).d < 3.4) { if (pts.length > 1) ribbon(pts, lt < 160 ? 4.4 : 2.7); pts.length = 0; continue; }
        pts.push([x, terraceLevel(lt) + .07, z]);
      }
      if (pts.length > 1) ribbon(pts, lt < 160 ? 4.4 : 2.7);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    rg.setIndex(idx); rg.computeVertexNormals();
    const roads = new THREE.Mesh(rg, paper(THREE, 0xc2bdb0, { side: THREE.DoubleSide }));
    roads.receiveShadow = true; group.add(roads);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3));
    sg.setIndex(SI); sg.computeVertexNormals();
    const shoulders = new THREE.Mesh(sg, paper(THREE, 0xc9bfa8, { side: THREE.DoubleSide }));
    shoulders.receiveShadow = true; group.add(shoulders);

    // ── 擋土牆＋牆帽（沿擋土牆等高線，巷口/路口留缺口）──
    const walls = [], caps = [], footStones = [], footShrubs = [], lipTufts = [];
    const rngW = mulberry(20261222);
    const stoneTints = [0xb4b0a4, 0xa8a498, 0xbeb9ab, 0x9d998e]; // 巨石灰
    for (const bt of RISERS) {
      const lowerY = terraceLevel(bt - 3);
      for (let x = 200; x <= 330; x += 3.4) {
        const z = contourZ(x, bt);
        if (ellipseE(x, z) > .97 || city2RoadInfo(x, z).d < 5.2 || nearAlley(x, z, .6)) continue;
        const ry = -Math.atan(curveDeriv(x));
        // 高擋土牆貼陡坡頂（t=bt+1.7）：原牆在 bt 中點、地形僅升一半，
        // 牆帽懸空 4m 成棕色浮板；移至坡頂後帽與上層台面齊平、牆身嵌坡。
        const wz = contourZ(x, bt + 1.7);
        // 牆頂跟著上方地面走：固定高度會在台面較低處露出一截獨立高牆（觀景點北側曾高出 4m 擋住視線）
        const wallTop = Math.min(lowerY + 8, groundY(x, contourZ(x, bt + 4.6)) + .5), wallFoot = lowerY - 3.8;
        walls.push({ p: [x, (wallTop + wallFoot) / 2, wz], ry, s: [3.6, Math.max(.5, wallTop - wallFoot), 1.3], c: pick(stoneTints) });
        caps.push({ p: [x, wallTop + .1, wz], ry, s: [3.6, .36, 1.6], c: 0xcfc8b8 });
        if (wallTop - lowerY > 4) { for (const q of [-1.2, 0, 1.2]) caps.push({ p: [x + q * Math.cos(ry), wallTop + .62, wz - q * Math.sin(ry) + .35], ry, s: [.72, .8, .5], c: pick(stoneTints) }); // 垛口：每道擋土牆都是一圈城牆
          if (Math.round(x / 3.4) % 3 === 0) walls.push({ p: [x, (wallTop + wallFoot) / 2 - .9, wz + .95], ry, s: [1.1, Math.max(.5, wallTop - wallFoot - 1.8), 1.5], c: 0x969288 }); }
        // 牆腳碎石＋灌木帶：擋土牆與台面草地之間不硬切（獨立 rng，不漂移既有排布）
        if (rngW() < .8) {
          const fx = x + (rngW() - .5) * 2.6, fs = .32 + rngW() * .62;
          footStones.push({ p: [fx, lowerY + .16, contourZ(fx, bt - 3.2 - rngW() * 1.1)],
            ry: rngW() * 6.28, s: [fs, fs * .55, fs * .8], c: stoneTints[Math.floor(rngW() * 4)] });
        }
        if (rngW() < .5) {
          const fx = x + (rngW() - .5) * 3, fs = .5 + rngW() * .65;
          footShrubs.push({ p: [fx, lowerY + .34 * fs, contourZ(fx, bt - 3.9 - rngW() * 1.4)],
            ry: rngW() * 6.28, s: [fs * 1.3, fs * .68, fs * 1.3],
            c: [0x74904e, 0x86a45c, 0x5d7f45][Math.floor(rngW() * 3)] });
        }
        if (rngW() < .55) { // 牆頂台唇草簇，軟化牆帽直線
          const fx = x + (rngW() - .5) * 3;
          lipTufts.push({ p: [fx, lowerY + CITY2_TERRACE_STEP + .28, contourZ(fx, bt + 1.9 + rngW())],
            ry: rngW() * 6.28, rz: (rngW() - .5) * .3, s: [.8 + rngW() * .7, .8 + rngW() * .7, .8 + rngW() * .7],
            c: [0x93b364, 0x86a45c, 0xa4bd72][Math.floor(rngW() * 3)] });
        }
      }
      // 巷口兩側牆垛
      for (const ax of [...ALLEY_X, 254]) {
        const z = contourZ(ax, bt);
        if (ellipseE(ax, z) > .97) continue;
        const pierTop = Math.min(lowerY + 8.6, groundY(ax, contourZ(ax, bt + 4.6)) + 1.1);
        for (const s of [-1, 1]) walls.push({ p: [ax + s * 2.1, (pierTop + lowerY - 1.8) / 2, z], s: [.8, Math.max(.5, pierTop - lowerY + 1.8), 2.6], c: 0xa8a498 });
      }
    }
    // 傳送門高台圍牆環
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = CITY2_PORTAL.x + Math.cos(a) * 7.8, z = CITY2_PORTAL.z + Math.sin(a) * 7.8;
      const gy = baseHeight(x, z), hh = Math.max(1, CITY2_PORTAL_Y - gy);
      walls.push({ p: [x, gy + hh / 2, z], ry: -a, s: [3.2, hh, 1], c: pick(stoneTints) });
    }
    // 盤山路下坡側擋土牆＋路緣石
    const edgeStones = [];
    for (let i = 0; i < CITY2_ROAD.length - 1; i++) {
      const [ax, az, ay] = CITY2_ROAD[i], [bx, bz, by] = CITY2_ROAD[i + 1];
      const len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 4);
      let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (let k = 0; k <= n; k++) {
        const t = k / Math.max(1, n), x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const s of [-1, 1]) {
          const ex = x - dz * s * 2.85, ez = z + dx * s * 2.85;
          edgeStones.push({ p: [ex, y + .16, ez], ry: Math.atan2(dx, dz), s: [.55, .34, 1.5], c: pick(stoneTints) });
          const gy = baseHeight(ex - dz * s * 1.2, ez + dx * s * 1.2);
          if (y - gy > 1.7) walls.push({ p: [ex - dz * s * .8, gy + (y - gy) / 2, ez + dx * s * .8], ry: Math.atan2(dx, dz), s: [1, y - gy + .4, 4.1], c: pick(stoneTints) });
        }
      }
    }
    im(new THREE.BoxGeometry(1, 1, 1), stoneMat, [...walls, ...caps, ...edgeStones]);
    im(new THREE.DodecahedronGeometry(1, 0), paper(THREE, 0xffffff), footStones);
    im(new THREE.IcosahedronGeometry(.85, 1), paper(THREE, 0xffffff), footShrubs);
    im(new THREE.ConeGeometry(.42, .85, 5), paper(THREE, 0xffffff), lipTufts, { shadow: false });
  });

  steps.push(() => {
    // ── 40 棟建築與主堡、城門、稜堡、鍛造廠：外觀全在 hill-fortress.js，這裡只交出位置 ──
    fort = buildFortress(THREE, group, { buildings: CITY2_BUILDINGS, annexes: CITY2_DENSE_ANNEX, lookout: CITY2_LOOKOUT, gate: CITY2_GATE, inn: LECTIO_INN, groundY, eco });
    const rail = [];
    for (const seg of CITY2_VIEWPOINT_RAIL) { // 觀景點石砌護欄＋壓頂石
      const baseY = groundY(seg.x, seg.z);
      rail.push({ p: [seg.x, baseY + seg.h / 2 - .08, seg.z], ry: seg.ry, s: [seg.len, seg.h, .46], c: 0xb6b1a3 }, { p: [seg.x, baseY + seg.h + .02, seg.z], ry: seg.ry, s: [seg.len + .14, .16, .64], c: 0xd8d1c0 });
    }
    im(new THREE.BoxGeometry(1, 1, 1), stoneMat, rail);
  });

  steps.push(() => {
    // ── 傳送門階梯巷＋門口石台階 1 call；其餘巷＋原天階坡道斜板 1 call ──
    const stepItems = [];
    for (const r of CITY2_STAIRS) {
      const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(Math.abs(by - ay) / 0.2), Math.round(len / 0.95));
      const ry = Math.atan2(bx - ax, bz - az);
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t);
        stepItems.push({ p: [x, city2StairInfo(x, z).y - .17, z], ry, s: [r.width, 1, len / n + .1], c: pick([0xb9b4a7, 0xaca79a, 0xc6c0b2]) });
      }
      // 天階/巷口平台
      stepItems.push({ p: [ax, ay - .17, az], ry, s: [r.width, 1, 2.2], c: 0xb9b4a7 });
      stepItems.push({ p: [bx, by - .17, bz], ry, s: [r.width, 1, 1.2], c: 0xb9b4a7 }); // 頂端 1.2m 石板緩衝平台
    }
    for (const b of CITY2_BUILDINGS) for (let k = 0; k < 2; k++)
      stepItems.push({ p: local(b, b.doorSide * b.w, -.16 - k * .18, b.d / 2 + .5 + k * .55), ry: b.ry, s: [2.2, 1, .62], c: 0xb9b4a7 });
    const stepIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .34, 1), stoneMat, stepItems.length);
    { const col = new THREE.Color();
      stepItems.forEach((it, i) => {
        dummy.position.set(...it.p); dummy.rotation.set(0, it.ry, 0); dummy.scale.set(...it.s);
        dummy.updateMatrix(); stepIM.setMatrixAt(i, dummy.matrix); stepIM.setColorAt(i, col.set(it.c));
      });
      if (stepIM.instanceColor) stepIM.instanceColor.needsUpdate = true; }
    stepIM.castShadow = stepIM.receiveShadow = true;
    group.add(stepIM);
    const rampItems = CITY2_RAMPS.map((r) => {
      const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
      const len = Math.hypot(bx - ax, bz - az), rise = by - ay;
      return { p: [(ax + bx) / 2, (ay + by) / 2 - .17, (az + bz) / 2],
        ry: Math.atan2(bx - ax, bz - az), rx: -Math.atan2(rise, len), order: 'YXZ',
        s: [r.width, .34, Math.hypot(len, rise) + .2], c: 0xb4afa2 };
    });
    im(new THREE.BoxGeometry(1, 1, 1), stoneMat, rampItems);
    // 盤山路跨 x=238 坡道巷 5 處（路面高出巷面 8–13m）：巷兩側石砌橋台
    // 托住路面、巷面從台間穿過成地下道口，不再是路堤埋巷/路面懸空。
    const abutments = [];
    for (const [rx, rz, ry2] of CITY2_ROAD) {
      const hit = city2RampInfo(rx, rz);
      if (!hit || ry2 - hit.y < 2.5) continue;
      if (abutments.some((a) => Math.hypot(a.p[0] - rx, a.p[2] - rz) < 9)) continue;
      const [ax, az] = hit.route.from, [bx, bz] = hit.route.to;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
      const px = -dz / len, pz = dx / len, hw = hit.route.width / 2 + .45;
      for (const s of [-1, 1]) abutments.push({
        p: [rx + px * s * hw, (ry2 + hit.y) / 2 - .2, rz + pz * s * hw],
        ry: Math.atan2(dx, dz), s: [.9, ry2 - hit.y + .4, 7.6], c: 0xa8a498 });
    }
    im(new THREE.BoxGeometry(1, 1, 1), stoneMat, abutments);
    // 坡道側擋土牆：漸入後仍與鄰台高差 >1.2m 處（貼屋台高架段）石牆托邊，
    // 不留懸空板邊/土崖。取樣間距 3m，1 instanced call。
    const rampWalls = [];
    for (const r of CITY2_RAMPS) {
      const [ax, az, ay] = r.from, [bx, bz, by] = r.to;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
      const px = -dz / len, pz = dx / len, hw = r.width / 2;
      for (let d = 1.5; d < len; d += 3) {
        const t = d / len, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const s of [-1, 1]) {
          const toeY = groundY(x + px * s * (hw + 2.6), z + pz * s * (hw + 2.6));
          if (Math.abs(y - toeY) < 1.2) continue;
          rampWalls.push({ p: [x + px * s * (hw + .35), (y + toeY) / 2 - .15, z + pz * s * (hw + .35)],
            ry: Math.atan2(dx, dz), s: [.7, Math.abs(y - toeY) + .5, 3.15], c: 0xa8a498 });
        }
      }
    }
    im(new THREE.BoxGeometry(1, 1, 1), stoneMat, rampWalls);
    const boxItems = [];

    // ── 市集小攤（港區步道沿弧）──
    const counters = [], canopies = [], stallCrates = [], stallPosts = [];
    CITY2_STALLS.forEach((t, i) => {
      const ry = -Math.atan(curveDeriv(t.x));
      counters.push({ p: [t.x, t.y + .55, t.z], ry, s: [2.6, 1.1, 1.8], c: 0x9a7a54 });
      canopies.push({ p: [t.x, t.y + 2.25, t.z], ry: ry + Math.PI / 4, s: [1, 1, 1], c: pick([0x7a1f2b, 0x2b3b50, 0xcfc4a8, 0x2f4a3c]) });
      stallCrates.push({ p: [t.x + 1.8, t.y + .45, t.z + .6], ry: i * .7, s: [.9, .9, .9], c: 0xb08a5a });
      for (const sx of [-1.15, 1.15]) for (const sz of [-.8, .8])
        stallPosts.push({ p: [t.x + sx * Math.cos(ry) + sz * Math.sin(ry), t.y + 1.05, t.z - sx * Math.sin(ry) + sz * Math.cos(ry)] });
    });
    boxItems.push(...counters);
    im(new THREE.ConeGeometry(2.1, 1.05, 4), paper(THREE, 0xffffff), canopies);
    boxItems.push(...stallCrates);
    im(new THREE.CylinderGeometry(.06, .07, 2.1, 5), paper(THREE, 0x6e5638), stallPosts);

    // ── 港口：棧橋板/樁/繫船柱/貨箱/木桶/小船/吊桿 ──
    const { a: pierA, c: pierC } = CITY2_PIER;
    const pierLocal = (lx, ly, lz) => [pierC[0] + lx * Math.cos(pierA) + lz * Math.sin(pierA), ly,
      pierC[1] - lx * Math.sin(pierA) + lz * Math.cos(pierA)];
    const planks = [], posts = [], bollards = [];
    for (let i = 0; i < 22; i++) { // 棧橋由岸邊伸到水深 3m 處，渡船才靠得上來
      const lx = CITY2_PIER.x0 + 1 + i * 2;
      planks.push({ p: pierLocal(lx, 3.55, 0), ry: pierA, s: [1.85, .32, 7], c: pick([0x9a7a54, 0xa8895e, 0x8f6f4a]) });
      if (i % 2 === 0) for (const s of [-1, 1]) {
        { const p = pierLocal(lx, 0, s * 3.3), foot = Math.min(2.6, groundY(p[0], p[2]) - .6); posts.push({ p: [p[0], (3.4 + foot) / 2, p[2]], s: [1, (3.4 - foot) / 3.4, 1] }); } // 樁腳插進海床
        bollards.push({ p: pierLocal(lx, 4.15, s * 3.1), s: [1, 1, 1] });
      }
    }
    boxItems.push(...planks);
    im(new THREE.CylinderGeometry(.22, .26, 3.4, 6), paper(THREE, 0x6e5638), posts);
    im(new THREE.CylinderGeometry(.24, .3, .85, 7), paper(THREE, 0x3a3f46), bollards);
    const crates = [], barrels = [];
    for (let i = 0; i < 18; i++)
      crates.push({ p: [292 + (i % 6) * 2.6, 4.3 + Math.floor(i / 6) * 1.42, -156 + (i % 2) * 2.2], ry: i * .37, s: [1.4, 1.4, 1.4], c: pick([0xb08a5a, 0xa37c4e, 0xbd9868]) });
    for (let i = 0; i < 10; i++)
      barrels.push({ p: [298 + (i % 5) * 1.7, 4.05, -151.5 + Math.floor(i / 5) * 1.8], s: [1, 1, 1], c: pick([0x8a6238, 0x7a5230]) });
    boxItems.push(...crates);
    // Lectio 核心功能招牌：旅店（藍牌＋雙燈籠）/市集（陶土牌）/勞務（木牌）
    const inn = LECTIO_INN;
    boxItems.push({ p: [LECTIO_MARKET.x - 17, LECTIO_MARKET.y + 3.4, LECTIO_MARKET.z + 2], s: [4.2, .9, .18], c: 0x7a1f2b });
    boxItems.push({ p: [LECTIO_LABOUR.x, LECTIO_LABOUR.y + 2.6, LECTIO_LABOUR.z], s: [3, .8, .18], c: 0x8a6238 });
    for (const sgn of [-1, 1]) boxItems.push({ p: [inn.doorX + Math.cos(inn.ry) * sgn * 1.9, inn.y + 1.5, inn.doorZ - Math.sin(inn.ry) * sgn * 1.9], s: [.22, 3, .22], c: 0x6e5638 });
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), boxItems);
    im(new THREE.SphereGeometry(.34, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.3 }),
      [-1, 1].map((sgn) => ({ p: [inn.doorX + Math.cos(inn.ry) * sgn * 1.9, inn.y + 3.15, inn.doorZ - Math.sin(inn.ry) * sgn * 1.9] })), { shadow: false });
    im(new THREE.CylinderGeometry(.55, .62, 1.15, 9), paper(THREE, 0xffffff), barrels);
    const boats = [[341, -141, 1.0], [320, -111, 1.25], [353, -121, .6]];
    im(new THREE.CylinderGeometry(1.15, .55, 6.8, 7), paper(THREE, 0xffffff),
      boats.map(([x, z, ry], i) => ({ p: [x, SEA_Y + .3, z], rx: Math.PI / 2, ry, order: 'YXZ', s: [1.2, 1, .8], c: pick([0x7a5230, 0x8a5a34, 0x9c3d34]) })));
    im(new THREE.CylinderGeometry(.07, .1, 5.2, 6), paper(THREE, 0x6e5638),
      boats.map(([x, z]) => ({ p: [x, SEA_Y + 2.75, z] })));
    im(new THREE.PlaneGeometry(2.2, 3.1), paper(THREE, 0xf7f1de, { side: THREE.DoubleSide }),
      boats.map(([x, z, ry]) => ({ p: [x, SEA_Y + 3.05, z], ry })), { shadow: false });
    const craneMat = paper(THREE, 0x6e5638);
    const cranePost = new THREE.Mesh(new THREE.BoxGeometry(.55, 7.5, .55), craneMat);
    cranePost.position.set(305, 7.2, -145); cranePost.castShadow = true; group.add(cranePost);
    const craneArm = new THREE.Mesh(new THREE.BoxGeometry(8.5, .45, .45), craneMat);
    craneArm.position.set(308.5, 10.6, -144); craneArm.rotation.y = -.35; craneArm.rotation.z = .16; group.add(craneArm);
    const hookCrate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), paper(THREE, 0xb08a5a));
    hookCrate.position.set(312, 7.8, -143); group.add(hookCrate);
  });

  steps.push(() => {
    // ── 之字路彎道標示＋護石：彎頂外側燈籠/路牌（不做平台），護石作擋土/護欄不擋路 ──
    const lampPosts = [], lampHeads = [], guardStones = [], signs = [], signPosts = [];
    CITY2_ROAD_BENDS.forEach(({ x, z, y }, i) => {
      const a = i * 2.4;
      const lx = x + Math.cos(a) * 4.4, lz = z + Math.sin(a) * 4.4;
      if (city2RoadInfo(lx, lz).d >= 3.1) { // 燈側路廊淨空；路牌在對側另驗（下），兩側互不連帶
      lampPosts.push({ p: [lx, groundY(lx, lz) + 1.25, lz] });
      lampHeads.push({ p: [lx, groundY(lx, lz) + 2.65, lz] }); }
      if (i % 3 === 1) { const sx = x - Math.cos(a) * 4.2, sz = z - Math.sin(a) * 4.2; if (city2RoadInfo(sx, sz).d >= 3.1) { const gy = groundY(sx, sz); signs.push({ p: [sx, gy + 1.7, sz], ry: a, s: [1.7, .5, .09], c: 0xf2e8d2 }); signPosts.push({ p: [sx, gy + .85, sz] }); } } // 對側路廊淨空（原只驗燈側）＋落點地面高（原用彎道 y）＋立柱（原懸空）
    });
    im(new THREE.CylinderGeometry(.08, .1, 2.5, 6), paper(THREE, 0x4a3b2c), lampPosts);
    im(new THREE.SphereGeometry(.32, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.4 }), lampHeads, { shadow: false });
    im(new THREE.CylinderGeometry(.06, .08, 1.7, 6), paper(THREE, 0x4a3b2c), signPosts); im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), signs);
    for (let i = 0; i < CITY2_ROAD.length - 1; i++) {
      const [ax, az, ay] = CITY2_ROAD[i], [bx, bz, by] = CITY2_ROAD[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      for (let d = 3; d < len; d += 3.4) {
        const t = d / len, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const sd of [-1, 1]) {
          const ex = x - dz / len * 3.3 * sd, ez = z + dx / len * 3.3 * sd;
          if (CITY2_BUILDINGS.some((b) => Math.hypot(ex - b.x, ez - b.z) < Math.hypot(b.w, b.d) / 2 + .8)) continue;
          guardStones.push({ p: [ex, Math.max(groundY(ex, ez), y - .4) + .24, ez],
            ry: rng() * 6.28, s: [.6 + rng() * .45, .55, .6 + rng() * .45], c: pick([0xa89474, 0x968a74, 0xb5a582]) });
        }
      }
    }
    im(new THREE.DodecahedronGeometry(.66, 0), paper(THREE, 0xffffff), guardStones);
  });
  steps.push(() => {
    // ── 植被 scatter：密度梯度（市集軸密、邊緣疏、留白）、抖動、避路避巷 ──
    const laneTs = CITY2_LANE_TS;
    const clearOf = (x, z, houseD) =>
      city2RoadInfo(x, z).d > 5.5 && !nearAlley(x, z, .8) && !inMega(x + HILL_TOWN.dx, z + HILL_TOWN.dz, 5) && Math.hypot(x - 243, z + 252) > 9 &&
      !CITY2_BUILDINGS.some((b) => Math.hypot(x - b.x, z - b.z) < houseD) &&
      !CITY2_STALLS.some((s) => Math.hypot(x - s.x, z - s.z) < 4.5) &&
      Math.hypot(x - CITY2_PORTAL.x, z - CITY2_PORTAL.z) > 9 &&
      Math.hypot(x - CITY2_LOOKOUT.x, z - CITY2_LOOKOUT.z) > 10 &&
      laneTs.every((lt) => Math.abs(contourT(x, z) - lt) > 2.4);
    const scatter = (count, houseD, minH = 1.4) => {
      const pts = [];
      for (let guard = 0; pts.length < count && guard++ < count * 30;) {
        const x = 192 + rng() * 142, z = -266 + rng() * 128, e = ellipseE(x, z);
        if (e > .96 || rng() < e * .5) continue; // 密度梯度：邊緣疏
        const h = groundY(x, z);
        if (h < minH || !clearOf(x, z, houseD)) continue;
        if (Math.abs(groundY(x, z + 3) - h) > 5.2) continue; // 不在海崖/陡沖溝上種樹
        pts.push([x, h, z]);
      }
      return pts;
    };
    const treePts = scatter(eco ? 64 : 128, 7.6);
    const trunks = [], canopies = [], discs = [];
    for (const b of CITY2_BUILDINGS)
      discs.push({ p: [b.x, b.y + .04, b.z], ry: b.ry, s: [b.w * .62, 1, b.d * .62] });
    for (const [x, h, z] of treePts) {
      const s = .75 + rng() * .85, tilt = (rng() - .5) * .14;
      trunks.push({ p: [x, h + .85 * s, z], ry: rng() * 6.28, rz: tilt, s: [s, s, s] });
      // 樹冠三色票（只改色票）：深/中/淺三階，主冠深中、副冠淺一階；
      // rng 消耗次序與原版一致，下游排布不漂移。
      const CANOPY = [0x55763f, 0x6f8f4e, 0x8fae5e];
      const mainRy = rng() * 6.28, ci = Math.floor(rng() * 2);
      canopies.push({ p: [x, h + 2.6 * s, z], ry: mainRy, s: [s * 1.3, s * .92, s * 1.3], c: CANOPY[ci] });
      const subX = x + (rng() - .5) * 1.6, subZ = z + (rng() - .5) * 1.6, subRy = rng() * 6.28;
      rng(); // 原版副冠 pick 的 rng 消耗保留
      canopies.push({ p: [subX, h + 3.3 * s, subZ], ry: subRy, s: [s * .85, s * .6, s * .85], c: CANOPY[ci + 1] });
      discs.push({ p: [x, h + .04, z], s: [1.9 * s, 1, 1.9 * s] });
    }
    im(new THREE.CylinderGeometry(.16, .32, 1.8, 6), paper(THREE, 0x6e5638), trunks);
    im(new THREE.IcosahedronGeometry(1.4, 1), paper(THREE, 0xffffff), canopies);
    // 絲柏：盤山路邊＋天階兩側＋瞭望塔環（垂直節奏）
    const cypress = [];
    { // 沿曲線弧長每 ~21m 一棵（路心已密取樣，不能按段數）
      let acc = 0, side = 1;
      for (let i = 1; i < CITY2_ROAD.length; i++) {
        const [ax, az] = CITY2_ROAD[i - 1], [bx, bz] = CITY2_ROAD[i];
        acc += Math.hypot(bx - ax, bz - az);
        if (acc < 21) continue;
        acc = 0; side = -side;
        let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const x = bx - dz * side * 4.6, z = bz + dx * side * 4.6;
        if (ellipseE(x, z) > .98 || city2RoadInfo(x, z).d < 3.4) continue;
        cypress.push({ p: [x, groundY(x, z) + 2.3, z], ry: rng() * 6.28, s: [1, .85 + rng() * .5, 1] });
      }
    }
    for (const z of [-162, -178]) for (const s of [-1, 1])
      cypress.push({ p: [254 + s * 3.6, groundY(254 + s * 3.6, z) + 2.3, z], s: [1, 1.05, 1] }); // 原讀已拆除天階 stairInfo 回退 y6，絲柏埋地
    for (const a of [-2.5, -2.05, -1.2, -.75, -.2, .75]) { // 石台外緣；讓開西南側的石階入口
      cypress.push({ p: [CITY2_LOOKOUT.x + Math.cos(a) * 7.9, CITY2_LOOKOUT.y + 2.3, CITY2_LOOKOUT.z + Math.sin(a) * 7.9], s: [1, 1.1, 1] });
    }
    im(new THREE.ConeGeometry(.62, 4.8, 7), paper(THREE, 0x3f6142), cypress);
    // 灌木＋草叢＋九重葛（牆腳/屋前 accent，配給）
    const shrubs = scatter(eco ? 80 : 160, 6.2).map(([x, h, z]) => {
      const s = .55 + rng() * .8;
      return { p: [x, h + .42 * s, z], ry: rng() * 6.28, s: [s * 1.25, s * .7, s * 1.25], c: pick([0x74904e, 0x86a45c, 0x5d7f45]) };
    });
    im(new THREE.IcosahedronGeometry(.85, 1), paper(THREE, 0xffffff), shrubs);
    const grass = scatter(eco ? 110 : 230, 5.6).map(([x, h, z]) => {
      const s = .6 + rng() * .9;
      return { p: [x, h + .34 * s, z], ry: rng() * 6.28, rz: (rng() - .5) * .3, s: [s, s, s], c: pick([0x93b364, 0x86a45c, 0xa4bd72]) };
    });
    im(new THREE.ConeGeometry(.42, .85, 5), paper(THREE, 0xffffff), grass, { shadow: false });
    const boug = [];
    for (const b of CITY2_BUILDINGS) if (rng() < .62)
      boug.push({ p: local(b, (rng() < .5 ? -1 : 1) * b.w * .42, .85, b.d / 2 + .55), ry: rng() * 6.28, s: [1.15, .8, 1.15], c: pick([0x8f3a4a, 0x7b8f5a, 0x6d7f4e]) });
    for (const bt of RISERS) for (let x = 214; x <= 322; x += 9 + rng() * 14) {
      const z = contourZ(x, bt - 2.6);
      if (ellipseE(x, z) > .96 || nearAlley(x, z, .4) || city2RoadInfo(x, z).d < 5) continue;
      boug.push({ p: [x, terraceLevel(bt - 3) + .8, z], ry: rng() * 6.28, s: [1.3, .95, 1.3], c: pick([0x7b8f5a, 0x8a9a62]) }); // 牆縫刺山柑與迷迭香，不用九重葛
    }
    im(new THREE.IcosahedronGeometry(.8, 1), paper(THREE, 0xffffff), boug);
    // 假陰影圓盤（接地，1 call；真陰影之外補接觸感）
    const discGeo = new THREE.CircleGeometry(1, 20); discGeo.rotateX(-Math.PI / 2);
    const discIM = im(discGeo, new THREE.MeshBasicMaterial({ color: 0x2f4f3e, transparent: true, opacity: .18, depthWrite: false }), discs, { shadow: false });
    if (discIM) discIM.receiveShadow = false;

    // ── 山體植被密度梯度＋草地色斑（獨立 rng，不漂移既有 scatter）──
    {
      const rngM = mulberry(20261223);
      const scrub = [], pines = [], patches = [];
      for (let guard = 0; guard < 5200 && (scrub.length < (eco ? 120 : 240) || pines.length < (eco ? 45 : 95)); guard++) {
        const x = 188 + rngM() * 150, z = -272 + rngM() * 138, e = ellipseE(x, z);
        if (e > .99) continue;
        const h = groundY(x, z), t = contourT(x, z);
        const dh = Math.abs(groundY(x, z + 3) - h);
        if (!clearOf(x, z, 7.4)) continue;
        // 灌叢：中低坡最密、高處退場（密度梯度），陡沖溝與平切台不種
        const scrubP = smoothstep(4, 12, h) * (1 - smoothstep(34, 50, h)) * smoothstep(.7, 1.8, dh) * (1 - smoothstep(4.6, 6.4, dh));
        if (scrub.length < (eco ? 120 : 240) && rngM() < scrubP * .85) {
          const sc = .55 + rngM() * .95;
          scrub.push({ p: [x, h + .36 * sc, z], ry: rngM() * 6.28, s: [sc * 1.35, sc * .66, sc * 1.35],
            c: [0x5d7f45, 0x6f8f4e, 0x74904e, 0x87a75a][Math.floor(rngM() * 4)] });
          continue;
        }
        // 松形錐：背山（t>238）與東西側翼，給山脊暗綠質感、與遠景脊線銜接
        const pineZone = smoothstep(236, 252, t) + smoothstep(56, 76, Math.abs(x - 255)) * .8;
        if (pines.length < (eco ? 45 : 95) && h > 15 && h < 54 && dh < 4.6 && rngM() < Math.min(1, pineZone) * (1 - smoothstep(44, 54, h)) * .8) {
          const sc = .8 + rngM() * .9;
          pines.push({ p: [x, h + 1.9 * sc, z], ry: rngM() * 6.28, rz: (rngM() - .5) * .1, s: [sc, sc * (1 + rngM() * .45), sc],
            c: [0x46684a, 0x3f6142, 0x527550][Math.floor(rngM() * 3)] });
        }
      }
      im(new THREE.IcosahedronGeometry(.9, 1), paper(THREE, 0xffffff), scrub);
      im(new THREE.ConeGeometry(1.05, 4.4, 7), paper(THREE, 0xffffff), pines);
      // 草地色斑圓盤：台面大尺度噪聲（頂點色之外的第二層），緩坡才貼
      for (let guard = 0; patches.length < (eco ? 130 : 260) && guard < 4200; guard++) {
        const x = 196 + rngM() * 138, z = -262 + rngM() * 124;
        if (ellipseE(x, z) > .95 || !clearOf(x, z, 6.4)) continue;
        const h = groundY(x, z);
        if (h < 2.2 || Math.abs(groundY(x, z + 3) - h) > 1.5) continue;
        const r = 2.1 + rngM() * 3.1;
        patches.push({ p: [x, h + .03, z], ry: rngM() * 6.28, s: [r, 1, r * (.62 + rngM() * .5)],
          c: [0x9db56e, 0xc2bd8a, 0x86a45c, 0xb5bd86][Math.floor(rngM() * 4)] });
      }
      const patchGeo = new THREE.CircleGeometry(1, 18); patchGeo.rotateX(-Math.PI / 2);
      const patchIM = im(patchGeo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: .09, depthWrite: false }), patches, { shadow: false });
      if (patchIM) { patchIM.receiveShadow = false; patchIM.renderOrder = 1; }
    }

    // ── 路燈：盤山路＋等高線巷＋港區步道 ──
    const lampPts = [];
    { // 沿曲線弧長每 ~17m 一盞，偏路側 3.2m（垂直路向）
      let acc = 0;
      for (let i = 1; i < CITY2_ROAD.length; i++) {
        const [ax, az, ay] = CITY2_ROAD[i - 1], [bx, bz, by] = CITY2_ROAD[i];
        const len = Math.hypot(bx - ax, bz - az);
        acc += len;
        if (acc < 17) continue;
        acc = 0;
        lampPts.push([bx - (bz - az) / len * 3.2, by, bz + (bx - ax) / len * 3.2]);
      }
    }
    for (const lt of [154.8, 186.8, 218.8])
      for (let x = 222; x <= 318; x += 27) {
        const z = contourZ(x, lt - 2.2);
        if (ellipseE(x, z) < .96 && !nearAlley(x, z, 0)) lampPts.push([x, terraceLevel(lt), z]);
      }
    im(new THREE.CylinderGeometry(.07, .1, 3.2, 6), paper(THREE, 0x3a3f46),
      lampPts.map(([x, y, z]) => ({ p: [x, y + 1.6, z] })));
    im(new THREE.SphereGeometry(.27, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.2 }),
      lampPts.map(([x, y, z]) => ({ p: [x, y + 3.35, z] })), { shadow: false });

    // 轉移門全層只有一座，在萊克西奧圓心；這裡改成入城廣場的石砌水盤。
    const basin = new THREE.Group(); basin.position.set(CITY2_PORTAL.x, CITY2_PORTAL_Y + .16, CITY2_PORTAL.z); group.add(basin);
    for (const [r0, r1, h, y, c] of [[2.3, 2.5, .62, .31, 0xe9dfc6], [.34, .5, 1.7, .85, 0xe0d4b6], [1.1, .5, .3, 1.75, 0xe9dfc6]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 20), paper(THREE, c)); m.position.y = y; m.castShadow = m.receiveShadow = true; basin.add(m); }
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.05, 24), new THREE.MeshStandardMaterial({ color: 0x4fa6b4, roughness: .12 }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = .64; basin.add(pool);
    const portalPlaza = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, .3, 24), paper(THREE, 0xd3c3a2));
    portalPlaza.position.set(CITY2_PORTAL.x, CITY2_PORTAL_Y + .02, CITY2_PORTAL.z); portalPlaza.receiveShadow = true; group.add(portalPlaza);
    group.add(buildFerryBoat(THREE, CITY2_PORT.boat[0], -0.2, CITY2_PORT.boat[1], CITY2_PIER.a + Math.PI / 2));
    group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  });

  const stats = { meshes: 0, tris: 0, buildings: CITY2_BUILDINGS.length };
  let nextStep = 0;
  const runStep = () => {
    if (nextStep >= steps.length) return;
    steps[nextStep++]();
    let meshes = 0, tris = 0;
    group.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      const g = o.geometry;
      tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
    });
    stats.meshes = meshes; stats.tris = Math.round(tris);
  };
  const ensureBuilt = () => { while (nextStep < steps.length) runStep(); };
  if (scheduler) steps.forEach(() => scheduler(runStep));
  else ensureBuilt();
  return { group, stats, ensureBuilt, update: (t) => fort?.update(t), isBuilt: () => nextStep >= steps.length };
}

/** 棧橋（區域座標）：a 轉角、c 原點、x0–x1 沿橋長範圍、half 半寬、y 橋面。 */
export const CITY2_PIER = { a: -.5, c: [310, -148], x0: -9, x1: 35, half: 3.4, y: 3.71 };
export function city2PierDeck(x, z) {
  const P = CITY2_PIER, dx = x - P.c[0], dz = z - P.c[1], u = dx * Math.cos(P.a) - dz * Math.sin(P.a), v = dx * Math.sin(P.a) + dz * Math.cos(P.a);
  return u > P.x0 && u < P.x1 && Math.abs(v) < P.half ? P.y : bastionDeck(x, z); // 稜堡平台與棧橋同一層踏面
}
/** 等高線巷鋪面高（區域座標）；不在巷上回 null。 */
export function city2LaneDeck(x, z) {
  if (x < 202 || x > 330 || ellipseE(x, z) > .97 || city2RoadInfo(x, z).d < 3.4) return null;
  const t = contourT(x, z);
  for (const lt of CITY2_LANE_TS) if (Math.abs(t - lt) < (lt < 160 ? 2.2 : 1.35)) return terraceLevel(lt);
  return null;
}

// ── 世界座標入口 ─────────────────────────────────────────────────────────────
const { dx: HX, dz: HZ } = HILL_TOWN;
const moved = (o) => ({ ...o, x: o.x + HX, z: o.z + HZ });
export const HILL_COLLIDERS = CITY2_COLLIDERS.map(moved);
export const HILL_LOOKOUT = moved(CITY2_LOOKOUT);
export const HILL_PLAZA = { ...moved(CITY2_PORTAL), y: CITY2_PORTAL_Y };
export const HILL_PORT = { x: CITY2_PORT.x + HX, z: CITY2_PORT.z + HZ,
  boat: [CITY2_PORT.boat[0] + HX, CITY2_PORT.boat[1] + HZ], landing: [CITY2_PORT.landing[0] + HX, CITY2_PORT.landing[1] + HZ] };
export const HILL_INN = { ...moved(LECTIO_INN), doorX: LECTIO_INN.doorX + HX, doorZ: LECTIO_INN.doorZ + HZ };
export const HILL_MARKET = moved(LECTIO_MARKET);
export const HILL_LABOUR = moved(LECTIO_LABOUR);
export const HILL_FORGE = moved({ ...FORGE, z: FORGE.z + 3.4 }), HILL_GATE = moved(CITY2_GATE), HILL_BASTION = moved({ x: HARBOUR_BASTION.x, z: HARBOUR_BASTION.z - 3, y: HARBOUR_BASTION.y });
export const hillHeightAt = (x, z) => secondCityHeightAt(x - HX, z - HZ);
export const hillRoadInfo = (x, z) => city2RoadInfo(x - HX, z - HZ);
export const HILL_KEEP_TOP = { x: HILL_LOOKOUT.x, z: HILL_LOOKOUT.z, y: CITY2_LOOKOUT.y + KEEP.roof };
export const hillKeepDecks = (x, z) => keepDecks(x - HILL_LOOKOUT.x, z - HILL_LOOKOUT.z).map((y) => y + CITY2_LOOKOUT.y);
export const hillKeepBlocks = (x, z, nx, nz, feet) => keepBlocks(x - HILL_LOOKOUT.x, z - HILL_LOOKOUT.z, nx - HILL_LOOKOUT.x, nz - HILL_LOOKOUT.z, feet - CITY2_LOOKOUT.y);
export const inHillWalkable = (x, z) => inSecondCityWalkable(x - HX, z - HZ);
