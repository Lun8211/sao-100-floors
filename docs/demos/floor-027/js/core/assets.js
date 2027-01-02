// Model loading for Floor 27.
// - Protagonist: docs/shared/models/players/hero_kirito.glb (+ _low.glb) via shared rig loader.
// - Floor models: docs/demos/floor-027/models/MANIFEST.json (written by the models worker).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader, loadModelFromUrl } from '../../../../shared/models/rig-loader.js';
import { loadKiritoAvatar } from '../../../../shared/avatar/kirito-rig.js';
import { getTerrainHeight } from './zones.js';

const SHARED_PLAYERS = new URL('../../../../shared/models/players/', import.meta.url);
const MODELS_BASE = new URL('../../models/', import.meta.url);

export const MANIFEST_URL = new URL('MANIFEST.json', MODELS_BASE).href;

export const HERO_SPEC = Object.freeze({
  id: 'hero_kirito',
  fullUrl: new URL('hero_kirito.glb', SHARED_PLAYERS).href,
  lowUrl: new URL('hero_kirito_low.glb', SHARED_PLAYERS).href,
  height: 1.74,
});

// Existing CC BY 4.0 models already in docs/demos/floor-027/models/ (vinish.dev).
export const BUILTIN_MODELS = Object.freeze({
  watchtower: { file: 'vinish-watchtower.glb', landmark: 'watchtower' },
  bridge:     { file: 'vinish-arched-garden-bridge.glb', landmark: 'bridge0' },
  pavilion:   { file: 'vinish-temple-bell-pavilion.glb', landmark: 'plazaBell' },
});

function prep(obj, castShadow = true) {
  obj.traverse(c => {
    if (c.isMesh) {
      c.castShadow = castShadow;
      c.receiveShadow = true;
    }
  });
  return obj;
}

function disposeObject(obj) {
  if (!obj) return;
  obj.traverse(c => {
    if (c.isMesh) {
      c.geometry?.dispose?.();
    }
  });
}

