// 第 61 层：针叶岛的原木小屋和小码头（2026-12-23 检查整座城的细节：以前小屋是没门没窗的棕色方块、码头是一块漂在水上的木板，下面没有桩）
//   小屋：石头墙基（跟着斜坡一路做到地里）、一根根圆木叠的墙（墙角交叉伸出头，门窗的地方锯断）、门窗百叶、门廊和台阶、石烟囱、柴堆；
//   码头：木板、纵梁、木桩一路插到湖底、梯子、缆绳、灯柱；中间一条踏脚石路把两边接起来。全部自己写的。
//   近看一份、远看一份（各一次绘制），390～430 米之间慢慢换。座标：小屋的本地座标（x 往右、z 往山里、y＝世界高度），门朝 -z（朝主岛）
import * as THREE from 'three';
import { addNight } from './lamp.js';
import { solidKit, MC, tint, catenary, matCodes, fadeGLSL } from './props.js';

const many = (a, tk) => a.map((h) => tint(h, tk)), rnd = (i) => { const v = Math.sin(i * 12.9898 + 4.137) * 43758.5453; return v - Math.floor(v); };
const C = {
  log: many(['#8F694A', '#82603F', '#9C7756', '#876247'], MC.wood), plank: many(['#A08262', '#937555', '#AC9070', '#8A6E50'], MC.wood), shingle: many(['#6E4632', '#7C5038', '#613C2B', '#74492F'], MC.wood),
  dark: tint('#5A3A24', MC.wood), pile: tint('#6F4D33', MC.wood), stone: many(['#BDB7AA', '#ACA598', '#CAC4B6', '#9E978A'], MC.stone), clay: tint('#A8583A', MC.stone),
  white: tint('#EFEAE0', MC.paint), blue: tint('#33507C', MC.paint), glass: tint('#1D2E44', MC.glass), lamp: tint('#FFDFA6', MC.glass), iron: tint('#1E2B3C', MC.iron), gold: tint('#D8A640', MC.gold), rope: tint('#CDB184', MC.rope),
  red: tint('#C2392F', MC.paint), pink: tint('#E58AA6', MC.paint), leaf: tint('#4C7A36', MC.paint),
};
const pick = (a, i) => a[Math.floor(rnd(i) * a.length)];

