// e_horn.js — 月牙大鹿角（从 king_ac3.js 拆出来）：外圈两支大弧、每边三根小枝、中间一片尖拱玉绿薄片、六朵大白花、两颗月白小灯
//   用法：import { horns } 来自 './e_horn.js';   在 build(k) 里叫 horns(k, { … })，k 用架子原本给的，不用自己包 k.on（里面跟着「頭」骨头走）
//   o 可以给（都可以不写）：
//     slots: [角身, 角尖那一头, 花瓣]＝在你的 TINTS 里是第几号（可以有小数）。预设 [10.7, 12.7, 11]＝king_ac3.js 的 月白、粉金、最亮的月白；king_d3.js 用 [5, 6, 5]（月白、奶金、月白）
//     at: [往上, 往后]＝角根从预设的地方再挪几米（往后是正的）；w: 两支角根部离多远（米，预设 1.95；只有根部变宽，角尖照样碰在一起）；scale: 放大几倍（预设 1，从角根开始放大）
//     hs: c_head.js 的 scale（有改过才要给，角根会自己跟着头的大小走）
//     arch: false＝不要中间那片尖拱（两根内枝也不做）；arch: [下, 上]＝那片玻璃在你的 PANES 里从哪到哪（0～1，预设 [0.42, 0.86]）；cell: 玻璃格子多密（预设 1，架子 PANE = 0.5 时给 2 就跟原来一样）
//     flowers: false＝不要白花；lamps: false＝不要小灯
//   角根在哪（米，站好时）：头用 c_head.js 预设大小时大约 [±0.98, 12.4, 6.0]（真正的数字 horns 会还给你：{ root, top, tris }）；角顶大约比角根高 20 米
const { PI, sin, cos, abs, min, max, hypot, floor, sign } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), nrm = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const curve = (Q) => (t) => { const n = Q.length - 1, f = clamp(t) * n, i = min(n - 1, floor(f)), u = f - i, a = Q[max(0, i - 1)], b = Q[i], c = Q[i + 1], d = Q[min(n, i + 2)]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)); };