function loadGltf(url) {
  const loader = getSmartGltfLoader();
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

/**
 * Load hero_kirito. On lowPower/phone loads ONLY _low.glb to stay well inside mobile budgets.
 * On desktop loads full + low and allows switching LOD by camera distance.
 */
export async function loadHero({ lowPower = false } = {}) {
  // The generic loader returns native 46-bone models without an animation controller.
  const loadAnimatedHero = async (playerUrl) => {
    const avatar = await loadKiritoAvatar({
      playerUrl,
      targetHeight: HERO_SPEC.height,
      role: 'player',
      form: 'relaxed',
      weaponPreset: null,
      offhandPreset: null,
      enableFallback: false,
      frustumCulled: false,
    });
    if (!avatar) return null;
    const clips = new Set(avatar.animations.map(clip => clip.name));
    const missing = ['Idle', 'Walk', 'Run', 'Slash1', 'SkillHorizontal', 'Parry', 'DodgeStep'].filter(name => !clips.has(name));
    if (missing.length) {
      avatar.dispose();
      throw new Error('[floor027] hero_kirito animations missing: ' + missing.join(', '));
    }
    return avatar;
  };
  const lowRes = await loadAnimatedHero(HERO_SPEC.lowUrl);
  // Gold texture budget: the full hero's 2K maps cost ~48 MB (RGBA8 + mips); the 11.5k-tri
  // hero_kirito_low keeps the same silhouette and 512px maps, so it is the hero on every device.
  const fullRes = null;
  const pick = (res) => res?.group ?? res?.scene ?? res?.root ?? res?.model ?? (res?.isObject3D ? res : null);
  const low = pick(lowRes);
  const full = pick(fullRes);
  if (!full && !low) {
    console.error('[floor027] hero_kirito / hero_kirito_low failed to load');
    return null;
  }

  const group = new THREE.Group();
  group.name = HERO_SPEC.id;
  if (full) { full.name = 'hero_full'; prep(full, true); group.add(full); }
  if (low)  { low.name = 'hero_low'; prep(low, !lowPower); group.add(low); }

  let useLow = lowPower || !full;
  const apply = () => {
    if (full) full.visible = !useLow;
    if (low) low.visible = useLow || !full;
  };
  apply();

  return {
    group,
    full,
    low,
    update(dt, pose = {}) {
      const active = useLow ? lowRes : (fullRes || lowRes);
      const nextPose = { ...pose, dt };
      if (typeof active?.updatePose === 'function') active.updatePose(nextPose);
    },
    get animated() {
      const active = useLow ? lowRes : (fullRes || lowRes);
      return typeof active?.updatePose === 'function';
    },
    getState() {
      const active = useLow ? lowRes : (fullRes || lowRes);
      return active?.getState?.() ?? null;
    },
    setLod(preferLow) {
      if (lowPower) return;
      const next = (preferLow === true || preferLow === 'low') && !!low;
      if (next !== useLow) { useLow = next; apply(); }
    },
  };
}

function normaliseManifest(raw) {
  const list = Array.isArray(raw) ? raw : (raw?.models ?? raw?.assets ?? []);
  return list.filter(Boolean).map(e => ({
    id: e.id ?? e.name ?? e.file,
    file: e.file ?? e.path ?? e.url,
    // MANIFEST.json stores metadata under "low" and the filename under "low_file".
    lowFile: e.low_file ?? (typeof e.low === 'string' ? e.low : null) ?? e.low_detail ?? null,
    scale: e.scale ?? 1,
    offset: e.offset ?? [0, 0, 0],
    rotation: e.rotation ?? [0, 0, 0],
    upAxis: e.upAxis ?? e.up ?? 'Y',
    collide: e.collide ?? false,
    placements: Array.isArray(e.placements) ? e.placements : [],
    landmark: e.landmark ?? null,
    placeholder: e.placeholder ?? null,
  }));
}

async function fetchManifest() {
  const res = await fetch(MANIFEST_URL, { cache: 'no-cache' });
  if (res.status === 404) return { missing: true, entries: [] };
  if (!res.ok) throw new Error('MANIFEST.json HTTP ' + res.status);
  const type = res.headers.get('content-type') || '';
  const text = await res.text();
  if (/text\/html/i.test(type) || /^\s*</.test(text)) return { missing: true, entries: [] };
  return { missing: false, entries: normaliseManifest(JSON.parse(text)) };
}

function resolveModelUrl(file) {
  if (/^(https?:)?\/\//.test(file) || file.startsWith('/')) return file;
  const clean = file.replace(/^\.?\//, '').replace(/^models\//, '');
  return new URL(clean, MODELS_BASE).href;
}

function applyTransform(obj, entry, placement = {}) {
  const s = placement.scale ?? entry.scale ?? 1;
  if (Array.isArray(s)) obj.scale.set(s[0], s[1], s[2]); else obj.scale.setScalar(s);
  const r = placement.rotation ?? entry.rotation ?? [0, 0, 0];
  obj.rotation.set(r[0] || 0, r[1] || 0, r[2] || 0);
  if ((placement.upAxis ?? entry.upAxis) === '-Z') obj.rotateX(Math.PI / 2);
  const p = placement.position ?? [placement.x ?? 0, placement.y ?? 0, placement.z ?? 0];
  const off = placement.offset ?? entry.offset ?? [0, 0, 0];
  const y = placement.y ?? p[1];
  const ground = placement.ground !== false;
  obj.position.set(p[0] + (off[0] || 0), (ground && placement.y == null ? getTerrainHeight(p[0], p[2]) : (y || 0)) + (off[1] || 0), p[2] + (off[2] || 0));
}

/**
 * Load floor models from MANIFEST.json (using _low.glb automatically on lowPower/phone).
 * Skips loading unplaced manifest entries that are not landmarks so unused textures never bloat VRAM.
 * Always loads the 3 built-in vinish landmark GLBs when the manifest does not override them.
 */
export async function loadFloorModels({ scene, collision, onPlaced, lowPower = false, lodIds = [] } = {}) {
  const result = { manifestFound: false, loaded: {}, placed: [], missing: [], entries: [] };
  const mf = await fetchManifest();
  result.manifestFound = !mf.missing;
  const entries = mf.entries.slice();
  const hasId = new Set(entries.map(e => e.id));
  const LANDMARK_IDS = new Set(['watchtower027', 'thermometry027', 'dragon_pillar027', 'boss_pantong027']);
  for (const [id, v] of Object.entries(BUILTIN_MODELS)) {
    // Skip built-in vinish watchtower if watchtower027 is in MANIFEST.json
    if (id === 'watchtower' && hasId.has('watchtower027')) continue;
    if (!hasId.has(id)) {
      entries.push({ id, file: v.file, lowFile: null, scale: 1, offset: [0, 0, 0], rotation: [0, 0, 0], upAxis: 'Y', collide: false, placements: [], landmark: v.landmark ?? null });
    }
  }
  result.entries = entries;

  for (const entry of entries) {
    const isNeeded = entry.placements.length > 0 || !!entry.landmark || LANDMARK_IDS.has(entry.id);
    if (!isNeeded) continue;
    const useLow = lowPower || lodIds.includes(entry.id);
    const chosenFile = (useLow && entry.lowFile) ? entry.lowFile : entry.file;
    let gltf;
    try {
      gltf = await loadGltf(resolveModelUrl(chosenFile));
    } catch (err) {
      console.error('[floor027] floor model failed to load', entry.id, chosenFile, err);
      result.missing.push(entry.id);
      continue;
    }
    const template = prep(gltf.scene, !lowPower);
    result.loaded[entry.id] = template;
    for (const placement of entry.placements) {
      const obj = template.clone(true);
      applyTransform(obj, entry, placement);
      obj.name = placement.name ?? entry.id;
      obj.userData.manifestId = entry.id;
      scene.add(obj);
      result.placed.push(obj);
      if (collision && (placement.collide ?? entry.collide)) {
        const bb = new THREE.Box3().setFromObject(obj);
        if (!bb.isEmpty()) collision.addBox('glb:' + obj.name + ':' + result.placed.length, (bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2, (bb.max.x - bb.min.x) / 2, (bb.max.z - bb.min.z) / 2, bb.min.y, bb.max.y - bb.min.y);
      }
      onPlaced?.(obj, entry, placement);
    }
  }
  return result;
}

/** Swap a procedural landmark for a loaded model, removing & disposing the replaced procedural mesh. */
export function replaceLandmark(landmark, template, { scale = 1, rotationY = 0 } = {}) {
  if (!landmark || !template) return null;
  const obj = template.clone(true);
  obj.position.copy(landmark.position);
  obj.rotation.y = landmark.rotation.y + rotationY;
  obj.scale.setScalar(scale);
  const parent = landmark.parent;
  if (parent) {
    parent.add(obj);
    parent.remove(landmark);
  }
  disposeObject(landmark);
  return obj;
}

export function countObjectTris(obj) {
  let tris = 0;
  if (!obj) return 0;
  obj.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
  });
  return tris;
}

function geometryTris(geo) {
  if (!geo || !geo.attributes?.position) return 0;
  return geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
}

function heapPush(heap, item) {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].cost <= heap[i].cost) break;
    const tmp = heap[p]; heap[p] = heap[i]; heap[i] = tmp;
    i = p;
  }
}

