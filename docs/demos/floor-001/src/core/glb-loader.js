/**
 * Cached GLB Manifest & Lazy-Loaded GLTFLoader.
 * - Fetches `models/manifest.json` ONCE per session (no `cache: 'no-store'` spam!)
 * - Dynamically imports `GLTFLoader` ONLY when `manifest.enabled` actually contains `key`
 *   (0 bytes of GLTFLoader downloaded when `enabled: []` with esbuild `--splitting`!)
 */

import * as THREE from 'three';
import { disposeObject3D } from './disposable.js';

/** @type {Map<string, Promise<Set<string>>>} */
const _manifestCache = new Map();

/** @type {Promise<any> | null} */
let _gltfLoaderPromise = null;

/**
 * Fetch and cache `models/manifest.json` ONCE per session per URL.
 * Returns a `Set<string>` of enabled `.glb` filenames (empty Set if missing/invalid).
 *
 * @param {string} [url='./models/manifest.json']
 * @returns {Promise<Set<string>>}
 */
export function loadManifest(url = './models/manifest.json') {
  const existing = _manifestCache.get(url);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return new Set();
      const data = await res.json();
      return new Set(Array.isArray(data?.enabled) ? data.enabled : []);
    } catch {
      return new Set();
    }
  })();

  _manifestCache.set(url, promise);
  return promise;
}

/**
 * Clear cached manifest entries (for unit tests).
 */
export function resetManifestCache() {
  _manifestCache.clear();
}

/**
 * Lazily instantiate `GLTFLoader` only on demand.
 */
async function getGltfLoader() {
  if (!_gltfLoaderPromise) {
    _gltfLoaderPromise = import('three/examples/jsm/loaders/GLTFLoader.js').then(
      ({ GLTFLoader }) => new GLTFLoader()
    );
  }
  return _gltfLoaderPromise;
}

/**
 * Attempt to load a custom `.glb` model listed in `models/manifest.json`.
 * Returns `null` immediately (with 0 network requests for GLTFLoader) if `key` is not enabled.
 *
 * @param {string} key - Filename listed in `manifest.enabled`, e.g. `'player_swordsman.glb'`
 * @param {Object} [options]
 * @param {string} [options.basePath='./models/']
 * @param {string} [options.manifestUrl='./models/manifest.json']
 * @param {number} [options.targetHeight=0] - If > 0, uniformly scales model to this height and grounds `min.y` to `0`
 * @param {boolean} [options.castShadow=true]
 * @param {boolean} [options.receiveShadow=true]
 * @returns {Promise<{ scene: THREE.Group, gltf: any, dispose: () => void } | null>}
 */
export async function tryLoadCustomGlb(key, options = {}) {
  const {
    basePath = './models/',
    manifestUrl = './models/manifest.json',
    targetHeight = 0,
    castShadow = true,
    receiveShadow = true
  } = options;

  const enabled = await loadManifest(manifestUrl);
  if (!enabled.has(key)) {
    return null;
  }

  try {
    const loader = await getGltfLoader();
    const gltf = await loader.loadAsync(`${basePath}${key}`);
    /** @type {THREE.Group} */
    const model = gltf.scene;

    if (targetHeight > 0) {
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.01) {
        const s = targetHeight / size.y;
        model.scale.setScalar(s);
        model.position.y = -box.min.y * s;
      }
    }

    model.traverse((node) => {
      /** @type {any} */
      const mesh = node;
      if (mesh.isMesh) {
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
      }
    });

    return {
      scene: model,
      gltf,
      dispose: () => {
        disposeObject3D(model, { disposeTextures: true, removeFromParent: true });
      }
    };
  } catch {
    return null;
  }
}
