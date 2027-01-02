// 層內存檔 floor-save.js：存不進去時，匯出的文字仍要帶走最新的進度。
import assert from 'node:assert/strict';
import test from 'node:test';
import { bufferSave, createFloorSave } from '../floor-save.js';

const FILE = createFloorSave({ floor: 85, prefix: 'f085.', oneTab: true, adoptOnce: true });
const box = (start = {}) => {
  const map = new Map(Object.entries(start));
  return { map, full: false, stuck: new Set(), get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null,
    getItem(k) { if (this.stuck.has(k)) throw new Error('暫時讀不到'); return map.get(k) ?? null; },
    setItem(k, v) { if (this.full) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); map.set(k, String(v)); }, removeItem: (k) => map.delete(k) };
};
const timers = { setTimeout: () => 1 };
const text = (data) => JSON.stringify({ format: FILE.format, version: 1, floor: 85, savedAt: null, data });
const open = async (storage, o = {}) => { const told = []; return { told, store: bufferSave(await FILE.openSave({ storage }), { timers, onProblem: (code) => told.push(code), ...o }) }; };
const no = () => { throw new Error('SecurityError'); };

/** 每一種存不進去的情況：[代碼, 開好的存檔, 原本存著的內容] */
const CASES = {
  blocked: async (o) => [await open({ length: 0, key: no, getItem: no, setItem: no, removeItem: no }, o), {}],
  full: async (o) => { const s = box({ [FILE.saveKey]: text({ 'f085.col': '1', 'f085.bag': '{}' }) }), a = await open(s, o); s.full = true; return [a, { 'f085.bag': '{}' }]; },
  damaged: async (o) => [await open(box({ [FILE.saveKey]: '{broken' }), o), {}],
  tab: async (o) => { const s = box({ [FILE.saveKey]: text({ 'f085.bag': '{}' }) }), a = await open(s, o), b = await open(s); b.store.setItem('f085.col', '5'); b.store.flush(); return [a, { 'f085.bag': '{}' }]; },
};
for (const [code, make] of Object.entries(CASES)) test(`先寫入再匯出（${code}）：匯出的是最新進度，可在別處匯入，Boss 戰中尚未結算的不算`, async () => {
  let boss = false;
  const [{ store, told }, kept] = await make({ hold: () => boss });
  store.setItem('f085.col', '77'); boss = true; store.setItem('f085.quest', 'unsettled');
  const out = store.exportText();
  assert.deepEqual(told, [code]);
  assert.deepEqual(JSON.parse(out).data, { ...kept, 'f085.col': '77' });
  const other = box(); assert.deepEqual((await open(other)).store.importText(out), { ok: true });
  assert.equal(JSON.parse(other.getItem(FILE.saveKey)).data['f085.col'], '77');
  boss = false; assert.equal(JSON.parse(store.exportText()).data['f085.quest'], 'unsettled', '戰鬥結束後就算進去');
  assert.equal(store.getItem('f085.col'), '77', '匯出不影響正在玩的進度');
});

test('搬舊鍵時寫不進去：之後第一次存成功就把散落的舊鍵清掉；期間被別的分頁改過的不刪', async () => {
  const s = box({ 'f085.col': '42', 'f085.bag': '{}' }); s.full = true;
  const { store } = await open(s); store.setItem('f085.night', '1'); store.flush(); assert.equal(s.getItem('f085.col'), '42');
  s.full = false; s.map.set('f085.bag', '{"new":1}');
  store.setItem('f085.col', '50'); store.flush();
  assert.deepEqual([...s.map.keys()].sort(), ['f085.bag', FILE.saveKey].sort());
  assert.deepEqual(JSON.parse(s.getItem(FILE.saveKey)).data, { 'f085.col': '50', 'f085.bag': '{}', 'f085.night': '1' });
});

