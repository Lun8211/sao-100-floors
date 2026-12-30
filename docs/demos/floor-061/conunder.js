// conunder.js — 第 61 层 針葉島林子底下的东西：一片片蕨、倒木、小松苗、长苔的小石头、掉下来的松枝松果（2026-12-27）
//   · 蕨：一丛 10 片羽叶，每片怎么弯、朝哪、多长都在着色器里照「这一丛的号码」算，所以每丛都不一样，显卡只要存一丛的样子
//     近的（20 米内）一片 18 个三角形、中间折一下；远的一片 6 个。60 米外整丛慢慢缩小不见
//   · 倒木、小东西：一开始就砌好放在一个大网格里，镜头走动时只把附近那几样的编号排进去画（各一次叫画）
//   · 长在哪：树荫、溪边、岩石脚、路边分数高，一片一片长；位置走到 700 米内才算，一小段一小段让开
//   · 脚下多暗：直接读林地贴图 cn_floor.webp 的「看得到几成天空」，跟地面同一份
//   · 风跟草、树叶同一阵（clock.js 的 WIND_U，算式同 dress.js 的 dress-wind）
import * as THREE from 'three';
import { BROOK, CAMP, CI, DECK, HORN, HW, LODGE, LOOK, PATHS, STACK, at, brookL, greenK, hL, pathL, pt, toL } from './conplan.js';
import { BR } from './conlodge.js';
import { CON_FLOOR } from './confloor.js';
import { WIND_U } from './clock.js';
import { rng, noise2 } from './dmath.js';

const { PI, abs, atan2, ceil, cos, exp, floor, hypot, max, min, round, sin, sqrt } = Math, TAU = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const RF = 60, NF = 10, CELL = 12;                                            // 蕨看得到多远、一丛几片叶子、一格几米
const LEAF = { fern: [0, 0, 384, 1024], twig: [384, 192, 384, 576], white: [960, 960, 64, 64] };   // cu_leaf.webp 的格子

