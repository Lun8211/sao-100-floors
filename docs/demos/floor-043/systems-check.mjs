// 共用系統接線的檢查。無需瀏覽器，存檔用記憶體。
import assert from 'node:assert/strict';
import { openSave, memoryAdapter } from '../../shared/aincrad-save/save.js';
import { defaults } from '../../shared/desktop-input/bindings.mjs';
import { FLOOR, PREFS, actionAdapter, entryOf, grades, needsLogin, readPrefs, record, visited, writePrefs } from './passage.js';

// 只有首頁網址會登入並寫存檔，其他網址維持直達。
for (const [search, hash, formal, login] of [
  ['', '', true, true],
  ['', '#', true, true],
  ['?lang=en&quality=eco', '', true, true],
  ['?linkstart=0', '', true, false],
  ['?dev=1', '', false, false],
  ['', '#C01', false, false],
  ['?shop=14', '', false, false],
  ['?lot=T1R02-02&view=back', '', false, false],
  ['?phase=4', '#T02', false, false],
]) {
  const entry = entryOf({ search, hash });
  assert.equal(entry.formal, formal, search + hash);
  assert.equal(needsLogin(entry, { skip: false }, ''), login, search + hash);
}
const front = entryOf({});
assert(needsLogin(front, { skip: true }, ''), '沒有名稱時仍要登入');
assert(!needsLogin(front, { skip: true }, 'ASUNA'));

// 偏好：壞資料用預設值，封鎖儲存時不丟例外。
const box = new Map(),
  store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
assert.deepEqual(readPrefs(store, true), { quality: 'auto', quiet: true, skip: false, desk: false, muted: false, radar: true, effects: 70, music: 45 });
assert(writePrefs(store, { quality: 'smooth', quiet: false, skip: true, desk: true, muted: true, radar: false, effects: 35, music: 20, extra: 1 }));
assert.deepEqual(readPrefs(store, true), { quality: 'smooth', quiet: false, skip: true, desk: true, muted: true, radar: false, effects: 35, music: 20 });
for (const bad of ['{', 'null', '7', '{"quality":"max","quiet":"yes"}']) {
  box.set(PREFS, bad);
  assert.deepEqual(readPrefs(store), { quality: 'auto', quiet: false, skip: false, desk: false, muted: false, radar: true, effects: 70, music: 45 });
}
assert.equal(readPrefs(null).quality, 'auto');
assert.equal(writePrefs(null, {}), false);
assert.deepEqual(Object.values(grades), ['auto', 'high', 'eco']);

// 存檔：別層的資料、角色和物品一律不變。
const adapter = memoryAdapter(),
  open = (floor, more) => openSave({ floor, adapter, legacy: null, ...more });
const other = open(15);
await other.patch((w) => {
  w.enterFloor({ scene: 'camp', safePoint: 'fire' });
  w.setFlag('flag_f015_met', true);
  w.setWorld({ step: 3 });
  w.addItem('herb', 2, { category: 'material' });
});
const before = (await other.load()).doc,
  here = open(FLOOR);
for (const id of ['F01', 'C01', 'F01']) assert((await here.patch((w) => record(w, id))).ok);
let { doc } = await here.load();
assert.deepEqual(visited(doc), ['F01', 'C01']);
assert.equal(doc.floor043_world.viewer.last, 'F01');
for (const k of ['player', 'progression', 'inventory', 'key_items', 'world_flags', 'floor015_world'])
  assert.deepEqual(doc[k], before[k], k + ' 被改動');
// 玩家就在本層時才更新續玩位置。本層其他進度保留。不解鎖任何樓層。
await here.patch((w) => {
  w.setWorld({ ...w.world(), doors_completed: [3] });
  w.enterFloor();
});
await here.patch((w) => record(w, 'S02'));
({ doc } = await here.load());
assert.deepEqual(doc.progression.resume, { floor: 43, scene: 'S02', safe_point: null });
assert.deepEqual(doc.floor043_world.doors_completed, [3]);
assert.deepEqual(doc.progression.unlocked_floors, before.progression.unlocked_floors);
// 本層玩法留下的續玩位置不被看地圖蓋掉。
await here.patch((w) => w.enterFloor({ scene: 'forge', safePoint: 'anvil' }));
await here.patch((w) => record(w, 'C02'));
({ doc } = await here.load());
assert.deepEqual(doc.progression.resume, { floor: 43, scene: 'forge', safe_point: 'anvil' });
assert.equal(doc.floor043_world.viewer.last, 'C02');
// 直達網址的唯讀 session 寫不進去。
const guest = open(FLOOR, { readOnly: true });
assert.equal((await guest.patch((w) => record(w, 'W01'))).ok, false);
assert(!visited((await here.load()).doc).includes('W01'));
assert.deepEqual(visited({ floor043_world: { viewer: { seen: ['F01', 7, null] } } }), ['F01']);
for (const s of [other, here, guest]) s.close();

