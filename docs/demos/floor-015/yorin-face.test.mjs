// AI-assisted local regression. Run with node --test yorin-face.test.mjs.
// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { HERO_MOVES, clipAt } from './hero-moves.js';

const lib = new URL('../floor-041/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => next(name === 'three' ? lib : name, ctx) });
const THREE = await import(lib);
const { createYorinMotion } = await import('./yorin-motion.js');
const at = (f) => new URL(f, import.meta.url), json = (f) => JSON.parse(readFileSync(at(f), 'utf8'));
const HEAD = 'models/disc/swordswoman_head.glb';

function layer(still = false) {
  const rig = json('./hero-swordswoman.json'), nodes = new Map(), flat = (n) => n.replaceAll('.', ''), root = new THREE.Group();
  for (const { name, t, r, parent } of rig.bones) { const b = new THREE.Bone(); b.position.fromArray(t); b.quaternion.fromArray(r); nodes.set(flat(name), b); (parent ? nodes.get(flat(parent)) : root).add(b); }
  return createYorinMotion((n) => nodes.get(flat(n)), still);
}
const idle = (l, seconds, state) => { let most = 0; for (let i = 0; i < seconds * 30; i++) { l.pose(1 / 30, null, { grounded: true, speed: 0, ...state }); most = Math.max(most, l.smile); } return most; };

test('the head is one file within the budget, and its name is in the code that loads it', () => {
  const size = existsSync(at(HEAD)) ? statSync(at(HEAD)).size : json('./asset-manifest.json').files[HEAD]?.bytes;
  assert.ok(size > 0 && size <= 3 * 1048576, `${HEAD}: ${size}`);
  assert.match(readFileSync(at('./hero-swordswoman.js'), 'utf8'), /read\('swordswoman_head\.glb'\)/);
});

test('the head carries blink, smile and ah for every vertex', { skip: !existsSync(at(HEAD)) && 'the model is stored outside the repository' }, () => {
  const b = readFileSync(at(HEAD)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), m = j.meshes[0], p = m.primitives[0], n = j.accessors[p.attributes.POSITION].count;
  assert.equal(j.meshes.length, 1); assert.equal(m.primitives.length, 1, 'one draw call');
  assert.deepEqual(m.extras.targetNames, ['blink', 'smile', 'ah']); assert.equal(p.targets.length, 3);
  for (const t of p.targets) for (const k of ['POSITION', 'NORMAL']) assert.equal(j.accessors[t[k]].count, n);
});

test('she opens her mouth on a stroke and closes it again', () => {
  for (const hz of [30, 60, 120]) {
    const l = layer(), move = HERO_MOVES.skill.sword; let most = 0;
    for (let i = 0; i <= move.dur * hz; i++) { const t = Math.min(1, i / (move.dur * hz)); l.pose(1 / hz, { move, part: clipAt(move, t) }, { activeActionTime: t * move.dur, activeActionDuration: move.dur, grounded: true }); assert.ok(l.voice >= 0 && l.voice <= 1); most = Math.max(most, l.voice); }
    assert.ok(most > .2, `${hz} Hz: ${most}`);
    idle(l, 1); assert.ok(l.voice < .01);
  }
});

test('the faint smile needs a quiet moment, and never comes while running or with reduced motion', () => {
  assert.ok(idle(layer(), 5) < .01);
  const s = idle(layer(), 12); assert.ok(s > .2 && s <= 1, `${s}`);
  assert.equal(idle(layer(), 20, { speed: .7 }), 0);
  assert.equal(idle(layer(true), 20), 0);
});
