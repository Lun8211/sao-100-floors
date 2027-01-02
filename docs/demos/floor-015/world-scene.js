// ai_assisted: true · human_reviewed: true
/**
 * SAO 100 Floors — Floor 015 gorge scene: continuous cliffs, sea gate, ferry towers, decks and cables.
 *
 * Everything is placed from `scene_layout.json`, the same file the Blender master layout reads, so the
 * game and the reference renders cannot drift apart. Collision and walking never use these meshes: they
 * come from the pure functions in world-gorge.js.
 *
 * Draw calls: cliffs are cut along the gorge for frustum culling, every static timber / masonry model
 * shares one trim atlas and one BatchedMesh, harbour props share a second one.
 *
 * Fallback: the disc terrain is only lowered under the cliff meshes after all three have loaded. If one
 * is missing the analytic terrain stays, and decks / towers are drawn as simple timber and stone blocks.
 */

import { NOISE_GLSL, noiseUniform } from './disc/noise-texture.js';
import { buildTurfRim } from './disc/turf-rim.js';
import { rockSurface } from './disc/rock-surface.js';
import * as THREE from 'three';
import { SKYLIGHT_GLSL, skylight } from './world-skylight.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { NICHES, NICHE_FLOOR_Y, gorgeWestX, gorgeEastX, westUpperZ, eastUpperZ, noise2, ANCHOR, DECKS, GORGE_MESH_Z, SALT_PILLARS, stairY, CLIFF_LEDGES, OLD_STAIR_PRINT, filledShore, setDrawnGround, restackMesh, drawnGroundHeight } from './world-gorge.js';
import { coreSwap } from './disc/core-swap.js';
import { readBytes, withFileUrl } from './disc/files.js';
import { sight, markVertices, DECK_MODULES, isDeckRail } from './sight.js';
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

const LAYOUT_URL = './scene_layout.json';
const DEMO_PREFIX = 'docs/demos/floor-015/';
const CLIFF_ASSETS = ['gorge_seabed_plateaus', 'gorge_cliff_0', 'gorge_cliff_1', 'gorge_cliff_2', 'gorge_cliff_3']; // the last ones hold all rock in its final shape
const TRIM_ASSETS = [
  'sea_gate_fortress', 'ferry_winch_tower_west', 'ferry_winch_tower_east', 'cliff_stilt_house',
  'boardwalk_stilt_curved', 'trestle_bridge_cave', 'cliff_stone_stairs', 'wood_jetty_dock', 'ferry_stage', 'cliff_stair_house'
];
const HARBOUR_ASSETS = ['dock_crane', 'coastal_rowboat'];

/* ----------------------------------------------------------------------------
 * LAYOUT
 * -------------------------------------------------------------------------- */

let _layoutPromise = null;

/** Resolves to the parsed layout, or null when it cannot be read (callers keep their fallbacks). */
export function loadSceneLayout() {
  if (!_layoutPromise) {
    _layoutPromise = fetch(LAYOUT_URL)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((layout) => {
        if (!layout) console.warn('[Floor015] scene_layout.json missing; gorge scene keeps its block fallback');
        return layout;
      });
  }
  return _layoutPromise;
}

/** Placements of one asset id (used by the shared crate / lantern / handcart batches). */
export async function getLayoutPlacements(assetId) {
  const layout = await loadSceneLayout();
  return layout ? layout.placements.filter((p) => p.asset === assetId) : [];
}

/** World matrix of a placement: T * Ry * shear(y += slope * z) * S. */
function placementMatrix(p, out = new THREE.Matrix4()) {
  const c = Math.cos(p.rotationY || 0), s = Math.sin(p.rotationY || 0);
  const [sx, sy, sz] = p.scale || [1, 1, 1];
  const [x, y, z] = p.position;
  return out.set(
    c * sx, 0, s * sz, x,
    0, sy, (p.slope || 0) * sz, y,
    -s * sx, 0, c * sz, z,
    0, 0, 0, 1
  );
}

/** Sagging cable: straight line minus a parabola with the given mid-span sag. */
export function cablePoint(c, t, out = new THREE.Vector3()) {
  const a = c.from, b = c.to;
  return out.set(
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t - 4 * c.sag * t * (1 - t),
    a[2] + (b[2] - a[2]) * t
  );
}

/* ----------------------------------------------------------------------------
 * MATERIALS
 * -------------------------------------------------------------------------- */

/**
 * Rock that faces away from the sun stays dark. Without this the normal map lights single pixels of such a
 * face, which then flicker against the face's own entry in the shadow map.
 */
