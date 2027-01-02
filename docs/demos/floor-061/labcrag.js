// labcrag.js — 第 61 层 迷宮島的岩峰、崖上的真石头、巨石剑、古老遗迹（2026-12-26 整座重建）
//   以前（第一版骨架）：悬崖只是地形网格，边又平又齐，从城里看像一叠盘子 → 这里顺着图纸的四道崖线长出一根根岩柱、岩架、崩石，两侧和后面立一圈岩峰，岸边外面几座海蚀柱
//   · 岩石全部用岛的地形材质（ctx.land().material，aRock＝3）：裂纹、颜色跟崖壁接成一体，也不用多编一支着色器
//   · 岩柱怎么来：花岗岩会顺着三组节理裂开 → 一根＝一个切过角的多边形，往上一段一段叠，每一段的边都错开一点（错开的地方就是岩架，着色器会在平的地方长草）；整座岛的岩层朝同一边斜，才像同一块山裂开的
//   · 远近两份用同一张清单（survey）：远的一次叫画（岩峰＋大岩柱＋六把剑的轮廓），近的照方向切成 7 段。镜头旁边 3 段画细的，其他段还是画远的那份；加上石材、叶子，不管站哪里最多 6 次叫画
//   · 遗迹的故事：第二层台地上有一条旧路：从中间那个广场外面的剑旁边穿过半座尖拱、两排越走越残的列柱，消失在松林里；另一头在下一层：崖脚几级埋在草里的石阶、一高一矮的门柱、一座残破的神殿（正对着下广场，广场边有一条小径走过去）。北边那把剑已经被藤和树根缠住
//   🔴 挡人的清单（solids）在开网页那一下就要交出去，所以 survey 只用图纸的算式（不等网格）；细的形状等人走近才做
import * as THREE from 'three';
import { AX, TW, MONU, PLZ, at, labH, nearRoad, nearStream, nearStream0, onRing, rivW, slice, streamAt, streamD } from './labplan.js';
import { labLandTop } from './labland.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变
import { rng, noise2 } from './dmath.js';
import { NZ_GLSL, NZ_U } from './noise.js';
import { THRU } from './labthru.js';

const { PI, abs, atan2, ceil, cos, floor, hypot, max, min, round, sign, sin, sqrt } = Math, TAU = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a) => a - TAU * round(a / TAU);
const DIP = [0.10, -0.055];   // 岩层往哪边斜（每米高几米）：整座岛同一个方向

// ═════════ 一、共用的小工具 ═════════
// 一袋还没变成网格的三角面。r＝岩石（地形材质）、不是 r＝石材（带颜色和青苔）
const bag = () => ({ p: [], n: [], c: [], m: [], u: [], i: [] });
// 把一块（顶点 V：[x, y, z, …]、三角面 F）放进袋子：转角小于 cr 的面磨圆，大于的留利边。col＝[r, g, b] 或 (第几个顶点) => [r, g, b, 青苔]
const FN = [], ACC = []; let FLAT = false;
function emit(b, V, F, cr = 0.80, col = null, ms = 0) {
  if (cr > 0.99 || FLAT) { for (let f = 0; f < F.length; f += 3) { const a = F[f] * 3, q = F[f + 1] * 3, c = F[f + 2] * 3, ux = V[q] - V[a], uy = V[q + 1] - V[a + 1], uz = V[q + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 1 / (sqrt(x * x + y * y + z * z) || 1); b.p.push(V[a], V[a + 1], V[a + 2], V[q], V[q + 1], V[q + 2], V[c], V[c + 1], V[c + 2]); b.n.push(x * l, y * l, z * l, x * l, y * l, z * l, x * l, y * l, z * l); } return; }   // 远的那份：每个面平平的就好，快很多
  const nf = F.length / 3, nv = V.length / 3; FN.length = 0; while (ACC.length < nv) ACC.push([]); for (let i = 0; i < nv; i++) ACC[i].length = 0;
  for (let f = 0; f < nf; f++) { const a = F[f * 3] * 3, q = F[f * 3 + 1] * 3, c = F[f * 3 + 2] * 3, ux = V[q] - V[a], uy = V[q + 1] - V[a + 1], uz = V[q + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z); if (l < 1e-7) { FN.push(null); continue; } FN.push([x / l, y / l, z / l, l]); for (let k = 0; k < 3; k++) ACC[F[f * 3 + k]].push(f); }
  const seen = new Map();
  for (let f = 0; f < nf; f++) {
    const N = FN[f]; if (!N) continue;
    for (let k = 0; k < 3; k++) {
      const v = F[f * 3 + k]; let x = 0, y = 0, z = 0; for (const g of ACC[v]) { const M = FN[g]; if (M[0] * N[0] + M[1] * N[1] + M[2] * N[2] > cr) { x += M[0] * M[3]; y += M[1] * M[3]; z += M[2] * M[3]; } } const l = sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
      const key = v * 1e6 + round((x + 1) * 24) * 2500 + round((y + 1) * 24) * 50 + round((z + 1) * 24); let id = seen.get(key);
      if (id === undefined) { id = b.p.length / 3; seen.set(key, id); b.p.push(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]); b.n.push(x, y, z); if (col) { const c = typeof col === 'function' ? col(v) : col; b.c.push(c[0], c[1], c[2]); b.m.push(c.length > 3 ? c[3] : ms); } }
      b.i.push(id);
    }
  }
}
const A3 = (a, n, norm, T = Float32Array) => new THREE.BufferAttribute(a instanceof T ? a : T.from(a), n, norm);
const pack = (a, k) => { const o = new Int16Array(a.length); for (let i = 0, n = o.length; i < n; i++) o[i] = a[i] * k; return o; };
function rockGeo(b, ball = null) {   // ball＝已经知道多大一颗球（不用再量一遍）
    // 岩石：attribute 跟地形一模一样（同一支着色器）
  const g = new THREE.BufferGeometry(), n = b.p.length / 3; g.setAttribute('position', A3(b.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(pack(b.n, 32767), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(n * 3).fill(69), 3, true)); g.setAttribute('aPave', new THREE.BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('aRock', new THREE.BufferAttribute(new Uint8Array(n).fill(3), 1));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), 1)); if (ball) g.boundingSphere = ball; else g.computeBoundingSphere(); return g;
}
function stoneGeo(b) {
  const g = new THREE.BufferGeometry(), n = b.p.length / 3; g.setAttribute('position', A3(b.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(pack(b.n, 32767), 3, true)); g.setAttribute('color', A3(b.c, 3)); g.setAttribute('aMs', A3(b.m, 1)); if (b.u.length) g.setAttribute('uv', A3(b.u, 2));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), 1)); g.computeBoundingSphere(); return g;
}

// ═════════ 二、岩石的形状 ═════════
const lift = (n, k) => { for (; k < n.length; k += 3) { const y = n[k + 1] + 0.30 * (1 - abs(n[k + 1])), l = 1 / sqrt(n[k] * n[k] + y * y + n[k + 2] * n[k + 2]); n[k] *= l; n[k + 1] = y * l; n[k + 2] *= l; } };   // 直立的石头面法线往上抬一点：跟旁边斜斜的崖壁吃到差不多的天光，不会黑一块
// 一根岩柱的平面：长方块切掉几个角（2～3 组节理）；crack＝哪几条边上裂开一道深缝。回 [[u, v], …]（逆时针，±1 上下）
function plan(R, crack) {
  let P = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { if (R() < 0.14) continue; const a = atan2(j, i) + (R() - 0.5) * 0.9, x = cos(a), y = sin(a), d = 0.98 + 0.26 * R(), o = []; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], e = p[0] * x + p[1] * y - d, f = q[0] * x + q[1] * y - d; if (e <= 0) o.push(p); if (e * f < 0) { const t = e / (e - f); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } P = o; }
  for (; crack > 0; crack--) {   // 裂缝：挑最长的一条边，中间塞进一个窄窄的凹口
    let b = 0, L = 0; for (let k = 0; k < P.length; k++) { const q = P[(k + 1) % P.length], l = hypot(q[0] - P[k][0], q[1] - P[k][1]) * (q.k || P[k].k ? 0.6 : 1); if (l > L) { L = l; b = k; } }
    const p = P[b], q = P[(b + 1) % P.length], t = 0.32 + 0.36 * R(), w = 0.10 / max(L, 0.4), dx = q[0] - p[0], dy = q[1] - p[1], dp = 0.2 + 0.25 * R(), A = [p[0] + dx * (t - w), p[1] + dy * (t - w)], C = [p[0] + dx * (t + w * 1.4), p[1] + dy * (t + w * 1.4)], B = [p[0] + dx * t + (-dy / L) * dp, p[1] + dy * t + (dx / L) * dp]; A.k = B.k = C.k = 1; P.splice(b + 1, 0, A, B, C);
  }
  return P;
}
// 一根岩柱。o：x z 中心、y0 y1 底和顶、a b 半宽（a＝沿着 yaw、b＝垂直）、yaw、tp 顶端剩几成粗、pt 顶有多尖（0 平 ～ 1 尖）、lx lz 顶往哪边歪几米、bands 几段、det 0 远 1 近 2 近而且细
function column(bg, o, det) {
  const R = rng(o.seed * 7919 + 13), P = plan(R, det === 0 ? 0 : o.cr ? (det === 1 ? 1 : o.cr) : det === 1 && o.seed % 5 < 4 ? 0 : 1), m = P.length, H = o.y1 - o.y0, nb = det === 0 ? o.fr || 1 : o.bands, ca = cos(o.yaw), sa = sin(o.yaw), sz = min(o.a, o.b), V = [], F = [], Rr = rng(o.seed * 31 + 7);
  const T = [0]; for (let k = 1; k < nb; k++) T.push((k + (Rr() - 0.5) * 0.62) / nb); T.push(1);
  let ox = 0, oz = 0, rows = 0; const amp = (o.st || o.sd ? 0.10 : 0.055) + 0.05 * Rr(), scale = (t) => (o.st ? (1 - 0.10 * ss(0.30, 0.34, t) - 0.10 * ss(0.58, 0.62, t) - 0.17 * ss(0.80, 0.84, t)) * mix(1, o.tp, t) : mix(1, o.tp, Math.pow(t, 0.85))) + 0.12 * (1 - ss(0, 0.16, t)), J = Array.from({ length: m }, () => 1);
  const ring = (t, s, lift, jag) => {
    for (let i = 0; i < m; i++) {
      const u = P[i][0] * o.a * s * J[i] + ox, v = P[i][1] * o.b * s * J[i] + oz, x = o.x + u * ca - v * sa + (o.lx || 0) * t * t, z = o.z + u * sa + v * ca + (o.lz || 0) * t * t; let y = o.y0 + H * t + lift;
      if (t > 0) y += DIP[0] * (x - o.x) + DIP[1] * (z - o.z) + jag * (noise2(x * 0.31, z * 0.31, o.seed & 255) - 0.5);
      if (t > 0.5 && o.cp) y += o.cp * ((x - o.x) * ca + (z - o.z) * sa) * (t - 0.5) * 2;
      const w = 0.09 * sz * (noise2(x * 0.17 + y * 0.13, z * 0.17 - y * 0.09, 91) - 0.5); V.push(x + ca * w, y, z + sa * w);
    }
    if (rows) for (let i = 0; i < m; i++) { const a = (rows - 1) * m + i, b = (rows - 1) * m + ((i + 1) % m), c = a + m, d = b + m; F.push(a, c, b, b, c, d); } rows++;
  };
  for (let k = 0; k < nb; k++) {
    for (let i = 0; i < m; i++) J[i] = 1 + (Rr() - 0.5) * 2 * amp * (P[i].k ? 0.5 : 1); if (k) { ox += (Rr() - 0.5) * 0.16 * sz; oz += (Rr() - 0.5) * 0.16 * sz; }
    const last = k === nb - 1, s0 = scale(T[k]) * (k && Rr() < 0.16 ? 1.035 : 1), s1 = scale(T[k + 1]) * (last && o.pt ? 1 - 0.55 * o.pt : 1); ring(T[k], s0, k ? 0.12 : 0, det ? 1.9 : 0);
    if (det === 2 && o.st && k && (T[k + 1] - T[k]) * H > 9) { for (let i = 0; i < m; i++) J[i] *= 1 + (Rr() - 0.5) * 0.07; ring(mix(T[k], T[k + 1], 0.35 + 0.3 * Rr()), mix(s0, s1, 0.45), 0, 1.5); }
    ring(T[k + 1], s1, 0, last ? sz * (0.35 + 0.9 * (o.pt || 0)) : 1.9);
  }
  { let x = 0, y = 0, z = 0; const q = (rows - 1) * m; for (let i = 0; i < m; i++) { x += V[(q + i) * 3]; y += V[(q + i) * 3 + 1]; z += V[(q + i) * 3 + 2]; } const c = V.length / 3; V.push(x / m + (Rr() - 0.5) * 0.3 * sz, y / m + sz * (0.10 + 0.8 * (o.pt || 0)) * (0.6 + 0.6 * Rr()), z / m + (Rr() - 0.5) * 0.3 * sz); for (let i = 0; i < m; i++) F.push(q + i, c, q + ((i + 1) % m)); }
  if (o.c0) { let x = 0, y = 0, z = 0; for (let i = 0; i < m; i++) { x += V[i * 3] / m; y += V[i * 3 + 1] / m; z += V[i * 3 + 2] / m; } const c = V.length / 3; V.push(x, y + sz * 0.35, z); for (let i = 0; i < m; i++) F.push((i + 1) % m, c, i); }   // 石拱：从底下看得到
  const n0 = bg.n.length; emit(bg, V, F, det ? 0.92 : 0.995); lift(bg.n, n0);
}
// 有棱有角的石块：方块被十来刀切掉角。kind：0 崩落的石头、1 石板、2 切过的石材（只崩掉几个角）。回 [[法线, 一圈点], …]（半径 1 上下）
const HULLS = new Map();
function hull(kind, seed) {
  const key = kind * 100 + seed, h = HULLS.get(key); if (h) return h; const R = rng(key * 733 + 5), P = [], add = (x, y, z, d) => { const l = hypot(x, y, z); P.push([x / l, y / l, z / l, d]); }, t = (a) => (R() - 0.5) * 2 * a;
  if (kind === 3) { add(1, t(0.03), t(0.05), 1); add(-1, t(0.03), t(0.05), 1); add(t(0.05), t(0.03), 1, 1); add(t(0.05), t(0.03), -1, 1); add(t(0.02), 1, t(0.02), 1); add(0, -1, 0, 1); for (let k = 0; k < 2; k++) add(sign(t(1)), 0.12, sign(t(1)), 1.414 * (0.80 + 0.12 * R())); add(1, 1.1, 0, 1.38); add(0, 1.1, -1, 1.38); }
  else if (kind === 2) { for (const s of [1, -1]) { add(s, t(0.015), t(0.015), 1); add(t(0.015), s, t(0.015), 1); add(t(0.015), t(0.015), s, 1); } { const E = [[1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1]], q = floor(R() * 4); for (let k = 0; k < 3; k++) add(...E[(q + k) % 4], 1.414 * (0.93 + 0.04 * R())); } add(sign(t(1)), 1, sign(t(1)), 1.732 * (0.70 + 0.2 * R())); }
  else {
    add(1, t(0.12), t(0.1), 0.78 + 0.2 * R()); add(-1, t(0.2), t(0.1), 0.78 + 0.2 * R()); add(t(0.12), t(0.15), 1, 0.7 + 0.25 * R()); add(t(0.1), t(0.15), -1, 0.7 + 0.25 * R()); add(t(0.2), 1, t(0.2), 0.72 + 0.2 * R()); add(t(0.1), -1, t(0.1), 0.85);
    for (let k = 0; k < (kind ? 4 : 6); k++) { const a = R() * TAU, e = -0.35 + 1.25 * R(), q = sqrt(max(0.03, 1 - e * e)); add(cos(a) * q, e, sin(a) * q, 0.78 + 0.26 * R()); }
  }
  const out = []; for (let i = 0; i < P.length; i++) {
    const [nx, ny, nz, d] = P[i], u = abs(ny) < 0.8 ? [nz, 0, -nx] : [0, nz, -ny], l = hypot(...u), a = u.map((v) => v / l), b = [ny * a[2] - nz * a[1], nz * a[0] - nx * a[2], nx * a[1] - ny * a[0]]; let q = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([s, v]) => [nx * d + a[0] * s + b[0] * v, ny * d + a[1] * s + b[1] * v, nz * d + a[2] * s + b[2] * v]);
    for (let j = 0; j < P.length && q.length; j++) { if (j === i) continue; const w = P[j], D = (p) => p[0] * w[0] + p[1] * w[1] + p[2] * w[2] - w[3], o = []; for (let k = 0; k < q.length; k++) { const p = q[k], r = q[(k + 1) % q.length], x = D(p), y = D(r); if (x <= 0) o.push(p); if (x * y < 0) { const s = x / (x - y); o.push([p[0] + (r[0] - p[0]) * s, p[1] + (r[1] - p[1]) * s, p[2] + (r[2] - p[2]) * s]); } } q = o; }
    if (q.length > 2 && !(kind === 3 && ny < -0.9)) out.push([[nx, ny, nz], q]);   // 铺在地上的石板：底面看不到
  }
  HULLS.set(key, out); return out;
}
const M4 = new THREE.Matrix4(), M3 = new THREE.Matrix3(), VA = new THREE.Vector3(), VB = new THREE.Vector3(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), EU = new THREE.Euler();
// 放一块。M＝摆哪（含大小）；col＝石材的颜色（岩石不给）；gy＝那里的地多高（贴地的一圈暗一点、绿一点）
function block(b, M, kind, seed, col = null, ms = 0, gy = -1e9) {
  const n0 = b.n.length; M3.getNormalMatrix(M); for (const [n, q] of hull(kind, seed)) { const k = b.p.length / 3; VA.set(...n).applyMatrix3(M3).normalize(); for (const p of q) { VB.set(...p).applyMatrix4(M); b.p.push(VB.x, VB.y, VB.z); b.n.push(VA.x, VA.y, VA.z); if (col) { const e = 1 - ss(0, 0.9, VB.y - gy), s = 1 - 0.38 * e; b.c.push(col[0] * s, col[1] * s, col[2] * s); b.m.push(ms + 0.5 * e); } } for (let j = 2; j < q.length; j++) b.i.push(k, k + j - 1, k + j); } if (!col) lift(b.n, n0);
}
const place = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => M4.compose(VA.set(x, y, z), QA.setFromEuler(EU.set(rx, ry, rz, 'YXZ')), VB.set(sx, sy, sz));

