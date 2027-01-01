/**
 * SAO 100 Floors — Floor 015 Textured PBR 3D World, Architecture, NPCs & Monsters
 * Zero greybox / zero binary duplication:
 * - Reuses CC0 1K WebP PBR textures from ../floor-001/textures/pbr/*
 * - Generates Sobel normal/roughness PBR maps for crystalline salt crust, wet mud, basalt & bronze
 * - Smooth walkable terrain heightfield connecting Brinehold (+32m), Saltledge (+28m),
 *   Brine-Mist Fen (+4m), White Crustflat & Rivet-Pillar Hollow (0m), Submerged Quench-Vault (0m),
 *   East Cliffline Walk (+25m), Anchorpost (+22m), and Sunken Sluice Labyrinth (0.5m -> +8m)
 */

import { assetTicket, trackAsset } from './arrival.js';
import * as THREE from 'three';
import { createGround, createPavingMaterial, createPropMaterial, ageForeign, dressMasonry, GROUND_GLSL } from './world-ground.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isFloorFile, readCoreModel, withFileUrl } from './disc/files.js';
import { MeshoptDecoder } from '../floor-010/vendor/libs/meshopt_decoder.module.js';
import { loadEnvGlb } from '../floor-001/env-model-loader.js?v=2';
import { getSharedGltfLoader } from './shared-rig-loader.js';
import {
  gorgeProfile, deckHeightAt, noise2, gorgeWestX, gorgeEastX, causewayDistance, whiteWaterAt, openWaterAt,
  measuredHeight, restackGround, onDrawnGround, maskedSolid, CLIFF_STAIRS, CLIFF_LEDGES, OLD_STAIR_PRINT, stairY, cliffStairHeight, trackDistanceMap, CAUSEWAY, NICHES, NICHE_FLOOR_Y, HOLLOW, PILLARS, DECKS
} from './world-gorge.js';
import { getLayoutPlacements } from './world-scene.js';
import { coreSwap, coreSwapInstances } from './disc/core-swap.js';
import { wardPave, inWards, onWardStreet, wardFlat, wardStep, GUILD_FORT } from './town-wards.js';
import { TOWN, inTown, inMarketStreet, townFlat, townStep } from './town-plan.js';
import { buildBrinehold } from './world-brinehold.js';
import { outside, fieldHeight, walkHeight, deckAt } from './disc/field.js';
import { skylight, LAMP_GLSL } from './world-skylight.js';
import { LITE } from './phone-lite.js';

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

export const BLOOM_LAYER = 1;

const PBR_BASE = '../floor-001/textures/pbr/';
const F15_MODELS_BASE = './assets/models/';
const F15_LOCAL_MODELS_BASE = './models/';
const F15_PBR_BASE = './assets/textures/pbr/';
const _texLoader = new THREE.TextureLoader();
const _imageLoader = new THREE.ImageLoader();
const _pbrBaseCache = new Map();
const _f15GlbCache = new Map();
const _f15InstancedCache = new Map();
const _f15LocalModelCache = new Map();
const _f15LocalInstancedCache = new Map();
let _f15MeshoptLoader = null;

/** This floor's own models come through the shared asset loader (#684); borrowed ones keep the normal request. */
class Floor15ModelLoader extends GLTFLoader {
  load(url, onLoad, onProgress, onError = (err) => console.error(err)) {
    const finish = assetTicket();
    const complete = callback => (...args) => {
      try { return callback?.(...args); } finally { finish(); }
    };
    const accept = complete(onLoad), fail = complete(onError);
    try {
      if (!isFloorFile(url)) return super.load(url, accept, onProgress, fail);
      readCoreModel(url).then(bytes => this.parse(bytes, '', accept, fail)).catch(fail);
    } catch (error) { finish(); throw error; }
  }
}

export function getFloor15ModelLoader() {
  if (!_f15MeshoptLoader) {
    _f15MeshoptLoader = new Floor15ModelLoader();
    _f15MeshoptLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return _f15MeshoptLoader;
}

function _calibrateLocalPbrMaterial(mat, { envMapIntensity = 1.08, roughnessScale = 1.0 } = {}) {
  if (!mat) return;
  const maps = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.aoMap];
  for (let i = 0; i < maps.length; i++) {
    const tex = maps[i];
    if (tex) {
      tex.anisotropy = 8;
      tex.needsUpdate = true;
    }
  }
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = envMapIntensity;
  if (typeof mat.roughness === 'number') mat.roughness = Math.min(0.98, Math.max(0.18, mat.roughness * roughnessScale));
  ageForeign(mat);
  mat.needsUpdate = true;
}

/**
 * Loads a Floor 015 Meshopt + WebP PBR `.glb` from `./models/` using dedicated
 * `GLTFLoader` + `MeshoptDecoder` (../floor-010/vendor/libs/meshopt_decoder.module.js).
 * Returns `null` gracefully on network/decode error so callers keep procedural fallbacks.
 */
export async function loadFloor15Model(filename, {
  targetHeight = null,
  targetMaxHoriz = null,
  sinkY = 0.04,
  envMapIntensity = 1.08,
  roughnessScale = 1.0,
  castShadow = true,
  receiveShadow = true
} = {}) {
  if (!_f15LocalModelCache.has(filename)) {
    const loader = getFloor15ModelLoader();
    const url = `${F15_LOCAL_MODELS_BASE}${filename}`;
    _f15LocalModelCache.set(filename, new Promise((resolve) => {
      loader.load(
        url,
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
            n.castShadow = castShadow;
            n.receiveShadow = receiveShadow;
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            for (let i = 0; i < mats.length; i++) {
              _calibrateLocalPbrMaterial(mats[i], { envMapIntensity, roughnessScale });
            }
          });
          resolve({ root, box, size, center });
        },
        undefined,
        (err) => {
          console.warn(`[Floor015] Fallback active; failed to load ./models/${filename}:`, err);
          resolve(null);
        }
      );
    }));
  }

  const cached = await _f15LocalModelCache.get(filename);
  if (!cached) return null;
  const clone = cached.root.clone(true);
  clone.traverse((n) => {
    if (!n.isMesh) return;
    n.castShadow = castShadow;
    n.receiveShadow = receiveShadow;
  });
  let s = 1.0;
  if (targetHeight && cached.size.y > 0.001) {
    s = targetHeight / cached.size.y;
  } else if (targetMaxHoriz) {
    const horiz = Math.max(cached.size.x, cached.size.z, 0.001);
    s = targetMaxHoriz / horiz;
  }
  clone.scale.setScalar(s);
  clone.position.set(
    -cached.center.x * s,
    -cached.box.min.y * s - sinkY,
    -cached.center.z * s
  );
  const group = new THREE.Group();
  group.add(clone);
  return { group, scale: s, size: cached.size.clone().multiplyScalar(s) };
}

/**
 * Extracts a single merged BufferGeometry + calibrated PBR Material from `./models/<filename>`
 * for 1-draw-call `THREE.InstancedMesh` placement (cliffs, Brinehold houses, steel pillars).
 */
export async function extractFloor15InstancedModel(filename, {
  targetHeight = null,
  sinkY = 0.0,
  envMapIntensity = 1.06,
  roughnessScale = 1.0,
  decorateMaterial = null
} = {}) {
  const key = `${filename}::${targetHeight ?? 'raw'}::${sinkY}`;
  if (_f15LocalInstancedCache.has(key)) return _f15LocalInstancedCache.get(key);

  const promise = (async () => {
    const loader = getFloor15ModelLoader();
    const url = `${F15_LOCAL_MODELS_BASE}${filename}`;
    const gltf = await new Promise((resolve) => {
      loader.load(url, resolve, undefined, (err) => {
        console.warn(`[Floor015] Instanced fallback active for ./models/${filename}:`, err);
        resolve(null);
      });
    });
    if (!gltf?.scene) return null;

    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const s = (targetHeight && size.y > 0.001) ? (targetHeight / size.y) : 1.0;
    const normMat = new THREE.Matrix4().compose(
      new THREE.Vector3(-center.x * s, -box.min.y * s - sinkY, -center.z * s),
      new THREE.Quaternion(),
      new THREE.Vector3(s, s, s)
    );

    const toFloat32 = (attr, itemSize) => {
      const out = new Float32Array(attr.count * itemSize);
      for (let i = 0; i < attr.count; i++) {
        out[i * itemSize] = attr.getX(i);
        if (itemSize >= 2) out[i * itemSize + 1] = attr.getY(i);
        if (itemSize >= 3) out[i * itemSize + 2] = attr.getZ(i);
      }
      return new THREE.BufferAttribute(out, itemSize);
    };

    const geos = [];
    let sharedMat = null;
    root.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      if (!sharedMat) {
        const m = Array.isArray(n.material) ? n.material[0] : n.material;
        if (m) {
          sharedMat = m.clone();
          _calibrateLocalPbrMaterial(sharedMat, { envMapIntensity, roughnessScale });
        }
      }
      const g = n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone();
      if (g.attributes.position) g.setAttribute('position', toFloat32(g.attributes.position, 3));
      if (g.attributes.normal) g.setAttribute('normal', toFloat32(g.attributes.normal, 3));
      if (g.attributes.uv) g.setAttribute('uv', toFloat32(g.attributes.uv, 2));
      const mWorld = new THREE.Matrix4().multiplyMatrices(normMat, n.matrixWorld);
      g.applyMatrix4(mWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          g.deleteAttribute(attr);
        }
      }
      geos.push(g);
    });

    if (!geos.length || !sharedMat) return null;
    const geometry = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
    if (geos.length > 1) {
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
    }
    geometry.computeBoundingSphere();
    if (decorateMaterial) decorateMaterial(sharedMat);
    sharedMat.needsUpdate = true;
    return { geometry, material: sharedMat, size: size.multiplyScalar(s) };
  })();

  _f15LocalInstancedCache.set(key, promise);
  return promise;
}

const _extInstancedCache = new Map();
const _extModelCache = new Map();

/**
 * Unified cached GLB InstancedMesh extractor for ANY relative path:
 * supports ../../shared/models/*, ../floor-001/models/env/*, ../../shared/winter-christmas-pack/props/*, ./models/*
 */
export function extractExternalInstancedModel(url, {
  targetHeight = null,
  targetMaxHoriz = null,
  sinkY = 0.04,
  envMapIntensity = 0.96,
  roughnessScale = 1.05,
  decorateMaterial = null
} = {}) {
  const key = `${url}::${targetHeight ?? 'raw'}::${targetMaxHoriz ?? 'raw'}::${sinkY}`;
  if (_extInstancedCache.has(key)) return _extInstancedCache.get(key);

  const promise = (async () => {
    const loader = getFloor15ModelLoader();
    const gltf = await new Promise((resolve) => {
      loader.load(url, resolve, undefined, (err) => {
        console.warn(`[Floor015] External instanced load skipped for ${url}:`, err?.message || err);
        resolve(null);
      });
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

    const toFloat32 = (attr, itemSize) => {
      const out = new Float32Array(attr.count * itemSize);
      for (let i = 0; i < attr.count; i++) {
        out[i * itemSize] = attr.getX(i);
        if (itemSize >= 2) out[i * itemSize + 1] = attr.getY(i);
        if (itemSize >= 3) out[i * itemSize + 2] = attr.getZ(i);
      }
      return new THREE.BufferAttribute(out, itemSize);
    };

    const geos = [];
    let sharedMat = null;
    root.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      if (!sharedMat) {
        const m = Array.isArray(n.material) ? n.material[0] : n.material;
        if (m) {
          sharedMat = m.clone();
          _calibrateLocalPbrMaterial(sharedMat, { envMapIntensity, roughnessScale });
        }
      }
      const g = n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone();
      if (g.attributes.position) g.setAttribute('position', toFloat32(g.attributes.position, 3));
      if (g.attributes.normal) g.setAttribute('normal', toFloat32(g.attributes.normal, 3));
      if (g.attributes.uv) g.setAttribute('uv', toFloat32(g.attributes.uv, 2));
      const mWorld = new THREE.Matrix4().multiplyMatrices(normMat, n.matrixWorld);
      g.applyMatrix4(mWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          g.deleteAttribute(attr);
        }
      }
      geos.push(g);
    });

    if (!geos.length || !sharedMat) return null;
    const geometry = geos.length === 1 ? geos[0] : BufferGeometryUtils.mergeGeometries(geos, false);
    if (geos.length > 1) {
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
    }
    geometry.computeBoundingSphere();
    if (decorateMaterial) decorateMaterial(sharedMat);
    sharedMat.needsUpdate = true;
    return { geometry, material: sharedMat, size: size.multiplyScalar(s) };
  })();

  _extInstancedCache.set(key, promise);
  return promise;
}

/**
 * Loads and caches a single hero/landmark GLB from ANY relative URL (zero duplication).
 */
export function loadExternalModel(url, {
  targetHeight = null,
  sinkY = 0.04,
  envMapIntensity = 1.0,
  roughnessScale = 1.06,
  castShadow = true,
  receiveShadow = true,
  decorateMaterial = null
} = {}) {
  const key = `${url}::${targetHeight ?? 'raw'}::${sinkY}`;
  if (!_extModelCache.has(key)) {
    const loader = getFloor15ModelLoader();
    _extModelCache.set(key, new Promise((resolve) => {
      loader.load(url, (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        root.traverse((n) => {
          if (!n.isMesh) return;
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          ms.forEach((m) => {
            _calibrateLocalPbrMaterial(m, { envMapIntensity, roughnessScale });
            if (decorateMaterial) decorateMaterial(m);
          });
        });
        resolve({ root, box, size, center });
      }, undefined, () => resolve(null));
    }));
  }
  return _extModelCache.get(key).then((cached) => {
    if (!cached) return null;
    const clone = cached.root.clone(true);
    const s = (targetHeight && cached.size.y > 0.001) ? (targetHeight / cached.size.y) : 1.0;
    clone.scale.setScalar(s);
    clone.position.set(-cached.center.x * s, -cached.box.min.y * s - sinkY, -cached.center.z * s);
    clone.traverse((n) => {
      if (!n.isMesh) return;
      n.castShadow = castShadow;
      n.receiveShadow = receiveShadow;
    });
    const g = new THREE.Group();
    g.add(clone);
    return { group: g, size: cached.size.clone().multiplyScalar(s), scale: s };
  });
}

function _loadCachedPbr(url, rx, ry, isColor = false) {
  const key = `${url}|${isColor ? 1 : 0}`;
  let entry = _pbrBaseCache.get(key);
  if (!entry) {
    const clones = [];
    const finish = assetTicket();
    const base = _texLoader.load(url, () => {
      for (const texture of clones.splice(0)) texture.needsUpdate = true;
      finish();
    }, undefined, finish);
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.repeat.set(rx, ry);
    base.anisotropy = 8;
    base.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    entry = { base, rx, ry, clones };
    _pbrBaseCache.set(key, entry);
    return base;
  }
  if (entry.rx === rx && entry.ry === ry) return entry.base;
  const dup = new THREE.Texture(); // Texture.clone flags an undecoded image for upload.
  dup.wrapS = dup.wrapT = THREE.RepeatWrapping;
  dup.repeat.set(rx, ry);
  dup.anisotropy = 8;
  dup.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  dup.source = entry.base.source; if (dup.image) dup.needsUpdate = true;
  if (!dup.image) entry.clones.push(dup);
  return dup;
}

function loadPbr(file, rx, ry, isColor = false) {
  return _loadCachedPbr(`${PBR_BASE}${file}`, rx, ry, isColor);
}

function loadFloor15Pbr(file, rx, ry, isColor = false) {
  // Same contract as TextureLoader.load: the texture is returned at once and its picture arrives later (#684).
  const path = `${F15_PBR_BASE}${file}`;
  const key = `f15|${path}|${isColor ? 1 : 0}`;
  let entry = _pbrBaseCache.get(key);
  if (!entry) {
    const clones = [];
    const base = new THREE.Texture();
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.repeat.set(rx, ry);
    base.anisotropy = 8;
    base.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    const finish = assetTicket();
    withFileUrl(path, (url) => _imageLoader.loadAsync(url), { now: true })
      .then((image) => {
        base.image = image;
        base.needsUpdate = true;
        for (const texture of clones.splice(0)) texture.needsUpdate = true;
      })
      .catch((err) => { if (err?.name !== 'AbortError') console.warn(`Floor 015: ${file}`, err); }).finally(finish);
    entry = { base, rx, ry, clones };
    _pbrBaseCache.set(key, entry);
    return base;
  }
  if (entry.rx === rx && entry.ry === ry) return entry.base;
  const dup = new THREE.Texture(); // Texture.clone flags an undecoded image for upload.
  dup.wrapS = dup.wrapT = THREE.RepeatWrapping;
  dup.repeat.set(rx, ry);
  dup.anisotropy = 8;
  dup.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  dup.source = entry.base.source; if (dup.image) dup.needsUpdate = true;
  if (!dup.image) entry.clones.push(dup);
  return dup;
}

/**
 * Auto-aligns a loaded GLB group's world BoundingBox height, X/Z center, and ground min.y
 * to an existing procedural placeholder object so it never floats or sinks into terrain.
 */
export function alignGlbToPlaceholderBox(glbGroup, placeholderObj, { sinkY = 0.0 } = {}) {
  if (!glbGroup || !placeholderObj) return;
  placeholderObj.updateMatrixWorld(true);
  const targetBox = new THREE.Box3().setFromObject(placeholderObj);
  if (targetBox.isEmpty()) return;
  const targetSize = new THREE.Vector3();
  const targetCenter = new THREE.Vector3();
  targetBox.getSize(targetSize);
  targetBox.getCenter(targetCenter);

  glbGroup.position.set(0, 0, 0);
  glbGroup.scale.set(1, 1, 1);
  glbGroup.updateMatrixWorld(true);
  const srcBox = new THREE.Box3().setFromObject(glbGroup);
  if (srcBox.isEmpty()) return;
  const srcSize = new THREE.Vector3();
  const srcCenter = new THREE.Vector3();
  srcBox.getSize(srcSize);
  srcBox.getCenter(srcCenter);

  const scaleY = srcSize.y > 0.001 ? (targetSize.y / srcSize.y) : 1.0;
  glbGroup.scale.setScalar(scaleY);
  glbGroup.position.set(
    targetCenter.x - srcCenter.x * scaleY,
    targetBox.min.y - srcBox.min.y * scaleY - sinkY,
    targetCenter.z - srcCenter.z * scaleY
  );
  glbGroup.updateMatrixWorld(true);
}

/**
 * Ensures any glTF mesh/material carries valid TEXCOORD_1 (`uv1`) and binds
 * baked Cycles AO/soft-shadow `aoMap` strictly to UV channel 1 (Three.js r170+).
 */
export function ensureBakedUv1AoMaterial(mesh, { aoMapIntensity = 1.0, envMapIntensity = 1.05 } = {}) {
  if (!mesh || !mesh.isMesh) return;
  const geo = mesh.geometry;
  if (geo && !geo.attributes.uv1 && geo.attributes.uv) {
    geo.setAttribute('uv1', geo.attributes.uv.clone());
  }
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (!m) continue;
    const maps = [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap, m.aoMap];
    for (const tex of maps) {
      if (tex) {
        tex.anisotropy = 8;
        if (tex.image) tex.needsUpdate = true;
      }
    }
    if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
    if (m.aoMap) {
      m.aoMap.colorSpace = THREE.NoColorSpace;
      m.aoMap.channel = 1; // Bind strictly to TEXCOORD_1 (uv1)
      m.aoMapIntensity = aoMapIntensity;
    }
    m.envMapIntensity = envMapIntensity;
    m.needsUpdate = true;
  }
}

/**
 * Loads a Floor 015 Cycles-baked Meshopt PBR `.glb` from `./assets/models/`
 * (strictly MeshoptDecoder, zero DRACOLoader) with verified `uv1` `aoMap` binding.
 */
export async function loadFloor15BakedGlb(filename, {
  targetHeight = null,
  sinkY = 0.04,
  aoMapIntensity = 1.0,
  envMapIntensity = 1.05,
  castShadow = false
} = {}) {
  if (!_f15GlbCache.has(filename)) {
    const loader = getSharedGltfLoader();
    const url = `${F15_MODELS_BASE}${filename}`;
    _f15GlbCache.set(filename, new Promise((resolve) => {
      loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          root.traverse((n) => {
            if (n.isMesh) {
              // Baked static landmarks carry pre-baked Cycles AO + 5500K soft shadows on uv1;
              // disabling duplicate dynamic castShadow saves shadow-map draw calls.
              n.castShadow = castShadow;
              n.receiveShadow = true;
              ensureBakedUv1AoMaterial(n, { aoMapIntensity, envMapIntensity });
            }
          });
          resolve({ root, box, size, center });
        },
        undefined,
        (err) => {
          console.warn(`[Floor015] Failed to load baked GLB ${filename}:`, err);
          resolve(null);
        }
      );
    }));
  }

  const cached = await _f15GlbCache.get(filename);
  if (!cached) return null;
  const clone = cached.root.clone(true);
  clone.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = castShadow;
      n.receiveShadow = true;
    }
  });
  const s = (targetHeight && cached.size.y > 0.001) ? (targetHeight / cached.size.y) : 1.0;
  clone.scale.setScalar(s);
  clone.position.set(
    -cached.center.x * s,
    -cached.box.min.y * s - sinkY,
    -cached.center.z * s
  );
  const group = new THREE.Group();
  group.add(clone);
  return { group, scale: s, size: cached.size };
}

/**
 * Extracts and normalizes geometry (preserving position, normal, uv AND uv1/TEXCOORD_1)
 * plus calibrated PBR material (`aoMap` on channel 1) from a Floor 015 Meshopt `.glb`
 * for zero-overhead `THREE.InstancedMesh` batch placement (pines, crabs, pillars, etc.).
 */
export async function extractGlbInstancedAsset(filename, {
  targetHeight = 1.0,
  sinkY = 0.0,
  aoMapIntensity = 0.95,
  envMapIntensity = 1.05
} = {}) {
  const cacheKey = `${filename}::${targetHeight}::${sinkY}`;
  if (_f15InstancedCache.has(cacheKey)) return _f15InstancedCache.get(cacheKey);

  const promise = (async () => {
    const loader = getSharedGltfLoader();
    const url = `${F15_MODELS_BASE}${filename}`;
    const gltf = await trackAsset(new Promise((resolve) => {
      loader.load(url, resolve, undefined, (err) => {
        console.warn(`[Floor015] Failed to load instanced GLB ${filename}:`, err);
        resolve(null);
      });
    }));
    if (!gltf?.scene) return null;

    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const s = size.y > 0.001 ? (targetHeight / size.y) : 1.0;
    const normMat = new THREE.Matrix4().compose(
      new THREE.Vector3(-center.x * s, -box.min.y * s - sinkY, -center.z * s),
      new THREE.Quaternion(),
      new THREE.Vector3(s, s, s)
    );

    const dequantizeAttrToFloat32 = (attr, itemSize) => {
      const out = new Float32Array(attr.count * itemSize);
      for (let i = 0; i < attr.count; i++) {
        out[i * itemSize] = attr.getX(i);
        if (itemSize >= 2) out[i * itemSize + 1] = attr.getY(i);
        if (itemSize >= 3) out[i * itemSize + 2] = attr.getZ(i);
      }
      return new THREE.BufferAttribute(out, itemSize);
    };

    const bakedGeos = [];
    let sharedMat = null;
    root.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      ensureBakedUv1AoMaterial(n, { aoMapIntensity, envMapIntensity });
      if (!sharedMat) {
        const m = Array.isArray(n.material) ? n.material[0] : n.material;
        if (m) sharedMat = m.clone();
      }
      const g = n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone();
      // De-quantize KHR_mesh_quantization (Uint16/Int16/Int8) attributes to Float32 before baking matrixWorld!
      if (g.attributes.position) g.setAttribute('position', dequantizeAttrToFloat32(g.attributes.position, 3));
      if (g.attributes.normal) g.setAttribute('normal', dequantizeAttrToFloat32(g.attributes.normal, 3));
      if (g.attributes.uv) g.setAttribute('uv', dequantizeAttrToFloat32(g.attributes.uv, 2));
      if (g.attributes.uv1) g.setAttribute('uv1', dequantizeAttrToFloat32(g.attributes.uv1, 2));

      const mWorld = new THREE.Matrix4().multiplyMatrices(normMat, n.matrixWorld);
      g.applyMatrix4(mWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      if (!g.attributes.uv1) {
        g.setAttribute('uv1', g.attributes.uv.clone());
      }
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'uv1') {
          g.deleteAttribute(attr);
        }
      }
      bakedGeos.push(g);
    });

    if (!bakedGeos.length || !sharedMat) return null;
    const geometry = bakedGeos.length === 1
      ? bakedGeos[0]
      : BufferGeometryUtils.mergeGeometries(bakedGeos, false);
    if (bakedGeos.length > 1) {
      for (let i = 0; i < bakedGeos.length; i++) bakedGeos[i].dispose();
    }
    geometry.computeBoundingSphere();
    if (sharedMat.aoMap) {
      sharedMat.aoMap.channel = 1;
      sharedMat.aoMapIntensity = aoMapIntensity;
    }
    sharedMat.envMapIntensity = envMapIntensity;
    sharedMat.needsUpdate = true;
    return { geometry, material: sharedMat };
  })();

  _f15InstancedCache.set(cacheKey, promise);
  return promise;
}

