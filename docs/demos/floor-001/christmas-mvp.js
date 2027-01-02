import * as THREE from 'three';
import { isChristmasActive } from './season-config.js?v=1';

const PACK_BASE = '../../shared/winter-christmas-pack/props/';

export { isChristmasActive as isChristmasSeason };

/**
 * Floor 001 Full Christmas Market layout (1 unit = 1 m, Y up).
 * Keeps the central sightline x in [-6, 6], z in [-33, 2] unobstructed so the
 * Teleport Gate dais, Moat Bridge, Monument of Life & Rose Window stay heroic.
 * All dynamic point lights remain capped at 4 (2 north braziers + 2 hero pines).
 */
export const CHRISTMAS_MARKET_LAYOUT = {
  // Bridge-flanking hero snow pines (replacing north courtyard oaks)
  pines: [
    { file: 'f090_alpine_pine_young.glb', x: -11.6, z: -17.5, targetHeight: 9.8, sinkY: 0.14, rotY: 0.45, colliderR: 0.65, snowR: 3.4 },
    { file: 'f090_alpine_pine_young.glb', x: 11.6, z: -17.5, targetHeight: 9.8, sinkY: 0.14, rotY: -0.55, colliderR: 0.65, snowR: 3.4 },
  ],
  // 6 striped Christmas market stalls (3 West facing +X, 3 East facing -X)
  stalls: [
    { file: 'f090_stall_red.glb', x: -13.6, z: -1.8, targetHeight: 2.65, sinkY: 0.03, rotY: Math.PI / 2, halfX: 1.24, halfZ: 1.33, snowR: 2.1 },
    { file: 'f090_stall_green.glb', x: -14.2, z: -9.0, targetHeight: 2.65, sinkY: 0.03, rotY: Math.PI / 2, halfX: 1.25, halfZ: 1.41, snowR: 2.2 },
    { file: 'f090_stall_warm.glb', x: -14.4, z: 15.6, targetHeight: 2.65, sinkY: 0.03, rotY: Math.PI / 2, halfX: 1.17, halfZ: 1.29, snowR: 2.1 },
    { file: 'f090_stall_blue.glb', x: 14.0, z: -2.0, targetHeight: 2.65, sinkY: 0.03, rotY: -Math.PI / 2, halfX: 1.04, halfZ: 1.38, snowR: 2.0 },
    { file: 'f090_stall_warm_b.glb', x: 14.4, z: -9.0, targetHeight: 2.65, sinkY: 0.03, rotY: -Math.PI / 2, halfX: 0.86, halfZ: 1.14, snowR: 1.9 },
    { file: 'f090_stall_blue_b.glb', x: 14.4, z: 15.6, targetHeight: 2.65, sinkY: 0.03, rotY: -Math.PI / 2, halfX: 1.15, halfZ: 1.29, snowR: 2.1 },
  ],
  // 6 garland warm-lamp pillars replacing the 6 summer plaza streetlamps
  garlandPillars: [
    { file: 'f090_garland_pillar.glb', x: -12.5, z: -12.0, rotY: 0, sinkY: 0.02, colliderR: 0.35 },
    { file: 'f090_garland_pillar.glb', x: 12.5, z: -12.0, rotY: Math.PI, sinkY: 0.02, colliderR: 0.35 },
    { file: 'f090_garland_pillar.glb', x: -14.3, z: 1.1, rotY: 0, sinkY: 0.02, colliderR: 0.35 },
    { file: 'f090_garland_pillar.glb', x: 14.3, z: 0.6, rotY: Math.PI, sinkY: 0.02, colliderR: 0.35 },
    { file: 'f090_garland_pillar.glb', x: -12.5, z: 18.0, rotY: 0, sinkY: 0.02, colliderR: 0.35 },
    { file: 'f090_garland_pillar.glb', x: 12.5, z: 18.0, rotY: Math.PI, sinkY: 0.02, colliderR: 0.35 },
  ],
  // 4 snow-dusted holly hedges lining the moat curb (long axis along X)
  hedges: [
    { file: 'f090_snow_hedge.glb', x: -14.2, z: -23.15, rotY: 0, sinkY: 0.03, halfX: 1.60, halfZ: 0.42, snowR: 1.9 },
    { file: 'f090_snow_hedge.glb', x: -9.8, z: -23.15, rotY: 0, sinkY: 0.03, halfX: 1.60, halfZ: 0.42, snowR: 1.9 },
    { file: 'f090_snow_hedge.glb', x: 9.8, z: -23.15, rotY: 0, sinkY: 0.03, halfX: 1.60, halfZ: 0.42, snowR: 1.9 },
    { file: 'f090_snow_hedge.glb', x: 14.2, z: -23.15, rotY: 0, sinkY: 0.03, halfX: 1.60, halfZ: 0.42, snowR: 1.9 },
  ],
  // Snowmen (west plaza beside sleigh + outside South Gate clear of wooden fence rail)
  snowmen: [
    { file: 'f090_snowman.glb', x: -8.4, z: 8.8, rotY: 1.95, colliderR: 0.52, snowR: 1.6 },
    { file: 'f090_snowman.glb', x: 7.0, z: 35.0, rotY: -2.1, colliderR: 0.52, snowR: 2.0, onTerrain: true },
  ],
  // Festive passenger sleigh beside west-plaza snowman & fountain
  sleighs: [
    { file: 'f090_horse_sleigh.glb', x: -7.0, z: 11.8, rotY: 1.05, colliderR: 1.05, snowR: 2.1 },
  ],
  // Red-berry holly barrel planters flanking bridge, fountain & exterior gazebo entrance
  planters: [
    { file: 'f090_barrel_planter_b.glb', x: -5.8, z: -22.2, sinkY: 0.02, rotY: 0.25, colliderR: 0.55 },
    { file: 'f090_barrel_planter_b.glb', x: 5.8, z: -22.2, sinkY: 0.02, rotY: -0.25, colliderR: 0.55 },
    { file: 'f090_barrel_planter_b.glb', x: -4.8, z: 9.0, sinkY: 0.02, rotY: 0.85, colliderR: 0.55 },
    { file: 'f090_barrel_planter_b.glb', x: 4.8, z: 9.0, sinkY: 0.02, rotY: -0.85, colliderR: 0.55 },
    { file: 'f090_barrel_planter_b.glb', x: 16.2, z: 47.7, sinkY: 0.03, rotY: -1.3, colliderR: 0.55, onTerrain: true },
    { file: 'f090_barrel_planter_b.glb', x: 16.2, z: 51.3, sinkY: 0.03, rotY: -1.8, colliderR: 0.55, onTerrain: true },
  ],
  // Exterior South Gate festive welcome arch (12.47 m wide, hollow 7.24 m clear opening over road!)
  arch: {
    file: 'f090_festive_arch.glb',
    x: 1.25,
    z: 31.5,
    rotY: 0,
    sinkY: 0.05,
    onTerrain: true,
    // Measured lower pillar footprints: left [-6.16,-3.62], right [3.62,6.19], z [-1.25,1.27]
    pillars: [
      { dx: -4.89, dz: 0, halfX: 1.27, halfZ: 1.26 },
      { dx: 4.90, dz: 0, halfX: 1.28, halfZ: 1.26 },
    ],
  },
  // Exterior octagonal hearth gazebo on flat plateau east of the frosted road (y ~ -0.35, delta 0.02 m)
  gazebo: {
    file: 'f090_gazebo_small.glb',
    brazierFile: 'f090_brazier_stone.glb',
    x: 19.0,
    z: 49.5,
    rotY: 0,
    sinkY: 0.04,
    onTerrain: true,
    brazierScale: 0.68,
    brazierColliderR: 0.72,
    plinthHeight: 0.62,
    plinthRadius: 2.48,
    // 7 octant posts (leaving -X entrance facing the cobblestone road wide open!)
    postAngles: [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4],
    postRadius: 2.13,
    postColliderR: 0.25,
    snowR: 3.4,
  },
  // Snowbank mounds (non-colliding so players can walk over them and hear snow footsteps!)
  snowbanks: [
    // snowbank_a (4.20 × 0.52 × 1.65 m): flush along moat banks, shop wall bases & south gate walls
    { file: 'f090_snowbank_a.glb', x: -12.0, z: -22.35, rotY: 0, sinkY: 0.06, scale: 1.0, snowR: 2.3 },
    { file: 'f090_snowbank_a.glb', x: 12.0, z: -22.35, rotY: 0, sinkY: 0.06, scale: 1.0, snowR: 2.3 },
    { file: 'f090_snowbank_a.glb', x: -16.2, z: -10.8, rotY: Math.PI / 2, sinkY: 0.06, scale: 1.0, snowR: 2.2 },
    { file: 'f090_snowbank_a.glb', x: 16.2, z: -10.8, rotY: -Math.PI / 2, sinkY: 0.06, scale: 1.0, snowR: 2.2 },
    { file: 'f090_snowbank_a.glb', x: -16.2, z: 12.0, rotY: Math.PI / 2, sinkY: 0.06, scale: 1.0, snowR: 2.2 },
    { file: 'f090_snowbank_a.glb', x: 16.2, z: 12.0, rotY: -Math.PI / 2, sinkY: 0.06, scale: 1.0, snowR: 2.2 },
    { file: 'f090_snowbank_a.glb', x: -11.5, z: 22.8, rotY: 0, sinkY: 0.06, scale: 1.0, snowR: 2.2 },
    { file: 'f090_snowbank_a.glb', x: 11.5, z: 22.8, rotY: 0, sinkY: 0.06, scale: 1.0, snowR: 2.2 },
    // snowbank_c (2.86 × 0.65 × 2.22 m): soft mounds around hero pines, snowmen, fountain & arch pillars
    { file: 'f090_snowbank_c.glb', x: -12.2, z: -16.8, rotY: 0.4, sinkY: 0.08, scale: 1.05, snowR: 1.8 },
    { file: 'f090_snowbank_c.glb', x: 12.2, z: -16.8, rotY: -0.6, sinkY: 0.08, scale: 1.05, snowR: 1.8 },
    { file: 'f090_snowbank_c.glb', x: -8.1, z: 9.2, rotY: 1.1, sinkY: 0.08, scale: 0.78, snowR: 1.4 },
    { file: 'f090_snowbank_c.glb', x: -3.8, z: 14.8, rotY: 0.7, sinkY: 0.09, scale: 0.72, snowR: 1.3 },
    { file: 'f090_snowbank_c.glb', x: 3.8, z: 14.8, rotY: -0.9, sinkY: 0.09, scale: 0.72, snowR: 1.3 },
    { file: 'f090_snowbank_c.glb', x: 7.1, z: 35.2, rotY: 2.0, sinkY: 0.08, scale: 0.9, snowR: 1.6, onTerrain: true },
    { file: 'f090_snowbank_c.glb', x: -3.6, z: 31.5, rotY: 0.2, sinkY: 0.08, scale: 0.95, snowR: 1.5, onTerrain: true },
    { file: 'f090_snowbank_c.glb', x: 6.1, z: 31.5, rotY: -0.3, sinkY: 0.08, scale: 0.95, snowR: 1.5, onTerrain: true },
  ],
};

