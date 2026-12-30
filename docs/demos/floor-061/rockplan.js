// rockplan.js — 第 61 层 八座无名小岛的图纸（2026-12-29）
//   以前八座都是同一条算式做的光滑绿馒头。现在一座一个样子：
//     a 四面悬崖的平顶方山　b 月牙抱着浅滩潟湖　c 一群高石柱、柱顶长树　d 伸进海里的天然石拱
//     e 六角玄武岩柱，一级一级下到水里　f 白沙滩和底下被浪掏空的蘑菇岩　g 一整块斜斜的草坡、尽头大断崖　h 从中间裂开、窄水道穿过去
//   只有数字和算式，没有 three、没有材质；地形、岩石（rockcarve.js）、树、走路都看这一份
//   · 座标：s＝从岛中心往城那边走几米、t＝往旁边几米
//   · 每座岛的 f(s, t) 回：m＝离断崖线几米（负的＝岛里）、K＝几成是断崖（0＝沙滩）、P＝岛面多高、w＝离沙滩水线几米（负的＝水里）、fl＝沙滩外水多深、ft＝崖脚水多深
//   🔴 layout.js 会引用这一支，所以这里绝对不能引用 layout.js；数学函式都从 dmath.js 拿
import { dsin, dcos, datan2, dhypot, dpow, noise2, fbm, rng } from './dmath.js';

const PI = Math.PI, TAU = PI * 2, { min, max, abs, floor, ceil, sqrt } = Math;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = cl(0.5 + (0.5 * (b - a)) / k); return mix(b, a, h) - k * h * (1 - h); }, smax = (a, b, k) => -smin(-a, -b, k);
const ring = (a, k, sd) => noise2(40 + k * dcos(a) + sd * 1.37, 40 + k * dsin(a) + sd * 2.11, sd) * 2 - 1;   // 绕一圈的平滑噪音（-1～1）
const tab = (T, V, x) => { if (x <= T[0]) return V[0]; for (let i = 1; i < T.length; i++) if (x < T[i]) return mix(V[i - 1], V[i], ss(T[i - 1], T[i], x)); return V[V.length - 1]; };

