// 第 85 層場景資料（原創布局提案）。純資料與幾何函式，不依賴 three.js，供 scripts/test_floor_085.mjs 檢查。
// 座標：轉移門廣場為原點，x 向東、y 向北（公尺）。three.js 世界座標為 (x, 高度, -y)。

// minigames：生活技能（釣魚、採藥、採礦、煉金），載入 docs/shared/minigames
export const FLOOR = { number: 85, title: '尼德拉特與清流石窟', center: { x: 0, y: 700 }, radius: 900, minigames: true };

export const NODES = [
  { id: 'nidrat', n: 1, name: '尼德拉特·轉移門廣場', short: '尼德拉特', x: 0, y: 0, safe: true },
  { id: 'shroud', n: 2, name: '霧天之陰伏森道', short: '霧林道', x: -200, y: 220 },
  { id: 'bounty', n: 3, name: '喧響豐饒林道', short: '豐饒林道', x: -450, y: 490 },
  { id: 'maze', n: 4, name: '惑人彷徨迷樹', short: '迷樹', x: -240, y: 740 },
  { id: 'lake', n: 5, name: '幻燈搖曳湖畔', short: '幻燈湖畔', x: 105, y: 830 },
  { id: 'passage', n: 6, name: '盈滿流水迴廊', short: '流水迴廊', x: 100, y: 1120 },
  { id: 'grotto', n: 7, name: '清流石窟·入口', short: '石窟入口', x: 0, y: 1270 },
  { id: 'sluice', n: 8, name: '清流石窟·水流機關房', short: '水流機關房', x: -110, y: 1350 },
  { id: 'hall', n: 9, name: '三頭漩渦·圓形石廳', short: 'Boss 房', x: -160, y: 1440 },
];

/** 傳送與倒下後站起來的地方：節點往路線來向退幾步，面向前進的方向 */
export function landing(n) {
  const off = n.id === 'nidrat' ? 14 : n.id === 'hall' ? 18 : 6, i = NODES.indexOf(n), prev = NODES[Math.max(0, i - 1)];
  const dx = n.x - prev.x, dy = n.y - prev.y, L = Math.hypot(dx, dy) || 1;
  return { x: n.x - (i ? dx / L : 0) * off, y: n.y - (i ? dy / L : -1) * off, yaw: i ? Math.atan2(dx, dy) : Math.PI };
}

// 版圖 map.png 像素換算：圖心 (600,680)，0.6 px/m，門在 (600,1100)。
const px = (p) => p.map(([a, b]) => ({ x: Math.round((a - 600) / 0.6), y: Math.round((1100 - b) / 0.6) }));

export const LAKE = px([
  [725, 388], [770, 390], [820, 430], [870, 490], [915, 580], [960, 630], [1000, 700], [992, 780],
  [945, 855], [940, 940], [905, 1020], [855, 1105], [788, 1170], [758, 1166], [705, 1130], [682, 1080],
  [690, 1022], [760, 960], [800, 880], [782, 780], [735, 705], [692, 640], [700, 570], [738, 505], [732, 440],
]);

// 北側岩山（石窟所在），版圖灰色區
export const RIDGE = px([
  [280, 245], [530, 160], [780, 168], [828, 235], [700, 300], [600, 362], [350, 356],
]);

export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function segDist(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}

