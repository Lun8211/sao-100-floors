// 第 61 层：草坡和山坡（2026-12-24 第十三批）
//   以前真的草只长到脚边十几米，再远就只剩一张贴图：过一条线突然变成糊的绿板子。现在分三层，都在同一次绘制里：
//     近（0～16 米）一丛丛矮草，密到看不见底下的平地；中（9～75 米）一米宽的草丛；远（50～260 米）三米宽的大草丛。
//     2026-12-25：一丛从「一张草的照片」换成好几根真的叶片，样子和受光在 blades.js；这里只管哪里长、长多高
//     每一层都是「由密到稀、慢慢变矮」，下一层在上一层变稀的时候先长出来，所以没有一条线
//   草根的颜色＝脚下那块地的颜色（同一条公式），往草尖慢慢变亮；黄昏只有草尖一点点金边，影子里的草跟着地面一起暗
//   另外：小岛的山脊磨圆（smoothDisc）、山脊和坡上半埋的石头（buildKnolls）、灌木种在哪（bushSpots）
import * as THREE from 'three';
import { buildBlades, MORPH, THIN } from './blades.js';
import { HILL_N } from './grass.js';
import { NG } from './lamp.js';

const NL = '\n';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ================= 真的草 =================
const C = 4, VS_EDGE = [   // 石板边：跟地形着色器同一条公式（map.js 的 vqE），草才会刚好长到石板边上
  'float eH(vec2 p) { p = mod(p, 289.0); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float eN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(eH(i), eH(i + vec2(1.0, 0.0)), f.x), mix(eH(i + vec2(0.0, 1.0)), eH(i + vec2(1.0, 1.0)), f.x), f.y); }',
].join(NL);
// 三角面照 4 米一格登记（一格一格直接查）；src＝[{ P 点, I 编号, ok(三角) }]
function triHash(src, box) {
  const [x0, z0, x1, z1] = box, i0 = Math.floor(x0 / C), j0 = Math.floor(z0 / C), nx = Math.floor(x1 / C) - i0 + 1, nz = Math.floor(z1 / C) - j0 + 1, cnt = new Uint32Array(nx * nz + 1);
  const run = (cb) => { src.forEach(({ P, I, ok }, s) => { for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = P[a], bx = P[b], cx = P[c], az = P[a + 2], bz = P[b + 2], cz = P[c + 2]; const lx = Math.min(ax, bx, cx), hx = Math.max(ax, bx, cx), lz = Math.min(az, bz, cz), hz = Math.max(az, bz, cz); if (hx < x0 || lx > x1 || hz < z0 || lz > z1 || Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 1e-6 || (ok && !ok(I[t], I[t + 1], I[t + 2]))) continue; const u0 = Math.max(0, Math.floor(lx / C) - i0), u1 = Math.min(nx - 1, Math.floor(hx / C) - i0), v0 = Math.max(0, Math.floor(lz / C) - j0), v1 = Math.min(nz - 1, Math.floor(hz / C) - j0); for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) cb(v * nx + u, s, t); } }); };
  run((k) => { cnt[k + 1]++; }); for (let k = 0; k < nx * nz; k++) cnt[k + 1] += cnt[k];
  const at = cnt.slice(), T = new Uint32Array(cnt[nx * nz]), Sx = new Uint8Array(T.length); run((k, s, t) => { T[at[k]] = t; Sx[at[k]++] = s; });
  return { src, list(i, j) { const u = i - i0, v = j - j0; if (u < 0 || v < 0 || u >= nx || v >= nz) return null; const k = v * nx + u; return cnt[k] === cnt[k + 1] ? null : [cnt[k], cnt[k + 1]]; }, T, Sx };
}
const boxOf = (P, I) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let k = 0; k < I.length; k++) { const q = I[k] * 3, x = P[q], z = P[q + 2]; if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } return [a, b, c, d]; };
const inst = (g) => (g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i));

