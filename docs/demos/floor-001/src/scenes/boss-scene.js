/**
 * SAO 100 Floors — Floor 001 Boss Rotunda Scene (`createBossScene`)
 * Encounter: Illfang the Kobold Lord (Moonlit Gothic Labyrinth Boss Rotunda)
 *
 * First-Principles Architecture:
 * - Static Gothic architecture merged by material via `mergeGeometries` (~200 meshes -> 6 draws)
 * - Sculpted merged character & boss rigs (75 draws -> 10 draws) with preserved silhouettes & animations
 * - Instanced torch flames (24 -> 1 draw) + batched billboarded halos & 5 SAO HDR emitters (17 -> 1 draw)
 * - Pooled zero-GC `VfxPool` sparks (105 -> 1 draw), polygon shatter (190 -> 1 draw), shockwaves (0 leaks)
 * - Pure GPU vertex-shader embers (140 motes, 0 CPU work / 0 VBO uploads per frame)
 * - Baked vertex-color torch pools + Hemisphere + Static Baked MoonKey + Rim + 1 Flickering Torch Accent
 * - Static baked shadow + tight 14m x 14m 512^2 dynamic actor shadow (high/ultra) or contact decals (performance)
 * - Fixed ring-buffer Sword Skill ribbon trail (0 allocations), hitstop `{ skipRender: true }`
 * - Data-driven from compiled `floor-001.json` (enforces `telegraphSec >= 0.80s` & canonical Lv.4 701 HP)
 * - Deterministic `DisposableGroup` teardown: Δgeometries === 0, Δtextures === 0
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DisposableGroup, disposeObject3D } from '../core/disposable.js';
import {
  createCathedralFloorPBR,
  createGothicStonePBR,
  createAincradMedallionTexture,
  createGlowSpriteTexture,
  createContactShadowTexture,
  createProceduralEnvMap
} from '../core/pbr-textures.js';
import {
  getWeaponSpec,
  getSavedWeaponId,
  saveWeaponId,
  isValidWeaponId
} from '../core/weapons.js';
import { VfxPool } from '../core/vfx-pool.js';
import { tryLoadCustomGlb } from '../core/glb-loader.js';

/** @typedef {import('../core/types.js').WeaponId} WeaponId */
/** @typedef {import('../core/types.js').QualityConfig} QualityConfig */
/** @typedef {import('../core/types.js').FloorSpec} FloorSpec */

const MAX_TRAIL_SEG = 20;
const EMBER_COUNT = 140;
const TORCH_COUNT = 12;
const SWITCH_COOLDOWN_SEC = 10.0;

const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _tmpColor = new THREE.Color();

/* =========================================================
 * GEOMETRY NORMALIZATION & MERGING HELPERS
 * ========================================================= */

/**
 * Normalize a geometry for safe `mergeGeometries`: non-indexed, matching
 * `position`, `normal`, `uv` (+ optional linear `color`), baked world matrix.
 * Disposes temporary source geometry cleanly.
 *
 * @param {THREE.BufferGeometry} srcGeo
 * @param {Object} [opts]
 * @param {THREE.Matrix4} [opts.matrix]
 * @param {number | null} [opts.colorHex=null]
 * @param {number} [opts.colorMult=1.0]
 * @param {number} [opts.uvScaleX=1.0]
 * @param {number} [opts.uvScaleY=1.0]
 * @param {boolean} [opts.flipWinding=false]
 * @returns {THREE.BufferGeometry}
 */
function prepareForMerge(srcGeo, opts = {}) {
  const {
    matrix = null,
    colorHex = null,
    colorMult = 1.0,
    uvScaleX = 1.0,
    uvScaleY = 1.0,
    flipWinding = false
  } = opts;

  const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
  srcGeo.dispose();

  if (matrix) {
    geo.applyMatrix4(matrix);
  }

  if (flipWinding) {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = pos.array[(i + 1) * 3 + k];
        pos.array[(i + 1) * 3 + k] = pos.array[(i + 2) * 3 + k];
        pos.array[(i + 2) * 3 + k] = a;
      }
      if (norm) {
        for (let k = 0; k < 3; k++) {
          const a = norm.array[(i + 1) * 3 + k];
          norm.array[(i + 1) * 3 + k] = norm.array[(i + 2) * 3 + k];
          norm.array[(i + 2) * 3 + k] = a;
        }
      }
      if (uv) {
        for (let k = 0; k < 2; k++) {
          const a = uv.array[(i + 1) * 2 + k];
          uv.array[(i + 1) * 2 + k] = uv.array[(i + 2) * 2 + k];
          uv.array[(i + 2) * 2 + k] = a;
        }
      }
    }
    if (norm) {
      for (let i = 0; i < norm.array.length; i++) {
        norm.array[i] = -norm.array[i];
      }
      norm.needsUpdate = true;
    } else {
      geo.computeVertexNormals();
    }
  } else if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }

  const vertCount = geo.getAttribute('position').count;
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertCount * 2), 2));
  } else if (uvScaleX !== 1.0 || uvScaleY !== 1.0) {
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvScaleX, uv.getY(i) * uvScaleY);
    }
  }

  // Strip non-standard attributes so every geometry in a batch has identical keys
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      geo.deleteAttribute(key);
    }
  }

  if (colorHex !== null) {
    _tmpColor.setHex(colorHex);
    const r = _tmpColor.r * colorMult;
    const g = _tmpColor.g * colorMult;
    const b = _tmpColor.b * colorMult;
    const colors = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  } else if (geo.getAttribute('color')) {
    geo.deleteAttribute('color');
  }

  return geo;
}

/**
 * Compose a TRS matrix into `_tmpMat4` without allocating.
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
function makeTRS(px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _tmpPos.set(px, py, pz);
  _tmpEuler.set(rx, ry, rz);
  _tmpQuat.setFromEuler(_tmpEuler);
  _tmpScale.set(sx, sy, sz);
  return _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
}

/**
 * Merge an array of prepared geometries and immediately dispose every input chunk.
 * @param {THREE.BufferGeometry[]} list
 * @returns {THREE.BufferGeometry}
 */
function mergeAndDispose(list) {
  const merged = mergeGeometries(list, false);
  for (let i = 0; i < list.length; i++) {
    list[i].dispose();
  }
  if (!merged) {
    throw new Error('[BossScene] mergeGeometries failed due to mismatched attributes.');
  }
  return merged;
}

/**
 * Bake warm amber torchlight pools + cool central moonlight tint into a geometry's vertex colors.
 * Replaces 4 static analytic PointLights (4x PBR shader cost) with 0 runtime light overhead.
 *
 * @param {THREE.BufferGeometry} geo
 * @param {Array<{ bx: number, by: number, bz: number }>} braziers
 * @param {number} [torchStrength=0.45]
 * @param {number} [moonStrength=0.14]
 */
function bakeTorchLighting(geo, braziers, torchStrength = 0.45, moonStrength = 0.14) {
  const pos = geo.getAttribute('position');
  let col = geo.getAttribute('color');
  if (!col) {
    const arr = new Float32Array(pos.count * 3);
    arr.fill(1.0);
    col = new THREE.Float32BufferAttribute(arr, 3);
    geo.setAttribute('color', col);
  }

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    let warm = 0;
    for (let b = 0; b < braziers.length; b++) {
      const br = braziers[b];
      const dx = vx - br.bx;
      const dy = (vy - br.by) * 0.72;
      const dz = vz - br.bz;
      const d2 = dx * dx + dy * dy + dz * dz;
      warm += 1.0 / (1.0 + d2 * 0.055);
    }
    warm = Math.min(1.35, warm) * torchStrength;

    const rHoriz2 = vx * vx + vz * vz;
    const moon = Math.exp(-rHoriz2 / 140.0) * moonStrength;

    const br = col.getX(i);
    const bg = col.getY(i);
    const bb = col.getZ(i);

    col.setXYZ(
      i,
      Math.min(1.65, br * (0.86 + warm * 1.15 + moon * 0.65)),
      Math.min(1.55, bg * (0.88 + warm * 0.62 + moon * 0.92)),
      Math.min(1.65, bb * (0.94 + warm * 0.22 + moon * 1.28))
    );
  }
  col.needsUpdate = true;
}

/**
 * Build a subdivided radial cathedral floor disc so vertex-baked torchlight pools
 * interpolate smoothly beneath all 12 braziers with 1 single draw call.
 *
 * @param {number} radius
 * @param {number} [radialSegs=10]
 * @param {number} [thetaSegs=48]
 * @returns {THREE.BufferGeometry}
 */
function buildSubdividedFloorDisc(radius, radialSegs = 10, thetaSegs = 48) {
  const positions = [];
  const normals = [];
  const uvs = [];

  for (let rIdx = 0; rIdx < radialSegs; rIdx++) {
    const r0 = (rIdx / radialSegs) * radius;
    const r1 = ((rIdx + 1) / radialSegs) * radius;

    for (let tIdx = 0; tIdx < thetaSegs; tIdx++) {
      const a0 = (tIdx / thetaSegs) * Math.PI * 2;
      const a1 = ((tIdx + 1) / thetaSegs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      const x00 = c0 * r0; const z00 = s0 * r0;
      const x10 = c0 * r1; const z10 = s0 * r1;
      const x11 = c1 * r1; const z11 = s1 * r1;
      const x01 = c1 * r0; const z01 = s1 * r0;

      const u00 = x00 / (radius * 2) + 0.5; const v00 = z00 / (radius * 2) + 0.5;
      const u10 = x10 / (radius * 2) + 0.5; const v10 = z10 / (radius * 2) + 0.5;
      const u11 = x11 / (radius * 2) + 0.5; const v11 = z11 / (radius * 2) + 0.5;
      const u01 = x01 / (radius * 2) + 0.5; const v01 = z01 / (radius * 2) + 0.5;

      // Winding facing +Y
      positions.push(
        x00, 0, z00, x11, 0, z11, x10, 0, z10,
        x00, 0, z00, x01, 0, z01, x11, 0, z11
      );
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvs.push(u00, v00, u11, v11, u10, v10, u00, v00, u01, v01, u11, v11);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/* =========================================================
 * SCULPTED MERGED HERO & BOSS RIGS (4 / 2 / 4 DRAWS!)
 * ========================================================= */

/**
 * Build a sculpted high-detail SAO Swordsman or Rapier Ally rig with merged static body parts
 * (cuts 22 draws -> 4 draws for Player, 2 draws for Ally while keeping identical silhouette!).
 *
 * @param {number} coatHex
 * @param {number} trimHex
 * @param {import('../core/types.js').WeaponSpec} weaponSpec
 * @param {boolean} isAlly
 */
function buildMergedHeroRig(coatHex, trimHex, weaponSpec, isAlly = false) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const leatherHex = isAlly ? 0xefe9dd : 0x242730;
  const skinHex = 0xeed5c2;
  const hairHex = isAlly ? 0xb87446 : 0x151822;

  /** @type {THREE.BufferGeometry[]} */
  const bodyParts = [];

  // Armored Greaves, Boots & Kneepads
  for (const x of [-0.12, 0.12]) {
    bodyParts.push(prepareForMerge(
      new THREE.CylinderGeometry(0.075, 0.062, 0.78, 10),
      { matrix: makeTRS(x, 0.41, 0), colorHex: leatherHex }
    ));
    bodyParts.push(prepareForMerge(
      new THREE.SphereGeometry(0.068, 8, 8),
      { matrix: makeTRS(x, 0.52, 0.04), colorHex: trimHex }
    ));
  }

  // Tailored Cuirass Torso + Chest Plate + Cross-Strap + Waist Belt + Collar + Split Longcoat
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.24, 0.19, 0.64, 14),
    { matrix: makeTRS(0, 1.12, 0, 0, 0, 0, 1.08, 1, 0.78), colorHex: coatHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.245, 0.20, 0.34, 12),
    { matrix: makeTRS(0, 1.21, 0.02, 0, 0, 0, 1.08, 1, 0.8), colorHex: leatherHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.BoxGeometry(0.07, 0.68, 0.38),
    { matrix: makeTRS(0, 1.15, 0, 0, 0, 0.58), colorHex: trimHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.215, 0.225, 0.09, 14),
    { matrix: makeTRS(0, 0.83, 0, 0, 0, 0, 1.08, 1, 0.82), colorHex: trimHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.22, 0.46, 0.72, 16, 1, true, -Math.PI * 0.82, Math.PI * 1.64),
    { matrix: makeTRS(0, 0.48, 0, 0, Math.PI, 0), colorHex: coatHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.16, 0.19, 0.14, 12, 1, true),
    { matrix: makeTRS(0, 1.47, 0), colorHex: coatHex }
  ));

  // Layered Sculpted Pauldrons
  [-0.29, 0.29].forEach((x, idx) => {
    bodyParts.push(prepareForMerge(
      new THREE.SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      { matrix: makeTRS(x, 1.38, 0, 0, 0, idx === 0 ? 0.28 : -0.28, 1.18, 0.78, 1.05), colorHex: trimHex }
    ));
  });

  // Left Guard Arm + Gauntlet
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.058, 0.048, 0.54, 10),
    { matrix: makeTRS(-0.31, 1.12, 0.04, 0, 0, 0.16), colorHex: coatHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.055, 0.05, 0.2, 8),
    { matrix: makeTRS(-0.34, 0.88, 0.07), colorHex: trimHex }
  ));

  // Head & Sculpted Anime Hair Silhouette
  bodyParts.push(prepareForMerge(
    new THREE.SphereGeometry(0.145, 14, 14),
    { matrix: makeTRS(0, 1.59, 0), colorHex: skinHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    { matrix: makeTRS(0, 1.62, -0.02), colorHex: hairHex }
  ));
  if (isAlly) {
    bodyParts.push(prepareForMerge(
      new THREE.ConeGeometry(0.15, 0.52, 8),
      { matrix: makeTRS(0, 1.35, -0.15, 0.22, 0, 0), colorHex: hairHex }
    ));
    // Bake ally's swept cape directly into merged body (saves 1 draw call!)
    bodyParts.push(prepareForMerge(
      new THREE.PlaneGeometry(0.60, 1.10, 2, 3),
      { matrix: makeTRS(0, 0.92, -0.24, 0.24, 0, 0), colorHex: coatHex }
    ));
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.36,
    side: THREE.DoubleSide
  });
  const bodyMesh = new THREE.Mesh(mergeAndDispose(bodyParts), bodyMat);
  bodyMesh.castShadow = true;
  body.add(bodyMesh);

  // Flowing Animated Cape for Player
  /** @type {THREE.Mesh | null} */
  let cape = null;
  if (!isAlly) {
    const capeMat = new THREE.MeshStandardMaterial({
      color: coatHex,
      roughness: 0.52,
      metalness: 0.22,
      side: THREE.DoubleSide
    });
    cape = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.12, 3, 5), capeMat);
    cape.position.set(0, 0.92, -0.24);
    cape.rotation.x = 0.18;
    cape.castShadow = true;
    body.add(cape);
  }

  // Right Weapon Arm Pivot
  const armPivot = new THREE.Group();
  armPivot.position.set(0.30, 1.34, 0.04);
  body.add(armPivot);

  const bladeW = weaponSpec.id === 'rapier' ? 0.028 : 0.068;
  const wepRotX = Math.PI * 0.38;
  const wepMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, -0.40, 0.19),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(wepRotX, 0, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  const localMat = new THREE.Matrix4();

  /** @type {THREE.BufferGeometry[]} */
  const armHiltParts = [];
  armHiltParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.06, 0.05, 0.48, 10),
    { matrix: makeTRS(0, -0.21, 0.06, -0.35, 0, 0), colorHex: coatHex }
  ));
  armHiltParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.056, 0.05, 0.18, 8),
    { matrix: makeTRS(0, -0.35, 0.13, -0.35, 0, 0), colorHex: trimHex }
  ));

  // Crossguard, Grip, Pommel in weapon local space transformed into armPivot space
  localMat.copy(wepMat).multiply(makeTRS(0, 0.08, 0));
  armHiltParts.push(prepareForMerge(
    new THREE.BoxGeometry(weaponSpec.id === 'rapier' ? 0.18 : 0.28, 0.042, 0.055),
    { matrix: localMat, colorHex: trimHex }
  ));
  localMat.copy(wepMat).multiply(makeTRS(0, -0.05, 0));
  armHiltParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8),
    { matrix: localMat, colorHex: leatherHex }
  ));
  localMat.copy(wepMat).multiply(makeTRS(0, -0.18, 0));
  armHiltParts.push(prepareForMerge(
    new THREE.OctahedronGeometry(0.038, 0),
    { matrix: localMat, colorHex: trimHex }
  ));

  /** @type {THREE.MeshStandardMaterial} */
  let bladeMat;
  if (isAlly) {
    // Merge ally rapier blade directly into arm+hilt (2 total draws for Ally!)
    localMat.copy(wepMat).multiply(makeTRS(0, weaponSpec.bladeLen * 0.5 + 0.08, 0));
    armHiltParts.push(prepareForMerge(
      new THREE.BoxGeometry(bladeW, weaponSpec.bladeLen, 0.018),
      { matrix: localMat, colorHex: weaponSpec.bladeCol }
    ));
    localMat.copy(wepMat).multiply(makeTRS(0, weaponSpec.bladeLen + 0.17, 0, 0, Math.PI / 4, 0));
    armHiltParts.push(prepareForMerge(
      new THREE.ConeGeometry(bladeW * 0.72, 0.18, 4),
      { matrix: localMat, colorHex: weaponSpec.bladeCol }
    ));
    bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.72
    });
    const armWeaponMesh = new THREE.Mesh(mergeAndDispose(armHiltParts), bladeMat);
    armWeaponMesh.castShadow = true;
    armPivot.add(armWeaponMesh);
  } else {
    const armMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.46
    });
    const armHiltMesh = new THREE.Mesh(mergeAndDispose(armHiltParts), armMat);
    armHiltMesh.castShadow = true;
    armPivot.add(armHiltMesh);

    // Separate Emissive Steel Blade (lights up during Sword Skills & Parries!)
    /** @type {THREE.BufferGeometry[]} */
    const bladeParts = [];
    localMat.copy(wepMat).multiply(makeTRS(0, weaponSpec.bladeLen * 0.5 + 0.08, 0));
    bladeParts.push(prepareForMerge(
      new THREE.BoxGeometry(bladeW, weaponSpec.bladeLen, 0.018),
      { matrix: localMat }
    ));
    localMat.copy(wepMat).multiply(makeTRS(0, weaponSpec.bladeLen + 0.17, 0, 0, Math.PI / 4, 0));
    bladeParts.push(prepareForMerge(
      new THREE.ConeGeometry(bladeW * 0.72, 0.18, 4),
      { matrix: localMat }
    ));
    bladeMat = new THREE.MeshStandardMaterial({
      color: weaponSpec.bladeCol,
      metalness: 0.96,
      roughness: 0.12,
      emissive: 0x000000,
      emissiveIntensity: 0
    });
    const bladeMesh = new THREE.Mesh(mergeAndDispose(bladeParts), bladeMat);
    bladeMesh.castShadow = true;
    armPivot.add(bladeMesh);
  }

  // Ribbon trail anchors attached in weapon local space
  const weaponAnchors = new THREE.Group();
  weaponAnchors.position.set(0, -0.40, 0.19);
  weaponAnchors.rotation.x = wepRotX;
  armPivot.add(weaponAnchors);

  const bladeTip = new THREE.Object3D();
  bladeTip.position.y = weaponSpec.bladeLen + 0.22;
  weaponAnchors.add(bladeTip);

  const bladeBase = new THREE.Object3D();
  bladeBase.position.y = 0.12;
  weaponAnchors.add(bladeBase);

  return { root, body, armPivot, cape, bladeMat, bladeTip, bladeBase };
}

