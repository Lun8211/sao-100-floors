import { treadUniforms, TREAD_GLSL } from './disc/tread.js';
import { bladeClump, BLADE_GLSL, TURF_MARK } from './disc/blades.js';
import * as THREE from 'three';
import { markThin } from '../../shared/camera/see-through.js';
import { sight } from './sight.js';
import { buildTree, loadLeaves } from './disc/flora.js';
import { trackDistance } from './world-gorge.js';
import { onWard } from './town-wards.js';
import { townSd, onFarm } from './town-plan.js';
import { getFloor15Height, getFloor15WalkableHeight, isOnWalkableRamp } from './world-assets.js';

/**
 * Trees, heath and grass of the core disc. They use the outer disc's leaf atlas and tree builder, so the vegetation does
 * not change at the seam. Trees and shrubs are one BatchedMesh; grass is a ring of tufts that follows the viewer.
 */

// Atlas cells: 0 turf tuft, 1 dry tuft, 2 heather, 3 reeds, 4 spruce, 5 pine, 7 fern, 8 wild flowers, 11 red heath, 14 short turf, 15 gorse
const LEAF_GLSL = /* glsl */ `
  uniform sampler2D uLf0, uLf1;
  vec4 leafTex( vec2 uv, float cell ) {
    float c = mod( cell, 8.0 );
    vec2 q = ( vec2( mod( c, 4.0 ), floor( c / 4.0 ) ) + clamp( uv, 0.004, 0.996 ) ) / vec2( 4.0, 2.0 );
    vec4 a = cell < 7.5 ? texture( uLf0, q ) : texture( uLf1, q );
    vec2 d = fwidth( uv ) * 512.0;
    a.a *= 1.0 + 0.28 * max( 0.0, log2( max( d.x, d.y ) ) );
    return a;
  }`;

function blank() {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  t.needsUpdate = true;
  return t;
}

/** Pine bent by the west wind: `lean` metres at the crown, `flat` squeezes the crown on the windward side. */
function windswept(lean, flat, sy) {
  const g = buildTree(1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = Math.max(0, y / 12);
    let x = p.getX(i);
    if (t > 0.42 && x < 0) x *= 1 - flat * Math.min(1, (t - 0.42) * 3);
    p.setXYZ(i, x + lean * t ** 1.7, y * sy, p.getZ(i) * (1 - 0.12 * flat));
  }
  return g;
}

/** Bare, broken pine: only the wood of the builder's tree, crown snapped off. */
function deadPine() {
  const g = buildTree(1, 0), v = g.attributes.aV, idx = [];
  for (let i = 0; i < g.index.count; i += 3) if (v.getX(g.index.getX(i)) < -0.5) idx.push(g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2));
  g.setIndex(idx);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 9.2) p.setY(i, 9.2 + (p.getY(i) - 9.2) * 0.2);
  return g;
}

/** Crossed cards of one atlas cell. */
function clumpGeometry(cell, cards, spread, w, h) {
  const pos = [], nor = [], uv = [], av = [], idx = [];
  for (let k = 0; k < cards; k++) {
    const a = k / cards * Math.PI + k * 0.4, c = Math.cos(a), s = Math.sin(a);
    const ox = Math.cos(k * 2.4) * spread * (k ? 1 : 0), oz = Math.sin(k * 2.4) * spread * (k ? 1 : 0), sc = 1 - 0.13 * (k % 3);
    const b = pos.length / 3;
    for (const [i, j] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      pos.push(ox + c * i * w * sc, j * h * sc - 0.04, oz + s * i * w * sc);
      nor.push(-s * 0.25 + c * i * 0.5, 0.86, c * 0.25 + s * i * 0.5);
      uv.push(i + 0.5, 1 - j);
      av.push(cell, 0.5 + 0.5 * j, j * 0.5);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 3));
  g.setIndex(idx);
  return g;
}

const SHAPES = {
  pine_a: () => windswept(0.7, 0.25, 1), pine_b: () => windswept(2.3, 0.6, 0.86), pine_c: () => windswept(1.3, 0.4, 1.12), pine_dead: deadPine,
  heather: () => clumpGeometry(2, 4, 0.42, 1.5, 0.95), fern: () => clumpGeometry(7, 4, 0.36, 1.6, 0.95),
  gorse: () => clumpGeometry(15, 4, 0.36, 1.5, 1.25), redheath: () => clumpGeometry(11, 4, 0.4, 1.5, 0.95), flowers: () => clumpGeometry(8, 3, 0.4, 1.2, 0.85), reed: () => clumpGeometry(3, 3, 0.3, 1.1, 1.9)
};