function makeSaltCrustPbr() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ddd8ce';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4.5;
    ctx.fillStyle = Math.random() < 0.55 ? 'rgba(255,252,245,0.45)' : 'rgba(145,152,158,0.28)';
    ctx.fillRect(x, y, r, r * 0.8);
  }
  ctx.strokeStyle = 'rgba(110,120,128,0.34)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 28; i++) {
    const x0 = Math.random() * size, y0 = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (Math.random() - 0.5) * 44, y0 + (Math.random() - 0.5) * 44);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeTeleportSealTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;
  ctx.strokeStyle = 'rgba(125, 224, 255, 0.94)';
  [230, 212, 166, 152, 96].forEach((r, idx) => {
    ctx.lineWidth = idx % 2 === 0 ? 3.5 : 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 166, cy + Math.sin(a) * 166);
    ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Shared 512x512 seamless multi-octave procedural noise field (Floor 041 pattern).
 * Explicitly uses THREE.NoColorSpace so linear/shader sampling isn't warped by sRGB gamma.
 */
export function createFloor15NoiseField() {
  let seed = 15041;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const n = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d');
  c.fillStyle = 'white';
  c.fillRect(0, 0, n, n);
  for (let k = 4; k <= 256; k *= 2) {
    const l = document.createElement('canvas');
    l.width = l.height = k;
    const a = l.getContext('2d');
    const d = a.createImageData(k, k);
    for (let j = 0; j < d.data.length; j += 4) {
      d.data[j] = rnd() * 255;
      d.data[j + 1] = rnd() * 255;
      d.data[j + 2] = rnd() * 255;
      d.data[j + 3] = 255;
    }
    a.putImageData(d, 0, 0);
    c.globalAlpha = k === 4 ? 1 : 0.32;
    for (let i = -1; i < 2; i++) {
      for (let j = -1; j < 2; j++) c.drawImage(l, i * n, j * n, n, n);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Floor-041-inspired 1024px Radial Tide-Compass Stone Tesserae Mosaic for Brinehold Teleport Dais */
function makeTideCompassMosaic() {
  let seed = 1581;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const n = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d');
  c.fillStyle = '#ddd6c6';
  c.fillRect(0, 0, n, n);
  c.translate(512, 512);

  function ring(r, w, col) {
    c.lineWidth = w;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = col;
    c.stroke();
  }

  // 6 coastal tide wave spirals in fjord navy & turquoise
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 3);
    c.fillStyle = '#19496e';
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(186, -42, 178, 190, 408, 82);
    c.bezierCurveTo(340, 178, 206, 224, 128, 96);
    c.quadraticCurveTo(78, 20, 0, 0);
    c.fill();
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.arc(258, 94, 54 - k * 14, 0.2, 5.65);
      c.strokeStyle = ['#236c96', '#e6dfd0', '#489ba8'][k];
      c.lineWidth = 13;
      c.stroke();
    }
    c.beginPath();
    c.moveTo(30, 4);
    c.bezierCurveTo(212, -6, 138, 172, 402, 82);
    c.strokeStyle = '#5bb5be';
    c.lineWidth = 5;
    c.stroke();
  }

  // Concentric bronze & slate-blue tide clock rings
  for (const [r, w, col] of [
    [52, 42, '#c8974e'],
    [34, 44, '#153a5c'],
    [22, 3, '#ebe3cf'],
    [418, 6, '#cf9645'],
    [436, 11, '#2b7799'],
    [468, 42, '#163d66'],
    [493, 7, '#c28c45'],
    [505, 6, '#24628c']
  ]) ring(r, w, col);

  // 72 compass teeth (12 major tide-hour bronze diamonds)
  for (let i = 0; i < 72; i++) {
    c.rotate((2 * Math.PI) / 72);
    c.fillStyle = i % 6 === 0 ? '#e3a54a' : '#e6dcc8';
    c.beginPath();
    c.moveTo(451, 0);
    c.lineTo(468, i % 6 === 0 ? -15 : -11);
    c.lineTo(485, 0);
    c.lineTo(468, i % 6 === 0 ? 15 : 11);
    c.fill();
  }

  // Concentric stone mosaic tesserae grout grid
  for (let j = 10; j < 508; j += 10) {
    ring(j, 0.9, 'rgba(130,122,108,0.55)');
    for (let a = 0; a < 6.283; a += 10 / j) {
      c.beginPath();
      c.moveTo(j * Math.cos(a), j * Math.sin(a));
      c.lineTo((j + 10) * Math.cos(a), (j + 10) * Math.sin(a));
      c.lineWidth = 0.85;
      c.strokeStyle = 'rgba(145,136,120,0.5)';
      c.stroke();
      c.fillStyle = pick(['rgba(255,250,232,0.18)', 'rgba(32,40,54,0.14)', 'rgba(92,76,56,0.14)', 'rgba(240,248,255,0.12)']);
      c.save();
      c.rotate(a);
      c.fillRect(j + 0.8, 0.8, 8.2, 8.2);
      c.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * v4.0 Ultimate World-Space Triplanar Micro-Surface Normal + Dry/Wet Roughness Separation
 * + Master Coastal Palette Harmonizer + Zero-Point-Light Dusk Glow Pools via onBeforeCompile.
 */
export function injectWorldWeathering(material, noiseField, duskUniform, waterLevelUniform, {
  grainStrength = 0.28,
  saltStrength = 0.36,
  duskPools = true,
  harmonyStrength = 0.16,
  microNormalStrength = 0.22,
  key = 'std'
} = {}) {
  const isPbr = !!(material.isMeshStandardMaterial || material.isMeshPhysicalMaterial);
  material.customProgramCacheKey = () => `f015-world-weather-v5-${key}`;
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uCoastNoise = { value: noiseField };
    sh.uniforms.uDusk = duskUniform;
    sh.uniforms.uWaterY = waterLevelUniform;
    sh.uniforms.uMasterTint = { value: new THREE.Color(0xd8d2c5) };

    sh.vertexShader =
      'varying vec3 vF15Site;\nvarying vec3 vF15Norm;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          vF15Site = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          vF15Norm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #elif defined( USE_BATCHING )
          vF15Site = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;
          vF15Norm = normalize(mat3(modelMatrix) * mat3(batchingMatrix) * objectNormal);
        #else
          vF15Site = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vF15Norm = normalize(mat3(modelMatrix) * objectNormal);
        #endif`
      );

    let frag =
      'uniform sampler2D uCoastNoise; uniform float uDusk; uniform float uWaterY; uniform vec3 uMasterTint; varying vec3 vF15Site; varying vec3 vF15Norm;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float f15DampMask = 0.0;
        float f15MicroH = 0.0;
        {
          vec3 wp = vF15Site;
          vec3 wn = abs(normalize(vF15Norm));
          vec3 triW = wn / max(wn.x + wn.y + wn.z, 1e-5);
          vec3 tp = wp * 0.48;
          vec3 triN = texture2D(uCoastNoise, tp.zy).rgb * triW.x
                    + texture2D(uCoastNoise, tp.xz).rgb * triW.y
                    + texture2D(uCoastNoise, tp.xy).rgb * triW.z;
          vec3 triFine = texture2D(uCoastNoise, tp.zy * 2.4).rgb * triW.x
                       + texture2D(uCoastNoise, tp.xz * 2.4).rgb * triW.y
                       + texture2D(uCoastNoise, tp.xy * 2.4).rgb * triW.z;

          // 1. Master Coastal Palette Harmonizer (eliminates multi-source asset tone clash)
          float rawLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, uMasterTint * (rawLuma * 1.24), ${harmonyStrength.toFixed(3)});

          // 2. Triplanar weathering grain & stone patina
          float grain = triFine.g - 0.5;
          vec3 fleck = triN - 0.5;
          float patina = grain * ${(grainStrength * 1.05).toFixed(3)} + fleck.g * ${(grainStrength * 0.80).toFixed(3)} + fleck.r * 0.08;
          diffuseColor.rgb *= clamp(1.0 + patina, 0.72, 1.24);
          // Soot washes down vertical faces. Retain the damp grain under the
          // salt line even when a façade is rotated or instantiated.
          vec2 runUV = vec2(wp.x+wp.z,wp.y*.062)*.38;
          float trail = texture2D(uCoastNoise,runUV+vec2(grain*.013,0.)).r;
          float stain = smoothstep(.46,.81,trail)*(1.-wn.y);
          diffuseColor.rgb *= mix(vec3(1.),vec3(.67,.69,.71),stain);
          f15MicroH = triFine.r * 0.65 + triN.g * 0.35 - stain*.08;

          // 3. Capillary tide dampness above live waterline (restrict to low tidal zone; never wet dry town masonry!)
          float tideBand = 1.0 - smoothstep(0.02, 1.55, wp.y - uWaterY);
          f15DampMask = clamp(tideBand * smoothstep(-0.18, 0.24, fleck.b + grain * 0.45), 0.0, 1.0);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.66, 0.70), f15DampMask * ${saltStrength.toFixed(3)});

          // 4. High-tide mineral salt frost ring around +18m canyon mark (subtle organic mineral crust + runoff streaks)
          float saltWave = (fleck.b + grain * 0.55) * 2.2;
          float saltCore = exp(-pow(abs(wp.y - (18.0 + saltWave * 0.55)) * 0.52, 2.0));
          float saltDrip = exp(-pow(abs(wp.y - (16.0 + saltWave * 0.75)) * 0.36, 2.0)) * smoothstep(0.06, 0.34, triN.r - 0.5);
          float saltLine = clamp((saltCore * 0.75 + saltDrip * 0.45) * smoothstep(-0.12, 0.28, fleck.b + grain * 0.45), 0.0, 1.0);
          float cliffGate = smoothstep(0.22, 0.68, 1.0 - abs(vF15Norm.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.75, 0.71), saltLine * (0.12 + 0.26 * cliffGate));
        }`
      );

    if (isPbr) {
      // 5. Dry/Wet Roughness Separation (wet waterline/plaza plinth catches crisp IBL reflections)
      frag = frag.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(roughnessFactor, 0.17, smoothstep(0.30, 0.78, f15DampMask)), 0.14, 0.98);`
      );
      // 6. UV-free World-Space Derivative Micro-Normal Perturbation (crisp 1m stone/timber relief)
      if (microNormalStrength > 0.01) {
        frag = frag.replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            float f15DistFade = 1.0 - smoothstep(14.0, 58.0, length(vViewPosition));
            vec3 f15DpDx = dFdx(vViewPosition);
            vec3 f15DpDy = dFdy(vViewPosition);
            float f15DhDx = dFdx(f15MicroH);
            float f15DhDy = dFdy(f15MicroH);
            vec3 f15SurfGrad = normalize(cross(f15DpDy, normal) * f15DhDx + cross(normal, f15DpDx) * f15DhDy + vec3(1e-6));
            float f15GradMag = clamp(length(vec2(f15DhDx, f15DhDy)) * 28.0, 0.0, 1.0);
            normal = normalize(normal - f15SurfGrad * (f15GradMag * ${microNormalStrength.toFixed(3)} * f15DistFade));
          }`
        );
      }
    }

    frag = frag.replace(
      '#include <opaque_fragment>',
      duskPools
        ? `{
            vec3 wp = vF15Site;
            // Zero-point-light warm amber glow pools around Brinehold Harbor, Forge, Inn & Anchorpost + Teleport Cyan
            float innPool = exp(-0.13 * length(wp - vec3(-95.0, 34.0, 19.0)));
            float forgePool = exp(-0.16 * length(wp - vec3(-90.5, 33.5, -21.0)));
            float bellPool = exp(-0.11 * length(wp - vec3(-78.0, 35.0, 26.0)));
            float streetPool = exp(-0.08 * abs(wp.z) - 0.14 * abs(wp.y - 34.5)) * smoothstep(-116.0, -104.0, wp.x) * (1.0 - smoothstep(-64.0, -54.0, wp.x));
            float anchorPool = exp(-0.12 * length(wp - vec3(44.0, 23.5, -122.5)));
            float warm = (innPool * 0.85 + forgePool * 1.15 + bellPool * 0.65 + streetPool * 0.48 + anchorPool * 0.95);
            float gatePool = exp(-0.18 * length(wp - vec3(-108.0, 33.2, 0.0)));
            outgoingLight += diffuseColor.rgb * (
              vec3(1.12, 0.56, 0.18) * warm * (0.14 + 0.92 * uDusk) +
              vec3(0.14, 0.62, 1.05) * gatePool * (0.28 + 0.75 * uDusk)
            );
          }
          #include <opaque_fragment>`
        : '#include <opaque_fragment>'
    );
    sh.fragmentShader = frag;
  };
  return material;
}

export function createFloor15Materials() {
  const noiseField = createFloor15NoiseField();
  const duskUniform = { value: 0.0 };
  const waterLevelUniform = { value: 0.25 };

  const basalt = injectWorldWeathering(
    new THREE.MeshStandardMaterial({
      map: loadFloor15Pbr('floor15_basalt_cliff_albedo.webp', 3, 3, true),
      normalMap: loadFloor15Pbr('floor15_basalt_cliff_normal.webp', 3, 3, false),
      roughnessMap: loadFloor15Pbr('floor15_basalt_cliff_roughness.webp', 3, 3, false),
      color: 0xd2ccc0,
      roughness: 0.94,
      metalness: 0.0
    }),
    noiseField, duskUniform, waterLevelUniform,
    { grainStrength: 0.24, saltStrength: 0.36, duskPools: true, key: 'basalt' }
  );

  const ground = createGround();
  const cobble = createPavingMaterial(ground);

  const wood = injectWorldWeathering(
    new THREE.MeshStandardMaterial({
      map: loadFloor15Pbr('floor15_resin_timber_albedo.webp', 2, 2, true),
      normalMap: loadFloor15Pbr('floor15_resin_timber_normal.webp', 2, 2, false),
      roughnessMap: loadFloor15Pbr('floor15_resin_timber_roughness.webp', 2, 2, false),
      color: 0xd8c8b6,
      roughness: 0.86,
      metalness: 0.05
    }),
    noiseField, duskUniform, waterLevelUniform,
    { grainStrength: 0.20, saltStrength: 0.30, duskPools: true, key: 'wood' }
  );

  const plaster = injectWorldWeathering(
    new THREE.MeshStandardMaterial({
      map: loadPbr('plaster_diff.webp', 2, 2, true),
      normalMap: loadPbr('plaster_nor.webp', 2, 2, false),
      roughnessMap: loadPbr('plaster_rough.webp', 2, 2, false),
      color: 0xe6dfd3,
      roughness: 0.88,
      metalness: 0.02
    }),
    noiseField, duskUniform, waterLevelUniform,
    { grainStrength: 0.24, saltStrength: 0.34, duskPools: true, key: 'plaster' }
  );

  const steel = injectWorldWeathering(
    new THREE.MeshStandardMaterial({
      map: loadPbr('dark_iron_diff.webp', 3, 4, true),
      normalMap: loadPbr('dark_iron_nor.webp', 3, 4, false),
      roughnessMap: loadPbr('dark_iron_rough.webp', 3, 4, false),
      color: 0x6e6a64,
      roughness: 0.46,
      metalness: 0.78
    }),
    noiseField, duskUniform, waterLevelUniform,
    { grainStrength: 0.32, saltStrength: 0.42, duskPools: true, key: 'steel' }
  );

  const bronze = injectWorldWeathering(
    new THREE.MeshStandardMaterial({
      color: 0xc99a54,
      roughness: 0.36,
      metalness: 0.82
    }),
    noiseField, duskUniform, waterLevelUniform,
    { grainStrength: 0.22, saltStrength: 0.30, duskPools: true, key: 'bronze' }
  );

  ageForeign(basalt);
  dressMasonry(basalt, ground);
  ageForeign(steel);

  return {
    ground,
    prop: createPropMaterial(ground),
    noiseField,
    duskUniform,
    waterLevelUniform,
    basalt,
    cobble,
    wood,
    plaster,
    roof: new THREE.MeshStandardMaterial({
      map: loadPbr('roof_diff.webp', 3, 2, true),
      normalMap: loadPbr('roof_nor.webp', 3, 2, false),
      roughnessMap: loadPbr('roof_rough.webp', 3, 2, false),
      color: 0x8d8a86,
      roughness: 0.90,
      metalness: 0.0
    }),
    steel,
    bronze,
    copperGlow: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.6
    }),
    saltCrystal: new THREE.MeshStandardMaterial({
      map: loadFloor15Pbr('floor15_salt_crust_albedo.webp', 12, 12, true),
      normalMap: loadFloor15Pbr('floor15_salt_crust_normal.webp', 12, 12, false),
      roughnessMap: loadFloor15Pbr('floor15_salt_crust_roughness.webp', 12, 12, false),
      roughness: 0.92,
      metalness: 0.04,
      color: 0xffffff
    }),
    wetSaltMud: new THREE.MeshStandardMaterial({
      map: loadFloor15Pbr('floor15_wet_salt_mud_albedo.webp', 10, 10, true),
      normalMap: loadFloor15Pbr('floor15_wet_salt_mud_normal.webp', 10, 10, false),
      roughnessMap: loadFloor15Pbr('floor15_wet_salt_mud_roughness.webp', 10, 10, false),
      roughness: 0.90,
      metalness: 0.08,
      color: 0xffffff
    }),
    warmWindow: new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.2
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffe4a3,
      emissive: 0xffa62b,
      emissiveIntensity: 1.95,
      roughness: 0.16
    }),
    safeZoneGlow: new THREE.MeshStandardMaterial({
      color: 0x7ff5d4,
      emissive: 0x22d3a5,
      emissiveIntensity: 1.65,
      roughness: 0.22
    }),
    resonanceGlow: new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.65,
      roughness: 0.22,
      metalness: 0.55
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x262e38,
      roughness: 0.54,
      metalness: 0.78
    }),
    moltenSalt: new THREE.MeshStandardMaterial({
      color: 0x3a120a,
      emissive: 0xff4410,
      emissiveIntensity: 1.15,
      roughness: 0.55
    }),
    oreGlow: new THREE.MeshStandardMaterial({
      color: 0x8ea4bc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.88
    }),
    redCloth: new THREE.MeshStandardMaterial({ color: 0x5e2620, roughness: 0.94, side: THREE.DoubleSide }),
    blueCloth: new THREE.MeshStandardMaterial({ color: 0x2c3b48, roughness: 0.94, side: THREE.DoubleSide }),
    goldCloth: new THREE.MeshStandardMaterial({ color: 0x7a6238, roughness: 0.92, side: THREE.DoubleSide }),
    teleportSealTex: makeTeleportSealTexture(),
    tideMosaicTex: makeTideCompassMosaic()
  };
}

/* ============================================================================
 * CANONICAL FLOOR 015 TERRAIN HEIGHTFIELD & SURFACE PHYSICS
 * Coordinate system: North = -Z, East = +X, Elevation = +Y (1 unit = 1m)
 * ============================================================================ */
function ss(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Distance from point (x,z) to line segment (ax,az)-(bx,bz), returns { dist, t } */
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
  const px = ax + dx * t, pz = az + dz * t;
  return { dist: Math.sqrt((x - px) * (x - px) + (z - pz) * (z - pz)), t };
}

/** Canonical walkable cliff stairways (shared by terrain, rock clearance, stair geometry & cliff guard) */
export const WALKABLE_RAMPS = CLIFF_STAIRS;

/** Outer district connecting walkable ramps & highland roads (shared by terrain & cliff guard) */
export const OUTER_WALKABLE_RAMPS = [
  [-186, 96, -195, 138, 32.0, 18.0, 8.5],     // Brinehold south gate -> SW Reef-Cove Hamlet
  [-160, 164, -114, 164, 18.0, 4.2, 8.5],     // SW Reef-Cove -> Brine-Mist Fen
  [-161, -95, -170, -115, 32.0, 28.0, 8.5],   // Brinehold north gate -> NW Timber-Ridge Hamlet
  [-145, -155, -115, -200, 28.0, 19.0, 8.5],  // NW Timber-Ridge -> NW Ancient Sluice Ruins
  [82, 40, 166, 144, 28.0, 31.0, 8.5],        // Saltledge -> SE Highland Pine Village
  [166, 144, 225, 212, 31.0, 38.0, 8.0],      // SE Pine Village -> SE Cape Grand Lighthouse
  [92, 6, 216, 10, 28.0, 29.5, 9.5],          // Saltledge -> East Windmill Town
  [206, -15, 166, -144, 29.5, 25.0, 8.0],     // East Windmill Town -> NE Vanguard Camp
  [0, 128, 0, 200, 0.35, 5.2, 6.2]            // Crustflat -> South Bell-Buoy Atoll causeway
];

const CARGO = ['cargo_a', 'cargo_b', 'cargo_c'];

/** A sagging rope between two posts, as a placement of the parts library. */
function ropeBetween(ax, ay, az, bx, by, bz) {
  const run = Math.hypot(bx - ax, bz - az);
  return { n: 'rope_span', x: ax, y: ay, z: az, ry: Math.atan2(bx - ax, bz - az), rx: -Math.atan2(by - ay, run), s: [1, 1, Math.hypot(run, by - ay)] };
}

/** Distance from the edge of the nearest low deck (jetties and landing ramps on the flats). */
function deckDistance(x, z) {
  let best = Infinity;
  for (const d of DECKS) for (let i = 0; i < d.pts.length - 1; i++) {
    const [ax, ay, az] = d.pts[i], [bx, by, bz] = d.pts[i + 1];
    if (Math.min(ay, by) > 6) continue;
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - d.half);
  }
  return best;
}

/** Height of the cliff stairs and their ledges, or NaN beside them. */
export const stairHeightAt = cliffStairHeight;

export function isOnWalkableRamp(x, z, extraMargin = 0) {
  for (let i = 0; i < WALKABLE_RAMPS.length; i++) {
    const r = WALKABLE_RAMPS[i];
    if (segDist(x, z, r.ax, r.az, r.bx, r.bz).dist < r.halfW + extraMargin) return true;
  }
  for (const l of CLIFF_LEDGES) if (segDist(x, z, l.a[0], l.a[1], l.b[0], l.b[1]).dist < l.half + extraMargin) return true;
  if (segDist(x, z, -34, 56, -54, 56).dist < 5.5 + extraMargin) return true; // Quench-Vault mouth
  for (let i = 0; i < OUTER_WALKABLE_RAMPS.length; i++) {
    const [ax, az, bx, bz, , , halfW] = OUTER_WALKABLE_RAMPS[i];
    if (segDist(x, z, ax, az, bx, bz).dist < halfW + 1.0 + extraMargin) return true;
  }
  return false;
}

let discSurface = null;
/** The outer disc registers its own zones, surfaces and friction once it has loaded. */
export function setOuterSurface(fn) { discSurface = fn; }

