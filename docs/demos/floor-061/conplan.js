// conplan.js — 第 61 层 針葉島的图纸（2026-12-27）
//   只有数字和算式，没有 three、没有材质。地形、路、木屋、码头、吊桥、岩石、瀑布、树全部看这一份，才会对得上
//   · 岛＝一个月牙：湾口朝着城；湾边沙滩和大木屋 → 三层松林台地 → 山脊；背面是整面大断崖直直插进湖里
//   · 湾底正中间两级瀑布跌下来（21 米、18 米），从码头、从城里都看得到；山顶一块伸出断崖的大石板＝看台，朝着迷宮塔；南边岬角一条吊桥通到一根海蚀柱，柱顶一棵老松
//   · 座标：s＝从岛中心往城那边走几米、t＝往旁边几米（t>0 朝北）；at(s, t) → [x, z]；toL(x, z) → [s, t]
//     环形座标（绕着湾心量）：f＝角度（0＝岛背后正中间、正的往北边那条手臂、负的往南边那条手臂）、r＝离湾心几米；pt(f 度, r) → [s, t]；pol(s, t) → [f 弧度, r]
//   🔴 layout.js 会引用这一支，所以这里绝对不能引用 layout.js；数学函式都从 dmath.js 拿
import { dsin, dcos, datan2, dhypot, noise2, fbm, ridged, rng } from './dmath.js';

const PI = Math.PI, TAU = PI * 2, D2R = PI / 180, { min, max, abs, floor, round, sqrt } = Math;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a) => a - TAU * round(a / TAU);

export const CI = { x: 900, z: -240, ca: -900 / 1020, sa: -480 / 1020 };   // 岛中心；(ca, sa)＝朝城的方向
export const at = (s, t) => [CI.x + CI.ca * s - CI.sa * t, CI.z + CI.sa * s + CI.ca * t];
export const toL = (x, z) => { const dx = x - CI.x, dz = z - CI.z; return [dx * CI.ca + dz * CI.sa, dz * CI.ca - dx * CI.sa]; };
export const BAY = { s: 52, t: 0 };                                          // 湾心
export const pt = (deg, r) => [BAY.s - r * dcos(deg * D2R), BAY.t + r * dsin(deg * D2R)];
export const pol = (s, t) => [datan2(t - BAY.t, BAY.s - s), dhypot(s - BAY.s, t - BAY.t)];
export const yawOut = (deg) => { const c = -dcos(deg * D2R), q = dsin(deg * D2R); return datan2(CI.sa * c + CI.ca * q, CI.ca * c - CI.sa * q); };   // 「从湾心往外」这个方向在世界里的角度（atan2(z, x)）

