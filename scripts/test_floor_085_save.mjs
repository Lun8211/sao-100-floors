// 第 85 層存檔，以及和第 24 層共用的 floor-save.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { openSave as open24, saveKey as key24 } from '../docs/demos/floor-024/save.js';
import { bufferSave } from '../docs/shared/aincrad-save/floor-save.js';
import { STORAGE_NOTICE } from '../docs/shared/aincrad-save/notices.js';
import { FILE, KEYS, NOTICE, openFloorSave, loadExp, saveExp } from '../docs/demos/floor-085/save.js';
import { SavePanel } from '../docs/demos/floor-085/save-panel.js';
import { Quest, SAVE_KEY, SIDE_KEY } from '../docs/demos/floor-085/quest.js';
import { createBag, BAG_KEY } from '../docs/demos/floor-085/drops.js';
import { createWallet, COL_KEY, SHOP_KEY, LOCK_KEY } from '../docs/demos/floor-085/shop.js';
import { TOOLS_KEY } from '../docs/demos/floor-085/tools.js';

const box = (start = {}) => {
  const map = new Map(Object.entries(start));
  return { map, full: false, writes: 0, stuck: '', get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null,
    getItem(k) { if (k === this.stuck) throw new Error('暫時讀不到'); return map.get(k) ?? null; },
    setItem(k, v) { if (this.full) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); this.writes++; map.set(k, String(v)); }, removeItem: (k) => map.delete(k) };
};
const now = () => new Date('2026-01-02T03:04:05Z');
const timers = () => { const list = []; return { setTimeout(f, ms) { list.push([f, ms]); return list.length; }, run() { for (const [f] of list.splice(0)) f(); }, list }; };
const open = async (storage, o = {}) => { const told = [], clock = timers(); const store = await openFloorSave({ storage, now, notify: (t) => told.push(t), timers: clock, ...o }); return { store, told, clock }; };
const stored = (s) => JSON.parse(s.getItem(FILE.saveKey)).data;

test('第 24 層：既有存檔照樣讀得到，寫出的文字格式一字不差', async () => {
  const old = '{"format":"floor-024-save","version":1,"floor":24,"savedAt":"2025-12-01T00:00:00.000Z","data":{"floor-024:hero":"asuna","floor-024.bells":"7"}}';
  const s = box({ [key24]: old }), save = await open24({ storage: s, now });
  assert.equal(key24, 'floor-024:save'); assert.equal(save.getItem('floor-024:hero'), 'asuna'); assert.equal(save.exportText(), old); assert.equal(s.writes, 0);
  save.setItem('floor-024:hero', 'kirito');
  assert.equal(s.getItem(key24), old.replace('asuna', 'kirito').replace('2025-12-01T00:00:00.000Z', '2026-01-02T03:04:05.000Z'));
  // 第 24 層維持原本的行為：兩個分頁時最後寫入的為準，散落的舊鍵每次都收進來
  const other = await open24({ storage: s, now }); save.setItem('floor-024:a', '1'); other.setItem('floor-024:b', '2');
  assert.equal(JSON.parse(s.getItem(key24)).data['floor-024:a'], undefined);
  s.setItem('floor-024:hero', 'yuuki'); assert.equal((await open24({ storage: s })).getItem('floor-024:hero'), 'yuuki');
});

test('名稱與各模組原本使用的鍵一致', () => {
  assert.deepEqual([KEYS.quest, KEYS.side, KEYS.bag, KEYS.col, KEYS.shop, KEYS.lock, KEYS.tools], [SAVE_KEY, SIDE_KEY, BAG_KEY, COL_KEY, SHOP_KEY, LOCK_KEY, TOOLS_KEY]);
});

test('改版前的 f085.* 進度會搬進存檔，任務、背包、Col 都還在', async () => {
  const q = new Quest(null); q.set('flag_f085_route_taken'); q.advance();
  const s = box({ [KEYS.quest]: JSON.stringify(q.s), [KEYS.bag]: '{"wet_leaf":3}', [KEYS.col]: '99', [KEYS.mute]: '1', 'floor-024:save': 'x' });
  const { store } = await open(s);
  assert.deepEqual([...s.map.keys()].sort(), ['floor-024:save', 'floor-085:save']);
  assert.equal(new Quest(store).s.step, 1); assert.equal(createBag(store).count('wet_leaf'), 3); assert.equal(createWallet(store).col(), 99); assert.equal(store.getItem(KEYS.mute), '1');
  // 之後再出現的舊鍵（還開著的舊版分頁）不會蓋掉存檔
  s.setItem(KEYS.col, '5'); assert.equal(createWallet((await open(s)).store).col(), 99);
});

