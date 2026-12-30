// 第 85 層全層地圖：標記由遊戲狀態組成、地物由實際的碰撞與建築整理而來。node --test scripts/test_floor_085_map.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapMarks, POINT_NAMES } from '../docs/demos/floor-085/floor-map.js';
import { mapWorld, thinTrees, treeLevel } from '../docs/demos/floor-085/map-world.js';
import { Collider } from '../docs/demos/floor-085/collide.js';
import { NODES, routeDist } from '../docs/demos/floor-085/data.js';
import { minimapPois, Quest } from '../docs/demos/floor-085/quest.js';

test('only found nodes give their name and can be travelled to', () => {
  const m = mapMarks({ player: { x: 0, y: 14 }, known: new Set(['nidrat', 'lake']) });
  assert.equal(m.places.length, NODES.length);
  for (const [i, p] of m.places.entries()) { const on = ['nidrat', 'lake'].includes(p.id); assert.equal(p.can, on); assert.equal(p.found, on); assert.equal(p.label, on ? NODES[i].name : '尚未發現'); assert.deepEqual([p.x, p.y], [NODES[i].x, NODES[i].y]); }
  assert.equal(m.places[0].note, '14 m'); assert.equal(m.line, '');
});
test('the goal line gives the distance, side quests are marked as such', () => {
  const m = mapMarks({ player: { x: 0, y: 0 }, yaw: 1, known: new Set(), goals: [{ x: 30, y: 40 }, { x: 5, y: 5, side: true }], line: '找到入口' });
  assert.equal(m.line, '目標　50 m　找到入口'); assert.deepEqual(m.goals.map((g) => [g.text, g.side]), [['目標', false], ['支線', true]]); assert.equal(m.hero.angle, 1);
});
test('everyone the minimap shows has a name on the map', () => {
  const q = new Quest({ getItem: () => null, setItem() {} }); q.available = () => Object.keys(POINT_NAMES);
  const all = minimapPois(q); assert.equal(all.length, 6); for (const p of all) assert.ok(POINT_NAMES[p.id], p.id);
});
test('roofs come from the walls that stand there, also when turned', () => {
  const c = new Collider(), a = 0.6, at = (u, v) => [100 + u * Math.cos(a) - v * Math.sin(a), 50 + u * Math.sin(a) + v * Math.cos(a)];
  for (const [u, v, hx, hy] of [[0, 3, 4, 0.2], [0, -3, 4, 0.2], [4, 0, 0.2, 3], [-4, 0, 0.2, 3]]) c.addBox(...at(u, v), hx, hy, a, 'house-a');
  c.addBox(300, 0, 5, 2, 0, 'house-a'); c.addCircle(0, 0, 0.5, 'tree');
  const w = mapWorld({ collider: c, placed: [{ kind: 'house-a', x: 100, y: 50 }, { kind: 'house-a', x: 300, y: 0 }, { kind: 'bridge', x: 1, y: 2 }] });
  assert.equal(w.roofs.length, 2); const p = w.roofs[0].pts, side = (i) => Math.hypot(p[(i + 1) % 4].x - p[i].x, p[(i + 1) % 4].y - p[i].y);
  assert.deepEqual([side(0), side(1)].map((v) => +v.toFixed(2)).sort(), [6.4, 8.4]); assert.deepEqual(w.bridges, [{ x: 1, y: 2 }]);
});
test('far away fewer trees stay, spread evenly; close by every tree is drawn', () => {
  const trees = Array.from({ length: 4000 }, (_, i) => ({ x: (i * 37.7) % 900, y: (i * 91.3) % 900 })); thinTrees(trees);
  let last = 0; for (const gap of [100, 60, 30, 15, 1]) { const n = trees.filter((t) => t.level <= treeLevel(gap)).length; assert.ok(n > last, `${gap} m: ${n}`); last = n; }
  assert.equal(last, trees.length); assert.ok(trees.every((t, i) => !i || trees[i - 1].y >= t.y));
});
test('the sheet is drawn from the floor data, with no picture and no letters or signs of its own', () => {
  const src = readFileSync(new URL('../docs/demos/floor-085/map-sheet.js', import.meta.url), 'utf8');
  assert.ok(!/\.(png|jpe?g|webp)|new Image|fillText|strokeText/.test(src)); for (const k of ['LAKE', 'ROUTE', 'heightAt', 'caveDist']) assert.ok(src.includes(k), k);
  assert.ok(routeDist(NODES[3].x, NODES[3].y) < 1);
});
