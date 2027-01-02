// 第 61 层：把路「挖平」、做真的梯级（2026-12-21）
// 以前：路面是一条贴着山坡铺的带子（每个点各自照地面高），山坡往一边斜，路就跟着往一边歪（量到 3 m 宽的巷子左右差 7.4 m）；
//   陡的地方只是斜坡、梯级是画上去的；地面网格一格 4.2 m，路边的石板是一个个尖三角。
// 现在（这个文件不碰 three.js，node 也能跑，方便检查）：
//   1) 每条路重新取样（0.5 m 一个点）、沿路的高度修顺；横着完全放平。转弯超过约 70 度的地方断开，做一块平的转角平台
//   2) 2026-12-22 全部重做：地面、路旁铺地、路面是一整张切开的网（groundmesh.js），交界处高度不一样就立实心石墙；
//      给 layout.js 的 islandH 挂一个钩子：路面里＝路面高 − 0.35（别的文件一直这样约定），路外＝真正看到的地面
//   3) 沿路坡度超过 STEP_G 的那几段做成真的一级级石阶（踏面平、踢面直，一级约 16.5 cm）
//   4) 房子压到路面里的：把房子朝路那边削薄（削太多就拿掉）
//   5) 房子重新「落地」：一楼地板对齐门口那条路的路面（以前对齐最高那个墙角：路在坡下那边时，朝街那面只有地下室的窗、没有门）
import { frontButts } from './abbeybase.js';
import { inCity, setTerrace, islandH0, islandH, WG, UG, CG, castleLocal, abbeyDist, CASTLE } from './layout.js';
import { buildPartition, chainSegs, smoothLine, thin, extrude } from './groundmesh.js';   // 2026-12-22 地面和路一整张网

const H2 = (a, b) => Math.sqrt(a * a + b * b);   // 2026-12-24：Math.hypot 慢好几倍
const boxOf = (P) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { if (p[0] < a) a = p[0]; if (p[0] > b) b = p[0]; if (p[1] < c) c = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };   // 一条路的外框
const boxFar = (q, x, z, r) => x < q[0] - r || x > q[1] + r || z < q[2] - r || z > q[3] + r;   // 整条路都在 r 米外
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const KIND_ID = { avenue: 0, street: 1, lakeside: 2, stair: 3, grandstair: 4 };   // 跟 map.js / ground.js 的路面花纹一样
const KIND_COL = { avenue: [0xD9, 0xD4, 0xCA], street: [0xCF, 0xCA, 0xC0], lakeside: [0xD6, 0xD0, 0xC5], stair: [0xC9, 0xC4, 0xBA], grandstair: [0xDC, 0xD7, 0xCE] };
const LIFT = [0.04, 0.01, 0.02, 0, 0.03];   // 路口大路盖小路（跟以前一样）
const PRIO = (rd) => (rd.kind === 'avenue' ? 0 : rd.kind === 'grandstair' ? 1 : rd.kind === 'lakeside' ? 2 : rd.kind === 'street' ? 3 : rd.lane ? 4 : 5);
export const TP = {
  DS: 0.5,        // 沿路取样间隔
  SINK: 0.35,     // 路面比底下的地面高多少
  RISE: 0.165,    // 一级梯级多高
  STEP_G: 0.14,   // 沿路坡度超过这个（约 8 度）就做梯级
  REACH: 12.0,    // 路管到路边外多远（铺地 + 房子前加宽 + 缓坡接回山坡）
};

