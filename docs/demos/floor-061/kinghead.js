// kinghead.js — 守层王的头（2026-12-25，照他给的图捏；全部用程式，没有模型档）
//   七样东西：两颗蛋形大复眼（珍珠光、正中间看得到一格一格）、额头两颗小包和三颗单眼、触角座＋一节节的长触角、心形的绿铜脸甲、嘴上面一条弯弯的甲和一片上唇、一圈尖牙的嘴、嘴边两只钩手
//   · 座标：先用「头自己的座标」捏（原点在头正中间、脸朝 +Z、眼睛高约 1.1），再用 hp() 摆到王的身上
//   · 骨头：头（2）、左钩手（3）、右钩手（4），另外加「下巴」和左右触角各三节（接在骨头表最后面，前面的编号不动）
//   · 种类：13 脸甲（有咖啡色的边）、14 复眼、15 触角和眼眶、16 嘴里的肉、17 牙、18 口水丝、19 脸甲同色但没有边（圆的、管子用）
//   · 后半支是「恶心的东西」（育儿孔、虫、喉咙、面具下唇、口水丝、旧皮……），整只王的都在这里
import * as THREE from 'three';
import { sculptor } from './bugbody.js';

const { PI, sin, cos, abs, min, max, sqrt, exp, hypot } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, hump = (x, c, w) => exp(-(((x - c) / w) ** 2)), root = (x) => sqrt(max(0, x));
export const HEAD = { x: 0, y: 2.14, z: 2.58, K: 1.0, tilt: 0.12 };
const CT = cos(HEAD.tilt), ST = sin(HEAD.tilt), hd = (d) => [d[0], d[1] * CT - d[2] * ST, d[1] * ST + d[2] * CT];
export const hp = (x, y, z) => { const q = hd([x * HEAD.K, y * HEAD.K, z * HEAD.K]); return [q[0] + HEAD.x, q[1] + HEAD.y, q[2] + HEAD.z]; };

// 触角：从眼睛内侧上面长出来，先往上、再往外弯，最后微微往前垂（座标是左边那支）
const FEEL = [[0.255, 0.43, 0.36], [0.33, 0.95, 0.66], [0.62, 1.52, 0.86], [1.12, 1.92, 0.84], [1.72, 2.05, 0.70], [2.24, 1.92, 0.62]], FT = [0, 0.30, 0.62];
const feelAt = (() => { const c = new THREE.CatmullRomCurve3(FEEL.map((p) => V(...hp(...p))), false, 'centripetal'); return (t) => c.getPoint(t).toArray(); })();
export const PALM = [0.43, -0.30, 0.20], JAW = [0, -0.50, 0.02];   // 钩手的根、下巴的轴
export const HEAD_BONES = [['下巴', 2, hp(...JAW)], ...['左鬚', '右鬚'].flatMap((n, s) => FT.map((t, i) => { const p = feelAt(t); return [n + i, i ? n + (i - 1) : 2, [s ? -p[0] : p[0], p[1], p[2]]]; })), ['面具', '下巴', hp(0, -0.95, 0.00)], ['左瓣', '面具', hp(0.33, -0.98, 0.36)], ['右瓣', '面具', hp(-0.33, -0.98, 0.36)]];   // 最后三根＝摺在嘴下面的面具下唇

// 复眼：蛋形，外侧那面朝外又朝前；R＝往外、往上、往前后的半径
export const EYE = { c: [0.60, 0.20, 0.05], r: [0.345, 0.560, 0.470], ry: -0.52, rz: 0.15 };

// 复眼自己的座标 → 头的座标（s＝左右）
const EYE_E = new THREE.Euler(0, EYE.ry, EYE.rz), eyeAt = (s) => (a, b, c) => { const o = V(a, b, c).applyEuler(EYE_E); return [(o.x + EYE.c[0]) * s, o.y + EYE.c[1], o.z + EYE.c[2]]; };
// 脸甲的表面、嘴的一圈
const faceF = (u, w) => { const x = 2 * u - 1, a = abs(x), hw = 0.345 + 0.150 * sin(PI * min(1, 0.10 + 0.72 * w)), top = 0.335 - 0.13 * a * a - 0.075 * hump(x, 0, 0.16), bot = -0.095 - 0.035 * (1 - a * a) - 0.02 * a ** 4, lobe = root(1 - ((a - 0.44) / 0.60) ** 2), prof = root(sin(PI * (0.04 + 0.92 * w)));
  const B = 0.255 * lobe * prof - 0.085 * hump(x, 0, 0.060) * prof + 0.026 * hump(w - 0.16 - 0.62 * abs(a - 0.50), 0, 0.050) * lobe; return [x * hw, mix(top, bot, w), 0.345 + B - 0.270 * x * x - 0.13 * ss(0.22, 0, w) ** 1.5]; };
const MO = { y: -0.600, rx: 0.345, ry: 0.232 }, mo = (f, k = 1, z = 0) => [MO.rx * k * sin(f), MO.y + MO.ry * k * cos(f), 0.470 - 0.215 * sin(f) ** 2 + z], low = (f) => ss(0.10, -0.45, cos(f)), jb = (f, JB) => { const w = low(f); return w <= 0 ? 2 : w >= 1 ? JB : [2, JB, w]; };
export const DENT = [0.62, 0.30];   // 左眼破掉的地方

export function buildHead({ v, skin, tube, spike, blob, plate, both, next }, { lo = false, rnd, JB, FB, G = {} }) {
  const K = HEAD.K, P = (p) => hp(...p), B0 = { b: 2 };
  const tb = (pts, r, nr, seg, part, o = {}) => tube(pts.map(P), (t) => r(t) * K, nr, seg, part, { ...B0, ...o, ...(o.up ? { up: hd(o.up) } : {}) });
  const bl = (C, R, part, o = {}) => blob(P(C), R.map((x) => x * K), part, { ...B0, st: () => [0.5, 0.5], ...o, rot: [HEAD.tilt + (o.rot ? o.rot[0] : 0), o.rot ? o.rot[1] : 0, o.rot ? o.rot[2] : 0] });
  const sp = (p, d, len, r, part, b = 2, bend = [0, 0, 0], seg = 7) => spike(P(p), hd(d), len * K, r * K, part, b, hd(bend).map((x) => x * K), seg);
  const pl = (f, nu, nv, th, part, o = {}) => plate((u, w) => P(f(u, w)), nu, nv, typeof th === 'function' ? (u, w) => th(u, w) * K : th * K, part, { ...B0, ...o, ref: P(o.ref || [0, 0, -0.12]) });

  // ───── 头壳：大半被别的盖住，只在缝里看得到 ─────
  bl([0, 0.06, -0.12], [0.50, 0.52, 0.41], 19, { nu: 16, nv: 24, ao: (d) => 0.30 + 0.45 * ss(-0.2, 0.9, d.y) });
  bl([0, 0.02, -0.42], [0.40, 0.42, 0.30], 19, { nu: 12, nv: 20, ao: () => 0.5 });

  // ───── 复眼 ─────
  const E = V(...EYE.c), eu = new THREE.Euler(0, EYE.ry, EYE.rz), at = (a, b, c, o = V()) => { o.set(a, b, c).applyEuler(eu).add(E); return [o.x, o.y, o.z]; };
  const dc = V(cos(DENT[1]) * cos(DENT[0]), sin(DENT[1]), cos(DENT[1]) * sin(DENT[0])), dent = (d) => { const q = Math.acos(clamp(d.x * dc.x + d.y * dc.y + d.z * dc.z, -1, 1)) * (1 + 0.10 * sin(d.y * 31) * sin(d.z * 27)); return -0.150 * ss(0.36, 0.14, q) + 0.022 * hump(q, 0.40, 0.07); };
  both((sd) => {
    bl(EYE.c, EYE.r, 14, { nu: 30, nv: 44, rot: [0, EYE.ry, EYE.rz], wave: (d) => 1 - 0.055 * ss(0.1, -1, d.y) + (G.eyes && sd > 0 ? dent(d) : 0) + (G.eyes ? 0.012 * sin(d.y * 5 + sd) * sin(d.z * 6) : 0), st: (d) => [Math.atan2(d.z, d.x), Math.asin(clamp(d.y, -1, 1))], ao: (d) => 0.35 + 0.65 * ss(-0.25, 0.25, d.x) });   // 下面稍微收窄一点＝蛋形
    // 眼眶：一圈咖啡色的边
    const ring = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU, q = 1.012 - 0.05 * ss(0.1, -1, cos(a)); ring.push(at(-0.055, EYE.r[1] * q * cos(a), EYE.r[2] * q * sin(a))); }
    if (!G.eyes) tb(ring, () => 0.030, 56, 8, 15, { s: () => 0.5, up: [0.8, 0.1, 0.6] });
    // 脸颊：绕着眼睛下半圈的甲片，越往嘴边越宽
    pl((u, w) => { const a = mix(98, 290, u) * PI / 180, wd = (0.05 + 0.20 * hump(a, 3.25, 0.75) + 0.05 * hump(a, 4.4, 0.5)) * sin(PI * clamp(0.06 + 0.88 * u)) ** 0.5, k = 1.0 + w * wd / 0.5; return at(-0.045 - (0.20 + 0.12 * hump(a, 2.0, 0.6)) * w ** 1.15 + 0.035 * sin(w * PI), EYE.r[1] * k * cos(a), EYE.r[2] * k * sin(a)); }, 44, 9, 0.028, 13, { ref: [0.1, 0.1, -0.1], ao: (u, w) => 0.62 + 0.38 * sin(w * PI) });
    // 眉骨：眼睛上半圈靠内侧的一条
    pl((u, w) => { const a = mix(-80, 80, u) * PI / 180, k = 1.0 + w * 0.15 * sin(PI * clamp(0.03 + 0.94 * u)) ** 0.6; return at(-0.045 - 0.16 * w + 0.045 * sin(w * PI), EYE.r[1] * k * cos(a), EYE.r[2] * k * sin(a)); }, 34, 6, 0.024, 13, { ref: [0.1, 0.1, -0.1], ao: (u, w) => 0.60 + 0.40 * sin(w * PI) });
    // 脸颊边上的细毛
    for (let i = 0, n = lo ? 14 : 40; i < n; i++) { const a = mix(120, 300, rnd()) * PI / 180, k = 1.18 + 0.14 * rnd(), p = at(-0.20 - 0.10 * rnd(), EYE.r[1] * k * cos(a), EYE.r[2] * k * sin(a)), o = V(p[0] - E.x, p[1] - E.y, p[2] - E.z).normalize(); sp(p, [o.x + 0.4 * (rnd() - 0.5), o.y - 0.25, o.z - 0.5 * rnd()], mix(0.05, 0.15, rnd()), 0.0045, 11, 2, [0, -0.03, 0], 4); }
  });

  // ───── 额头：两颗小包、后面一条脊、三颗单眼 ─────
  both(() => {
    bl([0.115, 0.405, 0.300], [0.152, 0.115, 0.140], 19, { nu: 16, nv: 24, rot: [-0.3, 0.2, 0], wave: (d) => 1 + 0.05 * sin(d.x * 9 + 1) * sin(d.y * 8), ao: (d) => 0.55 + 0.45 * ss(-0.5, 0.4, d.y + d.z) });
    bl([0.120, 0.560, 0.080], [0.170, 0.105, 0.215], 19, { nu: 14, nv: 22, rot: [-0.15, 0.1, -0.25], wave: (d) => 1 + 0.05 * sin(d.z * 9 + 2) * sin(d.x * 8), ao: (d) => 0.55 + 0.45 * ss(-0.5, 0.4, d.y) });
    if (!G.eyes) bl([0.092, 0.535, 0.285], [0.034, 0.032, 0.034], 10, { nu: 8, nv: 12 });
    // 触角座：一圈边＋一颗球
    const c = [0.262, 0.425, 0.345], n = V(0.22, 0.62, 0.62).normalize(), x = V(1, 0, 0).cross(n).normalize(), y = n.clone().cross(x), R = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * TAU, r = 0.088; R.push([c[0] + (x.x * cos(a) + y.x * sin(a)) * r, c[1] + (x.y * cos(a) + y.y * sin(a)) * r, c[2] + (x.z * cos(a) + y.z * sin(a)) * r]); } tb(R, () => 0.027, 26, 8, 15, { s: () => 0.5, up: [n.x, n.y, n.z] });
    bl([c[0] + n.x * 0.02, c[1] + n.y * 0.02, c[2] + n.z * 0.02], [0.074, 0.074, 0.074], 15, { nu: 10, nv: 14 });
  });
  if (!G.eyes) bl([0, 0.395, 0.405], [0.030, 0.030, 0.030], 10, { nu: 8, nv: 12 });

  // ───── 触角：一节一节，每节末端稍微张开；三根骨头带着晃 ─────
  both((s) => { const b = FB + (s > 0 ? 0 : 3), sg = 16, bw = (t) => (t < 0.46 ? [b, b + 1, ss(0.22, 0.38, t)] : [b + 1, b + 2, ss(0.54, 0.70, t)]); tb(FEEL, (t) => mix(0.056, 0.015, t ** 0.85) * (0.86 + 0.30 * ((t * sg) % 1) ** 2.2) * (t > 0.995 ? 0.25 : 1), lo ? 50 : 96, lo ? 6 : 8, 15, { b: bw, up: [0, 0, 1] }); });

  // ───── 脸甲：两大块鼓起来、中间一条沟，上缘像心形 ─────
  pl(faceF, lo ? 48 : 46, lo ? 28 : 26, 0.035, 13, { ref: [0, 0.05, -0.5], ao: (u, w) => (0.22 + 0.78 * min(1, 5 * min(w * 0.7, 1 - w) + 0.05)) * (1 - 0.70 * hump(2 * u - 1, 0, 0.06)) });
  // 脸甲下面那条弯弯的甲：两头往上翘、大一点
  pl((u, w) => { const x = 2 * u - 1, a = abs(x), q = 2 * w - 1, hh = 0.048 + 0.034 * hump(a, 0.80, 0.17) - 0.05 * ss(0.90, 1, a), yc = -0.178 + 0.105 * a ** 2.2; return [x * 0.520, yc - q * hh, 0.500 - 0.330 * x * x + 0.075 * root(1 - q * q)]; }, 48, 10, 0.030, 13, { ref: [0, -0.1, -0.5], ao: (u, w) => 0.34 + 0.66 * sin(PI * clamp(0.1 + 0.8 * w)) });
  // 上唇：一片厚厚的椭圆，下缘中间微微凹
  bl([0, -0.292, 0.455], [0.345, 0.112, 0.180], 19, { nu: 20, nv: 34, rot: [0.30, 0, 0], wave: (d) => 1 - 0.18 * hump(d.x, 0, 0.16) * ss(0.1, -0.7, d.y) + 0.05 * hump(abs(d.x), 0.5, 0.25), ao: (d) => 0.38 + 0.62 * ss(-0.7, 0.2, d.y) });

  // ───── 嘴：一个往里凹的洞（越里面越黑），上下各一圈肉和尖牙；下半边跟着下巴动 ─────
  const jw = (f) => jb(f, JB);
  for (const out of G.mouth ? [1] : [0, 1]) { next(); const n = lo ? 24 : 40, m = 7, g = []; for (let j = 0; j <= m; j++) { const w = j / m, row = []; for (let i = 0; i <= n; i++) { const f = (i / n) * TAU, p = mo(f, (w ** (out ? 0.55 : 1)) * (out ? 1.16 : 1.06)), z = mix(out ? -0.10 : 0.06, p[2] - (out ? 0.03 : 0), w ** (out ? 2.2 : 1.7)); row.push(v(P([p[0], p[1], z]), out ? 19 : 16, out ? 0.5 : w, out ? 0.5 : i / n, out ? 0.55 : 0.03 + 0.60 * w ** 2.4, jw(f))); } g.push(row); } skin(g, out ? () => P([0, MO.y, 0.25]) : () => P([0, MO.y, -4])); }   // 里面那层看得到喉咙，外面那层从旁边看不会穿
  const gum = (f0, f1, b, k) => { const L = []; for (let i = 0; i <= 10; i++) L.push(mo(mix(f0, f1, i / 10), k)); tb(L, (t) => 0.036 * (0.35 + 0.70 * sin(t * PI) ** 0.6) * (1 + 0.07 * sin(t * 70)), 44, 9, 16, { b, s: () => 0.95, up: [0, 0, 1], ao: () => 0.75 }); };
  gum(-1.62, 1.62, 2, 1.03); gum(1.72, TAU - 1.72, JB, 1.03);
  // 上排：两边的最长（獠牙），中间一长一短；下排细一点
  const teeth = (n, f0, f1, b, up, L) => { for (let i = 0; i < n; i++) { const f = mix(f0, f1, (i + 0.5) / n) + (rnd() - 0.5) * 0.05, p = mo(f, 1.0, 0.012 * (rnd() - 0.5)), l = L(i, n) * mix(0.88, 1.12, rnd()); sp(p, [-0.30 * sin(f) + 0.10 * (rnd() - 0.5), up, -0.10 + 0.16 * (rnd() - 0.5)], l, 0.016 + 0.090 * l, 17, b, [-0.10 * l * sin(f), 0, -0.22 * l], lo ? 5 : 8); } };
  teeth(13, -1.52, 1.52, 2, -1, (i, n) => [0.255, 0.140, 0.215, 0.125, 0.170, 0.120, 0.155][min(i, n - 1 - i)]); teeth(11, 1.86, TAU - 1.86, JB, 1, (i, n) => [0.150, 0.095, 0.170, 0.105, 0.145, 0.100][min(i, n - 1 - i)]);
  if (!G.mouth) teeth(8, -1.15, 1.15, 2, -1, () => 0.075);   // 第二排小牙
  // 下巴：一片往前包的壳、中间一根往下的尖
  bl([0, -0.905, 0.205], [0.330, 0.110, 0.300], 19, { b: JB, nu: 14, nv: 24, rot: [0.18, 0, 0], ao: (d) => 0.40 + 0.45 * ss(-0.6, 0.6, d.z) });
  if (!G.mouth) tb([[0, -0.915, 0.40], [0, -0.985, 0.505], [0, -1.090, 0.545], [0, -1.215, 0.520]], (t) => 0.100 * (1 - t) ** 0.8 + 0.002, 16, 12, 10, { b: JB, flat: 1.5, up: [0, 0, 1] });
  if (!G.mouth) both(() => sp([0.15, -0.945, 0.40], [0.35, -1, 0.25], 0.15, 0.035, 10, JB, [-0.03, 0, 0], 8));

  // ───── 钩手：从脸颊长出来的两节粗臂，末端四根往里弯的爪 ─────
  both((s) => { const b = s > 0 ? 3 : 4;
    bl([0.405, -0.275, 0.150], [0.150, 0.165, 0.170], 19, { b: [2, b, 0.55], nu: 14, nv: 20, ao: (d) => 0.5 + 0.5 * ss(-0.6, 0.4, d.z) });
    tb([[0.38, -0.24, 0.16], [0.560, -0.350, 0.34], [0.635, -0.545, 0.52], [0.550, -0.780, 0.67]], (t) => 0.122 * (1 - 0.30 * t) * (0.88 + 0.22 * ((t * 3.1 + 0.1) % 1) ** 1.6), lo ? 30 : 64, 16, 19, { b, flat: 0.74, n: 2.4, s: (t) => t, wave: (th, t) => 1 + 0.10 * hump(cos(th), 1, 0.35), ao: (t) => (0.40 + 0.60 * ss(0, 0.22, t)) * (0.45 + 0.55 * ss(0, 0.20, (t * 3.1 + 0.1) % 1)) });
    bl([0.548, -0.790, 0.680], [0.092, 0.078, 0.092], 15, { b, nu: 12, nv: 16 });
    // 四根爪：从哪里、弯过哪两点、爪尖、多粗
    for (const [a, c, d, e, r] of [[[0.545, -0.790, 0.690], [0.490, -0.990, 0.830], [0.335, -1.130, 0.920], [0.075, -1.105, 0.950], 0.066], [[0.500, -0.745, 0.715], [0.420, -0.890, 0.860], [0.290, -0.965, 0.935], [0.110, -0.925, 0.955], 0.050], [[0.470, -0.680, 0.700], [0.395, -0.775, 0.840], [0.300, -0.815, 0.905], [0.185, -0.775, 0.925], 0.040], [[0.590, -0.800, 0.620], [0.560, -1.030, 0.700], [0.430, -1.200, 0.775], [0.225, -1.235, 0.800], 0.052]])
      tb([a, c, d, e], (t) => r * (1 - t) ** 0.60 * (1 + 0.22 * hump(t, 0.12, 0.08)) * (0.25 + 0.75 * ss(0, 0.07, t)) + 0.0015, 22, 11, 10, { b, up: [0, 0, 1], s: (t) => t, ao: (t) => 0.50 + 0.50 * ss(0, 0.25, t) });
    // 口水丝：从爪尖、嘴角垂下来
    if (!lo && !G.mouth) for (const [x, y, z, l, k] of [[0.33, -1.130, 0.920, 0.55, b], [0.52, -1.10, 0.735, 0.32, b], [0.30, -0.76, 0.42, 0.46, JB]]) tb([[x, y, z], [x + 0.012, y - l * 0.35, z + 0.01], [x - 0.008, y - l * 0.72, z], [x + 0.004, y - l, z + 0.006]], (t) => 0.0052 * (1 - 0.55 * t) + 0.0075 * hump(t, 0.97, 0.03) + 0.0016 * hump(t, 0.45, 0.05), 24, 6, 18, { b: k, up: [0, 0, 1] });
  });
  if (!lo && !G.mouth) tb([[0.02, -1.20, 0.52], [0.03, -1.36, 0.525], [0.015, -1.55, 0.52], [0.02, -1.74, 0.525]], (t) => 0.0065 * (1 - 0.5 * t) + 0.0095 * hump(t, 0.97, 0.03), 24, 6, 18, { b: JB, up: [0, 0, 1] });
}

