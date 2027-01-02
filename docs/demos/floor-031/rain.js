/**
 * Light rain of Floor 31: the drops near the camera are the shared ones (docs/shared/near-weather), those further off belong to the shared sky.
 * What this floor adds: everything outdoors turns wet and dries again, no shared drops fall close by while the camera is under a roof, and
 * around a player on foot drops that end on the real roofs and splash on the ground (createShower, two draw calls), and puddles (pools.js).
 */
import * as THREE from 'three';
import { createNearWeather } from '../../shared/near-weather/near-weather.mjs';
import { createSkySource } from '../../shared/near-weather/sky-source.mjs';
import { createPools } from './pools.js';
import { loadGround, waterBeds } from './walk-ground.js';

const SOAK = 5;            // seconds until everything is wet, or dry again
const DARKER = 0.18;       // wet stone, wood and earth are darker
const SMOOTHER = 0.42;     // and shine more

const REACH = 17;          // metres around the camera
const HIGH = 10;           // drops start this far above the camera
const SPEED = 9;           // metres a second
const SPLASH = 0.3;        // seconds
const LIGHT = 'uniform float strength; uniform float day; varying float fade; varying vec2 at; void main() { float a = strength * fade * SHAPE; if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.16, 0.2, 0.28), vec3(0.74, 0.8, 0.86), day), a);\n#include <colorspace_fragment>\n}';

/** `lands(x, z)` of walk-ground.js tells where a drop ends: { y, splash }, or null when unknown. */
function createShower(scene, camera, count) {
  const uniforms = { time: { value: 0 }, strength: { value: 0 }, day: { value: 1 }, slant: { value: new THREE.Vector2() } };
  const make = (n, plane, vertexShader, shape) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.attributes.position);
    const spots = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('spot', spots); g.instanceCount = n;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: LIGHT.replace('SHAPE', shape), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false; scene.add(mesh); return { mesh, spots };
  };
  // spot: x, z, height where it ends, time when it gets there
  const drops = make(count, new THREE.PlaneGeometry(1, 1), `attribute vec4 spot; uniform float time; uniform vec2 slant; varying float fade; varying vec2 at;
    void main() {
      at = position.xy + 0.5; float up = (spot.w - time) * ${SPEED.toFixed(1)} + at.y * 0.5; vec3 p = vec3(spot.x, spot.z + up, spot.y); p.xz -= slant * up;
      vec3 look = p - cameraPosition; float d = length(look); vec3 side = normalize(vec3(look.z, 0.0, -look.x) + 1e-5);
      p += side * position.x * max(0.007, d * 0.0017); fade = step(0.0, up) * smoothstep(1.2, 2.6, d) * (1.0 - smoothstep(${(REACH * 0.6).toFixed(1)}, ${REACH.toFixed(1)}, d));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`, '0.42 * at.y * (1.0 - at.y) * 4.0');
  const splashes = make(Math.round(count / 3), new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), `attribute vec4 spot; uniform float time; varying float fade; varying vec2 at;
    void main() {
      float t = (time - spot.w) / ${SPLASH.toFixed(2)}; at = position.xz * 2.0; vec3 p = vec3(spot.x, spot.z + 0.02, spot.y) + position * mix(0.05, 0.24, t);
      fade = step(0.0, t) * step(t, 1.0) * (1.0 - t) * (1.0 - smoothstep(6.0, 12.0, distance(p, cameraPosition)));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`, '0.9 * smoothstep(0.45, 0.75, length(at)) * (1.0 - smoothstep(0.8, 1.0, length(at)))');
  let next = 0; let lands = null; let begun = false; const splash = new Uint8Array(count);
  function fall(i, wait) {
    const r = REACH * Math.sqrt(Math.random()); const a = Math.random() * 6.2832; const x = camera.position.x + Math.cos(a) * r; const z = camera.position.z + Math.sin(a) * r;
    const end = lands(x, z); const y = end ? end.y : camera.position.y - 3; splash[i] = end?.splash ? 1 : 0;
    drops.spots.setXYZW(i, x, z, y, uniforms.time.value + wait + Math.max(0.05, (camera.position.y + HIGH - y) / SPEED) * (0.75 + Math.random() * 0.5));
  }
  return {
    setGround(to) { lands = to; begun = false; },
    update(dt, strength, state) {
      const on = Boolean(lands) && strength > 0.01; drops.mesh.visible = splashes.mesh.visible = on;
      if (!on) { begun = false; return; }
      const time = (uniforms.time.value += dt * (state.reduceMotion ? 0.3 : 1));
      uniforms.strength.value = strength; uniforms.day.value = state.brightness; uniforms.slant.value.set(state.windX, state.windZ).multiplyScalar(0.55 / SPEED).clampLength(0, 0.3);
      if (!begun) { begun = true; for (let i = 0; i < count; i++) fall(i, Math.random()); drops.spots.needsUpdate = true; return; }
      let fell = false;
      for (let i = 0; i < count; i++) {
        if (drops.spots.getW(i) > time) continue;
        if (splash[i]) { splashes.spots.setXYZW(next, drops.spots.getX(i), drops.spots.getY(i), drops.spots.getZ(i), time); next = (next + 1) % splashes.spots.count; }
        fall(i, 0); fell = true;
      }
      if (fell) drops.spots.needsUpdate = splashes.spots.needsUpdate = true;
    },
    dispose() { for (const { mesh } of [drops, splashes]) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); } },
  };
}