// ═════════ 三、清单：哪里放什么（只有数字，开网页时算一次）═════════
// 岩峰（2026-12-26）：一座主峰（165 米）、三座 87～104 米、六座 47～63 米，其他是 8～30 米的小石笋围在大的脚边。
//   左右不对称：北边是主峰带着一座高的往外降下去；南边是低一点、长一点的一串。[偏离大门几度, 靠哪道崖（0～3；9＝岸边外面的海蚀柱）, 往外几米, 多高（从脚下算）, 多粗, 哪一种]
//   种类：main 主峰、fort 胖胖的城堡岩、needle 细长的石针、twin 两座靠在一起、arch 中间穿洞的天然石拱、shard 小石笋、空的＝一般。🔴 正面 ±48 度以内不准有（挡大门、瀑布）
const PEAKS = [
  [57, 1, 0, 165, 35, 'main'], [68, 1, 26, 104, 17, ''], [49.5, 1, -8, 21, 6.5, 'shard'], [51.5, 1, 44, 11, 5, 'shard'], [61, 1, 56, 17, 6, 'shard'], [48.5, 1, 16, 9, 4, 'shard'],
  [76, 2, 0, 58, 14, 'twin'], [82, 2, 8, 14, 6, 'shard'], [92, 1, 2, 50, 26, 'fort'], [99, 1, 14, 22, 7, 'shard'], [111, 2, 0, 30, 6.5, 'needle'], [117, 1, 6, 12, 7, 'shard'],
  [133, 1, 4, 63, 10, 'needle'], [138, 1, 10, 19, 7, 'shard'], [158, 1, 2, 92, 18, ''], [165, 1, 12, 27, 8, 'shard'], [152, 1, 10, 10, 5, 'shard'],
  [-56, 0, 6, 26, 8, 'shard'], [-61, 1, 8, 12, 6, 'shard'], [-67, 1, 0, 61, 14, ''], [-72, 1, 8, 24, 7.5, 'shard'], [-79, 1, 4, 87, 16, 'needle'], [-85, 1, 12, 17, 6, 'shard'],
  [-92, 1, 4, 47, 24, 'fort'], [-99, 1, 6, 28, 8, 'shard'], [-108, 1, 4, 30, 6.5, 'needle'], [-115, 1, 6, 14, 7, 'shard'], [-122, 2, 0, 9, 5, 'shard'], [-147, 1, 2, 55, 13, 'twin'], [-153, 1, 10, 15, 6, 'shard'],
  [-57, 9, 40, 47, 21, 'arch'], [-63, 9, 58, 11, 4.5, 'shard'], [-52, 9, 28, 7, 4, 'shard'], [70, 9, 34, 57, 10, 'needle'], [65.5, 9, 42, 9, 4, 'shard'], [74, 9, 52, 16, 5, 'shard'], [87, 9, 30, 20, 7, 'shard'], [121, 9, 34, 12, 6, 'shard'], [-102, 9, 32, 18, 6.5, 'shard'], [-152, 9, 30, 15, 6.5, 'shard']];
// 一座岩峰由哪几根柱子拼起来。a0＝从塔往外的方向；回 [{ x, z, y0, y1, a, b, … }]（给 column 用）
function crag(kind, x, z, y0, yg, H, rad, a0, S, sea) {
  const R = rng(S), L = [], put = (e, f, h, a, b, o = {}) => L.push({ x: x + cos(e) * f, z: z + sin(e) * f, y0, y1: yg + h, a, b, yaw: a0 + R() * 1.4, tp: 0.72, pt: 0.35, lx: 0, lz: 0, bands: max(2, round(h / 13)), seed: S + L.length * 7, sd: 1, ...o });
  if (kind === 'main') {   // 主峰：一根大柱，十四根肩膀一路往外、往湖边降下去（从城里看是一条斜斜的山脊，不是一根柱子）
    put(0, 0, H, rad * 0.60, rad * 0.50, { yaw: a0 + 0.3, tp: 0.60, pt: 0.75, st: 1, bands: 9, cr: 3, fr: 5, lx: cos(a0) * -4, lz: sin(a0) * -4 });
    for (const [f, e, h, w, pt] of [[0.34, 2.5, 0.87, 0.36, 0.7], [0.42, -0.5, 0.79, 0.40, 0.5], [0.60, 0.7, 0.63, 0.40, 0.4], [0.66, -1.5, 0.49, 0.38, 0.3], [0.78, 0.0, 0.56, 0.36, 0.6], [0.80, 2.1, 0.37, 0.36, 0.3], [0.98, -0.6, 0.38, 0.32, 0.5], [1.02, 0.45, 0.27, 0.32, 0.3], [1.10, -2.4, 0.20, 0.28, 0.4], [1.28, 0.05, 0.19, 0.30, 0.6], [1.30, 0.95, 0.14, 0.26, 0.3], [1.24, -1.1, 0.24, 0.27, 0.5], [1.48, -0.35, 0.12, 0.25, 0.4], [1.22, 1.75, 0.16, 0.26, 0.4]]) put(a0 + e, rad * f, H * h, rad * w, rad * w * (0.72 + 0.3 * R()), { tp: 0.70 + 0.14 * R(), pt, bands: max(2, round((H * h) / 17)), cr: h > 0.4 ? 2 : 1, lx: -cos(a0 + e) * rad * f * 0.12, lz: -sin(a0 + e) * rad * f * 0.12 });
  } else if (kind === 'fort') {   // 城堡岩：又胖又平，一层层的
    put(0, 0, H, rad * 0.74, rad * 0.62, { tp: 0.94, pt: 0.02, bands: 4, cr: 3, fr: 2 }); for (const [f, e, h, w] of [[0.72, 0.6, 0.88, 0.42], [0.76, 2.4, 0.64, 0.46], [0.78, -1.9, 0.76, 0.40], [0.94, -0.5, 0.40, 0.36], [1.02, 1.6, 0.24, 0.30]]) put(a0 + e, rad * f, H * h, rad * w, rad * w * 0.9, { tp: 0.90, pt: 0.06, bands: 2, cr: 1 });
  } else if (kind === 'needle') {   // 石针：细、直、顶很尖，脚边一片碎的
    put(0, 0, H, rad * 0.62, rad * 0.50, { tp: 0.62, pt: 0.9, st: 1, bands: max(4, round(H / 13)), lx: (R() - 0.5) * 0.08 * H, lz: (R() - 0.5) * 0.08 * H, fr: 3 }); put(a0 + R() * 6, rad * 0.62, H * 0.46, rad * 0.40, rad * 0.32, { tp: 0.6, pt: 0.8 }); put(a0 + R() * 6, rad * 0.85, H * 0.18, rad * 0.42, rad * 0.36);
  } else if (kind === 'twin') {   // 两座靠在一起，中间一道窄窄的缝
    const e = a0 + PI / 2 + 0.3; for (const [k, h] of [[1, 1], [-1, 0.74]]) put(e, k * rad * 0.56, H * h, rad * 0.50, rad * 0.44, { st: 1, tp: 0.80, pt: 0.55, bands: 5, lx: cos(e) * k * 2.2, lz: sin(e) * k * 2.2, yaw: e + 0.1 * k, fr: 3 }); put(a0, rad * 0.8, H * 0.30, rad * 0.40, rad * 0.34); put(a0 + 2.8, rad * 0.9, H * 0.16, rad * 0.36, rad * 0.30);
  } else if (kind === 'arch') {   // 天然石拱：两条腿往中间靠，上面架着一大块；洞口斜斜对着城和码头
    const e = atan2(AX.ca * 0.9 - AX.sa * 0.44, -AX.sa * 0.9 - AX.ca * 0.44) , c = cos(e), q = sin(e); for (const [k, h, w] of [[1, 0.93, 0.38], [-1, 0.80, 0.34]]) put(e, k * rad * 0.80, H * h, rad * w, rad * w * 0.95, { yaw: e, tp: 0.84, pt: 0.1, lx: -c * k * rad * 0.22, lz: -q * k * rad * 0.22, bands: 4, fr: 2 });
    L.push({ x, z, y0: yg + H * 0.60, y1: yg + H, a: rad * 0.82, b: rad * 0.32, yaw: e, tp: 0.70, pt: 0.25, bands: 2, seed: S + 91, sd: 1, c0: 1, fr: 2, up: 1 }); put(e, rad * 1.35, H * 0.26, rad * 0.24, rad * 0.22); put(e, -rad * 1.5, H * 0.14, rad * 0.22, rad * 0.2);
  } else if (kind === 'shard') { put(0, 0, H, rad * 0.66, rad * 0.52, { tp: 0.62, pt: 0.7, bands: H > 16 ? 3 : 2, lx: (R() - 0.5) * 0.16 * H, lz: (R() - 0.5) * 0.16 * H }); if (R() < 0.6) put(R() * 6, rad * 0.75, H * (0.3 + 0.25 * R()), rad * 0.42, rad * 0.36, { tp: 0.6, pt: 0.6, bands: 1 }); }
  else { put(0, 0, H, rad * 0.70, rad * 0.58, { tp: 0.80, pt: 0.45, st: 1, bands: max(4, round(H / 13)), cr: 2, fr: 4, lx: (R() - 0.5) * 0.05 * H, lz: (R() - 0.5) * 0.05 * H }); const e0 = R() * TAU; [0.74, 0.50, 0.33, 0.17].forEach((h, k) => { const e = e0 + k * 2.2, f = rad * (0.5 + 0.13 * k); put(e, f, H * h, rad * (0.46 - 0.03 * k), rad * (0.38 - 0.02 * k), { pt: 0.2 + 0.5 * R(), lx: -cos(e) * f * 0.2, lz: -sin(e) * f * 0.2 }); }); }
  if (sea) for (const o of L) if (!o.up) o.y0 -= 1; return L;
}
// 几根岩柱中间会把人关住的小洞：用圆塞起来（isle_src/bake/lc_pocket.cjs 查出来的；图纸或岩柱的排法再改就重跑一次）
const HOLES = [[1558, -406, 0.5], [1548, -849, 0.5], [1547, -848, 0.5], [1545, -845, 0.5], [1528, -821, 0.5], [1848.3, -1059.1, 1], [1779, -1003.1, 1.3], [1709, -929.6, 2.2], [1706.9, -928.2, 2.2], [1709.7, -927.5, 2.2], [1708.3, -931.7, 0.8], [1705.5, -901.6, 2.2], [1707.6, -902.3, 0.8], [1963, -239, 2.7], [1961.6, -242.4, 2.1], [1966.3, -238.3, 1.2], [1961, -237, 0.5], [1665, -1170, 2.7], [1665, -1173, 0.5], [1645.9, -274.9, 2.8], [1647, -278, 0.5], [1647, -272, 0.5], [1646, -263, 2.7], [1647, -266, 0.5], [1647, -260, 0.5], [1646.4, -255, 2.5], [1927.3, -795.3, 1.9], [1683.6, -818.2, 2.1], [1647.8, -285, 1.5], [1644, -1101, 1.4], [1840.7, -805.7, 1.2], [1425, -200, 1.4], [1492, -825.5, 0.9], [2285, -753.5, 0.9], [2289.5, -220, 0.9], [1417.5, -202, 0.9], [1420.5, -201, 0.9], [1428.5, -199, 0.9], [1554.5, -81, 0.9], [1927, -1010, 0.5], [1556, -985, 0.5], [1808, -977, 0.5], [1748, -934, 0.5], [1521, -915, 0.5], [1522, -914, 0.5], [1523, -913, 0.5], [1495, -876, 0.5], [1692, -817, 0.5], [1835, -809, 0.5], [1842, -804, 0.5], [2321, -455, 0.5], [2246, -265, 0.5], [2316, -256, 0.5], [2086, -242, 0.5], [1513, -144, 0.5], [1517, -117, 0.5], [1518, -116, 0.5]];
const SEC0 = 0.62, NSEC = 7, secOf = (d) => { d = wrap(d); if (abs(d) < SEC0) return 0; const u = (d < 0 ? d + TAU : d) - SEC0; return 1 + min(NSEC - 2, floor((u / (TAU - 2 * SEC0)) * (NSEC - 1))); };   // 第 0 段＝正面 ±35 度（六把剑、全部遗迹都在里面）
const secMid = (k) => (k === 0 ? 0 : SEC0 + ((k - 0.5) / (NSEC - 1)) * (TAU - 2 * SEC0));

