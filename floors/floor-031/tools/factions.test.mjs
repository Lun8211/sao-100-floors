// The three sides: who comes, joining, thinking it over, changing sides and what that costs.
//   node --test floors/floor-031/tools/factions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFactions, ENOUGH, inCol, LIKED_BY, POINTS, sideFlags, SIDES, visitors } from '../../../docs/demos/floor-031/quests/factions.js';
import { gateFor } from '../../../docs/demos/floor-031/quests/castle-gate.js';

const ALL = Object.keys(SIDES);

test('Who comes follows the trial and the karma, and somebody always comes', () => {
  assert.deepEqual(visitors(null, 0), []);
  assert.deepEqual(visitors('honorable', 20), ['order', 'merchants']); assert.deepEqual(visitors('tactical', 0), ['merchants']); assert.deepEqual(visitors('dirty', -25), ['market']);
  assert.deepEqual(visitors('honorable', 9), ['merchants'], 'Lu Hengshan wants karma of 10'); assert.deepEqual(visitors('honorable', -20), ['market'], 'Bai Xiaoman deals with nobody below -19');
  for (const outcome of Object.keys(LIKED_BY)) for (let karma = -120; karma <= 120; karma++) assert.ok(visitors(outcome, karma).length, `${outcome} ${karma}`);
});

test('Better terms from 2 points on: the place one sleeps in helps or costs', () => {
  const rate = (points, opinion) => createFactions().rate('order', points, opinion); assert.equal(ENOUGH, 2);
  assert.deepEqual([-1, 0, 1].map((o) => rate(POINTS.law, o)), ['basic', 'better', 'better']); assert.deepEqual([-1, 0, 1].map((o) => rate(POINTS.reason, o)), ['basic', 'basic', 'better']);
  assert.deepEqual([-1, 0, 1].map((o) => rate(POINTS.gain, o)), ['basic', 'basic', 'basic']); assert.deepEqual([-1, 0, 1].map((o) => rate(POINTS.deal, o)), ['better', 'better', 'better'], 'what was paid for holds anywhere');
  const f = createFactions(); f.rate('order', 0); assert.equal(f.rate('order', 9), 'basic', 'the first talk settles it');
});

test('Thinking it over is written down, and goes when one joins or refuses', () => {
  const f = createFactions(); f.consider('order'); f.consider('merchants'); assert.deepEqual(f.codes, ['Order', 'Neutral']); f.refuse('merchants'); assert.deepEqual(f.codes, ['Order']); assert.ok(f.join('order')); assert.deepEqual(f.codes, []); assert.equal(f.code, 'Order'); assert.equal(f.standing('merchants'), 0, 'a refusal costs nothing');
});

test('Changing sides needs a yes; it costs one step and the terms, once and for good', () => {
  const f = createFactions(); f.rate('order', 2); f.join('order'); assert.equal(f.better, true); assert.equal(f.leaves('merchants'), 'order'); assert.equal(f.join('merchants'), false, 'not without a yes'); assert.equal(f.joined, 'order'); assert.equal(f.standing('order'), 0);
  f.rate('merchants', 2); assert.ok(f.join('merchants', true)); assert.equal(f.standing('order'), -1); assert.equal(f.termsOf('order'), 'none'); assert.equal(f.reproach('order'), true); assert.equal(f.reproach('order'), false, 'said once');
  for (let i = 0; i < 4; i++) { f.join('order', true); f.join('merchants', true); } assert.equal(f.standing('order'), -1, 'never twice'); assert.equal(f.standing('merchants'), -1); assert.equal(f.better, false, 'the terms do not come back'); f.rate('merchants', 9); assert.equal(f.better, false);
});

test('Once the second act has begun nobody joins or changes any more', () => {
  let closed = false; const f = createFactions({ closed: () => closed }); f.join('order'); closed = true; f.consider('market'); assert.deepEqual(f.considering, []); assert.equal(f.join('merchants', true), false); assert.equal(f.joined, 'order');
});

test('What is saved comes back the same, and nonsense does no harm', () => {
  const f = createFactions(); f.rate('order', 2); f.join('order'); f.consider('market'); f.join('merchants', true); const saved = JSON.parse(JSON.stringify(f.save())); assert.deepEqual(createFactions({ saved }).save(), saved);
  for (const bad of [null, {}, { joined: 'x', considering: 'order', left: [1], cold: {}, terms: { order: 'gold', x: 'better' } }, { joined: 'toString', terms: null }]) { const g = createFactions({ saved: bad }); assert.equal(g.joined, null); assert.deepEqual(g.considering, []); assert.equal(g.termsOf('order'), 'basic'); }
});

test('The guards at the gate go by the side one has joined, not by who likes the player', () => {
  const f = createFactions(); const gate = (karma) => gateFor({ karma, joined: f.code, invited: f.considering.includes('order') || f.hasLeft('order') });
  assert.equal(gate(5).guest, false); f.consider('order'); assert.equal(gate(5).guest, true, 'asked to join: the karma may have fallen'); assert.equal(gate(-49).guest, true); assert.equal(gate(-50).guest, false);
  f.join('order'); assert.equal(gate(5).open, true); f.join('merchants', true); assert.deepEqual([gate(20).open, gate(20).guest], [false, true]);
});

test('Names, flags and money', () => {
  for (const side of ALL) { assert.deepEqual(sideFlags(side), [SIDES[side].flag]); assert.deepEqual(sideFlags(side, true), [SIDES[side].flag, 'flag_f031_side_terms_won']); } assert.deepEqual(sideFlags(null), []);
  assert.deepEqual(ALL.map((side) => SIDES[side].faction), ['Order', 'Neutral', 'Black Market']); assert.equal(inCol(16500), '16,500 Col'); assert.equal(inCol(600), '600 Col');
});
