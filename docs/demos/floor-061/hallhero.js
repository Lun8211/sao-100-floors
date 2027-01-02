// hallhero.js — 星辰大钟
//   那扇彩色大圆窗就是钟面。从墙往外一层一层：金框（十二面日月星圆牌）→ 会转的镂空大齿轮（八段）→ 反方向转的星环（六段）→ 两把大剑指针 → 圆心的太阳 → 两圈行星轨道；
//   左下、右下各三个齿轮咬着往下传，最下面那一对一半泡在湖里；正中间一根大钟摆
//   零件自己的原点＝钟面圆心，x 往右、y 往上、z＝离墙几米。一段只砌一次（朝着右边），摆的时候绕圆心转到位
//   会动的在 jobs 里写 turn，照「没转的时候」摆；齿数比、哪一齿对哪一缝都是算出来的
import { END, ROSE, mix } from './hallplan.js';
const { PI, sin, cos, abs, max, min, hypot, round, sqrt, atan2, asin } = Math, TAU = PI * 2, H9 = PI / 2, CY = ROSE.front.y;

// ───────── 齿轮怎么排（世界的 x、y；圆心都在离墙 29 米的同一个平面）─────────
const PIT = 164.5 / 96, RIM = { N: 96, r: 164.5, x: 0, y: CY, ph: 0 }, W1 = 0.024;   // PIT×齿数＝咬合的半径；大齿轮 96 齿、每秒转 0.024 弧度
const near = (a, b, ra, rb, side) => { const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy), t = (d * d + ra * ra - rb * rb) / (2 * d), h = sqrt(max(0, ra * ra - t * t)) * side; return [a.x + dx / d * t - dy / d * h, a.y + dy / d * t + dx / d * h]; };   // 离 a 有 ra、离 b 有 rb 的那一点
const mesh = (a, b) => { const th = atan2(b.y - a.y, b.x - a.x), pa = TAU / a.N, f = (((th - a.ph) / pa) % 1 + 1) % 1; b.ph = th + PI + (f - 0.5) * TAU / b.N; b.w = -a.w * a.N / b.N; return b; };   // b 的齿刚好落在 a 的缝里、转的方向相反
RIM.w = W1;
const chain = (s, xa, Na, Nb, xc, yc, Nc, side) => { const A = { N: Na, r: PIT * Na, x: s * xa }, C = { N: Nc, r: PIT * Nc, x: s * xc, y: yc }, D = RIM.r + A.r; A.y = CY - sqrt(D * D - xa * xa); const B = { N: Nb, r: PIT * Nb }; [B.x, B.y] = near(A, C, A.r + B.r, B.r + C.r, side); mesh(RIM, A); mesh(A, B); mesh(B, C); return [A, B, C]; };
export const GEARS = [...chain(-1, 128, 18, 16, 106, 0, 26, 1), ...chain(1, 121, 22, 10, 99, -4, 30, 1)];

// ───────── 行星轨道：圆心（离墙几米）、半径、斜几度、朝哪边斜、转多快、上面的行星 [在哪个角度, 多大, 哪一种] ─────────
const ORB = [
  { c: [-2, -2, 84], r: 122, tilt: 0.18, to: 0.7, w: 0.045, tube: 1.25, pl: [[1.15, 7.0, 'lapis'], [3.5, 5.6, 'amber'], [5.0, 4.6, 'pearl']] },
  { c: [-9, 8, 82], r: 84, tilt: 0.24, to: 2.5, w: -0.07, tube: 1.1, pl: [[0.5, 5.0, 'saturn'], [2.9, 4.6, 'copper'], [4.4, 5.0, 'amber']] },
];

