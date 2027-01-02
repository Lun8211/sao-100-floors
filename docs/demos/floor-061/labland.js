// labland.js — 第 61 层 迷宮島的地（2026-12-26 整座重建）：照 labplan.js 的图纸铺网格。只算形状和颜色，没有材质、不碰场景（另外一条线先算好，见 geow.js）
//   · 一圈一圈绕着塔，每一圈都贴着悬崖的边走（不是平均分），所以崖边是利落的，三角形只要旧岛的一半
//   · 大道两边另外铺一条细的（verge，1.6 米一格），底下那层压低藏起来；走路问高度也照这两层真的三角面算（landTop），脚才不会陷进去、也不会浮着
import * as THREE from 'three';
import { mouths, mouthW, inMouth, TW, AX, HARBOR, paved, toAxis, at, slice, streamD, streamAt, labH, pools, rivW } from './labplan.js';

const { min, max, abs, floor, cos, sin, atan2, hypot, PI } = Math, TAU = PI * 2;
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, wrap = (a) => a - TAU * Math.round(a / TAU);

// ───────── 一圈分几份：大门方向、两条河那里密一点 ─────────
const ANG = (() => {
  const st = (d) => (d < 0.20 ? 0.0063 : abs(d - 0.5236) < 0.18 ? 0.0080 : 0.0152), H = [0]; let d = 0; while (d < PI) { d += st(d); H.push(d); }
  const k = PI / H[H.length - 1]; for (let i = 0; i < H.length; i++) if (H[i] > 0.7) H[i] = 0.7 + (H[i] - 0.7) * ((PI - 0.7) / (H[H.length - 1] - 0.7)); H[H.length - 1] = PI; void k;
  return Float64Array.from([...H.slice(1).reverse().map((q) => -q).slice(1), ...H]).slice();   // -π（跟 π 是同一条，只留一条）… 0 … π
})();
const NA = ANG.length;
const FACE = [-1, -0.72, -0.44, -0.2, 0.03, 0.26, 0.62, 1], MID = [0.17, 0.38, 0.68, 1], UNDER = [5, 14, 30, 55, 90, 135];
function rowsOf(d) {   // 这个方向上每一圈离塔中心几米；回 [阵列, 岸边是第几圈]
  const { S, c, w } = slice(d), R = [157, 170, 184]; let a = 184;
  for (let j = 0; j < 4; j++) { const lo = c[j] - w[j] - 6; for (const m of MID) R.push(a + (lo - a) * m);   /* 崖脚那边密一点：水潭在那里 */ for (const q of FACE) R.push(c[j] + q * w[j]); a = c[j] + w[j] + 6; R.push(a); }
  R.push((a + S - 2.5) / 2, S - 2.5, S); const iS = R.length - 1; for (const e of UNDER) R.push(S + e);
  for (let i = 1; i < iS; i++) R[i] = max(R[i], R[i - 1] + 0.4); for (let i = iS - 1; i > 0; i--) R[i] = min(R[i], R[i + 1] - 0.4); return [R, iS];
}
const LOW = (e) => 1.3 * (1 - ss(8, 12, e));   // 大道旁边：这一层压低，让细的那条盖在上面
// 石头底下的点：取四周 r 米里最低的地方（格子很大，台阶脚是凹角，照原来的高度拉直线会盖过台阶）
const dip = (x, z, y, r) => { for (let i = 0; i < 20; i++) { const a = (i / 10) * TAU, q = i < 10 ? r : r * 0.55; y = min(y, labH(x + cos(a) * q, z + sin(a) * q)); } return y; };
// ───────── 两条河、水潭底下细的那条（顺着河铺，两米多一格）─────────
//   底下那层在台地中间一格有二三十米长，河床、石滩、水边都画不准，看起来像水盖在草皮上。悬崖那几段照旧用底下那层（崖边才利落）
const BD = { r0: 176, dr: 2.4, n: 216, m: 28 };   // 铺到离塔 694 米（南边那条河的岸在 675 米；以前只到 646 米，最后那截露出底下压低的大格子）
const wrapD = (x, z) => wrap(atan2(z - TW.z, x - TW.x) - AX.a), POOLS = pools().map((p) => ({ ...p, d: wrapD(p.x, p.z) }));   // d＝水潭在哪个方向（河会转弯，水潭常常偏在河的一边）
const bedW = (r, sd) => { const mw = mouthW(r, sd), m0 = mouths()[sd].r0, v = rivW(r) + 10; return mw ? mw + 20 : v + (mouthW(m0, sd) + 20 - v) * min(1, max(0, (r - m0 + 40) / 38)); };   // 到了河口慢慢变宽
const bedHW = (r, sd) => { let h = bedW(r, sd); for (const p of POOLS) if (p.sd === sd) { const R = p.R + 10, e = abs(r - p.r), k = 1 - (e / (R + 12)) ** 2; if (k > 0) h = max(h, abs(wrap(p.d - streamD(r, sd))) * r + 1.12 * R * k); } return h; };   // 在离塔 r 米的地方，这一条往旁边铺几米
// 这一点在细的那条里面多深（几米）；0 以下＝不归它管
export const bedG = (x, z) => { const r = hypot(x - TW.x, z - TW.z); if (r < 172 || r > 694) return -9; const d = wrapD(x, z), sd = d < 0 ? -1 : 1, e = abs(wrap(d - streamD(r, sd))) * r; const mw = mouthW(r, sd), w = bedW(r, sd); if (e > max(46, w + 8)) return -9; let g = w - 1 - e; for (const p of POOLS) if (p.sd === sd) g = max(g, p.R + 9 - hypot(x - p.x, z - p.z)); if (g < -4) return g;
  const q = slice(d); for (let j = 0; j < 4; j++) g = min(g, abs(r - q.c[j]) - q.w[j] - 1.5); g = min(g, q.S - r + (mw ? 14 : -1), r - 175);   /* 河口：细的那条一直铺到水里 */ const [s, t] = toAxis(x, z); if (g > 0 && s > 150 && s < HARBOR.s0 + 20 && abs(t) < 130) g = min(g, paved(s, t, 16)[0] - 8.5); return g; };
