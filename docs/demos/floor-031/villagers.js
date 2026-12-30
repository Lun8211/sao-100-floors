/**
 * Floor 31 townsfolk: instanced crowds of the project's shared NPC models.
 *
 * models/villagers/*.glb are light versions (idle pose, 512 px textures) made with
 * floors/floor-031/tools/build_villagers.html from docs/shared/models/npcs/ and floor-001's blacksmith (CC BY-SA 4.0).
 * Each file has a `near` mesh (about 14,000 triangles) and a `far` mesh (about 2,400).
 * Positions come from blockout.json (town.people). Units: metres, front = +Z.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODELS = new URL('./models/villagers/', import.meta.url);
const KINDS = ['townswoman', 'traveller', 'merchant', 'ranger', 'guard', 'smith'];
const NEAR_COUNT = 10;      // most people drawn in full detail at once
const NEAR_DISTANCE = 16;
const SHADOW_DISTANCE = 55;   // with nobody nearer than this, people cast no shadows: they would be a few pixels
const SHADOW_REACH = 80;      // whoever is further away needs no shadow of their own
const FAR_DISTANCE = 170;   // nobody is drawn beyond this; the town is smaller, so inside it nobody comes or goes
const PACK_STEP = 2.5;      // sort out who is far away or behind the camera after it moves this far,
const PACK_TURN = 0.2;      // or turns by this angle
const VIEW_MARGIN = 0.5;    // radians beyond the edge of the picture that count as in view
const BESIDE = 9;           // people this close always count as in view
const LOD_STEP = 0.4;       // re-pick the detailed people after the camera moves this far

// Small deterministic variation so repeated outfits do not look cloned.
function variation(index) {
  const t = Math.sin(index * 127.1 + 31.7) * 43758.5453;
  return t - Math.floor(t);
}

// Whoever stands between the camera and the player is left out of the picture, grain by grain, so that nobody blocks the view; so is whoever stands right beside the camera.
// uFocus: what the camera looks at while somebody plays; w = 0 switches it off. Their shadow stays.
const BLOCKING = `
  vec3 view = uFocus.xyz - cameraPosition; vec3 there = instanceMatrix[3].xyz - cameraPosition; float along = dot(there.xz, view.xz) / max(dot(view.xz, view.xz), 0.01);
  float aside = distance(there.xz, view.xz * along); float height = view.y * along - there.y;   // of the line of sight over their feet
  vGone = uFocus.w * max(1.0 - smoothstep(0.45, 0.8, aside), 1.0 - smoothstep(1.5, 2.1, length(there.xz))) * smoothstep(-0.15, 0.0, along) * (1.0 - smoothstep(0.62, 0.78, along)) * step(-0.3, height) * step(height, 2.3);`;

// Idle sway in the vertex shader. `far` people also vanish while their detailed twin is on screen;
// the shadow pass keeps them, so shadows never change with the level of detail.
function crowdMaterial(source, time, focus, cheer, isFar) {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time; shader.uniforms.uFocus = focus; shader.uniforms.uCheer = cheer;
    shader.fragmentShader = `varying float vGone;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       if (vGone > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`);
    shader.vertexShader = `uniform float uTime, uCheer; uniform vec4 uFocus; varying float vGone;\n${isFar ? 'attribute float aNear;\n' : ''}${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float phase = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
       float bend = position.y * position.y * 0.012;
       transformed.x += sin(uTime * 0.9 + phase) * bend;
       transformed.z += sin(uTime * 1.3 + phase * 1.4) * bend * 0.6;
       if (length(instanceMatrix[3].xz) < 22.0) transformed.y += uCheer * abs(sin(uTime * 5.5 + phase * 3.0)) * step(0.3, fract(phase * 7.0)) * 0.11;   // the stands jump for joy; the arena lies round the origin
       ${isFar ? 'transformed *= 1.0 - aNear;' : ''}${BLOCKING}`);
  };
  material.customProgramCacheKey = () => `floor31-crowd-${isFar ? 'far' : 'near'}`;
  return material;
}

// Shadows are cast by a coarser body: the same vertices, snapped to a 10 cm grid and appended to the index, so that the
// crowd costs a quarter of the triangles in the shadow pass and no further draw calls.
const SHADOW_GRID = 0.1;
function addShadowBody(mesh) {
  const g = mesh.geometry; const p = g.attributes.position; const index = Array.from(g.index.array); const body = index.length;
  const first = new Map(); const seen = new Set(); const v = new THREE.Vector3();
  const snapped = Array.from({ length: p.count }, (_, i) => {
    const key = v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix).divideScalar(SHADOW_GRID).round().toArray().join();
    if (!first.has(key)) first.set(key, i);
    return first.get(key);
  });
  for (let i = 0; i < body; i += 3) {
    const t = [snapped[index[i]], snapped[index[i + 1]], snapped[index[i + 2]]]; const key = [...t].sort((a, b) => a - b).join();
    if (new Set(t).size < 3 || seen.has(key)) continue;
    seen.add(key); index.push(...t);
  }
  g.setIndex(index); g.setDrawRange(0, body);
  return { before: () => g.setDrawRange(body, index.length - body), after: () => g.setDrawRange(0, body) };
}

/** One person of their own who can move about: a group holding the detailed mesh. For the few in a room; `dispose()` it. */
export async function loadFigure(kind) {
  const { scene } = await new GLTFLoader().loadAsync(new URL(`${kind}.glb`, MODELS).href);
  const mesh = scene.getObjectByName('near'); const figure = new THREE.Group(); figure.name = `figure_${kind}`; figure.add(mesh); mesh.castShadow = mesh.receiveShadow = true;
  figure.dispose = () => { scene.add(mesh); scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const value of Object.values(o.material)) if (value?.isTexture) value.dispose(); o.material.dispose(); }); };
  return figure;
}

