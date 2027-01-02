// bronze.js — 迷宮區的大门：共用的「守層 Boss 房青銅雙開巨門（每層迷宮終點標配）」（2026-12-26）
//   来源：asset_id landmark_boss_room_bronze_doors（docs/shared/models/landmarks/ 的 .glb 和 previews/ 的预览图，CC BY-SA 4.0；这里是改作，同样 CC BY-SA 4.0）
//   那个模型是一整块（11.7 万个三角面、门扇不能开、贴图 1024）；我们的门洞有 19～23 米高，直接放会糊。所以照它量出来的断面重新砌（约 5 千个三角面），左右门扇分开、可以打开；
//   贴图从它的预览图做的（同一扇门的正面照，花纹比模型清楚）：textures/gate_c.webp 颜色、gate_n.webp 凹凸、gate_m.webp 红＝角落多暗 绿＝粗糙 蓝＝金属；gate_lion.bin＝模型上的狮子头
//   迷宮區门口（map.js 的门楼）和守层王的房间（bossroom.js）用同一扇：outerGate()、innerGate()。单位：门自己的单位（全高 1.76），摆的时候再放大；原点＝门扇正下方的地面，朝 +Z 是看的人
import { floorFetch } from './files.js';
import * as THREE from 'three';
const { PI, sin, cos, abs, min, max, hypot } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const GATE = { id: 'landmark_boss_room_bronze_doors', Y0: 0.066, R: 0.4275, C: 1.107, H: 1.768, W: 0.79, Z: 0.27 };   // Y0＝贴图里地面在哪、R＝门洞半宽、C＝拱从哪里开始弯、H＝全高、W＝半宽、Z＝门框比门扇凸出多少
const { Y0, R: RI, C: CY } = GATE, UV = (x, y) => [(x + 0.8) / 1.6, (y - 0.05875) / 1.78125];

const CUT = [0, 0.1, 0.2];   // 侧面的贴图在这几个深浅折返
// 收集三角形：每个面自己的法线（硬边）；dir＝大概朝哪（自己把正反面转对）
function bag() {
  const P = [], N = [], U = [], A = [], I = []; const put = (p, n, u, a) => { P.push(p[0], p[1] - Y0, p[2]); N.push(...n); U.push(...u); A.push(a); return P.length / 3 - 1; };
  const quad = (a, b, c, d, dir, uv, ao) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let l = hypot(...n); if (l < 1e-9) { const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]]; l = hypot(...n); if (l < 1e-9) return; } const f = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0 ? -1 : 1; n = n.map((q) => (q / l) * f); const q = [a, b, c, d].map((p) => put(p, n, uv(p), ao(p))); if (f > 0) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); };
  const geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aAo', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); return g; };
  // 侧面（只有深浅在变的面，a、d 在里、b、c 在外）：在贴图折返的深浅切开，石纹才不会被拉长
  const slab = (a, b, c, d, dir, uv, ao) => { let p = a, q = d; for (const z of CUT) { if (z < max(a[2], d[2]) + 1e-4 || z > min(b[2], c[2]) - 1e-4) continue; const k = (z - a[2]) / (b[2] - a[2]), j = (z - d[2]) / (c[2] - d[2]), m = [mix(a[0], b[0], k), mix(a[1], b[1], k), z], n = [mix(d[0], c[0], j), mix(d[1], c[1], j), z]; quad(p, m, n, q, dir, uv, ao); p = m; q = n; } quad(p, b, c, q, dir, uv, ao); };
  return { P, N, U, A, I, put, quad, slab, geo };
}
const flatUV = (p) => UV(p[0], p[1]), fold = (v, w) => { const k = ((v % (2 * w)) + 2 * w) % (2 * w); return k < w ? k : 2 * w - k; };
const sideUV = (s) => (p) => UV(s * (0.632 + fold(p[2] + 0.1, 0.10)), p[1]);                       // 侧面借柱子正面的石头（同一层的石缝会接着转过去）
const deep = (p) => mix(0.42, 1, ss(-0.02, 0.21, p[2]));                                            // 越往门洞里越暗

