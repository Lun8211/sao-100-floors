/**
 * SAO 100 Floors — Floor 015 frame-cost helpers (discussion #602 checklist, applied to this floor).
 *
 *  - createLightSlots      fixed number of point lights, so no light toggle recompiles shaders (§7, §11)
 *  - createInstanceCuller  per-instance view / size culling for map-wide static batches        (§4, §5)
 *  - createSmallMeshCuller skips single props that cover only a few pixels                      (§5)
 *  - applyObliqueClip      water-plane clipping without renderer.clippingPlanes                (§11)
 *  - updateVisibleMatrices skips world-matrix work for hidden rigs                             (§12)
 *
 * Canvas resolution lives in frame-governor.js. No per-frame allocations in any update path.
 */

import * as THREE from 'three';

/* ----------------------------------------------------------------------------
 * POINT LIGHTS
 * -------------------------------------------------------------------------- */

/**
 * Replaces every authored PointLight with `count` always-present lights that follow the emitters
 * nearest to the viewer. The number of lights is part of each lit shader's program, so hiding a
 * group that contains a light used to rebuild every material on the map.
 */
export function createLightSlots(scene, count = 3) {
  const emitters = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isPointLight) emitters.push(o); });
  const list = emitters.map((l) => {
    const e = {
      pos: new THREE.Vector3().setFromMatrixPosition(l.matrixWorld),
      color: l.color.clone(), intensity: l.intensity, distance: l.distance, decay: l.decay,
      d: 0, slot: -1
    };
    l.removeFromParent();
    return e;
  });
  const slots = [];
  for (let i = 0; i < Math.min(count, list.length); i++) {
    const light = new THREE.PointLight(0xffffff, 0, 1, 1.5);
    light.name = `f15_light_slot_${i}`;
    scene.add(light);
    slots.push({ light, emitter: null });
  }

  function assign(slot, e) {
    slot.emitter = e;
    e.slot = 1;
    slot.light.position.copy(e.pos);
    slot.light.color.copy(e.color);
    slot.light.distance = e.distance;
    slot.light.decay = e.decay;
    slot.light.intensity = 0;
  }

  return {
    emitters: list,
    slots,
    update(dt, viewer, instant = false) {
      if (!slots.length) return;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        e.d = Math.max(0, e.pos.distanceTo(viewer) - e.distance);
      }
      const step = instant ? 1 : Math.min(1, dt * 3);
      for (let s = 0; s < slots.length; s++) {
        const slot = slots[s];
        let best = null;
        for (let i = 0; i < list.length; i++) {
          if (list[i].slot < 0 && (!best || list[i].d < best.d)) best = list[i];
        }
        const cur = slot.emitter;
        // 6 m of hysteresis keeps two equally distant emitters from trading places.
        const replace = best && (!cur || best.d + 6 < cur.d);
        const goal = replace ? 0 : (cur ? cur.intensity : 0);
        const range = cur ? cur.intensity : 1;
        const delta = goal - slot.light.intensity;
        slot.light.intensity += Math.sign(delta) * Math.min(Math.abs(delta), range * step);
        if (replace && slot.light.intensity <= 0.001) {
          if (cur) cur.slot = -1;
          assign(slot, best);
          if (instant) slot.light.intensity = best.intensity;
        }
      }
    }
  };
}

/* ----------------------------------------------------------------------------
 * STATIC INSTANCED BATCHES
 * -------------------------------------------------------------------------- */

const MIN_BATCH_TRIS = 1500;   // smaller batches cost less than testing them
const MIN_RADIUS_PX = 1.0;     // about 2 px on screen

/**
 * Map-wide InstancedMeshes have one bounding sphere covering the whole disc, so three can never
 * cull them. This keeps the draw call count but packs only the instances the current camera can see.
 *
 * Only batches that are written once are taken: shadow casters, animated batches
 * (`frustumCulled = false`, dynamic usage or already rewritten) and anything flagged
 * `userData.noInstanceCull` stay untouched.
 */
