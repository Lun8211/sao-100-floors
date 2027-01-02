// pztp.js — 第 61 层 转移门广场「石台底下的大圆坛」（2026-12-29）：全部真的砌出来、烤过明暗，站在 21 米外看得到高低
//   从外往里：两级圆台阶（石鼻底下一道凹缝，夜里从缝里透光）→ 宽宽的圆台：铜线、两排石板、铭文环（深色石头、描金的字）、十六枚圆章嵌在凹下去的深色石格里、中间放射的石条 → 再高一级的内坛：二十四片雕花的大石瓣从石台底下铺开，像一朵大花托着它
//   主题是「浪」：跟石台左右的卷草、湖上的城同一种涡卷。圆台四个斜角各一座「石墩铜水盆」：雕满卷草的圆石墩托着一只大铜盆，盛着湖水，中间一颗金花苞；正东正西正南正北空着当走道，最高的比人的眼睛低，不会挡住大门和远处的城
//   两件：seg＝一整块扇形（90 度，左右对称，绕着摆四份）；pad＝石台四周那一圈（只有一份，明暗照石台真的影子烤）
//   座标：x 往右、y 离石板几米、z 往外（离中心几米）；尺寸都在 plazaplan.js 的 DAIS。料子的编号在 pzstone.js：184 深色石、188 圆台的石板、190 盆里的水、210～214 浅石雕花、215～219 深石雕花（花纹 pz_tp.webp）、222 透光的缝
import { DAIS } from './plazaplan.js';
import { mix } from './pzkit.js';

const { PI, sin, cos, hypot, atan2, asin } = Math, TAU = PI * 2, W8 = PI / 8, W4 = PI / 4;
const { ra: RA, ha: HA, rb: RB, hb: HB, rc: RC, hc: HC, bowl: BW } = DAIS;
export const jobs = () => [...Array.from({ length: BW.n }, (_, k) => ['seg', 0, 0, (k + 0.5) / BW.n * TAU]), ['pad', 0, 0, 0]];
// 夜里透光的缝：[离中心几米, 多高, 多亮, 朝外 1／朝上 0]（石头材质照这个算光照到哪里；形状在下面）
export const SEAMS = [[RA - 0.05, HA - 0.060, 1, 1], [RB - 0.05, HB - 0.060, 1, 1], [RC - 0.05, HC - 0.056, 0.9, 1], [11.36, HB + 0.006, 0.55, 0], [10.68, HB + 0.006, 0.55, 0]];

