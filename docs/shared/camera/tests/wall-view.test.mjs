import test from 'node:test';
import assert from 'node:assert/strict';
import { createWallView, DEFAULTS } from '../wall-view.js';

const deg = Math.PI / 180, dt = 1 / 60, half = 30 * deg;
// A camera that looks at the hero's chest from `back` behind and `high` above his feet.
const at = (back, high) => ({ back, high, down: Math.atan2(high - 1.5, back), own: 18 * deg, half });
const play = (view, seconds, where) => { let r, most = 0, last = null; for (let i = 0; i < seconds * 60; i++) { r = view.step(dt, where); if (r && last) most = Math.max(most, Math.abs(r.down - last.down), Math.abs(r.half - last.half)); last = r; } return r && { ...r, most }; };

test('with room behind him nothing changes', () => {
  for (const [back, high] of [[8.5, 4.4], [3, 2.6], [5, 6]]) assert.equal(play(createWallView(), 1, at(back, high)), null);
});

test('close to a wall he and what is in front of him are in the picture, and it gets there evenly', () => {
  for (const [back, high] of [[0.3, 2.9], [0.5, 3.4], [0.8, 3], [1.2, 3.2]]) {
    const where = at(back, high), r = play(createWallView(), 2, where);
    const lower = r.down + r.half, upper = r.down - r.half, foe = Math.atan2(high - 1.2, back + 2.5);
    assert.ok(lower >= Math.atan2(high - 1.5, back) && upper <= foe, JSON.stringify([back, high, lower / deg, upper / deg, foe / deg]));
    assert.ok(r.down <= DEFAULTS.lowest + 1e-9 && r.half <= DEFAULTS.widest + 1e-9 && r.most <= DEFAULTS.pace * dt + 1e-9);
  }
});

test('a low camera close behind him keeps his head', () => {
  for (const [back, high] of [[0.9, 1.7], [1.1, 1.9], [1.4, 2.1]]) {
    const r = play(createWallView(), 2, at(back, high)) ?? at(back, high);
    assert.ok(r.down - r.half <= Math.atan2(high - 1.78, back), JSON.stringify([back, high, (r.down - r.half) / deg]));
  }
});

test('away from the wall, or switched off, it eases back and then lets go', () => {
  const view = createWallView(); play(view, 1, at(0.3, 2.9));
  assert.equal(play(view, 2, at(8.5, 4.4)), null);
  play(view, 1, at(1.2, 3.2)); assert.equal(play(view, 2, { ...at(3, 2.6), on: false }), null);
});

test('a player who tilts the view down himself keeps that tilt', () => {
  const where = { back: 3, high: 9, down: 68 * deg, own: 70 * deg, half };
  assert.equal(play(createWallView(), 1, where), null);
});
