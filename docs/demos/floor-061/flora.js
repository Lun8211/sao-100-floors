// 第 61 层：植物的「叶子照相馆」（2026-12-24）
// 以前：所有树、花、藤共用一张 1024 的手画叶片图（一笔一笔的色块），近看像剪纸。
// 现在：网页打开时，先用显卡把一片片真的 3D 叶子（有叶脉、锯齿边、会卷、有正反面）排成枝条，正面拍下来，存成两张大图：
//   A＝颜色（开根号存，用的时候平方）+ 形状（透明度）
//   B＝R G 每个点朝哪边（凹凸）、B 透光多少（叠了几层叶子，越多越不透光）、A 凹处多暗
// 贴回树上的面数跟以前差不多，但每一片叶子都看得到叶脉、会反光、背着太阳会透出黄绿色的光。
// 不用下载任何图片：全部是这个档自己算出来的。
import * as THREE from 'three';
import { NZ_GLSL, NZ_U } from './noise.js';

const { cos, sin, sqrt, abs, min, max, pow, hypot, PI, atan2, floor } = Math;
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mixA = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a, b) => min(b, max(a, x));
const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };   // 线性颜色

// ================= 合图 =================
export const AW = 4096, AH = 2048;
// 每块在合图上的位置 [x, y（从上往下数）, 宽, 高]；half（手机）时整张缩一半，比例不变
export const TILES = {
  leaf: [0, 0, 1024, 1024],          // 椴树枝（心形、锯齿边）：灰白的，颜色靠顶点色染
  leaf2: [1024, 0, 1024, 1024],      // 同一种叶子，另一枝（不然一棵树几百张都长一样）
  holm: [2048, 0, 1024, 1024],       // 常绿小叶（冬青栎、黄杨、灌木球）：灰白的
  needle: [3072, 0, 1024, 1024],     // 针叶枝：灰白的
  bloom: [0, 1024, 1024, 1024],      // 开满小花的枝（樱花、紫花树）：灰白的
  ivy: [1024, 1024, 512, 512],       // 爬墙藤：贴着墙一层一层的五裂叶
  trail: [1024, 1536, 512, 512],     // 往下垂的藤
  // 单片叶子、单朵花的近照（bloom.js 的真花真叶用；灰白的，颜色靠顶点色）
  oneH: [1536, 1024, 256, 256], oneR: [1792, 1024, 256, 256], oneI: [2048, 1024, 256, 256], oneO: [2304, 1024, 256, 256],   // 叶子：心形锯齿、天竺葵圆叶、常春藤、椭圆
  hRed: [1536, 1280, 256, 256], hPink: [1792, 1280, 256, 256], hBlue: [2048, 1280, 256, 256], hSun: [2304, 1280, 256, 256], hDaisy: [1536, 1536, 256, 256],   // 一球天竺葵、一朵矮牵牛、一球绣球、一朵万寿菊、一朵雏菊
  carL: [1792, 1536, 256, 256],      // 叶子毯：密密一片叶子，没有空隙（花丛、树冠里面垫底）
  fRed: [2048, 1536, 128, 128], fBlue: [2176, 1536, 128, 128], fWist: [2048, 1664, 128, 128], fBlos: [2176, 1664, 128, 128],   // 一小朵：天竺葵、绣球、紫藤、樱花
  wist: [2560, 1024, 512, 1024],     // 紫藤
  daisy: [3072, 1024, 512, 512],     // 白雏菊
  grass: [3072, 1536, 512, 512],     // 一丛草
  bark: [3584, 1024, 512, 512],      // 树皮（四边接得起来）
  meadow: [3584, 1536, 256, 512],    // 草地上的小野花
  banner: [3840, 1536, 128, 384],    // 蓝底金徽长旗（从原来那张画布搬过来）
  white: [3968, 1536, 64, 64],       // 白布
  tuft: [1536, 1792, 512, 256], tuft2: [2048, 1792, 512, 256],   // 老松的一团针叶（針葉島）
};
// 每块的贴图座标 [u 左, v 下, u 右, v 上]，四边往里收一点免得吃到隔壁
export const UVR = {};
for (const k in TILES) { const [x, y, w, h] = TILES[k], p = k === 'white' ? 20 : k === 'bark' ? 0 : /^(one|h[A-Z]|car|f[A-Z])/.test(k) ? 2 : 4; UVR[k] = [(x + p) / AW, 1 - (y + h - p) / AH, (x + w - p) / AW, 1 - (y + p) / AH]; }

// ================= 搭叶子的小工具 =================
// 叶子形状的号码（着色器里照号码切出形状、画叶脉）：
const K_HEART = 0, K_OVAL = 1, K_IVY = 2, K_NEEDLE = 4, K_STEM = 5, K_ROUND = 6, K_DISC = 8, K_BLADE = 9, K_PETAL = 10;
function pen() {
  const P = [], N = [], U = [], C = [], K = [], I = [];
  const o = {
    P, N, U, C, K, I,
    // 一片叶子 / 花瓣：从 p 往 d 方向长 L、半宽 W，正面朝 n；curl＝往背面卷多少（弧度）、fold＝沿中脉对折多少、ruf＝边缘起伏
    leaf({ p, d, n, L, W, curl = 0.5, fold = 0.22, ruf = 0, kind = 0, seed = 0, c, nu = 4, nv = 5, bump = 0.0035, k2 = 0 }) {
      const t = unit(d), q = dot(n, t), m = unit([n[0] - t[0] * q, n[1] - t[1] * q, n[2] - t[2] * q]), b = cross(t, m), i0 = P.length / 3;
      for (let j = 0; j <= nv; j++) {
        const v = j / nv, th = curl * v, al = abs(curl) < 1e-3 ? L * v : (L * sin(th)) / curl, dz = abs(curl) < 1e-3 ? 0 : (L * (1 - cos(th))) / curl, ct = cos(th), st = sin(th);
        for (let i = 0; i <= nu; i++) {
          const u = -1 + (2 * i) / nu, w = abs(u) * W * fold + ruf * W * sin(v * 11 + seed * 9 + u * 3) * u * u, e = u * W;
          for (let a = 0; a < 3; a++) P.push(p[a] + t[a] * al - m[a] * (dz - w * ct) + b[a] * e);
          const g = -Math.sign(u) * fold; for (let a = 0; a < 3; a++) N.push(m[a] * ct + t[a] * st + b[a] * g);
          U.push(u, v); C.push(c[0], c[1], c[2]); K.push(kind, seed, k2, bump);
        }
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i0 + j * (nu + 1) + i, e = a + nu + 1; I.push(a, a + 1, e + 1, a, e + 1, e); }
    },
    // 一根茎 / 枝：正对镜头的带子，法线做成圆柱
    stem(pts, r0, r1, c, seed = 0) {
      const n = pts.length - 1, i0 = P.length / 3;
      pts.forEach((p, i) => {
        const a = pts[max(0, i - 1)], e = pts[min(n, i + 1)], dx = e[0] - a[0], dy = e[1] - a[1], l = hypot(dx, dy) || 1, r = r0 + (r1 - r0) * (i / n), sx = (dy / l) * r, sy = (-dx / l) * r;
        for (const u of [-1, 0, 1]) { P.push(p[0] + sx * u, p[1] + sy * u, p[2] + (u ? 0 : r)); N.push((dy / l) * u, (-dx / l) * u, u ? 0.25 : 1); U.push(u, i / n); C.push(c[0], c[1], c[2]); K.push(K_STEM, seed, 0, 0.002); }
      });
      for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const a = i0 + i * 3 + s, e = a + 3; I.push(a, a + 1, e + 1, a, e + 1, e); }
    },
    // 一根针叶：一条两头尖的细带子（四个点）；正对镜头，法线做成圆的
    needle(p, d, L, W, c, seed = 0) {
      const t = unit(d), l = hypot(t[0], t[1]) || 1, sx = (t[1] / l) * W, sy = (-t[0] / l) * W, i0 = P.length / 3;
      for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { P.push(p[0] + t[0] * L * v + sx * u, p[1] + t[1] * L * v + sy * u, p[2] + t[2] * L * v); N.push((t[1] / l) * u * 0.8 - t[0] * t[2] * 0.6, (-t[0] / l) * u * 0.8 - t[1] * t[2] * 0.6 + 0.12, 0.8); U.push(u, v); C.push(c[0], c[1], c[2]); K.push(K_NEEDLE, seed, 0, 0); }
      I.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2);
    },
    // 一颗花心 / 小球：正对 n 的小圆片
    disc(p, n, r, c, seed = 0) { const t = unit(cross(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), q = [p[0] - t[0] * r, p[1] - t[1] * r, p[2] - t[2] * r]; o.leaf({ p: q, d: t, n, L: 2 * r, W: r, curl: 0, fold: 0, kind: K_DISC, seed, c, nu: 2, nv: 2, bump: 0.004 }); },
    // 一朵花：pet 片花瓣围着中心，cup＝往上收多少（0 摊平、1 杯状）
    flower(p, n, { pet = 5, L, W, cup = 0.35, curl = 0.3, ruf = 0, c, cc = null, cr = 0.18, seed = 0, spin = 0, nu = 2, nv = 3, k2 = 0, jit = 0.12 }, R) {
      const N0 = unit(n), a0 = unit(cross(abs(N0[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N0)), b0 = cross(N0, a0);
      for (let i = 0; i < pet; i++) {
        const a = spin + (i / pet) * 2 * PI + (R() - 0.5) * jit * 2, r = [0, 1, 2].map((k) => a0[k] * cos(a) + b0[k] * sin(a)), d = [0, 1, 2].map((k) => r[k] + N0[k] * cup), nn = [0, 1, 2].map((k) => N0[k] - r[k] * cup), v = 1 + (R() - 0.5) * 0.16, s = 1 + (R() - 0.5) * jit;
        o.leaf({ p: [0, 1, 2].map((k) => p[k] + r[k] * L * 0.05), d, n: nn, L: L * s, W: W * s, curl, fold: 0.12, ruf, kind: K_PETAL, seed: seed + i * 0.37, c: [c[0] * v, c[1] * v, c[2] * v], nu, nv, bump: 0.0016, k2 });
      }
      if (cc) o.disc([0, 1, 2].map((k) => p[k] + N0[k] * L * 0.1), N0, L * cr, cc, seed);
    },
  };
  return o;
}
// 一条弯的枝：从 a 往 d 走 len，一路往 g 方向弯 bend；回一串点
const curve = (a, d, len, g = [0, -1, 0], bend = 0, n = 8) => { const out = [a]; let p = a, t = unit(d); for (let i = 0; i < n; i++) { t = unit([0, 1, 2].map((k) => t[k] + (g[k] * bend) / n)); p = [0, 1, 2].map((k) => p[k] + (t[k] * len) / n); out.push(p); } return out; };
const at = (pts, f) => { const x = clamp(f, 0, 1) * (pts.length - 1), i = min(pts.length - 2, floor(x)); return mixA(pts[i], pts[i + 1], x - i); };
const tan = (pts, f) => { const x = clamp(f, 0, 1) * (pts.length - 1), i = min(pts.length - 2, floor(x)); return unit([0, 1, 2].map((k) => pts[i + 1][k] - pts[i][k])); };
const plen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += hypot(...[0, 1, 2].map((k) => pts[i][k] - pts[i - 1][k])); return s; };
const rot2 = (d, a) => [d[0] * cos(a) - d[1] * sin(a), d[0] * sin(a) + d[1] * cos(a), d[2]];   // 在纸面里转

