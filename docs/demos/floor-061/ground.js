// 第 61 层 地面这一包（2026-12-20 层主拿第 41 层比：「路面像瓷砖、树是多面球、人是方块」）
//   · 岛上原来的树：按格子分块（以前整岛合在一个 InstancedMesh 里，背后、画面外的树也一直画），远处的换成面数少的替身
//   · 路面、铺石板的地面、广场：浅色花岗岩大石板 + 卵石（共用的 CC0 贴图 floor-001/textures/pbr/cobble_*，只引用、不复制）
//   · 行人的模型（低面数的圆柱、圆球，不是方块）
// 随机数一律用 rng(自己的种子)；不动 layout.js 的输出。
import * as THREE from 'three';
import { rng } from './layout.js';
import { fadeGLSL } from './props.js';
import { NZ_U, NZ_GLSL } from './noise.js';

// ================= 树 =================
// 树旁边的墙（2026-12-23：以前墙外那棵树的叶子穿过矮墙，从墙顶、墙面、墙脚冒到路这边 → 现在碰到墙的叶片往树干那边收）
//   w＝terrace.js 的石墙网格（挡土墙、矮墙）。far(x, z, r)＝树干在 (x, z)、r 米内「背对着树的墙面和墙顶」（叶子从这种面冒出来就是穿墙；从墙顶上面垂过去的不碰到它，不算）
//   pick(F, 盒子)＝只留碰得到那一盒的墙面；hit(F, p, q)＝从 p 到 q 这一段最先碰到哪里（0～1，没碰到＝2）；cut(F, Q)＝凸多边形 Q 有没有切到墙
export function treeWalls(w) {
  const P = w.pos, I = w.idx, C = 4, cell = new Map(), seen = new Int32Array(I.length / 3); let run = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, i1 = Math.floor(Math.max(P[a], P[b], P[c]) / C), j0 = Math.floor(Math.min(P[a + 2], P[b + 2], P[c + 2]) / C), j1 = Math.floor(Math.max(P[a + 2], P[b + 2], P[c + 2]) / C);
    for (let i = Math.floor(Math.min(P[a], P[b], P[c]) / C); i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j, l = cell.get(k); if (l) l.push(t); else cell.set(k, [t]); }
  }
  // 一段 p→q 碰到三角形 T（从第 o 个数起 9 个）：回 0～1，没碰到＝2
  const seg = (T, o, px, py, pz, qx, qy, qz) => {
    const dx = qx - px, dy = qy - py, dz = qz - pz, ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2], bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2];
    const hx = dy * bz - dz * by, hy = dz * bx - dx * bz, hz = dx * by - dy * bx, d = ax * hx + ay * hy + az * hz; if (Math.abs(d) < 1e-12) return 2;
    const sx = px - T[o], sy = py - T[o + 1], sz = pz - T[o + 2], u = (sx * hx + sy * hy + sz * hz) / d; if (u < 0 || u > 1) return 2;
    const gx = sy * az - sz * ay, gy = sz * ax - sx * az, gz = sx * ay - sy * ax, v = (dx * gx + dy * gy + dz * gz) / d; if (v < 0 || u + v > 1) return 2;
    const t = (bx * gx + by * gy + bz * gz) / d; return t >= 0 && t <= 1 ? t : 2;
  };
  const far = (x, z, r) => {
    const T = []; let near = 1e9; run++;
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const t of cell.get(i * 65536 + j) || []) {
      if (seen[t / 3] === run) continue; seen[t / 3] = run;
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny <= 0.5 * Math.hypot(nx, ny, nz) && (P[a] - x) * nx + (P[a + 2] - z) * nz <= 0) continue;
      let d = 1e9; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const ex = P[q] - P[p], ez = P[q + 2] - P[p + 2], f = Math.min(1, Math.max(0, ((x - P[p]) * ex + (z - P[p + 2]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(P[p] + ex * f - x, P[p + 2] + ez * f - z)); }
      if (d > r) continue; near = Math.min(near, d); T.push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
    }
    return T.length ? { T, near } : null;   // near＝最近的那面离树干几米：比它近的叶子不用查
  };
  // F 里面碰得到 E 这一盒（[[x0, x1], [y0, y1], [z0, z1]]）的那几片；一片都没有＝null
  const pick = ({ T, near }, [[x0, x1], [y0, y1], [z0, z1]]) => {
    const R = []; for (let o = 0; o < T.length; o += 9) if ((T[o] <= x1 || T[o + 3] <= x1 || T[o + 6] <= x1) && (T[o] >= x0 || T[o + 3] >= x0 || T[o + 6] >= x0) && (T[o + 2] <= z1 || T[o + 5] <= z1 || T[o + 8] <= z1) && (T[o + 2] >= z0 || T[o + 5] >= z0 || T[o + 8] >= z0) && (T[o + 1] <= y1 || T[o + 4] <= y1 || T[o + 7] <= y1) && (T[o + 1] >= y0 || T[o + 4] >= y0 || T[o + 7] >= y0)) for (let i = 0; i < 9; i++) R.push(T[o + i]);
    return R.length ? { T: R, near } : null;
  };
  const hit = ({ T }, p, q) => { let m = 2; for (let o = 0; o < T.length; o += 9) { const t = seg(T, o, p[0], p[1], p[2], q[0], q[1], q[2]); if (t < m) m = t; } return m; };
  const cut = ({ T }, Q) => {
    const n = Q.length; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const p of Q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
    for (let o = 0; o < T.length; o += 9) {
      if (Math.max(T[o], T[o + 3], T[o + 6]) < x0 || Math.min(T[o], T[o + 3], T[o + 6]) > x1 || Math.max(T[o + 2], T[o + 5], T[o + 8]) < z0 || Math.min(T[o + 2], T[o + 5], T[o + 8]) > z1 || Math.max(T[o + 1], T[o + 4], T[o + 7]) < y0 || Math.min(T[o + 1], T[o + 4], T[o + 7]) > y1) continue;
      for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n]; if (seg(T, o, p[0], p[1], p[2], q[0], q[1], q[2]) <= 1) return true; }
      for (let i = 2; i < n; i++) { const F = [...Q[0], ...Q[i - 1], ...Q[i]]; for (let e = 0; e < 3; e++) { const a = o + e * 3, b = o + ((e + 1) % 3) * 3; if (seg(F, 0, T[a], T[a + 1], T[a + 2], T[b], T[b + 1], T[b + 2]) <= 1) return true; } }
    }
    return false;
  };
  // (x, z) 离最近的石墙几米（只找 r 米内）；穿过这一点的墙＝0
  const dist = (x, z, r) => {
    let d = r; run++;
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const t of cell.get(i * 65536 + j) || []) {
      if (seen[t / 3] === run) continue; seen[t / 3] = run; const V = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3]; let pos = 0, neg = 0;
      for (let q = 0; q < 3; q++) { const a = V[q], b = V[(q + 1) % 3], ex = P[b] - P[a], ez = P[b + 2] - P[a + 2], f = Math.min(1, Math.max(0, ((x - P[a]) * ex + (z - P[a + 2]) * ez) / (ex * ex + ez * ez || 1))), c = ex * (z - P[a + 2]) - ez * (x - P[a]); if (c > 0) pos++; else neg++; d = Math.min(d, Math.hypot(P[a] + ex * f - x, P[a + 2] + ez * f - z)); }
      if (!pos || !neg) return 0;
    }
    return d;
  };
  return { far, pick, hit, cut, dist };
}

