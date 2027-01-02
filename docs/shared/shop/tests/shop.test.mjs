import test from 'node:test';
import assert from 'node:assert/strict';
import { createShop, DEFAULT_SELL_RATIO } from '../shop.js';

function player(col = 100, items = {}, cap = Infinity) {
  let c = col; const bag = { ...items };
  const total = () => Object.values(bag).reduce((a, b) => a + b, 0);
  return {
    wallet: { col: () => c, add: (n) => { c += n; } },
    inventory: {
      count: (id) => bag[id] || 0,
      add: (id, n) => { bag[id] = (bag[id] || 0) + n; },
      remove: (id, n) => { if ((bag[id] || 0) < n) return false; bag[id] -= n; return true; },
      canAdd: (_id, n) => total() + n <= cap,
    },
    bag,
  };
}
const H = 3600000;

test('#411 兩個攤位搶最後一瓶，連按只成交一次', () => {
  const p = player(100); let t = 0;
  const shelf = { potion: { price: 100, stock: 1 } };
  const a = createShop({ id: 'a', shelf, now: () => t, ...p });
  const b = createShop({ id: 'b', shelf, now: () => t, ...p });
  assert.equal(a.buy('potion', 1, { txId: 'x1' }).ok, true);
  const again = a.buy('potion', 1, { txId: 'x1' });
  assert.equal(again.duplicate, true);
  assert.equal(a.buy('potion').reason, 'out_of_stock');
  assert.equal(b.buy('potion').reason, 'not_enough_col');
  assert.equal(p.wallet.col(), 0);
  assert.equal(p.bag.potion, 1);
});

test('#411 寫檔失敗時錢、背包、庫存都不變', () => {
  const p = player(100);
  const s = createShop({ id: 's', shelf: { potion: { price: 30, stock: 2 } }, now: () => 0,
    persist: () => { throw new Error('disk'); }, ...p });
  assert.equal(s.buy('potion').reason, 'save_failed');
  assert.equal(p.wallet.col(), 100);
  assert.equal(p.inventory.count('potion'), 0);
  assert.equal(s.stock('potion'), 2);
});

test('#411 讀檔不會自動補滿，也不重複成交；跨週期才補貨', () => {
  const p = player(1000); let t = 0;
  const cfg = { id: 's', shelf: { potion: { price: 10, stock: 3 } }, restock: { mode: 'interval', everyMs: 24 * H } };
  const s = createShop({ ...cfg, now: () => t, ...p });
  s.buy('potion', 2, { txId: 't1' });
  const saved = JSON.parse(JSON.stringify(s.toJSON()));
  const s2 = createShop({ ...cfg, now: () => t, ...p });
  assert.equal(s2.load(saved).ok, true);
  assert.equal(s2.stock('potion'), 1);
  assert.equal(s2.buy('potion', 2, { txId: 't1' }).duplicate, true);
  assert.equal(p.wallet.col(), 980);
  t += 24 * H;
  assert.equal(s2.stock('potion'), 3);
});

test('每日補貨依樓層給的日期切換', () => {
  const p = player(1000); let t = 0;
  const s = createShop({ id: 's', shelf: { bread: { price: 5, stock: 1 } }, now: () => t,
    restock: { mode: 'daily', dayOf: (ms) => String(Math.floor((ms + 4 * H) / (24 * H))) }, ...p });
  s.buy('bread');
  t = 19 * H; assert.equal(s.stock('bread'), 0);
  t = 20 * H; assert.equal(s.stock('bread'), 1);
});

test('無限供應、背包已滿、數量不合法', () => {
  const p = player(1000, {}, 2);
  const s = createShop({ id: 's', shelf: { water: { price: 1 } }, now: () => 0, ...p });
  assert.equal(s.stock('water'), Infinity);
  assert.equal(s.buy('water', 2).ok, true);
  assert.equal(s.buy('water').reason, 'bag_full');
  assert.equal(s.buy('water', 0).reason, 'bad_amount');
  assert.equal(s.buy('nothing').reason, 'not_sold');
});

test('#410 基準價 100，倍率 0.4 與 0.6 分別報 40 與 60；詢價不動背包', () => {
  const p = player(0, { ore: 1 });
  const basePrice = (id) => ({ ore: 100 })[id];
  const a = createShop({ id: 'a', sellRatio: 0.4, basePrice, now: () => 0, ...p });
  const b = createShop({ id: 'b', sellRatio: 0.6, basePrice, now: () => 0, ...p });
  assert.equal(a.quote('ore').sell, 40);
  assert.equal(b.quote('ore').sell, 60);
  assert.equal(p.inventory.count('ore'), 1);
  assert.equal(b.sell('ore').gain, 60);
  assert.equal(p.wallet.col(), 60);
});

