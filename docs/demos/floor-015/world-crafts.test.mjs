// AI-assisted local regression. Run with node --test world-crafts.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSmithy, enhanceLevel, enhanceMult, yieldOf, MAX_ENHANCE } from './world-crafts.js';

const rich = () => ({ col: 1e6, items: {}, materials: {}, forge: null });
/** Makes the roll certain (0) or hopeless (1) for one test. */
const roll = (t, value) => { const real = Math.random; Math.random = () => value; t.after(() => { Math.random = real; }); };
const stock = (state, next) => Object.fromEntries(Object.keys(next.inputs).map((k) => [k, (state.materials[k] = 999)]));

test('a forged weapon pays the shown price once and its level survives a reload', (t) => {
  roll(t, 0);
  const st = rich(), smithy = createSmithy(st), next = smithy.next('rapier');
  const before = stock(st, next);
  assert.equal(smithy.enhance('rapier', { quality: 'normal', opId: 'a' }).success, true);
  assert.equal(st.col, 1e6 - next.fee);
  for (const [k, n] of Object.entries(next.inputs)) assert.equal(st.materials[k], before[k] - n);

  const paid = st.col;
  smithy.enhance('rapier', { quality: 'normal', opId: 'a' });
  assert.equal(st.col, paid, 'the same press never pays twice');
  assert.equal(smithy.level('rapier'), 1);

  const again = createSmithy({ ...st, forge: JSON.parse(JSON.stringify(st.forge)) });
  assert.equal(again.level('rapier'), 1);
  assert.equal(again.level('hammer'), 0, 'other weapons keep their own level');
});

test('a failed try keeps the level, and nothing happens without the money', (t) => {
  roll(t, 0);
  const st = rich(), smithy = createSmithy(st);
  for (let i = 0; i < MAX_ENHANCE; i++) { stock(st, smithy.next('rapier')); st.col = 1e6; smithy.enhance('rapier', { opId: 'up' + i }); if (smithy.level('rapier') === 5) break; }
  const level = smithy.level('rapier');
  Math.random = () => 0.9999;
  stock(st, smithy.next('rapier'));
  assert.equal(smithy.enhance('rapier', { opId: 'unlucky' }).success, false);
  assert.equal(smithy.level('rapier'), level);

  st.col = 0;
  assert.equal(smithy.next('rapier').ready, false);
  assert.equal(smithy.enhance('rapier', { opId: 'poor' }).ok, false);
  assert.equal(st.col, 0);
  assert.equal(smithy.level('rapier'), level);
});

test('damage grows by the level, and saves without a forge count as +0', () => {
  assert.equal(enhanceLevel(null, 'rapier'), 0);
  assert.equal(enhanceLevel({ gear: 'broken' }, 'rapier'), 0);
  assert.equal(enhanceMult(0), 1);
  assert.ok(enhanceMult(MAX_ENHANCE) < 1.3, 'the cap stays a modest help');
});

test('leaving or failing a life-skill game gives nothing', () => {
  assert.equal(yieldOf(null), 0);
  assert.equal(yieldOf({ status: 'fail', quality: 'perfect' }), 0);
  assert.equal(yieldOf({ status: 'skipped', quality: 'normal' }), 1);
  assert.ok(yieldOf({ status: 'success', quality: 'perfect' }) > yieldOf({ status: 'success', quality: 'normal' }));
});
