// conrock.js — 第 61 层 针葉島的岩石：外圈大断崖、海蚀柱、看台石板、瀑布两边的湿石壁、岩坎、林子里的大石头、石岸（2026-12-27）
//   · 石头跟地是同一种（ctx.land().material，aRock＝5；湿的＝6。1～3 是别的岛在用的），裂纹、青苔、泡水那一圈都是地形着色器画的，这里只管形状
//   · 两种积木：pier＝一根岩柱（多边形往上一段段叠，每段往里退一点，退出来的就是岩架）；stone＝一颗石头（圆球被十来个面「削」过，削得利＝刚崩下来的、削得钝＝水磨过的）
//   · 凹处的明暗自己烤：把全部石头和地铺成一张一米一格的高度图，每个顶点往十个方向看，天被挡掉几成就暗几成，存在顶点颜色里（69＝不变暗；mtmat.js 读它）
//   · 远的那份开网页时就做（断崖和海蚀柱的轮廓）；近的走到 700 米内才做，切成五块，看不到的那几块显卡自己会跳过
import * as THREE from 'three';
import { NEAR, buildPile, lowOf } from './rockpile.js';
import { BROOK, CI, FALLS, HORN, HW, LODGE, DECK, CAMP, LOOK, PATHS, POOLS, STACK, STACKS, at, brookL, coniH, hL, pathL, pt, slice, slopeL, toL } from './conplan.js';
import { rng, noise2 } from './dmath.js';
import { carveRock, pierShape, stoneShape, terrainRock, TE, TN } from './concarve.js';   // 走近了：把石头雕细（2026-12-29）
import { cliffGeo } from './concliff.js';   // 断崖的细版在另外一条线算
import * as LF from './lodfade.js'; import { surfMat } from './surf.js';   // 换远近模型时慢慢渐变

const { PI, abs, atan2, ceil, cos, floor, hypot, max, min, round, sin, sqrt } = Math, TAU = PI * 2, D2R = PI / 180;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const DIP = [0.085, -0.06];   // 岩层往哪边斜（每米高几米）：整座岛同一个方向，才像同一块山裂开的
const yawL = (ds, dt) => atan2(CI.sa * ds + CI.ca * dt, CI.ca * ds - CI.sa * dt);   // 本地座标的一个方向 → 世界里的角度（岩柱的 a 轴朝那边）
const radial = (deg) => [-cos(deg * D2R), sin(deg * D2R)];                       // 从湾心往外的方向（本地座标）

// ═════════ 一、把一块形状放进袋子 ═════════
const bag = () => ({ p: [], n: [], i: [], w: [], c: [] });   // c＝每一点多凸（0.5＝平），只有雕过的才有意义
const FN = [], ACC = [];
// V 顶点、F 三角面：转角小于 cr 的面磨圆，大于的留利边。wet＝湿几成（0/1）
function emit(b, V, F, cr, wet = 0, CV = null) {
  if (b.raw) { b.raw(V, F, wet); return; }   // 只要粗的形状，拿去雕
  const nf = F.length / 3, nv = V.length / 3; FN.length = 0; while (ACC.length < nv) ACC.push([]); for (let i = 0; i < nv; i++) ACC[i].length = 0;
  for (let f = 0; f < nf; f++) { const a = F[f * 3] * 3, q = F[f * 3 + 1] * 3, c = F[f * 3 + 2] * 3, ux = V[q] - V[a], uy = V[q + 1] - V[a + 1], uz = V[q + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z); if (l < 1e-7) { FN.push(null); continue; } FN.push([x / l, y / l, z / l, l]); for (let k = 0; k < 3; k++) ACC[F[f * 3 + k]].push(f); }
  const seen = new Map();
  for (let f = 0; f < nf; f++) {
    const N = FN[f]; if (!N) continue;
    for (let k = 0; k < 3; k++) {
      const v = F[f * 3 + k]; let x = 0, y = 0, z = 0; for (const g of ACC[v]) { const M = FN[g]; if (M[0] * N[0] + M[1] * N[1] + M[2] * N[2] > cr) { x += M[0] * M[3]; y += M[1] * M[3]; z += M[2] * M[3]; } } const l = sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
      const key = v * 1e6 + round((x + 1) * 24) * 2500 + round((y + 1) * 24) * 50 + round((z + 1) * 24); let id = seen.get(key);
      if (id === undefined) { id = b.p.length / 3; seen.set(key, id); b.p.push(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]); y += 0.16 * (1 - abs(y)); const m = 1 / sqrt(x * x + y * y + z * z); b.n.push(x * m, y * m, z * m); b.w.push(wet); b.c.push(CV ? CV[v] : 0.5); }   // 直立的面法线往上抬一点点：跟旁边斜斜的崖壁吃到差不多的天光
      b.i.push(id);
    }
  }
}