// 動作：共用鍵表的每個動作都有合法回應，按住的方向放開後清空。
const keys = new Set(),
  calls = [];
const note = (name, result) => (...a) => (calls.push([name, ...a]), result);
const adapterOf = actionAdapter({
  keys, zoom: note('zoom'), reset: note('reset'), hatch: note('hatch'), gust: note('gust', false),
  pause: note('pause', true), help: note('help'), menu: note('menu'), release: () => keys.clear(),
});
for (const { id } of [...defaults.actions, ...defaults.extensions])
  for (const phase of ['start', 'stop', 'fire', 'tap', 'hold'])
    assert(['accepted', 'rejected', 'unsupported'].includes(adapterOf.dispatch({ id, phase, delta: 1 })), id);
keys.clear();
for (const id of ['move.forward', 'move.jump', 'move.drop']) adapterOf.dispatch({ id, phase: 'start' });
adapterOf.dispatch({ id: 'move.sprint', phase: 'hold' });
assert.deepEqual([...keys].sort(), ['e', 'q', 'shift', 'w']);
for (const id of ['move.forward', 'move.jump', 'move.drop', 'move.sprint']) adapterOf.dispatch({ id, phase: 'stop' });
assert.equal(keys.size, 0);
calls.length = 0;
assert.equal(adapterOf.dispatch({ id: 'world.interact', phase: 'fire' }), 'rejected');
assert.equal(adapterOf.dispatch({ id: 'world.interact', phase: 'fire', target: 'egg' }), 'accepted');
assert.equal(adapterOf.dispatch({ id: 'world.special', phase: 'fire' }), 'rejected');
assert.equal(adapterOf.dispatch({ id: 'combat.burst', phase: 'fire' }), 'unsupported');
assert.deepEqual(calls, [['hatch'], ['gust']]);
// 步行時同一個互動鍵改給眼前的人，沒有目標就拒絕。任務鍵開任務頁。
const walking = actionAdapter({ keys, afoot: true, interact: (e) => e.target === 'corin', hatch: assert.fail, menu: note('menu'), release() {} });
assert.equal(walking.dispatch({ id: 'world.interact', phase: 'fire', target: 'corin' }), 'accepted');
assert.equal(walking.dispatch({ id: 'world.interact', phase: 'fire' }), 'rejected');
assert.equal(walking.dispatch({ id: 'ui.quests', phase: 'fire' }), 'accepted');
assert.deepEqual(calls.at(-1), ['menu', 'journal']);
// 步行時的戰鬥動作交給戰鬥，按住的格擋放開時也要送到，地圖瀏覽時一概不收。
const moves = [],
  fighting = actionAdapter({ keys, afoot: true, fight: (name) => (moves.push(name), true), release() {} });
for (const [id, name] of Object.entries({ 'combat.attack': 'attack', 'combat.skill': 'skill', 'combat.burst': 'burst', 'combat.parry': 'guard', 'combat.lock': 'lock', 'item.gadget': 'potion', 'item.crystal': 'crystal' })) {
  assert.equal(fighting.dispatch({ id, phase: 'fire' }), 'accepted', id);
  assert.equal(moves.pop(), name);
  assert.equal(adapterOf.dispatch({ id, phase: 'fire' }), 'unsupported', id);
}
assert.equal(fighting.dispatch({ id: 'move.sprint', phase: 'tap' }), 'accepted');
assert.equal(fighting.dispatch({ id: 'combat.parry', phase: 'stop' }), 'accepted');
assert.equal(fighting.dispatch({ id: 'combat.skill', phase: 'stop' }), 'rejected');
assert.deepEqual(moves, ['dodge', 'guard-off']);
console.log('PASS 9 entry URLs, preferences, save isolation,', defaults.actions.length + defaults.extensions.length, 'shared actions');