test('經驗值、主角、日夜重開後還在；經驗值壞掉時從 0 開始', async () => {
  const s = box(), a = await open(s);
  assert.equal(loadExp(a.store), 0); saveExp(a.store, 1234); a.store.setItem(KEYS.hero, 'asuna'); a.store.setItem(KEYS.night, '1'); assert.equal(a.store.flush(), true);
  const b = await open(s); assert.equal(loadExp(b.store), 1234); assert.equal(b.store.getItem(KEYS.hero), 'asuna'); assert.equal(b.store.getItem(KEYS.night), '1');
  for (const bad of ['{"exp":-1}', '{"exp":"9"}', 'null', '{']) { b.store.setItem(KEYS.growth, bad); assert.equal(loadExp(b.store), 0); }
});

test('同時變動的項目一次寫入', async () => {
  const s = box(), { store, clock } = await open(s);
  createWallet(store).add(-20); createBag(store).add('wet_leaf', 1); assert.equal(s.writes, 0);
  clock.run(); assert.equal(s.writes, 1); assert.equal(stored(s)[KEYS.col], '1600'); assert.ok(stored(s)[KEYS.bag]);
});

test('Boss 戰中不寫入進度；戰前的變動、設定與主角照存；結束後一起寫入', async () => {
  let boss = false; const s = box(), { store, clock } = await open(s, { hold: () => boss });
  store.setItem(KEYS.col, '1'); boss = true; store.setItem(KEYS.col, '2'); store.setItem(KEYS.night, '1'); saveExp(store, 50);
  assert.equal(store.flush(), false); assert.equal(stored(s)[KEYS.col], '1'); assert.equal(stored(s)[KEYS.night], '1'); assert.equal(stored(s)[KEYS.growth], undefined);
  assert.equal(store.getItem(KEYS.col), '2', '遊戲讀到的是最新值'); clock.run(); assert.equal(stored(s)[KEYS.col], '1');
  boss = false; store.setItem(KEYS.quest, '{"v":1}'); clock.run();
  assert.equal(stored(s)[KEYS.col], '2'); assert.equal(loadExp((await open(s)).store), 50); assert.equal(stored(s)[KEYS.quest], '{"v":1}');
});

test('不能使用儲存（私密模式）：遊戲照玩，只提示一次', async () => {
  const no = () => { throw new Error('SecurityError'); }, { store, told, clock } = await open({ length: 0, key: no, getItem: no, setItem: no, removeItem: no });
  const w = createWallet(store); w.add(5); clock.run(); w.add(5); clock.run(); store.flush();
  assert.equal(store.getItem(KEYS.col), '1630'); assert.deepEqual(told, [NOTICE.blocked]); assert.ok(store.problem().startsWith(STORAGE_NOTICE.zh)); assert.match(store.problem(), /重新整理/);
});

test('空間不足：進度留在記憶體，有空間後自動補存', async () => {
  const s = box(), { store, told, clock } = await open(s); s.full = true;
  store.setItem(KEYS.col, '7'); clock.run(); store.flush(); assert.deepEqual(told, [NOTICE.full]); assert.equal(store.info().savedAt, null);
  s.full = false; clock.run(); assert.equal(stored(s)[KEYS.col], '7'); assert.equal(store.problem(), '');
  // 搬舊鍵時就已經滿了：舊進度仍讀得到，之後補存
  const t = box({ [KEYS.col]: '42' }); t.full = true; const b = await open(t); assert.equal(b.store.getItem(KEYS.col), '42');
  t.full = false; b.store.setItem(KEYS.night, '1'); b.store.flush(); assert.equal(stored(t)[KEYS.col], '42');
});

test('存檔毀損或來自較新版本：原文不動並留一份，重新開始後才寫入', async () => {
  for (const bad of ['{x', '{"format":"floor-085-save","version":2,"data":{}}', '{"format":"floor-024-save","version":1,"data":{}}']) {
    const s = box({ [FILE.saveKey]: bad }), { store, told, clock } = await open(s);
    // 毀損與較新版本說的是不同的事；較新版本不叫人重新開始，以免蓋掉
    const newer = bad.includes('"version":2'); assert.match(store.problem(), newer ? /較新的版本.*重新整理/ : /毀損.*重新開始/); assert.ok(!/舊存檔/.test(store.problem()) && !(newer && /重新開始/.test(store.problem())));
    store.setItem(KEYS.col, '3'); clock.run();
    assert.equal(s.getItem(FILE.saveKey), bad); assert.equal(s.getItem(FILE.saveKey + '.damaged'), bad); assert.deepEqual(told, [newer ? NOTICE.newer : NOTICE.damaged]);
    assert.deepEqual(store.reset(), { ok: true }); assert.deepEqual(stored(s), {}); assert.equal(s.getItem(FILE.saveKey + '.damaged'), bad);
  }
});