function build(k, lite, { yc, top, W, D, g, dz }) {
  const F1 = yc - 0.18, F2 = F1 + 3.1, win = (u, f) => ({ u, w: 1.12, y0: f + 0.8, y1: f + 2.05 });
  const walls = [
    { U: [1, 0], N: [0, -1], off: D / 2, L: W, half: 0, ops: [{ door: 1, u: 0, w: 1.15, y0: F1, y1: F1 + 2.15 }, win(-3.55, F1), win(3.55, F1), win(-3.55, F2), win(0, F2), win(3.55, F2)], box: 1 },
    { U: [-1, 0], N: [0, 1], off: D / 2, L: W, half: 0, ops: [win(-2.7, F2), win(2.7, F2)] },
    { U: [0, -1], N: [-1, 0], off: W / 2, L: D, half: 1, ops: [win(-2.1, F1), win(2.1, F1), win(-2.1, F2), win(2.1, F2)] },
    { U: [0, 1], N: [1, 0], off: W / 2, L: D, half: 1, ops: [win(-2.4, F2)] },
  ];
  const at = (w, u, h, d) => [w.U[0] * u + w.N[0] * (w.off + d), h, w.U[1] * u + w.N[1] * (w.off + d)], nor = (w) => [w.N[0], 0, w.N[1]];
  const box = (w, col, u, h, d, su, sh, sd, b = 0) => k.rbox(col, ...at(w, u, h, d), su, sh, sd, { b, ax: [[w.U[0], 0, w.U[1]], [0, 1, 0], nor(w)] });
  const quad = (w, col, u, y0, y1, ww, d) => k.poly(col, [at(w, u - ww / 2, y0, d), at(w, u + ww / 2, y0, d), at(w, u + ww / 2, y1, d), at(w, u - ww / 2, y1, d)], nor(w));
  const gr = (w, u, d = 0.3) => { const p = at(w, u, 0, d); return g(p[0], p[2]); };
  let s = 0;
  for (const [wi, w] of walls.entries()) {
    const gm = Math.min(...[-0.5, -0.25, 0, 0.25, 0.5].map((f) => gr(w, f * w.L)));
    if (!lite) {
      box(w, tint('#57524A', MC.stone), 0, (F1 - 0.03 + gm - 0.6) / 2, 0.02, w.L + 0.1, F1 - 0.03 - gm + 0.6, 0.4);   // 垫底的石墙：石块之间的直缝后面不是空的
      for (let y = F1 - 0.02, r = 0; y > gm - 0.3; y -= 0.42, r++) for (let u = -w.L / 2 - 0.12 - (r % 2) * 0.3; u < w.L / 2 + 0.12;) { const ww = 0.55 + 0.45 * rnd(++s), a = Math.max(u, -w.L / 2 - 0.12), b = Math.min(u + ww, w.L / 2 + 0.12); u += ww; if (b - a < 0.12 || gr(w, (a + b) / 2) > y + 0.1) continue; box(w, pick(C.stone, s), (a + b) / 2, y - 0.21, 0.1 + 0.05 * rnd(s + 7), b - a - 0.035, 0.385, 0.44); }   // 墙基：一块块石头，做到地面以下
      for (let y = F1 + (w.half ? 0.02 : 0.18), i = 0; y < top + 0.02; y += 0.32, i++) {   // 圆木：门窗的地方锯断
        let S = [[-w.L / 2 - 0.42 - 0.06 * rnd(++s), w.L / 2 + 0.42 + 0.06 * rnd(s + 3)]];
        for (const o of w.ops) if (y > o.y0 - 0.12 && y < o.y1 + 0.12) S = S.flatMap(([a, b]) => { const p = o.u - o.w / 2, q = o.u + o.w / 2; return q <= a || p >= b ? [[a, b]] : [[a, p], [q, b]]; }).filter(([a, b]) => b - a > 0.15);
        for (const [a, b] of S) { if (Math.min(gr(w, a, 0.2), gr(w, (a + b) / 2, 0.2), gr(w, b, 0.2)) > y + 0.24) continue; k.tube(pick(C.log, ++s), [at(w, a, y, 0.03), at(w, b, y, 0.03)], 0.176 + 0.012 * rnd(s + 5), 7); }
      }
    }
    for (const [oi, o] of w.ops.entries()) {
      const h = o.y1 - o.y0, m = (o.y0 + o.y1) / 2, lit = rnd(wi * 7 + oi * 3 + 1) < 0.62 ? 1 : 0;
      if (o.door) {
        if (lite) { quad(w, C.white, o.u, o.y0, o.y1 + 0.15, o.w + 0.25, 0.05); quad(w, C.blue, o.u, o.y0, o.y1, o.w - 0.05, 0.08); continue; }
        for (let i = 0; i < 5; i++) box(w, C.blue, o.u + (i - 2) * 0.215, m, 0.05, 0.208, h - 0.05, 0.06, 0.008);
        for (const y of [0.35, 1.75]) box(w, C.iron, o.u - 0.08, o.y0 + y, 0.09, 0.86, 0.06, 0.02); k.ring(C.gold, at(w, o.u + 0.4, o.y0 + 1.02, 0.115), 0.06, 0.012, nor(w), 10, 4);
        for (const e of [-1, 1]) box(w, C.dark, o.u + e * (o.w / 2 + 0.02), m + 0.05, 0.12, 0.15, h + 0.1, 0.36); box(w, C.dark, o.u, o.y1 + 0.11, 0.14, o.w + 0.5, 0.2, 0.4, 0.02); box(w, C.stone[0], o.u, o.y0 - 0.02, 0.3, o.w + 0.2, 0.1, 0.5, 0.02);
        continue;
      }
      if (lite) { quad(w, C.white, o.u, o.y0 - 0.1, o.y1 + 0.1, o.w + 0.2, 0.05); for (const e of [-1, 1]) quad(w, C.blue, o.u + e * (o.w / 2 + 0.36), o.y0, o.y1, 0.5, 0.06); k.glow = lit; quad(w, C.glass, o.u, o.y0, o.y1, o.w, 0.08); k.glow = 0; continue; }
      k.glow = lit; quad(w, C.glass, o.u, o.y0, o.y1, o.w, 0.03); k.glow = 0;
      for (const e of [-1, 1]) {
        box(w, C.white, o.u + e * (o.w / 2 - 0.02), m, 0.13, 0.1, h + 0.12, 0.34); box(w, C.white, o.u, e > 0 ? o.y1 : o.y0, 0.13, o.w, 0.1, 0.34);
        box(w, C.blue, o.u + e * (o.w / 2 + 0.33), m, 0.25, 0.5, h + 0.04, 0.045, 0.008); for (const y of [-0.36, 0.36]) box(w, C.blue, o.u + e * (o.w / 2 + 0.33), m + y, 0.29, 0.5, 0.08, 0.035);
      }
      box(w, C.white, o.u, m, 0.07, 0.045, h, 0.05); box(w, C.white, o.u, m + 0.12, 0.07, o.w, 0.045, 0.05); box(w, C.white, o.u, o.y0 - 0.08, 0.26, o.w + 0.34, 0.07, 0.3, 0.01); box(w, C.dark, o.u, o.y1 + 0.13, 0.2, o.w + 0.5, 0.17, 0.24, 0.02);
      if (w.box) { box(w, C.plank[1], o.u, o.y0 - 0.24, 0.42, o.w + 0.1, 0.22, 0.26, 0.012); for (const e of [-0.27, 0.27]) k.ball(C.leaf, ...at(w, o.u + e, o.y0 - 0.09, 0.42), w.U[0] ? 0.3 : 0.15, 0.13, w.U[0] ? 0.15 : 0.3, 7); for (let i = 0; i < 13; i++) { const p = at(w, o.u - 0.5 + 0.083 * i + 0.05 * (rnd(++s) - 0.5), o.y0 - 0.02 + 0.13 * rnd(s + 1) - 0.12 * (i % 3 === 0), 0.42 + 0.2 * (rnd(s + 2) - 0.45)), r = 0.036 + 0.026 * rnd(s + 4); k.ball(rnd(s + 9) < 0.6 ? C.red : C.pink, ...p, r * 1.2, r, r * 1.2, 5); } }
    }
  }
  // ---- 门廊：平台、柱子、栏杆、木瓦小屋顶、灯；台阶一路下到草地 ----
  const zf = -(D / 2 + 2.35), dy = F1 - 0.04, ra = Math.atan2(0.75, 2.75), SL = [0, -Math.sin(ra), -Math.cos(ra)], NN = [0, Math.cos(ra), -Math.sin(ra)], LR = Math.hypot(0.75, 2.75);
  if (lite) { k.rbox(C.plank[1], 0, dy - 0.05, (zf - D / 2) / 2, 5, 0.12, 2.35, { b: 0 }); k.rbox(C.shingle[0], 0, F1 + 2.88, -(D / 2 + 1.45), 5.7, 0.1, LR, { b: 0, ax: [[1, 0, 0], NN, SL] }); }
  let zb = zf, yb = dy, n = 0; while (n < 24 && yb > g(0, zb) + 0.12) { n++; yb = dy - 0.19 * n; zb = zf - 0.02 - 0.28 * n; }
  if (!lite) {
    for (let i = 0; i < 22; i++) k.rbox(pick(C.plank, ++s), -2.42 + 0.23 * i, dy - 0.03 + 0.006 * rnd(s + 1), -(D / 2 + 1.25), 0.216, 0.055, 2.3, { b: 0 });
    k.tube(C.dark, [[-2.6, dy - 0.17, zf + 0.1], [2.6, dy - 0.17, zf + 0.1]], 0.11, 7); k.tube(C.dark, [[-2.6, dy - 0.17, -(D / 2 + 0.55)], [2.6, dy - 0.17, -(D / 2 + 0.55)]], 0.1, 6);
    const PX = [-2.42, -0.98, 0.98, 2.42];
    for (const x of PX) { const y0 = g(x, zf + 0.1); k.tube(C.dark, [[x, y0 - 0.5, zf + 0.1], [x, F1 + 2.42, zf + 0.1]], 0.095, 7); const y1 = Math.min(...[-0.22, 0.22].flatMap((a) => [-0.22, 0.22].map((b) => g(x + a, zf + 0.1 + b)))) - 0.25; k.rbox(pick(C.stone, ++s), x, (y0 + 0.17 + y1) / 2, zf + 0.1, 0.44, y0 + 0.17 - y1, 0.44, { b: 0.03 }); }
    k.tube(C.dark, [[-2.8, F1 + 2.43, zf + 0.1], [2.8, F1 + 2.43, zf + 0.1]], 0.1, 7);
    const rail = (a, b) => { for (const h of [0.95, 0.2]) k.tube(C.dark, [[a[0], F1 + h, a[1]], [b[0], F1 + h, b[1]]], 0.045, 5); const m = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2); for (let i = 1; i < m; i++) { const x = a[0] + ((b[0] - a[0]) * i) / m, z = a[1] + ((b[1] - a[1]) * i) / m; k.tube(C.plank[2], [[x, F1 + 0.2, z], [x, F1 + 0.95, z]], 0.022, 4, { caps: false }); } };
    rail([-2.42, zf + 0.1], [-0.98, zf + 0.1]); rail([0.98, zf + 0.1], [2.42, zf + 0.1]); rail([-2.42, zf + 0.1], [-2.42, -(D / 2 + 0.2)]); rail([2.42, zf + 0.1], [2.42, -(D / 2 + 0.2)]);
    for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) k.rod(C.dark, [x, F1 + 3.12, -(D / 2 + 0.08)], [x, F1 + 2.4, -(D / 2 + 2.72)], 0.06, 0.06, 5);
    for (let r = 0; r < 8; r++) for (let i = 0; i < 10; i++) { const q = LR * (1 - (r + 0.5) / 8), l = 0.44 + 0.05 * rnd(++s), x = -2.85 + 0.57 * (i + 0.5) + (r % 2 ? 0.1 : -0.1) * (i > 0 && i < 9 ? 1 : 0), y = F1 + 3.27 + SL[1] * q, z = -(D / 2 + 0.06) + SL[2] * q; k.rbox(pick(C.shingle, s), x, y + 0.025 * (1 - r / 8), z, 0.56, 0.045, l, { b: 0, ax: [[1, 0, 0], [0, Math.cos(ra - 0.05), -Math.sin(ra - 0.05)], [0, -Math.sin(ra - 0.05), -Math.cos(ra - 0.05)]] }); }
    for (let i = 1; i <= n; i++) k.rbox(pick(C.plank, ++s), 0, dy - 0.19 * i, zf - 0.02 - 0.28 * i + 0.14, 1.75, 0.055, 0.31, { b: 0.008 });
    if (n) { const LL = Math.hypot(0.19 * n, 0.28 * n), a = Math.atan2(0.19, 0.28), S2 = [0, -Math.sin(a), -Math.cos(a)], N2 = [0, Math.cos(a), -Math.sin(a)]; for (const x of [-0.8, 0.8]) { k.rbox(C.dark, x, dy - 0.2 - 0.095 * n, zf + 0.02 - 0.14 * n, 0.09, 0.22, LL + 0.3, { b: 0, ax: [[1, 0, 0], N2, S2] }); const e = x * 1.2, y0 = g(e, zb); k.tube(C.dark, [[e, y0 - 0.4, zb + 0.1], [e, yb + 1.0, zb + 0.1]], 0.07, 6); k.tube(C.dark, [[e, F1 + 0.95, zf + 0.1], [e, yb + 0.96, zb + 0.1]], 0.045, 5); } }
    const lamp = (x, y, z) => { k.rod(C.iron, [x, y + 0.34, z + 0.22], [x, y + 0.34, z - 0.02], 0.014, 0.014, 5); k.rod(C.iron, [x, y + 0.34, z], [x, y + 0.2, z], 0.008, 0.008, 4); k.turn(C.iron, [[0.115, 0.13], [0.03, 0.23], [0.012, 0.25]], 6, x, y, z); k.rbox(C.iron, x, y - 0.1, z, 0.17, 0.025, 0.17, { b: 0 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.rod(C.iron, [x + a * 0.072, y - 0.09, z + b * 0.072], [x + a * 0.072, y + 0.14, z + b * 0.072], 0.008, 0.008, 4); };
    lamp(0.86, F1 + 1.75, -(D / 2 + 0.45));
    for (let r = 0; r < 5; r++) for (let i = 0; i < 9 - (r % 2); i++) k.tube(pick(C.log, ++s), [[1.02 + 0.075 * (r % 2) + 0.15 * i, F1 + 0.09 + 0.132 * r, -(D / 2 + 0.24)], [1.02 + 0.075 * (r % 2) + 0.15 * i, F1 + 0.09 + 0.132 * r, -(D / 2 + 0.68 + 0.06 * rnd(s + 2))]], 0.071, 6);   // 柴堆（门廊右边）
    k.rbox(C.plank[2], -1.65, F1 + 0.44, -(D / 2 + 0.55), 1.3, 0.06, 0.36, { b: 0.012 }); for (const x of [-2.15, -1.15]) k.rbox(C.dark, x, F1 + 0.2, -(D / 2 + 0.55), 0.09, 0.42, 0.3, { b: 0.008 });   // 长凳
    { const x = -3.7, z = zf - 0.9, y = g(x, z); k.turn(C.log[1], [[0.3, -0.25], [0.28, 0.42], [0.27, 0.44], [0.001, 0.44]], 10, x, y, z); k.rod(C.plank[2], [x + 0.05, y + 0.46, z], [x + 0.5, y + 0.98, z + 0.06], 0.018, 0.022, 5, true); k.rbox(C.iron, x + 0.02, y + 0.5, z, 0.05, 0.2, 0.1, { b: 0.01, rz: -0.7 }); }   // 劈柴墩、斧头
  }
  // ---- 石烟囱（右边山墙外）----
  { const x = W / 2 + 0.5, z = 1.2, y0 = g(x, z) - 0.9, y1 = F2 + 0.7, y2 = yc + 9.9;
    if (lite) { k.rbox(C.stone[0], x, (y0 + y1) / 2, z, 0.95, y1 - y0, 1.5, { b: 0 }); k.rbox(C.stone[0], x, (y1 + y2) / 2, z, 0.8, y2 - y1, 0.95, { b: 0 }); }
    else { for (let y = y0, r = 0; y < y2 - 0.1; y += 0.38, r++) { const t = Math.min(1, Math.max(0, (y - y1) / 1.1)), dw = 0.95 - 0.15 * t, zw = 1.5 - 0.55 * t, c = (r % 2 ? 0.16 : -0.16) * zw; for (const [a, b] of [[-zw / 2, c], [c, zw / 2]]) k.rbox(pick(C.stone, ++s), x + 0.02 * (rnd(s + 1) - 0.5), y + 0.19, z + (a + b) / 2, dw + 0.05 * rnd(s + 4), 0.36, b - a - 0.025, { b: 0 }); k.rbox(C.stone[3], x, y + 0.19, z, dw - 0.06, 0.4, zw - 0.06, { b: 0 }); }
      k.rbox(C.stone[2], x, y2 + 0.05, z, 1.05, 0.14, 1.2, { b: 0.03 }); for (const e of [-0.27, 0.27]) k.turn(C.clay, [[0.13, 0], [0.11, 0.34], [0.14, 0.4], [0.14, 0.46], [0.09, 0.46], [0.09, 0.1]], 8, x, y2 + 0.1, z + e); } }
  if (!lite) for (const w of walls) for (let i = 0, m = Math.round(w.L / 0.85); i <= m; i++) box(w, C.dark, -w.L / 2 + (w.L * i) / m, top - 0.1, 0.12, 0.1, 0.15, 0.5);   // 屋檐下的椽头
  // ---- 踏脚石路：台阶脚下 → 码头 ----
  const zEnd = dz + 6.9;
  if (!lite) for (let z = zb - 0.55, i = 0; z > zEnd; z -= 0.72 + 0.1 * rnd(++s), i++) { const f = (z - zEnd) / (zb - zEnd), x = (0.55 * Math.sin(z * 0.33) - 0.5 * Math.exp(-(((z + 17) / 3) ** 2))) * Math.min(1, Math.min(f, 1 - f) * 6) + 0.12 * (rnd(s + 3) - 0.5), r = 0.36 + 0.1 * rnd(s + 5); let hi = -99, lo = 99; for (let q = 0; q < 8; q++) { const h = g(x + r * Math.cos(q * 0.7854), z + r * Math.sin(q * 0.7854)); hi = Math.max(hi, h); lo = Math.min(lo, h); } const y = Math.min(hi, g(x, z) + 0.2) + 0.045, d = y - lo + 0.2; k.turn(pick(C.stone, s), [[r + 0.04, -d], [r + 0.015, -0.035], [r - 0.02, 0], [0.001, 0]], 7, x, y, z); }   // 顶面照上坡那边的地、往下做厚到埋进下坡（以前照中心点平放，斜坡上只露出半圈薄片）
  // ---- 码头 ----
  const Y = 1.3, zz = (z) => dz + z, rows = [-6.6, -3.5, -0.4, 2.6, 5.4];
  if (lite) { k.rbox(C.plank[1], 0, Y - 0.08, zz(-0.25), 3, 0.16, 13.5, { b: 0 }); for (const z of rows) for (const x of [-1.5, 1.5]) k.rod(C.pile, [x, g(x, zz(z)) - 0.5, zz(z)], [x, Y + 0.6, zz(z)], 0.15, 0.13, 4); return; }
  for (let z = -7, i = 0; z < 6.5; z += 0.295, i++) k.rbox(pick(C.plank, ++s), 0.05 * (rnd(s + 1) - 0.5), Y - 0.028 + 0.008 * rnd(s + 2), zz(z + 0.14), 3.02 + 0.08 * rnd(s + 3), 0.055, 0.272, { b: 0, ry: 0.012 * (rnd(s + 4) - 0.5) });
  for (const x of [-1.2, 0, 1.2]) k.rbox(C.dark, x, Y - 0.16, zz(-0.2), 0.13, 0.2, 13.5, { b: 0 });
  rows.forEach((z, r) => { k.rbox(C.dark, 0, Y - 0.34, zz(z), 3.2, 0.17, 0.17, { b: 0 }); for (const x of [-1.5, 1.5]) { const tall = r === 0 || (x > 0 && r < 3) ? 0.72 : 0.12; k.tube(C.pile, [[x, g(x, zz(z)) - 0.9, zz(z)], [x, Y + tall, zz(z)]], (t) => 0.155 - 0.02 * t, 8); if (tall > 0.5) for (const h of [0.34, 0.39, 0.44]) k.ring(C.rope, [x, Y + h, zz(z)], 0.145, 0.024, [0, 1, 0], 10, 4); } });
  for (const z of rows.slice(0, 3)) { k.rod(C.dark, [-1.45, Y - 0.45, zz(z)], [1.45, Math.max(-1.3, g(1.45, zz(z))), zz(z)], 0.05, 0.05, 5); k.rod(C.dark, [1.45, Y - 0.45, zz(z) + 0.1], [-1.45, Math.max(-1.3, g(-1.45, zz(z))), zz(z) + 0.1], 0.05, 0.05, 5); }
  for (let r = 0; r < 2; r++) k.tube(C.rope, catenary([1.5, Y + 0.6, zz(rows[r])], [1.5, Y + 0.6, zz(rows[r + 1])], 0.28, 9), 0.022, 5, { caps: false });
  for (const x of [0.62, 1.08]) k.rod(C.plank[3], [x, Y + 0.65, zz(-7.1)], [x, -1.3, zz(-7.1)], 0.035, 0.035, 5, true); for (let i = 0; i < 7; i++) k.rod(C.plank[3], [0.62, Y + 0.05 - 0.32 * i, zz(-7.1)], [1.08, Y + 0.05 - 0.32 * i, zz(-7.1)], 0.024, 0.024, 5);   // 梯子
  { const x = -1.5, z = zz(-6.6); k.tube(C.pile, [[x, Y + 0.6, z], [x, Y + 2.75, z]], (t) => 0.085 - 0.02 * t, 7); k.rod(C.dark, [x, Y + 2.55, z], [x + 0.62, Y + 2.55, z], 0.04, 0.035, 5, true); k.rod(C.dark, [x, Y + 2.15, z], [x + 0.4, Y + 2.52, z], 0.028, 0.028, 5); const X = x + 0.52, YY = Y + 2.12; k.rod(C.iron, [X, YY + 0.42, z], [X, YY + 0.2, z], 0.008, 0.008, 4); k.turn(C.iron, [[0.14, 0.15], [0.035, 0.27], [0.012, 0.3]], 6, X, YY, z); k.rbox(C.iron, X, YY - 0.125, z, 0.2, 0.03, 0.2, { b: 0 }); }   // 灯柱
  { const x = -0.95, z = zz(-1.6); k.rbox(C.plank[2], x, Y + 0.28, z, 0.7, 0.52, 0.5, { b: 0.012, ry: 0.2 }); for (const h of [0.12, 0.44]) k.rbox(C.dark, x, Y + h, z, 0.73, 0.06, 0.53, { b: 0, ry: 0.2 }); for (let i = 0; i < 4; i++) k.ring(C.rope, [x + 0.15, Y + 0.03 + 0.045 * i, z + 0.95], 0.24 - 0.012 * i, 0.026, [0, 1, 0], 14, 5); }   // 木箱、一盘缆绳
}

