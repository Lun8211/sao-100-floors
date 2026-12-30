// rockthin.js — 第 61 层 把一块模型切成几份省面的「编号表」（2026-12-29）
//   一条边一条边地收，跟原来的面差最少的先收；收到旧的点上，所以颜色、法线、花纹座标全部沿用，一个点都不加，只多几张比较短的编号表
//   雕好的岩石走近了才有，没办法先存好 → 在另外一条线（Worker）算，主程式不用停；那条线开不起来就不算，照旧画细的，画面一样
//   这个档自己就是那条线的程式（最下面），所以不能引用 three。isle_src/lodge/thin_lodge.mjs（木屋，先存好）也用同一支
const { hypot, min, max, round } = Math;
// pos＝点、idx＝三角形、errs＝[平均差几米, …] 由小到大（照面积平均，少数点会差到三倍），一趟就切出每一份；nor＝法线（同一个位置有好几个点时挑朝向最像的）；col＝颜色（0～1；差太多的不收）；
//   chart＝每个点属于光照图的哪一片：收过去的那个点一定要有同一片的点，不然光会拉成一条条的
export function thinMany({ pos, idx, errs, nor = null, col = null, kc = 0, chart = null, flip = 0.35, edgeW = 1.2 }) {
  const nv = pos.length / 3, cls = new Int32Array(nv), QZ = new Int32Array(nv * 3), size = 1 << Math.ceil(Math.log2(nv * 2 + 16)), tab = new Int32Array(size).fill(-1), P = [], head = [], next = new Int32Array(nv).fill(-1);
  for (let i = 0; i < nv; i++) {   // 差不到两毫米的点当成同一个
    const a = (QZ[i * 3] = round(pos[i * 3] * 500)), b = (QZ[i * 3 + 1] = round(pos[i * 3 + 1] * 500)), c = (QZ[i * 3 + 2] = round(pos[i * 3 + 2] * 500)); let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (size - 1);
    for (;;) { const k = tab[h]; if (k < 0) { tab[h] = i; cls[i] = head.length; head.push(i); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); break; } if (QZ[k * 3] === a && QZ[k * 3 + 1] === b && QZ[k * 3 + 2] === c) { const q = cls[k]; cls[i] = q; next[i] = head[q]; head[q] = i; break; } h = (h + 1) & (size - 1); }
  }
  const n = head.length, T = [], O = []; for (let t = 0; t < idx.length; t += 3) { const a = cls[idx[t]], b = cls[idx[t + 1]], c = cls[idx[t + 2]]; if (a === b || b === c || a === c) continue; T.push(a, b, c); O.push(idx[t], idx[t + 1], idx[t + 2]); }
  const nt = T.length / 3, dead = new Uint8Array(nt), adj = Array.from({ length: n }, () => []), Q = new Float64Array(n * 11), gone = new Uint8Array(n), C = col ? new Float32Array(n * 3) : null, ver = new Int32Array(n);
  if (col) for (let c = 0; c < n; c++) { let m = 0; for (let i = head[c]; i >= 0; i = next[i]) { m++; for (let k = 0; k < 3; k++) C[c * 3 + k] += col[i * 3 + k]; } for (let k = 0; k < 3; k++) C[c * 3 + k] /= m; }
  let N0 = 0, N1 = 0, N2 = 0; const nrm = (a, b, c) => { a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; N0 = uy * vz - uz * vy; N1 = uz * vx - ux * vz; N2 = ux * vy - uy * vx; };
  const plane = (c, x, y, z, d, w) => { const q = c * 11; Q[q] += w * x * x; Q[q + 1] += w * x * y; Q[q + 2] += w * x * z; Q[q + 3] += w * x * d; Q[q + 4] += w * y * y; Q[q + 5] += w * y * z; Q[q + 6] += w * y * d; Q[q + 7] += w * z * z; Q[q + 8] += w * z * d; Q[q + 9] += w * d * d; };
  const edge = new Map();
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; nrm(a, b, c); const l = hypot(N0, N1, N2); adj[a].push(t); adj[b].push(t); adj[c].push(t);
    if (l > 1e-9) { const x = N0 / l, y = N1 / l, z = N2 / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]); for (const v of [a, b, c]) { plane(v, x, y, z, d, l / 6); Q[v * 11 + 10] += l / 6; } }
    for (let k = 0; k < 3; k++) { const p = T[t * 3 + k], q = T[t * 3 + (k + 1) % 3], e = p < q ? p * n + q : q * n + p, o = edge.get(e); edge.set(e, o === undefined ? t : -1); }
  }
  // 边界（只属于一个三角形的边）：立一面垂直的墙，当作也要贴着的面，边才不会缩进去
  for (const [e, t] of edge) { if (t < 0) continue; const a = Math.floor(e / n), b = e - a * n; nrm(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); const l = hypot(N0, N1, N2) || 1, ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2]; let x = (ey * N2 - ez * N1) / l, y = (ez * N0 - ex * N2) / l, z = (ex * N1 - ey * N0) / l; const q = hypot(x, y, z); if (q < 1e-9) continue; x /= q; y /= q; z /= q; const d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]), w = (ex * ex + ey * ey + ez * ez) * edgeW; plane(a, x, y, z, d, w); plane(b, x, y, z, d, w); }
  const cost = (u, v) => {   // 把 u 收到 v 上，离原来的面差几米（平方）
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let s = 0; for (let k = 0; k < 2; k++) { const q = (k ? v : u) * 11; s += Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9]; }
    let e = max(0, s) / max(1e-9, Q[u * 11 + 10] + Q[v * 11 + 10]); if (C) { const a = C[u * 3] - C[v * 3], b = C[u * 3 + 1] - C[v * 3 + 1], c = C[u * 3 + 2] - C[v * 3 + 2]; e += kc * (a * a + b * b + c * c); } return e;
  };
  const fits = chart ? (u, v) => { for (let i = head[u]; i >= 0; i = next[i]) { let ok = false; for (let j = head[v]; j >= 0; j = next[j]) if (chart[j] === chart[i]) { ok = true; break; } if (!ok) return false; } return true; } : () => true;
  // 堆：最便宜的在最上面
  const lims = errs.map((e) => e * e), lim = lims[lims.length - 1]; let H = new Float64Array(4096), HU = new Int32Array(4096), HV = new Int32Array(4096), HA = new Int32Array(4096), HB = new Int32Array(4096), hn = 0; const grow = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; };
  const push = (c, u, v, a, b) => { if (hn === H.length) { H = grow(H); HU = grow(HU); HV = grow(HV); HA = grow(HA); HB = grow(HB); } let i = hn++; while (i) { const p = (i - 1) >> 1; if (H[p] <= c) break; H[i] = H[p]; HU[i] = HU[p]; HV[i] = HV[p]; HA[i] = HA[p]; HB[i] = HB[p]; i = p; } H[i] = c; HU[i] = u; HV[i] = v; HA[i] = a; HB[i] = b; };
  const drop = () => { const l = --hn; if (!l) return; const c = H[l], u = HU[l], v = HV[l], a = HA[l], b = HB[l]; let i = 0; for (;;) { let k = i * 2 + 1; if (k >= l) break; if (k + 1 < l && H[k + 1] < H[k]) k++; if (H[k] >= c) break; H[i] = H[k]; HU[i] = HU[k]; HV[i] = HV[k]; HA[i] = HA[k]; HB[i] = HB[k]; i = k; } H[i] = c; HU[i] = u; HV[i] = v; HA[i] = a; HB[i] = b; };
  const add = (u, v) => { const a = fits(u, v) ? cost(u, v) : 1e9, b = fits(v, u) ? cost(v, u) : 1e9; if (min(a, b) >= lim) return; if (a <= b) push(a, u, v, ver[u], ver[v]); else push(b, v, u, ver[v], ver[u]); };
  for (const e of edge.keys()) { const a = Math.floor(e / n); add(a, e - a * n); } edge.clear();
  // 回到原来的点：同一个位置有好几个点（朝不同边的面、不同颜色）→ 挑跟原来那个角最像的
  const emit = () => { const I = []; for (let t = 0; t < nt; t++) { if (dead[t]) continue; nrm(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); const l = hypot(N0, N1, N2) || 1, x = N0 / l, y = N1 / l, z = N2 / l; for (let k = 0; k < 3; k++) { const o = O[t * 3 + k], c = T[t * 3 + k]; let b = head[c], bs = 1e9; if (next[b] >= 0) for (let i = b; i >= 0; i = next[i]) { let s = 0; if (nor) s += 2 * (1 - nor[i * 3] * x - nor[i * 3 + 1] * y - nor[i * 3 + 2] * z) + (1 - nor[i * 3] * nor[o * 3] - nor[i * 3 + 1] * nor[o * 3 + 1] - nor[i * 3 + 2] * nor[o * 3 + 2]); if (col) s += 3 * (Math.abs(col[i * 3] - col[o * 3]) + Math.abs(col[i * 3 + 1] - col[o * 3 + 1]) + Math.abs(col[i * 3 + 2] - col[o * 3 + 2])); if (chart && chart[i] !== chart[o]) s += 50; if (s < bs) { bs = s; b = i; } } I.push(b); } } return Uint32Array.from(I); };
  const out = [], mark = new Int32Array(n).fill(-1); let lv = 0, tick = 0;
  while (hn) {
    const e = H[0], u = HU[0], v = HV[0], a = HA[0], b = HB[0]; drop(); if (gone[u] || gone[v] || ver[u] !== a || ver[v] !== b) continue; while (lv < lims.length - 1 && e >= lims[lv]) { out.push(emit()); lv++; }
    let bad = false, both = 0; const L = adj[u]; for (let i = 0; i < L.length; i++) {
      const t = L[i]; if (dead[t]) continue; const q = t * 3, x = T[q], y = T[q + 1], z = T[q + 2]; if (x === v || y === v || z === v) { both++; continue; }
      nrm(x, y, z); const o0 = N0, o1 = N1, o2 = N2, lo = hypot(o0, o1, o2); if (lo < 1e-9) continue; nrm(x === u ? v : x, y === u ? v : y, z === u ? v : z); const lw = hypot(N0, N1, N2); if (lw < 1e-7 || (o0 * N0 + o1 * N1 + o2 * N2) / (lo * lw) < flip) { bad = true; break; }   // 收了会翻面、折起来
    }
    if (bad) continue; tick++; for (const t of L) if (!dead[t]) for (let k = 0; k < 3; k++) mark[T[t * 3 + k]] = tick; mark[u] = -1; mark[v] = -1; let com = 0; for (const t of adj[v]) if (!dead[t]) for (let k = 0; k < 3; k++) { const x = T[t * 3 + k]; if (mark[x] === tick) { com++; mark[x] = -1; } } if (com > both) continue;   // 收了会粘成一团（两片共用一条边以上）
    gone[u] = 1; for (const t of L) { if (dead[t]) continue; const q = t * 3; for (let k = 0; k < 3; k++) if (T[q + k] === u) T[q + k] = v; if (T[q] === T[q + 1] || T[q + 1] === T[q + 2] || T[q] === T[q + 2]) dead[t] = 1; else adj[v].push(t); }
    adj[u] = []; if (adj[v].length > 24) adj[v] = adj[v].filter((t) => !dead[t]); for (let k = 0; k < 11; k++) Q[v * 11 + k] += Q[u * 11 + k]; ver[v]++; tick++; mark[v] = tick; for (const t of adj[v].slice()) if (!dead[t]) for (let k = 0; k < 3; k++) { const x = T[t * 3 + k]; if (mark[x] !== tick) { mark[x] = tick; add(v, x); } }
  }
  while (out.length < lims.length) out.push(emit()); return out;
}
// 一份编号表照 cs 米分小格重排：回 { I 排好的, at 每一小格从第几个开始, box 每一小格的盒子（六个数一组） }；mt＝16 个数的摆法（没给＝点已经是世界座标）
export function cellsOf(pos, I, cs, mt = null) {
  const B = new Map(), X = (i) => (mt ? mt[0] * pos[i] + mt[4] * pos[i + 1] + mt[8] * pos[i + 2] + mt[12] : pos[i]), Y = (i) => (mt ? mt[1] * pos[i] + mt[5] * pos[i + 1] + mt[9] * pos[i + 2] + mt[13] : pos[i + 1]), Z = (i) => (mt ? mt[2] * pos[i] + mt[6] * pos[i + 1] + mt[10] * pos[i + 2] + mt[14] : pos[i + 2]);
  for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, key = Math.floor((X(a) + X(b) + X(c)) / 3 / cs) * 65536 + Math.floor((Z(a) + Z(b) + Z(c)) / 3 / cs); let l = B.get(key); if (!l) B.set(key, (l = [])); l.push(k); }
  const J = new Uint32Array(I.length), at = new Uint32Array(B.size + 1), box = new Float32Array(B.size * 6); let o = 0, q = 0; for (const l of B.values()) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const k of l) for (let s = 0; s < 3; s++) { const v = (J[o++] = I[k + s]) * 3, x = X(v), y = Y(v), z = Z(v); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } box.set([x0, y0, z0, x1, y1, z1], q * 6); at[++q] = o; } return { I: J, at, box };
}
// 一整份工作：q.cell 有写＝连同原来那份（排第一）一起分小格，回 { L: [编号表…], C: [{ at, box }…] }；没写＝C 是 null
function job(q) { const L = thinMany(q); if (!q.cell) return { L, C: null }; const R = [q.idx, ...L].map((I) => cellsOf(q.pos, I, q.cell, q.mt || null)); return { L: R.map((r) => r.I), C: R.map((r) => ({ at: r.at, box: r.box })) }; }
// ───── 主程式叫的：回 { L, C }，算不了回 null ─────
let LINE = null, no = 0, bye = 0, dead = false; const wait = new Map(), idle = () => { clearTimeout(bye); bye = setTimeout(() => { if (LINE && !wait.size) { LINE.terminate(); LINE = null; } }, 20000); };   // 二十秒没事就关掉
const lost = () => { dead = true; if (LINE) LINE.terminate(); LINE = null; for (const [n, q] of wait) { wait.delete(n); q(null); } };
export async function thinAway(q) {
  if (dead || typeof Worker === 'undefined') return null; try {
    clearTimeout(bye); if (!LINE) { LINE = new Worker(new URL('./rockthin.js', import.meta.url), { type: 'module' }); LINE.onmessage = (e) => { const f = wait.get(e.data.n); if (!f) return; wait.delete(e.data.n); f(e.data.r); if (!wait.size) idle(); }; LINE.onerror = lost; }
    const n = ++no; return await new Promise((ok) => { wait.set(n, ok); LINE.postMessage({ n, q }); });
  } catch (e) { lost(); return null; }
}
if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self.location.pathname.endsWith('/rockthin.js')) self.onmessage = (e) => { const { n, q } = e.data; let r = null; try { r = job(q); } catch (x) { r = null; } self.postMessage({ n, r }, r ? [...r.L.map((a) => a.buffer), ...(r.C || []).flatMap((c) => [c.at.buffer, c.box.buffer])] : []); };
