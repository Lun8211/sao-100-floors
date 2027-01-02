// pzquay.js — 第 61 层 转移门广场的「水边那一圈」（2026-12-28 整座重做）：码头侧墙和压边石、下码头的弧形台阶、四盏弯脖子灯、广场外圈边石和石壁、蘑菇形系船柱、缆绳
//   照原著：码头是一条宽石堤，边上没有护栏；灯＝粗铁筒上接一根细杆，到顶弯过去吊一颗菱形的灯；系船柱＝扁扁的蘑菇帽
//   码头面、广场面由 pzfloor.js 画，这里只砌面以外看得到的；座标见 plazaplan.js（y＝离广场石板几米，码头面 −0.4、水面 −3）
import { dice, mix } from './pzkit.js';
import { BOLL, LAMP, LAMPS, PZ, QY, RIM, RING } from './plazaplan.js';

const { PI, sin, cos, asin, min, max, hypot, floor } = Math, TAU = PI * 2;
const DK = QY.y - PZ.y, WL = -PZ.y, X = QY.w / 2, Z0 = -(PZ.r - 2), Z1 = Z0 - QY.len;       // 码头面、水面多高；码头半宽、从哪到哪
const BAY = 5, KP = 2.36, KC = KP * 4, CN = X - 0.28;                                       // 侧墙一间几米、压边石一块几米、尽头那排压边石的半长（刚好 8 块）、转角石墩的中心
const TOP = -2.72, BOT = -4.6;                                                              // 码头侧墙：粗凿大石从哪到哪
const ROPES = [1, 5, 14, 36, 41];                                                       // 哪几根系船柱缠着缆绳（从大门右手边数起）

