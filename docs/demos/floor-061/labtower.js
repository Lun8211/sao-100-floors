// labtower.js — 第 61 层 迷宮塔的外观（2026-12-26）
//   一根直径 320 米、从地面直通天花板的塔：一圈 24 间，第 0 间正对大道；间和间之间是一路通到顶的扶壁，由下到上＝粗石基座 → 80 米高的尖拱深龛 → 廊台（第 ±2 间是大瀑布的出水口）→ 一对高窗 → 直肋化进天光
//   · 形状：先在「一间」的座标里砌（x 往右、y 离地几米、z 离塔中心几米；右边半间砌好再照镜子），再绕着塔摆 24 次。towerKit(true)＝近的、towerKit(false)＝远的，同一份尺寸
//   · 光：每一块面都在一张大图（lt_ao）里有自己的位置，事先用光线追踪算好「看得到几成天空、几成地面、上面有没有檐在滴水」（isle_src/bake/lt_bake.py）；太阳的影子近处用整层那张影子图，影子图盖不到的远处用 lt_sun（一圈 360 度 × 高度，白天／黄昏／夜晚各一格）
//   · 石头：lt_a（颜色）、lt_n（凹凸＋每块石头的编号）是一张 10.24 米见方、七层石头的墙；每一层各自往旁边错开一段，所以整座塔找不到两处一样的（着色器里 row 那几行）
//   · 改了形状一定要重烤：node → lt_export.mjs、python → lt_bake.py（不然明暗会贴错地方）
import * as THREE from 'three';
import { TW, AX, GATE, FALL, at } from './labplan.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变

const { PI, exp, tan, sin, cos, abs, min, max, hypot, floor, round, sqrt, acos, atan2 } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t;
const G = TW.G, DA = TAU / TW.bays, TOP = TW.ceil + 6 - G, ZW = 159.4;   // DA 一间几弧度、TOP 塔顶（离地）、ZW 墙面离塔中心几米（24 边形的平面，不是圆的：光打上去才有一面一面的转折）
export const TILE = 10.24, ROWS = [0, 1.62, 2.86, 4.38, 5.70, 7.52, 8.80, 10.24];   // 石墙贴图：几米见方、七层石头各在哪（lt_stone.py 用同一组数字）
export const LMW = 2048, LMH = 2048;   // lt_ao 的大小
const B0 = ROWS[4] + 0.16;             // 线脚的石头面取自最厚的那一层，才不会有横缝切过去
const KIND = { stone: 0, rough: 60, iron: 120, glass: 180, dark: 240 };   // 每个点带的料子
const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ───────── 石匠的工具 ─────────
function mason() {
  const P = [], N = [], U = [], L = [], K = [], I = [], C = [], parts = {}; let sx = 1, rec = null, back = null, shr = null, rot = null, kd = 0, tone = 128, dens = 1; const shared = {};
  const chart = (w, h) => { if (shr && shr.old) return shr.ids[shr.i++]; if (!shr && back) return back.shift(); C.push([max(w, 0.05), max(h, 0.05), dens]); const c = C.length - 1; if (shr) shr.ids.push(c); else if (rec) rec.push(c); return c; };   // 在大图里要一块 w × h 米的地方
  const put = (x, y, z, nx, ny, nz, u, v, c, s, t) => { if (rot) { const [cx, cz, q] = rot, a = x - cx, b = z - cz; x = cx + b * q; z = cz - a * q; const m = nx; nx = nz * q; nz = -m * q; } P.push(x * sx, y, z); N.push(nx * sx, ny, nz); U.push(u, v); L.push(c, s, t); K.push(kd, tone); return P.length / 3 - 1; };
  const tri = (a, b, c) => {   // 照法线自己把正反面转对；面积是零的不要
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-8) return;
    if (nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) >= 0) I.push(a, b, c); else I.push(a, c, b);
  };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const both = (fn) => { rec = []; fn(1); back = rec; rec = null; sx = -1; fn(-1); sx = 1; back = null; }, share = (key, fn) => { if (!key) return fn(); const o = shared[key]; shr = o ? { ids: o, i: 0, old: true } : { ids: (shared[key] = []) }; fn(); shr = null; }, turn = (cx, cz, q, fn) => { rot = q ? [cx, cz, q] : null; fn(); rot = null; };   // share：长得一样的小东西共用同一块明暗；turn：转 90 度再砌（塔的侧面）   // 左右照镜子：明暗一样，共用同一块图
  const now = () => [Object.keys(KIND).find((q) => KIND[q] === kd), tone, dens], mark = () => I.length, close = (name, i0) => { parts[name] = [i0, I.length]; }, part = (name, fn) => { const i0 = I.length; fn(); parts[name] = [i0, I.length]; };
  const use = (k, t = 128, d = 1) => { kd = KIND[k]; tone = t; dens = d; };
  // 线脚的断面：一串 [往外几米, 多深]，中间可以夹 roll（圆的）。从外面的正面 → 往洞里走 → 往深处走；檐口从上往下
  const flat = (a, b) => { const p = b[0] - a[0], q = b[1] - a[1], l = hypot(p, q) || 1; return [[a[0], a[1], q / l, -p / l], [b[0], b[1], q / l, -p / l]]; };
  const prof = (...S) => { const out = []; let e = null; for (const q of S) { const f = q.r ? q.r[0] : q; if (e && hypot(f[0] - e[0], f[1] - e[1]) > 1e-3) out.push(flat(e, f)); if (q.r) { out.push(q.r); e = q.r[q.r.length - 1]; } else e = q; } return out; };
  const roll = (c, z, r, a0, a1, n) => ({ r: Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n) * PI; return [c + cos(a) * r, z + sin(a) * r, cos(a), sin(a)]; }) });
  // 路径：at(第几点, 往外几米) → [x, y, 往外的方向 x, y, 走了几米]
  const archP = (cx, hw, y0, ys, n, k = 1, side = 1) => { const R = 2 * hw * k, b = R - hw, l = acos(b / R) * R * 1.06; return { n: n + 1, y0, top: ys + l, at: (i, o) => { if (i === 0) return [cx + side * (hw + o), y0, side, 0, y0]; const t = ((i - 1) / n) * acos(b / (R + o)); return [cx + side * (cos(t) * (R + o) - b), ys + sin(t) * (R + o), side * cos(t), sin(t), ys + ((i - 1) / n) * l]; } }; };   // 尖拱的一边：直的门边＋弯的拱
  const lineP = (x0, x1) => ({ n: 1, y0: x0, top: x1, at: (i, o) => [i ? x1 : x0, o, 0, 1, i ? x1 : x0] });
  const circP = (cx, cy, r, n, a0 = 0, a1 = 2) => ({ n, y0: 0, top: r * (a1 - a0) * PI, at: (i, o) => { const a = mix(a0, a1, i / n) * PI; return [cx + cos(a) * (r + o), cy + sin(a) * (r + o), cos(a), sin(a), r * (a - a0 * PI)]; } });
  const slopeP = (x0, y0, x1, y1) => { const l = hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / l * (x1 < x0 ? 1 : -1), ny = abs(x1 - x0) / l; return { n: 1, y0: 0, top: l, at: (i, o) => [i ? x1 : x0, (i ? y1 : y0) + o / ny, nx, ny, i ? l : 0] }; };   // 山墙的斜边：两头直直切掉
  // 断面沿着路径拉过去；ax＝1：石头一层层叠在路径上（门边、拱石），0：石头顺着路径（檐口）
  const sweep = (runs, path, ax = 1) => {
    let g = 0; const gl = runs.map((r) => { let s = 0; for (let j = 1; j < r.length; j++) s += hypot(r[j][0] - r[j - 1][0], r[j][1] - r[j - 1][1]); return s; }), W = path.top - path.y0, c = chart(W, gl.reduce((p, q) => p + q, 0)), u0 = sx * 3.7;
    runs.forEach((r, q) => { let s = 0, prev = null; for (let j = 0; j < r.length; j++) { if (j) s += hypot(r[j][0] - r[j - 1][0], r[j][1] - r[j - 1][1]); const row = []; for (let i = 0; i <= path.n; i++) { const [x, y, nx, ny, l] = path.at(i, r[j][0]); row.push(put(x, y, r[j][1], nx * r[j][2], ny * r[j][2], r[j][3], ax ? g + s + u0 : l * sx + u0, ax ? l : B0 + s, c, l - path.y0, g + s)); } if (prev) for (let i = 0; i < path.n; i++) quad(prev[i], prev[i + 1], row[i + 1], row[i]); prev = row; } g += gl[q]; });
  };
  // 一整片朝外的平面（可以挖洞）
  const plate = (out, z, holes = []) => {
    const V = (Q) => Q.map(([x, y]) => new THREE.Vector2(x, y)), O = V(out), Hs = holes.map(V); if (THREE.ShapeUtils.area(O) < 0) O.reverse(); for (const h of Hs) if (THREE.ShapeUtils.area(h) > 0) h.reverse();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of O) { x0 = min(x0, q.x); x1 = max(x1, q.x); y0 = min(y0, q.y); y1 = max(y1, q.y); }
    const c = chart(x1 - x0, y1 - y0), id = [...O, ...Hs.flat()].map((q) => put(q.x, q.y, z, 0, 0, 1, q.x * sx, q.y, c, q.x - x0, q.y - y0)); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(O, Hs)) tri(id[a], id[b], id[d]);
  };
  // 任意一片四边形（a b c d 绕一圈）；out＝大概朝哪；uv 没给就照 a→b、a→d 的长度
  const face = (a, b, c, d, out, v0 = null) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], cr = (p, q, r, s, t, u) => [q * u - r * t, r * s - p * u, p * t - q * s]; let n = cr(ux, uy, uz, wx, wy, wz); const m = cr(wx, wy, wz, vx, vy, vz); n = n.map((q, i) => q + m[i]); let l = hypot(...n) || 1; if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) l = -l; n = n.map((q) => q / l);
    const w = max(hypot(ux, uy, uz), hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])), h = max(hypot(vx, vy, vz), hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), ch = chart(w, h), v = v0 === null ? a[1] : v0, q = (p, s, t) => put(...p, ...n, s * sx + (sx > 0 ? 0 : 5.3), v + t, ch, s, t); quad(q(a, 0, 0), q(b, w, 0), q(c, w, h), q(d, 0, h));
  };
  // 一层层往上收的墩子：rings＝从上到下 [y, [[x, z], …]]，每一圈的点数一样；closed＝绕一整圈
  const loft = (rings, closed = false, vert = true, mid = null) => {   // mid＝中心在哪（朝外的那一边）
    const n = rings[0][1].length, m = closed ? n : n - 1, pr = rings.map(([, p]) => { const s = [0]; for (let j = 1; j <= m; j++) s.push(s[j - 1] + hypot(p[j % n][0] - p[j - 1][0], p[j % n][1] - p[j - 1][1])); return s; }), hs = [0]; let W = 0, cx = 0, cz = 0; for (const s of pr) W = max(W, s[m]); for (const q of rings[0][1]) { cx += q[0] / n; cz += q[1] / n; } if (!closed) { cx = 0; cz = rings[0][1][n - 1][1]; } if (mid) [cx, cz] = mid;
    for (let i = 1; i < rings.length; i++) hs.push(hs[i - 1] + max(abs(rings[i][0] - rings[i - 1][0]), hypot(rings[i][0] - rings[i - 1][0], rings[i][1][0][1] - rings[i - 1][1][0][1])));
    const H = hs[hs.length - 1], c = chart(W, H), R0 = pr.find((q) => q[m] === W), sA = (i, j, e) => { const k = (R0[j + 1] - R0[j] - pr[i][j + 1] + pr[i][j]) / 2; return e ? R0[j + 1] - k : R0[j] + k; };   // sA：第 i 圈第 j 边的头尾在石纹上的位置（照最宽那一圈对齐，斜面的石纹才不会被扯歪）
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < m; j++) {
      const [ya, A] = rings[i], [yb, B] = rings[i + 1], a = A[j], b = A[(j + 1) % n], d = B[(j + 1) % n], e = B[j], qx = b[0] - a[0] + d[0] - e[0], qz = b[1] - a[1] + d[1] - e[1]; if (hypot(qx, qz) < 1e-3) continue;
      let hx = qz, hz = -qx; const mx = (a[0] + b[0] + d[0] + e[0]) / 4 - cx, mz = (a[1] + b[1] + d[1] + e[1]) / 4 - cz; if (hx * mx + hz * mz < 0) { hx = -hx; hz = -hz; } const hl = hypot(hx, hz); hx /= hl; hz /= hl;
      const run = ((e[0] + d[0]) - (a[0] + b[0])) / 2 * hx + ((e[1] + d[1]) - (a[1] + b[1])) / 2 * hz, dy = ya - yb, l = hypot(run, dy) || 1, nx = hx * dy / l, ny = run / l, nz = hz * dy / l, yl = abs(run) > abs(dy) * 0.5 ? ya - l : yb, vt = (y, h) => (vert ? (h === hs[i + 1] ? yl : y) : B0 + h), q = (p, y, s, h) => put(p[0], y, p[1], nx, ny, nz, s * sx, vt(y, h), c, s, H - h);
      quad(q(a, ya, sA(i, j, 0), hs[i]), q(b, ya, sA(i, j, 1), hs[i]), q(d, yb, sA(i + 1, j, 1), hs[i + 1]), q(e, yb, sA(i + 1, j, 0), hs[i + 1]));   // 斜的面照斜的长度贴，不会拉长
    }
  };
  const sq = (cx, cz, w, c = 0) => (c ? [[cx - w + c, cz + w], [cx + w - c, cz + w], [cx + w, cz + w - c], [cx + w, cz - w + c], [cx + w - c, cz - w], [cx - w + c, cz - w], [cx - w, cz - w + c], [cx - w, cz + w - c]] : [[cx - w, cz + w], [cx + w, cz + w], [cx + w, cz - w], [cx - w, cz - w]]);
  // 随便一片弯的面：f(u, v) → [x, y, z]（u、v 都是 0～1）；c＝里面的一点（面朝外），或 dir＝大概朝哪；都没给＝绕着自己的中心线
  const surf = (f, nu, nv, c = null, dir = null) => {
    const A = [], e = 1e-3, dif = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; let lu = 0, lv = 0, sg = 0; for (let i = 0; i < 4; i++) { let l = 0; for (let j = 0; j < nu; j++) l += hypot(...dif(f((j + 1) / nu, (i + 0.5) / 4), f(j / nu, (i + 0.5) / 4))); lu = max(lu, l); } for (let j = 0; j < nv; j++) lv += hypot(...dif(f(0.5, (j + 1) / nv), f(0.5, j / nv)));
    const ch = chart(lu, lv); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), v1 = min(1 - e * 2, max(e * 2, v)), u1 = dir ? min(1 - e * 2, max(e * 2, u)) : u, a = dif(f(u1 + e, v1), f(u1 - e, v1)), b = dif(f(u1, v1 + e), f(u1, v1 - e)), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = hypot(...n) || 1, o = dir || dif(p, c || f((u + 0.5) % 1, v)); sg += (n[0] * o[0] + n[1] * o[1] + n[2] * o[2]) / l; A.push([p, n.map((q) => q / l), u, v]); }
    const s = sg < 0 ? -1 : 1, id = A.map(([p, n, u, v]) => put(...p, n[0] * s, n[1] * s, n[2] * s, u * lu * sx, B0 + v * lv, ch, u * lu, v * lv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; quad(id[q], id[q + 1], id[q + nu + 2], id[q + nu + 1]); }
  };
  const star = (x, y, z, r, h, m, key = null, half = 0) => share(key, () => { const c = chart(r * 2, r * 2); for (let i = 0; i < m; i++) { const pt = (a, q) => [x + cos(a) * q, y + sin(a) * q, z], a1 = (i / m) * TAU + PI / 2, o = [x, y, z + h], T = pt(a1, r); for (const d of [-0.5, 0.5]) { const e = pt(a1 + (d / m) * TAU, r * 0.42); if (half && (e[0] < -1e-6 || T[0] < -1e-6)) continue; const u = [T[0] - o[0], T[1] - o[1], T[2] - o[2]], v = [e[0] - o[0], e[1] - o[1], e[2] - o[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) * (n[2] < 0 ? -1 : 1); tri(...[o, T, e].map((p) => put(...p, n[0] / l, n[1] / l, n[2] / l, p[0] * sx, B0 + 0.7 + (p[1] - y) * 0.6, c, p[0] - x + r, p[1] - y + r))); } } });   // 一颗石星
  const curveP = (f, n) => { const Q = Array.from({ length: n + 1 }, (_, i) => f(i / n)), l = [0]; for (let i = 1; i <= n; i++) l.push(l[i - 1] + hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); return { n, y0: 0, top: l[n], at: (i, o) => { const a = Q[max(0, i - 1)], b = Q[min(n, i + 1)], d = hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; return [Q[i][0] + nx * o, Q[i][1] + ny * o, nx, ny, l[i]]; } }; };   // 沿着一条弯线
  // 圆柱：rings＝从上到下 [半径, y]；a0～a1 朝哪些方向（0.5＝正对外面）
  const shaft = (cx, cz, rings, n, a0 = -0.1, a1 = 1.1) => {
    const hs = [0]; let R = 0; for (const [r] of rings) R = max(R, r); for (let i = 1; i < rings.length; i++) hs.push(hs[i - 1] + hypot(rings[i][0] - rings[i - 1][0], rings[i][1] - rings[i - 1][1])); const H = hs[hs.length - 1], W = R * (a1 - a0) * PI, c = chart(W, H);
    for (let i = 0; i + 1 < rings.length; i++) { const [ra, ya] = rings[i], [rb, yb] = rings[i + 1], l = hypot(rb - ra, ya - yb) || 1, k = (ya - yb) / l, ny = (rb - ra) / l, row = (r, y, h) => Array.from({ length: n + 1 }, (_, j) => { const a = mix(a1, a0, j / n) * PI; return put(cx + cos(a) * r, y, cz + sin(a) * r, cos(a) * k, ny, sin(a) * k, (j / n) * W + cx * sx, y, c, (j / n) * W, H - h); }), p = row(ra, ya, hs[i]), q = row(rb, yb, hs[i + 1]); for (let j = 0; j < n; j++) quad(p[j], p[j + 1], q[j + 1], q[j]); }
  };
  const box = (x0, x1, y0, y1, z0, z1, F = 'fbtlr') => {   // f 正面 b 底 t 顶 l r 两侧
    if (F.includes('f')) face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); if (F.includes('t')) face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], B0); if (F.includes('b')) face([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0], B0);
    if (F.includes('r')) face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); if (F.includes('l')) face([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0]);
  };
  // 粗凿的大石块：每一块真的凸出来、歪一点、边角磕圆。to(横, 高, 凸几米)＝摆到哪一面上
  const rocks = (to, w, rows, seed, bulge = 0.5, big = 1) => {
    const R = dice(seed), y0 = rows[0], y1 = rows[rows.length - 1], c = chart(w, y1 - y0), nz = to(0, 0, 1), o = to(0, 0, 0), out = [nz[0] - o[0], nz[1] - o[1], nz[2] - o[2]], v = (p, n, u, y, a = u, b = y) => put(...p, ...n, a, b, c, min(w, max(0, u)), y - y0);
    for (let r = 0; r + 1 < rows.length; r++) { let u = 0; const ya = rows[r], yb = rows[r + 1]; while (u < w - 0.01) { let e = u + mix(3.0, 6.4, R()) * big; if (w - e < 2.2 * big) e = w; const b = mix(0.12, 1, R()) * bulge, j = () => (R() - 0.5) * 0.26, m = 0.36, s0 = 0.06, sl = (R() - 0.5) * 0.35, sm = (R() - 0.5) * 0.35, A = [[u + s0, ya + s0], [e - s0, ya + s0], [e - s0, yb - s0], [u + s0, yb - s0]], B = [[u + m + j(), ya + m + j()], [e - m + j(), ya + m + j()], [e - m + j(), yb - m + j()], [u + m + j(), yb - m + j()]].map(([p, q], i) => [p, q, b + (i === 1 || i === 2 ? sl : -sl) * 0.5 + (i > 1 ? sm : -sm) * 0.5]);
      const nn = (a, b2, c2) => { const p = to(...a), q = to(...b2), t = to(...c2), x = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], y = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; let l = hypot(...n) || 1; if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) l = -l; return n.map((z) => z / l); };
      const nf = nn(B[0], B[1], B[2]), f = B.map((q) => v(to(...q), nf, q[0], q[1])); quad(...f); for (let i = 0; i < 4; i++) { const i2 = (i + 1) % 4, a = [...A[i], -0.35], b2 = [...A[i2], -0.35], n = nn(a, b2, B[i2]).map((q, k) => q * 0.8 + nf[k] * 0.2); const L = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), out2 = (p, q) => (i === 0 ? [p[0], q[1] - L(p, q)] : i === 1 ? [q[0] + L(p, q), p[1]] : i === 2 ? [p[0], q[1] + L(p, q)] : [q[0] - L(p, q), p[1]]); quad(v(to(...a), n, a[0], a[1], ...out2(a, B[i])), v(to(...b2), n, b2[0], b2[1], ...out2(b2, B[i2])), v(to(...B[i2]), n, B[i2][0], B[i2][1]), v(to(...B[i]), n, B[i][0], B[i][1])); }   // 侧面往深处去的那一段用真的长度
      u = e; } }
    // 石缝底：直接用黑的料子（它跟正面在明暗图里叠在同一格，拿不到自己的明暗）
    { const o = [kd, tone]; kd = KIND.dark; tone = 135; quad(...[[0, y0], [w, y0], [w, y1], [0, y1]].map(([p, q]) => v(to(p, q, -0.34), out, p, q))); [kd, tone] = o; }
  };
  const deepen = (name, k) => { const done = new Set(); for (let i = parts[name][0]; i < parts[name][1]; i++) { const v = I[i] * 3 + 2; if (done.has(v)) continue; done.add(v); P[v] = ZW + (P[v] - ZW) * k; N[v] /= k; } };   // 往外拉
  return { P, N, U, L, K, I, C, parts, now, mark, close, deepen, both, part, use, prof, roll, archP, lineP, circP, slopeP, sweep, plate, face, loft, sq, shaft, box, rocks, surf, share, turn, star, curveP };
}
// 把所有的块塞进一张大图（一排一排放，高的先放）；回每一块的左上角和一米几个点
function pack(C) {
  const id = C.map((_, i) => i), up = (q) => Math.ceil(q - 0.02) + 4, go = (D) => { const w = C.map((c) => up(c[0] * D * c[2])), h = C.map((c) => up(c[1] * D * c[2])), o = [], s = [...id].sort((a, b) => h[b] - h[a] || a - b); let x = 0, y = 0, rh = 0; for (const i of s) { if (w[i] > LMW) return null; if (x + w[i] > LMW) { x = 0; y += rh; rh = 0; } if (y + h[i] > LMH) return null; o[i] = [x + 2, y + 2, D * C[i][2]]; x += w[i]; rh = max(rh, h[i]); } return o; };   // 减 0.02 再进位：浏览器和 node 的小数最后一位会差一点点，不减的话两边排出来的位置会不一样（明暗整个贴错）
  let lo = 0.5, hi = 24, best = go(lo); for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, r = go(m); if (r) { best = r; lo = m; } else hi = m; } return best;
}