export const MVP_CHRISTMAS_LAYOUT = CHRISTMAS_MARKET_LAYOUT;

function makeWarmGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0.0, 'rgba(255, 242, 204, 0.90)');
  g.addColorStop(0.22, 'rgba(255, 198, 108, 0.48)');
  g.addColorStop(0.50, 'rgba(255, 152, 62, 0.14)');
  g.addColorStop(0.78, 'rgba(255, 128, 44, 0.03)');
  g.addColorStop(1.0, 'rgba(255, 120, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeroTreeDecorations(height, seed = 0) {
  const decor = new THREE.Group();
  decor.name = 'christmas_tree_decor';

  const bulbCount = 54;
  const bulbGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffb347,
    emissiveIntensity: 1.75,
    roughness: 0.25,
    metalness: 0.1,
  });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  bulbs.castShadow = false;
  bulbs.receiveShadow = false;

  const baubleCount = 26;
  const baubleGeo = new THREE.SphereGeometry(0.135, 10, 8);
  const baubleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x3b0f0a,
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.78,
  });
  const baubles = new THREE.InstancedMesh(baubleGeo, baubleMat, baubleCount);
  baubles.castShadow = false;
  baubles.receiveShadow = false;

  const palette = [
    new THREE.Color(0xc92638),
    new THREE.Color(0xe6b655),
    new THREE.Color(0xf2ede2),
    new THREE.Color(0x287856),
  ];

  const dummy = new THREE.Object3D();
  const radiusAt = (u) => height * 0.305 * Math.pow(1 - u, 0.88) + 0.16;

  for (let i = 0; i < bulbCount; i++) {
    const u = i / (bulbCount - 1);
    const y = height * (0.18 + u * 0.71);
    const r = radiusAt(u) * (0.94 + 0.08 * Math.sin(i * 2.1 + seed));
    const theta = u * Math.PI * 11.0 + seed;
    dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    dummy.scale.setScalar(0.78 + 0.35 * (1 - u));
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  }
  bulbs.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < baubleCount; i++) {
    const u = (i + 0.4) / baubleCount;
    const y = height * (0.20 + u * 0.65);
    const r = radiusAt(u) * 0.96;
    const theta = i * 2.39996 + seed + 0.6;
    dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    dummy.scale.setScalar(0.85 + 0.3 * (1 - u));
    dummy.updateMatrix();
    baubles.setMatrixAt(i, dummy.matrix);
    baubles.setColorAt(i, palette[(i + Math.round(seed)) % palette.length]);
  }
  baubles.instanceMatrix.needsUpdate = true;
  if (baubles.instanceColor) baubles.instanceColor.needsUpdate = true;

  const starGroup = new THREE.Group();
  starGroup.position.set(0, height + 0.14, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffc44d,
    emissiveIntensity: 2.1,
    roughness: 0.18,
    metalness: 0.85,
  });
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.40, 0), starMat);
  starCore.scale.set(0.82, 1.25, 0.36);
  const starCross = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), starMat);
  starCross.rotation.z = Math.PI / 4;
  starCross.scale.set(0.92, 0.92, 0.30);
  starGroup.add(starCore, starCross);

  // Soft warm fairy-light point illumination (2 hero pines + 2 north braziers = 4 total dynamic point lights)
  decor.add(bulbs, baubles, starGroup);
  return {
    group: decor,
    bulbMat,
    starMat,
    starGroup,
    treeLight: null,
    geometries: [bulbGeo, baubleGeo, starCore.geometry, starCross.geometry],
    materials: [bulbMat, baubleMat, starMat],
    phase: seed * 1.7,
  };
}

