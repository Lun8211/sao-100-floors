// labplan.js — 第 61 层 迷宮島的图纸（2026-12-26）
//   只有数字和算式，没有 three、没有材质。地形（layout.js 的 isletH、labland.js）、大道（labroad.js）、走路（LAB.deck）、塔（labtower.js）、瀑布（labfalls.js）、岩壁遗迹（labcrag.js）全部看这一份，才会对得上
//   · 岛＝四道悬崖隔出来的三层台地，一层比一层高，塔立在最上面；大道是 S 形的：码头 → 往右弯 → 下广场 → 往左弯 → 中广场 → 往右弯 → 上广场 → 最后一段天階笔直对准大门 → 门前大广场
//   · 路两边的地跟路一样平（verge），走出去随时走得回来；台地是绕塔一整圈的，从上面跳下来也一定走得回路上
//   · 座标：s＝从塔中心往城那边（西）走几米、t＝往旁边几米（t>0 朝北）；at(s, t) → [x, z]；toAxis(x, z) → [s, t]。弯的天階另外有自己的座标（u＝从上头走了几米、t＝离中线几米）：fAt／fInv
//   🔴 layout.js 会引用这一支，所以这里绝对不能引用 layout.js（两支互相引用，另外那条线载程式会一直等）；数学函式都从 dmath.js 拿
import { dsin, dcos, datan2, dhypot, noise2, fbm } from './dmath.js';

const ISL = { x: 1820, z: -560 }, isletR = (a) => 537.4 * (1 + 0.13 * dsin(3 * a + 13) + 0.07 * dsin(5 * a + 13 * 2.3));   // 跟 layout.js 的 ISLETS[0]、isletShoreR 同一条（岸边大约在哪；船、地名照那边认）

const PI = Math.PI, TAU = PI * 2, { min, max, abs, floor, round, ceil } = Math;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a) => a - TAU * round(a / TAU);

// ───────── 塔（位置、粗细、地面高都不能动：大门、守层王的大殿照这几个数字接的）─────────
export const TW = { x: 1919, z: -560, r: 160, rb: 168, G: 92.45090889350863, ceil: 450, bays: 24 };   // r 塔身半径、rb 塔脚半径、G 塔脚地面多高、bays 一圈几间（跟里面大殿的 24 间拱廊对齐，每间 15 度）
export const AX = { a: -3.058408295946678, ca: -0.9965421759191866, sa: -0.08308845656439302 };   // 大门朝哪（朝城）；第 0 间的正中间＝这个方向
export const at = (s, t) => [TW.x + AX.ca * s - AX.sa * t, TW.z + AX.sa * s + AX.ca * t];
export const toAxis = (x, z) => { const dx = x - TW.x, dz = z - TW.z; return [dx * AX.ca + dz * AX.sa, dz * AX.ca - dx * AX.sa]; };
export const onRing = (r, d) => { const a = AX.a + d; return [TW.x + r * dcos(a), TW.z + r * dsin(a)]; };   // 离塔中心 r 米、偏离大门方向 d（弧度）的点
export const GATE = { s: 178.3, y: TW.G + 3.2, half: 5.25, spring: 11.451, top: 16.7 };   // 大门：门板在哪、门底多高、门洞半宽、从多高开始弯、门洞顶（都从门底算）

