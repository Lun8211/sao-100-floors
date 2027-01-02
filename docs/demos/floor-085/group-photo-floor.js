// 第 85 層合照（S37 共用模組 docs/shared/group-photo/）：三位主角、第 24 層的姿勢資料（group-poses.js），本層的檢查與面數預算。
// 角色沿用 hero.js 載入的模型、姿勢程式與步態；同伴是隊伍裡沒在操作的兩位（手機用 _phone 模型）。
import * as T from '../floor-041/three.module.min.js';
import { createGroupPhoto } from '../../shared/group-photo/group-photo.js';
import { paintExpression } from '../../shared/avatar/expression.js';
import { groupPoses, poseFor } from '../floor-024/group-poses.js';

const lerp = T.MathUtils.lerp;
// 朝向換算：合照模組的 heading h 面向 (sin h, cos h)；本層角色容器 rotation.y = h + π；第 24 層步態的 yaw = rotation.y − π/2。
const toRot = (h) => h + Math.PI, toHeading = (r) => r - Math.PI;
// 「右」的正負：第 24 層姿勢裡畫面左邊的同伴劍指中間時 r < 0。heading h 的右方是 (−cos h, sin h)（截圖確認）。
const side = -1;

// 把合照姿勢以比例 k 混進站姿：數字與數字陣列漸進，其他直接採用。
function mix(base, want, k) {
  const out = { ...base };
  for (const [key, value] of Object.entries(want)) {
    const from = base[key];
    if (typeof value === 'number' && (typeof from === 'number' || from === undefined)) out[key] = lerp(from ?? 0, value, k);
    else if (Array.isArray(value) && Array.isArray(from)) out[key] = from.map((v, i) => (i < value.length ? lerp(v, value[i], k) : v));
    else if (value && typeof value === 'object' && !Array.isArray(value) && from && typeof from === 'object') out[key] = mix(from, value, k);
    else out[key] = value;
  }
  return out;
}

/**
 * hero：hero.js 的 createHero 結果；player：玩家容器。其餘照合照模組的選項。
 * 合照期間 world.js 不再套用玩家位置、朝向與走路姿勢（photo.busy）。
 */
// 劍尖交叉（cross）：三把劍都指向隊伍中間上方同一點，劍身穿過這一點，所以不論站距（桌機 0.9 m、手機 0.5 m）都在那裡交叉。
// 點的位置：主控腳下往上 MEET_UP、往前 MEET_AHEAD 公尺。手放在肩膀到那一點的連線上，離那一點一個劍長（太近肩膀時至少 MIN_REACH）。
const MEET_UP = 2.3, MEET_AHEAD = 0.18, SHOULDER = [0, 0.17, 1.45], MIN_REACH = 0.32;
// 劍從握把到劍尖的長度（模型座標的最遠一端）
function bladeLength(sword) {
  if (!sword?.geometry) return 1;
  const g = sword.geometry; g.boundingBox || g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  return Math.max(-min.x, max.x, -min.y, max.y, -min.z, max.z) * sword.scale.y;
}

