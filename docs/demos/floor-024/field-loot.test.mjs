import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryAdapter, openSave } from '../../shared/aincrad-save/save.js';
import { openSave as openFloorStore } from './save-adapter.js';
import { keys } from './store.js';
import { createGrowth } from './growth.js';
import { createLocalBag } from './bag.js';
import { expToNext } from './growth-data.js';
import { connectFieldLoot } from './field-loot.js';

test('the floor saves and reopens localStorage records when IndexedDB is blocked', async () => {
  const records = new Map();
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, String(value)),
  };
  const indexedDB = { open() { throw new DOMException('IndexedDB is blocked', 'SecurityError'); } };
  const shared = opts => openSave({ ...opts, indexedDB });
  const open = () => openFloorStore({ on: true, shared, storage });

  const store = await open();
  try {
    assert.equal(store.info().backend, 'local');
    store.setItem(keys.hero, 'asuna');
    assert.equal(JSON.parse(records.get('floor-024:save')).data[keys.hero], 'asuna');
  } finally { store.close(); }

  const reopened = await open();
  try {
    assert.equal(reopened.info().backend, 'local');
    assert.equal(reopened.getItem(keys.hero), 'asuna');
  } finally { reopened.close(); }
});

test('the floor carries an old growth save forward and restores pending pickups, with only one successful collection', async () => {
  const adapter = { ...memoryAdapter(), durable: true };
  const shared = opts => openSave({ ...opts, adapter });
  const open = () => openFloorStore({ on: true, shared });
  let at = 1000;
  const store = await open();
  store.setItem(keys.growth, JSON.stringify({ version: 1, level: 38, exp: expToNext(38) - 1, str: 0, agi: 0 }));
  await store.flush();
  const a = {
    growth: createGrowth(store),
    bag: createLocalBag({ store }),
    vitals: { grow(value) { this.max = value; } },
  };
  const initialPlayer = store.readShared().player;
  const field = connectFieldLoot(store, a.growth, a.vitals, a.bag, { now: () => at, random: () => 0 });
  const ticket = field.life('reed.crab.10.15', 'crab');
  const first = await field.settle(ticket, [10, 0, 15]);
  assert.equal(first.status, 'paid');
  assert.equal(a.growth.level, 39);
  assert.ok(a.vitals.max > 0);
  assert.equal(a.bag.count('saw'), 0);
  assert.equal(store.readShared().player.level, initialPlayer.level);
  assert.equal(store.readShared().player.exp, initialPlayer.exp);
  assert.deepEqual(store.readShared().inventory.items, []);
  store.close();

  const reloaded = await open();
  const b = createLocalBag({ store: reloaded });
  const resumed = connectFieldLoot(reloaded, createGrowth(reloaded), { grow() {} }, b,
    { now: () => at, random: () => 0 });
  assert.equal((await resumed.settle(ticket, [10, 0, 15])).status, 'duplicate');
  assert.equal(resumed.life(ticket.spawnId, 'crab').wait, 60_000);
  const found = resumed.ground().find(drop => drop.item.localId === 'saw');
  assert.equal((await resumed.collect(found.key)).status, 'collected');
  assert.equal((await resumed.collect(found.key)).status, 'missing');
  assert.equal(b.count('saw'), 1);
  assert.deepEqual(reloaded.readShared().inventory.items, []);
  assert.equal(b.remove('saw'), true);
  assert.equal(await reloaded.flush(), true);
  assert.equal(b.count('saw'), 0);
  const shell = resumed.ground().find(drop => drop.item.localId === 'shell');
  assert.equal((await resumed.collect(shell.key)).status, 'collected');
  assert.equal(b.count('shell'), 1);
  at += 60_000;
  const next = resumed.life(ticket.spawnId, 'crab');
  assert.equal((await resumed.settle(next, [10, 0, 15])).status, 'paid');
  assert.equal(resumed.ground().filter(drop => drop.item.localId === 'saw').length, 1);
  reloaded.close();

  // Other floors' shared level and inventory changes must not affect Floor 24's local growth or bag.
  const otherFloor = shared({ floor: 15, legacy: null, channel: null });
  assert.equal((await otherFloor.patch(w => {
    w.addItem('item-f024-shell', 1, { category: 'material', name_zh: 'shell' });
    w.removeItem('item-f024-shell');
    w.raiseLevel(40);
  })).ok, true);
  otherFloor.close();
  const returned = await open();
  assert.equal(createLocalBag({ store: returned }).count('shell'), 1);
  assert.equal(createGrowth(returned).level, 39);
  returned.close();
});