// lands＝长草的地面 [{ mesh（看得见才算）, geo, isle?: { x, z, R } }]；solid(x, z)＝墙、房子、塔里面；deck(x, z)＝上面盖着平台；
//   feet＝花盆长椅树干的脚 [x, z, 转角, 半宽, 半深]；doors＝门口 [x, z]；avoid(x, z, 地面)＝别的不能长的地方
export function buildGrass({ scene, camera, renderer, flora, clock, lands, terr, solid, deck, feet, doors, avoid, half, small = half, params, night, cut = null }) {
  const off = { update() {}, probe: () => ({ off: true }) }; if (!flora || params.get('nograss')) return off;
  // 三层：R 长到多远、CAP 最多几丛（一丛 2 个三角面）、S 一格几个 4 米、N 每 4 × 4 米最多几丛、WS 最宽几米、IN 从几米到几米慢慢长出来、一丛有几根在 blades.js
  const LY = half ? [{ R: 13, CAP: 4500, S: 1, N: 420, WS: 0.8, IN: [-2, -1] }, { R: 46, CAP: 3500, S: 3, N: 50, WS: 1.8, IN: [6, 11] }, { R: 150, CAP: 2500, S: 12, N: 4, WS: 5, IN: [28, 42] }]
    : [{ R: 17, CAP: 12500, S: 1, N: 760, WS: 0.8, IN: [-2, -1] }, { R: 78, CAP: 10500, S: 3, N: 84, WS: 1.8, IN: [7.5, 14] }, { R: 270, CAP: 8000, S: 12, N: 7, WS: 5, IN: [44, 66] }];
  for (const l of LY) l.want = l.R;
  const BL = buildBlades({ scene, camera, renderer, LY, EDGE: VS_EDGE, clock, half: small || half, night }), U = BL.U, AMB = [1, 1.3, 4.8];   // AMB＝白天、黄昏、夜里天光补几倍：地面那种材质还吃一份天空的反光，草这种没有，不补的话夜里草比地黑一截

  // ---- 地面、挡着的东西 ----
  const srcs = lands.map((l) => ({ ...l, hash: null, block: null }));
  const prepLand = (s) => {
    if (s.hash) return s; const P = s.geo.attributes.position.array, I = s.idx || inst(s.geo), at = s.geo.attributes, pv = at.aPave && at.aPave.array, rk = at.aRock && at.aRock.array;
    s.P = P; s.N = at.normal.array; s.pv = pv; s.rk = rk; s.cl = at.color.array; s.box = boxOf(P, I);
    s.hash = triHash([{ P, I, ok: (a, b, c) => Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > 0.6 && Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < 200 && !(rk && Math.min(rk[a], rk[b], rk[c]) > 0.8) && !(pv && Math.min(pv[a], pv[b], pv[c]) > 1.5) }], s.box);
    if (s.free) s.block = null; else if (!s.isle) s.block = triHash([terr.wl, terr.wk, terr.pv].map((t) => ({ P: t.pos, I: t.idx })), s.box);
    else {   // 小岛：把岛上所有看得见的东西（木屋、石板路、平台、大石头）的三角面都登记成「挡着」
      const list = [], bs = new THREE.Sphere(), v = new THREE.Vector3(), mine = new Set(lands.map((l) => l.geo));
      scene.traverseVisible((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || mine.has(o.geometry) || o.material.transparent || Array.isArray(o.material) || o.material.isShaderMaterial || o.geometry.isInstancedBufferGeometry || o.userData.knoll) return;
        const q = o.geometry; if (!q.attributes.position || q.attributes.aPave || q.attributes.position.isInterleavedBufferAttribute) return; if (!q.boundingSphere) q.computeBoundingSphere(); bs.copy(q.boundingSphere).applyMatrix4(o.matrixWorld);
        if (!(bs.radius < 420) || Math.hypot(bs.center.x - s.isle.x, bs.center.z - s.isle.z) > bs.radius + s.isle.R) return;
        const p = q.attributes.position, W = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; }
        if (list.length < 250) list.push({ P: W, I: inst(q) });
      });
      s.block = list.length ? triHash(list, s.box) : null;
    }
    return s;
  };
  const FG = new Map(), fk = (i, j) => (i + 4096) * 8192 + j + 4096;   // 花盆、长椅、树干的脚：同样 4 米一格
  { const add = (f) => { const r = Math.hypot(f[3], f[4]) + 0.1; for (let i = Math.floor((f[0] - r) / C); i <= Math.floor((f[0] + r) / C); i++) for (let j = Math.floor((f[1] - r) / C); j <= Math.floor((f[1] + r) / C); j++) { const k = fk(i, j), l = FG.get(k); if (l) l.push(f); else FG.set(k, [f]); } }; for (const f of feet) add(f); for (const [x, z] of doors) add([x, z, 0, 1.15, 1.15]); }
  // ---- 杂讯（跟 rng 同一种办法；只看位置，不看先后）----
  const h2 = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, z, s) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = h2(i, j, s), b = h2(i + 1, j, s), c = h2(i, j + 1, s), d = h2(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  // ---- 长一格的草 ----
  const cells = LY.map(() => new Map()), F8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const NM = 2400, oa = new Float32Array(NM * 4), ob = new Uint8Array(NM * 4), oc = new Uint8Array(NM * 4), od = new Uint8Array(NM * 4), ok = new Float32Array(NM);
  const triAt = (H, L, x, z, y) => {   // (x, z) 上面有没有东西盖着（比地面高 3 公分以上）
    for (let q = L[0]; q < L[1]; q++) {
      const { P, I } = H.src[H.Sx[q]], t = H.T[q], a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = P[a], az = P[a + 2], bx = P[b] - ax, bz = P[b + 2] - az, cx = P[c] - ax, cz = P[c + 2] - az, px = x - ax, pz = z - az, D = bx * cz - cx * bz, u = (px * cz - cx * pz) / D; if (u < 0) continue; const v = (bx * pz - px * bz) / D; if (v < 0 || u + v > 1) continue;
      const yy = P[a + 1] + (P[b + 1] - P[a + 1]) * u + (P[c + 1] - P[a + 1]) * v; if (yy > y + 0.03 && yy < y + 14) return true;
    }
    return false;
  };
  // 离草丛中心一两米的地方：地多高（不是草地＝null）
  const sideY = (s, x, z) => {
    const i = Math.floor(x / C), j = Math.floor(z / C), L = s.hash.list(i, j); if (!L) return null; const { P, pv, rk } = s, I = s.hash.src[0].I;
    for (let q = L[0]; q < L[1]; q++) {
      const t = s.hash.T[q], a = I[t], b = I[t + 1], c = I[t + 2], ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3] - ax, bz = P[b * 3 + 2] - az, cx = P[c * 3] - ax, cz = P[c * 3 + 2] - az, px = x - ax, pz = z - az, D = bx * cz - cx * bz, u = (px * cz - cx * pz) / D; if (u < 0) continue; const v = (bx * pz - px * bz) / D; if (v < 0 || u + v > 1) continue;
      if ((pv && pv[a] + (pv[b] - pv[a]) * u + (pv[c] - pv[a]) * v > 0.5) || (rk && rk[a] + (rk[b] - rk[a]) * u + (rk[c] - rk[a]) * v > 0.75)) return null; const y = P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u + (P[c * 3 + 1] - P[a * 3 + 1]) * v, B = s.block && s.block.list(i, j);
      return !s.free && (solid(x, z) || deck(x, z, y) || avoid(x, z, y) || (B && triAt(s.block, B, x, z, y))) ? null : y;
    }
    return null;
  };
  const DEF = [0.2, 0.33];
  function grow(s, ly, ci, cj) {
    const Y = LY[ly], N0 = Y.N, o3 = h2(ci, cj, 77 + ly); let n = 0, lo = 1e9, hi = -1e9; const { P, N, pv, rk, cl } = s, I = s.hash.src[0].I;
    for (let sj = 0; sj < Y.S; sj++) for (let si = 0; si < Y.S; si++) {
      const i = ci * Y.S + si, j = cj * Y.S + sj, L = s.hash.list(i, j); if (!L) continue; const B = s.block && s.block.list(i, j), R = rng(i * 7919 + j * 104729 + 61 + ly * 15485863), F = FG.get(fk(i, j)), o1 = R(), o2 = R(), o4 = Y.S > 1 ? R() : 0.5;
      const m = L[1] - L[0], q = grow.q.length < m * 9 ? (grow.q = new Float64Array(m * 9 + 90)) : grow.q;
      for (let t = 0; t < m; t++) { const k = s.hash.T[L[0] + t], a = I[k], b = I[k + 1], c = I[k + 2], ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3] - ax, bz = P[b * 3 + 2] - az, cx = P[c * 3] - ax, cz = P[c * 3 + 2] - az, D = 1 / (bx * cz - cx * bz), o = t * 9; q[o] = ax; q[o + 1] = az; q[o + 2] = cz * D; q[o + 3] = -cx * D; q[o + 4] = -bz * D; q[o + 5] = bx * D; q[o + 6] = a; q[o + 7] = b; q[o + 8] = c; }
      const hit = s.free ? () => false : (x, z) => solid(x, z) || (B && triAt(s.block, B, x, z, hit.y));
      for (let k = 0; k < N0 && n < NM; k++) {
        const r1 = R(), r2 = R(), r3 = R(), r4 = R(), r5 = R(), r6 = R(), jit = ly ? 0.9 : 0.14, x = (i + ((o1 + k * 0.7548776662) % 1)) * C + (r1 - 0.5) * jit, z = (j + ((o2 + k * 0.569840291) % 1)) * C + (r2 - 0.5) * jit; let t = 0, u = 0, v = 0;
        for (; t < m; t++) { const o = t * 9, px = x - q[o], pz = z - q[o + 1]; u = px * q[o + 2] + pz * q[o + 3]; if (u < 0) continue; v = px * q[o + 4] + pz * q[o + 5]; if (v >= 0 && u + v <= 1) break; } if (t === m) continue;
        const o = t * 9, a = q[o + 6], b = q[o + 7], c = q[o + 8], w = 1 - u - v, y = P[a * 3 + 1] * w + P[b * 3 + 1] * u + P[c * 3 + 1] * v; if (y < 0.9) continue;
        const pk = pv ? pv[a] * w + pv[b] * u + pv[c] * v : 0, rr = rk ? rk[a] * w + rk[b] * u + rk[c] * v : 0; if (rr > 0.72 || pk > (ly ? 0.55 : 1.05)) continue;
        let cr = cl[a * 3] * w + cl[b * 3] * u + cl[c * 3] * v, cg = cl[a * 3 + 1] * w + cl[b * 3 + 1] * u + cl[c * 3 + 1] * v, cb = cl[a * 3 + 2] * w + cl[b * 3 + 2] * u + cl[c * 3 + 2] * v;
        if (rr > 0.02) { const e = 1 / Math.max(1 - rr, 0.35); cr = Math.max(0.02, (cr - 0.262 * rr) * e); cg = Math.max(0.02, (cg - 0.254 * rr) * e); cb = Math.max(0.02, (cb - 0.247 * rr) * e); }   // 混进来的岩石灰先减掉（跟地形着色器一样），才认得出底下是草还是沙
        if (pk < 0.6 && cr > cg * 1.0) continue;   // 沙滩
        let nx = N[a * 3] * w + N[b * 3] * u + N[c * 3] * v, ny = N[a * 3 + 1] * w + N[b * 3 + 1] * u + N[c * 3 + 1] * v, nz = N[a * 3 + 2] * w + N[b * 3 + 2] * u + N[c * 3 + 2] * v; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl; if (ny < (y < 11 ? 0.66 : 0.44)) continue;
        let weed = 0; const stone = pk > 0.72; hit.y = y; if (stone && k % 2) continue;
        if (F) { let bad = false; for (const f of F) { if (Math.abs((f[5] ?? y) - y) > 1.2) continue; const dx = x - f[0], dz = z - f[1], cs = Math.cos(f[2]), sn = Math.sin(f[2]); if (Math.abs(dx * cs + dz * sn) < f[3] + 0.05 && Math.abs(-dx * sn + dz * cs) < f[4] + 0.05) { bad = true; break; } } if (bad) continue; }
        if (!s.free && (hit(x, z) || deck(x, z, y) || avoid(x, z, y))) continue;
        if (stone) {   // 石板上：只有墙脚一小丛一小丛，还有缝里很少几根
          const foot = hit(x + 0.17, z) || hit(x - 0.17, z) || hit(x, z + 0.17) || hit(x, z - 0.17); if (!(foot ? r3 < 0.55 && vn(x * 0.9, z * 0.9, 31) > 0.45 : r3 < 0.02 && vn(x * 0.35, z * 0.35, 33) > 0.5)) continue; weed = 1;
        }
        const L0 = 0.3 * cr + 0.6 * cg + 0.1 * cb, lawn = smooth(DEF[0], DEF[1], L0), cm = vn(x * 0.85, z * 0.85, 5) * 0.65 + vn(x * 2.6, z * 2.6, 6) * 0.35, wild = smooth(0.46, 0.7, vn(x * 0.13, z * 0.13, 7));
        let h = (0.15 + 0.14 * r4 * r4) * (0.55 + 1.0 * cm) * (1 + 0.95 * wild * (1 - 0.55 * lawn)) * (1.25 - 0.35 * lawn), wd = 0, ty = 0, y1 = y;
        if (ly === 0) {
          if (!weed && cm < 0.34 && r3 < 0.6) h *= 0.66;   // 稀的地方：矮草填满，不露平地
          wd = 0.27 + 0.16 * r5 + 0.5 * h; const fl = vn(x * 0.21, z * 0.21, 9) * 0.6 + vn(x * 0.7, z * 0.7, 10) * 0.4; if (wild > 0.4 && r3 > 0.72 - 0.3 * wild) ty = 3;
          if (!weed && (hit(x + Math.cos(r6 * 6.283) * 0.24, z + Math.sin(r6 * 6.283) * 0.24) || (F && F.some((f) => Math.hypot(x - f[0], z - f[1]) < Math.max(f[3], f[4]) + 0.3)))) h *= 1.45;
          if (weed) { h = 0.07 + 0.09 * r4; wd = 0.12 + 0.1 * r5; }
          else if ((fl > 0.63 && r3 > 0.94) || (fl < 0.26 && r3 > 0.975)) { ty = 1; h = 0.16 + 0.12 * r4; wd = h * 0.62; }
        } else {   // 中、远：宽的草丛。两头落在路上、墙里、岩石上就缩窄，还不行就不种
          h *= ly === 1 ? 1.12 + 0.3 * r2 : 1.85 + 0.7 * r2; wd = ly === 1 ? 0.95 + 0.6 * r5 : 2.5 + 1.7 * r5; if (wild > 0.35 && r3 > 0.5) { ty = 3; h *= 1.15; }
          let fit = false; for (let tr = 0; tr < 3 && !fit; tr++) { let mn = 0; fit = true; for (let e = 0; e < 4; e++) { const dx = (e < 2 ? (e ? 0.45 : -0.45) : 0) * wd, dz = (e < 2 ? 0 : e > 2 ? 0.45 : -0.45) * wd, yy = sideY(s, x + dx, z + dz); if (yy === null) { fit = false; break; } mn = Math.min(mn, yy - (y - (nx * dx + nz * dz) / Math.max(ny, 0.4))); } if (!fit) wd *= 0.5; else y1 = y + Math.max(-0.4 * h, mn); }
          if (!fit) continue; if (ly === 2 && wd < 1.4) h *= 0.62;
        }
        h = Math.min(h, ly === 0 ? 0.42 : ly === 1 ? 0.52 : 0.95); const p4 = n * 4, qk = ly ? (k + ((o4 + o3) % 1)) / N0 : (k + 0.5) / N0; oa[p4] = x; oa[p4 + 1] = y1; oa[p4 + 2] = z; oa[p4 + 3] = h; ob[p4] = F8(r6); ob[p4 + 1] = F8(0.5 + (r1 - 0.5) * 0.9); ob[p4 + 2] = F8(wd / Y.WS); ob[p4 + 3] = ty + ly * 4; oc[p4] = F8(r2); oc[p4 + 1] = F8(pk / 1.25); oc[p4 + 2] = F8(L0); oc[p4 + 3] = F8(1 - 0.74 * Math.pow(qk, 0.6)); od[p4] = F8(nx * 0.5 + 0.5); od[p4 + 1] = F8(nz * 0.5 + 0.5); od[p4 + 2] = weed ? 255 : F8(Math.min(0.72, rr) / 1.275); od[p4 + 3] = F8((r4 * 7.3 + r5) % 1); ok[n++] = qk; if (y < lo) lo = y; if (y > hi) hi = y;
      }
    }
    if (!n) return null; const W = C * Y.S, e = { x: ci * W, z: cj * W, w: W, lo, hi, n, k: new Float32Array(n), a: new Float32Array(n * 4), b: new Uint8Array(n * 4), c: new Uint8Array(n * 4), d: new Uint8Array(n * 4) };
    const od2 = Y.S > 1 ? Array.from({ length: n }, (_, i) => i).sort((p, r) => ok[p] - ok[r]) : null;   // 越前面的越晚消失
    for (let i = 0; i < n; i++) { const p = od2 ? od2[i] : i; e.k[i] = ok[p]; for (let m = 0; m < 4; m++) { e.a[i * 4 + m] = oa[p * 4 + m]; e.b[i * 4 + m] = ob[p * 4 + m]; e.c[i * 4 + m] = oc[p * 4 + m]; e.d[i * 4 + m] = od[p * 4 + m]; } }
    e.B = new Uint32Array(e.b.buffer); e.C = new Uint32Array(e.c.buffer); e.D = new Uint32Array(e.d.buffer); return e;   // 四个小数当一个大数抄，快
  }
  grow.q = new Float64Array(900);
  // ---- 每一帧：近的先长；镜头走动、转头才重排要画哪几丛 ----
  const pc = new THREE.Vector3(1e9, 0, 0), pd = new THREE.Vector3(), dir = new THREE.Vector3(), st = { n: 0, by: [0, 0, 0], cells: 0, ms: 0, fills: 0, growMs: 0 }; let dirty = true, vis = '', cur = [[], [], []], todo = [], ci = 1e9, cj = 1e9;
  const need = (d, R) => (d > R ? -1 : Math.pow(Math.max(0, (1 - d / R) / 0.74), 1 / 0.6));   // 离 d 米的这一格，排第几成以前的还看得到
  function scan(cam) {   // 换了一格：列出附近要的格子，近的排前面
    ci = Math.floor(cam.x / C); cj = Math.floor(cam.z / C); cur = [[], [], []]; todo = []; if (cam.y > 420) return;
    LY.forEach((Y, ly) => {
      const W = C * Y.S, c0 = Math.floor(cam.x / W), c1 = Math.floor(cam.z / W), r = Math.ceil(Y.R / W) + 1, M = cells[ly], g0 = Math.max(0, cam.y - 200);
      for (const s of srcs) {
        if (s.mesh && !s.mesh.visible) continue; if (s.isle && Math.hypot(cam.x - s.isle.x, cam.z - s.isle.z) > s.isle.R + Y.R) continue; prepLand(s); const b = s.box;
        for (let j = c1 - r; j <= c1 + r; j++) for (let i = c0 - r; i <= c0 + r; i++) {
          if ((i + 1) * W < b[0] || i * W > b[2] || (j + 1) * W < b[1] || j * W > b[3]) continue;
          const dx = Math.max(i * W - cam.x, 0, cam.x - (i + 1) * W), dz = Math.max(j * W - cam.z, 0, cam.z - (j + 1) * W), d = Math.hypot(dx, dz, g0); if (d > Y.R + 2.5) continue;
          const key = fk(i, j) + s.id * 1e8, e = M.get(key); if (e !== undefined) { if (e) cur[ly].push(e); } else todo.push([(d + 6) / Y.R, key, s, ly, i, j, (i + 0.5) * W, (j + 0.5) * W]);
        }
      }
      const keep = Y.R * 1.5 + 60; if (M.size > (ly ? 420 : 700)) for (const [k, e] of M) if (!e || Math.hypot(e.x - cam.x, e.z - cam.z) > keep) M.delete(k);   // 离远了的格子丢掉，回来再长（长出来一模一样）
    });
    const l = Math.hypot(dir.x, dir.z) || 1; for (const t of todo) { const x = t[6] - cam.x, z = t[7] - cam.z, q = Math.hypot(x, z) || 1; if (q > 30 && (x * dir.x + z * dir.z) / (q * l) < 0.35) t[0] += 0.7; }   // 镜头前面的先长
    todo.sort((a, b) => a[0] - b[0]); dirty = true;
  }
  srcs.forEach((s, k) => { s.id = k; });
  const fr = new THREE.Frustum(), fm = new THREE.Matrix4(), pt = new THREE.Vector3(); let p0 = 0, p5 = 0, whole = false;
  const out = (x, y, z, R) => { pt.set(x, y, z); const lim = -(R + 0.6 + (pt.distanceTo(camera.position) + R) * 0.13); for (let k = 0; k < 4; k++) if (fr.planes[k].distanceToPoint(pt) < lim) return true; return false; };
  const pd9 = (d) => Math.max(0, d - 9) * 0.067;   // 躲在 9 米外的房子后面：镜头再走 0.6 米，那里会露出多少（近的墙角后面露得快）
  const zoomed = () => { const e = camera.projectionMatrix.elements; return Math.abs(e[0] - p0) > 0.03 * p0 || Math.abs(e[5] - p5) > 0.03 * p5; };   // 镜头拉近拉远、画面变宽：也要重排
  // 2026-12-28：以前一格一格整格送，量出来四成到六成的草是「已经矮到看不见」的（近的那层一过 5～17 米就一丛一丛收掉）、两成多在画面外 → 现在一丛一丛挑：
  //   画面外的、着色器里高度一定是 0 的（太远收掉了、还在前一层范围里没长出来）不送。照「再走 0.6 米、再转 GT 弧度也够用」留余地，超过就重排，所以画面一模一样
  //   节数也一丛一丛挑：过了 MORPH 那一段（样子已经慢慢变成少一节的）才换网格
  const GT = 0.035, GM = 0.38, pl = new Float32Array(16);
  function sow(e, c, ly, Rn, zm, m0, mA, sA, mB, sB) {   // 这一格的前 c 丛：离镜头 sA 米内用 m0，sB 米内用 mA，再远用 mB
    const cam = camera.position, cx = cam.x, cy = cam.y, cz = cam.z, a = e.a, w4 = e.c, wd = e.b, Y = LY[ly], gh = [1.35, 1.2, 0.8][ly], in0 = Y.IN[0] - GM;
    for (let i = 0; i < c; i++) {
      const o = i * 4, x = a[o] - cx, h = a[o + 3] * gh, y = a[o + 1] - cy, z = a[o + 2] - cz, d = Math.sqrt(x * x + y * y + z * z);
      if (d < in0 || d - GM > Rn * (w4[o + 3] / 255) * (0.997 - 0.32 * Math.sqrt(0.0045 / Math.max(h, 0.0045)))) continue;   // 着色器：高度不到 1.4 公分＝0
      const X = a[o], Yy = a[o + 1] + h * 0.5, Z = a[o + 2], lim = -((wd[o + 2] / 255) * Y.WS * 0.6 + h * 0.9 + GM + d * (GT + 0.012)); if (pl[0] * X + pl[1] * Yy + pl[2] * Z + pl[3] < lim || pl[4] * X + pl[5] * Yy + pl[6] * Z + pl[7] < lim || pl[8] * X + pl[9] * Yy + pl[10] * Z + pl[11] < lim || pl[12] * X + pl[13] * Yy + pl[14] * Z + pl[15] < lim) continue;
      BL.put(d < sA ? m0 : d < sB ? mA : mB, e, i);
    }
  }
  function fill() {
    const cam = camera.position, hf = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.24, fx = dir.x, fz = dir.z, fl = Math.hypot(fx, fz), all = fl < 0.55; let n = 0, nc = 0; for (const m of BL.M) m.n = 0; camera.updateMatrixWorld(); fr.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); p0 = camera.projectionMatrix.elements[0]; p5 = camera.projectionMatrix.elements[5]; const zm = U.uGZm.value = Math.max(1, p5 / 1.732);
    for (let k = 0; k < 4; k++) { const q = fr.planes[k]; pl[k * 4] = q.normal.x; pl[k * 4 + 1] = q.normal.y; pl[k * 4 + 2] = q.normal.z; pl[k * 4 + 3] = q.constant; }
    LY.forEach((Y, ly) => {
      const L = [], hw = (C * Y.S) / 2, W = hw * 2, n0 = n;   // 下面 out＝整格在画面外（照「再走 0.6 米、再转 0.13 弧度也够用」算，转到那么多以前早就重排了）；cut.behind＝整格躲在山后面（多留 0.022 × 距离：重排以前镜头最多再升高半米）
      for (const e of cur[ly]) {
        const dx = Math.max(e.x - cam.x, 0, cam.x - e.x - W), dy = Math.max(e.lo - cam.y, 0, cam.y - e.hi), dz = Math.max(e.z - cam.z, 0, cam.z - e.z - W), d = Math.hypot(dx, dy, dz) - 0.7; if (d > Y.R) continue;
        if (ly) { const fx2 = Math.max(Math.abs(e.x + hw - cam.x) + hw, 0), fz2 = Math.abs(e.z + hw - cam.z) + hw, fy2 = Math.max(Math.abs(e.lo - cam.y), Math.abs(e.hi - cam.y)); if (Math.hypot(fx2, fy2, fz2) < Y.IN[0]) continue; }   // 整格都还在前一层的范围里
        if (!all) { const mx = e.x + hw - cam.x, mz = e.z + hw - cam.z, l = Math.hypot(mx, mz), rr = hw * 1.45; if (l > rr * 1.2) { const a = Math.acos(Math.max(-1, Math.min(1, (mx * fx + mz * fz) / (l * fl)))); if (a > hf + Math.asin(Math.min(1, rr / l))) continue; } }
        if (!whole && (out(e.x + hw, (e.lo + e.hi) / 2 + 0.4, e.z + hw, Math.hypot(hw, hw, (e.hi - e.lo) / 2) + 1.2) || (cut && d > 9 && cut.behind(camera, e.x - 1 - pd9(d), e.hi + 1 + 0.022 * d + 0.4 * pd9(d), e.z - 1 - pd9(d), e.x + W + 1 + pd9(d), e.z + W + 1 + pd9(d))))) continue;
        L.push([d, e]);
      }
      L.sort((a, b) => a[0] - b[0]); nc += L.length;
      const cnt = (d, e, R) => { const kM = need(d, R); let lo = 0, hi = e.n; while (lo < hi) { const m = (lo + hi) >> 1; if (e.k[m] <= kM) lo = m + 1; else hi = m; } return lo; };
      const most = Y.CAP * srcs.reduce((m, s) => (s.thin && Math.hypot(cam.x - s.isle.x, cam.z - s.isle.z) < s.isle.R ? Math.min(m, s.thin) : m), 0.97);   // 树很多的岛：草少长几成（thin＝留几成），三角面让给树
      let want = Y.R; for (let q = 0; q < 16; q++) { let t = 0; for (const [d, e] of L) t += cnt(d, e, want); if (t <= most) break; want *= 0.94; } Y.want = want;   // 开阔的大草地：圈子缩小到放得下
      const Rn = Math.max(want, U.uGL.value[ly].x), end = n0 + Y.CAP, M = BL.M, few = M.length > 4, far = (k) => MORPH[k][1] * zm + GM, [m0, mA, sA, mB, sB] = ly === 2 ? [M[3], M[3], few ? THIN[1][1] * zm + GM : 0, few ? M[7] : M[3], 0] : ly ? (few ? [M[2], M[4], far(2), M[6], THIN[0][1] * zm + GM] : [M[2], M[2], 0, M[2], 0]) : [M[0], M[1], few ? far(0) : 5, few ? M[5] : M[1], far(1)];
      for (const [d, e] of L) { const c = Math.min(cnt(d, e, Rn), end - n); if (c <= 0) { if (n >= end) break; continue; } n += c; if (whole) for (let i = 0; i < c; i++) BL.put(d < sA ? m0 : d < sB ? mA : mB, e, i); else sow(e, c, ly, Rn, zm, m0, mA, sA, mB, sB); }
      st.by[ly] = n - n0;
    });
    BL.flush(); st.n = n; st.cells = nc; st.fills++; pc.copy(cam); pd.copy(dir); dirty = false;
  }
  return {
    meshes: BL.M.map((m) => m.mesh), U, AMB,
    refill(all) { whole = !!all; fill(); whole = false; if (all) dirty = true; return st.n; },   // 检查用：refill(1)＝画面外、山后面的也排进去
    probe: () => ({ ...st, tris: BL.tris, by4: BL.M.map((m) => m.n), todo: todo.length, kept: cells.map((m) => m.size), R: LY.map((l, k) => +U.uGL.value[k].x.toFixed(1)) }),
    spots: () => cur[0].flatMap((e) => Array.from({ length: e.n }, (_, k) => [e.a[k * 4], e.a[k * 4 + 1], e.a[k * 4 + 2], e.a[k * 4 + 3], e.c[k * 4 + 1] / 204, e.d[k * 4 + 2] === 255 ? 1 : 0])),   // 检查用：附近每一丛 [x, y, z, 高, 几成石板, 是不是墙脚小草]
    update() {
      const cam = camera.position, t0 = performance.now(); U.uGE.value.copy(cam); BL.tick(); camera.getWorldDirection(dir); { const o = NG.uNGOn.value, k = (HILL_N.uGrN.value = smooth(0.4, 0.95, o)), e = smooth(0, 0.3, o); U.uGA.value.set((AMB[0] + (AMB[1] - AMB[0]) * e) * (1 - k) + AMB[2] * k, 1 + 1.3 * k); }
      const v = srcs.map((s) => (s.mesh && s.mesh.visible ? 1 : 0)).join(''); if (v !== vis) { const lab = srcs.filter((s) => s.lab).some((s) => (s.mesh.visible ? 1 : 0) !== s.was); for (const s of srcs) if (s.lab) { s.was = s.mesh.visible ? 1 : 0; if (lab) s.block = s.hash = null; } if (lab) for (const m of cells) m.clear(); vis = v; ci = 1e9; }
      const jump = Math.abs(cam.x - pc.x) + Math.abs(cam.z - pc.z) > 25; if (Math.floor(cam.x / C) !== ci || Math.floor(cam.z / C) !== cj) scan(cam);
      if (todo.length) {   // 一帧长几格（近的先；刚跳到新地方时每帧最多 12 毫秒，平常 2 毫秒）
        const lim = todo.length > 60 ? 12 : 2; let k = 0; while (k < todo.length && (k === 0 || performance.now() - t0 < lim)) { const [, key, s, ly, i, j] = todo[k++]; if (cells[ly].has(key)) continue; const e = grow(s, ly, i, j); cells[ly].set(key, e); if (e) { cur[ly].push(e); dirty = true; } } todo.splice(0, k); st.growMs += performance.now() - t0;
      }
      if (dirty || zoomed() || cam.distanceToSquared(pc) > 0.12 || dir.dot(pd) < Math.cos(GT)) { fill(); if (jump) { LY.forEach((l, k) => { U.uGL.value[k].x = l.want; }); fill(); } }
      LY.forEach((l, k) => { const u = U.uGL.value[k]; if (u.x !== l.want) { u.x += (l.want - u.x) * 0.06; if (Math.abs(u.x - l.want) < 0.05) { u.x = l.want; dirty = true; } } });
      st.ms = Math.max(st.ms * 0.98, performance.now() - t0);
    },
  };
}