function heapPop(heap) {
  if (!heap.length) return null;
  const top = heap[0];
  const last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let s = i;
      if (l < heap.length && heap[l].cost < heap[s].cost) s = l;
      if (r < heap.length && heap[r].cost < heap[s].cost) s = r;
      if (s === i) break;
      const tmp = heap[s]; heap[s] = heap[i]; heap[i] = tmp;
      i = s;
    }
  }
  return top;
}

function addQuadric(q, o, a, b, c, d, w) {
  q[o] += w * a * a; q[o + 1] += w * a * b; q[o + 2] += w * a * c; q[o + 3] += w * a * d;
  q[o + 4] += w * b * b; q[o + 5] += w * b * c; q[o + 6] += w * b * d;
  q[o + 7] += w * c * c; q[o + 8] += w * c * d;
  q[o + 9] += w * d * d;
}

function quadricError(q, o, x, y, z) {
  return q[o] * x * x + 2 * q[o + 1] * x * y + 2 * q[o + 2] * x * z + 2 * q[o + 3] * x
    + q[o + 4] * y * y + 2 * q[o + 5] * y * z + 2 * q[o + 6] * y
    + q[o + 7] * z * z + 2 * q[o + 8] * z
    + q[o + 9];
}

function solveQuadric(q, o, fallback) {
  const a11 = q[o], a12 = q[o + 1], a13 = q[o + 2];
  const a22 = q[o + 4], a23 = q[o + 5], a33 = q[o + 7];
  const b1 = -q[o + 3], b2 = -q[o + 6], b3 = -q[o + 8];
  const det = a11 * (a22 * a33 - a23 * a23) - a12 * (a12 * a33 - a23 * a13) + a13 * (a12 * a23 - a22 * a13);
  if (Math.abs(det) < 1e-10) return fallback;
  const inv = 1 / det;
  const x = inv * (b1 * (a22 * a33 - a23 * a23) - a12 * (b2 * a33 - a23 * b3) + a13 * (b2 * a23 - a22 * b3));
  const y = inv * (a11 * (b2 * a33 - a23 * b3) - b1 * (a12 * a33 - a23 * a13) + a13 * (a12 * b3 - b2 * a13));
  const z = inv * (a11 * (a22 * b3 - b2 * a23) - a12 * (a12 * b3 - b2 * a13) + b1 * (a12 * a23 - a22 * a13));
  if (![x, y, z].every(Number.isFinite)) return fallback;
  return [x, y, z];
}

