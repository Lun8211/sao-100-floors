// rockcarve.js — 第 61 层 八座无名小岛的岩石（2026-12-29）
//   跟針葉島的断崖同一套雕法（concarve.js）：先写「离表面几米」的算式，再在上面铺网格。形状全部照 rockplan.js 的图纸
//   · 一座岛切成 24 米一块。远的整座一份（3 米一格）、靠近换 0.95 米一格、贴近再换 0.38 米一格；块跟块之间多铺一米，粗细混着放也不会有缝
//   · 玄武岩柱（e）不用雕：一根根六角柱直接排，边才利
//   · 在另外一条线（Worker）算，主程式不用停；那条线开不起来 → 回主程式自己一次五毫秒慢慢算。这个档自己就是那条线的程式（最下面），所以不能引用 three
import { carveRock, stoneShape, n3, h3, chip, scoop } from './concarve.js';
import { RK, at, fields, look, stackR, stones, toL, turf } from './rockplan.js';
import { noise2 } from './dmath.js';

const { PI, abs, atan2, ceil, cos, floor, hypot, max, min, pow, round, sin, sqrt } = Math, TAU = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const BLK = 24, GRID = { vfar: 6.2, far: 3.0, mid: 0.95, fine: 0.38 }, isFar = (l) => l === 'far' || l === 'vfar';
const DIRS = Array.from({ length: 10 }, (_, k) => [cos((k / 10) * TAU + 0.2), sin((k / 10) * TAU + 0.2)]), STEP = [2, 4.5, 9, 18];

const turnM = (o) => { const c = cos(o.yaw), s = sin(o.yaw), a = cos(o.tilt || 0), b = sin(o.tilt || 0); return [c, 0, s, 0, s * b, a, -c * b, 0, -s * a, b, c * a, 0, 0, 0, 0, 1]; };   // 石头怎么转（列在前）
const stoneF = (o, dip) => o.F || (o.F = stoneShape(o, dip, turnM(o)));
const slopeN = (F) => { if (F.N) return F.N; const n = F.n, N = new Float32Array(n * n).fill(1), T = F.T; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; N[k] = 1 / hypot(1, (T[k + 1] - T[k - 1]) / 2, (T[k + n] - T[k - n]) / 2); } return (F.N = N); };

