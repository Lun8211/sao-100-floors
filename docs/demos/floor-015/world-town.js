import * as THREE from 'three';
import { coreSwap } from './disc/core-swap.js';
import { markThin } from '../../shared/camera/see-through.js';
import { sight, THIN_TOWN } from './sight.js';
import { injectWorldWeathering, getFloor15ModelLoader, getFloor15WalkableHeight } from './world-assets.js';

/**
 * The town kit: every house, stall, tent, notice board, brazier, lighthouse and windmill of the core disc, drawn from
 * one GLB (models/scene/brinehold_town_kit.glb) with one material in one BatchedMesh, i.e. a single multi-draw call
 * plus one for the shadow map. Placement and collision live together, so a wall is solid exactly where it is drawn.
 */

const KIT_URL = new URL('./models/scene/brinehold_town_kit.glb', import.meta.url).href;

/** Solid parts in model space: [cx, cz, hx, hz] boxes or [cx, cz, r] circles. `far` = draw distance in metres. */
export const TOWN_KIT = {
  hall: { h: 12.27, far: 460, top: 12, solids: [[0, 0, 4.88, 3.46], [-3.2, 3.72, 1.2, 0.36], [2.1, 3.72, 0.34], [-1.35, 4.28, 0.24], [1.35, 4.28, 0.24], [0, 3.7, 0.95, 0.28]] },
  longhouse: { h: 9.87, far: 460, top: 10, solids: [[0, 0, 4.92, 3.36], [1.35, 3.3, 1.3, 0.36], [-3.75, 3.42, 0.98, 0.36], [2.8, 3.68, 0.34], [4.2, 3.45, 0.36], [0, 3.7, 0.36, 0.30]] },
  townhouse: { h: 12.52, far: 460, top: 12, solids: [[0, 0, 3.12, 2.67], [0.05, 2.92, 0.32], [2.55, 2.92, 0.38, 0.3], [-1.25, 2.9, 0.85, 0.28]] },
  cottage: { h: 9.97, far: 460, top: 10, solids: [[0, 0, 2.72, 3.32], [3.1, -0.15, 0.55, 2.3], [-1.35, 3.58, 1.1, 0.36], [1.0, 3.5, 0.45, 0.3]] },
  stall: { h: 3.41, far: 180, top: 3.4, solids: [[0, 0, 2.48, 1.54]] },
  tent: { h: 5.12, far: 260, top: 5, solids: [[0, 0, 3.54]] },
  lighthouse: { h: 22.85, far: 900, top: 24, solids: [[0, 0, 4.05], [0, 3.75, 1.0, 0.62]] },
  windmill: { h: 13.73, far: 700, top: 14, solids: [[0, 0, 4.15], [0, 3.75, 1.05, 0.5], [-1.8, 4.05, 0.36], [1.88, 4.05, 0.42]] },
  rotor: { h: 10.5, far: 700, solids: [] },
  brazier: { h: 1.84, far: 150, top: 1.9, solids: [[0, 0, 0.78]] },
  board: { h: 2.98, far: 130, top: 3, solids: [[0, 0, 1.28, 0.24]] },
  bench: { h: 0.5, far: 90, top: 0.6, solids: [[0, 0, 1.32, 0.3]] },
  belltower: { h: 23.3, far: 900, top: 15, solids: [[0, 0, 4.44, 4.44], [2.95, 0, 0.45, 5.06], [-2.95, 0, 0.45, 5.06], [0, 2.95, 5.06, 0.45], [0, -2.95, 5.06, 0.45], [0, 4.5, 1.36, 0.42]] },
  shelter: { h: 4.69, far: 260, top: 4.7, solids: [[-2.45, 1.75, 0.3], [0, 1.75, 0.3], [2.45, 1.75, 0.3], [-1.23, -1.75, 1.4, 0.3], [2.45, -1.75, 0.3], [-2.12, 0, 0.5, 1.75], [0.35, 0, 1.3, 1.1], [1.93, -1.3, 0.4, 0.36]] },
  workbench: { h: 1.26, far: 110, top: 1.3, solids: [[0, 0, 1.24, 0.58]] }
};

const STALLS = ['stall_salt', 'stall_fish', 'stall_cloth', 'stall_bread', 'stall_gear', 'stall_produce', 'stall_pots', 'stall_cloth_sand', 'stall_fish_red', 'stall_produce_b'];
const TINTS = [0xffffff, 0xeeeae2, 0xe2e5e6, 0xf4ebdc, 0xdcdad4];