// ================= 路面、铺石板的地面 =================
// 以前：0.62 × 0.42 m 一样大的小砖、每块只差一点深浅、缝是一条暗线——白天近看像浴室瓷砖。
// 现在（学第 41 层的「石灰岩大石板 + 嵌石带」，颜色照赛尔姆堡的白花岗岩）：
//   · 大石板：一排排错缝、每排错开多少不一样；每块有深浅差，边上一圈倒角（法线真的斜过去：太阳照过来一边亮一边暗），少数几块有裂纹
//   · 卵石：项目共用的 CC0 贴图 cobble_diff / cobble_nor（floor-001/textures/pbr，只引用不复制）。贴图本身是深褐色石头、浅色砂缝，
//     所以只拿它的明暗（石头照底色、缝压暗）和凹凸，颜色照我们自己的浅灰花岗岩
//   · 主街：中间一条大石板、两侧各一条蓝灰嵌石带、每 12 m 一个蓝石金边的菱形嵌片；嵌石带外面是卵石车道；再外面排水沟（压暗）、路缘石、人行道（方石板）
//   · 横街、台阶巷：小一号的卵石 + 两边一排边石；陡的地方画出一级级台阶（踏面亮、踢面暗）。湖滨街、天阶：大石板 + 蓝灰边带
//   · 都照世界座标再盖一层大块色差、污斑、细颗粒；离远了（一个像素盖过一块石头）细节换成平均深浅，不闪烁
// 用法（map.js 的 addPaving / addGroundDetail）：uniforms 并进 U；片元着色器 #include <common> 后面接 FRAG，
//   #include <color_fragment> 后面接 ROAD（道路；要有 varying vec4 vRoad＝沿路几米、离中线几米、哪种路、坡度）或 terrain(世界座标, 几成是石板)，
//   #include <normal_fragment_maps> 换成 NORMAL
// 路面、铺石板的地面：2026-12-24 搬到 pave.js 重做