// ================= 主岛：平缓的坡改长草 =================
// 城堡脚下、路边平缓的坡以前整圈当成岩石（画出来是顺坡拉长的泥纹）→ 84 米以下、不陡的地方改成草。
//   直接改网格上的「几成岩石、颜色」（地面是存档读进来的，不会重算颜色）；石板、陡壁、水边不动
const RK = [0.262, 0.254, 0.247];
export function greenBanks(g, { fbm, colA, colB }) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, R = g.attributes.aRock.array, V = g.attributes.aPave.array, K = g.attributes.color.array; let n = 0;
  for (let i = 0; i < R.length; i++) {
    const r = R[i], y = P[i * 3 + 1]; if (r < 0.03 || r > 1.01 || V[i] > 0.6 || y < 9 || y > 86) continue; const st = 1 - N[i * 3 + 1]; if (st > 0.3) continue; const x = P[i * 3], z = P[i * 3 + 2];
    const k = (1 - smooth(0.17, 0.3, st)) * (1 - smooth(74, 86, y)) * smooth(9, 14, y) * (1 - 0.3 * smooth(0.6, 0.7, fbm(x * 0.07, z * 0.07, 33))); if (k < 0.01) continue;
    const q = r * (1 - k), f = 0.5 * fbm(x * 0.03, z * 0.03, 6); R[i] = q; n++;
    for (let c = 0; c < 3; c++) { const a = colA.toArray()[c], b = colB.toArray()[c], gr = a + (b - a) * f, u = r > 0.85 ? gr : gr * r + Math.min(0.6, Math.max(0.02, (K[i * 3 + c] - RK[c] * r) / Math.max(1 - r, 0.35))) * (1 - r); K[i * 3 + c] = u * (1 - q) + RK[c] * q; }   // 地形着色器会照 RK 这个灰把岩石那一份减掉，所以混回去也要用同一个灰（不然草会变成蓝绿色）
  }
  return n;
}