// ================= 每一块怎么排（座标：横 -a~a、直 -1~1、z 朝镜头）=================
const NEU = (t, h = 0) => [t * (1 + 0.1 * h), t * (1 + 0.015 * h), t * (1 - 0.17 * h)];   // 灰白底色：h＞0 偏黄、＜0 偏蓝
const BARKN = [0.3, 0.235, 0.18];
// 阔叶枝：一根主枝、两边互生的小枝、小枝上再互生叶子
function broad(o, R, { L0, ratio, step, kind, nTw, twLen, curl, bump, tone = 0.62, droop = 0.35, fill = 60, sub = true, gloss = 0 }) {
  const main = curve([(R() - 0.5) * 0.08, -0.97, -0.1], [(R() - 0.5) * 0.25, 1, 0.12], 1.5, [(R() - 0.5), 0.2, 0], 0.35, 10), tw = [main];
  o.stem(main, 0.017, 0.006, BARKN, R());
  for (let i = 0; i < nTw; i++) {
    const f = 0.05 + (0.9 * i) / nTw, sg = i % 2 ? 1 : -1, a = -sg * (1.05 - 0.45 * f + (R() - 0.5) * 0.3), d = rot2(tan(main, f), a); d[2] = (R() - 0.5) * 0.9;
    const t = curve(at(main, f), d, twLen * (1.08 - 0.62 * f) * (0.85 + 0.3 * R()), [0, -1, 0], droop, 8); tw.push(t); o.stem(t, 0.0095, 0.0035, BARKN, R());
    if (sub) for (let j = 0; j < 2; j++) { const g = 0.38 + 0.28 * j + 0.1 * R(), d2 = rot2(tan(t, g), (j % 2 ? 1 : -1) * (0.7 + 0.3 * R())); d2[2] += (R() - 0.5) * 0.7; const t2 = curve(at(t, g), d2, twLen * 0.36 * (0.8 + 0.4 * R()), [0, -1, 0], droop, 5); tw.push(t2); o.stem(t2, 0.006, 0.003, BARKN, R()); }
  }
  const put = (p, dir, n, L, t, h) => { const e = unit(dir); if (abs(p[0] + e[0] * L) < 0.96 && abs(p[1] + e[1] * L) < 0.96 && abs(p[0]) < 0.94 && abs(p[1]) < 0.96) o.leaf({ p, d: dir, n, L, W: L * ratio * (0.9 + 0.2 * R()), curl: curl * (0.4 + 1.1 * R()), fold: 0.12 + 0.3 * R(), ruf: 0.1 * R(), kind, seed: R(), c: NEU(t, h), bump }); };
  tw.forEach((t, ti) => {
    const len = plen(t), n = max(2, Math.round(len / step));
    for (let k = 1; k <= n; k++) {
      const f = k / n, p = at(t, f), td = tan(t, f), end = k === n, sd = k % 2 ? 1 : -1, d = rot2(td, end ? (R() - 0.5) * 0.3 : sd * (0.85 + (R() - 0.5) * 0.5));
      d[1] -= 0.22 * R(); d[2] += (R() - 0.42) * 0.85;
      const nn = [(R() - 0.5) * 1.1, 0.2 + (R() - 0.5) * 0.8, 0.95], L = L0 * (0.72 + 0.5 * R()) * (1 - 0.25 * f), young = f > 0.75 ? 1 : 0;
      put([p[0] + d[0] * 0.02, p[1] + d[1] * 0.02, p[2] + d[2] * 0.02], d, nn, L, tone + 0.2 * R() + 0.1 * (p[1] * 0.5 + 0.5) + 0.07 * young, (R() - 0.4) * 1.1 + 0.5 * young * R());
    }
  });
  for (let k = 0; k < fill; k++) {   // 后面一层暗一点的叶子：补厚度，不会一眼看穿
    const a = R() * 6.28, r = sqrt(R()), p = [cos(a) * r * 0.66, sin(a) * r * 0.62 + 0.02, -0.18 - 0.3 * R()], d = unit([(R() - 0.5) * 1.4 + p[0], (R() - 0.6) + p[1] * 0.4, (R() - 0.5) * 0.6]);
    put(p, d, [(R() - 0.5) * 1.2, (R() - 0.3), 0.9], L0 * (0.8 + 0.4 * R()), tone * 0.8 + 0.15 * R(), (R() - 0.7) * 0.8);
  }
}
// 阔叶枝第二版（2026-12-24：第一版叶子排得太满，树近看像一块块鱼鳞垫子）：真的枝条一半是空隙——叶子长在小枝的外段，一簇一簇，簇和簇中间看得到后面
function spray(o, R, { L0, ratio, kind, nTw = 10, twLen = 0.7, curl = 0.7, bump = 0.004, tone = 0.62, droop = 0.4, step = 0.1, sub = 1, back = 16, hang = 0.3 }) {
  const main = curve([(R() - 0.5) * 0.06, -0.98, -0.05], [(R() - 0.5) * 0.35, 1, 0.1], 1.66, [(R() - 0.5), 0.1, 0], 0.45, 12), tw = []; o.stem(main, 0.016, 0.005, BARKN, R());
  for (let i = 0; i < nTw; i++) {
    const f = 0.13 + (0.8 * i) / (nTw - 1), sg = i % 2 ? 1 : -1, d = rot2(tan(main, f), -sg * (1.02 - 0.5 * f + (R() - 0.5) * 0.4)); d[2] = (R() - 0.5) * 1.0;
    const t = curve(at(main, f), d, twLen * (1.16 - 0.78 * f) * (0.78 + 0.44 * R()), [0, -1, 0], droop, 8); tw.push([t, 0.3]); o.stem(t, 0.0085, 0.003, BARKN, R());
    for (let j = 0; j < sub; j++) { const g = 0.42 + 0.26 * j + 0.12 * R(), d2 = rot2(tan(t, g), ((i + j) % 2 ? 1 : -1) * (0.7 + 0.35 * R())); d2[2] += (R() - 0.5) * 0.8; const t2 = curve(at(t, g), d2, twLen * 0.4 * (0.75 + 0.5 * R()), [0, -1, 0], droop, 5); tw.push([t2, 0.25]); o.stem(t2, 0.0055, 0.0025, BARKN, R()); }
  }
  tw.push([main, 0.7]);
  const put = (p, d, n, L, t, h) => { const e = unit(d); if (max(abs(p[0]), abs(p[1])) < 0.95 && abs(p[0] + e[0] * L) < 0.97 && abs(p[1] + e[1] * L) < 0.97) o.leaf({ p, d, n, L, W: L * ratio * (0.86 + 0.28 * R()), curl: curl * (0.3 + 1.3 * R()), fold: 0.1 + 0.4 * R(), ruf: 0.12 * R(), kind, seed: R(), c: NEU(t, h), bump }); };
  for (let k = 0; k < back; k++) { const p0 = at(main, 0.3 + 0.6 * R()), p = [p0[0] + (R() - 0.5) * 0.5, p0[1] + (R() - 0.5) * 0.3, -0.35 - 0.2 * R()]; put(p, [(R() - 0.5) * 2 + p[0], R() - 0.3, (R() - 0.5) * 0.6], [(R() - 0.5) * 1.4, R() - 0.4, 0.9], L0 * (0.8 + 0.4 * R()), tone * 0.72 + 0.12 * R(), (R() - 0.7) * 0.8); }
  for (const [t, f0] of tw) {
    const len = plen(t) * (1 - f0), n = max(2, Math.round(len / step));
    for (let k = 0; k <= n; k++) {
      const f = f0 + ((1 - f0) * k) / n, p = at(t, f), end = k === n, sd = k % 2 ? 1 : -1, d = rot2(tan(t, f), end ? (R() - 0.5) * 0.4 : sd * (0.8 + (R() - 0.5) * 0.7)); d[1] -= hang * (0.4 + 1.2 * R()); d[2] += (R() - 0.4) * 1.1;
      const L = L0 * (0.56 + 0.78 * R()) * (1 - 0.18 * f), y = end ? 1 : 0, e = unit(d);
      put([p[0] + e[0] * L * 0.16, p[1] + e[1] * L * 0.16, p[2] + e[2] * L * 0.16 + 0.004 * k], d, [(R() - 0.5) * 2.1, 0.25 + (R() - 0.5) * 1.5, 0.9], L, tone + 0.44 * (R() - 0.42) + 0.1 * p[1] + 0.12 * y, (R() - 0.4) * 1.6 + 0.9 * y * R());
    }
  }
}
function needles(o, R) {   // 一枝云杉（第四版，2026-12-24：第三版的针还是太粗、小枝太少太宽，近看像枫叶剪纸）：中间一根枝，两边各二十来根细长的小枝，越到枝头越短，小枝中间看得到缝；针又细又短又密，枝梢是嫩绿的新芽
  let tone = 1; const G = (p, d, k, young) => { const t = (0.44 + 0.26 * R() + 0.08 * k) * tone * (0.82 + 0.46 * clamp(p[2] + 0.45, 0, 1)) + 0.24 * young; o.needle(p, d, (0.032 + 0.016 * R()) * (1 - 0.3 * young), 0.0022 + 0.0006 * R(), NEU(t, (R() - 0.5) * 0.7 + 1.2 * young), R()); };
  const bough = (t, f0, r) => {
    const len = plen(t), n = Math.round(len / 0.0066); tone = 0.66 + 0.56 * R(); o.stem(t, r, r * 0.4, [0.3, 0.215, 0.135], R());
    for (let k = 1; k <= n; k++) {
      const f = k / n, p = at(t, f), td = tan(t, f), young = f > 0.78 ? (f - 0.78) * 4 : 0, op = 0.72 - 0.34 * f;
      for (const s of [-1, 1]) { const d = rot2(td, s * (op + (R() - 0.5) * 0.4)); d[2] += (R() - 0.42) * 0.9; G([p[0], p[1], p[2] + 0.003], d, f0, young); }
      if (k % 2) { const d = rot2(td, (R() - 0.5) * 1.2); d[2] += 0.7; G([p[0], p[1], p[2] + 0.005], d, f0 + 0.6, young); }
    }
  };
  const main = curve([0, -0.98, -0.02], [(R() - 0.5) * 0.1, 1, 0.03], 1.92, [R() - 0.5, -0.3, 0], 0.14, 12); bough(main, 0, 0.011);
  for (let i = 0; i < 34; i++) {
    const f = 0.02 + (0.94 * (i + 0.4 * R())) / 34, sg = i % 2 ? 1 : -1, d = rot2(tan(main, f), -sg * (0.92 - 0.34 * f + (R() - 0.5) * 0.16)); d[2] = (R() - 0.5) * 0.85;
    const L = (0.68 * pow(1 - f, 0.85) + 0.05) * (0.78 + 0.3 * R()), t = curve(at(main, f), d, L, [0, -1, 0], 0.5, 6); bough(t, 0.3, 0.005);
    const m = Math.round(L * 6); for (let j = 0; j < m; j++) { const g = 0.18 + (0.66 * (j + 0.6 * R())) / max(1, m), s2 = j % 2 ? 1 : -1, d2 = rot2(tan(t, g), s2 * (0.66 + (R() - 0.5) * 0.3)); d2[2] += (R() - 0.5) * 0.9; bough(curve(at(t, g), d2, L * 0.3 * (1.15 - g) * (0.6 + 0.6 * R()), [0, -1, 0], 0.35, 4), 0.55, 0.0032); }
  }
}
function tuft(o, R) {   // 老松的一团针叶（2026-12-29 重画）：细枝从底下中间分出去，每根枝的末端炸开一簇针（像小刺猬），一簇叠一簇，中间露出空隙和枝；轮廓毛毛的（画面 x -2～2、y -1～1）
  const mix = (a, b, k) => a + (b - a) * k, nd = (p, d, L, t, y = 0) => o.needle(p, d, L, 0.0070 + 0.0022 * R(), NEU(t * (0.80 + 0.42 * clamp(p[2] + 0.45, 0, 1)), (R() - 0.5) * 0.8 + 1.1 * y), R());
  const burst = (p, dir, L, tone, m) => { for (let k = 0; k < m; k++) { const a = (R() + R() - 1) * 1.95, d = rot2(dir, a), b = 0.16 * R(), e = Math.cos(a * 0.62); d[2] += (R() - 0.42) * 1.5; nd([p[0] - dir[0] * b, p[1] - dir[1] * b, p[2] + 0.004], d, L * (0.66 + 0.5 * R()) * (0.72 + 0.28 * e), tone * (0.46 + 0.52 * e) * (0.82 + 0.36 * R()), 0.75 * e * R()); } };
  const S = []; for (const [n, r0, r1, L, m] of [[9, 1.20, 1.54, 0.40, 58], [6, 0.78, 1.02, 0.38, 58], [3, 0.42, 0.62, 0.31, 46]]) for (let i = 0; i < n; i++) S.push([((i + 0.5 + (R() - 0.5) * 0.55) / n - 0.5) * (r0 > 1 ? 2.92 : 2.7), mix(r0, r1, R()), L * (0.86 + 0.3 * R()), m]);
  for (const [a, r, L, m] of S) {
    const z = (R() - 0.5) * 0.8, tone = (0.66 + 0.46 * R()) * mix(0.74, 1.06, r / 1.5), c = curve([(R() - 0.5) * 0.12, -0.97, z * 0.2], [sin(a * 0.72), cos(a * 0.72), z], r, [sin(a), cos(a) * 0.4 + 0.5, 0], 0.34, 8), e = c[c.length - 1], td = tan(c, 1); o.stem(c, 0.012, 0.0055, [0.30, 0.2, 0.125], R());
    burst(e, td, L, tone, m); for (let k = 0; k < 20; k++) { const f = 0.70 + 0.28 * R(), p = at(c, f), d = rot2(tan(c, f), (R() < 0.5 ? 1 : -1) * (0.45 + 0.5 * R())); d[2] += (R() - 0.42) * 0.9; nd(p, d, L * 0.62, tone * 0.62); }   // 枝上靠近末端的那一截也有针
    if (r > 0.8 && R() < 0.6) { const g = 0.66 + 0.12 * R(), d = rot2(tan(c, g), (R() < 0.5 ? 1 : -1) * (0.7 + 0.35 * R())), q = curve(at(c, g), d, 0.26 + 0.12 * R(), [0, 1, 0], 0.4, 4); o.stem(q, 0.006, 0.004, [0.30, 0.2, 0.125], R()); burst(q[q.length - 1], tan(q, 1), L * 0.74, tone * (0.8 + 0.3 * R()), 34); }   // 旁边再分一小簇
  }
}
function blossom(o, R) {   // 开满花的枝（第二版：第一版左右对称、一格一格，树看起来像羽毛）：枝条歪歪扭扭，花一球一球地开，大小不一，球和球中间看得到枝
  const main = curve([0, -0.97, -0.1], [(R() - 0.5) * 0.5, 1, 0.1], 1.6, [R() - 0.5, 0.1, 0], 0.7, 12), tw = [[main, 0.5]], W0 = [0.2, 0.15, 0.13]; o.stem(main, 0.018, 0.006, W0, 1);
  for (let i = 0; i < 9; i++) {
    const f = 0.1 + 0.095 * i + 0.04 * R(), sg = i % 2 ? 1 : -1, d = rot2(tan(main, f), -sg * (0.95 - 0.42 * f + (R() - 0.5) * 0.7)); d[2] = (R() - 0.5) * 1.0; const t = curve(at(main, f), d, 0.72 * (1.12 - 0.7 * f) * (0.7 + 0.6 * R()), [(R() - 0.5) * 0.8, -0.6, 0], 0.55, 8); tw.push([t, 0.22]); o.stem(t, 0.0095, 0.0035, W0, R());
    if (R() < 0.75) { const g = 0.35 + 0.3 * R(), d2 = rot2(tan(t, g), (R() < 0.5 ? 1 : -1) * (0.6 + 0.5 * R())); d2[2] += (R() - 0.5) * 0.8; const t2 = curve(at(t, g), d2, 0.2 + 0.18 * R(), [0, -1, 0], 0.4, 5); tw.push([t2, 0.35]); o.stem(t2, 0.006, 0.003, W0, R()); }
  }
  for (const [t, f0] of tw) for (let g = f0 * plen(t), L = plen(t); g <= L + 0.01; g += 0.085 + 0.09 * R()) {
    const end = g > L - 0.09, c0 = at(t, g / L), big = 0.04 + 0.064 * R() + (end ? 0.02 : 0), nf = 5 + floor(big * 92); if (!end && R() < 0.2) continue; if (max(abs(c0[0]), abs(c0[1])) > 0.86) continue;
    for (let i = 0; i < nf; i++) {
      const a = R() * 6.28, z = R() * 1.3 - 0.3, q = sqrt(max(0, 1 - z * z)), v = [cos(a) * q, sin(a) * q, z], r = big * (0.75 + 0.35 * R()), p = [0, 1, 2].map((j) => c0[j] + v[j] * r), w = (0.6 + 0.36 * R()) * (0.8 + 0.2 * clamp(0.5 + 0.7 * v[1] + 0.3 * z, 0, 1)), pk = 0.05 + 0.13 * R();   // 一球里上面、外面的亮，底下、里面的暗；每朵深浅不一
      if (R() < 0.1) { const lf = 0.05 + 0.03 * R(); o.leaf({ p, d: [v[0], v[1] + 0.3, 0.4 * v[2]], n: [v[0] * 0.5, 0.4, 1], L: lf * 1.5, W: lf * 0.42, curl: 0.6, fold: 0.3, kind: K_OVAL, seed: R(), c: [0.33, 0.36, 0.17], bump: 0.002 }); continue; }   // 花里夹几片刚冒出来的嫩叶
      if (R() < 0.12) { o.disc(p, [v[0], v[1], max(0.3, v[2])], 0.012 + 0.006 * R(), [w, w * 0.72, w * 0.78], R()); continue; }   // 还没开的花苞
      o.flower(p, [v[0] + (R() - 0.5) * 0.6, v[1] + 0.15, max(0.2, v[2]) + 0.5], { pet: 5, L: 0.05 + 0.016 * R(), W: 0.03, cup: 0.2 + 0.5 * R(), curl: -0.2 + 0.5 * R(), c: [w, w * (1 - pk), w * (1 - 0.55 * pk)], cc: [0.5, 0.3, 0.2], cr: 0.17, ruf: 0.12, seed: R(), spin: R() * 6, k2: 0.5 }, R);
    }
  }
}
const GR = ['#1d3d1c', '#2c5a26', '#41772f', '#5f9440', '#86b155'].map(hex);   // 叶子的绿：暗 → 亮（比以前沉、不发荧光）
const green = (R, y, k = 0) => { const j = clamp(1.5 + 1.4 * y + (R() - 0.5) * 1.8 + k, 0, 3.99), i = floor(j); return mixA(GR[i], GR[i + 1], j - i); };
// 一丛叶子垫底（花盆、花箱用）：底下暗、上面亮，往外长
function mound(o, R, n, { L, ratio, kind, cy = -0.18, rx = 0.8, ry = 0.66, z0 = -0.35, dz = 0.5, curl = 0.7, k = 0 }) {
  for (let i = 0; i < n; i++) {
    const f = i / n, a = R() * 6.28, r = sqrt(R()), p = [cos(a) * r * rx, cy + sin(a) * r * ry, z0 + dz * f], d = unit([p[0] * 0.9 + (R() - 0.5) * 0.9, (p[1] - cy) * 0.8 + (R() - 0.35), 0.35 + 0.4 * R()]);
    o.leaf({ p, d, n: [d[0] * 0.3 + (R() - 0.5) * 0.7, 0.45 + (R() - 0.5) * 0.5, 1], L: L * (0.72 + 0.5 * R()), W: L * ratio * (0.8 + 0.3 * R()), curl: curl * (0.5 + R()), fold: 0.1 + 0.25 * R(), kind, seed: R(), c: green(R, p[1], -0.9 + 1.5 * f + k), bump: 0.004 });
  }
}
const SCENES = {
  leaf: (o, R) => spray(o, R, { L0: 0.2, ratio: 0.45, kind: K_HEART, nTw: 11, twLen: 0.72, curl: 0.7, bump: 0.0042, step: 0.098, sub: 1, back: 18 }),
  leaf2: (o, R) => spray(o, R, { L0: 0.185, ratio: 0.45, kind: K_HEART, nTw: 12, twLen: 0.68, curl: 0.85, bump: 0.0042, step: 0.09, droop: 0.75, hang: 0.6, sub: 1, back: 14 }),
  holm: (o, R) => spray(o, R, { L0: 0.118, ratio: 0.28, kind: K_OVAL, nTw: 14, twLen: 0.7, curl: 0.45, bump: 0.0026, tone: 0.56, droop: 0.2, step: 0.043, hang: 0.1, sub: 2, back: 60 }),
  needle: needles, bloom: blossom,
  ivy(o, R) {   // 贴墙：从上往下像瓦片一样叠，叶尖朝下；中间密、四边稀稀落落
    for (let i = 0; i < 4; i++) { const x = -0.36 + 0.24 * i; o.stem(curve([x, -0.86 + 0.1 * R(), -0.3], [(R() - 0.5) * 0.4, 1, 0], 1.45 + 0.2 * R(), [R() - 0.5, 0, 0], 0.8, 9), 0.011, 0.004, [0.2, 0.14, 0.09], R()); }
    const L = []; for (let i = 0; i < 300; i++) { const a = R() * 6.28, r = pow(R(), 0.62); L.push([cos(a) * r * 0.84, sin(a) * r * 0.84, r]); }
    L.sort((a, b) => a[1] - b[1]);
    L.forEach(([x, y, r], i) => { const s = (0.25 - 0.1 * r * r) * (0.66 + 0.55 * R()), z = -0.26 + 0.42 * R() + 0.0004 * i; o.leaf({ p: [x, y + s * 0.3, z], d: [(R() - 0.5) * 1.0 + x * 0.35, -1, 0.12], n: [(R() - 0.5) * 0.8, 0.35 + 0.3 * R(), 1], L: s, W: s * 0.5, curl: 0.2 + 0.8 * R(), fold: 0.1 + 0.34 * R(), kind: K_IVY, seed: R(), c: green(R, 0.1, -1.0 + 1.7 * R() * r + clamp((z + 0.12) * 3.2, -0.7, 0.9)), bump: 0.0055 }); });
  },
  trail(o, R) {
    for (let k = 0; k < 13; k++) {
      const x0 = -0.86 + (1.72 * k) / 12 + (R() - 0.5) * 0.1, len = 0.55 + 1.3 * pow(R(), 0.8), t = curve([x0, 0.98, -0.1 + 0.2 * R()], [(R() - 0.5) * 0.5, -1, 0.1], len, [(R() - 0.5) * 1.6, -0.3, 0], 0.7, 12); o.stem(t, 0.008, 0.003, [0.17, 0.2, 0.08], R());
      const n = Math.round(len / 0.062); for (let i = 1; i <= n; i++) { const f = i / n, p = at(t, f), s = (0.17 - 0.07 * f) * (0.8 + 0.4 * R()), sd = i % 2 ? 1 : -1; o.leaf({ p, d: [sd * (0.75 + 0.4 * R()), -0.75, 0.25 + (R() - 0.5) * 0.5], n: [(R() - 0.5) * 0.9, 0.4, 1], L: s, W: s * 0.5, curl: 0.7 * R(), fold: 0.25 * R(), kind: K_IVY, seed: R(), c: green(R, 0.2, -0.8 + 2 * f + 0.5 * R()), bump: 0.004 }); }
    }
    for (let k = 0; k < 46; k++) { const s = 0.15 + 0.06 * R(); o.leaf({ p: [-0.88 + 1.76 * R(), 0.97 - 0.16 * R(), 0.1 * R()], d: [(R() - 0.5) * 1.4, -0.9, 0.3], n: [(R() - 0.5) * 0.7, 0.5, 1], L: s, W: s * 0.5, curl: 0.5, kind: K_IVY, seed: R(), c: green(R, 0.3, 0.2), bump: 0.004 }); }
  },
  daisy(o, R) {   // 白雏菊：白花瓣、黄花心
    mound(o, R, 230, { L: 0.22, ratio: 0.13, kind: K_OVAL, cy: -0.2, rx: 0.84, ry: 0.68, curl: 0.8 });
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4, r = sqrt((i + 0.5) / 34), p = [cos(a) * r * 0.82, 0.02 + sin(a) * r * 0.78, 0.36 - 0.22 * r * r + 0.05 * R()], n = [p[0] * 0.6 + (R() - 0.5) * 0.5, p[1] * 0.4 + 0.35, 1], s = 0.115 + 0.03 * R(); o.stem(curve([p[0] * 0.6, p[1] - 0.45, 0], [p[0] * 0.3, 1, 0.4], 0.46, [0, 0, 1], 0.4, 4), 0.006, 0.005, GR[2], R());
      o.flower(p, n, { pet: 17, L: s, W: s * 0.15, cup: 0.1 + 0.15 * R(), curl: 0.25 + 0.3 * R(), c: [0.84, 0.83, 0.79], cc: [0.78, 0.46, 0.03], cr: 0.3, seed: R(), spin: R() * 6, k2: 0.05, jit: 0.1 }, R);
    }
  },
  wist(o, R) {   // 紫藤：上面羽状的叶子，下面一串串花（上面开了的浅、下面还是花苞的深）
    o.stem(curve([-0.5, 0.86, -0.2], [1, 0.1, 0], 1.0, [0, -1, 0], 0.3, 8), 0.02, 0.014, [0.2, 0.15, 0.11], 1);
    for (let k = 0; k < 15; k++) { const t = curve([-0.42 + 0.84 * R(), 0.72 + 0.24 * R(), -0.1 + 0.25 * R()], [(R() - 0.5) * 2, -0.35 + 0.5 * R(), 0.4], 0.3 + 0.12 * R(), [0, -1, 0], 0.9, 7); o.stem(t, 0.005, 0.003, GR[2], R()); for (let i = 1; i <= 11; i++) { const f = i / 11, s = 0.105 * (1.1 - 0.4 * f), sd = i % 2 ? 1 : -1; o.leaf({ p: at(t, f), d: rot2(tan(t, f), i === 11 ? 0 : sd * 1.05), n: [(R() - 0.5) * 0.6, 0.6, 1], L: s, W: s * 0.3, curl: 0.5, kind: K_OVAL, seed: R(), c: green(R, 0.7, 0.4 + 0.5 * R()), bump: 0.002 }); } }
    const X = [-0.38, -0.24, -0.1, 0.04, 0.18, 0.32, -0.31, -0.03, 0.25, 0.4, -0.17, 0.11];
    X.forEach((x, h) => {
      const len = (h < 6 ? 1.35 : 0.95) * (0.8 + 0.32 * R()), y0 = 0.72 + 0.16 * R(), z0 = h < 6 ? 0.05 : 0.2, t = curve([x + (R() - 0.5) * 0.05, y0, z0], [(R() - 0.5) * 0.12, -1, 0], len, [(R() - 0.5) * 0.4, 0, 0], 0.3, 12), n = Math.round(130 * len); o.stem(t, 0.006, 0.003, [0.25, 0.3, 0.14], R());
      for (let i = 0; i < n; i++) {
        const f = pow((i + 0.5) / n, 0.86), a = i * 2.4, rad = 0.082 * (1 - 0.82 * pow(f, 1.4)) * (0.8 + 0.35 * R()), z = sin(a), p0 = at(t, f), v = [cos(a), -0.15, z], p = [p0[0] + v[0] * rad, p0[1] - 0.01, p0[2] + z * rad], s = (0.05 - 0.026 * f) * (0.85 + 0.3 * R()), c = mixA(mixA(hex('#dcc9f4'), hex('#a88be0'), clamp(f * 1.5, 0, 1)), hex('#5c3fae'), clamp(f * 1.8 - 0.8, 0, 1));
        o.leaf({ p, d: [v[0] * 0.8, 0.75 - 0.9 * f, z * 0.7 + 0.3], n: [v[0], 0.2, max(0.2, z) + 0.6], L: s, W: s * 0.62, curl: -0.5, fold: 0.35, kind: K_PETAL, seed: R(), c, nu: 2, nv: 3, bump: 0.001, k2: 0.15 });
        o.leaf({ p, d: [v[0] * 0.6, -0.8, z * 0.7 + 0.35], n: [v[0], 0.3, max(0.2, z) + 0.6], L: s * 0.8, W: s * 0.36, curl: 0.6, fold: 0.5, kind: K_PETAL, seed: R(), c: mixA(c, hex('#6a49b8'), 0.45), nu: 2, nv: 2, bump: 0, k2: 0.1 });
      }
    });
  },
  grass(o, R) {   // 一丛草：一百多根，各弯各的，几根枯黄、几根抽穗
    for (let i = 0; i < 150; i++) {
      const x = (R() - 0.5) * 1.15 * (0.4 + 0.6 * R()), z = (R() - 0.5) * 0.7, L = (0.75 + 1.05 * R()) * (1 - 0.35 * abs(x)), lean = [x * 0.75 + (R() - 0.5) * 0.7, 1.25, z * 0.5 + (R() - 0.4) * 0.5], dry = R() < 0.08, c = dry ? mixA(hex('#a8964e'), hex('#cdbd7a'), R()) : mixA(mixA(hex('#29561f'), hex('#4f8a30'), R()), hex('#8bb84a'), 0.55 * R() * R());
      o.leaf({ p: [x, -0.99, z], d: lean, n: [lean[0] * 0.2 + (R() - 0.5) * 1.3, 0.1, 1], L, W: 0.013 + 0.012 * R(), curl: 0.3 + 1.1 * R() * R(), fold: 0.3, kind: K_BLADE, seed: R(), c, nu: 2, nv: 8, bump: 0.001 });
    }
    for (let i = 0; i < 5; i++) { const x = (R() - 0.5) * 0.9, t = curve([x, -0.98, 0.1], [(R() - 0.5) * 0.5 + x * 0.3, 1, 0], 1.55 + 0.25 * R(), [R() - 0.5, -0.4, 0], 0.4, 10); o.stem(t, 0.006, 0.004, hex('#7f9445'), R()); for (let k = 0; k < 22; k++) { const f = 0.8 + (0.2 * k) / 22, sd = k % 2 ? 1 : -1; o.leaf({ p: at(t, f), d: rot2(tan(t, f), sd * 0.4), n: [0, 0, 1], L: 0.05, W: 0.011, curl: 0.1, kind: K_BLADE, seed: R(), c: mixA(hex('#a99a55'), hex('#c9b878'), R()), nu: 2, nv: 2, bump: 0 }); } }
  },
  meadow(o, R) {   // 草地上的小花：雏菊、毛茛、三叶草，高高低低
    for (let i = 0; i < 26; i++) { const x = (R() - 0.5) * 0.6; o.leaf({ p: [x, -0.99, (R() - 0.5) * 0.4], d: [x * 0.8 + (R() - 0.5) * 0.5, 1.2, 0.2], n: [(R() - 0.5), 0.1, 1], L: 0.5 + 0.7 * R(), W: 0.013, curl: 0.3 + 0.8 * R(), fold: 0.3, kind: K_BLADE, seed: R(), c: mixA(hex('#2c5a22'), hex('#6da23c'), R()), nu: 2, nv: 7, bump: 0.001 }); }
    for (let i = 0; i < 9; i++) {
      const x = -0.3 + 0.075 * i, h = 0.75 + 0.95 * R(), t = curve([x * 0.5, -0.98, 0.05], [x * 0.55, 1, 0.1], h, [(R() - 0.5) * 0.5, 0, 0], 0.3, 7), p = at(t, 1), y = i % 3; o.stem(t, 0.007, 0.005, hex('#55803a'), R());
      if (y === 0) o.flower(p, [(R() - 0.5) * 0.8, 0.5, 1], { pet: 15, L: 0.1, W: 0.016, cup: 0.12, curl: 0.3, c: [0.85, 0.84, 0.8], cc: [0.8, 0.5, 0.04], cr: 0.32, seed: R(), k2: 0.05 }, R);
      else if (y === 1) o.flower(p, [(R() - 0.5) * 0.9, 0.7, 1], { pet: 5, L: 0.08, W: 0.045, cup: 0.6, curl: 0.4, c: hex('#f2c31c'), cc: [0.6, 0.45, 0.04], cr: 0.2, seed: R(), k2: 0.1 }, R);
      else for (let k = 0; k < 26; k++) { const a = k * 2.4, z = 1 - 1.5 * ((k + 0.5) / 26), q = sqrt(max(0, 1 - z * z)), v = [cos(a) * q, z * 0.9 + 0.2, sin(a) * q]; o.leaf({ p: [p[0] + v[0] * 0.03, p[1] + v[1] * 0.03, p[2] + v[2] * 0.03], d: v, n: [v[1], -v[0], 1], L: 0.055, W: 0.012, curl: 0.2, kind: K_PETAL, seed: R(), c: mixA(hex('#b05a9a'), hex('#e6b7d8'), R()), nu: 2, nv: 2, bump: 0, k2: 0.1 }); }
    }
  },
};
// ---- 单片叶子、单朵花的近照 ----
for (const [k, kind] of [['oneH', K_HEART], ['oneR', K_ROUND], ['oneI', K_IVY], ['oneO', K_OVAL]]) SCENES[k] = (o) => o.leaf({ p: [0, -0.985, 0], d: [0, 1, 0], n: [0, 0, 1], L: 1.97, W: 0.985, curl: 0, fold: 0, kind, seed: 0.31, c: [0.62, 0.62, 0.6], nu: 2, nv: 2, bump: 0.034 });
// 一球花摊平了拍（贴到真的半球上）：小花一朵挨一朵、高高低低，缝里是暗的
const posy = (o, R, n, f) => { o.disc([0, 0, -0.55], [0, 0, 1], 0.9, [0.12, 0.12, 0.12], 0.3); for (let i = 0; i < n; i++) { const a = i * 2.39996, q = sqrt((i + 0.5) / n) * 0.8, w = 0.6 + 0.4 * R(), p = [cos(a) * q + (R() - 0.5) * 0.05, sin(a) * q + (R() - 0.5) * 0.05, (R() - 0.5) * 0.3]; o.flower(p, [(R() - 0.5) * 0.8 + p[0] * 0.3, (R() - 0.5) * 0.8 + p[1] * 0.3, 1], { ...f, L: f.L * (0.9 + 0.2 * R()), c: [w, w * (0.95 + 0.05 * R()), w * (0.95 + 0.05 * R())], seed: R(), spin: R() * 6 }, R); } };
Object.assign(SCENES, {
  hRed: (o, R) => posy(o, R, 44, { pet: 5, L: 0.25, W: 0.13, cup: 0.2, curl: 0.35, cc: [0.42, 0.36, 0.3], cr: 0.13, k2: 0.25 }),
  hBlue: (o, R) => posy(o, R, 62, { pet: 4, L: 0.2, W: 0.128, cup: 0.12, curl: 0.35, cc: [0.7, 0.72, 0.55], cr: 0.13, k2: 0.12 }),
  hPink: (o, R) => o.flower([0, 0, 0], [0, 0, 1], { pet: 5, L: 0.88, W: 0.5, cup: 0.1, curl: 0.4, ruf: 0.14, c: [0.92, 0.92, 0.92], cc: [0.42, 0.38, 0.12], cr: 0.13, seed: 0.2, spin: 0.3, nu: 6, nv: 9, k2: 0.95, jit: 0.04 }, R),
  hSun(o, R) { [[15, 1, 0.05, 0.62], [13, 0.8, 0.3, 0.74], [11, 0.6, 0.6, 0.88], [9, 0.42, 1.0, 1], [6, 0.26, 1.7, 1.06]].forEach(([pet, f, cup, k], q) => o.flower([0, 0, 0.05 * q], [0, 0, 1], { pet, L: 0.89 * f, W: 0.2, cup, curl: 0.45, ruf: 0.3, c: [0.95 * (0.7 + 0.3 * k), 0.95 * (0.42 + 0.56 * k), 0.95 * (0.3 + 0.6 * k)], seed: R(), spin: R() * 6, nu: 4, nv: 5, k2: 0.3 }, R)); },
  hDaisy: (o, R) => { for (let q = 0; q < 2; q++) o.flower([0, 0, -0.05 * q], [0, 0, 1], { pet: 14, L: 0.9 - 0.05 * q, W: 0.1, cup: 0.03, curl: 0.2, c: [0.96 - 0.12 * q, 0.95 - 0.12 * q, 0.92 - 0.12 * q], cc: q ? null : [0.86, 0.52, 0.04], cr: 0.3, seed: R(), spin: 0.24 * q, nu: 4, nv: 5, k2: 0.05, jit: 0.1 }, R); },
  carL(o, R) {
    o.leaf({ p: [0, -1.3, -0.95], d: [0, 1, 0], n: [0, 0, 1], L: 2.6, W: 1.3, curl: 0, fold: 0, kind: K_STEM, c: [0.06, 0.065, 0.05], nu: 2, nv: 2, bump: 0 });
    for (let i = 0; i < 190; i++) { const f = i / 190, a = R() * 6.28, s = 0.44 * (0.75 + 0.5 * R()), x = (R() - 0.5) * 2.3, y = (R() - 0.5) * 2.3, heart = R() < 0.5; o.leaf({ p: [x - cos(a) * s * 0.5, y - sin(a) * s * 0.5, -0.85 + 1.2 * f], d: [cos(a), sin(a) - 0.3, 0.1], n: [(R() - 0.5) * 1.2, 0.3 + (R() - 0.5) * 0.8, 1], L: s, W: s * (heart ? 0.42 : 0.3), curl: 0.7 * R(), fold: 0.3 * R(), kind: heart ? K_HEART : K_OVAL, seed: R(), c: NEU(0.34 + 0.36 * f + 0.14 * R(), (R() - 0.4) * 0.8), bump: 0.012 }); }
  },
  fRed: (o, R) => o.flower([0, 0, 0], [0, 0, 1], { pet: 5, L: 0.95, W: 0.5, cup: 0.12, curl: 0.3, ruf: 0.08, c: [0.94, 0.94, 0.94], cc: [0.5, 0.42, 0.34], cr: 0.14, seed: 0.4, spin: 0.3, nu: 4, nv: 6, k2: 0.25 }, R),
  fBlue(o, R) {   // 绣球的一小朵：四片宽宽的花瓣，两片在下、两片压在上面，中间一颗小珠子
    for (const q of [0, 1]) for (const s of [0, 1]) { const a = PI / 4 + (q * PI) / 2 + s * PI; o.leaf({ p: [cos(a) * 0.03, sin(a) * 0.03, 0.05 * q], d: [cos(a), sin(a), 0.05 + 0.1 * q], n: [-cos(a) * 0.12, -sin(a) * 0.12, 1], L: 1.06 - 0.03 * s, W: 0.6 - 0.05 * q, curl: 0.35, fold: 0.16, ruf: 0.07, kind: K_PETAL, seed: 0.7 + 0.3 * q + 0.13 * s, c: q ? [0.97, 0.97, 0.98] : [0.79, 0.8, 0.88], nu: 6, nv: 8, bump: 0.004, k2: 0.3 }); }
    o.disc([0, 0, 0.17], [0, 0, 1], 0.085, [0.82, 0.86, 0.62], 0.7);
  },
  fWist(o, R) {   // 紫藤的一小朵：上面一片翻开的大花瓣，下面两片深一点的合在一起
    o.leaf({ p: [0, -0.2, 0], d: [0, 1, 0.1], n: [0, -0.1, 1], L: 1.14, W: 0.86, curl: -0.3, fold: 0.12, kind: K_PETAL, seed: 0.3, c: [0.96, 0.95, 0.97], nu: 4, nv: 6, bump: 0.002, k2: 0.25 }); o.disc([0, 0.08, 0.16], [0, 0, 1], 0.13, [0.92, 0.86, 0.5], 0.5);
    for (const s of [-1, 1]) o.leaf({ p: [0.1 * s, 0.02, 0.2], d: [0.22 * s, -1, 0.1], n: [0.35 * s, 0, 1], L: 0.96, W: 0.36, curl: 0.3, fold: 0.3, kind: K_PETAL, seed: 0.5 + 0.1 * s, c: [0.64, 0.56, 0.8], nu: 3, nv: 5, bump: 0.002, k2: 0.2 });
  },
  fBlos: (o, R) => { o.flower([0, 0, 0], [0, 0, 1], { pet: 5, L: 0.95, W: 0.52, cup: 0.18, curl: 0.2, ruf: 0.1, c: [0.97, 0.92, 0.94], cc: null, seed: 0.6, spin: 0.2, nu: 4, nv: 6, k2: 0.5 }, R); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.1 + 0.02 * i; o.disc([cos(a) * r, sin(a) * r, 0.3], [0, 0, 1], 0.035, [0.86, 0.62, 0.3], R()); } },
});
Object.assign(SCENES, { tuft, tuft2: tuft });
const SEED = { tuft: 37, tuft2: 43, leaf: 11, leaf2: 29, holm: 5, needle: 3, bloom: 8, ivy: 17, trail: 23, daisy: 59, wist: 61, grass: 67, meadow: 71 };
const BG = { leaf: [0.6, 0.6, 0.52], leaf2: [0.6, 0.6, 0.52], holm: [0.55, 0.55, 0.5], needle: [0.55, 0.55, 0.5], tuft: [0.5, 0.5, 0.44], tuft2: [0.5, 0.5, 0.44], bloom: [0.5, 0.45, 0.46] };

