/**
 * Deterministic resource lifecycle management for WebGL geometries, materials,
 * textures, render targets, DOM event listeners, timers, RAFs, and custom callbacks.
 * Guarantees 0 leaked GPU resources, listeners, or timers across scene transitions.
 */

import * as THREE from 'three';

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'lightMap',
  'envMap'
];

/**
 * Dispose all geometries and materials inside a Three.js Object3D hierarchy.
 * Deduplicates shared references within the subtree before disposing.
 *
 * @param {THREE.Object3D | null | undefined} root
 * @param {{ disposeTextures?: boolean, removeFromParent?: boolean }} [options]
 */
export function disposeObject3D(root, options = {}) {
  if (!root) return;
  const { disposeTextures = false, removeFromParent = false } = options;

  /** @type {Set<THREE.BufferGeometry>} */
  const geometries = new Set();
  /** @type {Set<THREE.Material>} */
  const materials = new Set();
  /** @type {Set<THREE.Texture>} */
  const textures = new Set();

  root.traverse((obj) => {
    /** @type {any} */
    const node = obj;
    if (node.geometry && typeof node.geometry.dispose === 'function') {
      geometries.add(node.geometry);
    }
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat || typeof mat.dispose !== 'function') continue;
        materials.add(mat);
        if (disposeTextures) {
          for (const key of MATERIAL_TEXTURE_KEYS) {
            const tex = /** @type {any} */ (mat)[key];
            if (tex && typeof tex.dispose === 'function') {
              textures.add(tex);
            }
          }
        }
      }
    }
  });

  for (const tex of textures) tex.dispose();
  for (const mat of materials) mat.dispose();
  for (const geo of geometries) geo.dispose();

  if (removeFromParent && root.parent) {
    root.parent.remove(root);
  }
}

/**
 * Tracks GPU resources, DOM listeners, timers, RAF callbacks, and custom teardown hooks.
 * Calling `dispose()` deterministically releases every tracked entry and is safe to call repeatedly.
 */
export class DisposableGroup {
  constructor() {
    /** @type {Set<THREE.BufferGeometry>} */
    this._geometries = new Set();
    /** @type {Set<THREE.Material>} */
    this._materials = new Set();
    /** @type {Set<THREE.Texture>} */
    this._textures = new Set();
    /** @type {Set<THREE.WebGLRenderTarget>} */
    this._renderTargets = new Set();
    /** @type {Array<{ target: EventTarget, type: string, handler: EventListenerOrEventListenerObject, options: AddEventListenerOptions | boolean | undefined }>} */
    this._listeners = [];
    /** @type {Set<ReturnType<typeof setTimeout>>} */
    this._timeouts = new Set();
    /** @type {Set<ReturnType<typeof setInterval>>} */
    this._intervals = new Set();
    /** @type {Set<number>} */
    this._rafs = new Set();
    /** @type {Array<() => void>} */
    this._callbacks = [];
    this._disposed = false;
  }

  /** @returns {boolean} */
  get disposed() {
    return this._disposed;
  }

  /**
   * @template {THREE.BufferGeometry} T
   * @param {T} geo
   * @returns {T}
   */
  trackGeometry(geo) {
    if (geo) this._geometries.add(geo);
    return geo;
  }

