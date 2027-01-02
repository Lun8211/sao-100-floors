import assert from 'node:assert/strict';
import test from 'node:test';
import { footing } from '../town-space.js';

const all = { gate: true, tower: true };

test('the hero stands on the slab under the south gatehouse, not in it', () => {
  for (let z = 20; z <= 32.5; z += 0.5) for (const x of [-3, 0, 3]) assert.ok(Math.abs(footing(x, z, 0.04, all) - 0.19) < 1e-9);
  assert.equal(footing(0, 18, 0.04, all), 0.04);
  assert.equal(footing(0, 34, 0.08, all), 0.08);
  assert.equal(footing(0, 24, 0.04, { gate: false, tower: true }), 0.04, 'not before the model is there');
});

test('four steps lead up to the tower door', () => {
  assert.deepEqual([105.4, 106.1, 106.7, 107.4].map(z => +footing(0, z, 0, all).toFixed(2)), [0.29, 0.56, 0.83, 1.1]);
  assert.equal(footing(0, 104.9, 0, all), 0);
  assert.equal(footing(9, 107, 0, all), 0);
});

test('no height jumps while walking', () => {
  for (let z = 19, last = null; z < 108; z += 0.02) {
    const y = footing(1, z, z < 26 ? 0.04 : 0.08, all);
    if (last !== null) assert.ok(Math.abs(y - last) < 0.03, `${z}: ${y - last}`);
    last = y;
  }
});
