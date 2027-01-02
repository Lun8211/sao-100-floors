// 路人的路線和閒聊。node docs/demos/floor-043/passers-check.mjs
import assert from 'node:assert/strict';
import { gate } from './layout.js';
import { lifeSolids } from './life-plan.js';
import { createMurmurs, crowd, gossip, murmur, routes, share, swing, talkOf, thresholds } from './passers-plan.js';
import { createGround, townSolids, zoneOf } from './walk.js';
import { createCrowd, routeFrom, sample } from '../../shared/town-life/walk.js';

const ground = createGround({ footing: () => 0, solids: [...townSolids(), ...lifeSolids()] });
// 房子只留五十五棟，路人回其中九對店屋。每一棟都真的蓋在那裡。
assert.equal(thresholds.length, 9);
assert.equal(new Set(thresholds.flat().map((q) => q.id)).size, 18);
assert(thresholds.flat().every((q) => !q.ghost));
const lines = routes.map((o) => Object.assign(routeFrom([], { ...o, points: o.points.map(([x, z]) => [x, -z]) }), { limit: o.wide, home: o.home }));
assert.equal(new Set(lines.map((r) => r.id)).size, lines.length);
// 整條路和它的兩側都走得過去。進屋的路只有門口那一段可以穿牆。
for (const r of lines)
  for (let s = 0; s <= r.length; s += 0.5) {
    if (r.home && (s < 2.4 || s > r.length - 2.4)) continue;
    const p = sample(r, s);
    for (const o of [-r.limit, 0, r.limit]) {
      const x = p.x - p.ty * o,
        z = -(p.y + p.tx * o);
      assert.equal(zoneOf({ x, z }), 'city', `${r.id} leaves town at ${s}`);
      assert(ground.free(x, z, 0.25), `${r.id} blocked at ${s.toFixed(1)}, side ${o}`);
    }
  }
// 五條街和廣場上，走到哪裡附近都有人走的路。
const spots = lines.flatMap((r) => Array.from({ length: Math.ceil(r.length / 4) }, (_, k) => sample(r, k * 4)));
for (const r of lines.filter((o) => o.id.startsWith('front'))) for (const e of [0, r.length]) assert(spots.filter((q) => Math.hypot(q.x - sample(r, e).x, q.y - sample(r, e).y) < crowd.reach.phone).length >= 12, r.id);
assert(gate > 800);
// 走十分鐘：沒有人走出路線，人數跟著時段變。
let seed = 43;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const town = createCrowd(lines, crowd.pool, { kinds: 9, share, rng });
const out = (hour) => {
  for (let k = 0; k < 1800; k++) town.update(1 / 10, hour, { x: 0, y: 200 });
  for (const m of town.members) assert(Number.isFinite(m.x + m.y) && Math.abs(m.off) <= m.route.limit + 1e-6);
  return town.members.filter((m) => m.fade > 0.5).length;
};
const [noon, day, dusk, night] = [out(3), out(0), out(1), out(2)];
assert(noon === crowd.pool && day < noon && dusk < day && night < dusk && night > 10, `${noon} ${day} ${dusk} ${night}`);
// 有人從屋裡出來，門先打開；走遠了再關上。走大街的人不會把門帶開。
{
  const door = { x: 0, z: 0, open: 0 },
    who = { x: 1, y: 0, fade: 1, route: { home: true } };
  for (let k = 0; k < 10; k++) door.open = swing(door, [who], 0.1);
  assert.equal(door.open, 1);
  assert.equal(swing({ ...door, open: 0 }, [{ ...who, route: {} }], 0.1), 0);
  for (let k = 0; k < 10; k++) door.open = swing(door, [{ ...who, x: 6 }], 0.1);
  assert.equal(door.open, 0);
}
// 閒聊：每一階段都有話說，中英都有，也不提魔法。
const base = { lit: [], cleared: false, kinds: 0, hour: 0, side: { choice: '' } };
for (const o of gossip) for (const [zh, en] of o.lines) assert(zh && en && !/魔法|附魔/.test(zh) && !/magic|enchant/i.test(en));
for (const c of [base, { ...base, kinds: 1 }, { ...base, side: { choice: 'exposed' } }, { ...base, lit: [1, 2, 3, 4, 5] }, { ...base, lit: [1, 2, 3, 4, 5], cleared: true }]) assert(talkOf(c).length >= 2);
assert(!talkOf({ ...base, lit: [1, 2, 3, 4, 5], cleared: true }).some(([zh]) => /先遣船|少一拍/.test(zh)));
// 走近的人大約四個有一個開口，而且一次只有一個人說。
let spoke = 0;
for (let k = 0; k < 2000; k++) {
  const who = { x: 2, y: 0, fade: 1 },
    m = createMurmurs(rng);
  if (m.update(0.1, { x: 0, z: 0 }, [who], () => base)) spoke++;
  assert(m.update(0.1, { x: 0, z: 0 }, [who], () => base) === m.now);
}
assert(Math.abs(spoke / 2000 - murmur.chance) < 0.04, String(spoke));
const m = createMurmurs(() => 0);
assert.equal(m.update(0.1, { x: 0, z: 0 }, [{ x: 1, y: 0, fade: 1 }, { x: 0, y: 1, fade: 1 }], () => base).text, talkOf(base)[0]);
for (let k = 0; k < 30; k++) m.update(0.1, { x: 0, z: 0 }, [], () => base);
assert.equal(m.now, null);
console.log(`PASS passers: ${lines.length} routes, ${(lines.reduce((n, r) => n + r.length, 0) / 1000).toFixed(1)} km, 18 house doors, ${noon}/${day}/${dusk}/${night} people out`);
