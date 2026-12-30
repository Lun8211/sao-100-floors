// conpath.js — 第 61 层 针葉島的山径和石工（2026-12-27）
//   三条山径：陡的地方＝一块块不规则的厚石板台阶（中间踩得凹下去）、缓的地方＝横圆木挡土、平的地方＝半埋的踏脚石；两边散石头、靠崖边木桩拉绳
//   瀑布正前方的圆木桥（中间往瀑布那边凸出一块，可以站着看）、泉水上的踏脚石、沙滩小木桥和码头头上的木平台、山顶看台（石板地、方位石、矮石墙、石凳、老石灯）和大石板两边的木桩粗绳、沿路的石灯和木柱灯、营火
//   · 位置、高低全部看图纸 conplan.js；脚下的地多高用 ctx.H 问（开网页那一下还没有，用 hL）
//   · 形状用 props.js 的 solidKit 一件件搭、matCodes 上质感（木纹、石纹、绳股、铁），全部合成三大块一起画；火焰用夜灯系统那一种（跟大火盆同一种火），火星和烟自己画
//   · 开网页只做远的一份（桥、看台矮墙、几根柱子的剪影）；走到 700 米内才砌近的
import * as THREE from 'three';
import { CAMP, CI, HW, LOOK, PATHS, POOLS, SPANS, at, brookL, hL, pol, toL } from './conplan.js';
import { MC, catenary, matCodes, mixC, shade, solidKit, tint } from './props.js';
import { addNight } from './lamp.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变

const { PI, sin, cos, abs, min, max, hypot, floor, round } = Math, TAU = PI * 2, D2R = PI / 180, mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, h1 = (n) => dice(round(n * 977) + 13)();
const S = ['#8C8A86', '#7E7D7C', '#9A9791', '#747679', '#898378'].map((c) => tint(c, MC.stone)), MOSS = tint('#646B45', MC.stone), DIRT = tint('#4A3E2E', MC.stone);
const W = ['#94816A', '#85735E', '#A08D74', '#786856', '#8E7F6C'].map((c) => tint(c, MC.wood)), LOG = ['#745F4C', '#806A54', '#66543F'].map((c) => tint(c, MC.wood)), CUT = tint('#A98C62', MC.wood), ROPE = tint('#A08A62', MC.rope), IRON = tint('#2B2A28', MC.iron), CHAR = tint('#17130F', MC.wood);
const pick = (A, r) => A[floor(r * A.length) % A.length];

// ───────── 路上的一点：u＝走了几米 → { s, t, y, d＝往前的方向 [ds, dt] } ─────────
const LEN = PATHS.map((L) => L[L.length - 1].u);
function on(id, u) { const L = PATHS[id], n = L.length; let a = 0, b = n - 1; const v = cl(u, 0, LEN[id]); while (b - a > 1) { const m = (a + b) >> 1; if (L[m].u <= v) a = m; else b = m; } const p = L[a], q = L[b], k = (v - p.u) / (q.u - p.u || 1), i0 = max(0, a - 1), i1 = min(n - 1, b + 1), ds = L[i1].s - L[i0].s, dt = L[i1].t - L[i0].t, l = hypot(ds, dt) || 1, e = u - v; return { s: mix(p.s, q.s, k) + ds / l * e, t: mix(p.t, q.t, k) + dt / l * e, y: mix(p.y, q.y, k), d: [ds / l, dt / l] }; }
const off = (p, v, f = 0) => [p.s - p.d[1] * v + p.d[0] * f, p.t + p.d[0] * v + p.d[1] * f];   // 往旁边 v 米（v>0＝左手边）、往前 f 米
const dirW = (ds, dt) => [CI.ca * ds - CI.sa * dt, 0, CI.sa * ds + CI.ca * dt];                  // 本地方向 → 世界方向
// 桥从哪到哪：两头伸到地面跟路一样高的地方
const span = (id, u0, a, b) => { const gap = (u) => { const p = on(id, u); return p.y - hL(p.s, p.t) > 0.22; }; let x = u0, y = u0; while (x > a && gap(x - 0.3)) x -= 0.3; while (y < b && gap(y + 0.3)) y += 0.3; return [x - 0.5, y + 0.5]; };
const uMid = (q) => { let b = 1e9, u = 0; for (const p of PATHS[q.path]) { const [f, r] = pol(p.s, p.t); if (abs(r - (q.r || (q.path ? 54 : 101.5))) > 9) continue; const d = brookL(p.s, p.t)[0] + 0.05 * abs(f / D2R - (q.f0 + q.f1) / 2); if (d < b) { b = d; u = p.u; } } return u; };   // 路在哪里最靠近溪中间
const BIG = (() => { const u = uMid(SPANS[0]), [a, b] = span(0, u, u - 14, u + 14); return { a, b, m: (a + b) / 2 }; })();
const FORD = (() => { const u = uMid(SPANS[1]); return { a: u - 4.4, b: u + 4.4, m: u }; })();
const SMALL = { a: 0.2, b: span(1, uMid(SPANS[2]), 0, 16)[1] };
const PIERW = { s0: 0.5, s1: 5.25, t0: -2.3, t1: 4.7, y: 1.62 }, RAMP = { a: 1.2, b: 3.9 };       // 码头头上的木平台：接码头、主路、小木桥；RAMP＝主路上从平台到地面那一小段木板
const up = (() => { const p = on(0, BIG.m), q = POOLS[0], a = off(p, 1); return hypot(a[0] - q.s, a[1] - q.t) < hypot(p.s - q.s, p.t - q.t) ? 1 : -1; })();   // 瀑布在桥的哪一边
const BW = 1.35, bay = (u) => 1.75 * ss(4.2, 2.2, abs(u - BIG.m)), bigY = (u) => on(0, u).y + 0.06 + 0.26 * sin(PI * cl((u - BIG.a) / (BIG.b - BIG.a)));   // 桥面：半宽、往瀑布那边多凸几米、多高（中间微微拱起）
const smY = (u) => mix(PIERW.y, on(1, u).y + 0.05, ss(0, 3.2, u)) + 0.10 * sin(PI * cl(u / SMALL.b)), rampY = (u) => mix(PIERW.y, on(0, u).y + 0.02, ss(RAMP.a, RAMP.b, u));

// ───────── 台阶、横木、踏脚石排在哪（只算位置；走路高度也看这份）─────────
//   G(s, t)＝地多高。每一条：{ k: 'step' 石板｜'log' 横圆木｜'flat' 踏脚石, u0, u1 从哪到哪, y 顶面, v 偏旁边几米, w 半宽, r 乱数种子 }
const skip = (id, u) => (id === 0 ? (u > BIG.a - 0.1 && u < BIG.b + 0.1) || (u > FORD.a && u < FORD.b) || u < RAMP.b || u > LEN[0] - LOOK.r + 0.2 : id === 1 ? u < SMALL.b : u > LEN[2] - CAMP.r + 0.6);
const liftY = (id, u) => (id === 2 ? 0.22 * cl((2.6 - u) / 1.6) : id ? 0 : (LOOK.y - on(0, LEN[0] - LOOK.r).y) * cl((u - LEN[0] + LOOK.r + 24) / 24));   // 山顶最后 24 米的石阶慢慢垫高：图纸的路要爬到看台正中间才到顶，石阶在看台边上就得到顶；去营火那条的头两步也垫一点，接得上旁边那条路
export function layout(G) {
  return PATHS.map((L, id) => {
    const R = dice(911 + id * 37), out = [], E = LEN[id], g = (u) => { const p = on(id, u); return max(p.y, min(p.y + 0.5, G(p.s, p.t))) + liftY(id, u); }; let u = id === 2 ? 1.5 : 0.4, gap = 0;
    while (u < E - 0.3) {
      if (skip(id, u)) { u += 0.25; continue; }
      const sl = (g(u + 1.3) - g(u - 0.3)) / 1.6, sd = floor(R() * 1e6);
      if (abs(sl) > 0.15) { const rise = 0.16 + 0.065 * R(), tr = cl(rise / abs(sl), 0.36, 1.25); out.push({ k: 'step', u0: u, u1: u + tr, y: g(sl > 0 ? u + tr : u) + 0.035 + 0.02 * R(), v: (R() - 0.5) * 0.22, w: mix(0.98, 1.48, R()), r: sd, h: rise, dir: sl > 0 ? 1 : -1 }); u += tr; }   // 顶面取高的那一头：地面才不会从石板上冒出来
      else if (abs(sl) > 0.055 && (id === 1 || R() < 0.6)) { const tr = cl(0.14 / abs(sl), 1.1, 2.2); out.push({ k: 'log', u0: u, u1: u + tr, y: g(u + 0.1) + 0.07, v: (R() - 0.5) * 0.2, w: mix(1.2, 1.55, R()), r: sd }); u += tr; }
      else { if (gap <= 0) gap = 3 + floor(R() * 9); gap--; if (gap === 0) u += 1.2 + 2.6 * R(); else { const p = on(id, u), v = (R() - 0.5) * 0.7, [a, b] = off(p, v); out.push({ k: 'flat', u0: u, u1: u + 0.6, y: max(G(a, b), G(...off(p, v, 0.25)), G(...off(p, v, -0.25))) + 0.03, v, w: mix(0.26, 0.5, R()), r: sd }); u += mix(0.62, 0.95, R()); } }
    }
    return out;
  });
}
// 灯：桥头、平台一定有，其余约每 16 米一盏，左右轮流；st＝石灯、不然是木柱灯
export const LAMPS = (() => {
  const out = [], put = (id, u, sd) => { const p = on(id, u), g = (on(id, u + 1).y - on(id, u - 1).y) / 2, bad = (v) => { const [a, b] = off(p, v), q = brookL(a, b); return abs(hL(a, b) - p.y) + (q[0] < q[2] + 0.8 ? 9 : 0); }; let v = sd * (HW + 0.62); if (bad(v) > 0.75 && bad(-v) < bad(v)) v = -v; const [s, t] = off(p, v); out.push({ id, u, v, s, t, y: hL(s, t), st: g > 0.16, face: v > 0 ? -1 : 1 }); };
  const must = [[4.6, 1], [BIG.a - 1.0, -up], [BIG.b + 1.0, -up], [FORD.a - 1.2, 1], [FORD.b + 1.4, -1]]; let u = 17, sd = 1; while (u < LEN[0] - 9) { const near = must.some((m) => abs(m[0] - u) < 8); if (!near && !skip(0, u)) { put(0, u, sd); sd = -sd; } u += near ? 6 : 14.5 + 3.4 * h1(u); } for (const [a, b] of must) put(0, a, b);
  put(1, SMALL.b + 1.1, 1); for (let q = SMALL.b + 17; q < LEN[1] - 6; q += 15.5 + 2.5 * h1(q + 9)) { put(1, q, sd); sd = -sd; } return out;
})();
const LY = { stone: 1.17, post: 1.98 }, lampAt = (q) => { if (q.st) return [q.s, q.t, q.y + LY.stone]; const p = on(q.id, q.u), k = q.face * 0.44; return [q.s - p.d[1] * k, q.t + p.d[0] * k, q.y + LY.post]; };   // 灯芯在哪

