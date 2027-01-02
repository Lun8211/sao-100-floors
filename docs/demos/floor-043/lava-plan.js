// 火境的熔岩：從火山往城裡流的幾條河、低處積的池子，還有河面結殼、走得過去的地方。
// 先算成一張「離岸多遠」的表。畫面照這張表上色，步行照同一張表擋人，畫在哪裡，人就停在哪裡。
// 不碰畫面，Node 可以直接測。
import { gate, R, step, tower } from './layout.js';
import { local, region } from './realm-plan.js';
import { vale } from './kiln-plan.js';
import { height } from './relief.js';

const { sin, cos, abs, min, max, hypot, floor, round } = Math;
// 一格兩公尺。x 往右、r 往外，和 worldPoint(3, x, r) 同一個方向。
export const CELL = 2,
  NX = 664,
  NR = 1008,
  LEFT = -NX,
  NEAR = 888;
// 表裡只記到岸邊十二公尺，再遠都一樣。
export const FAR = 12;
const turn = 3 * step;
const luck = (n) => {
  const v = sin(n * 91.7 + 4.3) * 43758.5453;
  return v - floor(v);
};
const mix = (a, b, t) => a + (b - a) * t,
  clamp = (v) => min(1, max(0, v)),
  ease = (v) => (v = clamp(v)) * v * (3 - 2 * v),
  soft = (a, b, k) => {
    const h = clamp(0.5 + (0.5 * (b - a)) / k);
    return mix(b, a, h) - k * h * (1 - h);
  };

export const volcano = { x: -46, r: tower + 720, wide: 243 };
// 走道、峽道、窯前空地和地標四周不流熔岩。傳回往裡多深，外面是負數。
export function haven(x, r) {
  const road = mix(0, vale(r), ease((r - gate) / 110)),
    wave = 1.1 * sin(r * 0.21) + 0.6 * sin(r * 0.47 + 2);
  return max(
    r < 1112 ? 6.5 + wave - abs(x - road) : -99,
    min(28 - abs(x - vale(r)), r - 1098, 1470 - r),
    34 - hypot(x + 2, r - 1482),
    21 - hypot(x + 2, r - 1514),
    25 + wave - hypot(x, r - 1540),
    236 - hypot(x - volcano.x, r - volcano.r),
  );
}

// 每條河是一串 [x, r, 半寬]，斷開的地方就是結殼的岩橋。
export const rivers = [];
export const pools = [];
function river(seed, points, wide, first = 40) {
  let part = [],
    s = 0,
    next = first;
  for (let k = 0; k < points.length; k++) {
    const [x, r] = points[k],
      tail = ease((points.length - 1 - k) / 14) * ease((k + 5) / 8),
      half = wide * (0.72 + 0.34 * sin(k * 0.31 + seed * 5) + 0.2 * sin(k * 0.83 + seed)) * (0.35 + 0.65 * tail);
    if (k) s += hypot(x - points[k - 1][0], r - points[k - 1][1]);
    if (s < next) part.push([x, r, half]);
    else {
      if (part.length > 1) rivers.push(part);
      part = [];
      // 兩端是圓的，扣掉以後還留得出七到十公尺的橋面。
      if (s > next + 2 * half + 7 + 3 * luck(seed * 9 + k)) next = s + 58 + 34 * luck(seed * 7 + k);
    }
  }
  if (part.length > 1) rivers.push(part);
}
// 出了火山腳就散開。離城越近越窄，最後停在一灘。
[
  [-0.98, 940, 6.2],
  [-0.63, 1010, 7.2],
  [-0.36, 925, 6.4],
  [-0.1, 905, 5.6],
  [0.1, 912, 5.8],
  [0.33, 930, 6.8],
  [0.6, 1035, 6.4],
  [0.95, 960, 7.4],
].forEach(([u, end, wide], k) => {
  const points = [];
  for (let r = 2058; r > end; r -= 4.5) {
    const t = (r - 900) / 1160,
      x = mix(u * 545, volcano.x + u * 165, t ** 0.85) + sin(t * 3.1) * (16 * sin(r * 0.019 + k * 2.1) + 7 * sin(r * 0.053 + k)) + 2.4 * sin(r * 0.13 + 3 * k);
    points.push([x, r]);
  }
  river(k + 1, points, wide, 34 + 30 * luck(k));
});
// 橫過入口那條路的一支，路從結殼的地方過去。
{
  const points = [];
  for (let x = 176; x > -150; x -= 4.5) points.push([x, 1034 + 13 * sin(x * 0.031) + 5 * sin(x * 0.083 + 1) + 0.09 * x]);
  river(8, points, 5.2, 70);
}
for (let u = -10; u <= 10; u++)
  for (let v = 0; v < 31; v++) {
    const n = 40 * v + u + 11;
    if (luck(n) > 0.8) continue;
    const x = 62 * (u + 0.8 * luck(n + 900) - 0.4),
      r = 905 + 64 * (v + 0.8 * luck(n + 1800)),
      size = 4.5 + 12 * luck(n + 2700) ** 1.7;
    if (!region(3, x, r, size + 16)) continue;
    // 坡上留不住，只積在平的地方。
    const lean = max(abs(height(3, false, x + 6, r) - height(3, false, x - 6, r)), abs(height(3, false, x, r + 6) - height(3, false, x, r - 6))) / 12;
    if (lean < 0.13) pools.push({ x, r, size, n });
  }
