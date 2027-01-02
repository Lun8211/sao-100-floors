import test from 'node:test';
import assert from 'node:assert/strict';
import { createEntrance, createMeetings, listenForSkip, SHORT, viewOf } from '../entrance.js';

const table = { chief: { name: '首領', reading: '守層首領', color: '#fff', length: 144, view: [[0, [1, 2, 10], [0, 6, 0]], [.5, [1, 2, 8], [0, 3, 1]], [1, [0, 1, 6], [0, 1, 2]]] } };
const run = e => { let n = 1; while (!e.step()) n++; return n; };

test('the whole of it once, a short one after a defeat, else none', () => {
  const m = createMeetings(table);
  assert.deepEqual([m.ask('chief'), m.ask('chief')], [144, 0]);
  m.lost('chief');
  assert.deepEqual([m.ask('chief'), m.ask('chief'), m.ask('slime')], [SHORT, 0, 0]);
  assert.equal(createMeetings(table).ask('chief', true), SHORT);
  const never = createMeetings(table);
  never.lost('chief');
  assert.equal(never.ask('chief'), 144, 'beaten before it was seen');
});

test('it shows the name, ends by itself and leaves nothing behind', () => {
  const e = createEntrance({ table });
  assert.ok(!e.entering && !e.deaf && e.view() === null);
  assert.equal(e.begin('chief'), true);
  const v = e.view();
  assert.deepEqual([v.phase, v.name, v.reading, v.chief, v.brief, v.share], ['cut', '首領', '守層首領', 'chief', false, 0]);
  assert.ok(e.entering && e.deaf);
  assert.equal(run(e), 144);
  assert.ok(!e.entering && !e.deaf && e.view() === null);
  assert.equal(e.begin('chief'), false);
  e.lost('chief');
  assert.equal(e.begin('chief'), true);
  assert.equal(e.view().brief, true);
  assert.equal(run(e), SHORT);
  const calm = createEntrance({ table, calm: true });
  calm.begin('chief');
  assert.equal(calm.view().calm, true);
  assert.equal(run(calm), SHORT);
});

test('the name may wait; a short one shows it at once', () => {
  const e = createEntrance({ table: { chief: { ...table.chief, from: .5 } } });
  e.begin('chief');
  assert.equal(e.view().from, .5);
  run(e); e.lost('chief'); e.begin('chief');
  assert.equal(e.view().from, 0);
});

test('a press ends it at the next step and counts for nothing else until a moment after it is let go', () => {
  const e = createEntrance({ table });
  e.press(true); e.press(false);
  assert.ok(!e.deaf, 'outside a close-up a press is nothing special');
  e.begin('chief');
  e.press(true);
  assert.equal(e.view().share, 1);
  assert.equal(e.step(), true);
  assert.ok(!e.entering && e.deaf);
  for (let i = 0; i < 60; i++) e.step();
  assert.ok(e.deaf, 'still held');
  e.press(false);
  for (let i = 0; i < 6; i++) { assert.ok(e.deaf); e.step(); }
  assert.ok(!e.deaf);
});

test('the camera follows the table without a jump, turns with the chief and stands farther off in a narrow picture', () => {
  const { view } = table.chief, foe = { x: 5, z: -7, ground: 3, yaw: 0 };
  assert.deepEqual(viewOf(view, 0, foe), { eye: { x: 6, y: 5, z: 3 }, look: { x: 5, y: 9, z: -7 } });
  const side = viewOf(view, 0, { ...foe, yaw: Math.PI / 2 }).eye;
  assert.ok(Math.abs(side.x - 15) < 1e-9 && Math.abs(side.z + 8) < 1e-9);
  assert.ok(viewOf(view, 0, foe, { aspect: .5 }).eye.z > 9);
  const back = more => viewOf(view, 0, foe, { aspect: .4, ...more }).eye.z + 7;
  assert.ok(Math.abs(back({}) - 17) < 1e-9 && Math.abs(back({ most: 2.5 }) - 25) < 1e-9, 'as far as the table allows');
  let last = null;
  for (let i = 0; i <= 144; i++) {
    const { eye } = viewOf(view, i / 144, foe);
    assert.ok(Object.values(eye).every(Number.isFinite));
    if (last) assert.ok(Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z) < .15);
    last = eye;
  }
});

test('any press skips it and goes no further; a direction key passes', () => {
  const on = {}, win = { addEventListener: (t, f) => { on[t] = f; }, removeEventListener: t => { delete on[t]; } }, e = createEntrance({ table });
  const off = listenForSkip(e, { win });
  const send = (type, more) => { let stopped = false; on[type]({ code: '', preventDefault() {}, stopImmediatePropagation() { stopped = true; }, ...more }); return stopped; };
  assert.equal(send('keydown', { code: 'KeyJ' }), false);
  assert.equal(send('pointerdown', { pointerId: 1 }), false);
  e.begin('chief');
  assert.equal(send('keydown', { code: 'KeyW' }), false);
  assert.equal(send('keydown', { code: 'F5' }), false);
  assert.ok(!e.step());
  assert.equal(send('keydown', { code: 'KeyJ', repeat: true }), true, 'held from before: reaches nothing, skips nothing');
  assert.ok(!e.step());
  assert.equal(send('keydown', { code: 'KeyJ' }), true);
  assert.ok(e.step());
  assert.equal(send('keydown', { code: 'KeyJ', repeat: true }), true);
  send('keyup', { code: 'KeyW' });
  for (let i = 0; i < 9; i++) e.step();
  assert.ok(e.deaf);
  send('keyup', { code: 'KeyJ' });
  for (let i = 0; i < 9; i++) e.step();
  assert.equal(send('keydown', { code: 'KeyJ' }), false);
  e.lost('chief'); e.begin('chief');
  assert.equal(send('pointerdown', { pointerId: 1 }), true);
  send('pointerup', { pointerId: 1 });
  assert.equal(send('click'), true);
  assert.equal(send('click'), false);
  e.lost('chief'); e.begin('chief');
  send('keydown', { code: 'KeyJ' });
  send('blur', { target: { nodeType: 1 } });
  for (let i = 0; i < 9; i++) e.step();
  assert.ok(e.deaf, 'only an element lost the focus');
  send('visibilitychange');
  for (let i = 0; i < 6; i++) e.step();
  assert.ok(!e.deaf, 'gone to another tab with the key held');
  off();
  assert.deepEqual(on, {});
});
