// 岩壁整理：孤立尖塔要收掉，真正的岩脊、步道與模型版本不符時都不能動。
// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearRubble, despike } from './disc/despike.js';
import { CELL, DISC_R, FIELD_N } from './disc/field.js';
import { dropShards } from './disc/shards.js';

test('one-cell towers and blades are cut down while two-cell ridges stay', () => {
  const n = 24, H = new Float32Array(n * n).fill(10), at = (i, j) => j * n + i;
  H[at(5, 5)] = 90; // 尖塔
  for (let j = 9; j < 20; j++) { H[at(6, j)] = 40; H[at(14, j)] = H[at(15, j)] = 40; } // 刀刃、岩脊
  assert.equal(despike(H, 2.5, n), 12);
  assert.equal(H[at(5, 5)], 12.5); assert.equal(H[at(6, 14)], 12.5);
  assert.equal(H[at(14, 14)], 40); assert.equal(H[at(15, 14)], 40);
});
test('a cliff edge and a steep slope are not spikes', () => {
  const n = 20, H = new Float32Array(n * n); for (let k = 0; k < H.length; k++) H[k] = (k % n) < 10 ? 0 : 80 + (k % n) * 6;
  const before = H.slice(); assert.equal(despike(H, 2.5, n), 0); assert.deepEqual(H, before);
});
test('rubble inside a scene goes, the same mound outside stays', () => {
  const H = new Float32Array(FIELD_N * FIELD_N), cell = (v) => Math.floor((v + DISC_R) / CELL), put = (x, z) => { const k = cell(z) * FIELD_N + cell(x); H[k] = H[k + 1] = H[k + FIELD_N] = H[k + FIELD_N + 1] = 9; return k; };
  const inside = put(1000, 1000), outside = put(1200, 1000);
  assert.equal(clearRubble(H, [[1000, 0, 1000, 0]]), 4); assert.equal(H[inside], 2.5); assert.equal(H[outside], 9);
});
test('the shard list only empties listed triangles of the exact model it was made for', () => {
  const pack = () => ({ views: [, , , , , Uint32Array.from({ length: 30 }, (_, i) => i)], items: [{ i0: 0, ni: 9 }, { i0: 9, ni: 21 }] }), list = { bytes: 7, items: { 1: [1, 2, 1, 1] } };
  const p = pack(); assert.equal(dropShards(p, list, 7), 3);
  assert.deepEqual([...p.views[5].slice(9, 24)], [9, 10, 11, 12, 12, 12, 15, 15, 15, 18, 19, 20, 21, 21, 21]);
  const other = pack(); assert.equal(dropShards(other, list, 8), 0); assert.deepEqual(other.views, pack().views);
});
test('the shipped list matches the published scene models', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url))), shards = read('./disc/data/shards.json'), files = read('./asset-manifest.json').files;
  assert.equal(Object.keys(shards).length, 9);
  for (const [name, { bytes, items }] of Object.entries(shards)) { assert.equal(files[`models/disc/${name}`].bytes ?? files[`models/disc/${name}`].size, bytes, name); for (const r of Object.values(items)) assert.ok(r.length % 2 === 0 && r.every((v) => Number.isInteger(v) && v >= 0)); }
});
