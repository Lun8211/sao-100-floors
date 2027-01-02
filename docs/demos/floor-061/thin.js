// thin.js — 远的东西少画几个三角形（2026-12-27）
//   一样东西离得很远时，好几个三角形挤在同一个点里，画了也看不出来。这里照「最多歪几公分」把三角形并起来：点还是原来那些点，只是少用几个（所以不用多传点，也不会改到烤好的光）
//   做法（二次误差收边）：每个三角形记一个平面；把一条边收成一个点，看这个点离原来那些平面多远；从差最少的开始收，超过容许的就停。花样、材料、明暗有接缝的地方（同一个位置有好几个点）要整条一起收，收不了就不收
//   用法：thin(点的位置, 编号, 从第几个, 到第几个, 点从第几个, 到第几个, [容许几米, …], 其他数字) → [每一级的编号…]；越后面越粗。只算数字，node 里也能跑
const { min, max, sqrt, abs } = Math;

// 小根堆：最便宜的先收
class Heap {
  constructor() { this.a = []; }
  push(x) { const a = this.a; let i = a.length; a.push(x); while (i) { const p = (i - 1) >> 1; if (a[p].c <= x.c) break; a[i] = a[p]; i = p; } a[i] = x; }
  pop() { const a = this.a, r = a[0], x = a.pop(), n = a.length; if (n) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && a[k + 1].c < a[k].c) k++; if (a[k].c >= x.c) break; a[i] = a[k]; i = k; } a[i] = x; } return r; }
  get size() { return this.a.length; }
}

