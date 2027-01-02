// king_f.js — F「月光蛾王」正式版（2026-12-27）：月白玉绿的龙，头上一弯月牙大角（e_horn.js），三层整齐毛领，长翅膀上四扇圆窗眼纹，后翅四条长飘带
//   颜色只有三种：月白（暖）、玉绿（暗面是淡玉青）、一点金；眼纹里的星空是深蓝
//   出招用的接口：import * as mod 来自 './king_f.js';  全部是 0～1，招式把数字推上去就好，放手让它回 0
//     mod.FX.wing   翅膀从根到尖一格一格亮（0.5＝亮到一半）
//     mod.FX.spot   四个眼纹亮几成
//     mod.FX.horn   角和白花亮几成
//     mod.FX.mane   毛领炸开几成（三层一层接一层翻起来）
//     mod.FX.ribbon 飘带扬起几成
//     mod.FX.bud    尾端月光花张开几成
//   不推也会自己动：毛领呼吸、飘带飘、月光花半开；甩尾巴、挥前爪很快的时候，花和毛领会自己跟着张开一点
//   里面用「单位」写（1 单位＝S 米，跟骨架一样），最后一次放大；每个点自己有颜色（TINTS 第几号），中间会渐变
export const FX = { wing: 0, spot: 0, horn: 0, mane: 0, ribbon: 0, bud: 0 };
import { face as face3, JAW, jaw } from './face3.js';
import { horns } from './e_horn.js';
export const NAME = '月光蛾王';
export const LIGHT = [0.46, 0.24];   // 背光、补光（月白的身体要从暗房间里跳出来）
export const WLEN = 44.4;   // 前翅几米（从根亮到尖用）
export const PANE = 0.5;   // 翅膀格子放大一倍
export const PANES = ['#EEF7E2', '#8FDCB0', '#5CC796', '#9BE3C0', '#F1F6DC'];
export const HUES = ['#2C6BE8', '#1E3FB8', '#5FA8FF', '#FFE9A8'];
//   0 墨蓝、1 夜青、2 深玉、3 玉绿、4 淡玉青（暗面）、5 暖月白、6 奶金、7 亮金、8 暗金、9 古铜 ｜ 眼睛用：10 深青、11 翡翠、12 亮翠、13 淡玉、14 淡金、15 奶白
export const TINTS = ['#0A1C5E', '#6FA0EA', '#2C6A56', '#74C49A', '#B4DCCB', '#FFF7E6', '#F6DFA6', '#FFB52E', '#C8A24A', '#6A5220', '#04282E', '#0C6E4C', '#35B07A', '#C2F0D4', '#F7C044', '#FFF0B4'];
const S = 3, { PI, sin, cos, abs, max, min, hypot, atan2, floor, sign } = Math, TAU = PI * 2, H9 = PI / 2, mix = (a, b, t) => a + (b - a) * t, sm = (t) => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); }, hash = (i) => { const q = sin(i * 127.1 + 11.7) * 43758.5453; return q - floor(q); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), len = (a) => hypot(...a), un = (a) => { const l = len(a) || 1; return a.map((q) => q / l); }, X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mid = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), mm = (p) => p.map((v) => v * S), flip = (p) => [-p[0], p[1], p[2]];
const lerpL = (L, t) => { const q = min(0.99999, max(0, t)) * (L.length - 1), i = floor(q), e = q - i; return Array.isArray(L[0]) ? mid(L[i], L[i + 1], e) : mix(L[i], L[i + 1], e); };
const curve = (L) => (t) => { const n = L.length - 1, q = min(0.99999, max(0, t)) * n, i = floor(q), e = q - i, a = L[max(0, i - 1)], b = L[i], c = L[i + 1], d = L[min(n, i + 2)]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * e + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * e * e + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * e * e * e)); };   // 平顺穿过每一点的线
// ───────── 几个中心点（单位）─────────
const HQ = 1.75, H0 = [0, 2.20, 2.02], BZ = -14.55, NB = 7, NF = 4, TZ = (i) => -1.10 - i * 0.68, TR = (i) => 0.29 * (1 - i / 21) ** 0.9 + 0.05;
const KN = [[[0.50, 2.48, 0.92], [2.70, 4.05, 1.75], [3.30, 0.60, 3.05], [3.50, 0, 3.70]], [[0.48, 2.14, 0.10], [2.05, 3.02, 0.25], [2.48, 0.42, 0.05], [2.66, 0, 0.32]], [[0.44, 2.12, -0.62], [1.78, 2.92, -1.45], [2.16, 0.42, -2.30], [2.38, 0, -2.30]]], nrm = (L) => un(X3(sub(L[1], L[0]), sub(L[2], L[1])));
const COL = [[1.02, 2.62, 0.52, '脖2'], [0.84, 2.52, 0.57, '脖1'], [0.68, 2.44, 0.64, '脖0']], NS = 8;   // 毛领三层：在哪（z、y）、那里脖子多粗、跟哪节脖子（真正的位置 build 会照骨头再对一次）
// 四条飘带：挂在后翅第 6 段、第 8 段的边上（翅膀自己的座标，单位）；n 节、一节 seg 米
const RB = [{ q: '帶甲', w: 6, at: [5.45, 3.30, -0.02], dir: un([1, 0.42, 0.30]), n: 7, seg: 3.7, W: 0.78 }, { q: '帶乙', w: 8, at: [7.15, 2.86, -0.02], dir: un([1, 0.20, 0.20]), n: 6, seg: 3.2, W: 0.56 }];
export const ROPES = RB.flatMap((r) => [1, -1].map((s) => ({ name: r.q + (s > 0 ? '左' : '右'), on: '翅1' + (s > 0 ? '左' : '右') + r.w, at: mm([r.at[0] * s, r.at[1], r.at[2]]), dir: [r.dir[0] * s, r.dir[1], r.dir[2]], n: r.n, seg: r.seg, stiff: 1.1, grav: 5, wind: 0.9 })));
export const EXTRA = [
  ...COL.flatMap(([z, y, r, on], l) => Array.from({ length: NS }, (_, i) => { const a = (i + 0.5) / NS * TAU, o = [sin(a), -cos(a), 0]; return { name: '領' + l + '-' + i, on, at: mm([o[0] * r, y + o[1] * r, z]), ax: X3([0, 0, -1], o), w: 0 }; })),
  ...Array.from({ length: NB }, (_, i) => { const a = i / NB * TAU; return { name: '尾羽' + i, on: '尾19', at: mm([cos(a) * 0.10, 2.32 + sin(a) * 0.10, BZ + 0.5]), ax: [-sin(a), cos(a), 0], w: 0 }; }),
  ...Array.from({ length: NF }, (_, i) => ({ name: '螢' + i, on: '身', at: mm([0, 3.4, 0.4]), ax: un([0.5 * sin(i * 2.1), 1, 0.5 * cos(i * 1.3)]), w: (i % 2 ? -1 : 1) * (0.22 + 0.05 * (i % 4)), bob: 0.9, bw: 0.7 + 0.1 * i, ph: i * 0.9 })),
  ...JAW,   // 嘴的假骨头（face3.js 给的）；一定放最后，前面的号码有人在用
];
export function build(k) {
  const { M } = k; if (abs(k.S - S) > 1e-6) throw new Error('放大倍数变了：' + k.S); const { use } = M; let sg = 1;
  // ───────── 摆东西：在自己的小座标里做，再转、放大、挪过去 ─────────
  const xf = (f, fn) => { const a = M.P.length, { X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], O = [0, 0, 0], q = 1 } = f; fn(); for (let i = a; i < M.P.length; i += 3) { const x = M.P[i] * sg * q, y = M.P[i + 1] * q, z = M.P[i + 2] * q, u = M.N[i] * sg, v = M.N[i + 1], w = M.N[i + 2]; for (let j = 0; j < 3; j++) { const m = j ? 1 : sg; M.P[i + j] = (O[j] + X[j] * x + Y[j] * y + Z[j] * z) * m; M.N[i + j] = (X[j] * u + Y[j] * v + Z[j] * w) * m; } } };
  const big = (fn) => { const u = M.U.length; xf({ q: S }, fn); for (let i = u; i < M.U.length; i++) M.U[i] *= S; }, on = (n, fn) => k.on(n, () => big(fn)), pair = (n, fn) => k.both2('左' + n, '右' + n, (s) => { sg = s; big(() => fn(s)); sg = 1; }), wing = (hd, i, fn) => k.wing(hd, i, (s) => { sg = s; big(() => fn(s)); sg = 1; });
  const fz = (O, Z, up = [0, 1, 0], q = 1) => { Z = un(Z); let X = X3(up, Z); if (len(X) < 1e-3) X = [1, 0, 0]; X = un(X); return { X, Y: X3(Z, X), Z, O, q }; }, fy = (O, Y, Zh) => { Y = un(Y); const X = un(X3(Y, Zh)); return { X, Y, Z: X3(X, Y), O }; };   // fz：正面朝 Z；fy：长的方向朝 Y、面大概朝 Zh
  const hs = (fn) => xf({ q: HQ, O: [0, H0[1] * (1 - HQ) + 0.05, H0[2] * (1 - HQ) + 0.12] }, fn), onH = (n, fn) => on(n, () => hs(fn)), pairH = (n, fn) => pair(n, () => hs(fn));
  // ───────── 会长的东西：每个点自己有颜色 ─────────
  // 一张弯的面：f(u,v)、几格、颜色 tone(u,v)（几号颜色；写料子名字＝用那种料子）
  const sheet = (f, nu, nv, tone, o = {}) => {
    const e = 2e-3, p = [], n = [], uv = [], ix = [], G = []; let lu = 0, lv = 0; for (let i = 0; i < nu; i++) lu += len(sub(f((i + 1) / nu, 0.5), f(i / nu, 0.5))); for (let j = 0; j < nv; j++) lv += len(sub(f(0.5, (j + 1) / nv), f(0.5, j / nv)));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, u1 = o.wrap ? u : min(1 - e, max(e, u)), v1 = min(1 - 3 * e, max(3 * e, v)), N = un(X3(sub(f(u1 + e, v1), f(u1 - e, v1)), sub(f(u1, v1 + e), f(u1, v1 - e)))), m = o.flip ? -1 : 1; p.push(...f(u, v)); n.push(...N.map((q) => q * m)); uv.push((u - 0.5) * lu, v * lv); G.push(typeof tone === 'function' ? tone(u, v) : 0); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, a = [q, q + 1, q + nu + 2, q + nu + 1], T = (x, y, z) => { const A = p.slice(x * 3, x * 3 + 3), B = p.slice(y * 3, y * 3 + 3), C = p.slice(z * 3, z * 3 + 3); if (len(X3(sub(B, A), sub(C, A))) > 1e-9) ix.push(...(o.flip ? [x, z, y] : [x, y, z])); }; T(a[0], a[1], a[2]); T(a[0], a[2], a[3]); }
    if (typeof tone === 'function') use(o.m || (o.wrap ? 'skin' : 'petal'), 0); else use(tone, o.t ?? 128); const b = M.P.length / 3; M.raw(p, n, uv, ix); if (typeof tone === 'function') G.forEach((g, i) => { M.K[(b + i) * 2 + 1] = max(0, min(255, g * 17)); }); };
  // 藤、茎、角：沿着一条线，粗细会变；tone(沿线 0～1, 绕圈 0～1)
  const vine = (f, r, n, m, tone, o = {}) => { let up = o.up || [0.31, 0.9, 0.29]; const R = typeof r === 'function' ? r : () => r, tn = typeof tone === 'function' ? (u, v) => tone(v, u) : tone; sheet((u, v) => { const e = 0.004, t = un(sub(f(min(1, v + e)), f(max(0, v - e)))), p = un(X3(t, up)), q = X3(t, p), g = u * TAU, w = R(v); return add(add(f(v), p, cos(g) * w), q, sin(g) * w * (o.flat || 1)); }, m, n, tn, { wrap: true, ...o }); };
  const blob = (c, r, n, tone, o = {}) => sheet((u, v) => { const a = u * TAU, b = (v - 0.5) * PI, R = Array.isArray(r) ? r : [r, r, r]; return [c[0] + cos(a) * cos(b) * R[0], c[1] - sin(a) * cos(b) * R[1], c[2] - sin(b) * R[2]]; }, n, max(4, n >> 1), tone, { wrap: true, ...o });
  // 花瓣、叶片：长的方向 +y、正面 +z；W(s)＝半宽、B(s)＝往前弯多少、cup＝两边往上翘多少
  const petal = (L, W, B, cup, nu, nv, tone, o = {}) => sheet((u, v) => { const w = u * 2 - 1, s = v, h = W(s); return [w * h + (o.sway || 0) * s * s, L * s, B(s) + cup * w * w * (h / (o.w0 || 0.5)) + (o.rip || 0) * sin(s * 13 + w * 2.2 + (o.ph || 0)) * w * w * s]; }, nu, nv, tone, o);
  const lance = (w, p = 0.75, q = 1) => (s) => w * max(0, sin(PI * min(1, s) ** p)) ** q;   // 两头尖、中间胖
  // 平顺的皮肤：[[骨头, [x,y,z], 半径], …]，用单位写；o.tone 给几号颜色；fn(F, s)＝再在上面长东西
  const pth = (L) => L.map(([b, p, r]) => ({ b, p: mm(p), r: Array.isArray(r) ? r.map((q) => q * S) : r * S })), topt = (o) => ({ ...o, tone: (t, a) => o.tone(t, a) * 17 });
  const skin1 = (L, o) => { use(o.mat || 'skin', 0); return k.flesh(pth(L), topt(o)); }, skin2 = (L, o, fn) => { use(o.mat || 'skin', 0); k.flesh2(pth(L), topt(o), fn && ((F, s) => { sg = s; fn(F, s); sg = 1; })); };
  const grow = (F, t, a, fn) => k.stick(F, t, a, (q) => big(() => fn({ p: q.p.map((v) => v / S), n: q.n, d: q.d, x: q.x })));   // 在皮肤上长叶子
  const tb = (z) => { if (z > 2.2) return '頭'; if (z > 1.75) return ['頸', '頭', (z - 1.75) / 0.45]; if (z > 1.40) return '頸'; if (z > 0.90) return ['身', '頸', (z - 0.90) / 0.50]; if (z > -0.93) return '身'; const q = (-1.10 - z) / 0.68, i = min(19, floor(q)), f = q - i, N = (j) => (j < 0 ? '背4' : '尾' + min(19, j)); if (f < 0.25) return [N(i - 1), N(i), 0.5 + f * 2]; if (f > 0.75 && i < 19) return [N(i), N(i + 1), (f - 0.75) * 2]; return N(i); };   // 从头到尾巴，z 在哪就跟哪根骨头
  // 三裂的叶子
  const leaf3 = (O, d, up, z, g = 0) => xf(fy(O, d, up), () => { vine((t) => [0, 0.25 * z * t, 0.02 * z], 0.018 * z, 1, 3, () => 11); for (const [a, l] of [[0, 1], [0.95, 0.74], [-0.95, 0.74]]) xf({ O: [0, 0.22 * z, 0.02 * z], X: [cos(a), -sin(a), 0], Y: [sin(a), cos(a), 0] }, () => petal(l * z, lance(0.23 * z * (a ? 0.9 : 1), 0.72), (s) => 0.10 * z * sin(s * 2.6) - 0.16 * z * s * s, 0.10 * z, 2, 4, (u, v) => 11.2 - 0.6 * v - 0.5 * (1 - abs(u * 2 - 1)) + 0.5 * g, { w0: 0.23 * z })); });
  // 卷须：先直直伸出去，再越卷越小
  const curl = (O, d, up, L, R, turns, w = 0.022, tone = (t) => 11.6 - 1.4 * t) => xf(fy(O, d, up), () => vine((t) => { if (t < 0.45) { const s = t / 0.45; return [0, L * s, 0.10 * L * sin(s * PI)]; } const s = (t - 0.45) / 0.55, a = s * turns * TAU, r = R * (1 - 0.82 * s); return [R - r * cos(a) - (R - r) * 0.3, L + r * sin(a), 0.05 * s]; }, (t) => w * (1 - 0.7 * t), 5 + turns * 7 | 0, 3, tone));
  const hull = (L, n, nv, p, tone, o = {}) => { const at = (v) => { const t = min(0.99999, v) * (L.length - 1), i = floor(t), e = t - i, a = L[max(0, i - 1)], b = L[i], c = L[i + 1], d = L[min(L.length - 1, i + 2)]; return b.map((_, j) => { const q = 0.5 * (2 * b[j] + (c[j] - a[j]) * e + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * e * e + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * e * e * e); return j && j < 4 ? max(0.004, q) : q; }); }, pw = (x) => sign(x) * abs(x) ** p; sheet((u, v) => { const q = at(v), a = u * TAU - H9, c = cos(a), d = sin(a), b = o.bump ? o.bump(a, v) : 0; return [pw(c) * q[1] * (1 + b), q[4] + pw(d) * (d > 0 ? q[2] : q[3]) * (1 + b), q[0]]; }, n, nv, tone, { wrap: true, ...o }); return at; };
  const lit = k.lit ? (i, fn) => k.lit(i, fn) : (i, fn) => fn();   // 可以单独亮的零件：0 角和白花、1 眼纹、2 毛领、3 飘带和月光花（架子没有这个本事时就照常砌）
  // 一撮毛：从 O 往 d 长出去、往 up 的反方向垂；z＝多长、w＝多宽
  const tuft = (O, d, up, z, w, t0, t1, o = {}) => xf(fy(O, d, up), () => petal(z, lance(w, o.p || 0.62), (s) => (o.b || 0.10) * z * sin(s * 3) - (o.c ?? 0.30) * z * s * s, o.cup ?? 0.04, 2, o.nv || 4, (u, v) => mix(t0, t1, v ** (o.e || 1)) - 0.25 * abs(u * 2 - 1), { w0: w, sway: (o.s || 0) * z }));
  const flower5 = (O, d, up, z, n = 5) => xf(fz(O, d, up), () => { for (let q = 0; q < n; q++) { const a = q / n * TAU; xf({ X: [sin(a), -cos(a), 0], Y: [cos(a), sin(a), 0], O: [0, 0, 0] }, () => petal(z, lance(z * 0.30, 0.72), (s) => 0.35 * z * sin(s * 2.8), 0.02, 2, 3, (u, v) => 4.2 + 0.8 * min(1, v * 2), { w0: z * 0.3 })); } blob([0, 0, 0.04 * z], z * 0.16, 6, () => 6.6); });
  const shroom = (O, d, z, c) => xf(fy(O, d, [0.2, 0.3, 1]), () => { vine((t) => [0.10 * z * sin(t * 2), z * t, 0], (t) => z * (0.12 - 0.04 * t), 4, 6, () => 5); sheet((u, v) => { const a = -u * TAU, r = z * 0.52 * sin(min(1, v * 1.12) * H9) ** 0.8, y = z * (1.32 - 0.42 * v ** 2.2); return [0.09 * z + cos(a) * r, y, sin(a) * r]; }, 12, 6, (u, v) => c - 0.8 * v, { wrap: true, m: 'shell' }); sheet((u, v) => { const a = u * TAU, r = z * mix(0.50, 0.10, v); return [0.09 * z + cos(a) * r, z * mix(0.93, 1.02, v), sin(a) * r]; }, 12, 2, (u, v) => 5.6 - 0.4 * v, { wrap: true, m: 'petal' }); });
  const fern = (O, d, up, L) => xf(fy(O, d, up), () => { const c = (t) => [0, L * (t - 0.12 * t * t), L * (0.30 * sin(t * 2.2) - 0.55 * t * t * t)]; vine(c, (t) => 0.022 * (1 - 0.8 * t), 6, 3, () => 13.4); for (let i = 1; i < 12; i++) for (const s of [-1, 1]) { const t = i / 12, p = c(t), l = 0.30 * L * sin(PI * (0.12 + 0.85 * t)) ** 0.9; xf({ O: p, X: [0.35, -0.94 * s, 0], Y: [0.94 * s, 0.35, 0], Z: [0, 0, 1] }, () => petal(l, lance(0.055 * L, 0.6), (e) => -0.12 * l * e * e, 0, 1, 2, (u, v) => 13.4 + 0.9 * v, { w0: 0.05 })); } });

  // ═════════ 身体＋尾巴：一条到底的软皮肤，月白 → 浅玉，一节一节白毛圈 ═════════
  const HP = k.HEAD, NK = [0.62, 0.55, 0.50, 0.465, 0.44, 0.425], SP = [[(5.9 + HP[2]) / S, (9.5 + HP[1]) / S, 0.38, 0.40, '頭'], [(4.7 + HP[2]) / S, (9.0 + HP[1]) / S, 0.41, 0.43, '頭'], ...[5, 4, 3, 2, 1, 0].map((i) => { const p = k.at('脖' + i); return [p[2] / S, p[1] / S, NK[i], NK[i] * 0.97, '脖' + i]; }), [0.50, 2.38, 0.70, 0.63, '背0'], [0.18, 2.37, 0.66, 0.60, '背1'], [-0.14, 2.36, 0.50, 0.46, '背2'], [-0.48, 2.35, 0.35, 0.34, '背3'], [-0.84, 2.33, 0.29, 0.30, '背4']], z9 = TZ(19) - 0.62;
  for (let i = 0; i < 20; i++) { const z = -1.44 - i * 0.68; if (z > z9 + 0.1) { SP.push([z + 0.34, 2.32, TR(i), TR(i)], [z, 2.32, TR(i + 0.5), TR(i + 0.5)]); } } SP.push([z9, 2.32, 0.10, 0.10]);
  const AL = [0]; for (let i = 1; i < SP.length; i++) AL.push(AL[i - 1] + hypot(SP[i][0] - SP[i - 1][0], SP[i][1] - SP[i - 1][1])); const AE = AL[AL.length - 1], tz = (z) => { let i = 0; while (i < SP.length - 2 && SP[i + 1][0] > z) i++; return (AL[i] + (AL[i + 1] - AL[i]) * (z - SP[i][0]) / (SP[i + 1][0] - SP[i][0])) / AE; }, zOf = (t) => { const d = t * AE; let i = 0; while (i < SP.length - 2 && AL[i + 1] < d) i++; return mix(SP[i][0], SP[i + 1][0], (d - AL[i]) / (AL[i + 1] - AL[i])); };
  // 月白的身体：背上一道淡玉绿慢慢晕开，胸口两侧有肌肉的起伏，尾巴一节一节很淡的环
  const BF = skin1(SP.map(([z, y, a, b, n]) => [n || tb(z), [0, y, z], [a, b]]), { mat: 'shell', m: 18, n: 2, cap: [0, 1], shape: (t, a) => { const z = zOf(t); return 1 + 0.06 * sm((z + 0.7) * 2) * cos((a - 0.5) * TAU * 3) * sm((1.3 - z) * 3) + (z < -1.1 ? 0.05 * cos((-1.10 - z) / 0.68 * TAU) : 0); }, tone: (t, a) => { const b = 1 - abs(a - 0.5) * 2, z = zOf(t); return 5 - 1.5 * sm((b - 0.62) / 0.38) - (z < -1.1 ? 0.35 * (0.5 + 0.5 * cos((-1.10 - z) / 0.68 * TAU)) : 0) - 0.5 * sm((-z - 8) / 6); } });

  // ═════════ 毛领：三层，由短到长、整整齐齐往后顺，像披风的领子 ═════════
  COL.forEach((c, l) => { const p = k.at(c[3]); c[0] = p[2] / S; c[1] = p[1] / S; for (let i = 0; i < NS; i++) { const e = EXTRA[l * NS + i], a = (i + 0.5) / NS * TAU; e.at = mm([sin(a) * c[2], c[1] - cos(a) * c[2], c[0]]); } });
  [[24, 1.55, 0.175, 0.62], [32, 2.45, 0.200, 0.50], [32, 3.25, 0.236, 0.42]].forEach(([n, L, w, bk], l) => { for (let g = 0; g < NS; g++) on('領' + l + '-' + g, () => lit(2, () => { for (let c = 0; c < n / NS; c++) { const j = g * n / NS + c, a = (j + 0.5) / n, dn = max(0, cos(a * TAU)), tp = max(0, -cos(a * TAU)), q0 = BF.at(tz(COL[l][0]), a), q = { ...q0, p: q0.p.map((v) => v / S) }; const O = add(q.p, q.n, -0.07), d = add([q.n[0], q.n[1], q.n[2] * (1 - 0.7 * tp)], [0, 0, -1], bk * (1 - 0.80 * tp) + 0.5 * dn); k.sway((x, y, zz) => 0.10 * min(1, len(sub([abs(x) / S, y / S, zz / S], [abs(O[0]), O[1], O[2]])) / L), () => tuft(O, d, q.n, L * (1 - 0.48 * dn) * (1 + 0.10 * tp) * (1 - 0.45 * Math.exp(-(((a - 0.5) / 0.075) ** 2))), w, 5, 3.9, { c: 0.10 * (1 - tp), b: 0.12, e: 2.4, nv: 6, p: 0.55, cup: -0.05 })); } })); });
  // 肩膀到背上：一层贴着的短毛
  for (let r = 0; r < 4; r++) for (let j = 0; j < 11; j++) grow(BF, tz(0.62 - r * 0.22), 0.5 + (j - 5 + 0.5 * (r % 2)) * 0.062, (q) => tuft(add(q.p, q.n, -0.04), add(q.d, q.n, 0.22), q.n, 0.62, 0.105, 5, 4.4, { nv: 3, c: 0.15 }));

  for (let i = 0; i < 17; i++) for (const e of [-1, 0, 1]) grow(BF, tz(TZ(i) - 0.05), 0.5 + e * 0.17, (q) => tuft(add(q.p, q.n, -0.03), add(q.d, q.n, e ? 0.38 : 0.62), q.n, (e ? 0.85 : 1.10) * (1 - i / 26), 0.17 * (1 - i / 30), 5, e ? 3.7 : 4.0, { nv: 5, c: 0.06, e: 1.8 }));

  // ═════════ 头：3 號脸「蜻蜓王」（face3.js）＋月牙大角（e_horn.js）；头比以前搬了多少就整组跟着搬 ═════════
  k.shift(k.HEAD, () => { face3(k); lit(0, () => horns(k, { slots: [5, 6, 5], arch: [0.45, 0.9], cell: 2 })); });

  // ═════════ 前爪：月白的长腿，小腿一排弯弯的长刺 ═════════
  const wood = (t, g) => 5 - 0.9 * (0.5 + 0.5 * cos(g * TAU * 2)) * (1 - t);
  { const [a, b, c] = KN[0], d = un(sub(c, b)), PM = [0, 1, 2].map((q) => [1, 2, 3].reduce((v, i) => v + k.at('左指' + i + '根')[q] / S / 3, 0)); skin2([['背0', add(a, [-0.50, -0.10, -0.10]), 0.38], [['背0', '左00甲', 0.6], add(a, [0.05, 0.05, 0.02]), 0.42], ['左00甲', add(mid(a, b, 0.28), [0, 0.12, 0]), [0.38, 0.40]], [['左00甲', '左00乙', 0.5], add(mid(a, b, 0.50), [0, 0.11, 0]), 0.31], ['左00乙', add(mid(a, b, 0.74), [0, 0.07, 0]), 0.235], [['左00乙', '左01甲', 0.5], b, 0.225], ['左01甲', mid(b, c, 0.22), [0.32, 0.27]], [['左01甲', '左01乙', 0.5], mid(b, c, 0.50), [0.245, 0.205]], ['左01乙', mid(b, c, 0.80), 0.155], [['左01乙', '左02', 0.5], add(c, d, -0.05), 0.17], ['左02', add(c, [0.04, -0.12, 0.12]), [0.19, 0.15]], ['左02', PM, [0.21, 0.13]]], { mat: 'shell', m: 12, n: 3, cap: [0, 1], shape: (t, a) => 1 + 0.05 * sin(a * TAU * 3 + t * 5), tone: wood }, (F) => {
    for (let r = 0; r < 3; r++) for (let j = 0; j < 7; j++) grow(F, 0.16 + r * 0.055, 0.5 + (j - 3 + 0.5 * (r % 2)) * 0.10, (q) => tuft(add(q.p, q.n, -0.04), add(q.d, q.n, 0.28), q.n, 0.80 - 0.08 * r, 0.12, 5, 4.2, { nv: 4, c: 0.12, e: 2 })); }); }   // 肩膀上三排整齐的羽毛，跟毛领连成一片
  for (const half of [0, 1]) pair(half ? '01乙' : '01甲', () => { const [, b, c] = KN[0], HL = len(sub(c, b)) / 2; xf(fy(b, sub(c, b), nrm(KN[0])), () => {
    if (!half) vine((t) => [0.05 + 0.50 * t * t, 0.10 - 1.35 * t, 0], (t) => 0.21 * (1 - t) ** 0.7 + 0.008, 9, 8, (t) => t < 0.55 ? 5 : 5 + 2 * (t - 0.55) / 0.45, { m: 'shell' });
    for (let i = 0; i < 6; i++) { const y = 0.45 + i * 0.44, l = 0.78 - 0.085 * i; if ((y > HL) !== !!half) continue; vine((t) => [0.12 + l * (t - 0.12 * t * t), y + 0.70 * l * t * t, 0], (t) => 0.115 * (1 - t) ** 0.7 * (1 - i * 0.06) + 0.005, 7, 7, (t) => t < 0.45 ? 5 : 5 + 2 * (t - 0.45) / 0.55, { m: 'shell', flat: 0.55 }); } }); });
  // 手指：根、中、尖三节，一整条皮，弯起来没有接缝
  [1.10, 1.55, 1.72, 1.35, 0.85].forEach((L, i) => { const N = '左指' + i, r0 = k.at(N + '根').map((v) => v / S), m0 = k.at(N + '中').map((v) => v / S), h = un([m0[0] - r0[0], 0, m0[2] - r0[2]]), at = (t) => [m0[0] + h[0] * L * t, mix(m0[1], 0.02, t ** 1.6) + 0.34 * sin(t * PI) * (1 - 0.4 * t), m0[2] + h[2] * L * t], r = (t) => 0.125 * (1 - t) ** 0.6 + 0.006;
    skin2([['左02', add(r0, h, -0.10), 0.10], [N + '根', r0, 0.125], [N + '根', mid(r0, m0, 0.5), 0.118], [[N + '根', N + '中', 0.5], m0, 0.130], [N + '中', at(0.22), r(0.18)], [[N + '中', N + '尖', 0.5], at(0.45), r(0.45)], [N + '尖', at(0.72), r(0.72)], [N + '尖', at(1), 0.008]], { mat: 'shell', m: 7, n: 2, cap: [0, 0], tone: (t) => (t < 0.60 ? 5 : 5 + 2 * (t - 0.60) / 0.40) }); });
  // ═════════ 中、后脚：细长，月白，脚尖一点金 ═════════
  for (const j of [1, 2]) { const [a, b, c, d] = KN[j], A = '左' + j; skin2([[j === 1 ? '背2' : '背3', add(a, [-0.35, 0, 0]), 0.22], [[j === 1 ? '背2' : '背3', A + '0甲', 0.6], a, 0.27], [A + '0甲', add(mid(a, b, 0.28), [0, 0.09, 0]), [0.27, 0.30]], [[A + '0甲', A + '0乙', 0.5], add(mid(a, b, 0.52), [0, 0.09, 0]), 0.24], [A + '0乙', add(mid(a, b, 0.78), [0, 0.05, 0]), 0.17], [[A + '0乙', A + '1甲', 0.5], b, 0.145], [A + '1甲', mid(b, c, 0.25), 0.165], [[A + '1甲', A + '1乙', 0.5], mid(b, c, 0.52), 0.125], [A + '1乙', mid(b, c, 0.78), 0.092], [[A + '1乙', A + '2', 0.5], c, 0.090], [A + '2', add(c, [0, -0.10, 0]), 0.07]], { mat: 'shell', m: 9, n: 3, cap: [0, 1], tone: wood }, null);
    pair(j + '2', () => { const a0 = atan2(d[2] - c[2], d[0] - c[0]); for (let i = -1; i <= 2; i++) { const g = a0 + (i === 2 ? PI : i * 0.7), L = i === 2 ? 0.42 : 0.78; vine((t) => [c[0] + cos(g) * L * t, c[1] * (1 - t) ** 0.7 + 0.18 * sin(t * PI), c[2] + sin(g) * L * t], (t) => 0.085 * (1 - t) ** 0.6 + 0.005, 6, 5, (t) => 5 + 2 * t, { m: 'shell' }); } }); }

  // ═════════ 尾端：一朵会开的月光花（长毛扇） ═════════
  on('尾19', () => { blob([0, 2.32, BZ - 0.02], [0.17, 0.17, 0.30], 12, () => 5, { m: 'petal' }); use('glow', 60); xf(fz([0, 2.32, BZ - 0.45], [0, 0, -1]), () => M.star(0, 0, 0, 0.22, 0.09, 8)); blob([0, 2.32, BZ - 0.42], 0.13, 8, 'glow', { t: 60 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; vine((t) => [cos(a) * (0.06 + 0.24 * t), 2.32 + sin(a) * (0.06 + 0.24 * t), BZ - 0.25 - 0.62 * t + 0.16 * t * t], (t) => 0.016, 4, 3, () => 6); blob([cos(a) * 0.30, 2.32 + sin(a) * 0.30, BZ - 0.71], 0.036, 5, 'glow', { t: 128 }); } });
  for (let i = 0; i < NB; i++) on('尾羽' + i, () => lit(3, () => { const a0 = i / NB * TAU; for (const [da, L, w, r, l9] of [[0, 1.42, 0.205, 0.10, 0], [0.45, 1.10, 0.165, 0.13, 1]]) { const a = a0 + da, o = [cos(a), sin(a), 0]; k.sway((x, y, z) => 0.18 * min(1, max(0, (BZ - z / S) / 2)), () => xf(fy([o[0] * r, 2.32 + o[1] * r, BZ + 0.5 - 0.06 * l9], add([0, 0, -1], o, 0.16 + 0.12 * l9), o), () => petal(L, lance(w, 0.80), (s) => 0.30 * sin(s * 2.0) - 0.05 * s, 0.10, 4, 8, (u, v) => mix(5, 3.2, sm(v * 1.3 - 0.2)) + 1.1 * sm((v - 0.8) * 5) - 0.4 * abs(u * 2 - 1), { w0: w, rip: 0.04, ph: i + l9 }))); } }));

  // ═════════ 翅膀：月蛾 ═════════
  for (const hd of [0, 1]) { const WL = k.wingX(hd, 9)[1] / S, XE = hd ? 11.2 : 14.8, fb = hd ? curve([[0, 0.35], [1.2, 1.8], [3.0, 3.3], [5.0, 3.8], [7.2, 3.3], [9.0, 2.2], [10.3, 1.05], [11.2, 0.10]]) : curve([[0, 0.30], [1.5, 1.8], [3.8, 3.0], [6.4, 3.4], [9.0, 3.0], [11.4, 2.0], [13.4, 0.65], [14.8, -0.95]]), fa = hd ? curve([[0, -0.15], [2.0, -0.60], [5.0, -0.90], [8.0, -0.65], [10.0, -0.20], [11.2, 0.10]]) : curve([[0, -0.15], [2.0, -0.65], [5.0, -1.05], [8.0, -1.30], [11.0, -1.50], [13.2, -1.40], [14.8, -0.95]]);
    const tab = (f, n = 200) => { const T = Array.from({ length: n + 1 }, (_, i) => f(i / n)); return (x) => { let i = 0; while (i < n - 1 && T[i + 1][0] < x) i++; const e = min(1, max(0, (x - T[i][0]) / max(1e-6, T[i + 1][0] - T[i][0]))); return mix(T[i][1], T[i + 1][1], e); }; }, A = tab(fa), B9 = tab(fb), B = (x) => B9(x) + 0.10 * sin(x * 3.1 + hd) * sin(PI * min(1, max(0, x) / XE)), X9 = XE;
    const P = (x, q, z = 0) => { const a = A(x), b = B(x); return [x, mix(a, b, q), 0.16 * sin(q * PI) - 0.22 * q * q + 0.06 * sin(x * 1.9 + q * 4) * q + z]; }, ex = hd ? 4.6 : 6.0, eq = hd ? 0.50 : 0.46, eb = floor(ex / WL * 10), ER = hd ? 0.78 : 0.95;
    for (let i = 0; i < k.NSEG; i++) wing(hd, i, () => { const tip = i === k.NSEG - 1, x0 = i / 10 * WL, x1 = tip ? X9 : (i + 1) / 10 * WL, X = (t) => mix(x0 - 0.02, x1 + (tip ? 0 : 0.02), t), nx = tip ? 10 : 2;
      // 中间彩玻璃一样的薄膜；外缘一圈花瓣质地：玉绿 → 月白 → 酒红细边
      sheet((u, v) => P(X(v), 0.04 + u * 0.80), 5, nx, 'pane', { t: 128, flip: true });
      sheet((u, v) => P(X(v), 0.84 + u * 0.16), 3, nx, (u) => u < 0.5 ? mix(3.2, 4.9, u * 2) : mix(4.9, 4.2, u * 2 - 1), { flip: true });
      vine((t) => P(X(t), 1), 0.032, max(3, nx), 4, () => 6.6, { m: 'shell' });
      vine((t) => P(X(t), 0.84), 0.020, max(2, nx), 3, () => 6.7, { m: 'shell' });
      // 前缘一条粗粗的酒红色，里面再压一条金
      vine((t) => P(X(t), 0.0), (t) => 0.17 * max(0.10, 1 - X(t) / X9) ** 0.7, max(3, nx), 7, (t, g) => 5.6 + 0.5 * sin(g * TAU), { m: 'shell' }); vine((t) => P(X(t), 0.05, 0.03), (t) => 0.030 * max(0.3, 1 - X(t) / X9), max(2, nx), 3, () => 6.8, { m: 'shell' });
      // 翅脉：从根部散开，软软弯到外缘
      for (const q of [0.30, 0.60]) vine((t) => { const x = X(t); return P(x, min(0.86, q * (0.45 + 0.55 * sm(x / (X9 * 0.5))) + 0.12 * q * (x / X9) ** 2)); }, (t) => 0.036 * max(0.2, 1 - 0.8 * X(t) / X9), max(2, nx), 3, () => 5.0);
      // 翅膀根部的白绒毛
      if (i < 3) for (let j = 0; j < 9; j++) for (const zs of [1, -1]) { const x = mix(x0, x1, hash(j * 3 + i)), p = P(x, 0.05 + 0.75 * hash(j * 7 + i * 5)); tuft([p[0], p[1], p[2] + 0.02 * zs], [0.8, 0.5, 0.25 * zs], [0, 0, zs], 0.80 - 0.12 * i, 0.12, 5, 4.4, { nv: 3 }); }
      // 眼纹：像教堂的圆窗——金边、酒红、深蓝星空、一弯月白
      if (i === eb) lit(1, () => { const c = P(ex, eq); for (const zs of [1, -1]) { const F = { O: [c[0], c[1], c[2] + 0.05 * zs], X: [zs, 0, 0], Y: [0, 1, 0], Z: [0, 0, zs] }, rg = (r0, r1, tone, z, o) => xf(F, () => sheet((u, v) => { const a = u * TAU, r = mix(r1, r0, v) * ER; return [cos(a) * r, -sin(a) * r * 1.12, z + 0.05 * sin(v * PI)]; }, 26, 2, tone, { wrap: true, ...o })); rg(1.0, 0.90, () => 4.9, 0.00, { m: 'petal' }); rg(0.90, 0.76, () => 6.8, 0.02, { m: 'shell' }); rg(0.76, 0.66, () => 2.0, 0.01, { m: 'shell' }); rg(0.66, 0.002, (u, v) => 0.75 * (1 - v) ** 2 * 0 + 0.28 * sm((0.25 - v) * 4), 0.01, { m: 'shell' }); xf(F, () => { sheet((u, v) => { const a = mix(0.5, PI - 0.1, v), w = 0.12 * sin(v * PI) + 0.005, r = (0.50 + (u - 0.5) * 2 * w) * ER; return [cos(a) * r, sin(a) * r * 1.12, 0.09]; }, 2, 12, () => 5, { m: 'petal' }); use('glow', 60); M.star(0, 0, 0.07, 0.20 * ER, 0.03, 8); for (let q = 0; q < 9; q++) { const a = q * 2.4 + 0.5, d = (0.24 + 0.034 * q) * ER; M.star(cos(a) * d, sin(a) * d * 1.12, 0.07, (0.030 + 0.030 * hash(q)) * ER, 0.012, 4); } }); } });
    }); }

  // ═════════ 后翅的长飘带：扁扁的一条皮，沿着绳子长，中间淡玉、两边一丝金，末端收尖 ═════════
  lit(3, () => { for (const r of RB) { const L = []; for (let i = 0; i < r.n; i++) { const at = (j) => add(r.at, r.dir, j * r.seg / S), w = (j) => { const t = j / (r.n - 0.1); return r.W * ((1 - t) ** 1.6 * 0.85 + 0.30 + 0.34 * sm((t - 0.45) * 2.6)) * max(0.02, 1 - t ** 4) ** 0.9 * (0.18 + 0.82 * sm(t * 4.5)); }, N = (j) => r.q + '左' + j; if (i) L.push([[N(i - 1), N(i), 0.5], at(i), [w(i), 0.030]]); else L.push([N(0), at(0), [w(0), 0.030]]); L.push([N(i), at(i + (i === r.n - 1 ? 0.9 : 0.5)), [i === r.n - 1 ? 0.012 : w(i + 0.5), i === r.n - 1 ? 0.012 : 0.030]]); }
    skin2(L, { mat: 'petal', m: 12, n: 2, up: [0, 0.35, 0.94], cap: [0, 0], tone: (t, a) => { const e = abs(sin(a * TAU)); return e > 0.93 ? 6.5 : mix(3.9, 5, sm(t * 1.3)) - 0.5 * (1 - e) + 0.25 * e; } }); } });

  // ═════════ 绕着飞的光点 ═════════
  for (let i = 0; i < NF; i++) on('螢' + i, () => { const a = i * 2.4, r = 3.2 + 1.9 * hash(i * 3), p = [cos(a) * r, 2.6 + 3.2 * hash(i * 5 + 1), 0.4 + sin(a) * r]; blob(p, 0.055 + 0.03 * hash(i), 6, 'glow', { t: i % 3 ? 60 : 128 }); for (let q = 1; q < 4; q++) blob(add(p, [sin(a) * 0.16 * q, -0.05 * q, -cos(a) * 0.16 * q]), 0.030 - 0.006 * q, 4, 'glow', { t: i % 3 ? 60 : 128 }); });

  // ═════════ 明暗：肚子、脖子底下、关节是淡玉青，朝上的地方是暖月白（不会像一整块白石膏）═════════
  const JT = ['頸', '下巴', ...['左', '右'].flatMap((s) => [0, 1, 2].flatMap((j) => [0, 1, 2].map((q) => s + j + q)))].map((n) => k.at(n)); for (let v = 0; v < M.P.length / 3; v++) { const kd = M.K[v * 2], t = M.K[v * 2 + 1]; if ((kd !== k.KIND.skin && kd !== k.KIND.shell) || t < 62 || t > 88) continue; const p = [M.P[v * 3], M.P[v * 3 + 1], M.P[v * 3 + 2]], ny = M.N[v * 3 + 1]; let g = 9; for (const q of JT) g = min(g, len(sub(p, q))); M.K[v * 2 + 1] = max(53, t - 17 * (1.05 * sm((0.30 - ny) / 1.1) + 0.55 * sm(1 - g / 1.6))); }
}

