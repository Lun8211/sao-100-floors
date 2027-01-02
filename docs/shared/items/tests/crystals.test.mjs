import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryAdapter, openSave } from '../../aincrad-save/save.js';
import { deriveStats } from '../../stats/stats-core.js';
import { createCrystalEngine, newCrystalOperation } from '../crystals.mjs';
import { resolveFloorItem } from '../catalog.mjs';

const rules = JSON.parse(readFileSync(new URL('../../stats/stats-rules.json', import.meta.url), 'utf8'));
const source = JSON.parse(readFileSync(new URL('../../../../systems/items/crystals/catalog.json', import.meta.url), 'utf8'));
const catalog = { items: Object.fromEntries(source.items.map(item => [item.item_id, item])), aliases: {}, floor_game_ids: {} };
const teleport = 'item-crystal-teleport';
const heal = 'item-crystal-healing';
const gate = { floor: 2, scene: 'town', safePoint: 'gate', town: true, visited: true, unlocked: true };
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { resolve, promise }; };

async function fixture({ quantity = 2, statuses = [], zoneTags = ['field'], timeoutMs = 1000, durable = false } = {}) {
  const adapter = durable ? { ...memoryAdapter(), durable: true } : memoryAdapter();
  const makeSave = floor => openSave({ floor, adapter, legacy: null, channel: null, mirror: false, storage: null, dev: false });
  const origin = makeSave(1);
  const destination = makeSave(2);
  assert.equal((await origin.patch(w => {
    w.addCrystals('teleport', quantity);
    w.addCrystals('healing', 2);
    w.addCrystals('antidote', 2);
    w.setPlayer({ hp: 55 });
    w.enterFloor({ scene: 'town', safePoint: 'start' });
    w.clearBoss();
  })).ok, true);
  const scene = { floor: 1, scene: 'town', zoneTags, stats: {
    state: { sp: 20, exhausted: false }, derived: deriveStats({ level: 1, statuses }, rules), rules,
  } };
  const calls = { arrived: 0, discarded: 0 };
  const stage = () => ({
    ready: true, save: destination,
    arrive() { calls.arrived++; },
    discard() { calls.discarded++; },
  });
  const engine = (prepareTravel = async () => stage(), extra = {}) => createCrystalEngine({
    save: origin, catalog, getContext: () => scene, findDestination: id => id === 'gate' ? gate : null,
    healAmount: () => 100, prepareTravel, cooldownMs: 0, timeoutMs, ...extra,
  });
  const snapshot = async () => (await origin.load()).doc;
  return { adapter, makeSave, origin, destination, scene, calls, stage, engine, snapshot };
}

test('unreachable destination preserves inventory, save revision and resume point', async () => {
  const f = await fixture();
  const before = await f.snapshot();
  const result = await f.engine(async () => { throw new Error('load failed'); }).use(teleport, { destinationId: 'gate' });
  assert.equal(result.reason, 'travel-load-failed');
  assert.deepEqual(await f.snapshot(), before);
  assert.equal(f.adapter.map.has('op_dedup'), false);
});

test('burst requests spend exactly one crystal and commit destination in the same save', async () => {
  const f = await fixture();
  const before = await f.snapshot();
  const hold = deferred();
  const e = f.engine(async () => { await hold.promise; return f.stage(); });
  const operation = newCrystalOperation();
  const first = e.use(teleport, { destinationId: 'gate', operation });
  const burst = await Promise.all(Array.from({ length: 10 }, () => e.use(teleport, { destinationId: 'gate' })));
  assert.ok(burst.every(result => result.reason === 'busy'));
  assert.deepEqual(await f.snapshot(), before);
  hold.resolve();
  assert.equal((await first).remaining, 1);
  const repeated = await e.use(teleport, { destinationId: 'gate', operation });
  assert.equal(repeated.duplicate, true);
  assert.equal(f.calls.arrived, 1);
  const doc = await f.snapshot();
  assert.equal(doc.inventory.crystals.teleport, 1);
  assert.equal(doc.save_meta.rev, before.save_meta.rev + 1);
  assert.deepEqual(doc.progression.resume, { floor: 2, scene: 'town', safe_point: 'gate' });
  assert.doesNotMatch(await f.origin.exportJSON(), /op_dedup|n03:/);
});

