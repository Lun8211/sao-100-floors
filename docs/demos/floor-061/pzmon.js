// pzmon.js — 第 61 层 转移门广场「转移石台」（2026-12-28 整座重做；玩家传送过来第一眼、离眼睛最近的东西，所以最细）
//   两件：mon＝两级石台＋中间大石板＋左右的浮雕卷草＋斜着的大石碑；ob＝一根方尖碑（四角共用一份，每转 90 度摆一根，朝外的那两面永远是同一对）
//   座标：x 往右、y 离石板面几米、+z 朝着面对大门站着的人。石碑正面是斜的：先当成直的一块板在 (x, 沿斜面往上 t, 凸出来 o) 里砌好，再整块放斜（lay）
import { MON0 as MON, MONK } from './plazaplan.js';
import { ORN, mix } from './pzkit.js';
import { flyKit, VINES } from './pzfly.js';   // 蜻蜓柱

const { PI, sin, cos, abs, min, max, hypot, atan2, sign, sqrt, exp } = Math, TAU = PI * 2;
const { h: H, step: ST, w: W, d: D, tw: TW, obw: OW, obh: OH, st: Q } = MON;
// 方座的外侧要跟下面那级的边一样齐（原著：踏步夹在两个方座中间，方座一路落到地上）；图纸上的 MON.ob 比这里往里缩了 34 公分，回报里有写
const OB = MON.ob.map(([x, z]) => [sign(x) * (W + TW - OW), sign(z) * (D + TW - OW)]);
export const jobs = () => [['mon', 0, 0, 0, MONK.y, MONK.k], ...OB.flatMap(([x, z], i) => ['ob' + i, 'fly', VINES[i]].map((p) => [p, x * MONK.k, z * MONK.k, x < 0 ? (z > 0 ? 0 : PI / 2) : z < 0 ? PI : PI * 1.5, MONK.y, MONK.k]))];   // 蜻蜓柱：fly＝尖上的金蜻蜓，跟尖碑摆在同一个地方、头朝外面那个角；VINES＝金藤，四根柱子各用一种。   // 照原尺寸砌，摆的时候整座放大、抬到圆坛上

// 一根线，照「走了多远＋转了多少弯」重新分点：直的地方少分、涡卷中心多分
function curve(P, bend = 0.1) {
  const n = P.length, L = [0]; let pa = null;
  for (let i = 1; i < n; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], a = atan2(dy, dx); let t = pa === null ? 0 : abs(a - pa); if (t > PI) t = TAU - t; pa = a; L.push(L[i - 1] + hypot(dx, dy) + bend * t); }
  return (v) => { const s = min(1, max(0, v)) * L[n - 1]; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } const k = (s - L[a]) / (L[b] - L[a] || 1), p = P[max(0, a - 1)], q = P[a], r = P[b], e = P[min(n - 1, b + 1)], k2 = k * k, k3 = k2 * k, f = (i) => (2 * k3 - 3 * k2 + 1) * q[i] + (k3 - 2 * k2 + k) * (r[i] - p[i]) / 2 + (3 * k2 - 2 * k3) * r[i] + (k3 - k2) * (e[i] - q[i]) / 2; return [f(0), f(1)]; };
}
// 一条藤的走法：弯线（四个控制点）＋尾巴顺着切线卷进去的涡卷 [往哪边卷 ±1, 半径, 卷几圈, 最里面剩几成]
function vinePts(B, sp) {
  const P = []; for (let i = 0; i <= 40; i++) { const t = i / 40, s = 1 - t; P.push([0, 1].map((k) => s * s * s * B[0][k] + 3 * s * s * t * B[1][k] + 3 * s * t * t * B[2][k] + t * t * t * B[3][k])); }
  if (sp) { const [g, r, n, q] = sp, dx = B[3][0] - B[2][0], dy = B[3][1] - B[2][1], l = hypot(dx, dy), c = [B[3][0] - g * dy / l * r, B[3][1] + g * dx / l * r], a0 = atan2(B[3][1] - c[1], B[3][0] - c[0]), m = Math.ceil(n * 48); for (let i = 1; i <= m; i++) { const k = i / m, R = r * (1 - (1 - q) * k ** 0.86), a = a0 + g * k * n * TAU; P.push([c[0] + cos(a) * R, c[1] + sin(a) * R]); } }
  return P;
}

