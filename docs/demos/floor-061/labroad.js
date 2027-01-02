// labroad.js — 第 61 层 登天大道：码头 → 四段天階 → 三个圆形观景广场 → 门前大广场（2026-12-26）
//   · 形状全部照 labplan.js 的数字；脚踩的高度（roadTop）跟画出来的石头是同一条算式，人不会再陷进石头里、掉出去也一定走得回来
//   · 一整条路＝5 块（门前、上、中、下、码头），每块三份：近（台阶有圆边、有磨损）、中（一级级的方台阶）、远（一片斜面）；650 米外整条路只剩一张网格
//   · 石板的缝、倒角、深浅、花纹全部在着色器里算（一块石板各取石灰岩贴图不同的一小块、转个方向，看不出重复），所以三角形很少、4K 下线条也不会闪
//   · 整条路是 S 形的，只有最后一段笔直对准大门。几何都用「自己那一块的座标」来写：[s 往前几米, y 高, t 往旁边几米]，放进去的时候才照那一块的位置、方向、弯度转成世界座标（K.st.fr）
import * as THREE from 'three';
import { AX, COURT, DOCK, FL, HARBOR, HW, KH, PLZ, SW, TREAD, TW, at, fAt, fInv, paved, rampU, stepU, toAxis } from './labplan.js';
import { CAP, PAL, POST, axisF, ball, bowl, cl, h1, kit, mix, ped, post, rigid, ss } from './labkit.js';
import { BAL, COURT_FIRES, COURT_LAMPS, REFL, REFL_LIT, RING, courtBlocks, courtFloor, courtSolid, courtTop, courtWater, courtWet } from './labcourt.js';
import { buildLabHall, hallLite } from './labhall.js';
import { labLandTop } from './labland.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变
import { PXK, PXK_GLSL } from './noise.js';

const PI = Math.PI, TAU = PI * 2, { abs, max, min, hypot, floor, round, sin, cos, sqrt, acos } = Math;

// ───────── 尺寸 ─────────
const RW = 1.0;                                             // 圆广场边上一圈石座多宽
export const ARCH = FL.map((f, i) => ({ i, f, s: 3.2, y: f.y1, D: 4.2, a: 6.6, ys: 8.4, ya: 17.2, w: 11.4 }));   // 四座大尖拱门（每段天階脚下一座）：离天階尾巴几米、地面高、厚、洞半宽、从多高开始弯、洞顶、半宽
// 一块的座标 → 路的座标 [s, t, 方向]：rigid＝直的（广场、拱门），flightF＝跟着天階弯
const flightF = (f) => (s, t) => fAt(f, s, t), plazaF = (p) => rigid(p.s, p.t, p.hi), archF = (f) => rigid(...f.e);
const inHarbor = (s, t, k) => { const c = HARBOR.c, a = abs(s - (HARBOR.s0 + HARBOR.s1) / 2) - (HARBOR.s1 - HARBOR.s0) / 2 + k, b = abs(t) - HARBOR.w + k; return a < 0 && b < 0 && (a < -c || b < -c || hypot(a + c, b + c) < c); };

// 栈桥接码头那五级小台阶：离岸 d 米的地方多高
const DSTEP = { n: 5, w: 0.42 }, dockH = (d) => (d >= (DSTEP.n - 1) * DSTEP.w ? DOCK.y : HARBOR.y - ((HARBOR.y - DOCK.y) * (floor(max(0, d) / DSTEP.w) + 1)) / DSTEP.n), dockK = (d) => (HARBOR.y - DOCK.y) * cl(1 - d / 2.1);   // dockK：两边的边石多抬高几米
// 走到 (s, t) 这里（路的座标），石头面多高；不在石头上回 null
export function roadTop(s, t) {
  const a = abs(t); if (s > DOCK.s1) return null;
  if (s < COURT.s1 + 0.001 || (a > HW + 0.05 && s < COURT.s + COURT.r)) return courtTop(s, t);   // 门前大圆广场、高台、回廊
  for (const f of FL) { if (hypot(s - f.m[0], t - f.m[1]) > f.R + 2) continue; const [u, v] = fInv(f, s, t), b = abs(v); if (u >= 0 && u <= f.len && b <= HW + 0.05) return b <= SW - 0.09 ? stepU(f, u) : rampU(f, u) + KH; }
  for (const p of PLZ) { const x = s - p.s, z = t - p.t, r = hypot(x, z); if (r > p.r) continue; const u1 = x * cos(p.hi) + z * sin(p.hi), v1 = abs(z * cos(p.hi) - x * sin(p.hi)), u2 = x * cos(p.ho) + z * sin(p.ho), v2 = abs(z * cos(p.ho) - x * sin(p.ho)); return r > p.r - RW && !(u1 < 0 && v1 < ARCH[0].a) && !(u2 > 0 && v2 < HW) && !(p.gate !== undefined && x * cos(p.gate) + z * sin(p.gate) > 0 && abs(z * cos(p.gate) - x * sin(p.gate)) < p.gw * p.r) ? p.y + KH : p.y; }
  if (s >= HARBOR.s0 && s <= HARBOR.s1) { if (!inHarbor(s, t, 0)) return a < DOCK.w && s > DOCK.s0 - 1 ? DOCK.y : null; return inHarbor(s, t, 0.9) || a < (s > HARBOR.s0 + 9 ? DOCK.w : HW) ? HARBOR.y : HARBOR.y + KH; }
  if (s > DOCK.s0) return a < DOCK.w ? (a > DOCK.w - 0.8 ? DOCK.y + 0.3 + dockK(s - DOCK.s0) : dockH(s - DOCK.s0)) : null; return null;
}