// ================= 拍照用的着色器 =================
const NOISE = `
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
const LEAF_VS = `
attribute vec3 aC; attribute vec4 aK; varying vec2 vU; varying vec3 vN, vC; varying vec4 vK; varying float vZ;
void main() { vU = uv; vN = normal; vC = aC; vK = aK; vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const LEAF_FS = `
varying vec2 vU; varying vec3 vN, vC; varying vec4 vK; varying float vZ; uniform float uMode, uPix;
${NOISE}
const float PI1 = 3.14159265;
void main() {
  float k = vK.x, sd = vK.y, u = vU.x, v = vU.y, au = abs(u), h = 0.0, ins = 1.0, mo = vn(vec2(u * 2.6, v * 5.0) + sd * 91.0), fi = vn(vec2(u * 13.0, v * 34.0) + sd * 37.0);
  vec3 c = vC, N = normalize(vN); float leaf = 0.0;
  if (k < 1.5) {                                  // 0 心形锯齿叶、1 椭圆叶
    float p = k < 0.5 ? pow(max(0.0, sin(PI1 * pow(v, 0.56))), 0.82) * (1.0 - 0.34 * smoothstep(0.7, 1.0, v)) : pow(max(0.0, sin(PI1 * pow(v, 0.88))), 0.92);
    if (k < 0.5) p *= 0.925 + 0.1 * fract(v * 17.0 - au * 0.8 + 0.25);
    ins = p - au; float w = au / max(p, 0.05), md = 1.0 - smoothstep(0.012, 0.055, au), n = k < 0.5 ? 7.5 : 11.0, s = v * n - au * (k < 0.5 ? 3.0 : 2.4) + 0.2 * (mo - 0.5), f = abs(fract(s) - 0.5) * 2.0, ve = smoothstep(0.78, 0.97, f) * (1.0 - 0.55 * w) * step(0.03, v);
    h = (1.0 - ve) * (1.0 - md) * (0.62 + 0.2 * cos(f * PI1)) + 0.22 * fi;
    c *= 0.8 + 0.34 * mo + 0.1 * (fi - 0.5); c = mix(c, c * vec3(1.32, 1.26, 1.02) + 0.012, md * 0.8 + ve * 0.42); c *= 1.0 - 0.16 * smoothstep(0.72, 1.0, w);
    if (fract(sd * 7.31) > 0.86) c = mix(c, c * vec3(1.35, 0.95, 0.5), smoothstep(0.7, 1.0, w + 0.35 * (mo - 0.5)) * 0.8);   // 偶尔一片焦边
    leaf = 1.0;
  } else if (k < 2.5) {                           // 2 常春藤：五裂、叶脉浅色
    vec2 q = vec2(u * 0.5, v - 0.26); float r = length(q), a = abs(atan(q.x, q.y));
    float R1 = 0.74 * (1.0 - 0.45 * smoothstep(0.0, 0.62, a)), R2 = 0.5 * (1.0 - 0.42 * smoothstep(0.0, 0.55, abs(a - 1.12))), R3 = 0.33 * (1.0 - 0.42 * smoothstep(0.0, 0.62, abs(a - 2.25)));
    ins = max(R1, max(R2, R3)) - r;
    float ve = 0.0; vec3 A = vec3(0.0, 1.12, 2.25); for (int i = 0; i < 3; i++) { float da = a - (i == 0 ? A.x : i == 1 ? A.y : A.z), d = abs(sin(da)) * r; if (cos(da) > 0.0) ve = max(ve, (1.0 - smoothstep(0.003, 0.013 - 0.008 * r, d))); }
    float br = smoothstep(0.86, 1.0, abs(fract(r * 13.0 + a * 1.2) - 0.5) * 2.0) * 0.4;
    h = (1.0 - ve) * 0.7 + 0.25 * fi - br * 0.3; c *= 0.76 + 0.42 * mo + 0.12 * (fi - 0.5); c = mix(c, c * 1.5 + vec3(0.045, 0.06, 0.03), clamp(ve * 0.75 + br * 0.4, 0.0, 1.0)); c *= 1.0 - 0.42 * smoothstep(0.07, 0.0, ins);
    leaf = 1.0;
  } else if (k < 4.5) { ins = 1.0 - 0.9 * smoothstep(0.7, 1.0, v) - au; c *= 0.8 + 0.4 * v; N = normalize(N + vec3(0.0, 0.0, 0.3)); }   // 4 针
  else if (k < 5.5) { c *= 0.7 + 0.6 * vn(vec2(u * 4.0, v * 30.0) + sd * 50.0); h = fi; }                                                  // 5 茎
  else if (k < 6.5) {                             // 6 天竺葵：圆叶、波浪边、一圈深色
    vec2 q = vec2(u * 0.5, v - 0.44); float r = length(q), a = atan(q.x, q.y), aa = abs(a);
    ins = 0.47 * (1.0 + 0.05 * cos(a * 9.0) + 0.018 * cos(a * 27.0)) * (0.3 + 0.7 * smoothstep(0.0, 0.42, PI1 - aa)) - r;
    float f = abs(fract(a * 1.432 + 0.5) - 0.5) * 2.0, ve = smoothstep(0.86, 0.985, 1.0 - f) * smoothstep(0.02, 0.1, r); h = (1.0 - ve) * 0.7 + 0.25 * fi;
    c *= 0.82 + 0.32 * mo; c *= 1.0 - 0.42 * smoothstep(0.07, 0.02, abs(r - 0.26 - 0.03 * cos(a * 9.0))); c = mix(c, c * 1.35 + 0.01, ve * 0.6); leaf = 1.0;
  } else if (k < 8.5) { float r = length(vec2(u, v * 2.0 - 1.0)); ins = 1.0 - r; h = vn(vU * vec2(9.0, 18.0) + sd * 20.0); c *= 0.62 + 0.7 * h * (1.0 - 0.4 * r); N = normalize(N + vec3(u, v * 2.0 - 1.0, 0.0) * 0.5); }   // 8 花心
  else if (k < 9.5) { ins = (1.0 - pow(v, 2.4)) * (0.75 + 0.25 * smoothstep(0.0, 0.15, v)) - au; float md = 1.0 - smoothstep(0.05, 0.22, au); c *= (0.55 + 0.6 * v) * (0.9 + 0.2 * vn(vec2(u * 6.0, v * 3.0) + sd * 9.0)); c = mix(c, c * 1.25, md * 0.6); h = abs(sin(u * 9.0)); leaf = 1.0; }   // 9 草
  else {                                          // 10 花瓣：前面宽、顶上一点点凹，根部颜色照 k2 变深
    float p = pow(max(0.0, sin(PI1 * min(1.0, pow(v, 1.35) * 0.9 + 0.05))), 0.6); ins = min(p - au, 1.0 - 0.07 * exp(-u * u * 26.0) - v);
    float st = vn(vec2(u * 11.0, v * 1.6) + sd * 63.0); h = st; c *= 0.88 + 0.22 * st; c = mix(c, c * mix(vec3(0.72, 0.6, 0.72), vec3(0.42, 0.2, 0.42), vK.z), (1.0 - smoothstep(0.05, 0.6, v)) * (0.35 + 0.65 * vK.z)); c *= 0.9 + 0.16 * v;
  }
  if (ins < 0.0) discard;
  if (!gl_FrontFacing) { N = -N; if (leaf > 0.5) c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(1.05, 1.14, 0.9), 0.24) * 1.1; }
  if (uMode < 0.5) gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), 1.0);
  else if (uMode < 1.5) { N = normalize(N + vec3(-dFdx(h), -dFdy(h), 0.0) * uPix * vK.w); if (N.z < 0.02) N = normalize(vec3(N.xy, 0.02)); gl_FragColor = vec4(N * 0.5 + 0.5, clamp(vZ * 0.5 + 0.5, 0.0, 1.0)); }
  else gl_FragColor = vec4(vec3(k > 4.5 && k < 5.5 ? 0.42 : 0.125), 1.0);
}`;
const QUAD_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// 把两倍大的底片缩成一格：颜色乘上凹处的暗、透明的地方填旁边叶子的颜色（缩小时边缘才不会发黑）
const MIX_FS = `
varying vec2 vUv; uniform sampler2D tC, tN, tT; uniform vec2 uUse, uPx; uniform vec3 uBg; uniform float uOut, uAsp;
void main() {
  vec2 p = vUv * uUse; vec4 s = vec4(0.0); vec3 n = vec3(0.0); float hz = 0.0, tk = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 q = p + (vec2(float(i), float(j)) - 0.5) * uPx; vec4 c = texture2D(tC, q), m = texture2D(tN, q); s += vec4(c.rgb * c.rgb * c.a, c.a); n += (m.xyz * 2.0 - 1.0) * c.a; hz += m.a * c.a; tk += texture2D(tT, q).r * c.a; }
  float a = s.a * 0.25, ao = 1.0; vec3 col = uBg; float tr = 0.6;
  if (s.a > 0.0) {
    col = s.rgb / s.a; hz /= s.a; n = normalize(n + vec3(0.0, 0.0, 1e-4)); tr = pow(0.56, max(0.0, tk / s.a * 8.0 - 1.0));
    float oc = 0.0, ow = 0.0;
    for (int k = 0; k < 40; k++) { float f = (float(k) + 0.5) / 40.0, r = 0.075 * f, an = float(k) * 2.39996; vec2 q = p + vec2(cos(an), sin(an)) * r * uUse * vec2(1.0 / uAsp, 1.0); if (q.x < 0.0 || q.y < 0.0 || q.x > uUse.x || q.y > uUse.y) continue; float w = 1.0 - 0.7 * f, d = texture2D(tN, q).a * texture2D(tC, q).a - hz; oc += w * clamp((d - 0.006 - 0.05 * f) * 16.0, 0.0, 1.0); ow += w; }
    ao = 1.0 - 0.82 * oc / max(ow, 1e-3);
  } else {
    vec4 d = vec4(0.0); float w = 1.0;
    for (int r = 1; r < 7; r++) { float R = exp2(float(r)) * 1.4; for (int k = 0; k < 8; k++) { float an = float(k) * 0.7854 + float(r) * 0.4; vec2 q = clamp(p + vec2(cos(an), sin(an)) * R * uPx, vec2(0.0), uUse); vec4 c = texture2D(tC, q); d += vec4(c.rgb * c.rgb, 1.0) * c.a * w; } w *= 0.05; }
    if (d.a > 0.0) col = d.rgb / d.a; n = vec3(0.0, 0.0, 1.0);
  }
  gl_FragColor = uOut < 0.5 ? vec4(sqrt(col * mix(1.0, ao, 0.78)), a) : vec4(n.xy * 0.5 + 0.5, tr, ao);
}`;
// 树皮：直的裂沟、一块块翘起来的老皮、青苔斑；四边接得起来（周期杂讯）
const BARK_FS = `
varying vec2 vUv; uniform float uOut; uniform vec2 uPx;
float hp(vec2 i, vec2 per) { i = mod(i, per); vec2 p = fract((i + 7.3) * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float np(vec2 p, vec2 per) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hp(i, per), hp(i + vec2(1, 0), per), f.x), mix(hp(i + vec2(0, 1), per), hp(i + vec2(1, 1), per), f.x), f.y); }
float fb(vec2 p, vec2 per) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * np(p, per); p *= 2.0; per *= 2.0; a *= 0.5; } return s; }
vec2 cell(vec2 p, vec2 per) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(hp(i + g, per), hp(i + g + 41.0, per)); float d = length(g + 0.15 + 0.7 * o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b); }
float ht(vec2 u) {   // u：横（绕树一圈）、直（顺着树干）。竖着的长裂纹，弯弯曲曲、有的并在一起；裂纹中间是一条条厚厚的皮，上面有细细的竖丝
  vec2 w = vec2(fb(u * vec2(4.0, 3.0), vec2(4.0, 3.0)), fb(u * vec2(4.0, 3.0) + 19.0, vec2(4.0, 3.0))) - 0.5;
  float r1 = abs(fb(vec2(u.x * 9.0, u.y * 2.0) + w * vec2(3.2, 1.0), vec2(9.0, 2.0)) - 0.48) * 2.0, r2 = abs(fb(vec2(u.x * 17.0, u.y * 4.0) + w * vec2(4.0, 1.5) + 7.0, vec2(17.0, 4.0)) - 0.5) * 2.0;
  vec2 c = cell(vec2(u.x * 7.0, u.y * 2.0) + w * vec2(2.4, 1.2), vec2(7.0, 2.0)); float cr = smoothstep(0.0, 0.16, c.y - c.x), pl = smoothstep(0.015, 0.26, r1) * mix(1.0, cr, 0.55), fi = smoothstep(0.0, 0.2, r2);
  float gr = fb(vec2(u.x * 48.0, u.y * 7.0) + w * 6.0, vec2(48.0, 7.0));
  return 0.12 + 0.72 * pl * (0.62 + 0.38 * fi) * (0.6 + 0.4 * fb(u * vec2(9.0, 7.0) + 3.0, vec2(9.0, 7.0))) + 0.4 * (gr - 0.5) * (0.35 + 0.65 * pl) + 0.12;
}
void main() {
  vec2 u = (vUv - 0.5) * (512.0 / 448.0) + 0.5; float h = ht(u);
  if (uOut < 0.5) {
    float m = fb(u * vec2(3.0, 3.0) + 5.0, vec2(3.0, 3.0)), g = fb(u * vec2(32.0, 16.0), vec2(32.0, 16.0)); vec3 c = mix(vec3(0.075, 0.054, 0.039), mix(vec3(0.135, 0.098, 0.07), vec3(0.235, 0.187, 0.146), smoothstep(0.4, 0.85, h + 0.5 * (g - 0.5))), smoothstep(0.12, 0.5, h));
    c = mix(c, vec3(0.17, 0.205, 0.085) * (0.7 + 0.6 * g), smoothstep(0.52, 0.68, m) * smoothstep(0.25, 0.6, h) * 0.6); c = mix(c, vec3(0.42, 0.43, 0.36), smoothstep(0.66, 0.74, fb(u * vec2(7.0, 7.0) + 11.0, vec2(7.0, 7.0))) * smoothstep(0.4, 0.7, h) * 0.55);
    gl_FragColor = vec4(sqrt(c * (0.8 + 0.4 * g)), clamp(h, 0.0, 1.0));
  } else { float k = 1.6, hx = ht(u + vec2(uPx.x, 0.0)), hy = ht(u + vec2(0.0, uPx.y)); vec3 n = normalize(vec3((h - hx) * k / (uPx.x * 40.0), (h - hy) * k / (uPx.y * 40.0), 1.0)); gl_FragColor = vec4(n.xy * 0.5 + 0.5, 0.0, clamp(0.35 + 0.75 * h, 0.0, 1.0)); }
}`;
const BLIT_FS = `varying vec2 vUv; uniform sampler2D tS; uniform float uOut; void main() { vec4 c = texture2D(tS, vUv); vec3 l = mix(c.rgb / 12.92, pow((c.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, c.rgb)); gl_FragColor = uOut < 0.5 ? vec4(sqrt(l), c.a) : vec4(0.5, 0.5, 0.42, 1.0); }`;

// ================= 拍照 =================
// 回 { A, B, tiles, ms }；canvas＝{ 名字: 画布 }，直接搬进合图的几块（长旗、白布）
// 提早编译的清单（map.js 第一秒就送去编）：[顶点, 片段, 其他设定]；设定要跟下面真的材质一样
export const earlyFlora = () => [[LEAF_VS, LEAF_FS, { side: THREE.DoubleSide }], [LEAF_VS, LEAF_FS, { side: THREE.DoubleSide, blending: THREE.CustomBlending }], [QUAD_VS, MIX_FS], [QUAD_VS, BARK_FS], [QUAD_VS, BLIT_FS]];
// 拍照要用的叶子、枝条（只算形状；另外一条线可以先算好，见 geow.js）→ { 哪一格: 形状 }
const sceneGeo = (k) => {
  const o = pen(); SCENES[k](o, rng((SEED[k] || 100 + Object.keys(SCENES).indexOf(k)) * 7919 + 13));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.U, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(o.C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(o.K, 4)); g.setIndex(o.I); return g;
};
export const floraGeo = () => Object.fromEntries(Object.keys(SCENES).map((k) => [k, sceneGeo(k)]));
export function bakeFlora(renderer, { half = false, canvas = {}, only = null, geo = null } = {}) {   // geo＝先算好的 floraGeo()
  if (!renderer || !renderer.isWebGLRenderer || renderer.stub) { const t = new THREE.Texture(); return { A: t, B: t, W: AW, H: AH, tris: 0, ms: 0 }; }   // node 里跑的检查没有显卡
  const t0 = performance.now(), S = half ? 0.5 : 1, W = AW * S, H = AH * S, SS = 2, big = 1024 * S * SS;
  const rt = (w, h, opt = {}) => { const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false, ...opt }); r.texture.colorSpace = THREE.NoColorSpace; return r; };
  const A = rt(W, H), B = rt(W, H), nC = rt(big, big, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), nN = rt(big, big, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), nT = rt(big, big, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  for (const r of [A, B]) { const t = r.texture; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = min(8, renderer.capabilities?.getMaxAnisotropy?.() || 1); t.generateMipmaps = false; }
  const uL = { uMode: { value: 0 }, uPix: { value: 1 } }, leafM = new THREE.ShaderMaterial({ uniforms: uL, vertexShader: LEAF_VS, fragmentShader: LEAF_FS, side: THREE.DoubleSide }), addM = new THREE.ShaderMaterial({ uniforms: uL, vertexShader: LEAF_VS, fragmentShader: LEAF_FS, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const uM = { tC: { value: nC.texture }, tN: { value: nN.texture }, tT: { value: nT.texture }, uUse: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2(1 / big, 1 / big) }, uBg: { value: new THREE.Vector3() }, uOut: { value: 0 }, uAsp: { value: 1 }, tS: { value: null } };
  const full = (fs) => new THREE.ShaderMaterial({ uniforms: uM, vertexShader: QUAD_VS, fragmentShader: fs, depthTest: false, depthWrite: false }), mixM = full(MIX_FS), barkM = full(BARK_FS), blitM = full(BLIT_FS);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mixM), qs = new THREE.Scene(), ls = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10); quad.frustumCulled = false; qs.add(quad); cam.position.z = 4; cam.updateMatrixWorld();
  // 记住画家原来的设定，拍完还原
  const old = { t: renderer.getRenderTarget(), ac: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sh: renderer.shadowMap.autoUpdate };
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  const draw = (target, x, y, w, h, scene, clear) => { target.viewport.set(x, y, w, h); target.scissor.set(x, y, w, h); target.scissorTest = true; renderer.setRenderTarget(target); if (clear) { renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false); } renderer.render(scene, cam); };
  const dst = (k) => { const [x, y, w, h] = TILES[k]; return [x * S, H - (y + h) * S, w * S, h * S]; };
  const both = (k, m, last) => { quad.material = m; for (const [r, o] of [[A, 0], [B, 1]]) { uM.uOut.value = o; r.texture.generateMipmaps = last; draw(r, ...dst(k), qs, true); } };
  let tris = 0; const list = Object.keys(SCENES).filter((k) => !only || only.includes(k));
  for (const k of list) {
    const [, , w, h] = TILES[k], a = w / h, g = (geo && geo[k]) || sceneGeo(k); tris += g.index.count / 3;
    const mesh = new THREE.Mesh(g, leafM); mesh.frustumCulled = false; ls.add(mesh); cam.left = -a; cam.right = a; cam.updateProjectionMatrix();
    const pw = w * S * SS, ph = h * S * SS; uL.uPix.value = ph / 2;
    uL.uMode.value = 0; draw(nC, 0, 0, pw, ph, ls, true); uL.uMode.value = 1; draw(nN, 0, 0, pw, ph, ls, true); mesh.material = addM; uL.uMode.value = 2; draw(nT, 0, 0, pw, ph, ls, true);
    uM.uUse.value.set(pw / big, ph / big); uM.uAsp.value = a; uM.uBg.value.set(...(BG[k] || (/^(one|car)/.test(k) ? [0.6, 0.6, 0.55] : /^[hf][A-Z]/.test(k) ? [0.8, 0.8, 0.8] : [0.1, 0.2, 0.06]))); both(k, mixM, false); ls.remove(mesh); g.dispose();
  }
  for (const k in canvas) { const t = new THREE.CanvasTexture(canvas[k]); t.colorSpace = THREE.NoColorSpace; uM.tS.value = t; both(k, blitM, false); t.dispose(); }
  uM.uPx.value.set(1 / (448 * S), 1 / (448 * S)); both('bark', barkM, true);   // 最后一格画完才算缩小版（每画一格都算一次太浪费）
  renderer.setRenderTarget(old.t); renderer.autoClear = old.ac; renderer.setClearColor(old.cc, old.ca); renderer.shadowMap.autoUpdate = old.sh;
  for (const r of [nC, nN, nT]) r.dispose(); for (const m of [leafM, addM, mixM, barkM, blitM]) m.dispose(); quad.geometry.dispose();
  return { A: A.texture, B: B.texture, UVR, rtA: A, rtB: B, W, H, tris, ms: performance.now() - t0 };   // UVR＝每一格在合图的哪里：家里的盆栽要用（dress.js 交出去的那份 flora 写了三次、后面的把前面带 UVR 的盖掉，家里的植物一直没画出来）
}