// ================= 小岛的山脊磨圆 =================
// 一圈圈的网格（discGeo）：每个点往四邻的平均靠一点，来回几次；keep(x, y, z)＝这里几成要磨（路、平台、水边不磨）
export function smoothDisc(pos, rings, segs, keep, times = 4) {
  const n = pos.count, K = new Float32Array(n), A = pos.array; let Y = new Float32Array(n), Z = new Float32Array(n); for (let i = 0; i < n; i++) { Y[i] = A[i * 3 + 1]; K[i] = i ? 0.62 * keep(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]) : 0; }
  for (let t = 0; t < times; t++) {
    Z.set(Y);
    for (let i = 1; i < rings; i++) for (let k = 0; k < segs; k++) { const o = 1 + (i - 1) * segs, a = o + k; if (!K[a]) continue; const l = o + ((k + segs - 1) % segs), r = o + ((k + 1) % segs), d = i > 1 ? a - segs : 0, u = a + segs; Z[a] = Y[a] + K[a] * ((Y[l] + Y[r] + Y[d] + Y[u]) * 0.25 - Y[a]); }
    [Y, Z] = [Z, Y];
  }
  for (let i = 0; i < n; i++) A[i * 3 + 1] = Y[i];
}
// 圈圈网格上 (x, z) 的高度（查最近那一格四个角）
export function discH(pos, cx, cz, rad, rings, segs) {
  const A = pos.array, at = (i, k) => A[(i <= 0 ? 0 : 1 + (i - 1) * segs + (((k % segs) + segs) % segs)) * 3 + 1];
  return (x, z) => { const dx = x - cx, dz = z - cz, r = (Math.hypot(dx, dz) / rad) * rings, a = ((Math.atan2(dz, dx) / (Math.PI * 2) + 1) % 1) * segs, i = Math.min(rings - 1, Math.floor(r)), k = Math.floor(a), u = Math.min(1, r - i), v = a - k; return (at(i, k) * (1 - v) + at(i, k + 1) * v) * (1 - u) + (at(i + 1, k) * (1 - v) + at(i + 1, k + 1) * v) * u; };
}

