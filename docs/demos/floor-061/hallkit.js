// hallkit.js — 守层王大殿「星海聖堂」的石匠工具（2026-12-27，从外面塔用的 labmason.js 拷来，里外同一套手艺；多了金、大理石、星空蓝、彩玻璃、绒布、蜡烛）
//   use(料子, 深浅 0～255, 明暗图要多细)：stone 有砖缝的蜜色石灰石（外面塔的墙）、marble 磨亮的白大理石、rough 粗石、gold 金、bronze 古铜、iron 黑铁、lapis 星空蓝（自己会画金星）、glass 彩玻璃（花纹在材质里画）、cloth 深蓝金线绒布、wax 蜡烛、glow 自己会亮的、wood 深色木头、dark 看不到底的黑
//   lamp(x, y, z, 多大, 哪一种)：这件零件上有一盏灯（candle 烛火、fire 大火盆、star 星灯）；火焰、光晕、照亮旁边都由系统做，零件只要告诉它在哪
//   pane(cx, () => plate(…))：玻璃的花纹以 x＝cx 当中线
//   raw(P, N, U, I, 摆法)：把外面拿来的网格放进来
//   在一件东西自己的座标里砌：x 往右、y 往上、z 朝着看的人；每一块面在一张大图里有自己的位置（chart），事先烤好的明暗就贴在那里
//   sweep 线脚沿着路径拉过去、plate 一整片平面（可以挖洞）、face 四边形、loft 一层层往上收、shaft 圆柱、rocks 粗凿的大石块、surf 弯的面、both 左右照镜子、share 长得一样的共用同一块明暗、turn 转 90 度
import * as THREE from 'three';