/** Load the models and build the crowd. `people`: [{ kind, x, y, z, yaw, zone }]. */
export async function createVillagers(people) {
  const loader = new GLTFLoader();
  const used = KINDS.filter((kind) => people.some((p) => p.kind === kind));
  const files = await Promise.all(used.map((kind) => loader.loadAsync(new URL(`${kind}.glb`, MODELS).href)));

  const group = new THREE.Group();
  group.name = 'floor31_villagers';
  const time = { value: 0 }; const cheer = { value: 0 }; const focus = { value: new THREE.Vector4() };
  const crowds = [];
  const everyone = [];
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();

  used.forEach((kind, k) => {
    const members = people.filter((p) => p.kind === kind);
    const part = (name) => files[k].scene.getObjectByName(name);
    const near = part('near'); const far = part('far');
    near.updateMatrix(); far.updateMatrix(); // the meshes are quantised, their node scale restores metres

    const farGeometry = far.geometry; const shadowBody = addShadowBody(far);
    const hidden = new THREE.InstancedBufferAttribute(new Float32Array(members.length), 1);
    farGeometry.setAttribute('aNear', hidden);
    const farMesh = new THREE.InstancedMesh(farGeometry, crowdMaterial(far.material, time, focus, cheer, true), members.length);
    const nearMesh = new THREE.InstancedMesh(near.geometry, crowdMaterial(near.material, time, focus, cheer, false), Math.min(NEAR_COUNT, members.length));
    farMesh.name = `villagers_${kind}_far`;
    nearMesh.name = `villagers_${kind}_near`;
    farMesh.castShadow = farMesh.receiveShadow = nearMesh.receiveShadow = true;
    const crowd = { farMesh, nearMesh, hidden, all: members.length, seen: members.length };   // how many of the first ones cast a shadow, and how many are drawn
    farMesh.onBeforeShadow = () => { shadowBody.before(); farMesh.count = crowd.all; };
    farMesh.onAfterShadow = () => { shadowBody.after(); farMesh.count = crowd.seen; };
    nearMesh.frustumCulled = false;
    nearMesh.count = 0;
    nearMesh.visible = false;

    members.forEach((person, slot) => {
      const v = variation(everyone.length);
      const size = 0.965 + v * 0.07;
      matrix.compose(new THREE.Vector3(person.x, person.y, person.z), rotation.setFromAxisAngle(up, person.yaw), new THREE.Vector3(size, size, size));
      const shade = 0.84 + variation(everyone.length + 500) * 0.16;
      tint.setRGB(shade, shade * (0.96 + v * 0.04), shade * (0.92 + v * 0.08));
      const record = { crowd: k, slot, person, shown: true, drawn: true, seen: true, casts: true, tint: tint.clone(), position: new THREE.Vector3(person.x, person.y + 1, person.z), near: matrix.clone().multiply(near.matrix), far: matrix.clone().multiply(far.matrix), distance: 0 };
      farMesh.setMatrixAt(slot, record.far);
      farMesh.setColorAt(slot, record.tint);
      nearMesh.setColorAt(0, record.tint); // creates the colour buffer before the first compile
      everyone.push(record);
    });
    farMesh.computeBoundingSphere();
    for (const mesh of [farMesh, nearMesh]) { mesh.matrixAutoUpdate = false; group.add(mesh); }
    crowds.push(crowd);
  });

  let casting = true;
  const lastPack = new THREE.Vector3(Infinity, 0, 0);
  const lastLook = new THREE.Vector3(); const look = new THREE.Vector3(); const toward = new THREE.Vector3();
  // Both passes draw the first ones of a crowd. In view come first, then those who only cast a shadow: they are skipped in the picture.
  // Where more people are far off than behind the camera, those far off come last instead: they are skipped in the shadow.
  // The rest cost nothing. Returns whether the shadows changed.
  function pack(camera) {
    lastPack.copy(camera.position); lastLook.copy(look); let changed = false; let turned = false; let nearest = Infinity;
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * Math.hypot(1, camera.aspect)) + VIEW_MARGIN; const edge = Math.cos(Math.min(half, Math.PI));
    for (const r of everyone) { const drawn = r.shown && r.position.distanceTo(camera.position) < FAR_DISTANCE; if (drawn !== r.drawn) { r.drawn = drawn; changed = true; }
      toward.subVectors(r.position, camera.position); const away = toward.length(); if (drawn) nearest = Math.min(nearest, away); const seen = drawn && (away < BESIDE || toward.dot(look) > edge * away);
      if (seen !== r.seen) { r.seen = seen; turned = true; }
      const casts = away < SHADOW_REACH + (r.casts ? 15 : 0); if (casts !== r.casts) { r.casts = casts; if (casts && drawn) changed = true; else turned = true; } }
    if (nearest < SHADOW_DISTANCE + (casting ? 7 : 0) !== casting) { casting = !casting; changed = true; for (const { farMesh } of crowds) farMesh.castShadow = casting; }
    if (!changed && !turned) return false;
    crowds.forEach((crowd, k) => {
      const { farMesh } = crowd; const drawn = everyone.filter((r) => r.crowd === k && r.drawn);
      const behind = drawn.filter((r) => !r.seen); const far = drawn.filter((r) => r.seen && !r.casts); const near = drawn.filter((r) => r.seen && r.casts);
      const swap = far.length > behind.filter((r) => r.casts).length; const back = swap ? behind.filter((r) => r.casts) : behind;
      const order = swap ? [...back, ...near, ...far] : [...near, ...far, ...back];
      order.forEach((r, slot) => { r.slot = slot; farMesh.setMatrixAt(slot, r.far); farMesh.setColorAt(slot, r.tint); });
      crowd.all = swap ? back.length + near.length : order.length; crowd.seen = swap ? order.length : near.length + far.length;
      farMesh.count = crowd.seen; farMesh.visible = order.length > 0; farMesh.instanceMatrix.needsUpdate = farMesh.instanceColor.needsUpdate = true;
    });
    lastCamera.x = Infinity;
    return changed;
  }
  const lastCamera = new THREE.Vector3(Infinity, 0, 0);
  function pickNear(camera) {
    lastCamera.copy(camera.position);
    for (const r of everyone) r.distance = r.position.distanceTo(camera.position);
    const close = everyone.filter((r) => r.shown && r.seen && r.distance < NEAR_DISTANCE).sort((a, b) => a.distance - b.distance).slice(0, NEAR_COUNT);
    for (const { nearMesh, hidden } of crowds) { nearMesh.count = 0; hidden.array.fill(0); }
    for (const r of close) {
      const { nearMesh, hidden } = crowds[r.crowd];
      nearMesh.setMatrixAt(nearMesh.count, r.near);
      nearMesh.setColorAt(nearMesh.count, r.tint);
      nearMesh.count += 1;
      hidden.array[r.slot] = 1;
    }
    for (const { nearMesh, hidden } of crowds) {
      nearMesh.visible = nearMesh.count > 0;
      nearMesh.instanceMatrix.needsUpdate = nearMesh.instanceColor.needsUpdate = hidden.needsUpdate = true;
    }
  }

  return {
    group,
    people,
    count: everyone.length,
    /** `player`: what the camera must be able to see, or null. Returns true when people came or went, so that the shadows need drawing again. */
    update(camera, dt, player = null) {
      time.value += dt; if (player) focus.value.set(player.x, player.y, player.z, 1); else focus.value.w = 0;
      camera.getWorldDirection(look);
      const moved = (camera.position.distanceTo(lastPack) > PACK_STEP || look.angleTo(lastLook) > PACK_TURN) && pack(camera);
      if (camera.position.distanceTo(lastCamera) > LOD_STEP) pickNear(camera);
      return moved;
    },
    /** 0 to 1: how much the people of the arena jump about. */
    set cheer(v) { cheer.value = v; },
    /** Clear or restore everyone in one zone, e.g. the sparring people on the arena floor during the trial. */
    setZoneVisible(zone, visible) {
      for (const r of everyone) if (r.person.zone === zone) r.shown = visible;
      lastPack.x = Infinity;   // update() closes the gaps
    },
    dispose() {
      for (const { farMesh, nearMesh } of crowds) { farMesh.dispose(); nearMesh.dispose(); }
    },
  };
}