const sunFacingLights = () => THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
  directLight.color *= smoothstep(0.0, 0.18, dot(nonPerturbedNormal, directLight.direction));`
);

/** Filled once the cliff GLB has arrived; until then loose rocks keep the look of their own model. */
const looseRock = { map: { value: null }, ready: { value: 0 } };

/** Loose boulders take the cliff texture, projected in world space, so they read as pieces of the same rock. */
export function dressAsGorgeRock(material) {
  material.metalness = 0;
  material.metalnessMap = null;
  material.customProgramCacheKey = () => 'f015-loose-rock-v2';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uCliff = looseRock.map;
    sh.uniforms.uCliffReady = looseRock.ready;
    sh.vertexShader = `varying vec3 vLrp;\n${sh.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 lrp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lrp = instanceMatrix * lrp;
      #endif
      vLrp = (modelMatrix * lrp).xyz;`);
    sh.fragmentShader = `uniform sampler2D uCliff;\nuniform float uCliffReady;\nvarying vec3 vLrp;\n${sh.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
      if (uCliffReady > 0.5) {
        vec3 n = abs(normalize(cross(dFdx(vLrp), dFdy(vLrp))));
        n = n * n * n; n /= n.x + n.y + n.z;
        vec3 q = vLrp / 9.0;
        vec3 a = texture2D(uCliff, q.zy).rgb * n.x + texture2D(uCliff, q.xz).rgb * n.y + texture2D(uCliff, q.xy).rgb * n.z;
        float fine = dot(texture2D(uCliff, q.zy * 3.7).rgb * n.x + texture2D(uCliff, q.xz * 3.7).rgb * n.y + texture2D(uCliff, q.xy * 3.7).rgb * n.z, vec3(0.2126, 0.7152, 0.0722));
        float l = dot(a, vec3(0.2126, 0.7152, 0.0722));
        a *= 0.42 + fine * 1.5;
        float dry = smoothstep(1.2, 2.6, vLrp.y) * smoothstep(0.35, 0.8, n.y);
        diffuseColor.rgb = mix(a, vec3(0.60, 0.59, 0.56) * clamp(0.40 + l * 2.2, 0.0, 1.0), dry * 0.4);
      }`);
  };
  material.needsUpdate = true;
  return material;
}

/** Rock, sand and shingle shared with the outer disc, so the gorge and the land around it are one geology. */
const GROUND_TEXTURES = { uRockA: 'cliff_pale_a', uRockN: 'cliff_pale_n', uSandA: 'sand_wet_a', uSandN: 'sand_wet_n', uStoneA: 'shingle_beach_a', uStoneN: 'shingle_beach_n', uSaltA: 'salt_flat_a', uSaltN: 'salt_flat_n', uTurfA: 'grass_turf_a' };

async function loadGroundTextures(fallbackMap, fallbackNormal) {
  const loader = new THREE.TextureLoader();
  const canResize = typeof createImageBitmap === 'function' && typeof document !== 'undefined';
  const out = {};
  await Promise.all(Object.entries(GROUND_TEXTURES).map(async ([key, name]) => {
    const colour = name.endsWith('_a');
    let t = null;
    if (canResize) {
      try {
        const bytes = await readBytes(`./textures/disc/${name}.webp`);
        const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), {
          resizeWidth: 512,
          resizeHeight: 512,
          resizeQuality: 'high',
          colorSpaceConversion: 'none',
          premultiplyAlpha: 'none'
        });
        const cv = document.createElement('canvas');
        cv.width = bmp.width;
        cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0);
        bmp.close();
        t = new THREE.CanvasTexture(cv);
      } catch {
        t = null;
      }
    }
    if (!t) {
      t = await withFileUrl(`./textures/disc/${name}.webp`, (url) => loader.loadAsync(url)).catch(() => null);
    }
    if (t) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
    }
    out[key] = t ?? (colour ? fallbackMap : fallbackNormal);
  }));
  return out;
}

/**
 * Layered rock with salt crust, dry turf and tide staining. The masks were baked per vertex:
 * uv1 = (salt, turf), uv2 = (wet, occlusion). Textures are projected in world space.
 */
function createGorgeMaterial({ ground, uniforms, slabOnTop }) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, envMapIntensity: 0.9, side: THREE.FrontSide });
  mat.name = slabOnTop ? 'f015_gorge_rock' : 'f015_gorge_shore';
  mat.customProgramCacheKey = () => `f015-gorge-v26-${slabOnTop ? 'rock' : 'shore'}`;
  mat.onBeforeCompile = (sh) => {
    for (const key in ground) sh.uniforms[key] = { value: ground[key] };
    Object.assign(sh.uniforms, skylight);
    sh.uniforms.uNoiseT = noiseUniform;
    sh.uniforms.uWaterLevel = uniforms.uWaterLevel;
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uRainWet = uniforms.uRainWet;
    sh.vertexShader = `
      attribute vec2 uv1;
      attribute vec2 uv2;
      attribute vec2 aRock;
      varying vec2 vRock;
      varying vec4 vMask;
      varying vec3 vWp;
      varying vec3 vWn;
      ${sh.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vMask = vec4(uv1, uv2); vRock = aRock.x + aRock.y < 0.001 ? vec2(0.5) : aRock;
      vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vWn = normalize(mat3(modelMatrix) * objectNormal);`
    );
    sh.fragmentShader = `
      uniform sampler2D ${Object.keys(GROUND_TEXTURES).join(', ')};
      uniform float uWaterLevel, uTime, uRainWet;
      varying vec4 vMask;
      varying vec2 vRock;
      varying vec3 vWp;
      varying vec3 vWn;
      const vec3 F15_LUM = vec3(0.2126, 0.7152, 0.0722);
      const float ROCK_LUM = 0.224; // mean of cliff_pale_a
      ${rockSurface}
      ${SKYLIGHT_GLSL}
      float f15Tide = 0.0, f15Rough = 0.93;
      vec3 f15N = vec3(0.0, 1.0, 0.0);
      ${NOISE_GLSL}#define f15n valueNoise
      ${sh.fragmentShader}`
      .replace(
        '#include <map_fragment>',
        `{
          float salt = vMask.x, turf = vMask.y, wet = vMask.z, ao = vMask.w;
          vec2 w = vWp.xz;
          float h = vWp.y, dist = distance(cameraPosition, vWp), nearK = 1.0 - smoothstep(60.0, 240.0, dist);
          vec3 N0 = normalize(vWn);
          float m1 = f15n(w / 61.0), m2 = f15n(w / 17.0), m3 = f15n(w / 4.3), m4 = f15n(w * 1.1);
          float along = w.x + w.y;

          // Bedded cliff rock on three planes: joints at 5.5 m, broad tone at 43 m.
          // Project along the real face: with smoothed normals the beds smear over broken blocks.
          vec3 fN = cross(dFdx(vWp), dFdy(vWp)); fN = dot(fN, fN) > 0.0 ? normalize(fN) : N0; if (dot(fN, N0) < 0.0) fN = -fN;
          vec3 b = pow(abs(normalize(mix(N0, fN, 0.75))), vec3(4.0)); b /= b.x + b.y + b.z;
          vec3 jp = bendJoints(vWp);
          float blur = 0.0; // the joints in the picture are brick sized: from afar the carved beds carry the wall instead
          vec3 A = texture2D(uRockA, jp.zy / 9.0, blur).rgb * b.x + texture2D(uRockA, w / 9.0, blur).rgb * b.y + texture2D(uRockA, jp.xy / 9.0, blur).rgb * b.z;
          vec3 F = texture2D(uRockA, vWp.zy / 43.0).rgb * b.x + texture2D(uRockA, w / 43.0).rgb * b.y + texture2D(uRockA, vWp.xy / 43.0).rgb * b.z;
          vec2 ex = texture2D(uRockN, jp.zy / 9.0).rg * 2.0 - 1.0, ey = texture2D(uRockN, w / 9.0).rg * 2.0 - 1.0, ez = texture2D(uRockN, jp.xy / 9.0).rg * 2.0 - 1.0;
          vec3 pn = vec3(0.0, -ex.y, ex.x) * b.x + vec3(ey.x, 0.0, -ey.y) * b.y + vec3(ez.x, -ez.y, 0.0) * b.z;
          if (dist < 170.0) { vec3 D = texture2D(uRockA, vWp.zy / 1.7).rgb * b.x + texture2D(uRockA, w / 1.7).rgb * b.y + texture2D(uRockA, vWp.xy / 1.7).rgb * b.z; A *= mix(vec3(1.0), vec3(clamp(dot(D, F15_LUM) / ROCK_LUM, 0.45, 1.7)), 0.18 * (1.0 - smoothstep(35.0, 95.0, dist))); }
          // A fine-grained rock picture gives grain only; the pale sandstone colour is set here and the cracks are modelled.
          A *= rockHue(vWp); F *= 0.27 / ROCK_LUM;
          float lum = dot(A, F15_LUM);
          vec3 rock = mix(A, A * dot(F, F15_LUM) / 0.27, 0.22 + 0.30 * smoothstep(60.0, 160.0, dist));
          // The model carries beds, joints and blocks. Colour follows them: every bed has its own tone (vRock.x),
          // worn edges are pale and corners hold dirt (vRock.y).
          float run = jp.x + jp.z, stain = f15n(vec2(run * 0.23, h * 0.030)) * 0.6 + f15n(vec2(run * 0.9 + 5.0, h * 0.05)) * 0.4, tone = vRock.x - 0.5, edge = vRock.y - 0.5;
          rock *= (1.0 + 0.95 * tone) * (0.82 + 0.36 * m2);
          rock = mix(rock, rock * vec3(1.16, 0.90, 0.66), smoothstep(0.50, 0.78, stain * 0.55 + m1 * 0.45) * 0.30 * (1.0 - b.y)); // iron stains
          rock *= mix(vec3(1.0), vec3(1.14, 1.13, 1.11), smoothstep(0.06, 0.40, edge)) * mix(vec3(1.0), vec3(0.76, 0.74, 0.72), smoothstep(0.04, 0.42, -edge));
          rock = mix(rock, rock * vec3(0.66, 0.68, 0.70), smoothstep(0.60, 0.84, stain) * 0.40 * (1.0 - b.y) * smoothstep(0.75, 0.35, vMask.w + 0.25 * m1)); // seepage below the ledges
          f15Rough = 0.93 - 0.10 * smoothstep(0.60, 0.84, stain);
          pn -= N0 * dot(N0,pn);
          ${slabOnTop ? `
          // Baked masks are per vertex: a steep triangle must not inherit the turf of its flat neighbour.
          vec3 fx = dFdx(vWp), fy = dFdy(vWp);
          float flat01 = smoothstep(0.38, 0.68, abs(normalize(cross(fx, fy)).y));
          turf *= flat01;
          float up = clamp((vWn.y - 0.62) * 4.0, 0.0, 1.0) * flat01;
          // Salt spray dries in broad patches on the open rims, turf holds in the hollows between.
          // The high-tide line carries on from the outer cliffs: algae below, bare rock above.
          rock = mix(rock, rock * vec3(0.36, 0.38, 0.32), (1.0 - smoothstep(4.2, 7.6, h + ((m3 - 0.5) * 0.7 + (m4 - 0.5) * 0.4) * 3.0)) * (1.0 - up) * 0.80); // wet foot with weed
          rock = mix(rock, rock * vec3(0.66, 0.66, 0.60), (1.0 - smoothstep(18.2, 20.4, h + ((m3 - 0.5) * 0.5 + (m4 - 0.5) * 0.3) * 3.0)) * (1.0 - up) * 0.48);
          float patchy = m2 * 0.5 + m3 * 0.35 + m4 * 0.15;
          salt = max(salt, up * smoothstep(0.50, 0.72, patchy) * 0.7 * step(2.5, h));
          salt *= smoothstep(16.5, 21.5, h + (m3 - 0.5) * 3.0); // rinsed off twice a day below the high-tide line
          turf = max(turf, up * (1.0 - smoothstep(0.36, 0.56, patchy)) * 0.95 * smoothstep(19.0, 24.0, h));` : `
          // Foreshore: rippled sand and shingle between low rock plates; salt dries on the higher ones.
          float steep = (1.0 - smoothstep(0.72, 0.90, N0.y + (m3 - 0.5) * 0.12));
          vec3 sand = mix(texture2D(uSandA, w * 0.061).rgb, texture2D(uSandA, w / 3.4).rgb, nearK * 0.8);
          vec3 stone = mix(texture2D(uStoneA, w * 0.061).rgb, texture2D(uStoneA, w / 2.9).rgb, nearK * 0.85);
          vec3 crustA = mix(texture2D(uSaltA, w * 0.043).rgb, texture2D(uSaltA, w / 5.5).rgb, nearK * 0.7);
          vec2 es = texture2D(uSandN, w / 3.4).rg * 2.0 - 1.0, et = texture2D(uStoneN, w / 2.9).rg * 2.0 - 1.0, ec = texture2D(uSaltN, w / 5.5).rg * 2.0 - 1.0;
          float kStone = smoothstep(0.44, 0.60, m2 * 0.6 + m3 * 0.3 + (dot(stone, F15_LUM) - 0.12) * 0.7);
          float kCrust = smoothstep(0.7, 1.9, h + (m2 - 0.5) * 1.6) * smoothstep(0.42, 0.62, m1 * 0.45 + m3 * 0.35 + m4 * 0.2);
          vec3 flatC = mix(sand * vec3(0.78, 0.77, 0.77), stone * 1.05, kStone);
          flatC = mix(flatC, crustA * vec3(0.86, 0.85, 0.83), kCrust * 0.8);
          flatC *= (0.62 + 0.42 * m1) * (0.80 + 0.40 * m2);
          vec2 e = mix(mix(es * 0.7, et * 0.55, kStone), ec * 0.6, kCrust * 0.8) * nearK;
          rock = mix(flatC, rock * 0.9, steep);
          pn = mix(vec3(e.x, 0.0, -e.y), pn, steep);
          lum = mix(dot(flatC, F15_LUM), lum, steep);
          salt *= 0.55;`}
          float crust = clamp((salt * 1.25 + (lum - 0.2) * 1.2 + m3 * 0.7 + m4 * 0.3 - 1.02) * 1.5, 0.0, 1.0) * clamp(salt * 2.2, 0.0, 1.0) * 0.50;
          vec3 c = mix(rock, vec3(0.62, 0.61, 0.585) * clamp(0.45 + lum * 2.1, 0.0, 1.08), crust);
          float tide = (1.0 - smoothstep(2.6, 4.6, h + (m3 - 0.5) * 1.6 + (m4 - 0.5) * 0.8)) * (1.0 - smoothstep(0.80, 0.95, b.y));
          c *= mix(vec3(1.0), vec3(0.36, 0.40, 0.31), tide * 0.85); f15Rough = mix(f15Rough, 0.42, tide * 0.7); // wet band with weed, over the salt
          // Short turf with bare earth showing where it is trodden thin.
          vec3 blade = texture2D(uTurfA, w / 2.3).rgb, sward = texture2D(uTurfA, w.yx / 7.9 + 0.37).rgb; float turfH = blade.g;
          vec3 turfC = mix(blade, sward, 0.35 + 0.5 * (1.0 - nearK)) * mix(vec3(0.84, 0.80, 0.58), vec3(1.12, 0.88, 0.66), m3);
          turfC = mix(vec3(dot(turfC, F15_LUM)) * vec3(1.05, 1.0, 0.72), turfC, 0.62) * 0.82;
          turfC = mix(turfC, vec3(0.115, 0.088, 0.060) * (0.55 + 2.2 * dot(blade, F15_LUM)), smoothstep(0.62, 0.80, m4 * 0.45 + m2 * 0.55 + (0.12 - blade.g) * 0.8));
          float tb = clamp((turf * 1.6 + m4 * 0.45 + lum - 0.95) * 2.4, 0.0, 1.0) * clamp(turf * 2.0, 0.0, 1.0);
          c = mix(c, turfC, tb);
          pn = mix(pn, vec3(turfH - texture2D(uTurfA, w / 2.3 + vec2(0.006, 0.0)).g, 0.0, turfH - texture2D(uTurfA, w / 2.3 + vec2(0.0, 0.006)).g) * 9.0 * nearK, tb);
          ${slabOnTop ? `// Where the turf breaks off, earth with roots and buried stones shows before the rock begins.
          float bank = smoothstep(0.10, 0.5, vMask.y) * (1.0 - flat01) * smoothstep(19.0, 23.0, h) * (1.0 - smoothstep(0.50, 0.66, f15n(vec2(along * 1.7, h * 2.1)) * 0.6 + f15n(vec2(along * 4.1, h * 5.0)) * 0.4));
          c = mix(c, vec3(0.120, 0.086, 0.055) * (0.5 + 0.9 * f15n(vec2(along * 9.0, h * 7.0))), bank * 0.9);` : ''}
          c = mix(c, vec3(0.022, 0.025, 0.017), wet * 0.34);

          // Live tide: rock below and 1.6 m above the water line is damp, with a thin line of foam.
          float lap = sin(vWp.x * 0.31 + vWp.z * 0.27 + uTime * 1.6) * 0.07 + (m4 - 0.5) * 0.22;
          float above = h - uWaterLevel;
          f15Tide = (1.0 - smoothstep(0.05, ${slabOnTop ? '1.6' : '0.9'} + lap * 2.0, above)) * (1.0 - tb * 0.5);
          c *= mix(vec3(1.0), vec3(0.50, 0.54, 0.56), f15Tide);
          c *= mix(1.0, 0.74, uRainWet * (1.0 - f15Tide));
          float foam = (1.0 - smoothstep(0.0, 0.34, abs(above - 0.10 - lap))) * smoothstep(0.35, 0.75, f15n(w * 2.3 + uTime * 0.12));
          c = mix(c, vec3(0.62, 0.68, 0.70), foam * (0.25 + 0.75 * smoothstep(0.45, 0.70, f15n(w * 7.0))) * 0.34 * (1.0 - smoothstep(0.60, 0.84, vWn.y)));
          f15N = normalize(N0 + pn * mix(0.95, 0.35, tb) * (1.0 - smoothstep(180.0, 420.0, dist)));
          diffuseColor.rgb = c * mix(1.0, ao, 0.35);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = f15Rough - 0.35 * vMask.z;
        roughnessFactor = mix(roughnessFactor, ${slabOnTop ? '0.46' : '0.34'}, max(f15Tide, uRainWet * 0.45));`
      )
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(f15N, 0.0)).xyz);')
      .replace('#include <lights_fragment_begin>', sunFacingLights()) // read late: world-grade.js has patched the chunk by now
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        { // Look out from in front of the wall: a hollow under the rim still sees the gorge, and the sunlit beach and far side light it.
          vec3 wn = normalize(vWn), so = skyOpen(vWp + vec3(wn.x, 0.0, wn.z) * 2.2, wn); float open = max(so.x, 0.62 * vMask.w * (1.0 - 0.5 * max(wn.y, 0.0)));
          reflectedLight.indirectDiffuse *= mix(1.0, vMask.w, 0.55) * mix(0.34, 1.0, open); reflectedLight.indirectDiffuse += diffuseColor.rgb * lampPool() * max(wn.y, 0.0);
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * (vec3(0.080, 0.070, 0.058) * so.y * (1.0 - 0.72 * max(wn.y, 0.0)) + vec3(0.200, 0.172, 0.140) * min(skyWall, 0.8) * (0.4 + 0.6 * open)) * mix(0.35, 1.0, vMask.w);
          #endif
        }
        reflectedLight.indirectSpecular *= vMask.w;`
      );
  };
  return mat;
}

/* ----------------------------------------------------------------------------
 * TERRAIN UNDER THE CLIFF MESHES
 * -------------------------------------------------------------------------- */

/**
 * Lowers disc-terrain vertices that the gorge meshes cover: the whole gorge floor, and plateau vertices
 * whose cell would otherwise bridge a cliff edge. Original normals are kept on purpose.
 */
function sinkTerrainUnderGorge(terrain, ramps) {
  const attr = terrain.geometry.attributes.position;
  const a = attr.array;
  const n = Math.round(Math.sqrt(attr.count));
  const src = new Float32Array(attr.count);
  for (let i = 0; i < attr.count; i++) src[i] = a[i * 3 + 1];
  const nearRamp = (x, z) => {
    for (const r of ramps) {
      const dx = r.bx - r.ax, dz = r.bz - r.az;
      const t = Math.max(0, Math.min(1, ((x - r.ax) * dx + (z - r.az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - r.ax - dx * t, z - r.az - dz * t) < r.halfW + 8) return true;
    }
    return false;
  };
  const buried = new Uint8Array(attr.count);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i, x = a[k * 3], z = a[k * 3 + 2];
      if (z < GORGE_MESH_Z[0] || z > GORGE_MESH_Z[1]) continue;
      const d = x < 0 ? gorgeWestX(z) - x : x - gorgeEastX(z);
      if (d < 0) {
        a[k * 3 + 1] = -2.5;
        if (d < -1.0 && z > GORGE_MESH_Z[0] + 4 && z < GORGE_MESH_Z[1] - 4) buried[k] = 1;
        continue;
      }
      const face = x < 0
        ? (x > -147 ? Math.abs(z - westUpperZ(x)) : 1e9)
        : (x < 140 ? Math.abs(z - eastUpperZ(x)) : 1e9);
      const nearAnchor = Math.hypot(x - ANCHOR.x, z - ANCHOR.z) < 22;
      if (d >= 12 && face >= 12 && !nearAnchor && !nearRamp(x, z)) continue;
      let lo = src[k];
      const ring = nearAnchor || face < 12 ? 2 : 1; // tall walls need a wider margin than one 3.9 m cell
      for (let v = -ring; v <= ring; v++) {
        for (let u = -ring; u <= ring; u++) {
          const jj = j + v, ii = i + u;
          if (jj >= 0 && jj < n && ii >= 0 && ii < n) lo = Math.min(lo, src[jj * n + ii]);
        }
      }
      if (src[k] - lo > 3) a[k * 3 + 1] = lo - 1.5;
    }
  }
  attr.needsUpdate = true;
  setDrawnGround(a);
  // Prune triangles whose 3 vertices are ALL buried under gorge meshes (eliminates hidden double terrain overdraw).
  const idx = terrain.geometry.index;
  if (idx) {
    const oldArr = idx.array;
    const kept = [];
    for (let t = 0; t + 2 < oldArr.length; t += 3) {
      const i0 = oldArr[t], i1 = oldArr[t + 1], i2 = oldArr[t + 2];
      if (buried[i0] && buried[i1] && buried[i2]) continue;
      kept.push(i0, i1, i2);
    }
    if (kept.length < oldArr.length) {
      const Typed = oldArr.constructor;
      terrain.geometry.setIndex(new THREE.BufferAttribute(new Typed(kept), 1));
    }
  }
}

/* ----------------------------------------------------------------------------
 * GEOMETRY HELPERS
 * -------------------------------------------------------------------------- */

/** Rock next to a stair, a deck or a bridge keeps its modelled shape: people walk there. */
function besideWay(ramps, room = 2.4) {
  const ways = ramps.map((r) => [r.ax, stairY(r, 0), r.az, r.bx, stairY(r, 1), r.bz, r.halfW + room]);
  for (const l of CLIFF_LEDGES) ways.push([l.a[0], l.y, l.a[1], l.b[0], l.y, l.b[1], l.half + room]);
  for (const d of DECKS) for (let k = 0; k < d.pts.length - 1; k++) ways.push([...d.pts[k].slice(0, 3), ...d.pts[k + 1].slice(0, 3), d.half + room]);
  return (x, y, z) => ways.some(([ax, ay, az, bx, by, bz, reach]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const h = y - ay - (by - ay) * t;
    return h > -1.6 && h < 4.5 && Math.hypot(x - ax - dx * t, z - az - dz * t) < reach;
  });
}

/**
 * Clears rock out of the walkways: tops that bulge over a stair or deck are pressed below it,
 * faces that lean into the way are moved back to its edge.
 */
function clearWalkways(parts, ramps) {
  // The two copies of a section boundary must make the same decision
  // (sink or push sideways), even when they carry different shading normals.
  const up = new Map();
  const keysByPart = parts.map(geometry => {
    const p=geometry.attributes.position.array, n=geometry.attributes.normal.array;
    const keys=[];
    for(let i=0;i<p.length;i+=3) {
      const k=[Math.round(p[i]*50),Math.round(p[i+1]*50),Math.round(p[i+2]*50)].join(',');
      keys.push(k);
      up.set(k,Math.min(up.get(k)??1,n[i+1]));
    }
    return keys;
  });
  const ways = ramps.map((r) => ({
    ax: r.ax, az: r.az, bx: r.bx, bz: r.bz, at: (t) => stairY(r, t), reach: r.halfW + 0.9, headroom: r.cut ? 60 : 5, sink: 0.8, t0: 0.03, t1: 0.97
  }));
  for (const l of CLIFF_LEDGES) ways.push({ ax: l.a[0], ay: l.y, az: l.a[1], bx: l.b[0], by: l.y, bz: l.b[1], reach: l.half + 0.6, headroom: 60, sink: 0.6, t0: 0, t1: 1 });
  // In the gully the measured ground holds the rock as it was pressed under the old stairs; keep that shape.
  for (const o of OLD_STAIR_PRINT) ways.push({ ...o, t0: 0.03, t1: o.t1, reach: 4.7, headroom: 60, sink: 0.8, at: (t) => t < o.t0 ? o.y0 + (o.y1 - o.y0) * t / o.t0 : t < o.t1 ? o.y1 : o.y1 + (o.y2 - o.y1) * (t - o.t1) / (1 - o.t1) });
  for (const d of DECKS) {
    for (let k = 0; k < d.pts.length - 1; k++) {
      const a = d.pts[k], b = d.pts[k + 1];
      ways.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], reach: d.half + 1.1, headroom: 3.0, sink: 0.5, t0: 0, t1: 1 });
    }
  }
  for (let part=0;part<parts.length;part++) {
    const p=parts[part].attributes.position.array, keys=keysByPart[part];
    for (const w of ways) {
      const dx = w.bx - w.ax, dz = w.bz - w.az, l2 = dx * dx + dz * dz;
      for (let i = 0; i < p.length; i += 3) {
        const t = ((p[i] - w.ax) * dx + (p[i + 2] - w.az) * dz) / l2;
        if (t < w.t0 || t > w.t1) continue;
        const ox = p[i] - w.ax - dx * t, oz = p[i + 2] - w.az - dz * t, off = Math.hypot(ox, oz);
        const y = w.at ? w.at(t) : w.ay + (w.by - w.ay) * t;
        if (off > w.reach || p[i + 1] < y - w.sink || p[i + 1] > y + w.headroom) continue;
        if (up.get(keys[i / 3]) > 0.45 || w.headroom > 10 || off < 0.4) {
          p[i + 1] = y - w.sink;
        } else {
          p[i] += (ox / off) * (w.reach - off);
          p[i + 2] += (oz / off) * (w.reach - off);
        }
      }
    }
  }
}

