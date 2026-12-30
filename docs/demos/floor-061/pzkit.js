// pzkit.js — 第 61 层 转移门广场「石匠共用的小工具」（2026-12-28 整座重做；底下用的还是 labmason.js 那一套石匠工具，跟迷宮島同一种做法）
//   每一样东西先在自己的座标里砌：x 往右、y 离石板面几米、z 朝着站在广场中间的人；再用 jobs 摆到各处：[件, x, z, 转几弧度, 抬高, 放大]
//   料子：brick 砖墙（偏红褐的砂岩，有砖缝）、smooth 雕过的浅色石头（没有砖缝；要一道道石缝就包一层 joint）、metal 铜、rough 粗凿的大石、dark 凹进去看不清的、orn 雕花带（花纹是事先算好的一条图）
import { B0, dice, mason } from './labmason.js';
import { PZ } from './plazaplan.js';

const { PI, sin, cos, abs, min, max, hypot, round, floor } = Math, TAU = PI * 2;
export const mix = (a, b, t) => a + (b - a) * t, LMW = 2048, LMH = 2048;                                        // 烤好的明暗那张图多大
export const ORN = { niche: 0, bead: 1, leaf: 2, dentil: 3, vine: 4, text: 5, panel: 6 };                       // 雕花带的编号
// 雕花图 pz_o.webp（2048 × 2048，横的一整条＝4 米）：每一条 [从第几行点、到第几行点, 照原尺寸做是几米高]。niche 一排小拱（0.5 米一个）、bead 珠串、leaf 一片片叶子的线脚、dentil 齿饰、vine 卷草、text 碑文（整块不重复）、panel 方座正面的圆章（1 米一个）
export const ORNMAP = [[0, 256, 0.5], [264, 328, 0.125], [336, 464, 0.25], [472, 568, 0.1875], [576, 832, 0.5], [840, 1480, 1.25], [1488, 2000, 1.0]];
export { B0, dice, mason };

