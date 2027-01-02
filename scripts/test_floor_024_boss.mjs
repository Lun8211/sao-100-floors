// node --test scripts/test_floor_024_boss.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { at, readClips } from './floor_024_foe_clips.mjs';

const read = name => {
  const data = readFileSync(new URL(`../docs/demos/floor-024/${name}`, import.meta.url)), size = data.readUInt32LE(12);
  const info = JSON.parse(data.subarray(20, 20 + size)), bin = data.subarray(28 + size), v = info.bufferViews[info.images[0].bufferView];
  return {bytes:data.length, info, image:bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)};
};
const near = read('boss.glb'), far = read('boss_low.glb'), boss = readClips('boss.glb'), {facts} = boss;
const tips = ['L', 'R'].flatMap(s => [1, 2, 3].map(i => ({joint:`leg${i}C${s}`, on:facts.tips[i - 1].map((v, k) => k || s === 'L' ? v : -v)})));
const FPS = 60, steps = clip => Array.from({length:Math.round(boss.length(clip) * FPS) + 1}, (_, i) => i / FPS);
const spot = (world, {joint, at:on}) => at(boss.matrix(world, joint), on);
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const sure = (clip, t) => boss.pose(clip, Math.min(t, boss.length(clip)));

// Width and height of a WebP picture (lossy, lossless or extended).
function webpSize(b) {
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}

test('limits', () => {
  for (const [w, triangles, bytes, picture] of [[near, 45000, 3_000_000, 1024], [far, 16000, 900_000, 1024]]) {
    const parts = w.info.meshes.flatMap(m => m.primitives);
    assert.ok(parts.reduce((s, p) => s + w.info.accessors[p.indices].count / 3, 0) <= triangles);
    assert.ok(w.bytes <= bytes && w.image.length <= 500_000 && parts.length <= 4 && w.info.images.length === 1);
    assert.ok(w.info.skins[0].joints.length <= 70);
    assert.deepEqual(webpSize(w.image), [picture, picture]);
  }
});

test('joints: every movable part has its own, the same in both versions', () => {
  const pairs = ['eye', 'lid', 'jaw', 'barb', 'feelerA', 'feelerB', 'feelerC', 'gill4', 'gill5', 'gill6', 'gill7', 'armA', 'armB', 'hand', ...[1, 2, 3].flatMap(i => ['A', 'B', 'C'].map(n => `leg${i}${n}`))];
  const want = ['root', 'body', 'head', 'tail', 'fingerL', ...[1, 2, 3, 4, 5, 6, 7].map(i => `plate${i}`), 'reed1', 'reed2', 'reed3', ...pairs.flatMap(n => [n + 'L', n + 'R'])];
  assert.deepEqual([...boss.names].sort(), want.sort());
  assert.deepEqual(far.info.skins[0].joints.map(i => far.info.nodes[i].name), boss.names);
});

test('size: stands on the ground, 3.6 m wide, back 3.4 m high, face to +Z', () => {
  const body = boss.skin(sure('idle', 0), n => /^(body|plate|head|tail)/.test(n)), all = boss.skin(sure('idle', 0));
  const span = (points, i) => Math.max(...points.map(p => p[i])) - Math.min(...points.map(p => p[i]));
  assert.ok(Math.abs(span(body, 0) - 3.6) < .12, `${span(body, 0)}`);
  const feet = tips.map(({joint, on}) => Math.abs(at(boss.matrix(sure('idle', 0), joint), on)[0]));
  assert.ok(Math.max(...feet) <= span(body, 0) / 2 + .62, `feet ${Math.max(...feet)}`);
  const back = Math.max(...body.filter(p => Math.abs(p[0]) > .22).map(p => p[1])); // beside the loops on top
  assert.ok(Math.abs(back - 3.4) < .12, `${back}`);
  assert.ok(Math.abs(Math.min(...all.map(p => p[1]))) < .012);
  assert.ok(boss.joint(sure('idle', 0), 'head')[2] > 1);
});

test('the gills have their own light, which the game can set', () => {
  for (const w of [near, far]) {
    const lamp = w.info.materials.find(m => m.name === 'BellbackGill');
    assert.ok(lamp.emissiveTexture && lamp.emissiveFactor.every(v => v > 0));
  }
  for (const [clip, rows] of Object.entries(facts.glow)) for (const [t, v] of rows) assert.ok(t <= boss.length(clip) && v >= 0 && v <= 1, clip);
});

test('clips: names, lengths, wind-up times of the specification', () => {
  const want = {sleep:4, wake:3, idle:4, rest:4, walk:1.6, stride:.6, turnL:1, turnR:1, drift:3, ring:3.1, strike:2.4, sweep:2.6, flow:3, charge:1.2, rush:26 / 60, brake:1.9, stagger:2.4, crash:3, shift:4, death:4};
  assert.deepEqual(boss.clips, Object.keys(want));
  for (const [name, t] of Object.entries(want)) assert.ok(Math.abs(boss.length(name) - t) < 1e-4, name);
  assert.equal(far.info.animations, undefined);
  const windup = Object.fromEntries(Object.entries(facts.moves).map(([k, m]) => [k, m.windup]));
  assert.deepEqual(windup, {drift:1.6, ring:1.8, strike:.9, sweep:1.1, flow:1.5, charge:1.2});
  assert.equal(facts.moves.flow.lead + facts.moves.flow.windup, 4.5);
  assert.ok(Math.abs(facts.speed.rush - 9) < .01 && 1 / boss.length('rush') < 2.5);
});

