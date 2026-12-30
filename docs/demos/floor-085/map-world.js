// 全層地圖的地物：由遊戲實際擺好的建築、碰撞盒與樹木整理成平面形狀，所以地圖不會和世界對不上。純計算。
import { routeDist } from './data.js';

const LEVELS = [96, 60, 38, 24, 14, 0]; // 遠看時每隔幾公尺留一棵樹；0 是全部

/** 把同一棟的碰撞盒合成一個外框（四個角） */
function outline(boxes) {
  const main = boxes.reduce((a, b) => (b.hx * b.hy > a.hx * a.hy ? b : a)), { c, s } = main;
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const b of boxes) for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const x = b.cx + i * b.hx * b.c - j * b.hy * b.s, y = b.cy + i * b.hx * b.s + j * b.hy * b.c, u = x * c + y * s, v = -x * s + y * c;
    x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
  }
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([u, v]) => ({ x: u * c - v * s, y: u * s + v * c }));
}

/** 每棵樹在多遠看時還留著：間距大的層先挑，挑過的層都含在更近的層裡 */
export function thinTrees(trees) {
  const left = new Set(trees);
  LEVELS.forEach((gap, level) => {
    const used = new Set();
    if (gap) for (const t of trees) if (!left.has(t)) used.add(`${Math.floor(t.x / gap)},${Math.floor(t.y / gap)}`);
    for (const t of left) {
      const k = gap && `${Math.floor(t.x / gap)},${Math.floor(t.y / gap)}`;
      if (gap && used.has(k)) continue;
      if (gap) used.add(k); t.level = level; left.delete(t);
    }
  });
  return trees.sort((a, b) => b.y - a.y); // 由北往南畫，南邊的蓋在上面
}
export const treeLevel = (gap) => { const i = LEVELS.findIndex((g) => g <= gap); return i < 0 ? LEVELS.length - 1 : i; };

/**
 * collider：碰撞；placed：擺好的建築 [{kind,x,y}]；forest：[{kind:'tree_pine'…, arr:[{x,y,s}]}]
 * 回傳 { roofs, walls, pillars, ruins, water, trees }，形狀都是地圖公尺座標
 */
export function mapWorld({ collider, placed, forest = [] }) {
  const shapes = [...new Set([...collider.grid.values()].flat())], boxes = shapes.filter((o) => !o.t);
  const corners = (b) => outline([b]), tagged = (...tags) => boxes.filter((b) => tags.includes(b.tag));
  const roofs = [];
  for (const kind of ['house-a', 'house-b', 'ab', 'shop', 'inn']) {
    const at = placed.filter((p) => p.kind === kind).map((p) => ({ ...p, boxes: [] }));
    for (const b of tagged(kind)) at.map((p) => ({ p, d: Math.hypot(p.x - b.cx, p.y - b.cy) })).sort((a, b) => a.d - b.d)[0]?.p.boxes.push(b);
    for (const p of at) if (p.boxes.length) roofs.push({ kind, pts: outline(p.boxes) });
  }
  const trees = thinTrees(forest.flatMap((k) => k.arr.map((t) => ({ x: t.x, y: t.y, s: t.s, kind: k.kind, road: routeDist(t.x, t.y) }))));
  return {
    roofs, trees,
    walls: tagged('gate', 'stele', 'wall', 'grotto').map(corners), ruins: tagged('ruin').map(corners), water: tagged('channel').map(corners),
    pillars: shapes.filter((o) => o.t && o.tag === 'pillar').map(({ x, y, r }) => ({ x, y, r })),
    bridges: placed.filter((p) => p.kind === 'bridge').map(({ x, y }) => ({ x, y })),
  };
}
