import test from 'node:test';
import assert from 'node:assert/strict';
import { initialQuality, sampleQuality, trimOf, trims, maxTrim } from '../quality.js';

test('the device picks the level unless a known one is asked for', () => {
  assert.equal(initialQuality(true), 'phone');
  assert.equal(initialQuality(false, 'ultra'), 'laptop');
  assert.equal(initialQuality(false, 'low'), 'low');
});

test('slow frames cost the trims first, then a level, and stop at the end of low', () => {
  let at = { level: 'laptop', slow: 0, trim: 0 };
  const seen = [];
  for (let i = 0; i < 4000; i++) {
    const next = sampleQuality(at.level, at.slow, 50, true, at.trim);
    if (next.level !== at.level || next.trim !== at.trim) seen.push(`${next.level} ${next.trim}`);
    at = next;
  }
  assert.deepEqual(seen, ['laptop 1', 'laptop 2', 'phone 0', 'phone 1', 'phone 2', 'low 0', 'low 1', 'low 2']);
});

test('one good frame, or a page that has just loaded, starts the count again', () => {
  assert.equal(sampleQuality('laptop', 3900, 16, true).slow, 0);
  assert.equal(sampleQuality('laptop', 3900, 50, false).slow, 0);
  assert.equal(sampleQuality('phone', 1000, 30, true).slow, 0, '30 ms is fine on a phone');
});

test('every trim is safe to look up', () => {
  assert.equal(trimOf(-1), trims[0]);
  assert.equal(trimOf(99), trims[maxTrim]);
});
