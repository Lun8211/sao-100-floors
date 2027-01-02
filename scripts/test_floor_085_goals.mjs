// 第 85 層：地圖上的目標標記（goals.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { wayTo, onRoute, sideGoals } from '../docs/demos/floor-085/goals.js';
import { NODES, ROUTE, routeDist } from '../docs/demos/floor-085/data.js';
import { Quest, SPOTS } from '../docs/demos/floor-085/quest.js';

const node = (id) => NODES.find((n) => n.id === id);

test('近的目標指目標本身，遠的目標指土路上的下一段', () => {
  assert.deepEqual(wayTo({ x: 0, y: 14 }, SPOTS.barrel), { x: SPOTS.barrel.x, y: SPOTS.barrel.y });
  const to = wayTo({ x: 0, y: 14 }, node('lake'));
  assert.ok(routeDist(to.x, to.y) < 0.5, '在土路上');
  assert.ok(to.x < -80 && to.y > 60 && to.y < 260, `先往西北的霧林道，不是直接往東北的湖：${JSON.stringify(to)}`);
});

test('沿著標記走，從每個地方都走得到目標', () => {
  for (const goal of [node('lake'), node('hall'), SPOTS.barrel]) for (const from of ROUTE.filter((_, i) => i % 9 === 0)) {
    let me = { ...from }, n = 0;
    while (Math.hypot(goal.x - me.x, goal.y - me.y) > 170 && n++ < 60) { const to = wayTo(me, goal), L = Math.hypot(to.x - me.x, to.y - me.y); me = { x: me.x + (to.x - me.x) / L * 60, y: me.y + (to.y - me.y) / L * 60 }; const on = onRoute(me.x, me.y); me = { x: on.x, y: on.y }; }
    assert.ok(n < 60, `從 ${from.x.toFixed(0)},${from.y.toFixed(0)} 走不到`);
  }
});

test('接了的支線每一步都有地點，完成後消失', () => {
  const q = new Quest(), life = [{ kind: 'herbs', zone: 'bounty', x: 1, y: 1 }, { kind: 'herbs', zone: 'shroud', x: 2, y: 2 }, { kind: 'alchemy', x: 3, y: 3 }];
  const me = { x: 0, y: 0 };
  assert.equal(sideGoals(q, life, me).length, 0);
  q.interact('barrel'); q.interact('heqing');
  assert.deepEqual(sideGoals(q, life, me), [{ id: 'one-white-stroke', x: 2, y: 2, side: true }], '草藥在霧林道，不是豐饒林道');
  q.lifeResult('herbs', { status: 'success', item: 'f085_herbs_01' });
  assert.equal(sideGoals(q, life, me)[0].x, 3);
  q.lifeResult('alchemy', { status: 'success', item: 'f085_alchemy_01' });
  assert.equal(sideGoals(q, life, me)[0].x, SPOTS.heqing.x);
  q.interact('heqing');
  assert.equal(sideGoals(q, life, me).length, 0);
});

test('流水迴廊的石釘與標記在兩側水槽裡：站在中間的走道上就看得到提示，不必貼牆或繞進槽裡', () => {
  const pa = NODES.find((n) => n.id === 'passage');
  for (const id of ['studL', 'studR', 'mark1', 'mark2']) {
    const s = SPOTS[id]; assert.ok(Math.hypot(s.x - pa.x, 0) < s.r, id);
    const other = id === 'studL' ? 'studR' : id === 'mark1' ? 'mark2' : null;
    if (other) assert.ok(Math.hypot(s.x - SPOTS[other].x, s.y - SPOTS[other].y) > 0 && s.r < Math.hypot(s.x - SPOTS[other].x, s.y - SPOTS[other].y), '兩個不能同時搶提示');
  }
});

test('圖鑑的來源寫的是名稱，不是程式裡的代號', async () => {
  const { CODEX } = await import('../docs/demos/floor-085/codex.js');
  for (const list of Object.values(CODEX)) for (const e of list) if (/^[a-z]+$/.test(e.source || '')) assert.ok(CODEX.monsters.find((m) => m.id === e.source)?.name, e.source);
});