// 地標前面看得到的三灘。
pools.push({ x: -19, r: 958, size: 9, n: 21 }, { x: 24, r: 991, size: 10, n: 34 }, { x: -21, r: 1078, size: 10, n: 47 }, { x: 24, r: 915, size: 7, n: 52 });
pools.push({ x: -33, r: 1581, size: 8, n: 3 }, { x: 37, r: 1573, size: 9, n: 5 }, { x: 5, r: 1612, size: 10, n: 8 }, { x: -30, r: 1640, size: 13, n: 12 }, { x: 34, r: 1668, size: 13, n: 17 });

let depth = null;
function pour() {
  const depth = new Uint8Array(NX * NR);
  const d = new Float32Array(NX * NR).fill(FAR);
  const over = (x0, x1, r0, r1, f) => {
    const a = max(0, floor((x0 - LEFT) / CELL)),
      b = min(NX - 1, Math.ceil((x1 - LEFT) / CELL)),
      c = max(0, floor((r0 - NEAR) / CELL)),
      e = min(NR - 1, Math.ceil((r1 - NEAR) / CELL));
    for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) d[j * NX + i] = f(LEFT + i * CELL, NEAR + j * CELL, d[j * NX + i]);
  };
  for (const line of rivers)
    for (let k = 1; k < line.length; k++) {
      const [ax, ar, aw] = line[k - 1],
        [bx, br, bw] = line[k],
        ux = bx - ax,
        ur = br - ar,
        l2 = ux * ux + ur * ur,
        m = max(aw, bw) + FAR;
      over(min(ax, bx) - m, max(ax, bx) + m, min(ar, br) - m, max(ar, br) + m, (x, r, was) => {
        const t = clamp(((x - ax) * ux + (r - ar) * ur) / l2);
        return min(was, hypot(x - ax - ux * t, r - ar - ur * t) - mix(aw, bw, t));
      });
    }
  for (const p of pools) {
    const lobes = Array.from({ length: 4 }, (_, k) => {
      const a = k * 1.9 + 6.28 * luck(p.n + k * 70),
        o = k ? p.size * (0.45 + 0.5 * luck(p.n + 31 * k)) : 0;
      return [p.x + o * sin(a), p.r + o * cos(a), p.size * (k ? 0.34 + 0.3 * luck(p.n + 17 * k) : 0.66)];
    });
    const m = p.size * 1.7 + FAR;
    over(p.x - m, p.x + m, p.r - m, p.r + m, (x, r, was) => {
      let near = 99;
      for (const [lx, lr, w] of lobes) near = soft(near, hypot(x - lx, r - lr) - w, 3);
      return min(was, near);
    });
  }
  for (let j = 0; j < NR; j++)
    for (let i = 0; i < NX; i++) {
      const k = j * NX + i,
        x = LEFT + i * CELL,
        r = NEAR + j * CELL;
      let v = d[k];
      if (v < FAR) {
        v = max(v, haven(x, r));
        // 星角的邊緣和鄰區相接，不流過去。
        v = max(v, 9 - min(r - gate, ((R - r) * 651) / (R - gate) - abs(x)));
      }
      depth[k] = round(127.5 + (127.5 * max(-FAR, min(FAR, v))) / FAR);
    }
  return depth;
}
// 第一次用到才算。
export const table = () => (depth ??= pour());
// 離岸多遠：岸上是正的，熔岩裡是負的。和顯示卡讀貼圖的內插一樣。
export function shore(x, r) {
  const u = (x - LEFT) / CELL,
    v = (r - NEAR) / CELL,
    i = floor(u),
    j = floor(v);
  if (i < 0 || j < 0 || i >= NX - 1 || j >= NR - 1) return FAR;
  const depth = table(),
    a = u - i,
    b = v - j,
    k = j * NX + i;
  return ((mix(mix(depth[k], depth[k + 1], a), mix(depth[k + NX], depth[k + NX + 1], a), b) - 127.5) * FAR) / 127.5;
}
// 世界座標。n 填入往岸上的方向。
export function lavaGap(p, n) {
  const [x, r] = local(3, p),
    d = shore(x, r);
  if (n && d < 4) {
    let gx = shore(x + 0.8, r) - shore(x - 0.8, r),
      gr = shore(x, r + 0.8) - shore(x, r - 0.8);
    const l = hypot(gx, gr) || 1;
    gx /= l;
    gr /= l;
    n.x = gx * cos(turn) + gr * sin(turn);
    n.z = gx * sin(turn) - gr * cos(turn);
  }
  return d;
}
