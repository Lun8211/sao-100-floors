// 汲脈鎮的居民：九個人共用一份蒙皮模型（assets/cast.glb），閒著時各有各的習慣動作。+Z 為正前方。
// 模型由 docs/shared 與其他樓層公開的 CC BY-SA 4.0 角色改作、重新配色與改臉，來源見 README。ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { loadCast } from './cast.js';
import { createPerson } from './folk.js';

export const cast = await loadCast(new URL('./assets/cast.glb', import.meta.url).href);
const lerp = THREE.MathUtils.lerp;

// 四位主要人物閒著時的習慣動作，取自角色卡。A 為姿勢目標（1 為左手、-1 為右手），q 為動作程度，y 為骨盆高度
const HABIT = {
  talia(A, T, q, y) { A.h[1].set(.12, y + .13 + Math.sin(T * .8) * .006, .2); A.z[1].set(-.6, .8, .2); A.h[-1].set(lerp(-.12, -.03, q), y + lerp(.07, .17, q), lerp(.15, .25, q)); A.z[-1].set(.5, .7, .4); A.hd[0] += q * .24; A.hd[1] += (1 - q) * .3 * Math.sin(T * .35); }, // 撥銅牌、看水位
  baru(A, T, q, y) { A.h[1].set(.3, y + .04, .1); A.z[1].set(-.4, .2, 1); A.h[-1].set(lerp(-.3, -.1, q), y + lerp(-.02, .3, q), lerp(.1, .28, q)); A.z[-1].set(.5, .8, .3); A.hd[0] -= (1 - q) * .1; }, // 扠腰、抹手，抬頭看蒸汽
  oren(A, T, q, y) { A.h[1].set(.17, y + .19 + Math.abs(Math.sin(T * 1.6)) * .05 * q, .27); A.z[1].set(.9, .1, .5); A.h[-1].set(-.2, y + .04, .14); A.z[-1].set(.3, .3, 1); A.hd[0] += q * .18; A.hd[2] += q * .1; }, // 掂水囊的重量
  sia(A, T, q, y) { A.h[1].set(.2, y - .1, .06); A.z[1].set(-.2, .1, 1); A.h[-1].set(lerp(-.2, -.24, q), y + lerp(-.12, -.01, q), lerp(.06, .28, q)); A.z[-1].set(.9, .1, .4); A.hd[0] += q * .3; A.hd[2] -= q * .16; }, // 掌心朝下聽震動
};
/** 身高比例；披斗篷的人走路時手肘往外開 */
const SIZE = { talia: .965, baru: .9, oren: 1, sia: .93, luka: 1.01, uma: .94, hakan: .95, petta: .95, dongo: 1.07 }, CAPE = ['talia', 'oren', 'sia'], who = (id, seed) => createPerson({ cast, id, scale: SIZE[id], seed, cape: CAPE.includes(id) });
export function createTownsfolk({ id = 'oren' } = {}) {
  if (!HABIT[id]) id = 'oren'; const p = who(id, id.length * 1.7); p.arms = 'habit'; p.o.habit = HABIT[id]; let last = 0;
  return { group: p.group, person: p, pose(t, talk) { const dt = Math.min(.1, Math.max(0, t - last)); last = t; p.talk = talk ? 1 : 0; p.update(t, dt); } };
}
/** 會走動、坐下與工作的鎮民 */
export const FOLK = ['luka', 'uma', 'hakan', 'petta', 'dongo'];
export const createFolk = id => who(id, FOLK.indexOf(id) + 1);
