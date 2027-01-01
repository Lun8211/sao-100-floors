// lectio-plain.js — 萊克西奧：平原台地上的圓形都城（圓心 255,-150，地面 y=9）。
// 三圈房屋繞著轉移門廣場，十字大街對準四座城門，斜向四條小巷補通；牆外接平原路（西）與縱貫路（南）。
// 前半是純資料（碰撞、可達性測試共用），buildLectio 才用到 Three。
import { LECTIO_CORE } from './east-plain.js';
import { buildRococoCity, ROCOCO } from './lectio-rococo.js'; // 立面、城門、鐘塔、廣場的洛可可外觀

const { x: CX, z: CZ, y: CY } = LECTIO_CORE;
const TAU = Math.PI * 2;
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const polar = (r, a) => [CX + Math.cos(a) * r, CZ + Math.sin(a) * r];
const facing = (a) => Math.atan2(-Math.cos(a), -Math.sin(a)); // 正面朝圓心

export const LECTIO_CITY = {
  name: 'Lectio', name_zh: '萊克西奧', x: CX, z: CZ, y: CY, plazaR: 14, wallR: 48.4, wallH: 4.6, gateHalf: 4.1,
  portal: { x: CX, z: CZ, landing: [CX, CZ + 9] }, // 全層唯一轉移門，位在圓心
};
const RINGS = [ // 內圈高、外圈低，天際線向中心收
  { r: 20.6, d: 6.4, w: [5.6, 7.2], floors: [2, 3], main: 3.6, lane: 1.7 },
  { r: 31.4, d: 6.8, w: [6.0, 8.2], floors: [2, 2], main: 3.6, lane: 1.6 },
  { r: 41.6, d: 6.0, w: [6.4, 9.0], floors: [1, 2], main: 3.8, lane: 1.5 },
];
export const LECTIO_TOWER = (() => { const [x, z] = polar(17.6, -Math.PI / 4); return { x, z, half: 2.5, h: 27 }; })(); // 東北鐘塔：平原路上第一個看到的地標
export const LECTIO_BUILDINGS = (() => {
  const rng = mulberry(20261230), out = [];
  RINGS.forEach((ring, ri) => {
    for (let q = 0; q < 8; q++) { // 八個街廓：主街、小巷交替夾住
      const a0 = q * TAU / 8, m0 = q % 2 ? ring.lane : ring.main, m1 = q % 2 ? ring.main : ring.lane;
      const from = a0 + Math.asin(m0 / (ring.r - ring.d / 2)), to = a0 + TAU / 8 - Math.asin(m1 / (ring.r - ring.d / 2));
      const arc = (to - from) * (ring.r - ring.d / 2), n = Math.max(1, Math.round(arc / ((ring.w[0] + ring.w[1]) / 2 + .25)));
      const cut = Array.from({ length: n }, () => .82 + rng() * .36), sum = cut.reduce((p, v) => p + v, 0);
      let a = from;
      for (const c of cut) {
        const da = (to - from) * c / sum, mid = a + da / 2; a += da;
        const w = 2 * (ring.r - ring.d / 2) * Math.tan(da / 2) - .12, [x, z] = polar(ring.r, mid);
        if (Math.hypot(x - LECTIO_TOWER.x, z - LECTIO_TOWER.z) < 6.4) { rng(); rng(); rng(); continue; } // 讓給鐘塔
        const floors = ring.floors[0] + Math.floor(rng() * (ring.floors[1] - ring.floors[0] + 1)), k = rng();
        out.push({ x, z, a: mid, ry: facing(mid), w, d: ring.d * (.9 + rng() * .1), floors, h: floors * 2.9 + .5, ring: ri,
          roof: ri === 0 && k > .8 ? 'dome' : k < .26 ? 'flat' : 'tile' });
      }
    }
  });
  return out;
})();
// 城牆：每段一塊，四門留口
export const LECTIO_WALLS = (() => {
  const out = [], n = 72, r = LECTIO_CITY.wallR, seg = TAU * r / n;
  for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * TAU, [x, z] = polar(r, a);
    const off = Math.min(Math.abs(x - CX), Math.abs(z - CZ)); // 離最近大街軸線
    if (off < LECTIO_CITY.gateHalf + 1.3) continue;
    out.push({ x, z, ry: facing(a), w: seg + .16, d: 1.3 });
  }
  return out;
})();
export const LECTIO_GATES = [0, 1, 2, 3].map((q) => { const a = q * Math.PI / 2, [x, z] = polar(LECTIO_CITY.wallR, a); return { x, z, a, ry: facing(a), dir: ['E', 'S', 'W', 'N'][q] }; });
export const LECTIO_GATE_TOWERS = LECTIO_GATES.flatMap((g) => [-1, 1].map((s) => ({
  x: g.x - Math.sin(g.a) * s * (LECTIO_CITY.gateHalf + 1.9), z: g.z + Math.cos(g.a) * s * (LECTIO_CITY.gateHalf + 1.9), ry: g.ry, half: 1.9 })));