function trackMapTexture() {
  const m = trackDistanceMap(), pave = wardPave(), rg = new Uint8Array(m.data.length * 2); // r: distance to a track, g: paved ward street
  for (let i = 0; i < m.data.length; i++) { rg[i * 2] = m.data[i]; rg[i * 2 + 1] = pave[i]; }
  const t = new THREE.DataTexture(rg, m.size, m.size, THREE.RGFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Ground everybody stands on: the drawn cliff and shore meshes where they exist, the terrain formula elsewhere. */
export function getFloor15Height(x, z) {
  if (outside(x, z)) return fieldHeight(x, z);
  const step = cliffStairHeight(x, z); // the treads, not the rock below them
  if (step > 3) return step;
  const m = measuredHeight(x, z);
  if (step === step) return m > step ? m : step; // the lowest treads run out under the shore
  if (m === m) return m;
  return onDrawnGround(analyticFloor15Height(x, z), x, z);
}

/** 船塢水灣的範圍：灣內 1、岸上 0；東側在石砌碼頭牆前收住。 */
export function coveMask(x, z) {
  const dx = x + 247, e = Math.hypot(dx / 27, (z - 160) / 32);
  return e > 1.16 || dx > 25 ? 0 : (1 - ss(0.74, 1.14, e)) * (1 - ss(20.5, 25, dx));
}

/** Plateau height west of the gorge. */
function westPlateau(x, z, modelled = false) {
  let westTarget = 32.0;
  // 1. WEST CLIFF PLATEAU: Brinehold (+32m), Sea-Breeze Bazaar (+32m), Timber-Ridge NW (+28m), Reef-Cove SW (+18m)
  if (x < 0) {
    // Brinehold and its southern fields (+32m), then the Southwest Brine-Mist Fen (+4m).
    // `modelled` is the place the marsh had when the cliff meshes were made: 56 m further north.
    const fenBand = modelled ? ss(52, 76, z) * (1 - ss(148, 174, z)) * (1 - ss(-128, -162, x)) : ss(108, 131, z) * (1 - ss(204, 228, z)) * (1 - ss(-122, -150, x));
    const townH = 32.0;
    const fenH = 4.0 + Math.sin(x * 0.09) * Math.cos((modelled ? z : z - 56) * 0.08) * 0.55;
    westTarget = townH * (1 - fenBand) + fenH * fenBand;

    // Gentle rolling NW coastal timber ridge (z < -50)
    const northSlope = ss(-50, -90, z);
    const northWestH = 27.5 + Math.sin(x * 0.045 + z * 0.04) * 2.6;
    westTarget = westTarget * (1 - northSlope) + northWestH * northSlope;

    // Far-West Outer Terraced Bazaar & Rim Chapel plateau (x < -140, |z| < 96)
    const farWest = ss(-135, -165, x) * (1 - ss(78, 118, Math.abs(z)));
    if (farWest > 0) {
      const bzH = 32.4 + Math.sin(x * 0.028) * Math.cos(z * 0.032) * 1.4;
      westTarget = westTarget * (1 - farWest) + bzH * farWest;
    }

    // SW Reef-Cove Fishing Hamlet Terrace (x: -245..-155, z: 120..225)
    const swCoveMask = (1 - ss(34, 62, Math.hypot(x + 195, z - 165)));
    if (swCoveMask > 0) {
      westTarget = westTarget * (1 - swCoveMask) + 18.0 * swCoveMask;
    }
    // SW Outer Cape Beacon bluff (-232, 220, +28m)
    const swBeaconMask = 1 - ss(18, 42, Math.hypot(x + 232, z - 220));
    if (swBeaconMask > 0) {
      westTarget = westTarget * (1 - swBeaconMask) + 28.0 * swBeaconMask;
    }

    // NW Ancient Sluice Outer Ruins flat shelf (-115, -212, +19m)
    const nwRuinMask = 1 - ss(22, 42, Math.hypot(x + 115, z + 212));
    if (nwRuinMask > 0) {
      westTarget = westTarget * (1 - nwRuinMask) + 19.0 * nwRuinMask;
    }
    // NW Timber-Ridge Hamlet terrace (-170, -135, +28m)
    const nwHamletMask = 1 - ss(26, 48, Math.hypot(x + 170, z + 135));
    if (nwHamletMask > 0) {
      westTarget = westTarget * (1 - nwHamletMask) + 28.0 * nwHamletMask;
    }
    // West-Rim Lighthouse bluff (-285, 34, +34m) & Tide-Memorial Chapel (-258, -36, +34m)
    const wChapelFlat = 1 - ss(18, 36, Math.hypot(x + 258, z + 36));
    if (wChapelFlat > 0) westTarget = westTarget * (1 - wChapelFlat) + 34.0 * wChapelFlat;
    const wTown = modelled ? 0 : townFlat(x, z); // 布萊恩港主城整平在 +32m
    if (wTown > 0) westTarget = westTarget * (1 - wTown) + 32.0 * wTown;
    const wLightFlat = 1 - ss(14, 30, Math.hypot(x + 285, z - 34));
    if (wLightFlat > 0) westTarget = westTarget * (1 - wLightFlat) + 34.5 * wLightFlat;

    // Gentle SW outer rim rise behind the Fen (z > 160)
    const swHigh = (modelled ? 1 : 1 - fenBand) * ss(158, 210, z) * (1 - ss(12, 40, Math.hypot(x + 195, z - 165)));
    if (swHigh > 0) {
      const targetSW = 24.0 + Math.sin(x * 0.03 + z * 0.025) * 3.0;
      westTarget = westTarget * (1 - swHigh * 0.65) + targetSW * (swHigh * 0.65);
    }
  }
  return westTarget;
}
restackGround((x, z) => westPlateau(x, z, true), westPlateau);

/** Terrain formula: source of the disc terrain mesh and of the Blender cliff meshes. */
export function analyticFloor15Height(x, z) {
  // Plateau targets are authored here; world-gorge.js turns them into the final cliffs, tidal
  // channel and foreshore (the same functions the Blender cliff meshes were built from).
  const westTarget = x < 0 ? westPlateau(x, z) : 32.0;
  let eastTarget = 28.0;

  // 2. EAST CLIFF PLATEAU: Saltledge (+28m), Windmill Town (+30m), NE Camp (+25m), SE Pine Village (+31m)
  if (x >= 0) {
    if (z < -34) {
      const cliffT = ss(-34, -118, z);
      eastTarget = 28.0 - cliffT * 6.0;
    } else if (z > 48) {
      eastTarget = 28.0 + ss(48, 125, z) * 6.5;
    }
    // Gentle rolling outer east highlands (x > 135)
    const farEast = ss(125, 165, x);
    if (farEast > 0) {
      eastTarget += farEast * (2.8 + Math.sin(x * 0.032) * Math.cos(z * 0.032) * 1.8);
    }
    // Windmill Saltworks Town flat terraces (216, 10, +29.5m)
    const wmFlat = 1 - ss(34, 62, Math.hypot(x - 216, z - 10));
    if (wmFlat > 0) eastTarget = eastTarget * (1 - wmFlat) + 29.5 * wmFlat;
    // NE Vanguard Staging Camp flat terrace (166, -144, +25m)
    const neCampFlat = 1 - ss(24, 46, Math.hypot(x - 166, z + 144));
    if (neCampFlat > 0) eastTarget = eastTarget * (1 - neCampFlat) + 25.0 * neCampFlat;
    // NE Rim Fortress Watchtower bluff (228, -204, +30m)
    const neTowerFlat = 1 - ss(16, 36, Math.hypot(x - 228, z + 204));
    if (neTowerFlat > 0) eastTarget = eastTarget * (1 - neTowerFlat) + 30.0 * neTowerFlat;
    // SE Highland Pine Village flat terrace (166, 144, +31m)
    const seVillFlat = 1 - ss(26, 48, Math.hypot(x - 166, z - 144));
    if (seVillFlat > 0) eastTarget = eastTarget * (1 - seVillFlat) + 31.0 * seVillFlat;
    // SE Cape Grand Lighthouse bluff (225, 212, +38m)
    const seLightFlat = 1 - ss(16, 38, Math.hypot(x - 225, z - 212));
    if (seLightFlat > 0) eastTarget = eastTarget * (1 - seLightFlat) + 38.0 * seLightFlat;

  }

  let h = wardFlat(x, z, gorgeProfile(x, z, westTarget, eastTarget));

  // 3. SUNKEN SLUICE LABYRINTH TERRACE (North z = -142..-192)
  if (z < -138 && z > -212 && Math.abs(x) < 38) {
    const reef = ss(-138.5, -143, z + noise2(x * 0.16, 5) * 4 - 2) * (1 - ss(-203, -209, z + noise2(x * 0.16, 9) * 5 - 2.5)) *
      (1 - ss(28.5, 34, Math.abs(x) + noise2(z * 0.14, 3) * 5 - 2.5));
    const labMid = ss(-150, -162, z) * (1 - ss(18, 32, Math.abs(x)));
    const labBoss = ss(-170, -180, z) * (1 - ss(14, 24, Math.abs(x))) * (1 - ss(-188, -200, z));
    h = Math.max(h, h + (0.55 + labMid * 3.5 + labBoss * 4.2 - h) * reef);
  }

  // 4. SOUTH FJORD BASALT TIDAL ATOLL ISLANDS (walkable low-tide archipelagos inside the fjord!)
  const atolls = [
    [0, 212, 16, 28, 5.2],
    [-24, 250, 10, 20, 4.2],
    [26, 268, 11, 22, 6.0],
    [0, -285, 18, 28, 4.8] // North Rim Sea-Gate Breakwater island
  ];
  for (let i = 0; i < atolls.length; i++) {
    const [ax, az, rIn, rOut, topH] = atolls[i];
    const ad = Math.hypot(x - ax, z - az);
    if (ad < rOut) {
      const m = 1 - ss(rIn * 0.45, rOut, ad);
      const crag = (Math.sin(x * 0.22 + z * 0.19) * 0.65 + Math.cos(x * 0.37 - z * 0.31) * 0.35) * (1 - ss(rIn * 0.85, rOut, ad));
      const targetH = topH + crag;
      h = Math.max(h, h * (1 - m) + targetH * m);
    }
  }

  // 5. WALKABLE SWITCHBACK RAMPS (Override cliff walls cleanly so player can walk EVERYWHERE!)
  // Inner canonical Ramps A–D:
  for (const r of CLIFF_STAIRS) {
    const d = segDist(x, z, r.ax, r.az, r.bx, r.bz);
    if (d.dist >= r.halfW + 4) continue;
    const blend = 1 - ss(r.halfW, r.halfW + 4, d.dist);
    h = h * (1 - blend) + stairY(r, d.t) * blend;
  }
  const rVault = segDist(x, z, -34, 56, -54, 56);
  if (rVault.dist < 9.5) {
    const blend = 1 - ss(5.5, 9.5, rVault.dist);
    h = h * (1 - blend) + 0.22 * blend;
  }

  // Outer District Connecting Walkable Ramps & Highland Roads:
  for (let i = 0; i < OUTER_WALKABLE_RAMPS.length; i++) {
    const [ax, az, bx, bz, y0, y1, halfW] = OUTER_WALKABLE_RAMPS[i];
    const reach = halfW + 4.5;
    if (x < Math.min(ax, bx) - reach || x > Math.max(ax, bx) + reach || z < Math.min(az, bz) - reach || z > Math.max(az, bz) + reach) continue;
    const d = segDist(x, z, ax, az, bx, bz);
    if (d.dist < reach) {
      const blend = 1 - ss(halfW * 0.55, halfW + 4.5, d.dist);
      const ry = y0 * (1 - d.t) + y1 * d.t;
      h = h * (1 - blend) + ry * blend;
    }
  }

  // 礁灣漁村的船塢水灣：碼頭牆外挖出一座靜水灣，水面在 +17.25 m，水深約 1.3 m
  const cove = coveMask(x, z);
  if (cove > 0) h = h * (1 - cove) + 15.95 * cove;

  // 6. OUTER CIRCULAR DISC PARAPET BLUFF LIP (r = 324..340m, preserves fjord open north/south channel!)
  const rad = Math.hypot(x, z);
  if (rad > 322 && (x < 0 ? gorgeWestX(z) - x > 0 : x - gorgeEastX(z) > 0)) {
    const lip = ss(322, 338, rad);
    h = h + lip * 2.2;
  }

  return h;
}

/**
 * Exact walkable surface elevation including architectural stone plazas, daises, and timber catwalks.
 * Prevents player/NPC boots from sinking into cobblestone decks or teleport gate daises.
 */
export function getFloor15WalkableHeight(x, z, refY) {
  if (outside(x, z)) return walkHeight(x, z, refY);
  let h = getFloor15Height(x, z);
  // Brinehold Harbor paved plaza deck (exclude NE ramp_west cutout so stairway opens cleanly without overhang!)
  if (x >= -137 && x <= -55 && z >= -38 && z <= 45 && !(x > -68 && z < -22) && h > 29.5) {
    h = Math.max(h, 32.10);
  }
  // Teleport Gate Plaza basalt dais (-108, 32.15, 0; smoothly beveled steps matching arch base top = 32.46m!)
  const daisDist = Math.hypot(x + 108, z);
  if (daisDist < 7.2 && h > 30.0) {
    const stepT = 1 - ss(5.2, 7.2, daisDist);
    h = Math.max(h, 32.10 + 0.36 * stepT);
  }
  // Brinehold town: paved streets, the teleport gate's steps and the guild hall's stairs (town-plan.js)
  if (h > 29.0 && inTown(x, z)) h = Math.max(h, TOWN.y + townStep(x, z));
  const fort = wardStep(x, z); if (fort) h = Math.max(h, GUILD_FORT.at.y + fort);
  // East Windmill Town paved terrace (216, 10; smoothly beveled rim r=30.5..33.0m -> top = 29.65m)
  const wmDist = Math.hypot(x - 216, z - 10);
  if (wmDist < 33.0 && h > 26.0) {
    const t = 1 - ss(30.5, 33.0, wmDist);
    h = Math.max(h, h * (1 - t) + 29.65 * t);
  }
  // SW Reef-Cove Wharf timber quay (-195, 165; smoothly beveled rim r=24.5..27.0m -> top = 18.12m)
  const coveDist = Math.hypot(x + 195, z - 165);
  if (coveDist < 27.0 && h > 15.0) {
    const t = 1 - ss(24.5, 27.0, coveDist);
    h = Math.max(h, h * (1 - t) + 18.12 * t);
  }
  // North Anchorpost cobble deck (48.5, 21.7, -121; smoothly beveled rim r=10.5..12.5m -> top = 22.20m, ZERO overhang over Ramp C!)
  const anchorDist = Math.hypot(x - 48.5, z + 121.0);
  if (anchorDist < 12.5 && h > 19.0) {
    const t = 1 - ss(10.5, 12.5, anchorDist);
    h = Math.max(h, h * (1 - t) + 22.20 * t);
  }
  // Boardwalks, trestle, jetties and ferry stages. `refY` (feet height) keeps walkers under a deck on the ground.
  return Math.max(h, deckHeightAt(x, z, refY), deckAt(x, z, refY));
}

/** True where a body standing at height `feetY` would be inside a model (see maskedSolid). */
export function solidAt(x, z, feetY) {
  if (outside(x, z)) return false; // the outer disc answers through DiscWorld.blocked
  if (Math.abs(cliffStairHeight(x, z) - feetY) < 1.5) return false; // cut free of rock (clearWalkways)
  for (const o of OLD_STAIR_PRINT) if (segDist(x, z, o.ax, o.az, o.bx, o.bz).dist < o.reach) return false;
  return maskedSolid(deckHeightAt(x, z, feetY) > getFloor15Height(x, z) - 0.3 ? 1 : 0, x, z);
}

/**
 * Bakes getFloor15Height(x, z) in metres across the Ø 680m disc so the water shader knows the exact depth,
 * from the -1.1 m tidal channel up to the +18 m high-water mark. G marks where water breaks against
 * rock and masonry, B marks open water as opposed to tide pools (half float, linear filtered).
 */
export function createFloor15HeightTexture(res = 512) {
  const data = new Uint16Array(res * res * 4);
  for (let j = 0; j < res; j++) {
    const z = ((j + 0.5) / res) * 680 - 340;
    for (let i = 0; i < res; i++) {
      const x = ((i + 0.5) / res) * 680 - 340;
      const h = x * x + z * z > 346 * 346 ? -4 : getFloor15Height(x, z);
      const k = (j * res + i) * 4;
      data[k] = THREE.DataUtils.toHalfFloat(Math.min(24.5, h));
      data[k + 1] = THREE.DataUtils.toHalfFloat(h < 18 ? whiteWaterAt(x, z) : 0);
      data[k + 2] = THREE.DataUtils.toHalfFloat(openWaterAt(x, z));
    }
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Canonical zone + tactile surface + friction from floors/floor-015/environment.yaml (Zero-GC when `out` is supplied) */
function _fillSurface(out, zone, zoneZh, safe, surface, surfaceZh, friction) {
  const dst = out || {};
  dst.zone = zone;
  dst.zoneZh = zoneZh;
  dst.safe = safe;
  dst.surface = surface;
  dst.surfaceZh = surfaceZh;
  dst.friction = friction;
  dst.effFriction = friction;
  return dst;
}

export function getFloor15Surface(x, z, y, waterY, out = null) {
  if (discSurface && outside(x, z)) return discSurface(x, z, y, waterY, out);
  // Inner canonical zones (preserved verbatim!)
  if (x < -50 && x >= -142 && z > -50 && z < 54 && y > 26) {
    return _fillSurface(out, 'brinehold', '主城：索橋鎮・布萊恩港（+32m 安全圈）', true, 'basalt', '防滑玄武岩板', 0.76);
  }
  if (x > 50 && x <= 118 && z > -38 && z < 46 && y > 24) {
    return _fillSurface(out, 'saltledge', '東岸採鹽村・索爾特崖（+28m 安全圈）', true, 'wood', '松脂防潮木石路', 0.70);
  }
  if (y > 20.5 && y < 26 && x > -43 && x < 31 && Math.abs(z + 118) < 5) {
    return _fillSurface(out, 'seagate', '海門要塞・城牆步道（+22m）', false, 'basalt', '城牆石板道', 0.76);
  }
  // Boardwalks, trestle, jetties and ferry stages
  if (deckHeightAt(x, z, y + 0.3) > y - 0.5 && !(x < 0 ? x < -50 && y > 31 : x > 50 && y > 27)) {
    const high = y > 20;
    return _fillSurface(out, high ? 'cliffline' : 'crustflat', high ? '東岸斷崖棧道與高架木橋' : '峽灣棧道與碼頭', false, 'wood', '松脂木棧板', 0.62);
  }
  if (Math.hypot(x - 48, z + 122) < 21 && y > 18 && y < 30) {
    return _fillSurface(out, 'anchorpost', '北岬避潮前哨・錨石站（+22m 安全圈）', true, 'basalt', '岩窟石台', 0.74);
  }
  // Outer Circular Disc Districts (R <= 320m)
  if (inTown(x, z, 4) && y > 26) {
    if (!inMarketStreet(x, z)) return _fillSurface(out, 'brinehold', '主城：索橋鎮・布萊恩港（+32m 安全圈）', true, 'basalt', '防滑玄武岩板', 0.76);
    return _fillSurface(out, 'west_bazaar', '海風市集・南門市集街（+32m 安全圈）', true, 'basalt', '玄武岩市集石板', 0.75);
  }
  if (Math.hypot(x + 258, z + 36) < 34 && y > 26) {
    return _fillSurface(out, 'west_bazaar', '西崖潮鐘禮拜堂（+34m 安全圈）', true, 'basalt', '防滑石磚', 0.76);
  }
  if (Math.hypot(x + 285, z - 34) < 28 && y > 26) {
    return _fillSurface(out, 'west_bazaar', '西岬燈塔崖臺（+34m 安全圈）', true, 'basalt', '海崖石板', 0.72);
  }
  if (Math.hypot(x + 170, z + 135) < 42 && y > 22) {
    return _fillSurface(out, 'nw_hamlet', '松嶺木工聚落（+28m 安全圈）', true, 'wood', '松脂木棧板', 0.71);
  }
  if (Math.hypot(x + 115, z + 212) < 42 && y > 14) {
    return _fillSurface(out, 'nw_ruins', '北西古閘遺跡群（+19m 危險區）', false, 'basalt', '苔濕古石磚', 0.46);
  }
  if (Math.hypot(x + 195, z - 165) < 42 && y > 12) {
    return _fillSurface(out, 'reef_cove', '礁灣漁村碼頭（+18m 安全圈）', true, 'wood', '潮濕碼頭木板', 0.66);
  }
  if (Math.hypot(x - 216, z - 10) < 58 && y > 24) {
    return _fillSurface(out, 'windmill_town', '東台風車鹽田鎮（+30m 安全圈）', true, 'basalt', '鹽霜石板街', 0.74);
  }
  if (Math.hypot(x - 166, z + 144) < 42 && y > 18) {
    return _fillSurface(out, 'ne_camp', '北東攻略組前進營（+25m 安全圈）', true, 'basalt', '營地碎石地', 0.72);
  }
  if (Math.hypot(x - 166, z - 144) < 44 && y > 24) {
    return _fillSurface(out, 'se_village', '高地松林村（+31m 安全圈）', true, 'wood', '松針木石路', 0.72);
  }
  if (Math.hypot(x - 225, z - 212) < 38 && y > 28) {
    return _fillSurface(out, 'se_lighthouse', '南東岬角大燈塔（+38m 危險區）', false, 'basalt', '強風海崖石板', 0.62);
  }
  if (Math.hypot(x, z - 212) < 28 && y > 2.2) {
    return _fillSurface(out, 'south_atolls', '南峽潮鐘環礁（+5m 潮間區）', false, 'basalt', '濕滑玄武礁石', 0.42);
  }
  if (x > 50 && z <= -34 && z >= -126 && y > 18) {
    return _fillSurface(out, 'cliffline', '東岸高崖獵場（+48m）', false, 'basalt', '崖頂草皮與風化岩', 0.68);
  }
  if (x < -52 && z >= 112 && z < 226 && y < 14) {
    return _fillSurface(out, 'fen', '海霧鹽沼（西南濕地）', false, 'salt_mud', '鹹濕沼澤泥地', 0.36);
  }
  if (x < -38 && z > 46 && z < 66 && y < 6) {
    return _fillSurface(out, 'quench_vault', '隱藏區域：沉鐵淬火室', false, 'basalt', '古鍛爐濕鹽石', 0.54);
  }
  if (z < -138 && z > -205 && Math.abs(x) < 38) {
    return _fillSurface(out, 'labyrinth', '迷宮區：沉潮海閘塔', false, 'basalt', '海閘濕石與銅標尺', 0.44);
  }
  if (Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < HOLLOW.r && y < 10) {
    return _fillSurface(out, 'rivet_hollow', '鋼柱潮穴（6×8m 防鏽鋼桁架柱）', false, 'salt_mud', '潮穴濕鹽泥', 0.34);
  }
  if (Math.abs(x) < 46 && y < 12) {
    if (causewayDistance(x, z) < 2.8) {
      return _fillSurface(out, 'crustflat', '白殼鹽灘・古石板路', false, 'salt_mud', '濕鹽苔古石道（極滑！）', 0.24);
    }
    const isMud = (Math.sin(x * 0.16) * Math.cos(z * 0.14) > 0.38) || waterY > y + 0.05;
    return _fillSurface(
      out,
      'crustflat',
      '白殼鹽灘（0m 潮汐底谷）',
      false,
      isMud ? 'salt_mud' : 'salt_crust',
      isMud ? '底層濕鹽泥' : '結晶鹽殼（踩踏喀滋）',
      isMud ? 0.34 : 0.68
    );
  }
  if (y > 15 && Math.hypot(x - GUILD_FORT.at.x, z - GUILD_FORT.at.z) < 32) return _fillSurface(out, 'brinehold', '潮燈騎士團據點（安全圈）', true, 'basalt', '據點石砌台基', 0.75);
  if (y > 15 && inWards(x, z)) return _fillSurface(out, 'brinehold', x < 0 ? '布萊恩港・西岸街區（安全圈）' : '布萊恩港・東岸街區（安全圈）', true, 'basalt', onWardStreet(x, z) ? '玄武岩石板街' : '街區草地', 0.75);
  return _fillSurface(out, 'crustflat', '潮汐鹽峽崖道', false, 'basalt', '玄武岩坡道', 0.66);
}

/* ============================================================================
 * 1. TEXTURED VERTEX-COLORED TERRAIN MESH (ZERO GREYBOX)
 * ============================================================================ */
function makeOrganicRockNormal() {
  const size = 256;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size * Math.PI * 2;
      const ny = y / size * Math.PI * 2;
      // Seamless multi-frequency volcanic rock roughness (ZERO brick grid!)
      const v =
        Math.sin(nx * 3 + Math.cos(ny * 2)) * 0.35 +
        Math.cos(ny * 5 - Math.sin(nx * 4)) * 0.25 +
        Math.sin(nx * 11 + ny * 9) * 0.18 +
        Math.cos(nx * 19 - ny * 17) * 0.12 +
        (Math.random() - 0.5) * 0.16;
      h[y * size + x] = v;
    }
  }
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 1.4;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 1.4;
      const len = Math.hypot(-dx, -dy, 1);
      const i = (y * size + x) * 4;
      d[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

export function buildFloor15Terrain(mats) {
  // True Circular Aincrad Disc Terrain (R = 340m) using Shirley-Chiu elliptical grid mapping
  // Guarantees uniform triangles, zero polar pinch, and a razor-sharp circular outer rim!
  const DISC_R = 340;
  const segs = 176;
  const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i); // [-1..1]
    const sz = pos.getZ(i); // [-1..1]
    const dx = sx * Math.sqrt(Math.max(0, 1 - 0.5 * sz * sz));
    const dz = sz * Math.sqrt(Math.max(0, 1 - 0.5 * sx * sx));
    const x = dx * DISC_R;
    const z = dz * DISC_R;
    // The trodden ground between the plaza slab and the rim is level with the paving.
    const h = analyticFloor15Height(x, z);
    const verge = x > -69 && x < -52 && z > -24 && z < 46 && h > 31.5 ? 0.1 : 0;
    pos.setXYZ(i, x, h + verge, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  // Shared uniforms updated every frame by Floor015WorldEngine (zero per-frame allocations)
  // Canonical colors & wetness params sourced from floors/floor-015/environment.yaml
  const terrainUniforms = {
    uWaterLevel: { value: 0.25 },
    uMaxTideHeight: { value: 18.0 },
    uCapillaryHeight: { value: 0.8 },
    uWetnessRoughMult: { value: 0.42 },
    uRainWet: { value: 0.0 },
    uTrackMap: { value: trackMapTexture() },
    uTime: { value: 0.0 },
    uBasaltCol: { value: new THREE.Color('#262B33') },
    uSaltCol: { value: new THREE.Color('#DDD8CE') },
    uGrassCol: { value: new THREE.Color('#474D2E') },
    uGrassDryCol: { value: new THREE.Color('#7C7147') },
    uMudCol: { value: new THREE.Color('#3B464D') },
    uFenCol: { value: new THREE.Color('#29453E') },
    uCausewayCol: { value: new THREE.Color('#425945') },
    uTownCol: { value: new THREE.Color('#4A5360') },
    uStoneDiffMap: { value: mats.basalt.map },
    uStoneRoughMap: { value: mats.basalt.roughnessMap },
    uSaltDiffMap: { value: mats.saltCrystal.map },
    uSaltRoughMap: { value: mats.saltCrystal.roughnessMap },
    uMudDiffMap: { value: mats.wetSaltMud.map },
    uMudRoughMap: { value: mats.wetSaltMud.roughnessMap },
    ...mats.ground.uniforms
  };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: loadFloor15Pbr('floor15_basalt_cliff_normal.webp', 36, 36, false),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.05
  });

  mat.userData.terrainUniforms = terrainUniforms;
  mat.customProgramCacheKey = () => 'floor015-terrain-pbr-wetness-v11';

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainUniforms, skylight);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vF15WorldPos;
        varying vec3 vF15WorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 f15Wp = modelMatrix * vec4( transformed, 1.0 );
        vF15WorldPos = f15Wp.xyz;
        vF15WorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterLevel;
        uniform float uMaxTideHeight;
        uniform float uCapillaryHeight;
        uniform float uWetnessRoughMult;
        uniform float uRainWet;
        uniform float uTime;
        uniform vec3 uBasaltCol;
        uniform vec3 uSaltCol;
        uniform sampler2D uTrackMap;
        float f15TrackDist( vec2 p ) { return texture2D( uTrackMap, p / ${(trackDistanceMap().half * 2).toFixed(1)} + 0.5 ).r * ${trackDistanceMap().reach.toFixed(1)}; }
        uniform vec3 uGrassCol;
        uniform vec3 uGrassDryCol;
        uniform vec3 uMudCol;
        uniform vec3 uFenCol;
        uniform vec3 uCausewayCol;
        uniform vec3 uTownCol;
        uniform sampler2D uStoneDiffMap;
        uniform sampler2D uStoneRoughMap;
        uniform sampler2D uSaltDiffMap;
        uniform sampler2D uSaltRoughMap;
        uniform sampler2D uMudDiffMap;
        uniform sampler2D uMudRoughMap;
        ${GROUND_GLSL}${LAMP_GLSL}

        varying vec3 vF15WorldPos;
        varying vec3 vF15WorldNormal;

        float f15Hash21( vec2 p ) {
          p = fract( p * vec2( 123.34, 456.21 ) );
          p += dot( p, p + 45.32 );
          return fract( p.x * p.y );
        }

        float f15Noise( vec2 p ) {
          vec2 i = floor( p );
          vec2 f = fract( p );
          vec2 u = f * f * ( 3.0 - 2.0 * f );
          float a = f15Hash21( i );
          float b = f15Hash21( i + vec2( 1.0, 0.0 ) );
          float c = f15Hash21( i + vec2( 0.0, 1.0 ) );
          float d = f15Hash21( i + vec2( 1.0, 1.0 ) );
          return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
        }

        float f15Fbm( vec2 p ) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2( 0.80, -0.60, 0.60, 0.80 );
          for ( int i = 0; i < 3; i++ ) {
            v += a * f15Noise( p );
            p = rot * p * 2.03 + vec2( 17.1, 31.7 );
            a *= 0.5;
          }
          return v;
        }

        vec3 f15TriSample( sampler2D tex, vec3 wp, vec3 wn, float scale ) {
          vec3 w = pow( abs( wn ), vec3( 4.0 ) );
          w /= max( w.x + w.y + w.z, 1e-5 );
          vec3 sx = texture2D( tex, wp.zy * scale ).rgb;
          vec3 sy = texture2D( tex, wp.xz * scale ).rgb;
          vec3 sz = texture2D( tex, wp.xy * scale ).rgb;
          return sx * w.x + sy * w.y + sz * w.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 f15Wn = normalize( vF15WorldNormal );
        vec3 f15Wp = vF15WorldPos;
        float f15Y = f15Wp.y;
        float f15Slope = 1.0 - clamp( f15Wn.y, 0.0, 1.0 ); // vertices sunk under the gorge keep their flat normals, so very steep triangles are read from the geometry
        f15Slope = max( f15Slope, 0.7 * smoothstep( 0.42, 0.62, 1.0 - abs( normalize( cross( dFdx( f15Wp ), dFdy( f15Wp ) ) ).y ) ) );

        // Shared coherent procedural fields driving albedo, roughness, micro-bump & wetness
        float f15Broad = f15Fbm( f15Wp.xz * 0.032 );
        float f15Med = f15Fbm( f15Wp.xz * 0.11 + vec2( f15Broad * 1.4 ) );
        float f15Fine = f15Noise( f15Wp.xz * 0.52 );

        // Columnar basalt vertical striation field for steep fjord cliffs
        float f15ColWave = sin( f15Wp.x * 0.85 + f15Wp.z * 0.72 + f15Broad * 4.5 );
        float f15ColRib = smoothstep( -0.75, 0.85, f15ColWave );
        float f15ColCracks = smoothstep( 0.82, 0.98, abs( f15ColWave ) );
        float f15SteepMask = smoothstep( 0.16, 0.46, f15Slope );
        float f15RockMask = smoothstep( 0.07, 0.22, f15Slope );

        // Reused Floor 001 PBR textures (triplanar only on steep slopes to save 6 fetches/px on flats!)
        vec3 f15StoneA = f15SteepMask > 0.04
          ? f15TriSample( uStoneDiffMap, f15Wp, f15Wn, 0.095 )
          : texture2D( uStoneDiffMap, f15Wp.xz * 0.095 ).rgb;
        float f15StoneLum = dot( f15StoneA, vec3( 0.299, 0.587, 0.114 ) );
        float f15StoneRough = f15SteepMask > 0.04
          ? f15TriSample( uStoneRoughMap, f15Wp, f15Wn, 0.095 ).r
          : texture2D( uStoneRoughMap, f15Wp.xz * 0.095 ).r;

        // Zone spatial masks aligned with expanded R=340m circular disc districts
        // Paving ends before the rim: around the ferry towers the ground is trodden loess and turf.
        float f15Verge = ( f15Med - 0.5 ) * 9.0;
        float f15InBrinehold = ( 1.0 - smoothstep( -75.0, -71.0, f15Wp.x + f15Verge ) )
                             * smoothstep( -54.0, -44.0, f15Wp.z )
                             * ( 1.0 - smoothstep( 46.0, 56.0, f15Wp.z ) )
                             * smoothstep( -144.0, -134.0, f15Wp.x )
                             * smoothstep( 25.0, 29.5, f15Y );
        float f15InSaltledge = smoothstep( 65.0, 69.0, f15Wp.x + f15Verge )
                             * ( 1.0 - smoothstep( 104.0, 122.0, f15Wp.x ) )
                             * smoothstep( -40.0, -32.0, f15Wp.z )
                             * ( 1.0 - smoothstep( 40.0, 48.0, f15Wp.z ) )
                             * smoothstep( 23.0, 27.0, f15Y );
        float f15InAnchor = ( 1.0 - smoothstep( 16.0, 25.0, length( f15Wp.xz - vec2( 48.0, -122.0 ) ) ) )
                          * smoothstep( 17.0, 21.0, f15Y );
        float f15InWestBazaar = ( 1.0 - smoothstep( -2.0, 6.0, length( max( abs( f15Wp.xz - vec2( -208.0, -1.0 ) ) - vec2( 40.0, 60.0 ), 0.0 ) ) - 32.0 ) ) * smoothstep( 27.0, 31.0, f15Y );
        float f15InWindmill = ( 1.0 - smoothstep( 26.0, 42.0, length( f15Wp.xz - vec2( 216.0, 10.0 ) ) ) ) * smoothstep( 25.0, 29.0, f15Y );
        float f15InReefCove = ( 1.0 - smoothstep( 22.0, 34.0, length( f15Wp.xz - vec2( -195.0, 165.0 ) ) ) ) * smoothstep( 14.0, 17.5, f15Y );
        float f15InNwHamlet = ( 1.0 - smoothstep( 20.0, 32.0, length( f15Wp.xz - vec2( -170.0, -135.0 ) ) ) ) * smoothstep( 23.0, 27.0, f15Y );
        float f15InNeCamp = ( 1.0 - smoothstep( 18.0, 30.0, length( f15Wp.xz - vec2( 166.0, -144.0 ) ) ) ) * smoothstep( 20.0, 24.0, f15Y );
        float f15InSeVill = ( 1.0 - smoothstep( 20.0, 32.0, length( f15Wp.xz - vec2( 166.0, 144.0 ) ) ) ) * smoothstep( 26.0, 30.0, f15Y );
        float f15TownMask = clamp( max( max( max( f15InBrinehold, f15InSaltledge ), max( f15InAnchor, f15InWestBazaar ) ), max( max( f15InWindmill, f15InReefCove ), max( f15InNwHamlet, max( f15InNeCamp, f15InSeVill ) ) ) ), 0.0, 1.0 );
        f15TownMask = max( f15TownMask, smoothstep( 0.35, 0.75, texture2D( uTrackMap, f15Wp.xz / ${(trackDistanceMap().half * 2).toFixed(1)} + 0.5 ).g + ( f15Fine - 0.5 ) * 0.3 ) ) * ( 1.0 - f15SteepMask );

        float f15FenMask = ( 1.0 - smoothstep( -58.0, -44.0, f15Wp.x ) )
                         * smoothstep( -150.0, -122.0, f15Wp.x )
                         * smoothstep( 108.0, 130.0, f15Wp.z )
                         * ( 1.0 - smoothstep( 204.0, 228.0, f15Wp.z ) )
                         * ( 1.0 - smoothstep( 10.0, 18.0, f15Y ) );

        // Low-tide Crustflat masks (Salt Crust, Wet Salt Mud & Ancient Mossy Causeway across full fjord!)
        float f15LowZone = ( 1.0 - smoothstep( 1.2, 3.2, f15Y ) ) * ( 1.0 - f15FenMask ) * ( 1.0 - f15SteepMask );
        float f15CausewayD = 99.0; // the road is its own ribbon mesh (world-scene.js)
        float f15CausewayMask = ( 1.0 - smoothstep( 3.0, 4.4, f15CausewayD ) )
                              * smoothstep( -198.0, -180.0, f15Wp.z )
                              * ( 1.0 - smoothstep( 205.0, 222.0, f15Wp.z ) )
                              * f15LowZone;
        float f15HollowMask = 1.0 - smoothstep( 16.0, 30.0, length( f15Wp.xz - vec2( ${HOLLOW.x.toFixed(1)}, ${HOLLOW.z.toFixed(1)} ) ) );
        float f15MudField = smoothstep( 0.24, 0.56, sin( f15Wp.x * 0.16 ) * cos( f15Wp.z * 0.14 ) + ( f15Med - 0.5 ) * 0.45 );
        float f15MudMask = clamp( max( f15MudField, f15HollowMask * 0.85 ), 0.0, 1.0 ) * f15LowZone * ( 1.0 - f15CausewayMask );
        float f15SaltMask = clamp( f15LowZone * ( 1.0 - f15MudMask ) * ( 1.0 - f15CausewayMask ), 0.0, 1.0 );

        // Coastal Highland Grass (gentle slopes above the +12 m shelf, excluded from paved towns & cliffs)
        float f15HighFlat = smoothstep( 11.5, 15.0, f15Y ) * ( 1.0 - smoothstep( 0.12, 0.34, f15Slope ) );
        float f15GrassMask = clamp( f15HighFlat * ( 1.0 - f15TownMask * 0.92 ) * ( 1.0 - f15FenMask ), 0.0, 1.0 );

        // 1. Basalt Cliff Base (#262B33) with weathered stone detail & vertical columnar shading
        vec3 f15Basalt = uBasaltCol * mix( 0.78, 1.38, f15StoneLum );
        if ( f15RockMask > 0.01 ) {
          // Banks and bluffs of the terrain mesh wear the same bedded rock as the gorge walls
          vec2 cw = pow( abs( f15Wn.xz ) + 1e-3, vec2( 3.0 ) ); cw /= cw.x + cw.y;
          vec4 cl = texture( uGroundA, vec3( f15Wp.zy / 7.5, 9.0 ) ) * cw.x + texture( uGroundA, vec3( f15Wp.xy / 7.5, 9.0 ) ) * cw.y;
          vec4 cb = texture( uGroundA, vec3( f15Wp.zy / 23.0, 9.0 ) ) * cw.x + texture( uGroundA, vec3( f15Wp.xy / 23.0, 9.0 ) ) * cw.y;
          vec3 rock = cl.rgb * vec3( 0.44, 0.425, 0.41 ) * ( 0.35 + 0.80 * cl.a ) * ( 0.40 + 4.2 * dot( cb.rgb, vec3( 0.30, 0.59, 0.11 ) ) );
          f15Basalt = mix( f15Basalt, rock, f15RockMask );
          f15StoneLum = mix( f15StoneLum, cl.a * 0.9, f15RockMask );
        }
        f15Basalt *= mix( 0.94, 1.05, f15ColRib * f15SteepMask + ( 1.0 - f15SteepMask ) * 0.5 );
        f15Basalt *= 1.0 - f15ColCracks * f15SteepMask * 0.08;
        // Organic chalk-white +18m high-tide mineral salt crust line + vertical runoff streaks on steep canyon walls
        float f15SaltJitter = ( f15Broad - 0.5 ) * 1.45 + ( f15Med - 0.5 ) * 0.85;
        float f15SaltCore = exp( -pow( ( f15Y - ( uMaxTideHeight + f15SaltJitter * 0.55 ) ) * 0.82, 2.0 ) );
        float f15SaltRunoff = exp( -pow( ( f15Y - ( uMaxTideHeight - 1.65 ) ) * 0.48, 2.0 ) ) * smoothstep( 0.35, 0.78, f15ColRib ) * ( 0.45 + 0.55 * f15Med );
        float f15SaltInRange = ( 1.0 - smoothstep( 155.0, 205.0, length( f15Wp.xz ) ) ) * ( 1.0 - smoothstep( 50.0, 56.0, abs( f15Wp.x ) ) ); // the tide stays in the gorge
        float f15SaltCrust = clamp( ( f15SaltCore * ( 0.52 + 0.48 * f15Med ) + f15SaltRunoff * 0.42 ) * f15SteepMask * f15SaltInRange * smoothstep( 0.10, 0.75, f15StoneLum + f15Fine * 0.35 ), 0.0, 0.74 );
        f15Basalt = mix( f15Basalt, uSaltCol * 0.94, f15SaltCrust );
        // Intertidal damp mineral stain below +18m high-water mark
        float f15Intertidal = 1.0 - smoothstep( uMaxTideHeight - 1.4, uMaxTideHeight + 0.5, f15Y );
        f15Basalt *= mix( 1.0, 0.78, f15Intertidal * ( 1.0 - f15LowZone ) );

        // 2. Crystalline Salt Crust (#DDD8CE) sampled from seamless Floor 015 WebP PBR + fracture grain
        vec3 f15SaltTex = texture2D( uSaltDiffMap, f15Wp.xz * 0.085 ).rgb;
        float f15SaltRoughTex = texture2D( uSaltRoughMap, f15Wp.xz * 0.085 ).r;
        float f15SaltGrain = mix( 0.92, 1.05, f15Fine * 0.65 + f15Med * 0.35 );
        float f15SaltCrack = smoothstep( 0.78, 0.94, abs( sin( f15Wp.x * 1.3 + f15Med * 3.0 ) * cos( f15Wp.z * 1.25 - f15Broad * 2.5 ) ) );
        vec3 f15Salt = mix( uSaltCol, f15SaltTex, 0.72 ) * f15SaltGrain * ( 1.0 - f15SaltCrack * 0.12 );

        // 3. Fjord turf: short grass, sun-bleached grass and heath over trodden earth; cart tracks with two ruts
        vec2 f15Gn = vec2( 0.0 );
        vec3 f15Grass = uGrassCol;
        float f15GrassRough = 0.94;
        if ( f15GrassMask > 0.01 ) {
          vec2 nA, nB, nC, nD;
          vec4 tA = gTile( 0.0, f15Wp.xz / 2.2, nA ), tB = gTile( 1.0, f15Wp.xz / 2.4, nB );
          vec4 tC = gTile( 5.0, f15Wp.xz / 3.0, nC ), tD = gTile( 2.0, f15Wp.xz / 3.0, nD );
          float dry = smoothstep( 0.36, 0.60, f15Broad * 0.75 + f15Med * 0.35 );
          float heath = smoothstep( 0.52, 0.66, f15Fbm( f15Wp.xz * 0.021 + 41.0 ) + ( f15Fine - 0.5 ) * 0.10 );
          vec4 g = mix( tA * vec4( 0.74, 0.62, 0.46, 1.0 ), tB * vec4( 0.70, 0.60, 0.46, 1.0 ), 0.25 + 0.75 * dry );
          f15Gn = mix( mix( nA, nB, dry ), nC, heath );
          g = mix( g, tC * vec4( 0.70, 0.66, 0.60, 1.0 ), heath );
          float bare = smoothstep( 0.60, 0.80, f15Broad * 0.50 + f15Med * 0.38 + f15Fine * 0.22 ) * 0.8;
          float rim = max( smoothstep( -84.0, -66.0, f15Wp.x ) * step( f15Wp.x, 0.0 ), ( 1.0 - smoothstep( 64.0, 76.0, f15Wp.x ) ) * step( 0.0, f15Wp.x ) )
                    * ( 1.0 - smoothstep( 40.0, 58.0, abs( f15Wp.z ) ) ) * ( 1.0 - smoothstep( 36.0, 42.0, f15Y ) );
          bare = max( bare, rim * smoothstep( 0.30, 0.62, f15Med * 0.7 + f15Fine * 0.4 ) );
          float td = f15TrackDist( f15Wp.xz + ( vec2( f15Med, f15Broad ) - 0.5 ) * vec2( 5.0, 7.0 ) );
          float track = 1.0 - smoothstep( 1.7, 3.0, td + ( f15Fine - 0.5 ) * 1.4 );
          float rut = ( 1.0 - smoothstep( 0.12, 0.42, abs( td - 0.95 ) ) ) * track;
          bare = clamp( max( bare, track * 0.95 ), 0.0, 1.0 );
          // Bare earth right in front of the player: grit and small half-buried stones that the three metre tile cannot show
          float grit = bare * ( 1.0 - smoothstep( 7.0, 24.0, distance( cameraPosition, f15Wp ) ) );
          if ( grit > 0.01 ) {
            vec2 gp = f15Wp.xz / 0.78; vec3 mean = textureLod( uGroundA, vec3( gp, 2.0 ), 8.0 ).rgb;
            float d = dot( texture( uGroundA, vec3( gp, 2.0 ) ).rgb, vec3( 0.333 ) ) / max( 0.02, dot( mean, vec3( 0.333 ) ) );
            tD.rgb *= mix( 1.0, clamp( d, 0.40, 1.9 ), 0.85 * grit );
            nD += ( texture( uGroundN, vec3( gp, 2.0 ) ).xy * 2.0 - 1.0 ) * 0.9 * grit;
            vec2 sp = f15Wp.xz * 7.0, sc = floor( sp ), sf = fract( sp ) - 0.5; float sh = gHash( sc ), sr = 0.10 + 0.28 * pow( gHash( sc + 7.0 ), 2.2 );
            vec2 so = ( sf - ( vec2( gHash( sc + 3.0 ), gHash( sc + 5.0 ) ) - 0.5 ) * 0.4 ) * vec2( 1.0, 0.75 + 0.5 * sh ); float sa = atan( so.y, so.x ), sd = length( so ) / ( sr * ( 0.82 + 0.20 * sin( sa * 3.0 + sh * 40.0 ) + 0.13 * sin( sa * 5.0 + sh * 90.0 ) ) );
            float stone = step( 0.58, sh ) * ( 1.0 - smoothstep( 0.80, 1.0, sd ) ) * grit, under = step( 0.58, sh ) * ( 1.0 - smoothstep( 0.9, 1.5, sd ) ) * grit;
            tD.rgb *= 1.0 - 0.45 * under * ( 1.0 - stone ); tD.rgb = mix( tD.rgb, mean * mix( vec3( 0.85, 0.88, 0.95 ), vec3( 1.65, 1.62, 1.55 ), gHash( sc + 11.0 ) ) * clamp( d, 0.6, 1.5 ), stone * 0.75 );
            nD = mix( nD, so / sr * 1.1, stone );
          }
          g = mix( g, tD * vec4( vec3( 0.74, 0.66, 0.56 ) * ( 1.0 + track * 0.16 - rut * 0.42 ), 1.0 ), bare );
          f15Gn = mix( f15Gn, nD, bare );
          f15Grass = g.rgb * mix( 0.64, 1.02, f15Med * 0.6 + f15Fine * 0.4 );
          // Mottling and the shade between the blades fade with distance, as they do on the outer disc
          float eye = distance( cameraPosition, f15Wp ), mot = smoothstep( 0.25, 0.75, f15Noise( f15Wp.xz * 1.9 ) * 0.55 + f15Noise( f15Wp.xz * 5.3 ) * 0.45 );
          f15Grass *= 0.62 + 0.76 * mix( 0.5, mot, 1.0 - smoothstep( 30.0, 150.0, eye ) );
          f15Grass *= mix( vec3( 1.0 ), vec3( 1.02, 1.10, 1.34 ) * mix( 0.86, 1.14, f15Broad ), max( smoothstep( 50.0, 190.0, eye ), 0.7 * smoothstep( 270.0, 330.0, length( f15Wp.xz ) ) ) * ( 1.0 - track ) );
          f15GrassRough = mix( 0.99, 0.90, g.a );
        }

        // 4. Wet Salt Mud (seamless WebP PBR), Mossy Ancient Causeway, Brine-Mist Fen & Town Basalt Paving
        vec3 f15MudTex = texture2D( uMudDiffMap, f15Wp.xz * 0.09 ).rgb;
        float f15MudRoughTex = texture2D( uMudRoughMap, f15Wp.xz * 0.09 ).r;
        vec3 f15Mud = mix( uMudCol, f15MudTex * 1.35, 0.68 ) * mix( 0.85, 1.15, f15Med * 0.6 + f15Fine * 0.4 );
        vec3 f15Causeway = mix( uCausewayCol, uTownCol * 0.85, 0.38 );
        // Salt fen: black peat and weed mud, tussocks of moor grass, and still pools in the low spots
        vec3 f15Fen = uFenCol;
        float f15FenRough = 0.92, f15Pool = 0.0;
        if ( f15FenMask > 0.01 ) {
          vec2 nM, nT;
          vec4 mire = gTile( 10.0, f15Wp.xz / 3.2, nM ), turfy = gTile( 5.0, f15Wp.xz / 2.6, nT );
          float hump = f15Med * 0.62 + f15Fine * 0.26 + mire.a * 0.16;
          float tus = smoothstep( 0.50, 0.64, hump );
          f15Pool = ( 1.0 - smoothstep( 0.30, 0.37, hump ) ) * ( 1.0 - smoothstep( 0.02, 0.07, f15Slope ) );
          vec3 fen = mix( mire.rgb * vec3( 0.52, 0.50, 0.44 ), turfy.rgb * vec3( 0.78, 0.74, 0.55 ), tus );
          f15Fen = mix( fen * mix( 0.78, 1.10, f15Broad ), vec3( 0.012, 0.017, 0.017 ), f15Pool * 0.92 );
          f15FenRough = mix( mix( mix( 0.86, 0.52, 1.0 - mire.a ), 0.97, tus ), 0.10, f15Pool );
          f15Gn = mix( f15Gn, mix( nM, nT, tus ) * ( 1.0 - f15Pool ), f15FenMask );
        }
        // Town ground: swept cobbles in the city; the small hamlets keep trodden earth between theirs
        vec4 f15Town = vec4( uTownCol, 0.9 );
        if ( f15TownMask > 0.01 ) {
          vec2 nP, nE;
          vec4 pv = gPaving( f15Wp.xz, nP ), ea = gTile( 2.0, f15Wp.xz / 3.0, nE ) * vec4( 0.70, 0.62, 0.53, 1.0 );
          float bareT = smoothstep( 0.40, 0.56, f15Med * 0.62 + f15Fine * 0.24 + ( 1.0 - f15TownMask ) * 0.5 );
          bareT *= clamp( max( max( f15InWindmill, f15InReefCove ), max( f15InNwHamlet, max( f15InNeCamp, f15InSeVill ) ) ), 0.0, 1.0 );
          f15Town = mix( pv, ea * vec4( vec3( mix( 0.80, 1.12, f15Broad ) ), 1.0 ), bareT );
          f15Gn = mix( f15Gn, mix( nP, nE, bareT ), f15TownMask );
        }

        // Compose coherent multi-layer albedo & base roughness from shared weights
        vec3 f15Albedo = f15Basalt;
        float f15Rough = mix( 0.78, 0.92, f15StoneRough );

        f15Albedo = mix( f15Albedo, f15Grass, f15GrassMask );
        f15Rough = mix( f15Rough, f15GrassRough, f15GrassMask );

        f15Albedo = mix( f15Albedo, f15Town.rgb, f15TownMask );
        f15Rough = mix( f15Rough, mix( 0.97, 0.80, f15Town.a ), f15TownMask );
        float f15Tiled = clamp( max( max( f15GrassMask, f15TownMask ), f15FenMask ), 0.0, 1.0 ) * ( 1.0 - f15SteepMask * f15FenMask );

        f15Albedo = mix( f15Albedo, f15Fen, f15FenMask * ( 1.0 - 0.9 * f15SteepMask ) );
        f15Rough = mix( f15Rough, f15FenRough, f15FenMask );

        f15Albedo = mix( f15Albedo, f15Salt, f15SaltMask );
        f15Rough = mix( f15Rough, mix( 0.78, 0.95, f15SaltRoughTex ), f15SaltMask );

        f15Albedo = mix( f15Albedo, f15Mud, f15MudMask );
        f15Rough = mix( f15Rough, mix( 0.32, 0.62, f15MudRoughTex ), f15MudMask );

        f15Albedo = mix( f15Albedo, f15Causeway, f15CausewayMask );
        f15Rough = mix( f15Rough, 0.54, f15CausewayMask );

        // Low banks on the grassy tops: earth with roots and half-buried stones, grass hanging over the lip.
        float f15Bank = smoothstep( 0.10, 0.30, f15Slope ) * ( 1.0 - smoothstep( 0.62, 0.86, f15Slope ) ) * smoothstep( 21.0, 25.0, f15Y ) * ( 1.0 - f15TownMask );
        if ( f15Bank > 0.01 ) {
          float across = f15Wp.x - f15Wp.z, cob = f15Noise( vec2( across * 1.9, f15Y * 3.1 ) ), grit = f15Noise( vec2( across * 9.0, f15Y * 11.0 ) ), root = f15Noise( vec2( across * 5.0, f15Y * 0.9 ) );
          vec3 soil = vec3( 0.108, 0.078, 0.050 ) * ( 0.55 + 0.75 * grit ) * ( 0.75 + 0.5 * root );
          soil = mix( soil, vec3( 0.200, 0.180, 0.150 ) * ( 0.65 + 0.6 * grit ), smoothstep( 0.62, 0.70, cob ) );
          soil = mix( soil, uGrassCol * 0.55, smoothstep( 0.50, 0.75, f15Noise( vec2( across * 3.3, f15Y * 1.3 + 7.0 ) ) ) * 0.7 );
          f15Albedo = mix( f15Albedo, soil, f15Bank * 0.94 ); f15Rough = mix( f15Rough, 0.97, f15Bank );
        }

        // 5. Dynamic Tide Waterline & 0.8m Capillary Wetness Band (wetness_roughness_multiplier = 0.42)
        float f15WaveLap = sin( f15Wp.x * 0.24 + f15Wp.z * 0.19 + uTime * 1.7 ) * 0.05;
        float f15CapTop = uCapillaryHeight + ( f15Med - 0.5 ) * 0.20 + f15WaveLap;
        float f15HAboveWater = f15Y - uWaterLevel;
        float f15TideWet = 1.0 - smoothstep( 0.0, max( 0.18, f15CapTop ), f15HAboveWater );
        float f15TotalWet = max( f15TideWet, uRainWet * 0.55 );

        // Physically grounded porous albedo darkening in waterline + 0.8m capillary fringe
        float f15WetDarken = mix( 1.0, mix( 0.46, 0.36, f15SaltMask ), f15TideWet );
        f15WetDarken *= mix( 1.0, 0.80, uRainWet * ( 1.0 - f15TideWet ) );
        f15Albedo *= f15WetDarken;
        f15Albedo = mix( f15Albedo, f15Albedo * vec3( 0.86, 0.94, 1.03 ), f15TideWet * 0.50 );

        // Subtle mineral contact foam line right at active tide level
        float f15FoamEdge = exp( -pow( ( f15HAboveWater - 0.04 - f15WaveLap ) * 9.0, 2.0 ) ) * ( 0.45 + 0.55 * f15Fine );
        f15Albedo = mix( f15Albedo, vec3( 0.78, 0.88, 0.92 ), f15FoamEdge * 0.28 );

        // Coupled micro-height field for distance-attenuated derivative normals
        float f15MicroH = f15StoneLum * 0.45 * ( 1.0 - f15SaltMask ) * ( 1.0 - f15Tiled )
                        + f15ColRib * f15SteepMask * 0.10
                        - f15SaltCrack * f15SaltMask * 0.40
                        + f15Fine * 0.22 * ( 1.0 - f15Tiled );

        diffuseColor.rgb = f15Albedo;`
      )
      .replace('#include <opaque_fragment>', 'outgoingLight += lampAt( vF15WorldPos ) * diffuseColor.rgb * max( vF15WorldNormal.y, 0.0 );\n#include <opaque_fragment>')
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = f15Rough * mix( 1.0, uWetnessRoughMult, f15TotalWet );
        // Specular antialiasing from world-normal derivatives
        vec3 f15dNdx = dFdx( vF15WorldNormal );
        vec3 f15dNdy = dFdy( vF15WorldNormal );
        float f15SpecVar = max( dot( f15dNdx, f15dNdx ), dot( f15dNdy, f15dNdy ) );
        roughnessFactor = clamp( sqrt( roughnessFactor * roughnessFactor + f15SpecVar * 0.45 ), 0.14, 0.98 );`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 f15Smooth = normal;
        #include <normal_fragment_maps>
        normal = normalize( mix( normal, f15Smooth, max( f15Tiled, f15RockMask ) ) ); // the map is laid out from above and would smear down a bank
        normal = gBend( normal, f15Gn, 0.85 * f15Tiled * ( 1.0 - f15TideWet ) * ( 1.0 - smoothstep( 40.0, 150.0, length( vViewPosition ) ) ) );
        {
          float f15DistFade = 1.0 - smoothstep( 26.0, 120.0, length( vViewPosition ) );
          if ( f15DistFade > 0.001 ) {
            vec3 f15dPosX = dFdx( -vViewPosition );
            vec3 f15dPosY = dFdy( -vViewPosition );
            vec3 f15R1 = cross( f15dPosY, normal );
            vec3 f15R2 = cross( normal, f15dPosX );
            float f15Det = dot( f15dPosX, f15R1 );
            if ( abs( f15Det ) > 1e-6 ) {
              float f15dHx = dFdx( f15MicroH );
              float f15dHy = dFdy( f15MicroH );
              vec3 f15Grad = sign( f15Det ) * ( f15dHx * f15R1 + f15dHy * f15R2 );
              float f15BumpStr = ( 0.30 - 0.12 * f15TideWet ) * f15DistFade;
              normal = normalize( abs( f15Det ) * normal - f15Grad * f15BumpStr );
            }
          }
        }`
      );
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData.terrainUniforms = terrainUniforms;
  return mesh;
}

/* ============================================================================
 * 2. BRINEHOLD TOWN, BELL TOWER, INN, FORGE, LOTTI HUT & CABLEWAY
 * ============================================================================ */
function makeHarborHouse(mats, w = 9, h = 7.5, d = 8, isInn = false) {
  const g = new THREE.Group();
  const plinthH = 2.6;
  const upperH = h - plinthH;
  const overhangX = 0.65;
  const overhangZ = 0.75;

  // 1. Stepped Basalt Masonry Plinth (玄武岩基座 + 防潮勒腳)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.55, d + 0.7), mats.basalt);
  foot.position.y = 0.275;
  foot.receiveShadow = true;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, plinthH, d), mats.basalt);
  base.position.y = plinthH * 0.5;
  base.castShadow = true;
  base.receiveShadow = true;
  const plinthTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.52, 0.28, d + 0.52), mats.basalt);
  plinthTrim.position.y = plinthH + 0.06;
  g.add(foot, base, plinthTrim);

  // 2. Salt-Plaster Upper Story (Jettied slightly over basalt plinth)
  const uw = w + 0.36;
  const ud = d + 0.36;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(uw, upperH, ud), mats.plaster);
  upper.position.y = plinthH + upperH * 0.5;
  upper.castShadow = true;
  upper.receiveShadow = true;
  g.add(upper);

  // 3. Exposed Pine-Tar Timber Framing & Truss Brackets (木桁架結構)
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, h + 0.1, 0.36), mats.wood);
    post.position.set(sx * (uw * 0.5), h * 0.5, sz * (ud * 0.5));
    g.add(post);
    // Diagonal timber jetty corbel supporting the overhanging upper floor
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.24), mats.wood);
    corbel.position.set(sx * (w * 0.5 + 0.08), plinthH - 0.35, sz * (d * 0.5 + 0.08));
    corbel.rotation.z = sx * -0.45;
    corbel.rotation.x = sz * 0.45;
    g.add(corbel);
  });
  // Horizontal fascia tie-beams & top wall-plate beams
  [plinthH + 0.18, h - 0.14].forEach((by) => {
    const beamF = new THREE.Mesh(new THREE.BoxGeometry(uw + 0.24, 0.28, 0.28), mats.wood);
    beamF.position.set(0, by, ud * 0.5 + 0.04);
    const beamB = beamF.clone();
    beamB.position.z = -(ud * 0.5 + 0.04);
    const beamL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, ud + 0.24), mats.wood);
    beamL.position.set(-(uw * 0.5 + 0.04), by, 0);
    const beamR = beamL.clone();
    beamR.position.x = uw * 0.5 + 0.04;
    g.add(beamF, beamB, beamL, beamR);
  });
  // Front & back half-timber vertical studs + diagonal knee braces
  [-1, 1].forEach((fz) => {
    const midStud = new THREE.Mesh(new THREE.BoxGeometry(0.24, upperH, 0.22), mats.wood);
    midStud.position.set(0, plinthH + upperH * 0.5, fz * (ud * 0.5 + 0.04));
    g.add(midStud);
    [-1, 1].forEach((sx) => {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.20, Math.min(2.6, upperH * 0.65), 0.20), mats.wood);
      brace.position.set(sx * (uw * 0.36), plinthH + upperH * 0.68, fz * (ud * 0.5 + 0.04));
      brace.rotation.z = sx * 0.58;
      g.add(brace);
    });
  });

  // 4. Pitched Gable Slate Roof with Timber Ridge & Triangular Gables (斜屋頂 + 屋脊木桁)
  const roofPeakH = Math.max(2.8, Math.min(4.2, w * 0.38));
  const halfSpanX = uw * 0.5 + overhangX;
  const slopeLen = Math.hypot(halfSpanX, roofPeakH);
  const slopeAng = Math.atan2(roofPeakH, halfSpanX);
  const roofLenZ = ud + overhangZ * 2;

  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.25, 0.28, roofLenZ), mats.roof);
    slab.position.set(side * (halfSpanX * 0.5), h + roofPeakH * 0.5 + 0.05, 0);
    slab.rotation.z = -side * slopeAng;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
    // Exposed timber bargeboard framing the front & back roof gables
    [-1, 1].forEach((fz) => {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.32, 0.24, 0.22), mats.wood);
      barge.position.set(side * (halfSpanX * 0.5), h + roofPeakH * 0.5 - 0.05, fz * (roofLenZ * 0.5 - 0.14));
      barge.rotation.z = -side * slopeAng;
      g.add(barge);
    });
  });

  // Triangular gable end-walls (Front & Back)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-uw * 0.5, 0);
  gableShape.lineTo(uw * 0.5, 0);
  gableShape.lineTo(0, roofPeakH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.26, bevelEnabled: false });
  [-1, 1].forEach((fz) => {
    const gable = new THREE.Mesh(gableGeo, mats.plaster);
    gable.position.set(0, h, fz > 0 ? (ud * 0.5 - 0.26) : (-ud * 0.5));
    g.add(gable);
    // King-post timber strut in gable peak
    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, roofPeakH * 0.88, 0.24), mats.wood);
    kingPost.position.set(0, h + roofPeakH * 0.44, fz * (ud * 0.5 + 0.04));
    g.add(kingPost);
  });

  // Heavy Timber Ridge Beam + Basalt Chimney
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.40, roofLenZ + 0.3), mats.wood);
  ridge.position.set(0, h + roofPeakH + 0.12, 0);
  g.add(ridge);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.05, roofPeakH + 1.35, 1.05), mats.basalt);
  chimney.position.set(uw * 0.24, h + roofPeakH * 0.62, -ud * 0.22);
  chimney.castShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 1.3), mats.darkMetal);
  chimneyCap.position.set(uw * 0.24, h + roofPeakH + 0.68, -ud * 0.22);
  g.add(chimney, chimneyCap);

  // 5. Framed Multi-Pane Warm Glowing Harbor Windows (暖色窗光 -> Selective Bloom Layer)
  function addFramedWindow(x, y, z, rotY = 0, ww = 1.35, wh = 1.55) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.26, wh + 0.26, 0.18), mats.wood);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.42, 0.16, 0.34), mats.basalt);
    sill.position.set(0, -wh * 0.5 - 0.12, 0.08);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.22), mats.warmWindow);
    glass.layers.enable(BLOOM_LAYER);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.09, wh + 0.04, 0.25), mats.wood);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.04, 0.09, 0.25), mats.wood);
    wg.add(frame, sill, glass, mullionV, mullionH);
    g.add(wg);
  }
  const winY = plinthH + upperH * 0.52;
  [-uw * 0.26, uw * 0.26].forEach((wx) => {
    addFramedWindow(wx, winY, ud * 0.5 + 0.04, 0);
  });
  // Gable attic window & side harbor windows
  addFramedWindow(0, h + roofPeakH * 0.42, ud * 0.5 + 0.05, 0, 0.95, 1.05);
  addFramedWindow(uw * 0.5 + 0.04, winY, 0, Math.PI / 2, 1.25, 1.4);
  addFramedWindow(-(uw * 0.5 + 0.04), winY, 0, -Math.PI / 2, 1.25, 1.4);

  // 6. Entry Doorway, Stone Step, Porch Canopy & Hanging Oil Lantern
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.34, 1.1), mats.basalt);
  step.position.set(0, 0.17, d * 0.5 + 0.48);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.92, 2.48, 0.26), mats.wood);
  doorFrame.position.set(0, 1.28, d * 0.5 + 0.06);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.26, 0.30), mats.darkMetal);
  door.position.set(0, 1.18, d * 0.5 + 0.08);
  const doorLanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.65), mats.darkMetal);
  doorLanternArm.position.set(1.22, 2.45, d * 0.5 + 0.34);
  const doorLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.lanternGlow);
  doorLantern.position.set(1.22, 2.22, d * 0.5 + 0.62);
  doorLantern.layers.enable(BLOOM_LAYER);
  g.add(step, doorFrame, door, doorLanternArm, doorLantern);

  if (isInn) {
    const signArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.35), mats.darkMetal);
    signArm.position.set(-1.7, 3.6, d * 0.5 + 0.62);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.92, 0.16), mats.bronze);
    sign.position.set(0, 3.25, d * 0.5 + 0.58);
    const innLampL = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), mats.lanternGlow);
    innLampL.position.set(-1.55, 3.25, d * 0.5 + 0.68);
    innLampL.layers.enable(BLOOM_LAYER);
    const innLampR = innLampL.clone();
    innLampR.position.x = 1.55;
    innLampR.layers.enable(BLOOM_LAYER);
    g.add(signArm, sign, innLampL, innLampR);
  }
  return g;
}

export function buildWorldArchitecture(scene, mats, onAsyncUpdate = null, { town, flames }) {
  const anim = {
    pendulum: null,
    bellBeaconMat: null,
    waterwheels: [],
    cages: [],
    cableFlags: [],
    sealMesh: null,
    resonancePipes: [],
    nicheCrabsProp: null,
    winchHandles: [],
    sluiceGears: [],
    resonanceMat: mats.resonanceGlow,
    bossPortalRing: null,
    f16Underside: null,
    f16TrussMat: null,
    f16PlateMat: null,
    colliders: [],
    reflectedDetails: [],
    cliffChunks: [],
    halos: null
  };
  const haloCoords = []; // [x, y, z, size] for single-draw-call GPU billboard lantern halos

  const addCircleCollider = (x, z, r, minY = -5, maxY = 120) => {
    anim.colliders.push({ type: 'circle', x, z, r, minY, maxY });
  };
  const addBoxCollider = (x, z, hx, hz, rotY = 0, minY = -5, maxY = 120) => {
    anim.colliders.push({ type: 'box', x, z, hx, hz, rotY, minY, maxY });
  };

  // Helper to batch repeated static meshes into a single InstancedMesh draw call
  const _instDummy = new THREE.Object3D();
  function addInstanced(geo, mat, specs, castShadow = false, receiveShadow = false) {
    if (!specs.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, specs.length);
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      _instDummy.position.set(s.x || 0, s.y || 0, s.z || 0);
      _instDummy.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0);
      _instDummy.scale.set(s.sx || 1, s.sy || 1, s.sz || 1);
      _instDummy.updateMatrix();
      im.setMatrixAt(i, _instDummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    im.matrixAutoUpdate = false;
    im.updateMatrix();
    scene.add(im);
    return im;
  }

  // Collector for purely static architectural meshes -> merged by (material, bloom, shadow) into ~12 draw calls!
  const staticArchRoot = new THREE.Group();
  const bloomCheck = new THREE.Layers();
  bloomCheck.set(BLOOM_LAYER);

  // Appends repeated static specs into staticArchRoot so flushStaticArchitecture() merges them with ZERO extra DC!
  function addStaticBatch(geo, mat, specs, castShadow = false, receiveShadow = true) {
    if (!specs.length) return;
    const baseG = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!baseG.attributes.normal) baseG.computeVertexNormals();
    if (!baseG.attributes.uv) {
      baseG.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(baseG.attributes.position.count * 2), 2));
    }
    for (const attr of Object.keys(baseG.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') baseG.deleteAttribute(attr);
    }
    const parts = [];
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      _instDummy.position.set(s.x || 0, s.y || 0, s.z || 0);
      _instDummy.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0);
      _instDummy.scale.set(s.sx || 1, s.sy || 1, s.sz || 1);
      _instDummy.updateMatrix();
      const g = baseG.clone();
      g.applyMatrix4(_instDummy.matrix);
      parts.push(g);
    }
    baseG.dispose();
    const merged = parts.length === 1 ? parts[0] : BufferGeometryUtils.mergeGeometries(parts, false);
    if (parts.length > 1) {
      for (let i = 0; i < parts.length; i++) parts[i].dispose();
    }
    if (!merged) return;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    staticArchRoot.add(m);
  }

  function flushStaticArchitecture() {
    staticArchRoot.updateMatrixWorld(true);
    const buckets = new Map();
    const lights = [];

    staticArchRoot.traverse((obj) => {
      if (obj.isLight) {
        const pos = new THREE.Vector3();
        obj.getWorldPosition(pos);
        lights.push({ light: obj, pos });
        return;
      }
      if (!obj.isMesh || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
      const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { mat: obj.material, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, geos: [] };
        buckets.set(key, bucket);
      }
      const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      g.applyMatrix4(obj.matrixWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') g.deleteAttribute(attr);
      }
      bucket.geos.push(g);
    });

    for (const b of buckets.values()) {
      if (!b.geos.length) continue;
      const merged = BufferGeometryUtils.mergeGeometries(b.geos, false);
      for (let i = 0; i < b.geos.length; i++) b.geos[i].dispose();
      if (!merged) continue;
      const m = new THREE.Mesh(merged, b.mat);
      m.castShadow = b.castShadow;
      m.receiveShadow = b.receiveShadow;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      scene.add(m);
    }

    for (let i = 0; i < lights.length; i++) {
      const { light, pos } = lights[i];
      light.position.copy(pos);
      scene.add(light);
    }
  }

  // --- A. OVERHEAD FLOOR 16 STEEL UNDERSIDE MEGASTRUCTURE AT y=385m (TRUE Ø 8.6km / R=4,250m!) ---
  const f16Group = new THREE.Group();
  f16Group.position.set(0, 385, 0);

  const f16PlateMat = new THREE.MeshStandardMaterial({
    color: 0x1b2736,
    emissive: 0x0b1522,
    emissiveIntensity: 0.16,
    roughness: 0.82,
    metalness: 0.58,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    forceSinglePass: true
  });
  const f16TrussMat = new THREE.MeshStandardMaterial({
    color: 0x263547,
    emissive: 0x101d2c,
    emissiveIntensity: 0.22,
    roughness: 0.72,
    metalness: 0.68,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    forceSinglePass: true
  });

  // Translucent underside deck shadow halo (Floor 16 bottom hull spanning 8.6 km!)
  const f16Disk = new THREE.Mesh(new THREE.RingGeometry(240, 4280, 64), f16PlateMat);
  f16Disk.rotation.x = Math.PI / 2;
  f16Group.add(f16Disk);

  // Merge 5 concentric rings + 16 radial girders + 32 diagonal struts into 1 static mesh (-2 DC!)
  const _f16Parts = [];
  const _bakeF16 = (baseGeo, mat4) => {
    const g = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
    g.applyMatrix4(mat4);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const a of Object.keys(g.attributes)) {
      if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    }
    _f16Parts.push(g);
  };
  const ringRadii = [260, 750, 1550, 2750, 4250];
  const _ringGeo = new THREE.TorusGeometry(1.0, 0.011, 6, 64);
  for (let i = 0; i < ringRadii.length; i++) {
    const r = ringRadii[i];
    _instDummy.position.set(0, -3.5, 0);
    _instDummy.rotation.set(Math.PI / 2, 0, 0);
    _instDummy.scale.set(r, r, r);
    _instDummy.updateMatrix();
    _bakeF16(_ringGeo, _instDummy.matrix);
  }
  _ringGeo.dispose();

  const _ribGeo = new THREE.BoxGeometry(22.0, 14.0, 4250);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    _instDummy.position.set(Math.sin(ang) * 2125, -5.5, Math.cos(ang) * 2125);
    _instDummy.rotation.set(0, ang, 0);
    _instDummy.scale.set(1, 1, 1);
    _instDummy.updateMatrix();
    _bakeF16(_ribGeo, _instDummy.matrix);
  }
  _ribGeo.dispose();

  const _braceGeo = new THREE.BoxGeometry(12.0, 8.5, 1180);
  for (let i = 0; i < 32; i++) {
    const ang = (i / 32) * Math.PI * 2;
    const midR = 1150;
    const tilt = (i % 2 === 0 ? 1 : -1) * 0.56;
    _instDummy.position.set(Math.sin(ang) * midR, -8.5, Math.cos(ang) * midR);
    _instDummy.rotation.set(0, ang + tilt, 0);
    _instDummy.scale.set(1, 1, 1);
    _instDummy.updateMatrix();
    _bakeF16(_braceGeo, _instDummy.matrix);
  }
  _braceGeo.dispose();
  const f16TrussGeo = BufferGeometryUtils.mergeGeometries(_f16Parts, false);
  _f16Parts.forEach((g) => g.dispose());
  const f16TrussMesh = new THREE.Mesh(f16TrussGeo, f16TrussMat);
  f16TrussMesh.name = 'f16TrussMesh';
  f16TrussMesh.frustumCulled = false;
  f16Group.add(f16TrussMesh);

  scene.add(f16Group);
  anim.f16Underside = f16Group;
  anim.f16TrussMat = f16TrussMat;
  anim.f16PlateMat = f16PlateMat;

  // --- B. BRINEHOLD MAIN TOWN (+32m West Cliff Plateau) ---
  // Floor-041-style Baked 1024px Plaza Contact AO Map + Dusk Warm Light-Pool Map
  const plazaAO = (() => {
    const n = 1024;
    const cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, n, n);
    function spot(wx, wz, rx, rz, strength) {
      ctx.save();
      ctx.translate(((wx + 137) / 82) * n, ((wz + 41) / 86) * n);
      ctx.scale((rx / 82) * n, (rz / 86) * n);
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, `rgba(34,38,48,${strength * 0.6})`);
      gr.addColorStop(0.55, `rgba(42,48,60,${strength * 0.18})`);
      gr.addColorStop(1, 'rgba(48,54,64,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    // Contact shade under the houses, tower and forge that stand on this deck
    spot(-96, 18, 9.5, 9.0, 0.62);   // Tidemark Inn
    spot(-98, -27.2, 8.8, 7.6, 0.60); // Klaus Brine-Smithy
    spot(-91.5, -21, 5.2, 3.0, 0.50); // Dual-bath forge
    spot(-89.5, -25.2, 4.2, 3.8, 0.48); // Blacksmith stall
    spot(-78, 26, 7.8, 7.8, 0.64);   // Bronze Tide Bell Tower
    spot(-72, 41, 6.2, 5.8, 0.56);   // Lotti's Hut
    spot(-116, -20, 8.0, 7.6, 0.58); // NW House
    spot(-118, 22, 7.6, 7.4, 0.58);  // SW House
    spot(-80, -24, 7.2, 6.8, 0.56);  // NE House
    spot(-126, -32, 7.2, 7.2, 0.62); // Clocktower
    spot(-108, 0, 8.2, 8.2, 0.34);   // Teleport Dais rim shadow
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
  })();

  const plazaMat = createPavingMaterial(mats.ground, {
    key: 'plaza-ao-pools',
    extra: (sh) => {
      sh.uniforms.uPlazaAO = { value: plazaAO };
      sh.fragmentShader = `uniform sampler2D uPlazaAO;\n${sh.fragmentShader
        .replace('diffuseColor.rgb = pave.rgb;', `vec2 pUv = clamp( vec2( ( vPlazaSite.x + 137.0 ) / 82.0, 1.0 - ( vPlazaSite.z + 41.0 ) / 86.0 ), 0.002, 0.998 );
          diffuseColor.rgb = pave.rgb * texture2D( uPlazaAO, pUv ).rgb;`)}`;
    }
  });

  // Paved Harbor Plaza deck (world-space UV)
  const plazaDeckMain = new THREE.Mesh(new THREE.BoxGeometry(69, 0.6, 83), plazaMat);
  plazaDeckMain.position.set(-102.5, 31.8, 3.5);
  plazaDeckMain.receiveShadow = true;
  // East of x = -68 the paving gives way to loess and turf around the ferry tower (terrain shader).
  staticArchRoot.add(plazaDeckMain);

  // Teleport Gate Plaza Dais (-108, 32, 0) + Floor-041-style Radial Tide-Compass Mosaic Disk!
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 7.0, 0.45, 32), mats.basalt);
  dais.position.set(-108, 32.15, 0);
  dais.receiveShadow = true;
  staticArchRoot.add(dais);
  const daisRing = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.14, 10, 48), mats.bronze);
  daisRing.rotation.x = Math.PI / 2;
  daisRing.position.set(-108, 32.38, 0);
  staticArchRoot.add(daisRing);
  const mosaicMat = new THREE.MeshStandardMaterial({
    map: mats.tideMosaicTex,
    roughness: 0.74,
    metalness: 0.08
  });
  const mosaicDisk = new THREE.Mesh(new THREE.CircleGeometry(5.94, 64), mosaicMat);
  mosaicDisk.rotation.x = -Math.PI / 2;
  mosaicDisk.position.set(-108, 32.395, 0);
  mosaicDisk.receiveShadow = true;
  scene.add(mosaicDisk);
  const sealMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 10.5),
    new THREE.MeshBasicMaterial({
      map: mats.teleportSealTex, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  sealMesh.rotation.x = -Math.PI / 2;
  sealMesh.position.set(TOWN.x, TOWN.y + 0.62, TOWN.z);
  sealMesh.layers.enable(BLOOM_LAYER);
  scene.add(sealMesh);
  anim.sealMesh = sealMesh;
  buildBrinehold({ scene, addBoxCollider, addCircleCollider, bloomLayer: BLOOM_LAYER });
  // +32m BRINEHOLD PERIMETER SAFE-ZONE BOUNDARY MARKERS (clean perimeter corners only — never overlapping East Quay iron railing!)
  const safeMarkerCoords = [
    [-68, 44], [-86, 44], [-104, 44], [-122, 44],
    [-72, -37], [-90, -37], [-108, -37], [-124, -37]
  ];
  const safePosts = [];
  const safeCrystals = [];
  safeMarkerCoords.forEach(([sx, sz]) => {
    safePosts.push({ x: sx, y: 32.7, z: sz });
    safeCrystals.push({ x: sx, y: 33.65, z: sz });
    addCircleCollider(sx, sz, 0.46, 31, 35);
  });
  coreSwap({
    items: safePosts.map((p, i) => ({ n: 'ward_post', x: p.x, y: 32.0, z: p.z, ry: i * 0.8 })),
    old: [addInstanced(new THREE.CylinderGeometry(0.28, 0.36, 1.4, 6), mats.basalt, safePosts, false, true)]
  });
  const safeCrystalIm = addInstanced(new THREE.OctahedronGeometry(0.24, 0), mats.safeZoneGlow, safeCrystals, false, false);
  if (safeCrystalIm) safeCrystalIm.layers.enable(BLOOM_LAYER);

  // TWIN-PENDULUM BRONZE TIDE BELL TOWER (-78, 32, 26)
  const tower = new THREE.Group();
  tower.position.set(-78, 32, 26);
  const tPlinth = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.6, 9.2), mats.basalt);
  tPlinth.position.y = 0.8; tPlinth.receiveShadow = true;
  const tBase = new THREE.Mesh(new THREE.BoxGeometry(7.6, 15, 7.6), mats.basalt);
  tBase.position.y = 7.5; tBase.castShadow = true; tBase.receiveShadow = true;
  tower.add(tPlinth, tBase);
  // 4 Stepped Basalt Corner Buttresses & Bronze Structural Bands
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([bx, bz]) => {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.3, 14.4, 1.3), mats.basalt);
    buttress.position.set(bx * 3.7, 7.2, bz * 3.7);
    buttress.castShadow = true;
    tower.add(buttress);
  });
  [6.0, 12.0, 15.0].forEach((by) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.38, 8.2), mats.bronze);
    band.position.y = by;
    tower.add(band);
  });
  // Open Pine-Tar Timber Belfry (4 heavy posts + knee braces so the E2 Bronze Bell is clearly visible!)
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([bx, bz]) => {
    const bPost = new THREE.Mesh(new THREE.BoxGeometry(0.68, 5.8, 0.68), mats.wood);
    bPost.position.set(bx * 2.8, 17.9, bz * 2.8);
    bPost.castShadow = true;
    tower.add(bPost);
  });
  const belfryFloor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 7.2), mats.wood);
  belfryFloor.position.y = 15.25;
  const belfryTop = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.65, 7.6), mats.wood);
  belfryTop.position.y = 20.65;
  tower.add(belfryFloor, belfryTop);
  const tRoof = new THREE.Mesh(new THREE.ConeGeometry(6.3, 5.6, 4), mats.roof);
  tRoof.rotation.y = Math.PI / 4; tRoof.position.y = 23.6; tRoof.castShadow = true;
  tower.add(tRoof);
  // Giant E2 Bronze Bell + Swinging Twin Pendulum
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.75, 2.3, 18), mats.bronze);
  bell.position.set(0, 18.0, 0);
  tower.add(bell);
  const pendulum = new THREE.Group();
  pendulum.position.set(-78, 32 + 14.5, 26 + 4.15);
  const pRod = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 6.4, 8), mats.bronze);
  pRod.position.y = -3.2;
  const pBob = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 18), mats.bronze);
  pBob.rotation.x = Math.PI / 2; pBob.position.y = -6.4;
  pendulum.add(pRod, pBob);
  scene.add(pendulum);
  anim.pendulum = pendulum;
  // Alert Beacon Lantern atop Bell Tower (Selective Bloom)
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.2 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 12), beaconMat);
  beacon.position.set(-78, 32 + 26.6, 26);
  beacon.layers.enable(BLOOM_LAYER);
  scene.add(beacon);
  anim.bellBeaconMat = beaconMat;
  // Bulletin Board at South Steps
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.22), mats.wood);
  board.position.set(0, 2.0, 4.65);
  tower.add(board);
  scene.add(tower);
  // The carved tower comes with the town kit; its bells hang in the open belfry above the tide dial.
  town.place('belltower', { x: -78, y: 32.0, z: 26, ry: Math.PI });
  town.whenReady(() => {
    tower.visible = false;
    pendulum.visible = false;
    beacon.scale.setScalar(0.26);
    beacon.position.set(-78, 32 + 13.75, 26 - 2.9);
    onAsyncUpdate?.();
  });

  // Town houses: a procedural stand-in is shown until the town kit (world-town.js) is on screen. The kit owns the
  // collision, so walls are solid where they are drawn.
  function addSwappableBuilding({ kind, height, x, y, z, rotY, fallbackMesh }) {
    fallbackMesh.position.set(x, y, z);
    fallbackMesh.rotation.y = rotY;
    scene.add(fallbackMesh);
    town.place(kind, { x, y, z, ry: rotY, h: height });
    town.whenReady(() => {
      fallbackMesh.removeFromParent();
      fallbackMesh.traverse((o) => o.geometry?.dispose());
    });
  }

  // TIDEMARK INN (潮痕亭酒館, -96, 32.1, 18)
  addSwappableBuilding({
    kind: 'hall',
    height: 12.6,
    x: -96, y: 32.1, z: 18,
    rotY: 0,
    fallbackMesh: makeHarborHouse(mats, 12, 8.6, 9.5, true)
  });

  // KLAUS'S BRINE-SMITHY (-98, 32.1, -27.2)
  addSwappableBuilding({
    kind: 'longhouse',
    height: 10.0,
    x: -98, y: 32.1, z: -28.4,
    rotY: 0,
    fallbackMesh: makeHarborHouse(mats, 11, 7.2, 8.5, false)
  });
  // Outdoor Covered Dual-Tank Quench Forge (matches Nano Banana 3 concept sketch!)
  const forgeGroup = new THREE.Group();
  forgeGroup.position.set(-91.5, 32.1, -21);
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.65), mats.steel);
  anvil.position.set(0, 0.45, 0);
  const waterTank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.1), mats.basalt);
  waterTank.position.set(-2.0, 0.48, -0.6);
  const waterFill = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.8), new THREE.MeshStandardMaterial({ color: 0x18272a, roughness: 0.12 }));
  waterFill.position.set(-2.0, 0.96, -0.6);
  const saltTank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.1), mats.basalt);
  saltTank.position.set(2.0, 0.48, -0.6);
  const saltFill = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.8), mats.moltenSalt);
  saltFill.position.set(2.0, 0.98, -0.6);
  saltFill.layers.enable(BLOOM_LAYER);
  const forgeLight = new THREE.PointLight(0xff7b33, 24, 18, 1.6);
  forgeLight.position.set(2.0, 2.2, -0.6);
  forgeGroup.add(anvil, waterTank, waterFill, saltTank, saltFill);
  forgeLight.position.add(forgeGroup.position);
  staticArchRoot.add(forgeLight);
  scene.add(forgeGroup);
  coreSwap({ items: [{ n: 's_brineforge', x: -91.5, y: 32.1, z: -21 }], old: [forgeGroup] });
  addBoxCollider(-91.5, -21.3, 3.1, 1.0, 0, 31, 36);

  // LOTTI'S CLIFFSIDE NICHE-KEEPER HUT (-72, 32.1, 41) (@bruceko PR #46)
  addSwappableBuilding({
    kind: 'cottage',
    height: 8.9,
    x: -72, y: 32.1, z: 41,
    rotY: 0,
    fallbackMesh: makeHarborHouse(mats, 7.2, 5.6, 6.4, false)
  });
  // Brass Status Tag Rack outside Lotti's Hut
  const tagRack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.18), mats.wood);
  tagRack.position.set(-75.2, 33.1, 37.2);
  tagRack.rotation.y = -0.35;
  const tagGroup = new THREE.Group();
  tagGroup.add(tagRack);
  scene.add(tagGroup);
  coreSwap({ items: [{ n: 'tag_rack', x: -75.2, y: 32.1, z: 37.2, ry: -0.35 }], old: [tagGroup] });
  addBoxCollider(-75.2, 37.2, 1.4, 0.35, -0.35, 31, 35);
  for (let i = 0; i < 3; i++) {
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), mats.bronze);
    tag.rotation.x = Math.PI / 2;
    tag.position.set(-75.8 + i * 0.65, 33.3, 37.35);
    tagGroup.add(tag);
  }

  // Supporting Brinehold Town Houses framing the harbor cliff street
  [
    { x: -116, z: -20, ry: 0, w: 9.5, h: 8.2, d: 8.2, kind: 'hall', height: 11.6 },
    { x: -118, z: 22, ry: Math.PI, w: 9.0, h: 7.4, d: 7.8, kind: 'longhouse', height: 9.8 },
    { x: -80, z: -24, ry: 0, w: 8.6, h: 7.2, d: 7.4, kind: 'townhouse', height: 11.4 }
  ].forEach((c) => {
    addSwappableBuilding({
      kind: c.kind, height: c.height, x: c.x, y: 32.1, z: c.z, rotY: c.ry,
      fallbackMesh: makeHarborHouse(mats, c.w, c.h, c.d, false)
    });
  });

  // --- C. MAIN FERRY CABLEWAY (X = -58 -> +58, Z = 0) ---
  // Towers, stages, cables and the cage come from scene_layout.json (world-scene.js); only the wind-status
  // flags are built here because their colour follows the weather.
  [
    // Foot on the rear cross beam of each headframe, clear of the rope wheels.
    { x: -59.6, foot: 42.1, y: 44.9 },
    { x: 59.6, foot: 38.3, y: 40.6 }
  ].forEach((st) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, st.y + 3.2 - st.foot, 8), mats.steel);
    pole.position.set(st.x, (st.y + 3.2 + st.foot) / 2, 0);
    staticArchRoot.add(pole);
    const flagMat = new THREE.MeshStandardMaterial({ color: 0x5c7f4a, roughness: 0.9, side: THREE.DoubleSide });
    const flagGeo = new THREE.PlaneGeometry(1.9, 1.0);
    flagGeo.translate(0.95, 0, 0);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(st.x, st.y + 2.6, 0);
    scene.add(flag);
    anim.cableFlags.push({ mesh: flag, mat: flagMat });
  });

  // --- D. EAST SALTLEDGE VILLAGE (+68, 28, 2) ---
  addSwappableBuilding({
    kind: 'hall',
    height: 11.6,
    x: 70, y: 28, z: 12,
    rotY: -Math.PI * 0.5,
    fallbackMesh: makeHarborHouse(mats, 12.5, 8.0, 9.2, true)
  });
  addSwappableBuilding({
    kind: 'cottage',
    height: 9.6,
    x: 72, y: 28, z: -14,
    rotY: -Math.PI * 0.5,
    fallbackMesh: makeHarborHouse(mats, 8.5, 6.2, 7.5, false)
  });
  // Salt-Evaporation Drying Pans upgraded with Blender PBR salt_evaporation_pan.glb (graceful procedural fallback!)
  const saltledgePanFallback = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const pan = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 5.2), mats.basalt);
    pan.position.set(86, 28.2, -10 + i * 7.4);
    const saltBed = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.2, 4.4), mats.saltCrystal);
    saltBed.position.set(86, 28.48, -10 + i * 7.4);
    saltledgePanFallback.add(pan, saltBed);
  }
  scene.add(saltledgePanFallback);
  addBoxCollider(86, -2.6, 3.8, 10.4, 0, 27, 31);
  if (isOuterDiscEnabled()) {
    coreSwap({
      items: [0, 1, 2].map((i) => ({ n: 'pan_low', x: 86, y: getFloor15WalkableHeight(86, -10 + i * 7.4) + 0.08, z: -10 + i * 7.4, ry: i % 2 ? Math.PI : 0, s: [0.76, 1, 0.80] })),
      old: [saltledgePanFallback]
    });
  } else {
    extractFloor15InstancedModel('salt_evaporation_pan.glb', {
      targetHeight: null,
      sinkY: 0.04,
      envMapIntensity: 1.02,
      roughnessScale: 1.0
    }).then((asset) => {
      if (!asset) return;
      const im = new THREE.InstancedMesh(asset.geometry, asset.material, 3);
      const pm = new THREE.Matrix4();
      const pq = new THREE.Quaternion();
      const ps = new THREE.Vector3(0.62, 0.68, 0.60);
      const pp = new THREE.Vector3();
      for (let i = 0; i < 3; i++) {
        const pz = -10 + i * 7.4;
        pp.set(86, getFloor15WalkableHeight(86, pz) - 0.04, pz);
        pq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 === 0 ? 0 : Math.PI);
        pm.compose(pp, pq, ps);
        im.setMatrixAt(i, pm);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = true;
      scene.add(im);
      coreSwap({
        items: [0, 1, 2].map((i) => ({ n: 'pan_low', x: 86, y: getFloor15WalkableHeight(86, -10 + i * 7.4) + 0.08, z: -10 + i * 7.4, ry: i % 2 ? Math.PI : 0, s: [0.76, 1, 0.80] })),
        old: [im]
      });
      saltledgePanFallback.visible = false;
      onAsyncUpdate?.();
    }).catch(() => {});
  }

  // --- E. ROPE POSTS ALONG THE OPEN RIMS (stairs, boardwalks and the trestle come from world-scene.js) ---
  {
    const rimPosts = [];
    for (let z = -30; z <= 27; z += 3.8) {
      if (Math.abs(z) < 4.5) continue;
      const x = gorgeEastX(z) + 1.7;
      const y = getFloor15Height(x, z);
      if (y > 25 && !isOnWalkableRamp(x, z, 2.0)) rimPosts.push({ x, y: y + 0.52, z });
    }
    const items = rimPosts.map((p) => ({ n: 'rope_post', x: p.x, y: p.y - 0.52, z: p.z }));
    rimPosts.forEach((a, i) => {
      const b = rimPosts[i + 1];
      if (b && b.z - a.z < 4 && Math.abs(b.y - a.y) < 0.9) items.push(ropeBetween(a.x, a.y - 0.52, a.z, b.x, b.y - 0.52, b.z));
    });
    coreSwap({ items, old: [addInstanced(new THREE.CylinderGeometry(0.10, 0.13, 1.25, 6), mats.wood, rimPosts, false, true)] });
  }

  // --- F. RIVET-PILLAR HOLLOW (6 Colossal 8m-Scale Acoustic Steel Pillars — Batched InstancedMesh!) ---
  // The centre pair are the primary twin acoustic gauge pillars (68Hz -> 132Hz)
  const pillarCoords = PILLARS;
  const pillarBases = [];
  const pillarShafts = [];
  const pillarFlanges = [];
  const pillarRings = [];
  const pillarFins = [];
  const pillarGlowRings = [];

  pillarCoords.forEach(([px, pz, isPrimary]) => {
    addCircleCollider(px, pz, 3.35, -2, 36);
    pillarBases.push({ x: px, y: 1.2, z: pz });
    pillarShafts.push({ x: px, y: 17, z: pz });
    // Vertical steel structural stiffening ribs along 4 cardinal faces
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      pillarFins.push({
        x: px + Math.sin(ang) * 2.55,
        y: 16.5,
        z: pz + Math.cos(ang) * 2.55,
        ry: ang
      });
    }
    // Riveted bronze & steel structural gauge bands
    [3.0, 7.5, 12.5, 17.5, 22.5, 28.0].forEach((ry) => {
      pillarRings.push({ x: px, y: ry, z: pz, rx: Math.PI / 2 });
      pillarFlanges.push({ x: px, y: ry + 0.52, z: pz, rx: Math.PI / 2 });
    });
    // Frequency-reactive (68Hz -> 132Hz) pulsing acoustic resonance rings (Selective Bloom!)
    const glowElevs = isPrimary ? [2.3, 6.8, 11.8, 16.8, 21.8, 26.8] : [3.8, 11.8, 18.2];
    glowElevs.forEach((gy) => {
      pillarGlowRings.push({ x: px, y: gy, z: pz, rx: Math.PI / 2 });
    });
  });

  const proceduralPillarMeshes = [
    addInstanced(new THREE.CylinderGeometry(3.15, 3.65, 2.4, 14), mats.basalt, pillarBases, true, true),
    addInstanced(new THREE.CylinderGeometry(2.48, 2.74, 34, 16), mats.steel, pillarShafts, true, true),
    addInstanced(new THREE.BoxGeometry(0.32, 31.5, 0.56), mats.darkMetal, pillarFins, false, false),
    addInstanced(new THREE.TorusGeometry(2.70, 0.24, 8, 20), mats.bronze, pillarRings, false, false),
    addInstanced(new THREE.TorusGeometry(2.74, 0.12, 6, 20), mats.darkMetal, pillarFlanges, false, false)
  ].filter(Boolean);
  const pillarGlowIm = addInstanced(new THREE.TorusGeometry(3.25, 0.11, 8, 24), mats.resonanceGlow, pillarGlowRings, false, false);
  if (pillarGlowIm) pillarGlowIm.layers.enable(BLOOM_LAYER);

  // Instanced Floor 015 Rivet-Pillar Hollow Steel Truss Pillars (./models/steel_pillar_8m.glb — 1 Draw Call!)
  if (isOuterDiscEnabled()) {
    coreSwap({
      items: pillarCoords.map(([px, pz], i) => ({ n: 's_rivetpillar', x: px, y: 0, z: pz, ry: i * 1.9 })),
      old: proceduralPillarMeshes
    });
  } else {
    extractFloor15InstancedModel('steel_pillar_8m.glb', {
      targetHeight: 28.0,
      sinkY: 0.40,
      envMapIntensity: 1.12,
      roughnessScale: 1.06,
      decorateMaterial: (m) => injectWorldWeathering(
        m, mats.noiseField, mats.duskUniform, mats.waterLevelUniform,
        { grainStrength: 0.16, saltStrength: 0.36, duskPools: false, harmonyStrength: 0.10, microNormalStrength: 0.14, key: 'f15-steel-pillar' }
      )
    }).then((asset) => {
      if (!asset) return;
      const pillarIm = new THREE.InstancedMesh(asset.geometry, asset.material, pillarCoords.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3(1, 1, 1);
      const p = new THREE.Vector3();
      pillarCoords.forEach(([px, pz], idx) => {
        p.set(px, Math.min(0, getFloor15Height(px, pz)), pz);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), idx * (Math.PI / 2));
        m.compose(p, q, s);
        pillarIm.setMatrixAt(idx, m);
      });
      pillarIm.instanceMatrix.needsUpdate = true;
      pillarIm.castShadow = true;
      pillarIm.receiveShadow = true;
      scene.add(pillarIm);
      proceduralPillarMeshes.forEach((pm) => { pm.visible = false; });
      coreSwap({
        items: pillarCoords.map(([px, pz], i) => ({ n: 's_rivetpillar', x: px, y: 0, z: pz, ry: i * 1.9 })),
        old: [pillarIm, ...proceduralPillarMeshes]
      });
      onAsyncUpdate?.();
    }).catch(() => {});
  }

  // 3 Bronze Resonance Pipe Sockets (for Heinz's quest 《聽鐘的測潮人》)
  [
    { x: -12, z: 6 },
    { x: -6, z: 48 },
    { x: -10, z: -134 }
  ].forEach((loc, idx) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 12), mats.bronze);
    pipe.position.set(loc.x, getFloor15Height(loc.x, loc.z) + 1.8, loc.z);
    pipe.visible = false; // Appears once player plants pipe!
    scene.add(pipe);
    anim.resonancePipes.push(pipe);
  });

  // --- G. HIDDEN SUBMERGED QUENCH-VAULT (-46, 0, +56) ---
  const vaultGroup = new THREE.Group();
  vaultGroup.position.set(-46, 0.2, 56);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(5.6, 1.5, 8, 16, Math.PI), mats.basalt);
  arch.rotation.y = Math.PI / 2;
  arch.position.set(5.5, 0, 0);
  vaultGroup.add(arch);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 12), mats.basalt);
  ceiling.position.set(-1, 6.2, 0);
  vaultGroup.add(ceiling);
  // Ancient Unrusted Cast-Iron Salt-Bath Forge + Cracked Forgemaster Stele
  const oldForge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 1.8), mats.steel);
  oldForge.position.set(-2, 0.65, 0);
  const oldSalt = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.3), mats.moltenSalt);
  oldSalt.position.set(-2, 1.32, 0);
  oldSalt.layers.enable(BLOOM_LAYER);
  const stele = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 2.2), mats.basalt);
  stele.position.set(-5.2, 1.6, 0);
  const vLight = new THREE.PointLight(0xff7a29, 26, 18, 1.5);
  vLight.position.set(-2, 3.2, 0);
  vaultGroup.add(oldForge, oldSalt, stele);
  vLight.position.add(vaultGroup.position);
  staticArchRoot.add(vLight);
  scene.add(vaultGroup);
  coreSwap({ items: [{ n: 's_quenchvault', x: -46, y: 0.2, z: 56 }], old: [vaultGroup] });
  for (const s of [-1, 1]) addBoxCollider(-41, 56 + s * 5.2, 0.9, 2.0, 0, -3, 9);
  addCircleCollider(-48, 56, 1.45, -1, 4);
  addBoxCollider(-51.2, 56, 0.48, 1.25, 0, -1, 5);

  // --- H. 4 ELEVATED +20m SHELTER NICHES (positions shared through world-gorge.js) ---
  const niches = NICHES;
  const ladderRails = [];
  const ladderRungs = [];
  const nicheLedges = [];
  const nicheLamps = [];
  const nichePiers = [];
  const nicheBackWalls = [];
  niches.forEach(n => {
    nicheLamps.push({ x: n.x + n.dir * 2.8, y: 24.15, z: n.z });
    if (n.pier) {
      // Free-standing refuge: solid basalt pier down to the fjord floor
      nichePiers.push({ x: n.x - n.dir * 0.35, y: 9.0, z: n.z });
      nicheLedges.push({ x: n.x, y: NICHE_FLOOR_Y - 0.6, z: n.z });
      nicheBackWalls.push({ x: n.x - n.dir * 3.15, y: 22.4, z: n.z });
    }
    // Floors, posts, rails and roofs are timber work built with the plank ramps in world-scene.js.
    // Iron Rescue Ladder running 20m straight down to canyon floor!
    ladderRails.push(
      { x: n.x + n.dir * 3.7, y: 10.2, z: n.z - 0.55 },
      { x: n.x + n.dir * 3.7, y: 10.2, z: n.z + 0.55 }
    );
    for (let ry = 0; ry < 20; ry += 1.0) {
      ladderRungs.push({ x: n.x + n.dir * 3.7, y: 20.0 - ry, z: n.z, rx: Math.PI / 2 });
    }
    // South Niche Supply Crate (Lotti's quest clue!)
    if (n.id === 'south') {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.1), mats.wood);
      crate.position.set(n.x - 0.5, 21.1, n.z + 1.5);
      scene.add(crate);
      coreSwap({ items: [{ n: 'crate_big', x: n.x - 0.5, y: NICHE_FLOOR_Y, z: n.z + 1.5, ry: 0.2 }], old: [crate] });
    }
  });
  const nicheOld = [
    addInstanced(new THREE.BoxGeometry(7.2, 1.2, 8.6), mats.basalt, nicheLedges, false, true),
    addInstanced(new THREE.BoxGeometry(7.6, 22.0, 9.0), mats.basalt, nichePiers, false, true),
    addInstanced(new THREE.BoxGeometry(0.85, 4.4, 8.2), mats.basalt, nicheBackWalls, false, true)
  ];
  const nicheLampIm = addInstanced(new THREE.SphereGeometry(0.15, 8, 8), mats.lanternGlow, nicheLamps, false, false);
  if (nicheLampIm) nicheLampIm.layers.enable(BLOOM_LAYER);
  nicheOld.push(
    nicheLampIm,
    addInstanced(new THREE.CylinderGeometry(0.08, 0.08, 20.4, 6), mats.steel, ladderRails, false, false),
    addInstanced(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6), mats.bronze, ladderRungs, false, false)
  );
  coreSwap({
    items: niches.map((n) => ({ n: n.pier ? 's_refuge_pier' : 's_refuge_cliff', x: n.x, y: NICHE_FLOOR_Y, z: n.z, ry: n.dir * Math.PI / 2 })),
    old: nicheOld.filter(Boolean)
  });

  // --- I. NORTH ANCHORPOST VANGUARD BASE (+48.5, 22, -121 — cleanly clear of Ramp C stairway!) ---
  const ap = new THREE.Group();
  ap.position.set(48.5, 22.0, -121.0);
  const apDeck = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 12.2, 1.0, 20), mats.cobble);
  apDeck.position.y = -0.3;
  ap.add(apDeck);
  town.place('brazier', { x: 48.5, y: 22.2, z: -120.5, s: 1.2 });
  flames.add(48.5, 23.72, -120.5, 1.25);
  const fireLight = new THREE.PointLight(0xff8c32, 32, 26, 1.5);
  fireLight.position.set(0, 3.0, 0.5);
  ap.add(fireLight);
  staticArchRoot.add(ap);
  // Vanguard pavilion tents (town kit), one per guild
  town.place('tent', { x: 44.5, z: -126.2, ry: 0.45, tint: 0xd3a79a });
  town.place('tent', { x: 53.0, z: -124.2, ry: -0.65, tint: 0xa9b6c0 });

  // --- J. SUNKEN SLUICE LABYRINTH & BOSS CHAMBER GATE (0, 0.5, -168) ---
  const lab = new THREE.Group();
  lab.position.set(0, 0, -164);
  const labFallbackWalls = new THREE.Group();
  lab.add(labFallbackWalls);
  // Massive flanking riveted basalt-and-steel dam walls with metal ring bands, gears & 68-132Hz resonance strips
  [-18, 18].forEach((lx, sideIdx) => {
    const towerW = new THREE.Mesh(new THREE.BoxGeometry(11, 32, 26), mats.basalt);
    towerW.position.set(lx, 16, 0);
    towerW.castShadow = true;
    towerW.receiveShadow = true;
    labFallbackWalls.add(towerW);
    // Stacked riveted steel & bronze collar bands along the dam wall
    [5.5, 12.0, 18.0, 24.5, 30.0].forEach((by, bIdx) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(11.6, bIdx === 2 ? 2.2 : 1.0, 26.6), bIdx % 2 === 0 ? mats.steel : mats.bronze);
      band.position.set(lx, by, 0);
      labFallbackWalls.add(band);
    });
    // Vertical Frequency-Synced Tidal Gauge Resonance Strips on the south entrance face (Selective Bloom!)
    const gaugeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 22.0, 0.36), mats.resonanceGlow);
    gaugeStrip.position.set(lx + (sideIdx === 0 ? 3.2 : -3.2), 14.0, 13.22);
    gaugeStrip.layers.enable(BLOOM_LAYER);
    labFallbackWalls.add(gaugeStrip);
    const gaugeHousing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 22.6, 0.24), mats.darkMetal);
    gaugeHousing.position.set(lx + (sideIdx === 0 ? 3.2 : -3.2), 14.0, 13.08);
    labFallbackWalls.add(gaugeHousing);

    // Giant Revolving Bronze-and-Steel Sluice Counterweight Gear on south facade
    const gear = new THREE.Group();
    gear.position.set(lx, 21.5, 13.55);
    const procGearBody = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.42, 8, 24), mats.bronze);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 6, 16), mats.steel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.9, 12), mats.bronze);
    hub.rotation.x = Math.PI / 2;
    const hubGlow = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.10, 6, 16), mats.resonanceGlow);
    hubGlow.position.z = 0.25;
    hubGlow.layers.enable(BLOOM_LAYER);
    procGearBody.add(rim, innerRing, hub);
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.2, 0.28), mats.steel);
      spoke.rotation.z = ang;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.52), mats.bronze);
      tooth.position.set(Math.cos(ang) * 4.28, Math.sin(ang) * 4.28, 0);
      tooth.rotation.z = ang;
      procGearBody.add(spoke, tooth);
    }
    gear.add(procGearBody, hubGlow);
    gear.userData.dir = sideIdx === 0 ? 1 : -1;
    labFallbackWalls.add(gear);
    anim.sluiceGears.push(gear);
    addBoxCollider(lx, -164, 5.65, 13.2, 0, -1, 36);
    anim.colliders[anim.colliders.length - 1].sluiceFallback = true;
  });
  // Sluice Gate Overhead Lintel + Acoustic Resonance Bar + Rivet Trim
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(36, 6.5, 8.5), mats.steel);
  lintel.position.set(0, 16.5, 14);
  const lintelTrim = new THREE.Mesh(new THREE.BoxGeometry(36.4, 0.75, 8.9), mats.bronze);
  lintelTrim.position.set(0, 19.6, 14);
  const lintelGlow = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.34, 0.34), mats.resonanceGlow);
  lintelGlow.position.set(0, 14.2, 18.38);
  lintelGlow.layers.enable(BLOOM_LAYER);
  labFallbackWalls.add(lintel, lintelTrim, lintelGlow);

  const gateFoot = new THREE.Group();
  scene.add(gateFoot);
  // Stream Floor 015 Monumental Sunken Sluice Gate (./models/sluice_gate.glb + graceful procedural fallback)
  if (isOuterDiscEnabled()) {
    const sgZ = -154.0;
    coreSwap({
      items: [{ n: 's_tidegate', x: 0, y: 0, z: sgZ }],
      old: [labFallbackWalls, gateFoot],
      done: () => {
        for (let i = anim.colliders.length - 1; i >= 0; i--) if (anim.colliders[i].sluiceFallback) anim.colliders.splice(i, 1);
        for (const sx of [-1, 1]) {
          addBoxCollider(sx * 9.5, sgZ, 3.35, 6.85, 0, -3, 26);
          addBoxCollider(sx * 5.1, sgZ + 0.5, 1.75, 0.75, 0, -1, 26);
          addBoxCollider(sx * 2.65, sgZ - 0.7, 0.85, 1.95, 0, -1, 26);
        }
      }
    });
  } else {
    loadFloor15Model('sluice_gate.glb', {
      targetHeight: 23.5,
      sinkY: 0.22,
      envMapIntensity: 1.06,
      roughnessScale: 1.08,
      castShadow: true,
      receiveShadow: true
    }).then((res) => {
      if (!res) return;
      res.group.name = 'f15_sluice_gate';
      res.group.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) m.color?.setRGB(0.56, 0.66, 0.74); }); // wet, tarred timber
      const sgZ = -154.0;
      const sgY = getFloor15Height(0, sgZ);
      res.group.position.set(0, sgY, sgZ);
      res.group.rotation.y = 0;
      scene.add(res.group);
      anim.sluiceGate = res.group;
      // The blocks above fit the fallback towers; the streamed gate has narrower piers, two leaves and an open arch.
      for (let i = anim.colliders.length - 1; i >= 0; i--) if (anim.colliders[i].sluiceFallback) anim.colliders.splice(i, 1);
      for (const sx of [-1, 1]) {
        addBoxCollider(sx * 9.5, sgZ, 3.35, 6.85, 0, -3, 26);
        addBoxCollider(sx * 5.1, sgZ + 0.5, 1.75, 0.75, 0, -1, 26);
        addBoxCollider(sx * 2.65, sgZ - 0.7, 0.85, 1.95, 0, -1, 26);
      }
      anim.qaAuditRoots = anim.qaAuditRoots || [];
      anim.qaAuditRoots.push(res.group);
      labFallbackWalls.visible = false;
      coreSwap({
        items: [{ n: 's_tidegate', x: 0, y: 0, z: sgZ }],
        old: [res.group, gateFoot],
        done: () => { anim.sluiceGate = null; anim.qaAuditRoots = anim.qaAuditRoots.filter((o) => o !== res.group); }
      });
      onAsyncUpdate?.();
    }).catch(() => {});
  }
  // 3 Interactive Bronze Counterweight Winches in mid-courtyard
  [-8.5, 0, 8.5].forEach((wx, idx) => {
    const wg = new THREE.Group();
    wg.position.set(wx, getFloor15Height(wx, -162), 2.0);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 10), mats.basalt);
    ped.position.y = 0.7;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.14, 8, 12), mats.bronze);
    wheel.position.y = 1.65;
    wheel.rotation.x = Math.PI / 2;
    wg.add(ped, wheel);
    lab.add(wg);
    coreSwap({
      items: [
        { n: 'winch_stand', x: wx, y: wg.position.y, z: -162 },
        { n: 'winch_wheel', live: (out) => { out.makeRotationY(-wheel.rotation.z).setPosition(wx, wg.position.y + 1.66, -162); return true; } }
      ],
      old: [ped],
      done: () => { wheel.visible = false; }
    });
    anim.winchHandles.push(wheel);
    addCircleCollider(wx, -162, 1.1, 2.5, 8);
  });
  // Top Boss Chamber Portal Gate (Leads straight to ./boss.html!)
  const bossArch = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.72, 10, 24, Math.PI), mats.bronze);
  bossArch.position.set(0, 8.3, -16.5);
  const bossStandIn = new THREE.Group(); // hidden once the carved gate has streamed in (world-expansion.js)
  bossStandIn.name = 'f015_boss_arch_standin';
  // A veil of embers and smoke fills the arch; the rim burns, the middle is almost black.
  anim.bossVeil = { value: 0 };
  const bossDoor = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 8.8), new THREE.ShaderMaterial({
    uniforms: { uTime: anim.bossVeil, uNoise: { value: mats.noiseField } },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0, m2 = p * 4.4; float r = length( p ), a = atan( p.y, p.x );
        // the veil hangs inside the gate's opening, never past its jambs
        if ( abs( m2.x ) > 3.0 || m2.y > 0.3 + 1.4 * sqrt( max( 0.0, 1.0 - m2.x * m2.x / 9.0 ) ) ) discard;
        float n = texture2D( uNoise, vec2( a * 0.32 + r * 0.55 - uTime * 0.016, r * 0.42 - uTime * 0.045 ) ).r;
        float m = texture2D( uNoise, p * 0.31 + vec2( uTime * 0.012, -uTime * 0.03 ) ).g;
        float rim = smoothstep( 0.34, 1.0, r + ( n - 0.5 ) * 0.55 );
        float vein = pow( smoothstep( 0.52, 0.78, n * 0.65 + m * 0.45 ), 2.0 );
        float low = 1.0 - smoothstep( -0.95, 0.10, p.y );
        vec3 c = vec3( 0.006, 0.004, 0.005 ) + vec3( 0.20, 0.022, 0.006 ) * ( rim * 0.45 + low * 0.55 ) * ( 0.2 + n ) + vec3( 1.0, 0.26, 0.05 ) * vein * ( 0.12 + 0.95 * low );
        gl_FragColor = vec4( c, clamp( 0.40 + 0.38 * smoothstep( 0.35, 0.70, n ) + 0.30 * low + vein * 0.4, 0.0, 0.96 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  bossDoor.position.set(0, 11.4, -16.6);
  const bossRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.16, 8, 32), new THREE.MeshBasicMaterial({ color: 0xb8582a }));
  bossRing.position.set(0, 11.6, -16.4);
  bossRing.layers.enable(BLOOM_LAYER);
  const bossLight = new THREE.PointLight(0xff425c, 42, 32, 1.4);
  bossLight.position.set(0, 12.5, -14);
  bossStandIn.add(bossArch, bossRing);
  lab.add(bossStandIn, bossDoor, bossLight);
  anim.bossPortalRing = bossRing;
  anim.bossLabyrinth = lab;
  scene.add(lab);

  // Foundations under the streamed sluice gate: its piers end 1.3 m up, above the scoured channel bed
  gateFoot.add(
    addInstanced(new THREE.BoxGeometry(6.6, 3.2, 13.6), mats.basalt, [-9.5, 9.5].map((x) => ({ x, y: 0.0, z: -154 })), false, true),
    addInstanced(new THREE.BoxGeometry(7.2, 2.6, 14.2), mats.basalt, [-9.5, 9.5].map((x) => ({ x, y: -1.1, z: -154 })), false, true)
  );
  // Harbour benches (town kit)
  town.place('bench', { x: -101, y: 32.1, z: -9.2, ry: 0, s: 1.25 });
  town.place('bench', { x: -101, y: 32.1, z: 9.2, ry: Math.PI, s: 1.25 });

  flushStaticArchitecture();

  // --- K. FLOOR 015 DEDICATED MESHOPT PBR .GLB MODELS (./models/*, InstancedMesh batched for <120 Draw Calls!) ---
  if (!anim.qaAuditRoots) anim.qaAuditRoots = [];

  // 1. Town buildings are placed above through the town kit (world-town.js).

  // 2. The gorge cliffs are continuous meshes (models/scene/gorge_*.glb), placed by world-scene.js.

  // (Floor 015 Boss Crassus belongs strictly inside the Sunken Sluice Boss Arena ./boss.html;
  //  the exterior Sunken Sluice approach is guarded by the two Lv.30 Elite Sluice Armored Guards.)

  // 3a. Blender-Sculpted Wax-Sealed Fjord Salt Cargo Clusters (./models/harbor_salt_crates.glb — 1 InstancedMesh Draw Call!)
  const harborCrateCoords = [
    // Brinehold Harbor Plaza & Belltower Wharf (+32m — verified clear of all buildings, stalls & benches!)
    { x: -104.5, z: -12.5, ry: 0.4,  sc: 1.08 },
    { x: -104.5, z:  12.5, ry: 2.1,  sc: 1.00 },
    { x:  -88.5, z:  22.5, ry: 1.2,  sc: 1.05 },
    { x:  -72.5, z:  11.5, ry: -0.7, sc: 0.96 },
    // Klaus's Brine-Smithy Forecourt (clear of lisbeth_smithshop & blacksmith_stall)
    { x: -104.5, z: -23.0, ry: 0.85, sc: 1.12 },
    { x:  -85.5, z: -19.0, ry: 2.6,  sc: 0.95 },
    // Main Cableway West Loading Pier
    { x:  -62.5, z: -10.5, ry: 0.15, sc: 1.10 },
    { x:  -62.5, z:  10.5, ry: 3.05, sc: 1.04 },
    // East Saltledge Cloud-Sail Caravan Depot (+28m — clear of Guild Hall & shelters!)
    { x:   61.5, z:  12.0, ry: -1.1, sc: 1.12 },
    { x:   61.5, z:  20.5, ry: 0.65, sc: 1.06 },
    { x:   67.5, z: -11.0, ry: 2.4,  sc: 1.04 },
    { x:   72.5, z:  -6.5, ry: -0.4, sc: 1.02 },
    // North Anchorpost Vanguard Base (+22m — on shifted (48.5,-121) deck, clear of tents & quest board!)
    { x:   54.5, z: -116.5, ry: 1.8, sc: 1.04 },
    { x:   41.5, z: -120.0, ry: -0.9, sc: 1.00 }
  ];
  harborCrateCoords.forEach((c) => {
    const cy = getFloor15WalkableHeight(c.x, c.z);
    addCircleCollider(c.x, c.z, 0.92 * c.sc, cy - 1, cy + 3.0);
  });
  if (isOuterDiscEnabled()) {
    getLayoutPlacements('harbor_salt_crates').then((placed) => {
      const crateCoords = harborCrateCoords.concat(placed.map((p) => (
        { x: p.position[0], z: p.position[2], y: p.position[1], ry: p.rotationY, sc: p.scale[0] }
      )));
      coreSwap({
        items: crateCoords.map((c, i) => ({
          n: CARGO[i % 3],
          x: c.x,
          y: c.y ?? getFloor15WalkableHeight(c.x, c.z),
          z: c.z,
          ry: c.ry,
          s: Math.min(1.25, (c.sc ?? 1) * 0.94)
        }))
      });
    }).catch(() => {});
  } else {
    extractFloor15InstancedModel('harbor_salt_crates.glb', {
      targetHeight: 1.15,
      sinkY: 0.03,
      envMapIntensity: 0.92,
      roughnessScale: 1.05
    }).then(async (asset) => {
      if (!asset) return;
      const placed = await getLayoutPlacements('harbor_salt_crates');
      const crateCoords = harborCrateCoords.concat(placed.map((p) => (
        { x: p.position[0], z: p.position[2], y: p.position[1], ry: p.rotationY, sc: p.scale[0] }
      )));
      const crateIm = new THREE.InstancedMesh(asset.geometry, asset.material, crateCoords.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      const pos = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      crateCoords.forEach((c, idx) => {
        const cy = c.y ?? getFloor15WalkableHeight(c.x, c.z);
        pos.set(c.x, cy, c.z);
        q.setFromAxisAngle(up, c.ry);
        sc.setScalar(c.sc);
        m.compose(pos, q, sc);
        crateIm.setMatrixAt(idx, m);
      });
      crateIm.instanceMatrix.needsUpdate = true;
      crateIm.castShadow = false; // lets the instance culler skip crates outside the view
      crateIm.receiveShadow = true;
      scene.add(crateIm);
      coreSwapInstances(crateIm, (i, sc) => ({ n: CARGO[i % 3], s: Math.min(1.25, sc * 0.94) }));
      onAsyncUpdate?.();
    }).catch(() => {});
  }

  // 3b. Blender-Sculpted Nordic Maritime Storm-Lantern Posts (./models/harbor_lantern_post.glb — 1 InstancedMesh Draw Call!)
  const harborLampCoords = [
    // Brinehold Cliffside Promenade & Town Main Street (unified single streetlamp style, clear of all stalls & houses!)
    { x: -112.0, z: -13.5, ry:  0.0 },
    { x: -112.0, z:  13.5, ry:  0.0 },
    { x:  -95.0, z:  -9.5, ry:  1.57 },
    { x:  -95.0, z:   9.5, ry: -1.57 },
    { x:  -80.0, z: -11.5, ry:  1.57 },
    { x:  -80.0, z:   9.5, ry: -1.57 },
    { x:  -65.5, z: -12.5, ry:  0.0 },
    { x:  -65.5, z:  12.5, ry:  0.0 },
    { x:  -64.0, z:  28.0, ry:  0.0 },
    { x:  -85.0, z: -16.5, ry: -1.57 },
    { x:  -88.0, z:  34.0, ry:  0.0 },
    { x: -104.0, z:  34.0, ry:  0.0 },
    // East Saltledge Village Promenade (clear of Guild Hall, House N & Cableway pier!)
    { x:   59.5, z: -11.5, ry:  3.14 },
    { x:   59.5, z:  10.0, ry:  3.14 },
    { x:   70.0, z:  -7.5, ry:  1.57 },
    { x:   68.5, z:   5.0, ry: -1.57 },
    // North Anchorpost Vanguard Base (on shifted (48.5,-121) deck, clear of tents & Ramp C!)
    { x:   56.0, z: -119.5, ry: 3.14 },
    { x:   44.0, z: -113.5, ry: 0.45 }
  ];
  harborLampCoords.forEach((c) => {
    const ly = getFloor15WalkableHeight(c.x, c.z);
    addCircleCollider(c.x, c.z, 0.42, ly - 1, ly + 5.0);
  });
  if (isOuterDiscEnabled()) {
    getLayoutPlacements('harbor_lantern_post').then((placed) => {
      const lampCoords = harborLampCoords.concat(placed.map((p) => (
        { x: p.position[0], z: p.position[2], y: p.position[1], ry: p.rotationY }
      )));
      coreSwap({
        items: lampCoords.map((c) => ({
          n: 'quay_lamp',
          x: c.x,
          y: c.y ?? getFloor15WalkableHeight(c.x, c.z),
          z: c.z,
          ry: c.ry
        }))
      });
    }).catch(() => {});
  } else {
    extractFloor15InstancedModel('harbor_lantern_post.glb', {
      targetHeight: 3.95,
      sinkY: 0.06,
      envMapIntensity: 1.05,
      roughnessScale: 1.0
    }).then(async (asset) => {
      if (!asset) return;
      const placed = await getLayoutPlacements('harbor_lantern_post');
      if (asset.material && asset.material.emissiveIntensity !== undefined) {
        asset.material.emissiveIntensity = 1.9;
      }
      asset.material?.color?.setRGB(0.74, 0.66, 0.58); // the sculpt is blue-grey; the town wants sooty iron
      const lampCoords = harborLampCoords.concat(placed.map((p) => (
        { x: p.position[0], z: p.position[2], y: p.position[1], ry: p.rotationY }
      )));
      const lampIm = new THREE.InstancedMesh(asset.geometry, asset.material, lampCoords.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3(1, 1, 1);
      const pos = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      lampCoords.forEach((c, idx) => {
        const ly = c.y ?? getFloor15WalkableHeight(c.x, c.z);
        pos.set(c.x, ly, c.z);
        q.setFromAxisAngle(up, c.ry);
        m.compose(pos, q, sc);
        lampIm.setMatrixAt(idx, m);
      });
      lampIm.instanceMatrix.needsUpdate = true;
      lampIm.castShadow = false;
      lampIm.receiveShadow = true;
      scene.add(lampIm);
      coreSwapInstances(lampIm, () => ({ n: 'quay_lamp' }));
      onAsyncUpdate?.();
    }).catch(() => {});
  }

  // 4. Floor 15 Signature Heavy Blade: Tide Cleaver (./models/tide_cleaver.glb) displayed at Klaus's Brine-Smithy!
  loadFloor15Model('tide_cleaver.glb', {
    targetHeight: 1.45,
    sinkY: 0.0,
    envMapIntensity: 1.55,
    castShadow: true,
    receiveShadow: true
  }).then((res) => {
    if (!res) return;
    res.group.name = 'f15_tide_cleaver_display';
    // Rest blade flat across the blacksmith anvil top (y = 32.1 + 0.90 = 33.00m) instead of hovering mid-air!
    res.group.position.set(-91.5, 33.02, -21.0);
    res.group.rotation.set(Math.PI * 0.5, 0.42, 0.0);
    scene.add(res.group);
    onAsyncUpdate?.();
  }).catch(() => {});

  // 5. Forged-iron braziers (town kit) with animated fires
  const brazierCoords = [
    { x: -114, y: 32.1, z: -7.2 },
    { x: -114, y: 32.1, z: 7.2 },
    { x: -63,  y: 32.1, z: -8.2 },
    { x: -63,  y: 32.1, z: 8.2 },
    { x: -39.5, y: 0.25, z: 51.2 },
    { x: -39.5, y: 0.25, z: 60.8 },
    { x: -4.8, y: getFloor15Height(-4.8, -147.4), z: -147.4 },
    { x:  4.8, y: getFloor15Height(4.8, -147.4),  z: -147.4 }
  ];
  brazierCoords.forEach((sp, i) => {
    town.place('brazier', { x: sp.x, y: sp.y, z: sp.z, ry: i * 0.7, s: 1.12 });
    flames.add(sp.x, sp.y + 1.42, sp.z, 1.0);
    haloCoords.push([sp.x, sp.y + 2.05, sp.z, sp.z < -140 ? 4.2 : 2.4]);
  });

  // Twin warm amber fire point lights flanking the Sunken Sluice Gate bridge (IMG_0154 cool-stone vs warm-fire contrast!)
  [-4.8, 4.8].forEach((bx) => {
    const sluiceFire = new THREE.PointLight(0xff8424, 85, 32, 1.35);
    sluiceFire.position.set(bx, getFloor15Height(bx, -146.0) + 3.4, -146.0);
    scene.add(sluiceFire);
  });

  // --- L. FLOOR-041-STYLE SWEPT-PROFILE SCENERY KIT (1 MERGED DRAW CALL!) ---
  // Baked vertex-colored masonry, iron trusses, cliff promenade railings, catwalk struts & causeway pilings
  // with [0.64, 0.84, 1.06, 0.97] edge contrast & world-space noise weathering.
  (() => {
    const V = THREE.Vector3;
    const pos = [];
    const cols = [];
    const idx = [];
    const rgb = new THREE.Color();

    function vtx(v, tint, shade) {
      pos.push(v.x, v.y, v.z);
      rgb.setHex(tint);
      cols.push(rgb.r * shade, rgb.g * shade, rgb.b * shade);
    }
    function quad(a, b, c, d, tint, shade = 1) {
      const n = pos.length / 3;
      vtx(a, tint, shade);
      vtx(b, tint, shade);
      vtx(c, tint, shade);
      vtx(d, tint, shade);
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    function block(x, y, z, w, h, d, tint) {
      const pt = (sx, sy, sz) => new V(x + sx * w * 0.5, y + sy * h * 0.5, z + sz * d * 0.5);
      for (const s of [-1, 1]) {
        quad(pt(s, -1, -1), pt(s, -1, 1), pt(s, 1, 1), pt(s, 1, -1), tint, s > 0 ? 1.04 : 0.84);
        quad(pt(-1, s, -1), pt(1, s, -1), pt(1, s, 1), pt(-1, s, 1), tint, s > 0 ? 1.06 : 0.64);
        quad(pt(-1, -1, s), pt(1, -1, s), pt(1, 1, s), pt(-1, 1, s), tint, 0.95);
      }
    }
    function strip(pathFn, width, depth, tint, segments, refAxis = new V(1, 0, 0)) {
      let prev = null;
      const sideShades = [0.64, 0.84, 1.06, 0.97];
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const center = pathFn(t);
        const tangent = pathFn(Math.min(1, t + 0.002)).sub(pathFn(Math.max(0, t - 0.002))).normalize();
        const out = Math.abs(tangent.dot(refAxis)) > 0.92 ? new V(0, 0, 1) : refAxis.clone();
        const up = tangent.clone().cross(out).normalize();
        const realOut = up.clone().cross(tangent).normalize();
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
          center.clone().addScaledVector(realOut, u * depth * 0.5).addScaledVector(up, v * width * 0.5)
        );
        if (prev) {
          for (let j = 0; j < 4; j++) {
            quad(prev[j], prev[(j + 1) % 4], corners[(j + 1) % 4], corners[j], tint, sideShades[j]);
          }
        }
        prev = corners;
      }
    }
    const brass = 0x6f5d45;
    const timber = 0x4f4032;

    // 1. Brinehold Cliffside Quay Promenade (x = -55.4, z = -26..-6.5 & 6.5..42; leaves ramp & cableway clear!)
    const sweptItems = [];
    const quaySegments = [[-26, -6.8], [6.8, 41.5]];
    for (const [z0, z1] of quaySegments) {
      const len = z1 - z0;
      const zm = (z0 + z1) * 0.5;
      // Weathered timber posts with drooping rope along the rim path
      const posts = [];
      for (let z = z0 + 0.5; z <= z1 - 0.2; z += 3.6) {
        posts.push(z);
        block(-55.45, 32.68, z, 0.2, 1.36, 0.2, timber);
        block(-55.45, 33.40, z, 0.26, 0.10, 0.26, brass);
      }
      for (const z of posts) sweptItems.push({ n: 'rope_post', x: -55.45, y: 32.0, z });
      for (let i = 0; i < posts.length - 1; i++) {
        const za = posts[i], zb = posts[i + 1];
        sweptItems.push(ropeBetween(-55.45, 32.0, za, -55.45, 32.0, zb));
        strip(
          (t) => new V(-55.45, 33.20 - Math.sin(t * Math.PI) * 0.26, za + (zb - za) * t),
          0.05, 0.05, 0x8a7758, 6, new V(1, 0, 0)
        );
      }
    }

    // 4. White Crustflat Ancient Causeway Weathered Maritime Guide Pilings (with bronze tide-gauge collars!)
    for (let z = -128; z <= 110; z += 17) {
      if (Math.abs(z - HOLLOW.z) < 18 || Math.abs(z + 118) < 9) continue; // steel pillars, sea-gate arch
      let k = 0;
      while (k < CAUSEWAY.length - 2 && CAUSEWAY[k + 1][1] > z) k++;
      const [ax, az] = CAUSEWAY[k], [bx, bz] = CAUSEWAY[k + 1];
      const t = (z - az) / (bz - az || 1);
      const cx = ax + (bx - ax) * t;
      for (const side of [-1, 1]) {
        const px = cx + side * 3.5;
        const py = getFloor15Height(px, z);
        if (py > 4.5) continue;
        const h = 3.2 + ((Math.abs(z * 7 + side * 3) % 5) * 0.28);
        if (deckDistance(px, z) < 1.4) continue; // a jetty lies there
        sweptItems.push({ n: 'tide_pile', x: px, y: py, z, ry: z * 0.7, rx: 0.03 * Math.sin(z), rz: 0.03 * Math.cos(z * 1.7), s: [1, h / 3.5, 1] });
        block(px, py + h * 0.5 - 0.3, z, 0.34, h, 0.34, timber);
        block(px, py + h - 0.55, z, 0.42, 0.16, 0.42, brass);
        block(px, py + 1.5, z, 0.38, 0.10, 0.38, 0x8d8a80);
      }
    }

    const sweptGeo = new THREE.BufferGeometry();
    sweptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    sweptGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    sweptGeo.setIndex(idx);
    sweptGeo.computeVertexNormals();
    sweptGeo.computeBoundingSphere();

    const sweptMat = injectWorldWeathering(
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      mats.noiseField, mats.duskUniform, mats.waterLevelUniform,
      { grainStrength: 0.26, saltStrength: 0.40, duskPools: true, key: 'swept-scenery' }
    );
    const sweptMesh = new THREE.Mesh(sweptGeo, sweptMat);
    sweptMesh.castShadow = true;
    sweptMesh.receiveShadow = true;
    sweptMesh.matrixAutoUpdate = false;
    sweptMesh.updateMatrix();
    scene.add(sweptMesh);
    coreSwap({ items: sweptItems, old: [sweptMesh] });
  })();

  // --- M. OVERHEAD LINES WITH TATTERED SAILCLOTH (1 draw call) ---
  (() => {
    const fPos = [];
    const fCol = [];
    const fIdx = [];
    const tmpCol = new THREE.Color();
    const palette = [0x4e211c, 0x6e6452, 0x26323c, 0x6e6452, 0x4a4028];
    const spans = [
      [[-108, 38.6, -11], [-86, 38.8, -11]],
      [[-108, 38.6, 11], [-86, 38.8, 11]],
      [[-86, 38.6, -11], [-63, 38.4, -10]],
      [[-86, 38.6, 11], [-63, 38.4, 10]],
      [[-63, 38.4, -10], [-63, 38.4, 10]]
    ];
    let pCount = 0;
    for (const [a, b] of spans) {
      const count = 11;
      for (let i = 1; i < count; i++) {
        const t = (i + 0.35 * Math.sin(i * 5.1 + a[2])) / count;
        const dip = Math.sin(t * Math.PI) * 1.45;
        const x = a[0] + (b[0] - a[0]) * t;
        const y = a[1] + (b[1] - a[1]) * t - dip;
        const z = a[2] + (b[2] - a[2]) * t;
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const len = Math.hypot(dx, dz) || 1;
        const ux = (dx / len) * 0.21;
        const uz = (dz / len) * 0.21;
        const drop = 0.95 + 0.55 * Math.abs(Math.sin(i * 2.7 + b[0]));
        const base = fPos.length / 3;
        tmpCol.setHex(palette[(pCount++) % palette.length]);
        // A strip of old sailcloth with a torn, forked hem
        fPos.push(x - ux, y, z - uz, x + ux, y, z + uz, x - ux + 0.05, y - drop, z - uz + 0.06, x + ux + 0.05, y - drop * 0.86, z + uz + 0.06, x + 0.05, y - drop * 0.7, z + 0.05);
        for (let k = 0; k < 5; k++) { const f = k < 2 ? 1 : 0.74; fCol.push(tmpCol.r * f, tmpCol.g * f, tmpCol.b * f); }
        fIdx.push(base, base + 1, base + 4, base, base + 4, base + 2, base + 1, base + 3, base + 4);
      }
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
    fGeo.setAttribute('color', new THREE.Float32BufferAttribute(fCol, 3));
    fGeo.setIndex(fIdx);
    fGeo.computeVertexNormals();
    // Thin cloth: a third of the sunlight comes through to the far side
    const sail = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
    sail.customProgramCacheKey = () => 'f015-sail-1';
    sail.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          totalEmissiveRadiance += diffuseColor.rgb * directionalLights[ 0 ].color * 0.11 * abs( dot( normalize( vNormal ), directionalLights[ 0 ].direction ) );
        #endif`);
    };
    const fMesh = new THREE.Mesh(fGeo, sail);
    fMesh.matrixAutoUpdate = false;
    fMesh.updateMatrix();
    scene.add(fMesh);
    anim.reflectedDetails.push(fMesh);
    // The lines hang between masts; two of them share one where the quarters meet.
    const masts = [[-108, -11], [-108, 11], [-86, -11], [-86, 11], [-64.2, -10], [-64.2, 10]];
    const line = (a, b, ya, yb) => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { n: 'sail_line', x: a[0], y: ya, z: a[1], ry: Math.atan2(b[0] - a[0], b[1] - a[1]), rx: -Math.atan2(yb - ya, d), s: [1, 1, d / 22] };
    };
    masts.forEach(([x, z]) => addCircleCollider(x, z, 0.34, 31, 39));
    coreSwap({
      items: [
        ...masts.map(([x, z]) => ({ n: 'line_mast', x, y: 32.05, z })),
        ...[[0, 2], [1, 3], [2, 4], [3, 5], [4, 5]].map(([a, b]) => line(masts[a], masts[b], 38.55, 38.55))
      ],
      old: [fMesh]
    });
  })();

  // --- N. SINGLE-DRAW-CALL GPU BILLBOARD LANTERN HALOS (Floor 041 Halos Pattern!) ---
  [
    [-89.5, 33.4, -21.6, 3.2], // Klaus molten salt tank glow
    ...NICHES.map((n) => [n.x + n.dir * 2.4, 23.95, n.z, 1.3]),
    [48.5, 23.6, -120.5, 3.6], // Anchorpost vanguard brazier
    [-78, 45.75, 23.1, 2.4] // Bell tower alert lantern
  ].forEach((h) => haloCoords.push(h));

  const haloTex = (() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#ffeedfff');
    g.addColorStop(0.14, '#ffcb86b2');
    g.addColorStop(0.42, '#ff8e4834');
    g.addColorStop(1, '#ff643000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const haloMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: { halo: { value: haloTex }, dusk: mats.duskUniform },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 p = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
          float s = instanceMatrix[0][0];
          p.z += min(0.35, s * 0.12);
          p.xy += position.xy * s;
          gl_Position = projectionMatrix * p;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D halo;
        uniform float dusk;
        varying vec2 vUv;
        void main() {
          gl_FragColor = texture2D(halo, vUv) * vec4(1.0, 0.80, 0.60, 0.24 + dusk * 0.56);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }),
    haloCoords.length + 32
  );
  const _hMat = new THREE.Matrix4();
  haloCoords.forEach(([x, y, z, s], i) => {
    _hMat.makeScale(s, s, s).setPosition(x, y, z);
    haloMesh.setMatrixAt(i, _hMat);
  });
  haloMesh.count = haloCoords.length;
  haloMesh.instanceMatrix.needsUpdate = true;
  haloMesh.userData.noInstanceCull = true;
  anim.addHalo = (x, y, z, size) => {
    if (haloMesh.count >= haloMesh.instanceMatrix.count) return;
    _hMat.makeScale(size, size, size).setPosition(x, y, z);
    haloMesh.setMatrixAt(haloMesh.count++, _hMat);
    haloMesh.instanceMatrix.needsUpdate = true;
  };
  haloMesh.frustumCulled = false;
  haloMesh.renderOrder = 6;
  scene.add(haloMesh);
  anim.halos = haloMesh;
  anim.reflectedDetails.push(haloMesh);

  return anim;
}