// ───────── 一圈的样子：每个角度的里岸、外岸、山脊多高 ─────────
const TF = [-140, -128, -118, -100, -75, -50, -25, 0, 25, 50, 75, 100, 116, 126, 138];
const TRI = [104, 84, 74, 61, 54, 50, 47, 46, 49, 55, 61, 69, 80, 90, 108];   // 里岸（湾边）离湾心几米
const TRO = [98, 108, 121, 139, 159, 178, 190, 194, 193, 184, 167, 145, 124, 108, 98];   // 外岸（断崖脚的水边）
const THR = [2, 14, 23, 28, 42, 62, 58, 71, 85, 66, 53, 32, 23, 14, 2];       // 山脊多高：右边主峰、左边矮一点的副峰，中间一个缺口（泉水从那里流下来）
const tab = (T, d) => {   // 平滑地查表（Catmull-Rom）
  if (d <= TF[0]) return T[0]; const n = TF.length; if (d >= TF[n - 1]) return T[n - 1]; let i = 0; while (TF[i + 1] < d) i++;
  const x0 = TF[i], x1 = TF[i + 1], h = x1 - x0, u = (d - x0) / h, m0 = i ? (T[i + 1] - T[i - 1]) / (x1 - TF[i - 1]) * h : T[1] - T[0], m1 = i < n - 2 ? (T[i + 2] - T[i]) / (TF[i + 2] - x0) * h : T[n - 1] - T[n - 2], u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * T[i] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * T[i + 1] + (u3 - u2) * m1;
};
const ring = (f, k, seed) => noise2(40 + k * 3.1 * dcos(f) + 7, 40 + k * 3.1 * dsin(f) + 3, seed) * 2 - 1;   // 绕一圈的平滑噪音（-1～1）
export const LV = [7, 25, 47];                                               // 三层台地大约多高
// 角度 f（弧度）的一条剖面：ri 里岸、ro 外岸、H 山脊高、y＝三层台地高、q＝各段的位置（离湾心几米）
export function slice(f) {
  const d = f / D2R, H = tab(THR, d) + 2.6 * ring(f, 3.1, 611) + 1.5 * ring(f, 8, 618), ri = tab(TRI, d) + 1.8 * ring(f, 6, 612), ro = tab(TRO, d) + 5.5 * ring(f, 2.6, 613) + 2.4 * ring(f, 9, 614);
  const W = ro - ri, k = cl(W / 118), foot = 6 * k + 1, lean = (0.13 * H + 3.5) * k + 1, top = 9 * k + 2;   // 外面：崖脚碎石 foot、崖面往里斜 lean、山脊平的 top
  const y1 = min(LV[0] - 1.4 * ss(35, 95, abs(d)), H * 0.5), y2 = min(LV[1], H * 0.66), y3 = min(LV[2], H * 0.84), cam = 1 - ss(5, 11, abs(d + 30)), bf = ss(-64, -46, d) * (1 - ss(30, 50, d)), sink = 15 * (1 - ss(4, 30, W));   // cam＝营火那一段沙滩宽一点；bf＝湾底才有沙滩，两条手臂是直接下水的石岸；sink＝岬角尽头沉进水里
  const a1 = (mix(1.4, 7, bf) + 6 * cam) * k, a2 = a1 + mix(3.2, 5.5, bf) * k, b1 = max(a2 + 2, (28 + 5 * dcos(f)) * k), hi = W - foot - lean - top, M = max(0.1, hi - b1), j1 = 0.02 * ring(f, 7, 615), j2 = 0.028 * ring(f, 6, 616);
  const steep = 0.5 + 0.5 * ring(f, 5, 617), w1 = mix(0.055, 0.12, steep), w2 = mix(0.045, 0.10, 1 - steep), u1 = 0.07 + j1, u2 = 0.46 + j2, u3 = 0.68 + j2;
  return { f, d, H, ri, ro, W, k, sink, y: [y1, y2, y3], q: [ri, ri + a1, ri + a2, ri + b1 + (u1 - w1 * 0.5) * M, ri + b1 + (u1 + w1 + 0.03) * M, ri + b1 + (u2 - w2) * M, ri + b1 + (u2 + w2) * M, ri + b1 + u3 * M, ri + hi, ri + hi + top, ro - foot, ro] };
}
const SN = 1440, SL = new Array(SN).fill(null);   // 每四分之一度一条，中间内插（一座岛要问几十万次）
const sl = (i) => SL[i] || (SL[i] = slice((i / SN) * TAU - PI));
function prof(c, r) {   // 没有路、没有河的时候这条剖面多高
  const q = c.q, [y1, y2, y3] = c.y, H = c.H;
  if (r < q[0]) { const e = q[0] - r; return -1.3 * (e / (e + 5)) - 0.1 * e; }            // 湾里：浅浅的，看得到底
  if (r < q[1]) return 1.75 * ((r - q[0]) / (q[1] - q[0]));                             // 沙滩
  if (r < q[2]) return mix(1.75, y1, ss(0, 1, (r - q[1]) / (q[2] - q[1])));             // 上到木屋那层
  if (r < q[3]) return y1 + 0.9 * (r - q[2]) / (q[3] - q[2]);
  if (r < q[4]) return mix(y1 + 0.9, y2, ss(0, 1, (r - q[3]) / (q[4] - q[3])));         // 第一道岩坎
  if (r < q[5]) return y2 + 2.2 * (r - q[4]) / (q[5] - q[4]);
  if (r < q[6]) return mix(y2 + 2.2, y3, ss(0, 1, (r - q[5]) / (q[6] - q[5])));         // 第二道岩坎
  if (r < q[7]) return y3 + 2.6 * (r - q[6]) / (q[7] - q[6]);
  if (r < q[8]) return mix(y3 + 2.6, H, ss(-0.12, 1, (r - q[7]) / (q[8] - q[7])));      // 上山脊
  if (r < q[9]) return H - 1.2 * ((r - q[8]) / (q[9] - q[8])) ** 2;
  if (r < q[10]) { const u = (r - q[9]) / (q[10] - q[9]); return mix(H - 1.2, 3, 1 - (1 - u) ** 1.25); }   // 外面的大断崖
  if (r < q[11]) return 3 * (1 - (r - q[10]) / (q[11] - q[10])) ** 0.8;                 // 崖脚
  return -1.1 * (r - q[11]) - 0.02 * (r - q[11]) ** 2;
}
function base(s, t) {
  const [f, r] = pol(s, t); if (r > 236) return -40; const u = ((f + PI) / TAU) * SN, i = floor(u), v = u - i, a = sl(((i % SN) + SN) % SN), b = sl((((i + 1) % SN) + SN) % SN);
  // 台地的边别绕得那么齐：往里往外推几米（靠水边、靠断崖的地方不推）
  const ri = mix(a.ri, b.ri, v), ro = mix(a.ro, b.ro, v), wm = ss(ri + 20, ri + 36, r) * (1 - ss(ro - 38, ro - 22, r)), rw = r + wm * 11 * (fbm(s * 0.017 + 3, t * 0.017 + 8, 624) - 0.5) * 2;
  let h = mix(prof(a, rw), prof(b, rw), v) - mix(a.sink, b.sink, v); if (h > -3) {
    const m = ss(0.6, 4.5, h), st = ss(9, 24, h) * m;
    h += m * (1.5 * (fbm(s * 0.045 + 31, t * 0.045 + 17, 621) - 0.5) + 0.35 * (fbm(s * 0.21 + 5, t * 0.21 + 9, 622) - 0.5)) + st * (2.6 * (ridged(s * 0.055 + 11, t * 0.055 + 23, 623) - 0.45) + 5.0 * wm * (fbm(s * 0.031 + 41, t * 0.031 + 6, 625) - 0.5));
  }
  return max(h, -40);
}

