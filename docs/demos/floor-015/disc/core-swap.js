// 核心峽灣的物件改用外圈零件庫繪製：舊模型先登記位置，零件庫就緒後由這裡接手，讀取失敗時舊模型照常顯示。
// 碰撞、互動與光暈沿用原本的登記，這裡只負責外觀。
// ai_assisted: true
import * as THREE from 'three';
import { KitBatch } from './kit-batch.js';
const jobs = []; let pushed = 0;
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
/** @param {{n:string,x:number,y:number,z:number,ry?:number,rx?:number,rz?:number,s?:number|number[]}} it */
export const placeAt = (it, out = new THREE.Matrix4()) => { Q.setFromEuler(E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ')); Array.isArray(it.s) ? S.fromArray(it.s) : S.setScalar(it.s ?? 1); return out.compose(P.set(it.x, it.y, it.z), Q, S); };
/**
 * 登記一批替換。
 * @param {object} job
 * @param {Array} job.items 靜態零件清單（見 placeAt）；`live(out)` 為會動的零件，回傳 false 表示這一刻不顯示
 * @param {THREE.Object3D[]} [job.old] 接手後移除的舊物件
 * @param {() => void} [job.done] 接手後的額外處理
 */
export function coreSwap({ items = [], old = [], done }) { jobs.push({ items, old, done }); pushed = performance.now(); }
/** 由 InstancedMesh 的實例推出擺放；pick(i) 回傳 { n, s, dy, ry } */
export function coreSwapInstances(im, pick) {
  const items = [], m = new THREE.Matrix4(); im.updateWorldMatrix(true, false);
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.premultiply(im.matrixWorld).decompose(P, Q, S); const y = 2 * Math.atan2(Q.y, Q.w), list = [pick(i, S.x)].flat(); for (const k of list) if (k) { const c = Math.cos(y), q = Math.sin(y), dx = k.dx || 0, dz = k.dz || 0; items.push({ n: k.n, x: P.x + dx * c + dz * q, y: P.y + (k.dy || 0), z: P.z + dz * c - dx * q, ry: y + (k.ry || 0), s: k.s ?? 1 }); } }
  coreSwap({ items, old: [im] });
}
/** 舊物件移出場景後，比對仍留在場景與共用材質庫的引用，只釋放確定無共用的幾何、材質與貼圖 */
const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'clearcoatMap', 'specularMap'];
const trackMat = (m, mats, texs) => {
  if (!m || mats.has(m)) return;
  mats.add(m);
  for (let i = 0; i < TEX_SLOTS.length; i++) { const t = m[TEX_SLOTS[i]]; if (t?.isTexture) texs.add(t); }
  if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture) texs.add(u.value);
};
const dropOld = (roots, engine, placer) => {
  if (!roots.length) return;
  for (const o of roots) o?.removeFromParent?.();
  const liveGeos = new Set(), liveMats = new Set(), liveTexs = new Set();
  if (engine?.scene) {
    if (engine.scene.environment?.isTexture) liveTexs.add(engine.scene.environment);
    if (engine.scene.background?.isTexture) liveTexs.add(engine.scene.background);
    engine.scene.traverse((c) => {
      if (c.geometry) liveGeos.add(c.geometry);
      if (c.material) { const ms = Array.isArray(c.material) ? c.material : [c.material]; for (const m of ms) trackMat(m, liveMats, liveTexs); }
      if (c.customDepthMaterial) trackMat(c.customDepthMaterial, liveMats, liveTexs);
      if (c.customDistanceMaterial) trackMat(c.customDistanceMaterial, liveMats, liveTexs);
    });
  }
  for (const m of Object.values(engine?.mats || {})) if (m?.isMaterial) trackMat(m, liveMats, liveTexs);
  if (placer) {
    trackMat(placer.material, liveMats, liveTexs);
    trackMat(placer.thin, liveMats, liveTexs);
    for (const m of Object.values(placer.mats || {})) trackMat(m, liveMats, liveTexs);
  }
  for (const t of engine?.disc?.textures || []) if (t?.isTexture) liveTexs.add(t);

  const deadGeos = new Set(), deadMats = new Set(), deadTexs = new Set();
  for (const o of roots) {
    o?.traverse?.((c) => {
      if (!c.isMesh) return;
      if (c.geometry && !liveGeos.has(c.geometry) && !c.geometry.userData?._sharedRigTemplate) deadGeos.add(c.geometry);
      if (c.material) {
        const ms = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of ms) {
          if (m && !liveMats.has(m) && !m.userData?._sharedRigTemplate && !m.userData?.shared) deadMats.add(m);
        }
      }
      c.dispose?.();
    });
  }
  for (const m of deadMats) {
    for (let i = 0; i < TEX_SLOTS.length; i++) {
      const t = m[TEX_SLOTS[i]];
      if (t?.isTexture && !liveTexs.has(t) && !t.userData?._sharedRigTemplate && !deadTexs.has(t)) { deadTexs.add(t); t.dispose(); }
    }
    m.dispose?.();
  }
  for (const g of deadGeos) g.dispose?.();
};
export class CoreSwap {
  constructor(placer, engine) { this.placer = placer; this.engine = engine; this.done = 0; this.lamps = placer.lights.length; this.static = []; this.live = []; this.batches = []; this.missing = new Set(); }
  /** 登記停下 0.4 秒後合併重建，避免模型陸續到齊時反覆重建 */
  tick(now) {
    if (this.done < jobs.length && (now || performance.now() - pushed > 400)) this._build();
    if (!this.dyn) return;
    for (const o of this.live) { const on = o.get(M); if (!on) M.makeScale(0, 0, 0); for (const e of o.parts) this.dyn.setMatrixAt(e.id, W.multiplyMatrices(M, e.m)); }
  }
  _build() {
    const { placer } = this, fresh = jobs.slice(this.done); this.done = jobs.length;
    for (const j of fresh) for (const it of j.items) { if (!placer.lib.models.has(it.n)) { if (!this.missing.has(it.n)) { this.missing.add(it.n); console.warn('[Floor015] 核心替換缺少零件', it.n); } j.bad = true; } }
    for (const j of fresh) if (!j.bad) for (const it of j.items) (it.live ? this.live : this.static).push(it.live ? { n: it.n, get: it.live, parts: [] } : it);
    for (const b of this.batches) { b.removeFromParent(); b.dispose(); placer.batches.splice(placer.batches.indexOf(b), 1); } this.batches = []; placer.lights.length = this.lamps;
    const out = [], dyn = []; for (const it of this.static) { const sp = placer.spots.length, np = placer.npcs.length; placer._expand(it.n, placeAt(it), 1, 0, out); placer.spots.length = sp; placer.npcs.length = np; }
    for (const o of this.live) { o.parts = []; const list = []; placer._expand(o.n, new THREE.Matrix4(), 1, 0, list); for (const e of list) { o.parts.push({ id: dyn.length, m: new THREE.Matrix4().fromArray(e.m) }); dyn.push(e); } }
    if (out.length) this.batches.push(...placer._batch(placer.lib, out, true, 'core-kit', { cell: 40 })); this.dyn = null;
    if (dyn.length) { this.dyn = new KitBatch(placer.lib, placer.thin, dyn, { dynamic: true, name: 'core-kit-live', cell: 1e5 }); placer.batches.push(this.dyn); placer.group.add(this.dyn); this.batches.push(this.dyn); }
    const oldRoots = [];
    for (const j of fresh) if (!j.bad) { for (const o of j.old) if (o) oldRoots.push(o); j.done?.(); }
    dropOld(oldRoots, this.engine, placer);
    this.engine.disc?.setQuality(this.engine.qualityMode); this.engine._shadowDirty = true;
  }
}
