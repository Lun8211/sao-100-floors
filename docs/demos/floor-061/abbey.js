// 第 61 层：圣米歇尔山修道院（2026-12-23）
//   abbeykit.js＝搭墙、窗、扶壁、尖塔的工具；abbeyparts.js＝每一栋（照 1877 年平面图）；abbeybase.js＝山脚的挡土墙、台阶、门楼、岩石；abbeymat.js＝材质
//   两套：远看一整份（画 1 次、约 2 万面）、近看分 8 块（走近哪块就慢慢淡成精细版，不会突然跳）
import * as THREE from 'three';
import { makeKit } from './abbeykit.js';
import { PARTS } from './abbeyparts.js';
import { base, toWorld, treeAt, GATE, AVOID, FOOT, abbeyLamps, lampPose, FLAGS } from './abbeybase.js';
import { tapeRec } from './geow.js';
import { MT } from './mountain.js';
import { STONES } from './stonebin.js';   // STONES.tree＝山上的树：x、z（0.1 米）、大小、颜色、哪种、随机
import { buildAbbeyMat } from './abbeymat.js';
import { GU, bakeCastleGreen, greenInfo, greenDepth, boardGLSL, scrub, LV } from './castlegreen.js';
import { buildCastleLeaf, castleLawn } from './castleleaf.js';   // 近处的真叶子、草地（2026-12-25）
import { ABBEY, CASTLE, PHI_A, castleLocal, abbeyDist } from './layout.js';
import { clumpSort } from './clumpgeo.js';   // 三角面分成一小堆一小堆，画之前挑（clump.js，2026-12-28）

const tabOf = (g, sec = false, cell = 16, ch = 10) => { const m = g.attributes.aAM.array, s = sec && g.attributes.aAS.array; return clumpSort(g.attributes.position.array, g.index.array, { cell, ch, free: (i) => m[i * 4] > 14.5, sec: s ? (i) => s[i] : null }); };   // 料号 15 以上＝会转向镜头的叶子照片