export const LECTIO_STALLS = [.32, .68, 1.32, 2.32, 2.68, 3.32, 3.68].map((q) => { // 廣場外緣攤位，東北留給鐘塔
  const a = q * Math.PI / 2, [x, z] = polar(12.4, a); return { x, z, ry: facing(a), a }; });
export const LECTIO_WINDMILLS = [[166, -167, .2], [163.5, -150, 1.1], [166, -133, .6]].map(([x, z, phase]) => ({ x, z, phase, r: 2.9 })); // 風車台：城西河岸，順河谷迎海風
export const LECTIO_COLLIDERS = [
  ...LECTIO_BUILDINGS.map((b) => ({ x: b.x, z: b.z, hw: b.w / 2 + .1, hd: b.d / 2 + .15, ry: b.ry })),
  ...LECTIO_WALLS.map((b) => ({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, ry: b.ry })),
  ...LECTIO_GATE_TOWERS.map((b) => ({ x: b.x, z: b.z, hw: b.half, hd: b.half, ry: b.ry })),
  ...LECTIO_STALLS.map((b) => ({ x: b.x, z: b.z, hw: 1.5, hd: .8, ry: b.ry })),
  ...LECTIO_WINDMILLS.map((b) => ({ x: b.x, z: b.z, hw: b.r, hd: b.r, ry: 0 })),
  { x: LECTIO_TOWER.x, z: LECTIO_TOWER.z, hw: LECTIO_TOWER.half + .2, hd: LECTIO_TOWER.half + .2, ry: 0 },
  { x: CX - 1.9, z: CZ, hw: .5, hd: .5, ry: 0 }, { x: CX + 1.9, z: CZ, hw: .5, hd: .5, ry: 0 }, // 轉移門柱
];

