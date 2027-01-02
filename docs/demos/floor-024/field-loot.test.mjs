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