// ---------- 天光表：把修道院分成一格一格（横 1.2 米、高 4.5 米），每格先算好「往上看得到多少天」----------
//   做法：远看那一份从上往下压成一张高度图（加上地面），每格往八个方向看过去，最高的东西挡到多高。只在开场算一次
//   存〔平均、往东、往上、往南〕四个数；材质那边照墙面朝向合起来用（abbeymat.js 的 abSkyVis）
function skyVolume(geo, ground) {
  const p = geo.attributes.position.array, am = geo.attributes.aAM.array, ix = geo.index.array, bb = geo.boundingBox, C = 1.2, LY = 4.5, y0 = 66, NY = 30, pad = 14;
  const x0 = bb.min.x - pad, z0 = bb.min.z - pad, NX = Math.ceil((bb.max.x - bb.min.x + 2 * pad) / C), NZ = Math.ceil((bb.max.z - bb.min.z + 2 * pad) / C), H = new Float32Array(NX * NZ);
  if (ground) {   // 地面每 5 格取一次，中间内插
    const S = 5, gx = Math.ceil(NX / S) + 2, gz = Math.ceil(NZ / S) + 2, g = new Float32Array(gx * gz);
    for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const [wx, wz] = toWorld(x0 + i * S * C, z0 + j * S * C); g[j * gx + i] = ground(wx, wz); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const u = (i + 0.5) / S, v = (j + 0.5) / S, a = u | 0, c = v | 0, s = u - a, t = v - c, k = c * gx + a; H[j * NX + i] = (g[k] * (1 - s) + g[k + 1] * s) * (1 - t) + (g[k + gx] * (1 - s) + g[k + gx + 1] * s) * t; }
  }
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3; if (am[ix[t] * 4] >= 15) continue;   // 树叶不算
    const ax = (p[a] - x0) / C - 0.5, az = (p[a + 2] - z0) / C - 0.5, bx = (p[b] - x0) / C - 0.5, bz = (p[b + 2] - z0) / C - 0.5, cx = (p[c] - x0) / C - 0.5, cz = (p[c + 2] - z0) / C - 0.5, D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(D) < 1e-6) continue;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(NZ - 1, Math.floor(Math.max(az, bz, cz)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / D, v = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / D; if (u < 0 || v < 0 || u + v > 1) continue;
      const y = p[a + 1] + (p[b + 1] - p[a + 1]) * u + (p[c + 1] - p[a + 1]) * v, k = j * NX + i; if (y > H[k]) H[k] = y;
    }
  }
  // 挡视线用的（clump.js 的 solid）：往里缩 2.4 米、两格并一格，都取最低的；大门的门洞是空的，不算
  const SN = NX >> 1, SM = NZ >> 1, SH = new Float32Array(SN * SM); for (let j = 0; j < SM; j++) for (let i = 0; i < SN; i++) { let m = 1e9; for (let b = -2; b < 4; b++) for (let a = -2; a < 4; a++) { const u = i * 2 + a, v = j * 2 + b; m = Math.min(m, u < 0 || v < 0 || u >= NX || v >= NZ ? 0 : H[v * NX + u]); } const x = x0 + (i + 0.5) * 2 * C, z = z0 + (j + 0.5) * 2 * C; SH[j * SN + i] = Math.abs(x) < 10 && z > 30 && z < 58 ? 0 : m; }
  const solid = { H: SH, nx: SN, nz: SM, x0, z0, c: 2 * C, T: H, tx: NX, tz: NZ, tc: C };
  const DIR = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]), ST = [1, 2, 3, 4.5, 7, 11, 18, 28], NC = NX * NZ, F = new Float32Array(NC * NY * 4), hs = new Float32Array(8), ds = ST.map((s) => s * C), bad = new Uint8Array(NC * NY);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const h0 = H[j * NX + i];
    for (const [dx, dz] of DIR) {
      let top = 0;
      for (let s = 0; s < 8; s++) { const a = Math.min(NX - 1, Math.max(0, Math.round(i + dx * ST[s]))), c = Math.min(NZ - 1, Math.max(0, Math.round(j + dz * ST[s]))); hs[s] = H[c * NX + a]; if (hs[s] > top) top = hs[s]; }
      for (let k = Math.max(0, Math.ceil((h0 - 1 - y0) / LY - 0.5)); k < NY; k++) {
        const y = y0 + (k + 0.5) * LY; let m = 0;
        if (top <= y) { const o = (k * NC + j * NX + i) * 4; F[o] += 0.125; F[o + 1] += dx / 4; F[o + 2] += 0.125; F[o + 3] += dz / 4; continue; }
        for (let s = 0; s < 8; s++) { const q = (hs[s] - y) / ds[s]; if (q > m) m = q; }
        const sn = m / Math.sqrt(1 + m * m), cs = 1 / Math.sqrt(1 + m * m), th = Math.atan(m), hz = 1 - (th / 2 + sn * cs / 2) / (Math.PI / 4), o = (k * NC + j * NX + i) * 4;
        F[o] += (1 - sn) / 8; F[o + 1] += dx * hz / 4; F[o + 2] += cs * cs / 8; F[o + 3] += dz * hz / 4;
      }
    }
    for (let k = 0; k < NY; k++) if (y0 + (k + 0.5) * LY < h0 - 1) bad[k * NC + j * NX + i] = 1;
  }
  // 房子里面的格子没有意义：拿外面隔壁格的数补上（四圈），不然墙面取样会沾到黑的
  for (let r = 0; r < 4; r++) {
    const add = [];
    for (let k = 0; k < NY; k++) for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
      const o = k * NC + j * NX + i; if (!bad[o]) continue; let n = 0, a = 0, b = 0, c = 0, d = 0;
      for (const q of [o - 1, o + 1, o - NX, o + NX]) if (!bad[q]) { n++; a += F[q * 4]; b += F[q * 4 + 1]; c += F[q * 4 + 2]; d += F[q * 4 + 3]; }
      if (n) add.push(o, a / n, b / n, c / n, d / n);
    }
    for (let q = 0; q < add.length; q += 5) { const o = add[q]; bad[o] = 0; for (let k = 0; k < 4; k++) F[o * 4 + k] = add[q + 1 + k]; }
  }
  const B = new Uint8Array(NC * NY * 4); for (let o = 0; o < NC * NY; o++) { B[o * 4] = F[o * 4] * 255; B[o * 4 + 1] = (F[o * 4 + 1] * 0.5 + 0.5) * 255; B[o * 4 + 2] = F[o * 4 + 2] * 255; B[o * 4 + 3] = (F[o * 4 + 3] * 0.5 + 0.5) * 255; }
  return { B, org: [x0, y0, z0], size: [NX * C, NY * LY, NZ * C], dim: [NX, NZ, NY], solid };
}