// ───────── 要摆的东西（s, t 是本地座标；y＝踩上去的高度）─────────
const P = (deg, r) => { const [s, t] = pt(deg, r); return { s, t }; };
export const DOCK = { s0: 5, s1: 41, t: 3, w: 3.2, y: 1.35, head: { s: 41, t0: -3, t1: 15, w: 4.2 } };      // 码头：从沙滩直直伸进湾里，尽头横一段（T 字）
export const LODGE = { ...P(16, 71.5), y: 7.6, w: 20, d: 12.5, face: 0.02, r: 14 };                          // 大木屋：正面朝湾、朝城（face＝正面偏离 s 方向几弧度）；w＝左右、d＝前后
export const DECK = { s0: LODGE.s + 6, s1: LODGE.s + 15.5, t0: LODGE.t - 11, t1: LODGE.t + 10, y: 8.0, floor: 8.35 };   // 木屋前面的大平台：木桩撑着，伸到沙滩上面
export const CAMP = { ...P(-29, 55.5), y: 2.0, r: 4.6 };                                                   // 营火
export const LOOK = { ...P(28, 163), y: 84.4, r: 7.5, dir: 47, len: 26, w: 8.5 };                          // 山顶看台：圆的一块平地；大石板往 dir 度那个方向（迷宮塔）伸出断崖 len 米
export const HORN = { ...P(-117, 98), y: 20.6, r: 4.2 };                                                   // 南边岬角尽头：吊桥头
export const STACK = { ...P(-121.5, 139), y: 23.4, r: 7.2, foot: 11.5 };                                   // 海蚀柱：顶上一棵老松、一盏灯
export const STACKS = [[-88, 176, 31, 6.4], [-83, 187, 17, 4.2], [-46, 205, 40, 7.5], [-41, 214, 22, 4.6], [9, 218, 27, 5.6], [66, 196, 36, 6.6], [72, 205, 19, 4.4], [104, 166, 24, 5.2], [131, 124, 15, 4.6], [136, 134, 9, 3.4]].map(([d, r, h, R]) => ({ ...P(d, r), h, r: R }));   // 断崖外面的海蚀柱：高 h、顶半径 r
// ───────── 溪和两级瀑布：[角度, 离湾心, 水面高, 水面半宽] ─────────
const RAW = [[-16, 139, 47.9, 1.5], [-16, 131, 47.6, 2.0], [-15.6, 124.5, 47.2, 2.6], [-15.4, 121.5, 46.8, 2.7], [-15.4, 116.6, 25.7, 3.2], [-15, 112, 25.6, 6.0], [-13.6, 104, 25.5, 2.6], [-12.6, 96, 25.3, 2.6], [-12, 91.0, 24.9, 3.3], [-11.8, 88.0, 24.5, 3.5], [-11.8, 83.6, 6.8, 4.0], [-11.6, 77, 6.7, 7.2], [-9.4, 67, 6.2, 2.9], [-7.4, 60, 3.9, 2.7], [-6, 54, 1.5, 3.0], [-5, 47, 0.05, 4.4], [-4.4, 41, 0.0, 6.0]];
export const BROOK = RAW.map(([d, r, y, w]) => ({ ...P(d, r), y, w }));
export const FALLS = [{ top: 3, foot: 4, h: 21.1 }, { top: 9, foot: 10, h: 17.7 }];                         // BROOK 里第几点是瀑布的出水口、落脚
export const POOLS = [{ ...P(-15, 111.4), y: 25.6, r: 6.6 }, { ...P(-11.7, 76.4), y: 6.7, r: 8.0 }];
const BL = (() => { const d = dhypot(STACK.s - HORN.s, STACK.t - HORN.t); return [(STACK.s - HORN.s) / d, (STACK.t - HORN.t) / d]; })();
export const bridgeL = (s, t) => { const a = s - HORN.s, b = t - HORN.t; return [a * BL[0] + b * BL[1], abs(b * BL[0] - a * BL[1])]; };   // 沿着岬角 → 吊桥 → 海蚀柱那条线：走了几米、偏几米
function brookAt(s, t) {   // [离溪中间几米, 水面高, 水面半宽, 走到第几段]
  let bd = 1e9, by = 0, bw = 0, bi = 0; for (let i = 0; i + 1 < BROOK.length; i++) { const a = BROOK[i], b = BROOK[i + 1], ex = b.s - a.s, et = b.t - a.t, u = cl(((s - a.s) * ex + (t - a.t) * et) / (ex * ex + et * et)), d = dhypot(s - a.s - ex * u, t - a.t - et * u); if (d < bd) { bd = d; by = mix(a.y, b.y, u); bw = mix(a.w, b.w, u); bi = i + u; } }
  return [bd, by, bw, bi];
}
export const brookL = brookAt;
export const nearBrook = (x, z, m) => { const [s, t] = toL(x, z), [d, , w] = brookAt(s, t); return d < w + m || POOLS.some((p) => dhypot(s - p.s, t - p.t) < p.r + m); };

