// Procedural Ronbaru valley: terrain, creek, bridges, buildings for the seven zones,
// instanced pines/rocks/lamps and merged static architecture. Registers colliders in CollisionWorld.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  VIEWS, WORLD, ZONES, BRIDGES, CORRIDOR, BOSS_ARENA, getTerrainHeight, creekCenter,
  CREEK_HALF_WIDTH, CREEK_START, CREEK_END,
} from './zones.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noiseTexture(base, variance, seed, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  const img = g.createImageData(size, size);
  const col = new THREE.Color(base);
  for (let i = 0; i < size * size; i++) {
    const k = 1 + (rnd() - 0.5) * variance;
    img.data[i * 4] = Math.min(255, col.r * 255 * k);
    img.data[i * 4 + 1] = Math.min(255, col.g * 255 * k);
    img.data[i * 4 + 2] = Math.min(255, col.b * 255 * k);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Normalise a geometry for mergeGeometries (non-indexed, position+normal+uv). */
function normGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  }
  return g;
}


// Tile sizes (metres) shared with js/visuals/snow-cobble-pbr.js F027_TILE_METRES.
const F027_COBBLE_TILE_M = 4.0;
const F027_FROST_TILE_M = 5.0;

/** Planar-project world-space UVs by dominant face normal so stone keeps a constant texel density. */
function projectWorldUv(g, tile) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  if (!p || !n || !uv) return g;
  for (let i = 0; i + 2 < p.count; i += 3) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    for (let k = 0; k < 3; k++) {
      const j = i + k;
      const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
      let u, v;
      if (ny >= nx && ny >= nz) { u = x; v = z; }
      else if (nx >= nz) { u = z; v = y; }
      else { u = x; v = y; }
      uv.setXY(j, u / tile, v / tile);
    }
  }
  uv.needsUpdate = true;
  return g;
}

