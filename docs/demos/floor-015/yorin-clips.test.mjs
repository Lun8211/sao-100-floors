// ai_assisted: true · human_reviewed: false
// Her own cuts and stances must keep the shared timing and footwork, and must not touch walking or running.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const lib = new URL('../floor-041/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => next(name === 'three' ? lib : name, ctx) });
const THREE = await import(lib);
const { withYorinClips, CUTS, STANCES, poseAt } = await import('./yorin-clips.js');
const rig = JSON.parse(readFileSync(new URL('./hero-swordswoman.json', import.meta.url), 'utf8')), flat = (n) => n.replace(/\./g, '');

const lengths = { Slash1: 0.53, Slash2: 0.53, SkillSlant: 0.8, SkillHorizontal: 0.8, SkillVertical: 0.8, SkillThrust: 0.8, CombatIdle: 2, Idle: 3, Walk: 1, Run: 0.7, Sprint: 0.6, DodgeRoll: 0.7 };
const library = Object.entries(lengths).map(([name, dur]) => new THREE.AnimationClip(name, dur, rig.bones.filter((b) => !/^(Hair|Fall|Wisp|Front\d|Bang|Lock)/.test(b.name)).map((b) => new THREE.QuaternionKeyframeTrack(`${flat(b.name)}.quaternion`, [0, dur], [...b.r, ...b.r]))));
const made = withYorinClips(library, rig), of = (n) => made.find((c) => c.name === n), was = (n) => library.find((c) => c.name === n);

test('walking, running and every clip that is not hers stay the very same object', () => {
  for (const c of library) if (!CUTS[c.name] && !STANCES[c.name]) assert.equal(of(c.name), c, c.name);
  for (const n of ['Walk', 'Run', 'Sprint', 'DodgeRoll']) assert.equal(of(n), was(n), n);
});

test('her clips keep name, order and length, so hits land when they did', () => {
  assert.deepEqual(made.map((c) => c.name), library.map((c) => c.name));
  for (const c of made) assert.equal(c.duration, was(c.name).duration, c.name);
});

test('every frame is a sound turn, nothing jumps, and the stances close their loop', () => {
  const a = new THREE.Quaternion(), b = new THREE.Quaternion();
  for (const n of [...Object.keys(CUTS), ...Object.keys(STANCES)]) for (const t of of(n).tracks) {
    const v = t.values, count = v.length / 4;
    for (let i = 0; i < count; i++) {
      a.fromArray(v, i * 4); assert.ok(Math.abs(a.length() - 1) < 1e-3, `${n} ${t.name} ${i}`);
      if (i) assert.ok(a.angleTo(b.fromArray(v, i * 4 - 4)) < 1.1, `${n} ${t.name} jumps by ${a.angleTo(b).toFixed(2)} at ${i}/${count}`);
    }
    if (STANCES[n]) assert.ok(a.fromArray(v, 0).angleTo(b.fromArray(v, v.length - 4)) < 0.01, `${n} ${t.name} does not close`);
  }
});

test('the fist really is where the keys say, all through each cut', () => {
  const nodes = {}, root = new THREE.Group();
  for (const b of rig.bones) { const n = new THREE.Bone(); n.position.fromArray(b.t); n.quaternion.fromArray(b.r); nodes[flat(b.name)] = n; (b.parent ? nodes[flat(b.parent)] : root).add(n); }
  const palm = new THREE.Vector3(), turn = new THREE.Quaternion().fromArray(rig.palm.turn), q = new THREE.Quaternion(), look = new THREE.Vector3();
  for (const [n, keys] of Object.entries(CUTS)) for (let i = 0; i <= 20; i++) {
    for (const t of of(n).tracks) { const [bone, kind] = t.name.split('.'); nodes[bone][kind].fromArray(t.createInterpolant(new Float32Array(4)).evaluate(t.times.at(-1) * i / 20)); }
    root.updateMatrixWorld(true);
    const want = poseAt(keys, i / 20); nodes.HandR.localToWorld(palm.fromArray(rig.palm.at)); nodes.HandR.getWorldQuaternion(q);
    const off = palm.distanceTo(new THREE.Vector3(...want.grip)), aim = look.set(0, 1, 0).applyQuaternion(q.multiply(turn)).angleTo(new THREE.Vector3(...want.blade));
    assert.ok(off < 0.12, `${n} at ${i / 20}: fist ${off.toFixed(3)} m off`); assert.ok(aim < 0.12, `${n} at ${i / 20}: blade ${aim.toFixed(2)} rad off`);
  }
});