// ═════════ 一、长在哪 ═════════
const grid = (C) => { const G = new Map(), k = (i, j) => (i + 4096) * 8192 + j + 4096; return { put(x, z, r, o) { for (let i = floor((x - r) / C); i <= floor((x + r) / C); i++) for (let j = floor((z - r) / C); j <= floor((z + r) / C); j++) { const q = k(i, j), l = G.get(q); if (l) l.push(o); else G.set(q, [o]); } }, get: (x, z) => G.get(k(floor(x / C), floor(z / C))) || [] }; };
export function* underPlan({ H, trees = [], rocks = [], lo = false }) {
  const R = rng(9127), TR = grid(8), RK = grid(8), LG = grid(8), FG = grid(1.5), near = (x, z, m) => { const [s, t] = toL(x, z), p = pathL(s, t); return p ? p[0] - HW - m : 9; };
  for (const t of trees) { const o = { x: t.x, z: t.z, fir: t.k !== 'pine', r: (t.k === 'pine' ? 0.66 : 0.84) * t.s, f: t.k === 'pine' ? 0.095 * t.s : 0.34 * t.s }; TR.put(o.x, o.z, o.r + 1, o); }
  for (const q of rocks) if (q.h && q.r < 14) RK.put(q.x, q.z, q.r + 3, q); yield;
  const shade = (x, z) => { let c = 0; for (const o of TR.get(x, z)) { const d = ((x - o.x) ** 2 + (z - o.z) ** 2) / (o.r * o.r); if (d < 1) c += (1 - d) * (o.fir ? 1.25 : 0.85); } return 1 - exp(-1.15 * c); };
  const rockD = (x, z) => { let b = 9; for (const q of RK.get(x, z)) { const c = cos(q.h.yaw), n = sin(q.h.yaw), dx = x - q.h.x, dz = z - q.h.z, u = abs(dx * c + dz * n) - q.h.w / 2, v = abs(-dx * n + dz * c) - q.h.d / 2; b = min(b, max(u, v)); } return b; };   // 离大石头几米（负的＝在里面）
  const free = (x, z, r, tree = true) => {   // 这里空着吗（r＝自己的半径）
    const [s, t] = toL(x, z); if (hypot(s, t) > 200 || near(x, z, r) < 0.1) return false; const [bd, , bw] = brookL(s, t); if (bd < bw + 0.35 + r * 0.5) return false;
    const q = hypot(s - LODGE.s, t - LODGE.t); if (q < LODGE.r + r + 0.5 && (abs(s - LODGE.s) < LODGE.d / 2 + 2 + r && abs(t - LODGE.t) < LODGE.w / 2 + 3 + r)) return false; if (s > DECK.s0 - 1 && s < DECK.s1 + 9 && t > DECK.t0 - 5 && t < DECK.t1 + 4) return false;
    if (hypot(s - CAMP.s, t - CAMP.t) < CAMP.r + 1.5 + r || hypot(s - LOOK.s, t - LOOK.t) < LOOK.r + 0.8 + r || hypot(s - HORN.s, t - HORN.t) < 2.2 + r || hypot(s - STACK.s, t - STACK.t) < STACK.r + 1) return false;
    { const u = cl((s - HORN.s) * BR.e[0] + (t - HORN.t) * BR.e[1], 0, BR.u + 3); if (hypot(s - HORN.s - BR.e[0] * u, t - HORN.t - BR.e[1] * u) < 1.15 + r) return false; }   // 贴地的木栈道、桥头
    if (tree) for (const o of TR.get(x, z)) if (hypot(x - o.x, z - o.z) < o.f + r) return false; for (const o of LG.get(x, z)) { const u = cl((x - o.x) * o.dx + (z - o.z) * o.dz, -o.L / 2, o.L / 2); if (hypot(x - o.x - o.dx * u, z - o.z - o.dz * u) < o.r + r * 0.6) return false; } return rockD(x, z) > r * 0.3;
  };
  const slope = (x, z, g = 0.6) => { const a = (H(x + g, z) - H(x - g, z)) / (2 * g), b = (H(x, z + g) - H(x, z - g)) / (2 * g); return [a, b, hypot(a, b)]; };
  const P = []; for (const L of PATHS) for (let i = 0; i < L.length; i += 3) P.push([L, i]); { const L = Array.from({ length: 16 }, (_, i) => ({ s: HORN.s + BR.e[0] * BR.u * i / 15, t: HORN.t + BR.e[1] * BR.u * i / 15 })); for (let i = 0; i < 16; i++) P.push([L, i]); }   // 岬角上贴地的木栈道也算路
  const side = (d0, d1) => { const [L, i] = P[floor(R() * P.length)], p = L[i], q = L[min(L.length - 1, i + 1)], o = L[max(0, i - 1)], ds = q.s - o.s, dt = q.t - o.t, l = hypot(ds, dt) || 1, w = (R() < 0.5 ? -1 : 1) * (HW + mix(d0, d1, R())); return at(p.s - (dt / l) * w, p.t + (ds / l) * w); };
  const any = () => at(...pt((R() * 2 - 1) * 136, sqrt(mix(50 * 50, 188 * 188, R()))));

  // ① 倒木：路边看得到、地够平、整根都没有东西挡着；彼此隔开
  const logs = [], want = lo ? 5 : 8; for (let i = 0; i < 9000 && logs.length < want; i++) {
    if (i % 15 === 0) yield; const [x, z] = side(2.2, 9), gap = i < 5000 ? 46 : 26; if (logs.some((o) => hypot(o.x - x, o.z - z) < gap)) continue; const y0 = H(x, z); if (y0 < 5) continue; const [ga, gb, sl] = slope(x, z, 1.5); if (sl > 0.5) continue;
    const L = 7.5 + 5.5 * R(), r = 0.30 + 0.17 * R(), a = sl > 0.12 ? atan2(gb, ga) + PI / 2 + (R() - 0.5) * 0.9 : R() * TAU, dx = cos(a), dz = sin(a), n = 9, Y = []; let bad = false;
    for (let k = 0; k <= n && !bad; k++) { const u = (k / n - 0.5) * L, X = x + dx * u, Z = z + dz * u; if (!free(X, Z, r + 0.45)) bad = true; Y.push(H(X, Z)); } if (bad) continue;
    let k1 = 0, my = 0, mu = 0; for (let k = 0; k <= n; k++) { const u = (k / n - 0.5) * L; my += Y[k] / (n + 1); k1 += u * Y[k]; mu += u * u; } const m = k1 / mu, up = max(...Y.map((v, k) => v - my - m * (k / n - 0.5) * L)), dn = min(...Y.map((v, k) => v - my - m * (k / n - 0.5) * L)); if (up - dn > 0.55 || abs(m) > 0.4) continue;
    const o = { x, z, y: my + mix(dn, up, 0.55) + r * 0.72, m, L, r, dx, dz, sd: logs.length * 31 + 7, tilt: a }; logs.push(o); LG.put(x, z, L / 2 + 2, o);
  }
  // ② 蕨：先挑一片的中心，再在里面一丛一丛撒（中间高、边上矮）
  const F = [], tot = lo ? 750 : 3500, put = (x, z, h, old, y = null, tl = null) => { const g = tl || slope(x, z, 0.4); F.push([x, (y ?? H(x, z)) - 0.05 * h, z, h, R() * 97, old, cl(g[0], -1.2, 1.2), cl(g[1], -1.2, 1.2)]); };
  const NB = new Map(), nk = (x, z) => (floor(x / 9) + 512) * 1024 + floor(z / 9) + 512, crowd = (x, z) => { let c = 0; for (const [a, b] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) c += NB.get(nk(x + a, z + b)) || 0; return c; };   // 附近（约 18 米见方）已经有几丛
  const FIRST = []; for (const u of [2.5, 7, 11]) for (const v of [-4.2, 4.2]) FIRST.push([HORN.s + BR.e[0] * u - BR.e[1] * v, HORN.t + BR.e[1] * u + BR.e[0] * v]);   // 先铺好的：吊桥前木栈道两边的坡
  let miss = 0; for (let i = 0; i < 38000 && F.length < tot; i++) {
    if (i % 5 === 0) yield; const me = i < FIRST.length, by = R() < (lo ? 0.86 : 0.70), [x, z] = me ? at(...FIRST[i]) : by ? side(0.9, 13) : any(), y = H(x, z); if (!(y > 3.2)) continue; const [s, t] = toL(x, z), sl = slope(x, z, 1.2)[2]; if (sl > 1.10) continue;
    let foot = 0; for (let k = 0; k < 6; k++) foot = max(foot, H(x + 3.4 * cos(k * PI / 3), z + 3.4 * sin(k * PI / 3)) - y); const [bd, , bw] = brookL(s, t), rd = rockD(x, z), sc = 0.62 * shade(x, z) + 0.45 * ss(9, 1, bd - bw) + 0.30 * ss(2.2, 5, foot) + 0.35 * ss(3, 0.5, rd) + 0.30 * (noise2(x * 0.045 + 9, z * 0.045 + 4, 901) - 0.5) + 0.12 * greenK(s, t, y) + 0.16 * ss(0.25, 0.6, sl) + (by ? 0.72 + 0.30 * ss(22, 10, hypot(s - (HORN.s + BR.a[0]) / 2, t - (HORN.t + BR.a[1]) / 2)) : lo ? 0.12 : 0.40) * (1 - ss(2, 30, crowd(x, z))) - 0.60 * ss(30, 62, crowd(x, z));   // 路边空着的坡先补，已经挤的地方不再加
    if (!me && sc < 0.78 + 0.25 * R() - 0.0006 * miss) { miss++; continue; } miss = 0;
    const n = (me ? 13 : 6) + floor((me ? 8 : 15) * R() ** 1.2), big = cl(0.35 + 0.5 * R() + 0.25 * shade(x, z)), ra = (0.62 + 0.13 * n ** 0.5) * mix(1.0, 1.5, big) * 1.15, ex = 0.6 + 0.8 * R(), a = R() * PI; let old = R() < 0.16 ? 0.5 : 0.10; old += 0.12 * R();
    for (let k = 0, e = 0; k < n && e < n * 4; e++) { const q = sqrt(R()), b = R() * TAU, u = cos(b) * q * ra * ex, v = sin(b) * q * ra / ex, X = x + u * cos(a) - v * sin(a), Z = z + u * sin(a) + v * cos(a), h = mix(0.5, 1.12, cl(big * (1.12 - 0.62 * q) + 0.24 * (R() - 0.5))), g = h * 0.48; if (FG.get(X, Z).some((o) => hypot(o[0] - X, o[1] - Z) < (o[2] + g) * 0.86) || !free(X, Z, 0.22 + 0.42 * h)) continue; const gr = slope(X, Z, 0.4); if (gr[2] > 1.15 || slope(X, Z, 1.3)[2] > 1.10) continue; FG.put(X, Z, 1.5, [X, Z, g]); put(X, Z, h, cl(old + 0.25 * (R() - 0.4)), null, gr); { const q2 = nk(X, Z); NB.set(q2, (NB.get(q2) || 0) + 1); } k++; }
  }
  // 倒木旁边、背上的小蕨
  for (const o of logs) for (let k = 0; k < (lo ? 4 : 11); k++) { const u = (R() - 0.5) * o.L * 0.86, on = k < 4, w = on ? (R() - 0.5) * o.r * 0.7 : (R() < 0.5 ? -1 : 1) * (o.r + 0.12 + 0.35 * R()), x = o.x + o.dx * u - o.dz * w, z = o.z + o.dz * u + o.dx * w; if (near(x, z, 0.5) < 0) continue; put(x, z, on ? 0.20 + 0.12 * R() : 0.32 + 0.3 * R(), 0.1 * R(), on ? o.y + o.m * u + sqrt(max(0, o.r * o.r - w * w)) * 0.96 : null, on ? [0, 0] : null); } yield;
  // ③ 小东西：沿着路边多，别处少
  const bits = [], few = lo ? 0.34 : 1, scat = function* (k, n, r, y0, sm, hi, f) { let c = 0; for (let i = 0; i < n * 14 && c < n * few; i++) { if (i % 60 === 59) yield; const [x, z] = R() < (lo ? 0.8 : 0.62) ? side(0.55, hi) : any(), y = H(x, z); if (!(y > y0) || !free(x, z, r, k !== 'cone' && k !== 'twig')) continue; const g = slope(x, z, 0.5); if (g[2] > sm) continue; if (k === 'sap' && (shade(x, z) > 0.75 || FG.get(x, z).some((o) => hypot(o[0] - x, o[1] - z) < 0.7))) continue; if ((k === 'cone' || k === 'twig') && shade(x, z) < 0.15 + 0.3 * R()) continue; bits.push({ k, x, y, z, g, sd: bits.length * 17 + 3, ...f() }); c++; } };
  yield* scat('sap', lo ? 170 : 260, 0.4, 3.4, 0.75, 8, () => ({ h: 0.42 + 1.0 * R() ** 1.6 })); yield; yield* scat('rock', 190, 0.25, 2.9, 0.95, 7, () => ({ h: 0.13 + 0.36 * R() ** 2 })); yield; yield* scat('twig', lo ? 330 : 620, 0.1, 3.2, 0.7, 7, () => ({ h: 0.35 + 0.5 * R() })); yield; yield* scat('cone', lo ? 620 : 1000, 0.05, 3.2, 0.7, 6, () => ({ h: 0.042 + 0.026 * R() })); yield;
  F.sort((a, b) => floor(a[0] / CELL) - floor(b[0] / CELL) || floor(a[2] / CELL) - floor(b[2] / CELL)); return { F, logs, bits };
}

