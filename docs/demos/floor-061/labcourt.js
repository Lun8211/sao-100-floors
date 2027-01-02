// labcourt.js — 第 61 层 迷宮島 门前大圆广场的地面（2026-12-26 第二版）
//   · 宽 156 米、深 70 米的一弯月牙，圆心在塔身里面，地上的光芒全部收向大门；两头直通两道大瀑布的水潭
//   · 正中间 48 米宽、18 级的大台阶托起大门，两头两座大石座站着巨像（labguard.js）；左右各一弯 31 米高的尖拱回廊（五间），回廊的头是两座 56 米的尖塔；正面整个打开（石头建筑全在 labhall.js，跟塔同一套石匠工具）
//   · 这一支只有：地面（台阶、石板、水池底）、脚踩的高度（courtTop）、挡人的、火和灯放哪、水面。脚踩的高度跟画出来的石头是同一套数字
//   · 形状用「自己那一块的座标」写：广场 [离圆心朝城几米, 高, 往旁边几米]
import * as THREE from 'three';
import { AX, COURT, FL, GUARD, HW, KH, PODIUM as P, POD_L, TREAD, TW, at, podY, toAxis } from './labplan.js';
import { CAP, PAL, cl, kit, mix, rigid, ss } from './labkit.js';

const PI = Math.PI, TAU = PI * 2, DEG = PI / 180, { abs, max, min, hypot, floor, ceil, sin, cos, sqrt, asin, atan2 } = Math;
const C = COURT.s, R = COURT.r, Y = COURT.y, court = rigid(C, 0, 0);
export const RING = { r: 70, a0: 40.8 * DEG, da: 8.1 * DEG, n: 5, in: 65, out: 75.2, h: 0.51, w: 0.42, s0: 40.1 * DEG, e: 82.8 * DEG };   // 回廊：中线离圆心几米、第一根柱在几度、一间几度、几间；石台从几米到几米、高、一级多深、石台从几度到几度
export const GT = { a: 36.2 * DEG, r: 70.4, w: 5.1 };                                             // 尖塔（回廊的头）：几度、离圆心几米、底座半宽。2026-12-27 从 20 度退到 36.2 度、回廊七间改五间：里面那条边离正中间 34.5 米，刚好让开巨像（24～34.5 米），从大台阶脚下一路走上来都看得到两尊巨像和火
export const POOL = { a0: 55 * DEG, a1: 78 * DEG, r0: 48.5, r1: 59.5, y: Y + 0.2, rim: 0.75, d: 0.42 };   // 倒影水池：几度到几度、离圆心几米、水面、石边多宽、多深
export const FIRE = { at: [[215, 27], [211.5, 15]], h: 4.6, h0: 3.7 };                               // 大火盆的石墩：在哪（两边 ±t；第一对在巨像脚前外侧、第二对在大台阶前面，从正面看刚好在巨像的左右两边，不挡住它）、多高；h0＝池角小的那种，缩小以前多高
export const GATES = FL.map((f, i) => { const [s, t, h] = f.e; return { i, s: s + 3.2 * cos(h), t: t + 3.2 * sin(h), h, y: f.y1 }; });   // 四段天階脚下的大拱门：中间在哪、朝哪、地面多高
export const BAL = { r: 77.1, a0: 6.75 * DEG, a1: 11.15 * DEG, n: 2, h: 1.15 };                       // 天階口两边的石栏：离圆心几米、几度到几度、几段、多高
const polar = (r, a, h = a) => rigid(C + r * cos(a), r * sin(a), h), poolD = (r, a) => max(max(POOL.r0 - r, r - POOL.r1), max(POOL.a0 - a, a - POOL.a1) * r);   // 离水池的水边几米（负的＝在水里）
const ringO = (r, a) => max(RING.in + RING.w * 2 - r, (a - RING.e) * RING.r);                        // 离回廊石台顶面的边几米（负的＝在石台上）

