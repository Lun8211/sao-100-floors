// 熔岩和障礙外框的檢查：踏不進熔岩、該走的路都通、岸邊會燙但不會死，擋路的範圍和模型的形狀一致。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDuel } from './duel.js';
import { court, covers, heat, oven, rests, sear, caches, stash, vale } from './kiln-plan.js';
import { CELL, haven, lavaGap, pools, rivers, shore, volcano } from './lava-plan.js';
import { hullCross, hullGap, occupy, strut, wedge, fork } from './footprint.js';
import { local, region, standing, worldPoint, worlds } from './realm-plan.js';
import { height } from './relief.js';
import { BODY, createGround, townSolids, zoneOf } from './walk.js';
import { gate, tower } from './layout.js';
import { buoys } from './tide-plan.js';

const { sin, cos, hypot, abs, PI } = Math;
const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url)));
const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const footing = (zone, p) => {
  const i = worlds.indexOf(zone),
    [x, r] = local(i, p);
  return i < 0 ? 0 : height(i, false, x, r);
};
const ground = createGround({ footing, solids: [] });

// ---- 熔岩擋人 ----
const roll = dice(43);
let wet = 0,
  tried = 0;
for (let k = 0; k < 20000; k++) {
  const r = gate + 10 + roll() * 1500,
    x = (roll() * 2 - 1) * 900;
  if (!region(3, x, r)) continue;
  const p = worldPoint(3, x, r),
    s = shore(x, r);
  tried++;
  if (s < 0) wet++;
  if (s < -0.3) assert(!ground.free(p.x, p.z), `熔岩上站得住 ${x | 0},${r | 0}`);
  if (s > 1) assert(ground.free(p.x, p.z), `岸上平白擋人 ${x | 0},${r | 0}`);
}
assert(wet / tried > 0.05 && wet / tried < 0.16, '熔岩佔的比例 ' + wet / tried);
// 從岸上往裡走，怎麼走都停在岸邊。
let stopped = 0;
for (let k = 0; k < 6000 && stopped < 300; k++) {
  const r = 930 + roll() * 1000,
    x = (roll() * 2 - 1) * 500,
    a = roll() * 2 * PI;
  if (!region(3, x, r, 12) || shore(x, r) < 2 || shore(x + 7 * cos(a), r + 7 * sin(a)) > -1) continue;
  let p = { ...worldPoint(3, x, r) };
  p.y = ground.heightAt(p);
  const q = worldPoint(3, x + 7 * cos(a), r + 7 * sin(a)),
    l = hypot(q.x - p.x, q.z - p.z);
  for (let n = 0; n < 60; n++) p = ground.move(p, ((q.x - p.x) / l) * 0.15, ((q.z - p.z) / l) * 0.15);
  assert(lavaGap(p) > BODY - 0.05, '走進了熔岩');
  stopped++;
}
assert(stopped > 100, '試走的次數太少');

// ---- 該走的地方 ----
for (let r = gate + 6; r < 1470; r += 2) {
  const x = r < 1112 ? null : vale(r);
  if (x !== null) assert(shore(x, r) > sear.reach + 1, '峽道裡有熔岩 ' + r);
}
for (const o of [court, oven, ...covers, ...rests, ...caches, stash]) {
  const p = o.z === undefined ? worldPoint(3, o.x ?? o.lx, o.r ?? o.lr) : o;
  if (zoneOf(p) === worlds[3]) assert(lavaGap(p) > sear.reach, '熔岩淹到 ' + (o.id ?? 'court'));
}
// 從城門口出發，岸上幾乎每一處都走得到。火山背後本來就上不去。
{
  const key = (u, v) => v * 2000 + u + 1000,
    dry = (u, v) => region(3, u * CELL, v * CELL, 2) && shore(u * CELL, v * CELL) > BODY,
    seen = new Set([key(0, 455)]),
    queue = [[0, 455]];
  assert(dry(0, 455), '城門口就是熔岩');
  while (queue.length) {
    const [u, v] = queue.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(u + a, v + b);
      if (!seen.has(k) && v + b < 1000 && dry(u + a, v + b)) (seen.add(k), queue.push([u + a, v + b]));
    }
  }
  let all = 0,
    cut = 0;
  for (let v = 455; v < 1000; v++)
    for (let u = -330; u <= 330; u++) if (dry(u, v) && hypot(u * CELL - volcano.x, v * CELL - volcano.r) > 300) (all++, seen.has(key(u, v)) || cut++);
  assert(cut / all < 0.002, `有 ${cut}/${all} 格被熔岩圍死`);
}
assert(rivers.length > 12 && pools.length > 100 && haven(0, tower - 24) > 0);