// 这一块范围里的岩石：回 { f, box, skip }；没有石头回 null
export function isleShape(D, bx, small) {   // bx＝[x0, z0, x1, z1]；small＝这么小的石头就不做（远的那份）
  const F = fields(D), N = slopeN(F), dip = D.dip, E = [], c = [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2], hr = hypot(bx[2] - bx[0], bx[3] - bx[1]) / 2; let top = -9, body = false;
  if (!D.col) for (let z = floor(bx[1]); z <= bx[3] + 1; z++) for (let x = floor(bx[0]); x <= bx[2] + 1; x++) { const i = round(x - D.x) + F.r, j = round(z - D.z) + F.r; if (i < 0 || j < 0 || i >= F.n || j >= F.n) continue; const k = j * F.n + i; if (F.M[k] < 12 && F.T[k] > F.G[k] - 2.0 && (F.T[k] > 0.6)) { body = true; top = max(top, F.T[k]); } }
  for (const S of D.st) { const [x, z] = at(D, S.s, S.t), r = S.r * 1.5 + 3; if (hypot(x - c[0], z - c[1]) < r + hr + 2 + 0.07 * S.h) { E.push({ ...S, x, z, lx: (h3(S.r * 10 | 0, 3, 1) - 0.5) * 0.10 * S.h, lz: (h3(S.r * 10 | 0, 5, 1) - 0.5) * 0.10 * S.h, R2: r * r, q: h3(S.h | 0, 7, 2) * 50 }); top = max(top, S.h + 1.5); } }
  let B = D.limb; if (B) { const [x, z] = at(D, B.s, (B.t0 + B.t1) / 2); if (hypot(x - c[0], z - c[1]) > hr + (B.t1 - B.t0) / 2 + B.a + 9) B = null; else top = max(top, B.h0 + 2.5); }
  const S = stones(D).filter((o) => { const m = max(...o.r); return m >= small && o.x > bx[0] - m * 1.3 && o.x < bx[2] + m * 1.3 && o.z > bx[1] - m * 1.3 && o.z < bx[3] + m * 1.3; }).map((o) => { const q = stoneF(o, dip); top = max(top, q.box[4]); return q; });
  if (!body && !E.length && !B && !S.length) return null; const big = body || E.length || B;
  let wh = 0, nx = 0, nz = 0, eh = 0;   // 最近的那一面：0 不投影、1 直立的面（朝 nx nz、离 eh 米）、2 顶面（离 eh 米）、3 岛身的直立面（朝哪边要再算）
  const base = (x, y, z) => {   // 还没雕花的大形
    const wx = x + 2.8 * (n3(x * 0.075, y * 0.05, z * 0.075) - 0.5), wz = z + 2.8 * (n3(x * 0.075 + 40, y * 0.05, z * 0.075) - 0.5), nt = ss(-1.6, -0.1, y) * (1 - ss(1.0, 3.4, y)); let d = 99; wh = 0;
    if (body) { const T = look(D, F, F.T, x, z), m = look(D, F, F.M, wx, wz), h = max(1, T); let e = m - min(5, 0.11 * max(0, h - y)) - 1.1 + nt * 1.2 - cl(3.4 * chip(x * 0.068 + 3, y * 0.024, z * 0.068), -1.7, 1.7) * ss(0, 6, h); const v = (y - T) * look(D, F, N, x, z); if (e > v) { wh = 3; eh = e; } else { wh = 2; eh = y - T; e = v; } d = e; }
    for (const q of E) {
      const ty = cl(y / q.h), dx = wx - q.x - q.lx * ty * ty, dz = wz - q.z - q.lz * ty * ty, d2 = dx * dx + dz * dz; if (d2 > q.R2) { const l = sqrt(d2) - q.r * 1.5; if (l < d) d = l; continue; } const l = sqrt(d2), [u, v] = toLv(D, dx, dz), r0 = stackR(q, atan2(v, u)), pr = q.un ? (1 - q.un * ss(-3, 0.6, y) * (1 - ss(1.8, 1.8 + 0.42 * q.h, y))) * mix(1.0, 0.92, ty) : mix(1.30, q.land ? 0.97 : 0.80, pow(ty, 0.75));
      let e = l - r0 * pr * (1 - 0.10 * nt); const e0 = e; if (q.land) e = max(e, y - (q.h + mix(-1.7, 0.2 + 1.5 * noise2(x * 0.17 + q.q, z * 0.17, 71), ss(0.52, 0.80, l / r0)))); else { e = max(e, y - q.h); const k = 0.55 + 0.35 * n3(dx * 0.3 + q.q, 4, dz * 0.3); e = max(e, (l * k + (y - q.h) * 0.75 - r0 * 0.34)); } if (e < d) { d = e; if (e === e0) { wh = 1; nx = dx / (l || 1); nz = dz / (l || 1); } else { wh = q.land ? 2 : 0; } eh = e; }
    }
    if (B) { const [s, t] = toL(D, wx, wz), u = (t - B.t0) / (B.t1 - B.t0), th = B.a * (1 + 0.16 * sin(t * 0.21) - 0.16 * (1 - abs(u * 2 - 1))), e1 = abs(s - B.s - 2.5 * sin(t * 0.09)) - th - 0.06 * max(0, 24 - y), e2 = t - B.t1 - 0.10 * max(0, 24 - y), e3 = B.t0 - t, q = hypot((t - B.ot) / B.ow, (y + 1) / B.oh), e4 = (1 - q) * B.ow * 0.9, tp = mix(B.h0, B.h1, u) + 2.2 * (noise2(x * 0.12, z * 0.12, 72) - 0.5) - 3.2 * ss(0.25, 0.5, u) * (1 - ss(0.6, 0.85, u)); const e = max(e1, e2, e3, e4, y - tp); if (e < d) { d = e; eh = e; if (e === e1) { const g = s > B.s ? 1 : -1; wh = 1; nx = D.ca * g; nz = D.sa * g; } else if (e === e2) { wh = 1; nx = -D.sa; nz = D.ca; } else wh = e === y - tp ? 2 : 0; } }
    return d;
  };
  const f = (x, y, z, lite) => {
    let d = big ? base(x, y, z) : 99;
    if (d < 3 && d > -2.8) {
      const X = x, Y = y, Z = z; if (wh === 3) { const a = look(D, F, F.M, x + 1.5, z) - look(D, F, F.M, x - 1.5, z), c = look(D, F, F.M, x, z + 1.5) - look(D, F, F.M, x, z - 1.5), l = hypot(a, c) || 1; nx = a / l; nz = c / l; } if (wh === 1 || wh === 3) { x -= nx * eh; z -= nz * eh; } else if (wh === 2) y -= eh;   // 投影到表面
      const w = 2.2 * (n3(x * 0.06, y * 0.06, z * 0.06) - 0.5), l0 = y - dip[0] * (x - D.x) - dip[1] * (z - D.z) + w, ly = (l0 + 2.6 * sin(l0 * 0.41) + 1.1 * sin(l0 * 1.13 + 2)) / 4.4, a = floor(ly), r = ly - a, e = min(r, 1 - r) * 4, th = h3(a, 1, 5), k = ss(0.36, 0.62, n3(x * 0.07 + 7, y * 0.05, z * 0.07));
      const jt = (0.35 + 0.65 * k) * (1.3 * (h3(a, 7, 3) - 0.5) + 0.8 * (n3(x * 0.10, a * 3.7, z * 0.10) - 0.5));
      let q = jt + 2.1 * chip(x * 0.155 + 3, y * 0.062, z * 0.155) + 0.80 * chip((x + w) * 0.32, y * 0.16 + 5, (z - w) * 0.32) + 0.85 * scoop(x * 0.36 + 7, y * 0.21, z * 0.36) + 0.46 * scoop(x * 0.78, y * 0.50, z * 0.78 + 9) - k * (0.05 + 0.26 * th * th) * (1 - ss(0.03, 0.24, e)); if (!lite) q += 0.30 * scoop(x * 1.7, y * 1.2, z * 1.7 + 31) + 0.04 * (n3(x * 2.3, y * 2.3, z * 2.3) - 0.5);
      q = 2.0 * Math.tanh(q / 2.0) * (d > 1.5 ? 1 - ss(1.8, 2.9, d) : d < -1.4 ? 1 - ss(-1.7, -2.7, d) : 1); d = (d - q) * 0.86; x = X; y = Y; z = Z;   // 一阶最多两米，离表面越远收得越小：不会撕出破洞、浮在空中的碎片
    }
    for (const o of S) { const b = o.box, l = max(b[0] - x, x - b[3], b[1] - y, y - b[4], b[2] - z, z - b[5]); if (l > 0.6) { if (l < d) d = l; continue; } const e = o.f(x, y, z, lite); if (e < d) d = e; }
    return d;
  };
  return { f, box: [bx[0], -3.4, bx[1], bx[2], top + 2.4, bx[3]], skip: 4.6 };   // 跳过要宽一点：大崩落面一阶差一两米，太贪心会破洞
}
const toLv = (D, dx, dz) => [dx * D.ca + dz * D.sa, dz * D.ca - dx * D.sa];

