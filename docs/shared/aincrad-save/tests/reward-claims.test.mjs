// AI-assisted（Claude Code），經 jeffery0103 校閱。
// 只能領一次的獎勵：w.claimReward、isRewardClaimed、存檔的 reward_claims。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSave, memoryAdapter as tempAdapter, validate, inspect, createDefault, isRewardClaimed, SLOT, LEGACY_KEY } from '../save.js';

const memoryAdapter = () => ({ ...tempAdapter(), durable: true });
const at = (floor, adapter, rest = {}) => openSave({ floor, adapter, legacy: null, channel: null, dev: false, ...rest });
const stored = (adapter) => JSON.parse(adapter.map.get(SLOT));
const YES = { confirmed: true };
const pay = (s, id = 'quest', col = 2500) => s.patch((w) => w.claimReward(id, () => { if (!w.addCol(col)) throw new Error('Col limit'); }));
const seen = (adapter) => [stored(adapter).player.col, stored(adapter).reward_claims];

test('同一份獎勵只發一次：連按、重整、先後兩個分頁都一樣', async () => {
  const a = memoryAdapter(), s = at(30, a), other = at(30, a);
  assert.equal(isRewardClaimed((await s.load()).doc, 30, 'quest'), false);
  const first = await pay(s);
  assert.deepEqual([first.ok, first.value, isRewardClaimed(first.doc, 30, 'quest')], [true, true, true]);
  for (const tab of [s, other, at(30, a)]) assert.deepEqual((({ ok, value }) => [ok, value])(await pay(tab)), [true, false]);
  assert.deepEqual(seen(a), [2500, { f030: ['quest'] }]);
  assert.deepEqual(validate(stored(a)), []);
});

test('兩個分頁同時領：剛好一個拿到', async () => {
  for (let i = 0; i < 20; i++) {
    const a = memoryAdapter();
    const got = await Promise.all([pay(at(30, a)), pay(at(30, a)), pay(at(30, a))]);
    assert.deepEqual(got.map((r) => r.value).sort(), [false, false, true]);
    assert.equal(stored(a).player.col, 2500);
  }
});

test('不同名稱、不同樓層各算各的；別層的紀錄讀得到，不會被動到', async () => {
  const a = memoryAdapter();
  await pay(at(30, a)); await pay(at(30, a), 'chest-1', 10); await pay(at(85, a), 'quest', 7);
  assert.deepEqual(seen(a), [2517, { f030: ['quest', 'chest-1'], f085: ['quest'] }]);
  // 同一次寫入依序領兩份
  const r = await at(30, a).patch((w) => ['quest', 'chest-2', 'chest-3'].map((id) => w.claimReward(id, () => { w.addCol(1); })));
  assert.deepEqual([r.value, ...seen(a)], [[false, true, true], 2519, { f030: ['quest', 'chest-1', 'chest-2', 'chest-3'], f085: ['quest'] }]);
  const { doc } = await at(85, a).load();
  assert.deepEqual([isRewardClaimed(doc, 30, 'chest-1'), isRewardClaimed(doc, 85, 'chest-1')], [true, false]);
});

test('發獎失敗時整筆不寫、不留紀錄，之後還能領', async () => {
  const a = memoryAdapter(), s = at(30, a);
  await s.patch((w) => w.addCol(1));
  const raw = a.map.get(SLOT);
  const boom = () => { throw new Error('bag full'); };
  const cases = {
    '丟錯': [(w) => w.claimReward('quest', () => { w.addCol(5); boom(); }), /bag full/],
    '丟錯被接住': [(w) => { try { w.claimReward('quest', () => { w.addCol(5); boom(); }); } catch { /* 樓層吃掉 */ } }, /bag full/],
    '非同步': [(w) => w.claimReward('quest', async () => { w.addCol(5); }), /synchronous/],
    '領獎裡又領另一份': [(w) => w.claimReward('quest', () => { w.claimReward('other', () => { w.addCol(5); }); }), /inside another claimReward/],
    '領獎裡又領同一份，錯誤被接住': [(w) => w.claimReward('quest', () => { try { w.claimReward('quest', () => { w.addCol(5); }); } catch { /* 樓層吃掉 */ } }), /inside another claimReward/],
    '領完之後同一次寫入又失敗': [(w) => { w.claimReward('quest', () => { w.addCol(5); }); boom(); }, /bag full/],
  };
  for (const [what, [fn, re]] of Object.entries(cases)) {
    const r = await s.patch(fn);
    assert.deepEqual([r.ok, r.status, a.map.get(SLOT) === raw], [false, 'rejected', true], what);
    assert.match(r.reason, re, what);
  }
  assert.equal((await pay(s)).value, true);
  assert.deepEqual(seen(a), [2501, { f030: ['quest'] }]);
});