export function* build(M, S, tol) {
  const { plate, face, loft, surf, share, P, U, L, K, C } = M; void tol;
  const lin = (T, t) => { const i = min(T.length - 2, max(0, floor(t))); return mix(T[i], T[i + 1], t - i); };
  // 一张皮：G＝一排排的点（每一排点数一样）。每一格不管宽窄都占一样的份，算出来的法线就会偏向大面：小斜边只负责把光转过去，一两个面就像磨圆的石头
  //   同一个点连写两次＝硬边。o：wrap＝绕一圈、c＝里面的一点、dir＝大概朝哪、uv(点)＝自己给石纹位置；不给就照真的长度（v 往下是负的）
  const skin = (G, o = {}) => {
    const nv = G.length - 1, nu = G[0].length - 1 + (o.wrap ? 1 : 0), w = G[0].length, at = (i, j) => G[j][i % w], d = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const su = Array.from({ length: nu + 1 }, () => 0), sv = [0]; let best = -1; for (let j = 0; j <= nv; j++) { const s = [0]; for (let i = 1; i <= nu; i++) s.push(s[i - 1] + d(at(i, j), at(i - 1, j))); if (s[nu] > best) { best = s[nu]; s.forEach((q, i) => { su[i] = q; }); } } for (let j = 1; j <= nv; j++) { let s = 0; for (let i = 0; i <= nu; i++) s += d(at(i, j), at(i, j - 1)) / (nu + 1); sv.push(sv[j - 1] + s); }
    const f = (u, v) => { u = o.wrap ? u - floor(u + 1e-9) : min(1, max(0, u)); v = min(1, max(0, v)); const a = u * nu, b = v * nv, i = min(nu - 1, max(0, floor(a + 1e-6))), j = min(nv - 1, floor(b + 1e-6)), p = a - i, q = b - j; return [0, 1, 2].map((k) => mix(mix(at(i, j)[k], at(i + 1, j)[k], p), mix(at(i, j + 1)[k], at(i + 1, j + 1)[k], p), q)); };
    S.tag(() => surf(f, nu, nv, o.c || null, o.dir || null), (i) => { const c = L[i * 3], a = (L[i * 3 + 1] / C[c][0]) * nu, b = (L[i * 3 + 2] / C[c][1]) * nv, s = lin(su, a), t = lin(sv, b); L[i * 3 + 1] = s / (su[nu] || 1) * C[c][0]; L[i * 3 + 2] = t / (sv[nv] || 1) * C[c][1]; const q = o.uv ? o.uv([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], a, b) : [s * (o.ku || 1), (o.v0 || 0) - t]; U[i * 2] = q[0]; U[i * 2 + 1] = q[1]; });
  };
  const lathe = (cx, cz, R, n) => skin(R.map(([y, r]) => Array.from({ length: n }, (_, i) => [cx + cos(i / n * TAU) * r, y, cz - sin(i / n * TAU) * r])), { wrap: 1, c: [cx, (R[0][0] + R[R.length - 1][0]) / 2, cz], v0: R[0][0] });   // 绕一圈磨圆的：R＝从上到下 [y, 半径]
  // 泡过水的石头：越靠近水面越暗（水面上 0.7 米开始），水面以下最暗
  const wet = (fn) => S.tag(fn, (i) => { const t = min(1, max(0, (WL + 0.85 - P[i * 3 + 1]) / 0.8)); K[i * 2 + 1] = Math.round(K[i * 2 + 1] * (1 - 0.40 * t * t * (3 - 2 * t))); });
  // 粗凿的大石：四边斜进去，中间一个歪歪的尖把面分成四片凿痕（棱是硬的，光一扫就看得出是凿的）；块跟块的缝共用同一条线，所以没有破洞
  //   rows＝一层层的高度（从上到下）、cuts＝每一层的竖缝（头尾差刚好一段的长度，接到隔壁那一段才对得起来）、to(横, 高, 凸几米)
  const crag = (to, rows, cuts, seed, bul) => {
    const R = dice(seed), e8 = (Q) => [0, 1, 2, 3].flatMap((i) => [Q[i], Q[(i + 1) % 4]]); for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k + 1 < cuts[r].length; k++) {
      const a = cuts[r][k], b = cuts[r][k + 1], t = rows[r], u = rows[r + 1], h = min(0.10, (t - u) * 0.16), g = mix(0.35, 1, R()) * bul, j = () => (R() - 0.3) * 0.13, A = [[a, u], [b, u], [b, t], [a, t]], B = [[a + h + j(), u + h + j() * 0.7], [b - h - j(), u + h + j() * 0.7], [b - h - j(), t - h - j() * 0.7], [a + h + j(), t - h - j() * 0.7]].map((q) => [...q, g * mix(0.45, 1.0, R())]), m = [mix(a, b, mix(0.18, 0.82, R())), mix(t, u, mix(0.25, 0.70, R())), g * mix(0.80, 1.12, R())], p0 = to(mix(a, b, 0.5), mix(t, u, 0.5), -2), n0 = P.length / 3;
      const F = [A, B, B, [m, m, m, m]].map(e8), o = to(mix(a, b, 0.5), t, 1).map((q, i) => q - to(mix(a, b, 0.5), t, 0)[i]);
      skin(F.map((Q, i) => Q.map((q) => to(q[0], q[1], i ? q[2] : -0.11))), { c: p0, uv: (_, i, jj) => { const j0 = min(2, floor(jj + 1e-6)), i0 = min(6, floor(i + 1e-6)), p = i - i0, q = jj - j0; return [0, 1].map((e) => mix(mix(F[j0][i0][e], F[j0][i0 + 1][e], p), mix(F[j0 + 1][i0][e], F[j0 + 1][i0 + 1][e], p), q)); } });
      const c = L[n0 * 3]; C[c][0] = b - a; C[c][1] = t - u; for (let i = n0; i < P.length / 3; i++) { L[i * 3 + 1] = min(b - a, max(0, U[i * 2] - a)); L[i * 3 + 2] = min(t - u, max(0, U[i * 2 + 1] - u)); const v = [0, 1, 2].map((q) => M.N[i * 3 + q] + o[q] * 0.50), l = hypot(...v); v.forEach((q, w) => { M.N[i * 3 + w] = q / l; }); }   // 明暗图上摊平来放、不绕圈；法线往外偏一点，棱才不会像折纸
    }
  };

  // ───────── 码头侧墙的一间：x −2.5～2.5，z＝0 就是码头的边（世界 x＝±10），z 往外是水 ─────────
  M.part('QBAY', () => {
    const HW = 1.95, YS = -2.44, RI = 0.52, R = (HW * HW + RI * RI) / (2 * RI), A = asin(HW / R), cy = YS + RI - R, bow = (o, n) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(-A, A, i / n); return [sin(a) * (R + o), cy + cos(a) * (R + o)]; }), H = BAY / 2;
    S.smooth(132, 1.4); skin([[0, -0.59], [0.075, -0.632], [0.098, -0.70], [0.078, -0.765], [0.03, -0.80], [0, -0.90]].map(([z, y]) => [[-H, y, z], [H, y, z]]), { dir: [0, 0.2, 1], v0: -0.59 });   // 凸出来的石线
    S.smooth(124, 1); S.joint(25 + 128, () => face([-H, -1.6, 0], [H, -1.6, 0], [H, -0.9, 0], [-H, -0.9, 0], [0, 0, 1]));             // 挂铁环的那一条平石头：一定要平
    S.brick(122, 1); plate([[-H, -1.6], [H, -1.6], [H, YS + 0.02], [sin(A) * R + 0.005, YS + 0.02], ...bow(0.2, 7).reverse(), [-sin(A) * R - 0.005, YS + 0.02], [-H, YS + 0.02]], 0);
    S.brick(96, 1); wet(() => plate([[-2.0, TOP - 0.02], [2.0, TOP - 0.02], ...bow(0.03, 7).reverse()], -0.42)); wet(() => face([-2, TOP, 0], [2, TOP, 0], [2, TOP + 0.05, -0.42], [-2, TOP + 0.05, -0.42], [0, 1, 0.1]));
    // 拱圈：九块拱石，外面、里面两条边都磨斜
    S.smooth(134, 2); S.joint(5 + 128, () => { const Q = [[0.27, -0.02], [0.27, 0.035], [0.245, 0.055], [0.05, 0.055], [0, 0.01], [0, -0.42]], n = 7; skin(Q.map(([o, z]) => bow(o, n).map(([x, y]) => [x, y, z])), { dir: [0, -0.1, 1], ku: 4.5 / (2 * A * (R + 0.27)) }); });
    loft([[-1.625, 0.185, 0.02], [-1.655, 0.185, 0.10], [-1.96, 0.13, 0.10], [-2.0, 0.11, 0.05]].map(([y, w, z]) => [y, [[-w, -0.05], [-w, z], [w, z], [w, -0.05]]]));   // 正中间的拱顶石
    S.rough(118, 0.8); wet(() => crag((u, y, d) => [u - H, y, d + (y < -3 ? 0.10 : 0)], [TOP, -3.45], [[0.25, 1.9, 3.7, 5.25]], 61, 0.22)); face([-H, BOT, 0.10], [H, BOT, 0.10], [H, -3.44, -0.10], [-H, -3.44, -0.10], [0, 0, 1]);   // 水里看不到的那一截只放一片
  }); yield;
  // 拱脚的石墩：摆在两间中间（头尾不用：一头埋在广场底下、一头在转角石墩里）
  M.part('QPIER', () => { S.smooth(134, 1.6); wet(() => loft([[-2.40, 0.55, -0.01], [-2.42, 0.62, 0.07], [-2.52, 0.62, 0.07], [-2.565, 0.585, 0.03], [TOP - 0.06, 0.585, 0.03]].map(([y, w, z]) => [y, [[-w, -0.42], [-w, z], [w, z], [w, -0.42]]]))); });
  // 码头尽头两个转角：磨圆的石墩，线脚跟墙上那几道接在一起
  M.part('QCNR', () => { S.smooth(134, 1.4); wet(() => lathe(0, 0, [[-0.07, 0], [-0.105, 0.42], [-0.15, 0.51], [-0.33, 0.53], [-0.40, 0.48], [-0.61, 0.47], [-0.66, 0.565], [-0.78, 0.565], [-0.88, 0.49], [-2.50, 0.50], [-2.68, 0.64], [BOT, 0.70]], 11)); });
  // 压边石一块：里面那条边、上面两条边、两头都磨圆；两头往里收、再互相插进去一公分多，块跟块之间就是一道真的、看不穿的缝
  M.part('QCURB', () => { const h = KP / 2 + 0.014, Q = [[-0.50, -0.45], [-0.50, -0.275], [-0.468, -0.243], [0.0, -0.237], [0.043, -0.262], [0.058, -0.31], [0.058, -0.61]], cx = -0.22, cy = -0.42, r = (x, k) => Q.map(([z, y]) => { const l = hypot(z - cx, y - cy); return [x, y - (y - cy) / l * k, z - (z - cx) / l * k]; }); S.smooth(136, 1.6); const G = [r(-h, 0.042), r(-h + 0.045, 0), r(h - 0.045, 0), r(h, 0.042)]; skin(Q.map((_, i) => G.map((g) => g[i])), { c: [0, cy, cx], v0: 1 }); }); yield;

  // ───────── 广场下到码头的那一级弧形台阶 ─────────
  M.part('QSTEP', () => { const w = X + 0.02, n = 10, Q = [[56.42, -0.20], [56.965, -0.20], [57.03, -0.222], [57.05, -0.275], [57.05, -0.44]]; S.smooth(130, 1.4); S.joint(20 + 128, () => skin(Q.map(([r, y]) => { const a = asin(w / r); return Array.from({ length: n + 1 }, (_, i) => { const t = mix(-a, a, i / n); return [sin(t) * r, y, -cos(t) * r]; }); }), { dir: [0, 1, -0.8] })); for (const s of [-1, 1]) face([s * w, -0.46, -55.4], [s * w, -0.46, -56.165], [s * w, -0.20, -56.13], [s * w, -0.20, -55.4], [s, 0, 0]); });

  // ───────── 外圈边石和水里的石壁：一段 7.5 度，原点在广场中心 ─────────  两种大石排法轮流放，才看不出一直重复
  const W = 7.5, da = TAU / RIM.n, ring = (u, r, y) => { const a = (u / W - 0.5) * da; return [sin(a) * r, y, -cos(a) * r]; };
  const NOSE = [[56.12, 0.012], [56.46, 0.02], [56.575, -0.012], [56.62, -0.085], [56.585, -0.165], [56.50, -0.20], [56.45, -0.30], [56.35, -0.37], [56.44, -0.425], [56.335, -0.53], [56.32, -1.15]];   // [r, y]：圆鼻 → 凹线 → 凸线 → 光滑的墙
  const nose = () => { S.smooth(96, 1.5); share('rim', () => S.joint(25 + 128, () => skin(NOSE.map(([r, y]) => [0, 1, 2, 3].map((i) => ring(i * W / 3, r, y))), { dir: [0, 0.3, -1], uv: (_, i, b) => [i * W / 3, -b * 0.14] }))); };
  for (const [q, cuts, seed] of [['RIM', [[0.6, 2.9, 5.7, 8.1], [-0.7, 2.2, 4.3, 6.8], [1.2, 4.6, 8.7]], 7], ['RIMB', [[0.6, 3.6, 5.6, 8.1], [-0.7, 1.4, 4.7, 6.8], [1.2, 5.3, 8.7]], 23]]) {
    M.part(q, () => { nose(); S.rough(120, 0.8); wet(() => crag((u, y, d) => ring(u, 56.30 + d + (y < -2 ? 0.05 : 0) + (y < -3 ? 0.10 : 0), y), [-1.10, -1.84, -2.72, BOT], cuts, seed, 0.27)); }); yield;
  }

  M.part('RIMN', nose);

  // ───────── 蘑菇形系船柱 ─────────
  M.part('BOLL', () => { S.smooth(138, 2.4); lathe(0, 0, [[0.955, 0], [0.946, 0.150], [0.914, 0.272], [0.868, 0.350], [0.822, 0.381], [0.784, 0.372], [0.758, 0.290], [0.715, 0.140]], 24); lathe(0, 0, [[0.74, 0.158], [0.100, 0.176], [0.070, 0.216], [0.030, 0.226], [-0.03, 0.226]], 14); });
  // 缆绳：在柱子上绕三圈多，再从边石上垂到水里（麻绳＝料子 160，三股绞在一起的纹在 pzstone.js 照「绕着绳子几米、顺着绳子几米」画）
  M.part('ROPE', () => {
    const T = 2.8, r = 0.204, m = 66, NS = 6, RR = 0.034, Q = Array.from({ length: m + 1 }, (_, i) => { const t = i / m, a = -PI * 0.5 - (1 - t) * T * TAU, k = r + (i ? 0 : -0.06); return [cos(a) * k, 0.50 - t * 0.19, sin(a) * k]; });
    // 离开柱子以后：先松松地垂到石头上、贴着边石走、翻过圆边、自己往下坠（最后一段微微往外荡，不是一根直棍）
    const F = [Q[m - 1], Q[m], [0.118, 0.225, -0.262], [0.205, 0.105, -0.420], [0.270, 0.050, -0.600], [0.318, 0.052, -0.740], [0.338, 0.046, -0.835], [0.348, 0.020, -0.905], [0.353, -0.040, -0.948], [0.356, -0.130, -0.964], [0.360, -0.42, -0.985], [0.372, -1.10, -1.035], [0.366, -1.90, -1.065], [0.340, -2.70, -1.050], [0.300, -3.35, -0.990]];
    const cat = (p, q, u, w, t) => p.map((_, e) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * q[e] + (u[e] - p[e]) * t + (2 * p[e] - 5 * q[e] + 4 * u[e] - w[e]) * t2 + (3 * q[e] - p[e] - 3 * u[e] + w[e]) * t3); });
    for (let i = 1; i + 1 < F.length; i++) { const k = i < 9 ? 3 : 2; for (let j = 1; j <= k; j++) Q.push(cat(F[i - 1], F[i], F[i + 1], F[min(F.length - 1, i + 2)], j / k)); } const n = Q.length - 1, S0 = [0]; for (let i = 1; i <= n; i++) S0.push(S0[i - 1] + hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]));
    const rope = Q.map((p, i) => { const a = Q[max(0, i - 1)], b = Q[min(n, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...t) || 1, h = hypot(t[0], t[2]) / l, f = h > 0.2 ? [t[2] / l / h, 0, -t[0] / l / h] : [1, 0, 0], g = [(t[1] * f[2] - t[2] * f[1]) / l, (t[2] * f[0] - t[0] * f[2]) / l, (t[0] * f[1] - t[1] * f[0]) / l]; return Array.from({ length: NS }, (_, k) => { const w = (k + 0.5) / NS * TAU, c = cos(w) * RR, d = sin(w) * RR; return [0, 1, 2].map((e) => p[e] + f[e] * c + g[e] * d); }); });
    S.smooth(128, 2); S.as(160, () => skin(rope, { wrap: 1, uv: (p, a, b) => { const i = min(n - 1, floor(b)); return [a / NS, mix(S0[i], S0[i + 1], b - i)]; } }));
  }); yield;

  // ───────── 弯脖子高灯：y＝离码头面几米，往 +x 弯 ─────────
  M.part('LAMP', () => {
    const N = 6, ax = LAMP.arm, gy = LAMP.drop, hx = (r, y, i) => { const a = PI / 6 + i * TAU / N; return [ax + cos(a) * r, y, sin(a) * r]; };
    S.smooth(130, 2); S.post(0, 0, [[0.46, 0.12], [0.455, 0.25], [0.42, 0.285], [0.17, 0.295], [0.13, 0.36], [-0.04, 0.37]], 0.16);
    S.metal(60, 2); lathe(0, 0, [[2.10, 0.052], [2.03, 0.085], [1.97, 0.128], [1.88, 0.128], [1.83, 0.095], [1.79, 0.118], [0.80, 0.132], [0.76, 0.168], [0.68, 0.168], [0.62, 0.145], [0.45, 0.215]], 9);   // 下面粗的铁筒
    lathe(0, 0, [[7.12, 0.036], [6.96, 0.039], [6.93, 0.064], [6.86, 0.064], [6.83, 0.041], [2.06, 0.054]], 7);
    const g = S.bez([0, 7.1, 0], [0, 8.74, 0], [ax, 9.14, 0], [ax, 8.02, 0], 40).filter((_, i) => [0, 5, 9, 12, 15, 18, 20, 22, 24, 26, 28, 30, 32, 34, 37, 40].includes(i)); S.tube((v) => { const a = min(14, floor(v * 15 + 1e-6)), t = v * 15 - a; return [0, 1, 2].map((k) => mix(g[a][k], g[a + 1][k], t)); }, (v) => mix(0.036, 0.027, v), 6, 15);
    S.tube((v) => { const a = PI * (0.86 - v * 2.5), r = mix(0.27, 0.05, v ** 0.85); return [0.345 + cos(a) * r, 7.60 + sin(a) * r * 1.12, 0]; }, (v) => mix(0.020, 0.013, v), 4, 13);   // 弯脖子里那一卷：从杆上长出来，往上、往里卷
    lathe(ax, 0, [[8.20, 0.004], [8.13, 0.044], [8.05, 0.030], [7.99, 0.052], [7.90, 0.028], [7.80, 0.05]], 6);
    S.facet(ax, 0, [[gy + 0.57, 0.045], [gy + 0.47, 0.085], [gy + 0.375, 0.20], [gy + 0.35, 0.20]], N); S.facet(ax, 0, [[gy + 0.225, 0.375], [gy + 0.215, 0.425], [gy + 0.155, 0.425], [gy + 0.14, 0.375]], N); S.facet(ax, 0, [[gy - 0.34, 0.085], [gy - 0.40, 0.092], [gy - 0.45, 0.05], [gy - 0.56, 0.004]], N);
    for (let i = 0; i < N; i++) for (const [r0, y0, r1, y1] of [[0.19, gy + 0.36, 0.385, gy + 0.22], [0.385, gy + 0.15, 0.08, gy - 0.36]]) { const a = hx(r0, y0, i), b = hx(r1, y1, i), t = PI / 6 + i * TAU / N, s = [-sin(t) * 0.017, 0, cos(t) * 0.017], o = [cos(t) * 0.02, 0, sin(t) * 0.02], tri = (p) => [[p[0] - s[0], p[1], p[2] - s[2]], [p[0] + o[0], p[1], p[2] + o[2]], [p[0] + s[0], p[1], p[2] + s[2]]]; share('rib' + (y1 < y0 && r1 < r0), () => skin([tri(a), tri(b)], { c: [ax, gy, 0] })); }
    S.tag(() => S.glass(() => { S.facet(ax, 0, [[gy + 0.37, 0.18], [gy + 0.20, 0.375]], N); S.facet(ax, 0, [[gy + 0.17, 0.375], [gy - 0.37, 0.07]], N); }), (i) => { U[i * 2] = P[i * 3] - ax; U[i * 2 + 1] = P[i * 3 + 2]; });   // 玻璃不贴石纹：记下离灯心几米，材质拿它算里面那朵火在哪
  });
}

