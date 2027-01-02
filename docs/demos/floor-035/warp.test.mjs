import test from 'node:test';
import assert from 'node:assert/strict';
import { WarpGrid, DwellClock, DIRS, OPPOSITE } from './warp.js';

const check = (g) => {
  for (let a = 0; a < g.count; a++)
    for (const d of DIRS) {
      const b = g.to(a, d);
      if (b >= 0) {
        assert.notEqual(b, a);
        assert.equal(g.to(b, OPPOSITE[d]), a, '回頭要回到原本那區');
      }
    }
  assert.ok(g.distances(g.goal).every(Number.isFinite), '每一區都走得到巨樅');
  assert.equal(g.to(g.entrance, 'S'), -1);
  assert.equal(g.to(g.goal, 'N'), -1);
};

test('開局照地圖相連：往北就是北邊那格，外緣沒有路', () => {
  const g = new WarpGrid();
  for (let a = 0; a < 36; a++) {
    assert.equal(g.to(a, 'N'), a >= 6 ? a - 6 : -1);
    assert.equal(g.to(a, 'S'), a < 30 ? a + 6 : -1);
    assert.equal(g.to(a, 'E'), a % 6 < 5 ? a + 1 : -1);
    assert.equal(g.to(a, 'W'), a % 6 ? a - 1 : -1);
  }
});

test('連結雙向一致、走得通，重組後仍成立', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = new WarpGrid({ seed });
    check(g);
    for (let k = 0; k < 25; k++) {
      const a = (seed * 7 + k * 11) % g.count,
        before = g.links(a);
      assert.ok(g.rewire(a));
      g.links(a).forEach((n, i) => {
        if (before[i] >= 0) assert.notEqual(n, before[i], '每個出口都要換');
        else assert.equal(n, -1, '外緣不會長出路');
      });
      check(g);
    }
  }
});

test('停留滿 60 秒才換位，最後 3 秒是預兆，換區歸零', () => {
  const c = new DwellClock(60, 3);
  assert.equal(c.tick(56.9), false);
  assert.equal(c.warning, false);
  assert.equal(c.tick(0.2), false);
  assert.equal(c.warning, true);
  c.enter();
  assert.equal(c.warning, false);
  assert.equal(c.tick(59.9), false);
  assert.equal(c.tick(0.2), true);
  assert.equal(c.left, 60);
});
