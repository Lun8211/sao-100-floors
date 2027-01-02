// 第 61 层 亚丝娜家室内的「木工房和裁缝铺」（2026-12-24 第十批 home）
// 这里只有做东西的工具，不认识 three.js：每个工具把一片片小三角放进阵列里。
//   箱子会倒角、车床能车出圆腿和瓶子、线条能沿着墙角转弯、布能打褶、靠垫会鼓起来
// 每个点记：位置、朝哪边、颜色、贴图走到第几米（木纹顺着长边）、材质号码
//   没有随机函式、没有时间：每次打开长得一模一样（室内光是事先照这个形状算好的，见 home_bake.mjs）
const { cos, sin, sqrt, abs, min, max, pow, hypot, PI, floor, ceil, sign } = Math;
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// 平滑的乱数（布的起伏、木头的旧痕用）
const h2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y) => { const i = floor(x), j = floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), b) * 2 - 1; };
// 一条条折痕：每条 [x0, y0, x1, y1, 半宽, 多深]；两头慢慢变浅，旁边鼓起一点点（真的布就是这样）
export const creases = (list) => (x, y) => { let s = 0; for (const [a, b, c, d, w, k] of list) { const ex = c - a, ey = d - b, L2 = ex * ex + ey * ey, t = clamp(((x - a) * ex + (y - b) * ey) / L2, 0, 1), q = hypot(x - a - ex * t, y - b - ey * t) / w; if (q < 3) s -= k * (1.35 * Math.exp(-q * q) - 0.55 * Math.exp(-((q - 1.35) ** 2) * 1.6)) * (0.25 + 0.75 * sin(PI * clamp(t, 0.02, 0.98))); } return s; };
// 几个点中间补成平顺的曲线
export function curve(pts, n, closed = false) {
  const m = pts.length, out = [], at = (i) => pts[closed ? (i + m) % m : clamp(i, 0, m - 1)], segs = closed ? m : m - 1;
  for (let i = 0; i < segs; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } }
  if (!closed) out.push(pts[m - 1].slice()); return out;
}
const S2L = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const HEX = new Map(), hex = (h) => { let c = HEX.get(h); if (!c) { c = [1, 3, 5].map((i) => sqrt(S2L(parseInt(h.slice(i, i + 2), 16) / 255)) * 255); HEX.set(h, c); } return c; };   // 存成开根号（着色器里平方回来），暗的颜色才不会一格一格

// 材质号码（着色器照号码画：asuna_home.js）
export const MC = { plaster: 0, wood: 1, cloth: 2, stone: 3, iron: 4, metal: 5, ceramic: 6, tile: 7, plank: 8, terra: 9, brick: 10, rug: 11, shade: 12, ember: 13, leaf: 14, picture: 15, mirror: 16, paint: 17, soot: 18, velvet: 19 };