// ───────── 着色器：表面颜色（接在身体的 KCOL 里）─────────
export const HEAD_COLOR = /* glsl */`else if (bk == 13 || bk == 19) {   // 脸甲：绿铜一样的金属、一粒粒的斑、边上一圈咖啡色
      float g1 = bgF(bp * 15.0 + 5.1), g2 = bgN(bp * 62.0 + 2.0), g3 = bgN(bp * 5.2 + 9.0), ed = min(min(bs, 1.0 - bs) * 2.6, min(bt, 1.0 - bt)), tr = bk == 13 ? bgS(0.105, 0.045, ed + 0.03 * (g2 - 0.5)) : 0.0, md = 1.0 - bgS(0.004, 0.016, bpx);
      vec3 gn = mix(vec3(0.062, 0.138, 0.058), vec3(0.235, 0.236, 0.096), bgS(0.42, 0.78, g3)); gn = mix(gn, vec3(0.052, 0.165, 0.145), bgS(0.52, 0.26, g3)); bC = mix(vec3(0.022, 0.036, 0.029), gn, bgS(0.26, 0.64, g1) * (0.35 + 0.65 * g2)); bC = mix(bC, vec3(0.30, 0.33, 0.24), 0.42 * bgS(0.70, 0.86, bgN(bp * 24.0 + 13.0)) * (1.0 - tr));
      bC = mix(bC, vec3(0.105, 0.052, 0.024) * (0.6 + 0.7 * g2), tr); bR = mix(0.40 + 0.22 * g2 + 0.20 * bgS(0.35, 0.7, g1), 0.55, tr); bIr = 0.45 * (1.0 - tr); bCc = 0.6; float pit = bgS(0.62, 0.80, bgN(bp * 21.0 + 4.0)); bC *= 1.0 - 0.45 * pit * md; bLm = md * (0.0078 * g1 - 0.0046 * pit + 0.0040 * tr + 0.0030 * bgN(bp * 40.0 + 6.0)) + 0.0022 * g2 * bfine; }
  else if (bk == 14) { bR = 0.09; bIr = 0.0; bC = vec3(0.05); }
  else if (bk == 15) { float sg = fract(bs * 16.0); bC = mix(vec3(0.030, 0.011, 0.009), vec3(0.115, 0.046, 0.030), bgN(bp * 44.0) * 0.8 + 0.2 * n1); bC = mix(bC, vec3(0.30, 0.20, 0.13), 0.65 * bgS(0.90, 0.985, sg) * bfine); bR = 0.38; bIr = 0.15; }
  else if (bk == 16) { float fl = bgN(bp * 26.0), rd = bgS(0.40, 1.0, bs); bC = mix(vec3(0.006, 0.002, 0.002), mix(vec3(0.038, 0.012, 0.009), vec3(0.120, 0.050, 0.030), fl * bgN(vec3(bt * 60.0, bs * 4.0, 5.0))), rd); bR = 0.34 + 0.2 * fl; bIr = 0.0; bLm = (0.0034 * fl + 0.0022 * bgN(vec3(bt * 70.0, bs * 5.0, 5.0))) * (1.0 - bgS(0.004, 0.016, bpx)); }
  else if (bk == 17) { float st = bgN(vec3(bt * 24.0, bs * 3.0, 2.0)); bC = mix(vec3(0.090, 0.040, 0.020), vec3(0.560, 0.450, 0.290), bgS(0.02, 0.42, bs + 0.16 * (st - 0.5))); bC = mix(bC, vec3(0.80, 0.74, 0.62), 0.7 * bgS(0.55, 1.0, bs)) * (0.78 + 0.30 * st); bR = 0.24; bIr = 0.0; }
  else if (bk == 18) { bC = vec3(0.42, 0.52, 0.34); bR = 0.10; bIr = 0.0; bEm = 0.03; }
  `;
// 复眼：平滑得像珍珠，只有正对着你的那一块看得到六角小格（真的蜻蜓也是这样）；上面灰蓝、中间深、下面青铜
export const HEAD_EYE = /* glsl */`
  vec3 eyeAdd = vec3(0.0);
  if (bk == 14) {
    vec3 N0 = normalize(vN) * faceDirection, dx = dFdx(vP), dy = dFdy(vP); vec2 e = vBug.yz * 21.0, ex = dFdx(vBug.yz), ey = dFdy(vBug.yz); float ew = length(fwidth(e)), ek = 1.0 - smoothstep(0.30, 1.05, ew), dt = ex.x * ey.y - ex.y * ey.x; vec4 hx = bgHex(e);
    vec3 T = normalize((dx * ey.y - dy * ex.y) * sign(dt) + 1e-9), Bt = normalize((dy * ex.x - dx * ey.x) * sign(dt) + 1e-9); float sp0 = bgN(bp * 7.0 + 8.0), nv = clamp(dot(N0, V), 0.0, 1.0), el = vBug.z, zone = bgS(0.80, 0.98, nv + 0.10 * (sp0 - 0.5)), edge = bgS(0.34, 0.50, max(abs(hx.x), dot(abs(hx.xy), vec2(0.5, 0.8660254)))) * ek, sp = bgN(bp * 5.0 + 3.0);
    normal = normalize(N0 + (T * hx.x + Bt * hx.y) * ek * (0.015 + 0.55 * zone));
    vec3 ec = mix(vec3(0.005, 0.010, 0.017), vec3(0.052, 0.070, 0.094), bgS(0.15, 1.05, el + 0.35 * (sp - 0.5))); ec = mix(ec, vec3(0.088, 0.058, 0.020), bgS(-0.10, -0.90, el + 0.4 * (sp - 0.5)));
    vec3 hot = mix(vec3(0.62, 0.24, 0.05), vec3(0.06, 0.34, 0.42), bgS(-0.30, 0.18, el + 0.5 * (sp - 0.5))); hot = mix(hot, vec3(0.62, 0.50, 0.16), bgS(0.30, 0.62, el)); ec = mix(ec, hot * 0.42, 0.78 * zone); ec *= 1.0 - (0.03 + 0.72 * zone) * edge; diffuseColor.rgb = ec * (0.35 + 0.65 * vBug.w);
    vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.04, 0.30, 0.58) + 1.05 * nv + 0.30 * el + 0.20 * sp)), sky = lairAmb();
    eyeAdd = sky * mix(vec3(0.86, 0.86, 0.90), film * 1.4, 0.22) * pow(1.0 - nv, 3.0) * 0.56 + sky * film * (0.018 + 0.10 * bgS(0.55, 0.80, sp0) * (1.0 - zone)); eyeAdd *= 0.4 + 0.6 * vBug.w;
    eyeAdd += mix(uBc[6], uBc[7], 0.4) * uKG.y * (0.05 + 0.95 * zone * (1.0 - 0.75 * edge)) * (0.55 + 0.45 * hot.g);   // 里面透出来的青光（水底那两点光也是它）
  }
`;