export function buildWorld({ scene, collision, sight, lowPower = false }) {
  const rnd = mulberry32(27);
  const root = new THREE.Group();
  root.name = 'floor027-world';
  scene.add(root);
  const thinMaterials = [];
  const landmarks = {};
  const snowStaticMeshes = [];

  const groundTex = noiseTexture(0x8d9aa0, 0.18, 3);
  groundTex.repeat.set(40, 24);
  const mats = {
    ground: new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95, vertexColors: true }),
    stone: new THREE.MeshStandardMaterial({ map: noiseTexture(0x5d6e7e, 0.16, 5), roughness: 0.88 }),
    plaster: new THREE.MeshStandardMaterial({ color: 0xbac3cb, roughness: 0.86 }),
    timber: new THREE.MeshStandardMaterial({ color: 0x3b2615, roughness: 0.82 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x243b4c, roughness: 0.74 }),
    roofSnow: new THREE.MeshStandardMaterial({ color: 0xe6eff8, emissive: 0x6f8fb5, emissiveIntensity: 0.18, roughness: 0.84 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xe6eff8, emissive: 0x6f8fb5, emissiveIntensity: 0.18, roughness: 0.84 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x5c3c20, roughness: 0.84 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x362417, roughness: 1 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x274d3d, roughness: 0.9 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2b3640, roughness: 0.45, metalness: 0.65 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffd58f, emissive: 0xffaa48, emissiveIntensity: 2.3 }),
    window: new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa640, emissiveIntensity: 1.55 }),
    rock: new THREE.MeshStandardMaterial({ map: noiseTexture(0x546472, 0.2, 9), roughness: 0.92 }),
    wallStone: new THREE.MeshStandardMaterial({ map: noiseTexture(0x6e8091, 0.18, 9), roughness: 0.88 }),
    boss: new THREE.MeshStandardMaterial({ color: 0x4b585f, roughness: 0.78 }),
    ice: new THREE.MeshStandardMaterial({ color: 0x8fd6ff, emissive: 0x3d8ec4, emissiveIntensity: 0.42, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.84 }),
  };
  for (const m of [mats.bark, mats.pine, mats.wood, mats.iron]) { sight.patch(m); thinMaterials.push(m); }

  // ---------- static geometry batcher (1 draw call per material) ----------
  const buckets = new Map();
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const e4 = new THREE.Euler();
  const v3 = new THREE.Vector3();
  const s3 = new THREE.Vector3(1, 1, 1);
  const addStatic = (matKey, rawGeo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = normGeo(rawGeo);
    e4.set(rx, ry, rz);
    q4.setFromEuler(e4);
    v3.set(x, y, z);
    s3.set(sx, sy, sz);
    m4.compose(v3, q4, s3);
    g.applyMatrix4(m4);
    if (matKey === 'wallStone' || matKey === 'stone') projectWorldUv(g, F027_FROST_TILE_M);
    if (!buckets.has(matKey)) buckets.set(matKey, []);
    buckets.get(matKey).push(g);
    rawGeo.dispose();
  };
  const addBox = (matKey, w, h, d, x, y, z, ry = 0) => {
    addStatic(matKey, new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0);
  };

  // ---------- terrain ----------
  const nx = lowPower ? 60 : 96;
  const nz = lowPower ? 36 : 56;
  const w = WORLD.maxX - WORLD.minX + 8, d = WORLD.maxZ - WORLD.minZ + 8;
  const geo = new THREE.PlaneGeometry(w, d, nx, nz);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const snowCol = new THREE.Color(0xdfe7ee), rockCol = new THREE.Color(0x5d6a6a), bankCol = new THREE.Color(0x7f8d86), bedCol = new THREE.Color(0x4b5a58);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (WORLD.minX + WORLD.maxX) / 2;
    const z = pos.getZ(i) + (WORLD.minZ + WORLD.maxZ) / 2;
    const h = getTerrainHeight(x, z);
    pos.setXYZ(i, x, h, z);
    const cd = x > CREEK_START && x < CREEK_END ? Math.abs(z - creekCenter(x)) : 99;
    if (cd < 3.6) tmp.copy(bedCol);
    else if (cd < 6.4) tmp.copy(bankCol).lerp(snowCol, (cd - 3.6) / 2.8);
    else if (h > 4.2) tmp.copy(rockCol).lerp(snowCol, Math.max(0, 1 - (h - 4.2) / 9));
    else tmp.copy(snowCol);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // World-metre UVs so the seamless snow-cobble tile repeats every F027_COBBLE_TILE_M metres.
  {
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / F027_COBBLE_TILE_M, pos.getZ(i) / F027_COBBLE_TILE_M);
    uv.needsUpdate = true;
  }
  const terrain = new THREE.Mesh(geo, mats.ground);
  terrain.receiveShadow = true;
  terrain.name = 'terrain';
  root.add(terrain);

  // ---------- creek water ribbon ----------
  {
    const segs = lowPower ? 40 : 72;
    const wg = new THREE.PlaneGeometry(CREEK_END - CREEK_START, CREEK_HALF_WIDTH * 1.95, segs, 1);
    wg.rotateX(-Math.PI / 2);
    const wp = wg.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const x = wp.getX(i) + (CREEK_START + CREEK_END) / 2;
      const z = wp.getZ(i) + creekCenter(x);
      wp.setXYZ(i, x, 0.18, z);
    }
    wg.computeVertexNormals();
    const wm = new THREE.MeshStandardMaterial({ color: 0x276e8e, emissive: 0x0c2d42, emissiveIntensity: 0.25, roughness: 0.14, metalness: 0.35, transparent: true, opacity: 0.88 });
    const water = new THREE.Mesh(wg, wm);
    water.name = 'creek-water';
    root.add(water);
  }

  // ---------- instanced collectors ----------
  const lampAnchors = [];
  const pineInstances = [];
  const rockInstances = [];
  const chaletInstances = [];

  function house(id, x, z, bw, bh, bd, rotY = 0, variant = 0) {
    const base = getTerrainHeight(x, z);
    // Record Alpine pitched-roof chalet instance (rendered via installAlpineChalets InstancedMesh)
    const refW = variant === 1 ? 8.4 : 6.8;
    const refD = variant === 1 ? 6.2 : 5.2;
    const sx = bw / refW;
    const sz = bd / refD;
    const sy = Math.max(0.82, Math.min(1.18, (sx + sz) * 0.5));
    chaletInstances.push({ id, x, y: base - 0.08, z, ry: rotY, sx, sy, sz, variant });
    // Cozy base snowdrift cushions tucked near chalet walls
    const cy = Math.cos(rotY), syr = Math.sin(rotY);
    for (const sxOff of [-1, 1]) {
      const mx = x + (sxOff * bw * 0.34) * cy + (bd * 0.54) * syr;
      const mz = z - (sxOff * bw * 0.34) * syr + (bd * 0.54) * cy;
      addStatic('roofSnow', new THREE.SphereGeometry(0.72, 6, 4), mx, getTerrainHeight(mx, mz) - 0.12, mz, 0, rotY, 0, 1.5, 0.44, 0.85);
    }
    const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
    collision.addBox('house:' + id, x, z, (bw * c + bd * s) / 2 + 0.3, (bw * s + bd * c) / 2 + 0.3, base, bh + 3.0);
  }

  function fenceRun(x0, z0, x1, z1, posts = 4) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const fx = x0 + (x1 - x0) * t, fz = z0 + (z1 - z0) * t;
      const gy = getTerrainHeight(fx, fz);
      addBox('timber', 0.14, 1.05, 0.14, fx, gy + 0.5, fz, ry);
    }
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const mgy = (getTerrainHeight(x0, z0) + getTerrainHeight(x1, z1)) * 0.5;
    addBox('wood', 0.08, 0.1, len, mx, mgy + 0.82, mz, ry);
    addBox('wood', 0.08, 0.1, len, mx, mgy + 0.48, mz, ry);
  }

  function signpost(x, z, rotY = 0) {
    const gy = getTerrainHeight(x, z);
    addBox('timber', 0.16, 2.3, 0.16, x, gy + 1.15, z, rotY);
    addBox('wood', 1.25, 0.28, 0.08, x + Math.cos(rotY) * 0.45, gy + 1.98, z - Math.sin(rotY) * 0.45, rotY);
    addBox('wood', 0.95, 0.24, 0.08, x - Math.cos(rotY) * 0.3, gy + 1.62, z + Math.sin(rotY) * 0.3, rotY + 0.35);
    addStatic('roofSnow', new THREE.BoxGeometry(1.18, 0.08, 0.14), x + Math.cos(rotY) * 0.45, gy + 2.14, z - Math.sin(rotY) * 0.45, 0, rotY, 0);
  }

  function lamp(x, z) {
    const base = getTerrainHeight(x, z);
    lampAnchors.push({ x, y: base + 3.15, z, intensity: 12, radius: 12, distance: 24, decay: 1.58 });
  }

  function pine(x, z, s = 1) {
    const base = getTerrainHeight(x, z);
    pineInstances.push({ x, y: base, z, s, ry: rnd() * Math.PI * 2 });
    collision.addCylinder('pine:' + Math.round(x) + ':' + Math.round(z), x, z, 0.45 * s, base, 4 * s);
  }

  function rock(x, z, s = 1) {
    const base = getTerrainHeight(x, z);
    rockInstances.push({ x, y: base + s * 0.45, z, s, rx: rnd() * 3, ry: rnd() * 3, sy: 0.72 });
    if (s > 1.1) collision.addCylinder('rock:' + Math.round(x) + ':' + Math.round(z), x, z, s * 0.75, base, s * 1.2);
  }

  function label(text, x, y, z) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.font = 'bold 34px "Microsoft JhengHei", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 8;
    g.strokeText(text, 128, 34);
    g.fillStyle = '#ffe2a6';
    g.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true }));
    sp.position.set(x, y, z);
    sp.scale.set(6, 1.5, 1);
    root.add(sp);
  }

  // ---------- bridges (kept as replaceable landmarks) ----------
  for (const b of BRIDGES) {
    const cz = creekCenter(b.x);
    const bg = new THREE.Group();
    bg.name = b.id;
    bg.position.set(b.x, b.deckY, cz);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.halfW * 2, 0.35, b.halfL * 2), mats.wood);
    deck.receiveShadow = true;
    bg.add(deck);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, b.halfL * 2), mats.timber);
      rail.position.set(s * (b.halfW - 0.1), 0.55, 0);
      bg.add(rail);
      const railSnow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, b.halfL * 2 - 0.2), mats.roofSnow);
      railSnow.position.set(s * (b.halfW - 0.1), 1.03, 0);
      bg.add(railSnow);
      snowStaticMeshes.push(railSnow);
    }
    root.add(bg);
    landmarks[b.id] = bg;
    collision.addPlatform(b.id, b.x, cz, b.halfW, b.halfL, b.deckY + 0.18);
  }

  // ---------- the seven zones ----------
  // 隆貝爾廣場 (carved concentric curb stones flush with cobblestone apron + edge snow cushions)
  {
    const q = ZONES[0];
    const gy = getTerrainHeight(q.x, q.z);
    const curbSegs = lowPower ? 20 : 28;
    for (let i = 0; i < curbSegs; i++) {
      const a = (i / curbSegs) * Math.PI * 2;
      const rx = Math.cos(a) * 9.6, rz = Math.sin(a) * 9.6;
      const gyc = getTerrainHeight(q.x + rx, q.z + rz);
      addBox('stone', 1.85, 0.32, 0.48, q.x + rx, gyc + 0.08, q.z + rz, -a + Math.PI / 2);
      if (i % 3 === 0) {
        addStatic('roofSnow', new THREE.SphereGeometry(0.45, 5, 4), q.x + rx * 1.04, gyc + 0.02, q.z + rz * 1.04, 0, a, 0, 1.6, 0.42, 0.95);
      }
    }
    addStatic('stone', new THREE.TorusGeometry(4.4, 0.2, 6, 22), q.x, gy + 0.06, q.z, Math.PI / 2, 0, 0);

    // teleport gate on west side, clear of acceptance camera sight line
    const gBase = getTerrainHeight(q.x - 20, q.z - 2);
    for (const s of [-1, 1]) {
      addStatic('stone', new THREE.CylinderGeometry(0.55, 0.65, 6.2, 8), q.x - 20, gBase + 3.1, q.z - 2 + s * 2.6);
      collision.addCylinder('gate-pillar' + s, q.x - 20, q.z - 2 + s * 2.6, 0.75, gBase, 6.5);
    }
    addStatic('stone', new THREE.TorusGeometry(2.6, 0.45, 7, 16, Math.PI), q.x - 20, gBase + 6.2, q.z - 2, 0, Math.PI / 2, 0);
    const portal = new THREE.Mesh(new THREE.CircleGeometry(2.2, 16), new THREE.MeshBasicMaterial({ color: 0x8be2ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    portal.position.set(q.x - 20, gBase + 3.5, q.z - 2);
    portal.rotation.y = Math.PI / 2;
    root.add(portal);

    // plaza bell pavilion landmark (replaceable by vinish-temple-bell-pavilion.glb)
    const bell = new THREE.Group();
    bell.position.set(q.x + 8, getTerrainHeight(q.x + 8, q.z + 2), q.z + 2);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.5, 6), mats.roof);
    roof.position.y = 4.2; bell.add(roof);
    for (const a of [0, 1.57, 3.14, 4.71]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 6), mats.timber);
      p.position.set(Math.cos(a) * 1.6, 1.8, Math.sin(a) * 1.6); bell.add(p);
    }
    root.add(bell);
    landmarks.plazaBell = bell;

    // Reposition plaza-inn clear of ronbaru-plaza / snow-night-plaza / day-plaza camera rays
    house('plaza-inn', q.x - 22, q.z + 10, 7.8, 4.2, 5.8, 0.85, 1);
    house('plaza-shop', q.x + 12, q.z + 16, 7.0, 3.9, 5.4, -0.2, 0);
    house('plaza-east', q.x + 16, q.z + 6, 6.5, 3.6, 5.0, -1.4, 0);
    fenceRun(q.x - 10.5, q.z + 6.5, q.x - 16.5, q.z + 12.5, 4);
    fenceRun(q.x + 10.2, q.z - 5.5, q.x + 15.5, q.z - 2.0, 3);
    signpost(q.x + 5.6, q.z - 7.8, 0.45);
    signpost(q.x - 9.2, q.z - 3.5, -0.6);
    for (const [lx, lz] of [[-6, 12], [7, 13], [-14, 8], [14, 8], [0, 8]]) lamp(q.x + lx, q.z + lz);
    label('隆貝爾廣場', q.x, gy + 7.2, q.z);
  }

  // 守望台 (replaceable by vinish-watchtower.glb)
  {
    const q = ZONES[1];
    const gy = getTerrainHeight(q.x, q.z);
    const wt = new THREE.Group();
    wt.position.set(q.x, gy, q.z);
    for (const sx of [-1.4, 1.4]) for (const sz of [-1.4, 1.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.6, 0.28), mats.timber);
      post.position.set(sx, 3.8, sz); wt.add(post);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 3.8), mats.wood);
    deck.position.y = 5.4; wt.add(deck);
    const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.8, 4), mats.roof);
    wtRoof.position.y = 8.4; wtRoof.rotation.y = Math.PI / 4; wt.add(wtRoof);
    root.add(wt);
    landmarks.watchtower = wt;
    collision.addBox('watchtower', q.x, q.z, 2.0, 2.0, gy, 8);
    house('watch-barracks', q.x + 10, q.z + 5, 6.6, 3.6, 5.0, -0.6, 0);
    lamp(q.x - 6, q.z - 4);
    fenceRun(q.x - 7.5, q.z - 5.5, q.x - 2.0, q.z - 8.5, 3);
    signpost(q.x - 8.0, q.z + 2.5, 0.3);
    lampAnchors.push({ x: q.x + 1.4, y: gy + 6.4, z: q.z + 1.1, intensity: 14, radius: 11, distance: 22, decay: 1.55, color: 0xffb060, priorityBoost: 8 });
    label('守望台', q.x, gy + 12.8, q.z);
  }

  // 測溫所 (replaceable by thermometry027.glb)
  {
    const q = ZONES[2];
    const gy = getTerrainHeight(q.x, q.z);
    const th = new THREE.Group();
    th.name = 'thermo-landmark';
    th.position.set(q.x, gy, q.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.5, 3.8, 6), mats.plaster);
    body.position.y = 2.5; th.add(body);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.2, 4), mats.roof);
    rf.position.y = 5.4; rf.rotation.y = Math.PI / 4; th.add(rf);
    root.add(th);
    landmarks.thermo = th;
    collision.addBox('house:thermo-main', q.x, q.z, 4.1, 3.3, gy, 6.4);
    lamp(q.x - 6, q.z + 4);
    lampAnchors.push({ x: q.x + 1.6, y: gy + 2.4, z: q.z + 3.2, intensity: 11, radius: 10, distance: 20, decay: 1.55, color: 0xffc070, priorityBoost: 6 });
    lampAnchors.push({ x: q.x - 1.8, y: gy + 2.3, z: q.z + 3.1, intensity: 10, radius: 9, distance: 18, decay: 1.55, color: 0xffaa55, priorityBoost: 5 });
    label('測溫所', q.x, gy + 8, q.z);
  }

  // 公會聯絡所
  {
    const q = ZONES[4];
    const gy = getTerrainHeight(q.x, q.z);
    house('guild-hall', q.x, q.z, 9.6, 4.8, 7.0, Math.PI, 1);
    house('guild-annex', q.x - 11, q.z + 2, 6.4, 3.6, 5.0, Math.PI + 0.3, 0);
    addBox('timber', 2.4, 1.5, 0.16, q.x + 6.5, gy + 1.8, q.z + 6);
    addBox('timber', 0.14, 1.8, 0.14, q.x + 5.6, gy + 0.9, q.z + 6);
    addBox('timber', 0.14, 1.8, 0.14, q.x + 7.4, gy + 0.9, q.z + 6);
    lamp(q.x + 5, q.z + 8); lamp(q.x - 6, q.z + 9);
    fenceRun(q.x - 10.5, q.z + 7.5, q.x - 3.5, q.z + 9.0, 4);
    signpost(q.x + 9.0, q.z + 8.0, -0.35);
    label('公會聯絡所', q.x, gy + 9.2, q.z);
  }

  // 溪谷巡查
  {
    const q = ZONES[3];
    const gy = getTerrainHeight(q.x, q.z);
    addBox('timber', 0.2, 2.2, 0.2, q.x, gy + 1.1, q.z);
    addBox('wood', 1.4, 0.45, 0.14, q.x + 0.5, gy + 2.0, q.z);
    for (let i = 0; i < 5; i++) rock(q.x - 10 + i * 5, q.z - 8 + (i % 2) * 3, 0.8 + rnd() * 0.8);
    label('溪谷巡查', q.x, gy + 5, q.z);
  }

  // 龍眠迴廊
  {
    const c = CORRIDOR;
    const midX = (c.x0 + c.x1) / 2;
    for (const s of [-1, 1]) {
      const zc = s * (c.halfZ + c.wall / 2);
      const gy = Math.min(getTerrainHeight(midX, zc), getTerrainHeight(c.x0, zc), getTerrainHeight(c.x1, zc));
      addBox('wallStone', c.x1 - c.x0, c.height + 2, c.wall, midX, gy - 1 + (c.height + 2) / 2, zc);
      // monumental stone pilasters & overhead cap cornice
      for (const px of [120, 128, 136, 144]) {
        addBox('stone', 1.1, c.height + 2.4, c.wall + 0.5, px, gy - 1 + (c.height + 2.4) / 2, zc);
      }
      addBox('roofSnow', c.x1 - c.x0 + 0.4, 0.25, c.wall + 0.35, midX, gy + c.height + 1.05, zc);
      collision.addBox('corridor-wall' + s, midX, zc, (c.x1 - c.x0) / 2, c.wall / 2, gy - 1, c.height + 2);
    }
    // ornate iron lantern shrine / silent bell pedestal (replaces plain yellow cone)
    const bellBase = getTerrainHeight(124, 3.6);
    addStatic('stone', new THREE.CylinderGeometry(0.95, 1.25, 0.95, 8), 124, bellBase + 0.47, 3.6);
    addStatic('stone', new THREE.CylinderGeometry(1.08, 1.08, 0.16, 8), 124, bellBase + 1.02, 3.6);
    for (const a of [0, 1.57, 3.14, 4.71]) {
      addStatic('iron', new THREE.CylinderGeometry(0.055, 0.055, 1.25, 5), 124 + Math.cos(a) * 0.52, bellBase + 1.72, 3.6 + Math.sin(a) * 0.52);
    }
    addStatic('iron', new THREE.ConeGeometry(0.85, 0.48, 8), 124, bellBase + 2.52, 3.6);
    addStatic('lamp', new THREE.OctahedronGeometry(0.28, 0), 124, bellBase + 1.65, 3.6);
    const valBase = getTerrainHeight(136, -3.6);
    addStatic('stone', new THREE.CylinderGeometry(0.9, 1.1, 1.0, 8), 136, valBase + 0.5, -3.6);
    addStatic('iron', new THREE.TorusGeometry(0.55, 0.1, 6, 12), 136, valBase + 1.35, -3.6, Math.PI / 2, 0, 0);
    addStatic('ice', new THREE.ConeGeometry(0.45, 2.2, 5), 118.5, getTerrainHeight(118.5, -5.0) + 1.0, -5.0, 0.12, 0.4, -0.15);
    addStatic('ice', new THREE.ConeGeometry(0.38, 1.8, 5), 141.5, getTerrainHeight(141.5, 5.0) + 0.85, 5.0, -0.1, 1.1, 0.12);
    label('龍眠迴廊', midX, getTerrainHeight(midX, 0) + 9.2, 0);
  }

  // Boss 房
  {
    const a = BOSS_ARENA;
    const segs = lowPower ? 18 : 24;
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const sx = a.x + Math.cos(ang) * a.radius;
      const sz = a.z + Math.sin(ang) * a.radius;
      if (sx < a.x - a.radius * 0.7 && Math.abs(sz) < a.gateHalf + 1) continue;
      const gy = getTerrainHeight(sx, sz);
      addBox('wallStone', a.wall, a.height, (2 * Math.PI * a.radius) / segs + 0.4, sx, gy + a.height / 2, sz, -ang);
      collision.addCylinder('arena:' + i, sx, sz, a.wall * 0.9, gy, a.height);
    }
    for (const s of [-1, 1]) {
      const px = a.x - a.radius;
      const pz = s * (a.gateHalf + 1.2);
      const gy = getTerrainHeight(px, pz);
      addBox('stone', 2.4, 9.5, 2.4, px, gy + 4.75, pz);
      collision.addBox('boss-gate-pillar' + s, px, pz, 1.3, 1.3, gy, 9.5);
    }
    // subtle frost-crystal outcrops ringing the Boss arena for dramatic blue-amber contrast
    for (let i = 0; i < 6; i++) {
      const ang = 0.35 + i * (Math.PI * 1.4 / 5) - 0.9;
      const cx = a.x + Math.cos(ang) * (a.radius - 2.6);
      const cz = a.z + Math.sin(ang) * (a.radius - 2.6);
      const cy = getTerrainHeight(cx, cz);
      addStatic('ice', new THREE.ConeGeometry(0.55, 2.6 + (i % 2) * 0.9, 5), cx, cy + 1.1, cz, 0.18 * (i % 2 ? 1 : -1), ang, 0.12);
    }
    label('Boss 房・磐瞳', a.x, getTerrainHeight(a.x, a.z) + 12.2, a.z);
  }

  // ---------- pines and rocks scatter ----------
  const occupied = (x, z) => {
    for (const q of ZONES) if (Math.hypot(x - q.x, z - q.z) < q.r * 0.8) return true;
    if (x > CREEK_START && x < CREEK_END && Math.abs(z - creekCenter(x)) < CREEK_HALF_WIDTH + 1.5) return true;
    for (const b of BRIDGES) if (Math.abs(x - b.x) < 4 && Math.abs(z) < 11) return true;
    if (x > CORRIDOR.x0 - 4 && x < BOSS_ARENA.x + BOSS_ARENA.radius + 4 && Math.abs(z) < CORRIDOR.halfZ + 4) return true;
    for (const v of Object.values(VIEWS)) {
      const [cx, , cz] = v.position, [tx, , tz] = v.target;
      if (Math.hypot(x - cx, z - cz) < 9) return true;
      const dx = tx - cx, dz = tz - cz, len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / len2));
      if (Math.hypot(x - (cx + dx * t), z - (cz + dz * t)) < 4.5) return true;
    }
    return false;
  };
  const maxScatter = lowPower ? 55 : 120;
  let placed = 0;
  for (let i = 0; i < 900 && placed < maxScatter; i++) {
    const x = WORLD.minX + rnd() * (WORLD.maxX - WORLD.minX);
    const z = WORLD.minZ + rnd() * (WORLD.maxZ - WORLD.minZ);
    if (occupied(x, z)) continue;
    if (rnd() < 0.82) pine(x, z, 0.8 + rnd() * 0.9); else rock(x, z, 0.7 + rnd() * 1.2);
    placed++;
  }
  const cliffCount = lowPower ? 16 : 30;
  for (let i = 0; i < cliffCount; i++) {
    const x = WORLD.minX + rnd() * (WORLD.maxX - WORLD.minX);
    const z = (rnd() < 0.5 ? -1 : 1) * (46 + rnd() * 16);
    if (Object.values(VIEWS).some(v => Math.hypot(x - v.position[0], z - v.position[2]) < 12)) continue;
    pine(x, z, 1 + rnd() * 0.8);
  }

  // corridor & arena wall lamps
  for (const lx of [120, 130, 140]) { lamp(lx, CORRIDOR.halfZ - 0.8); lamp(lx, -CORRIDOR.halfZ + 0.8); }
  for (const a of [0.6, 2.5, 4.2]) lamp(BOSS_ARENA.x + Math.cos(a) * (BOSS_ARENA.radius - 2), BOSS_ARENA.z + Math.sin(a) * (BOSS_ARENA.radius - 2));

  // ---------- continuous rectangular-to-radial 360° snow basin (seamless edge + low horizon for mountain silhouettes!) ----------
  {
    const segA = lowPower ? 40 : 72;
    const hw = (WORLD.maxX - WORLD.minX) * 0.5 + 3.0;
    const hd = (WORLD.maxZ - WORLD.minZ) * 0.5 + 3.0;
    const cx = (WORLD.minX + WORLD.maxX) * 0.5;
    const cz = (WORLD.minZ + WORLD.maxZ) * 0.5;
    // Inner ring tucks gently beneath terrain's noise-feathered edge; outer rings stay low & undulating
    // so distant snow-capped mountain ridges stand out cleanly above the horizon in every view.
    const ringSpecs = [
      { blend: 0.0,  pad: -8.0, rad: 0,   lift: -0.22, amp: 0.0 },
      { blend: 0.0,  pad: -0.5, rad: 0,   lift: 0.05,  amp: 1.1 },
      { blend: 0.20, pad: 16,   rad: 175, lift: 1.8,   amp: 4.5 },
      { blend: 0.58, pad: 70,   rad: 265, lift: 4.6,   amp: 8.5 },
      { blend: 1.0,  pad: 0,    rad: 410, lift: 9.0,   amp: 12.0 },
    ];
    const rectEdge = (a, hx, hz) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      const sx = Math.abs(ca) > 1e-6 ? hx / Math.abs(ca) : Infinity;
      const sz = Math.abs(sa) > 1e-6 ? hz / Math.abs(sa) : Infinity;
      const k = Math.min(sx, sz);
      return [cx + ca * k, cz + sa * k];
    };
    const sPos = [];
    const sIdx = [];
    for (let r = 0; r < ringSpecs.length; r++) {
      const rs = ringSpecs[r];
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2;
        const [rx, rz] = rectEdge(a, hw + rs.pad, hd + rs.pad);
        const ex = cx + Math.cos(a) * rs.rad;
        const ez = cz + Math.sin(a) * rs.rad;
        const x = rx * (1 - rs.blend) + ex * rs.blend;
        const z = rz * (1 - rs.blend) + ez * rs.blend;
        const [bx, bz] = rectEdge(a, hw - 2.5, hd - 2.5);
        const baseY = getTerrainHeight(
          Math.max(WORLD.minX, Math.min(WORLD.maxX, bx)),
          Math.max(WORLD.minZ, Math.min(WORLD.maxZ, bz)),
        );
        const und = Math.sin(a * 5 + 0.35) * 0.45 + Math.cos(a * 9 - 0.7) * 0.35 + Math.sin(a * 14 + r * 0.8) * 0.2;
        // Carry the valley-wall crest seamlessly outward with organic undulation (no sharp straight crease at z=-66)
        const targetBase = r <= 2 ? baseY : (baseY * 0.72 + 12.0 * 0.28);
        const y = targetBase + rs.lift + (r === 0 ? 0 : und * rs.amp);
        sPos.push(x, y, z);
      }
    }
    const stride = segA + 1;
    for (let r = 0; r < ringSpecs.length - 1; r++) {
      for (let i = 0; i < segA; i++) {
        const a = r * stride + i;
        const b = a + 1;
        const c = (r + 1) * stride + i;
        const d = c + 1;
        sIdx.push(a, c, b, b, c, d);
      }
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    sg.setIndex(sIdx);
    sg.computeVertexNormals();
    // Match terrain's snow-night albedo/roughness/SSS so the seam between terrain & basin vanishes
    const sMat = new THREE.MeshStandardMaterial({
      color: 0xc8d8e8, roughness: 0.90, metalness: 0.02,
      emissive: 0x1f2f44, emissiveIntensity: 0.62, side: THREE.DoubleSide,
    });
    const skirt = new THREE.Mesh(sg, sMat);
    skirt.name = 'outer-snow-skirt';
    skirt.receiveShadow = false;
    root.add(skirt);
  }

  // ---------- 2-tier 360° distant snow-capped alpine mountain silhouettes (1 draw call each) ----------
  const addRidgeRing = (name, rad, baseY, minPk, amp, phase, baseHex, peakHex, emissive, emiI) => {
    const mSegs = lowPower ? 44 : 80;
    const mPts = [], mCol = [], mIdx = [];
    const cx = 80, cz = 0;
    const cB = new THREE.Color(baseHex);
    const cP = new THREE.Color(peakHex);
    for (let i = 0; i <= mSegs; i++) {
      const a = (i / mSegs) * Math.PI * 2;
      const pk = minPk
        + Math.abs(Math.sin(a * 5 + phase)) * amp * 0.50
        + Math.abs(Math.cos(a * 11 - phase * 1.4)) * amp * 0.34
        + Math.abs(Math.sin(a * 19 + phase * 0.7)) * amp * 0.16;
      mPts.push(cx + Math.cos(a) * rad, baseY, cz + Math.sin(a) * rad);
      mCol.push(cB.r, cB.g, cB.b);
      mPts.push(cx + Math.cos(a) * (rad + 22), pk, cz + Math.sin(a) * (rad + 22));
      mCol.push(cP.r, cP.g, cP.b);
    }
    for (let i = 0; i < mSegs; i++) {
      const b = i * 2;
      mIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(mPts, 3));
    mg.setAttribute('color', new THREE.Float32BufferAttribute(mCol, 3));
    mg.setIndex(mIdx);
    mg.computeVertexNormals();
    const mMat = new THREE.MeshStandardMaterial({
      vertexColors: true, color: 0xffffff, emissive, emissiveIntensity: emiI, roughness: 0.94, side: THREE.DoubleSide,
    });
    const ridge = new THREE.Mesh(mg, mMat);
    ridge.name = name;
    root.add(ridge);
  };
  addRidgeRing('distant-alpine-ridge', 248, -12, 46, 56, 0.4, 0x3b5878, 0xb8d4ec, 0x335376, 0.58);
  addRidgeRing('distant-alpine-ridge-far', 340, -16, 78, 74, 1.7, 0x527294, 0xd8ebfc, 0x4b7098, 0.66);

  // ---------- flush merged static meshes (1 draw call per material) ----------
  const shadowCasters = new Set(['plaster', 'roof', 'wallStone', 'stone']);
  for (const [matKey, geos] of buckets.entries()) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mats[matKey]);
    mesh.name = 'static-' + matKey;
    mesh.castShadow = !lowPower && shadowCasters.has(matKey);
    mesh.receiveShadow = true;
    if (matKey === 'roofSnow') snowStaticMeshes.push(mesh);
    root.add(mesh);
  }

  // Procedural cone pines are replaced after load by installSnowPines(), which
  // instances the sculpted tree_foliage_v1 GLB at these same pineInstances.

  // ---------- build InstancedMesh for rocks (1 draw call total) ----------
  if (rockInstances.length) {
    const rGeo = new THREE.DodecahedronGeometry(1, 0);
    const rocks = new THREE.InstancedMesh(rGeo, mats.rock, rockInstances.length);
    rocks.name = 'rocks-instanced';
    rocks.receiveShadow = true;
    for (let i = 0; i < rockInstances.length; i++) {
      const r = rockInstances[i];
      e4.set(r.rx, r.ry, 0); q4.setFromEuler(e4);
      v3.set(r.x, r.y, r.z); s3.set(r.s, r.s * r.sy, r.s);
      m4.compose(v3, q4, s3);
      rocks.setMatrixAt(i, m4);
    }
    rocks.instanceMatrix.needsUpdate = true;
    root.add(rocks);
  }

  // ---------- build InstancedMesh for street lamps (2 draw calls total) ----------
  if (lampAnchors.length) {
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 3.2, 6);
    pole.translate(0, 1.6, 0);
    const cap = new THREE.ConeGeometry(0.36, 0.25, 4);
    cap.translate(0, 3.42, 0);
    const metalGeo = mergeGeometries([normGeo(pole), normGeo(cap)], false);
    pole.dispose(); cap.dispose();

    const glowGeo = new THREE.BoxGeometry(0.36, 0.42, 0.36);
    glowGeo.translate(0, 3.15, 0);

    const n = lampAnchors.length;
    const poles = new THREE.InstancedMesh(metalGeo, mats.iron, n);
    const glows = new THREE.InstancedMesh(glowGeo, mats.lamp, n);
    poles.name = 'lamps-poles';
    glows.name = 'lamps-glow';
    for (let i = 0; i < n; i++) {
      const l = lampAnchors[i];
      const base = l.y - 3.15;
      q4.identity(); v3.set(l.x, base, l.z); s3.setScalar(1);
      m4.compose(v3, q4, s3);
      poles.setMatrixAt(i, m4);
      glows.setMatrixAt(i, m4);
    }
    poles.instanceMatrix.needsUpdate = true;
    glows.instanceMatrix.needsUpdate = true;
    root.add(poles, glows);
  }

  return { root, terrain, mats, landmarks, thinMaterials, house, lamp, lampAnchors, pineInstances, chaletInstances, snowStaticMeshes };
}