// ================= 石头、灌木放哪 =================
const h1 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
// 在岛上找地方：want 个；score(x, z, y, 凸不凸, 陡不陡)＝有多适合（0～1）。回 [[x, z, y, 坡度x, 坡度z, 乱数], …]
export function spotsOn({ x: cx, z: cz, R, seed }, H, want, score, tries = want * 14) {
  const out = []; for (let t = 0; t < tries && out.length < want; t++) {
    const a = h1(t, seed) * 6.2832, r = Math.sqrt(h1(t, seed + 5)) * R, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = H(x, z); if (y < 3) continue;
    const e = 7, l = H(x - e, z), q = H(x + e, z), d = H(x, z - e), u = H(x, z + e), cv = y - (l + q + d + u) / 4, gx = (q - l) / (2 * e), gz = (u - d) / (2 * e); if (h1(t, seed + 9) > score(x, z, y, cv, Math.hypot(gx, gz))) continue; out.push([x, z, y, gx, gz, h1(t, seed + 13)]);
  } return out;
}
// 一颗：先有一个大方块，被一个个平面切掉角（跟 crags.js 同一种做法，矮一点、圆一点）。回 [[法线, 一圈点], …]
function stone(seed) {
  const R = (k) => h1(seed, k), P = [], add = (x, y, z, d) => { const l = Math.hypot(x, y, z); P.push([x / l, y / l, z / l, d]); };
  for (const [x, y, z, d] of [[1, 0.15, 0, 0.75], [-1, 0.1, 0.1, 0.75], [0.1, 0.1, 1, 0.65], [0, 0.15, -1, 0.65], [0.1, 1, 0.05, 0.5], [0, -1, 0, 0.7]]) add(x + 0.4 * (R(P.length) - 0.5), y + 0.2 * (R(P.length + 9) - 0.5), z + 0.4 * (R(P.length + 19) - 0.5), d + 0.3 * R(P.length + 29));
  for (let k = 0; k < 11; k++) { const a = R(40 + k) * 6.283, e = -0.1 + 1.05 * R(60 + k), q = Math.sqrt(Math.max(0.05, 1 - e * e * 0.85)); add(Math.cos(a) * q, e, Math.sin(a) * q, 0.6 + 0.3 * R(80 + k)); }
  const F = []; for (let i = 0; i < P.length; i++) {
    const [nx, ny, nz, d] = P[i], u = Math.abs(ny) < 0.8 ? [nz, 0, -nx] : [0, nz, -ny], ul = Math.hypot(...u), a = u.map((v) => v / ul), b = [ny * a[2] - nz * a[1], nz * a[0] - nx * a[2], nx * a[1] - ny * a[0]];
    let poly = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([s, t]) => [nx * d + a[0] * s + b[0] * t, ny * d + a[1] * s + b[1] * t, nz * d + a[2] * s + b[2] * t]);
    for (let j = 0; j < P.length && poly.length; j++) { if (j === i) continue; const q = P[j], D = (p) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] - q[3], out = []; for (let k = 0; k < poly.length; k++) { const p = poly[k], r = poly[(k + 1) % poly.length], x = D(p), y = D(r); if (x <= 0) out.push(p); if ((x < 0 && y > 0) || (x > 0 && y < 0)) { const t = x / (x - y); out.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, p[2] + (r[2] - p[2]) * t]); } } poly = out; }
    if (poly.length > 2 && ny > -0.8) F.push([[nx, ny, nz], poly]);
  } return F;
}
// 半埋在草里的石头：一座岛合成一个网格，用地形的材质（aRock＝2 就画成岩石），不多编一支着色器。list＝spotsOn 的结果，size(乱数)＝半径
let SHAPES = null;
export function knollGeo(list) {   // 只算形状：{ g, o 摆在哪 }（另外一条线可以先算好）
  if (!list.length) return null; SHAPES = SHAPES || Array.from({ length: 14 }, (_, k) => stone(k * 11 + 5)); const p = [], nn = [], ix = [], v = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), o = [list[0][0], list[0][2], list[0][1]];
  list.forEach(([x, z, y, gx, gz, q], i) => {
    for (let c = 0, m = q > 0.55 ? 3 : 1; c < m; c++) {   // 一大颗旁边常带一两颗小的
      const r = c ? 0.25 + 0.3 * h1(i, 30 + c) : 0.55 + 1.7 * q * q, a = h1(i, 20 + c) * 6.283, d = c ? (0.8 + 1.7 * q * q) * (0.9 + 0.5 * h1(i, 24 + c)) : 0, X = Math.cos(a) * d, Z = Math.sin(a) * d;
      up.set(-gx, 1, -gz).normalize().lerp(Y, 0.35).normalize(); const M = new THREE.Matrix4().compose(v.set(x + X - o[0], y + gx * X + gz * Z - 0.16 * r - o[1], z + Z - o[2]), new THREE.Quaternion().setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, h1(i, 3 + c) * 6.283)), new THREE.Vector3(r * (0.9 + 0.5 * h1(i, 6 + c)), r * (0.62 + 0.3 * h1(i, 7 + c)), r * (0.8 + 0.4 * h1(i, 8 + c)))), N = new THREE.Matrix3().getNormalMatrix(M);
      for (const [fn, poly] of SHAPES[Math.floor(h1(i, 40 + c) * 14)]) { const b = p.length / 3; n.set(...fn).applyMatrix3(N).normalize(); for (const w of poly) { const T = new THREE.Vector3(...w), s = 1 / T.length(); T.applyMatrix4(M); p.push(T.x, T.y, T.z); const m2 = new THREE.Vector3(...w).multiplyScalar(s).applyMatrix3(N).normalize().lerp(n, 0.6).normalize(); nn.push(m2.x, m2.y, m2.z); } for (let j = 2; j < poly.length; j++) ix.push(b, b + j - 1, b + j); }
    }
  });
  const g = new THREE.BufferGeometry(), c = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c * 3).fill(0.27), 3)); g.setAttribute('aPave', new THREE.BufferAttribute(new Float32Array(c), 1)); g.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(c).fill(2), 1)); g.setIndex(ix); g.computeBoundingSphere(); return { g, o };
}
export function buildKnolls({ scene, mat, geo, key, cast = true }) {   // geo＝knollGeo 的结果
  if (!geo) return null; const m = new THREE.Mesh(geo.g, mat); m.position.set(...geo.o); m.name = 'knolls-' + key; m.receiveShadow = true; m.castShadow = cast; m.renderOrder = -20; m.userData.knoll = 1; scene.add(m); return { m, tris: geo.g.index.count / 3 };
}
