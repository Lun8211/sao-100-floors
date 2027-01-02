// 第 61 层：崩落的大石头和嵌在山坡上的岩块（2026-12-24）——真的几何，不是画的
//   每颗＝十几个平面切出来的多面体（花岗岩崩下来就是这样有棱有角），约 40 个三角面；石头的纹路、裂缝、潮线、地衣用地形同一个材质（aRock＝2，见 mtmat.js），所以不用多编一支着色器
//   放哪里：照山形算的（悬崖下的水边、岩壁脚下的缓坡、山坡上突出来的岩块；都在城外）
import { clumpSort } from './clumpgeo.js';
import * as THREE from 'three';
import { MT } from './mountain.js';
import { STONES } from './stonebin.js';   // STONES.fall＝一颗五个数字：x、z、大小、哪种、乱数
import { addBoulder } from './shore.js';

const h1 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// 一颗：先有一个大方块，被一个个平面切掉角。回 [[法线, 一圈点], …]（座标以半径为 1）
function rock(seed, slab) {
  const R = (k) => h1(seed, k), P = [];
  const fr = R(1) * 6.283, cf = Math.cos(fr), sf = Math.sin(fr), add = (x, y, z, d) => { const l = Math.hypot(x, y, z); P.push([(x * cf - z * sf) / l, y / l, (x * sf + z * cf) / l, d]); };
  add(1, 0.12 * (R(2) - 0.5), 0, 0.72 + 0.4 * R(3)); add(-1, 0.3 * (R(4) - 0.5), 0.1, 0.72 + 0.4 * R(5)); add(0.1, 0.3 * (R(6) - 0.5), 1, 0.6 + 0.35 * R(7)); add(0, 0.2 * (R(8) - 0.5), -1, 0.6 + 0.35 * R(9));   // 三组节理：大致互相垂直
  add(0.35 * (R(10) - 0.5), 1, 0.35 * (R(11) - 0.5), (slab ? 0.42 : 0.55) + 0.25 * R(12)); add(0, -1, 0, 0.8);
  for (let k = 0; k < 13; k++) { const a = R(20 + k) * 6.283, e = -0.3 + 1.2 * R(40 + k), q = Math.sqrt(Math.max(0.02, 1 - e * e * 0.9)); add(Math.cos(a) * q, e, Math.sin(a) * q, 0.62 + 0.36 * R(60 + k)); }   // 崩掉的角
  const F = [];
  for (let i = 0; i < P.length; i++) {
    const [nx, ny, nz, d] = P[i], u = Math.abs(ny) < 0.8 ? [nz, 0, -nx] : [0, nz, -ny], ul = Math.hypot(...u), a = u.map((v) => v / ul), b = [ny * a[2] - nz * a[1], nz * a[0] - nx * a[2], nx * a[1] - ny * a[0]];
    let poly = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([s, t]) => [nx * d + a[0] * s + b[0] * t, ny * d + a[1] * s + b[1] * t, nz * d + a[2] * s + b[2] * t]);
    for (let j = 0; j < P.length && poly.length; j++) {
      if (j === i) continue; const q = P[j], D = (p) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] - q[3], out = [];
      for (let k = 0; k < poly.length; k++) { const p = poly[k], r = poly[(k + 1) % poly.length], x = D(p), y = D(r); if (x <= 0) out.push(p); if ((x < 0 && y > 0) || (x > 0 && y < 0)) { const t = x / (x - y); out.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, p[2] + (r[2] - p[2]) * t]); } }
      poly = out;
    }
    if (poly.length > 2) F.push([[nx, ny, nz], poly]);
  }
  return F;
}