// ================= 植物的光（电影感主要靠这里）=================
// 给 MeshLambertMaterial 的着色器打补丁（onBeforeCompile 里叫）。map 要设成合图 A。
//   ① 法线＝树冠大致的圆弧（vNormal）+ 每片叶子自己朝哪边（合图 B）→ 整棵树有大块明暗、每片叶子又各闪各的
//   ② 透光：太阳在叶子背后，叶子变成发亮的黄绿色（几层叠在一起就透不过来）；树冠边缘薄，逆光时有一圈亮边
//   ③ 叶面的油光：太阳的小亮点 + 天空的反光
//   ④ 影子往外量一点：最外面那层叶子不会被自己人挡得斑斑点点
// U＝{ uFk: (叶子法线占几成, 透光几倍, 油光几倍, 凹处暗几成), uFs: 影子往外量几米 }
// FLORA_T：全部植物共用、照时间变的几个数＝(月光勾边几倍, 空气感几成, 灯光透过叶子几倍, 备用)；dress.js 的 setTime 设
export const FLORA_T = { value: new THREE.Vector4(0, 0.3, 1, 0) };
export const floraTime = (name) => { FT_U.value.set(...({ day: [0.72, 0.5, 0.85, 0], dusk: [0.55, 0.13, 0.6, 0], night: [0.55, 0.35, 0.8, 0] }[name] || [0.72, 0.5, 0.85, 0])); return FLORA_T.value.set(...({ day: [0, 0.3, 1, 0], dusk: [0, 0.32, 1.3, 0], night: [1, 0.3, 1.5, 0] }[name] || [0, 0.3, 1, 0])); };
export const floraUniforms = () => ({ uFk: { value: new THREE.Vector4(0.62, 1, 1, 0.85) }, uFs: { value: 0.22 } });
// 树冠里面（2026-12-24 裁判「树冠压成近黑一团」）：真的树冠里，光在一层层叶子之间弹来弹去、又透下来，最暗的地方也看得见叶片
//   FT_LIFT：很暗的叶子底色往上抬（亮的不动）；FT_SKY：天光从头顶透过叶子（从底下往上看最明显）；FT_SUN：太阳在后面时整片透亮、叶边更亮；uFt.x＝天光透几成、y＝太阳透几成、z＝暗部最少几成
export const FT_U = { value: new THREE.Vector4(1, 1, 1, 0) };
const FT_LIFT = '\n{ float fT0 = FT_ON; float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb *= mix(1.0, clamp(pow(0.075 / max(l, 1e-3), 0.4), 1.0, 2.1), fT0 * uFt.z); }';
export function floraLight(sh, flora, U0) {
  const { tree = '', ...U } = U0, TR = (s) => (tree ? s : ''); Object.assign(sh.uniforms, U, { tFB: { value: flora.B }, uFn: FLORA_T });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFs;')
    .replace('#include <shadowmap_vertex>', '#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\nworldPosition.xyz += transformNormalByInverseViewMatrix(transformedNormal, viewMatrix) * uFs;\n#endif\n#include <shadowmap_vertex>');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D tFB;\nuniform vec4 uFk, uFn;\nvec4 fB; vec3 fLn, fCr, fSp = vec3(0.0); float fSolid = 0.0;' + TR(`\n#define FT_ON (${tree})\nuniform vec4 uFt;`)); if (tree) sh.uniforms.uFt = FT_U; sh.fragmentShader = sh.fragmentShader
    .replace('#include <map_fragment>', `
{ vec4 fA = texture2D(map, vMapUv); fB = texture2D(tFB, vMapUv);
  vec2 dx = dFdx(vMapUv) * vec2(${AW}.0, ${AH}.0), dy = dFdy(vMapUv) * vec2(${AW}.0, ${AH}.0); float ml = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-8));
  fA.a *= 1.0 + ml * (vMapUv.x > 0.75 && vMapUv.y > 0.5 ? 0.17 : 0.3);                         // 远了缩小的图会越来越透明，补回来（树才不会越远越秃）
  diffuseColor *= vec4(fA.rgb * fA.rgb, min(1.0, fA.a)); }${TR(FT_LIFT)}`)
    .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{ vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv); float dt = s0.x * s1.y - s1.x * s0.y, sg = dt < 0.0 ? -1.0 : 1.0;
  vec3 G = normalize(cross(e0, e1)), T = (e0 * s1.y - e1 * s0.y) * sg, Bt = (e1 * s0.x - e0 * s1.x) * sg; vec2 nb = fB.xy * 2.0 - 1.0;
  fCr = normalize(vNormal); fLn = normalize(normalize(T + 1e-9) * nb.x + normalize(Bt + 1e-9) * nb.y + (fCr * 0.8 + G * 0.22) * max(0.35, sqrt(max(0.0, 1.0 - dot(nb, nb)))));
  normal = normalize(mix(fCr, fLn, uFk.x)); }`)
    .replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment.replace(/void RE_Direct_Lambert\([\s\S]*?\n}/, `