// ───────── 一件件的零件（全部直接用世界座标减掉岛中心）─────────
function parts(k, G) {
  const at3 = (s, t, y) => { const [x, z] = at(s, t); return [x - CI.x, y, z - CI.z]; }, add = (p, d, m) => [p[0] + d[0] * m, p[1] + d[1] * m, p[2] + d[2] * m], T = { at3, add, G };
  // 不规则的厚石板：顶面中间踩得凹一点、边缘崩过；(ds, dt)＝往前的方向、a 前后半长、b 左右半宽、th 多厚
  T.slab = (c, ds, dt, a, b, th, seed, { n = 8, dish = 0.028, sq = 3.4, col = pick(S, h1(seed + 0.3)), moss = 0.45, rough = 0.13, tilt = 0, lite = false, hide = 0, poly = null } = {}) => {
    const R = dice(seed + 5), F = dirW(ds, dt), Q = dirW(-dt, ds), P = [], uo = R() * 9, vo = R() * 9; if (poly) { n = poly.length; for (const q of poly) P.push([q[0], q[1], R()]); } else for (let i = 0; i < n; i++) { const w = ((i + 0.5 + (R() - 0.5) * 0.55) / n) * TAU, x = cos(w), z = sin(w), q = (abs(x) ** sq + abs(z) ** sq) ** (-1 / sq) * (1 - rough * R()); P.push([x * q * a, z * q * b, R()]); }
    if (!lite && n > 6) { const O = P.splice(0); for (let i = 0; i < n; i++) { const p = O[i], q = O[(i + 1) % n], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, f = 0.3 + 0.4 * R(), e = min(0.035, l * 0.08) * (R() < 0.3 ? -2.1 * R() : 1 - 1.6 * R()); P.push(p, [mix(p[0], q[0], f) + ((q[1] - p[1]) / l) * e, mix(p[1], q[1], f) - ((q[0] - p[0]) / l) * e, R()]); } n *= 2; }
    const pt = (x, z, y) => [c[0] + F[0] * x + Q[0] * z, c[1] + y + x * tilt, c[2] + F[2] * x + Q[2] * z], shine = mixC(shade(col, 1.10), col, 0.3), edge = mixC(shade(col, 0.86), MOSS, moss * 0.75), low = mixC(shade(col, 0.5), DIRT, 0.55), o = k.vert(pt(0, 0, -dish), [0, 1, 0], shine, uo, vo), A = [], B = [], C = [], D = [];
    let e = uo; for (let i = 0; i <= n; i++) { const [x, z, r] = P[i % n], l = hypot(x, z) || 1, out = [(F[0] * x + Q[0] * z) / l, 0, (F[2] * x + Q[2] * z) / l], w = lite ? 0 : 0.03 + 0.025 * r, m = [out[0], 0.12, out[2]], q = pt(x, z, lite ? -0.004 * r : -0.022 - 0.03 * r); if (i) e += hypot(x - P[i - 1][0], z - P[i - 1][1]); A.push(k.vert(pt(x * (1 - w / l), z * (1 - w / l), -0.004 * r), [-out[0] * dish, 1, -out[2] * dish], r > 0.55 ? edge : mixC(col, edge, 0.5), x + uo, z + vo)); B.push(k.vert(q, [out[0] * 0.5, 0.85, out[2] * 0.5], edge, x + uo, z + vo)); C.push(k.vert(q, m, mixC(col, edge, 0.4), e, vo)); D.push(k.vert(pt(x * 1.05, z * 1.05, -th), m, low, e, vo + th)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.tri(o, A[i], A[j]); if (!lite) { k.tri(A[i], B[i], B[j]); k.tri(A[i], B[j], A[j]); } if ((P[i][0] + P[j][0]) * hide > a * 1.1) continue; k.tri(C[i], D[i], D[i + 1]); k.tri(C[i], D[i + 1], C[i + 1]); }   // hide：朝山里、埋在上一级石阶下面的侧面不用做
  };
  // 石头：压扁的球，照乱数凹凸；底下暗、朝天的地方长苔
  T.rock = (p, r, seed, { sq = 0.72, moss = 0.6, nu = 7, nv = 4, col = pick(S, h1(seed + 0.7)), sink = 0.35 } = {}) => {
    const R = dice(seed + 3), B = Array.from({ length: (nu + 1) * (nv + 1) }, () => R()), rx = r * mix(0.85, 1.25, R()), rz = r * mix(0.8, 1.15, R()), w = R() * TAU, cw = cos(w), sw = sin(w), cy = p[1] + r * sq * (1 - sink * 2), mo = mixC(col, MOSS, moss), lo = mixC(shade(col, 0.45), DIRT, 0.4);
    k.surf((i, j) => { const b = B[(i % nu) + (nu + 1) * j]; return j <= 1 ? (b > 0.35 ? mo : col) : j >= nv - 1 ? lo : b > 0.7 ? mo : col; }, nu, nv, (i, j) => { const a = ((i % nu) / nu) * TAU, b = (j / nv) * PI * 0.94, q = j && j < nv ? 1 - 0.30 * B[(i % nu) + (nu + 1) * j] : 0.92, x = cos(a) * sin(b) * rx * q, z = sin(a) * sin(b) * rz * q; return [p[0] + x * cw - z * sw, cy + cos(b) * r * sq * q, p[2] + x * sw + z * cw]; }, (q) => [q[0] - p[0], q[1] - cy, q[2] - p[2]]);
  };
  // 圆木：微微弯、两头看得到年轮的断面
  T.log = (a, b, r0, r1 = r0, sides = 7, col = LOG[0], seg = 3, seed = 1, bend = 0.05) => { const R = dice(seed + 77), l = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), P = Array.from({ length: seg + 1 }, (_, i) => { const f = i / seg, m = sin(f * PI) * bend * l * 0.25; return [mix(a[0], b[0], f) + (R() - 0.5) * m, mix(a[1], b[1], f) + (R() - 0.5) * m, mix(a[2], b[2], f) + (R() - 0.5) * m]; }); k.tube(col, P, (t) => mix(r0, r1, t) * (1 + 0.06 * sin(t * 17 + seed)), sides, { caps: false }); const e = (p, q, r) => { const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; k.disc(CUT, add(p, d, 0.004 / (hypot(...d) || 1)), r * 0.99, d, sides + 1); }; if (r0 > 0.045) { e(P[0], P[1], r0); e(P[seg], P[seg - 1], r1); } };
  return T;
}
// 一段直的围栏挡人：a、b＝两头（减过岛中心的座标）
const wallS = (a, b, d, top) => { const x0 = a[0] + CI.x, z0 = a[2] + CI.z, x1 = b[0] + CI.x, z1 = b[2] + CI.z, L = hypot(x1 - x0, z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; return { x, z, r: L / 2 + 0.1, h: { x, z, w: L, d, yaw: Math.atan2(z1 - z0, x1 - x0), top } }; };
const yawA = (a) => Math.atan2(CI.sa * cos(a) + CI.ca * sin(a), CI.ca * cos(a) - CI.sa * sin(a));   // 本地方向角 → 世界方向角
// 石灯：座、柱、灯室（四根石条围着火）、大盖子、顶珠
function stoneLamp(k, c, s = 1, seed = 1) {
  const [x, y, z] = c, a = pick(S, h1(seed)), m = mixC(a, MOSS, 0.5), q = (L, n, col) => k.turn(col, L, n, x, y, z, s);
  q([[0.30, -0.3], [0.30, 0.10], [0.26, 0.16], [0.17, 0.17]], 7, m); q([[0.135, 0.16], [0.105, 0.60], [0.125, 0.82]], 6, a); q([[0.12, 0.80], [0.25, 0.90], [0.26, 0.97], [0.22, 0.98], [0, 0.98]], 6, a);
  for (let i = 0; i < 4; i++) { const w = i * PI / 2 + PI / 4 + 0.26; k.rbox(a, x + cos(w) * 0.145 * s, y + 1.16 * s, z + sin(w) * 0.145 * s, 0.05 * s, 0.38 * s, 0.05 * s, { b: 0, ry: -w }); }
  q([[0, 1.33], [0.24, 1.33], [0.345, 1.335], [0.35, 1.385], [0.27, 1.45], [0.13, 1.55], [0.07, 1.58]], 6, m); q([[0.06, 1.57], [0.085, 1.62], [0.08, 1.68], [0.03, 1.75], [0, 1.77]], 6, a);
}
// 木柱灯：歪一点的圆木柱、横臂、斜撑、铁提灯
function postLamp(k, T, s, t, y, D, seed) {
  const r = h1(seed), b = T.at3(s, t, y - 0.35), top = T.add([b[0], y + 2.55, b[2]], D, -0.05 + 0.08 * r), A = (h, d) => T.add([b[0], y + h, b[2]], D, d), [gx, gy, gz] = A(LY.post, 0.44); T.log(b, top, 0.092, 0.07, 6, LOG[floor(r * 3)], 2, seed, 0.03);
  k.tube(W[3], [A(2.36, -0.12), A(2.38, 0.2), A(2.35, 0.56)], (f) => 0.042 - 0.008 * f, 5); k.rod(W[3], A(1.98, 0.05), A(2.33, 0.34), 0.026, 0.024, 5); k.ring(ROPE, A(2.31, 0), 0.085, 0.024, [0, 1, 0], 8, 3);
  k.rod(IRON, [gx, gy + 0.23, gz], [gx, gy + 0.36, gz], 0.006, 0.006, 4); k.turn(IRON, [[0.13, 0.105], [0.125, 0.12], [0.05, 0.19], [0.022, 0.225], [0, 0.23]], 7, gx, gy, gz); k.turn(IRON, [[0, -0.165], [0.05, -0.155], [0.085, -0.13], [0.085, -0.105], [0, -0.105]], 6, gx, gy, gz);
  for (let i = 0; i < 4; i++) { const w = i * PI / 2 + PI / 4 + 0.26, c = cos(w) * 0.088, d = sin(w) * 0.088; k.rod(IRON, [gx + c, gy - 0.11, gz + d], [gx + c, gy + 0.11, gz + d], 0.007, 0.007, 4); }
}

// ───────── 近的那份：分三大块（主路下半截、主路上半截＋看台、去吊桥的路＋营火），一段一段砌 ─────────
export function* pathGeo(G = hL, lay = layout(G)) {
  const H = [0, 1, 2, 3, 4, 5, 6].map(() => ({ p: [], n: [], c: [], t: [], i: [] })), K = H.map((h) => solidKit(h)), TT = K.map((k) => parts(k, G)), half = BIG.m - 60, solids = [], solid = (s, t, r, top = null) => { const [x, z] = at(s, t); solids.push(top === null ? { x, z, r } : { x, z, r, h: { x, z, w: r * 1.6, d: r * 1.6, yaw: 0, top } }); };
  const which = (id, u) => (id ? 2 : u < half / 2 ? 0 : u < half ? 3 : 4 + min(2, floor(((u - half) / (LEN[0] - half)) * 3)));
  // ── 路面
  for (let id = 0; id < 3; id++) for (let i = 0; i < lay[id].length; i++) {
    if (i % 12 === 11) yield; const q = lay[id][i], w = which(id, q.u0), k = K[w], T = TT[w], p = on(id, (q.u0 + q.u1) / 2), R = dice(q.r);
    if (q.k === 'step') { const a = (q.u1 - q.u0) / 2 + 0.10, two = q.w > 1.18 && R() < 0.4, cut = two ? mix(-0.35, 0.35, R()) * q.w : 0;   // 有的一级是两块拼的
      for (const [v0, v1] of two ? [[-q.w, cut - 0.02], [cut + 0.02, q.w]] : [[-q.w, q.w]]) { const [s, t] = off(p, q.v + (v0 + v1) / 2, two ? -0.03 + (R() - 0.5) * 0.08 : -0.03); T.slab(T.at3(s, t, q.y - (two ? R() * 0.025 : 0)), ...p.d, a, (v1 - v0) / 2, q.h + (id === 2 ? 0.7 : 0.30) + liftY(id, q.u1), q.r + round(v0 * 50), { n: two ? 6 : 7, moss: 0.3 + 0.5 * R(), tilt: (R() - 0.5) * 0.04, dish: two ? 0.012 : 0.03, hide: id === 2 ? 0 : q.dir }); }
    } else if (q.k === 'log') { const e = on(id, q.u0 + 0.1), r = 0.085 + 0.03 * R(); T.log(T.at3(...off(e, q.v + q.w), q.y - r + 0.02), T.at3(...off(e, q.v - q.w), q.y - r + 0.01), r, r * 0.92, 7, pick(LOG, R()), 1, q.r, 0); for (const v of [q.w * 0.72, -q.w * 0.72]) { const [s, t] = off(e, q.v + v, -r - 0.03); k.rod(LOG[2], T.at3(s, t, q.y - 0.35), T.at3(s, t, q.y + 0.03 + 0.04 * R()), 0.032, 0.026, 4, true); } }
    else { const [s, t] = off(p, q.v), w2 = R() * TAU; T.slab(T.at3(s, t, q.y), cos(w2), sin(w2), q.w * mix(0.75, 1, R()), q.w, 0.2, q.r, { n: 6, sq: 2.4, dish: 0.012, moss: 0.7, rough: 0.2, lite: true }); }
  }
  yield;
  // ── 路边：散石头（大小差很多）
  for (let id = 0; id < 3; id++) { const R = dice(4401 + id); let n = 0; for (let u = 1; u < LEN[id] - 1; u += 0.7 + 1.9 * R()) {
    if (skip(id, u)) continue; const p = on(id, u), w = which(id, u), g = abs(on(id, u + 1).y - on(id, u - 1).y) / 2; for (const sd of [1, -1]) {
      if (R() > (g > 0.15 ? 0.44 : 0.24)) continue; const big = R() ** 3, v = sd * (HW + 0.22 + 0.35 * R() + big * 0.35), [s, t] = off(p, v), y = G(s, t), b = brookL(s, t), r = mix(0.13, 0.52, big); if (abs(y - p.y) > 1.3 || b[0] < b[2] + 0.3 || LAMPS.some((l) => l.id === id && abs(l.u - u) < 0.8 && l.v * sd > 0)) continue; TT[w].rock(TT[w].at3(s, t, y), r, floor(R() * 1e6), { nu: r > 0.25 ? 9 : 6, nv: r > 0.25 ? 5 : 3, sq: mix(0.55, 0.85, R()) }); if (r > 0.38) solid(s, t, r * 0.8, y + r); if (++n % 14 === 0) yield; } } }
  { const T = TT[1], R = dice(3131), e = LEN[0] - LOOK.r; for (let u = e - 17; u < e - 0.2; u += 1.0 + 0.4 * R()) { const p = on(0, u), l = liftY(0, u), y = p.y + l; for (const sd of [1, -1]) { const r = mix(0.46, 0.74, R()), [s, t] = off(p, sd * (1.42 + r * 0.55)); T.rock(T.at3(s, t, y - r * 0.55), r, floor(R() * 1e6), { sq: 0.85, moss: 0.75, sink: 0.3 }); if (l > 1.1) T.rock(T.at3(...off(p, sd * (1.7 + r * 0.6), 0.3), y - l * 0.75 - 0.3), r * 1.35, floor(R() * 1e6), { sq: 0.95, moss: 0.8, sink: 0.3 }); } }
    for (const sd of [1, -1]) { let a = null; for (let i = 0; i <= 16; i++) { const u = e - 17.3 + (17.6 * i) / 16, p = on(0, u), b = T.at3(...off(p, sd * 1.38), p.y + liftY(0, min(u, e - 0.05))); if (a) solids.push(wallS(a, b, 0.16, max(a[1], b[1]) + 0.75)); a = b; } }   /* 护石挡人：以前只有样子，走过去会掉下两米 */ yield; }   // 山顶石阶两边的护石：垫高的那一段不能露出光秃秃的侧面
  // ── 靠崖边的扶手：木桩拉两条绳（只放在外面 9 米内掉得最深的那几段，不是整条路都围）
  const DROP = 9;
  for (let id = 0; id < 2; id++) for (const sd of [1, -1]) {
    let run = [], w0 = -1; const flush = () => { if (run.length > 2) { const k = K[w0], T = TT[w0], top = run.map(([s, t, y, r]) => { const b = T.at3(s + (r - 0.5) * 0.12, t + (h1(r) - 0.5) * 0.12, y + 0.98 + 0.12 * r); T.log(T.at3(s, t, y - 0.3), b, 0.07, 0.056, 6, pick(LOG, r), 1, round(r * 999), 0); k.ring(ROPE, [b[0], b[1] - 0.14, b[2]], 0.07, 0.018, [0, 1, 0], 6, 3); return b; }); for (let i = 0; i + 1 < top.length; i++) { const a = top[i], b = top[i + 1]; k.tube(ROPE, catenary([a[0], a[1] - 0.14, a[2]], [b[0], b[1] - 0.14, b[2]], 0.10 + 0.07 * run[i][3], 4), 0.021, 4, { caps: false }); k.tube(ROPE, catenary([a[0], a[1] - 0.52, a[2]], [b[0], b[1] - 0.52, b[2]], 0.07, 3), 0.014, 3, { caps: false }); solids.push(wallS(a, b, 0.14, max(a[1], b[1]))); } } run = []; };
    for (let u = 6; u < LEN[id] - 3; u += 2.5) { const p = on(id, u), w = which(id, u), [s, t] = off(p, sd * (HW + 0.34)), y = G(s, t), bad = skip(id, u) || p.y - G(...off(p, sd * (HW + 9))) < DROP || p.y - G(...off(p, sd * (HW + 4))) < 2.6 || abs(y - p.y) > 0.6 || LAMPS.some((l) => l.id === id && abs(l.u - u) < 0.7 && l.v * sd > 0); if (bad || w !== w0) { flush(); w0 = w; } if (!bad) run.push([s, t, y, h1(u * 3 + sd)]); } flush(); yield; }
  // ── 圆木桥（瀑布正前方）：v>0＝瀑布那一边
  { const k = K[1], T = TT[1], R = dice(5150), { a, b, m } = BIG, P = (u, v, h) => T.at3(...off(on(0, u), v * up), bigY(u) + h), G2 = (u, v) => G(...off(on(0, u), v * up));
    for (const [v, r] of [[-0.95, 0.27], [0.05, 0.30], [1.0, 0.28]]) k.tube(LOG[floor(R() * 3)], Array.from({ length: 9 }, (_, i) => P(mix(a - 0.7, b + 0.7, i / 8), v, -0.20 - r)), (f) => r * (1.06 - 0.12 * f), 9);   // 三根大梁
    for (const u of [m - 3.9, m - 1.3, m + 1.3, m + 3.9]) { const w = abs(u - m) < 3; T.log(P(u, -1.3, -0.86), P(u, w ? 3.0 : 1.5, w ? -0.42 : -0.82), 0.15, 0.13, 7, LOG[1], 2, round(u * 9)); } for (const u of [m - 2.4, m, m + 2.4]) T.log(P(u, 0.6, -0.34), P(u, BW + bay(u) + 0.12, -0.24), 0.10, 0.09, 7, LOG[0], 1, round(u * 7)); for (const u of [m - 1.9, m + 1.9]) T.log(P(u, 1.15, -1.5), P(u, 2.75, -0.36), 0.085, 0.08, 6, LOG[2], 1, round(u));   // 横梁、撑着看瀑布那一块的斜撑
    yield; for (let u = a, i = 0; u < b; i++) { const w = 0.185 + 0.05 * R(), y = -0.085 + 0.012 * (R() - 0.5); k.tube(shade(pick(W, R()), mix(0.82, 1.08, R())), [P(u, -BW - 0.10 * R(), y), P(u + 0.05 * (R() - 0.5), BW + bay(u) + 0.12 * R(), y)], w * 0.52, 7, { squash: [0.72, 1] }); u += w + 0.012; if (i % 24 === 23) yield; }   // 桥面：一根根压扁的圆木
    for (const u of [mix(a, b, 0.24), mix(a, b, 0.76)]) { const g = min(G2(u, -0.9), G2(u, 1.1)) - 0.4, y = P(u, 0, 0)[1], c0 = P(u, -1.15, 0), c1 = P(u, 1.0, 0); for (const [v, e] of [[-0.75, -1.25], [0.85, 1.35]]) { const q = P(u, e, 0); q[1] = g; T.log(q, P(u, v, -0.55), 0.17, 0.15, 8, LOG[0], 2, round(u * 3 + v)); T.rock([q[0], G2(u, e) - 0.05, q[2]], 0.42 + 0.2 * R(), round(u * 50 + v), { moss: 0.8 }); } T.log([c0[0], mix(g, y, 0.35), c0[2]], [c1[0], mix(g, y, 0.78), c1[2]], 0.07, 0.06, 6, LOG[2], 1, 3); }   // 桥脚
    yield; for (const sd of [-1, 1]) { const n = 9, E = (u) => (sd < 0 ? 0.10 - BW : BW + bay(u) - 0.10), U = Array.from({ length: n + 1 }, (_, i) => mix(a + 0.25, b - 0.25, i / n)); U.forEach((u, i) => { T.log(P(u, E(u), -0.35), P(u, E(u) + sd * 0.05, 1.06 + 0.10 * R()), 0.078, 0.064, 7, pick(LOG, R()), 2, i * 31 + sd, 0.03); k.ring(ROPE, P(u, E(u), 0.96), 0.074, 0.015, [0, 1, 0], 7, 3); });
      for (const [h, r] of [[0.99, 0.058], [0.50, 0.044]]) k.tube(LOG[h > 0.6 ? 1 : 0], Array.from({ length: n * 2 + 1 }, (_, i) => { const u = mix(a - 0.1, b + 0.1, i / (n * 2)); return P(u, E(u) + 0.01 * sd, h + 0.03 * sin(i * 2.1)); }), (f) => r * (1 + 0.12 * sin(f * 21)), 6);
      for (let i = 0; i < n; i++) { const x = R() < 0.5; k.rod(LOG[2], P(U[i] + 0.08, E(U[i]), x ? 0.06 : 0.92), P(U[i + 1] - 0.08, E(U[i + 1]), x ? 0.92 : 0.06), 0.030, 0.026, 5); solids.push(wallS(P(U[i], E(U[i]), 0), P(U[i + 1], E(U[i + 1]), 0), 0.18, bigY(U[i]) + 1.05)); } for (const [u0, u1, q] of [[a - 0.6, a + 0.3, a], [b - 0.3, b + 0.6, b]]) solids.push(wallS(P(u0, E(q), 0), P(u1, E(q), 0), 0.18, bigY(q) + 1.05)); /* 桥头多挡一截，才不会从大梁两边掉下去 */ }
    for (const [u, f] of [[a, -1], [b, 1]]) { for (const v of [-1.75, -0.9, 0.2, 1.1, 1.85]) { const q = P(u + f * 0.15, v, 0); T.rock([q[0], G2(u + f * 0.15, v) - (abs(v) > 1.5 ? 0.1 : 0.45), q[2]], 0.34 + 0.22 * R(), round(u * 9 + v * 13), { moss: 0.7 }); if (abs(v) > 1.5) solid(...off(on(0, u + f * 0.15), v * up), 0.4, q[1] + 0.5); } const p = on(0, u + f * 0.35); T.slab(T.at3(p.s, p.t, p.y + 0.05), ...p.d, 0.42, 1.35, 0.4, round(u * 3), { n: 9 }); } }
  yield;
  // ── 泉水上的踏脚石
  for (const q of fordStones(G)) { const p = on(0, q.u), [s, t] = off(p, q.v), T = TT[1]; T.slab(T.at3(s, t, q.y), ...p.d, q.a, q.b, max(0.35, q.y - G(s, t) + 0.35), round(q.u * 77), { n: 9, sq: 2.3, dish: 0.02, moss: 0.75, rough: 0.16 }); }
  // ── 沙滩：码头头上的木平台、上主路的木板、小木桥
  { const k = K[0], T = TT[0], R = dice(777), { s0, s1, t0, t1, y } = PIERW, X = [dirW(1, 0), [0, 1, 0], dirW(0, 1)]; for (let t = t0; t < t1; ) { const w = 0.20 + 0.06 * R(); k.rbox(shade(pick(W, R()), mix(0.85, 1.05, R())), ...T.at3((s0 + s1) / 2 + 0.06 * (R() - 0.5), t + w / 2, y - 0.03 - 0.006 * R()), s1 - s0 + 0.10 * R(), 0.06, w - 0.012, { b: 0, ax: X }); t += w; }
    for (const s of [s0 + 0.35, (s0 + s1) / 2, s1 - 0.35]) { T.log(T.at3(s, t0 + 0.1, y - 0.18), T.at3(s, t1 - 0.1, y - 0.18), 0.10, 0.10, 6, LOG[1], 1, round(s * 9)); for (const t of [t0 + 0.4, (t0 + t1) / 2, t1 - 0.4]) T.log(T.at3(s, t, G(s, t) - 0.7), T.at3(s, t, y - 0.1), 0.13, 0.115, 8, LOG[0], 1, round(s * 7 + t * 3)); }
    for (let u = RAMP.a; u < RAMP.b; ) { const w = 0.22 + 0.05 * R(), p = on(0, u); k.rbox(shade(pick(W, R()), mix(0.85, 1.05, R())), ...T.at3(p.s, p.t, rampY(u) - 0.03), 2.5 + 0.12 * R(), 0.06, w - 0.012, { b: 0, ax: [dirW(-p.d[1], p.d[0]), [0, 1, 0], dirW(...p.d)] }); u += w; } for (const v of [-0.95, 0.95]) k.tube(LOG[1], [RAMP.a, (RAMP.a + RAMP.b) / 2, RAMP.b].map((u) => T.at3(...off(on(0, u), v), rampY(u) - 0.16)), 0.10, 6);
    const k2 = K[2], T2 = TT[2], P = (u, v, h) => T2.at3(...off(on(1, u), v), smY(u) + h); for (const v of [-0.62, 0.62]) k2.tube(LOG[0], Array.from({ length: 7 }, (_, i) => P(mix(0, SMALL.b + 0.4, i / 6), v, -0.30)), (f) => 0.21 - 0.03 * f, 8); for (let u = SMALL.a; u < SMALL.b; ) { const w = 0.20 + 0.06 * R(), p = on(1, u + w / 2); k2.rbox(shade(pick(W, R()), mix(0.82, 1.06, R())), ...P(u + w / 2, 0.05 * (R() - 0.5), -0.035), 2.35 + 0.18 * R(), 0.07, w - 0.014, { b: 0, ax: [dirW(-p.d[1], p.d[0]), [0, 1, 0], dirW(...p.d)] }); u += w; }
    const n = max(3, round(SMALL.b / 2)); for (const sd of [-1, 1]) { const A = Array.from({ length: n + 1 }, (_, i) => mix(2.6, SMALL.b - 0.1, i / n)), Q = (u, h) => P(u, sd * 1.12, h); A.forEach((u, i) => { const q = off(on(1, u), sd * 1.12); T2.log(i % 2 ? Q(u, -0.3) : T2.at3(...q, G(...q) - 0.6), Q(u, 0.92 + 0.06 * R()), 0.075, 0.062, 7, pick(LOG, R()), 2, i * 7 + sd, 0.03); }); for (let i = 0; i < n; i++) { k2.tube(ROPE, catenary(Q(A[i], 0.84), Q(A[i + 1], 0.84), 0.11, 6), 0.022, 5, { caps: false }); solids.push(wallS(Q(A[i], 0), Q(A[i + 1], 0), 0.14, smY(A[i]) + 0.95)); } } }
  yield;
  yield* lookout(K[1], TT[1], solids);
  // ── 灯
  for (const q of LAMPS) { const w = which(q.id, q.u), T = TT[w], p = on(q.id, q.u); if (q.st) stoneLamp(K[w], T.at3(q.s, q.t, q.y), 1, round(q.u * 13)); else postLamp(K[w], T, q.s, q.t, q.y, dirW(-p.d[1] * q.face, p.d[0] * q.face), round(q.u * 17)); solid(q.s, q.t, q.st ? 0.3 : 0.16); }
  yield;
  campfire(K[2], TT[2], G, solids);
  return { H: H.map((h) => ({ p: new Float32Array(h.p), n: new Float32Array(h.n), c: new Float32Array(h.c), t: new Float32Array(h.t), i: new Uint32Array(h.i) })), solids };
}
// 泉水上的踏脚石：顶面跟着两岸的地，中间最低只比水高 0.26 米；相邻两块高低差太多就垫高一点
let FS = null, FG = null; function fordStones(G) { if (FS && FG === G) return FS; FG = G; const R = dice(622), out = []; for (let u = FORD.a + 0.35; u < FORD.b; ) { const p = on(0, u), v = (R() - 0.5) * 0.22, [s, t] = off(p, v), b = brookL(s, t), a = 0.34 + 0.10 * R(); out.push({ u, v, a, b: a * mix(1.15, 1.6, R()), y: max(G(s, t) + 0.10, b[1] + 0.26 + 0.05 * R()) }); u += a * 2 + 0.04 + 0.08 * R(); } for (let c = 0; c < 8; c++) for (let i = 1; i < out.length; i++) { const d = out[i].y - out[i - 1].y; if (d > 0.42) out[i - 1].y += (d - 0.42) * 0.7; else if (d < -0.42) out[i].y += (-d - 0.42) * 0.7; } return (FS = out); }

// 看台：一圈圈的石板地、中间方位石、矮石墙、长石凳、老石灯；大石板两边和尽头的矮木桩粗绳
const LAMP_A = () => { const q = on(0, LEN[0] - LOOK.r); return Math.atan2(q.t - LOOK.t, q.s - LOOK.s) + 0.52; };
function* lookout(k, T, solids) {
  const R = dice(8811), Y = LOOK.y, A0 = LOOK.dir * D2R, dv = [-cos(A0), sin(A0)], P = (r, a, h) => T.at3(LOOK.s + r * cos(a), LOOK.t + r * sin(a), Y + h), aD = Math.atan2(dv[1], dv[0]), aP = LAMP_A() - 0.52, near = (a, b) => abs(Math.atan2(sin(a - b), cos(a - b))), box = (r, a, w, d, top) => { const [x, z] = at(LOOK.s + r * cos(a), LOOK.t + r * sin(a)); solids.push({ x, z, r: hypot(w, d) / 2, h: { x, z, w, d, yaw: yawA(a) + PI / 2, top } }); };
  let i = 0; const wob = (r, a) => (r < 1.5 || r > 7 ? r : r + 0.10 * sin(a * 5 + r * 3) + 0.07 * sin(a * 11 + r * 7)), RG = [1.40, 2.62, 3.98, 5.45, 7.16]; for (const [g, n] of [[0, 7], [1, 10], [2, 14], [3, 17]]) {   // 一圈圈的大石板：相邻两块共用同一条歪歪的边，所以缝很细
    const w = Array.from({ length: n }, () => 0.7 + 0.6 * R()), sum = w.reduce((x, y) => x + y, 0), E = []; let a = R() * 6; for (let j = 0; j < n; j++) { E.push([a + (R() - 0.5) * 0.25 / RG[g], a + (R() - 0.5) * 0.25 / RG[g + 1]]); a += (w[j] / sum) * TAU; } E.push([E[0][0] + TAU, E[0][1] + TAU]);
    for (let j = 0; j < n; j++) { const [a0, a1] = E[j], [b0, b1] = E[j + 1], m = (a0 + b1) / 2, r0 = RG[g], r1 = RG[g + 1], rm = (r0 + r1) / 2, u = 0.018, q = (r, a, dr, da) => { const v = wob(r, a) + dr, e = a + da / r - m; return [v * cos(e) - rm, v * sin(e)]; }; T.slab(P(rm, m, 0.045 + 0.016 * R()), cos(m), sin(m), 1, 1, g > 2 && near(m, aP) < 0.9 ? 2.5 : 0.34, 9000 + ++i, { dish: 0.006, moss: 0.35 + 0.12 * g, poly: [q(r1, a1, -u, u), q(r1, (a1 + b1) / 2, -u, 0), q(r1, b1, -u, -u), q(r0, b0, u, -u), q(r0, (a0 + b0) / 2, u, 0), q(r0, a0, u, u)] }); } yield; }
  // 方位石：圆盘、八个尖（四长四短），长的那个对着石板那边
  k.turn(S[1], [[1.38, -0.25], [1.38, 0.05], [1.35, 0.075], [0, 0.075]], 24, ...P(0, 0, 0)); k.turn(shade(S[3], 0.72), [[1.22, 0.078], [1.14, 0.078]], 24, ...P(0, 0, 0)); for (let j = 0; j < 8; j++) { const a = aD + j * PI / 4, L = j % 2 ? 0.66 : 1.06, b = j % 2 ? 0.10 : 0.15; for (const s of [1, -1]) k.poly(s > 0 ? shade(S[2], 1.16) : shade(S[3], 0.62), [P(0, 0, 0.088), P(L, a, 0.082), P(hypot(b, b * 1.7), a + s * 0.42, 0.082)], [0, 1, 0]); }
  // 矮石墙：两层乱石；路口、石板那边留空
  const half = Math.asin(min(1, (LOOK.w / 2 + 0.1) / 6.9)); for (let c = 0; c < 2; c++) { let a = c * 0.05; while (a < TAU) { const w = (0.42 + 0.40 * R()) / 6.9, m = a + w / 2; if (near(m, aD) > half + 0.02 && near(m, aP) > 0.30) T.slab(P(6.95 + 0.05 * (R() - 0.5), m, 0.40 + c * 0.32 + 0.05 * R()), cos(m), sin(m), 0.27 + 0.05 * R(), w * 6.9 / 2 - 0.008, 0.38, 9500 + ++i, { n: 7, sq: 4.5, dish: -0.02, moss: c ? 0.8 : 0.4, rough: 0.12, lite: true }); a += w; } yield; }
  for (let a = 0; a < TAU; a += 0.16) if (near(a, aD) > half + 0.06 && near(a, aP) > 0.36) box(6.95, a, 1.15, 0.5, Y + 0.8); for (const v of [-1, 1]) box(6.95, aP + v * 0.295, 1.1, 0.5, Y + 0.8);   // 最后两块＝石阶上来的入口两个角
  // 长石凳：背靠矮墙；弯的，三块坐板、四只石脚
  for (const sd of [1, -1]) { const am = aD + sd * (half + 0.72); for (let j = 0; j < 3; j++) { const m = am + (j - 1) * 0.29; T.slab(P(5.95, m, 0.50), cos(m), sin(m), 0.27, 0.83, 0.13, 9900 + j + sd * 9, { n: 8, sq: 7, dish: 0.014, moss: 0.25, rough: 0.04 }); } for (let j = 0; j < 4; j++) { const m = am + (j - 1.5) * 0.29; T.slab(P(5.95, m, 0.38), cos(m), sin(m), 0.21, 0.13, 0.42, 9950 + j + sd * 9, { n: 6, sq: 7, dish: 0, rough: 0.06 }); if (j < 3) box(5.95, am + (j - 1) * 0.29, 1.7, 0.55, Y + 0.5); } }
  { const c = P(5.7, LAMP_A(), 0.04); stoneLamp(k, c, 1.35, 77); solids.push({ x: c[0] + CI.x, z: c[2] + CI.z, r: 0.42 }); }
  yield;
  // 大石板的边：矮木桩、两条粗绳，尽头也围起来（位置都照 LOOK 算）
  const E = (f, v) => T.at3(LOOK.s + dv[0] * f - dv[1] * v, LOOK.t + dv[1] * f + dv[0] * v, Y), hw = LOOK.w / 2 - 0.45, f0 = 7.2, f1 = LOOK.len - 0.9, seq = [], n = round((f1 - f0) / 2.0), nr = (f) => hw * (1 - 0.16 * ss(LOOK.len - 7, LOOK.len, f)), m = 3; for (let j = 0; j <= n; j++) { const f = mix(f0, f1, j / n); seq.push([f, -nr(f)]); } for (let j = 1; j < m; j++) seq.push([f1 + 0.25 * sin(PI * j / m), mix(-nr(f1), nr(f1), j / m)]); for (let j = n; j >= 0; j--) { const f = mix(f0, f1, j / n); seq.push([f, nr(f)]); }
  const top = seq.map(([f, v], j) => { const a = E(f, v), r = h1(j + 40), b = [a[0] + (r - 0.5) * 0.10, a[1] + 0.86 + 0.10 * r, a[2] + (h1(j + 9) - 0.5) * 0.10]; T.log([a[0], a[1] - 0.35, a[2]], b, 0.105, 0.09, 8, pick(LOG, r), 1, j, 0); T.rock([a[0] + 0.13, a[1] - 0.02, a[2] + 0.05], 0.13 + 0.05 * r, j * 5 + 2, { nu: 5, nv: 3 }); k.ring(ROPE, [b[0], b[1] - 0.17, b[2]], 0.105, 0.03, [0, 1, 0], 7, 3); return b; });
  for (let j = 0; j + 1 < top.length; j++) { const a = top[j], b = top[j + 1]; k.tube(ROPE, catenary([a[0], a[1] - 0.17, a[2]], [b[0], b[1] - 0.17, b[2]], 0.15 + 0.06 * h1(j), 6), 0.034, 5, { caps: false }); k.tube(ROPE, catenary([a[0], a[1] - 0.55, a[2]], [b[0], b[1] - 0.55, b[2]], 0.09, 4), 0.024, 4, { caps: false }); solids.push(wallS(a, b, 0.2, Y + 0.95)); }
}
// 营火：石圈、烧黑的柴、三脚架吊锅、圆木座椅、毯子、柴堆、水桶
function campfire(k, T, G, solids) {
  const R = dice(2024), Y = G(CAMP.s, CAMP.t), P = (r, a, h) => T.at3(CAMP.s + r * cos(a), CAMP.t + r * sin(a), Y + h), aw = Math.atan2(-CAMP.t, 60 - CAMP.s);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU + 0.1 * R(); T.rock(P(0.92 + 0.08 * R(), a, 0), 0.19 + 0.08 * R(), 300 + i, { nu: 12, nv: 7, moss: 0, col: shade(S[i % 5], 0.62), sq: 0.8, sink: 0.25 }); } k.turn(shade(CHAR, 0.9), [[0.86, 0.02], [0.5, 0.07], [0, 0.10]], 12, ...P(0, 0, 0));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.4 * R(); T.log(P(0.66 + 0.1 * R(), a, 0.10), P(0.06, a + 2.6, 0.52 + 0.12 * R()), 0.062, 0.05, 6, i % 2 ? CHAR : shade(LOG[2], 0.55), 2, i + 60, 0.03); } { const [x, z] = at(CAMP.s, CAMP.t); solids.push({ x, z, r: 1.1 }); }
  const X = P(0, 0, 2.28); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; T.log(P(1.32, a, -0.1), T.add(X, dirW(cos(a), sin(a)), -0.14), 0.042, 0.034, 6, LOG[i], 2, i + 90, 0.03); } for (let i = 0; i < 4; i++) k.ring(ROPE, [X[0], X[1] - 0.08 + i * 0.03, X[2]], 0.075, 0.016, [0, 1, 0], 8, 3); k.rod(IRON, [X[0], X[1] - 0.1, X[2]], [X[0], Y + 1.62, X[2]], 0.009, 0.009, 4); k.ring(IRON, [X[0], Y + 1.41, X[2]], 0.21, 0.009, [1, 0, 0.4], 16, 4); k.turn(IRON, [[0, 1.02], [0.14, 1.04], [0.23, 1.14], [0.245, 1.26], [0.215, 1.37], [0.235, 1.40], [0.20, 1.39], [0.19, 1.32]], 14, X[0], Y, X[2]);
  [[0.95, 2.5], [2.15, 2.2], [3.75, 2.6], [4.95, 2.1]].forEach(([o, L], i) => { const a = aw + o, r = 2.75 + 0.15 * R(), d = [-sin(a), cos(a)], c = [CAMP.s + r * cos(a), CAMP.t + r * sin(a)], q = (e, h) => T.at3(c[0] + d[0] * e, c[1] + d[1] * e, Y + h), [x, z] = at(...c); T.log(q(-L / 2, 0.24), q(L / 2, 0.25), 0.25, 0.23, 10, LOG[i % 3], 3, i + 40, 0.03); solids.push({ x, z, r: L / 2 + 0.1, h: { x, z, w: L, d: 0.5, yaw: yawA(a) + PI / 2, top: Y + 0.48 } });
    for (const e of [-0.7, 0.7]) T.rock(q(e, -0.05), 0.2, i * 3 + 700 + round(e), { nu: 5, nv: 3 });
    if (i % 2 === 0) { const col = tint(i ? '#7A3B32' : '#3F5A66', MC.cloth), col2 = tint('#C9B78E', MC.cloth), F = dirW(cos(a), sin(a)), D = dirW(...d), c3 = q(0.35, 0.245); k.surf((u) => (u % 5 === 2 ? col2 : col), 14, 8, (u, v) => { const e = (u / 14 - 0.5) * 0.72, w = mix(-0.25, PI + 0.25, v / 8), rr = 0.262 + 0.008 * sin(u * 1.7 + v), hang = v === 0 || v === 8 ? 0.10 + 0.03 * sin(u) : 0; return [c3[0] + D[0] * e + F[0] * cos(w) * rr, c3[1] + sin(w) * rr - hang, c3[2] + D[2] * e + F[2] * cos(w) * rr]; }, (p) => [p[0] - c3[0], p[1] - c3[1], p[2] - c3[2]]); } });   // 圆木座椅和搭在上面的毯子
  for (let i = 0; i < 9; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : 2, j = i - [0, 4, 7][row], a = aw + 4.4, d = [-sin(a), cos(a)], x = (j - (3 - row) / 2) * 0.24, c = [CAMP.s + 4.0 * cos(a) + d[0] * x, CAMP.t + 4.0 * sin(a) + d[1] * x], e = [cos(a) * 0.36, sin(a) * 0.36], g = G(CAMP.s + 4.0 * cos(a), CAMP.t + 4.0 * sin(a)); if (!i) { const [wx, wz] = at(CAMP.s + 4.0 * cos(a), CAMP.t + 4.0 * sin(a)); solids.push({ x: wx, z: wz, r: 0.55 }); } T.log(T.at3(c[0] - e[0], c[1] - e[1], g + 0.11 + row * 0.2), T.at3(c[0] + e[0], c[1] + e[1], g + 0.11 + row * 0.2), 0.115, 0.108, 7, LOG[i % 3], 1, i, 0); }
  { const c = P(2.5, aw + 5.75, 0.02); k.turn(W[2], [[0.17, 0], [0.19, 0.10], [0.185, 0.30], [0.17, 0.32]], 12, ...c); for (const [h, r] of [[0.07, 0.185], [0.26, 0.19]]) k.ring(IRON, [c[0], c[1] + h, c[2]], r, 0.011, [0, 1, 0], 12, 4); }
}