test('an identical operation across two independent save sessions settles once', async () => {
  const f = await fixture({ quantity: 1 });
  const other = f.makeSave(1);
  const operation = newCrystalOperation();
  const values = await Promise.all([
    f.engine().use(teleport, { destinationId: 'gate', operation }),
    f.engine(undefined, { save: other }).use(teleport, { destinationId: 'gate', operation }),
  ]);
  assert.ok(values.every(result => result.ok));
  assert.equal(values.filter(result => result.duplicate).length, 1);
  assert.equal((await f.snapshot()).inventory.crystals.teleport, 0);
  assert.equal(f.calls.arrived, 1);
  const conflict = await f.engine().use(heal, { operation });
  assert.equal(conflict.reason, 'operation-conflict');
});

test('two different operations from separate sessions cannot both spend the last crystal', async () => {
  const f = await fixture({ quantity: 1 });
  const other = f.makeSave(1);
  const pair = [f.engine(), f.engine(undefined, { save: other })];
  const results = await Promise.all(pair.map(e => e.use(teleport, { destinationId: 'gate' })));
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal(results.filter(result => result.reason === 'empty').length, 1);
  assert.equal(f.calls.arrived, 1);
  assert.equal((await f.snapshot()).inventory.crystals.teleport, 0);
});

test('late load after timeout or cancellation is discarded and never charges', async () => {
  for (const reason of ['travel-timeout', 'cancelled']) {
    const f = await fixture({ timeoutMs: 20 });
    const before = await f.snapshot();
    const start = deferred(), late = deferred();
    const e = f.engine(() => { start.resolve(); return late.promise; });
    const promise = e.use(teleport, { destinationId: 'gate' });
    await start.promise;
    if (reason === 'cancelled') assert.equal(e.cancel(), true);
    assert.equal((await promise).reason, reason);
    late.resolve(f.stage());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.calls.discarded, 1);
    assert.equal(f.calls.arrived, 0);
    assert.deepEqual(await f.snapshot(), before);
  }
});

test('compound forbidden zones, immobilized state, and zero stock all fail without writes', async () => {
  for (const [options, reason] of [
    [{ zoneTags: ['field', 'anti_crystal_zone'] }, 'zone-blocked'],
    [{ statuses: ['paralysis'] }, 'action-locked'],
    [{ statuses: ['guard_break'] }, 'action-locked'],
    [{ quantity: 0 }, 'empty'],
  ]) {
    const f = await fixture(options);
    const before = await f.snapshot();
    assert.equal((await f.engine().use(teleport, { destinationId: 'gate' })).reason, reason);
    assert.deepEqual(await f.snapshot(), before);
  }
});

test('a zone change or replaced save during loading cannot spend an item', async () => {
  for (const cause of ['zone-blocked', 'save-changed']) {
    const f = await fixture();
    const e = f.engine(async () => {
      if (cause === 'zone-blocked') f.scene.zoneTags.push('anti_crystal_zone');
      else await f.destination.replace(await f.origin.exportJSON(), { confirmed: true });
      return f.stage();
    });
    assert.equal((await e.use(teleport, { destinationId: 'gate' })).reason, cause);
    assert.equal(f.calls.arrived, 0);
    assert.equal(f.calls.discarded, 1);
    const observer = f.makeSave(1);
    assert.equal((await observer.load()).doc.inventory.crystals.teleport, 2);
  }
});

