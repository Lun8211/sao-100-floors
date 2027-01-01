import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrade, mapQuiz, MAP, COMPASS, POTION, GOODS, START_COL } from './trade.js';
test('開局買得起地圖和指南針；同樣的東西不會買兩次', () => {
  const purse = { col: START_COL, potions: 3 },
    t = createTrade({ purse });
  assert.equal(t.buy(MAP).ok, true);
  assert.equal(t.buy(COMPASS).ok, true);
  assert.equal(purse.col, START_COL - GOODS[MAP].price - GOODS[COMPASS].price);
  assert.ok(t.has[COMPASS]);
  purse.col = 5000;
  assert.equal(t.buy(COMPASS).reason, 'bag_full');
  assert.equal(purse.col, 5000);
});
test('藥水最多 5 瓶，錢和數量都對得上', () => {
  const purse = { col: 1000, potions: 3 },
    t = createTrade({ purse });
  t.buy(POTION);
  t.buy(POTION);
  assert.equal(t.buy(POTION).reason, 'bag_full');
  assert.deepEqual(purse, { col: 700, potions: 5 });
});
test('錢不夠時買不到，也不會扣錢', () => {
  const purse = { col: 100, potions: 3 },
    t = createTrade({ purse });
  assert.equal(t.buy(MAP).reason, 'not_enough_col');
  assert.equal(purse.col, 100);
});
test('測驗的正確答案真的對應到路線', () => {
  const roads = [
    { dir: '北', to: 'C5' },
    { dir: '東', to: 'D6' },
    { dir: '西', to: 'B6' },
  ];
  for (let k = 0; k < 3; k++) {
    const q = mapQuiz(roads, () => k / 3)[0];
    assert.ok(q.ask.includes(`想去 ${roads[q.right].to}`));
    assert.equal(q.choices[q.right], roads[q.right].dir + '邊');
  }
});
test('兩條路通往同一區時，測驗只有一個正確答案', () => {
  const roads = [
    { dir: '北', to: 'C5' },
    { dir: '東', to: 'C5' },
    { dir: '西', to: 'B6' },
  ];
  assert.deepEqual(mapQuiz(roads, () => 0)[0].choices, ['北邊', '西邊']);
});