// ───────── 玄武岩柱（e）─────────
//   一格一根六角柱，顶高照地形、一阶一阶（每根再高低差一点）；只画露出来的侧面。lv：far 粗的、mid 没有倒角、fine 有倒角
const COLS = new Map();
function cols(D, r) {   // 每根石柱多高（记着）：回 { H 高度, TF 这里是草地, w, pos }
  const id = D.k + r; let q = COLS.get(id); if (q) return q; const F = fields(D), w = r * sqrt(3), H = new Map(), TF = new Set(), key = (i, j) => (i + 512) * 1024 + j + 512, R = ceil((D.R * 1.35) / w) + 2, pos = (i, j) => [D.x + w * (i + (j & 1) / 2), D.z + r * 1.5 * j];
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const [x, z] = pos(i, j), g = look(D, F, F.G, x, z); if (g < -2.6) continue; const u = h3(i, j, 9), v = h3(i, j, 21), big = noise2(x * 0.10, z * 0.10, 165), grass = turf(D, F, x, z); let y = floor((g + 1.8 * (big - 0.3)) / 0.55) * 0.55 + 0.55 * (u < 0.22 ? 1 : u > 0.84 ? -1 : u > 0.80 ? 2 : 0) + 0.16 * (v - 0.5) - 0.3; y = mix(y, g - 1.1, grass > 0.5 ? 1 : 0); H.set(key(i, j), y); if (grass > 0.5) TF.add(key(i, j)); }
  q = { H, TF, w, key, pos }; COLS.set(id, q); return q;
}
// (x, z) 那里那根石柱的顶多高（草地底下的也算，比草地低）；没有石柱回 null
export function colTop(D, x, z) { const r = 0.98, { H, w, key, pos } = cols(D, r), j0 = round((z - D.z) / (r * 1.5)); let b = 9, k = -1; for (let j = j0 - 1; j <= j0 + 1; j++) { const i0 = round((x - D.x) / w - (j & 1) / 2); for (let i = i0 - 1; i <= i0 + 1; i++) { const [a, c] = pos(i, j), d = hypot(a - x, c - z); if (d < b) { b = d; k = key(i, j); } } } return k < 0 || !H.has(k) ? null : H.get(k); }
function basalt(D, lv) {
  const F = fields(D), r = lv === 'vfar' ? 3.4 : lv === 'far' ? 1.9 : 0.98, b = { p: [], n: [], i: [], w: [], c: [], g: [], a: [] }, { H, TF, key, pos } = cols(D, r); void F;
  const NB = (j) => (j & 1 ? [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]] : [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]]);
  const V = (x, y, z, nx, ny, nz, a, c) => { b.p.push(x, y, z); b.n.push(nx, ny, nz); b.a.push(a); b.c.push(c); b.w.push(0); return b.p.length / 3 - 1; };
  for (const [k, y] of H) {
    const i = (k >> 10) - 512, j = (k & 1023) - 512, [x, z] = pos(i, j); if (TF.has(k)) continue; const nb = NB(j), hy = nb.map(([a, c]) => H.get(key(i + a, j + c)) ?? -3.2), tx = (h3(i, j, 31) - 0.5) * 0.10, tz = (h3(i, j, 33) - 0.5) * 0.10, sh = 1.002, C = [], up = hy.reduce((q, h) => q + cl((h - y) / 1.8), 0) / 6, ao = mix(1.12, 0.50, up) * (0.90 + 0.18 * h3(i, j, 37)), bv = lv === 'fine' ? 0.10 : 0, yo = (px, pz) => y + px * tx + pz * tz;
    for (let q = 0; q < 6; q++) { const a = ((q - 0.5) * PI) / 3; C.push([cos(a) * r * sh, sin(a) * r * sh]); }   // 第 q 个角；第 q 条边（q、q+1 之间）朝第 q 个邻居
    const l = 1 / hypot(tx, 1, tz), m = V(x, yo(0, 0) + (isFar(lv) ? 0 : -0.05 * h3(i, j, 39)), z, -tx * l, l, -tz * l, ao, 0.5), T = C.map(([a, c]) => { const e = 1 - bv / r; return V(x + a * e, yo(a, c), z + c * e, -tx * l, l, -tz * l, ao * 0.95, bv ? 0.62 : 0.5); }); for (let q = 0; q < 6; q++) b.i.push(m, T[(q + 1) % 6], T[q]);
    for (let q = 0; q < 6; q++) {
      const p = C[q], o = C[(q + 1) % 6], a = (q * PI) / 3, nx = cos(a), nz = sin(a), lo = max(-3.2, hy[q] - 0.25), y0 = yo(p[0], p[1]) - bv, y1 = yo(o[0], o[1]) - bv;
      if (bv) { const e = 0.72, A = V(x + p[0], y0, z + p[1], nx * e, 0.69, nz * e, ao, 0.8), B = V(x + o[0], y1, z + o[1], nx * e, 0.69, nz * e, ao, 0.8); b.i.push(T[q], T[(q + 1) % 6], B, T[q], B, A); }
      if (y0 - lo < 0.04) continue; const n = isFar(lv) ? 1 : min(6, max(1, round((y0 - lo) / 2.6))); let P = null; for (let e = 0; e <= n; e++) { const f = e / n, k2 = mix(ao * 0.95, 0.46, ss(0, 1.5, (y0 - lo) * f - max(0, y0 - lo - 2.2))), sf = 1 + (e && e < n ? 0.03 * (h3(i * 7 + q, j, e) - 0.5) : 0), A = V(x + p[0] * sf, mix(y0, lo, f), z + p[1] * sf, nx, 0.05, nz, k2, 0.5), B = V(x + o[0] * sf, mix(y1, lo, f), z + o[1] * sf, nx, 0.05, nz, k2, 0.5); if (P) b.i.push(P[0], P[1], B, P[0], B, A); P = [A, B]; }
    }
  }
  return b;
}