// ───────── 守门人的石像（labtower.js、labhall.js 两边放同一份：改了要两边一起改）─────────
//   像大教堂门口的石像：上尖下窄的兜帽（帽檐有厚度）、帽子里一张压暗的石脸、短披肩、垂下来的宽袖、双手按着倒立的长剑、长袍一道道直褶
//   脚底正中间在 (x, y, z)，脸朝 +z；H＝多高；q＝多细（0 门楣上的小像、1 一般、2 巨像）；full＝背后也要砌（四面看得到的）。料子编号 20＝整块石头刻的：着色器不画砖缝
function statue(M, x, y, z, H, q, full) {
  const { surf, face, box, use } = M, n0 = M.P.length / 3, keep = M.now(), [, T, D] = keep, c0 = [x, y + H * 0.45, z - H * 0.02], fr = (u) => (full ? u - floor(u) : u), W = (a, b, c) => [x + a * H, y + b * H, z + c * H], S = (a, b, t) => { t = min(1, max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); }, g = (a, c, s) => Math.exp(-(((a - c) / s) ** 2));
  const tab = (L, t) => { let i = 1; while (i < L.length - 1 && L[i][0] < t) i++; const a = L[i - 1], b = L[i], p = L[max(0, i - 2)], e = L[min(L.length - 1, i + 1)], h = b[0] - a[0], k = min(1, max(0, (t - a[0]) / h)), k2 = k * k, k3 = k2 * k; return a.map((_, j) => { if (!j) return t; const ma = i > 1 ? (b[j] - p[j]) / (b[0] - p[0]) * h : b[j] - a[j], mb = i < L.length - 1 ? (e[j] - a[j]) / (e[0] - a[0]) * h : b[j] - a[j]; return (2 * k3 - 3 * k2 + 1) * a[j] + (k3 - 2 * k2 + k) * ma + (3 * k2 - 2 * k3) * b[j] + (k3 - k2) * mb; }); };   // 照表查，中间滑滑地接过去
  // 长袍：每一道褶三个点（一条棱、两边斜下去），光打上去才有一条条直直的影子
  { const F = [5, 8, 10][q], nf = F * 3, nu = nf + (full ? 3 : 0), A = (full ? 0.64 : 0.72) * PI, R = [[0, .134, .104], [.04, .130, .100], [.25, .116, .089], [.45, .107, .082], [.56, .104, .079], [.72, .116, .080]];
    surf((u, v) => { const i = fr(u) * nu, w = i <= nf || !full ? PI / 2 - A + (i / nf) * 2 * A : PI / 2 + A + ((i - nf) / (nu - nf)) * (TAU - 2 * A), [, rx, rz] = tab(R, v * 0.72), k = Math.round(i / 3), am = (i <= nf || !full ? cos((i / 3) * TAU) : 1) * (0.78 + 0.44 * abs(sin(k * 2.4 + 0.7))), f = 1 + mix(0.105, 0.03, S(0.02, 0.62, v * 0.72)) * am; return W(cos(w) * rx * f, v * 0.72, sin(w) * rz * f); }, nu, [3, 5, 8][q], c0); }
  if (q) for (const s of [-1, 1]) surf((u, v) => { const a = u * PI, r = sqrt(max(0, 1 - v * v)); return W(s * 0.046 + cos(a) * 0.028 * r, sin(a) * 0.028 * r, 0.082 + v * 0.060); }, 5, 3, null, [0, 0.6, 1]);   // 露出来的鞋尖
  // 短披肩：盖住肩膀，下缘往里翻，底下有一道影子
  { const R = [[0, .866, .040, .046], [.22, .838, .066, .058], [.45, .806, .112, .072], [.66, .756, .134, .084], [.92, .668, .143, .094], [1, .658, .124, .078]], F = [4, 5, 7][q], nf = F * 3, nu = nf + (full ? 3 : 0), A = (full ? 0.66 : 0.72) * PI; surf((u, v) => { const i = fr(u) * nu, w = i <= nf || !full ? PI / 2 - A + (i / nf) * 2 * A : PI / 2 + A + ((i - nf) / (nu - nf)) * (TAU - 2 * A), [, h, rx, rz] = tab(R, v), k = S(0.42, 0.95, v), f = 1 + 0.050 * k * (i <= nf || !full ? cos((i / 3) * TAU) : 1); return W(cos(w) * rx * f, h - 0.036 * k * max(0, sin(w)) ** 2, sin(w) * rz * f); }, nu, [4, 6, 9][q], [x, y + H * 0.70, z]); }
  // 两只手臂：从披肩底下出来，袖子又宽又垂；袖口里面是暗的
  for (const s of [-1, 1]) {
    const C = [[0, .098, .752, .000, .036], [.28, .128, .680, .010, .039], [.55, .143, .604, .040, .041], [.80, .096, .576, .096, .040], [1, .042, .566, .128, .037]], nu = [5, 7, 10][q], ring = (u, v, k) => { const p = tab(C, v), e = 0.02, a = tab(C, min(1, v + e)), b = tab(C, max(0, v - e)); let t = [a[1] - b[1], a[2] - b[2], a[3] - b[3]]; const l = hypot(...t); t = t.map((m) => m / l); const r = [0, 0.4, 1]; let n = [r[1] * t[2] - r[2] * t[1], r[2] * t[0] - r[0] * t[2], r[0] * t[1] - r[1] * t[0]]; const nl = hypot(...n); n = n.map((m) => m / nl); const m = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], w = u * TAU, o = [0, 1, 2].map((i) => (n[i] * cos(w) + m[i] * sin(w)) * p[4] * k); if (o[1] < 0) o[1] *= 1 + 1.25 * S(0.5, 0.95, v); return W(s * (p[1] + o[0]), p[2] + o[1], p[3] + o[2]); };
    surf((u, v) => ring(u, v, 1), nu, [3, 6, 9][q]); use('stone', 56, D); surf((u, v) => ring(u, 1 - 0.03 * v, 1 - 0.97 * v), nu, 1, null, [-s, 0, 0.8]); use('stone', T, D);
    surf((u, v) => { const a = u * TAU, t = v * 2 - 1, r = sqrt(max(0.0004, 1 - t * t)); return W(s * 0.010 + t * 0.038, 0.566 + s * 0.013 + sin(a) * 0.021 * r, 0.152 + cos(a) * 0.024 * r); }, [4, 6, 8][q], [2, 4, 6][q]);   // 交叠的手
  }
  // 长剑：剑尖朝下立在两脚中间，双手按在柄上
  { const zz = (h) => 0.126 + h * 0.034, L = [[0.012, 0.003], [0.055, 0.021], [0.452, 0.025]]; for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const [a, w0] = L[i], [b, w1] = L[i + 1]; face(W(0, a, zz(a) + 0.011), W(s * w0, a, zz(a)), W(s * w1, b, zz(b)), W(0, b, zz(b) + 0.013), [s * 0.7, 0, 0.7], 6); face(W(s * w0, a, zz(a)), W(s * w0, a, zz(a) - 0.035), W(s * w1, b, zz(b) - 0.035), W(s * w1, b, zz(b)), [s, 0, 0], 6); }
    const B = (hw, a, b, c, d) => box(x - hw * H, x + hw * H, y + a * H, y + b * H, z + c * H, z + d * H); B(0.080, 0.452, 0.474, 0.128, 0.162); B(0.012, 0.474, 0.605, 0.132, 0.156); B(0.021, 0.596, 0.622, 0.126, 0.164); }
  // 兜帽：上尖下窄的开口；帽身从帽檐往后鼓、收到脑后
  const hp = (u, k) => { u -= floor(u); const s = u < 0.5 ? 1 : -1, t = abs(u - 0.5) * 4, a = t <= 1 ? 1 - t : 0, b = t > 1 ? t - 1 : 0; return [s * 0.054 * k * (t <= 1 ? 1 - a ** 1.7 : sqrt(max(0, 1 - b * b * 0.999))), 0.905 + (a * 0.083 - b * 0.060) * k]; }, zr = (h) => 0.072 + (h - 0.90) * 0.12, nh = [10, 16, 24][q];
  surf((u, v) => { const [, k, d] = tab([[0, 1, 0], [.2, 1.13, .010], [.5, 1.20, .058], [.8, 1.03, .118], [1, .30, .146]], v), [a, h] = hp(u, k); return W(a, h, zr(hp(u, 1)[1]) - d); }, nh, [3, 4, 6][q], [x, y + 0.905 * H, z - 0.01 * H]);
  use('stone', T * 0.8, D); surf((u, v) => { const [, k, d] = tab([[0, 1, 0], [.3, .935, -.006], [.55, .855, .004], [1, .80, .046]], v), [a, h] = hp(u, k); return W(a, h, zr(hp(u, 1)[1]) - d); }, nh, q ? 4 : 2, null, [0, 0, 1]);
  // 脸：额头、眉骨、凹下去的眼窝、鼻梁、嘴、下巴（不刻细节，暗暗的）
  use('stone', T * 0.72, D); surf((u, v) => { const p = u * 2 - 1, n = min(1, max(0, (0.67 - v) / 0.23)) * S(0.335, 0.42, v), eye = g(v, 0.56, 0.060) * (g(p, 0.42, 0.21) + g(p, -0.42, 0.21)), h = 0.848 + v * 0.118, a = max(0, (h - 0.905) / 0.083); return W(p * min(0.046 * mix(0.80, 1, S(0, 0.4, v)), 0.0525 * (1 - a ** 1.7)), h, zr(h) - 0.047 + 0.029 * sqrt(max(0, 1 - p * p)) * (0.60 + 0.40 * S(0, 0.22, v) - 0.22 * S(0.75, 1, v)) + 0.0060 * g(v, 0.67, 0.065) * g(p, 0, 0.8) - 0.0105 * eye + 0.0135 * n * g(p, 0, 0.17) + 0.0030 * g(v, 0.44, 0.11) * (g(p, 0.58, 0.2) + g(p, -0.58, 0.2)) - 0.0050 * g(v, 0.25, 0.035) * g(p, 0, 0.42) + 0.0060 * g(v, 0.11, 0.08) * g(p, 0, 0.36)); }, [6, 10, 14][q], [7, 12, 18][q], null, [0, 0, 1]);
  use(...keep); for (let i = n0; i < M.P.length / 3; i++) if (M.K[i * 2] === 0) M.K[i * 2] = 20;
}