/**
 * Garland-Heckbert quadric simplify. Keeps character silhouettes and UVs far
 * better than vertex clustering, so shared NPC GLBs stay readable inside Gold budgets.
 */
export function simplifyGeometryQEM(geometry, targetTris) {
  if (!geometry?.attributes?.position) return geometry;
  const srcPos = geometry.attributes.position;
  const srcUv = geometry.attributes.uv;
  const srcIndex = geometry.index;
  const srcTris = srcIndex ? srcIndex.count / 3 : srcPos.count / 3;
  if (srcTris <= targetTris) return geometry;

  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const span = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z, 1e-4);
  const weld = span * 2e-5;
  const weldMap = new Map();
  const remap = new Int32Array(srcPos.count);
  const vx = [], vy = [], vz = [], vu = [], vv = [];
  const srcSkinI = geometry.attributes.skinIndex;
  const srcSkinW = geometry.attributes.skinWeight;
  const rep = []; // original vertex kept for each welded id, so skin weights survive
  for (let i = 0; i < srcPos.count; i++) {
    const x = srcPos.getX(i), y = srcPos.getY(i), z = srcPos.getZ(i);
    const key = Math.round(x / weld) + ',' + Math.round(y / weld) + ',' + Math.round(z / weld);
    let id = weldMap.get(key);
    if (id == null) {
      id = vx.length;
      weldMap.set(key, id);
      vx.push(x); vy.push(y); vz.push(z);
      vu.push(srcUv ? srcUv.getX(i) : 0);
      vv.push(srcUv ? srcUv.getY(i) : 0);
      rep.push(i);
    }
    remap[i] = id;
  }

  const faces = [];
  const rawTris = srcIndex ? srcIndex.count / 3 : srcPos.count / 3;
  for (let t = 0; t < rawTris; t++) {
    const ia = srcIndex ? srcIndex.getX(t * 3) : t * 3;
    const ib = srcIndex ? srcIndex.getX(t * 3 + 1) : t * 3 + 1;
    const ic = srcIndex ? srcIndex.getX(t * 3 + 2) : t * 3 + 2;
    const a = remap[ia], b = remap[ib], c = remap[ic];
    if (a === b || b === c || a === c) continue;
    faces.push(a, b, c);
  }

  const vCount = vx.length;
  let liveFaces = faces.length / 3;
  if (liveFaces <= targetTris || vCount < 4) return geometry;

  const deadV = new Uint8Array(vCount);
  const deadF = new Uint8Array(liveFaces);
  const quadrics = new Float64Array(vCount * 10);
  const vertFaces = Array.from({ length: vCount }, () => []);
  const edgeUse = new Map();
  const edgeKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a);

  const addFaceQuadric = (fi) => {
    const a = faces[fi * 3], b = faces[fi * 3 + 1], c = faces[fi * 3 + 2];
    const abx = vx[b] - vx[a], aby = vy[b] - vy[a], abz = vz[b] - vz[a];
    const acx = vx[c] - vx[a], acy = vy[c] - vy[a], acz = vz[c] - vz[a];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-12) return;
    nx /= nl; ny /= nl; nz /= nl;
    const d = -(nx * vx[a] + ny * vy[a] + nz * vz[a]);
    const area = nl * 0.5;
    addQuadric(quadrics, a * 10, nx, ny, nz, d, area);
    addQuadric(quadrics, b * 10, nx, ny, nz, d, area);
    addQuadric(quadrics, c * 10, nx, ny, nz, d, area);
  };

  for (let fi = 0; fi < liveFaces; fi++) {
    const a = faces[fi * 3], b = faces[fi * 3 + 1], c = faces[fi * 3 + 2];
    vertFaces[a].push(fi); vertFaces[b].push(fi); vertFaces[c].push(fi);
    addFaceQuadric(fi);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = edgeKey(u, v);
      edgeUse.set(k, (edgeUse.get(k) || 0) + 1);
    }
  }

  for (const [k, n] of edgeUse) {
    if (n !== 1) continue;
    const [sa, sb] = k.split(':');
    const a = Number(sa), b = Number(sb);
    let ex = vx[b] - vx[a], ey = vy[b] - vy[a], ez = vz[b] - vz[a];
    const el = Math.hypot(ex, ey, ez) || 1;
    ex /= el; ey /= el; ez /= el;
    let px = ey, py = -ex, pz = 0;
    if (Math.hypot(px, py, pz) < 1e-5) { px = 0; py = ez; pz = -ey; }
    const pl = Math.hypot(px, py, pz) || 1;
    px /= pl; py /= pl; pz /= pl;
    const d = -(px * vx[a] + py * vy[a] + pz * vz[a]);
    addQuadric(quadrics, a * 10, px, py, pz, d, 80);
    addQuadric(quadrics, b * 10, px, py, pz, d, 80);
  }

  const heap = [];
  const stamp = new Uint32Array(vCount);
  let stampNow = 1;
  const consider = (a, b) => {
    if (a === b || deadV[a] || deadV[b]) return;
    const q = new Float64Array(10);
    for (let i = 0; i < 10; i++) q[i] = quadrics[a * 10 + i] + quadrics[b * 10 + i];
    const mid = [(vx[a] + vx[b]) * 0.5, (vy[a] + vy[b]) * 0.5, (vz[a] + vz[b]) * 0.5];
    const p = solveQuadric(q, 0, mid);
    const cost = Math.max(0, quadricError(q, 0, p[0], p[1], p[2]));
    heapPush(heap, { a, b, cost, p, sa: stamp[a], sb: stamp[b] });
  };

  const seen = new Set();
  for (let fi = 0; fi < liveFaces; fi++) {
    const a = faces[fi * 3], b = faces[fi * 3 + 1], c = faces[fi * 3 + 2];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = edgeKey(u, v);
      if (seen.has(k)) continue;
      seen.add(k);
      consider(u, v);
    }
  }

  const collapse = (keep, drop, p) => {
    vx[keep] = p[0]; vy[keep] = p[1]; vz[keep] = p[2];
    // Keep the surviving vertex UV so atlas islands do not smear across seams.
    for (let i = 0; i < 10; i++) quadrics[keep * 10 + i] += quadrics[drop * 10 + i];
    deadV[drop] = 1;
    stamp[keep] = ++stampNow;
    stamp[drop] = stampNow;
    const affected = vertFaces[drop].concat(vertFaces[keep]);
    const nextKeep = [];
    for (const fi of affected) {
      if (deadF[fi]) continue;
      let a = faces[fi * 3], b = faces[fi * 3 + 1], c = faces[fi * 3 + 2];
      if (a === drop) a = keep;
      if (b === drop) b = keep;
      if (c === drop) c = keep;
      if (a === b || b === c || a === c) {
        deadF[fi] = 1;
        liveFaces--;
        continue;
      }
      faces[fi * 3] = a; faces[fi * 3 + 1] = b; faces[fi * 3 + 2] = c;
      nextKeep.push(fi);
    }
    vertFaces[keep] = nextKeep;
    vertFaces[drop] = [];
    const neigh = new Set();
    for (const fi of nextKeep) {
      neigh.add(faces[fi * 3]); neigh.add(faces[fi * 3 + 1]); neigh.add(faces[fi * 3 + 2]);
    }
    neigh.delete(keep);
    for (const n of neigh) consider(keep, n);
  };

  let guard = 0;
  const maxGuard = Math.max(1000, (faces.length / 3) * 4);
  while (liveFaces > targetTris && heap.length && guard++ < maxGuard) {
    const item = heapPop(heap);
    if (!item) break;
    if (deadV[item.a] || deadV[item.b]) continue;
    if (item.sa !== stamp[item.a] || item.sb !== stamp[item.b]) continue;
    collapse(item.a, item.b, item.p);
  }

  if (liveFaces > targetTris * 1.35) return clusterDecimateGeometry(geometry, targetTris);

  const used = new Int32Array(vCount);
  used.fill(-1);
  const outP = [], outU = [], outI = [];
  const outSI = [], outSW = [];
  const keepSkin = !!(srcSkinI && srcSkinW);
  let next = 0;
  for (let fi = 0; fi < faces.length / 3; fi++) {
    if (deadF[fi]) continue;
    for (let k = 0; k < 3; k++) {
      const id = faces[fi * 3 + k];
      if (used[id] < 0) {
        used[id] = next++;
        outP.push(vx[id], vy[id], vz[id]);
        outU.push(vu[id], vv[id]);
        if (keepSkin) {
          const oi = rep[id];
          outSI.push(srcSkinI.getX(oi), srcSkinI.getY(oi), srcSkinI.getZ(oi), srcSkinI.getW(oi));
          outSW.push(srcSkinW.getX(oi), srcSkinW.getY(oi), srcSkinW.getZ(oi), srcSkinW.getW(oi));
        }
      }
      outI.push(used[id]);
    }
  }
  if (outI.length < 9) return clusterDecimateGeometry(geometry, targetTris);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(outU, 2));
  if (keepSkin) {
    // Normalize surviving weights so vertex skinning never shrinks or explodes.
    for (let i = 0; i < outSW.length; i += 4) {
      const s = outSW[i] + outSW[i + 1] + outSW[i + 2] + outSW[i + 3];
      if (s > 1e-6) {
        const inv = 1 / s;
        outSW[i] *= inv; outSW[i + 1] *= inv; outSW[i + 2] *= inv; outSW[i + 3] *= inv;
      } else {
        outSW[i] = 1;
      }
    }
    out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outSI, 4));
    out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outSW, 4));
  }
  out.setIndex(outI);
  out.computeVertexNormals();
  return out;
}