// ───────── 走到 (s, t) 这里（路的座标），石头面多高；不在广场里回 null ─────────
export function courtTop(s, t) {
  const a = abs(t), r0 = hypot(s, t); if (r0 < TW.rb - 1.5) return null;
  if (a >= P.w && a <= P.W && s >= GUARD.s0 && s <= GUARD.s1) return GUARD.y;
  if (s <= P.s1 && a <= P.W) return P.y; if (a < P.w && s < P.s1 + POD_L) return podY(s - P.s1);
  const x = s - C, r = hypot(x, t), ph = atan2(a, x); if (r > R) return null;
  if (ph > RING.s0 && r < RING.out) { const o = ringO(r, ph); if (o <= 0) return Y + RING.h; if (o < RING.w * 2) return Y + RING.h - 0.17 * (floor(o / RING.w) + 1); }
  const d = poolD(r, ph); return d > 0 && d < POOL.rim ? Y + KH : Y;
}
export const courtWet = (x, z) => { const [s, t] = toAxis(x, z); return s > 160 && s < 200 && poolD(hypot(s - C, t), atan2(abs(t), s - C)) < 0.12; };   // 水池里不能走

// ───────── 小工具 ─────────
// 绕圆心一圈的站点：半径 r、从 a0 到 a1，每 st 米一截；out＝+1 剖面朝外、-1 朝圆心
const ring = (r, a0, a1, st, y = Y, out = 1) => { const n = max(2, ceil((abs(a1 - a0) * r) / st)); return Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n), c = cos(a), z = sin(a); return { p: (o, b) => [c * (r + o * out), y + b, z * (r + o * out)], n: (x, m) => [c * x * out, m, z * x * out], u: a * r }; }); };
// 一道台阶：n 级、每级深 w、高 h；剖面 a＝从最上面那条边往外几米、b＝从最上面往下几米。sta＝站点；id＝花纹编号
function steps(K, sta, n, w, h, q, id) {
  if (q === 2) { K.set(PAL.tread, 7, 0).sweep([[[(n - 1) * w, -n * h], [0, 0]]], sta); return; }
  for (let k = n - 1; k >= 0; k--) {
    const o = k * w, y = -k * h, y1 = y - h; K.set(PAL.tread, 6, id + k);
    if (k < n - 1) K.sweep([[[o + w - (q ? 0 : 0.014), y1], [o, y1]]], sta, { vf: (a) => cl((a - o) / w) * (TREAD - 0.014) + 0.002 });
    if (q) { K.sweep([[[o, y1], [o, y]]], sta, { vf: (a, b) => TREAD + (y - b) }); continue; }
    K.sweep([[[o, y1], [o, y - 0.04]]], sta, { vf: (a, b) => TREAD + (y - b) }); K.sweep([[[o, y - 0.04], [o + 0.014, y - 0.03], [o + 0.012, y - 0.01], [o - 0.014, y]]], sta, { vf: () => TREAD - 0.006 });
  }
}

