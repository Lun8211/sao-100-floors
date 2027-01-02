// pzfly.js — 第 61 层 转移门广场「蜻蜓柱」（2026-12-29；这一层外号昆虫之地，王是一只大蜻蜓）
//   两样东西，都跟方尖碑同一批石头一起画，全部是同一种金：
//     fly   尖顶上停着一只金蜻蜓：头朝外面那个角，翅膀平平张开、往上扬十来度；翅脉是亮金线，翅格是薄薄的旧金箔
//     vine0～3  绕着尖碑往上长的金藤：脚下粗、越上越细，主藤和一根细藤反方向绕、交叉的地方细的跨在上面；大小不一的叶子、几颗花苞、尾巴一个小卷。四根柱子四种长法
//   藤怎么贴着柱子：每个高度算柱子真正的断面（方的、四角磨掉、嵌板的金框还凸出来一点），再往外让出藤的半径
//   料子（pzstone.js「蜻蜓柱」那一段）：225 金箔翅膀（贴图 pz_fly.webp：横三栏＝每一格的深浅、离翅脉多远、翅脉占几成；每栏左半前翅、右半后翅；直的＝翅根到翅尖）、228 刻了花纹的身子、229 金藤
//   座标跟 pzmon.js 的 ob 一样：原尺寸、离石台底几米；摆的时候整座放大
import { mix } from './pzkit.js';

