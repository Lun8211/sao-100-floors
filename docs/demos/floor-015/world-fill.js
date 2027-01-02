/**
 * SAO 100 Floors — Floor 015 Map Fill Pack, Props, Vignettes, Village Facilities & Tide Events
 * Implements all items from floor-015-map-fill-issue-list.md using:
 * - Meshopt + WebP PBR `.glb` props in `./models/props/<name>.glb` (with procedural fallback)
 * - Compact `THREE.InstancedMesh` batches so total draw calls stay strictly < 120
 * - Full interactive `[E]` anchors for gathering (linked to Klaus's 沉鐵淬火), chests, ruins,
 *   East Saltledge facilities (market, rest/save shelter, repair bench, ferry shed), villagers & patrols.
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { getFloor15ModelLoader, BLOOM_LAYER, makeFloatingLabel, extractFloor15InstancedModel } from './world-assets.js';
import { loadNpcModel } from './npc-loader.js';
import { LITE, npcUrl } from './phone-lite.js';

function isOuterDiscEnabled() {
  try {
    if (new URLSearchParams(globalThis.location?.search ?? '').get('disc') === 'off') return false;
  } catch {}
  if (LITE) {
    try {
      const flag = globalThis.sessionStorage?.getItem('f015-outer-loading');
      if (flag === '1' || flag === 'skip') return false;
    } catch {}
  }
  return true;
}
import { decimateHeavyRig } from './npc-core.js';
import { wardStreets } from './town-wards.js';
import { NICHES, DECKS, CAUSEWAY, CART_TRACKS, TOWN_ROADS, SALT_PILLARS } from './world-gorge.js';
import { dressAsGorgeRock } from './world-scene.js';
import { coreSwap, coreSwapInstances } from './disc/core-swap.js';
import { buildRoute, createWalkerState, stepWalker, gaitFor, PRIO } from './npc-walk.js';
import { findStandingSpotNear, findLocalPath } from './npc-routes.js';

const PROPS_BASE = './models/props/';
const _propCache = new Map();
const _propInstCache = new Map();

function _calibrateMat(mat, { envMapIntensity = 1.0, roughnessMin = 0.0, roughnessMax = 0.98 } = {}) {
  if (!mat) return;
  const maps = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.aoMap];
  for (let i = 0; i < maps.length; i++) {
    const tex = maps[i];
    if (tex) {
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    }
  }
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = envMapIntensity;
  if (typeof mat.roughness === 'number') {
    mat.roughness = Math.min(roughnessMax, Math.max(roughnessMin, mat.roughness));
  }
  mat.needsUpdate = true;
}

export async function loadPropGlb(filename, {
  targetHeight = null,
  targetMaxHoriz = null,
  sinkY = 0.03,
  envMapIntensity = 1.0,
  roughnessMin = 0.62
} = {}) {
  if (!_propCache.has(filename)) {
    const loader = getFloor15ModelLoader();
    _propCache.set(filename, new Promise((resolve) => {
      loader.load(
        `${PROPS_BASE}${filename}`,
        (gltf) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          root.traverse((n) => {
            if (!n.isMesh) return;
            n.castShadow = true;
            n.receiveShadow = true;
            const ms = Array.isArray(n.material) ? n.material : [n.material];
            ms.forEach((m) => _calibrateMat(m, { envMapIntensity, roughnessMin }));
          });
          resolve({ root, box, size, center });
        },
        undefined,
        () => resolve(null)
      );
    }));
  }
  const cached = await _propCache.get(filename);
  if (!cached) return null;
  const clone = cached.root.clone(true);
  let s = 1.0;
  if (targetHeight && cached.size.y > 0.001) {
    s = targetHeight / cached.size.y;
  } else if (targetMaxHoriz) {
    s = targetMaxHoriz / Math.max(cached.size.x, cached.size.z, 0.001);
  }
  clone.scale.setScalar(s);
  clone.position.set(-cached.center.x * s, -cached.box.min.y * s - sinkY, -cached.center.z * s);
  const g = new THREE.Group();
  g.add(clone);
  return { group: g, scale: s, size: cached.size.clone().multiplyScalar(s) };
}

export async function extractPropInstanced(filename, {
  targetHeight = null,
  targetMaxHoriz = null,
  sinkY = 0.03,
  envMapIntensity = 1.0,
  roughnessMin = 0.62
} = {}) {
  const key = `${filename}::${targetHeight ?? ''}::${targetMaxHoriz ?? ''}::${sinkY}`;
  if (_propInstCache.has(key)) return _propInstCache.get(key);
  const promise = (async () => {
    const loader = getFloor15ModelLoader();
    const gltf = await new Promise((resolve) => {
      loader.load(`${PROPS_BASE}${filename}`, resolve, undefined, () => resolve(null));
    });
    if (!gltf?.scene) return null;
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    let s = 1.0;
    if (targetHeight && size.y > 0.001) s = targetHeight / size.y;
    else if (targetMaxHoriz) s = targetMaxHoriz / Math.max(size.x, size.z, 0.001);

    const normMat = new THREE.Matrix4().compose(
      new THREE.Vector3(-center.x * s, -box.min.y * s - sinkY, -center.z * s),
      new THREE.Quaternion(),
      new THREE.Vector3(s, s, s)
    );
    const toF32 = (attr, k) => {
      const out = new Float32Array(attr.count * k);
      for (let i = 0; i < attr.count; i++) {
        out[i * k] = attr.getX(i);
        if (k >= 2) out[i * k + 1] = attr.getY(i);
        if (k >= 3) out[i * k + 2] = attr.getZ(i);
      }
      return new THREE.BufferAttribute(out, k);
    };
    const geos = [];
    let sharedMat = null;
    root.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      if (!sharedMat) {
        const m = Array.isArray(n.material) ? n.material[0] : n.material;
        if (m) {
          sharedMat = m.clone();
          _calibrateMat(sharedMat, { envMapIntensity, roughnessMin });
        }
      }
      const g = n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone();
      if (g.attributes.position) g.setAttribute('position', toF32(g.attributes.position, 3));
      if (g.attributes.normal) g.setAttribute('normal', toF32(g.attributes.normal, 3));
      if (g.attributes.uv) g.setAttribute('uv', toF32(g.attributes.uv, 2));
      const mw = new THREE.Matrix4().multiplyMatrices(normMat, n.matrixWorld);
      g.applyMatrix4(mw);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const a of Object.keys(g.attributes)) {
        if (a !== 'position' && a !== 'normal' && a !== 'uv') g.deleteAttribute(a);
      }
      geos.push(g);
    });
    if (!geos.length || !sharedMat) return null;
    const geometry = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach((g) => g.dispose());
    geometry.computeBoundingSphere();
    return { geometry, material: sharedMat, size: size.multiplyScalar(s) };
  })();
  _propInstCache.set(key, promise);
  return promise;
}

function makeInst(geo, mat, items, castShadow = false, receiveShadow = true) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    p.set(it.x, it.y, it.z);
    e.set(it.rx || 0, it.ry || 0, it.rz || 0);
    q.setFromEuler(e);
    const sc = it.s ?? 1;
    s.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  }
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  return im;
}

function makeSaltPanGridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#d4d0c5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(68, 78, 88, 0.42)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      ctx.fillStyle = (gx + gy) % 2 === 0 ? 'rgba(242,240,232,0.36)' : 'rgba(182,202,214,0.28)';
      ctx.fillRect(gx * 64 + 6, gy * 64 + 6, 52, 52);
    }
  }
  // Soft radial edge feathering so ground salt pans blend organically into terrain
  ctx.globalCompositeOperation = 'destination-in';
  const grad = ctx.createRadialGradient(128, 128, 64, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.72)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeClawMarkTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(24, 20, 22, 0.85)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.lineWidth = 10 - i * 1.5;
    ctx.beginPath();
    ctx.moveTo(22, 24 + i * 32);
    ctx.quadraticCurveTo(128, 12 + i * 34, 232, 30 + i * 30);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(218, 226, 232, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(26, 28 + i * 32);
    ctx.quadraticCurveTo(128, 16 + i * 34, 226, 34 + i * 30);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(24, 20, 22, 0.85)';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTinyVillagerMesh(coatHex, trimHex, hairHex, hat = false) {
  const g = new THREE.Group();
  const bake = (geo, y, hex) => {
    const ng = geo.index ? geo.toNonIndexed() : geo.clone();
    ng.translate(0, y, 0);
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    const c = new THREE.Color(hex);
    const arr = new Float32Array(ng.attributes.position.count * 3);
    for (let i = 0; i < ng.attributes.position.count; i++) {
      arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
    }
    ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const a of Object.keys(ng.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'uv' && a !== 'color') ng.deleteAttribute(a);
    }
    geo.dispose();
    return ng;
  };
  const sashG = new THREE.TorusGeometry(0.25, 0.05, 6, 10);
  sashG.rotateX(Math.PI / 2);
  const parts = [
    bake(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 8), 0.72, coatHex),
    bake(new THREE.SphereGeometry(0.20, 10, 8), 1.44, 0xefd0b6),
    bake(new THREE.SphereGeometry(0.215, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), 1.48, hairHex),
    bake(sashG, 0.76, trimHex)
  ];
  if (hat) {
    parts.push(bake(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 10), 1.60, 0x5c4632));
    parts.push(bake(new THREE.CylinderGeometry(0.18, 0.21, 0.14, 10), 1.68, 0x5c4632));
  }
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  const bodyMesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  bodyMesh.receiveShadow = true;

  const legGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.42, 6);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.9 });
  const lLeg = new THREE.Mesh(legGeo, legMat);
  lLeg.position.set(-0.11, 0.21, 0);
  const rLeg = new THREE.Mesh(legGeo, legMat);
  rLeg.position.set(0.11, 0.21, 0);
  g.add(bodyMesh, lLeg, rLeg);
  g.userData.legs = [lLeg, rLeg];
  return g;
}

const deckLine = (id) => DECKS.find((d) => d.id === id).pts.map(([x, , z]) => [x, z]);

/**
 * Roads for BOTH the minimap radar and the World Map. Decks and tracks are the collision / terrain data
 * themselves, so the drawn lines always match where the player can walk. `kind` picks the line style.
 */