// 第一次搬舊鍵：adoptOnce 開或關都一樣，沒有全部讀到以前不建立存檔
const OLD = { 'f085.bag': '{"wet_leaf":3}', 'f085.col': '99', 'f085.night': '0' };
const LOSE = {
  '一個舊鍵讀不到': (s) => s.stuck.add('f085.bag'),
  '舊鍵的清單讀不到': (s) => { const key = s.key; s.key = () => { throw new Error('暫時讀不到'); }; s.stuck.clear = () => { s.key = key; }; },
  '讀到一半舊鍵不見了': (s) => { const get = s.getItem; s.getItem = function (k) { return k === 'f085.bag' ? null : get.call(this, k); }; s.stuck.clear = () => { s.getItem = get; }; },
};
for (const adoptOnce of [true, false]) for (const [what, lose] of Object.entries(LOSE)) test(`${what}（adoptOnce ${adoptOnce}）：只在記憶體裡玩，什麼都不寫；重開後舊進度全在`, async () => {
  const file = createFloorSave({ floor: 85, prefix: 'f085.', oneTab: true, adoptOnce }), s = box(OLD), told = []; lose(s);
  const store = bufferSave(await file.openSave({ storage: s }), { timers, onProblem: (code) => told.push(code) });
  store.setItem('f085.night', '1'); store.flush();
  assert.deepEqual(Object.fromEntries(s.map), OLD); assert.deepEqual(told, ['unread']); assert.equal(store.info().lost, 'unread'); assert.equal(store.getItem('f085.night'), '1');
  const out = JSON.parse(store.exportText()).data; assert.equal(out['f085.night'], '1'); assert.ok(!('f085.bag' in out));
  assert.equal(store.importText(text({})).ok, false); assert.equal(store.reset().ok, false); assert.deepEqual(Object.fromEntries(s.map), OLD);
  s.stuck.clear();
  const again = bufferSave(await file.openSave({ storage: s }), { timers }); assert.equal(again.info().lost, '');
  for (const [k, v] of Object.entries(OLD)) assert.equal(again.getItem(k), v); assert.deepEqual([...s.map.keys()], [file.saveKey]);
});

test('存檔本身讀不到：不寫入、不碰舊鍵，匯出仍有本次進度；重開後照舊', async () => {
  const was = text({ 'f085.col': '99' }), s = box({ [FILE.saveKey]: was }); s.stuck.add(FILE.saveKey);
  const { store, told } = await open(s); assert.equal(store.info().lost, 'blocked');
  store.setItem('f085.night', '1'); store.flush(); assert.deepEqual(told, ['blocked']); assert.equal(s.map.get(FILE.saveKey), was); assert.equal(JSON.parse(store.exportText()).data['f085.night'], '1');
  s.stuck.clear(); assert.equal((await open(s)).store.getItem('f085.col'), '99');
});

test('except：別層也在用的鍵不搬、不刪，也不能寫進存檔', async () => {
  const file = createFloorSave({ floor: 1, prefix: 'f001.', except: ['f001.palette.v1'] }), s = box({ 'f001.palette.v1': 'blue', 'f001.bag': '{}' });
  const save = await file.openSave({ storage: s });
  assert.equal(s.getItem('f001.palette.v1'), 'blue'); assert.equal(s.getItem('f001.bag'), null); assert.equal(save.getItem('f001.palette.v1'), null); assert.equal(save.getItem('f001.bag'), '{}');
  assert.throws(() => save.setItem('f001.palette.v1', 'red'), { code: 'name' });
});

test('名稱不屬於本層：寫的當下就拒絕，其他進度照存，重開不會變成毀損', async () => {
  const s = box(), save = await FILE.openSave({ storage: s }); save.setItem('f085.col', '1');
  for (const name of ['bag', 'f001.bag', FILE.saveKey]) { assert.throws(() => save.setItem(name, 'x'), { code: 'name' }); assert.throws(() => save.setItems({ 'f085.col': '9', [name]: 'x' }), { code: 'name' }); }
  const store = bufferSave(save, { timers }); store.setItem('f085.bag', '{}'); assert.throws(() => store.setItem('bag', 'x'), { code: 'name' }); assert.equal(store.flush(), true);
  const again = await FILE.openSave({ storage: s }); assert.equal(again.info().damaged, ''); assert.equal(again.getItem('f085.col'), '1'); assert.equal(again.getItem('f085.bag'), '{}');
});

