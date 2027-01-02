// map-landmarks.js — 地圖地標的畫面：巨岩、獸骨、西溪、鹽田、魚市、涼亭、梯田石牆、水口瀑布、樓層邊緣。
// 座標全部來自 map-sites.js，高度全部來自 world-height.js；同形物件合批，靜態物件不逐幀更新。
// 形體三級：大（瀑布、獸骨、巨岩）給方向，中（梯田牆、涼亭、攤棚）遮擋與露出，小（卵石、鹽堆、魚箱）給節奏。
import { BOULDERS, RIBS, SKULL, BROOK, BROOK_HALF, SALT, QUAY, PIER_HALF, PAVILION, MARKET_STALLS, FLOOR_RIM, brookInfo, terraceRows, site } from './map-sites.js';
import { SEA_Y, eastRoadInfo, shoreDistance } from './east-plain.js';
import { addGroundDetail } from './ground-detail.js';
import { ZONE_ART } from './zone-art.js';
import { CLIFF_FALL } from './map-sites.js';
import { cliffInfo } from './white-cliffs.js';

const TAU = Math.PI * 2, SHORE = ZONE_ART.southshore.palette; // 南岸港區：砂岩金＋帆布黃
const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const PALE = { white: 0xebe7df, warm: 0xe2dccd, stone: 0xd2ccbd, shade: 0xb4ad9e, cobalt: 0x2456a6, wood: 0x7a6248 };
export function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 合批工具：先收集同形物件，最後每種形狀一個 InstancedMesh。 */
export function instanceKit(THREE, group) {
  const lists = new Map(), dummy = new THREE.Object3D(), col = new THREE.Color();
  const prism = () => { const g = new THREE.BufferGeometry(), v = [[-.5, 0, .5], [.5, 0, .5], [.5, 1, 0], [-.5, 1, 0], [.5, 0, -.5], [-.5, 0, -.5]], f = [[0, 1, 2], [0, 2, 3], [4, 5, 3], [4, 3, 2], [1, 4, 2], [5, 0, 3]]; g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3)); g.computeVertexNormals(); return g; };
  const SHAPES = { box: () => new THREE.BoxGeometry(1, 1, 1), cyl: () => new THREE.CylinderGeometry(1, 1, 1, 12), cone: () => new THREE.ConeGeometry(1, 1, 10), hip: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4), prism, ball: () => new THREE.IcosahedronGeometry(1, 1), pane: () => new THREE.PlaneGeometry(1, 1) };
  return {
    add(shape, p, s, c, ry = 0, rx = 0, rz = 0) { let l = lists.get(shape); if (!l) lists.set(shape, l = []); l.push({ p, s, c, ry, rx, rz }); },
    /** b 的本地座標 → 世界座標（b 需有 x,y,z,ry）。 */
    at: (b, ox, oy, oz) => [b.x + ox * Math.cos(b.ry) + oz * Math.sin(b.ry), b.y + oy, b.z - ox * Math.sin(b.ry) + oz * Math.cos(b.ry)],
    flush(materials = {}) {
      for (const [shape, items] of lists) {
        const m = new THREE.InstancedMesh(SHAPES[shape](), materials[shape] || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, side: shape === 'pane' ? THREE.DoubleSide : THREE.FrontSide }), items.length);
        items.forEach((it, i) => { dummy.position.set(...it.p); dummy.rotation.order = 'YXZ'; dummy.rotation.set(it.rx, it.ry, it.rz); dummy.scale.set(...it.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col.set(it.c)); });
        m.castShadow = m.receiveShadow = shape !== 'pane'; m.name = 'kit-' + shape; group.add(m);
      }
      lists.clear();
    },
  };
}