export const MAP_ROADS = [
  // Western town loop
  { kind: 'street', pts: [[-108, 0], [-94, -22], [-66, -34]] },
  { kind: 'street', pts: [[-108, 0], [-86, 14.5], [-74, 36]] },
  { kind: 'street', pts: [[-108, 0], [-80, -4]] },
  // Eastern village
  { kind: 'street', pts: [[76, 2], [86, 2], [86, -12]] },
  { kind: 'street', pts: [[76, 2], [68, 22], [58, 32]] },
  { kind: 'street', pts: [[76, 2], [72, -16], [60, -34]] },
  // Loess cart tracks on the cliff tops
  ...CART_TRACKS.map(([ax, az, bx, bz]) => ({ kind: 'track', pts: [[ax, az], [bx, bz]] })),
  ...TOWN_ROADS.map((pts) => ({ kind: 'track', pts })),
  // The wards that fill the inner circle on both banks
  ...wardStreets.map(([, ...p]) => ({ kind: 'street', pts: Array.from({ length: p.length / 2 }, (_, k) => [p[k * 2], p[k * 2 + 1]]) })),
  // Stone stairs
  { kind: 'stairs', pts: [[-66, -34], [-32, -24]] },
  { kind: 'stairs', pts: [[58, 32], [32, 42]] },
  { kind: 'stairs', pts: [[-40, -118], [-52, -118]] },
  // Low-tide causeway and the spur to the quench vault
  { kind: 'causeway', pts: CAUSEWAY },
  { kind: 'causeway', pts: [[-9, 60], [-34, 57], [-50, 56]] },
  // Boardwalks, trestle bridge and jetties
  { kind: 'deck', pts: [[-32, -24], ...deckLine('west_boardwalk')] },
  { kind: 'deck', pts: deckLine('east_boardwalk') },
  { kind: 'deck', pts: [...deckLine('east_trestle'), [46, -115]] },
  // Wall walk across the sea gate
  { kind: 'street', pts: [[46, -118], ...deckLine('gate_walk')] },
  ...['west_jetty', 'east_jetty', 'fore_jetty', 'north_jetty'].map((id) => ({ kind: 'deck', pts: deckLine(id) })),
  // Ferry
  { kind: 'cable', pts: [[-58, 0], [58, 0]] },
  // Fen spur boardwalk
  { kind: 'deck', pts: [[-84, 138], [-96, 158]] }
];

export const MAP_POIS = {
  shrines: NICHES.map((n) => ({ id: n.id, x: n.x, z: n.z, dir: n.dir, label: n.label })),
  chests: [
    { id: 'chest_village', x: 76, z: -18, name: '鹽市後巷補給箱', col: 320, mat: 'salt_shell_shard', matQty: 2, item: 'item-f015-smoked-fjord-fillet', itemQty: 2 },
    { id: 'chest_boardwalk', x: 61, z: -40.5, name: '棧橋頭轉角鐵箱', col: 420, mat: 'osprey_tendon', matQty: 2, item: 'item-f015-salt-bath-oil', itemQty: 1 },
    { id: 'chest_east_north', x: 92, z: -84, name: '斷崖北端鹽蝕寶箱', col: 500, mat: 'weathered_steel_ore', matQty: 2, item: 'item-f015-salt-bath-oil', itemQty: 1 },
    { id: 'chest_south_niche', x: -62, z: 142, name: '鹽沼岸邊遺箱', col: 360, mat: 'fen_leather', matQty: 2, item: 'item-f015-smoked-fjord-fillet', itemQty: 2 },
    { id: 'chest_north_ruin', x: -68, z: -86, name: '舊潮閘殘跡暗箱', col: 540, mat: 'weathered_steel_ore', matQty: 2, item: 'item-f015-salt-bath-oil', itemQty: 2 },
    { id: 'chest_boss_front', x: 17, z: -159.5, name: '海閘前哨補給箱', col: 460, mat: 'sluice_gear_core', matQty: 1, item: 'item-f015-smoked-fjord-fillet', itemQty: 3 }
  ],
  nodes: [
    // Low-tide sunken iron (DIRECTLY advances Klaus's quest 沉鐵淬火 0->3!)
    { id: 'sunken_iron_1', x: -18, z: -26, kind: 'sunken_iron', label: '潮蝕沉鐵（退潮露出）', lowTideOnly: true },
    { id: 'sunken_iron_2', x: 42, z: -60, kind: 'sunken_iron', label: '潮蝕沉鐵（退潮露出）', lowTideOnly: true },
    { id: 'sunken_iron_3', x: -14, z: 34, kind: 'sunken_iron', label: '潮蝕沉鐵（退潮露出）', lowTideOnly: true },
    // Salt crystals / shells / herbs across boardwalk, village, shrines & fen
    { id: 'node_salt_v1', x: 82, z: -15, kind: 'salt', label: '粗鹽結晶簇' },
    { id: 'node_salt_v2', x: 64, z: 18, kind: 'shell', label: '峽灣厚殼貝' },
    { id: 'node_bw_1', x: 75.5, z: -38, kind: 'salt', label: '崖風鹽晶' },
    { id: 'node_bw_2', x: 88, z: -42, kind: 'iron_ore', label: '風蝕鐵礦晶' },
    { id: 'node_bw_3', x: 75.5, z: -76, kind: 'shell', label: '高崖海貝堆' },
    { id: 'node_bw_4', x: 89, z: -88, kind: 'salt', label: '霜白鹽晶簇' },
    { id: 'node_niche_n', x: -34, z: -124, kind: 'iron_ore', label: '石龕旁鐵鹽礦' },
    { id: 'node_niche_s', x: -35, z: 92, kind: 'shell', label: '南龕潮間貝群' },
    { id: 'node_fen_herb', x: -88, z: 144, kind: 'herb', label: '鹹霧驅寒藥草' },
    { id: 'node_fen_herb2', x: -102, z: 154, kind: 'herb', label: '海沼苦鹽草' }
  ],
  stories: [
    { id: 'story_n_sluice', x: -74, z: -78, kind: 'old_sluice_gate', title: '荒廢舊潮閘', text: '生鏽的青銅閘門卡在岩縫中，上面刻著舊時代的水位警線——這裡比現在的峽灣高出足足三公尺。' },
    { id: 'story_n_cage', x: -64, z: -96, kind: 'cable_cage_old', title: '斷裂的舊吊籠', text: '第一代懸索測試的殘骸。斷口整齊得不像是生鏽斷裂，倒像是強風中急剎扯斷了主索。' },
    { id: 'story_n_cart', x: 96, z: -70, kind: 'salt_cart', title: '翻覆的運鹽車', text: '輪軸還卡著白色結晶鹽塊，車板上留著匆忙逃避怒潮時抓出的指痕，旁邊散落幾隻空鹽袋。' },
    { id: 'story_s_shelter', x: 82, z: 54, kind: 'salt_miner_shelter', title: '廢棄鹽工棚', text: '棚頂還掛著褪色的紅布條——當年鹽工在這裡避過驟雨，牆上炭筆寫著：「鐘響兩聲就別下鹽灘」。' },
    { id: 'story_s_rib', x: -44, z: 70, kind: 'shipwreck', title: '沉船肋骨', text: '扭曲的松木船骨半埋進鹹泥裡，船底沾滿早已乾裂的白殼鹽霜。沒有人記得哪條船曾駛進過這座內陸峽灣。' },
    { id: 'story_s_sluice', x: 76, z: 72, kind: 'old_sluice_gate', title: '南岬舊洩水閘', text: '早已堵塞的副洩水閘，閘輪覆滿海苔與鹽晶，據老鹽婦說這是封測時期留下的舊排水道。' }
  ],
  facilities: [
    { id: 'fac_market', x: 66, z: -3.5, kind: 'market', label: '索爾特崖鹽市集' },
    { id: 'fac_rest', x: 64.5, z: -18.5, kind: 'rest', label: '鹽工休息棚（回復/存檔）' },
    { id: 'fac_repair', x: 75, z: -2, kind: 'repair', label: '修理補給台' },
    { id: 'fac_ferry', x: 62.5, z: -9.5, kind: 'ferry', label: '東岸渡口候船棚' },
    { id: 'lookout_mid', x: -18, z: -68, kind: 'lookout', label: '峽谷中段觀測樁' },
    { id: 'lookout_bw', x: 57.6, z: -40.6, kind: 'lookout', label: '高架木橋頭觀景台' },
    { id: 'boss_brief', x: 4.5, z: -146, kind: 'boss_brief', label: '克萊斯戰前觀測點' }
  ]
};

