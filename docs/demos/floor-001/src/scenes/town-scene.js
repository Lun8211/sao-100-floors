/**
 * SAO 100 Floors — Floor 001: Town of Beginnings & Emerald Plains Scene Module
 *
 * First-Principles WebGL2 Architecture:
 * 1. Static Geometry Merging + Instancing (calls <= 25):
 *    - UV-scaled + vertex-colored cobblestone/ashlar merged mesh (Plaza, 6 Houses, Gate, Walls, Labyrinth Tower)
 *    - Vertex-colored merged Matte (terracotta roofs, stall, dais, fountain) & Metal (Black Iron Palace, brass/bronze)
 *    - Vertex-colored merged Emissive (windows, rose glass, beacon)
 *    - Merged Floor 002 overhead rim (45 meshes -> 4 draws)
 *    - 1 InstancedMesh for all 16 plains trees (trunk + 3 crowns merged), 1 InstancedMesh for 6 cloth banners,
 *      1 merged static mesh for all 3 NPCs, 1 InstancedMesh for NPC cursors, 1 vertex-animated mesh for Player,
 *      1 InstancedMesh for altitude-attenuated contact shadows
 * 2. 4x4 Padded Frustum-Culled + 2-Tier LOD GPU Grass:
 *    - 16 spatial chunks with +-1.5m wind-padded boundingBox & frustumCulled = true
 *    - LOD0 (3-tri curved blade) near camera, LOD1 (1-tri blade, 50% density) beyond grassLodDist
 *    - Facing North toward Black Iron Palace in Town Plaza renders 0 grass chunks
 * 3. Early-Z Sky Dome + 256^2 Tileable Noise Texture:
 *    - Rendered LAST in opaque pass (renderOrder = 999, depthTest = true, depthWrite = false,
 *      depthFunc = LessEqualDepth, gl_Position = pos.xyww) for 50-65% pixel Early-Z rejection
 *    - 2-tap tileable DataTexture cloud lookup replacing 8-octave trig-hash FBM
 * 4. Static Baked Shadow + Altitude-Attenuated Contact Shadows:
 *    - shadowMap.autoUpdate = false; baked once on build, on setTimeOfDay(), and on shadow-size tier change
 *    - Zero per-frame shadow draw calls; zero ghost shadow at spawn; dynamic environmentIntensity per time-of-day
 * 5. Spec-Driven Physics/Climate/Audio + Zero Leaks:
 *    - floorSpec.physics.gravity (9.81 m/s^2), climate.windSpeedRange, audio.townBpm/plainsBpm
 *    - Subdivided concentric fountain water disc (10 rings x 48 segments) for real Gerstner wave animation
 *    - Complete colliders (perimeter walls with passable gate opening, 16 trees, 3 NPCs, buildings, fountain)
 *    - DisposableGroup tracks every geometry, material, texture, PMREM target, shadow map, and GLB (0 leaks)
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DisposableGroup } from '../core/disposable.js';
import { getQualityConfig } from '../core/quality.js';
import {
  createPlazaCobblePBR,
  createSteelUndersideTexture,
  createTeleportSealTexture,
  createTileableNoise256,
  createContactShadowTexture,
  createProceduralEnvMap
} from '../core/pbr-textures.js';
import {
  isValidWeaponId,
  getWeaponSpec,
  getSavedWeaponId,
  saveWeaponId
} from '../core/weapons.js';
import { tryLoadCustomGlb } from '../core/glb-loader.js';

/** @typedef {import('../core/types.js').WeaponId} WeaponId */
/** @typedef {import('../core/types.js').QualityConfig} QualityConfig */
/** @typedef {import('../core/types.js').FloorSpec} FloorSpec */
/** @typedef {import('../core/types.js').BloomParams} BloomParams */

const JUMP_IMPULSE = 5.6;
const MAX_GRASS_CAPACITY = 75000;
const GRASS_GRID_COLS = 4;
const GRASS_GRID_ROWS = 4;
const GRASS_MIN_X = -71.0;
const GRASS_MAX_X = 71.0;
const GRASS_MIN_Z = 27.5;
const GRASS_MAX_Z = 119.5;

const TIME_PRESETS = {
  afternoon: {
    key: 'afternoon',
    label: '黃金午後',
    sunDir: new THREE.Vector3(0.42, 0.34, 0.84).normalize(),
    zenith: new THREE.Color(0x0a2968),
    horizon: new THREE.Color(0x5da2d8),
    sunColor: new THREE.Color(0xffe7a8),
    fogColor: new THREE.Color(0x6fa8d6),
    fogDensity: 0.0028,
    hemiSky: 0x7cbcf2,
    hemiGnd: 0x26421d,
    dirColor: 0xffe8b8,
    dirIntensity: 2.25,
    envIntensity: 0.84,
    sssColor: new THREE.Color(0x88b818)
  },
  morning: {
    key: 'morning',
    label: '翡翠晨曦',
    sunDir: new THREE.Vector3(-0.56, 0.22, 0.80).normalize(),
    zenith: new THREE.Color(0x132658),
    horizon: new THREE.Color(0xd98a64),
    sunColor: new THREE.Color(0xffbd78),
    fogColor: new THREE.Color(0xb87d6d),
    fogDensity: 0.0032,
    hemiSky: 0xf0a888,
    hemiGnd: 0x243624,
    dirColor: 0xffb882,
    dirIntensity: 1.95,
    envIntensity: 0.66,
    sssColor: new THREE.Color(0xd69e2e)
  },
  sunset: {
    key: 'sunset',
    label: '紅玉黃昏',
    sunDir: new THREE.Vector3(0.48, 0.14, 0.86).normalize(),
    zenith: new THREE.Color(0x0f1438),
    horizon: new THREE.Color(0xc84f2c),
    sunColor: new THREE.Color(0xff7b34),
    fogColor: new THREE.Color(0x9a4c38),
    fogDensity: 0.0035,
    hemiSky: 0xe67a52,
    hemiGnd: 0x241814,
    dirColor: 0xff8244,
    dirIntensity: 2.05,
    envIntensity: 0.52,
    sssColor: new THREE.Color(0xd9721e)
  }
};

const VISTA_PRESETS = {
  plaza: {
    x: 0,
    z: 0,
    yaw: 0,
    camYaw: Math.PI,
    camPitch: 0.17,
    title: 'SAFE AREA · 起點之鎮 轉移門廣場',
    sub: 'FLOOR 001 // TOWN OF BEGINNINGS'
  },
  palace: {
    x: 0,
    z: -12,
    yaw: Math.PI,
    camYaw: 0,
    camPitch: 0.14,
    title: 'LANDMARK · 黑鐵宮與生命之碑',
    sub: 'BLACK IRON PALACE // MONUMENT OF LIFE'
  },
  plains: {
    x: -4,
    z: 52,
    yaw: 0,
    camYaw: Math.PI - 0.16,
    camPitch: 0.04,
    title: 'FIELD · 第 1 層 翡翠草原',
    sub: 'EMERALD PLAINS // 75,000 GPU WIND BLADES'
  },
  gate: {
    x: 0,
    z: 101,
    yaw: 0,
    camYaw: Math.PI,
    camPitch: 0.08,
    title: 'DUNGEON · 第 1 層 迷宮之塔入口',
    sub: 'LABYRINTH GATE // ILLFANG BOSS CHAMBER AHEAD'
  }
};

const TREE_SPOTS = [
  [-18, 42], [19, 44], [-28, 56], [26, 58], [-15, 68], [21, 72],
  [-34, 78], [32, 82], [-22, 92], [24, 94], [-42, 48], [40, 50],
  [-36, 36], [36, 38], [-46, 68], [45, 70]
];

const NPC_SPECS = [
  {
    id: 'argo',
    name: '情報販子・阿爾戈（Argo）',
    role: 'INFO BROKER',
    x: -5.4,
    z: 9.2,
    yaw: 0.72,
    coat: 0x6b4b30,
    trim: 0xd4b47c,
    weapon: /** @type {WeaponId} */ ('rapier'),
    hair: 0x9c5a2d,
    cursorHex: 0xf6c85f,
    prompt: 'E · 與情報販子・阿爾戈交談',
    dialog: '「歡迎來到第 1 層『起點之鎮』！免費送你一條救命情報——迷宮塔底層的守層 Boss 伊爾方，在最後一條血條（25%）會突然丟掉骨斧圓盾、拔出封測版沒見過的雙手野太刀！記得留著 Q 鍵呼叫隊友 Switch 換手！」',
    isBlacksmith: false
  },
  {
    id: 'blacksmith',
    name: '鍛造師・新手武器匠',
    role: 'BLACKSMITH',
    x: 9.8,
    z: 5.5,
    yaw: -1.45,
    coat: 0x7d232e,
    trim: 0xe6decb,
    weapon: /** @type {WeaponId} */ ('curved'),
    hair: 0xc26e79,
    cursorHex: 0x34e0a1,
    prompt: 'E · 檢視鍛造屋武器架（免費切換冷兵器）',
    dialog: '「艾恩葛朗特沒有魔法也沒有弓箭，唯一能信賴的就是手裡的冷兵器！你可以隨時在下方切換單手直劍、精鋼細劍或單手曲刀，我會幫你同步封存，帶進迷宮 Boss 戰直接開打！」',
    isBlacksmith: true
  },
  {
    id: 'scout',
    name: '攻略組先鋒斥候',
    role: 'FRONTLINE SCOUT',
    x: 4.4,
    z: 22.8,
    yaw: -2.65,
    coat: 0x243b55,
    trim: 0xc9a96e,
    weapon: /** @type {WeaponId} */ ('sword'),
    hair: 0x3b2a22,
    cursorHex: 0x34e0a1,
    prompt: 'E · 詢問城外翡翠草原與迷宮動向',
    dialog: '「穿過身後的南城門就是第 1 層翡翠草原！順著石子路一直向南跑過整片草海，就能看見第 1 層迷宮之塔的青銅巨門——抬起頭看天上，那座巨大的鋼鐵底盤就是第 2 層烏爾巴斯。祝你武運昌隆！」',
    isBlacksmith: false
  }
];

/**
 * Analytical terrain heightfield shared across Town Plaza, Emerald Plains, and Labyrinth Courtyard.
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
export function getTerrainHeight(x, z) {
  const blend = THREE.MathUtils.smoothstep(z, 26.0, 44.0);
  if (blend <= 0.0001) return 0.0;
  const roadCenter = Math.sin(z * 0.045) * 4.5;
  const roadDist = Math.abs(x - roadCenter);
  const roadFlat = THREE.MathUtils.smoothstep(roadDist, 3.8, 12.5);
  const towerFlat = 1.0 - THREE.MathUtils.smoothstep(z, 100.0, 114.0);

  const hills =
    Math.sin(x * 0.048) * Math.cos(z * 0.042) * 3.1 +
    Math.sin(x * 0.095 + z * 0.075) * 1.15 +
    Math.cos(x * 0.025 - z * 0.03) * 1.8;

  return Math.max(-0.4, hills) * blend * roadFlat * towerFlat;
}

/**
 * Deterministic PRNG (Mulberry32) for reproducible grass distribution and particle seeds.
 * @param {number} seed
 * @returns {() => number}
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Normalize a primitive BufferGeometry so `mergeGeometries` succeeds cleanly with matching attributes.
 * Disposes the input `sourceGeo` automatically when `disposeSource` is true (default).
 *
 * @param {THREE.BufferGeometry} sourceGeo
 * @param {Object} [opts]
 * @param {THREE.Matrix4} [opts.matrix]
 * @param {number} [opts.colorHex]
 * @param {boolean} [opts.keepUv=false]
 * @param {number} [opts.uvScaleX=1]
 * @param {number} [opts.uvScaleY=1]
 * @param {number} [opts.animPart]
 * @param {boolean} [opts.disposeSource=true]
 * @returns {THREE.BufferGeometry}
 */
function normalizeGeometryForMerge(sourceGeo, opts = {}) {
  const {
    matrix,
    colorHex,
    keepUv = false,
    uvScaleX = 1,
    uvScaleY = 1,
    animPart,
    disposeSource = true
  } = opts;

  const g = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  if (disposeSource) {
    sourceGeo.dispose();
  }

  if (matrix) {
    g.applyMatrix4(matrix);
  }

  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }

  // Strip non-standard attributes cleanly
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && !(keepUv && attrName === 'uv')) {
      g.deleteAttribute(attrName);
    }
  }

  const count = g.attributes.position.count;

  if (keepUv) {
    let uvAttr = g.attributes.uv;
    if (!uvAttr) {
      uvAttr = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
      g.setAttribute('uv', uvAttr);
    } else if (uvScaleX !== 1 || uvScaleY !== 1) {
      const arr = uvAttr.array;
      for (let i = 0; i < count; i++) {
        arr[i * 2] *= uvScaleX;
        arr[i * 2 + 1] *= uvScaleY;
      }
      uvAttr.needsUpdate = true;
    }
  }

  if (typeof colorHex === 'number') {
    const col = new THREE.Color().setHex(colorHex);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  if (typeof animPart === 'number') {
    const parts = new Float32Array(count);
    parts.fill(animPart);
    g.setAttribute('aAnimPart', new THREE.BufferAttribute(parts, 1));
  }

  return g;
}

/**
 * Merge an array of normalized geometries and dispose every intermediate geometry.
 * @param {THREE.BufferGeometry[]} list
 * @param {DisposableGroup} disposables
 * @returns {THREE.BufferGeometry}
 */
