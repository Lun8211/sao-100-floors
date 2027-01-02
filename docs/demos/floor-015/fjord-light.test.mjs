// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { skyMoved, weatherBlend, caveWeight, eveningWeight } from './fjord-light.js';

const sun = elevation => ({ x: Math.cos(elevation), y: Math.sin(elevation), z: 0 });

test('stationary observer keeps tiny sky drift cached, then gets a new shadow', () => {
  const baked = sun(0.18);
  assert.equal(skyMoved(sun(0.181), baked, 120), false);
  assert.equal(skyMoved(sun(0.19), baked, 0.1), false);
  assert.equal(skyMoved(sun(0.19), baked, 0.5), true);
  assert.equal(skyMoved(baked, baked, 10000), false);
});

test('clock jump and first bake bypass the refresh interval', () => {
  assert.equal(skyMoved(sun(0.1), sun(0.9), 0), true);
  assert.equal(skyMoved(sun(0.1), { x: 0, y: 0, z: 0 }, 0), true);
});

test('weather fade has the same duration at 24, 60 and 120 fps', () => {
  for (const fps of [24, 60, 120]) {
    let clear = 1;
    for (let frame = 0; frame < fps; frame++) clear = weatherBlend(clear, 0.12, 1 / fps);
    assert.ok(Math.abs(clear - (0.12 + 0.88 * 0.98 ** 60)) < 1e-10);
  }
  assert.equal(weatherBlend(1, 0.12, 0), 1);
  assert.equal(weatherBlend(0.12, 1, 100), 1);
});

test('day grade returns on both sides of the cave without a boundary step', () => {
  const cave = [10, 0, -20], sky = { sunDir: { y: 0.6 }, night: 0 };
  const path = Array.from({ length: 1201 }, (_, i) => eveningWeight(sky,
    caveWeight({ x: i / 10 - 50, z: -20, y: 22 }, cave), 'afternoon'));
  assert.deepEqual([path[0], path[600], path.at(-1)], [0, 1, 0]);
  assert.ok(path.slice(1).every((v, i) => Math.abs(v - path[i]) < 0.008));
  assert.equal(caveWeight({ x: 10, z: -20, y: 72 }, cave), 0);
});

test('continuous sunset reaches the retained evening curve before moonrise', () => {
  let last = 0;
  for (let i = 500; i >= -200; i--) {
    const w = eveningWeight({ sunDir: { y: i / 1000 }, night: i < 0 ? 1 : 0 }, 0, 'afternoon');
    assert.ok(w >= last && w - last < 0.007);
    last = w;
  }
  assert.equal(last, 1);
});
