import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../demos/floor-041/three.module.min.js';
import { ROLL, createRoll, foldSword, rollAt, rollPose, rollShare, rollStep, rollWay } from '../roll.js';
import { SKELETONS, createRollBody } from '../roll-body.js';
import { createRollDust } from '../roll-dust.js';

const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} != ${b}`);

// Every number in a pose or a matrix has to be one. Two poses full of NaN look alike to a comparison, so nothing may be compared before this.
function finite(value, at = 'pose') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${at} is ${value}`);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) finite(v, `${at}.${k}`);
  return value;
}

test('the guard against values that are not a number works', () => {
  finite({ a: [0, 1], b: null, c: true });
  for (const bad of [NaN, Infinity, { a: [0, NaN] }]) assert.throws(() => finite(bad), /is (NaN|Infinity)/);
});

test('a roll covers its length, fastest at the start, at every frame rate', () => {
  const path = Array.from({ length: ROLL.steps }, (_, i) => rollStep(i));
  near(path.reduce((a, b) => a + b), 3.6); assert.ok(path[0] > path.at(-1) * 2);
  assert.equal(rollShare(0), 0); near(rollShare(1), 1);
  for (const fps of [20, 30, 60, 144]) {
    const roll = createRoll(); assert.ok(roll.start(1, 0));
    let far = 0, frames = 0, last;
    for (let now; (now = roll.step(1 / fps)); frames++) { far += now.move; last = now; }
    near(far, 3.6); assert.equal(last.share, 1); assert.ok(Math.abs(frames - fps / 2) <= 1, `${fps}: ${frames}`);
  }
});

test('nothing hurts during it, and there is a gap before the next one', () => {
  const roll = createRoll(); assert.ok(!roll.safe); roll.start(0, 0);
  for (let i = 0; i < 30; i++) { assert.ok(roll.safe, `step ${i}`); assert.ok(!roll.start(0, 0)); roll.step(1 / 60); }
  assert.ok(!roll.safe && !roll.rolling);
  for (let i = 0; i < 20; i++) { assert.ok(!roll.start(0, 0)); assert.equal(roll.step(1 / 60), null); }
  roll.step(1 / 60); assert.ok(roll.start(0, 0));
  const short = createRoll({ ...ROLL, safe: [3, 14] }); short.start(0, 0);
  const seen = Array.from({ length: 30 }, () => { const s = short.safe; short.step(1 / 60); return s; });
  assert.deepEqual([seen.indexOf(true), seen.lastIndexOf(true)], [3, 14]);
});

test('towards the back it goes over the back, and the body never turns more than 100 degrees', () => {
  assert.equal(rollWay(0).back, false); assert.ok(rollWay(Math.PI).back); near(rollWay(Math.PI).turn, 0);
  for (let a = -7; a < 7; a += 0.05) assert.ok(Math.abs(rollWay(a).turn) <= (100 * Math.PI) / 180 + 1e-9);
});

const still = { right: [0, 0, 0, 0, 0, 0], left: [0, 0, 0, 0, 0, 0], hips: [0, 0, 0] }, spec = { leg: { upper: 0.4, lower: 0.4, rest: 0.1 } };
test('every pose of a roll is made of numbers', () => {
  const stance = { ...still, yaw: 0, tilt: 0, bank: 0, twist: 0, lean: 0 }, sword = { hand: [0.1, 0.3, 0.9], blade: [1, 0, 0], twist: 0, lean: 0, hips: [0, 0, 0] };
  for (const back of [false, true]) for (const turn of [0, 1.2, -1.2]) for (const narrow of [0, 1]) for (let i = 0; i <= 30; i++) {
    const pose = finite(foldSword(finite(rollAt(i / 30, { spec, back, turn }, still, still)), narrow));
    finite(rollPose(stance, sword, { ...pose, grade: 0.2 }, 0.9));
  }
});