export function build(M, lo = false) {
  const { use, part, plate, sweep, prof, roll, circP, curveP, surf, star, share, face, lamp } = M;
  const P2 = (a, r) => [cos(a) * r, sin(a) * r], arc = (r, a0, a1, n) => circP(0, 0, r, n, a0 / PI, a1 / PI), cir = (x, y, r, n, o = 0) => Array.from({ length: n }, (_, i) => [x + cos((i + o) / n * TAU) * r, y + sin((i + o) / n * TAU) * r]);
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], un = (a) => { const l = hypot(...a) || 1; return a.map((q) => q / l); }, X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rod = (a, b, r, n = 6, r2 = r, key = null) => share(key, () => { const t = un(add(b, a, -1)), p = un(X3(t, abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), q = X3(t, p); surf((u, v) => { const g = u * TAU + 0.4, w = mix(r, r2, v), o = add(a, add(b, a, -1), v); return add(add(o, p, cos(g) * w), q, sin(g) * w); }, n, 1); });
  const ball = (x, y, z, r, n = 8, key = null, k = 1) => share(key, () => surf((u, v) => { const a = u * TAU, b = (v - 0.5) * PI; return [x + cos(a) * cos(b) * r, y + sin(b) * r, z + sin(a) * cos(b) * r * k]; }, n, max(3, n >> 1), [x, y, z]));
  const line = (a, b) => (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], bar = (f, n, w, z, d, k = 0.35) => sweep(prof([w, z], [w * k, z + d], [-w * k, z + d], [-w, z]), curveP(f, n), 0);   // 一条有斜边的金线
  const hoop = (x, y, r, L, n) => sweep(prof(...L), circP(x, y, r, n), 0), gem = (x, y, z, r, h, n, key) => share(key, () => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = [x + cos(a) * r, y + sin(a) * r, z], q = [x + cos(b) * r, y + sin(b) * r, z], p2 = [x + cos(a) * r * 0.55, y + sin(a) * r * 0.55, z + h], q2 = [x + cos(b) * r * 0.55, y + sin(b) * r * 0.55, z + h]; face(p, q, q2, p2, [cos(a), sin(a), 1]); } plate(cir(x, y, r * 0.55, n), z + h); });   // 切面宝石
  // 两圈点中间一片片的面：Qa 在 za、Qb 在 zb；s＝朝外 1、朝里 −1
  const skin = (Qa, za, Qb, zb, s = 1, open = false) => { const n = Qa.length; for (let i = 0; i < (open ? n - 1 : n); i++) { const j = (i + 1) % n, a = Qa[i], b = Qa[j], dx = b[0] - a[0], dy = b[1] - a[1]; if (hypot(dx, dy) < 1e-4) continue; const h = hypot(dx, dy); face([...a, za], [...b, za], [...Qb[j], zb], [...Qb[i], zb], [dy / h * s, -dx / h * s, Qa === Qb ? 0 : 0.5]); } };
  // 四叶形的洞
  const quat = (x, y, R, rot, m) => { const d = R * 0.52, p = d / 1.1, b = PI / 4 + asin(1.1 / Math.SQRT2), Q = []; for (let k = 0; k < 4; k++) for (let i = 0; i < m; i++) { const g = -b + i / m * 2 * b, u = d + cos(g) * p, v = sin(g) * p, a = rot + k * H9; Q.push([x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a)]); } return Q; };
  // 齿：一齿四个点；e＝往里缩多少（斜面用）
  const teeth = (N, i0, i1, rr, rt, e = 0) => { const Q = [], p = TAU / N; for (let i = i0; i < i1; i++) for (const [f, r] of [[-0.31, rr], [-0.155, rt], [0.155, rt], [0.31, rr]]) Q.push(P2((i + f) * p - Math.sign(f) * e / r, r - (r === rt ? e : e * 0.4))); return Q; };
  // 圆牌上的浮雕
  const sun = (x, y, z, r, m) => { use('gold', 228, 0.4); for (let i = 0; i < m; i++) { const a = i / m * TAU, l = r * (i % 2 ? 0.74 : 1), w = 2.7 / m, p = (b, q, d) => [x + cos(b) * q, y + sin(b) * q, z + d]; for (const s of [-1, 1]) face(p(a + s * w, r * 0.46, 0), p(a, l, 0), p(a, l * 0.999, 0), p(a, r * 0.46, r * 0.18), [-sin(a) * s * 0.4, cos(a) * s * 0.4, 1]); } };
  const moon = (x, y, z, r, m) => { use('gold', 228, 0.4); const Q = [], S = r * 0.92, h = r * 0.16; for (let i = 0; i <= m; i++) { const a = 0.7 + i / m * (TAU - 1.4); Q.push([x + cos(a) * S, y + sin(a) * S]); } const A = Q[0], cx = A[0] - x, cy = A[1] - y, ox = r * 0.34, R2 = hypot(cx - ox, cy), b0 = atan2(cy, cx - ox), k = round(m * 0.7); for (let i = k - 1; i > 0; i--) { const a = b0 + i / k * (TAU - 2 * b0); Q.push([x + ox + cos(a) * R2, y + sin(a) * R2]); } plate(Q, z + h); skin(Q, z, Q, z + h); star(x + r * 0.46, y, z, r * 0.30, r * 0.14, 5); };

  // ═════════ 金框：一段 30 度，中间一面圆牌（v：0 太阳、1 月亮、2 星星）═════════
  const frame = (v, d) => { const n = [15, 5, 4][d], A = PI / 12, sw = (...L) => sweep(prof(...L), arc(131, -A, A, n), 0), full = d === 0;
    use('stone', 176, 0.3); if (d < 2) sw([19, 3], [19, 9], [17.6, 12]); else sw([19, 3], [18, 14]); use('gold', 200, 0.3); if (full) { sw([17.6, 12], roll(16.3, 14.2, 1.5, 0.05, 0.95, 5), [14.9, 13]); use('iron', 120, 0.3); sw([14.9, 13], [14.6, 14]); use('gold', 236, 0.2); for (let i = 0; i < 20; i++) { const a = (i - 9.5) / 20 * 2 * A; share('fr', () => star(...P2(a, 147.3), 15.55, 0.85, 0.75, 4)); } } else if (d) sw([18, 14], [16.4, 16], [14.6, 14]);
    use('lapis', 92, 0.3); sw([14.6, 14], [5.2, 14]); use('gold', 215, 0.3); if (full) sw([5.2, 14], roll(3.6, 15, 1.7, 0.05, 0.98, 6), [1.6, 13.6]); else sw([5.2, 14], [3.6, 16.6], [1.6, 13.6]); use('stone', 150, 0.3); if (d < 2) sw([1.6, 13.6], [0, 10], [0, 2]);
    const C = [140, 0], R = 9.2; use('gold', 180, 0.3); if (full) { hoop(...C, R, [[0.9, 14], [0.9, 16], [-0.3, 18], [-0.3, 23], [-0.9, 25.6], [-1.7, 25.6], [-2.3, 23]], 30); use('gold', 226, 0.3); hoop(...C, R - 2.2, [[0.35, 23], [0, 24], [-0.35, 23]], 24); } else hoop(...C, R, [[0.4, 14], [-0.6, 25.4], [-2.2, 23]], d > 1 ? 10 : 16);
    use('lapis', 84, 0.3); plate(cir(...C, R - 1.9, [24, 14, 10][d]), 22.8);
    if (v === 0) { sun(...C, 23, 6.4, [20, 12, 8][d]); if (d < 2) { use('glow', 128); ball(...C, 23.6, 2.7, full ? 12 : 6, null, 0.8); } } else if (v === 1) moon(...C, 23, 6.4, [18, 10, 7][d]); else { use('gold', 228, 0.4); star(...C, 23, 6.7, 2.8, 8); if (d < 2) { use('glow', 60); gem(...C, 25.3, 1.5, 0.9, 8); } }
    if (d < 2) { lamp(...C, 28.5, 3.6, 'star'); if (full) { use('gold', 230, 0.2); for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * TAU; share('fb', () => star(C[0] + cos(a) * 7.9, C[1] + sin(a) * 7.9, 25.5, 0.55, 0.5, 4)); } } }
    // 刻度：四条金杠、亮点；卷草
    if (full) { use('gold', 232, 0.3); for (const s of [-1, 1]) [7.35, 10.65, 13.4].forEach((k, i) => { const a = s * k * PI / 180, c = P2(a, 141 + (i % 2 ? -1.1 : 1.1)), o = i % 2 ? 1 : -1; share('fv' + i + s, () => bar((t) => { const g = a + o * s * (t * 7.2 - 1.2), r = 2.9 * (1 - t) ** 0.8 + 0.35; return [c[0] + cos(g) * r, c[1] + sin(g) * r]; }, 9, 0.36, 14.05, 0.9)); }); }
    for (const s of [-1, 1]) for (const [k, g] of [[6, 1], [12, 1], [4.2, 0], [9, 0]]) { const a = s * k * PI / 180, p = P2(a, 141); if (g) { if (d < 2) { use('gold', 222, 0.3); share('ft', () => bar(line(P2(a, 136.6), P2(a, 145.2)), 1, 0.75, 14.05, 1.7)); } } else if (d < 2 && k > 5) { use('glow', 60); gem(...p, 14.05, 1.15, 0.9, full ? 6 : 4, 'fg'); if (full) { use('gold', 210, 0.3); share('fh', () => hoop(...p, 1.5, [[0.35, 14.05], [0, 14.9], [-0.35, 14.05]], 10)); } } }
    // 每一段的接缝上：抓住外面大齿轮的铜爪、托住星环的长柱（头上一颗亮珠）
    { const a = A; if (d < 2) { use('bronze', 170, 0.3); const e = [cos(a), sin(a)], t = [-sin(a), cos(a)], q = (r, o, z) => [e[0] * r + t[0] * o, e[1] * r + t[1] * o, z]; for (const m of [-1, 1]) { face(q(145, m * 1.7, 13), q(152.5, m * 1.5, 13), q(152.5, m * 1.5, 23), q(145, m * 1.7, 19), [t[0] * m, t[1] * m, 0]); } face(q(145, -1.7, 19), q(145, 1.7, 19), q(152.5, 1.5, 23), q(152.5, -1.5, 23), [0, 0, 1]); use('gold', 190, 0.3); rod(q(132.6, 0, 12), q(132.6, 0, 43), 1.5, full ? 8 : 5, 0.8); if (full) for (const z of [17, 30, 42]) rod(q(132.6, 0, z), q(132.6, 0, z + 1.4), z === 17 ? 2.2 : 1.6, 8, z === 17 ? 1.8 : 1.3); use('glow', 128); ball(...q(132.6, 0, 44.8), 1.9, full ? 8 : 5, null); lamp(...q(132.6, 0, 47), 2.6, 'star'); } }
  };

  // ═════════ 大齿轮环：一段 45 度、12 齿 ═════════
  const rim = (d) => { const N = 96, T = 12, z0 = 24, z1 = 36, A = PI / 8, rr = 161, rt = 168, ri = 150.4, b = 2, i0 = -6, i1 = 6, o = 0.5;
    const sh = (Q) => { const c = cos(o * TAU / N), s = sin(o * TAU / N); return Q.map(([x, y]) => [x * c - y * s, x * s + y * c]); }, nI = [11, 7, 5][d], ends = (e) => { const Q = sh(teeth(N, i0, i1, rr, rt, e)); return [P2(-A, rr - e * 0.4), ...Q, P2(A, rr - e * 0.4)]; }, I = (r) => Array.from({ length: nI + 1 }, (_, i) => P2(A - i / nI * 2 * A, r));
    const O0 = ends(0), O1 = ends(d ? 0 : 0.85), H = [], K = [], hn = d > 1 ? 0 : d ? 6 : 12;
    for (let i = 0; i < hn; i++) { const a = (i + 0.5 - hn / 2) / hn * 2 * A, c = P2(a, 155.6); if (d) { H.push(cir(...c, 4.1, 8)); K.push(cir(...c, 3.5, 8)); } else { const t = a + PI / 4; H.push(quat(...c, 4.95, t, 4)); K.push(quat(...c, 4.35, t, 4)); } }
    use('gold', 150, 0.25); plate([...O1, ...I(d > 1 ? ri : 160.3)], z1); if (d < 2) { use('iron', 150, 0.25); plate([...Array.from({ length: nI + 1 }, (_, i) => P2(-A + i / nI * 2 * A, 160.3)), ...I(ri)], z1 - 0.9, H); }
    use('gold', 238, 0.2); if (!d) skin(O1, z1, O0, z1 - b, 1, true); use('gold', 70, 0.2); skin(O0, z1 - (d ? 0 : b), O0, z0, 1, true); if (d < 2) { sweep(prof([0, z1 - 0.9], [0, z0]), arc(ri, -A, A, nI), 0); if (!d) { use('gold', 226, 0.2); sweep(prof([0.05, 31.6], [-0.9, 29.8], [0.05, 28]), arc(ri, -A, A, nI), 0); } }
    use('gold', 236, 0.2); H.forEach((h, i) => skin(h, z1 - 0.6, K[i], z1 - 5, -1));
    if (d < 2) for (const [r, w, h] of [[151.2, 0.8, 2.6], [160.2, 0.8, 2.6]]) sweep(d ? prof([w, z1 - 0.9], [0, z1 + h * 0.6], [-w, z1 - 0.9]) : prof([w, z1 - 0.9], [w * 0.5, z1 + h * 0.6], [-w * 0.5, z1 + h * 0.6], [-w, z1 - 0.9]), arc(r, -A, A, nI), 0);
    if (!d) for (let i = 0; i < T; i++) { const c = P2((i - T / 2) / T * 2 * A + 0.012, 155.6); use('glow', i & 1 ? 60 : 128); share('rg', () => gem(...c, z1 - 0.88, 0.8, 1.2, 4)); }
  };

  // ═════════ 星环：一段 60 度，很细的镂空花边；4 颗星、2 个月相 ═════════
  const ring = (d) => { const A = PI / 6, n = [12, 6, 4][d], z = 38; use('gold', 226, 0.3); for (const [r, w, h] of [[117.8, 0.75, 3.4], [128.3, 0.85, 4.2]]) sweep(d ? prof([w, z], [0, z + h], [-w, z]) : prof([w, z], [w * 0.6, z + h], [-w * 0.6, z + h], [-w, z]), arc(r, -A, A, n), 0); if (!d) sweep(prof([0.28, z], [0, z + 2], [-0.28, z]), arc(119.6, -A, A, n), 0);
    // 六个格子：星、月、星、星、月、星
    for (let i = 0; i < 6; i++) { const a = (i + 0.5 - 3) / 3 * A, c = P2(a, 123.2), mo = i % 3 === 1; if (mo) { use('gold', 190, 0.3); hoop(...c, 3.5, d ? [[0.5, z], [0, z + 4], [-0.5, z]] : [[0.5, z], [0.4, z + 3.6], [-0.2, z + 4.2], [-0.7, z + 3]], [16, 8, 5][d]); const f = i === 1 ? 0.45 : -0.35, Q = [], m = [10, 6, 4][d]; for (let j = 0; j <= m; j++) { const b = H9 - j / m * PI; Q.push([c[0] + cos(b) * 3, c[1] + sin(b) * 3]); } for (let j = m - 1; j > 0; j--) { const b = H9 - j / m * PI; Q.push([c[0] - cos(b) * 3 * f, c[1] + sin(b) * 3]); } if (d < 2) { use('lapis', 80, 0.3); plate(cir(...c, 3.1, d ? 8 : 16), z + 1.6); } use('glow', 220); plate(Q, z + 2.4); }
      else { use('gold', 230, 0.3); star(...c, z + 1.2, 4.3, 2.2, d > 1 ? 4 : 8, 'sr' + (d > 1 ? 'm' : '')); if (!d) { use('glow', 60); gem(...c, z + 2.5, 0.85, 0.7, 6, 'sg'); } if (!d) { use('gold', 200, 0.3); for (const s of [-1, 1]) rod([...P2(a, 123.2 + s * 3.2), z + 1.4], [...P2(a, 123.2 + s * 5), z + 1.4], 0.32, 3, 0.32, 'sp'); } }
      if (d < 2) { use('gold', 196, 0.3); const b = a + A / 6; if (i < 6) for (const s of [-1, 1]) { const g = (t) => { const r = 123.2 + s * (0.6 + 4.4 * sin(t * PI * 0.62)), w = b - A / 6 * 0.62 + A / 3 * 0.62 * t; return P2(w, r); }; if (!d) bar(g, 5, 0.42, z + 0.4, 1.7); } } }
  };

  // ═════════ 当指针的大剑：朝右摆；l 剑尖、w 剑身半宽、z 在哪一层、hub 套在轴上的圈 ═════════
  const hand = (l, w, z, d) => { const p = (r, o, h) => [r, o, z + h], b0 = 25, q = l - w * 4, h = 1.9;
    use('marble', 252, 0.3); for (const m of [-1, 1]) { const N = [0, m, 1.4], W2 = w * 0.74; face(p(b0, m * w, 0.8), p(q, m * W2, 0.8), p(q, m * w * 0.11, h * 1.5), p(b0, m * w * 0.11, h * 1.7), N); face(p(q, m * W2, 0.8), p(l, 0, 0.8), p(l, 0.001 * m, 0.8), p(q, m * w * 0.11, h * 1.5), N); face(p(b0, m * w, 0.8), p(q, m * W2, 0.8), p(q, m * W2, -0.8), p(b0, m * w, -0.8), [0, m, 0]); face(p(q, m * W2, 0.8), p(l, 0, 0.8), p(l, 0, -0.8), p(q, m * W2, -0.8), [0.4, m, 0]); }
    use('glow', 60); face(p(b0, -w * 0.11, h * 1.7), p(q, -w * 0.11, h * 1.5), p(q, w * 0.11, h * 1.5), p(b0, w * 0.11, h * 1.7), [0, 0, 1]); use('gold', 222, 0.3); if (d < 2) for (const m of [-1, 1]) { bar(line([b0, m * w], [q, m * w * 0.74]), 1, 0.42, z + 0.8, 0.7); face(p(q, m * w * 0.11, h * 1.5), p(l, 0, 0.8), p(l, 0.001, 0.8), p(q, 0, h * 1.5), [0, 0, 1]); }
    // 护手：往前弯的一对翅膀；中间一颗宝石
    use('gold', 212, 0.3); for (const m of [-1, 1]) { const Q = [[b0 - 4, 0], [b0 + 3, 0], [b0 + 4.6, w * 1.5], [b0 + 12, w * 2.5], [b0 + 4, w * 2.2], [b0 + 6, w * 3.0], [b0 - 0.6, w * 2.1], [b0 - 3.4, w * 1.2]].map(([a, o]) => [a, o * m]); plate(Q, z + 4.2); if (d < 2) skin(Q, z - 1, Q, z + 4.2, m); if (!d) bar((t) => [b0 - 1 + 9 * t * t, m * w * (0.6 + 1.7 * t)], 5, 0.5, z + 4.2, 0.8); }
    use('glow', 128); gem(b0 + 0.4, 0, z + 4.2, 1.9, 1.5, d ? 5 : 8); use('gold', 180, 0.3); rod(p(b0 - 4, 0, 1.2), p(8, 0, 1.2), 1.7, d ? 5 : 8, 1.4); if (!d) for (let i = 0; i < 6; i++) rod(p(b0 - 5.6 - i * 2.3, 0, 1.2), p(b0 - 6.6 - i * 2.3, 0, 1.2), 2.25, 8);
    hoop(0, 0, 8.6, [[0.6, z - 1], [0.6, z + 2.6], [-0.4, z + 3.6], [-3.6, z + 3.6], [-3.9, z - 1]], [20, 12, 7][d]); if (d < 2) { use('gold', 200, 0.3); rod(p(-8, 0, 1.2), p(-24, 0, 1.2), 1.5, d ? 5 : 8, 1.0); moon(-27.6, 0, z, 5.4, d ? 8 : 16); }   // 尾巴配重：一弯月亮
  };

  // ═════════ 圆心的太阳：离墙 52～66 米，半径 15；后面一根大轴穿过两把剑 ═════════
  const heart = (d) => { const z = 52, m = [16, 10, 8][d]; if (d < 2) { use('bronze', 160, 0.3); rod([0, 0, 1], [0, 0, z], 4.4, d ? 8 : 16); for (const [a, r] of [[1, 9], [22, 6], [36, 5.6]]) rod([0, 0, a], [0, 0, a + 3], r, d ? 8 : 16, r * 0.8); }
    use('gold', 222, 0.3); for (let i = 0; i < m; i++) { const a = i / m * TAU, L = i % 2 ? 16.5 : 21.5, w = 2.6 * 16 / m, e = P2(a, 1), t = [-e[1], e[0]], q = (r, o, h) => [e[0] * r + t[0] * o, e[1] * r + t[1] * o, z + h], cv = i % 2 && d < 2 ? 1.7 : 0; for (const s of [-1, 1]) { const mid = q(12, cv, 4.4), T = q(L, 0, 1.2); face(q(6, s * w * 0.55, 1), q(12.4, s * w * 0.42 + cv, 1), mid, q(6, 0, 5.6), [t[0] * s, t[1] * s, 1]); face(q(12.4, s * w * 0.42 + cv, 1), T, add(T, [0, 0, 0.001]), mid, [t[0] * s, t[1] * s, 1]); } }
    if (d < 2) { use('iron', 130, 0.3); plate(cir(0, 0, 10.6, d ? 10 : 24), z + 0.9); use('gold', 230, 0.3); hoop(0, 0, 11, [[0.7, z + 0.6], [0, z + 2.6], [-0.7, z + 0.6]], d ? 12 : 32); }
    use('gold', 214, 0.3); hoop(0, 0, 7.4, d ? [[0.8, z + 1], [0, z + 7], [-3, z + 8]] : [[0.8, z + 1], [0.8, z + 5], [0, z + 6.4], [-1, z + 6.4], [-1.5, z + 5.6], [-2.4, z + 8.4], [-3.6, z + 8.8]], [32, 14, 10][d]); if (!d) { use('lapis', 90, 0.3); hoop(0, 0, 7, [[-0.9, z + 6.45], [-1.6, z + 6.45]], 24); use('gold', 232, 0.3); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; share('hb', () => star(cos(a) * 6.9, sin(a) * 6.9, z + 6.4, 0.6, 0.5, 4)); } for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; rod([...P2(a, 4), z + 8.2], [...P2(a, 2.5), z + 12], 0.55, 5, 0.3); } }
    use('glow', 128); if (d) gem(0, 0, z + 8, 3.8, 4, 6); else { gem(0, 0, z + 8.4, 3.9, 3, 10); gem(0, 0, z + 11.4, 2.145, 1.6, 10); } if (d < 2) lamp(0, 0, z + 17, 6, 'star');
  };

  // ═════════ 小齿轮：N 齿；wet＝最下面泡水的（有水斗）═════════
  const gear = (N, d, wet) => { const r = PIT * N, rr = r - 3.6, rt = r + 3.1, z0 = 25, z1 = 34, b = 1.4, ri = rr - min(6.5, r * 0.18), O0 = teeth(N, 0, N, rr, rt), O1 = teeth(N, 0, N, rr, rt, d ? 0 : 0.8), nI = d > 1 ? 7 : d ? max(10, round(N * 0.6)) : max(18, N), hub = min(9, r * 0.27), sp = wet ? 8 : N < 12 ? 4 : 6;
    const I = cir(0, 0, ri, nI); const rb = rr - 1.7, sunk = !d && rb - ri > 3; use('gold', 150, 0.25); plate(O1, z1, [sunk ? cir(0, 0, rb, nI) : I]); if (sunk) { use('iron', 150, 0.25); plate(cir(0, 0, rb, nI), z1 - 1, [I]); } use('gold', 238, 0.2); if (!d) skin(O1, z1, O0, z1 - b, 1); use('gold', 70, 0.2); skin(O0, z1 - (d ? 0 : b), O0, z0, 1); if (d < 2) skin(I, z1 - (sunk ? 1 : 0), I, z0 + (d ? 4 : 0), -1); use('gold', 210, 0.25); if (d < 2) { hoop(0, 0, ri + 0.9, [[0.6, z1], [0.3, z1 + 1.1], [-0.3, z1 + 1.1], [-0.6, z1]], nI); if (sunk) { use('gold', 236, 0.2); hoop(0, 0, rb, [[0.4, z1], [0, z1 + 1], [-0.7, z1 - 1]], nI); for (let i = 0; i < N; i += 2) { const c = P2((i + 0.5) / N * TAU, (ri + rb) / 2 + 0.4); use('glow', i % 4 ? 60 : 128); share('gg' + N, () => gem(...c, z1 - 0.98, 0.85, 1.1, 4)); } } }
    // 弯弯的辐条、毂、宝石
    use('gold', 214, 0.3); for (let i = 0; i < sp; i++) { const a = i / sp * TAU, f = (t) => P2(a + 0.42 * sin(t * PI) * (r > 20 ? 1 : 0.5), mix(hub * 0.8, ri + 0.4, t)); bar(f, d ? 2 : r > 40 ? 8 : 5, max(1, r * 0.045), z0 + 2, 5, 0.4); if (!d && r > 24) { const c = P2(a + 0.42 + PI / sp * 0.4, ri - r * 0.085); hoop(...c, r * 0.085, [[0.6, z0 + 2.4], [0, z0 + 5], [-0.6, z0 + 2.4]], r > 40 ? 11 : 8); } }
    use('gold', 206, 0.3); hoop(0, 0, hub, [[0, z0], [0, z1 + 1], [-hub * 0.25, z1 + 3], [-hub * 0.55, z1 + 3], [-hub * 0.6, z1 + 1.6]], [24, 10, 7][d]); if (d < 2) { use('bronze', 150, 0.3); plate(cir(0, 0, hub * 0.62, d ? 8 : 16), z1 + 1.7); } use('glow', N % 4 ? 128 : 60); gem(0, 0, z1 + 1.8, hub * 0.38, hub * 0.3, d ? 5 : 8);
    if (wet && d < 2) { use('bronze', 176, 0.3); const k = N / 2; for (let i = 0; i < k; i++) { const a = (i + 0.5) / k * TAU, e = P2(a, 1), t = [-e[1], e[0]], q = (R, o, z) => [e[0] * R + t[0] * o, e[1] * R + t[1] * o, z]; face(q(ri - 0.2, -1, z1 + 0.1), q(rr - 0.5, 1.6, z1 + 0.1), q(rr - 0.5, 1.6, z1 + 4.4), q(ri - 0.2, -1, z1 + 4.4), [t[0], t[1], 0.2]); face(q(ri - 0.2, -1, z1 + 0.1), q(rr - 0.5, 0.9, z1 + 0.1), q(rr - 0.5, 0.9, z1 + 4.4), q(ri - 0.2, -1, z1 + 4.4), [-t[0], -t[1], 0.2]); } }
  };
  // 撑着小齿轮的石托和铜轴（不动）
  const axle = (r, d) => { lamp(0, 0, 41, min(4.2, 2 + r * 0.06), 'star'); const n = d ? 6 : 10, w = min(9, r * 0.42); use('stone', 168, 0.3); for (const [a, b, c, e] of [[0.2, 6, w, w * 0.92], [6, 9, w * 1.08, w * 0.8]]) rod([0, 0, a], [0, 0, b], c, d ? 6 : 8, e); use('bronze', 160, 0.3); rod([0, 0, 9], [0, 0, 24.8], w * 0.56, n, w * 0.34); if (!d) for (const z of [11, 21]) rod([0, 0, z], [0, 0, z + 1.6], w * 0.62, n, w * 0.56); };

  // ═════════ 行星轨道（自己的原点＝轨道圆心，平躺在 xy 面）═════════
  const orbit = (o, d) => { use('gold', 236, 0.2); const n = [72, 40, 20][d], m = d ? 3 : 4; surf((u, v) => { const a = u * TAU, g = v * TAU, R = o.r + cos(g) * o.tube; return [cos(a) * R, sin(a) * R, sin(g) * o.tube]; }, n, m); if (!d) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; share('ob' + o.r, () => ball(...P2(a, o.r), 0, o.tube * 1.6, 6)); } };
  const planet = (k, r, d) => { const n = d > 1 ? 5 : d ? 8 : 14; if (k === 'amber') { use('glow', 128); ball(0, 0, 0, r * 0.86, n); use('gold', 210, 0.3); if (d < 2) for (let i = 0; i < 3; i++) { const a = i / 3 * PI; surf((u, v) => { const t = u * TAU, g = v * TAU, R = r * 0.97 + cos(g) * 0.22, c = cos(t) * R; return [c * cos(a), sin(t) * R, c * sin(a) + sin(g) * 0.22]; }, d ? 9 : 15, 3); } return; }
    use(...({ lapis: ['lapis', 205], pearl: ['marble', 250], saturn: ['gold', 200], copper: ['bronze', 225] }[k]), 0.3); ball(0, 0, 0, r, n); use('gold', 224, 0.3); if (k === 'lapis' && d < 2) surf((u, v) => { const t = u * TAU, g = v * TAU, R = r * 1.02 + cos(g) * 0.3; return [cos(t) * R, sin(t) * R * 0.34, sin(t) * R * 0.94 + sin(g) * 0.3]; }, d ? 10 : 18, 3); if (k === 'saturn') for (const [a, b] of d > 1 ? [[1.35, 1.9]] : [[1.35, 1.62], [1.70, 2.05]]) for (const s of [-1, 1]) surf((u, v) => { const t = u * TAU, R = r * mix(a, b, v); return [cos(t) * R, sin(t) * R * 0.92 + s * 0.05, sin(t) * R * 0.40]; }, d ? 12 : 22, 1, null, [0, -0.4 * s, 0.92 * s]); };

  // ═════════ 大钟摆（自己的原点＝支点，往下垂）：雕花长杆＋一颗镂空的星形大灯笼 ═════════
  const swing = (d) => { const L = 85, B = 12.6; use('gold', 190, 0.3); rod([0, 0, 0], [0, -L + 9, 0], 1.0, d ? 5 : 8, 1.35); if (d < 2) { for (const s of [-1, 1]) { bar((t) => [s * (0.6 + 2.6 * sin(t * PI) * (1 + 0.35 * sin(t * PI * 9))), mix(-6, -L + 13, t)], d ? 8 : 26, 0.5, -0.5, 1.2); } use('gold', 226, 0.3); for (const [y, r] of [[-4, 2.4], [-28, 2.6], [-52, 2.8], [-L + 13, 3.4]]) { rod([0, y + 0.9, 0], [0, y - 0.9, 0], r, d ? 6 : 10, r * 0.8); if (!d) star(0, y, r * 0.9, r * 1.5, 1.2, 8); } }
    // 灯笼：六个长尖、八个短尖的立体星；长尖是琥珀色的光，短尖是蓝白的，每条棱都是金的
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]], O = [0, -L, 0], pt = (v, k) => add(O, v, k), Em = (a, b) => pt(un(add(a, b)), B * 0.42), fin = (T, Q, tone) => { const n = Q.length; Q.forEach((q, i) => { const r = Q[(i + 1) % n]; if (d > 1) use('glow', 128); else use('glass', tone > 200 ? 180 : 115, 0.3); const u0 = M.U.length; face(q, r, T, add(T, [0, 0.001, 0]), add([0, 1, 2].map((j) => (q[j] + r[j] + T[j]) / 3), O, -1)); if (tone < 200) for (let k = u0; k < M.U.length; k += 2) { M.U[k] = (k - u0) / 2 % 4 === 1 || (k - u0) / 2 % 4 === 2 ? 1.6 : -1.6; M.U[k + 1] = (k - u0) / 2 % 4 > 1 ? 3.4 : 0.4; } if (d < 2) { use('gold', 236, 0.3); rod(q, T, 0.55, 3, 0.18); } }); };
    V.forEach((v, i) => { if (d > 1 && v[2] < 0) return; const u = V[(i + 1) % 3], w = V[(i + 2) % 3], nu = u.map((x) => -x), nw = w.map((x) => -x); fin(pt(v, B * (v[2] ? 0.86 : 1.06)), [Em(v, u), Em(v, w), Em(v, nu), Em(v, nw)], 255); }); if (d < 2) for (const a of [0, 3]) for (const b of [1, 4]) for (const c of [2, 5]) if (!d || V[c][2] > 0) fin(pt(un(add(add(V[a], V[b]), V[c])), B * 0.80), [Em(V[a], V[b]), Em(V[b], V[c]), Em(V[c], V[a])], 40);
    use('gold', 228, 0.3); if (d < 2) for (const v of V) if (v[1] <= 0 && !v[2]) rod(pt(v, B * 0.94), pt(v, B * (v[1] ? 1.36 : 1.2)), 0.5, d ? 3 : 5, 0.05);
    if (d < 2) { hoop(0, 0, 3, [[0, -3], [0, 3], [-0.8, 3.8], [-3, 3.8]], d ? 8 : 16); use('glow', 128); gem(0, 0, 3.85, 1.2, 0.9, 6); } };
  // 钟摆的支架：从金框伸出来的两只卷臂
  const hook = (d) => { use('bronze', 176, 0.3); for (const s of [-1, 1]) { const f = (t) => [s * mix(9, 2.6, t), -2 + 5 * sin(t * PI), mix(12, 38, t)]; for (let i = 0; i < (d ? 2 : 5); i++) { const n = d ? 2 : 5; rod(f(i / n), f((i + 1) / n), 1.8, d ? 4 : 6, 1.7); } } use('gold', 214, 0.3); rod([-4.4, 0, 40], [4.4, 0, 40], 1.5, d ? 5 : 8); for (const s of [-1, 1]) ball(s * 5, 0, 40, 2, d ? 5 : 8); };

  // ═════════ 重锤（自己的原点＝挂点）：一条链子、一颗雕花大铜锤 ═════════
  const weight = (h, d) => { const n = d ? 6 : 14; use('bronze', 176, 0.3); rod([0, 1.5, -22], [0, 1.5, 1], 1.5, d ? 4 : 6, 1.3); use('gold', 226, 0.3); if (d) rod([0, 2, 0], [0, -h, 0], 0.5, 3); else for (let i = 0; i < h / 3.4; i++) { const y = -i * 3.4, k = i & 1; share('wl' + k, () => surf((u, v) => { const t = u * TAU, g = v * TAU, c = cos(g) * 0.26, a = cos(t) * (1.0 + c), b = sin(t) * (2.0 + c), e = sin(g) * 0.26; return k ? [a, y + b, e] : [e, y + b, a]; }, 6, 3)); }
    const S = [[0.2, 0], [1.6, 1], [2.2, 3], [5.6, 5], [6.0, 6.4], [5.0, 7.4], [5.0, 22], [6.0, 23], [6.0, 24.6], [4.4, 26.5], [2, 30], [1.2, 32], [0.05, 36]], R = d ? [0, 3, 5, 6, 8, 12] : S.map((_, i) => i); for (let i = 0; i + 1 < R.length; i++) { const [a, y] = S[R[i]], [b, e] = S[R[i + 1]]; use(R[i] === 5 ? 'lapis' : 'gold', R[i] === 5 ? 96 : 216, 0.3); rod([0, -h - y, 0], [0, -h - e, 0], a, n, b); }
    lamp(0, -h - 15, 8, 2.6, 'star'); if (!d) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; use('gold', 236, 0.3); rod([cos(a) * 5.2, -h - 7.6, sin(a) * 5.2], [cos(a) * 5.2, -h - 21.8, sin(a) * 5.2], 0.5, 4); } use('glow', 128); for (let i = 0; i < 7; i++) { const a = (i + 0.5) / 7 * TAU; ball(cos(a) * 5.1, -h - 14.7, sin(a) * 5.1, 1.15, 6, 'wg'); } } };

  // ───────── 砌：画面版（手机用少一点的）、倒影版 ─────────
  const D = lo ? 1 : 0, two = (n, fn) => { part(n, () => fn(D)); part(n + '_M', () => fn(2)); };
  for (let v = 0; v < 3; v++) two('CF' + v, (d) => frame(v, d)); two('CRIM', rim); two('CRING', ring); two('CH1', (d) => hand(115, 5.0, 46, d)); two('CH2', (d) => hand(80, 5.8, 39, d)); two('CSUN', heart);
  GEARS.forEach((g, i) => { two('CG' + i, (d) => gear(g.N, d, i % 3 === 2)); if (i % 3 < 2) part('CA' + i, () => axle(g.r, D)); }); ORB.forEach((o, i) => { two('CO' + i, (d) => orbit(o, d)); o.pl.forEach(([, r, k], j) => two('CP' + i + j, (d) => planet(k, r, d))); }); two('CPEN', swing); part('CHOOK', () => hook(D)); part('CWA', () => weight(36, D)); part('CWB', () => weight(62, D));
}

