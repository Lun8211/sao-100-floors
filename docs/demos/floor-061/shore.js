// 第 61 层：岸（2026-12-24 第十三批）
//   以前北岸的崖面是一大片光滑的弧面，只贴着裂纹图，像皱纸包着圆球；崖脚和水面之间是一条黑硬边。现在：
//   ① 崖面上叠一根根岩柱：花岗岩被横的、竖的裂缝切成大小不一的方块，有的整束凸出来、有的凹进去露出原来的崖面。真的几何，轮廓是一级一级的
//   ② 崖脚一圈碎石：磨圆了的多面石头，大的少、小的多，下半截泡在水里
//   摆哪里：keep10/shore_bake.py 照地面网格先算好（data/stones.bin）；这里只把形状摆上去（约 40 毫秒）。材质用地形那一份（aRock＝3 岩块、2 石头），不用多编着色器
//   省显卡：岸线切成一段段，镜头在崖的背后（山那边、城里）时整段一定看不到 → 不画
import * as THREE from 'three';
import { STONES } from './stonebin.js';   // STONES.slab＝崖面岩块、STONES.scree＝崖脚碎石

const h1 = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const h3 = (i, j, k, s) => h1(i * 73 + k * 19 + s * 7, j * 151 + k * 31), vn3 = (x, y, z, s) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (a, b, t) => a + (b - a) * t; return m(m(m(h3(i, j, k, s), h3(i + 1, j, k, s), u), m(h3(i, j + 1, k, s), h3(i + 1, j + 1, k, s), u), v), m(m(h3(i, j, k + 1, s), h3(i + 1, j, k + 1, s), u), m(h3(i, j + 1, k + 1, s), h3(i + 1, j + 1, k + 1, s), u), v), w); };