// ═════════ 二、一根岩柱 ═════════
// 平面：长方块切掉几个角；poly＞0＝不规则的多边形（海蚀柱用）；crack＝几条深缝
function plan(R, crack, poly) {
  let P; if (poly) { P = []; const a0 = R() * TAU; for (let k = 0; k < poly; k++) { const a = a0 + ((k + (R() - 0.5) * 0.5) / poly) * TAU, r = 0.90 + 0.22 * R(); P.push([cos(a) * r, sin(a) * r]); } }
  else { P = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { if (R() < 0.12) continue; const a = atan2(j, i) + (R() - 0.5) * 0.9, x = cos(a), y = sin(a), d = 0.96 + 0.28 * R(), o = []; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], e = p[0] * x + p[1] * y - d, f = q[0] * x + q[1] * y - d; if (e <= 0) o.push(p); if (e * f < 0) { const t = e / (e - f); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } P = o; } }
  for (; crack > 0; crack--) {   // 裂缝：挑一条长的边，中间塞进一个窄窄的凹口
    let b = 0, L = 0; for (let k = 0; k < P.length; k++) { const q = P[(k + 1) % P.length], l = hypot(q[0] - P[k][0], q[1] - P[k][1]) * (q.k || P[k].k ? 0.55 : 1); if (l > L) { L = l; b = k; } }
    const p = P[b], q = P[(b + 1) % P.length], t = 0.3 + 0.4 * R(), w = 0.10 / max(L, 0.4), dx = q[0] - p[0], dy = q[1] - p[1], dp = 0.22 + 0.28 * R(), A = [p[0] + dx * (t - w), p[1] + dy * (t - w)], C = [p[0] + dx * (t + w * 1.5), p[1] + dy * (t + w * 1.5)], B = [p[0] + dx * t + (-dy / L) * dp, p[1] + dy * t + (dx / L) * dp]; A.k = B.k = C.k = 1; B.b = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2]; P.splice(b + 1, 0, A, B, C);
  }
  return P;
}
// o：s t 底的中心（本地座标）、y0 y1 底和顶、a 往外半厚、b 半宽、yaw a 轴朝哪（世界角度）、back 顶往里退几米、bands 几段、tp 顶剩几成粗、pt 顶多尖、cr 几条缝、
//    poly 多边形、flat 顶面完全水平、sea 站在水里（水线磨进去一圈）、under 底下掏空几成、cull 背面不做（埋在山里）、wet
const bare = (V, k) => { const x = V[k * 3], y = V[k * 3 + 1], z = V[k * 3 + 2]; return y > hL(...toL(x, z)) + 0.05; };   // 这个点露在地面上吗
function pier(b, o, det) {
  const R = rng(o.seed * 7919 + 13), P = plan(R, det ? (o.cr || 0) + (det > 1 ? 1 : 0) : 0, o.poly), m = P.length, H = o.y1 - o.y0, nb = det ? o.bands : max(1, min(3, round(o.bands * 0.5))), ca = cos(o.yaw), sa = sin(o.yaw), sz = min(o.a, o.b), V = [], F = [], Q = rng(o.seed * 31 + 7), [cx, cz] = at(o.s, o.t);
  const T = [0]; for (let k = 1; k < nb; k++) T.push((k + (Q() - 0.5) * 0.66) / nb); T.push(1); let rows = 0, ox = 0, oz = 0; const J = new Array(m).fill(1), amp = 0.05 + 0.06 * Q(), tp = o.tp ?? 0.86, back = o.back || 0;
  const side = P.map((p, i) => { const q = P[(i + 1) % m], nx = q[1] - p[1], l = hypot(nx, p[0] - q[0]) || 1; return nx / l; });   // 每条边朝外几成（a 轴方向）
  const deep = P.map(() => 1), ring = (t, s, lift, jag) => {
    const y = o.y0 + H * t, wn = o.sea ? 1 - 0.16 * ss(-1.6, -0.1, y) * (1 - ss(1.0, 3.0, y)) : 1, un = o.under ? 1 - o.under * ss(-3, 1, y) * (1 - ss(0.12, 0.52, t)) : 1, k = s * wn * un;
    for (let i = 0; i < m; i++) {
      const p = P[i], pu = p.b ? mix(p.b[0], p[0], deep[i]) : p[0], pv = p.b ? mix(p.b[1], p[1], deep[i]) : p[1], u = pu * o.a * k * J[i] + ox - back * t, v = pv * o.b * k * J[i] + oz, x = cx + u * ca - v * sa + (o.lx || 0) * t * t, z = cz + u * sa + v * ca + (o.lz || 0) * t * t; let h = y + lift;
      if (t > 0 && !(o.flat && t === 1)) h += DIP[0] * (x - cx) + DIP[1] * (z - cz) + jag * (noise2(x * 0.29, z * 0.29, o.seed & 255) - 0.5);
      const w = det ? 0.16 * sz * (noise2(x * 0.21 + h * 0.17, z * 0.21 - h * 0.11, 91) - 0.5) : 0; V.push(x + ca * w, h, z + sa * w);
    }
    if (rows) for (let i = 0; i < m; i++) { const p = (rows - 1) * m + i, q = (rows - 1) * m + ((i + 1) % m); if (o.cull && side[i] < -0.55 && !(det && bare(V, p + m))) continue;   /* 朝岛里那一面：埋在土里的不画，露出来的要画 */ F.push(p, p + m, q, q, p + m, q + m); } rows++;
  };
  const sc = (t) => mix(1.06, tp, Math.pow(t, 0.9));
  for (let k = 0; k < nb; k++) {
    for (let i = 0; i < m; i++) { J[i] = 1 + (Q() - 0.5) * 2 * amp * (P[i].k ? 0.4 : 1); if (P[i].b) deep[i] = Q() < 0.42 ? 0.08 : 0.35 + 0.65 * Q(); } if (k) { const w = (o.flat ? 0.04 : 0.18) * sz; ox += (Q() - 0.6) * w; oz += (Q() - 0.5) * w; }
    const last = k === nb - 1, s0 = sc(T[k]) * (k && Q() < 0.2 ? 1.05 : 1), s1 = sc(T[k + 1]) * (last && o.pt ? 1 - 0.55 * o.pt : 0.985); ring(T[k], s0, k ? 0.14 : 0, det ? 2.2 : 0);
    if (det && o.sea && k === 0) for (const y of [-0.6, 0.9, 2.8]) { const t = (y - o.y0) / H; if (t < T[1] - 0.02) ring(t, mix(s0, s1, t / T[1]), 0, 0.3); }
    if (det && (T[k + 1] - T[k]) * H > (det > 1 ? 6 : 13)) { for (let i = 0; i < m; i++) J[i] *= 1 + (Q() - 0.5) * 0.09; ring(mix(max(T[k], o.sea && k === 0 ? (2.9 - o.y0) / H : 0), T[k + 1], 0.35 + 0.3 * Q()), mix(s0, s1, 0.4), 0, 1.6); }
    if (last && o.flat) { ox = oz = 0; J.fill(1); deep.fill(0.3); }   /* 站人的顶：正中间、够大 */ ring(T[k + 1], last && o.flat ? tp : s1, 0, last ? sz * (0.3 + 0.8 * (o.pt || 0)) : 2.2);
  }
  { let x = 0, y = 0, z = 0; const q = (rows - 1) * m; for (let i = 0; i < m; i++) { x += V[(q + i) * 3] / m; y += V[(q + i) * 3 + 1] / m; z += V[(q + i) * 3 + 2] / m; } const c = V.length / 3; if (o.flat) V.push(x, y, z); else V.push(x + (Q() - 0.5) * 0.4 * sz, y + sz * (0.10 + 0.8 * (o.pt || 0)) * (0.6 + 0.6 * Q()), z + (Q() - 0.5) * 0.4 * sz); for (let i = 0; i < m; i++) F.push(q + i, c, q + ((i + 1) % m)); }
  if (o.lid) { let x = 0, y = 0, z = 0; for (let i = 0; i < m; i++) { x += V[i * 3] / m; y += V[i * 3 + 1] / m; z += V[i * 3 + 2] / m; } const c = V.length / 3; V.push(x, y + sz * 0.4, z); for (let i = 0; i < m; i++) F.push((i + 1) % m, c, i); }   // 从底下看得到（拱、门楣）
  emit(b, V, F, det ? 0.90 : 0.97, o.wet || 0);
}

// ═════════ 三、一颗石头 ═════════
const ICO = []; function ico(l) {   // 圆球切几次：80／320／1280 个面
  if (ICO[l]) return ICO[l]; if (!l) { const g = (1 + sqrt(5)) / 2, V = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map((p) => { const q = 1 / hypot(...p); return p.map((v) => v * q); }); return (ICO[0] = { V, F: [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1] }); }
  const A = ico(l - 1), V = A.V.slice(), F = [], M = new Map(), mid = (a, b) => { const k = min(a, b) * 65536 + max(a, b); let i = M.get(k); if (i === undefined) { const p = [0, 1, 2].map((j) => V[a][j] + V[b][j]), q = 1 / hypot(...p); i = V.length; V.push(p.map((v) => v * q)); M.set(k, i); } return i; };
  for (let k = 0; k < A.F.length; k += 3) { const [a, b, c] = [A.F[k], A.F[k + 1], A.F[k + 2]], d = mid(a, b), e = mid(b, c), f = mid(c, a); F.push(a, d, f, b, e, d, c, f, e, d, e, f); } return (ICO[l] = { V, F });
}
// o：x y z 中心（世界）、r＝[半长, 半高, 半宽]、yaw、tilt、roll、seed、q 削得多利（6 水磨的～26 刚崩的）、gy 地多高（埋在下面的面不做）、wet
const EU = new THREE.Euler(), M4 = new THREE.Matrix4(), QA = new THREE.Quaternion(), V3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
function stone(b, o, l) {
  const R = rng(o.seed * 613 + 71), n = 9 + floor(R() * 5), C = []; for (let k = 0; k < n; k++) { const y = 1 - (2 * (k + 0.5)) / n + (R() - 0.5) * 0.3, a = k * 2.39996 + R() * 1.1, h = sqrt(max(0, 1 - y * y)), d = 0.74 + 0.26 * R(); C.push(cos(a) * h / d, y / d, sin(a) * h / d); }
  const { V: S, F: G } = ico(l), V = [], q = o.q || 16, am = l > 1 ? 0.10 : 0.05, sd = o.seed & 127; M4.compose(V3.set(o.x, o.y, o.z), QA.setFromEuler(EU.set(o.tilt || 0, -(o.yaw || 0), o.roll || 0, 'YXZ')), ONE);
  for (const p of S) { let s = 0; for (let k = 0; k < C.length; k += 3) { const e = p[0] * C[k] + p[1] * C[k + 1] + p[2] * C[k + 2]; if (e > 0.05) s += Math.pow(e, q); } const r = min(1.25, Math.pow(s, -1 / q)) * (1 + am * (noise2(p[0] * 2.3 + sd, p[1] * 2.3 + p[2] * 1.7 + 9, 7) - 0.5) * 2 + (l > 2 ? 0.05 * (noise2(p[0] * 6 + sd, p[1] * 6 + p[2] * 5, 8) - 0.5) : 0)); V3.set(p[0] * r * o.r[0], p[1] * r * o.r[1], p[2] * r * o.r[2]).applyMatrix4(M4); V.push(V3.x, V3.y, V3.z); }
  const F = []; for (let k = 0; k < G.length; k += 3) { const a = G[k], c = G[k + 1], e = G[k + 2]; if (o.gy !== undefined && max(V[a * 3 + 1], V[c * 3 + 1], V[e * 3 + 1]) < o.gy - 0.25) continue; F.push(a, c, e); }
  emit(b, V, F, q > 11 ? (l > 1 ? 0.82 : 0.74) : 0.5, o.wet || 0);
}

