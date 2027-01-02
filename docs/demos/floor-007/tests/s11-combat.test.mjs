import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hpMax, expToNext, expScale, hpBarState, addProficiency, createS11Combat } from '../s11-combat.js';

test('HP curve anchors (CORE_MECHANICS_SPEC §2)', () => {
  assert.equal(hpMax(1), 342);
  assert.ok(Math.abs(hpMax(78) - 14500) < 60, hpMax(78));
  assert.ok(hpMax(15) > 2400 && hpMax(15) < 2520);
});
test('EXP curve + level-gap decay', () => {
  assert.equal(expToNext(1), 120);
  assert.equal(expScale(20, 20), 1);
  assert.equal(expScale(20, 12), 0.1);
  assert.equal(expScale(20, 8), 0);
});
test('HP bar thresholds + proficiency cap', () => {
  assert.equal(hpBarState(0.5), 'green');
  assert.equal(hpBarState(0.49), 'amber');
  assert.equal(hpBarState(0.19), 'red');
  assert.equal(addProficiency(999, 3), 1000);
  assert.equal(addProficiency(10, 99), 13);
});
test('combat bundle wires combat-core判定', () => {
  const c = createS11Combat({ level: 1 });
  assert.equal(c.hp, 342);
  assert.equal(c.barState(), 'green');
  assert.equal(c.parry({ now: 0, parryUntil: 280, facingDot: 1, parryable: true }).ok, true);
  assert.equal(c.parry({ now: 0, parryUntil: 280, facingDot: -1, parryable: true }).ok, false);
  assert.equal(c.switcher.damageTarget(0), 'player');
  c.switcher.trigger(0);
  assert.equal(c.switcher.damageTarget(100), 'ally');
});
