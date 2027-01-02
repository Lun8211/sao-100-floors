// 五片花海的野怪分布。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDuel } from './duel.js';
import { entrance, planOf, respawn, wilds } from './duel-plan.js';
import { again, call, centreOf, clearOf, gapAt, herds, order, place } from './spread-plan.js';
import { zoneOf } from './walk.js';

const { hypot, atan2, sin, cos, PI } = Math;
const apart = (a, b) => hypot(a.x - b.x, a.z - b.z);
const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url)));
const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

// 每一群都在自己的花海裡，連繞圈的時候也不出界；隔得夠開，也不靠近任務營地和重新開始的地方。
const ids = new Set(wilds.map((q) => q.id));
for (const g of herds) {
  for (let t = 0; t < 400; t += 20) for (const m of g.members) {
    const c = centreOf(g, t);
    assert.equal(zoneOf({ x: c.x + m.dx, z: c.z + m.dz }), g.zone, g.id);
  }
  const r = hypot(g.x, g.z);
  for (const o of herds) if (o !== g && o.zone === g.zone) assert(apart(o, g) > (gapAt(r) + gapAt(hypot(o.x, o.z))) / 2 - 12, `${g.id} ${o.id}`);
  for (const q of wilds) if (zoneOf(q) === g.zone && !planOf(q.kind).boss) assert(apart(g, q) > 90, `${g.id} 太靠近 ${q.id}`);
  assert(apart(g, entrance) > 60);
  for (const m of g.members) {
    assert(!ids.has(m.id), m.id);
    ids.add(m.id);
    assert(planOf(m.kind).model && m.level >= 56 && m.level <= 64, m.id);
  }
}
const tally = Object.fromEntries(order.map((id) => [id, herds.filter((g) => g.zone === id)]));
for (const [id, list] of Object.entries(tally)) {
  const n = list.reduce((s, g) => s + g.members.length, 0),
    near = list.filter((g) => hypot(g.x, g.z) < 1700).length / 1,
    bigs = list.filter((g) => g.big);
  assert(list.length >= 80 && n >= 100 && n <= 460, `${id} ${list.length} 群 ${n} 隻`);
  assert(bigs.length >= 6 && bigs.every((g) => hypot(g.x, g.z) > 1480), id + ' 精英只在深處');
  assert(near >= 4, id + ' 靠近城的地方也要遇得到');
}

// 每片花海由城門往外直走一趟：同時在場的不超過上限，走遠就收起來，路上遇得到好幾群。
for (const [i, id] of order.entries()) {
  const duel = createDuel({ level: 60, rules, camp: wilds, herds, roll: dice(11 + i) }),
    fixed = duel.foes.length,
    met = new Set();
  let most = 0;
  for (let r = 1300; r < 2780; r += 2) {
    duel.hero.hp = duel.hero.max;
    duel.step(0.2, { ...place(i, 0, r), y: 0 }, { facing: null });
    const wild = duel.foes.filter((q) => q.herd);
    most = Math.max(most, wild.length);
    assert(wild.length <= call.most, id);
    for (const q of wild) met.add(q.herd.id);
  }
  assert(met.size >= 8 && most >= 3, `${id} 只遇到 ${met.size} 群`);
  for (let n = 0; n < 200; n++) duel.step(0.1, { x: 0, y: 0, z: 0 }, { facing: null });
  assert.equal(duel.foes.length, fixed, id + ' 走遠以後全部收起來');
}

// 倒下的：走遠再回來，時間不到不會復活；夠久了才回來。精英要等比較久。
{
  const g = herds.find((o) => o.big),
    duel = createDuel({ level: 60, rules, camp: [], herds: [g], roll: dice(5) }),
    there = { x: g.x + 60, y: 0, z: g.z },
    gone = { x: g.x + 600, y: 0, z: g.z };
  const wait = (p, sec) => { for (let n = 0; n < sec * 5; n++) duel.step(0.2, p, { facing: null }); };
  wait(there, 1);
  assert.equal(duel.foes.length, g.members.length);
  for (const q of duel.foes) Object.assign(q, { state: 'dead', hp: 0, down: 0, t: 0 });
  wait(gone, 30);
  assert.equal(duel.foes.length, 0);
  wait(there, 2);
  assert(duel.foes.every((q) => q.state === 'dead'));
  wait(gone, respawn.after);
  wait(there, 2);
  assert(duel.foes.slice(1).every((q) => q.state !== 'dead') && duel.foes[0].state === 'dead');
  wait(gone, again);
  wait(there, 2);
  assert(duel.foes[0].state !== 'dead');
}

// 背後五公尺外牠不知道，正面就看得到。
{
  const g = { id: 'x', zone: 'F06', x: 0, z: 0, big: false, reach: 0, pace: 0, round: 0, turn: 1, phase: 0, members: [{ id: 'x-0', kind: 'puppet', level: 56, dx: 0, dz: 0 }] },
    look = (d, facing) => {
      const duel = createDuel({ level: 56, rules, camp: [], herds: [g], roll: dice(3) }),
        at = { x: 0, y: 0, z: d };
      duel.step(0.5, at, { facing: null });
      const [q] = duel.foes;
      Object.assign(q, { facing, rest: 99, goal: null, state: 'idle', x: 0, z: 0 });
      duel.step(0.1, at, { facing: null });
      return q.state;
    };
  assert.equal(look(8, 0), 'alert');
  assert.equal(look(8, PI), 'idle');
  assert.equal(look(4, PI), 'alert');
  assert.equal(look(12, 0), 'idle');
}

// 獵犬整隊在走，石頭擋住的地方不走進去。
{
  const g = herds.find((o) => o.zone === 'F08' && !o.big),
    duel = createDuel({ level: 60, rules, camp: [], herds: [g], roll: dice(9), solid: (p) => hypot(p.x - g.x, p.z - g.z) < 30 }),
    at = { x: g.x + 120 * sin(1), y: 0, z: g.z + 120 * cos(1) };
  duel.step(0.5, at, { facing: null });
  const was = duel.foes.map((q) => [q.x, q.z]);
  let far = 0;
  for (let n = 0; n < 1800; n++) {
    duel.step(1 / 30, at, { facing: null });
    for (const q of duel.foes) assert(hypot(q.x - g.x, q.z - g.z) > 29, '走進石頭裡');
    far = Math.max(far, ...duel.foes.map((q, k) => hypot(q.x - was[k][0], q.z - was[k][1])));
  }
  assert(far > 30, '巡邏只走了 ' + far.toFixed(0) + ' 公尺');
  const spread = Math.max(...duel.foes.map((q) => apart(q, duel.foes[0])));
  assert(spread < 16, '隊伍散開了 ' + spread.toFixed(0));
}
console.log('PASS spread: ' + Object.entries(tally).map(([id, l]) => `${id} ${l.length} 群 ${l.reduce((s, g) => s + g.members.length, 0)} 隻`).join('，'));
