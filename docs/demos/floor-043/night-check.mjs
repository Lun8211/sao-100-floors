// 深夜街上的人和寄售台的檢查：路線走得通、灰袍會躲人、單子的數量和價錢對得上手冊。無需瀏覽器。
import assert from 'node:assert/strict';
import { createGround, townSolids } from './walk.js';
import { lifeSolids } from './life-plan.js';
import { cloak, createCloak, createRound, guardScript, guards, haunt, prowls, rounds, trace } from './night-plan.js';
import { PER, blankStall, boothScript, booths, deskScript, fee, hand, make, openOrders, orders, practice, shelf, spots, take } from './stall-plan.js';
import { blankLife, cycle, readLife, wage } from './life-plan.js';
import { untouched } from './side-plan.js';

const ground = createGround({ footing: () => 0, solids: [...townSolids(), ...lifeSolids()] });
const hard = (q) => q.every((t) => typeof t === 'string' && t.trim() && !/undefined|NaN/.test(t) && !/魔法|附魔|magic/i.test(t));
const talk = (script) => {
  for (const node of Object.values(script)) {
    assert(node.lines.length && node.choices.length <= 9);
    for (const q of [...node.lines, ...node.choices.map((o) => o.text)]) assert(q.length === 2 && hard(q), JSON.stringify(q));
  }
};