// ───────── 一间的形状（近的那份）─────────
const NICHE = { hw: 12.6, y0: 23, ys: 77.5 }, WIN = { x: 7.2, hw: 3.3, y0: 152.5, ys: 186 }, OUT = { hw: 8.2, y0: 124.6, ys: 133 }, PO = { hw: 10.4, ys: 30, k: 0.95, z0: 177.3, z1: 181.9, zt: 174.4, tx: 23, tz: 179.4, tw: 4.2, eave: 50, top: 76 };   // 深龛、高窗、出水口、门廊
export const BRAZIER = { s: 186, t: 13 }; const STAGE = GATE.y - G;   // STAGE＝门前高台的顶面（跟门槛一样高）
const arcPts = (cx, hw, ys, k, o, n, side = 1) => { const R = 2 * hw * k, b = R - hw, e = acos(b / (R + o)); return Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * e; return [cx + side * (cos(t) * (R + o) - b), ys + sin(t) * (R + o)]; }); };   // 尖拱往外 o 米的那条弯线：从起拱点到顶
const oval = (cx, hw, y0, ys, o, n) => [[cx - hw - o, y0], ...arcPts(cx, hw, ys, 1, o, n, -1), ...arcPts(cx, hw, ys, 1, o, n).slice(0, -1).reverse(), [cx + hw + o, y0]];   // 整个尖拱洞的一圈
const disc = (cx, cy, r, n, a0, a1) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n) * PI; return [cx + cos(a) * r, cy + sin(a) * r]; });
const DEEP = 1.27, XW = 18.8, ZB = 158.6;   // 扶壁量好以后整个再往外拉几倍（影子才够深）、墙面砌到哪（再过去埋在扶壁里）、扶壁埋进墙里多深
export function towerKit() { const S = kitSteps(); for (;;) { const q = S.next(); if (q.done) return q.value; } }
export function* kitSteps() {   // 一段一段砌（中间让一格，画面才不会卡）
  const M = mason(), { both, part, use, prof, roll, archP, lineP, circP, slopeP, sweep, plate, face, loft, sq, shaft, box, rocks, surf, share, turn, star, curveP } = M;
  const cornice = (L, x0, x1) => sweep(prof(...L), lineP(x0, x1), 0), cap = (L, x) => { for (let i = 0; i + 1 < L.length; i++) if (abs(L[i][0] - L[i + 1][0]) > 0.02) face([x, L[i][0], 158.8], [x, L[i][0], L[i][1]], [x, L[i + 1][0], L[i + 1][1]], [x, L[i + 1][0], 158.8], [-1, 0, 0]); }, pair = (p, x, hw, y0, ys, n) => { for (const s of [1, -1]) sweep(p, archP(x, hw, y0, ys, n, 1, s)); };   // cornice：L＝[高, 深] 从上到下

  // ── 扶壁：放在两间中间；每一级往里收、收口的地方是斜的滴水面，上面站一根小尖塔
  part('B', () => {
    const R = (hw, z, y, c = 0.45) => [y, [[0, z], [hw - c, z], [hw, z - c], [hw, ZB]]];
    const stage = (hw, z, y1, y0, w, a0, as, d, c = 0.45) => {   // 一级墩身，正面挖一个细长的龛（半宽 w、从 a0 到起拱 as、深 d）
      const p = (y) => [y, [[hw - c, z], [hw, z - c], [hw, ZB]]], W = hw - c, n = 2, e = 0.32, A = arcPts(0, w, as, 1, e, n); loft([p(y1), p(y0)]); plate([[0, y0], [W, y0], [W, y1], [0, y1], ...A.slice().reverse(), [w + e, a0], [0, a0]], z);
      sweep(prof([e, z], [0, z - 0.4], [0, z - d]), archP(0, w, a0, as, n)); plate([[0, a0], [w, a0], ...arcPts(0, w, as, 1, 0, n)], z - d); face([0, a0, z], [w + e, a0, z], [w + e, a0 + 0.5, z - d], [0, a0 + 0.5, z - d], [0, 1, 0.4], B0);
    };
    both(() => {
      use('stone'); loft([R(2.2, 163.4, 213), R(3.25, 165.6, 207.4), R(3.25, 165.6, 206.5), R(2.8, 165.1, 205.8)]);
      stage(2.8, 165.1, 205.8, 149.8, 1.15, 156, 196, 0.9); loft([R(2.8, 165.1, 149.8), R(3.8, 167.7, 145.3), R(3.8, 167.7, 144.2), R(3.15, 167.0, 142.9), R(3.15, 167.0, 113.2), R(3.75, 167.7, 112.2), R(3.75, 167.7, 110.8), R(3.2, 167.0, 109.6)]);
      stage(3.2, 167.0, 109.6, 72.2, 1.35, 77, 98, 1.0); loft([R(3.2, 167.0, 72.2), R(4.2, 169.7, 66.4), R(4.2, 169.7, 65.2), R(3.75, 169.1, 64.4)]);
      stage(3.75, 169.1, 64.4, 28.4, 1.75, 32, 52, 1.5); loft([R(3.75, 169.1, 28.4), R(4.95, 171.8, 22.7), R(4.95, 171.8, 21.2), R(4.45, 171.2, 20.3)]); loft([R(4.6, 171.35, 20.8), R(4.2, 170.75, 20.2), R(4.2, 170.75, 3.4), R(5.2, 172.2, 2.7), R(5.0, 172.0, -3)]);
    });
    use('stone', 136); for (const [y, z, w, h, t] of [[66.8, 168.0, 1.35, 6.2, 10], [145.4, 166.0, 1.15, 5.2, 8.5], [207.4, 164.2, 0.95, 4.6, 7.5]]) { const q = (a, r) => [y + a, sq(0, z, w * r)]; loft([q(h + t, 0.05), q(h + 0.3, 1.0), q(h, 1.2), q(h - 0.6, 0.86), q(0, 0.86)].map(([y, p]) => [y, [p[3], p[0], p[1], p[2]]]), false, true, [0, z]); }   // 小尖塔（朝塔里的那一面不砌）
  });
  part('BF', () => {   // F 结尾＝正面那几间、R 结尾＝背后那些间（石头大块一点、线脚少几道）
    use('rough', 122, 1.5); { const rw = [3.4, 6.6, 9.8, 13.4, 16.6, 20.3], r0 = [-3, 2.9]; rocks((u, y, d) => [u - 4.45, y, 171.0 + d], 8.9, rw, 11); rocks((u, y, d) => [4.3 + d, y, 171.1 - u], 7.8, rw, 12); rocks((u, y, d) => [-4.3 - d, y, 171.1 - u], 7.8, rw, 13); rocks((u, y, d) => [u - 5.2, y, 172.2 + d], 10.4, r0, 14, 0.3); rocks((u, y, d) => [5.1 + d, y, 172.2 - u], 7.8, r0, 15, 0.3); rocks((u, y, d) => [-5.1 - d, y, 172.2 - u], 7.8, r0, 16, 0.3); }   // 最底下一截：粗凿的大石块，正面和两侧
  }); M.deepen('BF', DEEP);
  part('BR', () => {
    use('rough', 122, 0.8); { const rw = [3.4, 9.0, 14.6, 20.3], r0 = [-3, 2.9]; rocks((u, y, d) => [u - 4.45, y, 171.0 + d], 8.9, rw, 11, 0.6, 1.8); rocks((u, y, d) => [4.3 + d, y, 171.1 - u], 7.8, rw, 12, 0.6, 1.8); rocks((u, y, d) => [-4.3 - d, y, 171.1 - u], 7.8, rw, 13, 0.6, 1.8); rocks((u, y, d) => [u - 5.2, y, 172.2 + d], 10.4, r0, 14, 0.3, 1.8); rocks((u, y, d) => [5.1 + d, y, 172.2 - u], 7.8, r0, 15, 0.3, 1.8); rocks((u, y, d) => [-5.1 - d, y, 172.2 - u], 7.8, r0, 16, 0.3, 1.8); }   // 最底下一截：粗凿的大石块，正面和两侧
  }); M.deepen('BR', DEEP);
  part('BX', () => {   // 只有正面那几间才摆的细雕花（X 结尾的都是）：从大道、广场永远看不到塔背后，背后的只有绕过去或坐船才远远看到
    both(() => {
      // 龛里一把立着的石剑（浮雕）
      use('stone', 150); const z = 167.62, Y = [[34.6, 0.05], [36.6, 1], [47.2, 1.12]]; for (let i = 0; i < 2; i++) { const [ya, ka] = Y[i], [yb, kb] = Y[i + 1]; face([0, ya, z + 0.1 + 0.5 * min(1, ka)], [0.62 * ka, ya, z], [0.62 * kb, yb, z], [0, yb, z + 0.6], [0.7, 0, 0.7]); }
      box(0, 1.35, 47.2, 47.85, z, z + 0.72, 'ftr'); loft([[51.6, [[0, z + 0.45], [0.26, z]]], [47.85, [[0, z + 0.45], [0.26, z]]]]); shaft(0, z + 0.05, [[0.05, 52.2], [0.5, 51.6], [0.05, 51.0]], 2, 0, 0.5);
    });
    use('stone', 136); for (const [y, z, w, h, t] of [[66.8, 168.0, 1.35, 6.2, 10], [145.4, 166.0, 1.15, 5.2, 8.5]]) { const q = (a, r) => [y + a, sq(0, z, w * r)]; loft([q(h + t * 0.5 + 0.35, 0.22), q(h + t * 0.5, 0.62), q(h + t * 0.5 - 0.35, 0.3)], true, false); }   // 小尖塔腰上那一圈
  }); M.deepen('BX', DEEP);

  M.deepen('B', DEEP);

  yield;
  // ── 下半截：粗石基座、80 米高的尖拱深龛
  part('L', () => {
    both(() => {
      const { hw, y0, ys } = NICHE, n = 7, e = 3.3, A = arcPts(0, hw, ys, 1, e, n), z = ZW; use('stone');
      cornice([[3.9, 162.8], [2.95, 165.0], [2.5, 165.0], [2.5, 164.2]], 0, XW); cornice([[22.9, 159.4], [21.2, 164.0], [20.6, 164.2], [20.1, 163.5], [19.7, 163.4], [19.7, 162.5]], 0, XW);   // 基座顶上的斜面
      plate([[hw + e, y0 - 0.4], [XW, y0 - 0.4], [XW, ys], [hw + e, ys]], z); plate([[XW, ys], [XW, 104.6], [0, 104.6], ...A.slice().reverse()], z);
      face([0, y0 - 0.2, 159.6], [hw + e, y0 - 0.2, 159.6], [hw + e, y0 + 2.2, 152.6], [0, y0 + 2.2, 152.6], [0, 1, 0.3], B0);   // 龛底斜斜的窗台
      // 龛里：前面一层石花格（两扇细长拱＋一个圆花窗），后面是墙；墙上两条高高的细窗
      const zt = 155.2, sc = 6.3, sh = 5.2, ss = 63, ev = 0.45, ry = 84.2, rr = 5.9, m = 4, la = arcPts(sc, sh, ss, 1, ev, m), lb = arcPts(sc, sh, ss, 1, ev, m, -1), ros = disc(0, ry, rr + ev, 6, 0.5, -0.5);
      plate([[0, y0], [sc - sh - ev, y0], [sc - sh - ev, ss], [0, ss]], zt); plate([[sc + sh + ev, y0], [hw, y0], [hw, ss], [sc + sh + ev, ss]], zt); plate([[0, ss], ...lb, ...la.slice(0, -1).reverse(), [hw, ss], ...arcPts(0, hw, ys, 1, 0, n), ...ros], zt, [disc(9.35, 79.9, 2.3, 6, 0, 2).slice(0, -1)]);
      const pt = prof([ev, zt], [0, zt - 0.5], [0, zt - 1.5]); pair(pt, sc, sh, y0, ss, m); sweep(pt, circP(0, ry, rr, 6, -0.5, 0.5)); sweep(prof([0, zt], [-0.25, zt - 1.3]), circP(9.35, 79.9, 2.3, 6));
      shaft(0, zt + 0.1, [[0.78, 63.2], [0.42, 61.6], [0.42, 25.6]], 2, 0, 0.5);
      const zb = 152.6, w = 0.95; plate([[0, y0], [hw, y0], [hw, ys], ...arcPts(0, hw, ys, 1, 0, 5)], zb, [oval(sc, w, 33, 54, 0, 3)]); pair(prof([0, zb], [0, zb - 1.1]), sc, w, 33, 54, 3); use('glass'); plate(oval(sc, w, 33, 54, 0, 3), zb - 1.0); plate(disc(0, ry, 5.4, 6, 0.5, -0.5), zb + 0.25); use('stone');
      shaft(16.75, 159.6, [[1.25, 104.4], [0.74, 102.2], [0.7, 26.5], [1.2, 24.8], [1.2, 22.2]], 2, 0, 1);
    });
  });
  part('LF', () => {
    use('rough', 120, 1.5); rocks((u, y, d) => [u - 18.6, y, 163.0 + d], 37.2, [2.9, 6.2, 9.2, 12.8, 16.2, 19.8], 21, 0.62); rocks((u, y, d) => [u - 18.6, y, 164.7 + d], 37.2, [-3, 3.0], 22, 0.4);
    both(() => { const { hw, y0, ys } = NICHE; use('stone');
      sweep(prof([4.5, 159.4], [4.1, 160.35], [3.6, 160.35], [3.3, 159.4], roll(2.55, 158.75, 0.5, 0.3, 1.15, 2), [2.1, 158.2], [2.1, 157.5], roll(1.5, 157.2, 0.5, 0.3, 1.15, 2), [1.05, 156.7], [1.05, 156.1], roll(0.5, 155.8, 0.36, 0.3, 1.1, 1), [0, 155.4], [0, 152.6]), archP(0, hw, y0, ys, 7));
    });
  });
  part('LR', () => {
    use('rough', 120, 0.8); rocks((u, y, d) => [u - 18.6, y, 163.0 + d], 37.2, [2.9, 8.4, 14.0, 19.8], 21, 0.7, 1.8); rocks((u, y, d) => [u - 18.6, y, 164.7 + d], 37.2, [-3, 3.0], 22, 0.4, 1.8);
    both(() => { const { hw, y0, ys } = NICHE; use('stone', 128, 0.6);
      sweep(prof([4.5, 159.4], [4.1, 160.35], [3.3, 159.4], [2.3, 158.9], [2.1, 157.5], [1.2, 157.2], [1.05, 156.1], [0, 155.4], [0, 152.6]), archP(0, hw, y0, ys, 7));
    });
  });
  part('LX', () => both(() => {   // 正面才有：石花格里的细条、圆花窗里的小圈
      const zt = 155.2, sc = 6.3, sh = 5.2, ry = 84.2; use('stone');
      const bar = (d) => prof([d, zt - 1.1], [0, zt - 0.4], [-d, zt - 1.1]); for (const a of [-67.5, -22.5, 22.5, 67.5]) sweep(bar(0.3), circP(cos(a / 180 * PI) * 3.95, ry + sin(a / 180 * PI) * 3.95, 1.55, 5)); sweep(bar(0.32), circP(0, ry, 1.75, 4, -0.5, 0.5));
      for (const s of [1, -1]) pair(bar(0.28), sc + s * 2.6, 2.45, 52, 55.5, 2); for (const x of [sc, sc - sh + 0.1, sc + sh - 0.1]) shaft(x, zt - 0.95, [[0.6, 55.2], [0.32, 54.2], [0.32, 26.2], [0.55, 25.2]], 2, 0, 1); sweep(prof([0.55, 159.4], [0.1, 159.9], [-0.35, 159.4]), circP(13.1, 98.6, 2.0, 7));
  }));

  yield;
  // ── 廊台：石牛腿托着一圈拱廊，上面一道大檐口
  const gallery = (out) => {
    const cut = out ? 12.6 : 0, zf = 160.5, y0 = 111.2, ys = 126.5, hw = 1.72, xs = out ? [14.75] : [4.9, 9.8, 14.7], n = 2, e = 0.4;
    both(() => {
      use('stone'); plate([[cut, 104.6], [XW, 104.6], [XW, 109.2], [cut, 109.2]], ZW); cornice([[y0, 159.8], [y0, 163.4], [110.5, 163.6], [109.8, 162.6], [109.2, 162.3], [109.2, ZW]], cut, XW);
      cornice([[y0, 162.45], [y0 + 1.75, 162.45]], cut, XW); cornice([[y0 + 1.75, 162.45], [y0 + 1.75, 163.15], [y0 + 1.35, 163.15], [y0 + 1.25, 162.95], [y0, 162.95]], cut, XW);   // 栏杆墙、墙头的小墩
      { const O = [[XW, y0], [XW, 136.4], [cut, 136.4]]; if (!out) O.push(...arcPts(0, hw, ys, 1, e, n).reverse(), [hw + e, y0]); else O.push([cut, y0]); for (const x of xs) O.push(...oval(x, hw, y0, ys, e, n)); plate(O, zf); }   // 拱廊那片墙：一个洞一个洞绕过去
      const p = prof([e, zf], [0, zf - 0.45], [0, zf - 1.9]); if (!out) sweep(p, archP(0, hw, y0, ys, n)); for (const x of xs) pair(p, x, hw, y0, ys, n);
      if (out) { cap([[y0, 163.4], [110.5, 163.6], [109.8, 162.6], [109.2, 162.3], [104.6, 159.5]], cut); cap([[y0 + 2.2, 163.3], [y0 + 1.35, 163.15], [y0, 162.95]], cut); cap([[149, 159.6], [146.3, 164.2], [145.4, 164.6], [144.6, 163.4], [143.2, 162.9], [142.7, 162.0], [141.6, 161.6], [138.7, 160.7], [136.4, zf]], cut); plate([[0, 104.6], [13, 104.6], [13, 124.4], [0, 124.4]], 158.9); }   // 出水口两边露出来的断面封起来、背后补一片墙（不然从下面看得到天）
      use('stone', 96); plate([[cut, y0], [XW, y0], [XW, 131], [cut, 131]], 155.4); face([cut, y0, 160.5], [XW, y0, 160.5], [XW, y0, 155.4], [cut, y0, 155.4], [0, 1, 0], B0); face([XW, y0, 160.5], [XW, y0, 155.4], [XW, 131, 155.4], [XW, 131, 160.5], [-1, 0, 0]); face([cut, 131, 158.6], [XW, 131, 158.6], [XW, 131, 155.4], [cut, 131, 155.4], [0, -1, 0], B0); use('stone');
      for (let x = out ? 17.15 : 2.45; x < 17.5; x += 4.9) shaft(x, zf + 0.06, [[0.62, 127.8], [0.34, 126.0], [0.32, 113.4]], 2, 0, 1);
      cornice([[149.0, ZW], [146.3, 164.2], [145.2, 164.4], [144.6, 163.4], [143.2, 162.9], [142.7, 162.0], [141.6, 162.0], [141.6, 161.2], [138.7, 160.7], [136.4, zf]], cut, XW);   // 大檐口、檐下的齿
    });
  };
  part('GA', () => gallery(false));
  part('GX', () => both(() => {   // 正面才有：廊子底下的石牛腿、栏杆的小墩、檐下的齿（出水口那两间只摆最旁边的）
      const y0 = 111.2; use('stone');
      for (let x = 1.25; x < 17.6; x += 3.2) { const a = x - 0.5, b = x + 0.5; face([a, 107.6, 162.0], [b, 107.6, 162.0], [b, 109.2, 162.1], [a, 109.2, 162.1], [0, 0, 1]); face([a, 105.0, 159.5], [b, 105.0, 159.5], [b, 107.6, 162.0], [a, 107.6, 162.0], [0, -0.7, 0.7]); for (const s of [-1, 1]) { const q = s < 0 ? a : b; face([q, 105.0, 159.4], [q, 107.6, 162.0], [q, 109.2, 162.1], [q, 109.2, 159.4], [s, 0, 0]); } }
      for (let x = 2.45; x < 17.5; x += 4.9) box(x - 0.45, x + 0.45, y0, y0 + 2.2, 162.35, 163.3, 'flr'); for (let x = 1.2; x < 17.7; x += 3.2) box(x - 0.5, x + 0.5, 139.8, 141.6, 161.0, 161.85, 'fblr');
  }));
  yield;
  part('GO', () => {   // 出水口：前面一座小山墙，中间一个大拱洞，水从石槽流出来
    gallery(true); const { hw, y0, ys } = OUT, z = 162.6, e = 3.2, n = 7, A = arcPts(0, hw, ys, 1, e, n), W = 12.7, gy = 137.5, gt = 160.5;
    both(() => {
      use('stone'); plate([[hw + e, y0], [W, y0], [W, gy], [0, gt], ...A.slice().reverse()], z); plate([[0, 109], [W, 109], [W, y0], [0, y0]], z); face([W, 104.6, z], [W, 104.6, 159], [W, gy + 2, 159], [W, gy + 2, z], [1, 0, 0]); cornice([[109, z], [104.6, 159.4]], 0, W);
      plate([[hw + 0.2, 128], [W + 0.2, 128], [W + 0.2, 149.2], [0, 149.2], ...arcPts(0, hw, ys, 1, 0.2, n).reverse()], ZW); face([W, y0 - 14, 162], [W, y0 - 14, 155.4], [W, 137, 155.4], [W, 137, 162], [1, 0, 0]); face([W + 0.06, gy, z], [W + 0.06, gy, 159], [W + 0.06, 149.2, 159], [W + 0.06, 146.3, z], [1, 0, 0]);   // 小山墙背后的墙、廊子走到这里的尽头
      sweep(prof([3.9, z], [3.75, z + 0.9], [3.2, z + 0.9], [3.0, z], roll(2.55, z - 0.35, 0.45, 0.3, 1.2, 3), [2.1, z - 0.7], [2.1, z - 1.6], roll(1.6, z - 1.8, 0.45, 0.3, 1.2, 3), [1.15, z - 2.2], [1.15, z - 3.0], roll(0.7, z - 3.2, 0.4, 0.3, 1.1, 3), [0, z - 4]), archP(0, hw, y0, ys, n));
      use('dark', 70); sweep(prof([0, z - 4], [0, z - 9]), archP(0, hw, y0, ys, n)); use('dark', 20); sweep(prof([0, z - 9], [0, 146]), archP(0, hw, y0, ys, n)); plate([[0, y0], [hw, y0], ...arcPts(0, hw, ys, 1, 0, n)], 146.2); use('dark', 60); face([0, y0, z], [hw, y0, z], [hw, y0, 146], [0, y0, 146], [0, 1, 0], B0);
      use('stone'); sweep(prof([1.5, z - 1.5], [1.3, z + 1.0], [0.8, z + 1.3], [0, z + 0.4], [0, z]), slopeP(W + 0.5, gy, 0, gt)); face([W + 0.5, gy + 1.7, z + 0.3], [W + 0.5, gy + 1.7, 159], [0, gt + 2.5, 159], [0, gt + 2.5, z + 0.3], [0.8, 0.6, 0], B0);
      shaft(11.55, z + 0.15, [[0.8, 137.2], [0.5, 135.4], [0.45, 112.2], [0.8, 110.6], [0.8, 109]], 4); sweep(prof([0.4, z], [0.1, z + 0.45], [-0.35, z]), circP(0, 153.6, 1.7, 6, -0.5, 0.5));
      // 石槽的唇：伸出去 3 米，底下一块弯弯的大牛腿；两边高起来的石沿把水夹在中间（13 米宽）
      use('stone', 104); const x1 = FALL.w / 2 + 0.95, L = [[y0, 165.6], [y0 - 1.3, 165.7], [y0 - 1.9, 165.1], [y0 - 4.6, 164.7], [y0 - 8.5, 163.6], [y0 - 13, z]]; cornice([[y0, z - 0.1], ...L], 0, x1); for (let i = 0; i + 1 < L.length; i++) face([x1, L[i][0], L[i][1]], [x1, L[i][0], z], [x1, L[i + 1][0], z], [x1, L[i + 1][0], L[i + 1][1]], [1, 0, 0]);
      box(FALL.w / 2 + 0.05, x1, y0, y0 + 2.3, z - 3, 165.9);
    });
    use('stone', 136); loft([[gt + 8, sq(0, z - 0.2, 0.08)], [gt + 3.4, sq(0, z - 0.2, 0.75)], [gt + 3.0, sq(0, z - 0.2, 1.05)], [gt + 2.3, sq(0, z - 0.2, 0.8)], [gt + 0.5, sq(0, z - 0.2, 0.8)]], true, false);
  });

  yield;
  // ── 上半截：一对高窗；再往上只剩直肋和浅浅的长龛，越来越简单
  part('U', () => both(() => {
    const { x, hw, y0, ys } = WIN, n = 3, e = 1.9, z = ZW; use('stone'); plate([[0, 148.6], [XW, 148.6], [XW, 206.4], [0, 206.4]], z, [oval(x, hw, y0, ys, e, n)]);
    pair(prof([2.5, z], [2.1, z + 0.45], [1.0, z - 0.9], [1.0, z - 1.6], [0, z - 3.4]), x, hw, y0, ys, n); face([x - hw - e, y0, z + 0.1], [x + hw + e, y0, z + 0.1], [x + hw + e, y0 + 1.6, z - 3.4], [x - hw - e, y0 + 1.6, z - 3.4], [0, 1, 0.4], B0);
    use('glass'); plate(oval(x, hw, y0 + 1, ys, 0, n), z - 3.0); use('stone');
    for (const s of [1, -1]) sweep(prof([0.55, z], [0.35, z + 0.75], [0, z]), slopeP(x + s * 6.3, 190.5, x, 203)); shaft(14.6, z + 0.15, [[0.8, 206.4], [0.42, 204.4], [0.42, 150.4]], 2, 0, 1); shaft(0, z + 0.15, [[0.9, 206.4], [0.5, 204.2], [0.5, 150.4]], 1, 0, 0.5);
    cornice([[213.8, 155.9], [209.4, 162.3], [208.5, 162.3], [207.1, 160.9], [206.4, z]], 0, XW);
  }));
  part('UX', () => both(() => { const { x, y0, ys } = WIN, z = ZW, zm = z - 2.9;   // 正面才有：高窗的石格子和小圆
    use('stone'); { const bar = prof([0.24, zm], [0, zm + 0.5], [-0.24, zm]), q = [[x - 0.26, zm], [x, zm + 0.65], [x + 0.26, zm]]; loft([[ys + 0.4, q], [y0 + 1, q]]); for (const c of [-1, 1]) pair(bar, x + c * 1.65, 1.6, ys - 3.2, ys - 3, 2); sweep(bar, circP(x, ys + 2.0, 1.35, 6)); } sweep(prof([0.3, z], [0.05, z + 0.4], [-0.25, z]), circP(x, 196.6, 1.1, 6));
  }));

  yield;
  // ── 上半截（2026-12-26：以前离地 130 米以上就化进天光，现在一路看得见到离地 300 米）：每一层往里收一点、越往上越细越密
  //   高窗（z 159）→ 一圈盲拱廊（156）→ 大尖窗＋飞扶壁、小尖塔群（152）→ 悬空的回廊（挑出到 155）→ 细密的直肋（146）化进天光
  part('T', () => both(() => {
    const X = (z) => z * tan(DA / 2) + 0.05; use('stone');
    { const z = 156, e = 0.45; plate([[0, 211], [X(z), 211], [X(z), 243.4], [0, 243.4]], z, [3.05, 9.1, 15.15].map((x) => oval(x, 2.15, 216.5, 232, e, 2))); for (const x of [3.05, 9.1, 15.15]) { pair(prof([e, z], [0, z - 1.7]), x, 2.15, 216.5, 232, 2); plate(oval(x, 2.15, 216.5, 232, 0, 2), z - 1.7); face([x - 2.6, 216.5, z], [x + 2.6, 216.5, z], [x + 2.6, 216.9, z - 1.7], [x - 2.6, 216.9, z - 1.7], [0, 1, 0.3], B0); } for (const x of [0, 6.07, 12.1]) shaft(x, z + 0.1, [[0.62, 240], [0.36, 237.4], [0.36, 213.6]], x ? 2 : 1, 0, x ? 1 : 0.5); cornice([[247.0, 152], [245.4, 158.0], [244.4, 158.0], [242.2, z]], 0, X(157)); }   // 盲拱廊
    { const z = 152, hw = 5.7, y0 = 250, ys = 263.5, e = 1.5, n = 3, zg = z - 2.3, A = arcPts(0, hw, ys, 1, e, n); plate([[hw + e, 246], [X(z), 246], [X(z), 287.6], [0, 287.6], ...A.slice().reverse(), [hw + e, y0], [hw + e, 246]].slice(0, -1), z, [oval(13.4, 2.1, 251, 268, 0.4, 2)]); plate([[0, 246], [hw + e, 246], [hw + e, y0], [0, y0]], z); sweep(prof([1.5, z], [0.8, z - 1.1], [0, zg]), archP(0, hw, y0, ys, n)); face([0, y0, z], [hw + e, y0, z], [hw + e, y0 + 1, zg], [0, y0 + 1, zg], [0, 1, 0.4], B0);
      use('glass'); plate([[0, y0 + 1], [hw, y0 + 1], ...arcPts(0, hw, ys, 1, 0, n)], zg + 0.1); use('stone');
      sweep(prof([1.3, z - 0.4], [1.1, z + 1.3], [0, z + 0.9], [0, z]), slopeP(8.6, 266, 0, 284)); shaft(0, z + 0.7, [[0.05, 295], [0.72, 287.8], [0.4, 286.6], [0.4, 284.5]], 1, 0, 0.5); pair(prof([0.4, z], [0, z - 1.3]), 13.4, 2.1, 251, 268, 2); plate(oval(13.4, 2.1, 251, 268, 0, 2), z - 1.3); face([10.9, 251, z], [15.9, 251, z], [15.9, 251.4, z - 1.3], [10.9, 251.4, z - 1.3], [0, 1, 0.3], B0); shaft(9.7, z + 0.1, [[0.7, 286], [0.38, 283.6], [0.38, 247]], 2, 0, 1); }   // 大尖窗，尖山墙顶到回廊
  }));
  part('TX', () => both(() => { const zg = 152 - 2.3, y0 = 250, ys = 263.5; use('stone'); const bar = prof([0.26, zg], [0, zg + 0.7], [-0.26, zg]); loft([[ys + 1, [[1.65, zg], [1.92, zg + 0.7], [2.18, zg]]], [y0 + 1, [[1.65, zg], [1.92, zg + 0.7], [2.18, zg]]]], false, true, [1.92, 0]); sweep(bar, archP(0, 1.85, ys - 2, ys, 2)); for (const s of [1, -1]) sweep(bar, archP(3.78, 1.8, ys - 2, ys - 1, 2, 1, s)); sweep(bar, circP(0, ys + 5.4, 1.75, 5, -0.5, 0.5)); }));   // 正面才有：大尖窗的石格子
  part('TT', () => both(() => {   // 这一截会化进天光（半透明），跟底下的分开画
    const X = (z) => z * tan(DA / 2) + 0.05; use('stone');
    { const z = 153.6, y0 = 290.6, ys = 296.6, hw = 1.7, e = 0.3, xs = [6.2, 12.4], O = [[X(z), y0], [X(z), 302], [0, 302], ...arcPts(0, hw, ys, 1, e, 2).reverse(), [hw + e, y0]]; cornice([[y0, 152], [y0, 155.5], [288.8, 154.6], [286.4, 152]], 0, X(155)); for (let x = 2.2; x < 19; x += 4.6) box(x - 0.7, x + 0.7, 285.6, 288.7, 152, 154.5, 'fb'); for (const x of xs) O.push(...oval(x, hw, y0, ys, e, 2)); plate(O, z); const p = prof([e, z], [0, z - 1.4]); sweep(p, archP(0, hw, y0, ys, 2)); for (const x of xs) pair(p, x, hw, y0, ys, 2); use('stone', 90); plate([[0, y0], [X(150), y0], [X(150), 301], [0, 301]], 150); face([0, y0, z], [X(z), y0, z], [X(z), y0, 150], [0, y0, 150], [0, 1, 0], B0); use('stone');
      cornice([[307.6, 146], [307.6, 154.4], [305.0, 155.4], [303.0, 154.2], [302, z]], 0, X(155)); for (const x of [6.5, 13]) loft([[321, sq(x, 153.8, 0.05)], [307.6, sq(x, 153.8, 0.7)]], true); }   // 悬空的回廊
    { const z = 146, a = 306; plate([[0, a], [X(z), a], [X(z), TOP], [0, TOP]], z); for (const x of [0, 3.9, 7.8, 11.7, 15.6]) loft(x ? [[TOP, [[x - 0.42, z], [x, z + 1.1], [x + 0.42, z]]], [a, [[x - 0.6, z], [x, z + 1.5], [x + 0.6, z]]]] : [[TOP, [[0, z + 1.1], [0.42, z]]], [a, [[0, z + 1.5], [0.6, z]]]], false, true, [x, 0]); cornice([[333.4, z], [332.6, z + 1.7], [331.8, z + 1.7], [331, z]], 0, X(z)); }   // 细密的直肋
  }));
  part('BT', () => {   // 扶壁的上半截：收成一座小尖塔群，飞扶壁搭到里面那层墙上；再往上只剩一根细肋
    const U = (hw, z, zb, y) => [y, [[-hw, zb], [-hw, z], [hw, z], [hw, zb]]], tri4 = (y, x, z, w, h, t) => loft([[y + h + t, sq(x, z, 0.05)], [y + h, sq(x, z, w * 1.15)], [y + h - 0.5, sq(x, z, w * 0.86)], [y, sq(x, z, w * 0.86)]].map(([q, p]) => [q, [p[3], p[0], p[1], p[2]]]), false, true, [x, z]); use('stone', 132);
    loft([U(1.4, 162.6, 156.5, 246.6), U(2.6, 165.0, 155, 244.0), U(2.6, 165.0, 155, 243.0), U(2.2, 164.5, 155, 242.0), U(2.2, 164.5, 155, 213)], false, true, [0, 150]); face([-1.4, 246.6, 162.6], [1.4, 246.6, 162.6], [1.4, 246.6, 155], [-1.4, 246.6, 155], [0, 1, 0], B0);
    use('stone', 138); tri4(246.2, 0, 161.0, 2.15, 14, 30); for (const f of [0.24, 0.52]) loft([[260.5 + 30 * f + 0.7, sq(0, 161, 2.15 * (1 - f) * 0.5)], [260.5 + 30 * f, sq(0, 161, 2.15 * (1 - f) * 1.3)], [260.5 + 30 * f - 0.6, sq(0, 161, 2.15 * (1 - f) * 0.8)]], true, false); for (const s of [-1, 1]) tri4(244, s * 2.25, 163.9, 0.7, 8, 13);
    use('stone', 130); { const S = Array.from({ length: 4 }, (_, i) => { const a = (i / 3) * PI / 2; return [159.8 - sin(a) * 9.4, 249 + (1 - cos(a)) * 13]; }), T = (z) => 256.5 + (159.8 - z) * 1.25; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [za, ya] = S[i], [zc, yc] = S[i + 1]; face([s * 0.65, ya, za], [s * 0.65, yc, zc], [s * 0.65, T(zc), zc], [s * 0.65, T(za), za], [s, 0, 0]); } for (let i = 0; i < 3; i++) { const [za, ya] = S[i], [zc, yc] = S[i + 1]; face([-0.65, ya, za], [0.65, ya, za], [0.65, yc, zc], [-0.65, yc, zc], [0, -1, -0.3], B0); } face([-0.95, T(159.8) + 0.4, 159.8], [0.95, T(159.8) + 0.4, 159.8], [0.95, T(150.4) + 0.4, 150.4], [-0.95, T(150.4) + 0.4, 150.4], [0, 1, 0.8], B0); for (const s of [-1, 1]) face([s * 0.95, T(159.8) - 0.3, 159.8], [s * 0.95, T(150.4) - 0.3, 150.4], [s * 0.95, T(150.4) + 0.4, 150.4], [s * 0.95, T(159.8) + 0.4, 159.8], [s, 0, 0]); }   // 飞扶壁
    loft([U(1.9, 156.4, 150.5, 287), U(1.9, 156.4, 150.5, 246)], false, true, [0, 140]);
  });
  part('BTT', () => {
    const U = (hw, z, zb, y) => [y, [[-hw, zb], [-hw, z], [hw, z], [hw, zb]]], tri4 = (y, x, z, w, h, t) => loft([[y + h + t, sq(x, z, 0.05)], [y + h, sq(x, z, w * 1.15)], [y + h - 0.5, sq(x, z, w * 0.86)], [y, sq(x, z, w * 0.86)]].map(([q, p]) => [q, [p[3], p[0], p[1], p[2]]]), false, true, [x, z]); use('stone', 132);
    loft([U(2.3, 158.2, 150, 308), U(2.3, 158.2, 150, 288.6), U(1.9, 156.4, 150, 285.6)], false, true, [0, 140]); use('stone', 138); tri4(307.6, 0, 155.9, 1.7, 8, 22); use('stone', 132); loft([U(0.8, 148.8, 144, TOP), U(1.7, 151.6, 144, 306)], false, true, [0, 130]);
  });
  yield;
  // ── 大门这一间的门廊（2026-12-26）：六层往里缩的拱圈、门楣上一排守门人、尖拱里一把倒插的巨剑和一对展开的翅膀、76 米高的山墙和圆花窗、两边各一座 98 米的细塔
  //   PO＝大块的（跟着塔身一起画）；PD＝雕像、细柱、花纹（离大门 400 米内才画）
  part('PO', () => {
    const { hw, ys, k, z0, z1, zt, tx, tz, tw, eave, top } = PO, yb = GATE.y - G, gc = yb + GATE.spring, gw = GATE.half - 0.02, nd = 8, n = 10, D = 2, O = 6, dO = 7 / O, dz = (z1 - z0) / O, e = O * dO, wx = tx - tw; use('stone', 128, D);
    const ps = [[e + 1.35, z1], [e + 1.2, z1 + 0.1], roll(e + 0.7, z1 - 0.02, 0.5, 0.45, 1, 2), [e, z1 - 0.1]]; for (let i = O; i > 0; i--) { const o = i * dO, z = z0 + i * dz - 0.1; ps.push([o - 0.2, z], [o - 0.45, z - 0.42], roll(o - 0.78, z - 0.34, 0.36, 0.45, 1.2, 2), [o - dO, z - 0.62], [o - dO, z - dz]); }   // 每一层：平的一条、一道凹槽、一根圆线脚
    both(() => {
      sweep(prof(...ps), archP(0, hw, 0, ys, n, k)); sweep(prof([0, z0 - 0.1], [0, zt]), archP(0, hw, 22.6, ys, n, k));   // 拱圈；最里面一圈再往里缩 3 米（门楣以上），雕像站在那里面
      const A = arcPts(0, hw, ys, k, e, n), W = wx + 0.4; plate([[hw + e, -3], [W, -3], [W, ys], [hw + e, ys]], z1 - 0.1); plate([[W, ys], [W, eave], [wx, eave], [0, top], ...disc(0, 62.6, 4.75, 8, 0.5, -0.5), ...A.slice().reverse()], z1 - 0.1);   // 门前那片墙＋山墙（中间留圆花窗的洞）
      sweep(prof([0.55, z1], roll(0.3, z1 + 0.02, 0.3, 0.4, 1, 2), [0, z1 - 0.3], [0, z1 - 2.2]), circP(0, 62.6, 4.45, 10, -0.5, 0.5)); use('glass', 128, D); plate(disc(0, 62.6, 4.45, 8, 0.5, -0.5), z1 - 1.05); use('stone', 128, D);
      sweep(prof([1.9, z1 - 2], [1.75, z1 + 0.25], roll(1.35, z1 + 0.15, 0.42, 0.25, 1.0, 2), [0.6, z1 + 0.1], [0.2, z1], [0, z1 - 0.1]), slopeP(wx + 0.6, eave - 0.8, 0, top)); face([wx + 0.6, eave + 2.4, z1 - 1.8], [wx + 0.6, eave + 2.4, 158], [0, top + 3.2, 158], [0, top + 3.2, z1 - 1.8], [0.8, 0.6, 0], B0);
      // 门板那一面墙、门楣、尖拱里往后缩的那片墙
      const door = Array.from({ length: nd + 1 }, (_, i) => { const a = mix(0.5, 0, i / nd) * PI; return [cos(a) * gw, gc + sin(a) * gw]; });
      plate([[gw, -3], [hw, -3], [hw, gc], [gw, gc]], z0); plate([...door, [hw, gc], [hw, 22.6], [0, 22.6]], z0); face([0, 22.6, z0], [hw, 22.6, z0], [hw, 22.6, zt], [0, 22.6, zt], [0, 1, 0], B0); use('stone', 92, D); plate([[0, 22.6], [hw, 22.6], [hw, ys], ...arcPts(0, hw, ys, k, 0, n)], zt); use('stone', 128, D);
      cornice([[22.9, z0 - 0.6], [22.9, z0 + 0.5], [22.4, z0 + 0.55], [21.9, z0 + 0.15], [21.7, z0]], 0, hw); cornice([[29.0, zt], [28.8, zt + 1.7], [28.2, zt + 1.75], [27.7, zt + 1.3], [27.4, zt + 1.2], [27.4, zt]], 0, hw);
      // 门洞里面：越里面越黑（跟以前那条一样：洞在门板后面，开门时才看得到）
      const hole = { n: nd + 1, y0: yb, top: gc + 1.571 * gw, at: (i, o) => { if (!i) return [gw + o, yb, 1, 0, yb]; const a = ((i - 1) / nd) * PI / 2; return [cos(a) * (gw + o), gc + sin(a) * (gw + o), cos(a), sin(a), gc + a * gw]; } }; use('dark', 120); sweep(prof([0, z0], [0, 174.9]), hole); use('dark', 60); sweep(prof([0, 174.9], [0, 173]), hole); use('dark', 14); sweep(prof([0, 173], [0, 169.3]), hole); plate([[0, yb], [gw, yb], ...door.slice().reverse()], 169.3); face([0, yb - 0.02, 180], [gw, yb - 0.02, 180], [gw, yb - 0.02, 169.3], [0, yb - 0.02, 169.3], [0, 1, 0], B0);
      // 细塔：底座 → 一座巨像的龛 → 一对细长的盲拱 → 亮着冷光的灯室 → 尖顶（正面和两侧另外砌，才挖得了洞）
      use('stone', 130, D); const c = 0.5, b = (y, r, q = c) => [y, sq(tx, tz, r, q)], zf = tz + tw, wf = tw - c, side = (y1, y0, r) => { const q = r - c, p = [[tx - q, tz + r], [tx - r, tz + q], [tx - r, tz - r], [tx + r, tz - r], [tx + r, tz + q], [tx + q, tz + r]]; for (const [i, j] of [[0, 2], [2, 4], [4, 6]]) loft([[y1, p.slice(i, j)], [y0, p.slice(i, j)]], false, true, [tx, tz]); loft([[y1, [p[1], p[2]]], [y0, [p[1], p[2]]]], false, true, [tx, tz]); loft([[y1, [p[3], p[4]]], [y0, [p[3], p[4]]]], false, true, [tx, tz]); };
      const hole2 = (cx, w, y0, y1, a, as, z, W, d, m = 4) => { plate([[cx - W, y0], [cx + W, y0], [cx + W, y1], [cx - W, y1]], z, [oval(cx, w, a, as, 0.35, m)]); pair(prof([0.35, z], [0.05, z - 0.35], [0, z - 0.6], [0, z - d]), cx, w, a, as, m); plate(oval(cx, w, a, as, 0, m), z - d); face([cx - w - 0.35, a, z], [cx + w + 0.35, a, z], [cx + w + 0.35, a + 0.05, z - d], [cx - w - 0.35, a + 0.05, z - d], [0, 1, 0.2], B0); };
      loft([b(7.2, tw), b(6.2, tw + 0.55), b(4.4, tw + 0.55), b(4.1, tw + 0.8), b(2, tw + 0.8)], true); side(26.0, 7.2, tw); hole2(tx, 2.15, 7.2, 26.0, 8.2, 18.6, zf, wf, 2.6, 5);
      loft([b(29.0, tw - 0.25), b(28.2, tw + 0.4), b(27.2, tw + 0.45), b(26.0, tw)], true, false); { const r = tw - 0.25; side(50.2, 29.0, r); const W = r - c; for (const s of [-1, 1]) hole2(tx + s * W / 2, 1.05, 29.0, 50.2, 31, 44.6, tz + r, W / 2, 0.9, 3); }
      loft([b(54.0, 3.3), b(52.6, tw + 0.35), b(51.4, tw + 0.5), b(50.2, tw - 0.25)], true, false); { const r = 3.3, q = r - c, P8 = b(0, r)[1]; for (const [i, j] of [[1, 2], [7, 0], [3, 4], [5, 6], [4, 5]]) loft([[70.0, [P8[i], P8[j]]], [54.0, [P8[i], P8[j]]]], false, true, [tx, tz]); for (const a of [0, 1, -1]) turn(tx, tz, a, () => { use('stone', 130, D); plate([[tx - q, 54], [tx + q, 54], [tx + q, 70], [tx - q, 70]], tz + r, [oval(tx, 1.7, 55.6, 64.6, 0.35, 4)]); pair(prof([0.35, tz + r], [0.05, tz + r - 0.35], [0, tz + r - 0.6], [0, tz + r - 1.3]), tx, 1.7, 55.6, 64.6, 4); use('glass', 128, D); plate(oval(tx, 1.7, 55.6, 64.6, 0, 4), tz + r - 1.25); }); use('dark', 90, D); loft([[70, sq(tx, tz, 1.95)], [54, sq(tx, tz, 1.95)]], true); use('stone', 130, D); }
      loft([[99, sq(tx, tz, 0.08, 0.02)], b(74.2, 2.6), b(73.2, 3.7), b(71.6, 3.8), b(70.0, 3.3)], true, false); for (const [px, pz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const qx = tx + px * 3.35, qz = tz + pz * 3.35; loft([[84, sq(qx, qz, 0.05)], [77.6, sq(qx, qz, 0.62)], [77.1, sq(qx, qz, 0.8)], [76.6, sq(qx, qz, 0.6)], [71.6, sq(qx, qz, 0.6)]], true); }
    });
    // 山墙顶上往上接的那条主线：一根细墩一路升到高窗上面，每一级往里收，每一级都有小尖塔
    use('stone', 134); { const R = (h, z, y) => [y, [[-h, ZB], [-h, z], [h, z], [h, ZB]]]; loft([R(1.0, 162.2, 211), R(1.0, 162.2, 176), R(1.7, 164.2, 172.5), R(1.9, 164.4, 172), R(1.6, 164.0, 171), R(1.6, 164.0, 151), R(2.3, 166.4, 147), R(2.5, 166.6, 146.4), R(2.2, 166.2, 145), R(2.2, 166.2, 112), R(2.8, 167.4, 110), R(2.8, 167.4, 108.6), R(2.4, 166.8, 107), R(2.4, 166.8, 72)], false, true, [0, 150]); for (const [y, z, w, h] of [[211, 160.8, 0.9, 13], [172.4, 163.2, 0.8, 11], [146.8, 165.2, 1.0, 13], [109.8, 166.6, 0.9, 11]]) loft([[y + h, sq(0, z, 0.05)], [y + h * 0.42, sq(0, z, w)], [y + h * 0.38, sq(0, z, w * 1.3)], [y + h * 0.33, sq(0, z, w * 0.85)], [y, sq(0, z, w * 0.85)]], true); }
    use('stone', 136, D); loft([[top + 11, sq(0, z1 - 0.9, 0.07)], [top + 6.4, sq(0, z1 - 0.9, 0.6)], [top + 5.8, sq(0, z1 - 0.9, 1.25)], [top + 5.1, sq(0, z1 - 0.9, 0.7)], [top + 1.5, sq(0, z1 - 0.9, 1.0)]], true, false);
    for (const s of [-1, 1]) { const X = s * BRAZIER.t, Z = BRAZIER.s, y = STAGE, b = (h, r) => [y + h, sq(X, Z, r, 0.12)]; use('stone', 132, D); loft([b(2.35, 0.75), b(2.3, 0.98), b(1.95, 0.98), b(1.75, 0.72), b(0.75, 0.66), b(0.5, 0.86), b(0.3, 0.86), b(0.28, 1.1), b(-0.3, 1.1)], true, false); use('iron', 128, D); shaft(X, Z, [[0.98, y + 3.15], [1.16, y + 3.2], [1.16, y + 3.02], [0.62, y + 2.5], [0.36, y + 2.3]], 12, 0, 2); use('dark', 30); shaft(X, Z, [[0.02, y + 2.98], [1.0, y + 3.0]], 8, 0, 2); }   // 火盆的石座和铁盆
  });
  yield;
  { const i0 = M.mark();
    const { hw, ys, k, z0, z1, zt, tx, tz, tw, eave, top } = PO, D = 2, O = 6, dO = 7 / O, dz = (z1 - z0) / O, wx = tx - tw;
    const guard = (x, y, z, H, q, key) => share(key, () => statue(M, x, y, z, H, q, false));   // 守门人
    const carve = (fn) => { const n0 = M.P.length / 3; fn(); for (let i = n0; i < M.P.length / 3; i++) if (M.K[i * 2] === 0) M.K[i * 2] = 20; }, base = (x, y, z, w, h) => share('base' + w, () => carve(() => { const b = (k, r) => [y + h * k, sq(x, z, w * r, w * r * 0.28)]; loft([b(1, 0.3), b(1, 0.95), b(0.96, 1), b(0.86, 1), b(0.78, 0.86), b(0.28, 0.86), b(0.18, 0.98), b(0, 0.98)], true, false); })), roof = (x, y, z, w, h) => share('roof' + w, () => { const q = (a, r) => [y + h * a, sq(x, z, w * r, w * r * 0.55)]; loft([q(1, 0.03), q(0.46, 0.42), q(0.43, 0.62), q(0.38, 0.60), q(0.20, 0.58), q(0.16, 0.95), q(0.08, 1.0), q(0.04, 0.86), q(0, 0.46)], true, false); for (const [a, b] of [[0, 0.95], [-0.62, 0.62], [0.62, 0.62]]) { const px = x + a * w, pz = z + b * w; loft([[y + h * 0.52, sq(px, pz, 0.02)], [y + h * 0.30, sq(px, pz, w * 0.17)], [y + h * 0.05, sq(px, pz, w * 0.15)], [y - h * 0.03, sq(px, pz, w * 0.05)]], true); } });   // 像底下的石座、像头上的小顶盖
    const leaf = (x, y, z, ax, ay, L, W, out) => share('leaf' + L + '/' + W, () => surf((u, v) => { const q = u * 2 - 1, w = sin((0.10 + 0.86 * v) * PI) * W * q, o = sin(v * PI * 0.62) * out + (1 - q * q) * W * 0.35; return [x + ax * v * L - ay * w, y + ay * v * L + ax * w, z + o]; }, 2, 3, null, [0, 0, 1]));   // 一片往外卷的石叶
    use('stone', 134, D);
    both((sg) => {
      const b0 = hw * (2 * k - 1), R = 2 * hw * k, arcAt = (o, t) => { const a = t * acos(b0 / (R + o)); return [cos(a) * (R + o) - b0, ys + sin(a) * (R + o), cos(a), sin(a)]; };
      // 拱圈上细的线脚和一颗颗石叶、小星
      for (let i = 1; i <= O; i++) { const o = i * dO, z = z0 + i * dz - 0.1; sweep(prof([o - 0.03, z], roll(o - 0.12, z + 0.02, 0.11, 0.1, 1, 2), [o - 0.24, z]), archP(0, hw, 1.2, ys, 12, k)); if (i & 1) for (let j = 1; j < 24; j++) { const [x, y, nx, ny] = arcAt(o - 0.42, j / 24); leaf(x, y, z - 0.42, -ny, nx, 0.95, 0.30, 0.42); } else for (let j = 1; j < 16; j++) { const [x, y] = arcAt(o - 0.33, j / 16); star(x, y, z - 0.30, 0.30, 0.22, 5, 'st'); } }
    }); yield; use('stone', 134, D); both((sg) => { void sg;
      // 门边六层圆柱：柱脚、两道环、长叶子的柱头
      for (let i = 1; i <= O; i++) { const x = hw + i * dO - 0.78, z = z0 + i * dz + 0.10; share('col', () => shaft(x, z, [[0.66, ys + 0.25], [0.66, ys - 0.15], [0.52, ys - 0.35], [0.36, ys - 2.0], [0.44, ys - 2.15], [0.44, ys - 2.35], [0.31, ys - 2.5], [0.31, 17.3], [0.43, 17.15], [0.43, 16.6], [0.31, 16.45], [0.31, 6.5], [0.46, 6.1], [0.46, 5.8], [0.38, 5.6], [0.62, 5.1], [0.62, 3.0]], 6, -0.05, 1.05)); for (const a of [0.15, 0.5, 0.85]) for (const [yy, l] of [[ys - 2.0, 1.5], [ys - 1.2, 1.1]]) leaf(x + cos(a * PI) * 0.40, yy, z + sin(a * PI) * 0.34, 0, 1, l, 0.24, 0.30); }
    }); yield; use('stone', 134, D); both((sg) => { void sg;
      // 门边立着的三位守门人（站在第 1、3、5 层前面）
      for (const i of [1, 3, 5]) { const x = hw + i * dO + 0.12, z = z0 + i * dz + 0.66; base(x, 3.1, z, 1.13, 3.0); guard(x, 6.1, z, 7.2, 1, 'gj'); roof(x, 14.2, z, 1.0, 4.4); }
      // 塔上两位巨像
      base(tx, 8.2, tz + tw - 1.3, 1.72, 1.7); guard(tx, 9.9, tz + tw - 1.35, 10.2, 2, 'gt'); roof(tx, 21.2, tz + tw + 0.1, 1.9, 6.6);
    }); yield; use('stone', 134, D); both((sg) => { void sg;
      // 塔面的细线脚、灯室的花格、尖顶上一圈圈石叶
      for (const s of [-1, 1]) pair(prof([0.2, tz + tw - 0.25], [0.05, tz + tw + 0.1], [-0.12, tz + tw - 0.2]), tx + s * (tw - 0.75) / 2, 1.42, 31, 44.6, 4); for (const s of [1, -1]) sweep(prof([0.5, tz + tw], [0.3, tz + tw + 0.5], [0, tz + tw]), slopeP(tx + s * 3.0, 19.0, tx, 25.6));
      for (const a of [0, 1, -1]) turn(tx, tz, a, () => { const z = tz + 3.3 - 0.75, bar = prof([0.16, z - 0.35], [0, z], [-0.16, z - 0.35]), q = [[tx - 0.18, z - 0.35], [tx, z + 0.1], [tx + 0.18, z - 0.35]]; loft([[64.8, q], [55.6, q]], false, true, [tx, tz]); for (const s of [-1, 1]) pair(bar, tx + s * 0.85, 0.8, 62, 62.4, 3); sweep(bar, circP(tx, 65.9, 0.62, 8)); for (const s of [1, -1]) sweep(prof([0.4, z + 0.75], [0.2, z + 1.2], [0, z + 0.75]), slopeP(tx + s * 2.5, 65.5, tx, 71.4)); for (const f of [0.10, 0.22, 0.34, 0.46, 0.58, 0.70, 0.82]) { const y = 74.2 + 24.8 * f, r = 2.6 * (1 - f); for (const s of [-1, 1]) leaf(tx + s * r * 0.85, y, tz + r * 0.95, s * 0.5, 0.86, 1.15, 0.36, 0.75); } });
    }); yield; use('stone', 134, D); both((sg) => { void sg;
      // 山墙：边上一朵朵往上翘的石叶；圆花窗的花格；两边的小圆
      const sl = hypot(wx + 0.6, top - eave + 0.8), ux = -(wx + 0.6) / sl, uy = (top - eave + 0.8) / sl; for (let i = 1; i < 15; i++) { const t = (i / 15) * sl, x = wx + 0.6 + ux * t, y = eave - 0.8 + uy * t + 2.6; share('crk', () => surf((u, v) => { const a = u * TAU, r = v > 0.98 ? 0.06 : 0.30 + 0.22 * exp(-(((v - 0.70) / 0.22) ** 2)), q = v * 1.05; return [x + uy * q * 0.9 + 0.5 * sin(v * 2.4) + cos(a) * r * 0.8, y + q * 0.95 + sin(a) * r * 0.5, z1 - 0.7 + sin(a) * r]; }, 5, 4)); }
      { const cy = 62.6, z = z1 - 0.75, bar = (d) => prof([d, z - 0.7], roll(0, z - d, d, 0, 1, 2), [-d, z - 0.7]); for (const a of [-75, -45, -15, 15, 45, 75]) { const q = a / 180 * PI; sweep(bar(0.13), circP(cos(q) * 3.45, cy + sin(q) * 3.45, 0.86, 9)); sweep(bar(0.10), circP(cos(q) * 3.45, cy + sin(q) * 3.45, 0.40, 6)); } for (const a of [-60, 0, 60]) { const q = a / 180 * PI; sweep(bar(0.12), circP(cos(q) * 1.62, cy + sin(q) * 1.62, 0.72, 8)); } sweep(bar(0.15), circP(0, cy, 2.5, 14, -0.5, 0.5)); sweep(bar(0.14), circP(0, cy, 0.8, 8, -0.5, 0.5)); star(0, cy, z - 0.3, 0.62, 0.4, 8, null, 1); }
      sweep(prof([0.45, z1 - 0.1], [0.2, z1 + 0.3], [-0.05, z1 - 0.05], [-0.3, z1 - 0.1]), circP(9.6, 55.8, 1.5, 14)); star(9.6, 55.8, z1 - 0.1, 1.08, 0.45, 8);
    }); yield; use('stone', 134, D); both((sg) => { void sg;
      // 门楣：一排尖拱小龛，每个里面一位小守门人
      { const m = 1.98, z = zt + 1.15; for (let i = 0; i < 5; i++) { const x = i * m; for (const s of i ? [1, -1] : [1]) sweep(prof([0.22, z], roll(0.1, z, 0.12, 0.3, 1, 2), [-0.04, z - 0.15], [-0.04, zt]), archP(x, 0.78, 22.9, 25.9, 4, 1, s)); share('lc', () => shaft(x + m / 2, z + 0.05, [[0.24, 26.1], [0.24, 25.9], [0.13, 25.5], [0.12, 23.6], [0.22, 23.3], [0.22, 22.9]], 6)); if (i || sg > 0) guard(x, 22.95, zt + 0.62, 3.65, 0, 'gs'); for (const s of i ? [1, -1] : [1]) sweep(prof([0.16, z], [0.05, z + 0.2], [0, z]), slopeP(x + s * 0.99, 26.5, x, 27.7)); } }
    }); yield; use('stone', 134, D); both((sg) => { void sg;
      // 尖拱里：倒插的巨剑（剑尖朝下、插在水纹里）、从护手展开的一对翅膀、上面几颗星
      const zz = zt + 0.05, B = (y0, y1, w0, w1, t0, t1) => face([0, y0, zz + t0], [w0, y0, zz], [w1, y1, zz], [0, y1, zz + t1], [0.8, 0, 0.6]); use('stone', 142, D); B(29.6, 31.6, 0.1, 0.95, 0.5, 1.7); B(31.6, 40.2, 0.95, 1.12, 1.7, 1.9); face([0, 31.8, zz + 2.02], [0.24, 31.8, zz + 1.75], [0.26, 39.8, zz + 1.95], [0, 39.8, zz + 2.2], [0.4, 0, 1]);
      surf((u, v) => { const a = mix(-0.5, 1.5, u) * PI, x = v * 3.3, r = mix(0.62, 0.34, v) + (v > 0.9 ? 0.14 : 0); return [x, 40.75 + 0.55 * v * v + sin(a) * r, zz + 1.15 + cos(a) * r * 0.95]; }, 8, 7); shaft(0, zz + 1.1, [[0.45, 44.0], [0.38, 43.6], [0.45, 43.2], [0.38, 42.8], [0.45, 42.4], [0.38, 42.0], [0.45, 41.0]], 5, 0, 0.5); shaft(0, zz + 1.1, [[0.06, 45.5], [0.5, 45.2], [0.72, 44.8], [0.5, 44.3], [0.3, 44.0]], 6, 0, 0.5); star(0, 40.75, zz + 1.85, 0.62, 0.35, 8, null, 1);
      use('stone', 136, D); const arm = (t) => [mix(1.0, 7.3, t), 40.2 + 2.0 * sin(t * PI * 0.62) - 3.3 * t * t * t], feather = (px, py, a, L, W, z, h) => { const ca = cos(a), sa = sin(a); surf((u, v) => { const q = u * 2 - 1, w = W * min(1, 0.45 + v * 2.2) * sqrt(max(0, 1 - max(0, (v - 0.72) / 0.28) ** 2)) * q, bend = -0.10 * L * v * v, l = v * L; return [px + ca * l - sa * (w + bend), py + sa * l + ca * (w + bend), z + h * (0.55 + 0.45 * sin(min(1, v * 1.4) * PI * 0.5)) * (1 - 0.8 * q * q) + 0.10 * v]; }, 2, 6, null, [0, 0, 1]); };
      for (const [m, l0, l1, a0, a1, w, dz2, h] of [[10, 9.0, 6.0, -1.50, -0.62, 0.62, 0.02, 0.42], [9, 6.2, 4.3, -1.48, -0.50, 0.56, 0.46, 0.40], [9, 3.6, 2.7, -1.45, -0.36, 0.50, 0.88, 0.38]]) for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, [px, py] = arm(t); feather(px, py - 0.2, mix(a0, a1, t ** 1.15), mix(l0, l1, t), w, zz + dz2, h); }
      surf((u, v) => { const [px, py] = arm(v), a = u * PI, r = mix(0.72, 0.30, v); return [px, py + cos(a) * r, zz + 0.75 + sin(a) * r * 1.35]; }, 6, 9, null, [0, 0.3, 1]); star(2.9, 45.0, zz, 0.5, 0.35, 8); star(5.2, 43.6, zz, 0.38, 0.3, 8);
      use('stone', 118, D); for (let i = 0; i < 3; i++) { const cv = (t) => { const x = t * 9.6, w = x * 1.75 + i * 1.9; return [x, 29.3 + i * 0.75 + 0.30 * sin(w) + 0.10 * sin(2 * w + 0.6)]; }; sweep(prof([0.30, zz], [0.20, zz + 0.62 - i * 0.12], roll(0.02, zz + 0.62 - i * 0.12, 0.18, 0.4, 1.0, 2), [-0.32, zz + 0.1]), curveP(cv, 20), 0); }   // 水纹
      use('stone', 134, D); cornice([[ys + 0.9, z1 - 0.1], [ys + 0.7, z1 + 0.1], [ys + 0.25, z1 + 0.1], [ys, z1 - 0.1]], hw + 7, wx + 0.2);
    });
    // 主线上的一把石剑：立在山墙后面那根细墩前面（把视线往上接）
    use('stone', 146, D); both(() => { const z = 166.85; face([0, 79, z + 0.3], [0.1, 79, z], [0.85, 82, z], [0, 82, z + 0.95], [0.8, 0, 0.6]); face([0, 82, z + 0.95], [0.85, 82, z], [0.95, 98, z], [0, 98, z + 1.05], [0.8, 0, 0.6]); box(0, 2.6, 98, 98.9, z, z + 1.15, 'ftbr'); shaft(0, z + 0.3, [[0.05, 105.2], [0.6, 104.4], [0.3, 103.6], [0.36, 98.9]], 4, 0, 0.5); });
    M.close('PD', i0); }
  yield;
  const S = pack(M.C), n = M.P.length / 3, L = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const [x, y, d] = S[M.L[i * 3]]; L[i * 2] = (x + M.L[i * 3 + 1] * d) / LMW; L[i * 2 + 1] = (y + M.L[i * 3 + 2] * d) / LMH; }
  return { P: new Float32Array(M.P), N: new Float32Array(M.N), U: new Float32Array(M.U), L, K: new Uint8Array(M.K), I: new Uint32Array(M.I), parts: M.parts, charts: M.C.length, D: S[0][2] / M.C[0][2] };
}
// ───────── 远的那份：同样的尺寸、只留大块；拱廊、花格、线脚都在贴图里（lt_far：从正面看过去的朝向和明暗）─────────
export function farKit() {
  const M = mason(), { both, part, use, prof, archP, lineP, slopeP, sweep, plate, face, loft, sq } = M, cornice = (L, x0 = 0, x1 = XW) => sweep(prof(...L), lineP(x0, x1), 0);
  part('B', () => { const R = (hw, z, y) => [y, [[-hw, ZB], [-hw, z], [hw, z], [hw, ZB]]], sp = (y, z, w, h) => loft([[y + h, sq(0, z, 0.05)], [y + h * 0.4, sq(0, z, w)], [y, sq(0, z, w)]], true); use('stone'); loft([R(2.2, 163.4, 213), R(3.2, 165.5, 207), R(2.8, 165.1, 206), R(2.8, 165.1, 149.8), R(3.8, 167.7, 145), R(3.15, 167, 143), R(3.2, 167, 72.2), R(4.2, 169.7, 65.8), R(3.75, 169.1, 64.4), R(3.75, 169.1, 28.4), R(4.95, 171.8, 22), R(4.45, 171.2, 20.3), R(4.45, 171.2, 3.4), R(5.2, 172.4, 2.4), R(5.2, 172.4, -3)]); use('stone', 136); sp(66.8, 168, 1.3, 16); sp(145.4, 166, 1.1, 13.5); sp(207.4, 164.2, 0.9, 12); }); M.deepen('B', DEEP);
  part('L', () => both(() => { const { hw, y0, ys } = NICHE, n = 5, e = 2.4; use('stone'); cornice([[22.9, ZW], [21.2, 164.1], [19.6, 163.4], [3, 163.4], [2.6, 165.1], [-3, 165.1]]); plate([[hw + e, y0 - 0.2], [XW, y0 - 0.2], [XW, 104.6], [0, 104.6], ...arcPts(0, hw, ys, 1, e, n).reverse()], ZW); sweep(prof([e, ZW], [0, 155.4], [0, 154.4]), archP(0, hw, y0, ys, n)); plate([[0, y0], [hw, y0], ...arcPts(0, hw, ys, 1, 0, n)], 154.6); }));
  part('GA', () => both(() => { use('stone'); cornice([[149, ZW], [146.3, 164.4], [145, 164], [141.6, 161.2], [136.4, 160.5], [111.4, 160.5], [111.2, 163.2], [109.4, 162.4], [104.6, ZW]]); }));
  part('GO', () => { both(() => { use('stone'); const { hw, y0, ys } = OUT, z = 162.6, n = 4, e = 2.4, W = 12.7, gy = 137.5, gt = 160.5; cornice([[149, ZW], [146.3, 164.4], [145, 164], [141.6, 161.2], [136.4, 160.5], [111.4, 160.5], [111.2, 163.2], [109.4, 162.4], [104.6, ZW]], W, XW); plate([[0, 107], [W, 107], [W, gy], [0, gt], ...arcPts(0, hw, ys, 1, e, n).reverse(), [hw + e, y0], [0, y0]], z); sweep(prof([e, z], [0, z - 4]), archP(0, hw, y0, ys, n)); use('dark', 30); plate([[0, y0], [hw, y0], ...arcPts(0, hw, ys, 1, 0, n)], z - 4); use('stone'); face([W, 104.6, z], [W, 104.6, 159], [W, gy + 2, 159], [W, gy + 2, z], [1, 0, 0]); sweep(prof([1.4, z - 1.5], [1.2, z + 1.1], [0, z]), slopeP(W + 0.5, gy, 0, gt)); cornice([[y0, z - 3], [y0, 165.6], [y0 - 4, 164.8], [y0 - 13, z]], 0, 7.4); }); });
  part('U', () => both(() => { const { x, hw, y0, ys } = WIN, n = 2, z = ZW, e = 1; use('stone'); plate([[0, 148.6], [XW, 148.6], [XW, 206.4], [0, 206.4]], z, [oval(x, hw, y0, ys, e, n)]); for (const s of [1, -1]) sweep(prof([e, z], [0, z - 2.6]), archP(x, hw, y0, ys, n, 1, s)); use('glass'); plate(oval(x, hw, y0, ys, 0, n), z - 2.6); use('stone'); cornice([[213.8, 156], [209.2, 162.4], [206.4, z]]); }));
  part('T', () => both(() => {
    const X = (z) => z * tan(DA / 2) + 0.05; use('stone'); cornice([[247, 152], [245.2, 158.1], [242.4, 156], [212, 156]], 0, X(157)); { const z = 152, hw = 5.7, y0 = 250, ys = 263.5, n = 3, e = 1.1; plate([[hw + e, 246], [X(z), 246], [X(z), 287.6], [0, 287.6], ...arcPts(0, hw, ys, 1, e, n).reverse()], z); plate([[0, 246], [hw + e, 246], [hw + e, y0], [0, y0]], z); sweep(prof([e, z], [0, z - 2]), archP(0, hw, y0, ys, n)); use('glass'); plate([[0, y0], [hw, y0], ...arcPts(0, hw, ys, 1, 0, n)], z - 2); use('stone'); sweep(prof([1.2, z], [1.1, z + 1.3], [0, z]), slopeP(8.6, 266, 0, 284)); }
    cornice([[307.6, 146], [307.6, 154.4], [305, 155.4], [302, 153.6], [290.6, 153.6], [289.8, 155.5], [286.4, 152]], 0, X(155)); plate([[0, 306], [X(146), 306], [X(146), TOP], [0, TOP]], 146); loft([[319, sq(7, 153.8, 0.05)], [312, sq(7, 153.8, 0.7)], [307.6, sq(7, 153.8, 0.7)]], true);
  }));
  part('BT', () => { const U = (hw, z, zb, y) => [y, [[-hw, zb], [-hw, z], [hw, z], [hw, zb]]], sp = (y, x, z, w, h, t) => loft([[y + h + t, sq(x, z, 0.05)], [y + h, sq(x, z, w)], [y, sq(x, z, w * 0.9)]], true); use('stone', 132); loft([U(1.4, 162.6, 155, 246.6), U(2.6, 165, 155, 243.6), U(2.2, 164.5, 155, 242), U(2.2, 164.5, 155, 213)], false, true, [0, 150]); sp(246, 0, 161, 2.15, 14, 30); for (const s of [-1, 1]) { sp(244, s * 2.25, 163.9, 0.7, 8, 13); face([s * 0.8, 251, 160], [s * 0.8, 262, 151], [s * 0.8, 268, 151], [s * 0.8, 256.6, 160], [s, 0, 0]); } face([-0.8, 256.6, 160], [0.8, 256.6, 160], [0.8, 268, 151], [-0.8, 268, 151], [0, 1, 0.8], B0); loft([U(2.3, 158.2, 150, 308), U(2.3, 158.2, 150, 288.6), U(1.9, 156.4, 150, 285), U(1.9, 156.4, 150, 246)], false, true, [0, 140]); sp(307.6, 0, 155.9, 1.7, 8, 22); loft([U(0.8, 148.8, 144, TOP), U(1.7, 151.6, 144, 306)], false, true, [0, 130]); });
  part('PO', () => {
    const { hw, ys, k, z0, z1, zt, tx, tz, tw, eave, top } = PO, wx = tx - tw, n = 7, e = 7; both(() => { use('stone'); plate([[hw + e, -3], [wx, -3], [wx, eave], [0, top], ...arcPts(0, hw, ys, k, e, n).reverse()], z1); sweep(prof([e + 1.2, z1], [e + 0.5, z1 + 0.4], [e, z1], [e * 0.66, z1 - 1.9], [e * 0.33, z0 + 1.2], [0, z0], [0, zt]), archP(0, hw, -3, ys, n, k)); const dr = disc(0, 14.65, 5.23, 4, 0.5, 0); plate([[5.23, -3], [hw, -3], [hw, 22.6], [0, 22.6], ...dr], z0); plate([[0, 22.6], [hw, 22.6], [hw, ys], ...arcPts(0, hw, ys, k, 0, n)], zt + 0.5); use('dark', 20); plate([[0, 3], [5.23, 3], ...dr.slice().reverse()], z0 - 1.5); use('glass'); plate(disc(0, 62.6, 4.4, 6, 0.5, -0.5), z1 + 0.05); use('stone'); sweep(prof([1.9, z1 - 1.8], [1.6, z1 + 0.4], [0, z1]), slopeP(wx + 0.6, eave - 0.8, 0, top)); face([wx + 0.6, eave + 2.4, z1 - 1.8], [wx + 0.6, eave + 2.4, 158], [0, top + 3.2, 158], [0, top + 3.2, z1 - 1.8], [0.8, 0.6, 0], B0);
      const b = (y, r) => [y, sq(tx, tz, r)]; loft([b(99, 0.06), b(74.2, 2.6), b(73.2, 3.7), b(71.6, 3.8), b(70, 3.3), b(54, 3.3), b(52.4, 4.6), b(50.2, 4), b(29, 4), b(27.6, 4.6), b(26, 4.2), b(6.6, 4.2), b(5.4, 4.75), b(-3, 4.75)], true); for (const [px, pz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) loft([[84, sq(tx + px * 3.35, tz + pz * 3.35, 0.05)], [77, sq(tx + px * 3.35, tz + pz * 3.35, 0.7)], [71.6, sq(tx + px * 3.35, tz + pz * 3.35, 0.6)]], true); use('glass'); plate(oval(tx, 1.6, 55.6, 64.6, 0, 2), tz + 3.36); use('stone'); });
    use('stone', 134); { const R = (h, z, y) => [y, [[-h, ZB], [-h, z], [h, z], [h, ZB]]]; loft([R(1.0, 162.2, 211), R(1.0, 162.2, 176), R(1.9, 164.4, 172), R(1.6, 164.0, 171), R(1.6, 164.0, 151), R(2.5, 166.6, 146.4), R(2.2, 166.2, 145), R(2.2, 166.2, 112), R(2.8, 167.4, 109.5), R(2.4, 166.8, 107), R(2.4, 166.8, 72)], false, true, [0, 150]); for (const [y, z, w, h] of [[211, 160.8, 0.9, 13], [172.4, 163.2, 0.8, 11], [146.8, 165.2, 1.0, 13], [109.8, 166.6, 0.9, 11], [top + 1.5, z1 - 0.9, 0.9, 9.5]]) loft([[y + h, sq(0, z, 0.05)], [y + h * 0.4, sq(0, z, w)], [y, sq(0, z, w)]], true); }
  });
  return { P: new Float32Array(M.P), N: new Float32Array(M.N), U: new Float32Array(M.U), L: new Float32Array(M.P.length / 3 * 2), K: new Uint8Array(M.K), I: new Uint32Array(M.I), parts: M.parts, charts: M.C.length, D: 1 };
}

// ───────── 绕着塔摆 ─────────
//   一间的座标 (x, y, z) → 世界：离塔中心 z 米、往旁边 -x 米（这样正反面才不会反过来）
//   正面 ±FRONT 间才摆细雕花（X 结尾那几份）：塔这么粗，从大道上看得清楚的只到旁边第 4 间
const FRONT = 4;
export const bayParts = (k, only = '') => { if (only === 'door') return k === 0 ? [[0, 'PD']] : []; if (only === 'top') return [[k + 0.5, 'BTT'], [k, 'TT']]; const out = k === 2 || k === 22, fr = (q) => abs(((q + 12) % 24) - 12) <= FRONT; return [[k + 0.5, 'BT'], [k + 0.5, 'B'], [k, 'T'], [k, 'L'], [k, out ? 'GO' : 'GA'], [k, 'U'], ...(k === 0 ? [[k, 'PO']] : []), ...(fr(k + 0.5) ? [[k + 0.5, 'BF'], [k + 0.5, 'BX']] : [[k + 0.5, 'BR']]), ...(fr(k) ? [[k, 'LF'], [k, 'LX'], [k, 'UX'], [k, 'TX'], ...(out ? [] : [[k, 'GX']])] : [[k, 'LR']])]; };
// 把第 list 几间收成一个网格的资料；ORDER 由外往里排：前面的石头先画，后面被挡住的就不用算
export function ringData(kit, list, only = '') {   // only＝'door' 只要大门的雕像、花纹；'top' 只要最上面化进天光的那一截
  const jobs = []; for (const k of list) for (const [f, p] of bayParts(((k % 24) + 24) % 24, only)) if (kit.parts[p]) jobs.push([f, p, k]); const ord = { PD: 0, PO: 0, BTT: 0, TT: 1, BT: 1, B: 1, BX: 1, BF: 1, BR: 1, T: 3, TX: 4, GO: 2, GA: 3, GX: 2, U: 4, UX: 4, L: 5, LX: 5, LF: 5, LR: 5 }; jobs.sort((a, b) => ord[a[1]] - ord[b[1]]);
  let nv = 0, ni = 0; const R = {}; for (const [, p] of jobs) { if (!R[p]) { const [a, b] = kit.parts[p]; let lo = 1e9, hi = 0; for (let i = a; i < b; i++) { lo = min(lo, kit.I[i]); hi = max(hi, kit.I[i]); } R[p] = [a, b, lo, hi - lo + 1]; } nv += R[p][3]; ni += R[p][1] - R[p][0]; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), L = new Uint16Array(nv * 2), K = new Uint8Array(nv * 4), I = new Uint32Array(ni); let v = 0, q = 0;
  const step = ([f, p, k]) => {
    const [a, b, lo, n] = R[p], th = AX.a + f * DA, c = cos(th), s = sin(th), rnd = floor(((Math.imul(floor(f * 2) + 77, 0x9E3779B1) >>> 8) & 255)), wet = p === 'GO' ? 255 : p[0] === 'L' && (abs(((f + 12) % 24) - 12) === 2) ? 200 : 0;
    for (let i = 0; i < n; i++) { const j = lo + i, w = v + i, x = kit.P[j * 3], z = kit.P[j * 3 + 2], nx = kit.N[j * 3], nz = kit.N[j * 3 + 2]; P[w * 3] = c * z + s * x; P[w * 3 + 1] = kit.P[j * 3 + 1] + G; P[w * 3 + 2] = s * z - c * x; const l = 127 / (hypot(nx, kit.N[j * 3 + 1], nz) || 1); N[w * 4] = round((c * nz + s * nx) * l); N[w * 4 + 1] = round(kit.N[j * 3 + 1] * l); N[w * 4 + 2] = round((s * nz - c * nx) * l); U[w * 2] = kit.U[j * 2] + 7.31 * (rnd % 29); U[w * 2 + 1] = kit.U[j * 2 + 1]; L[w * 2] = round(kit.L[j * 2] * 65535); L[w * 2 + 1] = round(kit.L[j * 2 + 1] * 65535); K[w * 4] = kit.K[j * 2]; K[w * 4 + 1] = kit.K[j * 2 + 1]; K[w * 4 + 2] = rnd; K[w * 4 + 3] = wet; }
    for (let i = a; i < b; i++) I[q++] = kit.I[i] - lo + v; v += n; void k;
  };
  return { jobs, step, P, N, U, L, K, I };
}

// 近的那份从头算到尾，一小段一小段停一下：只有数字，不碰材质、贴图、网页 → 另外一条线（geow.js）也能跑
//   回 { ring: 六段塔身, top: 化进天光的那一截, door: 大门的雕像 }，每份都是 { P, N, U, L, K, I }
export function* towerNear() {
  const k = yield* kitSteps(), all = Array.from({ length: TW.bays }, (_, i) => i), out = { ring: [] };
  const go = function* (list, only) { const { jobs, step, P, N, U, L, K, I } = ringData(k, list, only); yield; for (const j of jobs) { step(j); yield; } return { P, N, U, L, K, I }; };
  for (let i = 0; i < 6; i++) out.ring.push(yield* go([0, 1, 2, 3].map((j) => i * 4 + j - 2)));
  out.top = yield* go(all, 'top'); out.door = yield* go([0], 'door'); return out;
}

// ───────── 石头的材质 ─────────
//   far＝远的那份：朝向和明暗查 lt_far；近的那份：石墙贴图 lt_a / lt_n、明暗 lt_ao、贴近时再加一层石头的颗粒（TK 的 face）
const V3 = (a) => `vec3(${a.map((q) => (+q).toFixed(5)).join(', ')})`, F = (q) => { const s = String(+(+q).toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };
const GL_HEAD = /* glsl */`
varying vec3 vTkP; varying vec2 vWU, vLm; varying vec4 vK; uniform vec2 uPC; uniform sampler2D tSunK; uniform vec4 uTm; uniform float uGlow; uniform vec3 uFire; uniform sampler2D tNz;
float ltSunK = 1.0, ltA = 1.0, ltGr = 0.0, ltRg = 0.92, ltMt = 0.0, ltHy = 0.0, ltAn = 0.0, ltLit = 0.0; vec2 ltDx, ltDy, ltB = vec2(0.0), ltAx, ltAy; vec3 ltE = vec3(0.0);
float pHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }   // 不用 sin 的乱数：每一点要算二十几次，这样快很多
// 彩色玻璃（夜里、黄昏里面透出来的光）：p＝第几片、fam＝同一块菱形图案的颜色、f＝在这扇窗里多高（0～1）、w＝这扇窗自己多亮、far＝远到分不出一片片几成
vec3 ltPane(float p, float fam, float f, float w, float far, float dusk, float nz) {
  float s = fract(fam * 0.8 + p * 0.35); vec3 c = s < 0.42 ? vec3(0.16, 0.30, 0.95) : s < 0.66 ? vec3(0.16, 0.62, 0.72) : s < 0.88 ? vec3(1.0, 0.60, 0.22) : vec3(0.92, 0.18, 0.14); c = mix(c * (0.55 + 0.75 * p), mix(vec3(0.38, 0.35, 0.44), c, 0.45), far);
  float fire = clamp(1.0 - smoothstep(0.05, 0.62, f + (nz - 0.5) * 0.5) + dusk * 0.7, 0.0, 1.0); return c * mix(vec3(0.50, 0.72, 1.15), vec3(1.65, 0.88, 0.40), fire) * w * mix(1.25, 0.34, smoothstep(0.0, 1.0, f));
}
float pNz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 ltBump(vec3 eye, vec3 N, vec2 s0, vec2 s1, vec2 b) { vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N); }
`;
function towerMaterial(ctx, U, far) {
  const { TK, lo } = ctx, m = new THREE.MeshStandardMaterial({ color: '#CDBFA7', roughness: 0.92, metalness: 0 }); m.name = far ? '迷宮塔（遠）' : '迷宮塔（近）';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, far ? {} : TK.uni('face'));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU, aL; attribute vec4 aK; varying vec3 vTkP; varying vec2 vWU, vLm; varying vec4 vK;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWU = aU; vLm = aL; vK = aK * 255.0;');
    const TL = F(TILE), rows = ROWS.slice(1, 7).map((q) => `step(${F(q)}, fy)`).join(' + ');
    const place = /* glsl */`
  vec3 q0 = vTkP - vec3(uPC.x, ${F(G)}, uPC.y); float k = vK.x, hy = q0.y; vec2 ax = vec2(dot(q0.xz, vec2(${F(AX.ca)}, ${F(AX.sa)})), dot(q0.xz, vec2(${F(-AX.sa)}, ${F(AX.ca)}))); ltAn = atan(ax.y, ax.x); ltHy = hy;
  vec2 g = vec2(dFdx(ltAn), dFdy(ltAn)); if (abs(g.x) + abs(g.y) > 1.0) g = vec2(0.0); ltAx = vec2(g.x, dFdx(hy)); ltAy = vec2(g.y, dFdy(hy)); float bay = ltAn / ${F(DA)}, bx = (fract(bay + 0.5) - 0.5) * 41.9;   // 一圈的角度（从大门算；接缝在塔背后）、在这一间里往旁边几米
  vec2 pw = vec2(ltAn * 160.0 + length(q0.xz) * 0.8, hy); vec4 na = texture2D(tNz, pw * vec2(0.85, 0.05) / 64.0), nb = texture2D(tNz, pw * 0.7 / 64.0); float n1 = texture2D(tNz, pw * vec2(0.10, 0.065) / 64.0 + 0.37).r, n2 = na.g, n3 = nb.r;   // 一次取四种噪音`;
    // 一块一块的石头：每一层往旁边错开一段；编号 → 深浅、冷暖
    const near = /* glsl */`
  ltDx = dFdx(vWU); ltDy = dFdy(vWU); float px = max(length(ltDx), length(ltDy)); bool rough = k > 30.0 && k < 90.0, carve = k > 10.0 && k < 30.0; vec3 lm = texture2D(tAo, vLm).rgb; ltA = pow(lm.r, 2.7); ltGr = lm.g * lm.g * 0.6; vec3 al = vec3(1.0); float id = 0.5, h1 = 0.0;
  if (k < 10.0) {
    float ty = vWU.y / ${TL}, fy = fract(ty) * ${TL}, row = floor(ty) * 7.0 + ${rows}; h1 = pHash(vec2(row, 3.7)); vec2 q = vec2(vWU.x / ${TL} + h1, ty), dx = ltDx / ${TL}, dy = ltDy / ${TL};
    al = textureGrad(tStA, q, dx, dy).rgb * 2.0; vec3 n = textureGrad(tStN, q, dx, dy).rgb; ltB = (n.xy * 2.0 - 1.0) * 1.25; id = n.z;
    float s1 = sin(6.2832 * (id * 2.0 + h1 * 5.0)), s2 = sin(6.2832 * (id * 3.0 + h1 * 9.0)), f = 1.0 - smoothstep(0.35, 1.1, px); al *= 1.0 + f * (0.075 * s1 + 0.06 * s1 * s1 * s1); al *= mix(vec3(1.0), s2 > 0.0 ? vec3(1.035, 1.0, 0.94) : vec3(0.965, 0.995, 1.03), abs(s2) * f * 0.8);
  }
  ${lo ? 'if (rough || carve) {' : 'if (rough || carve || px < 0.03) {'}   // 粗石块的石面；贴近看时一般的石头也加一层颗粒
    float T = rough ? 4.6 : 1.9, w = rough ? 1.0 : carve ? 0.7 * (1.0 - smoothstep(0.02, 0.10, px)) : 0.5 * (1.0 - smoothstep(0.008, 0.03, px)); vec2 q = vWU / T; vec3 d = textureGrad(u_faceD, q, ltDx / T, ltDy / T).rgb, n = textureGrad(u_faceN, q, ltDx / T, ltDy / T).rgb; al *= mix(vec3(1.0), vec3(dot(d, vec3(0.3, 0.6, 0.1)) / 0.2958), w * 0.8); ltB += (n.xy * 2.0 - 1.0) * w * (rough ? 1.5 : 0.8);
  }`;
    const distant = /* glsl */`
  float ty = mod(floor(bay + 0.5) + 24.0, 24.0), tp = ty < 0.5 ? 2.0 : ty < 2.5 && ty > 1.5 ? 1.0 : ty > 21.5 && ty < 22.5 ? 1.0 : 0.0; vec2 du = ltAx * vec2(${F(1 / DA / 3)}, ${F(-1 / TOP)}), dv = ltAy * vec2(${F(1 / DA / 3)}, ${F(-1 / TOP)}); vec3 al = vec3(1.0), fa = mix(vec3(0.5, 0.5, 0.85), textureGrad(tFar, vec2((tp + fract(bay + 0.5)) / 3.0, 1.0 - hy / ${F(TOP)}), du, dv).rgb, uTm.w); ltA = fa.b * fa.b; ltB = fa.xy * 2.0 - 1.0; ltGr = 0.12;
  { vec2 c = vec2(pw.x / 3.1 + 0.5 * mod(floor(hy / 1.5), 2.0), hy / 1.5); float px = length(ltAx) + length(ltAy); al *= 1.0 + (pHash(floor(c)) - 0.5) * 0.22 * (1.0 - smoothstep(0.5, 1.4, px)); }`;
    // 风雨：檐下的水痕、潮气、青苔、两道大瀑布旁边湿亮的石头
    const weather = /* glsl */`
  vec3 Nw = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); float drip = ${far ? 'smoothstep(0.75, 0.3, ltA) * 0.5' : 'lm.b'}, wet = vK.w / 255.0 * (1.0 - smoothstep(6.5, 12.5, abs(bx) + (n3 - 0.5) * 5.0)) * (1.0 - smoothstep(134.0, 146.0, hy)), up = smoothstep(0.35, 0.8, Nw.y), low = 1.0 - smoothstep(0.0, 15.0, hy + (n1 - 0.5) * 9.0);
  al *= 0.87 + 0.26 * n1; al *= mix(vec3(1.0), vec3(1.02, 1.0, 0.965), n3);
  float run = smoothstep(0.46, 0.80, n2 * 0.75 + drip * 0.34) * (0.25 + 0.75 * drip) * (1.0 - up); al *= mix(vec3(1.0), vec3(0.50, 0.505, 0.50), run * 0.75);   // 从檐往下流的黑水痕
  al *= mix(vec3(1.0), vec3(1.15, 1.14, 1.10), smoothstep(0.70, 0.9, na.b) * drip * 0.7);   // 几道石灰白
  al *= 1.0 - 0.30 * low * (0.5 + n3) - 0.40 * wet; al *= mix(vec3(1.0), vec3(0.66, 0.655, 0.63), smoothstep(0.62, 0.10, ltA));   // 角落积的灰
  float n4 = ${lo || far ? 'n3' : 'nb.a'}, moss = smoothstep(0.52, 0.74, n3 * 0.42 + n4 * 0.30 + 0.34 * up + 0.42 * low * (0.4 + 0.6 * n2) + 0.30 * wet * smoothstep(0.1, 0.6, wet) * (1.0 - 0.7 * wet) + 0.10 * smoothstep(0.6, 0.2, ltA) - 0.05) * (1.0 - smoothstep(150.0, 230.0, hy) * 0.8);
  ltRg = mix(0.93, ${far ? '0.80' : 'mix(0.52, 0.86, max(up, smoothstep(0.05, 0.35, length(ltDx) + length(ltDy))))'}, wet * 0.85) + 0.05 * moss;   // 湿的石头亮一点就好；朝上的石檐、远处的不能像镜子（会整条反射太阳）
  diffuseColor.rgb *= al * mix(1.0, vK.y / 128.0, 0.55); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.075, 0.095, 0.030), vec3(0.150, 0.165, 0.055), n4), moss * 0.80);
  if (k > 210.0) { float t = vK.y / 255.0; diffuseColor.rgb *= t * t; ltA *= t; ltRg = 0.95; if (vK.w > 200.0 && hy > 110.0) ltE = vec3(0.012, 0.036, 0.066) * (uTm.x + 0.55 * uTm.y + 0.40 * uTm.z) * (0.6 + 0.8 * n3) * smoothstep(141.0, 124.0, hy); }   // 洞里；出水口里面有一点点水映出来的暗蓝光
  else if (k > 150.0) {   // 玻璃：铅条格子；夜里和黄昏透出冷冷的光，像大殿里的石灯
    vec2 c = vec2(vWU.x + vWU.y, vWU.x - vWU.y) / 0.62, e = abs(fract(c) - 0.5), fw = fwidth(c); float ld = 1.0 - min(smoothstep(0.03, 0.03 + max(fw.x, 0.02) * 1.5, 0.5 - e.x), smoothstep(0.03, 0.03 + max(fw.y, 0.02) * 1.5, 0.5 - e.y)); ld = mix(ld, 0.25, smoothstep(0.10, 0.45, max(fw.x, fw.y))); float pc = pHash(floor(c)), gl = mix(0.55, 1.0, pc);
    diffuseColor.rgb = mix(vec3(0.030, 0.045, 0.065) * (0.6 + pc), vec3(0.02), ld); ltRg = mix(0.22, 0.8, ld); ltB = vec2(pc - 0.5, fract(pc * 7.0) - 0.5) * 0.10; {   // 每扇窗自己的亮度（乱数）、下面亮上面暗：底下是火光、上面是月光
      float door = step(abs(ltAn), 0.16) * step(hy, 72.0), fa = smoothstep(0.10, 0.45, max(fw.x, fw.y)), fm = pHash(floor(c / 5.0) + 7.0), ti = hy > 230.0 ? 3.0 : hy > 140.0 ? 2.0 : 1.0; vec2 y0 = ti > 2.5 ? vec2(250.0, 23.0) : ti > 1.5 ? vec2(152.5, 39.0) : door > 0.5 ? vec2(55.6, 12.0) : hy > 72.0 ? vec2(74.0, 40.0) : vec2(30.0, 38.0);
      float wi = pHash(vec2(floor(bay + 0.5) * 2.0 + step(0.0, bx) * (ti > 2.5 ? 0.0 : 1.0) + 5.0, ti * 7.0)); ltE = ltPane(gl * 2.2222 - 1.2222, fm, clamp((hy - y0.x) / y0.y, 0.0, 1.0), door > 0.5 ? 0.9 : mix(0.35, 1.0, wi), fa, uTm.y, n3) * (1.0 - ld) * uGlow * (door > 0.5 ? 0.62 : 0.78) * (1.0 + 0.35 * uTm.y); }
  } else if (k > 90.0) { diffuseColor.rgb = vec3(0.035, 0.032, 0.030) * (0.7 + 0.6 * n3); ltRg = 0.55; ltMt = 0.6; }`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GL_HEAD + `const vec3 FIREA = ${V3([at(BRAZIER.s, BRAZIER.t)[0], G + STAGE + 4.4, at(BRAZIER.s, BRAZIER.t)[1]])}, FIREB = ${V3([at(BRAZIER.s, -BRAZIER.t)[0], G + STAGE + 4.4, at(BRAZIER.s, -BRAZIER.t)[1]])};\n` + (far ? 'uniform sampler2D tFar;' : 'uniform sampler2D tStA, tStN, tAo; uniform sampler2D u_faceD, u_faceN;'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n{' + place + (far ? distant : near) + weather + '\n}')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = ltRg;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = ltMt;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (far ? /* glsl */`{ vec3 rd = vec3(normalize(vTkP.xz - uPC), 0.0).xzy, tg = vec3(-rd.z, 0.0, rd.x); vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float w = smoothstep(0.45, 0.85, dot(Nw, rd)) * uTm.w; vec3 b = normalize(tg * ltB.x + vec3(0.0, ltB.y, 0.0) + rd * sqrt(max(0.05, 1.0 - dot(ltB, ltB)))); normal = normalize(mix(normal, (viewMatrix * vec4(b, 0.0)).xyz, w)); }` : 'normal = ltBump(-vViewPosition, normal, ltDx, ltDy, ltB);'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ltE;')
      .replace('#include <lights_fragment_begin>', /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{ vec3 sc = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w; vec2 e = abs(sc.xy - 0.5); float o = max(smoothstep(0.44, 0.49, max(e.x, e.y)), step(1.0, sc.z)); if (o > 0.0) { vec3 s = textureGrad(tSunK, vec2(ltAn / 6.2831853, 1.0 - ltHy / ${F(TOP)}), ltAx * vec2(0.15915494, ${F(-1 / TOP)}), ltAy * vec2(0.15915494, ${F(-1 / TOP)})).rgb; ltSunK = mix(1.0, dot(s, uTm.xyz), o * uTm.w); } }   // 影子图盖不到的地方：拿事先算好的太阳影子
#endif
` + THREE.ShaderChunk.lights_fragment_begin.split('( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]').join('( dot( geometryNormal, directLight.direction ) <= 0.0 ) ? 0.0 : ( directLight.visible && receiveShadow ) ? ltSunK * getShadow( directionalShadowMap[ i ]'))   // 背着太阳的面不用查影子
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'vec3 iblRadiance = iblIrradiance * RECIPROCAL_PI; if (ltRg < 0.7) iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );'))   // 干的石头很粗糙，反光跟漫射差不多，省一次查环境图；玻璃和湿的地方照旧
      .replace('#include <fog_fragment>', /* glsl */`#include <fog_fragment>
#ifdef USE_FOG
  { float h = smoothstep(110.0, 350.0, ltHy) * mix(0.35, 1.0, smoothstep(150.0, 650.0, length(vViewPosition))); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(dot(gl_FragColor.rgb, vec3(0.333))) * vec3(0.92, 1.0, 1.12), 0.35), h * ${far ? '0.55' : '0.42'}); }   // 越往上越融进天光：先变成空气的颜色、再透明（不然顶上像一根根断掉的柱子）
#endif
  { float n = uTm.z * smoothstep(196.0, 334.0, ltHy); gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.24, 0.26, 0.34) + ltE * 0.55, n); }   // 晚上塔顶没有云：石头越往上越暗，沉进夜空里，窗里的灯照样亮