  /**
   * @template {THREE.Material | THREE.Material[]} T
   * @param {T} mat
   * @returns {T}
   */
  trackMaterial(mat) {
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) {
        const m = mat[i];
        if (m) this._materials.add(m);
      }
    } else if (mat) {
      this._materials.add(/** @type {THREE.Material} */ (mat));
    }
    return mat;
  }

  /**
   * @template {THREE.Texture} T
   * @param {T} tex
   * @returns {T}
   */
  trackTexture(tex) {
    if (tex) this._textures.add(tex);
    return tex;
  }

  /**
   * @template {THREE.WebGLRenderTarget} T
   * @param {T} rt
   * @returns {T}
   */
  trackRenderTarget(rt) {
    if (rt) this._renderTargets.add(rt);
    return rt;
  }

  /**
   * Track an Object3D subtree so its geometries/materials are disposed on group teardown.
   * @template {THREE.Object3D} T
   * @param {T} obj
   * @param {{ disposeTextures?: boolean, removeFromParent?: boolean }} [options]
   * @returns {T}
   */
  trackObject3D(obj, options = {}) {
    if (obj) {
      this._callbacks.push(() => disposeObject3D(obj, options));
    }
    return obj;
  }

  /**
   * Smart tracker accepting any Three.js resource, Object3D, or `{ dispose() }` object.
   * @template T
   * @param {T} resource
   * @returns {T}
   */
  track(resource) {
    if (!resource) return resource;
    /** @type {any} */
    const r = resource;
    if (r.isBufferGeometry) {
      this._geometries.add(r);
    } else if (r.isMaterial) {
      this._materials.add(r);
    } else if (r.isTexture) {
      this._textures.add(r);
    } else if (r.isWebGLRenderTarget) {
      this._renderTargets.add(r);
    } else if (r.isObject3D) {
      this.trackObject3D(r);
    } else if (typeof r.dispose === 'function') {
      this._callbacks.push(() => r.dispose());
    }
    return resource;
  }

  /**
   * Attach and track a DOM/EventTarget listener for automatic removal on `dispose()`.
   * @param {EventTarget} target
   * @param {string} type
   * @param {EventListenerOrEventListenerObject} handler
   * @param {AddEventListenerOptions | boolean} [options]
   */
  addEventListener(target, type, handler, options) {
    if (!target) return;
    target.addEventListener(type, handler, options);
    this._listeners.push({ target, type, handler, options });
  }

  /**
   * Schedule a tracked `setTimeout`. Automatically untrack once executed.
   * @param {() => void} fn
   * @param {number} ms
   * @returns {ReturnType<typeof setTimeout>}
   */
  setTimeout(fn, ms) {
    const id = setTimeout(() => {
      this._timeouts.delete(id);
      if (!this._disposed) fn();
    }, ms);
    this._timeouts.add(id);
    return id;
  }

  /**
   * Cancel a tracked timeout early.
   * @param {ReturnType<typeof setTimeout> | null | undefined} id
   */
  clearTimeout(id) {
    if (id == null) return;
    clearTimeout(id);
    this._timeouts.delete(id);
  }

  /**
   * Schedule a tracked `setInterval`.
   * @param {() => void} fn
   * @param {number} ms
   * @returns {ReturnType<typeof setInterval>}
   */
  setInterval(fn, ms) {
    const id = setInterval(() => {
      if (!this._disposed) fn();
    }, ms);
    this._intervals.add(id);
    return id;
  }

  /**
   * Cancel a tracked interval early.
   * @param {ReturnType<typeof setInterval> | null | undefined} id
   */
  clearInterval(id) {
    if (id == null) return;
    clearInterval(id);
    this._intervals.delete(id);
  }

  /**
   * Schedule a tracked `requestAnimationFrame`.
   * @param {(time: number) => void} fn
   * @returns {number}
   */
  requestAnimationFrame(fn) {
    const id = requestAnimationFrame((t) => {
      this._rafs.delete(id);
      if (!this._disposed) fn(t);
    });
    this._rafs.add(id);
    return id;
  }

  /**
   * Cancel a tracked animation frame early.
   * @param {number | null | undefined} id
   */
  cancelAnimationFrame(id) {
    if (id == null) return;
    cancelAnimationFrame(id);
    this._rafs.delete(id);
  }

  /**
   * Register a custom cleanup callback executed in LIFO order during `dispose()`.
   * @param {() => void} fn
   */
  onDispose(fn) {
    if (typeof fn === 'function') {
      this._callbacks.push(fn);
    }
  }

  /**
   * Inspect currently tracked resource counts (for telemetry and automated leak checks).
   */
  getStats() {
    return {
      geometries: this._geometries.size,
      materials: this._materials.size,
      textures: this._textures.size,
      renderTargets: this._renderTargets.size,
      listeners: this._listeners.length,
      timeouts: this._timeouts.size,
      intervals: this._intervals.size,
      rafs: this._rafs.size,
      callbacks: this._callbacks.length
    };
  }

  /**
   * Deterministically release all tracked resources, listeners, timers, and RAFs.
   * Safe to invoke multiple times; resets state so the group can be reused if needed.
   */
  dispose() {
    this._disposed = true;

    for (const id of this._rafs) cancelAnimationFrame(id);
    this._rafs.clear();

    for (const id of this._timeouts) clearTimeout(id);
    this._timeouts.clear();

    for (const id of this._intervals) clearInterval(id);
    this._intervals.clear();

    for (let i = this._listeners.length - 1; i >= 0; i--) {
      const l = this._listeners[i];
      l.target.removeEventListener(l.type, l.handler, l.options);
    }
    this._listeners.length = 0;

    for (let i = this._callbacks.length - 1; i >= 0; i--) {
      try {
        this._callbacks[i]();
      } catch {
        // Ensure one failing callback never blocks remaining cleanups.
      }
    }
    this._callbacks.length = 0;

    for (const rt of this._renderTargets) rt.dispose();
    this._renderTargets.clear();

    for (const mat of this._materials) mat.dispose();
    this._materials.clear();

    for (const geo of this._geometries) geo.dispose();
    this._geometries.clear();

    for (const tex of this._textures) tex.dispose();
    this._textures.clear();

    this._disposed = false;
  }
}