// ───────── 远的那份：从城里看得到的剪影 ─────────
export function pathLite() {
  const H = { p: [], n: [], c: [], t: [], i: [] }, k = solidKit(H), T = parts(k, hL), P = (u, v, h) => T.at3(...off(on(0, u), v * up), bigY(u) + h), B = (a, b, w, h, y, col) => { const d = [b[0] - a[0], 0, b[2] - a[2]], l = hypot(d[0], d[2]) || 1, f = [d[0] / l, 0, d[2] / l]; k.rbox(col, (a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, l, h, w, { b: 0, ax: [f, [0, 1, 0], [-f[2], 0, f[0]]] }); };
  const n = 4; for (let i = 0; i < n; i++) { const u0 = mix(BIG.a, BIG.b, i / n), u1 = mix(BIG.a, BIG.b, (i + 1) / n), a = P(u0, 0.3, 0), b = P(u1, 0.3, 0); B(a, b, 3.0, 0.5, (a[1] + b[1]) / 2 - 0.25, W[1]); for (const v of [-1.3, 1.4]) { const c = P(u0, v + (v > 0 ? bay(u0) : 0), 0), d = P(u1, v + (v > 0 ? bay(u1) : 0), 0); B(c, d, 0.12, 0.14, (c[1] + d[1]) / 2 + 0.98, LOG[1]); } }
  for (let i = 0; i < 9; i++) for (const v of [-1, 1]) { const u = mix(BIG.a, BIG.b, i / 8), a = P(u, v * 1.35 + (v > 0 ? bay(u) : 0), -0.3); k.rod(LOG[0], a, [a[0], a[1] + 1.35, a[2]], 0.08, 0.07, 3); }
  const A0 = LOOK.dir * D2R, dv = [-cos(A0), sin(A0)], aD = Math.atan2(dv[1], dv[0]), C = (r, a) => T.at3(LOOK.s + r * cos(a), LOOK.t + r * sin(a), 0); for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU, m = (a + b) / 2; if (abs(Math.atan2(sin(m - aD), cos(m - aD))) > 0.62) B(C(6.95, a), C(6.95, b), 0.5, 1.3, LOOK.y + 0.1, S[1]); }
  for (let f = 7.2; f < LOOK.len; f += 2.7) for (const v of [-1, 1]) { const w = v * (LOOK.w / 2 - 0.45), a = T.at3(LOOK.s + dv[0] * f - dv[1] * w, LOOK.t + dv[1] * f + dv[0] * w, LOOK.y); k.rod(LOG[0], a, [a[0], a[1] + 0.95, a[2]], 0.10, 0.09, 3); }
  { const { s0, s1, t0, t1, y } = PIERW; k.rbox(W[0], ...T.at3((s0 + s1) / 2, (t0 + t1) / 2, y - 0.1), s1 - s0, 0.2, t1 - t0, { b: 0, ax: [dirW(1, 0), [0, 1, 0], dirW(0, 1)] }); for (let i = 0; i < 3; i++) { const u0 = SMALL.b * i / 3, u1 = SMALL.b * (i + 1) / 3, a = T.at3(...off(on(1, u0), 0), smY(u0)), b = T.at3(...off(on(1, u1), 0), smY(u1)); B(a, b, 2.3, 0.35, (a[1] + b[1]) / 2 - 0.17, W[1]); } }
  for (const q of LAMPS) { const a = T.at3(q.s, q.t, q.y - 0.2), h = q.st ? 1.7 : 2.6; k.rod(q.st ? S[1] : LOG[0], a, [a[0], a[1] + h, a[2]], q.st ? 0.2 : 0.09, q.st ? 0.14 : 0.07, 3); } return H;
}