const bedNode = (i, j, sd) => { const r = BD.r0 + i * BD.dr, u = ((j / BD.m) * 2 - 1) * bedHW(r, sd), a = AX.a + streamD(r, sd) + u / r; return [TW.x + cos(a) * r, TW.z + sin(a) * r]; };
const bedTop = (x, z, g) => labH(x, z) - 0.30 * (1 - ss(0.3, 3.2, g)) - (g < -4 ? 0.7 : 0);   // 边上压低一点，藏到底下那层下面
let BEDS = null;   // 两条各一份：每个角 [x, z, 高, 里面多深]
const beds = () => { if (!BEDS) { BEDS = {}; for (const sd of [-1, 1]) { const A = BEDS[sd] = new Float64Array((BD.n + 1) * (BD.m + 1) * 4); for (let i = 0; i <= BD.n; i++) for (let j = 0; j <= BD.m; j++) { const [x, z] = bedNode(i, j, sd), g = bedG(x, z), k = (i * (BD.m + 1) + j) * 4; A[k] = x; A[k + 1] = z; A[k + 2] = g > -4 || BD.r0 + i * BD.dr > mouths()[sd].r0 - 44 ? bedTop(x, z, g) : 0; A[k + 3] = g; } } } return BEDS; };
const bedKeep = (A, k) => { const n = (BD.m + 1) * 4, G = [A[k + 3], A[k + 7], A[k + n + 3], A[k + n + 7]], g = max(...G); return g > 0 && (min(...G) > -4 || (g > 1.5 && BD.r0 + floor(k / n) * BD.dr > mouths()[A === BEDS[1] ? 1 : -1].r0 - 40)); };   // 河口两边的崖一下子进一下子退：底下那层压低了的地方，细的这条一定要盖到，不然露出三角碎片
function bedGrid(pos, idx) {
  for (const sd of [-1, 1]) { const A = beds()[sd], M = BD.m + 1, id = new Int32Array((BD.n + 1) * M).fill(-1), node = (i, j) => { const k = i * M + j; if (id[k] < 0) { id[k] = pos.length / 3; pos.push(A[k * 4], A[k * 4 + 2], A[k * 4 + 1]); } return id[k]; };
    for (let i = 0; i < BD.n; i++) for (let j = 0; j < BD.m; j++) { if (!bedKeep(A, (i * M + j) * 4)) continue; const a = node(i, j), b = node(i, j + 1), c = node(i + 1, j), d = node(i + 1, j + 1); idx.push(a, b, c, b, d, c); } }
}
function bedY(x, z) {   // (x, z) 那里细的这条多高；不在里面回 null
  const r = hypot(x - TW.x, z - TW.z), fi = (r - BD.r0) / BD.dr; if (fi < 0 || fi >= BD.n) return null; const d = wrapD(x, z), sd = d < 0 ? -1 : 1, u = wrap(d - streamD(r, sd)) * r, j0 = floor(((u / bedHW(r, sd) + 1) / 2) * BD.m); if (j0 < -1 || j0 > BD.m) return null;
  const A = beds()[sd], M = BD.m + 1, i = floor(fi), n = M * 4; let y = null, bs = -0.01;
  for (const e of [0, -1, 1]) { const j = j0 + e, k = (i * M + j) * 4; if (j < 0 || j >= BD.m || !bedKeep(A, k)) continue; for (const [a, b, c] of [[k, k + 4, k + n], [k + 4, k + n + 4, k + n]]) { const bx = A[b] - A[a], bz = A[b + 1] - A[a + 1], cx = A[c] - A[a], cz = A[c + 1] - A[a + 1], D = bx * cz - cx * bz, p = ((x - A[a]) * cz - cx * (z - A[a + 1])) / D, q = (bx * (z - A[a + 1]) - (x - A[a]) * bz) / D, s = min(p, q, 1 - p - q); if (s > bs) { bs = s; y = A[a + 2] + (A[b + 2] - A[a + 2]) * p + (A[c + 2] - A[a + 2]) * q; } } if (bs > 0) break; }
  return y;
}
// 底下那层在 (x, z) 该多高：[画的高, 图纸的高]。细的那两条（路边、河床）盖着的地方压低藏起来
const baseY = (x, z) => { const h = labH(x, z), [s, t] = toAxis(x, z); let y = h; if (s > 153 && abs(t) < 130 && s < HARBOR.s0 + 18) { const e = paved(s, t, 13)[0]; if (e < 8) y = dip(x, z, y, e < 2 ? 11 : 6); y -= LOW(e); } return [y - 3 * ss(2, 7, bedG(x, z)), h]; };
// 接边：大格子一头在细的那条里面（压低了 1～3 米）、一头在外面，中间拉一条斜线，细的那条的边就会悬在半空 → 这种边（一头藏起来、一头露出来）一直对半切到 3 米以内。每条边切不切只看它的两头，所以隔壁两个三角形一定切在同一点，不会裂开
const fr = Math.fround, MIDS = new Map();
const midOf = (A, B) => { const x = fr((A[0] + B[0]) / 2), z = fr((A[2] + B[2]) / 2), k = x * 8192 + z; let m = MIDS.get(k); if (!m) { const [y, h] = baseY(x, z); MIDS.set(k, (m = [x, fr(y), z, h - y])); } return m; };
const cutE = (A, B) => { const l = hypot(A[0] - B[0], A[2] - B[2]); if (l < 3 || l > 60) return false; if (l > 4.2 && inMouth((A[0] + B[0]) / 2, (A[2] + B[2]) / 2, 30)) return true;   /* 河口的沙滩是凹的：长三角形会从细的那条底下冒出来，全部切细 */ const a = A[3] > 0.2, b = B[3] > 0.2; return a !== b || (l > 7 && (midOf(A, B)[3] > 0.2) !== a); };
// 一个三角形切成几个（没有要切的回 null）；角 [x, 高, z, 压低几米]
const cutT = (A, B, C) => { const a = cutE(A, B), b = cutE(B, C), c = cutE(C, A), n = a + b + c; if (!n) return null; const P = a && midOf(A, B), Q = b && midOf(B, C), R = c && midOf(C, A); if (n === 3) return [[A, P, R], [P, B, Q], [R, Q, C], [P, Q, R]]; if (n === 1) return a ? [[A, P, C], [P, B, C]] : b ? [[A, B, Q], [A, Q, C]] : [[A, B, R], [R, B, C]]; return !c ? [[P, B, Q], [A, P, Q], [A, Q, C]] : !a ? [[R, Q, C], [A, B, Q], [A, Q, R]] : [[A, P, R], [P, B, C], [P, C, R]]; };
function refine(pos, idx, low) {
  const V = (i) => [fr(pos[i * 3]), fr(pos[i * 3 + 1]), fr(pos[i * 3 + 2]), low[i]], id = new Map(), name = (A, i) => { if (i >= 0) return i; const k = A[0] * 8192 + A[2]; let n = id.get(k); if (n === undefined) { id.set(k, (n = pos.length / 3)); pos.push(A[0], A[1], A[2]); } return n; }, n0 = idx.length, add = [];
  for (let k = 0; k < n0; k += 3) {
    const I = [idx[k], idx[k + 1], idx[k + 2]], T = I.map(V), S = cutT(...T); if (!S) continue; const O = [], go = (t, d) => { const q = d < 7 ? cutT(...t) : null; if (q) for (const w of q) go(w, d + 1); else O.push(t.map((A) => name(A, T.indexOf(A) >= 0 ? I[T.indexOf(A)] : -1))); }; for (const t of S) go(t, 1);
    idx[k] = O[0][0]; idx[k + 1] = O[0][1]; idx[k + 2] = O[0][2]; for (let i = 1; i < O.length; i++) add.push(O[i][0], O[i][1], O[i][2]);
  }
  for (const i of add) idx.push(i);
}
export function ringGrid() {
  const pos = [], low = [], NR = rowsOf(0)[0].length;
  for (let k = 0; k < NA; k++) { const a = AX.a + ANG[k], ca = cos(a), sa = sin(a), [R, iS] = rowsOf(ANG[k]); for (let i = 0; i < NR; i++) { const x = TW.x + ca * R[i], z = TW.z + sa * R[i]; let [y, h] = baseY(x, z); if (i === iS && abs(h) < 1.2 && !inMouth(x, z, 14)) { y -= h; h = 0; } pos.push(x, y, z); low.push(h - y); } }
  const idx = []; for (let k = 0; k < NA; k++) { const p = k * NR, q = ((k + 1) % NA) * NR; for (let i = 0; i + 1 < NR; i++) idx.push(p + i, q + i, p + i + 1, p + i + 1, q + i, q + i + 1); }
  return { pos, idx, NR, low };
}