// ───────── 地面 ─────────
export function courtFloor(K, q) {
  K.st.fr = court; const n = q === 2 ? 36 : q ? 64 : 128, V = (r, a, x1 = 1e3) => { const x = min(cos(a) * r, x1), z = sin(a) * r; return K.v([x, Y, z], [0, 1, 0], x, z); };
  const fan = (rs, a0, a1, m, x1) => { let pre = null; for (const r of rs) { const row = Array.from({ length: m + 1 }, (_, i) => V(r, mix(a0, a1, i / m), x1)); if (pre) for (let i = 0; i < m; i++) K.quad(pre[i], pre[i + 1], row[i + 1], row[i]); pre = row; } };
  K.set(PAL.land, 9, 1); fan(q === 2 ? [33, RING.in + 0.02] : [33, 42, 50, 58, RING.in + 0.02], -108 * DEG, 108 * DEG, n);
  { const m = q ? 8 : 20, x1 = COURT.s1 - C; fan([RING.in, 71, R], -RING.s0 - 0.01, RING.s0 + 0.01, m * 2, x1); for (const sd of [-1, 1]) { const e = RING.e + (RING.w * 2) / RING.r; fan([RING.in, 71, R], sd * (e - 0.004), sd * 108 * DEG, m); fan([RING.out - 0.02, R], sd * (RING.s0 - 0.01), sd * e, m * 2); } }   // 天階口、两头、回廊外面一圈
  // 广场外缘往下的石墙（地面低一点的地方看得到）
  for (const sd of [-1, 1]) K.set(PAL.body, 5, 640).sweep([[[0, -3.2], [0, -0.06]], [[0, -0.06], [-0.06, 0]]], ring(R, sd * asin(HW / R), sd * 108 * DEG, q === 2 ? 12 : q ? 6 : 3), { vy: true });
  // 高台面、大台阶（两段，中间一个平台）
  K.set(PAL.land, 4, 9); const x0 = P.s0 - C, x1 = P.s1 - C, F = (a, b, t0, t1) => K.face([[a, P.y, t0], [a, P.y, t1], [b, P.y, t1], [b, P.y, t0]], [0, 1, 0], [[a + 8, t0], [a + 8, t1], [b + 8, t1], [b + 8, t0]]); F(x0, x1, -8, 8); for (const sd of [-1, 1]) F(x0, x1, sd * 8, sd * P.W);
  const line = (o, y) => [-P.w, P.w].map((t) => ({ p: (a, b) => [x1 + o + a, y + b, t], n: (x, z) => [x, z, 0], u: t })), m = P.n / 2, L = (m - 1) * P.tw, o2 = L + P.rest;
  steps(K, line(0, P.y), m, P.tw, P.h, q, 2000); steps(K, line(o2, P.y - m * P.h), m, P.tw, P.h, q, 2040); { const y = P.y - m * P.h; K.set(PAL.land, 2, 430).face([[x1 + L, y, -P.w], [x1 + L, y, P.w], [x1 + o2 - 0.01, y, P.w], [x1 + o2 - 0.01, y, -P.w]], [0, 1, 0], [[-P.w, 0], [P.w, 0], [P.w, P.rest], [-P.w, P.rest]]); }
  // 回廊的石台：里边三级、尽头三级、地面、外面一道边
  for (const sd of [-1, 1]) {
    const st = q === 2 ? 9 : q ? 5 : 2.4, yt = Y + RING.h, S = ring(RING.in + RING.w * 2, sd * RING.s0, sd * RING.e, st, yt, -1); steps(K, S, 3, RING.w, 0.17, q, 2100);
    K.set(PAL.land, 2, 400 + sd).sweep([[[-0.014, 0], [-4.6, 0]], [[-4.6, 0], [RING.in + RING.w * 2 - RING.out, 0]]], S); K.set(PAL.body, 5, 404 + sd).sweep([[[0, -0.6], [0, RING.h - 0.05]], [[0, RING.h - 0.05], [-0.05, RING.h]]], ring(RING.out, sd * RING.s0, sd * RING.e, st));
    const c = cos(sd * RING.e), z = sin(sd * RING.e), tx = -z * sd, tz = c * sd, E = [RING.in + RING.w * 2, RING.out].map((r) => ({ p: (o, b) => [c * r + tx * o, yt + b, z * r + tz * o], n: (x, k) => [tx * x, k, tz * x], u: r })); steps(K, E, 3, RING.w, 0.17, q, 2130);
    { const d = RING.w * 2, a = E[1].p(0, 0), b = E[1].p(RING.w, 0), f = E[1].p(d, 0), g = [c, 0, z]; K.set(PAL.tread, 6, 2140).face([[a[0], Y, a[2]], [b[0], Y, b[2]], [b[0], yt - 0.17, b[2]], [a[0], yt - 0.17, a[2]]], g, [[0, 0.5], [0.42, 0.5], [0.42, 0.4], [0, 0.4]]); K.face([[b[0], Y, b[2]], [f[0], Y, f[2]], [f[0], yt - 0.34, f[2]], [b[0], yt - 0.34, b[2]]], g, [[0, 0.5], [0.42, 0.5], [0.42, 0.4], [0, 0.4]]); }
  }
}