/**
 * Instance the two Blender Alpine timber-and-stone pitched-roof chalet variants
 * (chalet027_a, chalet027_b) across all recorded town house placements.
 * `snow_cap` primitives are registered into world.snowStaticMeshes so turning snow off
 * reveals clean slate pitched roofs automatically!
 */
export function installAlpineChalets(world, templates, { lowPower = false } = {}) {
  if (!world || !Array.isArray(world.chaletInstances) || !world.chaletInstances.length) return { meshes: [] };
  if (!Array.isArray(templates) || templates.length < 2) {
    throw new Error('[floor027] installAlpineChalets: expected 2 chalet templates');
  }
  const buckets = [[], []];
  for (const ch of world.chaletInstances) buckets[ch.variant ? 1 : 0].push(ch);

  const meshes = [];
  const sharedMats = new Map();
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const e4 = new THREE.Euler();
  const v3 = new THREE.Vector3();
  const s3 = new THREE.Vector3();

  templates.forEach((tpl, vi) => {
    const list = buckets[vi];
    if (!list.length || !tpl) return;
    tpl.updateMatrixWorld(true);
    const parts = [];
    tpl.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const geo = dequantizeGeometry(obj.geometry);
      geo.applyMatrix4(obj.matrixWorld);
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const label = (mat && mat.name) || obj.name || 'part';
      if (label === 'snow_cap' && mat) {
        mat.emissive?.set?.(0x6f8fb5);
        mat.emissiveIntensity = 0.22;
        mat.roughness = 0.84;
      } else if (label === 'window' && mat) {
        mat.emissive?.set?.(0xff8e2a);
        mat.emissiveIntensity = 1.95;
      }
      parts.push({ label, geo, mat });
    });

    for (const part of parts) {
      // Share identical PBR materials/textures across chalet variants (saves ~6.6 MB phone / ~27 MB desktop VRAM).
      const sharedMat = sharedMats.get(part.label) || part.mat;
      if (sharedMat && !sharedMats.has(part.label)) sharedMats.set(part.label, sharedMat);
      const im = new THREE.InstancedMesh(part.geo, sharedMat, list.length);
      im.name = 'chalets-v' + vi + '-' + part.label;
      im.castShadow = !lowPower && part.label !== 'snow_cap' && part.label !== 'window';
      im.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const ch = list[i];
        e4.set(0, ch.ry, 0);
        q4.setFromEuler(e4);
        v3.set(ch.x, ch.y, ch.z);
        s3.set(ch.sx, ch.sy, ch.sz);
        m4.compose(v3, q4, s3);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
      world.root.add(im);
      meshes.push(im);
      if (part.label === 'snow_cap') world.snowStaticMeshes.push(im);
    }

    tpl.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
  });

  return { meshes };
}