/* ============================================================================
 * 3. ARTICULATED 3D NPC RIGS & FLOATING SAO NAMEPLATES
 * ============================================================================ */
export function makeFloatingLabel(text, subText = '', accentHex = '#34e0a1', { depthTest = false } = {}) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(10, 16, 26, 0.78)';
  ctx.beginPath();
  ctx.roundRect(24, 18, 464, 92, 14);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px "Noto Serif TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 58);

  if (subText) {
    ctx.fillStyle = accentHex;
    ctx.font = '600 20px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(subText, 256, 92);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest }));
  sp.scale.set(4.6, 1.15, 1);
  return sp;
}

export function buildNpcRig(def) {
  const root = new THREE.Group();
  const procBody = new THREE.Group();
  root.add(procBody);
  root.userData.procBody = procBody;
  const coatMat = new THREE.MeshStandardMaterial({ color: def.coatHex, roughness: 0.54, metalness: 0.16 });
  const underMat = new THREE.MeshStandardMaterial({ color: 0x222834, roughness: 0.62 });
  const trimMat = new THREE.MeshStandardMaterial({ color: def.trimHex, roughness: 0.30, metalness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xefd5c2, roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: def.hairHex, roughness: 0.62 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.52 });

  // Sculpted boots & trousers
  [-0.12, 0.12].forEach(lx => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.82, 10), underMat);
    leg.position.set(lx, 0.42, 0); leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.34, 10), bootMat);
    boot.position.set(lx, 0.17, 0.02);
    procBody.add(leg, boot);
  });
  // Layered tunic + flared harbor coat skirt + shoulder mantle
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.20, 0.66, 12), coatMat);
  torso.position.y = 1.16; torso.scale.set(1.08, 1, 0.8); torso.castShadow = true;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.38, 0.58, 14, 1, true), coatMat);
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = 0.58; skirt.castShadow = true;
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.30, 12), coatMat);
  mantle.position.y = 1.38;
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.09, 12), trimMat);
  sash.position.y = 0.86;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.66, 0.36), trimMat);
  strap.position.set(0, 1.16, 0); strap.rotation.z = 0.52;
  procBody.add(torso, skirt, mantle, sash, strap);

  // Articulated shoulders & gloved arms
  [-0.30, 0.30].forEach(ax => {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMat);
    sh.position.set(ax, 1.40, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.64, 10), coatMat);
    arm.position.set(ax, 1.10, 0.05);
    arm.rotation.z = ax < 0 ? 0.16 : -0.16;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bootMat);
    glove.position.set(ax * 1.08, 0.78, 0.08);
    procBody.add(sh, arm, glove);
  });

  // Sculpted head + sculpted hair + collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10), trimMat);
  collar.position.y = 1.52;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
  head.position.y = 1.72;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.66), hairMat);
  hair.position.set(0, 1.74, -0.02);
  procBody.add(collar, head, hair);

  // Signature character props!
  if (def.id === 'heinz') {
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 1.18, 8), trimMat);
    cane.position.set(0.36, 0.65, 0.24);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.05, 0.08), coatMat);
    cape.position.set(0, 1.02, -0.22); cape.rotation.x = 0.12;
    procBody.add(cane, cape);
  } else if (def.id === 'klaus') {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.88, 0.08), bootMat);
    apron.position.set(0, 0.86, 0.21);
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.18), trimMat);
    hammer.position.set(0.36, 0.90, 0.34);
    procBody.add(apron, hammer);
  } else if (def.id === 'marta') {
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.55, 8), hairMat);
    braid.position.set(0, 1.48, -0.22); braid.rotation.x = 0.25;
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.12), trimMat);
    wrench.position.set(-0.36, 0.94, 0.24);
    procBody.add(braid, wrench);
  } else if (def.id === 'tobias') {
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.36, 0.16), trimMat);
    satchel.position.set(0.28, 0.86, 0.08);
    procBody.add(satchel);
  } else if (def.id === 'lotti') {
    for (let i = 0; i < 3; i++) {
      const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 10), trimMat);
      tag.rotation.x = Math.PI / 2;
      tag.position.set(-0.22 + i * 0.08, 0.80, 0.24);
      procBody.add(tag);
    }
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 14), trimMat);
    ropeCoil.position.set(0.28, 0.88, -0.05); ropeCoil.rotation.y = Math.PI / 2;
    procBody.add(ropeCoil);
  }

  // Merge entire procedural NPC fallback body into 1 single vertex-colored mesh (6 DC -> 1 DC!)
  procBody.updateMatrixWorld(true);
  const npcGeos = [];
  const npcTmpCol = new THREE.Color();
  procBody.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    }
    const cnt = geo.attributes.position.count;
    const colArr = new Float32Array(cnt * 3);
    if (obj.material.color) npcTmpCol.copy(obj.material.color);
    else npcTmpCol.setHex(0xcccccc);
    for (let k = 0; k < cnt; k++) {
      colArr[k * 3] = npcTmpCol.r;
      colArr[k * 3 + 1] = npcTmpCol.g;
      colArr[k * 3 + 2] = npcTmpCol.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    for (const a of Object.keys(geo.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'uv' && a !== 'color') geo.deleteAttribute(a);
    }
    npcGeos.push(geo);
  });
  while (procBody.children.length > 0) procBody.remove(procBody.children[0]);
  if (npcGeos.length) {
    const merged = npcGeos.length === 1 ? npcGeos[0] : BufferGeometryUtils.mergeGeometries(npcGeos, false);
    if (npcGeos.length > 1) {
      for (let i = 0; i < npcGeos.length; i++) npcGeos[i].dispose();
    }
    if (merged) {
      const m = new THREE.Mesh(
        merged,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide })
      );
      m.castShadow = false;
      m.receiveShadow = true;
      procBody.add(m);
    }
  }

  // Ground halo + SAO Nameplate + Quest Marker
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.96, 24),
    new THREE.MeshBasicMaterial({ color: def.id === 'lotti' ? 0xfbbf24 : 0x34e0a1, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.layers.enable(BLOOM_LAYER);
  root.add(ring);
  root.userData.ring = ring;

  const label = makeFloatingLabel(def.name, def.en, def.id === 'lotti' ? '#fbbf24' : '#34e0a1', { depthTest: true });
  label.scale.set(1.85, 0.46, 1);
  label.position.set(0, 2.28, 0);
  root.add(label);
  root.userData.nameplate = label;

  const qMark = makeFloatingLabel('!', 'QUEST', '#fbbf24', { depthTest: true });
  qMark.scale.set(0.72, 0.40, 1);
  qMark.position.set(0, 2.86, 0);
  root.add(qMark);
  root.userData.questMarker = qMark;

  return root;
}

/* ============================================================================
 * 4. SCULPTED ARTICULATED 3D MONSTERS (SHARED MATERIALS + ZERO DUPLICATION!)
 * ============================================================================ */
let _mobSharedCache = null;
function getMobShared(mats) {
  if (_mobSharedCache && _mobSharedCache._mats === mats) return _mobSharedCache;
  _mobSharedCache = {
    _mats: mats,
    chitinMat: new THREE.MeshStandardMaterial({ normalMap: mats.basalt.normalMap, color: 0x2d3744, roughness: 0.34, metalness: 0.42 }),
    crystalDomeMat: new THREE.MeshStandardMaterial({ map: mats.saltCrystal.map, color: 0xdff1f8, roughness: 0.28, metalness: 0.12, flatShading: true }),
    eyeMat: new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xf59e0b, emissiveIntensity: 1.8 }),
    pressureSeamMat: new THREE.MeshStandardMaterial({ color: 0x7ceeff, emissive: 0x38bdf8, emissiveIntensity: 2.1, roughness: 0.2 }),
    lizardMat: new THREE.MeshStandardMaterial({ normalMap: mats.basalt.normalMap, color: 0x2f6359, roughness: 0.24, metalness: 0.20 }),
    bellyMat: new THREE.MeshStandardMaterial({ color: 0x8db5a8, roughness: 0.42 }),
    featherMat: new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.58 }),
    breastMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68 }),
    lobMat: new THREE.MeshStandardMaterial({ map: mats.steel.map, normalMap: mats.steel.normalMap, color: 0x4b637e, roughness: 0.32, metalness: 0.72 }),
    eliteMat: new THREE.MeshStandardMaterial({ map: mats.basalt.map, normalMap: mats.steel.normalMap, color: 0x3a424d, roughness: 0.42, metalness: 0.58, flatShading: true }),
    rivetBronzeMat: new THREE.MeshStandardMaterial({ color: 0xa6743d, roughness: 0.36, metalness: 0.78, flatShading: true }),
    hpBgGeo: new THREE.PlaneGeometry(2.1, 0.18),
    hpBgMat: new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
    hpFillGeo: new THREE.PlaneGeometry(2.02, 0.12),
    hpFillStdMat: new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide }),
    hpFillEliteMat: new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }),
    eyeGeo: new THREE.SphereGeometry(0.095, 8, 8)
  };
  return _mobSharedCache;
}

