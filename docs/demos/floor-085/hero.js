// 第 85 層玩家角色：沿用第 24 層的英雄模型（手機用 hero_*_phone.glb；桌機用原模型，影子用 hero_*_shade.glb）與它的步態、姿勢程式。
// 碰撞仍是 fight.js／world.js 的膠囊判定，這裡只換畫面上的模型。模型載入失敗時回傳 null，world.js 保留舊的簡化人形。
import * as T from '../floor-041/three.module.min.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { heroes as fighters } from '../floor-024/combat-data.js';
import { gaits, createGait } from '../floor-024/gait.js';
import { gaitMode, topOf, longRun, stepLength } from './pace.js';
import { loadHero, outlineOnly } from '../floor-024/hero-shade.js';
import { createPoser } from '../floor-024/poses.js';
import { foldSword, rollPose } from '../../shared/roll/roll.js';
import { createSway } from '../floor-024/xi-sway.js';
import { begin, lengthOf, poseAt } from '../floor-024/moves.js';
import * as kirito from '../floor-024/kirito.js';
import * as asuna from '../floor-024/asuna.js';
import * as yuuki from '../floor-024/yuuki.js';
import { bytes, need } from './files.js';
import { paintExpression } from '../../shared/avatar/expression.js';

const DIR = '../floor-024/';
// 第 24 層的隊伍：桐人、亞絲娜、有紀，預設桐人。手機的武器用本層減半的 _phone
const PH = './models/';
const ROSTER = [
  { id: 'kirito', name: '桐人', mod: kirito, letter: 'K', arms: 'arms.glb', phoneArms: PH + 'arms_phone.glb' },
  { id: 'asuna', name: '亞絲娜', mod: asuna, letter: 'A', arms: 'arms.glb', phoneArms: PH + 'arms_phone.glb' },
  { id: 'yuuki', name: '有紀', mod: yuuki, letter: 'Y', arms: 'arms_yuuki.glb', phoneArms: PH + 'arms_yuuki_phone.glb' }
];
// 第 85 層的兩個劍技鍵（combat.js 的 arc／leap，數值不變）各角色對應第 24 層招式資料裡的劍技：動作與顯示名稱跟著換。
// 第 24 層沒有有紀專屬的招式組（她沿用桐人的單手劍動作），這裡從單手劍招式另選兩招，與桐人區隔。
// 第 24 層有紀專屬技能（燕返迴旋、菫花四連等）合併到 main 後改接
const SKILLS = {
  kirito: { arc: { move: 'horizontal_arc', name: '水平迴旋' }, leap: { move: 'sonic_leap', name: '音速衝擊' } },
  asuna: { arc: { move: 'parallel_sting', name: '平行刺' }, leap: { move: 'shooting_star', name: '流星' } },
  yuuki: { arc: { move: 'snake_bite', name: '蛇咬' }, leap: { move: 'rage_spike', name: '憤怒刺擊' } }
};
export const skillName = (hero, kind) => SKILLS[hero]?.[kind]?.name;
export const roster = () => ROSTER.map((r, i) => ({ slot: i + 1, id: r.id, name: r.name }));
let fitted = false;
function fit() {
  if (fitted) return; fitted = true;
  yuuki.enlist(fighters, gaits); kirito.refit(gaits); asuna.refit(gaits);
}

