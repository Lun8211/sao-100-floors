// 城裡小動物的地盤：出場的地方站得住，走得開，松鼠繞著樹腳跑不會穿進東西裡。四種都在，小劇場和餵食才借得到。
import assert from 'node:assert/strict';
import { beasts, lifeSolids } from './life-plan.js';
import { stages } from './scene-plan.js';
import { placements, terrain } from './town-animals-plan.js';
import { createGround, townSolids, zoneOf } from './walk.js';

const ground = createGround({ footing: () => 0, solids: [...townSolids(), ...lifeSolids()] }),
  land = terrain(),
  all = placements();
assert.deepEqual(Object.keys(all).sort(), Object.values(beasts).map((o) => o.model).sort());
let seed = 43;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
for (const [kind, list] of Object.entries(all))
  for (const [k, o] of list.entries()) {
    const id = `${kind} ${k}`;
    assert([o.x, o.z, o.ry, o.s].every(Number.isFinite) && zoneOf(o) === 'city', id);
    assert(ground.free(o.x, o.z, 0.2), `${id} 站在東西裡：${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
    if (o.tether) assert(o.tether(o.x, o.z), id + ' 在自己的地盤外面');
    // 地盤裡至少六成走得開。
    const r = o.roam ?? 5;
    let open = 0;
    for (let n = 0; n < 200; n++) {
      const a = rand() * 2 * Math.PI,
        d = r * Math.sqrt(rand()),
        x = o.x + d * Math.sin(a),
        z = o.z + d * Math.cos(a);
      if (!land.around(x, z, 0.3).length) open++;
    }
    assert(open > 90, `${id} 周圍太擠：${open / 2}%`);
    if (!o.tree) continue;
    const me = { ...o, rand, between: (a, b) => a + (b - a) * rand() };
    for (let n = 0; n < 60; n++) {
      const route = land.scamper(me, n % 5 ? null : { x: o.x + 2, z: o.z });
      assert(route.length, id);
      for (const p of route) assert(ground.free(p.x, p.z, 0.05), `${id} 跑進東西裡`);
      Object.assign(me, { x: route.at(-1).x, z: route.at(-1).z });
    }
  }
// 每一齣小劇場要的動物都借得到那麼多隻。
for (const [id, plan] of Object.entries(stages)) {
  const need = {};
  for (const [kind] of Object.values(plan.beasts ?? {})) need[kind] = (need[kind] ?? 0) + 1;
  for (const [kind, n] of Object.entries(need)) assert(all[kind].length >= n, `${id} 少了 ${kind}`);
}
console.log(`PASS animals: ${Object.values(all).flat().length} in town, ${Object.keys(stages).length} stages can borrow them`);
