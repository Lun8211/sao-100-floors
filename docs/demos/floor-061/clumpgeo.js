// clumpgeo.js — 把一张网格的三角面分成一小堆一小堆（2026-12-28）
//   一堆＝同一格、朝同一边、差不多粗细的。画之前（clump.js）整堆挑：
//     · 整堆背对镜头的（房子后面那几面墙、远的那一坡）本来就看不到 → 不送
//     · 比一个像素还细的小东西（一百米外的线脚、陶管口）→ 不送
//   只换三角面的先后，点一个都不动、不加。不用 three、不碰场景 → 可以在另外那条线先算好（geow.js）
const { sqrt, atan2, round, floor, max, min, abs, PI } = Math;
export const SIZES = [0.05, 0.08, 0.12, 0.17, 0.24, 0.34, 0.5, 0.75, 1.1];   // 粗细分几级（米）；比最后一级粗的永远画

// 每一小块（靠在一起、共用点的三角面算同一块）有多粗（米）：长的方向不算，看横着最宽多少
function thick(P, I, nv) {
  let cap = 16; while (cap < nv * 2) cap *= 2; const H = new Int32Array(cap).fill(-1), at = new Int32Array(nv).fill(-1), up = [], q = (v) => round(v * 400);   // 2.5 毫米内算同一点
  const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; }, VX = [], VY = [], VZ = [];
  const id = (i) => {
    if (at[i] >= 0) return at[i]; const x = q(P[i * 3]), y = q(P[i * 3 + 1]), z = q(P[i * 3 + 2]); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (cap - 1);
    for (;;) { const e = H[h]; if (e < 0) { const n = up.length; H[h] = n; up.push(n); VX.push(x); VY.push(y); VZ.push(z); return (at[i] = n); } if (VX[e] === x && VY[e] === y && VZ[e] === z) return (at[i] = e); h = (h + 1) & (cap - 1); }
  };
  for (let k = 0; k < I.length; k += 3) { const a = find(id(I[k])), b = find(id(I[k + 1])); if (a !== b) up[b] = a; const r = find(a), c = find(id(I[k + 2])); if (r !== c) up[c] = r; }
  const n = up.length, A = new Int32Array(n).fill(-1), B = new Int32Array(n).fill(-1), D = new Float32Array(n), W = new Float32Array(n), d2 = (a, b) => (VX[a] - VX[b]) ** 2 + (VY[a] - VY[b]) ** 2 + (VZ[a] - VZ[b]) ** 2;
  for (let i = 0; i < n; i++) { const r = find(i), d = d2(i, r); if (A[r] < 0 || d > D[r]) { D[r] = d; A[r] = i; } } D.fill(0);
  for (let i = 0; i < n; i++) { const r = find(i), d = d2(i, A[r]); if (B[r] < 0 || d > D[r]) { D[r] = d; B[r] = i; } }   // A—B＝最长的那条线
  for (let i = 0; i < n; i++) { const r = find(i), a = A[r], b = B[r], ux = VX[b] - VX[a], uy = VY[b] - VY[a], uz = VZ[b] - VZ[a], l = ux * ux + uy * uy + uz * uz || 1, x = VX[i] - VX[a], y = VY[i] - VY[a], z = VZ[i] - VZ[a], t = (x * ux + y * uy + z * uz) / l, w = (x - ux * t) ** 2 + (y - uy * t) ** 2 + (z - uz * t) ** 2; if (w > W[r]) W[r] = w; }
  return (i) => (sqrt(W[find(at[i])]) * 1.45) / 400;
}