/**
 * Low-cost circling alpine birds (1 draw call InstancedMesh of sleek V-wing silhouettes).
 */
export function createAlpineBirds(world, { count = 9, lowPower = false } = {}) {
  const n = lowPower ? Math.min(count, 6) : count;
  const g = new THREE.BufferGeometry();
  // Clean 4-tri V-wing bird silhouette facing +Z
  const verts = new Float32Array([
    0, 0.0, 0.35,   -0.95, 0.24, -0.18,   0, 0.0, -0.18,
    0, 0.0, 0.35,    0, 0.0, -0.18,       0.95, 0.24, -0.18,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: 0x0f1a28, side: THREE.DoubleSide, transparent: true, opacity: 0.82 });
  const mesh = new THREE.InstancedMesh(g, mat, n);
  mesh.name = 'alpine-birds';
  mesh.frustumCulled = false;
  world.root.add(mesh);

  const orbits = [];
  for (let i = 0; i < n; i++) {
    orbits.push({
      cx: 15 + (i % 3) * 48,
      cz: -12 + ((i * 19) % 44) - 22,
      rx: 22 + (i % 4) * 9,
      rz: 16 + ((i + 1) % 3) * 8,
      y: 26 + (i % 4) * 5.5,
      speed: 0.14 + (i % 3) * 0.045,
      phase: i * 1.15,
      flap: 2.8 + (i % 3) * 0.65,
      scale: 0.9 + (i % 3) * 0.22,
    });
  }
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const e4 = new THREE.Euler();
  const v3 = new THREE.Vector3();
  const s3 = new THREE.Vector3();

  function update(t) {
    for (let i = 0; i < n; i++) {
      const o = orbits[i];
      const ang = t * o.speed + o.phase;
      const x = o.cx + Math.cos(ang) * o.rx;
      const z = o.cz + Math.sin(ang) * o.rz;
      const y = o.y + Math.sin(t * 0.6 + o.phase) * 1.6;
      const dx = -Math.sin(ang) * o.rx;
      const dz = Math.cos(ang) * o.rz;
      const yaw = Math.atan2(dx, dz);
      const wing = 0.72 + Math.sin(t * o.flap + o.phase) * 0.38;
      e4.set(0.06, yaw, 0.14);
      q4.setFromEuler(e4);
      v3.set(x, y, z);
      s3.set(o.scale * wing, o.scale * (0.65 + Math.abs(Math.sin(t * o.flap + o.phase)) * 0.65), o.scale);
      m4.compose(v3, q4, s3);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { mesh, update };
}

/**
 * Clone a GLB geometry into plain Float32 attributes. meshopt / KHR_mesh_quantization
 * files store normalized int16 positions; baking the node transform into those
 * integer arrays would destroy the model scale, so expand them first.
 */
function dequantizeGeometry(geometry) {
  const geo = geometry.clone();
  for (const name of Object.keys(geo.attributes)) {
    const attr = geo.attributes[name];
    if (attr.array instanceof Float32Array && !attr.normalized) continue;
    const size = attr.itemSize;
    const out = new Float32Array(attr.count * size);
    for (let i = 0; i < attr.count; i++) {
      for (let k = 0; k < size; k++) out[i * size + k] = attr.getComponent(i, k);
    }
    geo.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  return geo;
}

/**
 * Instance the three alpha-cutout conifer variants at every recorded pine:
 *   v0 tree_foliage_v1 (tall alpine spruce), v1 tree_pine_broad (broad snow fir),
 *   v2 tree_pine_windswept (windswept mountain pine).
 * A deterministic hash of each pine position picks the variant, plus a small
 * per-tree scale / width variation. One InstancedMesh per primitive per variant
 * (pines-v0-bark ... pines-v2-snow) keeps this at 9 draw calls.
 * Node transforms from the GLB are baked into the geometry so instance matrices stay in metres.
 */
export function installSnowPines(world, templates, { sight, lowPower = false, visualScale = 1.12 } = {}) {
  if (!world || !Array.isArray(world.pineInstances)) {
    throw new Error('[floor027] installSnowPines: world.pineInstances missing');
  }
  if (!Array.isArray(templates) || templates.length !== 3 || templates.some(t => !t)) {
    throw new Error('[floor027] installSnowPines: expected 3 pine variant templates');
  }
  const pines = world.pineInstances;
  if (!pines.length) return { meshes: [], update() {} };

  const order = ['bark', 'foliage', 'snow'];
  const variantOf = (p) => {
    const h = Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453;
    return Math.min(2, Math.floor((h - Math.floor(h)) * 3));
  };
  const hash01 = (p, k) => {
    const h = Math.sin(p.x * 39.3468 + p.z * 11.135 + k * 74.7) * 24634.6345;
    return h - Math.floor(h);
  };
  const buckets = [[], [], []];
  for (const p of pines) buckets[variantOf(p)].push(p);

  const meshes = [];
  const groups = [];
  templates.forEach((template, vi) => {
    template.updateMatrixWorld(true);
    const parts = [];
    template.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const geo = dequantizeGeometry(obj.geometry);
      geo.applyMatrix4(obj.matrixWorld);
      const material = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const label = (material && material.name) || obj.name || '';
      parts.push({ label, geo, material });
    });
    if (parts.length !== 3) {
      throw new Error('[floor027] pine variant ' + vi + ' expected 3 mesh primitives, got ' + parts.length);
    }
    parts.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    for (const key of order) {
      if (!parts.some(pt => pt.label === key)) {
        throw new Error('[floor027] pine variant ' + vi + ' missing material "' + key + '" (have ' + parts.map(pt => pt.label).join(',') + ')');
      }
    }

    const list = buckets[vi];
    const n = list.length;
    const groupMeshes = [];
    for (const part of parts) {
      const mat = part.material;
      if (sight && (part.label === 'bark' || part.label === 'foliage')) {
        sight.patch(mat);
        world.thinMaterials.push(mat);
      }
      if (part.label === 'foliage' || part.label === 'snow') {
        mat.alphaTest = 0.45;
        mat.transparent = false;
        mat.side = THREE.DoubleSide;
        mat.depthWrite = true;
      }
      if (part.label === 'foliage') {
        // Lift alpine conifer needle tone so boughs read crisp blue-emerald instead of dark charcoal
        mat.color?.set?.(0xd9f0e8);
        mat.emissive?.set?.(0x18342d);
        mat.emissiveIntensity = 0.28;
        mat.roughness = 0.84;
      } else if (part.label === 'snow') {
        // Crisp sunlit/moonlit snow pillows perched on conifer boughs (hidden cleanly when snow is off)
        mat.color?.set?.(0xffffff);
        mat.emissive?.set?.(0x88aad2);
        mat.emissiveIntensity = 0.36;
        mat.roughness = 0.78;
      }
      const mesh = new THREE.InstancedMesh(part.geo, mat, Math.max(1, n));
      mesh.name = 'pines-v' + vi + '-' + part.label;
      mesh.castShadow = !lowPower && part.label === 'foliage';
      mesh.receiveShadow = true;
      mesh.count = n;
      mesh.frustumCulled = false;
      world.root.add(mesh);
      meshes.push(mesh);
      groupMeshes.push(mesh);
    }

    const source = new Float32Array(Math.max(1, n) * 16);
    const centers = new Float32Array(n * 3);
    const radii = new Float32Array(n);
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e4 = new THREE.Euler();
    const v3 = new THREE.Vector3();
    const s3 = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = list[i];
      const sc = p.s * visualScale * (0.92 + hash01(p, 1) * 0.2);
      const wide = 0.94 + hash01(p, 2) * 0.14;
      e4.set(0, p.ry, 0);
      q4.setFromEuler(e4);
      v3.set(p.x, p.y, p.z);
      s3.set(sc * wide, sc, sc * wide);
      m4.compose(v3, q4, s3);
      m4.toArray(source, i * 16);
      centers[i * 3] = p.x;
      centers[i * 3 + 1] = p.y + 2.6 * sc;
      centers[i * 3 + 2] = p.z;
      radii[i] = 3.8 * sc;
    }
    for (const mesh of groupMeshes) {
      mesh.instanceMatrix.array.set(source.subarray(0, Math.max(1, n) * 16));
      mesh.instanceMatrix.needsUpdate = true;
    }
    groups.push({ n, source, centers, radii, meshes: groupMeshes });

    template.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
  });

  const frustum = new THREE.Frustum();
  const proj = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const last = new THREE.Matrix4();
  let primed = false;

  function update(camera) {
    if (!camera) return;
    camera.updateMatrixWorld();
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (primed && last.equals(proj)) return;
    last.copy(proj);
    primed = true;
    frustum.setFromProjectionMatrix(proj);
    for (const g of groups) {
      let w = 0;
      for (let i = 0; i < g.n; i++) {
        sphere.center.set(g.centers[i * 3], g.centers[i * 3 + 1], g.centers[i * 3 + 2]);
        sphere.radius = g.radii[i];
        if (!frustum.intersectsSphere(sphere)) continue;
        for (const mesh of g.meshes) {
          mesh.instanceMatrix.array.set(g.source.subarray(i * 16, i * 16 + 16), w * 16);
        }
        w++;
      }
      for (const mesh of g.meshes) {
        mesh.count = w;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  return { meshes, update, buckets: buckets.map(b => b.length) };
}