// 只算形状：[近看, 远看]（另外一条线可以先算好，见 geow.js）。🔴 H＝那里的地多高：问的先后次序不能改（那边是照次序拿存好的答案）
export function hutGeo({ cab, dock, top, H }) {
  const c = Math.cos(cab.yaw), s = Math.sin(cab.yaw), g = (a, b) => H(cab.x + a * c - b * s, cab.z + a * s + b * c), dz = -(dock.x - cab.x) * s + (dock.z - cab.z) * c;
  return [false, true].map((lite) => { const G = { p: [], n: [], c: [], t: [], i: [], g: [] }, k = solidKit(G); build(k, lite, { yc: H(cab.x, cab.z), top, W: cab.w, D: cab.d, g, dz });
    const geo = new THREE.BufferGeometry(); for (const [a, b, n] of [['position', 'p', 3], ['normal', 'n', 3], ['color', 'c', 3], ['aTk', 't', 3], ['aGlow', 'g', 1]]) geo.setAttribute(a, new THREE.Float32BufferAttribute(G[b], n)); geo.setIndex(G.i); geo.computeBoundingSphere(); return geo; });
}
export function buildIsletHut({ scene, TK, NIGHT, LAMP_WARM, cab, dock, top, H, geo = hutGeo({ cab, dock, top, H }) }) {
  const c = Math.cos(cab.yaw), s = Math.sin(cab.yaw), dz = -(dock.x - cab.x) * s + (dock.z - cab.z) * c;
  const mk = (lite) => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, emissive: '#FFB25A', emissiveIntensity: 0 }), uK = { value: 1 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uIsK = uK;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vIGl; varying vec3 vIWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIGl = aGlow; vIWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIGl; varying vec3 vIWP;\nuniform float uIsK;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + fadeGLSL('uIsK')).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vIGl;\n#include <emissivemap_fragment>');
      matCodes(sh, TK); addNight(sh, 'vIWP');
    };
    mat.customProgramCacheKey = () => 'islet-hut-1'; NIGHT.glowMats.push([mat, 0.12, 1.5]);
    const m = new THREE.Mesh(geo[lite ? 1 : 0], mat); m.position.set(cab.x, 0, cab.z); m.rotation.y = -cab.yaw; m.castShadow = m.receiveShadow = true; m.userData.k = uK; m.name = 'isletHut'; scene.add(m); return m;
  };
  const near = mk(false), far = mk(true), A = 390, B = 430; far.castShadow = false;
  for (const [x, y, z, r] of [[0.86, H(cab.x, cab.z) + 1.6, -(cab.d / 2 + 0.45), 1.5], [-0.98, 3.44, dz - 6.6, 2]]) NIGHT.halos.push([cab.x + x * c - z * s, y, cab.z + x * s + z * c, r, LAMP_WARM, { k: 'hut', s: r > 1.8 ? 1.22 : 1, yaw: cab.yaw, zone: 'hut' }]);   // 门廊、码头两盏灯夜里的光晕
  return {
    tris: [near.geometry.index.count / 3, far.geometry.index.count / 3], near, far,
    update(p) { const d = Math.hypot(p.x - cab.x, p.y - 8, p.z - cab.z), k = Math.min(1, Math.max(0, (B - d) / (B - A))); near.visible = k > 0; far.visible = k < 1; near.userData.k.value = k; far.userData.k.value = k > 0 ? 2 + k : 1; },
  };
}
