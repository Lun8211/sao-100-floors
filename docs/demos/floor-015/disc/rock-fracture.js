// 峽谷岩壁的實體岩層：原模型的面約 2.5 公尺，岩層被磨圓成枕頭狀。這裡沿地層與節理把陡面切成一塊塊岩石，
// 硬層突出、薄的軟層內縮，每塊各自傾斜並帶倒角，接縫往內收成深縫；平坦的頂面與棧道旁保持原樣。
// ai_assisted: true · human_reviewed: true
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 4.7) * 43758.5453; return s - Math.floor(s); };
const DEEP = 0.62, KEYS = ['position', 'normal', 'uv1', 'uv2'];
// 地層界線：厚硬層之間夾薄軟層
const BEDS = [-9]; for (let k = 0; BEDS[k] < 64; k++) BEDS.push(BEDS[k] + (k % 2 ? 0.30 + 0.38 * hash(k, 3) : 1.5 + 2.5 * hash(k, 9) ** 1.4));
const bedAt = (y) => { let a = 0, b = BEDS.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (BEDS[m] <= y) a = m; else b = m; } return a; };
/** 地層微微起伏；所有區段共用同一個函數，接縫才對得上 */
const dip = (x, z) => 0.55 * Math.sin(x * 0.041 + z * 0.023) + 0.32 * Math.sin(z * 0.087 - x * 0.05) + 0.10 * Math.sin(z * 0.31 + x * 0.27);
const run = (x, y, z) => z + x * 0.62 + 0.35 * Math.sin(y * 0.6 + z * 0.12);
const size = (k) => (k % 2 ? 3.6 : 2.4) + 3.0 * hash(k, 21), joint = (k, m) => (m + 0.62 * (hash(k * 7.3, m) - 0.5)) * size(k);
const V = 13; // x y z, nx ny nz, salt turf, wet ao, Y, J, free
/** 多邊形沿一個座標裁切；flags 記下每條邊是原有邊(0)還是切面 */
function clip(poly, flags, axis, at, keepAbove, flag) {
  const P = [], F = [], n = poly.length; let any = false;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], da = keepAbove ? a[axis] - at : at - a[axis], db = keepAbove ? b[axis] - at : at - b[axis];
    if (da >= 0) { P.push(a); F.push(flags[i]); if (db < 0) { P.push(mix(a, b, da / (da - db))); F.push(flag); any = true; } }
    else if (db >= 0) { if (db > 0) { P.push(mix(a, b, da / (da - db))); F.push(flags[i]); } any = true; }
  }
  if (any) for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; if (Math.abs(P[i][axis] - at) < 1e-5 && Math.abs(P[j][axis] - at) < 1e-5) F[i] = flag; }
  return P.length > 2 ? [P, F] : null;
}
const mix = (a, b, t) => { const o = new Array(V); for (let k = 0; k < V; k++) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
/** @param {THREE.BufferGeometry[]} parts 已縫合的岩壁區段  @param {(x:number,y:number,z:number)=>boolean} busy 棧道與階梯旁不動 */
export function fractureRock(parts, busy = () => false) {
  // Smooth outward directions and "touches a flat top" have to agree between sections, so gather them by place first.
  const at = new Map(), key = (p, i) => `${Math.round(p[i] * 50)},${Math.round(p[i + 1] * 50)},${Math.round(p[i + 2] * 50)}`, steep = [];
  for (const g of parts) {
    const p = g.attributes.position.array, I = g.index.array, s = new Uint8Array(I.length / 3); steep.push(s);
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      s[t / 3] = Math.abs(ny) / l < 0.62 ? 1 : 0;
      for (const v of [a, b, c]) { const k = key(p, v), q = at.get(k) ?? at.set(k, [0, 0, 1]).get(k); if (s[t / 3]) { q[0] += nx; q[1] += nz; } else if (ny > 0) q[2] = 0; if (q[2] && busy(p[v], p[v + 1], p[v + 2])) q[2] = 0; }
    }
  }
  return parts.map((g, gi) => {
    const src = KEYS.map((k) => g.attributes[k]?.array), I = g.index.array, pos = [], nor = [], u1 = [], u2 = [], idx = [], s = steep[gi]; if (src.some((a) => !a)) return g;
    const put = (x, y, z, nx, ny, nz, salt, turf, wet, ao) => { const l = Math.hypot(nx, ny, nz) || 1; pos.push(x, y, z); nor.push(nx / l, ny / l, nz / l); u1.push(salt, turf); u2.push(wet, ao); return pos.length / 3 - 1; };
    const same = new Map(), keep = (v) => { let k = same.get(v); if (k === undefined) { const [p, n, a, b] = src; same.set(v, k = put(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], a[v * 2], a[v * 2 + 1], b[v * 2], b[v * 2 + 1])); } return k; };
    const load = (v) => { const [p, n, a, b] = src, x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], q = at.get(key(p, v * 3)), l = Math.hypot(q[0], q[1]) || 1; return [x, y, z, q[0] / l, n[v * 3 + 1], q[1] / l, a[v * 2], a[v * 2 + 1], b[v * 2], b[v * 2 + 1], y + dip(x, z), run(x, y, z), q[2]]; };
    for (let t = 0; t < I.length; t += 3) {
      const tri = [I[t], I[t + 1], I[t + 2]]; if (!s[t / 3]) { idx.push(...tri.map(keep)); continue; }
      const T = tri.map(load); if (!T[0][12] && !T[1][12] && !T[2][12]) { idx.push(...tri.map(keep)); continue; }
      const lo = bedAt(Math.min(T[0][10], T[1][10], T[2][10])), hi = bedAt(Math.max(T[0][10], T[1][10], T[2][10]));
      for (let k = lo; k <= hi; k++) {
        let A = clip(T, [0, 0, 0], 10, BEDS[k], true, 1); if (A) A = clip(A[0], A[1], 10, BEDS[k + 1], false, 2); if (!A) continue;
        const js = A[0].map((v) => v[11]), w = size(k), m0 = Math.floor(Math.min(...js) / w) - 1, m1 = Math.floor(Math.max(...js) / w) + 1;
        for (let m = m0; m <= m1; m++) {
          let B = clip(A[0], A[1], 11, joint(k, m), true, 3); if (B) B = clip(B[0], B[1], 11, joint(k, m + 1), false, 4); if (B) block(B[0], B[1], k, m);
        }
      }
    }
    function block(P, F, k, m) {
      const n = P.length, soft = k % 2, r = hash(k * 3.1, m * 1.7), r2 = hash(m * 5.3, k), d0 = soft ? -0.20 - 0.24 * r : 0.02 + 0.42 * r * r + (r2 > 0.9 ? -0.45 : 0), tx = (hash(k, m * 9.1) - 0.5) * 0.16, ty = (hash(m, k * 4.7) - 0.5) * 0.20, tone = (soft ? 0.70 : 0.84) + 0.30 * r2, bev = soft ? 0.03 : 0.05 + 0.07 * hash(k + 0.5, m), yc = (BEDS[k] + BEDS[k + 1]) / 2, jc = (joint(k, m) + joint(k, m + 1)) / 2;
      const out = (v) => (d0 + (v[11] - jc) * tx + (v[10] - yc) * ty) * v[12];
      // Which way each cut faces: 1 down, 2 up, 3 backwards along the wall, 4 forwards.
      const dir = (f, v) => { if (f === 1) return [0, -1, 0]; if (f === 2) return [0, 1, 0]; const tx_ = -v[5], tz = v[3], sg = (tx_ * 0.62 + tz) >= 0 ? 1 : -1; return f === 4 ? [tx_ * sg, 0, tz * sg] : [-tx_ * sg, 0, -tz * sg]; };
      const front = P.map((v, i) => { const d = out(v), e = [0, 0, 0]; for (const f of new Set([F[i], F[(i + n - 1) % n]])) if (f) { const q = dir(f, v), s_ = bev * v[12]; e[0] -= q[0] * s_; e[1] -= q[1] * s_; e[2] -= q[2] * s_; } return put(v[0] + v[3] * d + e[0], v[1] + e[1], v[2] + v[5] * d + e[2], v[3] - ty * 0, v[4] * 0.6 + ty * -0.8, v[5], v[6], v[7] * 0.4, v[8], v[9] * tone); });
      for (let i = 1; i < n - 1; i++) idx.push(front[0], front[i], front[i + 1]);
      for (let i = 0; i < n; i++) {
        const f = F[i]; if (!f) continue; const a = P[i], b = P[(i + 1) % n]; if (a[12] + b[12] < 0.05) continue;
        const ledge = f === 2 && !soft ? 0.95 * (hash(k * 1.9, m * 2.3) > 0.42) : 0, ring = (v, back, ao, tilt) => { const q = dir(f, v), d = out(v) - back * v[12]; return put(v[0] + v[3] * d, v[1], v[2] + v[5] * d, v[3] * tilt + q[0], q[1], v[5] * tilt + q[2], 0, ledge * Math.min(1, Math.max(0, (v[1] - 21) / 4)), v[8], v[9] * ao); };
        const c0 = ring(a, bev, tone * 0.85, 0.7), c1 = ring(b, bev, tone * 0.85, 0.7), i0 = front[i], i1 = front[(i + 1) % n]; idx.push(i1, i0, c0, i1, c0, c1);
        const up = f === 2 ? 0.55 : 0.10, d0_ = ring(a, bev, tone * (f === 2 ? 0.92 : 0.5), 0), d1_ = ring(b, bev, tone * (f === 2 ? 0.92 : 0.5), 0), e0 = ring(a, DEEP + out(a) * 0.9, up, 0), e1 = ring(b, DEEP + out(b) * 0.9, up, 0); idx.push(d1_, d0_, e0, d1_, e0, e1);
      }
    }
    const Buf = g.attributes.position.constructor, o = g.clone(); for (const k of Object.keys(o.attributes)) o.deleteAttribute(k);
    [pos, nor, u1, u2].forEach((a, i) => o.setAttribute(KEYS[i], new Buf(new Float32Array(a), i < 2 ? 3 : 2))); o.setIndex(new Buf(new Uint32Array(idx), 1)); g.dispose(); return o;
  });
}