// ═════════ 四、清单 ═════════
export const GATE_U = 212;                                                        // 主路走到第几米是石门
export const HOUSE = [[63, 126, 4.6], [-68, 97, 3.9]];                           // 林子里另外两块屋子大的石头：[角度, 离湾心, 半径]
const lookD = radial(LOOK.dir), lookUV = (s, t) => { const a = s - LOOK.s, b = t - LOOK.t; return [a * lookD[0] + b * lookD[1], b * lookD[0] - a * lookD[1]]; };   // 看台石板自己的座标：u＝往外几米、v＝横的
const bridge = (() => { const ds = STACK.s - HORN.s, dt = STACK.t - HORN.t, L = hypot(ds, dt); return (s, t) => { const u = ((s - HORN.s) * ds + (t - HORN.t) * dt) / L, v = (-(s - HORN.s) * dt + (t - HORN.t) * ds) / L; return u > -2 && u < L + 2 ? abs(v) : 99; }; })();   // 离吊桥的线几米
const roof = (s, t, r, y) => { const [u, v] = lookUV(s, t); if (u > 2 - r && u < LOOK.len + r && abs(v) < LOOK.w / 2 + r) y = min(y, LOOK.y - 4.6); if (bridge(s, t) < 2.4 + r) y = min(y, HORN.y - 3.2); return y; };   // 石板底下、吊桥底下的岩柱不准顶上来
// 外圈大断崖 ＋ 海蚀柱：远近两份都用
function cliffs() {
  const L = [], R = rng(6127), sec = (d) => (d < -38 ? 0 : d < 38 ? 1 : 2);
  const put = (d, r, y1, a, b, o) => { const [s, t] = pt(d, r), q = slice(d * D2R), e = radial(d), top = roof(s - e[0] * (o.back || 0), t - e[1] * (o.back || 0), max(a, b), y1), y0 = o.y0 ?? min(-3.5, hL(s, t) - 3); if (top - y0 < 5) return; L.push({ s, t, y0, y1: top, a, b, yaw: yawL(...e) + (R() - 0.5) * (o.tw ?? 0.3), bands: max(2, round((top - y0) / 11)), seed: floor(R() * 1e5), cull: 1, sec: sec(d), H: q.H, sea: 1, ...o, d }); };
  // 甲：大扶壁，一座一座往外凸，从水里一直顶到崖边
  for (let d = -117; d < 117;) { const q = slice(d * D2R), k = cl(q.H / 62, 0.32, 1), b = (4.6 + 5.6 * R()) * k, a = (6.5 + 3.5 * R()) * k, lean = q.q[10] - q.q[9], f = R() < 0.6 ? 0.97 + 0.05 * R() : 0.62 + 0.28 * R(), out = (1.5 + 4.5 * R() * R()) * k; put(d, q.q[10] - a + out + 2, q.H * f, a, b, { back: lean * f * 0.92 + out * 0.5, tp: 0.74 + 0.16 * R(), pt: 0.08 + 0.2 * R(), cr: 1 + floor(R() * 2), big: 1 }); d += ((b * 2 + (9 + 24 * R() ** 1.5) * k) / q.ro) / D2R; }
  // 乙：中的，一根挨一根。照「群」来：同一群差不多高、朝同一边歪，群跟群之间错开 → 上下两阶，中间留一条长得了草的岩台（一根根各自乱高的话，看起来像一排管风琴）
  const face = (q, y) => q.q[9] + (1 - Math.pow(cl((y - 3) / max(1, q.H - 4.2)), 0.8)) * (q.q[10] - q.q[9]);   // 图纸的崖面在 y 这么高的地方，离湾心几米
  let left = 0, gf = 1, gl = 0, go = 0; for (let d = -118; d < 118;) {
    const q = slice(d * D2R), k = cl(q.H / 55, 0.4, 1), b = (1.5 + 4.2 * R() ** 1.9) * k, a = (3.4 + 2.6 * R()) * k, lean = q.q[10] - q.q[9], j = R();
    if (left <= 0) { left = (9 + 26 * R()) * mix(0.6, 1, k); const e = R(); gf = q.H < 24 || e < 0.36 ? 1 : 0.30 + 0.52 * R(); gl = (R() - 0.5) * 0.11; go = 3.4 * R() * R() * k; }
    left -= b * 1.9; d += (b / q.ro) / D2R; const e = radial(d), T = [-e[1], e[0]], w = yawL(...T), sway = (h) => ({ lx: cos(w) * h * gl, lz: sin(w) * h * gl }), f = gf === 1 ? (j < 0.72 ? 0.985 + 0.035 * R() : 0.5 + 0.4 * R()) : gf * (0.90 + 0.2 * R());
    put(d, q.q[10] - a + 0.6 + go + 1.8 * R(), q.H * f, a, b, { back: lean * f * 0.95 + go * 0.6, tp: 0.84 + 0.13 * R(), pt: gf === 1 ? 0.06 + 0.3 * R() : 0.05 + 0.12 * R(), cr: b > 2.6 ? 1 : 0, big: b * f > 2.4 ? 1 : 0, ...sway(q.H * f) });
    if (f < 0.82 && q.H * (1 - f) > 9) { const y = q.H * f - 4, r = face(q, y), h = q.H * (R() < 0.7 ? 0.985 + 0.04 * R() : f + (1 - f) * (0.45 + 0.4 * R())), b2 = b * (0.85 + 0.5 * R()); put(d + (R() - 0.5) * 0.6, r - a + 0.4 + 1.6 * R(), h, a, b2, { y0: y - 3, back: (r - q.q[9]) * 0.9, tp: 0.84 + 0.12 * R(), pt: 0.08 + 0.3 * R(), cr: b2 > 2.6 ? 1 : 0, big: b2 > 2.8 ? 1 : 0, sea: 0, ...sway(h - y) }); }   // 上面那一阶
    d += ((b * mix(0.7, 1.05, R())) / q.ro) / D2R; }
  // 丙：崖脚矮的，一群一群
  for (let d = -117; d < 117;) { const q = slice(d * D2R), n = noise2(d * 0.11 + 50, 3, 641); d += ((2.2 + 5 * R()) / q.ro) / D2R; if (n < 0.44) continue; const b = 1.1 + 2.0 * R(), h = 2.5 + 13 * R() ** 2 * cl(q.H / 40, 0.3, 1); put(d, q.q[10] + 1.5 + 4.5 * R(), h, b * (0.8 + 0.5 * R()), b, { back: 0.6, tp: 0.7 + 0.2 * R(), pt: 0.2 + 0.4 * R(), bands: 2, cull: 0, tw: 1.4, big: 0 }); }
  // 海蚀柱：每一根都不一样（歪的、底下掏空的、中间有洞的）
  const st = (S, h, r, sd, o = {}, i = 3) => { const f = o.foot || r * 1.28; L.push({ s: S.s, t: S.t, y0: -7, y1: h, a: f, b: f, yaw: sd * 1.7, bands: max(3, round(h / 8)), tp: r / f, seed: 900 + sd * 13, poly: 9, pt: 0.25, cr: 2, sea: 1, sec: i, big: 1, H: h, stack: 1, ...o }); };
  st(STACK, STACK.y, STACK.r, 1, { foot: STACK.foot, flat: 1, pt: 0, poly: 12, bands: 5, cr: 3, tp: (STACK.r * 1.16) / STACK.foot });
  STACKS.forEach((S, i) => {
    if (i === 4) {   // 中间有洞的：两条腿顶着一块
      const l = hypot(S.s, S.t), g = [-S.t / l, S.s / l], y = yawL(...g); for (const [k, w] of [[1, 0.62], [-1, 0.5]]) L.push({ s: S.s + g[0] * k * S.r * 0.92, t: S.t + g[1] * k * S.r * 0.92, y0: -7, y1: S.h * 0.72, a: S.r * w, b: S.r * 0.72, yaw: y, back: k * S.r * 0.26, bands: 4, tp: 0.92, pt: 0, cr: 1, seed: 950 + k, sea: 1, sec: 3, big: 1, H: S.h, stack: 1 });
      L.push({ s: S.s, t: S.t, y0: S.h * 0.60, y1: S.h, a: S.r * 1.28, b: S.r * 0.78, yaw: y, bands: 2, tp: 0.74, pt: 0.2, cr: 2, seed: 957, sec: 3, big: 1, H: S.h, lid: 1, stack: 1 }); return; }
    st(S, S.h, S.r, i + 2, [{ lx: -4, lz: 2.5, poly: 8 }, { pt: 0.8, poly: 7 }, { under: 0.30, foot: S.r * 1.12, poly: 10 }, { pt: 0.7, lx: 2, poly: 7 }, {}, { lx: 3.5, lz: -3, poly: 8, pt: 0.4 }, { pt: 0.9, poly: 6 }, { under: 0.24, foot: S.r * 1.05 }, { pt: 0.5, poly: 7 }, { pt: 0.8, poly: 6 }][i]);
    if (S.h > 20) for (let k = 0; k < 2; k++) { const a = i * 2.1 + k * 2.6, h = S.h * (0.22 + 0.05 * ((i * 7 + k * 3) % 5)), r = S.r * 0.48; st({ s: S.s + cos(a) * S.r * 1.15, t: S.t + sin(a) * S.r * 1.15 }, h, r, 40 + i * 3 + k, { poly: 6, bands: 2, pt: 0.5, big: 0, cr: 0 }); }
  });
  for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.35, h = 5 + 1.5 * ((k * 5) % 6); st({ s: STACK.s + cos(a) * STACK.foot * 0.86, t: STACK.t + sin(a) * STACK.foot * 0.86 }, h, 2.6 + (k % 3) * 0.6, 70 + k, { poly: 6, bands: 2, pt: 0.35, big: 0, cr: 1 }); }   // 柱脚边靠着的
  return L;
}
// 岛里面的（走近才算）：岩坎、瀑布两边、路边露出来的石头 → 岩柱；大石头、溪石、石岸 → 石头
function inner(H) {
  const C = [], S = [], R = rng(4409), pd = (s, t) => { const p = pathL(s, t); return p ? p[0] : 99; }, open = (s, t, r) => pd(s, t) > HW + r + 0.35 && hypot(s - LODGE.s, t - LODGE.t) > LODGE.r + r && !(s > DECK.s0 - r - 1 && s < DECK.s1 + r + 3 && t > DECK.t0 - r - 1 && t < DECK.t1 + r + 1) && hypot(s - CAMP.s, t - CAMP.t) > CAMP.r + r + 0.5 && hypot(s - LOOK.s, t - LOOK.t) > LOOK.r + r + 0.6 && hypot(s - HORN.s, t - HORN.t) > HORN.r + r + 0.5;
  const drop = (s, t, r, o = {}) => { const [x, z] = at(s, t), g = o.g ?? H(x, z), k = o.r || [r * (0.95 + 0.4 * R()), r * (0.62 + 0.36 * R()), r * (0.8 + 0.3 * R())]; S.push({ x, z, y: g + k[1] * (o.up ?? (0.12 + 0.3 * R())), r: k, yaw: R() * TAU, tilt: (R() - 0.5) * 0.5, roll: (R() - 0.5) * 0.5, seed: floor(R() * 1e5), q: 13 + 9 * R(), sec: 4, ...o, gy: o.gy ?? g - 0.2 }); };
  // ① 两道岩坎：找出真正那道坎在哪（图纸里会往里往外推几米），一段整面石壁、一段只露几块、一段全埋在土里
  for (const j of [0, 1]) for (let d = -110; d < 110;) {
    const q = slice(d * D2R), a0 = q.q[j ? 5 : 3], a1 = q.q[j ? 6 : 4], w = noise2(d * 0.052 + 20 + j * 9, 7, 651), b = 1.0 + 3.1 * R() ** 1.7, e1 = R(), e2 = R(), e3 = R(), e4 = R(), rm = (a0 + a1) / 2; d += (b / rm) / D2R; const dd = d; d += ((b * mix(0.7, 1.2, e4)) / rm) / D2R;
    if (w < 0.40 || (w < 0.53 && e3 > 0.34)) continue; let r0 = 0, g = 0, h0 = hL(...pt(dd, a0 - 8)); for (let r = a0 - 7; r < a1 + 8; r += 1) { const h = hL(...pt(dd, r)); if (h - h0 > g) { g = h - h0; r0 = r; } h0 = h; } if (g < 0.85) continue;
    const yb = hL(...pt(dd, r0 - 4.5)), yt = hL(...pt(dd, r0 + 4)), h = yt - yb, a = 1.7 + 1.6 * e1 + b * 0.25, [s, t] = pt(dd, r0 - 2.2 + a), bk = brookL(s, t); if (h < 4 || !open(s, t, max(a, b)) || bk[0] < bk[2] + 7 + b) continue;
    const e = radial(dd); C.push({ s, t, y0: yb - 2.2, y1: yt + (e2 < 0.42 ? -h * (0.12 + 0.5 * e3) : -0.5 + 2.1 * e1 * e1), a, b, yaw: yawL(-e[0], -e[1]) + (e4 - 0.5) * 0.4, back: 2.4 * e2 + 0.6, bands: h > 13 ? 3 : 2, tp: 0.84 + 0.12 * e3, pt: 0.05 + 0.3 * e4, cr: b > 2.4 ? 1 : 0, cull: 1, seed: floor(e1 * 1e5) + j });
    if (e3 > 0.55) for (let k = 0; k < 1 + 2 * e4; k++) { const z = 0.45 + 1.3 * R() ** 2, [p, o] = pt(dd + (R() - 0.5) * 5, r0 - 5 - z - 4 * R()), c = brookL(p, o); if (open(p, o, z) && c[0] > c[2] + z + 1) drop(p, o, z); }   // 坎底下滚下来的
  }
  // ② 瀑布两边：湿的石壁一根根往外站，出水口比水高；脚下一堆崩下来的
  for (const [fi, f] of FALLS.entries()) { const A = BROOK[f.top], B = BROOK[f.foot], l = hypot(B.s - A.s, B.t - A.t), u = [(B.s - A.s) / l, (B.t - A.t) / l], v = [-u[1], u[0]], W = max(A.w, B.w);
    for (const k of [-1, 1]) { let o = W + 0.2; for (let i = 0; i < 6; i++) { const e1 = R(), e2 = R(), e3 = R(), b = [1.7, 2.6, 1.5, 3.1, 2.2, 3.0][i] * (0.85 + 0.4 * e1), a = min(3.7, 2.2 + 1.2 * e2 + 0.3 * b); o += b * 0.86; const c = 0.9 - 1.9 * e3 - 0.35 * i, s = mix(A.s, B.s, 0.62) + u[0] * (c - a * 0.6) + v[0] * k * o, t = mix(A.t, B.t, 0.62) + u[1] * (c - a * 0.6) + v[1] * k * o; o += b * 0.72; if (pd(s, t) < HW + max(a, b) + 0.9) continue; const g = hL(s - u[0] * 5, t - u[1] * 5), full = max(A.y + 1.2, min(g + 0.7, A.y + 4.0)) + 1.1 * e1, top = i === 0 ? A.y + 0.7 + 0.9 * e1 : (i + fi + (k > 0 ? 1 : 0)) % 3 === 1 ? B.y + f.h * (0.42 + 0.3 * e2) : full;
      C.push({ s, t, y0: B.y - 3, y1: top, a, b, yaw: yawL(...u) - k * (0.10 + 0.22 * e2), back: 1.0 + 2.2 * e3, bands: 3 + (i & 1), tp: 0.86, pt: 0.1 + 0.25 * e1, cr: b > 2.4 ? 1 : 0, cull: 1, seed: 7000 + fi * 100 + i * 7 + k, wet: i < 3 ? 1 : 0 });
      if (e2 > 0.35 && pd(s + u[0] * (a * 0.8 + 0.6), t + u[1] * (a * 0.8 + 0.6)) > HW + b + 1.6) C.push({ s: s + u[0] * (a * 0.8 + 0.6), t: t + u[1] * (a * 0.8 + 0.6), y0: B.y - 3, y1: B.y + f.h * (0.08 + 0.24 * e3), a: 1.3 + e1, b: b * 0.62, yaw: yawL(...u) + (e1 - 0.5) * 0.9, back: 0.5, bands: 2, tp: 0.78, pt: 0.3, cr: 0, seed: 7050 + fi * 100 + i * 7 + k, wet: i < 4 ? 1 : 0 }); } }   // 脚下再靠一根矮的
    { const [x, z] = at(A.s + v[0] * A.w * 0.28, A.t + v[1] * A.w * 0.28); S.push({ x, z, y: A.y - 0.15, r: [1.15, 1.0, 0.62], yaw: yawL(...u), tilt: 0.1, roll: -0.2, seed: 811 + fi, q: 9, sec: 4, wet: 1, lv: 2 }); }   // 出水口中间那块，把水劈成两股
    for (let i = 0; i < 13; i++) { const a = R() * PI - PI / 2, r = 0.35 + 1.25 * R() ** 2.2, o = 1.2 + 3.6 * R(), s = B.s + (u[0] * cos(a) + v[0] * sin(a) * 1.25) * o, t = B.t + (u[1] * cos(a) + v[1] * sin(a) * 1.25) * o; if (pd(s, t) > HW + r + 0.6) drop(s, t, r, { g: B.y - 0.4, up: 0.25, wet: 1, q: 9 + 5 * R(), gy: B.y - 1 }); } }
  // ③ 水潭边、溪里
  for (const p of POOLS) { for (let i = 0; i < 22; i++) { const a = ((i + 0.7 * R()) / 22) * TAU, r = 0.4 + 1.5 * R() ** 2.4, o = p.r + 0.15 + r * 0.45 + 0.7 * R(), s = p.s + cos(a) * o, t = p.t + sin(a) * o, [bd, , bw] = brookL(s, t); if (bd < bw * 0.8 + r || pd(s, t) < HW + r + 0.5) continue; drop(s, t, r, { g: p.y, up: 0.2 * R(), wet: r < 0.8 ? 1 : 0, q: 8 + 8 * R(), gy: p.y - 0.9 }); } for (let i = 0; i < 4; i++) { const a = R() * TAU, o = p.r * (0.35 + 0.45 * R()), r = 0.55 + 0.8 * R(), s = p.s + cos(a) * o, t = p.t + sin(a) * o; if (pd(s, t) > HW + r + 0.8) drop(s, t, r, { g: p.y - 0.25, up: 0.05, wet: 1, q: 8, gy: p.y - 0.7 }); } }
  for (let i = 0; i + 1 < BROOK.length - 1; i++) { if (FALLS.some((f) => f.top === i)) continue; const A = BROOK[i], B = BROOK[i + 1], l = hypot(B.s - A.s, B.t - A.t), u = [(B.s - A.s) / l, (B.t - A.t) / l]; for (let q = 0.3; q < l; q += 0.95) for (const k of [-1, 1]) { const e = R(), mid = e < 0.13, r = mid ? 0.28 + 0.32 * R() : 0.24 + 0.72 * R() ** 2, w = mix(A.w, B.w, q / l), y = mix(A.y, B.y, q / l), o = mid ? w * 0.6 * R() : w - 0.1 + r * 0.5 + 0.7 * R(); if (e > 0.72) continue; const s = A.s + u[0] * q - u[1] * k * o, t = A.t + u[1] * q + u[0] * k * o; if (POOLS.some((p) => hypot(s - p.s, t - p.t) < p.r + 0.6) || pd(s, t) < HW + r + 0.15) continue; drop(s, t, r, { g: y, up: 0.12, wet: mid || o < w + 0.35 ? 1 : 0, q: 7 + 6 * R(), gy: y - 0.6 }); } }
  // ④ 主路穿过的石门：两块屋子大的石头夹着路，上面卡着一块
  { const P = PATHS[0], i = P.findIndex((p) => p.u > GATE_U), A = P[i - 3], B = P[i + 3], p = P[i], l = hypot(B.s - A.s, B.t - A.t), u = [(B.s - A.s) / l, (B.t - A.t) / l], v = [-u[1], u[0]], yw = yawL(...u), big = (o, q, r, up, x) => { const [X, Z] = at(p.s + v[0] * o + u[0] * q, p.t + v[1] * o + u[1] * q), g = p.y; S.push({ x: X, z: Z, y: g + up, r, yaw: yw, tilt: 0, roll: 0, q: 15, sec: 4, lv: 3, gy: min(g, H(X, Z)) - 1.2, ...x }); };
    big(HW + 0.7 + 3.5, 0.4, [5.4, 5.4, 3.8], 0.9, { tilt: -0.10, seed: 331 }); big(-(HW + 0.7 + 3.0), -0.9, [4.5, 4.9, 3.4], 0.5, { tilt: 0.13, seed: 347 }); big(-0.2, -0.3, [2.4, 1.25, 4.9], 5.05, { tilt: -0.10, roll: 0.07, seed: 352, gy: -99, cap: 1 }); }
  // ⑤ 林子里：屋子大的两块、一堆一堆的、零零散散的
  const wild = (R0, R1, m, n, go) => { for (let k = 0, g = 0; k < 900 && g < n; k++) { const d = -108 + 216 * R(), q = slice(d * D2R), [s, t] = pt(d, mix(q.q[2] + R0, q.q[9] - R1, R())), b = brookL(s, t); if (!open(s, t, m) || b[0] < b[2] + m + 1 || (d > -21 && d < -3 && m > 2) || slopeL(s, t) > 0.62) continue; go(s, t); g++; } };
  for (const [d, r, z] of HOUSE) { const [s, t] = pt(d, r), [x, w] = at(s, t), g = H(x, w); S.push({ x, z: w, y: g + z * 0.42, r: [z * 1.15, z * 0.92, z * 0.9], yaw: d, tilt: 0.12, roll: 0.16, seed: 700 + d, q: 15, sec: 4, lv: 3, gy: g - 1.2 }); for (let k = 0; k < 6; k++) { const a = R() * TAU, q = 0.35 + 1.1 * R() ** 2, o = z * 1.1 + q + 1.6 * R(), p = s + cos(a) * o, c = t + sin(a) * o; if (open(p, c, q)) drop(p, c, q); } }
  wild(3, 4, 2.4, 24, (s, t) => { const z = 0.8 + 1.5 * R() ** 1.4; drop(s, t, z); for (let k = 0; k < 2 + 4 * R(); k++) { const a = R() * TAU, q = 0.22 + z * 0.5 * R(), o = z + q * 0.7 + 1.5 * R() * R(), p = s + cos(a) * o, c = t + sin(a) * o; if (open(p, c, q)) drop(p, c, q); } });
  wild(1, 1, 0.8, 90, (s, t) => drop(s, t, 0.22 + 0.5 * R() ** 2));
  // ⑥ 路切进山坡的地方：露出来的石头
  for (const L of [PATHS[0], PATHS[1]]) for (const k of [-1, 1]) for (let i = 6; i < L.length - 8;) { const p = L[i], q = L[i + 2], l = hypot(q.s - p.s, q.t - p.t) || 1, v = [(-(q.t - p.t) / l) * k, ((q.s - p.s) / l) * k], b = 0.8 + 1.7 * R(), a = 1.0 + 0.7 * R(), o = HW + 0.75 + a, s = p.s + v[0] * o, t = p.t + v[1] * o, up = hL(p.s + v[0] * (HW + 4.2), p.t + v[1] * (HW + 4.2)) - p.y; i += max(2, round((b * 1.9) / 0.8)); if (up < 1.9) continue; if (R() < 0.38) { i += 3; continue; } const c = brookL(s, t); if (pd(s, t) < HW + 0.45 + a || c[0] < c[2] + b + 1.5 || hypot(s - LODGE.s, t - LODGE.t) < LODGE.r) continue; C.push({ s, t, y0: p.y - 1.6, y1: p.y + min(up * (0.6 + 0.5 * R()), 4.6), a, b, yaw: yawL(-v[0], -v[1]) + (R() - 0.5) * 0.5, back: 0.35, bands: 2, tp: 0.85, pt: 0.2 + 0.3 * R(), cr: 0, cull: 1, seed: floor(R() * 1e5) }); }
  // ⑦ 两条手臂里面的石岸：水磨过的大石头，一半泡在水里
  for (const k of [-1, 1]) for (let d = 47; d < 121;) { const q = slice(k * d * D2R), n = noise2(d * 0.13 + 9 * k, 5, 661), z = 0.4 + 0.9 * R() ** 1.7 + (R() < 0.12 ? 1 + 1.6 * R() : 0), r = q.ri + 1.6 - 4.4 * R(); d += ((z * mix(1.9, 0.9, n)) / q.ri) / D2R; const [s, t] = pt(k * d, r); if (!open(s, t, z)) continue; drop(s, t, z, { g: max(-0.75, hL(s, t)), up: 0.18, q: 7 + 11 * R(), gy: -1.3 }); }
  // ⑧ 断崖脚：崩下来的，有几块屋子大
  for (let d = -118; d < 119;) { const q = slice(d * D2R), k = cl(q.H / 50, 0.35, 1), n = noise2(d * 0.09 + 5, 11, 671), z = (0.6 + 1.5 * R() ** 1.6 + (R() < 0.13 ? 1.5 + 3.2 * R() : 0)) * mix(0.7, 1, k), r = q.ro - 3 + 10 * R() * R() + z * 0.4; d += ((z * 1.1 + mix(4.2, 0.2, n)) / q.ro) / D2R; const [s, t] = pt(d, r); drop(s, t, z, { g: max(-1.2 - 0.3 * z, hL(s, t)), up: 0.15 + 0.2 * R(), q: 9 + 12 * R(), gy: -1.6, sec: d < -38 ? 0 : d < 38 ? 1 : 2 }); }
  // ⑨ 吊桥那根柱子的顶上：边上一圈矮石头（对着吊桥那边空着）
  { const a0 = atan2(HORN.t - STACK.t, HORN.s - STACK.s); for (let k = 0; k < 17; k++) { const a = a0 + 0.42 + (k / 16.5) * (TAU - 0.84), z = 0.42 + 0.5 * R(), o = STACK.r - 0.6 - 0.3 * R(); drop(STACK.s + cos(a) * o, STACK.t + sin(a) * o, z, { g: STACK.y, up: 0.25, gy: STACK.y - 0.3, sec: 3, rim: 1 }); } }
  { const Q = rng(5077), J = (w, r) => hL(CAMP.s + r * cos(w), CAMP.t + r * sin(w)); for (let d = 146; d < 276;) { const w = d * D2R; let j = 3.4; while (j < 8 && J(w, j) < CAMP.y + 0.75) j += 0.1; const z = 0.95 + 0.75 * Q() ** 1.4, k = Q(), put = (o, r, y) => { const s = CAMP.s + o * cos(w), t = CAMP.t + o * sin(w), [x, y1] = at(s, t); if (pd(s, t) < HW + max(r[0], r[2]) * 1.15 + 0.35) return; S.push({ x, z: y1, y, r, yaw: -yawL(cos(w), sin(w)) + PI / 2 + (Q() - 0.5) * 0.7, tilt: (Q() - 0.5) * 0.35, roll: (Q() - 0.5) * 0.35, seed: floor(Q() * 1e5), q: 15 + 5 * Q(), sec: 4, gy: CAMP.y - 0.6 }); };
    if (j < 7.8) { put(max(3.55 + z * 0.8, j + 0.25), [z * 1.25, z * (0.95 + 0.35 * k), z * 0.85], CAMP.y + z * 0.45); put(j + 1.9 + 0.5 * Q(), [z * 1.05, z * 0.8, z * 0.9], J(w, j + 2) + 0.05 * z); } d += ((z * 2.0) / (j + 0.6)) / D2R; } }
  return { C, S };
}

