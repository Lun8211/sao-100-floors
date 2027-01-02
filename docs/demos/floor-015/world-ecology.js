/**
 * SAO 100 Floors — Floor 015 Procedural Biome Ecology, Wind Field & Dynamic Micro-Fauna
 * Strictly three@0.170.0 + WebGLRenderer native ES Modules (zero bundlers, zero per-frame allocations).
 *
 * Implements floors/floor-015/environment.yaml ecology:
 * 1. Stratified biome placement across all 5 sub_zones (auto-excluding roads, bridges, ramps & town plots):
 *    - Cliffline & highland wind-sculpted coastal pines (2 InstancedMesh: trunks + canopies)
 *    - Coastal cliff shrubs (1 InstancedMesh)
 *    - Brine-Mist Fen saltwater reeds + half-submerged driftwood (2 InstancedMesh)
 *    - Shoreline hexagonal columnar basalt reef rocks & intertidal seaweed (2 InstancedMesh)
 * 2. Global wind vector [8.0, 0.4, 1.2] injected into vegetation Vertex Shaders via onBeforeCompile.
 * 3. Dynamic micro-ecology (zero per-frame heap allocations):
 *    - 36 sideways-scuttling intertidal shore crabs on low-tide White Crustflat (1 InstancedMesh)
 *    - 22 soaring coastal seabirds with GPU vertex-shader wing flapping (1 InstancedMesh)
 *    - 420 GPU-advected sea-breeze salt-spray & mist particles (1 Points draw call)
 */

import * as THREE from 'three';
import { causewayDistance, nearDeckEnd, CLIFF_STAIRS } from './world-gorge.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { getFloor15Height, extractGlbInstancedAsset, extractFloor15InstancedModel } from './world-assets.js';
import { dressAsGorgeRock } from './world-scene.js';
import { coreSwapInstances } from './disc/core-swap.js';
import { onWard } from './town-wards.js';
import { inTown, onGateRoad, onFarm } from './town-plan.js';

// Deterministic seeded PRNG (Mulberry32) so biome layouts are repeatable & stratified
function createSeededRng(seed = 15015) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeForMerge(rawGeo) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  rawGeo.dispose();
  return g;
}

function mergeParts(parts) {
  const normalized = parts.map(normalizeForMerge);
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  for (let i = 0; i < normalized.length; i++) normalized[i].dispose();
  return merged;
}