export function buildMonsterRig(typeId, mats) {
  const g = new THREE.Group();
  const S = getMobShared(mats);
  const { chitinMat, crystalDomeMat, eyeMat, pressureSeamMat, lizardMat, bellyMat, featherMat, breastMat, lobMat, eliteMat, rivetBronzeMat } = S;
  const limbs = [];

  // Helper: 2-segment articulated crustacean leg merged into 1 single mesh (3 DC -> 1 DC per leg!)
  function addJointedCrabLeg(side, attachX, attachY, attachZ, femurLen, tibiaLen, radius, femurMat) {
    const legRoot = new THREE.Group();
    legRoot.position.set(attachX, attachY, attachZ);
    const femurG = new THREE.CylinderGeometry(radius * 0.85, radius, femurLen, 6).toNonIndexed();
    femurG.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(side * femurLen * 0.42, femurLen * 0.20, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side * -1.12)),
      new THREE.Vector3(1, 1, 1)
    ));
    const kneeG = new THREE.SphereGeometry(radius * 1.12, 6, 6).toNonIndexed();
    kneeG.translate(side * femurLen * 0.84, femurLen * 0.40, 0);
    const tibiaG = new THREE.CylinderGeometry(radius * 0.88, radius * 0.35, tibiaLen, 6).toNonIndexed();
    tibiaG.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(side * (femurLen * 0.84 + tibiaLen * 0.24), femurLen * 0.40 - tibiaLen * 0.46, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side * 0.48)),
      new THREE.Vector3(1, 1, 1)
    ));
    const legMerged = BufferGeometryUtils.mergeGeometries([femurG, kneeG, tibiaG], false);
    femurG.dispose(); kneeG.dispose(); tibiaG.dispose();
    if (legMerged) {
      legRoot.add(new THREE.Mesh(legMerged, femurMat));
    }
    g.add(legRoot);
    limbs.push(legRoot);
  }

  if (typeId === 'brine_hermit') {
    // 鹽殼寄居蟹 (Lv.26) — Modeled from Nano Banana 3 concept sheet: faceted crystalline salt dome + spires + dark chitin pincers + 6 jointed legs
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), crystalDomeMat);
    shell.scale.set(1.16, 0.86, 1.24);
    shell.position.set(0, 1.02, -0.14);
    g.add(shell);
    // Multi-angle faceted hexagonal salt crystal spires
    const spireSpecs = [
      [0.0, 1.88, -0.25, 0.30, 0.92, 0.0, 0.08],
      [-0.58, 1.62, -0.05, 0.24, 0.72, 0.46, 0.14],
      [0.56, 1.66, -0.18, 0.25, 0.78, -0.44, -0.10],
      [-0.36, 1.56, -0.78, 0.22, 0.66, 0.28, -0.42],
      [0.44, 1.52, -0.74, 0.20, 0.62, -0.32, -0.38],
      [0.0, 1.52, 0.56, 0.18, 0.54, 0.0, 0.46]
    ];
    spireSpecs.forEach(([sx, sy, sz, sr, sh, rz, rx]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(sr, sh, 6), crystalDomeMat);
      sp.position.set(sx, sy, sz);
      sp.rotation.set(rx, 0.3, rz);
      g.add(sp);
    });
    // Low sturdy dark-chitin cephalothorax & brow crest
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), chitinMat);
    body.scale.set(1.15, 0.65, 1.08);
    body.position.set(0, 0.54, 0.46);
    g.add(body);
    // Articulated 2-segment dark-chitin crushing pincers
    [-0.72, 0.72].forEach((cx, i) => {
      const clawG = new THREE.Group();
      clawG.position.set(cx, 0.56, 0.78);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.52, 7), chitinMat);
      forearm.rotation.x = Math.PI * 0.48;
      forearm.position.set(0, 0, 0.24);
      const palm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26 + i * 0.06, 0), chitinMat);
      palm.scale.set(0.88, 0.74, 1.48);
      palm.position.set(cx > 0 ? -0.06 : 0.06, -0.04, 0.62);
      const upperJaw = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.54, 5), chitinMat);
      upperJaw.rotation.set(Math.PI * 0.54, 0, cx > 0 ? 0.22 : -0.22);
      upperJaw.position.set(cx > 0 ? -0.14 : 0.14, 0.04, 1.02);
      const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.42, 5), mats.bronze);
      lowerJaw.rotation.set(Math.PI * 0.46, 0, cx > 0 ? -0.18 : 0.18);
      lowerJaw.position.set(cx > 0 ? -0.02 : 0.02, -0.08, 0.96);
      clawG.add(forearm, palm, upperJaw, lowerJaw);
      g.add(clawG);
      limbs.push(clawG);
    });
    // 6 multi-jointed bent crab legs gripping the salt flat
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      const zOff = 0.28 - (i % 3) * 0.46;
      addJointedCrabLeg(s, s * 0.56, 0.52, zOff, 0.58, 0.84, 0.078, chitinMat, chitinMat);
    }
  } else if (typeId === 'reef_monitor') {
    // 礁霧蜥 (Lv.27): Sinuous wet amphibious monitor with dorsal fin spines & whip tail
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), lizardMat);
    torso.scale.set(0.75, 0.68, 1.85);
    torso.position.set(0, 0.50, 0); torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 7), lizardMat);
    head.rotation.x = Math.PI / 2; head.position.set(0, 0.56, 1.32);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.05, 7), lizardMat);
    tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.38, -1.85);
    g.add(torso, head, tail);
    limbs.push(tail);
    for (let k = -3; k <= 3; k++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.38, 4), bellyMat);
      fin.position.set(0, 0.85, k * 0.32);
      g.add(fin);
    }
    [[-0.52, 0.55], [0.52, 0.55], [-0.52, -0.55], [0.52, -0.55]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.54, 7), lizardMat);
      leg.position.set(lx, 0.26, lz); leg.rotation.z = lx > 0 ? -0.45 : 0.45;
      g.add(leg);
      limbs.push(leg);
    });
  } else if (typeId === 'cable_osprey') {
    // 斷崖索翼鶚 (Lv.28): Swept-wing coastal falcon-osprey with bronze talons & crest
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), featherMat);
    torso.scale.set(0.8, 0.72, 1.65); torso.position.y = 2.6;
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), breastMat);
    chest.position.set(0, 2.52, 0.35);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), mats.bronze);
    beak.rotation.x = Math.PI * 0.58; beak.position.set(0, 2.66, 0.92);
    g.add(torso, chest, beak);
    [-1, 1].forEach(side => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.32, 2.66, 0);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.66), featherMat);
      inner.position.set(side * 0.58, 0, 0);
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.1, 4), featherMat);
      outer.rotation.z = side * -Math.PI / 2;
      outer.position.set(side * 1.48, 0, -0.14);
      wg.add(inner, outer);
      g.add(wg);
      limbs.push(wg);
    });
  } else if (typeId === 'hollow_lobster') {
    // 潮穴巨螯蝦 (Lv.29): Segmented curved metallic-ore carapace, swept antennae, beveled claws & 6 legs!
    for (let seg = 0; seg < 4; seg++) {
      const r = 0.68 - seg * 0.09;
      const plate = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), lobMat);
      plate.scale.set(1.18, 0.72, 1.15);
      plate.position.set(0, 0.78 - seg * 0.06, 0.48 - seg * 0.62);
      plate.castShadow = true;
      g.add(plate);
    }
    [-0.36, 0, 0.36].forEach(tx => {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 0.10, 8), mats.oreGlow);
      fan.scale.set(1.0, 1.0, 1.8);
      fan.position.set(tx, 0.44, -1.92);
      fan.rotation.y = tx * -0.5;
      g.add(fan);
    });
    [-0.25, 0.25].forEach(ax => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.012, 2.2, 6), mats.bronze);
      ant.position.set(ax * 2.2, 1.12, 1.55);
      ant.rotation.set(Math.PI * 0.38, 0, ax < 0 ? 0.45 : -0.45);
      g.add(ant);
    });
    [-0.95, 0.95].forEach(cx => {
      const cg = new THREE.Group();
      cg.position.set(cx, 0.72, 0.95);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 8), mats.bronze);
      arm.rotation.x = Math.PI / 2;
      const mainClaw = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), lobMat);
      mainClaw.scale.set(0.85, 0.65, 1.85); mainClaw.position.set(0, 0.05, 0.72);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.82, 5), mats.oreGlow);
      blade.rotation.x = Math.PI / 2; blade.position.set(cx > 0 ? -0.14 : 0.14, 0.02, 1.38);
      cg.add(arm, mainClaw, blade);
      g.add(cg);
      limbs.push(cg);
    });
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      addJointedCrabLeg(s, s * 0.62, 0.56, 0.45 - (i % 3) * 0.55, 0.62, 0.88, 0.082, lobMat, chitinMat);
    }
  } else {
    // 海閘重裝蟹衛 (Lv.30 菁英) — Modeled from Nano Banana 3 concept sheet:
    // Faceted basalt carapace + riveted bronze pauldrons + glowing cyan tidal pressure seams + asymmetric siege pincers + 6 armored jointed legs!
    const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(1.48, 1), eliteMat);
    dome.scale.set(1.22, 0.78, 1.08);
    dome.position.set(0, 1.22, -0.08);
    dome.castShadow = true;
    const chestPlate = new THREE.Mesh(new THREE.DodecahedronGeometry(1.02, 0), rivetBronzeMat);
    chestPlate.scale.set(1.12, 0.76, 0.92);
    chestPlate.position.set(0, 0.86, 0.55);
    g.add(dome, chestPlate);

    // Glowing Cyan-Amber Tidal Pressure Gauge Seams (Selective Bloom!)
    const browSeam = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.24), pressureSeamMat);
    browSeam.position.set(0, 1.24, 1.32);
    browSeam.layers.enable(BLOOM_LAYER);
    const chestSeamL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.18), pressureSeamMat);
    chestSeamL.position.set(-0.56, 0.82, 1.34);
    chestSeamL.rotation.z = -0.35;
    chestSeamL.layers.enable(BLOOM_LAYER);
    const chestSeamR = chestSeamL.clone();
    chestSeamR.position.x = 0.56;
    chestSeamR.rotation.z = 0.35;
    chestSeamR.layers.enable(BLOOM_LAYER);
    g.add(browSeam, chestSeamL, chestSeamR);

    // Riveted Bronze Shoulder Pauldrons with Spiked Studs
    [-1, 1].forEach((side) => {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 1.15), rivetBronzeMat);
      pauldron.position.set(side * 1.48, 1.44, 0.22);
      pauldron.rotation.set(0.12, side * -0.25, side * -0.38);
      pauldron.castShadow = true;
      g.add(pauldron);
      for (let st = -1; st <= 1; st += 2) {
        const stud = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 5), mats.bronze);
        stud.position.set(side * 1.66, 1.72, 0.22 + st * 0.32);
        stud.rotation.z = side * -0.38;
        g.add(stud);
      }
    });

    // Asymmetric Riveted-Bronze Siege Pincers (Right Heavy Crusher + Left Armored Vice)
    [-1.42, 1.42].forEach((cx, i) => {
      const sg = new THREE.Group();
      sg.position.set(cx, 0.96, 0.96);
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.82, 7), rivetBronzeMat);
      upperArm.rotation.x = Math.PI * 0.45;
      upperArm.position.set(0, 0.04, 0.35);
      const scaleClaw = i === 0 ? 1.16 : 0.96;
      const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.76 * scaleClaw, 0.68 * scaleClaw, 1.18 * scaleClaw), rivetBronzeMat);
      gauntlet.position.set(cx > 0 ? -0.14 : 0.14, -0.06, 0.98);
      gauntlet.rotation.y = cx > 0 ? -0.28 : 0.28;
      gauntlet.castShadow = true;
      const jawTop = new THREE.Mesh(new THREE.ConeGeometry(0.28 * scaleClaw, 0.96 * scaleClaw, 5), eliteMat);
      jawTop.rotation.set(Math.PI * 0.56, 0, cx > 0 ? 0.22 : -0.22);
      jawTop.position.set(cx > 0 ? -0.28 : 0.28, 0.12, 1.74);
      const jawBot = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scaleClaw, 0.78 * scaleClaw, 5), mats.steel);
      jawBot.rotation.set(Math.PI * 0.44, 0, cx > 0 ? -0.18 : 0.18);
      jawBot.position.set(cx > 0 ? -0.06 : 0.06, -0.22, 1.66);
      sg.add(upperArm, gauntlet, jawTop, jawBot);
      g.add(sg);
      limbs.push(sg);
    });

    // 6 Heavy Multi-Jointed Armored War-Crab Legs
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      addJointedCrabLeg(s, s * 1.12, 0.95, 0.48 - (i % 3) * 0.68, 0.95, 1.32, 0.145, rivetBronzeMat, eliteMat);
    }
  }

  // Glowing eyes for crisp silhouette readability (shared geometry + material)
  [-0.24, 0.24].forEach(ex => {
    const eye = new THREE.Mesh(S.eyeGeo, eyeMat);
    eye.position.set(ex, typeId === 'cable_osprey' ? 2.75 : (typeId === 'sluice_guard' ? 1.25 : 0.86), typeId === 'sluice_guard' ? 1.42 : 1.08);
    g.add(eye);
  });

  // Bake all monster sub-meshes by shared material (drops 25-35 draw calls per monster -> 2-4 draw calls!)
  // while lifting any submerged lowest vertex cleanly onto y >= 0 (eliminates reef_monitor sinking violations)
  g.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(g);
  const liftY = (typeId !== 'cable_osprey' && !rawBox.isEmpty()) ? (-rawBox.min.y - 0.03) : 0.0;
  const matBuckets = new Map();
  const toRemove = [];
  g.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    const key = obj.material.uuid;
    let b = matBuckets.get(key);
    if (!b) {
      b = { mat: obj.material, castShadow: obj.castShadow, geos: [] };
      matBuckets.set(key, b);
    }
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    if (liftY > 0.001) geo.translate(0, liftY, 0);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    }
    for (const a of Object.keys(geo.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'uv') geo.deleteAttribute(a);
    }
    b.geos.push(geo);
    toRemove.push(obj);
  });
  while (g.children.length > 0) g.remove(g.children[0]);
  limbs.length = 0;
  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = `fallback_${typeId}`;
  for (const b of matBuckets.values()) {
    if (!b.geos.length) continue;
    const merged = b.geos.length === 1 ? b.geos[0] : BufferGeometryUtils.mergeGeometries(b.geos, false);
    if (b.geos.length > 1) {
      for (let i = 0; i < b.geos.length; i++) b.geos[i].dispose();
    }
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.mat);
    m.castShadow = b.castShadow;
    m.receiveShadow = true;
    fallbackGroup.add(m);
  }
  g.add(fallbackGroup);

  // Floating SAO Monster HP Bar (shared geometries + materials)
  const hpBarBg = new THREE.Mesh(S.hpBgGeo, S.hpBgMat);
  const hpBarFill = new THREE.Mesh(S.hpFillGeo, typeId === 'sluice_guard' ? S.hpFillEliteMat : S.hpFillStdMat);
  hpBarFill.position.z = 0.01;
  const hpWrap = new THREE.Group();
  hpWrap.add(hpBarBg, hpBarFill);
  hpWrap.position.y = typeId === 'cable_osprey' ? 4.35 : (typeId === 'sluice_guard' ? 3.25 : 2.15);
  g.add(hpWrap);

  g.userData.limbs = limbs;
  g.userData.hpWrap = hpWrap;
  g.userData.hpFill = hpBarFill;
  g.userData.fallbackGroup = fallbackGroup;

  // Stream matching creature GLB from shared public library (../../shared/models/monsters/*, zero duplication!)
  attachSharedMonsterGlb(typeId, g, fallbackGroup);
  return g;
}