export function makeKit() {
  let B = null; const bins = {};   // 一个袋子＝一次画完的一批
  let T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], flip = false; const st = []; let pid = 1, tint = 1;
  const grow = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; }, put3 = (a, b, c) => { const n = B.ni; if (n + 3 > B.I.length) B.I = grow(B.I); B.I[n] = a; B.I[n + 1] = b; B.I[n + 2] = c; B.ni = n + 3; };
  const k = {
    bins, warp: null,   // warp＝放好以后再推一下（叶子贴着墙弯，不会穿过墙）
    bin(name) { k.cur = name; B = bins[name] || (bins[name] = { P: new Float32Array(6144), N: new Float32Array(6144), C: new Uint8Array(6144), U: new Float32Array(4096), M: new Uint8Array(8192), I: new Uint32Array(12288), L: [], nv: 0, ni: 0 }); return B; },
    // 摆到哪：[x, y, z, 转 y, 转 x, 转 z, 缩放, 左右反]
    at([x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1, mir = 0], fn) {
      const cy = cos(ry), sy = sin(ry), cx = cos(rx), sx = sin(rx), cz = cos(rz), sz = sin(rz), q = mir ? -s : s;
      const R = [(cy * cz + sy * sx * sz) * q, cx * sz * q, (-sy * cz + cy * sx * sz) * q, (-cy * sz + sy * sx * cz) * s, cx * cz * s, (sy * sz + cy * sx * cz) * s, sy * cx * s, -sx * s, cy * cx * s];   // 三根轴（先绕 z、再绕 x、再绕 y）
      const A = T, O = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) O.push(A[r] * R[c * 3] + A[3 + r] * R[c * 3 + 1] + A[6 + r] * R[c * 3 + 2]);
      for (let r = 0; r < 3; r++) O.push(A[r] * x + A[3 + r] * y + A[6 + r] * z + A[9 + r]);
      st.push([T, flip]); T = O; if (mir) flip = !flip; fn(); [T, flip] = st.pop();
    },
    // 材质：号码、颜色、多粗糙（0 镜子～1 粉笔）、附加（各材质自己用）
    m: (code, col, rough = 0.8, aux = 0) => ({ code, c: hex(col), r: rough * 255, x: aux * 255 }),
    tint(t, fn) { const o = tint; tint = t; fn(); tint = o; },
    piece() { pid = (pid * 73 + 41) % 251; return pid; },   // 下一件：木纹、深浅换一块
    v(p, n, u, v, M, edge = -1, dark = 1) {
      const N = [T[0] * n[0] + T[3] * n[1] + T[6] * n[2], T[1] * n[0] + T[4] * n[1] + T[7] * n[2], T[2] * n[0] + T[5] * n[1] + T[8] * n[2]], l = hypot(N[0], N[1], N[2]) || 1, t = tint * dark;
      const q = B.nv++, a = q * 3, e = q * 4; if (a + 3 > B.P.length) for (const f of ['P', 'N', 'C', 'U', 'M']) B[f] = grow(B[f]);
      const P = B.P, Q = B.N, C = B.C, W = B.M; P[a] = T[0] * p[0] + T[3] * p[1] + T[6] * p[2] + T[9]; P[a + 1] = T[1] * p[0] + T[4] * p[1] + T[7] * p[2] + T[10]; P[a + 2] = T[2] * p[0] + T[5] * p[1] + T[8] * p[2] + T[11]; if (k.warp) k.warp(P, a);
      Q[a] = N[0] / l; Q[a + 1] = N[1] / l; Q[a + 2] = N[2] / l; C[a] = min(255, M.c[0] * t); C[a + 1] = min(255, M.c[1] * t); C[a + 2] = min(255, M.c[2] * t); B.U[q * 2] = u; B.U[q * 2 + 1] = v; W[e] = M.code; W[e + 1] = M.r; W[e + 2] = edge >= 0 ? edge * 255 : M.x; W[e + 3] = pid;
      return q;
    },
    tri(a, b, c) { if (flip) put3(a, c, b); else put3(a, b, c); },
    quad(a, b, c, d) { k.tri(a, b, c); k.tri(a, c, d); },
    // 照「外面在哪边」自己决定正反
    quadTo(a, b, c, d, o) {
      const P = B.P, g = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = cross(sub(g(b), g(a)), sub(g(c), g(a))), n2 = cross(sub(g(c), g(a)), sub(g(d), g(a))), O = [T[0] * o[0] + T[3] * o[1] + T[6] * o[2], T[1] * o[0] + T[4] * o[1] + T[7] * o[2], T[2] * o[0] + T[5] * o[1] + T[8] * o[2]];
      if (dot([n[0] + n2[0], n[1] + n2[1], n[2] + n2[2]], O) >= 0) { put3(a, b, c); if (c !== d) put3(a, c, d); } else { put3(a, c, b); if (c !== d) put3(a, d, c); }
    },
    // 倒角的箱子：y＝底。o：r 倒角、seg 2＝圆一点（棱边记成「磨损处」）、g 木纹顺哪根轴（预设最长边）、div 每格多大（大面要切格子，角落的暗才画得细）、skip 不画的面（'x-' 之类）
    box(M, w, h, d, x = 0, y = 0, z = 0, o = {}) {
      if (o.ry || o.rx || o.rz) return k.at([x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0], () => k.box(M, w, h, d, 0, -h / 2, 0, { ...o, ry: 0, rx: 0, rz: 0 }));
      const H = [w / 2, h / 2, d / 2], r = min(o.r ?? 0.004, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9), J = H.map((a) => a - r), c = [x, y + h / 2, z], seg = o.seg || 1, g = o.g ?? (w >= h && w >= d ? 0 : h >= d ? 1 : 2), id = k.piece(), ou = id * 0.137, ov = id * 0.071, F = {}, skip = o.skip || '';
      const uv = (ax, p) => { if (ax === g) { const a = (ax + 1) % 3, b = (ax + 2) % 3; return [ou + p[a] * 0.2, ov + p[b]]; } const b = 3 - ax - g; return [ou + p[g], ov + p[b]]; };
      const V = (ax, l, e) => { const [u, v] = uv(ax, l), n = [0, 0, 0]; n[ax] = sign(l[ax]); return k.v([c[0] + l[0], c[1] + l[1], c[2] + l[2]], n, u, v, M, e); };
      for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
        const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, no = skip.includes('xyz'[ax] + (sg > 0 ? '+' : '-')), n1 = no || !o.div ? 1 : max(1, ceil((2 * J[a1]) / o.div)), n2 = no || !o.div ? 1 : max(1, ceil((2 * J[a2]) / o.div)), G = [];
        for (let j = 0; j <= n2; j++) for (let i = 0; i <= n1; i++) { const l = [0, 0, 0]; l[ax] = sg * H[ax]; l[a1] = mix(-J[a1], J[a1], i / n1); l[a2] = mix(-J[a2], J[a2], j / n2); G.push(V(ax, l)); }
        if (!no) for (let j = 0; j < n2; j++) for (let i = 0; i < n1; i++) { const q = j * (n1 + 1) + i; if (sg > 0) k.quad(G[q], G[q + 1], G[q + n1 + 2], G[q + n1 + 1]); else k.quad(G[q], G[q + n1 + 1], G[q + n1 + 2], G[q + 1]); }
        for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { const q = [0, 0, 0]; q[ax] = sg; q[a1] = s1; q[a2] = s2; F[ax + '|' + q] = G[(s2 > 0 ? n2 * (n1 + 1) : 0) + (s1 > 0 ? n1 : 0)]; }
      }
      const E = {};
      for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const q0 = [0, 0, 0], q1 = [0, 0, 0]; q0[a] = q1[a] = sa; q0[b] = q1[b] = sb; q0[e] = -1; q1[e] = 1; const out = [0, 0, 0]; out[a] = sa; out[b] = sb;
        if (skip && (skip.includes('xyz'[a] + (sa > 0 ? '+' : '-')) || skip.includes('xyz'[b] + (sb > 0 ? '+' : '-')))) continue;
        if (seg < 2) k.quadTo(F[a + '|' + q0], F[a + '|' + q1], F[b + '|' + q1], F[b + '|' + q0], out);
        else { const mk = (q) => { const l = [0, 0, 0]; l[e] = q[e] * J[e]; l[a] = sa * (J[a] + r * 0.7071); l[b] = sb * (J[b] + r * 0.7071); const [u, v] = uv(g === a ? b : a, l); return k.v([c[0] + l[0], c[1] + l[1], c[2] + l[2]], out, u, v, M, 1); }, m0 = mk(q0), m1 = mk(q1); E[e + '|' + q0] = m0; E[e + '|' + q1] = m1; k.quadTo(F[a + '|' + q0], F[a + '|' + q1], m1, m0, out); k.quadTo(m0, m1, F[b + '|' + q1], F[b + '|' + q0], out); }
      } }
      if (!skip) for (const x1 of [-1, 1]) for (const y1 of [-1, 1]) for (const z1 of [-1, 1]) {
        const q = [x1, y1, z1], f = [0, 1, 2].map((a) => F[a + '|' + q]);
        if (seg < 2) k.quadTo(f[0], f[1], f[2], f[2], q);
        else { const l = q.map((s, a) => s * (J[a] + r * 0.577)), [u, v] = uv(0, l), m = k.v([c[0] + l[0], c[1] + l[1], c[2] + l[2]], q, u, v, M, 1), e = [0, 1, 2].map((a) => E[a + '|' + q]); for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const ed = e[3 - a - b]; k.quadTo(f[a], ed, m, m, q); k.quadTo(ed, f[b], m, m, q); } }
      }
    },
    // 车床：prof＝[[半径, 高], …] 从下到上；转折大的地方自动留棱
    lathe(M, prof, seg = 16, x = 0, y = 0, z = 0, o = {}) {   // o.sm＝中间补几个点（瓷器才圆顺）、o.cap＝封底
      if (o.sm) prof = curve(prof, o.sm).map((q) => [max(0, q[0]), q[1]]);
      const id = k.piece(), ou = id * 0.137, n = prof.length, d = [], rows = []; let s = 0; const rm = max(...prof.map((p) => p[0]));
      for (let i = 0; i < n - 1; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = hypot(a, b) || 1; d.push([b / l, -a / l, l]); }
      for (let i = 0; i < n - 1; i++) {
        const smo = (a, b) => (a && b && a[0] * b[0] + a[1] * b[1] > 0.74 ? unit([a[0] + b[0], a[1] + b[1], 0]) : null), n0 = smo(d[i - 1], d[i]) || d[i], n1 = smo(d[i], d[i + 1]) || d[i];
        rows.push([[...prof[i], n0[0], n0[1], s], [...prof[i + 1], n1[0], n1[1], (s += d[i][2])]]);
      }
      const ring = ([r, h, nr, ny, sl]) => { const out = []; for (let j = 0; j <= seg; j++) { const t = (j / seg) * 2 * PI, c = cos(t), q = sin(t); out.push(k.v([x + r * c, y + h, z + r * q], [nr * c, ny, nr * q], ou + sl, (j / seg) * 2 * PI * rm, M)); } return out; };
      let last = null, lr = null;
      for (const [a, b] of rows) { const A = lr && lr[2] === a[2] && lr[3] === a[3] ? last : ring(a), Bb = ring(b); for (let j = 0; j < seg; j++) { if (a[0] > 1e-5) k.tri(A[j], Bb[j + 1], A[j + 1]); if (b[0] > 1e-5) k.tri(A[j], Bb[j], Bb[j + 1]); } last = Bb; lr = b; }
      if (o.cap && prof[0][0] > 0) { const c = k.v([x, y + prof[0][1], z], [0, -1, 0], ou, 0, M), R = []; for (let j = 0; j <= seg; j++) { const t = (j / seg) * 2 * PI; R.push(k.v([x + prof[0][0] * cos(t), y + prof[0][1], z + prof[0][0] * sin(t)], [0, -1, 0], ou + cos(t) * 0.05, sin(t) * 0.05, M)); } for (let j = 0; j < seg; j++) k.tri(c, R[j], R[j + 1]); }
    },
    // 圆管沿着一串点走；r 可以是数字或 (0～1) 的函式；fl＝压扁 [横, 竖]；up＝压扁时哪边算「上」
    tube(M, pts, r, seg = 8, o = {}) {
      const n = pts.length, id = k.piece(), ou = id * 0.137, R = typeof r === 'function' ? r : () => r, fl = o.fl || [1, 1], rings = []; let L = 0, nr = o.up ? unit(o.up) : null;
      for (let i = 0; i < n; i++) {
        const a = pts[o.closed ? (i - 1 + n) % n : max(0, i - 1)], b = pts[o.closed ? (i + 1) % n : min(n - 1, i + 1)], t = unit(sub(b, a)); if (i) L += hypot(...sub(pts[i], pts[i - 1]));
        if (!nr) nr = abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; if (o.up) nr = unit(o.up); const q = dot(nr, t); nr = unit([nr[0] - t[0] * q, nr[1] - t[1] * q, nr[2] - t[2] * q]); const bi = cross(t, nr), rr = R(i / (n - 1)), ring = [];
        for (let j = 0; j <= seg; j++) { const h = (j / seg) * 2 * PI, c = cos(h), s = sin(h), p = pts[i]; ring.push(k.v([p[0] + (bi[0] * c * fl[0] + nr[0] * s * fl[1]) * rr, p[1] + (bi[1] * c * fl[0] + nr[1] * s * fl[1]) * rr, p[2] + (bi[2] * c * fl[0] + nr[2] * s * fl[1]) * rr], [bi[0] * c / fl[0] + nr[0] * s / fl[1], bi[1] * c / fl[0] + nr[1] * s / fl[1], bi[2] * c / fl[0] + nr[2] * s / fl[1]], ou + L, (j / seg) * 2 * PI * max(rr, 0.004), M)); }
        rings.push(ring);
      }
      const m = o.closed ? n : n - 1; for (let i = 0; i < m; i++) { const A = rings[i], C = rings[(i + 1) % n]; for (let j = 0; j < seg; j++) k.quad(A[j], C[j], C[j + 1], A[j + 1]); }
      if (o.cap) for (const [i, s] of [[0, -1], [n - 1, 1]]) { const a = pts[i], b = pts[i ? i - 1 : 1], t = unit(sub(a, b)), rr = R(i ? 1 : 0), ring = rings[i], c = k.v([a[0] + t[0] * rr * 0.4, a[1] + t[1] * rr * 0.4, a[2] + t[2] * rr * 0.4], t, ou, 0, M); for (let j = 0; j < seg; j++) if (s < 0) k.tri(ring[j], ring[j + 1], c); else k.tri(ring[j + 1], ring[j], c); }
    },
    // 方料沿着一串点走（椅背、弯腿、扶手、撑脚）：pts＝[[x, y, z, 宽, 厚], …]；A＝宽的方向；r＝倒角
    bar(M, pts, A = [1, 0, 0], o = {}) {
      const n = pts.length, id = k.piece(), ou = id * 0.137, ov = id * 0.071, rings = []; let L = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i], t = unit(sub(pts[min(n - 1, i + 1)], pts[max(0, i - 1)])), q = dot(A, t), a = unit([A[0] - t[0] * q, A[1] - t[1] * q, A[2] - t[2] * q]), b = cross(t, a), hw = p[3] / 2, hd = p[4] / 2, r = min(o.r ?? 0.005, hw * 0.8, hd * 0.8); if (i) L += hypot(...sub(p, pts[i - 1]));
        const ring = [], V = (x, y, nx, ny) => ring.push(k.v([p[0] + a[0] * x + b[0] * y, p[1] + a[1] * x + b[1] * y, p[2] + a[2] * x + b[2] * y], [a[0] * nx + b[0] * ny, a[1] * nx + b[1] * ny, a[2] * nx + b[2] * ny], ou + L, ov + (ny ? x : y + hw), M));
        V(hw, -(hd - r), 1, 0); V(hw, hd - r, 1, 0); V(hw - r, hd, 0, 1); V(-(hw - r), hd, 0, 1); V(-hw, hd - r, -1, 0); V(-hw, -(hd - r), -1, 0); V(-(hw - r), -hd, 0, -1); V(hw - r, -hd, 0, -1); rings.push(ring);
      }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < 8; j++) k.quad(rings[i][j], rings[i][(j + 1) % 8], rings[i + 1][(j + 1) % 8], rings[i + 1][j]);
      for (const i of [0, n - 1]) { const p = pts[i], q = pts[i ? n - 2 : 1], t = unit(sub(p, q)), c = rings[i].map((r) => { const P = B.P; return [P[r * 3], P[r * 3 + 1], P[r * 3 + 2]]; }); const sT = T, sf = flip, Tn = [sT[0] * t[0] + sT[3] * t[1] + sT[6] * t[2], sT[1] * t[0] + sT[4] * t[1] + sT[7] * t[2], sT[2] * t[0] + sT[5] * t[1] + sT[8] * t[2]]; T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; flip = false; const R = c.map((w, j) => k.v(w, Tn, ou + (j % 3) * 0.01, ov + j * 0.01, M)); for (let j = 1; j < 7; j++) k.quadTo(R[0], R[j], R[j + 1], R[j + 1], Tn); T = sT; flip = sf; }
    },
    // 线条（踢脚、画框、柜门边）：pts 在同一个平面里走，nn＝那个平面朝外的方向；prof＝[[往左多远, 往外多高], …]；转角 45 度接
    mold(M, pts, nn, prof, closed = false) {
      const n = pts.length, id = k.piece(), ou = id * 0.137, m = closed ? n : n - 1, off = (i) => cross(nn, unit(sub(pts[(i + 1) % n], pts[i]))), mit = pts.map((_, i) => { const a = closed || i > 0 ? off((i - 1 + n) % n) : null, b = closed || i < n - 1 ? off(i) : null; if (!a) return b; if (!b) return a; const q = 1 + dot(a, b); return [(a[0] + b[0]) / q, (a[1] + b[1]) / q, (a[2] + b[2]) / q]; });
      const S = []; let pl = 0; for (let j = 0; j < prof.length - 1; j++) { const a = prof[j + 1][0] - prof[j][0], b = prof[j + 1][1] - prof[j][1], l = hypot(a, b) || 1; S.push([-b / l, a / l, pl, (pl += l)]); }
      const nrm = (j, e) => { const s = S[j], q = S[j + e]; return q && s[0] * q[0] + s[1] * q[1] > 0.7 ? unit([s[0] + q[0], s[1] + q[1], 0]) : s; };
      for (let i = 0; i < m; i++) {
        const A = pts[i], Bp = pts[(i + 1) % n], o = off(i), ma = mit[i], mb = mit[(i + 1) % n], L = hypot(...sub(Bp, A)), t = unit(sub(Bp, A));
        const P = (b, mm, [a, h]) => [b[0] + mm[0] * a + nn[0] * h, b[1] + mm[1] * a + nn[1] * h, b[2] + mm[2] * a + nn[2] * h];
        for (let j = 0; j < S.length; j++) { const n0 = nrm(j, -1), n1 = nrm(j, 1), w = (q) => [o[0] * q[0] + nn[0] * q[1], o[1] * q[0] + nn[1] * q[1], o[2] * q[0] + nn[2] * q[1]], p0 = P(A, ma, prof[j]), p1 = P(Bp, mb, prof[j]), p2 = P(Bp, mb, prof[j + 1]), p3 = P(A, ma, prof[j + 1]), us = (p) => ou + i * 0.37 + dot(sub(p, A), t);
          k.quad(k.v(p0, w(n0), us(p0), S[j][2], M), k.v(p1, w(n0), us(p1), S[j][2], M), k.v(p2, w(n1), us(p2), S[j][3], M), k.v(p3, w(n1), us(p3), S[j][3], M)); }
      }
    },
    // 一张面：f(u, v) → [x, y, z]，u v 从 0 到 1；o：cu 左右接起来、two 背面也画（厚 t）、uv [几米, 几米]、e(u,v) 附加值、dk(u,v) 深浅
    surf(M, nu, nv, f, o = {}) {
      const G = [], id = k.piece(), ou = id * 0.137, S = o.uv || [1, 1]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(f(i / nu, j / nv));
      const g = (i, j) => G[j * (nu + 1) + i], w = nu + 1, nor = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = o.cu ? g(i === 0 ? nu - 1 : i - 1, j) : g(max(0, i - 1), j), b = o.cu ? g(i === nu ? 1 : i + 1, j) : g(min(nu, i + 1), j), c = g(i, max(0, j - 1)), d = g(i, min(nv, j + 1)); let n = cross(sub(b, a), sub(d, c)); if (hypot(...n) < 1e-12) n = o.pole ? o.pole : [0, 1, 0]; nor.push(unit(n)); }
      const put = (sg, t) => { const R = G.map((p, q) => { const i = q % w, j = (q / w) | 0, n = nor[q]; return k.v([p[0] - n[0] * t, p[1] - n[1] * t, p[2] - n[2] * t], [n[0] * sg, n[1] * sg, n[2] * sg], ou + (i / nu) * S[0], (j / nv) * S[1], M, o.e ? o.e(i / nu, j / nv) : -1, o.dk ? o.dk(i / nu, j / nv) : 1); }); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * w + i; if (sg > 0) k.quad(R[q], R[q + 1], R[q + w + 1], R[q + w]); else k.quad(R[q], R[q + w], R[q + w + 1], R[q + 1]); } };
      put(1, 0); if (o.two) put(-1, o.t ?? 0.002); return G;
    },
    // 靠垫 / 枕头：宽 w、厚 h、深 d；p 越大越方（2.2 枕头、7 坐垫）；pin＝四边往里收；top(x, z) / bot＝上下面的起伏；pipe＝[[在哪一圈 0～1, 半径, 上下], …] 包边的滚条
    cush(M, w, h, d, o = {}) {
      const p = o.p || 3, pin = o.pin || 0, n = o.n || 26, m = o.m || n, q = o.q || 0.5, S = (u, v, s) => { const x = (w / 2) * u * (1 - pin * (1 - v * v) * u * u), z = (d / 2) * v * (1 - pin * (1 - u * u) * v * v), y = (h / 2) * pow(max(0, 1 - pow(abs(u), p)), q) * pow(max(0, 1 - pow(abs(v), p)), q); return [x, s * y + (s > 0 ? (o.top ? o.top(x, z) * ss(1, 0.86, max(abs(u), abs(v))) : 0) : o.bot ? o.bot(x, z) * ss(1, 0.86, max(abs(u), abs(v))) : 0), z]; };
      const wr = (t) => { const a = t * 2 - 1; return sign(a) * (1 - pow(1 - abs(a), 1.7)); };
      k.surf(M, n, m, (u, v) => S(wr(u), wr(1 - v), 1), { uv: [w, d] }); if (!o.flat) k.surf(M, o.nb || (n >> 1), o.nb || (m >> 1), (u, v) => S(wr(u), wr(v), -1), { uv: [w, d] });
      for (const [c, r, s, MP] of o.pipe || []) { const R = [], N = o.np || 18; for (let e = 0; e < 4; e++) for (let i = 0; i < N; i++) { const a = wr(i / N), [u, v] = [[a, -1], [1, a], [-a, 1], [-1, -a]][e]; R.push(S(u * c, v * c, s)); } k.tube(MP || M, R, r, 5, { closed: true }); }
    },
    // 平的圆板（木纹是直的，不会像太阳一样放射）
    disc(M, r, x, y, z, seg = 40, rings = 7) { const id = k.piece(), R = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const a = (i / seg) * 2 * PI, q = (j / rings) * r; R.push(k.v([x + q * cos(a), y, z + q * sin(a)], [0, 1, 0], id * 0.137 + q * cos(a), id * 0.07 + q * sin(a), M)); } for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const q = j * (seg + 1) + i; k.quad(R[q], R[q + 1], R[q + seg + 2], R[q + seg + 1]); } },
    // 长椭圆的球（水果、把手头）
    ball(M, r, x, y, z, o = {}) { const n = o.n || 14, m = o.m || 9, s = o.s || [1, 1, 1]; k.surf(M, n, m, (u, v) => { const a = -u * 2 * PI, b = (v - 0.5) * PI, e = o.f ? o.f(a, b) : 1; return [x + cos(a) * cos(b) * r * s[0] * e, y + sin(b) * r * s[1] * e, z + sin(a) * cos(b) * r * s[2] * e]; }, { cu: 1, uv: [r * 6, r * 3], pole: [0, 1, 0] }); },
  };
  return k;
}