function segDist2D(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

function sampleSlope(x, z) {
  const eps = 1.6;
  const hx = getFloor15Height(x + eps, z) - getFloor15Height(x - eps, z);
  const hz = getFloor15Height(x, z + eps) - getFloor15Height(x, z - eps);
  const ny = (2 * eps) / Math.hypot(hx, 2 * eps, hz);
  return 1 - ny; // 0 = flat, 1 = vertical cliff
}

const PILLAR_COORDS = [
  [-16, 46], [0, 42], [16, 46],
  [-14, 62], [2, 66], [18, 60]
];
const NICHE_COORDS = [
  [-44, -78], [-45, 6], [-44, 92], [45, -48]
];

function isNearSteepDrop(x, z, r = 4.2, maxDiff = 2.2) {
  const cy = getFloor15Height(x, z);
  const h1 = getFloor15Height(x + r, z);
  const h2 = getFloor15Height(x - r, z);
  const h3 = getFloor15Height(x, z + r);
  const h4 = getFloor15Height(x, z - r);
  return (Math.max(cy, h1, h2, h3, h4) - Math.min(cy, h1, h2, h3, h4)) > maxDiff;
}

/** Semantic exclusion mask: keeps roads, ramps, bridges, cableway, safe-zone town decks & landmarks clear */
function isExcludedPlacement(x, z, allowShore = false) {
  const rad = Math.hypot(x, z);
  if (rad > 322) return true;

  // 1. Brinehold Main Town Plaza & Buildings (+32m West Plateau, extended south to clear cliff rim)
  if (x > -140 && x < -50 && z > -46 && z < 60) return true;
  // 2. East Saltledge Village, Caravan Hall, Smokehouse & Salt Pans (+28m East)
  if (x > 50 && x < 96 && z > -24 && z < 36) return true;
  // 2b. Outer Circular Disc Towns, Markets, Windmills, Ruins & Roads (R<=320m)
  if (inTown(x, z, 9) || onGateRoad(x, z) || onFarm(x, z) || onWard(x, z, 2)) return true;
  if (Math.hypot(x + 258, z + 36) < 22) return true;
  if (Math.hypot(x + 285, z - 34) < 16) return true;
  if (Math.hypot(x + 170, z + 135) < 30) return true;
  if (Math.hypot(x + 115, z + 212) < 28) return true;
  if (Math.hypot(x + 195, z - 165) < 34) return true;
  if (Math.hypot(x + 247, z - 160) < 38) return true; // 船塢水灣
  if (Math.hypot(x + 137, z + 221) < 15) return true; // 古閘迴廊
  if (Math.hypot(x - 216, z - 10) < 44) return true;
  if (Math.hypot(x - 166, z + 144) < 30) return true;
  if (Math.hypot(x - 166, z - 144) < 30) return true;
  if (Math.hypot(x - 225, z - 212) < 20) return true;
  if (Math.hypot(x, z - 212) < 20) return true;
  // 3. North Anchorpost Vanguard Base (+22m)
  if (Math.hypot(x - 48.5, z + 121.0) < 18) return true;
  // 4. East Cliffline Timber Catwalk, Spawn Platform (x=78, z=-64) & Suspension Bridge Corridor
  if (x >= 64 && x <= 86 && z <= -28 && z >= -122) return true;
  // 5. Main Triple Suspension Cableway Corridor & Stations
  if (Math.abs(z) < 8.5 && Math.abs(x) < 64) return true;
  // 6. Walkable stair ramps
  for (const r of CLIFF_STAIRS) if (segDist2D(x, z, r.ax, r.az, r.bx, r.bz) < 10.5) return true;
  // 6b. Hut over the rock stair of the sea gate and the track that leads to it
  if (segDist2D(x, z, -50, -118, -69, -124) < 7) return true;
  if (segDist2D(x, z, -34, 56, -54, 56) < 11.5) return true;
  // 7. Ancient Moss-Slick Stone Causeway down center of Crustflat
  if (nearDeckEnd(x, z, 2.2)) return true;
  const causewayD = causewayDistance(x, z);
  if (causewayD < 5.8 && z > -148 && z < 140) return true;
  // 8. Sunken Sluice Labyrinth Courtyard & Dam Towers
  if (z < -136 && Math.abs(x) < 34) return true;
  // 9. Hidden Quench-Vault mouth & interior
  if (x < -30 && x > -60 && z > 44 && z < 68) return true;
  // 10. Rivet-Pillar Hollow 6 Steel Pillars & Ore Veins
  for (let i = 0; i < PILLAR_COORDS.length; i++) {
    if (Math.hypot(x - PILLAR_COORDS[i][0], z - PILLAR_COORDS[i][1]) < (allowShore ? 5.6 : 7.0)) return true;
  }
  // 11. 4 Elevated +20m Shelter Niches & Rescue Ladders
  for (let i = 0; i < NICHE_COORDS.length; i++) {
    if (Math.hypot(x - NICHE_COORDS[i][0], z - NICHE_COORDS[i][1]) < 8.0) return true;
  }
  return false;
}

/**
 * Injects canonical global_wind_vector_xyz ([8.0, 0.4, 1.2]) into any InstancedMesh vegetation material,
 * plus optional Floor-041-style curved canopy backlit light scattering synced to uDusk.
 */
function applyWindShader(material, windUniforms, {
  bendStrength = 0.35,
  flutterStrength = 0.14,
  heightScale = 3.0,
  canopyScatter = false,
  duskUniform = null,
  key = 'v1'
} = {}) {
  material.customProgramCacheKey = () => `floor015-wind-veg-${key}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uTime;
    shader.uniforms.uGlobalWind = windUniforms.uGlobalWind;
    shader.uniforms.uWindMult = windUniforms.uWindMult;
    shader.uniforms.uBendStrength = { value: bendStrength };
    shader.uniforms.uFlutterStrength = { value: flutterStrength };
    shader.uniforms.uHeightScale = { value: heightScale };
    if (canopyScatter) shader.uniforms.uDusk = duskUniform || { value: 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform vec3 uGlobalWind;
        uniform float uWindMult;
        uniform float uBendStrength;
        uniform float uFlutterStrength;
        uniform float uHeightScale;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 f15Origin = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #else
            vec3 f15Origin = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
          #endif
          float f15H = clamp( (position.y + ${canopyScatter ? '0.6' : '0.0'}) / max( uHeightScale, 0.1 ), 0.0, 1.4 );
          float f15Flex = f15H * f15H;
          vec2 f15WindXZ = uGlobalWind.xz * uWindMult;
          float f15WindLen = max( length( f15WindXZ ), 0.001 );
          vec2 f15WindDir = f15WindXZ / f15WindLen;
          // World-space traveling sea-breeze gust wave along global_wind_vector_xyz
          float f15Phase = dot( f15Origin.xz, f15WindDir ) * 0.11 - uWindTime * ( 1.9 + uWindMult * 0.9 );
          float f15Gust = 0.62 + 0.38 * sin( f15Phase ) + 0.22 * cos( f15Phase * 2.13 + f15Origin.x * 0.17 );
          float f15Flutter = sin( uWindTime * 4.4 + f15Origin.x * 0.65 + f15Origin.z * 0.55 + position.x * 2.5 ) * uFlutterStrength;
          float f15Push = ( uBendStrength * f15Gust * ( f15WindLen / 8.0 ) + f15Flutter ) * f15Flex;
          vec2 f15Disp = f15WindDir * f15Push + vec2( -f15WindDir.y, f15WindDir.x ) * ( f15Flutter * 0.45 * f15Flex );
          transformed.x += f15Disp.x;
          transformed.z += f15Disp.y;
          transformed.y += ( uGlobalWind.y * 0.03 * f15Gust - abs( f15Push ) * 0.14 ) * f15Flex;
        }`
      );

    if (canopyScatter) {
      shader.fragmentShader =
        'uniform float uDusk;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `outgoingLight = mix(outgoingLight, diffuseColor.rgb * mix(vec3(1.14, 1.05, 1.04), vec3(0.56, 0.36, 0.54), uDusk), 0.48);
          #include <opaque_fragment>`
        );
    }
  };
  return material;
}

/* ============================================================================
 * MERGED ECOLOGICAL GEOMETRY BUILDERS (1 DRAW CALL PER SPECIES!)
 * ============================================================================ */
