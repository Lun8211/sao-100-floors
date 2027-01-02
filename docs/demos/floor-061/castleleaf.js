// 第 61 层：城堡庭园近处的真叶子（2026-12-25）
//   城堡的树、灌木、爬藤是一张张「枝条的照片」拼的：十几米外很像，走到旁边就看得出是平的贴纸。
//   镜头 12 米内的每一张照片上，再长出几片真的叶子（跟街上的树同一个做法：flora.js 的 lifted 把拍照用的那几片叶子抄出来，照原来的位置、朝向立起来）
//   跟城堡用同一支材质、同一张合图，不用多编译一支着色器；走动时只改新进来、刚离开的那几张，站着不动就完全不花时间
import * as THREE from 'three';
import { lifted } from './flora.js';
import { LV, LV_N as S, ONE_UV } from './castlegreen.js';

const { hypot, max, min, log, round } = Math;
const R0 = 12, R1 = 13.5, CELL = 4, PER = 12;   // 几米内要有、几米外收掉、一格几米、一张照片最多几片
// 每一种照片：[哪一枝, 贴哪张单片近照, 前面几片, 后面几片, 料号]（顺序＝castlegreen.js 的 KIND）
const KD = [['holm', 'oneO', 8, 4, 15], ['leaf', 'oneH', 6, 3, 15], ['leaf2', 'oneH', 9, 0, 15], ['ivy', 'oneI', 12, 0, 16], ['trail', 'oneI', 12, 0, 16]];