test('a replaced durable save keeping save_id still rejects the pending crystal transfer', async () => {
  const f = await fixture({ durable: true });
  const before = await f.snapshot();
  const savedJson = await f.origin.exportJSON();
  const e = f.engine(async () => {
    const replaced = await f.destination.replace(savedJson, { confirmed: true });
    assert.equal(replaced.ok, true);
    return f.stage();
  });
  const result = await e.use(teleport, { destinationId: 'gate' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'save-changed');
  assert.equal(f.calls.arrived, 0);
  assert.equal(f.calls.discarded, 1);
  const after = (await f.makeSave(1).load()).doc;
  assert.equal(after.save_meta.save_id, before.save_meta.save_id);
  assert.equal(after.inventory.crystals.teleport, 2);
  assert.deepEqual(after.progression.resume, before.progression.resume);
  assert.equal(after.save_meta.rev, before.save_meta.rev);
});

test('healing and antidote update gameplay data atomically without consuming on no effect', async () => {
  const f = await fixture();
  const e = f.engine(undefined, {
    applyAntidote(w) {
      const world = w.get().floor001_world;
      if (!world?.poison) return false;
      w.setWorld({ ...world, poison: false });
      return true;
    },
  });
  assert.equal((await e.use(heal)).ok, true);
  assert.equal((await f.snapshot()).player.hp, 155);
  await f.origin.patch(w => w.setWorld({ poison: true }));
  assert.equal((await e.use('item-crystal-antidote')).remaining, 1);
  assert.equal((await f.snapshot()).floor001_world.poison, false);
  const before = await f.snapshot();
  assert.equal((await e.use('item-crystal-antidote')).reason, 'no-effect');
  assert.deepEqual(await f.snapshot(), before);
});

test('a quest-protected ID cannot be consumed even if inventory separately has a crystal count', async () => {
  const f = await fixture();
  assert.equal((await f.origin.patch(w => w.addKeyItem({ item_id: teleport, name_zh: '劇情結晶' }))).ok, true);
  const before = await f.snapshot();
  assert.equal((await f.engine().use(teleport, { destinationId: 'gate' })).reason, 'key-item');
  assert.deepEqual(await f.snapshot(), before);
});

test('floor aliases resolve in their own scope and never identify an item across floors', () => {
  const withLocal = { ...catalog, floor_game_ids: { '024': { heal } } };
  assert.equal(resolveFloorItem(withLocal, 24, 'heal').item_id, heal);
  assert.equal(resolveFloorItem(withLocal, 25, 'heal'), null);
});

test('a floor-specific active grade uses its item stack and a draft grade stays unusable', async () => {
  const f = await fixture();
  const active = 'item-f001-heal-test-grade';
  const draft = 'item-f001-draft-crystal';
  const basic = catalog.items[heal];
  const custom = { ...catalog, items: {
    ...catalog.items,
    [active]: { ...basic, legacy_crystal_slot: false },
    [draft]: { ...basic, legacy_crystal_slot: false, status: 'draft' },
  } };
  await f.origin.patch(w => {
    w.addItem(active, 1, { category: 'consumable' });
    w.addItem(draft, 1, { category: 'consumable' });
  });
  const e = f.engine(undefined, { catalog: custom });
  assert.equal((await e.use(draft)).reason, 'inactive-crystal');
  assert.equal((await e.use(active)).remaining, 0);
  const doc = await f.snapshot();
  assert.equal(doc.inventory.crystals.healing, 2);
  assert.equal(doc.inventory.items.find(row => row.item_id === draft).qty, 1);
  assert.ok(!doc.inventory.items.some(row => row.item_id === active));
});

test('an issued alias consumes the exact old stack while preserving other legacy rows', async () => {
  const f = await fixture();
  const issued = { ...catalog.items[heal], item_id: 'current-grade', legacy_crystal_slot: false };
  const aliased = {
    ...catalog,
    aliases: { 'previous-grade': issued.item_id },
    items: { ...catalog.items, [issued.item_id]: issued },
  };
  const seeded = await f.origin.patch(w => {
    w.addItem('previous-grade', 2, { category: 'consumable', name_zh: '原物品名' });
    w.addItem('old-armor', 1, { category: 'equipment', durability: 7, durability_max: 9 });
    w.equip('coat_armor', 'old-armor');
    w.addKeyItem({ item_id: 'old-quest-key' });
  });
  assert.equal(seeded.ok, true, seeded.reason);
  const before = await f.snapshot();
  const result = await f.engine(undefined, { catalog: aliased }).use(issued.item_id);
  assert.equal(result.ok, true, result.reason);
  const after = await f.snapshot();
  assert.deepEqual(after.inventory.items, before.inventory.items.map(row =>
    row.item_id === 'previous-grade' ? { ...row, qty: 1 } : row));
  assert.deepEqual(after.inventory.equipped, before.inventory.equipped);
  assert.deepEqual(after.key_items, before.key_items);
  assert.deepEqual(after.inventory.crystals, before.inventory.crystals);
});

test('a rejected commit or an unconfirmed write does not publish a prepared scene', async () => {
  const f = await fixture();
  const readonly = openSave({ floor: 2, adapter: f.adapter, legacy: null, channel: null, readOnly: true });
  const before = await f.snapshot();
  const blocked = f.engine(async () => ({ ...f.stage(), save: readonly }));
  assert.equal((await blocked.use(teleport, { destinationId: 'gate' })).reason, 'session');
  const brokenAdapter = { ...f.adapter, async update() { throw new Error('write blocked'); } };
  const broken = openSave({ floor: 2, adapter: brokenAdapter, channel: null, legacy: null });
  const failed = f.engine(async () => ({ ...f.stage(), save: broken }));
  assert.equal((await failed.use(teleport, { destinationId: 'gate' })).reason, 'operation-unconfirmed');
  assert.equal(f.calls.arrived, 0);
  assert.equal(f.calls.discarded, 2);
  assert.deepEqual(await f.snapshot(), before);
});