// 每次讀寫都要等一下的存檔，用來重現「獎勵還在寫、玩家又做了別的事」。
const slowAdapter = (wait = 8) => {
  const memory = memoryAdapter(), slow = { ...memory, durable: true };
  for (const [name, run] of Object.entries(memory)) if (typeof run === 'function')
    slow[name] = async (...args) => { await new Promise(done => setTimeout(done, wait)); return run(...args); };
  return slow;
};
const play = async (adapter, options) => {
  const store = await openFloorStore({ on: true, shared: opts => openSave({ ...opts, adapter }) });
  const growth = createGrowth(store), bag = createLocalBag({ store }), vitals = { grow(value) { this.max = value; } };
  return { store, growth, bag, vitals, field: connectFieldLoot(store, growth, vitals, bag, { random: () => 0, ...options }) };
};
const saved = (store, key) => JSON.parse(store.readShared().floor024_world.kv[key]);
const pieces = (items, id) => items.find(row => row.id === id)?.count ?? 0;
const pause = ms => new Promise(done => setTimeout(done, ms));
// 讓另一筆變動落在寫入過程的不同時刻。
const moments = [0, 4, 9, 14, 20, 28, 40];

test('experience gained while a kill is being written is added to the reward, whenever it lands', async () => {
  for (const late of moments) {
    const adapter = slowAdapter(), a = await play(adapter);
    a.growth.add(5);
    await a.store.flush();
    const kill = a.field.settle(a.field.life('reed.crab.10.15', 'crab'), [10, 0, 15]);
    if (late) await pause(late);
    a.growth.add(10);
    a.growth.add(3);
    const receipt = await kill;
    assert.equal(receipt.status, 'paid');
    const expected = 5 + receipt.growth.earned + 13;
    assert.equal(await a.store.flush(), true);
    assert.equal(a.growth.exp, expected, `on screen, ${late} ms`);
    assert.equal(saved(a.store, keys.growth).exp, expected, `saved, ${late} ms`);
    a.store.close();
    const b = await play(adapter);
    assert.equal(b.growth.exp, expected, `after reopening, ${late} ms`);
    b.store.close();
  }
});

test('pieces used or found while a pickup is being written keep the pickup, whenever they land', async () => {
  for (const late of moments) {
    const adapter = slowAdapter(), a = await play(adapter);
    a.bag.add('shell', 3);
    a.bag.add('saw', 2);
    await a.store.flush();
    await a.field.settle(a.field.life('reed.crab.10.15', 'crab'), [10, 0, 15]);
    const drop = a.field.ground().find(row => row.item.localId === 'saw');
    const pickup = a.field.collect(drop.key);
    if (late) await pause(late);
    assert.equal(a.bag.remove('shell', 3), true);
    assert.equal(a.bag.remove('saw', 1), true);
    assert.equal((await pickup).status, 'collected');
    assert.equal(await a.store.flush(), true);
    for (const items of [a.bag.items(), saved(a.store, keys.bag).items]) {
      assert.equal(pieces(items, 'saw'), 2, `${late} ms`);
      assert.equal(pieces(items, 'shell'), 0, `${late} ms`);
    }
    a.store.close();
    const b = await play(adapter);
    assert.equal(b.bag.count('saw'), 2);
    assert.equal(b.bag.count('shell'), 0);
    b.store.close();
  }
});

test('the first record and a level passed on the way are counted once', async () => {
  const a = await play(slowAdapter());
  const kill = a.field.settle(a.field.life('reed.crab.10.15', 'crab'), [10, 0, 15]);
  a.growth.add(expToNext(38) - 1);
  const { growth: { earned } } = await kill;
  await a.store.flush();
  const now = saved(a.store, keys.growth);
  assert.deepEqual([a.growth.level, a.growth.exp], [39, earned - 1]);
  assert.deepEqual([now.level, now.exp, now.str, now.agi], [39, earned - 1, 1, 1]);
  assert.equal(a.vitals.max, a.growth.hp);
  a.store.close();
});

test('several kills and changes in one go all stay', async () => {
  const a = await play(slowAdapter(3));
  a.bag.add('shell', 1);
  const kills = ['a', 'b', 'c'].map((spot, i) => {
    const kill = a.field.settle(a.field.life('reed.crab.' + spot, 'crab'), [i, 0, 0]);
    a.growth.add(7);
    return kill;
  });
  const earned = (await Promise.all(kills)).reduce((sum, receipt) => sum + receipt.growth.earned, 0);
  const found = a.field.ground().filter(row => row.item.localId === 'shell');
  const picked = found.map(row => a.field.collect(row.key));
  a.bag.remove('shell', 1);
  assert.ok((await Promise.all(picked)).every(receipt => receipt.status === 'collected'));
  await a.store.flush();
  assert.equal(found.length, 3);
  assert.equal(saved(a.store, keys.growth).exp, earned + 21);
  assert.equal(pieces(saved(a.store, keys.bag).items, 'shell'), 3);
  a.store.close();
});

test('a reset or an import made while a kill is being written wins as a whole', async () => {
  const a = await play(slowAdapter());
  a.growth.add(50);
  await a.store.flush();
  const kill = a.field.settle(a.field.life('reed.crab.10.15', 'crab'), [10, 0, 15]);
  a.store.reset();
  await kill;
  await a.store.flush();
  assert.equal(a.store.getItem(keys.growth), null);
  assert.equal(a.store.readShared().floor024_world.kv[keys.growth], undefined);
  a.store.close();
});