test('loops close, and one clip goes over into the next', () => {
  const same = (a, b, what, most = .03) => boss.names.forEach(n => {
    const i = boss.matrix(a, n), j = boss.matrix(b, n), gone = boss.joint(a, 'root')[2] - boss.joint(b, 'root')[2]; // `brake` goes ahead
    i.forEach((v, k) => assert.ok(Math.abs(v - j[k] - (k === 14 ? gone : 0)) < most, `${what}: ${n} ${v - j[k]}`));
  });
  for (const name of facts.loops) same(sure(name, 0), sure(name, 99), name);
  const still = sure('idle', 0);
  for (const name of ['drift', 'ring', 'strike', 'flow', 'charge', 'shift']) same(sure(name, 0), still, `${name} start`, .1);
  for (const name of ['wake', 'drift', 'ring', 'strike', 'flow', 'brake', 'stagger', 'crash', 'shift']) same(sure(name, 99), still, `${name} end`, .1);
  same(sure('sleep', 99), sure('wake', 0), 'wake', .1);
  same(sure('charge', 99), sure('rush', 0), 'rush', .1);
});

for (const clip of boss.clips) test(`${clip}: feet stay where they stand, nothing sinks in, no joint jumps`, () => {
  const ahead = {walk:facts.speed.walk, stride:facts.speed.stride, rush:facts.speed.rush}[clip] ?? 0, spin = {turnL:facts.speed.turnL, turnR:-facts.speed.turnR}[clip] ?? 0;
  let was = null, feet = null, stood = 0; // the sweep must take the hammer through half a circle in .3 s
  for (const t of steps(clip)) {
    const world = boss.pose(clip, t), now = tips.map(({joint, on}) => at(boss.matrix(world, joint), on));
    now.forEach((p, i) => {
      assert.ok(p[1] > .004, `${tips[i].joint} ${p[1]} at ${t}`);
      if (feet && p[1] < .020 && feet[i][1] < .020) {
        const [x, , z] = feet[i];
        assert.ok(Math.hypot(p[0] - (x - z * spin / FPS), p[2] - (z + (x * spin - ahead) / FPS)) < .006, `${tips[i].joint} slides at ${t.toFixed(3)}`);
      }
      if (p[1] < .020) stood++;
    });
    if (was) for (const n of boss.names) assert.ok(apart(boss.joint(world, n), boss.joint(was, n)) < (clip === 'sweep' ? .75 : .42), `${n} jumps at ${t.toFixed(3)}`);
    if (Math.round(t * FPS) % 6 === 0) {
      const lowest = boss.skin(world).reduce((least, p) => Math.min(least, p[1]), Infinity);
      assert.ok(lowest > -.03, `sinks in at ${t.toFixed(2)}: ${lowest}`);
    }
    was = world; feet = now;
  }
  assert.ok(stood > 0, 'no foot on the ground');
});

test('walk: one set of three legs always stands', () => {
  for (const t of steps('walk')) {
    const down = tips.map(({joint, on}) => at(boss.matrix(boss.pose('walk', t), joint), on)[1] < .020);
    assert.ok([[0, 2, 4], [1, 3, 5]].some(set => set.filter(i => down[i]).length >= 2) && down.filter(Boolean).length >= 3, `at ${t.toFixed(3)}`);
  }
});

test('the hit point goes with the hammer', () => {
  const {hammer} = facts.points, skin = world => boss.skin(world, n => n === 'handR');
  for (const [clip, t] of [['strike', .5], ['strike', .86], ['strike', 1], ['sweep', 1.25], ['ring', 1.2], ['rush', .1]]) {
    const world = boss.pose(clip, t), p = spot(world, hammer), points = skin(world), middle = [0, 1, 2].map(i => points.reduce((s, q) => s + q[i], 0) / points.length);
    assert.ok(apart(p, middle) < .45, `${clip} ${t}: ${apart(p, middle)}`);
  }
  for (const [name, m] of Object.entries(facts.moves)) assert.ok(apart(spot(sure(name, m.hit), hammer), m.at) < .03, name);
});

test('strike comes from above and lands before the face, sweep runs round behind, open bells show the gills', () => {
  const hammer = (clip, t) => spot(boss.pose(clip, t), facts.points.hammer), {strike, sweep} = facts.moves;
  assert.ok(hammer('strike', .8)[1] > 2.2 && hammer('strike', strike.hit)[1] < .9 && hammer('strike', strike.hit)[2] > 2.8);
  const round = steps('sweep').filter(t => t >= sweep.windup && t <= sweep.until + .1).map(t => hammer('sweep', t));
  assert.ok(round.some(p => p[0] < -2.4) && round.at(-1)[2] < -1);
  for (const [clip, [from, to]] of Object.entries(facts.open)) for (let t = from; t < to; t += .1) {
    const world = boss.pose(clip, t);
    for (const i of [4, 5, 6, 7]) assert.ok(boss.matrix(world, `plate${i}`)[6] < -.5, `plate${i} of ${clip} at ${t.toFixed(2)}`);
  }
});
