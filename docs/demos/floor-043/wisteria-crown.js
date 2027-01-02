// 紫藤的樹形：一根絞起來的主幹，一層一層往外分枝，每根枝頭托著一團花冠。中間最高，往外一階一階低下去，邊緣參差，有的伸過城牆，有的縮在裡面。
// 只有數字。花冠底面多高、哪裡有花，全部從這裡算，再烘成一張小圖給著色器查。
import { gate, step } from './layout.js';

const { sin, cos, abs, min, max, hypot, floor, exp, sqrt, PI } = Math;
const TAU = PI * 2;
// 不用 sin 取亂數，和 wisteria-plan.js 的起伏同一種做法。
const part = (x) => x - floor(x);
const hash = (i, j) => {
  const a = part(i * 0.7548777 + j * 0.5698403 + 0.137);
  return part(a * (a + 7.31) * 13.7);
};
export const noise = (x, z) => {
  const i = floor(x),
    j = floor(z);
  let u = x - i,
    v = z - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash(i, j),
    b = hash(i + 1, j),
    c = hash(i, j + 1),
    d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
// 望塔街的方向。最外圈在這裡空出一個灣口，孤塔就站在兩團花冠中間。
export const BAY = { from: 700, half: 96 };
const inBay = (x, z, R) => {
  const u = x * sin(step) - z * cos(step),
    v = abs(x * cos(step) + z * sin(step));
  return u > BAY.from - 20 && v < BAY.half + R * 0.86;
};
// 花冠團：under 是底面高度，top 是頂，R 是半徑，tier 從樹心往外數。
export const lobes = [];
const put = (tier, a, r, R, under, top, more) => lobes.push({ id: lobes.length, tier, a, r, x: r * sin(a), z: -r * cos(a), R, under, top, ...more });
for (let k = 0; k < 5; k++) put(0, (k + 0.3) * (TAU / 5), 84, 106, 206 + 8 * hash(k, 1), [350, 328, 356, 340, 320][k]);
// 每一層的起頭都對著望塔街，街的正上方才排得出一道由高到低的拱頂。
const tiers = [
  [1, 7, 226, 134, 172, 332],
  [2, 11, 404, 136, 128, 272],
  [3, 15, 588, 134, 94, 206],
  [4, 21, 772, 126, 66, 142],
];
for (const [t, n, r, R, under, top] of tiers)
  for (let k = 0; k < n; k++) {
    const on = k === 0 && t < 4,
      j = (q) => (on ? 0 : hash(k + 1, t * 7 + q) - 0.5),
      a = step + ((k + (t === 4 ? 0.5 : 0)) / n) * TAU + (j(1) * 0.34 * TAU) / n,
      rr = on ? r - (t === 3 ? 26 : 0) : r + j(2) * (t === 4 ? 96 : 54),
      size = R * (1 + 0.26 * j(3)),
      x = rr * sin(a),
      z = -rr * cos(a);
    if (t === 4 && inBay(x, z, size)) continue;
    put(t, a, rr, size, under + 14 * j(4) + (on ? [0, 0, 0, 28][t] : 0), top + 34 * j(5) + (on ? [0, 0, 0, 14][t] : 0));
  }
// 灣口兩邊各一團，像把門的。
for (const s of [-1, 1]) {
  const u = 776,
    v = s * 196,
    x = u * sin(step) + v * cos(step),
    z = -u * cos(step) + v * sin(step);
  put(4, Math.atan2(x, -z), hypot(x, z), 116, 70, 150);
}
// 五個牆角是氣根落地長出來的子樹，比母樹矮一截，和母樹的花挨在一起。
for (let i = 0; i < 5; i++) {
  const a = (i + 0.5) * step + 0.05 * (hash(i, 40) - 0.5),
    r = 952 + 20 * hash(i, 41);
  put(5, a, r, 104, 54, 128 + 18 * hash(i, 42));
  put(5, a + (i % 2 ? 0.1 : -0.1), r - 74, 78, 50, 104);
}
// 這一點有沒有花：大於零就在某一團的範圍裡。
const near = (x, z) => {
  const list = [];
  for (const o of lobes) {
    const d = hypot(x - o.x, z - o.z);
    if (d < o.R * 1.5) list.push([o, d / o.R]);
  }
  return list;
};
export function crown(x, z) {
  let sum = 0,
    all = 0,
    best = -1;
  for (const [o, d] of near(x, z)) {
    const s = 1 - d,
      w = exp(8 * s);
    // 每一團的底面像一把撐開的傘，中間高，邊上垂。
    sum += w * (o.under + 0.2 * o.R * max(-0.4, 1 - d * d));
    all += w;
    best = max(best, s);
  }
  const low = all ? sum / all : 60;
  // 六百公尺以內枝葉交疊，團和團之間不漏天；再往外才看得到一道一道的天光。
  const r = hypot(x, z),
    t = min(1, max(0, (r - 560) / 150));
  return [low + 9 * (noise(x / 47, z / 47) - 0.5), best > -0.45 ? best + 0.34 * (1 - t * t * (3 - 2 * t)) : best];
}
export const canopy = (x, z) => crown(x, z)[0];
export const cover = (x, z) => crown(x, z)[1];
// 枝：每一團接到裡面那一層最近的一團，樹心那五團接主幹。
export const parentOf = (o) => {
  if (!o.tier) return null;
  let best = null,
    far = 1e9;
  for (const q of lobes) {
    if (q.tier !== (o.tier === 5 ? 4 : o.tier - 1) && !(o.tier === 5 && q.tier === 5 && q.r < o.r - 30)) continue;
    const d = hypot(q.x - o.x, q.z - o.z);
    if (d < far) ((far = d), (best = q));
  }
  return best;
};
// 烘成圖：一格約六公尺，存底面高度（減一百五）和有沒有花。
export const MAP = { size: 384, wide: 2400 };
export function bake() {
  const { size, wide } = MAP,
    out = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [h, c] = crown(((i + 0.5) / size - 0.5) * wide, ((j + 0.5) / size - 0.5) * wide),
      k = (j * size + i) * 4;
    out[k] = h - 150;
    out[k + 1] = c;
  }
  return out;
}
// 花團的外形：每一團一個大球面，上面再長一圈一圈小團。底下貼著花冠底面收平，只有伸出邊緣的那些才露出圓圓的肚子。
export function puffs() {
  const tufts = [],
    p = [],
    n = [],
    q = [],
    idx = [];
  const add = (cx, cy, cz, rx, ry, seg, rows, seed, o) => {
    const base = p.length / 3,
      P = [],
      flat = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU,
        b = (j / rows) * PI,
        s = sin(b),
        d = [s * sin(a), cos(b), s * cos(a)],
        w = 1 + 0.34 * (noise(d[0] * 2.6 + seed, d[2] * 2.6 + d[1] * 2.1 + seed * 3) - 0.5),
        x = cx + d[0] * rx * w,
        z = cz + d[2] * rx * w;
      let y = cy + d[1] * ry * w;
      const [h, c] = crown(x, z);
      // 在花冠底面上方的，肚子收平；懸在邊緣外的，照樣圓。
      flat.push(y < h + 7 && c > 0.13);
      if (y < h + 7) y = c > 0.13 ? h + 7 : y + (h + 7 - y) * max(0, c / 0.13);
      P.push([x, y, z]);
      // 越靠近團頂越亮。
      q.push(max(0, min(1, (y - o.under) / (o.top - o.under))), seed, (i / seg) * max(8, floor((TAU * rx) / 2.3)));
    }
    for (const v of P) p.push(...v);
    const N = P.map(() => [0, 0, 0]);
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const A = j * (seg + 1) + i,
        B = A + seg + 1;
      for (const [e, f, g] of [[A, B, A + 1], [A + 1, B, B + 1]]) {
        // 收平的肚子被底面擋住，看不到，不畫。
        if (!(flat[e] && flat[f] && flat[g])) idx.push(base + e, base + f, base + g);
        const u = P[f].map((v, k) => v - P[e][k]),
          v = P[g].map((t, k) => t - P[e][k]),
          c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for (const t of [e, f, g]) for (let k = 0; k < 3; k++) N[t][k] += c[k];
      }
    }
    // 接縫兩邊的法線合起來。
    for (let j = 0; j <= rows; j++) {
      const A = N[j * (seg + 1)],
        B = N[j * (seg + 1) + seg];
      for (let k = 0; k < 3; k++) A[k] = B[k] = A[k] + B[k];
    }
    for (const v of N) {
      const l = hypot(...v) || 1;
      n.push(v[0] / l, v[1] / l, v[2] / l);
    }
  };
  // 團面上一片一片垂下來的花串，上面那片蓋住下面那片的頭，像羽毛。
  const shingle = (cx, cy, cz, rx, ry, o, many, seed) => {
    for (let k = 0; k < many; k++) {
      const up = 0.86 - 1.12 * ((k + 0.5) / many),
        a = k * 2.39996 + seed,
        s = sqrt(1 - up * up),
        x = cx + sin(a) * s * rx * 1.07,
        z = cz + cos(a) * s * rx * 1.07,
        y = cy + up * ry * 1.08,
        [h, c] = crown(x, z);
      if (c > 0.05 && y < h + 9) continue;
      // 被別團蓋住的不掛。
      if (lobes.some((q) => q !== o && ((x - q.x) / (q.R * 0.9)) ** 2 + ((z - q.z) / (q.R * 0.9)) ** 2 + ((y - q.under - 0.16 * (q.top - q.under)) / (0.68 * (q.top - q.under))) ** 2 < 0.86)) continue;
      const w = (o.tier > 3 ? 12 : 18) + 8 * hash(k, o.id);
      tufts.push([x, y + 2, z, a, w, w * (0.95 + 0.6 * hash(o.id, k)), seed + k, max(0, min(1, (y - o.under) / (o.top - o.under)))]);
    }
  };
  // 人在樹底下時，中間那兩層的外側怎樣都看不到。排在最後，畫的時候就能整段跳過。
  let seen = 0,
    hung = 0;
  for (const o of [...lobes].sort((a, b) => (a.tier === 1 || a.tier === 2) - (b.tier === 1 || b.tier === 2))) {
    if (!hung && (o.tier === 1 || o.tier === 2)) ((seen = idx.length), (hung = tufts.length));
    const T = o.top - o.under,
      cy = o.under + 0.16 * T,
      ry = 0.72 * T;
    add(o.x, cy, o.z, o.R * 0.94, ry, 26, 14, o.id * 1.7, o);
    shingle(o.x, cy, o.z, o.R * 0.94, ry, o, o.tier > 3 ? 120 : 34, o.id * 1.7);
    // 向日葵的排法，密密地蓋滿上半面。
    const m = o.tier === 0 ? 15 : o.tier === 5 ? 10 : 12;
    for (let k = 0; k < m; k++) {
      const t = (k + 0.5) / m,
        a = k * 2.39996 + o.id,
        r = sqrt(t) * 0.96,
        up = sqrt(max(0, 1 - r * r)),
        s = (0.3 + 0.13 * hash(k, o.id)) * (1.08 - 0.25 * t);
      const at = [o.x + sin(a) * r * o.R * 0.94, cy + up * ry * 0.96, o.z + cos(a) * r * o.R * 0.94, o.R * s, min(o.R * s * 0.82, T * 0.42)];
      add(...at, 14, 9, k * 0.9 + o.id * 2.3, o);
      shingle(...at, o, o.tier > 3 ? 34 : 11, k * 0.9 + o.id * 2.3);
    }
  }
  return { p, n, q, idx, tufts, seen, hung };
}