export function polyEdgeDist(x, y, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(x, y, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

// 正值在多邊形外，負值在內
export const signedDist = (x, y, poly) => (pointInPoly(x, y, poly) ? -1 : 1) * polyEdgeDist(x, y, poly);

// 路線：節點間加入少量彎折，讓林道不是直線
function buildRoute() {
  const pts = [];
  for (let i = 0; i < NODES.length - 1; i++) {
    const a = NODES[i], b = NODES[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(2, Math.round(len / 24));
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    const amp = i >= 5 ? 0 : 9;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const w = Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 3 + i) * amp;
      pts.push({ x: a.x + (b.x - a.x) * t + nx * w, y: a.y + (b.y - a.y) * t + ny * w });
    }
  }
  const last = NODES[NODES.length - 1];
  pts.push({ x: last.x, y: last.y });
  return pts;
}
export const ROUTE = buildRoute();

export function routeDist(x, y) {
  let d = Infinity;
  for (let i = 0; i < ROUTE.length - 1; i++) d = Math.min(d, segDist(x, y, ROUTE[i], ROUTE[i + 1]));
  return d;
}

// 流水迴廊：湖畔到迴廊的直線上鋪橋（models.js，每 8 公尺一節）。head、tail 是橋的兩端，road 是石板引道的起點；
// s 沿橋、o 橫向（公尺，從湖畔節點量）。這一段土路偏在橋旁，會被當成正路，不畫；可走範圍與地形高低仍照 ROUTE
export const PASSAGE = (() => {
  const a = NODES.find((n) => n.id === 'lake'), b = NODES.find((n) => n.id === 'passage'), L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const head = (b.y - 76 - a.y) / uy - 4, tail = (b.y + 4 - a.y) / uy + 4;
  return { ux, uy, head, tail, road: head - 45, stair: head - 1.52, foot: tail + 1.52, join: tail + 12, to: (x, y) => [(x - a.x) * ux + (y - a.y) * uy, (y - a.y) * ux - (x - a.x) * uy], at: (s, o) => ({ x: a.x + ux * s - uy * o, y: a.y + uy * s + ux * o }) };
})();
/** 北邊踏階腳下彎向土路的石板路：中線的點，最後一點落在土路上 */
export const NORTH_PATH = (() => {
  const { foot, join, to, at } = PASSAGE, on = ROUTE.map((p) => to(p.x, p.y)), i = on.findIndex(([s, o], k) => k && on[k - 1][0] < join && s >= join && Math.abs(o) < 60), [s0, o0] = on[i - 1], [s1, o1] = on[i], L = Math.hypot(s1 - s0, o1 - o0), u = (s1 - s0) / L, v = (o1 - o0) / L, end = o0 + (o1 - o0) * (join - s0) / (s1 - s0);
  const S = [foot, foot + 4, join - u * 4, join], O = [0, 0, end - v * 4, end], mix = (q, t) => q[0] * (1 - t) ** 3 + 3 * q[1] * t * (1 - t) ** 2 + 3 * q[2] * t * t * (1 - t) + q[3] * t ** 3;
  return Array.from({ length: 13 }, (_, k) => at(mix(S, k / 12), mix(O, k / 12)));
})();
export function northPathDist(x, y) {
  const s = PASSAGE.to(x, y)[0]; if (s < PASSAGE.tail || s > PASSAGE.join + 4) return Infinity;
  return Math.min(...NORTH_PATH.slice(1).map((b, i) => { const a = NORTH_PATH[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(a.x + dx * t - x, a.y + dy * t - y); }));
}
const ramp = (e0, e1, v) => Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
/** 這裡的土路畫幾分：1 照畫，0 是草地 */
export function dirtShown(x, y) {
  const [s, o] = PASSAGE.to(x, y); if (Math.abs(o) > 60) return 1;
  return Math.max(1 - ramp(PASSAGE.road - 3, PASSAGE.road + 5, s), ramp(PASSAGE.join - 4, PASSAGE.join, s));
}
/** 站在石板引道、踏階或橋面上 */
export function onPaving(x, y) { const [s, o] = PASSAGE.to(x, y); return (s > PASSAGE.road && s < PASSAGE.foot && Math.abs(o) < 2.3) || northPathDist(x, y) < 1.9; }
/** 看得到的路：ROUTE 過橋那段拉到橋中央，下了踏階沿石板路回到土路。地圖與目標標記照這條走 */
export const WAY = (() => {
  const on = ROUTE.map((p) => { const [s, o] = PASSAGE.to(p.x, p.y); return Math.abs(o) < 20 && s > PASSAGE.road && s < PASSAGE.join; }), last = on.lastIndexOf(true);
  return ROUTE.flatMap((p, i) => { const s = PASSAGE.to(p.x, p.y)[0]; return !on[i] ? [p] : [...(s < PASSAGE.tail ? [PASSAGE.at(s, 0)] : []), ...(i === last ? NORTH_PATH : [])]; });
})();

/** 迷樹一帶固定的樹：第一棵是中央地標，其餘是外圈兩環樹牆。正路上不種；扭樹往外斜，離路 16 公尺外才種，不在路上搭成拱門。s 為模型倍率，ry 為模型 +x（扭樹斜出去的那邊）的朝向 */
export const MAZE_TREES = (() => {
  const m = NODES.find((n) => n.id === 'maze'), out = [{ x: m.x + 6, y: m.y + 10, kind: 'tree_twist', s: 2.2, ry: Math.atan2(10, 6) }];
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.28 + ring * 0.2, d = 36 + ring * 20, x = m.x + Math.cos(a) * d, y = m.y + Math.sin(a) * d, road = routeDist(x, y);
    if ((i + ring * 5) % 6 === 0 || road < 5) continue;
    out.push({ x, y, kind: road < 16 || i % 5 === 0 ? 'tree_oak' : 'tree_twist', s: 1.15 + (i % 4) * 0.08, ry: a + Math.sin(i * 2.4) * 0.6 });
  }
  return out;
})();

export const routeLength = () => {
  let s = 0;
  for (let i = 0; i < NODES.length - 1; i++) s += Math.hypot(NODES[i + 1].x - NODES[i].x, NODES[i + 1].y - NODES[i].y);
  return s;
};

export const inDisc = (x, y, m = 0) => Math.hypot(x - FLOOR.center.x, y - FLOOR.center.y) <= FLOOR.radius - m;

const smooth = (e0, e1, v) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// 石窟走廊（7→8→9）在岩山中切出的谷道
const CAVE = NODES.slice(6);
export function caveDist(x, y) {
  return Math.min(segDist(x, y, CAVE[0], CAVE[1]), segDist(x, y, CAVE[1], CAVE[2]), Math.hypot(x - CAVE[2].x, y - CAVE[2].y) - 30);
}

export const WATER_LEVEL = -1.2;

// 石窟入口峽谷路面（grotto-gate-kit 地形提案）：緩降到 3.3 m、平 4 m，再以石階升到 6.25 m 門前平台
const GATE_ROAD = { s1: 96, low: 3.3, s2: 150, s3: 154, s4: 167, top: 6.25 };
function canyonRoad(s, raw, raw96) {
  const P = GATE_ROAD;
  if (s <= P.s1) return raw;
  if (s <= P.s2) return raw96 + (P.low - raw96) * smooth(P.s1, P.s2, s);
  if (s <= P.s3) return P.low;
  if (s <= P.s4) return P.low + (P.top - P.low) * smooth(P.s3, P.s4, s);
  return P.top;
}

// 地形高度（公尺）
// 石窟入口峽谷：路旁 16 公尺內壓到路面高度，讓崖壁而非地形隆起框住路
export function heightAt(x, y) {
  const h = rawHeight(x, y), P = NODES[5], G = NODES[6];
  const dx = G.x - P.x, dy = G.y - P.y, t = ((x - P.x) * dx + (y - P.y) * dy) / (dx * dx + dy * dy);
  if (t < 0.4 || t > 1.08) return h;
  const d = segDist(x, y, P, G);
  if (d > 16) return h;
  const len = Math.hypot(dx, dy), raw96 = rawHeight(P.x + dx * (GATE_ROAD.s1 / len), P.y + dy * (GATE_ROAD.s1 / len));
  const w = smooth(16, 9, d) * smooth(0.4, 0.55, t), road = canyonRoad(t * len, rawHeight(P.x + dx * t, P.y + dy * t), raw96);
  return h + (Math.min(h, road + 0.15) - h) * w;
}
function rawHeight(x, y) {
  let h = 2.2 * Math.sin(x * 0.011 + 1.3) * Math.cos(y * 0.009) + 1.4 * Math.sin((x + y) * 0.023) + 0.6 * Math.cos(x * 0.05 - y * 0.041);
  // 東北緩升、西南略低
  h += (y - 700) * 0.006;
  // 湖盆
  const ld = signedDist(x, y, LAKE);
  if (ld < 18) h = h * smooth(-2, 18, ld) + (WATER_LEVEL - 1 - 5 * smooth(0, -60, ld)) * (1 - smooth(-2, 18, ld));
  // 岩山
  const rd = signedDist(x, y, RIDGE);
  if (rd < 40) h += 46 * smooth(40, -50, rd) * (0.85 + 0.15 * Math.sin(x * 0.07) * Math.cos(y * 0.05));
  // 外緣隆起
  const r = Math.hypot(x - FLOOR.center.x, y - FLOOR.center.y);
  h += 14 * smooth(FLOOR.radius - 70, FLOOR.radius, r);
  // 路面與節點整平
  const rt = routeDist(x, y);
  const flat = smooth(14, 3, rt);
  let base = h;
  for (const n of NODES) {
    const d = Math.hypot(x - n.x, y - n.y);
    const pad = n.id === 'nidrat' ? 70 : n.id === 'hall' ? 34 : 18;
    base = base * smooth(pad * 0.6, pad * 1.4, d) + nodeBase(n) * (1 - smooth(pad * 0.6, pad * 1.4, d));
  }
  h = base;
  const cd = caveDist(x, y);
  if (cd < 26) h = h * smooth(8, 26, cd) + caveFloor(x, y) * (1 - smooth(8, 26, cd));
  // 圓廳：整片地坪壓平到崖壁環外（半徑 44 內），前景不再露出隆起地形
  const hd = Math.hypot(x - NODES[8].x, y - NODES[8].y);
  if (hd < 52) h = h * smooth(44, 52, hd) + caveFloor(x, y) * (1 - smooth(44, 52, hd));
  return h * (1 - flat * 0.6) + routeH(x, y) * flat * 0.6;
}

function nodeBase(n) { return n.id === 'nidrat' ? 0.6 : n.id === 'lake' ? 0.4 : n.n >= 7 ? 6 : 1; }
function caveFloor() { return 6; }
function routeH(x, y) { return 1.2 * Math.sin(x * 0.011 + 1.3) * Math.cos(y * 0.009) + (y - 700) * 0.004 + (y > 1180 ? 4 : 0); }

export const ZONE_RADIUS = 70;
export function nearestNode(x, y) {
  let best = NODES[0], bd = Infinity;
  for (const n of NODES) { const d = Math.hypot(x - n.x, y - n.y); if (d < bd) { bd = d; best = n; } }
  return { node: best, dist: bd };
}

// 可行走：圓盤內、不在湖水深處、不在岩山（谷道除外）
export function walkable(x, y) {
  if (!inDisc(x, y, 25)) return false;
  if (signedDist(x, y, LAKE) < -3) return false;
  if (signedDist(x, y, RIDGE) < -12 && caveDist(x, y) > 14 && routeDist(x, y) > 6) return false;
  return true;
}

// 簡易確定性亂數
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 各區樹種：shroud 高直針葉、bounty 闊葉、maze 扭曲迷樹
export function treeKind(x, y) {
  const { node } = nearestNode(x, y);
  if (node.id === 'bounty') return 'broad';
  if (node.id === 'maze') return 'twist';
  if (node.id === 'shroud' || node.id === 'nidrat') return 'pine';
  return (Math.floor(x * 0.13) + Math.floor(y * 0.11)) % 3 === 0 ? 'broad' : 'pine';
}

// 湖岸燈花：沿湖西岸、岸外 2~9 公尺
export function lanternSpots(count = 900, seed = 85) {
  const r = rng(seed), out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const i = Math.floor(r() * LAKE.length);
    const a = LAKE[i], b = LAKE[(i + 1) % LAKE.length];
    const t = r();
    const x0 = a.x + (b.x - a.x) * t, y0 = a.y + (b.y - a.y) * t;
    const ang = r() * Math.PI * 2, rad = 2 + r() * 10;
    const x = x0 + Math.cos(ang) * rad, y = y0 + Math.sin(ang) * rad;
    const sd = signedDist(x, y, LAKE);
    if (sd < 1.5 || sd > 10 || !inDisc(x, y, 30) || routeDist(x, y) < 3) continue;
    out.push({ x, y, hue: r() });
  }
  return out;
}