/** One GLB mesh as an indexed float geometry in model space. `masks` keeps the baked rock masks. */
function bakeMesh(o, masks = false) {
  const src = o.geometry.attributes, count = src.position.count;
  const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  const v = new THREE.Vector3();
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(src.position, i).applyMatrix4(o.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(src.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const name of masks ? ['uv', 'uv1', 'uv2'] : ['uv']) {
    const a = src[name], out = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) { out[i * 2] = a.getX(i); out[i * 2 + 1] = a.getY(i); }
    g.setAttribute(name, new THREE.BufferAttribute(out, 2));
  }
  const index = o.geometry.index;
  g.setIndex(index ? Array.from(index.array) : Array.from({ length: count }, (_, i) => i));
  return g;
}

/** One section of the finished cliffs. Masks: uv1 = salt / turf, uv2 = wet / open to the sky, aRock = tone of the bed / worn edge. */
function bakeRock(o) {
  const g = bakeMesh(o, true), { uv, uv1, uv2 } = g.attributes;
  g.deleteAttribute('uv'); g.setAttribute('uv1', uv); g.setAttribute('uv2', uv1); g.setAttribute('aRock', uv2);
  return g;
}

/** All meshes of a GLB merged into one geometry, with the first material found. */
function bakeModelGeometry(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const parts = [];
  let material = null;
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    material ??= Array.isArray(o.material) ? o.material[0] : o.material;
    parts.push(bakeMesh(o));
  });
  if (!parts.length) return null;
  const geometry = parts.length === 1 ? parts[0] : BufferGeometryUtils.mergeGeometries(parts, false);
  return { geometry, material };
}

