// 主角的劍和劍鞘，與第 29 層同一把（該層自製的程式模型，MIT）。別的工具在 rig.js
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOD } from './build.js';
const TAU = Math.PI * 2, M = (c, metalness, roughness, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness, roughness, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
// 省電畫質：金屬一塊、皮革一塊，顏色寫在頂點上。刀刃要單獨發光，留著不併
function plain(g, keep) {
  const B = [[], []], c = new THREE.Color(); for (const o of [...g.children]) { if (o === keep) continue; o.updateMatrix(); const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix), n = q.attributes.position.count, a = new Float32Array(n * 3); c.copy(o.material.color); for (let i = 0; i < n; i++) c.toArray(a, i * 3); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); B[o.material.metalness > .5 ? 0 : 1].push(q); g.remove(o); }
  B.forEach((l, i) => l.length && g.add(new THREE.Mesh(mergeGeometries(l), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: i ? .05 : .9, roughness: i ? .68 : .33 })))); return g;
}
const done = (g, L, keep) => { if (LOD.low) plain(g, keep); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); if (L) g.userData.L = L; return g; };
// 沿 y 放樣：rows = [[y, 半寬, 半厚, x 偏移]]，剖面 pr 是 [x, z] 的單位多邊形；每一片都是硬邊，鋼的反光才會一面一面
function loft(rows, pr, { hard = true, cap = true } = {}) {
  const p = [], n = pr.length, at = (r, i) => { const [y, w, t, ox = 0] = rows[r], q = pr[(i + n) % n]; return [ox + q[0] * w, y, q[1] * t]; }; for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i + 1), d = at(r + 1, i); p.push(...a, ...d, ...c, ...a, ...c, ...b); }
  if (cap) for (const [r, s] of [[0, 1], [rows.length - 1, -1]]) for (let i = 1; i < n - 1; i++) { const a = at(r, 0), b = at(r, i), c = at(r, i + 1); p.push(...a, ...(s > 0 ? b : c), ...(s > 0 ? c : b)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
const HEX = [[1, 0], [.34, .86], [.17, .52], [-.17, .52], [-.34, .86], [-1, 0], [-.34, -.86], [-.17, -.52], [.17, -.52], [.34, -.86]]; // 開刃、棱、血槽
const RND = n => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU), Math.sin(i / n * TAU)]);
export function swordMesh(_, { col = '#c3ccd6', L = .98 } = {}) {
  const g = new THREE.Group(), steel = M(col, .96, .24, { envMapIntensity: 1.35 }), dark = M('#59616c', .9, .38), gold = M('#747b88', .9, .30, { envMapIntensity: 1.2 }), lea = M('#1a1920', .05, .74), red = M('#343b4a', .1, .55), O = .06;
  const blade = mesh(loft([[O - .02, .031, .0085], [O + L * .10, .0305, .0082], [O + L * .62, .0265, .0070], [O + L * .84, .0235, .0060], [O + L * .94, .0150, .0046], [O + L, .0010, .0008]], HEX), steel); g.add(blade);
  g.add(mesh(loft([[O - .012, .034, .0125], [O + .085, .030, .0120], [O + .118, .012, .0100]], HEX), dark)); // 刃根護片
  // 護手：往刃尖彎的兩支臂，端點是船樁頭
  for (const s of [1, -1]) { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, .036, 0), new THREE.Vector3(s * .075, .030, 0), new THREE.Vector3(s * .118, .072, 0)); g.add(mesh(new THREE.TubeGeometry(c, 10, .0098, 7), gold), mesh(new THREE.IcosahedronGeometry(.0168, 1), gold, s * .119, .076, 0), mesh(new THREE.TorusGeometry(.0125, .0032, 5, 12), dark, s * .098, .055, 0, 0, Math.PI / 2, 0)); }
  g.add(mesh(loft([[.012, .024, .019], [.032, .031, .024], [.050, .031, .024], [.062, .022, .016]], RND(12)), gold), mesh(new THREE.OctahedronGeometry(.0125, 0), red, 0, .040, .022), mesh(new THREE.OctahedronGeometry(.0125, 0), red, 0, .040, -.022));
  // 皮繩纏握柄
  g.add(mesh(loft([[-.150, .0145, .0125], [-.095, .0168, .0142], [-.040, .0152, .0130], [.014, .0165, .0140]], RND(12)), lea)); const hx = []; for (let i = 0; i <= 96; i++) { const t = i / 96, a = t * TAU * 8.5, r = .0162 + .0016 * Math.sin(t * Math.PI); hx.push(new THREE.Vector3(Math.cos(a) * r, -.146 + t * .156, Math.sin(a) * r * .86)); } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hx), 120, .0026, 4), M('#353640', .05, .7)));
  g.add(mesh(loft([[-.196, .008, .008], [-.186, .021, .017], [-.170, .026, .020], [-.154, .019, .015], [-.146, .016, .013]], RND(10)), gold), mesh(new THREE.CylinderGeometry(.012, .012, .044, 10), red, 0, -.172, 0, Math.PI / 2));
  done(g, L, blade); g.userData.blade = blade; return g;
}
// 背在背後的劍鞘；劍抽出來以後鞘還在
export function scabbardMesh(L = .98) {
  const g = new THREE.Group(), lea = M('#312520', .05, .62), edge = M('#443328', .05, .7), brass = M('#85838a', .88, .34), O = .075; const OV = [[1, 0], [.62, .72], [0, .92], [-.62, .72], [-1, 0], [-.62, -.72], [0, -.92], [.62, -.72]];
  g.add(mesh(loft([[O, .041, .0175], [O + L * .5, .037, .0160], [O + L * .86, .032, .0140], [O + L * .97, .020, .0110]], OV), lea)); g.add(mesh(loft([[O - .004, .046, .0215], [O + .012, .047, .0220], [O + .075, .0440, .0205], [O + .083, .0405, .0180]], OV), brass), mesh(loft([[O + L * .80, .0350, .0160], [O + L * .815, .0370, .0175], [O + L * .92, .0300, .0155], [O + L * .985, .0160, .0110], [O + L * 1.005, .0040, .0040]], OV), brass));
  for (const t of [.20, .30, .44]) g.add(mesh(loft([[O + L * t, .0425, .0195], [O + L * t + .022, .0425, .0195]], OV), t === .30 ? brass : edge)); for (const t of [.52, .60, .68]) g.add(mesh(new THREE.OctahedronGeometry(.010, 0), brass, 0, O + L * t, .0165)); for (const s of [1, -1]) g.add(mesh(new THREE.TorusGeometry(.017, .0038, 5, 14), brass, s * .047, O + L * .20 + .011, 0)); return done(g);
}