export const jobs = () => {
  const J = [['QSTEP', 0, 0]], R = dice(9), j = () => (R() - 0.5) * 0.018;
  for (let k = 0; k < 10; k++) { const z = Z0 - (k + 0.5) * BAY; J.push(['QBAY', X, z, -PI / 2], ['QBAY', -X, z, PI / 2]); if (k) J.push(['QPIER', X, Z0 - k * BAY, -PI / 2], ['QPIER', -X, Z0 - k * BAY, PI / 2]); }                                    // 右边的墙朝 +x、左边的朝 −x
  for (let k = 0; k < 4; k++) { J.push(['QBAY', -X + (k + 0.5) * BAY, Z1, PI]); if (k) J.push(['QPIER', -X + k * BAY, Z1, PI]); }
  for (let k = 0; k < 21; k++) { const z = Z1 + X - KC - (k + 0.5) * -KP; J.push(['QCURB', X, z, -PI / 2, j()], ['QCURB', -X, z, PI / 2, j()]); }                // 从转角往回排，最后一块钻进广场边石底下
  for (let k = 0; k < 8; k++) J.push(['QCURB', -KC + (k + 0.5) * KP, Z1, PI, j()]);
  for (const s of [-1, 1]) J.push(['QCNR', s * CN, Z1 + X - CN]);
  for (let k = 0; k < RIM.n; k++) J.push([k === 0 || k === RIM.n - 1 ? 'RIMN' : (k * 5) % 7 < 3 ? 'RIMB' : 'RIM', 0, 0, (k + 0.5) * TAU / RIM.n]);
  for (let k = 0; k < RING.n; k++) { const a = RING.a0 + (k + 0.5) * RING.da, x = BOLL.r * sin(a), z = -BOLL.r * cos(a); J.push(['BOLL', x, z, a]); if (ROPES.includes(k)) J.push(['ROPE', x, z, a + (R() - 0.5) * 0.5]); }
  for (const [x, z] of LAMPS) J.push(['LAMP', x, z, 0, DK]);
  return J;
};