const { PI, sin, cos, abs, min, max, hypot, sqrt, exp } = Math, TAU = PI * 2, sst = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => a.map((q, i) => q + b[i] * k), nm = (a) => { const l = hypot(...a) || 1; return a.map((q) => q / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const FLYTEX = { w: 1632, col: 512, step: 560, sd: 0.012, len: 0.47 };      // 贴图多宽、一栏多宽、隔几点到下一栏、离翅脉最远存到翅长的几成、前翅多长
// 两种翅膀的外形（长当作 1）：前缘在哪、多宽、从哪里开始收成翅尖；跟画贴图的 tp_fly.py 同一组数字，改了要一起改
const WING = [
  { W: 0.34, e0: 0.74, m: 0.40, le: (s) => -0.10 * sin(PI * s ** 0.9) - 0.01225 * exp(-(((s - 0.5) / 0.05) ** 2)), wd: (s) => 0.16 + 0.84 * sst(-0.05, 0.55, s) },
  { W: 0.41, e0: 0.70, m: 0.38, le: (s) => -0.07 * sin(PI * s ** 0.9), wd: (s) => (0.24 + 0.76 * sst(-0.08, 0.36, s)) * (1 - 0.22 * sst(0.45, 1, s)) }];
const edge = (K, s) => { const a = K.le(s) * K.W, w = K.wd(s) * K.W, e = min(1, max(0, (s - K.e0) / (1 - K.e0))), c = sqrt(max(0, 1 - e ** 2.3)), m = a + K.m * w; return [m - (m - a) * c, m + (a + w - m) * c]; };
const SS = (v) => 0.003 + 0.994 * (1 - (1 - v) ** 1.6);                           // 沿着翅膀分点：靠翅尖密一点，尖才会圆

// ───────── 藤走的路 ─────────
const HW = [[-0.10, 0.486], [0.10, 0.476], [0.14, 0.456], [0.64, 0.456], [0.70, 0.480], [0.77, 0.478], [0.84, 0.420], [0.98, 0.442], [1.12, 0.424], [1.262, 0.409], [1.326, 0.393], [1.390, 0.401], [1.454, 0.385], [1.518, 0.393], [1.582, 0.377], [1.646, 0.385], [1.73, 0.340], [1.79, 0.326], [1.86, 0.285], [3.40, 0.2085], [3.435, 0.222], [3.472, 0.222], [3.84, 0.014]];   // 每个高度石头最宽到哪（半宽）；叠环之间让藤稍微陷进去一点
const hw = (y) => { let k = 1; while (k < HW.length - 1 && HW[k][0] < y) k++; return mix(HW[k - 1][1], HW[k][1], min(1, max(0, (y - HW[k - 1][0]) / (HW[k][0] - HW[k - 1][0])))); };
const cut = (y) => (y < 0.8 ? 0.018 : y < 1.2 ? 0.060 : y < 1.76 ? 0.044 : min(0.030, hw(y) * 0.4));   // 四个角磨掉多少
const rho = (a, y) => {                                                            // 从柱子中心往 a 的方向，石头表面离中心几米
  const w = hw(y), c = cut(y), p = min(1, max(0, (y - 1.88) / 0.05)) * min(1, max(0, (3.355 - y) / 0.05)) * 0.022; let t = ((a % (PI / 2)) + PI / 2) % (PI / 2); if (t > PI / 4) t = PI / 2 - t; const s = sin(t), k = cos(t), cx = w - c;   // t＝离这一面正中间几弧度；p＝嵌板和金框凸出来多少（藤压在框上、贴着嵌板）
  const line = (x0, z0, x1, z1) => { const nx = z0 - z1, nz = x1 - x0; return (nx * x0 + nz * z0) / (nx * s + nz * k); }, corner = line(cx, w, w, cx);
  if (p < 0.001) return min(corner, w / k); return s / k * (w + p) < 0.170 ? (w + p) / k : min(corner, line(0.170, w + p, cx, w));
};
const smoothR = (a, y) => { let r = 0, n = 0; for (let i = -3; i <= 3; i++) for (const [d, k] of [[-0.035, 1], [0, 2], [0.035, 1]]) { const g = (4 - abs(i)) * k; r += g * rho(a + i * 0.075, y + d); n += g; } return max(r / n, rho(a, y) - 0.004); };
const out = (a, y) => { const e = 0.10, p = [cos(a - e) * smoothR(a - e, y), sin(a - e) * smoothR(a - e, y)], q = [cos(a + e) * smoothR(a + e, y), sin(a + e) * smoothR(a + e, y)]; return nm([q[1] - p[1], 0, -(q[0] - p[0])]); };
// 一根藤：ang(v)＝转到哪、hgt(v)＝多高、R(v)＝粗、over＝从哪一根藤上面跨过去；先密密地算好、把转角揉圆，再照走了多远重新分点，每一段一样长
const path = (ang, hgt, R, over = null) => {
  const n = 700, m = over ? 16 : 9, Q = [], P = [], L = [0]; for (let i = 0; i <= n; i++) { const v = i / n; Q.push(smoothR(ang(v), hgt(v)) + R(v) * 0.80); }
  if (over) for (let i = 0; i <= n; i++) { const v = i / n, a = ang(v), y = hgt(v), p = [cos(a) * Q[i], y, sin(a) * Q[i]]; let d = 9, r = 0; for (let j = 0; j <= 300; j++) { const o = over(j / 300), e = hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); if (e < d) { d = e; r = over.R(j / 300); } } Q[i] += (r + R(v)) * 0.95 * (1 - sst(0.01, 0.20, d)) * sst(0.02, 0.10, v); }
  for (let i = 0; i <= n; i++) { let q = 0, w = 0; for (let j = -m; j <= m; j++) { const g = m + 1 - abs(j); q += g * Q[min(n, max(0, i + j))]; w += g; } const a = ang(i / n), r = q / w; P.push([cos(a) * r, hgt(i / n), sin(a) * r]); if (i) L.push(L[i - 1] + hypot(...P[i].map((x, j) => x - P[i - 1][j]))); }
  const find = (v) => { const s = min(1, max(0, v)) * L[n]; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } return [a, (s - L[a]) / (L[b] - L[a] || 1)]; };
  const at = (v) => { const [a, k] = find(v); return P[a].map((x, j) => mix(x, P[a + 1][j], k)); }; at.a = (v) => { const [a, k] = find(v); return ang((a + k) / n); }; at.R = R; return at;
};
// 四根柱子的藤各长各的：g＝往左还是往右绕、w＝脚的位置挪多少、T＝主藤绕几圈、T2＝细藤反方向绕几圈、f＝松紧从哪里开始、h＝细藤爬多高、bud＝花苞长在哪、sd＝叶子大小方向的种子
const GROW = [{ g: -1, w: 0.10, T: 1.42, T2: 1.24, f: 2.1, h: 2.88, bud: [0.30, 0.55, 0.88], sd: 2 }, { g: 1, w: 0, T: 1.62, T2: 1.12, f: 3.5, h: 2.72, bud: [0.36, 0.60, 0.84], sd: 1 }, { g: -1, w: -0.12, T: 1.60, T2: 0.98, f: 0.9, h: 2.52, bud: [0.42, 0.66, 0.80], sd: 3 }, { g: 1, w: 0.14, T: 1.36, T2: 1.18, f: 5.2, h: 2.80, bud: [0.33, 0.70, 0.90], sd: 4 }];
export const VINES = GROW.map((_, i) => 'vine' + i);