const { PI, sin, cos, abs, min, max, hypot, floor, sqrt, acos } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t;
export const TILE = 10.24, ROWS = [0, 1.62, 2.86, 4.38, 5.70, 7.52, 8.80, 10.24];   // 石墙贴图：几米见方、七层石头各在哪（lt_stone.py 用同一组数字）
export const B0 = ROWS[4] + 0.16;             // 线脚的石头面取自最厚的那一层，才不会有横缝切过去
export const KIND = { stone: 0, marble: 20, rough: 40, gold: 60, bronze: 80, iron: 100, lapis: 120, glass: 140, cloth: 160, wax: 180, glow: 200, wood: 220, dark: 240, statue: 30, bed: 250, bark: 226, moss: 229, leaf: 232 };   // 每个点带的料子
export const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function mason() {
  const P = [], N = [], U = [], L = [], K = [], I = [], C = [], parts = {}, lamps = {}; let cur = null, ou = 0; let sx = 1, rec = null, back = null, shr = null, rot = null, kd = 0, tone = 128, dens = 1, gk = 0, gb = 0; const shared = {};
  const chart = (w, h) => { if (shr && shr.old) return shr.ids[shr.i++]; if (!shr && back) return back.shift(); C.push([max(w, 0.05), max(h, 0.05), dens]); const c = C.length - 1; if (shr) shr.ids.push(c); else if (rec) rec.push(c); return c; };   // 在大图里要一块 w × h 米的地方
  const put = (x, y, z, nx, ny, nz, u, v, c, s, t) => { if (rot) { const [cx, cz, q, w] = rot, a = x - cx, b = z - cz; x = cx + a * q + b * w; z = cz - a * w + b * q; const m = nx; nx = m * q + nz * w; nz = -m * w + nz * q; } P.push(x * sx, y, z); N.push(nx * sx, ny, nz); if (gk) U.push(u * gk, B0 + 0.12 + (v - gb) * gk); else U.push(u - ou * sx, v); L.push(c, s, t); K.push(kd, tone); return P.length / 3 - 1; };
  const tri = (a, b, c) => {   // 照法线自己把正反面转对；面积是零的不要
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-8) return;
    if (nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) >= 0) I.push(a, b, c); else I.push(a, c, b);
  };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const both = (fn) => { rec = []; fn(1); back = rec; rec = null; sx = -1; fn(-1); sx = 1; back = null; }, share = (key, fn) => { if (!key) return fn(); const o = shared[key], up = shr; shr = o ? { ids: o, i: 0, old: true } : { ids: (shared[key] = []) }; fn(); shr = up; }, turn = (cx, cz, q, fn) => { const o = rot; rot = q & 3 ? [cx, cz, [1, 0, -1, 0][q & 3], [0, 1, 0, -1][q & 3]] : null; fn(); rot = o; };   // share：长得一样的小东西共用同一块明暗；turn：绕着 (cx, cz) 转 q 个 90 度再砌   // 左右照镜子：明暗一样，共用同一块图
  const now = () => [Object.keys(KIND).find((q) => KIND[q] === kd), tone, dens], mark = () => I.length, part = (name, fn) => { if (parts[name]) throw new Error('零件重名：' + name); const i0 = I.length, v0 = P.length / 3; cur = lamps[name] = []; fn(); cur = null; parts[name] = [i0, I.length, v0, P.length / 3]; };   // 零件：[三角形从哪到哪, 点从哪到哪]
  const lamp = (x, y, z, size = 1, kind = 'candle') => { let a = x, c = z; if (rot) { const [cx, cz, q, w] = rot, p = x - cx, r = z - cz; a = cx + p * q + r * w; c = cz - p * w + r * q; } cur.push([a * sx, y, c, size, kind]); }, pane = (cx, fn) => { const o = ou; ou = cx; fn(); ou = o; };
  const raw = (p, n, u, ix, f = null) => { const b = P.length / 3, c = chart(0.05, 0.05); for (let i = 0; i < p.length / 3; i++) { const q = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], m = [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]], a = f ? f(q, false) : q, d = f ? f(m, true) : m, l = hypot(...d) || 1; P.push(a[0] * sx, a[1], a[2]); N.push(d[0] / l * sx, d[1] / l, d[2] / l); U.push(u ? u[i * 2] : 0, u ? u[i * 2 + 1] : 0); L.push(c, 0, 0); K.push(kd, tone); } for (let i = 0; i < ix.length; i += 3) if (sx > 0) I.push(b + ix[i], b + ix[i + 1], b + ix[i + 2]); else I.push(b + ix[i], b + ix[i + 2], b + ix[i + 1]); };
  const grain = (k = 0, b = B0, fn = null) => { const o = [gk, gb]; gk = k; gb = b; if (fn) { fn(); [gk, gb] = o; } };   // grain(k, b)：整块石头刻的东西：贴图放大 1/k 倍、只取最厚的那一层，就没有砖缝（b＝v 从哪开始算；圆柱、直墙的 v 是高度，弯面的是 B0）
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
      const run = ((e[0] + d[0]) - (a[0] + b[0])) / 2 * hx + ((e[1] + d[1]) - (a[1] + b[1])) / 2 * hz, dy = ya - yb, l = hypot(run, dy) || 1, nx = hx * dy / l, ny = run / l, nz = hz * dy / l, yl = abs(run) > abs(dy) * 0.5 ? ya - l : yb, vt = (y, h) => (vert ? (h === hs[i + 1] ? yl : y) : B0 + h), q = (p, y, s, h) => put(p[0], y, p[1], nx, ny, nz, s * sx, vt(y, h), c, s, H - h);   // 斜的面照斜的长度贴石纹，不会拉长
      quad(q(a, ya, sA(i, j, 0), hs[i]), q(b, ya, sA(i, j, 1), hs[i]), q(d, yb, sA(i + 1, j, 1), hs[i + 1]), q(e, yb, sA(i + 1, j, 0), hs[i + 1]));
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
    for (let i = 0; i + 1 < rings.length; i++) { const [ra, ya] = rings[i], [rb, yb] = rings[i + 1], l = hypot(rb - ra, ya - yb) || 1, k = (ya - yb) / l, ny = (rb - ra) / l, yl = abs(rb - ra) > abs(ya - yb) * 0.5 ? ya - l : yb, row = (r, y, h, v) => Array.from({ length: n + 1 }, (_, j) => { const a = mix(a1, a0, j / n) * PI; return put(cx + cos(a) * r, y, cz + sin(a) * r, cos(a) * k, ny, sin(a) * k, (j / n) * W + cx * sx, v, c, (j / n) * W, H - h); }), p = row(ra, ya, hs[i], ya), q = row(rb, yb, hs[i + 1], yl); for (let j = 0; j < n; j++) quad(p[j], p[j + 1], q[j + 1], q[j]); }
  };
  const box = (x0, x1, y0, y1, z0, z1, F = 'fbtlr') => {   // f 正面 b 底 t 顶 l r 两侧
    if (F.includes('f')) face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); if (F.includes('t')) face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], B0); if (F.includes('b')) face([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0], B0);
    if (F.includes('r')) face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); if (F.includes('l')) face([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0]);
  };
  // 粗凿的大石块：每一块真的凸出来、歪一点、边角磕圆。to(横, 高, 凸几米)＝摆到哪一面上
  const rocks = (to, w, rows, seed, bulge = 0.5) => {
    const R = dice(seed), y0 = rows[0], y1 = rows[rows.length - 1], c = chart(w, y1 - y0), nz = to(0, 0, 1), o = to(0, 0, 0), out = [nz[0] - o[0], nz[1] - o[1], nz[2] - o[2]], v = (p, n, u, y, a = u, b = y) => put(...p, ...n, a, b, c, min(w, max(0, u)), y - y0);
    for (let r = 0; r + 1 < rows.length; r++) { let u = 0; const ya = rows[r], yb = rows[r + 1]; while (u < w - 0.01) { let e = u + mix(2.4, 5.6, R()); if (w - e < 1.8) e = w; const b = mix(0.12, 1, R()) * bulge, j = () => (R() - 0.5) * 0.26, m = 0.36, s0 = 0.06, sl = (R() - 0.5) * 0.35, sm = (R() - 0.5) * 0.35, A = [[u + s0, ya + s0], [e - s0, ya + s0], [e - s0, yb - s0], [u + s0, yb - s0]], B = [[u + m + j(), ya + m + j()], [e - m + j(), ya + m + j()], [e - m + j(), yb - m + j()], [u + m + j(), yb - m + j()]].map(([p, q], i) => [p, q, b + (i === 1 || i === 2 ? sl : -sl) * 0.5 + (i > 1 ? sm : -sm) * 0.5]);
      const nn = (a, b2, c2) => { const p = to(...a), q = to(...b2), t = to(...c2), x = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], y = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; let l = hypot(...n) || 1; if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) l = -l; return n.map((z) => z / l); };
      const nf = nn(B[0], B[1], B[2]), f = B.map((q) => v(to(...q), nf, q[0], q[1])); quad(...f); for (let i = 0; i < 4; i++) { const i2 = (i + 1) % 4, a = [...A[i], -0.35], b2 = [...A[i2], -0.35], n = nn(a, b2, B[i2]).map((q, k) => q * 0.8 + nf[k] * 0.2), L = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), out2 = (p, q) => (i === 0 ? [p[0], q[1] - L(p, q)] : i === 1 ? [q[0] + L(p, q), p[1]] : i === 2 ? [p[0], q[1] + L(p, q)] : [q[0] - L(p, q), p[1]]); quad(v(to(...a), n, a[0], a[1], ...out2(a, B[i])), v(to(...b2), n, b2[0], b2[1], ...out2(b2, B[i2])), v(to(...B[i2]), n, B[i2][0], B[i2][1]), v(to(...B[i]), n, B[i][0], B[i][1])); }
      u = e; } }
    // 石缝底
    quad(...[[0, y0], [w, y0], [w, y1], [0, y1]].map(([p, q]) => v(to(p, q, -0.34), out, p, q)));
  };
  return { P, N, U, L, K, I, C, parts, lamps, lamp, pane, raw, grain, now, mark, both, part, use, prof, roll, archP, lineP, circP, slopeP, sweep, plate, face, loft, sq, shaft, box, rocks, surf, share, turn, star, curveP };
}
// 把所有的块塞进一张大图（一排一排放，高的先放）；回每一块的左上角和一米几个点
export function pack(C, LMW, LMH) {
  const id = C.map((_, i) => i), up = (q) => Math.ceil(q - 0.02) + 4, go = (D) => { const w = C.map((c) => up(c[0] * D * c[2])), h = C.map((c) => up(c[1] * D * c[2])), o = [], s = [...id].sort((a, b) => h[b] - h[a] || a - b); let x = 0, y = 0, rh = 0; for (const i of s) { if (w[i] > LMW) return null; if (x + w[i] > LMW) { x = 0; y += rh; rh = 0; } if (y + h[i] > LMH) return null; o[i] = [x + 2, y + 2, D * C[i][2]]; x += w[i]; rh = max(rh, h[i]); } return o; };   // 减 0.02 再进位：浏览器和 node 的小数最后一位会差一点点，不减的话两边排出来的位置会不一样（明暗整个贴错）
  let lo = 0.5, hi = 24, best = go(lo); for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, r = go(m); if (r) { best = r; lo = m; } else hi = m; } return best;
}

export const arcPts = (cx, hw, ys, k, o, n, side = 1) => { const R = 2 * hw * k, b = R - hw, e = acos(b / (R + o)); return Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * e; return [cx + side * (cos(t) * (R + o) - b), ys + sin(t) * (R + o)]; }); };   // 尖拱往外 o 米的那条弯线：从起拱点到顶
export const oval = (cx, hw, y0, ys, o, n) => [[cx - hw - o, y0], ...arcPts(cx, hw, ys, 1, o, n, -1), ...arcPts(cx, hw, ys, 1, o, n).slice(0, -1).reverse(), [cx + hw + o, y0]];   // 整个尖拱洞的一圈
export const disc = (cx, cy, r, n, a0, a1) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n) * PI; return [cx + cos(a) * r, cy + sin(a) * r]; });