/** Cliff sections in one draw call; sections outside the view are still skipped. */
function buildSectionBatch(name, geometries, material, castShadow) {
  let verts = 0, idx = 0;
  for (const g of geometries) { verts += g.attributes.position.count; idx += g.index.count; }
  const batch = new THREE.BatchedMesh(geometries.length, verts, idx, material);
  batch.name = name;
  const identity = new THREE.Matrix4();
  for (const g of geometries) {
    batch.setMatrixAt(batch.addInstance(batch.addGeometry(g)), identity);
    g.dispose();
  }
  batch.computeBoundingBox();
  batch.computeBoundingSphere();
  batch.castShadow = castShadow;
  batch.receiveShadow = true;
  return batch;
}

/**
 * Salt columns of the sluice approach: bedded, undercut and leaning, in the same rock material as the cliffs
 * (uv in 26 m tiles, uv1 = salt / turf, uv2 = wet / light), so they cost no extra draw call.
 */
function buildSaltPillars(heightAt) {
  const RADIAL = 10, TILE = 26;
  const beds = [ // [height 0..1, radius]: hard beds stand proud, soft joints are eaten back
    [-0.08, 1.42], [0.05, 1.30], [0.08, 0.98], [0.21, 1.16], [0.25, 0.86], [0.42, 1.04], [0.45, 0.74],
    [0.60, 0.90], [0.64, 0.64], [0.78, 0.76], [0.82, 0.48], [0.94, 0.52], [1.0, 0.06]
  ];
  const parts = SALT_PILLARS.map(([x, z, h], n) => {
    const base = heightAt(x, z), pos = [], uv = [], uv1 = [], uv2 = [], index = [];
    beds.forEach(([t, r], j) => {
      const y = base + t * h, lean = Math.max(0, t) * 0.55;
      for (let i = 0; i <= RADIAL; i++) {
        const k = i % RADIAL, a = (k / RADIAL) * Math.PI * 2 + n;
        const rr = r * (0.80 + 0.42 * noise2(k * 1.7 + n * 9.1, j * 0.55 + n)) * (h > 10 ? 1.08 : 1);
        pos.push(x + Math.cos(a) * rr + Math.cos(n * 2.3) * lean, y + (noise2(k * 2.3, j + n * 5) - 0.5) * 0.22, z + Math.sin(a) * rr + Math.sin(n * 2.3) * lean);
        uv.push((i / RADIAL) * 7.2 / TILE + n * 0.37, y / TILE);
        uv1.push(Math.min(1, Math.max(0, t * 1.5)) * 0.9, 0);
        uv2.push(1 - Math.min(1, Math.max(0, (t - 0.02) / 0.10)), j % 2 ? 1 : 0.72);
      }
    });
    const row = RADIAL + 1;
    for (let j = 0; j < beds.length - 1; j++) {
      for (let i = 0; i < RADIAL; i++) {
        const a = j * row + i;
        index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    g.setAttribute('uv2', new THREE.Float32BufferAttribute(uv2, 2));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    return flat;
  });
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  merged.setIndex(Array.from({ length: merged.attributes.position.count }, (_, i) => i));
  return merged;
}

/**
 * Sea stack round a free-standing refuge pier: bedded rock that hugs the masonry on the ladder side and swells
 * everywhere else, with a spur behind the shelter. Same attributes as the salt columns, so it joins their section.
 */
function buildRefugeStacks(heightAt) {
  const TILE = 26;
  const column = (cx, cz, hx, hz, y0, y1, swell, seed, salt) => {
    const ring = [];
    const side = (ax, az, bx, bz, nx, nz, n) => { for (let i = 0; i < n; i++) ring.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n, nx, nz]); };
    side(hx, -hz, hx, hz, 1, 0, 8); side(hx, hz, -hx, hz, 0, 1, 7); side(-hx, hz, -hx, -hz, -1, 0, 8); side(-hx, -hz, hx, -hz, 0, -1, 7);
    for (const i of [0, 8, 15, 23]) { ring[i][2] = Math.sign(ring[i][0]) * 0.75; ring[i][3] = Math.sign(ring[i][1]) * 0.75; }
    const beds = [];
    for (let y = y0, j = 0; y < y1 - 0.7; j++) { // hard bed, then a joint eaten back
      const thick = 1.1 + 1.7 * noise2(seed + j * 3.1, 7.7);
      beds.push([y, 0.62], [Math.min(y1 - 0.3, y + thick), 0.50], [Math.min(y1 - 0.15, y + thick + 0.22), 0.06]);
      y += thick + 0.42;
    }
    beds.push([y1 - 0.12, 0.34], [y1, 0.16]);
    const n = ring.length, pos = [], uv = [], uv1 = [], uv2 = [], index = [];
    beds.forEach(([y, r], j) => {
      const t = (y - y0) / (y1 - y0);
      for (let i = 0; i <= n; i++) {
        const [px, pz, nx, nz] = ring[i % n], k = i % n;
        const lump = noise2(k * 0.62 + seed, y * 0.21 + seed), chip = noise2(k * 1.9 + seed * 3, j * 1.3);
        const g = 0.09 + swell(px, pz) * (r * (0.35 + 1.25 * lump) + 0.38 * chip + 1.5 * Math.max(0, 0.16 - t) * (1 + lump));
        pos.push(cx + px + nx * g, y + (j && j < beds.length - 1 ? (chip - 0.5) * 0.16 : 0), cz + pz + nz * g);
        uv.push((i / n) * (hx + hz) * 4 / TILE + seed * 0.37, y / TILE);
        uv1.push(salt * Math.min(1, Math.max(0, 1.3 - t)) * (0.55 + 0.6 * lump), 0);
        uv2.push(1 - Math.min(1, Math.max(0, (t - 0.02) / 0.10)), r > 0.1 ? 1 : 0.62);
      }
    });
    const row = n + 1;
    for (let j = 0; j < beds.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = j * row + i;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
    const top = (beds.length - 1) * row, mid = pos.length / 3;
    pos.push(cx, y1 + 0.012, cz); uv.push(seed, y1 / TILE); uv1.push(0.2, 0); uv2.push(0, 1);
    for (let i = 0; i < n; i++) index.push(top + i, mid, top + i + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    g.setAttribute('uv2', new THREE.Float32BufferAttribute(uv2, 2));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    return flat;
  };
  const parts = NICHES.filter((n) => n.pier).flatMap((n) => {
    const clear = (x, z) => (x * n.dir > 3.7 ? THREE.MathUtils.smoothstep(Math.abs(z), 1.5, 3.1) : 1); // rungs and rails stay free
    const x0 = n.x - n.dir * 0.35, foot = Math.min(...[-5, 0, 5].flatMap((a) => [-5, 5].map((b) => heightAt(x0 + a, n.z + b))));
    return [
      column(x0, n.z, 3.82, 4.52, foot - 1.2, NICHE_FLOOR_Y, clear, 3.7, 0.75),
      column(n.x - n.dir * 3.35, n.z, 0.68, 4.2, NICHE_FLOOR_Y - 0.5, 24.35, (x) => (x * n.dir > 0 ? 0.15 : 0.9), 9.2, 0.1)
    ];
  });
  if (!parts.length) return null;
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  merged.setIndex(Array.from({ length: merged.attributes.position.count }, (_, i) => i));
  return merged;
}

/** Copy of a deck or stair module without the rail on one side, for the spot where another way leaves it. */
function openRail(asset, geometry, side) {
  const stairs = asset === 'cliff_stone_stairs'; // treads fall 0.9 m per metre, the curb stands on them
  const p = geometry.attributes.position, idx = geometry.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    let out = Infinity, lo = Infinity, hi = -Infinity;
    for (let k = 0; k < 3; k++) {
      const v = idx[i + k], y = p.getY(v) + (stairs ? 0.9 * p.getZ(v) : 0);
      out = Math.min(out, p.getX(v) * side);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const rail = stairs ? out > 2.04 && hi > 0.35 : out > 0.9 && lo > 0.06;
    if (!rail) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const g = geometry.clone();
  g.setIndex(keep);
  return g;
}

/** Copy of a module mirrored left to right (a negative instance scale would turn the lighting inside out). */
function mirrorX(geometry) {
  const g = geometry.clone();
  for (const a of [g.attributes.position, g.attributes.normal]) {
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const idx = Array.from(g.index.array);
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx);
  return g;
}

/** One BatchedMesh for every placement of the given baked models: a single multi-draw call. */
function buildBatch(name, baked, placements, material) {
  const key = (p) => (p.openSide ? `${p.asset}/${p.openSide}` : p.mirror ? `${p.asset}/mirror` : p.asset);
  for (const p of placements) {
    if (!baked.has(p.asset) || baked.has(key(p))) continue;
    baked.set(key(p), p.mirror ? mirrorX(baked.get(p.asset)) : openRail(p.asset, baked.get(p.asset), p.openSide));
  }
  let verts = 0, idx = 0;
  for (const g of baked.values()) { verts += g.attributes.position.count; idx += g.index.count; }
  const items = placements.filter((p) => baked.has(p.asset));
  if (!items.length) return null;
  const batch = new THREE.BatchedMesh(items.length, verts, idx, material);
  batch.name = name;
  const geoId = new Map();
  for (const [asset, g] of baked) geoId.set(asset, batch.addGeometry(g));
  const m = new THREE.Matrix4();
  const instances = items.map((p) => {
    const id = batch.addInstance(geoId.get(key(p)));
    batch.setMatrixAt(id, placementMatrix(p, m));
    return { id, p };
  });
  batch.computeBoundingBox();
  batch.computeBoundingSphere();
  batch.receiveShadow = true;
  batch.castShadow = true;
  return { batch, instances };
}

/** Cables, their hangers and the plank ramps between decks, merged with vertex colours. */
function buildCablesAndPlanks(cables) {
  const parts = [];
  const col = new THREE.Color();
  const add = (geo, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    col.setHex(hex);
    for (let i = 0; i < n; i++) {
      const k = 0.86 + 0.28 * noise2(g.attributes.position.getX(i) * 1.7, g.attributes.position.getZ(i) * 1.7 + g.attributes.position.getY(i));
      c[i * 3] = col.r * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  for (const c of cables) {
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push(cablePoint(c, i / 20));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, c.radius, 5, false), 0x4a4640);
  }
  const dummy = new THREE.Object3D();
  const box = (x, y, z, sx, sy, sz, yaw, pitch, hex) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(-pitch, yaw, 0, 'YXZ');
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    add(new THREE.BoxGeometry(1, 1, 1).applyMatrix4(dummy.matrix), hex);
  };
  const ropes = parts.splice(0);
  for (const d of DECKS) {
    if (d.kind !== 'plank') continue;
    const [a, b] = d.pts;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const run = Math.hypot(dx, dz), len = Math.hypot(run, dy);
    const yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, run);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const steps = Math.max(5, Math.round(len / 0.34));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      box(a[0] + dx * t, a[1] + dy * t - 0.05, a[2] + dz * t, d.half * 2, 0.09, 0.28, yaw, Math.abs(dy / run) > 0.4 ? 0 : pitch, i % 3 ? 0x4b3828 : 0x574230);
    }
    for (const s of [-1, 1]) {
      if (!((d.rails ?? 3) & (s < 0 ? 1 : 2))) {
        const ex = rx * (d.half - 0.1) * s, ez = rz * (d.half - 0.1) * s;
        box((a[0] + b[0]) / 2 + ex, (a[1] + b[1]) / 2 - 0.18, (a[2] + b[2]) / 2 + ez, 0.12, 0.24, len, yaw, pitch, 0x3a2a1d);
        continue;
      }
      const ox = rx * (d.half - 0.06) * s, oz = rz * (d.half - 0.06) * s;
      const mx = (a[0] + b[0]) / 2 + ox, mz = (a[2] + b[2]) / 2 + oz, my = (a[1] + b[1]) / 2;
      box(mx, my - 0.18, mz, 0.12, 0.24, len, yaw, pitch, 0x3a2a1d);
      box(mx, my + 0.95, mz, 0.07, 0.07, len, yaw, pitch, 0x46341f);
      for (const t of [0.04, 0.5, 0.96]) {
        box(a[0] + dx * t + ox, a[1] + dy * t + 0.42, a[2] + dz * t + oz, 0.11, 1.12, 0.11, yaw, 0, 0x3a2a1d);
      }
    }
  }
  for (const n of NICHES) {
    // Tide shelter: plank floor and pent roof on four posts, rails with a gap at the ladder.
    const yaw = n.dir * Math.PI / 2; // local +Z points to the gorge
    for (let i = 0; i < 13; i++) {
      const z = n.z - 4.3 + 0.662 * (i + 0.5), hex = i % 3 ? 0x4b3828 : 0x574230;
      if (!n.pier) box(n.x, NICHE_FLOOR_Y - 0.06, z, 0.63, 0.12, 7.2, yaw, 0, hex);
      box(n.x, 24.72, z, 0.63, 0.1, 7.7, yaw, -0.15, i % 2 ? 0x40301f : 0x4b3828);
    }
    for (const sx of [-3.2, 0, 3.2]) {
      if (!n.pier) box(n.x + sx, NICHE_FLOOR_Y - 0.27, n.z, 0.24, 0.3, 8.5, 0, 0, 0x3a2a1d);
      if (sx) box(n.x + sx, 24.5 - sx * n.dir * 0.15, n.z, 0.22, 0.26, 8.5, 0, 0, 0x3a2a1d);
    }
    for (const sx of [-3.2, 3.2]) for (const sz of [-3.95, 3.95]) box(n.x + sx, 22.45 - sx * n.dir * 0.07, n.z + sz, 0.28, 4.1, 0.28, 0, 0, 0x3a2a1d);
    for (const y of [0.55, 1.05]) {
      for (const s of [-1, 1]) {
        box(n.x + n.dir * 3.3, NICHE_FLOOR_Y + y, n.z + s * 2.45, 0.08, 0.09, 2.9, 0, 0, 0x46341f);
        box(n.x, NICHE_FLOOR_Y + y, n.z + s * 4.0, 6.4, 0.09, 0.08, 0, 0, 0x46341f);
      }
    }
    for (const s of [-1, 1]) box(n.x + n.dir * 3.3, NICHE_FLOOR_Y + 0.55, n.z + s * 1.0, 0.16, 1.15, 0.16, 0, 0, 0x3a2a1d);
    if (!n.pier) for (const sz of [-3.4, 0, 3.4]) box(n.x + n.dir * 0.1, NICHE_FLOOR_Y - 3.6, n.z + sz, 0.32, 0.32, 9.0, yaw, 0.82, 0x3a2a1d);
  }
  const group = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.05 });
  for (const [name, list] of [['f015_cables', ropes], ['f015_planks', parts]]) {
    const mesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(list, false), mat);
    list.forEach((g) => g.dispose());
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** The same gangways and steps as placements of the parts library: laid planks, posts and ropes. */
function plankPlacements() {
  const items = [];
  for (const d of DECKS) {
    if (d.kind !== 'plank') continue;
    const [a, b] = d.pts, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const run = Math.hypot(dx, dz), len = Math.hypot(run, dy), ry = Math.atan2(dx, dz), rx = -Math.atan2(dy, run);
    const at = (t, side, lift = 0) => ({ x: a[0] + dx * t + Math.cos(ry) * side, y: a[1] + dy * t + lift, z: a[2] + dz * t - Math.sin(ry) * side });
    if (Math.abs(dy / run) > 0.4) {
      const n = Math.max(3, Math.ceil(Math.abs(dy) / 0.2));
      for (let i = 0; i < n; i++) items.push({ n: 'plank_step', ...at((i + 0.5) / n, 0), ry, s: [d.half, 1, Math.max(0.8, run / n / 0.34 * 1.25)] });
      for (const s of [-1, 1]) items.push({ n: 'plank_beam', ...at(0, (d.half - 0.1) * s, -0.06), ry, rx, s: [1, 1, len] });
    } else {
      const n = Math.max(1, Math.round(len));
      for (let i = 0; i < n; i++) items.push({ n: 'plank_ramp', ...at(i / n, 0), ry, rx, s: [d.half, 1, len / n] });
    }
    for (const s of [-1, 1]) {
      if (!((d.rails ?? 3) & (s < 0 ? 1 : 2))) continue;
      const k = Math.max(1, Math.round(len / 2.1));
      for (let i = 0; i <= k; i++) {
        const t = 0.03 + 0.94 * i / k;
        items.push({ n: 'plank_post', ...at(t, (d.half - 0.06) * s) });
        if (i < k) for (const lift of [0, -0.42]) items.push({ n: 'rope_span', ...at(t, (d.half - 0.06) * s, lift), ry, rx, s: [1, 1, len * 0.94 / k] });
      }
    }
  }
  return items;
}