/** Low heather and fern stay whole: they never hide the hero, and a bald spot would follow him around. */
const TALL = new Set(['pine_a', 'pine_b', 'pine_c', 'pine_dead', 'gorse', 'reed']);

export function createFlora(scene, ground) {
  const uniforms = { uLf0: { value: blank() }, uLf1: { value: blank() }, ...ground.uniforms, ...treadUniforms };
  const plants = [];
  let batch = null, grass = null;

  function plantMaterial(depth) {
    const m = depth
      ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.4, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aV; varying vec3 vV; varying vec2 vLf;')
        .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = position;
          vV = aV; vLf = uv;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uGroundA; varying vec3 vV; varying vec2 vLf;\n${LEAF_GLSL}`)
        .replace('#include <map_fragment>', /* glsl */ `{
          vec4 a = vV.x < -0.5 ? vec4( texture( uGroundA, vec3( vLf, 6.0 ) ).rgb * vec3( 0.80, 0.76, 0.72 ), 1.0 ) : leafTex( vLf, floor( vV.x + 0.5 ) );
          if ( vV.x > -0.5 ) { float l = dot( a.rgb, vec3( 0.30, 0.59, 0.11 ) ); a.rgb = mix( vec3( l ), a.rgb, 0.70 ) * vec3( 0.80, 0.82, 0.74 ); }
          diffuseColor = vec4( a.rgb * vV.y, a.a );
        }`);
      if (!depth) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          if ( vV.x > -0.5 ) totalEmissiveRadiance += diffuseColor.rgb * directionalLights[ 0 ].color * ( 0.016 + 0.075 * pow( max( 0.0, dot( normalize( -vViewPosition ), -directionalLights[ 0 ].direction ) ), 3.0 ) );
        #endif`);
      if (!depth) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => `f015-flora-${depth ? 'depth' : 'lit'}-4`;
    return m;
  }

  function buildPlants() {
    const geos = {}, col = new THREE.Color();
    const litMat = sight.patch(plantMaterial(false), true);
    const tallPlants = [], lowPlants = [];
    for (const t of plants) (TALL.has(t.kind) ? tallPlants : lowPlants).push(t);
    let vTall = 0, nTall = 0, vLow = 0, nLow = 0;
    for (const k in SHAPES) {
      const g = geos[k] = SHAPES[k]();
      const tall = TALL.has(k);
      markThin(g, tall, THREE.BufferAttribute);
      if (tall) { vTall += g.attributes.position.count; nTall += g.index.count; }
      else { vLow += g.attributes.position.count; nLow += g.index.count; }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const fillBatch = (list, vCount, nCount, name, cast) => {
      if (!list.length) return null;
      const b = new THREE.BatchedMesh(list.length, vCount, nCount, litMat);
      b.name = name;
      const ids = {};
      for (const k in geos) if (TALL.has(k) === cast) ids[k] = b.addGeometry(geos[k]);
      for (const t of list) {
        t.id = b.addInstance(ids[t.kind]);
        b.setMatrixAt(t.id, m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(0, t.ry, 0)), s.set(t.s, t.sy, t.s)));
        const k = 0.80 + 0.32 * ((t.x * 12.9 + t.z * 78.2) % 1 + 1) % 1;
        b.setColorAt(t.id, col.setRGB(k * (t.kind === 'pine_dead' ? 1.15 : 1), k, k * 0.95));
      }
      b.computeBoundingBox();
      b.computeBoundingSphere();
      b.castShadow = cast;
      b.receiveShadow = true;
      if (cast) b.customDepthMaterial = plantMaterial(true);
      scene.add(b);
      return b;
    };
    batch = fillBatch(tallPlants, vTall, nTall, 'f015_flora_batch', true);
    fillBatch(lowPlants, vLow, nLow, 'f015_flora_low_batch', false);
    for (const k in geos) geos[k].dispose();
  }

  /* ---- grass ring ---- */
  const N = 150, CELL = 0.52, HALF = N * CELL / 2, TOTAL = N * N;
  const OUTER_HIDE_R2 = (330 + HALF) * (330 + HALF);
  const site = new Float32Array(TOTAL * 4), look = new Float32Array(TOTAL * 4), tilt = new Float32Array(TOTAL * 2);
  const gpuSite = new Float32Array(TOTAL * 4), gpuLook = new Float32Array(TOTAL * 4), gpuTilt = new Float32Array(TOTAL * 2);
  const owner = new Int32Array(TOTAL * 2).fill(1 << 30);
  const dirtyI = new Int32Array(TOTAL), dirtyJ = new Int32Array(TOTAL);
  // 腳邊 21 公尺內另畫一根根的草葉
  const TURF_R = 21, TURF_MAX = 6000, turfSite = new Float32Array(TURF_MAX * 4), turfLook = new Float32Array(TURF_MAX * 4), turfTilt = new Float32Array(TURF_MAX * 2);
  let turf = null, siteAttr = null, lookAttr = null, tiltAttr = null;
  let lastCi = 1 << 30, lastCj = 1 << 30, lastTickTime = -1e9;
  let dirtyFull = true, fullScan = 0, dirtyHead = 0, dirtyTail = 0, dirtyLen = 0;
  let compactDirty = true, lastPackX = 1e9, lastPackZ = 1e9, lastPackFx = 0, lastPackFz = 0;
  const _frustum = new THREE.Frustum(), _vp = new THREE.Matrix4();
  const hash = (i, j) => { let h = (Math.imul(i + 65536, 374761393) + Math.imul(j + 65536, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
  // Same value noise as the terrain shader, so dry tufts stand on dry ground and heather on heath.
  const frac = (v) => v - Math.floor(v), smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const cellHash = (i, j) => { let a = frac(i * 123.34), b = frac(j * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); a += d; b += d; return frac(a * b); };
  const noise = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (cellHash(i, j) * (1 - u) + cellHash(i + 1, j) * u) * (1 - v) + (cellHash(i, j + 1) * (1 - u) + cellHash(i + 1, j + 1) * u) * v;
  };
  const fbm = (x, z) => {
    let v = 0, a = 0.5;
    for (let i = 0; i < 3; i++) {
      v += a * noise(x, z);
      const rx = (0.80 * x + 0.60 * z) * 2.03 + 17.1, rz = (-0.60 * x + 0.80 * z) * 2.03 + 31.7; // column-major mat2
      x = rx; z = rz; a *= 0.5;
    }
    return v;
  };
  const TOWNS = [
    [216, 10, 34, 34 * 34, 43 * 43],
    [-195, 165, 28, 28 * 28, 37 * 37],
    [-243, 160, 24, 24 * 24, 33 * 33],
    [-137, -221, 9, 9 * 9, 18 * 18],
    [-170, -135, 26, 26 * 26, 35 * 35],
    [166, -144, 24, 24 * 24, 33 * 33],
    [166, 144, 26, 26 * 26, 35 * 35],
    [48, -122, 21, 21 * 21, 30 * 30]
  ];

  /** Cheap 2D exclusion before touching heightfield/fbm (exact same bounds as grassAt). */
  function grassMask2D(x, z) {
    if (x * x + z * z > 108900) return 0;
    if (x > -138 && x < -70 && z > -49 && z < 52) return 0;
    if (x > 66 && x < 112 && z > -36 && z < 44) return 0;
    let d = 1;
    if (onWard(x, z)) return 0;
    if (z > 48 && z < 100 && x < -60 && x > -140 && onFarm(x, z)) return 0;
    if (x < -124 && x > -290 && z > -106 && z < 103) { const s = townSd(x, z); if (s < 3) return 0; if (s < 12) d = (s - 3) / 9; }
    for (let t = 0; t < TOWNS.length; t++) {
      const tw = TOWNS[t];
      const dx = x - tw[0], dz = z - tw[1], d2 = dx * dx + dz * dz;
      if (d2 < tw[4]) {
        if (d2 < tw[3]) return 0;
        const k = Math.sqrt(d2) - tw[2];
        if (k < 9) { const f = k / 9; if (f < d) d = f; }
      }
    }
    return d;
  }

  function plantTuft(i, j) {
    const k = ((j % N + N) % N) * N + ((i % N + N) % N), o = k * 4;
    owner[k * 2] = i; owner[k * 2 + 1] = j;
    const prevW = site[o + 3];
    const h = hash(i, j), a = (h & 255) / 255, b = ((h >>> 8) & 255) / 255, c = ((h >>> 16) & 255) / 255, d = (h >>> 24) / 255;
    const x = (i + a) * CELL, z = (j + b) * CELL;
    const thresh = c * 0.94 + 0.02;
    let p = grassMask2D(x, z);
    if (p <= 0 || thresh > p) {
      if (prevW !== 0) { site[o + 3] = 0; return k; }
      return -1;
    }
    const y = getFloor15Height(x, z);
    if (y < 13.5 || isOnWalkableRamp(x, z, 1.4) || trackDistance(x, z) < 2.9) {
      if (prevW !== 0) { site[o + 3] = 0; return k; }
      return -1;
    }
    const gx = (getFloor15Height(x + 0.7, z) - y) / 0.7, gz = (getFloor15Height(x, z + 0.7) - y) / 0.7;
    if (gx * gx + gz * gz > 0.3844 || getFloor15WalkableHeight(x, z, y + 0.6) - y > 0.12) {
      if (prevW !== 0) { site[o + 3] = 0; return k; }
      return -1;
    }
    const broad = fbm(x * 0.032, z * 0.032), med = fbm(x * 0.11 + broad * 1.4, z * 0.11 + broad * 1.4);
    p *= 1.0 - 0.85 * smooth(0.58, 0.74, broad * 0.50 + med * 0.38 + 0.11);
    if (thresh > p) {
      if (prevW !== 0) { site[o + 3] = 0; return k; }
      return -1;
    }
    const dry = smooth(0.36, 0.60, broad * 0.75 + med * 0.35), heath = smooth(0.52, 0.66, fbm(x * 0.021 + 41, z * 0.021 + 41));
    site[o] = x; site[o + 1] = y; site[o + 2] = z; site[o + 3] = 0.34 + 0.46 * d * d + 0.16 * med;
    look[o] = d * 0.8 < heath ? (b > 0.55 ? 2 : 11) : b < 0.30 + 0.62 * dry ? 1 : 14;
    if (look[o] === 2 || look[o] === 11) site[o + 3] *= 0.8;
    if (h % 83 === 0) look[o] = 8;
    look[o + 1] = a * 43.0 % 6.283; look[o + 2] = 0.66 + 0.40 * b; look[o + 3] = 0.68 + 0.42 * c;
    tilt[k * 2] = gx; tilt[k * 2 + 1] = gz;
    return k;
  }

  function enqueueStrip(i0, i1, j0, j1) {
    const add = (i1 - i0) * (j1 - j0);
    if (add <= 0) return;
    if (dirtyLen + add >= TOTAL) {
      dirtyFull = true; fullScan = 0; dirtyHead = dirtyTail = dirtyLen = 0;
      return;
    }
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        dirtyI[dirtyTail] = i; dirtyJ[dirtyTail] = j;
        dirtyTail = (dirtyTail + 1) % TOTAL;
        dirtyLen++;
      }
    }
  }

  function buildGrass() {
    const cards = clumpGeometry(0, 2, 0, 1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = cards.index;
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, cards.attributes[k]);
    siteAttr = new THREE.InstancedBufferAttribute(gpuSite, 4).setUsage(THREE.DynamicDrawUsage);
    lookAttr = new THREE.InstancedBufferAttribute(gpuLook, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iSite', siteAttr);
    g.setAttribute('iLook', lookAttr);
    tiltAttr = new THREE.InstancedBufferAttribute(gpuTilt, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iTilt', tiltAttr);
    g.instanceCount = 0;
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 iSite, iLook; attribute vec2 iTilt; varying vec3 vG; varying vec2 vLf;${TREAD_GLSL}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
        .replace('#include <begin_vertex>', /* glsl */ `
          float gk = iSite.w * ( 1.0 - smoothstep( ${(HALF * 0.66).toFixed(1)}, ${(HALF * 0.97).toFixed(1)}, distance( iSite.xz, cameraPosition.xz ) ) );
          // Real blades take over near the eye; heather, fern and flowers stay as cards.
          if ( iLook.x == 1.0 || iLook.x == 14.0 ) gk *= smoothstep( 13.0, 19.0, distance( iSite.xz, cameraPosition.xz ) );
          float ca = cos( iLook.y ), sa = sin( iLook.y );
          vec3 lp = vec3( position.x * iLook.w, position.y * gk, position.z * iLook.w ) * step( 0.02, gk );
          lp.xz = mat2( ca, sa, -sa, ca ) * lp.xz;
          vec3 td = distance( iSite.xz, cameraPosition.xz ) < 34.0 ? treadAt( iSite.xyz ) : vec3( 0.0 );
          lp.xz += td.xy * position.y * gk * 0.95; lp.y *= 1.0 - 0.72 * max( 0.0, td.z );
          lp.y += dot( iTilt, lp.xz );
          // Seen from above, blades lean away from the eye so that the crossed cards never read as an X.
          vec3 toEye = cameraPosition - iSite.xyz;
          float above = smoothstep( 0.30, 0.95, toEye.y / length( toEye ) );
          lp.xz -= normalize( toEye.xz + 1e-4 ) * position.y * gk * above * 1.5;
          vec3 transformed = iSite.xyz + lp;
          vG = vec3( iLook.x, ( 0.42 + 0.58 * clamp( position.y, 0.0, 1.0 ) ) * iLook.z, fract( iLook.z * 17.3 ) ); vLf = uv;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vG; varying vec2 vLf;\n${LEAF_GLSL}`)
        .replace('#include <map_fragment>', /* glsl */ `{ vec4 a = leafTex( vLf, floor( vG.x + 0.5 ) );
          float l = dot( a.rgb, vec3( 0.30, 0.59, 0.11 ) ); a.rgb = mix( vec3( l ), a.rgb, 0.66 ) * mix( vec3( 0.66, 0.92, 0.62 ), vec3( 1.12, 0.96, 0.78 ), vG.z ) * ( 0.70 + 0.40 * vG.y ); a.rgb *= vG.x > 0.5 && vG.x < 1.5 ? 0.84 : vG.x > 13.0 ? 1.35 : 0.95;
          diffuseColor = vec4( a.rgb * vG.y, a.a * smoothstep( -0.02, 0.20, 1.0 - vLf.y + ( fract( vLf.x * 7.3 ) - 0.5 ) * 0.10 ) ); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Thin blades: some skylight and sunlight comes through, tips first, so shade stays green instead of grey.
          totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.95, 1.10, 0.50 ) * vG.y * 0.16;
          #if NUM_DIR_LIGHTS > 0
            totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 1.05, 0.45 ) * directionalLights[ 0 ].color * 0.20 * vG.y * pow( max( 0.0, dot( normalize( -vViewPosition ), -directionalLights[ 0 ].direction ) ), 3.0 );
          #endif`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'f015-grass-6';
    grass = new THREE.Mesh(g, m);
    grass.name = 'f015_grass';
    grass.frustumCulled = false;
    grass.receiveShadow = true;
    scene.add(grass);
    buildTurf();
  }

  /** 腳邊真正的草葉，與外圈的草皮同一份形狀 */
  function buildTurf() {
    const clump = bladeClump(20, 0.44), g = new THREE.InstancedBufferGeometry();
    g.index = clump.index;
    for (const k in clump.attributes) g.setAttribute(k, clump.attributes[k]);
    for (const [k, a, n] of [['iSite', turfSite, 4], ['iLook', turfLook, 4], ['iTilt', turfTilt, 2]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 iSite, iLook; attribute vec2 iTilt; attribute vec3 aV; varying vec4 vB;${TREAD_GLSL}${BLADE_GLSL}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( vec3( -iTilt.x, 1.0, -iTilt.y ) );')
        .replace('#include <begin_vertex>', /* glsl */ `
          float gk = 1.0 - smoothstep( 15.0, 20.5, distance( iSite.xz, cameraPosition.xz ) ), tall = iSite.w * 0.78;
          mat2 turn = mat2( cos( iLook.y ), sin( iLook.y ), -sin( iLook.y ), cos( iLook.y ) );
          vec3 lp = vec3( position.x, position.y * tall, position.z ) * gk; lp.xz += bladeSide( aV, distance( iSite.xyz, cameraPosition ) ) * min( 1.0, gk * 3.0 ); lp.xz = turn * lp.xz;
          vec2 root = turn * uv; vec3 td = treadAt( iSite.xyz + vec3( root.x, 0.0, root.y ) );
          lp.xz += td.xy * position.y * tall * 0.95; lp.y *= 1.0 - 0.72 * max( 0.0, td.z ); lp.y += dot( iTilt, lp.xz ) - 0.02;
          vec3 transformed = iSite.xyz + lp;
          vB = vec4( bladeHue( aV.x ), aV.y, iLook.z * ( 1.0 - 0.14 * max( 0.0, td.z ) ), step( iLook.x, 7.0 ) );`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vB;')
        .replace('#include <opaque_fragment>', TURF_MARK('1.0'))
        .replace('#include <map_fragment>', /* glsl */ `{ vec3 body = mix( vec3( 0.105, 0.135, 0.040 ), vec3( 0.165, 0.150, 0.056 ), vB.w * 0.7 ) * mix( vec3( 0.84, 0.95, 0.86 ), vec3( 1.16, 1.06, 0.86 ), vB.x );
          diffuseColor.rgb = body * vB.z * mix( 0.66, 1.25, vB.y ); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.95, 1.10, 0.50 ) * vB.y * 0.16;`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'f015-turf-4';
    turf = new THREE.Mesh(g, m); turf.name = 'f015_turf'; turf.frustumCulled = false; turf.receiveShadow = true;
    grass.add(turf); // 跟著整片草一起顯示或隱藏
  }

  function compactGrass(camera, force = false) {
    if (!grass) return;
    let useFrustum = false;
    if (camera) {
      const e = camera.matrixWorld.elements;
      const cx = e[12], cz = e[14], fx = e[8], fz = e[10];
      const camDelta = (cx - lastPackX) * (cx - lastPackX) + (cz - lastPackZ) * (cz - lastPackZ);
      const dotF = fx * lastPackFx + fz * lastPackFz;
      if (!force && !compactDirty && camDelta < 0.25 && dotF > 0.9994) return;
      lastPackX = cx; lastPackZ = cz; lastPackFx = fx; lastPackFz = fz;
      _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_vp);
      useFrustum = true;
    } else if (!force && !compactDirty) {
      return;
    }
    compactDirty = false;
    const planes = _frustum.planes;
    let out = 0, near = 0;
    for (let k = 0; k < TOTAL; k++) {
      const o = k * 4;
      const w = site[o + 3];
      if (w <= 0) continue;
      const x = site[o], y = site[o + 1], z = site[o + 2];
      if (useFrustum) {
        let vis = true;
        for (let p = 0; p < 6; p++) {
          const pl = planes[p], n = pl.normal;
          if (n.x * x + n.y * y + n.z * z + pl.constant < -2.6) { vis = false; break; }
        }
        if (!vis) continue;
      }
      const d4 = out * 4, d2 = out * 2, s2 = k * 2;
      gpuSite[d4] = x; gpuSite[d4 + 1] = y; gpuSite[d4 + 2] = z; gpuSite[d4 + 3] = w;
      gpuLook[d4] = look[o]; gpuLook[d4 + 1] = look[o + 1]; gpuLook[d4 + 2] = look[o + 2]; gpuLook[d4 + 3] = look[o + 3];
      gpuTilt[d2] = tilt[s2]; gpuTilt[d2 + 1] = tilt[s2 + 1];
      if (useFrustum && near < TURF_MAX && (look[o] === 1 || look[o] === 14) && (x - lastPackX) ** 2 + (z - lastPackZ) ** 2 < TURF_R * TURF_R) {
        const n4 = near * 4; turfSite.set(gpuSite.subarray(d4, d4 + 4), n4); turfLook.set(gpuLook.subarray(d4, d4 + 4), n4);
        turfTilt[near * 2] = tilt[s2]; turfTilt[near * 2 + 1] = tilt[s2 + 1]; near++;
      }
      out++;
    }
    turf.geometry.instanceCount = near; turf.visible = near > 0;
    if (near) for (const k of ['iSite', 'iLook', 'iTilt']) { const a = turf.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, near * a.itemSize); a.needsUpdate = true; }
    grass.geometry.instanceCount = out;
    if (out > 0) {
      siteAttr.clearUpdateRanges(); lookAttr.clearUpdateRanges(); tiltAttr.clearUpdateRanges();
      siteAttr.addUpdateRange(0, out * 4);
      lookAttr.addUpdateRange(0, out * 4);
      tiltAttr.addUpdateRange(0, out * 2);
      siteAttr.needsUpdate = lookAttr.needsUpdate = tiltAttr.needsUpdate = true;
    }
  }

  return {
    get batch() { return batch; },
    get grass() { return grass; },
    /** Species is chosen from the position, so a tree keeps its shape between visits. */
    tree(x, y, z, ry, s, sy = s) {
      const k = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5) % 1;
      plants.push({ kind: k < 0.06 ? 'pine_dead' : k < 0.44 ? 'pine_a' : k < 0.72 ? 'pine_b' : 'pine_c', x, y, z, ry, s, sy, id: -1 });
    },
    plant(kind, x, y, z, ry, s) { plants.push({ kind, x, y, z, ry, s, sy: s, id: -1 }); },
    build(renderer) {
      if (plants.length) buildPlants();
      buildGrass();
      return loadLeaves(new URL('./textures/disc/', import.meta.url).href, renderer).then(([a, b]) => {
        uniforms.uLf0.value = a;
        uniforms.uLf1.value = b;
      }).catch((e) => console.warn('[Floor015] leaf atlas unavailable:', e?.message || e));
    },
    /** Replants the cells that wrapped around the viewer, a slice per frame (`all` finishes at once). */
    update(viewer, time, all = false, camera = null) {
      if (!grass) return;
      const hide = viewer.y > 105 || (viewer.x * viewer.x + viewer.z * viewer.z) > OUTER_HIDE_R2;
      if (grass.visible === hide) grass.visible = !hide;
      if (hide) return;
      const ci = Math.floor(viewer.x / CELL) - N / 2, cj = Math.floor(viewer.z / CELL) - N / 2;
      if (all) {
        for (let b = 0; b < N; b++) {
          const j = cj + b;
          const row = ((j % N + N) % N) * N;
          for (let a = 0; a < N; a++) {
            const i = ci + a;
            const k = row + ((i % N + N) % N);
            if (owner[k * 2] === i && owner[k * 2 + 1] === j) continue;
            plantTuft(i, j);
          }
        }
        lastCi = ci; lastCj = cj; lastTickTime = time;
        dirtyFull = false; fullScan = 0; dirtyHead = dirtyTail = dirtyLen = 0;
        compactDirty = true;
        compactGrass(camera, true);
        return;
      }

      if (ci !== lastCi || cj !== lastCj) {
        const di = ci - lastCi, dj = cj - lastCj;
        if (dirtyFull || Math.abs(di) >= 12 || Math.abs(dj) >= 12) {
          dirtyFull = true; fullScan = 0; dirtyHead = dirtyTail = dirtyLen = 0;
        } else {
          let ix0 = ci, ix1 = ci + N;
          if (di > 0) { enqueueStrip(lastCi + N, ci + N, cj, cj + N); ix1 = lastCi + N; }
          else if (di < 0) { enqueueStrip(ci, lastCi, cj, cj + N); ix0 = lastCi; }
          if (dj > 0) enqueueStrip(ix0, ix1, lastCj + N, cj + N);
          else if (dj < 0) enqueueStrip(ix0, ix1, cj, lastCj);
        }
        lastCi = ci; lastCj = cj;
      }

      if (!dirtyFull && dirtyLen === 0) {
        compactGrass(camera, false);
        return;
      }
      if (time >= lastTickTime && (time - lastTickTime) < 0.04) {
        compactGrass(camera, false);
        return;
      }
      lastTickTime = time;

      let budget = 240, anyChanged = false;
      if (dirtyFull) {
        const limit = Math.min(TOTAL, fullScan + 2250);
        for (; fullScan < limit && budget > 0; fullScan++) {
          const k = fullScan, a = k % N, b = (k / N) | 0;
          const i = ci + (((a - ci) % N) + N) % N, j = cj + (((b - cj) % N) + N) % N;
          if (owner[k * 2] === i && owner[k * 2 + 1] === j) continue;
          const ck = plantTuft(i, j);
          if (ck >= 0) { anyChanged = true; budget--; }
        }
        if (fullScan >= TOTAL) dirtyFull = false;
      } else {
        let pops = 0;
        while (dirtyLen > 0 && budget > 0 && pops < 1500) {
          const i = dirtyI[dirtyHead], j = dirtyJ[dirtyHead];
          dirtyHead = (dirtyHead + 1) % TOTAL;
          dirtyLen--; pops++;
          if (i < ci || i >= ci + N || j < cj || j >= cj + N) continue;
          const k = ((j % N + N) % N) * N + ((i % N + N) % N);
          if (owner[k * 2] === i && owner[k * 2 + 1] === j) continue;
          const ck = plantTuft(i, j);
          if (ck >= 0) { anyChanged = true; budget--; }
        }
      }
      if (anyChanged) compactDirty = true;
      compactGrass(camera, false);
    }
  };
}