// 搬進存檔以後舊鍵沒刪成：同一份內容不會再蓋回來
const FILE24 = createFloorSave({ floor: 24, prefix: 'floor-024' });
const WALLET = 'floor-024:wallet';
const flaky = (s, key, fails) => { const get = s.getItem; let n = 0; s.getItem = function (k) { if (k === key && fails(++n)) throw new Error('暫時讀不到'); return get.call(this, k); }; return () => { s.getItem = get; }; };
for (const [what, fails, left] of [['只有核對時讀不到一次', (n) => n === 2, false], ['核對時一直讀不到', (n) => n >= 2, true]]) test(`殘留的舊鍵（${what}）：重開後是新進度，舊鍵最後會清掉`, async () => {
  const s = box({ [WALLET]: '100', 'floor-024:bag': '{}' }), mend = flaky(s, WALLET, fails);
  const a = await FILE24.openSave({ storage: s }); assert.equal(a.getItem(WALLET), '100'); assert.equal(s.map.has(WALLET), true); assert.equal(s.map.has('floor-024:bag'), false);
  a.setItem(WALLET, '150'); assert.equal(s.map.has(WALLET), left, '下次存成功時再試著刪'); mend();
  const b = await FILE24.openSave({ storage: s }); assert.equal(b.getItem(WALLET), '150'); assert.equal(s.map.has(WALLET), false);
  b.setItem('floor-024:hero', 'asuna'); assert.ok(!('taken' in JSON.parse(s.getItem(FILE24.saveKey))), '清掉以後不再記'); assert.equal((await FILE24.openSave({ storage: s })).getItem(WALLET), '150');
});
test('殘留的舊鍵一直刪不掉：每次重開都是新進度，重新開始與匯入也不會讓它回來；內容換過才收進來', async () => {
  const s = box({ [WALLET]: '100' }), remove = s.removeItem; s.removeItem = () => { throw new Error('刪不掉'); };
  (await FILE24.openSave({ storage: s })).setItem(WALLET, '150');
  for (const col of ['160', '170']) { const save = await FILE24.openSave({ storage: s }); assert.notEqual(save.getItem(WALLET), '100'); save.setItem(WALLET, col); }
  const c = await FILE24.openSave({ storage: s }); assert.equal(c.getItem(WALLET), '170'); assert.ok(!c.exportText().includes('taken')); const out = c.exportText();
  c.reset(); assert.equal((await FILE24.openSave({ storage: s })).getItem(WALLET), null);
  const d = await FILE24.openSave({ storage: s }); assert.deepEqual(d.importText(out), { ok: true }); assert.equal((await FILE24.openSave({ storage: s })).getItem(WALLET), '170');
  s.map.set(WALLET, '999'); s.removeItem = remove; assert.equal((await FILE24.openSave({ storage: s })).getItem(WALLET), '999'); assert.equal(s.map.has(WALLET), false);
});