// P＝位置（三个一组）、I＝编号、[i0, i1)＝哪几个三角形的编号、[v0, v1)＝用到的点；tol＝一级一级容许歪几米（由小到大）；long＝一条边最长是容许的几倍才收（明暗是一个点一个点存的，收掉太长的边明暗会变粗）；att(a, b)＝两个点（同一条边的两头）花样差太多就回很大的数（换算成米）；cos＝翻面超过这么多就不收
export function thin(P, I, i0, i1, v0, v1, tol, { att = null, cos = 0.2, edge = 3, long = 25 } = {}) {
  const nv = v1 - v0, nt = (i1 - i0) / 3, key = new Map(), W = new Int32Array(nv), pos = []; // W＝这个点是第几个「位置」
  for (let v = 0; v < nv; v++) { const x = P[(v + v0) * 3], y = P[(v + v0) * 3 + 1], z = P[(v + v0) * 3 + 2], k = Math.round(x * 2e3) + ',' + Math.round(y * 2e3) + ',' + Math.round(z * 2e3); let w = key.get(k); if (w === undefined) { key.set(k, w = pos.length); pos.push([x, y, z]); } W[v] = w; }
  const np = pos.length, T = new Int32Array(nt * 3), live = new Uint8Array(nt).fill(1), Q = new Float64Array(np * 10), adj = Array.from({ length: np }, () => new Set()); // T＝三角形的三个点（真的点）
  const tri = (a, b, c) => { const [ax, ay, az] = pos[a], [bx, by, bz] = pos[b], [cx, cy, cz] = pos[c], ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  const plane = (w, a, b, c, d, k) => { const o = w * 10; Q[o] += k * a * a; Q[o + 1] += k * a * b; Q[o + 2] += k * a * c; Q[o + 3] += k * a * d; Q[o + 4] += k * b * b; Q[o + 5] += k * b * c; Q[o + 6] += k * b * d; Q[o + 7] += k * c * c; Q[o + 8] += k * c * d; Q[o + 9] += k * d * d; };
  const area = new Float64Array(np), EM = new Map(), ek = (a, b) => (a < b ? a * np + b : b * np + a); let left = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[i0 + t * 3] - v0, b = I[i0 + t * 3 + 1] - v0, c = I[i0 + t * 3 + 2] - v0; T[t * 3] = a; T[t * 3 + 1] = b; T[t * 3 + 2] = c; const wa = W[a], wb = W[b], wc = W[c]; if (wa === wb || wb === wc || wa === wc) { live[t] = 0; continue; } left++;
    let [x, y, z] = tri(wa, wb, wc); const l = sqrt(x * x + y * y + z * z); if (l > 1e-12) { x /= l; y /= l; z /= l; const p = pos[wa], d = -(x * p[0] + y * p[1] + z * p[2]), s = l / 2 + 1e-9; for (const w of [wa, wb, wc]) { plane(w, x, y, z, d, s); area[w] += s; } }
    for (const w of [wa, wb, wc]) adj[w].add(t); for (const [p, q, n] of [[wa, wb, 0], [wb, wc, 1], [wc, wa, 2]]) { const k = ek(p, q), e = EM.get(k); if (e) { e.n++; const a1 = T[t * 3 + n], b1 = T[t * 3 + (n + 1) % 3]; if (!((e.a === a1 && e.b === b1) || (e.a === b1 && e.b === a1))) e.seam = true; } else EM.set(k, { n: 1, a: T[t * 3 + n], b: T[t * 3 + (n + 1) % 3], t, p, q, seam: false }); } }
  // 开口的边：垂直的平面压住，形状的外框不会缩进去
  for (const e of EM.values()) if (e.n === 1) { const [x, y, z] = tri(W[T[e.t * 3]], W[T[e.t * 3 + 1]], W[T[e.t * 3 + 2]]), a = pos[e.p], b = pos[e.q], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], L = ux * ux + uy * uy + uz * uz; let nx = uy * z - uz * y, ny = uz * x - ux * z, nz = ux * y - uy * x; const l = sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-12) continue; nx /= l; ny /= l; nz /= l; const d = -(nx * a[0] + ny * a[1] + nz * a[2]); for (const w of [e.p, e.q]) { plane(w, nx, ny, nz, d, L * edge); area[w] += L * edge * 0.2; } }
  const wedge = Array.from({ length: np }, () => []); for (let v = 0; v < nv; v++) wedge[W[v]].push(v);
  // 收成 w 的位置，离原来那些平面平均多远（米）
  const err = (u, w) => { const [x, y, z] = pos[w]; let s = 0, A = 0; for (const o0 of [u, w]) { const o = o0 * 10; s += Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9]; A += area[o0]; } return sqrt(max(s, 0) / max(A, 1e-12)); };
  // u 收到 w：u 的每一个点要找到 w 里对应的点（同一个三角形里连着的那个）；找不到＝有接缝，不能收
  const mapOf = (u, w) => { const M = new Map(); for (const t of adj[u]) { let a = -1, b = -1; for (let i = 0; i < 3; i++) { const v = T[t * 3 + i]; if (W[v] === u) a = v; else if (W[v] === w) b = v; } if (b < 0) continue; const o = M.get(a); if (o === undefined) M.set(a, b); else if (o !== b) return null; } for (const t of adj[u]) for (let i = 0; i < 3; i++) { const v = T[t * 3 + i]; if (W[v] === u && !M.has(v)) return null; } return M; };
  const ring = (w) => { const s = new Set(); for (const t of adj[w]) for (let i = 0; i < 3; i++) { const q = W[T[t * 3 + i]]; if (q !== w) s.add(q); } return s; };
  const opens = (w) => { const c = new Map(); for (const t of adj[w]) for (let i = 0; i < 3; i++) { const q = W[T[t * 3 + i]]; if (q !== w) c.set(q, (c.get(q) || 0) + 1); } let n = 0; for (const k of c.values()) if (k === 1) n++; return n; };
  const ver = new Int32Array(np), dead = new Uint8Array(np), H = new Heap(), last = tol[tol.length - 1];
  const cost = (u, w) => { const M = mapOf(u, w); if (!M) return null; let c = err(u, w); { const a = pos[u], b = pos[w]; c = max(c, sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) / long); } if (c > last) return null; if (att) for (const [a, b] of M) c = max(c, att(a + v0, b + v0)); return c > last ? null : c; };
  const offer = (u) => { let best = null, bw = -1; const bo = opens(u); for (const w of ring(u)) { if (bo > 0 && !(opens(w) > 0 && (() => { let k = 0; for (const t of adj[u]) for (let i = 0; i < 3; i++) if (W[T[t * 3 + i]] === w) k++; return k === 1; })())) continue; const c = cost(u, w); if (c !== null && (best === null || c < best)) { best = c; bw = w; } } if (best !== null) H.push({ c: best, u, w: bw, k: ver[u] }); };
  // 收了以后三角形不能翻面，也不能变成同一条线
  const flips = (u, w) => { for (const t of adj[u]) { const q = [W[T[t * 3]], W[T[t * 3 + 1]], W[T[t * 3 + 2]]]; if (q.includes(w)) continue; const a = tri(...q), b = tri(...q.map((x) => (x === u ? w : x))), la = sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2), lb = sqrt(b[0] ** 2 + b[1] ** 2 + b[2] ** 2); if (lb < 1e-9 || a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < cos * la * lb) return true; } return false; };
  // 两边共用的邻居超过两个＝收了会黏成一片
  const pinch = (u, w) => { const a = ring(u), b = ring(w); let n = 0, k = 0; for (const x of a) if (b.has(x)) n++; for (const t of adj[u]) for (let i = 0; i < 3; i++) if (W[T[t * 3 + i]] === w) k++; return n > k; };
  for (let u = 0; u < np; u++) if (adj[u].size) offer(u); const out = [], dump = () => { const o = []; for (let t = 0; t < nt; t++) if (live[t]) o.push(T[t * 3] + v0, T[t * 3 + 1] + v0, T[t * 3 + 2] + v0); return o; };
  let lv = 0; while (lv < tol.length) {
    const h = H.size ? H.pop() : null; if (!h || h.c > tol[lv]) { out.push(dump()); lv++; if (h) H.push(h); if (!h) { while (lv < tol.length) { out.push(out[out.length - 1]); lv++; } } continue; }
    const { u, w } = h; if (dead[u] || ver[u] !== h.k) continue; if (dead[w] || flips(u, w) || pinch(u, w)) { ver[u]++; /* 这一条不行：先放着，等旁边变了再试 */ continue; }
    const M = mapOf(u, w); if (!M) { ver[u]++; continue; } dead[u] = 1; const near = ring(u); for (const t of [...adj[u]]) { let has = false; for (let i = 0; i < 3; i++) if (W[T[t * 3 + i]] === w) has = true; if (has) { live[t] = 0; left--; for (let i = 0; i < 3; i++) adj[W[T[t * 3 + i]]].delete(t); } else { for (let i = 0; i < 3; i++) if (W[T[t * 3 + i]] === u) T[t * 3 + i] = M.get(T[t * 3 + i]); adj[w].add(t); } } adj[u].clear();
    for (let i = 0; i < 10; i++) Q[w * 10 + i] += Q[u * 10 + i]; area[w] += area[u]; near.add(w); for (const x of near) if (!dead[x] && adj[x].size) { ver[x]++; offer(x); }
  }
  void abs; void min; void left; return out;
}
