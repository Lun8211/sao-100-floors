// 隨身小包和代步的檢查：懷表的倒數、換裝、花茶和結晶、空心果、跨境的裝備效果、舊道疾行、站牌和營地。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as carry from './carry-plan.js';
import * as way from './way-plan.js';
import { createDuel } from './duel.js';
import { wilds } from './duel-plan.js';
import { heat } from './kiln-plan.js';
import { shock } from './rail-plan.js';
import { ice } from './tide-plan.js';
import { blankLife, caches, doors, readLife, reliefs, trades, lifeSolids } from './life-plan.js';
import { places } from './plot-plan.js';
import { resolve } from './side-plan.js';
import { spots } from './story.js';
import { trail } from './field-plan.js';
import { step } from './layout.js';
import { createGround, townSolids, zoneOf } from './walk.js';
import { about, priceOf, shelves } from './wares.js';
import { beat, sync } from './spire-plan.js';

const { CURE, HOMEWARD, NUT, WATCH, cueOf, dialOf, dress, tea, wear } = carry,
  rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url), 'utf8')),
  gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- 懷表 ----
assert.equal(dialOf(-1), null);
assert.equal(dialOf(beat.reset), null);
assert.deepEqual([0, 2.5, 4].map((t) => dialOf(t).phase), ['drop', 'bar', 'run']);
assert.equal(dialOf(2).left, 6);
const third = sync.count.length * sync.beat;
assert(cueOf(third).tight && cueOf(third + 0.39).tight && !cueOf(third + 0.41).tight && !cueOf(0).tight);

// ---- 店裡 ----
assert.deepEqual([shelves.clock.list[WATCH], shelves.crystal.list[CURE], shelves.crystal.list[HOMEWARD]], [1400, 1600, 4500]);
for (const id of [WATCH, CURE, HOMEWARD]) assert(about[id].name.every(Boolean) && about[id].note.every(Boolean));
for (const o of Object.values(shelves)) if (o.beside) assert(shelves[o.beside].beside && Object.keys(o.list).length <= 9);
assert.equal(priceOf('crystal', CURE, [], { choice: 'exposed', prosper: true }), 1200);

// ---- 換裝 ----
const all = { boots: true, treads: true, goggles: true, bracers: true, clasp: true, oil: 3 },
  out = carry.blankOutfit();
assert.deepEqual(wear(carry.haveOf(all), out), { feet: 'cryo', trinket: 'goggles' });
assert.deepEqual([['W01', 'cryo', 'bracers'], ['W02', 'cryo', 'goggles'], ['W04', 'cryo', 'goggles'], ['W05', 'treads', 'goggles']].map(([z]) => Object.values(wear(carry.haveOf(all), out, z))), [['cryo', 'bracers'], ['cryo', 'goggles'], ['cryo', 'goggles'], ['treads', 'goggles']]);
assert.deepEqual(wear(carry.haveOf(all), { ...out, now: 'three', manual: true }, 'W05'), { feet: 'cryo', trinket: 'clasp' });
// 只有一件的時候就穿那一件，沒有就空著。
assert.deepEqual(wear({ treads: true }, out, 'W02'), { feet: 'treads', trinket: null });
for (const zone of ['city', 'W01', 'W02', 'W03', 'W04', 'W05']) {
  const d = dress(all, out, zone);
  assert.equal(+d.boots + +d.treads, 1);
  assert.equal(+d.goggles + +d.bracers + +d.clasp, 1);
  assert.equal(d.oil, 3);
}
assert.equal(readLife({ outfit: { now: 'nine', one: 'treads+clasp', two: 'x' } }).outfit.one, 'treads+clasp');
assert.equal(readLife({ outfit: { now: 'nine', two: 'x' } }).outfit.now, 'one');
assert.deepEqual(readLife({ travel: { gates: ['cart-1', 'cart-plaza', 'z'], camps: ['camp-fire', 3], pins: ['door', 'q'] } }).travel, { gates: ['cart-1'], camps: ['camp-fire'], pins: ['door'] });