export function createInstanceCuller(scene) {
  const entries = [];
  const seen = new WeakSet();
  const frustum = new THREE.Frustum();
  const vp = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  let picks = new Uint16Array(256);

  const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

  function register(im) {
    const n = im.instanceMatrix.count;
    if (im.castShadow || !im.frustumCulled || im.userData.noInstanceCull || im.morphTexture) return;
    if (im.count !== n || n < 2 || n > 65535 || im.instanceMatrix.version > 1) return;
    if (im.instanceMatrix.usage !== THREE.StaticDrawUsage) return;
    if (triangles(im.geometry) * n < MIN_BATCH_TRIS) return;
    if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
    im.updateWorldMatrix(true, false);
    const src = im.instanceMatrix.array.slice();
    const spheres = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      m.fromArray(src, i * 16).premultiply(im.matrixWorld);
      sphere.copy(im.geometry.boundingSphere).applyMatrix4(m);
      spheres[i * 4] = sphere.center.x;
      spheres[i * 4 + 1] = sphere.center.y;
      spheres[i * 4 + 2] = sphere.center.z;
      spheres[i * 4 + 3] = sphere.radius * 1.08 + 0.3; // wind sway happens in the vertex shader
    }
    if (n > picks.length) picks = new Uint16Array(n);
    // Box / sphere queries must keep describing the whole batch, not the packed part.
    if (!im.boundingBox) im.computeBoundingBox();
    if (!im.boundingSphere) im.computeBoundingSphere();
    im.frustumCulled = false;
    const shown = new Uint16Array(n);
    for (let i = 0; i < n; i++) shown[i] = i;
    entries.push({
      im, n, src, spheres, shown, shownCount: n,
      colors: im.instanceColor ? im.instanceColor.array.slice() : null,
      colorSize: im.instanceColor ? im.instanceColor.itemSize : 0,
      layerMask: im.layers.mask,
      version: im.instanceMatrix.version
    });
  }

  function release(entry) {
    const { im } = entry;
    im.layers.mask = entry.layerMask;
    im.count = entry.n;
    im.frustumCulled = true;
    entries.splice(entries.indexOf(entry), 1);
  }

  function isShown(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  return {
    entries,
    /** Picks up batches that were added since the last scan (models arrive asynchronously). */
    scan() {
      scene.traverse((o) => {
        if (!o.isInstancedMesh || seen.has(o)) return;
        seen.add(o);
        register(o);
      });
    },
    cull(camera, viewportHeight) {
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(vp);
      const P = frustum.planes; // right, left, bottom, top, far, near
      const e = camera.matrixWorld.elements;
      const cx = e[12], cy = e[13], cz = e[14];
      const focal = camera.projectionMatrix.elements[5] * viewportHeight * 0.5;
      const sizeLimit = (MIN_RADIUS_PX * MIN_RADIUS_PX) / (focal * focal);
      for (let k = entries.length - 1; k >= 0; k--) {
        const entry = entries[k];
        const { im, spheres } = entry;
        if (im.instanceMatrix.version !== entry.version) {
          console.warn('[Floor015] instanced batch was rewritten; culling released', im.name || im.id);
          release(entry);
          continue;
        }
        if (!isShown(im)) continue;
        let c = 0;
        for (let i = 0, j = 0; i < entry.n; i++, j += 4) {
          const x = spheres[j], y = spheres[j + 1], z = spheres[j + 2], r = spheres[j + 3];
          const dx = x - cx, dy = y - cy, dz = z - cz;
          if (r * r < (dx * dx + dy * dy + dz * dz) * sizeLimit) continue;
          let inside = true;
          for (let p = 0; p < 6; p++) {
            if (p === 4) continue; // an oblique projection has no usable far plane
            const pl = P[p];
            if (pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant < -r) { inside = false; break; }
          }
          if (inside) picks[c++] = i;
        }
        im.layers.mask = c ? entry.layerMask : 0; // an empty batch is skipped before any GL state
        if (!c) continue;
        let same = c === entry.shownCount;
        for (let i = 0; same && i < c; i++) same = entry.shown[i] === picks[i];
        if (same) continue;
        const mat = im.instanceMatrix;
        for (let i = 0; i < c; i++) {
          const s = picks[i];
          entry.shown[i] = s;
          const a = s * 16, b = i * 16;
          for (let q = 0; q < 16; q++) mat.array[b + q] = entry.src[a + q];
        }
        mat.clearUpdateRanges();
        mat.addUpdateRange(0, c * 16);
        mat.needsUpdate = true;
        entry.version = mat.version;
        if (entry.colors) {
          const size = entry.colorSize, col = im.instanceColor;
          for (let i = 0; i < c; i++) {
            const a = picks[i] * size, b = i * size;
            for (let q = 0; q < size; q++) col.array[b + q] = entry.colors[a + q];
          }
          col.clearUpdateRanges();
          col.addUpdateRange(0, c * size);
          col.needsUpdate = true;
        }
        entry.shownCount = c;
        im.count = c;
      }
    }
  };
}

/* ----------------------------------------------------------------------------
 * DISTANT SMALL MESHES
 * -------------------------------------------------------------------------- */

const MIN_MESH_RADIUS_PX = 4.5;

/**
 * Single props (tools, signs, small models) cost a draw call each even when they cover a handful of
 * pixels across the gorge. Skips them through their layer mask, so `visible` stays free for game code.
 */