// P＝点（3 个数一点）、I＝三角面（会照新的先后写回去）。cell＝几米一格；ch＝高度也分格，几米一层（60 米高起算）；ways＝一圈分几个朝向（8 或 16）；least＝一堆最少几片；free(点)＝会自己转向镜头的叶子照片（不看朝向、不看粗细）；deco(点)＝贴在墙上的一片（窗），不会投影子（粗细记成负的）；sec(点)＝第几块（远看版每一块可以各自不画）；size＝要不要分粗细
//   回传：at＝每一堆从第几个编号开始；cl＝每一堆七个数（平均朝向 3、张开多少的 cos / sin、离格子中心的余量、粗细）；gat＝每一格有哪几大堆；sat、sl＝每一大堆有哪几堆、自己的七个数；box＝每一格的盒子；gs＝那一格是第几块
export function clumpSort(P, I, { cell = 24, ch = 0, ways = 8, free = null, deco = null, sec = null, size = true, least = 8 } = {}) {
  const n = I.length / 3, th = size ? thick(P, I, P.length / 3) : null, KEY = new Float64Array(n), NR = new Float32Array(n * 3), cnt = new Map();
  for (let t = 0; t < n; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = sqrt(nx * nx + ny * ny + nz * nz); let bin = 63, k = SIZES.length;
    if (l > 1e-12) { nx /= l; ny /= l; nz /= l; } else { nx = ny = nz = 0; }
    NR[t * 3] = nx; NR[t * 3 + 1] = ny; NR[t * 3 + 2] = nz;
    if (!(free && free(a))) { if (l > 1e-12) bin = ny > 0.86 ? 0 : ny < -0.86 ? 62 : 1 + ((round(atan2(nz, nx) / ((2 * PI) / ways)) + ways) & (ways - 1)) * 3 + (ny > 0.25 ? 0 : ny < -0.25 ? 2 : 1); if (th) { const w = th(a); k = 0; while (k < SIZES.length && w >= SIZES[k]) k++; } if (deco && deco(a)) k = 10 + max(0, k - 6); }
    const gx = floor((ax + ux / 3 + vx / 3) / cell) + 512, gz = floor((az + uz / 3 + vz / 3) / cell) + 512, gy = ch ? min(15, max(0, floor((ay + uy / 3 + vy / 3 - 60) / ch))) : 0, key = ((((sec ? sec(a) : 0) * 1024 + gx) * 1024 + gz) * 16 + gy) * 1024 + bin * 16 + (15 - k); KEY[t] = key; cnt.set(key, (cnt.get(key) || 0) + 1);   // 同一个朝向里：粗的排前面
  }
  const L0 = [...cnt.keys()].sort((a, b) => a - b), J = new I.constructor(I.length), no = new Map(), w = new Uint32Array(L0.length), own = new Uint32Array(n); { let o = 0; L0.forEach((k, i) => { w[i] = o; o += cnt.get(k) * 3; no.set(k, i); }); }
  for (let t = 0; t < n; t++) { const i = no.get(KEY[t]), o = w[i]; J[o] = I[t * 3]; J[o + 1] = I[t * 3 + 1]; J[o + 2] = I[t * 3 + 2]; own[o / 3] = t; w[i] = o + 3; } I.set(J);
  // 太碎的并进隔壁（同一格、同一个朝向的；粗细照粗的那个算）
  const L = [], AT = [0], SZ = [], sz = (k) => { const c = 15 - (k % 16); return c > 9 ? -(c < 13 ? SIZES[c - 4] : 1e9) : c < SIZES.length ? SIZES[c] : 1e9; }, side = (k) => { const b = floor((k % 1024) / 16); return b < 1 || b > 48 ? b : 100 + floor((b - 1) / 3); }; let o9 = 0;
  for (const k of L0) { const c = cnt.get(k), p = L.length - 1, z = sz(k), q = p >= 0 ? L[p] : 0; o9 += c * 3; if (p >= 0 && floor(q / 1024) === floor(k / 1024) && floor(q / 16) === floor(k / 16) && z < 0 === SZ[p] < 0 && min(c, (AT[p + 1] - AT[p]) / 3) < least) { AT[p + 1] = o9; if (abs(z) > abs(SZ[p])) SZ[p] = z; } else { L.push(k); SZ.push(z); AT.push(o9); } }
  const m = L.length, at = Uint32Array.from(AT), G = [];
  // 三层：一格 → 一大堆（同一个方位的全部）→ 一堆。先问大堆，整个看不到就不用一堆一堆问
  let last = -1, was = -1; const U = []; L.forEach((k, i) => { const g = floor(k / 1024), d = side(k); if (g !== last) { G.push([U.length, floor(g / 16777216), i]); last = g; was = -1; } if (d !== was) { U.push(i); was = d; } });
  const ng = G.length, nu = U.length, sat = Uint32Array.from([...U, m]), sl = new Float32Array(nu * 7), gat = new Uint32Array(ng + 1), box = new Float32Array(ng * 6), gs = new Uint8Array(ng), cl = new Float32Array(m * 7); G.forEach(([i, s], g) => { gat[g] = i; gs[g] = s; }); gat[ng] = nu;
  for (let g = 0; g < ng; g++) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, card = false;
    for (let j = at[sat[gat[g]]]; j < at[sat[gat[g + 1]]]; j++) { const i = I[j] * 3, x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; if (!card && free && free(I[j])) card = true; }
    const e = card ? 2.5 : 0; box.set([x0 - e, y0 - e, z0 - e, x1 + e, y1 + e, z1 + e], g * 6); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    // 从第 i0 片到第 i1 片：平均朝哪、最多偏多少、离格子中心的余量
    const cone = (O, o, i0, i1, bin) => {
      O[o + 3] = -2; if (bin === 63) return;
      let ax = 0, ay = 0, az = 0; for (let t = i0; t < i1; t++) { const q = own[t] * 3; ax += NR[q]; ay += NR[q + 1]; az += NR[q + 2]; } const l = sqrt(ax * ax + ay * ay + az * az); if (l < 1e-6) return; ax /= l; ay /= l; az /= l;
      let co = 1, s = -1e9; for (let t = i0; t < i1; t++) { const q = own[t] * 3, i = I[t * 3] * 3, nx = NR[q], ny = NR[q + 1], nz = NR[q + 2]; co = min(co, nx * ax + ny * ay + nz * az); s = max(s, -(nx * (P[i] - cx) + ny * (P[i + 1] - cy) + nz * (P[i + 2] - cz))); }
      if (co < 0.1) return; co = min(1, co) - 1e-4; O[o] = ax; O[o + 1] = ay; O[o + 2] = az; O[o + 3] = co; O[o + 4] = sqrt(max(0, 1 - co * co)); O[o + 5] = s + 0.01;
    };
    for (let u = gat[g]; u < gat[g + 1]; u++) {
      const bin = (c) => floor((L[c] % 1024) / 16); cone(sl, u * 7, at[sat[u]] / 3, at[sat[u + 1]] / 3, bin(sat[u])); let zm = 0, neg = true;
      for (let c = sat[u]; c < sat[u + 1]; c++) { cone(cl, c * 7, at[c] / 3, at[c + 1] / 3, bin(c)); cl[c * 7 + 6] = SZ[c]; zm = max(zm, abs(SZ[c])); if (SZ[c] > 0) neg = false; } sl[u * 7 + 6] = neg ? -zm : zm;
    }
  }
  return { at, cl, gat, sat, sl, box, gs };
}