// 一块石头怎么躺：算好摆哪（写进 Q），回传「还要往下沉几米才不悬空」。斜坡上的石头，下坡那一边的底会悬在半空 → 底面每一个角都要埋进土里 12 公分（2026-12-28 检查：有一块人走得进底下）
const lie = (r, H, Q) => {
  const w = r.w || [r.s * (0.9 + 0.35 * ((r.seed * 7) % 10) / 10), r.s * (0.7 + 0.35 * ((r.seed * 3) % 10) / 10), r.s]; let y = r.y, up = 0; const free = y === undefined; if (y === undefined) y = H(r.x, r.z) + (r.g !== undefined ? r.g : w[1] * 0.28);
  Q.copy(place(r.x, y, r.z, w[0], w[1], w[2], r.rx ?? ((r.seed % 7) - 3) * 0.09, -(r.yaw ?? r.seed), r.rz ?? ((r.seed % 5) - 2) * 0.1)); if (!free) return 0;
  for (const [n, q] of hull(r.k, r.seed % 24)) if (n[1] < -0.35) for (const p of q) if (p[1] < -0.25) { VB.set(...p).applyMatrix4(Q); up = max(up, VB.y - H(VB.x, VB.z) + 0.12); }
  Q.elements[13] -= min(up, w[1] * 1.05); return up - w[1] * 1.05;
};
function survey(keep) {   // keep(x, z, r)＝这里是遗迹、石座，石头不能压上去
  const cols = [], rocks = [], peaks = [], solids = [], R = rng(6107), box = (x, z, w, d, yaw, top) => solids.push({ x, z, r: hypot(w, d) / 2, h: { x, z, w, d, yaw, top } });
  // ① 岩峰、海蚀柱
  for (const [i, [deg, j, out, H, rad, kind]] of PEAKS.entries()) {
    const d = (deg * PI) / 180, q = slice(d), r = j === 9 ? q.S + out : q.c[j] + out, [x, z] = onRing(r, d), sea = j === 9, yg = labH(x, z), y0 = (sea ? yg : min(yg, labH(...onRing(r + rad, d)))) - 3, sec = secOf(d), S = i * 101 + 17, rr = rng(S + 5), L = crag(kind, x, z, y0, max(yg, sea ? 0 : -99), H, rad, AX.a + d, S, sea);
    peaks.push({ sec, L, x, z, rad: rad * (kind === 'main' ? 1.5 : 1.05), H, sea }); for (const o of L) if (!o.up) solids.push({ x: o.x, z: o.z, r: max(o.a, o.b) * 1.1 });
    if (!sea) for (let k = 0; k < (H > 80 ? 5 : H > 40 ? 3 : 1); k++) { const e = rr() * TAU, s = 0.8 + (H > 80 ? 5.5 : 2.6) * rr() * rr(), f = rad * (kind === 'main' ? 1.6 : 1.0) + s + 9 * rr() * rr(); rocks.push({ x: x + cos(e) * f, z: z + sin(e) * f, s, seed: S + k, sec, k: 0 }); if (s > 1.0) solids.push({ x: x + cos(e) * f, z: z + sin(e) * f, r: s * 0.8 }); }   // 脚边崩下来的，一两块特别大（大的要挡人）
  }
  // ② 四道崖线：一段有岩柱、一段留着原来的坡（人才跳得下去、也才不会又变成一整圈一样的）
  for (let j = 0; j < 4; j++) {
    let d = -PI + 0.02 * j, on = 0, off = 0, sh = 0;
    while (d < PI) {
      const q = slice(d), c = q.c[j], w = q.w[j], fr = 1 - ss(1.0, 1.7, abs(d)), wd = (2.9 + 8.6 * R() ** 2.4) * mix(1.6, 1, fr)   /* 多半细，偶尔一根特别粗 */, st = (wd * 1.72) / c;
      if (off > 0) { off -= wd * 1.72; d += st; continue; } if (on <= 0) { on = 24 + 40 * R(); sh = R(); }
      on -= wd * 1.72; if (on <= 0) off = mix(46, 13, fr) + mix(60, 26, fr) * R(); d += st; const u = d - st / 2;
      const hd = w * (0.62 + 0.24 * R()), rc = c - w * 0.18 + (R() - 0.5) * 2.2, [x, z] = onRing(rc, u), [xf, zf] = onRing(rc + hd, u), lowJ = R(), e1 = R(), e2 = R(), e3 = R(), sd = floor(R() * 1e5);
      if (q.w0[j] > 15 || (abs(u) < 0.9 && streamAt(x, z)[0] < 13 + wd) || nearRoad(x, z, 7.5 + max(wd, hd)) || peaks.some((p) => hypot(p.x - x, p.z - z) < p.rad + wd * 0.8) || keep(x, z, hd) || (abs(u) < 0.9 && nearStream0(x, z, 5.5 + max(wd, hd)))) continue;
      const dry = !(abs(u) < 0.95 && (w > 15 || nearStream(x, z, 4 + max(wd, hd))));   // 河加宽以后占到的地方：乱数照样抽（别处的岩柱才不会跟着跑掉），只是不立石头
      const yt = labH(...onRing(c - w - 2, u)), yb = labH(xf, zf), h = yt - yb; if (h < 6) continue;
      const top = lowJ < 0.44 && wd < 8 ? yt - h * (0.10 + 0.55 * e1) : yt + (abs(u) < 0.785 ? -1.7 + 2.6 * e1 : -1.4 + 4.4 * e1 * e1) - (j === 3 && u < -0.1 && u > -0.3 ? 3.4 : 0) /* 码头看神殿的那一段压低一点 */, a = AX.a + u, sec = secOf(u), o = { x, z, y0: yb - 2.6, y1: top, a: hd, b: wd, yaw: a + (e2 - 0.5) * 0.34, tp: 0.80 + 0.14 * e3, pt: 0.10 + 0.25 * e2, cp: 0.05 + 0.26 * e3, lx: cos(a) * (e3 - 0.35) * 1.5, lz: sin(a) * (e3 - 0.35) * 1.5, bands: h > 15 && sd % 5 < 1 ? 3 : 2, seed: sd, sec, j, big: h * wd };
      if (dry) { cols.push(o); box(x, z, hd * 1.92, wd * 2.02, o.yaw, top); }
      if (sh > 0.45 && e3 > 0.62) { const r2 = c + w * (0.42 + 0.2 * e1), [x2, z2] = onRing(r2, u), y2 = labH(...onRing(r2 + wd * 0.7, u)); if (!nearRoad(x2, z2, 7 + wd) && !keep(x2, z2, wd) && !(abs(u) < 0.9 && nearStream(x2, z2, 3 + wd))) { cols.push({ x: x2, z: z2, y0: y2 - 2, y1: y2 + h * (0.34 + 0.3 * e2), a: wd * 0.72, b: wd * 0.8, yaw: a + (e1 - 0.5) * 0.8, tp: 0.74, pt: 0.2 + 0.3 * e1, lx: 0, lz: 0, bands: 2, seed: sd + 1, sec, j, big: h * wd * 0.3 }); solids.push({ x: x2, z: z2, r: wd * 0.88 }); } }   // 前面再靠一根矮的
      if (!dry) { /* 水里 */ } else if (e1 > 0.72 && lowJ >= 0.44) { const [x3, z3] = onRing(rc + hd * 0.55, u); rocks.push({ x: x3, z: z3, s: 1, seed: sd, sec, k: 1, y: top - 1.5, w: [hd * 0.80, 1.7 + 0.7 * e2, wd * 0.62], yaw: a + (e2 - 0.5) * 0.5, rx: (e3 - 0.5) * 0.16, rz: -0.05 - 0.09 * e2 }); }   // 悬出来的岩架
      else if (e1 > 0.60 && lowJ >= 0.44) { const [x3, z3] = onRing(rc + hd * (0.35 + 0.2 * e2), u), s = 1.5 + 0.9 * e3; rocks.push({ x: x3, z: z3, s: 1, seed: sd, sec, k: 0, y: top + s * 0.62, w: [s * 1.1, s, s * 0.9], yaw: a + e2 * 3, rx: 0.1, rz: -0.16 - 0.1 * e2 }); }   // 崖顶像要掉下去的
      if (e2 > 0.80) { const [x3, z3] = onRing(c + w * 0.5, u + 0.5 * st); if (!nearRoad(x3, z3, 8) && !keep(x3, z3, wd) && !(abs(u) < 0.95 && nearStream(x3, z3, 3 + wd))) rocks.push({ x: x3, z: z3, s: 1, seed: sd + 2, sec, k: 1, g: h * 0.26, w: [0.9 + 0.5 * e3, h * (0.33 + 0.12 * e1), wd * 0.55], yaw: a, rx: (e1 - 0.5) * 0.3, rz: 0.34 + 0.14 * e3 }); }   // 裂开、靠在崖上的大石板
      const nr = R() < mix(0.16, 0.62, fr) ? 1 + floor(R() * mix(1, 1.6, fr)) : 0; for (let k = 0; k < nr; k++) { const s = 0.7 + 2.2 * R() ** 3 + (R() < 0.10 ? 2 + 2.4 * R() : 0), f = c + w * 0.72 + s * 0.6 + 13 * R() * R(), [x3, z3] = onRing(f, u + (R() - 0.5) * st * 1.6), sd3 = floor(R() * 1e4); if (f > q.S - 1 || nearRoad(x3, z3, 6.3 + s) || nearStream(x3, z3, 1.5 + s) || keep(x3, z3, s + 1.5)) continue; rocks.push({ x: x3, z: z3, s, seed: sd3, sec, k: 0 }); if (s > 1.0) solids.push({ x: x3, z: z3, r: s * 0.8 }); }   // 崩落在脚下的
    }
  }
  // ③ 八道小瀑布两旁的岩柱：水帘从两排大石头中间冲下来，崖口不会光秃秃的一片（自己一串乱数，不影响上面抽好的）
  { const R2 = rng(7331); for (const e0 of [-1, 1]) for (let j = 0; j < 4; j++) { let r0 = 300; for (let n = 0; n < 8; n++) r0 = slice(streamD(r0, e0)).c[j]; const V = rivW(r0);
    for (const e of [-1, 1]) { let off = V * 0.93; for (let k = 0; k < 4; k++) { const e1 = R2(), e2 = R2(), e3 = R2(), wd = [2.6, 4.2, 3.2, 4.8][k] * (0.8 + 0.5 * e1); off += wd * 0.86; const u = streamD(r0, e0) + (e * off) / r0, q = slice(u), c = q.c[j], w = q.w[j], hd = max(3.6, w * (0.66 + 0.26 * e2)), rc = c - w * 0.10 + (e3 - 0.5) * 1.8, [x, z] = onRing(rc, u); off += wd * 0.86;
      if (w > 12 || nearRoad(x, z, 7.5 + max(wd, hd)) || keep(x, z, hd) || cols.some((o) => hypot(o.x - x, o.z - z) < (o.b + wd) * 0.62)) continue; const yt = labH(...onRing(c - w - 2, u)), yb = labH(...onRing(rc + hd, u)), h = yt - yb; if (h < 5) continue;
      const top = k === 0 ? yt + 0.5 + 1.3 * e1 : k === 2 ? yt - h * (0.18 + 0.30 * e2) : yt - 0.6 + 2.2 * e1, a = AX.a + u, sd = floor(e3 * 1e5) + j * 7 + k, sec = secOf(u), o = { x, z, y0: yb - 2.6, y1: top, a: hd, b: wd, yaw: a + (e2 - 0.5) * 0.3, tp: 0.82 + 0.12 * e3, pt: 0.10 + 0.25 * e2, cp: 0.05 + 0.26 * e3, lx: cos(a) * (e3 - 0.35) * 1.4, lz: sin(a) * (e3 - 0.35) * 1.4, bands: h > 15 ? 3 : 2, seed: sd, sec, j, big: h * wd };
      cols.push(o); box(x, z, hd * 1.92, wd * 2.02, o.yaw, top); } } } }
  // ④ 瀑布旁边两处草皮挂在陡壁上（北第 2 道、南第 1 道，都是靠大道那边）：补六根挡住（自己一串乱数）。[哪条河, 第几道崖, 离河中间几米（往大道那边）, 离塔中心几米, 顺着崖半宽, 往外半厚, 顶多高]
  { const R3 = rng(9127); for (const [e0, j, off, r, wd, hd, top] of [[1, 1, 17.4, 334.0, 3.2, 4.6, 66.5], [1, 1, 23.6, 334.8, 3.5, 5.2, 67.9], [1, 1, 29.4, 336.0, 3.5, 4.9, 69.6], [-1, 0, 16.9, 286.6, 2.5, 4.4, 89.8], [-1, 0, 21.4, 288.0, 3.0, 4.7, 91.7], [-1, 0, 27.0, 289.2, 3.7, 5.1, 92.9]]) {
    const e1 = R3(), e2 = R3(), e3 = R3(), u = streamD(r, e0) - (e0 * off) / r, [x, z] = onRing(r, u), a = AX.a + u, y0 = labH(...onRing(r + hd, u)) - 2.6, o = { x, z, y0, y1: top, a: hd, b: wd, yaw: a + (e2 - 0.5) * 0.26, tp: 0.86 + 0.09 * e3, pt: 0.08 + 0.18 * e2, cp: 0.05 + 0.2 * e3, lx: cos(a) * (e3 - 0.35) * 1.2, lz: sin(a) * (e3 - 0.35) * 1.2, bands: 3, seed: floor(e1 * 1e5) + j, sec: secOf(u), j, big: (top - y0) * wd };
    cols.push(o); box(x, z, hd * 1.92, wd * 2.02, o.yaw, top); } }
  for (const [x, z, r] of HOLES) solids.push({ x, z, r });
  return { cols, rocks, peaks, solids };
}