// ───────── 火星和烟（营火）─────────
function sparks(ctx, x, y, z) {
  const n = 46, m = 14, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); const A = new Float32Array((n + m) * 4), R = dice(61); for (let i = 0; i < n + m; i++) A.set([R(), R(), R(), i < n ? 0 : 1], i * 4); g.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n + m; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 8);
  const U = { uT: { value: 0 }, uK: { value: 1 }, uC: { value: new THREE.Color() } }, mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aS; uniform float uT; varying vec2 vQ; varying vec4 vS; varying float vL;
void main() { bool sm = aS.w > 0.5; float l = fract(uT * (sm ? 0.10 : 0.34 + 0.3 * aS.y) + aS.x), a = aS.y * 6.2832; vL = l; vS = aS; vQ = position.xy * 2.0;
  vec3 p = sm ? vec3(cos(a) * 0.12 + l * l * 1.9, 1.5 + l * 5.4, sin(a) * 0.12 + l * l * 0.7) : vec3(cos(a + l * 2.4) * (0.16 + 0.34 * aS.z) * (0.5 + l), 0.6 + l * (1.5 + 2.4 * aS.z), sin(a + l * 2.4) * (0.16 + 0.34 * aS.z) * (0.5 + l)) + vec3(sin(uT * 2.1 + aS.x * 40.0) * 0.12 * l, 0.0, cos(uT * 1.7 + aS.z * 30.0) * 0.12 * l);
  vec4 e = modelViewMatrix * vec4(p, 1.0); float s = sm ? 0.5 + l * 2.2 : 0.016 + 0.014 * aS.z; e.xy += position.xy * s; gl_Position = projectionMatrix * e; }`,
    fragmentShader: `uniform float uK, uT; uniform vec3 uC; varying vec2 vQ; varying vec4 vS; varying float vL;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; if (vS.w > 0.5) { float a = (1.0 - r) * (1.0 - r) * smoothstep(0.0, 0.18, vL) * (1.0 - smoothstep(0.45, 1.0, vL)) * 0.17 * smoothstep(0.25, 0.75, nz(vQ * 1.6 + vS.xy * 9.0 + vec2(0.0, -uT * 0.25)) * 0.7 + nz(vQ * 3.7 + vS.yz * 7.0) * 0.3 + 0.12); gl_FragColor = vec4(uC * a, a); } else { float a = (1.0 - r) * (1.0 - smoothstep(0.55, 1.0, vL)) * uK; gl_FragColor = vec4(mix(vec3(2.6, 1.15, 0.30), vec3(1.6, 0.35, 0.06), vL) * a, 0.0); } }` });
  mat.name = '營火的火星和煙'; const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.name = 'conpath-sparks'; o.userData.noMirror = true; o.renderOrder = 6; o.visible = false; ctx.scene.add(o); return { o, U };
}

// ───────── 材质：matCodes 的木头、石头、绳子、铁，再加大斑驳和青苔 ─────────
function pathMat(ctx) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); m.name = '針葉島山徑';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTkP; varying vec3 vWn;').replace('#include <project_vertex>', '#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTkP; varying vec3 vWn;'); matCodes(sh, ctx.TK);
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `if (vMc.z > 1.5 && vMc.z < 2.5) {
  vec3 pX = dFdx(vTkP), pY = dFdy(vTkP), gn = normalize(cross(pX, pY)); gn *= sign(dot(gn, vWn) + 1e-5); vec3 an = abs(gn); float pw = length(pX) + length(pY), k1 = 1.0 - smoothstep(0.004, 0.03, pw), up = smoothstep(0.25, 0.9, gn.y); int ax = an.y > 0.62 ? 1 : an.x > an.z ? 0 : 2;
  vec2 q = ax == 1 ? vTkP.xz : ax == 0 ? vTkP.zy : vTkP.xy, qx = ax == 1 ? pX.xz : ax == 0 ? pX.zy : pX.xy, qy = ax == 1 ? pY.xz : ax == 0 ? pY.zy : pY.xy;
  const vec3 L = vec3(1.05, 1.62, 1.05); float a = dot(textureGrad(u_faceD, q * 0.31, qx * 0.31, qy * 0.31).rgb, L), b = dot(textureGrad(u_faceD, q.yx * 1.23 + 0.31, qx.yx * 1.23, qy.yx * 1.23).rgb, L); vec3 na = textureGrad(u_faceN, q * 0.31, qx * 0.31, qy * 0.31).xyz, nb = textureGrad(u_faceN, q.yx * 1.23 + 0.31, qx.yx * 1.23, qy.yx * 1.23).xyz; vec2 bp = (na.xy * 2.0 - 1.0) * 1.0 + (nb.yx * 2.0 - 1.0) * 0.75 * k1;
  cpB = ax == 1 ? vec3(bp.x, 0.0, bp.y) : ax == 0 ? vec3(0.0, bp.y, bp.x) : vec3(bp.x, bp.y, 0.0); float g1 = textureLod(u_faceD, vTkP.xz * 0.043, 2.0).g * 1.62, sp = dot(textureGrad(u_faceD, q * 4.1, qx * 4.1, qy * 4.1).rgb, L);
  diffuseColor.rgb *= clamp(pow(max(a, 0.02), 1.35) * pow(max(b, 0.02), 0.8), 0.25, 1.75) * mix(1.0, 0.75 + 0.27 * sp, k1) * (0.84 + 0.3 * g1);   // 深浅
  float ms = smoothstep(0.98, 1.30, 0.42 * (2.0 - a) + 0.34 * (2.0 - b) + 0.30 * g1 + 0.16 * up - 0.10 + 0.10 * (sp - 1.0) * k1); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.044, 0.010), vec3(0.118, 0.146, 0.036), clamp(0.55 * sp + 0.3 * (b - 0.6), 0.0, 1.0)), ms * mix(0.45, 0.72, up)); cpB *= 1.0 - 0.5 * ms;   // 缝里、朝天的地方长苔
} else if (vMc.z > 0.5 && vMc.z < 1.5) { float up = smoothstep(0.45, 0.95, normalize(vWn).y); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.90, 0.92) + 0.012, up * 0.6); }   // 石头长苔；木头朝天的那面晒得灰白
#include <roughnessmap_fragment>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * cpB * 0.55);').replace('void main() {', `vec3 cpB = vec3(0.0); float cpNeedle(vec2 p, float s) { vec2 q = p / s, i = floor(q), f = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9)))) * 43758.5453); float a = h.x * 6.2832; vec2 d = vec2(cos(a), sin(a)); f -= (h.yz - 0.5) * 0.3; float l = clamp(dot(f, d), -0.3, 0.3); return (1.0 - smoothstep(0.014, 0.034, length(f - d * l))) * step(0.45, fract(h.x * 7.31 + h.y * 3.7)); }
void main() {`).replace('#include <roughnessmap_fragment>', `{ float cd = distance(cameraPosition, vTkP); if (cd < 16.0 && vMc.z < 2.5 && normalize(vWn).y > 0.6) { vec2 q = vTkP.xz; float pt = smoothstep(0.42, 0.72, dot(textureLod(u_faceD, q * 0.37, 3.0).rgb, vec3(0.56))), nd = max(cpNeedle(q, 0.085), max(cpNeedle(q.yx + 3.7, 0.075), cpNeedle(q * mat2(0.8, 0.6, -0.6, 0.8) + 9.1, 0.095))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.155, 0.078, 0.032) * (0.7 + 0.6 * fract(q.x * 7.0)), nd * (0.25 + 0.65 * pt) * (1.0 - smoothstep(9.0, 16.0, cd))); } }
#include <roughnessmap_fragment>`);   // 落在上面的松针：只在 16 米内画
    addNight(sh, 'vTkP');
  };
  m.customProgramCacheKey = () => 'conpath-4'; return m;
}

