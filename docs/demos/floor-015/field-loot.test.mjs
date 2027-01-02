import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryAdapter } from '../../shared/aincrad-save/save.js';
import { openProgress, readProgress } from './progress.js';
import { fieldRewards, loadPersistedState, persistState, settleWorldField, worldExpNeed } from './world-data.js';

test('the floor keeps rewards and the next EXP gate when its normal autosave follows a kill', async () => {
  await openProgress({ adapter: { ...memoryAdapter(), durable: true }, legacy: null, channel: null });
  const player = loadPersistedState();
  const kind = 'brine_hermit';
  player.exp = player.expNext - 1;
  const ticket = fieldRewards.life('salt.crab.1', kind);
  assert.ok(ticket);
  const before = { col: player.col, lv: player.lv };
  const [result, autosave] = await Promise.all([settleWorldField(player, ticket), persistState(player)]);
  assert.equal(result.status, 'paid');
  assert.equal(autosave.ok, true);
  assert.equal(player.lv, before.lv + 1);
  assert.equal(player.col, before.col + 135);
  assert.equal(readProgress().player.col, player.col);
  assert.equal(readProgress().player.exp, player.exp);
  assert.equal(readProgress().inventory.items.find(item => item.item_id === 'item-f015-salt-shell-shard').qty, 1);
  assert.equal(loadPersistedState().expNext, worldExpNeed(before.lv + 1));
  assert.equal((await fieldRewards.settle(ticket)).status, 'duplicate');
  assert.ok(fieldRewards.life(ticket.spawnId, kind).wait > 0);
});