export function horns(k, o = {}) {
  const { M } = k, { use, surf } = M, SL = o.slots || [10.7, 12.7, 11], TN = (i) => clamp(i * 17, 0, 255), [T0, T1, TP] = SL.map(TN), HS = o.hs || [1.27, 1.20, 1.24], [UP, BACK] = o.at || [0, 0], W = o.w || 1.95, Z = o.scale || 1, AR = o.arch === false ? null : (Array.isArray(o.arch) ? o.arch : [0.42, 0.86]), CE = o.cell || 1, q9 = k.S / 3;
  const root = [W / 2, 8 + (RAW[1] - 8) * HS[1] + UP, 5.4 + (RAW[2] - 5.4) * HS[2] - BACK], R0 = [0.976, 9.267, 6.193];   // R0＝下面的图里角根画在哪
  // ───── 小工具 ─────
  const dirOf = (C, t) => nrm(sub(C(min(1, t + 0.01)), C(max(0, t - 0.01))));
  const tube = (C, R, nu, nv, up = [0.13, 1, 0.07]) => surf((u, v) => { const p = C(v), d = dirOf(C, v), s = nrm(crs(d, abs(dot(d, nrm(up))) > 0.97 ? [1, 0, 0.1] : up)), w = crs(s, d), a = u * TAU, r = R(v); return [0, 1, 2].map((i) => p[i] + (s[i] * cos(a) + w[i] * sin(a)) * r); }, nu, nv);
  const ball = (c, r, nu = 8, nv = 5, sq = 1) => surf((u, v) => { const a = u * TAU, b = mix(0.02, 0.98, v) * PI; return [c[0] + sin(b) * cos(a) * r, c[1] + cos(b) * r * sq, c[2] + sin(b) * sin(a) * r]; }, nu, nv, c);
  const petal = (c, d, n, l, w, cup, curl, nu, nv) => { const D = nrm(d), S = nrm(crs(D, n)), N = crs(S, D); surf((u, v) => { const q = 2 * u - 1, h = w * max(0.004, sin(PI * min(1, 0.06 + 0.94 * v ** 0.8))) ** 0.8; return add(add(add(c, D, l * v), S, q * h), N, cup * h * q * q + curl * l * v * v); }, nu, nv, null, N); };
  const bloom = (c, n, r) => { const N = nrm(n), X = nrm(crs(N, [0.3, 1, 0.2])), Y = crs(N, X); use('petal', TP); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, d = add(X.map((v) => v * cos(a)), Y, sin(a)); petal(add(c, d, r * 0.1), add(d, N, 0.35), N, r, r * 0.42, 0.3, -0.15, 2, 3); } use('glow', 200); ball(add(c, N, r * 0.18), r * 0.17, 5, 3); };
  const near = (C, p) => { let b = 0, m = 1e9; for (let i = 0; i <= 80; i++) { const d = hypot(...sub(C(i / 80), p)); if (d < m) { m = d; b = i / 80; } } return b; };
  // 两根内枝中间的一片玉绿薄片
  const web = (CL, a0, a1, CR, b0, b1, h0, h1, nu, nv) => { const v0 = M.K.length / 2; use('pane', 128); surf((u, v) => add(lerp(CL(mix(a0, a1, v)), CR(mix(b0, b1, v)), u), [0, 0, 0.35], sin(PI * u) * sin(PI * v)), nu, nv, null, [0, 0, 1]); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = v0 + j * (nu + 1) + i; M.K[q * 2] = 215; M.U[q * 2] = mix(h0, h1, j / nv) * 24 + M.P[q * 3] * 1.1 * CE; M.U[q * 2 + 1] = (M.P[q * 3 + 1] * 0.95 + 30) * CE; } };
  const AK = 0.94, A0 = [0.80, 8.75, 6.05], az = (x, y) => A0[2] - 0.24 * (y - A0[1]) + 0.75 * sin(x * 0.55 + 0.4) * ss(9, 13, y);
  const antler = (s, seed) => { const R = dice(seed), j = () => (R() - 0.5) * 0.5, P3 = ([x, y, dz = 0], i) => { const q = i ? 1 : 0.1, X = (A0[0] + (x - A0[0]) * AK + j() * q) * s, Y = A0[1] + (y - A0[1]) * AK + j() * q; return [X, Y, az(abs(X), Y) + dz + j() * q]; };
    // 一根叉：Q＝路过哪些点、r0 → r1 粗细、from＝从哪一点长出来；最尖一段是真的金
    const limb = (Q, r0, r1, nu, seg, gold = 0.80, from = null, skip = false) => { const L = Q.map(P3); if (from) L[0] = from; const C = curve(L), kn = R() * 9; if (skip) return C; const v0 = M.K.length / 2; use('skin', T0); surf((u, v) => { const t = v * (gold + 0.02), p = C(t), d = dirOf(C, t), S = nrm(crs(d, [0.1, 0.2, 1])), W9 = crs(S, d), a = u * TAU, r = (mix(r0, r1, t) + (from ? 0.5 * r0 * max(0, 1 - t * 9) : 0)) * (1 + 0.10 * sin(a * 3 + t * 9 + kn) + 0.08 * sin(t * 21 + kn)); return [0, 1, 2].map((i) => p[i] + (S[i] * cos(a) + W9[i] * sin(a)) * r); }, nu, seg); for (let q = v0; q < M.K.length / 2; q++) M.K[q * 2 + 1] = mix(T0, T1, ss(20, 26, M.P[q * 3 + 1])); use('gold', 235); tube((t) => C(mix(gold - 0.03, 1, t)), (t) => mix(r0, r1, gold) * 1.03 * max(0, 1 - t) ** 0.75 + 0.012, max(4, nu - 2), 4, [0.1, 0.2, 1]); return C; };
    const main = limb([[0.80, 8.55], [2.3, 10.3], [5.0, 11.6], [7.5, 13.8], [8.5, 16.9], [7.7, 20.0], [5.2, 22.5], [2.2, 24.2], [0.35, 25.6]], 0.95, 0.20, 10, 26, 0.86), at = (x, y) => main(near(main, P3([x, y], 0)));
    const inn = limb([[1.2, 9.4], [2.0, 11.4], [2.35, 14.0], [2.1, 16.6], [1.2, 18.9], [0.08, 20.6]], 0.50, 0.13, 7, 13, 0.86, at(1.5, 9.4), !AR);
    for (const [Q, r, a] of [[[[7.4, 13.8], [9.6, 14.0], [11.5, 15.6], [12.2, 18.2]], 0.42, at(7.4, 13.8)], [[[8.4, 17.6], [10.1, 19.0], [10.9, 21.0], [10.5, 23.2]], 0.34, at(8.4, 17.6)], [[[5.2, 22.5], [6.3, 24.2], [6.3, 26.6]], 0.26, at(5.2, 22.5)]]) { const C = limb(Q, r, 0.05, 6, 8, 0.70, a); if (o.lamps !== false && Q[0][1] === 13.8) { const p = C(0.97); use('gold', 225); tube((t) => add(p, [0, -1.7 * t, 0]), () => 0.03, 3, 1, [1, 0, 0]); use('glow', 40); ball(add(p, [0, -2.05, 0]), 0.36, 8, 6, 1.35); } }
    if (o.flowers !== false) for (const [t, r, dx] of s > 0 ? [[0.13, 1.35, 0.2], [0.36, 1.0, 0.5], [0.70, 0.8, 0.3]] : [[0.16, 1.05, -0.3], [0.30, 1.3, -0.5], [0.58, 0.85, -0.4]]) bloom(add(main(t), [0, 0.15, 0.85 - t * 0.6]), [dx, 0.35, 1], r); return inn; };
  const i0 = M.I.length; let top = 0;
  k.on('頭', () => { const v0 = M.P.length, a = antler(1, 11), b = antler(-1, 47); if (AR) web(b, 0.06, 0.985, a, 0.06, 0.985, AR[0], AR[1], 5, 11);
    for (let i = v0; i < M.P.length; i += 3) { const p = [M.P[i] * 1.22, 6.4 + (M.P[i + 1] - 6.4) * 1.22, 5.4 + (M.P[i + 2] - 5.4) * 1.22], h = p[1] - R0[1], wide = 1 + (W / (2 * R0[0]) / Z - 1) * (1 - ss(0, 13, h)); M.P[i] = p[0] * wide * Z * q9; M.P[i + 1] = (root[1] + h * Z) * q9; M.P[i + 2] = (root[2] + (p[2] - R0[2]) * Z) * q9; top = max(top, M.P[i + 1]); } });
  return { root: root.map((v) => v * q9), top, tris: (M.I.length - i0) / 3 };
}
const RAW = [0.956, 11.638, 5.853];   // 角根在 c_head.js 还没放大前的头上哪里（skull(0.60, 0.15, -0.35)）