// ═════════ 恶心的东西（2026-12-25）═════════
//   两块网格，各画一次：「黏肉」＝不透明的（育儿孔、虫、喉咙的肉褶、面具下唇、小眼睛、脓包、藤壶）；「黏液」＝半透明的（口水丝、蜕到一半的旧皮、脚爪间的黏膜）
//   会动的全部在显卡里算：每一点带着「往哪里动、动多少、慢几拍」（aMv），种类（aBug.x）决定怎么动
//   哪几样要做由 GROSS 决定（kingbody.js 最上面），这里用 C.G 收到
//   种类：30 虫、31 孔里的虫头、32 育儿孔的肉、33 喉咙的肉褶、34 喉咙的细牙、35 面具下唇的壳、36 倒钩和断刺、37 小眼睛、38 肿起来的肉和脓、39 浓稠的脓、40 藤壶、41 嘴边的小触须、42 会掉下来的虫
export const GN = /* glsl */`
float gH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gH(i), gH(i + vec3(1, 0, 0)), f.x), mix(gH(i + vec3(0, 1, 0)), gH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(gH(i + vec3(0, 0, 1)), gH(i + vec3(1, 0, 1)), f.x), mix(gH(i + vec3(0, 1, 1)), gH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float gS(float a, float b, float x) { return smoothstep(a, b, x); }
`;
// 呼吸：胸口和尾巴一胀一缩，一波一波往尾巴尖传过去（身体、卵、黏肉、黏液都用同一段，才不会脱开）
export const GBR = /* glsl */`
vec3 gBr(vec3 p) { float r = length(vec2(p.x, p.y - 2.32)), m = smoothstep(1.15, 0.70, r) * smoothstep(1.05, 0.35, p.z), w = sin(uKF.w * 1.45 + p.z * 1.1), q = pow(0.5 + 0.5 * sin(uKF.w * 5.0 + p.z * 0.8), 6.0); return p + vec3(p.x, p.y - 2.32, 0.0) * m * (0.060 * w + 0.022 * q); }
`;
const D2R = PI / 180, V3 = (a) => V(a[0], a[1], a[2]), arr = (q) => [q.x, q.y, q.z], mixP = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const frame = (n) => { const N = V3(n).normalize(), X = (abs(N.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(N).normalize(); return [N, X, N.clone().cross(X)]; }, off = (c, X, Y, N, x, y, z) => [c[0] + X.x * x + Y.x * y + N.x * z, c[1] + X.y * x + Y.y * y + N.y * z, c[2] + X.z * x + Y.z * y + N.z * z];
// 表面上一点朝哪边：f(u, w)＝表面，ref＝里面的一点
const nrm = (f, u, w, ref) => { const e = 0.01, p = f(u, w), a = V3(f(min(1, u + e), w)).sub(V3(f(max(0, u - e), w))), b = V3(f(u, min(1, w + e))).sub(V3(f(u, max(0, w - e)))), n = a.cross(b).normalize(); if (n.dot(V3(p).sub(V3(ref))) < 0) n.negate(); return arr(n); };
// 便宜的毛：三面、三节（原本一根毛要 50 个三角形，这样只要 18 个，远看近看都一样）
export const hairOf = ({ v, skin, next, P }) => (p, d, len, r, part, b, bend = [0, 0, 0]) => { next(); const [N, X, Y] = frame(d), g = []; for (let i = 0; i <= 3; i++) { const t = i / 3, q = r * (1 - t) ** 0.8 + 0.0004, h = len * (1.12 * t - 0.12), row = []; for (let j = 0; j <= 3; j++) { const a = (j / 3) * TAU, c = off(p, X, Y, N, cos(a) * q, sin(a) * q, h); row.push(v([c[0] + bend[0] * t * t, c[1] + bend[1] * t * t, c[2] + bend[2] * t * t], part, t, j / 3, 0.55 + 0.45 * ss(0, 0.35, t), b)); } g.push(row); } const cs = g.map((q) => [0, 1, 2].map((k) => (P[q[0] * 3 + k] + P[q[1] * 3 + k] + P[q[2] * 3 + k]) / 3)); skin(g, (i) => cs[i]); };

// 腿：每一段的中心线和粗细（跟 kingbody.js 的手脚同一条公式）
const legOf = (C, i, sd) => { const [h, k, a, f] = C.LEGS[i].map((p) => [p[0] * sd, p[1], p[2]]), big = i === 0, r = [0.235, 0.130, 0.130][i], o = V(f[0] - h[0], 0, f[2] - h[2]).normalize(), B0 = C.LB + (sd > 0 ? 0 : 12) + i * 4, cv = (L) => new THREE.CatmullRomCurve3(L.map(V3), false, 'centripetal'), q = big ? 1 : 0.7;
  const fem = cv([h, mixP(h, k, 0.30).map((x, n) => x + [0, 0.24, 0][n] * q), mixP(h, k, 0.72).map((x, n) => x + [0, 0.16, 0][n] * q), k]), tib = cv([k, mixP(k, a, 0.30).map((x, n) => x + arr(o)[n] * r * 1.10), mixP(k, a, 0.72).map((x, n) => x + arr(o)[n] * r * 0.10), a]);
  return { h, k, a, f, big, r, o, B0, fem, tib, fr: (t) => r * (0.44 + 0.62 * hump(t, 0, 0.24) + 0.40 * hump(t, 1, 0.13) + 0.24 * hump(t, 0.38, 0.17)), tr: (t) => r * (0.36 + 0.42 * hump(t, 0.02, 0.12) + 0.42 * hump(t, 0.26, 0.17) + 0.14 * hump(t, 0.62, 0.12) + 0.32 * hump(t, 1, 0.08)),
    pal: mixP(a, [f[0], 0.20, f[2]], big ? 0.42 : 0.5), yaw: Math.atan2(f[0] - a[0], f[2] - a[2]), fl: big ? 0.98 : 0.46, toes: big ? [[-46, 0.86], [-17, 1], [11, 1.02], [38, 0.9], [150, 0.62]] : [[-34, 0.92], [4, 1], [40, 0.88], [172, 0.6]] }; };
const toeAt = (g, j, sd) => { const [da, l] = g.toes[j], q = g.yaw + da * sd * D2R, L = g.fl * l, pt = (d, y) => V(g.pal[0] + sin(q) * L * d, y, g.pal[2] + cos(q) * L * d), y = g.pal[1]; return new THREE.CatmullRomCurve3([pt(0.05, y), pt(0.34, y + L * 0.20), pt(0.66, y + L * 0.05), pt(0.90, y * 0.35)], false, 'centripetal'); };
const around = (c, t, a, r) => { const p = c.getPoint(t), T = c.getTangent(t), F = V(0, 0.25, 1).addScaledVector(T, -V(0, 0.25, 1).dot(T)).normalize(), U = F.clone().cross(T); if (U.y < 0) U.negate(); const d = F.multiplyScalar(cos(a)).addScaledVector(U, sin(a)); return [[p.x + d.x * r, p.y + d.y * r, p.z + d.z * r], arr(d)]; };   // 绕着一段腿：a＝0 朝前、90° 朝上

// 额头正面的高低：给小眼睛贴上去
function browZ(x, y) { let z = -9; const E = (cx, cy, cz, a, b, c) => { for (const s of [1, -1]) { const q = 1 - ((x - cx * s) / a) ** 2 - ((y - cy) / b) ** 2; if (q > 0) z = max(z, cz + c * sqrt(q)); } }; E(0.115, 0.405, 0.300, 0.152, 0.115, 0.140); E(0.120, 0.560, 0.080, 0.170, 0.105, 0.215); const w = clamp((0.335 - y) / 0.44); if (y < 0.33) { const q = faceF(clamp((x / 0.47 + 1) / 2), w); z = max(z, q[2]); } return z; }

export function goreGeometry(lo, C) {
  const S = sculptor(lo), { P: PP, A, G, v, skin, tube, spike, blob, plate } = S, GR = C.G, MV = [], rnd = C.RNG(97), H = (p) => hp(...p), K0 = (n, m) => (lo ? m : n), { TAIL } = C, any = GR.holes || GR.mouth || GR.eyes || GR.legs || GR.eggs || GR.skin; if (!any) return null;
  const mv = (f) => { for (let i = MV.length / 4; i < G.length; i++) MV.push(...(f ? f([PP[i * 3], PP[i * 3 + 1], PP[i * 3 + 2]], A[i * 4 + 1], A[i * 4 + 2]) : [0, 0, 0, 0])); };
  // 一圈一圈绕着法线捏：prof＝[半径几倍, 多高, s, 暗]；er＝那一圈多歪
  const turn = (c, n, r, prof, seg, part, b, er = 0.12) => { S.next(); const [N, X, Y] = frame(n), a0 = rnd() * TAU, g = []; for (const [pr, h, s, ao] of prof) { const row = []; for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, k = r * pr * (1 + er * cos(2 * a + a0) + er * 0.5 * cos(3 * a + a0 * 3)); row.push(v(off(c, X, Y, N, cos(a) * k, sin(a) * k, h * r), part, s, j / seg, ao, b)); } g.push(row); } const o = off(c, X, Y, N, 0, 0, -4 * r); skin(g, () => o); return N; };
  // 一个育儿孔：外缘陷进皮里、孔口肿一圈、里面很黑；中间一颗虫头伸出来又缩回去
  const hole = (c, n, r, b) => { let N = turn(c, n, r, [[1.50, -0.30, 1, 0.75], [1.16, 0.10, 0.86, 1], [0.90, 0.26, 0.70, 1], [0.66, 0.12, 0.48, 0.75], [0.52, -0.25, 0.25, 0.35], [0.34, -0.80, 0.03, 0.12]], K0(9, 5), 32, b, 0.10); const ph = rnd() * TAU; mv(() => [N.x * r * 0.10, N.y * r * 0.10, N.z * r * 0.10, ph]); if (rnd() < 0.16) return;   // 有几个是空的
    const t = [n[0] + 0.35 * (rnd() - 0.5), n[1] + 0.35 * (rnd() - 0.5), n[2] + 0.35 * (rnd() - 0.5)]; N = turn(off(c, V(), V(), N, 0, 0, -0.10 * r), t, r, [[0.44, -0.75, 0, 0.35], [0.50, -0.25, 0.30, 0.6], [0.46, 0.10, 0.62, 0.9], [0.30, 0.34, 0.88, 1], [0.02, 0.44, 1, 1]], K0(6, 4), 31, b, 0.03); mv(() => [N.x * r * 0.62, N.y * r * 0.62, N.z * r * 0.62, ph]); };
  // 一片孔：大的先放、小的塞缝里，中间大、边上小
  const patch = (f, n, r0, r1, one = hole, gap = 1.10) => { const L = [], ref = f.ref; for (let i = 0; i < n * 26 && L.length < n; i++) { const u = rnd(), w = rnd(), e = 1 - 2 * hypot(u - 0.5, w - 0.5); if (e < 0) continue; const k = 1 - i / (n * 26), r = mix(r0, r1, (0.35 + 0.65 * e) * k * mix(0.7, 1, rnd())), [p, b, nn] = f(u, w); if (L.every((o) => hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) > gap * (o.r + r))) L.push({ p, r, b, n: arr(V3(nn).normalize()) }); } for (const o of L) one(o.p, o.n, o.r, o.b); return L; };
  const barn = (c, n, r, b) => { S.next(); const [N, X, Y] = frame([n[0] + 0.4 * (rnd() - 0.5), n[1] + 0.4 * (rnd() - 0.5), n[2] + 0.4 * (rnd() - 0.5)]), g = [], seg = K0(8, 5); for (const [pr, h, s, ao] of [[1.35, -0.25, 1, 0.6], [1.08, 0.18, 0.86, 0.9], [0.66, 0.78, 0.60, 1], [0.48, 0.80, 0.45, 1], [0.32, 0.45, 0.20, 0.3], [0.03, 0.25, 0, 0.1]]) { const row = []; for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, k = r * pr * (1 + 0.10 * cos(a * 3 + r * 900)); row.push(v(off(c, X, Y, N, cos(a) * k, sin(a) * k, h * r * (1 + 0.18 * cos(a * 3 + r * 900))), 40, s, j / seg, ao, b)); } g.push(row); } const o = off(c, X, Y, N, 0, 0, -4 * r); skin(g, () => o); mv(); };
  const boil = (c, n, r, b) => { const N = turn(c, n, r, [[1.35, -0.30, 0, 0.7], [1.0, 0.16, 0.20, 0.9], [0.70, 0.60, 0.50, 1], [0.02, 0.86, 1, 1]], K0(8, 5), 38, b, 0.08), ph = rnd() * TAU; mv(() => [N.x * r * 0.16, N.y * r * 0.16, N.z * r * 0.16, ph]); };
  // 一条虫：一节一节的、头那端比较细；amp＝扭多大，free＝0 只有头那半截在动、1 整条在动
  const grub = (pts, r, b, amp, free = 0, part = 30, mvf = null) => { tube(pts, (t) => r * (0.30 + 0.70 * sin(PI * clamp(0.10 + 0.86 * t)) ** 0.55) * (1 + 0.10 * cos(t * 62.8)) * (t > 0.99 ? 0.2 : t < 0.01 ? 0.2 : 1), K0(15, 7), K0(7, 5), part, { b }); const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), ph = rnd() * TAU; mv(mvf || ((p, s) => { const k = amp * (free ? 0.35 + 0.65 * abs(2 * s - 1) : s * s); return [d.x * k, d.y * k, d.z * k, ph]; })); };

  // ───── 育儿孔：胸口两侧、尾巴根部、前臂、脸上半边 ─────
  if (GR.holes) {
    for (const sd of [1, -1]) {
      const side = (u, w) => { const th = mix(-16, 52, w) * D2R, z = mix(0.12, 0.84, u), p = C.thx(z, th, 0.105), q = C.thx(z, th, 0.40); return [[p[0] * sd, p[1], p[2]], C.tailB(p[2]), [(q[0] - p[0]) * sd, q[1] - p[1], q[2] - p[2]]]; }; patch(side, K0(30, 10), 0.030, 0.088);
      const L = legOf(C, 0, sd); patch((u, w) => { const t = mix(0.20, 0.66, u), a = mix(-50, 95, w) * D2R, [p, n] = around(L.fem, t, a, L.fr(t) * 1.0); return [p, L.B0, n]; }, K0(26, 10), 0.020, 0.052);
      const T = legOf(C, 0, sd); patch((u, w) => { const t = mix(0.12, 0.40, u), a = mix(-70, 70, w) * D2R, [p, n] = around(T.tib, t, a, T.tr(t) * 1.0); return [p, T.B0 + 1, n]; }, K0(12, 5), 0.016, 0.038);
    }
    // 尾巴根部：一团育儿的肉囊跨在背上，上面全是孔
    const sac = (u, w) => { const s = mix(0.30, 2.75, u), a = mix(-6, 186, w) * D2R, R = C.CR(s / C.ORB_END) * (0.55 + 0.62 * (sin(PI * clamp(0.04 + 0.92 * u)) ** 0.4) * (sin(PI * clamp(0.03 + 0.94 * w)) ** 0.35)) * (1 + 0.05 * sin(u * 19 + w * 7) + 0.04 * sin(w * 23)); return [cos(a) * R, TAIL.y + sin(a) * R, C.S0 - s]; };
    { S.next(); const nu = K0(26, 12), nw = K0(22, 11), g = []; for (let i = 0; i <= nu; i++) { const row = []; for (let j = 0; j <= nw; j++) { const p = sac(i / nu, j / nw); row.push(v(p, 32, 1.0, (i + j) / 20, 0.95, C.tailB(p[2]))); } g.push(row); } skin(g, (i) => [0, TAIL.y, C.S0 - mix(0.30, 2.75, i / nu)]); mv(); }
    patch((u, w) => { const uu = mix(0.04, 0.96, u), ww = mix(0.06, 0.94, w), p = sac(uu, ww); return [p, C.tailB(p[2]), nrm(sac, uu, ww, [0, TAIL.y, p[2]])]; }, K0(54, 16), 0.034, 0.118);
    // 脸甲半边被钻成蜂窝（只有一边：两边一样就像花纹了）
    const face = (a0, a1, b0, b1) => (u, w) => { const uu = mix(a0, a1, u), ww = mix(b0, b1, w); return [H(faceF(uu, ww)), 2, hd(nrm(faceF, uu, ww, [0, 0.05, -0.5]))]; }; patch(face(0.60, 0.97, 0.10, 0.86), K0(24, 10), 0.012, 0.036); if (!lo) patch(face(0.06, 0.30, 0.45, 0.95), 7, 0.010, 0.020);
  }

  // ───── 藤壶一样的疣：背甲、腿、头 ─────
  if (GR.skin) {
    const cl = (f, n, r0, r1) => patch(f, n, r0, r1, barn, 0.92);
    for (const [k, u0] of [[0, 0.22], [1, 0.70], [2, 0.30], [2, 0.74]]) cl((u, w) => { const uu = clamp(u0 + 0.26 * (u - 0.5)), ww = mix(0.35, 0.92, w), f = C.shieldF(k), p = f(uu, ww); return [p, C.tailB(p[2]), nrm(f, uu, ww, [0, 2.1, p[2]])]; }, K0(8, 3), 0.022, 0.060);
    for (const sd of [1, -1]) for (let i = 0; i < 3; i++) { const L = legOf(C, i, sd), t0 = mix(0.55, 0.8, rnd()), a0 = rnd() * 3; cl((u, w) => { const t = clamp(t0 + 0.24 * (u - 0.5)), [p, n] = around(L.fem, t, a0 + 1.9 * (w - 0.5), L.fr(t)); return [p, L.B0, n]; }, K0(i ? 5 : 8, 2), 0.012, i ? 0.028 : 0.042); cl((u, w) => { const t = clamp(0.62 + 0.30 * (u - 0.5)), [p, n] = around(L.tib, t, a0 + 1 + 2.2 * (w - 0.5), L.tr(t)); return [p, L.B0 + 1, n]; }, K0(i ? 4 : 7, 2), 0.010, i ? 0.024 : 0.034); }
    cl((u, w) => { const uu = mix(0.10, 0.40, u), ww = mix(0.05, 0.42, w); return [H(faceF(uu, ww)), 2, hd(nrm(faceF, uu, ww, [0, 0.05, -0.5]))]; }, K0(9, 3), 0.011, 0.028);
    cl((u, w) => { const a = mix(-0.75, 0.05, u) * PI + PI / 2, q = V(cos(a) * 0.8, 0.35 + 0.5 * w, 0.75).normalize(); return [H([q.x * 0.345, -0.292 + q.y * 0.112, 0.455 + q.z * 0.17]), 2, hd(arr(q))]; }, K0(7, 2), 0.010, 0.022);
  }

  // ───── 眼睛：红肿的眼眶、额头上一小片大小不一的小眼睛 ─────
  if (GR.eyes) {
    for (const sd of [1, -1]) { const E = eyeAt(sd), L = []; for (let i = 0; i <= 30; i++) { const a = (i / 30) * TAU, q = 1.015 - 0.05 * ss(0.1, -1, cos(a)); L.push(H(E(-0.050, EYE.r[1] * q * cos(a), EYE.r[2] * q * sin(a)))); } const s0 = rnd() * 9; tube(L, (t) => (0.046 + 0.020 * sin(t * 25 + s0) * sin(t * 13 + s0 * 2) + 0.016 * hump(t, 0.5, 0.2)), K0(64, 30), K0(9, 6), 38, { b: 2, s: (t) => 0.14 + 0.10 * sin(t * 40 + s0), up: [0.8 * sd, 0.1, 0.6], ao: () => 0.85 }); const c = H(E(-0.05, 0, 0)); mv((p) => [(p[0] - c[0]) * 0.03, (p[1] - c[1]) * 0.03, (p[2] - c[2]) * 0.03, 2]);
      for (let i = 0; i < K0(9, 4); i++) { const a = mix(110, 300, (i + rnd()) / K0(9, 4)) * D2R, p = E(-0.02, EYE.r[1] * 1.05 * cos(a), EYE.r[2] * 1.05 * sin(a)), o = E(0.35, EYE.r[1] * 1.6 * cos(a), EYE.r[2] * 1.6 * sin(a)); boil(H(p), hd([o[0] - p[0], o[1] - p[1], o[2] - p[2]]), mix(0.016, 0.040, rnd()), 2); } }
    const L = [], ball = (x, y, r) => { const z = browZ(x, y), e = 0.02; if (z < -1) return; const n = V(browZ(x - e, y) - browZ(x + e, y), browZ(x, y - e) - browZ(x, y + e), 2 * e); n.x = clamp(n.x, -0.05, 0.05); n.y = clamp(n.y, -0.03, 0.06); n.normalize(); const [N, X, Y] = frame(hd(arr(n))), c = H([x - n.x * r * 0.1, y - n.y * r * 0.1, z - n.z * r * 0.1]), ph = rnd() * TAU, up = V(0, 1, 0), U = up.addScaledVector(N, -N.y).normalize(), R = U.clone().cross(N); S.next(); const g = [], nr = K0(6, 4), sg = K0(11, 7); for (let i = 0; i <= nr; i++) { const a = (i / nr) * 1.75, row = []; for (let j = 0; j <= sg; j++) { const b = (j / sg) * TAU, dx = sin(a) * cos(b), dy = sin(a) * sin(b); row.push(v(off(c, R, U, N, dx * r, dy * r, cos(a) * r), 37, dx, dy, 1, 2)); } g.push(row); } skin(g, () => c); mv(() => [0, 0, 0, ph]);
      turn(c, arr(N), r, [[1.75, 0.02, 0.0, 0.6], [1.40, 0.42, 0.18, 0.9], [1.12, 0.52, 0.30, 1], [0.92, 0.30, 0.10, 0.4]], K0(11, 7), 38, 2, 0.05); mv(); L.push([x, y, r]); };
    for (let i = 0; i < 900 && L.length < K0(24, 10); i++) { const y = mix(0.13, 0.66, rnd()), x = (rnd() * 2 - 1) * (y > 0.3 ? 0.19 : 0.10), r = mix(0.046, 0.013, (i / 500) ** 0.5 > 1 ? 1 : (i / 500) ** 0.5) * mix(0.75, 1.1, rnd()); if (L.every((o) => hypot(o[0] - x, o[1] - y) > 1.42 * (o[2] + r)) && hypot(abs(x) - 0.262, y - 0.425) > 0.12) ball(x, y, r); }
  }

  // ───── 嘴：一圈圈往里缩的肉褶、四排细牙、摺在下面的面具下唇、嘴边的小触须 ─────
  if (GR.mouth) {
    const cy = (q) => MO.y + 0.05 * q, thr = (q, f) => { const p = mo(f), fb = abs(sin(q * PI * 6.5)) ** 0.7, k = (q > 0.999 ? 0 : 1) * mix(1.07, 0.10, q ** 0.80) * (1 - 0.17 * fb * ss(0, 0.06, q)) * (1 + (0.035 + 0.06 * q) * cos(f * 11 + q * 4)); return [MO.rx * k * sin(f), cy(q) + MO.ry * k * cos(f), mix(p[2] + 0.012, -0.24, q ** 0.95)]; }, wt = (q, f) => { const w = low(f) * (1 - 0.75 * q); return w <= 0 ? 2 : [2, C.JB, w]; }, sq = (q) => (p) => { const c = H([0, cy(q), 0]), k = 0.34 * min(1, q * 3.5); return [(c[0] - p[0]) * k, (c[1] - p[1]) * k, 0.03 * k, q * 8]; };
    { S.next(); const nq = K0(38, 20), n = K0(32, 16), g = []; for (let i = 0; i <= nq; i++) { const q = i / nq, fb = abs(sin(q * PI * 6.5)), row = []; for (let j = 0; j <= n; j++) { const f = (j / n) * TAU; row.push(v(H(thr(q, f)), 33, q, j / n, mix(1.0, 0.16, q ** 0.7) * (0.35 + 0.65 * fb ** 0.8), wt(q, f))); } g.push(row); } skin(g, () => H([0, MO.y, -4])); mv((p, s) => sq(s)(p)); }
    for (const [q, n, l] of lo ? [[0.17, 12, 0.10], [0.33, 9, 0.08]] : [[0.135, 17, 0.070], [0.29, 13, 0.066], [0.445, 10, 0.055], [0.60, 7, 0.042]]) for (let i = 0; i < n; i++) { const f = ((i + 0.5 * rnd()) / n) * TAU + q * 5, p = thr(q, f), m = sq(q)(H(p)); spike(H(p), hd([-sin(f), -0.8 * cos(f), 0.55 + 0.3 * rnd()]), l * mix(0.7, 1.2, rnd()), 0.0105, 34, wt(q, f), hd([-0.15 * l * sin(f), -0.15 * l * cos(f), -0.35 * l]), 5); mv(() => m); }
    // 面具下唇：一块勺子一样的托板，前面两瓣合起来罩住下排牙，边上一排倒钩、尖端各一根长钩
    const M = C.MASK; plate((u, w) => { const x = 2 * u - 1, h = mix(0.13, 0.30, w ** 0.8); return H([x * h, -1.075 - 0.055 * sin(PI * w) + 0.11 * x * x * w + 0.012 * cos(w * 40), mix(-0.14, 0.47, w)]); }, 16, 12, 0.028, 35, { b: M, ref: H([0, -0.80, 0.2]), ao: (u, w) => 0.5 + 0.5 * w }); mv();
    for (const sd of [1, -1]) { const b = sd > 0 ? C.PL : C.PR, f = (u, w) => { const a = mix(72, 1.5, u) * D2R, r = 0.350 * (1 + 0.13 * sin(PI * w) - 0.04 * w); return H([sd * sin(a) * r, mix(-1.135 + 0.05 * (1 - u), -0.835 - 0.05 * (1 - u) + 0.022 * sin(u * 17), w), 0.290 + cos(a) * r]); }; plate(f, 22, 13, 0.024, 35, { b, ref: H([0, -0.95, 0.25]), ao: (u, w) => 0.55 + 0.45 * sin(PI * w) }); mv();
      for (let i = 0; i < 7; i++) { const w = 0.06 + i * 0.14, p = f(0.985, w); spike(p, hd([-sd, 0.18, 0.15]), mix(0.10, 0.055, i / 6) * (i % 2 ? 0.7 : 1), 0.017, 36, b, [0, 0, 0], 6); } for (let i = 0; i < 6; i++) { const p = f(0.10 + i * 0.14, 0.97); spike(p, hd([sd * 0.15, 1, 0.12]), mix(0.05, 0.085, rnd()), 0.014, 36, b, [0, 0, 0], 6); }
      tube([[sd * 0.115, -0.900, 0.630], [sd * 0.120, -0.780, 0.705], [sd * 0.060, -0.665, 0.735], [sd * -0.055, -0.610, 0.690]].map(H), (t) => 0.034 * (1 - t) ** 0.7 + 0.001, 14, 8, 36, { b, up: [0, 0, 1] }); mv();
      // 嘴边的小触须：自己在动
      for (const [x, y, z, l, r, dy] of [[0.335, -0.560, 0.330, 0.42, 0.024, -0.5], [0.325, -0.700, 0.330, 0.34, 0.020, -0.75], [0.270, -0.800, 0.390, 0.27, 0.016, -0.9], [0.300, -0.440, 0.400, 0.24, 0.014, -0.15]]) { const p = [sd * x, y, z], d = V(sd * 0.55, dy, 0.65).normalize().multiplyScalar(l), e = V(sd * 0.9, 0.1, 0.35).normalize().multiplyScalar(l * 0.5), ph = rnd() * TAU; tube([p, [p[0] + d.x * 0.35 + e.x * 0.35, p[1] + d.y * 0.3, p[2] + d.z * 0.4], [p[0] + d.x * 0.7 + e.x * 0.5, p[1] + d.y * 0.75, p[2] + d.z * 0.85], [p[0] + d.x, p[1] + d.y * 0.95, p[2] + d.z * 1.25]].map(H), (t) => r * (1 - 0.72 * t) * (1 + 0.10 * cos(t * 75)) * (t > 0.99 ? 0.3 : 1), K0(18, 9), K0(7, 5), 41, { b: 2 }); mv((q, s) => [0.24 * l * s * s, 0.30 * l * s * s, 0.16 * l * s * s, ph]); } }
    // 嘴唇外面一圈肿起来的小疙瘩
    for (let i = 0; i < K0(22, 8); i++) { const f = rnd() * TAU, p = mo(f, 1.12, -0.01); boil(H(p), hd([sin(f) * 0.7, cos(f) * 0.6, 0.6]), mix(0.012, 0.030, rnd()), jb(f, C.JB)); }
  }

  // ───── 腿：关节肿起来流脓、断掉的刺 ─────
  if (GR.legs) for (const sd of [1, -1]) for (let i = 0; i < 3; i++) { const L = legOf(C, i, sd), R = L.r, kb = [L.B0, L.B0 + 1, 0.5], s1 = rnd() * 9;
    blob(L.k, [R * 1.24, R * 1.12, R * 1.24], 38, { b: kb, nu: 14, nv: 18, st: (d) => [0.10 + 0.16 * sin(d.x * 7 + s1) * sin(d.y * 6 + s1), 0.5], ao: () => 0.85, wave: (d) => 1 + 0.17 * sin(d.x * 5 + s1) * sin(d.y * 4.6 + s1 * 2) + 0.11 * sin(d.z * 8 + s1) }); mv((p) => [(p[0] - L.k[0]) * 0.05, (p[1] - L.k[1]) * 0.05, (p[2] - L.k[2]) * 0.05, s1]);
    for (let j = 0; j < K0(6, 3); j++) { const d = V(rnd() - 0.5, rnd() * 0.7 - 0.45, rnd() - 0.2).normalize(); boil([L.k[0] + d.x * R * 1.14, L.k[1] + d.y * R * 1.05, L.k[2] + d.z * R * 1.14], arr(d), R * mix(0.16, 0.38, rnd()), kb); }
    blob(L.a, [R * 0.98, R * 0.90, R * 0.98], 38, { b: [L.B0 + 1, L.B0 + 2, 0.5], nu: 9, nv: 12, st: () => [0.08, 0.5], ao: () => 0.8, wave: (d) => 1 + 0.10 * sin(d.x * 6 + s1) * sin(d.y * 7) }); mv();
    for (let j = 0; j < K0(L.big ? 5 : 3, 2); j++) { const t = 0.20 + 0.66 * rnd(), [p, n] = around(L.tib, t, mix(-2.6, -0.4, rnd()), L.tr(t) * 0.9), l = (L.big ? 0.13 : 0.07) * mix(0.7, 1.2, rnd()), q = l * 0.24; tube([p, off(p, V(), V(), V3(n), 0, 0, l * 0.6), off(p, V(), V(), V3([n[0], n[1] - 0.15, n[2]]), 0, 0, l)], (t) => q * (1.15 - 0.35 * t) * (t > 0.98 ? 0.05 : 1), 5, 7, 36, { b: L.B0 + 1, s: (t) => 1.5 + t }); mv(); } }

  // ───── 破掉的卵：虫钻出半个身体；还有几条在卵上面爬、几条会掉下来 ─────
  if (GR.eggs) {
    const out = (o) => V(o.c[0], o.c[1] - TAIL.y, 0).normalize(), E = C.eggs.filter((o) => o.kind === 0 && o.r > 0.10 && hypot(o.c[0], o.c[1] - TAIL.y) > 0.55 * C.CR((C.S0 - o.c[2]) / C.ORB_END));
    for (const o of C.eggs.filter((q) => q.kind === 3)) { const n = V3(o.o), [N, X, Y] = frame(o.o), r = o.r, a = rnd() * TAU, x = cos(a) * 0.5, y = sin(a) * 0.5, p = (u, w, h) => off(o.c, X, Y, N, u * r, w * r, h * r); for (let i = 0; i < (r > 0.2 ? 2 : 1); i++) { const k = i ? -1 : 1, q = i ? 0.75 : 1; grub([p(-x * 0.5 * k, -y * 0.5 * k, -0.25), p(x * 0.2 * k, y * 0.2 * k, 0.45), p(x * 1.0 * k, y * 1.0 * k, 1.05 * q), p(x * 2.0 * k, y * 2.0 * k, 1.15 * q), p(x * 2.5 * k, y * 2.5 * k, 0.75 * q)], min(0.066, r * 0.27) * q, o.b, r * 0.7); }
      const R = []; for (let i = 0; i <= 14; i++) { const b = (i / 14) * TAU; R.push(p(cos(b) * 0.88, sin(b) * 0.88, 0.40 + 0.10 * sin(b * 3 + a))); } tube(R, (t) => r * (0.11 + 0.05 * sin(t * 31 + a)), K0(22, 12), K0(6, 5), 39, { b: o.b, up: arr(n), ao: () => 0.9 }); mv(); }
    for (let i = 0; i < K0(26, 8) && E.length; i++) { const o = E[(rnd() * E.length) | 0], N = out(o), Z = V(0, 0, 1), T = N.clone().cross(Z), a = rnd() * TAU, d = T.multiplyScalar(cos(a)).addScaledVector(Z, sin(a)), e = N.clone().cross(d), r = o.r, L = [-1.15, -0.45, 0.35, 1.10].map((x, k) => { const u = x * 0.85, h = sqrt(max(0.05, 1.12 - u * u * 0.75)); return [0, 1, 2].map((m) => o.c[m] + (arr(d)[m] * u + arr(N)[m] * h + arr(e)[m] * 0.30 * (k % 2 ? 1 : -1)) * r); }); grub(L, min(0.050, r * 0.24) * mix(0.8, 1.2, rnd()), o.b, r * 0.20, 1); }
    for (let i = 0; i < K0(7, 3) && E.length; i++) { const o = E[(rnd() * E.length) | 0], N = out(o), r = 0.040 + 0.02 * rnd(), l = 0.34, q = (h, x) => [o.c[0] + N.x * (o.r * 0.7 + h) + x * 0.05, o.c[1] + N.y * (o.r * 0.7 + h), o.c[2] + x * 0.06]; const ph = (i + rnd()) / 7; grub([q(0, 0), q(l * 0.35, 1), q(l * 0.7, -1), q(l, 0.6)], r, o.b, 0, 0, 42, () => [-N.x * l * 1.1, -N.y * l * 1.1, 0, ph]); }
  }
  const g = S.done(); if (!G.length) return null; g.setAttribute('aMv', new THREE.Float32BufferAttribute(MV, 4)); return g;
}