// ---------- 自己的太阳影子：太阳方向的正交镜头框住整座修道院，画一次深度；太阳方向变了才重画 ----------
//   全局影子（map.js 的 SHADOW）只盖镜头前面一块，从主街、湖上看过来城堡身上没有影子，所以自己留一张。画的只有远看那一整份（2 万多面；近看版搭完以后换成近看那 8 块，约 18 万面，见下面的 use）
function sunShadow(scene, mesh, SH) {
  const N = 2048, sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2), dir = new THREE.Vector3(), was = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), bb = mesh.geometry.boundingBox;
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tGA: GU.tGA }, vertexShader: `attribute vec2 aAU; attribute vec4 aAM; attribute vec2 aAV; varying vec2 vU; varying float vC; void main() { vU = aAU; vC = aAM.x; vec3 transformed = position; ${boardGLSL('view')} gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0); }`,
    fragmentShader: `uniform sampler2D tGA; varying vec2 vU; varying float vC; void main() { if (vC > 14.5 && texture2D(tGA, vU / ${ABBEY.K.toFixed(3)} * vec2(1.0, 0.5)).a < 0.45) discard; gl_FragColor = vec4(1.0); }` });   // 树叶照叶子的形状镂空
  const m = new THREE.Mesh(mesh.geometry, mat); m.matrixAutoUpdate = false; m.matrix.copy(mesh.matrixWorld); m.frustumCulled = false; sc.add(m);
  const dt = new THREE.DepthTexture(N, N, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
  const rt = new THREE.WebGLRenderTarget(N, N, { format: THREE.RedFormat, depthTexture: dt, generateMipmaps: false }); let ren = null, sun = null, draws = 0;
  mesh.onBeforeRender = (r) => { ren = r; };   // 借画面用的那个 renderer
  return {
    // 影子改用近看版来画（一个太阳方向只画一次）：窗洞真的凹进去，洞里才有拱形的影子；用远看版的平墙画的话，凹面会被平墙挡住
    use(list) { sc.remove(m); for (const g of list) { const q = new THREE.Mesh(g, mat); q.matrixAutoUpdate = false; q.matrix.copy(mesh.matrixWorld); q.frustumCulled = false; sc.add(q); } draws = 0; },
    update() {
      if (!ren) return; if (!sun) { sun = scene.children.find((o) => o.isDirectionalLight); if (!sun) return; }
      dir.copy(sun.position).sub(sun.target.position).normalize(); if (draws && dir.distanceToSquared(was) < 1e-7) return; was.copy(dir);
      bb.getCenter(c).applyMatrix4(mesh.matrixWorld); cam.up.copy(up); cam.position.copy(c).addScaledVector(dir, 400); cam.lookAt(c); cam.updateMatrixWorld(true);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 1e9, f = -1e9;
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); n = Math.min(n, -v.z); f = Math.max(f, -v.z); }
      const w = Math.max(x1 - x0, y1 - y0) + 4, mx = (x0 + x1) / 2, my = (y0 + y1) / 2; Object.assign(cam, { left: mx - w / 2, right: mx + w / 2, top: my + w / 2, bottom: my - w / 2, near: n - 4, far: f + 4 }); cam.updateProjectionMatrix();
      const t0 = ren.getRenderTarget(), ac = ren.autoClear, bg = ren.shadowMap.needsUpdate; ren.autoClear = true; ren.shadowMap.needsUpdate = false; ren.setRenderTarget(rt); ren.render(sc, cam); ren.setRenderTarget(t0); ren.autoClear = ac; ren.shadowMap.needsUpdate = bg;
      SH.uShM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      SH.uShT.value = dt; SH.uShK.value = 1 / w; SH.uShB.value = 0.22 / (f - n + 8); SH.uShOn.value = 1; draws++;
    },
    probe: () => ({ draws, on: SH.uShOn.value, texel: 1 / SH.uShK.value / N, dir: was.toArray().map((q) => +q.toFixed(3)) }),
  };
}