export function buildFloor15MapFill(scene, mats, {
  getFloor15Height,
  getFloor15WalkableHeight,
  addCircleCollider,
  town,
  engine,
  onAsyncUpdate
}) {
  const fillRoot = new THREE.Group();
  fillRoot.name = 'floor015_map_fill';
  scene.add(fillRoot);

  const extraInteractables = [];
  const extraNpcs = [];
  const qaRoots = [];
  const glowHalos = [];
  const chestVisuals = new Map();
  const nodeVisuals = new Map();
  const patrols = [];
  const yOf = (x, z) => getFloor15WalkableHeight(x, z);
  const fillBakedParts = [];
  const fillItems = []; // what the parts library puts in place of the baked blocks
  const bakeFillPart = (baseGeo, mat4, colorHex, disposeBase = true) => {
    const g = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
    g.applyMatrix4(mat4);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const col = new THREE.Color(colorHex);
    const colArr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      colArr[i * 3] = col.r;
      colArr[i * 3 + 1] = col.g;
      colArr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    for (const a of Object.keys(g.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'uv' && a !== 'color') g.deleteAttribute(a);
    }
    if (disposeBase) baseGeo.dispose();
    fillBakedParts.push(g);
  };
  const bakeFillItems = (baseGeo, items, colorHex) => {
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e4 = new THREE.Euler();
    const p4 = new THREE.Vector3();
    const s4 = new THREE.Vector3();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      p4.set(it.x, it.y, it.z);
      e4.set(it.rx || 0, it.ry || 0, it.rz || 0);
      q4.setFromEuler(e4);
      const sc = it.s ?? 1;
      s4.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc);
      m4.compose(p4, q4, s4);
      bakeFillPart(baseGeo, m4, colorHex, false);
    }
    baseGeo.dispose();
  };
  let oldSluiceIm = null;
  let oldCageRef = null;

  // Shared materials (roughness calibrated 0.65-0.92 for wood/stone/salt)
  const woodMat = mats.wood || new THREE.MeshStandardMaterial({ color: 0x6f5138, roughness: 0.85 });
  const stoneMat = mats.basalt || new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.86 });
  const ironMat = mats.darkMetal || new THREE.MeshStandardMaterial({ color: 0x343a44, roughness: 0.58, metalness: 0.6 });
  const saltMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d5, roughness: 0.88, metalness: 0.0 });
  const crystalGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7ce8ff, emissive: 0x22a7d6, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1
  });
  const ironGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf6a94e, emissive: 0xd96b1f, emissiveIntensity: 0.85, roughness: 0.42, metalness: 0.35
  });
  const herbGlowMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4, emissive: 0x18a382, emissiveIntensity: 0.72, roughness: 0.65
  });
  const chestGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfde047, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const canopyRed = new THREE.MeshStandardMaterial({ color: 0x5e2620, roughness: 0.94, side: THREE.DoubleSide });
  const canopyBlue = new THREE.MeshStandardMaterial({ color: 0x2c3b48, roughness: 0.94, side: THREE.DoubleSide });
  const canopyCream = new THREE.MeshStandardMaterial({ color: 0xcabca1, roughness: 0.9, side: THREE.DoubleSide });

  // ============================================================================
  // 1. PROP CLUSTERS EVERY 15–20m (East Boardwalk, Saltledge, N/S Blank Lands)
  // ============================================================================
  const clusterTransforms = [
    // East Saltledge Village (X58..82, Z-22..24 — clear of buildings, shelters & benches!)
    { x: 62.2, z: 15.6, ry: 0.4, s: 1.0 },
    { x: 78, z: 8, ry: -0.9, s: 1.0 },
    { x: 79, z: -5, ry: 1.2, s: 1.05 },
    { x: 69, z: -22, ry: 0.2, s: 0.95 },
    { x: 77, z: -22, ry: -1.6, s: 1.0 },
    { x: 60, z: 17, ry: 2.1, s: 0.96 },
    // East Cliffline Boardwalk & Outer Ridge (Z-19 to Z-86, every 15-18m!)
    { x: 76, z: -26, ry: 0.3, s: 0.95 },
    { x: 87, z: -28, ry: 1.1, s: 1.05 },
    { x: 75.8, z: -42, ry: -0.6, s: 0.92 },
    { x: 88, z: -36, ry: 2.4, s: 1.0 },
    { x: 84, z: -66, ry: 0.8, s: 0.95 },
    { x: 95, z: -62, ry: -1.2, s: 1.08 },
    { x: 76, z: -74, ry: 1.5, s: 0.94 },
    { x: 89, z: -78, ry: 0.1, s: 1.0 },
    { x: 76, z: -92, ry: -0.9, s: 0.96 },
    { x: 75, z: -108, ry: 1.9, s: 0.95 },
    // North & South Blank Lands + West Harbor edge (firmly on level ground!)
    { x: -64, z: -60, ry: 0.7, s: 1.0 },
    { x: -80, z: -72, ry: -0.5, s: 1.05 },
    { x: -82, z: 39, ry: 1.4, s: 1.0 },
    { x: 72, z: 42, ry: -1.1, s: 1.0 },
    { x: -89, z: 13.5, ry: 0.9, s: 0.96 },
    { x: 51.5, z: -114.5, ry: 2.2, s: 0.98 }
  ].map((p) => ({ ...p, y: yOf(p.x, p.z) }));
  clusterTransforms.forEach((c) => {
    addCircleCollider(c.x, c.z, 1.12 * c.s, c.y - 1, c.y + 3.0);
  });

  // Procedural fallback crates/barrels/salt-bags (hidden automatically when GLB loads!)
  const crateItems = [];
  const barrelItems = [];
  const sackItems = [];
  clusterTransforms.forEach((c, idx) => {
    crateItems.push({ x: c.x, y: c.y + 0.42, z: c.z, ry: c.ry, s: 0.9 + (idx % 3) * 0.1 });
    barrelItems.push({ x: c.x + Math.cos(c.ry) * 0.95, y: c.y + 0.48, z: c.z + Math.sin(c.ry) * 0.95, ry: c.ry });
    sackItems.push({ x: c.x - Math.sin(c.ry) * 0.8, y: c.y + 0.28, z: c.z + Math.cos(c.ry) * 0.8, ry: c.ry + 0.5 });
  });
  const procClusterGroup = new THREE.Group();
  const crateIm = makeInst(new THREE.BoxGeometry(0.9, 0.84, 0.9), woodMat, crateItems, true, true);
  const barrelIm = makeInst(new THREE.CylinderGeometry(0.32, 0.30, 0.96, 8), woodMat, barrelItems, true, true);
  const sackIm = makeInst(new THREE.SphereGeometry(0.42, 7, 5), saltMat, sackItems.map((s) => ({ ...s, sy: 0.65 })), false, true);
  [crateIm, barrelIm, sackIm].forEach((m) => m && procClusterGroup.add(m));
  fillRoot.add(procClusterGroup);

  // Trail wind-pennant markers strictly on open highland ridges (removed floating red spheres & duplicate lamps!)
  const flagPoleItems = [];
  const flagClothItems = [];
  const routeMarkers = [
    [82, -21], [90, -34], [90, -68], [46, -116], [-66, -70], [68, 36]
  ];
  routeMarkers.forEach(([x, z]) => {
    const gy = yOf(x, z);
    fillItems.push({ n: 'route_flag', x, y: gy, z, ry: 0.25 });
    flagPoleItems.push({ x, y: gy + 1.8, z });
    flagClothItems.push({ x: x + 0.42, y: gy + 3.05, z, ry: 0.25 });
  });
  bakeFillItems(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 6), flagPoleItems, 0x6f5138);
  bakeFillItems(new THREE.ConeGeometry(0.32, 0.92, 4), flagClothItems.map((f) => ({ ...f, rz: -Math.PI / 2, sz: 0.05 })), 0x4e211c);

  // Upgrade prop clusters with salt_handcart_cluster.glb (1 draw call!)
  if (isOuterDiscEnabled()) {
    coreSwap({
      items: clusterTransforms.map((c) => ({ n: 'cargo_cart', x: c.x, y: c.y, z: c.z, ry: c.ry, s: 0.86 * (c.s ?? 1) })),
      old: [procClusterGroup]
    });
  } else {
    extractPropInstanced('salt_handcart_cluster.glb', { targetMaxHoriz: 2.6, sinkY: 0.02, roughnessMin: 0.72 }).then((asset) => {
      if (!asset) return;
      const im = makeInst(asset.geometry, asset.material, clusterTransforms, false, true);
      if (im) {
        fillRoot.add(im);
        coreSwapInstances(im, (i, s) => ({ n: 'cargo_cart', s: 0.86 * s }));
        procClusterGroup.visible = false;
        onAsyncUpdate?.();
      }
    }).catch(() => {});
  }

  // ============================================================================
  // 2. ROAD VISUALIZATION (Curb Edgings, Milestones, Signposts, Tidal Gauge Pillars)
  // ============================================================================
  const curbItems = [];
  // West/East town stone edging
  for (let x = 58; x <= 84; x += 5) {
    curbItems.push({ x, y: yOf(x, 2) + 0.08, z: 4.5, sx: 3.2, sy: 0.16, sz: 0.28 });
    curbItems.push({ x, y: yOf(x, 2) + 0.08, z: -0.5, sx: 3.2, sy: 0.16, sz: 0.28 });
  }
  // Fen marsh boardwalk (flat across Brine-Mist Fen y≈4m — zero cliff overhang!)
  const fenBridgeItems = [];
  const fenYaw = Math.atan2(-98 - (-84), 168 - 138);
  // Split logs laid across two bearers: every plank a little off, so the track reads as hand-laid
  const fenRun = Math.hypot(14, 30), fenPlanks = Math.floor(fenRun / 0.46);
  for (let k = 0; k <= fenPlanks; k++) {
    const t = k / fenPlanks, bx = -84 - t * 14, bz = 138 + t * 30, r1 = Math.sin(k * 12.9) * 43758.5, j = r1 - Math.floor(r1), r2 = j * 97.3, j2 = r2 - Math.floor(r2);
    fenBridgeItems.push({ x: bx + (j - 0.5) * 0.16, y: yOf(bx, bz) + 0.15 + j2 * 0.03, z: bz, ry: fenYaw + (j2 - 0.5) * 0.07, sx: 2.35 + j * 0.5, sy: 0.09, sz: 0.40 });
  }
  const fenBearers = [];
  for (let k = 0; k < 11; k++) {
    const t = (k + 0.5) / 11, bx = -84 - t * 14, bz = 138 + t * 30;
    for (const side of [-0.85, 0.85]) fenBearers.push({ x: bx + Math.cos(fenYaw) * side, y: yOf(bx, bz) + 0.02, z: bz - Math.sin(fenYaw) * side, ry: fenYaw, sx: 0.2, sy: 0.2, sz: fenRun / 11 + 0.1 });
  }
  for (const c of curbItems) {
    const along = c.sz > c.sx; // the kerb part is 3.2 m long, laid along x
    fillItems.push({ n: 'kerb', x: c.x, y: c.y - 0.06, z: c.z, ry: along ? Math.PI / 2 : 0, s: [Math.max(c.sx, c.sz) / 3.2, 1, 0.85] });
  }
  for (let k = 0; k < 17; k++) {
    const p = (t) => { const x = -84 - t * 14, z = 138 + t * 30; return [x, yOf(x, z) + 0.17, z]; };
    const a = p(k / 17), b = p((k + 1) / 17), run = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let i = 0; i < 2; i++) fillItems.push({ n: 'plank_ramp', x: a[0] + (b[0] - a[0]) * i / 2, y: a[1] + (b[1] - a[1]) * i / 2, z: a[2] + (b[2] - a[2]) * i / 2, ry: fenYaw + Math.sin(k * 5 + i) * 0.03, rx: -Math.atan2(b[1] - a[1], run), s: [1.2 + 0.08 * Math.sin(k * 3 + i * 2), 1, run / 2] });
  }
  bakeFillItems(new THREE.BoxGeometry(1, 1, 1), curbItems, 0x3b424d);
  bakeFillItems(new THREE.BoxGeometry(1, 1, 1), fenBridgeItems, 0x5f4a35);
  bakeFillItems(new THREE.BoxGeometry(1, 1, 1), fenBearers, 0x46372a);

  // Milestones & Direction Signposts
  const milestoneSpecs = [
    { x: 68.2, z: 1.8, msg: '路標：往西為懸索渡口（跨度 116m）｜往北為高架木橋 38m｜往東為採鹽曬場' },
    { x: 74, z: -22, msg: '方向牌：↖ 高架木橋 22m → 北岬錨石站 102m ｜ ↓ 索爾特崖採鹽村 24m' },
    { x: 59.8, z: -34.2, msg: '方向牌：↑ 高架木橋往錨石站 88m / 海閘塔 130m ｜ ↓ 索爾特崖 36m（橋上注意強側風）' },
    { x: 49.5, z: -109.5, msg: '方向牌：↑ 錨石站 11m ｜ ← 海門城牆步道（穿過兩座城樓往西崖牧道；塔內旋梯可下到低潮堤道）' },
    { x: -12, z: -30, msg: '里程碑：白殼鹽灘中段｜↑ 沉潮海閘塔 120m ｜ ↓ 鋼柱潮穴 118m' },
    { x: -78, z: 43.0, msg: '方向牌：↓ 城南農莊與鹽沼觀景臺（由東北方斷崖階梯經白殼鹽灘可抵達鹽沼藥草區）' },
    { x: -8, z: -109, msg: '方向牌：↑ 穿過海門拱道往沉潮海閘塔前庭（Boss 巢穴警告：斷潮重螯・克萊斯）' }
  ];
  const msPostItems = milestoneSpecs.map((s) => ({ x: s.x, y: yOf(s.x, s.z) + 0.65, z: s.z }));
  const msBoardItems = milestoneSpecs.map((s) => ({ x: s.x, y: yOf(s.x, s.z) + 1.4, z: s.z, ry: 0.35 }));
  bakeFillItems(new THREE.BoxGeometry(0.42, 1.3, 0.42), msPostItems, 0x3b424d);
  bakeFillItems(new THREE.BoxGeometry(1.4, 0.48, 0.16), msBoardItems, 0x6f5138);
  milestoneSpecs.forEach((s, i) => {
    const gy = yOf(s.x, s.z);
    fillItems.push({ n: 'signpost', x: s.x, y: gy, z: s.z, ry: 0.35 + i }, { n: 'rocks_small', x: s.x, y: gy - 0.05, z: s.z, ry: i, s: 0.7 });
    addCircleCollider(s.x, s.z, 0.48, gy - 1, gy + 3.0);
    extraInteractables.push({
      id: `sign_${i}`, type: 'story', x: s.x, y: gy, z: s.z, radius: 3.4,
      title: '方向里程碑', text: s.msg,
      label: '[E] 閱讀方向牌'
    });
  });

  // Tidal Gauge Pillars (tidal_gauge_pillar.glb, height 4.2m — placed firmly on level quays, never hanging off cliffs!)
  const gaugeCoords = [
    { x: -59.5, z: -10.5 }, { x: 59.5, z: 13.5 }, { x: 60.5, z: -30 },
    { x: 37, z: -18.5 }, { x: -17, z: -20 }, { x: -12.2, z: 45.5 },
    { x: 3, z: -141 }, { x: 42, z: -112 }
  ].map((p) => ({ ...p, y: yOf(p.x, p.z) }));
  const procGaugeGroup = new THREE.Group();
  const pgPost = makeInst(new THREE.CylinderGeometry(0.28, 0.38, 4.2, 8), stoneMat, gaugeCoords.map((p) => ({ x: p.x, y: p.y + 2.1, z: p.z })), true, true);
  const pgCap = makeInst(new THREE.BoxGeometry(0.85, 0.25, 0.85), mats.bronze || ironMat, gaugeCoords.map((p) => ({ x: p.x, y: p.y + 3.4, z: p.z })), false, false);
  [pgPost, pgCap].forEach((m) => m && procGaugeGroup.add(m));
  fillRoot.add(procGaugeGroup);
  gaugeCoords.forEach((p, i) => {
    addCircleCollider(p.x, p.z, 0.55, p.y - 1, p.y + 5.0);
    extraInteractables.push({
      id: `gauge_${i}`, type: 'tide_gauge', x: p.x, y: p.y, z: p.z, radius: 3.8,
      label: '[E] 檢視潮位刻度柱／校準潮鐘'
    });
  });
  if (isOuterDiscEnabled()) {
    coreSwap({
      items: gaugeCoords.map((p) => ({ n: 'tide_post', x: p.x, y: p.y, z: p.z, ry: 0 })),
      old: [procGaugeGroup]
    });
  } else {
    extractPropInstanced('tidal_gauge_pillar.glb', { targetHeight: 4.2, sinkY: 0.03, roughnessMin: 0.68 }).then((asset) => {
      if (!asset) return;
      const im = makeInst(asset.geometry, asset.material, gaugeCoords, false, true);
      if (im) {
        fillRoot.add(im);
        coreSwapInstances(im, () => ({ n: 'tide_post' }));
        procGaugeGroup.visible = false;
        onAsyncUpdate?.();
      }
    }).catch(() => {});
  }

  // ============================================================================
  // 3. GATHERING NODES (batched InstancedMesh + 1-DC Glow Halo Ring Batch!) & LOOT CHESTS
  // ============================================================================
  const haloCount = MAP_POIS.nodes.length + MAP_POIS.chests.length;
  const haloBatchMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const haloIm = new THREE.InstancedMesh(new THREE.RingGeometry(0.55, 0.88, 16), haloBatchMat, haloCount);
  haloIm.layers.enable(BLOOM_LAYER);
  haloIm.frustumCulled = false;
  fillRoot.add(haloIm);
  const _haloObj = new THREE.Object3D();
  const _haloCol = new THREE.Color();
  let _nextHaloIdx = 0;
  const setHaloState = (idx, x, y, z, scale) => {
    _haloObj.position.set(x, y, z);
    _haloObj.rotation.set(-Math.PI / 2, 0, 0);
    _haloObj.scale.setScalar(scale);
    _haloObj.updateMatrix();
    haloIm.setMatrixAt(idx, _haloObj.matrix);
    haloIm.instanceMatrix.needsUpdate = true;
  };
  const _nodeDummy = new THREE.Object3D();
  let ironNodeIm = null, nodesReplaced = false;
  const ironNodeCoords = [];
  MAP_POIS.nodes.forEach((nd) => {
    const gy = yOf(nd.x, nd.z);
    const holder = new THREE.Group();
    holder.position.set(nd.x, gy, nd.z);
    const isIron = nd.kind === 'sunken_iron' || nd.kind === 'iron_ore';
    const isHerb = nd.kind === 'herb';
    const gMat = isIron ? ironGlowMat : (isHerb ? herbGlowMat : crystalGlowMat);
    const procNode = new THREE.Mesh(
      isHerb ? new THREE.ConeGeometry(0.45, 0.9, 6) : new THREE.OctahedronGeometry(isIron ? 0.68 : 0.56, 0),
      gMat
    );
    procNode.position.y = 0.52;
    holder.add(procNode);
    fillRoot.add(holder);
    const haloIdx = _nextHaloIdx++;
    _haloCol.setHex(isIron ? 0xf59e0b : (isHerb ? 0x34d399 : 0x7dd3fc));
    haloIm.setColorAt(haloIdx, _haloCol);
    setHaloState(haloIdx, nd.x, gy + 0.08, nd.z, 1.0);
    const vis = { holder, procNode, nd, x: nd.x, y: gy, z: nd.z, haloIdx, haloOn: true, ironIdx: -1, scale: 1.0 };
    nodeVisuals.set(nd.id, vis);
    if (isIron || nd.kind === 'salt') {
      vis.ironIdx = ironNodeCoords.length;
      ironNodeCoords.push(vis);
    }
    extraInteractables.push({
      id: nd.id,
      type: 'fill_node',
      nodeDef: nd,
      cooldown: 0,
      x: nd.x, y: gy, z: nd.z,
      radius: 3.8,
      label: `[E] 採集「${nd.label}」`
    });
  });

  if (!isOuterDiscEnabled()) {
    extractPropInstanced('salt_iron_node.glb', { targetMaxHoriz: 1.8, sinkY: 0.02, roughnessMin: 0.45 }).then((asset) => {
      if (!asset || !ironNodeCoords.length || nodesReplaced) return;
      ironNodeIm = new THREE.InstancedMesh(asset.geometry, asset.material, ironNodeCoords.length);
      ironNodeIm.castShadow = false;
      ironNodeIm.receiveShadow = true;
      ironNodeCoords.forEach((it, idx) => {
        _nodeDummy.position.set(it.x, it.y, it.z);
        _nodeDummy.rotation.set(0, idx * 0.9, 0);
        _nodeDummy.scale.setScalar(1.0);
        _nodeDummy.updateMatrix();
        ironNodeIm.setMatrixAt(idx, _nodeDummy.matrix);
        it.procNode.visible = false;
      });
      ironNodeIm.instanceMatrix.needsUpdate = true;
      fillRoot.add(ironNodeIm);
      onAsyncUpdate?.();
    }).catch(() => {});
  }

  // The ore and herb of the parts library; hidden while the tide covers a node.
  const NODE_KIT = { salt: 'ore_salt', shell: 'ore_shell', herb: 'herb_node' };
  coreSwap({
    items: [...nodeVisuals.values()].map((v, i) => ({
      n: NODE_KIT[v.nd.kind] ?? 'ore_iron',
      live: (out) => {
        if (!v.haloOn) return false;
        const s = v.holder.scale.x;
        out.makeRotationY(i * 0.9).scale(_haloObj.scale.set(s, s, s)).setPosition(v.x, v.y, v.z);
        return true;
      }
    })),
    done: () => {
      nodeVisuals.forEach((v) => { v.procNode.visible = false; });
      if (ironNodeIm) { ironNodeIm.removeFromParent(); ironNodeIm.geometry.dispose(); ironNodeIm = null; }
      nodesReplaced = true;
    }
  });

  // 6 Loot Chests (batched 1-DC InstancedMesh salt_loot_chest.glb, width 1.05m)
  const chestHolders = [];
  MAP_POIS.chests.forEach((ch) => {
    const gy = yOf(ch.x, ch.z);
    const holder = new THREE.Group();
    holder.position.set(ch.x, gy, ch.z);
    const procChest = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 0.68), woodMat);
    procChest.position.y = 0.36;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.72), mats.bronze || ironMat);
    band.position.y = 0.56;
    procChest.add(band);
    holder.add(procChest);
    fillRoot.add(holder);
    const haloIdx = _nextHaloIdx++;
    _haloCol.setHex(0xfde047);
    haloIm.setColorAt(haloIdx, _haloCol);
    setHaloState(haloIdx, ch.x, gy + 0.06, ch.z, 1.05);
    chestVisuals.set(ch.id, { holder, procChest, x: ch.x, y: gy, z: ch.z, haloIdx, haloOn: true });
    chestHolders.push({ holder, procChest, x: ch.x, y: gy, z: ch.z, ry: 0 });
    addCircleCollider(ch.x, ch.z, 0.68, gy - 1, gy + 2.0);
    extraInteractables.push({
      id: ch.id, type: 'loot_chest', chestDef: ch,
      x: ch.x, y: gy, z: ch.z, radius: 3.6,
      label: `[E] 開啟寶箱「${ch.name}」`
    });
  });
  if (haloIm.instanceColor) haloIm.instanceColor.needsUpdate = true;

  if (isOuterDiscEnabled()) {
    coreSwap({
      items: chestHolders.map((it) => ({ n: 'chest_shut', x: it.x, y: it.y, z: it.z, ry: it.ry })),
      old: chestHolders.map((it) => it.procChest)
    });
  } else {
    extractPropInstanced('salt_loot_chest.glb', { targetMaxHoriz: 1.05, sinkY: 0.01, roughnessMin: 0.66 }).then((asset) => {
      if (!asset) return;
      const im = makeInst(asset.geometry, asset.material, chestHolders, false, true);
      if (im) {
        fillRoot.add(im);
        chestHolders.forEach((it) => { it.procChest.visible = false; });
        coreSwapInstances(im, () => ({ n: 'chest_shut' }));
        onAsyncUpdate?.();
      }
    }).catch(() => {});
  }

  // ============================================================================
  // 4. STORY VIGNETTES (N/S Blank Lands) & SHELTER TIDE SHRINES (tide_shrine.glb)
  // ============================================================================
  const shrineTargets = MAP_POIS.shrines.map((s) => ({
    ...s,
    px: s.x - s.dir * 1.95,
    py: 20.6,
    pz: s.z - 2.1,
    ry: s.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
    holder: new THREE.Group()
  }));
  const shrineWickItems = [];
  shrineTargets.forEach((sh) => {
    sh.holder.position.set(sh.px, sh.py, sh.pz);
    sh.holder.rotation.y = sh.ry;
    const procSh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 1.4), stoneMat);
    procSh.position.y = 1.1;
    sh.holder.add(procSh);
    sh.proc = procSh;
    fillRoot.add(sh.holder);
    // Small warm wick tucked neatly inside the shrine alcove
    const wx = sh.px + Math.sin(sh.ry) * 0.06;
    const wz = sh.pz + Math.cos(sh.ry) * 0.06;
    shrineWickItems.push({ x: wx, y: sh.py + 1.88, z: wz });
    extraInteractables.push({
      id: `shrine_pray_${sh.id}`, type: 'shrine_refuge', shrineDef: sh,
      x: sh.x, y: sh.py, z: sh.z, radius: 4.5,
      label: `[E] 靠泊「${sh.label}」避潮祈安`
    });
  });
  const shrineWickIm = makeInst(new THREE.SphereGeometry(0.07, 6, 6), mats.lanternGlow || chestGlowMat, shrineWickItems, false, false);
  if (shrineWickIm) {
    shrineWickIm.layers.enable(BLOOM_LAYER);
    fillRoot.add(shrineWickIm);
  }
  if (isOuterDiscEnabled()) {
    coreSwap({
      items: shrineTargets.map((sh) => ({ n: 'shrine', x: sh.px, y: sh.py, z: sh.pz, ry: sh.ry, s: 1.35 })),
      old: [...shrineTargets.map((sh) => sh.proc), shrineWickIm].filter(Boolean)
    });
  } else {
    extractPropInstanced('tide_shrine.glb', { targetHeight: 3.1, sinkY: 0.04, roughnessMin: 0.74 }).then((asset) => {
      if (!asset) return;
      const im = makeInst(
        asset.geometry,
        asset.material,
        shrineTargets.map((sh) => ({ x: sh.px, y: sh.py, z: sh.pz, ry: sh.ry })),
        false,
        true
      );
      if (im) {
        fillRoot.add(im);
        shrineTargets.forEach((sh) => { sh.proc.visible = false; });
        coreSwap({ items: shrineTargets.map((sh) => ({ n: 'shrine', x: sh.px, y: sh.py, z: sh.pz, ry: sh.ry, s: 1.35 })), old: [im, shrineWickIm].filter(Boolean) });
        onAsyncUpdate?.();
      }
    }).catch(() => {});
  }

  // 6 Ruin / Story Vignettes (helper to merge same-material sub-geometries into 1 draw call)
  const mergeParts = (parts) => {
    const prepped = parts.map((p) => {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      g.applyMatrix4(p.mat4);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const a of Object.keys(g.attributes)) {
        if (a !== 'position' && a !== 'normal' && a !== 'uv') g.deleteAttribute(a);
      }
      p.geo.dispose();
      return g;
    });
    const merged = prepped.length === 1 ? prepped[0] : BufferGeometryUtils.mergeGeometries(prepped, false);
    if (prepped.length > 1) prepped.forEach((g) => g.dispose());
    return merged;
  };
  const oldSluiceHolders = [];
  const oldCageHolders = [];
  MAP_POIS.stories.forEach((st) => {
    const gy = yOf(st.x, st.z);
    const holder = new THREE.Group();
    holder.position.set(st.x, gy, st.z);
    if (st.kind === 'old_sluice_gate') {
      const p = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.2, 1.2), stoneMat);
      p.position.y = 2.6;
      holder.add(p);
      oldSluiceHolders.push({ holder, proc: p, x: st.x, y: gy, z: st.z, ry: 0 });
      for (const dx of [-2.2, 0, 2.2]) addCircleCollider(st.x + dx, st.z, 1.35, gy - 1, gy + 6.5);
      for (const [dx, dz, r] of [[-5.0, 0.3, 2.2], [5.1, -0.3, 2.4], [-7.8, -1.6, 1.8], [7.9, 1.2, 1.7], [-5.4, 3.2, 1.2]]) addCircleCollider(st.x + dx, st.z + dz, r, gy - 2, gy + 3.2);
    } else if (st.kind === 'cable_cage_old') {
      const p = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.2), ironMat);
      p.position.y = 1.3;
      p.rotation.z = 0.28;
      p.rotation.x = 0.16;
      holder.add(p);
      oldCageHolders.push({ holder, proc: p });
      qaRoots.push(holder);
      addCircleCollider(st.x, st.z, 1.5, gy - 1, gy + 4.0);
    } else if (st.kind === 'salt_miner_shelter') {
      town.place('shelter', { x: st.x, y: gy, z: st.z, s: 0.9 });
    } else if (st.kind === 'salt_cart') {
      fillItems.push({ n: 'cart_empty', x: st.x, y: gy + 0.10, z: st.z, ry: 0.4, rz: 0.34 }, { n: 'salt_pile_small', x: st.x - 1.2, y: gy, z: st.z + 0.4 }, { n: 'sack_salt', x: st.x + 0.4, y: gy, z: st.z + 1.6 });
      const worldOff = new THREE.Matrix4().makeTranslation(st.x, gy, st.z);
      bakeFillPart(
        new THREE.BoxGeometry(2.4, 0.4, 1.4),
        new THREE.Matrix4().multiplyMatrices(worldOff, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.72, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0.4, 0.48)), new THREE.Vector3(1, 1, 1))),
        0x6f5138
      );
      bakeFillPart(
        new THREE.TorusGeometry(0.55, 0.09, 6, 12),
        new THREE.Matrix4().multiplyMatrices(worldOff, new THREE.Matrix4().makeTranslation(0.8, 0.55, 0.9)),
        0x6f5138
      );
      bakeFillPart(
        new THREE.ConeGeometry(1.1, 0.55, 7),
        new THREE.Matrix4().multiplyMatrices(worldOff, new THREE.Matrix4().makeTranslation(-1.1, 0.25, 0.3)),
        0xe6e1d5
      );
      qaRoots.push(holder);
      addCircleCollider(st.x, st.z, 1.3, gy - 1, gy + 2.5);
    } else if (st.kind === 'shipwreck') {
      fillItems.push({ n: 'wreck', x: st.x, y: gy - 0.2, z: st.z, ry: 1.2, s: 0.52 });
      const worldOff = new THREE.Matrix4().makeTranslation(st.x, gy, st.z);
      for (let i = 0; i < 6; i++) {
        bakeFillPart(
          new THREE.TorusGeometry(2.1 - Math.abs(i - 2.5) * 0.25, 0.14, 6, 12, Math.PI * 0.92),
          new THREE.Matrix4().multiplyMatrices(worldOff, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.15, (i - 2.5) * 1.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI * 0.04)), new THREE.Vector3(1, 1, 1))),
          0x6f5138
        );
      }
      bakeFillPart(
        new THREE.BoxGeometry(0.35, 0.32, 7.2),
        new THREE.Matrix4().multiplyMatrices(worldOff, new THREE.Matrix4().makeTranslation(0, 0.14, 0)),
        0x6f5138
      );
      qaRoots.push(holder);
      addCircleCollider(st.x, st.z, 2.2, gy - 1, gy + 3.5);
    }
    fillRoot.add(holder);
    extraInteractables.push({
      id: st.id, type: 'story', title: st.title, text: st.text,
      x: st.x, y: gy, z: st.z, radius: 5.0,
      label: `[E] 調查「${st.title}」`
    });
  });

  if (isOuterDiscEnabled()) {
    coreSwap({
      items: oldSluiceHolders.flatMap((it, k) => [
        { n: 's_sluicegate', x: it.x, y: it.y - 0.1, z: it.z, s: 0.46 },
        ...[[-5.0, 0.3, 2.9, 'boulder_dark'], [5.1, -0.3, 3.2, 'boulder_dark'], [-7.8, -1.6, 0.95, 'basalt_a'], [7.9, 1.2, 0.9, 'basalt_b'], [-5.4, 3.2, 1.6, 'boulder_dark'], [4.2, 3.2, 1.6, 'rocks_small']]
          .map(([dx, dz, s, n], i) => ({ n, x: it.x + dx, y: yOf(it.x + dx, it.z + dz) - 0.15, z: it.z + dz, ry: i * 1.7 + k, s }))
      ]),
      old: oldSluiceHolders.map((it) => it.proc)
    });
    oldCageHolders.forEach((it) => {
      coreSwap({
        items: [{ n: 'gondola', x: it.holder.position.x, y: it.holder.position.y + 3.55, z: it.holder.position.z, ry: 0.5, rx: 0.16, rz: 0.24, s: 1.05 }],
        old: [it.holder]
      });
    });
  } else {
    extractPropInstanced('old_sluice_gate.glb', { targetHeight: 6.5, sinkY: 0.08, roughnessMin: 0.68 }).then((asset) => {
      if (!asset) return;
      const im = makeInst(asset.geometry, asset.material, oldSluiceHolders.map((it) => ({ x: it.x, y: it.y, z: it.z, ry: it.ry })), false, true);
      if (im) {
        oldSluiceIm = im;
        coreSwap({ items: oldSluiceHolders.flatMap((it, k) => [
            { n: 's_sluicegate', x: it.x, y: it.y - 0.1, z: it.z, s: 0.46 },
            // The gate is wedged in a cleft: rock rises on both sides of the piers.
            ...[[-5.0, 0.3, 2.9, 'boulder_dark'], [5.1, -0.3, 3.2, 'boulder_dark'], [-7.8, -1.6, 0.95, 'basalt_a'], [7.9, 1.2, 0.9, 'basalt_b'], [-5.4, 3.2, 1.6, 'boulder_dark'], [4.2, 3.2, 1.6, 'rocks_small']]
              .map(([dx, dz, s, n], i) => ({ n, x: it.x + dx, y: yOf(it.x + dx, it.z + dz) - 0.15, z: it.z + dz, ry: i * 1.7 + k, s }))
          ]), old: [im], done: () => { oldSluiceIm = null; } });
        fillRoot.add(im);
        oldSluiceHolders.forEach((it) => { it.proc.visible = false; });
        onAsyncUpdate?.();
      }
    }).catch(() => {});
    loadPropGlb('cable_cage_old.glb', { targetHeight: 3.2, sinkY: 0.05, roughnessMin: 0.66 }).then((res) => {
      if (!res) return;
      oldCageHolders.forEach((it, idx) => {
        const m = idx === 0 ? res.group : res.group.clone(true);
        m.position.y = 0.88; // firmly seated on sloped hillside with zero grounding violation
        m.rotation.set(0.10, 0.5, 0.16); // tilted snapped ruin!
        it.holder.add(m);
        it.holder.remove(it.proc);
        if (idx === 0) oldCageRef = it.holder;
        coreSwap({ items: [{ n: 'gondola', x: it.holder.position.x, y: it.holder.position.y + 3.55, z: it.holder.position.z, ry: 0.5, rx: 0.16, rz: 0.24, s: 1.05 }], old: [it.holder], done: () => { oldCageRef = null; } });
      });
      onAsyncUpdate?.();
    }).catch(() => {});
  }

  // ============================================================================
  // 5. EAST SALTLEDGE VILLAGE FACILITIES (Market, Rest Shelter, Repair Bench, Ferry Shed)
  // ============================================================================
  const addFacilityShelter = (x, z, ry) => town.place('shelter', { x, y: yOf(x, z), z, ry, s: 0.8 });
  addFacilityShelter(64.5, -18.5, 0.25); // Rest / Save Shelter (clear of Saltledge houses & bench shelter!)
  addFacilityShelter(62.5, -9.5, Math.PI * 0.5); // East Ferry Waiting Shed (clear of Cableway pier & Torren!)


  // Repair Bench (Salt Market Stall uses the unified nordic_market_pavilion.glb at (66, -3.5) — zero duplicate stall!)
  const repY = yOf(75, -2);
  town.place('workbench', { x: 75, y: repY, z: -2 });

  // Facility interactions
  extraInteractables.push(
    { id: 'fac_market', type: 'village_market', x: 66, y: yOf(66, -3.5), z: -3.5, radius: 4.5, label: '[E] 逛「索爾特崖鹽市集」快速補給' },
    { id: 'fac_rest', type: 'village_rest', x: 64.5, y: yOf(64.5, -18.5), z: -18.5, radius: 4.6, label: '[E] 在「鹽工休息棚」休息回血並存檔' },
    { id: 'fac_repair', type: 'village_repair', x: 75, y: yOf(75, -2), z: -2, radius: 4.2, label: '[E] 修理補給台（免費磨刃回滿耐久）' },
    { id: 'fac_ferry', type: 'ferry_schedule', x: 62.5, y: yOf(62.5, -9.5), z: -9.5, radius: 4.5, label: '[E] 查看東岸渡口候船班次表' },
    { id: 'lookout_mid', type: 'story', title: '峽谷中段觀測樁', text: '距西岸布萊恩港約 70m、距北端沉潮海閘塔約 84m。注意腳下濕鹽苔石道極滑，急漲前請向東西避潮石龕靠攏。', x: -18, y: yOf(-18, -68), z: -68, radius: 4.2, label: '[E] 觀測峽谷中段潮線指引' },
    { id: 'lookout_bw', type: 'story', title: '高架木橋頭觀景台', text: '由此向北可遠眺錨石站營火、海門要塞與後方的沉潮海閘塔。木橋跨過海蝕凹洞，受強側風影響，下方灘地只在低潮時露出通行窗。', x: 57.6, y: yOf(57.6, -40.6), z: -40.6, radius: 4.2, label: '[E] 眺望鹽峽全景與指引' },
    { id: 'lookout_gate', type: 'story', title: '海門要塞・城牆步道', text: '腳下就是海門拱道，低潮時堤道從這裡穿過去。往北看得到沉潮海閘塔，往南是整條鹽峽、兩岸棧道與懸索吊籠。東端直通錨石站，西端的岩中石階通往西崖牧道。', x: 1.5, y: 22.0, z: -116.6, radius: 2.6, label: '[E] 從城牆上眺望鹽峽' },
    { id: 'boss_brief', type: 'story', title: '克萊斯戰前觀測點', text: '【戰前情報】守層 Boss「斷潮重螯・克萊斯」會把整座石閘廳打垮。引牠撞上完好的石柱，牠會跌倒露出破綻；海閘決堤後躲在石柱背面避浪；地板塌進潮井後牠會蛻殼，動作更快，但也更怕痛！', x: 4.5, y: yOf(4.5, -146), z: -146, radius: 4.6, label: '[E] 檢視克萊斯戰前情報' }
  );

  // ============================================================================
  // 6. EAST VILLAGERS (2 non-quest NPCs) & PATROLLING SALT WORKER / GUARD
  //    Upgraded with CC BY-SA 4.0 shared library NPC GLBs (../../shared/models/npcs/)
  // ============================================================================
  const SHARED_NPC_BASE = '../../shared/models/npcs/';
  const villagerDefs = [
    { id: 'marin', name: '老鹽婦・瑪琳', sub: 'SALT MARKET VENDOR', x: 67.5, z: -0.6, rotY: 2.3, coat: 0x7c4f3d, trim: 0xe6d5b8, hair: 0xc2c8d1, hat: true,
      glb: 'npc_female_blacksmith_classic.glb', height: 1.64, role: 'npc_female',
      line: '「索爾特崖曬出的粗鹽比主城便宜三成。想買煙燻魚排或鹽漬餌筐，直接點市集攤位就行啦！」' },
    { id: 'torren', name: '候船管理員・托倫', sub: 'FERRY STATION MASTER', x: 60.5, z: -5.2, rotY: -1.6, coat: 0x2c475a, trim: 0xf5b041, hair: 0x4b3d30, hat: false,
      glb: 'npc_potion_crystal_merchant.glb', height: 1.70, role: 'npc_male',
      line: '「吊籠跨過眼前這 116 公尺峽口只要十幾秒，不過陣風超過 14 m/s 瑪爾塔那頭就會拉紅旗停駛。」' }
  ];
  villagerDefs.forEach((v) => {
    const gy = yOf(v.x, v.z);
    const holder = new THREE.Group();
    holder.position.set(v.x, gy, v.z);
    holder.rotation.y = v.rotY;
    const procBody = buildTinyVillagerMesh(v.coat, v.trim, v.hair, v.hat);
    holder.add(procBody);
    const nameplate = makeFloatingLabel(v.name, v.sub, '#34e0a1');
    nameplate.scale.set(2.3, 0.58, 1);
    nameplate.position.set(0, 2.15, 0);
    holder.add(nameplate);
    fillRoot.add(holder);
    const inter = {
      id: `npc_extra_${v.id}`, type: 'villager_talk', name: v.name, text: v.line,
      x: v.x, y: gy, z: v.z, radius: 4.0,
      label: `[E] 與「${v.name}」交談`
    };
    const entry = { def: { id: v.id, name: v.name, x: v.x, z: v.z }, homeX: v.x, homeZ: v.z, rotY: v.rotY, mesh: holder, procBody, nameplate, y: gy, rig: null, interactable: inter, _radius: 0.35 };
    extraNpcs.push(entry);
    extraInteractables.push(inter);
    loadNpcModel(npcUrl(`${SHARED_NPC_BASE}${v.glb}`), {
      targetHeight: v.height,
      role: v.role,
      enableAutoRig: true
    }).then((rig) => {
      if (!rig?.group) return;
      decimateHeavyRig(rig.group);
      rig.group.traverse?.((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      const pPos = engine?.playerPos;
      const near = !!pPos && ((pPos.x - entry.def.x) ** 2 + (pPos.z - entry.def.z) ** 2) <= 12 * 12;
      rig.group.visible = near;
      procBody.visible = !near;
      holder.add(rig.group);
      entry.rig = rig;
      rig.updatePose?.({ speed: 0, walkPhase: 0, time: 0, combatReady: false });
      onAsyncUpdate?.();
    }).catch(() => {});
  });

  // Fixed-loop walking patrols (1 East salt worker, 1 West harbor guard)
  const addPatrol = (pts, coat, trim, hair, speed, glb, height, role) => {
    const holder = new THREE.Group();
    const gy = yOf(pts[0][0], pts[0][1]);
    holder.position.set(pts[0][0], gy, pts[0][1]);
    const procBody = buildTinyVillagerMesh(coat, trim, hair, false);
    holder.add(procBody);
    fillRoot.add(holder);
    const entry = { mesh: holder, procBody, rig: null, pts, curIdx: 0, speed, walkPhase: 0, pos: new THREE.Vector3(pts[0][0], gy, pts[0][1]) };
    patrols.push(entry);
    if (glb) {
      loadNpcModel(npcUrl(`${SHARED_NPC_BASE}${glb}`), {
        targetHeight: height,
        role,
        enableAutoRig: true
      }).then((rig) => {
        if (!rig?.group) return;
        decimateHeavyRig(rig.group);
        rig.group.traverse?.((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        const pPos = engine?.playerPos;
        const near = !!pPos && ((pPos.x - entry.pos.x) ** 2 + (pPos.z - entry.pos.z) ** 2) <= 12 * 12;
        rig.group.visible = near;
        procBody.visible = !near;
        holder.add(rig.group);
        entry.rig = rig;
        rig.updatePose?.({ speed: 0.48, walkPhase: 0, time: 0, combatReady: false });
        onAsyncUpdate?.();
      }).catch(() => {});
    }
  };
  addPatrol([[70.5, 9.5], [78.5, 8.5], [78.5, -5.5], [72.5, -7.2], [69.5, 1.5]], 0x6c6852, 0xe8e0cc, 0x3b2f24, 1.05, 'npc_intel_ranger.glb', 1.70, 'npc_male');
  addPatrol([[-91.5, 8.0], [-76.0, 8.0], [-76.0, -13.2], [-91.5, -13.2]], 0x263849, 0xd4a359, 0x2b2b2e, 1.12, 'npc_town_gate_guard.glb', 1.80, 'npc_male');

  // ============================================================================
  // 7. LANDSCAPE LAYERS (Salt-Pan Grid, Specular Puddles, Sea-Stacks, Boss Claw Marks & Salt Pillars, Horizon Silhouettes)
  // ============================================================================
  // Salt-pan grid decal overlay on East village terrace & low-tide salt flat (feathered edges!)
  const gridTex = makeSaltPanGridTexture();
  const gridMat = new THREE.MeshStandardMaterial({
    map: gridTex, roughness: 0.90, metalness: 0.0, transparent: true, opacity: 0.44, depthWrite: false
  });
  const eastPan = new THREE.Mesh(new THREE.PlaneGeometry(18, 28), gridMat);
  eastPan.rotation.x = -Math.PI / 2;
  eastPan.position.set(86, 28.08, 0);
  fillRoot.add(eastPan);
  // Tide pools are real hollows in the gorge floor (gorgeSeabed), filled by the water surface itself.

  // Weathered coastal basalt rock outcrops (replaced pale marshmallow blobs with Blender basalt_reef_cluster.glb!)
  const outcropSpecs = [
    [-82, -96, 1.4], [-96, -64, 1.5], [104, -44, 1.4], [108, -88, 1.6],
    [98, 36, 1.4], [92, 66, 1.5], [-76, 80, 1.3], [28, -98, 1.1], [-28, -110, 1.3]
  ].map(([x, z, s], i) => {
    const gy = getFloor15Height(x, z);
    addCircleCollider(x, z, 1.45 * s, gy - 1, gy + 4.5);
    return { x, y: gy - 0.18, z, sx: s * 1.35, sy: s * 1.35, sz: s * 1.35, ry: i * 0.9 };
  });
  if (isOuterDiscEnabled()) {
    coreSwap({
      items: outcropSpecs.map((o, i) => ({ n: i % 2 ? 'basalt_b' : 'basalt_a', x: o.x, y: o.y + 0.1, z: o.z, ry: o.ry, s: o.sx * 0.72 }))
    });
  } else {
    extractFloor15InstancedModel('basalt_reef_cluster.glb', {
      targetHeight: 2.2,
      sinkY: 0.14,
      envMapIntensity: 0.90,
      roughnessScale: 1.05
    }).then((asset) => {
      if (!asset) return;
      dressAsGorgeRock(asset.material);
      const outcropIm = makeInst(asset.geometry, asset.material, outcropSpecs, false, true);
      if (outcropIm) {
        fillRoot.add(outcropIm);
        coreSwapInstances(outcropIm, (i, s) => ({ n: i % 2 ? 'basalt_b' : 'basalt_a', s: s * 0.72, dy: 0.1 }));
        onAsyncUpdate?.();
      }
    }).catch(() => {});
  }

  // Boss Approach Narrative: Giant Claw Marks (1 InstancedMesh) + Salt Pillar Arena Boundary (Z-135..-172)
  const clawTex = makeClawMarkTexture();
  const clawMat = new THREE.MeshBasicMaterial({ map: clawTex, transparent: true, opacity: 0.86, depthWrite: false });
  const clawItems = [
    { x: -3.2, z: -138, rz: 0.3 }, { x: 2.8, z: -145, rz: -0.25 },
    { x: -2.0, z: -152, rz: 0.15 }, { x: 3.4, z: -157, rz: -0.4 }
  ].map((c) => ({ x: c.x, y: getFloor15Height(c.x, c.z) + 0.12, z: c.z, rx: -Math.PI / 2, rz: c.rz }));
  const clawIm = makeInst(new THREE.PlaneGeometry(5.6, 2.8), clawMat, clawItems, false, false);
  if (clawIm) fillRoot.add(clawIm);
  for (const [bx, bz, h] of SALT_PILLARS) { // the columns themselves are part of the gorge rock mesh
    const gy = getFloor15Height(bx, bz);
    addCircleCollider(bx, bz, 1.35, gy - 1, gy + h + 1.5);
  }
  if (fillBakedParts.length) {
    const mergedFillGeo = BufferGeometryUtils.mergeGeometries(fillBakedParts, false);
    fillBakedParts.forEach((g) => g.dispose());
    const fillStaticMesh = new THREE.Mesh(
      mergedFillGeo,
      mats.prop
    );
    fillStaticMesh.name = 'fillStaticMesh';
    fillStaticMesh.castShadow = false;
    fillStaticMesh.receiveShadow = true;
    fillRoot.add(fillStaticMesh);
    coreSwap({ items: fillItems, old: [fillStaticMesh] });
  }

  // (Removed obsolete pre-expansion untextured placeholder silhouette towers at ±160m; real outer districts & lighthouses now occupy R=140..320m!)

  const _fillGait = {};
  const _walkersBuf = [];
  const isFillWalkable = (x, y, z, r = 0.35) => {
    const h = yOf(x, z);
    if (!Number.isFinite(h) || Math.abs(h - y) > 0.65 || h < (engine?.waterY ?? 0.2) + 0.25) return null;
    if (engine?._resolveHorizontalColliders) {
      const res = engine._resolveHorizontalColliders(x, z, h, Math.max(0.32, r), false);
      if (Math.hypot(res.x - x, res.z - z) > 0.08) return null;
    }
    return h;
  };
  const buildValidatedLoop = (id, rawPts, homeX, homeY, homeZ, speed, maxDist = 28) => {
    const snapped = [];
    for (let i = 0; i < rawPts.length; i++) {
      const wp = rawPts[i];
      const wx = Array.isArray(wp) ? wp[0] : wp.x;
      const wz = Array.isArray(wp) ? wp[1] : wp.z;
      const h = isFillWalkable(wx, homeY, wz, 0.35);
      const spot = (h !== null && Math.abs(h - homeY) < 1.8)
        ? { x: wx, y: h, z: wz }
        : findStandingSpotNear(wx, wz, homeX, homeY, homeZ, 0.85, maxDist, 0.35, isFillWalkable);
      if (spot) {
        snapped.push({
          x: spot.x, y: spot.y, z: spot.z,
          dwell: Array.isArray(wp) ? 2.5 : (wp.dwell ?? 8),
          dwellMax: Array.isArray(wp) ? 5.0 : ((wp.dwell ?? 8) + 4),
          lookAt: Array.isArray(wp) ? null : (wp.lookAt || null),
          clip: 'Idle'
        });
      }
    }
    if (snapped.length < 2) return null;
    const verified = [snapped[0]];
    for (let i = 1; i < snapped.length; i++) {
      const prev = verified[verified.length - 1], cur = snapped[i];
      const leg = findLocalPath(prev.x, prev.y, prev.z, cur.x, cur.z, homeX, prev.y, homeZ, maxDist, 0.35, isFillWalkable);
      if (!leg || !leg.length) continue;
      for (let k = 0; k < leg.length - 1; k++) verified.push({ x: leg[k].x, y: leg[k].y, z: leg[k].z, dwell: 0, dwellMax: 0, clip: 'Walk' });
      const lp = leg[leg.length - 1];
      verified.push({ ...cur, x: lp.x, y: lp.y, z: lp.z });
    }
    let canLoop = verified.length >= 3;
    if (canLoop) {
      const last = verified[verified.length - 1], first = verified[0];
      const close = findLocalPath(last.x, last.y, last.z, first.x, first.z, homeX, last.y, homeZ, maxDist, 0.35, isFillWalkable);
      if (close && close.length > 0) {
        for (let k = 0; k < close.length - 1; k++) verified.push({ x: close[k].x, y: close[k].y, z: close[k].z, dwell: 0, dwellMax: 0, clip: 'Walk' });
      } else canLoop = false;
    }
    return buildRoute({ id, waypoints: verified, loop: canLoop, speed, cornerRadius: 1.1 });
  };
  const FILL_OUTER_SKIP_SQ = 520 * 520;

  const update = (dt, elapsed, waterY, state, playerPos = null, camPos = null) => {
    if (fillRoot.userData._walkersInit) {
      if (!fillRoot.visible) return;
      if (playerPos && (playerPos.x * playerPos.x + playerPos.z * playerPos.z) > FILL_OUTER_SKIP_SQ &&
          (!camPos || (camPos.x * camPos.x + camPos.z * camPos.z) > FILL_OUTER_SKIP_SQ)) {
        return;
      }
    }
    // Pulse batched glowing halo ring material (1 uniform write!)
    haloBatchMat.opacity = 0.38 + 0.28 * Math.sin(elapsed * 3.4);
    // Sync opened chests & low-tide sunken iron visibility cleanly via instanced scale
    if (state?.openedChests) {
      chestVisuals.forEach((v, id) => {
        const want = !state.openedChests[id];
        if (v.haloOn !== want) {
          v.haloOn = want;
          setHaloState(v.haloIdx, v.x, v.y + 0.06, v.z, want ? 1.05 : 0.0);
        }
      });
    }
    let ironDirty = false;
    const eye = camPos || playerPos;
    nodeVisuals.forEach((v) => {
      const exposed = !v.nd.lowTideOnly || waterY <= 1.65;
      const targetScale = exposed ? v.holder.scale.x : 0.0;
      v.holder.visible = exposed && (!eye || (eye.x - v.x) ** 2 + (eye.z - v.z) ** 2 < 65 * 65);
      if (v.haloOn !== exposed) {
        v.haloOn = exposed;
        setHaloState(v.haloIdx, v.x, v.y + 0.08, v.z, exposed ? 1.0 : 0.0);
      }
      if (ironNodeIm && v.ironIdx >= 0 && Math.abs(v.scale - targetScale) > 0.01) {
        v.scale = targetScale;
        _nodeDummy.position.set(v.x, v.y, v.z);
        _nodeDummy.rotation.set(0, v.ironIdx * 0.9, 0);
        _nodeDummy.scale.setScalar(targetScale);
        _nodeDummy.updateMatrix();
        ironNodeIm.setMatrixAt(v.ironIdx, _nodeDummy.matrix);
        ironDirty = true;
      }
    });
    if (ironDirty && ironNodeIm) ironNodeIm.instanceMatrix.needsUpdate = true;
    const isHighOrbit = !!camPos && camPos.y > 160;
    const cullSq = 85 * 85;
    // Distance-cull region-specific fill meshes beyond 155m from camPos (show all in high orbit)
    const regCullSq = 155 * 155;
    const nearCam = (tx, tz) => {
      if (isHighOrbit || !camPos) return true;
      const dx = camPos.x - tx;
      const dz = camPos.z - tz;
      return (dx * dx + dz * dz) <= regCullSq;
    };
    eastPan.visible = nearCam(86, 0);
    if (clawIm) clawIm.visible = nearCam(0, -148);
    if (oldSluiceIm) oldSluiceIm.visible = nearCam(0, 0);
    if (oldCageRef) oldCageRef.visible = nearCam(-64, -96);
    if (!fillRoot.userData._walkersInit) {
      fillRoot.userData._walkersInit = true;
      const villagerRoutes = {
        marin: [
          { x: 67.5, z: -0.6, lookAt: [66, -3.5], dwell: 9 },
          { x: 65.2, z: 2.2, lookAt: [64, 6.5], dwell: 8 },
          { x: 63.4, z: -0.6, lookAt: [66, -3.5], dwell: 9 },
          { x: 67.6, z: -2.2, lookAt: [66, -3.5], dwell: 8 }
        ],
        torren: [
          { x: 60.5, z: -5.2, lookAt: [48.5, 0], dwell: 9 },
          { x: 62.6, z: -8.8, lookAt: [62.5, -9.5], dwell: 9 },
          { x: 61.5, z: -1.8, lookAt: [66, -3.5], dwell: 8 },
          { x: 58.6, z: -3.2, lookAt: [48.5, 0], dwell: 8 }
        ]
      };
      for (let i = 0; i < extraNpcs.length; i++) {
        const n = extraNpcs[i];
        const raw = villagerRoutes[n.def.id];
        const route = raw ? buildValidatedLoop(`fill:${n.def.id}`, raw, n.homeX, n.y, n.homeZ, 0.86, 16) : null;
        const ws = createWalkerState({
          id: `fill:${n.def.id}`, group: 'fill',
          x: n.def.x, y: n.y, z: n.def.z, yaw: n.rotY || 0,
          r: 0.35, priority: route ? PRIO.WALKER : PRIO.STATIONARY,
          route, stationary: !route, startPhase: 0
        });
        ws.dwell = i * 1.5;
        ws.lastStopIdx = 0;
        ws._host = n;
        ws._isNamed = true;
        n._walkState = ws;
        n._walkRouted = Boolean(route);
        if (route) {
          n.def.x = ws.x; n.def.z = ws.z; n.y = ws.y;
          n.mesh.position.set(ws.x, ws.y, ws.z);
        }
      }
      for (let i = 0; i < patrols.length; i++) {
        const p = patrols[i];
        const cx = p.pts.reduce((s, q) => s + q[0], 0) / p.pts.length;
        const cz = p.pts.reduce((s, q) => s + q[1], 0) / p.pts.length;
        const route = buildValidatedLoop(`fill:patrol_${i}`, p.pts, cx, p.pos.y, cz, p.speed, 32);
        const ws = createWalkerState({
          id: `fill:patrol_${i}`, group: 'fill',
          x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: 0,
          r: 0.35, priority: PRIO.WALKER,
          route, stationary: !route, startPhase: 0
        });
        ws.lastStopIdx = 0;
        ws._host = p;
        p._walkState = ws;
        p._walkRouted = Boolean(route);
        p._radius = 0.35;
        if (route) {
          p.pos.set(ws.x, ws.y, ws.z);
          p.mesh.position.copy(p.pos);
        }
      }
    }

    const reg = engine?.npcRegistry || null;
    const isFast = engine?.qualityMode === 'fast';
    const talkingId = engine?.talkingNpcId || null;
    const rigLodSq = 12 * 12;
    const talkLodSq = 18 * 18;
    const camOnlyLod = engine?.camMode === 'qa' || engine?.camMode === 'orbit';
    const mw = engine?.camera?.matrixWorldInverse?.elements || null;
    let camFwdX = 0, camFwdZ = 0, hasCone = false;
    if (mw) {
      const fx = -mw[2], fz = -mw[10], fl = Math.hypot(fx, fz);
      if (fl > 0.2) { camFwdX = fx / fl; camFwdZ = fz / fl; hasCone = true; }
    }

    // Update East Saltledge shared-GLB villagers (Marin & Torren) with npc-walk.js + avoidance + 12m/camera-cone proxy LOD
    for (let i = 0; i < extraNpcs.length; i++) {
      const n = extraNpcs[i];
      const ws = n._walkState;
      let vis = true;
      let dSq = 0;
      let bestDSq = 0;
      let inCone = true;
      const isTalking = talkingId === `villager:${n.def.id}` || talkingId === n.def.id;
      if (playerPos && !isHighOrbit) {
        const dx = playerPos.x - n.def.x;
        const dz = playerPos.z - n.def.z;
        dSq = dx * dx + dz * dz;
        bestDSq = dSq;
        if (camPos) {
          const cdx = n.def.x - camPos.x;
          const cdz = n.def.z - camPos.z;
          const camDSq = cdx * cdx + cdz * cdz;
          bestDSq = camOnlyLod ? camDSq : Math.min(dSq, camDSq);
          if (hasCone && camDSq > 16) {
            inCone = (cdx * camFwdX + cdz * camFwdZ) >= -0.25 * Math.sqrt(camDSq);
          }
        }
        vis = bestDSq <= cullSq;
      }
      if (ws) {
        if (isFast && playerPos && dSq > 75 * 75) {
          if (ws.actor) ws.actor.active = false;
        } else {
          stepWalker(ws, dt, {
            registry: reg,
            isWalkable: isFillWalkable,
            playerPos,
            talkingToPlayer: isTalking,
            stopNearPlayerDist: 0,
            coarse: !vis
          });
          n.def.x = ws.x; n.def.z = ws.z; n.y = ws.y;
          n.mesh.position.set(ws.x, ws.y, ws.z);
          n.mesh.rotation.y = ws.yaw;
          if (n.interactable) { n.interactable.x = ws.x; n.interactable.y = ws.y; n.interactable.z = ws.z; }
          n._walkMoving = ws.wantMove && ws.speed > 0.08;
          n._walkWaiting = ws.dwell > 0 || ws.interacting || isTalking;
          n._clip = ws.clip;
          n._interactId = ws.actor?.interactId || null;
        }
      }
      n.mesh.visible = vis;
      if (n.nameplate) n.nameplate.visible = vis && !isHighOrbit && bestDSq <= 36 * 36;
      const showRig = vis && inCone && Boolean(n.rig?.group) && !isHighOrbit && bestDSq <= (isTalking ? talkLodSq : rigLodSq);
      if (n.rig?.group) n.rig.group.visible = showRig;
      if (n.procBody) n.procBody.visible = vis && !showRig;
      if (vis) {
        const moving = Boolean(n._walkMoving);
        if (showRig && n.rig?.updatePose) {
          const g = gaitFor(moving ? ws.speed : 0, 1.67, _fillGait);
          n._walkPhase = (n._walkPhase || 0) + dt * g.rate;
          n._stride = (n._stride || 0) + (g.blend - (n._stride || 0)) * Math.min(1, dt * 9);
          n.rig.updatePose({ speed: n._stride, walkPhase: n._walkPhase || 0, time: elapsed + i * 1.3, combatReady: false });
        } else if (n.procBody?.userData?.legs) {
          const legs = n.procBody.userData.legs;
          const swing = moving ? Math.sin(elapsed * 7.0 + i) * 0.32 : 0;
          legs[0].rotation.x = swing;
          legs[1].rotation.x = -swing;
        }
      }
    }
    // Update patrolling salt worker & harbor guard with npc-walk.js + avoidance + 12m/camera-cone proxy LOD
    for (let i = 0; i < patrols.length; i++) {
      const p = patrols[i];
      const ws = p._walkState;
      let vis = true;
      let dSq = 0;
      let bestDSq = 0;
      let inCone = true;
      if (playerPos && !isHighOrbit) {
        const px = playerPos.x - p.pos.x;
        const pz = playerPos.z - p.pos.z;
        dSq = px * px + pz * pz;
        bestDSq = dSq;
        if (camPos) {
          const cdx = p.pos.x - camPos.x;
          const cdz = p.pos.z - camPos.z;
          const camDSq = cdx * cdx + cdz * cdz;
          bestDSq = camOnlyLod ? camDSq : Math.min(dSq, camDSq);
          if (hasCone && camDSq > 16) {
            inCone = (cdx * camFwdX + cdz * camFwdZ) >= -0.25 * Math.sqrt(camDSq);
          }
        }
        vis = bestDSq <= cullSq;
      }
      if (ws) {
        if (isFast && playerPos && dSq > 75 * 75) {
          if (ws.actor) ws.actor.active = false;
        } else {
          stepWalker(ws, dt, {
            registry: reg,
            isWalkable: isFillWalkable,
            playerPos,
            talkingToPlayer: false,
            stopNearPlayerDist: 0,
            coarse: !vis
          });
          p.pos.set(ws.x, ws.y, ws.z);
          p.mesh.position.copy(p.pos);
          p.mesh.rotation.y = ws.yaw;
          p._walkMoving = ws.wantMove && ws.speed > 0.08;
          p._walkWaiting = ws.dwell > 0 || ws.interacting;
          p._clip = ws.clip;
          p._interactId = ws.actor?.interactId || null;
        }
      }
      p.mesh.visible = vis;
      const showRig = vis && inCone && Boolean(p.rig?.group) && !isHighOrbit && bestDSq <= rigLodSq;
      if (p.rig?.group) p.rig.group.visible = showRig;
      if (p.procBody) p.procBody.visible = vis && !showRig;
      if (vis) {
        const moving = Boolean(p._walkMoving);
        if (showRig && p.rig?.updatePose) {
          const g = gaitFor(moving ? ws.speed : 0, 1.75, _fillGait);
          p.walkPhase = (p.walkPhase || 0) + dt * g.rate;
          p._stride = (p._stride || 0) + (g.blend - (p._stride || 0)) * Math.min(1, dt * 9);
          p.rig.updatePose({ speed: p._stride, walkPhase: p.walkPhase || 0, time: elapsed + i * 2.1, combatReady: false });
        } else if (p.procBody?.userData?.legs) {
          const legs = p.procBody.userData.legs;
          const swing = moving ? Math.sin(elapsed * 7.2 + i) * 0.35 : 0;
          legs[0].rotation.x = swing;
          legs[1].rotation.x = -swing;
        }
      }
    }
  };

  return {
    root: fillRoot,
    extraInteractables,
    extraNpcs,
    patrols,
    getWalkers() {
      _walkersBuf.length = 0;
      for (let i = 0; i < extraNpcs.length; i++) if (extraNpcs[i]._walkState) _walkersBuf.push(extraNpcs[i]._walkState);
      for (let i = 0; i < patrols.length; i++) if (patrols[i]._walkState) _walkersBuf.push(patrols[i]._walkState);
      return _walkersBuf;
    },
    qaRoots,
    nodeVisuals,
    chestVisuals,
    update
  };
}
