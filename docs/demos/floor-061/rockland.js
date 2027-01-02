// rockland.js — 第 61 层 八座无名小岛的地面（2026-12-29）：照 rockplan.js 的图纸铺网格、上色。只算形状和颜色，没有材质、不碰场景（另外一条线先算好，见 geow.js）
//   断崖那一圈直直掉下去的三角形不要：那里有 rockcarve.js 雕的岩石
import * as THREE from 'three';
import { RK, fields, look, rockL, toL, turf } from './rockplan.js';

const { min, max, abs, ceil, hypot } = Math, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hOf = (D, F) => (x, z) => { const [s, t] = toL(D, x, z), h = rockL(D, s, t); return D.col ? h - 1.7 * (1 - ss(0.35, 0.6, turf(D, F, x, z))) : h; };   // 玄武岩：有柱子的地方，地面压到柱子底下
function grid(D, H, g) {
  const n = ceil((D.R * 1.42) / g), N = n * 2 + 1, P = new Array(N * N * 3), I = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 3, x = D.x + (i - n) * g, z = D.z + (j - n) * g; P[k] = x; P[k + 1] = H(x, z); P[k + 2] = z; }
  const y = (i) => P[i * 3 + 1], put = (a, b, c) => { const h = max(y(a), y(b), y(c)), l = min(y(a), y(b), y(c)); if (h < -9 || (h - l > g * 2.3 && h > 2)) return; I.push(a, b, c); };
  for (let j = 0; j + 1 < N; j++) for (let i = 0; i + 1 < N; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; if (abs(y(a) - y(d)) < abs(y(b) - y(c))) { put(a, d, b); put(a, c, d); } else { put(a, c, b); put(b, c, d); } }
  return { P, I };
}
function refine({ P, I }, H, want, len) {   // 要细的地方每条边切一半；两边的三角形一起切，所以没有缝（跟 conland.js 同一套）
  const M = new Map(), O = [], mid = (a, b) => { const k = a < b ? a * 2097152 + b : b * 2097152 + a; let m = M.get(k); if (m !== undefined) return m; m = -1; const x = (P[a * 3] + P[b * 3]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 2]) / 2; if (hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]) > len && want(x, z, (P[a * 3 + 1] + P[b * 3 + 1]) / 2)) { m = P.length / 3; P.push(x, H(x, z), z); } M.set(k, m); return m; };
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2], p = mid(a, b), q = mid(b, c), r = mid(c, a), n = (p >= 0) + (q >= 0) + (r >= 0);
    if (!n) O.push(a, b, c); else if (n === 3) O.push(a, p, r, p, b, q, r, q, c, p, q, r);
    else if (n === 1) { if (p >= 0) O.push(a, p, c, p, b, c); else if (q >= 0) O.push(a, b, q, a, q, c); else O.push(a, b, r, r, b, c); }
    else if (p < 0) O.push(r, q, c, a, b, q, a, q, r); else if (q < 0) O.push(a, p, r, p, b, c, p, c, r); else O.push(p, b, q, a, p, q, a, q, c);
  }
  return { P, I: O };
}
function toGeo({ P, I }) { const W = new Int32Array(P.length / 3).fill(-1), Q = [], J = new Array(I.length); for (let i = 0; i < I.length; i++) { const v = I[i]; if (W[v] < 0) { W[v] = Q.length / 3; Q.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } J[i] = W[v]; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Q), 3)); g.setIndex(Q.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(J), 1) : new THREE.BufferAttribute(new Uint16Array(J), 1)); return g; }
//   水边、沙滩＝沙；树底下＝松针（咖啡色）；空地＝草；太陡、有岩石冒出来的地方＝岩石
function paint(D, F, { C, fbm, noise2, rockCol, set }) {
  const needle = new THREE.Color('#6B4E33'), needle2 = new THREE.Color('#7D5F40'), gold = new THREE.Color('#8E9A4A'), g1 = new THREE.Color(), nd = new THREE.Color(), wood0 = D.k === 'g' || D.k === 'e' || D.k === 'f' ? 0.25 : 0.62;
  return (c, x, y, z, ny) => {
    if (y < -0.2) { c.copy(C.shallow).lerp(C.deep, min(1, -y / 14)).lerp(C.sand, ss(-9, -3, y)); return; }
    const steep = 1 - ny, K = look(D, F, F.K, x, z), n = fbm(x * 0.05, z * 0.05, D.sd), [s, t] = toL(D, x, z), sand = 2.3 + 1.4 * (n - 0.5);
    if (y < sand && K < 0.6 && steep < 0.3) { c.copy(C.sand).lerp(C.sandRock, 0.2 * n).lerp(C.wild, 0.35 * ss(sand - 0.7, sand, y)); return; }
    const wood = noise2(s * 0.045 + 31, t * 0.045 + 17, D.sd + 21); g1.copy(C.wild).lerp(C.lawn2, 0.55 * n).lerp(gold, (D.k === 'g' ? 0.5 : 0.22) * ss(0.45, 0.7, noise2(x * 0.03, z * 0.03, D.sd + 31))); nd.copy(needle).lerp(needle2, n); c.copy(g1).lerp(nd, wood0 * ss(0.40, 0.62, wood));
    let k = ss(0.27, 0.42, steep + 0.1 * (n - 0.5)); k = max(k, ss(-0.55, 0.0, look(D, F, F.T, x, z) - y)); if (D.col) k = max(k, 1 - ss(0.3, 0.6, turf(D, F, x, z))); if (k > 0.02) { c.lerp(rockCol(x, y, z), k); set(k); }
  };
}
// 画面上那张地面网格在 (x, z) 多高：跟 grid() 同一种格子、同一种斜线切法（走路用）
export function landTop(D) {
  const F = fields(D), h = hOf(D, F), g = D.R > 60 ? 2.3 : 1.9, C = new Map(), at = (i, j) => { const k = (i + 512) * 1024 + j + 512; let y = C.get(k); if (y === undefined) C.set(k, y = h(D.x + i * g, D.z + j * g)); return y; };
  return (x, z) => { const p = (x - D.x) / g, q = (z - D.z) / g, i = Math.floor(p), j = Math.floor(q), u = p - i, v = q - j, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (abs(a - d) < abs(b - c)) return u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
}
export function rockLand({ finish, set, isl, bush, ...P }) {
  const D = RK[isl.id], F = fields(D), H = hOf(D, F), col = paint(D, F, { ...P, set }), make = (q) => { const g = toGeo(q), p = g.attributes.position.array; let i = 0; return finish(g, () => p[i++ * 3 + 1], col); };
  const shore = (x, z, y) => abs(y) < 0.6 && look(D, F, F.K, x, z) < 0.6, g = D.R > 60 ? 2.3 : 1.9;
  const land = make(refine(refine(grid(D, H, g), H, shore, 1.2), H, shore, 0.7)), far = make(grid(D, H, D.R > 60 ? 6.5 : 5));
  return { land, far, knolls: null, bush };
}