`)
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
{ float a = clamp(ltA * 1.12, 0.0, 1.0); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a * a; reflectedLight.directDiffuse *= mix(0.75, 1.0, smoothstep(0.05, 0.4, a));
#if NUM_DIR_LIGHTS > 0
  float sy = max(0.0, dot(directionalLights[ 0 ].direction, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * directionalLights[ 0 ].color * vec3(0.30, 0.27, 0.19) * (sy * ltGr * 1.6);   // 晒亮的地面把光弹上来
#endif
  if (uFire.r > 0.0 && abs(ltAn) < 0.2 && ltHy < 90.0) { vec3 Nf = normalize((vec4(normal, 0.0) * viewMatrix).xyz); for (int i = 0; i < 2; i++) { vec3 p = (i == 0 ? FIREA : FIREB) - vTkP; float d2 = dot(p, p); reflectedLight.directDiffuse += diffuseColor.rgb * uFire * (max(0.0, dot(Nf, p * inversesqrt(d2)) * 0.8 + 0.2) / (1.0 + d2 * 0.011)) * a; } }   // 门口两盏火盆的暖光从下往上照进门廊
}`);
  };
  m.shadowSide = THREE.DoubleSide; m.customProgramCacheKey = () => 'labtower-8' + (far ? 'f' : 'n') + (lo ? 'l' : ''); return m;
}

