// 第 16 層迷根林的版面：房間、通道、五處水潭、藤幕與地勢。只有數字，畫面在 rootmaze.js，規則在 hunt.js。
// 迷根林離濕木林很遠（共用同一套座標），由鐵閘轉場進出；中心 z 取 582 的倍數，水面的高度圖才能直接換一張接著用。
// ai_assisted: true，human_reviewed: false。
import { createMaze } from './maze.js';

const ROOMS = {
  camp: [0, 78, 8.6], a: [0, 56, 4.8], b: [-27, 54, 4.6], c: [27, 60, 4.6], p1: [-14, 28, 9.4], d: [24, 35, 4.8], e: [-50, 40, 4.6], f: [50, 45, 4.6],
  p2: [42, 12, 9.4], g: [7, 7, 4.8], p3: [-39, 6, 9.8], h: [-73, 31, 4.4], den1: [-81, 0, 9.6], i: [75, 33, 4.4], den5: [81, 4, 9.6], j: [-13, -11, 4.6], k: [20, -14, 4.6],
  p4: [2, -37, 9.6], l: [-39, -25, 4.6], m: [58, -15, 4.6], p5: [47, -43, 9.4], n: [-68, -34, 4.4], den2: [-55, -65, 9.6], o: [-21, -60, 4.4], den3: [3, -81, 9.6], q: [28, -60, 4.4], den4: [67, -75, 9.6], r: [83, -36, 4.4],
  x1: [-45, 68, 3.8], x2: [48, 71, 3.8], x3: [6, 35, 3.6], x4: [-59, 15, 3.8], x5: [-58, -14, 3.8], x6: [-20, -36, 3.8], x7: [27, -36, 3.6], x8: [24, 6, 3.6], x9: [61, 17, 3.6], x10: [63, -53, 3.6], x11: [-45, -45, 3.8], x12: [3, -58, 3.6], x13: [-70, 53, 3.8], x14: [70, 55, 3.8],
};
const PATHS = [
  ['camp', 'a', 1.6], ['a', 'b', -3], ['a', 'c', 3], ['a', 'd', -3.4], ['a', 'x3', 2.4], ['b', 'e', 3], ['b', 'p1', 3], ['b', 'x1', -2], ['c', 'f', -3], ['c', 'x2', 2], ['d', 'g', 3.4], ['d', 'p2', -2.6], ['c', 'd', 2.6], ['e', 'h', 3], ['e', 'p3', -3], ['e', 'x13', -2],
  ['h', 'den1', -3], ['f', 'i', 3], ['f', 'x14', -2], ['i', 'den5', 3], ['f', 'x9', -2.6], ['p1', 'g', -2.6], ['g', 'j', 2.4], ['g', 'x8', -1.6], ['p2', 'm', 3], ['p3', 'l', 2.6], ['p3', 'x4', 1.8], ['j', 'p4', -2.4], ['j', 'l', 3.4], ['g', 'k', -2.8], ['k', 'p4', 2.6], ['k', 'm', -3.4], ['k', 'x7', 1.6],
  ['l', 'n', 3], ['l', 'x6', -2.4], ['l', 'x11', 2], ['n', 'x5', -2], ['m', 'p5', 2.6], ['m', 'r', 3], ['n', 'den2', 3], ['p4', 'o', -2.6], ['o', 'x12', 2], ['o', 'den2', -3], ['o', 'den3', 2.4], ['p5', 'q', 2.6], ['q', 'den3', 2.4], ['p5', 'x10', -1.2], ['r', 'den4', 3.4], ['r', 'den5', 3.2], ['n', 'den1', -3],
];
const OUT = { den1: [-1, 0], den2: [-.62, -.78], den3: [0, -1], den4: [.4, -.92], den5: [1, 0] };
/** 每處水潭後面都有一條往牆裡去的水道，人過不去，鱷魚可以 */
for (const [id, d] of Object.entries(OUT)) { const [x, z, r] = ROOMS[id], l = Math.hypot(...d), [u, v] = d.map(k => k / l); d[0] = u; d[1] = v; ROOMS['t' + id] = [x + u * (r + 2), z + v * (r + 2), 1.5]; PATHS.push([id, 't' + id, 0, 1.9]); }
export const maze = createMaze({ x: 0, z: -1164, half: 98, rooms: ROOMS, paths: PATHS });
const W = (x, z) => [x + maze.x, z + maze.z];