/**
 * Build sculpted 2.75m Illfang the Kobold Lord rig merged to 4 draws (Phase 1) / 3 draws (Phase 2).
 * Includes separate glowing eyes, swappable Phase 1 Bone Axe Arm / Phase 2 Nodachi Arm,
 * Phase 1 Riveted Round Shield, and pooled discarded weapon props for the Phase 2 reveal!
 */
function buildMergedIllfangRig() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furHex = 0x7b2323;
  const maneHex = 0x4b1215;
  const ironHex = 0x3a404d;
  const brassHex = 0xc9a96e;
  const boneHex = 0xe3d8c4;

  /** @type {THREE.BufferGeometry[]} */
  const bodyParts = [];

  // Muscular Chest, Iron Cuirass, Brass Crest, Belt, Tasset
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.66, 0.46, 1.18, 16),
    { matrix: makeTRS(0, 1.72, 0.04, 0, 0, 0, 1.12, 1, 0.86), colorHex: furHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.68, 0.54, 0.56, 14),
    { matrix: makeTRS(0, 1.88, 0.05, 0, 0, 0, 1.12, 1, 0.88), colorHex: ironHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.OctahedronGeometry(0.16, 0),
    { matrix: makeTRS(0, 1.94, 0.62), colorHex: brassHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.54, 0.62, 0.48, 14),
    { matrix: makeTRS(0, 1.14, 0), colorHex: ironHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.BoxGeometry(0.56, 0.68, 0.08),
    { matrix: makeTRS(0, 0.78, 0.48, -0.1, 0, 0), colorHex: maneHex }
  ));

  // Armored Digitigrade Legs & Greaves
  for (const x of [-0.32, 0.32]) {
    bodyParts.push(prepareForMerge(
      new THREE.CylinderGeometry(0.21, 0.16, 0.62, 10),
      { matrix: makeTRS(x, 0.74, 0), colorHex: furHex }
    ));
    bodyParts.push(prepareForMerge(
      new THREE.CylinderGeometry(0.16, 0.14, 0.56, 10),
      { matrix: makeTRS(x, 0.28, 0.04), colorHex: ironHex }
    ));
  }

  // Spiked Iron & Curved Bone-Tusk Pauldrons
  for (const x of [-0.82, 0.82]) {
    bodyParts.push(prepareForMerge(
      new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      { matrix: makeTRS(x, 2.18, 0.04, 0, 0, x > 0 ? -0.35 : 0.35, 1.15, 0.85, 1.05), colorHex: ironHex }
    ));
    bodyParts.push(prepareForMerge(
      new THREE.TorusGeometry(0.3, 0.035, 8, 16),
      { matrix: makeTRS(x, 2.08, 0.04, Math.PI / 2, 0, 0), colorHex: brassHex }
    ));
    for (let idx = 0; idx < 2; idx++) {
      bodyParts.push(prepareForMerge(
        new THREE.ConeGeometry(0.075, 0.48 - idx * 0.1, 7),
        {
          matrix: makeTRS(
            x * (1.12 + idx * 0.12),
            2.48 - idx * 0.12,
            -0.05 + idx * 0.14,
            0,
            0,
            x > 0 ? -(0.42 + idx * 0.25) : (0.42 + idx * 0.25)
          ),
          colorHex: boneHex
        }
      ));
    }
  }

  // Crimson Mane + Wolf-Lord Head + Snout + Jaw + Pointed Ears + Left Arm Limb
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.46, 0.68, 0.44, 12),
    { matrix: makeTRS(0, 2.34, -0.06), colorHex: maneHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.DodecahedronGeometry(0.31, 1),
    { matrix: makeTRS(0, 2.58, 0.14), colorHex: furHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.11, 0.18, 0.42, 8),
    { matrix: makeTRS(0, 2.52, 0.42, Math.PI * 0.52, 0, 0), colorHex: furHex }
  ));
  bodyParts.push(prepareForMerge(
    new THREE.BoxGeometry(0.22, 0.09, 0.32),
    { matrix: makeTRS(0, 2.40, 0.36), colorHex: maneHex }
  ));
  for (const x of [-0.22, 0.22]) {
    bodyParts.push(prepareForMerge(
      new THREE.ConeGeometry(0.09, 0.34, 6),
      { matrix: makeTRS(x, 2.86, 0.06, 0, 0, x > 0 ? -0.32 : 0.32), colorHex: furHex }
    ));
  }
  // Left Arm Limb baked into body (shield detaches cleanly in Phase 2!)
  bodyParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.16, 0.13, 0.92, 10),
    { matrix: makeTRS(-0.84, 1.66, 0.16), colorHex: furHex }
  ));

  const bossBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.38
  });
  const bossBodyMesh = new THREE.Mesh(mergeAndDispose(bodyParts), bossBodyMat);
  bossBodyMesh.castShadow = true;
  body.add(bossBodyMesh);

  // Merged HDR Glowing Amber Eyes (1 draw)
  const eyeParts = [
    prepareForMerge(new THREE.SphereGeometry(0.052, 10, 10), { matrix: makeTRS(-0.121, 2.62, 0.39) }),
    prepareForMerge(new THREE.SphereGeometry(0.052, 10, 10), { matrix: makeTRS(0.121, 2.62, 0.39) })
  ];
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff7b00,
    emissiveIntensity: 3.4
  });
  const eyesMesh = new THREE.Mesh(mergeAndDispose(eyeParts), eyeMat);
  body.add(eyesMesh);

  // Right Arm Pivot
  const rightArm = new THREE.Group();
  rightArm.position.set(0.84, 2.08, 0.06);
  body.add(rightArm);

  // Helper to build Phase 1 Axe geometry parts (shared with discarded axe prop)
  const axeLocal = new THREE.Matrix4().compose(
    new THREE.Vector3(0, -0.82, 0.32),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.42, 0, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  const mTmp = new THREE.Matrix4();

  const buildAxeParts = (includeArm) => {
    /** @type {THREE.BufferGeometry[]} */
    const parts = [];
    if (includeArm) {
      parts.push(prepareForMerge(
        new THREE.CylinderGeometry(0.16, 0.13, 0.94, 10),
        { matrix: makeTRS(0, -0.44, 0.12, -0.3, 0, 0), colorHex: furHex }
      ));
      parts.push(prepareForMerge(
        new THREE.CylinderGeometry(0.145, 0.13, 0.36, 10),
        { matrix: makeTRS(0, -0.66, 0.22, -0.3, 0, 0), colorHex: ironHex }
      ));
    }
    const baseM = includeArm ? axeLocal : new THREE.Matrix4();
    mTmp.copy(baseM).multiply(makeTRS(0, 0.72, 0));
    parts.push(prepareForMerge(
      new THREE.CylinderGeometry(0.052, 0.058, 2.35, 10),
      { matrix: mTmp, colorHex: boneHex }
    ));
    mTmp.copy(baseM).multiply(makeTRS(0.16, 1.56, 0, 0, 0, Math.PI / 2));
    parts.push(prepareForMerge(
      new THREE.CylinderGeometry(0.52, 0.52, 0.08, 12, 1, false, -Math.PI * 0.4, Math.PI * 0.8),
      { matrix: mTmp, colorHex: ironHex }
    ));
    mTmp.copy(baseM).multiply(makeTRS(0.24, 1.56, 0));
    parts.push(prepareForMerge(
      new THREE.BoxGeometry(0.55, 0.12, 0.095),
      { matrix: mTmp, colorHex: brassHex }
    ));
    return mergeAndDispose(parts);
  };

  // Phase 1: Merged Right Arm + Crescent Bone Cleaver Axe (1 draw!)
  const axeArmMesh = new THREE.Mesh(buildAxeParts(true), bossBodyMat);
  axeArmMesh.castShadow = true;
  rightArm.add(axeArmMesh);

  // Phase 2: Merged Right Arm + 2.4m Crimson-Sheen Nodachi (1 draw!)
  const nodachiLocal = new THREE.Matrix4().compose(
    new THREE.Vector3(0, -0.82, 0.34),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.4, 0, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  /** @type {THREE.BufferGeometry[]} */
  const nodachiParts = [];
  nodachiParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.16, 0.13, 0.94, 10),
    { matrix: makeTRS(0, -0.44, 0.12, -0.3, 0, 0), colorHex: furHex }
  ));
  nodachiParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.145, 0.13, 0.36, 10),
    { matrix: makeTRS(0, -0.66, 0.22, -0.3, 0, 0), colorHex: ironHex }
  ));
  mTmp.copy(nodachiLocal).multiply(makeTRS(0, 1.38, 0));
  nodachiParts.push(prepareForMerge(
    new THREE.BoxGeometry(0.09, 2.45, 0.026),
    { matrix: mTmp, colorHex: 0xf8fafc, colorMult: 1.5 }
  ));
  mTmp.copy(nodachiLocal).multiply(makeTRS(0, 2.74, 0, 0, Math.PI / 4, 0));
  nodachiParts.push(prepareForMerge(
    new THREE.ConeGeometry(0.065, 0.28, 4),
    { matrix: mTmp, colorHex: 0xf8fafc, colorMult: 1.5 }
  ));
  mTmp.copy(nodachiLocal).multiply(makeTRS(0, 0.15, 0));
  nodachiParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14),
    { matrix: mTmp, colorHex: brassHex }
  ));
  mTmp.copy(nodachiLocal).multiply(makeTRS(0, -0.15, 0));
  nodachiParts.push(prepareForMerge(
    new THREE.CylinderGeometry(0.042, 0.044, 0.58, 10),
    { matrix: mTmp, colorHex: maneHex }
  ));

  const nodachiMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.78,
    roughness: 0.22,
    emissive: 0xd92644,
    emissiveIntensity: 0.72
  });
  const nodachiArmMesh = new THREE.Mesh(mergeAndDispose(nodachiParts), nodachiMat);
  nodachiArmMesh.castShadow = true;
  nodachiArmMesh.visible = false;
  rightArm.add(nodachiArmMesh);

  // Anchor at midpoint of Nodachi blade for Phase 2 crimson HDR glow sprite
  const nodachiGlowAnchor = new THREE.Object3D();
  nodachiGlowAnchor.position.set(0, -0.82, 0.34);
  nodachiGlowAnchor.rotation.x = Math.PI * 0.4;
  const nodachiTip = new THREE.Object3D();
  nodachiTip.position.y = 1.65;
  nodachiGlowAnchor.add(nodachiTip);
  rightArm.add(nodachiGlowAnchor);

  // Phase 1 Riveted Iron Round Shield (1 merged draw!)
  const shieldParts = [
    prepareForMerge(new THREE.CylinderGeometry(0.74, 0.74, 0.09, 24), { matrix: makeTRS(0, 0, 0, Math.PI * 0.5, 0, 0), colorHex: ironHex }),
    prepareForMerge(new THREE.TorusGeometry(0.73, 0.045, 10, 28), { matrix: makeTRS(0, 0, 0), colorHex: brassHex }),
    prepareForMerge(new THREE.ConeGeometry(0.18, 0.26, 10), { matrix: makeTRS(0, 0, 0.12, Math.PI * 0.5, 0, 0), colorHex: brassHex })
  ];
  const shieldGeo = mergeAndDispose(shieldParts);
  const shieldMesh = new THREE.Mesh(shieldGeo, bossBodyMat);
  shieldMesh.position.set(-1.06, 1.48, 0.46);
  shieldMesh.castShadow = true;
  body.add(shieldMesh);

  // Pre-built reusable discarded props for Phase 2 unsheathe drama (0 runtime cloning!)
  const thrownAxeMesh = new THREE.Mesh(buildAxeParts(false), bossBodyMat);
  thrownAxeMesh.visible = false;
  const thrownShieldMesh = new THREE.Mesh(shieldGeo, bossBodyMat);
  thrownShieldMesh.visible = false;

  return {
    root,
    body,
    rightArm,
    axeGroup: axeArmMesh,
    nodachiGroup: nodachiArmMesh,
    nodachiTip,
    shield: shieldMesh,
    eyeMat,
    thrownAxeMesh,
    thrownShieldMesh
  };
}