// ───────── 大道两边细的那条 ─────────
const VG = { d: 1.6, s0: 150.4, s1: 624, w: 110.4 };   // 两头都比「底下那层压低」的范围多一截，不然头尾会露出一道沟
const vNode = (s, t) => { const [x, z] = at(s, t), e = paved(s, t, 16)[0]; return labH(x, z) - 0.32 * ss(9, 13, e) - 0.55 * ss(-0.5, -1.7, e); };   /* 石头底下才压低；边上半米照原来的高度，人才跨得上石栏座 */
const vKeep = (E) => max(...E) > -1.9 && min(...E) < 12.4 && max(...E) < 14.4;
function verge(pos, idx) {
  const ns = Math.round((VG.s1 - VG.s0) / VG.d), nt = Math.round((VG.w * 2) / VG.d), id = new Int32Array((ns + 1) * (nt + 1)).fill(-1), E = new Float32Array((ns + 1) * (nt + 1));
  for (let i = 0; i <= ns; i++) for (let j = 0; j <= nt; j++) E[i * (nt + 1) + j] = paved(VG.s0 + i * VG.d, -VG.w + j * VG.d, 16)[0];
  const node = (i, j) => { const k = i * (nt + 1) + j; if (id[k] < 0) { const s = VG.s0 + i * VG.d, t = -VG.w + j * VG.d, [x, z] = at(s, t); id[k] = pos.length / 3; pos.push(x, vNode(s, t), z); } return id[k]; };
  for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { const k = i * (nt + 1) + j; if (!vKeep([E[k], E[k + 1], E[k + nt + 1], E[k + nt + 2]])) continue; const a = node(i, j), b = node(i, j + 1), c = node(i + 1, j), d = node(i + 1, j + 1); idx.push(a, b, c, b, d, c); /* 从上面看要逆时针，绕反了会变成朝下、整片黑 */ }
}
// (x, z) 那里细的那层多高；不在那条里面回 null
function vergeY(x, z) {
  const [s, t] = toAxis(x, z); if (s < VG.s0 || s > VG.s1 || abs(t) > VG.w) return null; const e = paved(s, t, 16)[0]; if (e > 14.4 || e < -3) return null;
  const u = (s - VG.s0) / VG.d, v = (t + VG.w) / VG.d, i = floor(u), j = floor(v), fu = u - i, fv = v - j, S = (a) => VG.s0 + a * VG.d, T = (b) => -VG.w + b * VG.d; if (!vKeep([paved(S(i), T(j), 16)[0], paved(S(i), T(j + 1), 16)[0], paved(S(i + 1), T(j), 16)[0], paved(S(i + 1), T(j + 1), 16)[0]])) return null;
  const b = vNode(S(i), T(j + 1)), c = vNode(S(i + 1), T(j)); if (fu + fv <= 1) { const a = vNode(S(i), T(j)); return a + (c - a) * fu + (b - a) * fv; } const d = vNode(S(i + 1), T(j + 1)); return d + (b - d) * (1 - fu) + (c - d) * (1 - fv);
}