const SHARED_MONSTER_BASE = new URL('../../shared/models/monsters/', import.meta.url).href;
const _sharedMonsterCache = new Map();
const _sharedMonsterMatCache = new Map();

// Canonical mapping from Floor 015 wild monster species -> SAO 100 Floors Shared Monster Library (CC BY-SA 4.0)
const SHARED_MONSTER_MAP = {
  brine_hermit: {
    file: 'monster_crab_low.glb',
    targetHeight: 1.28,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: 0xdfe8ec,
    tintStrength: 0.16,
    clips: { idle: 'idle', walk: 'side', run: 'walk', windup: 'threat', attack: 'pinch', hit: 'hit', death: 'death' }
  },
  sluice_guard: {
    file: 'monster_lockguard_low.glb',
    targetHeight: 2.85,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: null,
    tintStrength: 0.0,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', windup: 'alert', attack: 'slam', hit: 'hit', death: 'death' }
  },
  reef_monitor: {
    file: 'monster_reedshade_wolf_low.glb',
    targetHeight: 1.48,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: 0x2f6359,
    tintStrength: 0.24,
    clips: { idle: 'idle', walk: 'walk', run: 'run', windup: 'growl', attack: 'bite', hit: 'hit', death: 'death' }
  },
  hollow_lobster: {
    file: 'monster_armored_cave_spider.glb',
    targetHeight: 1.78,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: 0x5c7a96,
    tintStrength: 0.22,
    clips: null
  },
  cable_osprey: {
    file: 'monster_canyon_wyvern.glb',
    targetHeight: 2.65,
    yOffset: 1.65,
    yawOffset: 0,
    tintHex: 0x627c94,
    tintStrength: 0.18,
    clips: null
  },
  fjord_perch: {
    file: 'monster_perch_low.glb',
    targetHeight: 1.22,
    yOffset: 0.15,
    yawOffset: 0,
    tintHex: 0x5ca4b8,
    tintStrength: 0.18,
    clips: { idle: 'lurk', walk: 'swim', run: 'swim', windup: 'cue', attack: 'leap', hit: 'hit', death: 'death' }
  },
  sluice_scavenger: {
    file: 'monster_goblin_low.glb',
    targetHeight: 1.50,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: 0x6c7c66,
    tintStrength: 0.18,
    clips: { idle: 'idle', walk: 'sneak', run: 'run', windup: 'taunt', attack: 'strike', hit: 'hit', death: 'death' }
  },
  highland_wolf: {
    file: 'monster_wasteland_dire_wolf.glb',
    targetHeight: 1.55,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: 0x8b98a8,
    tintStrength: 0.16,
    clips: null
  },
  ruin_sentinel: {
    file: 'monster_living_heavy_knight.glb',
    targetHeight: 2.75,
    yOffset: 0.0,
    yawOffset: 0,
    tintHex: 0x3b4e63,
    tintStrength: 0.20,
    clips: null
  }
};

