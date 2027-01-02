// 第 61 层：精细零件工具 + 材质（2026-12-23）
//   船（boats.js）和街上的小东西（dress.js）共用这里的两样东西：
//   ① solidKit：一片片搭东西的工具——圆管、削棱的方块、车床、任意曲面、扫出来的木条。每个顶点除了颜色，还记着「是什么料」和「料的纹路座标（几米）」
//   ② matCodes：照「是什么料」上质感——木头有顺着长边的木纹、绳子有绞股、藤编有编织、釉面会反光、铁和铜有金属光
//   全部是自己写的（第 41 层只看了它「船要有色带、肋骨、船桨、条纹帆」这些做法，没有搬它的代码）
import * as THREE from 'three';
import { TK_GLSL } from './texkit.js';

// 料的编号：带 I 的＝颜色跟着「这一艘 / 这一件」自己的漆色走（同一份几何，每艘船不同颜色）
export const MC = { plain: 0, wood: 1, stone: 2, iron: 3, gold: 4, glaze: 5, rope: 6, cloth: 7, paint: 8, paintI: 9, clothI: 10, wicker: 11, glass: 12 };
// 颜色 + 料：tint('#AABBCC', MC.wood)
export const tint = (hex, tk = 0) => { const c = new THREE.Color(hex); c.tk = tk; return c; };
export const shade = (c, k) => { const o = c.clone().multiplyScalar(k); o.tk = c.tk || 0; return o; };
export const mixC = (a, b, t) => { const o = a.clone().lerp(b, Math.min(1, Math.max(0, t))); o.tk = a.tk || 0; return o; };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V = { sub, add, cross, dot, len, unit };