function createArchFairyLights() {
  const count = 28; // 14 front (+Z) + 14 back (-Z)
  const geo = new THREE.SphereGeometry(0.08, 8, 6);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffe5ae,
    emissive: 0xffb347,
    emissiveIntensity: 1.9,
    roughness: 0.25,
    metalness: 0.1,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const u = i / 13; // 0..1 across span
      const x = THREE.MathUtils.lerp(-3.55, 3.55, u);
      const t = (u - 0.5) * 2; // -1..1
      const y = 5.45 + 1.02 * (1 - t * t);
      const z = side * 0.96;
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(i % 2 === 0 ? 1.05 : 0.82);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx++, dummy.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  return { mesh, geo, mat };
}

function createPillarGlowDecor(glowMat, bulbGeo, bulbMat) {
  const g = new THREE.Group();
  // Soft warm glow halo over the upper lamp cage (~y = 3.30 m)
  const sprite = new THREE.Sprite(glowMat);
  sprite.position.set(0, 3.30, 0);
  sprite.scale.set(1.32, 1.32, 1.0);
  g.add(sprite);

  // Subtle garland fairy-bulb collar ringing the pine wrap (~y = 2.65 m)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const b = new THREE.Mesh(bulbGeo, bulbMat);
    b.position.set(Math.cos(a) * 0.37, 2.64 + (i % 2) * 0.08, Math.sin(a) * 0.37);
    g.add(b);
  }
  return g;
}

