// 到達地點的地名（AI 協助撰寫）。執行：node --test docs/demos/floor-015/place-titles.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CORE_TITLES, TOWN_TITLES, PlaceTitles, placeAt } from './place-titles.js';
import { LANDMARKS } from './world-data.js';
const text = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');

test('every named core zone has a title and a line in both languages', () => {
  const zones = [...text('./world-assets.js').matchAll(/'([^']+)',\s*(?:true|false),\s*'(?:basalt|wood|salt_mud)'/g)].map((m) => m[1]);
  zones.push('東岸斷崖棧道與高架木橋', '峽灣棧道與碼頭', '白殼鹽灘（0m 潮汐底谷）');
  assert.ok(zones.length > 20);
  const passage = new Set(['潮汐鹽峽崖道']); // the slope between places, not a place
  for (const z of zones) if (!passage.has(z)) assert.ok(CORE_TITLES[z.replace(/（.*$/, '')], `no title for ${z}`);
  for (const t of [...Object.values(CORE_TITLES), ...Object.values(TOWN_TITLES)]) {
    assert.equal(t.length, 4); assert.ok(t.every(Boolean)); assert.doesNotMatch(t[2] + t[3], /[\u4e00-\u9fff]/);
  }
  for (const id of Object.keys(TOWN_TITLES)) assert.equal(LANDMARKS[id].zone, 'brinehold');
});

test('outer places use their own name and line; open country has none', () => {
  const places = new Map([['orchard', { name: '果園', note: '短句', noteEn: 'A line' }]]);
  assert.deepEqual(placeAt({ zone: 'disc_orchard' }, 0, 0, { places }), { key: 'disc_orchard', parent: null, title: '果園', line: '短句' });
  assert.equal(placeAt({ zone: 'disc_orchard' }, 0, 0, { places, names: { orchard: 'Orchard' }, isEn: true }).title, 'Orchard');
  for (const zone of ['disc_west', 'disc_east', 'disc_gorge']) assert.equal(placeAt({ zone }, 0, 0, { places }), null);
});

test('a place is announced on arrival, not again at its edge or on the way out of a shop street', () => {
  const t = new PlaceTitles({ again: 180 }), town = { key: 'brinehold', parent: null }, bell = { key: 'belltower', parent: 'brinehold' };
  assert.equal(t.step(town, 0), town);
  assert.equal(t.step(town, 1), null);
  assert.equal(t.step(bell, 5), bell);
  assert.equal(t.step(town, 400), null); // back on the street
  assert.equal(t.step(null, 401), null);
  assert.equal(t.step(town, 402), town); // really came back, long after
  t.step(null, 403); assert.equal(t.step(town, 404), null); // hovering on the edge
});

test('teleporting always names the place, once', () => {
  const t = new PlaceTitles(), a = { key: 'a', parent: null }, other = { title: 'x', line: 'y' };
  t.step(a, 0); t.arrive(other); assert.equal(t.step(a, 1), a); assert.equal(t.step(a, 2), null);
  t.arrive(other); assert.equal(t.step(null, 3), other); assert.equal(t.step(null, 4), null);
});
