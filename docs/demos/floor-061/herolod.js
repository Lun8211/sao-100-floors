// herolod.js — 三个人离得远、照在水里、画地上的影子时，少画几个三角形（2026-12-28）
//   一个人三万一千个三角形，三个人在画面、倒影、影子各画一遍就是二十三万。站在八米外、一个点有半公分大的时候，差两毫米的皱褶画不画都一样
//   做法：在另外一条线照「最多歪几毫米」并三角形（thin.js；骨架、贴图接缝、腰腿那一圈都不动），省的几份接在同一条编号表后面；每一遍画之前看是哪台镜头、离多远，换「从第几个开始画、画几个」。点、材质、骨头全部不变，不用重编、不会多叫画
//   还没算好以前＝照旧全部画。安全裤（fightspats.js）盖住的那些面和点一个都不并，不会从短裤底下透出来
//   用法：const HL = buildHeroLod({ cam: 主镜头, mir: () => 现在是不是在画倒影, high: () => 画面几个点高 })；每一格 HL.see(人物那一组)；HL.heavy(true)＝整格太重，自己操作的那个也用省的；HL.wait()＝还在算（检查用）
import { thin } from './thin.js';
import { SPATS } from './fightspats.js';

export const TOL = [0.002, 0.005, 0.010];   // 三级：最多歪几米（画面上远的、倒影、地上的影子）
const FAR = 7.5, PX = 0.50, BACK = 0.92;   // 画面上：离镜头至少几米、歪掉的不到几分之几个点才换；换回来要再近一点（站在边界不会来回跳）

// 从每个点往外看（法线那边 far 米以内），盖在外面的那一层有多近；9＝外面没有东西
function cover(P, N, I, vs, W, far, S = 0.02) {
  const G = new Map(), f = (x) => Math.floor(x / S) + 512, K = (x, y, z) => (x * 1024 + y) * 1024 + z, o = new Float32Array(vs.length).fill(9);
  for (let t = 0; t < I.length; t += 3) { const a = [0, 1, 2].map((j) => f(Math.min(P[I[t] * 3 + j], P[I[t + 1] * 3 + j], P[I[t + 2] * 3 + j]))), b = [0, 1, 2].map((j) => f(Math.max(P[I[t] * 3 + j], P[I[t + 1] * 3 + j], P[I[t + 2] * 3 + j]))); for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = K(x, y, z), L = G.get(k); if (L) L.push(t); else G.set(k, [t]); } }
  for (let n = 0; n < vs.length; n++) { const v = vs[n], w = W[v], ox = P[v * 3], oy = P[v * 3 + 1], oz = P[v * 3 + 2], dx = N[v * 3], dy = N[v * 3 + 1], dz = N[v * 3 + 2], q = [[ox, dx], [oy, dy], [oz, dz]].map(([p, d]) => [f(Math.min(p, p + d * far)), f(Math.max(p, p + d * far))]);
    for (let x = q[0][0]; x <= q[0][1]; x++) for (let y = q[1][0]; y <= q[1][1]; y++) for (let z = q[2][0]; z <= q[2][1]; z++) { const L = G.get(K(x, y, z)); if (L) for (const t of L) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (W[a] === w || W[b] === w || W[c] === w) continue;
      const e1x = P[b * 3] - P[a * 3], e1y = P[b * 3 + 1] - P[a * 3 + 1], e1z = P[b * 3 + 2] - P[a * 3 + 2], e2x = P[c * 3] - P[a * 3], e2y = P[c * 3 + 1] - P[a * 3 + 1], e2z = P[c * 3 + 2] - P[a * 3 + 2], hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, de = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(de) < 1e-12) continue;
      const sx = ox - P[a * 3], sy = oy - P[a * 3 + 1], sz = oz - P[a * 3 + 2], u = (sx * hx + sy * hy + sz * hz) / de; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, m = (dx * qx + dy * qy + dz * qz) / de; if (m < 0 || u + m > 1) continue; const d = (e2x * qx + e2y * qy + e2z * qz) / de; if (d > 2e-4 && d < o[n]) o[n] = d; } } }
  return o;
}
// 一个人算三份（在 Worker 里跑，node 里也能跑来检查）。P＝位置、N＝法线、J、W＝骨头和重量（重量 0～1）、I＝编号、keep＝不能动的点
//   衣服有好几层（裙子、里衬、短裤），两层只隔几毫米，一摆姿势里面那层就会从外面透出来 → 里外 NEAR 米以内有另一层的点全部不动，只并头发、脸、手臂、腿、鞋子。影子只看轮廓，不用管
const NEAR = 0.012;
export function heroLevels({ P, N, J, W, I, keep }, tol = TOL, near = NEAR) {
  const nv = P.length / 3, same = (a, b) => { let s = 0; for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) if (J[a * 4 + x] === J[b * 4 + y]) s += Math.min(W[a * 4 + x], W[b * 4 + y]); return Math.min(1, s); }, bend = (a, b) => 1 - (N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2]);
  const at = new Map(), H = new Int32Array(nv); for (let v = 0; v < nv; v++) { const k = Math.round(P[v * 3] * 2e3) + ',' + Math.round(P[v * 3 + 1] * 2e3) + ',' + Math.round(P[v * 3 + 2] * 2e3); let w = at.get(k); if (w === undefined) at.set(k, w = at.size); H[v] = w; }
  const all = Int32Array.from(new Set(I)), a = cover(P, N, I, all, H, near), b = cover(P, N.map((x) => -x), I, all, H, near), two = Uint8Array.from(keep), pin = new Uint8Array(at.size); all.forEach((v, i) => { if (a[i] < near || b[i] < near) pin[H[v]] = 1; }); for (let v = 0; v < nv; v++) if (pin[H[v]]) two[v] = 1;
  return tol.map((e, l) => { const stay = l > 1 ? keep : two; return Uint32Array.from(thin(P, I, 0, I.length, 0, nv, [e], { long: 14, att: (a, b) => (stay[a] || stay[b] ? 9 : 0.05 * (1 - same(a, b)) + 0.010 * bend(a, b)) })[0]); });
}
// 从网格拿出要算的资料
export function heroJob(g) {
  const A = g.attributes, n = A.position.count, T = (a, k) => { const o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = a.getComponent(i, j); return o; }, I = Uint32Array.from(g.index.array), keep = new Uint8Array(n);
  for (const id in SPATS) for (const q of SPATS[id]) if (q.n === I.length / 3) for (let j = 0; j < q.r.length; j += 2) for (let t = q.r[j] * 3; t < (q.r[j] + q.r[j + 1]) * 3; t++) keep[I[t]] = 1;
  return { P: T(A.position, 3), N: T(A.normal, 3), J: T(A.skinIndex, 4), W: T(A.skinWeight, 4), I, keep };
}