test('參數不對丟 TypeError，存檔不變', async () => {
  const a = memoryAdapter(), s = at(30, a);
  for (const args of [[], ['quest'], ['', () => {}], [1, () => {}], ['Quest', () => {}], ['有中文', () => {}], ['a b', () => {}], ['x'.repeat(65), () => {}]]) {
    const r = await s.patch((w) => w.claimReward(...args));
    assert.deepEqual([r.ok, r.status], [false, 'rejected']);
    assert.match(r.reason, /claimReward needs/);
  }
  assert.equal(a.map.has(SLOT), false);
});

test('全部重新開始：領獎紀錄跟著進度清掉，可以再領；搬過舊進度的紀錄照樣留著', async () => {
  const a = memoryAdapter(), notices = [], s = at(30, a, { onReplaced: (n) => notices.push(n) });
  const move = (w) => w.once('old-save', () => { w.addCol(100); });
  await s.patch(move); await pay(s);
  assert.equal((await at(80, a).replace(null, YES)).ok, true);
  assert.deepEqual(seen(a), [0, undefined]);
  assert.equal((await s.load()).status, 'ok'); // 明確採用新進度
  assert.equal(notices.length, 1);
  assert.deepEqual([(await pay(s)).value, (await pay(s)).value, (await s.patch(move)).value], [true, false, 'already']);
  assert.equal(stored(a).player.col, 2500);
});

test('匯出、匯入：以檔案裡的紀錄為準，金額和紀錄一致', async () => {
  const a = memoryAdapter(), s = at(30, a);
  await s.patch((w) => w.addCol(1));
  const before = await s.exportJSON();
  await pay(s);
  const after = await s.exportJSON();
  assert.deepEqual(JSON.parse(after).reward_claims, { f030: ['quest'] });
  assert.equal((await s.replace(before, YES)).ok, true); // 領獎前的備份：金額也回到領獎前
  assert.deepEqual([(await pay(s)).value, (await pay(s)).value, stored(a).player.col], [true, false, 2501]);
  const b = memoryAdapter(), t = at(30, b);
  assert.equal((await t.replace(after, YES)).ok, true); // 領獎後的備份：換一台也不能再領
  assert.deepEqual([(await pay(t)).value, stored(b).player.col], [false, 2501]);
});

test('只重來本層：清掉本層狀態和旗標，領獎紀錄還在', async () => {
  const a = memoryAdapter(), s = at(30, a);
  await s.patch((w) => { w.setFlag('flag_f030_done', true); w.setWorld({ step: 7 }); });
  await pay(s);
  await s.patch((w) => { w.setWorld({}); w.clearFlag('flag_f030_done'); });
  assert.deepEqual([(await pay(s)).value, ...seen(a)], [false, 2500, { f030: ['quest'] }]);
});

test('搬舊進度和發獎同一份只算一次，先後都一樣（MIGRATION 的範例）', async (t) => {
  const md = readFileSync(new URL('../MIGRATION.md', import.meta.url), 'utf8');
  const code = [...md.matchAll(/```js\r?\n([\s\S]*?)```/g)].map((m) => m[1]).find((c) => c.includes('moveOldSave'));
  const { moveOldSave } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; });
  const old = (questStep) => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'sao_floor030_save' ? JSON.stringify({ col: 5000 + 2500 + 300, questStep }) : null) } });
  for (const [questStep, playedFirst, col, claims] of [
    [7, false, 2800, ['quest']], // 只有舊存檔領過：照搬，記下來，之後不能再領
    [7, true, 2800, ['quest']],  // 兩邊都領過：2500 只算一次
    [3, true, 5300, ['quest']],  // 舊存檔沒領過：各自的都算
    [3, false, 5300, ['quest']], // 舊存檔沒領過：搬完再領
  ]) {
    old(questStep);
    const a = memoryAdapter(), s = at(30, a);
    if (playedFirst) await pay(s);
    assert.equal((await moveOldSave(s, () => assert.fail('不用問'))).value, 'ran');
    await pay(s); await pay(s);
    assert.deepEqual([stored(a).player.col, stored(a).reward_claims.f030], [col, claims], `${questStep} ${playedFirst}`);
  }
});