// ───────── 一段天階 ─────────
// 一条地板：从 a 到 b（跟着弯，每 st 米一截），v0＝花纹从哪开始
function strip(K, a, b, st, ya, yb, n, v0) { const N = max(1, Math.ceil((b - a) / st)); let p = null; for (let i = 0; i <= N; i++) { const e = i / N, s = mix(a, b, e), y = mix(ya, yb, e), q = [K.v([s, y, -SW], n, -SW, v0 + s - a), K.v([s, y, SW], n, SW, v0 + s - a)]; if (p) K.quad(p[0], p[1], q[1], q[0]); p = q; } }
function flight(K, f, fi, q) {   // q：0 近、1 中、2 远
  if (q === 2) { for (let i = 0; i < 3; i++) { const [a, k, m] = f.parts[i], y = f.y0 - k * f.rise, b = a + m * TREAD, y1 = y - m * f.rise, l = hypot(b - a, y - y1), n = [(y - y1) / l, (b - a) / l, 0]; K.set('#B7AE9F', 7, 0); strip(K, a, b, 3.6, y - 0.05, y1 - 0.05, n, 0); if (i < 2) { K.set(PAL.land, 2, 1); strip(K, b, f.parts[i + 1][0], 3.6, y1, y1, [0, 1, 0], 0); } } return; }
  const NC = q ? 1 : 13, T = (i, j) => (j === 0 ? -SW : j === NC ? SW : -SW + (2 * SW * (j + (q ? 0 : 0.7 * (h1(i, j + 40) - 0.5)))) / NC);
  for (const [a, k, m] of f.parts) for (let i = 0; i < m; i++) {
    const n = k + i, id = fi * 200 + n, s = a + i * TREAD, e = s + TREAD, y = f.y0 - (n + 1) * f.rise, y2 = y - f.rise, last = i === m - 1; K.set(PAL.tread, 6, id);
    if (q) { K.face([[s, y, -SW], [s, y, SW], [e, y, SW], [e, y, -SW]], [0, 1, 0], [[-SW, 0], [SW, 0], [SW, TREAD], [-SW, TREAD]]); if (!last) K.face([[e, y, -SW], [e, y, SW], [e, y2, SW], [e, y2, -SW]], [1, 0, 0], [[-SW, TREAD], [SW, TREAD], [SW, TREAD + f.rise], [-SW, TREAD + f.rise]]); continue; }
    let pre = null; for (let j = 0; j <= NC; j++) {   // 近看：踏面中间被走凹一点点，圆边有几处磕掉
      const t = T(n, j), w = 0.013 * Math.exp(-((t / 2.5) ** 2)) * (0.7 + 0.6 * h1(n, 7)), edge = j === 0 || j === NC, ch = edge ? 0 : max(0, h1(n * 31 + j, 5) - 0.74) * 0.13, dy = -w - ch * 0.35, x = ch, B = [];
      B.push(K.v([s, y, t], [0, 1, 0], t, 0.004), K.v([e - 0.016 - x, y + dy, t], [0, 1, 0], t, TREAD - 0.016));
      if (!last) B.push(K.v([e - 0.016 - x, y + dy, t], [0, 1, 0], t, TREAD - 0.012), K.v([e + 0.016 - x, y + dy - 0.012, t], [0.8, 0.6, 0], t, TREAD - 0.006), K.v([e + 0.02 - x * 0.6, y + dy - 0.036, t], [1, 0, 0], t, TREAD), K.v([e, y - 0.052, t], [0.72, -0.69, 0], t, TREAD + 0.03), K.v([e, y - 0.052, t], [1, 0, 0], t, TREAD + 0.05), K.v([e, y2, t], [1, 0, 0], t, TREAD + f.rise)); else B.push(K.v([e - 0.016 - x, y + dy, t], [0, 1, 0], t, TREAD - 0.012), K.v([e, y, t], [0, 1, 0], t, TREAD - 0.01));
      if (pre) { K.quad(pre[0], pre[1], B[1], B[0]); if (!last) { for (const z of [2, 3, 4]) K.quad(pre[z], pre[z + 1], B[z + 1], B[z]); K.quad(pre[6], pre[7], B[7], B[6]); } else K.quad(pre[2], pre[3], B[3], B[2]); } pre = B;
    }
  }
  for (let i = 0; i < 2; i++) { const [a, k, m] = f.parts[i], s = a + m * TREAD, e = f.parts[i + 1][0], y = f.y0 - (k + m) * f.rise; K.set(PAL.land, 2, 300 + fi * 2 + i, (x) => 0.6 + 0.4 * ss(0, 0.5, x - s)); strip(K, s, s + 0.5, 1, y, y, [0, 1, 0], 0); strip(K, s + 0.5, e, q ? 6 : 1.7, y, y, [0, 1, 0], 0.5); K.set(PAL.tread, 6, fi * 200 + k + m).face([[e, y, -SW], [e, y, SW], [e, y - f.rise, SW], [e, y - f.rise, -SW]], [1, 0, 0], [[-SW, TREAD], [SW, TREAD], [SW, TREAD + f.rise], [-SW, TREAD + f.rise]]); }
  K.set(PAL.tread, 6, fi * 200).face([[0, f.y0, -SW], [0, f.y0, SW], [0, f.y0 - f.rise, SW], [0, f.y0 - f.rise, -SW]], [1, 0, 0], [[-SW, TREAD], [SW, TREAD], [SW, TREAD + f.rise], [-SW, TREAD + f.rise]]);
}
// 两边的石栏座：顶顺着台阶的斜线走（走得上去）
const CAPq = (o, i) => [[[o, -2.8], [o, KH]], [[o, KH], [i, KH]], [[i, KH], [i, -0.5]]];
function cheeks(K, f, fi, q) {
  const S = []; f.parts.forEach(([a, k, m], i) => { const y = f.y0 - k * f.rise, y1 = y - m * f.rise; S.push([a, a + m * TREAD, y, y1]); S.push([a + m * TREAD, i < 2 ? f.parts[i + 1][0] : f.len + 0.6, y1, y1]); }); for (const sd of [-1, 1]) {
    // 斜的几段、平的几段各自一条（法线才会对）
    const sta = S.flatMap(([a, b, ya, yb]) => { const g = (yb - ya) / (b - a), n = (x, z) => [-g * z, z, sd * x]; const N = max(1, Math.ceil((b - a) / (q === 2 ? 3.6 : q ? 3.6 : 2))); return Array.from({ length: N + 1 }, (_, i) => { const s = mix(a, b, i / N), y = mix(ya, yb, i / N); return { p: (o, h) => [s, y + h, sd * o], n, u: s, cut: !i }; }); }), R = q ? CAPq(HW, SW) : CAP(HW, SW), ao = (s, y, t, n) => (n[1] > 0.5 ? 1 : 0.62 + 0.38 * ss(-0.1, 0.5, y - rampU(f, s)));
    K.set(PAL.body, 5, 40 + fi * 2 + (sd > 0), ao).sweep([R[0]], sta, { vy: true }); K.set(PAL.cap, 1, 60 + fi * 2 + (sd > 0), ao).sweep(R.slice(1), sta);
  }
}


// ───────── 圆形广场 ─────────
const RINGR = (q) => (q ? [[[0, -2.8], [0, KH]], [[0, KH], [-RW, KH]], [[-RW, KH], [-RW, -0.1]]] : CAP(0, -RW));
function plaza(K, p, i, q) {   // 地板：花纹在着色器里；上坡、下坡两边切平，不盖到台阶
  K.st.fr = plazaF(p); const d = p.ho - p.hi, c2 = cos(d), s2 = sin(d), H = p.H, n = q === 2 ? 24 : 72, R = p.r - RW + 0.02, rs = q === 2 ? [0, R] : [0, R - 1.4, R - 0.35, R]; K.set(PAL.land, 3, i, (s, y, t) => (q === 2 ? 1 : 0.55 + 0.45 * ss(0, 1.1, R - hypot(s, t)))); let pre = null;
  for (const r of rs) { const row = []; for (let k = 0; k <= n; k++) { const a = (k / n) * TAU; let s = cos(a) * r, t = sin(a) * r; if (s < -H) s = -H; const e = s * c2 + t * s2 - H; if (e > 0) { s -= c2 * e; t -= s2 * e; } row.push(K.v([s, p.y, t], [0, 1, 0], s, t)); } if (pre) for (let k = 0; k < n; k++) K.quad(pre[k], pre[k + 1], row[k + 1], row[k]); pre = row; }
  if (p.gate !== undefined) { const g = p.gate - p.hi, w = p.gw * 1.02, V = (r, a) => K.v([cos(a) * r, p.y, sin(a) * r], [0, 1, 0], cos(a) * r, sin(a) * r); K.set(PAL.land, 3, i, () => 0.9); K.quad(V(R - 0.05, g - w), V(R - 0.05, g + w), V(p.r + 0.25, g + w), V(p.r + 0.25, g - w)); }   // 护栏开口那一块地
}
export function plazaRing(p) {   // 石座从几度到几度（两条；p.hi 那个方向＝0 度，上坡在 180 度）：下坡那边留给台阶、上坡那边留给拱门
  const d = p.ho - p.hi, dn = Math.asin((HW - 0.05) / p.r), up = Math.asin((ARCH[0].w - 0.1) / p.r), L = [[d + dn, PI - up], [-PI + up, d - dn]]; if (p.gate === undefined) return L; const g0 = p.gate - p.hi;
  return L.flatMap(([a, b]) => { for (const g of [g0, g0 + TAU, g0 - TAU]) if (g > a && g < b) return [[a, g - p.gw], [g + p.gw, b]]; return [[a, b]]; });   // 有开口的那一条分成两截
}
function ringWall(K, p, i, q) {
  K.st.fr = plazaF(p); for (const [a0, a1] of plazaRing(p)) { const n = max(3, Math.ceil((a1 - a0) * (q === 2 ? 3 : q ? 6 : 17))), L = []; for (let k = 0; k <= n; k++) { const a = mix(a0, a1, k / n), c = cos(a), z = sin(a); L.push({ p: (o, b) => [c * (p.r + o), p.y + b, z * (p.r + o)], n: (x, y) => [c * x, y, z * x], u: a * p.r }); } const R = RINGR(q), ao = (s, y, t, m) => (m[1] > 0.5 ? 1 : 0.6 + 0.4 * ss(-0.1, 0.5, y - p.y)); K.set(PAL.body, 5, 80 + i, ao).sweep([R[0]], L, { vy: true }); K.set(PAL.cap, 1, 84 + i, ao).sweep(R.slice(1), L, { caps: true }); }
}
// 每个圆广场的石墩：[角度（同上）, 'lamp' | 'ball']，大约九米一个，灯和石球轮流
export const ringPeds = (p) => plazaRing(p).flatMap(([a0, a1]) => { const L = (a1 - a0) * p.r, n = max(1, round(L / 9.5)); return Array.from({ length: n }, (_, k) => [mix(a0, a1, (k + 0.5) / n), (k + n) & 1 ? 'lamp' : 'ball']); });