vec3 fTrC(vec3 c) { float l = dot(c, vec3(0.3, 0.6, 0.1)), g = smoothstep(0.04, 0.3, (c.g - max(c.b, c.r * 0.86)) / max(c.g, 1e-4)); return mix(mix(c, vec3(1.06, 0.98, 0.96) * l, 0.3) * 0.5, mix(c, vec3(1.3, 1.26, 0.22) * l, 0.5), g); }   // 透过来的光：叶子偏黄、更艳；花瓣照自己的颜色（以前白花也染成黄的）
void RE_Direct_Lambert(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, V = geometryViewDir, C = directLight.color; float nl = dot(geometryNormal, L), w = saturate((nl + 0.22) / 1.22);
  C *= mix(0.62, 1.32, smoothstep(-0.45, 0.6, dot(fCr, L)));   // 整棵树冠：向阳那半边亮、背阳那半边暗
  reflectedLight.directDiffuse += C * w * mix(w, 1.0, 0.4) * 1.08 * BRDF_Lambert(material.diffuseColor);
  float bk = saturate(-dot(fLn, L)), vl = pow(saturate(dot(V, -normalize(L + fLn * 0.3))), 3.0);
  reflectedLight.directDiffuse += C * fTrC(material.diffuseColor) * fB.z * uFk.y * (0.5 * bk + 1.1 * vl) * RECIPROCAL_PI;
  vec3 H = normalize(L + V); float nh = saturate(dot(fLn, H)), vh = saturate(dot(V, H)), a2 = 0.075, d = nh * nh * (a2 - 1.0) + 1.0;
  fSp += C * saturate(dot(fLn, L)) * (a2 / (3.14159 * d * d)) * (0.04 + 0.96 * pow(1.0 - vh, 5.0)) * 0.3 * uFk.z;
}`))
    .replace('#include <opaque_fragment>', `
{ float ao = mix(1.0, fB.a, uFk.w${TR(' * (1.0 - 0.34 * FT_ON)')}); vec3 V = normalize(vViewPosition); totalEmissiveRadiance *= mix(vec3(1.0), vec3(1.12, 1.0, 0.72) * (0.8 + 0.9 * fB.z), 0.8) * uFn.z; totalEmissiveRadiance /= 1.0 + 0.9 * max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b));   // 灯旁边的叶子：光透过去，暖的
${TR('if (uFn.x > 0.0) { float el = dot(totalEmissiveRadiance, vec3(0.3, 0.6, 0.1)); totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.3, 0.95, 0.52) * el, 0.4 * FT_ON) * mix(1.0, 0.62 / (1.0 + 2.2 * el), FT_ON * uFn.x); }')}
#if NUM_HEMI_LIGHTS > 0
  float hUp = dot(fCr, hemisphereLights[0].direction);
#else
  float hUp = 0.0;
#endif
  outgoingLight = reflectedLight.directDiffuse * mix(1.0, ao, 0.4) + reflectedLight.indirectDiffuse * mix(ao, 1.0, 0.12) * mix(1.02, 1.3, smoothstep(-0.7, 0.8, hUp)) + reflectedLight.indirectSpecular * ao * 2.2 + totalEmissiveRadiance + fSp * ao;
${TR(`{ vec3 fU = viewMatrix[1].xyz, tC = fTrC(diffuseColor.rgb); float un = smoothstep(0.35, -0.75, dot(V, fU)), th = mix(0.4, 1.0, fB.z) * FT_ON;   // un＝从底下往上看
#if NUM_HEMI_LIGHTS > 0
  outgoingLight += hemisphereLights[0].skyColor * tC * RECIPROCAL_PI * th * uFt.x * (0.3 + 1.15 * un) * mix(ao, 1.0, 0.2);
#endif
#if NUM_DIR_LIGHTS > 0
  float bl = saturate(0.42 - 0.58 * dot(V, directionalLights[0].direction)), eg = 1.0 - abs(dot(fLn, V)); outgoingLight += directionalLights[0].color * tC * RECIPROCAL_PI * th * uFt.y * (0.1 + 0.62 * bl * bl + 0.5 * bl * bl * eg * eg) * mix(ao, 1.0, 0.2);
#endif
}`)}
#if NUM_HEMI_LIGHTS > 0
  float fr = 0.03 + 0.16 * pow(1.0 - min(1.0, abs(dot(fLn, V))), 3.0); outgoingLight += mix(hemisphereLights[0].groundColor * 0.4, hemisphereLights[0].skyColor, 0.5 + 0.5 * dot(reflect(-V, fLn), hemisphereLights[0].direction)) * fr * ao * 0.26 * uFk.z;
#endif
#if NUM_DIR_LIGHTS > 0
  { vec3 L = directionalLights[0].direction; float wr = saturate(0.5 + 0.5 * dot(fCr, L)); outgoingLight += directionalLights[0].color * fTrC(diffuseColor.rgb) * RECIPROCAL_PI * mix(0.35, 1.0, fB.z) * (uFk.y * (0.1 + 0.2 * wr * wr) + min(uFk.y, 1.2) * (1.0 - uFn.x) * (0.07 + 0.42 * pow(saturate(0.45 - 0.55 * dot(V, L)), 2.0))) * mix(ao, 1.0, 0.3);   // 树里面一层层漏下来的光
    float rm = 1.0 - abs(dot(fCr, V)), vl = pow(saturate(dot(V, -L)), 5.0); outgoingLight += directionalLights[0].color * fTrC(diffuseColor.rgb) * fB.z * uFk.y * vl * rm * rm * 0.5;
    if (uFn.x > 0.0) { float sd = smoothstep(-0.25, 0.75, dot(fCr, L)), e = 1.0 - abs(dot(fCr, V)), lf = 0.35 + 0.65 * saturate(dot(fLn, normalize(L + V * 0.35))); outgoingLight += directionalLights[0].color * uFn.x * uFk.z * sqrt(uFk.z) * sd * lf * ao * (0.004 + 0.028 * e * e * e + ${tree ? 'mix(0.19, 0.1, FT_ON)' : '0.19'} * diffuseColor.g) + directionalLights[0].color * uFn.x * (saturate(dot(V, -L)) * fB.z * (0.05 + 0.3 * e * e) + 0.035 * ao) * (0.02 + diffuseColor.rgb); } }   // 月光：朝月亮那半边一团团浮出来，边上一圈银边