export function flyKit(M, S, OH) {
  const { surf, share, part } = M, gold = (code, fn) => { S.metal(214, 1.4); S.as(code, fn); };

  // ───────── 金蜻蜓 ─────────  y＝0 是碑尖；自己的座标里 z 是头的方向，再转 45 度朝外面那个角
  const fly = () => part('fly', () => {
    const d = Math.SQRT1_2, i0 = M.P.length / 3, Yb = 0.052, L = FLYTEX.len, ring = (R, g) => (u, v) => { const [, z, r, y] = S.tab(R, v), a = u * TAU, q = g ? r * g(v) : r; return [cos(a) * q, Yb + y + sin(a) * q * 0.92, z]; };
    // 刚砌好的那一片：每个点在横、直各走了几成
    const uv = (a, fn) => { const n = M.P.length / 3; let U = 1e-6, V = 1e-6; for (let q = a; q < n; q++) { U = max(U, M.L[q * 3 + 1]); V = max(V, M.L[q * 3 + 2]); } for (let q = a; q < n; q++) fn(q, M.L[q * 3 + 1] / U, min(1, M.L[q * 3 + 2] / V)); };
    // 料子 228 的 U＝[绕身子几圈（0.25＝背上正中间）, 哪一段＋走到几成]，花纹照这个刻
    const body = (R, nu, nv, seg, g = null) => { const a = M.P.length / 3; S.metal(214, 1.6); surf(ring(R, g), nu, nv, null); uv(a, (q, u, v) => { M.K[q * 2] = 228; M.U[q * 2] = u; M.U[q * 2 + 1] = seg + 0.999 * v; }); };
    body([[0, -0.088, 0.026, 0.000], [0.12, -0.125, 0.030, 0], [0.30, -0.240, 0.022, 0.008], [0.55, -0.390, 0.020, 0.022], [0.80, -0.515, 0.026, 0.038], [0.94, -0.575, 0.021, 0.047], [1, -0.602, 0.005, 0.051]], 8, 28, 0, (v) => 1 - 0.28 * abs(sin(v * PI * 7)) ** 9);
    body([[0, 0.112, 0.014, 0.009], [0.14, 0.094, 0.044, 0.009], [0.45, 0.020, 0.057, 0.009], [0.78, -0.062, 0.050, 0.003], [1, -0.098, 0.020, 0]], 10, 9, 1); body([[0, 0.182, 0.004, 0.010], [0.3, 0.172, 0.033, 0.010], [0.7, 0.134, 0.038, 0.010], [1, 0.106, 0.012, 0.010]], 8, 5, 2);
    S.metal(224, 1.4); for (const g of [1, -1]) {
      share('fEye', () => surf((u, v) => { const a = u * TAU, b = (v - 0.5) * PI; return [g * 0.026 + cos(a) * cos(b) * 0.022, Yb + 0.018 + sin(b) * 0.023, 0.150 + sin(a) * cos(b) * 0.028]; }, 8, 5, [g * 0.026, Yb + 0.018, 0.150])); S.tube((v) => [g * (0.008 + 0.020 * v), Yb + 0.051 + 0.010 * v, -0.592 - 0.050 * v], (v) => 0.0068 * (1 - 0.6 * v), 4, 2);
      for (const [z, x2, z2] of [[0.07, 0.095, 0.120], [0.03, 0.112, 0.035], [-0.01, 0.095, -0.060]]) S.tube((v) => { const s = 1 - v; return [g * (0.030 * s * s + 2 * s * v * x2 + v * v * 0.034), (Yb - 0.02) * s * s + 2 * s * v * (Yb + 0.02) + v * v * -0.098, z * s * s + 2 * s * v * z2 + v * v * z * 0.40]; }, 0.0070, 4, 6, 'fLeg' + z);
      // 四片翅膀：平平张开、往上扬十二三度；前缘一根粗金骨、后缘一根细金边，中间是薄薄的金箔（上下两面）
      for (const [i, z, y, an, l] of [[0, 0.050, 0.034, 0.10, L], [1, -0.032, 0.031, -0.22, L * 0.95]]) {
        const A = [cos(an) * g, sin(an)], B = [sin(an) * g, -cos(an)], ox = 0.028 * g, K = WING[i], at = (s, t, h) => [ox + (A[0] * s + B[0] * t) * l, Yb + y + (0.245 * s - 0.050 * s * s - 0.05 * t) * l + h, z + (A[1] * s + B[1] * t) * l];
        for (const f of [1, -1]) { S.metal(214, 1.4); const a = M.P.length / 3; share('fW' + i + f, () => surf((u, v) => { const s = SS(v), [p, q] = edge(K, s); return at(s, mix(p, q, u), f * 0.0024); }, 4, 11, null, [0, f, 0])); uv(a, (q, u, v) => { const s = SS(v), [p, e] = edge(K, s); M.K[q * 2] = 225; M.U[q * 2] = (i + (mix(p, e, u) + 0.06) / 0.5) / 2; M.U[q * 2 + 1] = s; }); }
        S.metal(214, 1.4); S.tube((v) => { const s = SS(v); return at(s, edge(K, s)[0], 0); }, (v) => 0.0078 * (1 - 0.52 * v), 4, 12, 'fC' + i); S.tube((v) => { const s = SS(v); return at(s, edge(K, s)[1], 0); }, 0.0038, 3, 11, 'fT' + i); S.metal(224, 1.4);
      }
    }
    for (let q = i0; q < M.P.length / 3; q++) for (const T of [M.P, M.N]) { const x = T[q * 3], z = T[q * 3 + 2]; T[q * 3] = (x - z) * d; T[q * 3 + 2] = (x + z) * d; if (T === M.P) T[q * 3 + 1] += OH; }
  });

  // ───────── 缠绕柱子的金藤 ─────────  砌法照比稿时那条铜藤：主藤和细藤从朝外的角脚下长出来，一左一右反方向绕上去、中途交叉，叶子有大有小，尾巴卷起来
  const vines = GROW.map((G, id) => () => part(VINES[id], () => {
    const A0 = PI * 0.75, K = 'v' + id, rnd = (i, k) => { const x = sin(i * 127.1 + k * 311.7 + G.sd * 74.7) * 43758.5453; return x - Math.floor(x); }, win = (v) => sst(0, 0.12, v) * (1 - sst(0.86, 1, v));
    const R1 = (v) => 0.042 * (1 - 0.62 * v), R2 = (v) => 0.027 * (1 - 0.58 * v);
    const p1 = path((v) => A0 + G.g * (-0.55 + G.w + G.T * TAU * v ** 0.92 + 0.20 * win(v) * sin(v * 12.5 + G.f)), (v) => -0.03 + 3.24 * v + 0.055 * win(v) * sin(v * 10.5 + G.f * 1.7), R1);
    const p2 = path((v) => A0 + G.g * (0.75 + G.w - G.T2 * TAU * v ** 0.95 + 0.17 * win(v) * sin(v * 10.0 + G.f * 2.3)), (v) => -0.03 + G.h * v + 0.050 * win(v) * sin(v * 9.0 + G.f), R2, p1);
    gold(229, () => {
      S.tube(p1, (v) => R1(v) * (1 + 0.09 * sin(v * 95) + 0.05 * sin(v * 41 + G.f)), 6, 88); S.tube(p2, (v) => R2(v) * (1 + 0.08 * sin(v * 70 + G.f)) * sqrt(1 - 0.97 * v ** 24), 5, 60);
      // 叶子：叶脉凹下去、两边往下包；大小、朝哪边、翘多高每片不一样
      const leaf = (p, v, g, l, w, i, key) => {
        const O0 = p(v), N = out(p.a(v), O0[1]), T0 = nm(add(p(min(1, v + 0.01)), O0, -1)), B0 = cr(N, T0), t = 0.55 + 0.50 * (rnd(i, 1) - 0.4), T1 = [0, 1, 2].map((j) => T0[j] * t + B0[j] * g * 0.80 + (j === 1 ? -0.10 : 0)), T = nm(add(T1, N, -dot(T1, N))), B = nm(cr(N, T)), O = add(O0, N, 0.004), up = 0.045 + 0.030 * rnd(i, 2), pw = 0.38, q = pw / (1 - pw);
        const wd = (s) => w / 2 * (s ** (0.8 * q) * (1 - s) ** 0.8) / (pw ** (0.8 * q) * (1 - pw) ** 0.8) + 0.0015;
        for (const e of [1, -1]) share(key + e, () => surf((u, r) => { const s = min(0.999, max(0.001, r)), c = u * 2 - 1, W = wd(s), h = up * sin(s * PI * 0.80) + 0.012 * s - 0.22 * c * c * W - 0.10 * W * exp(-((c / 0.22) ** 2)) + e * 0.002; return [0, 1, 2].map((j) => O[j] + T[j] * s * l + B[j] * c * W + N[j] * h); }, 4, 5, null, N.map((x) => x * e)));
      };
      for (let i = 0; i < 13; i++) { const k = 0.72 + 0.46 * rnd(i, 3), v = 0.05 + i * 0.071 + 0.022 * (rnd(i, 4) - 0.5); leaf(p1, v, (i % 2 ? 1 : -1) * (rnd(i, 5) > 0.88 ? -1 : 1), (0.225 - i * 0.0075) * k, (0.118 - i * 0.0038) * k, i, K + 'l' + (i >> 2)); }
      for (let i = 0; i < 7; i++) { const k = 0.74 + 0.42 * rnd(i, 6), v = 0.10 + i * 0.13 + 0.03 * (rnd(i, 7) - 0.5); leaf(p2, v, i % 2 ? -1 : 1, (0.178 - i * 0.008) * k, 0.088 * k, i + 20, K + 'm' + (i >> 2)); }
      // 藤尾巴的小卷：顺着藤走的方向卷起来
      const curl = (p, v, r, w, n, key) => { const O = p(v), N = out(p.a(v), O[1]), B = cr([0, 1, 0], N), g = Math.sign(dot(add(O, p(v - 0.02), -1), B)) || 1; S.tube((s) => { const q = r * (1 - 0.8 * s), a = -PI / 2 + s * TAU * 1.4; return [0, 1, 2].map((j) => O[j] + B[j] * cos(a) * q * g + (j === 1 ? sin(a) * q + r : 0) + N[j] * (0.004 + 0.012 * s)); }, (s) => w * (1 - 0.35 * s) * sqrt(1 - 0.95 * s ** 14), 5, n, key); };
      curl(p1, 1, 0.070, 0.0150, 22, K + 'c1'); curl(p2, 0.985, 0.060, 0.0110, 20, K + 'c2');
      // 小小的金花苞
      for (const v of G.bud) { const O0 = p1(v), N = nm(add(out(p1.a(v), O0[1]), [0, 1, 0], 1.3)), O = add(O0, N, 0.010), e1 = nm(cr([0, 1, 0], N)), e2 = cr(N, e1), l = 0.125 + 0.035 * rnd(v * 50, 8); share(K + 'b', () => surf((u, q) => { const a = u * TAU, r = l * 0.255 * sin(PI * (0.10 + 0.88 * q ** 0.85)) ** 0.8 * (1 + 0.10 * cos(a * 5)); return [0, 1, 2].map((j) => O[j] + (e1[j] * cos(a) + e2[j] * sin(a)) * r + N[j] * l * q); }, 10, 6, add(O, N, l / 2))); }
    });
  }));
  return { fly, vines };
}
