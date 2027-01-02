// lod.js — 很远的石头少画几片三角形（2026-12-27）
//   每种零件另外做两份省的（thin.js 并三角形：最多歪 7 公分、18 公分），离镜头超过 115 米、294 米才换上——那么远的时候，歪掉的还不到画面上一个点，看不出来
//   一种零件只算一次，在另外一条线算（一秒半，不挡画面）；算好以后接在编号表的后面，一格一格慢慢送进显卡。还没算好以前＝照旧全部画
//   用法：const L = startLod(G)；每一格 L.k = 镜头拉近几倍; L.step(眼睛)；挑格子的时候（cells.js 的 pick）给 lod: L
import { thin } from './thin.js';

const TOL = [0.07, 0.18], AT = [115, 294], CHUNK = 4e5;   // 最多歪几米、多远才用；一格最多送几个编号
// 镜头平常待的地方（x、y、z 从哪到哪）：在这个盒子里的任何一点看，永远是背面的三角形排到每一格的最后面，镜头在盒子里就不送（2026-12-28）。镜头出了盒子（出场影片的高空）＝照旧全部送
//   只有两种敢省：只画正面的那些零件（背面本来就不会上色）、整个封起来的形状（背面一定被自己的正面挡住）。一片薄薄的墙、叶子不动 → 画出来一个点都不差
export const BOX9 = [-112, -2, -82, 112, 62, 147];
export const LODCAP = 3.3e6;   // 编号表后面留多少空位（lairgeo.js 先留好；装不下的那几件就照旧）

// 每种零件算两份，再照每一件摆在哪接成一长串。parts＝[{ P, K, I }]（编号从 0 算）；jobs＝每一件四个数：第几种（-1＝不用）、点从第几个开始、原来几个编号、是不是左右反过来
export function lodAll(parts, jobs, base, cap) {
  const L = parts.map(({ P, K, I }) => thin(P, I, 0, I.length, 0, P.length / 3, TOL, { att: (a, b) => (K[a * 2] !== K[b * 2] || Math.abs(K[a * 2 + 1] - K[b * 2 + 1]) > 10 ? 9 : 0) })), n = jobs.length / 4, tb = new Int32Array(n * 4), X = new Uint32Array(cap); let w = 0;
  for (let j = 0; j < n; j++) { const p = jobs[j * 4], v0 = jobs[j * 4 + 1], n0 = jobs[j * 4 + 2], fl = jobs[j * 4 + 3]; if (p < 0) continue; let s = 0, c = 0, was = n0;
    for (let q = 0; q < 2; q++) { const T = L[p][q]; if (T.length && T.length < was * 0.85 && w + T.length <= cap) { s = base + w; c = was = T.length; for (let i = 0; i < c; i += 3) { X[w++] = T[i] + v0; X[w++] = T[i + (fl ? 2 : 1)] + v0; X[w++] = T[i + (fl ? 1 : 2)] + v0; } } tb[j * 4 + q * 2] = s; tb[j * 4 + q * 2 + 1] = c; } }   // 省不到一成半的就不另外做：用上一级
  return { X: X.slice(0, w), tb };
}