// ═════════ 二、倒木和小东西的形状 ═════════
//   每个点：位置（离岛中心）、法线、颜色、aO＝[根在哪 xyz, 多远看不到]、aK＝[料, 暗几成, 风摆多少, 相位]、aUv
//   料：0 树皮、1 断开的木头、2 石头、3 叶子卡（合图）、4 纯色
const M = { bark: 0, wood: 1, rock: 2, leaf: 3, plain: 4 }, hx = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
function bag() {
  const B = { p: [], n: [], c: [], o: [], k: [], u: [], i: [], objs: [] }; let O = null;
  B.open = (x, y, z, far, r = 1) => { O = { x: x - CI.x, y, z: z - CI.z, far, r, i0: B.i.length }; }; B.close = () => { O.i1 = B.i.length; B.objs.push(O); O = null; };
  B.v = (p, n, c, m, ao = 1, u = 0, v = 0, w = 0, ph = 0) => { B.p.push(p[0] - CI.x, p[1], p[2] - CI.z); B.n.push(...n); B.c.push(...c); B.o.push(O.x, O.y, O.z, O.far); B.k.push(m, ao, w, ph); B.u.push(u, v); return B.p.length / 3 - 1; };
  B.t = (a, b, c) => { const g = (i) => [B.p[i * 3], B.p[i * 3 + 1], B.p[i * 3 + 2]], A = g(a), Q = g(b), W = g(c), e = [Q[0] - A[0], Q[1] - A[1], Q[2] - A[2]], f = [W[0] - A[0], W[1] - A[1], W[2] - A[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (hypot(...n) < 1e-9) return; if (n[0] * B.n[a * 3] + n[1] * B.n[a * 3 + 1] + n[2] * B.n[a * 3 + 2] >= 0) B.i.push(a, b, c); else B.i.push(a, c, b); };
  B.sheet = (nu, nv, f) => { const id = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) id.push(f(i, j)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = id[i * (nv + 1) + j], b = id[(i + 1) * (nv + 1) + j], c = id[(i + 1) * (nv + 1) + j + 1], d = id[i * (nv + 1) + j + 1]; B.t(a, b, c); B.t(a, c, d); } return id; };
  return B;
}
const nrm = (v) => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], rn = (n) => { const s = sin(n * 127.1 + 3.7) * 43758.5453; return s - floor(s); };
const CB = hx('#877B6E'), CW = hx('#B08A5C'), CD = hx('#4A3626'), CAPS = ['#B4552E', '#C98A4B', '#D9C39A'].map(hx), STEM = hx('#D8CBB0');
// 一根烂掉的圆木：O 起点、D 方向、U 上、W 横，长 L、半径 r0→r1；jag0/jag1＝两头断口参差几米
function trunk(B, O, D, U, L, r0, r1, sd, { nl = 15, na = 14, jag0 = 0.12, jag1 = 0.55, knots = 4 } = {}) {
  const W = cross(D, U), wob = (a, u) => 1 + 0.055 * sin(a * 3 + sd) + 0.04 * sin(a * 5 + sd * 2 + u * 0.9) + 0.05 * (noise2(a * 1.6 + sd, u * 1.1 + 30, 77) - 0.5) + 0.03 * sin(u * 1.7 + sd), rad = (a, u) => mix(r0, r1, cl(u / L)) * wob(a % TAU, u), P = (a, u, k = 1) => { const r = rad(a, u) * k; return add(add(add(O, D, u), U, sin(a) * r), W, cos(a) * r); }, N = (a) => nrm(add([U[0] * sin(a), U[1] * sin(a), U[2] * sin(a)], W, cos(a)));
  const j1 = (j) => L - jag1 * (0.15 + 0.85 * rn(sd + (j % na) * 3.3)) * (0.4 + 0.6 * abs(sin(j * 0.9 + sd))), j0 = (j) => jag0 * rn(sd + 50 + (j % na) * 2.1);
  B.sheet(nl, na, (i, j) => { const a = (j / na) * TAU, u = mix(j0(j), j1(j), i / nl), dn = 0.5 - 0.5 * sin(a); return B.v(P(a, u), N(a), CB, M.bark, 1 - 0.62 * dn * dn, u, a * r0); });
  // 断口：树皮里面露出来的木头，一根根裂开的尖刺往里收
  for (const [e, jj, dir] of [[1, j1, 1], [0, j0, -1]]) { const dp = e ? 0.42 : 0.10, u0 = e ? L : 0; B.sheet(3, na, (i, j) => { const a = (j / na) * TAU, k = [0.985, 0.80, 0.42, 0.0][i], sp = e ? (i === 1 ? 0.75 * jag1 * rn(sd + 9 + (j % na) * 5.7) : i === 2 ? -0.1 + 0.4 * jag1 * rn(sd + 19 + (j % na) * 7.9) : 0) : 0, u = i === 0 ? jj(j) : u0 - dir * dp * (e ? 1 - 0.4 * i / 3 : 0.5 * i / 3) + dir * sp * 0.8; return B.v(P(a, i === 0 ? u : cl(u, 0, L + 0.3), k), nrm(add([D[0] * dir, D[1] * dir, D[2] * dir], N(a), 0.25)), i === 3 ? CD : i === 2 ? CD.map((q, n) => mix(q, CW[n], 0.45)) : CW, M.wood, [0.95, 0.85, 0.6, 0.4][i], u * 1.0, a * r0 * k); }); }
  // 断掉的枝桩
  for (let q = 0; q < knots; q++) { const u = L * (0.16 + 0.7 * (q + rn(sd + q)) / knots), a = PI * (0.12 + 0.76 * rn(sd + q * 7 + 1)), n = N(a), b = P(a, u, 0.9), l = 0.16 + 0.42 * rn(sd + q * 3), rr = 0.045 + 0.05 * rn(sd + q * 5), d = nrm(add(n, D, 0.5)), x = nrm(cross(d, D)), y = cross(d, x); B.sheet(1, 5, (i, j) => { const f = (j / 5) * TAU, m = nrm(add([x[0] * cos(f), x[1] * cos(f), x[2] * cos(f)], y, sin(f))); return B.v(add(add(b, d, i * l * (0.8 + 0.4 * rn(j % 5 + q))), m, rr * (i ? 0.72 : 1.5)), m, i ? CW : CB, M.bark, i ? 1 : 0.7, u + i * l, f * rr); }); const c = B.v(add(b, d, l * 0.86), d, CW, M.wood, 0.8), R1 = Array.from({ length: 5 }, (_, j) => { const f = (j / 5) * TAU, m = add([x[0] * cos(f), x[1] * cos(f), x[2] * cos(f)], y, sin(f)); return B.v(add(add(b, d, l * (0.8 + 0.4 * rn(j + q))), m, rr * 0.72), d, CW, M.wood, 1, j * 0.03, 0); }); for (let j = 0; j < 5; j++) B.t(c, R1[j], R1[(j + 1) % 5]); }
  return { P, N, rad };
}
function mushroom(B, p, h, r, c, sd) { const lean = [(rn(sd) - 0.5) * 0.35, 1, (rn(sd + 1) - 0.5) * 0.35], q = add(p, nrm(lean), h), S = 7; B.sheet(1, 5, (i, j) => { const a = (j / 5) * TAU, m = [cos(a), 0, sin(a)]; return B.v(add(i ? q : p, m, r * (i ? 0.17 : 0.24)), m, STEM, M.plain, i ? 0.6 : 0.5); }); const pr = [[0.15, -0.16], [0.95, -0.12], [1, 0.0], [0.72, 0.30], [0.32, 0.45], [0, 0.48]]; B.sheet(5, S, (i, j) => { const a = (j / S) * TAU, [k, y] = pr[i], n = i < 2 ? [cos(a) * 0.2, -1, sin(a) * 0.2] : nrm([cos(a) * k, 1.35 - k, sin(a) * k]); return B.v([q[0] + cos(a) * r * k, q[1] + y * r, q[2] + sin(a) * r * k], n, i < 2 ? STEM : c.map((v) => v * (0.85 + 0.25 * (i % 2))), M.plain, i < 2 ? 0.45 : 1); }); }
function card(B, p, d, up, len, wid, c, bend, w, ph, n = 2, dark = 0.55) {   // 一枝松针：从 p 往 d 伸，n 节，尖端往 up 弯 bend
  const s = nrm(cross(d, up)), [X, Y, Wd, Hh] = LEAF.twig; B.sheet(n, 1, (i, j) => { const f = i / n, q = add(add(add(p, d, len * f), up, bend * len * f * f), s, (j - 0.5) * wid), nn = nrm(add(add(up, d, 0.55 - bend * f * 1.2), s, (j - 0.5) * 0.9)); return B.v(q, nn, c, M.leaf, mix(dark, 1, f), (X + 14 + (Wd - 28) * j) / 1024, (Y + Hh * (1 - f * 0.995)) / 1024, w * f, ph); });
}
export function* underGeo({ logs, bits }, H) {
  const B = bag(), cut = {};
  for (const o of logs) {
    const D = nrm([o.dx, o.m, o.dz]), W = nrm(cross(D, [0, 1, 0])), U = cross(W, D), O = add([o.x, o.y, o.z], D, -o.L / 2); B.open(o.x, o.y, o.z, 92, o.L / 2 + 1.5); const { P, N } = trunk(B, O, D, U, o.L, o.r, o.r * 0.74, o.sd);
    // 翻起来的树皮：一头还连着，另一头翘开；翘开的地方底下露出浅色的木头
    for (let q = 0; q < 5; q++) { const u0 = o.L * (0.1 + 0.8 * rn(o.sd + q * 4.1)), a0 = PI * (-0.05 + 0.95 * rn(o.sd + q * 6.7)), l = 0.30 + 0.40 * rn(o.sd + q), wa = 0.20 + 0.20 * rn(o.sd + q * 2), li = 0.05 + 0.09 * rn(o.sd + q * 9); B.sheet(4, 2, (i, j) => { const f = i / 4, a = a0 + (j - 1) * wa * (1 - 0.35 * f), n = N(a), pp = add(P(a, u0 + l * f, 1.015), n, li * f * f * (1 + 0.5 * abs(j - 1))); return B.v(pp, nrm(add(n, D, -0.5 * f)), CB.map((v) => v * 1.12), M.bark, 1 - 0.1 * f, u0 + l * f, a * o.r); }); B.sheet(2, 2, (i, j) => { const f = 0.25 + 0.75 * i / 2, a = a0 + (j - 1) * wa * 0.92 * (1 - 0.35 * f); return B.v(P(a, u0 + l * f, 1.008), N(a), CW, M.wood, 0.55 + 0.3 * i / 2, u0 + l * f, a * o.r); }); }
    // 架在树皮上的层菌
    for (let q = 0; q < 5; q++) { const u = o.L * (0.3 + 0.12 * q * rn(o.sd + 3) + 0.05 * rn(q)), a = (rn(o.sd + 77) < 0.5 ? 0.12 : PI - 0.12) + (rn(o.sd + q * 13) - 0.5) * 0.7, n = N(a), p = P(a, u, 0.97), r = 0.06 + 0.07 * rn(o.sd + q * 11), top = [n[0] * 0.3, 1, n[2] * 0.3]; const c0 = B.v(p, nrm(top), CAPS[1], M.plain, 0.7), rim = Array.from({ length: 6 }, (_, j) => { const f = (j / 5 - 0.5) * PI, e = add(add(p, n, r * cos(f)), D, r * sin(f)); e[1] += 0.012; return B.v(e, nrm(top), CAPS[2], M.plain, 1); }), c1 = B.v([p[0], p[1] - 0.05, p[2]], [0, -1, 0], STEM, M.plain, 0.4); for (let j = 0; j < 5; j++) { B.t(c0, rim[j], rim[j + 1]); B.i.push(c1, rim[j], rim[j + 1]); } }
    // 旁边两三朵蘑菇（一小簇一小簇）
    for (let q = 0; q < 2; q++) { const e = rn(o.sd + q * 3 + 5) < 0.5 ? -1 : 1, u = (rn(o.sd + q * 8) - 0.5) * o.L * 0.7; for (let m = 0; m < 3; m++) { const w = e * (o.r + 0.10 + 0.26 * rn(o.sd + q * 7 + m)), v = u + (rn(o.sd + m * 5 + q) - 0.5) * 0.4, x = o.x + o.dx * v - o.dz * w, z = o.z + o.dz * v + o.dx * w, h = 0.07 + 0.08 * rn(o.sd + m * 9 + q); mushroom(B, [x, H(x, z) - 0.02, z], h, h * (0.55 + 0.25 * rn(m + q)), CAPS[(o.sd + q) % 3], o.sd + m); } }
    B.close(); yield;
  }
  cut.logs = B.objs.length;
  // 断在原地的树桩（倒木的另外一半）：每隔一根有一个
  for (const [i, o] of logs.entries()) { if (i % 2) continue; const u = -o.L / 2 - 1.3, x = o.x + o.dx * u, z = o.z + o.dz * u, [s, t] = toL(x, z), p = pathL(s, t); if ((p && p[0] < HW + 1) || hypot(...[brookL(s, t)[0]]) < brookL(s, t)[2] + 1) continue; const y = H(x, z); let y0 = y, y1 = y; for (let k = 0; k < 8; k++) { const q = H(x + 0.8 * cos(k * PI / 4), z + 0.8 * sin(k * PI / 4)); y0 = min(y0, q); y1 = max(y1, q); } if (y1 - y0 > 0.8 || abs(y - o.y - o.m * u) > 0.9) continue; const h = 0.8 + 0.7 * rn(o.sd + 41); B.open(x, y, z, 80, 1.6); trunk(B, [x, y - 0.35, z], nrm([o.dx * 0.12, 1, o.dz * 0.12]), nrm([1, -0.12 * o.dx, 0]), h + 0.35, o.r * 1.28, o.r * 1.04, o.sd + 500, { nl: 4, na: 13, jag1: 0.5, knots: 1 }); B.close(); o.stump = [x, z, o.r * 1.15, y + h]; yield; }
  cut.logs = B.objs.length;
  let n = 0; for (const b of bits) {
    if (n++ % 10 === 0) yield; const { x, y, z, h, g, sd } = b, up = nrm([-g[0], 1, -g[1]]), a0 = rn(sd) * TAU;
    if (b.k === 'sap') {
      B.open(x, y, z, 52, h); const c = hx(['#A9B58C', '#9AA882', '#B9C08E'][sd % 3]), lean = nrm([(rn(sd + 1) - 0.5) * 0.16, 1, (rn(sd + 2) - 0.5) * 0.16]), W = 5 + (h > 0.9 ? 1 : 0); B.sheet(1, 3, (i, j) => { const a = (j / 3) * TAU, m = [cos(a), 0, sin(a)]; return B.v(add(add([x, y - 0.04, z], lean, i * h * 0.92), m, h * (i ? 0.004 : 0.017)), m, CD, M.plain, i ? 1 : 0.6, 0, 0, i * 0.03 * h, sd); });
      for (let q = 0; q < W; q++) { const f = 0.10 + 0.72 * q / W, m = q < 2 ? 4 : 3, l = h * mix(0.52, 0.20, f) * (0.9 + 0.25 * rn(sd + q)); for (let j = 0; j < m; j++) { const ff = f + 0.13 * (rn(sd + q * 9 + j * 4) - 0.5), a = a0 + q * 1.1 + (j / m) * TAU + 0.7 * (rn(sd + q * 5 + j) - 0.5), e = 0.10 + 0.55 * f + 0.3 * (rn(sd + q * 3 + j * 7) - 0.5); card(B, add([x, y, z], lean, h * max(0.06, ff)), nrm([cos(a), e, sin(a)]), [0, 1, 0], l, l * 0.62, c.map((v) => v * (0.8 + 0.35 * rn(sd + j + q * 3))), 0.10, 0.04 * h, sd + j, 1, 0.5); } }
      for (const a of [a0, a0 + PI / 2]) card(B, add([x, y, z], lean, h * 0.62), lean, [cos(a), 0, sin(a)], h * 0.42, h * 0.24, c.map((v) => v * 1.15), 0, 0.05 * h, sd, 1, 0.8); B.close();
    } else if (b.k === 'rock') {
      B.open(x, y, z, 54, h); const c = hx(['#8C8A84', '#7C7A76', '#989488'][sd % 3]), ex = [1.0 + 0.5 * rn(sd + 1), 0.62 + 0.3 * rn(sd + 2), 0.85 + 0.3 * rn(sd + 3)], NA = 9, NB = 5, cu = Array.from({ length: 7 }, (_, k) => [nrm([rn(sd + k) - 0.5, rn(sd + k * 3 + 1) - 0.3, rn(sd + k * 7 + 2) - 0.5]), 0.62 + 0.26 * rn(sd + k * 11)]), pos = (i, j) => { const f = (i / NB) * PI * 0.72, a = (j / NA) * TAU, d = [cos(a) * sin(f), cos(f), sin(a) * sin(f)]; let r = 1; for (const [m, q] of cu) { const e = d[0] * m[0] + d[1] * m[1] + d[2] * m[2]; if (e * r > q) r = q / e; } const q = [d[0] * r * ex[0] * h, d[1] * r * ex[1] * h, d[2] * r * ex[2] * h], cc = cos(a0), sc = sin(a0); return [x + q[0] * cc - q[2] * sc, y + q[1] * 0.95 - 0.02, z + q[0] * sc + q[2] * cc]; };
      B.sheet(NB, NA, (i, j) => { const p = pos(i, j), p1 = pos(min(NB, i + 1), j), p0 = pos(max(0, i - 1), j), q1 = pos(i, j + 1), q0 = pos(i, j - 1); let m = i ? cross([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]]) : [0, 1, 0]; if (m[0] * (p[0] - x) + m[1] * (p[1] - y + 0.1) + m[2] * (p[2] - z) < 0) m = [-m[0], -m[1], -m[2]]; return B.v(p, nrm(m), c, M.rock, i > 3 ? 0.45 : 1, j * 0.1, i * 0.1); }); B.close();
    } else if (b.k === 'twig') {
      B.open(x, y, z, 26, h); const d = nrm([cos(a0), -g[0] * cos(a0) * -1 + -g[1] * sin(a0) * -1, sin(a0)]), c = rn(sd + 5) < 0.55 ? hx('#C08A4C') : hx('#8C9C58'), s = nrm(cross(d, up)); for (const [f, r] of [[0, 1], [0.35, 0.65], [0.5, 0.55]].slice(0, 2 + sd % 2)) { const e = nrm(add(d, s, f ? (sd % 2 ? 0.8 : -0.8) * (f > 0.4 ? -1 : 1) : 0)); card(B, add(add([x, y, z], up, 0.022 + 0.03 * f), d, h * f), e, up, h * r, h * r * 0.6, c, 0.05, 0, 0, 1, 0.75); } B.close();
    } else {
      B.open(x, y, z, 17, h); const d = nrm([cos(a0), 0.25 * (rn(sd) - 0.3), sin(a0)]), s = nrm(cross(d, [0, 1, 0])), t = cross(s, d), pr = [[0.15, -1.1], [0.72, -0.72], [0.78, -0.2], [0.55, 0.45], [0.08, 1.05]]; B.sheet(4, 6, (i, j) => { const a = (j / 6 + (i % 2) / 12) * TAU, [k, l] = pr[i], m = nrm(add([s[0] * cos(a), s[1] * cos(a), s[2] * cos(a)], t, sin(a))); return B.v(add(add([x, y + h * 0.62, z], d, l * h), m, k * h), nrm(add(m, d, l * 0.5)), hx((i + j) % 2 ? '#8A6040' : '#4C3424'), M.plain, 0.6 + 0.4 * max(0, m[1])); }); B.close();
    }
  }
  return { B, cut };
}

