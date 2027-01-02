// 瀑布造型：加速下墜、越落越寬、不縮回岩壁，緩坡溪流不算瀑布
// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// three 由瀏覽器的 importmap 提供，這裡只測不依賴它的純計算
const src = readFileSync(new URL('./disc/cataract.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const { flight, fallSheet, isFall } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent('const THREE = {}, castCliff = null;\n' + src));
const fall = { x: 0, z: 0, x1: 20, z1: 0, y0: 40, y1: 0, w: 8 };
const wall = (at) => (o, d) => (o.x - at(o.y, o.z)) / -d.x;

test('水越往下落得越快', () => {
  const t = [0, 10, 20, 30, 40].map((h) => flight(h)), step = t.slice(1).map((v, i) => v - t[i]);
  for (let i = 1; i < step.length; i++) assert.ok(step[i] < step[i - 1], `第 ${i} 段沒有加速：${step}`);
});
test('水幕越往下越寬，而且不往岩壁裡縮', () => {
  const { points: P, rows, cols } = fallSheet(fall, wall((y) => (40 - y) * 0.3));
  assert.ok(P[rows * cols].half > P[0].half * 1.2);
  for (let j = 1; j <= rows; j++) for (let i = 0; i < cols; i++) assert.ok(P[j * cols + i].x >= P[(j - 1) * cols + i].x - 1e-6);
});
test('凸出的岩階與斜向岩稜都留在水幕後面', () => {
  const rock = (y, z) => (40 - y) * 0.2 + (y < 22 + z * 0.8 ? 2.5 : 0), { points: P, rows, cols } = fallSheet(fall, wall(rock));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols - 1; i++) for (const [u, v] of [[0.5, 0], [0, 0.5], [0.5, 0.5], [0.25, 0.75]]) {
    const at = (k) => (P[j * cols + i][k] * (1 - u) + P[j * cols + i + 1][k] * u) * (1 - v) + (P[(j + 1) * cols + i][k] * (1 - u) + P[(j + 1) * cols + i + 1][k] * u) * v;
    assert.ok(at('x') >= rock(at('y'), at('z')), `岩石在 y=${at('y').toFixed(1)} 戳出水幕`);
  }
});
test('緩坡溪流不當成瀑布', () => {
  assert.equal(isFall(43, 54), true); assert.equal(isFall(55, 135), false); assert.equal(isFall(20, 45), false); assert.equal(isFall(5, 2), false);
});