/** `dryRoots()`: groups that stay as they are, such as people. */
export function createRain({ scene, camera, renderer, sky, dryRoots = () => [] }) {
  const read = createSkySource(sky); const now = { amount: 0 };
  // Hour, wind and quality are those of the sky, the strength is ours: it fades in, out and under roofs.
  const near = createNearWeather({ scene, camera, renderer, source: () => Object.assign(read(), { type: now.amount > 0.01 ? 'rain' : 'clear', intensity: now.amount }) });
  const phone = matchMedia('(pointer: coarse)').matches;
  const shower = createShower(scene, camera, phone ? 450 : 1200); const pools = createPools({ phone });
  let beds = null; let gone = false; let grid = null;
  function findBeds() {   // measured once, with the first rain
    beds ??= (async () => {
      const found = await waterBeds(grid ?? (await loadGround(new URL('./walk-ground.bin', import.meta.url))).grid, () => new Promise((go) => { setTimeout(go, 4); }));
      if (!gone) pools.setBeds(found);
    })().catch((error) => console.warn('Floor 31: no puddles, the ground did not load.', error));
  }
  const dry = new Map();   // material -> its colour and roughness when dry
  let falling = 0; let wanted = 0; let wet = 0; let shown = -1; let covered = false;

  function collect() {
    const spared = new Set(dryRoots());
    (function visit(object) {
      if (spared.has(object) || object === near.group || object === sky.group || object.isSkinnedMesh) return;
      for (const material of [object.material].flat()) {
        if (material?.isMeshStandardMaterial && material.roughness > 0.3 && !dry.has(material)) dry.set(material, { color: material.color.clone(), roughness: material.roughness });
      }
      object.children.forEach(visit);
    })(scene);
    shown = -1;   // the ones just found have to be wetted too
  }
  function soak(amount) {
    if (amount === shown) return;
    shown = amount;
    for (const [material, { color, roughness }] of dry) {
      material.color.copy(color).multiplyScalar(1 - DARKER * amount); material.roughness = roughness * (1 - SMOOTHER * amount);
    }
  }
  return {
    /** Once, when the scene stands and before it is first drawn. */
    prepare(root) { pools.prepare(root); },
    /** 0 = no rain. */
    set(strength) { wanted = strength; if (strength) { collect(); findBeds(); } },
    /** Is the camera under a roof? */
    setCovered(on) { covered = on; },
    /** A player walks here: createGround() of walk-ground.js, or null for the view from above. */
    setGround(ground) { shower.setGround(ground?.lands ?? null); grid = ground?.grid ?? null; if (!ground) covered = false; },
    /** Rooms use the same materials and are dry. Outdoors the next update() makes them wet again. */
    leaveOutdoors() { soak(0); pools.hide(); },
    update(dt) {
      wet = THREE.MathUtils.clamp(wet + Math.sign((wanted ? 1 : 0) - wet) * dt / SOAK, 0, 1);
      if (Math.abs(wet - (wanted ? 1 : 0)) < dt / SOAK) wet = wanted ? 1 : 0;
      soak(wet);
      const goal = covered ? 0 : wanted;
      now.amount += (goal - now.amount) * Math.min(1, dt * 3);
      if (now.amount < 0.01 && !goal) now.amount = 0;
      near.update(dt);
      falling += (wanted - falling) * Math.min(1, dt * 1.5); shower.update(dt, falling, near.getState());
      pools.update(dt, wanted > 0, falling, near.getState().reduceMotion);
    },
    state: () => ({ wet, near: near.getState(), materials: dry.size, pools: pools.state() }),
    /** For tests and pictures: puddles at a level, 0 to 1. */
    setPools(to) { pools.setRise(to); },
    dispose() { gone = true; pools.dispose(); soak(0); dry.clear(); near.dispose(); shower.dispose(); },
  };
}