/** Plain timber decks and stone blocks, shown when the detailed models cannot be loaded. */
function buildBlockFallback(mats, layout) {
  const root = new THREE.Group();
  root.name = 'f015_gorge_block_fallback';
  const wood = [], stone = [];
  const o = new THREE.Object3D();
  const push = (list, x, y, z, sx, sy, sz, yaw = 0, pitch = 0) => {
    o.position.set(x, y, z);
    o.rotation.set(-pitch, yaw, 0, 'YXZ');
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    list.push(new THREE.BoxGeometry(1, 1, 1).toNonIndexed().applyMatrix4(o.matrix));
  };
  for (const d of DECKS) {
    if (d.kind === 'plank' || d.kind === 'wall') continue;
    for (let i = 0; i < d.pts.length - 1; i++) {
      const a = d.pts[i], b = d.pts[i + 1];
      const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
      push(wood, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.12, (a[2] + b[2]) / 2, d.half * 2, 0.24,
        Math.hypot(run, b[1] - a[1]) + 0.3, Math.atan2(b[0] - a[0], b[2] - a[2]), Math.atan2(b[1] - a[1], run));
      push(wood, a[0], a[1] - 3, a[2], 0.4, 6, 0.4);
    }
  }
  if (layout) {
    push(stone, -61.5, 34.1, 0, 12, 4, 6.4); push(wood, -58, 40, 0, 5, 8, 5);
    push(stone, 60.7, 30.1, 0, 11.6, 4, 7); push(wood, 58, 36, 0, 5, 8, 5);
    push(stone, -11.2, 11, -118, 11.6, 26, 12.6); push(stone, 9.9, 11, -118, 11.4, 26, 12.6);
    push(stone, -0.7, 19, -118, 12, 7, 7);
    push(stone, -30, 10, -118, 29, 24, 6.4); push(stone, 25, 10, -118, 21, 24, 6.4);
  }
  for (const [list, mat] of [[wood, mats.wood], [stone, mats.basalt]]) {
    if (!list.length) continue;
    const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(list, false), mat);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  return root;
}