// 塔里面的顶盖：一整面石头花格的玫瑰花窗，中间一颗金色八角星。塔身到天花板是化掉的，从高空往下看（大地图）会看进空空的塔里 → 用它盖住。第一次飞到那么高才做
function towerCap({ scene, P }) {
  const paint = (n, hi) => {   // hi＝画高低和粗细的那张：石框白（凸、粗糙）、玻璃黑（凹、光滑）
  const c = document.createElement('canvas'), h = n / 2, stone = hi ? '#F0F0F0' : '#D9CDB4'; c.width = c.height = n; const g = c.getContext('2d'), ring = (r, w, q) => { g.beginPath(); g.arc(h, h, r * h, 0, TAU); g.lineWidth = w * h; g.strokeStyle = q; g.stroke(); }, dot = (r, a, w, q, line = 0) => { g.beginPath(); g.arc(h + cos(a) * r * h, h + sin(a) * r * h, w * h, 0, TAU); g.fillStyle = q; g.fill(); if (line) { g.lineWidth = line * h; g.strokeStyle = stone; g.stroke(); } };
  const glass = (k) => (hi ? '#383838' : ['#1E3F6E', '#27568C', '#1A4C6B', '#3A3F7E'][k & 3]); g.fillStyle = hi ? '#C8C8C8' : '#A99C84'; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 24; k++) dot(0.875, (k + 0.5) / 24 * TAU, 0.082, glass(k), 0.016);
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.save(); g.translate(h, h); g.rotate(a); g.beginPath(); g.moveTo(0.36 * h, 0); g.bezierCurveTo(0.46 * h, -0.13 * h, 0.66 * h, -0.17 * h, 0.75 * h, 0); g.bezierCurveTo(0.66 * h, 0.17 * h, 0.46 * h, 0.13 * h, 0.36 * h, 0); g.fillStyle = glass(k + 1); g.fill(); g.lineWidth = 0.018 * h; g.strokeStyle = stone; g.stroke(); g.beginPath(); g.moveTo(0.39 * h, 0); g.lineTo(0.73 * h, 0); g.lineWidth = 0.010 * h; g.stroke(); g.restore(); dot(0.70, a + TAU / 24, 0.045, glass(k + 2), 0.012); }
  ring(0.985, 0.03, stone); ring(0.775, 0.022, stone); ring(0.345, 0.03, stone); dot(0, 0, 0.325, hi ? '#383838' : '#16305A');
  for (const [m, r0, o] of [[8, 0.135, 0], [8, 0.10, TAU / 16]]) { g.beginPath(); for (let i = 0; i < m * 2; i++) { const a = i / m / 2 * TAU + o, r = (i & 1 ? r0 : o ? 0.21 : 0.30) * h; g[i ? 'lineTo' : 'moveTo'](h + cos(a) * r, h + sin(a) * r); } g.closePath(); g.fillStyle = hi ? '#A0A0A0' : o ? '#9C7A3C' : '#E2B65A'; g.globalCompositeOperation = o ? 'destination-over' : 'source-over'; if (!o) g.fill(); g.globalCompositeOperation = 'source-over'; } dot(0, 0, 0.05, hi ? '#808080' : '#F6E2A8', 0.01);
  const t = new THREE.CanvasTexture(c); if (!hi) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const G2 = new THREE.CylinderGeometry(0.4, 148.5, 16, 96, 1, true), q = G2.attributes; for (let i = 0; i < q.position.count; i++) q.uv.setXY(i, 0.5 + q.position.getX(i) / 297, 0.5 + q.position.getZ(i) / 297);
  const hi = paint(1024, true), m = new THREE.Mesh(G2, new THREE.MeshStandardMaterial({ map: paint(2048, false), bumpMap: hi, bumpScale: 6, roughnessMap: hi, roughness: 0.95 })); m.name = 'lab-tower-cap'; m.position.set(P.x, 362, P.z); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; m.raycast = () => {}; scene.add(m); return m;
}