// ═════════ 四、巨石剑 ═════════
//   自己设计：宽身、双面浅槽、弯月护手（两端往剑身垂下、末端张开像含苞）、中间一枚圆章、螺旋沟的柄、开口圆环当剑首（从下面看上去，环里是天空）。座标：y 往上、x＝剑身宽、z＝厚；y＝0 是剑身插进石座的地方、y＝BL 是护手底
const BL = 17.4, bladeA = (y) => mix(1.26, 1.70, cl(y / BL)) * (1 + 0.05 * ss(14, 17, y)), bladeB = (y) => mix(0.44, 0.60, cl(y / BL));
// 一圈一圈连起来（rings：每圈一样多点 [x, y, z]，从下面看逆时针）；c0 c1＝两头封不封口
function loft(b, rings, M, colF, { c0 = false, c1 = false, cr = 0.86, loop = false } = {}) {
  const m = rings[0].length, V = [], F = [], L = []; for (const r of rings) for (const p of r) { VA.set(p[0], p[1], p[2]).applyMatrix4(M); V.push(VA.x, VA.y, VA.z); L.push(p); }
  for (let k = 0; k + 1 < rings.length + (loop ? 1 : 0); k++) for (let i = 0; i < m; i++) { const j = (i + 1) % m, q = ((k + 1) % rings.length) * m, a = k * m + i, e = k * m + j, c = q + i, d = q + j; F.push(a, c, e, e, c, d); }
  const cap = (k, up) => { const q = k * m; let x = 0, y = 0, z = 0; for (let i = 0; i < m; i++) { x += V[(q + i) * 3] / m; y += V[(q + i) * 3 + 1] / m; z += V[(q + i) * 3 + 2] / m; } const c = V.length / 3; V.push(x, y, z); L.push(rings[k][0]); for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (up) F.push(q + i, c, q + j); else F.push(q + j, c, q + i); } };
  if (c0) cap(0, false); if (c1) cap(rings.length - 1, true); { let vol = 0; const o = V.length / 3 - 1, X = V[o * 3], Y = V[o * 3 + 1], Z = V[o * 3 + 2]; for (let k = 0; k < F.length; k += 3) { const a = F[k] * 3, e = F[k + 1] * 3, c = F[k + 2] * 3, ax = V[a] - X, ay = V[a + 1] - Y, az = V[a + 2] - Z, bx = V[e] - X, by = V[e + 1] - Y, bz = V[e + 2] - Z, cx = V[c] - X, cy = V[c + 1] - Y, cz = V[c + 2] - Z; vol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx); } if (vol < 0) for (let k = 0; k < F.length; k += 3) { const a = F[k]; F[k] = F[k + 1]; F[k + 1] = a; } }   // 一圈是顺着还是反着排都行：算体积，里外翻了就反过来
  emit(b, V, F, cr, colF && ((v) => colF(L[v], V[v * 3], V[v * 3 + 1], V[v * 3 + 2])));
}
const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, STONE = ['#C2B9A6', '#B7AD9A', '#C8BFAC', '#AEA492'].map(hex), BARK = hex('#7A6852');
// 一把剑。o：seed、from～to 只做 y 这一段（断剑用）、chips 缺口 [[y, 边 ±1, 多深, 多高], …]、gap 剑首圆环缺掉哪一段 [从, 到]（弧度）、ms 青苔多不多、lite 远的那份
function sword(b, M, o) {
  const R = rng(o.seed), { from = -1.6, to = 99, chips = [], ms = 0, lite = false, tint = 1 } = o, jag = (i, x) => 0.62 * x + (noise2(i * 0.83 + 3, 3.3, 8) - 0.5) * 1.1;   // 断口：斜斜裂开，边是碎的；上下两截用同一条式子，对得起来
  const col = (p, x, y, z) => { const n = 0.86 + 0.26 * noise2(x * 0.35 + y * 0.2, z * 0.35 + y * 0.31, 33), k = 0.72 + 0.28 * ss(-0.5, 4, p[1]); return [STONE[0][0] * n * k * tint, STONE[0][1] * n * k * tint, STONE[0][2] * n * k * tint, ms + 0.35 * (1 - ss(0, 3.5, p[1]))]; };
  // 剑身：十六个点一圈（刃、斜面、浅槽）
  const top = min(BL, to), sec = (y, e) => { const a = bladeA(y), c = bladeB(y), g = lite ? 1 : 0.60, w = 0.075; let hi = a, lo = a; for (const [cy, sd, dp, h] of chips) { const k = max(0, 1 - abs(y - cy) / h) * dp; if (sd > 0) hi -= k; else lo -= k; } const Q = lite ? [[hi, 0], [0.4 * a, c], [-0.4 * a, c], [-lo, 0], [-0.4 * a, -c], [0.4 * a, -c]] : [[hi, w], [0.60 * hi, c], [0.42 * a, c], [0.31 * a, c * g], [-0.31 * a, c * g], [-0.42 * a, c], [-0.60 * lo, c], [-lo, w], [-lo, -w], [-0.60 * lo, -c], [-0.42 * a, -c], [-0.31 * a, -c * g], [0.31 * a, -c * g], [0.42 * a, -c], [0.60 * hi, -c], [hi, -w]]; return Q.map(([x, z], i) => [x + (lite ? 0 : 0.035 * (noise2(y * 1.7 + i, i * 3.1, o.seed & 63) - 0.5)), y + (e ? jag(i, x) : 0), -z]); };
  const Y = []; if (lite) Y.push(from, top); else { for (let y = from; y < top - 0.35; y += 1.8) Y.push(y); Y.push(top); for (const [cy, , , h] of chips) Y.push(cy - h, cy, cy + h * 0.3, cy + h); }
  const YS = Y.filter((y) => y >= from && y <= top && (y === from || from <= 0 || y > from + 1.7) && (y === top || top >= BL || y < top - 1.7)).sort((p, q) => p - q).filter((y, i, a) => !i || y - a[i - 1] > 0.06); loft(b, YS.map((y, i) => sec(y, i === 0 && from > 0 ? 3.3 : i === YS.length - 1 && top < BL ? 3.3 : 0)), M, col, { c0: from > 0, c1: top < BL, cr: 0.93 });
  if (to < BL) return;
  // 护手：沿着横的方向一段段（截面＝切角的长方形）
  const GX = lite ? [-4.7, 0, 4.7] : [-4.72, -4.5, -3.95, -3.2, -2.2, -1.35, 0, 1.35, 2.2, 3.2, 3.95, 4.5, 4.72], rc = lite ? 0 : 0.22;
  loft(b, GX.map((x) => { const u = abs(x) / 4.6, h = (0.86 - 0.42 * ss(0.05, 0.62, u) + 0.40 * ss(0.66, 0.92, u)) * (u > 1 ? 0.62 : 1), t = (0.92 - 0.30 * ss(0.05, 0.6, u) + 0.16 * ss(0.7, 0.95, u)) * (u > 1 ? 0.66 : 1), y = BL + 0.85 - 1.55 * u * u * (0.35 + 0.65 * ss(0.2, 1, u)); return (lite ? [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([p, q]) => [x, y + p * h, q * t]) : [[-1, -1 + rc], [-1, 1 - rc], [-1 + rc, 1], [1 - rc, 1], [1, 1 - rc], [1, -1 + rc], [1 - rc, -1], [-1 + rc, -1]].map(([p, q]) => [x, y + p * h, q * t])); }), M, col, { c0: true, c1: true, cr: 0.88 });
  const lathe = (n, prof, tw = 0, star = 0) => loft(b, prof.map(([r, y, rz = r], k) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * TAU + tw * (y - BL), f = 1 - (i & 1 ? star : 0) * (k > 0 && k < prof.length - 1 ? 1 : 0); return [cos(a) * r * f, y, sin(a) * rz * f]; })), M, col, { c0: true, c1: true, cr: star ? 0.92 : 0.80 });
  if (lite) { lathe(5, [[0.62, BL + 1.4], [0.56, BL + 6.6]]); }
  else {
    loft(b, [[1.80, BL - 2.1, 0.30], [1.86, BL - 1.75, 0.80], [1.86, BL - 0.5, 0.86], [1.70, BL + 0.1, 0.84]].map(([x, y, z]) => [[x, z * 0.72], [x * 0.82, z], [-x * 0.82, z], [-x, z * 0.72], [-x, -z * 0.72], [-x * 0.82, -z], [x * 0.82, -z], [x, -z * 0.72]].map(([p, q]) => [p, y - (abs(p) < x * 0.9 ? 0 : 0.0), -q])), M, col, { cr: 0.86 });   // 剑身根部的箍
    for (const s of [1, -1]) loft(b, [[1.42, 0.80], [1.40, 1.16], [1.04, 1.24], [0.96, 1.08], [0.58, 1.08], [0.36, 1.34]].map(([r, z]) => Array.from({ length: 12 }, (_, i) => { const a = s * -(i / 12) * TAU; return [cos(a) * r, BL + 0.88 + sin(a) * r, s * z]; })), M, col, { c1: true, cr: 0.80 });   // 圆章
    lathe(12, [[1.02, BL + 1.55, 0.92], [1.05, BL + 1.95, 0.95], [0.82, BL + 2.15, 0.76], [0.66, BL + 2.2, 0.62]]);
    lathe(12, [[0.60, BL + 2.15], [0.67, BL + 2.85], [0.71, BL + 3.5], [0.72, BL + 4.15], [0.69, BL + 4.8], [0.63, BL + 5.45], [0.58, BL + 6.0]], 0.62, 0.17);
    lathe(12, [[0.66, BL + 5.9], [0.86, BL + 6.05], [0.90, BL + 6.4], [0.70, BL + 6.62], [0.52, BL + 7.0]]);
  }
  const n = lite ? 8 : 18, r0 = 1.42, cy = BL + 8.05, [g0, g1] = o.gap || [9, 9], rg = [], K = lite ? [[-1, -1], [-1, 1], [1, 1], [1, -1]] : [[-1, -0.6], [-1, 0.6], [-0.55, 1], [0.55, 1], [1, 0.6], [1, -0.6], [0.55, -1], [-0.55, -1]];
  for (let k = 0; k < n; k++) { const a = -PI / 2 + (k / n) * TAU, u = (k / n) * TAU; if (u > g0 && u < g1) continue; const w = 0.40 + 0.06 * cos(a + PI / 2), jt = (abs(u - g0) < TAU / n || abs(u - g1) < TAU / n) ? 0.25 : 0; rg.push([u, K.map(([p, q], i) => { const r = r0 + p * w, e = a + jt * (R() - 0.5); return [cos(e) * r, cy + sin(e) * r, -q * 0.46]; })]); }
  if (o.gap) { const i = rg.findIndex((q) => q[0] >= g1); const P = i < 0 ? rg : [...rg.slice(i), ...rg.slice(0, i)]; loft(b, P.map((q) => q[1]), M, col, { c0: true, c1: true, cr: 0.85 }); } else loft(b, rg.map((q) => q[1]), M, col, { loop: true, cr: 0.85 });
}
// 六座各有各的岁月：yaw 往哪边转、lean 歪几度 [往路那边, 顺着路]
const SAGA = [
  { seed: 11, chips: [[4.6, 1, 0.34, 0.8]], ms: 0.05 },                                                                             // 最上面左：完好的
  { seed: 23, chips: [[11.2, -1, 0.62, 1.1], [6.1, 1, 0.3, 0.6]], ms: 0.1, lean: [0.02, -0.03], gap: [2.5, 3.7] },                   // 最上面右：剑首的环缺了一角
  { seed: 37, chips: [[8.3, 1, 0.5, 0.9], [13.1, -1, 0.35, 0.7]], ms: 0.12, lean: [0.085, 0.06] },                                   // 中间左：往路这边微微倾斜
  { seed: 41, chips: [[5.2, -1, 0.4, 0.8]], ms: 0.42, lean: [-0.02, 0.02], vine: 1 },                                                // 中间右：被藤和树根缠住
  { seed: 53, chips: [[3.6, 1, 0.45, 0.8]], ms: 0.2, cut: 8.4 },                                                                     // 最下面左：断了，上半截倒在旁边
  { seed: 67, chips: [[9.6, 1, 0.95, 1.7], [4.4, -1, 0.5, 0.9], [14.0, -1, 0.4, 0.6]], ms: 0.3, lean: [0.03, -0.02], gap: [0.9, 1.5] }];   // 最下面右：崩了一大块
const TIER = [[7.0, 1.15, 12], [5.5, 1.05, 9], [4.15, 0.95, 7]], PED = TIER.reduce((s, t) => s + t[1], 0);
function monuments() {   // 每一把：石座中心、座脚多高（照周围最高的地再高一点，后面不会被坡埋掉）、剑的矩阵
  return MONU.map((q, i) => {
    const o = SAGA[i % 6], [x, z] = at(q.s, q.t); let hi = q.y; for (let k = 0; k < 8; k++) hi = max(hi, labH(x + 6.2 * cos(k * PI / 4), z + 6.2 * sin(k * PI / 4))); const y = q.y + cl((hi - q.y) * 0.55, 0.05, 1.3), [lt, ls] = o.lean || [0, 0];
    // 剑面主要朝着广场中心，也看得到坡下走上来的人
    const a = q.a ?? (q.sd * PI) / 2, dir = (u, v) => [AX.ca * u - AX.sa * v, AX.sa * u + AX.ca * v], [px, pz] = dir(-cos(a), -sin(a)), n = dir(0.36 - 0.93 * cos(a), -0.93 * sin(a)), yaw = atan2(n[0], n[1]);
    const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(pz, 0, -px), lt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(AX.sa, 0, -AX.ca), ls)), M = new THREE.Matrix4().compose(new THREE.Vector3(x, y + PED, z), lean.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)), new THREE.Vector3(1, 1, 1));
    return { ...q, a, px, pz, x, z, y, yaw, M, o, i };
  });
}
// 断剑的上半截倒在哪：从石座上往坡下倒：断口靠着石座、剑首朝湖
function fallen(m, H) {
  const c = cos(m.a), q = sin(m.a), k = q > 0 ? 1 : -1, P = (u, v) => at(m.s + c * u + q * k * v, m.t + q * u - c * k * v), A = P(0.8, 7.6), B = P(6.5, 24.0), pa = new THREE.Vector3(A[0], H(...A) + 0.62, A[1]), pb = new THREE.Vector3(B[0], H(...B) + 1.30, B[1]);   // 断口那头贴地、护手那头被护手垫高
  const y = pb.clone().sub(pa).normalize(), up = new THREE.Vector3(0, 1, 0), rd = new THREE.Vector3(m.px, 0, m.pz), z = up.multiplyScalar(cos(0.62)).addScaledVector(rd, sin(0.62)); z.addScaledVector(y, -z.dot(y)).normalize(); const rx = new THREE.Vector3().crossVectors(y, z), rz = z;   // 侧着身：剑面朝着路，一边护手插进土里
  const M = new THREE.Matrix4().makeBasis(rx, y, rz); M.setPosition(pa.clone().addScaledVector(y, -8.6)); return { M, A, B };
}

