// king_ac2.js — 守层王的第二形态「彩窗聖蜻」：放 E（潮汐重壓）以前整只蜕变成这一只（2026-12-27）
//   跟平常那只（king_f.js）同一副骨头、同一对月牙角、同一张脸（face3.js），变的时候接得上；差在：角长成一整面彩窗、背后一圈孔雀一样的长羽、彩玻璃大翅、胸口一朵会发光的莲花、尾端和翅尖的彩色长飘带
//   身体是亮的月白金；彩色（钴蓝、宝石绿、玫红、琥珀金）只在翅膀、角冠、长羽尖和尾端
//   出招用的接口：import * as mod 来自 './king_ac2.js';  全部 0～1，推上去就好，放手让它回 0
//     mod.FX.wing 翅膀从根亮到尖、mod.FX.horn 角冠彩窗和胸口莲花亮几成、mod.FX.spot 翅膀的玫瑰窗、mod.FX.mane 长羽像开屏一样张开并变亮、mod.FX.ribbon 飘带扬起、mod.FX.bud 尾端的花张开
export const FX = { wing: 0, spot: 0, horn: 0, mane: 0, ribbon: 0, bud: 0 };
import { faceUp } from './face_up.js';
import { JAW, jaw } from './face3.js';
import { horns } from './ac2_horn.js';
import { wings, tipOf, LEN } from './ac2_wing.js';
export const NAME = '彩窗聖蜻';
export const LIGHT = [0.62, 0.20];   // 背光、补光：四周一圈清楚的亮边
export const WLEN = LEN[0];   // 前翅几米（从根亮到尖用）
export const PANE = 0.5;   // 格子放大一倍
export const PANES = ['#F2960F', '#07884E', '#1038C8', '#5A1FB4', '#CE1450'];   // 根 → 尖：琥珀金、宝石绿、钴蓝、紫、玫红
export const HUES = ['#2C6BE8', '#1E3FB8', '#5FA8FF', '#FFE9A8'];
// 深浅（每 17 一格）：0、1 钴蓝、2、3 宝石绿、4 紫、5 玫红、6～9 月白金的影子（淡金褐）、10、11 月白金、12 奶金、13 亮金、14 橘、15 宝石红
export const TINTS = ['#0A1C78', '#1E56E8', '#0A7A4A', '#22B574', '#5512B4', '#DC1F5C', '#8E7044', '#B89A68', '#D0B585', '#E0C89C', '#C8B58E', '#E6D8BC', '#D2B072', '#FFB52E', '#F0851E', '#C8281E'];
const BUD = [0, 7.0, -44.0], NP = 7;   // 花苞的底、几片花瓣
const NC = 7;   // 长羽分几组张开
export const EXTRA = [
  ...Array.from({ length: NP * 2 }, (_, i) => { const inn = i >= NP, a = (i % NP + (inn ? 0.5 : 0)) / NP * Math.PI * 2; return { name: '花瓣' + i, on: '尾19', at: [BUD[0] + Math.cos(a) * (inn ? 0.28 : 0.4), BUD[1] + Math.sin(a) * (inn ? 0.28 : 0.4), BUD[2]], ax: [-Math.sin(a), Math.cos(a), 0], w: 0 }; }),
  ...Array.from({ length: NC }, (_, i) => { const a = (0.5 + (i - 3) * 0.078) * Math.PI * 2, o = [Math.sin(a), -Math.cos(a), 0]; return { name: '羽' + i, on: '脖1', at: [o[0] * 1.7, 7.75 + o[1] * 1.9, 3.1], ax: [-o[1], o[0], 0], w: 0 }; }),
  ...JAW,   // 大颚自己的转轴（face3.js）
];
// 飘带：尾端三条、前翅尖各一条、后翅尖各一条；n 节、一节 seg 米、W 半宽、c＝颜色从几号到几号
const TZ = -26.0;   // 尾巴中段在哪（尾11 的位置）
const T0 = tipOf(0), T1 = tipOf(1), RB = [
  { q: '尾帶', on: '尾11', at: [0.55, 7.4, TZ], dir: [0.45, 0.10, -0.89], n: 4, seg: 2.4, W: 1.05, c: [13, 15], up: [0, 1, 0] },
  { q: '前帶', on: '翅0左9', at: T0, dir: [0.96, 0.28, 0], n: 7, seg: 3.3, W: 0.95, c: [12.6, 14.6], up: [0, 0, 1] },
  { q: '後帶', on: '翅1左9', at: T1, dir: [0.80, 0.60, 0], n: 7, seg: 3.4, W: 1.15, c: [3, 0], up: [0, 0, 1] },
];
const MID = { q: '尾帶中', on: '尾11', at: [0, 7.9, TZ], dir: [0, 0.12, -0.993], n: 4, seg: 2.7, W: 1.15, c: [3, 0], up: [0, 1, 0] }, rp = (r, s, name) => ({ name, on: s > 0 ? r.on : r.on.replace('左', '右'), at: [r.at[0] * s, r.at[1], r.at[2]], dir: [r.dir[0] * s, r.dir[1], r.dir[2]], n: r.n, seg: r.seg, stiff: 0.14, grav: 4.0, wind: 1.5 });
export const ROPES = [...RB.flatMap((r) => [rp(r, 1, r.q + '左'), rp(r, -1, r.q + '右')]), rp(MID, 1, MID.q)];

