import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaceRest, createRest, onlyOf } from '../texture-rest.js';

const picture = (name, more = {}) => ({ name, isTexture: true, image: { width: 100, height: 100 }, let: 0, dispose() { this.let++; }, ...more });
const mesh = (material, ...children) => ({ material, children });
const names = (list) => [...list].map((t) => t.name).sort();

test('only what the outside alone wears is let go, and no table of numbers or target', () => {
  const [town, shared, uniform] = ['town', 'shared', 'uniform'].map((n) => picture(n)), bones = picture('bones', { isDataTexture: true }), target = picture('target', { isRenderTargetTexture: true });
  const lake = mesh({ map: town, normalMap: shared }, mesh([{ map: bones }, { uniforms: { a: { value: uniform }, b: { value: 3 } } }]), mesh({ map: target })), hero = mesh({ map: shared });
  const scene = { children: [lake, hero], environment: null, background: null };
  assert.deepEqual(names(onlyOf([lake], scene)), ['town', 'uniform']);
  assert.deepEqual(names(onlyOf([lake], { ...scene, background: town })), ['uniform']);
});

test('one place: let go once a visit after a while inside, and put back a few at a time before the way out', () => {
  const all = [1, 2, 3, 4, 5].map((i) => picture('p' + i)), rest = createRest({ after: 1, most: 15000 }), up = [];
  let asked = 0;
  const go = (deep, n) => { for (let i = 0; i < n; i++) rest.update(.1, deep, () => { asked++; return [...all]; }, (t) => up.push(t.name)); };
  go(true, 5); go(false, 1); go(true, 8);
  assert.equal(asked, 0);
  go(true, 40);
  assert.equal(asked, 1);
  assert.ok(all.every((t) => t.let === 1));
  go(false, 1);
  assert.equal(up.length, 2);
  go(true, 40); // turned round half way: all of them go again
  assert.equal(rest.gone, 5);
  up.length = 0;
  go(false, 3);
  assert.deepEqual(up.sort(), ['p1', 'p2', 'p3', 'p4', 'p5']);
  go(false, 10);
  assert.equal(up.length, 5);
});

/** A line of places at x = 0, 100, 200…, each drawn within 30 m, and a hero who stands at `at.x`. */
function line(wear, more = {}) {
  const at = { x: 0 }, up = [], rooms = wear.map((list) => mesh(null, ...list.map((t) => mesh({ map: t }))));
  const scene = { material: null, children: [...rooms, ...more.others ?? []], environment: null, background: null };
  const places = rooms.map((room, i) => ({ list: () => [room, ...more.extra?.[i] ?? []], near: (m) => Math.abs(at.x - i * 100) < 30 + m }));
  const rest = createPlaceRest({ scene, places: [...places, ...more.places ?? []], up: (t) => up.push(t.name), lead: 20, slack: 10, after: 1, most: 10000, least: 100, ...more.set });
  return { at, up, rest, scene, walk(x, seconds = 3) { at.x = x; for (let i = 0; i < seconds * 10; i++) rest.update(.1); } };
}

test('a far place is let go, and put back one picture at a time before it is drawn', () => {
  const near = picture('near'), a = picture('a'), b = picture('b'), c = picture('c'), f = line([[near], [a, b, c]]);
  f.rest.settle();
  assert.deepEqual([near.let, a.let], [0, 1]);
  f.walk(45, .5);
  assert.deepEqual(f.up, []);
  f.at.x = 51; // 49 m away, drawn from 30 m
  f.rest.update(.1);
  assert.equal(f.up.length, 1);
  assert.equal(f.rest.waiting, 2);
  f.walk(51, .2);
  assert.deepEqual(f.up.sort(), ['a', 'b', 'c']);
  f.walk(51); // 51 m from the first place: neither near enough to load nor far enough to let go
  assert.equal(near.let, 0);
  f.walk(100, .9);
  assert.equal(near.let, 0);
  f.walk(100, .2);
  assert.equal(near.let, 1);
  assert.equal(a.let, 1);
});

test('what is worn elsewhere stays: by a near place, by something outside every place, by the sky', () => {
  const both = picture('both'), hero = picture('hero'), sky = picture('sky'), own = picture('own');
  const f = line([[both], [both, own, hero, sky], []], { others: [mesh({ map: hero })] });
  f.scene.background = sky; f.rest.settle();
  assert.deepEqual([both.let, own.let, hero.let, sky.let], [0, 1, 0, 0]);
  f.walk(200);
  assert.equal(both.let, 1);
  assert.deepEqual([hero.let, sky.let], [0, 0]);
});

test('a table of numbers is only let go when the floor names it, a render target never', () => {
  const bones = picture('bones', { isDataTexture: true }), walk = picture('walk', { isDataTexture: true }), target = picture('target', { isRenderTargetTexture: true });
  const f = line([[], [bones, target]], { extra: { 1: [walk] } }); f.rest.settle();
  assert.deepEqual([bones.let, target.let, walk.let], [0, 0, 1]);
  f.walk(90);
  assert.deepEqual(f.up, ['walk']);
});