/* =========================================================
 * GPU VERTEX-SHADER ATMOSPHERIC EMBERS (0 CPU / 0 VBO UPLOAD)
 * ========================================================= */

const EMBER_VERT = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float y = mod(pos.y + uTime * aSeed.y, 14.0) + 0.2;
    pos.y = y;
    pos.x += sin(uTime * 0.65 + aSeed.x) * 0.35;
    pos.z += cos(uTime * 0.55 + aSeed.x * 1.3) * 0.35;

    float fadeIn = smoothstep(0.2, 1.4, y);
    float fadeOut = 1.0 - smoothstep(12.2, 14.1, y);
    vAlpha = fadeIn * fadeOut * (0.62 + 0.38 * sin(uTime * 3.1 + aSeed.x * 2.0));

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSeed.z * uPixelRatio * (310.0 / max(-mvPosition.z, 1.0)), 2.0, 22.0);
  }
`;

const EMBER_FRAG = /* glsl */ `
  precision mediump float;
  uniform sampler2D uMap;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    vec3 col = mix(vec3(1.0, 0.48, 0.14), vec3(1.0, 0.90, 0.58), tex.r);
    gl_FragColor = vec4(col, tex.a * vAlpha * 0.78);
  }
`;

/* =========================================================
 * BOSS SCENE FACTORY
 * ========================================================= */

/**
 * Create the Floor 001 Illfang the Kobold Lord Boss Rotunda scene.
 *
 * @param {Object} ctx
 * @param {import('../core/bloom.js').AdaptiveRenderer} ctx.adaptiveRenderer
 * @param {THREE.WebGLRenderer} [ctx.renderer]
 * @param {QualityConfig | { getConfig: () => QualityConfig }} ctx.quality
 * @param {import('../core/audio-core.js').SaoAudioCore} ctx.audio
 * @param {import('../core/input.js').InputManager} ctx.input
 * @param {FloorSpec} [ctx.floorSpec]
 * @param {(sceneId: string, opts?: any) => void} [ctx.navigate]
 * @param {Record<string, any>} [ctx.callbacks]
 */
export function createBossScene(ctx) {
  const adaptiveRenderer = ctx.adaptiveRenderer;
  const renderer = ctx.renderer || adaptiveRenderer.renderer;
  const audio = ctx.audio;
  const input = ctx.input;
  const callbacks = ctx.callbacks || {};
  const floorSpec = ctx.floorSpec || null;

  /** @type {QualityConfig} */
  let qualityCfg = typeof /** @type {any} */ (ctx.quality)?.getConfig === 'function'
    ? /** @type {any} */ (ctx.quality).getConfig()
    : /** @type {QualityConfig} */ (ctx.quality);

  // Extract canonical Floor 001 spec parameters + guardrails
  const bossSpec = floorSpec?.boss;
  const playerDefaults = floorSpec?.playerDefaults;
  const audioSpec = floorSpec?.audio;

  const arenaRadius = bossSpec?.arenaRadius ?? 22.5;
  const bossTotalHp = bossSpec?.totalHp ?? 4000;
  const bossHpBars = bossSpec?.hpBars ?? 4;
  const phase2Threshold = bossSpec?.phase2Threshold ?? 0.25;
  const minTelegraphSec = bossSpec?.guardrails?.minTelegraphSec ?? 0.8;
  const bossName = bossSpec?.name ?? '狗頭人領主・伊爾方';
  const bossTitle = bossSpec?.title ?? 'Illfang the Kobold Lord';
  const lastAttackBonus = bossSpec?.lastAttackBonus ?? '午夜大衣（Coat of Midnight）';
  const bossBpm = audioSpec?.bossBpm ?? 140;

  const p1Spec = bossSpec?.phases?.[0];
  const p2Spec = bossSpec?.phases?.[1];
  const phase1 = {
    telegraphSec: Math.max(minTelegraphSec, p1Spec?.telegraphSec ?? 0.92),
    damage: p1Spec?.damage ?? 175,
    moveSpeed: p1Spec?.moveSpeed ?? 4.3,
    reach: p1Spec?.reach ?? 4.5,
    recoverSec: p1Spec?.recoverSec ?? 1.05
  };
  const phase2 = {
    telegraphSec: Math.max(minTelegraphSec, p2Spec?.telegraphSec ?? 0.82),
    damage: p2Spec?.damage ?? 230,
    moveSpeed: p2Spec?.moveSpeed ?? 6.2,
    reach: p2Spec?.reach ?? 5.2,
    recoverSec: p2Spec?.recoverSec ?? 0.65
  };

  const canonicalMaxHp = playerDefaults?.maxHp ?? 701;
  const showcaseMaxHp = playerDefaults?.showcaseScaling?.showcaseMaxHp ?? 1000;
  const defaultCrystals = playerDefaults?.healingCrystals ?? 3;
  let showcaseHpEnabled = Boolean(playerDefaults?.showcaseScaling?.enabledByDefault);

  const disposables = new DisposableGroup();
  let disposed = false;

  // Scene & Camera
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1018);
  scene.fog = new THREE.FogExp2(0x0d121d, 0.0165);

  const envMapHandle = createProceduralEnvMap(renderer, { preset: 'cathedral', disposables });
  scene.environment = envMapHandle.texture;
  scene.environmentIntensity = 0.92;

  const initW = renderer.domElement.clientWidth || window.innerWidth || 1280;
  const initH = renderer.domElement.clientHeight || window.innerHeight || 720;
  let viewWidth = initW;
  let viewHeight = initH;

  const camera = new THREE.PerspectiveCamera(46, initW / Math.max(1, initH), 0.1, 120);
  camera.position.set(0, 5.8, 16.0);
  const camLook = new THREE.Vector3(0, 2.0, -4);

  const bloomParams = { threshold: 0.72, strength: 0.44, radius: 0.58 };

  // Pre-allocated scratch math objects (0 per-frame allocations!)
  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _desiredPos = new THREE.Vector3();
  const _desiredLook = new THREE.Vector3();
  const _tmpVecA = new THREE.Vector3();
  const _tmpVecB = new THREE.Vector3();
  const _projVec = new THREE.Vector3();
  const _dummy = new THREE.Object3D();
  const _instColor = new THREE.Color();

  // State
  /** @type {'menu' | 'playing' | 'victory' | 'defeat'} */
  let state = 'menu';
  /** @type {WeaponId} */
  let weaponKey = getSavedWeaponId();
  let ironman = false;
  let lockOn = true;
  let hitstopTimer = 0;
  let shakeAmp = 0;
  let elapsedFight = 0;
  let parryCount = 0;
  let switchCount = 0;
  let parryFlashTimer = 0;
  let allyFlashTimer = 0;

  /** @type {{ action: string, expires: number } | null} */
  let inputBuffer = null;

  // Fight-scoped timer registry (all cleared cleanly on startFight() & dispose())
  /** @type {Set<ReturnType<typeof setTimeout>>} */
  const fightTimers = new Set();

  /**
   * @param {() => void} fn
   * @param {number} ms
   */
  function scheduleFightTimer(fn, ms) {
    const id = disposables.setTimeout(() => {
      fightTimers.delete(id);
      if (!disposed) fn();
    }, ms);
    fightTimers.add(id);
    return id;
  }

  function clearFightTimers() {
    for (const id of fightTimers) {
      disposables.clearTimeout(id);
    }
    fightTimers.clear();
  }

  /* =========================================================
   * 1. LIGHTING & SHADOW ARCHITECTURE
   * ========================================================= */
  const hemiLight = new THREE.HemisphereLight(0x88aae0, 0x3f2818, 0.88);
  scene.add(hemiLight);

  // Static Baked Moonlight Key (bakes Gothic architecture once; 0 per-frame shadow draws!)
  const moonKey = new THREE.DirectionalLight(0xd4e6ff, 1.0);
  moonKey.position.set(5, 24, 6);
  moonKey.castShadow = true;
  moonKey.shadow.mapSize.set(qualityCfg.staticShadowSize || 1024, qualityCfg.staticShadowSize || 1024);
  moonKey.shadow.bias = -0.0004;
  moonKey.shadow.camera.near = 2;
  moonKey.shadow.camera.far = 60;
  const staticFrustum = arenaRadius + 2.5;
  moonKey.shadow.camera.left = -staticFrustum;
  moonKey.shadow.camera.right = staticFrustum;
  moonKey.shadow.camera.top = staticFrustum;
  moonKey.shadow.camera.bottom = -staticFrustum;
  moonKey.shadow.autoUpdate = false;
  moonKey.shadow.needsUpdate = true;
  scene.add(moonKey);

  // Dynamic 14m x 14m 512^2 Actor Shadow Key (high/ultra ONLY; disabled on performance)
  const actorShadowKey = new THREE.DirectionalLight(0xd4e6ff, 0.65);
  actorShadowKey.position.set(5, 22, 6);
  actorShadowKey.target.position.set(0, 0, 0);
  actorShadowKey.castShadow = true;
  actorShadowKey.shadow.mapSize.set(512, 512);
  actorShadowKey.shadow.bias = -0.0005;
  actorShadowKey.shadow.camera.near = 2;
  actorShadowKey.shadow.camera.far = 48;
  actorShadowKey.shadow.camera.left = -7;
  actorShadowKey.shadow.camera.right = 7;
  actorShadowKey.shadow.camera.top = 7;
  actorShadowKey.shadow.camera.bottom = -7;
  actorShadowKey.shadow.autoUpdate = true;
  scene.add(actorShadowKey);
  scene.add(actorShadowKey.target);

  // Warm Firelight Rim Back-Fill
  const warmRim = new THREE.DirectionalLight(0xffa95c, 0.76);
  warmRim.position.set(-12, 9, -14);
  scene.add(warmRim);

  // Single Flickering Dynamic Accent PointLight (replaces 4 static wall PointLights!)
  const torchAccentLight = new THREE.PointLight(0xff8e36, 26, 30, 1.45);
  torchAccentLight.position.set(0, 4.4, 12.5);
  scene.add(torchAccentLight);

  /* =========================================================
   * 2. MERGED GOTHIC ROTUNDA ARCHITECTURE (6 STATIC DRAWS!)
   * ========================================================= */
  const pillarRingR = arenaRadius * 0.78;
  /** @type {Array<{ x: number, z: number, r: number }>} */
  const pillars = [];
  /** @type {Array<{ a: number, px: number, pz: number, bx: number, by: number, bz: number, phase: number }>} */
  const braziers = [];

  for (let i = 0; i < TORCH_COUNT; i++) {
    const a = (i / TORCH_COUNT) * Math.PI * 2 + Math.PI / 12;
    const px = Math.cos(a) * pillarRingR;
    const pz = Math.sin(a) * pillarRingR;
    pillars.push({ x: px, z: pz, r: 1.25 });
    braziers.push({
      a,
      px,
      pz,
      bx: Math.cos(a) * (pillarRingR - 1.18),
      by: 3.85,
      bz: Math.sin(a) * (pillarRingR - 1.18),
      phase: i * 1.15
    });
  }

  // Draw 1: Wet/Dry Basalt Cathedral Floor with Baked Torchlight Pools
  const floorPBR = createCathedralFloorPBR(512, { repeatX: 9, repeatY: 9, disposables });
  const floorGeo = buildSubdividedFloorDisc(arenaRadius + 1.8, 10, 48);
  bakeTorchLighting(floorGeo, braziers, 0.42, 0.16);
  disposables.trackGeometry(floorGeo);
  const floorMat = disposables.trackMaterial(new THREE.MeshStandardMaterial({
    map: floorPBR.map,
    normalMap: floorPBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: floorPBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.22,
    vertexColors: true
  }));
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Draw 2: 512px Engraved Brass Aincrad Medallion (4x less VRAM than 1024px)
  const medallionTex = createAincradMedallionTexture(512, disposables);
  const medallionGeo = disposables.trackGeometry(new THREE.PlaneGeometry(24.5, 24.5));
  const medallionMat = disposables.trackMaterial(new THREE.MeshStandardMaterial({
    map: medallionTex,
    transparent: true,
    opacity: 0.65,
    roughness: 0.25,
    metalness: 0.85,
    depthWrite: false
  }));
  const medallionMesh = new THREE.Mesh(medallionGeo, medallionMat);
  medallionMesh.rotation.x = -Math.PI / 2;
  medallionMesh.position.y = 0.015;
  medallionMesh.receiveShadow = true;
  scene.add(medallionMesh);

  // Draw 3: Merged Gothic Stone Rotunda (Wall + 12 Fluted Columns + Plinths + Capitals +
  //         Vault Ribs + Arches + Cornices + Oculus + Window Mullions + Dais + Throne + Banners + Door Frame)
  const wallPBR = createGothicStonePBR(512, { repeatX: 14, repeatY: 4, disposables });
  /** @type {THREE.BufferGeometry[]} */
  const stoneBatch = [];
  /** @type {THREE.BufferGeometry[]} */
  const metalBatch = [];
  /** @type {THREE.BufferGeometry[]} */
  const emissiveBatch = [];

  // Inward-facing Ashlar Rotunda Wall (flipped winding so FrontSide merges cleanly!)
  stoneBatch.push(prepareForMerge(
    new THREE.CylinderGeometry(arenaRadius + 1.2, arenaRadius + 1.2, 22, 48, 4, true),
    { matrix: makeTRS(0, 11, 0), colorHex: 0xa2a9b8, flipWinding: true }
  ));

  // Upper Stone Cornice Gallery Rings & Oculus Ring
  for (const cy of [9.2, 16.5]) {
    stoneBatch.push(prepareForMerge(
      new THREE.TorusGeometry(arenaRadius + 0.8, 0.42, 10, 48),
      { matrix: makeTRS(0, cy, 0, Math.PI / 2, 0, 0), colorHex: 0xbec5d4, uvScaleX: 0.6, uvScaleY: 0.15 }
    ));
  }
  stoneBatch.push(prepareForMerge(
    new THREE.TorusGeometry(6.8, 0.55, 12, 36),
    { matrix: makeTRS(0, 21.6, 0, Math.PI / 2, 0, 0), colorHex: 0xbec5d4, uvScaleX: 0.3, uvScaleY: 0.12 }
  ));

  // Oculus Moonlit Skylight Disc (merged into emissiveArchMerged!)
  emissiveBatch.push(prepareForMerge(
    new THREE.CircleGeometry(6.6, 36),
    { matrix: makeTRS(0, 21.8, 0, Math.PI / 2, 0, 0), colorHex: 0x74a4ee, colorMult: 1.1 }
  ));

  // 12 Fluted Gothic Columns + Bases + Capitals + Vault Ribs + Arches + Brass Rings + Iron Braziers
  const colWorldMat = new THREE.Matrix4();
  const partMat = new THREE.Matrix4();

  for (let i = 0; i < TORCH_COUNT; i++) {
    const br = braziers[i];
    const colRotY = -br.a + Math.PI / 2;
    colWorldMat.compose(
      new THREE.Vector3(br.px, 0, br.pz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, colRotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    // Stepped Octagonal Stone Plinth Bases
    partMat.copy(colWorldMat).multiply(makeTRS(0, 0.275, 0));
    stoneBatch.push(prepareForMerge(
      new THREE.CylinderGeometry(1.38, 1.48, 0.55, 8),
      { matrix: partMat, colorHex: 0xbec5d4, uvScaleX: 0.15, uvScaleY: 0.2 }
    ));
    partMat.copy(colWorldMat).multiply(makeTRS(0, 0.82, 0));
    stoneBatch.push(prepareForMerge(
      new THREE.CylinderGeometry(1.16, 1.28, 0.55, 8),
      { matrix: partMat, colorHex: 0xbec5d4, uvScaleX: 0.15, uvScaleY: 0.2 }
    ));

    // Fluted Octagonal Shaft (UV scaled 2/14 x 5/4 to match original pillar repeat!)
    partMat.copy(colWorldMat).multiply(makeTRS(0, 8.2, 0));
    stoneBatch.push(prepareForMerge(
      new THREE.CylinderGeometry(0.92, 1.02, 14.4, 8),
      { matrix: partMat, colorHex: 0xd0d4de, uvScaleX: 2 / 14, uvScaleY: 5 / 4 }
    ));

    // Flared Gothic Capital
    partMat.copy(colWorldMat).multiply(makeTRS(0, 15.8, 0));
    stoneBatch.push(prepareForMerge(
      new THREE.CylinderGeometry(1.42, 0.94, 1.25, 8),
      { matrix: partMat, colorHex: 0xbec5d4, uvScaleX: 0.15, uvScaleY: 0.25 }
    ));

    // Ceiling Vault Rib arching toward Oculus
    partMat.copy(colWorldMat).multiply(makeTRS(0, 18.8, -5.2, -0.48, 0, 0));
    stoneBatch.push(prepareForMerge(
      new THREE.BoxGeometry(0.46, 0.52, 11.8),
      { matrix: partMat, colorHex: 0xbec5d4, uvScaleX: 0.1, uvScaleY: 0.5 }
    ));

    // Connecting Gothic Arch Span between Pillar i and Pillar i+1
    const nextA = ((i + 1) / TORCH_COUNT) * Math.PI * 2 + Math.PI / 12;
    const midA = (br.a + nextA) / 2;
    const chordHalf = pillarRingR * Math.sin(Math.PI / TORCH_COUNT);
    stoneBatch.push(prepareForMerge(
      new THREE.TorusGeometry(chordHalf, 0.34, 8, 16, Math.PI),
      {
        matrix: makeTRS(
          Math.cos(midA) * pillarRingR,
          15.2,
          Math.sin(midA) * pillarRingR,
          0,
          -midA + Math.PI / 2,
          0
        ),
        colorHex: 0xbec5d4,
        uvScaleX: 0.2,
        uvScaleY: 0.15
      }
    ));

    // Gilded Brass Architectural Rings (3 per column -> metalBatch)
    for (const ry of [1.2, 6.2, 14.8]) {
      partMat.copy(colWorldMat).multiply(makeTRS(0, ry, 0, Math.PI / 2, 0, 0));
      metalBatch.push(prepareForMerge(
        new THREE.TorusGeometry(0.98, 0.055, 8, 16),
        { matrix: partMat, colorHex: 0xc9a96e }
      ));
    }

    // Sculpted Wrought-Iron Brazier Bracket & Bowl (-> metalBatch) + Glowing Coals (-> emissiveBatch)
    const sconceZ = -1.18;
    partMat.copy(colWorldMat).multiply(makeTRS(0, 3.15, sconceZ + 0.22));
    metalBatch.push(prepareForMerge(
      new THREE.BoxGeometry(0.16, 0.16, 0.72),
      { matrix: partMat, colorHex: 0x252830 }
    ));
    partMat.copy(colWorldMat).multiply(makeTRS(0, 3.42, sconceZ));
    metalBatch.push(prepareForMerge(
      new THREE.CylinderGeometry(0.42, 0.18, 0.44, 8),
      { matrix: partMat, colorHex: 0x252830 }
    ));
    partMat.copy(colWorldMat).multiply(makeTRS(0, 3.64, sconceZ, 0, 0, 0, 1, 0.45, 1));
    emissiveBatch.push(prepareForMerge(
      new THREE.SphereGeometry(0.28, 8, 6),
      { matrix: partMat, colorHex: 0xff6218, colorMult: 2.2 }
    ));
  }

  // 5 Glowing Gothic Lancet Windows behind North Throne Dais
  const winDummy = new THREE.Object3D();
  for (let w = -2; w <= 2; w++) {
    const wa = -Math.PI / 2 + w * 0.16;
    const wx = Math.cos(wa) * (arenaRadius + 0.88);
    const wz = Math.sin(wa) * (arenaRadius + 0.88);
    winDummy.position.set(wx, 8.8, wz);
    winDummy.lookAt(0, 8.8, 0);
    winDummy.updateMatrix();

    emissiveBatch.push(prepareForMerge(
      new THREE.PlaneGeometry(1.55, 8.2),
      { matrix: winDummy.matrix, colorHex: 0x7eb0ff, colorMult: 1.35 }
    ));
    stoneBatch.push(prepareForMerge(
      new THREE.BoxGeometry(0.14, 8.4, 0.25),
      { matrix: winDummy.matrix, colorHex: 0xbec5d4, uvScaleX: 0.05, uvScaleY: 0.4 }
    ));
    for (const hy of [-1.6, 1.6]) {
      partMat.copy(winDummy.matrix).multiply(makeTRS(0, hy, 0));
      stoneBatch.push(prepareForMerge(
        new THREE.BoxGeometry(1.7, 0.14, 0.25),
        { matrix: partMat, colorHex: 0xbec5d4, uvScaleX: 0.1, uvScaleY: 0.05 }
      ));
    }
  }

  // Stepped North Boss Dais + Obsidian Throne + Crimson Guild Banners + South Bronze Entry Doors
  const daisZ = -(arenaRadius - 4.2);
  stoneBatch.push(prepareForMerge(
    new THREE.CylinderGeometry(5.6, 6.2, 0.45, 24),
    { matrix: makeTRS(0, 0.22, daisZ), colorHex: 0xbec5d4, uvScaleX: 0.3, uvScaleY: 0.1 }
  ));
  stoneBatch.push(prepareForMerge(
    new THREE.CylinderGeometry(4.2, 4.7, 0.45, 24),
    { matrix: makeTRS(0, 0.66, daisZ - 0.5), colorHex: 0xbec5d4, uvScaleX: 0.25, uvScaleY: 0.1 }
  ));
  stoneBatch.push(prepareForMerge(
    new THREE.BoxGeometry(2.8, 1.2, 2.0),
    { matrix: makeTRS(0, 1.48, daisZ - 1.0), colorHex: 0x381920, uvScaleX: 0.1, uvScaleY: 0.1 }
  ));
  stoneBatch.push(prepareForMerge(
    new THREE.BoxGeometry(3.2, 4.4, 0.5),
    { matrix: makeTRS(0, 3.1, daisZ - 1.8), colorHex: 0x381920, uvScaleX: 0.12, uvScaleY: 0.25 }
  ));
  metalBatch.push(prepareForMerge(
    new THREE.ConeGeometry(1.2, 1.5, 4),
    { matrix: makeTRS(0, 6.0, daisZ - 1.8, 0, Math.PI / 4, 0), colorHex: 0xc9a96e }
  ));

  // Flanking Crimson Heraldic Banners + Brass Rods
  for (const bx of [-4.8, 4.8]) {
    stoneBatch.push(prepareForMerge(
      new THREE.BoxGeometry(1.45, 6.2, 0.05),
      { matrix: makeTRS(bx, 6.4, daisZ - 1.4), colorHex: 0x8f1a2c, uvScaleX: 0.08, uvScaleY: 0.25 }
    ));
    metalBatch.push(prepareForMerge(
      new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8),
      { matrix: makeTRS(bx, 9.5, daisZ - 1.4, 0, 0, Math.PI / 2), colorHex: 0xc9a96e }
    ));
  }

  // South Monumental Relief Bronze Entry Doors
  stoneBatch.push(prepareForMerge(
    new THREE.BoxGeometry(6.8, 8.8, 0.9),
    { matrix: makeTRS(0, 4.4, arenaRadius + 0.1), colorHex: 0xbec5d4, uvScaleX: 0.25, uvScaleY: 0.35 }
  ));
  metalBatch.push(prepareForMerge(
    new THREE.BoxGeometry(5.6, 7.8, 0.55),
    { matrix: makeTRS(0, 3.9, arenaRadius - 0.3), colorHex: 0x5c4630 }
  ));

  // Finalize Draw 3 (rotundaStoneMerged) with baked warm torchlight pools
  const rotundaStoneGeo = mergeAndDispose(stoneBatch);
  bakeTorchLighting(rotundaStoneGeo, braziers, 0.36, 0.08);
  disposables.trackGeometry(rotundaStoneGeo);
  const rotundaStoneMat = disposables.trackMaterial(new THREE.MeshStandardMaterial({
    map: wallPBR.map,
    normalMap: wallPBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.76,
    metalness: 0.16,
    vertexColors: true
  }));
  const rotundaStoneMesh = new THREE.Mesh(rotundaStoneGeo, rotundaStoneMat);
  rotundaStoneMesh.castShadow = true;
  rotundaStoneMesh.receiveShadow = true;
  scene.add(rotundaStoneMesh);

  // Finalize Draw 4 (metalTrimMerged: Brass Rings, Iron Braziers, Throne Crown, Bronze Doors)
  const metalTrimGeo = disposables.trackGeometry(mergeAndDispose(metalBatch));
  const metalTrimMat = disposables.trackMaterial(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.86
  }));
  const metalTrimMesh = new THREE.Mesh(metalTrimGeo, metalTrimMat);
  metalTrimMesh.castShadow = true;
  metalTrimMesh.receiveShadow = true;
  scene.add(metalTrimMesh);

  // Finalize Draw 5 (emissiveArchMerged: 5 Lancet Windows + 12 Glowing Coals + Oculus Sky)
  const emissiveArchGeo = disposables.trackGeometry(mergeAndDispose(emissiveBatch));
  const emissiveArchMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true
  }));
  const emissiveArchMesh = new THREE.Mesh(emissiveArchGeo, emissiveArchMat);
  scene.add(emissiveArchMesh);

  // Draw 6: Volumetric Moonlight God-Ray Cone
  const moonShaftGeo = disposables.trackGeometry(new THREE.CylinderGeometry(5.8, 11.8, 21.5, 32, 1, true));
  const moonShaftMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: 0x7da8e8,
    transparent: true,
    opacity: 0.055,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const moonShaft = new THREE.Mesh(moonShaftGeo, moonShaftMat);
  moonShaft.position.y = 10.8;
  scene.add(moonShaft);

  /* =========================================================
   * 3. INSTANCED TORCH FLAMES, HALOS + 5 HDR EMITTERS & GPU EMBERS (3 DRAWS!)
   * ========================================================= */
  const glowSpriteTex = createGlowSpriteTexture({
    inner: 'rgba(255,255,255,1.0)',
    mid: 'rgba(255,255,255,0.34)',
    size: 64
  }, disposables);

  // Draw 7: 24 Instanced Dual-Layer Torch Flames (12 outer amber + 12 inner bright core -> 1 draw!)
  const flameConeGeo = disposables.trackGeometry(new THREE.ConeGeometry(0.24, 0.88, 7));
  flameConeGeo.translate(0, 0.44, 0);
  const flameInstMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const torchFlameInstanced = new THREE.InstancedMesh(flameConeGeo, flameInstMat, TORCH_COUNT * 2);
  torchFlameInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  torchFlameInstanced.frustumCulled = false;

  const outerFlameCol = new THREE.Color(0xff7b24).multiplyScalar(1.35);
  const innerFlameCol = new THREE.Color(0xfff0b8).multiplyScalar(1.65);
  for (let i = 0; i < TORCH_COUNT; i++) {
    torchFlameInstanced.setColorAt(i * 2, outerFlameCol);
    torchFlameInstanced.setColorAt(i * 2 + 1, innerFlameCol);
  }
  if (torchFlameInstanced.instanceColor) {
    torchFlameInstanced.instanceColor.needsUpdate = true;
  }
  scene.add(torchFlameInstanced);

  // Draw 8: Batched Billboarded Glow Halos (12 Torch Halos + 5 Signature SAO Boss HDR Emitters -> 1 draw!)
  // Slots 0..11: Braziers
  // Slot 12: Sword Skill Blade Flare
  // Slot 13: Parry Flash
  // Slot 14: Illfang Eyes Glow
  // Slot 15: Nodachi Crimson Aura (Phase 2)
  // Slot 16: Victory Portal Azure Ring Glow
  const HALO_TOTAL = TORCH_COUNT + 5;
  const haloQuadGeo = disposables.trackGeometry(new THREE.PlaneGeometry(1, 1));
  const haloInstMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    map: glowSpriteTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true
  }));
  const glowHaloInstanced = new THREE.InstancedMesh(haloQuadGeo, haloInstMat, HALO_TOTAL);
  glowHaloInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  glowHaloInstanced.frustumCulled = false;
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const torchHaloCol = new THREE.Color(0xff9838);
  for (let i = 0; i < HALO_TOTAL; i++) {
    glowHaloInstanced.setMatrixAt(i, zeroMat);
    glowHaloInstanced.setColorAt(i, i < TORCH_COUNT ? torchHaloCol : new THREE.Color(0xffffff));
  }
  if (glowHaloInstanced.instanceColor) {
    glowHaloInstanced.instanceColor.setUsage(THREE.DynamicDrawUsage);
    glowHaloInstanced.instanceColor.needsUpdate = true;
  }
  scene.add(glowHaloInstanced);

  // Draw 9: Pure GPU Shader Atmospheric Embers (140 particles, 0 CPU updates, 0 VBO uploads!)
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberSeed = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i++) {
    const a = ((i * 2.3999632) % (Math.PI * 2));
    const r = 2.0 + ((i * 0.6180339) % 1) * (arenaRadius - 4.0);
    emberPos[i * 3] = Math.cos(a) * r;
    emberPos[i * 3 + 1] = ((i * 0.3719) % 1) * 14.0;
    emberPos[i * 3 + 2] = Math.sin(a) * r;
    emberSeed[i * 3] = i * 1.73;
    emberSeed[i * 3 + 1] = 0.42 + ((i * 0.293) % 1) * 0.36;
    emberSeed[i * 3 + 2] = 0.20 + ((i * 0.471) % 1) * 0.14;
  }
  const emberGeo = disposables.trackGeometry(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(emberSeed, 3));
  const emberMat = disposables.trackMaterial(new THREE.ShaderMaterial({
    vertexShader: EMBER_VERT,
    fragmentShader: EMBER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uMap: { value: glowSpriteTex }
    }
  }));
  const arenaEmbers = new THREE.Points(emberGeo, emberMat);
  scene.add(arenaEmbers);

  /* =========================================================
   * 4. VICTORY TELEPORT PORTAL (Hidden during fight!)
   * ========================================================= */
  const portalZ = -(arenaRadius - 7.5);
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, 3.0, portalZ);
  portalGroup.visible = false;
  const portalRingGeo = disposables.trackGeometry(new THREE.TorusGeometry(2.35, 0.14, 14, 56));
  const portalRingMat = disposables.trackMaterial(new THREE.MeshStandardMaterial({
    color: 0x7ceeff,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.8
  }));
  const portalRingMesh = new THREE.Mesh(portalRingGeo, portalRingMat);
  const portalCoreGeo = disposables.trackGeometry(new THREE.CircleGeometry(2.2, 36));
  const portalCoreMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: 0x9be7ff,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide
  }));
  const portalCoreMesh = new THREE.Mesh(portalCoreGeo, portalCoreMat);
  portalGroup.add(portalRingMesh, portalCoreMesh);
  scene.add(portalGroup);

  /* =========================================================
   * 5. ENTITIES, POOLED VFX, CONTACT SHADOWS & RING-BUFFER TRAIL
   * ========================================================= */
  let playerRig = buildMergedHeroRig(0x171a22, 0xc9a96e, getWeaponSpec(weaponKey), false);
  scene.add(playerRig.root);
  /** @type {{ scene: THREE.Group, dispose: () => void } | null} */
  let playerCustomGlb = null;

  const allyRig = buildMergedHeroRig(0x8c1e2e, 0xf3efe6, getWeaponSpec('rapier'), true);
  scene.add(allyRig.root);
  disposables.trackObject3D(allyRig.root, { disposeTextures: false, removeFromParent: true });
  /** @type {{ scene: THREE.Group, dispose: () => void } | null} */
  let allyCustomGlb = null;

  const bossRig = buildMergedIllfangRig();
  scene.add(bossRig.root);
  scene.add(bossRig.thrownAxeMesh);
  scene.add(bossRig.thrownShieldMesh);
  disposables.trackObject3D(bossRig.root, { disposeTextures: false, removeFromParent: true });
  disposables.trackObject3D(bossRig.thrownAxeMesh, { disposeTextures: false, removeFromParent: true });
  disposables.trackObject3D(bossRig.thrownShieldMesh, { disposeTextures: false, removeFromParent: true });
  /** @type {{ scene: THREE.Group, dispose: () => void } | null} */
  let bossCustomGlb = null;

  const player = {
    x: 0,
    z: 10.2,
    yaw: Math.PI,
    hp: showcaseHpEnabled ? showcaseMaxHp : canonicalMaxHp,
    hpMax: showcaseHpEnabled ? showcaseMaxHp : canonicalMaxHp,
    crystals: defaultCrystals,
    action: 'idle',
    timer: 0,
    comboStep: 0,
    hitApplied: false,
    invuln: 0,
    parryWindow: 0,
    switchCooldown: 0
  };

  const ally = {
    x: -3.2,
    z: 10.6,
    yaw: Math.PI,
    aggroTimer: 0,
    attackCd: 0.8,
    dashTimer: 0
  };

  const boss = {
    x: 0,
    z: -7.6,
    yaw: 0,
    hp: bossTotalHp,
    hpMax: bossTotalHp,
    phase: 1,
    state: 'idle',
    attackType: 'cleave',
    timer: 1.1,
    hitApplied: false,
    target: 'player'
  };

  // Thrown props state (pooled, 0 runtime allocations)
  const thrownAxe = { active: false, vx: 0, vy: 0, vz: 0, life: 0 };
  const thrownShield = { active: false, vx: 0, vy: 0, vz: 0, life: 0 };

  // Place initial poses cleanly for orbiting menu preview
  playerRig.root.position.set(player.x, 0, player.z);
  playerRig.root.rotation.y = player.yaw;
  allyRig.root.position.set(ally.x, 0, ally.z);
  allyRig.root.rotation.y = ally.yaw;
  bossRig.root.position.set(boss.x, 0, boss.z);
  bossRig.root.rotation.y = boss.yaw;

  // Batched Contact Shadow Decals (1 draw call on `performance`, hidden on `high`/`ultra`)
  const contactTex = createContactShadowTexture(128, disposables);
  const contactGeo = disposables.trackGeometry(new THREE.PlaneGeometry(1, 1));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  }));
  const contactShadowInstanced = new THREE.InstancedMesh(contactGeo, contactMat, 3);
  contactShadowInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  contactShadowInstanced.frustumCulled = false;
  scene.add(contactShadowInstanced);

  // Telegraph Ring (strictly hidden whenever opacity <= 0.001!)
  const telegraphGeo = disposables.trackGeometry(new THREE.RingGeometry(0.45, 4.8, 48));
  const telegraphMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: 0xe13d52,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const telegraphRing = new THREE.Mesh(telegraphGeo, telegraphMat);
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.04;
  telegraphRing.visible = false;
  scene.add(telegraphRing);

  // Heal Aura Cylinder (strictly hidden whenever opacity <= 0.001!)
  const healAuraGeo = disposables.trackGeometry(new THREE.CylinderGeometry(0.95, 1.15, 2.5, 24, 1, true));
  const healAuraMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const healAura = new THREE.Mesh(healAuraGeo, healAuraMat);
  healAura.visible = false;
  scene.add(healAura);

  // Pooled Combat VFX (`VfxPool`: 1 spark draw + 1 shatter draw + pooled shockwaves)
  const vfxPool = new VfxPool(scene, { sparkCapacity: 256, shatterCapacity: 220, shockwaveCapacity: 6 });
  disposables.track(vfxPool);

  // Fixed Ring-Buffer Sword Skill Ribbon Trail (0 allocations, 0 `unshift()`!)
  const trailPositions = new Float32Array(MAX_TRAIL_SEG * 2 * 3);
  const trailIndices = [];
  for (let i = 0; i < MAX_TRAIL_SEG - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    trailIndices.push(a, b, c, b, d, c);
  }
  const trailGeo = disposables.trackGeometry(new THREE.BufferGeometry());
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setIndex(trailIndices);
  const trailMat = disposables.trackMaterial(new THREE.MeshBasicMaterial({
    color: getWeaponSpec(weaponKey).trailHex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  trailMesh.visible = false;
  scene.add(trailMesh);

  const trailTips = new Float32Array(MAX_TRAIL_SEG * 3);
  const trailBases = new Float32Array(MAX_TRAIL_SEG * 3);
  let trailHead = 0;
  let trailCount = 0;

  function clearSwordTrail() {
    trailHead = 0;
    trailCount = 0;
    trailMesh.visible = false;
  }

  function pushTrailSample(tx, ty, tz, bx, by, bz) {
    trailHead = (trailHead - 1 + MAX_TRAIL_SEG) % MAX_TRAIL_SEG;
    const o = trailHead * 3;
    trailTips[o] = tx;
    trailTips[o + 1] = ty;
    trailTips[o + 2] = tz;
    trailBases[o] = bx;
    trailBases[o + 1] = by;
    trailBases[o + 2] = bz;
    if (trailCount < MAX_TRAIL_SEG) trailCount++;
  }

  function updateTrailMesh() {
    if (trailCount < 2) {
      trailMesh.visible = false;
      return;
    }
    trailMesh.visible = true;
    const posArr = /** @type {Float32Array} */ (trailGeo.attributes.position.array);
    const lastOffset = trailCount - 1;
    for (let i = 0; i < MAX_TRAIL_SEG; i++) {
      const slot = (trailHead + Math.min(i, lastOffset)) % MAX_TRAIL_SEG;
      const src = slot * 3;
      const dst = i * 6;
      posArr[dst] = trailTips[src];
      posArr[dst + 1] = trailTips[src + 1];
      posArr[dst + 2] = trailTips[src + 2];
      posArr[dst + 3] = trailBases[src];
      posArr[dst + 4] = trailBases[src + 1];
      posArr[dst + 5] = trailBases[src + 2];
    }
    trailGeo.attributes.position.needsUpdate = true;
  }

  /* =========================================================
   * 6. STATIC BAKED SHADOW + DYNAMIC ACTOR SHADOW MANAGEMENT
   * ========================================================= */
  let staticBakePhase = 0; // 1 = baking static architecture this frame; 0 = steady state

  function setActorsCastShadow(enabled) {
    playerRig.root.traverse((n) => { if (/** @type {any} */ (n).isMesh) n.castShadow = enabled; });
    allyRig.root.traverse((n) => { if (/** @type {any} */ (n).isMesh) n.castShadow = enabled; });
    bossRig.root.traverse((n) => { if (/** @type {any} */ (n).isMesh) n.castShadow = enabled; });
  }

  /**
   * Apply quality configuration cleanly (shadow resolution, contact vs dynamic shadows,
   * HDR emitter intensity, ember DPR).
   * @param {QualityConfig} qCfg
   */
  function applyQualityConfig(qCfg) {
    qualityCfg = { ...qCfg };
    const useContactOnly = !!qualityCfg.useContactShadowOnly;

    // Resize static shadow map if tier changed between 1024 and 2048
    const targetStaticSize = qualityCfg.staticShadowSize || 1024;
    if (moonKey.shadow.mapSize.x !== targetStaticSize) {
      if (moonKey.shadow.map) {
        moonKey.shadow.map.dispose();
        moonKey.shadow.map = null;
      }
      moonKey.shadow.mapSize.set(targetStaticSize, targetStaticSize);
    }

    if (useContactOnly) {
      // Performance tier: 1-time static rotunda bake + contact decals (0 shadow pass draws/frame!)
      moonKey.intensity = 1.65;
      actorShadowKey.visible = false;
      actorShadowKey.castShadow = false;
      actorShadowKey.intensity = 0;
      contactShadowInstanced.visible = true;

      rotundaStoneMesh.castShadow = true;
      metalTrimMesh.castShadow = true;
      setActorsCastShadow(false);

      moonKey.shadow.autoUpdate = false;
      moonKey.shadow.needsUpdate = true;
      adaptiveRenderer.setShadowAutoUpdate(false);
      adaptiveRenderer.markShadowDirty();
      staticBakePhase = 0;
    } else {
      // High / Ultra tier: 1-time static rotunda bake + tight 14m x 14m 512^2 dynamic actor shadow!
      moonKey.intensity = 0.90;
      actorShadowKey.visible = true;
      actorShadowKey.castShadow = true;
      actorShadowKey.intensity = 0.75;
      contactShadowInstanced.visible = false;

      // Stage 1: bake ONLY static cathedral architecture into moonKey on the next rendered frame
      rotundaStoneMesh.castShadow = true;
      metalTrimMesh.castShadow = true;
      setActorsCastShadow(false);
      moonKey.shadow.autoUpdate = false;
      moonKey.shadow.needsUpdate = true;
      actorShadowKey.shadow.autoUpdate = false;
      actorShadowKey.shadow.needsUpdate = false;
      adaptiveRenderer.setShadowAutoUpdate(true);
      adaptiveRenderer.markShadowDirty();
      staticBakePhase = 1;
    }

    emberMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }

  /* =========================================================
   * 7. LAZY GLB HOT-SWAP (0 BYTES WHEN `enabled: []`)
   * ========================================================= */
  /**
   * @param {'player' | 'ally' | 'boss' | null} [onlySlot=null]
   */
  async function loadOptionalGlbs(onlySlot = null) {
    /**
     * @param {string} filename
     * @param {THREE.Group} targetRoot
     * @param {THREE.Group} fallbackBody
     * @param {number} targetHeight
     * @param {(handle: { scene: THREE.Group, dispose: () => void }) => void} onAssign
     */
    const trySwap = async (filename, targetRoot, fallbackBody, targetHeight, onAssign) => {
      const loaded = await tryLoadCustomGlb(filename, {
        targetHeight,
        castShadow: !qualityCfg.useContactShadowOnly && staticBakePhase === 0,
        receiveShadow: true
      });
      if (!loaded) return;
      if (disposed) {
        loaded.dispose();
        return;
      }
      fallbackBody.visible = false;
      targetRoot.add(loaded.scene);
      onAssign(loaded);
    };

    if (!onlySlot || onlySlot === 'player') {
      await trySwap('player_swordsman.glb', playerRig.root, playerRig.body, 1.72, (h) => {
        if (playerCustomGlb) playerCustomGlb.dispose();
        playerCustomGlb = h;
      });
    }
    if (!onlySlot || onlySlot === 'ally') {
      await trySwap('ally_rapier_fencer.glb', allyRig.root, allyRig.body, 1.62, (h) => {
        if (allyCustomGlb) allyCustomGlb.dispose();
        allyCustomGlb = h;
      });
    }
    if (!onlySlot || onlySlot === 'boss') {
      await trySwap('boss_illfang.glb', bossRig.root, bossRig.body, 2.75, (h) => {
        if (bossCustomGlb) bossCustomGlb.dispose();
        bossCustomGlb = h;
      });
    }
  }

  /* =========================================================
   * 8. DIRTY-CHECKED HUD & RETICLE EMISSION (0 GC!)
   * ========================================================= */
  const hudSnapshot = {
    scene: /** @type {'boss'} */ ('boss'),
    state: /** @type {'menu' | 'playing' | 'victory' | 'defeat'} */ ('menu'),
    weaponId: weaponKey,
    playerHp: player.hp,
    playerHpMax: player.hpMax,
    showcaseHp: showcaseHpEnabled,
    crystals: player.crystals,
    crystalsMax: defaultCrystals,
    switchCooldown: 0,
    switchCooldownMax: SWITCH_COOLDOWN_SEC,
    bossHp: boss.hp,
    bossHpMax: boss.hpMax,
    bossPhase: boss.phase,
    bossState: boss.state,
    bossBarsLeft: bossHpBars,
    bossBarsTotal: bossHpBars,
    bossName,
    bossTitle,
    elapsedSec: 0,
    lockOn,
    parries: 0,
    switches: 0,
    ironman,
    reticleX: 0,
    reticleY: 0,
    reticleVisible: false,
    reticleStagger: false
  };

  const reticleState = { x: 0, y: 0, visible: false, stagger: false };
  let lastHudEmitMs = -1000;
  let lastHudKey = '';
  let lastReticleVisible = false;
  let lastReticleStagger = false;
  let lastReticleX = -9999;
  let lastReticleY = -9999;

  /**
   * Populate & emit dirty-checked HUD snapshot.
   * @param {boolean} [force=false]
   */
  function emitHud(force = false) {
    if (!callbacks.onHud) return;
    if (!force && state !== 'playing') return;

    const nowMs = performance.now();
    const barSize = boss.hpMax / bossHpBars;
    const barsLeft = boss.hp <= 0 ? 0 : Math.ceil(boss.hp / barSize);
    const swTenths = Math.ceil(Math.max(0, player.switchCooldown) * 10);
    const elapsedTenths = Math.floor(elapsedFight * 2); // 0.5s granularity keeps timer smooth with low traffic

    const key = `${state}|${weaponKey}|${player.hp}|${player.hpMax}|${showcaseHpEnabled ? 1 : 0}|${player.crystals}|${swTenths}|${boss.hp}|${boss.phase}|${boss.state}|${barsLeft}|${lockOn ? 1 : 0}|${elapsedTenths}|${ironman ? 1 : 0}`;
    if (!force && key === lastHudKey) return;
    if (!force && (nowMs - lastHudEmitMs) < 50) return;

    lastHudKey = key;
    lastHudEmitMs = nowMs;

    hudSnapshot.state = state;
    hudSnapshot.weaponId = weaponKey;
    hudSnapshot.playerHp = player.hp;
    hudSnapshot.playerHpMax = player.hpMax;
    hudSnapshot.showcaseHp = showcaseHpEnabled;
    hudSnapshot.crystals = player.crystals;
    hudSnapshot.switchCooldown = Math.max(0, player.switchCooldown);
    hudSnapshot.bossHp = boss.hp;
    hudSnapshot.bossHpMax = boss.hpMax;
    hudSnapshot.bossPhase = boss.phase;
    hudSnapshot.bossState = boss.state;
    hudSnapshot.bossBarsLeft = barsLeft;
    hudSnapshot.elapsedSec = elapsedFight;
    hudSnapshot.lockOn = lockOn;
    hudSnapshot.parries = parryCount;
    hudSnapshot.switches = switchCount;
    hudSnapshot.ironman = ironman;

    callbacks.onHud(hudSnapshot);
  }

  /**
   * Project 3D world point to screen coordinates without allocating.
   * @param {number} wx
   * @param {number} wy
   * @param {number} wz
   * @param {{ x: number, y: number, visible: boolean }} out
   */
  function projectToScreen(wx, wy, wz, out) {
    _projVec.set(wx, wy, wz).project(camera);
    out.visible = _projVec.z < 1.0 && _projVec.z > -1.0;
    out.x = (_projVec.x * 0.5 + 0.5) * viewWidth;
    out.y = (-_projVec.y * 0.5 + 0.5) * viewHeight;
  }

  const _dmgScreen = { x: 0, y: 0, visible: false };

  function emitReticle(forceHide = false) {
    const show = !forceHide && state === 'playing' && lockOn && boss.state !== 'dead';
    let rx = 0;
    let ry = 0;
    let vis = false;
    const stag = boss.state === 'stagger';

    if (show) {
      projectToScreen(boss.x, 1.85, boss.z, _dmgScreen);
      rx = _dmgScreen.x;
      ry = _dmgScreen.y;
      vis = _dmgScreen.visible;
    }

    const changed = vis !== lastReticleVisible ||
      stag !== lastReticleStagger ||
      (vis && (Math.abs(rx - lastReticleX) >= 0.35 || Math.abs(ry - lastReticleY) >= 0.35));

    if (!changed) return;

    lastReticleVisible = vis;
    lastReticleStagger = stag;
    lastReticleX = rx;
    lastReticleY = ry;

    reticleState.x = rx;
    reticleState.y = ry;
    reticleState.visible = vis;
    reticleState.stagger = stag;

    hudSnapshot.reticleX = rx;
    hudSnapshot.reticleY = ry;
    hudSnapshot.reticleVisible = vis;
    hudSnapshot.reticleStagger = stag;

    if (callbacks.onReticle) {
      callbacks.onReticle(reticleState);
    }
  }

  /* =========================================================
   * 9. COMBAT MECHANICS (PRESERVED + BUG-FIXED)
   * ========================================================= */

  function queueAction(action) {
    if (state !== 'playing') return;
    inputBuffer = { action, expires: performance.now() + 140 };
  }

  function faceBoss(ent) {
    const dx = boss.x - ent.x;
    const dz = boss.z - ent.z;
    if (dx * dx + dz * dz > 0.00001) {
      ent.yaw = Math.atan2(dx, dz);
    }
  }

  function startPlayerAction(act) {
    const spec = getWeaponSpec(weaponKey);
    if (act === 'attack') {
      player.action = 'attack';
      player.timer = 0.34;
      player.comboStep = (player.comboStep + 1) % 3;
      player.hitApplied = false;
      faceBoss(player);
      audio.playSlash(false);
    } else if (act === 'skill') {
      player.action = 'skill';
      player.timer = 0.46;
      player.hitApplied = false;
      faceBoss(player);
      audio.playSkillCharge();
      audio.playSlash(true);
      callbacks.onToast?.(spec.skillName, spec.trailCss);
    } else if (act === 'parry') {
      player.action = 'parry';
      player.timer = 0.38;
      player.parryWindow = 0.28;
      faceBoss(player);
    } else if (act === 'dodge') {
      player.action = 'dodge';
      player.timer = 0.38;
      player.invuln = 0.34;
      audio.playDodge();
      vfxPool.spawnSparks(player.x, 0.25, player.z, 0xd8bd86, 16, 3.6);
    }
  }

  function consumeBuffer() {
    if (!inputBuffer) return;
    if (performance.now() > inputBuffer.expires) {
      inputBuffer = null;
      return;
    }
    if (player.action === 'idle') {
      const act = inputBuffer.action;
      inputBuffer = null;
      startPlayerAction(act);
    }
  }

  function triggerSwitch() {
    if (state !== 'playing' || player.switchCooldown > 0 || boss.state === 'dead') return;
    player.switchCooldown = SWITCH_COOLDOWN_SEC;
    switchCount++;
    ally.aggroTimer = 5.8;
    ally.dashTimer = 0.35;
    allyFlashTimer = 0.42;
    boss.target = 'ally';
    audio.playSwitch();
    callbacks.onToast?.('SWITCH — 細劍隊友切入承接仇恨', '#8ae8ff');
    vfxPool.spawnSparks(ally.x, 1.1, ally.z, 0x7ceeff, 32, 6.0);
    emitHud(true);
  }

  function triggerHeal() {
    if (state !== 'playing' || player.crystals <= 0 || player.hp >= player.hpMax) return;
    player.crystals--;
    const gain = Math.round(player.hpMax * 0.38);
    player.hp = Math.min(player.hpMax, player.hp + gain);
    healAuraMat.opacity = 0.85;
    healAura.visible = true;
    audio.playHealCrystal();
    callbacks.onToast?.(`HEALING CRYSTAL +${gain} HP`, '#5eead4');
    vfxPool.spawnSparks(player.x, 0.85, player.z, 0x34d399, 36, 4.8);
    emitHud(true);
  }

  function triggerPhase2() {
    boss.phase = 2;
    boss.state = 'recover';
    boss.timer = 1.4;
    hitstopTimer = 0.25;
    shakeAmp = 0.55;
    audio.playPhase2Unsheathe();
    audio.setBossPhase(2);

    bossRig.axeGroup.visible = false;
    bossRig.shield.visible = false;
    bossRig.nodachiGroup.visible = true;
    bossRig.eyeMat.emissive.setHex(0xff2244);

    // Launch pooled discarded bone axe & round shield (0 runtime clones / 0 leaks!)
    bossRig.thrownAxeMesh.position.set(boss.x, 1.8, boss.z);
    bossRig.thrownAxeMesh.rotation.set(0, boss.yaw, 0);
    bossRig.thrownAxeMesh.visible = true;
    thrownAxe.active = true;
    thrownAxe.vx = 6.5;
    thrownAxe.vy = 5.5;
    thrownAxe.vz = 2.0;
    thrownAxe.life = 2.5;

    bossRig.thrownShieldMesh.position.set(boss.x, 1.6, boss.z);
    bossRig.thrownShieldMesh.rotation.set(0, boss.yaw, 0);
    bossRig.thrownShieldMesh.visible = true;
    thrownShield.active = true;
    thrownShield.vx = -6.2;
    thrownShield.vy = 4.8;
    thrownShield.vz = -1.5;
    thrownShield.life = 2.5;

    vfxPool.spawnSparks(boss.x, 1.8, boss.z, 0xe13d52, 85, 9.5);
    const title = 'PHASE II · 情報差殺機';
    const subtitle = '伊爾方拋棄骨斧與圓盾，拔出雙手野太刀';
    if (callbacks.onPhase2) {
      callbacks.onPhase2(title, subtitle);
    } else if (callbacks.onBanner) {
      callbacks.onBanner(title, subtitle);
    }
    emitHud(true);
  }

  /**
   * @param {number} amount
   * @param {boolean} [isSkill=false]
   */
  function damageBoss(amount, isSkill = false) {
    if (boss.state === 'dead') return;
    const isBreak = boss.state === 'stagger';
    const mult = isBreak ? 1.75 : 1.0;
    const dmg = Math.round(amount * mult);
    boss.hp = Math.max(0, boss.hp - dmg);
    audio.playHit(isSkill || isBreak);
    vfxPool.spawnSparks(
      boss.x,
      1.6,
      boss.z,
      isSkill ? getWeaponSpec(weaponKey).trailHex : 0xffd57a,
      isSkill ? 38 : 18,
      7.8
    );
    hitstopTimer = isSkill ? 0.065 : 0.032;
    shakeAmp = isSkill ? 0.28 : 0.12;

    if (callbacks.onDamage) {
      projectToScreen(boss.x + (Math.random() - 0.5) * 0.7, 2.25, boss.z, _dmgScreen);
      if (_dmgScreen.visible) {
        callbacks.onDamage(
          _dmgScreen.x,
          _dmgScreen.y,
          dmg,
          isBreak ? 'break' : (isSkill ? 'skill' : 'normal')
        );
      }
    }

    if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.hpMax * phase2Threshold) {
      triggerPhase2();
      return;
    }

    if (boss.hp <= 0) {
      boss.state = 'dead';
      state = 'victory';
      bossRig.root.visible = false;
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      emitReticle(true);

      audio.enterMode('silent');
      audio.playPolygonShatter();
      scheduleFightTimer(() => audio.playVictoryFanfare(), 380);
      vfxPool.spawnPolygonShatter(boss.x, boss.z, 190);

      portalGroup.visible = true;
      torchAccentLight.color.setHex(0x5ce1ff);
      torchAccentLight.position.set(0, 3.4, portalZ + 1.4);

      emitHud(true);

      const rank = (elapsedFight < 75 && parryCount >= 2) ? 'S' : (elapsedFight < 120 ? 'A' : 'B');
      scheduleFightTimer(() => {
        callbacks.onVictory?.({
          timeSec: elapsedFight,
          parries: parryCount,
          switches: switchCount,
          rank,
          lastAttackBonus
        });
      }, 1500);
    }
  }

  /**
   * @param {number} amount
   */
  function damagePlayer(amount) {
    if (player.invuln > 0 || state !== 'playing') return;

    if (player.parryWindow > 0) {
      parryCount++;
      player.parryWindow = 0;
      player.invuln = 0.5;
      parryFlashTimer = 0.48;
      hitstopTimer = 0.068;
      shakeAmp = 0.36;
      boss.state = 'stagger';
      boss.timer = 2.2;
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      audio.playParry();
      vfxPool.spawnSparks(player.x, 1.35, player.z, 0xfff5cc, 105, 12.0);
      callbacks.onToast?.('PERFECT PARRY — 破防硬直 ×1.75', '#fde68a');
      emitHud(true);
      return;
    }

    player.hp = Math.max(0, player.hp - amount);
    player.invuln = 0.55;
    shakeAmp = 0.42;
    audio.playHit(true);
    vfxPool.spawnSparks(player.x, 1.2, player.z, 0xe13d52, 26, 6.2);

    if (callbacks.onDamage) {
      projectToScreen(player.x, 1.85, player.z, _dmgScreen);
      if (_dmgScreen.visible) {
        callbacks.onDamage(_dmgScreen.x, _dmgScreen.y, amount, 'hurt');
      }
    }

    if (player.hp <= 0) {
      state = 'defeat';
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      emitReticle(true);
      audio.enterMode('silent');
      audio.playPolygonShatter();
      audio.playDefeatTone();
      vfxPool.spawnPolygonShatter(player.x, player.z, 190);
      emitHud(true);
      callbacks.onDefeat?.(ironman);
    }
  }

  /**
   * Constrain an actor inside the rotunda perimeter and outside all 12 column plinths.
   * @param {{ x: number, z: number }} ent
   * @param {number} [r=0.5]
   */
  function constrainToArena(ent, r = 0.5) {
    const dist = Math.hypot(ent.x, ent.z);
    const maxR = arenaRadius - r;
    if (dist > maxR && dist > 0.0001) {
      ent.x = (ent.x / dist) * maxR;
      ent.z = (ent.z / dist) * maxR;
    }
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      const dx = ent.x - p.x;
      const dz = ent.z - p.z;
      const d = Math.hypot(dx, dz);
      const minD = p.r + r;
      if (d < minD) {
        const nx = d < 0.0001 ? 1.0 : dx / d;
        const nz = d < 0.0001 ? 0.0 : dz / d;
        ent.x = p.x + nx * minD;
        ent.z = p.z + nz * minD;
      }
    }
  }

  /* =========================================================
   * 10. PER-FRAME SIMULATION UPDATES (ZERO ALLOCATIONS!)
   * ========================================================= */

  function updatePlayer(dt) {
    const p = player;
    const spec = getWeaponSpec(weaponKey);
    if (p.invuln > 0) p.invuln -= dt;
    if (p.parryWindow > 0) p.parryWindow -= dt;
    if (p.switchCooldown > 0) p.switchCooldown = Math.max(0, p.switchCooldown - dt);

    consumeBuffer();

    const move = input.getMoveAxis();
    camera.getWorldDirection(_camFwd);
    _camFwd.y = 0;
    if (_camFwd.lengthSq() < 0.00001) {
      _camFwd.set(0, 0, -1);
    } else {
      _camFwd.normalize();
    }
    _camRight.set(-_camFwd.z, 0, _camFwd.x);

    if (p.action === 'idle') {
      if (move.mag > 0.01) {
        const wx = _camRight.x * move.x + _camFwd.x * move.z;
        const wz = _camRight.z * move.x + _camFwd.z * move.z;
        const speed = 7.4;
        p.x += wx * speed * dt;
        p.z += wz * speed * dt;
        p.yaw = Math.atan2(wx, wz);
      } else if (lockOn) {
        faceBoss(p);
      }
      playerRig.armPivot.rotation.set(0, 0, 0);
      playerRig.bladeMat.emissive.setHex(0x000000);
      playerRig.bladeMat.emissiveIntensity = 0;
    } else {
      p.timer -= dt;
      if (p.action === 'dodge') {
        const speed = 13.8;
        p.x += Math.sin(p.yaw) * speed * dt;
        p.z += Math.cos(p.yaw) * speed * dt;
        playerRig.body.rotation.x = 0.55;
      } else if (p.action === 'attack') {
        const prog = 1 - Math.max(0, p.timer / 0.34);
        const swing = -1.6 + prog * 3.2;
        playerRig.armPivot.rotation.set(-0.6, p.comboStep % 2 === 0 ? swing : -swing, 0.3);
        playerRig.bladeMat.emissive.setHex(spec.trailHex);
        playerRig.bladeMat.emissiveIntensity = 1.25;
        p.x += Math.sin(p.yaw) * 3.2 * dt;
        p.z += Math.cos(p.yaw) * 3.2 * dt;
        if (!p.hitApplied && prog > 0.42) {
          p.hitApplied = true;
          if (Math.hypot(boss.x - p.x, boss.z - p.z) <= spec.range + 1.1) {
            damageBoss(spec.lightDmg, false);
          }
        }
      } else if (p.action === 'skill') {
        const prog = 1 - Math.max(0, p.timer / 0.46);
        playerRig.armPivot.rotation.set(-0.9 + Math.sin(prog * Math.PI * 3) * 0.8, -2.2 + prog * 4.6, 0.4);
        playerRig.bladeMat.emissive.setHex(spec.trailHex);
        playerRig.bladeMat.emissiveIntensity = 3.2;
        p.x += Math.sin(p.yaw) * 8.2 * dt;
        p.z += Math.cos(p.yaw) * 8.2 * dt;
        if (!p.hitApplied && prog > 0.45) {
          p.hitApplied = true;
          if (Math.hypot(boss.x - p.x, boss.z - p.z) <= spec.range + 1.6) {
            damageBoss(spec.skillDmg, true);
          }
        }
      } else if (p.action === 'parry') {
        playerRig.armPivot.rotation.set(-1.1, -0.7, 0.85);
        playerRig.bladeMat.emissive.setHex(0xfde68a);
        playerRig.bladeMat.emissiveIntensity = p.parryWindow > 0 ? 2.4 : 0.2;
      } else if (p.action === 'recovery') {
        playerRig.armPivot.rotation.set(0.3, 0.4, 0);
        playerRig.bladeMat.emissiveIntensity = 0.15;
      }

      if (p.timer <= 0) {
        playerRig.body.rotation.x = 0;
        if (p.action === 'skill') {
          p.action = 'recovery';
          p.timer = spec.recovery;
        } else {
          p.action = 'idle';
        }
      }
    }

    constrainToArena(p, 0.55);
    playerRig.root.position.set(p.x, 0, p.z);
    playerRig.root.rotation.y = p.yaw;
    if (playerRig.cape) {
      playerRig.cape.rotation.x = 0.18 + (move.mag > 0 ? 0.35 : 0.05) + Math.sin(elapsedFight * 5.2) * 0.06;
    }

    // Ring-buffer Sword Skill Ribbon Trail (0 GC!)
    if (p.action === 'attack' || p.action === 'skill') {
      playerRig.root.updateMatrixWorld(true);
      playerRig.bladeTip.getWorldPosition(_tmpVecA);
      playerRig.bladeBase.getWorldPosition(_tmpVecB);
      pushTrailSample(_tmpVecA.x, _tmpVecA.y, _tmpVecA.z, _tmpVecB.x, _tmpVecB.y, _tmpVecB.z);
      updateTrailMesh();
    } else if (trailCount > 0) {
      trailCount--;
      updateTrailMesh();
    }
  }

  function updateAlly(dt) {
    const a = ally;
    if (boss.state === 'dead') return;
    if (a.aggroTimer > 0) {
      a.aggroTimer -= dt;
      if (a.aggroTimer <= 0) boss.target = 'player';
    }
    if (a.attackCd > 0) a.attackCd -= dt;
    if (a.dashTimer > 0) {
      a.dashTimer = Math.max(0, a.dashTimer - dt);
      if (Math.random() < 0.45) {
        vfxPool.spawnSparks(a.x, 1.0, a.z, 0x7ceeff, 2, 2.6);
      }
    }

    const dx = boss.x - a.x;
    const dz = boss.z - a.z;
    const dist = Math.hypot(dx, dz);
    // Guard against 0/0 = NaN with deterministic fallback unit vector!
    const nx = dist < 0.0001 ? 1.0 : dx / dist;
    const nz = dist < 0.0001 ? 0.0 : dz / dist;

    const desired = a.aggroTimer > 0 ? 2.5 : 5.2;
    const speed = a.dashTimer > 0 ? 16.5 : (a.aggroTimer > 0 ? 11.5 : 6.2);

    if (dist > desired + 0.4) {
      a.x += nx * speed * dt;
      a.z += nz * speed * dt;
    } else if (dist < desired - 0.5) {
      a.x -= nx * 4.0 * dt;
      a.z -= nz * 4.0 * dt;
    } else {
      a.x += -nz * 3.2 * dt;
      a.z += nx * 3.2 * dt;
    }
    a.yaw = Math.atan2(nx, nz);
    constrainToArena(a, 0.5);
    allyRig.root.position.set(a.x, 0, a.z);
    allyRig.root.rotation.y = a.yaw;
    allyRig.body.rotation.x = a.dashTimer > 0 ? 0.34 : 0;

    if (dist < 3.7 && a.attackCd <= 0) {
      a.attackCd = a.aggroTimer > 0 ? 1.15 : 2.3;
      allyRig.armPivot.rotation.set(-0.9, 0.2, 0);
      vfxPool.spawnSparks(boss.x, 1.45, boss.z, 0xffb8cc, 12, 5.2);
      const allyDmg = a.aggroTimer > 0 ? 58 : 30;
      boss.hp = Math.max(1, boss.hp - allyDmg);
      if (callbacks.onDamage) {
        projectToScreen(boss.x - 0.4, 2.0, boss.z, _dmgScreen);
        if (_dmgScreen.visible) {
          callbacks.onDamage(_dmgScreen.x, _dmgScreen.y, allyDmg, 'ally');
        }
      }
    } else {
      allyRig.armPivot.rotation.x *= Math.pow(0.06, dt);
    }
  }

  function updateBoss(dt) {
    const b = boss;
    if (b.state === 'dead') return;

    const pCfg = b.phase === 2 ? phase2 : phase1;
    const tgt = b.target === 'ally' ? ally : player;
    const dx = tgt.x - b.x;
    const dz = tgt.z - b.z;
    const dist = Math.hypot(dx, dz);
    const nx = dist < 0.0001 ? 0.0 : dx / dist;
    const nz = dist < 0.0001 ? 1.0 : dz / dist;

    b.timer -= dt;

    if (b.state === 'stagger') {
      bossRig.body.rotation.x = 0.28;
      bossRig.rightArm.rotation.set(0.4, 0.8, 0.5);
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      if (b.timer <= 0) {
        bossRig.body.rotation.x = 0;
        b.state = 'stalk';
        b.timer = 0.7;
      }
    } else if (b.state === 'stalk') {
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      b.yaw = Math.atan2(nx, nz);
      if (dist > 3.6) {
        b.x += nx * pCfg.moveSpeed * dt;
        b.z += nz * pCfg.moveSpeed * dt;
      }
      bossRig.rightArm.rotation.set(Math.sin(elapsedFight * 4) * 0.15, 0, 0);
      if (dist < (b.phase === 2 ? 6.2 : 5.0) || b.timer <= 0) {
        b.state = 'windup';
        const r = Math.random();
        b.attackType = r < 0.55 ? 'cleave' : (r < 0.82 ? 'charge' : 'slam');
        // Strictly honors floor-001.json guardrail (>= 0.80s!)
        b.timer = pCfg.telegraphSec;
        b.hitApplied = false;
        audio.playBossTelegraph();
      }
    } else if (b.state === 'windup') {
      b.yaw = Math.atan2(nx, nz);
      bossRig.rightArm.rotation.set(-2.0, -0.7, 0.2);
      telegraphRing.position.set(b.x, 0.05, b.z);
      telegraphRing.scale.setScalar(b.attackType === 'slam' ? 1.45 : 1.0);
      const tOp = 0.35 + Math.sin(elapsedFight * 24) * 0.2;
      telegraphMat.opacity = tOp;
      telegraphRing.visible = tOp > 0.001;
      if (b.timer <= 0) {
        b.state = 'strike';
        b.timer = 0.36;
        audio.playSlash(true);
      }
    } else if (b.state === 'strike') {
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      const prog = 1 - Math.max(0, b.timer / 0.36);
      bossRig.rightArm.rotation.set(-2.0 + prog * 3.4, -0.7 + prog * 1.9, 0.2);
      if (b.attackType === 'charge') {
        const chargeSpeed = b.phase === 2 ? 15.5 : 12.0;
        b.x += Math.sin(b.yaw) * chargeSpeed * dt;
        b.z += Math.cos(b.yaw) * chargeSpeed * dt;
      }
      if (!b.hitApplied && prog > 0.38) {
        b.hitApplied = true;
        if (b.attackType === 'slam') {
          vfxPool.spawnShockwave(b.x, b.z, 0xe13d52, 10.5, 12.5);
          audio.playBossSlam();
          shakeAmp = 0.35;
        }
        const pDist = Math.hypot(player.x - b.x, player.z - b.z);
        if (pDist <= pCfg.reach) {
          damagePlayer(pCfg.damage);
        }
      }
      if (b.timer <= 0) {
        b.state = 'recover';
        b.timer = pCfg.recoverSec;
      }
    } else if (b.state === 'recover') {
      telegraphMat.opacity = 0;
      telegraphRing.visible = false;
      bossRig.rightArm.rotation.x *= Math.pow(0.05, dt);
      if (b.timer <= 0) {
        b.state = 'stalk';
        b.timer = 1.1;
      }
    }

    constrainToArena(b, 1.0);
    bossRig.root.position.set(b.x, 0, b.z);
    bossRig.root.rotation.y = b.yaw;
  }

  function updateVfxAndAtmosphere(dt, elapsed) {
    // 1. Pure GPU Embers (1 uniform write, 0 CPU particle loop, 0 VBO uploads!)
    emberMat.uniforms.uTime.value = elapsed;

    // 2. Instanced Torch Flames (24 cones -> 1 draw) + Batched Billboard Halos (12 torches + 5 HDR emitters -> 1 draw)
    const isDirect = qualityCfg.bloomMode === 'direct';
    const emitterScaleMult = isDirect ? 1.18 : 0.72;
    const emitterColorMult = isDirect ? 1.15 : 0.58;

    for (let i = 0; i < TORCH_COUNT; i++) {
      const br = braziers[i];
      const f = 1.0 + Math.sin(elapsed * 13 + br.phase) * 0.14 + Math.cos(elapsed * 21 + br.phase) * 0.06;
      const sxz = 1.0 + (f - 1) * 0.5;

      // Outer flame cone
      _dummy.position.set(br.bx, 3.72, br.bz);
      _dummy.rotation.set(0, elapsed * 2.2 + br.phase, 0);
      _dummy.scale.set(sxz, f, sxz);
      _dummy.updateMatrix();
      torchFlameInstanced.setMatrixAt(i * 2, _dummy.matrix);

      // Inner bright core cone
      _dummy.scale.set(sxz * 0.52, f * 0.64, sxz * 0.52);
      _dummy.updateMatrix();
      torchFlameInstanced.setMatrixAt(i * 2 + 1, _dummy.matrix);

      // Billboarded torch halo quad
      _dummy.position.set(br.bx, 4.05, br.bz);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(1.55 * f, 1.85 * f, 1);
      _dummy.updateMatrix();
      glowHaloInstanced.setMatrixAt(i, _dummy.matrix);
    }
    torchFlameInstanced.instanceMatrix.needsUpdate = true;

    // Signature SAO Boss Emitter #1 (Slot 12): Sword Skill Blade Flare
    const spec = getWeaponSpec(weaponKey);
    if (player.action === 'skill' || player.action === 'attack') {
      playerRig.bladeTip.getWorldPosition(_tmpVecA);
      const flareScale = (player.action === 'skill' ? 2.15 : 1.05) * emitterScaleMult;
      _dummy.position.copy(_tmpVecA);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(flareScale, flareScale, 1);
      _dummy.updateMatrix();
      glowHaloInstanced.setMatrixAt(12, _dummy.matrix);
      _instColor.setHex(spec.trailHex).multiplyScalar(emitterColorMult * (player.action === 'skill' ? 1.4 : 0.9));
      glowHaloInstanced.setColorAt(12, _instColor);
    } else {
      glowHaloInstanced.setMatrixAt(12, zeroMat);
    }

    // Signature SAO Boss Emitter #2 (Slot 13): Parry Flash
    if (parryFlashTimer > 0) parryFlashTimer = Math.max(0, parryFlashTimer - dt);
    if (allyFlashTimer > 0) allyFlashTimer = Math.max(0, allyFlashTimer - dt);
    if (parryFlashTimer > 0 || player.parryWindow > 0) {
      const pStrength = parryFlashTimer > 0 ? (parryFlashTimer / 0.48) : 0.55;
      const pScale = (1.3 + pStrength * 2.4) * emitterScaleMult;
      _dummy.position.set(player.x + Math.sin(player.yaw) * 0.6, 1.38, player.z + Math.cos(player.yaw) * 0.6);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(pScale, pScale, 1);
      _dummy.updateMatrix();
      glowHaloInstanced.setMatrixAt(13, _dummy.matrix);
      _instColor.setHex(0xfff4c2).multiplyScalar(emitterColorMult * (0.8 + pStrength * 0.9));
      glowHaloInstanced.setColorAt(13, _instColor);
    } else {
      glowHaloInstanced.setMatrixAt(13, zeroMat);
    }

    // Signature SAO Boss Emitter #3 (Slot 14): Illfang Glowing Eyes
    if (boss.state !== 'dead' && bossRig.root.visible) {
      const eyeScale = (boss.phase === 2 ? 1.15 : 0.82) * emitterScaleMult * (0.92 + Math.sin(elapsed * 8) * 0.08);
      _dummy.position.set(
        boss.x + Math.sin(boss.yaw) * 0.46,
        2.62,
        boss.z + Math.cos(boss.yaw) * 0.46
      );
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(eyeScale * 1.35, eyeScale * 0.72, 1);
      _dummy.updateMatrix();
      glowHaloInstanced.setMatrixAt(14, _dummy.matrix);
      _instColor.setHex(boss.phase === 2 ? 0xff3b52 : 0xff9d2e).multiplyScalar(emitterColorMult * 1.15);
      glowHaloInstanced.setColorAt(14, _instColor);
    } else {
      glowHaloInstanced.setMatrixAt(14, zeroMat);
    }

    // Signature SAO Boss Emitter #4 (Slot 15): Phase 2 Nodachi Crimson Aura
    if (boss.phase === 2 && boss.state !== 'dead' && bossRig.root.visible) {
      bossRig.nodachiTip.getWorldPosition(_tmpVecB);
      const pulse = 1.0 + Math.sin(elapsed * 14) * 0.18;
      const nScale = (boss.state === 'windup' || boss.state === 'strike' ? 2.45 : 1.55) * pulse * emitterScaleMult;
      _dummy.position.copy(_tmpVecB);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(nScale, nScale, 1);
      _dummy.updateMatrix();
      glowHaloInstanced.setMatrixAt(15, _dummy.matrix);
      _instColor.setHex(0xf43f5e).multiplyScalar(emitterColorMult * 1.25);
      glowHaloInstanced.setColorAt(15, _instColor);
    } else {
      glowHaloInstanced.setMatrixAt(15, zeroMat);
    }

    // Signature SAO Boss Emitter #5 (Slot 16): Victory Teleport Portal Ring Glow
    if (portalGroup.visible) {
      const pPulse = 1.0 + Math.sin(elapsed * 3.5) * 0.1;
      const vScale = 6.2 * pPulse * emitterScaleMult;
      _dummy.position.set(0, 3.0, portalZ);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.scale.set(vScale, vScale, 1);
      _dummy.updateMatrix();
      glowHaloInstanced.setMatrixAt(16, _dummy.matrix);
      _instColor.setHex(0x5ce1ff).multiplyScalar(emitterColorMult * 1.15);
      glowHaloInstanced.setColorAt(16, _instColor);
      portalRingMesh.rotation.z = elapsed * 0.45;
    } else {
      glowHaloInstanced.setMatrixAt(16, zeroMat);
    }

    glowHaloInstanced.instanceMatrix.needsUpdate = true;
    if (glowHaloInstanced.instanceColor) {
      glowHaloInstanced.instanceColor.needsUpdate = true;
    }

    // 3. Single Flickering Dynamic Accent PointLight
    if (portalGroup.visible) {
      torchAccentLight.intensity = 28 + Math.sin(elapsed * 4.5) * 4.0;
    } else {
      torchAccentLight.intensity = 24 + Math.sin(elapsed * 9.5) * 4.2 + Math.cos(elapsed * 15.2) * 1.8;
      // Gently bias torch accent toward nearest brazier side of the combat action
      const lx = Math.max(-14, Math.min(14, (player.x + boss.x) * 0.45));
      const lz = Math.max(-14, Math.min(14, (player.z + boss.z) * 0.45 + 3.0));
      torchAccentLight.position.set(lx, 4.4, lz);
    }

    // 4. Heal Aura (strictly hidden whenever opacity <= 0.001!)
    if (healAuraMat.opacity > 0.001) {
      healAura.visible = true;
      healAura.position.set(player.x, 1.25, player.z);
      healAura.rotation.y += dt * 4.5;
      healAuraMat.opacity = Math.max(0, healAuraMat.opacity - dt * 1.1);
      if (healAuraMat.opacity <= 0.001) {
        healAuraMat.opacity = 0;
        healAura.visible = false;
      }
    } else if (healAura.visible) {
      healAura.visible = false;
    }

    // 5. Pooled Discarded Axe & Shield (Phase 2 Drama)
    if (thrownAxe.active) {
      thrownAxe.life -= dt;
      thrownAxe.vy -= 12 * dt;
      bossRig.thrownAxeMesh.position.x += thrownAxe.vx * dt;
      bossRig.thrownAxeMesh.position.y = Math.max(0.2, bossRig.thrownAxeMesh.position.y + thrownAxe.vy * dt);
      bossRig.thrownAxeMesh.position.z += thrownAxe.vz * dt;
      bossRig.thrownAxeMesh.rotation.x += dt * 6;
      bossRig.thrownAxeMesh.rotation.z += dt * 4;
      if (thrownAxe.life <= 0) {
        thrownAxe.active = false;
        bossRig.thrownAxeMesh.visible = false;
      }
    }
    if (thrownShield.active) {
      thrownShield.life -= dt;
      thrownShield.vy -= 12 * dt;
      bossRig.thrownShieldMesh.position.x += thrownShield.vx * dt;
      bossRig.thrownShieldMesh.position.y = Math.max(0.2, bossRig.thrownShieldMesh.position.y + thrownShield.vy * dt);
      bossRig.thrownShieldMesh.position.z += thrownShield.vz * dt;
      bossRig.thrownShieldMesh.rotation.x += dt * 5.5;
      bossRig.thrownShieldMesh.rotation.z += dt * 3.8;
      if (thrownShield.life <= 0) {
        thrownShield.active = false;
        bossRig.thrownShieldMesh.visible = false;
      }
    }

    // 6. Pooled Combat VFX (`VfxPool`: sparks, shatter, shockwaves)
    vfxPool.update(dt, (sw) => {
      if (!sw.hitPlayer && state === 'playing') {
        const pd = Math.hypot(player.x - sw.x, player.z - sw.z);
        if (Math.abs(pd - sw.r) < 1.1) {
          sw.hitPlayer = true;
          damagePlayer(150);
        }
      }
    });

    // 7. Dynamic Actor Shadow Frustum Tracking (high/ultra) OR Contact Shadow Decals (performance)
    if (contactShadowInstanced.visible) {
      // Player contact shadow
      _dummy.position.set(player.x, 0.025, player.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1.55, 1, 1.55);
      _dummy.updateMatrix();
      contactShadowInstanced.setMatrixAt(0, _dummy.matrix);

      // Ally contact shadow
      _dummy.position.set(ally.x, 0.025, ally.z);
      _dummy.scale.set(1.45, 1, 1.45);
      _dummy.updateMatrix();
      contactShadowInstanced.setMatrixAt(1, _dummy.matrix);

      // Boss contact shadow
      if (boss.state !== 'dead' && bossRig.root.visible) {
        _dummy.position.set(boss.x, 0.025, boss.z);
        _dummy.scale.set(3.15, 1, 3.15);
        _dummy.updateMatrix();
        contactShadowInstanced.setMatrixAt(2, _dummy.matrix);
      } else {
        contactShadowInstanced.setMatrixAt(2, zeroMat);
      }
      contactShadowInstanced.instanceMatrix.needsUpdate = true;
    } else if (actorShadowKey.visible) {
      // Center tight 14m x 14m dynamic shadow frustum on combat midpoint
      const midX = boss.state !== 'dead' ? (player.x + boss.x) * 0.5 : player.x;
      const midZ = boss.state !== 'dead' ? (player.z + boss.z) * 0.5 : player.z;
      actorShadowKey.target.position.set(midX, 0, midZ);
      actorShadowKey.position.set(midX + 5, 22, midZ + 6);
      actorShadowKey.target.updateMatrixWorld();
    }
  }

  function updateCamera(dt, elapsed) {
    if (state === 'menu') {
      const a = elapsed * 0.14;
      camera.position.set(Math.sin(a) * 14.5, 4.8, Math.cos(a) * 14.5);
      camera.lookAt(0, 2.8, -5.5);
      return;
    }

    if (lockOn && boss.state !== 'dead') {
      const dx = boss.x - player.x;
      const dz = boss.z - player.z;
      const dist = Math.max(1.0, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      const camBack = 7.1 + Math.min(3.4, dist * 0.14);
      _desiredPos.set(
        player.x - nx * camBack + nz * 1.45,
        3.65,
        player.z - nz * camBack - nx * 1.45
      );
      _desiredLook.set(
        player.x * 0.32 + boss.x * 0.68,
        2.05,
        player.z * 0.32 + boss.z * 0.68
      );
    } else {
      _desiredPos.set(player.x, 5.4, player.z + 9.4);
      _desiredLook.set(player.x, 1.6, player.z - 4);
    }

    camera.position.lerp(_desiredPos, Math.min(1, dt * 6.5));
    camLook.lerp(_desiredLook, Math.min(1, dt * 8.0));

    if (shakeAmp > 0.005) {
      camera.position.x += (Math.random() - 0.5) * shakeAmp;
      camera.position.y += (Math.random() - 0.5) * shakeAmp;
      shakeAmp *= Math.pow(0.05, dt);
    }
    camera.lookAt(camLook);
  }

  /* =========================================================
   * 11. PUBLIC SCENE API
   * ========================================================= */

  /**
   * Bind inputs, apply initial quality & exposure, and kick off lazy GLB check.
   * @param {{ autoStart?: boolean, weaponId?: WeaponId, showcaseHp?: boolean }} [opts]
   */
  function mount(opts = {}) {
    adaptiveRenderer.setToneMappingExposure(1.24);
    adaptiveRenderer.setBloomParams(bloomParams);
    applyQualityConfig(qualityCfg);

    if (typeof opts?.showcaseHp === 'boolean') {
      setShowcaseHp(opts.showcaseHp);
    }
    if (opts?.weaponId && isValidWeaponId(opts.weaponId) && opts.weaponId !== weaponKey) {
      setWeapon(opts.weaponId);
    }

    input.setHandlers({
      preventContextMenu: true,
      onKeyDown: (code, e) => {
        if (state !== 'playing') return;
        if (code === 'Space') {
          e.preventDefault();
          queueAction('dodge');
        } else if (code === 'KeyE') {
          queueAction('skill');
        } else if (code === 'KeyQ') {
          triggerSwitch();
        } else if (code === 'KeyF') {
          triggerHeal();
        } else if (code === 'Tab') {
          e.preventDefault();
          lockOn = !lockOn;
          emitHud(true);
        }
      },
      onPointerDown: (e) => {
        if (state !== 'playing') return;
        if (e.button === 0) queueAction('attack');
        if (e.button === 2) queueAction('parry');
      }
    });

    loadOptionalGlbs();

    if (opts?.autoStart) {
      startFight();
    } else {
      emitHud(true);
      emitReticle(true);
    }
  }

  /**
   * Step Boss Rotunda simulation.
   * Returns `{ skipRender: true }` during frozen hitstop frames so `main.js` skips redundant GPU renders!
   *
   * @param {number} dt
   * @param {number} elapsed
   * @returns {{ skipRender: boolean } | void}
   */
  function update(dt, elapsed) {
    if (disposed) return;

    // Transition 2-stage static bake -> dynamic actor shadows after first rendered frame
    if (staticBakePhase === 1) {
      staticBakePhase = 2;
    } else if (staticBakePhase === 2) {
      staticBakePhase = 0;
      rotundaStoneMesh.castShadow = false;
      metalTrimMesh.castShadow = false;
      setActorsCastShadow(true);
      moonKey.shadow.autoUpdate = false;
      moonKey.shadow.needsUpdate = false;
      actorShadowKey.shadow.autoUpdate = true;
      actorShadowKey.shadow.needsUpdate = true;
    }

    // Frozen impact hitstop: skip redundant full GPU re-render!
    if (hitstopTimer > 0) {
      hitstopTimer -= dt;
      return { skipRender: true };
    }

    if (state === 'playing') {
      elapsedFight += dt;
      updatePlayer(dt);
      updateAlly(dt);
      updateBoss(dt);
    }

    updateVfxAndAtmosphere(dt, elapsed);
    updateCamera(dt, elapsed);

    if (state === 'playing') {
      emitReticle(false);
      emitHud(false);
    }
  }

  /**
   * @param {number} w
   * @param {number} h
   */
  function resize(w, h) {
    viewWidth = Math.max(1, w);
    viewHeight = Math.max(1, h);
    camera.aspect = viewWidth / viewHeight;
    camera.updateProjectionMatrix();
    emberMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }

  /**
   * @param {QualityConfig} qCfg
   */
  function onQualityChange(qCfg) {
    if (!qCfg) return;
    applyQualityConfig(qCfg);
  }

  /**
   * Swap player's weapon rig deterministically with 0 leaked GPU geometries/materials.
   * @param {WeaponId} weaponId
   */
  function setWeapon(weaponId) {
    if (!isValidWeaponId(weaponId) || weaponId === weaponKey) return;
    weaponKey = saveWeaponId(weaponId);
    const spec = getWeaponSpec(weaponKey);

    if (playerCustomGlb) {
      playerCustomGlb.dispose();
      playerCustomGlb = null;
    }
    disposeObject3D(playerRig.root, { disposeTextures: false, removeFromParent: true });

    playerRig = buildMergedHeroRig(0x171a22, 0xc9a96e, spec, false);
    playerRig.root.position.set(player.x, 0, player.z);
    playerRig.root.rotation.y = player.yaw;
    const allowActorShadow = !qualityCfg.useContactShadowOnly && staticBakePhase === 0;
    playerRig.root.traverse((n) => { if (/** @type {any} */ (n).isMesh) n.castShadow = allowActorShadow; });
    scene.add(playerRig.root);
    trailMat.color.setHex(spec.trailHex);
    clearSwordTrail();
    loadOptionalGlbs('player');
    emitHud(true);
  }

  /**
   * Cleanly reset all fight state, timers, VFX pools, trail buffer, and start the boss encounter.
   */
  function startFight() {
    clearFightTimers();
    vfxPool.clear();
    clearSwordTrail();
    inputBuffer = null;

    audio.init();
    audio.enterMode('boss', { bossBpm, bossPhase: 1 });

    state = 'playing';
    elapsedFight = 0;
    parryCount = 0;
    switchCount = 0;
    hitstopTimer = 0;
    shakeAmp = 0;
    parryFlashTimer = 0;
    allyFlashTimer = 0;

    portalGroup.visible = false;
    torchAccentLight.color.setHex(0xff8e36);
    torchAccentLight.position.set(0, 4.4, 12.5);

    telegraphMat.opacity = 0;
    telegraphRing.visible = false;
    healAuraMat.opacity = 0;
    healAura.visible = false;

    thrownAxe.active = false;
    bossRig.thrownAxeMesh.visible = false;
    thrownShield.active = false;
    bossRig.thrownShieldMesh.visible = false;

    const maxHp = showcaseHpEnabled ? showcaseMaxHp : canonicalMaxHp;
    Object.assign(player, {
      x: 0,
      z: 10.2,
      yaw: Math.PI,
      hp: maxHp,
      hpMax: maxHp,
      crystals: defaultCrystals,
      action: 'idle',
      timer: 0,
      comboStep: 0,
      hitApplied: false,
      invuln: 0,
      parryWindow: 0,
      switchCooldown: 0
    });
    Object.assign(ally, {
      x: -3.2,
      z: 10.6,
      yaw: Math.PI,
      aggroTimer: 0,
      attackCd: 0.8,
      dashTimer: 0
    });

    bossRig.root.visible = true;
    bossRig.body.rotation.x = 0;
    bossRig.rightArm.rotation.set(0, 0, 0);
    bossRig.axeGroup.visible = true;
    bossRig.shield.visible = true;
    bossRig.nodachiGroup.visible = false;
    bossRig.eyeMat.emissive.setHex(0xff7b00);

    Object.assign(boss, {
      x: 0,
      z: -7.6,
      yaw: 0,
      hp: bossTotalHp,
      hpMax: bossTotalHp,
      phase: 1,
      state: 'stalk',
      attackType: 'cleave',
      timer: 1.0,
      hitApplied: false,
      target: 'player'
    });

    playerRig.root.position.set(player.x, 0, player.z);
    playerRig.root.rotation.y = player.yaw;
    playerRig.body.rotation.x = 0;
    allyRig.root.position.set(ally.x, 0, ally.z);
    allyRig.root.rotation.y = ally.yaw;
    allyRig.body.rotation.x = 0;
    bossRig.root.position.set(boss.x, 0, boss.z);
    bossRig.root.rotation.y = boss.yaw;

    emitHud(true);
    emitReticle(false);
    callbacks.onBanner?.('FLOOR 001 · BOSS ENCOUNTER', `${bossName} — ${bossTitle.toUpperCase()}`);
  }

  /**
   * Toggle between canonical Lv.4 HP (`701`) and showcase HP (`1000`).
   * @param {boolean} enabled
   */
  function setShowcaseHp(enabled) {
    const next = !!enabled;
    if (showcaseHpEnabled === next) return;
    showcaseHpEnabled = next;
    const nextMax = showcaseHpEnabled ? showcaseMaxHp : canonicalMaxHp;
    if (state === 'playing' && player.hpMax > 0) {
      const ratio = player.hp / player.hpMax;
      player.hpMax = nextMax;
      player.hp = Math.max(1, Math.min(nextMax, Math.round(ratio * nextMax)));
    } else {
      player.hpMax = nextMax;
      player.hp = nextMax;
    }
    emitHud(true);
  }

  /**
   * @param {boolean} enabled
   */
  function setIronman(enabled) {
    ironman = !!enabled;
    emitHud(true);
  }

  function getState() {
    return state;
  }

  function getWeaponId() {
    return weaponKey;
  }

  function triggerSkill() {
    queueAction('skill');
  }

  function triggerParry() {
    queueAction('parry');
  }

  function triggerDodge() {
    queueAction('dodge');
  }

  /**
   * Deterministically release EVERY GPU geometry, material, texture, shadow map,
   * PMREM render target, VfxPool, input handler, and timer (Δgeometries === 0, Δtextures === 0).
   */
  function dispose() {
    if (disposed) return;
    disposed = true;

    clearFightTimers();
    input?.setHandlers?.({});
    emitReticle(true);

    if (playerCustomGlb) {
      playerCustomGlb.dispose();
      playerCustomGlb = null;
    }
    if (allyCustomGlb) {
      allyCustomGlb.dispose();
      allyCustomGlb = null;
    }
    if (bossCustomGlb) {
      bossCustomGlb.dispose();
      bossCustomGlb = null;
    }

    // Dispose current player rig (may have been swapped via setWeapon)
    disposeObject3D(playerRig.root, { disposeTextures: false, removeFromParent: true });

    // Dispose light shadow map render targets so 0 shadow textures leak across scene switches
    if (moonKey.shadow.map) {
      moonKey.shadow.map.dispose();
      moonKey.shadow.map = null;
    }
    if (actorShadowKey.shadow.map) {
      actorShadowKey.shadow.map.dispose();
      actorShadowKey.shadow.map = null;
    }

    // Release InstancedMesh instance buffers cleanly
    torchFlameInstanced.dispose();
    glowHaloInstanced.dispose();
    contactShadowInstanced.dispose();

    // Release all tracked geometries, materials, textures, envMap RT, VfxPool, Object3Ds, and timers
    disposables.dispose();

    scene.environment = null;
    scene.clear();
  }

  return {
    id: 'boss',
    scene,
    camera,
    bloomParams,
    mount,
    update,
    resize,
    onQualityChange,
    setWeapon,
    startFight,
    getState,
    triggerSkill,
    triggerParry,
    triggerDodge,
    triggerHeal,
    triggerSwitch,
    setShowcaseHp,
    setIronman,
    getWeaponId,
    dispose
  };
}
