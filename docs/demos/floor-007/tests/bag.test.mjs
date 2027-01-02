import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerBag, migrateBagData, BAG_KEY } from '../bag.js';

const NAMES = { iron: '鐵料', pass: '通行證' };
const mem = (init) => {
  const m = new Map(init ? [[BAG_KEY, init]] : []);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), dump: () => m.get(BAG_KEY) };
};

test('舊陣列遷移：四道具不遺失、重複 ID 疊加、寫回新格式', () => {
  const s = mem(JSON.stringify(['pass', 'iron', 'iron', 'unknown_id']));
  const bag = createPlayerBag({ storage: s, itemNames: NAMES });
  assert.equal(bag.count('pass'), 1);
  assert.equal(bag.count('iron'), 2);
  assert.equal(bag.count('unknown_id'), 1);
  assert.deepEqual(JSON.parse(s.dump()), { pass: 1, iron: 2, unknown_id: 1 });
});

test('新格式載入、grant 疊加顯示數量、存讀一致', () => {
  const s = mem(JSON.stringify({ iron: 3 }));
  const seen = [];
  const bag = createPlayerBag({ storage: s, itemNames: NAMES, onStatus: (t) => seen.push(t) });
  assert.equal(bag.grant('iron'), 4);
  assert.match(seen[0], /×4/);
  const again = createPlayerBag({ storage: s, itemNames: NAMES });
  assert.equal(again.count('iron'), 4);
});

test('consume 扣減、不足拒絕、未知道具拒絕、壞資料不丟例外', () => {
  const s = mem('not-json');
  const bag = createPlayerBag({ storage: s, itemNames: NAMES });
  assert.equal(bag.grant('nope'), 0);
  bag.grant('iron', 2);
  assert.equal(bag.consume('iron', 3), false);
  assert.equal(bag.count('iron'), 2);
  assert.equal(bag.consume('iron', 2), true);
  assert.equal(bag.has('iron'), false);
  assert.deepEqual(migrateBagData('{"iron":-1,"pass":1.5}'), {});
});

test('唯一道具重複 grant 唔疊加，素材照疊', () => {
  const bag = createPlayerBag({ storage: mem(), itemNames: NAMES, uniqueIds: ['pass'] });
  assert.equal(bag.grant('pass'), 1);
  assert.equal(bag.grant('pass'), 0);
  assert.equal(bag.count('pass'), 1);
  bag.grant('iron'); bag.grant('iron');
  assert.equal(bag.count('iron'), 2);
});

test('繼承屬性／危險 ID 拒絕，唯一道具遷移上限 1，壞資料不覆寫', () => {
  const bag = createPlayerBag({ storage: mem(), itemNames: NAMES, uniqueIds: ['pass'] });
  assert.equal(bag.grant('toString'), 0);
  assert.equal(bag.grant('pass', 3), 0);
  assert.deepEqual(migrateBagData('["__proto__","iron"]'), { iron: 1 });
  const s = mem(JSON.stringify(['pass', 'pass']));
  assert.equal(createPlayerBag({ storage: s, itemNames: NAMES, uniqueIds: ['pass'] }).count('pass'), 1);
  const bad = mem('not-json');
  createPlayerBag({ storage: bad, itemNames: NAMES });
  assert.equal(bad.dump(), 'not-json');
});
