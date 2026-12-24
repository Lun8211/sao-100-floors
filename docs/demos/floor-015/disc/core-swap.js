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
/** 舊物件不只移出場景，也釋放顯示卡記憶體 */
const drop = (o) => { o.removeFromParent(); o.traverse((c) => { if (c.isMesh) { c.geometry?.dispose(); c.dispose?.(); } }); };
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
    if (dyn.length) { this.dyn = new KitBatch(placer.lib, placer.material, dyn, { dynamic: true, name: 'core-kit-live', cell: 1e5 }); placer.batches.push(this.dyn); placer.group.add(this.dyn); this.batches.push(this.dyn); }
    for (const j of fresh) if (!j.bad) { j.old.forEach(drop); j.done?.(); }
    this.engine.disc?.setQuality(this.engine.qualityMode); this.engine._shadowDirty = true;
  }
}
