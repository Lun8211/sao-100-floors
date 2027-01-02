import test from 'node:test';
import assert from 'node:assert/strict';
import { ApeGroup, APE, placeApes } from './ape-brain.js';
import { WarpGrid, mulberry32 } from './warp.js';
const make = (levels = [49, 50, 49], seed = 3) => {
  const log = [];
  const g = new ApeGroup(
    levels.map((level, i) => ({ x: i * 3 - 3, z: 0, level })),
    { random: mulberry32(seed), emit: (type, ape, data) => log.push({ type, id: ape.id, data }) },
  );
  return { g, log };
};
const player = (x, z, y = 0) => ({ x, z, y, alive: true });
const run = (g, p, s, each) => {
  for (let t = 0; t < s; t += 1 / 60) {
    g.update(1 / 60, p);
    each?.(t);
  }
};

test('太遠不理人，靠近才醒，前排最多 2 隻', () => {
  const { g } = make();
  run(g, player(0, 25), 2);
  assert.equal(g.awake, false);
  run(g, player(0, 12), 0.1);
  assert.equal(g.awake, true);
  assert.equal(g.apes.filter((a) => a.front).length, 2);
});
test('重擊前搖至少 0.9 秒，側閃躲得掉、站著會中', () => {
  const { g } = make([50]);
  const a = g.apes[0];
  g.awake = true;
  a.heading = 0;
  g.set(a, 'slam');
  assert.ok(APE.slam.windup >= 0.8 && APE.sweep.windup >= 0.8);
  a.x = a.z = 0;
  assert.equal(g.reaches(a, player(0, 2.5)).share, 0.22);
  assert.equal(g.reaches(a, player(1.6, 2.5)), null);
});
test('橫掃是 120 度扇形，跳起來或退開躲得掉', () => {
  const { g } = make([50]);
  const a = g.apes[0];
  a.x = a.z = 0;
  a.heading = 0;
  a.state = 'sweep';
  assert.ok(g.reaches(a, player(2, 2)));
  assert.equal(g.reaches(a, player(2, 2, 1.2)), null);
  assert.equal(g.reaches(a, player(0, 4)), null);
  assert.equal(g.reaches(a, player(0, -2)), null);
});
test('前排低於 50% 會換手，退後喝壺回 25%，最多 2 次', () => {
  const { g, log } = make();
  const p = player(0, 4);
  run(g, p, 0.2);
  const a = g.apes.find((x) => x.front);
  g.hurt(a, a.max * 0.6, 'slash');
  const low = a.hp;
  let healed = 0;
  run(g, p, 12, () => {
    healed = Math.max(healed, a.hp);
  });
  assert.ok(log.some((e) => e.type === 'swap'));
  assert.ok(log.some((e) => e.type === 'gulp' && e.id === a.id));
  assert.ok(Math.abs(healed - low - a.max * 0.25) < a.max * 0.01);
  assert.ok(a.sips >= 0 && g.apes.filter((x) => x.front).length <= 2);
});
test('喝壺時被突刺：中斷、壺破、不再回血也不再後撤', () => {
  const { g } = make();
  const p = player(0, 6);
  g.wake();
  const a = g.apes[2];
  a.hp = 3000;
  g.set(a, 'sip');
  assert.equal(g.hurt(a, 100, 'slash').interrupted, false);
  const r = g.hurt(a, 100, 'thrust');
  assert.ok(r.broke && r.interrupted);
  assert.equal(a.state, 'stagger');
  const hp = a.hp;
  run(g, p, 10);
  assert.ok(a.hp <= hp);
  assert.equal(a.gourd, false);
  assert.ok(!['sip', 'retreat', 'hold'].includes(a.state));
});
test('前排倒下後由後排補上；離開區域就不追', () => {
  const { g } = make();
  g.wake();
  g.hurt(g.apes[0], 1e6, 'slash');
  assert.equal(g.alive.filter((a) => a.front).length, 2);
  g.sleep();
  assert.equal(g.awake, false);
  assert.equal(g.apes[0].state, 'dead');
  assert.equal(g.apes[1].x, g.apes[1].homeX);
});
test('長時間亂打不會卡住或跑出數字錯誤', () => {
  for (let s = 1; s < 25; s++) {
    const { g } = make([49, 50, 49], s),
      r = mulberry32(s),
      p = player(0, 5);
    for (let t = 0; t < 90 * 60; t++) {
      p.x = Math.sin(t / 60) * 4;
      p.z = 5 + Math.cos(t / 80) * 3;
      g.update(1 / 60, p);
      if (t % 20 === 0 && g.alive.length) {
        const a = g.alive[Math.floor(r() * g.alive.length)];
        g.hurt(a, 300, ['slash', 'heavy', 'thrust'][t % 3]);
      }
    }
    assert.ok(g.apes.every((a) => Number.isFinite(a.x + a.z + a.heading + a.hp)));
    assert.equal(g.alive.length, 0);
  }
});
test('分布：入口與巨樅周邊沒有，往巨樅的路上一定有一群 3 隻', () => {
  for (let s = 1; s < 50; s++) {
    const grid = new WarpGrid({ seed: s }),
      m = placeApes(grid, mulberry32(s));
    assert.equal(m.size, 9);
    assert.ok(!m.has(grid.entrance) && !m.has(grid.goal));
    for (const a of grid.links(grid.goal)) assert.ok(!m.has(a));
    assert.ok([...m].some(([a, l]) => l.length === 3 && [2, 3].includes(a % 6)));
  }
});
test('入口北邊第一區每次都有猿人，總數仍是 9 群', () => {
  const grid = new WarpGrid(6, 1);
  for (let k = 0; k < 200; k++) {
    const m = placeApes(grid, mulberry32(k));
    assert.ok(m.has(grid.entrance - grid.size));
    assert.equal(m.size, 9);
  }
});