test('it goes once head over heels and starts and ends in the stance', () => {
  for (const back of [false, true]) {
    const at = (s) => rollAt(s, { spec, back, turn: 0 }, still, still);
    near(Math.abs(at(1).flip - at(0).flip), 360);
    for (const s of [0, 1]) for (const v of [...at(s).right, ...at(s).left]) near(v, 0);
  }
  const mid = rollAt(0.5, { spec, back: false, turn: 0 }, still, still);
  assert.equal(foldSword(mid, 0), mid);
  assert.ok(Math.abs(foldSword(mid, 1).blade[1]) < 0.1, 'beside a wall the blade does not stick out');
});

// A plain figure: a box of skin around every bone, 1.7 m high.
function figure(names) {
  const at = { hips: [0, 0.92, 0], spine: [0, 1.08, 0], chest: [0, 1.22, 0], neck: [0, 1.42, 0], head: [0, 1.5, 0] };
  for (const [s, x] of [['R', -1], ['L', 1]]) Object.assign(at, { ['upper' + s]: [x * 0.18, 1.38, 0], ['lower' + s]: [x * 0.24, 1.12, 0], ['hand' + s]: [x * 0.28, 0.88, 0.02], ['thigh' + s]: [x * 0.09, 0.88, 0], ['calf' + s]: [x * 0.1, 0.48, 0], ['foot' + s]: [x * 0.1, 0.08, 0] });
  const up = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', upperR: 'chest', upperL: 'chest', lowerR: 'upperR', lowerL: 'upperL', handR: 'lowerR', handL: 'lowerL', thighR: 'hips', thighL: 'hips', calfR: 'thighR', calfL: 'thighL', footR: 'calfR', footL: 'calfL' };
  const parent = (k) => { let p = up[k]; while (p && !names[p]) p = up[p]; return p; };
  const root = new T.Group(), bones = {}, list = [], position = [], index = [], weight = [];
  for (const k of ['hips', 'spine', 'chest', 'neck', 'head', ...['R', 'L'].flatMap((s) => ['upper', 'lower', 'hand', 'thigh', 'calf', 'foot'].map((n) => n + s))]) {
    const skin = (own) => { const r = 0.07; for (const x of [-r, r]) for (const y of [-r, r]) for (const z of [-r, r]) { position.push(at[k][0] + x, at[k][1] + y, at[k][2] + z); index.push(own, 0, 0, 0); weight.push(1, 0, 0, 0); } };
    // Without a hand or a foot of its own the last bone carries that skin.
    if (!names[k]) { if (/hand|foot/.test(k)) skin(list.indexOf(bones[parent(k)])); continue; }
    const b = bones[k] = new T.Bone(), p = parent(k); b.name = names[k];
    b.position.fromArray(at[k]).sub(new T.Vector3(...(p ? at[p] : [0, 0, 0]))); (p ? bones[p] : root).add(b);
    skin(list.length);
    list.push(b);
  }
  root.updateMatrixWorld(true);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(index, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(weight, 4));
  const mesh = new T.SkinnedMesh(g, new T.MeshBasicMaterial()); root.add(mesh); root.updateMatrixWorld(true); mesh.bind(new T.Skeleton(list), mesh.matrixWorld);
  const low = () => { root.updateMatrixWorld(true); let y = 9; for (let i = 0; i < position.length / 3; i++) y = Math.min(y, mesh.getVertexPosition(i, new T.Vector3()).applyMatrix4(mesh.matrixWorld).y); return y; };
  return { root, bones, low };
}

for (const [kind, names] of Object.entries(SKELETONS)) for (const scale of [1, 0.5]) test(`${kind} skeleton at scale ${scale} rolls on the ground and gets its pose back`, () => {
  const { root, bones, low } = figure(names); root.scale.setScalar(scale); root.position.set(2, 3, 4); root.rotation.y = 0.7;
  const before = JSON.stringify(Object.values(bones).map((b) => [b.quaternion.toArray(), b.position.toArray()])), calls = [];
  const stood = low(), body = createRollBody(T, { root, bones: names, after: (p) => calls.push(p.share) });
  for (const back of [false, true]) {
    let tipped = 1;
    for (let i = 1; i <= 30; i++) {
      body.apply({ share: i / 30, back, turn: 0.3 });
      root.updateMatrixWorld(true); for (const b of Object.values(bones)) finite(b.matrixWorld.elements, b.name);
      const gap = low() - stood; finite(gap, 'gap'); assert.ok(gap > -0.03 && gap < 0.04, `${back} ${i}: ${gap}`);
      const up = new T.Vector3(0, 1, 0).applyQuaternion(bones.hips.getWorldQuaternion(new T.Quaternion())).y; tipped = Math.min(tipped, up);
    }
    assert.ok(tipped < -0.9, `head over heels: ${tipped}`);
    assert.equal(body.apply(null), null);
    assert.equal(JSON.stringify(Object.values(bones).map((b) => [b.quaternion.toArray(), b.position.toArray()])), before);
  }
  assert.equal(calls.length, 60);
});