// 看台石板：四层薄板叠起来，越下面越短，边是裂开的
function slab(b, det) {
  const layers = [[LOOK.len, 0.5, 0, 1.15], [LOOK.len - 2.4, 0.46, 1.05, 2.25], [LOOK.len * 0.74, 0.43, 2.15, 3.7], [LOOK.len * 0.60, 0.40, 3.55, 6.2]];
  for (const [li, [L, w, a, c]] of (det ? layers : layers.slice(0, 3)).entries()) {
    const n = det ? 9 : 3, P = [], u0 = LOOK.r - 0.5, R = rng(770 + li), edge = (i, k) => [mix(u0, L - 0.55 * R(), i / n), k * LOOK.w * w * mix(1.14, 0.92, i / n) + (R() - 0.5) * (i && i < n ? 0.42 : 0)]; for (let i = 0; i <= n; i++) P.push(edge(i, -1)); if (det) for (const k of [-0.42, 0.05, 0.5]) P.push([L + (R() - 0.35) * 1.3, LOOK.w * w * 0.8 * k]); for (let i = n; i >= 0; i--) P.push(edge(i, 1));
    const m = P.length, V = [], F = [], rows = det ? [[0, 0], [0.06, 0.03], [0.6, 0.12], [0.94, -0.10], [1, -0.32]] : [[0, 0], [1, -0.2]]; for (const [k, e] of rows) for (const [u, v] of P) { const q = 1 + e / (LOOK.w * w), y = LOOK.y - (k === 0 && li === 0 ? 0.02 : mix(a, c, k) + (k ? 0.35 * (noise2(u * 0.6 + li * 7, v * 0.6, 77) - 0.5) : 0)), uu = u + (k > 0 ? 0.25 * (noise2(u, v + k * 3, 78) - 0.5) : 0), [x, z] = at(LOOK.s + lookD[0] * uu - lookD[1] * v * q, LOOK.t + lookD[1] * uu + lookD[0] * v * q); V.push(x, y, z); }
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < m; i++) { const p = r * m + i, q = r * m + ((i + 1) % m); F.push(p, q, p + m, q, q + m, p + m); }
    for (const [r, up] of [[0, 1], [rows.length - 1, 0]]) { let x = 0, y = 0, z = 0; for (let i = 0; i < m; i++) { x += V[(r * m + i) * 3] / m; y += V[(r * m + i) * 3 + 1] / m; z += V[(r * m + i) * 3 + 2] / m; } const k = V.length / 3; V.push(x, y, z); for (let i = 0; i < m; i++) { const p = r * m + i, q = r * m + ((i + 1) % m); if (up) F.push(p, k, q); else F.push(q, k, p); } }
    { const k = (rows.length * m) * 3, p = 0, q = 3, y = (V[q + 2] - V[p + 2]) * (V[k] - V[p]) - (V[q] - V[p]) * (V[k + 2] - V[p + 2]); if (y > 0) for (let i = 0; i < F.length; i += 3) { const z = F[i]; F[i] = F[i + 1]; F[i + 1] = z; } }   // 顶面朝下的话，整块里外反过来
    emit(b, V, F, 0.88);
  }
}
const onSlab = (s, t) => { const [u, v] = lookUV(s, t); return u > LOOK.r - 0.6 && u < LOOK.len - 0.35 && abs(v) < LOOK.w * mix(0.53, 0.40, cl(u / LOOK.len)); };