// ───── 黏液：一条条的丝（永远把宽的那面转向镜头）和一片片的旧皮 ─────
//   aB＝另一头在哪；aS＝走到几成、左还右、多粗、垂多长；aT＝慢几拍、哪一种、晃多少、（桥＝原本多长／皮＝横向走到几成）
//   种类：0 往下垂的口水丝、1 两头都黏着的、2 旧皮、3 脚爪间的膜、4 脚底黏着地的、5 浓稠的脓
export function slimeGeometry(lo, C) {
  const PA = [], PB = [], SI = [], SW = [], AS = [], AT = [], I = [], GR = C.G, rnd = C.RNG(131), H = (p) => hp(...p), K0 = (n, m) => (lo ? m : n), { TAIL } = C, bw = (b) => (Array.isArray(b) ? b : [b, b, 0]), J = lo ? [0, 0.3, 0.62, 0.88, 0.925, 0.975, 1] : [0, 0.05, 0.14, 0.30, 0.48, 0.68, 0.88, 0.904, 0.923, 0.945, 0.967, 0.986, 1];
  const vert = (a, ba, b, bb, s, t) => { const x = bw(ba), y = bw(bb); PA.push(...a); PB.push(...b); SI.push(x[0], x[1], y[0], y[1]); SW.push(1 - x[2], x[2], 1 - y[2], y[2]); AS.push(...s); AT.push(...t); return PA.length / 3 - 1; };
  const line = (a, ba, b, bb, drop, w, kind, w2 = 0) => { const ph = rnd() * TAU, n0 = PA.length / 3; for (const s of J) for (const q of [-1, 1]) vert(a, ba, b, bb, [s, q, w, drop], [ph, kind, 1, w2]); for (let i = 0; i + 1 < J.length; i++) { const k = n0 + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } };
  const drip = (a, b, drop, w, kind = 0) => line(a, b, a, b, drop, w, kind), bridge = (a, ba, b, bb, sag, w) => line(a, ba, b, bb, sag, w, 1, hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1.05);
  // 一片皮：f(u, s) → [点, 骨头, 往下垂多长, 晃多少]
  const sheet = (f, nu, ns, kind = 2) => { const ph = rnd() * TAU, n0 = PA.length / 3; nu = lo ? max(3, nu >> 1) : nu; ns = lo ? max(3, ns >> 1) : ns; for (let i = 0; i <= nu; i++) for (let j = 0; j <= ns; j++) { const [p, b, d, h] = f(i / nu, j / ns); vert(p, b, p, b, [j / ns, 0, 0, d], [ph, kind, h, i / nu]); } for (let i = 0; i < nu; i++) for (let j = 0; j < ns; j++) { const a = n0 + i * (ns + 1) + j; I.push(a, a + ns + 1, a + 1, a + 1, a + ns + 1, a + ns + 2); } };

  if (GR.mouth) {
    for (let i = 0; i < K0(9, 5); i++) { const f = mix(-1.35, 1.35, (i + rnd() * 0.7) / 9), a = mo(f, 0.97, 0.03), b = mo(PI - f * mix(0.7, 1.1, rnd()), 0.97, 0.03); bridge(H(a), 2, H(b), C.JB, 0.02 + 0.05 * rnd(), mix(0.005, 0.014, rnd() ** 2)); }   // 上下排牙中间牵着的丝
    for (let i = 0; i < K0(7, 3); i++) { const f = mix(-1.2, 1.2, (i + rnd()) / 7); drip(H(mo(f, 0.99, 0.045)), 2, mix(0.20, 0.55, rnd()), mix(0.005, 0.010, rnd())); }
    for (const sd of [1, -1]) { const b = sd > 0 ? 3 : 4, pb = sd > 0 ? C.PL : C.PR; for (const [x, y, z, l] of [[0.085, -1.108, 0.95, 0.75], [0.115, -0.93, 0.955, 0.34], [0.235, -1.237, 0.80, 1.05], [0.335, -1.15, 0.90, 0.55], [0.43, -1.20, 0.775, 0.8]]) drip(H([x * sd, y, z]), b, l * mix(0.7, 1.25, rnd()), mix(0.007, 0.013, rnd()));
      bridge(H([sd * 0.47, -0.70, 0.71]), b, H(mo(1.75 * sd, 1.02, 0.02)), 2, 0.10, 0.013); bridge(H([sd * 0.42, -0.90, 0.86]), b, H([sd * 0.20, -0.86, 0.60]), pb, 0.12, 0.010); bridge(H([sd * 0.50, -0.56, 0.45]), b, H([sd * 0.335, -0.52, 0.36]), 2, 0.08, 0.012);
      drip(H([sd * -0.055, -0.61, 0.69]), pb, 0.45, 0.008); drip(H([sd * 0.22, -1.13, 0.56]), pb, 1.0 * mix(0.7, 1.2, rnd()), 0.014); drip(H([sd * 0.33, -1.10, 0.40]), pb, 0.6, 0.009); drip(H(mo(1.9 * sd, 1.05, 0.02)), C.JB, 0.8, 0.013); }
    drip(H([0.04, -1.13, 0.60]), C.MASK, 1.35, 0.017); drip(H([-0.10, -1.14, 0.45]), C.MASK, 0.8, 0.010); bridge(H([0.10, -0.90, 0.64]), C.PL, H([-0.10, -0.92, 0.64]), C.PR, 0.05, 0.012); bridge(H([0.06, -1.03, 0.65]), C.PL, H([-0.07, -1.01, 0.65]), C.PR, 0.04, 0.010);
    if (GR.eggs) { const e = TAIL.z - TAIL.n * TAIL.L + 0.12, tb = 4 + TAIL.n; drip([0, TAIL.y - 0.22, e - 1.13], tb, 0.95, 0.013); drip([0, TAIL.y - 0.05, e - 0.72], tb, 0.55, 0.010); for (const sd of [1, -1]) drip([0.10 * sd, TAIL.y - 0.04, e - 0.85], tb, 0.45, 0.009);   // 尾刺
    for (let i = 0; i < K0(16, 5); i++) { const t = rnd(), a = rnd() * TAU, z = mix(C.S0 - C.ORB_END, e, t), l = 0.45 * mix(0.5, 1, rnd()); drip([cos(a) * l, TAIL.y + sin(a) * l, z - 0.3 * l], C.tailB(z), mix(0.2, 0.7, rnd()), mix(0.006, 0.010, rnd())); } }
  }
  if (GR.eyes) for (const sd of [1, -1]) { const E = eyeAt(sd); for (let i = 0; i < K0(7, 3); i++) { const a = mix(125, 262, (i + 0.8 * rnd()) / 7) * D2R; drip(H(E(0.0, EYE.r[1] * 1.02 * cos(a), EYE.r[2] * 1.02 * sin(a))), 2, mix(0.10, 0.42, rnd()), mix(0.006, 0.013, rnd()), i % 3 === 1 ? 5 : 0); } }
  if (GR.eggs) {
    const L = C.eggs.filter((o) => hypot(o.c[0], o.c[1] - TAIL.y) > 0.4 * C.CR((C.S0 - o.c[2]) / C.ORB_END) && o.c[2] < 0), un = (o) => V(o.c[0], o.c[1] - TAIL.y, 0).normalize();
    for (let i = 0; i < K0(46, 14); i++) { const o = L[(rnd() * L.length) | 0], n = un(o); drip([o.c[0] + n.x * o.r * 0.5, o.c[1] + n.y * o.r * 0.5, o.c[2]], o.b, o.r + mix(0.25, 0.95, rnd() ** 1.5), mix(0.007, 0.018, rnd())); }
    let c = 0; for (let i = 0; i < 500 && c < K0(40, 10); i++) { const a = L[(rnd() * L.length) | 0], b = L[(rnd() * L.length) | 0], d = hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]); if (a === b || d > 0.9 || d < 0.25) continue; const p = un(a), q = un(b); if (p.dot(q) < 0.3) continue; bridge([a.c[0] + p.x * a.r * 0.9, a.c[1] + p.y * a.r * 0.9, a.c[2]], a.b, [b.c[0] + q.x * b.r * 0.9, b.c[1] + q.y * b.r * 0.9, b.c[2]], b.b, 0.05, mix(0.010, 0.022, rnd())); c++; }
    for (const o of C.eggs.filter((q) => q.kind === 3)) { const [N, X, Y] = frame(o.o); for (let i = 0; i < K0(4, 2); i++) { const a = rnd() * TAU; drip(off(o.c, X, Y, N, cos(a) * o.r * 0.9, sin(a) * o.r * 0.9, o.r * 0.35), o.b, mix(0.25, 0.8, rnd()), mix(0.020, 0.036, rnd()), 5); } }
  }
  for (const sd of [1, -1]) for (let i = 0; i < 3; i++) { const g = legOf(C, i, sd);
    if (GR.legs) {
      for (let j = 0; j < K0(5, 2); j++) { const a = rnd() * TAU, r = g.r * 1.2; drip([g.k[0] + cos(a) * r * 0.8, g.k[1] - g.r * 0.7, g.k[2] + sin(a) * r * 0.8], [g.B0, g.B0 + 1, 0.5], mix(0.15, 0.75, rnd()), mix(0.007, 0.016, rnd()), j % 3 === 0 ? 5 : 0); }
      for (let j = 0; j < K0(4, 1); j++) { const t = mix(0.2, 0.9, rnd()), [p] = around(g.fem, t, -PI / 2, g.fr(t) * 0.9); drip(p, g.B0, mix(0.12, 0.6, rnd()), mix(0.006, 0.012, rnd())); }
      // 脚爪之间的膜（像蹼，前缘往里凹、有破洞）；抬脚的时候脚底拉出黏丝
      const T = g.toes.map((_, j) => toeAt(g, j, sd)), n = g.toes.length - 1; for (let j = 0; j + 1 < n; j++) sheet((u, s) => { const t = s * 0.86 * (1 - 0.42 * sin(PI * u)), a = T[j].getPoint(t), b = T[j + 1].getPoint(t); return [[mix(a.x, b.x, u), mix(a.y, b.y, u) - 0.03 * sin(PI * u) * s, mix(a.z, b.z, u)], [g.B0 + 2, g.B0 + 3, ss(0.05, 0.3, t)], 0, 0.12 * sin(PI * u) * s]; }, 6, 6, 3);
      for (let j = 0; j < n; j++) { const p = T[j].getPoint(1); line([p.x, 0.03, p.z], g.B0 + 3, [p.x, 0, p.z], g.B0 + 3, 0, g.r * 0.10, 4); } line([g.pal[0], g.pal[1] - g.r * 0.5, g.pal[2]], g.B0 + 2, g.pal, g.B0 + 2, 0, g.r * 0.18, 4);
    }
    // 旧皮：包着大腿，绕过去、从下面垂下来
    if (GR.molt) for (const [t0, t1, len] of g.big ? [[0.13, 0.36, 0.80], [0.50, 0.74, 0.62], [0.80, 0.93, 0.42]] : [[0.24, 0.52, 0.42], [0.66, 0.86, 0.34]]) { const s1 = rnd() * 9, a1 = mix(100, 150, rnd()); sheet((u, s) => { const t = mix(t0, t1, u) + 0.02 * sin(s * 7 + s1), q = min(1, s / 0.42), a = mix(a1, -78, q) * D2R, [p] = around(g.fem, t, a, g.fr(t) * (1.10 + 0.10 * sin(u * 11 + s * 6 + s1)) + 0.012), h = max(0, (s - 0.42) / 0.58), L = len * (0.45 + 0.35 * sin(u * 5 + s1) ** 2 + 0.35 * sin(u * 13 + s1 * 2) ** 2); return [p, g.B0, h * L, h * L]; }, 12, 12); }
    if (GR.molt && g.big) { const s1 = rnd() * 9; sheet((u, s) => { const t = 0.16 + 0.10 * s, a = mix(-150, 60, u) * D2R, [p] = around(g.tib, t, a, g.tr(t) * (1.12 + 0.9 * s * s)); return [p, g.B0 + 1, 0.62 * s * s * (0.5 + 0.5 * sin(u * 9 + s1) ** 2), 0.5 * s * s]; }, 12, 7); } }
  if (GR.molt) {
    // 背甲两边、领子下面：垂在身体旁边的旧皮
    for (const sd of [1, -1]) { for (let k = 0; k < 3; k++) { const f = C.shieldF(k), s1 = rnd() * 9, len = [0.75, 0.95, 0.80][k]; sheet((u, s) => { const w = mix(0.15, 1, u), q = min(1, s / 0.35), p = f(mix(0.24, 0.0, q), w), h = max(0, (s - 0.35) / 0.65); return [[(abs(p[0]) + 0.03 + 0.10 * q) * sd, p[1] + 0.03, p[2]], C.tailB(p[2]), h * len * (0.45 + 0.55 * sin(u * 7 + s1) ** 2), h * 0.6]; }, 10, 11); }
      const s2 = rnd() * 9; sheet((u, s) => { const a = (90 + sd * mix(-30, -112, u)) * D2R, e = 0.30 * min(1, s / 0.3), h = max(0, (s - 0.3) / 0.7); return [[cos(a) * (0.46 + e), 2.29 + sin(a) * (0.46 + e), 1.10 - 0.08 * s], [0, 1, 0.4], h * 0.7 * (0.35 + 0.65 * sin(u * 8 + s2) ** 2), h * 0.6]; }, 14, 9); }
    // 一片还黏在右眼上缘
    { const E = eyeAt(-1), s1 = 2; sheet((u, s) => { const a = mix(-62, 48, u) * D2R, q = s * 0.75, c = cos(q * 1.25); return [H(E(EYE.r[0] * 1.03 * sin(q * 1.25) - 0.03 * (1 - s), EYE.r[1] * 1.035 * cos(a) * c, EYE.r[2] * 1.035 * sin(a) * c)), 2, 0.10 * s * s * s * sin(u * 9 + s1) ** 2, 0.06 * s * s]; }, 14, 8); }
  }
  if (GR.skin) for (let i = 0; i < K0(12, 4); i++) { const sd = i % 2 ? 1 : -1, z = 0.66 - rnd() * 1.5; drip([sd * mix(0.2, 0.55, rnd()), mix(1.66, 1.85, rnd()), z], C.tailB(z), mix(0.25, 0.85, rnd()), mix(0.008, 0.015, rnd())); }
  if (!I.length) return null; const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', PA, 3); F('aB', PB, 3); F('aS', AS, 4); F('aT', AT, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); F('skinWeight', SW, 4); g.setIndex(I); return g;
}

