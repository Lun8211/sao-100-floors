import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryAdapter, openSave } from '../../aincrad-save/save.js';
import { createFieldRewards } from '../rewards.mjs';

const shell = { itemId: 'mat-test-shell', category: 'material', name: 'Shell', chance: 1, min: 2, max: 2 };
const weapon = { itemId: 'item-test-blade', category: 'equipment', name: 'Blade', chance: 1, min: 1, max: 1, durability: 100 };
const tables = { crab: { exp: 40, col: 7, respawnMs: 1000, drops: [shell, weapon] } };

const harness = async (adapter, clock, options) => {
  const session = openSave({ floor: 15, adapter, legacy: null, channel: null });
  let { doc } = await session.load();
  const patch = async fn => {
    const r = await session.patch(fn);
    if (r.ok) doc = r.doc;
    return r;
  };
  const rewards = createFieldRewards({ floor: 15, tables, patch, read: () => doc,
    need: () => 100, now: () => clock.at, random: () => .2, ...options });
  return { rewards, patch, doc: () => doc, close: session.close };
};
const newAdapter = () => ({ ...memoryAdapter(), durable: true });

test('one spawn pays once across concurrent callers and reload; the next life pays again', async () => {
  const adapter = newAdapter(), clock = { at: 100 };
  const a = await harness(adapter, clock);
  await a.patch(w => { w.raiseLevel(10); w.addExp(90); });
  const b = await harness(adapter, clock);
  const ticket = a.rewards.life('river.crab.1', 'crab');
  const both = await Promise.all([a.rewards.settle(ticket), b.rewards.settle(ticket)]);
  assert.deepEqual(both.map(result => result.status).sort(), ['duplicate', 'paid']);
  const fresh = await harness(adapter, clock);
  assert.equal(fresh.doc().player.level, 11);
  assert.equal(fresh.doc().player.exp, 30);
  assert.equal(fresh.doc().player.col, 7);
  assert.equal(fresh.rewards.life(ticket.spawnId, 'crab').wait, 1000);
  assert.equal((await fresh.rewards.settle(ticket)).status, 'duplicate');
  const next = fresh.rewards.life(ticket.spawnId, 'crab');
  assert.equal((await fresh.rewards.settle(next)).status, 'cooldown');
  clock.at = 1100;
  assert.equal((await fresh.rewards.settle(next)).status, 'paid');
  assert.equal((await fresh.rewards.settle(ticket)).status, 'duplicate');
  assert.equal(fresh.doc().player.col, 14);
  assert.equal(fresh.doc().inventory.items.find(item => item.item_id === shell.itemId).qty, 4);
  const blades = fresh.doc().inventory.items.filter(item => item.item_id === weapon.itemId);
  assert.equal(blades.length, 2);
  assert.equal(new Set(blades.map(item => item.uid)).size, 2);
});

test('pickup survives reload, a full bag leaves the drop in place and two tabs cannot both collect it', async () => {
  const adapter = newAdapter(), clock = { at: 500 };
  const first = await harness(adapter, clock, { pickup: true });
  const receipt = await first.rewards.settle(first.rewards.life('river.crab.1', 'crab'), [-5, 0, 6]);
  assert.equal(receipt.status, 'paid');
  assert.deepEqual(first.doc().inventory.items, []);
  assert.notDeepEqual(receipt.ground[0].position, receipt.ground[1].position);
  const fresh = await harness(adapter, clock, { pickup: true });
  assert.deepEqual(fresh.rewards.ground(), receipt.ground);
  const [drop] = fresh.rewards.ground();
  assert.equal((await fresh.rewards.collect(drop.key, () => false)).status, 'full');
  assert.equal(fresh.rewards.ground().length, 2);
  const tries = await Promise.all([first.rewards.collect(drop.key), fresh.rewards.collect(drop.key)]);
  assert.deepEqual(tries.map(result => result.status).sort(), ['collected', 'missing']);
  assert.equal(fresh.doc().inventory.items[0].qty, 2);
});

test('a failed projection rolls back the growth, money, items and spawn marker', async () => {
  let broken = true;
  const a = await harness(newAdapter(), { at: 200 }, { project() { if (broken) throw new Error('projection'); } });
  await a.patch(w => { w.raiseLevel(10); w.addExp(90); });
  const ticket = a.rewards.life('river.crab.1', 'crab');
  assert.equal((await a.rewards.settle(ticket)).ok, false);
  assert.equal(a.doc().player.exp, 90);
  assert.equal(a.doc().player.col, 0);
  assert.deepEqual(a.doc().inventory.items, []);
  assert.equal(a.rewards.life(ticket.spawnId, 'crab').number, 1);
  broken = false;
  assert.equal((await a.rewards.settle(ticket)).status, 'paid');
});

test('local-only growth and item options keep level, exp and loot out of shared player inventory', async () => {
  const adapter = newAdapter(), clock = { at: 300 };
  const local = { level: 38, exp: 90, items: [] };
  const a = await harness(adapter, clock, {
    shareGrowth: false,
    shareItems: false,
    pickup: true,
    readGrowth: w => w.world()?.localGrowth ?? { level: local.level, exp: local.exp },
    project(w, receipt) {
      const world = w.world() ?? {};
      const next = { ...world };
      if (receipt.growth) next.localGrowth = { level: receipt.growth.level, exp: receipt.growth.exp };
      if (receipt.status === 'collected') next.localBag = [...(world.localBag ?? []), ...receipt.items];
      w.setWorld(next);
    },
  });
  await a.patch(w => { w.raiseLevel(10); w.addExp(12); });
  const baseLevel = a.doc().player.level;
  const ticket = a.rewards.life('reed.crab.1', 'crab');
  const paid = await a.rewards.settle(ticket, [1, 0, 2]);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.growth.level, 39);
  assert.equal(paid.growth.exp, 30);
  assert.equal(a.doc().player.level, baseLevel);
  assert.equal(a.doc().player.exp, 12);
  assert.equal(a.doc().player.col, 7);
  const drop = a.rewards.ground()[0];
  assert.equal((await a.rewards.collect(drop.key)).status, 'collected');
  assert.deepEqual(a.doc().inventory.items, []);
  assert.equal(a.doc().floor015_world.localBag.length, 1);
});