function bake(mesh) {
  const src = mesh.geometry.attributes;
  const n = src.position.count;
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const v = new THREE.Vector3();
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.position, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(src.normal, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
    uv[i * 2] = src.uv.getX(i); uv[i * 2 + 1] = src.uv.getY(i);
    col[i * 3] = src.color.getX(i) * 255 + 0.5; col[i * 3 + 1] = src.color.getY(i) * 255 + 0.5; col[i * 3 + 2] = src.color.getZ(i) * 255 + 0.5;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  g.setIndex(Array.from(mesh.geometry.index.array));
  return g;
}

function dressMaterial(material, mats) {
  material.vertexColors = true;
  material.color.setScalar(1.35); // vertex shading is stored divided by 1.35
  material.side = THREE.DoubleSide;
  material.shadowSide = THREE.FrontSide;
  material.envMapIntensity = 0.85;
  for (const t of [material.map, material.normalMap, material.roughnessMap]) if (t) t.anisotropy = 8;
  injectWorldWeathering(material, mats.noiseField, mats.duskUniform, mats.waterLevelUniform,
    { grainStrength: 0.22, saltStrength: 0.5, duskPools: true, harmonyStrength: 0.05, microNormalStrength: 0.10, key: 'town-kit' });
  const weather = material.onBeforeCompile;
  material.onBeforeCompile = (sh, renderer) => {
    weather(sh, renderer);
    // Leaded panes (one strip of the trim sheet) glow from inside: faint by day, warm at dusk, not every room alike.
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float pane = step( 0.9075, vMapUv.y ) * step( vMapUv.y, 0.9830 );
        float room = fract( sin( dot( floor( vF15Site.xz * 0.45 ) + floor( vF15Site.y * 0.4 ) * 7.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
        totalEmissiveRadiance += pane * diffuseColor.rgb * vec3( 9.0, 4.3, 1.35 ) * ( 0.10 + 1.0 * step( 0.45, room ) ) * ( 0.75 + 1.9 * uDusk );
      }`);
  };
  return material;
}

export function createTownKit(scene, mats, { prepare = null, onUpdate = null } = {}) {
  const items = [];
  const colliders = [];
  const readyCallbacks = [];
  let batch = null;

  /** Adds one model; `s` is a uniform scale, `h` a target height instead. Returns a handle for moving parts. */
  function place(kind, { x, z, y = getFloor15WalkableHeight(x, z), ry = 0, s = 1, h = 0, tint = 0, solid = true }) {
    const def = TOWN_KIT[kind];
    const scale = h ? h / def.h : s;
    const item = {
      kind, x, y, z, ry, scale, id: -1, shown: true, far2: def.far * def.far,
      tint: tint || (def.top > 4 ? TINTS[items.length % TINTS.length] : 0xffffff),
      matrix: new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z)
    };
    items.push(item);
    if (solid) {
      const c = Math.cos(ry), sn = Math.sin(ry), minY = y - 1.5, maxY = y + def.top * scale;
      for (const [lx, lz, a, b] of def.solids) {
        const wx = x + (lx * c + lz * sn) * scale, wz = z + (lz * c - lx * sn) * scale;
        colliders.push(b === undefined
          ? { type: 'circle', x: wx, z: wz, r: a * scale, minY, maxY }
          : { type: 'box', x: wx, z: wz, hx: a * scale, hz: b * scale, rotY: ry, minY, maxY });
      }
    }
    return {
      item,
      setMatrix(m) {
        item.matrix.copy(m);
        if (item.batch && item.id >= 0) item.batch.setMatrixAt(item.id, m);
      }
    };
  }

  /** Runs once the kit is on screen (used to drop procedural stand-ins). */
  function whenReady(cb) { if (batch) cb(); else readyCallbacks.push(cb); }

  async function build() {
    const gltf = await new Promise((resolve) => getFloor15ModelLoader().load(KIT_URL, resolve, undefined, (err) => {
      console.warn('[Floor015] town kit unavailable, keeping the procedural houses:', err?.message || err);
      resolve(null);
    }));
    if (!gltf) return;
    gltf.scene.updateMatrixWorld(true);
    const geometries = new Map();
    let material = null;
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      material ??= o.material;
      geometries.set(o.name.replace(/^town_/, ''), bake(o));
    });
    // Split solid buildings (no fragment discard -> full Early-Z) from THIN_TOWN props (see-through sight.patch).
    const thinMat = sight.patch(dressMaterial(material.clone(), mats), true);
    const solidMat = dressMaterial(material, mats);
    const solidGeos = new Map(), thinGeos = new Map();
    for (const [name, g] of geometries) {
      if (THIN_TOWN.has(name)) {
        markThin(g, true, THREE.BufferAttribute);
        thinGeos.set(name, g);
      } else {
        solidGeos.set(name, g);
      }
    }
    const buildSubBatch = (batchName, subGeos, subItems, mat) => {
      if (!subItems.length || !subGeos.size) return null;
      let verts = 0, idx = 0;
      for (const g of subGeos.values()) { verts += g.attributes.position.count; idx += g.index.count; }
      const b = new THREE.BatchedMesh(subItems.length, verts, idx, mat);
      b.name = batchName;
      const ids = new Map();
      for (const [name, g] of subGeos) { ids.set(name, b.addGeometry(g)); g.dispose(); }
      const col = new THREE.Color();
      for (const it of subItems) {
        if (!ids.has(it.kind)) { it.id = -1; continue; }
        it.id = b.addInstance(ids.get(it.kind));
        it.batch = b;
        b.setMatrixAt(it.id, it.matrix);
        b.setColorAt(it.id, col.setHex(it.tint));
      }
      b.computeBoundingBox();
      b.computeBoundingSphere();
      b.castShadow = true;
      b.receiveShadow = true;
      return b;
    };
    const solidItems = items.filter((it) => !THIN_TOWN.has(it.kind));
    const thinItems = items.filter((it) => THIN_TOWN.has(it.kind));
    const b = buildSubBatch('f015_town_batch', solidGeos, solidItems, solidMat);
    const tb = buildSubBatch('f015_town_thin', thinGeos, thinItems, thinMat);
    for (const g of solidGeos.values()) g.dispose();
    for (const g of thinGeos.values()) g.dispose();
    if (b) { try { await prepare?.(b); } catch { /* shown anyway */ } scene.add(b); }
    if (tb) { try { await prepare?.(tb); } catch { /* shown anyway */ } scene.add(tb); }
    batch = b || tb;
    // Market stalls come from the parts library, each with its own wares.
    const stalls = items.filter((it) => it.kind === 'stall' && it.id >= 0);
    coreSwap({
      items: stalls.map((it, i) => ({ n: STALLS[(i * 5) % STALLS.length], x: it.x, y: it.y, z: it.z, ry: it.ry, s: 1.32 * it.scale })),
      done: () => stalls.forEach((it) => { it.batch?.setVisibleAt(it.id, false); it.id = -1; })
    });
    for (const cb of readyCallbacks) cb();
    readyCallbacks.length = 0;
    onUpdate?.();
  }

  let tick = 0;
  return {
    items, colliders, place, whenReady, build,
    get batch() { return batch; },
    /** Drops small props that are only a few pixels tall. A few times per second is enough. */
    update(camera, now = false) {
      tick = (tick + 1) % 15;
      if (!batch || (tick !== 0 && !now)) return;
      const p = camera.position, k = p.y > 110 ? 2.6 : 1;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.id < 0 || !it.batch) continue;
        const dx = it.x - p.x, dz = it.z - p.z;
        const show = dx * dx + dz * dz < it.far2 * k;
        if (show !== it.shown) { it.shown = show; it.batch.setVisibleAt(it.id, show); }
      }
    }
  };
}

/** Camera-facing fires for braziers and camp fires: one instanced draw, no lights. */
export function createFlames(scene, noiseField, bloomLayer) {
  const specs = [];
  let mesh = null;
  const uniforms = { uTime: { value: 0 }, uNoise: { value: noiseField } };
  return {
    add(x, y, z, size = 1) { specs.push([x, y, z, size]); },
    build() {
      if (!specs.length) return;
      const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index;
      g.setAttribute('position', base.attributes.position);
      g.setAttribute('uv', base.attributes.uv);
      g.setAttribute('aSite', new THREE.InstancedBufferAttribute(new Float32Array(specs.flat()), 4));
      g.instanceCount = specs.length;
      mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aSite;
          varying vec2 vUv; varying float vSeed;
          void main() {
            vUv = uv; vSeed = fract( aSite.x * 0.371 + aSite.z * 0.713 );
            vec3 toCam = cameraPosition - aSite.xyz;
            vec2 side = normalize( vec2( toCam.z, -toCam.x ) + 1e-5 );
            vec3 p = aSite.xyz + vec3( side.x, 0.0, side.y ) * position.x * 1.25 * aSite.w + vec3( 0.0, position.y * 1.75 * aSite.w, 0.0 );
            gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform sampler2D uNoise;
          varying vec2 vUv; varying float vSeed;
          void main() {
            float t = uTime * 0.55 + vSeed * 9.0, y = vUv.y;
            float n = texture2D( uNoise, vec2( vUv.x * 0.22 + vSeed, y * 0.20 - t * 0.55 ) ).r * 0.62
                    + texture2D( uNoise, vec2( vUv.x * 0.55 - vSeed, y * 0.42 - t * 1.05 ) ).g * 0.38;
            float w = abs( vUv.x - 0.5 + ( n - 0.5 ) * 0.62 * y ) * 2.0;
            float body = ( 1.0 - smoothstep( 0.0, 1.0, w / mix( 0.62, 0.05, pow( y, 0.7 ) ) ) ) * smoothstep( 0.0, 0.10, y );
            float heat = clamp( body * 1.55 - y * 0.62 + ( n - 0.5 ) * 1.5, 0.0, 1.0 );
            vec3 c = mix( vec3( 0.62, 0.055, 0.004 ), vec3( 1.0, 0.30, 0.035 ), smoothstep( 0.05, 0.55, heat ) );
            c = mix( c, vec3( 1.0, 0.72, 0.30 ), smoothstep( 0.55, 1.0, heat ) );
            gl_FragColor = vec4( c * smoothstep( 0.04, 0.42, heat ), 1.0 );
            #include <colorspace_fragment>
          }`
      }));
      mesh.name = 'f015_flames';
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      if (bloomLayer !== undefined) mesh.layers.enable(bloomLayer);
      scene.add(mesh);
    },
    update(time) { uniforms.uTime.value = time; }
  };
}