test('whoever leaves in the middle of a roll gets his pose back, and can roll again', () => {
  const { root, bones } = figure(SKELETONS.native), roll = createRoll(), body = createRollBody(T, { root, bones: SKELETONS.native });
  const pose = () => JSON.stringify(Object.values(bones).map((b) => [b.quaternion.toArray(), b.position.toArray()])), before = pose();
  roll.start(0, 0);
  for (let i = 0; i < 15; i++) body.apply(roll.step(1 / 60));
  assert.notEqual(pose(), before);
  body.release(); roll.stop();
  assert.equal(pose(), before);
  assert.equal(roll.rolling || roll.safe, false);
  for (let i = 0; i < 60; i++) body.apply(roll.step(1 / 60));
  assert.equal(pose(), before);
  assert.ok(roll.start(0, 0));
});

test('bones that carry plain meshes only: the roll has no skin to measure and still is made of numbers', () => {
  const { root, bones } = figure(SKELETONS.native), skins = []; root.traverse((n) => { if (n.isSkinnedMesh) skins.push(n); });
  for (const skin of skins) skin.removeFromParent();
  bones.head.add(new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.2)));
  const pose = () => JSON.stringify(Object.values(bones).map((b) => [b.quaternion.toArray(), b.position.toArray()])), before = pose(), body = createRollBody(T, { root, bones: SKELETONS.native });
  for (const back of [false, true]) for (let i = 1; i <= 30; i++) {
    body.apply({ share: i / 30, back, turn: 0.3 }); root.updateMatrixWorld(true);
    for (const b of Object.values(bones)) finite(b.matrixWorld.elements, b.name);
  }
  body.release(); assert.equal(pose(), before);
});

test('release() before the animation keeps what the animation sets in the middle of a roll', () => {
  const { root, bones } = figure(SKELETONS.native), body = createRollBody(T, { root, bones: SKELETONS.native }), set = (a) => bones.head.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), a);
  set(0.1); body.apply({ share: 0.5, back: false, turn: 0 });
  body.release(); set(0.4); body.apply(null);
  near(bones.head.quaternion.angleTo(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.4)), 0, 1e-6);
});

test('the point of a sword keeps off the ground, and a missing bone is named', () => {
  const { root, bones } = figure(SKELETONS.native), sword = new T.Object3D(); bones.handR.add(sword);
  const body = createRollBody(T, { root, bones: SKELETONS.native, sword: { object: sword, length: 0.9 } });
  for (let i = 4; i <= 24; i++) for (const narrow of [0, 1]) { body.apply({ share: i / 30, back: false, turn: 0 }, { narrow }); root.updateMatrixWorld(true); const y = sword.localToWorld(new T.Vector3(0, 0.9, 0)).y; assert.ok(y > 0.02, `${i} ${y}`); }
  assert.throws(() => createRollBody(T, { root, bones: { ...SKELETONS.native, head: 'Nobody' } }), /head/);
});

test('dust is drawn only while a puff lives', () => {
  const scene = new T.Scene(), dust = createRollDust(T, scene), camera = new T.PerspectiveCamera(), mesh = scene.children[0];
  dust.update(0.016, camera); assert.equal(mesh.count, 0);
  dust.puff([0, 0, 0], [1, 0], 3); dust.update(0.016, camera); assert.equal(mesh.count, 3);
  for (let i = 0; i < 40; i++) dust.update(0.016, camera); assert.equal(mesh.count, 0);
  dust.dispose(); assert.equal(scene.children.length, 0);
});