// ───────── 放进场景 ─────────
export function buildConPath(ctx) {
  const { scene, NIGHT, LAMP_WARM } = ctx, solids = [], mat = pathMat(ctx), geo = (h) => { const g = new THREE.BufferGeometry(); for (const [a, b] of [['position', 'p'], ['normal', 'n'], ['color', 'c'], ['aTk', 't']]) g.setAttribute(a, new THREE.BufferAttribute(h[b] instanceof Float32Array ? h[b] : new Float32Array(h[b]), 3)); g.setIndex(new THREE.BufferAttribute(h.i instanceof Uint32Array ? h.i : new Uint32Array(h.i), 1)); g.computeBoundingSphere(); return g; };
  const mesh = (h, name, cast = true) => { const o = new THREE.Mesh(geo(h), mat); o.name = name; o.position.set(CI.x, 0, CI.z); o.updateMatrixWorld(true); o.matrixAutoUpdate = false; o.castShadow = cast; o.receiveShadow = true; return o; };
  const far = mesh(pathLite(), 'conpath-far', false); scene.add(far); let near = null, lay = null, G = hL, isOn = false;
  // 夜灯：沿路的、看台那盏老石灯、营火
  const lamp = (s, t, y, r, k, c = LAMP_WARM, kind = 'hut') => { const [x, z] = at(s, t); NIGHT.halos.push([x, y, z, r, c, { k: kind, s: k, zone: 'hut' }]); };
  for (const q of LAMPS) lamp(...lampAt(q), q.st ? 1.7 : 1.5, q.st ? 1.35 : 1.15); { const a = LAMP_A(); lamp(LOOK.s + 5.7 * cos(a), LOOK.t + 5.7 * sin(a), LOOK.y + 0.04 + LY.stone * 1.35, 2.2, 1.8); lamp(LOOK.s + 4.6 * cos(a), LOOK.t + 4.6 * sin(a), LOOK.y + 2.1, 0.01, 0.6, LAMP_WARM, 'glow'); }   // 石灯小，照不开整个看台：灯前面再补一团没有灯罩的光
  const [cx, cz] = at(CAMP.s, CAMP.t), cy = hL(CAMP.s, CAMP.t); lamp(CAMP.s, CAMP.t, cy + 0.74, 4, 0.52, '#FFBE82', 'fire'); const sp = sparks(ctx, cx, cy, cz);
  ctx.near(700, async () => {
    if (ctx.H) G = (s, t) => { const [x, z] = at(s, t), h = ctx.H(x, z); return Number.isFinite(h) ? h : hL(s, t); };
    const L2 = layout(G), S2 = pathGeo(G, L2); let D; for (;;) { const q = S2.next(); if (q.done) { D = q.value; break; } if (ctx.rest) await ctx.rest(); else await new Promise((r) => setTimeout(r, 0)); }
    const g = new THREE.Group(), N = D.H.map((h, i) => mesh(h, 'conpath-' + i)); g.add(...N); await ctx.compile(g); for (const m of N) { m.visible = false; scene.add(m); if (ctx.rest) await ctx.rest(true); } solids.push(...D.solids); lay = L2; near = N;
  });
  // 走路高度：桥面、木平台、台阶、踏脚石、看台；其他地方回 null（照地面）
  const seek = (id, u) => { const A = lay[id]; let a = 0, b = A.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (A[m].u0 <= u) a = m; else b = m - 1; } return A[a]; };
  const deck = (x, z) => {
    const [s, t] = toL(x, z); if (abs(s) > 160 || abs(t) > 160) return null; let y = null; const up1 = (h) => { if (y === null || h > y) y = h; };
    if (s > PIERW.s0 && s < PIERW.s1 && t > PIERW.t0 && t < PIERW.t1) up1(PIERW.y); if (hypot(s - LOOK.s, t - LOOK.t) < LOOK.r - 0.1) up1(LOOK.y + 0.05);
    for (const [u, v, id] of nearU(s, t)) {
      if (id === 0) { const k = v * up; if (u > BIG.a - 0.3 && u < BIG.b + 0.3 && k > -BW - 0.05 && k < BW + bay(u) + 0.05) up1(bigY(u)); if (u > RAMP.a - 0.4 && u < RAMP.b && abs(v) < 1.3) up1(rampY(u)); if (u > FORD.a - 0.2 && u < FORD.b + 0.2 && abs(v) < 0.95) { let b = 1e9, h = 0; for (const q of fordStones(G)) { const e = hypot(q.u - u, (q.v - v) * 0.7); if (e < b) { b = e; h = q.y; } } up1(h); } } else if (id === 1 && u < SMALL.b + 0.2 && abs(v) < 1.2) up1(smY(u));
      if (lay && lay[id].length) { const q = seek(id, u); if (q && q.k === 'step' && u >= q.u0 && u <= q.u1 + 0.02 && abs(v - q.v) < q.w) up1(q.y - 0.015); }
    }
    return y;
  };
  return { solids, deck, update(dt, t, d) {
      const v = !!near && d < (isOn ? 700 : 660); if (v !== isOn) { isOn = v; near.forEach((m) => LF.show(m, v)); LF.show(far, !v); if (ctx.dirty) ctx.dirty(); }
      sp.o.visible = d < 420; if (sp.o.visible) { sp.U.uT.value = t % 600; const n = ctx.time ? ctx.time() : 'day'; sp.U.uK.value = n === 'day' ? 0.8 : 1.3; sp.U.uC.value.set(n === 'day' ? '#B9BEC4' : n === 'dusk' ? '#A98C7E' : '#2C3140'); }
    }, probe: () => ({ far: far.geometry.index.count / 3, near: near && near.map((m) => m.geometry.index.count / 3), lamps: LAMPS.length, steps: lay && lay.map((q) => q.length) }) };
}
// 离这一点近的几段路：[走了几米, 往左几米, 哪一条]（只看 3.6 米内的；路会折返，所以可能不只一段）
const CELL = 4, GR = new Map(); PATHS.forEach((L, id) => L.forEach((p, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (floor(p.s / CELL) + a + 512) * 1024 + floor(p.t / CELL) + b + 512; let l = GR.get(k); if (!l) GR.set(k, (l = [])); l.push([id, i]); } }));
function nearU(s, t) {
  const l = GR.get((floor(s / CELL) + 512) * 1024 + floor(t / CELL) + 512); if (!l) return []; const B = {}; for (const [id, i] of l) { const p = PATHS[id][i], d = (p.s - s) ** 2 + (p.t - t) ** 2, k = id * 100 + floor(p.u / 25); if (d < 20 && (!B[k] || d < B[k][0])) B[k] = [d, id, p.u]; }
  return Object.values(B).map(([, id, u]) => { let p = on(id, u); for (let c = 0; c < 2; c++) { u = cl(u + (s - p.s) * p.d[0] + (t - p.t) * p.d[1], -1, LEN[id] + 1); p = on(id, u); } return [u, -(s - p.s) * p.d[1] + (t - p.t) * p.d[0], id]; }).filter((q) => abs(q[1]) < 3.6);
}
export { BIG as LOGBRIDGE, FORD as SPRING, SMALL as FOOTBRIDGE, PIERW as LANDING };