// 只算形状（另外一条线可以先算好，见 geow.js）→ { L: [[名字, 形状, 摆在哪], …], n, tris }。🔴 landY＝那里的地多高，问的先后次序不能改（那边是照次序拿存好的答案）
export function cragGeo(landY) {
  const L = STONES.fall, shapes = [[], []], G = new Map(); let tris = 0, n = 0;
  for (let k = 0; k < 28; k++) for (const s of [0, 1]) shapes[s].push(rock(k * 7 + s * 1000 + 3, s === 1));
  for (let i = 0; i < L.length; i += 5) {
    const x = MT.x0 + L[i] / 10, z = MT.z0 + L[i + 1] / 10, r = L[i + 2] / 100, kind = L[i + 3], sd = L[i + 4]; let y = landY(x, z); if (kind === 0 && y < -1.2 - r * 0.4) continue;
    const e = Math.max(1.2, r * 0.7), gx = (landY(x + e, z) - landY(x - e, z)) / (2 * e), gz = (landY(x, z + e) - landY(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz); if (kind < 2 && sl > 1.1) continue;
    // 倒向哪：水边、坡脚的随便歪；嵌在山坡上的顺着坡（露出三四成）
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(h1(sd, 3) - 0.5, 0.15, h1(sd, 4) - 0.5).normalize(), kind === 2 ? 0.35 * h1(sd, 5) : 0.75 * (h1(sd, 5) - 0.3)), up = new THREE.Vector3(-gx, 1, -gz).normalize(), k = kind === 2 ? 0.55 : 0.4;
    q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.lerp(new THREE.Vector3(0, 1, 0), 1 - k).normalize()));
    const sx = r * (0.8 + 0.5 * h1(sd, 6)), sy = r * (kind === 2 ? 0.75 : 0.7 + 0.35 * h1(sd, 7)), sz = r * (0.8 + 0.4 * h1(sd, 8)), sink = kind === 2 ? 0.18 * r : (0.08 + 0.22 * h1(sd, 9)) * r + Math.min(0.5 * r, sl * r * 0.5);
    let yy = y - sink + (kind === 2 ? 0 : 0.15 * r);
    if (kind === 0 && y < 0.4) { const tp = yy + sy * 0.78; if (tp < 0.55) { if (r < 0.75) continue; yy += 0.55 - tp + 0.3 * r * h1(sd, 12); if (yy - sy * 0.75 > y) continue; } }   // 只露出一个尖的薄片：小的拿掉，大的抬高一点，看得出是一颗石头
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, yy, z), q, new THREE.Vector3(sx, sy, sz)), N = new THREE.Matrix3().getNormalMatrix(M), F = shapes[kind === 2 ? 1 : 0][sd % 28], key = (kind === 2 || r > 0.8 ? 's' : 't') + (x > 220 ? 3 : x > -40 ? 2 : x > -260 ? 1 : 0) + (z > -900 ? 'a' : 'b');
    if (!G.has(key)) G.set(key, { p: [], n: [], i: [] }); const g = G.get(key), v = new THREE.Vector3(), nn = new THREE.Vector3(); if (kind < 2) { tris += addBoulder(g, M, sd, r * 0.75); n++; continue; }   // 磨圆的多面石头
    for (const [fn, poly] of F) { const b = g.p.length / 3; nn.set(...fn).applyMatrix3(N).normalize(); for (const c of poly) { v.set(...c).applyMatrix4(M); g.p.push(v.x, v.y, v.z); g.n.push(nn.x, nn.y, nn.z); } for (let j = 2; j < poly.length; j++) { g.i.push(b, b + j - 1, b + j); tris++; } } n++;
  }
  const out = []; for (const [key, g] of G) {
    const B = new THREE.BufferGeometry(), c = g.p.length / 3; B.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); B.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); B.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c * 3).fill(0.27), 3)); B.setAttribute('aPave', new THREE.BufferAttribute(new Float32Array(c), 1)); B.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(c).fill(2), 1)); B.setIndex(g.i); B.computeBoundingSphere(); const o = B.boundingSphere.center.clone(); B.translate(-o.x, -o.y, -o.z); B.computeBoundingSphere(); out.push([key, B, o.toArray(), clumpSort(B.attributes.position.array, B.index.array, { cell: 40 })]);
  }
  return { L: out, n, tris };
}
export function buildCrags({ scene, mat, landY, shadow = true, geo = null, cut = null, clump = null }) {   // cut＝画面外的、躲在山后面的不送（leaf.js）
  const t0 = performance.now(), { L, n, tris } = geo || cragGeo(landY), meshes = [];
  for (const [key, B, o, tab] of L) {
    const m = new THREE.Mesh(B, mat); m.name = 'crags-' + key; m.receiveShadow = true; m.castShadow = shadow; m.renderOrder = -20; meshes.push(m); if (cut && !clump) cut(m, { at0: o });
    const D = new THREE.LOD(); D.name = 'crags'; D.position.set(...o); D.addLevel(m, 0); D.addLevel(new THREE.Object3D(), key[0] === 't' ? 520 + B.boundingSphere.radius : 1150, 0.03); scene.add(D); if (clump) { D.updateMatrixWorld(true); clump.add(m, tab, { moved: true, flip: true }); }   // 背对镜头的那几面不送（clump.js，2026-12-28）
      // 一公里外一颗石头不到两个像素：不画（省面数）
  }
  const ms = Math.round(performance.now() - t0); return { meshes, probe: () => ({ n, tris, groups: meshes.length, ms }) };
}