// ───────── 着色器 ─────────
export const goreV = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec4 aBug, aMv; uniform vec4 uKF; varying vec4 vBug; varying vec3 vBP, vP, vN; varying float vPh;
` + GBR + /* glsl */`
void main() {
  float k = aBug.x, t = uKF.w, ph = aMv.w, s = aBug.y, fall = 0.0; vec3 p0 = gBr(position);
  if (k < 30.5) p0 += aMv.xyz * sin(t * 2.6 + ph - s * 3.2) + aMv.yzx * 0.7 * sin(t * 1.9 + ph * 2.0 - s * 2.4);   // 虫：扭
  else if (k < 31.5) { float q = sin(t * (0.9 + 0.25 * sin(ph * 7.0)) + ph) + 0.35 * sin(t * 2.9 + ph * 3.0); p0 += aMv.xyz * (smoothstep(-0.2, 0.9, q) * 1.15 - 0.55 + 0.06 * sin(t * 11.0 + ph)) + aMv.yzx * 0.10 * sin(t * 4.0 + ph); }   // 孔里的虫头：伸一下、缩回去
  else if (k < 32.5 || (k > 37.5 && k < 38.5)) p0 += aMv.xyz * (0.5 + 0.5 * sin(t * 1.45 + ph)) + aMv.xyz * 0.8 * pow(0.5 + 0.5 * sin(t * 5.0 - ph * 0.2), 6.0);   // 肿起来的肉：跟着呼吸和心跳鼓
  else if (k < 34.5) { float q = 0.5 + 0.5 * sin(t * 1.8 - ph), g = pow(0.5 + 0.5 * sin(t * 0.63 - ph * 0.35), 5.0); p0 += aMv.xyz * (q * 0.75 + g * 0.8 - 0.15); }   // 喉咙：一圈圈往里吞
  else if (k > 40.5 && k < 41.5) p0 += vec3(aMv.x * sin(t * 2.1 + ph - s * 2.6), aMv.y * sin(t * 1.6 + ph * 1.7 - s * 3.0), aMv.z * sin(t * 2.7 + ph * 2.3 - s * 2.0));   // 触须
  else if (k > 41.5) { float c = fract(t * 0.055 + ph), g = 1.0 - smoothstep(0.0, 0.45, c); fall = max(0.0, c - 0.80) * 18.0; p0 += aMv.xyz * g + aMv.yzx * 0.16 * s * sin(t * 5.0 + ph * 40.0 - s * 4.0); }   // 慢慢钻出来，最后掉下去
  vec3 objectNormal = normal, transformed = p0;
  #ifdef USE_SKINNING
  { mat4 bx = getBoneMatrix(skinIndex.x), by = getBoneMatrix(skinIndex.y); vec4 q = bindMatrix * vec4(p0, 1.0); transformed = (bindMatrixInverse * (bx * q * skinWeight.x + by * q * skinWeight.y)).xyz; objectNormal = mat3(bindMatrixInverse) * (mat3(bx) * normal * skinWeight.x + mat3(by) * normal * skinWeight.y); }
  #endif
  transformed.y -= fall * fall * 1.7; vBug = aBug; vBP = position; vPh = ph; vec4 w = modelMatrix * vec4(transformed, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * objectNormal; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const goreF = (light, out, G = {}) => /* glsl */`
#include <common>
varying vec4 vBug; varying vec3 vBP, vP, vN; varying float vPh; uniform vec4 uKG;
` + GN + light + /* glsl */`
vec3 gBump(vec3 N, vec3 P, float h, float f) { vec3 a = dFdx(P), b = dFdy(P), R1 = cross(b, N), R2 = cross(N, a); float d = dot(a, R1) * f; vec3 g = (dFdx(h) * R1 + dFdy(h) * R2) * sign(d) / max(abs(d), 1e-12); g /= 1.0 + 0.85 * length(g); return normalize(N - g); }
void main() { kFM = 1.0;
  int k = int(floor(vBug.x + 0.5)); float s = vBug.y, t = vBug.z, T = uKF.w, ao = vBug.w, fc = gl_FrontFacing ? 1.0 : -1.0, R = 0.30, h = 0.0, F0 = 0.045, px = length(fwidth(vBP)), md = 1.0 - smoothstep(0.008, 0.035, px), sss = 0.0; vec3 bp = vBP, V = normalize(cameraPosition - vP), N = normalize(vN) * fc, c = vec3(0.3);
  float n1 = gN(bp * 9.0 + 3.0), n2 = gN(bp * 34.0 + 7.0), n3 = gN(bp * 95.0 + 1.0), hb = pow(0.5 + 0.5 * sin(T * 5.0), 6.0), vs = gS(0.055, 0.0, abs(gN(bp * 15.0 + 20.0 + 0.6 * n1) - 0.5));
  if (k == 30 || k == 42) {   // 虫：惨白、半透明，一节一节，里面一条黑黑的肠子；头是咖啡色的
    float sg = 0.5 + 0.5 * cos(s * 62.8), hd = gS(0.90, 0.96, s); c = mix(vec3(0.150, 0.112, 0.055), vec3(0.300, 0.262, 0.170), sg) * (0.82 + 0.30 * n2); c = mix(c, vec3(0.13, 0.085, 0.045), 0.55 * gS(0.55, 0.95, max(dot(N, V), 0.0)) * gS(0.03, 0.15, s) * gS(0.92, 0.70, s) * (0.6 + 0.4 * sin(s * 20.0 - T * 2.0))); c = mix(c, vec3(0.085, 0.032, 0.014), hd); R = 0.20; h = md * 0.002 * sg; sss = 0.45; }
  else if (k == 31) { float hd = gS(0.80, 0.90, s), mt = gS(0.965, 0.985, s); c = mix(vec3(0.300, 0.255, 0.150), vec3(0.430, 0.395, 0.290), n2) * (0.75 + 0.25 * cos(s * 34.0)); c = mix(c, vec3(0.115, 0.045, 0.016), hd); c = mix(c, vec3(0.008), mt); R = 0.17; sss = 0.4; }   // 孔里的虫头
  else if (k == 32) {   // 孔口：外面是死肉，边缘肿得发亮发白，里面烂红到黑
    vec3 dead = mix(vec3(0.150, 0.105, 0.072), vec3(0.085, 0.088, 0.050), n1) * (0.7 + 0.6 * n2), lip = mix(vec3(0.270, 0.110, 0.080), vec3(0.285, 0.205, 0.110), n2 * 0.9); dead = mix(dead, vec3(0.155, 0.055, 0.085), 0.65 * vs); c = mix(dead, lip, gS(1.0, 0.74, s) * gS(0.38, 0.62, s)); c = mix(c, vec3(0.120, 0.018, 0.016), gS(0.66, 0.44, s)); c = mix(c, vec3(0.014, 0.004, 0.004), gS(0.40, 0.12, s)); R = 0.20 + 0.16 * n2 * gS(0.8, 1.0, s); h = md * (0.006 * n2 + 0.005 * vs + 0.002 * sin(t * 88.0) * gS(0.45, 0.60, s) * gS(0.92, 0.80, s)); sss = 0.25; }
  else if (k == 33) {   // 喉咙：牙龈红的肉褶，越里面越紫黑，一条条直的皱
    float wr = 0.5 + 0.5 * sin(t * 150.0 + 4.0 * n1), fd = abs(sin(s * 20.42)); c = mix(vec3(0.105, 0.012, 0.016), vec3(0.370, 0.118, 0.098), fd * (0.50 + 0.55 * n2)); c = mix(c, vec3(0.360, 0.240, 0.150), 0.45 * gS(0.55, 0.78, n1) * fd); c = mix(c, vec3(0.130, 0.020, 0.060), 0.6 * vs + 0.35 * gS(0.25, 0.8, s)); h = md * (0.0055 * wr * fd + 0.0065 * n2) + 0.0012 * n3 * gS(0.02, 0.006, px); R = 0.19 + 0.14 * n2; sss = 0.35; }
  else if (k == 34) { c = mix(vec3(0.20, 0.055, 0.035), vec3(0.62, 0.51, 0.30), gS(0.05, 0.45, s)) * (0.8 + 0.3 * n2); R = 0.18; sss = 0.2; }
  else if (k == 35) {   // 面具下唇：泡烂的壳，边上露出肉
    float e = min(min(t, 1.0 - t), min(s, 1.0 - s)), cr = gS(0.050, 0.010, abs(gN(bp * 21.0 + 3.0) - 0.5)) * gS(0.42, 0.60, gN(bp * 8.0 + 9.0)); c = mix(vec3(0.075, 0.058, 0.032), vec3(0.310, 0.275, 0.175), gS(0.34, 0.66, 0.6 * n1 + 0.4 * n2)); c = mix(c, vec3(0.115, 0.045, 0.075), 0.5 * gS(0.58, 0.8, gN(bp * 6.0 + 40.0))); c = mix(c, vec3(0.330, 0.085, 0.070), max(cr, gS(0.055, 0.015, e))); if (fc < 0.0) c = vec3(0.34, 0.10, 0.09); c *= 0.70 + 0.55 * n3; R = 0.26 + 0.24 * n2; h = md * (0.012 * n1 + 0.0085 * n2 - 0.011 * cr) + 0.0022 * n3 * gS(0.02, 0.006, px);
    ${G.skin ? '' : 'c = mix(vec3(0.016, 0.050, 0.034), vec3(0.062, 0.140, 0.088), gS(0.34, 0.68, 0.65 * n1 + 0.35 * n2)); c = mix(c, vec3(0.115, 0.036, 0.018), gS(0.110, 0.030, e)); c = mix(c, vec3(0.030, 0.010, 0.006), gS(0.030, 0.008, e)); if (fc < 0.0) c = vec3(0.26, 0.075, 0.065) * (0.7 + 0.5 * n2); R = 0.20 + 0.14 * n2; h = md * 0.0045 * n1;'} }
  else if (k == 36) { if (s > 1.4) { c = mix(vec3(0.055, 0.034, 0.018), vec3(0.42, 0.30, 0.19), gS(2.42, 2.5, s)); c = mix(c, vec3(0.20, 0.03, 0.025), gS(2.485, 2.5, s) * n2); } else c = mix(vec3(0.030, 0.012, 0.007), vec3(0.36, 0.20, 0.075), gS(0.25, 1.0, s)) * (0.8 + 0.4 * n2); R = 0.20; }
  else if (k == 37) {   // 小眼睛：各看各的，偶尔眨一下
    vec3 e = vec3(s, t, 0.0); e.z = sqrt(max(0.0, 1.0 - dot(e, e))); float a = floor(T * 0.55 + vPh * 3.0), f = fract(T * 0.55 + vPh * 3.0); vec2 g0 = vec2(sin(a * 12.7 + vPh * 9.0), sin(a * 7.9 + vPh * 5.0)), g1 = vec2(sin((a + 1.0) * 12.7 + vPh * 9.0), sin((a + 1.0) * 7.9 + vPh * 5.0)); vec3 lk = normalize(vec3(mix(g0, g1, smoothstep(0.80, 0.92, f)) * vec2(0.50, 0.38), 1.0)); float d = acos(clamp(dot(e, lk), -1.0, 1.0)), hu = fract(vPh * 5.17);
    c = mix(vec3(0.52, 0.46, 0.30), vec3(0.46, 0.13, 0.085), gS(0.55, 1.10, d + 0.35 * gS(0.10, 0.0, abs(gN(vec3(e.xy * 5.0, vPh * 9.0)) - 0.5)))); vec3 ir = hu < 0.45 ? vec3(0.42, 0.25, 0.03) : hu < 0.75 ? vec3(0.13, 0.22, 0.09) : vec3(0.40, 0.42, 0.38); c = mix(c, ir * (0.6 + 0.8 * gN(vec3(atan(e.y - lk.y, e.x - lk.x) * 5.0, d * 3.0, vPh))), gS(0.62, 0.56, d)); c = mix(c, vec3(0.004), gS(0.27, 0.22, d) * (hu < 0.75 ? 1.0 : 0.35)); c *= 1.0 - 0.6 * gS(0.05, 0.0, abs(d - 0.59));
    float bl = pow(0.5 + 0.5 * sin(T * 0.83 + vPh * 11.0), 40.0), op = mix(0.62, -0.05, bl), ld = gS(op, op + 0.05, abs(t + 0.10 * sin(vPh))); c = mix(c, vec3(0.36, 0.145, 0.105) * (0.8 + 0.4 * n2), ld); R = mix(0.06, 0.28, ld); F0 = 0.06; }
  else if (k == 38) {   // 肿起来的肉：发红、发亮，尖端一颗脓
    float n4 = gN(bp * 5.0 + 11.0); c = mix(vec3(0.125, 0.036, 0.030), vec3(0.265, 0.135, 0.092), n1 * 0.6 + 0.5 * n2); c = mix(c, vec3(0.170, 0.158, 0.105) * (0.6 + 0.7 * n2), 0.85 * gS(0.42, 0.62, n4 + 0.3 * (n2 - 0.5)) * gS(0.4, 0.2, s)); c = mix(c, vec3(0.095, 0.022, 0.052), 0.75 * vs * (0.6 + 0.6 * hb)); c = mix(c, vec3(0.430, 0.350, 0.130), gS(0.42, 0.85, s)); c = mix(c, vec3(0.290, 0.215, 0.085), 0.55 * gS(0.60, 0.74, n1)); R = 0.17 + 0.12 * n2; h = md * (0.006 * n2 + 0.008 * n1 + 0.007 * vs * (0.6 + hb)) + 0.0014 * n3 * gS(0.02, 0.006, px); sss = 0.20; }
  else if (k == 39) { c = mix(vec3(0.210, 0.150, 0.034), vec3(0.330, 0.270, 0.110), n1); c = mix(c, vec3(0.26, 0.05, 0.03), 0.6 * gS(0.6, 0.75, gN(bp * 22.0))); R = 0.12; sss = 0.35; h = md * 0.004 * n1; }
  else if (k == 40) { float rd = 0.5 + 0.5 * sin(t * 56.5 + 2.0 * n1); c = mix(vec3(0.140, 0.125, 0.085), vec3(0.400, 0.385, 0.310), rd * (0.5 + 0.5 * n2)); c = mix(c, vec3(0.060, 0.085, 0.025), 0.6 * gS(0.50, 0.70, gN(bp * 14.0 + 30.0))); c = mix(c, vec3(0.018, 0.012, 0.010), gS(0.40, 0.18, s)); R = 0.62 - 0.25 * n1; h = md * 0.004 * rd * gS(0.45, 0.6, s); }
  else { c = mix(vec3(0.165, 0.070, 0.058), vec3(0.255, 0.170, 0.115), (0.5 + 0.5 * cos(s * 75.0)) * (0.4 + 0.8 * n2)); c = mix(c, vec3(0.080, 0.018, 0.032), 0.7 * gS(0.45, 1.0, s)); R = 0.18; sss = 0.25; h = md * 0.003 * n2; }   // 嘴边的小触须
  c *= 0.30 + 0.70 * ao; N = gBump(N, vP, h * 3.0, 1.0); { vec3 dn = fwidth(N); R = sqrt(R * R + min(0.40 * dot(dn, dn), 0.30)); }
  vec3 o = kLit(vP, N, V, c, R, F0, clamp(ao, 0.0, 1.0)); float nv = clamp(dot(N, V), 0.0, 1.0); o += c * sss * (lairAmb() * (1.2 - nv) + vec3(0.07, 0.10, 0.11) * pow(1.0 - nv, 2.0)) * ao;   // 肉会透一点光
  o = mix(o, vec3(1.6, 1.8, 2.0), uKG.w); gl_FragColor = vec4(kFog(gTone(o), vP), 1.0);
  ` + out + `
}`;

export const slimeV = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec3 aB; attribute vec4 aS, aT; uniform vec4 uKF; uniform vec3 uSw; varying vec3 vP, vSd, vBP; varying vec4 vS, vT; varying float vFa;
` + GBR + /* glsl */`
void main() {
  float s = aS.x, t = uKF.w, ph = aT.x, k = aT.y, w = aS.z, drop = aS.w, gs = length(modelMatrix[0].xyz), hg = 0.0; vec4 a = vec4(gBr(position), 1.0), b = vec4(gBr(aB), 1.0); vFa = 1.0;
  #ifdef USE_SKINNING
  a = bindMatrixInverse * ((getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y) * (bindMatrix * a)); b = bindMatrixInverse * ((getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w) * (bindMatrix * b));
  #endif
  vec3 p = a.xyz, T = vec3(0.0, -1.0, 0.0);
  if (k < 0.5 || k > 4.5) {   // 往下垂：慢慢拉长又缩回去，中间有一颗往下滑的珠子，最下面一滴
    float th = k > 4.5 ? 1.0 : 0.0, st = 1.0 + 0.30 * sin(t * 0.55 + ph) + 0.10 * sin(t * 1.7 + ph * 2.0), bd = fract(t * 0.10 + ph * 0.7); p.y -= drop * st * s; hg = drop * s * s; float e = (s - 0.945) / 0.055; w *= mix(1.0, mix(0.30, 0.55, th), smoothstep(0.0, 0.45, s)) + 1.3 * exp(-s * 30.0) + 1.0 * exp(-(s - bd) * (s - bd) * 169.0) * smoothstep(0.0, 0.1, bd) + min(2.3, 0.050 * drop / max(aS.z, 1e-4)) * sqrt(max(0.0, 1.0 - e * e)); w *= 1.0 - step(0.995, s); w /= mix(1.0, st, 0.5); }
  else if (k < 1.5) { vec3 d = b.xyz - a.xyz; float L = length(d), q = clamp(aT.w / max(L, 1e-3), 0.25, 1.35), u = abs(2.0 * s - 1.0), bj = fract(t * 0.13 + ph); p = mix(a.xyz, b.xyz, s); p.y -= drop * 4.0 * s * (1.0 - s) * q; hg = drop * 2.0 * s * (1.0 - s); T = d / max(L, 1e-3); w *= q * (0.42 + 0.7 * u * u * u * u * u * u * u * u + 0.9 * exp(-(s - bj) * (s - bj) * 121.0)); }   // 两头黏着：拉越长越细
  else if (k < 3.5) { p.y -= drop * (1.0 + 0.05 * sin(t * 0.8 + ph)); hg = aT.z; p.xz += (k < 2.5 ? 0.045 : 0.02) * min(1.0, hg * 5.0) * vec2(sin(aT.w * 9.0 + s * 6.0 + t * 1.1 + ph), cos(aT.w * 7.0 - s * 5.0 + t * 0.9 + ph)); }   // 旧皮、膜
  else { float h = a.y - uKF.z; p.y = mix(a.y, min(a.y, uKF.z), s); vFa = smoothstep(0.03, 0.10, h) * smoothstep(1.05, 0.55, h); w *= vFa * (0.22 + 1.5 * pow(abs(2.0 * s - 1.0), 3.0)) * mix(1.6, 0.6, smoothstep(0.1, 0.9, h)); }   // 脚底拉丝，拉太长就断
  p.xz += hg * 0.12 * vec2(sin(t * 1.3 + ph + s * 2.0), cos(t * 1.07 + ph * 1.7 + s * 1.5)); p += uSw * hg;
  vec4 q = modelMatrix * vec4(p, 1.0); vec3 to = cameraPosition - q.xyz; float ds = length(to), wm = ds * 0.00050; w *= gs * (k > 4.5 ? 0.95 : 1.4); vSd = cross(mat3(modelMatrix) * T, to / ds); vSd /= max(length(vSd), 1e-3); if (aS.y != 0.0) { if (w > 0.0) { vFa *= min(1.0, w / wm); w = max(w, wm); } q.xyz += vSd * aS.y * w; }
  vS = aS; vT = aT; vBP = position; vP = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`;
export const slimeF = (light, out) => /* glsl */`
#include <common>
varying vec3 vP, vSd, vBP; varying vec4 vS, vT; varying float vFa; uniform vec4 uKG;
` + GN + light + /* glsl */`
void main() { kFM = 1.0;
  vec3 V = normalize(cameraPosition - vP), N, c; float k = vT.y, s = vS.x, al, R = 0.10, F0 = 0.08, thr = 0.0, gn = 0.35; bool sh = k > 1.5 && k < 3.5;
  if (sh) { N = normalize(cross(dFdx(vP), dFdy(vP)) + 1e-9); if (dot(N, V) < 0.0) N = -N; float u = vT.w; vec3 q = vec3(u * 9.0, s * 9.0, vT.x * 3.0); float n1 = gN(q), n2 = gN(q * 3.7 + 9.0), e = min(u, 1.0 - u);
    N = normalize(N + 0.75 * (vec3(gN(q * 2.1 + 4.0), gN(q * 2.1 + 14.0), gN(q * 2.1 + 24.0)) - 0.5)); float vn = gS(0.05, 0.0, abs(gN(vec3(u * 7.0, s * 3.5, vT.x)) - 0.5));
    if (k < 2.5) { float tear = 0.55 * n1 + 0.45 * n2 - 0.60 * gS(0.45, 1.05, s) - 0.30 * gS(0.07, 0.0, e) + 0.28; if (tear < 0.20) discard; float rim = gS(0.27, 0.20, tear); c = mix(vec3(0.225, 0.190, 0.105), vec3(0.120, 0.078, 0.040), n2); c = mix(c, vec3(0.080, 0.032, 0.028), 0.65 * vn); c = mix(c, vec3(0.310, 0.265, 0.165), rim * 0.6); al = 0.46 + 0.30 * n2 + 0.22 * rim + 0.18 * vn; R = 0.30; }   // 旧皮：下缘和两边撕破
    else { if (n1 * 0.6 + n2 * 0.4 < 0.36 * gS(0.25, 0.9, s)) discard; c = mix(vec3(0.300, 0.115, 0.095), vec3(0.330, 0.240, 0.150), n1); c = mix(c, vec3(0.130, 0.020, 0.040), vn); al = 0.50 + 0.35 * vn + 0.2 * s; R = 0.16; }
    F0 = 0.05; thr = 1.0; }
  else { float x = clamp(vS.y, -1.0, 1.0), z = sqrt(max(0.0, 1.0 - x * x)); N = normalize(normalize(vSd) * x + V * z); bool pus = k > 4.5; c = pus ? mix(vec3(0.060, 0.034, 0.008), vec3(0.260, 0.195, 0.062), z * z) : vec3(0.185, 0.180, 0.115); al = pus ? 0.90 : 0.20 + 0.55 * (1.0 - z);   // 口水：边上看得到、中间透过去
    if (pus) { R = 0.16; F0 = 0.05; } gn = 0.8; }
  vec3 L = kLit(vP, N, V, c, R, F0, 1.0) * (sh ? 1.0 : 1.35) + c * (lairAmb() * 0.8 + kEnv(-V, 0.7) * 1.6 * thr); float g = max(L.r, max(L.g, L.b)); al = clamp(al + gn * g, 0.0, 0.97) * vFa; gl_FragColor = vec4(kFog(mix(gTone(L), vec3(1.6, 1.8, 2.0), uKG.w), vP), al);
  ` + out + `
}`;

// 甲壳的颜色（泡烂的指甲）＋其他部位；开了 skin 就整段换掉 bugbody.js 的 BODY_COLOR，编译反而比较快
export const GROSS_COLOR = (GR) => /* glsl */`
int bk = int(floor(vBug.x + 0.5)); vec3 bp = vBP, bC = vec3(0.1); float bs = vBug.y, bt = vBug.z, bao = vBug.w, bR = 0.32, bCc = 0.0, bIr = 0.0, bHt = 0.0, bEm = 0.0, gwet = 1.0;
float bpx = length(fwidth(bp)), bfine = 1.0 - smoothstep(0.0012, 0.0050, bpx), md = 1.0 - smoothstep(0.004, 0.016, bpx), hb = pow(0.5 + 0.5 * sin(uKF.w * 5.0 + vBP.z * 2.0), 6.0);
{ vec3 wq = bp + 0.020 * (vec3(bgN(bp * 19.0), bgN(bp * 19.0 + 31.0), bgN(bp * 19.0 + 57.0)) - 0.5); float n1 = bgN(wq * 13.0 + 2.3), n2 = bgN(wq * 38.0 + 5.1), n3 = bgN(bp * 112.0 + 1.7);
  if (bk == 10) { float st = bgN(vec3(bt * 30.0, bs * 5.0, 3.0)); bC = mix(vec3(0.014, 0.010, 0.008), vec3(0.070, 0.044, 0.022), st * 0.8) * (0.6 + 0.8 * n2); bC = mix(bC, vec3(0.290, 0.230, 0.120), bgS(0.60, 1.0, bs + 0.30 * (st - 0.5))); float ck = bgS(0.040, 0.0, abs(bgN(wq * 24.0 + 6.0) - 0.5)) * bgS(0.46, 0.62, n1), gr = bgS(0.52, 0.70, bgN(bp * vec3(13.0, 13.0, 13.0) + 44.0) * 0.6 + 0.4 * n2); bC = mix(bC, vec3(0.115, 0.090, 0.050) * (0.5 + n3), 0.75 * gr); bC = mix(bC, vec3(0.120, 0.022, 0.016), 0.85 * ck); bR = 0.26 + 0.34 * gr + 0.16 * n2; bLm = md * (0.0022 * st + 0.0110 * n2 + 0.0060 * gr - 0.0160 * ck) + 0.004 * (1.0 - bgS(0.0020, 0.0070, bpx)) * n3; }
  else if (bk == 11) { bC = mix(vec3(0.020, 0.014, 0.009), vec3(0.200, 0.155, 0.085), bgS(0.25, 1.0, bs)); bR = 0.26; }   // 毛：湿的
  else if (bk == 14) { bR = 0.09; bC = vec3(0.05); }
  else if (bk == 15) { float sg = fract(bs * 16.0); bC = mix(vec3(0.034, 0.016, 0.012), vec3(0.160, 0.095, 0.058), n3 * 0.6 + 0.4 * n2); bC = mix(bC, vec3(0.200, 0.085, 0.060), 0.6 * bgS(0.80, 0.97, sg)); bR = 0.34; }
  else if (bk == 16) { bC = mix(vec3(0.165, 0.030, 0.030), vec3(0.340, 0.125, 0.098), n2); bC = mix(bC, vec3(0.150, 0.025, 0.055), 0.5 * bgS(0.55, 0.75, n1)); bR = 0.20; bLm = 3.0 * md * (0.0030 * n2 + 0.0008 * n3); }   // 牙龈
  else if (bk == 17) { float st = bgN(vec3(bt * 24.0, bs * 3.0, 2.0)); bC = mix(vec3(0.120, 0.034, 0.020), vec3(0.470, 0.350, 0.170), bgS(0.03, 0.38, bs + 0.20 * (st - 0.5))); bC = mix(bC, vec3(0.640, 0.560, 0.380), 0.75 * bgS(0.5, 1.0, bs)); bC = mix(bC, vec3(0.110, 0.070, 0.030), 0.65 * bgS(0.60, 0.80, bgN(bp * 45.0 + 8.0)) * bgS(0.75, 0.3, bs)); bC *= 0.75 + 0.35 * st; bR = 0.20; }   // 牙：发黄、蛀掉
  else if (bk == 6) { bC = mix(vec3(0.080, 0.030, 0.026), vec3(0.230, 0.115, 0.080), 0.6 * n2 + 0.5 * n1); bC = mix(bC, vec3(0.170, 0.160, 0.110), 0.6 * bgS(0.5, 0.7, n1)); bR = 0.26 + 0.2 * n2; bLm = md * (0.016 * n2 + 0.018 * n1); }   // 关节的软肉
  else if (bk == 18) { bC = vec3(0.30, 0.32, 0.20); bR = 0.10; }
  else {   // 甲壳、骨头、脸甲
    bool pl = bk == 7 || bk == 8, lg = bk == 12; if (pl && bt > 0.992 - 0.20 * n2 * n1 - 0.05 * n3) discard;   // 甲片后缘烂得参差不齐
    float a1 = 0.55 * n1 + 0.45 * n2, w1 = bgN(bp * 5.0 + 19.0); vec3 pale = mix(vec3(0.285, 0.250, 0.165), vec3(0.205, 0.205, 0.140), n3), gg = vec3(0.070, 0.082, 0.044), br = vec3(0.050, 0.031, 0.017);
    bC = mix(gg * (0.40 + 1.2 * n3), pale * (0.50 + 0.55 * n2 + 0.45 * n3), bgS(0.32, 0.58, a1 + 0.35 * (w1 - 0.5))); bC = mix(bC, br * (0.5 + 1.0 * n3), 0.88 * bgS(0.54, 0.72, bgN(bp * 17.0 + 9.0) * 0.6 + 0.4 * n2)); bC = mix(bC, vec3(0.092, 0.040, 0.070), 0.62 * bgS(0.55, 0.78, w1));   // 尸白、灰绿、暗褐、淤血
    float rg = abs(bgN(wq * vec3(31.0, 23.0, 31.0) + 11.0) - 0.5), ck = bgS(0.055, 0.012, rg) * bgS(0.44, 0.60, bgN(bp * 11.0 + 21.0)), sn = bgN(wq * 19.0 + 40.0) + 0.10 * (n3 - 0.5), sr = bgS(0.735, 0.770, sn), fl = max(ck, sr), lip = bgS(0.0, 0.5, ck) * bgS(1.0, 0.5, ck) + bgS(0.645, 0.72, sn) * (1.0 - sr);   // 裂缝、整块掉掉的地方；lip＝边缘翘起来
    float vs = bgS(0.055, 0.0, abs(bgN(wq * 15.0 + 70.0) - 0.5)) * bgS(0.47, 0.62, bgN(bp * 6.0 + 33.0)), vf = bgS(0.10, 0.0, abs(bgN(wq * 52.0 + 80.0) - 0.5));   // 皮下面鼓起来的血管；肉上面的细血丝
    vec3 flesh = mix(vec3(0.085, 0.014, 0.015), vec3(0.290, 0.105, 0.078), n2 * 0.7 + 0.5 * n3); flesh = mix(flesh, vec3(0.330, 0.230, 0.115), 0.55 * bgS(0.60, 0.76, bgN(wq * 27.0 + 3.0))); flesh = mix(flesh, vec3(0.055, 0.006, 0.018), 0.6 * vf); flesh *= 0.80 + 0.45 * hb;
    bC = mix(bC, mix(vec3(0.070, 0.028, 0.055), vec3(0.120, 0.024, 0.032), hb), 0.65 * vs * (1.0 - fl)); bC = mix(bC, vec3(0.330, 0.300, 0.205), 0.50 * clamp(lip, 0.0, 1.0)); bC = mix(bC, flesh, fl); if (pl) bC = mix(bC, vec3(0.330, 0.280, 0.175) * (0.5 + 0.8 * n3), 0.55 * bgS(0.72, 0.92, bt));
    if (lg) bC = mix(bC, vec3(0.240, 0.090, 0.070), 0.50 * bgS(0.10, 0.0, min(bs, 1.0 - bs)));
    float up = normalize(vN).y, ms = bgS(0.10, 0.70, up) * bgS(0.50, 0.66, a1) * (1.0 - fl); bC = mix(bC, mix(vec3(0.022, 0.036, 0.008), vec3(0.075, 0.100, 0.022), n3), 0.80 * ms);   // 朝上的地方长青苔
    bR = mix(mix(0.46 + 0.20 * n3, 0.88, ms), 0.17, fl); gwet = 1.0 - 0.7 * ms; bLm = 3.0 * (md * (0.0070 * n1 + 0.0062 * n2 + 0.0045 * bgS(0.60, 0.72, sn) - 0.0080 * bgS(0.70, 0.80, sn) - 0.0055 * bgS(0.10, 0.0, rg) * bgS(0.44, 0.60, bgN(bp * 11.0 + 21.0)) + vs * (0.0030 + 0.0045 * hb) + fl * 0.0016 * vf) + (1.0 - bgS(0.0020, 0.0070, bpx)) * (0.0026 + 0.0014 * ms) * n3); }
  bC *= 0.32 + 0.68 * bao; }
diffuseColor.rgb = bC;
`;
// 复眼：一部分白内障、红血丝从眼眶爬进来、左眼破掉凹一块（接在 HEAD_EYE 后面）
export const GROSS_EYE = /* glsl */`
  if (bk == 14) { vec3 ed = vec3(cos(vBug.z) * cos(vBug.y), sin(vBug.z), cos(vBug.z) * sin(vBug.y)), dc = vec3(${(Math.cos(0.30) * Math.cos(0.62)).toFixed(4)}, ${Math.sin(0.30).toFixed(4)}, ${(Math.cos(0.30) * Math.sin(0.62)).toFixed(4)}); float lf = step(0.0, vBP.x), e1 = bgN(bp * 9.0 + 5.0), e2 = bgN(bp * 30.0 + 2.0), dr = acos(clamp(dot(ed, dc), -1.0, 1.0)) * (1.0 + 0.34 * (e2 - 0.5) + 0.75 * (e1 - 0.5)), dt = lf * bgS(0.33, 0.27, dr);
    float cat = bgS(0.50, 0.74, 0.70 * e1 + 0.30 * e2 + (1.0 - lf) * 0.20 * bgS(-0.5, 0.6, ed.y + 0.4 * ed.z)), th = bgS(0.05, 0.0, abs(bgN(bp * vec3(17.0) + 60.0) - 0.5)), rim = bgS(0.62, 0.10, ed.x), ck = lf * bgS(0.75, 0.33, dr) * bgS(0.10, 0.0, abs(sin(atan(ed.y - dc.y, ed.z - dc.z) * 4.5 + 3.0 * e2)) - 0.02); vec3 N0 = normalize(vN) * faceDirection;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.215, 0.230, 0.190) * (0.60 + 0.7 * e2), 0.82 * cat); normal = normalize(mix(normal, N0, 0.7 * cat)); eyeAdd *= 1.0 - 0.75 * cat; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.200, 0.022, 0.018), 0.85 * th * clamp(rim + 0.35 * cat, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.170, 0.050, 0.035), 0.55 * rim * rim);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.24, 0.19), 0.6 * ck * (1.0 - dt)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.010, 0.002, 0.003), vec3(0.190, 0.040, 0.030), e2 * bgS(0.10, 0.30, dr) + 0.25 * bgS(0.62, 0.75, e2)), dt); eyeAdd *= 1.0 - 0.9 * dt; normal = normalize(mix(normal, bgBump(N0, vP, 0.11 * e2 * dt, faceDirection), dt)); eyeR = mix(0.09, 0.17, max(cat, dt)); }
`;