/** 每個檔案用 get(檔名, 讀法) 下載：進場時的主角是必要的檔案，其他人在背景載入，失敗就下次切換時再試 */
async function loadOne(entry, low, get) {
  const loader = getSmartGltfLoader(), read = async (file) => loader.parseAsync(await bytes(file), '');
  // 手機沒有即時影子，不必下載影子用的替身
  const load = (file) => (low && file.endsWith('_shade.glb') ? Promise.reject(new Error('no shadow')) : file.endsWith('_shade.glb') ? read(file) : get(file, read));
  const [model, { scene: kit }] = await Promise.all([loadHero(T, load, entry.id, low, DIR), get(low && entry.phoneArms ? entry.phoneArms : DIR + entry.arms, read)]);
  const group = new T.Group();
  let face;
  model.traverse((n) => { if (n.isSkinnedMesh) { n.frustumCulled = false; n.castShadow = !low; if (n.morphTargetDictionary) face = n; } });
  group.add(model);
  entry.mod.tuckSeat?.(T, face); // 桐人：大衣底下的褲子略往內縮，跑步時才不會透出來（同第 24 層）
  // 翻滾時裙內的深色短褲往下接到襪口，不露出大腿；膚色在這一層不另外調亮
  if (entry.mod.shorts && face?.material.roughnessMap) yuuki.warmSkin(face.material, [1, 1, 1], entry.mod.shorts);
  const spec = fighters[entry.id];
  const body = { group, model, rig: { ...entry.mod.rig, knee: new T.Vector3(1, 0, 0) }, face, hasSkin: true,
    updatePose({ time = 0 }) { if (face && time > blink + 0.16) blink = time + 2.4 + 2.8 * Math.random(); if (face) paintExpression(face, { blink: Math.sin(Math.PI * T.MathUtils.clamp((time - blink) / 0.16, 0, 1)) }); } };
  let blink = 2;
  // 座標換算：第 24 層的角色在容器裡面向 -X，第 85 層玩家正面是 -Z。姿勢程式的翻轉以容器的 -X 為前方，所以轉角要分在兩層
  group.rotation.y = -Math.PI / 2;
  const holder = new T.Group(); holder.rotation.y = -Math.PI / 2; holder.add(group);
  const poser = createPoser(body, spec, gaits[entry.id]);
  const part = (name) => { const src = kit.getObjectByName(name + entry.letter); if (!src) return null; const m = new T.Mesh(src.geometry, src.material); m.castShadow = !low; if (!low) outlineOnly(m)(); return m; };
  const sword = part('Sword_'), scabbard = part('Scabbard_');
  if (scabbard) poser.sheath.add(scabbard);
  if (sword) poser.grip.add(sword);
  // 長髮只在翻滾時擺動，才不會插進地面；其餘時間維持模型原本的樣子
  const chains = entry.mod.hair && model.getObjectByName('ManeC1') ? Object.entries(entry.mod.hair).flatMap(([n, c]) => Array.from({ length: c.count }, (_, i) => model.getObjectByName(n + (i + 1)))).map((bone) => ({ bone, rest: bone.quaternion.clone() })) : null;
  const hair = chains && { chains, sway: createSway(model, asuna.solids.map(([a, b, r]) => [model.getObjectByName(a), model.getObjectByName(b), r]), matchMedia('(prefers-reduced-motion: reduce)').matches, entry.mod.hair) };
  return { entry, holder, group, body, spec, poser, sword, scabbard, hair, gait: createGait(longRun(gaits[entry.id])), ready: begin(spec.draw, { ...spec.ready, twist: 0, lean: 0, hand: [0.1, 0.27, 0.92], blade: [0.2, 0.1, -1] }) };
}