// ───────── 石头门框 ─────────
// 柱子每一层往外凸多少 [高, 凸]：照预览图的线条（柱脚、柱身、颈圈、柱头）
const PIER = [[Y0, .036], [.143, .036], [.1435, .024], [.2506, .024], [.252, .034], [.262, .037], [.274, .034], [.283, .016], [.298, .014], [.303, .024], [.313, .026], [.323, .024], [.330, .012], [.3475, .010], [.348, 0], [.990, 0], [.9937, .010], [1.0005, .013], [1.0073, .010], [1.0076, .002], [1.0610, .002], [1.0617, .010], [1.0730, .015], [1.0844, .021], [1.0846, .014], [1.0905, .014], [1.0909, .032], [1.1179, .036]];
export function frameGeo(lo = false) {
  const B = bag(), Z1 = 0.23;
  for (const s of [-1, 1]) {
    const sd = sideUV(s), xi = (d) => s * (0.6225 - 0.55 * d), xo = (d) => s * (0.7465 + d);
    for (let i = 0; i + 1 < PIER.length; i++) { const [a, d] = PIER[i], [b, e] = PIER[i + 1];
      B.quad([xi(d), a, Z1 + d], [xo(d), a, Z1 + d], [xo(e), b, Z1 + e], [xi(e), b, Z1 + e], [0, 0, 1], flatUV, deep); B.slab([xi(d), a, 0.10], [xi(d), a, Z1 + d], [xi(e), b, Z1 + e], [xi(e), b, 0.10], [-s, 0, 0], sd, deep); B.slab([xo(d), a, -0.10], [xo(d), a, Z1 + d], [xo(e), b, Z1 + e], [xo(e), b, -0.10], [s, 0, 0], sd, () => 1); }
    B.quad([xi(.036), 1.1179, -0.05], [xo(.036), 1.1179, -0.05], [xo(.036), 1.1179, Z1 + .036], [xi(.036), 1.1179, Z1 + .036], [0, 1, 0], (p) => UV(s * (0.632 + fold(p[2], 0.1)), 0.8 + abs(p[0]) * 0.3), () => 1);
    // 门洞旁边平平的那一条、两根细柱子后面的底
    const strip = (x0, x1, z, y0, y1) => B.quad([s * x0, y0, z], [s * x1, y0, z], [s * x1, y1, z], [s * x0, y1, z], [0, 0, 1], flatUV, deep), wall = (x, z0, z1, y0, y1, dir) => B.slab([s * x, y0, z0], [s * x, y0, z1], [s * x, y1, z1], [s * x, y1, z0], [dir * s, 0, 0], sd, deep);
    for (const [y0, y1] of [[Y0, 0.6], [0.6, 1.1179]]) { wall(RI, 0.0, 0.112, y0, y1, -1); strip(RI, 0.4926, 0.112, y0, y1); strip(0.4926, 0.5400, 0.126, y0, y1); strip(0.5400, 0.6260, 0.142, y0, y1); wall(0.4926, 0.112, 0.126, y0, y1, -1); wall(0.5400, 0.126, 0.142, y0, y1, -1); }   /* 两个小台阶的侧面：没有的话斜着看会看穿到后面 */
    // 两根细柱子：[中心, 半径, 圆心多深]；每一层粗几倍
    const SH = [[.161, 1.10], [.2506, 1.10], [.252, 1.42], [.262, 1.50], [.274, 1.42], [.283, 1.08], [.298, 1.06], [.303, 1.28], [.313, 1.32], [.323, 1.28], [.330, 1.06], [.341, 1.0], [.990, 1.0], [.9937, 1.16], [1.0005, 1.22], [1.0073, 1.16], [1.0076, 1.02], [1.030, 1.10], [1.061, 1.40]], n = lo ? 4 : 7;
    for (const [c, r, z] of [[0.5110, 0.0200, 0.133], [0.5795, 0.0338, 0.146]]) { for (let i = 0; i + 1 < SH.length; i++) { const [a, k] = SH[i], [b, q] = SH[i + 1], ny = (k - q) * r / max(1e-4, b - a), m = hypot(1, min(4, max(-4, ny))), row = (y, f) => Array.from({ length: n + 1 }, (_, j) => { const t = mix(PI, 0, j / n), x = s * (c + cos(t) * r * f), w = z + sin(t) * r * f; return B.put([x, y, w], [s * cos(t) / m, min(4, max(-4, ny)) / m, sin(t) / m], UV(x, y), mix(0.55, 1, sin(t)) * deep([0, 0, w])); }), p0 = row(a, k), p1 = row(b, q); for (let j = 0; j < n; j++) { const t = [p0[j], p0[j + 1], p1[j + 1], p1[j]]; if (s > 0) B.I.push(t[0], t[1], t[2], t[0], t[2], t[3]); else B.I.push(t[0], t[2], t[1], t[0], t[3], t[2]); } } }
    // 细柱子的方脚、柱头上的方块
    const block = (x0, x1, z, y0, y1, top) => { strip(x0, x1, z, y0, y1); wall(x0, 0.10, z, y0, y1, -1); wall(x1, 0.10, z, y0, y1, 1); if (top) B.quad([s * x0, y1, 0.10], [s * x1, y1, 0.10], [s * x1, y1, z], [s * x0, y1, z], [0, 1, 0], (p) => UV(p[0], y1 - 0.004 - (z - p[2]) * 0.2), deep); else B.quad([s * x0, y0, 0.10], [s * x1, y0, 0.10], [s * x1, y0, z], [s * x0, y0, z], [0, -1, 0], (p) => UV(p[0], y0 + 0.004 + (z - p[2]) * 0.2), () => 0.45); };
    block(0.4690, 0.5185, 0.166, Y0, 0.161, 1); block(0.5215, 0.6010, 0.190, Y0, 0.161, 1);
    for (const [y0, y1, o] of [[1.0617, 1.0844, 0], [1.0846, 1.0905, -0.006], [1.0909, 1.1179, 0.012]]) { block(0.4790 - o, 0.5215, 0.164 + o, y0, y1, 0); block(0.5240 - o * 0.4, 0.6040, 0.192 + o, y0, y1, 0); }
  }
  // 拱：断面 [离中心多远, 多深]，绕半圈；圆的那一段另外给平滑的法线
  const roll = (c, r, z, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a0, a1, i / n); return [c + cos(t) * r, z + sin(t) * r, cos(t), sin(t)]; }), NA = lo ? 24 : 44;
  const prof = [[[RI, 0.0], [RI, 0.097]], [[RI, 0.097], [0.470, 0.112]], [[0.470, 0.112], [0.487, 0.128]], roll(0.5045, 0.0175, 0.143, PI, 0, lo ? 3 : 6), [[0.522, 0.143], [0.522, 0.118]], [[0.522, 0.118], [0.607, 0.118]], [[0.607, 0.118], [0.607, 0.232]], [[0.607, 0.232], [0.615, 0.241]], [[0.615, 0.241], [0.718, 0.241]], [[0.718, 0.241], [0.7255, 0.232]], [[0.7255, 0.232], [0.7255, -0.10]]].map((L) => (L.length === 2 && abs(L[1][0] - L[0][0]) < 1e-6 ? [L[0], ...CUT.filter((z) => z > min(L[0][1], L[1][1]) + 1e-4 && z < max(L[0][1], L[1][1]) - 1e-4).sort((p, q) => (L[1][1] > L[0][1] ? p - q : q - p)).map((z) => [L[0][0], z]), L[1]] : L));
  for (const L of prof) for (let i = 0; i + 1 < L.length; i++) { const p = L[i], q = L[i + 1], dr = q[0] - p[0], dz = q[1] - p[1], l = hypot(dr, dz) || 1, n0 = p.length > 2 ? [p[2], p[3]] : [-dz / l, dr / l], n1 = p.length > 2 ? [q[2], q[3]] : n0, turn = p.length < 3 && (dr < 1e-6 && dz < 0) ? -1 : 1, side = abs(dr) < 1e-6; let a0 = 0, b0 = 0;
    for (let j = 0; j <= NA; j++) { const t = (j / NA) * PI, c = cos(t), e = sin(t), mk = (m, n) => { const x = c * m[0], y = CY + e * m[0], uv = side ? UV((c < 0 ? -1 : 1) * (0.632 + fold(m[1] + 0.1, 0.10)), 0.40 + fold(t * m[0], 0.5)) : UV(x, y); return B.put([x, y, m[1]], [c * n[0], e * n[0], n[1]], uv, deep([0, 0, m[1]]) * (m[1] < 0.13 && m[0] > 0.52 && m[0] < 0.61 ? 0.7 : 1)); }, a = mk(p, n0), b = mk(q, n1); if (j) { if (turn) B.I.push(a0, a, b, a0, b, b0); } a0 = a; b0 = b; } }
  // 拱里九个小石托（照预览图的位置）
  for (const [deg, r] of [[90, .558], [71.9, .565], [52.9, .572], [35.9, .585], [15.8, .585], [108.1, .565], [127.1, .572], [144.1, .585], [164.2, .585]]) { const t = deg / 180 * PI, c = cos(t), e = sin(t), at = (u, v, z) => [c * (r + v) - e * u, CY + e * (r + v) + c * u, z], w = 0.027, w2 = 0.020, F = [[-w2, -0.036, 0.150], [w2, -0.036, 0.150], [w, 0.012, 0.196], [w, 0.034, 0.200], [-w, 0.034, 0.200], [-w, 0.012, 0.196]].map((q) => at(...q)), K = [[-w2, -0.036, 0.11], [w2, -0.036, 0.11], [w, 0.012, 0.11], [w, 0.034, 0.11], [-w, 0.034, 0.11], [-w, 0.012, 0.11]].map((q) => at(...q));
    B.quad(F[0], F[1], F[2], F[5], [0, 0, 1], flatUV, () => 0.95); B.quad(F[5], F[2], F[3], F[4], [0, 0, 1], flatUV, () => 1); B.quad(K[0], K[1], F[1], F[0], [-c, -e, 0], flatUV, () => 0.5); for (const [i, j, sg] of [[1, 2, 1], [2, 3, 1], [5, 0, -1], [4, 5, -1]]) B.quad(K[i], K[j], F[j], F[i], [-e * sg, c * sg, 0], flatUV, () => 0.6); }
  return B.geo();
}