// G＝修道院那一组（自己的座标）；mat＝近看版的材质；K、T＝修道院米换成游戏米；cap＝最多同时几张照片长叶子
export function buildCastleLeaf({ G, mat, K, T, cap = 900 }) {
  const D = new Float32Array(LV.d), N = D.length / S, grid = new Map(), key = (i, j) => (i + 512) * 1024 + j + 512; LV.d = [];
  for (let q = 0; q < N; q++) {
    const o = q * S; for (let k = 0; k < 3; k++) D[o + k] = D[o + k] * K + T[k]; for (let k = 3; k < 9; k++) D[o + k] *= K;
    const c = key(Math.floor(D[o] / CELL), Math.floor(D[o + 2] / CELL)), l = grid.get(c); if (l) l.push(q); else grid.set(c, [q]);
  }
  const LF = KD.map(([k, one, nf, nb, m]) => { const L = lifted(k), lum = (q) => 0.3 * q.c[0] + 0.6 * q.c[1] + 0.1 * q.c[2], av = m === 16 ? L.f.reduce((s, q) => s + lum(q), 0) / L.f.length : 1; for (const q of [...L.f, ...L.b]) q.lu = lum(q) / av; return { L, uv: ONE_UV[one].map((v) => v * K), nf, nb, m }; });
  // 一张照片固定占 PER 片叶子的位置；空着的缩成一点（画不出来）
  const V = PER * 4, NV = cap * V, g = new THREE.BufferGeometry(), at = (n, A, s, norm = false) => { const a = new THREE.BufferAttribute(new A(NV * s), s, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const P = at('position', Float32Array, 3), NR = at('normal', Int8Array, 4, true), U = at('aAU', Float32Array, 2), M = at('aAM', Uint8Array, 4); g.setAttribute('aAV', new THREE.BufferAttribute(new Float32Array(NV * 2), 2)); g.setAttribute('aRO', new THREE.BufferAttribute(new Int8Array(NV * 4), 4, true));
  const I = new Uint32Array(cap * PER * 6); for (let i = 0; i < cap * PER; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); g.setIndex(new THREE.BufferAttribute(I, 1)); g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'castle-leaf'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.raycast = () => {}; mesh.layers.set(1); G.add(mesh);   // 第 1 层：湖面倒影里不画
  const slot = new Int32Array(N).fill(-1), has = new Int32Array(cap).fill(-1), free = Array.from({ length: cap }, (_, i) => cap - 1 - i), stamp = new Uint32Array(N); let tick = 0, used = 0;
  const touch = (s, all) => { const v = s * V; for (const a of all ? [P, NR, U, M] : [P]) { a.addUpdateRange(v * a.itemSize, V * a.itemSize); a.needsUpdate = true; } };
  const e1 = [0, 0, 0], e2 = [0, 0, 0], f = [0, 0, 0];
  function put(s, q) {
    const o = q * S, { L, uv, nf, nb, m } = LF[D[o + 19]], mx = D[o + 20], lw = hypot(D[o + 3], D[o + 4], D[o + 5]) || 1, lh = hypot(D[o + 6], D[o + 7], D[o + 8]) || 1; let v = s * V;
    for (let k = 0; k < 3; k++) { e1[k] = D[o + 3 + k] / lw; e2[k] = D[o + 6 + k] / lh; }
    f[0] = e1[1] * e2[2] - e1[2] * e2[1]; f[1] = e1[2] * e2[0] - e1[0] * e2[2]; f[2] = e1[0] * e2[1] - e1[1] * e2[0]; const sgn = f[0] * D[o + 9] + f[1] * D[o + 10] + f[2] * D[o + 11] < 0 ? -1 : 1; for (let k = 0; k < 3; k++) f[k] *= sgn;
    for (let i = 0; i < PER; i++) {
      const front = i < nf, src = front ? L.f : L.b; if (i >= nf + nb || !src.length) { for (let e = 0; e < 4; e++) { P.array[v * 3] = D[o]; P.array[v * 3 + 1] = D[o + 1]; P.array[v * 3 + 2] = D[o + 2]; v++; } continue; }
      const a = src[(q * 5 + (front ? i * 3 : (i - nf) * 5)) % src.length], sg = front ? 1 : -1, y01 = min(1, max(0, a.mid[1] * 0.5 + 0.5)), ao0 = D[o + 15] + (D[o + 16] - D[o + 15]) * y01, lu = a.lu * (front ? 1.05 : 0.85);
      const ao = m === 15 ? ao0 + 0.455 * log(max(0.2, lu)) : ((0.4 + 0.6 * ao0) * lu - 0.4) / 0.6, A = round(min(1, max(0.02, ao)) * 255), t = round(D[o + 17] * 255);
      for (let e = 0; e < 4; e++) {
        const [x, y, z] = a.P[e], X = x * mx, dz = (z * 0.85 + sg * 0.012 + (m === 16 ? 0.03 : 0)) * lh, w = e === 1 || e === 2 ? 0.26 : -0.26, v3 = v * 3, v4 = v * 4;
        for (let k = 0; k < 3; k++) { P.array[v3 + k] = D[o + k] + D[o + 3 + k] * X + D[o + 6 + k] * y + f[k] * dz; NR.array[v4 + k] = round(max(-1, min(1, D[o + 12 + k] * 0.82 + (e1[k] * a.b[0] * mx + e2[k] * a.b[1] + f[k] * a.b[2]) * w)) * 127); }
        U.array[v * 2] = e === 1 || e === 2 ? uv[2] : uv[0]; U.array[v * 2 + 1] = e > 1 ? uv[3] : uv[1]; M.array[v4] = m; M.array[v4 + 1] = A; M.array[v4 + 2] = t; M.array[v4 + 3] = 128 + D[o + 18]; v++;   // 随机数加 128＝着色器认得「这是真的叶子」（侧着看不用变透明）
      }
    }
  }
  const last = new THREE.Vector3(1e9, 0, 0), info = { cards: N, cap, near: 0, used: 0, ms: 0 }; let list = [], more = false;
  return {
    mesh, info,
    update(v, jump = false) {
      if (!more && v.distanceToSquared(last) < 0.5) return; const t0 = performance.now();
      if (v.distanceToSquared(last) >= 0.5) {
        last.copy(v); list = []; const ci = Math.floor(v.x / CELL), cj = Math.floor(v.z / CELL), r = Math.ceil(R0 / CELL);
        for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const l = grid.get(key(i, j)); if (l) for (const q of l) { const o = q * S, d = (D[o] - v.x) ** 2 + (D[o + 1] - v.y) ** 2 + (D[o + 2] - v.z) ** 2; if (d < R0 * R0) list.push([d, q]); } }
        list.sort((a, b) => a[0] - b[0]); info.near = list.length; if (list.length > cap) list.length = cap; tick++; for (const e of list) stamp[e[1]] = tick;
        const full = list.length >= cap * 0.96; for (let s = 0; s < cap; s++) { const q = has[s]; if (q < 0 || stamp[q] === tick) continue; const o = q * S; if (!full && (D[o] - v.x) ** 2 + (D[o + 1] - v.y) ** 2 + (D[o + 2] - v.z) ** 2 < R1 * R1 && free.length > cap * 0.1) continue; P.array.fill(0, s * V * 3, (s + 1) * V * 3); touch(s, false); has[s] = -1; slot[q] = -1; free.push(s); }
      }
      let k = jump ? 1e9 : 90; more = false; for (const [, q] of list) { if (slot[q] >= 0) continue; if (!free.length) break; if (k-- <= 0) { more = true; break; } const s = free.pop(); has[s] = q; slot[q] = s; put(s, q); touch(s, true); }   // 近的先长，一帧最多 90 张
      let hi = cap - 1; while (hi >= 0 && has[hi] < 0) hi--; used = hi + 1; g.setDrawRange(0, used * PER * 6); mesh.visible = used > 0; info.used = cap - free.length; info.ms = max(info.ms * 0.98, performance.now() - t0);
    },
  };
}

// 城堡四周的草地：给 hill.js 的真草用（世界座标）。gr＝那一点几成是草、pk＝疏密
export function castleLawn(G, K, T) {
  const A = LV.tri, n = A.length / 15, g = new THREE.BufferGeometry(), p = new Float32Array(n * 9), nr = new Float32Array(n * 9), c = new Float32Array(n * 9), rk = new Float32Array(n * 3), v = new THREE.Vector3(), q = [0, 1, 2].map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const o = i * 15; for (let k = 0; k < 3; k++) { v.set(A[o + k * 3] * K + T[0], A[o + k * 3 + 1] * K + T[1], A[o + k * 3 + 2] * K + T[2]).applyMatrix4(G.matrixWorld); q[k].copy(v); v.toArray(p, i * 9 + k * 3); }
    a.copy(q[1]).sub(q[0]).cross(b.copy(q[2]).sub(q[0])).normalize(); if (a.y < 0) a.negate();
    for (let k = 0; k < 3; k++) { a.toArray(nr, i * 9 + k * 3); const w = min(1, max(0, (0.66 - A[o + 9 + k]) / 0.3)), pk = min(1, A[o + 12 + k]); rk[i * 3 + k] = min(1, w * 0.8 + 0.34 * (1 - pk)); c.set([0.155, 0.205, 0.085], i * 9 + k * 3); }
  }
  LV.tri = []; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aRock', new THREE.BufferAttribute(rk, 1)); return g;
}