// ───────── 圆角长方的石座（门前大广场、码头）─────────
function rrect(s0, s1, w, c, n) {   // 从 (s0, -w) 往朝城那边绕到 (s0, +w)：点、朝外的方向、走了几米
  const L = [[s0, -w, 0, -1]], add = (cs, ct, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * PI / 2; L.push([cs + cos(a) * c, ct + sin(a) * c, cos(a), sin(a)]); } }; add(s1 - c, -w + c, -PI / 2); add(s1 - c, w - c, 0); L.push([s0, w, 0, 1]); let u = 0; return L.map(([s, t, ns, nt], i) => { if (i) u += hypot(s - L[i - 1][0], t - L[i - 1][1]); return { s, t, ns, nt, u }; });
}
const kerbLine = (L, y, i0, i1) => L.slice(i0, i1).map((o) => ({ p: (a, b) => [o.s + o.ns * a, y + b, o.t + o.nt * a], n: (x, z) => [o.ns * x, z, o.nt * x], u: o.u }));
function cutLine(L, half) {   // 朝城那一边（t 从 -half 到 half）断开：回两段
  const A = [], B = []; for (const o of L) (o.t < 0 ? A : B).push(o); const end = A[A.length - 1], beg = B[0]; return [[...A, { ...end, t: -half, u: end.u + (-half - end.t) }], [{ ...beg, t: half, u: beg.u - (beg.t - half) }, ...B]];
}

function harbor(K, q, solid) {
  const y = HARBOR.y, n = q === 2 ? 3 : q ? 5 : 10; if (solid) {
    const L = rrect(HARBOR.s0 + 9, HARBOR.s1, HARBOR.w, HARBOR.c, n), RI = 0.9, ao = (s, h, t, m) => (m[1] > 0.5 ? 1 : 0.6 + 0.4 * ss(-0.1, 0.5, h - y) + (h < y - 1 ? 0.2 : 0));
    for (const part of cutLine(L, DOCK.w)) { const sta = kerbLine(part, y, 0, 99), R = q ? [[[0.12, -8.5], [0, KH]], [[0, KH], [-RI, KH]], [[-RI, KH], [-RI, -0.1]]] : CAP(0, -RI); if (!q) R[0][0] = [0.12, -8.5]; K.set(PAL.body, 5, 95, ao).sweep([R[0]], sta, { vy: true }); K.set(PAL.cap, 1, 96, ao).sweep(R.slice(1), sta, { caps: true }); }
    // 岸上那两个圆角（朝塔那边）
    for (const sd of [-1, 1]) { const c = HARBOR.c, L2 = []; for (let i = 0; i <= n; i++) { const a = PI / 2 + (i / n) * PI / 2, cs = HARBOR.s0 + c, ct = HARBOR.w - c; L2.push({ p: (o, b) => [cs + cos(a) * (c + o), y + b, sd * (ct + sin(a) * (c + o))], n: (x, z) => [cos(a) * x, z, sd * sin(a) * x], u: a * c }); } L2.unshift({ p: (o, b) => [HARBOR.s0 + 9, y + b, sd * (HARBOR.w + o)], n: (x, z) => [0, z, sd * x], u: 0 }); const R = q ? [[[0, -2.8], [0, KH]], [[0, KH], [-RI, KH]], [[-RI, KH], [-RI, -0.1]]] : CAP(0, -RI); L2.push({ p: (o, b) => [HARBOR.s0 - o, y + b, sd * 11.2], n: (x, z) => [-x, z, 0], u: PI * HARBOR.c + 2 }); K.set(PAL.cap, 1, 97, ao).sweep(R, L2); } return;
  }
  const full = (k) => { const L = [], c = HARBOR.c - k, s0 = HARBOR.s0 + k, s1 = HARBOR.s1 - k, w = HARBOR.w - k; for (const [cs, ct, a0] of [[s1 - c, -w + c, -PI / 2], [s1 - c, w - c, 0], [s0 + c, w - c, PI / 2], [s0 + c, -w + c, PI]]) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * PI / 2; L.push([cs + cos(a) * c, ct + sin(a) * c]); } return L; }, cs = (HARBOR.s0 + HARBOR.s1) / 2, put = (P, ao) => { K.set(PAL.land, 3, 3, () => ao); return P.map(([s, t]) => K.v([s, y, t], [0, 1, 0], s - cs, t)); }, a = put(full(0.85), 0.55), b = put(full(1.3), 0.85), d = put(full(2.4), 1), c = put([[cs, 0]], 1)[0], m = a.length;
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; K.quad(a[i], a[j], b[j], b[i]); K.quad(b[i], b[j], d[j], d[i]); K.tri(c, d[i], d[j]); }
  K.set(PAL.land, 2, 98).face([[HARBOR.s1 - 0.85, y, -DOCK.w - 0.02], [HARBOR.s1 - 0.85, y, DOCK.w + 0.02], [HARBOR.s1 + 0.01, y, DOCK.w + 0.02], [HARBOR.s1 + 0.01, y, -DOCK.w - 0.02]], [0, 1, 0], [[-DOCK.w, 0], [DOCK.w, 0], [DOCK.w, 0.85], [-DOCK.w, 0.85]]);
  K.set(PAL.land, 2, 99).face([[HARBOR.s0, y, -HARBOR.w + HARBOR.c], [HARBOR.s0, y, HARBOR.w - HARBOR.c], [HARBOR.s0 + 0.85, y, HARBOR.w - HARBOR.c], [HARBOR.s0 + 0.85, y, -HARBOR.w + HARBOR.c]], [0, 1, 0], [[-13, 0], [13, 0], [13, 0.85], [-13, 0.85]]);
}
function dock(K, q, solid) {
  const { s0, s1, w, y } = DOCK, NB = 5, bay = (s1 - s0) / NB, kerb = 0.8, kh = 0.3; if (!solid) { K.set(PAL.land, 2, 100, (s, h, t) => 0.7 + 0.3 * ss(0, 0.6, w - kerb - abs(t))); const T = [-w + kerb, -w + kerb + 0.6, w - kerb - 0.6, w - kerb]; const sb = s0 + (DSTEP.n - 1) * DSTEP.w; for (let i = 0; i < 3; i++) K.face([[sb, y, T[i]], [sb, y, T[i + 1]], [s1 - kerb, y, T[i + 1]], [s1 - kerb, y, T[i]]], [0, 1, 0], [[T[i], 0], [T[i + 1], 0], [T[i + 1], s1 - sb], [T[i], s1 - sb]]); const rs = (HARBOR.y - y) / DSTEP.n; for (let k = 0; k < DSTEP.n; k++) { const a = s0 + k * DSTEP.w + (k ? 0 : 0.01), hi = HARBOR.y - k * rs, lo = hi - rs; K.set(PAL.tread, 6, 990 + k, (p, h) => 0.62 + 0.38 * cl((h - lo) / rs)).face([[a, hi, -w], [a, hi, w], [a, lo, w], [a, lo, -w]], [1, 0, 0], [[-w, TREAD], [w, TREAD], [w, TREAD + rs], [-w, TREAD + rs]]); if (k < DSTEP.n - 1) K.set(PAL.tread, 6, 991 + k, (p) => 0.68 + 0.32 * ss(0, 0.3, p - a)).face([[a, lo, -w], [a, lo, w], [a + DSTEP.w, lo, w], [a + DSTEP.w, lo, -w]], [0, 1, 0], [[-w, 0], [w, 0], [w, TREAD], [-w, TREAD]]); } return; }
  // 边石、头上一圈；侧面是一孔孔的矮拱
  const path = [[s0, -w, 0, -1], [s1, -w, 0, -1], [s1, -w, 1, 0], [s1, w, 1, 0], [s1, w, 0, 1], [s0, w, 0, 1]], R = q ? [[[0, -0.7], [0, kh]], [[0, kh], [-kerb, kh]], [[-kerb, kh], [-kerb, -0.1]]] : [[[0, -0.75], [0, -0.1]], [[0.02, -0.1], [0.08, -0.05], [0.08, 0.22], [0.02, kh]], [[0.02, kh], [-kerb + 0.02, kh]], [[-kerb + 0.02, kh], [-kerb - 0.03, 0.26], [-kerb - 0.03, 0.05], [-kerb, -0.05]]];
  for (let i = 0; i < 6; i += 2) { const e = [path[i], path[i + 1]], mid = i === 2 ? [] : [[s0 + 2.1, e[0][1], e[0][2], e[0][3]]], L = [e[0], ...mid, e[1]].map(([s, t, ns, nt]) => ({ p: (a, b) => [s + (s === s1 ? a : 0), y + b + (b > -0.2 ? dockK(s - s0) : 0), t + (t < 0 ? -a : a)], n: (x, z) => [ns * x, z, nt * x], u: ns ? t : s })); K.set(PAL.cap, 1, 101 + i, (s, h) => 0.7 + 0.3 * ss(-0.6, 0.2, h - y)).sweep(R, L); }
  const pw = 1.5, rise = 1.15, NS = q ? 4 : 10, yt = y - 0.72, arc = (e) => { const x = e * 2 - 1; return -0.35 + (rise + 0.0) * sqrt(max(0, 1 - x * x * 0.96)); }; for (let b = 0; b < NB; b++) { const a0 = s0 + b * bay + pw / 2, a1 = s0 + (b + 1) * bay - pw / 2; for (const sd of [-1, 1]) { K.set(PAL.body, 5, 105, () => 0.9); for (let i = 0; i < NS; i++) { const e0 = i / NS, e1 = (i + 1) / NS, x0 = mix(a0, a1, e0), x1 = mix(a0, a1, e1); K.face([[x0, min(yt, arc(e0)), sd * w], [x1, min(yt, arc(e1)), sd * w], [x1, yt, sd * w], [x0, yt, sd * w]], [0, 0, sd], [[x0, arc(e0)], [x1, arc(e1)], [x1, yt], [x0, yt]]); } }
    if (q < 2) { K.set(PAL.body, 1, 106, () => 0.4); for (let i = 0; i < NS; i++) { const e0 = i / NS, e1 = (i + 1) / NS, x0 = mix(a0, a1, e0), x1 = mix(a0, a1, e1), y0 = min(yt, arc(e0)), y1 = min(yt, arc(e1)), l = hypot(x1 - x0, y1 - y0); K.face([[x0, y0, -w], [x0, y0, w], [x1, y1, w], [x1, y1, -w]], [(y1 - y0) / l, -(x1 - x0) / l, 0], [[-w, 0], [w, 0], [w, l], [-w, l]]); } } }
  for (let b = 0; b <= NB; b++) { const s = s0 + b * bay; K.set(PAL.body, 5, 107, (a, h) => 0.7 + 0.3 * ss(0, 2, h)); const e = b === NB ? 0 : pw / 2; K.box(s - pw / 2, s + e, -8.5, yt + 0.02, -w - 0.5, w + 0.5, 0.05); }
}