// ───────── 倒影水池：石边、池底 ─────────
export function courtSolid(K, q) {
  K.st.fr = court; const w = POOL.rim, pr = q ? [[[0, -0.2], [0, KH]], [[0, KH], [-w, KH]], [[-w, KH], [-w, -POOL.d]]] : [[[0, -0.2], [0, 0.0]], ...CAP(0, -w).slice(1, -1), [[-w, 0], [-w, -POOL.d]]], st = q === 2 ? 7 : q ? 3.5 : 1.6, ao = (x, y, z, m) => (m[1] > 0.5 ? 1 : y < Y ? 0.55 : 0.62 + 0.38 * ss(-0.05, 0.4, y - Y));
  for (const sd of [-1, 1]) {
    K.set(PAL.cap, 1, 900 + sd, ao); K.sweep(pr, ring(POOL.r1 + w, sd * POOL.a0, sd * POOL.a1, st)); K.sweep(pr, ring(POOL.r0 - w, sd * POOL.a0, sd * POOL.a1, st, Y, -1));
    for (const [a, e] of [[POOL.a0, -1], [POOL.a1, 1]]) { const c = cos(sd * a), z = sin(sd * a), k = e * sd, tx = -z * k, tz = c * k; K.set(PAL.cap, 1, 904 + sd + e, ao).sweep(pr, [POOL.r0 - w * 0.5, POOL.r1 + w * 0.5].map((r) => ({ p: (o, b) => [c * r + tx * (w + o), Y + b, z * r + tz * (w + o)], n: (x, m) => [tx * x, m, tz * x], u: r }))); }
    K.set('#7F8C86', 2, 930 + sd, () => 0.8); K.sweep([[[0, 0], [POOL.r0 - POOL.r1, 0]]], ring(POOL.r1, sd * POOL.a0, sd * POOL.a1, st, Y - POOL.d + 0.02));   // 池底：青灰的石板
  }
}
export const CORNERS = [-1, 1].flatMap((sd) => [[POOL.r0, POOL.a0], [POOL.r1, POOL.a0], [POOL.r1, POOL.a1], [POOL.r0, POOL.a1]].map(([r, a]) => { const e = a === POOL.a0 ? -1 : 1, q = r === POOL.r0 ? -1 : 1, r2 = r + q * 0.38, a2 = a + (e * 0.38) / r2; return { r: r2, a: sd * a2, s: C + r2 * cos(a2), t: sd * r2 * sin(a2) }; }));   // 水池四个角的小火盆

// ───────── 火、灯、挡人的 ─────────
export const FIRE_K = 0.42;                                                                         // 池角的小火盆是大火盆的几倍
export const COURT_FIRES = [...FIRE.at.flatMap(([s, t]) => [-1, 1].map((sd) => [s, Y + FIRE.h, sd * t, 1.9, 1.9])), ...CORNERS.map((c) => [c.s, Y + FIRE.h0 * FIRE_K, c.t, 1.9 * FIRE_K, 0.8])];   // [s, y, t, 火盆多大, 火放大几倍]
export const COURT_LAMPS = [-1, 1].flatMap((sd) => Array.from({ length: RING.n }, (_, i) => { const a = sd * (RING.a0 + (i + 0.5) * RING.da); return [C + RING.r * cos(a), Y + 9.3, RING.r * sin(a), a, 2.0]; })).concat(GATES.map((q) => [q.s, q.y + 12.38, q.t, q.h, 2.8]));   // 每一间拱顶吊一盏大灯：[s, y, t, 方向, 放大几倍]
export function courtBlocks() {
  const L = [], dot = (s, t, r) => { const [x, z] = at(s, t); L.push({ x, z, r }); }, box = (s, t, w, d, h, top) => { const [x, z] = at(s, t); L.push({ x, z, r: hypot(w, d) / 2 + 0.3, h: { x, z, w: d, d: w, yaw: AX.a + h + PI / 2, top } }); };   // box：w＝沿着方向 h 多长、d＝横的多宽
  for (const sd of [-1, 1]) {
    for (let k = 0; k <= RING.n; k++) { const a = RING.a0 + k * RING.da, c = cos(a), z = sd * sin(a); dot(C + (RING.r - 3.3) * c, (RING.r - 3.3) * z, 1.36); box(C + (RING.r + 4.1) * c, (RING.r + 4.1) * z, 4.0, 2.3, sd * a, Y + 12); if (k < RING.n) { const b = a + RING.da / 2; box(C + (RING.r + 3.3) * cos(b), sd * (RING.r + 3.3) * sin(b), 0.6, 8.2, sd * b, Y + 1.7); } }
    box(C + GT.r * cos(GT.a), sd * GT.r * sin(GT.a), GT.w * 2, GT.w * 2, sd * GT.a, Y + 30); box(GUARD.s, sd * GUARD.t, GUARD.s1 - GUARD.s0 + 0.5, P.W - P.w + 0.4, 0, GUARD.y); box((P.s0 + GUARD.s0) / 2, sd * (P.W - 0.32), GUARD.s0 - P.s0, 0.7, 0, P.y + 1.0); for (const [s, t] of FIRE.at) dot(s, sd * t, 1.75);
    for (let i = 0; i < BAL.n; i++) { const a = mix(BAL.a0, BAL.a1, (i + 0.5) / BAL.n); box(C + BAL.r * cos(a), sd * BAL.r * sin(a), 0.7, ((BAL.a1 - BAL.a0) / BAL.n) * BAL.r + 0.1, sd * a, Y + BAL.h); }
  }
  for (const c of CORNERS) dot(c.s, c.t, 0.74); return L;
}