// 会动的：尾端的月光花平常半开，甩尾巴、挥前爪时整朵张开；光点跟着加快
 let open = 0, bud = 0, lift = 0; const last = {}, fast = (B, n, dt, lo, hi) => { const e = B(n).matrixWorld.elements, b = B('身').matrixWorld.elements, p = [e[12] - b[12], e[13] - b[13], e[14] - b[14]], q = last[n]; last[n] = p; return q && dt > 1e-4 ? sm((hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / dt - lo) / (hi - lo)) : 0; };
export function tick({ t, dt, spin, turn, rope, uSkin, bone, lit, fx }) {
  jaw(turn, bone);   // 嘴跟着下巴骨头张开
  const go = turn, up = (a, h) => a + (h - a) * min(1, dt * (h > a ? 9 : 0.9)), w = 0, vt = fast(bone, '尾19', dt, 9, 30), vp = max(fast(bone, '左02', dt, 9, 30), fast(bone, '右02', dt, 9, 30));
  bud = up(bud, max(w, FX.bud, vt * 0.8)); open = up(open, max(w, FX.mane, vt * 0.5, vp * 0.6));
  for (let i = 0; i < NB; i++) go('尾羽' + i, -(0.02 + 0.05 * sin(t * 1.1 + i) + 1.05 * bud)); for (let i = 0; i < NF; i++) spin('螢' + i, (i % 2 ? -1 : 1) * (0.22 + 0.05 * (i % 4)) * (1 + 6 * open));
  for (let l = 0; l < 3; l++) for (let i = 0; i < NS; i++) go('領' + l + '-' + i, 0.035 * sin(t * 1.3 - l * 0.9 + i * 0.35) + 0.75 * sm(open * 1.5 - l * 0.22));   // 毛领：平常呼吸，出招时由里到外一层层翻起来
  lit.set(FX.horn, FX.spot, FX.mane, max(FX.ribbon, FX.bud)); fx.x = FX.wing; fx.y = min(1, FX.wing * 5); lift = up(lift, max(FX.ribbon, 0.8 * vp, 0.5 * vt));
  ROPES.forEach((r, i) => { const o = rope(r.name); o.lift = 0.56 + 0.05 * sin(t * 0.7 + i * 1.7) + 0.30 * lift; o.stiff = 1.1 - 0.5 * lift; o.wind = 0.9 + 1.3 * lift; });
}