// ───────── 一块一块组起来 ─────────
//   块：0 门前大广场、1 第一段天階＋上广场、2 第二段＋中广场、3 第三段＋下广场、4 第四段＋码头＋栈桥
export const LAMPS = [], FIRES = [], PEDS = [];   // 灯 [s, y, t, 方向]、火盆 [s, y, t, 多大]（路的座标）；石墩 { s, t, h 方向, w 半宽, y 底, H 多高, k 种类, i 第几块 }
{
  const ped1 = (fr, s, t, w, y, H, k, i) => { const [a, b, h] = fr(s, t); PEDS.push({ s: a, t: b, h, w, y, H, k, i }); if (k === 'lamp') LAMPS.push([a, y + H, b, h]); if (k === 'big' && i > 1) FIRES.push([a, y + H, b, 0.8]); };
  FL.forEach((f, fi) => { const F = flightF(f); for (const sd of [-1, 1]) { const T = sd * (SW + HW) / 2; for (let i = 0; i < 2; i++) { const e = f.parts[i + 1][0], a = e - f.rest, n = max(1, round(f.rest / 9.5)), y = rampU(f, a + 0.01) + KH; for (let k = 0; k < n; k++) ped1(F, a + (f.rest * (k + 0.5)) / n, T, 0.95, y, 0.62, 'lamp', fi + 1); }
    ped1(F, 0.3, T, 1.12, f.y0, 1.75, 'big', fi + 1); ped1(F, f.len + 0.35, T, 0.98, f.y1, 0.86, 'end', fi + 1); } });
  PLZ.forEach((p, i) => { const F = plazaF(p); for (const [a, k] of ringPeds(p)) { const r = p.r - RW / 2, q = rigid(...F(cos(a) * r, sin(a) * r).slice(0, 2), p.hi + a); ped1(q, 0, 0, 0.8, p.y, 1.35, k, i + 1); } });
  FIRES.push(...COURT_FIRES);
  for (const sd of [-1, 1]) { const a = sd * (BAL.a1 + 0.0148); ped1(rigid(COURT.s + BAL.r * cos(a), BAL.r * sin(a), a), 0, 0, 0.85, COURT.y, 1.55, 'ball', 1); }   // 天階口石栏的尽头
}
// 每一块的几个代表点（换近、中、远用）：0 门前大广场、1 第一段天階＋上广场、2 第二段＋中广场、3 第三段＋下广场、4 第四段＋码头＋栈桥
const SPOTS = [[[205, 0, COURT.y, 62]], ...FL.map((f, i) => { const L = []; for (let k = 0; k <= 6; k++) { const [s, t] = fAt(f, (f.len * k) / 6); L.push([s, t, rampU(f, (f.len * k) / 6), 8]); } const p = PLZ[i]; if (p) L.push([p.s, p.t, p.y, p.r]); else L.push([HARBOR.s0 + 15, 0, HARBOR.y, 18], [DOCK.s0 + 12, 0, DOCK.y, 12], [DOCK.s0 + 36, 0, DOCK.y, 12]); return L; })];
function chunk(i, q, solid) {
  const K = kit(); if (!i) { (solid ? courtSolid : courtFloor)(K, q); return K.geo(); }
  const f = FL[i - 1], p = PLZ[i - 1], ax = () => { K.st.fr = axisF; }; K.st.fr = flightF(f); if (!solid) { flight(K, f, i - 1, q); if (p) plaza(K, p, i - 1, q); else { ax(); harbor(K, q, false); dock(K, q, false); } return K.geo(); }
  cheeks(K, f, i - 1, q); if (p) ringWall(K, p, i - 1, q); else { ax(); harbor(K, q, true); dock(K, q, true); }
 
  if (q < 2) for (const { s, t, h: dir, w, y, H: h, k, i: ci } of PEDS) { if (ci !== i) continue; K.st.fr = rigid(s, t, dir); ped(K, [0, y, 0], w - 0.16, h, q, 200 + round(s * 3) % 97); if (k === 'lamp') post(K, [0, y + h, 0], q); else if (k === 'ball') ball(K, [0, y + h - 0.02, 0], 0.46, q, 300 + round(s) % 31); else if (k === 'big') { if (i > 1) bowl(K, [0, y + h, 0], 0.8, q); else ball(K, [0, y + h - 0.02, 0], 0.62, q, 330); } }
  return K.geo();
}
export function labRoadGeo(lo = false) {   // 另外一条线先算好
  const out = { floor: [], solid: [] }; for (let i = 0; i < 5; i++) { out.floor.push([0, 1, 2].map((q) => chunk(i, lo ? max(1, q) : q, false))); out.solid.push([0, 1, 2].map((q) => chunk(i, lo ? max(1, q) : q, true))); } out.hall = hallLite(); return out;   // hall＝900 米外看的回廊和拱门
}

