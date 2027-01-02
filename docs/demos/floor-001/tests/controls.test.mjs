import assert from 'node:assert/strict';
import test from 'node:test';
import { bindAction, bindField } from '../controls.js';

// 最小的假頁面：只記錄監聽函式，測試自己送事件。
function source(extra = {}) {
  const on = {};
  return {
    style: {}, append() {}, setPointerCapture() {},
    addEventListener(type, fn) { (on[type] ??= []).push(fn); },
    send(type, e = {}) { for (const fn of on[type] ?? []) fn({ type, preventDefault() {}, ...e }); },
    ...extra,
  };
}
function setup(withMenu = true) {
  const win = source(), doc = source({ createElement: () => source(), body: source(), hidden: false });
  Object.assign(globalThis, { window: win, document: doc, innerWidth: 400 });
  const canvas = source(), game = { camYaw: 0, camPitch: 0, camDist: 8 }, state = { on: true, menus: 0 };
  const reset = bindField(canvas, game, () => state.on, withMenu ? () => { state.menus++; } : undefined);
  const finger = (type, id, x, y, isPrimary = false) => canvas.send(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0, isPrimary });
  const walk = () => { finger('pointerdown', 1, 80, 500, true); finger('pointermove', 1, 80, 440); };
  const still = () => assert.deepEqual([game.stickX, game.stickZ], [0, 0]);
  return { win, doc, canvas, game, state, reset, finger, walk, still };
}

test('the left thumb walks while the right thumb turns', () => {
  const t = setup();
  t.walk();
  assert.equal(t.game.stickZ, 1);
  t.finger('pointerdown', 2, 300, 300);
  assert.equal(t.game.stickZ, 1, 'the second finger does not stop the hero');
  t.finger('pointermove', 2, 200, 300);
  assert.ok(Math.abs(t.game.camYaw - 0.55) < 1e-9);
  assert.equal(t.game.camDist, 8, 'no zoom');
  t.finger('pointerup', 2, 200, 300);
  assert.equal(t.game.stickZ, 1, 'still walking after looking around');
  assert.equal(t.game.isDragging, false);
  t.finger('pointerdown', 3, 300, 300);
  t.finger('pointerup', 1, 80, 440);
  t.still();
  t.finger('pointermove', 3, 310, 300);
  assert.ok(t.game.camYaw < 0.55, 'and still looking after walking');
});

test('two fingers on the right half zoom or open the menu, also while walking', () => {
  const t = setup();
  t.walk();
  t.finger('pointerdown', 2, 250, 300);
  t.finger('pointerdown', 3, 350, 300);
  t.finger('pointermove', 3, 390, 300);
  t.finger('pointermove', 2, 220, 300);
  assert.ok(t.game.camDist < 8);
  assert.equal(t.game.camYaw, 0, 'zooming does not turn');
  assert.equal(t.game.stickZ, 1);
  t.finger('pointerup', 3, 390, 300);
  t.finger('pointerup', 2, 220, 300);
  t.finger('pointerdown', 4, 250, 300);
  t.finger('pointerdown', 5, 350, 300);
  for (const y of [340, 380]) { t.finger('pointermove', 4, 250, y); t.finger('pointermove', 5, 350, y); }
  assert.equal(t.state.menus, 1);
  t.still();
});

test('a lost finger never leaves the hero walking', () => {
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    const t = setup(); t.walk(); t.finger(type, 1, 80, 440); t.still();
  }
  for (const lose of [t => t.win.send('blur'), t => { t.doc.hidden = true; t.doc.send('visibilitychange'); }, t => t.reset()]) {
    const t = setup(); t.walk(); lose(t); t.still();
    t.finger('pointermove', 1, 80, 400);
    t.still();
  }
  const t = setup(); t.walk();
  t.finger('pointerdown', 9, 300, 300, true);
  t.still();
});

test('a third finger on one half changes nothing', () => {
  const t = setup(); t.walk();
  t.finger('pointerdown', 2, 100, 300);
  t.finger('pointermove', 2, 20, 300);
  t.finger('pointerup', 2, 20, 300);
  assert.deepEqual([t.game.stickX, t.game.stickZ, t.game.camYaw], [0, 1, 0]);
});

test('the boss page only walks', () => {
  const t = setup(false);
  t.finger('pointerdown', 1, 300, 300, true);
  t.finger('pointermove', 1, 200, 300);
  assert.equal(t.game.camYaw, 0);
  t.finger('pointerup', 1, 200, 300);
  t.walk();
  assert.equal(t.game.stickZ, 1);
});

test('buttons act on touch without waiting for a click', async () => {
  let n = 0;
  const box = { getBoundingClientRect: () => ({ left: 0, right: 48, top: 0, bottom: 48 }) }, at = { pointerId: 1, button: 0, clientX: 20, clientY: 20 };
  const jump = source(box); bindAction(jump, () => n++);
  jump.send('pointerdown', at);
  assert.equal(n, 1);
  jump.send('pointerup', at); jump.send('click', { detail: 1 });
  assert.equal(n, 1, 'the click of the same touch does not count again');
  jump.send('click', { detail: 0 });
  assert.equal(n, 2, 'keyboard');
  const talk = source(box); bindAction(talk, () => n++, true);
  talk.send('pointerdown', at);
  assert.equal(n, 2);
  talk.send('pointerup', at);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(n, 3);
  talk.send('pointerdown', at); talk.send('pointerup', { ...at, clientY: 200 });
  await new Promise(r => setTimeout(r, 60));
  assert.equal(n, 3, 'sliding off cancels');
});