// H＝{ p, n, c, t, i, g }：位置、法线、颜色、[纹路 u, 纹路 v, 料]、三角形、（g 有就填：灯罩发光）
//   lite＝省面模式（2026-12-23）：同一份搭法、同样的颜色，圆管边数减半、不削棱、小铆钉细金线不画 → 当「精细」和「远看」中间的那一级
export function solidKit(H, { lite = 0 } = {}) {
  let salt = 0;   // 每一块木头的纹路错开一点，不会每块一模一样
  const glow = () => { if (H.g) H.g.push(k.glow); };
  const vert = (p, n, c, u, v) => { H.p.push(p[0], p[1], p[2]); H.n.push(n[0], n[1], n[2]); H.c.push(c.r, c.g, c.b); H.t.push(u, v, c.tk || 0); glow(); return H.p.length / 3 - 1; };
  // 三角形的绕向一定跟法线同一边（两面都画的材质靠绕向决定哪面是正面）
  const P = (i) => [H.p[i * 3], H.p[i * 3 + 1], H.p[i * 3 + 2]];
  const tri = (a, b, c) => { const A = P(a), n = cross(sub(P(b), A), sub(P(c), A)); if (dot(n, n) < 1e-14) return; const s = n[0] * H.n[a * 3] + n[1] * H.n[a * 3 + 1] + n[2] * H.n[a * 3 + 2]; if (s >= 0) H.i.push(a, b, c); else H.i.push(a, c, b); };
  const k = {
    glow: 0, vert, tri,
    // 曲面：f(i, j)＝第 i 格（0~nu）、第 j 格（0~nv）的点；out(p)＝大概朝哪边是外面；col 可以是颜色或 (i, j) → 颜色；uv(i, j)＝纹路座标（不给＝照实际长度，u 沿 i）
    surf(col, nu, nv, f, out, { uv = null, off = 0, swap = false } = {}) {
      const G = []; for (let i = 0; i <= nu; i++) { G.push([]); for (let j = 0; j <= nv; j++) G[i].push(f(i, j)); }
      const s0 = (salt += 0.377), U = []; for (let i = 0; i <= nu; i++) { U.push([]); for (let j = 0; j <= nv; j++) U[i].push([i ? U[i - 1][j][0] + len(sub(G[i][j], G[i - 1][j])) : s0, j ? U[i][j - 1][1] + len(sub(G[i][j], G[i][j - 1])) : s0 * 1.7]); }
      const id = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const a = sub(G[Math.min(nu, i + 1)][j], G[Math.max(0, i - 1)][j]), b = sub(G[i][Math.min(nv, j + 1)], G[i][Math.max(0, j - 1)]);
        let n = cross(a, b); if (dot(n, n) < 1e-14) n = out(G[i][j], i, j); n = unit(n); if (dot(n, out(G[i][j], i, j)) < 0) n = [-n[0], -n[1], -n[2]];
        const c = typeof col === 'function' ? col(i, j) : col, q = uv ? uv(i, j) : swap ? [U[i][j][1], U[i][j][0]] : U[i][j];
        id.push(vert(off ? add(G[i][j], n, off) : G[i][j], n, c, q[0], q[1]));
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = id[i * (nv + 1) + j], b = id[(i + 1) * (nv + 1) + j], c = id[(i + 1) * (nv + 1) + j + 1], d = id[i * (nv + 1) + j + 1]; tri(a, b, c); tri(a, c, d); }
      return k;
    },
    // 圆管：沿 pts 走；r＝半径或 (0~1) → 半径；closed＝头尾相接；绳子的纹路座标是（长 / 粗, 角度）
    tube(col, pts, r, sides = 6, { closed = false, caps = true, squash = null } = {}) {
      const n = pts.length, R = typeof r === 'function' ? r : () => r, s0 = (salt += 0.377), rope = (col.tk || 0) === MC.rope;
      const tan = pts.map((p, i) => unit(sub(pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)])));
      let u = Math.abs(tan[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const rows = [], m = closed ? n + 1 : n; let L = 0;
      for (let q = 0; q < m; q++) {
        const i = q % n, t = tan[i]; u = unit(sub(u, [t[0] * dot(u, t), t[1] * dot(u, t), t[2] * dot(u, t)])); const w = cross(t, u), rr = R(m > 1 ? q / (m - 1) : 0);
        if (q) L += len(sub(pts[i], pts[(q - 1) % n])); const row = [];
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sx = squash ? squash[0] : 1, sy = squash ? squash[1] : 1, d = [u[0] * c * sx + w[0] * s * sy, u[1] * c * sx + w[1] * s * sy, u[2] * c * sx + w[2] * s * sy];
          const nn = squash ? unit([u[0] * c / sx + w[0] * s / sy, u[1] * c / sx + w[1] * s / sy, u[2] * c / sx + w[2] * s / sy]) : d;
          row.push(vert(add(pts[i], d, rr), nn, col, rope ? L / Math.max(rr, 1e-4) : L + s0, rope ? a : a * rr + s0));
        }
        rows.push(row);
      }
      for (let q = 0; q < m - 1; q++) for (let j = 0; j < sides; j++) { tri(rows[q][j], rows[q + 1][j], rows[q + 1][j + 1]); tri(rows[q][j], rows[q + 1][j + 1], rows[q][j + 1]); }
      if (caps && !closed) for (const [q, sg] of [[0, -1], [m - 1, 1]]) {
        const t = tan[q], nn = [t[0] * sg, t[1] * sg, t[2] * sg], id = []; if (R(q ? 1 : 0) < 1e-4) continue;
        for (let j = 0; j < sides; j++) { const v = rows[q][j]; id.push(vert(P(v), nn, col, s0 + H.p[v * 3], s0 + H.p[v * 3 + 2])); }
        for (let j = 1; j < sides - 1; j++) tri(id[0], id[j], id[j + 1]);
      }
      return k;
    },
    rod: (col, a, b, ra, rb = ra, sides = 5, caps = false) => k.tube(col, [a, b], (t) => ra + (rb - ra) * t, sides, { caps }),
    // 削棱的方块（44 面）：b＝棱削掉多少；ax＝[x 轴, y 轴, z 轴]（不给＝正的，或照 ry 转）
    rbox(col, x, y, z, sx, sy, sz, { b = 0.008, ry = 0, rx = 0, rz = 0, ax = null } = {}) {
      const s0 = (salt += 0.377);
      if (!ax) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), e = m.elements; ax = [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]]; }
      const S = [sx / 2, sy / 2, sz / 2], bb = Math.min(b, S[0] * 0.8, S[1] * 0.8, S[2] * 0.8), L = S[0] >= S[1] && S[0] >= S[2] ? 0 : S[1] >= S[2] ? 1 : 2, id = {};
      for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
        const u = (a + 1) % 3, v = (a + 2) % 3, q = [], n = [ax[a][0] * sg, ax[a][1] * sg, ax[a][2] * sg], gu = a === L ? u : L, gv = 3 - a - gu;   // 木纹顺着最长的那边
        for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const l = [0, 0, 0]; l[a] = sg * S[a]; l[u] = su * (S[u] - bb); l[v] = sv * (S[v] - bb);
          const p = [x, y, z]; for (let t = 0; t < 3; t++) { p[0] += ax[t][0] * l[t]; p[1] += ax[t][1] * l[t]; p[2] += ax[t][2] * l[t]; }
          const w = vert(p, n, col, l[gu] + s0, l[gv] + s0 * 1.7 + (a === L ? 0 : a * 0.31)); q.push(w); const s3 = [0, 0, 0]; s3[a] = sg; s3[u] = su; s3[v] = sv; id[a + ':' + s3.join()] = w;
        }
        tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
      }
      if (bb > 0) {
        const g = (a, s) => id[a + ':' + s.join()];
        for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const su of [-1, 1]) for (const sv of [-1, 1]) { const s1 = [0, 0, 0], s2 = [0, 0, 0]; s1[a] = -1; s2[a] = 1; s1[u] = s2[u] = su; s1[v] = s2[v] = sv; tri(g(u, s1), g(u, s2), g(v, s2)); tri(g(u, s1), g(v, s2), g(v, s1)); } }
        for (const a of [-1, 1]) for (const b2 of [-1, 1]) for (const c of [-1, 1]) tri(g(0, [a, b2, c]), g(1, [a, b2, c]), g(2, [a, b2, c]));
      }
      return k;
    },
    // 扫一根方木条：沿 pts 走，横的方向固定是 side（单位向量）；w＝横宽、h＝另一边的厚
    sweep(col, pts, side, w, h, { caps = true } = {}) {
      const n = pts.length, W = typeof w === 'function' ? w : () => w, Hh = typeof h === 'function' ? h : () => h, s0 = (salt += 0.377), fr = pts.map((p, i) => { const t = unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])); return unit(cross(side, t)); });
      const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + len(sub(pts[i], pts[i - 1])));
      for (const [a, b, nn, kk] of [[[-1, 1], [1, 1], 1, 0], [[1, 1], [1, -1], 0, 1], [[1, -1], [-1, -1], -1, 2], [[-1, -1], [-1, 1], 0, 3]]) {
        let pa = null, pb = null;
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1), at = (q) => add(add(pts[i], side, (q[0] * W(f)) / 2), fr[i], (q[1] * Hh(f)) / 2), no = kk === 0 ? fr[i] : kk === 2 ? [-fr[i][0], -fr[i][1], -fr[i][2]] : kk === 1 ? side : [-side[0], -side[1], -side[2]];
          const va = vert(at(a), no, col, L[i] + s0, s0 + kk * 0.2), vb = vert(at(b), no, col, L[i] + s0, s0 + kk * 0.2 + (kk % 2 ? Hh(f) : W(f)));
          if (pa !== null) { tri(pa, va, vb); tri(pa, vb, pb); } pa = va; pb = vb;
        }
      }
      if (caps) for (const i of [0, n - 1]) { const t = unit(sub(pts[i ? n - 1 : 0], pts[i ? n - 2 : 1])), f = i ? 1 : 0, id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => vert(add(add(pts[i], side, (q[0] * W(f)) / 2), fr[i], (q[1] * Hh(f)) / 2), t, col, s0 + q[0] * W(f) / 2, s0 + q[1] * Hh(f) / 2)); tri(id[0], id[1], id[2]); tri(id[0], id[2], id[3]); }
      return k;
    },
    // 车床：pts＝[[半径, 高], …]；尖角的地方法线分开（同一个点写两次＝硬边）
    turn(col, pts, segs, x = 0, y = 0, z = 0, s = 1, { flute = null } = {}) {
      const s0 = (salt += 0.377), rope = false, m = pts.length; let L = 0, prev = null;
      const nr = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)], c = pts[i]; let d0 = [c[0] - a[0], c[1] - a[1]], d1 = [b[0] - c[0], b[1] - c[1]]; const l0 = Math.hypot(...d0), l1 = Math.hypot(...d1); if (l0 < 1e-6) d0 = d1; if (l1 < 1e-6) d1 = d0; const q0 = Math.hypot(...d0) || 1, q1 = Math.hypot(...d1) || 1, d = [d0[0] / q0 + d1[0] / q1, d0[1] / q0 + d1[1] / q1], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; };
      for (let i = 0; i < m; i++) {
        const [r, h] = pts[i], n = nr(i), row = []; if (i) L += Math.hypot(r - pts[i - 1][0], h - pts[i - 1][1]);
        for (let j = 0; j <= segs; j++) {
          const a = (j / segs) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), fl = flute ? flute(a, h) : 1, cc = typeof col === 'function' ? col(r, h, a) : col;
          row.push(vert([x + c * r * fl * s, y + h * s, z + sn * r * fl * s], unit([c * n[0], n[1], sn * n[0]]), cc, (cc.tk || 0) === MC.wood ? L * s + s0 : a * Math.max(0.05, r) * s + s0, (cc.tk || 0) === MC.wood ? a * Math.max(0.05, r) * s + s0 : L * s + s0));
        }
        if (prev && !(Math.abs(pts[i][0] - pts[i - 1][0]) < 1e-6 && Math.abs(pts[i][1] - pts[i - 1][1]) < 1e-6)) for (let j = 0; j < segs; j++) { tri(prev[j], row[j], row[j + 1]); tri(prev[j], row[j + 1], prev[j + 1]); }
        prev = row;
      }
      return k;
    },
    ball(col, x, y, z, rx, ry = rx, rz = rx, segs = 8) { const n = Math.max(3, segs >> 1); return k.surf(col, segs, n, (i, j) => { const a = (i / segs) * Math.PI * 2, b = (j / n) * Math.PI; return [x + Math.cos(a) * Math.sin(b) * rx, y + Math.cos(b) * ry, z + Math.sin(a) * Math.sin(b) * rz]; }, (p) => sub(p, [x, y, z])); },
    // 圆环：c＝圆心、R＝大半径、r＝粗、nor＝圈的正面朝哪
    ring(col, c, R, r, nor = [0, 1, 0], segs = 16, sides = 6, { a0 = 0, a1 = Math.PI * 2 } = {}) {
      const n = unit(nor), u = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(n, u), full = a1 - a0 > 6.28, pts = [];
      for (let i = 0; i < (full ? segs : segs + 1); i++) { const a = a0 + ((a1 - a0) * i) / segs; pts.push(add(add(c, u, Math.cos(a) * R), w, Math.sin(a) * R)); }
      return k.tube(col, pts, r, sides, { closed: full });
    },
    disc(col, c, R, nor = [0, 1, 0], segs = 12) {
      const n = unit(nor), u = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(n, u), id = [];
      for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2, q = [Math.cos(a) * R, Math.sin(a) * R]; id.push(vert(add(add(c, u, q[0]), w, q[1]), n, col, q[0], q[1])); }
      for (let i = 1; i < segs - 1; i++) tri(id[0], id[i], id[i + 1]); return k;
    },
    // 平面多边形（凸的）：四边形、三角形；n＝朝哪边
    poly(col, pts, n) { const u = unit(sub(pts[1], pts[0])), w = cross(unit(n), u), s0 = (salt += 0.377), id = pts.map((p) => { const d = sub(p, pts[0]); return vert(p, unit(n), col, dot(d, u) + s0, dot(d, w) + s0); }); for (let i = 1; i < id.length - 1; i++) tri(id[0], id[i], id[i + 1]); return k; },
    // 越靠近地面 / 船底越暗（便宜的接触阴影）：从第 from 个顶点开始算
    fade(y0, y1, k0, from = 0, inside = null) { for (let i = from; i < H.p.length / 3; i++) { if (inside && !inside(H.p[i * 3], H.p[i * 3 + 1], H.p[i * 3 + 2])) continue; const f = k0 + (1 - k0) * Math.min(1, Math.max(0, (H.p[i * 3 + 1] - y0) / (y1 - y0))); H.c[i * 3] *= f; H.c[i * 3 + 1] *= f; H.c[i * 3 + 2] *= f; } return k; },
    count: () => H.p.length / 3,
  };
  k.lite = lite;
  if (lite) {
    const T0 = k.tube, B0 = k.rbox, U0 = k.turn, S0 = k.surf, D0 = k.disc, skip = () => { salt += 0.377; return k; };   // 跳过的也算一次 salt：木纹才跟精细版对得上
    const some = (n, m) => (n <= 3 ? Array.from({ length: n + 1 }, (_, i) => i) : Array.from({ length: m + 1 }, (_, i) => Math.round((i * n) / m)));   // 0~n 里挑 m+1 个（头尾一定要）
    k.tube = (col, pts, r, sides = 6, o = {}) => {
      if ((typeof r === 'function' ? r(0.5) : r) < 0.006) return skip();
      const st = pts.length > 30 ? 3 : pts.length > 6 ? 2 : 1, p = o.closed ? pts.filter((_, i) => i % st === 0) : some(pts.length - 1, Math.ceil((pts.length - 1) / st)).map((i) => pts[i]);
      return T0(col, p, r, (typeof r === 'function' ? r(0.5) : r) < 0.013 ? 3 : Math.max(3, Math.ceil(sides * 0.5)), { ...o, caps: false });
    };
    k.rbox = (col, x, y, z, sx, sy, sz, o = {}) => B0(col, x, y, z, sx, sy, sz, { ...o, b: 0 });
    k.turn = (col, pts, segs, ...a) => { const R = Math.max(...pts.map((q) => q[0])) * (a[3] ?? 1); return U0(col, pts, R < 0.13 ? Math.max(5, Math.round(segs * 0.4)) : Math.max(6, Math.round(segs * 0.55)), ...a); };
    k.surf = (col, nu, nv, f, out, o = {}) => { const I = some(nu, Math.ceil(nu * (nu > 6 ? 0.35 : 0.55))), J = nv === 2 ? [0, 2] : some(nv, nv), c = typeof col === 'function' ? (i, j) => col(I[i], J[j]) : col; return S0(c, I.length - 1, J.length - 1, (i, j) => f(I[i], J[j]), (p, i, j) => out(p, I[i], J[j]), { ...o, uv: o.uv ? (i, j) => o.uv(I[i], J[j]) : null }); };
    k.disc = (col, c, R, nor, segs = 12) => (R < 0.02 ? skip() : D0(col, c, R, nor, Math.max(6, Math.round(segs * 0.6))));
    k.ball = (col, x, y, z, rx, ry = rx, rz = rx, segs = 8) => { if (Math.max(rx, ry, rz) < 0.017) return skip(); const g = Math.max(5, Math.round(segs * 0.42)), n = Math.max(3, g >> 1); return S0(col, g, n, (i, j) => { const a = (i / g) * Math.PI * 2, b = (j / n) * Math.PI; return [x + Math.cos(a) * Math.sin(b) * rx, y + Math.cos(b) * ry, z + Math.sin(a) * Math.sin(b) * rz]; }, (p) => sub(p, [x, y, z])); };
  }
  return k;
}
// 换级时慢慢淡过去：新的一级一点一点显出来、旧的一级照同一张点阵一点一点消失（两边刚好互补，中间不会破洞）
//   K＝GLSL 式子：1＝照常；0~1＝正在显出来（几成）；2~3＝正在消失（2 + 几成）
export const fadeGLSL = (K) => `{ float fdK = ${K}; if (fdK < 0.999 || fdK > 1.5) { float fdN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (fdK < 1.5 ? fdN >= fdK : fdN < fdK - 2.0) discard; } }`;
// 大门门洞里，从门口漫进来的光（外面太阳晒亮的地板反光 + 门口看得到的那片天）：墙和木门（abbeymat.js）、梯级和地面（map.js 的 gateDim）共用同一条，两边才一样亮
//   dp＝离门口几米、nS＝这一面有多朝外（1＝正对门口）；回传的亮度直接乘石头的颜色。镜头走进门洞才慢慢再亮三倍（像眼睛适应暗处），远看门洞照旧是深的
//   gx / gz＝门洞正中间在哪（世界座标）；要接在 lights_physical_pars_fragment 后面（用到场景的灯）
export const gateMouth = (gx, gz) => `
vec3 gateMouth(float dp, float nS) {
  float ey = 1.0 - smoothstep(3.0, 15.0, distance(cameraPosition, vec3(${gx}, 78.5, ${gz}))), fm = (0.2 + 0.26 * exp(-dp / 3.2)) * (0.62 + 0.38 * nS) * smoothstep(0.0, 1.6, dp) * (0.4 + 1.2 * ey);
  vec3 c = vec3(0.0);
#if NUM_DIR_LIGHTS > 0
  c += directionalLights[0].color * max(0.0, dot(directionalLights[0].direction, viewMatrix[1].xyz)) * 0.45;
#endif
#if NUM_HEMI_LIGHTS > 0
  c += hemisphereLights[0].skyColor * 0.5;
#endif
  return c * fm * RECIPROCAL_PI * pow(1.4 / max(dot(c, vec3(0.3333)), 0.25), 0.6 * ey);   // 外面越暗（黄昏、夜里），眼睛适应得越多
}
`;
export const catenary = (a, b, dip, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - 4 * dip * f * (1 - f), a[2] + (b[2] - a[2]) * f]; });
export const arcPts = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

