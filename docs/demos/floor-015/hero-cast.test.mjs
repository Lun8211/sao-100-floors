// AI-assisted local regression. Run with node --test hero-cast.test.mjs.
// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { HEROES, heroId, savedHero } from './hero-cast.js';

globalThis.location ??= { search: '' };
const here = (f) => new URL(f, import.meta.url), json = (f) => JSON.parse(readFileSync(here(f), 'utf8'));
const { createDefaultState } = await import('./world-data.js');

test('an unknown or missing choice falls back to the first hero', () => {
  assert.equal(createDefaultState().character, 'kirito');
  for (const odd of [undefined, null, '', 'nobody', '__proto__', 'constructor', 7]) assert.equal(heroId(odd), 'kirito');
  assert.equal(savedHero(null), 'kirito');
  assert.equal(savedHero({ floor015_world: {} }), 'kirito');
  assert.equal(savedHero({ floor015_world: { character: 'swordswoman' } }), 'swordswoman');
});

test('every hero is named in both languages, and both entries offer the choice', () => {
  for (const h of Object.values(HEROES)) for (const k of ['name', 'en', 'desc', 'descEn']) assert.ok(h[k], `${h.id}.${k}`);
  const src = (f) => readFileSync(here(f), 'utf8');
  assert.match(src('./world-ui.js'), /hero-\$\{h\.id\}/);
  assert.match(src('./world-engine.js'), /character: this\.state\.character/);
  assert.match(src('./boss.html'), /savedHero\(readProgress\(\)\)/);
  assert.match(src('./game.js'), /character: this\.hero/);
});

test('the swordswoman keeps to the file budget and is complete', () => {
  const rig = json('./hero-swordswoman.json'), external = json('./asset-manifest.json').files;
  const size = (f) => (existsSync(here(f)) ? statSync(here(f)).size : external[f]?.bytes);
  for (const f of [...rig.files, 'swordswoman_sword.glb']) { const n = size(`models/disc/${f}`); assert.ok(n > 0 && n <= 3 * 1048576, `${f}: ${n}`); }
  const skin = size('textures/disc/swordswoman.webp'); assert.ok(skin > 0 && skin <= 500 * 1024, `skin: ${skin}`);
  // Until 2026-12-30 the floor owner wanted full polygons (> 4.5 M). They then chose this reduced set from before/after pictures:
  // fewer triangles than this showed dark specks along the gold trim.
  assert.ok(rig.triangles > 1.35e6 && rig.triangles < 1.5e6, `triangles: ${rig.triangles}`);
  const listed = Object.keys(external).filter((f) => /swordswoman_(body|hair)_/.test(f)).map((f) => f.split('/').pop());
  assert.deepEqual(listed.sort(), [...rig.files].sort(), 'the manifest lists exactly the pieces she loads');
});

test('her skeleton answers to the shared clips, and every loose chain hangs from a real bone', () => {
  const rig = json('./hero-swordswoman.json'), flat = (n) => n.replace(/\./g, ''), names = new Set(rig.bones.map((b) => flat(b.name)));
  const clips = readFileSync(here('../../shared/avatar/kirito-anims.glb')), head = JSON.parse(clips.subarray(20, 20 + clips.readUInt32LE(12)));
  const moved = new Set(head.animations.flatMap((a) => a.channels.filter((c) => c.target.path === 'rotation').map((c) => flat(head.nodes[c.target.node].name))));
  const coat = /^(Back|Front|Side)\d/;
  for (const n of moved) if (!coat.test(n) && n !== 'V4') assert.ok(names.has(n), `clip bone ${n}`);
  for (const [k, c] of Object.entries(rig.chains)) { assert.equal(c.bones.length, c.len.length, k); for (const b of c.bones) assert.ok(names.has(flat(b)), `${k}: ${b}`); }
  for (const f of Object.keys(rig.closed)) assert.ok(names.has(flat(f)), f);
  for (const v of [...rig.palm.turn, ...rig.palm.at, ...rig.sheath.turn, ...rig.sheath.at]) assert.ok(Number.isFinite(v));
  assert.ok(Math.abs(Math.hypot(...rig.sheath.turn) - 1) < 1e-3 && Math.abs(Math.hypot(...rig.palm.turn) - 1) < 1e-3);
});
