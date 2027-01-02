// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const lib = new URL('../floor-041/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => next(name === 'three' ? lib : name, ctx) });
const { cadence, legAt, airAt } = await import('./hero-gait.js');

const leg = { up: 0.42, low: 0.42, fore: 0.13, drop: 0.07, toe: 0.02 }, ground = leg.drop + leg.toe, hipY = ground + 0.84 * 0.915;
const ankle = ([hip, knee]) => ({ z: leg.up * Math.sin(hip) + leg.low * Math.sin(hip - knee), y: hipY - leg.up * Math.cos(hip) - leg.low * Math.cos(hip - knee), knee: knee * 180 / Math.PI });

for (const [name, v] of [['run', 8.2], ['sprint', 12]]) test(`${name}: short contact, flight between steps, knees that really bend`, () => {
  const { steps, stance } = cadence(v), n = 200, foot = Array.from({ length: n }, (_, i) => ankle(legAt(i / n, v, leg, hipY)));
  assert.ok(stance < 0.4 && stance > 0.12, `one foot is down ${stance} of the cycle`); // walking is above 0.5
  assert.ok(1 - stance * 2 > 0.2, 'both feet leave the ground between steps');
  assert.ok(Math.max(...foot.map((f) => f.knee)) > 85, 'the heel folds up behind');
  assert.ok(Math.max(...foot.map((f) => f.y)) > ground + 0.25, 'the foot is carried well clear of the ground');
  const a = foot[Math.round(n * stance * 0.3)], b = foot[Math.round(n * stance * 0.7)], back = (a.z - b.z) / (stance * 0.4 / (steps / 2));
  assert.ok(Math.abs(back - v) < v * 0.12, `a planted foot goes back at ${back.toFixed(1)} m/s under a body moving at ${v}`);
});

test('a jump tucks the legs, then reaches for the ground', () => {
  for (const run of [0, 1]) for (const lead of [true, false]) {
    const knee = (p) => airAt(p, lead, run)[1] * 180 / Math.PI;
    assert.ok(knee(0.45) > 65, `tuck ${knee(0.45)}`); assert.ok(knee(1) < knee(0.45) - 25, `landing ${knee(1)}`);
  }
});

test('holding sprint runs at once; only a short press dodges', () => {
  // scheme 'a' of the shared bridge sends the tap on a short release; 'b' sends it on every press, before the hold
  assert.match(readFileSync(new URL('./world-ui.js', import.meta.url), 'utf8'), /\{ scheme: 'a', deadzone: 0\.18 \}/);
});