// 层层石座：一圈圈楔形石块（有的歪了、缺了），中间的石头被剑劈开、往外翻起来
function pedestal(b, m, H) {
  const R = rng(m.i * 97 + 19), ms = m.o.ms, tn = (k = 1) => { const c = STONE[floor(R() * 4)], n = (0.80 + 0.22 * R()) * k; return [c[0] * n, c[1] * n, c[2] * n]; }; let y = m.y;
  { const g = []; for (const [r, dy] of [[6.7, -6.5], [6.7, -2.4], [6.85, -2.35], [6.85, 0.05]]) g.push(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return [cos(a) * r, y + dy, sin(a) * r]; })); const c = tn(0.8); loft(b, g, new THREE.Matrix4().makeTranslation(m.x, 0, m.z), (p) => [...c, ms + 0.4], { cr: 0.5 }); }   // 埋在坡里的底
  for (const [k, [r, h, n]] of TIER.entries()) {
    const r0 = r - 1.95, c0 = tn(0.72), a0 = R() * 6; { const v = [], f = []; v.push(m.x, y + h - 0.05, m.z); for (let i = 0; i < 16; i++) v.push(m.x + cos((i / 16) * TAU) * (r - 0.7), y + h - 0.05, m.z + sin((i / 16) * TAU) * (r - 0.7)); for (let i = 0; i < 16; i++) f.push(0, 1 + ((i + 1) % 16), 1 + i); emit(b, v, f, 0.8, [...c0, ms + 0.25]); }
    for (let i = 0; i < n; i++) {
      if (i === 0) loft(b, [-0.2, h - 0.12].map((w) => Array.from({ length: 16 }, (_, q) => [m.x + cos((q / 16) * TAU) * (r - 0.62), y + w, m.z + sin((q / 16) * TAU) * (r - 0.62)])), new THREE.Matrix4(), () => [c0[0] * 0.7, c0[1] * 0.7, c0[2] * 0.7, ms + 0.3], { cr: 0.5 });   // 芯子
      if (R() < (k ? 0.10 : 0.03) + 0.10 * ms) continue; const A = a0 + (i / n) * TAU + 0.004, B = a0 + ((i + 1) / n) * TAU - 0.004, dr = (R() - 0.5) * 0.16 + (R() < 0.12 ? 0.3 : 0), dy = (R() - 0.5) * 0.06, tl = (R() - 0.5) * 0.07, c = tn(), e = 0.13, P = (a, q, w) => [m.x + cos(a) * (q + dr), y + w + dy + tl * (a === A ? 1 : -1), m.z + sin(a) * (q + dr)], ea = e / r;
      const chip = R() < 0.3 ? 0.35 + 0.3 * R() : 0, q = [[P(A, r0, -0.1), P(B, r0, -0.1), P(B, r, -0.1), P(A, r, -0.1)], [P(A, r0, h - e), P(B, r0, h - e), P(B, r, h - e), P(A, r, h - e - chip)], [P(A + ea, r0 + e, h), P(B - ea, r0 + e, h), P(B - ea, r - e, h), P(A + ea + chip / r, r - e - chip, h)]];
      loft(b, q, new THREE.Matrix4(), (p) => { const s = 0.72 + 0.28 * ss(-0.1, h, p[1] - y); return [c[0] * s, c[1] * s, c[2] * s, ms + 0.35 * (1 - ss(0, 0.6, p[1] - y))]; }, { c1: true, cr: 0.9 });
    }
    y += h;
  }
  const ax = new THREE.Vector3(1, 0, 0).transformDirection(m.M), yw = atan2(-ax.z, ax.x), Q = new THREE.Matrix4();
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.3 * R(), u = cos(a) * 2.25, v = sin(a) * 1.35, s = 0.75 + 0.5 * R(), x = m.x + u * cos(yw) + v * sin(yw), z = m.z - u * sin(yw) + v * cos(yw), out = -a + yw; Q.compose(new THREE.Vector3(x, y + 0.12 + 0.2 * R(), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, out, 0.42 + 0.35 * R(), 'YXZ')), new THREE.Vector3(s * 0.85, 0.34 + 0.2 * R(), s)); block(b, Q, 1, k + m.i, tn(0.9), ms, y - 0.3); }   // 剑劈下去的时候翻起来的石板
  for (let k = 0; k < 4; k++) { const a = R() * TAU, r = 7.3 + 2.8 * R(), s = 0.25 + 0.5 * R(), x = m.x + cos(a) * r, z = m.z + sin(a) * r; if (nearRoad(x, z, 1.2)) continue; block(b, place(x, H(x, z) + s * 0.25, z, s * 1.2, s, s, R() * 0.6, R() * 6, R() * 0.6), 3, k, tn(0.92), ms + 0.1, H(x, z)); }
}