// ───────── 立起来 ─────────
export function buildLabTower(ctx) {
  const { scene, NIGHT, P, v, ceil, nightLit, airTop, renderer, lo, half } = ctx, solids = [], BASE = new URL('./textures/', import.meta.url).href, L = new THREE.TextureLoader();
  const noise = (() => { const n = 256, c = 64, D = new Uint8Array(n * n * 4), R = dice(77), q = [1, 1, 1, 3].map((m) => Array.from({ length: c * c }, () => R())); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) { const f = k === 3 ? 2 : 1, u = (x * c * f) / n, v = (y * c * f) / n, i = floor(u), j = floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), g = (p, r) => q[k][((r % c) * c) + (p % c)]; D[(y * n + x) * 4 + k] = 255 * mix(mix(g(i, j), g(i + 1, j), s), mix(g(i, j + 1), g(i + 1, j + 1), s), t); } const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();   // 接得起来的噪音小图
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const U = { uPC: { value: new THREE.Vector2(P.x, P.z) }, uTm: { value: new THREE.Vector4(1, 0, 0, 0) }, uGlow: { value: 0 }, uFire: { value: new THREE.Color(0, 0, 0) }, tSunK: { value: white }, tNz: { value: noise }, tFar: { value: white }, tAo: { value: white }, tStA: { value: white }, tStN: { value: white } };   // uTm：白天、黄昏、夜晚各占几成（切换时慢慢过去）、第四格＝远的贴图载好了没
  const tex = (f, srgb, wrap, an) => new Promise((ok, no) => { const t = L.load(BASE + f, () => ok(t), undefined, () => no(new Error(f))); t.flipY = false; }).then((t) => {   /* flipY 一定要马上设：later.js 载图时就把上下翻好了，载完才改就来不及（明暗整张贴反） */ t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = wrap === 2 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = an; if (half && t.image.width > 1024) { const c = document.createElement('canvas'); c.width = t.image.width / 2; c.height = t.image.height / 2; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; } t.needsUpdate = true; return t; });
  const mesh = (R, mat, name) => { const g = new THREE.BufferGeometry(), A = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm)); A('position', R.P, 3, false); A('normal', R.N, 4, true); A('aU', R.U, 2, false); A('aL', R.L, 2, true); A('aK', R.K, 4, true); g.setIndex(new THREE.BufferAttribute(R.I, 1)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, mat); o.name = name; o.position.set(P.x, 0, P.z); o.updateMatrixWorld(true); o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = true; return o; };
  const lit = (far, top = true) => { const m = airTop(nightLit(towerMaterial(ctx, U, far)), ceil); m.transparent = top; return m; }, all = Array.from({ length: TW.bays }, (_, i) => i);
  const R0 = ringData(farKit(), all); for (const j of R0.jobs) R0.step(j); const far = mesh(R0, lit(true), 'lab-tower-far'); scene.add(far);
  Promise.all([tex('lt_far.jpg', false, 0, 4), tex('lt_sun.webp', false, 1, 4)]).then(([a, b]) => { U.tFar.value = a; U.tSunK.value = b; U.uTm.value.w = 1; }).catch((e) => console.warn('迷宮塔遠的貼圖沒載到：' + e.message));

  const hide = (o, a) => { if (ctx.cut) return o;   /* 切得了小格的：leaf.js 一格一格挑，躲在塔后面的那几格不画 */ const n = o.geometry.index.count, p = o.geometry.attributes.position.array; let K = 0.7; for (let i = 0; i < p.length; i += 3) { const v = atan2(p[i + 2], p[i]) - a, k = abs(v - TAU * round(v / TAU)) + acos(min(1, 143 / max(1, hypot(p[i], p[i + 2])))); if (k > K) K = k; }   /* K＝这一段最外面的石柱要绕到多后面才真的看不到 */ o.onBeforeRender = (r, sc, cam) => { const e = cam.matrixWorld.elements, x = e[12] - P.x, z = e[14] - P.z, d = hypot(x, z); let t = atan2(z, x) - a; t = abs(t - TAU * round(t / TAU)); o.geometry.setDrawRange(0, t < acos(min(1, 143 / max(143, d))) + K + 0.01 ? n : 0); }; o.onBeforeShadow = () => { o.geometry.setDrawRange(0, Infinity); }; return o; };   // 整段都背对镜头就一个三角形也不画；画影子时照旧全部画（a＝这一段正中间朝哪）
  // 近的那份：镜头第一次走到 900 米内才砌；每次最多忙 6 毫秒就让一格
  let near = null, fine = null, on = false, fon = false; const [gx, gz] = at(180, 0), show = (q) => { if (q !== on) { on = q; for (const m of near.children) if (m !== fine) LF.show(m, q); LF.show(far, !q); ctx.dirty(); } if (fine) { const c = ctx.camera.position, f = on && hypot(c.x - gx, c.y - G - 20, c.z - gz) < (fon ? 430 : 400); if (f !== fon) { fon = f; LF.show(fine, f); ctx.dirty(); } } };
  ctx.near(900, async () => {
    const rest = () => ctx.rest(true);   // 交一段给显卡就让一格（盖着转场的时候做多一点，见 map.js 的 labRest）
    const T = Promise.all([tex('lt_ao.webp', false, 0, 4), tex('lt_a.jpg', true, 2, 4), tex('lt_n.jpg', false, 2, 4)]); T.catch(() => {});   // 贴图一开头就去载，不等形状
    const D = await ctx.shape('labstone', 'tower', towerNear);   // 另一条线一开网页就先砌好（geow.js 的 labstone）；没有就自己一小段一小段砌
    const g = new THREE.Group(), mat = lit(false, false); g.name = 'lab-tower'; for (let i = 0; i < 6; i++) { g.add(hide(mesh(D.ring[i], mat, 'lab-tower-' + i), AX.a + (i * 4 - 0.25) * DA)); await rest(); }
    g.add(mesh(D.top, lit(false), 'lab-tower-top')); await rest(); const det = mesh(D.door, mat, 'lab-tower-door'); det.userData.noMirror = true; det.renderOrder = -1;   /* 雕像在墙前面：先画，后面被挡住的墙就不用算 */ g.add(det);
    [U.tAo.value, U.tStA.value, U.tStN.value] = await T; for (const q of [U.tAo, U.tStA, U.tStN]) { renderer.initTexture(q.value); await rest(); }
    await ctx.compile(g); g.visible = true; for (const m of [...g.children]) m.visible = false; scene.add(g); for (const m of g.children) { m.visible = true; await rest(); } near = g; fine = det; for (const m of g.children) m.visible = false; show(true);   // 一格露一段，资料分开传给显卡
  });

  // 门口两盏火盆的火；挡人的：圆 { x, z, r }、方 { x, z, r, h: { x, z, w, d, yaw } }（w 沿着塔脚一圈、d 朝塔）
  const post = ([x, z], r) => solids.push({ x, z, r }), block = (w, d, [x, z], yaw = AX.a + PI / 2) => solids.push({ x, z, r: hypot(w, d) / 2 + 1, h: { x, z, w, d, yaw } });
  for (const s of [-1, 1]) { const [x, z] = at(BRAZIER.s, s * BRAZIER.t); NIGHT.halos.push([x, G + STAGE + 4.25, z, 6, '#FFBE82', { k: 'fire', v, zone: v }]); post([x, z], 1.15); }
  post([P.x, P.z], 167.3);   /* 塔脚：要盖过石台后面那一圈缝，不然贴着墙走会掉下去 */ for (let i = 1; i < TW.bays - 1; i++) { const a = AX.a + (i + 0.5) * DA; block(11.2, 13.6, [P.x + cos(a) * 169.6, P.z + sin(a) * 169.6], a + PI / 2); }   // 22 道扶壁（大门两边那两道在小塔背后）
  block(46, 22, at(167.35, 0)); for (const s of [-1, 1]) { block(2.0, 2.3, at(179.4, s * 5.7)); block(2.3, 3.2, at(179.8, s * 7.6)); block(8.2, 3.0, at(178.3, s * 14.7)); block(4.8, 4.6, at(179.1, s * 16.4)); block(9.7, 9.6, at(179.4, s * 23)); }   // 门廊：门板那一面、门框、两边一层层的门柱、两座细塔
  let g0 = 0, cap = null; const W = { day: [1, 0, 0, 0], dusk: [0, 1, 0, 0.55], night: [0, 0, 1, 1] };
  return { solids, update(dt, t, d) {
    { const up = ctx.camera.position.y > 372; if (up && !cap) cap = towerCap(ctx); if (cap) cap.visible = up; }
    const w = W[ctx.time()] || W.day, k = min(1, dt * 1.6), q = U.uTm.value; q.x += (w[0] - q.x) * k; q.y += (w[1] - q.y) * k; q.z += (w[2] - q.z) * k; g0 += (w[3] - g0) * k; U.uGlow.value = g0 * 0.85; const f = g0 * (0.92 + 0.05 * sin(t * 7.3) + 0.04 * sin(t * 12.7 + 1.3)); U.uFire.value.setRGB(1.0 * f, 0.46 * f, 0.15 * f);
    if (near) show(on ? d < 1000 : d < 900);
  } };
}