export function buildHeroLod({ cam, mir = () => false, high = () => 1080 }) {
  const M = new Map(); let left = 0, hv = false;
  const take = (m) => { const g = m.geometry, A = g.attributes; if (M.has(m) || !m.isSkinnedMesh || m.name === 'spats' || !g.index || g.index.count < 27000 || !A.normal || !A.skinIndex || !A.skinWeight) return; const q = { m, n: g.index.count, L: null, on: false, lv: 0, at: 0, from: [0], len: [g.index.count] }; M.set(m, q); if (typeof Worker !== 'function') return;
    try { const W = new Worker(new URL('./herolod.js', import.meta.url), { type: 'module', name: 'herolod' }), end = () => { left--; W.terminate(); }; left++; W.onmessage = ({ data: d }) => { if (d.ready) { const o = heroJob(g); W.postMessage(o, Object.values(o).map((x) => x.buffer)); return; } if (d.L) q.L = d.L; else console.warn('人物没有变省：' + (d.bad || '')); end(); }; W.onerror = end; } catch { } };   // 一个人一条线，三四秒算好
  // 接到编号表后面。等打架的程式把剑和安全裤都配好（它会数三角形对不对）才接
  const join = (q, holder) => { const g = q.m.geometry; if (!q.L || q.on || !holder.children.some((c) => c.name === 'fight-sword') || g.index.count !== q.n) return; const all = q.L.reduce((a, x) => a + x.length, q.n), X = new Uint32Array(all); X.set(g.index.array); let w = q.n; for (const x of q.L) { q.from.push(w); q.len.push(x.length); X.set(x, w); w += x.length; } g.setIndex(new g.index.constructor(X, 1)); g.setDrawRange(0, q.n); g.userData.tris0 = q.n / 3; q.on = true; q.L = null;
    const old = q.m.onBeforeRender; q.m.onBeforeRender = function (r, s, c, ...a) { const l = level(q, c), R = g.drawRange; R.start = q.from[l]; R.count = q.len[l]; return old.call(this, r, s, c, ...a); }; };
  const level = (q, c) => { if (c.isOrthographicCamera) return 3; /* 地上的影子：半公尺以外就糊开了 */ const e = c.matrixWorld.elements, b = q.m.matrixWorld.elements, d = Math.hypot(e[12] - b[12], e[13] - b[13] - 0.9, e[14] - b[14]) - 0.5, px = 2 * d / (c.projectionMatrix.elements[5] * high()); /* 一个点有几米 */
    if (mir()) return TOL[1] < px * 2 * 0.8 ? 2 : TOL[0] < px * 2 ? 1 : 0;   // 倒影那张图只有一半大，水面还会晃
    if (c !== cam) { if (q.lv && performance.now() - q.at > 400) q.lv = 0; /* 已经不在房间里了：别台镜头照原来的画 */ return q.lv; } q.at = performance.now(); const k = q.lv ? BACK : 1, far = hv ? 3 : FAR; q.lv = d > far * k && TOL[0] < px * (hv ? 0.9 : PX) / k ? 1 : 0; return q.lv; };
  return { see(root) { if (!root) return; for (const h of root.children) { if (!h.isGroup) continue; h.traverse((m) => { if (m.isSkinnedMesh) { take(m); const q = M.get(m); if (q && !q.on) join(q, h); } }); } }, heavy(v) { hv = Boolean(v); }, wait: () => left > 0, get on() { return [...M.values()].filter((q) => q.on).length; }, get size() { return M.size; }, list: () => [...M.values()].map((q) => ({ lv: q.lv, len: q.len.map((x) => x / 3) })) };
}

// 这支档被当成 Worker 打开的时候：收资料、算好、送回去
if (typeof WorkerGlobalScope !== 'undefined' && self.name === 'herolod') { self.onmessage = ({ data: d }) => { try { const L = heroLevels(d); self.postMessage({ L }, L.map((x) => x.buffer)); } catch (e) { self.postMessage({ bad: String((e && e.message) || e) }); } }; self.postMessage({ ready: 1 }); }
