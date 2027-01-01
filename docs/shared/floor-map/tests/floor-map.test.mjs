import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrame, projector, pointAt, rimMark, metres, scaleBar } from '../view.js';
import { createFitter, overlap } from '../labels.js';
import { mapGestures } from '../gestures.js';

const sizes = [[844, 390], [390, 420], [360, 300], [1100, 880]].map(([width, height]) => ({ width, height }));
const F = createFrame({ centre: { x: 0, y: 700 }, reach: 900 });
const disc = [{ x: -900, y: 700 }, { x: 900, y: 700 }, { x: 0, y: 1600 }, { x: 0, y: -200 }];
const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('the map opens with the hero in the middle, at every size', () => {
  for (const s of sizes) {
    const v = F.near({ x: -240, y: 740 }, s), [x, y] = projector(v, s)({ x: -240, y: 740 });
    close(x, s.width / 2); close(y, s.height / 2);
    close(Math.min(v.span, v.span * s.height / s.width), 320);
  }
});
test('hero and goal share the picture when near, else the hero alone', () => {
  for (const s of sizes) {
    const me = { x: 0, y: 0 }, near = { x: 90, y: 60 };
    for (const p of [me, near]) assert.equal(rimMark(F.opening(me, near, s), p, s), null);
    assert.deepEqual(F.opening(me, { x: 0, y: 1400 }, s), F.near(me, s)); assert.deepEqual(F.opening(me, null, s), F.near(me, s));
  }
});
test('the whole floor fits with room at the sides', () => {
  for (const s of sizes) { const v = F.whole(disc, s); for (const p of disc) { const [x, y] = projector(v, s)(p); assert.ok(x > 40 && y > 40 && x < s.width - 40 && y < s.height - 40); } }
});
test('on a very low screen the floor keeps its share of the picture, or the sides stay whole when a floor asks for it', () => {
  const s = { width: 371, height: 206 }, tall = (F) => { const v = F.whole(disc, s), at = projector(v, s); return at({ x: 0, y: -200 })[1] - at({ x: 0, y: 1600 })[1]; };
  close(tall(F), s.height / 2); close(tall(createFrame({ inner: 0 })), s.height - 128);
});
test('zoom keeps the point under the finger, and stops at both ends', () => {
  for (const s of sizes) {
    const wide = F.whole(disc, s).span, v = F.near({ x: 50, y: 800 }, s);
    for (const [u, w] of [[0.1, 0.9], [0.5, 0.5], [0.8, 0.2]]) { const a = pointAt(v, u, w, s), b = pointAt(F.zoomed(v, 1.6, u, w, s, wide), u, w, s); close(a.x, b.x); close(a.y, b.y); }
    let near = v, far = v; for (let i = 0; i < 30; i++) { near = F.zoomed(near, 1.6, 0.3, 0.3, s, wide); far = F.zoomed(far, 1 / 1.6, 0.3, 0.3, s, wide); }
    assert.equal(near.span, 120); close(far.span, wide * 1.25);
  }
});
test('drag follows the finger and stays on the floor', () => {
  const s = sizes[0], v = F.near({ x: 0, y: 700 }, s), a = projector(v, s)({ x: 10, y: 710 }), b = projector(F.panned(v, 0.1, 0.05, 2000), s)({ x: 10, y: 710 });
  close(b[0] - a[0], 0.1 * s.width); close(b[1] - a[1], 0.05 * s.width);
  let far = v; for (let i = 0; i < 40; i++) far = F.panned(far, -1, 1, 2000); assert.deepEqual([far.x, far.y], [900, 1600]);
});
test('a point outside stops at the rim and says which way', () => {
  const s = sizes[0], v = F.near({ x: 0, y: 700 }, s), east = rimMark(v, { x: 900, y: 700 }, s);
  close(east.x, s.width - 30); close(east.y, s.height / 2); close(east.angle, Math.PI / 2); close(rimMark(v, { x: 0, y: 1600 }, s).angle, 0);
});
test('distances and the scale read well', () => {
  assert.equal(metres({ x: 0, y: 0 }, { x: 30, y: 40 }), '50 m'); assert.equal(metres({ x: 0, y: 0 }, { x: 0, y: 1440 }), '1.4 km');
  for (const k of [0.15, 0.4, 1, 3, 7]) { const b = scaleBar(k); assert.ok(b.width <= 110 && b.width > 30, `${k} ${b.width}`); }
});
test('names never lie on each other, on a mark, on a button or outside', () => {
  let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const s of sizes) for (let round = 0; round < 60; round++) {
    const button = { x0: s.width - 120, y0: s.height - 60, x1: s.width, y1: s.height }, fit = createFitter({ ...s, taken: [button] });
    const marks = Array.from({ length: 14 }, () => { const x = r() * s.width, y = r() * s.height; return { x, y, b: fit.hold(x, y, 26) }; });
    const names = marks.map((m) => fit.place(m.x, m.y, 60 + r() * 60, 19, 14)).filter(Boolean).map((p) => p.box);
    assert.ok(names.length >= 7, `${names.length} names found room`);
    names.forEach((a, i) => { assert.ok(a.x0 >= 0 && a.y0 >= 0 && a.x1 <= s.width && a.y1 <= s.height); assert.ok(!overlap(a, button)); for (const m of marks) assert.ok(!overlap(a, m.b)); for (const b of names.slice(i + 1)) assert.ok(!overlap(a, b)); });
  }
});
test('one finger drags, two fingers zoom about their middle, a short touch picks', () => {
  const on = {}, sent = [], canvas = { addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 200 }) };
  const g = mapGestures(canvas, (m) => sent.push(m)), p = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, pointerType: 'touch', preventDefault() { this.stopped = true; } });
  on.pointerdown(p(1, 100, 100)); on.pointermove(p(1, 140, 120)); on.pointerup(p(1, 140, 120)); assert.deepEqual(sent.splice(0), [{ do: 'pan', dx: 0.1, dy: 0.05 }]);
  on.pointerdown(p(1, 100, 100)); on.pointerup(p(1, 102, 100)); assert.deepEqual(sent.splice(0), [{ do: 'pick', x: 0.255, y: 0.5 }]);
  on.pointerdown(p(1, 100, 100)); on.pointerdown(p(2, 200, 100)); on.pointermove(p(2, 300, 100)); on.pointerup(p(2, 300, 100)); on.pointerup(p(1, 100, 100));
  assert.deepEqual(sent.splice(0), [{ do: 'pan', dx: 0.125, dy: 0 }, { do: 'zoom', factor: 2, x: 0.5, y: 0.5 }], 'two fingers never pick');
  const w = { ...p(0, 200, 100), deltaY: -100, deltaMode: 0, ctrlKey: true }; on.wheel(w); assert.ok(w.stopped && sent[0].factor > 1, 'ctrl + wheel zooms the map, not the page');
  g.dispose(); assert.equal(Object.keys(on).length, 0);
});