// ───────── 路：[角度, 离湾心, 高]；中间用平滑曲线接起来 ─────────
const RA = [[2, 48.5, 1.6], [4, 53, 2.6], [1.5, 58.5, 5.4], [3, 63.5, 7.1], [4, 72, 7.6], [7, 82, 7.9], [18, 85, 8.0], [28, 80, 8.2], [35, 76, 9.0], [44, 76.5, 12.4], [54, 79, 16.6], [64, 82.5, 21.0], [71, 87, 24.0], [75.5, 93.5, 25.4], [72, 100.5, 25.8], [62, 103, 26.0], [48, 103, 26.3], [32, 102.5, 26.4], [16, 101.5, 26.4], [2, 101.5, 26.5], [-7, 101.5, 27.1], [-13.4, 101.4, 27.3], [-20, 101.6, 27.1], [-30, 103, 27.4], [-41, 105.5, 28.8], [-50, 110, 31.8], [-55.5, 117, 35.2], [-53, 124, 38.0], [-44, 127.5, 41.6], [-33, 129.5, 45.8], [-24, 131.5, 48.3], [-16, 133.5, 49.0], [-8, 136, 52.0], [1, 139.5, 58.4], [9, 144, 65.2], [16.5, 149.5, 72.0], [21, 154.5, 76.8], [24, 158.5, 80.5], [26.6, 161.6, 83.4], [28, 163, 84.4]];
const RB = [[-1, 51.5, 1.9], [-4.2, 53.6, 2.7], [-7, 55, 3.1], [-10, 55.8, 2.8], [-17, 57.4, 3.0], [-26, 62.5, 5.6], [-36, 66, 7.4], [-50, 68, 9.4], [-66, 71, 11.8], [-82, 76, 14.4], [-96, 83, 17.0], [-107, 90.5, 19.2], [-117, 98, 20.6]];
const RC = [[-17, 57.4, 3.0], [-22, 55.6, 2.3], [-29, 55.5, 2.0]];           // 去营火的小岔路
export const HW = 1.25;                                                      // 路半宽（石阶、踏脚石、木板都在这个宽度里）
function curve(R, id) {
  const K = R.map(([d, r, y]) => { const [s, t] = pt(d, r); return [s, t, y]; }), out = []; let u = 0;
  const cr = (a, b, c, d, v) => 0.5 * (2 * b + (c - a) * v + (2 * a - 5 * b + 4 * c - d) * v * v + (3 * b - a - 3 * c + d) * v * v * v);
  for (let i = 0; i + 1 < K.length; i++) { const p0 = K[max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[min(K.length - 1, i + 2)], n = max(2, Math.ceil(dhypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.8)); for (let j = i ? 1 : 0; j <= n; j++) { const v = j / n, q = [0, 1, 2].map((k) => cr(p0[k], p1[k], p2[k], p3[k], v)); if (out.length) { const o = out[out.length - 1]; u += dhypot(q[0] - o.s, q[1] - o.t); } out.push({ s: q[0], t: q[1], y: q[2], u, id }); } }
  // 高低再磨一次（每一点看前后 3 米的平均），坡度才不会一下一下变
  const Y = out.map((p) => p.y), N = out.length; out.forEach((p, i) => { let w = 0, y = 0; for (let k = -4; k <= 4; k++) { const j = i + k, q = 1 - abs(k) / 5; if (j < 0 || j >= N) { y += q * Y[j < 0 ? 0 : N - 1]; w += q; } else { y += q * Y[j]; w += q; } } p.y = i < 2 || i > N - 3 ? Y[i] : y / w; });
  return out;
}
export const PATHS = [curve(RA, 0), curve(RB, 1), curve(RC, 2)];              // 0＝主路（沙滩 → 木屋后面 → 北手臂 → 松林 → 溪上木桥 → 南边回头弯 → 泉水 → 山顶）、1＝去吊桥、2＝去营火；每点 { s, t, y, u＝从头走了几米 }
export const SPANS = [{ path: 0, name: 'logbridge', f0: -9.6, f1: -17.4 }, { path: 0, name: 'ford', f0: -13.4, f1: -18.6, r: 133.5 }, { path: 1, name: 'footbridge', f0: -2.2, f1: -11.6 }];   // 路悬空、要另外搭的三段：溪上木桥（瀑布正前方）、泉水上的踏脚石、沙滩边小木桥
const CELL = 6, GRID = new Map(), gk = (a, b) => (floor(a / CELL) + 512) * 1024 + floor(b / CELL) + 512;
for (const L of PATHS) for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], M = 15; for (let x = floor((min(a.s, b.s) - M) / CELL); x <= floor((max(a.s, b.s) + M) / CELL); x++) for (let y = floor((min(a.t, b.t) - M) / CELL); y <= floor((max(a.t, b.t) + M) / CELL); y++) { const k = (x + 512) * 1024 + y + 512; let l = GRID.get(k); if (!l) GRID.set(k, (l = [])); l.push(a, b); } }
export function pathL(s, t) {   // 离最近的路几米：[距离, 路多高, 哪一条, 走了几米]；15 米外回 null
  const l = GRID.get(gk(s, t)); if (!l) return null; let bd = 1e9, by = 0, bi = 0, bu = 0;
  for (let i = 0; i < l.length; i += 2) { const a = l[i], b = l[i + 1], ex = b.s - a.s, et = b.t - a.t, L2 = ex * ex + et * et || 1e-9, u = cl(((s - a.s) * ex + (t - a.t) * et) / L2), d = dhypot(s - a.s - ex * u, t - a.t - et * u); if (d < bd) { bd = d; by = mix(a.y, b.y, u); bi = a.id; bu = mix(a.u, b.u, u); } }
  return bd < 15 ? [bd, by, bi, bu] : null;
}
export const nearPath = (x, z, m) => { const [s, t] = toL(x, z), p = pathL(s, t); return !!p && p[0] < HW + m; };
// 平的地方：[s, t, 半径, 高, 往外几米慢慢接回原来的坡]
const FLAT = [[LODGE.s, LODGE.t, 12.5, 7.6, 7], [CAMP.s, CAMP.t, 5.2, 2.0, 4], [LOOK.s, LOOK.t, 7.5, 84.4, 5], [HORN.s, HORN.t, 4.4, 20.6, 4]];

