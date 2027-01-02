// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { lampLevel, LAMP_HOURS as H } from './disc/lamp-hours.js';

test('lanterns: out by day, lit at dusk, full at night, dimmed late, out again after sunrise', () => {
  assert.equal(lampLevel(0.47, 13.5), H.day);
  assert.ok(Math.abs(lampLevel(0.16, 16) - H.evening) < 0.01);
  assert.ok(Math.abs(lampLevel(-0.6, 21.5) - H.night) < 1e-9);
  assert.ok(Math.abs(lampLevel(-0.8, 2) - H.late) < 1e-9);
  assert.equal(lampLevel(0.30, 9), H.day);
});

test('lanterns: brightness never jumps while a day passes', () => {
  let was = null;
  for (let m = 0; m <= 24 * 60; m++) {
    const hour = m / 60 % 24, sunY = Math.sin((hour - 12) / 12 * Math.PI + Math.PI / 2) * 0.62 - 0.09, l = lampLevel(sunY, hour);
    assert.ok(l >= H.day - 1e-9 && l <= H.night + 1e-9);
    if (was !== null) assert.ok(Math.abs(l - was) < 0.05, `jump at ${hour.toFixed(2)} h`);
    was = l;
  }
});