/** 五處水潭。feats 依序是：潭邊有沒有花、水裡有沒有舊鐵器、夜裡有沒有螢菇的光。五組都不同，三條情報湊齊就只剩一處 */
export const DENS = [
  { id: 'den1', feats: [1, 0, 0], name: { zh: '白蓮潭', en: 'White Lotus Pool' } },
  { id: 'den2', feats: [0, 1, 0], name: { zh: '沉輪潭', en: 'Sunken Wheel Pool' } },
  { id: 'den3', feats: [0, 0, 1], name: { zh: '螢菇潭', en: 'Glowcap Pool' } },
  { id: 'den4', feats: [1, 1, 0], name: { zh: '鏽蓮潭', en: 'Rustlotus Pool' } },
  { id: 'den5', feats: [0, 1, 1], name: { zh: '燐輪潭', en: 'Ghostwheel Pool' } },
].map(d => { const [x, z, r] = ROOMS[d.id], [cx, cz] = W(x, z), [u, v] = OUT[d.id]; return { ...d, x: cx, z: cz, r, u, v, pool: [cx + u * 3.7, cz + v * 3.7], hole: [cx + u * (r + .5), cz + v * (r + .5)], yaw: Math.atan2(u, v) }; });
export const CAMP = { ...maze.room('camp'), r: 8.6 };
/** 藤幕擋住的近路：揮劍砍開就能穿過去 */
export const CURTAINS = [['c', 'd', .52], ['j', 'l', .5], ['q', 'den3', .42], ['r', 'den5', .5], ['n', 'den1', .5]].map(([a, b, t]) => { const l = maze.lines.find(q => q.a === a && q.b === b).pts, i = Math.min(l.length - 2, Math.floor(t * (l.length - 1))), [x0, z0] = l[i], [x1, z1] = l[i + 1], [x, z] = W((x0 + x1) / 2, (z0 + z1) / 2); return { id: `${a}-${b}`, x, z, yaw: Math.atan2(x1 - x0, z1 - z0), off: false }; });
export const PATROLS = ['p1', 'p2', 'p3', 'p4', 'p5'].map(id => ({ id, ...maze.room(id) }));
/** 死路盡頭：前人留下的補給箱（點著鹽燈），以及失蹤測繪隊的東西 */
export const CACHES = ['x1', 'x5', 'x10', 'x12', 'x13'].map(id => ({ id, ...maze.room(id) }));
export const LOST = ['x2', 'x4', 'x7', 'x11'].map(id => ({ id, ...maze.room(id) }));

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
/** 地勢：路面是及踝的積水與泥，牆腳往上堆成土堤，巡邏據點微微隆起，水潭後半深過人頂 */
export function mazeHeight(X, Z) {
  const x = X - maze.x, z = Z - maze.z, d = maze.at(x, z); let h = -.15 + Math.sin(x * .31 + Math.sin(z * .23) * 1.4) * .1 + Math.sin(z * .41 + x * .17) * .08;
  if (d > -1.4) h += smooth(-1.4, 2.8, d) * 2.3 - smooth(3.5, 11, d) * 1.1 + Math.sin(x * .9) * Math.sin(z * .8) * .14 * smooth(-1, 1.5, d);
  const c = Math.hypot(X - CAMP.x, Z - CAMP.z); if (c < 11) h = Math.max(h, h + (.36 - h) * smooth(10.5, 6, c));
  for (const p of PATROLS) { const q = Math.hypot(X - p.x, Z - p.z); if (q < 9) { h += smooth(8.6, 3.5, q) * .3; break; } }
  for (const p of DENS) { const q = Math.hypot(X - p.pool[0], Z - p.pool[1]); if (q > 14) continue; if (q < 6) h = Math.min(h, h + (-2.5 - h) * smooth(6, 3.2, q)); const a = (X - p.hole[0]) * p.u + (Z - p.hole[1]) * p.v, e = Math.hypot(Math.max(0, Math.abs(a - .6) - 2.4), (X - p.hole[0]) * -p.v + (Z - p.hole[1]) * p.u); if (e < 3.2) { h = Math.min(h, h + (-2 - h) * smooth(3.2, 1.5, e)); break; } }
  return h;
}
