// labkit.js — 第 61 层 迷宮島石头建筑共用的几何工具（2026-12-26 从 labroad.js 分出来）：登天大道（labroad.js）、门前大圆广场（labcourt.js）都用这一套，石头才会是同一种样子
//   kit()：一边写点、法线、花纹座标，一边自动决定正反面；沿着线扫（sweep）、转一圈（turn）、方墩（sq、box）；K.st.fr＝自己那一块的座标怎么变成路的座标 [s, t, 方向]
//   🔴 另外一条线（geow.js）也会载这支：不能引用 labroad.js、labcourt.js（互相引用会一直等）
import * as THREE from 'three';
import { AX, KH, at } from './labplan.js';

const PI = Math.PI, TAU = PI * 2, { abs, max, min, hypot, floor, round, sin, cos, sqrt, acos, atan2 } = Math;
export const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const h1 = (a, b = 0) => { let h = Math.imul((a | 0) * 7919 + (b | 0) * 104729 + 17, 1274126177) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// 一块的座标 → 路的座标 [s, t, 方向]：rigid＝直的、axisF＝路本来的座标
export const rigid = (s0, t0, h) => { const c = cos(h), q = sin(h); return (s, t) => [s0 + s * c - t * q, t0 + s * q + t * c, h]; }, axisF = (s, t) => [s, t, 0];

// ───────── 几何工具（路的座标；a＝往外几米、b＝高）─────────
// 种类 ty：0 整块石头（不分缝）、1 一条一条的石头（只有直缝）、2 错缝的石板、3 圆广场、4 门前大广场、5 墙（一层层的方石）、6 台阶、7 远看的斜面、8 青铜
export function kit() {
  const P = [], N = [], C = [], S = [], I = [], st = { c: [0.62, 0.55, 0.45], ty: 0, id: 0, ao: null, fr: axisF }, lin = (h) => { const q = new THREE.Color(h); return [q.r, q.g, q.b]; }, memo = {};
  const K = {
    P, I, st, set(col, ty = 0, id = 0, ao = null) { st.c = memo[col] || (memo[col] = lin(col)); st.ty = ty; st.id = id; st.ao = ao; return K; },
    v(p, n, u, w) { const ao = st.ao ? cl(st.ao(p[0], p[1], p[2], n)) : 1, [s, t, h] = st.fr(p[0], p[2]), [x, z] = at(s, t), c = cos(h), q = sin(h), a = n[0] * c - n[2] * q, b = n[0] * q + n[2] * c; P.push(x, p[1], z); N.push(AX.ca * a - AX.sa * b, n[1], AX.sa * a + AX.ca * b); C.push(st.c[0], st.c[1], st.c[2], ao); S.push(u, w, st.ty, st.id); return P.length / 3 - 1; },
    // 三角形照法线自动决定正反面
    tri(a, b, c) { const q = (i, k) => P[i * 3 + k], ux = q(b, 0) - q(a, 0), uy = q(b, 1) - q(a, 1), uz = q(b, 2) - q(a, 2), vx = q(c, 0) - q(a, 0), vy = q(c, 1) - q(a, 1), vz = q(c, 2) - q(a, 2), nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-14) return; if (nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) >= 0) I.push(a, b, c); else I.push(a, c, b); },
    quad(a, b, c, d) { K.tri(a, b, c); K.tri(a, c, d); },
    // 平的四边形：四个角、法线、每个角的花纹座标
    face(p, n, uv) { const i = p.map((q, k) => K.v(q, n, uv[k][0], uv[k][1])); for (let k = 1; k + 1 < i.length; k++) K.tri(i[0], i[k], i[k + 1]); },
    // 沿着一条路扫出去：runs＝[[a, b], …] 的几段（段里面圆滑、段和段之间是棱）；at＝[{ p(a, b) → 点, n(na, nb) → 法线, u 走了几米 }, …]
    sweep(runs, sta, { v0 = 0, vy = false, caps = false, vf = null } = {}) {   // vf(a, b)：花纹座标的另一个方向自己算（台阶用）
      if (caps) { const F = runs.flat(), lo = min(...F.map((q) => q[1])), mid = [(F[0][0] + F[F.length - 1][0]) / 2, lo]; for (const [e, o] of [[sta[0], sta[1]], [sta[sta.length - 1], sta[sta.length - 2]]]) { const A = e.p(...mid), B = o.p(...mid), d = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], l = hypot(...d) || 1, n = d.map((x) => x / l), c = K.v(A, n, mid[0], mid[1]), R = F.map((q) => K.v(e.p(q[0], q[1]), n, q[0], q[1])); for (let i = 0; i + 1 < R.length; i++) K.tri(c, R[i], R[i + 1]); } }
      let v = v0; for (const R of runs) {
        const m = R.length, nn = R.map((_, i) => { let x = 0, y = 0; for (const [p, q] of [[i - 1, i], [i, i + 1]]) if (p >= 0 && q < m) { const da = R[q][0] - R[p][0], db = R[q][1] - R[p][1], l = hypot(da, db) || 1; x += db / l; y -= da / l; } const l = hypot(x, y) || 1; return [x / l, y / l]; }), vs = [v]; for (let i = 1; i < m; i++) vs.push((v += hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1])));
        let pre = null; for (const s of sta) { const row = R.map((q, i) => { const p = s.p(q[0], q[1]); return K.v(p, s.n(nn[i][0], nn[i][1]), s.u, vf ? vf(q[0], q[1]) : vy ? p[1] : vs[i]); }); if (pre && !s.cut) for (let i = 0; i + 1 < m; i++) K.quad(pre[i], pre[i + 1], row[i + 1], row[i]); pre = row; }
      } return K;
    },
    // 圆的（n 边，facet＝一面一面平的）：runs 的 a＝半径
    turn(runs, n, [s, y, t], { facet = false, rot = 0, a0 = 0, a1 = TAU } = {}) {
      const step = (a1 - a0) / n, R0 = max(...runs.flat().map((q) => q[0])), mk = (a, na, k = 1, w = 0) => ({ p: (r, b) => [s + cos(a) * r * k, y + b, t + sin(a) * r * k], n: (x, z) => [cos(na) * x, z, sin(na) * x], u: a * R0 + w }), L = [];
      if (facet) { const k = 1 / cos(step / 2); for (let i = 0; i < n; i++) { const a = a0 + rot + i * step; L.push({ ...mk(a, a + step / 2, k), cut: 1 }, mk(a + step, a + step / 2, k)); } } else for (let i = 0; i <= n; i++) L.push(mk(a0 + rot + i * step, a0 + rot + i * step)); return K.sweep(runs, L);
    },
    // 方的（四个直角磨掉 c 米）：runs 的 a＝半边长；kx＝另一个方向再长几米
    sq(runs, [s, y, t], c = 0.05, kx = 0, yaw = 0) {
      const L = [], cy = cos(yaw), sy = sin(yaw); for (let i = 0; i < 4; i++) { const w = i * PI / 2, C1 = round(cos(w)), S1 = round(sin(w)), E = i & 1 ? kx : 0, F = i & 1 ? 0 : kx, w2 = w + PI / 4, r2 = (x, z) => [x * cy - z * sy, x * sy + z * cy], put = (x, z, b) => { const [q, e] = r2(x, z); return [s + q, y + b, t + e]; }, nor = (x, z, b) => { const [q, e] = r2(x, z); return [q, b, e]; };
        const side = (e) => ({ p: (r, b) => put(C1 * (r + F) - S1 * e * (r + E - c), S1 * (r + F) + C1 * e * (r + E - c), b), n: (x, z) => nor(C1 * x, S1 * x, z), u: 0 }), A = side(-1), B = side(1); A.cut = 1; B.u = 2 * (runs[0][0][0] + E); L.push(A, B);
        const C2 = cos(w2), S2 = sin(w2), corner = (k) => ({ p: (r, b) => (k ? put(C1 * (r + F - c) - S1 * (r + E), S1 * (r + F - c) + C1 * (r + E), b) : put(C1 * (r + F) - S1 * (r + E - c), S1 * (r + F) + C1 * (r + E - c), b)), n: (x, z) => nor(C2 * x, S2 * x, z), u: B.u + k * c * 1.414 }), X = corner(0); X.cut = 1; L.push(X, corner(1)); }
      return K.sweep(runs, L);
    },
    // 方块：s0～s1、y0～y1、t0～t1，边磨掉 c；没有底
    box(s0, s1, y0, y1, t0, t1, c = 0.04) { const w = (s1 - s0) / 2, d = (t1 - t0) / 2, m = min(w, d), H = y1 - y0; return K.sq([[[m, 0], [m, H - c]], [[m, H - c], [m - c, H]], [[m - c, H], [0, H]]], [(s0 + s1) / 2, y0, (t0 + t1) / 2], c, abs(w - d), w >= d ? 0 : PI / 2); },
    geo() {
      const n = P.length / 3, p = new Float32Array(n * 3), q = new Int8Array(n * 4), c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = P[i * 3 + k]; const a = N[i * 3], b = N[i * 3 + 1], e = N[i * 3 + 2], l = hypot(a, b, e) || 1; q[i * 4] = round(127 * a / l); q[i * 4 + 1] = round(127 * b / l); q[i * 4 + 2] = round(127 * e / l); for (let k = 0; k < 4; k++) c[i * 4 + k] = round(cl(C[i * 4 + k]) * 255); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aS', new THREE.BufferAttribute(Float32Array.from(S), 4)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
    },
  };
  return K;
}
export const line = (L, f) => L.map((s) => f(s));   // 一串站点