// 一圈的轮廓：es、et＝两个方向拉长几倍
const blob = (s, t, R, es, et, sd, a1 = 0.09, a2 = 0.05) => { const a = datan2(t / et, s / es), e = dhypot(s / es, t / et); return [(e - R * (1 + a1 * ring(a, 1.6, sd) + a2 * ring(a, 4.5, sd + 3))) * min(es, et), a]; };
const cove = (s, t, s0, t0, r, sd) => ss(0.80, 1.22, (dhypot(s - s0, t - t0) * (1 + 0.16 * ring(datan2(t - t0, s - s0), 1.8, sd))) / r);   // 圆圆的小海湾：里面是沙滩、外面是断崖
const DEF = {
  a: { x: -1150, z: -1350, R: 70, sd: 121, dip: [0.05, -0.04], f(s, t) {
    const [m] = blob(s, t, 64, 1.10, 0.94, 121), K = cove(s, t, 62, 10, 30, 125), up = ss(8, -4, s + 0.35 * t + 9 * (noise2(s * 0.04 + 9, t * 0.04 + 4, 124) - 0.5)), P = 27 + 8 * up + 5 * (fbm(s * 0.035 + 7, t * 0.035 + 3, 122) - 0.5) + 2.4 * (noise2(s * 0.09 + 3, t * 0.09 + 8, 123) - 0.5);
    return { m, K, P, w: -m }; }, st: [{ s: 38, t: -66, r: 6.5, h: 24 }, { s: 52, t: -58, r: 4, h: 12 }, { s: -66, t: 44, r: 5.5, h: 19 }], tree: { pine: 120, fir: 90, bush: 40, lo: 3.4, hi: 5.6 } },
  b: { x: 900, z: -1700, R: 85, sd: 131, dip: [-0.07, 0.06], f(s, t) {
    const [m] = blob(s, t, 80, 1.02, 0.98, 131, 0.07), u = 47 - s, v = t - 5, ph = datan2(v, u), w = dhypot(u, v) - 43 * (1 + 0.10 * ring(ph, 2.2, 133)), q = abs(ph), P = (v > 0 ? tab([0, 0.75, 1.5, 2.1, 2.6], [34, 47, 27, 13, 4], q) : tab([0, 0.7, 1.4, 2.0, 2.5], [34, 24, 31, 12, 3], q)) + 7 * (fbm(s * 0.04 + 3, t * 0.04 + 9, 132) - 0.5) * ss(3, 14, w);
    return { m, K: ss(-5, 5, w + m) * ss(3, 9, P), P, w: min(w, -m + 60 * ss(-5, 5, w + m) * ss(2, -2, m)), fl: 2.4 + 0.3 * max(0, m) }; }, st: [{ s: 74, t: 60, r: 6, h: 21 }, { s: 88, t: 46, r: 3.6, h: 10 }, { s: 66, t: -72, r: 5, h: 15 }], tree: { pine: 170, fir: 130, bush: 60, lo: 3.4, hi: 6.0 } },
  c: { x: -1400, z: -1500, R: 60, sd: 141, dip: [0.03, 0.05], f(s, t) {
    const [m] = blob(s, t, 44, 1.05, 1.0, 141, 0.16, 0.08); return { m, K: 0, P: 4.2 + 5 * fbm(s * 0.06 + 4, t * 0.06 + 2, 142), w: -m }; },
    st: [[0, -4, 10.5, 49], [21, 11, 8.2, 38], [-20, 9, 9, 43], [5, 28, 7, 31], [-9, -28, 8, 35], [25, -17, 6.4, 26], [-36, -9, 6.2, 24], [41, 5, 4.6, 17], [-27, 32, 5.6, 21], [12, -46, 5.2, 18], [-48, 14, 4.2, 12], [50, -26, 3.6, 9]].map(([s, t, r, h]) => ({ s, t, r, h, land: r > 4.5 ? 1 : 0 })), tree: { pine: 150, fir: 90, bush: 60, lo: 2.4, hi: 4.4 } },
  d: { x: 1450, z: -1550, R: 65, sd: 151, dip: [0.06, 0.09], f(s, t) {
    const [m] = blob(s + 4, t + 14, 50, 1.12, 0.96, 151), K = cove(s, t, 46, -26, 27, 155); return { m, K, P: 29 + 7 * (fbm(s * 0.04 + 1, t * 0.04 + 6, 152) - 0.5) + 5 * ss(10, -30, s) , w: -m }; },
    st: [{ s: -4, t: 84, r: 3.4, h: 8 }, { s: -46, t: -56, r: 5, h: 20 }], limb: { s: -5, t0: 26, t1: 77, a: 8.2, h0: 31, h1: 27, ot: 54, ow: 13.5, oh: 20 }, tree: { pine: 90, fir: 80, bush: 40, lo: 3.2, hi: 5.4 } },
  e: { x: 650, z: 450, R: 40, sd: 161, dip: [0, 0], col: 1, f(s, t) {
    const [m] = blob(s - 5, t, 37, 1.22, 0.98, 161, 0.10, 0.05), u = s + 0.008 * t * t + 15 * (noise2(s * 0.05 + 2, t * 0.05 + 5, 163) - 0.5), P = mix(mix(17.5, 4.6, ss(3, 9, u)), -3.4, ss(12, 47, u)) + 2.4 * (fbm(s * 0.07 + 5, t * 0.07 + 5, 162) - 0.5) + 3.4 * ss(0.62, 0.72, noise2(s * 0.085 + 7, t * 0.085 + 1, 164)) * ss(8, 14, u) * ss(40, 28, u); return { m, K: 1, P, w: -m, ft: 4 }; }, st: [], tree: { pine: 9, fir: 5, bush: 14, lo: 3.0, hi: 4.4 } },
  f: { x: -750, z: 620, R: 50, sd: 171, dip: [0.02, -0.03], f(s, t) {
    const [m] = blob(s - 4, t, 41, 1.15, 0.92, 171, 0.13, 0.07); return { m, K: 0, P: 3.0 + 3.0 * fbm(s * 0.06 + 2, t * 0.06 + 7, 172), w: -m, sand: 1 }; },
    st: [{ s: -15, t: 5, r: 14.5, h: 21, land: 1, un: 0.16 }, { s: -1, t: 17, r: 8, h: 13, land: 1, un: 0.2 }, { s: 21, t: -29, r: 7.6, h: 13, un: 0.44 }, { s: 35, t: 21, r: 5.4, h: 10.5, un: 0.46 }, { s: -31, t: -31, r: 7, h: 16, un: 0.42 }, { s: -45, t: 24, r: 5.2, h: 11, un: 0.46 }, { s: 55, t: -9, r: 3.8, h: 7.5, un: 0.48 }, { s: 6, t: -47, r: 3.2, h: 6, un: 0.46 }], tree: { round: 46, pine: 16, fir: 0, bush: 46, lo: 1.9, hi: 3.3 } },
  g: { x: -250, z: -2400, R: 75, sd: 181, dip: [-0.42, 0.03], f(s, t) {
    const [m] = blob(s, t, 70, 1.06, 0.90, 181, 0.08), P = mix(1.6, 49, dpow(cl((60 - s) / 108), 1.12)) + 4 * (fbm(s * 0.03 + 5, t * 0.03 + 1, 182) - 0.5) * ss(56, 30, s), K = ss(7, 15, P); return { m, K, P, w: -m }; }, st: [{ s: -70, t: 34, r: 6, h: 30 }, { s: -78, t: 18, r: 4, h: 17 }, { s: -64, t: -46, r: 5, h: 22 }], tree: { pine: 40, fir: 26, bush: 70, lo: 3.0, hi: 5.2 } },
  h: { x: 1650, z: 150, R: 55, sd: 191, dip: [0.10, 0.02], f(s, t) {
    const [mo] = blob(s, t, 53, 1.06, 0.98, 191), t0 = -5 + 7 * dsin(s * 0.055 + 0.6), g = 4.0 + 2.4 * noise2(s * 0.06 + 3, 8, 193) + 0.035 * abs(s) - abs(t - t0), m = smax(mo, g, 2.5), K = cove(s, t, 16, 48, 20, 195); return { m, K, P: 24 + (t > t0 ? 5 : 0) + 7 * (fbm(s * 0.05 + 8, t * 0.05 + 2, 192) - 0.5), w: -m, ft: g > -3 && mo < 4 ? 4 : 7, fl: 99 }; },
    st: [{ s: -58, t: 26, r: 4.4, h: 16 }, { s: 57, t: -30, r: 4, h: 11 }], wedge: { s: -6, r: 5.4, y0: 13.5, y1: 19.5 }, tree: { pine: 80, fir: 60, bush: 40, lo: 2.8, hi: 4.8 } },
};
export const RK = {}; for (const k in DEF) { const D = DEF[k], dx = -D.x, dz = -720 - D.z, l = dhypot(dx, dz); RK['rock-' + k] = { ...D, id: 'rock-' + k, k, ca: dx / l, sa: dz / l }; }
export const RKL = Object.values(RK);
export const toL = (D, x, z) => { const a = x - D.x, b = z - D.z; return [a * D.ca + b * D.sa, b * D.ca - a * D.sa]; }, at = (D, s, t) => [D.x + D.ca * s - D.sa * t, D.z + D.sa * s + D.ca * t];
export const REACH = 1.5;   // 岛上的东西都在 R × 1.5 里面