// ───────── 登天大道 ─────────
export const RISE = 0.165, TREAD = 0.385;                // 一级多高、多深
export const SW = 6.4, KW = 1.6, HW = SW + KW;           // 台阶半宽、两边石栏座多宽、整条路半宽
export const KH = 0.42;                                  // 石栏座比台阶高多少（跨得过去）
// 门前（第二版，跟塔的大门同一个等级）：
//   大圆广场（圆心在塔身里面，露出来的是一弯月牙：宽 156 米、深 70 米，两头直通两道大瀑布）；高台托着大门：顶面 s0～s1、|t|≤W，正面 |t|≤w 是 18 级大台阶（中间歇一个 rest 米的平台），台阶两头各一座大石座（GUARD）站着巨像
export const PODIUM = { s0: 163, s1: 196, w: 24, W: 35, y: GATE.y, n: 18, h: 0.17, tw: 0.42, rest: 2.4 };
export const COURT = { s: 161, r: 78, y: GATE.y - 18 * 0.17, s1: 238.62 };
export const GUARD = { s: 198.3, t: 29.5, y: COURT.y + 5.4, s0: 189, s1: 207.6, yaw: 0.14 };   // 巨像站在哪（两边 ±t）、石座顶多高、石座从哪到哪（沿 s；横的 |t| 24～35）、往中间转几弧度
// 大台阶：离高台顶的边 o 米（往城那边）的地方多高
export const podY = (o) => { const P = PODIUM, m = P.n / 2, L = (m - 1) * P.tw; if (o <= 0) return P.y; if (o < L) return P.y - (floor(o / P.tw) + 1) * P.h; if (o < L + P.rest) return P.y - m * P.h; const q = o - L - P.rest; return q < L ? P.y - (m + floor(q / P.tw) + 1) * P.h : COURT.y; };
export const POD_L = (PODIUM.n / 2 - 1) * PODIUM.tw * 2 + PODIUM.rest;   // 大台阶从上到下一共伸出去几米
export const Y0 = COURT.y;
// 四段天階（从上往下）：[脚下多高, 脚下那个圆广场半径（0＝码头）, 中间两个平台各几米, 出发往哪几度, 到达往哪几度, 中间再鼓出去几度, 几级（没写＝照 RISE 算）]；0 度＝正对着城、正的＝往北偏
const SHAPE = [[70, 22.5, 3.4, 0, 0, 0, 136], [46, 24.5, 7.7, 40.4, 14.6, 15.3], [23, 22.5, 28.8, -35.8, -35.8, -33.9], [2.6, 0, 24.2, 25.9, 0, 22.9]];
// FL：{ i, y0 上头多高, y1 下头多高, n 几级, rise, len 走多长, parts: [[从哪开始, 前面已经几级, 这一小段几级] × 3], T 中线每半米一点 [s, t, 方向], nt, du, m 中点 [s, t], R 多大一块, e 尾巴 [s, t, 方向] }；PLZ 圆广场：{ s, t, y, r, H 离中心几米接台阶, hi 上面那段从哪个方向进来, ho 下面那段往哪个方向出去 }
export const FL = [], PLZ = [];
function curve(f, s, t, h0, h1, b) {   // 从 (s, t) 出发、方向慢慢变的一条线
  const n = (f.nt = ceil(f.len / 0.5)), d = (f.du = f.len / n), T = (f.T = new Float64Array((n + 1) * 3)), H = (u) => h0 + (h1 - h0) * u + b * 4 * u * (1 - u); T[0] = s; T[1] = t; T[2] = h0;
  for (let i = 0; i < n; i++) { const a = H((i + 0.5) / n); s += dcos(a) * d; t += dsin(a) * d; T[i * 3 + 3] = s; T[i * 3 + 4] = t; T[i * 3 + 5] = H((i + 1) / n); } return [s, t, h1];
}
{
  const D = PI / 180; let s = COURT.s1, t = 0, y = Y0; SHAPE.forEach(([yb, r, rest, h0, h1, b, n0], i) => {
    const n = n0 || round((y - yb) / RISE), f = { i, y0: y, y1: yb, n, rise: (y - yb) / n, parts: [], rest }; let q = 0, k = 0; for (let j = 0; j < 3; j++) { const m = floor((n * (j + 1)) / 3) - k; f.parts.push([q, k, m]); q += m * TREAD; k += m; if (j < 2) q += rest; } f.len = q; FL.push(f);
    if (i) { const p = PLZ[i - 1]; p.ho = h0 * D; s = p.s + p.H * dcos(p.ho); t = p.t + p.H * dsin(p.ho); }
    let e = curve(f, s, t, h0 * D, h1 * D, b * D); if (i === 3) { let k0 = 0.8, k1 = 1.25; const g = (k) => curve(f, s, t, h0 * D, h1 * D, b * k * D)[1]; for (let c = 0; c < 40; c++) { const m = (k0 + k1) / 2; if (g(m) < 0) k0 = m; else k1 = m; } e = curve(f, s, t, h0 * D, h1 * D, b * k1 * D); }   // 最后一段：刚好回到正中间（码头正对着大门）
    f.m = [f.T[(f.nt >> 1) * 3], f.T[(f.nt >> 1) * 3 + 1]]; f.R = f.len / 2 + HW; f.e = e; if (r) { const H = r - 2.5; PLZ.push({ s: e[0] + H * dcos(e[2]), t: e[1] + H * dsin(e[2]), y: yb, r, H, hi: e[2], ho: 0 }); } y = yb;
  });
}
PLZ[2].gate = datan2(-68.3 - PLZ[2].t, 509.3 - PLZ[2].s); PLZ[2].gw = 1.75 / PLZ[2].r;   // 下广场的护栏在这个方向开一个 3.5 米的口：通往残破神殿的小石径
const E3 = FL[3].e[0];
export const HARBOR = { s0: E3, s1: E3 + 31, w: 25, y: 2.6, c: 12 };   // 码头广场（一半在水上）
export const DOCK = { s0: HARBOR.s1, s1: HARBOR.s1 + 46, w: 5.2, y: 1.9 };         // 伸进湖里的栈桥
// 天階自己的座标 → 路的座标：回 [s, t, 方向]（u 超出两头＝照那头的方向直直延长）
export function fAt(f, u, t = 0) {
  const q = cl(u / f.du, 0, f.nt), i = min(f.nt - 1, floor(q)), k = q - i, a = i * 3, T = f.T, h = mix(T[a + 2], T[a + 5], k), e = u - cl(u, 0, f.len), c = dcos(h), s = dsin(h);
  return [mix(T[a], T[a + 3], k) + c * e - s * t, mix(T[a + 1], T[a + 4], k) + s * e + c * t, h];
}
// 反过来：路的座标 → 天階自己的 [u, t]（离中线最近的那一点）
export function fInv(f, s, t, lim = 1e9) {   // lim：离中线一定超过这么多米就不用细算，回 null
  const T = f.T, n = f.nt; let b = 0, bd = 1e18; for (let i = 0; ; i += 8) { if (i > n) i = n; const x = T[i * 3] - s, y = T[i * 3 + 1] - t, d = x * x + y * y; if (d < bd) { bd = d; b = i; } if (i === n) break; }
  if (bd > (lim + 2.2) * (lim + 2.2)) return null; let u = b * f.du, v = 0; for (let it = 0; it < 4; it++) { const [x, y, h] = fAt(f, u), c = dcos(h), q = dsin(h), du = (s - x) * c + (t - y) * q; v = (t - y) * c - (s - x) * q; let k = 0; if (u > 0 && u < f.len) { const i = min(n - 1, floor(u / f.du)); k = (T[i * 3 + 5] - T[i * 3 + 2]) / f.du; } const g = du / max(0.35, 1 - k * v); u += cl(g, -5, 5); if (abs(g) < 1e-4) break; } return [u, v];
}
// 走到 u 这里，台阶面多高（一级一级的）／顺着台阶边的斜线多高
export function stepU(f, u) { let y = f.y0; if (u <= 0) return y; for (const [q, k, m] of f.parts) { if (u < q) return y; if (u < q + m * TREAD) return f.y0 - (k + 1 + min(m - 1, floor((u - q) / TREAD))) * f.rise; y = f.y0 - (k + m) * f.rise; } return y; }
export function rampU(f, u) { let y = f.y0; if (u <= 0) return y; for (const [q, k, m] of f.parts) { if (u < q) return y; if (u < q + m * TREAD) return f.y0 - (k + (u - q) / TREAD) * f.rise; y = f.y0 - (k + m) * f.rise; } return y; }
const boxD = (s, t, s0, s1, w, c) => { const a = abs(s - (s0 + s1) / 2) - (s1 - s0) / 2 + c, b = abs(t) - w + c; return dhypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - c; };
// 离铺石头的地方多远（负的＝在里面）、那里的地面多高：[d, y]。几块接在一起的地方慢慢混，地才不会断一道坎。离 lim 米以外直接回 [1000, 0]（只想知道近不近的，lim 给小一点快很多）
export function paved(s, t, lim = 95) {
  let d = 1e3, w = 0, y = 0; const add = (e, h) => { if (e > lim) return; if (e < d) d = e; const k = 1 / (max(e, 0) + 0.4) ** 3; w += k; y += k * h; };
  if (s < COURT.s1 + lim) add(dhypot(s - COURT.s, t) - COURT.r, COURT.y);
  for (const f of FL) { if (dhypot(s - f.m[0], t - f.m[1]) > f.R + lim) continue; const q = fInv(f, s, t, lim + HW); if (!q) continue; const [u, v] = q, a = max(-u, u - f.len), b = abs(v) - HW; add(dhypot(max(a, 0), max(b, 0)) + min(max(a, b), 0), rampU(f, cl(u, 0, f.len))); }
  for (const p of PLZ) add(dhypot(s - p.s, t - p.t) - p.r, p.y);
  if (s > HARBOR.s0 - lim) { add(boxD(s, t, HARBOR.s0, HARBOR.s1, HARBOR.w, HARBOR.c), HARBOR.y); add(boxD(s, t, DOCK.s0 - 1, DOCK.s1, DOCK.w, 0), DOCK.y); }
  return w ? [d, y / w] : [1e3, 0];
}
// 整条路的中线：每半米一点 [s, t, 高]，从门前（离塔 202 米）到码头外缘
let PTS = null;
export function roadLine() {
  if (PTS) return PTS; PTS = []; for (let s = 187; s < COURT.s1; s += 0.5) PTS.push([s, 0, podY(s - PODIUM.s1)]);
  FL.forEach((f, i) => { for (let k = 0; k <= f.nt; k++) PTS.push([f.T[k * 3], f.T[k * 3 + 1], rampU(f, k * f.du)]); const p = PLZ[i]; if (!p) return; for (let q = -p.H + 0.5; q < 0; q += 0.5) PTS.push([p.s + dcos(p.hi) * q, p.t + dsin(p.hi) * q, p.y]); for (let q = 0; q < p.H; q += 0.5) PTS.push([p.s + dcos(p.ho) * q, p.t + dsin(p.ho) * q, p.y]); });
  for (let s = HARBOR.s0 + 0.5; s < HARBOR.s1; s += 0.5) PTS.push([s, 0, HARBOR.y]); return PTS;
}