// ═════════ 五、凹处的明暗 ═════════
const GR = 236, GN = GR * 2 + 1;   // 一米一格，岛中心往四边各几米
const cell = (G, x, z) => { const i = round(x - CI.x) + GR, j = round(z - CI.z) + GR; return i < 0 || j < 0 || i >= GN || j >= GN ? -40 : G[j * GN + i]; };
function raster(G, b) {   // 把三角面的高度盖上去（取最高的）
  for (let k = 0; k < b.i.length; k += 3) { const a = b.i[k] * 3, c = b.i[k + 1] * 3, e = b.i[k + 2] * 3, P = b.p, ax = P[a] - CI.x + GR, az = P[a + 2] - CI.z + GR, bx = P[c] - CI.x + GR, bz = P[c + 2] - CI.z + GR, cx = P[e] - CI.x + GR, cz = P[e + 2] - CI.z + GR, D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (abs(D) < 1e-4) continue;
    for (let j = max(0, ceil(min(az, bz, cz))); j <= min(GN - 1, max(az, bz, cz)); j++) for (let i = max(0, ceil(min(ax, bx, cx))); i <= min(GN - 1, max(ax, bx, cx)); i++) { const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / D, v = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / D; if (u < 0 || v < 0 || u + v > 1) continue; const y = P[a + 1] + (P[c + 1] - P[a + 1]) * u + (P[e + 1] - P[a + 1]) * v, q = j * GN + i; if (y > G[q]) G[q] = y; } }
}
const DIRS = Array.from({ length: 10 }, (_, k) => [cos((k / 10) * TAU + 0.2), sin((k / 10) * TAU + 0.2)]), STEP = [1.5, 3, 5.5, 10, 18];
function shade(G, b, C, from, to) {   // 每个顶点看得到几成天
  for (let v = from; v < to; v++) { const k = v * 3, nx = b.n[k], ny = b.n[k + 1], nz = b.n[k + 2], x = b.p[k] + nx * 0.6, y = b.p[k + 1] + ny * 0.4 + 0.15, z = b.p[k + 2] + nz * 0.6; let W = 0, S = 0;
    for (const [dx, dz] of DIRS) { const w = max(0, 0.42 * ny + 0.42 + (nx * dx + nz * dz) * 0.95); if (w <= 0) continue; let q = 0; for (const d of STEP) { const h = cell(G, x + dx * d, z + dz * d) - y; if (h > 0) { const e = h / sqrt(h * h + d * d); if (e > q) q = e; } } W += w; S += w * (1 - q); }
    const a = W ? S / W : 0.4; C[k] = C[k + 1] = C[k + 2] = round(69 * mix(0.36, 1.16, Math.pow(a, 0.8))); }
}

