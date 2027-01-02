// node --test docs/demos/floor-016/progress.test.mjs
// 本層進度與通關補寫（#1096）。用真的共用存檔模組，儲存裝置是記憶體替身。ai_assisted: true，human_reviewed: false。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSave, memoryAdapter } from '../../shared/aincrad-save/save.js';
import { openRun, syncClear } from './progress.js';

const KEY = 'k', LA = { id: 'item-f016-fang', zh: '琦利克王牙', en: 'Fang of Qilike' };
const box = (raw = null) => ({ raw, getItem() { return this.raw; }, setItem(k, v) { this.raw = v; } });
const shared = a => openSave({ floor: 16, adapter: a, legacy: null });
// 寫入失敗、讀取正常：第一次擊破時共用存檔沒存成
const failing = a => { const s = shared(a); return { load: () => s.load(), patch: async () => ({ ok: false, status: 'unavailable', reason: 'storage' }), close: () => s.close() }; };
// 記憶體替身一律回報 persistent，這裡改成只存在記憶體的結果
const memoryOnly = a => { const s = shared(a); return { load: () => s.load(), patch: async () => ({ ok: true, persistent: false }), close: () => s.close() }; };
async function use(store, fn) { try { return await fn(store); } finally { store.close(); } }
const doc = a => use(shared(a), async s => (await s.load()).doc);
const won = local => { const run = openRun(KEY, { store: local }); Object.assign(run.data, { step: 5, cleared: true, pendingClear: { save: null } }); run.save(); return run; };
const fangs = d => d.inventory.items.filter(i => i.item_id === LA.id).reduce((n, i) => n + i.qty, 0);

test('沒有存檔時從頭開始，可以寫入', () => {
  const local = box(), run = openRun(KEY, { store: local });
  assert.equal(run.blocked, false); run.data.step = 2; assert.equal(run.save(), true); assert.equal(openRun(KEY, { store: local }).data.step, 2);
});
for (const [name, raw] of [['JSON 壞掉', '{"step":4,'], ['不是物件', '[]'], ['null', 'null'], ['步驟不合理', '{"step":99}'], ['水閘不是陣列', '{"gates":3}']])
  test(`讀取失敗（${name}）：不覆寫，玩家確認重來才恢復`, () => {
    const local = box(raw), run = openRun(KEY, { store: local });
    assert.equal(run.blocked, true); run.data.step = 1; assert.equal(run.save(), false); assert.equal(local.raw, raw);
    run.restart(); assert.equal(run.save(), true); assert.equal(JSON.parse(local.raw).step, 1);
  });
test('getItem 拋錯也算讀取失敗', () => {
  const local = { getItem() { throw new Error('denied'); }, setItem() { assert.fail('不該寫入'); } }, run = openRun(KEY, { store: local });
  assert.equal(run.blocked, true); assert.equal(run.save(), false);
});
test('寫不進去時回報 failed', () => { const run = openRun(KEY, { store: { getItem: () => null, setItem() { throw new Error('quota'); } } }); assert.equal(run.save(), false); assert.equal(run.failed, true); });

test('正常通關：解鎖第 17 層、一顆王牙、清掉標記', async () => {
  const a = memoryAdapter(), local = box(), run = won(local);
  assert.equal(await use(shared(a), s => syncClear(s, run, LA, { fresh: true })), 'done');
  const d = await doc(a); assert.ok(d.progression.unlocked_floors.includes(17)); assert.ok(d.progression.cleared_bosses.includes(16)); assert.equal(fangs(d), 1);
  assert.equal('pendingClear' in JSON.parse(local.raw), false);
});
for (const [name, broken] of [['寫入失敗', failing], ['只存在記憶體', memoryOnly]])
  test(`${name}：標記留著，重開自動補寫，不移動玩家`, async () => {
    const a = memoryAdapter(), local = box();
    await use(openSave({ floor: 20, adapter: a, legacy: null }), s => s.patch(w => w.enterFloor({ scene: 'x' })));
    assert.notEqual(await use(broken(a), s => syncClear(s, won(local), LA, { fresh: true })), 'done');
    const again = openRun(KEY, { store: local }); assert.ok(again.data.pendingClear);
    assert.equal(await use(shared(a), s => syncClear(s, again, LA, { confirm: () => assert.fail('同一份存檔不用問') })), 'done');
    const d = await doc(a); assert.ok(d.progression.unlocked_floors.includes(17)); assert.equal(fangs(d), 1); assert.equal(d.progression.current_floor, 20); assert.equal(d.progression.resume.scene, 'x');
    assert.equal(openRun(KEY, { store: local }).data.pendingClear, undefined);
  });
test('王牙用掉後再補寫，不會多發', async () => {
  const a = memoryAdapter(); await use(shared(a), s => syncClear(s, won(box()), LA, { fresh: true }));
  await use(shared(a), s => s.patch(w => w.removeItem(LA.id, 1)));
  await use(shared(a), s => syncClear(s, won(box()), LA, { fresh: true })); assert.equal(fangs(await doc(a)), 0);
});
test('共用存檔換過：先問玩家，拒絕就不寫、標記留著', async () => {
  const a = memoryAdapter(), local = box(); await use(shared(a), s => s.patch(w => w.enterFloor()));
  await use(failing(a), s => syncClear(s, won(local), LA, { fresh: true }));
  await use(shared(a), async s => { await s.load(); assert.equal((await s.replace(null, { confirmed: true })).ok, true); });
  const run = openRun(KEY, { store: local });
  assert.equal(await use(shared(a), s => syncClear(s, run, LA, { confirm: async () => false })), 'declined');
  assert.ok(run.data.pendingClear); assert.ok(!(await doc(a))?.progression.cleared_bosses.includes(16));
  assert.equal(await use(shared(a), s => syncClear(s, run, LA, { confirm: async () => true })), 'done'); assert.ok((await doc(a)).progression.cleared_bosses.includes(16));
});
test('沒有標記就什麼都不做', async () => assert.equal(await syncClear({ load: () => assert.fail('不該讀') }, openRun(KEY, { store: box() }), LA), 'none'));