// ───────── 颜色（浅暖灰的石灰岩、蓝灰的嵌石、青铜）─────────
export const PAL = { tread: '#C7BBA4', land: '#C2B69E', cap: '#BEB198', body: '#AE9F87', pale: '#D0C4AD', dark: '#877E6C', bronze: '#8A6A3C' };   // 跟塔的石头同一种暖色（以前偏白，像两座不同的建筑）

// 矮石座的剖面：o 外缘、i 内缘（顶上走得上去，比地面高 KH）
export const CAP = (o, i) => [[[o, -2.8], [o, 0.0]], [[o + 0.01, 0.0], [o + 0.075, 0.03], [o + 0.095, 0.085], [o + 0.06, 0.14], [o + 0.055, 0.33], [o + 0.03, 0.395], [o - 0.035, KH]], [[o - 0.035, KH], [i + 0.035, KH]], [[i + 0.035, KH], [i - 0.03, 0.395], [i - 0.055, 0.33], [i - 0.06, 0.14], [i - 0.095, 0.085], [i - 0.075, 0.03], [i - 0.01, 0]], [[i, 0], [i, -0.5]]];
// ───────── 石墩和灯 ─────────
export const PED = (w, h) => [[[w + 0.16, -0.7], [w + 0.16, 0.2]], [[w + 0.16, 0.2], [w + 0.11, 0.25], [w + 0.07, 0.3], [w + 0.02, 0.33]], [[w, 0.33], [w, h - 0.36]], [[w + 0.01, h - 0.36], [w + 0.05, h - 0.33], [w + 0.07, h - 0.27], [w + 0.15, h - 0.2]], [[w + 0.17, h - 0.2], [w + 0.17, h - 0.05]], [[w + 0.17, h - 0.05], [w + 0.12, h]], [[w + 0.12, h], [0, h]]];
const PEDq = (w, h) => [[[w + 0.1, -0.7], [w + 0.1, h]], [[w + 0.1, h], [0, h]]];
export const pedAO = (y0) => (s, y, t, n) => (n[1] > 0.5 ? 1 : 0.55 + 0.45 * ss(-0.05, 0.75, y - y0));
export const LOWP = (w, h) => [[[w + 0.05, -0.5], [w + 0.05, h - 0.24]], [[w + 0.05, h - 0.24], [w + 0.09, h - 0.2], [w + 0.16, h - 0.15]], [[w + 0.17, h - 0.15], [w + 0.17, h - 0.045]], [[w + 0.17, h - 0.045], [w + 0.125, h]], [[w + 0.125, h], [0, h]]];
export function ped(K, [s, y, t], w, h, q, id) { K.set(PAL.cap, 0, id, pedAO(y)); K.sq(q ? PEDq(w, h) : h < 1 ? LOWP(w, h) : PED(w, h), [s, y, t], q ? 0.01 : 0.045); }
// 青铜灯柱：八角的细柱、两道环，顶上是现成的提灯（lamp.js 的 'lab'）。回灯火多高
export const POST = 3.1;
export function post(K, [s, y, t], q) {
  K.set(PAL.bronze, 8, 3); if (q) { K.turn([[[0.09, 0], [0.07, POST]]], 4, [s, y, t], { facet: true }); return; }
  K.turn([[[0.3, 0], [0.3, 0.07], [0.22, 0.11]], [[0.2, 0.11], [0.15, 0.2], [0.115, 0.42], [0.13, 0.5]], [[0.105, 0.5], [0.085, 1.5], [0.07, POST - 0.14]], [[0.07, POST - 0.14], [0.12, POST - 0.1], [0.2, POST - 0.02], [0.21, POST], [0, POST]]], 8, [s, y, t], { facet: true });
  for (const [h, r] of [[0.5, 0.15], [1.62, 0.115], [POST - 0.22, 0.105]]) K.turn([[[r - 0.03, h - 0.035], [r, h - 0.02], [r + 0.012, h], [r, h + 0.02], [r - 0.03, h + 0.035]]], 10, [s, y, t]);
}
// 石球（放在矮墩上）
export const ball = (K, [s, y, t], r, q, id) => { K.set(PAL.pale, 0, id, (a, b) => 0.5 + 0.5 * ss(0, r, b - y)); const n = q ? 5 : 10, L = []; for (let i = 0; i <= n; i++) { const a = -PI / 2 + (PI * (i + (i ? 0 : 0.35))) / n; L.push([max(0, cos(a) * r), r + sin(a) * r]); } K.turn([L], q ? 8 : 18, [s, y, t]); };
// 大火盆（青铜，明火由 lamp.js 画）
export function bowl(K, [s, y, t], k, q) { K.set(PAL.bronze, 8, 5); K.turn(q ? [[[0.35 * k, 0], [1.05 * k, 0.75 * k], [0.95 * k, 0.75 * k], [0.4 * k, 0.4 * k], [0, 0.4 * k]]] : [[[0.5 * k, 0], [0.5 * k, 0.06 * k], [0.3 * k, 0.12 * k], [0.24 * k, 0.24 * k]], [[0.24 * k, 0.24 * k], [0.5 * k, 0.3 * k], [0.82 * k, 0.47 * k], [1.0 * k, 0.72 * k], [1.04 * k, 0.9 * k]], [[1.04 * k, 0.9 * k], [1.12 * k, 0.92 * k], [1.12 * k, 0.99 * k], [0.99 * k, 1.0 * k]], [[0.99 * k, 1.0 * k], [0.85 * k, 0.7 * k], [0.45 * k, 0.5 * k], [0, 0.46 * k]]], q ? 8 : 20, [s, y, t]); }