// ═════════ 五之二、雕细 ═════════
//   顶点颜色：红＝凹处多暗、绿＝离地多高（69＝不管，越小越贴地：沾着土和青苔）、蓝＝多凸（69＝平，越大越是磨亮的棱）
const CELL = 18, SHOW = 34, MAKE = 60, isStone = (o) => !!o.r;
const SHP = new WeakMap(), shape = (o) => { let s = SHP.get(o); if (!s) { if (isStone(o)) { M4.compose(V3.set(0, 0, 0), QA.setFromEuler(EU.set(o.tilt || 0, -(o.yaw || 0), o.roll || 0, 'YXZ')), ONE); s = stoneShape(o, DIP, M4.elements.slice()); } else s = pierShape(o, ...at(o.s, o.t), DIP); SHP.set(o, s); } return s; };
function carve1(b, o, H, near) {   // 一块石头放进袋子：near＝走近看的细版
  const st = isStone(o), m = st ? max(...o.r) : max(o.a, o.b), [s, t] = st ? toL(o.x, o.z) : [o.s, o.t], p = pathL(s, t), d = max(0, (p ? p[0] : 40) - m), k = min(...(st ? o.r : [o.a, o.b])), e = near ? min(mix(0.21, 0.62, ss(3, 18, st ? d : max(d, (o.y1 - o.y0) * 0.85))), max(0.10, k * 0.16)) : min(1.5, max(0.34, k * 0.8));
  return carveRock(shape(o), e, st && o.gy < -50 ? null : H, b, o.wet || 0);
}
// 陡坡的岩壳：哪里可以长（路、溪、水潭、瀑布、木屋、看台、营地旁边不长）
const shellK = (x, z) => { const [s, t] = toL(x, z), p = pathL(s, t); if (!p || p[0] > 30 || p[0] < HW + 0.2) return 0; const q = brookL(s, t); let k = ss(HW + 0.2, HW + 1.1, p[0]) * ss(q[2] + 0.8, q[2] + 2.4, q[0]); for (const o of POOLS) k *= ss(o.r + 0.5, o.r + 2, hypot(s - o.s, t - o.t)); return k * ss(LODGE.r - 1, LODGE.r + 2, hypot(s - LODGE.s, t - LODGE.t)) * ss(2.9, 3.4, hypot(s - CAMP.s, t - CAMP.t)) * ss(LOOK.r, LOOK.r + 2, hypot(s - LOOK.s, t - LOOK.t)) * (s > DECK.s0 - 1 && s < DECK.s1 + 3 && t > DECK.t0 - 1 && t < DECK.t1 + 1 ? 0 : 1); };
function fine(b, o, H) { for (const q of carve1(b, o, H, true)) void q; }
function tint(b, C, H) { for (let v = 0; v < b.c.length; v++) { const k = v * 3, h = b.p[k + 1] - H(b.p[k], b.p[k + 2]); C[k + 1] = v >= b.shell ? 69 : round(69 * cl(h / 1.5)); C[k + 2] = round(138 * cl(b.c[v])); } }