export function createSmallMeshCuller(scene, maxRadius = 6) {
  const entries = [];
  const seen = new WeakSet();
  return {
    entries,
    scan() {
      scene.traverse((o) => {
        if (!o.isMesh || seen.has(o)) return;
        seen.add(o);
        if (o.isInstancedMesh || o.isBatchedMesh || !o.frustumCulled || o.material.isShaderMaterial) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const s = o.geometry.boundingSphere;
        if (!(s.radius * o.matrixWorld.getMaxScaleOnAxis() < maxRadius)) return;
        const m = o.matrixWorld.elements;
        const sc = s.center;
        const wx = m[0] * sc.x + m[4] * sc.y + m[8] * sc.z + m[12];
        const wy = m[1] * sc.x + m[5] * sc.y + m[9] * sc.z + m[13];
        const wz = m[2] * sc.x + m[6] * sc.y + m[10] * sc.z + m[14];
        const r2 = s.radius * s.radius * Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6]);
        entries.push({ o, s, mask: 0, wx, wy, wz, r2, m0: m[0], m12: m[12], m13: m[13], m14: m[14] });
      });
    },
    cull(camera, viewportHeight) {
      const e = camera.matrixWorld.elements;
      const cx = e[12], cy = e[13], cz = e[14];
      const focal = camera.projectionMatrix.elements[5] * viewportHeight * 0.5;
      const limit = (MIN_MESH_RADIUS_PX * MIN_MESH_RADIUS_PX) / (focal * focal);
      for (let i = 0; i < entries.length; i++) {
        const t = entries[i], { o } = t;
        const m = o.matrixWorld.elements;
        if (m[12] !== t.m12 || m[13] !== t.m13 || m[14] !== t.m14 || m[0] !== t.m0) {
          const sc = t.s.center;
          t.wx = m[0] * sc.x + m[4] * sc.y + m[8] * sc.z + m[12];
          t.wy = m[1] * sc.x + m[5] * sc.y + m[9] * sc.z + m[13];
          t.wz = m[2] * sc.x + m[6] * sc.y + m[10] * sc.z + m[14];
          t.r2 = t.s.radius * t.s.radius * Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6]);
          t.m0 = m[0]; t.m12 = m[12]; t.m13 = m[13]; t.m14 = m[14];
        }
        const dx = t.wx - cx, dy = t.wy - cy, dz = t.wz - cz;
        const small = t.r2 < (dx * dx + dy * dy + dz * dz) * limit;
        if (small) {
          if (o.layers.mask) { t.mask = o.layers.mask; o.layers.mask = 0; }
        } else if (t.mask) {
          if (!o.layers.mask) o.layers.mask = t.mask;
          t.mask = 0;
        }
      }
    }
  };
}

/* ----------------------------------------------------------------------------
 * PLANAR REFLECTION CLIPPING
 * -------------------------------------------------------------------------- */

const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _corner = new THREE.Vector4();

/**
 * Moves the camera's near plane onto `worldPlane` (Lengyel's oblique near-plane clipping, the same
 * method three's Reflector uses). Unlike renderer.clippingPlanes it does not change any program.
 */
export function applyObliqueClip(camera, worldPlane) {
  const pm = camera.projectionMatrix;
  const e = pm.elements;
  _plane.copy(worldPlane).applyMatrix4(camera.matrixWorldInverse);
  _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
  _corner.x = (Math.sign(_clip.x) + e[8]) / e[0];
  _corner.y = (Math.sign(_clip.y) + e[9]) / e[5];
  _corner.z = -1;
  _corner.w = (1 + e[10]) / e[14];
  _clip.multiplyScalar(2 / _clip.dot(_corner));
  e[2] = _clip.x;
  e[6] = _clip.y;
  e[10] = _clip.z + 1;
  e[14] = _clip.w;
  camera.projectionMatrixInverse.copy(pm).invert();
}

/* ----------------------------------------------------------------------------
 * WORLD MATRICES
 * -------------------------------------------------------------------------- */

const _baseUpdate = THREE.Object3D.prototype.updateMatrixWorld;

function walk(o, force) {
  if (!o.visible) return;
  if (o.updateMatrixWorld !== _baseUpdate) { // skinned meshes, cameras: keep their own rules
    o.updateMatrixWorld(force);
    return;
  }
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) {
      if (o.parent === null) o.matrixWorld.copy(o.matrix);
      else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const c = o.children;
  for (let i = 0, l = c.length; i < l; i++) walk(c[i], force);
}

/**
 * Makes `scene.updateMatrixWorld()` skip hidden subtrees (about 2,400 of 2,700 nodes here are
 * culled monsters, bones and NPCs). A node is refreshed in the same frame it becomes visible.
 * `updateMatrixWorld(true)` still updates everything.
 */
export function updateVisibleMatrices(scene) {
  scene.updateMatrixWorld = function (force) {
    if (force) { _baseUpdate.call(this, true); return; }
    if (this.matrixAutoUpdate) this.updateMatrix();
    this.matrixWorld.copy(this.matrix);
    this.matrixWorldNeedsUpdate = false;
    for (let i = 0; i < this.children.length; i++) walk(this.children[i], false);
  };
}