const rise = (w) => (w < 10 ? 0.15 * w : 1.5 + 0.15 * (w - 10) + 0.0165 * (w - 10) ** 2), RISE = (w) => (w < 24 ? rise(w) : rise(24) + 0.68 * (w - 24));   // 沙滩：先平平的十米，再慢慢变陡
// 岛里面的地多高（还没往海里掉下去）：断崖那边一路平到崖边，沙滩那边慢慢下去
const inner = (q) => { const w = q.w >= 0 ? q.w + 70 * q.K * ss(2, -2, q.m) : q.w, b = w > 0 ? smin(q.P, RISE(w), 2.5) : max(-(q.fl || 22), -0.13 * -w - 0.006 * w * w); return mix(b, q.P, q.K); };
export const stackR = (S, a) => S.r * (1 + 0.12 * ring(a, 1.7, 300 + floor(S.r * 10)) + 0.06 * ring(a, 4.2, 320 + floor(S.r * 10)));
// 画出来的地多高：断崖外面直直掉到湖底（那一段藏在岩石里）
export function rockL(D, s, t) {
  const q = D.f(s, t), c = mix(q.P, max(-22, -(q.ft || 7) - 0.3 * max(0, q.m)), ss(-0.6, 2.4, q.m)), w = q.w >= 0 ? q.w + 70 * q.K * ss(2, -2, q.m) : q.w, b = w > 0 ? smin(q.P, RISE(w), 2.5) : max(-(q.fl || 22), -0.13 * -w - 0.006 * w * w); let h = mix(b, c, q.K);
  if (q.m < -4 || !q.K) h += 0.5 * (noise2(s * 0.22 + 60, t * 0.22 + 60, D.sd + 7) - 0.5) * ss(1.5, 5, h);
  for (const S of D.st) if (S.land) { const u = s - S.s, v = t - S.t, d = dhypot(u, v); if (d < S.r * 1.3) { const e = d - stackR(S, datan2(v, u)) * 0.86; if (e < 1.6) h = max(h, mix(S.h - 0.5 + 0.9 * (noise2(s * 0.2 + 9, t * 0.2 + 9, 77) - 0.5) - 0.012 * d * d, h, ss(-0.4, 1.6, e))); } }
  return h;
}
export const rockH = (id, x, z) => { const D = RK[id], [s, t] = toL(D, x, z); return rockL(D, s, t); };