// 取样点放进 4 米一格的格子（跟下面 addToIndex 同一个先后，只是一次排好、快十几倍）：读存档的时候用
function sampleGrid(SV, SB, REACH) {
  const { SX, SZ } = SV.S, RL = SV.RD.filter((R) => !R.skip), cnt = new Map(), each = (f) => { for (const R of RL) { const rr = R.half + REACH; for (let i = R.i0; i < R.i1; i += 2) { const x0 = Math.floor((SX[i] - rr) / SB), x1 = Math.floor((SX[i] + rr) / SB), z0 = Math.floor((SZ[i] - rr) / SB), z1 = Math.floor((SZ[i] + rr) / SB); for (let a = x0; a <= x1; a++) f(a * 16384 + z0, z1 - z0 + 1, i); } } };
  let lo = Infinity, hi = -Infinity; each((k, n) => { if (k < lo) lo = k; if (k + n > hi) hi = k + n; }); const C = new Int32Array(hi - lo + 1); each((k, n) => { for (let q = k - lo, e = q + n; q < e; q++) C[q]++; });
  let s = 0; const at = new Int32Array(C.length); for (let q = 0; q < C.length; q++) { at[q] = s; s += C[q]; } const L = new Int32Array(s), w = at.slice(); each((k, n, i) => { for (let q = k - lo, e = q + n; q < e; q++) L[w[q]++] = i; }); void cnt;
  return { get: (k) => { const q = k - lo; return q >= 0 && q < C.length && C[q] ? L.subarray(at[q], at[q] + C[q]) : undefined; } };
}
// SV＝先算好的存档（bake.js；save() 交出去的那份）：有就跳过下面全部「算」的部分，只把结果放回来。🔴 改动哪一段「算」都要重存（step.sh / merge.sh 会自己跑）
export function buildTerrace(lay, lazyMesh = false, SV = null) {   // lazyMesh：先不做网格，叫的人自己接着叫 remesh(门口开口)
  const { DS, SINK, RISE, STEP_G, REACH } = TP;
  const runs = [], wallLines = [];   // wallLines：每一道挡土墙的线 [[x, z], …]
  const stats = SV ? SV.stats : { shrunk: 0, removed: 0, corners: 0, steps: 0, stairRuns: 0, ramps: 0, parapet: 0, reground: 0, doorsDown: 0 };
  if (!SV) {   // ======== 从这里到「1) 每条路重新取样」前面：有存档就不用算 ========

  // ---------- 0a) 之字形石阶：收成一条顺着往上的石阶 ----------
  // 以前（L01「山路」）：3 m 宽的石阶每 5~8 m 折返一次，两段之间比路还窄、叠在一起，从上面看是一团白线。
  //   现在有真的梯级了，直接往上走（最陡约 35 度，圣托里尼那种）比来回折更像真的。做法：整条路照前后各约 7 m 的平均位置收拢（头尾不动）
  {
    const cornersOf = (P) => { let n = 0; for (let k = 1; k < P.length - 1; k++) { const ax = P[k][0] - P[k - 1][0], az = P[k][1] - P[k - 1][1], bx = P[k + 1][0] - P[k][0], bz = P[k + 1][1] - P[k][1]; if ((ax * bx + az * bz) / ((H2(ax, az) * H2(bx, bz)) || 1) < 0.34) n++; } return n; };
    for (let ri = lay.roads.length - 1; ri >= 0; ri--) {
      const rd = lay.roads[ri]; if (rd.kind !== 'stair') continue;
      let P = rd.pts.map((p) => [p[0], p[1]]);
      for (let pass = 0; pass < 3 && cornersOf(P) > 0; pass++) {
        const cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + H2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
        const L = cum[cum.length - 1], Q = P.map((p) => [p[0], p[1]]);
        for (let k = 1; k < P.length - 1; k++) {
          const w = Math.min(7, cum[k], L - cum[k]); let sx = 0, sz = 0, n = 0;
          for (let j = 0; j < P.length; j++) if (Math.abs(cum[j] - cum[k]) <= w) { sx += P[j][0]; sz += P[j][1]; n++; }
          Q[k][0] = sx / n; Q[k][1] = sz / n;
        }
        P = Q.filter((p, k) => k === 0 || H2(p[0] - Q[k - 1][0], p[1] - Q[k - 1][1]) > 0.02);
        if (pass === 0) stats.unzig = (stats.unzig || 0) + 1;
      }
      // 头尾 3 m 内的点拿掉：直直接到上下那两条街（以前最后一小段会拐一个急弯）
      if (!rd.lane && P.length > 3) {
        const cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + H2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
        const L = cum[cum.length - 1];
        if (L > 9) P = P.filter((p, k) => k === 0 || k === P.length - 1 || (cum[k] >= 3 && cum[k] <= L - 3));
      }
      // 太陡的（整条平均超过约 39 度，或有 4 m 长的一段超过 45 度）不合理：拿掉
      let len = 0; for (let k = 1; k < P.length; k++) len += H2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
      const climb = Math.abs(islandH0(P[P.length - 1][0], P[P.length - 1][1]) - islandH0(P[0][0], P[0][1]));
      let worst = 0;
      for (let k = 0; k < P.length; k++) { let j = k, d = 0; while (j < P.length - 1 && d < 4) { d += H2(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]); j++; } if (d >= 4) worst = Math.max(worst, Math.abs(islandH0(P[j][0], P[j][1]) - islandH0(P[k][0], P[k][1])) / d); }
      if (!rd.keep && !rd.lane && (climb / (len || 1) > 0.8 || worst > 1.0)) { lay.roads.splice(ri, 1); stats.dropped = (stats.dropped || 0) + 1; continue; }
      rd.pts = P;
    }
  }

  // ---------- 0a2) 大街不要一段宽一段窄（2026-12-22）----------
  // 以前同一条等高线上的街，碰到陡一点的地方就换成 3 m 小巷、过了又变回 7 m，像一串瓶子。
  //   两头都接着同一种大街的小巷：升级成那种街；再把头尾相接的几段接成一整条（路面的石头从头铺到尾，中间没有接缝）
  stats.laneUp = 0; stats.merged = 0;
  const joinStreets = (tol) => {
    const same = (a, b) => H2(a[0] - b[0], a[1] - b[1]) < tol, big = (o) => o.kind === 'lakeside' || o.kind === 'street', tail = (o) => o.pts[o.pts.length - 1];
    const wide = (p, self) => lay.roads.find((o) => o !== self && big(o) && (same(o.pts[0], p) || same(tail(o), p)));
    for (const rd of lay.roads) {
      if (!rd.lane) continue; const A = wide(rd.pts[0], rd), B = wide(tail(rd), rd); if (!A || !B || A.kind !== B.kind) continue;
      rd.up = true; rd.kind = A.kind; rd.width = A.width; rd.lane = false; stats.laneUp++;
    }
    const dir = (p, q) => { const l = H2(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    for (let again = true; again;) {
      again = false;
      for (const A of lay.roads) {
        if (!big(A)) continue; const e = tail(A), B = lay.roads.find((o) => o !== A && o.kind === A.kind && o.width === A.width && (same(o.pts[0], e) || same(tail(o), e))); if (!B) continue;
        const Q = same(B.pts[0], e) ? B.pts : B.pts.slice().reverse(), u = dir(A.pts[A.pts.length - 2], e), v = dir(Q[0], Q[1]); if (u[0] * v[0] + u[1] * v[1] < 0.3) continue;
        A.pts = (tol > 1 && A.pts.length > 2 ? A.pts.slice(0, -1) : A.pts).concat(tol > 1 && Q.length > 2 ? [[(Q[0][0] + e[0]) / 2, (Q[0][1] + e[1]) / 2], ...Q.slice(1)] : Q.slice(1)); if (B.keep) A.keep = true;
        if (A.dead || B.dead) { const r = same(B.pts[0], e); A.dead = [!!(A.dead && A.dead[0]), !!(B.dead && B.dead[r ? 1 : 0])]; }
        lay.roads.splice(lay.roads.indexOf(B), 1); stats.merged++; again = true; break;
      }
      // A 的尾巴接完了，头那边由别人的尾巴来接；两条都是头对头的：把一条倒过来
      if (!again) for (const A of lay.roads) {
        if (!big(A)) continue; const h = A.pts[0], B = lay.roads.find((o) => o !== A && o.kind === A.kind && o.width === A.width && same(o.pts[0], h)); if (!B) continue;
        const u = dir(A.pts[1], h), v = dir(B.pts[0], B.pts[1]); if (u[0] * v[0] + u[1] * v[1] < 0.3) continue; A.pts = A.pts.slice().reverse(); if (A.dead) A.dead = [A.dead[1], A.dead[0]]; again = true; break;
      }
    }
  };
  joinStreets(0.4);

  // ---------- 0b) 断头路（2026-12-21）----------
  // 路的一头 1.5 m 内没有别的路＝断头。离别的路 8 m 内、接过去不太陡：直接接上；
  //   上下街之间的石阶接不上的：拿掉（通不到地方）；不到 16 m 的小断头：拿掉；剩下的长街尽头记下来（rd.dead），后面做一个小圆场收尾
  {
    const SPECIAL = [[WG.x, WG.z], [UG.x, UG.z], [CG.x, CG.z]];
    const nearOther = (x, z, self) => {   // 最近的别的路：[离路边多远, 最近那点 x, z]
      let best = [1e9, 0, 0];
      for (const o of lay.roads) {
        if (o === self) continue;
        for (let k = 1; k < o.pts.length; k++) {
          const p = o.pts[k - 1], q = o.pts[k], vx = q[0] - p[0], vz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * vx + (z - p[1]) * vz) / (vx * vx + vz * vz || 1)));
          const nx = p[0] + vx * t, nz = p[1] + vz * t, d = H2(x - nx, z - nz) - o.width / 2;
          if (d < best[0]) best = [d, nx, nz];
        }
      }
      return best;
    };
    const lenOf = (rd) => { let L = 0; for (let k = 1; k < rd.pts.length; k++) L += H2(rd.pts[k][0] - rd.pts[k - 1][0], rd.pts[k][1] - rd.pts[k - 1][1]); return L; };
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (let ri = lay.roads.length - 1; ri >= 0; ri--) {
        const rd = lay.roads[ri]; if (rd.kind === 'avenue' || rd.kind === 'grandstair') continue;
        rd.dead = [false, false];
        let drop = false;
        for (const e of [0, 1]) {
          const p = e ? rd.pts[rd.pts.length - 1] : rd.pts[0];
          if (SPECIAL.some(([x, z]) => H2(p[0] - x, p[1] - z) < 20)) continue;
          const [gap, nx, nz] = nearOther(p[0], p[1], rd);
          if (gap <= 1.5) continue;
          const d = H2(nx - p[0], nz - p[1]);
          // 接过去的点就在自己另一头旁边、或者要往回折（> 120 度）：不接（2026-12-21 道路拍照检查：两条巷子尾巴接回自己的起点，变成原路折返 / 小三角圈）
          const o = e ? rd.pts[0] : rd.pts[rd.pts.length - 1], pq = e ? rd.pts[rd.pts.length - 2] : rd.pts[1];
          const back = pq ? ((p[0] - pq[0]) * (nx - p[0]) + (p[1] - pq[1]) * (nz - p[1])) / ((H2(p[0] - pq[0], p[1] - pq[1]) * d) || 1) : 1;
          if (gap <= 8 && H2(nx - o[0], nz - o[1]) > 4 && back > -0.5 && Math.abs(islandH0(nx, nz) - islandH0(p[0], p[1])) / (d || 1) <= 0.7) { if (e) rd.pts.push([nx, nz]); else rd.pts.unshift([nx, nz]); stats.linked = (stats.linked || 0) + 1; changed = true; continue; }
          rd.dead[e] = true;
          if ((rd.kind === 'stair' && !rd.lane) || lenOf(rd) < 16) drop = true;
        }
        if (drop && !rd.keep) { lay.roads.splice(ri, 1); stats.deadDropped = (stats.deadDropped || 0) + 1; changed = true; }
      }
      if (!changed) break;
    }
    // 2026-12-22：剩下的断头路再收拾一遍（石板走到草坡上突然没了，看着像没修完）
    //   ① 往前 45 m 内有别的路、中间没有房子和城墙、不太陡：直直接过去（两条断头对着的就连成一条）
    //   ② 接不上的：退回到最后一栋只靠它的房子门前；一栋都没有就退到最近的路口（只多留一点，让接在街尾的石阶口完整）
    //   ③ 退完只剩一小截、或者两头都断的孤零零一段：整条拿掉
    {
      const boxD = (h, x, z) => { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z, u = Math.abs(dx * c + dz * s) - h.w / 2, v = Math.abs(-dx * s + dz * c) - h.d / 2; return H2(Math.max(u, 0), Math.max(v, 0)) + Math.min(0, Math.max(u, v)); };
      const segD = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); return H2(a[0] + vx * t - x, a[1] + vz * t - z); };
      const dense = (rd) => { const Q = [rd.pts[0].slice(0, 2)]; for (let k = 1; k < rd.pts.length; k++) { const a = rd.pts[k - 1], b = rd.pts[k], n = Math.max(1, Math.round(H2(b[0] - a[0], b[1] - a[1]) / 0.5)); for (let j = 1; j <= n; j++) Q.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); } return Q; };
      const clearLine = (x0, z0, x1, z1, half) => {   // 这条直线上铺路行不行
        const d = H2(x1 - x0, z1 - z0), y0 = islandH0(x0, z0), y1 = islandH0(x1, z1);
        for (let q = 0; q <= d; q += 0.7) {
          const f = q / d, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; if (Math.abs(islandH0(x, z) - y0 - (y1 - y0) * f) > 2.2) return false;
          for (const h of lay.houses) if (Math.abs(h.x - x) < 24 && Math.abs(h.z - z) < 24 && boxD(h, x, z) < half + 0.4) return false;
          for (const t of lay.towers || []) if (H2(t.x - x, t.z - z) < t.r + half + 0.6) return false;
          for (const w of lay.wall || []) if (segD(x, z, w.a, w.b) < half + 1.6) return false;
        }
        return true;
      };
      const BB = new Map(), setD = (rd) => { const Q = dense(rd); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of Q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } D.set(rd, Q); BB.set(rd, [x0, x1, z0, z1]); };
      const far = (rd, x, z, r) => { const b = BB.get(rd); return x < b[0] - r || x > b[1] + r || z < b[2] - r || z > b[3] + r; };   // 这条路整条都在 r 米外
      const D = new Map(); for (const rd of lay.roads) setD(rd);
      const isDead = (rd, e) => rd.dead && rd.dead[e] && rd.kind !== 'avenue' && rd.kind !== 'grandstair';
      const deadPt = (x, z, self) => lay.roads.some((o) => o !== self && [0, 1].some((e) => { const q = e ? o.pts[o.pts.length - 1] : o.pts[0]; return isDead(o, e) && H2(q[0] - x, q[1] - z) < 0.3; }));
      // ① 接
      stats.deadLinked = 0;
      for (const rd of lay.roads) for (const e of [0, 1]) {
        if (!isDead(rd, e)) continue; const Q = D.get(rd), n = Q.length, p = e ? Q[n - 1] : Q[0], b = e ? Q[Math.max(0, n - 7)] : Q[Math.min(n - 1, 6)], l = H2(p[0] - b[0], p[1] - b[1]) || 1, tx = (p[0] - b[0]) / l, tz = (p[1] - b[1]) / l, half = rd.width / 2, y = islandH0(p[0], p[1]);
        let best = null; const cand = [];
        for (const o of lay.roads) {
          if (o === rd || o.kind === 'avenue' || o.kind === 'grandstair' || far(o, p[0], p[1], 45)) continue;
          for (const q of D.get(o)) {
            const dx = q[0] - p[0], dz = q[1] - p[1], d = H2(dx, dz); if (d > 45 || d < 1) continue; const f = (dx * tx + dz * tz) / d, g = Math.abs(islandH0(q[0], q[1]) - y) / Math.max(1, d - o.width / 2);
            const lim = rd.kind === 'stair' ? 0.5 : 0.36; if (f < 0.6 || g > lim) continue; const sc = d * (1.7 - f) * (1 + g) * (deadPt(q[0], q[1], rd) ? 0.6 : 1); cand.push({ sc, q, o, dx, dz, d });
          }
        }
        cand.sort((A, B) => A.sc - B.sc);
        {
          for (const { sc, q, o, dx, dz, d } of cand) {
            // 斜着贴上去的不要（跟对方差不到 35 度、又不是头对头）；半路上离别的路太近也不要
            const E = D.get(o), qi = E.indexOf(q), u = E[Math.max(0, qi - 3)], v = E[Math.min(E.length - 1, qi + 3)], ul = H2(v[0] - u[0], v[1] - u[1]) || 1, ends = qi < 3 || qi > E.length - 4;
            if (!ends && Math.abs((dx * (v[0] - u[0]) + dz * (v[1] - u[1])) / (d * ul)) > 0.82) continue;
            let hug = false; for (const w of lay.roads) { if (w === rd || hug || far(w, p[0], p[1], 52)) continue; for (const t of D.get(w)) { const f2 = ((t[0] - p[0]) * dx + (t[1] - p[1]) * dz) / (d * d); if (f2 < 0.1 || f2 > 1 || (w === o && d * (1 - f2) < 9)) continue; if (H2(p[0] + dx * f2 - t[0], p[1] + dz * f2 - t[1]) < half + w.width / 2 + 1.2) { hug = true; break; } } }
            if (hug) continue;
            // 接在对方半路上的：先走到路口正前方，再垂直接上去（斜着插进街里，楼梯脚会一边长一边短、露出一截截侧面）
            let via = null;
            if (!ends) { const nx = -(v[1] - u[1]) / ul, nz = (v[0] - u[0]) / ul, sd = dx * nx + dz * nz > 0 ? -1 : 1, k = o.width / 2 + 5.5; via = [q[0] + nx * k * sd, q[1] + nz * k * sd]; if (H2(via[0] - p[0], via[1] - p[1]) < 3 || !clearLine(p[0], p[1], via[0], via[1], half) || !clearLine(via[0], via[1], q[0], q[1], half)) continue; }
            else if (!clearLine(p[0], p[1], q[0], q[1], half)) continue;
            best = { sc, q, o, via }; break;
          }
        }
        if (!best) continue;
        const q = [best.q[0], best.q[1]]; const add = best.via ? [best.via, q] : [q]; for (const r of add) if (e) rd.pts.push(r); else rd.pts.unshift(r);
        rd.dead[e] = false; setD(rd); stats.deadLinked++; (stats.deadLinks || (stats.deadLinks = [])).push([p, q, best.o.kind].flat().map((v) => (typeof v === 'number' ? Math.round(v) : v)).join(','));
        const O = best.o; for (const e2 of [0, 1]) { const r = e2 ? O.pts[O.pts.length - 1] : O.pts[0]; if (O.dead && O.dead[e2] && H2(r[0] - q[0], r[1] - q[1]) < 1) O.dead[e2] = false; }   // 对方那头也不再是断头
      }
      // ② 剪短 ③ 拿掉
      stats.deadCut = 0; stats.deadGone = 0;
      for (let pass = 0; pass < 2; pass++) {
      if (pass) for (const rd of lay.roads) { if (rd.kind === 'avenue' || rd.kind === 'grandstair') continue; for (const e of [0, 1]) { const p = e ? rd.pts[rd.pts.length - 1] : rd.pts[0]; rd.dead[e] = !SPECIAL.some(([x, z]) => H2(p[0] - x, p[1] - z) < 20) && nearOther(p[0], p[1], rd)[0] > 1.5; } }   // 拿掉几条以后，原来接着它们的那头也成了断头
      for (let ri = lay.roads.length - 1; ri >= 0; ri--) {
        const rd = lay.roads[ri]; if (rd.keep) continue;
        for (const e of [0, 1]) {
          if (!isDead(rd, e)) continue; let Q = D.get(rd); if (e) Q = Q.slice().reverse(); const half = rd.width / 2, n = Q.length;   // Q[0]＝断头那一点
          let m = n, J = null;   // 从断头往回走，碰到第一条别的路
          for (let i = 0; i < n && !J; i++) for (const o of lay.roads) { if (o === rd || far(o, Q[i][0], Q[i][1], 9)) continue; for (const q of D.get(o)) if (H2(q[0] - Q[i][0], q[1] - Q[i][1]) < o.width / 2 + half) { J = o; m = i; break; } if (J) break; }
          let need = -1;   // 只靠这一段的房子：最靠外的那栋在哪（离别的路、离这条路剩下的部分都超过 5 m）
          for (const h of lay.houses) {
            if (Math.abs(h.x - Q[0][0]) > 220 || Math.abs(h.z - Q[0][1]) > 220) continue; let first = -1, own = 1e9; for (let i = 0; i < m; i++) { if (Math.abs(Q[i][0] - h.x) > 24 || Math.abs(Q[i][1] - h.z) > 24) continue; const d = boxD(h, Q[i][0], Q[i][1]) - half; if (d < own) { own = d; first = i; } } if (own > 3.5) continue;
            let other = 1e9; for (let i = m; i < n; i += 2) other = Math.min(other, boxD(h, Q[i][0], Q[i][1]) - half); for (const o of lay.roads) if (o !== rd && !far(o, h.x, h.z, 30)) for (const q of D.get(o)) if (Math.abs(q[0] - h.x) < 30 && Math.abs(q[1] - h.z) < 30) other = Math.min(other, boxD(h, q[0], q[1]) - o.width / 2);
            if (other > 5) need = need < 0 ? first : Math.min(need, first);
          }
          let cut = 0;
          if (need >= 0) cut = Math.max(0, need - 7);   // 过了那栋房子的门再留 3.5 m
          else if (J) {   // 退到路口：对方是街尾接过来的石阶 → 多留它半个宽 + 1.9 m；对方是穿过去的路 → 停在它的中线上
            const E = D.get(J), ends = [E[0], E[E.length - 1]]; let bi = m, bd = 1e9, kind = 1; for (let i = m; i < Math.min(n, m + 30); i++) for (const q of E) { const d = H2(q[0] - Q[i][0], q[1] - Q[i][1]); if (d < bd - 1e-6) { bd = d; bi = i; kind = ends.some((t) => H2(t[0] - q[0], t[1] - q[1]) < J.width / 2 + half + 0.5) ? 1 : 0; } }
            cut = Math.max(0, kind ? bi - Math.round((J.width / 2 + 1.9) * 2) : bi);
            if (!kind) rd.dead[e] = false;
          } else cut = n;
          if (cut < 6) continue;   // 剪不到 3 m：不动
          if (n - cut < 16 || (rd.dead[0] && rd.dead[1] && !J)) { lay.roads.splice(ri, 1); stats.deadGone++; break; }
          let K = Q.slice(cut); K = K.filter((p, i) => i === 0 || i === K.length - 1 || i % 4 === 0); if (e) K.reverse(); rd.pts = K; setD(rd); stats.deadCut++;
        }
      }
      }
    }
    stats.deadEnds = lay.roads.reduce((n, rd) => n + (rd.dead ? rd.dead.filter(Boolean).length : 0), 0);
  }

  joinStreets(5);   // 断头接上以后才连到大街的那几段

  // ---------- 0b4) 街角（2026-12-22）----------
  // 两条路在尽头相遇、拐个角：以前是一个方方的街尾，小路从它侧面伸出来。改成宽的那条顺着弧线弯过去，头对头接上窄的（宽窄由后面的渐变管）
  {
    const lenP = (P) => { let l = 0; for (let k = 1; k < P.length; k++) l += H2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); return l; };
    const cutAt = (P, d) => { let acc = 0; for (let k = 1; k < P.length; k++) { const l = H2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); if (acc + l >= d && l > 1e-6) { const t = (d - acc) / l; return [[P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t], ...P.slice(t > 0.999 ? k + 1 : k)]; } acc += l; } return null; };   // 从头上剪掉 d 米
    const distP = (x, z, P) => { let b = 1e9; { const q = P.bb || (P.bb = P.reduce((m, p) => [Math.min(m[0], p[0]), Math.max(m[1], p[0]), Math.min(m[2], p[1]), Math.max(m[3], p[1])], [1e9, -1e9, 1e9, -1e9])); if (x < q[0] - 12 || x > q[1] + 12 || z < q[2] - 12 || z > q[3] + 12) return 1e9; } for (let k = 1; k < P.length; k++) { const p = P[k - 1], q = P[k], vx = q[0] - p[0], vz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * vx + (z - p[1]) * vz) / (vx * vx + vz * vz || 1))); b = Math.min(b, H2(x - p[0] - vx * t, z - p[1] - vz * t)); } return b; };
    const boxD = (x, z) => { let b = 1e9; for (const h of lay.houses) { const dx = x - h.x, dz = z - h.z; if (Math.abs(dx) > 26 || Math.abs(dz) > 26) continue; const c = Math.cos(h.yaw), q = Math.sin(h.yaw), lx = Math.abs(dx * c + dz * q) - h.w / 2, lz = Math.abs(-dx * q + dz * c) - h.d / 2; b = Math.min(b, H2(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0)); } return b; };
    const from = (rd, e) => (e ? rd.pts.slice().reverse() : rd.pts.slice()), special = (rd) => rd.kind === 'avenue' || rd.kind === 'grandstair';
    // 路口外面多出来的一小截（不到 5 m、那头什么都没接）：剪到路口为止
    stats.stubs = 0;
    for (const rd of lay.roads) {
      if (special(rd)) continue;
      for (const e of [0, 1]) {
        const Q = from(rd, e); if (lenP(Q) < 14 || lay.roads.some((o) => o !== rd && distP(Q[0][0], Q[0][1], o.pts) < o.width / 2 + 0.3)) continue;
        let near1 = 1e9; for (const o of lay.roads) { if (o === rd) continue; for (const p of [o.pts[0], o.pts[o.pts.length - 1]]) { let acc = 0; for (let k = 1; k < Q.length && acc < 6; k++) { const a = Q[k - 1], b = Q[k], l = H2(b[0] - a[0], b[1] - a[1]) || 1e-9, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))); if (H2(p[0] - a[0] - (b[0] - a[0]) * t, p[1] - a[1] - (b[1] - a[1]) * t) < 1) near1 = Math.min(near1, acc + l * t); acc += l; } } }
        if (near1 < 0.3 || near1 > 5) continue; const N = cutAt(Q, near1); if (!N || N.length < 2) continue; rd.pts = e ? N.reverse() : N; if (rd.dead) rd.dead[e] = false; stats.stubs++;
      }
    }
    stats.bends = 0; stats.bendList = []; stats.bendSkip = []; lay.bendAt = [];   // bendAt＝每个弯在哪（下面算铺地用）
    for (let i = 0; i < lay.roads.length; i++) for (let j = i + 1; j < lay.roads.length; j++) {
      const X = lay.roads[i], Y = lay.roads[j]; if (special(X) || special(Y)) continue;
      for (const ex of [0, 1]) for (const ey of [0, 1]) {
        { const p = X.pts[ex ? X.pts.length - 1 : 0], q = Y.pts[ey ? Y.pts.length - 1 : 0]; if (Math.abs(p[0] - q[0]) > 3 || Math.abs(p[1] - q[1]) > 3) continue; }
        const swap = Y.width > X.width || (Y.width === X.width && X.kind === 'stair' && !X.lane && (Y.kind !== 'stair' || Y.lane)), A = swap ? Y : X, B = swap ? X : Y, ea = swap ? ey : ex, eb = swap ? ex : ey;
        const PA = from(A, ea), PB = from(B, eb); if (H2(PA[0][0] - PB[0][0], PA[0][1] - PB[0][1]) > 3) continue;
        const C = PB[0], la = lenP(PA), lb = lenP(PB); const why = (t) => stats.bendSkip.push([C[0].toFixed(0), C[1].toFixed(0), t].join(',')); if (la < 7 || lb < 6) { why('太短'); continue; }
        const a4 = cutAt(PA, Math.min(4, la * 0.5))[0], b4 = cutAt(PB, Math.min(4, lb * 0.5))[0], u = [a4[0] - C[0], a4[1] - C[1]], v = [b4[0] - C[0], b4[1] - C[1]], dot = (u[0] * v[0] + u[1] * v[1]) / ((H2(u[0], u[1]) * H2(v[0], v[1])) || 1);
        if (dot < -0.94 || dot > 0.88) { if (dot > 0) why('叠着 ' + dot.toFixed(2)); continue; }   // 本来就直的 / 几乎叠在一起的不动
        if (lay.roads.some((o) => o !== A && o !== B && distP(C[0], C[1], o.pts) < o.width / 2 + 1.2)) { why('第三条路'); continue; }   // 还有第三条路接在这里：归「圆头」管
        let done = false; const no = []; const tn = Math.tan(Math.acos(dot) / 2), climb = B.kind === 'stair' && !B.lane;
        const lu = H2(u[0], u[1]) || 1, lv = H2(v[0], v[1]) || 1; u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv;
        for (const r of [A.width / 2 + 2.2, A.width / 2 + 1.5, A.width / 2 + 0.9]) {   // 转弯半径（中线）：从大的试起
          const d = Math.max(1.6, r / tn); if (d > 11 || d > la * 0.45 || d > lb * 0.45) { no.push('不够长'); continue; }
          const QA = cutAt(PA, d), QB = cutAt(PB, d); if (!QA || !QB || QA.length < 2 || QB.length < 2) continue;
          if (climb) { const z = QB[QB.length - 1]; if (Math.abs(islandH0(z[0], z[1]) - islandH0(QB[0][0], QB[0][1])) / Math.max(1, lenP(QB) - 6) > 0.62) { no.push('太陡'); continue; } }
          const rr = d * tn, wl = H2(u[0] + v[0], u[1] + v[1]) || 1, cd = H2(rr, d), cx = C[0] + ((u[0] + v[0]) / wl) * cd, cz = C[1] + ((u[1] + v[1]) / wl) * cd, p = QA[0], q = QB[0], p0 = [C[0] + u[0] * d, C[1] + u[1] * d], q0 = [C[0] + v[0] * d, C[1] + v[1] * d];
          const g0 = Math.atan2(p0[1] - cz, p0[0] - cx); let dg = Math.atan2(q0[1] - cz, q0[0] - cx) - g0; while (dg > Math.PI) dg -= 2 * Math.PI; while (dg < -Math.PI) dg += 2 * Math.PI;
          const m = Math.max(4, Math.ceil((Math.abs(dg) * rr) / 0.6)), K = [];
          for (let k = 1; k <= m; k++) { const w = k / m, g = g0 + dg * w; K.push([cx + Math.cos(g) * rr + (p[0] - p0[0]) * (1 - w) + (q[0] - q0[0]) * w, cz + Math.sin(g) * rr + (p[1] - p0[1]) * (1 - w) + (q[1] - q0[1]) * w]); }
          if (K.some((c) => boxD(c[0], c[1]) < A.width / 2 - 0.9)) { no.push('撞房子'); continue; }
          const NA = [...K.slice().reverse(), ...QA]; A.pts = ea ? NA.reverse() : NA; B.pts = eb ? QB.reverse() : QB; stats.bends++; lay.bendAt.push([C[0], C[1]]); stats.bendList.push([C[0].toFixed(0), C[1].toFixed(0), dot.toFixed(2), d.toFixed(1), r.toFixed(1)].join(',')); done = true; break;
        }
        if (!done) why(dot.toFixed(2) + ' ' + no.join('/'));
      }
    }
  }

  // ---------- 0c) 转弯修圆（2026-12-22）：转弯半径不到半个路宽多一点的地方，里侧的路边会叠在一起、外侧会裂开 ----------
  //   每 0.5 m 取一点，太急的地方一点点抹圆，直到转得过来（头尾不动）。以前是断成两段、盖一块圆台
  for (const rd of lay.roads) {
    if (rd.kind === 'avenue' || rd.kind === 'grandstair' || rd.pts.length < 3) continue;
    const src = rd.pts, cum = [0]; for (let k = 1; k < src.length; k++) cum.push(cum[k - 1] + H2(src[k][0] - src[k - 1][0], src[k][1] - src[k - 1][1]));
    const L = cum[cum.length - 1], n = Math.max(2, Math.round(L / 0.5)); let P = [], k = 1;
    for (let j = 0; j <= n; j++) { const v = (L * j) / n; while (k < src.length - 1 && cum[k] < v) k++; const t = (v - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1); P.push([src[k - 1][0] + (src[k][0] - src[k - 1][0]) * t, src[k - 1][1] + (src[k][1] - src[k - 1][1]) * t]); }
    const minR = rd.width / 2 + 1.0; let bent = false;
    for (let pass = 0; pass < 400; pass++) {
      const m = new Uint8Array(P.length); let any = false;
      for (let i = 3; i < P.length - 3; i++) {
        const ax = P[i][0] - P[i - 3][0], az = P[i][1] - P[i - 3][1], bx = P[i + 3][0] - P[i][0], bz = P[i + 3][1] - P[i][1], la = H2(ax, az), lb = H2(bx, bz);
        const ang = Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / ((la * lb) || 1)))); if ((la + lb) / 2 / (ang || 1e-9) < minR) { any = true; for (let q = Math.max(1, i - 5); q <= Math.min(P.length - 2, i + 5); q++) m[q] = 1; }
      }
      if (!any) break; bent = true;
      const Q = P.map((p) => [p[0], p[1]]); for (let i = 1; i < P.length - 1; i++) if (m[i]) for (let c = 0; c < 2; c++) Q[i][c] = 0.25 * P[i - 1][c] + 0.5 * P[i][c] + 0.25 * P[i + 1][c]; P = Q;
    }
    if (bent) { rd.pts = P.filter((p, i) => i === 0 || i === P.length - 1 || (i % 2 === 0 && i < P.length - 2)); stats.rounded = (stats.rounded || 0) + 1; }
  }

  // ---------- 0d) 头尾重新对准（2026-12-22）：弯道修圆以后路会往旁边挪两三米，接在上面的石阶没跟着动，就从另一边戳出去一截（像跳水板）----------
  {
    const cross = (a, b, c, d) => { const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], k = rx * sz - rz * sx; if (Math.abs(k) < 1e-9) return -1; const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / k, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1; };
    const nearPt = (x, z, o) => { let b = [1e9, 0, 0]; for (let k = 1; k < o.pts.length; k++) { const p = o.pts[k - 1], q = o.pts[k], vx = q[0] - p[0], vz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * vx + (z - p[1]) * vz) / (vx * vx + vz * vz || 1))), nx = p[0] + vx * t, nz = p[1] + vz * t, d = H2(x - nx, z - nz); if (d < b[0]) b = [d, nx, nz]; } return b; };
    stats.snapCut = 0; stats.snapExt = 0; const BX = new Map(lay.roads.map((r) => [r, boxOf(r.pts)]));
    for (const rd of lay.roads) {
      if (rd.kind === 'avenue' || rd.kind === 'grandstair') continue;
      for (const e of [0, 1]) {
        if (rd.dead && rd.dead[e]) continue; let P = e ? rd.pts.slice().reverse() : rd.pts.slice();   // P[0]＝要对准的那一头
        const mid = (o, x, z) => { const E = o.pts, l = o.pts.length - 1; return H2(E[0][0] - x, E[0][1] - z) > 2.0 && H2(E[l][0] - x, E[l][1] - z) > 2.0; };
        // ① 戳过头：头上 6 m 以内穿过了别的路的中线，头又没有碰到第三条路 → 剪到中线
        let hit = null, acc = 0;
        for (let k = 1; k < P.length && acc < 6; k++) {
          const L = H2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
          for (const o of lay.roads) { if (o === rd || o.width < rd.width || boxFar(BX.get(o), P[k][0], P[k][1], L + 0.01)) continue; for (let q = 1; q < o.pts.length; q++) { const t = cross(P[k - 1], P[k], o.pts[q - 1], o.pts[q]); if (t < 0) continue; const x = P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, z = P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t, d = acc + L * t; if (d > 0.4 && d < 6 && mid(o, x, z)) hit = { o, k, x, z, d }; } }
          acc += L;
        }
        if (hit && !lay.roads.some((o) => o !== rd && o !== hit.o && !boxFar(BX.get(o), P[0][0], P[0][1], o.width / 2 + 0.6) && nearPt(P[0][0], P[0][1], o)[0] < o.width / 2 + 0.5)) { P = [[hit.x, hit.z], ...P.slice(hit.k)]; stats.snapCut++; } else {
          // ② 够不着：最近那条路的路边还在半米到三米外 → 伸到它的中线
          let b = null; for (const o of lay.roads) { if (o === rd || boxFar(BX.get(o), P[0][0], P[0][1], o.width / 2 + 3.1)) continue; const n = nearPt(P[0][0], P[0][1], o), g = n[0] - o.width / 2; if (!b || g < b.g) b = { g, n, o }; }
          if (!b || b.g < 0.2 || b.g > 3 || b.o.kind === 'grandstair') continue; const q1 = P[Math.min(2, P.length - 1)]; if ((b.n[1] - P[0][0]) * (P[0][0] - q1[0]) + (b.n[2] - P[0][1]) * (P[0][1] - q1[1]) < 0) continue; P = [[b.n[1], b.n[2]], ...P]; stats.snapExt++;
        }
        if (P.length < 2) continue; rd.pts = e ? P.reverse() : P; BX.set(rd, boxOf(rd.pts));
      }
    }
  }

  // ---------- 0) 房子压到路面里：朝路那边削薄 ----------
  {
    const HB = 24, idx = new Map();
    const key = (x, z) => Math.floor(x / HB) * 8192 + Math.floor(z / HB);
    lay.houses.forEach((h) => { const k = key(h.x, h.z); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(h); });
    const cut = new Map();   // 房子 → [x- 削多少, x+, z-, z+]
    for (const rd of lay.roads) {
      const need = rd.width / 2 + 0.25;
      for (let k = 1; k < rd.pts.length; k++) {
        const a = rd.pts[k - 1], b = rd.pts[k], L = H2(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L));
        for (let j = 0; j <= n; j++) {
          const x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n;
          for (let bi = -1; bi <= 1; bi++) for (let bj = -1; bj <= 1; bj++) for (const h of idx.get(key(x + bi * HB, z + bj * HB)) || []) {
            if (h.kind === 'asuna') continue;
            const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z, lx = dx * c + dz * s, lz = -dx * s + dz * c;
            const gx = Math.abs(lx) - h.w / 2, gz = Math.abs(lz) - h.d / 2;
            if (gx >= need || gz >= need) continue;
            const sx = need - gx, sz = need - gz;
            if (!cut.has(h)) cut.set(h, [0, 0, 0, 0]);
            const C = cut.get(h);
            if (sx <= sz) { const q = lx < 0 ? 0 : 1; C[q] = Math.max(C[q], sx); } else { const q = lz < 0 ? 2 : 3; C[q] = Math.max(C[q], sz); }
          }
        }
      }
    }
    for (const [h, C] of cut) {
      const w = h.w - C[0] - C[1], d = h.d - C[2] - C[3];
      if (w < 3.4 || d < 3.4 || w < h.w * 0.5 || d < h.d * 0.5) { lay.houses.splice(lay.houses.indexOf(h), 1); stats.removed++; continue; }
      const ox = (C[0] - C[1]) / 2, oz = (C[2] - C[3]) / 2, c = Math.cos(h.yaw), s = Math.sin(h.yaw);
      h.x += ox * c - oz * s; h.z += ox * s + oz * c; h.w = w; h.d = d; stats.shrunk++;
    }
  }

  }
  // ---------- 1) 每条路重新取样 ----------
  // 全部取样点放在几条大数组里（id＝第几个点）；每条路记自己的范围 [i0, i1)
  const { SX, SZ, SY, STX, STZ, SS, SROAD, SLEG } = SV ? SV.S : { SX: [], SZ: [], SY: [], STX: [], STZ: [], SS: [], SROAD: [], SLEG: [] };
  const RD = SV ? SV.RD : [];   // { rd, i0, i1, half, kid, hook, corners: [id…] }
  if (!SV) {   // ======== 取样 ========
  const order = lay.roads.map((rd, i) => i).sort((a, b) => PRIO(lay.roads[a]) - PRIO(lay.roads[b]) || a - b);
  // 丁字路口：直通的那条要盖在上面，接上来的那条在它的路边停下（以前同一种路照编号排，接上来的会伸到人家路中间，把花纹切掉半边）
  {
    const nearO = (p, o) => { let b = 1e9; for (let k = 1; k < o.pts.length; k++) { const c = o.pts[k - 1], d = o.pts[k], vx = d[0] - c[0], vz = d[1] - c[1], t = Math.min(1, Math.max(0, ((p[0] - c[0]) * vx + (p[1] - c[1]) * vz) / (vx * vx + vz * vz || 1))); b = Math.min(b, H2(p[0] - c[0] - vx * t, p[1] - c[1] - vz * t)); } return b; };
    const need = []; lay.roads.forEach((a, i) => { if (a.kind === 'avenue' || a.kind === 'grandstair') return; lay.roads.forEach((b, j) => {
      if (i === j || b.width < a.width - 2.1 || b.kind === 'avenue' || b.kind === 'grandstair' || (b.width < a.width && b.kind === 'stair' && !b.lane)) return; const E = [b.pts[0], b.pts[b.pts.length - 1]];
      for (const p of [a.pts[0], a.pts[a.pts.length - 1]]) if (nearO(p, b) < 1.2 && E.every((q) => H2(q[0] - p[0], q[1] - p[1]) > b.width / 2 + 1)) { need.push([j, i]); if (b.width < a.width) (stats.thruN = stats.thruN || []).push([p[0].toFixed(0), p[1].toFixed(0), a.kind, b.kind].join(',')); return; }   // b 要排在 a 前面
    }); });
    stats.through = 0; for (let pass = 0; pass < 12; pass++) { let ch = false; for (const [b, a] of need) { const x = order.indexOf(b), y = order.indexOf(a); if (x < y) continue; order.splice(x, 1); order.splice(y, 0, b); stats.through++; ch = true; } if (!ch) break; }
  }
  const BX2 = new Map(lay.roads.map((r) => [r, r.pts ? boxOf(r.pts) : null]));
  for (const ri of order) {
    const rd = lay.roads[ri], P = [];
    for (const p of rd.pts) if (!P.length || H2(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1]) > 0.05) P.push([p[0], p[1]]);
    if (P.length < 2) continue;
    if (rd.kind !== 'avenue' && rd.kind !== 'grandstair') for (const e of [0, 1]) {   // 2026-12-22 两头各多伸 0.6 m：伸进大路的部分会沿大路边切掉；头对头接的两条路才不会差几厘米露一条缝
      const p = e ? P[P.length - 1] : P[0], q = e ? P[P.length - 2] : P[1], l = H2(p[0] - q[0], p[1] - q[1]) || 1, dx = (p[0] - q[0]) / l, dz = (p[1] - q[1]) / l;
      // 斜着接的小路，伸过头的话角会从大路的另一边戳出去（护墙外面挂着一块倒三角；2026-12-22 检查）：找接着的那条路，两个角都不过它的另一边
      let ex = 0.6, bd = 1e9, bs = null;
      for (const O of lay.roads) { if (O === rd || !O.pts || boxFar(BX2.get(O), p[0], p[1], O.width / 2 + 0.4)) continue; for (let k = 1; k < O.pts.length; k++) { const a = O.pts[k - 1], b = O.pts[k], vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / L2)), d = H2(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t); if (d < O.width / 2 + 0.3 && d < bd) { bd = d; const L = Math.sqrt(L2); bs = { ax: a[0], az: a[1], nx: -vz / L, nz: vx / L, h: O.width / 2 }; } } }
      if (bs && Math.abs(dx * bs.nx + dz * bs.nz) > 0.45) {
        const sg = Math.sign(dx * bs.nx + dz * bs.nz), far = (x, z) => ((x - bs.ax) * bs.nx + (z - bs.az) * bs.nz) * sg, h = rd.width / 2;   // 往前走的方向为正
        while (ex > -1.2 && Math.max(far(p[0] + dx * ex - dz * h, p[1] + dz * ex + dx * h), far(p[0] + dx * ex + dz * h, p[1] + dz * ex - dx * h)) > bs.h - 0.2) ex -= 0.1;
      }
      if (bs && Math.abs(dx * bs.nx + dz * bs.nz) <= 0.45) ex = 1.1;   // 头对头接的：多伸一点，拐弯外侧不漏一片尖三角
      const v = [p[0] + dx * ex, p[1] + dz * ex]; if (ex < 0 && l + ex < 0.3) continue; if (ex < 0) { if (e) P[P.length - 1] = v; else P[0] = v; } else if (e) P.push(v); else P.unshift(v);
    }
    // 主街往城门外多铺 9 m，接上水门前的石板平台（以前中间隔着一条草地）
    if (rd.kind === 'avenue') { const p = P[0], q = P[1], l = H2(p[0] - q[0], p[1] - q[1]) || 1; P.unshift([p[0] + ((p[0] - q[0]) / l) * 10, p[1] + ((p[1] - q[1]) / l) * 10]); }
    // 转角：前后两步方向差约 70 度以上（之字形石阶折返的地方）
    const legs = [[P[0]]];
    for (let k = 1; k < P.length; k++) {
      legs[legs.length - 1].push(P[k]);
      if (k < P.length - 1) {
        const ax = P[k][0] - P[k - 1][0], az = P[k][1] - P[k - 1][1], bx = P[k + 1][0] - P[k][0], bz = P[k + 1][1] - P[k][1];
        if ((ax * bx + az * bz) / ((H2(ax, az) * H2(bx, bz)) || 1) < -2) legs.push([P[k]]);   // 2026-12-22 转弯都修成圆弧了，不再断开
      }
    }
    const R = { rd, ri, i0: SX.length, i1: 0, half: rd.width / 2, kid: KIND_ID[rd.kind] ?? 1, hook: rd.kind !== 'avenue', corners: [], legs: [], len: 0, skip: false, joins: undefined, lands: undefined, gs: undefined, ld: undefined, flat: undefined, dead: undefined, bb: undefined, sr: undefined };   // 主街两旁 32 m 内本来就照路面修平了，不用钩子
    let s0 = 0;
    legs.forEach((Lg, li) => {
      // 一段之内修顺两遍（头尾不动）
      for (let pass = 0; pass < 2; pass++) { const Q = Lg.map((p) => [p[0], p[1]]); for (let k = 1; k < Lg.length - 1; k++) { Q[k][0] = 0.25 * Lg[k - 1][0] + 0.5 * Lg[k][0] + 0.25 * Lg[k + 1][0]; Q[k][1] = 0.25 * Lg[k - 1][1] + 0.5 * Lg[k][1] + 0.25 * Lg[k + 1][1]; } Lg = Q; }
      const cum = [0];
      for (let k = 1; k < Lg.length; k++) cum.push(cum[k - 1] + H2(Lg[k][0] - Lg[k - 1][0], Lg[k][1] - Lg[k - 1][1]));
      const L = cum[cum.length - 1], m = Math.max(1, Math.round(L / DS)), a0 = SX.length;
      let k = 1;
      for (let j = 0; j <= m; j++) {
        const s = (L * j) / m;
        while (k < Lg.length - 1 && cum[k] < s) k++;
        const t = (s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
        SX.push(Lg[k - 1][0] + (Lg[k][0] - Lg[k - 1][0]) * t); SZ.push(Lg[k - 1][1] + (Lg[k][1] - Lg[k - 1][1]) * t);
        SS.push(s0 + s); SROAD.push(RD.length); SLEG.push(li); SY.push(0); STX.push(0); STZ.push(0);
      }
      const a1 = SX.length;
      for (let i = a0; i < a1; i++) {   // 方向：前后各看 2 个点（一段之内）
        const p = Math.max(a0, i - 2), q = Math.min(a1 - 1, i + 2), tx = SX[q] - SX[p], tz = SZ[q] - SZ[p], l = H2(tx, tz) || 1;
        STX[i] = tx / l; STZ[i] = tz / l;
      }
      R.legs.push([a0, a1]);
      if (li > 0) { R.corners.push(a0); stats.corners++; }   // 这一段的第一个点＝转角（跟上一段最后一个点同一个位置）
      s0 += L;
    });
    R.i1 = SX.length; R.len = s0;
    RD.push(R);
  }
  }

  // ---------- 2) 沿路的高度：照中线的地面，修顺；转角前后放平；路口对齐先做好的那条路 ----------
  const SB = 4, sIdx = SV ? sampleGrid(SV, SB, REACH) : new Map();   // 4 m 一格：格子里是「会管到这一格」的取样点（每条路的点连在一起）
  const bkey = (x, z) => Math.floor(x / SB) * 16384 + Math.floor(z / SB);
  const nearSample = (x, z, maxD, skipRoad = -1) => {   // 最近的取样点（只看已经放进格子的路）
    let best = -1, bd = maxD * maxD;
    for (const id of sIdx.get(bkey(x, z)) || []) { if (SROAD[id] === skipRoad) continue; const d = (SX[id] - x) ** 2 + (SZ[id] - z) ** 2; if (d < bd) { bd = d; best = id; } }
    return best;
  };
  const nearEdge = (x, z, maxD, skipRoad) => {   // 路边离 (x, z) 最近的那条路上的取样点
    let best = -1, bd = 1e9;
    for (const id of sIdx.get(bkey(x, z)) || []) { if (SROAD[id] === skipRoad) continue; const d = H2(SX[id] - x, SZ[id] - z); if (d > maxD) continue; const e = d - RD[SROAD[id]].half; if (e < bd) { bd = e; best = id; } }
    return best;
  };
  const addToIndex = (R) => {
    const rr = R.half + REACH;
    for (let i = R.i0; i < R.i1; i += 2) {   // 每 1 m 记一个点（找到以后再看它前后两个点）
      const x0 = Math.floor((SX[i] - rr) / SB), x1 = Math.floor((SX[i] + rr) / SB), z0 = Math.floor((SZ[i] - rr) / SB), z1 = Math.floor((SZ[i] + rr) / SB);
      for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a * 16384 + b; let L = sIdx.get(k); if (!L) sIdx.set(k, (L = [])); L.push(i); }
    }
  };
  if (!SV) {   // ======== 沿路的高度 ========
  RD.forEach((R, rI) => {
    const n = R.i1 - R.i0, y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = islandH0(SX[R.i0 + i], SZ[R.i0 + i]);
    if (!R.hook) for (let i = 0; i < n; i++) y[i] += SINK;   // 主街：路面＝地面 + 0.35（跟以前一样）
    if (R.rd.kind === 'grandstair') {
      // 天阶（2026-12-21）：不再是一条斜坡——一段梯级（约 20 级）接一块 2.6 m 深的平台，一路上到城堡大门；
      //   头尾（城门广场、城堡前庭）是平的。R.gs＝[梯级从第几个点开始, 到第几个点]；平台的位置记在 R.lands（立灯柱用）
      const yA = y[0], yB = y[n - 1]; let iA = 0, iB = n - 1;
      while (iA < n - 1 && y[iA + 1] < yA + 0.25) iA++;
      while (iB > 0 && y[iB - 1] > yB - 0.25) iB--;
      const sA = SS[R.i0 + iA], L = SS[R.i0 + iB] - sA, LAND = 2.6;
      // 2026-12-21「楼梯的接口你全部拍照检查」：以前平台一律等距排，小巷从半腰接进来的地方正好是梯级（巷子 3 m 宽、天阶在这 3 m 里升 1 m，硬叠上去）。
      //   现在：有别的路接进来的地方一定是平台（比那条路宽 1.4 m），剩下太长的梯级再等距补平台；梯级的斜度整条一样
      const req = [];
      for (const O of RD) {
        if (O === R) continue;
        if (O.rd.kind === 'avenue') continue;
        let u0 = 1e9, u1 = -1e9;   // 这条路压在天阶上的那一截，对到天阶上是从哪到哪（头尾接进来、从中间横穿过去都算）
        for (let e = O.i0; e < O.i1; e++) {
          let bi = -1, bd = R.half + 0.3;
          for (let i = 0; i < n; i++) { const d = H2(SX[R.i0 + i] - SX[e], SZ[R.i0 + i] - SZ[e]); if (d < bd) { bd = d; bi = i; } }
          if (bi < 0) continue;
          const u = SS[R.i0 + bi] - sA; if (u < u0) u0 = u; if (u > u1) u1 = u;
        }
        const hw = O.half + 0.7;
        if (u1 > LAND + 1 && u0 < L - 1) req.push([Math.max(LAND + 0.5, u0 - hw), Math.min(L, u1 + hw)]);
      }
      // 2026-12-23：修道院的门楼立在天阶的半路上（离城堡中心 52.5 m）→ 门前到门槛（60.5 ~ 50.8 m）留一块平台，
      //   门槛＝平台那么高（stats.gateY，abbeybase.js 照它盖门），剩下的梯级从拱门底下穿过去，一直上到门洞里那扇大木门
      let gu0 = 1e9, gu1 = -1e9; for (let i = 0; i < n; i++) { const f = castleLocal(SX[R.i0 + i], SZ[R.i0 + i])[0], u = SS[R.i0 + i] - sA; if (f < 60.5 && f > 50.8) { gu0 = Math.min(gu0, u); gu1 = Math.max(gu1, u); } }
      if (gu1 > gu0 && gu1 < L - 1) req.push([gu0, gu1]);
      req.sort((a, b) => a[0] - b[0]);
      const lands = [[0, LAND]];
      for (const q of req) { const last = lands[lands.length - 1]; if (q[0] <= last[1] + 1.5) last[1] = Math.max(last[1], q[1]); else lands.push(q.slice()); }
      const all = [];
      for (let k = 0; k < lands.length; k++) {
        all.push(lands[k]);
        const g0 = lands[k][1], g1 = k + 1 < lands.length ? lands[k + 1][0] : L, m = Math.max(0, Math.round((g1 - g0) / 9.6) - 1);
        const seg = (g1 - g0 - m * LAND) / (m + 1);
        for (let q = 1; q <= m; q++) { const u0 = g0 + q * seg + (q - 1) * LAND; all.push([u0, u0 + LAND]); }
      }
      let tot = L; for (const a of all) tot -= a[1] - a[0];
      const climbed = (u) => { let c = u; for (const a of all) c -= Math.max(0, Math.min(u, a[1]) - a[0]); return Math.max(0, c); };   // 走到 u 为止，有多少米是梯级
      R.lands = all.map((a) => [sA + a[0], sA + a[1], yA + ((yB - yA) * climbed(a[0])) / tot + SINK]);
      for (let i = 0; i < n; i++) y[i] = yA + ((yB - yA) * climbed(Math.min(L, Math.max(0, SS[R.i0 + i] - sA)))) / tot + SINK;
      { const g = R.lands.find((q) => q[0] - sA <= gu0 + 0.1 && q[1] - sA >= gu1 - 0.1); stats.gateY = g ? g[2] : 75; }
      R.gs = [iA, iB];
      stats.gsLands = all.length; stats.gsJoin = lands.length - 1;
    } else if (R.hook) {
      const isStair = R.rd.kind === 'stair' && !R.rd.lane, raw = y.slice();
      const rad = Math.round((isStair ? 6.0 : 5.0) / DS);
      for (let pass = 0; pass < 2; pass++) {
        const q = y.slice();
        for (let i = 1; i < n - 1; i++) { const r = Math.min(rad, i, n - 1 - i); let s = 0; for (let j = i - r; j <= i + r; j++) s += q[j]; y[i] = s / (2 * r + 1); }
      }
      // 头尾接到哪条先做好的路上（2026-12-21「楼梯的接口你全部拍照检查」：以前只把最后一个点对齐那条路的中线，石阶的最后几级就伸进街里、叠在街面上）：
      //   伸进那条路里面的点一律跟那条路一样高（不画，见 R.cut），从那条路的路边（snap.a）开始才往上 / 往下走
      // 接口（2026-12-22 重做）：记下「在哪接到哪条路」，路面每一点照离那条路多远慢慢过渡（见 near 里的 joins），不再整条横着扭
      const LJ = isStair ? 1.2 : 4.0, join = (o, s) => (R.joins || (R.joins = [])).push({ o, s, L: LJ });
      const snap = [0, n - 1].map((end) => {
        const id = nearEdge(SX[R.i0 + end], SZ[R.i0 + end], 8, rI);
        if (id < 0) return null;
        const o = RD[SROAD[id]]; if (H2(SX[id] - SX[R.i0 + end], SZ[id] - SZ[R.i0 + end]) > o.half + 1.5) return null;
        const dir = end ? -1 : 1, oi = SROAD[id], ins = []; let yT = SY[id], jl = id;
        // 2026-12-21：从「最后一次离开那条路」的地方才算出了那条路——有的石阶头落在那条路旁边 1 m，斜着踩进去走几米才离开，
        //   以前一出路边就停，那几米两条路叠着（走路高度差 2 m）。离开超过 6 m 没再回来就不找了
        const cand = []; let lastIn = -1;
        for (let k = 0; k < Math.min(n >> 1, 28); k++) {
          const i = end + dir * k, j = nearSample(SX[R.i0 + i], SZ[R.i0 + i], o.half + 2, rI), same = j >= 0 && SROAD[j] === oi;
          let inside = false;
          if (same) {
            const par = j > o.i0 + 2 && j < o.i1 - 3 && Math.abs(STX[j] * STX[R.i0 + i] + STZ[j] * STZ[R.i0 + i]) > 0.75;   // 两条路差不多同一个方向＝斜着并进来（头对头接上的不算）
            inside = H2(SX[j] - SX[R.i0 + i], SZ[j] - SZ[R.i0 + i]) <= o.half + 0.1 + (par ? R.half * 0.8 : 0);
            if (inside && lastIn >= 0 && Math.abs(SY[j] - SY[jl]) > 1.2 + 0.3 * (k - lastIn)) inside = false;   // 高度差太多＝同一条路绕回来的另一截，不算
          }
          if (!inside && k - lastIn > 12) break;
          cand.push([i, same ? j : -1]);
          if (inside) { lastIn = k; jl = j; }
        }
        for (let k = 0; k <= lastIn; k++) { const [i, j] = cand[k]; if (j >= 0) yT = SY[j]; ins.push([i, yT]); }
        return { end, dir, ins, yT, j: jl, a: end + dir * Math.min(ins.length, n - 1) };
      });
      if (isStair) {
        // 上下街之间的石阶：一条斜度差不多固定的梯道（两头路边连直线占六成半、修顺过的地面占三成半），岩坡上的小坑小包靠挖和垫
        const iL = snap[0] ? snap[0].a : 0, iH = snap[1] ? snap[1].a : n - 1, yL = snap[0] ? snap[0].yT : y[0], yH = snap[1] ? snap[1].yT : y[n - 1];
        const s1 = SS[R.i0 + iL], s2 = SS[R.i0 + Math.max(iH, iL + 1)], clr = (sp) => {   // 从街边往上走多远，左右两边才都离开那条街 1.2 m（斜着接的楼梯要平得更长；2026-12-22 检查：不够长的话最下面几级被街面的高度拉歪，拧成扇形）
          if (!sp) return 1.2; const O = RD[SROAD[sp.j]], ja = Math.max(O.i0, sp.j - 60), jb = Math.min(O.i1 - 1, sp.j + 60);
          for (let k = 0; k < n; k++) { const i = sp.a + sp.dir * k; if (i < 0 || i >= n) break; let m = 1e9; for (const t of [-R.half, R.half]) { const x = SX[R.i0 + i] - STZ[R.i0 + i] * t, z = SZ[R.i0 + i] + STX[R.i0 + i] * t; for (let j = ja; j <= jb; j++) m = Math.min(m, H2(SX[j] - x, SZ[j] - z)); } if (m - O.half >= 1.2) return Math.max(1.2, k * DS); }
          return 1.2;
        }, c0 = clr(snap[0]), c1 = clr(snap[1]), room = Math.max(0, s2 - s1 - Math.abs(yH - yL) / 0.66), kk = Math.min(1, Math.max(0.3, room / (c0 + c1))), sL = s1 + c0 * kk, sH = s2 - c1 * kk; R.ld = [c0 * kk, c1 * kk];   // 两头各留 1.2 m 平台再开始上
        const tm = 0.35 * (1 - sst(0.3, 0.45, Math.abs(yH - yL) / (s2 - s1 || 1)));   // 本来就陡的楼梯不再跟着地面起伏（不然中间有一段更陡，超过 40 度）
        for (let i = 0; i < n; i++) y[i] = tm * y[i] + (1 - tm) * (yL + (yH - yL) * Math.min(1, Math.max(0, (SS[R.i0 + i] - sL) / (sH - sL || 1))));
        // 要挖、要垫超过 4.5 m 才修得出来的：不合理，这条不开
        let dev = 0; for (let i = 0; i < n; i++) dev = Math.max(dev, Math.abs(y[i] - raw[i]));
        if ((dev > 4.5 || Math.abs(yH - yL) / (s2 - s1 || 1) > 0.8) && !R.rd.keep) {   /* 从路边到路边平均陡过 38 度的也不开 */ R.skip = true; stats.dropped = (stats.dropped || 0) + 1; return; }
      }
      // 街、巷（顺着等高线走的）沿路不准太陡：照「只削」和「只垫」两种修法取中间（两种都不超过上限，中间也不会）；
      //   上下街之间的石阶不管（它一定要爬到上面那条街）
      const GM = R.rd.kind === 'lakeside' ? 0.16 : R.rd.kind === 'street' ? 0.3 : R.rd.lane ? 0.55 : 0;
      if (GM > 0) {
        const lo2 = y.slice(), hi2 = y.slice(), g = GM * DS;
        for (let i = 1; i < n; i++) { lo2[i] = Math.min(lo2[i], lo2[i - 1] + g); hi2[i] = Math.max(hi2[i], hi2[i - 1] - g); }
        for (let i = n - 2; i >= 0; i--) { lo2[i] = Math.min(lo2[i], lo2[i + 1] + g); hi2[i] = Math.max(hi2[i], hi2[i + 1] - g); }
        for (let i = 0; i < n; i++) y[i] = 0.5 * (lo2[i] + hi2[i]);
      }
      // 转角前后 0.6 m 放平（转角平台），再慢慢接回去
      for (const c of R.corners) {
        const yc = y[c - R.i0];
        for (let i = 0; i < n; i++) { const d = Math.abs(SS[R.i0 + i] - SS[c]); if (d < 1.6) y[i] += (yc - y[i]) * (1 - sst(0.6, 1.6, d)); }
        y[c - 1 - R.i0] = yc;
      }
      // 2026-12-21「有问题的全部修」：别的路的头接在这条路半中间、这里又是陡的 → 放平成平台，少掉的高度摊到两边各 6 m
      if (R.rd.kind !== 'grandstair' && R.rd.kind !== 'avenue' && n > 24) for (let q = 0; q < RD.length; q++) {
        if (q === rI || RD[q].skip) continue;
        const Q = RD[q];
        for (const e of [Q.i0, Q.i1 - 1]) {
          let bi = -1, bd = 1e9;
          for (let i = 0; i < n; i++) { const d = H2(SX[R.i0 + i] - SX[e], SZ[R.i0 + i] - SZ[e]); if (d < bd) { bd = d; bi = i; } }
          if (bd > R.half + 1.5) continue;
          const hw = (Q.half || 1.5) + 0.3, B0 = Math.min(6, bi * DS - hw - 0.5), B1 = Math.min(6, (n - 1 - bi) * DS - hw - 0.5);
          if (B0 < 2.5 || B1 < 2.5) continue;
          const i0 = Math.max(0, bi - 4), i1 = Math.min(n - 1, bi + 4);
          if (Math.abs(y[i1] - y[i0]) / ((i1 - i0) * DS) < 0.25) continue;
          const y0 = y.slice(), yc = y0[bi];
          for (let i = 0; i < n; i++) {
            const d = (i - bi) * DS, ad = Math.abs(d), B = d < 0 ? B0 : B1;
            if (ad >= hw + B) continue;
            if (ad <= hw) { y[i] = yc; continue; }
            const f = Math.max(0, Math.min(n - 1, bi + (Math.sign(d) * (ad - hw) * (hw + B)) / B / DS)), f0 = Math.floor(f), f1 = Math.min(n - 1, f0 + 1);
            y[i] = y0[f0] + (y0[f1] - y0[f0]) * (f - f0);
          }
          stats.joinLands = (stats.joinLands || 0) + 1;
        }
      }
      // 没有先做好的路可以对齐的那一头（别的路后来接到它身上）：最后 2.6 m 放平（2026-12-22 检查：拐角处台阶一路做到接缝上，
      //   跟接过来那条路的台阶叠成 V 字、石条悬在半空）。高度取尽头和往里 2.6 m 的平均，再往里 8 m 慢慢接回去
      if (!isStair && n > 24) for (const e of [0, 1]) {
        if (snap[e]) continue; const a = e ? n - 1 : 0, dir = e ? -1 : 1, k0 = Math.min(Math.round(2.6 / DS), n >> 2), dy = (y[a] - y[a + dir * k0]) / 2, yE = y[a + dir * k0] + dy;
        for (let k = 0; k < n; k++) { const i = a + dir * k, d = (k - k0) * DS; if (d >= 8) break; if (k <= k0) { y[i] = yE; (R.flat = R.flat || []).push(i); } else y[i] += dy * (1 - sst(0, 8, d)); } stats.endLand = (stats.endLand || 0) + 1;
      }
      // 头尾：接到先做好的路上
      for (const sp of snap) {
        if (!sp) continue;
        for (const [i, v] of sp.ins) y[i] = v;
        const { a, dir } = sp, e0 = Math.max(0, Math.min(n - 1, a + dir * 2)), e1 = Math.max(0, Math.min(n - 1, a + dir * 14)), ld = R.ld ? R.ld[sp.end ? 1 : 0] : Math.abs(y[e1] - y[e0]) > 0.05 * Math.abs(e1 - e0) * DS ? Math.min(R.len * 0.2, RD[SROAD[sp.j]].half + 0.9) : 0, kl = Math.round(ld / DS), L = Math.min(8, R.len / 2), al = Math.max(0, Math.min(n - 1, a + dir * kl)), dy = sp.yT - y[al];
        for (let k = 0; k < n; k++) { const i = a + dir * k; if (i < 0 || i >= n) break; const d = Math.abs(SS[R.i0 + i] - SS[R.i0 + a]) - ld; if (d >= L) break; if (k <= kl) { y[i] = sp.yT; if (kl > 1 && !R.ld) (R.flat = R.flat || []).push(i); } else y[i] += dy * (1 - sst(0, L, d)); }
        join(SROAD[sp.j], SS[R.i0 + a]);
      }
    }
    // 小路从中间横穿大路（2026-12-21：有条 3 m 的巷子横穿天阶，比天阶高 2 m 多，一块石板悬在天阶上面）：
    //   压在大路（比自己宽 0.9 m 以上、先做好的）路面里的那一截，高度跟大路走、不另画（R.holes），两边 8 m 慢慢接回去。头尾接进去的归上面的 snap 管
    if (R.hook && R.rd.kind !== 'grandstair') {
      const inO = new Int32Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        const j = nearEdge(SX[R.i0 + i], SZ[R.i0 + i], 9, rI); if (j < 0) continue;
        const O = RD[SROAD[j]]; if (O.half < R.half + 0.9) continue;
        if (H2(SX[j] - SX[R.i0 + i], SZ[j] - SZ[R.i0 + i]) <= O.half + 0.1) inO[i] = j;
      }
      for (let i = 0; i < n;) {
        if (inO[i] < 0) { i++; continue; }
        let j = i; while (j + 1 < n && inO[j + 1] >= 0) j++;
        if (i > 0 && j < n - 1) {
          for (const [a, dir] of [[i, -1], [j, 1]]) {
            // 横穿天阶：两边各留一块平台，两个路边角都离开天阶 1.3 m 才开始上台阶（2026-12-22 检查：以前台阶一路做到天阶边上，人陷进去、灯座脚边戳出尖石条）
            const O = RD[SROAD[inO[a]]], yT = SY[inO[a]]; let kf = 0;
            if (O.rd.kind === 'grandstair') for (let k = 1; k < 24; k++) {
              const q = a + dir * k; if (q < 0 || q >= n || inO[q] >= 0) break; kf = k; let m = 1e9;
              for (const t of [-R.half, R.half]) { const x = SX[R.i0 + q] - STZ[R.i0 + q] * t, z = SZ[R.i0 + q] + STX[R.i0 + q] * t; for (let u = Math.max(O.i0, inO[a] - 40); u <= Math.min(O.i1 - 1, inO[a] + 40); u++) m = Math.min(m, H2(SX[u] - x, SZ[u] - z)); }
              if (m - O.half >= 1.3) break;
            }
            const dy = yT - y[a + dir * Math.max(1, kf)];
            for (let k = 1; k < n; k++) { const q = a + dir * k; if (q < 0 || q >= n || inO[q] >= 0) break; if (k <= kf) { y[q] = yT; (R.flat = R.flat || []).push(q); continue; } const d = Math.abs(SS[R.i0 + q] - SS[R.i0 + a + dir * kf]); if (d >= 8) break; y[q] += dy * (1 - sst(0, 8, d)); }
          }
          for (let k = i; k <= j; k++) y[k] = SY[inO[k]];
          for (const a of [i, j]) (R.joins || (R.joins = [])).push({ o: SROAD[inO[a]], s: SS[R.i0 + a], L: RD[SROAD[inO[a]]].rd.kind === 'grandstair' ? 1.2 : 4.0 });   // 洞两边：每一点慢慢过渡到大路的高度
          stats.crossings = (stats.crossings || 0) + 1;
        }
        i = j + 1;
      }
    }
    // 街、巷接好头尾以后再查一次坡度（2026-12-22：有条巷子为了接上两头，中间一段成了 60 度）：接口的点不动，其余来回摊平
    if (R.hook && !(R.rd.kind === 'stair' && !R.rd.lane) && R.rd.kind !== 'grandstair') {
      const g = (R.rd.kind === 'lakeside' ? 0.16 : R.rd.kind === 'street' ? 0.3 : 0.5) * DS, pin = new Uint8Array(n); for (const j of R.joins || []) for (let i = 0; i < n; i++) if (Math.abs(SS[R.i0 + i] - j.s) < 4) { const O = RD[j.o]; let m = 1e9; for (let q = O.i0; q < O.i1; q++) m = Math.min(m, H2(SX[q] - SX[R.i0 + i], SZ[q] - SZ[R.i0 + i])); if (m - O.half < -0.6) pin[i] = 1; }   // 真的踩在那条路上（或贴着它）的点才定住
      pin[0] = pin[n - 1] = 1; for (const i of R.flat || []) pin[i] = 1;   // 路口外面那段平台也定住
      for (let it = 0; it < 600; it++) { let mv = 0; for (let k = 0; k + 1 < n; k++) { const i = it % 2 ? n - 2 - k : k, d = y[i + 1] - y[i], ex = Math.abs(d) - g; if (ex <= 1e-4) continue; const a = pin[i] ? 0 : pin[i + 1] ? 1 : 0.5, sg = Math.sign(d); if (pin[i] && pin[i + 1]) continue; y[i] += sg * ex * a; y[i + 1] -= sg * ex * (1 - a); mv = Math.max(mv, ex); } if (mv < 0.002) break; }
    }
    for (let i = 0; i < n; i++) SY[R.i0 + i] = y[i];
    addToIndex(R);
  });

  RD.forEach((R, rI) => {
    if (R.skip || !R.hook || R.rd.kind === 'grandstair') return;
    for (const end of [0, 1]) {
      const e = end ? R.i1 - 1 : R.i0, j = nearEdge(SX[e], SZ[e], 8, rI);
      if (j >= 0 && H2(SX[j] - SX[e], SZ[j] - SZ[e]) - RD[SROAD[j]].half <= 1.2) continue;
      if (!R.rd.dead) R.rd.dead = [false, false];
      if (!R.rd.dead[end]) { R.rd.dead[end] = true; stats.lateDead = (stats.lateDead || 0) + 1; }
    }
  });
  { const dead = new Set(RD.filter((R) => R.skip).map((R) => R.rd)); if (dead.size) for (let k = lay.roads.length - 1; k >= 0; k--) if (dead.has(lay.roads[k])) lay.roads.splice(k, 1); }
  }

  // 每个取样点左右两边各自的半宽（HW[0]＝左 / u 负的那边，HW[1]＝右）。
  //   头对头接着窄的路：宽的那条最后十几米慢慢收成窄的那么宽（以前只有 6 m，像瓶颈）；接到大路旁边的：路口两边张开成喇叭口（在 houseDist 后面算，要避开房子）
  if (!SV) for (const R of RD) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = R.i0; i < R.i1; i++) { x0 = Math.min(x0, SX[i]); x1 = Math.max(x1, SX[i]); z0 = Math.min(z0, SZ[i]); z1 = Math.max(z1, SZ[i]); } R.bb = [x0 - 14, x1 + 14, z0 - 14, z1 + 14]; }
  const outBB = (R, x, z) => x < R.bb[0] || x > R.bb[1] || z < R.bb[2] || z > R.bb[3];   // 离这条路整条都在 14 m 外
  const HW = SV ? SV.HW : [new Float32Array(SX.length), new Float32Array(SX.length)];
  if (!SV) {   // ======== 半宽、断头 ========
  for (const R of RD) for (const H of HW) H.fill(R.half, R.i0, R.i1);
  for (const R of RD) for (const O of RD) {
    if (R.skip || O.skip || R.half <= O.half || O.rd.kind === 'grandstair' || R.rd.kind === 'grandstair' || R.rd.kind === 'avenue') continue;
    for (const a of [R.i0, R.i1 - 1]) for (const b of [O.i0, O.i1 - 1]) {
      if (H2(SX[a] - SX[b], SZ[a] - SZ[b]) > 3 || Math.abs(STX[a] * STX[b] + STZ[a] * STZ[b]) < 0.75) continue;
      const T = Math.min(18, Math.max(6, R.len * 0.45));
      for (let i = R.i0; i < R.i1; i++) { const d = Math.abs(SS[i] - SS[a]); if (d < T) for (const H of HW) H[i] = Math.min(H[i], O.half + (R.half - O.half) * sst(1, T, d)); }
      stats.tapers = (stats.tapers || 0) + 1;
    }
  }
  for (const R of RD) if (R.rd.kind === 'avenue' && !R.skip) for (let i = R.i0; i < R.i1 && SS[i] < 10; i++) SY[i] = 4.55 + (SY[i] - 4.55) * sst(1, 10, SS[i]);   // 城门外那 9 m 慢慢降到石板平台的高度
  // 哪一头是断头（没接到别的路）
  for (const R of RD) { R.dead = [false, false]; if (R.skip) continue; for (const e of [0, 1]) { const a = e ? R.i1 - 1 : R.i0; let hit = false; for (const O of RD) { if (O === R || O.skip) continue; for (let i = O.i0; i < O.i1 && !hit; i += 2) if (H2(SX[i] - SX[a], SZ[i] - SZ[a]) < O.half + 1.6) hit = true; if (hit) break; } R.dead[e] = !hit; } }
  }
  // 路两旁的铺地多宽：沿路整段先算好再修顺（2026-12-22 检查：以前每一点自己判断，铺地忽有忽无，护墙外面多出一块块悬着的小平台）
  //   0＝没有（路边直接立墙 / 接草坡），1＝3 m。外面掉下去的那边、沿路很陡的地方（楼梯两旁）没有；不到 6 m 的一小截并进前后
  const VW = SV ? SV.VW : [new Float32Array(SX.length), new Float32Array(SX.length)];
  if (!SV) for (const R of RD) {
    if (R.skip) continue; const n = R.i1 - R.i0;
    for (let q = 0; q < 2; q++) {
      const sd = q ? 1 : -1, v = new Uint8Array(n), pinV = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const c = R.i0 + i, p = Math.max(0, i - 4), r = Math.min(n - 1, i + 4), g = Math.abs(SY[R.i0 + r] - SY[R.i0 + p]) / ((SS[R.i0 + r] - SS[R.i0 + p]) || 1); let lo = 1e9;
        for (const d of [0.8, 2.2]) lo = Math.min(lo, islandH0(SX[c] - STZ[c] * (R.half + d) * sd, SZ[c] + STX[c] * (R.half + d) * sd) - SY[c]);
        v[i] = lo > -0.75 && (g < 0.2 || !R.hook) ? 1 : 0;
        // 拐角里侧（往外走是离另一截越来越近的那边）：高低差 0.35 m 以上 → 不铺，也不给后面「太短的并进旁边」改回去（2026-12-22 检查：石板夹在中间，拱成一个鼓包、花纹拉长）
        if ((lay.bendAt || []).some((b) => H2(b[0] - SX[c], b[1] - SZ[c]) < 14)) {
          const x = SX[c] - STZ[c] * (R.half + 1.6) * sd, z = SZ[c] + STX[c] * (R.half + 1.6) * sd;
          for (const id of sIdx.get(bkey(x, z)) || []) { const O = RD[SROAD[id]], dy = Math.abs(SY[id] - SY[c]); if (O.skip || dy < 0.35 || dy > 4 || (O === R && Math.abs(SS[id] - SS[c]) < 3) || H2(SX[id] - x, SZ[id] - z) > Math.min(O.half + 3.2, H2(SX[id] - SX[c], SZ[id] - SZ[c]) - 0.3)) continue; v[i] = 0; pinV[i] = 1; break; }
        }
      }
      for (const val of [0, 1]) for (let i = 0; i < n;) { let j = i; while (j < n && v[j] === v[i]) j++; if (v[i] === val && j - i < 12 && (i > 0 || j < n) && !(val === 0 && i > 0 && j < n && j - i > 6)) for (let k = i; k < j; k++) if (!pinV[k]) v[k] = 1 - val; i = j; }
      for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let d = -4; d <= 4; d++) { const j = i + d; if (j < 0 || j >= n) continue; const k = 5 - Math.abs(d); s += v[j] * k; w += k; } VW[q][R.i0 + i] = s / w; }
      if (R.rd.kind === 'stair' && !R.rd.lane) for (let i = 0; i < n; i++) VW[q][R.i0 + i] *= 1 - sst(0.12, 0.35, Math.min(Math.abs(SY[R.i0 + i] - SY[R.i0]), Math.abs(SY[R.i0 + i] - SY[R.i1 - 1])));   // 楼梯往上走的那段不铺（以前铺地跟着翘上去，在墙脚拱成一堆尖尖的石头）
    }
  }

  // 哪几段做成梯级（沿路坡度超过 STEP_G 的）：[从第几米, 到第几米]。画的时候、走路的高度都照这一份
  const stepFlags = (R) => {
    const a0 = R.i0, n = R.i1 - R.i0, st = new Uint8Array(n); if (R.rd.kind === 'avenue') return st;
    for (let i = 0; i < n; i++) { const p = Math.max(0, i - 3), q = Math.min(n - 1, i + 3); if (Math.abs(SY[a0 + q] - SY[a0 + p]) / ((SS[a0 + q] - SS[a0 + p]) || 1) > STEP_G) st[i] = 1; }
    for (let i = 0; i < n; i++) if (!st[i]) { let j = i; while (j < n && !st[j]) j++; if (i > 0 && j < n && j - i <= 4) for (let k = i; k < j; k++) st[k] = 1; i = j; }   // 中间断不到 2 m 的并起来
    return st;
  };
  const tinyRun = (dy, len) => { const ns = Math.round(Math.abs(dy) / RISE); return ns < 2 || (ns < 4 && Math.abs(dy) / (len || 1) <= 0.2); };   // 只有两三级、又不陡的碎台阶不做
  const inStep = (R, s) => {
    if (!R.sr) { const st = stepFlags(R), n = st.length, a0 = R.i0; R.sr = []; for (let i = 0; i < n - 1;) { if (!st[i] || !st[i + 1]) { i++; continue; } let j = i; while (j < n - 1 && st[j + 1]) j++; if (!tinyRun(SY[a0 + j] - SY[a0 + i], SS[a0 + j] - SS[a0 + i])) R.sr.push([SS[a0 + i], SS[a0 + j]]); i = j; } }
    for (const r of R.sr) if (s >= r[0] && s <= r[1]) return true; return false;
  };

  // ---------- 3) 每一点属于哪一块、多高（2026-12-22 全部重做，见 groundmesh.js 开头）----------
  // 块的编号：路 0…n；1000 + n＝那条路旁边的铺地（跟路面一样平）；-1＝自然坡地
  const NAT = -1, VERGE = 1000, isRoadLab = (l) => l >= 0 && l < VERGE;
  const M_V = 3.0;        // 靠山那边 / 平的地方：路边铺地多宽
  const FLUSH = 0.03;     // 铺地比路面低多少（以前路面高 0.35 m，像一块板子搁在地上）
  // 附近每条路：nR＝第几条、nE＝离路边几米（负的＝在路面里）、nY＝路面多高、nS＝沿路第几米
  const nR = new Int32Array(64), nE = new Float64Array(64), nY = new Float64Array(64), nS = new Float64Array(64), nV = new Float64Array(64), nC = new Int32Array(64), nU = new Float64Array(64); let nN = 0;   // nV＝那一边的铺地几成宽；nC＝第几截（每 25 m 一截）；nU＝没有路口过渡的高度
  // 路面多高：梯级那一段照画的台阶（2026-12-22 检查：以前照路口的过渡慢慢降，横街接天阶的台阶上人会陷进去将近 1 m）
  const roadTop = (k) => (nU[k] !== nY[k] && inStep(RD[nR[k]], nS[k]) ? nU[k] : nY[k]);
  // 2026-12-22：盘山路自己绕回来，这一点附近可能有同一条路的上下两截（高低差 5 m）。以前只取最近的一截，两截中间的地面从上面一下子掉到下面，拉成一条陡面
  //   → 沿路隔开 15 m 以上的当成两条来算，铺地的编号也带上是第几截
  const VL = (k) => VERGE + nR[k] * 32 + nC[k], VR = (l) => (l - VERGE) >> 5, VC = (l) => (l - VERGE) & 31;
  const pickR = (r, c = -1) => { let b = -1; for (let k = 0; k < nN; k++) if (nR[k] === r && (b < 0 || (c >= 0 ? Math.abs(nC[k] - c) - Math.abs(nC[b] - c) || nE[k] - nE[b] : nE[k] - nE[b]) < 0)) b = k; return b; };   // 某条路（的某一截）在附近那几条里是第几个
  let mX = NaN, mZ = NaN;   // 上次问的点（同一个点常常连着问好几遍：路边伸 3 cm、接口高度、离大路多远）
  const fIdx = new Map(), fineList = (x, z) => {   // 离小格中心最近的那点多远 + 小格对角线 ＝ 小格里任何一点的「最近点」最远可能在哪；再远的不用比
    const a = Math.floor(x), b = Math.floor(z), k = a * 32768 + b; let F = fIdx.get(k); if (F !== undefined) return F;
    const L = sIdx.get(bkey(x, z)); if (!L) { fIdx.set(k, null); return null; }
    const cx = a + 0.5, cz = b + 0.5, out = [];
    for (let p = 0; p < L.length;) {   // 同一条路、编号没有隔开 30 以上的算一组
      const r = SROAD[L[p]], { i0, i1 } = RD[r], J = []; let q = p, m = 1e18, lj = -1; while (q < L.length && SROAD[L[q]] === r && (q === p || L[q] - L[q - 1] <= 30)) q++;
      for (; p < q; p++) for (let o = -1; o <= 1; o++) { const j = L[p] + o; if (j === lj || j < i0 || j >= i1) continue; lj = j; const d = Math.sqrt((SX[j] - cx) ** 2 + (SZ[j] - cz) ** 2); if (d < m) m = d; J.push(j, d); }
      const at = out.length; out.push(0, r); for (let i = 0; i < J.length; i += 2) if (J[i + 1] <= m + 1.41422) out.push(J[i]); out[at] = out.length - at - 2;
    }
    F = Int32Array.from(out); fIdx.set(k, F); return F;
  };
  const near = (x, z) => {
    if (x === mX && z === mZ) return; mX = x; mZ = z;
    nN = 0; const F = fineList(x, z); if (!F) return;
    let cur = -1, best = -1, bd = 1e18;
    const flush = () => {
      if (best < 0 || nN >= 64) return;
      const R = RD[cur]; let d2 = bd, yy = SY[best], ss = SS[best], bj = best, bt = 0;
      for (let o = -1; o <= 1; o += 2) {
        const j = best + o; if (j < R.i0 || j >= R.i1) continue;
        const vx = SX[j] - SX[best], vz = SZ[j] - SZ[best], t = Math.min(1, Math.max(0, ((x - SX[best]) * vx + (z - SZ[best]) * vz) / (vx * vx + vz * vz || 1)));
        const d = (x - SX[best] - vx * t) ** 2 + (z - SZ[best] - vz * t) ** 2;
        if (d < d2) { d2 = d; bj = j; bt = t; yy = SY[best] + (SY[j] - SY[best]) * t; ss = SS[best] + (SS[j] - SS[best]) * t; }
      }
      const lt = (z - SZ[best]) * STX[best] - (x - SX[best]) * STZ[best]; const hw = HW[lt > 0 ? 1 : 0]; let e = Math.sqrt(d2) - (hw[best] + (hw[bj] - hw[best]) * bt); let vw = VW[lt > 0 ? 1 : 0][best];
      // 路的两头是平的（不是半圆）：超过头尾以后，照「离长方形多远」算
      //   里面也一样：离末端越近就越接近 0（以前末端那条线上从 −2.5 突然跳到 0，切接口时切点会偏十几厘米，露一条缝）
      const nb = Math.ceil(R.half / DS) + 1, en = best - R.i0 <= nb ? R.i0 : R.i1 - 1 - best <= nb ? R.i1 - 1 : -1;
      if (en >= 0) {
        const sg = en === R.i0 ? -1 : 1, dx = x - SX[en], dz = z - SZ[en], al = (dx * STX[en] + dz * STZ[en]) * sg;
        if (al > 0 && best === en) { const lu = dz * STX[en] - dx * STZ[en], la = Math.abs(lu) - HW[lu > 0 ? 1 : 0][en], m = Math.min(1, Math.max(0, lt / (2 * R.half) + 0.5)); e = la > 0 ? H2(la, al) : al; const v0 = VW[0][en], v1 = VW[1][en]; vw = Math.max(Math.min(v0, v1), v0 * (1 - sst(0.1, 0.65, m)), v1 * sst(0.35, 0.9, m)); /* 2026-12-22：以前从这边慢慢减到那边，护墙外面多出一小片石板 */ if (R.dead[sg > 0 ? 1 : 0]) vw = 0; } else if (al <= 0) e = Math.max(e, al);
      }
      nR[nN] = cur; nE[nN] = e; nY[nN] = yy; nU[nN] = yy; nS[nN] = ss; nV[nN] = vw; nC[nN] = Math.floor(SS[best] / 25) & 31; nN++;
    };
    for (let p = 0; p < F.length;) {   // 一组一组来：[几个点, 哪条路, 点…]
      const e = p + 2 + F[p]; cur = F[p + 1]; best = -1; bd = 1e18;
      for (p += 2; p < e; p++) { const j = F[p], dx = SX[j] - x, dz = SZ[j] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } }
      flush();
    }
    // 路口：小路靠近大路的那几米，每一点都慢慢变成大路在那里的高度 → 接口处两条路一模一样高，横着斜着都对得上
    for (let k = 0; k < nN; k++) {
      const J = RD[nR[k]].joins; if (!J) continue;
      for (const j of J) {
        if (Math.abs(nS[k] - j.s) > j.L + 9) continue;
        const q = pickR(j.o); if (q >= 0 && nE[q] < j.L) nY[k] = nY[q] + (nY[k] - nY[q]) * sst(0, j.L, Math.max(0, nE[q]));
      }
    }
  };
  const HB2 = 16, hIdx = new Map(), hNo = new Map();   // hNo＝第几栋房子
  const hkey = (x, z) => Math.floor(x / HB2) * 8192 + Math.floor(z / HB2);
  lay.houses.forEach((h) => { if (h.gone) return; const r = H2(h.w, h.d) / 2 + 5, x0 = Math.floor((h.x - r) / HB2), x1 = Math.floor((h.x + r) / HB2), z0 = Math.floor((h.z - r) / HB2), z1 = Math.floor((h.z + r) / HB2);
    for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a * 8192 + b; let L = hIdx.get(k); if (!L) hIdx.set(k, (L = [])); L.push(h); } });
  const houseDist = (x, z) => {
    let best = 1e9;
    for (const h of hIdx.get(hkey(x, z)) || []) {
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z, lx = Math.abs(dx * c + dz * s) - h.w / 2, lz = Math.abs(-dx * s + dz * c) - h.d / 2;
      const d = H2(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0); if (d < best) best = d;
    }
    return best;
  };
  // 喇叭口（2026-12-22）：小路接到大路旁边，最后两三米两边各自往外张开，边石顺着弯过去接上大路的边（以前直角硬切）
  //   左右分开算：斜着接的，尖角那边张开少、钝角那边多；旁边是房子就少张一点，放不下就不张
  if (!SV) {   // ======== 喇叭口、圆头 ========
    stats.flares = 0;
    const F = [new Float32Array(SX.length), new Float32Array(SX.length)];
    for (let rI = 0; rI < RD.length; rI++) {
      const R = RD[rI]; if (R.skip || R.rd.kind === 'avenue' || R.rd.kind === 'grandstair') continue;
      for (const e of [0, 1]) {
        if (R.dead[e]) continue; const a = e ? R.i1 - 1 : R.i0, st = e ? -1 : 1, n = R.i1 - R.i0; let O = null, bj = -1, bd = 1e9;
        for (const o of RD) { if (o === R || o.skip || o.rd.kind === 'grandstair' || o.half < R.half - 1.05 || outBB(o, SX[a], SZ[a])) continue; for (let j = o.i0; j < o.i1; j++) { const d = H2(SX[j] - SX[a], SZ[j] - SZ[a]) - o.half; if (d < bd) { bd = d; bj = j; O = o; } } }
        if (!O || bd > 0.6 || bj - O.i0 < 6 || O.i1 - 1 - bj < 6) continue;   // 接在人家路中段的才张开（头对头的归渐变管）
        const sn = Math.abs(STX[a] * STZ[bj] - STZ[a] * STX[bj]); if (sn < 0.5) continue;
        const eO = (x, z) => { let b = 1e9, q = bj; for (let j = Math.max(O.i0, bj - 24); j <= Math.min(O.i1 - 1, bj + 24); j++) { const d = (SX[j] - x) ** 2 + (SZ[j] - z) ** 2; if (d < b) { b = d; q = j; } } return Math.abs((z - SZ[q]) * STX[q] - (x - SX[q]) * STZ[q]) - O.half; };
        for (const q of [0, 1]) {
          const sg = q ? 1 : -1, r0 = (R.half > 2 ? 1.7 : 1.3) * sn, D = [];
          for (let k = 0; k < Math.min(n >> 1, 26); k++) { const i = a + st * k; D.push(eO(SX[i] - STZ[i] * R.half * sg, SZ[i] + STX[i] * R.half * sg)); }
          let ok = false, r = r0; const f = (d) => (d < 0 ? r * Math.max(0, 1 + d / 1.6) : d < r * 2.2 ? r * Math.pow(1 - d / (r * 2.2), 2.3) : 0);
          for (; r > 0.35; r *= 0.75) { ok = true; for (let k = 0; k < D.length && ok; k++) { const i = a + st * k, v = f(D[k]); if (D[k] < -0.3 || v < 0.05) continue; const u = (R.half + v + 0.2) * sg; if (houseDist(SX[i] - STZ[i] * u, SZ[i] + STX[i] * u) < 0.05) ok = false; } if (ok) break; }
          if (!ok) continue; stats.flares++; D.forEach((d, k) => { const i = a + st * k; F[q][i] = Math.max(F[q][i], f(d)); });
        }
      }
    }
    for (const q of [0, 1]) for (let i = 0; i < SX.length; i++) HW[q][i] += F[q][i];
    mX = NaN;
    // 圆头：几条路挤在街尾的地方，街尾那条方方的边会从别的路旁边戳出两个尖角 → 收成圆的
    stats.roundEnd = 0; const roundAt = [];
    for (const R of RD) {
      if (R.skip || R.rd.kind === 'avenue' || R.rd.kind === 'grandstair' || R.len < 8) continue;
      for (const e of [0, 1]) {
        const a = e ? R.i1 - 1 : R.i0, st = e ? -1 : 1; let ok = true;
        if (R.dead[e]) {   // 路的尽头（只通到人家门口的那 7 处）：收成一个圆头，一圈路缘石包住，两旁的铺地在最后 6 m 慢慢收到没有（2026-12-22 检查：以前一刀切平，石板直接碰着草）
          const r = R.half * 0.92; stats.deadRound = (stats.deadRound || 0) + 1;
          for (let k = 0; k * DS < 6; k++) {
            const i = a + st * k, d = r - k * DS; if (i < R.i0 || i >= R.i1) break; const w = sst(0.2, 6, k * DS); for (const V of VW) V[i] *= w;
            if (d > 0) { const h = Math.max(0.4, R.half - r + Math.sqrt(Math.max(0, r * r - d * d))); for (const q of [0, 1]) HW[q][i] = Math.min(HW[q][i], h); }
          }
          continue;
        }
        for (const O of RD) {
          if (O === R || O.skip || !ok || outBB(O, SX[a], SZ[a])) continue; let b = 1e9, q = -1; for (let j = O.i0; j < O.i1; j++) { const d = H2(SX[j] - SX[a], SZ[j] - SZ[a]); if (d < b) { b = d; q = j; } }
          if (b > O.half + 1.2) continue; const end = q - O.i0 < 6 || O.i1 - 1 - q < 6, dt = Math.abs(STX[a] * STX[q] + STZ[a] * STZ[q]);
          if ((!end && O.half > R.half - 1.05) || (end && dt > 0.75)) ok = false;   // 接在人家路中段（有喇叭口），或头对头直直接着
        }
        if (!ok) continue; const r = R.half * 0.8; stats.roundEnd++; roundAt.push([SX[a], SZ[a]]); (stats.roundList = stats.roundList || []).push(SX[a].toFixed(0) + ',' + SZ[a].toFixed(0));
        for (let k = 0; k * DS < r; k++) { const i = a + st * k, d = r - k * DS, w = R.half - r + Math.sqrt(Math.max(0, r * r - d * d)); if (i < R.i0 || i >= R.i1) break; for (const q of [0, 1]) HW[q][i] = Math.min(HW[q][i], Math.max(0.5, w)); }
      }
    }
    // 挤在同一个街尾的几条路，两旁的铺地一起收窄成 1 m（2026-12-22 检查：3 m 宽的石板绕着圆头转出去，从墙尽头戳进草坡，像鱼尾巴）
    for (const R of RD) if (!R.skip && R.hook) for (const e of [0, 1]) {
      const a = e ? R.i1 - 1 : R.i0, st = e ? -1 : 1; if (!roundAt.some((p) => H2(p[0] - SX[a], p[1] - SZ[a]) < 3.5)) continue;
      for (let k = 0; k * DS < 5; k++) { const i = a + st * k; if (i < R.i0 || i >= R.i1) break; const w = 0.3 + 0.7 * sst(1.5, 5, k * DS); for (const V of VW) V[i] *= w; }
    }
    mX = NaN;   // 半宽改过了，上次的答案作废
  }
  // 第 k 条附近的路：它旁边的铺地在这一点该多高（跟高度差不到 0.8 m 的别的路混着算 → 两条路之间的铺地是连续的）
  //   楼梯旁边的铺地只有平台那一小段：一律用平台的高度（以前拿楼梯半腰的高度，墙脚翘起一块斜石板）
  const vY = (k) => { const R = RD[nR[k]]; if (R.rd.kind !== 'stair' || R.rd.lane) return nY[k]; const a = SY[R.i0], b = SY[R.i1 - 1], y = nY[k], t = Math.abs(y - a) < Math.abs(y - b) ? a : b; return Math.min(t + 0.1, Math.max(t - 0.1, y)); };
  const vergeY = (k) => {
    let s = 0, w = 0; const yk = vY(k);
    for (let q = 0; q < nN; q++) { if (q !== k && (nE[q] > 7 || Math.abs(vY(q) - yk) > 0.55)) continue; const yq = vY(q), v = (q === k ? 1 : 1 - sst(0.2, 0.55, Math.abs(yq - yk))) / (Math.max(0, nE[q]) + 0.05) ** 2; s += yq * v; w += v; }
    return s / w - FLUSH;
  };
  // 铺地多宽：地面比路面低很多的那边（下坡）＝0，直接在路边立墙；靠近房子的地方加宽到房子脚下（门口跟路一样平，墙不会挡在门前）
  let hd = -1;   // 这一点离房子多远（用到才算）
  const vergeW = (k, x, z, h0) => {
    const g = nV[k]; if (g <= 0.1) return 0;
    let w = M_V; if (nE[k] > 1.5 && nE[k] < 7) { if (hd < -1e8) hd = houseDist(x, z); w += 3.2 * (1 - sst(0.4, 1.8, hd)); }
    return w * g;
  };
  const labelNear = (x, z, h0) => {
    let bi = -1;
    for (let k = 0; k < nN; k++) if (nE[k] <= 0 && (bi < 0 || nR[k] < nR[bi] || (nR[k] === nR[bi] && nE[k] < nE[bi]))) bi = k;
    if (bi >= 0) return nR[bi];
    let be = 1e9; hd = -1e9;
    for (let k = 0; k < nN; k++) if (nE[k] < 7 && nE[k] < be && nE[k] < vergeW(k, x, z, h0)) { be = nE[k]; bi = k; }
    return bi >= 0 ? VL(bi) : NAT;
  };
  // 手工修平的几处：[x, z, 平的半径, 高, 坡度, 1 垫高 / -1 削低]；4 米外慢慢回到原来的高度
  const HAND = [[392.3, -793.9, 0.3, 65.15, 1.35, -1], [-287.0, -513.7, 1.5, 22.94, 1.0, 1]];
  const natY = (x, z, h0) => { let y = natY0(x, z, h0); for (const [a, b, r, h, k, sg] of HAND) { const d = Math.hypot(x - a, z - b); if (d > 5.5) continue; const t = h - sg * k * Math.max(0, d - r), q = sg > 0 ? Math.max(y, t) : Math.min(y, t); y += (q - y) * sst(5.5, 3.5, d); } return y; };
  const natY0 = (x, z, h0) => {   // 自然坡地：跟路面差不多高的地方用缓坡接上，差得多的留着天然高度（交界处自己会立起墙）
    let sd = 0, sw = 0; hd = -1e9;
    for (let k = 0; k < nN; k++) {
      if (nE[k] > 13) continue;
      const w0 = vergeW(k, x, z, h0), t = Math.max(0, nE[k] - w0); if (t > 6.5) continue;
      const yv = vergeY(k), D = h0 - yv; let h;
      if (D > 0) { h = Math.min(h0, yv + 0.45 * t); h += (h0 - h) * sst(1.3, 2.1, D); }
      else { h = Math.max(h0, yv - 0.45 * t); h += (h0 - h) * sst(0.7, 1.2, -D); }
      const w = 1 / (t + 0.05) ** 2; sd += (h - h0) * (1 - sst(3.5, 6.5, t)) * w; sw += w;
    }
    return sw > 0 ? h0 + sd / sw : h0;
  };
  // 水门港（2026-12-21）：水门前本来是一片草坡 + 沙滩，离水三四十米。把门前挖成一个港池，水一直进到码头台前：
  //   码头台前沿（WG.z + 20.5）往湖那边、左右各 22 m 内挖到水下 3 m（22~27 m 是斜的岸）；大台阶那一条（左右各 12.5 m、从 WG.z + 12 起）也挖空——
  //   上面盖着 gates.js 的石板平台、码头台、台阶，都是实心一路到水下。数字要跟 gates.js 对得上
  const basin = (x, z, h) => {
    const dz = z - WG.z; if (dz < 11) return h;
    const dx = Math.abs(x - WG.x); if (dx > 27.5) return h;
    const k = Math.max(sst(27, 22, dx) * sst(20.3, 21.6, dz), sst(16.5, 12.5, dx) * sst(11.5, 12.6, dz));
    return k > 0 ? Math.min(h, h + (-3 - h) * k) : h;
  };
  const labY = (l, x, z, h0) => {   // 已经 near 过：这一块在这里多高
    if (l === NAT) return natY(x, z, h0);
    const k = l >= VERGE ? pickR(VR(l), VC(l)) : pickR(l); if (k >= 0) return l >= VERGE ? vergeY(k) : roadTop(k);
    return h0;
  };
  const labelAt = (x, z, h0) => { near(x, z); return nN ? labelNear(x, z, h0) : NAT; };
  const heightAs = (l, x, z, h0) => { near(x, z); return basin(x, z, nN ? labY(l, x, z, h0) : h0); };   // 当成 l 这一块时多高
  // 走路、摆东西用的地面：路面里＝路面高 − 0.35（别的文件一直这样约定：站在路上要自己加 0.35）；路外＝真正看到的地面
  // 读存档的时候改用一整张方格表 OG（六十五万格：一格格放进 Map 要花两三百毫秒、占几十 MB）：[数字（没有的是 NaN）, 从第几格 x、z 开始, 宽, 高]
  let OG = null; const ov1 = (i, j) => { if (!OG) return OV.get(i * 65536 + j); const a = i - OG[1], b = j - OG[2]; if (a < 0 || b < 0 || a >= OG[3] || b >= OG[4]) return undefined; const v = OG[0][b * OG[3] + a]; return v === v ? v : undefined; };
  const OV = new Map(), ovAt = (x, z) => {   // 旁边四格平均着算（不会一格一格跳）
    if (!OG && !OV.size) return undefined; const y0 = ov1(Math.floor(x * 2), Math.floor(z * 2)); if (y0 === undefined) return undefined;
    const u = x * 2 - 0.5, v = z * 2 - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; let s = 0, w = 0;
    for (const [p, q, k] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) { const y = ov1(p, q); if (y !== undefined && Math.abs(y - y0) < 1.2) { s += y * k; w += k; } }
    return w > 1e-6 ? s / w : y0;
  };   // 压平过的小块（见 buildGround）：0.5 m 一格 → 新高度
  const hook = (x, z, h0) => { const ov = ovAt(x, z); near(x, z); if (ov !== undefined && !(nN && isRoadLab(labelNear(x, z, h0)))) return ov; if (!nN) return basin(x, z, h0); const l = labelNear(x, z, h0), y = labY(l, x, z, h0); return basin(x, z, isRoadLab(l) ? y - SINK : y); };
  setTerrace(hook);
  // 真正看到的地面（路上＝路面、路外＝铺地 / 坡地）
  const topY = (x, z) => { const h0 = islandH0(x, z), ov = ovAt(x, z); near(x, z); if (ov !== undefined && !(nN && isRoadLab(labelNear(x, z, h0)))) return ov; if (!nN) return basin(x, z, h0); return basin(x, z, labY(labelNear(x, z, h0), x, z, h0)); };
  const meshH = topY;
  const roadInfo = (x, z) => {   // 在路面里：盖在最上面的那条路；不在：最近的那条
    near(x, z); let bi = -1;
    for (let k = 0; k < nN; k++) if (nE[k] <= 0 && (bi < 0 || nR[k] < nR[bi] || (nR[k] === nR[bi] && nE[k] < nE[bi]))) bi = k;
    if (bi < 0) for (let k = 0; k < nN; k++) if (bi < 0 || nE[k] < nE[bi]) bi = k;
    return bi < 0 ? null : { edge: nE[bi], y: roadTop(bi), R: RD[nR[bi]] };
  };
  const onRoad = (x, z) => { near(x, z); for (let k = 0; k < nN; k++) if (nE[k] <= 0) return true; return false; };
  const eachRoad = (x, z, cb) => { near(x, z); const n = nN, r = [], e = []; for (let k = 0; k < n; k++) { r.push(nR[k]); e.push(nE[k]); } for (let k = 0; k < n; k++) cb(RD[r[k]], e[k] + RD[r[k]].half); };
  const fineAt = (x, z) => { near(x, z); let v = false; for (let k = 0; k < nN; k++) { if (nE[k] < 4.4) return true; if (nE[k] < 6.4) v = true; } return v && houseDist(x, z) < 4.5; };   // 铺地最宽 3 m，只有房子前面会加宽到 6.2 m

  // 哪里铺石板、哪里长草（自然坡地里）：先一格格照「平不平、离房子和路多近」定，再把太小的一块并进旁边——广场上不会漏出一块块碎草斑
  const PM = { s: 2, x0: -430, z0: -1010, w: 440, h: 380 };
  const makePM = () => {
    const { s, x0, z0, w, h } = PM, g = new Uint8Array(w * h), k0 = 3;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + i * s, z = z0 + j * s, hd2 = houseDist(x, z), r = roadInfo(x, z), e = r ? r.edge : 99;
      if (Math.min(hd2, e) > 13) continue;
      const st = H2(islandH0(x + k0, z) - islandH0(x - k0, z), islandH0(x, z + k0) - islandH0(x, z - k0)) / (2 * k0);
      let park = false; for (const p of lay.parks || []) if (H2(x - p.x, z - p.z) < p.r) park = true;
      if ((!park && st < 0.2) || hd2 < 0.6) g[j * w + i] = 1;
    }
    for (let q = 0; q < 3; q++) { const a = g.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { let c = 0; for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) c += a[(j + b) * w + i + d]; g[j * w + i] = c >= 5 ? 1 : 0; } }
    const seen = new Uint8Array(w * h), st = [];
    for (let k = 0; k < w * h; k++) {   // 连在一起的一块：草不到 90 格（360 平方米以下、又不是公园）并成石板；石板不到 30 格并成草
      if (seen[k]) continue; const v = g[k], mem = []; st.push(k); seen[k] = 1;
      while (st.length) { const c = st.pop(); mem.push(c); const i = c % w; for (const d of [i > 0 ? c - 1 : -1, i < w - 1 ? c + 1 : -1, c - w, c + w]) if (d >= 0 && d < w * h && !seen[d] && g[d] === v) { seen[d] = 1; st.push(d); } }
      if (mem.length < (v ? 30 : 45)) for (const c of mem) g[c] = v ? 0 : 1;
    }
    // 底图是 2 m 一格的 0 / 1，斜着的边是一级级楼梯 → 抹顺（大约 3 m 范围内取平均），一半的地方当分界（2026-12-22 检查：石板边一排 2 m 的大锯齿）
    //   城外一律是草（map.js 照 inCity 分），那条硬边先往里收一格，不然分界还是跟着粗格子断开
    const ct = new Int8Array(w * h).fill(-1), city = (i, j) => { if (i < 0 || j < 0 || i >= w || j >= h) return 0; const k = j * w + i; if (ct[k] < 0) ct[k] = inCity(x0 + i * s, z0 + j * s) ? 1 : 0; return ct[k]; };
    const f = new Float32Array(w * h), t = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (g[j * w + i]) { let ok = 1; for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1 && ok; a++) ok = city(i + a, j + b); f[j * w + i] = ok; }
    for (let q = 0; q < 4; q++) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; t[k] = (f[i > 0 ? k - 1 : k] + 2 * f[k] + f[i < w - 1 ? k + 1 : k]) / 4; }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; f[k] = (t[j > 0 ? k - w : k] + 2 * t[k] + t[j < h - 1 ? k + w : k]) / 4; }
    }
    for (let k = 0; k < w * h; k++) f[k] = Math.min(1, Math.max(0, 0.78 + (f[k] - 0.5) * 2.4));   // 0.78＝map.js 分石板 / 草的那条线
    PM.g = f;
  }; if (!lay.lazyPave) makePM();   // 有存档就先不算（restore 会放回来）
  const paveMask = (x, z) => {
    if (!PM.g) makePM(); const { s, x0, z0, w, h, g } = PM, u = (x - x0) / s, v = (z - z0) / s, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0;
    const a = u - i, b = v - j, k = j * w + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + w] * (1 - a) + g[k + w + 1] * a) * b;
  };
  // 这一小块（左上角 x, z、大小 w × d）里有没有石板和草的分界经过
  const paveEdge = (x, z, w, d) => { let a = 9, b = -9; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const m = paveMask(x + (w * i) / 2, z + (d * j) / 2); if (m < a) a = m; if (m > b) b = m; } return a < 0.84 && b > 0.7; };
  const paveK = (x, z) => { const h0 = islandH0(x, z), l = labelAt(x, z, h0); return l !== NAT ? 1 : paveMask(x, z); };

  // ---------- 5) 房子重新落地 ----------
  if (!SV) for (const h of lay.houses) {
    if (!h.floors) continue;
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw), at = (a, b) => [h.x + a * c - b * s, h.z + a * s + b * c];
    let gmin = 1e9;
    for (const a of [-h.w / 2, 0, h.w / 2]) for (const b of [-h.d / 2, 0, h.d / 2]) { const [x, z] = at(a, b); gmin = Math.min(gmin, islandH(x, z)); }
    h.base = Math.min(h.base, gmin - 0.8);
    if (h.kind === 'asuna') continue;   // 亚丝娜的家：室内照原来的楼层做的，不动
    const f0old = h.top - h.floors * 3.4 + 0.05;
    let best = null;
    for (const [a, b] of [[0, -h.d / 2 - 0.9], [0, h.d / 2 + 0.9], [-h.w / 2 - 0.9, 0], [h.w / 2 + 0.9, 0]]) {
      const [x, z] = at(a, b), r = roadInfo(x, z);
      if (r && r.edge < 3.2 && (!best || r.edge < best.edge)) best = r;
    }
    let f0 = f0old;
    if (best) { f0 = Math.min(f0old + 1.2, Math.max(f0old - 4.4, best.y - FLUSH + 0.12)); stats.reground++; if (f0 < f0old - 0.6) stats.doorsDown++; }
    let nf = Math.max(1, Math.round((h.top - f0) / 3.4 - 0.2)), FH = (h.top - f0) / (nf + 0.2);
    if (FH > 3.9) { nf++; FH = (h.top - f0) / (nf + 0.2); }
    if (FH < 2.8 && nf > 1) { nf--; FH = (h.top - f0) / (nf + 0.2); }
    if (FH < 2.8) h.top = f0 + (nf + 0.2) * 3.0;
    h.floors = nf; h.g0 = f0 - h.base;
  }

  // ---------- 6) 路面、梯级（照每一点的高度铺；伸进大路里的部分沿着大路的边切掉）----------
  const pv = { pos: [], col: [], road: [], idx: [] };   // 路面：map.js 用路面的材质画。road＝[沿路几米, 离中线几米, 哪种路, 0 平面 / -1 踢面 / 1 梯级前沿]
  let GAPS = []; const parSegs = [];                    // parSegs＝每一小截矮墙的中线 [x0, z0, x1, z1]（走路挡人用）
  const wl = { pos: [], nor: [], uv: [], idx: [] };     // 石墙、矮墙：实心的，map.js 用石墙的材质画
  const wk = { pos: [], nor: [], uv: [], idx: [] };     // 路缘石、藏在里面垫底的石面：同一种材质，但不投影子（太矮，投了也看不出来，省一半三角面）
  const at = (f) => {   // 路上任意一点（f＝取样点，可以带小数）
    const i = Math.floor(f), t = f - i, j = t > 1e-6 ? i + 1 : i;
    const tx = STX[i] + (STX[j] - STX[i]) * t, tz = STZ[i] + (STZ[j] - STZ[i]) * t, l = H2(tx, tz) || 1;
    return { x: SX[i] + (SX[j] - SX[i]) * t, z: SZ[i] + (SZ[j] - SZ[i]) * t, tx: tx / l, tz: tz / l, h0: HW[0][i] + (HW[0][j] - HW[0][i]) * t, h1: HW[1][i] + (HW[1][j] - HW[1][i]) * t, s: SS[i] + (SS[j] - SS[i]) * t, y: SY[i] + (SY[j] - SY[i]) * t, f };
  };
  // 离「盖在这条路上面的大路」多远（负的＝在大路里，这里不用铺）
  const over = (rI, x, z) => { near(x, z); let e = 1e9; for (let k = 0; k < nN; k++) if (nR[k] < rI && nE[k] < e) e = nE[k]; return e; };
  const joinDy = (rI, x, z, y) => { if (!RD[rI].joins) return 0; near(x, z); const k = pickR(rI); return k >= 0 ? nY[k] - y : 0; };   // 路口过渡把这一点抬高 / 压低多少
  const weld = new Map();   // 同一个位置、同一种面的点共用（斜坡之间明暗才连得顺；踏面、踢面分开＝硬边）
  const pvV = (P) => { const key = Math.round(P[0] * 200) + ',' + Math.round(P[1] * 200) + ',' + Math.round(P[2] * 200) + ',' + (P[6] < 0 ? -1 : 0) + ',' + P[5], o = weld.get(key); if (o !== undefined) return o; weld.set(key, pv.pos.length / 3); pv.pos.push(P[0], P[1], P[2]); pv.col.push(P[7], P[8], P[9]); pv.road.push(P[3], P[4], P[5], P[6]); return pv.pos.length / 3 - 1; };
  const mixV = (A, B, t) => A.map((v, i) => v + (B[i] - v) * t);
  // 一个三角面：伸进大路的部分切掉（交点用「离大路边多远」直接找，三次就准到毫米）
  const LAP = 0.08;   // 小路的路面多伸进大路底下 8 cm、低 3 毫米（低 1.2 cm 会露出大路侧面一条白线；2026-12-22 第二轮检查：大路的边是弯的，小路照直线切，中间漏一条 5 cm 宽、1 m 长的月牙缝）
  const pvTri = (rI, A, B, C, clip, lv = 0) => {
    if (!clip) { pv.idx.push(pvV(A), pvV(B), pvV(C)); return; }
    const cutP = [], V = [A, B, C], ov = (x, z) => over(rI, x, z) + LAP, e = V.map((p) => ov(p[0], p[2])), poly = [];
    if (lv < 3) {   // 两头都在大路里、中间却不在（两条大路夹着的尖角）：对半切再看，不然整片丢掉、露出底下的垫层
      const M = [0, 1, 2].map((i) => mixV(V[i], V[(i + 1) % 3], 0.5)), m = M.map((p) => ov(p[0], p[2])), g = mixV(M[0], C, 1 / 3);
      let two = 0; if (!lv) { near(g[0], g[2]); for (let k = 0; k < nN; k++) if (nR[k] < rI && Math.abs(nE[k]) < 0.7) two++; }   // 三条路碰头的地方：先切一次
      if (two > 1 || m.some((d, i) => d > 0.04 && e[i] <= 0 && e[(i + 1) % 3] <= 0) || (e.every((d) => d <= 0) && ov(g[0], g[2]) > 0.04)) { pvTri(rI, A, M[0], M[2], clip, lv + 1); pvTri(rI, M[0], B, M[1], clip, lv + 1); pvTri(rI, M[2], M[1], C, clip, lv + 1); pvTri(rI, M[0], M[1], M[2], clip, lv + 1); return; }
    }
    if (e[0] <= 0 && e[1] <= 0 && e[2] <= 0) return;
    for (let i = 0; i < 3; i++) {
      const p = V[i], q = V[(i + 1) % 3], a = e[i], b = e[(i + 1) % 3];
      if (a > 0) { if (a < 0.05) { const l = p.slice(); l[1] -= 0.003 * (1 - a / 0.05); poly.push(l); } else poly.push(p); }
      if ((a > 0) !== (b > 0)) {
        let t0 = 0, t1 = 1, ea = Math.max(-4, Math.min(4, a)), eb = Math.max(-4, Math.min(4, b)), t = 0.5;
        for (let r = 0; r < 9; r++) { t = r % 2 ? (t0 + t1) / 2 : t0 + (t1 - t0) * (ea / ((ea - eb) || 1)); const m = ov(p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t); if ((m > 0) === (a > 0)) { t0 = t; ea = Math.max(-4, Math.min(4, m)); } else { t1 = t; eb = Math.max(-4, Math.min(4, m)); } }
        const c = mixV(p, q, t); c[1] -= 0.003; poly.push(c); cutP.push(c);
      }
    }
    if (poly.length < 3) return; const ids = poly.map(pvV);
    for (let i = 1; i + 1 < ids.length; i++) pv.idx.push(ids[0], ids[i], ids[i + 1]);
    if (cutP.length === 2) down(cutP[0], cutP[1]);
  };
  // 切口、路口、路的尽头：往下封一片 0.45 m 的石面（2026-12-22：台阶一级级、旁边的路是斜的，接口上下差几厘米，斜着看会看穿到湖）
  const down = (A, B, dep = 0.45) => { const lo = (p) => { const q = p.slice(); q[1] -= dep; q[6] = -1; return q; }, up = (p) => { const q = p.slice(); q[6] = -1; return q; }; const a = pvV(up(A)), b = pvV(up(B)), c = pvV(lo(B)), d = pvV(lo(A)); pv.idx.push(a, b, c, a, c, d); };
  const sink = (rI, p) => { near(p[0], p[2]); let c = -1; for (let k = 0; k < nN; k++) if (nR[k] < rI && nE[k] < -0.02 && (c < 0 || nR[k] < nR[c])) c = k; if (c < 0) return p; const y = roadTop(c) - 0.2; if (p[1] <= y) return p; const q = p.slice(); q[1] = y; return q; };   // 已经伸进大路里的点压到大路面以下
  // 一截路面：c0 → c1；y0 / y1＝不给就照沿路的高度（斜坡），给了就是平的踏面
  let LV = 0;
  // 哪种路＋这里比标准宽度窄 / 宽多少（花纹的边石跟着路边走）：小数部分 0.3＝标准，大 0.1＝窄 1 m，小 0.1＝宽 1 m（ground.js 的 ROAD 照这个算）
  const kidOf = (R, c, f) => R.kid + 0.3 + Math.min(0.65, Math.max(-0.27, (R.half - c.h0 - (c.h1 - c.h0) * f) / 10));
  const sealRow = (R, rI, c, y, col) => {
    const m = Math.max(2, Math.round(R.half * 1.6)), row = []; for (let j = 0; j <= m; j++) { const u = -c.h0 + ((c.h0 + c.h1) * j) / m, x = c.x - c.tz * u, z = c.z + c.tx * u, d = joinDy(rI, x, z, c.y); row.push([[x, y + Math.max(0, d), z, c.s, u, kidOf(R, c, j / m), -1, ...col], Math.abs(d), over(rI, x, z)]); }
    for (let j = 0; j < m; j++) if ((row[j][2] > -0.2 || row[j + 1][2] > -0.2) && Math.max(row[j][1], row[j + 1][1]) > 0.004) {
      const A = row[j], B = row[j + 1], dep = 0.3 + Math.max(A[1], B[1]), ea = A[2] + LAP + 0.02, eb = B[2] + LAP + 0.02;
      if (ea > 0 === eb > 0) { down(ea > 0 ? A[0] : sink(rI, A[0]), eb > 0 ? B[0] : sink(rI, B[0]), dep); continue; }
      const c = mixV(A[0], B[0], Math.min(0.98, Math.max(0.02, ea / (ea - eb)))), S = sink(rI, (ea > 0 ? B : A)[0]), low = c.slice(); low[1] = Math.min(c[1], S[1]);
      if (ea > 0) { down(A[0], c, dep); down(low, S, dep); } else { down(S, low, dep); down(c, B[0], dep); }
    }
  };
  // 路面两边多伸出 7 cm 压住铺地（挨着别的路的地方不伸，不然两层叠在一起会闪）
  const lip = (rI, x, z) => { near(x, z); for (let k = 0; k < nN; k++) if (nR[k] !== rI && nE[k] < 0.16) return 0; return 0.07; };
  const strip = (R, rI, c0, c1, y0, y1, col, clip, kind0 = 0, kind1 = 0, in0 = 0, in1 = 0) => {
    const half = R.half, m = clip ? Math.max(2, Math.round(half * 2 / 1.25)) : 1, row = (c, y, kd) => {
      const o = []; for (let j = 0; j <= m; j++) { const t = -half + (2 * half * j) / m, u0 = (t * (t < 0 ? c.h0 : c.h1)) / half, u = j > 0 && j < m ? u0 : u0 + (j ? 1 : -1) * lip(rI, c.x - c.tz * u0, c.z + c.tx * u0), x = c.x - c.tz * u, z = c.z + c.tx * u; o.push([x, y + (LV ? 0 : joinDy(rI, x, z, c.y)), z, c.s, u, kidOf(R, c, j / m), kd, col[0], col[1], col[2]]); } return o;
    };
    const A = row(c0, y0, kind0), B = row(c1, y1, kind1);
    for (let j = 0; j < m; j++) { pvTri(rI, A[j], B[j], A[j + 1], clip); pvTri(rI, A[j + 1], B[j], B[j + 1], clip); }
    if (clip && kind0 >= 0 && c1.s - c0.s > 0.02) for (const j of [0, m]) if (over(rI, (A[j][0] + B[j][0]) / 2, (A[j][2] + B[j][2]) / 2) > -0.3) down(sink(rI, A[j]), sink(rI, B[j]), LV ? 0.8 : 0.45);   // 接口附近：路的两侧也封
  };

  // 路边一圈（左边一路到尾、横过尾巴、右边一路回来、横过头）：每一点要哪种边——0 开口（接着别的路）/ 1 路缘石 / 2 矮墙（外面掉下去超过 1.1 m）
  const outline = (R, rI) => {
    const P = [], half = R.half, n = R.i1 - R.i0, ss = 1;
    const add = (x, z, nx, nz, s) => P.push({ x, z, nx, nz, s });
    for (let i = 0; i < n; i += ss) { const c = at(R.i0 + i); add(c.x + c.tz * c.h0, c.z - c.tx * c.h0, c.tz, -c.tx, c.s); }
    { const c = at(R.i1 - 1), m = Math.round(half * 4); for (let k = 1; k < m; k++) { const t = -c.h0 + ((c.h0 + c.h1) * k) / m; add(c.x - c.tz * t, c.z + c.tx * t, c.tx, c.tz, c.s); P[P.length - 1].end = 1; } }
    for (let i = n - 1; i >= 0; i -= ss) { const c = at(R.i0 + i); add(c.x - c.tz * c.h1, c.z + c.tx * c.h1, -c.tz, c.tx, c.s); }
    { const c = at(R.i0), m = Math.round(half * 4); for (let k = 1; k < m; k++) { const t = c.h1 - ((c.h0 + c.h1) * k) / m; add(c.x - c.tz * t, c.z + c.tx * t, -c.tx, -c.tz, c.s); P[P.length - 1].end = 1; } }
    for (const p of P) {
      const ox = p.x + p.nx * 0.14, oz = p.z + p.nz * 0.14; let hit = 1e9, own = SY[R.i0];
      near(ox, oz); for (let k = 0; k < nN; k++) if (nR[k] !== rI && nE[k] < hit) hit = nE[k];
      //   （2026-12-22 检查：护墙外面又贴着一条路缘石，尽头露出一个尖齿）贴着（离那条路的边不到 0.4 m）又平行的，那条路自己有边
      if (hit > 0 && hit < 0.4 && !p.end) for (let k = 0; k < nN; k++) if (nR[k] < rI && nE[k] > 0 && nE[k] < 0.4) {
        const O = RD[nR[k]], i = Math.min(O.i1 - 1, Math.max(O.i0, O.i0 + Math.round((nS[k] - SS[O.i0]) / ((SS[O.i1 - 1] - SS[O.i0]) / (O.i1 - 1 - O.i0) || 1)))); if (Math.abs(p.nx * STX[i] + p.nz * STZ[i]) < 0.35) { hit = 0; break; }
      }
      near(p.x, p.z); { const k = pickR(rI); if (k >= 0) own = nY[k]; }
      // 伸进盖在上面的大路里：记下大路面多高（cov）、离大路边多远（eU），封口的竖片要压到大路面以下
      { let c = -1; p.eU = 1e9; for (let k = 0; k < nN; k++) if (nR[k] < rI) { if (nE[k] < p.eU) p.eU = nE[k]; if (nE[k] <= 0 && (c < 0 || nR[k] < nR[c])) c = k; } if (c >= 0) p.cov = roadTop(c); }
      // 梯级那一段：踏步是平的、没跟着接口过渡，路缘石照踏步的高度走（不然踏步的角从石条里戳出来）
      if (R.joins && !p.end) for (const r of runs) if (r.ri === rI && p.s >= SS[r.a] - 0.05 && p.s <= SS[r.b] + 0.05) { const i = Math.min(r.b - 1, Math.max(r.a, R.i0 + Math.floor((p.s - SS[R.i0]) / ((SS[R.i1 - 1] - SS[R.i0]) / (R.i1 - 1 - R.i0))))); own = Math.max(own, SY[i] + (SY[i + 1] - SY[i]) * Math.min(1, Math.max(0, (p.s - SS[i]) / ((SS[i + 1] - SS[i]) || 1)))); break; }
      p.y = own; p.e = hit; p.lo = 1e9;
      if (hit > 0) for (const d of [0.42, 0.9]) p.lo = Math.min(p.lo, topY(p.x + p.nx * d, p.z + p.nz * d));
      p.hi = p.y; if (hit > 0.5 && !p.end) for (const d of [0.05, 0.14, 0.34]) p.hi = Math.max(p.hi, Math.min(p.y + 0.75, topY(p.x + p.nx * d, p.z + p.nz * d)));   // 石条外面的草有多高
      p.st = hit <= 0 ? 0 : p.y - p.lo > 1.1 ? 2 : p.end && (R.gs || R.rd.kind === 'avenue' || (p.y - p.lo < 0.3 && !R.dead[p.s > (SS[R.i0] + SS[R.i1 - 1]) / 2 ? 1 : 0])) ? 0 : 1; if (p.end && p.st === 0 && hit > 0) p.e = 0;   // 路的尽头跟铺地一样平：不放石条，铺地直接接上
    }
    const N = P.length, w = (i) => (i + N) % N;
    // 2026-12-22 学第 43 层：外面也是石板、又跟路面一样平的地方，不放凸起的路缘石（st＝3，只把边封住）——路面自己画着一圈平的边石，
    //   在广场中间再凸起一条，不是断头就是斜插在铺地里。靠草地、外面低下去的地方才放
    if (!R.gs) {
      //   2026-12-23 upKerb：外面的铺地比路高 7～70 公分的地方照放（以前只剩一片光秃秃的立面，全城 100 段、813 米；再高的有挡土墙）；修道院脚下 34 米内画的是岩石、不是石板，也照放
      for (const p of P) { if (p.st !== 1 || p.y - p.lo > 0.16) continue; const up = p.hi - p.y; if (up > 0.07 && up < 0.7) continue; const x = p.x + p.nx * 0.6, z = p.z + p.nz * 0.6, l = labelAt(x, z, islandH0(x, z)); if ((l !== NAT || paveMask(x, z) > 0.6) && !(H2(x - CASTLE.x, z - CASTLE.z) < 170 && abbeyDist(x, z) < 34)) { p.st = 3; p.fl = 1; } }
      for (const [v, u, len] of [[3, 1, 6], [1, 3, 7]]) for (let i = 0; i < N;) { let j = i; while (j < N && P[j].st === P[i].st) j++; if (P[i].st === v && j - i < len && (P[w(i - 1)].st === u || P[w(j)].st === u) && (v === 3 || P.slice(i, j).every((p) => p.y - p.lo < 0.3 && p.hi - p.y < 0.12))) for (let k = i; k < j; k++) P[k].st = u; i = j; }   // 不到 3 m 的一小截并进旁边
    }
    if (R.gs) for (const p of P) if (p.st && p.s >= SS[R.i0 + R.gs[0]] - 1 && p.s <= SS[R.i0 + R.gs[1]] + 1) p.st = 2;   // 天阶：两边整条栏杆墙
    const s0 = P.map((p) => p.st);
    for (let i = 0; i < N; i++) if (s0[i] === 1 || s0[i] === 3) for (let d = -3; d <= 3; d++) if (s0[w(i + d)] === 2) { P[i].st = 2; break; }   // 矮墙两头多伸 1.5 m
    for (let i = 0; i < N; i++) if (P[i].st === 2) for (const g of GAPS) if (H2(g[0] - P[i].x, g[1] - P[i].z) < 2.0) { P[i].st = 1; break; }   // 石板桥接到门口的地方：矮墙开口
    if (!R.gs) for (let i = 1; i < N;) { if (P[i].st !== 1 || P[i - 1].st !== 2) { i++; continue; } let j = i; while (j < N && P[j].st === 1) j++; if (j < N && P[j].st === 2 && j - i < 7 && !P.slice(i, j).some((p) => GAPS.some((g) => H2(g[0] - p.x, g[1] - p.z) < 2.2))) for (let k = i; k < j; k++) P[k].st = 2; i = j + 1; }   // 中间断开不到 3 m：接起来
    if (!R.gs) for (let i = 0; i < N;) { let j = i; while (j < N && P[j].st === P[i].st) j++; if (P[i].st === 2 && j - i < 8) for (let k = i; k < j; k++) P[k].st = 1; i = j; }   // 不到 3 m 的一小截矮墙不要
    if (!R.gs) for (let i = 0; i < N;) { let j = i; while (j < N && P[j].st === P[i].st) j++; if (P[i].st === 1 && j - i <= 4 && P.slice(i, j).every((p) => p.fl)) for (let k = i; k < j; k++) P[k].st = 3; i = j; }   // 2026-12-23：矮墙头和路口中间，外面本来就跟路一样平的那一两米不放（以前柱子脚前面躺着两块歪歪的石条）
    return P;
  };
  // 断面（往旁边几米, 多高, 哪种石头：0 墙身的石块 / 1 磨平的石条）
  //   p.kh＝露出地面几成：接着路口、断头的那一端 0.9 m 内慢慢降到跟地面一样平（无障碍坡口那种），不再露出一个石头断面
  const kerbProf = (p) => { const T = p.y + Math.max(0, (p.hi ?? p.y) - p.y) * p.kh; return [[-0.045, p.y - 0.2, 1], [-0.045, T + 0.002 + 0.053 * p.kh, 1], [-0.01, T - 0.015 + 0.095 * p.kh, 1], [0.26, T - 0.015 + 0.095 * p.kh, 1], [0.26, Math.min(p.lo, p.y) - 1.1, 0]]; };
  const parProf = (hgt, w) => (p) => { const T = p.y + hgt, D = Math.max(0, p.y - p.lo), b = Math.min(0.5, 0.045 * D); return [[-0.045, p.y - 0.35, 0], [-0.045, T - 0.16, 1], [-0.05, T - 0.16, 1], [-0.05, T - 0.03, 1], [-0.02, T, 1], [w + 0.06, T, 1], [w + 0.06, T - 0.16, 1], [w, T - 0.16, 0], [w + b, p.lo - 1.2, 0]]; };
  const edgeStones = (R, rI) => {
    const P = outline(R, rI), N = P.length; if (!P.some((p) => p.st)) return;
    // 从开口的地方开始绕，整圈都没有开口就当成一个圈
    let st = P.findIndex((p, i) => P[(i + N - 1) % N].st !== p.st); const loop = st < 0; if (loop) st = 0;
    for (let i = 0; i < N;) {
      let j = i; const a = P[(st + i) % N].st; while (j < N && P[(st + j) % N].st === a) j++;
      const seal = () => {   // 开口（接着别的路、或跟铺地一样平）：沿路边往下封一片。先连成长线、省掉直路上多余的点再画
        const L = []; const flushL = () => { if (L.length > 1) { const T = thin(L, 0.008, 0.012, 12); for (let k = 1; k < T.length; k++) { const p = T[k - 1], q = T[k], l = H2(q.x - p.x, q.z - p.z), b = wk.pos.length / 3; if (p.h && q.h) continue; wk.pos.push(p.x, p.y + 0.004, p.z, q.x, q.y + 0.004, q.z, q.x, q.y - (q.dp || 0.45), q.z, p.x, p.y - (p.dp || 0.45), p.z); for (let v = 0; v < 4; v++) wk.nor.push(p.nx, 0, p.nz);
          wk.uv.push(p.s, 0.45, 1, 1, p.s + l, 0.45, 1, 1, p.s + l, 0, 1, 0.6, p.s, 0, 1, 0.6); wk.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } } L.length = 0; };
        // 2026-12-22 检查：小路伸进大路的那一截，竖片照小路自己的高度画，比大路面高 7~12 cm，像一把刀片斜立在路上（全城十几处）→ 一过大路的边就压到大路面以下
        const low = (y, cov) => (cov === undefined ? y : Math.min(y, cov - 0.2)), pt = (p, y) => ({ ...p, y, lo: y, dp: p.lo < 1e8 && p.cov === undefined ? Math.min(3, Math.max(0.45, y - p.lo + 0.7)) : 0.45, y0: p.y, c0: p.cov, h: p.cov !== undefined });
        for (let k = i - 1; k <= j; k++) {
          const p = P[(st + k + N) % N], a0 = L[L.length - 1];
          if (a0) {
            const l = H2(p.x - a0.x, p.z - a0.z); if (l < 0.01) continue; if (l > 2) flushL();
            else if ((a0.c0 === undefined) !== (p.cov === undefined)) {   // 正好跨过大路的边：在边上断开成一高一低两点
              const t = Math.min(0.95, Math.max(0.05, a0.eU / ((a0.eU - p.eU) || 1))), y = a0.y0 + (p.y - a0.y0) * t, mk = (u, v, h = false) => ({ ...p, h, cov: undefined, x: a0.x + (p.x - a0.x) * u, z: a0.z + (p.z - a0.z) * u, s: a0.s + (p.s - a0.s) * u, y: v, lo: v, y0: y, c0: undefined }), g = Math.min(0.02, 0.04 * l) / l;
              if (p.cov !== undefined) L.push(mk(t, y), mk(t + g, low(y, p.cov), true)); else L.push(mk(t - g, low(y, a0.c0), true), mk(t, y));
            }
          }
          L.push(pt(p, low(p.y, p.cov)));
        }
        flushL();
      };
      if (!a || a === 3) seal();
      if (a && a !== 3) {
        const run = []; for (let k = i; k <= (loop ? j : j - 1); k++) run.push(P[(st + k) % N]);
        const ext = (q, r, last) => {   // 头尾：接着别的路的，伸到那条路的边上；接着另一种边的，伸过去碰到它
          const nb = P[(st + r + N) % N]; if (loop || nb.st === 3) return; const g = nb.st === 0 ? Math.min(1, Math.max(0, q.e / ((q.e - nb.e) || 1))) : a === 2 ? 0 : 1;
          if (g > 0.02) { const m = { ...q, x: q.x + (nb.x - q.x) * g, z: q.z + (nb.z - q.z) * g, y: q.y + (nb.y - q.y) * g }; if (last) run.push(m); else run.unshift(m); }
        };
        ext(run[0], i - 1, false); ext(run[run.length - 1], j, true);
        const pts = run.filter((p, k) => k === 0 || H2(p.x - run[k - 1].x, p.z - run[k - 1].z) > 0.04);
        for (let q = 0; q < 2; q++) { const y = pts.map((p) => p.lo); for (let k = 0; k < pts.length; k++) pts[k].lo = Math.min(y[Math.max(0, k - 1)], y[k], y[Math.min(pts.length - 1, k + 1)]); }
        for (let q = 0; q < 4; q++) { const y = pts.map((p) => (p.hi ?? p.y) - p.y); for (let k = 0; k < pts.length; k++) { const a = y[Math.max(0, k - 1)], b = y[Math.min(pts.length - 1, k + 1)]; pts[k].hi = pts[k].y + (q < 2 ? Math.max(a, y[k], b) : (a + 2 * y[k] + b) / 4); } }
        if (pts.length > 1) {
          // 往外是哪边：照第一点的外法线定
          let vote = 0; for (let k = 1; k < pts.length; k++) { const A = pts[k - 1], B = pts[k]; vote += -(B.z - A.z) * (A.nx + B.nx) + (B.x - A.x) * (A.nz + B.nz); } const sd = vote > 0 ? 1 : -1;
          if (a === 1) {
            const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + H2(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
            const L = cum[cum.length - 1], w0 = P[(st + i - 1 + N) % N].st === 2, w1 = P[(st + j) % N].st === 2; if (!loop && L < 1.6 && !(w0 && w1)) { seal(); i = j; continue; }
            for (let k = 0; k < pts.length; k++) pts[k] = { ...pts[k], kh: loop ? 1 : Math.min(w0 ? 1 : sst(0, 0.9, cum[k]), w1 ? 1 : sst(0, 0.9, L - cum[k])) };
            kbPut(thin(pts, 0.045, 0.035, 9), (p) => p.y + Math.max(0, (p.hi ?? p.y) - p.y) * p.kh - 0.015 + 0.095 * p.kh);
            stats.kerb += extrude(wk, thin(pts, 0.045, 0.035, 9), sd, pts.some((p) => p.y - p.lo > 0.3) ? (p) => { const K = kerbProf(p), l = K.pop(), y = Math.max(l[1] + 0.01, p.y - 0.14); return [...K, [0.26, y, 0], l]; } : kerbProf, loop); }
          else {
            kbPut(thin(pts, 0.025, 0.03), (p) => p.y + (R.gs ? 1.12 : 0.88), R.gs ? 2 : 1);
            stats.parapet += extrude(wl, thin(pts, 0.025, 0.03), sd, R.gs ? parProf(1.12, 0.46) : parProf(0.88, 0.34), loop);
            // 两头各一个收头石墩（比墙高一点、宽一点），墙不会就这样断掉
            RUNID++; if (!loop && !R.gs) for (const e of [0, 1]) {
              const p = e ? pts[pts.length - 1] : pts[0], q = e ? pts[pts.length - 2] : pts[1], l = H2(p.x - q.x, p.z - q.z) || 1, tx = (p.x - q.x) / l, tz = (p.z - q.z) / l, c = { ...p }, a2 = { ...p, x: p.x - tx * 0.42, z: p.z - tz * 0.42 }, b2 = { ...p, x: p.x + tx * 0.06, z: p.z + tz * 0.06 };
              const ux = e ? tx : -tx, uz = e ? tz : -tz;   // 先记着，等全部矮墙做完再摆（remesh 最后面）：中心＝墙头往里 0.18、往外 0.18 米
              PEND.push({ id: RUNID, ux, uz, y: c.y, lo: c.lo, x: c.x - tx * 0.18 - uz * sd * 0.18, z: c.z - tz * 0.18 + ux * sd * 0.18, tx, tz, one: () => { extrude(wl, e ? [a2, b2] : [b2, a2], sd, () => { const T = c.y + 1.02; return [[-0.06, c.y - 0.4, 0], [-0.06, T - 0.14, 1], [-0.1, T - 0.14, 1], [-0.1, T - 0.02, 1], [-0.06, T + 0.02, 1], [0.44, T + 0.02, 1], [0.48, T - 0.02, 1], [0.48, T - 0.14, 1], [0.42, T - 0.14, 0], [0.42 + 0.04 * Math.max(0, c.y - c.lo), c.lo - 1.2, 0]]; }); } });
            }
            for (let k = 1; k < pts.length; k++) parSegs.push([pts[k - 1].x + pts[k - 1].nx * 0.17, pts[k - 1].z + pts[k - 1].nz * 0.17, pts[k].x + pts[k].nx * 0.17, pts[k].z + pts[k].nz * 0.17]);
            for (let k = 1; k < pts.length; k++) PSEG.push([...parSegs[parSegs.length - pts.length + k], pts[k - 1].y, pts[k].y, RUNID, pts[k].lo]);
          }
        }
      }
      i = j; if (loop) break;
    }
  };

  // 2026-12-21：map.js 定好门以后再叫一次 remesh(gaps)，gaps＝[x, z]…（路边矮墙要开口的地方：石板桥接到门口）
  const KB = new Map(), kbPut = (P, top, par = 0) => {
    for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], s = [a.x, a.z, top(a), a.y, b.x, b.z, top(b), b.y, a.nx, a.nz, b.nx, b.nz, par]; for (let i = Math.floor(Math.min(a.x, b.x) - 0.45); i <= Math.floor(Math.max(a.x, b.x) + 0.45); i++) for (let j = Math.floor(Math.min(a.z, b.z) - 0.45); j <= Math.floor(Math.max(a.z, b.z) + 0.45); j++) { const q = i * 65536 + j, l = KB.get(q); if (l) l.push(s); else KB.set(q, [s]); } }
  };
  const kerbAt = (x, z) => { let bd = 0.42, r = null; for (const s of KB.get(Math.floor(x) * 65536 + Math.floor(z)) || []) { const dx = s[4] - s[0], dz = s[5] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))), d = H2(s[0] + dx * t - x, s[1] + dz * t - z); if (d < bd) { bd = d; const nx = s[8] + (s[10] - s[8]) * t, nz = s[9] + (s[11] - s[9]) * t, l = H2(nx, nz) || 1; r = { T: s[2] + (s[6] - s[2]) * t, y: s[3] + (s[7] - s[3]) * t, x: s[0] + dx * t, z: s[1] + dz * t, nx: nx / l, nz: nz / l, P: s[12] }; } } return r; };
  let PEND = [], PSEG = [], RUNID = 0;   // 矮墙的墙头、每一小段（摆收头石墩用）
  const remesh = (gaps) => {
    PEND = []; PSEG = []; RUNID = 0;
    GAPS = gaps || []; KB.clear(); weld.clear(); pv.pos.length = pv.col.length = pv.road.length = pv.idx.length = 0; for (const w of [wl, wk]) w.pos.length = w.nor.length = w.uv.length = w.idx.length = 0; runs.length = 0; parSegs.length = 0;
    for (const k of ['steps', 'stairRuns', 'ramps', 'parapet', 'kerb', 'cutWall', 'walls']) stats[k] = 0;
    RD.forEach((R, rI) => {
      if (R.skip) return;
      const col = (KIND_COL[R.rd.kind] || [0xD2, 0xCC, 0xC0]).map((v) => (v / 255) ** 2.2), a0 = R.i0, n = R.i1 - R.i0;
      if (n < 2) return;
      // 哪些点附近有大路（只有那里要切）
      const cl = new Uint8Array(n); for (let i = 0; i < n; i++) cl[i] = over(rI, SX[a0 + i], SZ[a0 + i]) < R.half + (R.joins ? 4.6 : 1.2) ? 1 : 0;
      // 接口把高度改过的地方也要横着切几块（2026-12-22：以前只看上面有没有大路，隔壁一截没切，中间差一点点高就裂一条缝）
      if (R.joins) { const c2 = cl.slice(); for (let i = 0; i < n; i++) { if (cl[i]) continue; const a = a0 + i; for (const t of [-R.half, 0, R.half]) if (Math.abs(joinDy(rI, SX[a] - STZ[a] * t, SZ[a] + STX[a] * t, SY[a])) > 0.001) { for (let d = -2; d <= 2; d++) if (i + d >= 0 && i + d < n) c2[i + d] = 1; break; } } cl.set(c2); }
      const clip = (p, q) => { for (let i = Math.max(0, Math.floor(p)); i <= Math.min(n - 1, Math.ceil(q)); i++) if (cl[i]) return true; return false; };
      const st = stepFlags(R);
      let i = 0;
      while (i < n - 1) {
        if (!st[i] || !st[i + 1]) {   // 斜坡：1 m 一段；又直又平顺的地方一段 2 m
          // 弯道上一段太长，直线会离开圆弧（铺地是照圆弧切的），中间漏一条细月牙缝：弓高超过 6 mm 就不再加长（2026-12-22）
          const bow = (q) => { for (const H of HW) for (let m = i + 1; m < q; m++) if (Math.abs(H[a0 + m] - H[a0 + i] - ((H[a0 + q] - H[a0 + i]) * (m - i)) / (q - i)) > 0.008) return 1;   // 宽度在变的地方（喇叭口、圆头）：弧线不能拉成直线
            const th = Math.acos(Math.min(1, STX[a0 + i] * STX[a0 + q] + STZ[a0 + i] * STZ[a0 + q])); return (SS[a0 + q] - SS[a0 + i] + R.half * th) * th / 8; };
          let j = i + 1; if (j < n - 1 && !(st[j] && st[j + 1]) && bow(j + 1) < 0.006) j++;
          while (j < n - 1 && j < i + 4 && !cl[j] && !(st[j] && st[j + 1]) && bow(j + 1) < 0.006 && Math.abs(SY[a0 + j] - (SY[a0 + i] + ((SY[a0 + j + 1] - SY[a0 + i]) * (j - i)) / (j + 1 - i))) < 0.015) j++;
          strip(R, rI, at(a0 + i), at(a0 + j), SY[a0 + i], SY[a0 + j], col, clip(i, j)); stats.ramps++;
          i = j; continue;
        }
        let j = i; while (j < n - 1 && st[j + 1]) j++;   // 梯级的一段 [i, j]
        const ya = SY[a0 + i], dy = SY[a0 + j] - ya, up = dy >= 0 ? 1 : -1, ns = Math.round(Math.abs(dy) / RISE);
        if (tinyRun(dy, SS[a0 + j] - SS[a0 + i])) {   // 只有两三级、又不陡的碎台阶不做，当成一小段缓坡
          for (let k = i; k < j; k++) strip(R, rI, at(a0 + k), at(a0 + k + 1), SY[a0 + k], SY[a0 + k + 1], col, clip(k, k + 1)); i = j; continue;
        }
        const rise = dy / ns, ym = new Float64Array(j - i + 1); let run = ya;
        for (let k = i; k <= j; k++) { run = up > 0 ? Math.max(run, SY[a0 + k]) : Math.min(run, SY[a0 + k]); ym[k - i] = up > 0 ? Math.min(run, ya + dy) : Math.max(run, ya + dy); }
        const edges = [i]; let k = i;
        for (let q = 0; q < ns; q++) {   // 高度走到半级的地方＝这一级踢面
          const lv = ya + (q + 0.5) * rise;
          while (k < j && (up > 0 ? ym[k + 1 - i] < lv : ym[k + 1 - i] > lv)) k++;
          const y0 = ym[k - i], y1 = ym[Math.min(j, k + 1) - i], t = Math.abs(y1 - y0) < 1e-9 ? 0 : Math.min(1, Math.max(0, (lv - y0) / (y1 - y0)));
          edges.push(Math.min(j, k + t));
        }
        edges.push(j);
        const BV = 0.028;   // 前沿磨圆一条 2.8 cm 的斜边（太阳一照每一级都有一道亮边）
        LV = 1; if (R.joins) { sealRow(R, rI, at(a0 + i), ya, col); sealRow(R, rI, at(a0 + j), ya + dy, col); }
        for (let q = 0; q <= ns; q++) {
          const f0 = edges[q], f1 = Math.max(edges[q + 1], f0 + 1e-3), c0 = at(a0 + f0), c1 = at(a0 + Math.min(j, f1)), y = ya + q * rise, cf = clip(f0, f1);
          const move = (c, d) => ({ ...c, x: c.x + c.tx * d, z: c.z + c.tz * d, s: c.s + d });
          const b0 = q > 0 && up > 0, b1 = q < ns && up < 0;   // 这块踏面的哪一头是前沿
          const A = b0 ? move(c0, BV) : c0, B = b1 ? move(c1, -BV) : c1;
          strip(R, rI, A, B, y, y, col, cf, b0 ? 1 : 0, b1 ? 1 : 0);
          if (q < ns) {
            const yb = y + rise;
            if (up > 0) { strip(R, rI, c1, c1, y, yb - BV, col, cf, -1, -1); strip(R, rI, c1, move(c1, BV), yb - BV, yb, col, cf, 1, 1); }
            else { strip(R, rI, move(c1, -BV), c1, y, y - BV, col, cf, 1, 1); strip(R, rI, c1, c1, y - BV, yb, col, cf, -1, -1); }
          }
        }
        LV = 0; stats.steps += ns; stats.stairRuns++;
        runs.push({ ri: rI, a: a0 + i, b: a0 + j, ns, rise, legA: R.i0, legB: R.i1 - 1, cutA: a0, cutB: R.i1 - 1 });   // 检查用
        i = j;
      }
      edgeStones(R, rI);
    });
    // 路口两片石板高低差没有立面的几处（2026-12-23 扫出来的，斜着看会看穿到湖水）：附近「没有邻居」的边往下垂一片
    {
      const SK = [[353.17, -718.93, 1.2], [285.0, -722.58, 1.1], [225.82, -742.42, 1.1], [-301.0, -694.12, 0.5], [350.15, -661.09, 0.5], [358.64, -706.53, 0.5], [248.19, -679.33, 0.5], [304.57, -753.92, 0.5]];
      const V = pv.pos, Q = pv.idx, E = new Map(), kk = (i) => Math.round(V[i * 3] * 250) + ',' + Math.round(V[i * 3 + 1] * 250) + ',' + Math.round(V[i * 3 + 2] * 250), nQ = Q.length;
      for (let t = 0; t < nQ; t += 3) {
        const x = V[Q[t] * 3], z = V[Q[t] * 3 + 2], s = SK.find((q) => Math.abs(x - q[0]) < 3.5 && Math.abs(z - q[1]) < 3.5); if (!s) continue;
        for (let e = 0; e < 3; e++) { const i = Q[t + e], j = Q[t + (e + 1) % 3], u = kk(i), v = kk(j); if (u === v) continue; const id = u < v ? u + '|' + v : v + '|' + u, r = E.get(id); if (r) r.c++; else E.set(id, { c: 1, i, j, s }); }
      }
      const add = (i, dy) => { pv.pos.push(V[i * 3], V[i * 3 + 1] - dy, V[i * 3 + 2]); pv.col.push(...pv.col.slice(i * 3, i * 3 + 3)); pv.road.push(...pv.road.slice(i * 4, i * 4 + 4)); return pv.pos.length / 3 - 1; };
      for (const { c, i, j, s } of E.values()) {
        if (c !== 1 || Math.abs(V[i * 3 + 1] - V[j * 3 + 1]) > 0.3 || H2((V[i * 3] + V[j * 3]) / 2 - s[0], (V[i * 3 + 2] + V[j * 3 + 2]) / 2 - s[1]) > s[2]) continue;
        const a = add(i, 0), b = add(j, 0), c2 = add(j, 0.3), d = add(i, 0.3); Q.push(a, b, c2, a, c2, d); stats.skirt = (stats.skirt || 0) + 1;
      }
    }
    // 收头石墩（2026-12-23 改成最后才摆）：以前每道墙头各放一根，两道墙在转角碰头就有两三根不同角度的叠成一团
    {
      const pier = (x, z, tx, tz, h, y0, T) => { const nx = -tz, nz = tx, q = (k) => ({ x: x + tx * k, z: z + tz * k, nx, nz, y: T - 1, lo: y0, kh: 1 }); extrude(wl, [q(-h), q(h)], 1, () => [[-h, y0, 0], [-h, T - 0.14, 1], [-h - 0.04, T - 0.14, 1], [-h - 0.04, T - 0.02, 1], [-h, T + 0.02, 1], [h, T + 0.02, 1], [h + 0.04, T - 0.02, 1], [h + 0.04, T - 0.14, 1], [h, T - 0.14, 0], [h, y0, 0]]); };
      const used = new Uint8Array(PEND.length); stats.pier = [0, 0, 0]; stats.link = 0; stats.linkAt = [];
      {   // 先补口子：两根墙头相隔 0.9～3.2 米、差不多一样高、中间不压到路、也不是留给门口石板桥的
        const PR = []; for (let i = 0; i < PEND.length; i++) for (let j = i + 1; j < PEND.length; j++) {
          const A = PEND[i], B = PEND[j], d = H2(B.x - A.x, B.z - A.z); if (d < 0.9 || d > 3.2 || Math.abs(A.y - B.y) > 0.9) continue;
          const ex = (B.x - A.x) / d, ez = (B.z - A.z) / d, fa = A.tx * ex + A.tz * ez, fb = -(B.tx * ex + B.tz * ez); if (Math.max(fa, fb) < 0.35 || Math.min(fa, fb) < -0.6) continue;   // 至少一头朝着对方
          let ok = true, lo = Math.min(A.lo, B.lo); for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) { const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t; near(x, z); for (let k = 0; k < nN; k++) if (nE[k] < -0.12) ok = false; if (GAPS.some((g) => H2(g[0] - x, g[1] - z) < 2.4) || houseDist(x, z) < 0.25) ok = false; lo = Math.min(lo, topY(x, z)); }
          if (ok) PR.push([d, A, B, lo]);
        }
        const done = new Set(); for (const [, A, B, lo] of PR.sort((a, b) => a[0] - b[0])) {
          if (done.has(A) || done.has(B)) continue; done.add(A); done.add(B); const d = H2(B.x - A.x, B.z - A.z), nx = -(B.z - A.z) / d, nz = (B.x - A.x) / d, h = 0.17, q = (P) => ({ x: P.x, z: P.z, nx, nz, y: P.y, lo, kh: 1 });
          extrude(wl, [q(A), q(B)], 1, (p) => { const T = p.y + 0.88; return [[-h, lo - 1.2, 0], [-h, T - 0.16, 1], [-h - 0.05, T - 0.16, 1], [-h - 0.05, T - 0.03, 1], [-h - 0.02, T, 1], [h + 0.02, T, 1], [h + 0.05, T - 0.03, 1], [h + 0.05, T - 0.16, 1], [h, T - 0.16, 0], [h, lo - 1.2, 0]]; });
          parSegs.push([A.x, A.z, B.x, B.z]); PSEG.push([A.x, A.z, B.x, B.z, A.y, B.y, -1, lo]); stats.link++; stats.linkAt.push([+((A.x + B.x) / 2).toFixed(1), +((A.y + B.y) / 2).toFixed(1), +((A.z + B.z) / 2).toFixed(1), +d.toFixed(2)]);
        }
      }
      for (let i = 0; i < PEND.length; i++) {
        if (used[i]) continue; used[i] = 1; const A = PEND[i], G = [A];
        for (let j = i + 1; j < PEND.length; j++) { const B = PEND[j]; if (!used[j] && Math.abs(B.y - A.y) < 1.2 && H2(B.x - A.x, B.z - A.z) < 0.9) { used[j] = 1; G.push(B); } }
        if (G.length > 1) {   // 挤在一起的：合成一根，大小刚好盖住全部
          const x = G.reduce((a, q) => a + q.x, 0) / G.length, z = G.reduce((a, q) => a + q.z, 0) / G.length, far = Math.max(...G.map((q) => H2(q.x - x, q.z - z)));
          pier(x, z, A.tx, A.tz, Math.min(0.62, 0.3 + far), Math.min(...G.map((q) => q.lo)) - 1.2, Math.max(...G.map((q) => q.y)) + 1.04); stats.pier[1]++; continue;
        }
        let hit = null, bd = 0.42;   // 顶到别道墙中间的：摆正在那道墙的中线上
        for (const [x0, z0, x1, z1, y0, y1, id, lo] of PSEG) {
          if (id === A.id || Math.abs(x0 - A.x) > 8 || Math.abs(z0 - A.z) > 8) continue; const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((A.x - x0) * dx + (A.z - z0) * dz) / L2)), x = x0 + dx * t, z = z0 + dz * t, d = H2(x - A.x, z - A.z), y = y0 + (y1 - y0) * t;
          if (d < bd && Math.abs(y - A.y) < 1.2) { bd = d; const l = Math.sqrt(L2); hit = [x, z, dx / l, dz / l, y, lo]; }
        }
        if (hit) { pier(hit[0] + (A.x - hit[0]) * 0.35, hit[1] + (A.z - hit[1]) * 0.35, hit[2], hit[3], 0.36 + bd * 0.35, Math.min(A.lo, hit[5]) - 1.2, Math.max(A.y, hit[4]) + 1.04); stats.pier[2]++; continue; }
        const i0 = wl.idx.length; A.one(); A.rg = [i0, wl.idx.length]; stats.pier[0]++;
      }
    }
    // 转角石墩（手工两根）：[中心 x, z, 走向 tx, tz, 半宽, 墙脚, 顶]
    for (const [x, z, tx, tz, h, y0, T] of [[269.32, -742.02, 0.16, -0.987, 0.5, 77.1, 81.52], [294.65, -714.72, 0.966, 0.26, 0.46, 52.0, 57.97]]) {
      const nx = -tz, nz = tx, q = (k) => ({ x: x + tx * k, z: z + tz * k, nx, nz, y: T - 1, lo: y0, kh: 1 }), sd = (-tz * nx + tx * nz) > 0 ? 1 : -1;
      extrude(wl, [q(-h), q(h)], sd, () => [[-h, y0, 0], [-h, T - 0.14, 0], [-h - 0.04, T - 0.14, 1], [-h - 0.04, T - 0.02, 1], [-h, T + 0.02, 1], [h, T + 0.02, 1], [h + 0.04, T - 0.02, 1], [h + 0.04, T - 0.14, 1], [h, T - 0.14, 0], [h, y0, 0]]);
    }
    stats.pvTris = pv.idx.length / 3; stats.wlTris = wl.idx.length / 3;
  };
  if (!lazyMesh) remesh([]);

  // ---------- 7) 地面（map.js 叫：给格子、给「再加工」函数——城堡平台、岩峰、岸线）----------
  // 回传 { pos, idx, lab, stats }；顺手把两块地高度不一样的交界砌成石墙，放进 wl
  const buildGround = (grid, post) => {
    // 天然高度：细格子先用粗一格的取样内插（天然地形本来就很平顺），省一半时间
    const hs = new Map(), Q = 2.1, h0at = (x, z) => {
      const i = Math.floor(x / Q), j = Math.floor(z / Q), g = (a, b) => { const k = a * 65536 + b; let v = hs.get(k); if (v === undefined) { v = islandH0(a * Q, b * Q); hs.set(k, v); } return v; };
      const a = x / Q - i, b = z / Q - j; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
    };
    const G = buildPartition({ ...grid, K: 4, under: (x, z) => { near(x, z); let c = 0; for (let k = 0; k < nN; k++) if (nE[k] < 2.6) c++; return c > 1; }, under3: (x, z) => { near(x, z); let c = 0; for (let k = 0; k < nN; k++) if (nE[k] < 1.7) c++; return c > 2; }, fine: fineAt, plain: (x, z) => { const m = paveMask(x, z); return m < 0.6 ? 0 : m > 0.92 ? 1 : m; }, edge: (l, x, z, w, d) => l === NAT && (paveEdge(x, z, w, d) || (!!grid.shore && grid.shore(x, z, w, d))), tiny: true,
      // 路口尖角（见 groundmesh.js 的 fill）：tip＝有两条路的边都从这一格旁边经过；edgeAt＝离最近的路边多远（负的＝在路里）
      tip: (x, z) => { near(x, z); let a = 9, b = 9; for (let k = 0; k < nN; k++) { const e = nE[k]; if (e < a) { b = a; a = e; } else if (e < b) b = e; } return b < 1.6 && a < 1.3 && a > -0.95; },
      // 尖角补成哪一块：一律跟着最近那条路的铺地（石板）；比路面高 / 低 30 cm 以上的（旁边立着墙）不补
      tipLab: (x, z, h0) => { const l = labelAt(x, z, h0); if (isRoadLab(l)) return null; let b = -1; for (let k = 0; k < nN; k++) if (b < 0 || nE[k] < nE[b]) b = k; const y = roadTop(b), v = VL(b); return Math.abs(labY(l, x, z, h0) - y) > 0.3 ? null : l === NAT ? v : l; },
      edgeAt: (x, z) => { near(x, z); let a = 9; for (let k = 0; k < nN; k++) if (nE[k] < a) a = nE[k]; return a; },
      // 路底垫的那层：有梯级的地方多沉 15 cm（2026-12-22 第二轮检查：平地转上楼梯的折角上，1.25 m 一格拉直线会从第一级踏面上冒出来一小片白石头，24 处）
      sinkV: (l, x, z) => { const R = RD[l]; near(x, z); const k = pickR(l); if (k < 0) return 0.2; const i = R.i0 + Math.round((nS[k] - SS[R.i0]) / DS), p = Math.max(R.i0, Math.min(R.i1 - 1, i - 4)), q = Math.min(R.i1 - 1, Math.max(R.i0, i + 4)); return Math.abs(SY[q] - SY[p]) > 0.06 * Math.abs(SS[q] - SS[p]) ? 0.35 : 0.2; }, h0: h0at, label: labelAt, height: (l, x, z, h0) => post(x, z, heightAs(l, x, z, h0)), isRoad: isRoadLab, sink: (l, x, z) => {
      const R = RD[l]; near(x, z); const k = pickR(l); let d = R.kid >= 3 ? 0.11 : 0.07; if (k < 0) return d;
      { const i = R.i0 + Math.round((nS[k] - SS[R.i0]) / DS), p = Math.max(R.i0, Math.min(R.i1 - 1, i - 4)), q = Math.min(R.i1 - 1, Math.max(R.i0, i + 4)); if (Math.abs(SY[q] - SY[p]) > 0.11 * Math.abs(SS[q] - SS[p])) d = 0.22; }   // 有梯级的地方：踏面会比斜线低一级（16 cm），以前只沉 11~13 cm，地就从踏面上冒出来
      // 这一点也落在别的路里（路口拐角，方格切出来的交界跟真正的路边差几十厘米）：压到低的那条路面以下 10 cm（2026-12-22 检查：路口角上冒出一条条白色小石片，高 5~40 cm，全城 28 处）
      for (let m = 0; m < nN; m++) if (m !== k && nE[m] < 0.3) d = Math.max(d, Math.min(1.5, roadTop(k) - roadTop(m) + 0.1));
      return d; },   // 垫在路面底下多深：有梯级的地方深一点（踏面会比斜线低），路口平台处贴着
      skip: (x, z) => { for (const h of hIdx.get(hkey(x, z)) || []) { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z; if (Math.max(Math.abs(dx * c + dz * s) - h.w / 2, Math.abs(-dx * s + dz * c) - h.d / 2) < -0.9) { if (!hNo.has(h)) hNo.set(h, hNo.size + 1); return hNo.get(h); } } return 0; } });
    let putOV = null;   // 改过高度的三角面登记到走路用的高度表里
    // 夹在房子和墙之间的一小块（露在外面不到 14 平方米、跟四周都差一截高）：压平到旁边最长那条交界的高度（2026-12-22 检查：墙角边一块块楔形石头、孤零零的残墙）
    {
      const nv = G.lab.length, pr = new Int32Array(nv).map((_, i) => i), fd = (i) => { while (pr[i] !== i) { pr[i] = pr[pr[i]]; i = pr[i]; } return i; }, I = G.idx, P = G.pos;
      for (let k = 0; k < I.length; k += 3) { pr[fd(I[k])] = fd(I[k + 1]); pr[fd(I[k + 1])] = fd(I[k + 2]); }
      for (const s of G.segs) if (!isRoadLab(s[2]) && !isRoadLab(s[3]) && Math.abs(s[4] - s[6]) < 0.15 && Math.abs(s[5] - s[7]) < 0.15) { const a = s[0].v.get(s[2]), b = s[0].v.get(s[3]); if (a !== undefined && b !== undefined) pr[fd(a)] = fd(b); }
      const ar = new Float64Array(nv);
      for (let k = 0; k < I.length; k += 3) { const a = I[k], b = I[k + 1], c = I[k + 2], x = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, z = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3, A = Math.abs((P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]) - (P[c * 3] - P[a * 3]) * (P[b * 3 + 2] - P[a * 3 + 2])) / 2; const r = fd(a); if (ar[r] > 40) continue; if (houseDist(x, z) > 0.1) ar[r] += A; }
      const small = new Map();
      for (const s of G.segs) for (const [l, o, y0, y1] of [[s[2], s[3], 6, 7], [s[3], s[2], 4, 5]]) {
        if (isRoadLab(l)) continue; const v = s[0].v.get(l); if (v === undefined) continue; const r = fd(v); if (ar[r] >= 14) continue;
        const ov = s[0].v.get(o), ro = isRoadLab(o) ? -1 - o : ov === undefined ? -9e8 : fd(ov); if (ro >= 0 && (ro === r || ar[ro] < 14)) continue;
        let m = small.get(r); if (!m) small.set(r, (m = new Map())); let q = m.get(ro); if (!q) m.set(ro, (q = { L: 0, p: [], nat: o === NAT })); q.L += H2(s[1].x - s[0].x, s[1].z - s[0].z); const f = isRoadLab(o) ? FLUSH : 0; q.p.push([s[0].x, s[0].z, s[y0] - f], [s[1].x, s[1].z, s[y1] - f]);
      }
      const toNat = new Set(), tgt = new Map(); for (const [r, m] of small) { let b = null; for (const q of m.values()) if (!b || q.L > b.L) b = q; if (b) { tgt.set(r, b.p); if (b.nat) toNat.add(r); } }
      const newY = (r, x, z) => { let s = 0, w = 0; for (const [a, b, y] of tgt.get(r)) { const v = 1 / ((a - x) ** 2 + (b - z) ** 2 + 0.02); s += y * v; w += v; } return s / w; };
      if (tgt.size) {
        for (let i = 0; i < nv; i++) { const r = fd(i); if (tgt.has(r)) { P[i * 3 + 1] = newY(r, P[i * 3], P[i * 3 + 2]); if (toNat.has(r)) G.lab[i] = NAT; } }
        for (const s of G.segs) for (const [l, a, b] of [[s[2], 4, 5], [s[3], 6, 7]]) { if (isRoadLab(l)) continue; const v = s[0].v.get(l), u = s[1].v.get(l); if (v !== undefined && tgt.has(fd(v))) s[a] = P[v * 3 + 1]; if (u !== undefined && tgt.has(fd(u))) s[b] = P[u * 3 + 1]; }
      }
      // 城里的坡地抹顺（2026-12-22 检查：楼梯两旁、墙脚的铺石地鼓成一个个石包）：离路 9 m 以内的坡地，每一点跟旁边的点来回平均；交界线、远处的点不动
      const moved = new Uint8Array(nv);
      {
        const free = new Uint8Array(nv); for (let i = 0; i < nv; i++) if (G.lab[i] === NAT && !tgt.has(fd(i))) { const x = P[i * 3], z = P[i * 3 + 2]; if (Math.abs(x) > 760 || P[i * 3 + 1] < 3) continue; near(x, z); for (let k = 0; k < nN; k++) if (nE[k] < 9) { free[i] = 1; break; } }
        for (const s of G.segs) for (const c of [s[0], s[1]]) for (const v of c.v.values()) free[v] = 0;
        for (const v of G.patch) free[v] = 0; stats.tips = G.patch.length;
        const y0 = new Float64Array(nv); for (let i = 0; i < nv; i++) y0[i] = P[i * 3 + 1];
        for (let t = 0; t < 10; t++) {
          const sm = new Float64Array(nv), ct = new Float64Array(nv);
          for (let k = 0; k < I.length; k += 3) { if (G.lab[I[k]] !== NAT) continue; for (let q = 0; q < 3; q++) { const a = I[k + q], b = I[k + (q + 1) % 3]; if (!free[a] && !free[b]) continue; const d = 1 / (0.2 + H2(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2])); sm[a] += P[b * 3 + 1] * d; ct[a] += d; sm[b] += P[a * 3 + 1] * d; ct[b] += d; } }
          for (let i = 0; i < nv; i++) if (free[i] && ct[i]) { const y = 0.35 * P[i * 3 + 1] + (0.65 * sm[i]) / ct[i]; P[i * 3 + 1] = Math.min(y0[i] + 1.2, Math.max(y0[i] - 1.2, y)); }
        }
        let c = 0; for (let i = 0; i < nv; i++) if (free[i] && Math.abs(P[i * 3 + 1] - y0[i]) > 0.02) { moved[i] = 1; c++; } stats.smoothed = c;
        // 交界线上的点上面没动，旁边抹平以后它就单独翘着（2026-12-22 检查：房子墙角、楼梯边冒出二三十厘米到半米的小尖，全城 28 个）→ 降到跟旁边最高的一样，但不低于交界对面那块
        const oth = new Map(), top = new Map(); stats.spikes = 0;
        for (const s of G.segs) for (const [l, v, y] of [[s[2], s[0], s[6]], [s[2], s[1], s[7]], [s[3], s[0], s[4]], [s[3], s[1], s[5]]]) { if (l !== NAT) continue; const i = v.v.get(NAT); if (i !== undefined && !tgt.has(fd(i))) oth.set(i, Math.max(oth.has(i) ? oth.get(i) : -1e9, y)); }
        for (let k = 0; k < I.length; k += 3) { if (G.lab[I[k]] !== NAT) continue; for (let q = 0; q < 3; q++) { const a = I[k + q]; if (oth.has(a)) top.set(a, Math.max(top.has(a) ? top.get(a) : -1e9, P[I[k + (q + 1) % 3] * 3 + 1], P[I[k + (q + 2) % 3] * 3 + 1])); } }
        const low = new Set(); for (const [i, t] of top) { const y = Math.max(t + 0.02, oth.get(i)); if (P[i * 3 + 1] - y < 0.1 || P[i * 3 + 1] < 3 || Math.abs(P[i * 3]) > 760) continue; P[i * 3 + 1] = y; moved[i] = 1; low.add(i); stats.spikes++; }
        if (low.size) for (const s of G.segs) for (const [l, a, b] of [[s[2], 4, 5], [s[3], 6, 7]]) { if (l !== NAT) continue; const v = s[0].v.get(NAT), u = s[1].v.get(NAT); if (low.has(v)) s[a] = P[v * 3 + 1]; if (low.has(u)) s[b] = P[u * 3 + 1]; }
      }
      putOV = (need) => {
        for (let k = 0; k < I.length; k += 3) {   // 走路用的高度也换掉
          if (!need(I[k], I[k + 1], I[k + 2])) continue; const t = [0, 1, 2].map((q) => [P[I[k + q] * 3], P[I[k + q] * 3 + 1], P[I[k + q] * 3 + 2]]), [a, b, c] = t, d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]); if (Math.abs(d) < 1e-6) continue;
          const lx = Math.min(a[0], b[0], c[0]), hx = Math.max(a[0], b[0], c[0]), lz = Math.min(a[2], b[2], c[2]), hz = Math.max(a[2], b[2], c[2]);
          for (let i = Math.floor(lx * 2); i <= Math.floor(hx * 2); i++) for (let j = Math.floor(lz * 2); j <= Math.floor(hz * 2); j++) { const x = i / 2 + 0.25, z = j / 2 + 0.25, u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d; if (u >= -0.01 && v >= -0.01 && u + v <= 1.01) OV.set(i * 65536 + j, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v); }
        }
      };
      for (const v of G.relab) moved[v] = 1;   // 并过去的小块：走路的高度也跟着换
      putOV((a, b, c) => tgt.has(fd(a)) || moved[a] || moved[b] || moved[c]);
      stats.flattened = tgt.size;
    }
    // 交界的墙：高的那一块不是路（路边的矮墙、路缘石上面已经做了）、而且高差超过 0.3 m
    const keep = (s) => { const d0 = s[4] - s[6], d1 = s[5] - s[7], m = Math.abs(d0) > Math.abs(d1) ? d0 : d1; if (Math.abs(m) < 0.12) return 0; const up = m > 0 ? s[2] : s[3]; return isRoadLab(up) ? 0 : m > 0 ? 1 : 2; };
    const wallProf = (p) => { const T = p.hi + 0.05, D = Math.max(0, T - p.lo), b = Math.min(0.6, 0.06 * D), W = 0.37 - 0.3 * (p.tf || 0) + (p.lw || 0), lip = p.tf ? 0.07 * Math.max(0.03, 1 - sst(0, 0.5, p.tf)) : 0.07 * (1 - 0.93 * (p.lk || 0)); return [[-0.1 - b, p.lo - 1.0, 0], [-0.1, T, 1], [-0.1 - lip, T, 1], [-0.1 - lip, T + 0.1, 1], [-0.07 - lip, T + 0.13, 1], [W, T + 0.13, 1], [W, T - 0.02, 0], [W, Math.max(p.lo - 0.5, p.hi - 2.5), 0]]; };   // 朝里那面做深 2.5 米：里侧的地有时比墙顶低一米多，以前只做 0.4 米，墙底下漏空
    // 太短的挡土墙不立（2026-12-22）：露在外面不到 6 m、高低差不到 1.3 m 的，两边 3 m 内慢慢抹成一个缓坡，铺地就是连着的一整片
    {
      const P = G.pos, near2 = new Map(), key = (x, z) => Math.floor(x / 3.2) * 65536 + Math.floor(z / 3.2); stats.eased = 0;
      for (const c of chainSegs(G.segs, keep)) {
        // 一条线拆成一截截「露在房子外面」的来看（藏在房子里的那一半不算长、也不管它多高）
        const Q = c.pts, N = Q.length, out = new Uint8Array(N); for (let k = 0; k < N; k++) out[k] = Q[k].hi - Q[k].lo > 0.05 && houseDist(Q[k].x, Q[k].z) > 0.1 ? 1 : 0;
        for (let k = 0; k < N;) {
          if (!out[k]) { k++; continue; } let j = k, top = 0, len = 0; while (j < N && out[j]) { top = Math.max(top, Q[j].hi - Q[j].lo); if (j > k) len += H2(Q[j].x - Q[j - 1].x, Q[j].z - Q[j - 1].z); j++; }
          if (top >= 0.3 && top <= 1.4 && len <= 6) { stats.eased++; for (let m = Math.max(0, k - 4); m < Math.min(N, j + 4); m++) { const p = Q[m]; if (p.hi - p.lo > 1.8) continue; const q = key(p.x, p.z); let L = near2.get(q); if (!L) near2.set(q, (L = [])); L.push(p); } }
          k = j;
        }
      }
      const mv = new Uint8Array(P.length / 3); let any = false;
      if (near2.size) for (let i = 0; i < mv.length; i++) {
        if (isRoadLab(G.lab[i])) continue; const x = P[i * 3], z = P[i * 3 + 2]; let b = null, bd = 3.2; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const p of near2.get(key(x + u * 3.2, z + v * 3.2)) || []) { const d = H2(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } }
        if (!b) continue; const y = P[i * 3 + 1], side = Math.abs(y - b.hi) < Math.abs(y - b.lo) ? b.hi : b.lo; near(x, z); let e = 9; for (let k = 0; k < nN; k++) e = Math.min(e, nE[k]);
        const f = (1 - sst(0.05, 3.2, bd)) * sst(0.05, 1.2, e); if (f < 0.01) continue; P[i * 3 + 1] = y + ((b.hi + b.lo) / 2 - side) * f; mv[i] = 1; any = true;
      }
      if (any) { for (const s of G.segs) for (const [l, a, b] of [[s[2], 4, 5], [s[3], 6, 7]]) { if (isRoadLab(l)) continue; const v = s[0].v.get(l), u = s[1].v.get(l); if (v !== undefined && mv[v]) s[a] = P[v * 3 + 1]; if (u !== undefined && mv[u]) s[b] = P[u * 3 + 1]; } putOV((a, b, c) => mv[a] || mv[b] || mv[c]); }
    }
    // 碰到城堡挡土墙的扶壁：在扶壁里面收头；穿过去以后贴着城墙的那一小截不要（2026-12-23 检查：扶壁另一边冒出一截断掉的墙头）
    const BUTT = frontButts(), cutButt = (L) => {
      for (const B of BUTT) {
        const q = (p) => { const dx = p.x - B.x, dz = p.z - B.z; return [dx * B.d[0] + dz * B.d[1], dx * B.n[0] + dz * B.n[1]]; }, k = L.findIndex((p) => { const [a, o] = q(p); return Math.abs(a) < B.w - 0.15 && o > -0.4 && o < B.o; }); if (k < 0) continue;
        const stub = (Q) => Q[Q.length - 1].s - Q[0].s < 9 && Q.every((p) => q(p)[1] < 2.6), T = L.slice(k), E = L.slice(0, k + 1); if (stub(T)) { L = E; stats.cutButt = (stats.cutButt || 0) + 1; } else if (stub(E)) { let kl = k; while (kl + 1 < L.length) { const [a, o] = q(L[kl + 1]); if (Math.abs(a) < B.w - 0.15 && o > -0.4 && o < B.o) kl++; else break; } L = L.slice(kl); stats.cutButt = (stats.cutButt || 0) + 1; }
      }
      return L;
    };
    // WS：砌好的挡土墙每一小截 [x0, z0, x1, z1, 往高的那边 nx, nz, 头是不是墙头, 尾是不是墙头]
    const WS = new Map(), wsPut = (Q, sd, closed) => { for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], b = Q[i], l = H2(b.x - a.x, b.z - a.z); if (l < 1e-4) continue; const s = [a.x, a.z, b.x, b.z, (-(b.z - a.z) / l) * sd, ((b.x - a.x) / l) * sd, !closed && i === 1, !closed && i === Q.length - 1]; for (let u = Math.floor(Math.min(a.x, b.x) - 0.9); u <= Math.floor(Math.max(a.x, b.x) + 0.9); u++) for (let w = Math.floor(Math.min(a.z, b.z) - 0.9); w <= Math.floor(Math.max(a.z, b.z) + 0.9); w++) { const q = u * 65536 + w, L = WS.get(q); if (L) L.push(s); else WS.set(q, [s]); } } };
    const wsAt = (x, z) => { let bd = 0.9, r = null; for (const s of WS.get(Math.floor(x) * 65536 + Math.floor(z)) || []) { const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz, t0 = ((x - s[0]) * dx + (z - s[1]) * dz) / L2, t = Math.max(0, Math.min(1, t0)), l = Math.sqrt(L2); if ((t0 < 0 && s[6] && -t0 * l > 0.1) || (t0 > 1 && s[7] && (t0 - 1) * l > 0.1)) continue; const cx = s[0] + dx * t, cz = s[1] + dz * t, d = H2(x - cx, z - cz); if (d < bd) { bd = d; r = [cx, cz, s[4], s[5], (x - cx) * s[4] + (z - cz) * s[5]]; } } return r; };   // 最近的墙：[线上那一点, 往高的那边, 偏几米（负的＝在墙前面）]
    const DEL = [], CP = new Map(), flat = new Map(), mvTo = new Map(); for (const s of G.segs) for (const e of [s[0], s[1]]) { const k = e.x + ',' + e.z, o = CP.get(k); if (o) o.deg++; else CP.set(k, { e, deg: 1 }); }   // 切点：座标 → 那个点、几截线用到它（2＝一条线的中间）
    const SG = new Map(), force = new Map(); for (const s of G.segs) for (const e of [s[0], s[1]]) { const l = SG.get(e); if (l) l.push(s); else SG.set(e, [s]); } stats.grow = [];
    const KP = new Map(), kq = (x, z) => Math.floor(x) * 65536 + Math.floor(z); for (const s of G.segs) if (keep(s)) for (const e of [s[0], s[1]]) { const q = kq(e.x, e.z), l = KP.get(q); if (l) l.push(e); else KP.set(q, [e]); }   // 已经有墙的点
    const grow = (c, tail) => {
      const p = tail ? c.pts[c.pts.length - 1] : c.pts[0], cp = CP.get(p.x + ',' + p.z), tag = p.tag; if (!cp || p.hi - p.lo > 0.5) return; const add = [], seen = new Set(); const own = new Set(c.pts.map((q) => q.x + ',' + q.z)), wall = (o) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of KP.get(kq(o.x + a, o.z + b)) || []) if (!own.has(q.x + ',' + q.z) && H2(q.x - o.x, q.z - o.z) < 0.7) return true; return false; }; let e = cp.e, L = 0, ok = false;
      const eg = (x, z) => { near(x, z); let m = 9; for (let k = 0; k < nN; k++) m = Math.min(m, nE[k]); return m; }; if (eg(e.x, e.z) < 0.2) return;
      for (let k = 0; k < 16 && L < 5; k++) {
        const s = (SG.get(e) || []).find((s) => !seen.has(s) && !keep(s) && (s[2] + '|' + s[3] === tag || s[3] + '|' + s[2] === tag)); if (!s) break; seen.add(s); const o = s[0] === e ? s[1] : s[0]; L += H2(o.x - e.x, o.z - e.z);
        add.push(s); e = o; if (houseDist(o.x, o.z) < 0) break; if (eg(o.x, o.z) < 0.2 || (SG.get(o) || []).some((q) => keep(q)) || wall(o)) { ok = true; break; }
      }
      if (!ok || !add.length) return; for (const s of add) force.set(s, s[2] + '|' + s[3] === tag ? 1 : 2); stats.grow.push([+e.x.toFixed(1), +e.z.toFixed(1), +L.toFixed(1)]);
    };
    for (const c of chainSegs(G.segs, keep)) if (!c.closed && c.pts.some((p) => p.hi - p.lo > 0.6)) { grow(c, true); grow(c, false); }
    for (const c of chainSegs(G.segs, (s) => force.get(s) || keep(s))) {   // 中间补的那几段跟两头的墙接成同一道
      if (!c.pts.some((p) => p.hi - p.lo > 0.6)) continue;
      const sm0 = smoothLine(c.pts, c.closed, 0.6, 1), sm = c.closed || sm0.length < 3 ? sm0 : cutButt(sm0); const tall = c.pts.some((p) => p.hi - p.lo > 1.4 && houseDist(p.x, p.z) > 0.1); if (sm.length < 2 || sm[sm.length - 1].s - sm[0].s < (tall ? 1.2 : 3)) continue;   // 不到 3 m 的一小截不立墙（广场、墙角边上一块块孤零零的残墙）；高低差 1.4 米以上的照立
      { let vis = 0; for (let k = 1; k < sm.length; k++) { const a = sm[k - 1], b = sm[k]; if (Math.max(a.hi - a.lo, b.hi - b.lo) > 0.25 && houseDist((a.x + b.x) / 2, (a.z + b.z) / 2) > 0.15) vis += H2(b.x - a.x, b.z - a.z); } if (vis < (tall ? 0.7 : 3)) continue; if (vis < 3) (stats.shortWall = stats.shortWall || []).push([+c.pts[0].x.toFixed(1), +c.pts[0].z.toFixed(1), +vis.toFixed(1)]); }   // 露在房子外面的不到 3 m 也不要
      if (sm.length < sm0.length) for (const p of c.pts) { const cp = CP.get(p.x + ',' + p.z); if (!cp) continue; let bd = 9; for (let k = 1; k < sm.length; k++) { const a = sm[k - 1], b = sm[k], ex = b.x - a.x, ez = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1))); bd = Math.min(bd, H2(a.x + ex * t - p.x, a.z + ez * t - p.z)); } if (bd > 0.3) flat.set(cp.e, (p.hi + p.lo) / 2); }
      for (const p of sm) { const d = houseDist(p.x, p.z); if (d < 2.1) { p.hi -= 0.155 * (1 - sst(1.3, 2.1, d)); stats.flush = (stats.flush || 0) + 1; } }
      if (!c.closed) for (const e of [0, 1]) {
        const p = e ? sm[sm.length - 1] : sm[0], q = e ? sm[sm.length - 2] : sm[1], l = H2(p.x - q.x, p.z - q.z) || 1, dx = (p.x - q.x) / l, dz = (p.z - q.z) / l, eg = (x, z) => { near(x, z); let m = 9; for (let k = 0; k < nN; k++) m = Math.min(m, nE[k]); return m; }, e0 = eg(p.x, p.z);
        if (e0 > 0.2 && e0 < 1.5 && houseDist(p.x, p.z) > 0.1) for (let d = 0.1; d < 2.2; d += 0.1) { const x = p.x + dx * d, z = p.z + dz * d, m = eg(x, z); if (houseDist(x, z) < 0.05) break; if (m < 0.1) { const w = { ...p, x, z, s: p.s + (e ? d : -d) }; if (e) sm.push(w); else sm.unshift(w); stats.wallExt = (stats.wallExt || 0) + 1; break; } }
      }
      let v = 0; { const Q = thin(sm, 0.06, 0.06, 9); for (let k = 1; k < Q.length; k += Math.max(1, Q.length >> 3)) {   // 高的那一块在线的哪一边
        const a = Q[k - 1], b = Q[k], l = H2(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; v += topY(x + nx * 0.5, z + nz * 0.5) - topY(x - nx * 0.5, z - nz * 0.5);
      } } const sdv = v >= 0 ? 1 : -1;
      {   // capUp：里面的草比压顶还高的地方，压顶跟着抬（以前草盖过压顶，边上破成一齿一齿，全城 366 米）；房子旁边只抬到跟草一样平
        const n = sm.length, up = new Float64Array(n); let any = false; for (let k = 0; k < n; k++) {
          const p = sm[k], a = sm[Math.max(0, k - 1)], b = sm[Math.min(n - 1, k + 1)], l = H2(b.x - a.x, b.z - a.z) || 1, nx = (-(b.z - a.z) / l) * sdv, nz = ((b.x - a.x) / l) * sdv; let g = -1e9; for (const d of [0.14, 0.28, 0.4]) g = Math.max(g, topY(p.x + nx * d, p.z + nz * d));
          const u = g - (0.16 - 0.07 * sst(1.3, 2.1, houseDist(p.x, p.z))) - p.hi; if (u > 0.005 && p.hi - p.lo > 0.1) { up[k] = Math.min(0.45, u); any = true; }
        }
        if (any) { for (let q = 0; q < 4; q++) { const y = up.slice(); for (let k = 0; k < n; k++) { const a = y[Math.max(0, k - 1)], b = y[Math.min(n - 1, k + 1)]; up[k] = q < 1 ? Math.max(a, y[k], b) : (a + 2 * y[k] + b) / 4; } } for (let k = 0; k < n; k++) sm[k].hi += up[k]; stats.capUp = (stats.capUp || 0) + 1; }
      }
      // 路边石条、矮墙自己挡得住的那几截（cov）
      const kb = sm.map((p) => kerbAt(p.x, p.z)), cov = sm.map((p, k) => !!kb[k] && kb[k].T >= p.hi + 0.02 && p.hi - kb[k].y < 0.66), PC = [];
      if (c.closed || !cov.some(Boolean)) PC.push(null);
      else {
        const n = sm.length, cum = [0]; for (let k = 1; k < n; k++) cum.push(cum[k - 1] + H2(sm[k].x - sm[k - 1].x, sm[k].z - sm[k - 1].z));
        for (let k = 0; k < n;) { if (cov[k]) { k++; continue; } let j = k, over = 0; while (j < n && !cov[j]) { over = Math.max(over, kb[j] ? sm[j].hi - kb[j].T : 9); j++; } if (k > 0 && j < n && cum[j - 1] - cum[k] < 0.7 && over < 0.2) for (let i = k; i < j; i++) cov[i] = true; k = j; }   // 只冒出一两点的不算
        for (let k = 0; k < n; k++) if (kb[k] && !cov[k] && kb[k].T - sm[k].hi < 0.6) sm[k].hi = Math.max(sm[k].hi, kb[k].T - 0.1);   // 要砌墙的地方：帽石盖住底下的石条
        const RS = []; for (let k = 0; k < n;) {
          if (cov[k]) { k++; continue; } let j = k; while (j + 1 < n && !cov[j + 1]) j++; let a = k, b = j; while (a > 0 && cum[k] - cum[a] < 1.6) a--; while (b < n - 1 && cum[b] - cum[j] < 1.6) b++;
          const o = RS[RS.length - 1]; if (o && a <= o.b) { o.b = b; o.j = j; } else RS.push({ a, b, k, j }); k = j + 1;
        }
        // toPier：墙头 3.4 米内就是矮墙的尽头（中间只有一小截石条）→ 不收头，照石条那条线一路接过去、跟矮墙对齐，中间那根石墩拿掉（以前中间缺一口，一高一低）
        const toPier = (p, q) => {   // p＝墙头那一点，q＝它里面一点
          let E = null, bd = 3.6; for (const e of PEND) { const d = H2(e.x - p.x, e.z - p.z); if (d > bd || d < 0.15 || Math.abs(e.y - p.hi) > 3) continue; const wx = (p.x - e.x) / d, wz = (p.z - e.z) / d; if (wx * e.tx + wz * e.tz < 0.6 || (p.x - q.x) * wx + (p.z - q.z) * wz > 0) continue; bd = d; E = e; }
          if (!E) return null; const k0 = kerbAt(p.x, p.z), k1 = kerbAt(E.x, E.z); if (!k0 || !k1 || Math.abs(k1.y - E.y) > 0.4) return null;
          const n = Math.max(2, Math.ceil(bd / 0.3)), O = [], r0 = p.hi - k0.y, r1 = 0.685; for (let i = 1; i <= n; i++) {
            const t = i / n, x = p.x + (E.x - p.x) * t, z = p.z + (E.z - p.z) * t, K = kerbAt(x, z); if (!K || GAPS.some((g) => H2(g[0] - x, g[1] - z) < 2.2)) return null;
            const m = -0.07 + 0.13 * sst(0.3, 1, t); O.push({ ...p, x: K.x + K.nx * m, z: K.z + K.nz * m, hi: K.y + r0 + (r1 - r0) * t, lo: Math.min(K.y, topY(K.x + K.nx * 0.5, K.z + K.nz * 0.5)) - 0.1, tf: 0, lk: sst(0.3, 1, t) });
          }
          (stats.toPier = stats.toPier || []).push([+p.x.toFixed(1), +p.hi.toFixed(1), +p.z.toFixed(1), +bd.toFixed(1)]); if (E.rg) DEL.push(E.rg); return O;
        };
        for (const r of RS) {
          {   // 露在外面、石条又挡不住的不到半米：不砌（以前门口立着一小截残墙）；只比石条高不到 30 公分的一小截也不砌
            let vis = 0, L4 = 0, over = 0, miss = 0; for (let i = r.k; i <= r.j; i++) { const l = ((i > 0 ? cum[i] - cum[i - 1] : 0) + (i < n - 1 ? cum[i + 1] - cum[i] : 0)) / 2; L4 += l; if (houseDist(sm[i].x, sm[i].z) > 0.12) vis += l; if (kb[i]) over = Math.max(over, sm[i].hi - kb[i].T); else miss += l; }
            if (vis < 0.5 || (L4 < 4 && over < 0.3 && miss < 1.6)) { stats.stub = (stats.stub || 0) + 1; continue; }
          }
          const la = r.a < r.k ? toPier(sm[r.k], sm[Math.min(n - 1, r.k + 1)]) : null, lb = r.b > r.j ? toPier(sm[r.j], sm[Math.max(0, r.j - 1)]) : null; if (la) r.a = r.k; if (lb) r.b = r.j;
          // xEnd：这一头跟矮墙交叉的那一点在哪（i0＝露出来的头，d＝往外走的方向）
          const xEnd = (i0, d) => { for (let i = i0, m = 0; m < 5; m++, i += d) { const a = kb[i], b = kb[i + d]; if (!a || !b || !a.P || !b.P) return null; const u = a.T - 0.18 - sm[i].hi, v = b.T - 0.18 - sm[i + d].hi; if (u >= 0) return null; if (v >= 0) return { i, d, c: cum[i] + (cum[i + d] - cum[i]) * (u / (u - v)) }; } return null; };
          const xa = !la && r.a < r.k ? xEnd(r.k, -1) : null, xb = !lb && r.b > r.j ? xEnd(r.j, 1) : null; if (xa) r.a = xa.i; if (xb) r.b = xb.i;
          const xTail = (X) => { const O = []; for (const [ds, off, dh, tf] of [[0, 0.05, 0.18, 0], [0.3, 0.1, 0.25, 0.35], [0.8, 0.17, 0.45, 0.9]]) {   // 碰头那一点、藏进矮墙里的两点
            const c = X.c + X.d * ds; let i = X.i; while (i + X.d >= 0 && i + X.d < n && (cum[i + X.d] - c) * X.d < 0) i += X.d; const p = sm[i], q = sm[i + X.d]; if (!q) break; const t = (c - cum[i]) / (cum[i + X.d] - cum[i] || 1), K = kerbAt(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t); if (!K || !K.P) break;
            O.push({ ...p, x: K.x + K.nx * off, z: K.z + K.nz * off, hi: K.T - dh, lo: p.lo + (q.lo - p.lo) * t, tf, lk: 1, lw: K.P === 2 ? 0.11 : 0 });
          } (stats.xEnd = stats.xEnd || []).push([+O[0]?.x.toFixed(1), +O[0]?.hi.toFixed(1), +O[0]?.z.toFixed(1), O.length]); return O; };
          const Q = []; for (let i = r.a; i <= r.b; i++) {
            const q = { ...sm[i] }, K = kb[i], t = i < r.k ? (cum[i] - cum[r.a]) / (cum[r.k] - cum[r.a] || 1) : i > r.j ? (cum[r.b] - cum[i]) / (cum[r.b] - cum[r.j] || 1) : 1, f = (i < r.k && xa) || (i > r.j && xb) ? 0 : 1 - sst(0, 1, t), xd = Math.min(xa ? cum[i] - xa.c : 9, xb ? xb.c - cum[i] : 9), lk = 1 - sst(0.3, 1.8, xd);
            if (K) {   // 左右照真正画出来的石条那条线摆：墙身在石条前面 12 公分（盖住石条），墙头那 1.6 米慢慢退到石条里面、变窄、变矮
              const d = (q.x - K.x) * K.nx + (q.z - K.z) * K.nz, w = Math.max(f, lk, 1 - sst(0.15, 0.4, Math.abs(d))), m = (0.24 * f - 0.07 + 0.12 * lk - d) * w; q.x += K.nx * m; q.z += K.nz * m; if (lk > 0) { q.lk = lk; q.lw = K.P === 2 ? 0.11 * lk : 0; }
              if (f > 0.004) { q.hi += ((K.P ? Math.min(q.hi, K.T - 0.21) : K.T - 0.21) - q.hi) * f; q.tf = f; }
            }
            Q.push(q);
          }
          if (xa) Q.unshift(...xTail(xa).reverse()); if (xb) Q.push(...xTail(xb));
          if (la) Q.unshift(...la.reverse()); if (lb) Q.push(...lb); if (Q.length < 2) continue;
          // 两头 3.2 米内抽点抽得细（弯道上差 6 公分就会从石条里戳出来），中间照旧
          const L = [0]; for (let i = 1; i < Q.length; i++) L.push(L[i - 1] + H2(Q[i].x - Q[i - 1].x, Q[i].z - Q[i - 1].z)); const LL = L[L.length - 1]; let m1 = la || xa || r.a < r.k ? L.findIndex((v) => v >= 3.2) : 0, m2 = lb || xb || r.b > r.j ? L.findIndex((v) => v > LL - 3.2) - 1 : Q.length - 1; if (m1 < 0) m1 = Q.length - 1; if (m2 < m1) m2 = m1;
          const thinE = (a, b, x, y) => (b > a ? thin(Q.slice(a, b + 1), x, y, 9) : []), W3 = [...thinE(0, m1, 0.012, 0.03), ...thinE(m1, m2, 0.06, 0.06), ...thinE(m2, Q.length - 1, 0.012, 0.03)]; PC.push(W3.filter((p, i) => !i || p !== W3[i - 1]));
        }
        (stats.kerbOnly = stats.kerbOnly || []).push([+sm[0].x.toFixed(1), +sm[0].z.toFixed(1), +cum[n - 1].toFixed(1), RS.length]);
      }
      if (!c.closed && PC[0] === null) for (const e of [0, 1]) {   // tailCap：高高的墙尾（没接到房子、路边）多伸 30 公分：三块地碰头的那一点会从墙尾冒出一个小尖刺
        const p = e ? sm[sm.length - 1] : sm[0], q = e ? sm[sm.length - 2] : sm[1], l = H2(p.x - q.x, p.z - q.z) || 1, x = p.x + ((p.x - q.x) / l) * 0.3, z = p.z + ((p.z - q.z) / l) * 0.3; if (p.hi - p.lo < 0.5 || houseDist(p.x, p.z) < 0.4) continue; near(x, z); let m = 9; for (let k = 0; k < nN; k++) m = Math.min(m, nE[k]); if (m < 0.45) continue;
        const w = { ...p, x, z, hi: p.hi - 0.06, s: p.s + (e ? 0.3 : -0.3) }; if (e) sm.push(w); else sm.unshift(w); stats.tailCap = (stats.tailCap || 0) + 1;
      }
      const pts = thin(sm, 0.06, 0.06, 9); if (pts.length < 2) continue;
      for (const p of c.pts) {   // ③ 记下每个切点要搬到哪
        const cp = CP.get(p.x + ',' + p.z); if (!cp || cp.deg !== 2) continue; let bd = 9, bx = 0, bz = 0;
        for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], ex = b.x - a.x, ez = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1))), x = a.x + ex * t, z = a.z + ez * t, d = H2(x - p.x, z - p.z); if (d < bd) { bd = d; bx = x; bz = z; } }
        if (bd > 0.04 && bd < 1.3) mvTo.set(cp.e, [bx - p.x, bz - p.z]);
      }
      for (const q of PC) { const w = q || pts; if (w.length < 2) continue; stats.cutWall += extrude(wl, w, sdv, wallProf, c.closed); stats.walls++; wallLines.push(w.map((p) => [p.x, p.z])); wsPut(w, sdv, c.closed);
        for (const E of PEND) { if (!E.rg || DEL.includes(E.rg)) continue; for (let k = 1; k < w.length; k++) { const a = w[k - 1], b = w[k], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, t = ((E.x - a.x) * ex + (E.z - a.z) * ez) / L2; if (t < 0 || t > 1) continue; const d = H2(a.x + ex * t - E.x, a.z + ez * t - E.z), hi = a.hi + (b.hi - a.hi) * t; if (d > 0.3 || hi + 0.18 < E.y + 0.86 || (k === 1 && !c.closed && t * Math.sqrt(L2) < 0.35) || (k === w.length - 1 && !c.closed && (1 - t) * Math.sqrt(L2) < 0.35)) continue; DEL.push(E.rg); (stats.pierGone = stats.pierGone || []).push([+E.x.toFixed(1), +E.y.toFixed(1), +E.z.toFixed(1)]); break; } } }
    }
    for (const [a, b] of DEL.sort((p, q) => q[0] - p[0])) wl.idx.splice(a, b - a);   // 让位的收头石墩
    for (const [e, y] of flat) for (const [l, v] of e.v) if (!isRoadLab(l)) G.pos[v * 3 + 1] = y;
    if (flat.size) for (const s of G.segs) { const a = flat.get(s[0]), b = flat.get(s[1]); if (a !== undefined) s[4] = s[6] = a; if (b !== undefined) s[5] = s[7] = b; } stats.flatCut = flat.size;
    // ③ 真的搬（会把三角面翻过去的减半，试到不会为止）
    if (mvTo.size) {
      const P = G.pos, I = G.idx, own = new Map(), kf = new Map(); for (const e of mvTo.keys()) { kf.set(e, 1); for (const v of e.v.values()) own.set(v, e); }
      const T = []; for (let t = 0; t < I.length; t += 3) if (own.has(I[t]) || own.has(I[t + 1]) || own.has(I[t + 2])) T.push(t);
      const at = (v, m) => { const e = own.get(v), k = e && m ? kf.get(e) : 0, d = k ? mvTo.get(e) : null; return d ? [P[v * 3] + d[0] * k, P[v * 3 + 2] + d[1] * k] : [P[v * 3], P[v * 3 + 2]]; }, ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      for (let r = 0; r < 8; r++) {
        let bad = 0; for (const t of T) { const V = [I[t], I[t + 1], I[t + 2]], a0 = ar(...V.map((v) => at(v, false))), a1 = ar(...V.map((v) => at(v, true))); if (Math.abs(a0) > 1e-4 ? a1 / a0 > 0.12 : Math.abs(a1) < 0.02) continue; bad++; for (const v of V) { const e = own.get(v); if (e) kf.set(e, r > 4 ? 0 : kf.get(e) * 0.5); } }
        if (!bad) break;
      }
      stats.snap = 0; for (const [v, e] of own) { const k = kf.get(e), d = mvTo.get(e); if (!k) continue; P[v * 3] += d[0] * k; P[v * 3 + 2] += d[1] * k; } for (const [e, d] of mvTo) { const k = kf.get(e); if (k) { e.x += d[0] * k; e.z += d[1] * k; stats.snap++; } }
    }
    // evenUp：没有墙、也没有石条挡着的小高低差（差 30 公分以内）：两边都拉到中间一样高（以前草地里露出一条十几公分的白石边）
    {
      const O = new Map(), P = G.pos; for (const s of G.segs) { const rd = isRoadLab(s[2]) || isRoadLab(s[3]), d = Math.max(Math.abs(s[4] - s[6]), Math.abs(s[5] - s[7])); for (const e of [s[0], s[1]]) { let o = O.get(e); if (!o) O.set(e, (o = { no: false, d: 0 })); if (rd || d > 0.32) o.no = true; o.d = Math.max(o.d, d); } }
      const mvd = new Uint8Array(P.length / 3); let c = 0; stats.even = 0;
      for (const [e, o] of O) { if (o.no || o.d < 0.004 || wsAt(e.x, e.z) || kerbAt(e.x, e.z)) { o.no = true; continue; } let y = 0, m = 0; for (const v of e.v.values()) { y += P[v * 3 + 1]; m++; } if (m < 2) { o.no = true; continue; } o.y = y / m; for (const v of e.v.values()) { P[v * 3 + 1] = o.y; mvd[v] = 1; } c++; }
      for (const s of G.segs) { const a = O.get(s[0]), b = O.get(s[1]); if (!a.no) s[4] = s[6] = a.y; if (!b.no) s[5] = s[7] = b.y; } stats.even = c; if (c) putOV((a, b, q) => mvd[a] || mvd[b] || mvd[q]);
    }
    // 两块差不多高的地在交界取中间值，格子点又刚好贴着交界：半米里差十几公分，立起一小片陡面（贴图被拉成一条条）→ 把那个格子点拉近一点，坡度不超过三成五
    {
      const P = G.pos, I = G.idx, soft = new Set(), cut = new Set(); stats.facet = 0;
      for (const s of G.segs) for (const [e, a, b] of [[s[0], 4, 6], [s[1], 5, 7]]) { const eq = !isRoadLab(s[2]) && !isRoadLab(s[3]) && Math.abs(s[a] - s[b]) < 0.03; for (const v of e.v.values()) { cut.add(v); if (eq) soft.add(v); } }
      const fix = new Map(), put = (u, y, yc) => { const o = fix.get(u), d = Math.abs(y - yc); if (!o || d < o[1]) fix.set(u, [y, d]); };
      for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) {   // 两个切点一个格子点
        const u = I[t + q], a = I[t + (q + 1) % 3], b = I[t + (q + 2) % 3]; if (cut.has(u) || !soft.has(a) || !soft.has(b) || isRoadLab(G.lab[u])) continue; const ex = P[b * 3] - P[a * 3], ez = P[b * 3 + 2] - P[a * 3 + 2], l = H2(ex, ez); if (l < 0.02) continue;
        const f = ((P[u * 3] - P[a * 3]) * ex + (P[u * 3 + 2] - P[a * 3 + 2]) * ez) / (l * l), h = Math.abs((P[u * 3] - P[a * 3]) * ez - (P[u * 3 + 2] - P[a * 3 + 2]) * ex) / l, yc = P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * Math.max(-1, Math.min(2, f)), dy = P[u * 3 + 1] - yc, lim = 0.35 * h + 0.01; if (h < 0.6 && Math.abs(dy) > lim && Math.abs(dy) < 0.6) put(u, yc + Math.sign(dy) * lim, yc);
      }
      for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) for (const w of [1, 2]) {
        const v = I[t + q], u = I[t + ((q + w) % 3)]; if (!soft.has(v) || cut.has(u) || isRoadLab(G.lab[u])) continue; const d = H2(P[u * 3] - P[v * 3], P[u * 3 + 2] - P[v * 3 + 2]); if (d > 0.55) continue; const dy = P[u * 3 + 1] - P[v * 3 + 1], lim = 0.35 * d + 0.02; if (Math.abs(dy) <= lim) continue;
        put(u, P[v * 3 + 1] + Math.sign(dy) * lim, P[v * 3 + 1]);
      }
      for (const [u, [y]] of fix) { P[u * 3 + 1] = y; stats.facet++; }
      // 墙脚小坑：三块地碰头的那一点取平均，常常比四周都低（或都高）十来公分，陷成一个小三角 → 拉到跟旁边最近的一样高
      const cen = new Map(); for (const s of G.segs) for (const e of [s[0], s[1]]) if (e.key < 0) cen.set(e, 1); stats.dent = 0;
      if (cen.size) {
        const vs = new Map(); for (const e of cen.keys()) for (const v of e.v.values()) vs.set(v, e); const nb = new Map(); for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) { const e = vs.get(I[t + q]); if (!e) continue; let r = nb.get(e); if (!r) nb.set(e, (r = [1e9, -1e9])); for (const w of [1, 2]) { const u = I[t + (q + w) % 3]; if (vs.get(u) === e || isRoadLab(G.lab[u])) continue; const y = P[u * 3 + 1]; if (y < r[0]) r[0] = y; if (y > r[1]) r[1] = y; } }
        for (const [e, [lo, hi]] of nb) { if (lo > hi) continue; const ys = [...e.v].filter(([l]) => !isRoadLab(l)).map(([, v]) => P[v * 3 + 1]); if (!ys.length || ys.length !== e.v.size || Math.max(...ys) - Math.min(...ys) > 0.05) continue; const y = ys[0], y2 = y < lo - 0.02 ? lo : y > hi + 0.02 ? hi : y; if (y2 !== y) { for (const v of e.v.values()) P[v * 3 + 1] = y2; stats.dent++; } }
      }
    }
    // 墙脚冒出来的小断口（2026-12-24 抽查）：挡土墙从房子底下穿出来、露在外面不到 1.6 米、又没有砌墙，看起来像地上破了一个洞 → 断口两边拉到一样高，旁边一米多慢慢接顺
    {
      const P = G.pos, I = G.idx, dY = (s) => Math.max(Math.abs(s[4] - s[6]), Math.abs(s[5] - s[7])), hd = new Map(), hD = (e) => { let d = hd.get(e); if (d === undefined) hd.set(e, (d = houseDist(e.x, e.z))); return d; };
      const ES = new Map(); for (const s of G.segs) if (dY(s) > 0.12 && !(isRoadLab(s[2]) && isRoadLab(s[3]))) for (const e of [s[0], s[1]]) { const l = ES.get(e); if (l) l.push(s); else ES.set(e, [s]); }
      const seen = new Set(), pin = new Map(); stats.stub = 0; stats.stubTall = 0;
      for (const e0 of ES.keys()) {
        if (seen.has(e0) || hD(e0) <= 0.02) continue; const Q = [e0], C = [], edge = new Set(); seen.add(e0); let top = 0, wall = false, touch = false;
        while (Q.length && C.length < 60) { const e = Q.pop(); C.push(e); if (hD(e) < 0.3) touch = true; const w = wsAt(e.x, e.z); if (w && Math.abs(w[4]) < 0.5) wall = true; for (const s of ES.get(e)) { top = Math.max(top, dY(s)); const o = s[0] === e ? s[1] : s[0]; if (hD(o) <= 0.02) { touch = true; edge.add(o); } else if (!seen.has(o)) { seen.add(o); Q.push(o); } } }
        if (!touch || wall || top < 0.2 || C.length >= 60) continue; let L = 0; for (const a of C) for (const b of C) L = Math.max(L, H2(a.x - b.x, a.z - b.z)); if (L > 1.6) continue; if (top > 1.3) { stats.stubTall++; continue; }
        const inn = new Set(edge), W = [...edge]; while (W.length) { const e = W.pop(); if (hD(e) < -0.5) continue; for (const s of ES.get(e) || []) { const o = s[0] === e ? s[1] : s[0]; if (hD(o) <= 0.02 && !inn.has(o)) { inn.add(o); W.push(o); } } }
        for (const e of [...C, ...inn]) { let y = null, m = 0, t = 0; for (const [l, v] of e.v) if (isRoadLab(l)) y = y === null ? P[v * 3 + 1] : Math.min(y, P[v * 3 + 1]); else { t += P[v * 3 + 1]; m++; } if (!m) continue; pin.set(e, y === null ? t / m : y + 0.07); } stats.stub++;
      }
      if (pin.size) {
        const mvd = new Uint8Array(P.length / 3), y0 = new Float32Array(P.length / 3), cell = new Map(), ck = (x, z) => Math.floor(x / 1.7) * 65536 + Math.floor(z / 1.7), fix = new Uint8Array(P.length / 3); for (let i = 0; i < y0.length; i++) y0[i] = P[i * 3 + 1];
        for (const s of G.segs) for (const [e, a, b] of [[s[0], 4, 6], [s[1], 5, 7]]) if (!pin.has(e) && Math.abs(s[a] - s[b]) > 0.03) for (const v of e.v.values()) fix[v] = 1;   // 旁边真的墙、路边：不动
        for (const [e, y] of pin) { for (const [l, v] of e.v) if (!isRoadLab(l)) { P[v * 3 + 1] = y; mvd[v] = 1; fix[v] = 1; } const k = ck(e.x, e.z), l = cell.get(k); if (l) l.push(e); else cell.set(k, [e]); }
        const free = [], fr = new Uint8Array(P.length / 3); for (let i = 0; i < fr.length; i++) { if (fix[i] || isRoadLab(G.lab[i])) continue; const x = P[i * 3], z = P[i * 3 + 2]; let hit = false; for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const e of cell.get(ck(x + a * 1.7, z + b * 1.7)) || []) if (H2(e.x - x, e.z - z) < 1.6) { hit = true; break; } if (hit) { fr[i] = 1; free.push(i); } }
        const twin = new Map(); for (const s of G.segs) for (const e of [s[0], s[1]]) if (!pin.has(e)) { const V = [...e.v.values()].filter((v) => fr[v]); if (V.length > 1) twin.set(e, V); }   // 同一个切点的两块地要一起动
        const nb = new Map(free.map((i) => [i, new Set()])); for (let k = 0; k < I.length; k += 3) for (let q = 0; q < 3; q++) { const a = I[k + q], b = I[k + (q + 1) % 3]; if (fr[a]) nb.get(a).add(b); if (fr[b]) nb.get(b).add(a); }
        for (let t = 0; t < 14; t++) { const ny = free.map((i) => { const N = nb.get(i); if (!N.size) return P[i * 3 + 1]; let q = 0, w = 0; for (const j of N) { const d = 1 / (0.15 + H2(P[j * 3] - P[i * 3], P[j * 3 + 2] - P[i * 3 + 2])); q += P[j * 3 + 1] * d; w += d; } return 0.4 * P[i * 3 + 1] + (0.6 * q) / w; }); free.forEach((i, k) => { P[i * 3 + 1] = Math.max(y0[i] - 0.7, Math.min(y0[i] + 0.7, ny[k])); }); for (const V of twin.values()) { let y = 0; for (const v of V) y += P[v * 3 + 1]; for (const v of V) P[v * 3 + 1] = y / V.length; } }
        for (const i of free) if (Math.abs(P[i * 3 + 1] - y0[i]) > 0.004) mvd[i] = 1;
        for (const s of G.segs) for (const [l, a, b] of [[s[2], 4, 5], [s[3], 6, 7]]) { if (isRoadLab(l)) continue; const v = s[0].v.get(l), u = s[1].v.get(l); if (v !== undefined && mvd[v]) s[a] = P[v * 3 + 1]; if (u !== undefined && mvd[u]) s[b] = P[u * 3 + 1]; }
        putOV((a, b, c) => mvd[a] || mvd[b] || mvd[c]); stats.stubEase = free.length;
      }
    }
    // 垫底：每一截交界都补一片直的石面（藏在墙和路缘石里面；万一墙修顺以后偏开一点，也不会露洞）
    //   2026-12-22：先接成长线再省面（位置差 8 mm 以内的点拿掉），直路上一长条只要两个三角面
    const back = new Set();
    for (const s of G.segs) {
      if (Math.abs(s[4] - s[6]) < 0.004 && Math.abs(s[5] - s[7]) < 0.004) {   // 一样高的本来不用垫；路口拐角除外（路缘石在那里断开，底下那层低 2~10 cm，斜着看会漏）
        if (!isRoadLab(s[2]) && !isRoadLab(s[3])) continue; near(s[0].x, s[0].z); let c = 0; for (let k = 0; k < nN; k++) if (nE[k] < 2.6) c++; if (c < 2) continue;
      }
      back.add(s);
    }
    // 路和路的交界（two＝1）：两条路的路面自己都往下封了一片（pvTri 的切口、路边一圈的封口），这里只垫在低的那条路面以下（2026-12-22 检查：以前照高的那条画，
    //   方格切出来的交界跟真正的路边差几十厘米，石片就从低的那条路面上翘出来；只压 5 cm 不够，两点之间路面一凹还是露头 → 压 20 cm，路面自己往下封的有 45 cm，盖得住）
    for (const two of [0, 1]) for (const c of chainSegs(G.segs, (s) => (back.has(s) && +(isRoadLab(s[2]) && isRoadLab(s[3])) === two ? (s[4] + s[5] >= s[6] + s[7] ? 1 : 2) : 0), true)) {
      const L = c.pts.map((p) => ({ x: p.x, z: p.z, y: two ? Math.min(p.hi, p.lo) - 0.2 : Math.max(p.hi, p.lo), lo: Math.min(p.hi, p.lo) - (two ? 0.2 : 0) }));
      if (!two) for (const p of L) { const w = p.y - p.lo > 0.3 ? wsAt(p.x, p.z) : null; if (w && w[4] < 0.04) { p.ox = p.x; p.oz = p.z; p.x = w[0] + w[2] * 0.12; p.z = w[1] + w[3] * 0.12; stats.tuck = (stats.tuck || 0) + 1; } }   // tuck：有墙的地方石片缩进墙身里（墙修顺以后线会偏开，以前石片从墙面戳出来）
      const pts = thin(L, 0.008, 0.012, 12);
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i], l = H2(q.x - p.x, q.z - p.z); if (l < 1e-4) continue;
        const nr = [-(q.z - p.z) / l, 0, (q.x - p.x) / l], u = p.x * 0.7 + p.z * 0.7;
        // 缩进去以后，低的那块地的边和墙脚中间补一条平的石边（不然从上面看有一条缝）
        const pf = p.ox !== undefined ? H2(p.ox - p.x, p.oz - p.z) : 0, qf = q.ox !== undefined ? H2(q.ox - q.x, q.oz - q.z) : 0;
        if (Math.max(pf, qf) > 0.24) { const c = wk.pos.length / 3, px = p.ox ?? p.x, pz = p.oz ?? p.z, qx = q.ox ?? q.x, qz = q.oz ?? q.z; wk.pos.push(px, p.lo - 0.012, pz, qx, q.lo - 0.012, qz, q.x, q.lo - 0.012, q.z, p.x, p.lo - 0.012, p.z); for (let k = 0; k < 4; k++) wk.nor.push(0, 1, 0); wk.uv.push(u, 0.3, 1, 1.2, u + l, 0.3, 1, 1.2, u + l, 0.6, 1, 1.2, u, 0.6, 1, 1.2); wk.idx.push(c, c + 1, c + 2, c, c + 2, c + 3); stats.tuckFlat = (stats.tuckFlat || 0) + 1; }
        const b = wk.pos.length / 3;   // map.js 那边这一包材质是两面都画的（只画正面的话，从另一边看是透的，会看穿到湖）
        wk.pos.push(p.x, p.y, p.z, q.x, q.y, q.z, q.x, q.lo - 0.24, q.z, p.x, p.lo - 0.24, p.z); for (let k = 0; k < 4; k++) wk.nor.push(...nr);
        if (Math.max(p.y - p.lo, q.y - q.lo) < 0.5) wk.uv.push(u, 0.45, 1, 1, u + l, 0.45, 1, 1, u + l, 0, 1, 0.6, u, 0, 1, 0.6); else wk.uv.push(u, p.y, 0, p.y - p.lo, u + l, q.y, 0, q.y - q.lo, u + l, q.lo, 0, 0, u, p.lo, 0, 0); wk.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    // 三角面的正反照法线排好
    for (const w of [wl, wk]) for (let k = 0, P = w.pos, Nn = w.nor, I = w.idx; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      if ((uy * vz - uz * vy) * Nn[a] + (uz * vx - ux * vz) * Nn[a + 1] + (ux * vy - uy * vx) * Nn[a + 2] < 0) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    }
    // 路口尖角补的小片：旁边的老铺地后来抹平、压低过，两边对不上 → 高度全部定好以后，把小片拉到跟它贴平（50 cm 内慢慢变回原来的高度；挨着路的边照旧跟路面平；差 30 cm 以上的不拉：那是墙上墙下，拉了会竖起一片）
    {
      const P = G.pos, I = G.idx, isP = new Uint8Array(P.length / 3), cell = new Map(), need = new Set(), ck = (i, j) => i * 65536 + j; stats.tipFit = 0; G.patchRef = [];   // patchRef：每个补片的点 → 旁边最近的老铺地是哪三个点、各占多少（map.js 上色也照它）
      for (const v of G.patch) { isP[v] = 1; const i = Math.floor(P[v * 3]), j = Math.floor(P[v * 3 + 2]); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) need.add(ck(i + a, j + b)); }
      for (let k = 0; k < I.length; k += 3) {
        if (isP[I[k]] || isRoadLab(G.lab[I[k]])) continue; const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
        for (let i = Math.floor(Math.min(P[a], P[b], P[c])); i <= Math.floor(Math.max(P[a], P[b], P[c])); i++) for (let j = Math.floor(Math.min(P[a + 2], P[b + 2], P[c + 2])); j <= Math.floor(Math.max(P[a + 2], P[b + 2], P[c + 2])); j++) { const q = ck(i, j); if (!need.has(q)) continue; let L = cell.get(q); if (!L) cell.set(q, (L = [])); L.push(a, b, c); }
      }
      for (const v of G.patch) {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], ci = Math.floor(x), cj = Math.floor(z); let bd = 0.5, by = null, rf = null;
        const take = (d, h, r) => { if (Math.abs(h - y) > 0.3) return; if (d < bd - 0.001 || (d < bd + 0.001 && (by === null || Math.abs(h - y) < Math.abs(by - y)))) { bd = Math.min(bd, d); by = h; rf = r; } };
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const L = cell.get(ck(ci + i, cj + j)); if (!L) continue;
          for (let k = 0; k < L.length; k += 3) {
            const a = L[k], b = L[k + 1], c = L[k + 2], d = (P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2]); if (Math.abs(d) < 1e-9) continue;
            const u = ((x - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (z - P[a + 2])) / d, w = ((P[b] - P[a]) * (z - P[a + 2]) - (x - P[a]) * (P[b + 2] - P[a + 2])) / d;
            if (u >= 0 && w >= 0 && u + w <= 1) { take(0, P[a + 1] + (P[b + 1] - P[a + 1]) * u + (P[c + 1] - P[a + 1]) * w, [a / 3, b / 3, c / 3, 1 - u - w, u, w]); continue; }
            for (const [p, q] of [[a, b], [b, c], [c, a]]) { const ex = P[q] - P[p], ez = P[q + 2] - P[p + 2], t = Math.min(1, Math.max(0, ((x - P[p]) * ex + (z - P[p + 2]) * ez) / (ex * ex + ez * ez || 1))); take(H2(P[p] + ex * t - x, P[p + 2] + ez * t - z), P[p + 1] + (P[q + 1] - P[p + 1]) * t, [p / 3, q / 3, q / 3, 1 - t, t, 0]); }
          }
        }
        if (by === null) continue; G.patchRef.push([v, ...rf]); near(x, z); let e = 9; for (let k = 0; k < nN; k++) e = Math.min(e, Math.abs(nE[k]));
        const f = (1 - sst(0.03, 0.5, bd)) * Math.max(sst(0, 0.12, e), 1 - sst(0.01, 0.06, bd)); if (f < 0.01 || Math.abs(by - y) < 0.001) continue; P[v * 3 + 1] = y + (by - y) * f; stats.tipFit++;
      }
    }
    stats.wlTris = wl.idx.length / 3; stats.wkTris = wk.idx.length / 3; stats.ground = G.stats;
    return G;
  };
  // 长在路面、楼梯上的树拿掉（路改过位置、两头伸长以后，有的树正好在踏步中间）
  if (!SV) { const n0 = lay.trees.length; for (let i = n0 - 1; i >= 0; i--) { const t = lay.trees[i], r = roadInfo(t.x, t.z); if (r && r.edge < 0.6) lay.trees.splice(i, 1); } stats.treesOff = n0 - lay.trees.length; }
  // 天阶每块平台两头、左右各一根灯柱的位置（gates.js 立石灯柱）
  const posts = [];
  for (const R of RD) if (R.lands) for (const [s0, s1, y] of R.lands) for (const sv of s1 - s0 < 5.5 ? [(s0 + s1) / 2] : [s0 + 0.5, s1 - 0.5]) {
    let i = R.i0; while (i < R.i1 - 1 && SS[i] < sv) i++;
    if (castleLocal(SX[i], SZ[i])[0] < 58) continue;   // 门洞里、圆塔里不立灯柱
    for (const side of [-1, 1]) posts.push([SX[i] - STZ[i] * (R.half + 0.25) * side, y, SZ[i] + STX[i] * (R.half + 0.25) * side]);
  }
  stats.samples = SX.length; stats.roads = RD.length;
  const roadY = (x, z) => { const r = roadInfo(x, z); return r && r.edge <= 0 ? r.y : null; };   // 路面高度：不在路上＝null
  // 读存档：铺路、石墙的三角面、矮墙的线、走路用的高度表放回来（跟现场算的一样）
  const restore = (b) => {
    Object.assign(pv, { pos: b.pvPos, col: b.pvCol, road: b.pvRoad, idx: b.pvIdx }); Object.assign(wl, { pos: b.wlPos, nor: b.wlNor, uv: b.wlUv, idx: b.wlIdx }); Object.assign(wk, { pos: b.wkPos, nor: b.wkNor, uv: b.wkUv, idx: b.wkIdx });
    parSegs.length = 0; for (let i = 0; i < b.parSeg.length; i += 4) parSegs.push([b.parSeg[i], b.parSeg[i + 1], b.parSeg[i + 2], b.parSeg[i + 3]]); PM.g = b.pave; OV.clear(); {
      const K = b.ovK, n = K.length, kz = (k) => ((k + 32768) & 65535) - 32768; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const j = kz(K[i]), a = (K[i] - j) / 65536; if (a < x0) x0 = a; if (a > x1) x1 = a; if (j < z0) z0 = j; if (j > z1) z1 = j; }
      if (n) { const w = x1 - x0 + 1, h = z1 - z0 + 1, G = new Float32Array(w * h).fill(NaN); for (let i = 0; i < n; i++) { const j = kz(K[i]); G[(j - z0) * w + (K[i] - j) / 65536 - x0] = b.ovV[i]; } OG = [G, x0, z0, w, h]; }
    } Object.assign(stats, b.meta.stats);
  };
  const save = () => ({ stats, S: Object.fromEntries(Object.entries({ SX, SZ, SY, STX, STZ, SS, SROAD, SLEG }).map(([k, a]) => [k, /^S(ROAD|LEG)$/.test(k) ? Int32Array.from(a) : Float64Array.from(a)])), RD, HW, VW });   // 给 bake.js 存的（要在 remesh 之前叫）
  return { save, restore, OV, PM, pv, wl, wk, posts, stats, runs, remesh, buildGround, parSegs, wallLines, meshH, topY, onRoad, roadInfo, roadY, paveK, paveMask, fineAt, houseDist, eachRoad, isRoadLab, labelAt, heightAs, islandH0, NAT, VERGE, RD, S: { SX, SZ, SY, STX, STZ, SS, SROAD, SLEG } };
}