// ───────── 一件工作：{ k 哪座岛, lv, bx 哪一块（far 不用给） } → 顶点、法线、颜色、编号、浪花 ─────────
function sift(b, G) {   // 三个角都在地底下的三角形不要，顶点重新编号
  const n = b.p.length / 3, U = new Uint8Array(n), W = new Int32Array(n).fill(-1), I = []; for (let v = 0; v < n; v++) U[v] = b.p[v * 3 + 1] < G(b.p[v * 3], b.p[v * 3 + 2]) - 0.12 ? 1 : 0; let c = 0;
  for (let i = 0; i < b.i.length; i += 3) { const T = [b.i[i], b.i[i + 1], b.i[i + 2]]; if (U[T[0]] && U[T[1]] && U[T[2]]) continue; for (const v of T) { if (W[v] < 0) W[v] = c++; I.push(W[v]); } }
  const p = new Array(c * 3), m = new Array(c * 3), w = new Array(c), k = new Array(c); for (let v = 0; v < n; v++) { const q = W[v]; if (q < 0) continue; for (let a = 0; a < 3; a++) { p[q * 3 + a] = b.p[v * 3 + a]; m[q * 3 + a] = b.n[v * 3 + a]; } w[q] = b.w[v]; k[q] = b.c[v]; } b.p = p; b.n = m; b.w = w; b.c = k; b.i = I;
}
function loose(b, G, bx, few) {
  const n = b.p.length / 3, U = new Int32Array(n), up = (v) => { while (U[v] !== v) v = U[v] = U[U[v]]; return v; }; for (let v = 0; v < n; v++) U[v] = v; for (let i = 0; i < b.i.length; i += 3) { const a = up(b.i[i]); U[up(b.i[i + 1])] = a; U[up(b.i[i + 2])] = a; }
  const N = new Int32Array(n), K = new Uint8Array(n); for (let v = 0; v < n; v++) { const r = up(v), x = b.p[v * 3], y = b.p[v * 3 + 1], z = b.p[v * 3 + 2]; N[r]++; if (y < 0.6 || y < G(x, z) + 0.35 || x < bx[0] + 1.6 || x > bx[2] - 1.6 || z < bx[1] + 1.6 || z > bx[3] - 1.6) K[r] = 1; }
  const I = []; for (let i = 0; i < b.i.length; i += 3) { const r = up(b.i[i]); if (N[r] < few && !K[r]) continue; I.push(b.i[i], b.i[i + 1], b.i[i + 2]); } b.i = I;
}
export function* rockJob(q) {
  if (q.lv === 'plan') { const D = RK[q.k]; stones(D); const { r, n, M, T, G, H, K, C } = fields(D); yield; return { B: blocks(q.k), F: { r, n, M: M.slice(), T: T.slice(), G: G.slice(), H: H.slice(), K: K.slice(), C: C.slice() } }; }
  const D = RK[q.k], F = fields(D), e = GRID[q.lv], b = { p: [], n: [], i: [], w: [], c: [] }, G = (x, z) => look(D, F, F.C, x, z), al = (v) => floor(v / e) * e, r = D.R * 1.42; yield;
  const bx = isFar(q.lv) ? [al(D.x - r), al(D.z - r), D.x + r, D.z + r] : [al(q.bx[0] - 1), al(q.bx[1] - 1), al(q.bx[2] + 1) + e, al(q.bx[3] + 1) + e];
  const S = isleShape(D, bx, q.lv === 'vfar' ? 4.5 : q.lv === 'far' ? 2.6 : q.lv === 'mid' ? 1.15 : 0.5); if (S) { yield* carveRock(S, e, G, b, 0); sift(b, G); yield; loose(b, G, bx, q.lv === 'fine' ? 1400 : q.lv === 'mid' ? 260 : 60); yield; }
  const n0 = b.p.length / 3, hi = (x, z) => { const i = round(x - D.x) + F.r, j = round(z - D.z) + F.r; return i < 0 || j < 0 || i >= F.n || j >= F.n ? -40 : F.H[j * F.n + i]; }, C0 = new Uint8Array(n0 * 3);
  for (let v = 0; v < n0; v++) {   // 顶点颜色：红＝看得到几成天 × 缝里多暗、绿＝离地多高、蓝＝多凸（跟 conrock.js 的 tint 同一套）
    const k = v * 3, nx = b.n[k], ny = b.n[k + 1], nz = b.n[k + 2], X = b.p[k], Y = b.p[k + 1], Z = b.p[k + 2], x = X + nx * 2.4, y = Y + ny * 0.6 + 0.6, z = Z + nz * 2.4; let W = 0, A = 0;
    for (const [dx, dz] of DIRS) { const w = max(0, 0.42 * ny + 0.42 + (nx * dx + nz * dz) * 0.95); if (w <= 0) continue; let m = 0; for (const d of STEP) { const h = hi(x + dx * d, z + dz * d) - y; if (h > 0) { const s = h / sqrt(h * h + d * d); if (s > m) m = s; } } W += w; A += w * (1 - m); }
    let o = 0; if (!isFar(q.lv)) for (const [d, w] of [[0.7, 0.42], [1.7, 0.34], [3.4, 0.24]]) o += w * cl((d - S.f(X + nx * d, Y + ny * d + d * 0.25, Z + nz * d, true) * 1.12) / d);
    C0[k] = round(69 * mix(0.46, 1.16, pow(W ? A / W : 0.4, 0.8) * (1 - 0.46 * o))); C0[k + 1] = round(69 * cl((Y - G(X, Z)) / 1.5)); C0[k + 2] = round(138 * cl(b.c[v])); if (v % 160 === 159) yield;
  }
  const fp = [], fu = []; if (q.lv === 'mid') for (let i = 0; i < b.i.length; i += 3) {   // 浪花带子（跟 concliff.js 同一套）
    const E = []; for (let k = 0; k < 3; k++) { const a = b.i[i + k] * 3, c = b.i[i + (k + 1) % 3] * 3, ya = b.p[a + 1] - 0.12, yc = b.p[c + 1] - 0.12; if (ya < 0 === yc < 0) continue; const t = ya / (ya - yc), nx = mix(b.n[a], b.n[c], t), nz = mix(b.n[a + 2], b.n[c + 2], t), l = sqrt(nx * nx + nz * nz); if (l < 0.2) break; E.push([mix(b.p[a], b.p[c], t), mix(b.p[a + 2], b.p[c + 2], t), nx / l, nz / l]); } if (E.length !== 2 || G(E[0][0], E[0][1]) > 0.6 || E[0][0] < q.bx[0] || E[0][0] > q.bx[2] || E[0][1] < q.bx[1] || E[0][1] > q.bx[3]) continue;
    if (D.k === 'h' && hypot(E[0][0] - D.x, E[0][1] - D.z) < 47) continue;   /* 窄水道里风平浪静，不铺浪花 */ const w = (s) => (1.6 + 0.9 * sin(s[0] * 0.31 + s[1] * 0.17) + 0.6 * sin(s[0] * 0.83 - s[1] * 0.71)), V = E.flatMap((s) => [[s[0] - s[2] * 0.5, s[1] - s[3] * 0.5, 0], [s[0] + s[2] * w(s), s[1] + s[3] * w(s), 1]]); for (const k of [0, 1, 2, 2, 1, 3]) { fp.push(V[k][0], 0.14, V[k][1]); fu.push(V[k][2]); }
  }
  let C = C0; if (D.col && q.col !== false && (isFar(q.lv) || q.col)) { const B = basalt(D, q.lv), n = B.p.length / 3, o = n0; C = new Uint8Array((n0 + n) * 3); C.set(C0); for (let v = 0; v < n; v++) { const k = (n0 + v) * 3; C[k] = round(69 * B.a[v]); C[k + 1] = 69; C[k + 2] = round(138 * B.c[v]); } for (const v of B.p) b.p.push(v); for (const v of B.n) b.n.push(v); for (const v of B.i) b.i.push(v + o); }
  const n = b.p.length / 3, nn = new Int16Array(n * 3); for (let i = 0; i < nn.length; i++) nn[i] = b.n[i] * 32767; return { p: Float32Array.from(b.p), n: nn, c: C, i: n > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), fp: Float32Array.from(fp), fu: Float32Array.from(fu) };
}
// 这座岛有石头的那几块（24 米一块）：[x0, z0, x1, z1, 顶多高]
export function blocks(k) {
  const D = RK[k], F = fields(D), L = [], r = D.R * 1.42, S = stones(D); for (let z = floor((D.z - r) / BLK) * BLK; z < D.z + r; z += BLK) for (let x = floor((D.x - r) / BLK) * BLK; x < D.x + r; x += BLK) {
    let hit = S.some((o) => { const m = o.r[0] * 1.2; return o.x > x - m && o.x < x + BLK + m && o.z > z - m && o.z < z + BLK + m; }), top = 3; for (let v = z; v < z + BLK; v += 2) for (let u = x; u < x + BLK; u += 2) { const i = round(u - D.x) + F.r, j = round(v - D.z) + F.r; if (i < 0 || j < 0 || i >= F.n || j >= F.n) continue; const q = j * F.n + i; top = max(top, F.H[q]); if (!D.col && F.M[q] < 11 && F.T[q] > F.G[q] - 1.6 && F.T[q] > 0.6) hit = true; }
    for (const s of D.st) { const [X, Z] = at(D, s.s, s.t); if (hypot(max(0, abs(X - x - BLK / 2) - BLK / 2), max(0, abs(Z - z - BLK / 2) - BLK / 2)) < s.r * 1.35 + 3 + 0.07 * s.h) hit = true; } if (D.limb) for (let t = D.limb.t0; t <= D.limb.t1 + 8; t += 3) for (const s of [-1.8, -1, 0, 1, 1.8]) { const [X, Z] = at(D, D.limb.s + s * D.limb.a, t); if (X > x && X < x + BLK && Z > z && Z < z + BLK) hit = true; } if (hit) L.push([x, z, x + BLK, z + BLK, top]);
  } return L;
}
// ───────── 主程式叫的 ─────────
let LINE = null, no = 0, bye = 0, dead = false; const wait = new Map();
const idle = () => { clearTimeout(bye); bye = setTimeout(() => { if (LINE && !wait.size) { LINE.terminate(); LINE = null; } }, 20000); };   // 二十秒没事就关掉
const lost = () => { dead = true; if (LINE) LINE.terminate(); LINE = null; for (const [n, q] of wait) { wait.delete(n); q(null); } };
export async function rockGeo(q, rest) {
  if (!dead && typeof Worker !== 'undefined') {
    try {
      clearTimeout(bye); if (!LINE) { LINE = new Worker(new URL('./rockcarve.js', import.meta.url), { type: 'module' }); LINE.onmessage = (e) => { const f = wait.get(e.data.n); if (!f) return; wait.delete(e.data.n); f(e.data.r); if (!wait.size) idle(); }; LINE.onerror = lost; }
      const n = ++no, r = await new Promise((ok) => { wait.set(n, ok); LINE.postMessage({ n, q }); }); if (r) return r;
    } catch (e) { lost(); }
  }
  const g = rockJob(q); let a = performance.now(); for (;;) { const s = g.next(); if (s.done) return s.value; if (performance.now() - a > 5) { await rest(); a = performance.now(); } }
}
if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self.location.pathname.endsWith('/rockcarve.js')) {
  self.onmessage = (e) => { const { n, q } = e.data; let r = null; try { const g = rockJob(q); let s; do s = g.next(); while (!s.done); r = s.value; } catch (x) { r = null; } self.postMessage({ n, r }, r && r.p ? [r.p.buffer, r.n.buffer, r.c.buffer, r.i.buffer, r.fp.buffer, r.fu.buffer] : []); };
}