test('以前用自己的旗標記領獎：照 MIGRATION 的寫法，搬舊存檔、再領、只重來本層都不會多領；補記後別的分頁匯入舊備份也一樣', async (t) => {
  const md = readFileSync(new URL('../MIGRATION.md', import.meta.url), 'utf8');
  const blocks = [...md.matchAll(/```js\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
  const { moveOldSave } = await import('data:text/javascript;base64,' + Buffer.from(blocks.find((c) => c.includes('moveOldSave'))).toString('base64'));
  // 說明裡的補記、發獎、只重來本層，直接拿來跑
  const doc = (code) => new Function('save', `return (async () => { ${code} })()`);
  const mark = doc(md.match(/`(await save\.patch\(\(w\) => \{ if \(w\.world\(\)\?\.quest_paid[^`]*)`/)[1]);
  const claim = doc(blocks.find((c) => c.includes('w.addCol(2500)')));
  const reset = doc(blocks.find((c) => c.includes('w.clearFlag(key)')));
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'sao_floor030_save' ? JSON.stringify({ col: 5000 + 2500 + 300, questStep: 7 }) : null) } });
  const move = (s) => moveOldSave(s, () => assert.fail('不用問'));
  const swap = async (s, a, file, notices) => {
    const before = notices.length;
    assert.equal((await at(15, a).replace(file, YES)).ok, true);
    const loaded = await s.load();
    assert.deepEqual([loaded.status, loaded.persistent, notices.length], ['ok', true, before + 1]);
  }; // 另一個分頁匯入同一份已領過的舊檔，本頁重新載入後繼續
  for (const [what, paid, steps, col] of [
    ['領過，再搬舊存檔', true, [mark, move, claim], 2800],
    ['領過，只重來本層再領', true, [mark, reset, claim], 2500],
    ['領過，每次載入都補記', true, [mark, mark, reset, mark, move, claim], 2800],
    ['沒領過，補記不會讓玩家少領', false, [mark, claim, claim], 2500],
    ['領過，補記後換回舊備份，再領', true, [mark, swap, claim, claim], 2500],
    ['領過，補記後換回舊備份，只重來本層再領', true, [mark, swap, reset, claim], 2500],
    ['領過，補記後換回舊備份，再搬舊存檔', true, [mark, swap, move, claim], 2800],
  ]) {
    const a = memoryAdapter(), notices = [], s = at(30, a, { onReplaced: (n) => notices.push(n) });
    await s.patch((w) => { if (paid) w.addCol(2500); w.setWorld({ quest_paid: paid }); w.setFlag('flag_f030_done', true); }); // 舊寫法留下的
    const file = a.map.get(SLOT);
    for (const step of steps) await step(s, a, file, notices);
    assert.deepEqual(seen(a), [col, { f030: ['quest'] }], what);
    assert.equal('flag_f030_done' in stored(a).world_flags, !steps.includes(reset), what);
  }
});

test('發獎的回呼先等待再丟錯：整筆不寫，也不留下未處理的錯誤', async (t) => {
  const late = [], on = (e) => late.push(e);
  process.on('unhandledRejection', on);
  t.after(() => process.off('unhandledRejection', on));
  const a = memoryAdapter(), s = at(30, a);
  const wait = (w) => w.claimReward('quest', async () => { w.addCol(5); await 0; throw new Error('late'); });
  for (const fn of [wait, (w) => { try { wait(w); } catch { /* 樓層吃掉 */ } }]) {
    const r = await s.patch(fn);
    assert.deepEqual([r.ok, r.status], [false, 'rejected']);
    assert.match(r.reason, /synchronous/);
  }
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual([late, a.map.has(SLOT)], [[], false]);
  assert.equal((await pay(s)).value, true);
  assert.deepEqual(seen(a), [2500, { f030: ['quest'] }]);
});

test('沒有這個欄位的舊存檔照常讀寫，不會自己多出欄位；其他寫入不影響紀錄', async () => {
  const a = memoryAdapter(), old = createDefault(15, 'KIRITO');
  a.map.set(SLOT, JSON.stringify(old));
  const s = at(30, a);
  assert.equal((await s.load()).status, 'ok');
  await s.patch((w) => w.addCol(1));
  assert.equal('reward_claims' in stored(a), false);
  assert.equal(stored(a).schema_version, old.schema_version);
  await pay(s);
  await at(15, a).patch((w) => { w.clearBoss(); w.addLastAttackBonus('item-f015-x'); w.setFlag('flag_f015_x', true); });
  assert.deepEqual(stored(a).reward_claims, { f030: ['quest'] });
});

test('格式不對的紀錄和 save-schema 一樣不接受（案例同 test_save_schema.py）', () => {
  const d = createDefault(30, 'KIRITO');
  for (const ok of [{}, { f030: [] }, { f030: ['quest', 'chest-1'], f085: ['quest'] }]) assert.deepEqual(validate({ ...d, reward_claims: ok }), []);
  for (const bad of [[], null, 'x', { f30: ['x'] }, { floor030: ['x'] }, { f030: 'x' }, { f030: [1] }, { f030: [''] }]) {
    assert.match(validate({ ...d, reward_claims: bad }).join(), /reward_claims/);
    assert.equal(inspect(JSON.stringify({ ...d, reward_claims: bad })).status, 'unusable');
  }
});

test('舊鍵的鏡像和第一次匯入都帶著紀錄', async () => {
  const m = new Map();
  const legacy = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  await pay(at(30, memoryAdapter(), { legacy }));
  assert.deepEqual(JSON.parse(m.get(LEGACY_KEY)).reward_claims, { f030: ['quest'] });
  const b = memoryAdapter();
  assert.equal((await pay(at(30, b, { legacy }))).value, false);
  assert.equal(stored(b).player.col, 2500);
});