// ═════════ 五、遗迹 ═════════
// 一条旧路：站在 k（0～1）那里 → [x, z, 往哪走的方向]；从广场外侧出来、顺着第二层台地绕，到溪边断掉
const ROADS = (() => { const m = MONU[2] || MONU[0], f = (q) => { const t = m.t - mix(12, 92, q), d = atan2(t, m.s + 6), p = slice(d), a = p.c[1] + p.w[1], b = p.c[2] - p.w[2]; return onRing(mix(a, b, 0.40), d); }; return (k) => { const [x, z] = f(k), [x1, z1] = f(k + 0.02); return [x, z, atan2(z1 - z, x1 - x)]; }; })();
// 残破的神殿（2026-12-26：以前只剩两根柱子、被树挡住、也没有路）：三级台基 30×16 米，正面对着下广场，从广场边铺一条旧石板小径过来
//   自己的座标：u＝横着（正面从左到右）、v＝往前（朝广场）；W(u, v) → 世界；Y＝台基面多高
const FANE = (() => {
  const p = PLZ[2] || PLZ[0], [x, z] = at(529, -98), [px, pz] = at(p.s, p.t || 0), l = hypot(px - x, pz - z), vx = (px - x) / l, vz = (pz - z) / l, yaw = atan2(-vx, vz), c = cos(yaw), q = sin(yaw), W = (u, v) => [x + u * c - v * q, z + u * q + v * c]; let hi = -99, lo = 99; for (let u = -16; u <= 16; u += 4) for (let v = -9; v <= 9; v += 3) { const h = labH(...W(u, v)); hi = max(hi, h); lo = min(lo, h); } let fr = 0; for (const u of [-9, -4, 0, 4, 9]) fr += labH(...W(u, 9.6)) / 5; const Y = min(max(hi + 0.10, fr + 0.86), hi + 0.55);
  return { x, z, yaw, W, L: 15, D: 8, Y, lo, ST: 0.28, TR: 0.42, NS: min(6, max(3, ceil((Y - lo) / 0.28))), gap: l - p.r, pr: p.r };   // ST 一级多高、TR 多深、NS 四周几级（高的那边埋在土里）
})();
// 站在神殿的台基、台阶上，脚下的石头面多高；不在上面回 null（map.js 走路问）
export function faneDeck(x, z, ground = labH) {
  const dx = x - FANE.x, dz = z - FANE.z; if (dx * dx + dz * dz > 420) return null; const c = cos(FANE.yaw), q = sin(FANE.yaw), e = max(abs(dx * c + dz * q) - FANE.L, abs(-dx * q + dz * c) - FANE.D); if (e <= 0) return FANE.Y;
  const k = floor(e / FANE.TR) + 1; if (k > FANE.NS) return null; const y = FANE.Y - k * FANE.ST; return y > ground(x, z) - 0.03 ? y : null;
}
// 小径：k（0～1）＝从广场边到台基前面 → [x, z, 往哪走]
const PATH = (k) => { const v0 = FANE.D + FANE.TR * 3 + 0.4, f = (q) => FANE.W(1.3 * sin(q * PI), mix(FANE.D + FANE.gap + (FANE.pr - 22.5), v0, q)), [x, z] = f(k), [a, b] = f(k + 0.02); return [x, z, atan2(b - z, a - x)]; };
// 遗迹的平面图（开网页时就要：挡人用）。col＝柱子 { x, z, h 还剩多高, cap 有没有柱头 }，lie＝倒下的一根
function ruinPlan() {
  const C = [], L = [], solids = [], box = (x, z, w, d, yaw, top) => solids.push({ x, z, r: hypot(w, d) / 2, h: { x, z, w, d, yaw, top } }), side = (F, k, w) => { const [x, z, a] = F(k); return [x - sin(a) * w, z + cos(a) * w, a]; };
  // 半座尖拱 → 两排列柱，越走越残
  const HN = [[9.6, 9.6], [9.6, 6.2], [4.1, 9.6], [9.6, 2.3], [1.2, 7.4], [5.0, 0], [2.2, 1.1]];
  HN.forEach((q, i) => q.forEach((h, j) => { const [x, z, a] = side(ROADS, 0.20 + i * 0.105, j ? 4.6 : -4.6); if (h > 0) { C.push({ x, z, h, cap: h > 9, yaw: a, sd: i * 2 + j, tilt: h > 9 ? 0.012 * (j ? 1 : -1) : 0.02 }); solids.push({ x, z, r: 1.45 }); } if (h < 6.5 && (i + j) % 2 === 0) { const dir = a + (j ? 1 : -1) * (1.15 + 0.5 * ((i * 7) % 3) / 3); L.push({ x: x + cos(dir) * 2.4, z: z + sin(dir) * 2.4, dir, n: h > 4 ? 2 : 3, sd: i + 40 * j, cap: h < 5 }); } }));
  const G = side(ROADS, 0.07, 0), arch = { x: G[0], z: G[1], yaw: G[2] + PI / 2 }; for (const s of [-1, 1]) { const x = G[0] + cos(arch.yaw) * 5.3 * s, z = G[1] + sin(arch.yaw) * 5.3 * s; box(x, z, 2.6, 2.2, arch.yaw, labH(x, z) + (s < 0 ? 13 : 3)); }
  // 下一层：神殿。前后各六根、两侧各四根；左前角还架着横梁和半个山墙，其他断得高高低低
  const F = FANE, U = [-13.4, -8.04, -2.68, 2.68, 8.04, 13.4], T = [[0, 1, 9.2], [1, 1, 9.2], [2, 1, 9.2], [3, 1, 5.6], [4, 1, 2.2], [5, 1, 7.8], [0, -1, 9.2], [1, -1, 8.4], [2, -1, 3.0], [3, -1, 9.2], [4, -1, 6.0], [5, -1, 2.0], [0, 0.333, 9.2], [0, -0.333, 9.2], [5, 0.333, 3.6], [5, -0.333, 8.8]];
  for (const [i, v, h] of T) { const [x, z] = F.W(U[i], v * 6.6); C.push({ x, z, y: F.Y, rs: 1.2, h, cap: h > 9, yaw: F.yaw, sd: 60 + i * 5 + round(v * 3), tilt: h > 9 ? 0 : 0.012 }); solids.push({ x, z, r: 1.4 }); }
  solids.push({ x: F.x, z: F.z, r: 2.3 }); for (const [u, v, a, n, cap] of [[8.6, 11.4, 0.35, 3, 1], [9.4, 2.4, 2.6, 2, 0], [-4.4, -10.6, -2.4, 3, 1], [16.8, -3.0, -0.5, 3, 0], [2.4, -3.4, 0.2, 2, 0]]) { const [x, z] = F.W(u, v); L.push({ x, z, dir: F.yaw + a, n, sd: 200 + n + floor(u), cap, rs: 1.18 }); }
  for (const q of L) solids.push({ x: q.x + cos(q.dir) * q.n * 0.9, z: q.z + sin(q.dir) * q.n * 0.9, r: 1.5 });
  const lamps = []; for (const [k, w] of [[0.66, -2.2], [0.66, 2.2], [0.98, -2.6], [0.98, 2.6]]) { const [x, z, a] = side(PATH, k, w); lamps.push([x, z, a]); solids.push({ x, z, r: 0.5 }); } for (const [k, w, h] of [[0.82, -2.6, 1.7], [0.83, 2.5, 0.9]]) { const [x, z, a] = side(PATH, k, w); C.push({ x, z, h, cap: false, yaw: a, sd: 120 + round(h * 3), tilt: 0.03, rs: 0.72 }); solids.push({ x, z, r: 1.0 }); }
  // 旧路的另一头：从上一层下来的石阶，只剩崖脚几级埋在草里；阶下两根门柱（一高一矮）
  const dS = -atan2(119, 500), qS = slice(dS), S = onRing(qS.c[2] + qS.w[2] + 3.4, dS), stair = { x: S[0], z: S[1], yaw: atan2(TW.z - S[1], TW.x - S[0]) }; box(S[0] + cos(stair.yaw) * 1.6, S[1] + sin(stair.yaw) * 1.6, 5.2, 6.4, stair.yaw, labH(S[0], S[1]) + 1.6);
  const gate2 = { x: S[0] - cos(stair.yaw) * 7, z: S[1] - sin(stair.yaw) * 7, yaw: stair.yaw }; for (const [v, h] of [[-3.6, 5.6], [3.6, 2.4]]) { const x = gate2.x - sin(gate2.yaw) * v, z = gate2.z + cos(gate2.yaw) * v; C.push({ x, z, h, cap: false, yaw: gate2.yaw, sd: 90 + round(v), tilt: 0.02 }); solids.push({ x, z, r: 1.35 }); }
  return { C, L, arch, lamps, stair, gate2, solids };
}
// 一根柱子（或它剩下的一截）：方座、一节节鼓石（有直槽）、柱头。r 0.98 → 0.80
const FL_N = 16; const drumRing = (r, y) => Array.from({ length: FL_N }, (_, i) => { const a = (i / FL_N) * TAU; return [cos(a) * r * (i & 1 ? 0.90 : 1), y, sin(a) * r * (i & 1 ? 0.90 : 1)]; });
function drum(b, M, r0, r1, h, c, ms, brk = 0, sd = 0, c0 = true, c1 = true) {
  const g = [drumRing(r0 - 0.05, 0), drumRing(r0, 0.06), drumRing(r1, h - 0.06), drumRing(r1 - 0.05, h)]; if (brk) for (const k of [2, 3]) for (let i = 0; i < FL_N; i++) { const a = (i / FL_N) * TAU; g[k][i][1] += brk * (0.36 * cos(a + sd * 2.1) - 0.30 + 0.55 * (noise2(cos(a) * 2.1 + sd, sin(a) * 2.1 + 9, 77) - 0.5)); }
  if (!c1) { g.pop(); for (const q of g[2]) q[1] = h; }   // 上面还叠着一节：接缝靠上一节的底缩进去就好
  loft(b, g, M, (p, x, y) => { const e = M.elements[5] > 0.7 ? 1 - ss(0, 2.4, y - M.elements[13] + (sd < 1 ? 0 : 9)) : 0.4; return [c[0] * (1 - 0.25 * e), c[1] * (1 - 0.25 * e), c[2] * (1 - 0.25 * e), ms + 0.4 * e]; }, { c0, c1, cr: 0.95 });
}
function capital(b, M, c, ms) {   // 柱头：钟形，上面一块方板
  const g = [[0.78, 0], [0.92, 0.08], [0.92, 0.2], [0.82, 0.28], [0.95, 0.7], [1.34, 1.12]].map(([r, y]) => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU + PI / 12, q = mix(1, 1 / max(abs(cos(a)), abs(sin(a))), ss(0.5, 1.1, y) * 0.75); return [cos(a) * r * q, y, sin(a) * r * q]; })); loft(b, g, M, () => [...c, ms], { c0: true, c1: true, cr: 0.8 });
  block(b, new THREE.Matrix4().multiplyMatrices(M, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.36, 0), new THREE.Quaternion(), new THREE.Vector3(1.48, 0.26, 1.48))), 2, 3, c, ms + 0.15);
}
function buildRuins(b, V, plan, H0) {   // V＝藤爬在哪（之后一起长）
  const H = (x, z) => max(H0(x, z), faneDeck(x, z, H0) ?? -99), R = rng(808), tn = (k = 1) => { const c = STONE[floor(R() * 4)], n = (0.74 + 0.24 * R()) * k; return [c[0] * n, c[1] * n, c[2] * n]; }, jobs = [];
  // 旧路：一块块歪掉、缺了的石板，草从缝里长出来
  { const F = ROADS, w = 2.9; jobs.push(() => { for (let k = 0; k < 1; k += 0.0165) for (let j = -1; j <= 1; j++) { const keep = 0.94 - 0.50 * k; if (R() > keep) continue; const [x0, z0, a] = F(k), v = (j + (R() - 0.5) * 0.25) * w * 0.7, x = x0 - sin(a) * v + (R() - 0.5) * 0.3, z = z0 + cos(a) * v; if (nearStream(x, z, 3) || nearRoad(x, z, 2)) continue; const e = 0.9, gx = (H(x + e, z) - H(x - e, z)) / 1.8, gz = (H(x, z + e) - H(x, z - e)) / 1.8, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx + (R() - 0.5) * 0.06, 1, -gz + (R() - 0.5) * 0.06).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + (R() - 0.5) * 0.16)), y = H(x, z); block(b, new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.065, z), q, new THREE.Vector3(0.82 + 0.14 * R(), 0.17, 0.94 + 0.14 * R())), 3, floor(R() * 12), tn(0.86), 0.32, y - 0.6); } }); }
  for (const c of plan.C) jobs.push(() => {
    const y = c.y ?? min(H(c.x + 0.8, c.z), H(c.x - 0.8, c.z), H(c.x, c.z + 0.8), H(c.x, c.z - 0.8)), rs = c.rs || 1, cc = tn(1.04), Q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(c.tilt * 1.2, c.sd, c.tilt)); block(b, place(c.x, y + 0.1, c.z, 1.32 * rs, 0.42, 1.32 * rs, 0, -c.yaw, 0), 2, abs(c.sd) % 12, tn(0.9), 0.35, y); let h = 0.5, k = 0; const M = new THREE.Matrix4().makeTranslation(c.x, y, c.z).multiply(Q), N = new THREE.Matrix4();
    drum(b, N.copy(M).multiply(new THREE.Matrix4().makeTranslation(0, h, 0)), 1.16 * rs, 1.02 * rs, 0.36, cc, 0.3, 0, 0, false, true); h += 0.36;
    while (h < c.h - 0.4) { const l = min(1.55 + 0.5 * R(), c.h - h), lst = h + l >= c.h - 0.4, r = (q) => rs * (0.98 - 0.19 * (q / 9.6)); drum(b, N.copy(M).multiply(new THREE.Matrix4().makeRotationY(k * 0.35)).multiply(new THREE.Matrix4().makeTranslation((R() - 0.5) * 0.05, h, (R() - 0.5) * 0.05)), r(h), r(h + l), l, tn(1.04), c.h > 5 ? 0.06 : 0.22, lst && !c.cap ? 1.3 : 0, h > 1 ? 1 + c.sd : 0, false, lst && !c.cap); h += l; k++; }
    if (c.cap) capital(b, N.copy(M).multiply(new THREE.Matrix4().makeTranslation(0, h, 0)).multiply(new THREE.Matrix4().makeScale(rs, rs, rs)).multiply(new THREE.Matrix4().makeRotationY(c.y ? -c.yaw - c.sd : 0)), tn(1.05), 0.1);
    if (c.h > 3 && (abs(c.sd) * 7) % 5 < 3) V.push({ x: c.x, z: c.z, y, r: 1.0 * rs, h: c.h * (0.45 + 0.4 * R()), n: 90 });
  });
  for (const q of plan.L) jobs.push(() => { let f = 0; for (let k = 0; k < q.n; k++) { const l = 1.4 + 0.5 * R(), x = q.x + cos(q.dir) * f, z = q.z + sin(q.dir) * f, rr = (0.94 - 0.03 * k) * (q.rs || 1), a = q.dir + (R() - 0.5) * (0.2 + 0.25 * k), c = cos(a), e = sin(a), h0 = H(x, z), h1 = H(x + c * l, z + e * l), sl = abs(H(x - e, z + c) - H(x + e, z - c)) / 2; f += l + 0.12 + 0.5 * R(); if (max(sl, abs(h1 - h0) / l) > 0.42) continue; const y = h0 + rr * (0.72 - 0.55 * sl);   /* 太陡的地方早就滚下去了，不放；斜坡上顺着坡躺、埋深一点 */ drum(b, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -PI / 2 + atan2(h1 - h0, l) + (R() - 0.5) * 0.06)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6)), new THREE.Vector3(1, 1, 1)), rr, rr - 0.03, l, tn(0.95), 0.36, k === 0 ? 0.8 : 0, 2 + k); }
    if (q.cap) { const x = q.x + cos(q.dir) * (f + 0.8), z = q.z + sin(q.dir) * (f + 0.8); capital(b, new THREE.Matrix4().compose(new THREE.Vector3(x, H(x, z) + 0.75, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, q.sd, 1.9)), new THREE.Vector3(1, 1, 1)), tn(0.95), 0.35); } });
  // 半座尖拱：左边的柱墩一路接到拱尖，过了尖就断了；右边只剩三层，掉下来的拱石躺在路上
  jobs.push(() => {
    const A = plan.arch, ca = cos(A.yaw), sa = sin(A.yaw), W = (u, v) => [A.x + u * ca - v * sa, A.z + u * sa + v * ca], y0 = min(H(...W(-5.3, 0)), H(...W(5.3, 0))) - 0.3, put = (u, y, v, sx, sy, sz, rot = 0, tw = 0, ms = 0.1) => { const [x, z] = W(u, v), M = new THREE.Matrix4().compose(new THREE.Vector3(x, y0 + y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -A.yaw + tw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot)), new THREE.Vector3(sx, sy, sz)); block(b, M, 2, floor(R() * 12), tn(1.02), ms, y0 + 0.3); };
    const hf = 4.15, sp = 6.6, rad = 7.4, cx = -hf + rad;   // 半跨、从多高开始弯、弧的半径（圆心在对面那边）
    for (const s of [-1, 1]) { put(5.3 * s, 0.35, 0, 1.5, 0.45, 1.35, 0, 0, 0.35); let y = 0.8, k = 0; const top = s < 0 ? sp : 2.6; while (y < top - 0.05) { const h = min(1.0 + 0.3 * R(), top - y), o = (k & 1) * 0.10; put(5.3 * s + (R() - 0.5) * 0.06, y + h / 2, 0, 1.12 + o, h / 2 - 0.008, 0.98 - o, 0, (R() - 0.5) * 0.03, 0.22 - y * 0.02); y += h; k++; } if (s < 0) put(-5.25, sp + 0.17, 0, 1.36, 0.19, 1.16); }   // 柱墩、拱脚的一道线脚
    const y1 = sp + 0.36, amax = Math.acos((rad - hf) / rad), n = 8; for (let k = 0; k < n + 1; k++) { const a = ((k + 0.5) / n) * amax, c = cos(PI - a), s = sin(a), r = rad + 0.55; put(cx + c * r, y1 + s * r, 0, 0.56, (r * amax) / n / 2 - 0.012, 0.86 + (k & 1) * 0.05, -a + (k === n ? 0.06 : 0), 0); }   // 拱石：最后一块过了尖，悬在那里
    for (let k = 0; k < 6; k++) { const y = y1 + 0.55 + k * 1.02, s = min(0.999, (y - y1) / (rad + 1.12)), xi = cx - (rad + 1.12) * sqrt(1 - s * s), x0 = -6.45 + 0.35 * k * k * 0.2 + (R() - 0.5) * 0.3; for (let u = x0; u < xi - 0.35;) { const w = min(1.3 + 0.7 * R(), xi - u); put(u + w / 2, y, 0, w / 2 - 0.01, 0.50, 0.72, 0, 0, 0.1); u += w; } }   // 拱背后剩下的墙
    for (const [u, v, s, r] of [[1.2, 1.9, 0.62, 0.3], [3.2, -2.3, 0.7, 1.2], [4.3, 2.9, 0.5, 0.5], [6.9, 1.5, 0.75, 0.2], [2.3, 3.9, 0.42, 0.9]]) { const [x, z] = W(u, v); put(u, H(x, z) - y0 + s * 0.45, v, s * 1.05, s * 0.8, s * 1.2, r, R() * 3, 0.35); }
    const L = W(-5.3, 0); V.push({ x: L[0], z: L[1], y: y0, r: 1.35, h: 6.2, n: 210 }); V.push({ x: L[0], z: L[1], y: y0 + 6.2, r: 1.35, h: 4.0, n: 130 }); const rr = W(5.3, 0); V.push({ x: rr[0], z: rr[1], y: y0, r: 1.35, h: 2.6, n: 60 });
  });
  // 神殿的台基：四周一级级长条石（高的那边埋在土里就不做）、上面一块块石板（有的翘起来、有的不见了）
  const F = FANE, put = (u, y, v, sx, sy, sz, kd = 2, rz = 0, tw = 0, ms = 0.12, rx = 0) => { const [x, z] = F.W(u, v); block(b, place(x, y, z, sx, sy, sz, rx, -F.yaw + tw, rz), kd, floor(R() * 12), tn(1), ms, y - 9); };
  jobs.push(() => { const v = [], f = []; for (const [u, w] of [[-15, -8], [15, -8], [15, 8], [-15, 8]]) { const [x, z] = F.W(u, w); v.push(x, F.Y - 0.10, z); } f.push(0, 2, 1, 0, 3, 2); emit(b, v, f, 0.8, [...tn(0.62), 0.5]);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) { if (R() < 0.045) continue; const e = R() < 0.09 ? 0.05 : 0.004; put(-13.75 + i * 2.5, F.Y - 0.17 + (R() - 0.5) * 0.02, -6.667 + j * 2.667, 1.235, 0.17, 1.318, 3, (R() - 0.5) * e, 0, 0.12 + 0.22 * R(), (R() - 0.5) * e); } });
  jobs.push(() => { for (let k = 1; k <= F.NS; k++) { const y = F.Y - k * F.ST, l = F.L + k * F.TR, d = F.D + k * F.TR, last = k === F.NS, hy = last ? 0.55 : 0.21; for (const [len, off, ax] of [[l, d, 0], [l, -d, 0], [d, l, 1], [d, -l, 1]]) for (let q = -len; q < len - 0.1;) { const w = min(2.2 + 1.3 * R(), len - q), m = q + w / 2, o = off - sign(off) * 0.42; q += w; const [x, z] = ax ? F.W(o, m) : F.W(m, o); if (H0(x, z) > y + 0.06 || R() < 0.025) continue; if (ax) put(o + (R() - 0.5) * 0.05, y - hy, m, 0.42, hy, w / 2 - 0.012, 3, 0, 0, 0.30); else put(m, y - hy, o + (R() - 0.5) * 0.05, w / 2 - 0.012, hy, 0.42, 3, 0, 0, 0.30); } } });
  // 横梁、檐口、半个三角山墙（左前角），断口参差
  jobs.push(() => {
    const y = F.Y + 9.2 + 1.62 * 1.2, a = 0.27; for (const [u0, u1] of [[-14.5, -8.04], [-8.04, -2.68], [-2.68, -1.1]]) put((u0 + u1) / 2, y + 0.55, 6.6, (u1 - u0) / 2 - 0.012, 0.54, 0.80); for (const [v0, v1] of [[5.78, 2.2], [2.2, -2.2], [-2.2, -7.5]]) put(-13.4, y + 0.55, (v0 + v1) / 2, 0.80, 0.54, (v0 - v1) / 2 - 0.012);
    for (const [u0, u1] of [[-15.0, -11.4], [-11.4, -7.2], [-7.2, -3.4]]) put((u0 + u1) / 2, y + 1.36, 6.7, (u1 - u0) / 2 - 0.012, 0.26, 1.12, 2, 0, 0, 0.22); for (const [v0, v1] of [[5.56, 1.4], [1.4, -3.0], [-3.0, -5.4]]) put(-13.6, y + 1.36, (v0 + v1) / 2, 1.12, 0.26, (v0 - v1) / 2 - 0.012, 2, 0, 0, 0.22);
    const y1 = y + 1.62; for (let n = 0; n < 5; n++) for (let u = -14.8 + (n * 0.72) / a + 1.3, e = -1.7 - 0.85 * n - 0.9 * R(); u < e - 0.3;) { const w = min(1.3 + 0.9 * R(), e - u); put(u + w / 2, y1 + n * 0.72 + 0.36, 6.35, w / 2 - 0.01, 0.35, 0.50); u += w; }
    for (let k = 0; k < 5; k++) { const u = -14.0 + k * 2.42; put(u, y1 + (u + 14.8) * a + 0.27, 6.5, 1.24, 0.25, 0.98, 2, Math.atan(a), 0, 0.3); } put(-14.9, y1 + 0.42, 6.7, 0.42, 0.42, 0.5, 0);   // 斜檐
    put(-7.6, H(...F.W(-7.6, 12.4)) + 0.45, 12.4, 2.1, 0.54, 0.8, 2, 0.16, 0.7, 0.34); put(-4.4, H(...F.W(-4.4, 11.0)) + 0.35, 11.0, 1.3, 0.35, 0.5, 2, 0.5, -0.4, 0.34); put(9.6, F.Y + 0.42, -1.6, 1.5, 0.5, 0.75, 2, 0.1, 1.1, 0.3); for (let k = 0; k < 9; k++) { const u = -3 + 17 * R(), v = -7 + 21 * R(); if (hypot(u, v) < 3 || (abs(u - 0.4) < 3.4 && v > 1)) continue; const z = 0.22 + 0.38 * R() * R(), [x, w] = F.W(u, v); put(u, H(x, w) + z * 0.4, v, z * 1.4, z * 0.8, z, 3, R() * 0.4, R() * 6, 0.35); }
  });
  // 正中间：两层圆石坛，插着一把五米高的石剑（跟六把巨石剑同一家）
  jobs.push(() => { const c = tn(1.05); for (const [r0, y0, h] of [[2.3, 0, 0.32], [1.55, 0.32, 0.34]]) loft(b, [[r0, -0.05], [r0, h - 0.07], [r0 - 0.08, h]].map(([q, y]) => Array.from({ length: 16 }, (_, i) => [cos((i / 16) * TAU) * q, F.Y + y0 + y, sin((i / 16) * TAU) * q])), new THREE.Matrix4().makeTranslation(F.x, 0, F.z), () => [...c, 0.18], { c1: true, cr: 0.8 });
    const V3 = F.W(0, 1), M = new THREE.Matrix4().compose(new THREE.Vector3(F.x, F.Y + 0.66, F.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), atan2(V3[0] - F.x, V3[1] - F.z)), new THREE.Vector3(0.185, 0.185, 0.185)); sword(b, M, { seed: 91, chips: [[7.4, 1, 0.4, 0.9]], ms: 0.05, tint: 1.06 }); for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.4; put(cos(a) * 0.42, F.Y + 0.70, sin(a) * 0.30, 0.20, 0.09, 0.16, 1, 0.3, a); } });
  // 小径：两块并排的旧石板，缺了几块；两边矮石灯、断柱
  jobs.push(() => { for (let k = 0.012; k < 1; k += 1.18 / (F.gap - F.D - 2)) for (const j of [-1, 1]) { if (R() < 0.15) continue; const [x0, z0, a] = PATH(k), v = j * 0.64 + (R() - 0.5) * 0.12, x = x0 - sin(a) * v, z = z0 + cos(a) * v; if (nearRoad(x, z, 0.2)) continue; const e = 0.7, gx = (H0(x + e, z) - H0(x - e, z)) / 1.4, gz = (H0(x, z + e) - H0(x, z - e)) / 1.4, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx + (R() - 0.5) * 0.05, 1, -gz + (R() - 0.5) * 0.05).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + (R() - 0.5) * 0.12)); block(b, new THREE.Matrix4().compose(new THREE.Vector3(x, H0(x, z) - 0.055, z), q, new THREE.Vector3(0.55 + 0.06 * R(), 0.15, 0.61 + 0.04 * R())), 3, floor(R() * 12), tn(0.95), 0.2, H0(x, z) - 0.8); }
    for (const [x, z, a] of plan.lamps) { const y = H0(x, z), c = tn(1.02), M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.06, a, (R() - 0.5) * 0.06)), new THREE.Vector3(1, 1, 1)); loft(b, [[0.40, -0.3], [0.40, 0.14], [0.17, 0.26], [0.15, 0.82], [0.34, 0.94], [0.34, 1.02], [0.21, 1.03], [0.21, 1.36], [0.46, 1.36], [0.44, 1.44], [0.14, 1.72], [0.10, 1.86]].map(([q, h]) => Array.from({ length: 6 }, (_, i) => [cos((i / 6) * TAU) * q, h, sin((i / 6) * TAU) * q])), M, (p) => { const k = p[1] > 1.03 && p[1] < 1.37 && hypot(p[0], p[2]) < 0.25 ? 0.35 : 1; return [c[0] * k, c[1] * k, c[2] * k, 0.18]; }, { c1: true, cr: 0.8 }); } });
  // 埋在草里的石阶：往坡里走六级，后面被土盖住
  jobs.push(() => { const S = plan.stair, ca = cos(S.yaw), sa = sin(S.yaw), y0 = H(S.x - ca, S.z - sa) - 0.12; for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) { if (R() < 0.1) continue; const u = k * 0.62, v = (j - 1) * 2.0 + (R() - 0.5) * 0.08; const X = S.x + u * ca - v * sa, Z = S.z + u * sa + v * ca; block(b, place(X, max(y0 + k * 0.27, H(X, Z) + 0.12) - 0.2 + (R() - 0.5) * 0.05, Z, 0.52, 0.38, 0.99, (R() - 0.5) * 0.05, -S.yaw, (R() - 0.5) * 0.05), 2, floor(R() * 12), tn(0.92), 0.3, y0 + k * 0.27 - 0.5); } for (const v of [-3.6, 3.6]) for (let k = 0; k < 3; k++) block(b, place(S.x + (k * 1.5) * ca - v * sa, y0 + 0.35 + k * 0.42, S.z + (k * 1.5) * sa + v * ca, 0.74, 0.8, 0.42, 0, -S.yaw, 0.02 * k), 2, k + 5, tn(0.95), 0.3, y0); });
  jobs.push(() => { const G = plan.gate2, x = G.x + cos(G.yaw) * 4.2 + 1, z = G.z + sin(G.yaw) * 4.2; capital(b, new THREE.Matrix4().compose(new THREE.Vector3(x, H(x, z) + 0.7, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 1.1, 2.1)), new THREE.Vector3(1.1, 1.1, 1.1)), tn(), 0.35); for (let k = 0; k < 5; k++) { const a = k * 1.9, r = 2 + k * 0.8, px = G.x + cos(a) * r, pz = G.z + sin(a) * r, s = 0.35 + 0.1 * k; block(b, place(px, H(px, pz) + s * 0.35, pz, s * 1.4, s * 0.8, s, 0.2 * k, k, 0.1), 2, k, tn(0.9), 0.4, H(px, pz)); } });
  return jobs;
}