// player：第 85 層的玩家 Group（world.js 設定位置與 rotation.y = -yaw）
export async function createHero(player, { low = false, prefer = 'kirito', before = () => {}, cancel = () => {} } = {}) {
  fit();
  const cache = new Map();
  let cur = null, last = null, move = null, moveT = 0, narrow = 0, grade = 0, loose = 0, owed = 0, combo = 0, want = null, rolled = null;
  let self = null, coming = null; // coming：貼圖正在放上顯示卡、還沒上場的那位
  const listeners = new Set();
  const fetch = (entry) => { let p = cache.get(entry.id); if (!p) { p = loadOne(entry, low, cur || want !== entry.id ? (file, read) => read(file) : need); cache.set(entry.id, p); p.catch(() => cache.delete(entry.id)); } return p; };
  // 切換：新角色載入完成前畫面維持原角色；連按時只換到最後選的那位。位置與朝向在 player 上，血量在 fight.pc，都不受影響。
  async function use(id) {
    const entry = ROSTER.find((r) => r.id === id) || ROSTER[0];
    want = entry.id;
    if (coming && coming.entry !== entry) { const { holder } = coming; coming = null; cancel(holder); } // 又改選別人：前一位的貼圖不必再放
    const h = await fetch(entry);
    if (want !== entry.id || cur === h) return cur;
    if (cur) { coming = h; await before(h.holder); } // 貼圖先分幾幀放上顯示卡，換人那一刻不停頓
    if (want !== entry.id || cur === h) return cur;
    coming = null;
    if (cur) { settle(); cur.holder.removeFromParent(); }
    player.add(h.holder); cur = h; last = null; move = null; combo = 0;
    h.gait.reset({ ...bodyOf(), mode: 'walk' });
    for (const f of listeners) f(entry.id);
    return h;
  }
  // 換下場的人先把翻滾做完、收劍、頭髮放回原位：姿勢程式只在翻滾收尾時放回劍側鎖骨，半途換人再換回來手臂會卡在翻滾的樣子
  function settle() {
    if (rolled) for (let share = rolled.share; share < 1;) { share = Math.min(1, share + 0.1); self.update(1 / 60, { roll: { ...rolled, share } }); }
    move = null; self.update(1 / 60, { fighting: true }); self.update(1 / 60);
    if (cur.hair) for (const { bone, rest } of cur.hair.chains) bone.quaternion.copy(rest);
    loose = owed = 0; rolled = null;
  }
  // 第 24 層 gait 的方位：前方 = (-cos yaw, +sin yaw)；換算成第 85 層玩家的 rotation.y
  const bodyOf = () => ({ x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.rotation.y - Math.PI / 2 });
  await use(prefer);
  // 其餘角色在背景預先載入（不加進場景，不佔繪製次數），切換時不必等下載
  setTimeout(() => { for (const r of ROSTER) fetch(r).catch((e) => console.warn('hero preload', r.id, e)); }, 1500);
  // 翻滾一開始放開長髮，結束後 0.4 秒內回到原本的樣子
  function swayHair(dt, over) {
    const hair = cur.hair;
    if (!hair || (!over && !loose)) return;
    loose = over ? Math.min(1, loose + dt * 12) : Math.max(0, loose - dt * 2.5);
    owed = Math.min(owed + dt * 60, 4);
    for (; owed >= 1; owed--) hair.sway.step();
    if (loose < 1) for (const { bone, rest } of hair.chains) bone.quaternion.slerp(rest, 1 - loose);
    const a = -player.rotation.y - (over?.turn ?? 0) * Math.PI / 180, x = Math.sin(a), z = -Math.cos(a);
    hair.sway.tumble(over && over.over > 0.2 ? player.position.y : null, (px, pz) => grade * ((px - player.position.x) * x + (pz - player.position.z) * z));
  }
  self = {
    get id() { return cur.entry.id; },
    get name() { return cur.entry.name; },
    // 合照（group-photo-floor.js）：目前主角與其他角色的模型、姿勢程式與劍
    get current() { return cur; },
    loaded: (id) => fetch(ROSTER.find((r) => r.id === id) || ROSTER[0]),
    onChange: (f) => listeners.add(f),
    skillName: (kind) => skillName(cur.entry.id, kind),
    skillMove: (kind) => SKILLS[cur.entry.id]?.[kind]?.move, // 該劍技在第 24 層招式資料裡的代號
    party: () => ROSTER.map((r, i) => ({ slot: i + 1, id: r.id, name: r.name, active: r.id === cur.entry.id })),
    select: (slot) => { const r = ROSTER[slot - 1]; return r ? use(r.id) : Promise.resolve(cur); },
    cycle() { const i = ROSTER.findIndex((r) => r.id === (want || cur.entry.id)); return use(ROSTER[(i + 1) % ROSTER.length].id); },
    // 攻擊：沿用第 24 層招式資料的一般連段（依序 1→2→3）；劍技換成該角色對應的第 24 層劍技動作
    attack(kind) {
      const moves = cur.spec.moves, sk = SKILLS[cur.entry.id]?.[kind];
      const m = (sk && cur.spec.skills.find((x) => x.id === sk.move && x.path)) || (kind ? moves[moves.length - 1] : moves[combo++ % Math.min(3, moves.length)]);
      move = begin(m, cur.spec.ready); moveT = 0;
    },
    // 出招中的劍身（握把中心到劍尖，世界座標）與走到第幾步，給 blade-light.js；沒在出招時回傳 null
    blade(hilt, tip) {
      if (!move || !cur.sword) return null;
      const { grip } = cur.poser; grip.updateWorldMatrix(true, false);
      hilt.setFromMatrixPosition(grip.matrixWorld); tip.set(0, cur.spec.drawnLength ?? cur.spec.bladeLength, 0).applyMatrix4(grip.matrixWorld);
      return { move, step: moveT };
    },
    stepLength: (speed) => stepLength(longRun(gaits[cur.entry.id]), speed),
    dodge() { move = null; cur.poser.prepare(); },
    // 每幀：dt 秒；走或跑看實際速度（pace.js）；fighting 是否接戰中（拔劍架勢）；
    // roll 是 fight.js 的翻滾進度 { share, back, turn } 或 null；tight(turn) 回答滾動方向旁邊是否有牆，有牆時劍貼身直立；slope(turn) 是身體朝向的坡度
    update(dt, { time = 0, fighting = false, roll = null, tight = () => false, slope = () => 0 } = {}) {
      if (!cur || dt <= 0) return;
      rolled = roll && { ...roll };
      const b = bodyOf();
      const from = last || b, vx = (b.x - from.x) / dt, vz = (b.z - from.z) / dt; last = b;
      const mode = roll ? 'roll' : fighting || move ? 'combat' : gaitMode(Math.hypot(vx, vz));
      // 一幀移動太多時步態會當成瞬移而重來（手機幀率低時腿會停住），所以拆成小段；真的傳送才整段重來
      const gone = Math.hypot(b.x - from.x, b.z - from.z), n = !roll && gone < 3 ? Math.ceil(gone / 0.25) || 1 : 1; // 翻滾的姿勢只看進度，不必拆
      for (let i = 1; i <= n; i++) { const k = i / n - 1; cur.gait.step({ ...b, x: b.x + (b.x - from.x) * k, y: b.y + (b.y - from.y) * k, z: b.z + (b.z - from.z) * k, vx, vz, mode, top: topOf(mode), ...roll }, dt / n); }
      const stance = cur.gait.pose();
      let sword = null, arms = 0;
      if (move) {
        moveT += dt * 60; sword = poseAt(move, moveT); arms = 1;
        if (moveT >= lengthOf(move)) move = null;
      } else if (fighting || roll) { sword = poseAt(cur.ready, 999); arms = 1; }
      const over = cur.gait.roll();
      cur.poser.tumble(over ?? (sword && (sword.turn || sword.flip || sword.rise) ? sword : { turn: 0, flip: 0, rise: 0 }));
      const s = sword || { hand: [0.1, 0.27, 0.92], blade: [0.2, 0.1, -1], twist: 0, lean: 0, hips: stance.hips };
      if (over) narrow = T.MathUtils.clamp(narrow + (tight(over.turn) ? 15 : -15) * dt, 0, 1); else narrow = 0;
      grade = over ? T.MathUtils.lerp(grade, slope(over.turn), over.share > 0.1 ? 1 - Math.exp(-dt * 26) : 1) : 0;
      const pose = { ...stance, hand: s.hand, blade: s.blade, twist: sword ? s.twist : stance.twist, lean: sword ? s.lean : stance.lean,
        hips: sword ? [s.hips?.[0] ?? stance.hips[0], s.hips?.[1] ?? stance.hips[1], stance.hips[2]] : stance.hips };
      if (over) Object.assign(pose, rollPose(pose, pose, { ...foldSword(over, narrow), grade }, cur.spec.drawnLength ?? cur.spec.bladeLength));
      cur.poser.apply(pose, arms, dt, !move);
      swayHair(dt, over);
      cur.body.updatePose({ time });
    }
  };
  return self;
}
