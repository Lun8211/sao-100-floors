// face_up.js — 第二形态的脸：跟平常那只同一张「蜻蜓王」的脸（face3.js），再加上王者装饰，蜕变时像同一只升级（2026-12-27 、选了 3 号）
//   用法：import { faceUp } 来自 './face_up.js';  在 build(k) 里 k.shift(k.HEAD, () => faceUp(k))；不用自己包 k.on、k.lit
//   加了什么：两颗複眼变成两扇彩色玫瑰窗（琥珀金 → 玫红 → 紫 → 钴蓝 → 玉绿，中心一朵发光小花；第 1 组，FX.spot）、脸上细细的立体金线花窗纹、额头竖着的光眼（第 0 组，FX.horn）、颚边镶一条彩玻璃、嘴里金光、两支长触角垂着彩玻璃叶、脸两侧三片尖拱彩窗
//   张嘴跟平常那只一样：外壳档的 EXTRA 要有 ...JAW、tick 里要叫 jaw(turn, bone)（都从 face3.js 来，king_ac2.js 已经接好）
//   颜色用 king_ac2.js 的 TINTS、PANES；脸本身永远不会跟着亮（不然一片死白）
//   做法：先照原样砌好脸，记下每一块从哪到哪、跟哪根骨头，再换颜色、拿掉要换的、加新的；金线是往脸上投影，所以脸改了形状也贴得住。眼睛：face3.js 有 o.eye 就用它给的形状，没有就照下面 EYE0 的蛋形
import { face } from './face3.js';
const { PI, sin, cos, abs, min, max, hypot, floor, sqrt } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const curve = (Q) => (t) => { const n = Q.length - 1, f = cl(t) * n, i = min(n - 1, floor(f)), u = f - i, a = Q[max(0, i - 1)], b = Q[i], c = Q[i + 1], d = Q[min(n, i + 2)]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)); };
// 平常那只的颜色号码 → 第二形态的号码：月白照旧、玉绿 → 钴蓝、深玉 → 深蓝、金 → 金
const MAP = [0, 1, 8.8, 9.5, 10.2, 11, 12, 13, 8, 6, 0.1, 0.5, 1, 1.3, 13, 11.6], reTone = (t) => { const i = min(14, floor(t)); return mix(MAP[i], MAP[i + 1], t - i); };
// 金线花窗纹（正面看的 x, y，米；第一个数字是多粗；右边照镜子）
const WEB = [
  // 额板：围着光眼的尖拱、往两边的弯、鼻梁
  [0.040, [0, 11.50], [0.24, 11.25], [0.44, 10.95], [0.50, 10.55]], [0.040, [0.50, 10.55], [0.80, 10.25], [0.92, 9.85], [0.78, 9.45]], [0.036, [0, 9.30], [0.28, 9.15], [0.55, 9.25], [0.78, 9.45]], [0.034, [0, 9.30], [0.17, 9.05], [0.16, 8.75], [0, 8.45]], [0.028, [0.28, 9.15], [0.46, 9.45], [0.40, 9.75]],
  // 脸颊：一条主藤，往外分三条、往下收到尖下巴
  [0.042, [0.98, 9.50], [1.18, 9.00], [1.06, 8.40], [0.76, 7.80]], [0.034, [1.18, 9.00], [1.55, 8.88], [1.90, 9.02]], [0.034, [1.06, 8.40], [1.46, 8.26], [1.84, 8.48]], [0.030, [0.76, 7.80], [1.12, 7.68], [1.40, 7.86]], [0.032, [0.76, 7.80], [0.58, 7.32], [0.36, 6.88]],
];
const GEM = [10.12, 0.64];   // 光眼：中心多高、上下半长
const EYE0 = (s) => { const C = [2.08 * s, 9.90, 7.05], R = [1.72, 2.42, 2.45], ax = nrm([0.46 * s, 0.06, 0.88]), X = nrm(crs([0, 1, 0], ax)), Y = crs(ax, X); return { C, E: (d, q = 1) => { const y = d[1], w = 1 - 0.30 * max(0, -y) ** 1.6 - 0.10 * max(0, y) ** 2; return [C[0] + d[0] * R[0] * w * q + s * (0.95 * max(0, y) ** 1.7 - 0.30 * max(0, -y) ** 1.5), C[1] + y * R[1] * q, C[2] + d[2] * R[2] * w * q - 0.85 * max(0, y) ** 2 - 0.25 * max(0, -y)]; }, dirOf: (x, y) => { const th = hypot(x, y), q = th < 1e-6 ? 0 : sin(th) / th; return add(add(ax.map((v) => v * cos(th)), X, x * q), Y, y * q); } }; };