test('#410 關鍵物品與無基準價拒收，取整規則可設定', () => {
  const p = player(0, { key: 1, junk: 1, gem: 1 });
  const s = createShop({ id: 's', basePrice: (id) => ({ key: 500, gem: 15 })[id], isKey: (id) => id === 'key',
    rounding: 'round', now: () => 0, ...p });
  assert.equal(s.sell('key').reason, 'key_item');
  assert.equal(s.quote('junk').sellReason, 'no_price');
  assert.equal(s.quote('gem').sell, 8);     // 15 × 0.5 = 7.5，四捨五入
  assert.equal(s.quote('gem').ratio, DEFAULT_SELL_RATIO);
});

test('每日收購上限，換週期重置', () => {
  const p = player(0, { ore: 5 }); let t = 0;
  const s = createShop({ id: 's', basePrice: () => 100, buyBackBudget: 120, restock: { mode: 'interval', everyMs: H },
    now: () => t, ...p });
  assert.equal(s.sell('ore', 2).ok, true);
  assert.equal(s.sell('ore').reason, 'budget_exhausted');
  t = H;
  assert.equal(s.sell('ore').ok, true);
});

test('讀檔版本或店名不符時拒絕並保留現狀', () => {
  const p = player(100);
  const s = createShop({ id: 's', shelf: { potion: { price: 10, stock: 2 } }, now: () => 0, ...p });
  s.buy('potion');
  assert.equal(s.load({ version: 99 }).reason, 'unknown_version');
  assert.equal(s.load({ ...s.toJSON(), shop: 'other' }).reason, 'wrong_shop');
  assert.equal(s.stock('potion'), 1);
});

test('審查1：扣物失敗不付款，狀態不變，同一 txId 可重試', () => {
  const p = player(0, { ore: 1 }); let fail = true;
  const remove = p.inventory.remove;
  p.inventory.remove = (id, n) => (fail ? false : remove(id, n));
  const s = createShop({ id: 's', basePrice: () => 30, buyBackBudget: 100, now: () => 0, ...p });
  const before = JSON.stringify(s.toJSON());
  const r = s.sell('ore', 1, { txId: 'r1' });
  assert.equal(r.ok, false); assert.equal(r.reason, 'remove_failed');
  assert.equal(p.wallet.col(), 0); assert.equal(p.bag.ore, 1);
  assert.equal(s.budgetLeft(), 100); assert.equal(JSON.stringify(s.toJSON()), before);
  fail = false;
  const again = s.sell('ore', 1, { txId: 'r1' });
  assert.equal(again.ok, true); assert.equal(again.duplicate, undefined);
  assert.equal(p.wallet.col(), 15); assert.equal(p.bag.ore, 0); assert.equal(s.budgetLeft(), 85);
});

test('審查2：persist 回傳 Promise 時拒絕並還原；回傳 false 也還原', () => {
  for (const [persist, reason] of [[async () => true, 'async_persist_unsupported'], [() => false, 'save_failed']]) {
    const p = player(100);
    const s = createShop({ id: 's', shelf: { potion: { price: 10, stock: 1 } }, now: () => 0, persist, ...p });
    const r = s.buy('potion', 1, { txId: 'a' });
    assert.equal(r.ok, false); assert.equal(r.reason, reason);
    assert.equal(p.wallet.col(), 100); assert.equal(p.bag.potion || 0, 0);
    assert.equal(s.stock('potion'), 1); assert.equal(s.toJSON().done.length, 0);
  }
});

test('審查3：負值、非有限、超出安全整數的價格一律拒絕且不改狀態', () => {
  const big = Number.MAX_SAFE_INTEGER;
  const p = player(100, { ore: 2, gem: 2, odd: 2 });
  const s = createShop({ id: 's', now: () => 0, ...p,
    shelf: { neg: { price: -5 }, nan: { price: NaN }, frac: { price: 1.5 }, huge: { price: big } },
    basePrice: (id) => ({ ore: -10, gem: Infinity, odd: big })[id] });
  for (const id of ['neg', 'nan', 'frac']) {
    assert.equal(s.quote(id).buyReason, 'bad_price');
    assert.deepEqual(s.buy(id), { ok: false, reason: 'bad_price', item: id });
  }
  assert.deepEqual(s.buy('huge', 2), { ok: false, reason: 'bad_price', item: 'huge' });   // 結算超出安全整數
  for (const id of ['ore', 'gem']) assert.equal(s.sell(id).reason, 'bad_price');
  const bad = createShop({ id: 'b', sellRatio: -1, basePrice: () => 10, now: () => 0, ...p });
  assert.equal(bad.sell('ore').reason, 'bad_price');
  assert.equal(p.wallet.col(), 100); assert.deepEqual(p.bag, { ore: 2, gem: 2, odd: 2 });
});