// 一堆平面围出来的多面体：回 [[法线, 一圈点], …]
function hull(P) {
  const F = [];
  for (let i = 0; i < P.length; i++) {
    const [nx, ny, nz, d] = P[i], u = Math.abs(ny) < 0.8 ? [nz, 0, -nx] : [0, nz, -ny], ul = Math.hypot(...u), a = u.map((v) => v / ul), b = [ny * a[2] - nz * a[1], nz * a[0] - nx * a[2], nx * a[1] - ny * a[0]];
    let poly = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([s, t]) => [nx * d + a[0] * s + b[0] * t, ny * d + a[1] * s + b[1] * t, nz * d + a[2] * s + b[2] * t]);
    for (let j = 0; j < P.length && poly.length; j++) {
      if (j === i) continue; const q = P[j], D = (p) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] - q[3], out = [];
      for (let k = 0; k < poly.length; k++) { const p = poly[k], r = poly[(k + 1) % poly.length], x = D(p), y = D(r); if (x <= 0) out.push(p); if ((x < 0 && y > 0) || (x > 0 && y < 0)) { const t = x / (x - y); out.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, p[2] + (r[2] - p[2]) * t]); } }
      poly = out;
    }
    if (poly.length > 2) F.push([[nx, ny, nz], poly]);
  }
  return F;
}
// 一块崖上的岩石（长宽高各 ±1）：六个面都有点歪，朝外的棱和角崩掉；背面埋在山里不画
function blockShape(k) {
  const R = (i) => h1(k * 3 + 11, i), P = [], add = (x, y, z, d) => { const l = Math.hypot(x, y, z); P.push([x / l, y / l, z / l, d / l]); };
  const t = (i, a) => (R(i) - 0.5) * 2 * a;
  add(1, t(1, 0.1), t(2, 0.16), 0.97 + 0.05 * R(3)); add(-1, t(4, 0.1), t(5, 0.16), 0.97 + 0.05 * R(6)); add(t(7, 0.12), 1, 0.04 + 0.3 * R(8), 1.0); add(t(9, 0.1), -1, t(10, 0.12), 1.0); add(t(11, 0.2), t(12, 0.16), 1, 0.95); add(0, 0, -1, 1.0);
  for (const [i, x, y, o] of [[20, 1, 0, 0], [24, -1, 0, 0], [28, 0, 1, 0.06], [32, 0, -1, 0.1]]) if (R(i) < 0.82) add(x * (0.6 + 0.8 * R(i + 1)), y * (0.6 + 0.8 * R(i + 1)), 0.6 + 0.8 * R(i + 2), (1.0 + 0.62 * R(i + 3) + o) * 1.12);   // 崩掉的棱
  for (const [i, x, y] of [[40, 1, 1], [44, -1, 1], [48, 1, -1], [52, -1, -1]]) add(x, y * (0.5 + 0.9 * R(i)), 0.5 + 0.9 * R(i + 1), 1.32 + 0.75 * R(i + 2));   // 崩掉的角
  return hull(P).filter(([n]) => n[2] > -0.45);
}
// 一颗海边的石头：球切掉十来刀，棱磨圆，表面有点坑。回 { p, n, i }（半径 1）
const ICO = [0, 1, 2].map((det) => { const g = new THREE.IcosahedronGeometry(1, det).attributes.position, m = new Map(), P = [], I = []; for (let i = 0; i < g.count; i++) { const v = [g.getX(i), g.getY(i), g.getZ(i)], k = v.map((e) => Math.round(e * 1e3)).join(); let j = m.get(k); if (j === undefined) { m.set(k, (j = P.length / 3)); P.push(...v); } I.push(j); } return { P, I }; });
const BC = new Map();
export function boulder(seed, det) {
  const key = seed * 4 + det; if (BC.has(key)) return BC.get(key);
  const R = (i) => h1(seed * 5 + 77, i), { P, I } = ICO[det], p = new Float32Array(P), cuts = Array.from({ length: 12 }, (_, k) => { const a = R(k * 3) * 6.283, e = -0.7 + 1.65 * R(k * 3 + 1), q = Math.sqrt(Math.max(0.03, 1 - e * e)); return [Math.cos(a) * q, e, Math.sin(a) * q, 0.56 + 0.32 * R(k * 3 + 2)]; });
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; let r = 1; for (const [a, b, c, d] of cuts) { const q = x * a + y * b + z * c; if (q > 0.05) { const t = d / q; if (t < r) r = t + (r - t) * 0.12; } } r *= 1 + 0.22 * (vn3(x * 1.7 + 9, y * 1.7, z * 1.7, seed) - 0.5) + 0.1 * (vn3(x * 4.3, y * 4.3 + 5, z * 4.3, seed) - 0.5); p[i] = x * r; p[i + 1] = y * r; p[i + 2] = z * r; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(I); g.computeVertexNormals(); const o = { p, n: g.attributes.normal.array, i: I }; BC.set(key, o); return o;
}
export function addBoulder(g, M, seed, r) {   // g＝{ p, n, i }：把一颗石头加进去（大的细一点）
  const B = boulder(seed % 24, r > 1.15 ? 2 : r > 0.45 ? 1 : 0), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), b = g.p.length / 3;
  for (let k = 0; k < B.p.length; k += 3) { v.set(B.p[k], B.p[k + 1], B.p[k + 2]).applyMatrix4(M); g.p.push(v.x, v.y, v.z); v.set(B.n[k], B.n[k + 1], B.n[k + 2]).applyMatrix3(N).normalize(); g.n.push(v.x, v.y, v.z); }
  for (const k of B.i) g.i.push(b + k); return B.i.length / 3;
}