// 存檔毀損（或來自較新版本）時還有散落的舊鍵：玩家匯入或重新開始以後，開啟當時的舊鍵都算搬過，不會蓋回新進度
const OLD24 = { [WALLET]: '100', 'floor-024:bag': '{"old":1}' };
const BAD = { 毀損: '{broken', 較新版本: JSON.stringify({ format: FILE24.format, version: 9, floor: 24, savedAt: null, data: {} }) };
const ONCE = createFloorSave({ floor: 24, prefix: 'floor-024', adoptOnce: true });
const GOOD = JSON.stringify({ format: FILE24.format, version: 1, floor: 24, savedAt: null, data: { [WALLET]: '777' } });
const CHOOSE = { 匯入: [(save) => assert.deepEqual(save.importText(GOOD), { ok: true }), '777'], 重新開始: [(save) => save.reset(), null] };
const bare = (s) => [...s.map.keys()].filter((k) => !k.startsWith(FILE24.saveKey)).sort();
const badBox = (text = BAD.毀損) => box({ [FILE24.saveKey]: text, ...OLD24 });
for (const file of [FILE24, ONCE]) for (const [how, text] of Object.entries(BAD)) for (const [what, [choose, wallet]] of Object.entries(CHOOSE)) {
  const name = `${how}的存檔與散落的舊鍵，${what}（adoptOnce ${file === ONCE}）`;
  test(`${name}：選擇以前舊鍵不動，選擇以後清掉，重開仍是新進度`, async () => {
    const s = badBox(text), save = await file.openSave({ storage: s });
    assert.throws(() => save.setItem(WALLET, '1'), { code: 'damaged' }); assert.equal(save.importText('{}').ok, false);
    assert.deepEqual(bare(s), Object.keys(OLD24).sort()); assert.equal(s.map.get(FILE24.saveKey), text);
    choose(save); assert.deepEqual(bare(s), []);
    const again = await file.openSave({ storage: s }); assert.equal(again.getItem(WALLET), wallet); assert.equal(again.getItem('floor-024:bag'), null); assert.equal(again.info().damaged, '');
  });
  test(`${name}：當時刪不掉或讀不到，重開也不會蓋回來`, async () => {
    for (const trouble of ['remove', 'read']) {
      const s = badBox(text), { removeItem } = s;
      if (trouble === 'remove') s.removeItem = () => { throw new Error('刪不掉'); };
      const save = await file.openSave({ storage: s }); if (trouble === 'read') s.stuck.add(WALLET);
      choose(save); s.removeItem = removeItem; s.stuck.clear();
      const again = await file.openSave({ storage: s }); assert.equal(again.getItem(WALLET), wallet, trouble); assert.equal(again.getItem('floor-024:bag'), null, trouble);
      again.setItem('floor-024:hero', 'asuna'); assert.equal((await file.openSave({ storage: s })).getItem(WALLET), wallet, trouble);
      if (file === FILE24) assert.deepEqual(bare(s), [], trouble);
    }
  });
}
test('毀損的存檔：開啟以後才改過的舊鍵不刪，下次開啟照常收進來', async () => {
  const s = badBox(), save = await FILE24.openSave({ storage: s });
  s.map.set(WALLET, '999'); save.reset(); assert.deepEqual(bare(s), [WALLET]);
  const again = await FILE24.openSave({ storage: s }); assert.equal(again.getItem(WALLET), '999'); assert.equal(again.getItem('floor-024:bag'), null); assert.deepEqual(bare(s), []);
});
// 開啟時讀不到的舊鍵，之後讀到的可能是別頁剛存的新進度，不能當成舊值刪掉，也不能不管它就換檔
for (const later of [true, false]) test(`毀損的存檔：開啟時有舊鍵讀不到，${later ? '之後讀得到了' : '之後仍讀不到'}，都先不換檔；重新整理以後再選就好`, async () => {
  for (const [choose, wallet] of Object.values(CHOOSE)) {
    const s = badBox(); s.stuck.add(WALLET); const save = await FILE24.openSave({ storage: s });
    s.map.set(WALLET, '999'); if (later) s.stuck.clear(); const was = Object.fromEntries(s.map);
    const done = save.importText(GOOD); assert.equal(done.ok, false); assert.match(done.reason, /重新整理/); assert.throws(() => save.reset(), { code: 'unread' });
    assert.deepEqual(Object.fromEntries(s.map), was); assert.ok(save.info().damaged);
    s.stuck.clear(); const again = await FILE24.openSave({ storage: s }); choose(again);
    assert.deepEqual(bare(s), []); assert.equal((await FILE24.openSave({ storage: s })).getItem(WALLET), wallet);
  }
});
test('毀損的存檔：只搬一次的樓層照常匯入，開啟時讀不到的舊鍵留在原處，之後也不會收進來', async () => {
  const s = badBox(); s.stuck.add(WALLET); const save = await ONCE.openSave({ storage: s });
  s.stuck.clear(); s.map.set(WALLET, '999'); assert.deepEqual(save.importText(GOOD), { ok: true });
  assert.deepEqual(bare(s), [WALLET]); assert.equal(s.map.get(WALLET), '999'); assert.equal((await ONCE.openSave({ storage: s })).getItem(WALLET), '777');
});
test('毀損的存檔：重新開始時，只存在舊鍵裡的設定先帶進新檔；要保留的讀不到就先不換檔', async () => {
  const SET = 'floor-024:settings', o = { floor: 24, prefix: 'floor-024', keep: [SET] };
  for (const file of [createFloorSave(o), createFloorSave({ ...o, adoptOnce: true })]) {
    const s = badBox(); s.map.set(SET, '{"sound":0}'); const save = await file.openSave({ storage: s });
    s.full = true; assert.throws(() => save.reset()); assert.equal(s.map.get(SET), '{"sound":0}'); s.full = false;
    save.reset(); assert.deepEqual(bare(s), []); const again = await file.openSave({ storage: s });
    assert.equal(again.getItem(SET), '{"sound":0}'); assert.equal(again.getItem(WALLET), null);
    const t = badBox(); t.map.set(SET, '{"sound":0}'); t.stuck.add(SET); const cannot = await file.openSave({ storage: t }); t.stuck.clear();
    assert.throws(() => cannot.reset(), { code: 'unread' }); assert.equal(t.map.get(SET), '{"sound":0}'); assert.equal(t.map.get(FILE24.saveKey), BAD.毀損);
  }
});
test('毀損的存檔：匯入或重新開始寫不進去時，原文與舊鍵都不動，之後再選一次就好', async () => {
  const s = badBox(), was = Object.fromEntries(s.map), save = await FILE24.openSave({ storage: s }); s.full = true;
  assert.equal(save.importText(GOOD).ok, false); assert.throws(() => save.reset());
  for (const [k, v] of Object.entries(was)) assert.equal(s.map.get(k), v);
  assert.ok(save.info().damaged); s.full = false; save.reset(); assert.deepEqual(bare(s), []); assert.equal((await FILE24.openSave({ storage: s })).getItem(WALLET), null);
});
test('毀損的存檔：舊鍵的清單讀不到時先不換掉，請玩家重新整理再試；只搬一次的樓層不受影響', async () => {
  for (const file of [FILE24, ONCE]) {
    const s = badBox(), { key } = s; s.key = () => { throw new Error('暫時讀不到'); };
    const save = await file.openSave({ storage: s }), done = save.importText(GOOD);
    assert.equal(done.ok, file === ONCE); if (file === FILE24) { assert.match(done.reason, /重新整理/); assert.throws(() => save.reset(), { code: 'unread' }); assert.equal(s.map.get(FILE24.saveKey), BAD.毀損); }
    s.key = key; if (file === FILE24) { assert.throws(() => save.reset(), { code: 'unread' }); (await file.openSave({ storage: s })).reset(); }
    assert.equal((await file.openSave({ storage: s })).getItem(WALLET), file === ONCE ? '777' : null);
  }
});

test('oneTab：寫入前比對讀不到時不寫，原檔保留；讀得到以後，沒有更新就補存，有更新就停止', async () => {
  for (const newer of [true, false]) {
    const s = box({ [FILE.saveKey]: text({ 'f085.col': '100' }) }), a = await open(s), b = await open(s);
    if (newer) { b.store.setItem('f085.col', '900'); b.store.flush(); }
    const was = s.map.get(FILE.saveKey); s.stuck.add(FILE.saveKey);
    a.store.setItem('f085.col', '150'); assert.equal(a.store.flush(), false); a.store.check();
    assert.equal(a.store.elsewhere(), 'unsure'); assert.deepEqual(a.told, ['unsure']); assert.equal(s.map.get(FILE.saveKey), was); assert.equal(a.store.getItem('f085.col'), '150');
    s.stuck.clear(); assert.equal(a.store.flush(), !newer); assert.deepEqual(a.told, newer ? ['unsure', 'tab'] : ['unsure']);
    assert.equal((await open(s)).store.getItem('f085.col'), newer ? '900' : '150');
  }
});