export function buildLectio(THREE, scene, { mat = {}, buildPortal, surfaceAt, eco = false }) {
  const group = new THREE.Group(); group.name = 'lectio-city'; scene.add(group);
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...o });
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  // ── 地面鋪石：廣場同心環、十字大街、環街 ──
  {
    const P = [], C = [], I = [];
    const ring = (r0, r1, a0, a1, y, hex, n) => {
      const base = P.length / 3; col.set(hex);
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const r of [r0, r1]) { P.push(CX + Math.cos(a) * r, CY + y, CZ + Math.sin(a) * r); C.push(col.r, col.g, col.b); } }
      for (let i = 0; i < n; i++) { const q = base + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    };
    const quad = (r0, r1, a, half, y, hex) => { // 徑向街面
      const base = P.length / 3; col.set(hex); const c = Math.cos(a), s = Math.sin(a);
      for (const [r, t] of [[r0, -half], [r1, -half], [r0, half], [r1, half]]) { P.push(CX + c * r - s * t, CY + y, CZ + s * r + c * t); C.push(col.r, col.g, col.b); }
      I.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    };
    ring(0, 47.6, 0, TAU, .03, 0xe9dfd8, 96); // 珍珠粉鋪石
    [[13.2, 16.6, 0xd9cfe6], [9.6, 13.2, 0xf6eee2], [8.9, 9.6, 0xd9a596], [3.4, 8.9, 0xf4dfe0], [0, 3.4, 0xfaf4ea]].forEach(([a, b, h]) => ring(a, b, 0, TAU, .05, h, 72));
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, w = i % 4 ? (i % 2 ? .035 : .06) : .1; ring(3.6, i % 4 ? 7.6 : 8.7, a - w, a + w, .065, i % 4 ? 0xe3c994 : 0xd9a596, 1); } // 羅盤紋：四長芒指城門
    for (const r of [25.9, 36.7]) ring(r - 1.9, r + 1.9, 0, TAU, .045, 0xf1e8e2, 96);
    for (let q = 0; q < 4; q++) { quad(13, 51.5, q * TAU / 4, 3.1, .055, 0xf4ece2); quad(13, 47, q * TAU / 4 + TAU / 8, 1.3, .05, 0xd8e8dc); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const paving = std(0xffffff, { vertexColors: true, side: THREE.DoubleSide, roughness: .88 });
    paving.onBeforeCompile = (s) => { // 鋪石縫：極座標磚格，遠處淡出免閃爍
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPave;').replace('#include <project_vertex>', '#include <project_vertex>\nvPave = transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPave;').replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vPave.xz - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)}); float r = length(q), row = floor(r / 0.62);
          float cells = max(6.0, floor(row * 0.62 * 6.2832 / 1.05)), u = (atan(q.y, q.x) / 6.2832 + 0.5) * cells + mod(row, 2.0) * 0.5;
          vec2 f = vec2(fract(u), fract(r / 0.62)); float tone = fract(sin(dot(vec2(floor(u), row), vec2(12.9898, 78.233))) * 43758.5453);
          float joint = min(min(f.x, 1.0 - f.x) * 1.05, min(f.y, 1.0 - f.y) * 0.62), fade = 1.0 - smoothstep(14.0, 46.0, distance(cameraPosition, vPave));
          diffuseColor.rgb *= 1.0 + ((tone - 0.5) * 0.16 - 0.24 * (1.0 - smoothstep(0.012, 0.05, joint))) * fade; }`);
    };
    const m = new THREE.Mesh(g, paving); m.receiveShadow = true; m.name = 'lectio-paving'; group.add(m);
  }

  const rococo = buildRococoCity(THREE, group, { buildings: LECTIO_BUILDINGS, walls: LECTIO_WALLS, gates: LECTIO_GATES, gateTowers: LECTIO_GATE_TOWERS, tower: LECTIO_TOWER, stalls: LECTIO_STALLS, city: LECTIO_CITY }, { eco, surfaceAt });

  // ── 風車：塔身合批，扇葉各自一組會轉 ──
  const sails = [];
  { const wood = std(0x6e5638), cloth = std(0xf4ecd8, { side: THREE.DoubleSide }), stone = std(0xf7f0e1), roof = std(0x8f8aa3);
    for (const m of LECTIO_WINDMILLS) {
      const y = surfaceAt ? surfaceAt(m.x, m.z) : CY, g = new THREE.Group(); g.position.set(m.x, y, m.z); g.rotation.y = -2.2; group.add(g); // 面向西南海風
      const add = (geo, mt, px, py, pz) => { const o = new THREE.Mesh(geo, mt); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      add(new THREE.CylinderGeometry(2.1, 2.8, 10, 14), stone, 0, 4.4, 0); add(new THREE.ConeGeometry(2.6, 2.6, 14), roof, 0, 10.7, 0); add(new THREE.BoxGeometry(1.2, 2.2, .3), wood, 0, 1.1, 2.62);
      const hub = new THREE.Group(); hub.position.set(0, 8.7, 2.7); g.add(hub);
      const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, 5.6, .12), wood, 8), cl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 3.9), cloth, 8);
      for (let i = 0; i < 8; i++) { dummy.rotation.order = 'XYZ'; dummy.rotation.set(0, 0, i / 8 * TAU); dummy.scale.set(1, 1, 1); dummy.position.set(-Math.sin(i / 8 * TAU) * 2.8, Math.cos(i / 8 * TAU) * 2.8, 0); dummy.updateMatrix(); arms.setMatrixAt(i, dummy.matrix);
        dummy.translateX(.6); dummy.translateY(.6); dummy.updateMatrix(); cl.setMatrixAt(i, dummy.matrix); }
      arms.castShadow = cl.castShadow = !eco; hub.add(arms, cl); hub.rotation.z = m.phase; sails.push(hub);
    } }
  if (buildPortal) { const p = buildPortal(THREE, CX, CY + .06, CZ, 0, { stone: ROCOCO.pearl, cap: ROCOCO.rose }); group.add(p); }
  return { group, setNight: rococo.setNight, update(dt, wind = 1) { for (const s of sails) s.rotation.z += dt * (.35 + .5 * wind); } };
}