function collectSnowZones(layout) {
  const zones = [];
  for (const list of [layout.pines, layout.stalls, layout.hedges, layout.snowmen, layout.sleighs, layout.snowbanks]) {
    for (const item of list) {
      if (item.snowR) zones.push({ x: item.x, z: item.z, r: item.snowR });
    }
  }
  if (layout.gazebo?.snowR) zones.push({ x: layout.gazebo.x, z: layout.gazebo.z, r: layout.gazebo.snowR });
  return zones;
}

export async function loadChristmasMvpProps({
  scene,
  colliders,
  gltfLoader,
  getTerrainHeight,
  mats,
  onShadowDirty,
  prepare = () => {},   // 模型載入後、放進場景前要做的事
  treeLights = [],      // 樹上的光由外面先建好，光源數量不變就不必重編 shader
  layout = CHRISTMAS_MARKET_LAYOUT,
}) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'floor001_christmas_market';
  scene.add(rootGroup);

  const cache = new Map();
  const snowZones = collectSnowZones(layout);
  const treeDecors = [];
  const addedColliders = [];
  const ownedGeoms = [];
  const ownedMats = [];
  const ownedTex = [];
  let archLightMat = null;
  let pillarBulbMat = null;
  let pillarGlowMat = null;
  let disposed = false;

  const glowTex = makeWarmGlowTexture();
  ownedTex.push(glowTex);
  pillarGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd188,
    transparent: true,
    opacity: 0.50,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pillarBulbGeo = new THREE.SphereGeometry(0.055, 6, 5);
  pillarBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffb347,
    emissiveIntensity: 1.65,
    roughness: 0.25,
  });
  ownedGeoms.push(pillarBulbGeo);
  ownedMats.push(pillarGlowMat, pillarBulbMat);

  const loadTemplate = (filename) => {
    if (!cache.has(filename)) {
      const url = new URL(`${PACK_BASE}${filename}`, import.meta.url).href;
      cache.set(
        filename,
        gltfLoader
          .loadAsync(url)
          .then(async (gltf) => {
            await prepare(gltf.scene);
            const box = new THREE.Box3().setFromObject(gltf.scene);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            return { scene: gltf.scene, box, size, center };
          })
          .catch((err) => {
            console.warn('[floor-001][christmas] failed to load prop:', filename, err);
            return null;
          })
      );
    }
    return cache.get(filename);
  };

  function makePropInstance(tpl, { targetHeight = null, scale = 1.0, sinkY = 0.03, castShadow = true, isSmall = true }) {
    const holder = new THREE.Group();
    const model = tpl.scene.clone(true);
    const sc = targetHeight && tpl.size.y > 1e-4 ? targetHeight / tpl.size.y : scale;
    model.scale.setScalar(sc);
    model.position.set(
      -tpl.center.x * sc,
      -tpl.box.min.y * sc - sinkY,
      -tpl.center.z * sc
    );
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
      if (obj.material) {
        obj.material.envMapIntensity = 1.1;
        if (obj.material.map) obj.material.map.anisotropy = isSmall ? 4 : 8;
      }
    });
    holder.add(model);
    return holder;
  }

  function placeY(item) {
    return item.onTerrain ? getTerrainHeight(item.x, item.z) : 0.04;
  }

  function pushCollider(c) {
    colliders.push(c);
    addedColliders.push(c);
  }

  const jobs = [
    ...layout.pines.map((item, idx) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { targetHeight: item.targetHeight, sinkY: item.sinkY, castShadow: true, isSmall: false });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        const decor = createHeroTreeDecorations(item.targetHeight, idx * 2.1 + 0.5);
        holder.add(decor.group);
        decor.treeLight = treeLights[idx] ?? new THREE.PointLight(0xffcb80, 0, 17, 1.7);
        decor.treeLight.position.set(item.x, placeY(item) + item.targetHeight * 0.48, item.z);
        if (!decor.treeLight.parent) rootGroup.add(decor.treeLight);
        treeDecors.push(decor);
        rootGroup.add(holder);
        pushCollider({ x: item.x, z: item.z, r: item.colliderR });
      })
    ),
    ...layout.stalls.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { targetHeight: item.targetHeight, sinkY: item.sinkY, castShadow: true, isSmall: false });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        // top 是擋鏡頭的高度，見 town-camera.js。
        pushCollider({ x: item.x, z: item.z, halfX: item.halfX, halfZ: item.halfZ, top: item.targetHeight });
        rootGroup.add(holder);
      })
    ),
    ...layout.garlandPillars.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: item.sinkY, castShadow: true, isSmall: true });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        holder.add(createPillarGlowDecor(pillarGlowMat, pillarBulbGeo, pillarBulbMat));
        rootGroup.add(holder);
        pushCollider({ x: item.x, z: item.z, r: item.colliderR });
      })
    ),
    ...layout.hedges.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: item.sinkY, castShadow: true, isSmall: true });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        rootGroup.add(holder);
        pushCollider({ x: item.x, z: item.z, halfX: item.halfX, halfZ: item.halfZ });
      })
    ),
    ...layout.snowmen.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: 0.03, castShadow: true, isSmall: true });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        rootGroup.add(holder);
        pushCollider({ x: item.x, z: item.z, r: item.colliderR });
      })
    ),
    ...layout.sleighs.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: 0.03, castShadow: true, isSmall: false });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        rootGroup.add(holder);
        pushCollider({ x: item.x, z: item.z, r: item.colliderR });
      })
    ),
    ...layout.planters.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: item.sinkY, castShadow: true, isSmall: true });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        rootGroup.add(holder);
        pushCollider({ x: item.x, z: item.z, r: item.colliderR });
      })
    ),
    ...layout.snowbanks.map((item) =>
      loadTemplate(item.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { scale: item.scale || 1.0, sinkY: item.sinkY, castShadow: false, isSmall: false });
        holder.position.set(item.x, placeY(item), item.z);
        holder.rotation.y = item.rotY || 0;
        rootGroup.add(holder);
      })
    ),
  ];

  if (layout.arch) {
    const a = layout.arch;
    jobs.push(
      loadTemplate(a.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: a.sinkY, castShadow: true, isSmall: false });
        holder.position.set(a.x, placeY(a), a.z);
        holder.rotation.y = a.rotY || 0;
        const lights = createArchFairyLights();
        archLightMat = lights.mat;
        ownedGeoms.push(lights.geo);
        ownedMats.push(lights.mat);
        holder.add(lights.mesh);
        rootGroup.add(holder);
        for (const p of a.pillars) {
          pushCollider({ x: a.x + p.dx, z: a.z + p.dz, halfX: p.halfX, halfZ: p.halfZ });
        }
      })
    );
  }

  if (layout.gazebo) {
    const gz = layout.gazebo;
    jobs.push(
      loadTemplate(gz.file).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { sinkY: gz.sinkY, castShadow: true, isSmall: false });
        holder.position.set(gz.x, placeY(gz), gz.z);
        holder.rotation.y = gz.rotY || 0;
        rootGroup.add(holder);
        for (const ang of gz.postAngles) {
          pushCollider({
            x: gz.x + Math.cos(ang) * gz.postRadius,
            z: gz.z + Math.sin(ang) * gz.postRadius,
            r: gz.postColliderR,
          });
        }
      })
    );
    jobs.push(
      loadTemplate(gz.brazierFile).then((tpl) => {
        if (!tpl || disposed) return;
        const holder = makePropInstance(tpl, { scale: gz.brazierScale, sinkY: 0.02, castShadow: true, isSmall: true });
        holder.position.set(gz.x, placeY(gz) + (gz.plinthHeight || 0), gz.z);
        // Animated glowing embers + 3-plane GLSL fire (no extra PointLight beyond 4-light budget!)
        const emberGeo = new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
        const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6e1e });
        const ember = new THREE.Mesh(emberGeo, emberMat);
        ember.position.set(0, 0.56, 0);
        holder.add(ember);
        ownedGeoms.push(emberGeo);
        ownedMats.push(emberMat);
        if (mats?.fireMat) {
          const flameGeo = new THREE.PlaneGeometry(0.78, 1.15, 2, 6);
          ownedGeoms.push(flameGeo);
          for (const rot of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
            const flame = new THREE.Mesh(flameGeo, mats.fireMat);
            flame.position.set(0, 1.05, 0);
            flame.rotation.y = rot;
            holder.add(flame);
          }
        }
        rootGroup.add(holder);
        pushCollider({ x: gz.x, z: gz.z, r: gz.brazierColliderR });
      })
    );
  }

  await Promise.all(jobs);
  if (!disposed) onShadowDirty?.();

  return {
    group: rootGroup,
    isOnSnow(x, z) {
      if (layout.gazebo && Math.hypot(x - layout.gazebo.x, z - layout.gazebo.z) <= (layout.gazebo.plinthRadius || 2.48)) {
        return false;
      }
      for (const s of snowZones) {
        if (Math.hypot(x - s.x, z - s.z) <= s.r) return true;
      }
      return false;
    },
    isOnStonePlatform(x, z) {
      return !!(layout.gazebo && Math.hypot(x - layout.gazebo.x, z - layout.gazebo.z) <= (layout.gazebo.plinthRadius || 2.48));
    },
    floorHeightAt(x, z, baseY) {
      const gz = layout.gazebo;
      if (!gz) return baseY;
      const d = Math.hypot(x - gz.x, z - gz.z);
      const rIn = gz.plinthRadius || 2.48;
      const rOut = rIn + 0.38;
      if (d >= rOut) return baseY;
      const plinthY = placeY(gz) + (gz.plinthHeight || 0.62);
      if (d <= rIn) return Math.max(baseY, plinthY);
      const t = 1 - (d - rIn) / (rOut - rIn);
      const smooth = t * t * (3 - 2 * t);
      return Math.max(baseY, THREE.MathUtils.lerp(baseY, plinthY, smooth));
    },
    update(t, nightBoost = 0, reduceMotion = false) {
      if (disposed) return;
      const eveningMult = 1.0 + nightBoost * 0.55;
      for (const d of treeDecors) {
        const twinkle = reduceMotion ? 0 : Math.sin(t * 2.1 + d.phase) * 0.24 + Math.cos(t * 3.7 + d.phase) * 0.12;
        d.bulbMat.emissiveIntensity = (1.65 + twinkle) * eveningMult;
        d.starMat.emissiveIntensity = (1.95 + (reduceMotion ? 0 : Math.sin(t * 1.6 + d.phase) * 0.25)) * eveningMult;
        d.treeLight.intensity = (8.5 + (reduceMotion ? 0 : Math.sin(t * 2.4 + d.phase) * 1.2)) * eveningMult;
        if (!reduceMotion) d.starGroup.rotation.y = Math.sin(t * 0.55 + d.phase) * 0.18;
      }
      if (archLightMat) {
        const pulse = reduceMotion ? 0 : Math.sin(t * 1.8) * 0.22;
        archLightMat.emissiveIntensity = (1.75 + pulse) * eveningMult;
      }
      if (pillarBulbMat) pillarBulbMat.emissiveIntensity = 1.55 * eveningMult;
      if (pillarGlowMat) pillarGlowMat.opacity = Math.min(0.64, 0.34 + nightBoost * 0.26);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      rootGroup.removeFromParent();
      for (const c of addedColliders) {
        const i = colliders.indexOf(c);
        if (i >= 0) colliders.splice(i, 1);
      }
      for (const d of treeDecors) {
        d.geometries.forEach((g) => g.dispose());
        d.materials.forEach((m) => m.dispose());
      }
      ownedGeoms.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTex.forEach((t) => t.dispose());
      cache.clear();
    },
  };
}