// ═════════ 六、盖起来 ═════════
const pack = (a) => { const o = new Int16Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * 32767; return o; };
function geo(b, C) {
  const g = new THREE.BufferGeometry(), n = b.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(pack(b.n), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(C || new Uint8Array(n * 3).fill(69), 3, true)); g.setAttribute('aPave', new THREE.BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('aRock', new THREE.BufferAttribute(Uint8Array.from(b.w, (w) => 5 + w), 1));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), 1)); g.computeBoundingSphere(); return g;
}
export function buildConRock(ctx) {
  const T0 = performance.now(), { scene, lo } = ctx, L = cliffs(), solids = [], info = window.__conrock = { boot: 0, far: 0, near: null }; let far = null, near = null, wide = null, nOn = false, cells = [], secs = [], pile = null, busy = false, GH = null, HH = null;
  const box = (c) => { const e = [cos(c.yaw), sin(c.yaw)], [x0, z0] = at(c.s, c.t), k = (c.back || 0) * 0.5, x = x0 - e[0] * k, z = z0 - e[1] * k, w = c.a * 1.9 + (c.back || 0) * 0.5, d = c.b * 1.96; solids.push({ x, z, r: hypot(w, d) / 2, h: { x, z, w, d, yaw: c.yaw, top: c.y1 } }); };
  for (const c of L) if (!c.stack && c.y1 > c.H * 0.86) box(c);   // 崖边：顶上走得到的那些才挡人（顺便当护栏，人不会从那里滑下去）
  const mat = ctx.land().material; { const b = bag(); for (const c of L) if (c.big) pier(b, c, 0); slab(b, 0); far = new THREE.Mesh(geo(b), mat); far.name = 'conrock-far'; far.castShadow = far.receiveShadow = true; scene.add(far); info.far = b.i.length / 3; } info.boot = +(performance.now() - T0).toFixed(1);

  const rest = () => new Promise((r) => { let ok = false; const go = () => { if (!ok) { ok = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 60); });
  ctx.near(700, async () => {
    const T = performance.now(); let a = T, work = 0, long = 0; const turn = async (f = false) => { const n = performance.now() - a; if (n > 6 || f) { work += n; long = max(long, n); await rest(); a = performance.now(); } };
    const H = (x, z) => (ctx.H && ctx.H(x, z)) ?? coniH(x, z), B = Array.from({ length: 5 }, bag), N = inner(H), CM = new Map(), cellOf = (x, z) => { const i = floor(x / CELL), j = floor(z / CELL), k = i + ',' + j; let c = CM.get(k); if (!c) CM.set(k, c = { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, L: [], T: [], b: bag(), co: null, fi: null, on: false }); return c; }; await turn(true);
    const SM = new Map(), secOf = (c) => { let k; if (c.stack) { let m = 1e9; [STACK, ...STACKS].forEach((S, n) => { const d = hypot(S.s - c.s, S.t - c.t); if (d < m) { m = d; k = 'k' + n; } }); } else k = 'c' + floor((c.d + 125) / 10); let s = SM.get(k); if (!s) SM.set(k, s = { k, L: [], P: [], b: bag(), co: null, mi: null, fi: null, lo: null, st: 0, e: c.stack ? null : [0, 0], walk: false }); return s; };
    for (const c of L) { const k = lo ? null : secOf(c); if (k) { const [x, z] = at(c.s, c.t); k.L.push(c); k.P.push([x, z, max(c.a, c.b)]); if (k.e) { k.e[0] += cos(c.yaw); k.e[1] += sin(c.yaw); } if (c.flat || [HORN, LOOK].some((o) => hypot(o.s - c.s, o.t - c.t) < 26 + max(c.a, c.b))) k.walk = true; } pier(k ? k.b : B[c.sec], c, lo ? (c.big ? 1 : 0) : c.big && (c.b > 5 || c.stack) ? 2 : 1); await turn(); }
    secs = [...SM.values()]; for (const s of secs) { if (s.e) { const l = hypot(...s.e) || 1; s.e[0] /= l; s.e[1] /= l; } s.lb = bag(); for (const c of s.L) pier(s.lb, c, 0); }
    slab(B[1], 1); for (const c of N.C) { const q = cellOf(...at(c.s, c.t)); q.L.push(c); if (lo) pier(q.b, c, 1); else for (const k of carve1(q.b, c, H, false)) { void k; await turn(); } await turn(); box(c); }
    N.S.sort((p, q) => (max(...q.r) >= 1.0) - (max(...p.r) >= 1.0)); const cut = new Array(5).fill(0); let small = false; for (const o of N.S) { const m = max(...o.r); if (lo && m < 0.5) continue; if (m < 1.0 && !small) { small = true; B.forEach((b, k) => { cut[k] = b.i.length; }); } { const q = !lo && (o.sec === 4 ? m >= 1 : o.sec === 3 && m >= 0.5) ? cellOf(o.x, o.z) : null; if (q) { q.L.push(o); for (const k of carve1(q.b, o, H, false)) { void k; await turn(); } } else stone(B[o.sec], o, o.lv ? (lo ? min(2, o.lv) : o.lv) : m > 1.5 ? 2 : 1); } await turn(); if (o.cap || m < 0.75) continue; const w = o.r[0] * 1.62, d = o.r[2] * 1.62; solids.push({ x: o.x, z: o.z, r: hypot(w, d) / 2, h: { x: o.x, z: o.z, w, d, yaw: o.yaw, top: o.y + o.r[1] * 0.85 } }); }
    // 烤明暗：先铺地（两米一格，中间补），再盖上全部石头
    const G = new Float32Array(GN * GN).fill(-40); for (let j = 0; j < GN; j += 2) { for (let i = 0; i < GN; i += 2) G[j * GN + i] = coniH(CI.x + i - GR, CI.z + j - GR); await turn(); } for (let j = 0; j < GN; j += 2) for (let i = 1; i < GN; i += 2) G[j * GN + i] = (G[j * GN + i - 1] + G[j * GN + i + 1]) / 2; for (let j = 1; j < GN; j += 2) for (let i = 0; i < GN; i++) G[j * GN + i] = (G[(j - 1) * GN + i] + G[(j + 1) * GN + i]) / 2; await turn();
    { const W = TE * TN, seen = new Set(); for (let z = CI.z - 175; z < CI.z + 175; z += 2) { for (let x = CI.x - 175; x < CI.x + 175; x += 2) { const i = floor(x / W), j = floor(z / W), k = i + ',' + j; if (seen.has(k)) continue; const y = H(x, z); if (!(y > 1.5) || hypot(H(x + 1, z) - H(x - 1, z), H(x, z + 1) - H(x, z - 1)) / 2 < (y < 6 ? 0.7 : 0.95) || shellK(x, z) < 0.3) continue; seen.add(k); cellOf((i + 0.5) * W, (j + 0.5) * W).T.push([i, j]); } await turn(); } }   // 哪几块有陡坡
    cells = [...CM.values()]; for (const b of [...B, ...cells.map((c) => c.b), ...secs.map((c) => c.b)]) { raster(G, b); await turn(); } GH = G; HH = H; const col = []; for (const b of B) { const n = b.p.length / 3, C = new Uint8Array(n * 3); for (let k = 0; k < n; k += 1500) { shade(G, b, C, k, min(n, k + 1500)); await turn(); } col.push(C); }
    const g = new THREE.Group(); g.name = 'conrock-near'; for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(geo(B[k], col[k]), mat); m.name = 'conrock-rock' + k; m.castShadow = m.receiveShadow = true; m.userData.cut = cut[k]; m.userData.all = B[k].i.length; g.add(m); await turn(true); }
    const PT = []; for (const c of [...cells, ...secs]) { const C = new Uint8Array(c.b.p.length); shade(G, c.b, C, 0, C.length / 3); c.tri = c.b.i.length / 3; if (c.tri) { c.pc = PT.length; PT.push({ g: geo(c.b, C), on: true }); } if (c.lb) { const D = new Uint8Array(c.lb.p.length); shade(G, c.lb, D, 0, D.length / 3); if (c.lb.i.length) { c.pl = PT.length; PT.push({ g: geo(c.lb, D), on: false }); } c.lb = null; } c.b = null; await turn(); }
    pile = buildPile({ CUT: ctx.CUT, mat, name: 'conrock-pile', parts: PT, home: g, camera: ctx.camera }); await turn(true);   // 七十几块并成一张（2026-12-29）：pc＝粗的那块在堆里第几、pl＝背面的省面块
    await ctx.compile(g); g.visible = false; scene.add(g); near = g; if (ctx.dirty) ctx.dirty();
    info.cells = cells.map((c) => [round(c.x), round(c.z), c.L.length, c.tri, 0]);
    info.near = { tri: B.map((b) => b.i.length / 3), piers: L.length + N.C.length, stones: N.S.length, work: round(work), long: +long.toFixed(1), all: round(performance.now() - T), solids: solids.length }; info.near.total = info.near.tri.reduce((s, v) => s + v, 0);
  });
  // 走近的那一格：一块一块雕，一次最多占 6 毫秒，雕好了才换上去
  async function carve(c) {
    busy = true; const T = performance.now(), b = bag(); let a = T, work = 0; const turn = async () => { const n = performance.now() - a; if (n > 6) { work += n; await rest(); a = performance.now(); } };
    for (const o of c.L) for (const q of carve1(b, o, HH, true)) { void q; await turn(); } b.shell = b.p.length / 3; for (const [i, j] of c.T) for (const q of terrainRock(i * TN, j * TN, HH, shellK, b, DIP)) { void q; await turn(); } const n = b.p.length / 3, C = new Uint8Array(n * 3); for (let k = 0; k < n; k += 1200) { shade(GH, b, C, k, min(n, k + 1200)); await turn(); } tint(b, C, HH); await turn();
    const m = new THREE.Mesh(geo(b, C), mat); m.name = 'conrock-fine'; m.castShadow = m.receiveShadow = true; m.visible = false; near.add(m); c.fi = m; lowOf(ctx.CUT, m, ctx.camera, NEAR); const k = cells.indexOf(c); info.cells[k][4] = b.i.length / 3; info.carve = { n: (info.carve?.n || 0) + 1, work: round((info.carve?.work || 0) + work), last: round(performance.now() - T) }; busy = false;
  }
  const uFT = { value: 0 }, foam = () => surfMat(uFT);   // 断崖脚的浪花（surf.js）
  let cbusy = false; async function carveSec(s, lv) {   // lv：1＝中的（0.9 米一格）、2＝细的（0.38 米一格）；在另外一条线算（concliff.js）
    cbusy = true; const T = performance.now(), r = await cliffGeo({ L: s.L, e: lv === 1 ? 0.9 : 0.38, dip: DIP, foam: lv === 1 }, { a: GH, r: GR }, rest), n = r.p.length / 3, g = new THREE.BufferGeometry(); await rest();
    g.setAttribute('position', new THREE.BufferAttribute(r.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.n, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(r.c, 3, true)); g.setAttribute('aPave', new THREE.BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('aRock', new THREE.BufferAttribute(new Uint8Array(n).fill(5), 1)); g.setIndex(new THREE.BufferAttribute(r.i, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = lv === 1 ? 'conrock-cliff-mid' : 'conrock-cliff-fine'; m.castShadow = m.receiveShadow = true; m.visible = false; near.add(m); s[lv === 1 ? 'mi' : 'fi'] = m; lowOf(ctx.CUT, m, ctx.camera, lv === 1 ? undefined : NEAR); if (r.fp.length) { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(r.fp, 3)); h.setAttribute('aU', new THREE.BufferAttribute(r.fu, 1)); h.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(r.fp.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); h.computeBoundingSphere(); s.fm = new THREE.Mesh(h, foam()); s.fm.name = 'conrock-foam'; s.fm.renderOrder = 3; s.fm.userData.noMirror = true; s.fm.receiveShadow = true; s.fm.visible = false; await ctx.compile(s.fm); /* 先编好再上场：以前第一次出现当场编，停 0.1 秒（2026-12-29） */ near.add(s.fm); } info.sec = info.sec || {}; info.sec[s.k + '-' + lv] = [r.i.length / 3, round(performance.now() - T)]; cbusy = false;
  }
  const part = (s, k, on) => { if (k === 1 || k === 2) { const m = k === 1 ? s.mi : s.fi; if (m) LF.show(m, on); } else { const i = k ? s.pl : s.pc; if (i !== undefined) pile.show(i, on); } };   // 断崖一段的四种样子：0 粗、1 中、2 细、3 背面省面
  function secsTick(P) {   // 回：还有没有要雕的
    let ch = false, want = null, wd = 1e9; const wet = coniH(P.x, P.z) < 0.5; for (const s of secs) {
      let d = 1e9, out = -1e9; for (const p of s.P) { const x = P.x - p[0], z = P.z - p[1]; d = min(d, hypot(x, z) - p[2]); if (s.e) out = max(out, x * s.e[0] + z * s.e[1]); } const h = s.st, see = s.e ? out > (h === 1 || h === 2 ? -8 : -5) : wet || d < 130, w1 = see && d < (h === 1 || h === 2 ? 275 : 260), w2 = see && d < (h === 2 ? 46 : 40), st = w2 && s.fi ? 2 : (w1 || w2) && s.mi ? 1 : s.pl !== undefined && ((!see && d > (h === 3 ? 60 : 68)) || d > (h === 3 ? 370 : 390)) ? 3 : 0;
      if (st !== h) { part(s, h, false); part(s, st, true); s.st = st; if (s.fm) LF.show(s.fm, st === 1 || st === 2); ch = true; } if (s.bad || !see) continue; const lv = !s.mi && d < 290 ? 1 : s.mi && !s.fi && d < 66 ? 2 : 0; if (lv && d + (lv === 2 ? 0 : 20) < wd) { wd = d + (lv === 2 ? 0 : 20); want = [s, lv]; }
    }
    if (want && !cbusy) carveSec(...want).catch((e) => { console.warn('針葉島雕断崖出错', e); want[0].bad = true; cbusy = false; }); if (ch && ctx.dirty) ctx.dirty(); return !!want || cbusy;
  }
  function cellsTick(P) {
    let ch = false, want = null, wd = MAKE; for (const c of cells) { const d = hypot(max(0, abs(P.x - c.x) - CELL / 2), max(0, abs(P.z - c.z) - CELL / 2)), on = !!c.fi && d < (c.on ? SHOW + 5 : SHOW); if (on !== c.on) { c.on = on; LF.show(c.fi, on); if (c.pc !== undefined) pile.show(c.pc, !on); ch = true; } if (!c.fi && c.L.length + c.T.length && d < wd) { wd = d; want = c; } }
    uFT.value = performance.now() / 1000 % 3600; const cw = secsTick(P); info.todo = !!want || cw || busy; if (want && !busy) carve(want).catch((e) => { console.warn('針葉島雕石头出错', e); want.L = []; want.T = []; busy = false; }); if (ch && ctx.dirty) ctx.dirty();
  }
  return {
    solids,
    deck(x, z) { const [s, t] = toL(x, z); if (hypot(s - STACK.s, t - STACK.t) < STACK.r - 0.15) return STACK.y; return onSlab(s, t) ? LOOK.y : null; },
    update(dt, t, d) { void dt; void t; if (!near) return; const on = d < (nOn ? 780 : 740); if (on !== nOn) { nOn = on; LF.show(near, on); pile.all(on); if (on) for (const c of cells) if (c.fi) LF.show(c.fi, c.on); if (on) for (const s of secs) { for (const k of [1, 2]) part(s, k, k === s.st); if (s.fm) LF.show(s.fm, s.st === 1 || s.st === 2); } LF.show(far, !on); if (ctx.dirty) ctx.dirty(); } const w = d > (wide ? 300 : 330); if (w !== wide) { wide = w; for (const m of near.children) if (!m.userData.lfClone && m.userData.all) LF.range(m, 0, w ? m.userData.cut : m.userData.all); } if (on && !lo && ctx.camera) cellsTick(ctx.camera.position); if (on && ctx.camera) pile.tick(); if (!on) info.todo = false; },   // 离岛 300 米外不画一米以下的小石头
  };
}