// ───────── 门扇：s＝-1 左、1 右；原点挪到门轴 ─────────
export function leafGeo(s, lion, lo = false) {
  const B = bag(), R = RI + 0.012, n = lo ? 10 : 18, arc = (r) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(PI / 2, 0, i / n); return [cos(t) * r, CY + sin(t) * r]; }), Z0 = 0.010, Z1 = 0.029, back = -0.045, iron = (p) => UV(s * (0.010 + fold(p[2] + 0.05, 0.035)), 0.66 + fold(p[1] * 0.6 + abs(p[0]) * 0.6, 0.30)), one = () => 1;
  const V2 = (L) => L.map(([x, y]) => new THREE.Vector2(x * s, y)), face = (out, holes, z) => { let O = V2(out), H = holes.map(V2); if (THREE.ShapeUtils.area(O) < 0) O = O.reverse(); H = H.map((h) => (THREE.ShapeUtils.area(h) > 0 ? h.reverse() : h)); const all = [...O, ...H.flat()], id = all.map((q) => B.put([q.x, q.y, z], [0, 0, 1], UV(q.x, q.y), 1)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(O, H)) B.I.push(id[a], id[b], id[c]); };
  const G0 = 0.0012, outline = [[G0, CY + R], ...arc(R).slice(1), [R, Y0], [G0, Y0]], x0 = 0.0535, x1 = 0.3775, ra = 0.3700, a1 = Math.acos(x0 / ra), T = [[x0, 1.1020], [x1 - 0.008, 1.1020], ...Array.from({ length: n + 1 }, (_, i) => { const t = mix(0.0, a1, i / n); return [cos(t) * ra, CY + sin(t) * ra]; })], M = [[x0, 0.4070], [x1, 0.4070], [x1, 1.0520], [x0, 1.0520]], Bt = [[x0, 0.1210], [x1, 0.1210], [x1, 0.3570], [x0, 0.3570]];
  face(outline, [T, M, Bt], Z1); face(outline, [], Z0);
  // 铁框的边：斜斜一小条，光才抓得到
  const rim = (L, z0, z1, inw) => { const c = L.reduce((q, p) => [q[0] + p[0] / L.length, q[1] + p[1] / L.length], [0, 0]); for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = [b[1] - a[1], a[0] - b[0]], f = ((c[0] - m[0]) * d[0] + (c[1] - m[1]) * d[1] > 0 ? 1 : -1) * inw; B.quad([a[0] * s, a[1], z0], [b[0] * s, b[1], z0], [b[0] * s, b[1], z1], [a[0] * s, a[1], z1], [d[0] * f * s, d[1] * f, 0], iron, inw > 0 ? () => 0.62 : one); } };
  for (const L of [T, M, Bt]) rim(L, Z0, Z1, 1); rim(outline, back, Z1, -1); { const O = V2(outline), id = O.map((q) => B.put([q.x, q.y, back], [0, 0, -1], iron([q.x, q.y, back]), 0.8)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(O, [])) B.I.push(id[a], id[c], id[b]); }
  // 门闩：两块铁板、两个扣、一根横的（横的跟着左边那扇）
  const box = (xa, xb, ya, yb, z0, z1) => { const uv = (p) => UV(p[0], p[1]); B.quad([xa, ya, z1], [xb, ya, z1], [xb, yb, z1], [xa, yb, z1], [0, 0, 1], uv, one); for (const [x, d] of [[xa, -1], [xb, 1]]) B.quad([x, ya, z0], [x, ya, z1], [x, yb, z1], [x, yb, z0], [d, 0, 0], uv, () => 0.7); for (const [y, d] of [[ya, -1], [yb, 1]]) B.quad([xa, y, z0], [xb, y, z0], [xb, y, z1], [xa, y, z1], [0, d, 0], uv, () => (d > 0 ? 0.9 : 0.5)); };
  if (s < 0) { box(-0.0805, -0.0015, 0.5110, 0.6145, Z1, 0.034); box(-0.0430, -0.0190, 0.5060, 0.6165, 0.033, 0.040); box(-0.0425, -0.0195, 0.5360, 0.5870, 0.039, 0.060); box(-0.0625, 0.0480, 0.5470, 0.5795, 0.034, 0.051); } else { box(0.0015, 0.0820, 0.5110, 0.6145, Z1, 0.034); box(0.0185, 0.0425, 0.5060, 0.6165, 0.033, 0.040); box(0.0190, 0.0420, 0.5360, 0.5870, 0.039, 0.060); }
  // 狮子头（模型上的）、咬着的铁环
  if (lion) { const { P, N, I } = lion, b = B.P.length / 3, f = s > 0 ? -1 : 1; for (let i = 0; i < P.length; i += 3) { const x = P[i] * f, y = P[i + 1]; B.P.push(x, y - Y0, P[i + 2]); B.N.push(N[i] * f, N[i + 1], N[i + 2]); B.U.push(...UV(x, y)); B.A.push(mix(0.6, 1, ss(0.01, 0.05, P[i + 2]))); } for (let i = 0; i < I.length; i += 3) f > 0 ? B.I.push(b + I[i], b + I[i + 1], b + I[i + 2]) : B.I.push(b + I[i], b + I[i + 2], b + I[i + 1]); }
  { const cx = s * 0.2180, cy = 0.6625, r = 0.0545, q = 0.0072, na = lo ? 16 : 30, nb = lo ? 5 : 8, a0 = 0.36, a1 = TAU - 0.36, row = []; for (let i = 0; i <= na; i++) { const t = mix(a0, a1, i / na), c = sin(t), e = cos(t), y = cy + e * r, z = mix(0.056, 0.076, ss(-1, 1, e)), v = []; for (let j = 0; j <= nb; j++) { const k = (j / nb) * TAU, n = [cos(k) * c, cos(k) * e, sin(k)]; v.push(B.put([cx + c * r + n[0] * q, y + n[1] * q, z + n[2] * q], n, UV(s * (0.012 + 0.030 * (j / nb)), 0.70 + 0.25 * fold(i / na, 0.5)), mix(0.55, 1, (n[2] + 1) / 2))); } row.push(v); if (i) for (let j = 0; j < nb; j++) { const [a, b, c2, d] = [row[i - 1][j], row[i - 1][j + 1], row[i][j + 1], row[i][j]]; B.I.push(a, b, c2, a, c2, d); } }
    box(cx - 0.0085, cx + 0.0085, 0.5930, 0.6170, 0.045, 0.067); }
  for (let i = 0; i < B.A.length; i++) B.A[i] += 2; const g = B.geo(); g.translate(-s * RI, 0, 0); return g;   // +2＝门扇（着色器用来分）
}
export function readLion(buf) { const h = new Uint16Array(buf, 0, 2), n = h[0], m = h[1], p = new Int16Array(buf, 4, n * 3), q = new Int8Array(buf, 4 + n * 6, n * 3), o = 4 + n * 9 + ((4 - ((4 + n * 9) % 4)) % 4); return { P: Float32Array.from(p, (v) => v / 32767), N: Float32Array.from(q, (v) => v / 127), I: new Uint16Array(buf, o, m) }; }