// ═════════ 六、藤和树根 ═════════
function leaves(b, p, n, sz, R, sh) {   // 一片叶子：往下垂、朝外翻一点
  const k = b.p.length / 3, a = (R() - 0.5) * 1.7, tx = new THREE.Vector3(0, 1, 0).cross(n); if (tx.lengthSq() < 1e-3) tx.set(1, 0, 0); tx.normalize(); const up = new THREE.Vector3().crossVectors(n, tx).normalize(), dn = up.clone().multiplyScalar(-cos(a)).addScaledVector(tx, sin(a)).addScaledVector(n, 0.25 + 0.35 * R()).normalize(), rt = new THREE.Vector3().crossVectors(dn, n).normalize(), nn = new THREE.Vector3().crossVectors(rt, dn).normalize(); if (nn.dot(n) < 0) nn.negate(); nn.lerp(n, 0.3).normalize();
  const g = R(), c = [sh * (0.75 + 0.5 * g), sh * (0.85 + 0.35 * g), sh * (0.7 + 0.4 * R())]; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { b.p.push(p.x + rt.x * (u - 0.5) * sz + dn.x * v * sz, p.y + rt.y * (u - 0.5) * sz + dn.y * v * sz, p.z + rt.z * (u - 0.5) * sz + dn.z * v * sz); b.n.push(nn.x, nn.y, nn.z); b.c.push(...c); b.m.push(g); b.u.push(u, v); } b.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
}
function ivyOn(b, v, R) {   // 爬在柱子、墙上：三四股从脚下往上，越上面越稀；一股旁边一簇簇
  const st = 4, p = new THREE.Vector3(), n = new THREE.Vector3(), rb = v.rb || v.r, cy = cos(v.yaw || 0), sy = sin(v.yaw || 0); for (let s = 0; s < st; s++) { let a = (s / st) * TAU + R() * 1.2, y = 0; const H = v.h * (0.5 + 0.5 * R()), m = floor(v.n / st); for (let k = 0; k < m; k++) { y = H * Math.pow(k / m, 0.85); a += (R() - 0.5) * 0.35; const e = a + (R() - 0.5) * 1.1 * (1 - 0.6 * (k / m)), u = cos(e) * rb, w = sin(e) * v.r, q = v.rb ? 1 / max(abs(cos(e)), abs(sin(e))) : 1; p.set(v.x + (u * cy - w * sy) * q, v.y + y + 0.4 * R(), v.z + (u * sy + w * cy) * q); n.set(cos(e) * (v.rb ? v.r / rb : 1), 0.25, sin(e)).normalize(); n.set(n.x * cy - n.z * sy, n.y, n.x * sy + n.z * cy); p.addScaledVector(n, 0.05 + 0.10 * R()); leaves(b, p, n, 0.20 + 0.16 * R(), R, 0.7 + 0.5 * R()); } }
}
// 缠住第四把剑的老树根：从石座外面的地里钻出来，翻过一层层石座，绕着剑身往上
function roots(bS, bL, m, H, lo) {
  const R = rng(4141), P = new THREE.Vector3(), N = new THREE.Vector3(), I = new THREE.Matrix4(); for (let k = 0; k < 7; k++) {
    const a0 = (k / 7) * TAU + 0.5 * R(), dir = k & 1 ? 1 : -1, top = 4 + 9.5 * R() * (k < 4 ? 1 : 0.55), pts = [], r0 = 0.36 + 0.16 * R();
    for (const [r, y] of [[10.2, -0.35], [8.4, 0.12], [7.15, 0.35], [6.95, 1.25], [5.6, 1.38], [5.42, 2.3], [4.2, 2.42], [3.95, 3.2], [2.7, 3.4]]) { const a = a0 + dir * 0.05 * (10 - r) + (R() - 0.5) * 0.12, x = m.x + cos(a) * r, z = m.z + sin(a) * r; pts.push(new THREE.Vector3(x, r > 7.5 ? H(x, z) + y : m.y + y, z)); }
    const c = new THREE.Vector3(...[pts[8].x, m.y + PED, pts[8].z]).applyMatrix4(I.copy(m.M).invert()); let a = atan2(c.z / 0.75, c.x / 1.5); const at0 = pts.length; for (let y = 0.5; y < top; y += 0.62) { const w = 1 - ss(0.75, 1, y / top) * 0.0; a += dir * (0.30 + 0.16 * R()) * w; const e = [bladeA(y) + 0.12, bladeB(y) + 0.13], q = 1 / Math.pow(Math.pow(abs(cos(a)), 3) + Math.pow(abs(sin(a)), 3), 1 / 3); pts.push(new THREE.Vector3(cos(a) * e[0] * q, y, sin(a) * e[1] * q).applyMatrix4(m.M)); }
    const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = lo ? 16 : 24, g = [], T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(0.3, 0.2, 0.9).normalize(); for (let i = 0; i <= n; i++) { cv.getPoint(i / n, P); cv.getTangent(i / n, T); X.crossVectors(T, Y).normalize(); Y.crossVectors(X, T).normalize(); const r = r0 * mix(1.15, 0.16, Math.pow(i / n, 0.8)) * (0.88 + 0.24 * R()); g.push(Array.from({ length: 6 }, (_, j) => { const e = (j / 6) * TAU; return [P.x + (X.x * cos(e) + Y.x * sin(e)) * r, P.y + (X.y * cos(e) + Y.y * sin(e)) * r, P.z + (X.z * cos(e) + Y.z * sin(e)) * r]; })); }
    const s = 0.62 + 0.3 * R(); loft(bS, g, new THREE.Matrix4(), () => [BARK[0] * s, BARK[1] * s, BARK[2] * s, 0.12], { c1: true, cr: 0.3 });
    const nl = lo ? 50 : 105; for (let i = 0; i < nl; i++) { const t = 0.30 + 0.70 * (i / nl); cv.getPoint(t, P); N.set(P.x - m.x, 0, P.z - m.z); if (t > 0.5) { N.set(0, 0, 0).applyMatrix4(I.copy(m.M)); N.set(P.x - N.x, 0, P.z - N.z); } if (N.lengthSq() < 1e-4) N.set(1, 0, 0); N.normalize(); N.y = 0.3; N.x += (R() - 0.5) * 0.8; N.z += (R() - 0.5) * 0.8; N.normalize(); P.addScaledVector(N, 0.1 + 0.3 * R()); P.x += (R() - 0.5) * 0.7; P.y += (R() - 0.5) * 0.8; P.z += (R() - 0.5) * 0.7; leaves(bL, P, N, 0.28 + 0.22 * R(), R, 0.7 + 0.5 * R()); }
  }
}