test('a picture too small to matter stays on the card', () => {
  const small = picture('small', { image: { width: 9, height: 9 } }), f = line([[], [small]]); f.rest.settle();
  assert.equal(small.let, 0);
});

test('turning round on the way in lets go of the rest, and a jump into a far place asks for all of it at once', () => {
  const list = ['a', 'b', 'c', 'd'].map((n) => picture(n)), f = line([[], list, []]); f.rest.settle();
  f.walk(51, .2); f.walk(0);
  assert.equal(f.rest.waiting, 0);
  assert.ok(list.every((t) => t.let === 2));
  f.up.length = 0; f.at.x = 100; f.rest.settle(); f.rest.update(.1);
  assert.equal(f.rest.waiting, 3);
  f.walk(100, .3);
  assert.deepEqual(f.up.sort(), ['a', 'b', 'c', 'd']);
});

test('somebody who is not in the scene is brought in turns, and nothing takes his pictures back meanwhile', async () => {
  const mine = [picture('m1'), picture('m2'), picture('m3')], far = picture('far'), other = mesh(null, ...mine.map((t) => mesh({ map: t }))); let shown = false, ready = false;
  const f = line([[far]], { places: [{ list: () => [other], near: () => shown }] }); f.rest.settle();
  assert.equal(mine[0].let, 1);
  const wait = f.rest.bring(other).then(() => { ready = true; });
  f.rest.update(.1); await null;
  assert.equal(ready, false);
  f.at.x = 500; f.rest.update(2); // another place is let go in the same picture
  assert.equal(far.let, 1);
  assert.equal(mine[0].let, 1);
  f.rest.update(.1); await wait;
  assert.equal(ready, true);
  assert.deepEqual(f.up.sort(), ['m1', 'm2', 'm3']);
});

test('an object that is asked for goes ahead of a place that is being put back', async () => {
  const mine = picture('mine'), other = mesh({ map: mine }), pile = ['a', 'b', 'c', 'd', 'e'].map((n) => picture(n));
  const f = line([[picture('far')], [], [], pile], { places: [{ list: () => [other], near: () => false }] }); f.rest.settle();
  f.at.x = 300; f.rest.update(.1);
  assert.ok(f.rest.waiting >= 3); f.up.length = 0;
  const wait = f.rest.bring(other); f.rest.update(.1); await wait;
  assert.equal(f.up[0], 'mine');
});

test('somebody who is asked for and then not shown is taken back: his turns are dropped, what is up already is let go', async () => {
  const wear = (...n) => n.map((k) => picture(k)), a = wear('a1', 'a2', 'a3'), b = wear('b1', 'b2'), both = picture('both'), guest = wear('g1', 'g2');
  const [one, two, third] = [[...a, both], [...b, both], guest].map((l) => mesh(null, ...l.map((t) => mesh({ map: t }))));
  const f = line([[]], { places: [one, two].map((o) => ({ list: () => [o], near: () => false })) }); f.rest.settle(); // `third` is unknown to the floor
  let ended = 0; const wait = f.rest.bring(one).then(() => ended++);
  f.rest.update(.1); assert.deepEqual(f.up, ['a1']);
  f.rest.drop(one); await wait; assert.equal(ended, 1);
  assert.equal(a[0].let, 2); const kept = b[0].let; const next = f.rest.bring(two); for (let i = 0; i < 6; i++) f.rest.update(.1); await next;
  assert.deepEqual(f.up, ['a1', 'b1', 'b2', 'both']);
  assert.equal(b[0].let, kept);
  const last = f.rest.bring(third); f.rest.update(.1); f.rest.drop(third); await last; for (let i = 0; i < 3; i++) f.rest.update(.1);
  assert.deepEqual([f.up.length, guest[0].let, f.rest.waiting], [5, 1, 0]);
});

test('dropping one of two who wait keeps what the other needs', async () => {
  const both = picture('both'), mine = picture('mine'), one = mesh({ map: both }), two = mesh(null, mesh({ map: mine }), mesh({ map: both }));
  const f = line([[]], { places: [one, two].map((o) => ({ list: () => [o], near: () => false })) }); f.rest.settle();
  const waits = [f.rest.bring(one), f.rest.bring(two)]; f.rest.drop(one); f.rest.update(.1); f.rest.update(.1); await Promise.all(waits);
  assert.deepEqual([f.up.sort(), both.let], [['both', 'mine'], 1]);
});

test('coming back to a place only asks for what was let go: a picture that stayed for another place takes no turn', () => {
  const both = picture('both'), own = picture('own'), f = line([[both], [both, own]], { set: { slack: 60 } }); // the first place stays near while the second is let go
  f.walk(-65); assert.deepEqual([both.let, own.let], [0, 1]);
  f.up.length = 0; f.walk(60);
  assert.deepEqual(f.up, ['own']);
});

test('the wait for an object ends by itself when no pictures are drawn', async () => {
  const other = mesh({ map: picture('mine') }), f = line([[picture('far')]], { places: [{ list: () => [other], near: () => false }] }); f.rest.settle();
  const t = Date.now(); await f.rest.bring(other, 30);
  assert.ok(Date.now() - t < 2000);
  assert.deepEqual(f.up, []);
});
