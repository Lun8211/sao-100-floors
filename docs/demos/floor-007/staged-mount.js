// staged-mount.js — 首幀分批進場（floor-007）：首幀前先把遠處城區移出場景，畫出第一幀後再一區一區編好 shader 掛回來。
// 省的是「第一幀要等全島 shader 編完」；物件、碰撞、地面高度照常建好，只有畫面晚幾幀出現。?stage=0 停用。
import { OUTDOOR_ZONES, zoneDistance } from './outdoor-lod.js';

export const STAGE = Object.freeze({ keep: 60, every: 4, first: 2, spawn: [0, 55], near: 130 }); // keep：鏡頭離區塊外緣多近就不延後（公尺）；every：每隔幾幀掛一組
/** 沒有城區邊界的附屬群組：跟著最近的城區走。 */
export const STAGED_EXTRAS = Object.freeze({ 'cliff-walk': { x: -120, z: 90, r: 50 }, 'white-cliffs': { x: -120, z: 118, r: 60 }, 'lectio-outskirts': { x: 255, z: -205, r: 45 }, 'edge-dressing': { x: 200, z: -60, r: 90 } });

/** 依與鏡頭的距離排出延後名單（近的先回來）；純函式。 */
export function stagePlan(p, keep = STAGE.keep) {
  const all = [...OUTDOOR_ZONES.flatMap((z) => z.roots.map((name) => [name, z])), ...Object.entries(STAGED_EXTRAS)];
  return all.map(([name, z]) => ({ name, d: zoneDistance(z, p.x, p.y, p.z) })).filter((e) => e.d > keep).sort((a, b) => a.d - b.d);
}

export function createStagedMount(scene, camera, { THREE = null, onDone = () => {}, warm, paused = () => false }) {
  const pending = [], reach = new WeakMap(); let frame = 0, busy = false;
  const dist = (o) => reach.get(o) ?? Infinity;
  const hasLight = (o) => { let l = false; o.traverse((q) => { l ||= q.isLight; }); return l; };
  return {
    get left() { return pending.length + (busy ? 1 : 0); },
    /** 首幀前呼叫。含光源的群組不延後：光源數量是 shader 快取鍵，晚加會讓全場重編。 */
    defer() { for (const { name } of stagePlan(camera.position)) { const o = scene.children.find((q) => q.name === name); if (o && !hasLight(o)) { scene.remove(o); pending.push(o); } }
      if (!THREE) return;
      // 開場鏡頭看不到的群組也延後：第一幀只編眼前用得到的材質。角色骨架、光源、空群組不動。
      camera.updateMatrixWorld(); scene.updateMatrixWorld();
      const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), box = new THREE.Box3(), skinned = (o) => { let s = false; o.traverse((q) => { s ||= !!q.isSkinnedMesh; }); return s; };
      for (const o of [...scene.children]) { if (!o.visible || o.isLight || o.isCamera || hasLight(o) || skinned(o)) continue; box.setFromObject(o); if (!box.isEmpty() && !view.intersectsBox(box)) { scene.remove(o); pending.push(o); } }
      for (const o of pending) { box.setFromObject(o); reach.set(o, box.isEmpty() ? 1e4 : box.distanceToPoint(new THREE.Vector3(STAGE.spawn[0], 2, STAGE.spawn[1]))); }
      pending.sort((a, b) => dist(a) - dist(b)); }, // 離出生點近的先回來
    /** 首幀後逐幀呼叫。 */
    update() {
      if (busy || !pending.length || paused() || frame++ < STAGE.first || frame % STAGE.every) return;
      const o = pending.shift(); busy = true;
      Promise.resolve(warm(o)).catch(() => {}).then(() => { scene.add(o); busy = false; if (!pending.length) onDone(); });
    },
    /** 開始步行：附近的立刻補齊，遠處照常分批。 */
    flushNear(r = STAGE.near) { while (pending.length && dist(pending[0]) <= r) scene.add(pending.shift()); if (!pending.length) onDone(); },
    /** 立即全部掛回（傳送、進室內前）。 */
    flush() { if (!pending.length) return; while (pending.length) scene.add(pending.shift()); onDone(); },
  };
}