// ───────── 三张贴图＋狮子头：要用的时候才载，两边共用一份 ─────────
let kit = null;
export function gateKit(renderer) {
  if (kit) return kit; const L = new THREE.TextureLoader(), an = renderer ? min(8, renderer.capabilities.getMaxAnisotropy()) : 4, tex = (f, srgb) => L.loadAsync('./textures/' + f).then((t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = an; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; });
  return (kit = Promise.all([tex('gate_c.webp', true), tex('gate_n.webp', false), tex('gate_m.webp', false), floorFetch('./data/gate_lion.bin').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('gate_lion.bin ' + r.status)))).then(readLion).catch(() => null)]).then(([c, n, m, lion]) => ({ c, n, m, lion })).catch((e) => { kit = null; throw e; }));
}
// 门扇开几成（0 关、1 开到底）：往里推；快到底慢下来、轻轻弹一下
export const swing = (k) => { const t = min(1, max(0, k)); return 1.30 * (1 - (1 - t) ** 3); };
export function assemble(kitv, mat, size, lo = false) {
  const root = new THREE.Group(); root.name = 'bronze-gate'; const fr = new THREE.Mesh(frameGeo(lo), mat); fr.name = 'gate-frame'; const leaf = [-1, 1].map((s) => { const m = new THREE.Mesh(leafGeo(s, kitv.lion, lo), mat); m.name = 'gate-leaf'; m.position.x = s * RI; return m; }); root.add(fr, ...leaf); root.scale.setScalar(size);
  let k = -1; const open = (v) => { if (v === k) return; k = v; const a = swing(v); leaf[0].rotation.y = a; leaf[1].rotation.y = -a; for (const m of leaf) m.updateMatrixWorld(true); };   // 往 -Z（里面）推开
  root.updateMatrixWorld(true); open(0); return { root, frame: fr, leaf, open, get k() { return k; }, tris: Math.round([fr, ...leaf].reduce((n, m) => n + m.geometry.index.count / 3, 0)) };
}

