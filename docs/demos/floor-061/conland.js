// conland.js — 第 61 层 針葉島的地（2026-12-27 整座重做）：照 conplan.js 的图纸铺网格、上色。只算形状和颜色，没有材质、不碰场景（另外一条线先算好，见 geow.js）
//   · 绕着湾心一圈一圈铺，每一圈照剖面的弯折走（沙滩、台地边、崖顶、崖脚都刚好有一圈），所以崖边是利落的
import * as THREE from 'three';
import { BAY, CI, at, toL, pol, slice, hL, pathL, brookL, greenK, POOLS, LODGE, CAMP, LOOK, HW } from './conplan.js';

const { min, max, abs, floor, cos, sin, atan2, hypot, PI } = Math, TAU = PI * 2;
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NA = 460, STEPS = [6, 3, 3, 9, 6, 12, 7, 7, 9, 3, 13, 3, 2];   // 一圈几份；剖面每一段切几圈（湾底、沙滩、上木屋、第一层、岩坎、第二层、岩坎、第三层、山脊坡、山脊、大断崖、崖脚、水底）
const STEPS2 = [2, 2, 2, 5, 4, 6, 5, 4, 5, 2, 7, 2, 1];                      // 远的那份：半径方向也少切一点

function grid(NA, ST) {   // 所有点 + 三角形
  const NR = ST.reduce((a, b) => a + b, 1), P = [], idx = [];
  for (let k = 0; k < NA; k++) {
    const f = (k / NA) * TAU - PI, c = slice(f), q = c.q, K = [max(8, q[0] - 34), ...q, c.ro + 30]; for (let i = 1; i < K.length; i++) K[i] = max(K[i], K[i - 1] + 0.05);
    const put = (r) => { const s = BAY.s - r * cos(f), t = BAY.t + r * sin(f), [x, z] = at(s, t); P.push(x, hL(s, t), z); };
    put(K[0]); for (let j = 0; j < ST.length; j++) for (let i = 1; i <= ST[j]; i++) put(K[j] + ((K[j + 1] - K[j]) * i) / ST[j]);
  }
  const y = (i) => P[i * 3 + 1]; for (let k = 0; k < NA; k++) { const a = k * NR, b = ((k + 1) % NA) * NR; for (let i = 0; i + 1 < NR; i++) { const A = a + i, B = b + i, C = a + i + 1, E = b + i + 1; if (max(y(A), y(B), y(C), y(E)) < -9) continue; if (abs(y(A) - y(E)) < abs(y(B) - y(C))) idx.push(A, E, B, A, C, E); else idx.push(A, C, B, C, E, B); } }
  return { P, idx };
}
// 路边、溪边、水边的三角形再切细一次：一条边一条边地决定切不切，两边的三角形一起切，所以不会有缝
function refine({ P, idx }, minLen = 1.0, only = null) {   // only＝只切这一带
  const M = new Map(), out = [], want = (s, t, y) => { if (only) return only(s, t); const p = pathL(s, t); if (p && p[0] < 3.1) return true; const [d, , w] = brookL(s, t); if (d < w + 2.4 || POOLS.some((o) => hypot(s - o.s, t - o.t) < o.r + 2)) return true; if (abs(y) < 0.55) { const [f, r] = pol(s, t); return r < 80 && abs(f) < 1.15; } return false; };
  const mid = (a, b) => { const k = a < b ? a * 2097152 + b : b * 2097152 + a; let m = M.get(k); if (m !== undefined) return m; m = -1; const x = (P[a * 3] + P[b * 3]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 2]) / 2; if (hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]) > minLen) { const [s, t] = toL(x, z); if (want(s, t, (P[a * 3 + 1] + P[b * 3 + 1]) / 2)) { m = P.length / 3; P.push(x, hL(s, t), z); } } M.set(k, m); return m; };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2], p = mid(a, b), q = mid(b, c), r = mid(c, a), n = (p >= 0) + (q >= 0) + (r >= 0);
    if (!n) out.push(a, b, c); else if (n === 3) out.push(a, p, r, p, b, q, r, q, c, p, q, r);
    else if (n === 1) { if (p >= 0) out.push(a, p, c, p, b, c); else if (q >= 0) out.push(a, b, q, a, q, c); else out.push(a, b, r, r, b, c); }
    else if (p < 0) out.push(r, q, c, a, b, q, a, q, r); else if (q < 0) out.push(a, p, r, p, b, c, p, c, r); else out.push(p, b, q, a, p, q, a, q, c);
  }
  return { P, idx: out };
}
const toGeo = ({ P, idx }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1)); return g; };
// ───────── 颜色 ─────────
//   林子里是一层厚厚的松针（暖褐），透光的地方是草和青苔，路是踩实的土，溪边、瀑布边是湿石头
export function conColor({ C, fbm, noise2, rockCol, set }) {
  const needle = new THREE.Color('#6B4E33'), needle2 = new THREE.Color('#7D5F40'), moss = new THREE.Color('#5F7A35'), moss2 = new THREE.Color('#4B6A33'), dirt = new THREE.Color('#7A6248'), wet = new THREE.Color('#63645C'), T = new THREE.Color();
  return (c, x, y, z, ny) => {
    if (y < -0.2) { c.copy(C.shallow).lerp(C.deep, min(1, -y / 16)).lerp(C.sand, ss(-6, -2, y)); return; }
    const [s, t] = toL(x, z), [f, r] = pol(s, t), d = abs((f * 180) / PI), steep = 1 - ny, n = fbm(x * 0.05, z * 0.05, 641);
    const inBay = r < 72 && d < 60; if (y < 2.2 && inBay && steep < 0.35) { c.copy(C.sand).lerp(C.sandRock, 0.22 * n).lerp(needle, 0.25 * ss(1.5, 2.2, y)); return; }
    const green = greenK(s, t, y);   // 透光的地方、越靠山顶越多草
    c.copy(needle).lerp(needle2, n); T.copy(moss2).lerp(moss, n); c.lerp(T, 0.92 * green);
    const p = pathL(s, t); if (p) { const e = p[0] - HW + 0.7 * (noise2(x * 0.5, z * 0.5, 643) - 0.5); c.lerp(dirt, 0.85 * (1 - ss(-0.2, 0.9, e))); }
    let k = ss(0.27, 0.42, steep + 0.1 * (n - 0.5)); if (y < 3.4 && !inBay) k = max(k, 1 - ss(2.2, 3.4, y));
    const [e, , w] = brookL(s, t); let q = 1 - ss(w + 0.3, w + 2.4, e + 1.4 * (n - 0.5)); for (const o of POOLS) q = max(q, 1 - ss(o.r + 0.2, o.r + 2.2, hypot(s - o.s, t - o.t) + 1.4 * (n - 0.5))); if (q > 0) { c.lerp(wet, 0.8 * q); k = max(k, 0.95 * q); }
    const a = hypot(s - LOOK.s, t - LOOK.t); if (a < LOOK.r + 4) k = max(k, 0.9 * (1 - ss(LOOK.r, LOOK.r + 4, a + 2 * (n - 0.5))));
    if (k > 0.02) { c.lerp(rockCol(x, y, z), k); set(k); }
  };
}
export function conLand({ finish, set, knollGeo, spotsOn, isl, ...P }) {
  const make = (q) => { const g = toGeo(q), p = g.attributes.position.array; let i = 0; return finish(g, () => p[i++ * 3 + 1], conColor({ ...P, set })); }, camp = (r) => (s, t) => hypot(s - CAMP.s, t - CAMP.t) < r, land = make(refine(refine(refine(refine(grid(NA, STEPS)), 1.0, camp(11)), 0.8, camp(10)), 0.5, camp(9))), far = make(grid(230, STEPS2));
  const H = conTop(land), S = { x: isl.x, z: isl.z, R: isl.R * 0.9, seed: 77 }, near = (x, z, d) => isl.trees.some((t) => hypot(t.x - x, t.z - z) < d);
  const knolls = knollGeo(spotsOn(S, (x, z) => H(x, z) ?? -9, 46, (x, z, y, cv, sl) => { const [s, t] = toL(x, z), p = pathL(s, t); return y < 4 || sl > 0.8 || (p && p[0] < 4) || brookL(s, t)[0] < 9 || hypot(s - LODGE.s, t - LODGE.t) < 24 || hypot(s - CAMP.s, t - CAMP.t) < 9 || hypot(s - LOOK.s, t - LOOK.t) < 14 || near(x, z, 3) ? 0 : 0.15 + 0.7 * ss(0.15, 1.1, cv); }));
  return { land, far, knolls, bush: [] };
}
// ───────── 真正画出来的地多高（照三角面）：先把三角形登记到 3 米一格的格子里，问的时候只看那一格 ─────────
export function conTop(g) {   // 回 (x, z) => y（岛外面、湾里水深的地方回 null）
  const A = g.attributes.position, P = A.array instanceof Float32Array && !A.isInterleavedBufferAttribute ? A.array : Float32Array.from({ length: A.count * 3 }, (_, i) => A.getComponent((i / 3) | 0, i % 3)), I = g.index.array.slice(), /* 一定要自己留一份：切小格会就地重排原来那张 */ G = 3, X0 = CI.x - 234, Z0 = CI.z - 234, N = 156, nt = I.length / 3, at0 = new Uint32Array(N * N + 1), cl = (v) => min(N - 1, max(0, floor(v)));
  const box = (t, f) => { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, x0 = cl((min(P[a], P[b], P[c]) - X0) / G), x1 = cl((max(P[a], P[b], P[c]) - X0) / G), z0 = cl((min(P[a + 2], P[b + 2], P[c + 2]) - Z0) / G), z1 = cl((max(P[a + 2], P[b + 2], P[c + 2]) - Z0) / G); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) f(z * N + x); };
  for (let t = 0; t < nt; t++) box(t, (k) => at0[k + 1]++); for (let k = 0; k < N * N; k++) at0[k + 1] += at0[k]; const L = new Uint32Array(at0[N * N]), n = at0.slice(); for (let t = 0; t < nt; t++) box(t, (k) => { L[n[k]++] = t; });
  return (x, z) => {
    const i = floor((x - X0) / G), j = floor((z - Z0) / G); if (i < 0 || j < 0 || i >= N || j >= N) return null; const k = j * N + i; let y = null;
    for (let q = at0[k]; q < at0[k + 1]; q++) { const t = L[q] * 3, a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = P[a], az = P[a + 2], bx = P[b] - ax, bz = P[b + 2] - az, cx = P[c] - ax, cz = P[c + 2] - az, D = bx * cz - cx * bz; if (abs(D) < 1e-9) continue; const u = ((x - ax) * cz - cx * (z - az)) / D, v = (bx * (z - az) - (x - ax) * bz) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const h = P[a + 1] + (P[b + 1] - P[a + 1]) * u + (P[c + 1] - P[a + 1]) * v; if (y === null || h > y) y = h; }
    return y;
  };
}
export const conSize = () => ({ NA, STEPS, c: CI });
void atan2;