function buildColumnarReefGeo() {
  const parts = [];
  const cols = [
    [0, 0, 0.95, 1.9, 0.0, 0.05],
    [0.85, 0.42, 0.72, 1.35, 0.14, -0.10],
    [-0.78, 0.55, 0.66, 1.15, -0.12, 0.14],
    [0.24, -0.78, 0.58, 0.95, 0.08, 0.18]
  ];
  cols.forEach(([x, z, r, h, rx, rz]) => {
    const g = new THREE.CylinderGeometry(r * 0.84, r, h, 6, 1);
    g.rotateX(rx);
    g.rotateZ(rz);
    g.translate(x, h * 0.42, z);
    parts.push(g);
  });
  return mergeParts(parts);
}

/** Geometry from plain arrays with vertex colours (linear rgb). */
function colouredGeometry(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Bladder wrack left by the tide: forked straps that lie limp over each other, dark at the holdfast, olive at the tips. */
function buildSeaweedGeo() {
  const pos = [], col = [], idx = [], rnd = createSeededRng(41);
  const strap = (x, z, a, len, w, lift, y0, fork) => {
    const n = 4, base = pos.length / 3, bend = (rnd() - 0.5) * 1.5;
    let px = x, pz = z;
    for (let i = 0; i <= n; i++) {
      const t = i / n, b = a + bend * t, ww = w * (0.55 + 1.1 * t) * (i === n ? 0.35 : 1), y = y0 * (1 - t) + lift * Math.sin(t * Math.PI) + 0.02 + 0.02 * rnd();
      const c = 0.45 + 0.75 * (fork ? 0.4 + 0.6 * t : t * 0.5);
      for (const s of [-1, 1]) {
        pos.push(px - Math.sin(b) * ww * s, y + (s > 0 ? 0.015 : 0), pz + Math.cos(b) * ww * s);
        col.push(c * 1.05, c, c * 0.72);
      }
      if (i < n) {
        const q = base + i * 2;
        idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        px += Math.cos(b) * len / n;
        pz += Math.sin(b) * len / n;
      }
    }
    if (!fork) for (const s of [-0.5, 0.45]) strap(px, pz, a + bend + s, len * (0.45 + 0.3 * rnd()), w * 0.8, lift * 0.35, 0.03, true);
  };
  for (let i = 0; i < 15; i++) {
    const a = i / 15 * Math.PI * 2 + rnd() * 0.5;
    strap(Math.cos(a) * 0.04, Math.sin(a) * 0.04, a, 0.26 + rnd() * 0.30, 0.020 + rnd() * 0.014, 0.03 + rnd() * 0.07, 0.04, false);
  }
  return colouredGeometry(pos, col, idx);
}

function buildShoreCrabGeo() {
  const parts = [];
  // Compact elliptical carapace
  const body = new THREE.SphereGeometry(0.26, 8, 6);
  body.scale(1.25, 0.52, 0.92);
  body.translate(0, 0.16, 0);
  parts.push(body);
  // Twin front pincers
  [-1, 1].forEach((s) => {
    const claw = new THREE.ConeGeometry(0.08, 0.28, 5);
    claw.rotateX(Math.PI * 0.42);
    claw.rotateY(s * -0.35);
    claw.translate(s * 0.24, 0.16, 0.24);
    parts.push(claw);
    // 3 splayed legs per side
    for (let l = 0; l < 3; l++) {
      const leg = new THREE.CylinderGeometry(0.024, 0.015, 0.34, 4);
      leg.rotateZ(s * 1.12);
      leg.translate(s * 0.32, 0.09, -0.14 + l * 0.14);
      parts.push(leg);
    }
  });
  return mergeParts(parts);
}

/** Herring gull, wings along +-X so that the vertex shader can flap them; beak towards +Z. */
function buildSeabirdGeo() {
  const pos = [], col = [], idx = [];
  const WHITE = [0.86, 0.86, 0.84], GREY = [0.20, 0.225, 0.25], DARK = [0.035, 0.036, 0.04], BEAK = [0.78, 0.50, 0.08];
  // Body: tail fan, belly, neck, head, beak
  const rings = [[-0.56, 0.115, 0.010, 0.02, WHITE], [-0.36, 0.070, 0.034, 0.015, WHITE], [-0.16, 0.100, 0.086, 0, WHITE], [0.06, 0.112, 0.105, 0, WHITE],
    [0.24, 0.080, 0.080, 0.02, WHITE], [0.34, 0.058, 0.062, 0.04, WHITE], [0.42, 0.050, 0.052, 0.045, WHITE], [0.47, 0.022, 0.024, 0.036, BEAK], [0.58, 0.006, 0.008, 0.022, BEAK]];
  const N = 8;
  rings.forEach(([z, w, h, y, c], r) => {
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      pos.push(Math.cos(a) * w, y + Math.sin(a) * h, z);
      col.push(...(r > 1 && r < 4 && Math.sin(a) > 0.8 ? GREY : c));
      if (r) { const p = (r - 1) * N, q = r * N, k = (i + 1) % N; idx.push(p + i, q + i, p + k, p + k, q + i, q + k); }
    }
  });
  // Wings: [span, leading edge z, chord, height, half thickness]
  const wing = [[0.06, 0.17, 0.30, 0.03, 0.022], [0.32, 0.23, 0.29, 0.075, 0.018], [0.62, 0.25, 0.24, 0.095, 0.012], [0.92, 0.12, 0.19, 0.070, 0.008], [1.18, -0.05, 0.12, 0.040, 0.005], [1.40, -0.24, 0.02, 0.015, 0.002]];
  for (const s of [-1, 1]) {
    const base = pos.length / 3;
    wing.forEach(([x, z, c, y, t], r) => {
      const top = r > 3 ? DARK : GREY, trail = r > 3 ? DARK : WHITE;
      for (const [f, h, k] of [[0, 0, r > 3 ? DARK : WHITE], [0.3, t, top], [0.8, t * 0.4, top], [1, -0.012, trail], [0.4, -t * 0.5, r > 4 ? DARK : WHITE]]) { pos.push(x * s, y + h, z - c * f); col.push(...k); }
      if (r) for (let i = 0; i < 5; i++) {
        const p = base + (r - 1) * 5 + i, q = base + r * 5 + i, p1 = base + (r - 1) * 5 + (i + 1) % 5, q1 = base + r * 5 + (i + 1) % 5;
        if (s > 0) idx.push(p, q, p1, p1, q, q1); else idx.push(p, p1, q, p1, q1, q);
      }
    });
  }
  return colouredGeometry(pos, col, idx);
}