/** Vertex-cluster a BufferGeometry down toward targetTris. Keeps UVs so PBR maps stay aligned. */
export function clusterDecimateGeometry(geometry, targetTris) {
  if (!geometry?.attributes?.position) return geometry;
  const src = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = src.attributes.position;
  const nrm = src.attributes.normal;
  const uv = src.attributes.uv;
  const triCount = pos.count / 3;
  if (triCount <= targetTris) return src === geometry ? geometry : src;

  src.computeBoundingBox();
  const bb = src.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);

  const build = (res) => {
    const cell = maxDim / Math.max(4, res);
    const clusters = new Map();
    const remap = new Int32Array(pos.count);
    const srcSkinI = src.attributes.skinIndex;
    const srcSkinW = src.attributes.skinWeight;
    let next = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.floor((pos.getX(i) - bb.min.x) / cell);
      const y = Math.floor((pos.getY(i) - bb.min.y) / cell);
      const z = Math.floor((pos.getZ(i) - bb.min.z) / cell);
      const key = x + ',' + y + ',' + z;
      let c = clusters.get(key);
      if (!c) {
        c = { i: next++, px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, n: 0, src: i };
        clusters.set(key, c);
      }
      c.px += pos.getX(i); c.py += pos.getY(i); c.pz += pos.getZ(i);
      if (nrm) { c.nx += nrm.getX(i); c.ny += nrm.getY(i); c.nz += nrm.getZ(i); }
      if (uv) { c.u += uv.getX(i); c.v += uv.getY(i); }
      c.n += 1;
      remap[i] = c.i;
    }
    const idx = [];
    for (let t = 0; t < pos.count; t += 3) {
      const a = remap[t], b = remap[t + 1], c = remap[t + 2];
      if (a === b || b === c || a === c) continue;
      idx.push(a, b, c);
    }
    return { clusters, idx, tris: idx.length / 3 };
  };

  let lo = 6, hi = 128, best = build(48);
  for (let i = 0; i < 8; i++) {
    const mid = Math.round((lo + hi) / 2);
    const cand = build(mid);
    if (cand.tris > targetTris) hi = mid - 1;
    else { best = cand; lo = mid + 1; }
  }
  if (best.tris > targetTris * 1.35) best = build(Math.max(6, lo - 1));

  const n = best.clusters.size;
  const pArr = new Float32Array(n * 3);
  const nArr = new Float32Array(n * 3);
  const uArr = uv ? new Float32Array(n * 2) : null;
  const keepSkin = !!(src.attributes.skinIndex && src.attributes.skinWeight);
  const siArr = keepSkin ? new Uint16Array(n * 4) : null;
  const swArr = keepSkin ? new Float32Array(n * 4) : null;
  for (const c of best.clusters.values()) {
    const inv = 1 / Math.max(1, c.n);
    pArr[c.i * 3] = c.px * inv; pArr[c.i * 3 + 1] = c.py * inv; pArr[c.i * 3 + 2] = c.pz * inv;
    let nx = c.nx * inv, ny = c.ny * inv, nz = c.nz * inv;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nArr[c.i * 3] = nx / nl; nArr[c.i * 3 + 1] = ny / nl; nArr[c.i * 3 + 2] = nz / nl;
    if (uArr) { uArr[c.i * 2] = c.u * inv; uArr[c.i * 2 + 1] = c.v * inv; }
    if (keepSkin) {
      const si = src.attributes.skinIndex, sw = src.attributes.skinWeight;
      for (let k = 0; k < 4; k++) {
        siArr[c.i * 4 + k] = si.getComponent(c.src, k);
        swArr[c.i * 4 + k] = sw.getComponent(c.src, k);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
  if (uArr) out.setAttribute('uv', new THREE.BufferAttribute(uArr, 2));
  if (keepSkin) {
    out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(siArr, 4));
    out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(swArr, 4));
  }
  out.setIndex(best.idx);
  out.computeVertexNormals();
  if (src !== geometry) src.dispose();
  return out;
}

