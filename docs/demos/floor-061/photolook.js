// photolook.js — 拍照模式的滤镜（2026-12-25）
//   每一种滤镜＝一个「颜色进、颜色出」的函式，先算成 24×24×24 的对照表，显卡照表换颜色，所以再复杂的调法都一样快。
//   颜色在 OKLab 里调：改颜色的时候亮度不会乱跳，天空、皮肤不会一块一块断开。
//   另外每种自带几样「底片的味道」：soft 柔光、hal 亮灯边上的红晕、grain 颗粒、vig 四角压暗多少
import * as THREE from 'three';

const N = 24, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
// sRGB ↔ OKLab
function toLab(r, g, b) {
  r = lin(r); g = lin(g); b = lin(b); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function toRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}
// 超出萤幕能显示的颜色：往灰色收，不要硬切（硬切会变色）
function fit(L, a, b) {
  let c = toRgb(L, a, b); if (Math.min(...c) >= -1e-4 && Math.max(...c) <= 1.0001) return c; let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; c = toRgb(L, a * m, b * m); if (Math.min(...c) >= -1e-4 && Math.max(...c) <= 1.0001) lo = m; else hi = m; } return toRgb(L, a * lo, b * lo);
}
const PI2 = Math.PI * 2, near = (h, c, w) => { let d = Math.abs(h - c); if (d > Math.PI) d = PI2 - d; return ss(w, 0, d); };   // 这个颜色离 c 那个色相多近（1＝就是）
const HUE = { red: 0.5, skin: 0.95, gold: 1.45, leaf: 2.25, cyan: 3.4, sky: 4.35, pink: 6.0 };   // OKLab 里各种颜色的角度

// 一组数字 → 一个调色函式。每一项都可以不写
//   con 对比、mid 以多亮为中心、fade 黑色抬多高、top 白色压多低、gam 整体亮暗；sat 鲜艳、vib 只加淡的颜色；
//   sh / hi 暗的地方、亮的地方染什么颜色 [a, b]；hue 单独改某种颜色 { 名字: [转几度, 鲜艳倍数, 亮度加多少] }；bw 黑白 [红, 绿, 蓝 各看几成]；tint 黑白以后染的颜色
const grade = (o) => (r, g, b) => {
  let [L, A, B] = toLab(r, g, b);
  if (o.bw) { const y = clamp(o.bw[0] * lin(r) + o.bw[1] * lin(g) + o.bw[2] * lin(b)); L = Math.cbrt(y); A = B = 0; }
  let C = Math.hypot(A, B), h = Math.atan2(B, A); if (h < 0) h += PI2;
  if (o.hue && C > 1e-5) { let dh = 0, ms = 1, dl = 0; const w = ss(0.012, 0.06, C); for (const k in o.hue) { const q = o.hue[k], n = near(h, HUE[k], 0.95) * w; dh += (q[0] * Math.PI / 180) * n; ms *= mix(1, q[1], n); dl += (q[2] || 0) * n * Math.min(1, C * 7); } h += dh; C *= ms; L = clamp(L + dl); }
  if (o.gam) L = Math.pow(L, o.gam);
  if (o.con) { const m = o.mid || 0.55, x = L - m, k = o.con; L = k > 0 ? m + (x * (1 + k)) / (1 + k * Math.abs(x) / (x > 0 ? 1 - m : m)) : m + x * (1 + k); }
  L = (o.fade || 0) + L * ((o.top || 1) - (o.fade || 0));
  C *= (o.sat ?? 1); if (o.vib) C *= 1 + o.vib * (1 - ss(0.04, 0.2, C));
  A = Math.cos(h) * C; B = Math.sin(h) * C;
  if (o.sh) { const k = 1 - ss(0.12, 0.62, L); A += o.sh[0] * k; B += o.sh[1] * k; }
  if (o.hi) { const k = ss(0.45, 0.95, L) * (1 - 0.55 * ss(0.93, 1, L)); A += o.hi[0] * k; B += o.hi[1] * k; }
  if (o.tint) { const k = 4 * L * (1 - L) * 0.6 + 0.4 * (1 - L); A += o.tint[0] * k; B += o.tint[1] * k; }
  return fit(clamp(L), A, B).map((v) => clamp(enc(clamp(v))));
};