#endif
  if (uFn.x > 0.0) { vec3 nE = outgoingLight - totalEmissiveRadiance; outgoingLight = mix(nE, vec3(0.74, 0.95, 1.24) * dot(nE, vec3(0.3, 0.6, 0.1)), (0.42${TR(' + FT_ON * (0.16 + 0.34 * smoothstep(-0.05, 0.25, (max(diffuseColor.b, diffuseColor.r) - diffuseColor.g) / max(diffuseColor.b, 1e-3)))')}) * uFn.x) + totalEmissiveRadiance; }   // 月光下颜色收一点（紫花、绿叶不荧光），灯照到的照旧
#if NUM_HEMI_LIGHTS > 0
  { float hz = uFn.y * (1.0 - exp(-max(0.0, length(vViewPosition) - 14.0) / 120.0)); outgoingLight = mix(outgoingLight, hemisphereLights[0].skyColor * 0.13, hz * 0.8); }   // 空气：远一点的树淡一点、冷一点，前后分得开
#endif
}
#include <opaque_fragment>`);
}

// ================= 照片上那几片真的叶子 =================
// 把「拍照用的那一枝」抄下来：最靠前面的几片、最靠后面的几片（从树底下往上看，看到的是背面）。每片存四个角、朝向、颜色（座标跟照片一样：横直 -1～1、z 朝镜头）
//   one＝贴哪一张单片近照；f、b＝前后各挑几片备用；gap＝两片至少隔多远；base＝那张近照本来多亮
const LIFT = { leaf: ['oneH', 20, 12, 0.17, 0.62], leaf2: ['oneH', 20, 12, 0.16, 0.62], holm: ['oneO', 34, 20, 0.11, 0.62], bloom: ['fBlos', 30, 18, 0.1, 0.85], ivy: ['oneI', 44, 0, 0.12, 1], trail: ['oneI', 60, 0, 0.075, 1] }, LFT = {};
export function lifted(tile) {
  if (LFT[tile] !== undefined) return LFT[tile]; const Z = LIFT[tile]; if (!Z) return (LFT[tile] = null);
  const [one, nf, nb, gap, base] = Z, o = pen(), lf = o.leaf, fw = o.flower, L = []; let inF = false;
  const add = (p, d, n, l, W, cu, c, mid) => { const t = unit(d), q = dot(n, t), m = unit([n[0] - t[0] * q, n[1] - t[1] * q, n[2] - t[2] * q]), b = cross(t, m), a0 = mid ? -l : 0, P = [[-1, a0], [1, a0], [1, l], [-1, l]].map(([s, a], i) => [0, 1, 2].map((k) => p[k] + b[k] * s * W + t[k] * a - (i > 1 ? m[k] * cu : 0))); L.push({ P, m, b, c: c.map((v) => v / base), mid: [0, 1, 2].map((k) => p[k] + (mid ? 0 : t[k] * l * 0.5)) }); };
  o.leaf = (q) => { if (!inF && tile !== 'bloom') add(q.p, q.d, q.n, q.L * 0.98, q.W, q.L * 0.32 * (q.curl || 0), q.c, false); return lf(q); };   // 花枝里夹的嫩叶不抄
  o.flower = (p, n, q, R) => { const u = unit(n), t = unit(cross(abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u)); add([0, 1, 2].map((k) => p[k] + u[k] * q.L * 0.25), t, u, q.L * 1.08, q.L * 1.08, 0, q.c, true); inF = true; fw.call(o, p, n, q, R); inF = false; };
  SCENES[tile](o, rng(SEED[tile] * 7919 + 13));
  const pick = (S, n) => { const out = []; for (const g of [gap, gap * 0.6, 0]) for (const q of S) { if (out.length >= n) break; if (max(abs(q.mid[0]), abs(q.mid[1])) > 0.9 || out.includes(q) || out.some((e) => hypot(e.mid[0] - q.mid[0], e.mid[1] - q.mid[1]) < g)) continue; out.push(q); } return out; }, by = L.slice().sort((p, q) => q.mid[2] - p.mid[2]);
  return (LFT[tile] = { one, f: pick(by, nf), b: pick(by.slice().reverse(), nb) });
}