export function tools(M) {
  const { use, surf, loft, share, P, K, U } = M, J = [];
  const S = {
    J, brick: (t = 128, d = 1) => use('stone', t, d), smooth: (t = 128, d = 1) => use('glass', t, d), metal: (t = 128, d = 1) => use('iron', t, d), rough: (t = 128, d = 1) => use('rough', t, d), dark: (t = 128, d = 1) => use('dark', t, d),   // t＝深浅（128 照原样）、d＝明暗图上给几倍细
    tag(fn, go) { const a = P.length / 3; fn(); for (let i = a; i < P.length / 3; i++) go(i); },
    // 光滑的石头上每 n 分米一道细石缝（照 v：直的面、圆柱＝高度；n 加 128＝照 u：一块块往旁边排的）。只给看得出来是一块块砌的地方
    joint(n, fn) { S.tag(fn, (i) => { J[i] = n; }); },
    // 雕花带：fn 里用 face(左下, 右下, 右上, 左上, 朝哪, 0) 贴一条高 h 米的带子；花纹照高度等比放大，横着一直重复。w＝整条图刚好铺满 w 米宽（碑文用）
    //   照镜子的那半边，face 会把横的座标多加 5.3（石纹才不会左右对称）；雕花要对称，先减掉，正中间的间距才跟别的一样
    orn(row, h, fn, w = 0, as = 200 + row) { const a = P.length / 3; fn(); const n = P.length / 3; let m = 1e9; for (let i = a; i < n; i++) m = min(m, U[i * 2]); const o = abs(m) < 1e-6 ? 0 : 5.3; for (let i = a; i < n; i++) { K[i * 2] = as; U[i * 2] = (U[i * 2] - o) * (w ? 4 / w : ORNMAP[row][2] / h); U[i * 2 + 1] /= h; } },
    // 换一种料子：20 浅色的石砖（照砖墙的砖缝、颜色跟光滑石头一样）、40 红砂岩整石（照光滑石头的纹、颜色跟砖墙一样；拱洞边那一圈拱石用）
    as(code, fn) { S.tag(fn, (i) => { K[i * 2] = code; }); },
    // 灯的玻璃：夜里、黄昏自己会亮
    glass(fn) { use('dark', 128, 1); S.tag(fn, (i) => { K[i * 2] = 236; }); },
  };
  // 弯线（贝茲）：四个点 → n 段
  S.bez = (a, b, c, d, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return a.map((_, k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); });
  // 椭圆弧：中心、两个半径、从几到几（1＝半圈）
  S.arc = (cx, cy, ra, rb, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n) * PI; return [cx + cos(a) * ra, cy + sin(a) * rb]; });
  // 沿着一条弯线拉线脚（给 sweep 用）：Q＝一串 [x, y]，从拱顶正中间往下走到脚；往外（离开洞）是正的。第一个点在 x＝0 上：左右两半在正中间刚好接成一个尖
  S.holeP = (Q) => {
    const n = Q.length - 1, seg = [], l = [0]; for (let i = 0; i < n; i++) { const dx = Q[i + 1][0] - Q[i][0], dy = Q[i + 1][1] - Q[i][1], d = hypot(dx, dy) || 1e-9; seg.push([-dy / d, dx / d]); l.push(l[i] + d); }
    const N = Q.map((_, i) => { const a = seg[max(0, i - 1)], b = seg[min(n - 1, i)], x = a[0] + b[0], y = a[1] + b[1], d = hypot(x, y) || 1, q = [x / d, y / d]; return [...q, 1 / max(0.45, q[0] * a[0] + q[1] * a[1])]; }), top = abs(Q[0][0]) < 1e-6;
    return { n, y0: 0, top: l[n], N, at: (i, o) => { const [nx, ny, k] = N[i]; return i === 0 && top ? [0, Q[0][1] + o / max(0.2, seg[0][1]), nx, ny, 0] : [Q[i][0] + nx * o * k, Q[i][1] + ny * o * k, nx, ny, l[i]]; } };
  };
  S.along = (path, o) => Array.from({ length: path.n + 1 }, (_, i) => path.at(i, o).slice(0, 2));               // 那条弯线往外 o 米的一串点（给 plate 挖洞、切边用）
  // 一圈点：长方形（四个角可以切掉 c）、正多边形
  S.rc = (wx, wz, c = 0, cx = 0, cz = 0) => (c ? [[cx - wx + c, cz + wz], [cx + wx - c, cz + wz], [cx + wx, cz + wz - c], [cx + wx, cz - wz + c], [cx + wx - c, cz - wz], [cx - wx + c, cz - wz], [cx - wx, cz - wz + c], [cx - wx, cz + wz - c]] : [[cx - wx, cz + wz], [cx + wx, cz + wz], [cx + wx, cz - wz], [cx - wx, cz - wz]]);
  S.poly = (n, r, a0 = 0, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => { const a = a0 - (i / n) * TAU; return [cx + cos(a) * r, cz + sin(a) * r]; });
  // 方墩：L＝从上到下 [y, 半宽 x, 半宽 z（没写＝一样）, 切角（没写＝半宽的 k 倍）]
  S.post = (cx, cz, L, k = 0.12) => loft(L.map(([y, a, b = a, c = min(a, b) * k]) => [y, S.rc(a, b, max(c, 1e-3), cx, cz)]), true);
  // 六角（或几角）的铜件：L＝从上到下 [y, r]
  S.facet = (cx, cz, L, n = 6, a0 = PI / 6) => loft(L.map(([y, r]) => [y, S.poly(n, max(r, 0.004), a0, cx, cz)]), true);
  // 有直沟／瓜棱的圆柱：R(v)＝[半径, y]（v 0～1 从上到下）；m＝几道；dep＝沟多深（占半径几成）；kind 'flute' 凹沟、'melon' 鼓出来的瓜棱
  const FL = [0, 0.09, 0.2, 0.5, 0.8, 0.91], ML = [0, 0.10, 0.28, 0.5, 0.72, 0.90];
  S.flute = (cx, cz, R, m, dep, nv, kind = 'flute', key = null) => share(key, () => { const T = kind === 'flute' ? FL : ML, q = T.length; surf((u, v) => { const s = u * m, i = floor(s), f = (s - i) * q, j = min(q - 1, floor(f)), p = mix(T[j], j + 1 < q ? T[j + 1] : 1, f - j), [r, y] = R(v), g = kind === 'flute' ? (p > 0.09 && p < 0.91 ? 1 - ((p - 0.5) / 0.41) ** 2 : 0) ** 0.62 : 1 - Math.sqrt(max(0, 1 - (2 * p - 1) ** 2)) ** 0.9, a = ((i + p) / m) * TAU, k = r * (1 - dep * g); return [cx + cos(a) * k, y, cz + sin(a) * k]; }, m * q, nv); });
  // 照表查，中间滑滑地接过去：L＝[[位置, 值, 值…], …]
  S.tab = (L, t) => { let i = 1; while (i < L.length - 1 && L[i][0] < t) i++; const a = L[i - 1], b = L[i], p = L[max(0, i - 2)], e = L[min(L.length - 1, i + 1)], h = b[0] - a[0], k = min(1, max(0, (t - a[0]) / h)), k2 = k * k, k3 = k2 * k; return a.map((_, j) => { if (!j) return t; const ma = i > 1 ? (b[j] - p[j]) / (b[0] - p[0]) * h : b[j] - a[j], mb = i < L.length - 1 ? (e[j] - a[j]) / (e[0] - a[0]) * h : b[j] - a[j]; return (2 * k3 - 3 * k2 + 1) * a[j] + (k3 - 2 * k2 + k) * ma + (3 * k2 - 2 * k3) * b[j] + (k3 - k2) * mb; }); };
  // 一根弯弯的圆条：c(v)＝中线、r＝粗（数字或 r(v)）
  S.tube = (c, r, nu, nv, key = null) => share(key, () => surf((u, v) => { const e = 2e-3, p = c(v), a = c(min(1, v + e)), b = c(max(0, v - e)), R = typeof r === 'function' ? r(v) : r; let T = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const l = hypot(...T) || 1; T = T.map((q) => q / l); const h = hypot(T[0], T[2]), n = h > 1e-3 ? [T[2] / h, 0, -T[0] / h] : [1, 0, 0], m = [T[1] * n[2] - T[2] * n[1], T[2] * n[0] - T[0] * n[2], T[0] * n[1] - T[1] * n[0]], g = u * TAU; return [0, 1, 2].map((i) => p[i] + (n[i] * cos(g) + m[i] * sin(g)) * R); }, nu, nv));
  // 浮雕的一条藤：贴在一个平面上、鼓起来的半圆条。c(v)＝平面上的中线 [x, y, z]、up＝平面朝哪、w(v)＝宽、h＝鼓多高
  S.vine = (c, up, w, h, nu, nv, key = null) => share(key, () => surf((u, v) => { const e = 2e-3, p = c(v), a = c(min(1, v + e)), b = c(max(0, v - e)); let T = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const l = hypot(...T) || 1; T = T.map((q) => q / l); const s = [T[1] * up[2] - T[2] * up[1], T[2] * up[0] - T[0] * up[2], T[0] * up[1] - T[1] * up[0]], g = u * PI, W = (typeof w === 'function' ? w(v) : w) / 2, H = h * (typeof w === 'function' ? W * 2 / w(0.3) : 1); return [0, 1, 2].map((i) => p[i] + s[i] * cos(g) * W + up[i] * (sin(g) * H - 0.004)); }, nu, nv, null, up));
  return S;
}