// 只算形状（另外一条线可以先算好，见 geow.js）→ { L: [[第几段, 形状, 朝哪边 x, z], …], tris }
export function shoreGeo() {
  const SEG = 62, ch = new Map(), SH = Array.from({ length: 32 }, (_, k) => blockShape(k)); let tris = 0;
  const seg = (s) => { const k = Math.floor(s / SEG); let c = ch.get(k); if (!c) ch.set(k, (c = { p: [], n: [], i: [], r: [], ox: 0, oz: 0 })); return c; };
  const q = new THREE.Quaternion(), e = new THREE.Euler(), M = new THREE.Matrix4(), NM = new THREE.Matrix3(), v = new THREE.Vector3(), nn = new THREE.Vector3(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const each = (L, cb) => { for (let i = 0; i < L.length; i += 10) { pos.set(L[i] / 40 - 700, L[i + 1] / 400 - 10, L[i + 2] / 40 - 1300); sc.set(L[i + 5] / 4000, L[i + 6] / 4000, L[i + 7] / 4000); cb(L[i + 3] / 10000, L[i + 4] / 10000 - 1, L[i + 8], L[i + 9] / 20, i / 10); } };
  each(STONES.slab, (yaw, lean, sh, s) => {
    M.compose(pos, q.setFromEuler(e.set(-lean, yaw, 0, 'YXZ')), sc); NM.getNormalMatrix(M); const g = seg(s); g.ox += Math.sin(yaw); g.oz += Math.cos(yaw);
    for (const [fn, poly] of SH[sh & 31]) { const b = g.p.length / 3; nn.set(...fn).applyMatrix3(NM).normalize(); for (const c of poly) { v.set(...c).applyMatrix4(M); g.p.push(v.x, v.y, v.z); g.n.push(nn.x, nn.y, nn.z); g.r.push(3); } for (let j = 2; j < poly.length; j++) { g.i.push(b, b + j - 1, b + j); tris++; } }
  });
  each(STONES.scree, (yaw, lean, sh, s, i) => { M.compose(pos, q.setFromEuler(e.set(0.3 * (h1(i, 3) - 0.5), yaw, 0.3 * (h1(i, 4) - 0.5), 'YXZ')), sc); const g = seg(s), a = g.p.length; tris += addBoulder(g, M, sh, sc.x); for (let k = (g.p.length - a) / 3; k > 0; k--) g.r.push(2); });
  const out = []; for (const [k, g] of ch) {
    const B = new THREE.BufferGeometry(), c = g.p.length / 3; B.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); B.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); B.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c * 3).fill(0.27), 3)); B.setAttribute('aPave', new THREE.BufferAttribute(new Float32Array(c), 1)); B.setAttribute('aRock', new THREE.Float32BufferAttribute(g.r, 1)); B.setIndex(g.i); B.computeBoundingSphere();
    out.push([k, B, g.ox, g.oz]);
  }
  return { L: out, tris };
}
export function buildShoreRocks({ scene, mat, shadow = true, geo = null }) {
  const t0 = performance.now(), { L, tris } = geo || shoreGeo(), meshes = [], list = [];
  for (const [k, B, ox, oz] of L) {
    const m = new THREE.Mesh(B, mat), S = B.boundingSphere; m.name = 'shore-rock-' + k; m.receiveShadow = true; m.castShadow = shadow; m.renderOrder = -20; meshes.push(m);
    const l = Math.hypot(ox, oz) || 1, D = new THREE.LOD(); D.name = 'shore-rock'; D.add(m); const o = { m, c: S.center, r: S.radius, nx: (ox / l) * 0.8, ny: 0.6, nz: (oz / l) * 0.8, any: l > 0.5 };
    // 镜头在崖面背后：这一段一定被山挡住，不画（不会有「突然跳出来」，因为它一直是看不到的）
    D.update = (cam) => { const e = cam.matrixWorld.elements, x = e[12] - o.c.x, y = e[13] - o.c.y, z = e[14] - o.c.z; m.visible = x * x + y * y + z * z < 1000 * 1000 && (!o.any || x * o.nx + y * o.ny + z * o.nz > -0.55 * o.r); };
    list.push(o); scene.add(D);
  }
  const ms = Math.round(performance.now() - t0); return { meshes, probe: () => ({ tris, groups: meshes.length, on: list.filter((o) => o.m.visible).length, ms }) };
}