// ---- 燙傷 ----
function scald(at, sec, set = {}) {
  const duel = createDuel({ level: 59, rules, camp: [], roll: dice(7) });
  duel.hero.calm = 0;
  Object.assign(duel.hero, set);
  const from = duel.hero.hp,
    events = [];
  for (let n = 0; n < sec * 60; n++) events.push(...duel.step(1 / 60, at, { facing: null }).events.map((e) => e.type));
  return { lost: (from - duel.hero.hp) / duel.hero.max, hp: duel.hero.hp, dead: duel.hero.dead, warned: events.filter((t) => t === 'sear').length };
}
{
  let bank = null,
    away = null;
  for (let r = 960; r < 1090 && !(bank && away); r += 0.5)
    for (let x = 40; x < 160; x += 0.5) {
      const p = worldPoint(3, x, r),
        g = lavaGap(p);
      if (g > 0.36 && g < 0.6) bank ??= p;
      if (g > 3 && g < 6) away ??= p;
    }
  const close = scald(bank, 4),
    far = scald(away, 4);
  assert(abs(far.lost - 4 * heat.bare) < 0.02 && !far.warned, '離岸遠的地方只有熱浪 ' + far.lost);
  assert(abs(close.lost - far.lost - 4 * sear.share) < 0.02 && close.warned === 1, '岸邊燙傷 ' + close.lost);
  assert(scald(bank, 4, { cloak: 60 }).lost < 0.05, '斗篷擋不住岸邊的熱');
  const long = scald(bank, 40);
  assert(long.hp >= 1 && !long.dead, '燙傷不該燒死人');
}

// ---- 擋路的外框 ----
// 一公尺見方的箱子，拉成 4×2×6，轉三十度。
const cube = (() => {
  const v = [],
    c = [-0.5, 0.5];
  for (const x of c) for (const y of c) for (const z of c) v.push(x, y, z);
  return { attributes: { position: { array: v } }, index: { array: [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3] } };
})();
const n = { x: 0, z: 0 };
{
  const o = occupy(0, cube, 0, 10, 1, -900, 4, 2, 6, PI / 6),
    side = (u, v) => [10 + u * cos(PI / 6) + v * sin(PI / 6), -900 - u * sin(PI / 6) + v * cos(PI / 6)];
  assert(standing.includes(o) && o.hull.length === 4);
  assert(abs(hullGap(o.hull, ...side(3, 0), n) - 1) < 1e-6 && abs(hullGap(o.hull, ...side(0, 4.5), n) - 1.5) < 1e-6);
  assert(hullGap(o.hull, ...side(1.5, 0), n) < 0 && abs(hypot(n.x, n.z) - 1) < 1e-6);
  assert(hullCross(o.hull, ...side(9, 0), -cos(PI / 6), sin(PI / 6)) && !hullCross(o.hull, ...side(9, 8), -cos(PI / 6), sin(PI / 6)));
  // 整塊埋在土裡、懸在頭頂、小到跨得過去的，都不擋。
  const many = standing.length;
  for (const at of [[0, -2, 0, 2, 2, 2], [0, 4, 0, 2, 2, 2], [0, 0.5, 0, 0.3, 1, 0.3]]) occupy(0, cube, 0, ...at);
  assert.equal(standing.length, many);
  // 斜撐只在人那麼高的一段擋路，十字形的根中間凹進去的地方走得進去。
  const bar = strut(0, [0, 0, 0], [10, 10, 0], 0.2, 0);
  assert(bar && hullGap(bar.hull, 1, 0, n) < 0.01 && hullGap(bar.hull, 5, 0, n) > 2.5);
  const arms = fork(0, { attributes: cube.attributes, index: cube.index }, 0, wedge(4), true, 0, 1, 0, 2, 2, 2);
  assert(arms.length >= 4);
}
// 打碎以後同一個地方就走得過去。
{
  const p = worldPoint(3, 0, 960),
    rock = { x: p.x, z: p.z, r: 1.5, top: 2, base: 0, reach: 1.5 },
    field = createGround({ footing, solids: [rock] });
  assert(!field.free(p.x, p.z));
  rock.gone = () => true;
  assert(field.free(p.x, p.z));
}
// 三座航標自己擋人，旁邊的海面沒有看不見的牆。
{
  const field = createGround({ footing, solids: townSolids([]) });
  for (const o of buoys) {
    const around = [...field.within(o.x, o.z, 1)].filter((s) => s.r === 0.95);
    assert(!field.free(o.x, o.z) && around.length === 1 && hypot(around[0].x - o.x, around[0].z - o.z) < 0.01, '航標沒擋住 ' + o.id);
    assert(field.free(o.x + 2, o.z));
  }
}
console.log(`熔岩：河 ${rivers.length} 段、池 ${pools.length} 處，佔 ${((100 * wet) / tried).toFixed(1)}%，試走 ${stopped} 次都停在岸邊，岸邊燙傷、障礙外框 PASS`);
