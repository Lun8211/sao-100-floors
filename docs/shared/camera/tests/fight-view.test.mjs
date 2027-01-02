import test from 'node:test';
import assert from 'node:assert/strict';
import { aimAt, createFightView, lensFor } from '../fight-view.js';

const P = (x, y, z) => ({ x, y, z });
const FREE = { left: -0.9, right: 0.9, top: 0.75, bottom: -0.75 };
const SCREENS = { wide: 1.6, sideways: 2.16, upright: 0.46 };
const tan = (deg) => Math.tan(deg * Math.PI / 360);

// Where a point lands in the picture: x to the right, y up, -1..1.
function seen(view, p, aspect) {
  const { yaw, pitch } = view.look, t = tan(view.lens), q = view.position, x = p.x - q.x, y = p.y - q.y, z = p.z - q.z;
  const s = Math.sin(yaw), c = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), flat = x * s + z * c, depth = flat * cp + y * sp;
  return { x: (z * s - x * c) / (depth * t * aspect), y: (y * cp - flat * sp) / (depth * t), depth };
}
const inside = (q, f = FREE, slack = 0.03) => q.depth > 0 && q.x >= f.left - slack && q.x <= f.right + slack && q.y >= f.bottom - slack && q.y <= f.top + slack;

// A foe 13 m wide and 17 m high at the origin, in a round room.
const foe = P(0, 0, 0), crowns = [P(-6, 12, 0), P(-6, 7, 0), P(0, 17, 0), P(0, 10, 0), P(6, 12, 0), P(6, 7, 0)];
const room = (from, dir, far) => {
  const a = dir.x ** 2 + dir.z ** 2, b = from.x * dir.x + from.z * dir.z, c = from.x ** 2 + from.z ** 2 - 40 ** 2, d = a > 1e-9 ? (-b + Math.sqrt(b * b - a * c)) / a : Infinity;
  return d <= far ? d : Infinity;
};
const groupsFor = (hero, attacker = [crowns[0], crowns[1]]) => [{ points: crowns, free: FREE, worth: 1.4 }, { points: attacker, free: FREE, worth: 3 },
  { points: [P(hero.x, hero.y + 1.75, hero.z), P(hero.x, hero.y + 0.8, hero.z)], free: { ...FREE, left: -0.4, right: 0.4 }, worth: 6 }];
const run = (view, hero, n, aspect, more = {}) => { let s; for (let i = 0; i < n; i++) s = view.update({ hero, foe, groups: groupsFor(hero), aspect, dt: 1 / 60, ...more }); return s; };
const make = () => createFightView({ shapes: { cast: room, bodies: [{ capsules: [{ a: [0, 1, 0], b: [0, 5, 0], radius: 7 }] }] } });

test('aimAt keeps the later group when both do not fit, and larger angles are further left', () => {
  const eye = P(0, 1, 10), ahead = P(0, 1, 0), left = P(-9, 1, 0);
  const a = aimAt(eye, [{ points: [ahead] }], tan(60), 1);
  assert.ok(Math.abs(Math.abs(a.yaw) - Math.PI) < 1e-9 && !a.lost[0]);
  // The free part is the right half only: the point must end up there.
  const half = { left: 0.2, right: 0.9, top: 0.8, bottom: -0.8 }, b = aimAt(eye, [{ points: [ahead], free: half }], tan(60), 1);
  assert.ok(inside(seen({ position: eye, look: b, lens: 60 }, ahead, 1), half));
  const c = aimAt(eye, [{ points: [left], free: FREE }, { points: [P(30, 1, 0)], free: FREE }], tan(40), 0.5);
  assert.deepEqual(c.lost, [true, false]);
});

test('the lens widens only as far as needed', () => {
  const eye = P(0, 1.5, 24), far = P(0, 1.5, 60);
  assert.equal(lensFor(far, [{ points: crowns, free: FREE }], tan(60), tan(76), 1.6), tan(60));
  const t = lensFor(P(0, 1.5, 15), [{ points: [...crowns, P(0, 0, 9)], free: FREE }], tan(60), tan(100), 1.6);
  assert.ok(t > tan(60) && t < tan(100));
  assert.ok(lensFor(eye, [{ points: [P(0, 90, 0), P(0, -90, 0)], free: FREE }], tan(60), tan(76), 1.6) === tan(76));
});

test('hero and all crowns come into the free part from any place and any first direction, on every screen', () => {
  for (const [name, aspect] of Object.entries(SCREENS)) for (const r of [9, 14, 22, 30, 36]) for (let k = 0; k < 8; k++) {
    const hero = P(Math.sin(1) * r, 0, Math.cos(1) * r), s = run(make(), hero, 160, aspect, { yaw: 1 + k * Math.PI / 4 }), where = `${name} ${r} m, start ${k}`;
    for (const p of crowns) assert.ok(inside(seen(s, p, aspect)), `${where}: crown ${JSON.stringify(seen(s, p, aspect))}`);
    assert.ok(inside(seen(s, P(hero.x, 1.75, hero.z), aspect)), `${where}: hero`);
    assert.ok(Math.hypot(s.position.x, s.position.z) < 40, `${where}: in the wall`);
  }
});

test('running around the foe does not make the camera jump', () => {
  for (const aspect of Object.values(SCREENS)) for (const r of [9, 20, 34]) {
    const view = make(); let prev = null;
    for (let f = 0; f < 700; f++) {
      const a = f / 60 * 7 / r, hero = P(Math.sin(a) * r, 0, Math.cos(a) * r), s = run(view, hero, 1, aspect), p = s.position;
      if (prev) assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) < 0.6, `${aspect} ${r} m frame ${f}`);
      assert.ok(inside(seen(s, P(hero.x, 1.75, hero.z), aspect), { left: -1, right: 1, top: 1, bottom: -1 }), `${aspect} ${r} m frame ${f}: hero lost`);
      prev = { ...p };
    }
  }
});

test("the player's turn wins while the finger is down and a while after, then the camera takes over", () => {
  const view = make(), hero = P(0, 0, 20);
  const before = run(view, hero, 120, 1.6).yaw, at = seen(run(view, hero, 1, 1.6), P(0, 1.4, 20), 1.6);
  for (let i = 0; i < 20; i++) run(view, hero, 1, 1.6, { turned: { yaw: 0.05, pitch: 0 }, holding: true });
  const turned = view.state.yaw;
  assert.ok(Math.abs(turned - before - 1) < 1e-6);
  const s = run(view, hero, 300, 1.6, { holding: true }), hold = seen(s, P(0, 1.4, 20), 1.6);
  assert.ok(Math.abs(s.yaw - turned) < 1e-9 && Math.abs(hold.x - at.x) < 0.08 && Math.abs(hold.y - at.y) < 0.08, 'the hero keeps his place in the picture');
  assert.ok(Math.abs(run(view, hero, 200, 1.6).yaw - turned) < 1e-9, 'still held 3.3 s after');
  assert.ok(Math.abs(run(view, hero, 200, 1.6).yaw - turned) > 0.6);
});

test('a hero who was put somewhere else starts a new view without a held turn', () => {
  const view = make();
  run(view, P(0, 0, 20), 60, 1.6, { turned: { yaw: 0.01, pitch: 0 } });
  assert.ok(view.held > 0);
  run(view, P(20, 0, 0), 1, 1.6, { yaw: 2, turned: { yaw: 1, pitch: 0 } });
  assert.equal(view.held, 0);
  assert.ok(Math.abs(view.state.yaw - 2) < 0.1);
});
