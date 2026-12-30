// concarve.js — 第 61 层 針葉島：雕石头（2026-12-29）
//   以前路边一根岩柱只有 60 个三角形，像方盒子。这里先用「离表面几米」的算式描述一块实心的石头，再在上面铺一层干净的网格：
//     十几个平面切出大形（有棱有角）→ 一段段岩层各自进出、中间一条凹缝 → 直的裂缝 → 大小两种碎面（每一小块朝不同方向斜一点，边上是一阶）→ 小坑小包
//   远的（格子大）和近的（格子小）用同一条算式，换的时候轮廓对得上。同一块石头每次雕出来都一样（乱数从 seed 来）
import { rng } from './dmath.js';

const { min, max, abs, floor, ceil, sqrt, hypot, cos, sin, imul, PI } = Math, TAU = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const h3 = (x, y, z) => { let n = imul(x, 374761393) ^ imul(y, 668265263) ^ imul(z, 1440662683); n = imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function n3(x, y, z) {   // 平滑的杂讯 0～1
  const i = floor(x), j = floor(y), k = floor(z); x -= i; y -= j; z -= k; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  const a = mix(mix(h3(i, j, k), h3(i + 1, j, k), x), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), x), y), b = mix(mix(h3(i, j, k + 1), h3(i + 1, j, k + 1), x), mix(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), x), y); return mix(a, b, z);
}
function chip(x, y, z) {   // 碎面：空间分成一小块一小块，每块是一个斜斜的平面（约 -0.5～0.5），块跟块之间差一阶
  const i0 = floor(x - 0.5), j0 = floor(y - 0.5), k0 = floor(z - 0.5); let bd = 9, bi = 0, bj = 0, bk = 0, bx = 0, by = 0, bz = 0;
  for (let c = 0; c < 8; c++) { const i = i0 + (c & 1), j = j0 + ((c >> 1) & 1), k = k0 + (c >> 2), dx = x - i - 0.2 - 0.6 * h3(i, j, k), dy = (y - j - 0.2 - 0.6 * h3(i + 57, j, k)) * 1.25, dz = z - k - 0.2 - 0.6 * h3(i, j + 91, k), d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i; bj = j; bk = k; bx = dx; by = dy; bz = dz; } }
  return 0.75 * (h3(bi, bj, bk + 33) - 0.5) + 0.85 * ((h3(bi + 5, bj, bk) - 0.5) * bx + (h3(bi, bj + 5, bk) - 0.5) * by + (h3(bi, bj, bk + 5) - 0.5) * bz);
}
function scoop(x, y, z) {   // 贝壳状崩口：一个个浅浅的凹面，凹面跟凹面之间是利的棱；整片连着，不会有一阶一阶的坑（约 -0.4～0.5）
  const i0 = floor(x - 0.5), j0 = floor(y - 0.5), k0 = floor(z - 0.5); let v = 9;
  for (let c = 0; c < 8; c++) { const i = i0 + (c & 1), j = j0 + ((c >> 1) & 1), k = k0 + (c >> 2), a = h3(i, j, k), b = h3(i + 57, j, k), e = h3(i, j + 91, k), dx = x - i - 0.2 - 0.6 * a, dy = y - j - 0.2 - 0.6 * b, dz = z - k - 0.2 - 0.6 * e, g = 0.75 * (dx * dx + dy * dy + dz * dz) + 0.9 * ((b - 0.5) * dx + (e - 0.5) * dy + (a - 0.5) * dz) + 0.35 * h3(i, j, k + 77); if (g < v) v = g; }
  return v - 0.32;
}
// ── 一块石头的算式：回 { f(x, y, z)＝离表面几米（里面是负的）, box＝[x0, y0, z0, x1, y1, z1] }
export function pierShape(o, cx, cz, dip) {   // 岩柱：conrock.js 的清单（a 往外半厚、b 半宽、yaw、back 顶往里退几米、tp 顶剩几成粗）
  const R = rng(o.seed * 7919 + 13), ca = cos(o.yaw), sa = sin(o.yaw), H = o.y1 - o.y0, m = 6 + floor(R() * 3), a0 = R() * TAU, back = o.back || 0, tp = o.tp ?? 0.86, sz = min(o.a, o.b), nb = max(2, min(5, Math.round(H / 2.6))), A = [], T = [], D = [], G = [], top = o.y1 - dip[0] * cx - dip[1] * cz;
  for (let i = 0; i < m; i++) { const a = a0 + ((i + 0.7 * (R() - 0.5)) / m) * TAU, c = cos(a), s = sin(a); A.push([c, s, (R() - 0.6) * 0.16, (o.a * abs(c) + o.b * abs(s)) * mix(0.80, 0.97, max(abs(c), abs(s)) ** 4) * (0.94 + 0.1 * R())]); }
  for (let k = 1; k < nb; k++) T.push(o.y0 + (H * (k + 0.6 * (R() - 0.5))) / nb - dip[0] * cx - dip[1] * cz); for (let k = 0; k < nb; k++) { D.push(A.map(() => (R() - 0.5) * 0.34 * min(1.2, sz * 0.55) - (k ? 0.10 * k * R() : 0))); G.push(0.05 + 0.16 * R() * R()); }
  const E = []; for (let i = 0; i < 5; i++) { const a = R() * TAU, c = cos(a), s = sin(a), q = 0.45 + 0.75 * R(), l = 1 / hypot(1, q); E.push([c * l, q * l, s * l, (o.a * abs(c) + o.b * abs(s)) * tp * (0.52 + 0.4 * R()) * l]); }   // 顶上斜斜切掉的角
  const C = []; for (let i = 0, n = o.b > 1.6 ? 2 : 1; i < n; i++) { const a = R() * TAU; C.push([cos(a), sin(a), (R() - 0.5) * 0.3, (R() - 0.5) * sz * 1.1, 0.12 + 0.22 * R()]); }
  const base = (x, y, z) => {
    const dx = x - cx, dz = z - cz, t = cl((y - o.y0) / H), u = dx * ca + dz * sa + back * t, v = -dx * sa + dz * ca, k = mix(1.04, tp, t), ly = y - dip[0] * x - dip[1] * z; let q = 0; while (q < T.length && ly > T[q]) q++; const d0 = D[q]; let f = -99; for (let i = 0; i < m; i++) { const P = A[i], g = P[0] * u + P[1] * v + P[2] * (y - (o.y0 + H * 0.6)) - P[3] * k - d0[i]; if (g > f) f = g; }
    let j = 9; for (const e of T) j = min(j, abs(ly - e)); f += G[q] * (1 - ss(0.02, 0.22, j));   // 岩层跟岩层之间一条凹缝
    let w = ly - top; for (const e of E) { const g = e[0] * u + e[1] * (y - o.y1) + e[2] * v - e[3]; if (g > w) w = g; } return max(f, w);
  };
  const cut = (x, y, z, f) => { const dx = x - cx, dz = z - cz, u = dx * ca + dz * sa, v = -dx * sa + dz * ca; for (const c of C) { const d = abs(c[0] * u + c[1] * v + c[2] * (y - o.y0) - c[3] + 0.35 * (n3(x * 0.5, y * 0.5, z * 0.5) - 0.5)); f += c[4] * (1 - ss(0.02, 0.17, d)); } return f; }, r = hypot(o.a, o.b) * 1.12 + 0.5, ex = (back * ca) / 2, ez = (back * sa) / 2;
  return wrap(base, cut, [cx - ex - r - abs(ex), o.y0, cz - ez - r - abs(ez), cx - ex + r + abs(ex), o.y1 + 0.6 + 0.12 * r, cz - ez + r + abs(ez)], min(1.25, 0.45 + sz * 0.36), o.seed, dip);
}
export function stoneShape(o, dip, M) {   // 石头：清单里的 r＝[半长, 半高, 半宽]；M＝转法（4×4，列在前）。平面跟 conrock.js 的 stone 同一组乱数
  const R = rng(o.seed * 613 + 71), n = 9 + floor(R() * 5), C = [], [ra, rb, rc] = o.r, sm = min(ra, rb, rc), m = max(ra, rb, rc);
  for (let k = 0; k < n; k++) { const y = 1 - (2 * (k + 0.5)) / n + (R() - 0.5) * 0.3, a = k * 2.39996 + R() * 1.1, h = sqrt(max(0, 1 - y * y)), d = 0.74 + 0.26 * R(), nx = (cos(a) * h) / ra, ny = y / rb, nz = (sin(a) * h) / rc, l = 1 / hypot(nx, ny, nz); C.push([nx * l, ny * l, nz * l, d * l]); }
  const kr = sm * (o.q > 14 ? 0.10 : 0.34), base = (x, y, z) => { x -= o.x; y -= o.y; z -= o.z; const u = M[0] * x + M[1] * y + M[2] * z, v = M[4] * x + M[5] * y + M[6] * z, w = M[8] * x + M[9] * y + M[10] * z; let f = -99, g = -99; for (const c of C) { const e = c[0] * u + c[1] * v + c[2] * w - c[3]; if (e > f) { g = f; f = e; } else if (e > g) g = e; } const h = max(kr - (f - g), 0); f += (h * h) / (kr * 4); return max(f, (hypot(u / ra, v / rb, w / rc) - 1.02) * sm); };   // 水磨过的（q 小）棱角圆，刚崩的利
  return wrap(base, null, [o.x - m * 1.05 - 0.2, o.y - m * 1.05 - 0.2, o.z - m * 1.05 - 0.2, o.x + m * 1.05 + 0.2, o.y + m * 1.05 + 0.2, o.z + m * 1.05 + 0.2], min(1.2, 0.18 + 0.34 * sm) * (o.q > 11 ? 1 : 0.5), o.seed, dip);
}
function wrap(base, cut, box, A, seed, dip) {   // A＝碎面多大
  const s1 = 1 / (1.35 * max(0.4, A)), s2 = 1 / (0.5 * max(0.45, A)), q = (seed % 991) * 1.7, near = 0.55 + 0.3 * A;
  const f = (x, y, z, lite) => {
    let d = base(x, y, z); if (d > near || d < -near) return d; const ly = y - dip[0] * x - dip[1] * z, wx = 0.5 * (n3(x * 0.7 + q, y * 0.7, z * 0.7) - 0.5); if (cut) d = cut(x, y, z, d);
    d -= A * (0.42 * chip((x + wx) * s1 + q, ly * s1 * 0.8, (z - wx) * s1) + 0.16 * (n3(x * 0.55 + q, y * 0.55, z * 0.55) - 0.5)); if (!lite) d -= A * (0.11 * chip(x * s2 + q, ly * s2 * 0.85, z * s2 + 9) + 0.05 * (n3(x * 2.7, y * 2.7 + q, z * 2.7) - 0.5)); return d * 0.92;
  };
  return { f, box };
}
// ── 一段断崖／一座海蚀柱：清单里靠在一起的柱子先并成一整块（没有藏在里面的面），再一起雕：慢慢起伏 → 一层层岩层进进出出 → 大中小三种崩落面 → 海浪掏空的脚
export function cliffShape(L, dip, at) {
  const Q = L.map((o) => {
    const R = rng(o.seed * 7919 + 13), [cx, cz] = at(o.s, o.t), H = o.y1 - o.y0, m = o.flat ? 11 : o.stack ? 5 + floor(R() * 3) : 5 + floor(R() * 3), a0 = R() * TAU, A = [], E = [], tp = o.tp ?? 0.86, back = o.back || 0, lx = o.lx || 0, lz = o.lz || 0, wd = (c, s) => (o.stack ? hypot(o.a * c, o.b * s) : o.a * abs(c) + o.b * abs(s));   // 这个方向半径几米：海蚀柱照椭圆、断崖的柱子照方块
    for (let i = 0; i < m; i++) { const a = a0 + ((i + 0.6 * (R() - 0.5)) / m) * TAU, c = cos(a), s = sin(a); A.push([c, s, wd(c, s) * (o.flat ? mix(0.97, 1.01, R()) : o.stack ? mix(0.82, 1.06, R()) : mix(0.84, 0.98, max(abs(c), abs(s)) ** 4) * (0.95 + 0.09 * R()))]); }
    if (!o.flat) for (let i = 0, n = o.stack ? 7 : 5; i < n; i++) { const a = o.stack ? a0 + ((i + R()) / n) * TAU : R() * TAU, c = cos(a), s = sin(a), q = o.stack ? 0.16 + 0.75 * R() * R() + 0.2 * (1 - (o.pt || 0)) : 0.5 + 0.9 * R() + 1.2 * (1 - (o.pt || 0)) * R(), l = 1 / hypot(1, q); E.push([c * l, q * l, s * l, wd(c, s) * tp * (o.stack ? mix(0.78, 0.38, o.pt || 0) * (0.55 + 0.7 * R()) : 0.50 + 0.42 * R()) * l]); }
    return { cx, cz, H, y0: o.y0, y1: o.y1, A, E, tp, back, lx, lz, ca: cos(o.yaw), sa: sin(o.yaw), sea: o.sea ? 1 : 0, under: o.under || 0, lid: !!o.lid, r: hypot(o.a, o.b) * 1.1 + abs(back) / 2 + hypot(lx, lz) / 2, mx: cx - (cos(o.yaw) * back) / 2 + lx / 2, mz: cz - (sin(o.yaw) * back) / 2 + lz / 2 };
  });
  const flat = L.find((o) => o.flat), top = flat ? flat.y1 : 0, one = (q, x, y, z, nt) => {
    const t = cl((y - q.y0) / q.H), dx = x - q.cx - q.lx * t * t, dz = z - q.cz - q.lz * t * t, u = dx * q.ca + dz * q.sa + q.back * t, v = -dx * q.sa + dz * q.ca, k = mix(1.05, q.tp, t) * (1 - 0.15 * nt * q.sea) * (q.under ? 1 - q.under * ss(-3, 1, y) * (1 - ss(0.12, 0.52, t)) : 1); let f = -99; for (const p of q.A) { const g = p[0] * u + p[1] * v - p[2] * k; if (g > f) f = g; }
    let w = flat ? y - q.y1 : y - q.y1 - dip[0] * dx - dip[1] * dz; for (const e of q.E) { const g = e[0] * u + e[1] * (y - q.y1) + e[2] * v - e[3]; if (g > w) w = g; } if (q.lid) w = max(w, q.y0 - y); return max(f, w);
  };
  const f = (x, y, z, lite) => {
    const calm = flat ? ss(0.05, 2.2, top - y) : 1, g = (flat ? 1.0 : 2.6) * calm, wx = x + g * (n3(x * 0.075, y * 0.055, z * 0.075) - 0.5), wz = z + g * (n3(x * 0.075 + 40, y * 0.055, z * 0.075) - 0.5), nt = ss(-1.6, -0.1, y) * (1 - ss(1.0, 3.2, y)); let d = 99; for (const q of Q) { const l = hypot(wx - q.mx, wz - q.mz) - q.r; if (l > d || l > 4) { if (l < d) d = l; continue; } const e = one(q, wx, y, wz, nt); if (e < d) d = e; }
    if (d > 3 || d < -2.8) return d;
    const w = 2.2 * (n3(x * 0.06, y * 0.06, z * 0.06) - 0.5), l0 = y - dip[0] * x - dip[1] * z + w, ly = (l0 + 2.6 * sin(l0 * 0.41) + 1.1 * sin(l0 * 1.13 + 2)) / 4.4, a = floor(ly), r = ly - a, e = min(r, 1 - r) * 4, th = h3(a, 1, 5), k = ss(0.40, 0.68, n3(x * 0.07 + 7, y * 0.05, z * 0.07));   // 岩层：厚的七八米、薄的一两米；k＝这一带层理明不明显（有的地方整片直直崩下来，看不到层）
    const jt = (0.35 + 0.65 * k) * (1.2 * (h3(a, 7, 3) - 0.5) + 0.8 * (n3(x * 0.10, a * 3.7, z * 0.10) - 0.5));
    let q = jt + 2.0 * chip(x * 0.155 + 3, y * 0.062, z * 0.155) + 0.62 * chip((x + w) * 0.34, y * 0.15 + 5, (z - w) * 0.34) + 1.25 * scoop(x * 0.36 + 7, y * 0.21, z * 0.36) + 0.60 * scoop(x * 0.78, y * 0.50, z * 0.78 + 9) - k * (0.06 + 0.42 * th * th) * (1 - ss(0.03, 0.24, e)); if (!lite) q += 0.30 * scoop(x * 1.7, y * 1.2, z * 1.7 + 31) + 0.04 * (n3(x * 2.3, y * 2.3, z * 2.3) - 0.5);
    return (d - q * calm) * 0.88;
  };
  const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const q of Q) { const r = q.r + 1.8; B[0] = min(B[0], q.mx - r); B[1] = min(B[1], max(-3.4, q.y0 - (q.lid ? 1.6 : 0))); B[2] = min(B[2], q.mz - r); B[3] = max(B[3], q.mx + r); B[4] = max(B[4], q.y1 + (flat ? 0.4 : 2.4)); B[5] = max(B[5], q.mz + r); } return { f, box: B, skip: 2.5 };
}
// ── 陡坡的岩壳：地形往外长一层。k(x, z)＝这里让不让长（0～1；路、溪、瀑布旁边是 0）。全岛同一种格子、对齐，所以一块块接起来没有缝
export const TE = 0.42, TN = 43;
export function* terrainRock(i0, j0, H, keep, b, dip) {   // i0, j0＝这一块左上角是第几格；一块 TN×TN 格（18 米）
  const n = TN + 2, M = n + 4, h = new Float32Array(M * M), g = new Float32Array(n * n), G = new Float32Array(n * n), K = new Float32Array(n * n); let lo = 1e9, hi = -1e9;
  for (let k = 0; k < M; k++) { for (let i = 0; i < M; i++) h[k * M + i] = H((i0 + i - 2) * TE, (j0 + k - 2) * TE) ?? -9; if (k % 6 === 5) yield; }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const q = (k + 2) * M + i + 2, dx = (h[q + 2] - h[q - 2]) / (4 * TE), dz = (h[q + 2 * M] - h[q - 2 * M]) / (4 * TE), sl = hypot(dx, dz), a = k * n + i; G[a] = h[q]; g[a] = 1 / hypot(1, sl); const w = ss(9, 4, h[q]), s = ss(mix(0.72, 0.50, w), mix(1.15, 0.85, w), sl); K[a] = s > 0 && h[q] > 1.2 ? s * keep((i0 + i) * TE, (j0 + k) * TE) : 0; if (K[a] > 0) { lo = min(lo, h[q]); hi = max(hi, h[q]); } }
  if (hi < lo) return; yield; const at = (F, x, z) => { const u = cl(x / TE - i0, 0, n - 1.001), w = cl(z / TE - j0, 0, n - 1.001), i = floor(u), k = floor(w), p = u - i, r = w - k, q = k * n + i; return (F[q] * (1 - p) + F[q + 1] * p) * (1 - r) + (F[q + n] * (1 - p) + F[q + n + 1] * p) * r; };
  const f = (x, y, z) => {
    let d = (y - at(G, x, z)) * at(g, x, z); if (d > 1.7 || d < -1.5) return d; const k = at(K, x, z); d -= mix(-0.75, 0.46, k); if (k <= 0) return d;
    const w = 1.6 * (n3(x * 0.13, y * 0.13, z * 0.13) - 0.5), ly = (y - dip[0] * x - dip[1] * z + w) / 1.9, a = floor(ly), r = ly - a, jt = 0.55 * (h3(a, 7, 3) - 0.5) + 0.35 * (n3(x * 0.21, a * 3.7, z * 0.21) - 0.5), e = min(r, 1 - r) * 1.9;   // 岩层：一层进一层出，中间一条缝
    d -= k * (jt + 0.62 * chip((x + w) * 0.42, ly * 0.62, (z - w) * 0.42) + 0.20 * chip(x * 1.25, ly * 1.5, z * 1.25 + 9) + 0.30 * (n3(x * 0.33, y * 0.33, z * 0.33) - 0.5) + 0.07 * (n3(x * 2.3, y * 2.3, z * 2.3) - 0.5) - (0.05 + 0.2 * h3(a, 1, 5)) * (1 - ss(0.03, 0.26, e))); return d * 0.9;
  };
  const y0 = floor((lo - 1.4) / TE) * TE; yield* carveRock({ f, box: [i0 * TE, y0, j0 * TE, (i0 + n - 1) * TE - 1e-4, hi + 2.2, (j0 + n - 1) * TE - 1e-4], shell: (i, k) => [G[k * n + i], g[k * n + i], K[k * n + i]] }, TE, null, b, 0);
}
// ── 铺网格：把盒子切成 e 米一格，表面穿过的格子放一个点，再连起来（surface nets）。gy(x,z)＝地多高，埋在土里半米以下的不要。写成生成器，叫的人自己决定什么时候让开
const N = [0, 0, 0], ED = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
export function* carveRock(S, e, gy, b, wet) {
  const [x0, yb, z0, x1, y1, z1] = S.box, nx = ceil((x1 - x0) / e) + 1, nz = ceil((z1 - z0) / e) + 1, lite = e > 0.5, G = new Float32Array(nx * nz); let gl = 1e9; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const g = S.shell ? S.shell(i, k)[0] : gy ? gy(x0 + i * e, z0 + k * e) ?? -9 : -99; G[k * nx + i] = g; gl = min(gl, g); if (i === 0 && k % 6 === 5) yield; }
  const y0 = S.shell ? yb : max(yb, gl - 0.7), ny = ceil((y1 - y0) / e) + 1; if (ny < 2) return; const L = nx * nz, F = new Float32Array(L * ny).fill(9), V = new Int32Array(L * ny).fill(-1); yield;
  // S.skip：先四格四格粗看一次，离表面 skip 米以上的整块不用细算（断崖一段有几十万格，八成在空中或石头里面）
  const bx = ceil(nx / 4), bz = ceil(nz / 4), M = S.skip ? new Uint8Array(bx * bz * ceil(ny / 4)) : null; if (M) for (let j = 0, q = 0; j < ny; j += 4) for (let k = 0; k < nz; k += 4) { for (let i = 0; i < nx; i += 4, q++) { const v = S.f(x0 + (i + 1.5) * e, y0 + (j + 1.5) * e, z0 + (k + 1.5) * e, true), w = S.skip + e; M[q] = v > w ? 1 : v < -w ? 2 : 0; } yield; }
  for (let j = 0; j < ny; j++) { const y = y0 + j * e; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) F[j * L + k * nx + i] = M && M[((j >> 2) * bz + (k >> 2)) * bx + (i >> 2)] ? (M[((j >> 2) * bz + (k >> 2)) * bx + (i >> 2)] === 1 ? 9 : -9) : S.shell && abs((y - G[k * nx + i]) * S.shell(i, k)[1]) > 1.6 ? (y > G[k * nx + i] ? 9 : -9) : !S.shell && y < G[k * nx + i] - 0.75 - e ? -9 : S.f(x0 + i * e, y, z0 + k * e, lite), i === 0 && k % 12 === 11 && (yield); }
  const g3 = (x, y, z, h) => { const a = S.f(x + h, y - h, z - h, lite), c = S.f(x - h, y - h, z + h, lite), d = S.f(x - h, y + h, z - h, lite), q = S.f(x + h, y + h, z + h, lite); N[0] = a - c - d + q; N[1] = -a - c + d + q; N[2] = -a + c - d + q; const l = 1 / (hypot(N[0], N[1], N[2]) || 1); N[0] *= l; N[1] *= l; N[2] *= l; };
  const O = [0, 1, nx, nx + 1, L, L + 1, L + nx, L + nx + 1]; let cnt = 0;
  for (let j = 0; j + 1 < ny; j++) for (let k = 0; k + 1 < nz; k++) for (let i = 0; i + 1 < nx; i++) {
    const q = j * L + k * nx + i; let s = 0; for (let c = 0; c < 8; c++) if (F[q + O[c]] < 0) s++; if (!s || s === 8) continue; let px = 0, py = 0, pz = 0, n = 0;
    for (let c = 0; c < 24; c += 2) { const a = ED[c], d = ED[c + 1], fa = F[q + O[a]], fd = F[q + O[d]]; if (fa < 0 === fd < 0) continue; const t = fa / (fa - fd); px += mix(a & 1, d & 1, t); pz += mix((a >> 1) & 1, (d >> 1) & 1, t); py += mix(a >> 2, d >> 2, t); n++; }
    let x = x0 + (i + px / n) * e, y = y0 + (j + py / n) * e, z = z0 + (k + pz / n) * e; if (S.shell ? (y - G[k * nx + i]) * S.shell(i, k)[1] < -0.5 : y < G[k * nx + i] - 0.6 - e) continue;
    const h = lite ? e * 0.35 : S.skip ? e * 0.42 : min(0.09, e * 0.3); g3(x, y, z, h); for (let r = 0; r < 2; r++) { const d = cl(S.f(x, y, z, lite), -0.45 * e, 0.45 * e); x -= N[0] * d; y -= N[1] * d; z -= N[2] * d; } g3(x, y, z, h);   // 推到真正的表面上
    const d = 0.22, c1 = cl((S.f(x - N[0] * d, y - N[1] * d, z - N[2] * d, lite) + d) / d), c2 = cl((d - S.f(x + N[0] * d, y + N[1] * d, z + N[2] * d, lite)) / d); V[q] = b.p.length / 3; b.p.push(x, y, z); b.n.push(N[0], N[1], N[2]); b.w.push(wet); b.c.push(cl(0.5 + 0.75 * c1 - 0.75 * c2)); if (++cnt % 160 === 0) yield;
  }
  const P = b.p, l2 = (i, j) => { i *= 3; j *= 3; return (P[i] - P[j]) ** 2 + (P[i + 1] - P[j + 1]) ** 2 + (P[i + 2] - P[j + 2]) ** 2; };
  const quad = (a, c, d, g, fl) => { a = V[a]; c = V[c]; d = V[d]; g = V[g]; if (a < 0 || c < 0 || d < 0 || g < 0) return; const s = l2(a, d) < l2(c, g); if (!fl) { if (s) b.i.push(a, d, c, a, g, d); else b.i.push(a, g, c, c, g, d); } else if (s) b.i.push(a, c, d, a, d, g); else b.i.push(a, c, g, c, d, g); };
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const q = j * L + k * nx + i, s = F[q] < 0; if (i + 1 < nx && j && k && s !== F[q + 1] < 0) quad(q - L - nx, q - nx, q, q - L, s); if (j + 1 < ny && i && k && s !== F[q + L] < 0) quad(q - nx - 1, q - 1, q, q - nx, s); if (k + 1 < nz && i && j && s !== F[q + nx] < 0) quad(q - L - 1, q - L, q, q - 1, s);
  }
}

export { n3, h3, chip, scoop };   // rockcarve.js（无名小岛）也用
