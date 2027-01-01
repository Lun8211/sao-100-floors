// 看不到的地方不把貼圖留在顯示卡：走遠就放掉，走近之前先一張一張放回去（共用 docs/shared/texture-rest/texture-rest.js）。
// 這裡只列出本層哪些東西在哪裡才看得到；距離和 world.js 決定要不要畫的規則相同，所以放掉的一定是沒在畫的。
import { createPlaceRest } from '../../shared/texture-rest/texture-rest.js';

const FOLK = [140, 50], FLOWER = [140, 55], FOE = [130, 45], BOSS = 220, BLD = 15, ARCH = 44; // 和 story.js、lantern-flowers.js、fight.js、models.js、world.js 一致：[桌機, 手機]

export function createFloorRest({ renderer, scene, camera, state, low, far, pieces, props, look, story, foes, boss, townsfolk, town, flowers, blds, merged, sky, heroes }) {
  const i = low ? 1 : 0, fromHero = (x, y) => Math.hypot(state.x - x, state.y - y), fromCam = (x, y) => Math.hypot(camera.position.x - x, camera.position.z + y);
  // 街上的人走路的動作存在一張數字表裡，由著色器讀，材質上看不到，所以另外點名
  const places = pieces.map((p) => ({ list: () => p.list.flatMap((o) => (o.material?.map?.isDataTexture ? [o, o.material.map] : [o])), near: (m) => fromHero(...p.at) < p.r + m }));
  for (const n of [...Object.values(story.npcs), ...story.folk]) places.push({ list: () => [n.g], near: (m) => fromHero(n.g.position.x, -n.g.position.z) < FOLK[i] + m });
  places.push({ list: () => foes.list.map((f) => f.g), near: (m) => foes.list.some((f) => fromCam(f.x, f.y) < FOE[i] + m) });
  places.push({ list: () => flowers.meshes, near: (m) => flowers.spots.some((p) => fromCam(p.x, p.y) < FLOWER[i] + m) });
  places.push({ list: () => [boss.g], near: (m) => fromCam(boss.x, boss.y) < BOSS + m });
  places.push({ list: () => [...townsfolk.meshes.values()].flatMap((m) => [m, renderer.properties.get(m.material).uniforms?.vat?.value].filter(Boolean)), near: (m) => fromHero(0, 0) < town + m });
  for (const b of blds.placed) if (!b.merged) places.push({ list: () => [b.g], near: (m) => fromCam(b.x, b.y) < (low && b.kind === 'bridge' ? ARCH : far + BLD) + m });
  // 小道具沿湖岸與路邊分格，照外框球算
  for (const o of props) places.push({ list: () => [o], near: (m) => { const s = o.boundingSphere ?? (o.computeBoundingSphere(), o.boundingSphere); return s.center.distanceTo(camera.position) - s.radius < look().props + m; } });
  // 合併的房舍與拱橋：整塊超出鏡頭的最遠距離就不會畫
  for (const o of merged) { const s = o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); places.push({ list: () => [o], near: (m) => fromCam(s.center.x, -s.center.z) - s.radius < camera.far + m }); }
  // 只在陰影貼圖出現的合批網格，跟著投影的那幾樣東西
  const owner = new Map(); for (const p of places) for (const o of p.list()) owner.set(o, [...owner.get(o) ?? [], p]);
  const ownersOf = (o) => { for (; o; o = o.parent) if (owner.has(o)) return owner.get(o); return null; };
  for (const s of scene.getObjectByName('static-shadows')?.children ?? []) {
    const of = s.material.map && s.userData.refs.map(ownersOf); if (!of || of.includes(null)) continue;
    const mine = [...new Set(of.flat())]; places.push({ list: () => [s], near: (m) => mine.some((p) => p.near(m)) });
  }
  // 沒在場上的主角；日夜只有一張天空在用
  for (const h of heroes) places.push({ list: () => (h.holder ? [h.holder] : []), near: () => !h.holder || !!h.holder.parent });
  places.push({ list: () => [sky.day], near: () => !state.night }, { list: () => [sky.night], near: () => state.night });
  return createPlaceRest({ scene, places, up: (t) => renderer.initTexture(t) });
}