export function* build(M, S) {
  const { prof, roll, sweep, plate, face, surf, share, both, P, U, K } = M;
  // 把 fn 里砌的东西整块搬过去：原点 O、三个方向 X Y Z；照镜子的话三角形要翻面
  const lay = (O, X, Y, Z, fn) => {
    const a = P.length / 3, t = M.I.length; fn(); const mul = (A, i, o) => { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2]; for (let k = 0; k < 3; k++) A[i * 3 + k] = o[k] + X[k] * x + Y[k] * y + Z[k] * z; }, no = [0, 0, 0];
    for (let i = a; i < P.length / 3; i++) { mul(P, i, O); mul(M.N, i, no); }
    if (X[0] * (Y[1] * Z[2] - Y[2] * Z[1]) - X[1] * (Y[0] * Z[2] - Y[2] * Z[0]) + X[2] * (Y[0] * Z[1] - Y[1] * Z[0]) < 0) for (let i = t; i < M.I.length; i += 3) { const q = M.I[i + 1]; M.I[i + 1] = M.I[i + 2]; M.I[i + 2] = q; }
  };
  const plan = (fn, y = 0) => lay([0, y, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], fn);           // 平面图：在 (x, 离中心几米, 高) 里砌
  const th = (i) => atan2(P[i * 3], P[i * 3 + 2]), rad = (i) => hypot(P[i * 3], P[i * 3 + 2]);
  const code = (i, c) => { K[i * 2] = c; };
  // 一圈石头：k＝每 45 度排几块；石缝刚好落在扇形的边上，接的地方看不出来
  const ring = (k, sp, fn, c = 0) => { S.joint(128 + sp, () => S.tag(fn, (i) => { U[i * 2] = th(i) / W4 * k * sp / 10; U[i * 2 + 1] = rad(i) + P[i * 3 + 1]; if (c) code(i, c); })); };
  // 一圈雕花：n＝每 45 度重复几次四米；v(半径, 高)＝花纹里的高低 0～1
  const orn = (c, n, v, fn) => S.tag(fn, (i) => { code(i, c); U[i * 2] = th(i) / (PI / 4) * n * 4; U[i * 2 + 1] = v(rad(i), P[i * 3 + 1]); });
  const half = (runs, R) => plan(() => sweep(runs, M.circP(0, 0, R, 12, 0.25, 0.5), 0));   // 半块扇形（45 度）
  const pol = (r, a) => [sin(a) * r, cos(a) * r];

  M.part('seg', () => {
    // ───────── 三级台阶 ─────────  底边一条、凹进去的立面（雕一排卷浪）、一道透光的缝、圆圆的石鼻
    const step = (key, R, y0, y1, kF, kT, inn, dT) => {
      const f0 = y0 + 0.024, f1 = y1 - 0.074;
      S.smooth(128, 1.3); ring(kF, 13, () => both(() => { share(key + 'a', () => half(prof([0, y0 - 0.05], [0, y0 + 0.016], [-0.010, y0 + 0.024], [-0.032, y0 + 0.024]), R)); }));
      S.smooth(130, 2.2); orn(211, Math.round(R * PI / 64 / (f1 - f0)), (r, y) => (y - f0) / (f1 - f0), () => both(() => share(key + 'b', () => half(prof([-0.032, f0], [-0.032, f1]), R))));
      S.smooth(110, 1); both(() => share(key + 'c', () => half(prof([-0.032, f1], [-0.052, f1], [-0.052, f1 + 0.006]), R)));
      S.tag(() => both(() => share(key + 'd', () => half(prof([-0.052, f1 + 0.006], [-0.052, f1 + 0.020]), R))), (i) => code(i, 222));
      S.smooth(134, dT); ring(kT, 15, () => both(() => share(key + 'e', () => half(prof([-0.052, f1 + 0.020], [-0.052, f1 + 0.024], [-0.026, f1 + 0.024], roll(-0.026, y1 - 0.025, 0.025, -0.5, 0.5, 3), [inn - R, y1]), R))));
    };
    step('tA', RA, 0, HA, 8, 7, RB - 0.06, 0.9); step('tB', RB, HA, HB, 8, 7, 12.86, 0.9); step('tC', RC, HB, HC, 5, 4, 7.74, 1.1);

    // ───────── 圆台的面 ─────────  从外往里：铜线、两排错缝的石板、铜线夹一道光、铭文环、铜线夹一道光、凹格和圆章
    const flatR = (r0, r1, y = HB) => half([[[0, y, 0, 1], [r0 - r1, y, 0, 1]]], r1);
    const rail = (key, r, w = 0.034, y = HB) => { S.metal(214, 1); both(() => share(key, () => half([roll(0, y - 0.012, w, 0.89, 0.11, 4).r.slice().reverse()], r))); };
    const slit = (key, r) => { S.metal(214, 1); both(() => { share(key + 'o', () => half([roll(0.032, HB - 0.006, 0.026, 0.92, 0.08, 2).r.slice().reverse()], r)); share(key + 'i', () => half([roll(-0.032, HB - 0.006, 0.026, 0.92, 0.08, 2).r.slice().reverse()], r)); }); S.tag(() => both(() => share(key + 's', () => half([[[0.012, HB + 0.004, 0, 1], [-0.012, HB + 0.004, 0, 1]]], r))), (i) => code(i, 222)); };
    rail('rA', 12.80); S.smooth(128, 0.8); ring(8, 13, () => both(() => half(prof([0, HB], [-0.750, HB], [-0.760, HB - 0.010]), 12.86)), 188); ring(7, 14, () => both(() => half(prof([0, HB - 0.010], [-0.010, HB], [-0.74, HB]), 12.10)), 188);   // 两排中间一道磨了角的圈缝
    slit('rB', 11.36);
    { const r1 = 11.36, r0 = 10.68; S.smooth(128, 1); orn(215, 2, (r) => (r1 - 0.045 - r) / (r1 - r0 - 0.09), () => both(() => flatR(r0, r1))); }
    slit('rC', 10.68);

    // 十六枚圆章：每 22.5 度一格。边框跟圆台一样高，格子里的深色石头凹下去 4 公分，圆章从里面微微鼓起来；格和格中间是放射的石条
    const q0 = 8.70, q1 = 10.40, rb = 0.27, SK = -0.040, arc = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => pol(r, mix(a0, a1, i / n))), sect = (a, b, e) => [...arc(a, e, e + W8, 6), ...arc(b, e + W8, e, 6)], hole = (o, e) => { const a = q0 + o, b = q1 - o, f = (r) => asin((rb + o) / r); return [...arc(a, e + f(a), e + W8 - f(a), 5), ...arc(b, e + W8 - f(b), e + f(b), 5)]; };
    for (const e0 of [0, W8]) { const mr = 9.55, MD = 1.62, em = e0 + W8 / 2, mc = pol(mr, em), rx = [cos(em), -sin(em)], up = [-sin(em), -cos(em)];   // 圆章：离中心几米、整枚多大、中心、它的右边和上边（字和花都朝着站在外面往里看的人）
    S.smooth(130, 0.9); for (const e0 of [0, W8]) ring(6, 14, () => both(() => plan(() => plate(sect(8.26, 10.68, e0), HB, [hole(0, e0)]))), 188);
    S.smooth(124, 1.4); both(() => plan(() => { const A = hole(0, e0), B = hole(0.014, e0), n = A.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = A[i], b = A[j], c = B[j], d = B[i], m = [(a[0] + b[0]) / 2 - mc[0], (a[1] + b[1]) / 2 - mc[1]]; face([...a, HB], [...b, HB], [...c, HB + SK], [...d, HB + SK], [-m[0], -m[1], 0.6]); } }));
    S.smooth(128, 1); S.tag(() => both(() => plan(() => plate(hole(0.014, e0), HB + SK))), (i) => { code(i, 184); U[i * 2] = P[i * 3]; U[i * 2 + 1] = P[i * 3 + 2]; });
    both((sg) => {
      const at = (x, y, h) => [mc[0] + rx[0] * x + up[0] * y, HB + h, mc[1] + rx[1] * x + up[1] * y];
      // 圆章外圈：铜圈、浅石的边；面微微鼓起来（真的弧面，光扫过去才有轻重）
      S.metal(214, 1); share('mdR', () => surf((u, v) => { const a = u * TAU, b = (0.06 + 0.88 * v) * PI, r = MD / 2 + 0.030 + cos(b) * 0.034; return at(cos(a) * r, sin(a) * r, SK - 0.006 + sin(b) * 0.038); }, 32, 2, null, [0, 1, 0]));
      S.smooth(130, 1.6); share('mdE', () => surf((u, v) => { const a = u * TAU, r = MD / 2 - v * 0.012; return at(cos(a) * r, sin(a) * r, mix(SK, 0.004, v)); }, 32, 1, [mc[0], HB - 0.2, mc[1]]));
      S.smooth(132, 2); S.tag(() => share('mdF', () => surf((u, v) => { const a = u * TAU, r = (MD / 2 - 0.012) * (1 - v); return at(cos(a) * r, sin(a) * r, 0.004 + 0.034 * (1 - (1 - v) ** 2)); }, 32, 2, null, [0, 1, 0])), (i) => { const x = P[i * 3] * sg - mc[0], z = P[i * 3 + 2] - mc[1]; code(i, 212); U[i * 2] = ((sg > 0) === (e0 === 0) ? 0.5 : 1.5) + (x * rx[0] + z * rx[1]) * sg / MD; U[i * 2 + 1] = 0.5 + (x * up[0] + z * up[1]) / MD; });
      // 圆章左右各一颗铜的四棱钉
      S.metal(212, 1); for (const s of [1, -1]) share('mdS', () => { const c = pol(mr + 0.02, em + s * 1.235 / mr), a = atan2(c[0], c[1]), X = [cos(a), -sin(a)], Y = [sin(a), cos(a)], q = (x, y, h) => [c[0] + X[0] * x + Y[0] * y, HB + SK + h, c[1] + X[1] * x + Y[1] * y], T = q(0, 0, 0.046), E = [q(0.135, 0, 0), q(0, 0.40, 0), q(-0.135, 0, 0), q(0, -0.40, 0)]; for (let i = 0; i < 4; i++) face(E[i], E[(i + 1) % 4], T, T, [0, 1, 0]); });
      // 放射的石条：格子中间的边框上一道有棱的长石芒（两头尖、中间一条脊）
      S.smooth(136, 1.2); for (const [e, s] of [[e0, 1], [e0 + W8, -1]]) share('ry', () => { const r0 = q0 - 0.16, r1 = q1 + 0.10, rm = mix(r0, r1, 0.40), A = (r, x, h) => { const p = pol(r, e), n = [cos(e) * s, -sin(e) * s]; return [p[0] + n[0] * x, HB + h, p[1] + n[1] * x]; }; face(A(r0, 0, 0.002), A(rm, 0.125, 0.002), A(rm, 0, 0.034), A(rm, 0, 0.034), [0, 1, 0]); face(A(rm, 0.125, 0.002), A(r1, 0, 0.002), A(rm, 0, 0.034), A(rm, 0, 0.034), [0, 1, 0]); });
    }); }
    rail('rD', 7.70, 0.040, HC);

    // ───────── 石墩铜水盆 ─────────  从下往上：圆底座、一圈圆鼓的石环、雕满卷草的石墩、叶子压顶；铜的细腰、一瓣瓣鼓出来的铜盆、珠边盆口；盆里盛着湖水，中间一颗金花苞，水边一圈细缝夜里透光
    const cz = BW.r, y0 = HB, turnR = (T, nu, nv, key) => share(key, () => surf((u, v) => { const [, q, y] = S.tab(T, v), a = u * TAU; return [cos(a) * q, y0 + y, cz + sin(a) * q]; }, nu, nv, null)), hoop = (L, nu, key, face3) => share(key, () => lay([0, 0, cz], [1, 0, 0], [0, 0, 1], [0, 1, 0], () => sweep(face3 || prof(...L.map((q) => (q.r ? { r: q.r.map(([o, z, a, b]) => [o, z + y0, a, b]) } : [q[0], q[1] + y0]))), M.circP(0, 0, 0.0001, nu, 0, 2), 0)));   // hoop：断面 [离轴几米, 多高] 绕一圈
    const fix = (R, fn) => S.tag(fn, (i) => { const a = atan2(P[i * 3 + 2] - cz, P[i * 3]); U[i * 2] = a * R; });   // 石纹照真的一圈长度走
    S.smooth(128, 1.6); fix(0.6, () => hoop([[0.640, -0.03], [0.640, 0.075], roll(0.622, 0.082, 0.018, 0, 0.5, 2), [0.560, 0.100], roll(0.530, 0.138, 0.038, -0.5, 0.5, 4), [0.490, 0.176], [0.440, 0.215]], 28, 'bwA'));
    S.smooth(130, 2.6); S.tag(() => hoop(null, 28, 'bwB', [[[0.440, y0 + 0.215, 1, 0], [0.440, y0 + 0.555, 1, 0]]]), (i) => { code(i, 204); U[i * 2] = -M.L[i * 3 + 1] / (0.0001 * TAU) * 4; U[i * 2 + 1] = (P[i * 3 + 1] - y0 - 0.215) / 0.340; });
    S.smooth(130, 2); fix(0.6, () => hoop([[0.440, 0.555], [0.455, 0.578], roll(0.470, 0.602, 0.022, -0.4, 0.5, 2), [0.525, 0.638], [0.525, 0.668], [0.505, 0.680], [0.200, 0.688]], 28, 'bwC'));
    S.metal(214, 1.6); hoop([[0.470, 0.194], [0.470, 0.206], [0.440, 0.214]], 28, 'bwD'); turnR([[0, 0.250, 0.684], [0.15, 0.245, 0.700], [0.35, 0.165, 0.722], [0.60, 0.130, 0.758], [0.80, 0.165, 0.790], [1, 0.215, 0.800]], 16, 6, 'bwE');
    { const T = [[0, 0.190, 0.796], [0.25, 0.400, 0.822], [0.50, 0.535, 0.880], [0.75, 0.605, 0.950], [1, 0.622, 1.010]], m = 20, X = [0, 0.14, 0.5, 0.86]; share('bwF', () => surf((u, v) => { const f = u * m, i = Math.floor(f), g = (f - i) * 4, j = Math.min(3, Math.floor(g)), p = mix(X[j], j < 3 ? X[j + 1] : 1, g - j), [, q, y] = S.tab(T, v), a = (i + p) / m * TAU, k = q * (1 - 0.075 * (1 - Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2))) * Math.min(1, v * 6 + 0.2)); return [cos(a) * k, y0 + y, cz + sin(a) * k]; }, m * 4, 4, null)); }   // 盆身：二十瓣
    hoop([[0.622, 1.008], roll(0.622, 1.024, 0.016, -0.5, 0.5, 2), [0.618, 1.046], [0.650, 1.074], roll(BW.R - 0.022, 1.098, 0.022, -0.5, 1, 4), [0.618, 1.058]], 36, 'bwG');
    S.metal(214, 1); hoop([[0.618, 1.046], [0.612, 1.030]], 36, 'bwH'); S.tag(() => hoop(null, 36, 'bwI', [[[0.618, y0 + 1.058, -1, 0], [0.618, y0 + 1.046, -1, 0]]]), (i) => code(i, 222));
    S.smooth(128, 1); S.tag(() => share('bwJ', () => surf((u, v) => { const a = u * TAU, q = 0.616 * (1 - v); return [cos(a) * q, y0 + 1.032, cz + sin(a) * q]; }, 36, 1, null, [0, 1, 0])), (i) => { code(i, 190); U[i * 2] = P[i * 3]; U[i * 2 + 1] = P[i * 3 + 2]; });
    S.metal(230, 2); share('bwK', () => surf((u, v) => { const m = 8, f = u * m, p = f - Math.floor(f), [, q, y] = S.tab([[0, 0.130, 1.020], [0.16, 0.172, 1.062], [0.34, 0.168, 1.130], [0.54, 0.110, 1.215], [0.72, 0.046, 1.282], [0.86, 0.034, 1.312], [1, 0.002, 1.362]], v), a = u * TAU, k = q * (1 - 0.13 * (1 - Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2)))); return [cos(a) * k, y0 + y, cz + sin(a) * k]; }, 32, 8, null));
  }); yield;

  // ───────── 内坛：石台四周 ─────────  深色石头打底，二十四片鼓起来的石瓣从石台底下往外铺开，瓣尖之间各一颗金珠
  M.part('pad', () => {
    const cir = (r0, r1) => plan(() => sweep([[[0, HC, 0, 1], [r0 - r1, HC, 0, 1]]], M.circP(0, 0, r1, 48, 0, 2), 0));
    S.smooth(128, 0.5); for (const [a, b, k] of [[5.60, 7.74, 24], [3.40, 5.60, 24]]) { const sp = TAU * b / k; S.joint(128 + 12, () => S.tag(() => cir(a, b), (i) => { code(i, 184); U[i * 2] = (U[i * 2] - 3.7) / sp * 1.2 + 0.6; U[i * 2 + 1] = rad(i); if (rad(i) > 7.73) { P[i * 3] *= 1.0025; P[i * 3 + 1] -= 0.002; P[i * 3 + 2] *= 1.0025; } })); }   // 最外一圈多伸 2 公分，藏在铜线底下，不会露缝
    const m = 24, r0 = 3.25, r1 = 7.505, tk = Math.tan(PI / m) * 0.96, rc = 6.545, wc = rc * tk, X = [-1, -0.965, -0.62, 0, 0.62, 0.965, 1], Z = [0, 0.62, 0.90, 1, 0.90, 0.62, 0], PS = 1.785;   // 一片石瓣的断面：边上立起来、中间微微拱；上面的叶脉、卷草、珠边是雕花图（PS＝放大几倍，跟 tp_tex.py 的 petals 同一组数字）
    for (let k = 0; k < m; k++) {
      const a = k / m * TAU, d = pol(1, a), n = [cos(a), -sin(a)]; S.smooth(k % 2 ? 126 : 134, 0.75);
      S.tag(() => surf((u, v) => { const f = u * 6, i = Math.min(5, Math.floor(f)), q = mix(X[i], X[i + 1], f - i), b = Math.max(0, (v - 0.125) / 0.875) * PI / 2, q1 = v < 0.125 ? mix(r0, rc, v / 0.125) : rc + sin(b) * (r1 - rc), hw = v < 0.125 ? q1 * tk : Math.max(0.004, cos(b)) * wc, up = 0.014 + 0.050 * Math.min(1, Math.max(0, (q1 - 3.9) / 2.0)), z = mix(Z[i], Z[i + 1], f - i), h = up * z * (v < 0.125 ? 1 : Math.min(1, cos(b) * 4)); return [d[0] * q1 + n[0] * q * hw, HC + 0.002 + h, d[1] * q1 + n[1] * q * hw]; }, 6, 11, null, [0, 1, 0]), (i) => { const x = P[i * 3], z = P[i * 3 + 2]; code(i, 213); U[i * 2] = (k % 2 ? 2 : 0) + (x * d[0] + z * d[1] - 3.95) / PS; U[i * 2 + 1] = Math.abs(x * n[0] + z * n[1]) / PS / 0.46875; });
      S.metal(230, 1); const c = pol(7.42, a + PI / m); share('pdB', () => surf((u, v) => { const g = u * TAU, b = v * PI / 2; return [c[0] + cos(g) * cos(b) * 0.062, HC - 0.004 + sin(b) * 0.040, c[1] + sin(g) * cos(b) * 0.062]; }, 8, 2, null, [0, 1, 0]));
    }
  }); yield;
}