function bakeMeshToWorld(mesh) {
  mesh.updateWorldMatrix(true, false);
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  if (mesh.isSkinnedMesh && mesh.skeleton) {
    mesh.skeleton.update();
  }
  return geo;
}

function flattenToMeshes(root) {
  const meshes = [];
  root.updateWorldMatrix(true, true);
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    meshes.push(o);
  });
  return meshes;
}

/**
 * Prepare a shared NPC / monster GLB for Floor 27 Gold budgets:
 * bake transforms, scale to target height, cluster-decimate, merge by material,
 * then ground the bounding-box feet at local Y=0.
 */
export function prepareBudgetModel(template, { targetTris = 7000, targetHeight = 1.74, castShadow = true } = {}) {
  if (!template) return null;
  const wrapper = new THREE.Group();
  wrapper.name = template.name || 'budget-model';
  const meshes = flattenToMeshes(template);
  const buckets = new Map();
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const mat = mats[0] || new THREE.MeshStandardMaterial({ color: 0x888888 });
    const key = mat.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat, geos: [] });
    buckets.get(key).geos.push(bakeMeshToWorld(mesh));
  }
  const mergedMeshes = [];
  for (const { mat, geos } of buckets.values()) {
    const prepared = geos.map(g => {
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        const n = g.attributes.position.count;
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      }
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      }
      return g.index ? g.toNonIndexed() : g;
    });
    let merged = prepared.length === 1 ? prepared[0] : mergeGeometries(prepared, false);
    if (!merged) merged = prepared[0];
    for (const g of prepared) if (g !== merged) g.dispose();
    mergedMeshes.push({ geo: merged, mat });
  }
  const rawTris = mergedMeshes.reduce((s, m) => s + geometryTris(m.geo), 0) || 1;
  const ratio = Math.min(1, targetTris / rawTris);
  for (const item of mergedMeshes) {
    const want = Math.max(240, Math.round(geometryTris(item.geo) * ratio));
    const geo = ratio < 0.98 ? simplifyGeometryQEM(item.geo, want) : item.geo;
    if (geo !== item.geo) item.geo.dispose();
    const mesh = new THREE.Mesh(geo, item.mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    wrapper.add(mesh);
  }

  wrapper.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(wrapper);
  const height = Math.max(0.001, box.max.y - box.min.y);
  if (targetHeight > 0 && Number.isFinite(height)) {
    wrapper.scale.setScalar(targetHeight / height);
    wrapper.updateWorldMatrix(true, true);
    box.setFromObject(wrapper);
  }
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  wrapper.position.x -= cx;
  wrapper.position.z -= cz;
  wrapper.position.y -= box.min.y;
  wrapper.updateWorldMatrix(true, true);
  wrapper.userData.f027Grounded = true;
  wrapper.userData.f027Tris = countObjectTris(wrapper);
  return wrapper;
}