const { PI, sin, cos, abs, min, max, hypot, sqrt, exp, floor } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, g2 = (x, a) => exp(-(x / a) * (x / a));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), nrm = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// 一串点变成滑顺的线（每一点可以有任意几个数字）
const curve = (Q) => (t) => { const n = Q.length - 1, f = clamp(t) * n, i = min(n - 1, floor(f)), u = f - i, a = Q[max(0, i - 1)], b = Q[i], c = Q[i + 1], d = Q[min(n, i + 2)]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)); };

export function build(k) {
  const { M } = k, { use, surf } = M;
  // ───── 小工具 ─────
  const dirOf = (C, t) => nrm(sub(C(min(1, t + 0.01)), C(max(0, t - 0.01))));
  const tube = (C, R, nu, nv, up = [0.13, 1, 0.07]) => surf((u, v) => { const p = C(v), d = dirOf(C, v), s = nrm(crs(d, abs(dot(d, nrm(up))) > 0.97 ? [1, 0, 0.1] : up)), w = crs(s, d), a = u * TAU, r = R(v), rx = r.length ? r[0] : r, ry = r.length ? r[1] : r; return [0, 1, 2].map((i) => p[i] + s[i] * cos(a) * rx + w[i] * sin(a) * ry); }, nu, nv);
  const ball = (c, r, nu = 8, nv = 5, sq = 1) => surf((u, v) => { const a = u * TAU, b = mix(0.02, 0.98, v) * PI; return [c[0] + sin(b) * cos(a) * r, c[1] + cos(b) * r * sq, c[2] + sin(b) * sin(a) * r]; }, nu, nv, c);
  const thorn = (c, d, l, r, bend = [0, 0, 0], nu = 5) => { const e = nrm(d); tube((t) => add(add(c, e, l * t), bend, t * t), (t) => r * (1 - 0.96 * t ** 1.3), nu, 3); };
  // 深浅照位置改：fn 砌完以后，每一点问 f(x, y, z) 要多深
  const tone = (fn, f) => { const v0 = M.K.length / 2; fn(); for (let i = v0; i < M.K.length / 2; i++) M.K[i * 2 + 1] = clamp(f(M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]), 0, 255); };
  // 玻璃：f(x, y, z)＝要什么颜色（0～1 照 PANES）；cell＝格子多密
  const glassy = (fn, f, cell = 1) => { const v0 = M.K.length / 2; use('pane', 128); fn(); for (let i = v0; i < M.K.length / 2; i++) { M.K[i * 2] = 215; M.U[i * 2] = f(M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]) * 24; M.U[i * 2 + 1] *= cell; } };
  // 一片尖叶子／花瓣：c 根、d 往哪、n 朝哪、l 长、w 半宽、cup 往里兜、curl 尖端翘多少
  const petal = (c, d, n, l, w, cup = 0.25, curl = 0.2, nu = 4, nv = 6) => { const D = nrm(d), S = nrm(crs(D, n)), N = crs(S, D); surf((u, v) => { const q = 2 * u - 1, h = w * max(0.004, sin(PI * min(1, 0.06 + 0.94 * v ** 0.8))) ** 0.8; return add(add(add(c, D, l * v), S, q * h), N, cup * h * q * q + curl * l * v * v); }, nu, nv, null, N); };
  // 发光小白花
  const bloom = (c, n, r) => { const N = nrm(n), X = nrm(crs(N, [0.3, 1, 0.2])), Y = crs(N, X); use('petal', 187); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, d = add(X.map((v) => v * cos(a)), Y, sin(a)); petal(add(c, d, r * 0.1), add(d, N, 0.35), N, r, r * 0.42, 0.3, -0.15, 2, 3); } use('glow', 200); ball(add(c, N, r * 0.18), r * 0.17, 5, 3); };

  const lit = k.lit || ((i, fn) => fn());
  // 彩玻璃一小片：g＝什么颜色（0 琥珀、0.25 宝石绿、0.5 钴蓝、1 玫红）；id 不同，格子的线就不同
  const glass = (fn, g, id = 0) => { const v0 = M.K.length / 2; use('pane', 128); fn(); for (let q = v0; q < M.K.length / 2; q++) { M.K[q * 2] = 215; M.U[q * 2] = g * 24; M.U[q * 2 + 1] = 40.5 + id * 3; } };

  // ───── 身体：后脑 → 脖子六节 → 背五节 → 尾巴根，一条平顺的皮 ─────
  const HP = k.HEAD; use('skin', 178); const NR = [[2.15, 2.60], [1.90, 2.30], [1.70, 2.05], [1.58, 1.88], [1.50, 1.76], [1.48, 1.70]];
  const body = k.flesh([{ b: '頭', p: add([0, 9.8, 5.9], HP), r: [1.55, 1.60] }, { b: '頭', p: add([0, 9.2, 4.5], HP), r: [1.50, 1.68] }, ...[5, 4, 3, 2, 1, 0].map((i) => ({ b: '脖' + i, r: NR[i] })), { b: '背0', p: [0, 6.85, 1.45], r: [2.55, 3.05] }, { b: '背1', p: [0, 6.75, 0.55], r: [2.60, 3.10] }, { b: '背2', p: [0, 6.85, -0.45], r: [2.30, 2.65] }, { b: '背3', p: [0, 7.0, -1.45], r: [1.90, 2.12] }, { b: '背4', p: [0, 7.0, -2.45], r: [1.62, 1.75] }, { b: '尾0', r: [1.45, 1.55] }, { b: '尾1', r: [1.35, 1.40] }], { m: 22, n: 3, cap: [0, 0.3], shape: (t, a) => { const u = min(a, 1 - a) * 2; return 1 + 0.07 * g2(u - 0.45, 0.16) * g2(t - 0.66, 0.12) + 0.10 * g2(u - 0.08, 0.12) * g2(t - 0.66, 0.12); }, tone: (t, a) => { const u = min(a, 1 - a); return clamp(180 + 8 * cos((a - 0.5) * TAU) - 40 * g2(u, 0.085) - 30 * g2(u - 0.29, 0.030) * ss(0.45, 0.6, t), 110, 190); } });
  const tz = (z) => { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (body.mid(c)[2] > z) a = c; else b = c; } return (a + b) / 2; };   // 身体上 z 米那里是几成
  // 一片弯弯的花瓣壳：从根部盖向尾巴那边，边上一条细金线
  const shell = (F, t, a, l, w, lift, t0 = 168, t1 = 190, nu = 5, nv = 5) => k.stick(F, t, a, (q) => { const f = (u, v) => { const e = 2 * u - 1, h = w * max(0.02, sin(PI * min(1, 0.16 + 0.84 * v ** 0.9))) ** 0.75; return q.to(l * (v - 0.12), e * h, 0.10 + lift * sin(PI * v * 0.72) - 0.34 * h * e * e + 0.10 * l * v ** 4); }, v0 = M.K.length / 2; use('shell', t0); surf(f, nu, nv, null, q.n); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) M.K[(v0 + j * (nu + 1) + i) * 2 + 1] = mix(t0, t1, j / nv); use('gold', 232); for (const e of [0, 1]) tube((v) => f(e, v), () => 0.045, 3, 4, q.n); });


  // ───── 毛领：三层月白毛，尖端淡金 ─────
  const tuft = (O, n, L, w, fw, T5, bend = 0.40) => { const D = nrm(add(n, [0, 0, 1], fw)), B = nrm(add([0, -0.35, -1], n, 0.1)), X = nrm(crs(D, B)), N = nrm(crs(X, D)), v0 = M.K.length / 2, C = (v) => add(add(O, D, L * v * (1 - 0.55 * bend * v)), B, L * bend * v * v); use('petal', 187); surf((u, v) => { const e = 2 * u - 1, h = w * max(0.01, sin(PI * min(1, 0.16 + 0.84 * v ** 0.8))) ** 0.8; return add(add(C(v), X, e * h), N, 0.25 * h * (1 - e * e)); }, 2, 4, null, N); for (let j = 0; j <= 4; j++) for (let i = 0; i < 3; i++) M.K[(v0 + j * 3 + i) * 2 + 1] = T5[j]; return { C, X, N }; };
  k.sway(0.10, () => { for (const [z, n, L, w, fw] of [[3.6, 34, 7.4, 0.72, 0.05], [5.4, 32, 6.2, 0.66, 0.16], [7.0, 28, 4.8, 0.58, 0.24], [8.3, 22, 3.0, 0.50, 0.30]]) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n; k.stick(body, tz(z) + (i % 2) * 0.004, a, (q) => tuft(q.to(0, 0, -0.15), q.n, L * (1 - 0.40 * max(0, cos(a * TAU))) * (i % 2 ? 0.88 : 1), w, fw, [128, 160, 182, 188, 206])); } });
  // ───── 孔雀长羽：从脖子后面往四周放射，每根末端一颗彩玻璃圆眼；出招时像开屏 ─────
  for (let g = 0; g < NC; g++) k.on('羽' + g, () => { for (let c = 0; c < 3; c++) { const id = g * 3 + c, a = 0.5 + ((g - 3) + (c - 1) / 3) * 0.078, q = body.at(tz(3.0), a, -0.2), L = (c === 1 ? 24 : 19.5) * (1 - 0.22 * abs(g - 3) / 3), n = nrm([q.n[0] * 1.15, q.n[1] + 0.1, 0]), f = tuft(q.p, n, L, 0.60, 0.05, [140, 168, 184, 190, 196], 0.13), p = f.C(0.74), Y = nrm(sub(f.C(0.95), f.C(0.72))), X = f.X, N = nrm(crs(X, Y)), l = c === 1 ? 5.6 : 4.4, lf = (e, v, z = 0) => { const h = l * 0.27 * max(0.004, sin(PI * v ** 0.80)) ** 0.85; return add(add(add(p, Y, l * v), X, e * h), N, z + 0.35 * h * (1 - e * e)); };
    use('gold', 232); tube((t) => add(f.C(0.04 + 0.70 * t), f.N, 0.06), (t) => 0.13 * (1 - 0.5 * t), 3, 4, X); for (const e of [-1, 1]) tube((v) => lf(e, v), (v) => 0.10 * (1 - 0.6 * v) + 0.02, 3, 5, N); tube((v) => lf(0, 0.02 + 0.9 * v, 0.05), (v) => 0.07 * (1 - v) + 0.015, 3, 2, N);
    lit(2, () => { glass(() => surf((u, v) => lf(2 * u - 1, v), 2, 7, null, N), [0.0, 0.25, 0.50, 1.0][(id * 3) % 4], id); use('glow', 128); ball(lf(0, 0.40, 0.12), 0.24, 4, 3, 1.6); }); } });
  // ───── 胸口：一朵会发光的莲花 ─────
  k.stick(body, tz(3.0), 0.0, (q) => lit(0, () => { const n = nrm(add(q.n, [0, 0, 1], 0.9)), X = [1, 0, 0], Y = nrm(crs(n, X)), c = q.to(0, 0, 0.9); for (const [m, l, w, up, o, tn] of [[10, 3.6, 0.82, 0.35, 0, 0], [8, 2.5, 0.68, 0.8, 0.5, 1]]) for (let i = 0; i < m; i++) { const a = (i + o) / m * TAU, d = nrm(add(add(X.map((v) => v * cos(a)), Y, sin(a)), n, up)); if (tn) glass(() => petal(add(c, n, 0.3), d, n, l, w, 0.3, -0.1, 2, 4), i % 2 ? 0.98 : 0.02, i); else { use('petal', 196); petal(c, d, n, l, w * 0.98, 0.3, -0.12, 2, 4); } } use('glow', 128); ball(add(c, n, 0.85), 0.70, 9, 6); }));
  // 肩膀、胸前：一片片大花瓣壳，镶细金边
  for (const [z, a, l, w] of [[2.0, 0.34, 3.6, 1.30], [0.7, 0.38, 3.8, 1.35], [-0.8, 0.40, 3.2, 1.10], [0.4, 0.24, 3.0, 1.05], [2.2, 0.20, 2.8, 1.00]]) for (const s of [1, -1]) shell(body, tz(z), s > 0 ? a : 1 - a, l, w, 0.42, 176, 190, 4, 5);

  // ───── 六条腿：大腿、小腿各两节新关节，出力时会像弓一样微微弯 ─────
  for (const g of [0, 1, 2]) { const K0 = [1, 0.74, 0.74][g], [A0, A1, A2, A3] = [0, 1, 2, 3].map((q) => '左' + g + q), [P0, P1, P2, P3] = [A0, A1, A2, A3].map((q) => k.at(q)), un = nrm(crs(sub(P1, P0), sub(P2, P1))), o0 = nrm(crs(un, sub(P1, P0))), o1 = nrm(crs(un, sub(P2, P1))), S0 = o0[1] > 0 ? 1 : -1, S1 = dot(o1, sub(P1, lerp(P0, P2, 0.5))) > 0 ? 1 : -1, l0 = hypot(...sub(P1, P0)), l1 = hypot(...sub(P2, P1)), bow = (A, B, t, o, h) => add(lerp(A, B, t), o, h), d = nrm([P3[0] - P2[0], 0, P3[2] - P2[2]]); use('skin', 178);
    k.flesh2([{ b: A0 + '甲', p: P0, r: [1.10 * K0, 1.20 * K0] }, { b: A0 + '甲', p: bow(P0, P1, 0.34, o0, S0 * 0.075 * l0), r: [1.35 * K0, 1.80 * K0] }, { b: [A0 + '甲', A0 + '乙', 0.5], p: bow(P0, P1, 0.52, o0, S0 * 0.066 * l0), r: [1.05 * K0, 1.36 * K0] }, { b: A0 + '乙', p: bow(P0, P1, 0.78, o0, S0 * 0.040 * l0), r: [0.64 * K0, 0.78 * K0] }, { b: [A0 + '乙', A1 + '甲', 0.5], p: P1, r: [0.56 * K0, 0.62 * K0] }, { b: A1 + '甲', p: bow(P1, P2, 0.25, o1, S1 * 0.050 * l1), r: [0.80 * K0, 1.12 * K0] }, { b: [A1 + '甲', A1 + '乙', 0.5], p: bow(P1, P2, 0.52, o1, S1 * 0.032 * l1), r: [0.48 * K0, 0.66 * K0] }, { b: A1 + '乙', p: bow(P1, P2, 0.82, o1, -S1 * 0.016 * l1), r: 0.35 * K0 }, { b: [A1 + '乙', A2, 0.5], p: P2, r: 0.48 * K0 }, { b: A2, p: lerp(P2, P3, 0.6), r: 0.38 * K0 }, { b: A3, p: [P3[0] + d[0] * 0.7, 0.12, P3[2] + d[2] * 0.7], r: 0.22 * K0 }], { m: g ? 9 : 12, n: 3, shape: (t, a) => 1 + 0.08 * cos(a * TAU * 3) * g2(t - 0.16, 0.14) + 0.07 * cos(a * TAU * 3 + 0.6) * g2(t - 0.48, 0.10), tone: (t, a) => { const u = min(a, 1 - a); return clamp(182 - 8 * cos(a * TAU) - 44 * g2(t - 0.36, 0.030) * ss(0.40, 0.05, u) - 44 * g2(u, 0.09) * ss(0.85, 0.3, t) - 18 * (0.5 - 0.5 * cos(a * TAU * 3)) * (g2(t - 0.16, 0.12) + g2(t - 0.48, 0.09)), 110, 190); } }, (F) => {
      const plume = (t, a, L, w, out, T5 = [128, 160, 182, 188, 206]) => k.stick(F, t, a, (q) => { const v0 = M.K.length / 2; use('petal', 187); surf((u, v) => { const e = 2 * u - 1, h = w * max(0.02, sin(PI * min(1, 0.16 + 0.84 * v ** 0.85))) ** 0.8; return q.to(L * v, e * h, out * L * v * (1 - 0.35 * v) - 0.05 - 0.3 * h * e * e); }, 2, 4, null, q.n); for (let y = 0; y <= 4; y++) for (let x = 0; x < 3; x++) M.K[(v0 + y * 3 + x) * 2 + 1] = T5[y]; });
      // 手肘、手腕的白羽；前腿外侧一条由大到小的金叶甲
      if (!g) { for (let i = 0; i < 9; i++) plume(0.385 - 0.006 * abs(i - 4), 0.5 + (i - 4) * 0.085, 4.4 - 0.42 * abs(i - 4), 0.44, 0.42); for (let i = 0; i < 10; i++) plume(0.80, i / 10, 2.1 + 0.5 * (i % 2), 0.36, 0.30);
        const oa = (t) => { let b9 = 0, m = -9; for (let i = 0; i < 24; i++) { const e = F.at(t, i / 24), z = abs(e.n[0]) * Math.sign(e.n[0] * e.p[0]) + 0.45 * e.n[2]; if (z > m) { m = z; b9 = i / 24; } } return b9; }; for (let i = 0; i < 7; i++) { const t = 0.42 + i * 0.050; plume(t, oa(t), mix(3.6, 1.5, i / 6), mix(0.80, 0.34, i / 6), 0.26, [186, 196, 206, 216, 222]); } }
      else for (let i = 0; i < 5; i++) plume(0.38, 0.5 + (i - 2) * 0.09, 2.3 - 0.3 * abs(i - 2), 0.30, 0.40);
      shell(F, 0.03, 0.5, 5.4 * K0, 1.70 * K0, 0.50, 176, 192, 5, 6); if (!g) for (const e of [0.34, 0.66]) shell(F, 0.09, e, 4.4, 1.25, 0.36, 176, 192, 5, 5);
      k.stick(F, 0.365, 0.5, () => { use('gold', 230); tube((v) => F.at(0.365, v, 0.02).p, () => 0.10 * K0, 3, 14, F.at(0.365, 0.5).d); }); use('skin', 178); });
    if (g) k.both2(A3, '右' + g + '3', () => { for (let i = 0; i < 3; i++) { const a = Math.atan2(d[2], d[0]) + (i - 1) * 0.60, l = [2.0, 2.7, 2.0][i], o = [P3[0], 0.30, P3[2]]; tone(() => { use('skin', 178); tube((t) => [o[0] + cos(a) * l * t, 0.34 + 0.42 * sin(PI * min(1, t * 1.2)) * (1 - t) - 0.24 * t, o[2] + sin(a) * l * t], (t) => 0.27 * (1 - t) ** 0.7 + 0.02, 6, 6); }, (x, y, z) => mix(180, 221, ss(0.55, 0.75, hypot(x - o[0], z - o[2]) / l))); } }); }
  const HAND = nrm([0, 1, 2, 3].reduce((m, f) => { const A = k.at('左指' + f + '根'), B = k.at('左指' + f + '中'); return add(m, nrm([B[0] - A[0], 0, B[2] - A[2]])); }, [0, 0, 0]));
  // 前爪：长长的树根手指，根尖慢慢变成象牙和金
  for (let f = 0; f < 5; f++) { const rn = '左指' + f + '根', mn = '左指' + f + '中', A = k.at(rn), B = k.at(mn), W0 = k.at('左02'), d = nrm(add(nrm([B[0] - A[0], 0, B[2] - A[2]]), HAND, f === 4 ? 0.2 : 0.8)), l = [3.6, 4.8, 4.5, 3.6, 2.4][f], r0 = f === 4 ? 0.36 : 0.44, C = (t, h) => [B[0] + d[0] * l * t, h, B[2] + d[2] * l * t]; use('skin', 178);
    k.flesh2([{ b: '左02', p: lerp(W0, A, 0.2), r: 0.55 }, { b: rn, p: A, r: r0 * 1.15 }, { b: [rn, mn, 0.5], p: [B[0], B[1] + 0.25, B[2]], r: r0 * 1.20 }, { b: mn, p: C(0.30, B[1] + 0.95), r: r0 * 0.86 }, { b: [mn, '左指' + f + '尖', 0.5], p: C(0.60, B[1] + 0.62), r: r0 * 0.62 }, { b: '左指' + f + '尖', p: C(0.82, B[1] * 0.4 + 0.25), r: r0 * 0.36 }, { b: '左指' + f + '尖', p: C(1, 0.08), r: 0.03 }], { m: 8, n: 2, cap: [0, 0], shape: (t, a) => 1 + 0.07 * (1 - ss(0.5, 0.85, t)) * sin(a * TAU * 3 + t * 9 + f) + 0.10 * g2(t - 0.42, 0.05), tone: (t, a) => mix(182, 221, ss(0.58, 0.76, t)) }, (F, s) => { const R = dice(f * 9 + s + 3); void R; use('skin', 178); }); }

  // ───── 尾巴：一条干净的流线；背脊一排由大到小的月白花瓣鳍，越往尾端越金 ─────
  use('skin', 178); const tail = k.limb(Array.from({ length: 20 }, (_, i) => '尾' + i), (t) => mix(1.42, 0.42, t ** 0.75), { m: 11, n: 2, cap: [0, 0], tip: [0, 7.0, -44.0], tone: (t, a) => clamp(180 + 8 * cos((a - 0.5) * TAU) - 44 * g2(min(a, 1 - a), 0.10), 110, 190), shape: (t, a) => 1 + 0.12 * g2(a - 0.5, 0.07) });
  { const fin = (F, t, l, T6) => k.stick(F, t, 0.5, (q) => { const v0 = M.K.length / 2, w = l * 0.36; use('petal', 187); surf((u, v) => { const e = 2 * u - 1, h = w * max(0.02, sin(PI * min(1, 0.20 + 0.80 * v))) ** 0.8; return q.to(l * (0.15 * v + 0.66 * v * v) + e * h * (1 - 0.45 * v), 0.10 * l * (1 - e * e) * sin(PI * v), l * 0.84 * v * (1 - 0.20 * v) - 0.12 - e * h * 0.55 * v); }, 2, 5, null, q.x); for (let j = 0; j <= 5; j++) for (let i = 0; i < 3; i++) M.K[(v0 + j * 3 + i) * 2 + 1] = T6[j]; });
    for (const [z, l] of [[1.6, 3.8], [0.4, 4.4], [-0.9, 4.8], [-2.2, 4.8]]) fin(body, tz(z), l, [160, 176, 186, 190, 204, 219]); for (let i = 0; i < 22; i++) { const u = i / 21; fin(tail, 0.015 + i * 0.044, mix(4.6, 1.3, u ** 0.8), [160, 176, 186, mix(190, 204, u), 206, 221]); } }

  const grow = (O, F, fn) => { const P = M.P, v0 = P.length; fn(); for (let i = v0; i < P.length; i += 3) for (let j = 0; j < 3; j++) P[i + j] = O[j] + (P[i + j] - O[j]) * F; };
  // ───── 头和角冠：跟平常那只同一个位置、同一张蜻蜓王的脸，再加王者装饰（face_up.js） ─────
  k.shift(HP, () => { faceUp(k);
    horns(k, { slots: [10.7, 12.2, 11], arch: [0.98, 0.86], side: [0.22, 0.52], cell: 2, lit: (f) => lit(0, f) }); });

  // ───── 翅膀；根部花瓣壳盖住接口 ─────
  wings(k, tube);
  k.on('身', () => M.both(() => { for (const [z, y] of [[-0.42, 8.40], [-2.34, 8.25]]) { const X = nrm([0.86, 0.50, 0]); use('gold', 230); { const c = [1.35, y + 0.05, z], U2 = [0, 0, 1], V2 = crs(X, U2); surf((u, v) => { const a = u * TAU, b = v * TAU, q = 0.80 + cos(b) * 0.11; return [0, 1, 2].map((i) => c[i] + U2[i] * cos(a) * q + V2[i] * sin(a) * q * 0.62 + X[i] * sin(b) * 0.11); }, 12, 3); }
    for (const [dz, up, l] of [[0.55, 0.95, 3.4], [-0.55, 0.85, 3.0]]) { const c = [0.55, y + 0.55, z + dz * 0.6], d = nrm([1, 0.42 * up, dz * 0.55]), n = nrm([-0.35, 1, dz * 0.9]), S2 = nrm(crs(d, n)), N2 = crs(S2, d), f = (u, v) => { const e = 2 * u - 1, h = 0.95 * max(0.02, sin(PI * min(1, 0.16 + 0.84 * v ** 0.9))) ** 0.75; return add(add(add(c, d, l * v), S2, e * h), N2, 0.30 * sin(PI * v * 0.8) - 0.34 * h * e * e); }; tone(() => { use('shell', 176); surf(f, 5, 5, null, n); }, (x) => mix(170, 188, ss(0.6, 3.4, x))); use('gold', 232); for (const e of [0, 1]) tube((v) => f(e, v), () => 0.045, 3, 4, n); } } }));


  // ───── 尾端的花：外圈月白、里圈玫红（每一片接在自己的假骨头上，出招时会开）─────
  lit(3, () => {
  k.on('尾19', () => grow(BUD, 0.8, () => { const c = BUD; use('petal', 51); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; petal(add(c, [cos(a) * 0.35, sin(a) * 0.35, 0.7]), [cos(a) * 0.55, sin(a) * 0.55, -1], [cos(a), sin(a), 0.5], 2.0, 0.40, 0.5, 0.18, 3, 5); } use('sky', 255); surf((u, v) => { const a = u * TAU, r = 0.75 * sin(PI * mix(0.08, 0.97, v)) ** 0.8; return [c[0] + cos(a) * r, c[1] + sin(a) * r, c[2] - 4.2 * v]; }, 8, 6); use('glow', 200); for (let i = 0; i < 7; i++) { const a = i * 2.4; ball([c[0] + cos(a) * 0.5, c[1] + sin(a) * 0.5, c[2] - 3.2 - 0.3 * (i % 3)], 0.12, 5, 3); } }));
  for (let i = 0; i < NP * 2; i++) k.on('花瓣' + i, () => grow(BUD, 0.8, () => { const inn = i >= NP, a = (i % NP + (inn ? 0.5 : 0)) / NP * TAU, q5 = inn ? 0.35 : 0.5, e = [BUD[0] + cos(a) * q5, BUD[1] + sin(a) * q5, BUD[2]], L = inn ? 4.9 : 5.8, W = inn ? 0.80 : 1.02, O = [cos(a), sin(a), 0], S = [-sin(a), cos(a), 0]; tone(() => { use('petal', 200); surf((u, v) => { const q = 2 * u - 1, h = W * max(0.01, sin(PI * min(1, 0.10 + 0.90 * v))) ** 0.7, r = (inn ? 1.0 : 1.35) * sin(PI * min(1, 0.06 + 0.86 * v)) ** 0.75 - (inn ? 0.25 : 0.35) - 0.30 * q * q * h; return add(add([e[0], e[1], e[2] - L * v], O, r), S, q * h); }, 4, 8, null, O); }, (x, y, z) => inn ? 85 : mix(172, 200, ss(0.2, 5.0, e[2] - z))); use('gold', 230); tube((v) => { const r = (inn ? 1.0 : 1.35) * sin(PI * min(1, 0.06 + 0.86 * v)) ** 0.75 - (inn ? 0.25 : 0.35) + 0.02; return add([e[0], e[1], e[2] - L * v], O, r); }, (t) => 0.05 * (1 - 0.7 * t), 3, 5); }));
  });
  // ───── 飘带：扁扁的一条皮，沿着绳子长；两边镶金、颜色慢慢变 ─────
  const rib = (r, N) => { const L = [], w = (j) => { const t = j / (r.n - 0.1); return r.W * ((1 - t) ** 1.6 * 0.65 + 0.42 + 0.34 * ss(0.45, 0.85, t)) * max(0.02, 1 - t ** 4) ** 0.9; }, at = (j) => add(r.at, r.dir, j * r.seg); for (let i = 0; i < r.n; i++) { L.push({ b: i ? [N(i - 1), N(i), 0.5] : N(0), p: at(i), r: [w(i), 0.09] }); const e = i === r.n - 1; L.push({ b: N(i), p: at(i + (e ? 0.9 : 0.5)), r: e ? 0.03 : [w(i + 0.5), 0.09] }); } return [L, { m: 8, n: 2, up: r.up, cap: [0, 0], tone: (t, a) => (abs(sin(a * TAU)) > 0.93 ? 204 : 17 * mix(r.c[0], r.c[1], ss(0.05, 0.95, t))) }]; };
  lit(3, () => { use('petal', 128); for (const r of RB) k.flesh2(...rib(r, (i) => r.q + '左' + i)); k.flesh(...rib(MID, (i) => MID.q + i)); });
}