/* ----------------------------------------------------------------------------
 * SOLID SHAPES
 * -------------------------------------------------------------------------- */

function addSceneColliders(layout, circle, box) {
  // Sea gate: two square towers, curtain walls run into both cliffs, a 9.8 m wide passage in the middle.
  // Below the wall walk everything is solid; above it only the tower sides beside the passage.
  box(-11.2, -118, 5.8, 6.3, 0, -3, 21.2); box(9.9, -118, 5.7, 6.3, 0, -3, 21.2);
  box(-31, -118, 15, 3.9, 0, -3, 21.2); box(22.8, -118, 9.2, 3.9, 0, -3, 21.2);
  for (const x of [-11, 9.6]) for (const side of [-1, 1]) box(x, -118 + side * 2.95, 4.1, 1.55, 0, 21.2, 31);
  // Ferry towers on their stone bases.
  box(-61.55, 0, 6.05, 3.25, 0, 30, 46); box(60.7, 0, 5.8, 3.55, 0, 26, 42);
  if (!layout) return;
  for (const [x, z, r, y0, y1] of layout.fallenRocks ?? []) circle(x, z, r, y0, y1); // fallen blocks at the foot, part of the cliff models
  for (const p of layout.placements) {
    const [x, y, z] = p.position, c = Math.cos(p.rotationY || 0), s = Math.sin(p.rotationY || 0);
    if (p.asset === 'cliff_stilt_house') {
      const lx = p.mirror ? 0.2 : -0.2;
      box(x + lx * c - 0.8 * s, z - lx * s - 0.8 * c, 2.0, 2.15, p.rotationY, y + 3, y + 8.5);
    }
    else if (p.asset === 'cliff_stair_house') box(x, z, 2.2, 2.1, p.rotationY, y - 1, y + 5);
    else if (p.asset === 'dock_crane') circle(x, z, 0.7, y - 0.5, y + 5);
    else if (p.asset === 'harbor_salt_crates') circle(x, z, 0.8 * (p.scale?.[0] ?? 1), y - 0.5, y + 1.8);
    else if (p.asset === 'salt_handcart_cluster') circle(x, z, 1.15, y - 0.5, y + 2.2);
    else if (p.asset === 'harbor_lantern_post') circle(x, z, 0.4, y - 0.5, y + 4.2);
  }
}