/** Downscale PBR maps in-place so phone texture memory stays inside the Gold budget. */
export function downscaleObjectMaps(root, maxSize = 512) {
  if (!root || typeof document === 'undefined') return root;
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        const tex = m[key];
        if (!tex || seen.has(tex.uuid) || !tex.image) continue;
        seen.add(tex.uuid);
        const w = tex.image.width || tex.image.videoWidth || 0;
        const h = tex.image.height || tex.image.videoHeight || 0;
        if (!w || !h || (w <= maxSize && h <= maxSize)) continue;
        try {
          const scale = maxSize / Math.max(w, h);
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const g = canvas.getContext('2d');
          g.drawImage(tex.image, 0, 0, cw, ch);
          tex.image = canvas;
          tex.needsUpdate = true;
        } catch (err) {
          console.error('[floor027] texture downscale failed', key, err);
        }
      }
    }
  });
  return root;
}

/** Shift an already-parented object so its world/local bbox min.y sits on Y=0. */
export function groundObjectByBounds(obj) {
  if (!obj) return obj;
  obj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return obj;
  obj.position.y -= box.min.y;
  obj.updateWorldMatrix(true, true);
  return obj;
}

/**
 * Prepare a shared animated SkinnedMesh NPC (e.g. Corin / Marla) for Floor 27 budgets
 * while preserving the Skeleton, SkinnedMesh bindings, and AnimationClips verbatim.
 */