// ───────── 水面 ─────────
//   水是透的（看得到池底的石板），看过去越斜越像镜子。镜子里＝天空（环境贴图）＋用算式算出来的塔身、大瀑布、回廊、两座尖塔（不用再画一次场景）
export const REFL = /* glsl */`
vec2 cwAx(vec2 d) { return vec2(d.x * ${AX.ca.toFixed(6)} + d.y * ${AX.sa.toFixed(6)}, d.y * ${AX.ca.toFixed(6)} - d.x * ${AX.sa.toFixed(6)}); }   // 世界的方向 → 路的座标的方向
vec3 cwUn(vec2 d, float y) { return vec3(d.x * ${AX.ca.toFixed(6)} - d.y * ${AX.sa.toFixed(6)}, y, d.x * ${AX.sa.toFixed(6)} + d.y * ${AX.ca.toFixed(6)}); }
// 从 o 往 r 出去的光线碰到什么：rgb＝石头颜色（没打光）、a＝碰到几成；n＝那里的法线（世界）
vec4 cwHit(vec3 o, vec3 r, out vec3 n) {
  vec2 p = cwAx(o.xz - vec2(${TW.x.toFixed(1)}, ${TW.z.toFixed(1)})), d = cwAx(r.xz), q = p - vec2(${C.toFixed(2)}, 0.0); float a = max(dot(d, d), 1e-6); vec3 col = vec3(0.54, 0.47, 0.37); n = vec3(0.0, 1.0, 0.0);
  float b = dot(q, d), c = dot(q, q) - ${(RING.r - 4).toFixed(1)} * ${(RING.r - 4).toFixed(1)}, t = (-b + sqrt(max(0.0, b * b - a * c))) / a; vec2 h = q + d * t; float y = o.y + r.y * t - ${Y.toFixed(3)}, ph = abs(atan(h.y, h.x)), u = (ph - ${RING.a0.toFixed(5)}) / ${RING.da.toFixed(5)};
  if (u > 0.0 && u < ${RING.n.toFixed(1)}) {   // 回廊：柱、尖拱、山墙
    float x = abs(fract(u) - 0.5) * ${(RING.da * RING.r).toFixed(3)}, xx = x + 3.668, yA = 9.9 + sqrt(max(0.0, 53.8 - xx * xx)), open = x < 3.668 ? step(y, yA) : 0.0, top = max(25.0, 28.6 - x * 2.7); top = max(top, 31.0 - max(0.0, 4.95 - x - 0.35) * 14.0);
    if (y < top && open < 0.5) { n = cwUn(-normalize(h), 0.0); return vec4(col * (y > 22.6 ? 1.05 : 0.9) * mix(0.7, 1.0, smoothstep(0.0, 8.0, y)), 1.0); }
  } else if (abs(ph - ${GT.a.toFixed(4)}) < 0.062 && y < 56.0 - max(0.0, abs(ph - ${GT.a.toFixed(4)}) * 70.0 - 0.2) * 9.0) { n = cwUn(-normalize(h), 0.0); return vec4(col, 1.0); }
  float R0 = ${TW.rb.toFixed(1)}; b = dot(p, d); c = dot(p, p) - R0 * R0; float D = b * b - a * c; if (D < 0.0 || b > 0.0) return vec4(0.0);   // 塔身
  t = (-b - sqrt(D)) / a; h = p + d * t; y = o.y + r.y * t - ${TW.G.toFixed(2)}; if (y < 0.0) return vec4(0.0); float an = atan(h.y, h.x) / 0.2617994, bx = abs(fract(an + 0.5) - 0.5) * 2.0; n = cwUn(normalize(h), 0.0);
  col = vec3(0.58, 0.50, 0.39) * mix(0.42, 1.06, smoothstep(0.55, 0.78, bx)) * (0.86 + 0.14 * step(0.12, fract(y / 41.0))); if (abs(an) < 0.42 && y < 50.0) col *= mix(0.55, 0.95, smoothstep(0.12, 0.40, abs(an)));
  { float w = abs(abs(an) - 2.0) * 44.0, f = (1.0 - smoothstep(2.0, 6.5, w)) * (1.0 - smoothstep(118.0, 126.0, y)); col = mix(col, vec3(0.92, 0.96, 1.0), f * 0.9); }   // 两道大瀑布
  return vec4(col, 1.0 - smoothstep(330.0, 400.0, y));
}`;
// 镜子里的东西打上光：am＝天光、sun＝太阳
export const REFL_LIT = /* glsl */`vec3 cwLit(vec4 h, vec3 n, vec3 am, vec3 back) { vec3 L = vec3(0.0);
#if NUM_DIR_LIGHTS > 0
  L = directionalLights[0].color * max(0.0, dot(normalize((viewMatrix * vec4(n, 0.0)).xyz), directionalLights[0].direction)) * RECIPROCAL_PI;
#endif
  return mix(back, h.rgb * (am * 1.15 + L), h.a); }`;