export function* build(M, S) {
  const { prof, roll, sweep, plate, face, surf, share, both, loft } = M;
  { const sm = S.smooth; S = { ...S, smooth: (t, d = 1) => sm(t, d * 1.35) }; }   // 离眼睛最近：烤好的明暗要比别的地方再细三成半
  const cov = (...a) => ({ r: roll(...a).r.map(([x, z, p, q]) => [x, z, -p, -q]) });                             // 凹进去的四分之一圆
  // 把 fn 里砌的东西整块搬过去：原点 O、三个方向 X Y Z；照镜子的话三角形要翻面
  const lay = (O, X, Y, Z, fn) => {
    const a = M.P.length / 3, t = M.I.length; fn(); const mul = (A, i, o) => { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2]; for (let k = 0; k < 3; k++) A[i * 3 + k] = o[k] + X[k] * x + Y[k] * y + Z[k] * z; }, no = [0, 0, 0];
    for (let i = a; i < M.P.length / 3; i++) { mul(M.P, i, O); mul(M.N, i, no); }
    if (X[0] * (Y[1] * Z[2] - Y[2] * Z[1]) - X[1] * (Y[0] * Z[2] - Y[2] * Z[0]) + X[2] * (Y[0] * Z[1] - Y[1] * Z[0]) < 0) for (let i = t; i < M.I.length; i += 3) { const q = M.I[i + 1]; M.I[i + 1] = M.I[i + 2]; M.I[i + 2] = q; }
  };
  // 断面沿着折线拉，转角是真的斜接（法线不会糊过去）：往外＝走的方向的左手边 × g；L＝石纹、石缝从哪里量起
  const nrm = (P, g, ring) => Array.from({ length: ring ? P.length : P.length - 1 }, (_, i) => { const a = P[i], b = P[(i + 1) % P.length], l = hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l * g, (b[0] - a[0]) / l * g, l]; });
  const mit = (a, b) => { const k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; };
  const run = (runs, P, { g = 1, ring = false, L = 0 } = {}) => {
    const N = nrm(P, g, ring), n = N.length; let s = L;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % P.length], q = N[i], ma = i || ring ? mit(N[(i + n - 1) % n], q) : q, mb = i < n - 1 || ring ? mit(q, N[(i + 1) % n]) : q, l0 = s; sweep(runs, { n: 1, y0: l0, top: l0 + q[2], at: (k, o) => (k ? [b[0] + mb[0] * o, b[1] + mb[1] * o, q[0], q[1], l0 + q[2]] : [a[0] + ma[0] * o, a[1] + ma[1] * o, q[0], q[1], l0]) }, 0); s += q[2]; }
  };
  const inset = (P, o) => { const N = nrm(P, 1, true), n = N.length; return P.map((p, i) => { const m = mit(N[(i + n - 1) % n], N[i]); return [p[0] + m[0] * o, p[1] + m[1] * o]; }); };
  const plan = (g, fn) => lay([0, 0, 0], [1, 0, 0], [0, 0, g], [0, 1, 0], fn);                                 // 平面图：在 (x, 往前或往后几米, 高) 里砌
  // 四个角磨圆的方柱（一面＋一个角，转四次）：R(v)＝[半宽, y]；上下、转角都是滑的
  const pillow = (key, R, c, nv, nc = 2) => { for (let q = 0; q < 4; q++) M.turn(0, 0, q, () => share(key, () => {
    const i0 = M.P.length / 3; surf((u, v) => { const [w, y] = R(v), s = u * (nc + 1), r = min(c, w * 0.9); if (s <= 1) return [mix(-(w - r), w - r, s), y, w]; const a = PI / 2 * (1 - (s - 1) / nc); return [w - r + cos(a) * r, y, w - r + sin(a) * r]; }, nc + 1, nv, [0, (R(0)[1] + R(1)[1]) / 2, 0]);
    // 平的那段长、转角那段短：石纹和明暗照真的长度重排，转角的石纹才不会被挤成一条条
    const w = R(0.5)[0] - c, k = w * 2 / (w * 2 + c * PI / 2), e = 1 / (nc + 1); let W1 = 1e-6; for (let i = i0; i < M.P.length / 3; i++) W1 = max(W1, M.L[i * 3 + 1]); for (let i = i0; i < M.P.length / 3; i++) { const u = M.L[i * 3 + 1] / W1, t = u <= e ? u / e * k : k + (u - e) / (1 - e) * (1 - k); M.L[i * 3 + 1] = t * W1; M.U[i * 2] = t * W1 + q * 1.37; }
  })); };
  const lathe = (cx, cz, T, nu, nv, key) => share(key, () => surf((u, v) => { const [, r, y] = S.tab(T, v), a = u * TAU; return [cx + cos(a) * r, y, cz + sin(a) * r]; }, nu, nv, null));

  // ───────── 雕出来的卷草 ─────────  to(a, b, 高)＝平面上的点 → 真的位置；up＝那个平面朝哪
  const stem = (key, P, to, up, w0, w1, hk, nv, nu = 8, bud = 0, bend = 0.18) => {
    const c = curve(P, bend), wd = (v) => mix(w0, w1, v ** 0.75) * (bud ? 1 - 0.62 * max(0, 1 - v / bud) ** 1.5 : 1);   // 断面中间一道浅沟，像凿子修出来的双股藤，不是铁丝；越细沟越浅
    share(key, () => surf((u, v) => { const e = 3e-3, p = c(v), a = c(min(1, v + e)), b = c(max(0, v - e)), l = hypot(a[0] - b[0], a[1] - b[1]) || 1, n = [-(a[1] - b[1]) / l, (a[0] - b[0]) / l], w = wd(v) / 2, q = -cos(u * PI), z = (sin(u * PI) ** 0.75 - (nu > 5 ? 0.34 * (1 - v) ** 0.5 * exp(-((q / 0.30) ** 2)) : 0)) * hk * (0.42 + 0.58 * w * 2 / w0); return to(p[0] + n[0] * w * q, p[1] + n[1] * w * q, z - 0.004); }, nu, nv, null, up));
    return c;
  };
  const pearl = (key, p, to, up, r, nu = 14, nv = 5) => share(key, () => surf((u, v) => { const a = u * TAU, b = v * PI / 2; return to(p[0] + cos(a) * cos(b) * r, p[1] + sin(a) * cos(b) * r, sin(b) * r * 0.92 - 0.003); }, nu, nv, null, up));
  // 叶子：从藤 c 的第 v 段长出来，往左或往右（g）偏 t 弧度、长 l、最宽 w，叶尖再往外弯；中间一道叶脉凹下去
  const leaf = (key, c, v0, g, l, w, to, up, hk = 0.040, t = 0.5) => share(key, () => { const p = c(v0), a = c(v0 + 4e-3), b = c(v0 - 4e-3), h = atan2(a[1] - b[1], a[0] - b[0]) + g * t, d = [cos(h), sin(h)], n = [-d[1], d[0]]; surf((u, v) => { const q = u * 2 - 1, wv = w * sin(PI * (0.10 + 0.90 * v ** 0.8)) ** 0.85 + 0.002, s = v * l, x = g * l * (0.34 * v * v + 0.10 * sin(v * PI)) + q * wv / 2, z = hk * (sqrt(max(0, 1 - q * q)) - 0.46 * exp(-((q / 0.26) ** 2))) * sin(PI * (0.22 + 0.76 * v)) ** 0.7; return to(p[0] + d[0] * s + n[0] * x, p[1] + d[1] * s + n[1] * x, z - 0.004); }, 6, 4, null, up); });
  const tag = (c, fn) => S.tag(fn, (i) => { M.K[i * 2] = c; });   // 换一种料子（pzstone.js：184 深色石、208 深石描金的碑文、209 描金的珠边、212 圆章、215 深石铭文、222 夜里透光的缝）
  // 凹进去的框：一道棱、一个弧形收到底
  const cove = prof([0, 0], [-0.010, -0.010], [-0.010, -0.024], [-0.022, -0.024], [-0.022, -0.030], cov(-0.062, -0.030, 0.040, 0, -0.5, 4)), CI = -0.062, CZ = -0.070;

  M.part('mon', () => {
    // ───────── 两级石台 ─────────  每一级：圆鼻、底下一道深凹线、直的立面；人走上去的就是这两级
    const X1 = W + TW, D1 = D + TW, EX = OW * 2 - 0.05, nose = (y) => [[-0.075, y - 0.120], [-0.075, y - 0.090], roll(-0.043, y - 0.045, 0.043, -0.5, 0.5, 6)];
    const low = prof([-0.012, -0.05], [-0.012, 0.030], [-0.030, 0.048], [-0.048, 0.048], [-0.048, ST - 0.140], ...nose(ST), [-TW - 0.10, ST]), top = prof([-0.048, ST - 0.02], [-0.048, H - 0.140], ...nose(H), [-0.150, H], [-0.160, H - 0.014], [-0.174, H - 0.014], [-0.184, H]);
    for (const g of [1, -1]) plan(g, () => { const x = X1 - EX, t = W - 0.2; S.smooth(126, 2);   // 前后各一整条（正中间没有接缝）；石缝：上级在 ±1.3，下级在 0、±2.6，错开
      share('lowF', () => S.joint(128 + 26, () => run(low, [[-x, D1], [x, D1]], { L: 6.7 - x }))); share('topF', () => S.joint(128 + 26, () => run(top, [[-t, D], [t, D]], { L: 5.4 - t }))); });
    plan(1, () => both(() => { const z = D1 - EX, t = D - 0.2; share('lowS', () => S.joint(128 + 26, () => run(low, [[X1, -z], [X1, z]], { g: -1, L: 6.7 - z }))); share('topS', () => S.joint(128 + 26, () => run(top, [[W, -t], [W, t]], { g: -1, L: 5.4 - t }))); }));
    // 台面：左右两块（有卷草）、石碑后面一条
    const B = 0.184, XG = 2.0, XS = 1.95, XE = W - B, DE = D - B, U3 = [0, 1, 0];
    S.smooth(124, 2); both(() => {
      face([XG + 0.012, H, DE], [XE, H, DE], [XE, H, DE - 0.14], [XG + 0.012, H, DE - 0.14], U3, 0); face([XG + 0.012, H, -DE + 0.14], [XE, H, -DE + 0.14], [XE, H, -DE], [XG + 0.012, H, -DE], U3, 0); face([XE - 0.10, H, DE - 0.14], [XE, H, DE - 0.14], [XE, H, -DE + 0.14], [XE - 0.10, H, -DE + 0.14], U3, 0);
      tag(184, () => face([XG + 0.012, H, DE - 0.14], [XE - 0.10, H, DE - 0.14], [XE - 0.10, H, -DE + 0.14], [XG + 0.012, H, -DE + 0.14], U3, 0));   // 深石一整块，四周留一圈浅石边
      face([XG, H - 0.012, DE], [XG, H - 0.012, -0.6], [XG + 0.012, H, -0.6], [XG + 0.012, H, DE], [-1, 1, 0], 0); face([XG, H - 0.04, DE], [XG, H - 0.04, -0.6], [XG, H - 0.012, -0.6], [XG, H - 0.012, DE], [-1, 0, 0], 0); face([XS - 0.02, H - 0.04, DE + 0.004], [XG, H - 0.04, DE + 0.004], [XG, H - 0.04, -0.6], [XS - 0.02, H - 0.04, -0.6], U3, 0);
    });
    face([-XG - 0.012, H, -DE], [XG + 0.012, H, -DE], [XG + 0.012, H, Q.zb + 0.1], [-XG - 0.012, H, Q.zb + 0.1], U3, 0);
    // 中间的大石板：比旁边高 3 公分，边磕圆，两边各一道细槽
    S.smooth(134, 2); plan(1, () => run(prof([0, H - 0.045], [0, H + 0.012], roll(-0.018, H + 0.012, 0.018, 0, 0.5, 3)), [[-XS, -0.6], [-XS, DE - 0.012], [XS, DE - 0.012], [XS, -0.6]])); const HT = H + 0.03, CZ0 = 1.22, RO = 1.16, RI = 0.80, cl = (r, n = 48) => Array.from({ length: n }, (_, i) => [cos(i / n * TAU) * r, CZ0 + sin(i / n * TAU) * r]);   // 正中间的圆：站在这里传送
    plan(1, () => plate([[-XS + 0.018, -0.6], [XS - 0.018, -0.6], [XS - 0.018, DE - 0.030], [-XS + 0.018, DE - 0.030]], HT, [cl(RO)]));
    const rr = (i) => hypot(M.P[i * 3], M.P[i * 3 + 2] - CZ0), R0 = (r0, r1) => plan(1, () => sweep([[[0, HT, 0, 1], [r0 - r1, HT, 0, 1]]], M.circP(0, CZ0, r1, 48, 0.5, 2.5), 0));
    S.tag(() => R0(RI, RO), (i) => { M.K[i * 2] = 215; M.U[i * 2] = -M.L[i * 3 + 1] / (RO * TAU) * 12; M.U[i * 2 + 1] = (RO - 0.02 - rr(i)) / (RO - RI - 0.04); });
    S.tag(() => plan(1, () => surf((u, v) => { const a = u * TAU, r = RI * (1 - v); return [cos(a) * r, CZ0 + sin(a) * r, HT + 0.026 * (1 - (1 - v) ** 2)]; }, 32, 3, null, [0, 0, 1])), (i) => { M.K[i * 2] = 212; M.U[i * 2] = 2.5 + M.P[i * 3] / (RI * 2); M.U[i * 2 + 1] = 0.5 - (M.P[i * 3 + 2] - CZ0) / (RI * 2); });
    S.metal(214, 1); for (const r of [RO, RI]) plan(1, () => sweep([roll(0, HT - 0.010, 0.026, 0.88, 0.12, 3).r], M.circP(0, CZ0, r, 48, 0, 2), 0));

    // ───────── 左右的浮雕卷草 ─────────  一笔 S：前面一个直径一米的大涡卷、后面一个小的；四条分出去的藤、几片小叶子
    const fl = (a, b, h) => [a, H + h, b]; S.smooth(124, 2.5);
    S.tag(() => both(() => {
      const mid = [3.08, 0.56], a = stem('vA', vinePts([mid, [2.72, 0.78], [2.47, 1.10], [2.47, 1.52]], [-1, 0.50, 1.72, 0.18]), fl, U3, 0.140, 0.036, 0.052, 72), z = stem('vZ', vinePts([mid, [3.44, 0.34], [3.76, 0.02], [3.76, -0.42]], [-1, 0.33, 1.45, 0.22]), fl, U3, 0.140, 0.034, 0.052, 54); S.metal(230); pearl('pA', a(1), fl, U3, 0.062, 10, 3); pearl('pZ', z(1), fl, U3, 0.048, 10, 3); S.smooth(132, 2.5);
      // 分出去的藤：都顺着主藤的方向长出来再往外卷，接的地方才像同一根
      const p1 = a(0.245), q1 = a(0.26), h1 = atan2(q1[1] - p1[1], q1[0] - p1[0]);
      for (const [k, b, sp, w, n, bud] of [['t1', [p1, [p1[0] + cos(h1) * 0.30, p1[1] + sin(h1) * 0.30], [3.16, 2.17], [3.40, 2.13]], [1, 0.15, 1.05, 0.28], 0.095, 30, 0.22], ['t2', [mid, [3.30, 0.42], [3.70, 0.36], [3.72, 0.68]], [1, 0.16, 1.05, 0.28], 0.095, 30, 0], ['t3', [mid, [2.86, 0.70], [2.50, 0.74], [2.48, 0.42]], [1, 0.16, 1.05, 0.28], 0.095, 30, 0], ['t4', [[3.757, -0.48], [3.76, -0.98], [3.34, -0.98], [3.04, -1.36]], [1, 0.17, 1.05, 0.28], 0.095, 30, 0.22]]) { const c = stem(k, vinePts(b, sp), fl, U3, w, 0.028, 0.044, n, 6, bud, 0.38); S.metal(230); pearl(k + 'p', c(1), fl, U3, 0.036, 8, 3); S.smooth(132, 2.5); }
      S.metal(230); pearl('hub', mid, fl, U3, 0.088, 14, 5); S.smooth(132, 2.5);
      leaf('l1', a, 0.10, 1, 0.34, 0.17, fl, U3); leaf('l2', z, 0.13, 1, 0.31, 0.16, fl, U3); leaf('l3', a, 0.225, -1, 0.38, 0.19, fl, U3); leaf('l4', a, 0.36, 1, 0.28, 0.15, fl, U3); leaf('l5', z, 0.40, 1, 0.26, 0.14, fl, U3);
    }), (i) => { const x = M.P[i * 3], q = abs(x) - XG - 0.012; M.U[i * 2] = x > 0 ? q : 5.3 - q; M.U[i * 2 + 1] = DE - M.P[i * 3 + 2]; });   // 石纹跟台面同一张：是从同一块石头里雕出来的，不是另外贴上去的

    // ───────── 斜着的大石碑：正面 ─────────  先当直的板砌：y＝沿着斜面往上几米、z＝凸出来几米
    const DY = Q.y - H, DZ = Q.z1 - Q.z0, LL = hypot(DY, DZ), ty = DY / LL, tz = DZ / LL, xo = (t) => mix(Q.w0, Q.w1, t / LL), BW = 0.42, PD = -0.10, tb = LL - 0.44, up = atan2(-tz, ty) / PI;   // up＝真的「正上方」在这个断面里是几度
    const sl = (xo(LL) - xo(0)) / LL, kx = hypot(1, sl), xi = (t) => xo(t) - BW, YT = H + (LL - 0.036) * ty - 0.034 * tz + 0.036, ZT = Q.z0 + (LL - 0.036) * tz + 0.034 * ty;   // YT、ZT＝顶面多高、前缘在哪
    const beam = (u0) => [roll(0.404, 0.034, 0.036, u0, 0.5, 4), [0.350, 0.070], [0.338, 0.052], [0.190, 0.052], [0.178, 0.064], roll(0.158, 0.038, 0.026, 0.5, 1, 4), [0.132, 0]];   // 横梁：圆鼻压顶、平带、圆条
    lay([0, H, Q.z0], [1, 0, 0], [0, ty, tz], [0, -tz, ty], () => {
      S.smooth(128, 2.2);
      both(() => {
        // 边框：外缘磨圆 → 平的一条 → 细槽 → 珠边 → 小圆条 → 弧形收进碑面；断面的「往外」是横的
        const at = (t, o) => [xi(t) + o, t], side = (runs, t0, t1) => sweep(runs, { n: 1, y0: t0, top: t1, at: (i, o) => [...at(i ? t1 : t0, o), 1 / kx, -sl / kx, i ? t1 : t0] }, 1);
        side(prof(roll(BW - 0.032, -0.032, 0.032, 0, 0.5, 4), [0.186, 0], [0.180, -0.014], [0.166, -0.014]), -0.06, LL); side(prof([0.050, -0.014], roll(0.032, -0.014, 0.018, 0, 1, 5), [0.014, -0.030], [0, -0.034], [0, -0.050], cov(-0.050, -0.050, 0.050, 0, -0.5, 4)), -0.06, tb);
        S.smooth(132, 3); S.orn(ORN.bead, 0.116, () => { const e = tb + 0.02; face([...at(-0.06, 0.166), -0.014], [...at(e, 0.166), -0.014], [...at(e, 0.050), -0.014], [...at(-0.06, 0.050), -0.014], [0, 0, 1], 0); }, 0, 209);
      });
      // 碑面：中间一整块刻字，四周和下面的深槽分开砌（边对边，不会漏光）
      const SX = 1.62, s0 = 0.085, s1 = 0.325, y0 = 0.385, y1 = y0 + 0.948, fx = (t) => xi(t) - 0.050, te = tb - 0.05, R = (xa, xb, ya, yb) => face([xa(ya), ya, PD], [xb(ya), ya, PD], [xb(yb), yb, PD], [xa(yb), yb, PD], [0, 0, 1]), c = () => -SX, s = () => SX;
      S.smooth(130, 2); tag(184, () => { R(c, s, -0.06, s0); R(c, s, s1, y0); R(c, s, y1, te); both(() => { R(s, fx, -0.06, s0); R(s, fx, s0, s1); R(s, fx, s1, y0); R(s, fx, y0, y1); R(s, fx, y1, te); }); });
      S.smooth(130, 3); S.tag(() => S.orn(ORN.text, y1 - y0, () => face([-SX, y0, PD], [SX, y0, PD], [SX, y1, PD], [-SX, y1, PD], [0, 0, 1], 0), SX * 2, 208), (i) => { M.U[i * 2] = 2 + (M.U[i * 2] - 2) / 1.061; M.U[i * 2 + 1] = 0.523 + (M.U[i * 2 + 1] - 0.5) / 1.22; });   // 图四边留白多：只取中间，字放大两成二
      // 最下面那条长方形的深槽
      S.smooth(118, 2); run(prof([0, PD], [-0.014, PD - 0.014], [-0.014, PD - 0.15]), [[-SX, s0], [-SX, s1], [SX, s1], [SX, s0]], { ring: true }); S.smooth(84, 2); face([-SX, s0, PD - 0.15], [SX, s0, PD - 0.15], [SX, s1, PD - 0.15], [-SX, s1, PD - 0.15], [0, 0, 1], 0); tag(222, () => face([-SX + 0.02, s0 + 0.018, PD - 0.146], [SX - 0.02, s0 + 0.018, PD - 0.146], [SX - 0.02, s0 + 0.040, PD - 0.146], [-SX + 0.02, s0 + 0.040, PD - 0.146], [0, 0, 1], 0));
      // 上面的横梁：压顶圆到真的「正上方」，刚好接平的顶面；底下一排真的小齿
      S.smooth(130, 2.2); both(() => { const p = xi(tb), q = xo(tb); face([p - 0.05, tb, -0.10], [q, tb, -0.10], [q, tb, 0], [p - 0.05, tb, 0], [0, -1, 0], 0); face([p - 0.05, tb, 0], [q, tb, 0], [xo(LL), LL - 0.03, 0], [xi(LL), LL - 0.03, 0], [0, 0, 1]); });
      { const E = xi(LL) + 0.06; sweep(prof(...beam(up), [0.010, 0], [0, -0.010], [0, -0.050], cov(-0.050, -0.050, 0.050, 0, -0.5, 4)), { n: 1, y0: 0, top: E * 2, at: (i, o) => [i ? E : -E, tb + o, 0, 1, i ? E * 2 : 0] }, 0); }
      const n = 34, w = (xi(tb) * 2 - 0.04) / n; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w, a = x - w * 0.29, b = x + w * 0.29, d = 0.032, y = tb + 0.026, y2 = tb + 0.135; share('tooth', () => { face([a, y, d], [b, y, d], [b, y2, d], [a, y2, d], [0, 0, 1], 0); face([a, y, -0.01], [b, y, -0.01], [b, y, d], [a, y, d], [0, -1, 0], 0); face([a, y, -0.01], [a, y, d], [a, y2, d], [a, y2, -0.01], [-1, 0, 0], 0); face([b, y, -0.01], [b, y, d], [b, y2, d], [b, y2, -0.01], [1, 0, 0], 0); }); }
    });

    // ───────── 石碑：侧面、背面 ─────────  都有底座线脚、凹进去的框（人会绕到后面看）
    const base = prof([0.055, -0.03], [0.055, 0.150], [0.045, 0.160], [0.034, 0.160], roll(0.010, 0.186, 0.026, -0.5, 0.5, 5), [0.010, 0.224], [0, 0.236], [-0.030, 0.237]), BP = [[0, -0.03], [0.055, -0.03], [0.055, 0.150], [0.045, 0.160], [0.034, 0.160], [0.036, 0.186], [0.028, 0.206], [0.010, 0.212], [0, 0.236]], swap = (fn) => lay([0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], fn);
    const kz = (Q.z0 - Q.z1) / DY, lx = Q.w1 - Q.w0, sL = hypot(DY, lx);   // 侧面：横＝往后（−z）、直＝顺着往里收的边
    for (const g of [1, -1]) lay([Q.w0 * g, H, 0], [0, 0, -1], [lx / sL * g, DY / sL, 0], [DY / sL * g, -lx / sL, 0], () => share('side', () => {
      const zf = (y) => -Q.z0 + kz * y * DY / sL + 0.026, zb = -Q.zb, y9 = sL, ht = sL - 0.44, hole = [[zf(0.40) + 0.18, 0.40], [zf(ht) + 0.15, ht], [zb - 0.17, ht], [zb - 0.17, 0.40]];
      S.smooth(126, 2); plate([[zf(-0.05), -0.05], [zb - 0.019, -0.05], [zb - 0.019, y9], [zf(y9), y9]], 0, [hole]); run(cove, hole, { ring: true }); plate(inset(hole, CI), CZ);
      S.tag(() => { swap(() => sweep(base, { n: 1, y0: 0, top: zb - zf(0), at: (i, o) => [i ? zb + o : zf(0) - 0.012, o, 0, 1, i ? zb - zf(0) : 0] }, 0)); lay([zf(0) - 0.012, 0, 0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], () => plate(BP, 0)); }, (i) => { if (M.P[i * 3] < 1) M.P[i * 3] += kz * M.P[i * 3 + 1]; });   // 底座的前头顺着碑面一起斜
    }));
    lay([0, H, Q.zb], [-1, 0, 0], [0, 1, 0], [0, 0, -1], () => {
      const X = (y) => mix(Q.w0, Q.w1, y / DY), y0 = 0.36, y1 = DY - 0.54, f = 0.30, hole = [[-X(y0) + f, y0], [-X(y1) + f, y1], [X(y1) - f, y1], [X(y0) - f, y0]];
      S.smooth(126, 2); plate([[-X(-0.05) + 0.019, -0.05], [X(-0.05) - 0.019, -0.05], [X(DY) - 0.019, DY], [-X(DY) + 0.019, DY]], 0, [hole]); both(() => face([X(-0.05) - 0.022, -0.05, 0], [X(-0.05), -0.05, -0.022], [X(DY), DY, -0.022], [X(DY) - 0.022, DY, 0], [1, 0, 1])); /* 两条直边磨一道斜角 */ run(cove, hole, { ring: true }); plate(inset(hole, CI), CZ);
      S.tag(() => swap(() => sweep(base, { n: 1, y0: 0, top: Q.w0 * 2, at: (i, o) => [i ? Q.w0 + o : -Q.w0 - o, o, 0, 1, i ? Q.w0 * 2 : 0] }, 0)), (i) => { const x = M.P[i * 3]; M.P[i * 3] += sign(x) * lx / DY * M.P[i * 3 + 1]; });
      const yb = YT - H - 0.44; sweep(prof(...beam(0)), { n: 1, y0: 0, top: 3.6, at: (i, o) => [i ? 1.8 : -1.8, yb + o, 0, 1, i ? 3.6 : 0] }, 0);
      const yc = 0.765, bk = (a, b, h) => [a, yc + b * 0.62, CZ + h], O = [0, 0, 1]; S.smooth(126, 2);
      S.tag(() => {
        sweep(prof(roll(0, CZ, 0.046, 0, 1, 4)), M.circP(0, yc, 0.20, 28), 0); pearl('bp', [0, 0], bk, O, 0.088, 16, 5); pearl(null, [0, -0.365], bk, O, 0.072, 14, 5);
        both(() => { const a = stem('bA', vinePts([[0, -0.36], [0.40, -0.50], [1.02, -0.52], [1.02, 0.00]], [1, 0.355, 1.6, 0.20]), bk, O, 0.105, 0.034, 0.048, 46, 6); pearl('bAp', a(1), bk, O, 0.050, 12, 4);
          const p = a(0.20), q = a(0.215), h = atan2(q[1] - p[1], q[0] - p[0]), b = stem('bB', vinePts([p, [p[0] + cos(h) * 0.35, p[1] + sin(h) * 0.35], [1.54, -0.38], [1.54, -0.08]], [1, 0.18, 1.1, 0.28]), bk, O, 0.080, 0.026, 0.038, 24, 6, 0.25, 0.38); pearl('bBp', b(1), bk, O, 0.034, 10, 3);
          const c = stem('bC', vinePts([[1.022, 0.02], [1.02, 0.36], [1.18, 0.46], [1.38, 0.42]], [-1, 0.13, 1.05, 0.30]), bk, O, 0.070, 0.024, 0.036, 24, 6, 0.25, 0.38); pearl('bCp', c(1), bk, O, 0.030, 10, 3);
          leaf('bL', a, 0.10, 1, 0.24, 0.13, bk, O, 0.036); leaf('bM', a, 0.335, -1, 0.24, 0.13, bk, O, 0.036); });
      }, (i) => { M.U[i * 2] = M.P[i * 3]; M.U[i * 2 + 1] = M.P[i * 3 + 1]; });
    });
    // 平的顶面、两个顶角的小方墩、瓶形石尖饰
    S.smooth(130, 2); face([-1.8, YT, ZT], [1.8, YT, ZT], [1.8, YT, Q.zb - 0.034], [-1.8, YT, Q.zb - 0.034], U3, 0);
    both(() => {
      const cx = Q.w1 - BW / 2, zb = Q.zb - 0.060, zf = (y) => ZT + 0.05 + (YT - y) * kz, r = (y, hx, a = 0) => [y, S.rc(hx, (zf(y) - zb) / 2 - a, 0.014, cx, (zf(y) + zb) / 2)], cz = (zf(YT) + zb) / 2;
      loft([r(YT + 0.035, 0.03, 0.29), r(YT + 0.035, 0.205, 0.030), r(YT + 0.022, 0.236), r(YT - 0.030, 0.236), r(YT - 0.045, 0.222, 0.014), r(Q.y - 0.270, 0.222, 0.014), r(Q.y - 0.295, 0.170, 0.066)], true);
      const y = YT + 0.035; S.post(cx, cz, [[y + 0.118, 0.02], [y + 0.118, 0.128], [y + 0.105, 0.156], [y + 0.080, 0.156], [y + 0.070, 0.142], [y + 0.020, 0.142], [y, 0.162], [y - 0.01, 0.162]], 0.08);
      const v = y + 0.112; lathe(cx, cz, [[0, 0.108, v], [0.10, 0.120, v + 0.022], [0.20, 0.104, v + 0.045], [0.32, 0.054, v + 0.072], [0.40, 0.050, v + 0.098], [0.52, 0.082, v + 0.150], [0.68, 0.126, v + 0.240], [0.80, 0.146, v + 0.320], [0.90, 0.138, v + 0.375], [1, 0.108, v + 0.405]], 20, 14, 'urn'); S.metal(214, 2); lathe(cx, cz, [[0, 0.110, v + 0.400], [1 / 7, 0.140, v + 0.413], [2 / 7, 0.130, v + 0.438], [3 / 7, 0.070, v + 0.477], [4 / 7, 0.027, v + 0.512], [5 / 7, 0.043, v + 0.545], [6 / 7, 0.035, v + 0.580], [1, 0.003, v + 0.598]], 20, 14, 'lid'); S.smooth(130, 2);
    });
  }); yield;

  const FLY = flyKit(M, S, OH);   // 蜻蜓柱：尖上的金蜻蜓、绕着柱子的金藤都在 pzfly.js
  // ───────── 方尖碑 ─────────  从下往上：方座（四面浮雕）、软垫形的石块、四道叠环、碑身、尖顶
  for (const id of [0, 1, 2, 3]) { M.part('ob' + id, () => {   // 蜻蜓柱：四根的藤不一样，明暗各算各的（一样的砌四次），藤的影子才会落在自己那根上
    const c = 0.014, P = (L) => S.post(0, 0, L.map(([y, w, k = c]) => [y, w, w, k])), y0 = 0.13, y1 = 0.665, zr = OW - 0.055;
    S.smooth(126, 2); P([[y0, OW], [0.112, OW + 0.012], [0.096, OW + 0.012], [0.080, OW + 0.034], [-0.05, OW + 0.034]]); P([[0.800, 0.350], [0.768, OW + 0.018], [0.752, OW + 0.030], [0.718, OW + 0.030], [0.700, OW + 0.014], [y1, OW]]);
    // 方座的四面：两边直条、中间上面垂下一条带子接着圆环，环里一颗圆珠。朝外的两面（0、3）看得到地上，朝里的两面下半截埋在台子里，圆环就不砌了
    for (let q = 0; q < 4; q++) M.turn(0, 0, q, () => share(null /* 蜻蜓柱：四面的藤也不一样，不共用明暗 */, () => {
      const hx = 0.262, a = y0 + 0.018, b = y1 - 0.030, hole = [[-hx, a], [-hx, b], [hx, b], [hx, a]], e = OW - c; S.smooth(128, 2.6);
      plate([[-e, y0], [e, y0], [e, y1], [-e, y1]], OW, [hole]); face([e, y0, OW], [OW, y0, e], [OW, y1, e], [e, y1, OW], [1, 0, 1]); run(prof([0, OW], [-0.012, OW - 0.012], [-0.012, zr]), hole, { ring: true }); plate(inset(hole, -0.012), zr);
      const cy = a + 0.206, zs = OW - 0.008; sweep(prof([0.070, zr], [0.070, zs - 0.010], [0.060, zs], ...(q % 3 ? [] : [[0.040, zs], [0.030, zs - 0.012], [-0.030, zs - 0.012], [-0.040, zs]]), [-0.060, zs], [-0.070, zs - 0.010], [-0.070, zr]), { n: 1, y0: 0, top: 1, at: (i, o) => [o, i ? b - 0.006 : cy + 0.150, 1, 0, i ? b : cy + 0.15] }, 1);
      if (q % 3) return; sweep(prof(roll(0, zr, 0.044, 0, 1, 4)), M.circP(0, cy, 0.148, 28), 0); pearl(null, [0, 0], (x, y, h) => [x, cy + y, zr + h], [0, 0, 1], 0.066, 16, 5);
    }));
    S.smooth(130, 2); pillow(null /* 蜻蜓柱 */, (v) => { const a = v * PI; return [0.335 + 0.105 * sin(a) ** 0.62, 0.985 - cos(a) * 0.212]; }, 0.090, 12, 5);   // 软垫
    P([[1.735, 0.348], [1.19, 0.352]]); for (let i = 0; i < 4; i++) pillow(null /* 蜻蜓柱 */, (v) => { const a = (v - 0.5) * PI, q = sin(a); return [0.338 - i * 0.008 + 0.070 * max(0, cos(a)) ** 0.55, 1.262 + i * 0.128 + sign(q) * abs(q) ** 0.62 * 0.047]; }, 0.042, 7, 3);   // 四道叠环
    P([[3.430, 0.2065, 0.026], [1.800, 0.284, 0.034]]); S.metal(214, 1.5); P([[1.800, 0.284, 0.034], [1.790, 0.316, 0.030], [1.782, 0.322, 0.030], [1.746, 0.322, 0.030], [1.735, 0.314, 0.030]]); S.metal(222, 1.5); P([[OH, 0.003, 0.001], [3.470, 0.210, 0.026], [3.462, 0.220, 0.027], [3.436, 0.220, 0.027], [3.430, 0.2065, 0.026]]);
    { const ya = 1.930, yb = 3.300, dw = (0.284 - 0.205) / 1.662, l = hypot(1, dw), ty = 1 / l, tz = dw / l, L = (yb - ya) * l, hw = 0.148, o = 0.018, wa = 0.284 - (ya - 1.8) * dw;   // 碑身四面：一条深石嵌板，字一个叠一个，描金
      for (let q = 0; q < 4; q++) { const a = q * PI / 2, s = Math.round(sin(a)), c = Math.round(cos(a)); lay([s * wa, ya, c * wa], [c, 0, -s], [-s * tz, ty, -c * tz], [s * ty, tz, c * ty], () => share(null /* 蜻蜓柱 */, () => {
        S.smooth(128, 1.6); S.tag(() => face([-hw, 0, o], [hw, 0, o], [hw, L, o], [-hw, L, o], [0, 0, 1], 0), (i) => { M.K[i * 2] = 217; M.U[i * 2] = 3 + q * 0.25 + 0.125 + M.P[i * 3] / (hw * 2) * 0.236; M.U[i * 2 + 1] = 0.012 + M.P[i * 3 + 1] / L * 0.976; });
        S.metal(214, 1); run(prof([0.020, -0.004], [0.020, o + 0.004], [0.012, o + 0.012], [0, o + 0.012], [0, o - 0.002]), [[-hw, 0], [-hw, L], [hw, L], [hw, 0]], { ring: true });
      })); } }
  }); yield; }
  FLY.fly(); yield; for (const v of FLY.vines) { v(); yield; }   // 蜻蜓柱
}