// 门扇四周被凸出来的门框挡住，越靠边越暗（贴图上的位置＝门上的位置，直接算离门洞边多远）
const LEAF_AO = /* glsl */`float gateAo(float a, vec2 uv) { if (a < 1.5) return a; vec2 o = vec2(uv.x * 1.6 - 0.8, uv.y * 1.78125 + 0.05875); float d = o.y < 1.107 ? 0.4275 - abs(o.x) : 0.4275 - length(vec2(o.x, o.y - 1.107)); d = min(d, (o.y - 0.050) * 1.5); return (a - 2.0) * mix(0.26, 1.0, smoothstep(-0.015, 0.125, d)); }`;
// ───────── 房间里那一扇：吃房间自己的光（lair.js 的 LAIR_GLSL），金属会映出四周的灯 ─────────
//   lamps＝[[x, y, z, 第几对灯（小于 0＝一直亮）], …4 盏]：离门最近的四盏灯，照出凹凸和亮点
const GATE_VS = /* glsl */`attribute float aAo, aHx; uniform mat4 uShut; varying vec3 vP, vN, vPc; varying vec2 vU; varying float vA; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPc = (uShut * vec4(position.x + aHx, position.yz, 1.0)).xyz; vP = w.xyz; vN = mat3(modelMatrix) * normal; vU = uv; vA = aAo; gl_Position = projectionMatrix * viewMatrix * w; }`;
const GATE_FS = (glsl, rift) => /* glsl */`
varying vec3 vP, vN, vPc; varying vec2 vU; varying float vA; uniform sampler2D tC, tNm, tMt; uniform vec4 uDL[4]; uniform float uMir;
${glsl}
${LEAF_AO}
${rift ? `float brz = 0.0;   // 刚裂开的断面：门框是石头、门扇是青铜
vec3 fresh(float h, float p, float q) { return mix(mix(vec3(0.200, 0.175, 0.140), vec3(0.380, 0.335, 0.270), h), mix(vec3(0.300, 0.165, 0.075), vec3(0.780, 0.480, 0.210), h), brz) * (0.52 + 0.80 * p) * (0.80 + 0.32 * q); }
${rift}` : ''}
void main() {
  if (uMir > 0.5 && vP.y < 0.0) discard;
  vec3 E = cameraPosition - vP; float dist = length(E); vec3 Vw = E / dist, Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng;
  vec3 p1 = dFdx(vP), p2 = dFdy(vP); vec2 u1 = dFdx(vU), u2 = dFdy(vU); vec3 alb = texture2D(tC, vU).rgb, M = texture2D(tMt, vU).rgb, t = texture2D(tNm, vU).xyz * 2.0 - 1.0; if (vA > 1.5) alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.59, 0.11))), 0.14) * vec3(0.84, 0.76, 0.70);   // 青铜压深一点，才不会像自己在发光
  // 贴近看：细细的砂纹、敲打的痕迹（贴图只到一公分）
  vec2 q = vec2(dot(vP, vec3(0.93, 0.0, 0.37)), vP.y); float ld = 0.5 * log2(max(max(dot(p1, p1), dot(p2, p2)), 1e-12)) + 9.0, nr = smoothstep(26.0, 5.0, dist); vec4 n1 = lairN(q * 0.42, ld - 1.25), n2 = lairN(q * 1.9 + 0.3, ld + 0.93); float mt = M.b;
  t.xy += ((n1.gb - 0.5) * mix(0.55, 0.22, mt) + (n2.gb - 0.5) * mix(0.70, 0.30, mt)) * nr; alb *= mix(1.0, 0.72 + 0.56 * (n1.r * 0.45 + n2.r * 0.55), 0.35 + 0.65 * nr);
  vec3 q1 = cross(p2, Ng), q2 = cross(Ng, p1), T = q1 * u1.x + q2 * u2.x, B = q1 * u1.y + q2 * u2.y; float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); vec3 N = normalize((T * t.x + B * t.y) * iv + Ng * max(t.z, 0.25));
  float ga = gateAo(vA, vU), ro = clamp(M.g + (n2.r - 0.5) * 0.30 * nr, 0.16, 1.0), ao = M.r * ga; vec4 rf = vec4(0.0);
  ${rift ? 'if (uGashN > 0) { vec3 a0 = alb; float wt = 0.0; brz = step(1.5, vA); rf = riftAt(vPc, Ng, Vw, dist, max(length(p1), length(p2)), uLT.x, uMir, alb, N, wt, ro, ao); mt *= 1.0 - 0.8 * smoothstep(0.0, 0.04, dot(abs(alb - a0), vec3(1.0))); }   // 星刃劈开的刀疤（rift.js）' : ''}
  float a2 = ro * ro; a2 *= a2; vec3 F0 = mix(vec3(0.035), alb, mt);
  vec3 P1 = vP + Ng * 1.6, dif = lairLit0(P1, N, 1.0, ao), spc = vec3(0.0);
  for (int i = 0; i < 4; i++) { vec3 e = uDL[i].xyz - vP; float d2 = dot(e, e), on = uDL[i].w < 0.0 ? 1.0 : lairOn(uDL[i].w); if (on < 0.01) continue; vec3 l = e * inversesqrt(d2), h = normalize(l + Vw); float nl = max(0.0, dot(N, l)), nh = max(0.0, dot(N, h)), d = nh * nh * (a2 - 1.0) + 1.0; vec3 c = uLG[2] * (on * 17.0 / (60.0 + d2)) * mix(0.25, 1.0, ga); dif += c * nl; spc += c * nl * min(a2 / (d * d) * 0.25, 9.0); }
  if (uGI.x > 0.0) { vec3 g = giLit(P1, N); dif += g * ao; vec3 e = uGL[0].xyz - vP; float d2 = dot(e, e); vec3 h = normalize(e * inversesqrt(d2) + Vw); float nh = max(0.0, dot(N, h)), d = nh * nh * (a2 - 1.0) + 1.0; spc += uGC[0] * (giAir(P1).a / (1.0 + d2 / (uGL[0].w * uGL[0].w)) * min(a2 / (d * d) * 0.25, 9.0)); }
  // 四周的倒影：往反射的方向走一段，问那里的空气有多亮（越粗糙越糊、越暗）；朝天窗、朝高窗的方向亮一点
  vec3 R = reflect(-Vw, N); float fr = pow(1.0 - max(0.0, dot(N, Vw)), 5.0); vec3 F = F0 + (max(vec3(1.0 - ro), F0) - F0) * fr, env = lairCol(lairAir(vP + R * 9.0), uLW * vec3(0.8, 1.0, 1.0)) * 0.42 + lairCol(lairAir(vP + R * 34.0), uLW * vec3(0.8, 1.0, 1.0)) * 0.58; env += uLG[1] * uLT.w * (0.05 * smoothstep(0.1, 0.9, R.y)); if (uGI.x > 0.0) env += giAir(vP + R * 16.0).rgb;
  vec3 col = alb * dif * (1.0 - 0.72 * mt) + (spc * F + env * F * mix(0.35, 1.0, ao)) * mix(1.0, 1.25, mt); col = col * (1.0 - rf.a) + rf.rgb;
  gl_FragColor = vec4(lairFog(col, vP, cameraPosition), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function innerGate({ renderer, U, glsl, rift = '', lamps, at = [0, 0.42, 150], size = 13, lo = false }) {   // rift＝刀疤的程式（rift.js 的 RIFT_GLSL），U 里要有它的数字
  const G = { root: new THREE.Group(), k: 0, open(v) { G.k = v; }, tris: 0, ready: null, mat: null }; G.root.name = 'gate-in'; G.root.position.set(...at); G.root.rotation.y = PI; G.root.updateMatrixWorld(true);
  G.ready = gateKit(renderer).then((K) => {
    const mat = G.mat = new THREE.ShaderMaterial({ uniforms: { ...U, tC: { value: K.c }, tNm: { value: K.n }, tMt: { value: K.m }, uShut: { value: new THREE.Matrix4() }, uDL: { value: lamps.map((l) => new THREE.Vector4(...l)) } }, vertexShader: GATE_VS, fragmentShader: GATE_FS(glsl, rift), defines: rift ? { TS: lo ? '8.0' : '9.0', ...(lo ? { RIFTLO: '' } : {}) } : {}, side: THREE.DoubleSide, fog: false }); mat.name = '青銅大門（房間）';
    const A = assemble(K, mat, size, lo); G.root.add(A.root); G.root.updateMatrixWorld(true); mat.uniforms.uShut.value.copy(A.root.matrixWorld); [A.frame, ...A.leaf].forEach((m, i) => { const h = i ? (i === 1 ? -RI : RI) : 0, g = m.geometry; g.setAttribute('aHx', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(h), 1)); }); for (const m of [A.frame, ...A.leaf]) { m.matrixAutoUpdate = false; m.frustumCulled = true; } G.tris = A.tris; const k = G.k; G.open = (v) => { G.k = v; for (const m of A.leaf) m.matrixAutoUpdate = true; A.open(v); for (const m of A.leaf) m.matrixAutoUpdate = false; }; G.open(k); G.leaf = A.leaf; G.frame = A.frame; return G;
  }).catch((e) => { console.warn('大门没载到：' + e.message); return G; });
  return G;
}

// ───────── 外面那一扇（迷宮區门楼）：一般的材质，跟旁边的石头一起吃太阳、天光、夜灯 ─────────
//   o：renderer, scene, camera, night（map.js 的夜灯）, gi（天光）, compile（背景编着色器）, at [x, y, z], yaw（门朝哪）, size, lo, dirty()（叫影子重画一次）
const NLg = String.fromCharCode(10);
export function outerGate(o) {
  const G = { root: null, k: 0, open(v) { G.k = v; }, leaf: null, tris: 0, ready: null, leak: { p: { value: new THREE.Vector3() }, c: { value: new THREE.Color(0, 0, 0) }, d: { value: new THREE.Vector4(0, 0, 1, 0) } } };   // leak＝从门里漏出来的冷光：从哪来、多亮；d＝门的那个面（推进去的门板离太阳和天空越来越远，要变暗）（doorway.js；平常是 0）
  G.ready = gateKit(o.renderer).then((K) => {
    const mat = new THREE.MeshStandardMaterial({ map: K.c, normalMap: K.n, roughnessMap: K.m, metalnessMap: K.m, roughness: 1, metalness: 0.52, side: THREE.DoubleSide }); mat.name = '青銅大門（外面）'; mat.normalScale.set(0.85, 0.85); mat.customProgramCacheKey = () => 'gate-out-3' + (o.night ? 'n' : '');
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', ['#include <common>', 'attribute float aAo; varying float vAo; varying vec3 vHW;'].join(NLg)).replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vAo = aAo;'].join(NLg)).replace('#include <project_vertex>', ['#include <project_vertex>', 'vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;'].join(NLg));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', ['#include <common>', 'varying float vAo; varying vec3 vHW; uniform vec3 uLkP, uLkC; uniform vec4 uLkD;', LEAF_AO].join(NLg)); sh.uniforms.uLkP = G.leak.p; sh.uniforms.uLkC = G.leak.c; sh.uniforms.uLkD = G.leak.d; if (o.night) o.night(sh, 'vHW', '1.0', 'diffuseColor.rgb', 0.35);
      // 石头调暖一点（跟门楼同一种石头）、青铜压深一点；角落暗的地方三种光都少一些
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', ['#include <color_fragment>', 'float gLf = step(1.5, vAo), gAo = gateAo(vAo, vMapUv) * mix(1.0, texture2D(roughnessMap, vRoughnessMapUv).r, 0.8); diffuseColor.rgb *= mix(vec3(1.16, 1.02, 0.86), vec3(1.30, 1.14, 0.94), gLf);'].join(NLg))
        .replace('#include <aomap_fragment>', ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(1.0, gAo, 0.80) * mix(1.12, 1.75, gLf); reflectedLight.indirectSpecular *= gAo * mix(0.9, 1.7, gLf); reflectedLight.directDiffuse *= mix(1.0, gAo, 0.45); reflectedLight.directSpecular *= mix(1.0, gAo, 0.6);   // 门前是晒亮的石板，会把光反到门上',
          'if (uLkC.b > 0.0) { float lI = mix(1.0, 0.16, smoothstep(0.35, 3.6, -dot(uLkD, vec4(vHW, 1.0)))); reflectedLight.indirectDiffuse *= lI; reflectedLight.indirectSpecular *= lI; reflectedLight.directDiffuse *= lI; reflectedLight.directSpecular *= lI; vec3 lE = uLkP - vHW, lN = inverseTransformDirection(normal, viewMatrix); float lD = dot(lE, lE); lE *= inversesqrt(lD); vec3 lR = reflect(-normalize(cameraPosition - vHW), lN); reflectedLight.directDiffuse += uLkC * (diffuseColor.rgb * mix(1.0, gAo, 0.5) * smoothstep(-0.12, 0.85, dot(lN, lE)) / (1.0 + lD / 60.0)); reflectedLight.directSpecular += uLkC * diffuseColor.rgb * (pow(max(0.0, dot(lR, lE)), 14.0) * 1.2 * gAo / (1.0 + lD / 60.0)); }   // 门里漏出来的冷光：照到门洞两侧、门板朝里那一面'].join(NLg));
    };
    const A = assemble(K, mat, o.size, o.lo); A.root.position.set(...o.at); A.root.rotation.y = o.yaw; A.root.name = 'gate-out'; A.root.updateMatrixWorld(true); for (const m of [A.frame, ...A.leaf]) { m.castShadow = m.receiveShadow = true; m.matrixWorldAutoUpdate = true; } if (o.gi) o.gi(A.root);
    const put = () => { o.scene.add(A.root); G.root = A.root; G.leaf = A.leaf; G.frame = A.frame; G.tris = A.tris; G.open = (v) => { G.k = v; A.open(v); }; G.open(G.k); if (o.late) o.late(A.root); if (o.dirty) o.dirty(); return G; };   // late＝先藏着，背后传好才露面（later.js）
    return o.compile ? o.compile(A.root, o.camera, o.scene).then(put, put) : put();
  }).catch((e) => { console.warn('迷宮區的大门没载到：' + e.message); return G; });
  return G;
}

// ───────── 开门、关门的声音（audio/king_gate_open.mp3、king_gate_shut.mp3）：第一次用才载 ─────────
const wavs = {};
export function gateSound(snd, name, gain = 0.9) {
  const s = snd && snd(); if (!s || !s.ctx || s.ctx.state !== 'running') return; const play = (b) => { const n = s.ctx.createBufferSource(), g = s.ctx.createGain(); n.buffer = b; g.gain.value = gain; n.connect(g); g.connect(s.s); n.start(); };
  const w = wavs[name]; if (w && w.b) return play(w.b); const t0 = performance.now(); (w ? w.p : (wavs[name] = { p: floorFetch(new URL(`./audio/king_${name}.mp3`, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => s.ctx.decodeAudioData(b)).then((b) => (wavs[name].b = b)) }).p).then((b) => { if (performance.now() - t0 < 350) play(b); }).catch(() => { });   // 载太久就不放了，免得对不上画面
}
export const gateSoundLoad = (snd) => { const s = snd && snd(); if (s && s.ctx) for (const n of ['gate_open', 'gate_shut']) if (!wavs[n]) wavs[n] = { p: floorFetch(new URL(`./audio/king_${n}.mp3`, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => s.ctx.decodeAudioData(b)).then((b) => (wavs[n].b = b)).catch(() => { }) }; };