export function courtWater(ctx) {
  const U = { uCwT: { value: 0 } }, mat = new THREE.MeshStandardMaterial({ color: '#0B1A18', roughness: 0.04, metalness: 0, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTkP;').replace('#include <project_vertex>', '#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTkP; uniform float uCwT; vec3 cwN = vec3(0.0, 1.0, 0.0); float cwF = 0.02;
vec2 cwW(vec2 p, vec2 d, float k, float s, float a) { return d * cos(dot(p, d) * k + uCwT * s) * a; }
${REFL}`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + REFL_LIT)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 p = vTkP.xz; float far = 1.0 / (1.0 + length(vViewPosition) * 0.03); vec2 s = cwW(p, vec2(0.8, 0.6), 4.1, 1.5, 0.011) + cwW(p, vec2(-0.5, 0.866), 6.7, 2.1, 0.009) + cwW(p, vec2(0.96, -0.28), 11.0, 2.9, 0.007) + cwW(p, vec2(-0.93, -0.36), 19.0, 4.2, 0.005); cwN = normalize(vec3(-s.x * max(far, 0.3), 1.0, -s.y * max(far, 0.3))); normal = normalize((viewMatrix * vec4(cwN, 0.0)).xyz); vec3 V = normalize(cameraPosition - vTkP); cwF = 0.03 + 0.97 * pow(1.0 - clamp(dot(cwN, V), 0.0, 1.0), 4.2); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(1.0); material.specularF90 = 1.0;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
{ vec3 V = normalize(vTkP - cameraPosition), rr = reflect(V, cwN), n2; rr.y = max(rr.y, 0.002); vec4 h = cwHit(vTkP, normalize(rr), n2); if (h.a > 0.0) radiance = cwLit(h, n2, (iblIrradiance + irradiance) * RECIPROCAL_PI, radiance); }
#endif`)
      .replace('#include <opaque_fragment>', 'diffuseColor.a = clamp(cwF + 0.34, 0.0, 1.0); outgoingLight = (reflectedLight.directSpecular * cwF + reflectedLight.indirectSpecular * cwF + diffuseColor.rgb * (iblIrradiance + irradiance) * 0.10) / diffuseColor.a;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'labcourt-water2';
  const pos = [], nor = [], idx = []; for (const sd of [-1, 1]) { const n = 16, b = pos.length / 3; for (let i = 0; i <= n; i++) for (const r of [POOL.r0 - 0.1, POOL.r1 + 0.1]) { const a = sd * mix(POOL.a0 - 0.004, POOL.a1 + 0.004, i / n), [x, z] = at(C + r * cos(a), r * sin(a)); pos.push(x, POOL.y, z); nor.push(0, 1, 0); } for (let i = 0; i < n; i++) { const q = b + i * 2; sd > 0 ? idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) : idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, ctx.nightLit ? ctx.nightLit(mat) : mat); mat.side = THREE.DoubleSide; m.receiveShadow = true; m.renderOrder = 2; m.name = 'labcourt-water'; m.matrixAutoUpdate = false; m.userData.noMirror = true; m.userData.tick = (t) => { U.uCwT.value = t % 3600; }; ctx.scene.add(m); return m;
}
void kit; void polar; void TAU; void sqrt; void asin;