// ---- 巡邏 ----
let metres = 0;
for (const { id, path } of rounds) {
  const { whole } = trace(path, 0);
  metres += whole;
  for (let d = 0; d < whole; d += 0.5) {
    const p = trace(path, d);
    assert(ground.free(p.x, p.z, 0.3), `${id} 走到 ${d} 公尺撞上東西 (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  }
}
{
  const r = createRound(rounds[1]);
  let p = r.step(0.05, null);
  for (let k = 0; k < 200; k++) p = r.step(0.05, null);
  assert(p.pace > 1.1 && p.phase > 10);
  // 擋在前面就停下來，面向人；讓開以後繼續走。
  const me = { x: p.x + Math.sin(p.yaw) * 1.4, z: p.z + Math.cos(p.yaw) * 1.4 };
  for (let k = 0; k < 80; k++) p = r.step(0.05, me);
  assert.equal(p.pace, 0);
  assert(Math.hypot(me.x - p.x, me.z - p.z) > 0.7, '停得太近');
  for (let k = 0; k < 80; k++) p = r.step(0.05, { x: 0, z: 0 });
  assert(p.pace > 1.1);
}

// ---- 灰袍 ----
const side = { ...untouched() };
const view = (o = {}) => ({ hour: 2, cleared: false, side, lit: [], step: () => 'new', ...o });
assert(prowls(view()) && !prowls(view({ hour: 0 })) && !prowls(view({ side: { ...side, choice: 'exposed' } })));
{
  const c = createCloak(() => 0),
    me = { x: haunt.x + 28, z: haunt.z + 8 };
  let seen = 0,
    gone = false;
  for (let k = 0; k < 900; k++) {
    const p = c.step(0.05, me, true);
    if (p) {
      seen++;
      assert(ground.free(p.x, p.z, 0.25), `灰袍穿過了東西 (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    } else if (seen) gone = true;
  }
  assert(seen > 100 && gone, '沒有走完一趟');
  // 追上去也追不到：他跑得比人快走還快，而且總有一頭可以拐。
  const d = createCloak(() => 0),
    hunter = { ...me };
  let bolt = false,
    left = false,
    near = Infinity;
  for (let k = 0; k < 1200 && !left; k++) {
    const p = d.step(0.05, hunter, true);
    if (!p) {
      if (bolt) left = true;
      continue;
    }
    bolt ||= p.fled;
    const gap = Math.hypot(p.x - hunter.x, p.z - hunter.z);
    near = Math.min(near, gap);
    hunter.x += ((p.x - hunter.x) / gap) * 0.05 * 5;
    hunter.z += ((p.z - hunter.z) / gap) * 0.05 * 5;
  }
  assert(bolt && left, '追得到灰袍');
  assert.equal(createCloak().step(1, me, false), null);
}
assert.equal(new Set([...guards, cloak].map((o) => o.id)).size, rounds.length + 1);
for (const g of guards) for (const c of [view(), view({ side: { ...side, choice: 'exposed', prosper: true } }), view({ cleared: true })]) talk(guardScript(g.id, c));

// ---- 寄售台 ----
assert.equal(orders.length, PER * 5);
assert.equal(new Set(orders.map((o) => o.id)).size, orders.length);
for (const craft of ['smithing', 'alchemy', 'cooking']) assert.equal(orders.filter((o) => o.craft === craft).length, 5);
assert.equal(fee.cap, 21000);
for (const g of Object.keys(practice)) {
  assert(fee[g] >= 1200 && fee[g] <= 1600 && practice[g] >= 150 && practice[g] <= 250);
  // 每一張都做成同樣的品質，一路交到底。
  const stall = blankStall();
  let paid = 0;
  for (let lit = 0; lit <= 5; lit++) {
    if (!lit) assert.equal(openOrders(0, stall).length, 0);
    for (let o; (o = openOrders(lit, stall)[0]); ) {
      assert(o.n <= lit * PER, '單子開得太早');
      assert(take(stall, lit, o.id) && !take(stall, lit, o.id));
      assert(!hand(stall), '還沒做就交得了貨');
      assert(!make(stall, o.craft === 'cooking' ? 'smithing' : 'cooking', g), '做錯東西也算數');
      assert(make(stall, o.craft, g) && !make(stall, o.craft, g));
      const col = hand(stall);
      assert(col >= 1200 && col <= 1600, `${g} ${col}`);
      paid += col;
    }
  }
  assert(paid === stall.earned && paid <= fee.cap);
  assert(paid >= 18000, `${g} 只賺到 ${paid}`);
}
// 練手的工錢和其他零工合在一起，一輪不超過上限。
{
  const life = blankLife();
  let sum = 0;
  for (let k = 0; k < 20; k++) sum += wage(life, practice.perfect);
  assert.equal(sum, cycle.cap);
}
// 存檔：往返不變，壞掉的欄位換回空白。
{
  const life = blankLife();
  Object.assign(life.stall, { order: 'order-3', grade: 'good', done: ['order-1'], earned: 1300 });
  assert.deepEqual(readLife(JSON.parse(JSON.stringify(life))).stall, life.stall);
  assert.deepEqual(readLife({ stall: { order: 'x', grade: 7, done: ['order-1', 'nope', 'order-1'], earned: -5 } }).stall, { order: '', grade: '', done: ['order-1'], earned: 0 });
  assert.deepEqual(readLife({}).stall, blankStall());
}
for (const lit of [[], ['wood'], ['wood', 'fire', 'water', 'metal', 'earth']])
  for (const stall of [blankStall(), { ...blankStall(), order: 'order-1' }, { ...blankStall(), order: 'order-2', grade: 'perfect' }, { ...blankStall(), done: orders.map((o) => o.id), earned: 20000 }])
    talk(deskScript(view({ lit, life: { stall } })));
for (const b of booths) for (const s of [side, { ...side, prosper: true }]) talk(boothScript(b)(view({ side: s })));
assert.equal(shelf(side, 'smithing'), 0);
assert.equal(shelf({ ...side, prosper: true }, 'smithing'), 3);
// 四個位置前面都站得到人。
for (const o of spots) {
  const p = { x: o.x + 0.95 * Math.sin(o.yaw), z: o.z + 0.95 * Math.cos(o.yaw) };
  assert(ground.free(p.x, p.z, 0.3), o.id);
}
console.log(`PASS night: ${guards.length} guards over ${Math.round(metres)} m, grey figure gets away, ${orders.length} orders up to ${fee.cap} Col`);