// 每一片是不是「封起来的形状」的一部分：同一条边两边走的次数要一样、整块的体积是正的（位置差半毫米以内当同一点）
export function shut(P, I) {
  const n = I.length / 3, key = new Map(), W = new Int32Array(P.length / 3).fill(-1), up = [], at = (v) => { let w = W[v]; if (w < 0) { const k = Math.round(P[v * 3] * 2e3) + ',' + Math.round(P[v * 3 + 1] * 2e3) + ',' + Math.round(P[v * 3 + 2] * 2e3); w = key.get(k); if (w === undefined) { key.set(k, w = up.length); up.push(w); } W[v] = w; } return w; }, top = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const E = new Map(), edge = (a, b) => { const k = a < b ? a * 4e6 + b : b * 4e6 + a; E.set(k, (E.get(k) || 0) + (a < b ? 1 : -1)); }; for (let t = 0; t < n; t++) { const a = at(I[t * 3]), b = at(I[t * 3 + 1]), c = at(I[t * 3 + 2]); if (a === b || b === c || a === c) continue; edge(a, b); edge(b, c); edge(c, a); up[top(a)] = top(b); up[top(b)] = top(c); }
  const bad = new Set(), vol = new Map(); for (const [k, q] of E) if (q) bad.add(top(k % 4e6)); const o = [P[I[0] * 3], P[I[0] * 3 + 1], P[I[0] * 3 + 2]];
  for (let t = 0; t < n; t++) { const [a, b, c] = [0, 1, 2].map((i) => [0, 1, 2].map((j) => P[I[t * 3 + i] * 3 + j] - o[j])), r = top(W[I[t * 3]]); vol.set(r, (vol.get(r) || 0) + a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])); }
  const F = new Uint8Array(n); for (let t = 0; t < n; t++) { const r = top(W[I[t * 3]]); F[t] = !bad.has(r) && vol.get(r) > 1e-6 ? 1 : 0; } return F;
}
// 一段编号里：永远背对 BOX9 的排到后面，回传前面那些有几个编号（0＝省不到一成、不用分）。ok＝哪几片敢省（null＝全部）
function turn9(P, A, s, c, ok) {
  const f = [], b = []; for (let t = 0; t < c; t += 3) { const i = A[s + t] * 3, j = A[s + t + 1] * 3, k = A[s + t + 2] * 3; let back = !ok || ok[t / 3] === 1; if (back) { const x = P[i], y = P[i + 1], z = P[i + 2], ux = P[j] - x, uy = P[j + 1] - y, uz = P[j + 2] - z, vx = P[k] - x, vy = P[k + 1] - y, vz = P[k + 2] - z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; back = nx * ((nx > 0 ? BOX9[3] : BOX9[0]) - x) + ny * ((ny > 0 ? BOX9[4] : BOX9[1]) - y) + nz * ((nz > 0 ? BOX9[5] : BOX9[2]) - z) < 0; } (back ? b : f).push(A[s + t], A[s + t + 1], A[s + t + 2]); }
  if (b.length < 90 || b.length < c * 0.1 || !f.length) return 0; A.set(f, s); A.set(b, s + f.length); return f.length;
}
// w＝{ P 整间的点、I 原本的编号、i0 每一件从第几个开始、one 只画正面的 }：三级都分好；fr＝每一件三个数（每一级前面几个是看得到的）
export function hideBacks(parts, jobs, w, X, tb, base) {
  const n = jobs.length / 4, fr = new Int32Array(n * 3), S = parts.map(({ P, I }) => shut(P, I)), own = (P, A, s, c, v0) => shut(P, A.subarray(s, s + c).map((v) => v - v0));
  for (let j = 0; j < n; j++) { const p = jobs[j * 4], v0 = jobs[j * 4 + 1], n0 = jobs[j * 4 + 2], fl = jobs[j * 4 + 3]; if (p < 0 || w.one[j] > 1) continue; const one = w.one[j] === 1; void fl; fr[j * 3] = turn9(w.P, w.I, w.i0[j], n0, one ? null : S[p]);
    for (let q = 0; q < 2; q++) { const s = tb[j * 4 + q * 2], c = tb[j * 4 + q * 2 + 1]; if (!c) continue; if (q && s === tb[j * 4]) { fr[j * 3 + 2] = fr[j * 3 + 1]; continue; } let ok = null; if (!one) ok = own(parts[p].P, X, s - base, c, v0); fr[j * 3 + 1 + q] = turn9(w.P, X, s - base, c, ok); } }
  return fr;
}