test('單一項目壞掉：該項從頭開始，原文留在存檔裡', async () => {
  const s = box({ [KEYS.quest]: '{broken', [KEYS.bag]: '{"wet_leaf":2}' }), { store } = await open(s);
  const q = new Quest(store); assert.equal(q.s.step, 0); q.save(); store.flush();
  assert.equal(stored(s)[KEYS.quest + '.damaged'], '{broken'); assert.equal(createBag(store).count('wet_leaf'), 2);
});

test('格式讀得懂、內容不合理的項目也留一份原文；正常的不留', async () => {
  const bad = { [KEYS.growth]: 'null', [KEYS.bag]: '[]', [KEYS.col]: '-5', [KEYS.discovered]: '{}', [KEYS.side]: '{"version":1,"quests":[]}' };
  const a = await open(box(bad)); a.store.flush();
  for (const [k, text] of Object.entries(bad)) assert.equal(a.store.getItem(k + '.damaged'), text, k);
  for (const text of ['{"v":1,"exp":-1}', '{"exp":"9"}']) assert.equal((await open(box({ [KEYS.growth]: text }))).store.getItem(KEYS.growth + '.damaged'), text);
  const { store } = await open(box()), q = new Quest(store); q.save(); createBag(store).add('wet_leaf', 1); createWallet(store).add(1); saveExp(store, 5); await q.log.accept(85, 'one-white-stroke'); store.flush();
  const good = await open(box(Object.fromEntries(Object.values(KEYS).filter((k) => store.getItem(k) !== null).map((k) => [k, store.getItem(k)]))));
  assert.deepEqual(Object.values(KEYS).filter((k) => good.store.getItem(k + '.damaged') !== null), []);
});

test('兩個分頁：先有別的分頁存檔後，舊分頁停止寫入並提示，不會蓋掉新進度', async () => {
  const s = box(), a = await open(s), b = await open(s);
  b.store.setItem(KEYS.col, '500'); b.clock.run();
  a.store.check(); assert.deepEqual(a.told, [NOTICE.tab]);
  a.store.setItem(KEYS.col, '1'); a.clock.run(); a.store.flush(); assert.equal(stored(s)[KEYS.col], '500'); assert.equal(a.told.length, 1);
  b.store.check(); assert.deepEqual(b.told, []); b.store.setItem(KEYS.col, '600'); b.clock.run(); assert.equal(stored(s)[KEYS.col], '600');
  assert.equal((await open(s)).store.getItem(KEYS.col), '600');
});

test('存檔分頁：匯出可在別處匯入；匯入錯誤的文字不影響進度；重新開始要按兩次並保留設定', async () => {
  const s = box(), a = await open(s); a.store.setItem(KEYS.col, '77'); a.store.setItem(KEYS.night, '1');
  let loads = 0; const p = new SavePanel(a.store, { reload: () => loads++ });
  p.act('export', ''); const text = p.text; assert.match(p.html(), /77/);
  p.act('import', '{"format":"floor-024-save","version":1,"data":{}}'); assert.match(p.note, /不是第 85 層/); assert.equal(loads, 0); assert.equal(a.store.getItem(KEYS.col), '77');
  const t = box(), b = await open(t), q = new SavePanel(b.store, { reload: () => loads++ }); q.act('import', text); assert.equal(loads, 1); assert.equal(stored(t)[KEYS.col], '77');
  b.store.setItem(KEYS.col, '1'); b.store.flush(); assert.equal(stored(t)[KEYS.col], '77', '匯入後舊畫面不再寫入');
  p.act('reset', ''); assert.equal(stored(s)[KEYS.col], '77'); p.act('reset', ''); assert.equal(loads, 2); assert.deepEqual(stored(s), { [KEYS.night]: '1' });
});

test('bufferSave：直接接在第 24 層的存檔前面也能用', async () => {
  const s = box(), clock = timers(), store = bufferSave(await open24({ storage: s, now }), { timers: clock });
  store.setItem('floor-024:hero', 'asuna'); clock.run(); assert.equal((await open24({ storage: s })).getItem('floor-024:hero'), 'asuna');
});

test('第一次搬舊鍵時背包暫時讀不到：只切換日夜也不會建立存檔；提示重新整理，匯出說明不完整；重開後背包還在', async () => {
  const s = box({ [KEYS.bag]: '{"wet_leaf":3}', [KEYS.col]: '99' }); s.stuck = KEYS.bag;
  const { store, told, clock } = await open(s); assert.match(store.problem(), /讀不到.*重新整理/, '一開始就說');
  store.setItem(KEYS.night, '1'); clock.run(); assert.equal(s.writes, 0); assert.deepEqual(told, [NOTICE.unread]); assert.match(NOTICE.unread, /重新整理/);
  const p = new SavePanel(store, { reload: () => assert.fail('不該重新載入') }); p.act('export', ''); assert.match(p.note, /不完整/); assert.equal(JSON.parse(p.text).data[KEYS.night], '1');
  s.stuck = ''; assert.equal(createBag((await open(s)).store).count('wet_leaf'), 3); assert.equal(stored(s)[KEYS.col], '99');
});

