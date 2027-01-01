// AI-assisted local regression. Run with node --test boss-moves.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_MOVES, OPENINGS, HARMLESS, pickString } from './boss-moves.js';
import { HERO_MOVES, BEAT, hitsBetween, clipAt, chargeMult, dodgeWay } from './hero-moves.js';

test('every blow that hurts is announced for at least 0.9 s, follow-ups too', () => {
  for (const [id, m] of Object.entries(BOSS_MOVES)) if (!HARMLESS.has(id)) assert.ok(m.windup >= 0.9, id);
  for (const list of Object.values(OPENINGS)) for (const o of list) for (const id of o.moves) assert.ok(BOSS_MOVES[id], id);
});

// 2026-12-31: Crassus was rebuilt, with new moves and openings that depend on distance, so every distance is rolled here.
test('every opening can come up, and none repeats at once while another fits', () => {
  let seed = 7;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const phase of [1, 2, 3]) {
    const seen = new Set();
    for (const dist of [6, 12, 18, 25]) {
      let last = '';
      for (let i = 0; i < 1500; i++) {
        const moves = pickString({ phase, hp: 0.05, dist, columns: 3, last }, roll).join();
        assert.notEqual(moves, last);
        seen.add(last = moves);
      }
    }
    assert.equal(seen.size, OPENINGS[phase].length);
  }
});

test('nothing asks for a column that is gone, and combinations wait for lower HP', () => {
  for (const dist of [6, 12, 18, 25]) for (let i = 0; i < 400; i++) {
    assert.ok(!pickString({ phase: 2, hp: 0.3, dist, columns: 0 }, () => i / 400).includes('fell'));
    assert.equal(pickString({ phase: 1, hp: 1, dist }, () => i / 400).length, 1);
  }
});

test('the same seed gives the same fight on every machine', () => {
  const play = () => { let seed = 99; const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let last = ''; return Array.from({ length: 60 }, (_, i) => (last = pickString({ phase: 1 + i % 3, hp: 0.4, dist: 5 + i % 20, columns: 2, last }, roll).join())); };
  assert.deepEqual(play(), play());
});

const total = (m) => m.hits.reduce((sum, [, x]) => sum + x, 0);
test('more moves, same strength: a full string hits as hard per second as the old single swing', () => {
  for (const [weapon, chain] of Object.entries(HERO_MOVES.light)) {
    const time = chain.reduce((sum, m) => sum + m.dur * m.next, 0), damage = chain.reduce((sum, m) => sum + total(m), 0);
    assert.ok(Math.abs(damage * BEAT / time - 1) < 0.02, weapon);
    assert.ok(Math.abs(total(HERO_MOVES.skill[weapon]) - 1) < 1e-9, `${weapon} skill keeps its total`);
  }
});

test('each blow of a move lands exactly once at any frame rate, and before the next move may start', () => {
  const all = [...Object.values(HERO_MOVES.light).flat(), ...Object.values(HERO_MOVES.skill), ...Object.values(HERO_MOVES.second), HERO_MOVES.charge.release, HERO_MOVES.counter, HERO_MOVES.riposte];
  for (const m of all) {
    for (const fps of [20, 60, 144]) {
      let k = 0, n = 0;
      while (k < 1) { const to = Math.min(1, k + 1 / fps / m.dur); n += hitsBetween(m, k, to).length; k = to; }
      assert.equal(n, m.hits.length);
    }
    assert.ok(m.hits.at(-1)[0] < (m.next ?? 1));
    for (let k = 0; k <= 1; k += 0.05) { const [, a, b] = clipAt(m, k); assert.ok(a <= k + 1e-9 && k <= b + 1e-9); }
  }
});

test('a charge grows with the hold and stops growing; dodges follow the stick', () => {
  assert.ok(chargeMult(0.3) < chargeMult(0.6) && chargeMult(0.6) < chargeMult(0.95));
  assert.equal(chargeMult(5), chargeMult(HERO_MOVES.charge.full));
  assert.deepEqual([dodgeWay(1, 0), dodgeWay(0, 1), dodgeWay(0, -1), dodgeWay(-1, 0), dodgeWay(0, 0)], ['forward', 'right', 'left', 'back', 'back']);
});