export const LOOKS = [   // [代号, 中文, 英文, 调色（null＝不动）, 底片的味道]
  ['raw', '原色', 'Natural', null, {}],
  ['clear', '晴空', 'Clear sky', { gam: 0.88, con: 0.1, vib: 0.3, sat: 1.04, sh: [-0.002, -0.012], hi: [-0.002, 0.004], hue: { sky: [-7, 1.14, 0.02], leaf: [8, 1.02, 0.03], skin: [0, 0.96, 0.02] } }, { soft: 0.08 }],
  ['anime', '動畫', 'Anime', { gam: 0.84, con: 0.22, mid: 0.6, fade: 0.05, vib: 0.42, sat: 1.12, sh: [0.012, -0.034], hi: [0.004, 0.018], hue: { sky: [-5, 1.18, 0.02], leaf: [-3, 1.08, 0.04], red: [3, 1.1, 0.01], skin: [4, 1, 0.03] } }, { soft: 0.22 }],
  ['airy', '空氣感', 'Airy', { gam: 0.74, con: -0.12, fade: 0.09, top: 1, sat: 0.84, sh: [-0.012, -0.014], hi: [0.001, 0.006], hue: { leaf: [12, 0.78, 0.05], sky: [-12, 0.92, 0.04], skin: [0, 1.04, 0.02] } }, { soft: 0.26, vig: -0.7 }],
  ['film', '底片', 'Film', { con: 0.14, fade: 0.07, top: 0.965, sat: 0.9, sh: [-0.01, 0.004], hi: [0.008, 0.022], hue: { leaf: [-10, 0.82, -0.01], sky: [-10, 0.84, 0], red: [5, 1.06, 0], skin: [3, 1.06, 0.01] } }, { grain: 0.4, hal: 0.45, soft: 0.05 }],
  ['cine', '電影', 'Cinema', { con: 0.3, mid: 0.5, fade: 0.025, sat: 0.94, sh: [-0.024, -0.026], hi: [0.016, 0.034], hue: { sky: [-18, 0.94, -0.01], leaf: [-14, 0.72, -0.02], skin: [-2, 1.12, 0.01] } }, { hal: 0.3, grain: 0.18, vig: 0.35 }],
  ['gold', '金色時光', 'Golden hour', { gam: 0.93, con: 0.08, fade: 0.03, vib: 0.14, sh: [0.014, 0.004], hi: [0.03, 0.054], hue: { sky: [-26, 0.62, 0.01], leaf: [-12, 0.92, 0.02], skin: [2, 1.08, 0.02] } }, { soft: 0.28, hal: 0.2 }],
  ['rose', '櫻色', 'Rose', { gam: 0.88, con: 0.02, fade: 0.05, sat: 0.92, sh: [0.016, -0.026], hi: [0.026, 0.004], hue: { sky: [16, 0.9, 0.02], leaf: [18, 0.62, 0.03], red: [-8, 1.08, 0.02], skin: [-4, 1.02, 0.02] } }, { soft: 0.3 }],
  ['moon', '月夜', 'Moonlit', { gam: 1.1, con: 0.2, mid: 0.45, sat: 0.72, sh: [-0.008, -0.05], hi: [-0.012, -0.02], hue: { gold: [0, 1.25, 0.02], skin: [0, 1.15, 0.02], leaf: [22, 0.6, -0.01] } }, { vig: 0.3, soft: 0.14 }],
  ['dream', '夢幻', 'Dreamy', { gam: 0.86, con: -0.04, fade: 0.06, vib: 0.2, sat: 1.0, sh: [0.012, -0.02], hi: [0.01, 0.012], hue: { sky: [8, 1.04, 0.03], leaf: [6, 0.9, 0.04] } }, { soft: 0.75, hal: 0.15, vig: -0.4 }],
  ['ink', '黑白', 'Black & white', { bw: [0.46, 0.46, 0.08], con: 0.42, mid: 0.52, fade: 0.012 }, { grain: 0.45, vig: 0.25 }],
  ['sepia', '老照片', 'Old photo', { bw: [0.36, 0.52, 0.12], con: 0.04, fade: 0.11, top: 0.94, tint: [0.034, 0.054] }, { grain: 0.55, vig: 0.7, soft: 0.16 }],
];

const cache = new Map();
export function lutOf(i) {   // 第 i 种滤镜的对照表（第一次用到才算，约十五毫秒）
  if (cache.has(i)) return cache.get(i); const o = LOOKS[i] && LOOKS[i][3]; if (!o) { cache.set(i, null); return null; }
  const f = grade(o), d = new Uint16Array(N * N * N * 4), H = THREE.DataUtils.toHalfFloat, one = H(1); let k = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const c = f(r / (N - 1), g / (N - 1), b / (N - 1)); d[k++] = H(c[0]); d[k++] = H(c[1]); d[k++] = H(c[2]); d[k++] = one; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; cache.set(i, t); return t;
}
export const LUT_N = N;