test('存檔本身暫時讀不到：請玩家重新整理，匯出說明不完整', async () => {
  const a = box(), first = await open(a); first.store.setItem(KEYS.col, '500'); first.store.flush(); const was = a.getItem(FILE.saveKey); a.stuck = FILE.saveKey;
  const { store, clock } = await open(a); store.setItem(KEYS.col, '1'); clock.run(); assert.match(store.problem(), /重新整理/); assert.match(NOTICE.blocked, /重新整理/);
  const p = new SavePanel(store); p.act('export', ''); assert.match(p.note, /不完整/); a.stuck = ''; assert.equal(a.getItem(FILE.saveKey), was);
});

test('第 24 層：搬舊鍵時一個讀不到或空間不足，這段期間的進度與舊進度都不會互相蓋掉', async () => {
  const old = { 'floor-024:bag': 'old bag', 'floor-024:wallet': '100' }, s = box(old); s.stuck = 'floor-024:bag';
  const save = await open24({ storage: s, now }); assert.equal(save.getItem('floor-024:wallet'), '100'); assert.throws(() => save.getItem('floor-024:bag'));
  assert.throws(() => save.setItem('floor-024:wallet', '1')); assert.deepEqual(Object.fromEntries(s.map), old);
  s.stuck = ''; assert.equal((await open24({ storage: s, now })).getItem('floor-024:bag'), 'old bag');
  const t = box(old); t.full = true; const b = await open24({ storage: t, now }); assert.equal(b.getItem('floor-024:wallet'), '100');
  t.full = false; b.setItem('floor-024:wallet', '150'); assert.equal((await open24({ storage: t, now })).getItem('floor-024:wallet'), '150');
});

test('別的分頁有較新的進度時，匯入與重新開始都先再問一次；沒有時匯入照舊一次完成', async () => {
  for (const kind of ['import', 'reset']) {
    const s = box(), a = await open(s), b = await open(s); let loads = 0; const p = new SavePanel(a.store, { reload: () => loads++ }), text = a.store.exportText();
    if (kind === 'reset') { p.act(kind, text); assert.match(p.note, /再按一次/); assert.doesNotMatch(p.note, /另一個分頁/); }
    b.store.setItem(KEYS.col, '500'); b.store.flush();
    p.act(kind, text); assert.match(p.note, /另一個分頁.*較新.*再按一次/); assert.equal(loads, 0); assert.equal(stored(s)[KEYS.col], '500'); assert.match(p.html(), kind === 'import' ? /確定匯入/ : /確定重新開始/);
    p.act(kind === 'import' ? 'export' : 'import', text); assert.equal(loads, 0, '改按別的，不算確認'); p.act(kind, text); assert.equal(loads, 0);
    p.act(kind, text); assert.equal(loads, 1); assert.deepEqual(stored(s), {});
  }
});

test('匯入與重新開始前比對讀不到存檔：先說明無法確認並再問一次，原檔保留；讀得到以後照實說明', async () => {
  for (const kind of ['import', 'reset']) {
    const s = box(), a = await open(s), b = await open(s); let loads = 0; const p = new SavePanel(a.store, { reload: () => loads++ }), text = a.store.exportText();
    b.store.setItem(KEYS.col, '900'); b.store.flush(); s.stuck = FILE.saveKey;
    p.act(kind, text); assert.match(p.note, /無法確認.*重新整理.*再按一次/); assert.equal(loads, 0); s.stuck = ''; assert.equal(stored(s)[KEYS.col], '900');
    p.act(kind, text); assert.match(p.note, /另一個分頁.*較新/, '讀得到了，改說另一個分頁較新，再問一次'); assert.equal(loads, 0); assert.equal(stored(s)[KEYS.col], '900');
  }
  const s = box(), a = await open(s); a.store.setItem(KEYS.col, '100'); a.store.flush(); s.stuck = FILE.saveKey; a.store.setItem(KEYS.col, '150'); a.clock.run();
  assert.deepEqual(a.told, [NOTICE.unsure]); assert.match(a.store.problem(), /重新整理/); s.stuck = ''; a.clock.run(); assert.equal(stored(s)[KEYS.col], '150'); assert.equal(a.store.problem(), '');
});

test('本層寫入的名稱都以 f085. 開頭', () => { for (const name of Object.values(KEYS)) assert.ok(name.startsWith('f085.'), name); });