// ---- 戰鬥 ----
function arena(spot, dice = 0.99) {
  const events = [],
    duel = createDuel({ rules, camp: wilds, roll: () => dice, level: 62 }),
    here = { x: spot.x, y: 0, z: spot.z };
  const go = (sec, input = {}) => {
    let wish;
    for (let t = 0; t < sec - 1e-9; t += 1 / 60) {
      wish = duel.step(1 / 60, here, { moving: false, sprint: false, facing: null, ...input });
      events.push(...wish.events);
    }
    return wish;
  };
  go(0.1);
  return { duel, events, here, go, last: (type) => (go(1 / 60), events.filter((e) => e.type === type).at(-1)) };
}
const puppet = createDuel({ rules, camp: wilds, roll: () => 0.99, level: 60 }).foes.find((q) => q.id === 'p1');
{
  // 解毒結晶一次清掉全部，沒有異常就不浪費。
  const t = arena({ x: puppet.x + 60, z: puppet.z });
  t.duel.hero.kit.cure = 1;
  assert.equal(t.duel.do('cure'), false);
  t.duel.ill.apply('venom');
  t.duel.ill.apply('bleed');
  assert(t.duel.do('cure'));
  assert(!t.duel.ill.has('venom') && !t.duel.ill.has('bleed') && t.duel.hero.kit.cure === 0);
  // 花茶：兩成抗性，濃的兩倍長。
  t.duel.sip(false);
  assert.equal(t.duel.ill.power('tea'), tea.share);
  assert.equal(t.duel.ill.view().find((e) => e.id === 'tea').left, 900);
}
{
  // 空心果：引開最近的一隻，八秒後恢復，隔十五秒才能再丟。
  const t = arena({ x: puppet.x + 12, z: puppet.z + 6 });
  t.duel.hero.kit.nut = 2;
  t.duel.hero.facing = Math.atan2(puppet.x - t.here.x, puppet.z - t.here.z);
  assert(t.duel.do('nut'), '空心果丟不出去');
  const lured = t.duel.foes.find((q) => q.id === t.last('nut').id);
  assert(lured && !lured.plan.boss && !lured.plan.named);
  assert.equal(lured.state, 'idle');
  t.go(3);
  assert(lured.lure && gap(lured, t.last('nut')) < 6, '沒有走過去看');
  assert.equal(t.duel.do('nut'), false);
  t.go(6);
  assert(!lured.lure);
  t.go(7);
  assert.equal(t.duel.hero.toss, 0);
}
{
  // 庚鈞：貼身噴寒氣，用掉三成冷鹽，正面多吃一成五。
  const seed = createDuel({ rules, camp: wilds, roll: () => 0.99, level: 62 }).foes.find((q) => q.kind === 'gengjun'),
    t = arena({ x: seed.x, z: seed.z - 4.5 }),
    dragon = t.duel.foes.find((q) => q.kind === 'gengjun');
  Object.assign(dragon, { state: 'chase', t: 0 });
  assert.equal(t.duel.do('vent'), false);
  t.duel.tide.boots = true;
  t.duel.tide.salt = ice.salt;
  t.here.x = dragon.x;
  t.here.z = dragon.z - dragon.plan.body - 2;
  t.go(0.02);
  assert(t.duel.do('vent'), '急排噴不出來');
  assert(Math.abs(t.duel.tide.salt - ice.salt * (1 - shock.cost)) < 1e-6);
  assert(dragon.brittle > shock.last);
  assert.equal(t.duel.do('vent'), false);
}
assert.equal(heat.wear, 2.5);

// ---- 舊運料道 ----
{
  const a = 1.5 * step,
    on = (r, off = 0) => ({ x: r * Math.sin(a) + (trail(1, r) + off) * Math.cos(a), z: (trail(1, r) + off) * Math.sin(a) - r * Math.cos(a) }),
    p = [1000, 1020, 1040, 1060, 1100, 1150].map((r) => on(r)).find((q) => zoneOf(q) === 'F06');
  assert(p && way.onRoad('F06', p) && !way.onRoad('F06', { x: p.x + 9 * Math.cos(a), z: p.z + 9 * Math.sin(a) }));
  const s = way.createStride(),
    run = (o) => s.step(0.5, { zone: 'F06', at: p, speed: 4, busy: false, ...o });
  assert.deepEqual([run(), run(), run(), run()], [false, false, false, true]);
  assert.equal(run({ busy: true }), false);
  assert.equal(run(), false);
  assert(!way.onRoad('city', { x: 0, z: 0 }) && !way.onRoad('W02', { x: 900, z: -300 }));
}

// ---- 站牌、營地、測繪台 ----
const ground = createGround({ footing: () => 0, solids: [...townSolids(), ...lifeSolids()] }),
  others = [...spots.values(), ...places, ...trades, ...caches, ...doors, ...reliefs];
assert.equal(way.stops.length, 6);
assert.equal(way.camps.length, 5);
for (const o of [...way.stops, way.table, way.box]) {
  const s = ground.settle(o);
  assert(gap(s, o) - o.wide < 1.6, `${o.id} 走不到`);
  assert(zoneOf(o) === 'city', o.id);
  for (const p of others) assert(gap(p, o) > 2, `${o.id} 和 ${p.id} 疊在一起`);
}
for (const o of way.stops) {
  const p = way.arrive(o);
  assert(gap(ground.settle(p), p) < 0.05, `${o.id} 下車的地方被擋住`);
  const c = way.parked(o);
  assert(others.every((q) => gap(q, c) > 2), `${o.id} 的車擋到別人`);
}
for (const o of way.camps) assert.equal(zoneOf(way.dropAt(o)), o.zone, o.id);
const pair = (p, where) => assert(Array.isArray(p) && p.length === 2 && p.every((t) => t?.trim()) && !/魔法|附魔|magic/i.test(p.join()), where + JSON.stringify(p));
for (const life of [blankLife(), { ...blankLife(), travel: { gates: way.stops.slice(1).map((o) => o.id), camps: way.camps.map((o) => o.id), pins: ['door'] } }])
  for (const yard of [false, true]) {
    const c = { life, yard };
    for (const script of [...way.stops.map((o) => way.stopScript(o, c)), way.tableScript(c), way.boxScript(c)])
      for (const made of Object.values(script)) {
        const node = resolve(made, c);
        assert((node.choices ?? []).length <= 9);
        for (const p of [...node.lines, ...(node.choices ?? []).map((o) => o.text)]) pair(p, 'way');
        for (const o of node.choices ?? []) if (o.to) assert(o.to in script);
      }
  }
console.log('carry OK');