// ───────── 真正的地多高 ─────────
export function hL(s, t) {
  let h = base(s, t); if (h < -12) return h;
  for (const [a, b, R, y, m] of FLAT) { const d = dhypot(s - a, t - b); if (d < R + m) h = mix(y - 0.06, h, ss(R, R + m, d)); }
  // 溪：先把两岸收下来，再挖出水道；瀑布那一段＝整面直的石壁
  const [bd, by, bw, bi] = brookAt(s, t); let wet = 0;
  if (bd < bw + 14) {
    const inFall = FALLS.some((q) => bi > q.top - 0.3 && bi < q.foot + 0.1), e = bd - bw, bank = by + 0.35 + 0.62 * max(0, e) + 0.05 * max(0, e) ** 2;   // 岸往外慢慢高上去
    const cut = min(h, bank); h = inFall ? (e < 1.2 ? min(h, by - 0.35) : mix(cut, h, ss(1.2, 6.5, e))) : cut; if (h < by + 0.3 && e < 3 && !inFall) h = mix(by + 0.3, h, ss(0.4, 3, e));   // 低的地方垫起来，水才不会悬空
    if (e < 0.6) { h = min(h, by - 0.85 * (1 - ss(-0.5 * bw, 0.6, e)) - 0.02); wet = 1; }
  }
  for (const p of POOLS) { const d = dhypot(s - p.s, t - p.t); if (d < p.r + 5) { const bowl = p.y - 1.9 * (1 - ss(0.25 * p.r, p.r + 0.4, d)) + 0.55 * max(0, d - p.r); h = d < p.r + 0.5 ? min(h, bowl) : min(h, max(bowl, p.y + 0.3)); if (d > p.r && h < p.y + 0.3) h = p.y + 0.3; } }
  // 路：半宽里面贴着路，外面慢慢接回去（挖的坡陡一点、垫的坡缓一点）；悬空的三段不垫
  const p = pathL(s, t); if (p) {
    const e = p[0] - HW - 0.45, y = p[1] - 0.05, over = bd < bw + 2.4 && !(wet === 0 && bd > bw + 2.2);
    h = min(h, y + 1.0 * max(0, e) + 0.08 * max(0, e) ** 2);   // 高出来的土一律挖掉（溪边也是，不然走到桥头会撞土墙）；往上垫才避开溪
    if (!over) { const k = ss(bw + 2.4, bw + 5.5, bd), a = y - 0.72 * max(0, e) - 0.05 * max(0, e) ** 2, b = y + 1.0 * max(0, e) + 0.08 * max(0, e) ** 2, c = min(max(h, a), b); h = mix(h, c, k); }
  }
  if (h > HORN.y) { const [u, v] = bridgeL(s, t), e = max(0, (u < 0 ? dhypot(u, v) : v) - 1.5); if (e < 16) h = min(h, HORN.y + 0.3 + 0.36 * e + 0.03 * e * e); }   // 吊桥头两边：土坡削缓，才看得到湖（原来旁边是一个光秃秃的土包）
  return h;
}
export const coniH = (x, z) => { const [s, t] = toL(x, z); return hL(s, t); };