// ═════════ 七、材质 ═════════
// 风化的石灰岩：石头面的贴图（TK 'face'）＋岩壁那张图的裂缝＋雨水的黑痕、青苔、地衣、磨白的棱。只取两次裂缝图，很省
function stoneMat({ TK, nightLit }) {
  const m = TK.apply(new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.92 }), { set: 'face', T: 2.6, hue: 0.3, bump: 0.85 }), p0 = m.onBeforeCompile, k0 = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    p0.call(m, sh, r); Object.assign(sh.uniforms, TK.uni('cliff'), NZ_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMs;\nvarying float vMs;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMs = aMs;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMs;\n' + TK.decl('cliff') + NZ_GLSL + 'vec2 lcN = vec2(0.0);\n')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
{ vec3 n = normalize(vTkN); float px = max(length(tkDx), length(tkDy)) * uPxK, b1 = nzN(vTkP.xz * 0.43 + vTkP.y * vec2(0.31, 0.37)), b2 = nzN(vTkP.zx * 1.9 + vTkP.y * vec2(1.5, 1.1)), b3 = nzN(vTkP.xz * 7.3 + vTkP.y * vec2(5.9, 6.7)), b4 = nzN(vTkP.zx * 23.0 + vTkP.y * vec2(19.0, 27.0)), wall = 1.0 - smoothstep(0.35, 0.7, abs(n.y));
  vec2 q = tkU / 7.7 + 0.19; vec3 ck = textureGrad(u_cliffD, q, tkDx / 7.7, tkDy / 7.7).rgb; float kc = smoothstep(0.38, 0.62, b1) * (1.0 - smoothstep(0.03, 0.16, px));
  lcN = (textureGrad(u_cliffN, q, tkDx / 7.7, tkDy / 7.7).xy * 2.0 - 1.0) * (0.25 + 0.75 * kc) * (1.0 - smoothstep(0.03, 0.2, px));
  diffuseColor.rgb *= mix(1.0, 0.42 + 0.58 * smoothstep(0.25, 0.72, ck.g), 0.35 + 0.65 * kc) * (0.80 + 0.28 * ck.r) * mix(vec3(0.74, 0.755, 0.77), vec3(1.06, 1.02, 0.96), smoothstep(0.25, 0.75, b1 * 0.65 + b2 * 0.35)) * (0.90 + 0.18 * b4);
  float s1 = nzN(vec2((vTkP.x + vTkP.z) * 0.9 + b1, vTkP.y * 0.045 + 7.0)), s2 = nzN(vec2((vTkP.x - vTkP.z) * 2.6, vTkP.y * 0.09)), rain = smoothstep(0.5, 0.8, s1 * 0.62 + s2 * 0.38) * wall; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.50, 0.49), rain * 0.8);   // 雨水留下的黑痕
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.395, 0.34), 0.35 * smoothstep(0.62, 0.72, b2 * 0.6 + b3 * 0.4));   // 灰白的地衣
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.235, 0.07), 0.5 * smoothstep(0.66, 0.74, nzN(vTkP.zx * 3.1 + vTkP.y * 2.7 + 40.0) * 0.6 + b3 * 0.4) * smoothstep(0.5, 0.7, b1) * (1.0 - smoothstep(0.02, 0.12, px)));   // 一点点橘黄的
  float ms = smoothstep(0.52, 0.80, vMs * 0.85 + 0.42 * smoothstep(0.25, 0.9, n.y) + 0.55 * (b1 - 0.5) + 0.34 * (b2 - 0.5) + 0.40 * (b3 - 0.5) + 0.30 * (b4 - 0.5) + 0.12 * (0.7 - ck.g) + 0.12) * smoothstep(-0.5, 0.1, n.y);
  vec3 mc = mix(vec3(0.040, 0.056, 0.016), vec3(0.135, 0.155, 0.045), b3 * 0.6 + b2 * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, mc, ms * 0.88); roughnessFactor = mix(roughnessFactor, 1.0, ms); lcN += ms * vec2(b3 - 0.5, nzN(tkU * 9.0) - 0.5) * 0.7 * (1.0 - smoothstep(0.02, 0.1, px)); }`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'normal = tkBumpG(-vViewPosition, normal, tkDx, tkDy, lcN);\n#include <clearcoat_normal_fragment_begin>');
  };
  m.customProgramCacheKey = () => k0 + '|labcrag1'; return nightLit(m);
}
// 常春藤的叶子：一片一片（形状跟街上墙边的藤同一条式子，见 vine.js），背光的时候透一点光
function leafMat({ night }) {
  const m = new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.62, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMs;\nvarying float vMs;\nvarying vec2 vLf;\nvarying vec3 vLw;').replace('#include <project_vertex>', '#include <project_vertex>\nvMs = aMs; vLf = uv; vLw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMs;\nvarying vec2 vLf;\nvarying vec3 vLw;').replace('#include <alphatest_fragment>', `
{ vec2 q = vec2(vLf.x - 0.5, vLf.y - 0.26); float r = length(q), a = abs(atan(q.x, q.y)), fw = fwidth(vLf.x) + fwidth(vLf.y), nk = 1.0 - smoothstep(0.04, 0.2, fw), R1 = 0.74 * (1.0 - 0.45 * smoothstep(0.0, 0.62, a)), R2 = 0.5 * (1.0 - 0.42 * smoothstep(0.0, 0.55, abs(a - 1.12))), R3 = 0.33 * (1.0 - 0.42 * smoothstep(0.0, 0.62, abs(a - 2.25))), ins = max(R1, max(R2, R3)) - r;
  vec3 dv = abs(sin(a - vec3(0.0, 1.12, 2.25))) * r; dv += step(cos(a - vec3(0.0, 1.12, 2.25)), vec3(0.0)); float vd = min(dv.x, min(dv.y, dv.z));
  vec3 g = mix(vec3(0.030, 0.066, 0.022), vec3(0.105, 0.185, 0.050), vMs * vMs); g = mix(g, vec3(0.13, 0.075, 0.03), step(0.94, fract(vMs * 7.13)) * 0.7); g = mix(g, g * 1.5 + 0.02, (1.0 - smoothstep(0.004, 0.016 + fw * 0.5, vd)) * nk * 0.8) * (0.72 + 0.42 * vLf.y);
  diffuseColor = vec4(g * vColor.rgb, clamp(ins / max(fw, 1e-4) + 0.5 + 0.25 * (1.0 - nk), 0.0, 1.0)); }
#include <alphatest_fragment>`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.9, 1.0, 0.45) * directionalLights[0].color * (0.10 * max(0.0, dot(-normal, directionalLights[0].direction)));\n#endif');
    if (night) night(sh, 'vLw', '0.85', 'diffuseColor.rgb', 0.5);
  };
  m.customProgramCacheKey = () => 'labcrag-leaf1'; return m;
}

// ═════════ 八、盖起来 ═════════
const cragPlan = () => { const RP = ruinPlan(), MN = monuments(), K = [...RP.solids, ...MN.map((m) => ({ x: m.x, z: m.z, r: 8 })), { x: RP.gate2.x, z: RP.gate2.z, r: 7 }, { x: FANE.x, z: FANE.z, r: 20 }, ...[0.2, 0.5, 0.8].map((k) => { const [x, z] = PATH(k); return { x, z, r: 4 }; })], S = survey((x, z, r) => K.some((q) => hypot(q.x - x, q.z - z) < q.r + r)); { const Q = new THREE.Matrix4(), off = S.rocks.filter((r) => lie(r, labH, Q) > 0); if (off.length) { S.rocks = S.rocks.filter((r) => !off.includes(r)); S.solids = S.solids.filter((o) => !off.some((r) => r.x === o.x && r.z === o.z)); }
    // 靠在崖上的大石板：照它碰到地面的那一截加上挡人（以前人会走进石板里）
    for (const r of S.rocks) if (r.g !== undefined) { lie(r, labH, Q); const y = Q.elements[13], q = (y - labH(r.x, r.z)) * Math.tan(r.rz), x = r.x + cos(r.yaw) * q, z = r.z + sin(r.yaw) * q, w = (r.w[0] * 2.1) / cos(r.rz), d = r.w[2] * 2; if (!nearRoad(x, z, hypot(w, d) / 2 + 0.6)) S.solids.push({ x, z, r: hypot(w, d) / 2, h: { x, z, w, d, yaw: r.yaw, top: y + r.w[1] } }); } } /* 站在崖边、底下是空的：沉到底也还悬着，整块不放 */ return { RP, MN, S }; };
// 近的那份要用的形状（纯计算）：另外一条线先算好（geow.js 的 labrock）；没有的话主程式一小段一小段自己算。top(x, z)＝网格画出来的地多高
export function* cragNear({ RP, MN, S }, top, lo) {
    const H = (x, z) => top(x, z) ?? labH(x, z), B = Array.from({ length: NSEC }, bag), st = bag(), lf = bag(), Q = new THREE.Matrix4();
    for (const p of S.peaks) for (const c of p.L) { column(B[p.sec], c, lo ? 1 : 2); yield; }
    for (const c of S.cols) { column(B[c.sec], c, lo && c.sec ? 0 : 1); yield; }
    for (const r of S.rocks) { if (lo && r.s < 1.2 && !r.w) continue; const b = B[r.sec]; lie(r, H, Q); block(b, Q, r.k, r.seed % 24); yield; }
    for (const m of MN) { sword(st, m.M, { ...m.o, to: m.o.cut || 99 }); yield; pedestal(st, m, H); yield; if (m.o.cut) { sword(st, fallen(m, H).M, { ...m.o, from: m.o.cut, ms: 0.34 }); yield; } if (m.o.vine) { roots(st, lf, m, H, lo); yield; } }
    const V = []; for (const j of buildRuins(st, V, RP, H)) { j(); yield; }
    { const R = rng(99); for (const v of V) { ivyOn(lf, lo ? { ...v, n: v.n * 0.5 } : v, R); yield; } }
    const rock = []; for (let k = 0; k < NSEC; k++) { rock.push(rockGeo(B[k])); yield; } const stone = stoneGeo(st); yield; const leaf = stoneGeo(lf); yield;
    return { rock, stone, leaf, n: { rock: B.map((b) => b.i.length / 3), stone: st.i.length / 3, leaf: lf.i.length / 3 } };
}
export const cragNearHere = (top, lo) => cragNear(cragPlan(), top, lo);   // 另外那条线用：清单自己再排一次（同样的乱数，一根都不差）
export function buildLabCrag(ctx) {
  const t0 = performance.now(), { scene, lo } = ctx, { RP, MN, S } = cragPlan(), solids = [...S.solids, ...RP.solids]; for (let i = 0; i < THRU.length; i += 5) { const [x, z, w, d, top] = THRU.slice(i, i + 5).map((v) => v / 100); solids.push({ x, z, r: hypot(w, d) / 2, h: { x, z, w, d, yaw: 0, top } }); }   /* 断墙、倒柱子、石块：照网格烤出来的挡人表（tools/railfall.cjs） */
  const tS = performance.now();
  for (const m of MN) { solids.push({ x: m.x, z: m.z, r: 10, h: { x: m.x, z: m.z, w: 12.4, d: 12.4, yaw: AX.a, top: m.y + PED } }); if (m.o.cut) { const f = fallen(m, labH); for (const k of [0.25, 0.75]) { const x = mix(f.A[0], f.B[0], k), z = mix(f.A[1], f.B[1], k), L = hypot(f.B[0] - f.A[0], f.B[1] - f.A[1]); solids.push({ x, z, r: L * 0.32, h: { x, z, w: L * 0.62, d: 3.4, yaw: atan2(f.B[1] - f.A[1], f.B[0] - f.A[0]), top: labH(x, z) + 2.4 } }); } } }
  // ── 远的那份 ──（挪到下一小段才做：开网页那一下先交出挡人的清单，不会一口气卡太久；门开之前早就好了）
  const mat = ctx.land().material, off = [0]; let N1 = 0, far = null;   // 🔴 形状做好才放进场景：先放空壳的话，没有法线的几何会让地形的着色器编坏
  const makeFar = () => { if (N1) return; const tA = performance.now();
  const FB = Array.from({ length: NSEC }, bag); for (const p of S.peaks) for (const c of p.L) if (c.y1 - c.y0 > (p.H > 80 ? 0.13 : 0.32) * (p.L[0].y1 - p.L[0].y0)) column(FB[p.sec], c, 0); { const L = S.cols.filter((c) => c.big > 70).sort((a, b) => b.big - a.big).slice(0, 215); for (const c of L) column(FB[c.sec], c, 0); }
  for (const m of MN) { const b = FB[0]; FLAT = true; sword(b, m.M, { ...m.o, lite: true, to: m.o.cut || 99 }); FLAT = false; }
  const nF = FB.reduce((q, b) => q + b.p.length, 0), F = { p: new Float32Array(nF), n: new Float32Array(nF), i: null }; { let k = 0; for (const b of FB) { F.p.set(b.p, k); F.n.set(b.n, k); k += b.p.length; off.push(k / 3); } } N1 = nF / 3; F.i = new (N1 > 65535 ? Uint32Array : Uint16Array)(N1 * 2); for (let k = 0; k < N1; k++) F.i[k] = F.i[k + N1] = k;   // 三角面排两遍：不画细的那几段一定连在一起，挪一挪 drawRange 就好，永远一次叫画
  far = new THREE.Mesh(rockGeo(F, new THREE.Sphere(new THREE.Vector3(TW.x - 100, 90, TW.z), 860)), mat); far.name = 'labcrag-far'; far.castShadow = far.receiveShadow = true; far.renderOrder = -20; far.geometry.setDrawRange(0, N1); scene.add(far); ctx.dirty(); info.farTris = N1 / 3; info.geo = performance.now() - tA; }; setTimeout(makeFar, 0);

  const info = { boot: performance.now() - t0, survey: tS - t0, geo: 0, farTris: 0, cols: S.cols.length, rocks: S.rocks.length, solids: solids.length, near: null }, NM = [], G = {}; let on = false, last = 1e9, lastK = -1;

  // ── 近的那份：走近才做，切成一小块一小块（每块不到 8 毫秒）──
  ctx.near(900, async () => {
    makeFar(); const T = performance.now(), D = await ctx.shape('labrock', 'crag', () => cragNear({ RP, MN, S }, labLandTop(ctx.land().geometry.attributes.position), lo));
    const sm = stoneMat(ctx), lm = leafMat(ctx), grp = new THREE.Group(); grp.name = 'labcrag-near'; const add = (g, m, n, sh, thin) => { const o = new THREE.Mesh(g, m); o.name = 'labcrag-' + n; o.castShadow = sh; o.receiveShadow = true; o.renderOrder = -20; o.visible = false; if (thin) o.userData.noMirror = true; grp.add(o); return o; };
    D.rock.forEach((g, k) => NM.push(add(g, mat, 'rock' + k, true, false))); G.stone = add(D.stone, sm, 'stone', true, false); G.leaf = add(D.leaf, lm, 'leaf', false, true); await ctx.rest();
    for (const o of [G.stone, G.leaf]) o.visible = true; if (ctx.gi) ctx.gi(grp); await ctx.compile(grp); for (const o of [G.stone, G.leaf]) o.visible = false; scene.add(grp);
    info.near = { ...D.n, all: round(performance.now() - T) }; info.near.total = info.near.rock.reduce((s, v) => s + v, 0) + info.near.stone + info.near.leaf; on = true; last = 1e9;
  });
  // 哪几段画细的：镜头朝着的那一段，再往左右比较近的一边一边加；其他段画远的（隔着 320 米粗的塔，看不出差别）
  function pick(ang, n) { let i = secOf(ang), j = i; const D = (k) => abs(wrap(secMid(((k % NSEC) + NSEC) % NSEC) - ang)); for (let k = 1; k < n; k++) if (D(i - 1) < D(j + 1)) i--; else j++; const w = (k) => ((k % NSEC) + NSEC) % NSEC, s = new Set(); for (let k = i; k <= j; k++) s.add(w(k)); NM.forEach((m, k) => LF.show(m, s.has(k))); LF.show(G.stone, s.has(0)); LF.show(G.leaf, s.has(0)); const a = w(j + 1), b = w(i - 1); LF.range(far, off[a], (b >= a ? off[b + 1] : N1 + off[b + 1]) - off[a]); far.visible = true; ctx.dirty(); }
  if (ctx.NIGHT) for (const [x, z] of RP.lamps) ctx.NIGHT.halos.push([x, labH(x, z) + 1.2, z, 1.9, ctx.LAMP_WARM, { k: 'glow', v: ctx.v, zone: ctx.v }]);   // 小径的矮石灯：夜里一点点暖光，远远就看得到神殿在哪
  window.__labcrag = info; let gnd = null; const ground = (x, z) => { gnd = gnd || labLandTop(ctx.land().geometry.attributes.position); return gnd(x, z) ?? labH(x, z); };
  return {
    solids, deck: (x, z) => faneDeck(x, z, ground),
    update(dt, t, d) {
      void dt; void t; if (!on) return; if (d > 960) { if (lastK !== 0) { lastK = 0; last = 1e9; for (const m of NM) LF.show(m, false); LF.show(G.stone, false); LF.show(G.leaf, false); LF.range(far, 0, N1); ctx.dirty(); } return; }
      const c = ctx.camera.position, ang = atan2(c.z - TW.z, c.x - TW.x) - AX.a, k = lo ? 2 : 3; if (k === lastK && abs(wrap(ang - last)) < 0.06) return; if (lastK === 0 && d > 920) return; last = ang; lastK = k; pick(ang, k);
    },
  };
}