// ───────── 做成几何 ─────────
export function labLandGeo(finish) {   // finish(几何)＝算法线、上色（isletgeo.js 的那套）
  const { pos, idx, NR, low } = ringGrid(); refine(pos, idx, low); const n0 = idx.length; verge(pos, idx); const n1 = idx.length; bedGrid(pos, idx); const g = new THREE.BufferGeometry(); g.userData.cut = [n0, n1];   /* 三层各从第几个号码开始（检查用） */ g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.rows = NR; return finish(g);
}
export function labFarGeo(finish) {   // 离岛 650 米外换的：每三个方向取一个、每道悬崖三圈
  const pos = [], A = []; for (let k = 0; k < NA; k += abs(ANG[k]) < 0.7 ? 5 : 3) A.push(ANG[k]); let NR = 0;
  for (const d of A) { const { S, c, w } = slice(d), a = AX.a + d, R = [157, 200]; for (let j = 0; j < 4; j++) { const lo = R[R.length - 1], hi = c[j] - w[j]; R.push((lo + hi) / 2, hi, c[j] + w[j] * 0.1, c[j] + w[j]); } R.push(S, S + 30, S + 135); for (let i = 1; i < R.length; i++) R[i] = max(R[i], R[i - 1] + 0.4); NR = R.length; for (const r of R) { const x = TW.x + cos(a) * r, z = TW.z + sin(a) * r, [s, t] = toAxis(x, z); let y = labH(x, z); if (s > 150 && abs(t) < 150 && s < HARBOR.s0 + 20) { const e = paved(s, t, 23)[0]; if (e < 7) y = dip(x, z, y, 19); y -= 1.8 * (1 - ss(4, 22, e)); } pos.push(x, y, z); } }
  const idx = [], n = A.length; for (let k = 0; k < n; k++) { const p = k * NR, q = ((k + 1) % n) * NR; for (let i = 0; i + 1 < NR; i++) idx.push(p + i, q + i, p + i + 1, p + i + 1, q + i, q + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return finish(g);
}

// ───────── 真正画出来的地多高（照三角面）─────────
export function labLandTop(p) {   // p＝位置的 BufferAttribute；回 (x, z) => y（塔肚子里、太远的回 null）
  const iS = rowsOf(0)[1], LO = new Map(), P4 = (n) => { let q = LO.get(n); if (!q) { const x = p.getX(n), y = p.getY(n), z = p.getZ(n); let h = labH(x, z); if (n % NR === iS && abs(h) < 1.2 && !inMouth(x, z, 14)) h = 0; LO.set(n, (q = [x, y, z, h - y])); } return q; };
  const inT = (A, B, C, x, z) => { const bx = B[0] - A[0], bz = B[2] - A[2], cx = C[0] - A[0], cz = C[2] - A[2], D = bx * cz - cx * bz, u = ((x - A[0]) * cz - cx * (z - A[2])) / D, v = (bx * (z - A[2]) - (x - A[0]) * bz) / D; return [min(u, v, 1 - u - v), A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v]; };
  const fine = (T, x, z) => { for (let d = 0; d < 8; d++) { const S = d < 7 ? cutT(...T) : null; if (!S) break; let b = null, bs = -1e9; for (const t of S) { const q = inT(t[0], t[1], t[2], x, z)[0]; if (q > bs) { bs = q; b = t; } } T = b; } return inT(T[0], T[1], T[2], x, z)[1]; };
  const NR = rowsOf(0)[0].length, X = (k, i) => p.getX(k * NR + i) - TW.x, Z = (k, i) => p.getZ(k * NR + i) - TW.z;
  const near = (px, pz, r, d) => { const s = px * AX.ca + pz * AX.sa, t = pz * AX.ca - px * AX.sa; return (s > 100 && abs(t) < 175) || (r > 160 && r < 700 && abs(abs(d) - 0.5236) < 0.24 + 60 / r); };   // 只有河、路旁边的才可能切过
  const base = (x, z) => {
    const px = x - TW.x, pz = z - TW.z, r = hypot(px, pz); if (r < 158 || r > 790) return null; const d = wrap(atan2(pz, px) - AX.a); let lo = 0, hi = NA;   // ANG 从 -π 附近排到 π
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ANG[m] <= d) lo = m; else hi = m; } let k = lo; if (d < ANG[0]) k = NA - 1; const q = (k + 1) % NA;
    const side = (i) => { const ax = X(k, i), az = Z(k, i), bx = X(q, i), bz = Z(q, i); return (bx - ax) * (pz - az) - (bz - az) * (px - ax); }, s0 = side(0) < 0; let a = 0, b = NR - 1; if (side(NR - 1) < 0 === s0) return null; while (b - a > 1) { const m = (a + b) >> 1; if (side(m) < 0 === s0) a = m; else b = m; }
    const tri = (A, B, C) => { const ax = p.getX(A) - TW.x, az = p.getZ(A) - TW.z, bx = p.getX(B) - TW.x - ax, bz = p.getZ(B) - TW.z - az, cx = p.getX(C) - TW.x - ax, cz = p.getZ(C) - TW.z - az, D = bx * cz - cx * bz, u = ((px - ax) * cz - cx * (pz - az)) / D, v = (bx * (pz - az) - (px - ax) * bz) / D; return [min(u, v, 1 - u - v), p.getY(A) + (p.getY(B) - p.getY(A)) * u + (p.getY(C) - p.getY(A)) * v]; };
    const T0 = tri(k * NR + a, q * NR + a, k * NR + a + 1), T1 = tri(k * NR + a + 1, q * NR + a, q * NR + a + 1); const N = T0[0] > T1[0] ? [k * NR + a, q * NR + a, k * NR + a + 1] : [k * NR + a + 1, q * NR + a, q * NR + a + 1]; return near(px, pz, r, d) ? fine(N.map(P4), x, z) : T0[0] > T1[0] ? T0[1] : T1[1];
  };
  return (x, z) => { let y = null; for (const v of [vergeY(x, z), bedY(x, z), base(x, z)]) if (v !== null && (y === null || v > y)) y = v; return y; };
}