// ═════════ 三、材质 ═════════
const NZ = 'vec2 cuV(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), q = mod(i + g, 289.0), h = fract(sin(vec2(dot(q, vec2(127.1, 311.7)), dot(q, vec2(269.5, 183.3)))) * 43758.5453), r = g + 0.15 + 0.7 * h - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(sqrt(a), sqrt(b) - sqrt(a)); } ' + 'float cuH2(vec2 p) { p = mod(p, 289.0); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float cuN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cuH2(i), cuH2(i + vec2(1.0, 0.0)), f.x), mix(cuH2(i + vec2(0.0, 1.0)), cuH2(i + vec2(1.0, 1.0)), f.x), f.y); }';
const SKY = 'float cuSky(vec2 w) { return textureLod(u_cnF, (w - vec2(732.0, -414.0)) / 348.0, 1.0).a; }';
const WIND = 'vec3 cuWind(vec3 w, float ph0) { float ph = ph0 + w.x * 0.31 + w.z * 0.23, gust = 0.62 + 0.38 * sin(uDW * 0.47 - w.x * 0.021 + w.z * 0.013), w1 = sin(uDW * 1.7 + ph), w2 = sin(uDW * 3.9 + ph * 1.7); return vec3(gust * (0.55 + w1 + 0.35 * w2), gust * w1, gust * 0.45 * sin(uDW * 1.3 + ph * 1.3)); }';   // 跟 dress.js 的 dress-wind 同一条
// 薄叶子：太阳从背面照过来会透亮（three 的打光函式外面再包一层；影子已经算在 color 里）
const thin = (k) => `#include <lights_physical_pars_fragment>
#undef RE_Direct
void cuDirect(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) { RE_Direct_Physical(L, gp, gn, gv, gc, m, r); float lf = ${k}; if (lf > 0.01) { float d = dot(gn, L.direction), b = clamp(0.42 - 0.75 * d, 0.0, 0.9), v = pow(saturate(dot(-gv, L.direction)), 4.0); r.directDiffuse += lf * L.color * m.diffuseColor * vec3(0.24, 0.33, 0.08) * (b + 0.8 * v); } }
#define RE_Direct cuDirect`;
function fernMat(ctx, U, fold) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 }); m.name = '針葉島的蕨'; m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aI, aJ; uniform float uDW, uFar; uniform sampler2D u_cnF; varying vec3 vTkP; varying vec2 vCuv; varying vec4 vCol;
${SKY}
${WIND}
float cuH(float n) { return fract(sin(n * 12.9898 + 4.137) * 43758.5453); }`)
      .replace('#include <beginnormal_vertex>', `
