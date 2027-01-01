// AI-assisted local regression for the frame governor. Run with: node --test docs/demos/floor-015/perf.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createScaleController, pixelRatioLimit } from './frame-governor.js';

const run = (c, ms, seconds) => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (c.sample(ms / 1000)) changes++;
  return changes;
};

test('pixel ratio respects device, cap and pixel budget', () => {
  assert.equal(pixelRatioLimit(1920, 1080, 1, 1, 2_100_000), 1);
  assert.equal(pixelRatioLimit(900, 400, 3, 1, 950_000), 1);
  const uhd = pixelRatioLimit(3840, 2160, 1, 1, 2_100_000);
  assert.ok(3840 * 2160 * uhd * uhd <= 2_100_001);
});

test('60 Hz play never lowers the resolution, isolated hitches are ignored', () => {
  const c = createScaleController();
  run(c, 16.7, 20);
  c.sample(0.6);
  c.sample(0.12);
  run(c, 16.7, 20);
  assert.equal(c.scale, 1);
});

test('steady slowness steps down a few times and stops at the floor', () => {
  const c = createScaleController();
  const changes = run(c, 40, 60);
  assert.ok(changes <= 3, `${changes} canvas reallocations`);
  assert.equal(c.scale, 0.65);
});

test('resolution recovers on a 60 Hz display once frames are fast again', () => {
  const c = createScaleController();
  run(c, 25, 4);
  assert.ok(c.scale < 1);
  run(c, 16.7, 40);
  assert.equal(c.scale, 1);
});

test('a raise answered by a slowdown pauses raising instead of see-sawing', () => {
  const c = createScaleController();
  let changes = 0;
  // 60 s on a machine that only holds 60 FPS below full scale.
  for (let t = 0; t < 60_000;) {
    const ms = c.scale > 0.95 ? 25 : 16.7;
    if (c.sample(ms / 1000)) changes++;
    t += ms;
  }
  assert.ok(changes <= 3, `${changes} changes in 60 s`);
});

test('Windows 125 % scaling still draws every 1080p pixel, and a slow GPU keeps its old lowest size', () => {
  assert.equal(pixelRatioLimit(1536, 864, 1.25, 2, 2_100_000), 1.25);
  const c = createScaleController();
  c.setFloor(0.65 / 1.25);
  for (let i = 0; i < 2000; i++) c.sample(0.05);
  assert.ok(Math.abs(c.scale * 1.25 - 0.65) < 1e-9);
});