export function faceUp(k, o = {}) {
  const { M } = k, use0 = M.use, on0 = k.on, B = [], T17 = (t) => cl(t * 17, 0, 255), p0 = M.P.length / 3, i0 = M.I.length; void p0;
  // ───── 小工具 ─────
  const { surf } = M, use = use0, dirOf = (c, t) => nrm(sub(c(min(1, t + 0.01)), c(max(0, t - 0.01)))), V = (v) => [M.P[v * 3], M.P[v * 3 + 1], M.P[v * 3 + 2]], NV = (v) => [M.N[v * 3], M.N[v * 3 + 1], M.N[v * 3 + 2]];
  const tube = (c, R, nu, nv, up = [0, 0, 1]) => surf((u, v) => { const p = c(v), d = dirOf(c, v), s = nrm(crs(d, abs(dot(d, nrm(up))) > 0.97 ? [1, 0, 0.1] : up)), w = crs(s, d), a = u * TAU, r = R(v); return [0, 1, 2].map((i) => p[i] + (s[i] * cos(a) + w[i] * sin(a)) * r); }, nu, nv);
  const ball = (c, r, nu = 7, nv = 5, sq = 1) => surf((u, v) => { const a = u * TAU, b = mix(0.02, 0.98, v) * PI; return [c[0] + sin(b) * cos(a) * r, c[1] + cos(b) * r * sq, c[2] + sin(b) * sin(a) * r]; }, nu, nv, c);
  const glass = (fn, g, id) => { const v0 = M.K.length / 2; use('pane', 128); fn(); for (let q = v0; q < M.K.length / 2; q++) { M.K[q * 2] = 215; M.U[q * 2] = g * 24; M.U[q * 2 + 1] = 40.5 + id * 3; } };
  const tone = (fn, f) => { const v0 = M.K.length / 2; fn(); for (let q = v0; q < M.K.length / 2; q++) M.K[q * 2 + 1] = T17(f(V(q), q - v0)); };

  // ───── 複眼＝玫瑰窗：每个六角格一片彩玻璃，从中心往外一圈圈换色；底下一层金光从格缝透出来；上面八瓣金线花 ─────
  const roseEye = (k9, s, { C, E }) => {
    const ax = nrm([0.13 * s, 0.0, 0.99]), X = nrm(crs([0, 1, 0], ax)), Y = crs(ax, X), D = (x, y) => { const th = hypot(x, y), q = th < 1e-6 ? 0 : sin(th) / th; return add(add(ax.map((v) => v * cos(th)), X, x * q), Y, y * q); };
    const at = (th, a, g = 0) => { const d = D(cos(a) * th, sin(a) * th), p = E(d), n = nrm(sub(E(d, 1.05), E(d, 1))); return [add(p, n, g), n]; }, flat = (fn) => { const v0 = M.U.length / 2; fn(); for (let q = v0; q < M.U.length / 2; q++) { M.U[q * 2] = 0.05; M.U[q * 2 + 1] = 0.05; } };
    use('gold', 232); flat(() => surf((u, v) => E(D(cos(u * TAU) * mix(0.02, 2.12, v), sin(u * TAU) * mix(0.02, 2.12, v)), 0.968), 18, 7, C));
    const h = 0.135, P = [], N = [], U = [], I = [], T = [], RG = [[0.42, 13.0, 13.9], [0.58, 14.1, 14.8], [0.80, 5.0, 4.8], [1.02, 4.0, 4.25], [1.30, 1.0, 0.7], [9, 2.9, 2.3]];   // [到几弧度, 格子中间的颜色, 格子边的颜色]
    for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) { const x = h * sqrt(3) * (i + 0.5 * (abs(j) % 2)), y = h * 1.5 * j, th = hypot(x, y); if (th > 2.02 || th < 0.27) continue; const d0 = D(x, y), c = E(d0), n0 = nrm(sub(E(d0, 1.05), c)), [, tc, te] = RG.find((q) => th < q[0]), o0 = P.length / 3, jt = ((i * 7 + j * 13) % 5) * 0.04; P.push(...add(c, n0, 0.045)); N.push(...n0); U.push(0.05, 0.05); T.push(tc + (tc > 12.9 && tc < 14.9 ? jt : 0)); for (let q = 0; q < 6; q++) { const a = (q + 0.5) / 6 * TAU, e = E(D(x + cos(a) * h * 0.89, y + sin(a) * h * 0.89)); P.push(...e); N.push(...nrm(add(n0, nrm(sub(e, c)), 0.42))); U.push(0.05, 0.05); T.push(te); I.push(o0, o0 + 1 + q, o0 + 1 + (q + 1) % 6); } }
    const v0 = M.K.length / 2; k.lit(1, () => { use('petal', 128); M.raw(P, N, U, I); }); for (const [i, t] of T.entries()) M.K[(v0 + i) * 2 + 1] = T17(t);
    // 花心
    const n9 = at(0, 0)[1]; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.lit(1, () => tone(() => { use('petal', 128); flat(() => surf((u, v) => { const q = 2 * u - 1, r = mix(0.045, 0.29, v), w = 0.36 * sin(PI * cl(0.12 + 0.86 * v)) ** 0.7; return at(r, a + q * w, 0.055 + 0.05 * v * (1 - 0.6 * q * q))[0]; }, 2, 4, null, n9)); }, (p, i9) => mix(12.4, 14.2, floor(i9 / 3) / 4))); }
    use('glow', 128); ball(at(0, 0, 0.09)[0], 0.14, 7, 4); void k9;
    // 金线：花心一圈、八瓣尖拱、外框一圈
    use('gold', 238); const ring = (th, r, n) => tube((v) => at(th, v * TAU, 0.05)[0], () => r, 3, n, n9); ring(0.315, 0.030, 18); for (let i = 0; i < 8; i++) for (const e of [-1, 1]) tube((v) => at(0.33 + 0.72 * v, (i + 0.5) / 8 * TAU + e * (PI / 8) * (1 - v ** 2.4), 0.062)[0], (v) => 0.030 * (1 - 0.35 * v), 3, 8, n9);
    for (let i = 0; i < 8; i++) ball(at(1.06, (i + 0.5) / 8 * TAU, 0.07)[0], 0.058, 4, 3); void s;
  };

  // ───── 先砌原来那张脸，记下每一块 ─────
  let bone = '', eyed = false; M.use = (a, b, c) => { B.push({ kind: a, bone, v0: M.P.length / 3, i0: M.I.length }); use0(a, b, c); }; k.on = (n, fn) => on0(n, () => { const b = bone; bone = n; B.push({ kind: '', bone, v0: M.P.length / 3, i0: M.I.length }); fn(); bone = b; });
  const EY = {}; k.lit(-1, () => face(k, { ...o, eye: (k9, s, q) => { eyed = true; EY[s] = q; } })); M.use = use0; k.on = on0;
  for (const [i, s] of B.entries()) { const e = B[i + 1]; s.v1 = e ? e.v0 : M.P.length / 3; s.i1 = e ? e.i0 : M.I.length; s.t0 = 99; s.t1 = -1; let x = 0, y = 0, z = 0, x9 = 0; for (let v = s.v0; v < s.v1; v++) { x += M.P[v * 3]; y += M.P[v * 3 + 1]; z += M.P[v * 3 + 2]; x9 = max(x9, abs(M.P[v * 3])); const t = M.K[v * 2 + 1] / 17; s.t0 = min(s.t0, t); s.t1 = max(s.t1, t); } const n = max(1, s.v1 - s.v0); s.n = n; s.x = abs(x / n); s.y = y / n; s.z = z / n; s.wide = x9; s.ix = M.I.slice(s.i0, s.i1); }
  const F = B.filter((s) => s.v1 > s.v0), skin = { ix: F.filter((s) => s.bone === '頭' && s.kind === 'skin' && s.z > 8.6 && s.wide < 3).flatMap((s) => s.ix) }, gone = new Set();
  for (const s of F) { if (!eyed && ((s.kind === 'shell' && s.n > 1200) || (s.kind === 'petal' && s.n > 100 && s.t0 > 6.9 && s.t1 < 7.1))) gone.add(s);   // 旧的複眼
    if (s.bone === '頭' && s.kind === 'petal' && s.x > 3.4 && s.z < 6.2 && s.n < 100) gone.add(s);   // 眼睛后面那排旧花瓣（换成三片彩窗）
    if (s.x < 0.12 && s.wide < 0.75 && s.bone === '頭' && s.kind !== 'skin' && s.z > 10 && abs(s.y - GEM[0]) < 0.5) gone.add(s);   // 正中间那颗玉石、小月牙换成光眼
    if (/鬚/.test(s.bone) || (s.wide > 6 && /skin|glow|gold/.test(s.kind))) gone.add(s); }   // 触角换成更长的
  const { petal, skin: SK, shell, gold, glow } = k.KIND;
  for (const s of F) { const stroke = s.kind === 'petal' && s.t0 > 11.4 && s.t1 < 11.8; for (let v = s.v0; v < s.v1; v++) { const kd = M.K[v * 2]; if ((s.kind === 'petal' || s.kind === 'glow') && s.bone === '頭' && s.y < 8.2 && s.x < 0.1 && s.n < 80) { M.K[v * 2] = glow; M.K[v * 2 + 1] = 128; continue; }   // 嘴里的金光
    if (/颚/.test(s.bone) && s.kind === 'petal' && s.t0 > 12.7) { M.K[v * 2 + 1] = T17(13); continue; }   // 颚里面映着金光
    if (kd !== petal && kd !== SK && kd !== shell) continue; if (stroke) { M.K[v * 2] = gold; M.K[v * 2 + 1] = 235; continue; } M.K[v * 2 + 1] = T17(reTone(M.K[v * 2 + 1] / 17)); if (kd === SK) { M.K[v * 2] = petal; M.U[v * 2] = 0.05; M.U[v * 2 + 1] = 0.05; } } }
  for (const s of F) for (let v = s.v0; v < s.v1; v++) if (hypot(M.N[v * 3], M.N[v * 3 + 1], M.N[v * 3 + 2]) < 0.5) M.N[v * 3 + 2] = 1;
  M.I.length = i0; for (const s of F) if (!gone.has(s)) for (const q of s.ix) M.I.push(q);
  k.on('頭', () => { for (const s of [1, -1]) roseEye(k, s, EY[s] || EYE0(s)); });

  // 从正前方往脸上投影：(x, y) → 脸皮上的点和朝向；打不到就往中间靠一点
  const TR = []; for (let q = 0; q < skin.ix.length; q += 3) { const t = [skin.ix[q], skin.ix[q + 1], skin.ix[q + 2]], [a, b, c] = t.map(V), d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (abs(d) > 1e-7) TR.push({ t, a, b, c, d, x0: min(a[0], b[0], c[0]), x1: max(a[0], b[0], c[0]), y0: min(a[1], b[1], c[1]), y1: max(a[1], b[1], c[1]) }); }
  const ray = (x, y) => { let z = -1e9, R = null; for (const q of TR) { if (x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1) continue; const w1 = ((x - q.a[0]) * (q.c[1] - q.a[1]) - (y - q.a[1]) * (q.c[0] - q.a[0])) / q.d, w2 = ((q.b[0] - q.a[0]) * (y - q.a[1]) - (q.b[1] - q.a[1]) * (x - q.a[0])) / q.d; if (w1 < -1e-5 || w2 < -1e-5 || w1 + w2 > 1.00001) continue; const w0 = 1 - w1 - w2, h = q.a[2] * w0 + q.b[2] * w1 + q.c[2] * w2; if (h > z) { z = h; R = [[x, y, h], nrm(add(add(NV(q.t[0]).map((v) => v * w0), NV(q.t[1]), w1), NV(q.t[2]), w2))]; } } return R; };
  const onF = (x, y) => { for (let i = 0; i < 30; i++) { const r = ray(x * (1 - 0.03 * i), y); if (r) return r; } return [[x, y, 9], [0, 0, 1]]; };
  const line = (Q, r, s) => { const c = curve(Q), n = Q.length * 5, L = Array.from({ length: n + 1 }, (_, i) => { const [x, y] = c(i / n), [p, m] = onF(x * s, y); return add(p, m, r * 0.75); }), l = curve(L); tube(l, (t) => r * (0.35 + 0.65 * sin(PI * cl(t, 0.02, 0.98)) ** 0.6), 3, n); };   // 贴在脸上的细金线：两头尖、中间鼓

  k.on('頭', () => {
    // ───── 金线花窗纹，线头一颗小金珠 ─────
    k.lit(0, () => { const v0 = M.K.length / 2; use('petal', T17(12.9)); for (const s of [1, -1]) for (const [r, ...Q] of WEB) { line(Q, r, s); const e = Q[Q.length - 1]; if (e[0] > 0.05) { const [p, n] = onF(e[0] * s, e[1]); ball(add(p, n, 0.04), r * 1.9, 4, 3); } } for (let v = v0; v < M.K.length / 2; v++) { M.U[v * 2] = 0.05; M.U[v * 2 + 1] = 0.05; } });   // 金色、会跟着光眼一起亮
    // ───── 额头的光眼：竖着的杏仁形；两弯金月牙往两边打开 ─────
    const [gy, H] = GEM, [c0, n0] = onF(0, gy), n = nrm([0, n0[1] * 0.8, n0[2]]), X = [1, 0, 0], Y = nrm(crs(n, X)), at = (x, y, z) => add(add(add(c0, X, x), Y, y), n, z), W = H * 0.46, w9 = (t) => W * sin(PI * cl(t, 0.001, 0.999)) ** 1.25, lens = (f, g, z, nu, nv) => surf((u, v) => { const q = 2 * u - 1, y = (2 * v - 1) * H * g; return at(q * max(0.004, w9(v)) * f, y, z + 0.16 * H * (1 - q * q) * sin(PI * v)); }, nu, nv, null, n);
    k.lit(0, () => { tone(() => { use('petal', 128); lens(1.0, 1.0, 0.05, 6, 9); }, (p) => { const d = sub(p, c0), q = hypot(d[0] / W, dot(d, Y) / H); return mix(12.2, 14.4, ss(0.25, 0.95, q)); }); use('glow', 128); lens(0.50, 0.72, 0.095, 4, 8); use('glow', 200); lens(0.17, 0.52, 0.145, 3, 8); });
    use('gold', 240); for (const s of [1, -1]) { tube((t) => at(s * w9(t) * 1.06, (2 * t - 1) * H * 1.04, 0.06), (t) => 0.024 + 0.026 * sin(PI * t), 3, 11, n);
      for (const [d, a, r] of [[0.30, 0.80, 0.055], [0.56, 0.52, 0.036]]) tube((t) => { const b = mix(-a, a, t) * 1.5; return at(s * (W * 0.55 + d * H * cos(b) * 1.15), sin(b) * H * 0.92, 0.05 - 0.10 * d * d * H); }, (t) => r * sin(PI * cl(t, 0.02, 0.98)) ** 0.9 + 0.006, 3, 9, n); }

    // ───── 脸两侧三片尖拱彩窗：从眼睛后面长出来，不挡眼睛；金框、中间一根细柱、顶上一片花窗 ─────
    for (const s of [1, -1]) for (const [i, [O, d, l, w, g]] of [[[4.00, 11.75, 5.6], [0.72, 0.72, -0.30], 4.6, 0.80, 0.50], [[4.45, 10.20, 5.7], [1, 0.34, -0.32], 4.2, 0.74, 0.98], [[4.30, 8.65, 5.7], [1, 0.0, -0.32], 3.4, 0.62, 0.02]].entries()) { const D = nrm([d[0] * s, d[1], d[2]]), m = nrm([0.12 * s, 0.10, 1]), S = nrm(crs(D, m)), N = crs(S, D), up = S[1] > 0 ? 1 : -1, O2 = [O[0] * s, O[1], O[2]], bend = (p, v) => add(add(p, S, up * 0.18 * l * v * v), N, -0.08 * l * v * v);
      const half = (v) => w * (v < 0.55 ? mix(0.42, 1, ss(0, 0.55, v)) : max(0.004, (1 - ((v - 0.55) / 0.45) ** 1.7))), pt = (e, v, z = 0) => bend(add(add(add(O2, D, 0.45 + l * v), S, e * half(v)), N, z + 0.10 * w * (1 - e * e)), v);
      k.sway((x, y, z) => 0.07 * cl((hypot(x - O2[0], y - O2[1], z - O2[2]) - 0.5) / l), () => { k.lit(0, () => { for (const e of [-1, 1]) glass(() => surf((u, v) => pt(e * mix(0.04, 0.96, u), mix(0.01, 0.66, v)), 2, 4, null, N), g, i * 4 + e + 2); glass(() => surf((u, v) => pt(2 * u - 1, mix(0.68, 0.985, v)), 3, 5, null, N), [0.02, 0.50, 0.98][i], i * 4 + 9); });
        use('gold', 236); for (const e of [-1, 1]) tube((v) => pt(e, v), (v) => 0.070 * (1 - 0.45 * v), 3, 8, N); tube((v) => pt(0, 0.67 * v, 0.02), () => 0.035, 3, 3, N); tube((v) => pt(2 * v - 1, 0.67 + 0.05 * (1 - (2 * v - 1) ** 2), 0.02), () => 0.036, 3, 3, N); tube((v) => pt(2 * v - 1, 0), () => 0.050, 3, 1, N); tube((v) => bend(add(O2, D, mix(-0.4, 0.46, v)), 0), (v) => mix(0.10, 0.055, v), 3, 1, N); ball(pt(0, 1.0, 0), 0.10, 5, 3); }); }
  });

  // ───── 大颚的边缘镶一条细彩玻璃（找出那一片的边，往外长一点点）─────
  for (const nm of ['玉颚左', '玉颚右']) { const J = F.filter((s) => s.bone === nm && /petal|skin|shell/.test(s.kind) && s.n > 40); if (J.length) k.on(nm, () => k.lit(0, () => { for (const [si, s] of J.entries()) { const key = (v) => V(v).map((q) => Math.round(q * 200)).join(), id = new Map(), W = (v) => { const q = key(v); if (!id.has(q)) id.set(q, v); return id.get(q); }, ed = new Map(); for (let q = 0; q < s.ix.length; q += 3) { const t = [W(s.ix[q]), W(s.ix[q + 1]), W(s.ix[q + 2])]; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], c = t[(j + 2) % 3]; if (a === b) continue; const e = min(a, b) + '_' + max(a, b); if (ed.has(e)) ed.set(e, null); else ed.set(e, [a, b, c]); } }
    const out = new Map(); for (const e of ed.values()) if (e) { const [a, b, c] = e, d = nrm(sub(V(b), V(a))), z = sub(V(c), V(a)), n = nrm(sub(add([0, 0, 0], d, dot(z, d)), z)); for (const v of [a, b]) out.set(v, add(out.get(v) || [0, 0, 0], n)); }
    const P = [], N = [], U = [], I = [], w = 0.035; for (const e of ed.values()) if (e) { const b0 = P.length / 3; for (const v of [e[0], e[1]]) { const p = V(v), n = NV(v), q = nrm(out.get(v)), g = cl((p[1] - 6.7) / 2.1); for (const x of [-0.10, w]) { P.push(...add(add(p, q, x), n, 0.035)); N.push(...n); U.push(mix(0.98, 0.50, g) * 24, 40.5 + si * 3); } } I.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2); }
    if (I.length) { const v0 = M.K.length / 2; use('pane', 128); M.raw(P, N, U, I); for (let q = v0; q < M.K.length / 2; q++) M.K[q * 2] = 215; } } })); }

  // ───── 两支长触角：月白 → 金，一路几颗小金节，尖端垂一小片彩玻璃叶 ─────
  for (const s of [1, -1]) k.on(s > 0 ? '左鬚0' : '右鬚0', () => { const C = curve([[0.46, 11.40, 9.0], [0.95, 12.9, 10.1], [2.5, 14.2, 10.7], [4.7, 14.7, 10.6], [6.9, 14.1, 10.0], [8.4, 12.9, 9.6]].map((p) => [p[0] * s, p[1], p[2]])), O = C(0); k.sway((x, y, z) => 0.22 * cl(hypot(x - O[0], y - O[1], z - O[2]) / 9) ** 2, () => { tone(() => { use('petal', 128); tube(C, (t) => 0.125 * (1 - t) ** 0.8 + 0.028, 4, 16); }, (p) => mix(11, 13, ss(2, 6.5, abs(p[0])))); use('gold', 238); for (const t of [0.12, 0.26, 0.40, 0.54, 0.68, 0.82]) ball(C(t), 0.125 * (1 - t) ** 0.8 + 0.062, 4, 3, 0.8);
    const e = C(1); ball(e, 0.085, 6, 4); tube((t) => add(e, [0, -0.45 * t, 0]), () => 0.022, 3, 1, [1, 0, 0]); const T0 = add(e, [0, -0.42, 0]), L = 1.55, f = (q, v) => { const w = 0.40 * max(0.008, sin(PI * v ** 0.65)) ** 0.9; return [T0[0] + q * w, T0[1] - L * v, T0[2] + 0.12 * w * (1 - q * q) + 0.10 * v * v]; }; k.lit(0, () => glass(() => surf((u, v) => f(2 * u - 1, v), 3, 7, null, [0, 0, 1]), s > 0 ? 0.98 : 0.98, 3)); use('gold', 236); for (const q of [-1, 0, 1]) tube((v) => f(q, 0.01 + 0.97 * v), (v) => (q ? 0.030 : 0.022) * (1 - 0.5 * v), 3, 5, [0, 0, 1]); }); });
}