export function createFloorPhoto({ renderer, scene, camera, render, player, hero, ground, free, level, notify, canShoot, budget, hideForShot, lights, look, floorName }) {
  const actors = new Map();
  function actor(h, lead) {
    const id = h.entry.id, holder = lead ? player : new T.Group();
    if (!lead) { holder.name = 'GroupPhoto ' + id; holder.add(h.holder); scene.add(holder); }
    const { poser, gait, sword } = h, face = h.body.face;
    const body = () => ({ x: holder.position.x, y: holder.position.y, z: holder.position.z, yaw: holder.rotation.y - Math.PI / 2 });
    const was = { pos: holder.position.clone(), rot: holder.rotation.y, sword: sword?.visible ?? false };
    gait.reset({ ...body(), mode: 'walk' });
    // 同伴不投影：陰影要再畫一次，面數算在本層預算內。主控保留群體的影子。
    const shadows = [];
    if (!lead) h.holder.traverse((n) => { if (n.isMesh && n.castShadow) { n.castShadow = false; shadows.push(n); } });
    const lit = [], reach = bladeLength(sword);
    // 世界座標的點換成本角色的 [前, 右, 上]（第 24 層姿勢的座標）
    const local = (x, y, z) => {
      const h = toHeading(holder.rotation.y), dx = x - holder.position.x, dz = z - holder.position.z;
      return [dx * Math.sin(h) + dz * Math.cos(h), side * (dx * Math.cos(h) - dz * Math.sin(h)), y - holder.position.y];
    };
    // 手扠腰（hipHand：左手腕放在 [前, 右, 上]）：第 24 層的空手擺法（freeArm）只能讓前臂往前、往外，
    // 扠腰要前臂往內收，所以姿勢套完後再用兩節骨的 IK 把左臂拉過去；手肘往外、往後。
    const bone = (n) => h.group.getObjectByName(n), armL = bone('ArmL'), foreL = bone('ForearmL'), handL = bone('HandL');
    const a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), pq = new T.Quaternion();
    const toWorld = ([f, r, u]) => { const hh = toHeading(holder.rotation.y); return new T.Vector3(holder.position.x + Math.sin(hh) * f + side * Math.cos(hh) * r, holder.position.y + u, holder.position.z + Math.cos(hh) * f - side * Math.sin(hh) * r); };
    function point(boneA, boneB, to, k) {
      boneA.getWorldPosition(a); boneB.getWorldPosition(b);
      const from = b.sub(a).normalize(), want = to.clone().sub(a).normalize();
      q.slerpQuaternions(new T.Quaternion(), new T.Quaternion().setFromUnitVectors(from, want), k);
      boneA.getWorldQuaternion(pq); const world = q.multiply(pq);
      boneA.parent.getWorldQuaternion(pq); boneA.quaternion.copy(pq.invert().multiply(world)); boneA.updateWorldMatrix(false, true);
    }
    function hipHand(at, k) {
      if (!armL || !foreL || !handL || k <= 0) return;
      h.group.updateWorldMatrix(true, true);
      const S = armL.getWorldPosition(new T.Vector3()), W = toWorld(at);
      const l1 = S.distanceTo(foreL.getWorldPosition(new T.Vector3())), l2 = foreL.getWorldPosition(new T.Vector3()).distanceTo(handL.getWorldPosition(new T.Vector3()));
      const d = Math.min(W.distanceTo(S), l1 + l2 - 1e-3), axis = W.clone().sub(S).normalize();
      const pole = toWorld([-0.25, -0.6, 1.2]).sub(S); pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const E = S.clone().addScaledVector(axis, x).addScaledVector(pole, y);
      point(armL, foreL, E, k); point(foreL, handL, W, k);
    }
    function aimCross(want) {
      const lead = actors.get(hero.id)?.object ?? player, h = toHeading(lead.rotation.y);
      const P = local(lead.position.x + Math.sin(h) * MEET_AHEAD, lead.position.y + MEET_UP, lead.position.z + Math.cos(h) * MEET_AHEAD);
      const sh = [SHOULDER[0], SHOULDER[1], SHOULDER[2]], d = P.map((v, i) => v - sh[i]), len = Math.hypot(...d) || 1, dir = d.map((v) => v / len);
      const k = Math.max(MIN_REACH, len - reach);
      return { ...want, hand: sh.map((v, i) => v + dir[i] * k), blade: dir };
    }
    const apply = (pose, arms, dt) => { poser.tumble({ turn: 0, flip: 0, rise: 0 }); poser.apply(pose, arms, dt, true); };
    // 沒握劍的姿勢把劍藏起來（本層的劍一直在手上，沒有收劍位置）
    const hold = (inHand) => { if (sword) sword.visible = inHand; };
    return {
      id, object: holder,
      where: () => ({ x: holder.position.x, y: holder.position.y, z: holder.position.z, heading: toHeading(holder.rotation.y) }),
      place({ x, y, z, heading }) { holder.position.set(x, y, z); holder.rotation.y = toRot(heading); },
      walk({ speed, dt }) {
        const yaw = holder.rotation.y - Math.PI / 2, vx = -Math.cos(yaw) * speed, vz = Math.sin(yaw) * speed;
        hold(false);
        if (dt) gait.step({ ...body(), vx, vz, mode: 'walk', top: 7 }, dt);
        apply(gait.pose(), 0, dt || 1 / 60);
      },
      pose(set, { since, dt, slot }) {
        let want = poseFor(set, id, slot);
        if (dt) gait.step({ ...body(), vx: 0, vz: 0, mode: 'walk', top: 7 }, dt);
        if (!want) { hold(false); return apply(gait.pose(), 0, dt || 1 / 60); }
        hold(Boolean(want.sword));
        if (set.id === 'cross' && want.sword) want = aimCross(want);
        const { sword: s, ...rest } = want, k = Math.min(1, since / 0.3);
        apply(mix(gait.pose(), rest, k * k * (3 - 2 * k)), s ? 1 : 0, dt || 1 / 60);
        if (want.hipHand) hipHand(want.hipHand, k * k * (3 - 2 * k));
      },
      face({ smile, blink }) { if (face) paintExpression(face, { blink: blink || 0, smile }); if (face && blink && face.morphTargetDictionary.Blink !== undefined) face.morphTargetInfluences[face.morphTargetDictionary.Blink] = blink; },
      opacity(v) {
        if (v >= 1 && !lit.length) return;
        if (!lit.length) h.holder.traverse((n) => { for (const m of [n.material].flat().filter(Boolean)) lit.push([m, m.transparent, m.opacity, m.depthWrite]); });
        for (const [m, transparent, opacity, depthWrite] of lit) {
          m.transparent = v < 1 || transparent; m.opacity = opacity * v; m.depthWrite = v >= 1 ? depthWrite : depthWrite && v > 0.6; m.needsUpdate = true;
        }
        if (v >= 1) lit.length = 0;
      },
      leave() {
        this.opacity(1);
        if (sword) sword.visible = was.sword;
        shadows.forEach((n) => { n.castShadow = true; });
        if (!lead) { h.holder.removeFromParent(); holder.removeFromParent(); }
        else { holder.rotation.y = was.rot; gait.reset({ ...body(), mode: 'walk' }); }
        actors.delete(id);
      },
      release() { this.leave(); },
    };
  }
  const leadActor = () => { const h = hero.current; if (!actors.has(h.entry.id)) actors.set(h.entry.id, actor(h, true)); return actors.get(h.entry.id); };
  const leader = new Proxy({}, { get: (_, k) => {
    if (k === 'release') return () => actors.get(hero.id)?.leave();
    const a = leadActor(), v = a[k];
    return typeof v === 'function' ? v.bind(a) : v;
  } });
  return createGroupPhoto({
    THREE: T, renderer, scene, camera, render,
    leader,
    companions: () => hero.party().filter((p) => !p.active).map((p) => p.id),
    loadCompanion: async (id) => { const a = actor(await hero.loaded(id), false); actors.set(id, a); return a; },
    poses: groupPoses,
    ground, free, level, notify, canShoot, budget, hideForShot, look,
    key: 'KeyP',
    defaults: { inward: 0 },
    quality: { pixelRatio: 2, phoneRatio: 1.5, shadow: 2048, lights },
    watermark: { floor: floorName, date: true },
  });
}