float fi = position.x, cu = position.y, cv = position.z, sd = aJ.x, h1 = cuH(sd + fi * 7.13), h2 = cuH(sd * 1.7 + fi * 3.71 + 2.0), h3 = cuH(sd * 2.3 + fi * 1.37 + 5.0), yg = step(${(NF - 2.5).toFixed(1)}, fi);
vec3 root = (modelMatrix * vec4(aI.xyz, 1.0)).xyz; float cd = distance(cameraPosition, root), ck = 1.0 - smoothstep(uFar * 0.72, uFar, cd + (cuH(sd) - 0.5) * uFar * 0.12);
float az = fi * 2.39996 + sd * 6.2832 + (h1 - 0.5) * 0.7, el = mix(mix(1.02, 1.32, h2), 1.45, yg), LL = aI.w * mix(1.5, 1.95, h3) * mix(1.0, 0.72, yg);
vec2 b1 = LL * 0.62 * vec2(cos(el), sin(el)), b2 = LL * mix(vec2(0.60 + 0.16 * h1, 0.24 + 0.36 * h2), vec2(0.34, 0.80), yg), q = 2.0 * cu * (1.0 - cu) * b1 + cu * cu * b2, tg = normalize((1.0 - cu) * b1 + cu * (b2 - b1) + vec2(1e-4, 1e-4));
vec3 cD = vec3(cos(az), 0.0, sin(az)), cT = vec3(cD.x * tg.x, tg.y, cD.z * tg.x), cS = vec3(-cD.z, 0.0, cD.x), cNn = cross(cS, cT); if (cNn.y < 0.0) cNn = -cNn;
float ro = (h3 - 0.5) * 0.7 * cu, W = LL * 0.168; vec3 S2 = cS * cos(ro) + cNn * sin(ro); cNn = cNn * cos(ro) - cS * sin(ro);
vec3 cuP = vec3(cD.x * q.x, q.y, cD.z * q.x) + S2 * cv * W * 0.96 + cNn * abs(cv) * W * ${fold ? '(0.30 - 0.55 * cu * cu)' : '0.0'}; vec3 objectNormal = normalize(cNn - S2 * cv * ${fold ? '0.32' : '0.0'}); objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.30));
cuP += cuWind(root, sd * 6.2832 + fi * 0.9) * vec3(0.060, 0.022, 0.060) * LL * cu * cu; cuP.y += dot(aJ.zw, cuP.xz) * (1.0 - 0.35 * cu); cuP *= ck;
float tv = max(0.0, (cu - 0.14) / 0.86); vCuv = vec2(192.0 + cv * 186.0, mix(1010.0, 36.0, tv)) / 1024.0;
float age = clamp(aJ.y + 0.9 * step(0.90, h2) * (1.0 - yg) + 0.22 * (h1 - 0.5), 0.0, 1.0); vec3 tn = mix(vec3(0.84, 0.98, 0.80), vec3(1.30, 1.34, 0.90), yg); tn = mix(tn, vec3(1.20, 1.02, 0.72), smoothstep(0.15, 0.55, age)); tn = mix(tn, vec3(2.1, 0.86, 0.72), smoothstep(0.6, 1.0, age));
vCol = vec4(tn * (0.86 + 0.3 * h3) * mix(0.62, 1.08, smoothstep(0.0, 0.85, cu)), (0.22 + 1.10 * cuSky(root.xz)) * mix(0.30, 1.0, smoothstep(0.02, 0.62, cu)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = aI.xyz + cuP; vTkP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf; varying vec3 vTkP; varying vec2 vCuv; varying vec4 vCol;').replace('#include <map_fragment>', `{ vec4 t = texture2D(uLeaf, vCuv); vec2 e = fwidth(vCuv) * 1024.0; float lod = log2(max(max(e.x, e.y), 1.0)); diffuseColor.rgb *= t.rgb * vCol.rgb; diffuseColor.a = t.a * (1.0 + 0.13 * lod); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <lights_physical_pars_fragment>', thin('1.0'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vCol.a; reflectedLight.indirectSpecular *= vCol.a * 0.6; reflectedLight.directDiffuse *= mix(0.55, 1.0, min(1.0, vCol.a)); reflectedLight.directSpecular *= 0.55;');
  }; m.customProgramCacheKey = () => 'conunder-fern' + (fold ? 1 : 0); return ctx.nightLit(m);
}
function bitMat(ctx, U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 }); m.name = '針葉島的倒木和小东西'; m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aO, aK; attribute vec2 aUv; uniform float uDW, uZoom; uniform sampler2D u_cnF; varying vec3 vTkP, vNw; varying vec2 vCuv; varying vec4 vCol;
${SKY}
${WIND}`).replace('#include <begin_vertex>', `vec3 root = (modelMatrix * vec4(aO.xyz, 1.0)).xyz; float cd = distance(cameraPosition, root), big = step(75.0, aO.w), fr = aO.w * uZoom, ck = 1.0 - smoothstep(fr * 0.74, fr * 0.98, cd); vec3 transformed = aO.xyz + (position - aO.xyz) * mix(ck, 1.0, big); if (aK.z > 0.0) transformed += cuWind(root, aK.w) * vec3(1.0, 0.35, 1.0) * aK.z;
vTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vNw = normal; vCuv = aUv; vCol = vec4(aK.x, aK.y, (0.22 + 1.10 * cuSky(root.xz)) * aK.y, mix(1.0, ck, big));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uLeaf; varying vec3 vTkP, vNw; varying vec2 vCuv; varying vec4 vCol; float cuB = 0.0, cuR = 0.86, cuLf = 0.0;
${NZ}`).replace('#include <map_fragment>', `
{ float k = floor(vCol.x + 0.5), px = fwidth(vTkP.x) + fwidth(vTkP.y) + fwidth(vTkP.z), n1 = 1.0 - smoothstep(0.01, 0.06, px), n2 = 1.0 - smoothstep(0.05, 0.3, px); vec3 wn = normalize(vNw); vec2 wq = mat2(0.80, 0.60, -0.60, 0.80) * mod(vTkP.xz + vTkP.y * vec2(0.37, 0.53), 256.0), wr = mat2(0.28, 0.96, -0.96, 0.28) * wq;
  if (vCol.w < 0.999) { float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dn >= vCol.w) discard; }
  if (k > 2.5 && k < 3.5) { vec4 t = texture2D(uLeaf, vCuv); vec2 e = fwidth(vCuv) * 1024.0; diffuseColor.rgb *= mix(t.rgb, vec3(dot(t.rgb, vec3(0.3, 0.6, 0.1))), 0.15) * 2.3; diffuseColor.a = t.a * (1.0 + 0.06 * log2(max(max(e.x, e.y), 1.0))); cuLf = 1.0; cuR = 0.95; }
  else { float moss = 0.0;
    if (k < 0.5) {   // 树皮：一块块竖长的鳞，中间是深缝
      vec2 q = vCuv * vec2(2.4, 13.5); q += (vec2(cuN(vCuv * vec2(5.0, 14.0)), cuN(vCuv * vec2(6.0, 17.0) + 19.0)) - 0.5) * 1.1; vec2 vo = cuV(q); float f = cuN(vCuv.yx * vec2(70.0, 16.0)), f2 = cuN(vCuv.yx * vec2(38.0, 9.0) + 5.0), h = smoothstep(0.0, 0.20, vo.y + 0.10 * (f2 - 0.5)) * (0.70 + 0.30 * f2); h = mix(0.66, h, n2);
      diffuseColor.rgb *= mix(vec3(0.44, 0.39, 0.35), vec3(1.10, 1.05, 1.00), h) * (0.80 + 0.40 * f * n1 + 0.20 * (1.0 - n1)) * (0.86 + 0.28 * f2); cuB = h * 0.009 * n2 * (1.0 - smoothstep(0.02, 0.08, px)); moss = 0.10;
    } else if (k < 1.5) { float g = cuN(vec2(vCuv.x * 1.6, vCuv.y * 46.0)), g2 = cuN(vec2(vCuv.x * 5.0, vCuv.y * 130.0)); diffuseColor.rgb *= mix(vec3(0.48, 0.42, 0.38), vec3(1.12, 1.03, 0.92), smoothstep(0.2, 0.8, g * 0.65 + g2 * 0.35 * n1 + 0.17 * (1.0 - n1))); cuB = g * 0.012 * n2; moss = -0.35;
    } else if (k < 2.5) { float a = cuN(wq * 3.1), b = cuN(wr * 11.0 + vTkP.y * 9.0), c = cuN(wq * 41.0 + vTkP.y * 31.0); diffuseColor.rgb *= 0.55 + 0.35 * a + 0.32 * b + 0.24 * (c - 0.5) * n1; cuB = (a * 0.03 + b * 0.012) * n2 + c * 0.003 * n1; moss = 0.16; }
    if (k < 2.5) {   // 青苔：朝天的、背阴的那面一垫一垫
      float a = cuN(wq * 1.7 + 7.0), b = cuN(wq * 6.3 + 2.0), c = 0.6 * cuN(wr * 37.0 + vTkP.y * 23.0) + 0.4 * cuN(wq * 71.0), ms = smoothstep(0.44, 0.70, 0.50 * wn.y + 0.42 * a + 0.24 * b + moss * 1.0 - 0.10); vec3 mc = mix(vec3(0.066, 0.098, 0.018), vec3(0.205, 0.250, 0.052), clamp(0.55 * b + 0.45 * c * n1 + 0.2, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, mc, ms * 0.93); cuB = mix(cuB, 0.018 + 0.016 * b * n2, ms); cuR = mix(k > 1.5 ? 0.8 : 0.88, 0.96, ms); } } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cuR;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
if (cuLf > 0.5) normal = normalize(vNormal); else if (cuB > 0.0) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 g = sign(dt) * (clamp(dFdx(cuB), -0.02, 0.02) * r1 + clamp(dFdy(cuB), -0.02, 0.02) * r2); normal = normalize(abs(dt) * normal - g * 0.85); }`)
      .replace('#include <lights_physical_pars_fragment>', thin('cuLf * 0.3'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vCol.z; reflectedLight.indirectSpecular *= vCol.z * mix(0.6, 0.12, cuLf); reflectedLight.directSpecular *= 1.0 - 0.85 * cuLf; reflectedLight.directDiffuse *= mix(0.45, 1.0, vCol.y) * mix(1.0, 0.70, cuLf); reflectedLight.indirectDiffuse *= 1.0 + 0.6 * cuLf;');
  }; m.customProgramCacheKey = () => 'conunder-bits'; return ctx.nightLit(m);
}

// ═════════ 四、放进场景 ═════════
// 一丛蕨：每个点只记［第几片叶、从根到尖几成、中间往旁边几成］
export function fernGeo(full) {
  const p = [], ix = [], rows = full ? [0.14, 0.34, 0.56, 0.78, 1] : [0.14, 0.52, 1], vs = full ? [-1, 0, 1] : [-1, 1];
  for (let f = 0; f < NF; f++) { let o = p.length / 3; p.push(f, 0, -0.035, f, 0, 0.035, f, 0.145, -0.035, f, 0.145, 0.035); ix.push(o, o + 1, o + 3, o, o + 3, o + 2); o += 4; const m = vs.length; for (const u of rows) for (const v of vs) p.push(f, u, v); for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < m; j++) { const a = o + i * m + j; ix.push(a, a + 1, a + m + 1, a, a + m + 1, a + m); } }
  return { p: new Float32Array(p), i: new Uint16Array(ix) };
}
export function buildConUnder(ctx) {
  const { scene, camera, lo } = ctx, solids = [], U = { uDW: WIND_U, uFar: { value: RF }, uZoom: { value: 1 }, u_cnF: CON_FLOOR.U.u_cnF, uLeaf: { value: null } }, st = window.__conunder = { ready: false };
  let on = false, S = null; const v3 = new THREE.Vector3(), dir = new THREE.Vector3(), fr = new THREE.Frustum(), fm = new THREE.Matrix4(), sp = new THREE.Sphere();
  ctx.near(700, async () => {
    const T0 = performance.now(), rest = () => ctx.rest(), H = (x, z) => ctx.H(x, z), go = async (g) => { for (;;) { const a = performance.now(), q = g.next(); st.long = max(st.long || 0, performance.now() - a); st.work = (st.work || 0) + performance.now() - a; if (q.done) return q.value; await rest(); } };
    const tex = await new THREE.TextureLoader().loadAsync(new URL('./textures/cu_leaf.webp', import.meta.url).href); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; U.uLeaf.value = tex; if (ctx.renderer) ctx.renderer.initTexture(tex);
    for (let i = 0; i < 80 && window.__conrock && !window.__conrock.near; i++) await new Promise((r) => setTimeout(r, 100));   // 等岩石先摆好（最多八秒）：蕨才知道哪里是岩石脚
    const rocks = window.__conrock && window.__conrock.near ? (window.__conx || []).flatMap((m) => m.solids || []).filter((q) => q.h) : [], trees = ctx.isl.trees.filter((t) => !t.gone);
    const D = await go(underPlan({ H, trees, rocks, lo })), { B, cut } = await go(underGeo(D, H));
    for (const o of D.logs) { solids.push({ x: o.x, z: o.z, r: o.L / 2 + 0.2, h: { x: o.x, z: o.z, w: o.L * 0.94, d: o.r * 1.7, yaw: atan2(o.dz, o.dx), top: o.y + o.r } }); if (o.stump) solids.push({ x: o.stump[0], z: o.stump[1], r: o.stump[2] }); }
    // 蕨：两份样子（近、远），各自一条「这次要画哪几丛」的清单
    const nF = D.F.length, F = new Float32Array(nF * 8); D.F.forEach((q, i) => F.set([q[0] - CI.x, q[1], q[2] - CI.z, ...q.slice(3)], i * 8)); const cells = []; for (let i = 0; i < nF;) { const a = floor(D.F[i][0] / CELL), b = floor(D.F[i][2] / CELL); let j = i, y0 = 1e9, y1 = -1e9; while (j < nF && floor(D.F[j][0] / CELL) === a && floor(D.F[j][2] / CELL) === b) { y0 = min(y0, D.F[j][1]); y1 = max(y1, D.F[j][1]); j++; } cells.push({ x: (a + 0.5) * CELL, z: (b + 0.5) * CELL, y: (y0 + y1) / 2 + 0.5, r: hypot(CELL * 0.72, (y1 - y0) / 2 + 0.8) + 1, i0: i, i1: j }); i = j; } await rest();
    const cap = lo ? [36, 150] : [110, 460], fern = [1, 0].map((full, k) => { const q = fernGeo(full), g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap[k] * 8), 8); ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(q.p, 3)); g.setIndex(new THREE.BufferAttribute(q.i, 1)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(q.p.length / 3 * 4).fill(127), 4, true)); g.setAttribute('aI', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aJ', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = 1; const m = new THREE.Mesh(g, fernMat(ctx, U, full)); m.name = full ? 'conunder-fern-near' : 'conunder-fern-far'; m.receiveShadow = true; m.userData.ib = ib; m.userData.tri = q.i.length / 3; m.userData.cap = cap[k]; return m; });
    // 倒木、小东西：点都放好，编号每次重排
    const g0 = new THREE.BufferGeometry(), N8 = new Int8Array(B.n.length / 3 * 4); for (let i = 0; i < B.n.length / 3; i++) for (let e = 0; e < 3; e++) N8[i * 4 + e] = round(127 * B.n[i * 3 + e]); g0.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.p), 3)); g0.setAttribute('normal', new THREE.BufferAttribute(N8, 4, true)); g0.setAttribute('color', new THREE.BufferAttribute(new Float32Array(B.c), 3)); g0.setAttribute('aO', new THREE.BufferAttribute(new Float32Array(B.o), 4)); g0.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(B.k), 4)); g0.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(B.u), 2)); const src = new Uint32Array(B.i), mat = bitMat(ctx, U); await rest();
    const part = (objs, name, mx) => { const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); const ib = new THREE.BufferAttribute(new Uint32Array(mx), 1); ib.setUsage(THREE.DynamicDrawUsage); g.setIndex(ib); g.setDrawRange(0, 3); const m = new THREE.Mesh(g, mat); m.name = name; m.receiveShadow = true; m.userData.objs = objs; m.userData.ib = ib; return m; }, all = B.objs, LO = all.slice(0, cut.logs), BI = all.slice(cut.logs), sum = (L) => L.reduce((a, o) => a + o.i1 - o.i0, 0), bits = [part(LO, 'conunder-logs', sum(LO)), part(BI, 'conunder-bits', min(sum(BI), lo ? 9000 : 21000))]; bits[0].castShadow = true;
    // 倒木的影子：断开的淡出不管它，直接用同样的形状
    for (const m of [...fern, ...bits]) { m.position.set(CI.x, 0, CI.z); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; m.frustumCulled = false; m.userData.noMirror = true; m.onBeforeRender = () => {}; }
    const grp = new THREE.Group(); grp.add(...fern, ...bits); await ctx.compile(grp); for (const m of [...fern, ...bits]) { m.visible = false; scene.add(m); await rest(); }
    S = { fern, bits, cells, F, src, lod: new Uint8Array(nF), p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), z: 0 }; Object.assign(st, { ready: true, ms: round(performance.now() - T0), work: round(st.work), long: +st.long.toFixed(1), ferns: nF, logs: D.logs.map((o) => toL(o.x, o.z).map((v) => +v.toFixed(1))), bits: D.bits.length, solidTris: sum(all) / 3, rocks: rocks.length, plan: D }); if (ctx.dirty) ctx.dirty();
  });
  // 重排：镜头走了一米或转了几度才做；蕨近的先放，放满就停
  function fill() {
    const c = camera.position, { fern, bits, cells, F, src, lod } = S; camera.updateMatrixWorld(); fr.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); S.p.copy(c); camera.getWorldDirection(S.d); S.z = camera.projectionMatrix.elements[5]; const zm = cl(S.z / 1.732, 1, 2.2), far = RF * min(zm, 1.6); U.uFar.value = far; U.uZoom.value = min(zm, 1.6);
    const see = (x, y, z, r) => { v3.set(x, y, z); sp.center.copy(v3); sp.radius = r + 1.2 + 0.10 * v3.distanceTo(c); return fr.intersectsSphere(sp); }, L = []; for (const q of cells) { const d = hypot(q.x - c.x, q.y - c.y, q.z - c.z) - q.r; if (d < far && see(q.x, q.y, q.z, q.r)) L.push([d, q]); } L.sort((a, b) => a[0] - b[0]);
    const A = fern.map((m) => m.userData.ib.array), n = [0, 0], R1 = 20 * zm; for (const [, q] of L) for (let i = q.i0; i < q.i1; i++) { const o = i * 8, d = hypot(F[o] + CI.x - c.x, F[o + 1] - c.y, F[o + 2] + CI.z - c.z); if (d > far * 1.06) continue; let k = d < (lod[i] ? R1 + 1.5 : R1 - 1.5) ? 0 : 1; if (k === 0 && n[0] >= fern[0].userData.cap) k = 1; lod[i] = 1 - k; if (n[k] >= fern[k].userData.cap) continue; A[k].set(F.subarray(o, o + 8), n[k] * 8); n[k]++; }
    fern.forEach((m, k) => { const ib = m.userData.ib; ib.clearUpdateRanges(); ib.addUpdateRange(0, n[k] * 8); ib.needsUpdate = true; m.geometry.instanceCount = n[k]; m.visible = n[k] > 0; });
    const T = bits.map((m, k) => { const ib = m.userData.ib, a = ib.array; let e = 0; for (const o of m.userData.objs) { const x = o.x + CI.x, z = o.z + CI.z, d = hypot(x - c.x, o.y - c.y, z - c.z); if (d > o.far * U.uZoom.value || (k ? !see(x, o.y + 0.3, z, o.r) : false)) continue; const l = o.i1 - o.i0; if (e + l > a.length) break; for (let i = 0; i < l; i++) a[e + i] = src[o.i0 + i]; e += l; } ib.clearUpdateRanges(); ib.addUpdateRange(0, e); ib.needsUpdate = true; m.geometry.setDrawRange(0, e); m.visible = e > 0; return e / 3; });
    st.now = { near: n[0], far: n[1], tris: [n[0] * fern[0].userData.tri, n[1] * fern[1].userData.tri, ...T] }; st.max = max(st.max || 0, st.now.tris.reduce((a, b) => a + b, 0));
  }
  return {
    solids,
    update(dt, t, d) {
      if (!S) return; const v = d < 330; if (v !== on) { on = v; if (!v) for (const m of [...S.fern, ...S.bits]) m.visible = false; S.p.set(1e9, 0, 0); if (ctx.dirty) ctx.dirty(); } if (!v) return;
      camera.getWorldDirection(dir); if (camera.position.distanceToSquared(S.p) > 1 || dir.dot(S.d) < 0.9965 || abs(camera.projectionMatrix.elements[5] - S.z) > 0.03 * S.z) { fill(); }
    },
    probe: () => ({ ...st, plan: undefined }),
  };
}