// ───────── 一米一格的表（雕石头用）：M 离断崖线几米、T 岩石顶多高、G 地多高、H 盖上全部石头以后多高（算明暗用）、C 五米内最低的地（比它还低的岩石才算埋在土里；陡墙照 G 算会破洞）─────────
const FD = new Map();
export const fieldsIn = (k, F) => { if (F) FD.set(k, F); return FD.get(k); };   // 另外一条线算好的表交过来；不给就是问有没有
export function fields(D) {
  let F = FD.get(D.k); if (F) return F; const r = ceil(D.R * REACH), n = r * 2 + 1, M = new Float32Array(n * n), T = new Float32Array(n * n), G = new Float32Array(n * n), H = new Float32Array(n * n), IN = new Float32Array(n * n), KK = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [s, t] = toL(D, D.x + i - r, D.z + j - r), q = D.f(s, t), k = j * n + i; M[k] = q.m; KK[k] = q.K; IN[k] = inner(q); G[k] = rockL(D, s, t); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = i - r + D.sd * 7, z = j - r + D.sd * 3, m = M[k], K = KK[k], a = noise2(x * 0.055, z * 0.055, D.sd + 11), b = noise2(x * 0.15, z * 0.15, D.sd + 12), i1 = min(n - 1, i + 1), i0 = max(0, i - 1), j1 = min(n - 1, j + 1), j0 = max(0, j - 1), sl = m < -2.5 ? dhypot(IN[j * n + i1] - IN[j * n + i0], IN[j1 * n + i] - IN[j0 * n + i]) / 2 : 0;
    let L = mix(-3.2, 0.1 + 2.6 * b * b, ss(-4 - 9 * a, -1.0, m) * ss(0.15, 0.6, K)); L = max(L, mix(-3.2, 0.7 + 1.8 * b, ss(D.k === 'g' ? 0.76 : 0.70, D.k === 'g' ? 0.86 : 0.80, a) * ss(2.5, 5, IN[k]) * (D.k === 'f' || D.col ? 0 : 1)), mix(-3.2, 0.15 + 0.7 * b, ss(0.85, 1.15, sl)));   // 崖边一圈高高低低的石头 → 岛上露出来的石头 → 太陡的坡
    T[k] = IN[k] + L; H[k] = max(G[k], m < 0.5 && !D.col ? T[k] : -40);
    const [s, t] = toL(D, D.x + i - r, D.z + j - r); for (const S of D.st) { const u = s - S.s, v = t - S.t; if (dhypot(u, v) < stackR(S, datan2(v, u))) H[k] = max(H[k], S.h); } const B = D.limb; if (B && t > B.t0 && t < B.t1 && abs(s - B.s) < B.a * 0.9) H[k] = max(H[k], mix(B.h0, B.h1, (t - B.t0) / (B.t1 - B.t0)));
  }
  const lowest = (A, dx, dz) => { const O = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 99; for (let q = -5; q <= 5; q++) { const u = i + dx * q, w = j + dz * q; if (u >= 0 && w >= 0 && u < n && w < n) v = min(v, A[w * n + u]); } O[j * n + i] = v; } return O; };
  F = { r, n, M, T, G, H, K: KK, C: lowest(lowest(G, 1, 0), 0, 1) }; FD.set(D.k, F); return F;
}
export const look = (D, F, A, x, z) => { const u = cl(x - D.x + F.r, 0, F.n - 1.001), v = cl(z - D.z + F.r, 0, F.n - 1.001), i = floor(u), j = floor(v), p = u - i, q = v - j, k = j * F.n + i; return (A[k] * (1 - p) + A[k + 1] * p) * (1 - q) + (A[k + F.n] * (1 - p) + A[k + F.n + 1] * p) * q; };