// ───────── 材质：石灰岩 + 石板花纹 ─────────
const GLSL = /* glsl */`
varying vec4 vS; varying vec3 vTkP; uniform sampler2D uLA, uLN, uCAO; uniform vec2 uCR; float rW = 0.0;   // uCAO＝门前广场烤好的地面明暗（红＝看得到几成天、绿＝檐下滴水）、uCR＝回廊第一根柱在几度、一间几度；rW＝积水几成
float rH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 rB = vec2(0.0), rT = vec2(0.0); float rO = 1.0, rJ = 0.0, rR = 0.8, rM = 0.0, rId = 0.0; vec3 rC = vec3(1.0);
// 一排石头里的第几块：q＝这一排里走了几米、L＝一块大约多长、n＝绕一圈几块（0＝不绕）；回 [离左缝几米, 离右缝几米]
vec2 rRow(float q, float L, float row, float jit, float n) {
  float x = q / L + rH(vec2(row, 3.7)) * (n > 0.5 ? 1.0 : 7.0), c = floor(x), f = x - c;
  #define RJ(k) ((rH(vec2(n > 0.5 ? mod(k, n) : k, row * 1.37 + 11.0)) - 0.5) * jit)
  if (f < RJ(c)) c -= 1.0; else if (f > 1.0 + RJ(c + 1.0)) c += 1.0;
  rId = rH(vec2(n > 0.5 ? mod(c, n) : c, row + 5.0)); return vec2(x - c - RJ(c), c + 1.0 + RJ(c + 1.0) - x) * L;
}
// 缝和倒角：d＝离两边的缝几米、px＝一个像素几米、sz＝一块多大；回 [缝几成, 往哪边斜]
vec2 rEdge(vec2 d, float px, float sz) {
  float m = min(d.x, d.y), w = 0.0065, j = (1.0 - smoothstep(max(w - px * 0.6, 0.0), w + px * 0.6, m)) * min(1.0, 2.0 * w / px * 0.8), av = 2.0 * w / sz; j = mix(j, av, smoothstep(sz * 0.10, sz * 0.32, px));
  float b = (1.0 - smoothstep(0.004, 0.03, m)) * (1.0 - smoothstep(0.012, 0.05, px)); return vec2(j, d.x < d.y ? -b : b);
}
float rNz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1.0, 0.0)), f.x), mix(rH(i + vec2(0.0, 1.0)), rH(i + vec2(1.0, 1.0)), f.x), f.y); }
float rLine(float d, float w, float px) { return (1.0 - smoothstep(w - px * 0.5, w + px * 0.5, abs(d))) * min(1.0, w * 2.0 / px); }   // 一条线（宽 2w）占这个像素几成
float rIn(float d, float px) { return clamp(0.5 - d / max(px, 1e-4), 0.0, 1.0); }   // d<0＝里面
// 罗盘星：p、几米大、px → x＝浅色那半几成、y＝深色那半几成、z＝青铜线几成
vec3 rStar(vec2 p, float k, float px) {
  p /= k; px /= k; vec3 o = vec3(0.0); float a = atan(p.y, p.x), r = length(p);
  for (int i = 0; i < 2; i++) {   // 先短的四支、后长的四支（长的盖在上面）
    float h = i == 0 ? 0.7853982 : 0.0, b = a - h - floor((a - h) / 1.5707963 + 0.5) * 1.5707963, L = i == 0 ? 5.5 : 7.6; vec2 q = r * vec2(cos(b), abs(sin(b))), e = vec2(2.65, 1.10); if (i == 1) e = vec2(2.2, 0.92);
    vec2 n = normalize(vec2(e.y, L - e.x)); float d = dot(q - vec2(L, 0.0), n), in1 = rIn(d, px), s = rIn(-r * sin(b), px);
    o = mix(o, vec3(s, 1.0 - s, 0.0), in1); float ln = max(rLine(d, 0.034, px) * step(q.x, L), in1 * rLine(r * sin(b), 0.016, px)); o = mix(o, vec3(0.0, 0.0, 1.0), ln * step(r, L + 0.05));
  }
  float c = rIn(r - 0.95, px); o = mix(o, vec3(1.0, 0.0, 0.0), c); o = mix(o, vec3(0.0, 0.0, 1.0), max(rLine(r - 0.95, 0.05, px), rLine(r - 0.62, 0.022, px))); return o;
}
void rStone(vec3 wn) {
  vec2 p = vS.xy, gx = dFdx(p), gy = dFdy(p); float px = max(length(gx), length(gy)) * uPxK, ty = floor(vS.z + 0.5), id = floor(vS.w + 0.5), ps = px; vec2 fw = (abs(gx) + abs(gy)) * uPxK, d, e; vec3 tint = vec3(1.0), slate = vec3(0.40, 0.47, 0.55), pale = vec3(1.13, 1.12, 1.09); float inl = 0.0, wear = 0.0; rId = rH(vec2(id, 1.0));
  if (ty > 8.5) {   // 门前大圆广场（座标从圆心算）：所有的光芒收向大门；台阶前面一朵直径 29 米的大花窗；正中间一条长毯
    float r = length(p), th = atan(p.y, p.x), ax = abs(p.y); vec2 er = p / max(r, 1e-3), et = vec2(-er.y, er.x), m = p - vec2(61.2, 0.0), f; float mr = length(m); wear = exp(-p.y * p.y * 0.012);
    if (mr < 14.6) {
      float ma = atan(m.y, m.x), b0 = mr > 13.7 ? 13.7 : mr > 9.9 ? 9.9 : mr > 9.2 ? 9.2 : 0.0, h = mr > 13.7 ? 0.9 : mr > 9.9 ? 1.9 : mr > 9.2 ? 0.7 : 1.53, row = floor((mr - b0) / h), rm = b0 + (row + 0.5) * h, n = max(8.0, floor(TAUF * rm / 1.9)); vec2 mer = m / max(mr, 1e-3), met = vec2(-mer.y, mer.x);
      d = rRow(ma * rm, TAUF * rm / n, row + b0 * 3.1 + 120.0, 0.0, n); e = rEdge(d, px, 1.9); f = rEdge(vec2(mr - b0 - row * h, b0 + (row + 1.0) * h - mr), px, h); rJ = max(e.x, f.x); rB = met * e.y + mer * f.y; tint = pale; if (mr > 13.7 || (mr > 9.2 && mr < 9.9)) tint = slate;
      rJ *= step(mr, 14.47); inl = max(max(rLine(mr - 14.54, 0.06, px), rLine(mr - 13.7, 0.04, px)), max(rLine(mr - 9.9, 0.04, px), rLine(mr - 9.2, 0.04, px)));
      if (mr > 9.9 && mr < 13.7) {   // 一圈十二朵四瓣花
        float sa = TAUF / 12.0, b = ma - floor(ma / sa + 0.5) * sa; vec2 q = mr * vec2(cos(b), sin(b)) - vec2(11.8, 0.0); float l = length(q), c = rIn(l - 1.62, px), pet = 0.92 + 0.44 * cos(4.0 * atan(q.y, q.x)), g = rIn((l - pet) * 0.75, px); tint = mix(tint, slate, c); tint = mix(tint, pale * 1.05, g); inl = max(inl, max(rLine(l - 1.62, 0.036, px), rLine((l - pet) * 0.75, 0.022, px) * c)); rJ *= 1.0 - 0.75 * c;
        vec2 q2 = mr * vec2(cos(abs(b) - sa * 0.5), sin(abs(b) - sa * 0.5)); float l2 = min(length(q2 - vec2(12.95, 0.0)), length(q2 - vec2(10.55, 0.0))); tint = mix(tint, slate, rIn(l2 - 0.3, px)); inl = max(inl, rLine(l2 - 0.3, 0.02, px));
      } else if (mr < 9.2) { vec3 s = rStar(m, 1.14, px); tint = mix(tint, vec3(1.12, 0.90, 0.64), s.x); tint = mix(tint, slate * 0.92, s.y); rJ *= 1.0 - 0.65 * max(s.x, s.y); inl = max(inl, s.z); }
    } else if (ax < 4.6 && p.x > 40.0) { float row = floor(p.x / 1.15); d = rRow(p.y, 2.3, row + 40.0, 0.0, 0.0); e = rEdge(d, fw.y, 2.3); f = rEdge(vec2(p.x - row * 1.15, (row + 1.0) * 1.15 - p.x), fw.x, 1.15); rJ = max(e.x, f.x); rB = vec2(f.y, e.y); tint = ax > 3.9 ? slate : pale * 0.98; inl = max(rLine(ax - 3.9, 0.03, px), rLine(ax - 4.6, 0.03, px)); }
    else {
      float h = 1.45, row = floor(r / h), rm = (row + 0.5) * h, n = floor(TAUF * rm / 2.0); d = rRow(th * rm, TAUF * rm / n, row + 90.0, 0.32, n); e = rEdge(d, px, 2.0); f = rEdge(vec2(r - row * h, (row + 1.0) * h - r), px, h); rJ = max(e.x, f.x); rB = et * e.y + er * f.y;
      float k = floor((abs(th) - uCR.x) / uCR.y + 0.5), a0 = abs(th) - uCR.x - k * uCR.y, dd = abs(r * sin(a0)), wd = mix(0.14, 0.52, smoothstep(40.0, 64.0, r)), on = step(-2.5, k), ray = rIn(dd - wd, px) * on, sec = mod(floor((abs(th) - uCR.x) / uCR.y) + 8.0, 2.0); tint = mix(vec3(0.955, 0.95, 0.94), vec3(1.045, 1.04, 1.02), sec);
      float bw = r - 62.9, bb = rIn(abs(bw - 0.55) - 0.55, px) + rIn(abs(r - 46.6) - 0.35, px) * step(24.0, ax); tint = mix(tint, slate, max(ray, min(1.0, bb))); rJ *= 1.0 - 0.6 * ray; inl = max(max(rLine(bw, 0.03, px), rLine(bw - 1.1, 0.03, px)), rLine(dd - wd, 0.02, px) * on);
    }
    rJ *= 1.0 - inl; rB *= 1.0 - inl;
  }
  else if (ty > 7.5) { rM = 1.0; }
  else if (ty > 6.5) { rJ = 0.0; }
  else if (ty > 5.5) {   // 台阶
    d = rRow(p.x, 1.95, id, 0.5, 0.0); e = rEdge(d, fw.x, 1.95); rJ = e.x; rB.x = e.y; float v = p.y; bool riser = abs(wn.y) < 0.4; rO *= riser ? mix(1.0, 0.5, smoothstep(0.40, 0.56, v)) : mix(0.5, 1.0, smoothstep(0.0, 0.17, v)); wear = riser ? 0.0 : exp(-p.x * p.x * 0.05) * smoothstep(0.1, 0.35, v);
  } else if (ty > 4.5) { float h = 0.62, row = floor(p.y / h); d = rRow(p.x, 1.45, row + id * 13.0, 0.55, 0.0); e = rEdge(d, fw.x, 1.45); vec2 f = rEdge(vec2(p.y - row * h, (row + 1.0) * h - p.y), fw.y, h); rJ = max(e.x, f.x); rB = vec2(e.y, f.y); }
  else if (ty > 2.5) {   // 圆广场、码头、门前大广场
    float r = length(p), th = atan(p.y, p.x), k = 1.0, R1 = id < 0.5 ? 21.5 : id < 1.5 ? 23.5 : id < 2.5 ? 21.5 : 60.0; vec2 er = p / max(r, 1e-3), et = vec2(-er.y, er.x); wear = exp(-p.y * p.y * 0.035);
    if (ty > 3.5) { k = 1.2; R1 = 10.8; }
    float r0 = 9.0 * k, rin = 8.2 * k; bool field = false;
    if (id > 2.5 && ty < 3.5) { R1 = 12.6; }
    if (r < r0) {
      float q = (r - rin) * (r0 - r); if (r > rin) { float n = floor(TAUF * r0 / 1.7); d = rRow(th * r0, TAUF * r0 / n, 71.0, 0.2, n); e = rEdge(d, px, 1.7); rJ = e.x; rB = et * e.y; tint = slate; }
      else { float h = 1.3 * k, row = floor(r / h), rm = (row + 0.5) * h, n = max(6.0, floor(TAUF * rm / (1.5 * k))); d = rRow(th * rm, TAUF * rm / n, row + 30.0, 0.0, n); e = rEdge(d, px, 1.5); vec2 f = rEdge(vec2(r - row * h, (row + 1.0) * h - r), px, h); rJ = max(e.x, f.x); rB = et * e.y + er * f.y; tint = pale; vec3 s = rStar(p, k, px); tint = mix(tint, vec3(1.12, 0.90, 0.64), s.x); tint = mix(tint, slate * 0.92, s.y); rJ *= 1.0 - 0.65 * max(s.x, s.y); inl = s.z; }
      inl = max(inl, max(rLine(r - rin, 0.03, px), rLine(r - r0, 0.03, px)));
    } else if (r < R1) {   // 一圈圈往外放射的石板
      float N = floor((R1 - r0) / 1.25 + 0.5), h = (R1 - r0) / N, row = floor((r - r0) / h), rm = r0 + (row + 0.5) * h, n = floor(TAUF * rm / 1.75); bool rim = row > N - 1.5 && !(ty > 3.5) && id < 2.5; d = rRow(th * rm, TAUF * rm / n, row + id * 17.0, rim ? 0.0 : 0.35, n); e = rEdge(d, px, 1.7); vec2 f = rEdge(vec2(r - r0 - row * h, r0 + (row + 1.0) * h - r), px, h); rJ = max(e.x, f.x); rB = et * e.y + er * f.y; if (rim) tint = vec3(0.86, 0.84, 0.80);
      if (id < 2.5 || ty > 3.5) inl = max(inl, rLine(r - (R1 - h), 0.025, px));
    } else field = true;
    if (field) {   // 圆外面：斜着铺的大方石；正中间一条长毯
      float ax = abs(p.y); if (ty > 3.5 && ax < 5.6) { float h = 1.4, row = floor(p.x / h); d = rRow(p.y, 2.24, row + 40.0, 0.0, 0.0); e = rEdge(d, fw.y, 2.24); vec2 f = rEdge(vec2(p.x - row * h, (row + 1.0) * h - p.x), fw.x, h); rJ = max(e.x, f.x); rB = vec2(f.y, e.y); tint = ax > 4.9 ? slate : vec3(0.92, 0.90, 0.87); inl = max(rLine(ax - 4.9, 0.025, px), rLine(ax - 5.6, 0.025, px)); }
      else { vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.70710678; float h = 1.6, row = floor(q.y / h), c = floor(q.x / h); rId = rH(vec2(c, row)); e = rEdge(vec2(q.x - c * h, (c + 1.0) * h - q.x), px, h); vec2 f = rEdge(vec2(q.y - row * h, (row + 1.0) * h - q.y), px, h); rJ = max(e.x, f.x); rB = (vec2(1.0, 1.0) * e.y + vec2(-1.0, 1.0) * f.y) * 0.70710678; tint = mod(c + row, 2.0) < 0.5 ? vec3(0.95, 0.94, 0.92) : vec3(1.05, 1.04, 1.01); }
      if (r < R1 + 0.6) inl = max(inl, rLine(r - R1, 0.03, px));
    }
    rJ *= 1.0 - inl; rB *= 1.0 - inl;
  } else if (ty > 1.5) { float h = 0.85, row = floor(p.y / h); d = rRow(p.x, 1.83, row + id * 13.0, 0.45, 0.0); e = rEdge(d, fw.x, 1.83); vec2 f = rEdge(vec2(p.y - row * h, (row + 1.0) * h - p.y), fw.y, h); rJ = max(e.x, f.x); rB = vec2(e.y, f.y); wear = exp(-p.x * p.x * 0.05); }
  else if (ty > 0.5) { d = rRow(p.x, 2.15, id, 0.3, 0.0); e = rEdge(d, fw.x, 2.15); rJ = e.x; rB.x = e.y; }
  // 石灰岩：每块各取贴图的一小块、转个方向
  float a = floor(rId * 4.0), g = rId * 57.31; vec2 c2 = a < 0.5 ? vec2(1.0, 0.0) : a < 1.5 ? vec2(0.0, 1.0) : a < 2.5 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0); mat2 Q = mat2(c2.x, c2.y, -c2.y, c2.x) * 0.41666667; vec2 u = Q * p + vec2(fract(g), fract(g * 7.7)); vec2 ux = Q * gx * uPxK, uy = Q * gy * uPxK;
  vec3 A = textureGrad(uLA, u, ux, uy).rgb, Nn = textureGrad(uLN, u, ux, uy).rgb; vec2 mq = ty > 4.5 && ty < 5.5 ? vec2(p.x * 0.17 + id * 0.37, p.y * 0.021) : ty < 1.5 || (ty > 7.5 && ty < 8.5) ? p * vec2(0.09, 0.035) + id * 0.137 : vTkP.xz * 0.031; vec3 big = textureGrad(uLA, mq, dFdx(mq), dFdy(mq)).rgb;
  vec3 mean = vec3(0.5579, 0.4925, 0.3967); float nk = 1.0 - smoothstep(0.006, 0.03, px); rT = transpose(mat2(c2.x, c2.y, -c2.y, c2.x)) * ((Nn.xy * 2.0 - 1.0) * vec2(1.0, -1.0)) * nk; rR = Nn.z;
  float m = dot(big / mean, vec3(0.333)), v = fract(g * 3.3), old = step(0.93, fract(g * 11.1)); A = mix(vec3(1.0), A / mean, 0.95);
  rC = A * tint * mix(0.84, 1.12, v) * mix(vec3(1.03, 1.0, 0.95), vec3(0.985, 1.0, 1.02), fract(g * 5.1)) * mix(vec3(1.0), vec3(0.74, 0.73, 0.72), old) * mix(0.72, 1.18, smoothstep(0.86, 1.13, m));
  // 缝里的土和青苔；背阴的墙脚、朝天的老石头上也有一点
  float ms = smoothstep(0.98, 1.10, big.g / big.r * 1.13 + 0.06 * (v - 0.5)); vec3 dirt = mix(vec3(0.30, 0.27, 0.22), vec3(0.20, 0.27, 0.10), ms);
  rC = mix(rC, dirt, rJ * 0.86); float lich = (1.0 - rO) * 0.55 * ms * (1.0 - rM); rC = mix(rC, rC * vec3(0.62, 0.72, 0.40), lich); rO *= 1.0 - 0.6 * rJ; rR = mix(rR, 0.95, rJ); rC *= mix(1.0, 1.09, wear); rR = mix(rR, rR * 0.76, wear * (1.0 - rJ));
  if (inl > 0.0) { rC = mix(rC, vec3(0.86, 0.60, 0.27) / vec3(0.539, 0.468, 0.342), inl); rM = inl * 0.62; rR = mix(rR, 0.40, inl); }
  if (ty > 7.5 && ty < 8.5) { float w = smoothstep(0.9, 1.12, m); rC = mix(vec3(0.62, 0.92, 0.9), vec3(1.25, 1.12, 0.95), w) * mix(0.8, 1.1, v); rM = mix(0.55, 0.95, w); rR = mix(0.62, 0.36, w); rT *= 0.35; }   // 青铜：凹处有一点铜绿
  // 门前大广场：地上烤好的明暗；石板凹的地方积一层水，越靠近两道大瀑布越湿
  { vec2 ax = cwAx(vTkP.xz - vec2(TWXZ)); if (ax.x < 243.0 && vTkP.y > CTY - 1.0) {
    vec3 ca = texture2D(uCAO, vec2(abs(ax.y), ax.x - 158.0) / 84.0).rgb; float up = step(0.6, wn.y); rO *= ca.r * ca.r * mix(1.0, 1.1, up);
    if (up > 0.5 && (ty > 8.5 || (ty > 3.5 && ty < 4.5) || (ty > 1.5 && ty < 2.5))) { float nf = 1.0 - smoothstep(14.0, 50.0, length(vec2(ax.x - 160.0, abs(ax.y) - 93.0))), g2 = rNz(ax * 0.17 + 3.0) * 0.62 + rNz(ax * 0.55 + 9.0) * 0.26 + rNz(ax * 1.9) * 0.12; float lv = g2 + 0.26 * nf + 0.10 * ca.g + 0.05 * rJ - 0.05 * (v - 0.5); float damp = smoothstep(0.60, 0.72, lv); rW = smoothstep(0.715, 0.75, lv); rC *= mix(1.0, 0.72, damp) * mix(1.0, 0.72, rW); rR = mix(mix(rR, rR * 0.62, damp), 0.06, rW); rB *= 1.0 - 0.92 * rW; rT *= 1.0 - 0.96 * rW; }
  } }
  // 水边：湿的、长绿藻
  float wl = 1.0 - smoothstep(0.35, 1.0, vTkP.y + (m - 1.0) * 1.4); if (wl > 0.0 && vTkP.y < 3.0) { rC *= mix(vec3(1.0), vec3(0.42, 0.47, 0.36), wl); rR = mix(rR, 0.34, wl); }
}
vec3 rBump(vec3 eye, vec3 N, vec2 b) { vec2 s0 = dFdx(vS.xy), s1 = dFdy(vS.xy); vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N); }
`.replace(/TAUF/g, '6.2831853');
export function roadMat({ base = new URL('./textures/', import.meta.url).href, half = false } = {}) {
  const L = new THREE.TextureLoader(), T = (n, srgb) => { const t = L.load(base + n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = half ? 4 : 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }, U = { uLA: { value: T('lr_a.webp', true) }, uLN: { value: T('lr_n.webp', false) }, uPxK: PXK, uCR: { value: new THREE.Vector2(RING.a0, RING.da) }, uCAO: { value: null } }; { const c = T('lq_floor.webp', false); c.flipY = false; c.wrapS = c.wrapT = THREE.ClampToEdgeWrapping; U.uCAO.value = c; }
  const m = new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.85, metalness: 1 }); m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; varying vec4 vS; varying vec3 vTkP; varying vec3 vRn;').replace('#include <project_vertex>', '#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vS = aS; vRn = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRn;\n' + PXK_GLSL + REFL + GLSL.replace('TWXZ', TW.x.toFixed(1) + ', ' + TW.z.toFixed(1)).replace('CTY', COURT.y.toFixed(3)))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + REFL_LIT)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nif (rW > 0.02) { vec3 rr = reflect(normalize(vTkP - cameraPosition), normalize((vec4(normal, 0.0) * viewMatrix).xyz)), n2; rr.y = max(rr.y, 0.002); vec4 h = cwHit(vTkP, normalize(rr), n2); if (h.a > 0.0) radiance = mix(radiance, cwLit(h, n2, (iblIrradiance + irradiance) * RECIPROCAL_PI, radiance), rW); }   // 积水里照得出塔和回廊\n#endif')
      .replace('#include <roughnessmap_fragment>', 'rO = vColor.a; rStone(normalize(vRn)); diffuseColor.rgb *= rC;\n#include <roughnessmap_fragment>\nroughnessFactor = clamp(rR, rW > 0.02 ? 0.05 : 0.2, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = rM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = rBump(-vViewPosition, normal, rB * 0.85 + rT * 0.9);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= rO; reflectedLight.indirectSpecular *= rO * rO; reflectedLight.directDiffuse *= mix(1.0, rO, 0.3);');
  };
  m.customProgramCacheKey = () => 'labroad3'; return m;
}