// ───────── 两条河（左右各一条）：塔身第 ±2 间流出来的瀑布 → 塔脚的水潭 → 一层层跌下悬崖 → 流进大湖 ─────────
export const FALL = { d: PI / 6, y: TW.G + 126, w: 13 };   // 偏离大门几度（±30 度＝第 ±2 间正中间）、出水口多高、多宽
export const streamD = (r, sd) => sd * (FALL.d + 0.085 * dsin((r - 205) / 41) * ss(205, 260, r));   // 离塔中心 r 米的地方，河在偏离大门多少弧度（sd＝±1）
export const rivW = (r) => 13 + 3.5 * ss(250, 560, r);   // 水面半宽：上游 26 米宽、流进湖的地方 33 米（以前只有六七米）

// ───────── 悬崖和台地 ─────────
export const LV = [TW.G, 70, 46, 23, 3.0];               // 每一层台地大约多高（最后一个＝沙滩）
const AXIS_S = 613, EDGE = 216;                           // 大道方向上：岸边、最上层台地的边
const ring = (d, k, seed) => noise2(dcos(d) * k + 40, dsin(d) * k + 40, seed) * 2 - 1;   // 绕一圈接得起来的噪音（-1～1）
let SHORE = null;
function shoreOf(d) {   // 从塔中心往 d 这个方向，到岸边几米
  if (!SHORE) { SHORE = new Float64Array(361); const I = ISL; for (let i = 0; i < 360; i++) { const a = AX.a + (i / 360) * TAU, c = dcos(a), q = dsin(a); let lo = 120, hi = 1000; for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2, x = TW.x + c * m - I.x, z = TW.z + q * m - I.z; if (dhypot(x, z) < isletR(datan2(z, x))) lo = m; else hi = m; } SHORE[i] = lo; } SHORE[360] = SHORE[0]; }
  const u = ((d / TAU) - floor(d / TAU)) * 360, i = min(359, floor(u)); return mix(SHORE[i], SHORE[i + 1], u - i);
}
const lump = (d, c, w) => 1 - ss(w * 0.35, w, abs(wrap(d - c)));
const spurOf = (d) => ss(0.42, 0.8, abs(d)) * (0.62 * ring(d, 3.3, 361) + 0.38 * ring(d, 6.7, 362));   // 岬角（往外突）和海湾（往里凹），四道悬崖、岸边一起动
const edgeOf = (d, spur) => EDGE + ss(0.045, 0.19, abs(d)) * (7 * ring(d, 2.2, 311) + 26 * max(0, spur));   // 最上层台地的边
const seaOf = (d, spur) => mix(AXIS_S, shoreOf(d) + 62 * spur + 15 * ring(d, 5.5, 312) + 6 * ring(d, 15, 313), ss(0.03, 0.12, abs(d)));   // 岸边
// 四道悬崖刚好在四段天階的正中间底下：[偏离大门几弧度, 在「台地边→岸边」的几成]
const MID = FL.map((f, i) => { const m = i ? f.m : [265.89, 0] /* 第一道崖：照岩柱、遗迹已经摆好的位置，不跟着天階移 */, d = datan2(m[1], m[0]), r = dhypot(m[0], m[1]), sp = spurOf(d), E = edgeOf(d, sp); return [d, (r - E) / (seaOf(d, sp) - E)]; });
// 往 d 方向（偏离大门几弧度）的一整条剖面：E 台地边、S 岸边、c[4] 四道悬崖中心离塔中心几米、w[4] 悬崖半宽
const memo = new Map();
function slice0(d) {   // 还没照顾到河的样子
  const far = ss(0.42, 0.8, abs(d)), spur = spurOf(d), E = edgeOf(d, spur), S = seaOf(d, spur), L = S - E, c = [], w = [], w0 = [];
  const pB = lump(d, -1.68, 0.30), pA = lump(d, 1.78, 0.32), stAt = (r) => max(1 - ss(9, 26, abs(wrap(d - streamD(r, 1))) * r), 1 - ss(9, 26, abs(wrap(d - streamD(r, -1))) * r)), stW = (r) => max(1 - ss(18, 37, abs(wrap(d - streamD(r, 1))) * r), 1 - ss(18, 37, abs(wrap(d - streamD(r, -1))) * r));   // pB、pA：两处大断崖（两道并成一道）；st＝河流经过的地方要陡，才是瀑布
  for (let j = 0; j < 4; j++) {
    const q = ss(0.05, 0.2, abs(wrap(d - MID[j][0]))), u = MID[j][1] + q * (0.17 * spur * [1, 1, 0.8, 0.45][j] + 0.07 * far * ring(d, 2.1, 321 + j) + 0.03 * ring(d, 1.7, 326 + j) + (j === 1 ? 0.085 * pB : j === 2 ? -0.10 * pB + 0.075 * pA : j === 3 ? -0.115 * pA : 0));
    const cj = E + u * L + q * (8 * ring(d, 9, 341 + j) + 3.2 * ring(d, 27, 351 + j)), st = stAt(cj), g = ss(0.30, 0.62, ring(d, 2.6, 331 + j)) * q * (1 - st) * (1 - max(pA, pB));   // 有几段是缓坡，走得上去
    const g1 = g * (1 - stW(cj)); c.push(cj); w0.push(mix(mix(8.5, 29, g), 5.2, st)); w.push(mix(mix(8.5, 29, g1), 5.2, stW(cj)));   // w0＝河还没加宽时的宽度：只给 labcrag.js 抽岩柱用（别处的岩柱才不会跟着跑掉）
  }
  for (let j = 1; j < 4; j++) c[j] = max(c[j], c[j - 1] + 0.42 * (w[j] + w[j - 1])); for (let j = 3; j >= 0; j--) c[j] = min(c[j], S - 5 - (3 - j) * 7);   // 靠得很近的两道＝并成一整面大断崖
  return { d, E, S, c, w, w0 };
}
let LIPS = null;   // 两条河各在离塔中心几米的地方跌下四道悬崖
const lips = () => { if (!LIPS) { LIPS = {}; for (const sd of [-1, 1]) LIPS[sd] = [0, 1, 2, 3].map((j) => { let r = 300; for (let n = 0; n < 12; n++) r = slice0(streamD(r, sd)).c[j]; return r; }); } return LIPS; };
export function slice(d) {
  d = wrap(d); const key = round(d * 1e6), m = memo.get(key); if (m) return m; const r = slice0(d);
  if (abs(abs(d) - FALL.d) < 0.46) { const sd = d < 0 ? -1 : 1, Q = lips()[sd]; for (let j = 0; j < 4; j++) { const V = rivW(Q[j]), k = 1 - ss(V + 4, V + 36, abs(wrap(d - streamD(Q[j], sd))) * Q[j]); r.c[j] = mix(r.c[j], Q[j], k); r.w[j] = mix(r.w[j], 5.2, k); } }   // 河经过的地方：崖口跟河垂直，整面水帘一起掉下去
  if (memo.size > 6000) memo.clear(); memo.set(key, r); return r;
}
// ───────── 河口：最后一道瀑布直接落进湖里 ─────────
//   崖脚往外挖一条喇叭口的水道，湖水自己流进来，一路接到水帘脚下（以前崖脚是沙滩上一个圆水潭，中间隔着一条沙，水跟湖接不上：2026-12-27）
let MOU = null;
export const mouths = () => { if (!MOU) { MOU = {}; for (const sd of [-1, 1]) { const r0 = lips()[sd][3] + 6.7; MOU[sd] = { r0, S: slice(streamD(r0 + 16, sd)).S }; } } return MOU; };   // r0＝崖脚离塔中心几米、S＝岸边
export const mouthW = (r, sd) => { const m = mouths()[sd]; return r < m.r0 - 2 ? 0 : 19.5 + 15 * ss(m.r0 + 6, m.S + 10, r) + 0.8 * max(0, r - m.S - 10); };   // 水道半宽几米；0＝还没到崖脚
export const inMouth = (x, z, m = 0) => { const [e, sd, r] = streamAt(x, z), w = r < 760 ? mouthW(r, sd) : 0; return w > 0 && e < w + m; };
export const FORD = [18, 28];   // 离崖脚几米的地方有一条浅滩，人可以踩着水走过去
const mouthY = (r, u, sd) => {   // 挖到多低（只挖不垫）：水帘脚下一个深潭 → 浅滩 → 慢慢深进湖里；两边是缓缓的沙坡
  const q = r - mouths()[sd].r0, W = mouthW(max(r, mouths()[sd].r0 - 1), sd) + 6 * (noise2(r * 0.05 + 31 * sd, u > 0 ? 3.3 : 9.7, 78) - 0.5), e = abs(u); let y = mix(-2.6, -0.42, ss(9, FORD[0], q)); y = mix(y, -1.7, ss(FORD[1], FORD[1] + 14, q)); const f = e - W; return f < 0 ? y * (1 - ss(-9, 0, f)) : 0.05 * f + 0.0105 * f * f + 30 * ss(12, 26, f);
};
export const lvl = (j, d) => LV[j] + 7.5 * ss(0.5, 1.0, abs(wrap(d))) * ring(d, 1.5, 371 + j);   // 第 j 层台地在 d 方向多高：绕着岛慢慢高高低低（正面跟广场一样高）
const drop = (q) => { const p = cl((q + 1) / 2); return p < 0.62 ? 0.80 * ss(0, 0.62, p) : 0.80 + 0.20 * ss(0.62, 1, p); };   // 悬崖的侧面：上面八成很陡，底下一截碎石坡
function wild(r, d, x, z) {   // 没有路、没有溪的时候地多高
  const { E, S, c, w } = slice(d); if (r > S) { const e = r - S; return -0.10 * min(e, 30) - 25 * ss(8, 128, e); }
  const V = (j) => (j > 0 && j < 4 ? lvl(j, d) : LV[j]), lv = (j) => { const a = j ? c[j - 1] : TW.rb, b = j < 4 ? c[j] : S, v = cl((r - a) / (b - a)); return j === 0 ? LV[0] - 1.1 * ss(0.62, 1, v) : j === 4 ? LV[4] * (1 - ss(0.1, 1, v) * 0.45 - 0.55 * v) : V(j) + 1.5 - 3 * v; };
  let h = lv(4); for (let j = 3; j >= 0; j--) h = mix(lv(j), h, drop((r - c[j]) / w[j]));
  let e = 1e9; for (let j = 0; j < 4; j++) e = min(e, abs(r - c[j]) - w[j]); const k = ss(-3, 14, e) * ss(0, 30, S - r) * mix(0.25, 1, ss(TW.rb + 20, E + 10, r)) * (abs(abs(d) - FALL.d) < 0.5 ? mix(0.12, 1, ss(rivW(r) + 4, rivW(r) + 46, abs(wrap(d - streamD(r, d < 0 ? -1 : 1))) * r)) : 1);   // 台地上的起伏：靠悬崖、靠水、靠塔的地方小一点
  h += k * ((fbm(x * 0.019, z * 0.019, 71) - 0.5) * 7 + 4.5 * ss(0.62, 0.84, noise2(x * 0.011, z * 0.011, 72)));
  if (e < 0 && r > E) h += (noise2(x * 0.11, z * 0.11, 73) - 0.5) * 3.0 * ss(0, 1.4, -e);   // 崖面上凹凸不平（从崖边慢慢加上去；以前一进崖面就整个加上去，刚好在边上的点会随便跳一米）
  return h;
}
// 河床：离河中间几米 → 挖多深。水潭在每道瀑布底下
export function streamAt(x, z) {   // [离河中间几米, 哪一条（±1）, 离塔中心几米]
  const dx = x - TW.x, dz = z - TW.z, r = dhypot(dx, dz), d = wrap(datan2(dz, dx) - AX.a), sd = d < 0 ? -1 : 1; return [abs(wrap(d - streamD(r, sd))) * r, sd, r];
}
let POOL = null;
export function pools() {   // 每个水潭 { x, z, r 离塔中心, o 往旁边偏几米, R 半径, y 水面, sd, j（0＝塔脚，1～4＝第几道悬崖底下） }
  if (POOL) return POOL; POOL = [];
  for (const sd of [-1, 1]) {
    { const r = 195, o = sd * 6.8, [x, z] = onRing(r, streamD(r, sd) + o / r); POOL.push({ x, z, r, o, R: 21.5, y: TW.G - 0.35, sd, j: 0 }); }   // 往外偏 6.8 米：另一边就是门前广场的回廊
    for (let j = 0; j < 4; j++) { let r = MID[j][1] * 390 + EDGE, g; for (let n = 0; n < 8; n++) { g = slice(streamD(r, sd)); r = g.c[j] + g.w[j] + 12; } const d = streamD(r, sd), [x, z] = onRing(r, d); if (j === 3) continue; /* 最后一道直接落进湖里，不用水潭 */ POOL.push({ x, z, r, o: 0, R: 21, y: lvl(j + 1, d) + 0.6, sd, j: j + 1 }); }
  }
  return POOL;
}
// 河床多高：从塔脚的水潭往外，每 2 米一格，只准越来越低
const BED = {};
function bedY(r, sd) {
  let B = BED[sd]; if (!B) { B = BED[sd] = []; const PS = pools().filter((p) => p.sd === sd), Q = lips()[sd]; let m = PS.find((p) => p.j === 0).y - 0.45;
    for (let q = 186; q <= 700; q += 2) { const d = streamD(q, sd), [x, z] = onRing(q, d); let t = wild(q, d, x, z) - 1.2; for (const p of PS) if (p.j < 4 && q > p.r - p.R) { const b = min(p.r + p.R + 34, Q[p.j] - 9), a = min(p.r + p.R + 10, b - 10); t = max(t, mix(p.y - 0.45 - 0.004 * max(0, q - p.r), t, ss(a, b, q))); } m = min(m - 0.006, t); B.push(m); } }
  const u = max(0, min(B.length - 1.001, (r - 186) / 2)), i = floor(u); return mix(B[i], B[i + 1], u - i);
}
// ───────── 岛上任何一点的地有多高 ─────────
export function labH(x, z) {
  const dx = x - TW.x, dz = z - TW.z, r = dhypot(dx, dz); if (r > 900) return -27.5; if (r < TW.rb + 1) return TW.G;
  const d = wrap(datan2(dz, dx) - AX.a); let h = wild(r, d, x, z);
  { const sd = d < 0 ? -1 : 1, u = wrap(d - streamD(r, sd)) * r, e = abs(u), S = slice(d).S; if (e < 52 && r < S + 12) {   // 河：中间一条平平的床，两岸一定比水高（旁边低的垫起来、高的削下去）；崖口左右有进有退，水帘才不会像尺画的
    const V = rivW(r) + 3.2 * max(...lips()[sd].map((q) => 1 - ss(7, 15, abs(r - q + 2)))), y = bedY(r + 2.6 * (noise2(u * 0.23 + 9 * sd, r * 0.012 + 3, 76) - 0.5), sd) + 0.22 * (noise2(x * 0.30, z * 0.30, 75) - 0.5) + 1.10 * ss(V - 3.6, V + 1.2, e);
    h = mix(h, y, (1 - ss(V + 1.2, V + 12, e)) * ss(TW.rb + 8, TW.rb + 24, r) * (1 - ss(mouths()[sd].r0 - 2.5, mouths()[sd].r0 + 1.5, r)));
    for (const p of pools()) if (p.sd === sd) { const q = dhypot(x - p.x, z - p.z); if (q < p.R + 10) { const v = p.y - 1.7 * (1 - ss(p.R * 0.45, p.R, q)) + 0.38 * ss(p.R, p.R + 1.6, q), low = max(1 - ss(V - 1.5, V + 1.5, e), 1 - ss(p.r - 4, p.r + 3, r));   // low＝只挖不垫：河道那一段、靠悬崖（靠塔）那一边
      h = mix(mix(v, min(h, v), low), h, ss(p.R + 1.6, p.R + 10, q)); } } }
    const m0 = mouths()[sd].r0; if (r > m0 - 10 && r < S + 40 && e < 90) h = min(h, mouthY(r, u, sd) + 2.1 * max(0, m0 - 1.6 - r)); }   // 河口：崖脚的斜坡一直滑进水里
  const s = dx * AX.ca + dz * AX.sa, t = dz * AX.ca - dx * AX.sa;
  if (s > 60 && abs(t) < 200) {   // 大道：旁边 3 米跟路一样平；再外面高的削成斜坡、低的垫成斜坡
    const [e, y] = paved(s, t, 46); if (e < 46) {
      const n = 0.75 + 0.5 * noise2(x * 0.045, z * 0.045, 74), off = ss(HARBOR.s0 + 4, HARBOR.s0 + 16, s);   // off：码头那一段在水上，不垫地
      const hi = y - 0.05 + (e < 3 ? 0 : e < 15 ? 0.30 * n * (e - 3) : 3.6 * n + 1.7 * n * (e - 15)), lo = y - 0.05 - (e < 3 ? 0 : 0.52 * n * (e - 3));
      h = min(h, mix(hi, 1e3, ss(30, 45, e))); if (off < 1) h = max(h, mix(lo, -30, max(off, ss(34, 46, e))));
    }
  }
  return h;
}
// 离路（石头地）、河近不近：树、石头、草要避开
export const nearRoad = (x, z, m) => { const [s, t] = toAxis(x, z); return s > 60 && s < DOCK.s1 + 40 && abs(t) < 200 && paved(s, t, m + 0.5)[0] < m; };
export const nearStream = (x, z, m) => { const [e, sd, r] = streamAt(x, z); if (r < 900 && r > TW.rb && e < max(rivW(r), mouthW(r, sd)) + m && r < slice(streamD(r, sd)).S + 6) return true; return pools().some((p) => dhypot(x - p.x, z - p.z) < p.R + m); };
let POOL0 = null;   // 河还没加宽时的水潭 [x, z, 半径]：跟下面那支一样，只给 labcrag.js 对乱数用
const pools0 = () => { if (POOL0) return POOL0; POOL0 = []; for (const sd of [-1, 1]) { POOL0.push([...onRing(186, streamD(186, sd)), 15]); for (let j = 0; j < 4; j++) { let r = MID[j][1] * 390 + EDGE, g; for (let n = 0; n < 8; n++) { g = slice(streamD(r, sd)); r = g.c[j] + g.w0[j] + 6.5; } if (j === 3 && r > g.S - 6) continue; POOL0.push([...onRing(r, streamD(r, sd)), j === 3 ? 8 : 10.5]); } } return POOL0; };
export const nearStream0 = (x, z, m) => { const [e, sd, r] = streamAt(x, z); if (r < 900 && r > TW.rb && e < 3 + m && r < slice(streamD(r, sd)).S + 6) return true; return pools0().some(([a, b, R]) => dhypot(x - a, z - b) < R + m); };
// 大型景物放哪（labcrag.js）：每个圆形广场外面两座（巨石剑）；s、t＝路的座标，a＝从广场中心看过去的方向（弧度，0＝正对着城），y＝地多高。避开下一段天階
export const MONU = PLZ.flatMap((p, i) => [-1, 1].map((sd) => { let a = p.hi + sd * PI / 2; const q = wrap(a - p.ho); if (abs(q) < 0.86) a = p.ho + (q < 0 ? -0.88 : 0.88); const k = p.r + 9.5; return { s: p.s + k * dcos(a), t: p.t + k * dsin(a), a, y: p.y, sd, i }; }));
// 迷宮島的树：一丛一丛的，不长在崖壁上、路上、溪里、塔脚边（layout.js 种树的时候问）
export const CLEAR = [   // [s, t, 半径]：遗迹、巨石剑的石座、看瀑布的地方，不种树
  ...MONU.map((q) => [q.s, q.t, 9]), [529, -98, 24], [509.3, -68.3, 5], [513.7, -73.2, 5], [517.6, -78.4, 5], [520.8, -84, 5], [523.7, -89.9, 5],   // 残破神殿和石径
  [404.8, 15.2, 7], [406, -0.3, 7], [408.6, -16, 7], [411.5, -23.9, 7], [415.9, -32.1, 7], [420.9, -40.6, 7], [424.5, -49.1, 7], [423.3, -57, 7], [421.1, -64.8, 7], [482.5, -114.8, 7], [489.3, -116.5, 7],   // 旧路、石阶门柱
  ...[-1, 1].flatMap((sd) => [[166, sd * 92, 34], [204, sd * 104, 13], [214, sd * 62, 9], [196, sd * 78, 10]]),   // 两道大瀑布、广场两边（从拱里看得出去）
];
export function labTree(x, z) {
  const [cs, ct] = toAxis(x, z); for (const [a, b, r] of CLEAR) if ((cs - a) * (cs - a) + (ct - b) * (ct - b) < r * r) return false;
  const h = labH(x, z); if (h < 2.6 || dhypot(x - TW.x, z - TW.z) < TW.rb + 24 || nearRoad(x, z, 8) || nearStream(x, z, 4.5)) return false;
  const gx = labH(x + 1.6, z) - labH(x - 1.6, z), gz = labH(x, z + 1.6) - labH(x, z - 1.6); if (dhypot(gx, gz) / 3.2 > 0.5) return false;
  return noise2(x * 0.0135 + 7, z * 0.0135, 381) > 0.50 || noise2(x * 0.31, z * 0.31, 382) > 0.84;
}