// ================= 长一棵树 =================
// k＝dress.js 的 kit()（k.sv 放一个点、k.S.i 编号、k.sk 圆管和曲面、k.CD 记每张叶片卡、k.RD 记每根枝）
// 真的一级一级分枝：树干（脚下慢慢张开成树根）→ 大枝 → 每个「叶团」一根枝；叶团大小不一、互相咬进去，叶片卡有的贴着球面、有的往外戳
const LEAFG = ['#34531f', '#4e752f', '#86a446'], LILAC = ['#856cba', '#b99fdf', '#e8daf8'], SNOW = ['#a7a3ae', '#dcd3d6', '#f6eeea'], HOLM = ['#2b4b28', '#436a36', '#7a984c'], FIR = ['#25422b', '#426840', '#7c9c56'], CYP = ['#182c20', '#365539', '#718e56'];
export const FTREE = {
  linden: { form: 'round', cy: 4.9, rx: 3.0, ry: 2.9, tr: 0.21, tiles: ['leaf', 'leaf2'], lobes: 19, card: 1.05, pal: LEAFG },                                            // 椴树：圆冠、中绿
  holm: { form: 'round', cy: 4.35, rx: 2.75, ry: 2.4, tr: 0.23, tiles: ['holm'], lobes: 18, card: 1.0, pal: HOLM },                                                       // 冬青栎：常绿、深一点、叶子小
  lilac: { form: 'round', cy: 4.25, rx: 2.75, ry: 2.3, tr: 0.17, tiles: ['bloom'], lobes: 17, card: 1.02, pal: LILAC, tiles2: ['leaf'], pal2: LEAFG, k2: 0.07 },           // 开淡紫花
  snow: { form: 'round', cy: 4.25, rx: 2.65, ry: 2.3, tr: 0.17, tiles: ['bloom'], lobes: 17, card: 1.02, pal: SNOW, tiles2: ['leaf'], pal2: LEAFG, k2: 0.07 },              // 开白花
  cypress: { form: 'column', cy: 4.6, rx: 0.98, ry: 4.25, tr: 0.13, tiles: ['needle'], n: 330, card: 1.12, pal: CYP },                                                      // 地中海柏：细长
  cyp2: { form: 'column', cy: 2.95, rx: 0.5, ry: 2.22, tr: 0.05, y0: 0.7, tiles: ['needle'], n: 170, card: 0.62, pal: CYP },                                                // 花箱里的小柏树
  oldR: { form: 'round', cy: 1.6, rx: 1.06, ry: 0.98, tr: 0.07, tiles: ['leaf', 'leaf2'], lobes: 17, card: 0.4, pal: LEAFG },                                              // 岛上原来的圆树（样板半径＝1，摆的时候乘那棵树的大小）
  oldRd: { form: 'round', cy: 1.55, rx: 1.06, ry: 0.92, tr: 0.075, tiles: ['holm'], lobes: 17, card: 0.4, pal: HOLM },
  oldRh: { form: 'round', cy: 2.12, rx: 1.02, ry: 0.76, tr: 0.068, tiles: ['leaf', 'leaf2'], lobes: 15, card: 0.4, pal: LEAFG },                                          // 树冠修高的圆树：靠路的几棵，底下看得穿（2026-12-24）
  pine: { form: 'pine', cy: 2.66, rx: 0.64, ry: 1.0, tr: 0.056, tiles: ['tuft', 'tuft2'], pal: ['#1a2f24', '#3a5c3f', '#748c55'] },   // 高松：針葉島（一棵 24～33 米；样板半径照云杉那样乘树的大小）
  oldC: { form: 'fir', cy: 1.92, rx: 0.86, ry: 1.75, tr: 0.052, tiles: ['needle'], pal: FIR },                                                                  // 岛上原来的针叶树：云杉，一层一层往下垂的枝
  small: { form: 'round', cy: 2.5, rx: 0.92, ry: 0.86, tr: 0.045, y0: 0.7, tiles: ['holm'], lobes: 11, card: 0.42, pal: ['#294a26', '#527a36', '#8fae52'] },               // 花箱里的小树
  ball: { form: 'ball', cy: 2.18, rx: 0.6, ry: 0.6, tr: 0.04, y0: 0.7, tiles: ['holm'], n: 74, card: 0.36, pal: ['#1b3a20', '#3a6331', '#789a4b'] },                        // 修剪过的灌木球
};
const tubeCurve = (a, b, sag, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const f = i / n, m = mixA(a, b, f); m[1] += 4 * sag * f * (1 - f); return m; });
const ramp3 = (pal, sh) => (sh < 0.5 ? pal[0].clone().lerp(pal[1], sh * 2) : pal[1].clone().lerp(pal[2], sh * 2 - 1));
// lod：0 近看（两段弯的叶片卡、树皮有凹凸、树根）、0.5＝同一棵省面版（同样的随机数、同样每一张叶片，只是不弯；树干树枝边数少一半）、1 中（平的卡、树枝剩大的）、2 远（几张大卡）
//   2026-12-25：1、2 是另外长的一棵，换过去形状整个变→ 城里现在只用 0 和 0.5，再远是照片板
export function growTree(k, kind, seed, lod, bark, barkD = bark) {
  const lean = lod === 0.5; if (lean) lod = 0;
  const Sp = FTREE[kind], R = rng(seed * 977 + 5), y0 = Sp.y0 ?? 0, pot = Sp.y0 !== undefined, P = Sp.pal.map((h) => new THREE.Color(h)), P2 = Sp.pal2 && Sp.pal2.map((h) => new THREE.Color(h)), near = lod === 0, r0 = Sp.tr;
  const cen = [(R() - 0.5) * Sp.rx * 0.18, Sp.cy, (R() - 0.5) * Sp.rx * 0.18], yb = Sp.cy - Sp.ry, top = Sp.cy + Sp.ry, V3 = (f) => [f(0), f(1), f(2)];
  // 头顶五个方向各穿过几米叶子（叶团当成球）→ 看得到几成天空：树顶、每一团的上半边亮，团和团中间、树冠底下暗（2026-12-24：以前只看离树心多远，整棵一个绿）
  let LBS = null; const D45 = [[0, 1, 0, 0.32], [0.7, 0.714, 0, 0.17], [-0.7, 0.714, 0, 0.17], [0, 0.714, 0.7, 0.17], [0, 0.714, -0.7, 0.17]];
  const occ = (p) => { let s = 0; for (const [x, y, z, w] of D45) { let L = 0; for (const b of LBS) { const ax = p[0] - b.c[0], ay = p[1] - b.c[1], az = p[2] - b.c[2], h = ax * x + ay * y + az * z, q = b.r * b.r * 0.92 - (ax * ax + ay * ay + az * az - h * h); if (q <= 0) continue; const e = sqrt(q), t1 = e - h; if (t1 > 0) L += t1 - max(0, -e - h); } s += w * Math.exp((-1.9 * L) / Sp.rx); } return s; };
  // 一张叶片卡：中心 c、朝上的方向 up、正面 fc、半高 hs、半宽 ws；lc＝所在叶团的中心（算法线用）、v＝整团深浅
  const card = (tiles, pal, c, up, fc, hs, ws, lc, v, ph, bend = 0.34, amp = 1, dark = 0, flat = false) => {
    const bent = near && !flat && !(lean && !pot), in0 = lean && !pot && !flat ? -bend * hs * 0.42 : 0;   // 省面版不弯：整片往里收「弯的平均凹多少」，剪影才不会变胖
    const sd = unit(cross(up, fc)), f2 = cross(sd, up), tile = tiles[floor(R() * tiles.length)], [u0, v0, u1, v1] = UVR[tile], fl = R() < 0.5, ids = [], ao = LBS ? [-0.62, 0.62].map((w) => occ(V3((j) => c[j] + up[j] * w * hs))) : null; if (k.CD) k.CD.push(k.S.p.length / 3, bent ? 6 : 4);
    const cal = (x, w) => {
      const dz = bent ? -bend * hs * (w * w * 0.75 + x * x * 0.35) : in0, p = V3((j) => c[j] + sd[j] * x * ws + up[j] * w * hs + f2[j] * dz), nl = unit(V3((j) => p[j] - lc[j])), nc = unit([p[0] - cen[0], (p[1] - cen[1]) * (Sp.form === 'round' || Sp.form === 'ball' ? 1 : 0.25), p[2] - cen[2]]);
      const N = unit([nl[0] * 0.62 + nc[0] * 0.55, nl[1] * 0.62 + nc[1] * 0.55 + 0.14, nl[2] * 0.62 + nc[2] * 0.55]), hgt = clamp((p[1] - yb) / (top - yb), 0, 1);
      const dep = clamp(hypot((p[0] - cen[0]) / Sp.rx, Sp.form === 'round' || Sp.form === 'ball' ? (p[1] - cen[1]) / Sp.ry : 0, (p[2] - cen[2]) / Sp.rx) / (Sp.form === 'fir' ? 0.25 + 0.85 * (1 - hgt) : 1), 0, 1.1), sh = clamp(0.22 + 0.44 * dep * dep + 0.22 * hgt + 0.16 * nl[1] - dark, 0, 1) * v;
      let col; if (ao) { const a = ao[0] + (ao[1] - ao[0]) * (w * 0.5 + 0.5); col = ramp3(pal, clamp(0.14 + 0.6 * a + 0.22 * dep * dep + 0.12 * nl[1] - (P2 ? 0.12 : 0.3) * dark, 0, 1) * v).multiplyScalar(P2 ? 0.8 + 0.28 * a : 0.78 + 0.36 * a); } else col = ramp3(pal, sh);
      return [p, N, col, (0.012 + 0.035 * hgt) * min(1, Sp.rx / 2) * (0.6 + 0.4 * w) * amp];
    }, put = (x, w) => { const [p, N, col, am] = cal(x, w); return k.sv(p[0], p[1], p[2], N[0], N[1], N[2], col, (x < 0) !== fl ? u0 : u1, v0 + (v1 - v0) * (w * 0.5 + 0.5), am, ph, 0.004); };
    ids.push(put(-1, -1), put(1, -1), put(-1, 1), put(1, 1)); if (bent) ids.push(put(-1, 0), put(1, 0));
    if (bent) k.S.i.push(ids[0], ids[1], ids[5], ids[0], ids[5], ids[4], ids[4], ids[5], ids[3], ids[4], ids[3], ids[2]); else k.S.i.push(ids[0], ids[1], ids[3], ids[0], ids[3], ids[2]);
    if (!k.CX) return; const e0 = k.S.p.length / 3, LV = k.leafy && near && !lean && dark < 0.15 ? lifted(tile) : null;
    if (LV) {   // 真的叶子：前面几片、后面几片（每枝挑的不一样）；跟着照片一起弯、一起摇、一起让开
      const mx = fl ? -1 : 1, [a0, b0, a1, b1] = UVR[LV.one], q0 = k.CX.length, [nf, nb] = k.leafy;
      for (let i = 0; i < nf + nb; i++) {
        const S = i < nf ? LV.f : LV.b, q = S[(q0 * 5 + (i < nf ? i : i - nf) * (i < nf ? 3 : 5)) % S.length], sg = i < nf ? 1 : -1, [, N, col, am] = cal(clamp(q.mid[0] * mx, -1, 1), clamp(q.mid[1], -1, 1)), W3 = (v) => V3((j) => sd[j] * v[0] * mx + up[j] * v[1] + f2[j] * v[2]), m = W3(q.m), b = W3(q.b), g = sg > 0 ? 1.06 : 0.84, cc = { r: col.r * q.c[0] * g, g: col.g * q.c[1] * g, b: col.b * q.c[2] * g }, v9 = k.S.p.length / 3;
        q.P.forEach(([x, y, z], e) => { const X = x * mx, dz = (bent ? -bend * hs * (y * y * 0.75 + X * X * 0.35) : in0) + z * hs * 0.85 + sg * 0.012 * hs, s = e === 1 || e === 2 ? 0.34 : -0.34; k.sv(c[0] + sd[0] * X * ws + up[0] * y * hs + f2[0] * dz, c[1] + sd[1] * X * ws + up[1] * y * hs + f2[1] * dz, c[2] + sd[2] * X * ws + up[2] * y * hs + f2[2] * dz, N[0] * 0.62 + m[0] * 0.5 + b[0] * s, N[1] * 0.62 + m[1] * 0.5 + b[1] * s, N[2] * 0.62 + m[2] * 0.5 + b[2] * s, cc, e === 1 || e === 2 ? a1 : a0, e > 1 ? b1 : b0, am, ph, -0.004); });   // 最后一个数是负的＝着色器认得「这是树上的真叶子」
        k.S.i.push(v9, v9 + 1, v9 + 2, v9, v9 + 2, v9 + 3);
      }
    }
    k.CX.push(k.S.p.length / 3 - e0);   // 这张卡后面跟着几个点
  };
  // ---- 树干：一整张皮，脚下慢慢张开成五六条树根，尾巴钻进土里 ----
  const trunkTo = (e, rTop, bow, join = 0, nr = near ? 11 : lod === 1 ? 5 : 3, ns = near ? 13 : lod === 1 ? 6 : 4) => {
    const H0 = e[1] - y0, NR = 5 + (seed % 2), ph = seed * 1.7, low = -0.3 * (pot ? 0.1 : 1) * (Sp.rx < 1.2 && !pot ? 0.35 : 1), ax = (f) => [e[0] * f + bow[0] * sin(f * PI), y0 + H0 * f, e[2] * f + bow[1] * sin(f * PI)];
    if (lean) ns = min(ns, 7); const rows = near ? [low, -0.02 * H0, 0.02 * H0, 0.05 * H0, 0.095 * H0, 0.16 * H0, 0.26 * H0, 0.42 * H0, 0.6 * H0, 0.8 * H0, 0.92 * H0, H0] : lod === 1 ? [low, 0.02 * H0, 0.1 * H0, 0.3 * H0, 0.7 * H0, H0] : [low, 0.1 * H0, 0.5 * H0, H0]; if (lean) for (let i = rows.length - 2; i > 0; i--) if (i % 2) rows.splice(i, 1); const at0 = (i) => { const y = rows[min(rows.length - 1, i)], f = max(0, y / H0), c = ax(f); c[1] = y0 + y; return [c, f, y]; };
    const rad = (f, y, a) => { const base = r0 * (1 + (rTop / r0 - 1) * f), fl = pot ? 0 : Math.exp(-max(0, y) / (r0 * 1.05)), lob = pow(max(0, cos(((((a + ph) / (2 * PI)) * NR) % 1 + 1) % 1 * 2 * PI - PI)), 2); return base * (1 - join * pow(clamp((f - 0.8) / 0.2, 0, 1), 1.5)) * (1 + 0.35 * fl + (near ? 1.5 : 0.7) * fl * fl * lob + (near ? 0.045 * sin(a * 3 + f * 1.2 + ph) + 0.03 * sin(a * 5 - f * 1.6) : 0)); };
    const C = near || !bark.lerp ? () => bark : () => bark;
    k.sk.surf(C(), rows.length - 1, ns, (i, j) => { const [c, f, y] = at0(i), a = (j / ns) * 2 * PI, r = rad(f, y, a); return [c[0] + cos(a) * r, c[1], c[2] + sin(a) * r]; }, (p, i) => { const [c] = at0(i); return [p[0] - c[0], 0.05, p[2] - c[2]]; }, { uv: (i, j) => [rows[min(rows.length - 1, i)] + 5, (j / ns) * Math.max(2, Math.round((2 * PI * r0) / 0.62 * 2) / 2) * 0.62] });
    return ax;
  };
  // 2026-12-24 第二版：以前圆树的树干是两截套在一起（下面一截到分叉就收口、上面另起一根），近看像套着一层树皮壳、上沿还断开
  //   现在从地底到树冠里面是同一张皮：半径一路慢慢变细，颜色从长青苔的树脚慢慢变成褐色。shape＝四种长法：直的、斜的、弯的、低低就分叉的
  const shape = seed % 4;
  const trunk2 = (Hf, yE, rTop, bow, cx, cz) => {
    const HE = yE - y0, NR = 5 + (seed % 2), ph = seed * 1.7, low = -0.3 * (Sp.rx < 1.2 && !pot ? 0.35 : 1) * (pot ? 0.1 : 1), at2 = (y) => { const t = clamp((y - y0) / HE, 0, 1), w = shape === 2 ? sin(t * PI * 1.8) : sin(t * PI); return [cx * pow(t, shape === 1 ? 0.95 : 1.5) + bow[0] * w, y, cz * pow(t, shape === 1 ? 0.95 : 1.5) + bow[1] * w]; };
    const r1 = 0.74, rows = (near ? [low, -0.02, 0.018, 0.045, 0.085, 0.14, 0.22, 0.34, 0.5, 0.68, 0.86, 1] : lod === 1 ? [low, 0.02, 0.1, 0.3, 0.7, 1] : [low, 0.1, 0.55, 1]).filter((_, i, a) => !lean || i % 2 === 0 || i === a.length - 1).map((v, i) => (i ? v * Hf : low)), G = lean ? [0.3, 1] : near ? [0.12, 0.3, 0.55, 1] : lod === 1 ? [0.4, 1] : [1]; for (const g of G) rows.push(Hf + (HE - Hf) * g); const ns = lean ? 8 : near ? 14 : lod === 1 ? 6 : 4, NT = max(2, Math.round((2 * PI * r0 * (Sp.rx < 1.2 && !pot ? 4 : 1)) / 0.62));
    const rad = (y, a) => { const f = max(0, y) / Hf, g = clamp((y - Hf) / (HE - Hf), 0, 1), b = f < 1 ? r0 * (1 + (r1 - 1) * pow(f, 0.8)) : r0 * r1 + (rTop - r0 * r1) * pow(g, 0.8), fl = pot ? 0 : Math.exp(-max(0, y) / (r0 * 1.15)), lob = pow(max(0, cos(((((a + ph) / (2 * PI)) * NR) % 1 + 1) % 1 * 2 * PI - PI)), 2), j = near ? 0.09 * Math.exp(-(((y - Hf * 0.96) / (r0 * 1.6)) ** 2)) : 0; return b * (1 + j + 0.3 * fl + (near ? 1.35 : 0.7) * fl * fl * lob + (near ? (0.05 * sin(a * 3 + ph + f * 0.7) + 0.035 * sin(a * 7 + ph * 2 - f * 0.5) + 0.03 * sin(f * 9 + a)) * (1 - 0.6 * g) : 0)); };
    const cols = rows.map((y) => { if (!bark || !bark.clone) return bark; const f = max(0, y) / Hf, m = Math.exp(-f * 3.4), u = clamp((f - 0.8) / 0.7, 0, 1), c = bark.clone(); c.setRGB(c.r * (1 - 0.3 * m - 0.42 * u), c.g * (1 - 0.13 * m - 0.42 * u), c.b * (1 - 0.42 * m - 0.42 * u)); c.tk = bark.tk; return c; });   // 树脚偏青苔绿、往上变褐、伸进树冠里的暗
    k.sk.surf((i) => cols[min(cols.length - 1, i)], rows.length - 1, ns, (i, j) => { const y = rows[min(rows.length - 1, i)], c = at2(y0 + y), a = (j / ns) * 2 * PI, r = rad(y, a); return [c[0] + cos(a) * r, y0 + y, c[2] + sin(a) * r]; }, (p, i) => { const c = at2(y0 + rows[min(rows.length - 1, i)]); return [p[0] - c[0], 0.02, p[2] - c[2]]; }, { uv: (i, j) => [rows[min(rows.length - 1, i)] + 5, (j / ns) * NT * 0.62] });
    return (y) => at2(clamp(y, y0, yE));
  };
  // 树枝：接在树干上的那一头张开一点（像真的枝领），不是一根管子插进去
  const limb = (pts, ra, rb, ns, col = barkD, collar = 0) => { if (lean) { if (pts.length > 3) pts = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1); ns = min(ns, 4); } const v0 = k.H.p.length / 3; k.sk.tube(col, pts, (t) => (ra + (rb - ra) * pow(t, 0.8)) * (1 + collar * Math.exp(-9 * t)), ns, { caps: false }); if (k.RD) k.RD.push(v0, k.H.p.length / 3 - v0); };

  if (Sp.form === 'round') {
    // 叶团：大的窝在里面、小的往外突，轮廓才不会圆滚滚
    const LB = [], NL = lod === 2 ? Math.round(Sp.lobes * 0.6) : Sp.lobes;
    for (let i = 0; i < NL; i++) {
      const t = (i + 0.5) / NL, y = 1 - 1.7 * t, q = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + seed + (R() - 0.5) * 0.7, small = lod < 2 && i % 3 === 2, j = (small ? 0.8 : 0.56) + 0.15 * R();
      LB.push({ small, c: [cen[0] + cos(a) * q * Sp.rx * j, cen[1] + y * Sp.ry * j * 0.98 - (small && y < 0 ? 0.1 * Sp.ry : 0), cen[2] + sin(a) * q * Sp.rx * j], r: Sp.rx * (small ? 0.2 + 0.08 * R() : 0.34 + 0.16 * R()), leafy: P2 && R() < Sp.k2 });
    }
    LBS = LB;
    const Hf = ((yb - y0) * 0.9 + Sp.ry * 0.12) * (shape === 3 ? 0.8 : 1), bw = [0.05, 0.12, 0.13, 0.08][shape], ax = trunk2(Hf, lod < 2 ? Sp.cy + Sp.ry * 0.3 : Sp.cy + Sp.ry * 0.1, r0 * 0.2, [(R() < 0.5 ? -1 : 1) * (0.55 + 0.45 * R()) * bw * Hf, (R() < 0.5 ? -1 : 1) * (0.55 + 0.45 * R()) * bw * Hf], cen[0] * (shape === 1 ? 1.5 : 1), cen[2] * (shape === 1 ? 1.5 : 1)), fork = ax(y0 + Hf), big = LB.filter((b) => !b.small);
    if (lod < 2) {
      for (const b of big) {   // 大叶团：从主干上不同高度的地方弯出去
        const f = clamp((b.c[1] - fork[1]) / (Sp.ry * 1.5), 0, 1), main = shape === 3 && b === big[big.length >> 1] ? 1.7 : 1, from = ax(main > 1 ? fork[1] - 0.1 * Hf : fork[1] + (Sp.cy - Sp.ry * 0.1 - fork[1]) * f * 0.75 - (0.05 + 0.1 * (1 - f)) * Sp.rx), to = mixA(from, b.c, 0.88), L = hypot(...V3((i) => to[i] - from[i]));
        const Md = V3((i) => from[i] + (to[i] - from[i]) * (i === 1 ? 0.55 : 0.3) + (i === 1 ? (0.16 - 0.1 * f) * L : 0)); limb(near ? [0, 0.1, 0.24, 0.42, 0.68, 1].map((t) => V3((i) => (1 - t) * (1 - t) * from[i] + 2 * t * (1 - t) * Md[i] + t * t * to[i])) : [from, to], r0 * min(0.6, (0.38 - 0.16 * f) * main), r0 * 0.09, near ? 7 : 3, barkD, near ? 0.3 : 0); b.to = to;
        if (near) for (let j = 0; j < 2; j++) { const a = R() * 6.28, e = V3((i) => b.c[i] + [cos(a), R() - 0.2, sin(a)][i] * b.r * 0.62); limb(tubeCurve(mixA(from, to, 0.62 + 0.18 * j), e, 0.02 * L, 2), r0 * 0.13, r0 * 0.035, 3); }
      }
      for (const b of LB) if (b.small) { let m = big[0], d = 1e9; for (const g of big) { const e = hypot(...V3((i) => g.c[i] - b.c[i])); if (e < d) { d = e; m = g; } } limb(near ? tubeCurve(m.to || m.c, b.c, 0.05 * d, 3) : [m.to || m.c, b.c], r0 * 0.13, r0 * 0.045, near ? 4 : 3); }   // 小叶团：从旁边那团的枝头接出去
    }
    // 每一团：六成叶片卡斜斜地盖在外面（像瓦片，角度都不一样），四成从里面往外伸（轮廓才毛毛的、有一根根枝）；朝里的留几张暗的挡住树心
    const per0 = [44, 13, 6][lod], grow = [0.9, 1.36, 1.9][lod];   // 近看：叶片卡小一点、多一点
    for (const b of LB) {
      const out = unit([b.c[0] - cen[0], (b.c[1] - cen[1]) * 0.9 + 0.35 * b.r, b.c[2] - cen[2]]), v = 0.88 + 0.24 * R(), per = max(lod ? 2 : 8, Math.round(per0 * clamp((b.r / (Sp.rx * 0.44)) ** 1.6, 0.34, 1.25)));
      for (let i = 0; i < per; i++) {
        const y = 1 - 2 * ((i + 0.5) / per), q = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + b.r * 40; let n = [cos(a) * q, y, sin(a) * q]; const inn = dot(n, out) < -0.4, core = inn && i % 2 === 0; if (inn && !core) n = unit(V3((j) => n[j] + out[j] * 0.95));
        const g0 = unit(cross(n, unit([R() - 0.5, 0.15 + R() * 0.3, R() - 0.5]))), sp = R() * 6.28, g1 = cross(n, g0), rad = !core && i % 5 > 2, tl = rad ? 1.5 + 0.9 * R() : 0.25 + 0.45 * R(), up = unit(V3((j) => n[j] * tl + g0[j] * cos(sp) + g1[j] * sin(sp) + (j === 1 ? 0.2 : 0)));
        const fr = rad ? unit(V3((j) => g0[j] * (R() - 0.5) + g1[j] * (R() - 0.5) + n[j] * 0.15)) : n, nn = unit(V3((j) => fr[j] - up[j] * dot(fr, up) + (R() - 0.5) * (rad ? 0.2 : 0.95)));
        const hs = Sp.card * grow * (0.74 + 0.5 * R()) * (b.r / (Sp.rx * 0.43)) ** 0.5 * (rad ? 0.56 : 0.5); const lf = P2 && R() < 0; card(lf ? Sp.tiles2 : Sp.tiles, lf ? P2 : P, V3((j) => b.c[j] + n[j] * b.r * (core ? 0.35 : rad ? 0.52 + 0.2 * R() : 0.56 + 0.4 * R()) + up[j] * hs * (rad ? 0.4 : -0.05)), up, nn, hs, hs * (0.86 + 0.2 * R()), b.c, v * (0.9 + 0.2 * R()), i * 1.3 + b.r * 9, 0.34, 1, core ? 0.2 : 0, rad);
      }
    }
  } else if (Sp.form === 'fir') {   // 云杉（第二版，2026-12-24：第一版一枝一大片、层和层中间看得穿）：每枝＝里外两小片 + 两边斜着的 + 往下挂的小枝（真的云杉像帘子一样垂着），单片小一半、数量多一倍；树干旁边再垫一圈暗的
    const T = lod === 2 ? 9 : lod === 1 ? 17 : 24, H = top - y0, tx = cen[0] * 0.4, tz = cen[2] * 0.4; trunk2(H * 0.6, y0 + H * 0.985, r0 * 0.1, [0.012 * H * (R() - 0.5), 0.012 * H * (R() - 0.5)], tx, tz); let a0 = seed;
    const add = (c, d, fc, hs, ws, lc, v, ph, bend, dk, flat) => card(Sp.tiles, P, c, d, unit(fc), hs, ws, lc, v, ph, bend, 1.6, dk, flat);
    for (let i = 0; i < T; i++) {
      const f = i / (T - 0.6), yF = (q) => 0.09 + 0.885 * pow(q, 0.84), gap = H * (yF(min(1, f + 1 / (T - 0.6))) - yF(f) + 0.004), y = y0 + H * yF(f), L = Sp.rx * (1.08 * pow(1 - f, 0.8) + 0.13) * (0.84 + 0.3 * R()), n = max(3, Math.round((lod === 2 ? 4 : lod === 1 ? 6.4 : 7.6) * (1 - 0.42 * f))); a0 += 0.9;
      for (let j = 0; j < n; j++) {
        const a = a0 + (j / n) * 2 * PI + (R() - 0.5) * 0.4, dr = 0.5 - 1.05 * f * f + (R() - 0.5) * 0.26, d = unit([cos(a), -dr, sin(a)]), sd = [-sin(a), 0, cos(a)], ln = L * (0.82 + 0.34 * R()), up = cross(sd, d), lc = [tx, y - 0.25 * L, tz], v = (0.86 + 0.28 * R()) * (0.88 + 0.34 * f), ph = i + j * 1.7, skirt = (k0, t, dk) => { const e = (R() - 0.5) * 0.5, hs = max(gap * k0, ln * 0.27); add(P0(t, 0.02), unit([d[0] * 0.5 + sd[0] * e, -0.86, d[2] * 0.5 + sd[2] * e]), [cos(a) * 0.9 + sd[0] * (R() - 0.5) * 0.7, 0.45, sin(a) * 0.9 + sd[2] * (R() - 0.5) * 0.7], hs, max(hs * 0.62, ln * 0.36), lc, v * 0.84, ph + 3, 0, dk, true); }, P0 = (t, dy = 0, s = 0) => [tx + d[0] * ln * t + sd[0] * s * ln, y + d[1] * ln * t + 0.14 * ln * max(0, t - 0.55) - dy * ln, tz + d[2] * ln * t + sd[2] * s * ln], tilt = (R() - 0.5) * 0.7;
        if (lod) {   // 中、远：一片长的 + 一片挂着的（中级再加两边各一）
          add(P0(0.52), d, V3((q) => up[q] + sd[q] * tilt + d[q] * 0.2), ln * 0.5, ln * 0.42, lc, v, ph, 0, 0, true); const s = j % 2 ? 1 : -1;
          if (lod === 1) { const dd = unit(V3((q) => d[q] * 0.8 + sd[q] * s * 0.5 - (q === 1 ? 0.35 : 0))); add(P0(0.5, 0.1, s * 0.2), dd, V3((q) => up[q] * 0.55 + sd[q] * s * 0.8), ln * 0.4, ln * 0.32, lc, v * 0.86, ph + s, 0, 0.05, true); }
          skirt(lod === 1 ? 1.15 : 1.05, 0.34, 0.08); if (lod === 1 && j % 3 === 1) skirt(0.95, 0.62, 0); continue;
        }
        if (j % 2 === 0 && f < 0.85) limb([P0(0.02), P0(0.3), P0(0.6, 0.02)], r0 * 0.17 * (1 - 0.6 * f), r0 * 0.03, 3);
        add(P0(0.4), d, V3((q) => up[q] + sd[q] * tilt + d[q] * 0.2), ln * 0.36, ln * 0.31, lc, v * 0.9, ph, 0, 0, true);
        add(P0(0.76), unit(V3((q) => d[q] + (q === 1 ? 0.12 : 0))), V3((q) => up[q] - sd[q] * tilt + d[q] * 0.15), ln * 0.33, ln * 0.28, lc, v * 1.06, ph + 0.6, 0.4, 0, false);
        for (const s of [-1, 1]) { const hs = ln * (0.27 + 0.09 * R()), dd = unit(V3((q) => d[q] * 0.72 + sd[q] * s * (0.52 + 0.3 * R()) - (q === 1 ? 0.24 : 0))); add(P0(0.44 + 0.2 * R(), 0.05, s * 0.17), dd, V3((q) => up[q] * 0.7 + sd[q] * s * 0.7), hs, hs * 0.8, lc, v * 0.92, ph + s, 0, 0.04, true); }
        skirt(1.25, 0.24, 0.1); if (j % 2) skirt(1.0, 0.56, 0.02);
        if (f < 0.6 && j % 2 === 0) { const s = R() < 0.5 ? 1 : -1, hs = ln * (0.24 + 0.08 * R()); add(P0(0.5 + 0.25 * R(), 0.2), unit(V3((q) => d[q] * (0.3 + 0.4 * R()) - (q === 1 ? 0.9 : 0) + sd[q] * 0.5 * (R() - 0.5))), V3((q) => sd[q] * s * (0.4 + R()) + d[q] * (R() - 0.2)), hs, hs * 0.82, lc, v * 0.8, ph + 2, 0, 0.1, true); }
      }
    }
    for (let j = 0, m = [10, 6, 4][lod]; j < m; j++) { const f = (j + 0.4) / m, a = j * 2.4 + seed, r = Sp.rx * 0.16 * (1.1 - f), hs = H * [0.085, 0.13, 0.2][lod] * (1.15 - 0.5 * f); add([tx + cos(a) * r, y0 + H * (0.1 + 0.72 * f), tz + sin(a) * r], unit([cos(a) * 0.35, -1, sin(a) * 0.35]), [cos(a), 0.2, sin(a)], hs, hs * 0.9, [tx, 0, tz], 0.7, j, 0, 0.22, true); }   // 贴着树干的暗枝：看不穿
    for (let j = 0; j < 2; j++) { const a = j * 1.57 + seed; add([tx, top - Sp.ry * 0.035, tz], [0, 1, 0], [cos(a), 0, sin(a)], Sp.ry * 0.075, Sp.rx * 0.055, [tx, top - Sp.ry * 0.3, tz], 1.1, j, 0, 0, true); }   // 顶上一小枝新芽
  } else if (Sp.form === 'pine') {   // 高松（2026-12-27 針葉島）：下面一大段光树干（树脚长青苔、灰褐，往上变橙红），四成半以上才有枝；枝先平着伸、尖端翘起来，针叶一团一团像云，团和团中间看得到天
    const H = top - y0, b0 = (R() - 0.5) * 0.07 * H, b1 = (R() - 0.5) * 0.07 * H, ph = seed * 1.7, NR = 5 + (seed % 3), ax = (f) => [b0 * sin(f * 2.6 + 0.4) * f, y0 + H * f, b1 * sin(f * 2.1 + 1.0) * f];
    const rad = (f, a) => { const fl = Math.exp(-max(0, f * H) / (r0 * 1.5)), lob = pow(max(0, cos(((((a + ph) / (2 * PI)) * NR) % 1 + 1) % 1 * 2 * PI - PI)), 2); return r0 * (1 - 0.62 * pow(clamp(f, 0, 1), 0.9)) * (f > 0.9 ? 1 - 7.5 * (f - 0.9) : 1) * (1 + 0.3 * fl + 1.15 * fl * fl * lob + 0.035 * sin(a * 3 + f * 5 + ph)); };
    const F = lean ? [-0.014, 0.01, 0.045, 0.14, 0.34, 0.6, 0.82, 1] : [-0.014, 0, 0.006, 0.014, 0.026, 0.045, 0.075, 0.12, 0.19, 0.28, 0.4, 0.54, 0.68, 0.82, 0.92, 1], ns = lean ? 8 : 16, NT = max(2, Math.round((2 * PI * r0 * 8) / (0.62 * 1.7))), at = (i) => F[min(F.length - 1, i)];
    const cols = F.map((f) => { if (!bark || !bark.clone) return bark; const c = bark.clone(), m = Math.exp(-max(0, f) * 30), o = clamp((f - 0.2) / 0.42, 0, 1); c.setRGB(c.r * (0.8 - 0.36 * m + 0.7 * o), c.g * (0.78 - 0.08 * m + 0.2 * o), c.b * (0.78 - 0.4 * m - 0.12 * o)); c.tk = bark.tk; return c; });
    k.sk.surf((i) => cols[min(cols.length - 1, i)], F.length - 1, ns, (i, j) => { const f = at(i), a = (j / ns) * 2 * PI, r = rad(f, a), c = ax(f); return [c[0] + cos(a) * r, c[1], c[2] + sin(a) * r]; }, (p, i) => { const c = ax(at(i)); return [p[0] - c[0], 0.02, p[2] - c[2]]; }, { uv: (i, j) => [at(i) * H / 1.7 + 5, (j / ns) * NT * 0.62] });
    const a00 = seed * 2.1, NB = 27; for (let i = 0; i < 7; i++) { const f = 0.16 + 0.042 * i + 0.03 * R(), a = a00 + i * 2.4 + R(), c = ax(f), r = rad(f, a) * 0.9, L = Sp.rx * (0.08 + 0.2 * R()); limb([[c[0] + cos(a) * r, c[1], c[2] + sin(a) * r], [c[0] + cos(a) * (r + L), c[1] + L * (0.25 * R() - 0.2), c[2] + sin(a) * (r + L)]], r0 * 0.11, r0 * 0.045, 4); }   // 早就断掉的枯枝
    for (let i = 0; i < NB; i++) {
      const q = (i + 0.4 * R()) / NB, f = 0.44 + 0.53 * pow(q, 0.94), a = a00 + i * 2.39996 + (R() - 0.5) * 0.6, c = ax(f), L = Sp.rx * pow(sin(PI * clamp(0.17 + 0.79 * q, 0, 1)), 0.7) * (0.74 + 0.46 * R()), rise = -0.12 + 0.6 * q + 0.2 * (R() - 0.5), d = [cos(a), 0, sin(a)], sd = [-sin(a), 0, cos(a)], lc = [c[0], c[1] - 0.3 * L, c[2]], v = (0.82 + 0.32 * R()) * (0.84 + 0.32 * q);
      const Pt = (t, s = 0) => [c[0] + d[0] * L * t + sd[0] * s * L, c[1] + L * (rise * t + 0.24 * t * t), c[2] + d[2] * L * t + sd[2] * s * L]; limb([Pt(0.02), Pt(0.35), Pt(0.68), Pt(0.95)], r0 * (0.27 - 0.15 * q), r0 * 0.04, 5, barkD, 0.2);
      for (const [t, s, m] of [[0.97, 0, 1], [0.74, 0.25, 0.9], [0.68, -0.27, 0.86], [0.42, i % 4 < 2 ? 0.17 : -0.17, 0.7]]) {
        if (t < 0.5 && i % 2) continue; const w = Sp.rx * (0.275 + 0.075 * R()) * m * (0.82 + 0.3 * sin(PI * q)), p = Pt(t, s), pc = [p[0], p[1] - 0.3 * w, p[2]], sp = R() * 6.28, pp = i * 1.7 + t * 5;   // 一团针叶：半径 w，扁扁的一朵；两张半圆平着铺成一圈（人在树下抬头看到的）、三张立着交叉（从旁边看到的）
        if (s && !lean) limb([Pt(t - 0.22), p], r0 * 0.06, r0 * 0.02, 3);
        for (let e = 0; e < 2; e++) { const b = sp + e * PI + (R() - 0.5) * 0.3, o = unit([cos(b), 0.14 + 0.24 * R(), sin(b)]); card(Sp.tiles, P, [p[0] + o[0] * w * 0.5, p[1] + (0.1 * e - 0.02) * w + o[1] * w * 0.5, p[2] + o[2] * w * 0.5], o, unit([-o[0] * o[1], 1, -o[2] * o[1]]), w * 0.52, w * 1.04, pc, v * (0.84 + 0.12 * R()), pp + e, 0.3, 0.9, 0, false); }
        for (let e = 0; e < 3; e++) { const b = sp + 0.4 + e * 1.047 + (R() - 0.5) * 0.3, u = unit([(R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5]); card(Sp.tiles, P, [p[0] + u[0] * w * 0.36, p[1] - 0.06 * w + u[1] * w * 0.36, p[2] + u[2] * w * 0.36], u, unit([cos(b), 0.1, sin(b)]), w * 0.4, w * 0.92, pc, v * (0.95 + 0.14 * R()), pp + 3 + e, 0.12, 1, 0, true); }
      }
    }
    for (let j = 0; j < 5; j++) { const a = j * 1.2566 + seed, c = ax(0.965), hs = Sp.rx * 0.15; card(Sp.tiles, P, [c[0] + cos(a) * hs * 0.6, c[1] + hs * 0.5, c[2] + sin(a) * hs * 0.6], unit([cos(a) * 0.75, 0.85, sin(a) * 0.75]), unit([cos(a) * 0.6, 0.6, sin(a) * 0.6]), hs, hs * 1.9, [c[0], c[1] - 0.3 * Sp.rx, c[2]], 1.06, j, 0, 1, 0, true); }   // 树顶一小丛
    for (let j = 0; j < 8; j++) { const f = 0.52 + 0.05 * j, a = j * 2.4 + seed, c = ax(f), hs = Sp.rx * 0.3; card(['needle'], P, [c[0] + cos(a) * hs * 0.55, c[1], c[2] + sin(a) * hs * 0.55], unit([cos(a) * 0.8, 0.35, sin(a) * 0.8]), unit([sin(a) * 0.5, 1, -cos(a) * 0.5]), hs, hs * 0.9, [c[0], c[1] + 0.4, c[2]], 0.66, j, 0, 0.6, 0.26, true); }   // 树冠里面几片暗的
  } else if (Sp.form === 'column') {   // 柏树：枝条全往上贴着长
    trunkTo([0, y0 + Sp.ry * 1.2, 0], r0 * 0.4, [0, 0]); const n = Math.round(Sp.n * [1, 0.42, 0.16][lod]), gr = [1, 1.5, 2.3][lod];
    for (let i = 0; i < n; i++) {   // 一小束一小束，全部往上长、尖端往外翘一点；里面垫几束暗的
      const f = (i + 0.5) / n, a = i * 2.39996 + seed + (R() - 0.5) * 0.4, lump = 1 + 0.1 * sin(a * 3 + f * 17) + 0.07 * sin(a * 2 - f * 31), w = Sp.rx * pow(max(0, sin(PI * pow(0.06 + 0.92 * f, 0.72))), 0.8) * (0.8 + 0.26 * R()) * lump, y = yb + (top - yb) * f, inn = i % 4 === 3, hs = Sp.card * gr * (0.36 + 0.3 * R()) * (1 - 0.45 * f), wr = inn ? 0.42 : 0.8, c = [cos(a) * w * wr, min(top - hs * 0.85, y + hs * 0.3), sin(a) * w * wr], up = unit([cos(a) * (0.12 + 0.3 * R()) + (R() - 0.5) * 0.3, 1, sin(a) * (0.12 + 0.3 * R()) + (R() - 0.5) * 0.3]);
      card(Sp.tiles, P, c, up, unit([cos(a) + (R() - 0.5) * 1.5, 0.1, sin(a) + (R() - 0.5) * 1.5]), hs, hs * (0.42 + 0.16 * R()), [0, y - 0.1, 0], 0.72 + 0.56 * R(), i, 0.25, 0.8, inn ? 0.3 : 0, i % 3 !== 0);
    }
  } else {   // 修剪过的灌木球：小叶子密密贴着球面，剪得圆，但边上还是毛毛的
    trunkTo([0, Sp.cy - Sp.ry * 0.3, 0], r0 * 0.9, [0.01, 0.01], 0, near ? 11 : 3, near ? 8 : 4); const n = Math.round(Sp.n * [1, 0.4, 0.16][lod]), gr = [1, 1.5, 2.35][lod];
    for (let i = 0; i < n; i++) { const y = 1 - 2 * ((i + 0.5) / n), q = sqrt(max(0, 1 - y * y)), a = i * 2.39996, nn = [cos(a) * q, y, sin(a) * q], g0 = unit(cross(nn, unit([R() - 0.5, R() - 0.5, R() - 0.5]))), hs = Sp.card * gr * (0.85 + 0.3 * R()) * 0.62; card(Sp.tiles, P, V3((j) => cen[j] + nn[j] * Sp.rx * (0.8 + 0.08 * R())), g0, unit(V3((j) => nn[j] + (R() - 0.5) * 0.45)), hs, hs, cen, 0.9 + 0.2 * R(), i, 0.62, 0.5); }
  }
}

