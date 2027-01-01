// 紋理陣列：把一組「顏色＋法線」WebP 併成兩張 2D array texture，全部建築與道具共用一個材質、一次繪製。
// ai_assisted: true
import * as THREE from 'three';
import { readBytes } from './files.js';
import { LITE } from '../phone-lite.js';

const CACHE_NAME = 'f015-tex-bc-v1';
const CACHE_VER = 'v1';
const MAGIC = 0x46313554; // 'F15T'
const FORMAT_VERSION = 1;
const LAYER_TTL_MS = LITE ? 30_000 : 60_000;
/** Only the 11 layers shared between world-ground.js and disc/index.js need post-settlement RAM retention. */
const SHARED_GROUND_LAYERS = new Set([
  'grass_turf', 'grass_dry', 'dirt_path', 'cobble_rough', 'flagstone',
  'heath', 'bark', 'wood_weathered', 'rubble_wall', 'cliff_pale', 'seaweed_mud'
]);

/** In-memory promise cache per (base, name, px, bc) so world-ground.js and disc/index.js share the 11 ground layers. */
const _layerCache = new Map();
const _evictTimers = new Map();
let _cacheHandlePromise = null;

function openPersistentCache() {
  if (_cacheHandlePromise !== null) return _cacheHandlePromise;
  if (typeof globalThis.caches?.open !== 'function') {
    _cacheHandlePromise = Promise.resolve(null);
    return _cacheHandlePromise;
  }
  _cacheHandlePromise = globalThis.caches.open(CACHE_NAME).catch(() => null);
  return _cacheHandlePromise;
}

function makeCacheUrl(base, name, px, bc) {
  try {
    const u = new URL(`__f015_tex_cache/${CACHE_VER}/${px}/${bc ? 'bc' : 'rgba'}/${name}.bin`, base);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.href;
  } catch {
    return null;
  }
}

export function packLayerMips(ma, mn, px, bc) {
  const levels = ma.length;
  let payloadBytes = 0;
  for (let l = 0; l < levels; l++) payloadBytes += ma[l].byteLength + mn[l].byteLength;
  const headerBytes = 16 + levels * 8;
  const out = new Uint8Array(headerBytes + payloadBytes);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, FORMAT_VERSION, true);
  dv.setUint32(8, levels, true);
  dv.setUint32(12, (bc ? 1 : 0) | (px << 1), true);
  let off = headerBytes;
  for (let l = 0; l < levels; l++) {
    dv.setUint32(16 + l * 8, ma[l].byteLength, true);
    dv.setUint32(20 + l * 8, mn[l].byteLength, true);
    out.set(ma[l], off); off += ma[l].byteLength;
    out.set(mn[l], off); off += mn[l].byteLength;
  }
  return out;
}

export function unpackLayerMips(buf, px, bc) {
  if (!buf || buf.byteLength < 16) return null;
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) return null;
  if (dv.getUint32(4, true) !== FORMAT_VERSION) return null;
  const levels = dv.getUint32(8, true);
  const flags = dv.getUint32(12, true);
  if (flags !== ((bc ? 1 : 0) | (px << 1))) return null;
  const expectedLevels = bc ? (Math.round(Math.log2(px)) + 1) : 1;
  if (levels !== expectedLevels || levels < 1 || levels > 16) return null;
  const headerBytes = 16 + levels * 8;
  if (buf.byteLength < headerBytes) return null;
  const ma = new Array(levels), mn = new Array(levels);
  let off = headerBytes;
  for (let l = 0; l < levels; l++) {
    const la = dv.getUint32(16 + l * 8, true);
    const ln = dv.getUint32(20 + l * 8, true);
    if (off + la + ln > buf.byteLength) return null;
    ma[l] = new Uint8Array(buf, off, la); off += la;
    mn[l] = new Uint8Array(buf, off, ln); off += ln;
  }
  if (off !== buf.byteLength) return null;
  return { ma, mn };
}

async function readCachedLayer(cacheUrl, px, bc) {
  if (!cacheUrl) return null;
  try {
    const cache = await openPersistentCache();
    if (!cache) return null;
    const res = await cache.match(cacheUrl);
    if (!res) return null;
    const buf = await res.arrayBuffer();
    return unpackLayerMips(buf, px, bc);
  } catch {
    return null;
  }
}

function writeCachedLayer(cacheUrl, px, bc, layer) {
  if (!cacheUrl) return;
  let packed;
  try {
    // Pack synchronously before any caller releases layer.ma / layer.mn buffers.
    packed = packLayerMips(layer.ma, layer.mn, px, bc);
  } catch {
    return;
  }
  openPersistentCache().then((cache) => {
    if (!cache) return;
    return cache.put(cacheUrl, new Response(packed, {
      headers: { 'Content-Type': 'application/octet-stream' }
    }));
  }).catch(() => {
    // Graceful fallback when storage is unavailable or quota-exceeded.
  });
}

function scheduleEvict(key, promise, keepShared) {
  if (!keepShared) {
    if (_layerCache.get(key) === promise) _layerCache.delete(key);
    return;
  }
  const prev = _evictTimers.get(key);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    _evictTimers.delete(key);
    if (_layerCache.get(key) === promise) _layerCache.delete(key);
  }, LAYER_TTL_MS);
  timer.unref?.();
  _evictTimers.set(key, timer);
}

export function clearLayerCache() {
  for (const timer of _evictTimers.values()) clearTimeout(timer);
  _evictTimers.clear();
  _layerCache.clear();
}