function _loadSharedMonsterTemplate(file) {
  if (!_sharedMonsterCache.has(file)) {
    const loader = getFloor15ModelLoader();
    const url = `${SHARED_MONSTER_BASE}${file}`;
    _sharedMonsterCache.set(file, new Promise((resolve) => {
      loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          resolve({ scene: root, animations: gltf.animations || [], box, size, center });
        },
        undefined,
        (err) => {
          console.warn(`[Floor015] Shared monster fallback active for ${file}:`, err);
          resolve(null);
        }
      );
    }));
  }
  return _sharedMonsterCache.get(file);
}

function attachSharedMonsterGlb(typeId, rootGroup, fallbackGroup) {
  const cfg = SHARED_MONSTER_MAP[typeId];
  if (!cfg) return;
  _loadSharedMonsterTemplate(cfg.file).then((tpl) => {
    if (!tpl || !tpl.scene) return;
    const clone = SkeletonUtils.clone(tpl.scene);
    const scale = tpl.size.y > 0.001 ? (cfg.targetHeight / tpl.size.y) : 1.0;
    clone.scale.setScalar(scale);
    clone.position.set(
      -tpl.center.x * scale,
      -tpl.box.min.y * scale + cfg.yOffset,
      -tpl.center.z * scale
    );
    if (cfg.yawOffset) clone.rotation.y = cfg.yawOffset;

    const tintCol = cfg.tintHex != null ? new THREE.Color(cfg.tintHex) : null;
    const isHeavyMobGlb = !cfg.file.includes('_low.glb');
    clone.traverse((n) => {
      if (!n.isMesh) return;
      n.castShadow = !isHeavyMobGlb;
      n.receiveShadow = true;
      if (n.isSkinnedMesh) n.frustumCulled = false;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      const nextMats = mats.map((m) => {
        if (!m) return m;
        const mKey = `${typeId}::${m.uuid}`;
        let mc = _sharedMonsterMatCache.get(mKey);
        if (!mc) {
          mc = m.clone();
          _calibrateLocalPbrMaterial(mc, { envMapIntensity: 1.12, roughnessScale: 1.0 });
          if (tintCol && cfg.tintStrength > 0 && mc.color) {
            mc.color.lerp(tintCol, cfg.tintStrength);
          }
          mc.userData._sharedMonsterMat = true;
          _sharedMonsterMatCache.set(mKey, mc);
        }
        return mc;
      });
      n.material = Array.isArray(n.material) ? nextMats : nextMats[0];
    });

    const wrap = new THREE.Group();
    wrap.name = `shared_mob_${typeId}`;
    wrap.add(clone);
    rootGroup.add(wrap);
    rootGroup.userData.glbVisual = wrap;
    if (fallbackGroup) fallbackGroup.visible = false;

    if (tpl.animations.length > 0 && cfg.clips) {
      const mixer = new THREE.AnimationMixer(clone);
      const actions = new Map();
      for (const clip of tpl.animations) {
        actions.set(clip.name, mixer.clipAction(clip));
      }
      const ctrl = {
        mixer,
        actions,
        clips: cfg.clips,
        activeKey: null,
        play(stateKey, { loop = true, timeScale = 1.0, fade = 0.16 } = {}) {
          const clipName = cfg.clips[stateKey] || cfg.clips.idle;
          const next = actions.get(clipName);
          if (!next) return;
          if (this.activeKey === stateKey && loop) {
            next.timeScale = timeScale;
            return;
          }
          const prevName = this.activeKey ? (cfg.clips[this.activeKey] || cfg.clips.idle) : null;
          const prev = prevName ? actions.get(prevName) : null;
          next.enabled = true;
          next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
          next.clampWhenFinished = !loop;
          next.timeScale = timeScale;
          next.reset();
          if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
          else next.fadeIn(fade);
          next.play();
          this.activeKey = stateKey;
        }
      };
      ctrl.play('idle', { loop: true, fade: 0.01 });
      rootGroup.userData.animCtrl = ctrl;
    }
  }).catch(() => {});
}