// ================= 照「什么料」上质感 =================
// 用在自己写的 onBeforeCompile 里：matCodes(sh, TK, { inst: '每件的颜色' })。几何要有 aTk（vec3：纹路 u、v、料）
//   近处才算纹路（一个像素比纹路粗就自动淡掉，不会闪）；贴图只用项目已经有的：木纹 floor-001 的 CC0 橡木、石头面 face（CC0）
export function matCodes(sh, TK, { inst = '' } = {}) {
  Object.assign(sh.uniforms, TK.uni('wood'), TK.uni('face'));
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTk;\nvarying vec3 vMc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMc = aTk;');
  const T = (n, p, m) => TK.tex(n, p, m, ['mdx', 'mdy']);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMc;\n' + TK.decl('wood') + TK.decl('face') + (sh.fragmentShader.includes('vec2 tkN = vec2(0.0)') ? '' : TK_GLSL) + 'float mcR = -1.0, mcM = -1.0, mcI = 0.0;\n')
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  float mc = floor(vMc.z + 0.5); vec2 mu = vMc.xy, mdx = dFdx(mu), mdy = dFdy(mu); float mw = max(length(mdx), length(mdy)); tkN = vec2(0.0);
  ${inst ? `if (mc > 8.5 && mc < 10.5) diffuseColor.rgb *= ${inst};` : ''}
  if (mc < 0.5) { }
  else if (mc < 1.5 || (mc > 7.5 && mc < 9.5)) {   // 木头、漆过的木头（漆底下还看得到一点木纹）
    float raw = mc < 1.5 ? 1.0 : 0.0, kn = 0.0;
    if (raw > 0.5 && mw < 0.02) { vec2 kc = mu * vec2(1.9, 8.0), ki = floor(kc); float kh = fract(sin(dot(ki, vec2(41.7, 289.3))) * 43758.5453); if (kh > 0.76) { vec2 kd = (fract(kc) - vec2(0.3 + 0.4 * fract(kh * 17.0), 0.35 + 0.3 * fract(kh * 53.0))) * vec2(0.526, 0.125) * vec2(0.62, 1.0); float kr = length(kd) / (0.013 + 0.012 * fract(kh * 91.0)); kn = (exp(-kr * kr * 1.6) + 0.35 * exp(-pow((kr - 1.25) * 3.2, 2.0))) * (1.0 - smoothstep(0.004, 0.02, mw)); } }
    vec3 w = ${T('wood', 'mu', 1.1)}; float g = dot(w, vec3(0.3, 0.6, 0.1));
    float g2 = mw < 0.004 ? dot(${T('wood', 'mu + vec2(0.0, 0.0022)', 1.1)}, vec3(0.3, 0.6, 0.1)) : g;
    diffuseColor.rgb *= mix(mix(1.0, clamp(g, 0.4, 1.5), 0.14), mix(0.5, 1.0, clamp(g, 0.0, 1.7) * 0.74 + 0.1) * 1.17 * (1.0 - 0.62 * kn), raw) * mix(vec3(1.0), vec3(1.06, 1.0, 0.9), raw * (g - 1.0) * 0.5);
    tkN = vec2(0.0, (g - g2) * mix(0.18, 0.75, raw)); mcR = mix(0.4 + 0.1 * g, 0.62 + 0.12 * g, raw); mcM = 0.0;
  } else if (mc < 2.5) {   // 石头
    vec3 w = ${T('face', 'mu', 1.5)}; diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(dot(w, vec3(0.3, 0.6, 0.1))), w, 0.12), 0.55); tkN *= 0.5; mcR = 0.86; mcM = 0.0;
  } else if (mc < 3.5) {   // 铸铁：细细的砂面；漆磨薄的地方露出灰铁、凹处一点锈、灰尘
    float k = 1.0 - smoothstep(0.002, 0.006, mw), k2 = 1.0 - smoothstep(0.02, 0.06, mw); vec2 q = floor(mu * 260.0); float h = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453);
    float w1 = dot(${T('face', 'mu * vec2(0.55, 1.4)', 1.5)}, vec3(0.3, 0.6, 0.1)), w2 = dot(${T('face', 'mu * 2.3 + 0.37', 1.5)}, vec3(0.3, 0.6, 0.1)), rs = smoothstep(1.1, 1.32, w1 * 0.55 + w2 * 0.45) * k2, gy = smoothstep(0.98, 0.72, w1 * 0.4 + w2 * 0.6) * k2;
    diffuseColor.rgb = diffuseColor.rgb * vec3(1.08, 0.98, 0.86) * (1.0 + 0.5 * (w2 - 1.0)) + vec3(0.005, 0.005, 0.004); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.052, 0.027), rs * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.1, 0.097), gy * 0.3);
    diffuseColor.rgb *= 1.0 + (h - 0.5) * 0.2 * k; tkN = vec2(h - 0.5, fract(h * 7.13) - 0.5) * 0.24 * k; mcR = mix(0.4 + 0.1 * w2, 0.82, rs); mcM = 0.32 * (1.0 - rs); mcI = 1.0 - 0.7 * rs;
  } else if (mc < 4.5) { mcR = 0.27; mcM = 0.55;   // 铜、金
  } else if (mc < 5.5) { mcR = 0.16; mcM = 0.0;    // 釉
  } else if (mc < 6.5) {   // 绳子：三股绞在一起（u＝长 / 粗、v＝角度）
    float a = mu.y * 3.0 + mu.x * 1.15, k = 1.0 - smoothstep(0.5, 1.6, fwidth(a)), s = abs(sin(a * 0.5)); diffuseColor.rgb *= mix(0.92, 0.6 + 0.5 * s, k) * (1.0 + 0.1 * sin(a * 5.0 + mu.y * 9.0) * k * (1.0 - smoothstep(0.1, 0.4, fwidth(a)))); tkN = vec2(cos(a * 0.5) * sign(sin(a * 0.5)), 0.0) * 0.5 * k; mcR = 0.92; mcM = 0.0;
  } else if (mc < 7.5 || (mc > 9.5 && mc < 10.5)) {   // 帆布：细织纹 + 一幅一幅缝起来的接缝（每幅 0.62 m，双线）
    float k = 1.0 - smoothstep(0.0006, 0.0025, mw), m = fract(mu.y / 0.62) * 0.62, e = max(mw, 0.0008), sm = 1.0 - smoothstep(0.004, 0.004 + e * 1.5, abs(m - 0.018)), st = (1.0 - smoothstep(0.0012, 0.0012 + e, abs(abs(m - 0.018) - 0.011))) * step(0.35, fract(mu.x * 60.0));
    vec2 s2 = sin(mu * 1700.0); diffuseColor.rgb *= (1.0 + 0.1 * s2.x * s2.y * k) * (1.0 - (0.13 * sm + 0.12 * st) * (1.0 - smoothstep(0.01, 0.05, mw))) * (0.97 + 0.04 * sin(mu.x * 5.0 + sin(mu.y * 2.3) * 1.4)); tkN = vec2(s2.y, s2.x) * 0.1 * k + vec2(0.0, sm * sign(m - 0.018) * 0.3) * (1.0 - smoothstep(0.003, 0.012, mw)); mcR = 0.94; mcM = 0.0;
  } else if (mc < 11.5 && mc > 10.5) {   // 藤编：一上一下
    vec2 c = mu * vec2(38.0, 62.0); float k = 1.0 - smoothstep(0.35, 0.9, max(fwidth(c.x), fwidth(c.y))), od = mod(floor(c.x) + floor(c.y), 2.0); vec2 f = fract(c) - 0.5; float s = od > 0.5 ? cos(f.y * 3.1416) * (0.75 + 0.25 * cos(f.x * 3.1416)) : cos(f.x * 3.1416) * (0.75 + 0.25 * cos(f.y * 3.1416));
    diffuseColor.rgb *= mix(0.85, 0.42 + 0.68 * s, k); tkN = (od > 0.5 ? vec2(0.0, f.y) : vec2(f.x, 0.0)) * 1.3 * k; mcR = 0.8; mcM = 0.0;
  } else if (mc > 11.5) { mcR = 0.12; mcM = 0.0; }
}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (mcR >= 0.0) roughnessFactor = mcR;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (mcM >= 0.0) metalnessFactor = mcM;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tkBump(-vViewPosition, normal, vMc.xy, tkN);')
    .replace('#include <opaque_fragment>', `
#if NUM_HEMI_LIGHTS > 0
if (mcI > 0.0) { vec3 mV = normalize(vViewPosition); float mU = dot(reflect(-mV, normal), hemisphereLights[0].direction), mF = pow(1.0 - clamp(dot(normal, mV), 0.0, 1.0), 3.0); outgoingLight += mcI * mix(hemisphereLights[0].groundColor * 0.35, hemisphereLights[0].skyColor * 0.55, smoothstep(-0.35, 0.55, mU)) * (0.025 + 0.3 * mF); }   // 铁映一点天光：圆柱两边一道亮
#endif
#include <opaque_fragment>`);
}