export function startLod(G, one = null) {   // one＝每一件：1 只画正面、0 两面都画、2 会转的（不分）
  const n = G.list.length, base = G.n0, ix = G.g.index, cap = ix.array.length - base, bx = G.cell.bx, lv = new Uint8Array(n), tb = new Int32Array(n * 4), S = { lv, tb, fr: null /* 每一级前面几个是看得到的（cells.js 的 pick） */, box: BOX9, k: 1, on: false, off: false, ms: 0, flat: { lv: new Uint8Array(n).fill(2), tb }, step() {} }; if (!(cap > 0) || typeof Worker !== 'function') return S;   // flat＝不管多远都用第二级（窗光图：一格四十几公分，歪 18 公分还不到半格）
  const { P, K } = { P: G.g.attributes.position.array, K: G.g.attributes.aK.array }, I = ix.array, no = new Map(), parts = [], first = [], jobs = new Int32Array(n * 4), R = new Float32Array(n).fill(1), span = (q) => { let m = 0; for (let i = 1; i < 5; i++) { const a = q.v0 * 3, b = (q.v0 + Math.floor((q.nv - 1) * i / 4)) * 3; m = Math.max(m, Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); } return m; };
  G.list.forEach((q, j) => { let p = no.get(q.p); if (q.n < 120) p = -1; else if (p === undefined) { no.set(q.p, p = parts.length); first.push(q); const k = new Uint8Array(q.nv * 2), i2 = new Uint32Array(q.n); for (let v = 0; v < q.nv; v++) { k[v * 2] = K[(q.v0 + v) * 4]; k[v * 2 + 1] = K[(q.v0 + v) * 4 + 1]; } for (let i = 0; i < q.n; i++) i2[i] = I[q.i0 + i] - q.v0; parts.push({ P: P.slice(q.v0 * 3, (q.v0 + q.nv) * 3), K: k, I: i2, s: span(q) }); }
    const f = p < 0 ? q : first[p]; jobs.set([p, q.v0, q.n, p >= 0 && I[q.i0 + 1] - q.v0 !== I[f.i0 + 1] - f.v0 ? 1 : 0], j * 4); if (p >= 0) R[j] = Math.max(0.05, span(q) / Math.max(parts[p].s, 1e-3)); });   // R＝这一件比算的那一件大几倍（大几倍就要远几倍才换）
  let X = null, t2 = null, at = 0, W = null, I9 = null, f9 = null, c9 = 0; try { W = new Worker(new URL('./lod.js', import.meta.url), { type: 'module', name: 'roomlod' }); W.onmessage = ({ data: d }) => { if (d.ready) { const w = one ? { P: P.slice(), I: I.slice(0, base), i0: Int32Array.from(G.list, (q) => q.i0), one: Uint8Array.from(one) } : null; W.postMessage({ parts, jobs, base, cap, w }, [...parts.flatMap((q) => [q.P.buffer, q.K.buffer, q.I.buffer]), ...(w ? [w.P.buffer, w.I.buffer] : [])]); return; } W.terminate(); W = null; if (d.bad) { console.warn('远的石头没有变省：' + d.bad); return; } X = d.X; t2 = d.tb; I9 = d.I || null; f9 = d.fr || null; S.ms = d.ms; }; W.onerror = () => { W = null; }; } catch { W = null; }
  S.step = (e) => {
    if (S.on) { const z = 1 / S.k; for (let i = 0, j = 0; i < n; i++, j += 6) { if (!tb[i * 4 + 1] && !tb[i * 4 + 3]) continue; const x = Math.max(bx[j] - e.x, 0, e.x - bx[j + 3]), y = Math.max(bx[j + 1] - e.y, 0, e.y - bx[j + 4]), c = Math.max(bx[j + 2] - e.z, 0, e.z - bx[j + 5]), d = Math.sqrt(x * x + y * y + c * c) * z / R[i], o = lv[i]; lv[i] = S.off ? 0 : d > AT[1] * (o > 1 ? 0.95 : 1) ? 2 : d > AT[0] * (o > 0 ? 0.95 : 1) ? 1 : 0; } return; }   // 已经换上的要靠近一点才换回来，站在边界不会来回跳
    if (!X) return; if (at < X.length) { const q = X.subarray(at, Math.min(X.length, at + CHUNK)); ix.array.set(q, base + at); ix.addUpdateRange(base + at, q.length); ix.needsUpdate = true; at += CHUNK; return; }
    if (I9 && c9 < n) { const a = G.list[c9].i0; let b = a; while (c9 < n && b - a < CHUNK && G.list[c9].i0 === b) b += G.list[c9++].n; ix.array.set(I9.subarray(a, b), a); ix.addUpdateRange(a, b - a); ix.needsUpdate = true; return; }   // 原本那份重排过的：一次送完整的几件，不会有哪一件只换到一半
    tb.set(t2); S.fr = f9; S.on = true; S.n = X.length / 3; X = t2 = I9 = f9 = null; };
  S.wait = () => !!(W || X);   // 还在算／还没送完（检查用）
  return S;
}
// 这支档被当成 Worker 打开的时候（名字叫 roomlod）：收零件、算好、送回去
if (typeof WorkerGlobalScope !== 'undefined' && self.name === 'roomlod') { self.onmessage = ({ data: d }) => { const t = performance.now(); try { const r = lodAll(d.parts, d.jobs, d.base, d.cap); if (d.w) { r.fr = hideBacks(d.parts, d.jobs, d.w, r.X, r.tb, d.base); r.I = d.w.I; } self.postMessage({ ...r, ms: Math.round(performance.now() - t) }, [r.X.buffer, r.tb.buffer, ...(r.I ? [r.I.buffer] : [])]); } catch (e) { self.postMessage({ bad: String((e && e.message) || e) }); } }; self.postMessage({ ready: 1 }); }