/* ----------------------------------------------------------------------------
 * ENTRY POINT
 * -------------------------------------------------------------------------- */

/**
 * @param {object} o
 * @param {THREE.Scene} o.scene
 * @param {THREE.Mesh} o.terrain disc terrain, lowered under the cliffs once they exist
 * @param {object} o.loader GLTF loader with the meshopt decoder
 * @param {(material: THREE.Material) => void} o.decorateTrim coastal weathering for timber / masonry
 * @param {(object: THREE.Object3D) => Promise<void>} o.prepare compiles shaders before a model is shown
 */
export function buildFloor15Scene({
  heightAt, planAt = heightAt,
  scene, terrain, mats, loader, ramps, terrainUniforms, decorateTrim, bloomLayer,
  addCircleCollider, addBoxCollider, addHalo, prepare = async () => {}, onUpdate = () => {}
}) {
  const root = new THREE.Group();
  root.name = 'f015_gorge_scene';
  scene.add(root);

  // The cage exists from the first frame because the ferry logic needs its position.
  const cage = new THREE.Group();
  cage.name = 'f015_ferry_cage';
  cage.userData = { phase: 0.0, zOffset: 0 };
  const boxCage = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 2.6), mats.wood);
  deck.position.y = -0.09;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.16, 2.7), mats.wood);
  roof.position.y = 2.7;
  boxCage.add(deck, roof);
  for (const [px, pz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.14), mats.steel);
    post.position.set(px, 1.35, pz);
    boxCage.add(post);
  }
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), mats.lanternGlow);
  lantern.position.set(0, 2.35, 0);
  lantern.layers.enable(bloomLayer);
  cage.add(boxCage, lantern);
  scene.add(cage);

  const ferry = {
    // Used until the layout arrives; identical to the values in scene_layout.json.
    track: { from: [-55.4, 38.39, 0], to: [55.4, 33.63, 0], sag: 4.5 },
    hang: 4.54, dockX: 46.5
  };
  const _p = new THREE.Vector3();
  const floats = [];
  const status = { layout: false, cliffs: false, trim: false, failed: [] };

  const loadGlb = (path) => new Promise((resolve) => {
    loader.load(path, resolve, undefined, () => { status.failed.push(path); resolve(null); });
  });
  const show = async (obj) => {
    try { await prepare(obj); } catch { /* the object still renders, only later */ }
    root.add(obj);
    onUpdate();
  };

  const ready = (async () => {
    const layout = await loadSceneLayout();
    addSceneColliders(layout, addCircleCollider, addBoxCollider);
    if (!layout) {
      root.add(buildBlockFallback(mats, null));
      onUpdate();
      return status;
    }
    status.layout = true;
    const url = (id) => `./${layout.assets[id].assetPath.replace(DEMO_PREFIX, '')}`;
    const of = (id) => layout.placements.filter((p) => p.asset === id);
    const track = layout.cables.find((c) => c.id === layout.ferry.track[0]);
    ferry.track = { ...track, from: [track.from[0], track.from[1], 0], to: [track.to[0], track.to[1], 0] };
    ferry.hang = layout.ferry.hang;
    ferry.dockX = Math.abs(layout.ferry.dockWest[0]);
    for (const p of of('harbor_lantern_post')) addHalo(p.position[0], p.position[1] + 3.35, p.position[2], 2.2);

    const cliffs = Promise.all(CLIFF_ASSETS.map((id) => loadGlb(url(id)))).then(async (glbs) => {
      if (glbs.some((g) => !g)) { // keep the analytic terrain
        root.add(new THREE.Mesh(buildSaltPillars(heightAt), mats.basalt));
        return;
      }
      const find = (g, name) => {
        let m = null;
        g.scene.traverse((o) => { if (!m && o.isMesh && o.material.name.startsWith(name)) m = o.material; });
        return m;
      };
      const at = new THREE.Vector3(), inv = new THREE.Matrix4();
      glbs[0].scene.updateMatrixWorld(true);
      glbs[0].scene.traverse((o) => { // the same filling as in the height field
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position, n = o.geometry.attributes.normal;
        inv.copy(o.matrixWorld).invert();
        for (let i = 0; i < p.count; i++) {
          at.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
          const y = filledShore(at.x, at.z);
          if (at.y >= y) continue;
          at.y = y;
          at.applyMatrix4(inv);
          p.setXYZ(i, at.x, at.y, at.z);
          n?.setXYZ(i, 0, 1, 0);
        }
      });
      const shoreSrc = find(glbs[0], 'gorge_shore'), rockSrc = find(glbs[0], 'gorge_rock') ?? shoreSrc;
      for (const t of [rockSrc.map, rockSrc.normalMap, shoreSrc.map, shoreSrc.normalMap]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
      }
      const ground = await loadGroundTextures(rockSrc.map, rockSrc.normalMap);
      looseRock.map.value = ground.uRockA;
      looseRock.ready.value = 1;
      const shared = { ground, uniforms: terrainUniforms };
      const rock = createGorgeMaterial({ slabOnTop: true, ...shared });
      const shore = createGorgeMaterial({ slabOnTop: false, ...shared });
      const rockParts = [], shoreParts = [];
      glbs.forEach((g, k) => {
        g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          if (k > 0) rockParts.push(bakeRock(o));
          else if (o.material.name.startsWith('gorge_shore')) shoreParts.push(restackMesh(bakeMesh(o, true)));
        });
      });
      // Dispose temporary GLB source geometries and unused embedded textures once baked into BatchedMeshes
      const keptTex = new Set(Object.values(ground));
      const disposedMats = new Set();
      for (const g of glbs) {
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry?.dispose?.();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (!m || disposedMats.has(m)) continue;
            disposedMats.add(m);
            for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
              if (m[k] && !keptTex.has(m[k])) m[k].dispose?.();
            }
            m.dispose?.();
          }
        });
      }
      // last section: bakeh.py leaves it out of the height field
      const pillars = buildSaltPillars(heightAt); pillars.deleteAttribute('uv'); // the rock is textured by place
      pillars.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(pillars.attributes.position.count * 2), 2));
      rockParts.push(pillars);
      const stacks = buildRefugeStacks(heightAt); // stands until the masonry refuge replaces it
      const group = new THREE.Group();
      group.name = 'f015_gorge_cliffs';
      group.add(
        buildSectionBatch('f015_gorge_rock', rockParts, rock, true),
        buildSectionBatch('f015_gorge_shore', shoreParts, shore, false)
      );
      if (stacks) {
        const m = new THREE.Mesh(stacks, rock);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        coreSwap({ old: [m] });
      }
      await show(group);
      sinkTerrainUnderGorge(terrain, ramps);
      const rim = buildTurfRim(heightAt, planAt, drawnGroundHeight, besideWay(ramps, 0.4), [[-96, -44, -300, 300], [44, 96, -300, 300]], terrain.material);
      if (rim) group.add(rim);
      status.cliffs = true;
      onUpdate();
    });

    const trim = Promise.all(TRIM_ASSETS.map((id) => loadGlb(url(id)))).then(async (glbs) => {
      const baked = new Map();
      let material = null;
      glbs.forEach((g, i) => {
        const b = g && bakeModelGeometry(g);
        if (!b) return;
        baked.set(TRIM_ASSETS[i], markVertices(b.geometry, DECK_MODULES.has(TRIM_ASSETS[i]) ? isDeckRail : () => false, THREE.BufferAttribute));
        material ??= b.material;
      });
      if (baked.size < TRIM_ASSETS.length) root.add(buildBlockFallback(mats, layout));
      if (!material) return;
      material.side = THREE.DoubleSide;
      material.vertexColors = false;
      for (const t of [material.map, material.normalMap, material.roughnessMap]) if (t) t.anisotropy = 8;
      // Split opaque stone/cliff trim (no discard -> full Early-Z) from DECK_MODULES (rail see-through sight.patch).
      const deckMat = material.clone();
      decorateTrim(deckMat);
      sight.patch(deckMat, true);
      decorateTrim(material);
      const solidMat = material;
      const solidBaked = new Map(), deckBaked = new Map();
      for (const [id, g] of baked) (DECK_MODULES.has(id) ? deckBaked : solidBaked).set(id, g);
      const solidPlace = layout.placements.filter((p) => !DECK_MODULES.has(p.asset) && p.asset !== 'cliff_stone_stairs'); // the first stairs are gone
      const deckPlace = layout.placements.filter((p) => DECK_MODULES.has(p.asset));
      const builtSolid = buildBatch('f015_trim_batch', solidBaked, solidPlace, solidMat);
      const builtDecks = buildBatch('f015_trim_decks', deckBaked, deckPlace, deckMat);
      solidBaked.forEach((g) => g.dispose());
      deckBaked.forEach((g) => g.dispose());
      if (builtSolid) await show(builtSolid.batch);
      if (builtDecks) await show(builtDecks.batch);
      status.trim = true;
      // The rock-cut stairs: plain sloping slabs first, the carved flights once the parts library is there.
      const slab = (ax, ay, az, bx, by, bz, half) => {
        const run = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.8, Math.hypot(run, by - ay)), mats.basalt);
        m.position.set((ax + bx) / 2, (ay + by) / 2 - 0.4, (az + bz) / 2);
        m.rotation.set(-Math.atan2(by - ay, run), Math.atan2(bx - ax, bz - az), 0, 'YXZ');
        root.add(m);
        return m;
      };
      const plain = ramps.flatMap((r) => [[0, r.t0], [r.t0, r.t1], [r.t1, 1]].map(([s, e]) => slab(r.ax + (r.bx - r.ax) * s, stairY(r, s), r.az + (r.bz - r.az) * s, r.ax + (r.bx - r.ax) * e, stairY(r, e), r.az + (r.bz - r.az) * e, r.halfW)));
      for (const l of CLIFF_LEDGES) plain.push(slab(l.a[0], l.y, l.a[1], l.b[0], l.y, l.b[1], l.half));
      coreSwap({
        items: ramps.filter((r) => r.cut).map((r) => ({ n: r.id === 'ramp_west' ? 's_rockstair_w' : 's_rockstair_e', x: r.ax, y: 0, z: r.az })),
        old: plain
      });
    });

    const harbour = isOuterDiscEnabled()
      ? Promise.resolve().then(() => {
        const boats = ['boat_row', 'boat_blue'], turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);
        const items = [];
        for (const p of layout.placements) {
          if (!HARBOUR_ASSETS.includes(p.asset)) continue;
          const [x, y, z] = p.position;
          if (p.asset === 'dock_crane') items.push({ n: 'crane_net', x, y, z, ry: p.rotationY - Math.PI / 2 });
          if (p.floats) {
            const f = { batch: null, id: -1, p, m: placementMatrix(p, new THREE.Matrix4()), ground: y };
            const i = floats.length;
            floats.push(f);
            items.push({ n: boats[i % 2], live: (out) => { out.copy(f.m); const s = 1 / (f.p.scale?.[0] ?? 1); out.scale(_s.set(s, s, s)).multiply(turn); return true; } });
          }
        }
        if (items.length) coreSwap({ items });
      })
      : Promise.all(HARBOUR_ASSETS.map((id) => loadGlb(url(id)))).then(async (glbs) => {
        const baked = new Map();
        let material = null;
        glbs.forEach((g, i) => {
          const b = g && bakeModelGeometry(g);
          if (!b) return;
          baked.set(HARBOUR_ASSETS[i], b.geometry);
          material ??= b.material;
        });
        if (!material) return;
        material.side = THREE.DoubleSide;
        const built = buildBatch('f015_harbour_batch', baked, layout.placements, material);
        if (!built) return;
        built.instances.forEach(({ id, p }) => {
          if (p.floats) floats.push({ batch: built.batch, id, p, m: new THREE.Matrix4(), ground: p.position[1] });
        });
        await show(built.batch);
        const boats = ['boat_row', 'boat_blue'], turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);
        const items = [];
        built.instances.forEach(({ p }) => {
          const [x, y, z] = p.position;
          if (p.asset === 'dock_crane') items.push({ n: 'crane_net', x, y, z, ry: p.rotationY - Math.PI / 2 });
        });
        floats.forEach((f, i) => items.push({ n: boats[i % 2], live: (out) => { out.copy(f.m); const s = 1 / (f.p.scale?.[0] ?? 1); out.scale(_s.set(s, s, s)).multiply(turn); return true; } }));
        coreSwap({ items, old: [built.batch], done: () => floats.forEach((f) => { f.batch = null; }) });
      });

    const lines = buildCablesAndPlanks(layout.cables);
    const cables = show(lines);
    coreSwap({ items: plankPlacements(), old: [lines.getObjectByName('f015_planks')] });

    const cageModel = loadGlb(url('cable_cage')).then(async (g) => {
      if (!g) return;
      const b = new THREE.Box3().setFromObject(g.scene);
      const s = layout.ferry.scale;
      g.scene.scale.multiplyScalar(s);
      g.scene.position.set(-(b.min.x + b.max.x) / 2 * s, -b.min.y * s - 0.10, -(b.min.z + b.max.z) / 2 * s);
      g.scene.updateMatrixWorld(true);
      const v = new THREE.Vector3(), seen = new Set();
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        // Posts, rails and roof give way to the view; the floor the hero stands on stays whole.
        markVertices(o.geometry, (x, y, z) => v.set(x, y, z).applyMatrix4(o.matrixWorld).y > 0.35, THREE.BufferAttribute);
        // The source model is fully metallic, so its timber mirrors the pale sky. Dark tarred oak instead.
        const mat = o.material;
        mat.metalness = 0.12; mat.roughness = 0.9; mat.color.setHex(0x9a7050); mat.envMapIntensity = 0.7;
        if (!seen.has(mat)) seen.add(sight.patch(mat, true));
      });
      try { await prepare(g.scene); } catch { /* shown anyway */ }
      cage.add(g.scene);
      boxCage.visible = false;
      onUpdate();
    });

    await Promise.all([cliffs, trim, harbour, cables, cageModel]);
    if (status.failed.length) console.warn('[Floor015] gorge scene fallbacks active for', status.failed);
    return status;
  })();

  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
  const _t = new THREE.Vector3();

  return {
    root, cage, ready, status, ferry,
    /** Cage floor position for t in [0, 1] from the west stage to the east stage. */
    ferryPoint(t, out = _p) {
      const c = ferry.track;
      const x = -ferry.dockX + 2 * ferry.dockX * t;
      cablePoint(c, (x - c.from[0]) / (c.to[0] - c.from[0]), out);
      out.y -= ferry.hang;
      out.z = 0;
      return out;
    },
    /** Moored boats ride the tide and settle on the shore at low water. */
    update(elapsed, waterY) {
      for (let i = 0; i < floats.length; i++) {
        const f = floats[i], p = f.p;
        const y = Math.max(f.ground - 0.05, waterY - 0.12);
        const afloat = Math.min(1, Math.max(0, (waterY - f.ground) / 0.4));
        _e.set(
          Math.sin(elapsed * 0.9 + i * 2.1) * 0.035 * afloat,
          (p.rotationY || 0) + Math.sin(elapsed * 0.23 + i) * 0.05 * afloat,
          Math.sin(elapsed * 1.15 + i * 1.3) * 0.05 * afloat
        );
        _q.setFromEuler(_e);
        _t.set(p.position[0], y + Math.sin(elapsed * 1.3 + i) * 0.05 * afloat, p.position[2]);
        _s.fromArray(p.scale || [1, 1, 1]);
        f.m.compose(_t, _q, _s);
        f.batch?.setMatrixAt(f.id, f.m);
      }
    }
  };
}