// ───────── 放进场景 ─────────
export function buildLabRoad(ctx) {
  const { scene, nightLit, NIGHT, LAMP_WARM, v } = ctx, mat = nightLit(roadMat({ half: ctx.half })), G = ctx.geo || labRoadGeo(ctx.lo), solids = [];
  // 远的：五块合成一张（650 米外只画这一张）
  const join = (L) => { const n = L.reduce((s, g) => s + g.attributes.position.count, 0), o = new THREE.BufferGeometry(), ix = []; for (const k of ['position', 'normal', 'color', 'aS']) { const a0 = L[0].attributes[k], A = new a0.array.constructor(n * a0.itemSize); let q = 0; for (const g of L) { A.set(g.attributes[k].array, q); q += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(A, a0.itemSize, a0.normalized)); } let b = 0; for (const g of L) { for (const i of g.index.array) ix.push(i + b); b += g.attributes.position.count; } o.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(ix, 1) : new THREE.Uint16BufferAttribute(ix, 1)); o.computeBoundingSphere(); return o; };
  const mk = (g, cast) => { const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; scene.add(m); return m; };
  const far = mk(join(G.floor.map((q, i) => join([q[2], G.solid[i][2]]))), true); far.visible = true; far.name = 'labroad-far';
  const F = G.floor.map((q, i) => q.map((g, k) => { const m = mk(g, false); m.name = 'labroad-f' + i + '-' + k; return m; })), S = G.solid.map((q, i) => q.map((g, k) => { const m = mk(g, true); m.name = 'labroad-s' + i + '-' + k; return m; })); let ready = false;
  ctx.near(900, async () => { const all = new THREE.Group(); for (const q of [F, S]) all.add(new THREE.Mesh(q[0][0].geometry, mat)); all.children.forEach((m) => { m.receiveShadow = m.castShadow = true; }); await ctx.compile(all); ready = true; if (ctx.dirty) ctx.dirty(); });
  // 灯、火盆
  for (const [s, y, t, h] of LAMPS) { const [x, z] = at(s, t), yc = y + POST + 0.34, yaw = AX.a + h; NIGHT.halos.push([x, yc, z, 2.7, LAMP_WARM, { k: 'lab', yaw, s: 1.15, v, zone: v }]); NIGHT.fix.push({ k: 'lab', x, y: yc, z, yaw, s: 1.15, v }); }
  for (const [s, y, t, h, k] of COURT_LAMPS) { const [x, z] = at(s, t), yaw = AX.a + h; NIGHT.halos.push([x, y, z, 2.7 * k, '#FFC78A', { k: 'lab', yaw, s: k, v, zone: v }]); NIGHT.fix.push({ k: 'lab', x, y, z, yaw, s: k, v }); }
  for (const [s, y, t, k, m = 1] of FIRES) { const [x, z] = at(s, t); NIGHT.halos.push([x, y + k * 1.0 + 1.05 * m, z, 6 * m, '#FFBE82', { k: 'fire', s: m, v, zone: v }]); }   // m＝火放大几倍
  // 挡人的
  const block = (fr, s, t, w, d, top) => { const [a, b, h] = fr(s, t), [x, z] = at(a, b); solids.push({ x, z, r: hypot(w, d) / 2 + 0.4, h: { x, z, w: d, d: w, yaw: AX.a + h + PI / 2, top } }); };
  for (const { s, t, w } of PEDS) { const [x, z] = at(s, t); solids.push({ x, z, r: w * 1.08 }); } solids.push(...courtBlocks());
  for (const A of ARCH) for (const sd of [-1, 1]) { const F = archF(A.f); block(F, A.s, sd * 7.65, 5.8, 2.6, A.y + 21); block(F, A.s, sd * 10.15, 7.7, 3.3, A.y + 21); }
  const water = courtWater(ctx), hall = buildLabHall({ ...ctx, lite: G.hall }); let top = null; const land = () => top || (top = labLandTop(ctx.land().geometry.attributes.position)), cam = ctx.camera, near = [-1, -1, -1, -1, -1];
  const D = (i, s, t, y) => { let b = 1e9; for (const [a, c, h, r] of SPOTS[i]) b = min(b, hypot(s - a, t - c, y - h) - r); return b; };
  return {
    solids, wet: (x, z) => courtWet(x, z), deck: (x, z) => { const [s, t] = toAxis(x, z); if (s < 100 || abs(t) > 130) return null; const y = roadTop(s, t); return y !== null ? y : s < HARBOR.s0 + 15 && paved(s, t)[0] < 14 ? land()(x, z) : null; },
    update(dt, tm, d) {
      const on = ready && d < 900; if (LF.show(far, !on)) ctx.dirty(); water.visible = d < 900; if (water.visible) water.userData.tick(tm); hall.update(dt, on, d); const c = cam.position, [s, t] = toAxis(c.x, c.z);
      for (let i = 0; i < 5; i++) { let q = -1; if (on) { const e = D(i, s, t, c.y), k = near[i]; q = e < (k === 0 ? 78 : 66) ? 0 : e < (k === 1 ? 290 : 260) ? 1 : 2; } if (q === near[i]) continue; near[i] = q; for (let k = 0; k < 3; k++) { LF.show(F[i][k], k === q); LF.show(S[i][k], k === q); } }
    },
    probe: () => ({ hall: hall.probe(), near: [...near], tris: { floor: G.floor.map((q) => q.map((g) => g.index.count / 3)), solid: G.solid.map((q) => q.map((g) => g.index.count / 3)), far: far.geometry.index.count / 3 } }),
  };
}
