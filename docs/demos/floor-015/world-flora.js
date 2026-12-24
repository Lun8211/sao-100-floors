import * as THREE from 'three';
import { buildTree, loadLeaves } from './disc/flora.js';
import { trackDistance } from './world-gorge.js';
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

export function createFlora(scene, ground) {
  const uniforms = { uLf0: { value: blank() }, uLf1: { value: blank() }, uTime: { value: 0 }, ...ground.uniforms };
  const plants = [];
  let batch = null, grass = null;

  function plantMaterial(depth) {
    const m = depth
      ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.4, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aV; varying vec3 vV; varying vec2 vLf; uniform float uTime;')
        .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = position;
          { vec3 o = batchingMatrix[3].xyz; float ph = o.x * 0.21 + o.z * 0.17;
            transformed.x += ( sin( uTime * 1.1 + ph ) + 0.4 * sin( uTime * 2.7 + ph + position.y ) ) * aV.z * 0.11;
            transformed.z += sin( uTime * 1.4 + ph * 1.3 + position.x ) * aV.z * 0.06; }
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
    m.customProgramCacheKey = () => `f015-flora-${depth ? 'depth' : 'lit'}-3`;
    return m;
  }

  function buildPlants() {
    const geos = {}, ids = {}, col = new THREE.Color();
    let v = 0, n = 0;
    for (const k in SHAPES) { const g = geos[k] = SHAPES[k](); v += g.attributes.position.count; n += g.index.count; }
    batch = new THREE.BatchedMesh(plants.length, v, n, plantMaterial(false));
    batch.name = 'f015_flora_batch';
    for (const k in geos) { ids[k] = batch.addGeometry(geos[k]); geos[k].dispose(); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const t of plants) {
      t.id = batch.addInstance(ids[t.kind]);
      batch.setMatrixAt(t.id, m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(0, t.ry, 0)), s.set(t.s, t.sy, t.s)));
      const k = 0.80 + 0.32 * ((t.x * 12.9 + t.z * 78.2) % 1 + 1) % 1;
      batch.setColorAt(t.id, col.setRGB(k * (t.kind === 'pine_dead' ? 1.15 : 1), k, k * 0.95));
    }
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    batch.castShadow = batch.receiveShadow = true;
    batch.customDepthMaterial = plantMaterial(true);
    scene.add(batch);
  }

  /* ---- grass ring ---- */
  const N = 150, CELL = 0.52, HALF = N * CELL / 2;
  const site = new Float32Array(N * N * 4), look = new Float32Array(N * N * 4), tilt = new Float32Array(N * N * 2);
  const owner = new Int32Array(N * N * 2).fill(1 << 30);
  let siteAttr = null, lookAttr = null, tiltAttr = null, scan = 0;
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
  const TOWNS = [[-198, 0, 34], [216, 10, 34], [-195, 165, 28], [-243, 160, 24], [-137, -221, 9], [-170, -135, 26], [166, -144, 24], [166, 144, 26], [48, -122, 21]];

  /** Chance of a tuft at a place; the ground shader paints turf by the same rules. */
  function grassAt(x, z, y) {
    if (y < 13.5) return 0;
    if (Math.hypot(x, z) > 330 || isOnWalkableRamp(x, z, 1.4)) return 0;
    if (x > -138 && x < -70 && z > -49 && z < 52) return 0;
    if (x > 66 && x < 112 && z > -36 && z < 44) return 0;
    let d = 1;
    for (const [a, b, r] of TOWNS) { const k = Math.hypot(x - a, z - b) - r; if (k < 0) return 0; if (k < 9) d = Math.min(d, k / 9); }
    if (trackDistance(x, z) < 2.9) return 0;
    return d;
  }

  function plantTuft(i, j) {
    const k = ((j % N + N) % N) * N + ((i % N + N) % N), o = k * 4;
    owner[k * 2] = i; owner[k * 2 + 1] = j;
    const h = hash(i, j), a = (h & 255) / 255, b = ((h >>> 8) & 255) / 255, c = ((h >>> 16) & 255) / 255, d = (h >>> 24) / 255;
    const x = (i + a) * CELL, z = (j + b) * CELL, y = getFloor15Height(x, z);
    let p = grassAt(x, z, y), gx = 0, gz = 0;
    if (p > 0) {
      gx = (getFloor15Height(x + 0.7, z) - y) / 0.7; gz = (getFloor15Height(x, z + 0.7) - y) / 0.7;
      if (Math.hypot(gx, gz) > 0.62 || getFloor15WalkableHeight(x, z, y + 0.6) - y > 0.12) p = 0;
    }
    const broad = fbm(x * 0.032, z * 0.032), med = fbm(x * 0.11 + broad * 1.4, z * 0.11 + broad * 1.4);
    p *= 1.0 - 0.85 * smooth(0.58, 0.74, broad * 0.50 + med * 0.38 + 0.11);
    if (c * 0.94 + 0.02 > p) { site[o + 3] = 0; return; }
    const dry = smooth(0.36, 0.60, broad * 0.75 + med * 0.35), heath = smooth(0.52, 0.66, fbm(x * 0.021 + 41, z * 0.021 + 41));
    site[o] = x; site[o + 1] = y; site[o + 2] = z; site[o + 3] = 0.34 + 0.46 * d * d + 0.16 * med;
    look[o] = d * 0.8 < heath ? (b > 0.55 ? 2 : 11) : b < 0.30 + 0.62 * dry ? 1 : 14;
    if (look[o] === 2 || look[o] === 11) site[o + 3] *= 0.8;
    if (h % 83 === 0) look[o] = 8;
    look[o + 1] = a * 43.0 % 6.283; look[o + 2] = 0.66 + 0.40 * b; look[o + 3] = 0.68 + 0.42 * c;
    tilt[k * 2] = gx; tilt[k * 2 + 1] = gz;
  }

  function buildGrass() {
    const cards = clumpGeometry(0, 2, 0, 1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = cards.index;
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, cards.attributes[k]);
    siteAttr = new THREE.InstancedBufferAttribute(site, 4).setUsage(THREE.DynamicDrawUsage);
    lookAttr = new THREE.InstancedBufferAttribute(look, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iSite', siteAttr);
    g.setAttribute('iLook', lookAttr);
    tiltAttr = new THREE.InstancedBufferAttribute(tilt, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iTilt', tiltAttr);
    g.instanceCount = N * N;
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 iSite, iLook; attribute vec2 iTilt; varying vec3 vG; varying vec2 vLf; uniform float uTime;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
        .replace('#include <begin_vertex>', /* glsl */ `
          float gk = iSite.w * ( 1.0 - smoothstep( ${(HALF * 0.66).toFixed(1)}, ${(HALF * 0.97).toFixed(1)}, distance( iSite.xz, cameraPosition.xz ) ) );
          float ca = cos( iLook.y ), sa = sin( iLook.y );
          vec3 lp = vec3( position.x * iLook.w, position.y * gk, position.z * iLook.w ) * step( 0.02, gk );
          lp.xz = mat2( ca, sa, -sa, ca ) * lp.xz;
          float gst = sin( uTime * 1.7 + iSite.x * 0.11 + iSite.z * 0.07 ) * 0.5 + sin( uTime * 3.1 + iSite.x * 0.6 ) * 0.22 + 0.55;
          lp.x += gst * 0.20 * position.y * gk;
          lp.y += dot( iTilt, lp.xz );
          // Seen from above, blades lean away from the eye so that the crossed cards never read as an X.
          vec3 toEye = cameraPosition - iSite.xyz;
          float above = smoothstep( 0.30, 0.95, toEye.y / length( toEye ) );
          lp.xz -= normalize( toEye.xz + 1e-4 ) * position.y * gk * above * 1.5;
          vec3 transformed = iSite.xyz + lp;
          vG = vec3( iLook.x, ( 0.42 + 0.58 * clamp( position.y, 0.0, 1.0 ) ) * iLook.z, 0.0 ); vLf = uv;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vG; varying vec2 vLf;\n${LEAF_GLSL}`)
        .replace('#include <map_fragment>', /* glsl */ `{ vec4 a = leafTex( vLf, floor( vG.x + 0.5 ) );
          float l = dot( a.rgb, vec3( 0.30, 0.59, 0.11 ) ); a.rgb = mix( vec3( l ), a.rgb, 0.60 ) * vec3( 1.10, 1.0, 0.86 ); a.rgb *= vG.x > 0.5 && vG.x < 1.5 ? 0.84 : vG.x > 13.0 ? 1.35 : 0.95;
          diffuseColor = vec4( a.rgb * vG.y, a.a * smoothstep( -0.02, 0.20, 1.0 - vLf.y + ( fract( vLf.x * 7.3 ) - 0.5 ) * 0.10 ) ); }`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'f015-grass-2';
    grass = new THREE.Mesh(g, m);
    grass.name = 'f015_grass';
    grass.frustumCulled = false;
    grass.receiveShadow = true;
    scene.add(grass);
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
    update(viewer, time, all = false) {
      uniforms.uTime.value = time;
      if (!grass) return;
      const high = viewer.y > 105;
      if (grass.visible === high) grass.visible = !high;
      if (high) return;
      const ci = Math.floor(viewer.x / CELL) - N / 2, cj = Math.floor(viewer.z / CELL) - N / 2;
      const checks = all ? N * N : 4624;
      let budget = all ? N * N : 420, changed = false;
      for (let n = 0; n < checks && budget > 0; n++) {
        const k = scan;
        scan = (scan + 1) % (N * N);
        const a = k % N, b = (k / N) | 0;
        const i = ci + (((a - ci) % N) + N) % N, j = cj + (((b - cj) % N) + N) % N;
        if (owner[k * 2] === i && owner[k * 2 + 1] === j) continue;
        plantTuft(i, j);
        budget--;
        changed = true;
      }
      if (changed) siteAttr.needsUpdate = lookAttr.needsUpdate = tiltAttr.needsUpdate = true;
    }
  };
}
