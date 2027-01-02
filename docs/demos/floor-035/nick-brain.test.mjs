import test from 'node:test';
import assert from 'node:assert/strict';
import { Nicholas, NICK } from './nick-brain.js';
import { mulberry32 } from './warp.js';
const tree = { x: 0, z: -6, r: 2.6 },
  me = (o = {}) => ({ x: 0, z: 10, y: 0, alive: true, stunned: false, immune: false, ...o });
const make = (seed = 1) => {
  const log = [];
  const n = new Nicholas({
      tree,
      random: mulberry32(seed),
      emit: (type, data) => log.push({ type, data, at: clock.t }),
    }),
    clock = { t: 0 };
  return {
    n,
    log,
    clock,
    run(s, p, each) {
      for (let q = 0; q < s; q += 1 / 60) {
        clock.t += 1 / 60;
        n.update(1 / 60, p);
        each?.(n);
      }
    },
  };
};
const start = (g, p) => {
  g.n.call(p);
  g.run(NICK.bell + NICK.fall + NICK.land + 0.1, p);
};

test('鐘聲 3 秒後從天而降；鐘聲與落下時打不到，落地不傷人', () => {
  const g = make(),
    p = me();
  g.n.call(p);
  g.run(2.9, p);
  assert.equal(g.n.state, 'bell');
  g.n.hurt(9999);
  assert.equal(g.n.hp, 80000);
  g.run(0.2, p);
  assert.equal(g.n.state, 'fall');
  g.run(1.1, p);
  assert.equal(g.n.state, 'land');
  assert.ok(!g.log.some((e) => e.type === 'strike' || e.type === 'hit'));
  assert.ok(g.n.awake);
});
test('前搖與硬直照規格', () => {
  assert.deepEqual([NICK.sweep.windup, NICK.bag.windup, NICK.snow.windup], [1.0, 1.2, 1.5]);
  assert.deepEqual([NICK.sweep.recover, NICK.bag.recover, NICK.snow.recover], [1.0, 0.9, 1.2]);
  assert.equal(NICK.bars * NICK.bar, NICK.total);
});
test('第 1、2 條血只用橫掃，第 3 條加禮物袋，第 4 條三招都用', () => {
  for (const [hp, want] of [
    [80000, ['sweep']],
    [40000, ['bag', 'sweep']],
    [20000, ['bag', 'snow', 'sweep']],
  ]) {
    const g = make(hp),
      p = me();
    start(g, p);
    g.n.hp = hp;
    g.n.phaseSeen = g.n.phase;
    g.run(40, p);
    assert.deepEqual(
      [...new Set(g.log.map((e) => e.type).filter((t) => ['sweep', 'bag', 'snow'].includes(t)))].sort(),
      want,
    );
  }
});
test('站著會被橫掃打中；退開或跳起來不會', () => {
  const g = make(),
    p = me();
  start(g, p);
  g.run(8, p);
  assert.ok(g.log.some((e) => e.type === 'strike' && e.data));
  for (const o of [{ z: 40 }, { y: 1.8 }]) {
    const h = make(),
      q = me();
    start(h, q);
    while (h.n.state !== 'sweep') h.run(1 / 60, q);
    Object.assign(q, o);
    h.run(1.4, q);
    assert.ok(h.log.some((e) => e.type === 'strike' && !e.data));
  }
});
test('玩家暈眩時不會接橫掃；免疫中不會再暈', () => {
  const g = make(3),
    p = me({ stunned: true });
  start(g, p);
  g.n.hp = 20000;
  g.n.phaseSeen = 3;
  g.run(30, p);
  assert.ok(!g.log.some((e) => e.type === 'sweep'));
  const h = make(3),
    q = me({ immune: true });
  start(h, q);
  h.n.hp = 20000;
  h.n.phaseSeen = 3;
  h.run(40, q);
  const snow = h.log.filter((e) => e.type === 'hit' && e.data.hit && e.data.shell.kind === 'snow');
  assert.ok(snow.length && snow.every((e) => !e.data.hit.stun));
});
test('提示圈 1.5 秒後才落雪', () => {
  const g = make(5),
    p = me();
  start(g, p);
  g.n.hp = 20000;
  g.n.phaseSeen = 3;
  g.n.order = 2;
  g.run(14, p);
  const r = g.log.find((e) => e.type === 'ring'),
    h = g.log.find((e) => e.type === 'hit' && e.data.shell === r.data);
  assert.ok(Math.abs(h.at - r.at - 1.5) < 0.05);
});
test('打倒之後不再攻擊', () => {
  const g = make(),
    p = me();
  start(g, p);
  assert.ok(g.n.hurt(80000).dead);
  const k = g.log.length;
  g.run(10, p);
  assert.equal(g.log.length, k);
});