export const jobs = (lo = false) => {
  const J = [], put = (p, at, o = {}) => { const q = { p, at, mir: p + '_M', mat: 'metal', n: 18, hp: 2, ...o }; if (lo && !/^(CF|CG[25]|CSUN|CPEN)/.test(p)) q.mir = null; J.push(q); }, Z = [0, 0, 1], face = (a, x = 0, y = CY, z = 0) => [[cos(a), sin(a), 0], [-sin(a), cos(a), 0], Z, [x, y, END + z]], C = [0, CY, END];
  // 金框十二段（十二点钟是太阳）；圆心的太阳
  for (let i = 0; i < 12; i++) put('CF' + i % 3, face(H9 - i * PI / 6), { thing: '钟框' + i, n: 20, hp: 3 }); put('CSUN', face(0), { thing: '钟心太阳', n: 24, hp: 4 });
  // 会转的两圈、两把剑
  for (let i = 0; i < 8; i++) put('CRIM', face(i * PI / 4), { thing: '钟齿轮环' + i, on: '钟框' + [3, 2, 0, 11, 9, 8, 6, 5][i], n: 22, turn: { c: C, ax: Z, w: W1 } });
  for (let i = 0; i < 6; i++) put('CRING', face(i * PI / 3), { thing: '钟星环' + i, on: '钟心太阳', n: 20, turn: { c: C, ax: Z, w: -0.04 } });
  put('CH1', face(H9 - PI / 3), { thing: '钟长剑', on: '钟心太阳', n: 16, turn: { c: C, ax: Z, tick: [2, -PI / 30] } }); put('CH2', face(H9 + PI / 3 + PI / 36), { thing: '钟短剑', on: '钟心太阳', n: 16, turn: { c: C, ax: Z, w: -PI / 720 } });
  // 往下传的齿轮
  GEARS.forEach((g, i) => { const s = i < 3 ? '左' : '右', k = i % 3, on = k < 2 ? '钟轮座' + s + k : undefined; if (k < 2) put('CA' + i, face(0, g.x, g.y), { thing: on, mat: 'stone', n: 14, mir: null }); put('CG' + i, face(g.ph, g.x, g.y), { thing: '钟轮' + s + k, on, n: 20, turn: { c: [g.x, g.y, END + 29], ax: Z, w: g.w } }); });
  // 行星轨道
  ORB.forEach((o, i) => { const c = cos(o.to), s = sin(o.to), ct = cos(o.tilt), st = sin(o.tilt), N = [c * st, s * st, ct], X = [c * ct, s * ct, -st], Y = [-s, c, 0], O = [o.c[0], CY + o.c[1], END + o.c[2]], turn = { c: O, ax: N, w: o.w }; put('CO' + i, [X, Y, N, O], { thing: '钟轨道' + i, on: '钟心太阳', n: 24, turn }); o.pl.forEach(([a, , k], j) => put('CP' + i + j, [[1, 0, 0], [0, 1, 0], Z, O.map((v, q) => v + (X[q] * cos(a) + Y[q] * sin(a)) * o.r)], { thing: '钟行星' + i + j, on: '钟轨道' + i, n: 14, hp: 1, mat: k === 'pearl' ? 'stone' : 'metal', turn })); });
  // 钟摆
  put('CHOOK', face(0, 0, 120), { thing: '钟摆架', on: '钟框6', n: 12, mir: null }); for (const s of [-1, 1]) put(s < 0 ? 'CWB' : 'CWA', face(0, s * 46, CY - 133, 42), { thing: '钟重锤' + (s < 0 ? '左' : '右'), on: s < 0 ? '钟框7' : '钟框5', n: 14, mir: null }); put('CPEN', face(0, 0, 120, 40), { thing: '大钟摆', on: '钟摆架', n: 24, turn: { c: [0, 120, END + 40], ax: Z, swing: [0.21, 13] } });
  return J;
};