test('審查4：同店收購價高於售價預設拒收並回報物品；跨店價差保留；補貼需設上限', () => {
  const p = player(10);
  const cfg = { shelf: { fish: { price: 10 } }, basePrice: () => 30, now: () => 0, ...p };
  const s = createShop({ id: 's', ...cfg });
  assert.equal(s.buy('fish').ok, true);
  assert.deepEqual(s.sell('fish'), { ok: false, reason: 'buyback_above_price', item: 'fish' });
  const other = createShop({ id: 'o', basePrice: () => 30, now: () => 0, ...p });
  assert.equal(other.sell('fish').gain, 15);
  const sub = createShop({ id: 'sub', subsidy: { limit: 1 }, ...cfg });
  sub.buy('fish'); sub.buy('fish');
  assert.equal(sub.sell('fish').ok, true);
  assert.equal(sub.sell('fish').reason, 'subsidy_exhausted');
});

test('審查5：背包無 canAdd 且 add 回傳 false 時退款、庫存與存檔不變，騰出空間後同一 txId 只成交一次', () => {
  let c = 100; const bag = { junk: 1 }; let room = 0; let saves = 0;
  const p = {
    wallet: { col: () => c, add: (n) => { c += n; } },
    inventory: {
      count: (id) => bag[id] || 0,
      add: (id, n) => { if (n > room) return false; room -= n; bag[id] = (bag[id] || 0) + n; return true; },
      remove: (id, n) => { if ((bag[id] || 0) < n) return false; bag[id] -= n; return true; },
    },
  };
  const s = createShop({ id: 's', shelf: { potion: { price: 10, stock: 2 } }, now: () => 0,
    persist: () => { saves++; }, ...p });
  const before = JSON.stringify(s.toJSON());
  const r = s.buy('potion', 1, { txId: 'b1' });
  assert.equal(r.ok, false); assert.equal(r.reason, 'bag_full');
  assert.equal(c, 100); assert.deepEqual(bag, { junk: 1 });
  assert.equal(s.quote('potion').stock, 2); assert.equal(saves, 0);
  assert.equal(JSON.stringify(s.toJSON()), before);
  room = 1;
  const ok = s.buy('potion', 1, { txId: 'b1' });
  assert.equal(ok.ok, true); assert.equal(ok.duplicate, undefined);
  assert.equal(c, 90); assert.equal(bag.potion, 1); assert.equal(bag.junk, 1); assert.equal(s.quote('potion').stock, 1);
  room = 5;
  const again = s.buy('potion', 1, { txId: 'b1' });
  assert.equal(again.duplicate, true); assert.equal(c, 90); assert.equal(bag.potion, 1); assert.equal(saves, 1);
});

test('interval 補貨的 everyMs 必須為正數', () => {
  const p = player();
  for (const everyMs of [0, -1, NaN, Infinity, undefined])
    assert.throws(() => createShop({ id: 's', restock: { mode: 'interval', everyMs }, now: () => 0, ...p }), /everyMs/);
  assert.doesNotThrow(() => createShop({ id: 's', restock: { mode: 'interval', everyMs: H }, now: () => 0, ...p }));
});

test('forward：時鐘往回調不補貨也不還收購額度，再往前過一天才補；預設維持每次換日都補', () => {
  const DAY = 24 * H, bags = [{ mode: 'daily' }, { mode: 'interval', everyMs: DAY }];
  for (const restock of bags) for (const forward of [true, undefined]) {
    const p = player(100, { herb: 9 }); let t = 10 * DAY;
    const s = createShop({ id: 's', shelf: { potion: { price: 1, stock: 3 } }, restock: { ...restock, forward }, basePrice: () => 10, buyBackBudget: 20, now: () => t, ...p });
    s.buy('potion'); s.sell('herb');
    t = 9 * DAY;   // 間隔編號 9 < 10，不能當文字比較
    assert.deepEqual([s.stock('potion'), s.budgetLeft()], forward ? [2, 15] : [3, 20]);
    t = 10 * DAY;
    if (forward) assert.equal(s.stock('potion'), 2, '回到原本那天也不補');
    t = 11 * DAY;
    assert.deepEqual([s.stock('potion'), s.budgetLeft()], [3, 20]);
  }
});
