// 朝街敞開的兩家店：門前的磚拱和木廊、遠看時補上牆洞的門板，還有店面現在開著沒有。
import { Batch, box, group, iron, metal, wood } from './kit.js';
import { limestone } from './artisan.js';
import { plain } from './stucco.js';
import { scenery } from './cull.js';
import { hollows, pillars, PILLAR } from './rooms-plan.js';
import { index } from './town-plan.js';

const { sin, cos, sqrt, PI } = Math;
// 走近、屋裡也備好了才開。其餘時候門面和別家一樣。
export const opened = new Set();
const boards = new Map();
export function setPorch(id, on) {
  if (opened.has(id) === on) return false;
  opened[on ? 'add' : 'delete'](id);
  if (boards.has(id)) boards.get(id).visible = !on;
  scenery.revision++;
  return true;
}
// 補在牆洞上的那面牆。放在洞口裡面一點，近景的門面疊在外頭。
export function shutPorches(scene) {
  for (const [id, { room, half, high }] of hollows) {
    const q = index.get(id),
      root = group(scene, q.angle, q.east, 0, q.south),
      b = new Batch();
    b.b(plain, q.wall, 0, high / 2, q.depth / 2 - 0.13, half * 2, high, 0.26);
    b.finish(root, true);
    root.visible = !opened.has(room);
    root.updateMatrixWorld(true);
    boards.set(room, root);
  }
}
// 門前。b 的原點在臨街那面牆的正中，+z 朝街。
export function openFront(b, q) {
  const { style, high, half } = hollows.get(q.id),
    posts = pillars(q),
    bay = q.width / q.bays;
  if (style === 'brick') {
    const red = [0xa85c40, 0x9c4f36, 0xb5694a];
    for (const u of posts) {
      for (let k = 0; k < 9; k++) b.b(limestone, red[k % 3], u, 0.52 + k * 0.31, -0.1, PILLAR * 2 - 0.03 * (k % 2), 0.3, 0.6);
      b.b(limestone, 0xc9b28d, u, 0.19, -0.08, 0.76, 0.38, 0.74);
      b.b(limestone, 0xc9b28d, u, 3.2, -0.08, 0.74, 0.2, 0.72);
    }
    const r = bay / 2 - PILLAR,
      rise = 1.35,
      base = 3.3;
    for (let j = 0; j < 3; j++) {
      const x = posts[j] + bay / 2;
      for (let k = 0; k < 13; k++) {
        const a = ((k + 0.5) * PI) / 13;
        b.b(limestone, k === 6 ? 0xd9c19a : red[k % 3], x + (r + 0.12) * cos(a), base + (rise + 0.12) * sin(a), 0, ((Math.hypot(r * sin(a), rise * cos(a)) + 0.12) * PI) / 13 + 0.02, 0.32, 0.66, 0, 0, Math.atan2(rise * cos(a), -r * sin(a)));
      }
      // 拱圈以上砌滿。
      for (let k = 0; k < 14; k++) {
        const t = ((k + 0.5) / 14) * 2 - 1,
          y = base + rise * sqrt(1 - t * t) + 0.1;
        b.b(plain, q.wall, x + (t * bay) / 2, (y + high) / 2, -0.1, bay / 14 + 0.01, high - y, 0.42);
      }
    }
    for (const u of posts) b.b(metal, iron, u, 2.2, 0.24, 0.07, 0.5, 0.07);
    return;
  }
  // 木廊：柱、樑、斜撐，頂上一排細格。
  const oak = 0x8a5a34,
    dark = 0x5d3d24;
  for (const u of posts) {
    b.b(wood, oak, u, 1.9, -0.1, 0.34, 3.4, 0.36);
    b.b(limestone, 0xb8a686, u, 0.17, -0.1, 0.56, 0.34, 0.58);
  }
  // 側牆的牆頭包一根柱子。
  for (const s of [-1, 1]) b.b(wood, dark, s * (half - 0.15), high / 2, -0.02, 0.36, high, 0.2);
  const from = posts[0],
    to = posts.at(-1),
    long = to - from + 0.6;
  b.b(wood, dark, 0, 3.62, -0.08, long, 0.3, 0.42);
  b.b(plain, q.wall, 0, (4.02 + high) / 2, -0.14, long, high - 4.02 + 0.02, 0.36);
  b.b(wood, oak, 0, 4.06, -0.04, long, 0.12, 0.4);
  for (let k = 0, n = Math.round(long / 0.3); k < n; k++) b.b(wood, k % 2 ? 0x9d6d40 : oak, -long / 2 + ((k + 0.5) * long) / n, 3.89, -0.06, 0.06, 0.26, 0.1);
  for (let j = 0; j < 3; j++)
    for (const s of [-1, 1]) {
      const u = s < 0 ? posts[j] : posts[j + 1];
      b.beam(wood, oak, [u - s * 0.14, 2.82, -0.08], [u - s * 0.78, 3.5, -0.08], 0.13);
    }
}