/* ============================================================================
 * MAIN FLOOR 015 ECOLOGY SYSTEM BUILDER
 * ============================================================================ */
export function buildFloor15Ecology(scene, mats, { addCircleCollider = null, flora }) {
  const root = new THREE.Group();
  root.name = 'floor015_ecology';
  scene.add(root);
  const rng = createSeededRng(15015);
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // Canonical global_wind_vector_xyz: [8.0, 0.4, 1.2] from floors/floor-015/environment.yaml
  const windUniforms = {
    uTime: { value: 0 },
    uGlobalWind: { value: new THREE.Vector3(8.0, 0.4, 1.2) },
    uWindMult: { value: 1.0 }
  };

  function makeStaticInstanced(geo, mat, placements, colorsHex, castShadow = false, receiveShadow = true, skipBloomOcclusion = true) {
    if (!placements.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, placements.length);
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
      dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      if (colorsHex && colorsHex.length) {
        colorTmp.setHex(colorsHex[i % colorsHex.length]);
        // Subtle per-instance luminance variation
        const v = 0.88 + rng() * 0.24;
        colorTmp.multiplyScalar(v);
        im.setColorAt(i, colorTmp);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    im.userData.skipBloomOcclusion = skipBloomOcclusion;
    im.matrixAutoUpdate = false;
    im.updateMatrix();
    root.add(im);
    return im;
  }

  // --------------------------------------------------------------------------
  // 1. STRATIFIED BIOME SAMPLING ACROSS ALL 5 SUB-ZONES
  // --------------------------------------------------------------------------
  const pineList = [];
  const shrubList = [];
  const reedList = [];
  const driftwoodList = [];
  const reefList = [];
  const seaweedList = [];

  // A. Highlands, Cliffline Walk leeward slopes & outer fjord rim (Coastal Pines & Shrubs)
  for (let gx = -182; gx <= 182; gx += 12) {
    for (let gz = -182; gz <= 182; gz += 12) {
      const x = gx + (rng() - 0.5) * 9.5;
      const z = gz + (rng() - 0.5) * 9.5;
      if (isExcludedPlacement(x, z, false)) continue;
      const y = getFloor15Height(x, z);
      const slope = sampleSlope(x, z);

      // Coastal pines on flat highland ridges (never on steep cliff rims!)
      if (y >= 19.5 && y <= 46.0 && slope < 0.14 && !isNearSteepDrop(x, z, 4.2, 2.2) && pineList.length < 115) {
        // Favor cliffline east slopes & rim ridges with natural clumping
        const cluster = Math.sin(x * 0.045) * Math.cos(z * 0.045);
        if (cluster > -0.25 && rng() < 0.56) {
          const sc = 0.78 + rng() * 0.62;
          pineList.push({
            x, y: y - 0.25, z,
            ry: rng() * Math.PI * 2,
            sx: sc, sy: sc * (0.92 + rng() * 0.25), sz: sc
          });
          continue;
        }
      }
      // Coastal cliff shrubs on windward ridges & sloped terraces
      if (y >= 14.0 && y <= 44.0 && slope < 0.26 && shrubList.length < 170) {
        if (rng() < 0.42) {
          const sc = 0.68 + rng() * 0.85;
          shrubList.push({
            x, y: y - 0.14, z,
            ry: rng() * Math.PI * 2,
            sx: sc, sy: sc * (0.75 + rng() * 0.4), sz: sc
          });
        }
      }
    }
  }

  // B. Brine-Mist Fen (Southwest Wetland: x < -50, z > 114, y < 12) — Saltwater Reeds & Driftwood
  for (let gx = -168; gx <= -50; gx += 5.5) {
    for (let gz = 114; gz <= 224; gz += 5.5) {
      const x = gx + (rng() - 0.5) * 4.6;
      const z = gz + (rng() - 0.5) * 4.6;
      if (isExcludedPlacement(x, z, true)) continue;
      const y = getFloor15Height(x, z);
      const slope = sampleSlope(x, z);
      if (y >= 1.2 && y <= 10.5 && slope < 0.30) {
        if (reedList.length < 260 && rng() < 0.72) {
          const sc = 0.78 + rng() * 0.68;
          reedList.push({
            x, y: y - 0.08, z,
            ry: rng() * Math.PI * 2,
            sx: sc, sy: sc * (0.85 + rng() * 0.42), sz: sc
          });
        } else if (driftwoodList.length < 18 && rng() < 0.07) {
          driftwoodList.push({
            x, y: y + 0.12, z,
            rx: (rng() - 0.5) * 0.25,
            ry: rng() * Math.PI * 2,
            rz: Math.PI * 0.46 + (rng() - 0.5) * 0.16,
            sx: 0.7 + rng() * 0.6,
            sy: 1.0 + rng() * 1.1,
            sz: 0.7 + rng() * 0.6
          });
        }
      }
    }
  }

  // C. Shoreline Columnar Basalt Reefs & Intertidal Seaweed (Crustflat flanks, Hollow & Fen shore)
  for (let gx = -46; gx <= 46; gx += 7.0) {
    for (let gz = -132; gz <= 126; gz += 8.5) {
      const x = gx + (rng() - 0.5) * 5.8;
      const z = gz + (rng() - 0.5) * 6.8;
      if (isExcludedPlacement(x, z, true)) continue;
      const y = getFloor15Height(x, z);
      const slope = sampleSlope(x, z);
      const absX = Math.abs(x);

      // Columnar basalt reef clusters grounded strictly on flat tidal shoals (never floating on vertical cliff slopes!)
      if (y >= -0.2 && y <= 2.2 && slope < 0.28 && (absX > 22 || Math.hypot(x, z - 88) < 30) && reefList.length < 140) {
        if (rng() < 0.46) {
          const sc = 0.65 + rng() * 0.95;
          reefList.push({
            x, y: y - 0.30, z,
            ry: rng() * Math.PI * 2,
            sx: sc, sy: sc * (0.72 + rng() * 0.55), sz: sc
          });
        }
      }
      // Intertidal seaweed tufts across low-tide flats, wet mud & near reef rocks
      if (y >= -0.2 && y <= 2.1 && slope < 0.34 && seaweedList.length < 185) {
        if (rng() < 0.42) {
          const sc = 0.68 + rng() * 0.72;
          seaweedList.push({
            x, y: y - 0.04, z,
            ry: rng() * Math.PI * 2,
            sx: sc, sy: sc * (0.8 + rng() * 0.45), sz: sc
          });
        }
      }
    }
  }
  // Natural basalt reef clusters ringing South Bell-Buoy Atoll [0, 212] (0 extra DC!)
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.22;
    const rad = 14.0 + rng() * 8.0;
    const rx = Math.cos(ang) * rad;
    const rz = 212 + Math.sin(ang) * rad;
    if (Math.abs(rx) < 5.0 && rz < 212) continue; // keep causeway clear
    const ry = getFloor15Height(rx, rz);
    const sc = 0.85 + rng() * 0.75;
    reefList.push({
      x: rx, y: ry - 0.32, z: rz,
      ry: rng() * Math.PI * 2,
      sx: sc, sy: sc * (0.78 + rng() * 0.48), sz: sc
    });
  }

  // --------------------------------------------------------------------------
  // 2. INSTANCED VEGETATION & LANDFORM MESHES (FLOOR 041 PARABOLIC FOLIAGE + GLOBAL WIND!)
  // --------------------------------------------------------------------------
  const reflectedDetails = [];
  const seaweedMat = applyWindShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0, side: THREE.DoubleSide }),
    windUniforms,
    { bendStrength: 0.03, flutterStrength: 0.02, heightScale: 1.0, key: 'seaweed' }
  );
  const reefMat = new THREE.MeshStandardMaterial({
    map: mats.basalt.map,
    normalMap: mats.basalt.normalMap,
    color: 0x434d5b,
    roughness: 0.64,
    metalness: 0.10
  });

  // Trees, heath, fern, gorse and reeds are handed to the shared vegetation batch (world-flora.js)
  pineList.forEach((p) => flora.tree(p.x, p.y, p.z, (p.ry - Math.PI) * 0.12, p.sx * 0.80, p.sy * 0.80));
  shrubList.forEach((p, i) => flora.plant(['heather', 'fern', 'redheath', 'gorse', 'heather', 'fern', 'flowers'][i % 7], p.x, p.y, p.z, p.ry, p.sx * 1.05));
  reedList.forEach((p) => flora.plant('reed', p.x, p.y, p.z, p.ry, p.sx || 1));
  [
    [-57.5, -24], [-57.5, -14], [-57.5, 14], [-57.5, 24], [-57.5, 36],
    [-117, -11], [-117, 11], [-76, 36], [-66, 39], [-88, -32],
    [62, -20], [64, 20], [68, -38], [68, -68], [68, -96], [48, -112], [38, -116]
  ].forEach(([ax, az], i) => {
    for (let k = 0; k < 2; k++) {
      const x = ax + (rng() - 0.5) * 1.1, z = az + (rng() - 0.5) * 1.1;
      flora.plant(k ? 'redheath' : i % 2 ? 'fern' : 'heather', x, getFloor15Height(x, z), z, rng() * Math.PI, 0.85);
    }
  });

  // Solid colliders for coastal pines, basalt reef clusters, and driftwood so player never clips through!
  if (addCircleCollider) {
    for (let i = 0; i < pineList.length; i++) {
      const p = pineList[i];
      addCircleCollider(p.x, p.z, 0.56 * p.sx, p.y - 1.0, p.y + 8.5 * p.sy);
    }
    for (let i = 0; i < reefList.length; i++) {
      const r = reefList[i];
      addCircleCollider(r.x, r.z, 1.18 * r.sx, r.y - 1.0, r.y + 3.4 * r.sy);
    }
    for (let i = 0; i < driftwoodList.length; i++) {
      const d = driftwoodList[i];
      addCircleCollider(d.x, d.z, 0.85 * d.sx, d.y - 1.0, d.y + 2.0);
    }
  }

  makeStaticInstanced(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6), mats.wood, driftwoodList, null, false, true, true);
  if (reefMat?.color) reefMat.color.setHex(0x4c4740);
  const reefFallbackIm = makeStaticInstanced(buildColumnarReefGeo(), reefMat, reefList, [0x78828e, 0x646e7a, 0x86909c, 0x56606b], false, true, true);
  let _reefGlbStarted = false;
  const startReefGlb = () => {
    if (_reefGlbStarted || reefList.length === 0) return;
    _reefGlbStarted = true;
    extractFloor15InstancedModel('basalt_reef_cluster.glb', {
      targetHeight: 2.0,
      sinkY: 0.14,
      envMapIntensity: 0.92,
      roughnessScale: 1.05
    }).then((asset) => {
      if (!asset) return;
      dressAsGorgeRock(asset.material);
      const reefIm = makeStaticInstanced(asset.geometry, asset.material, reefList, null, false, true, true);
      if (reefIm && reefFallbackIm) {
        reefFallbackIm.visible = false;
        coreSwapInstances(reefIm, (i, s) => ({ n: i % 2 ? 'basalt_b' : 'basalt_a', s: s * 0.62, ry: i * 1.1 }));
      }
    }).catch(() => {});
  };
  const seaweedIm = makeStaticInstanced(buildSeaweedGeo(), seaweedMat, seaweedList, [0x2c2b18, 0x37301a, 0x262a18, 0x403019], false, false, true);
  if (seaweedIm) reflectedDetails.push(seaweedIm);

  // --------------------------------------------------------------------------
  // 3. DYNAMIC INTERTIDAL SHORE CRABS (36 CRABS — 1 InstancedMesh, ZERO GC!)
  // --------------------------------------------------------------------------
  const CRAB_COUNT = 36;
  const crabHomeX = new Float32Array(CRAB_COUNT);
  const crabHomeZ = new Float32Array(CRAB_COUNT);
  const crabBaseY = new Float32Array(CRAB_COUNT);
  const crabAngle = new Float32Array(CRAB_COUNT);
  const crabRange = new Float32Array(CRAB_COUNT);
  const crabSpeed = new Float32Array(CRAB_COUNT);
  const crabPhase = new Float32Array(CRAB_COUNT);
  const crabScale = new Float32Array(CRAB_COUNT);

  let placedCrabs = 0;
  let crabTries = 0;
  while (placedCrabs < CRAB_COUNT && crabTries < 500) {
    crabTries++;
    const cx = (rng() - 0.5) * 72;
    const cz = -112 + rng() * 204;
    if (isExcludedPlacement(cx, cz, true)) continue;
    const cy = getFloor15Height(cx, cz);
    if (cy < 0.0 || cy > 1.75) continue;
    crabHomeX[placedCrabs] = cx;
    crabHomeZ[placedCrabs] = cz;
    crabBaseY[placedCrabs] = cy;
    crabAngle[placedCrabs] = rng() * Math.PI * 2;
    crabRange[placedCrabs] = 2.2 + rng() * 3.8;
    crabSpeed[placedCrabs] = 0.75 + rng() * 0.85;
    crabPhase[placedCrabs] = rng() * Math.PI * 2;
    crabScale[placedCrabs] = 0.78 + rng() * 0.58;
    placedCrabs++;
  }

  const crabMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.16 });
  const crabIm = new THREE.InstancedMesh(buildShoreCrabGeo(), crabMat, placedCrabs);
  const crabPalette = [0x9e5036, 0x86573f, 0xb06240, 0x725849];
  for (let i = 0; i < placedCrabs; i++) {
    colorTmp.setHex(crabPalette[i % crabPalette.length]);
    crabIm.setColorAt(i, colorTmp);
  }
  if (crabIm.instanceColor) crabIm.instanceColor.needsUpdate = true;
  crabIm.frustumCulled = false;
  crabIm.castShadow = false;
  crabIm.receiveShadow = true;
  crabIm.userData.skipBloomOcclusion = true;
  root.add(crabIm);

  // Upgrade Intertidal Shore Crabs from procedural fallback to Cycles-baked tidal_shore_crab_baked.glb when visible or post-boot idle
  let _crabGlbStarted = false;
  const startCrabGlb = () => {
    if (_crabGlbStarted || placedCrabs <= 0) return;
    _crabGlbStarted = true;
    extractGlbInstancedAsset('tidal_shore_crab_baked.glb', {
      targetHeight: 0.45,
      sinkY: 0.02,
      aoMapIntensity: 0.90,
      envMapIntensity: 1.12
    }).then((asset) => {
      if (!asset) return;
      const oldGeo = crabIm.geometry;
      const oldMat = crabIm.material;
      asset.material.color.setHex(0xffffff);
      crabIm.geometry = asset.geometry;
      crabIm.material = asset.material;
      // Preserve gentle natural tonal variation per crab instance without overpowering baked PBR albedo
      const subtleTints = [0xffffff, 0xf2ece4, 0xe8edf2, 0xf5efe6];
      for (let i = 0; i < placedCrabs; i++) {
        colorTmp.setHex(subtleTints[i % subtleTints.length]);
        crabIm.setColorAt(i, colorTmp);
      }
      if (crabIm.instanceColor) crabIm.instanceColor.needsUpdate = true;
      oldGeo.dispose();
      oldMat.dispose();
    }).catch(() => {});
  };

  // --------------------------------------------------------------------------
  // 4. SOARING COASTAL SEABIRDS (22 BIRDS — 1 InstancedMesh + GPU Wing Flap!)
  // --------------------------------------------------------------------------
  const BIRD_COUNT = 33;
  const birdCx = new Float32Array(BIRD_COUNT);
  const birdCz = new Float32Array(BIRD_COUNT);
  const birdRx = new Float32Array(BIRD_COUNT);
  const birdRz = new Float32Array(BIRD_COUNT);
  const birdAlt = new Float32Array(BIRD_COUNT);
  const birdSpd = new Float32Array(BIRD_COUNT);
  const birdPhase = new Float32Array(BIRD_COUNT);
  const birdScale = new Float32Array(BIRD_COUNT);

  for (let i = 0; i < BIRD_COUNT; i++) {
    // Distribute flocks circling over Brinehold harbor, central cableway fjord & north canyon
    const zonePick = i % 3;
    birdCx[i] = zonePick === 0 ? -36 + (rng() - 0.5) * 44 : (zonePick === 1 ? (rng() - 0.5) * 50 : 12 + (rng() - 0.5) * 48);
    birdCz[i] = zonePick === 0 ? (rng() - 0.5) * 65 : (zonePick === 1 ? -75 + (rng() - 0.5) * 70 : 48 + (rng() - 0.5) * 65);
    birdRx[i] = 24 + rng() * 34;
    birdRz[i] = 18 + rng() * 30;
    birdAlt[i] = 44 + rng() * 44;
    birdSpd[i] = (0.14 + rng() * 0.14) * (i % 2 === 0 ? 1 : -1);
    birdPhase[i] = rng() * Math.PI * 2;
    birdScale[i] = 0.85 + rng() * 0.55;
    if (i % 11 < 4) {
      // Resident flock wheeling above the sea gate
      birdCx[i] = (rng() - 0.5) * 12;
      birdCz[i] = -118 + (rng() - 0.5) * 12;
      birdRx[i] = 13 + rng() * 16;
      birdRz[i] = 11 + rng() * 14;
      birdAlt[i] = 30 + rng() * 14;
    }
  }

  const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
  birdMat.customProgramCacheKey = () => 'floor015-seabird-flap-v2';
  birdMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBirdTime = windUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uBirdTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            float bSeed = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.17;
          #else
            float bSeed = 0.0;
          #endif
          float wingSpan = max( 0.0, abs( position.x ) - 0.12 );
          // Natural soaring rhythm: periodic flap burst + smooth coastal thermal glide
          float glideCycle = smoothstep( -0.15, 0.55, sin( uBirdTime * 0.85 + bSeed ) );
          float flap = sin( uBirdTime * 7.8 + bSeed * 4.0 ) * ( 0.18 + 0.44 * glideCycle );
          transformed.y += wingSpan * flap;
        }`
      );
  };
  const birdIm = new THREE.InstancedMesh(buildSeabirdGeo(), birdMat, BIRD_COUNT);
  birdIm.frustumCulled = false;
  birdIm.castShadow = false;
  birdIm.receiveShadow = false;
  birdIm.userData.skipBloomOcclusion = true;
  root.add(birdIm);

  // --------------------------------------------------------------------------
  // 5. GPU-ADVECTED SEA-BREEZE SALT SPRAY & MIST PARTICLES (1 Points Draw Call!)
  // --------------------------------------------------------------------------
  const SPRAY_COUNT = 420;
  const spraySeeds = new Float32Array(SPRAY_COUNT * 3);
  const spraySizes = new Float32Array(SPRAY_COUNT);
  for (let i = 0; i < SPRAY_COUNT; i++) {
    spraySeeds[i * 3] = rng();
    spraySeeds[i * 3 + 1] = rng();
    spraySeeds[i * 3 + 2] = rng();
    spraySizes[i] = 0.65 + rng() * 1.15;
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(spraySeeds, 3));
  sprayGeo.setAttribute('aSize', new THREE.BufferAttribute(spraySizes, 1));

  const sprayUniforms = {
    uTime: windUniforms.uTime,
    uGlobalWind: windUniforms.uGlobalWind,
    uWindMult: windUniforms.uWindMult,
    uCenter: { value: new THREE.Vector3(-104, 32, 2) },
    uOpacity: { value: 0.28 },
    uColor: { value: new THREE.Color(0xdaf0f7) }
  };
  const sprayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: sprayUniforms,
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uTime;
      uniform vec3 uGlobalWind;
      uniform float uWindMult;
      uniform vec3 uCenter;
      varying float vFade;

      void main() {
        vec3 box = vec3( 116.0, 38.0, 116.0 );
        vec3 baseOffset = position * box;
        // Drift seamlessly downwind along global_wind_vector_xyz around the player (zero CPU loop!)
        vec3 drift = uGlobalWind * ( uTime * ( 0.42 + uWindMult * 0.28 ) );
        vec3 rel = mod( baseOffset + drift - uCenter + box * 0.5, box ) - box * 0.5;
        rel.y += sin( uTime * 1.2 + position.x * 24.0 + position.z * 19.0 ) * 1.1;
        vec3 wp = uCenter + rel;

        // Soft boundary fade so particles never pop at volume edges
        vec3 edge = 1.0 - smoothstep( box * 0.34, box * 0.5, abs( rel ) );
        vFade = edge.x * edge.y * edge.z;

        vec4 mvPos = viewMatrix * vec4( wp, 1.0 );
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp( aSize * ( 210.0 / max( -mvPos.z, 1.5 ) ), 1.5, 11.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying float vFade;

      void main() {
        float d = length( gl_PointCoord - vec2( 0.5 ) );
        if ( d > 0.5 ) discard;
        float soft = 1.0 - smoothstep( 0.08, 0.5, d );
        gl_FragColor = vec4( uColor, soft * vFade * uOpacity );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.frustumCulled = false;
  root.add(sprayPoints);

  // --------------------------------------------------------------------------
  // 6. ZERO-ALLOCATION PER-FRAME UPDATE (CRABS, SEABIRDS, WIND & SALT SPRAY)
  // --------------------------------------------------------------------------
  function update(dt, elapsed, waterY, windSpeed, playerPos, fenFactor = 0, surgeFactor = 0, camY = 0) {
    if (!root.visible) return;
    if (playerPos && (playerPos.x * playerPos.x + playerPos.z * playerPos.z) > 520 * 520) return;
    windUniforms.uTime.value = elapsed;
    windUniforms.uWindMult.value = Math.max(0.45, windSpeed / 8.1);

    // Update GPU Salt-Spray Volume Center & Intensity
    sprayUniforms.uCenter.value.copy(playerPos);
    sprayUniforms.uOpacity.value = Math.min(0.55, 0.22 + fenFactor * 0.22 + surgeFactor * 0.14 + Math.max(0, (windSpeed - 8) * 0.02));

    // Defer off-spawn low-tide GLB upgrades until player/cam descends or post-boot idle
    if (!_reefGlbStarted && (elapsed >= 2.5 || playerPos.y < 18 || camY < 22)) startReefGlb();

    // Hide 0.45m low-tide crabs while high up on town plateaus (saves ~108k tris & 1 DC!)
    if (playerPos.y > 16 && camY > 20) {
      crabIm.visible = false;
      if (!_crabGlbStarted && elapsed >= 4.0) startCrabGlb();
    } else {
      crabIm.visible = true;
      if (!_crabGlbStarted) startCrabGlb();
      // Update Intertidal Shore Crabs (sideways scuttling, gracefully submerged during High Tide!)
      for (let i = 0; i < placedCrabs; i++) {
        const cy = crabBaseY[i];
        const submerged = waterY > cy + 0.55;
        if (submerged) {
          dummy.position.set(crabHomeX[i], cy - 2.0, crabHomeZ[i]);
          dummy.scale.set(0.0001, 0.0001, 0.0001);
          dummy.rotation.set(0, 0, 0);
        } else {
          const t = elapsed * crabSpeed[i] + crabPhase[i];
          const scuttle = Math.sin(t) + 0.18 * Math.sin(t * 3.0);
          const ang = crabAngle[i];
          const dist = scuttle * crabRange[i];
          const cx = crabHomeX[i] + Math.cos(ang) * dist;
          const cz = crabHomeZ[i] + Math.sin(ang) * dist;
          const gndY = getFloor15Height(cx, cz);
          const bob = Math.abs(Math.sin(t * 8.0)) * 0.03;
          dummy.position.set(cx, gndY + bob, cz);
          dummy.rotation.set(0, -ang + Math.PI * 0.5, Math.sin(t * 9.0) * 0.06);
          dummy.scale.setScalar(crabScale[i]);
        }
        dummy.updateMatrix();
        crabIm.setMatrixAt(i, dummy.matrix);
      }
      crabIm.instanceMatrix.needsUpdate = true;
    }

    // Update Soaring Seabirds (smooth elliptical fjord thermal orbits + realistic banking!)
    for (let i = 0; i < BIRD_COUNT; i++) {
      const a = elapsed * birdSpd[i] + birdPhase[i];
      const bx = birdCx[i] + Math.cos(a) * birdRx[i];
      const bz = birdCz[i] + Math.sin(a) * birdRz[i];
      const by = birdAlt[i] + Math.sin(a * 2.0 + i) * 3.2;
      const vx = -Math.sin(a) * birdRx[i] * birdSpd[i];
      const vz = Math.cos(a) * birdRz[i] * birdSpd[i];
      const yaw = Math.atan2(vx, vz);
      const bank = (birdSpd[i] > 0 ? -0.26 : 0.26) + Math.sin(a * 1.5) * 0.08;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, yaw, bank);
      dummy.scale.setScalar(birdScale[i]);
      dummy.updateMatrix();
      birdIm.setMatrixAt(i, dummy.matrix);
    }
    birdIm.instanceMatrix.needsUpdate = true;
  }

  reflectedDetails.push(crabIm, birdIm, sprayPoints);

  return {
    root,
    update,
    reflectedDetails,
    stats: {
      pines: pineList.length,
      shrubs: shrubList.length,
      reeds: reedList.length,
      driftwood: driftwoodList.length,
      reefs: reefList.length,
      seaweed: seaweedList.length,
      crabs: placedCrabs,
      seabirds: BIRD_COUNT,
      sprayParticles: SPRAY_COUNT
    }
  };
}