export const clearTextureLayerCache = clearLayerCache;

/** 讀好一組「顏色＋法線」再交給執行緒解碼，內容直接轉移，不複製 */
export const sendLayer = async (worker, job, base, name) => { const [a, n] = await Promise.all(['a', 'n'].map((k) => readBytes(new URL(`${name}_${k}.webp`, base)))); worker.postMessage({ ...job, a, n }, [a, n]); };

export async function loadTextureArray({ renderer, base, names, size = 1024, onProgress = null, anisotropy = 8, threads = 4 }) {
  const ext = renderer.extensions, bc = !!(ext.has('WEBGL_compressed_texture_s3tc') && ext.has('WEBGL_compressed_texture_s3tc_srgb') && ext.has('EXT_texture_compression_rgtc'));
  const px = LITE ? 256 : bc ? size : Math.min(size, 512), n = names.length;
  const workerCap = Math.max(1, Math.min(LITE ? 2 : threads, (navigator.hardwareConcurrency || 4) - 2));

  const promises = new Array(n);
  const sharedFlags = new Uint8Array(n);
  const toLoad = [];
  for (let i = 0; i < n; i++) {
    const name = names[i];
    const isShared = SHARED_GROUND_LAYERS.has(name);
    sharedFlags[i] = isShared ? 1 : 0;
    const key = `${base}|${name}|${px}|${bc ? 1 : 0}`;
    let p = _layerCache.get(key);
    if (!p) {
      let resolve, reject;
      p = new Promise((res, rej) => { resolve = res; reject = rej; });
      // Attach no-op handler so rejection is handled via promises array without unhandledRejection warnings.
      p.catch(() => {});
      _layerCache.set(key, p);
      toLoad.push({ key, name, isShared, cacheUrl: makeCacheUrl(base, name, px, bc), promise: p, resolve, reject });
    }
    promises[i] = p;
  }

  let done = 0;
  if (onProgress) {
    for (let i = 0; i < n; i++) {
      promises[i].then(() => { done++; onProgress(done / n); }, () => {});
    }
  }

  if (toLoad.length > 0) {
    const toEncode = [];
    await Promise.all(toLoad.map(async (entry) => {
      const cached = await readCachedLayer(entry.cacheUrl, px, bc);
      if (cached) {
        entry.resolve(cached);
        scheduleEvict(entry.key, entry.promise, entry.isShared);
      } else {
        toEncode.push(entry);
      }
    }));

    if (toEncode.length > 0) {
      // 檔案讀好就排進各執行緒的佇列，主執行緒忙著建場景或編譯著色器時，已排入的壓縮仍會繼續
      const pool = Array.from({ length: Math.min(workerCap, toEncode.length) }, () => new Worker(new URL('./tex-worker.js', import.meta.url), { type: 'module' }));
      const settled = new Uint8Array(toEncode.length);
      const failAll = (err) => {
        for (let idx = 0; idx < toEncode.length; idx++) {
          if (settled[idx]) continue;
          settled[idx] = 1;
          const entry = toEncode[idx];
          if (_layerCache.get(entry.key) === entry.promise) _layerCache.delete(entry.key);
          entry.reject(err);
        }
      };
      try {
        await new Promise((resolve, reject) => {
          let left = toEncode.length;
          let failed = false;
          const onFail = (err) => {
            if (failed) return;
            failed = true;
            failAll(err);
            reject(err);
          };
          for (const w of pool) {
            w.onerror = (e) => onFail(new Error(e.message || 'texture worker failed'));
            w.onmessage = ({ data }) => {
              if (data.err) { onFail(new Error(data.err)); return; }
              const idx = data.id;
              if (settled[idx]) return;
              settled[idx] = 1;
              const entry = toEncode[idx];
              const layer = { ma: data.ma, mn: data.mn };
              writeCachedLayer(entry.cacheUrl, px, bc, layer);
              entry.resolve(layer);
              scheduleEvict(entry.key, entry.promise, entry.isShared);
              if (--left === 0) resolve();
            };
          }
          toEncode.forEach((entry, idx) => sendLayer(pool[idx % pool.length], { id: idx, size: px, bc }, base, entry.name).catch(onFail));
        });
      } finally {
        for (const w of pool) w.terminate();
      }
    }
  }

  const out = await Promise.all(promises);
  const build = (key, format, colorSpace) => {
    const levels = out[0][key].length, mips = [];
    for (let l = 0; l < levels; l++) {
      const len = out[0][key][l].length, d = new Uint8Array(len * n), s = Math.max(1, px >> l);
      for (let i = 0; i < n; i++) {
        d.set(out[i][key][l], len * i);
        if (!sharedFlags[i]) out[i][key][l] = null;
      }
      mips.push({ data: d, width: s, height: s });
    }
    let t;
    if (bc) { t = new THREE.CompressedArrayTexture(mips, px, px, n, format, THREE.UnsignedByteType); }
    else { t = new THREE.DataArrayTexture(mips[0].data, px, px, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true; }
    t.colorSpace = colorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  const albedo = build('ma', THREE.RGBA_S3TC_DXT5_Format, THREE.SRGBColorSpace), normal = build('mn', THREE.RED_GREEN_RGTC2_Format, THREE.NoColorSpace);
  albedo.name = 'disc-albedo-rough'; normal.name = 'disc-normal'; return { albedo, normal, compressed: bc, size: px, count: n };
}
