// ac2_wing.js — 第二形态的四片翅膀：轮廓跟月白版一样大（前翅约 47 米、后翅约 33 米）；彩玻璃 琥珀金 → 宝石绿 → 钴蓝 → 紫 → 玫红，外缘一圈宽宽的月白金边把翅膀从房间里衬出来，中间一朵玫瑰窗
//   用法：const W = wings(k, tube, { hind }); W.tip(hd)＝翅尖在哪（翅膀自己的座标，米；挂飘带用）
import { nrm, mix } from './forest.js';
const { PI, sin, cos, abs, min, max, floor, round } = Math, TAU = PI * 2, cl = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const LEN = [10.3 * 1.52 * 3, 8.5 * 1.43 * 0.9 * 3];   // 前翅、后翅几米
const shapeOf = (L) => { const lead = (hd, u) => -(0.55 + 1.55 * sin(PI * cl(u * 0.93)) ** 0.8) * (u > 0.80 ? max(0, 1 - ((u - 0.80) / 0.20) ** 2) : 1), trail = (hd, u) => { const w = hd ? 9.2 * ss(-0.03, 0.26, u) * (1 - 0.30 * ss(0.35, 1, u)) : 8.6 * ss(-0.04, 0.42, u) * (1 - 0.16 * ss(0.62, 1, u)); return (0.35 + w * 1.16) * (u > 0.58 ? max(0, 1 - ((u - 0.58) / 0.42) ** 2.2) : 1); }, arch = (y, u) => 0.45 * sin(PI * u) - 0.012 * y * y + 0.18 * sin(u * 9 + y * 0.35); return (hd, x, w, z = 0) => { const u = cl(x / L[hd]), y = mix(lead(hd, u), trail(hd, u), w); return [x, y, arch(y, u) + z]; }; };
export const tipOf = (hd) => shapeOf(LEN)(hd, LEN[hd] * 0.985, 0.5);

export function wings(k, tube) {
  const { M } = k, P = shapeOf(LEN), W9 = 0.86;   // W9＝玻璃到哪为止，外面是月白金边
  const VE = [[0, 0.97, 0.14, 0.18, 0.20], [0, 0.93, 0.26, 0.60, 0.17], [0, 0.74, 0.42, 0.85, 0.15], [0, 0.40, 0.58, 0.85, 0.13]];
  const lit = k.lit || ((i, fn) => fn());
  for (const hd of [0, 1]) for (let i = 0; i < k.NSEG; i++) k.wing(hd, i, () => {
    const L = LEN[hd], [x0, x9] = k.wingX(hd, i), x1 = i === 9 ? L : x9, n = i === 9 ? 12 : 3, X = (t) => mix(x0 - (i ? 0.04 : 0), x1 + (i < 9 ? 0.04 : 0), t), at = (x, w, z) => P(hd, x, w, z);
    // 彩玻璃：深浅照离根多远算好，颜色刚好从根排到尖
    { const v0 = M.K.length / 2; M.use('pane', 128); M.surf((u, v) => at(X(v), u * W9), 4, n, null, [0, 0, 1]); for (let q = v0; q < M.K.length / 2; q++) { const x = abs(M.P[q * 3]), u = cl(x / L); M.K[q * 2 + 1] = cl(0.5 + (u ** 1.05 - x / 24) / 1.2) * 255; } }
    // 外缘：宽宽的月白花瓣边，里面压一条金线
    { const v0 = M.K.length / 2; M.use('petal', 180); M.surf((u, v) => at(X(v), mix(W9, 1, u)), 2, n, null, [0, 0, 1]); for (let q = v0; q < M.K.length / 2; q++) M.K[q * 2 + 1] = [172, 186, 204][(q - v0) % 3]; }
    M.use('gold', 234); const m = i === 9 ? 10 : 2, th = (t) => max(0.12, 1 - 0.78 * X(t) / L); tube((t) => at(X(t), 0), (t) => 0.66 * th(t), 4, m, [0, 0, 1]); tube((t) => at(X(t), W9, 0.02), (t) => 0.15 * th(t) + 0.03, 3, m, [0, 0, 1]); tube((t) => at(X(t), 1), (t) => 0.17 * th(t) + 0.03, 3, m, [0, 0, 1]);
    M.use('gold', 224); for (const [a, b, w0, w1, r] of VE) { const u0 = max(a, X(0) / L), u1 = min(b, X(1) / L); if (u1 - u0 < 0.01) continue; tube((t) => { const u = mix(u0, u1, t), s = (u - a) / (b - a); return at(u * L, mix(w0, w1, s ** 0.9), 0.03); }, (t) => max(0.035, r * (1 - 0.8 * mix(u0, u1, t))), 3, i === 9 ? 4 : 1, [0, 0, 1]); }
    // 玫瑰窗：金圈、一圈十片花瓣玻璃（玫红、琥珀轮流）、深蓝心、一颗星；正反两面都有
    const ei = floor(0.45 * L / k.wingX(hd, 0)[1]); if (i === min(9, ei)) lit(1, () => { const c = at(0.45 * L, hd ? 0.42 : 0.40), R = hd ? 2.7 : 3.4;
      for (const s of [1, -1]) { const pt = (a, r, z) => [c[0] + cos(a) * r * R, c[1] + sin(a) * r * R, c[2] + s * z], ring = (r0, r1, z, kd, tn, nu = 24) => { M.use(kd, tn); M.surf((u, v) => pt(u * TAU, mix(r0, r1, v), z + 0.10 * sin(PI * v)), nu, 2, null, [0, 0, s]); };
        ring(1.0, 0.90, 0.14, 'gold', 236); ring(0.90, 0.30, 0.10, 'petal', 186, 20);
        for (let j = 0; j < 10; j++) { const a = j / 10 * TAU, v0 = M.K.length / 2; M.use('pane', 128); M.surf((u, v) => { const r = mix(0.36, 0.86, v), h = 0.255 * sin(PI * min(1, 0.10 + 0.86 * v)) ** 0.6 * mix(0.55, 1.05, v); return pt(a + (2 * u - 1) * h / max(0.4, r) * 0.55 * 1.6, r, 0.24); }, 2, 3, null, [0, 0, s]); for (let q = v0; q < M.K.length / 2; q++) { M.K[q * 2] = 215; M.U[q * 2] = (j % 2 ? 0.02 : 0.97) * 24; M.U[q * 2 + 1] = 40.5 + j; } }
        ring(0.33, 0.27, 0.26, 'gold', 230, 16); ring(0.27, 0.01, 0.22, 'petal', 14, 14); M.use('glow', 40); M.star(c[0], c[1], c[2] + s * 0.36, 0.24 * R, s * 0.05, 8); } });
  });
  void nrm; void round; return { tip: tipOf };
}