// 树皮：硬材质里料号 13 的地方，从合图那一格取（自己绕圈接起来）。要在 matCodes 之后打补丁（用它的 vMc：x＝沿着枝几米、y＝绕一圈几米）
const BK = (() => { const [x, y, w, h] = TILES.bark, g = 32; return [(x + g) / AW, 1 - (y + h - g) / AH, (w - 2 * g) / AW, (h - 2 * g) / AH]; })();
export function barkLight(sh, flora, { pos = '#include <color_fragment>' } = {}) {
  Object.assign(sh.uniforms, { tFA: { value: flora.A }, tFB: { value: flora.B } }, NZ_U);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NZ_GLSL + 'uniform sampler2D tFA, tFB;\nvec2 bkN = vec2(0.0); float bkOn = 0.0;')
    .replace(pos, `${pos}
if (vMc.z > 12.5 && vMc.z < 13.5) { vec2 b = vec2(vMc.y / 0.62, vMc.x / 1.05), gx = dFdx(b), gy = dFdy(b), S = vec2(${BK[2].toFixed(6)}, ${BK[3].toFixed(6)}); if (abs(gx.x) > 0.5 || abs(gy.x) > 0.5) { gx = vec2(0.002); gy = vec2(0.002); }
  vec2 q = vec2(${BK[0].toFixed(6)}, ${BK[1].toFixed(6)}) + fract(b) * S, lim = 14.0 / vec2(${AW}.0, ${AH}.0); gx = clamp(gx * S, -lim, lim); gy = clamp(gy * S, -lim, lim); vec4 a = textureGrad(tFA, q, gx, gy), m = textureGrad(tFB, q, gx, gy);
  vec3 bc = a.rgb * a.rgb; float bh = a.a; bkN = m.xy * 2.0 - 1.0; bkOn = 1.0;
  float bp = max(length(dFdx(vMc.yx)), length(dFdy(vMc.yx))), bd = 1.0 - smoothstep(0.0022, 0.009, bp * uPxK);   // 走近才算：老皮上的细裂纹、竖丝（贴图放大会糊，细节用乱数小图补）
  if (bd > 0.0) { vec2 p = vMc.yx + vec2(m.r, m.g) * 0.03; const float e = 0.0035;
    float c0 = abs(nzN(p * vec2(44.0, 19.0)) - 0.5), c1 = abs(nzN((p + vec2(e, 0.0)) * vec2(44.0, 19.0)) - 0.5), g0 = nzN(p * vec2(190.0, 74.0) + 7.0), g1 = nzN((p + vec2(e * 0.6, 0.0)) * vec2(190.0, 74.0) + 7.0), t0 = nzN(p * vec2(19.0, 57.0) + 3.0);
    float ck = smoothstep(0.0, 0.13, c0); bc *= mix(1.0, (0.42 + 0.58 * ck) * (0.66 + 0.68 * g0) * (0.8 + 0.4 * t0), bd); bkN += vec2((ck - smoothstep(0.0, 0.13, c1)) * 1.1 + (g0 - g1) * 0.8, (t0 - 0.5) * 0.3) * bd; }
  diffuseColor.rgb *= bc * 1.35 * (0.5 + 0.5 * m.a); }`)
    .replace('#include <metalnessmap_fragment>', 'if (bkOn > 0.5) roughnessFactor = 0.9;\n#include <metalnessmap_fragment>\nif (bkOn > 0.5) metalnessFactor = 0.0;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (bkOn > 0.5) normal = fBump(-vViewPosition, normal, vMc.yx, bkN * 1.25);')
    .replace('void main() {', `vec3 fBump(vec3 eye, vec3 N, vec2 p, vec2 b) { vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0); vec2 s0 = dFdx(p), s1 = dFdy(p); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N); }\nvoid main() {`);
}