export function prepareBudgetSkinnedModel(gltf, { targetTris = 6200, targetHeight = 1.68, castShadow = true } = {}) {
  const root = gltf?.scene;
  if (!root) return null;
  const skinned = [];
  let totalTris = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const t = geometryTris(o.geometry);
    skinned.push({ mesh: o, tris: t });
    totalTris += t;
  });
  if (totalTris > targetTris && skinned.length) {
    const ratio = targetTris / totalTris;
    for (const { mesh, tris } of skinned) {
      const want = Math.max(120, Math.round(tris * ratio));
      if (want >= tris * 0.96) continue;
      const next = simplifyGeometryQEM(mesh.geometry, want);
      if (next && next !== mesh.geometry) {
        mesh.geometry.dispose();
        mesh.geometry = next;
      }
    }
  }
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = castShadow;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const height = Math.max(0.001, box.max.y - box.min.y);
  if (targetHeight > 0 && Number.isFinite(height)) {
    root.scale.multiplyScalar(targetHeight / height);
    root.updateMatrixWorld(true);
    box.setFromObject(root);
  }
  root.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  root.userData.f027Grounded = true;
  root.userData.f027Tris = countObjectTris(root);
  return { scene: root, animations: Array.isArray(gltf.animations) ? gltf.animations : [] };
}

export const CHALET_VARIANTS = ['chalet027_a', 'chalet027_b'];

/** Load the two Alpine timber-and-stone chalet templates (full or _low for phone). */
export async function loadAlpineChaletTemplates({ low = false } = {}) {
  const scenes = [];
  for (const id of CHALET_VARIANTS) {
    const file = id + (low ? '_low' : '') + '.glb';
    const gltf = await loadGltf(resolveModelUrl(file));
    if (!gltf || !gltf.scene) throw new Error('[floor027] ' + file + ' loaded without a scene');
    scenes.push(gltf.scene);
  }
  return scenes;
}

export const PINE_VARIANTS = ['tree_foliage_v1', 'tree_pine_broad', 'tree_pine_windswept'];

/**
 * Load the three alpha-cutout conifer variants (spruce, broad snow fir, windswept pine).
 * Each GLB has exactly 3 primitives named bark / foliage / snow. Phones get the _low LODs;
 * desktop also instances the _low LODs because every in-frustum pine is drawn and the
 * native cutout LODs (116-156 tris) already keep their full silhouette.
 */
export async function loadSnowPineTemplates({ low = true } = {}) {
  const scenes = [];
  for (const id of PINE_VARIANTS) {
    const file = 'batch2/' + id + (low ? '_low' : '') + '.glb';
    const gltf = await loadGltf(resolveModelUrl(file));
    if (!gltf || !gltf.scene) throw new Error('[floor027] ' + file + ' loaded without a scene');
    scenes.push(gltf.scene);
  }
  return scenes;
}
