// 狼狽狀態、護目鏡的戰鬥提示和鉤爪自救。node docs/demos/floor-043/mess-check.mjs
import assert from 'node:assert/strict';
import { createMess, gulps, kinds } from './mess-plan.js';
import { battleSights, cage } from './sight-plan.js';
import { buoys, createTide, rescue, sea, spotOf } from './tide-plan.js';

for (const o of Object.values(kinds)) assert(o.seconds > 0 && o.name.length === 2 && (o.hidden || o.text.length === 2));
const m = createMess();
// 猜錯兩次才上頭，十二秒內走路會飄，酒氣留得久一些。
for (let k = 1; k < gulps; k++) assert.equal(m.gulp(), false);
assert.equal(m.gulp(), true);
assert(m.has('drunk') && m.has('breath') && m.view.length === 1);
assert([1, 2, 3, 4].some((t) => Math.abs(m.sway(t)) > 0.2) && [1, 2, 3, 4].every((t) => Math.abs(m.sway(t)) < 0.9));
for (let k = 0; k < 125; k++) m.step(0.1, null, false, true);
assert(!m.has('drunk') && m.has('breath') && m.sway(1) === 0);
// 焦糖九十秒自己掉，也洗得掉。
m.add('caramel');
assert.equal(m.view[0].left, 90);
assert(m.clear('caramel') && !m.clear('caramel'));
// 在海裡不算，回到城裡才濕答答；穿著踏潮靴才會帶鹽霜。
m.step(1, 'swim', false, false);
assert(!m.has('wet'));
m.step(1, null, false, true);
assert(m.has('wet') && !m.has('frost'));
m.clear('wet');
m.step(1, 'ice', true, false);
m.step(1, null, true, true);
assert(!m.has('wet') && m.has('frost'));

// 護目鏡：真身和拍點、煙裡的鴉羽、拖曳邊界。
const at = { x: 0, z: 0 },
  foe = (kind, id, t, more = {}) => ({ id: 'q', kind, x: 12, z: 0, t, state: 'move', plan: {}, move: { plan: { id, ...more } } });
assert.equal(battleSights([foe('gallows', 'incense', 1)], at).length, 1);
assert.equal(battleSights([{ ...foe('gallows', 'incense', 1), state: 'dead' }], at).length, 0);
assert.equal(battleSights([foe('seraphina', 'cage', cage.from - 0.1)], at).length, 0);
cage.beats.forEach((t, k) => assert(battleSights([foe('seraphina', 'cage', t - 0.05)], at)[0].name[0].includes(`第 ${k + 1} 拍`)));
const [edge] = battleSights([foe('serentis', 'riptide', 0.4, { pull: { to: 0.8, reach: 9, speed: 11 } })], at);
assert(Math.abs(edge.x - 3) < 1e-9 && edge.away === 3);
assert.equal(battleSights([foe('serentis', 'riptide', 0.9, { pull: { to: 0.8, reach: 9, speed: 11 } })], at).length, 0);

// 鉤爪：落水的三秒內，附近有點亮的浮樁才勾得回去。
const tide = createTide(),
  b = buoys[0],
  spot = spotOf(b.sea[0] + 10, b.sea[1]);
tide.boots = true;
assert.equal(tide.hook(spot), null);
Object.assign(tide, { mode: 'ice', salt: 0 });
tide.fall();
assert.equal(tide.hook(spot), null, '一座都沒亮');
sea.lit.add(b.id);
assert.equal(tide.hook(spotOf(b.sea[0], b.sea[1] + rescue.hook + 20)), null, '太遠');
const to = tide.hook(spot);
assert(to?.id === b.id && !tide.fallen && tide.salt > 0);
sea.lit.clear();
console.log('PASS mess: states, sway, goggles hints, hook rescue');