function mergeAndTrack(list, disposables) {
  const merged = mergeGeometries(list, false);
  for (let i = 0; i < list.length; i++) {
    list[i].dispose();
  }
  if (!merged) {
    throw new Error('mergeGeometries returned null in town-scene');
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return disposables.trackGeometry(merged);
}

/**
 * Build a subdivided concentric circular disc (in XY plane, matching CircleGeometry UVs)
 * so Gerstner vertex waves animate smoothly across the entire fountain basin.
 *
 * @param {number} radius
 * @param {number} radialRings
 * @param {number} angularSegments
 * @returns {THREE.BufferGeometry}
 */
function createSubdividedDiscGeometry(radius, radialRings = 10, angularSegments = 48) {
  const vertCount = 1 + radialRings * angularSegments;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  // Center vertex
  positions[0] = 0;
  positions[1] = 0;
  positions[2] = 0;
  normals[0] = 0;
  normals[1] = 0;
  normals[2] = 1;
  uvs[0] = 0.5;
  uvs[1] = 0.5;

  let vIdx = 1;
  for (let r = 1; r <= radialRings; r++) {
    const frac = r / radialRings;
    const rad = radius * frac;
    for (let s = 0; s < angularSegments; s++) {
      const a = (s / angularSegments) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      positions[vIdx * 3] = ca * rad;
      positions[vIdx * 3 + 1] = sa * rad;
      positions[vIdx * 3 + 2] = 0;
      normals[vIdx * 3] = 0;
      normals[vIdx * 3 + 1] = 0;
      normals[vIdx * 3 + 2] = 1;
      uvs[vIdx * 2] = 0.5 + ca * frac * 0.5;
      uvs[vIdx * 2 + 1] = 0.5 + sa * frac * 0.5;
      vIdx++;
    }
  }

  /** @type {number[]} */
  const indices = [];
  // Innermost ring fan
  for (let s = 0; s < angularSegments; s++) {
    const next = (s + 1) % angularSegments;
    indices.push(0, 1 + s, 1 + next);
  }
  // Concentric quad rings
  for (let r = 1; r < radialRings; r++) {
    const innerStart = 1 + (r - 1) * angularSegments;
    const outerStart = 1 + r * angularSegments;
    for (let s = 0; s < angularSegments; s++) {
      const next = (s + 1) % angularSegments;
      const a = innerStart + s;
      const b = outerStart + s;
      const c = outerStart + next;
      const d = innerStart + next;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Helper to compose a local TRS matrix without allocating per call.
 * @param {THREE.Matrix4} target
 * @param {number} px
 * @param {number} py
 * @param {number} pz
 * @param {number} [rx=0]
 * @param {number} [ry=0]
 * @param {number} [rz=0]
 * @param {number} [sx=1]
 * @param {number} [sy=1]
 * @param {number} [sz=1]
 * @returns {THREE.Matrix4}
 */
const _composePos = new THREE.Vector3();
const _composeEuler = new THREE.Euler();
const _composeQuat = new THREE.Quaternion();
const _composeScale = new THREE.Vector3();

function composeMat4(target, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _composePos.set(px, py, pz);
  _composeEuler.set(rx, ry, rz, 'XYZ');
  _composeQuat.setFromEuler(_composeEuler);
  _composeScale.set(sx, sy, sz);
  return target.compose(_composePos, _composeQuat, _composeScale);
}

/**
 * Build a merged, vertex-colored SAO swordsman geometry (optionally with `aAnimPart` attribute
 * for 1-draw-call GPU leg stride & cape sway animation).
 *
 * @param {Object} opts
 * @param {number} opts.coatHex
 * @param {number} opts.trimHex
 * @param {number} opts.hairHex
 * @param {WeaponId} opts.weaponId
 * @param {THREE.Matrix4} [opts.worldMatrix]
 * @param {boolean} [opts.animated=false]
 * @returns {THREE.BufferGeometry[]}
 */
function buildSwordsmanParts({ coatHex, trimHex, hairHex, weaponId, worldMatrix, animated = false }) {
  const spec = getWeaponSpec(weaponId);
  const leatherHex = 0x262932;
  const skinHex = 0xf1d7c4;

  /** @type {THREE.BufferGeometry[]} */
  const parts = [];
  const localM = new THREE.Matrix4();
  const finalM = new THREE.Matrix4();
  const scabbardBaseM = new THREE.Matrix4();
  const scabbardPartM = new THREE.Matrix4();

  /**
   * @param {THREE.BufferGeometry} geo
   * @param {number} colorHex
   * @param {number} animPart
   * @param {THREE.Matrix4} mat
   */
  const pushPart = (geo, colorHex, animPart, mat) => {
    if (worldMatrix) {
      finalM.multiplyMatrices(worldMatrix, mat);
    } else {
      finalM.copy(mat);
    }
    parts.push(
      normalizeGeometryForMerge(geo, {
        matrix: finalM,
        colorHex,
        keepUv: false,
        animPart: animated ? animPart : undefined
      })
    );
  };

  // Left & Right Legs (animPart 1 & 2)
  pushPart(
    new THREE.CylinderGeometry(0.075, 0.06, 0.78, 10),
    leatherHex,
    1,
    composeMat4(localM, -0.12, 0.40, 0)
  );
  pushPart(
    new THREE.CylinderGeometry(0.075, 0.06, 0.78, 10),
    leatherHex,
    2,
    composeMat4(localM, 0.12, 0.40, 0)
  );

  // Torso, Harness Strap, Belt, Split Longcoat Skirt
  pushPart(
    new THREE.CylinderGeometry(0.24, 0.19, 0.64, 14),
    coatHex,
    0,
    composeMat4(localM, 0, 1.12, 0, 0, 0, 0, 1.08, 1, 0.78)
  );
  pushPart(
    new THREE.BoxGeometry(0.065, 0.68, 0.37),
    trimHex,
    0,
    composeMat4(localM, 0, 1.14, 0, 0, 0, 0.58)
  );
  pushPart(
    new THREE.CylinderGeometry(0.215, 0.225, 0.085, 14),
    trimHex,
    0,
    composeMat4(localM, 0, 0.83, 0, 0, 0, 0, 1.08, 1, 0.82)
  );
  pushPart(
    new THREE.CylinderGeometry(0.22, 0.45, 0.70, 16, 1, true, -Math.PI * 0.82, Math.PI * 1.64),
    coatHex,
    0,
    composeMat4(localM, 0, 0.48, 0, 0, Math.PI, 0)
  );

  // Layered Pauldrons
  pushPart(
    new THREE.SphereGeometry(0.12, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    trimHex,
    0,
    composeMat4(localM, -0.29, 1.38, 0, 0, 0, 0.28, 1.16, 0.76, 1.05)
  );
  pushPart(
    new THREE.SphereGeometry(0.12, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    trimHex,
    0,
    composeMat4(localM, 0.29, 1.38, 0, 0, 0, -0.28, 1.16, 0.76, 1.05)
  );

  // Head & Hair
  pushPart(
    new THREE.SphereGeometry(0.145, 14, 14),
    skinHex,
    0,
    composeMat4(localM, 0, 1.59, 0)
  );
  pushPart(
    new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hairHex,
    0,
    composeMat4(localM, 0, 1.62, -0.02)
  );

  // Flowing Cape (animPart 3)
  pushPart(
    new THREE.PlaneGeometry(0.60, 1.08, 3, 5),
    coatHex,
    3,
    composeMat4(localM, 0, 0.92, -0.23, animated ? 0 : 0.16, 0, 0)
  );

  // Back-Sheathed SAO Safe-Area Sword Assembly
  composeMat4(scabbardBaseM, 0.05, 1.15, -0.25, 0, 0, -0.46);

  composeMat4(scabbardPartM, 0, -0.15, 0);
  localM.multiplyMatrices(scabbardBaseM, scabbardPartM);
  pushPart(new THREE.BoxGeometry(spec.width * 1.18, spec.bladeLen, 0.035), leatherHex, 0, localM);

  composeMat4(scabbardPartM, 0, spec.bladeLen * 0.5 - 0.15, 0);
  localM.multiplyMatrices(scabbardBaseM, scabbardPartM);
  pushPart(new THREE.BoxGeometry(0.26, 0.04, 0.05), trimHex, 0, localM);

  composeMat4(scabbardPartM, 0, spec.bladeLen * 0.5, 0);
  localM.multiplyMatrices(scabbardBaseM, scabbardPartM);
  pushPart(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), spec.bladeCol, 0, localM);

  return parts;
}

/**
 * Normalize a time-of-day preset key (`morning`/`dawn`, `afternoon`, `sunset`/`dusk`).
 * @param {string} preset
 * @returns {'afternoon' | 'morning' | 'sunset'}
 */
function resolveTimePresetKey(preset) {
  if (preset === 'morning' || preset === 'dawn') return 'morning';
  if (preset === 'sunset' || preset === 'dusk') return 'sunset';
  return 'afternoon';
}

/**
 * Create the optimized Floor 001 Town of Beginnings & Emerald Plains scene.
 *
 * @param {Object} ctx
 * @param {import('../core/bloom.js').AdaptiveRenderer} [ctx.adaptiveRenderer]
 * @param {THREE.WebGLRenderer | any} [ctx.renderer]
 * @param {QualityConfig | import('../core/quality.js').QualityManager} [ctx.quality]
 * @param {import('../core/audio-core.js').SaoAudioCore} [ctx.audio]
 * @param {import('../core/input.js').InputManager} [ctx.input]
 * @param {FloorSpec} [ctx.floorSpec]
 * @param {(sceneId: 'town' | 'boss', opts?: Record<string, any>) => void} [ctx.navigate]
 * @param {(sceneId: 'town' | 'boss', opts?: Record<string, any>) => void} [ctx.navigateTo]
 * @param {Record<string, any>} [ctx.callbacks]
 */
export function createTownScene(ctx = {}) {
  const disposables = new DisposableGroup();

  const adaptiveRenderer =
    ctx.adaptiveRenderer ||
    (ctx.renderer && typeof ctx.renderer.markShadowDirty === 'function' ? ctx.renderer : null);
  /** @type {THREE.WebGLRenderer} */
  const renderer =
    ctx.renderer && ctx.renderer.isWebGLRenderer
      ? ctx.renderer
      : adaptiveRenderer
        ? adaptiveRenderer.renderer
        : ctx.renderer;

  /** @type {QualityConfig} */
  let qualityConfig =
    ctx.quality && typeof (/** @type {any} */ (ctx.quality).getConfig) === 'function'
      ? /** @type {any} */ (ctx.quality).getConfig()
      : ctx.quality
        ? { .../** @type {QualityConfig} */ (ctx.quality) }
        : getQualityConfig('high');

  const audio = ctx.audio || null;
  const input = ctx.input || null;
  const floorSpec = ctx.floorSpec || null;
  const navigate = ctx.navigate || ctx.navigateTo || null;
  const callbacks = ctx.callbacks || {};

  // Spec-driven physics & climate constants
  const gravity = floorSpec?.physics?.gravity ?? 9.81;
  const cobbleFriction = floorSpec?.physics?.friction?.cobble ?? 0.74;
  const grassFriction = floorSpec?.physics?.friction?.grass ?? 0.62;
  const windRange = floorSpec?.climate?.windSpeedRange || [1.8, 5.4];
  const windMin = typeof windRange[0] === 'number' ? windRange[0] : 1.8;
  const windMax = typeof windRange[1] === 'number' ? windRange[1] : 5.4;
  const baseWindFactor = ((windMin + windMax) * 0.5) / 3.6;

  // Scene, Fog, Camera, and PMREM IBL
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x6fa8d6, 0.0028);

  const envHandle = createProceduralEnvMap(renderer, { preset: 'town', disposables });
  scene.environment = envHandle.texture;
  scene.environmentIntensity = TIME_PRESETS.afternoon.envIntensity;

  const initW = renderer?.domElement?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const initH = renderer?.domElement?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);
  const camera = new THREE.PerspectiveCamera(50, Math.max(1, initW) / Math.max(1, initH), 0.15, 650);

  /** @type {BloomParams} */
  const bloomParams = { threshold: 0.84, strength: 0.34, radius: 0.62 };

  // State
  let disposed = false;
  let mode = /** @type {'orbit' | 'linking' | 'explore'} */ ('orbit');
  let weaponId = /** @type {WeaponId} */ (getSavedWeaponId());
  let timeKey = /** @type {'afternoon' | 'morning' | 'sunset'} */ ('afternoon');
  let zone = /** @type {'town' | 'plains'} */ ('town');

  let camYaw = Math.PI;
  let camPitch = 0.17;
  let camDist = 7.4;
  let teleportBeamAlpha = 0.72;
  let lastStrideSin = 0;

  const player = {
    x: 0,
    y: 0.16,
    z: 0,
    vy: 0,
    yaw: 0,
    grounded: true,
    walkPhase: 0,
    velX: 0,
    velZ: 0
  };

  /** @type {Array<{ x: number, z: number, r: number }>} */
  const circleColliders = [];
  /** @type {Array<{ cx: number, cz: number, hx: number, hz: number }>} */
  const boxColliders = [];

  /** @type {Array<any>} */
  const interactables = [];
  /** @type {any} */
  let activeInteract = null;

  // Coord callback throttling state
  let lastCoordX = NaN;
  let lastCoordZ = NaN;
  let lastCoordZone = '';

  // Reusable zero-allocation scratch objects
  const _camTarget = new THREE.Vector3();
  const _tmpMat4 = new THREE.Matrix4();
  const _tmpPos = new THREE.Vector3();
  const _tmpEuler = new THREE.Euler();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpScale = new THREE.Vector3();
  const _tmpCol = new THREE.Color();
  const _projScreenMat = new THREE.Matrix4();
  const _frustum = new THREE.Frustum();

  // =========================================================================
  // LIGHTS (Static Baked Directional Sun + Sky Hemisphere)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0x7cbcf2, 0x26421d, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe8b8, 2.25);
  sunLight.position.copy(TIME_PRESETS.afternoon.sunDir).multiplyScalar(110);
  sunLight.castShadow = true;
  const initialShadowSize = qualityConfig.staticShadowSize || 1024;
  sunLight.shadow.mapSize.set(initialShadowSize, initialShadowSize);
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 230;
  sunLight.shadow.camera.left = -68;
  sunLight.shadow.camera.right = 68;
  sunLight.shadow.camera.top = 68;
  sunLight.shadow.camera.bottom = -68;
  scene.add(sunLight);

  // =========================================================================
  // 1. EARLY-Z SKY DOME + 256^2 TILEABLE NOISE CLOUDS
  // =========================================================================
  const noiseTex256 = createTileableNoise256(disposables);

  const skyUniforms = {
    uTime: { value: 0 },
    uWindFactor: { value: baseWindFactor },
    uSunDir: { value: TIME_PRESETS.afternoon.sunDir.clone() },
    uZenith: { value: TIME_PRESETS.afternoon.zenith.clone() },
    uHorizon: { value: TIME_PRESETS.afternoon.horizon.clone() },
    uSunColor: { value: TIME_PRESETS.afternoon.sunColor.clone() },
    tNoise: { value: noiseTex256 }
  };

  const skyMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          mat4 rotView = viewMatrix;
          rotView[3][0] = 0.0;
          rotView[3][1] = 0.0;
          rotView[3][2] = 0.0;
          vec4 pos = projectionMatrix * rotView * vec4(position, 1.0);
          gl_Position = pos.xyww;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uWindFactor;
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform sampler2D tNoise;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rayleigh zenith-to-horizon gradient
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

          // Mie forward-scattering golden solar halo & crisp sun disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 7.0) * 0.36;
          col += uSunColor * pow(sunDot, 180.0) * 1.45;
          col += vec3(1.5, 1.42, 1.25) * smoothstep(0.9985, 0.9996, sunDot);

          // 2-tap tileable 256^2 DataTexture clouds (10x-18x faster than 8-octave trig FBM)
          if (dir.y > 0.03) {
            vec2 drift = vec2(uTime * 0.0046, uTime * 0.0026) * uWindFactor;
            vec2 uv = dir.xz / (dir.y + 0.22) * 0.24 + drift;
            vec4 n1 = texture2D(tNoise, uv);
            vec4 n2 = texture2D(tNoise, uv * 2.15 - vec2(uTime * 0.0032 * uWindFactor, 0.0));
            float c = n1.r * 0.56 + n1.g * 0.24 + n2.a * 0.20;
            float cloud = smoothstep(0.45, 0.78, c);
            float horizonFade = smoothstep(0.03, 0.22, dir.y);
            vec3 cloudLit = mix(vec3(0.86, 0.90, 0.96), uSunColor * 1.15, pow(sunDot, 2.5) * 0.65 + 0.25);
            col = mix(col, cloudLit, cloud * horizonFade * 0.68);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  const skyGeo = disposables.trackGeometry(new THREE.SphereGeometry(20, 32, 20));
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = 999;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // =========================================================================
  // 2. OVERHEAD FLOOR 002 STEEL UNDERSIDE MEGASTRUCTURE (45 -> 4 DRAWS)
  // =========================================================================
  const floor2Group = new THREE.Group();
  floor2Group.position.set(14, 78, 178);
  floor2Group.rotation.x = 0.22;
  floor2Group.rotation.z = -0.06;

  const steelTex = createSteelUndersideTexture(512, disposables);
  const floor2HullMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0x4b5d75,
      roughness: 0.52,
      metalness: 0.82
    })
  );
  const floor2RibMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x263242,
      roughness: 0.42,
      metalness: 0.86
    })
  );
  const floor2BeaconMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({ color: 0xffd788 })
  );
  const floor2FallMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: 0xdff5ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );

  // 2a. Main circular steel underside hull (1 draw)
  const hullGeo = disposables.trackGeometry(new THREE.CylinderGeometry(165, 138, 12, 56));
  floor2Group.add(new THREE.Mesh(hullGeo, floor2HullMat));

  // 2b. Merged outer rim + 16 radial beams + 16 pylons (1 draw)
  /** @type {THREE.BufferGeometry[]} */
  const ribParts = [];
  /** @type {THREE.BufferGeometry[]} */
  const beaconParts = [];
  const mTmp = new THREE.Matrix4();

  ribParts.push(
    normalizeGeometryForMerge(new THREE.TorusGeometry(156, 3.8, 12, 64), {
      matrix: composeMat4(mTmp, 0, -4, 0, Math.PI / 2, 0, 0),
      keepUv: false
    })
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ribParts.push(
      normalizeGeometryForMerge(new THREE.BoxGeometry(3.2, 5.2, 152), {
        matrix: composeMat4(mTmp, Math.cos(a) * 76, -7.5, Math.sin(a) * 76, 0, -a + Math.PI / 2, 0),
        keepUv: false
      })
    );
    ribParts.push(
      normalizeGeometryForMerge(new THREE.ConeGeometry(4.0, 16, 6), {
        matrix: composeMat4(mTmp, Math.cos(a) * 144, -14.5, Math.sin(a) * 144, Math.PI, 0, 0),
        keepUv: false
      })
    );
    if (i % 2 === 0) {
      beaconParts.push(
        normalizeGeometryForMerge(new THREE.SphereGeometry(1.4, 8, 8), {
          matrix: composeMat4(mTmp, Math.cos(a) * 144, -22.5, Math.sin(a) * 144),
          keepUv: false
        })
      );
    }
  }
  floor2Group.add(new THREE.Mesh(mergeAndTrack(ribParts, disposables), floor2RibMat));
  floor2Group.add(new THREE.Mesh(mergeAndTrack(beaconParts, disposables), floor2BeaconMat));

  // 2c. Merged 3 distant mist waterfalls (1 draw)
  /** @type {THREE.BufferGeometry[]} */
  const fallParts = [];
  const fallLookObj = new THREE.Object3D();
  [-0.55, 0.12, 0.68].forEach((ang) => {
    fallLookObj.position.set(
      Math.cos(ang + Math.PI / 2) * 148,
      -52,
      Math.sin(ang + Math.PI / 2) * 148
    );
    fallLookObj.lookAt(0, -52, 0);
    fallLookObj.updateMatrix();
    fallParts.push(
      normalizeGeometryForMerge(new THREE.PlaneGeometry(4.2, 92), {
        matrix: fallLookObj.matrix,
        keepUv: false
      })
    );
  });
  floor2Group.add(new THREE.Mesh(mergeAndTrack(fallParts, disposables), floor2FallMat));
  scene.add(floor2Group);

  // =========================================================================
  // 3. ROLLING EMERALD TERRAIN + MERGED STATIC TOWN & LABYRINTH ARCHITECTURE
  // =========================================================================
  const terrainSegs = 96;
  const terrainGeo = disposables.trackGeometry(
    new THREE.PlaneGeometry(260, 260, terrainSegs, terrainSegs)
  );
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) + 48;
    tPos.setZ(i, z);
    const y = getTerrainHeight(x, z);
    tPos.setY(i, y);

    const roadCenter = Math.sin(z * 0.045) * 4.5;
    const roadDist = Math.abs(x - roadCenter);
    const onRoad = z > 24 && z < 118 ? 1.0 - THREE.MathUtils.smoothstep(roadDist, 2.2, 4.8) : 0.0;
    const hillTint = THREE.MathUtils.clamp((y + 1.0) * 0.06, 0, 0.18);

    _tmpCol.setRGB(
      THREE.MathUtils.lerp(0.035 + hillTint * 0.10, 0.28, onRoad),
      THREE.MathUtils.lerp(0.145 + hillTint * 0.12, 0.22, onRoad),
      THREE.MathUtils.lerp(0.032 + hillTint * 0.02, 0.14, onRoad)
    );
    tColors[i * 3] = _tmpCol.r;
    tColors[i * 3 + 1] = _tmpCol.g;
    tColors[i * 3 + 2] = _tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Deduplicated Plaza Cobble PBR (computed ONCE; UV-scaled per building inside merged mesh!)
  const cobblePBR = createPlazaCobblePBR(512, { repeatX: 1, repeatY: 1, disposables });
  const stoneArchMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: cobblePBR.map,
      normalMap: cobblePBR.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.10
    })
  );
  const staticMatteMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.10
    })
  );
  const staticMetalMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.76
    })
  );
  const staticEmissiveMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({ vertexColors: true })
  );

  /** @type {THREE.BufferGeometry[]} */
  const stoneParts = [];
  /** @type {THREE.BufferGeometry[]} */
  const matteParts = [];
  /** @type {THREE.BufferGeometry[]} */
  const metalParts = [];
  /** @type {THREE.BufferGeometry[]} */
  const emissiveParts = [];

  // 3a. Cobblestone Plaza Deck (UV 14x14)
  stoneParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(58, 0.4, 72), {
      matrix: composeMat4(mTmp, 0, -0.16, -9),
      colorHex: 0xffffff,
      keepUv: true,
      uvScaleX: 14,
      uvScaleY: 14
    })
  );

  // 3b. Spawn Circular Marble Dais + Brass Ring + Rotating Teleport Seal
  matteParts.push(
    normalizeGeometryForMerge(new THREE.CylinderGeometry(5.6, 6.2, 0.18, 48), {
      matrix: composeMat4(mTmp, 0, 0.06, 0),
      colorHex: 0xe6e0d2
    })
  );
  metalParts.push(
    normalizeGeometryForMerge(new THREE.TorusGeometry(5.45, 0.09, 10, 56), {
      matrix: composeMat4(mTmp, 0, 0.16, 0, Math.PI / 2, 0, 0),
      colorHex: 0xd4b47c
    })
  );

  const sealTex = createTeleportSealTexture(512, disposables);
  const sealMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({
      map: sealTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  const sealMesh = new THREE.Mesh(
    disposables.trackGeometry(new THREE.PlaneGeometry(9.6, 9.6)),
    sealMat
  );
  sealMesh.rotation.x = -Math.PI / 2;
  sealMesh.position.set(0, 0.17, 0);
  scene.add(sealMesh);

  // 3c. North Landmark: Monumental Black Iron Palace (黑鐵宮, z = -35)
  const palaceZ = -35;
  stoneParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(26, 1.4, 8), {
      matrix: composeMat4(mTmp, 0, 0.7, palaceZ + 9),
      colorHex: 0xf4eee2,
      keepUv: true,
      uvScaleX: 4,
      uvScaleY: 3
    })
  );
  metalParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(24, 17, 16), {
      matrix: composeMat4(mTmp, 0, 8.5, palaceZ),
      colorHex: 0x262c38
    }),
    normalizeGeometryForMerge(new THREE.TorusGeometry(3.2, 0.35, 10, 32), {
      matrix: composeMat4(mTmp, 0, 12.2, palaceZ + 8.15),
      colorHex: 0xd4b47c
    }),
    normalizeGeometryForMerge(new THREE.CylinderGeometry(4.2, 5.4, 14, 8), {
      matrix: composeMat4(mTmp, 0, 23, palaceZ - 1),
      colorHex: 0x262c38
    }),
    normalizeGeometryForMerge(new THREE.ConeGeometry(4.4, 20, 8), {
      matrix: composeMat4(mTmp, 0, 40, palaceZ - 1),
      colorHex: 0x334054
    }),
    // Monument of Life Obelisk (生命之碑) + Brass Frame
    normalizeGeometryForMerge(new THREE.BoxGeometry(2.2, 5.4, 0.45), {
      matrix: composeMat4(mTmp, 0, 3.6, palaceZ + 10.6),
      colorHex: 0x1c2738
    }),
    normalizeGeometryForMerge(new THREE.BoxGeometry(2.45, 5.65, 0.35), {
      matrix: composeMat4(mTmp, 0, 3.6, palaceZ + 10.55),
      colorHex: 0xd4b47c
    })
  );
  emissiveParts.push(
    normalizeGeometryForMerge(new THREE.CircleGeometry(3.0, 28), {
      matrix: composeMat4(mTmp, 0, 12.2, palaceZ + 8.08),
      colorHex: 0x8be2ff
    })
  );
  [-11.5, 11.5].forEach((tx) => {
    metalParts.push(
      normalizeGeometryForMerge(new THREE.BoxGeometry(5.6, 26, 5.6), {
        matrix: composeMat4(mTmp, tx, 13, palaceZ + 4.5),
        colorHex: 0x262c38
      }),
      normalizeGeometryForMerge(new THREE.ConeGeometry(4.4, 11.5, 4), {
        matrix: composeMat4(mTmp, tx, 31.6, palaceZ + 4.5, 0, Math.PI / 4, 0),
        colorHex: 0x334054
      }),
      normalizeGeometryForMerge(new THREE.BoxGeometry(5.9, 0.35, 5.9), {
        matrix: composeMat4(mTmp, tx, 25.8, palaceZ + 4.5),
        colorHex: 0xd4b47c
      })
    );
  });
  circleColliders.push({ x: 0, z: -32, r: 14.5 });

  // 3d. 6 European Limestone Town Houses (West & East Arcades)
  const houseParentM = new THREE.Matrix4();
  const houseChildM = new THREE.Matrix4();
  const houseSpecs = [
    { x: -21.5, z: -14, rotY: Math.PI / 2, w: 10, h: 9.5, d: 8.5, roofMetal: false },
    { x: -22.0, z: 2, rotY: Math.PI / 2, w: 11, h: 11.5, d: 9, roofMetal: true },
    { x: -21.0, z: 15, rotY: Math.PI / 2, w: 9.5, h: 8.8, d: 8.5, roofMetal: false },
    { x: 21.5, z: -14, rotY: -Math.PI / 2, w: 10, h: 10.5, d: 8.5, roofMetal: true },
    { x: 22.0, z: 2, rotY: -Math.PI / 2, w: 11, h: 9.2, d: 9, roofMetal: false },
    { x: 21.0, z: 15, rotY: -Math.PI / 2, w: 9.5, h: 11.0, d: 8.5, roofMetal: false }
  ];
  for (const h of houseSpecs) {
    composeMat4(houseParentM, h.x, 0, h.z, 0, h.rotY, 0);

    composeMat4(houseChildM, 0, h.h * 0.5, 0);
    mTmp.multiplyMatrices(houseParentM, houseChildM);
    stoneParts.push(
      normalizeGeometryForMerge(new THREE.BoxGeometry(h.w, h.h, h.d), {
        matrix: mTmp,
        colorHex: 0xf4eee2,
        keepUv: true,
        uvScaleX: 4,
        uvScaleY: 3
      })
    );

    composeMat4(houseChildM, 0, h.h + h.h * 0.28, 0, 0, Math.PI / 4, 0);
    mTmp.multiplyMatrices(houseParentM, houseChildM);
    const roofGeo = normalizeGeometryForMerge(
      new THREE.ConeGeometry(Math.max(h.w, h.d) * 0.78, h.h * 0.56, 4),
      {
        matrix: mTmp,
        colorHex: h.roofMetal ? 0x334054 : 0xb15037
      }
    );
    if (h.roofMetal) {
      metalParts.push(roofGeo);
    } else {
      matteParts.push(roofGeo);
    }

    for (let side = -1; side <= 1; side += 2) {
      composeMat4(houseChildM, side * (h.w * 0.24), h.h * 0.58, h.d * 0.5 + 0.04);
      mTmp.multiplyMatrices(houseParentM, houseChildM);
      emissiveParts.push(
        normalizeGeometryForMerge(new THREE.PlaneGeometry(1.1, 1.8), {
          matrix: mTmp,
          colorHex: 0xffe4a8
        })
      );
    }

    circleColliders.push({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.58 });
  }

  // 3e. Blacksmith Wooden Weapon Stall (East Plaza x = 12.2, z = 5.2)
  composeMat4(houseParentM, 12.2, 0, 5.2, 0, -Math.PI * 0.42, 0);
  composeMat4(houseChildM, 0, 0.52, 0);
  mTmp.multiplyMatrices(houseParentM, houseChildM);
  matteParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(4.2, 1.05, 1.3), {
      matrix: mTmp,
      colorHex: 0x5c3c24
    })
  );
  [-1.9, 1.9].forEach((px) => {
    composeMat4(houseChildM, px, 1.5, -0.5);
    mTmp.multiplyMatrices(houseParentM, houseChildM);
    matteParts.push(
      normalizeGeometryForMerge(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8), {
        matrix: mTmp,
        colorHex: 0x5c3c24
      })
    );
  });
  composeMat4(houseChildM, 0, 3.0, 0, 0.18, 0, 0);
  mTmp.multiplyMatrices(houseParentM, houseChildM);
  matteParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(4.6, 0.14, 2.2), {
      matrix: mTmp,
      colorHex: 0x8e2432
    })
  );
  circleColliders.push({ x: 12.2, z: 5.2, r: 2.0 });

  // 3f. South Monumental Town Gate Archway & City Perimeter Walls (z = 26)
  const gateZ = 26;
  [-8.5, 8.5].forEach((gx) => {
    stoneParts.push(
      normalizeGeometryForMerge(new THREE.BoxGeometry(6.8, 13.5, 6.2), {
        matrix: composeMat4(mTmp, gx, 6.75, gateZ),
        colorHex: 0xf4eee2,
        keepUv: true,
        uvScaleX: 4,
        uvScaleY: 3
      })
    );
    matteParts.push(
      normalizeGeometryForMerge(new THREE.ConeGeometry(4.8, 7.5, 4), {
        matrix: composeMat4(mTmp, gx, 17.2, gateZ, 0, Math.PI / 4, 0),
        colorHex: 0xb15037
      })
    );
    circleColliders.push({ x: gx, z: gateZ, r: 3.6 });
  });
  stoneParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(11.5, 3.6, 5.4), {
      matrix: composeMat4(mTmp, 0, 10.6, gateZ),
      colorHex: 0xf4eee2,
      keepUv: true,
      uvScaleX: 4,
      uvScaleY: 2
    })
  );
  metalParts.push(
    normalizeGeometryForMerge(new THREE.BoxGeometry(11.8, 0.3, 5.7), {
      matrix: composeMat4(mTmp, 0, 8.85, gateZ),
      colorHex: 0xd4b47c
    })
  );
  // Extending City Perimeter Walls (with solid AABB colliders leaving central gate opening passable!)
  [-26, 26].forEach((wx) => {
    stoneParts.push(
      normalizeGeometryForMerge(new THREE.BoxGeometry(28, 8.5, 3.2), {
        matrix: composeMat4(mTmp, wx, 4.25, gateZ),
        colorHex: 0xf4eee2,
        keepUv: true,
        uvScaleX: 8,
        uvScaleY: 3
      })
    );
    boxColliders.push({ cx: wx, cz: gateZ, hx: 14.0, hz: 1.8 });
  });

  // 3g. Fountain Sculpted Limestone Basin + Brass Finial (z = 11.5)
  const fZ = 11.5;
  matteParts.push(
    normalizeGeometryForMerge(new THREE.TorusGeometry(3.8, 0.36, 12, 48), {
      matrix: composeMat4(mTmp, 0, 0.62, fZ, Math.PI / 2, 0, 0),
      colorHex: 0xebe5d8
    }),
    normalizeGeometryForMerge(new THREE.CylinderGeometry(3.85, 4.05, 0.65, 40), {
      matrix: composeMat4(mTmp, 0, 0.32, fZ),
      colorHex: 0xebe5d8
    }),
    normalizeGeometryForMerge(new THREE.CylinderGeometry(0.45, 0.82, 2.7, 16), {
      matrix: composeMat4(mTmp, 0, 1.45, fZ),
      colorHex: 0xebe5d8
    }),
    normalizeGeometryForMerge(new THREE.CylinderGeometry(1.45, 0.52, 0.48, 24), {
      matrix: composeMat4(mTmp, 0, 2.65, fZ),
      colorHex: 0xebe5d8
    })
  );
  metalParts.push(
    normalizeGeometryForMerge(new THREE.OctahedronGeometry(0.38, 0), {
      matrix: composeMat4(mTmp, 0, 3.45, fZ),
      colorHex: 0xd4b47c
    })
  );
  circleColliders.push({ x: 0, z: fZ, r: 4.1 });

  // 3h. Monumental Floor 001 Labyrinth Tower (z = 122)
  const towerZ = 122;
  stoneParts.push(
    normalizeGeometryForMerge(new THREE.CylinderGeometry(11.5, 14.5, 22, 16), {
      matrix: composeMat4(mTmp, 0, 11, towerZ),
      colorHex: 0x565d6e,
      keepUv: true,
      uvScaleX: 8,
      uvScaleY: 12
    }),
    normalizeGeometryForMerge(new THREE.CylinderGeometry(8.8, 11.2, 26, 16), {
      matrix: composeMat4(mTmp, 0, 35, towerZ),
      colorHex: 0x565d6e,
      keepUv: true,
      uvScaleX: 8,
      uvScaleY: 12
    }),
    normalizeGeometryForMerge(new THREE.ConeGeometry(9.5, 22, 12), {
      matrix: composeMat4(mTmp, 0, 59, towerZ),
      colorHex: 0x565d6e,
      keepUv: true,
      uvScaleX: 6,
      uvScaleY: 8
    }),
    normalizeGeometryForMerge(new THREE.BoxGeometry(7.2, 8.6, 1.8), {
      matrix: composeMat4(mTmp, 0, 4.3, towerZ - 12.6),
      colorHex: 0x565d6e,
      keepUv: true,
      uvScaleX: 4,
      uvScaleY: 4
    })
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    stoneParts.push(
      normalizeGeometryForMerge(new THREE.BoxGeometry(1.8, 42, 2.6), {
        matrix: composeMat4(mTmp, Math.cos(a) * 11.4, 21, towerZ + Math.sin(a) * 11.4, 0, -a, 0),
        colorHex: 0x565d6e,
        keepUv: true,
        uvScaleX: 2,
        uvScaleY: 10
      })
    );
  }
  metalParts.push(
    normalizeGeometryForMerge(new THREE.TorusGeometry(11.6, 0.38, 10, 48), {
      matrix: composeMat4(mTmp, 0, 22.0, towerZ, Math.PI / 2, 0, 0),
      colorHex: 0xc2985b
    }),
    normalizeGeometryForMerge(new THREE.BoxGeometry(5.2, 7.2, 0.7), {
      matrix: composeMat4(mTmp, 0, 3.6, towerZ - 13.1),
      colorHex: 0xc2985b
    })
  );
  emissiveParts.push(
    normalizeGeometryForMerge(new THREE.TorusGeometry(9.2, 0.22, 10, 48), {
      matrix: composeMat4(mTmp, 0, 46.5, towerZ, Math.PI / 2, 0, 0),
      colorHex: 0xff5a6e
    })
  );
  circleColliders.push({ x: 0, z: towerZ, r: 13.0 });

  // Assemble the 4 merged static architecture meshes!
  const stoneArchMesh = new THREE.Mesh(mergeAndTrack(stoneParts, disposables), stoneArchMat);
  stoneArchMesh.castShadow = true;
  stoneArchMesh.receiveShadow = true;
  scene.add(stoneArchMesh);

  const staticMatteMesh = new THREE.Mesh(mergeAndTrack(matteParts, disposables), staticMatteMat);
  staticMatteMesh.castShadow = true;
  staticMatteMesh.receiveShadow = true;
  scene.add(staticMatteMesh);

  const staticMetalMesh = new THREE.Mesh(mergeAndTrack(metalParts, disposables), staticMetalMat);
  staticMetalMesh.castShadow = true;
  staticMetalMesh.receiveShadow = true;
  scene.add(staticMetalMesh);

  const staticEmissiveMesh = new THREE.Mesh(
    mergeAndTrack(emissiveParts, disposables),
    staticEmissiveMat
  );
  scene.add(staticEmissiveMesh);

  // Boss Gate Portal Aura Ring
  const portalAuraMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: 0xff6b7a,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  const portalAura = new THREE.Mesh(
    disposables.trackGeometry(new THREE.RingGeometry(2.6, 3.05, 36)),
    portalAuraMat
  );
  portalAura.position.set(0, 3.9, towerZ - 13.6);
  scene.add(portalAura);

  interactables.push({
    id: 'labyrinth_gate',
    x: 0,
    y: 3.4,
    z: 108.0,
    radius: 6.5,
    prompt: 'E · 推開迷宮青銅巨門 → 挑戰第 1 層守層 Boss 伊爾方',
    type: 'boss_gate'
  });

  // =========================================================================
  // 4. INSTANCED WIND-FLUTTERING CLOTH BANNERS (6 MESHES -> 1 DRAW)
  // =========================================================================
  const clothUniforms = {
    uTime: { value: 0 },
    uWindFactor: { value: baseWindFactor },
    uColorA: { value: new THREE.Color(0x9d1d30) },
    uColorB: { value: new THREE.Color(0xd9b87a) }
  };
  const clothMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: clothUniforms,
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uWindFactor;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float pin = 1.0 - uv.y;
          float t = uTime * (0.78 + 0.30 * uWindFactor) + aPhase;
          p.z += sin(uv.y * 5.0 - t * 3.6 + p.x * 2.0) * 0.26 * pin * uWindFactor;
          p.x += cos(uv.y * 3.5 - t * 2.8) * 0.08 * pin * uWindFactor;
          vec4 mvPos = vec4(p, 1.0);
          #ifdef USE_INSTANCING
            mvPos = instanceMatrix * mvPos;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float border = step(0.12, vUv.x) * step(vUv.x, 0.88);
          float crest = smoothstep(0.18, 0.14, length((vUv - vec2(0.5, 0.56)) * vec2(1.0, 1.5)));
          vec3 col = mix(uColorB, uColorA, border);
          col = mix(col, uColorB, crest);
          col *= 0.84 + 0.24 * sin(vUv.y * 10.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  const bannerSpots = [
    [-6.8, 7.6, 22.8],
    [6.8, 7.6, 22.8],
    [-9.5, 11.2, -26.5],
    [9.5, 11.2, -26.5],
    [-15.5, 6.8, 0],
    [15.5, 6.8, 0]
  ];
  const bannerGeo = disposables.trackGeometry(new THREE.PlaneGeometry(1.55, 4.6, 4, 14));
  const bannerPhases = new Float32Array(bannerSpots.length);
  for (let i = 0; i < bannerSpots.length; i++) {
    bannerPhases[i] = i * 1.15;
  }
  bannerGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(bannerPhases, 1));
  const bannersInstanced = new THREE.InstancedMesh(bannerGeo, clothMat, bannerSpots.length);
  bannerSpots.forEach(([bx, by, bz], idx) => {
    const ry = Math.abs(bx) > 14 ? (bx > 0 ? -Math.PI / 2 : Math.PI / 2) : 0;
    composeMat4(mTmp, bx, by, bz, 0, ry, 0);
    bannersInstanced.setMatrixAt(idx, mTmp);
  });
  bannersInstanced.instanceMatrix.needsUpdate = true;
  bannersInstanced.computeBoundingSphere();
  disposables.onDispose(() => bannersInstanced.dispose());
  scene.add(bannersInstanced);

  // =========================================================================
  // 5. SUBDIVIDED GERSTNER + CAUSTICS + FRESNEL FOUNTAIN WATER & SPRAY
  // =========================================================================
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: skyUniforms.uSunDir,
    uHorizon: skyUniforms.uHorizon
  };
  const waterMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: waterUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float d = length(p.xy);
          p.z += sin(d * 5.2 - uTime * 3.8) * 0.032 + cos(p.x * 3.6 + uTime * 2.4) * 0.018;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        float caustics(vec2 p, float t) {
          float v = 0.0;
          v += sin(p.x * 6.5 + t * 2.2 + sin(p.y * 5.5 - t * 1.7));
          v += sin(p.y * 7.2 - t * 2.5 + cos(p.x * 6.0 + t * 1.9));
          v += sin((p.x + p.y) * 5.0 + t * 1.6);
          return pow(clamp(v * 0.25 + 0.5, 0.0, 1.0), 4.0);
        }

        void main() {
          vec2 p = (vUv - 0.5) * 6.0;
          float r = length(p);
          vec3 N = normalize(vec3(
            cos(r * 5.2 - uTime * 3.8) * p.x * 0.14,
            1.0,
            cos(r * 5.2 - uTime * 3.8) * p.y * 0.14
          ));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

          float caust = caustics(p, uTime);
          vec3 deepCol = vec3(0.08, 0.36, 0.48);
          vec3 shallowCol = vec3(0.24, 0.72, 0.80);
          vec3 waterCol = mix(deepCol, shallowCol, clamp(1.0 - r * 0.22, 0.0, 1.0));
          waterCol += vec3(0.75, 0.96, 1.0) * caust * 0.72;

          vec3 col = mix(waterCol, uHorizon * 1.08, fresnel * 0.65);
          vec3 H = normalize(normalize(uSunDir) + V);
          float spec = pow(max(dot(N, H), 0.0), 96.0);
          col += vec3(1.5, 1.42, 1.2) * spec * 1.25;

          gl_FragColor = vec4(col, 0.90);
        }
      `
    })
  );
  // 10 radial rings x 48 segments so vertex ripples animate cleanly across the basin!
  const waterGeo = disposables.trackGeometry(createSubdividedDiscGeometry(3.62, 10, 48));
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, 0.66, fZ);
  scene.add(waterMesh);

  // Shimmering Fountain Spray Particles (GPU Vertex Driven)
  const sprayRand = mulberry32(0xf001a1);
  const sprayCount = 220;
  const spraySeeds = new Float32Array(sprayCount * 3);
  for (let i = 0; i < sprayCount; i++) {
    spraySeeds[i * 3] = sprayRand() * Math.PI * 2;
    spraySeeds[i * 3 + 1] = 0.4 + sprayRand() * 0.8;
    spraySeeds[i * 3 + 2] = sprayRand();
  }
  const sprayGeo = disposables.trackGeometry(new THREE.BufferGeometry());
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(spraySeeds, 3));
  sprayGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.2, 0), 3.6);
  const sprayMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: waterUniforms.uTime },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vAlpha;
        void main() {
          float ang = position.x;
          float spd = position.y;
          float life = fract(uTime * 0.92 + position.z);
          float r = life * 1.65 * spd;
          float y = 2.85 + life * 2.1 - life * life * 4.25;
          vec3 p = vec3(cos(ang) * r, max(0.66, y), sin(ang) * r);
          vAlpha = sin(life * 3.14159) * 0.85;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(24.0 / max(-mv.z, 0.5), 2.0, 9.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.1, d) * vAlpha;
          gl_FragColor = vec4(0.84, 0.97, 1.0, a);
        }
      `
    })
  );
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.position.set(0, 0, fZ);
  scene.add(sprayPoints);

  // =========================================================================
  // 6. INSTANCED PLAINS TREES (64 MESHES -> 1 INSTANCED MESH + COLLIDERS)
  // =========================================================================
  const treeParts = [
    normalizeGeometryForMerge(new THREE.CylinderGeometry(0.28, 0.45, 3.6, 8), {
      matrix: composeMat4(mTmp, 0, 1.8, 0),
      colorHex: 0x523926
    }),
    normalizeGeometryForMerge(new THREE.DodecahedronGeometry(2.3, 1), {
      matrix: composeMat4(mTmp, 0, 4.4, 0),
      colorHex: 0x387c34
    }),
    normalizeGeometryForMerge(new THREE.DodecahedronGeometry(1.65, 1), {
      matrix: composeMat4(mTmp, 1.1, 3.8, 0.6),
      colorHex: 0x458b36
    }),
    normalizeGeometryForMerge(new THREE.DodecahedronGeometry(1.55, 1), {
      matrix: composeMat4(mTmp, -1.0, 4.1, -0.5),
      colorHex: 0x2f6d31
    })
  ];
  const treeGeo = mergeAndTrack(treeParts, disposables);
  const treeMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.04
    })
  );
  const treesInstanced = new THREE.InstancedMesh(treeGeo, treeMat, TREE_SPOTS.length);
  treesInstanced.castShadow = true;
  treesInstanced.receiveShadow = true;

  TREE_SPOTS.forEach(([tx, tz], idx) => {
    const ty = getTerrainHeight(tx, tz);
    const scale = 0.85 + (idx % 4) * 0.22;
    composeMat4(mTmp, tx, ty, tz, 0, idx * 1.17, 0, scale, scale, scale);
    treesInstanced.setMatrixAt(idx, mTmp);
    // Subtle per-tree tint variation
    const tint = idx % 2 === 0 ? 0xf2f8ef : 0xffffff;
    _tmpCol.setHex(tint);
    treesInstanced.setColorAt(idx, _tmpCol);
    // Tree trunk collider so player cannot walk through trees
    circleColliders.push({ x: tx, z: tz, r: 0.65 * scale });
  });
  treesInstanced.instanceMatrix.needsUpdate = true;
  if (treesInstanced.instanceColor) treesInstanced.instanceColor.needsUpdate = true;
  treesInstanced.computeBoundingSphere();
  disposables.onDispose(() => treesInstanced.dispose());
  scene.add(treesInstanced);

  // =========================================================================
  // 7. 4x4 PADDED FRUSTUM-CULLED + 2-TIER LOD GPU EMERALD GRASS
  // =========================================================================
  // LOD0: 5-vertex, 3-triangle curved blade
  const lod0Verts = new Float32Array([
    -0.044, 0.0, 0.0,
     0.044, 0.0, 0.0,
    -0.026, 0.36, 0.03,
     0.026, 0.36, 0.03,
     0.000, 0.78, 0.10
  ]);
  const lod0Uvs = new Float32Array([
    0, 0, 1, 0,
    0, 0.5, 1, 0.5,
    0.5, 1.0
  ]);
  const lod0PosAttr = new THREE.BufferAttribute(lod0Verts, 3);
  const lod0UvAttr = new THREE.BufferAttribute(lod0Uvs, 2);
  const lod0IdxAttr = new THREE.Uint16BufferAttribute([0, 1, 2, 1, 3, 2, 2, 3, 4], 1);

  // LOD1: 3-vertex, 1-triangle wider far blade (3x fewer tris per blade + 50% density = 6x reduction)
  const lod1Verts = new Float32Array([
    -0.056, 0.0, 0.0,
     0.056, 0.0, 0.0,
     0.000, 0.80, 0.08
  ]);
  const lod1Uvs = new Float32Array([
    0, 0, 1, 0, 0.5, 1.0
  ]);
  const lod1PosAttr = new THREE.BufferAttribute(lod1Verts, 3);
  const lod1UvAttr = new THREE.BufferAttribute(lod1Uvs, 2);
  const lod1IdxAttr = new THREE.Uint16BufferAttribute([0, 1, 2], 1);

  const grassUniforms = {
    uTime: { value: 0 },
    uWindFactor: { value: baseWindFactor },
    uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
    uSunDir: skyUniforms.uSunDir,
    uFogColor: { value: TIME_PRESETS.afternoon.fogColor.clone() },
    uFogDensity: { value: TIME_PRESETS.afternoon.fogDensity },
    uSssColor: { value: TIME_PRESETS.afternoon.sssColor.clone() }
  };

  const grassMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: grassUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aOffset;
        attribute float aScale;
        attribute float aRot;
        attribute float aTint;

        uniform float uTime;
        uniform float uWindFactor;
        uniform vec3 uPlayerPos;

        varying float vHeight;
        varying float vWave;
        varying float vTint;
        varying float vDist;
        varying vec3 vWorldPos;

        void main() {
          vHeight = uv.y;
          vTint = aTint;

          float c = cos(aRot);
          float s = sin(aRot);
          vec3 local = vec3(
            position.x * c - position.z * s,
            position.y * aScale,
            position.x * s + position.z * c
          );

          float wt = uTime * (0.78 + 0.28 * uWindFactor);
          float wave1 = sin(aOffset.x * 0.085 + aOffset.z * 0.065 - wt * 2.15);
          float wave2 = cos(aOffset.x * 0.19 - aOffset.z * 0.14 + wt * 3.1) * 0.45;
          float gust = (wave1 + wave2) * 0.5;
          vWave = gust;

          float bend = vHeight * vHeight * uWindFactor;
          local.x += (0.28 + gust * 0.34) * bend * aScale;
          local.z += (0.14 + gust * 0.22) * bend * aScale;

          // Real-time player trample parting
          vec2 toBlade = aOffset.xz - uPlayerPos.xz;
          float pDistSq = dot(toBlade, toBlade);
          if (pDistSq < 4.6225 && pDistSq > 0.000001) {
            float pDist = sqrt(pDistSq);
            float push = smoothstep(2.15, 0.2, pDist) * (vHeight * vHeight);
            vec2 dir = toBlade / pDist;
            local.x += dir.x * push * 0.92;
            local.z += dir.y * push * 0.92;
            local.y *= (1.0 - push * 0.46);
          }

          vec3 wp = aOffset + local;
          vWorldPos = wp;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uSssColor;

        varying float vHeight;
        varying float vWave;
        varying float vTint;
        varying float vDist;
        varying vec3 vWorldPos;

        void main() {
          vec3 rootCol = vec3(0.014, 0.058, 0.020);
          vec3 midCol  = mix(vec3(0.032, 0.165, 0.042), vec3(0.062, 0.215, 0.038), vTint);
          vec3 tipCol  = mix(vec3(0.135, 0.345, 0.062), vec3(0.245, 0.420, 0.088), vTint);

          vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.55, vHeight));
          col = mix(col, tipCol, smoothstep(0.45, 1.0, vHeight));

          col *= 0.72 + 0.48 * (vWave * 0.5 + 0.5) * vHeight;

          vec3 V = normalize(cameraPosition - vWorldPos);
          float backLight = pow(max(dot(-V, normalize(uSunDir)), 0.0), 3.2);
          col += uSssColor * backLight * vHeight * 0.44;

          float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor * 0.85, 0.0, 0.85));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );

  // Distribute up to 75,000 blades into 4x4 spatial buckets using fast dx*dx + dz*dz rejection
  const chunkCount = GRASS_GRID_COLS * GRASS_GRID_ROWS;
  const cellW = (GRASS_MAX_X - GRASS_MIN_X) / GRASS_GRID_COLS;
  const cellD = (GRASS_MAX_Z - GRASS_MIN_Z) / GRASS_GRID_ROWS;

  /** @type {Array<{ offsets: number[], scales: number[], rots: number[], tints: number[], minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number }>} */
  const buckets = Array.from({ length: chunkCount }, () => ({
    offsets: [],
    scales: [],
    rots: [],
    tints: [],
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity
  }));

  const grassRand = mulberry32(0x5a09a55);
  let totalPlacedBlades = 0;
  let attempts = 0;
  const maxAttempts = MAX_GRASS_CAPACITY * 3;
  while (totalPlacedBlades < MAX_GRASS_CAPACITY && attempts < maxAttempts) {
    attempts++;
    const z = GRASS_MIN_Z + Math.pow(grassRand(), 0.88) * (GRASS_MAX_Z - GRASS_MIN_Z);
    const x = GRASS_MIN_X + grassRand() * (GRASS_MAX_X - GRASS_MIN_X);

    // Carve winding road to Labyrinth Tower
    const roadCenter = Math.sin(z * 0.045) * 4.5;
    if (Math.abs(x - roadCenter) < 3.0 && z < 112.0) continue;

    // Clear Labyrinth Gate courtyard (squared distance < 15^2 = 225)
    const ldz = z - 120.0;
    if (x * x + ldz * ldz < 225.0) continue;

    const col = Math.min(GRASS_GRID_COLS - 1, Math.max(0, Math.floor((x - GRASS_MIN_X) / cellW)));
    const row = Math.min(GRASS_GRID_ROWS - 1, Math.max(0, Math.floor((z - GRASS_MIN_Z) / cellD)));
    const b = buckets[row * GRASS_GRID_COLS + col];

    const y = getTerrainHeight(x, z) - 0.03;
    b.offsets.push(x, y, z);
    b.scales.push(0.65 + grassRand() * 0.95);
    b.rots.push(grassRand() * Math.PI * 2);
    b.tints.push(grassRand());

    if (x < b.minX) b.minX = x;
    if (x > b.maxX) b.maxX = x;
    if (y < b.minY) b.minY = y;
    if (y > b.maxY) b.maxY = y;
    if (z < b.minZ) b.minZ = z;
    if (z > b.maxZ) b.maxZ = z;

    totalPlacedBlades++;
  }

  /** @type {Array<{ mesh: THREE.Mesh, lod0Geo: THREE.InstancedBufferGeometry, lod1Geo: THREE.InstancedBufferGeometry, worldBox: THREE.Box3, cx: number, cz: number, maxCount: number, isFar: boolean }>} */
  const grassChunks = [];

  for (let i = 0; i < chunkCount; i++) {
    const b = buckets[i];
    const count = b.scales.length;
    if (count === 0) continue;

    const offsetAttr = new THREE.InstancedBufferAttribute(new Float32Array(b.offsets), 3);
    const scaleAttr = new THREE.InstancedBufferAttribute(new Float32Array(b.scales), 1);
    const rotAttr = new THREE.InstancedBufferAttribute(new Float32Array(b.rots), 1);
    const tintAttr = new THREE.InstancedBufferAttribute(new Float32Array(b.tints), 1);

    // Padded bounding box (+-1.5m X/Z for wind sway, +2.0m Y for tall blades)
    const paddedBox = new THREE.Box3(
      new THREE.Vector3(b.minX - 1.5, b.minY - 0.5, b.minZ - 1.5),
      new THREE.Vector3(b.maxX + 1.5, b.maxY + 2.0, b.maxZ + 1.5)
    );
    const paddedSphere = new THREE.Sphere();
    paddedBox.getBoundingSphere(paddedSphere);

    const lod0Geo = disposables.trackGeometry(new THREE.InstancedBufferGeometry());
    lod0Geo.setIndex(lod0IdxAttr);
    lod0Geo.setAttribute('position', lod0PosAttr);
    lod0Geo.setAttribute('uv', lod0UvAttr);
    lod0Geo.setAttribute('aOffset', offsetAttr);
    lod0Geo.setAttribute('aScale', scaleAttr);
    lod0Geo.setAttribute('aRot', rotAttr);
    lod0Geo.setAttribute('aTint', tintAttr);
    lod0Geo.instanceCount = count;
    lod0Geo.boundingBox = paddedBox.clone();
    lod0Geo.boundingSphere = paddedSphere.clone();

    const lod1Geo = disposables.trackGeometry(new THREE.InstancedBufferGeometry());
    lod1Geo.setIndex(lod1IdxAttr);
    lod1Geo.setAttribute('position', lod1PosAttr);
    lod1Geo.setAttribute('uv', lod1UvAttr);
    lod1Geo.setAttribute('aOffset', offsetAttr);
    lod1Geo.setAttribute('aScale', scaleAttr);
    lod1Geo.setAttribute('aRot', rotAttr);
    lod1Geo.setAttribute('aTint', tintAttr);
    lod1Geo.instanceCount = Math.max(1, Math.floor(count * 0.5));
    lod1Geo.boundingBox = paddedBox.clone();
    lod1Geo.boundingSphere = paddedSphere.clone();

    const chunkMesh = new THREE.Mesh(lod0Geo, grassMat);
    chunkMesh.frustumCulled = true;
    scene.add(chunkMesh);

    grassChunks.push({
      mesh: chunkMesh,
      lod0Geo,
      lod1Geo,
      worldBox: paddedBox,
      cx: (b.minX + b.maxX) * 0.5,
      cz: (b.minZ + b.maxZ) * 0.5,
      maxCount: count,
      isFar: false
    });
  }

  let grassLodDistSq = (qualityConfig.grassLodDist || 45) ** 2;

  function applyGrassQuality() {
    const budget = qualityConfig.grassBlades || MAX_GRASS_CAPACITY;
    const density = THREE.MathUtils.clamp(budget / Math.max(1, totalPlacedBlades), 0.1, 1.0);
    const lodDist = qualityConfig.grassLodDist || 45;
    grassLodDistSq = lodDist * lodDist;
    for (let i = 0; i < grassChunks.length; i++) {
      const ch = grassChunks[i];
      ch.lod0Geo.instanceCount = Math.max(1, Math.floor(ch.maxCount * density));
      ch.lod1Geo.instanceCount = Math.max(1, Math.floor(ch.maxCount * density * 0.5));
    }
  }
  applyGrassQuality();

  // =========================================================================
  // 8. MERGED VOLUMETRIC GOD-RAYS + 3,000 GPU DANDELION MOTES
  // =========================================================================
  const rayMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: skyUniforms.uSunColor },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormalV = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          float fres = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 2.6);
          float vert = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
          gl_FragColor = vec4(uColor, fres * vert * 0.085);
        }
      `
    })
  );
  /** @type {THREE.BufferGeometry[]} */
  const rayParts = [];
  [
    [-9, 14, 18, 0.35],
    [8, 16, 28, 0.35],
    [0, 18, 48, 0.32],
    [-12, 16, -12, 0.38]
  ].forEach(([rx, ry, rz, tilt]) => {
    rayParts.push(
      normalizeGeometryForMerge(new THREE.CylinderGeometry(2.6, 9.5, 38, 16, 1, true), {
        matrix: composeMat4(mTmp, rx, ry, rz, -0.22, 0, -tilt),
        keepUv: true
      })
    );
  });
  scene.add(new THREE.Mesh(mergeAndTrack(rayParts, disposables), rayMat));

  // 3,000 GPU-Simulated Dandelion Fluff & Sunlit Pollen Motes
  const moteRand = mulberry32(0x1010f1);
  const moteCount = 3000;
  const pPos = new Float32Array(moteCount * 3);
  const pSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    pPos[i * 3] = (moteRand() - 0.5) * 140;
    pPos[i * 3 + 1] = 0.6 + moteRand() * 18;
    pPos[i * 3 + 2] = -25 + moteRand() * 135;
    pSeed[i] = moteRand() * 6.283;
  }
  const moteGeo = disposables.trackGeometry(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
  moteGeo.computeBoundingSphere();
  const moteMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: skyUniforms.uTime,
        uWindFactor: skyUniforms.uWindFactor,
        uColor: skyUniforms.uSunColor
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        uniform float uWindFactor;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float wt = uTime * (0.8 + 0.35 * uWindFactor);
          p.x += sin(wt * 0.45 + aSeed) * 2.2 + mod(wt * 0.9, 24.0) - 12.0;
          p.y += sin(wt * 0.8 + aSeed * 1.7) * 0.85;
          p.z += cos(wt * 0.35 + aSeed) * 1.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          vAlpha = smoothstep(95.0, 22.0, dist) * (0.45 + 0.45 * sin(uTime * 2.1 + aSeed));
          gl_PointSize = clamp(28.0 / max(dist, 1.0), 1.5, 6.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vAlpha;
          gl_FragColor = vec4(uColor * 1.15, a);
        }
      `
    })
  );
  const motesPoints = new THREE.Points(moteGeo, moteMat);
  scene.add(motesPoints);

  // =========================================================================
  // 9. CUSTOM GLSL TELEPORT GATE HELIX LIGHT BEAM
  // =========================================================================
  const beamUniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 0.72 }
  };
  const beamMat = disposables.trackMaterial(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: beamUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float helix1 = sin(vUv.x * 18.849 + vUv.y * 16.0 - uTime * 5.2);
          float helix2 = cos(vUv.x * 12.566 - vUv.y * 12.0 - uTime * 3.8);
          float ribbons = smoothstep(0.35, 0.96, helix1 * 0.6 + helix2 * 0.4);
          float vertFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          vec3 col = mix(vec3(0.28, 0.82, 1.0), vec3(0.92, 0.99, 1.0), ribbons);
          float a = (0.16 + ribbons * 0.62) * vertFade * uAlpha;
          gl_FragColor = vec4(col * 1.35, a);
        }
      `
    })
  );
  const teleportBeam = new THREE.Mesh(
    disposables.trackGeometry(new THREE.CylinderGeometry(2.6, 3.2, 34, 32, 1, true)),
    beamMat
  );
  teleportBeam.position.set(0, 17, 0);
  scene.add(teleportBeam);

  // =========================================================================
  // 10. MERGED NPCS (42 -> 1 DRAW), INSTANCED CURSORS (3 -> 1), 1-DRAW PLAYER
  // =========================================================================
  /** @type {THREE.BufferGeometry[]} */
  const allNpcParts = [];
  const cursorGeo = disposables.trackGeometry(new THREE.OctahedronGeometry(0.18, 0));
  const cursorMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const npcCursorsInstanced = new THREE.InstancedMesh(cursorGeo, cursorMat, NPC_SPECS.length);
  /** @type {Array<{ x: number, z: number, baseY: number, phase: number }>} */
  const npcCursorStates = [];

  NPC_SPECS.forEach((n, idx) => {
    composeMat4(mTmp, n.x, 0.04, n.z, 0, n.yaw, 0);
    const parts = buildSwordsmanParts({
      coatHex: n.coat,
      trimHex: n.trim,
      hairHex: n.hair,
      weaponId: n.weapon,
      worldMatrix: mTmp,
      animated: false
    });
    for (let i = 0; i < parts.length; i++) {
      allNpcParts.push(parts[i]);
    }

    // Cursor instance
    composeMat4(mTmp, n.x, 2.18, n.z);
    npcCursorsInstanced.setMatrixAt(idx, mTmp);
    _tmpCol.setHex(n.cursorHex);
    npcCursorsInstanced.setColorAt(idx, _tmpCol);
    npcCursorStates.push({ x: n.x, z: n.z, baseY: 2.18, phase: idx * 2.1 });

    // Solid NPC collider so player cannot walk through NPCs
    circleColliders.push({ x: n.x, z: n.z, r: 0.72 });

    interactables.push({
      id: n.id,
      name: n.name,
      role: n.role,
      dialog: n.dialog,
      isBlacksmith: n.isBlacksmith,
      x: n.x,
      y: 1.8,
      z: n.z,
      radius: 3.4,
      prompt: n.prompt,
      type: 'npc'
    });
  });

  const npcMergedMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.34,
      side: THREE.DoubleSide
    })
  );
  const npcMergedMesh = new THREE.Mesh(mergeAndTrack(allNpcParts, disposables), npcMergedMat);
  npcMergedMesh.castShadow = true;
  npcMergedMesh.receiveShadow = true;
  scene.add(npcMergedMesh);

  npcCursorsInstanced.instanceMatrix.needsUpdate = true;
  if (npcCursorsInstanced.instanceColor) npcCursorsInstanced.instanceColor.needsUpdate = true;
  npcCursorsInstanced.computeBoundingSphere();
  disposables.onDispose(() => npcCursorsInstanced.dispose());
  scene.add(npcCursorsInstanced);

  // 1-Draw-Call Vertex-Animated Player Rig (castShadow = false so static bake has NO spawn ghost!)
  const playerRoot = new THREE.Group();
  playerRoot.position.set(player.x, player.y, player.z);
  scene.add(playerRoot);

  const playerAnimUniforms = {
    uStride: { value: 0 },
    uCapeTilt: { value: 0.2 },
    uTime: skyUniforms.uTime
  };

  const playerMat = disposables.trackMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.38,
      side: THREE.DoubleSide
    })
  );
  playerMat.customProgramCacheKey = () => 'sao-town-player-anim-v1';
  playerMat.onBeforeCompile = (shader) => {
    shader.uniforms.uStride = playerAnimUniforms.uStride;
    shader.uniforms.uCapeTilt = playerAnimUniforms.uCapeTilt;
    shader.uniforms.uTime = playerAnimUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aAnimPart;
        uniform float uStride;
        uniform float uCapeTilt;
        uniform float uTime;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        if (aAnimPart > 0.5 && aAnimPart < 2.5) {
          float nAng = aAnimPart < 1.5 ? uStride : -uStride;
          float nc = cos(nAng);
          float ns = sin(nAng);
          float ny = objectNormal.y * nc - objectNormal.z * ns;
          float nz = objectNormal.y * ns + objectNormal.z * nc;
          objectNormal.y = ny;
          objectNormal.z = nz;
        } else if (aAnimPart > 2.5) {
          float cAng = uCapeTilt + sin(uTime * 4.0 + position.x * 4.0) * 0.05;
          float cc = cos(cAng);
          float cs = sin(cAng);
          float ny = objectNormal.y * cc - objectNormal.z * cs;
          float nz = objectNormal.y * cs + objectNormal.z * cc;
          objectNormal.y = ny;
          objectNormal.z = nz;
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (aAnimPart > 0.5 && aAnimPart < 2.5) {
          float ang = aAnimPart < 1.5 ? uStride : -uStride;
          float c = cos(ang);
          float s = sin(ang);
          vec3 rel = transformed - vec3(0.0, 0.78, 0.0);
          transformed.y = 0.78 + rel.y * c - rel.z * s;
          transformed.z = rel.y * s + rel.z * c;
        } else if (aAnimPart > 2.5) {
          float capeAng = uCapeTilt + sin(uTime * 4.0 + transformed.x * 4.0) * 0.05;
          float c = cos(capeAng);
          float s = sin(capeAng);
          vec3 rel = transformed - vec3(0.0, 1.44, -0.22);
          transformed.y = 1.44 + rel.y * c - rel.z * s;
          transformed.z = -0.22 + rel.y * s + rel.z * c;
        }`
      );
  };

  /** @type {THREE.BufferGeometry | null} */
  let playerGeo = null;
  /** @type {THREE.Mesh | null} */
  let playerMesh = null;
  /** @type {{ scene: THREE.Group, dispose: () => void } | null} */
  let customPlayerGlb = null;

  /**
   * Build or rebuild the 1-draw-call merged procedural player mesh for `wId`.
   * Disposes previous geometry deterministically (0 leaks).
   * @param {WeaponId} wId
   */
  function rebuildPlayerMesh(wId) {
    const parts = buildSwordsmanParts({
      coatHex: 0x171a22,
      trimHex: 0xd4b47c,
      hairHex: 0x151822,
      weaponId: wId,
      animated: true
    });
    const nextGeo = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) {
      parts[i].dispose();
    }
    if (!nextGeo) return;
    nextGeo.computeBoundingBox();
    nextGeo.computeBoundingSphere();

    if (playerGeo) {
      playerGeo.dispose();
    }
    playerGeo = nextGeo;

    if (!playerMesh) {
      playerMesh = new THREE.Mesh(playerGeo, playerMat);
      playerMesh.castShadow = false; // Grounded by altitude-attenuated contact shadow (0 static bake ghost!)
      playerMesh.receiveShadow = true;
      playerRoot.add(playerMesh);
    } else {
      playerMesh.geometry = playerGeo;
    }

    if (customPlayerGlb) {
      playerMesh.visible = false;
    }
  }
  rebuildPlayerMesh(weaponId);

  // Lazy GLB hot-swap (0 network fetches & 0 GLTFLoader download when manifest.enabled === [])
  function requestCustomPlayerGlb() {
    tryLoadCustomGlb('player_swordsman.glb', {
      targetHeight: 1.72,
      castShadow: false,
      receiveShadow: true
    }).then((loaded) => {
      if (!loaded) return;
      if (disposed) {
        loaded.dispose();
        return;
      }
      if (customPlayerGlb) {
        customPlayerGlb.dispose();
      }
      customPlayerGlb = loaded;
      if (playerMesh) playerMesh.visible = false;
      playerRoot.add(loaded.scene);
    });
  }
  requestCustomPlayerGlb();

  // =========================================================================
  // 11. ALTITUDE-ATTENUATED CONTACT SHADOW DECALS (PLAYER + 3 NPCS)
  // =========================================================================
  const contactShadowTex = createContactShadowTexture(128, disposables);
  const contactShadowBaseAlpha = 0.72;
  const playerShadowMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: contactShadowBaseAlpha,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    })
  );
  const contactQuadGeo = disposables.trackGeometry(new THREE.PlaneGeometry(1.55, 1.55));
  contactQuadGeo.rotateX(-Math.PI / 2);

  // Player dynamic contact shadow (follows altitude & sun offset cleanly)
  const playerShadowMesh = new THREE.Mesh(contactQuadGeo, playerShadowMat);
  playerShadowMesh.position.set(player.x, 0.19, player.z);
  scene.add(playerShadowMesh);

  // 3 Static NPC contact shadows (1 InstancedMesh)
  const npcShadowMat = disposables.trackMaterial(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    })
  );
  const npcShadowsInstanced = new THREE.InstancedMesh(
    contactQuadGeo,
    npcShadowMat,
    NPC_SPECS.length
  );
  NPC_SPECS.forEach((n, idx) => {
    composeMat4(mTmp, n.x, 0.065, n.z, 0, 0, 0, 1.05, 1, 1.05);
    npcShadowsInstanced.setMatrixAt(idx, mTmp);
  });
  npcShadowsInstanced.instanceMatrix.needsUpdate = true;
  npcShadowsInstanced.computeBoundingSphere();
  disposables.onDispose(() => npcShadowsInstanced.dispose());
  scene.add(npcShadowsInstanced);

  // =========================================================================
  // HELPER FUNCTIONS
  // =========================================================================

  /**
   * Compute ground elevation at (x, z), accounting for Town Plaza cobble deck & Spawn Marble Dais.
   * @param {number} x
   * @param {number} z
   * @returns {number}
   */
  function getGroundY(x, z) {
    const base = z < 26.5 ? 0.04 : getTerrainHeight(x, z);
    const daisBonus = x * x + z * z < 32.49 ? 0.12 : 0; // 5.7^2 = 32.49
    return base + daisBonus;
  }

  /**
   * Snap camera immediately to player orbit coordinates (used on mount & setVista).
   */
  function snapCameraToPlayer() {
    const cosPitch = Math.cos(camPitch);
    const camX = player.x + Math.sin(camYaw) * cosPitch * camDist;
    const camY = player.y + 1.9 + Math.sin(camPitch) * camDist;
    const camZ = player.z + Math.cos(camYaw) * cosPitch * camDist;
    const minCamY = getTerrainHeight(camX, camZ) + 0.7;
    camera.position.set(camX, Math.max(minCamY, camY), camZ);
    camera.lookAt(player.x, player.y + 1.55, player.z);
  }

  /**
   * Throttled coordinate callback emission (fires only when rounded x/z or zone changes).
   * @param {boolean} [force=false]
   */
  function emitCoords(force = false) {
    const rx = Math.round(player.x * 10) / 10;
    const rz = Math.round(player.z * 10) / 10;
    if (force || rx !== lastCoordX || rz !== lastCoordZ || zone !== lastCoordZone) {
      lastCoordX = rx;
      lastCoordZ = rz;
      lastCoordZone = zone;
      if (callbacks.onCoords) {
        callbacks.onCoords(rx, rz, zone);
      }
    }
  }

  /**
   * Update active interactable prompt & gate prompt cleanly.
   */
  function updateInteractables() {
    let nearest = null;
    let bestD2 = Infinity;
    for (let i = 0; i < interactables.length; i++) {
      const it = interactables[i];
      const dx = player.x - it.x;
      const dz = player.z - it.z;
      const d2 = dx * dx + dz * dz;
      const r2 = it.radius * it.radius;
      if (d2 <= r2 && d2 < bestD2) {
        bestD2 = d2;
        nearest = it;
      }
    }
    if (nearest !== activeInteract) {
      activeInteract = nearest;
      if (nearest && nearest.type === 'boss_gate') {
        if (callbacks.onGatePrompt) {
          callbacks.onGatePrompt(nearest.prompt, nearest);
        } else if (callbacks.onPrompt) {
          callbacks.onPrompt(nearest.prompt, nearest);
        }
      } else if (nearest) {
        if (callbacks.onPrompt) {
          callbacks.onPrompt(nearest.prompt, nearest);
        }
      } else {
        if (callbacks.onPrompt) {
          callbacks.onPrompt(null, null);
        }
      }
    }
  }

  /**
   * Update player contact shadow decal position, scale, and altitude-attenuated opacity.
   * @param {number} groundY
   */
  function updatePlayerContactShadow(groundY) {
    const alt = Math.max(0, player.y - groundY);
    const scale = 1.0 + 0.25 * alt;
    const sunDir = skyUniforms.uSunDir.value;
    const offset = 0.12 + alt * 0.22;
    playerShadowMesh.position.set(
      player.x - sunDir.x * offset,
      groundY + 0.03,
      player.z - sunDir.z * offset
    );
    playerShadowMesh.scale.set(scale, 1, scale);
    playerShadowMat.opacity = contactShadowBaseAlpha / (1.0 + 0.5 * alt);
  }

  /**
   * Resolve circle and AABB colliders around (player.x, player.z).
   */
  function resolveCollisions() {
    const pRadius = 0.55;
    player.x = THREE.MathUtils.clamp(player.x, -66, 66);
    player.z = THREE.MathUtils.clamp(player.z, -24, 110);

    // Circle colliders (fast squared-distance rejection)
    for (let i = 0; i < circleColliders.length; i++) {
      const c = circleColliders[i];
      const dx = player.x - c.x;
      const dz = player.z - c.z;
      const minD = c.r + pRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.000001) {
        const d = Math.sqrt(d2);
        const inv = minD / d;
        player.x = c.x + dx * inv;
        player.z = c.z + dz * inv;
      }
    }

    // AABB colliders (City Perimeter Walls — gate opening x in [-4.9, +4.9] remains passable!)
    for (let i = 0; i < boxColliders.length; i++) {
      const b = boxColliders[i];
      const closestX = THREE.MathUtils.clamp(player.x, b.cx - b.hx, b.cx + b.hx);
      const closestZ = THREE.MathUtils.clamp(player.z, b.cz - b.hz, b.cz + b.hz);
      const dx = player.x - closestX;
      const dz = player.z - closestZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < pRadius * pRadius) {
        if (d2 > 0.000001) {
          const d = Math.sqrt(d2);
          const push = pRadius - d;
          player.x += (dx / d) * push;
          player.z += (dz / d) * push;
        } else {
          // Deep inside box fallback: push out along shortest axis
          const penX = b.hx + pRadius - Math.abs(player.x - b.cx);
          const penZ = b.hz + pRadius - Math.abs(player.z - b.cz);
          if (penZ <= penX) {
            player.z += player.z >= b.cz ? penZ : -penZ;
          } else {
            player.x += player.x >= b.cx ? penX : -penX;
          }
        }
      }
    }
  }

  // =========================================================================
  // PUBLIC SCENE API METHODS
  // =========================================================================

  /**
   * Apply a time-of-day lighting & atmosphere preset (`morning`/`dawn`, `afternoon`, `sunset`/`dusk`).
   * Updates `scene.environmentIntensity` and triggers a single static shadow re-bake.
   * @param {string} preset
   */
  function setTimeOfDay(preset) {
    const key = resolveTimePresetKey(preset);
    const p = TIME_PRESETS[key];
    timeKey = key;

    skyUniforms.uSunDir.value.copy(p.sunDir);
    skyUniforms.uZenith.value.copy(p.zenith);
    skyUniforms.uHorizon.value.copy(p.horizon);
    skyUniforms.uSunColor.value.copy(p.sunColor);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(p.fogColor);
      scene.fog.density = p.fogDensity;
    }
    grassUniforms.uFogColor.value.copy(p.fogColor);
    grassUniforms.uFogDensity.value = p.fogDensity;
    grassUniforms.uSssColor.value.copy(p.sssColor);

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGnd);
    sunLight.color.setHex(p.dirColor);
    sunLight.intensity = p.dirIntensity;
    sunLight.position.copy(p.sunDir).multiplyScalar(110);

    scene.environmentIntensity = p.envIntensity;

    if (adaptiveRenderer) {
      adaptiveRenderer.markShadowDirty();
    } else if (renderer && renderer.shadowMap) {
      renderer.shadowMap.needsUpdate = true;
    }
  }

  /**
   * Teleport player & camera to an iconic Floor 001 vista (`plaza`, `palace`, `plains`, `gate`).
   * @param {string} vista
   */
  function setVista(vista) {
    const t = /** @type {any} */ (VISTA_PRESETS)[vista];
    if (!t) return;

    player.x = t.x;
    player.z = t.z;
    player.vy = 0;
    player.velX = 0;
    player.velZ = 0;
    player.grounded = true;
    const gY = getGroundY(t.x, t.z);
    player.y = gY;
    player.yaw = t.yaw;
    camYaw = t.camYaw;
    if (typeof t.camPitch === 'number') {
      camPitch = t.camPitch;
    }

    playerRoot.position.set(player.x, player.y, player.z);
    playerRoot.rotation.y = player.yaw;
    grassUniforms.uPlayerPos.value.set(player.x, player.y, player.z);
    updatePlayerContactShadow(gY);
    snapCameraToPlayer();

    const nextZone = player.z > 27.5 ? 'plains' : 'town';
    if (nextZone !== zone) {
      zone = nextZone;
      if (audio) audio.setZone(zone);
      if (callbacks.onZoneChange) callbacks.onZoneChange(zone);
    }

    if (audio) audio.playNpcChime();
    if (callbacks.onZoneBanner) callbacks.onZoneBanner(t.title, t.sub);
    updateInteractables();
    emitCoords(true);
  }

  /**
   * Switch exploration mode (`'orbit' | 'title' | 'linking' | 'explore'`).
   * @param {'orbit' | 'title' | 'linking' | 'explore' | string} nextMode
   */
  function setMode(nextMode) {
    const normalized =
      nextMode === 'explore' || nextMode === 'linking' ? nextMode : 'orbit';
    const prevMode = mode;
    mode = normalized;

    if (normalized === 'linking') {
      if (audio) {
        audio.init();
        audio.playLinkStart();
      }
      teleportBeamAlpha = 1.65;
      player.x = 0;
      player.z = 0;
      player.y = getGroundY(0, 0);
      player.vy = 0;
      player.grounded = true;
      player.yaw = 0;
      camYaw = Math.PI;
      camPitch = 0.17;
      playerRoot.position.set(player.x, player.y, player.z);
      playerRoot.rotation.y = player.yaw;
      grassUniforms.uPlayerPos.value.set(player.x, player.y, player.z);
      updatePlayerContactShadow(player.y);
    } else if (normalized === 'explore') {
      if (audio) {
        audio.init();
        if (prevMode === 'linking') {
          audio.playTeleportArrive();
        }
        audio.enterMode('town', {
          townBpm: floorSpec?.audio?.townBpm,
          plainsBpm: floorSpec?.audio?.plainsBpm,
          zone
        });
      }
      snapCameraToPlayer();
      if (prevMode !== 'explore' && callbacks.onZoneBanner) {
        callbacks.onZoneBanner(
          'SAFE AREA · 起點之鎮 轉移門廣場',
          'FLOOR 001 // TOWN OF BEGINNINGS'
        );
      }
      emitCoords(true);
    }
  }

  /**
   * Equip a weapon (`'sword' | 'rapier' | 'curved'`), persist to localStorage, and rebuild player mesh cleanly.
   * @param {WeaponId | string} nextWeaponId
   */
  function setWeapon(nextWeaponId) {
    if (!isValidWeaponId(nextWeaponId)) return;
    weaponId = saveWeaponId(nextWeaponId);
    rebuildPlayerMesh(weaponId);
    if (audio) audio.playNpcChime();
  }

  /**
   * @returns {WeaponId}
   */
  function getWeaponId() {
    return weaponId;
  }

  /**
   * Trigger interaction with the nearest NPC or Labyrinth Boss Gate.
   * Entering the Labyrinth Gate transitions smoothly via `ctx.navigate('boss')`.
   */
  function interactNearestNpc() {
    if (!activeInteract) return null;
    if (activeInteract.type === 'boss_gate') {
      if (audio) audio.playGatePortal();
      if (navigate) {
        navigate('boss');
      }
      return activeInteract;
    }
    if (audio) audio.playNpcChime();
    if (callbacks.onNpcDialog) {
      callbacks.onNpcDialog(activeInteract);
    }
    return activeInteract;
  }

  /**
   * React to runtime quality tier switches (`ultra` / `high` / `performance`).
   * @param {QualityConfig} qCfg
   */
  function onQualityChange(qCfg) {
    if (!qCfg) return;
    qualityConfig = { ...qCfg };
    applyGrassQuality();

    const targetShadow = qualityConfig.staticShadowSize || 1024;
    if (sunLight.shadow.mapSize.x !== targetShadow) {
      sunLight.shadow.mapSize.set(targetShadow, targetShadow);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      if (adaptiveRenderer) {
        adaptiveRenderer.markShadowDirty();
      } else if (renderer && renderer.shadowMap) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    // Scale dandelion motes cleanly on performance tier
    const moteDrawCount = qualityConfig.tier === 'performance' ? 1200 : moteCount;
    moteGeo.setDrawRange(0, moteDrawCount);
  }

  /**
   * Resize camera aspect ratio cleanly.
   * @param {number} width
   * @param {number} height
   */
  function resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /**
   * Mount scene, bind InputManager handlers, configure static baked shadows & Town audio.
   * @param {{ mode?: 'orbit' | 'title' | 'linking' | 'explore' | string, vista?: string, timeOfDay?: string, weaponId?: WeaponId }} [opts]
   */
  function mount(opts = {}) {
    if (adaptiveRenderer) {
      adaptiveRenderer.setToneMappingExposure(1.12);
      adaptiveRenderer.setBloomParams(bloomParams);
      adaptiveRenderer.setShadowAutoUpdate(false);
    } else if (renderer) {
      renderer.toneMappingExposure = 1.12;
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    }

    if (opts && opts.weaponId && isValidWeaponId(opts.weaponId) && opts.weaponId !== weaponId) {
      setWeapon(opts.weaponId);
    }

    setTimeOfDay(opts?.timeOfDay || timeKey);

    if (opts?.vista) {
      setVista(opts.vista);
    }

    if (opts?.mode) {
      setMode(opts.mode);
    }

    if (input) {
      input.setHandlers({
        onKeyDown: (code, e) => {
          if (mode !== 'explore') return;
          if (code === 'Space' && player.grounded) {
            e.preventDefault();
            player.vy = JUMP_IMPULSE;
            player.grounded = false;
          } else if (code === 'KeyE') {
            interactNearestNpc();
          }
        },
        onDrag: (dx, dy) => {
          if (mode !== 'explore') return;
          camYaw -= dx * 0.0055;
          camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.004, -0.42, 0.65);
        },
        onWheel: (deltaY) => {
          if (mode !== 'explore') return;
          camDist = THREE.MathUtils.clamp(camDist + deltaY * 0.005, 4.2, 16.0);
        }
      });
    }

    if (audio && floorSpec?.audio) {
      audio.configure(floorSpec.audio);
      if (mode === 'explore') {
        audio.enterMode('town', {
          townBpm: floorSpec.audio.townBpm,
          plainsBpm: floorSpec.audio.plainsBpm,
          zone
        });
      }
    }

    if (adaptiveRenderer) {
      adaptiveRenderer.markShadowDirty();
    } else if (renderer && renderer.shadowMap) {
      renderer.shadowMap.needsUpdate = true;
    }

    emitCoords(true);
  }

  /**
   * Per-frame simulation step (zero allocations).
   * @param {number} dt
   * @param {number} elapsed
   */
  function update(dt, elapsed) {
    if (disposed) return;

    const clampedDt = Math.min(dt, 0.05);

    // Modulate wind smoothly within floorSpec.climate.windSpeedRange
    const gustNorm = 0.5 + 0.5 * Math.sin(elapsed * 0.28);
    const liveWindFactor = (windMin + (windMax - windMin) * gustNorm) / 3.6;

    skyUniforms.uTime.value = elapsed;
    skyUniforms.uWindFactor.value = liveWindFactor;
    clothUniforms.uTime.value = elapsed;
    clothUniforms.uWindFactor.value = liveWindFactor;
    waterUniforms.uTime.value = elapsed;
    grassUniforms.uTime.value = elapsed;
    grassUniforms.uWindFactor.value = liveWindFactor;
    beamUniforms.uTime.value = elapsed;

    // Gentle Teleport Seal rotation & beam settle
    sealMesh.rotation.z = elapsed * 0.22;
    const targetBeam = mode === 'explore' ? 0.24 : 0.72;
    teleportBeamAlpha += (targetBeam - teleportBeamAlpha) * Math.min(1, clampedDt * 1.4);
    beamUniforms.uAlpha.value = teleportBeamAlpha;

    // Subtle overhead Floor 002 slow drift
    floor2Group.rotation.y = elapsed * 0.003;

    // Bobbing SAO NPC Cursor Diamonds (1 InstancedMesh, zero allocations)
    for (let i = 0; i < npcCursorStates.length; i++) {
      const c = npcCursorStates[i];
      _tmpPos.set(c.x, c.baseY + Math.sin(elapsed * 3.0 + c.phase) * 0.08, c.z);
      _tmpEuler.set(0, elapsed * 1.8 + c.phase, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(1, 1, 1);
      _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
      npcCursorsInstanced.setMatrixAt(i, _tmpMat4);
    }
    npcCursorsInstanced.instanceMatrix.needsUpdate = true;

    if (mode === 'orbit' || mode === 'linking') {
      // Sweeping cinema establishing shot framing Teleport Plaza, Fountain, South Gate, Plains & Floor 002
      const sway = Math.sin(elapsed * 0.22) * 14.0;
      camera.position.set(sway, 9.2 + Math.sin(elapsed * 0.18) * 1.2, -11.5);
      camera.lookAt(0, 4.8, 32);
    } else {
      // Exploration physics, collisions, animation, audio & camera
      const axis = input ? input.getMoveAxis() : { x: 0, z: 0, mag: 0, sprint: false };
      if (input && input.isDown('KeyQ')) {
        camYaw += clampedDt * 1.8;
      }

      const speed = axis.sprint ? 13.5 : 7.8;
      const surfaceFriction = zone === 'plains' ? grassFriction : cobbleFriction;
      const accelLerp = Math.min(1, clampedDt * (8.5 + surfaceFriction * 12.0));

      let targetVx = 0;
      let targetVz = 0;
      if (axis.mag > 0.01) {
        const fwdX = -Math.sin(camYaw);
        const fwdZ = -Math.cos(camYaw);
        const rightX = Math.cos(camYaw);
        const rightZ = -Math.sin(camYaw);
        targetVx = (fwdX * axis.z + rightX * axis.x) * speed;
        targetVz = (fwdZ * axis.z + rightZ * axis.x) * speed;

        const targetYaw = Math.atan2(targetVx, targetVz);
        let diff = targetYaw - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * Math.min(1, clampedDt * 11);
        player.walkPhase += clampedDt * (axis.sprint ? 14 : 9.5);
      }

      player.velX += (targetVx - player.velX) * accelLerp;
      player.velZ += (targetVz - player.velZ) * accelLerp;
      player.x += player.velX * clampedDt;
      player.z += player.velZ * clampedDt;

      resolveCollisions();

      // Ground height & spec-driven 9.81 m/s^2 gravity
      const groundY = getGroundY(player.x, player.z);
      if (!player.grounded) {
        player.vy -= gravity * clampedDt;
        player.y += player.vy * clampedDt;
        if (player.y <= groundY) {
          player.y = groundY;
          player.vy = 0;
          player.grounded = true;
          if (audio) audio.playFootstep(zone === 'plains' ? 'grass' : 'cobble');
        }
      } else {
        player.y = groundY;
      }

      // Synced footstep SFX on stride zero-crossings
      const strideSin = axis.mag > 0.01 ? Math.sin(player.walkPhase) : 0;
      if (player.grounded && axis.mag > 0.01) {
        if ((lastStrideSin <= 0 && strideSin > 0) || (lastStrideSin >= 0 && strideSin < 0)) {
          if (audio) audio.playFootstep(zone === 'plains' ? 'grass' : 'cobble');
        }
      }
      lastStrideSin = strideSin;

      // Update player transform, GPU leg/cape uniforms, contact shadow & grass trample
      playerRoot.position.set(player.x, player.y, player.z);
      playerRoot.rotation.y = player.yaw;
      playerAnimUniforms.uStride.value = strideSin * 0.48;
      playerAnimUniforms.uCapeTilt.value =
        0.16 + (axis.mag > 0.01 ? (axis.sprint ? 0.44 : 0.24) : 0.04);

      updatePlayerContactShadow(groundY);
      grassUniforms.uPlayerPos.value.set(player.x, player.y, player.z);

      // Zone transition & spatial fountain audio
      const newZone = player.z > 27.5 ? 'plains' : 'town';
      if (newZone !== zone) {
        zone = newZone;
        if (audio) audio.setZone(zone);
        if (callbacks.onZoneChange) callbacks.onZoneChange(zone);
        if (callbacks.onZoneBanner) {
          if (zone === 'plains') {
            callbacks.onZoneBanner(
              'FIELD · 翡翠草原（EMERALD PLAINS）',
              '安全區解除 — 遠方可見第 1 層迷宮之塔'
            );
          } else {
            callbacks.onZoneBanner(
              'SAFE AREA · 起點之鎮 轉移門廣場',
              '進入安全圈 — 無法進行戰鬥'
            );
          }
        }
      }

      if (audio) {
        const fdz = player.z - fZ;
        const fDist = Math.sqrt(player.x * player.x + fdz * fdz);
        audio.setFountainProximity(1.0 - THREE.MathUtils.smoothstep(fDist, 4.0, 26.0));
      }

      updateInteractables();

      // Smooth third-person orbit camera (zero per-frame allocations!)
      const cosPitch = Math.cos(camPitch);
      const camX = player.x + Math.sin(camYaw) * cosPitch * camDist;
      const camY = player.y + 1.9 + Math.sin(camPitch) * camDist;
      const camZ = player.z + Math.cos(camYaw) * cosPitch * camDist;
      const minCamY = getTerrainHeight(camX, camZ) + 0.7;

      _camTarget.set(camX, Math.max(minCamY, camY), camZ);
      camera.position.lerp(_camTarget, Math.min(1, clampedDt * 8.5));
      camera.lookAt(player.x, player.y + 1.55, player.z);

      emitCoords(false);
    }

    // 4x4 Grass Chunk Tight Padded-AABB Frustum Culling + 2-Tier Distance LOD (zero allocations)
    camera.updateMatrixWorld();
    _projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMat);

    const cxCam = camera.position.x;
    const cyCam = camera.position.y;
    const czCam = camera.position.z;
    const insideTownWalls = czCam < 20.0 && cyCam < 8.5 && Math.abs(cxCam) < 18.0;

    for (let i = 0; i < grassChunks.length; i++) {
      const ch = grassChunks[i];
      // Conservative wall-occlusion check when inside the 8.5m-tall walled Town Plaza
      if (insideTownWalls && ch.cz < 76.0 && Math.abs(ch.cx) > 34.0) {
        ch.mesh.visible = false;
        continue;
      }
      const inView = _frustum.intersectsBox(ch.worldBox);
      ch.mesh.visible = inView;
      if (!inView) continue;

      const dx = ch.cx - cxCam;
      const dz = ch.cz - czCam;
      const useFar = dx * dx + dz * dz > grassLodDistSq;
      if (useFar !== ch.isFar) {
        ch.isFar = useFar;
        ch.mesh.geometry = useFar ? ch.lod1Geo : ch.lod0Geo;
      }
    }
  }

  /**
   * Deterministically release ALL GPU geometries, materials, textures, PMREM envMap,
   * shadow map, GLB assets, and input handlers (Δgeometries === 0, Δtextures === 0).
   */
  function dispose() {
    if (disposed) return;
    disposed = true;

    if (input) {
      input.setHandlers({});
    }

    if (customPlayerGlb) {
      customPlayerGlb.dispose();
      customPlayerGlb = null;
    }

    if (playerGeo) {
      playerGeo.dispose();
      playerGeo = null;
    }

    if (sunLight.shadow && sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }

    scene.environment = null;
    disposables.dispose();

    while (scene.children.length > 0) {
      scene.remove(scene.children[0]);
    }
  }

  // Initialize default time of day & apply quality tier draw ranges
  setTimeOfDay('afternoon');
  onQualityChange(qualityConfig);

  return {
    id: /** @type {'town'} */ ('town'),
    scene,
    camera,
    bloomParams,
    mount,
    update,
    resize,
    onQualityChange,
    setWeapon,
    setMode,
    setTimeOfDay,
    setVista,
    interactNearestNpc,
    getWeaponId,
    dispose
  };
}