export function buildMapLandmarks(THREE, scene, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'map-landmarks'; scene.add(group);
  const K = instanceKit(THREE, group), rng = mulberry(20261233), pick = (a) => a[Math.floor(rng() * a.length)], h = world.surfaceAt;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .92, ...o });
  const uT = { value: 0 }, rockers = [];
  const strip = (P, I, extra, material, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(...extra[k])); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.name = name; m.receiveShadow = true; group.add(m); return m; };
  // 流水材質：沿 v 方向捲動的兩層噪聲，落差越大白沫越多
  const flowMat = ({ deep, foam, speed, opacity = .9 }) => { const m = std(0xffffff, { roughness: .16, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => { s.uniforms.uT = uT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFlow; varying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aFlow;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uT; varying vec3 vF;
        float fH(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float fN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + 1.0), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float fl = fN(vec2(vF.x * 1.7, (vF.y - uT * ${speed.toFixed(2)}) * 0.42)) * 0.6 + fN(vec2(vF.x * 4.3 + 7.0, (vF.y - uT * ${(speed * 1.5).toFixed(2)}) * 1.1)) * 0.4;
        diffuseColor.rgb = mix(vec3(${deep.join(',')}), vec3(0.93, 0.96, 0.95), clamp(smoothstep(0.42, 0.78, fl) * ${foam.toFixed(2)} + vF.z, 0.0, 1.0));
        diffuseColor.a = ${opacity.toFixed(2)} * (0.72 + 0.28 * fl);`); };
    m.customProgramCacheKey = () => `f007-flow-${speed}-${foam}-${deep}`; return m; };

  // ── 搖晃巨岩：風蝕柱托著大石，部分石帽緩慢擺動 ──
  {
    const rock = (seed, detail) => { const g = new THREE.SphereGeometry(1, detail * 6, detail * 5), p = g.attributes.position; // 層理突出、棱角磨圓
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
        const q = Math.sqrt(1 - Math.min(1, y * y)), n = 1 + q * (.17 * Math.sin(a * 2 + seed) + .1 * Math.sin(a * 3 + seed * 2.3 + y * 2.6) + .05 * Math.sin(a * 7 + y * 4)) + .035 * Math.sin(y * 13 + seed + Math.sin(a * 2)) + .06 * Math.sin(y * 4 + seed * 3);
        p.setXYZ(i, x * n, y * (1 + .1 * Math.sin(a * 3 + seed)), z * n); }
      g.computeVertexNormals(); return g; };
    const mat = addGroundDetail(THREE, std(0xcfc9b8), { key: 'boulder' }), dummy = new THREE.Object3D();
    const cap = new THREE.InstancedMesh(rock(1.7, eco ? 3 : 5), mat, BOULDERS.length), stem = new THREE.InstancedMesh(rock(4.1, eco ? 2 : 4), mat, BOULDERS.length * 2);
    BOULDERS.forEach(([x, z, s, sway], i) => { const y = h(x, z), ry = i * 2.4;
      dummy.rotation.set(0, ry, 0); dummy.position.set(x, y + .9 * s, z); dummy.scale.set(1.5 * s, 2.7 * s, 1.35 * s); dummy.updateMatrix(); stem.setMatrixAt(i * 2, dummy.matrix); // 風蝕柱
      dummy.position.set(x + .5 * s, y - .1, z - .3 * s); dummy.scale.set(2.1 * s, .9 * s, 1.9 * s); dummy.updateMatrix(); stem.setMatrixAt(i * 2 + 1, dummy.matrix); // 崩積石座
      const v = [1, 1.25, .8, 1.1, .9][i % 5], w = [2.5, 1.95, 2.7, 2.15][i % 4], base = { y: y + 2.9 * s, phase: i * 1.9, lift: 1.6 * s }; const set = (tilt) => { dummy.rotation.order = 'YXZ'; dummy.rotation.set(tilt, ry, tilt * .6); dummy.scale.set(s * w, s * 1.85 * v, s * w * .84); dummy.position.set(x + .3 * s, base.y + base.lift * v, z); dummy.updateMatrix(); cap.setMatrixAt(i, dummy.matrix); };
      set(.03 * Math.sin(i * 3)); if (sway) rockers.push({ set, phase: base.phase }); });
    cap.castShadow = stem.castShadow = cap.receiveShadow = stem.receiveShadow = true; cap.name = 'boulder-caps'; stem.name = 'boulder-stems'; group.add(cap, stem); group.userData.caps = cap;
    for (let i = 0; i < (eco ? 26 : 60); i++) { const a = rng() * TAU, r = 5 + Math.sqrt(rng()) * 21, x = -87 + Math.cos(a) * r, z = -132 + Math.sin(a) * r, s = .25 + rng() * .8; if (eastRoadInfo(x, z).d < 2.4) continue; K.add('ball', [x, h(x, z) + .1 * s, z], [s, s * .6, s * .85], pick([PALE.stone, PALE.shade, 0xc4bda9]), rng() * 6, 0, .2); }
  }

  // ── 骸骨草原：逆風路從肋骨之間穿過，頭骨停在兩路交會點 ──
  {
    const bone = std(0xe6e0d0, { roughness: .8 }), y0 = (b) => h(b.x, b.z);
    const parts = []; const push = (g, x, y, z, ry = 0, s = [1, 1, 1], rx = 0) => { g.scale(...s); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); parts.push(g.index ? g.toNonIndexed() : g); };
    const spine = [];
    for (const b of RIBS) { const y = y0(b), top = b.r * 1.22; push(new THREE.TorusGeometry(b.r, .3 - .1 * b.t, 6, eco ? 14 : 22, Math.PI), b.x, y - .3, b.z, .06, [1, 1.22, 1.5]); spine.push([b.x, y + top - .2, b.z, .62 - .26 * b.t]); }
    const last = spine[spine.length - 1]; for (let i = 1; i <= 9; i++) { const t = i / 9; spine.push([last[0] + 1.2 * Math.sin(t * 2.6), last[1] * (1 - t) ** 1.3 + h(-120, last[2] - i * 1.7) * t + .2, last[2] - i * 1.7, .36 * (1 - .75 * t)]); } // 尾椎垂到地面
    const neck = spine[0]; for (let i = 1; i <= 4; i++) { const t = i / 5; spine.unshift([neck[0] + (SKULL.x - neck[0]) * t, neck[1] + (h(SKULL.x, SKULL.z) + 2.2 - neck[1]) * t * t, neck[2] + (SKULL.z - 1 - neck[2]) * t, .5]); }
    for (let i = 0; i < spine.length; i++) { const [x, y, z, s] = spine[i]; push(new THREE.CylinderGeometry(s, s * 1.15, 1.35, 7), x, y, z, 0, [1, 1, 1], Math.PI / 2); push(new THREE.BoxGeometry(.24, 1.5 * s + .3, .7), x, y + s * 1.1, z, 0, [1, 1, 1], .35); } // 椎體＋棘突
    const sy = h(SKULL.x, SKULL.z), S = (g, dx, dy, dz, s, rx = 0) => { g.scale(...s); g.rotateX(rx); g.rotateY(.35); const c = Math.cos(.35), n = Math.sin(.35); g.translate(SKULL.x + dx * c + dz * n, sy + dy, SKULL.z - dx * n + dz * c); return g; };
    const flat = (g) => (g.index ? g.toNonIndexed() : g);
    parts.push(flat(S(new THREE.IcosahedronGeometry(1, 3), 0, 1.6, 0, [1.75, 1.45, 2.1])), flat(S(new THREE.CylinderGeometry(.62, 1.35, 3.6, 8), 0, 1.15, 2.7, [1, 1, .72], Math.PI / 2)), flat(S(new THREE.CylinderGeometry(.5, 1.1, 3.4, 8), 0, .1, 2.4, [1, 1, .4], Math.PI / 2 + .09)));
    for (const s of [-1, 1]) { parts.push(flat(S(new THREE.IcosahedronGeometry(.62, 2), s * .95, 2.15, .95, [1.2, .5, 1.1]))); // 眉骨
      for (let i = 0; i < 5; i++) parts.push(flat(S(new THREE.ConeGeometry(.15, .62 - i * .05, 5), s * (1.02 - i * .1), .62, 1.6 + i * .6, [1, 1, 1], Math.PI)));
      const horn = new THREE.TorusGeometry(2.1, .34, 6, 12, 1.7); horn.rotateY(Math.PI / 2 + s * .5); parts.push(flat(S(horn, s * 1.35, 1.2, -1.2, [1, 1, 1]))); }
    const N = parts.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(N * 3), Q = new Float32Array(N * 3); let o = 0; for (const g of parts) { P.set(g.attributes.position.array, o); Q.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); const m = new THREE.Mesh(g, bone); m.castShadow = m.receiveShadow = true; m.name = 'skeleton'; group.add(m);
    for (const s of [-1, 1]) { const c = Math.cos(.35), n = Math.sin(.35), dx = s * 1.18, dz = 1.2; K.add('ball', [SKULL.x + dx * c + dz * n, sy + 1.72, SKULL.z - dx * n + dz * c], [.5, .42, .5], 0x3a342c); } // 眼窩
  }

  // ── 西溪：水面、卵石、蘆葦；順風路用石涵洞跨過 ──
  {
    const P = [], F = [], I = []; let d = 0;
    BROOK.forEach(([x, z, y], i) => { const a = BROOK[Math.max(0, i - 1)], b = BROOK[Math.min(BROOK.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; if (i) d += Math.hypot(x - BROOK[i - 1][0], z - BROOK[i - 1][1]);
      const open = Math.min(1, i / 3); for (const k of [-1.25, 0, 1.25]) { P.push(x - tz * k * BROOK_HALF * open, y + .02, z + tx * k * BROOK_HALF * open); F.push(k * BROOK_HALF, d, Math.abs(k) > 1 ? .22 : 0); } if (i) for (const j of [0, 1]) { const p = (i - 1) * 3 + j, q = p + 3; I.push(p, p + 1, q, p + 1, q + 1, q); }
      if (eastRoadInfo(x, z).d < 3) return; for (let k = 0; k < (eco ? 2 : 5); k++) { const s = rng() < .5 ? -1 : 1, r = BROOK_HALF * (.8 + rng() * 1.2), px = x - tz * r * s + (rng() - .5) * 2, pz = z + tx * r * s + (rng() - .5) * 2, q = .12 + rng() * .32; K.add('ball', [px, h(px, pz) + q * .2, pz], [q, q * .6, q * .8], pick([PALE.stone, PALE.shade, 0xc2bba8]), rng() * 6); if (rng() < .45) K.add('cone', [px, h(px, pz) + .5, pz], [.12, 1.1 + rng() * .6, .12], pick([0x8fa35a, 0xa3ad67, 0x7d9550]), 0, (rng() - .5) * .3, (rng() - .5) * .3); } });
    strip(P, I, { aFlow: [F, 3] }, flowMat({ deep: [.16, .37, .36], foam: .35, speed: .8, opacity: .82 }), 'west-brook').renderOrder = 1;
    const cross = BROOK.reduce((m, p) => { const q = eastRoadInfo(p[0], p[1]); return q.d < m.d ? { d: q.d, x: p[0], z: p[1], y: q.y, w: p[2] } : m; }, { d: 1e9 });
    for (const s of [-1, 1]) { const b = { x: cross.x, y: cross.w, z: cross.z + s * 3.1, ry: .12 }, top = cross.y - cross.w; // 涵洞口：券石、翼牆、壓頂
      for (const q of [-1, 1]) K.add('box', K.at(b, q * 1.9, top / 2 - .3, 0), [1.7, top + 1.1, .7], PALE.stone, b.ry); K.add('box', K.at(b, 0, top - .02, 0), [5.6, .5, .8], PALE.warm, b.ry); K.add('box', K.at(b, 0, top + .42, 0), [5.9, .34, .5], PALE.white, b.ry); K.add('pane', K.at(b, 0, .28, s * .02), [2.3, Math.max(.4, top - .3), 1], 0x23302f, b.ry + (s < 0 ? Math.PI : 0)); }
  }

  // ── 白崖瀑布：白堊崖面三分之二高處湧出的泉，落進崖腳潮池。源頭是崖壁裂隙，不改西溪河道 ──
  {
    const F = CLIFF_FALL, { nx, nz } = cliffInfo(F.x, F.z), P = [], Q = [], I = [], steps = eco ? 10 : 18; let d = 0, py = F.top, ps = 0;
    for (let i = 0; i <= steps; i++) { const t = i / steps, s = F.s0 + (F.s1 - F.s0) * t ** 1.6, y = F.top + (F.foot - F.top) * t; if (i) d += Math.hypot(y - py, s - ps); py = y; ps = s; // 拋物線離開崖面
      for (const k of [-1, -.35, .35, 1]) { const w = k * (F.half * (.62 + .5 * t) + .12 * Math.sin(i * 1.7 + k)), x = F.x + nx * s + nz * w, z = F.z + nz * s - nx * w; P.push(x, Math.max(y, h(x, z) + .25), z); Q.push(k * F.half * 1.6, d * .5, .3 + .35 * t); }
      if (i) for (let j = 0; j < 3; j++) { const p = (i - 1) * 4 + j, q = p + 4; I.push(p, q, p + 1, p + 1, q, q + 1); } }
    strip(P, I, { aFlow: [Q, 3] }, flowMat({ deep: [.36, .58, .62], foam: .85, speed: 3.6, opacity: .95 }), 'cliff-fall').renderOrder = 2;
    for (let i = 0; i < (eco ? 9 : 16); i++) { const a = i * 2.4, r = 1.2 + (i % 4) * .55, x = F.x + nx * F.s1 + Math.cos(a) * r, z = F.z + nz * F.s1 + Math.sin(a) * r, q = .3 + (i % 3) * .22; K.add('ball', [x, h(x, z) + q * .2, z], [q * 1.2, q * .7, q], [0xe4dfd0, PALE.stone, 0xc9c4b2][i % 3], a); }
    for (let i = 0; i < 7; i++) { const t = i / 6, s = F.s0 - 1.1 + (F.s1 - F.s0) * t * .55, w = (i % 2 ? 1 : -1) * (F.half * .75 + .2 * (i % 3)); K.add('ball', [F.x + nx * s + nz * w, (F.top - 1.6) * (1 - t) + .8, F.z + nz * s - nx * w], [.85 + .3 * (i % 2), 1.5, .5], [0x8c9680, 0x9aa38c, 0x7f8a74][i % 3], Math.atan2(nx, nz)); } // 水痕兩側的濕苔：白崖上靠它襯出水
    K.add('cyl', [F.x + nx * F.s1, h(F.x + nx * F.s1, F.z + nz * F.s1) + .06, F.z + nz * F.s1], [2.5, .06, 2.1], 0x6fa6a6); // 落點淺池
  }

  // ── 鹽田：引海水 → 蒸發 → 結晶，池色由青轉粉再轉白 ──
  {
    const b = { ...SALT }, cols = 4, rows = 2, w = SALT.hw * 2 / cols, d = SALT.hd * 2 / rows, tones = [[0x7fb9b4, 0x9cc7bd], [0xb9cfc0, 0xd8c7bd], [0xe0b9b2, 0xe8cfc8], [0xefe9e2, 0xf4f1ec]];
    const pans = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), std(0xffffff, { roughness: .12, metalness: .05 }), cols * rows), dummy = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const ox = -SALT.hw + (i + .5) * w, oz = -SALT.hd + (j + .5) * d; dummy.position.set(...K.at(b, ox, .07, oz)); dummy.rotation.set(0, b.ry, 0); dummy.scale.set(w - .7, 1, d - .7); dummy.updateMatrix(); pans.setMatrixAt(i * rows + j, dummy.matrix); pans.setColorAt(i * rows + j, c.set(tones[i][j]));
      if (i > 1) for (let k = 0; k < 5; k++) { const s = .5 + rng() * .35; K.add('cone', K.at(b, ox - w * .3 + k * w * .15, .05 + s * .55, oz + (j ? 1 : -1) * d * .3), [s, s * 1.15, s], 0xf6f4ef, rng() * 3); } }
    pans.receiveShadow = true; pans.name = 'salt-pans'; group.add(pans);
    for (let i = 0; i <= cols; i++) K.add('box', K.at(b, -SALT.hw + i * w, .1, 0), [.62, .36, SALT.hd * 2 + .6], PALE.stone, b.ry); for (let j = 0; j <= rows; j++) K.add('box', K.at(b, 0, .11, -SALT.hd + j * d), [SALT.hw * 2 + .6, .36, .62], PALE.warm, b.ry);
    for (const s of [-1, 1]) K.add('box', K.at(b, -SALT.hw - .2 + s * .7, .9, SALT.hd + .2), [.2, 1.8, .2], PALE.wood, b.ry); K.add('box', K.at(b, -SALT.hw - .2, 1.7, SALT.hd + .2), [1.8, .18, .22], PALE.wood, b.ry); K.add('box', K.at(b, -SALT.hw - .2, .62, SALT.hd + .2), [1.2, .9, .1], 0x8b7458, b.ry); // 進水閘
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, ox = -SALT.hw + (i + .5) * SALT.hw / 7, oz = s * (SALT.hd + 1 + (i % 3) * .3), q = K.at(b, ox, 0, oz); K.add('box', [q[0], h(q[0], q[2]) + .02, q[2]], [2.1 + (i % 3) * .4, .16, 1.3], [0xdcd6c6, 0xd0c9b7, 0xe6e1d5][i % 3], b.ry + i * .7); } // 接合處：鹽殼與踏石蓋住田埂和草地的直切邊
    const s = { x: K.at(b, SALT.hw - 2.2, 0, -SALT.hd - 2.6)[0], y: SALT.y, z: K.at(b, SALT.hw - 2.2, 0, -SALT.hd - 2.6)[2], ry: b.ry }; K.add('box', K.at(s, 0, 1.2, 0), [4.4, 2.6, 2.8], PALE.white, s.ry); K.add('box', K.at(s, 0, 2.6, 0), [4.8, .24, 3.2], PALE.warm, s.ry); K.add('box', K.at(s, .4, .95, 1.42), [1.1, 1.9, .08], PALE.cobalt, s.ry); // 鹽倉
  }

  // ── 魚市：石岸、棧橋、攤棚、曬網架與三艘小船 ──
  {
    const front = QUAY.z + QUAY.hd, deep = -4.2;
    for (let x = -QUAY.hw; x < QUAY.hw; x += 2.6) K.add('box', [QUAY.x + x + 1.3, (QUAY.y + deep) / 2, front + .35], [2.56, QUAY.y - deep, 1.1], pick([PALE.stone, 0xc8c2b2, PALE.shade])); K.add('box', [QUAY.x, QUAY.y + .08, front + .3], [QUAY.hw * 2 + .4, .22, 1.4], PALE.white);
    for (let z = front + .6; z < QUAY.pierZ; z += .62) K.add('box', [QUAY.x + (rng() - .5) * .08, QUAY.y + .04, z], [PIER_HALF * 2 + .2, .14, .54], pick([0x9c8262, 0x8f765a, 0xa88d6b])); for (let z = front + 2; z < QUAY.pierZ + .5; z += 3.6) for (const s of [-1, 1]) K.add('cyl', [QUAY.x + s * PIER_HALF, QUAY.y - 2.4, z], [.15, 6.4, .15], PALE.wood);
    MARKET_STALLS.forEach((s, i) => { const b = { ...s, y: h(s.x, s.z) }, cloth = [SHORE.canvas, SHORE.sand, SHORE.canvas, SHORE.sand][i]; K.add('box', K.at(b, 0, .48, 0), [3.2, .96, 1.5], 0xa58a68, b.ry); K.add('box', K.at(b, 0, 1, 0), [3.3, .1, 1.7], 0xd9d5cb, b.ry); // 石檯面
      for (const sx of [-1.5, 1.5]) for (const sz of [-.8, .8]) K.add('box', K.at(b, sx, 1.35, sz), [.12, 2.7, .12], PALE.wood, b.ry); for (let k = 0; k < 6; k++) K.add('box', K.at(b, -1.5 + k * .6, 2.75, 0), [.6, .07, 2.5], k % 2 ? cloth : SHORE.pale, b.ry, .13);
      for (let k = 0; k < 9; k++) K.add('ball', K.at(b, -1.35 + (k % 5) * .66, 1.12, k > 4 ? -.35 : .35), [.3, .07, .1], pick([0xb9c7cc, 0x9fb3bd, 0xd9a08c]), b.ry + .4 * (rng() - .5)); });
    for (const dx of [-1.5, 1.6]) { const b = { x: QUAY.x + dx * 6 + 5.5 * Math.sign(dx) * 0, y: QUAY.y, z: front - 1.4, ry: 0 }; for (const s of [-1.6, 1.6]) K.add('box', K.at(b, s, 1.05, 0), [.12, 2.1, .12], PALE.wood); for (const y of [1.2, 1.95]) K.add('box', K.at(b, 0, y, 0), [3.4, .07, .07], PALE.wood); for (let k = 0; k < 7; k++) K.add('box', K.at(b, -1.35 + k * .45, 1.62, 0), [.16, .58, .05], pick([0xc9b39a, 0xb99f86])); } // 曬魚架
    for (let k = 0; k < 12; k++) K.add('box', [QUAY.x - 12 + rng() * 24, QUAY.y + .32, QUAY.z + 2.6 + rng() * 1.2], [.8, .55, .6], pick([0x9c8262, 0x8a7152, SHORE.canvas]), rng() * 3);
    const hull = new THREE.Shape(); hull.moveTo(0, -3.1); hull.quadraticCurveTo(1.45, -1.3, 1.05, 2.5); hull.lineTo(-1.05, 2.5); hull.quadraticCurveTo(-1.45, -1.3, 0, -3.1);
    const hg = new THREE.ExtrudeGeometry(hull, { depth: .75, bevelEnabled: true, bevelSize: -.28, bevelThickness: .3, bevelSegments: 2, curveSegments: 8 }).rotateX(-Math.PI / 2), boats = new THREE.InstancedMesh(hg, std(0xffffff, { roughness: .7 }), 3), dummy = new THREE.Object3D(), c = new THREE.Color();
    [[QUAY.x - 4.2, 103, .2, 0xf1ede2], [QUAY.x + 4.1, 106, -.15, SHORE.canvas], [QUAY.x - 9.5, 100.4, 1.45, 0x3f8f98]].forEach(([x, z, ry, k], i) => { dummy.position.set(x, SEA_Y + .06, z); dummy.rotation.set(0, ry, .02); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); boats.setMatrixAt(i, dummy.matrix); boats.setColorAt(i, c.set(k)); const b = { x, y: SEA_Y + .2, z, ry }; K.add('box', K.at(b, 0, .95, 1.2), [1.7, .1, .5], 0xa88d6b, ry); K.add('box', K.at(b, 0, .95, -.7), [1.8, .1, .45], 0xa88d6b, ry); }); boats.castShadow = boats.receiveShadow = true; boats.name = 'fishing-boats'; group.add(boats);
  }

  // ── 走廊涼亭：四柱藍瓦，半路遮陽取水 ──
  {
    const b = { ...PAVILION, ry: 0, y: h(PAVILION.x, PAVILION.z) + .05 };
    for (const [w, d, y] of [[8.4, 7, .02], [7.4, 6, .26]]) K.add('box', K.at(b, 0, y, 0), [w, .3, d], y > .1 ? PALE.white : PALE.stone);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.add('cyl', K.at(b, sx * 3.1, 2, sz * 2.4), [.26, 3.4, .26], PALE.white); K.add('box', K.at(b, sx * 3.1, .55, sz * 2.4), [.8, .3, .8], PALE.warm); K.add('box', K.at(b, sx * 3.1, 3.66, sz * 2.4), [.78, .26, .78], PALE.warm); }
    for (const s of [-1, 1]) { K.add('box', K.at(b, 0, 3.95, s * 2.4), [7.2, .42, .55], PALE.white); K.add('box', K.at(b, s * 3.1, 3.95, 0), [.55, .42, 5.2], PALE.white); }
    K.add('hip', K.at(b, 0, 5.15, 0), [8.2, 2, 6.8], PALE.cobalt); K.add('ball', K.at(b, 0, 6.2, 0), [.22, .34, .22], 0xd9b45b); K.add('box', K.at(b, 0, .72, -2.2), [4.6, .14, .7], 0xa88d6b); for (const s of [-1.8, 1.8]) K.add('box', K.at(b, s, .56, -2.2), [.24, .32, .6], PALE.stone);
    K.add('box', K.at(b, 5.6, .42, 1.6), [1.1, .8, 2.6], PALE.stone); K.add('box', K.at(b, 5.6, .78, 1.6), [.74, .1, 2.2], 0x5fa3a8); // 牲口水槽
    K.add('cyl', K.at(b, -4.9, 1.3, 3.6), [.09, 2.6, .09], PALE.wood); for (const s of [-1, 1]) K.add('box', K.at(b, -4.9 + s * .6, 2.1 + s * .2, 3.6), [1.3, .3, .07], PALE.warm, s * .12); // 路牌：西往沃爾普塔、東往萊克西奧
  }

  // ── 走廊梯田：低矮白石田牆沿等高線 ──
  const rows = terraceRows(h, (x, z) => eastRoadInfo(x, z).d < 5.5 || Math.hypot(x - PAVILION.x, z - PAVILION.z) < 9 || Math.hypot(x - 128, z + 118) < 34);
  for (const w of rows.walls) { K.add('box', [w.x, w.y - .62, w.z], [w.w, 1.7, .62], pick([PALE.stone, 0xc9c3b3, 0xdad5c8]), w.ry); K.add('box', [w.x, w.y + .27, w.z], [w.w, .14, .78], PALE.warm, w.ry); }

  // ── 水口：河從北方石灰岩壁的缺口落下，成為平原河的源頭 ──
  {
    const s = site('spring'), nx = eco ? 44 : 84, nz = eco ? 16 : 30, W = 176, D = 74, P = [], C = [], I = [], c = new THREE.Color(), green = new THREE.Color(0x7f9455), pale = new THREE.Color(0xd6d0c0);
    const n = (x) => .5 + .26 * Math.sin(x * .061 + 1) + .15 * Math.sin(x * .17 + 2) + .09 * Math.sin(x * .41);
    const face = (x, z) => { const u = x - s.x, back = s.z + 5 - z, g = Math.abs(u), top = (24 + 25 * n(x)) * (1 - smoothstep(58, 88, g)), lip = 21, notch = 1 - smoothstep(6.5, 13, g); // 缺口
      const line = back - 7 - 5.5 * Math.sin(x * .09) * (1 - notch) - 5 * notch, t = smoothstep(0, 15, line), ledge = Math.floor(t * 5) / 5 + smoothstep(.3, .9, t * 5 % 1) / 5; return h(x, -339.5) - .7 + (top + (Math.min(top, lip) - top) * notch) * ledge + 9 * n(x * 1.7) * smoothstep(15, 60, line) * (1 - notch) * (1 - smoothstep(50, 84, g)); };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = s.x + (i / nx - .5) * W, z = s.z + 9 - (j / nz) ** 1.35 * D, y = face(x, z); P.push(x, y, z); c.copy(pale).lerp(green, .75 * smoothstep(.2, .9, n(x * 2.3 + z))); C.push(c.r, c.g, c.b); if (i < nx && j < nz) { const q = j * (nx + 1) + i; I.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1); } }
    strip(P, I, { color: [C, 3] }, addGroundDetail(THREE, std(0xffffff, { vertexColors: true, roughness: .96 }), { key: 'spring' }), 'spring-cliff').castShadow = true;
    const wp = [], wf = [], wi = [], path = []; for (let z = s.z - 40; z <= s.z + 9; z += .8) path.push([z, face(s.x, z) + .5]); let d = 0;
    path.forEach(([z, y], i) => { if (i) d += Math.hypot(z - path[i - 1][0], y - path[i - 1][1]); const fall = i ? Math.min(1, Math.abs(y - path[i - 1][1]) / .8) : 0; for (const k of [-1, -.33, .33, 1]) { const x = s.x + k * (5 + .6 * Math.sin(z)); wp.push(x, Math.max(y, face(x, z) + .3), z); wf.push(k * 5, d * .5, fall * .22); } if (i) for (let j = 0; j < 3; j++) { const p = (i - 1) * 4 + j, q = p + 4; wi.push(p, q, p + 1, p + 1, q, q + 1); } });
    strip(wp, wi, { aFlow: [wf, 3] }, flowMat({ deep: [.35, .58, .62], foam: .95, speed: 4.2, opacity: .95 }), 'waterfall').renderOrder = 2;
    for (let i = 0; i < 26; i++) { const a = rng() * TAU, r = 5 + rng() * 9, x = s.x + Math.cos(a) * r * 1.3, z = s.z + 8 + Math.abs(Math.sin(a)) * r * .7, q = .6 + rng() * 1.5; if (Math.abs(x - s.x) < 7) continue; K.add('ball', [x, h(x, Math.max(z, -339)) + q * .15, z], [q, q * .7, q * .9], pick([PALE.stone, PALE.shade]), rng() * 6); }
  }

  // ── 樓層邊緣：白石堤＋鋼鐵護欄；外側雲海 ──
  {
    const R = FLOOR_RIM, N = Math.round(TAU * R.r / 9), steel = 0x6f7b84; let first = null, lastA = null;
    for (let i = 0; i < N; i++) { const a = (i + .5) / N * TAU, x = R.x + Math.cos(a) * R.r, z = R.z + Math.sin(a) * R.r; if (a > Math.PI || shoreDistance(x, z) > 6) continue; first ??= a; lastA = a; const ry = Math.PI / 2 - a, len = TAU * R.r / N;
      K.add('box', [x, SEA_Y + .2, z], [len + .2, 4.4, 5], i % 2 ? PALE.stone : 0xc6c0b1, ry); K.add('box', [x, SEA_Y + 2.5, z], [len + .2, .3, 5.6], PALE.white, ry); K.add('box', [x, SEA_Y + 4.8, z], [.55, 4.6, .55], steel, ry); for (const y of [3.9, 5.3, 6.9]) K.add('box', [x, SEA_Y + y, z], [len + .1, .24, .24], y > 6 ? 0x8d989f : steel, ry); }
    const P = [], I = [], rings = [-3, 14, 60, 140, 280, 520], seg = 60; for (let i = 0; i <= seg; i++) { const a = first - .5 + (lastA - first + 1) * i / seg; rings.forEach((dr) => P.push(R.x + Math.cos(a) * (R.r + dr), -2.35 + Math.min(1.5, dr * .008), R.z + Math.sin(a) * (R.r + dr))); if (i) for (let j = 0; j < rings.length - 1; j++) { const p = (i - 1) * rings.length + j, q = p + rings.length; I.push(p, q, p + 1, q, q + 1, p + 1); } }
    const m = std(0xffffff, { roughness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uT; varying vec3 vC;
        float cH(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + 1.0), f.x), f.y); }
        float cF(vec2 p) { return cN(p) * .5 + cN(p * 2.1 + 3.0) * .3 + cN(p * 4.3 + 9.0) * .2; }`).replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vC.xz * .021 + vec2(uT * .006, uT * .003); float a = cF(q), b = cF(q + vec2(.35, .22)); float lit = clamp(.62 + (a - b) * 2.6, .3, 1.0); diffuseColor.rgb = mix(vec3(.62, .73, .82), vec3(1.0, .99, .97), lit * smoothstep(.22, .62, a)); }`); };
    strip(P, I, {}, m, 'cloud-sea').receiveShadow = false;
  }
  K.flush({ ball: std(0xffffff, { flatShading: true }) });
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  let last = -1;
  return { group, rows, update(t) { uT.value = t; if (t - last < .05 && t >= last) return; last = t; for (const r of rockers) r.set(.05 * Math.sin(t * .8 + r.phase) + .018 * Math.sin(t * 2.1 + r.phase * 2)); group.userData.caps.instanceMatrix.needsUpdate = true; } };
}