// ───────── 颜色 ─────────
//   草地、碎石坡、岩壁（陡的地方，terrRock）、河边湿石头、大道边踩秃的泥地、沙滩。C＝isletgeo.js 的颜色表；rock(x, y, z)＝岩石色；set(k)＝这一点露几成岩石
export function labColor({ C, fbm, noise2, rockCol, moss, set, steepK }) {
  const dirt = new THREE.Color('#8E7B5E'), wet = new THREE.Color('#85857A'), bed = new THREE.Color('#4C8E9C'), gold = new THREE.Color('#8DA24E'), P = pools();
  return (c, x, y, z, ny) => {
    if (y < -0.2) { c.copy(C.shallow).lerp(C.deep, min(1, -y / 14)).lerp(C.sand, ss(-9, -3.5, y)); return; }
    const steep = 1 - ny, n = fbm(x * 0.04, z * 0.04, 13); if (y < 1.5 && steep < 0.3) { c.copy(C.sand).lerp(C.sandRock, 0.2 * n); return; }
    c.copy(C.wild).lerp(C.lawn2, n * 0.55).lerp(gold, 0.42 * ss(0.5, 0.78, noise2(x * 0.017, z * 0.017, 19))).lerp(C.sand, 0.8 * (1 - ss(1.5, 3.2, y)));
    c.lerp(moss, 0.5 * ss(0.35, 0.7, fbm(x * 0.035, z * 0.035, 9)) * (1 - ss(0.55, 0.85, steep)));
    let k = ss(steepK[0], steepK[1], steep + 0.10 * (n - 0.5)); const [e, sd, r] = streamAt(x, z); const V = rivW(r); const ro = 3.4 * (noise2(x * 0.16, z * 0.16, 29) - 0.5) + 1.6 * (noise2(x * 0.5, z * 0.5, 31) - 0.5); let q = r < 694 && r > 176 ? 1 - ss(V + 0.8, V + 4.4, e + ro) : 0, w = r < 694 && r > 186 ? 1 - ss(V - 3.8, V - 0.6, e) : 0; for (const p of P) { const o = hypot(x - p.x, z - p.z) - p.R; if (o < 8) { q = max(q, 1 - ss(0.8, 5.6, o + ro)); w = max(w, 1 - ss(-4, -0.5, o)); } }
    const mw = r < 760 ? mouthW(r, sd) : 0; if (mw && e > V + 1 && e < mw + 28) k *= ss(3.0, 4.6, y);   // 河口两旁：低的地方是沙，不要一角角的岩石
    q *= ss(2.8, 4.6, y);   // 河口沙滩上不要石头斑
    if (q > 0) { c.lerp(wet, 0.75 * q); k = max(k, 0.97 * q); }
    const [s, t] = toAxis(x, z); if (s > 150 && s < 640 && abs(t) < 130) { const u = 1 - ss(0.4, 3.4 + 2.2 * n, paved(s, t, 7)[0]); if (u > 0) c.lerp(dirt, 0.62 * u); }   // 路边踩秃的一条
    if (k > 0) { c.lerp(rockCol(x, y, z), k); set(k); }
    if (w > 0) c.lerp(bed, 0.85 * w * (1 - ss(0.35, 0.75, steep)));   // 水底偏青：一公里外不画水面的时候，看起来也是一条河
  };
}