// 把所有的块塞进一张大图（跟 labmason.js 的 pack 同一种排法，只是可以更密）；回每一块的左上角和一米几个点
function packMap(C, W, H) {
  const id = C.map((_, i) => i), up = (q) => Math.ceil(q - 0.02) + 4, go = (D) => { const w = C.map((c) => up(c[0] * D * c[2])), h = C.map((c) => up(c[1] * D * c[2])), o = [], s = [...id].sort((a, b) => h[b] - h[a] || a - b); let x = 0, y = 0, rh = 0; for (const i of s) { if (w[i] > W) return null; if (x + w[i] > W) { x = 0; y += rh; rh = 0; } if (y + h[i] > H) return null; o[i] = [x + 2, y + 2, D * C[i][2]]; x += w[i]; rh = max(rh, h[i]); } return o; };
  let lo = 0.5, hi = 96, best = go(lo); if (!best) throw new Error('明暗图放不下'); for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, r = go(m); if (r) { best = r; lo = m; } else hi = m; } return best;
}
export function finish(M, S) {
  const Q = packMap(M.C, LMW, LMH), n = M.P.length / 3, L = new Float32Array(n * 2), J = new Uint8Array(n); for (let i = 0; i < n; i++) { const [x, y, d] = Q[M.L[i * 3]]; L[i * 2] = (x + M.L[i * 3 + 1] * d) / LMW; L[i * 2 + 1] = (y + M.L[i * 3 + 2] * d) / LMH; J[i] = S.J[i] || 0; }
  return { P: new Float32Array(M.P), N: new Float32Array(M.N), U: new Float32Array(M.U), L, K: new Uint8Array(M.K), J, I: new Uint32Array(M.I), parts: M.parts, charts: M.C.length, D: Q[0][2] / M.C[0][2] };
}
// 摆好：座标＝离广场中心几米（世界的方向）、y＝真的高度。aK＝[料子, 深浅, 这一件的随机编号, 石缝]
export function place(kit, jobs) {
  const R = {}; let nv = 0, ni = 0; for (const [p] of jobs) { if (!kit.parts[p]) throw new Error('没有这一件：' + p); if (!R[p]) { const [a, b] = kit.parts[p]; let lo = 1e9, hi = -1; for (let i = a; i < b; i++) { lo = min(lo, kit.I[i]); hi = max(hi, kit.I[i]); } R[p] = b > a ? [a, b, lo, hi - lo + 1] : [a, b, 0, 0]; } nv += R[p][3]; ni += R[p][1] - R[p][0]; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), L = new Uint16Array(nv * 2), K = new Uint8Array(nv * 4), I = new Uint32Array(ni); let v = 0, q = 0, no = 0;
  for (const [p, x0, z0, h = 0, y0 = 0, k = 1] of jobs) {
    const [a, b, lo, n] = R[p], c = cos(h), s = sin(h), rnd = (Math.imul(++no + 77, 0x9E3779B1) >>> 8) & 255;
    for (let i = 0; i < n; i++) {
      const j = lo + i, w = v + i, x = kit.P[j * 3] * k, z = kit.P[j * 3 + 2] * k, nx = kit.N[j * 3], ny = kit.N[j * 3 + 1], nz = kit.N[j * 3 + 2], l = 127 / (hypot(nx, ny, nz) || 1), X = x0 + c * x - s * z, Z = z0 + s * x + c * z, kd = kit.K[j * 2];
      P[w * 3] = -Z; P[w * 3 + 1] = PZ.y + y0 + kit.P[j * 3 + 1] * k; P[w * 3 + 2] = X; N[w * 4] = round(-(s * nx + c * nz) * l); N[w * 4 + 1] = round(ny * l); N[w * 4 + 2] = round((c * nx - s * nz) * l);
      U[w * 2] = kit.U[j * 2] * (k === 1 || kit.J[j] || (kd >= 200 && kd < 230) ? 1 : k) + (kd < 30 ? 7.31 * (rnd % 29) : 0); U[w * 2 + 1] = kit.U[j * 2 + 1] * ((kd >= 200 && kd < 230) || kit.J[j] ? 1 : k); L[w * 2] = round(kit.L[j * 2] * 65535); L[w * 2 + 1] = round(kit.L[j * 2 + 1] * 65535); K[w * 4] = kd; K[w * 4 + 1] = kit.K[j * 2 + 1]; K[w * 4 + 2] = rnd; K[w * 4 + 3] = kit.J[j];
    }
    for (let i = a; i < b; i++) I[q++] = kit.I[i] - lo + v; v += n;
  }
  return { P, N, U, L, K, I };
}