export const turf = (D, F, x, z) => { const [s] = toL(D, x, z); return ss(2, -9, s + 9 * (noise2(x * 0.09, z * 0.09, 166) - 0.5)) * ss(-3.0, -6.0, look(D, F, F.M, x, z)); };   // 玄武岩那座：几成是草地（其他是一根根石柱）

// ───────── 散落的石头：崖脚泡在水里的、沙滩上的、坡上的 ─────────
export function stones(D) {
  if (D.S) return D.S; const R = rng(D.sd * 17 + 5), F = fields(D), S = [], hit = (x, z, r) => S.some((o) => dhypot(o.x - x, o.z - z) < (o.r[0] + r) * 0.8);
  for (let i = 0, n = 0; i < 5000 && n < D.R * 1.1; i++) {
    const a = R() * TAU, d = sqrt(R()) * D.R * 1.25, x = D.x + dcos(a) * d, z = D.z + dsin(a) * d, m = look(D, F, F.M, x, z), g = look(D, F, F.G, x, z), K = look(D, F, F.K, x, z), u = R(), foot = K > 0.5 && m > 1.5 && m < 11, sea = K <= 0.5 && g > -1.6 && g < 1.6, land = g >= 1.6 && m < -4 && !D.col; if (!foot && !sea && !(land && u < 0.16)) continue; if (sea && u > 0.5) continue;
    const z0 = foot ? 0.9 + 3.0 * R() ** 2 : sea ? 0.6 + 2.0 * R() ** 2.4 : 0.7 + 1.7 * R() ** 2; if (hit(x, z, z0)) continue; const [s, t] = toL(D, x, z); if (D.st.some((o) => dhypot(o.s - s, o.t - t) < o.r * (o.land ? 1.15 : 0.7) + z0 * 0.5) && !foot) continue; if (D.k === 'h' && foot && abs(t + 5) < 17 && abs(s) < 50) continue;   // 裂缝水道里不堆石头，船过得去
    const r = [z0 * (1.0 + 0.4 * R()), z0 * (0.62 + 0.36 * R()), z0 * (0.8 + 0.3 * R())]; S.push({ x, z, y: max(g, -0.9 - 0.3 * z0) + r[1] * (0.12 + 0.3 * R()), r, yaw: R() * TAU, tilt: (R() - 0.5) * 0.5, seed: floor(R() * 1e5), q: sea ? 7 + 6 * R() : 13 + 9 * R() }); n++;
  }
  return (D.S = S);
}
// ───────── 树：松（k＝pine，下面一大段光树干）、云杉（fir）、圆树、灌木 ─────────
export function rockTrees(D) {
  const R = rng(D.sd * 29 + 11), F = fields(D), T = [], B = [], C = D.tree, S = stones(D), rk = D.R * 1.2, gd = (x, z, a) => look(D, F, a, x, z);
  const slope = (x, z) => dhypot(gd(x + 1.2, z, F.G) - gd(x - 1.2, z, F.G), gd(x, z + 1.2, F.G) - gd(x, z - 1.2, F.G)) / 2.4;
  const top = (s, t) => D.st.find((o) => o.land && dhypot(o.s - s, o.t - t) < o.r * 0.72);
  const go = (n, k, lo, hi, gap, need) => { for (let i = 0, c = 0; i < n * 60 && c < n; i++) {
    const a = R() * TAU, d = sqrt(R()) * rk, x = D.x + dcos(a) * d, z = D.z + dsin(a) * d, u = R(), v = R(), g = gd(x, z, F.G); if (g < (k === 'round' ? 2.3 : 3.2)) continue; const [s, t] = toL(D, x, z), q = top(s, t); if (!q && (gd(x, z, F.M) > (k === 'bush' ? -1.6 : -2.2) && gd(x, z, F.K) > 0.3)) continue; if (slope(x, z) > (k === 'bush' ? 1.0 : 0.85)) continue; if (!q && gd(x, z, F.T) > g + 0.15) continue; if (D.col && turf(D, F, x, z) < 0.7) continue;
    const wood = noise2(s * 0.045 + 31, t * 0.045 + 17, D.sd + 21); if (!q && wood < need + 0.12 * v) continue; const z0 = lo + (hi - lo) * u; if (S.some((o) => dhypot(o.x - x, o.z - z) < o.r[0] * 1.1 + 0.12 * z0)) continue; const L = k === 'bush' ? B : T; if (T.some((o) => dhypot(o.x - x, o.z - z) < gap * 0.5 * (o.s + z0) * (k === 'bush' ? 0.55 : 1)) || (k === 'bush' && B.some((o) => dhypot(o.x - x, o.z - z) < 1.9))) continue;
    if (D.st.some((o) => !o.land && dhypot(o.s - s, o.t - t) < o.r * 1.2 + 0.4 * z0)) continue;
    L.push(k === 'bush' ? { x, z, s: z0, type: 'round', bush: 1 } : k === 'round' ? { x, z, s: z0, type: 'round' } : { x, z, s: z0, type: 'conifer', k }); c++; } };
  const open = D.k === 'g' ? 0.50 : D.k === 'e' ? 0.2 : 0.34;
  go(C.pine || 0, 'pine', max(3.0, C.lo), max(4.6, C.hi), 0.98, open); go(C.round || 0, 'round', C.lo, C.hi, 1.5, 0.30); go(C.fir || 0, 'fir', C.lo * 0.45, C.hi * 0.55, 1.15, open + 0.06); go(C.bush || 0, 'bush', 0.55, 1.35, 1.1, 0.22);
  return { trees: T, bush: B };
}