// 会动的：长羽平常微微呼吸、出招时像开屏；尾花半开；飘带扬起
let mane = 0, bud = 0, lift = 0;
export function tick({ t, dt, turn, bone, rope, uSkin, lit, fx }) {
  jaw(turn, bone);   // 吼的时候大颚往左右打开
  const up = (a, h) => a + (h - a) * min(1, dt * (h > a ? 9 : 1.2)); mane = up(mane, FX.mane); bud = up(bud, FX.bud); lift = up(lift, FX.ribbon);
  uSkin.x = 1.3; uSkin.y = 1.20 + 0.15 * sin(t * 0.9); uSkin.z = 0.18;
  for (let i = 0; i < NP * 2; i++) turn('花瓣' + i, (0.20 + 0.06 * sin(t * 0.8 + i) + 0.80 * bud) * (i >= NP ? 0.6 : 1));
  for (let i = 0; i < NC; i++) turn('羽' + i, 0.05 * sin(t * 1.1 + i * 0.5) - 0.12 + 0.42 * mane);
  lit.set(max(FX.horn, 0.12), 0.16 + 0.42 * FX.spot, max(FX.mane, 0.10), 0.35 * max(FX.ribbon, FX.bud)); fx.x = FX.wing; fx.y = min(1, FX.wing * 5);
  for (const r of ROPES) rope(r.name).lift = 0.10 + 0.9 * lift;
}