// ───────── 树长在哪 ─────────
const CORR = (s, t) => { const [f, r] = pol(s, t), d = f / D2R; return d > -21 && d < -3 && r < 119; };   // 从码头看得到两级瀑布：这一扇里不种大树
const BIG = [[-30.0, 61.7, 8.5], [-5.2, 112.3, 6.5], [15.7, -89.9, 5.5]];   // 屋子大的石头（conrock.js）：石门、两颗大石；[s, t, 半径]
export function treeOK(x, z, R = 1) {   // R＝树脚要空几米
  const [s, t] = toL(x, z), h = hL(s, t); if (h < 2.6) return false;
  const p = pathL(s, t); if (p && p[0] < HW + 0.7 + R) return false; if (CORR(s, t) || nearBrook(x, z, 1.2 + R)) return false;
  if (dhypot(s - LODGE.s, t - LODGE.t) < LODGE.r + 1.5 + R || (s > DECK.s0 - 2 && s < DECK.s1 + 9 && t > DECK.t0 - 4 && t < DECK.t1 + 5)) return false;
  if (dhypot(s - CAMP.s, t - CAMP.t) < CAMP.r + 2 + R || dhypot(s - LOOK.s, t - LOOK.t) < LOOK.r + 1 || dhypot(s - HORN.s, t - HORN.t) < HORN.r + R) return false;
  for (const q of BIG) if (dhypot(s - q[0], t - q[1]) < q[2] + R) return false;
  { const [u, v] = bridgeL(s, t); if (u > -2 && v < 1.6 + 2.5 * R) return false; }   // 桥头、木栈道两边别让枝叶盖住
  const g = 1.6, sx = hL(s + g, t) - hL(s - g, t), st = hL(s, t + g) - hL(s, t - g); return dhypot(sx, st) / (2 * g) < 1.05;   // 太陡的岩壁不种
}
// 林子里哪里透光长草长青苔（0～1）：地形的颜色、林地贴图（con_floor.py）用同一条
export function greenK(s, t, h) { const [x, z] = at(s, t); return ss(0.44, 0.64, 0.6 * noise2(x * 0.022, z * 0.022, 642) + 0.4 * fbm(x * 0.05, z * 0.05, 641) + 0.10 * ss(46, 74, h)); }
export const slopeL = (s, t, g = 1.2) => dhypot(hL(s + g, t) - hL(s - g, t), hL(s, t + g) - hL(s, t - g)) / (2 * g);
// 全岛的树：先撒巨松（26～34 米高，中间隔开走得过去），再填云杉，最后林边、空地撒小树。k＝'pine' 下面一大段光树干的高松、'fir' 枝叶到地的云杉
export function coniTrees() {
  const R = rng(6127), out = [], C = 5, G = new Map(), key = (a, b) => (floor(a / C) + 256) * 512 + floor(b / C) + 256;
  const free = (s, t, g) => { for (let i = floor((s - 9) / C); i <= floor((s + 9) / C); i++) for (let j = floor((t - 9) / C); j <= floor((t + 9) / C); j++) for (const q of G.get((i + 256) * 512 + j + 256) || []) if (dhypot(q.s - s, q.t - t) < 0.5 * (q.g + g)) return false; return true; };
  const pass = (n, k, lo, hi, gap, foot, ok) => { for (let i = 0; i < n; i++) { const a = -PI + TAU * R(), r = sqrt(R() * (194 * 194 - 48 * 48) + 48 * 48), u = R(), s = BAY.s - r * dcos(a), t = BAY.t + r * dsin(a), h = hL(s, t); if (h < 3) continue; const m = ok(s, t, h, u); if (m <= 0) continue; const z = (lo + (hi - lo) * u) * m, g = gap * z; if (!free(s, t, g)) continue; const [x, y] = at(s, t); if (!treeOK(x, y, foot * z)) continue; const o = { s, t, g }, q = key(s, t); let l = G.get(q); if (!l) G.set(q, (l = [])); l.push(o); out.push({ x, z: y, s: z, type: 'conifer', k }); } };
  const edge = (s, t) => { const [f, r] = pol(s, t); return sl(((floor(((f + PI) / TAU) * SN) % SN) + SN) % SN).q[9] - r; };   // 离断崖边几米
  pass(3000, 'pine', 6.6, 9.0, 1.02, 0.12, (s, t, h) => { const e = edge(s, t); return e < 3 ? 0 : (h > 58 ? 0.74 : 1) * (0.72 + 0.28 * ss(3, 16, e)) * (0.86 + 0.22 * noise2(s * 0.03 + 5, t * 0.03 + 8, 631)); });
  pass(3600, 'fir', 3.0, 5.6, 1.18, 0.35, (s, t, h) => { const n = noise2(s * 0.026 + 15, t * 0.026 + 3, 632); return edge(s, t) < 1.5 || n < 0.34 ? 0 : (h > 60 ? 0.7 : 1) * (0.7 + 0.5 * n); });
  pass(2400, 'fir', 1.1, 2.3, 1.5, 0.35, (s, t) => (edge(s, t) < 1 || noise2(s * 0.05 + 25, t * 0.05 + 13, 633) < 0.5 ? 0 : 1));
  return out;
}