// 提早编译（2026-12-24）：修道院的着色器最大（一支要编好几秒）。一开始就用假的数值、假的三角面先送去编，等真的建好时直接用同一支
//   🔴 K、center、northAxis、top 要跟下面真的那次一样（着色器文字里有这些数字）
export function earlyAbbey({ TK }) {
  const { K, Y } = ABBEY, ax = Math.cos(PHI_A), az = Math.sin(PHI_A), AM = buildAbbeyMat({ TK, K, center: [CASTLE.x, CASTLE.z], northAxis: [-ax, -az], top: Y + K * 33.5, dry: true }), G = new THREE.Group();
  for (const kind of ['far']) { /* 近看那份现在是同一支 */ const g = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['aAU', 2], ['aAM', 4], ['aAV', 2], ['aRO', 4], ...(kind === 'far' ? [['aAS', 1]] : [])]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k)); const m = new THREE.Mesh(g, AM.make(kind)); m.receiveShadow = true; G.add(m); }
  return G;
}
// 只算形状（2026-12-25 加快开启）：远看一整份、天光表、山上四块树、近看八块。没有材质、不碰场景，所以可以在另外一条线先算好（geow.js）
//   groundY / landY＝地面多高；slope(x, z)＝那里多陡。🔴 问地面的先后次序不能改：另外那条线没有地形，是照次序一个一个拿存好的答案（tools/bake.mjs 存的「w.abbey」）
export const abbeyFit = () => { const { K, Y, e0, z0 } = ABBEY; return { K, T: [-K * e0, Y, z0] }; };
const slopeOf = (groundY) => (px, pz) => Math.hypot(groundY(px + 1.5, pz) - groundY(px - 1.5, pz), groundY(px, pz + 1.5) - groundY(px, pz - 1.5)) / 3;
//   far＝远看一整份＋天光表＋树，near＝近看八块：两份互不相干，分给两条线做
export const abbeyGeo = (o) => ({ ...abbeyFar(o), sec: abbeyNear(o.half) });
//   lv＝搭的时候顺便收的叶子、草地的点（castleleaf.js 要用）：远看那份、近看那份各一堆，先远后近
const lvNew = (half) => { LV.on = !half; LV.d = []; LV.tri = []; }, lvOut = () => { const r = { d: Float32Array.from(LV.d), tri: Float64Array.from(LV.tri) }; LV.d = []; LV.tri = []; return r; }, join2 = (T, a, b) => { const o = new T(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
export function abbeyNear(half = false) { lvNew(half); const { K } = ABBEY, { T } = abbeyFit(), sec = [...PARTS, base].map((f) => { const k = makeKit(0); f(k); const g = k.geometry(K, T); return { g, wins: k.wins, tris: k.tris(), tab: tabOf(g) }; }); sec[0].lv = lvOut(); return sec; }
export function abbeyFar({ groundY, landY = groundY, slope = slopeOf(groundY), half = false }) {
  lvNew(half);
  const { K, Y, e0, z0 } = ABBEY, { T } = abbeyFit(), FN = [...PARTS, base], woods = [];
  const kf = makeKit(1); FN.forEach((f, i) => { kf.mark(i); f(kf); }); const far = kf.geometry(K, T), farTris = kf.tris(), tS = performance.now(), sky = skyVolume(far, groundY), skyMs = Math.round(performance.now() - tS);
  // ---------- 山上的树和灌木（位置是烤山时挑好的）：分四块，看不到的那块不画；离城堡 95 米内的几十棵是真叶子版，其余是远看版 ----------
  if (groundY) for (const q of [0, 1, 2, 3]) {
    const k = makeKit(1); let n = 0; k.WOODS = true;
    for (let i = 0; i < STONES.tree.length; i += 6) {
      const x = MT.x0 + STONES.tree[i] / 10, z = MT.z0 + STONES.tree[i + 1] / 10, side = (x > CASTLE.x ? 1 : 0) + (z < -905 ? 2 : 0); if (side !== q) continue;
      const kind = ['bush', 'pine', 'oak'][STONES.tree[i + 4]], s = STONES.tree[i + 2] / 255; k.FAR = abbeyDist(x, z) > 95; treeAt(k, x, z, landY(x, z) - 0.9, kind === 'bush' ? 1.1 + 1.5 * s : kind === 'pine' ? 1.7 + 2.3 * s : 1.7 + 1.5 * s, (STONES.tree[i + 3] / 255) * 0.55, STONES.tree[i + 5] + i, kind); n++;
      for (let j = 0, m2 = kind === 'bush' ? 6 : 4; j < m2; j++) {   // 旁边再长几丛矮的，树冠互相挤着；太陡的石壁不长
        const h = (e) => { const v = Math.sin((i + j * 0.37) * 12.9898 + e * 78.233) * 43758.5453; return v - Math.floor(v); }, a = h(1) * 6.2832, d = 1.6 + 5.5 * h(2), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (abbeyDist(px, pz) < 27) continue; const sl = slope(px, pz); if (sl > 1.25) continue; const y = landY(px, pz);
        const [f, sd] = castleLocal(px, pz), r = 0.55 + 1.15 * h(3) ** 1.6; scrub(k, [(-sd) / K + e0, (y - (0.15 + 0.45 * Math.min(1, sl)) * r - Y) / K, (f - z0) / K], r / K, 0.1 + 0.55 * h(4), i + j * 31);
      }
    }
    if (n) { const g = k.geometry(K, T); woods.push({ g, n, tris: k.tris(), tab: tabOf(g, false, 32, 0) }); }
  }
  return { far, farTab: tabOf(far, true, 26, 20), farTris, sky, skyMs, woods, lv: lvOut() };
}
// 另外那条线用：先把「城里原来的树、门前多高、塔脚的地」换成存好的，做完换回来
export function abbeyWith(q, foot, fn) { const n0 = AVOID.length, y0 = GATE.y, h0 = FOOT.h; AVOID.push(...q.avoid); GATE.y = q.gateY; FOOT.h = foot; try { return fn(); } finally { AVOID.length = n0; GATE.y = y0; FOOT.h = h0; } }
function recGeo(o, groundY, landY, half) {   // 存档的时候：照样算一次，顺便把问过的地面高照次序录下来
  const G = tapeRec(groundY), L = tapeRec(landY), S = tapeRec(slopeOf(groundY)), h0 = FOOT.h, F = tapeRec(h0), F2 = tapeRec(h0), avoid = AVOID.map((a) => [...a]);
  try { FOOT.h = F; const r = abbeyFar({ groundY: G, landY: L, slope: S, half }); FOOT.h = F2; r.sec = abbeyNear(half); return r; } finally { FOOT.h = h0; Object.assign(o, { gateY: GATE.y, avoid, ground: G.tape(), land: L.tape(), slope: S.tape(), foot: F.tape(), foot2: F2.tape() }); }
}
export function buildAbbey({ geo = null, tape = null, scene, TK, uLitC, U: shared, NIGHT, LAMP_WARM, groundY, landY = groundY, hz, gateY, cityTrees = [], half = false, clump = null, pass = null }) {   // landY＝画出来的山真的多高（三角面），种树用
  for (const t of cityTrees) { if (t.gone || Math.hypot(t.x - CASTLE.x, t.z - CASTLE.z) > 170) continue; const [f, s] = castleLocal(t.x, t.z); AVOID.push([-s, f, t.s]); }   // 城里原来的树：城堡脚下的树别种进它里面
  if (gateY) GATE.y = gateY;   // 门前平台多高（terrace.js 算出来的）
  const { K, Y, e0, z0 } = ABBEY, ax = Math.cos(PHI_A), az = Math.sin(PHI_A), G = new THREE.Group(), T = [-K * e0, Y, z0];
  G.position.set(CASTLE.x, 0, CASTLE.z); G.rotation.y = Math.atan2(ax, az); G.updateMatrixWorld(true); scene.add(G);   // 自己的 +z＝往主街（南）、+x＝东
  const AM = buildAbbeyMat({ TK, K, center: [CASTLE.x, CASTLE.z], northAxis: [-ax, -az], top: Y + K * 33.5, uLitC, shared, hz }), FN = [...PARTS, base], sec = [], GE = geo || (tape ? recGeo(tape, groundY, landY, half) : abbeyGeo({ groundY, landY, half })), LN = GE.sec[0].lv; LV.d = join2(Float32Array, GE.lv.d, LN.d); LV.tri = join2(Float64Array, GE.lv.tri, LN.tri);
  const farMat = AM.make('far'), far = new THREE.Mesh(GE.far, farMat); far.name = 'abbey-far'; far.castShadow = far.receiveShadow = true; far.customDepthMaterial = greenDepth(K); G.add(far); far.updateMatrixWorld(true);
  const SKY = GE.sky, skyMs = GE.skyMs, tex = new THREE.Data3DTexture(SKY.B, ...SKY.dim); tex.format = THREE.RGBAFormat; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; tex.onUpdate = () => { tex.image.data = null; tex.onUpdate = null; }; AM.SH.uAoT.value = tex; AM.SH.uAoO.value.set(...SKY.org); AM.SH.uAoS.value.set(...SKY.size); const SUNSH = sunShadow(scene, far, AM.SH);
  const SOLID = clump && SKY.solid ? clump.solid(SKY.solid) : null;   // 修道院自己挡自己
  const woods = GE.woods.map(({ g, n, tris, tab }) => { const m = new THREE.Mesh(g, AM.make('near')); m.receiveShadow = true; G.add(m); if (clump) clump.add(m, tab, { moved: true, solid: SOLID }); return [n, tris]; });   // 山上的树：四块
  const wins = [];
  FN.forEach((f, i) => {
    const q = GE.sec[i], g = q.g, mat = AM.make('near', i), m = new THREE.Mesh(g, mat); m.name = 'abbey-' + f.name; m.receiveShadow = true; m.visible = false; G.add(m); if (clump) clump.add(m, q.tab, { moved: true, solid: SOLID, back: 40 });   // 40 米内连背对镜头的也画：门上的铁条、梁这些小东西有的面朝反了，走近看得出少一条边
    if (pass) pass.swap('m', m);   // 倒影一律用远看版
    const c = g.boundingSphere.center.clone().applyMatrix4(G.matrixWorld), bx = g.boundingBox.clone(); sec.push({ name: f.name, m, mat, c, bx, k: 0, want: 0, tris: q.tris });
    for (const [p, s, a] of q.wins) { const [wx, wz] = toWorld(p[0] * K + T[0], p[2] * K + T[2]); wins.push([wx, p[1] * K + Y, wz, Math.min(2.4, 0.7 + 0.42 * s * K), '#FFC27A']); void a; }
  });
  SUNSH.use(sec.map((q) => q.m.geometry));
  if (clump) {   // 远看那一整份：已经换成精细版的那几块不送；倒影里八块都用它画
    clump.add(far, GE.farTab, { moved: true, solid: SOLID, sec: (i, w) => w !== 'c' || sec[i].k < 1 }); const uS = farMat.userData.uSec, ONE = new Float32Array(8).fill(1), a = far.onBeforeRender, b = far.onAfterRender; let was = null;
    far.onBeforeRender = function (r, s, cam, ...q) { if (cam === clump.mir) { was = uS.value; uS.value = ONE; } a.call(this, r, s, cam, ...q); }; far.onAfterRender = function (...q) { if (was) { uS.value = was; was = null; } b.apply(this, q); };
    far.userData.wrapLow = (o) => { const p = o.onBeforeRender, n = o.onAfterRender; let w = null; o.onBeforeRender = function (r, s, cam, ...q) { if (cam === clump.mir) { w = uS.value; uS.value = ONE; } p.call(this, r, s, cam, ...q); }; o.onAfterRender = function (...q) { if (w) { uS.value = w; w = null; } n.apply(this, q); }; };   // 很远版在倒影里也八块都画
  }
  const LEAFY = half ? null : buildCastleLeaf({ G, mat: AM.make('near'), K, T }), LAWN = { mesh: sec[sec.length - 1].m, geo: castleLawn(G, K, T), free: true };   // 走到旁边才看得到的真叶子；草地交给 hill.js 长草
  // ---------- 旗子：大门两座塔各挂一面长旗，塔顶、圆堡上插三角旗；会飘（跟街上灯柱的旗同一个样子：深蓝底金边、金色尖塔）----------
  const UT = { value: 0 }, flags = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const c = cv.getContext('2d'), gold = '#D9A93F'; c.scale(2, 2);
    c.fillStyle = '#16264F'; c.fillRect(0, 0, 512, 512); c.fillStyle = gold;
    c.fillRect(0, 0, 256, 14); c.fillRect(8, 0, 9, 512); c.fillRect(239, 0, 9, 512); c.fillRect(8, 470, 240, 9);
    const sp = (x, y, w, h) => { c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w, y - h * 0.4); c.lineTo(x, y - h); c.lineTo(x + w, y - h * 0.4); c.lineTo(x + w, y); c.fill(); };
    c.save(); c.scale(1, 0.32); c.lineWidth = 9; c.strokeStyle = gold; c.beginPath(); c.arc(128, 560, 88, 0, 7); c.stroke(); sp(128, 610, 15, 120); sp(90, 610, 12, 82); sp(166, 610, 12, 82); for (let k = 0; k < 3; k++) { c.beginPath(); for (let x = 62; x <= 194; x += 6) c.lineTo(x, 690 + k * 40 + 9 * Math.sin(x * 0.12 + k)); c.stroke(); } c.restore();
    c.fillStyle = '#8E1F2B'; c.fillRect(256, 0, 256, 256); c.fillStyle = gold; c.fillRect(256, 244, 256, 24); c.fillStyle = '#16264F'; c.fillRect(256, 268, 256, 244); c.fillStyle = gold; c.fillRect(256, 0, 256, 9); c.fillRect(256, 503, 256, 9);
    c.save(); c.translate(300, 256); c.scale(0.16, 1); c.fillStyle = '#16264F'; c.beginPath(); c.arc(0, 0, 165, 0, 7); c.fill(); c.lineWidth = 15; c.strokeStyle = gold; c.beginPath(); c.arc(0, 0, 150, 0, 7); c.stroke(); c.fillStyle = gold; sp(0, 70, 24, 175); sp(-62, 70, 18, 118); sp(62, 70, 18, 118); c.lineWidth = 9; for (let k = 0; k < 2; k++) { c.beginPath(); for (let x = -92; x <= 92; x += 6) c.lineTo(x * (1 - k * 0.25), 96 + k * 22 + 6 * Math.sin(x * 0.12 + k)); c.stroke(); } c.restore();   // 靠旗杆那头的城徽
    c.fillStyle = 'rgba(0,0,0,0.05)'; for (let y = 0; y < 512; y += 2) c.fillRect(0, y, 512, 0.5); for (let x = 0; x < 512; x += 2) c.fillRect(x, 0, 0.5, 512);   // 布纹
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const p = [], n = [], uv = [], ix = [], grid = (nu, nv, at, uvAt, nr) => { const i0 = p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...at(i / nu, j / nv)); n.push(...nr); uv.push(...uvAt(i / nu, j / nv)); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i0 + j * (nu + 1) + i; ix.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); } };
    for (const s of [1, -1]) grid(4, 12, (u, v) => [s * 8.4 + (u - 0.5) * 2.2, 97.2 - v * 8.6 + (v > 0.99 ? Math.abs(u - 0.5) * -1.6 + 0.8 : 0), 53 + 4.42 + 0.1 * Math.sin(v * 5 + s)], (u, v) => [u * 0.5, 1 - v], [0, 0, 1]);
    for (const [x, f, y] of FLAGS) { grid(22, 4, (u, v) => [x + 0.05 + u * 3.4, y + 3.3 - 0.55 * v * 2 * (1 - 0.8 * u) - 0.5 * u, f], (u, v) => [0.5 + u * 0.48, 1 - v], [0, 0, 1]); { const i0 = p.length / 3, B = [[0, 0.3], [0.045, 0.27], [0.1, 0.2], [0.12, 0.1], [0.1, 0], [0.045, -0.06], [0.045, -0.12]]; B.forEach(([r, h], j) => { const q = B[Math.min(j + 1, 6)], o = B[Math.max(j - 1, 0)], ny = q[0] - o[0], nr = o[1] - q[1], l = Math.hypot(ny, nr) || 1; for (let i = 0; i <= 10; i++) { const a = (i / 10) * 6.2832; p.push(x + Math.cos(a) * r, y + 3.52 + h, f + Math.sin(a) * r); n.push((Math.cos(a) * nr) / l, ny / l, (Math.sin(a) * nr) / l); uv.push(0.985, 0.496); } }); for (let j = 0; j < 6; j++) for (let i = 0; i < 10; i++) { const a = i0 + j * 11 + i; ix.push(a, a + 1, a + 11, a + 1, a + 12, a + 11); } } }   // 旗杆顶的金球；旗杆本身在 abbeybase.js 的 flagPoles
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#FFB868', emissiveIntensity: 0, roughness: 0.9, side: THREE.DoubleSide });   // 夜里城墙的灯也照到旗子
    mat.onBeforeCompile = (sh) => { sh.uniforms.uT = UT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  { float f = clamp((uv.x - 0.5) * 2.0, 0.0, 1.0); if (uv.x > 0.501 && uv.x < 0.984) { float A = uT * 4.6 - f * 7.5 + position.x, B = uT * 7.3 - f * 12.0; objectNormal = normalize(vec3(-(sin(A) * 0.3 + sin(B) * 0.1 - (2.25 * cos(A) + 1.2 * cos(B)) * f) / 3.4, 0.0, 1.0)); } else if (uv.x < 0.5) objectNormal = normalize(vec3(-0.5 * cos(position.x * 7.0 + sin(position.y * 0.6)), 0.12, 1.0)); }`).replace('#include <begin_vertex>', `#include <begin_vertex>
  { float f = clamp((uv.x - 0.5) * 2.0, 0.0, 1.0); if (uv.x > 0.984) f = 0.0; if (uv.x > 0.501) transformed.z += (sin(uT * 4.6 - f * 7.5 + position.x) * 0.3 + sin(uT * 7.3 - f * 12.0) * 0.1) * f; else transformed.z += (0.5 + 0.5 * sin(uT * 1.25 + position.x + uv.y * 2.5)) * 0.22 * (1.0 - uv.y); }`); };
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; G.add(m); return m;
  })();
  // 夜里的灯：门洞、门楼两边、大台阶一路
  const lamp = (x, f, y, r, how) => { const [wx, wz] = toWorld(x, f), [a, s] = lampPose(x, f, how), [qx, qz] = toWorld(x + Math.cos(a), f + Math.sin(a)); NIGHT.halos.push([wx, y, wz, r, LAMP_WARM, { k: 'abbey', s: s * K, yaw: Math.atan2(qz - wz, qx - wx) }]); };
  if (NIGHT) for (const [x, f, y, r, how] of abbeyLamps()) lamp(x, f, y, r, how);   // 灯笼本身在 abbeybase.js 的 lamps()

  // ---------- 走近换精细版：每块自己淡入淡出（点阵互补，见 props.js 的 fadeGLSL）----------
  const NEAR = [200, 260, 170, 300, 240, 170, 240, 95], FADE = 0.9, v = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0), inv = G.matrixWorld.clone().invert();
  let force = null, t0 = 0;
  function update(cam, now, wind = now) {   // wind＝世界的钟（拍照定格时停住）；now＝真的时间，换精细版的淡入淡出用
    SUNSH.update(); UT.value = GU.uGT.value = wind % 1000; flags.material.emissiveIntensity = 0.75 * AM.U.uCFlood.value; const dt = Math.min(0.1, Math.max(0, now - t0)); t0 = now; const jump = cam.position.distanceTo(last) > 45; last.copy(cam.position); v.copy(cam.position).applyMatrix4(inv);
    sec.forEach((s, i) => {
      const d = s.bx.distanceToPoint(v), D = NEAR[i]; s.want = force !== null ? force : d < (s.want ? D * 1.12 : D) ? 1 : 0;
      s.k = jump || force !== null ? s.want : Math.min(1, Math.max(0, s.k + (s.want ? dt : -dt) / FADE));
      s.mat.userData.uFd.value = s.k; farMat.userData.uSec.value[i] = s.k <= 0 ? 1 : 2 + s.k; s.m.visible = s.k > 0;
    });
    if (LEAFY) LEAFY.update(v, jump);
  }
  const spireTop = Y + K * 78.4;
  return {
    solid: SOLID, green: (renderer, FL, half, geo) => bakeCastleGreen(renderer, FL, { half, geo }),   // 开场拍叶球、尖树的照片（要等 dress.js 把叶子大合图拍好）
    G, wins, U: AM.U, ready: AM.ready, textures: AM.textures(), update, spireTop, far, sec, lawn: LAWN, leafUpdate: (v, jump) => LEAFY && LEAFY.update(v, jump),
    probe: () => ({ green: greenInfo, leaf: LEAFY && LEAFY.info, lawn: LAWN.geo.attributes.position.count / 3, sky: [skyMs, ...SKY.dim], sun: SUNSH.probe(), farTris: GE.farTris, nearTris: sec.map((s) => [s.name, s.tris]), near: sec.map((s) => +s.k.toFixed(2)), wins: wins.length, woods, flags: flags.geometry.index.count / 3, ok: [farMat, ...sec.map((s) => s.mat)].map((m) => !!m.userData.ok), spireTop, tex: AM.textures().map((t) => !!(t.image && t.image.width)) }),
    force: (x) => { force = x; },   // 检查用：全部精细（1）/ 全部远看（0）/ 照距离（null）
  };
}
