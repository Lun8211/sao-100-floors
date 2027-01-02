// AI-assisted（Claude Code），經 jeffery0103 校閱。
// 在 repo 根目錄執行：node --test docs/shared/aincrad-save/tests/*.test.mjs（Node 18+，不需安裝套件）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  openSave, memoryAdapter as tempAdapter, inspect, validate, hasKeyItem, itemsByTab, createDefault, hpMax, entryLevel, idbAdapter,
  LEGACY_KEY, SLOT, EXPORT_KEY, MAX_IMPORT_BYTES, isUnlocked, devFromURL, localStorageAdapter, LEGACY_NOTICE, STORAGE_NOTICE,
  resumePoint,
} from '../save.js';
import { hpMax as statsHpMax } from '../../stats/stats-core.js';
import * as SAVE from '../save.js';

const FIXTURE = readFileSync(new URL('./fixtures/aincrad-save-mixed-floors.json', import.meta.url), 'utf8');
const FLUTE = 'item-f021-soran-heirloom-flute';

// 模擬 IndexedDB 那種關掉頁面還在的主檔（durable）；測真正的 memoryAdapter 時用 tempAdapter
const memoryAdapter = (map) => ({ ...tempAdapter(map), durable: true });
const fakeLocalStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const session = (floor, { raw, legacy = null, ...rest } = {}) => {
  const adapter = memoryAdapter(new Map(raw == null ? [] : [[SLOT, raw]]));
  return { adapter, s: openSave({ floor, adapter, legacy, channel: null, dev: false, ...rest }) };
};
const stored = (adapter) => JSON.parse(adapter.map.get(SLOT));
// 被拒絕的寫入回傳 { ok: false, status: 'rejected', reason }，不丟例外
const rejected = async (p, re) => {
  const r = await p;
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.match(r.reason, re);
};
// 回呼裡的 assert 失敗會被 patch 轉成 rejected，一定要在外面確認 ok
const okPatch = async (s, fn) => {
  const r = await s.patch(fn);
  assert.equal(r.ok, true, r.reason);
  return r;
};

// 只比較「這次允許不同」以外的路徑
function diffPaths(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const isO = (v) => v && typeof v === 'object';
  if (!isO(a) || !isO(b) || Array.isArray(a) !== Array.isArray(b)) return [path];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) => diffPaths(a[k], b[k], path ? `${path}.${k}` : k));
}

// 第 32 層既有的 v1.0 驗證器：寫出來的存檔要能被它接受（v1.1 欄位全是選填）
const f032 = await import('../../../demos/floor-032/save-schema.js');
const upstreamValid = (doc) => f032.validateSave(doc);

test('F80 寫兩個旗標：只有允許的路徑改變，其他層資料全數保留', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  const r = await s.patch((w) => {
    w.setFlag('flag_f080_caravan_song_heard', true);
    w.setFlag('flag_f080_keepsake_identified', true);
  });
  assert.equal(r.ok, true);
  const after = stored(adapter);
  const changed = diffPaths(JSON.parse(FIXTURE), after).sort();
  assert.deepEqual(changed, [
    'key_items', 'save_meta', 'saved_at_iso',
    'world_flags.flag_f080_caravan_song_heard', 'world_flags.flag_f080_keepsake_identified',
  ]);
  assert.equal(after.inventory.items[1].x_test, 1, '不認得的物品欄位保留');
  assert.equal(after.world_flags.flag_f080_future_x, 'kept-as-is', '本層不認得的本層旗標保留');
  assert.equal(after.world_flags.flag_f080_roster_name, '', '空字串不被當成沒有');
  upstreamValid(after);
});

test('不能寫別層旗標，失敗時一個位元組都不寫', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await rejected(s.patch((w) => w.setFlag('flag_f021_soran_tune_heard', false)), /may only write flag_f080_/);
  await rejected(s.patch((w) => w.setFlag('flag_f080_bad', null)), /flag value/);
  await rejected(s.patch((w) => w.setFlag('flag_f80_short', true)), /flag_fNNN/);
  assert.equal(adapter.map.get(SLOT), FIXTURE);
});

test('沒有存檔時才建新檔，玩家欄位用該幕下限的佔位值', async () => {
  const legacy = fakeLocalStorage({ sao_player_id: 'ASUNA_FAN' });
  const { adapter, s } = session(80, { legacy });
  assert.equal((await s.load()).status, 'empty');
  const r = await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
  assert.equal(r.created, true);
  const d = stored(adapter);
  assert.equal(d.player.handle, 'ASUNA_FAN');
  assert.equal(d.player.level, 94);
  assert.equal(d.player.hp_max, hpMax(94));
  assert.equal(d.save_meta.placeholder_player, true);
  assert.deepEqual(d.progression.unlocked_floors, [1], '新建存檔只開放第 1 層');
  assert.equal(JSON.parse(legacy.getItem(LEGACY_KEY)).save_meta.rev, 1, '過渡期鏡像到舊鍵');
  upstreamValid(d);
  assert.equal(entryLevel(1), 1);
  assert.equal(entryLevel(21), 34);
  assert.equal(entryLevel(94), 106);
});

test('關鍵物品：獨立儲存、不重複、不能賣不能丟，只有劇情能移除', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  const moved = await s.patch((w) => {
    assert.equal(w.hasKeyItem(FLUTE), true, '過渡期：放在 items 也算有');
    assert.equal(w.addKeyItem({ item_id: FLUTE, name_zh: '家傳笛子', name_en: 'Heirloom Flute' }), true);
    assert.equal(w.addKeyItem({ item_id: FLUTE }), false, '已有就不加');
  });
  assert.equal(moved.ok, true, moved.reason);
  let d = stored(adapter);
  assert.equal(d.key_items.length, 1);
  assert.equal(d.inventory.items.some((it) => it.item_id === FLUTE), false, '從 items 搬到 key_items');
  assert.deepEqual(Object.keys(itemsByTab(d)).sort(), ['consumable', 'crystals', 'equipment', 'key', 'material', 'uncategorized']);

  await rejected(s.patch((w) => w.removeItem(FLUTE)), /cannot be sold, dropped or destroyed/);
  await rejected(s.patch((w) => w.addItem(FLUTE)), /key item/);
  await rejected(s.patch((w) => w.removeKeyItem(FLUTE)), /story reason/);

  const { adapter: a94, s: s94 } = session(94, { raw: adapter.map.get(SLOT) });
  await s94.patch((w) => w.removeKeyItem(FLUTE, { reason: 'quest-f094-handover' }));
  d = stored(a94);
  assert.equal(hasKeyItem(d, FLUTE), false);
  assert.equal(d.save_meta.key_item_log[0].by, 'f094');
  await s94.patch((w) => w.addKeyItem({ item_id: FLUTE }));
  assert.equal(hasKeyItem(stored(a94), FLUTE), true, '劇情可以再交還');
});

test('一般物品：疊加、扣除、分類', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  const r = await s.patch((w) => {
    w.addItem('potion-basic', 2, { category: 'consumable' });
    w.addItem('ore-f080-cloudsteel', 4, { category: 'material' });
    w.addItem('blade-f080-test', 1, { category: 'equipment', durability: 300 });
    assert.equal(w.removeItem('potion-basic', 4), true);
    assert.equal(w.removeItem('potion-basic', 9), false, '不夠就不扣');
  });
  assert.equal(r.ok, true, r.reason);
  const tabs = itemsByTab(stored(adapter));
  // 原本的 potion-basic 沒標記也沒分類（可能是舊劇情物品）：新發的另開一筆，扣除時先扣新的那筆
  assert.equal(tabs.consumable.length, 0);
  const potion = tabs.uncategorized.find((it) => it.item_id === 'potion-basic');
  assert.equal(potion.qty, 1);
  assert.equal('category' in potion, false, '舊資料不補分類');
  assert.equal(tabs.material[0].qty, 4);
  assert.equal(tabs.equipment[0].durability, 300);
  assert.equal(tabs.uncategorized.length, 3, '舊物品沒有分類就放未分類');
  await rejected(s.patch((w) => w.addItem('x', 1, { category: 'key' })), /category/);
});

test('單向匯入：共用存檔建立後，舊鍵比較新也不回讀，關鍵物品和別層資料不會被舊寫法蓋掉', async () => {
  const legacy = fakeLocalStorage();
  const { adapter, s } = session(24, { raw: FIXTURE, legacy });
  await s.patch((w) => {
    w.addKeyItem({ item_id: 'item-f024-river-seal' });
    w.setFlag('flag_f024_ferry_fixed', true);
  });
  // 模擬還沒改用模組的寫法：拿舊快照（沒有 key_items）整份寫回舊鍵，時間較新
  const stale = JSON.parse(FIXTURE);
  stale.player.level = 31;
  stale.world_flags.flag_f015_new = true;
  stale.saved_at_iso = new Date(Date.now() + 1000).toISOString();
  legacy.setItem(LEGACY_KEY, JSON.stringify(stale));

  const d = (await s.load()).doc;
  assert.equal(d.key_items.some((k) => k.item_id === 'item-f024-river-seal'), true, '關鍵物品還在');
  assert.equal(d.world_flags.flag_f024_ferry_fixed, true);
  assert.equal(d.world_flags.flag_f015_new, undefined, '不從舊鍵回讀');
  assert.notEqual(d.player.level, 31);
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_bell', true))).ok, true);
  assert.equal(stored(adapter).key_items.some((k) => k.item_id === 'item-f024-river-seal'), true, '主檔照常寫入');
  assert.equal(legacy.getItem(LEGACY_KEY), JSON.stringify(stale), '別的樓層寫過的舊鍵不蓋掉');
  upstreamValid(stored(adapter));
});

test('舊鍵遷移：共用存檔是空的就匯入，舊鍵不刪', async () => {
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const { adapter, s } = session(21, { legacy });
  const r = await s.load();
  assert.equal(r.status, 'ok');
  await s.patch((w) => w.setFlag('flag_f021_soran_tune_heard', true));
  const d = stored(adapter);
  assert.equal(d.save_meta.migrated_from, `localStorage:${LEGACY_KEY}`);
  assert.equal(d.floor015_world.weaponId, 'falchion');
  assert.ok(legacy.getItem(LEGACY_KEY));
});

test('損壞的存檔：不覆寫，玩家確認後才移到隔離區重來', async () => {
  for (const raw of ['{not json', '{"schema_version":"1.0","player":{}}', '{"flags":{},"quest":0}']) {
    const { adapter, s } = session(80, { raw });
    assert.equal((await s.load()).status, 'unusable');
    const r = await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
    assert.equal(r.ok, false);
    assert.equal(adapter.map.get(SLOT), raw, '原樣不動');
    assert.equal((await s.replace(null)).ok, false, '沒有玩家確認不重來');
    assert.equal((await s.replace(null, { confirmed: true })).quarantined, true);
    assert.equal(inspect(adapter.map.get(SLOT)).status, 'ok');
    assert.equal([...adapter.map.values()].includes(raw), true, '舊內容留在隔離區');
  }
});

test('版本：較新的次版本照常寫並保留版本字串；較新的主版本只讀', async () => {
  const minor = JSON.stringify({ ...JSON.parse(FIXTURE), schema_version: '1.3', x_from_1_3: true });
  const a = session(80, { raw: minor });
  assert.equal((await a.s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true))).ok, true);
  assert.equal(stored(a.adapter).schema_version, '1.3');
  assert.equal(stored(a.adapter).x_from_1_3, true);

  const major = JSON.stringify({ ...JSON.parse(FIXTURE), schema_version: '2.0' });
  const b = session(80, { raw: major });
  assert.equal((await b.s.load()).status, 'readonly');
  assert.equal((await b.s.patch(() => {})).ok, false);
  assert.equal(b.adapter.map.get(SLOT), major);
});

test('唯讀 session（截圖、自動測試）永遠不寫', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE, readOnly: true });
  assert.equal((await s.patch((w) => w.setFlag('flag_f080_x', true))).ok, false);
  assert.equal(adapter.map.get(SLOT), FIXTURE);
});

test('預設新存檔本身就合格', () => {
  for (const f of [1, 21, 80, 94, 99]) {
    const d = createDefault(f);
    assert.equal(inspect(JSON.stringify(d)).status, 'ok');
    upstreamValid(d);
  }
});

test('第一次成功寫入後請求持久儲存，只問一次；唯讀和失敗不問', async () => {
  let calls = 0;
  const storage = { persist: async () => { calls++; return false; } };
  const { s } = session(80, { raw: FIXTURE, storage });
  await s.patch((w) => w.setFlag('flag_f080_caravan_song_heard', true));
  await s.patch((w) => w.setFlag('flag_f080_keepsake_identified', true));
  assert.equal(calls, 1, '被拒絕也不再問');
  const ro = session(80, { raw: FIXTURE, storage, readOnly: true });
  await ro.s.patch((w) => w.setFlag('flag_f080_x', true));
  const bad = session(80, { raw: '{oops', storage });
  await bad.s.patch((w) => w.setFlag('flag_f080_x', true));
  assert.equal(calls, 1);
  const none = session(80, { raw: FIXTURE, storage: {} });
  assert.equal((await none.s.patch((w) => w.setFlag('flag_f080_x', true))).ok, true, '不支援 persist 也照常寫');
});

test('exportFile 下載的內容就是存檔原文，可以原樣匯回', async () => {
  const clicked = [];
  const fakeDoc = { body: { appendChild() {} }, createElement: () => ({ click() { clicked.push({ href: this.href, download: this.download }); }, remove() {} }) };
  const blobs = new Map();
  const fakeURL = { createObjectURL: (b) => { const u = `blob:${blobs.size}`; blobs.set(u, b); return u; }, revokeObjectURL() {} };
  const { adapter, s } = session(80, { raw: FIXTURE });
  const r = await s.exportFile({ document: fakeDoc, URL: fakeURL, Blob });
  assert.equal(r.ok, true);
  assert.match(clicked[0].download, /^aincrad-save-\d{4}-\d{2}-\d{2}\.sao\.json$/);
  const text = await blobs.get(clicked[0].href).text();
  assert.equal(text, FIXTURE);

  const other = session(21, { raw: '{broken' });
  assert.equal((await other.s.replace(text, { confirmed: true })).quarantined, true);
  const back = stored(other.adapter);
  assert.ok(back.saved_at_iso > JSON.parse(FIXTURE).saved_at_iso, '匯入時換成現在的時間');
  delete back.save_meta.digest; // 摘要隨時間重算、識別碼每份主檔各自產生；這份舊存檔原本沒有 save_meta
  delete back.save_meta.save_id;
  assert.deepEqual(back.save_meta, {});
  delete back.save_meta;
  assert.deepEqual({ ...back, saved_at_iso: null }, { ...JSON.parse(FIXTURE), saved_at_iso: null }, '其餘內容原樣匯回');
  assert.equal((await session(80, {}).s.exportFile({ document: fakeDoc, URL: fakeURL, Blob })).ok, false, '沒有存檔就不下載');
  assert.ok(adapter);
});

test('樓層進度：打倒本層 Boss 寫 cleared_bosses 並解鎖下一層；isUnlocked 查詢', async () => {
  const { adapter, s } = session(21, { raw: FIXTURE });
  assert.equal(await s.isUnlocked(22), false);
  assert.equal(await s.isUnlocked(16), true, '在 unlocked_floors 裡');
  assert.equal(await s.isUnlocked(1), true, '第 1 層永遠開放');
  await s.patch((w) => w.clearBoss());
  const d = stored(adapter);
  assert.equal(d.progression.cleared_bosses.includes(21), true);
  assert.equal(d.progression.unlocked_floors.includes(22), true);
  assert.equal(isUnlocked(d, 22), true);
  assert.equal(isUnlocked({ progression: { unlocked_floors: [], cleared_bosses: [79] } }, 80), true, '打倒前一層 Boss 也算');
  assert.equal(isUnlocked(null, 2), false, '沒有存檔只開放第 1 層');
  const before = adapter.map.get(SLOT);
  await s.patch((w) => w.clearBoss());
  assert.equal(stored(adapter).progression.cleared_bosses.filter((n) => n === 21).length, 1, '不重複');
  assert.ok(before);
});

test('直接開網址跳層：進層不會解鎖，isUnlocked 仍為 false', async () => {
  const { adapter, s } = session(80, {});
  assert.equal(await s.isUnlocked(80), false, '沒有存檔');
  await s.patch((w) => { w.enterFloor(); w.setFlag('flag_f080_caravan_song_heard', true); });
  assert.equal(stored(adapter).progression.current_floor, 80);
  assert.equal(await s.isUnlocked(80), false, '建檔和 enterFloor 都不解鎖');
  const mid = session(22, { raw: FIXTURE });
  await mid.s.patch((w) => w.enterFloor());
  assert.equal(await mid.s.isUnlocked(22), false, '沒打第 21 層 Boss 就進第 22 層');
});

test('?dev=1：略過解鎖檢查，而且不寫存檔', async () => {
  assert.equal(devFromURL('?dev=1'), true);
  assert.equal(devFromURL('?dev=0&x=1'), false);
  assert.equal(devFromURL(''), false);
  const { adapter, s } = session(80, { raw: FIXTURE, dev: true });
  assert.equal(await s.isUnlocked(80), true);
  assert.equal((await s.patch((w) => w.clearBoss())).ok, false);
  assert.equal(adapter.map.get(SLOT), FIXTURE);
  const empty = session(80, { dev: true });
  await empty.s.patch((w) => w.setFlag('flag_f080_x', true));
  assert.equal(empty.adapter.map.size, 0, '開發模式不建立新存檔');
});

test('indestructible 只表示沒有耐久：消耗品照樣可以用掉、賣掉', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await s.patch((w) => w.addItem('item-f080-ration', 3, { category: 'consumable', indestructible: true }));
  await okPatch(s, (w) => { assert.equal(w.removeItem('item-f080-ration', 1), true, '用掉一個'); });
  await okPatch(s, (w) => { assert.equal(w.removeItem('item-f080-ration', 2), true, '賣掉剩下兩個'); });
  assert.equal(stored(adapter).inventory.items.some((it) => it.item_id === 'item-f080-ration'), false);
  await rejected(s.patch((w) => w.addItem('x', 1, { indestructible: 'yes' })), /indestructible/);
  upstreamValid(stored(adapter));
});

test('只有關鍵物品不能賣、丟或拿去合成：key_items[] 裡的，或舊資料在 items 裡標 key_item: true 的', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  await s.patch((w) => w.addKeyItem({ item_id: FLUTE }));
  await rejected(s.patch((w) => w.removeItem(FLUTE)), /key item/);
  await rejected(s.patch((w) => w.addItem('item-f080-sealed-letter', 1, { key_item: true })), /use addKeyItem/);
  const doc = JSON.parse(FIXTURE);
  doc.inventory.items.push({ item_id: 'item-f080-old-letter', qty: 1, key_item: true, indestructible: true });
  const legacy = session(80, { raw: JSON.stringify(doc) });
  await rejected(legacy.s.patch((w) => w.removeItem('item-f080-old-letter')), /key item/);
  assert.equal(stored(adapter).key_items.some((k) => k.item_id === FLUTE), true);
});

test('沒有 category 的舊物品放「未分類」，不猜', () => {
  const tabs = itemsByTab({ inventory: { items: [{ item_id: 'old-sword', qty: 1 }, { item_id: 'ore', qty: 3, category: 'material' }] } });
  assert.deepEqual(tabs.uncategorized.map((it) => it.item_id), ['old-sword']);
  assert.deepEqual(tabs.material.map((it) => it.item_id), ['ore']);
  assert.deepEqual(tabs.equipment, []);
});

test('匯入 .sao.json：要玩家確認；舊存檔進隔離區；壞檔、過大、主版本較新都不收', async () => {
  const file = (text, size) => ({ size: size ?? text.length, text: async () => text });
  const { adapter, s } = session(21, { raw: FIXTURE });
  const incoming = createDefault(5, 'IMPORTED');
  assert.equal((await s.importFile(file(JSON.stringify(incoming)))).ok, false, '沒確認不匯入');
  assert.equal(adapter.map.get(SLOT), FIXTURE);
  const r = await s.importFile(file(JSON.stringify(incoming)), { confirmed: true });
  assert.equal(r.ok, true);
  assert.equal(r.quarantined, true);
  assert.equal(stored(adapter).player.handle, 'IMPORTED');
  const q = [...adapter.map.keys()].find((k) => k.startsWith('quarantine-'));
  assert.equal(adapter.map.get(q), FIXTURE, '原本的存檔留在隔離區');
  const before = adapter.map.get(SLOT);
  assert.equal((await s.importFile(file('{oops'), { confirmed: true })).ok, false);
  assert.equal((await s.importFile(file('{}', MAX_IMPORT_BYTES + 1), { confirmed: true })).reason, 'too large');
  assert.equal((await s.importFile(file(JSON.stringify({ ...incoming, schema_version: '2.0' })), { confirmed: true })).ok, false);
  assert.equal(adapter.map.get(SLOT), before, '失敗的匯入不改存檔');
  const ro = session(21, { raw: FIXTURE, readOnly: true });
  assert.equal((await ro.s.importFile(file(JSON.stringify(incoming)), { confirmed: true })).ok, false, '唯讀不匯入');
});

test('備份提醒：記下匯出時的 rev，之後存檔有變就回報 changed_since_export，存檔本身不動', async () => {
  const fakeDoc = { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) };
  const fakeURL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
  const { adapter, s } = session(21, {});
  await s.patch((w) => w.clearBoss());
  assert.equal((await s.backupStatus()).changed_since_export, true, '從沒匯出過');
  const saved = adapter.map.get(SLOT);
  await s.exportFile({ document: fakeDoc, URL: fakeURL, Blob });
  assert.equal(adapter.map.get(SLOT), saved, '匯出不改存檔');
  const st = await s.backupStatus();
  assert.equal(st.changed_since_export, false);
  assert.equal(st.exported_rev, st.rev);
  assert.ok(adapter.map.has(EXPORT_KEY));
  await s.patch((w) => w.setFlag('flag_f021_x', true));
  assert.equal((await s.backupStatus()).changed_since_export, true);
  const ro = session(21, { raw: saved, readOnly: true });
  await ro.s.exportFile({ document: fakeDoc, URL: fakeURL, Blob });
  assert.equal(ro.adapter.map.has(EXPORT_KEY), false, '唯讀 session 匯出時不記錄');
});

test('第 84 層的 v1.0 存檔（f084_* 旗標）照樣讀得進來；模組只在寫入時檢查 flag_fNNN_ 命名', async () => {
  const raw = readFileSync(new URL('./fixtures/floor-084-v10-save.json', import.meta.url), 'utf8');
  assert.equal(inspect(raw).status, 'ok');
  const { adapter, s } = session(84, { raw });
  await rejected(s.patch((w) => w.setFlag('f084_story', 5)), /flag_fNNN/);
  assert.equal(adapter.map.get(SLOT), raw, '拒絕的寫入不改存檔');
  assert.equal((await s.patch((w) => w.setFlag('flag_f084_gate_open', true))).ok, true);
  const after = stored(adapter);
  assert.equal(after.world_flags.f084_story, 4, '既有鍵名照原樣保留');
  assert.equal(after.world_flags.flag_f084_gate_open, true);
  upstreamValid(after);
  const other = session(21, { raw });
  assert.equal((await other.s.patch((w) => w.setFlag('flag_f021_x', true))).ok, true, '別層寫入不受這些鍵名影響');
  assert.equal(stored(other.adapter).world_flags.f084_permadeath, false);
});

test('LEGACY_MIRROR 關掉（mirror: false）：不再寫回舊鍵；共用存檔是空的時仍匯入一次', async () => {
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const { adapter, s } = session(21, { legacy, mirror: false });
  await s.patch((w) => w.setFlag('flag_f021_x', true));
  assert.equal(stored(adapter).save_meta.migrated_from, `localStorage:${LEGACY_KEY}`);
  assert.equal(legacy.getItem(LEGACY_KEY), FIXTURE, '不鏡像');
});

test('localStorageAdapter：預設存在自己的鍵；不能拿舊鍵當主鍵', async () => {
  const ls = fakeLocalStorage();
  const s = openSave({ floor: 24, adapter: localStorageAdapter(ls), legacy: null, channel: null, dev: false });
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_x', true))).ok, true);
  assert.ok(ls.getItem('aincrad-save.main'));
  assert.equal(ls.getItem(LEGACY_KEY), null);
  assert.throws(() => localStorageAdapter(ls, LEGACY_KEY), /mirror-only/);
});

test('IndexedDB 開不了（私密瀏覽）：降級成記憶體並通知一次，遊戲照玩；fallback: readonly 則不寫', async () => {
  const brokenIDB = { open() { throw new Error('SecurityError'); } };
  const issues = [];
  const legacy = fakeLocalStorage({ [LEGACY_KEY]: FIXTURE });
  const a = openSave({ floor: 24, legacy, indexedDB: brokenIDB, channel: null, dev: false, onStorageIssue: (i) => issues.push(i) });
  const r = await a.patch((w) => w.setFlag('flag_f024_x', true));
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.equal((await a.load()).doc.world_flags.flag_f024_x, true);
  assert.equal((await a.load()).doc.save_meta.migrated_from, undefined, '沒有讀到過正式主檔：不讀舊鍵');
  assert.equal(legacy.getItem(LEGACY_KEY), FIXTURE, '也不鏡像');
  const st = await a.storageStatus();
  assert.equal(st.backend, 'memory');
  assert.equal(st.persistent, false);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].notice.zh.length > 0 && issues[0].notice.en.length > 0, true, '提示有中英文');
  const b = openSave({ floor: 24, legacy: null, indexedDB: undefined, channel: null, dev: false, fallback: 'readonly' });
  const rb = await b.patch((w) => w.setFlag('flag_f024_x', true));
  assert.equal(rb.ok, false);
  assert.equal(rb.status, 'readonly');
  assert.equal((await b.storageStatus()).backend, 'readonly');
  assert.throws(() => openSave({ floor: 24, adapter: memoryAdapter(), fallback: 'cloud' }), /fallback/);
});

test('寫入時空間不足：降級成記憶體，以讀到過的內容為基準，這次結果只在記憶體', async () => {
  const good = memoryAdapter(new Map([[SLOT, FIXTURE]]));
  let full = false;
  const flaky = {
    read: (k) => good.read(k),
    async update(fn, k) { if (full) throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' }); return good.update(fn, k); },
  };
  const issues = [];
  const s = openSave({ floor: 21, adapter: flaky, legacy: null, channel: null, dev: false, onStorageIssue: (i) => issues.push(i) });
  assert.equal((await s.patch((w) => w.setFlag('flag_f021_a', true))).ok, true);
  full = true;
  const r = await s.patch((w) => w.setFlag('flag_f021_b', true));
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  const d = (await s.load()).doc;
  assert.equal(d.world_flags.flag_f021_a, true, '原本的內容還在');
  assert.equal(d.world_flags.flag_f021_b, true);
  assert.equal(d.world_flags.flag_f021_soran_tune_heard, true);
  assert.equal(issues.length, 1);
  assert.match(issues[0].reason, /Quota/);
});

// 沒關的 BroadcastChannel 會讓測試程序停住。這個測試期間開的每個頻道（含模組自己開的），結束時都關掉，斷言失敗也一樣。
// 回傳依序開啟的頻道，closed 記錄有沒有被關過
const closeChannelsAfter = (t) => {
  const Real = globalThis.BroadcastChannel;
  const opened = [];
  globalThis.BroadcastChannel = class extends Real {
    closed = false;
    constructor(name) { super(name); opened.push(this); t.after(() => this.close()); }
    close() { this.closed = true; super.close(); }
  };
  t.after(() => { globalThis.BroadcastChannel = Real; });
  return opened;
};
test('close()：關掉模組自己開的 BroadcastChannel，之後的寫入不再廣播', async (t) => {
  const opened = closeChannelsAfter(t);
  const other = new BroadcastChannel('aincrad-save');
  const probe = new BroadcastChannel('aincrad-save');
  const s = openSave({ floor: 24, adapter: memoryAdapter(), legacy: null, dev: false });
  assert.equal(opened.length, 3, '模組開了自己的頻道');
  const own = opened[2];
  const seen = [];
  let check = () => {};
  other.onmessage = (e) => { seen.push(e.data); check(); };
  // 等到收滿 n 筆；5 秒內沒收到就失敗
  const arrived = (n) => new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`5 秒內沒收到第 ${n} 筆廣播`)), 5000);
    check = () => { if (seen.length >= n) { clearTimeout(timer); ok(); } };
    check();
  });

  assert.equal((await s.patch((w) => w.setFlag('flag_f024_x', true))).ok, true);
  await arrived(1);
  assert.equal(own.closed, false);
  s.close();
  assert.equal(own.closed, true, '模組關掉自己開的頻道，不只是放掉引用');
  assert.equal((await s.patch((w) => w.setFlag('flag_f024_y', true))).ok, true);
  // 訊息照送出的順序到達：收到收尾訊息時，前面若還有廣播一定已經收到
  probe.postMessage('end');
  await arrived(2);
  assert.equal(seen.length, 2);
  assert.equal(seen[1], 'end', '關閉後的寫入沒有廣播');
});

// ---------- 資料保全的邊界案例（審查時提出的重現案例） ----------
const sample = (handle = 'MAIN', rev = 7) => {
  const d = createDefault(24, handle);
  d.save_meta.rev = rev;
  d.key_items = [{ item_id: 'flute', qty: 1 }];
  d.world_flags.flag_f094_seen = true;
  return d;
};
const countingLegacy = (value) => ({
  key: value, reads: 0, writes: 0,
  getItem(k) { if (k === LEGACY_KEY) { this.reads++; return this.key; } return null; },
  setItem(k, v) { if (k === LEGACY_KEY) { this.writes++; this.key = v; } },
});
const mapOf = (d) => memoryAdapter(new Map([[SLOT, typeof d === 'string' ? d : JSON.stringify(d)]]));
const quiet = (adapter, opts = {}) => openSave({ floor: 24, adapter, dev: false, legacy: null, storage: null, channel: null, ...opts });
const markFlag = (s) => s.patch((w) => w.setFlag('flag_f024_mark', true));

test('主檔是空的、舊鍵存在但不能匯入（壞掉、版本太新、缺欄位）時不覆寫舊鍵', async () => {
  const cases = [
    ['json', '{invalid', 'unusable'],
    ['newer-major', JSON.stringify({ ...sample('FUTURE'), schema_version: '2.0' }), 'readonly'],
    ['invalid', JSON.stringify({ ...sample(), player: null }), 'unusable'],
  ];
  for (const [reason, raw, status] of cases) {
    const l = countingLegacy(raw);
    const a = memoryAdapter();
    const s = quiet(a, { legacy: l });
    const r = await s.load();
    assert.equal(r.status, status, reason);
    assert.equal(r.source, 'legacy');
    const p = await markFlag(s);
    assert.equal(p.ok, false, reason);
    assert.equal(p.status, status);
    assert.equal(l.key, raw, `${reason}：舊鍵原文一個位元組都沒變`);
    assert.equal(l.writes, 0);
    assert.equal(a.map.size, 0, '主檔也沒寫');
    // 玩家確認後才重新開始：舊鍵原文先存進隔離區，才被鏡像蓋掉
    const re = await s.replace(null, { confirmed: true });
    assert.equal(re.ok, true);
    assert.equal([...a.map.entries()].find(([k]) => k.startsWith('quarantine-legacy-'))?.[1], raw);
  }
});

test('主檔打不開時不當成沒有主檔，不讀舊鍵也不鏡像；跨 session 也一樣', async () => {
  const blocked = { open() { throw Object.assign(new Error('VersionError'), { name: 'VersionError' }); } };
  const stale = JSON.stringify(createDefault(15, 'STALE'));
  const l = countingLegacy(stale);
  const notes = [];
  const s = quiet(undefined, { legacy: l, indexedDB: blocked, onStorageIssue: (i) => notes.push(i) });
  const r = await s.load();
  assert.equal(r.status, 'unavailable');
  assert.equal(r.doc, null);
  const p = await markFlag(s);
  assert.equal(p.ok, true, '可以開臨時存檔繼續玩');
  assert.equal(p.persistent, false);
  assert.notEqual(p.doc.player.handle, 'STALE', '臨時存檔不是舊鍵的內容');
  assert.equal(l.reads, 0, '不讀舊鍵');
  assert.equal(l.writes, 0, '不鏡像');
  assert.equal(notes.length, 1);
  const again = quiet(undefined, { legacy: l, indexedDB: blocked });
  assert.equal((await again.load()).status, 'unavailable');
  assert.equal(l.reads, 0);
});

test('主檔確認是空的才匯入，而且 load() 當場寫成主檔，之後舊鍵怎麼變都不再讀', async () => {
  const a = memoryAdapter();
  const l = countingLegacy(JSON.stringify(sample('A')));
  const s = quiet(a, { legacy: l });
  assert.equal((await s.load()).doc.player.handle, 'A');
  assert.equal(stored(a).player.handle, 'A', 'load 完成遷移');
  const other = l.key = JSON.stringify(createDefault(15, 'B'));
  assert.equal((await s.load()).doc.player.handle, 'A');
  assert.equal(l.reads, 1, '讀取進度時不再看舊鍵');
  await muted(async () => assert.equal((await markFlag(s)).doc.player.handle, 'A'));
  assert.equal(l.key, other, '寫入前只比對，不拿來用，也不蓋掉');
});

test('dev／唯讀 session 看得到舊鍵內容，但不寫成主檔', async () => {
  const a = memoryAdapter();
  const l = countingLegacy(JSON.stringify(sample('A')));
  const s = quiet(a, { legacy: l, dev: true });
  assert.equal((await s.load()).doc.player.handle, 'A');
  assert.equal(a.map.size, 0);
});

test('讀到過主檔再降級：以那份內容為基準在本分頁繼續，不鏡像、不讀舊鍵', async () => {
  const good = mapOf(sample('KNOWN'));
  let down = false;
  const flaky = { read: (k) => (down ? Promise.reject(new Error('InvalidStateError')) : good.read(k)), update: (fn, k) => (down ? Promise.reject(new Error('InvalidStateError')) : good.update(fn, k)) };
  const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
  const s = quiet(flaky, { legacy: l });
  await s.load();
  down = true;
  const p = await markFlag(s);
  assert.equal(p.ok, true);
  assert.equal(p.persistent, false);
  assert.equal(p.doc.player.handle, 'KNOWN');
  assert.equal(hasKeyItem(p.doc, 'flute'), true);
  assert.equal(JSON.parse(l.key).player.handle, 'STALE', '降級後不鏡像');
  assert.equal(l.writes, 0);
  assert.equal(l.reads, 0);
});

test('Writer 寫出違反 save-schema 的內容一律拒絕，兩個鍵都不變', async () => {
  const bad = {
    equip: (w) => w.equip('boots', 42),
    enhance: (w) => w.addItem('hat', 1, { enhance_level: 16 }),
    durability: (w) => w.addItem('hat', 1, { durability: -1 }),
    slots: (w) => w.setPlayer({ skill_slots: 'bad' }),
    slotItem: (w) => w.setPlayer({ skill_slots: [{ skill_id: 'x', proficiency: 1001 }] }),
    guild: (w) => w.setPlayer({ guild_id: 123 }),
    keyLabel: (w) => w.addKeyItem({ item_id: 'z', name_zh: 42 }),
    crafted: (w) => w.addItem('hat', 1, { crafted_by: 7 }),
    world: (w) => w.setWorld([]),
  };
  for (const [name, cb] of Object.entries(bad)) {
    const a = mapOf(sample());
    const raw = await a.read();
    const l = countingLegacy(null);
    const seen = [];
    const s = quiet(a, { legacy: l, channel: { postMessage: (m) => seen.push(m) } });
    const r = await s.patch(cb);
    assert.equal(r.ok, false, name);
    assert.equal(r.status, 'rejected', name);
    assert.ok(r.reason, name);
    assert.equal(await a.read(), raw, `${name}：主鍵不變`);
    assert.equal(l.writes, 0, `${name}：不鏡像`);
    assert.equal(seen.length, 0, `${name}：不廣播`);
  }
});

test('看不懂的擴充欄位照樣保留；save_meta.rev 型別錯誤的存檔不能寫', async () => {
  const d = sample();
  d.custom_ext = { keep: true };
  d.inventory.items.push({ item_id: 'ore', qty: 1, x_note: 'keep' });
  const a = mapOf(d);
  const r = await quiet(a).patch((w) => w.setFlag('flag_f024_a', 1));
  assert.equal(r.ok, true);
  assert.deepEqual(stored(a).custom_ext, { keep: true });
  assert.equal(stored(a).inventory.items[0].x_note, 'keep');
  const bad = sample(); bad.save_meta.rev = '9';
  const b = mapOf(bad);
  const raw = await b.read();
  const s = quiet(b);
  assert.equal((await s.load()).status, 'unusable');
  assert.equal((await markFlag(s)).status, 'unusable');
  assert.equal(await b.read(), raw);
});

test('容器型別錯誤時回報 unusable，不丟例外、不降級、不寫入', async () => {
  const mutate = {
    'inventory.items': (d) => { d.inventory.items = {}; },
    key_items: (d) => { d.key_items = 'bad'; },
    schema_version: (d) => { d.schema_version = ['1.0']; },
    'player.skill_slots': (d) => { d.player.skill_slots = 'x'; },
  };
  for (const [name, m] of Object.entries(mutate)) {
    const d = sample(); m(d);
    const a = mapOf(d);
    const raw = await a.read();
    const notes = [];
    const s = quiet(a, { onStorageIssue: (i) => notes.push(i) });
    assert.equal((await s.load()).status, 'unusable', name);
    const p = await markFlag(s);
    assert.equal(p.ok, false, name);
    assert.equal(p.status, 'unusable', name);
    assert.equal(notes.length, 0, `${name}：不是儲存裝置的問題`);
    assert.equal((await s.storageStatus()).backend, 'custom');
    assert.equal(await a.read(), raw);
  }
});

test('交易沒有提交時，回呼不會再跑一次（提交失敗、前置失敗兩組）', async () => {
  for (const mode of ['after-callback', 'before-get']) {
    const a = mapOf(sample());
    const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
    let notes = 0, calls = 0;
    const seen = [];
    const fail = () => { throw Object.assign(new Error('AbortError'), { name: 'AbortError' }); };
    const adapter = {
      read: (k) => a.read(k),
      async update(fn) { if (mode === 'after-callback') fn(await a.read()); fail(); },
    };
    const s = quiet(adapter, { legacy: l, onStorageIssue: () => notes++, channel: { postMessage: (m) => seen.push(m) } });
    await s.load(); // 先讀過主檔，有可信基準
    const r = await s.patch((w) => { calls++; w.setFlag('flag_f024_count', calls); return calls; });
    assert.equal(calls, 1, mode);
    assert.equal(r.ok, true, mode);
    assert.equal(r.value, 1);
    assert.equal(r.persistent, false);
    assert.equal(r.doc.world_flags.flag_f024_count, 1);
    assert.equal(notes, 1, mode);
    assert.equal(seen.length, 0, '只存在記憶體的結果不廣播');
    assert.equal(hasKeyItem((await s.load()).doc, 'flute'), true);
    assert.equal(JSON.parse(await a.read()).world_flags.flag_f024_count, undefined, '正式主檔沒被改');
    assert.equal(l.reads, 0);
  }
});

test('fallback readonly 時交易失敗，回呼只跑一次，回報 readonly', async () => {
  const a = mapOf(sample());
  let calls = 0;
  const adapter = { read: (k) => a.read(k), async update(fn) { fn(await a.read()); throw new Error('QuotaExceededError'); } };
  const s = quiet(adapter, { fallback: 'readonly' });
  const r = await s.patch((w) => { calls++; w.setFlag('flag_f024_n', calls); });
  assert.equal(calls, 1);
  assert.equal(r.status, 'readonly');
});

test('重新開始、匯入的交易失敗時不降級，保留原主檔與正式後端並回報失敗，下一次 patch 照常寫進主檔', async () => {
  for (const mode of ['replace', 'import']) {
    const a = mapOf(sample('ORIGINAL'));
    const raw = await a.read();
    const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
    let notes = 0, fail = true;
    const adapter = {
      read: (k) => a.read(k),
      async update(fn, k) {
        if (fail) { fail = false; fn(await a.read()); throw new Error('AbortError'); }
        return a.update(fn, k);
      },
    };
    const s = quiet(adapter, { legacy: l, onStorageIssue: () => notes++ });
    const f = JSON.stringify(sample('IMPORT'));
    const r = mode === 'replace'
      ? await s.replace(f, { confirmed: true })
      : await s.importFile({ text: async () => f, size: f.length }, { confirmed: true });
    assert.equal(r.ok, false, mode);
    assert.equal(r.status, 'unavailable');
    assert.equal(notes, 0);
    assert.equal((await s.storageStatus()).backend, 'custom');
    assert.equal((await s.storageStatus()).persistent, true);
    assert.equal(await a.read(), raw, '原主檔沒變');
    assert.equal(JSON.parse(l.key).player.handle, 'STALE', '沒有鏡像');
    assert.equal((await s.load()).doc.player.handle, 'ORIGINAL', '仍從原主檔讀回原本進度');
    let p;
    await muted(async () => { p = await s.patch((w) => w.setFlag('flag_f024_after_fail', true)); });
    assert.equal(p.ok, true, mode);
    assert.equal(p.persistent, true, mode);
    assert.equal(p.backend, 'custom', mode);
    assert.equal(notes, 0, mode);
    assert.equal(JSON.parse(await a.read()).world_flags.flag_f024_after_fail, true, '下一次 patch 真的寫進正式主檔');
    assert.equal(JSON.parse(await a.read()).player.handle, 'ORIGINAL', '寫入的是原主檔不是失敗的匯入');
  }
});

test('exportJSON、backupStatus 讀取失敗時降級，不丟例外', async () => {
  for (const mode of ['exportJSON', 'backupStatus']) {
    let notes = 0;
    const fail = () => Promise.reject(new Error('InvalidStateError'));
    const s = quiet({ read: fail, update: fail }, { onStorageIssue: () => notes++ });
    const r = await s[mode]();
    if (mode === 'exportJSON') assert.equal(r, null);
    else { assert.equal(r.persistent, false); assert.equal(r.changed_since_export, false); }
    assert.equal(notes, 1);
  }
});

test('降級後匯入檔案只存在記憶體，回報 persistent: false，不推到舊鍵', async () => {
  const blocked = { open() { throw new Error('SecurityError'); } };
  const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
  const s = quiet(undefined, { legacy: l, indexedDB: blocked });
  const f = JSON.stringify(sample('IMPORT'));
  const r = await s.importFile({ text: async () => f, size: f.length }, { confirmed: true });
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.equal((await s.load()).doc.player.handle, 'IMPORT');
  await markFlag(s);
  assert.equal(JSON.parse(l.key).player.handle, 'STALE');
  assert.equal(l.reads, 0);
});

test('讀取全域 localStorage 會丟例外時，session 照樣建立、通知一次、可以繼續玩', async (t) => {
  closeChannelsAfter(t);
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Object.assign(new Error('denied'), { name: 'SecurityError' }); } });
  try {
    let notes = 0;
    const s = openSave({ floor: 24, dev: false, storage: null, indexedDB: { open() { throw new Error('SecurityError'); } }, onStorageIssue: () => notes++ });
    assert.equal((await s.load()).status, 'unavailable');
    assert.equal((await markFlag(s)).ok, true);
    assert.equal((await s.storageStatus()).backend, 'memory');
    assert.equal(notes, 1);
    s.close();
    // 只有舊鍵不能用、主檔已經存在時，主檔照常
    const t = openSave({ floor: 24, adapter: mapOf(sample()), dev: false, storage: null, channel: null });
    assert.equal((await markFlag(t)).persistent, true);
    // 主檔是空的：取 localStorage 被拒算「讀取例外」，不建立主檔，回報可顯示的提示
    const e = memoryAdapter();
    const u = openSave({ floor: 24, adapter: e, dev: false, storage: null, channel: null });
    const l = await u.load();
    assert.equal(l.reason, 'legacy-unreadable');
    assert.equal(l.notice, LEGACY_NOTICE);
    assert.equal((await markFlag(u)).reason, 'legacy-unreadable');
    assert.equal(e.map.size, 0);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved); else delete globalThis.localStorage;
  }
});

test('一般耗材、只有 indestructible、劇情物品、兩個標記都有、舊資料', async () => {
  const d = sample();
  d.inventory.items.push(
    { item_id: 'potion', qty: 2, category: 'consumable' },
    { item_id: 'unbreakable-whetstone', qty: 1, category: 'consumable', indestructible: true },
    { item_id: 'old-letter', qty: 1, key_item: true },
    { item_id: 'oath-ring', qty: 1, key_item: true, indestructible: true },
  );
  const a = mapOf(d);
  const s = quiet(a);
  assert.equal((await s.patch((w) => w.removeItem('potion'))).value, true, '一般耗材可以用掉');
  assert.equal((await s.patch((w) => w.removeItem('unbreakable-whetstone'))).value, true, 'indestructible 只管耐久');
  await rejected(s.patch((w) => w.removeItem('old-letter')), /key item/);
  await rejected(s.patch((w) => w.removeItem('oath-ring')), /key item/);
  await rejected(s.patch((w) => w.removeItem('flute')), /key item/);
});

test('非同步回呼被拒絕後，不會冒出未處理的拒絕', async () => {
  const unhandled = [];
  const h = (e) => unhandled.push(String(e));
  process.on('unhandledRejection', h);
  try {
    for (const cb of [
      async (w) => { await Promise.resolve(); w.setFlag('flag_f094_illegal', true); },
      async () => { await Promise.resolve(); throw new Error('late'); },
      async () => 1,
    ]) {
      const a = mapOf(sample());
      const raw = await a.read();
      const r = await quiet(a).patch(cb);
      assert.equal(r.status, 'rejected');
      assert.equal(await a.read(), raw);
    }
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(unhandled, []);
  } finally { process.off('unhandledRejection', h); }
});

test('extra 不能覆蓋 item_id、qty；數量要是正整數', async () => {
  const a = mapOf(sample());
  const raw = await a.read();
  const s = quiet(a);
  await rejected(s.patch((w) => w.addItem('pack', 1, { item_id: 'flute', qty: 900 })), /item_id/);
  await rejected(s.patch((w) => w.addItem('pack', 1, { qty: 900 })), /qty/);
  await rejected(s.patch((w) => w.addItem('pack', 1, { key_item: true })), /addKeyItem/);
  for (const q of [-1, 0, 1.5, '1']) await rejected(s.patch((w) => w.removeItem('ore', q)), /qty/);
  assert.equal(await a.read(), raw);
});

test('備份提醒比對內容，不只比對 rev（同 rev、重新開始、再匯出、失敗回滾）', async () => {
  const a = mapOf(sample());
  const s = quiet(a);
  const doc = { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } };
  const env = { document: doc, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class { constructor() {} } };
  await s.exportFile(env);
  assert.equal((await s.backupStatus()).changed_since_export, false);
  const other = sample('OTHER'); // 同樣是 rev 7
  assert.equal((await s.replace(JSON.stringify(other), { confirmed: true })).ok, true);
  assert.equal((await s.backupStatus()).changed_since_export, true, '同 rev 的另一份存檔要提醒');
  await s.exportFile(env);
  assert.equal((await s.backupStatus()).changed_since_export, false, '匯出現在這份後才取消提醒');
  await s.replace(null, { confirmed: true });
  assert.equal((await s.backupStatus()).changed_since_export, true, '重新開始後要提醒');
  // 匯出後一次失敗的寫入不改內容，也不改提醒狀態
  await s.exportFile(env);
  await s.patch((w) => w.setFlag('flag_f094_no', true));
  assert.equal((await s.backupStatus()).changed_since_export, false);
});

test('外部傳入的頻道：close() 不替呼叫方關閉，onChange 的取消函式由呼叫方保管', async () => {
  let calls = 0, closed = 0;
  const handlers = new Set();
  const ch = { postMessage() { calls++; }, close() { closed++; }, addEventListener: (_, h) => handlers.add(h), removeEventListener: (_, h) => handlers.delete(h) };
  const s = quiet(mapOf(sample()), { channel: ch });
  const off = s.onChange(() => {});
  await markFlag(s);
  s.close(); s.close();
  assert.equal(closed, 0);
  assert.equal((await markFlag(s)).ok, true);
  assert.equal(calls, 1, 'close 之後不再廣播');
  assert.equal(handlers.size, 1);
  off();
  assert.equal(handlers.size, 0);
});

test('錯誤訊息是空字串的儲存錯誤，和一般錯誤一樣降級：不標成已保存、不讀舊鍵、不鏡像、不廣播', async () => {
  for (const make of [() => new Error(''), () => new Error('offline'), () => ({}), () => undefined]) {
    const l = countingLegacy(JSON.stringify(createDefault(15, 'STALE')));
    let posts = 0, notes = 0;
    const s = quiet(undefined, {
      legacy: l, indexedDB: { open() { throw make(); } },
      channel: { postMessage: () => posts++ }, onStorageIssue: () => notes++,
    });
    const r = await s.load();
    assert.equal(r.status, 'unavailable');
    assert.equal(r.persistent, false);
    const st = await s.storageStatus();
    assert.equal(st.backend, 'memory');
    assert.equal(st.persistent, false);
    assert.ok(st.notice);
    const p = await markFlag(s);
    assert.equal(p.persistent, false);
    assert.deepEqual([l.reads, l.writes, posts, notes], [0, 0, 0, 1]);
  }
});

test('降級後的寫入不把舊快照鏡像回舊鍵：另一個分頁寫的新進度留在主檔和舊鍵', async () => {
  const a = mapOf(createDefault(24, 'FIRST'));
  const l = countingLegacy(await a.read());
  const first = quiet({ read: (k) => a.read(k), update: async () => { throw new Error('connection closed'); } }, { legacy: l });
  await first.load();
  const next = quiet(a, { legacy: l });
  await next.patch((w) => { w.addKeyItem({ item_id: 'flute' }); w.setPlayer({ handle: 'SECOND' }); });
  const r = await markFlag(first);
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
  assert.equal(r.doc.player.handle, 'FIRST', '只有 A 的記憶體是舊快照加上臨時變更');
  const main = JSON.parse(await a.read());
  assert.equal(main.player.handle, 'SECOND');
  assert.equal(hasKeyItem(main, 'flute'), true);
  assert.equal(JSON.parse(l.key).player.handle, 'SECOND', '舊鍵維持另一個分頁的版本');
  assert.equal(hasKeyItem(JSON.parse(l.key), 'flute'), true);
});

test('舊鍵讀取丟例外時不當成沒有：主檔是空的就不建立主檔、不鏡像，確認替換也回報失敗', async () => {
  for (const method of ['load', 'patch', 'replace']) {
    const a = memoryAdapter();
    const raw = JSON.stringify(sample('ONLY_SAVE'));
    let writes = 0;
    const legacy = {
      getItem(k) { if (k === LEGACY_KEY) throw Object.assign(new Error('read unavailable'), { name: 'SecurityError' }); return null; },
      setItem() { writes++; },
    };
    const s = quiet(a, { legacy });
    const l = await s.load();
    assert.equal(l.status, 'unavailable', method);
    assert.equal(l.reason, 'legacy-unreadable');
    assert.equal(l.source, 'legacy');
    if (method !== 'load') {
      const r = method === 'patch' ? await markFlag(s) : await s.replace(null, { confirmed: true });
      assert.equal(r.ok, false, method);
      assert.equal(r.status, 'unavailable');
      assert.equal(r.reason, 'legacy-unreadable');
    }
    assert.equal(a.map.size, 0, `${method}：沒有建立主檔`);
    assert.equal(writes, 0, `${method}：沒有寫舊鍵`);
    void raw;
  }
  // 主檔已經存在時，讀不到舊鍵不影響
  const b = mapOf(sample('MAIN'));
  const t = quiet(b, { legacy: { getItem() { throw new Error('x'); }, setItem() {} } });
  assert.equal((await t.load()).status, 'ok');
  assert.equal((await markFlag(t)).ok, true);
});

test('明確停用舊鍵（legacy: null）和沒有這個鍵：主檔是空的就照常建立新存檔', async () => {
  for (const legacy of [null, countingLegacy(null)]) {
    const a = memoryAdapter();
    const s = quiet(a, { legacy });
    assert.equal((await s.load()).status, 'empty');
    assert.equal((await markFlag(s)).ok, true);
    assert.ok(a.map.get(SLOT));
  }
});

test('舊資料標 key_item 的物品：一般 addItem、removeItem 都拒絕，修訂號不變', async () => {
  const d = createDefault(24, 'OLD');
  d.inventory.items = [{ item_id: 'quest', qty: 1, key_item: true }, { item_id: 'ore', qty: 2 }];
  const a = mapOf(d);
  const raw = await a.read();
  const s = quiet(a);
  await rejected(s.patch((w) => w.addItem('quest', 2)), /key item/);
  await rejected(s.patch((w) => w.addItem('quest', 1, { durability: 10 })), /key item/);
  await rejected(s.patch((w) => w.removeItem('quest', 1)), /key item/);
  assert.equal(await a.read(), raw);
  const ok = await s.patch((w) => w.addItem('ore', 3));
  assert.equal(ok.ok, true, '一般物品照常可以加');
  // 舊的 ore 沒標記也沒分類，不併進去
  assert.deepEqual(ok.doc.inventory.items.filter((it) => it.item_id === 'ore').map((it) => it.qty), [2, 3]);
});

test('同一毫秒連續兩次確認替換：原檔和中間版本都留在隔離區', async () => {
  const a = memoryAdapter(new Map([[SLOT, JSON.stringify(sample('ORIGINAL'))]]));
  const s = quiet(a);
  const t = quiet(a); // 另一個分頁
  const real = Date.now;
  Date.now = () => 1777000000123;
  try {
    assert.equal((await s.replace(JSON.stringify(sample('FIRST')), { confirmed: true })).quarantined, true);
    assert.equal((await t.replace(JSON.stringify(sample('MIDDLE')), { confirmed: true })).quarantined, true);
    assert.equal((await s.replace(JSON.stringify(sample('LAST')), { confirmed: true })).quarantined, true);
  } finally { Date.now = real; }
  const saved = [...a.map.entries()].filter(([k]) => k.startsWith('quarantine-')).map(([, v]) => JSON.parse(v).player.handle).sort();
  assert.deepEqual(saved, ['FIRST', 'MIDDLE', 'ORIGINAL']);
  assert.equal(stored(a).player.handle, 'LAST');
});

test('localStorage 後端：寫隔離副本失敗時主檔不變，重開仍是原檔', async () => {
  const db = new Map();
  const ls = { getItem: (k) => db.get(k) ?? null, setItem(k, v) { if (k.includes('quarantine-')) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); db.set(k, v); } };
  const old = JSON.stringify(sample('OLD_MAIN'));
  db.set('aincrad-save.main', old);
  const s = quiet(localStorageAdapter(ls));
  await s.load();
  const r = await s.replace(JSON.stringify(sample('IMPORT')), { confirmed: true });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'unavailable');
  assert.equal(db.get('aincrad-save.main'), old, '主檔一個位元組都沒變');
  const reopened = quiet(localStorageAdapter(ls));
  assert.equal((await reopened.load()).doc.player.handle, 'OLD_MAIN');
});

test('匯出超過匯入上限的存檔：照樣下載原文，回報實際位元組數和不能匯回，備份提醒不取消', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  let file;
  const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { file = b; return 'blob:x'; }, revokeObjectURL() {} } };
  assert.equal((await s.patch((w) => w.setWorld({ text: '雲'.repeat(1750000) }))).ok, true);
  const r = await s.exportFile(env);
  assert.equal(r.ok, true);
  assert.equal(r.bytes, file.size);
  assert.ok(r.bytes > MAX_IMPORT_BYTES);
  assert.equal(r.restorable, false);
  const b = await s.backupStatus();
  assert.equal(b.changed_since_export, true);
  assert.equal(b.exported_restorable, false);
  const back = await quiet(memoryAdapter()).importFile(file, { confirmed: true });
  assert.equal(back.ok, false);
  assert.equal(back.reason, 'too large');
});

test('匯出剛好等於匯入上限（含多位元組文字）：可以匯回，備份提醒取消', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  await s.patch((w) => w.setWorld({ text: '雲' }));
  const size = (t) => new Blob([t]).size;
  const base = size(a.map.get(SLOT));
  // 每次寫入時間戳長度固定，修訂號從 1 變 2 多不出位數
  await s.patch((w) => w.setWorld({ text: '雲' + 'a'.repeat(MAX_IMPORT_BYTES - base) }));
  let file;
  const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { file = b; return 'blob:x'; }, revokeObjectURL() {} } };
  const r = await s.exportFile(env);
  assert.equal(r.bytes, MAX_IMPORT_BYTES);
  assert.equal(r.restorable, true);
  assert.equal((await s.backupStatus()).changed_since_export, false);
  const back = await quiet(memoryAdapter()).importFile(file, { confirmed: true });
  assert.equal(back.ok, true);
});

test('稀疏陣列等序列化後才變壞的內容：寫入前就拒絕', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  await markFlag(s);
  const raw = a.map.get(SLOT);
  const r = await s.patch((w) => w.setPlayer({ skill_slots: new Array(1) }));
  assert.equal(r.status, 'rejected');
  assert.equal(a.map.get(SLOT), raw);
  assert.equal(inspect(a.map.get(SLOT)).status, 'ok');
});

test('取 globalThis.localStorage 本身被拒：主檔是空的就不建立主檔；恢復後仍能匯入舊存檔', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const old = JSON.stringify(sample('OLD'));
  const ls = fakeLocalStorage({ [LEGACY_KEY]: old });
  let denied = true;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { if (denied) throw Object.assign(new Error('denied'), { name: 'SecurityError' }); return ls; } });
  try {
    const a = memoryAdapter();
    const s = openSave({ floor: 24, adapter: a, dev: false, storage: null, channel: null });
    const l = await s.load();
    assert.equal(l.status, 'unavailable');
    assert.equal(l.reason, 'legacy-unreadable');
    let calls = 0;
    const p = await s.patch((w) => { calls++; w.setFlag('flag_f024_new', true); });
    assert.equal(p.ok, false);
    assert.equal(calls, 0, '回呼沒有執行');
    assert.equal(a.map.size, 0, '沒有建立正式主檔');
    denied = false; // 同一個 session 下次重試就讀得到
    const again = await s.load();
    assert.equal(again.status, 'ok');
    assert.equal(again.doc.player.handle, 'OLD');
    assert.equal(stored(a).player.handle, 'OLD', '恢復後匯入舊存檔');
    assert.equal(ls.getItem(LEGACY_KEY), old);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved); else delete globalThis.localStorage;
  }
});

test('舊鍵讀不到時，關掉鏡像也一樣拒絕確認替換和匯入；load、patch、replace、importFile 都附同一個提示', async () => {
  for (const mirror of [true, false]) {
    const a = memoryAdapter();
    let readable = false;
    const ls = { m: new Map([[LEGACY_KEY, JSON.stringify(sample('ONLY_SAVE'))]]), getItem(k) { if (!readable) throw new Error('read unavailable'); return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
    const s = quiet(a, { legacy: ls, mirror });
    const f = JSON.stringify(sample('IMPORT'));
    const results = [
      await s.load(),
      await markFlag(s),
      await s.replace(null, { confirmed: true }),
      await s.importFile({ text: async () => f, size: f.length }, { confirmed: true }),
    ];
    for (const r of results) {
      assert.equal(r.status, 'unavailable', `mirror=${mirror}`);
      assert.equal(r.reason, 'legacy-unreadable');
      assert.equal(r.notice, LEGACY_NOTICE);
    }
    assert.equal(a.map.size, 0, `mirror=${mirror}：主檔沒建立`);
    assert.equal((await s.storageStatus()).persistent, true, '主檔後端沒有降級');
    readable = true;
    assert.equal((await s.load()).doc.player.handle, 'ONLY_SAVE', `mirror=${mirror}：恢復後照常匯入`);
  }
});

test('匯出壞掉、欄位不合、主版本較新的存檔：照樣下載救援，但回報不能匯回和原因，提醒不取消', async () => {
  const bad = { ...sample() }; bad.key_items = 'bad';
  const cases = [
    ['{"schema_version":"1.0","pla', 'unusable:json'],
    [JSON.stringify(bad), 'unusable:invalid'],
    [JSON.stringify({ ...sample(), schema_version: '2.0' }), 'newer-major'],
  ];
  for (const [raw, reason] of cases) {
    const a = mapOf(raw);
    const s = quiet(a);
    let file;
    const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { file = b; return 'blob:x'; }, revokeObjectURL() {} } };
    const r = await s.exportFile(env);
    assert.equal(r.ok, true, reason);
    assert.equal(r.restorable, false, reason);
    assert.equal(r.reason, reason);
    assert.equal(await file.text(), raw, '原文照樣下載');
    const b = await s.backupStatus();
    assert.equal(b.exported_restorable, false);
    assert.equal(b.exported_reason, reason);
    const back = await quiet(memoryAdapter()).importFile(file, { confirmed: true });
    assert.equal(back.ok, false, `${reason}：真的匯不回去`);
  }
});

test('舊版的匯出紀錄沒有 restorable 欄位：當成未知，不取消提醒', async () => {
  const a = mapOf(sample());
  const raw = await a.read();
  // 先正常匯出一次取得指紋，再把紀錄改成舊格式（拿掉 restorable）
  const s = quiet(a);
  const env = { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL() { return 'blob:x'; }, revokeObjectURL() {} } };
  await s.exportFile(env);
  assert.equal((await s.backupStatus()).changed_since_export, false);
  const rec = JSON.parse(a.map.get(EXPORT_KEY));
  delete rec.restorable;
  a.map.set(EXPORT_KEY, JSON.stringify(rec));
  const b = await s.backupStatus();
  assert.equal(b.exported_restorable, null);
  assert.equal(b.changed_since_export, true);
  assert.equal(await a.read(), raw);
});

for (const when of ['before load', 'after load']) {
  test(`明確傳入的舊鍵來源在 openSave 時固定，之後改設定物件不影響（${when}）`, async () => {
    const source = (h) => { const m = new Map([[LEGACY_KEY, JSON.stringify(createDefault(15, h))]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
    const A = source('A'), B = source('B');
    const originalB = B.getItem(LEGACY_KEY);
    const cfg = { floor: 24, adapter: memoryAdapter(), legacy: A, channel: null, storage: null, dev: false };
    const s = openSave(cfg);
    try {
      if (when === 'before load') cfg.legacy = B;
      assert.equal((await s.load()).doc.player.handle, 'A');
      if (when === 'after load') cfg.legacy = B;
      assert.equal((await s.patch((w) => w.setFlag('flag_f024_test', true))).ok, true);
      assert.equal(B.getItem(LEGACY_KEY), originalB, 'B 一個位元組都沒變');
      assert.equal(A.getItem(LEGACY_KEY), await s.exportJSON());
    } finally { s.close(); }
  });
}

test('hpMax 採用 #444 公式且 Lv 1–150 與 stats-core 一致', () => {
  assert.equal(hpMax(1), 342);
  assert.equal(hpMax(78), 14500);
  for (let lv = 1; lv <= 150; lv++) {
    assert.equal(hpMax(lv), statsHpMax(lv), `Lv ${lv}`);
  }
  const d1 = createDefault(1);
  assert.equal(d1.player.hp, 342);
  assert.equal(d1.player.hp_max, 342);
});

test('removeKeyItem 可移除舊位置與未標記的過渡期關鍵物品', async () => {
  const base = JSON.parse(FIXTURE);
  base.inventory.items.push({ item_id: 'old-quest-letter', qty: 1, key_item: true });
  base.inventory.items.push({ item_id: 'old-stacked-token', qty: 2, key_item: true });
  base.inventory.items.push({ item_id: 'potion-keep', qty: 3, category: 'consumable' });
  const { adapter, s } = session(80, { raw: JSON.stringify(base) });

  await rejected(s.patch((w) => w.removeKeyItem('old-quest-letter')), /story reason/);

  const r1 = await s.patch((w) => w.removeKeyItem('old-quest-letter', { reason: 'quest-turn-in' }));
  assert.equal(r1.ok, true);
  assert.equal(r1.value, true);
  let doc = stored(adapter);
  assert.equal(hasKeyItem(doc, 'old-quest-letter'), false);
  assert.equal(doc.save_meta.key_item_log.at(-1).item_id, 'old-quest-letter');

  const r2 = await s.patch((w) => w.removeKeyItem(FLUTE, { reason: 'flute-return' }));
  assert.equal(r2.ok, true);
  assert.equal(r2.value, true);
  doc = stored(adapter);
  assert.equal(hasKeyItem(doc, FLUTE), false);
  assert.equal(doc.save_meta.key_item_log.at(-1).item_id, FLUTE);

  const r3 = await s.patch((w) => w.removeKeyItem('old-stacked-token', { reason: 'consume-one' }));
  assert.equal(r3.ok, true);
  assert.equal(r3.value, true);
  doc = stored(adapter);
  assert.equal(doc.inventory.items.find((it) => it.item_id === 'old-stacked-token')?.qty, 1);
  assert.equal(doc.inventory.items.find((it) => it.item_id === 'potion-keep')?.qty, 3);
});

test('寫入時儲存空間不足降級：patch 與後續 load 附 STORAGE_NOTICE，onStorageIssue 只發一次', async () => {
  const base = JSON.stringify(createDefault(80));
  const { s: normalS } = session(80, { raw: base });
  const normalLoad = await normalS.load();
  assert.equal('notice' in normalLoad, false);
  const normalPatch = await normalS.patch((w) => w.setFlag('flag_f080_ok', true));
  assert.equal('notice' in normalPatch, false);

  let issues = 0;
  let failWrite = false;
  const mem = new Map([[SLOT, base]]);
  const adapter = {
    async read(k = SLOT) { return mem.get(k) ?? null; },
    async update(fn, k = SLOT) {
      if (failWrite) throw new Error('QuotaExceededError');
      const out = fn(mem.get(k) ?? null);
      for (const [kk, v] of out?.puts || []) mem.set(kk, v);
      return out?.result;
    },
  };
  const s = openSave({ floor: 80, adapter, legacy: null, channel: null, onStorageIssue: () => { issues++; } });
  await s.load();
  failWrite = true;
  const p = await s.patch((w) => w.setFlag('flag_f080_after_quota', true));
  assert.equal(p.ok, true);
  assert.equal(p.persistent, false);
  assert.deepEqual(p.notice, STORAGE_NOTICE);
  const l = await s.load();
  assert.equal(l.persistent, false);
  assert.deepEqual(l.notice, STORAGE_NOTICE);
  assert.equal(issues, 1);
});

test('addLastAttackBonus 新增、去重、只增不減、拒絕空值與相容舊檔', async () => {
  const base = JSON.parse(FIXTURE);
  delete base.progression.last_attack_bonuses;
  const raw = JSON.stringify(base);
  const { adapter, s } = session(55, { raw });

  await rejected(s.patch((w) => w.addLastAttackBonus('')), /non-empty string/);
  await rejected(s.patch((w) => w.addLastAttackBonus(123)), /non-empty string/);
  assert.equal(adapter.map.get(SLOT), raw, '主檔不變');

  const r1 = await s.patch((w) => w.addLastAttackBonus('la_ironlord_crest'));
  assert.equal(r1.ok, true);
  assert.equal(r1.value, true);
  assert.deepEqual(stored(adapter).progression.last_attack_bonuses, ['la_ironlord_crest']);

  const r2 = await s.patch((w) => w.addLastAttackBonus('la_ironlord_crest'));
  assert.equal(r2.ok, true);
  assert.equal(r2.value, false);
  assert.deepEqual(stored(adapter).progression.last_attack_bonuses, ['la_ironlord_crest']);
});

test('明確標 key_item: false 的同 ID 一般物品不會被當成關鍵物品', async () => {
  const id = 'item-f021-soran-heirloom-flute';
  const norm = { item_id: id, qty: 1, key_item: false, category: 'equipment', durability: 15 };
  const old = { item_id: id, qty: 1 };

  // 1. 只有 key_item: false
  {
    const base = createDefault(24);
    base.inventory.items = [{ item_id: id, qty: 2, key_item: false, category: 'material' }];
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    assert.equal(hasKeyItem(base, id), false);
    const r = await s.patch((w) => w.removeKeyItem(id, { reason: 'story-turn-in' }));
    assert.equal(r.ok, true);
    assert.equal(r.value, false);
    const d = stored(adapter);
    assert.equal(d.inventory.items[0].qty, 2);
    assert.equal(d.save_meta.key_item_log, undefined);
    assert.equal(hasKeyItem(d, id), false);
  }

  // 2. false 排在未標記舊笛子前面、與後面
  for (const items of [[norm, old], [old, norm]]) {
    const base = createDefault(24);
    base.inventory.items = structuredClone(items);
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    const r = await s.patch((w) => w.removeKeyItem(id, { reason: 'story-turn-in' }));
    assert.equal(r.ok, true);
    assert.equal(r.value, true);
    const d = stored(adapter);
    assert.deepEqual(d.inventory.items, [norm]);
    assert.equal(hasKeyItem(d, id), false);
  }

  // 3. key_item: true 堆疊 qty: 2 只減 1
  {
    const base = createDefault(24);
    base.inventory.items = [{ item_id: id, qty: 2, key_item: true }];
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    const r = await s.patch((w) => w.removeKeyItem(id, { reason: 'story-turn-in' }));
    assert.equal(r.value, true);
    assert.equal(stored(adapter).inventory.items[0].qty, 1);
  }

  // 4. addKeyItem 不搬 key_item: false 的同 ID 一般物品
  {
    const base = createDefault(24);
    base.inventory.items = [{ item_id: id, qty: 2, key_item: false, category: 'material' }];
    const { adapter, s } = session(24, { raw: JSON.stringify(base) });
    const r = await s.patch((w) => w.addKeyItem({ item_id: id, name_zh: '笛子' }));
    assert.equal(r.value, true);
    const d = stored(adapter);
    assert.equal(d.inventory.items[0].qty, 2);
    assert.equal(d.key_items.length, 1);
  }
});

// ---------- 角色欄位的差額寫法 ----------
// 兩個 session 共用同一個 adapter，依序 patch，模擬兩層各自加減
const twoSessions = (a, b, raw) => {
  const adapter = memoryAdapter(new Map(raw == null ? [] : [[SLOT, raw]]));
  const open = (floor) => openSave({ floor, adapter, legacy: null, channel: null, dev: false });
  return { adapter, s1: open(a), s2: open(b) };
};

test('addCol／addExp：兩層各自加差額不會互相蓋掉', async () => {
  const base = createDefault(24);
  base.player.col = 1000; base.player.exp = 50;
  const { adapter, s1, s2 } = twoSessions(24, 25, JSON.stringify(base));
  await s1.patch((w) => { w.addCol(300); w.addExp(10); });
  await s2.patch((w) => { w.addCol(-200); w.addExp(5); });
  assert.equal(stored(adapter).player.col, 1100);
  assert.equal(stored(adapter).player.exp, 65);
});

test('addCol／addExp：結果為負回 false 且不寫；剛好 0 可以', async () => {
  const base = createDefault(24);
  base.player.col = 100; base.player.exp = 5;
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const r = await s.patch((w) => [w.addCol(-101), w.addExp(-6), w.addCol(-100), w.addExp(-5)]);
  assert.deepEqual(r.value, [false, false, true, true]);
  assert.equal(stored(adapter).player.col, 0);
  assert.equal(stored(adapter).player.exp, 0);
});

test('addCol／addExp：delta 不是整數就丟 TypeError，存檔不變', async () => {
  const { adapter, s } = session(24, { raw: JSON.stringify(createDefault(24)) });
  const before = adapter.map.get(SLOT);
  for (const bad of [1.5, '5', NaN, Infinity, null, undefined]) {
    await rejected(s.patch((w) => w.addCol(bad)), /delta/);
    await rejected(s.patch((w) => w.addExp(bad)), /delta/);
  }
  assert.equal(adapter.map.get(SLOT), before);
});

test('raiseLevel：只升不降，只寫等級，不動 hp、hp_max', async () => {
  const base = createDefault(24);
  base.player.level = 40; base.player.hp = 123; base.player.hp_max = 456;
  base.save_meta.placeholder_player = false;
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const r = await s.patch((w) => [w.raiseLevel(30), w.raiseLevel(40), w.raiseLevel(41)]);
  assert.deepEqual(r.value, [false, false, true]);
  const p = stored(adapter).player;
  assert.equal(p.level, 41);
  assert.equal(p.hp, 123);
  assert.equal(p.hp_max, 456);
  assert.equal(stored(adapter).save_meta.placeholder_player, false);
});

test('raiseLevel：佔位存檔直接採用傳入的等級（可比佔位值低）並清掉旗標；之後只升不降', async () => {
  const base = createDefault(80);
  const placeholder = base.player.level;
  assert.equal(base.save_meta.placeholder_player, true);
  const { adapter, s } = session(80, { raw: JSON.stringify(base) });
  const lower = placeholder - 10;
  const hp = base.player.hp, hpMaxBefore = base.player.hp_max;
  const r = await s.patch((w) => w.raiseLevel(lower));
  assert.equal(r.value, true);
  let d = stored(adapter);
  assert.equal(d.player.level, lower);
  assert.equal(d.save_meta.placeholder_player, false);
  assert.equal(d.player.hp, hp);
  assert.equal(d.player.hp_max, hpMaxBefore);
  const r2 = await s.patch((w) => w.raiseLevel(lower - 1));
  assert.equal(r2.value, false);
  assert.equal(stored(adapter).player.level, lower);
});

test('raiseLevel：不是 1～150 的整數就丟 TypeError', async () => {
  const { s } = session(24, { raw: JSON.stringify(createDefault(24)) });
  for (const bad of [0, 151, -1, 3.5, '40', NaN, null])
    await rejected(s.patch((w) => w.raiseLevel(bad)), /level/);
});

test('mergeSkillSlots：熟練度取較大值，新技能接在後面，同批重複也取較大值，寫完通過 validate', async () => {
  const base = createDefault(24);
  base.player.skill_slots = [{ skill_id: 'a', proficiency: 300 }, { skill_id: 'b', proficiency: 900 }];
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const r = await s.patch((w) => w.mergeSkillSlots([
    { skill_id: 'b', proficiency: 100 },
    { skill_id: 'a', proficiency: 500 },
    { skill_id: 'c', proficiency: 10 },
    { skill_id: 'd', proficiency: 0 },
    { skill_id: 'c', proficiency: 40 },
  ]));
  assert.equal(r.value, true);
  const d = stored(adapter);
  assert.deepEqual(d.player.skill_slots, [
    { skill_id: 'a', proficiency: 500 }, { skill_id: 'b', proficiency: 900 },
    { skill_id: 'c', proficiency: 40 }, { skill_id: 'd', proficiency: 0 },
  ]);
  assert.deepEqual(validate(d), []);
});

test('mergeSkillSlots：沒有既有技能槽當空陣列；完全沒變回 false；不檢查槽數上限', async () => {
  const base = createDefault(24);
  delete base.player.skill_slots;
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const many = Array.from({ length: 20 }, (_, i) => ({ skill_id: `s${i}`, proficiency: i }));
  assert.equal((await s.patch((w) => w.mergeSkillSlots(many))).value, true);
  assert.equal(stored(adapter).player.skill_slots.length, 20);
  const again = await s.patch((w) => [w.mergeSkillSlots(many), w.mergeSkillSlots([{ skill_id: 's5', proficiency: 1 }]), w.mergeSkillSlots([])]);
  assert.deepEqual(again.value, [false, false, false]);
});

test('mergeSkillSlots：熟練度超出 0～1000 回 false，整批不寫；型別錯丟 TypeError', async () => {
  const base = createDefault(24);
  base.player.skill_slots = [{ skill_id: 'a', proficiency: 300 }];
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const before = adapter.map.get(SLOT);
  for (const bad of [-1, 1001]) {
    const r = await s.patch((w) => w.mergeSkillSlots([{ skill_id: 'new', proficiency: 5 }, { skill_id: 'a', proficiency: bad }]));
    assert.equal(r.value, false);
  }
  assert.deepEqual(stored(adapter).player.skill_slots, [{ skill_id: 'a', proficiency: 300 }]);
  for (const bad of ['x', {}, [null], [{ skill_id: '', proficiency: 1 }], [{ skill_id: 1, proficiency: 1 }], [{ skill_id: 'a', proficiency: 1.5 }], [{ skill_id: 'a' }]])
    await rejected(s.patch((w) => w.mergeSkillSlots(bad)), /skill/);
  assert.equal(stored(adapter).player.skill_slots.length, 1);
});

test('setPlayer 舊行為不變：整欄覆寫；寫 level 或 hp_max 清佔位旗標', async () => {
  const base = createDefault(24);
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  await s.patch((w) => w.setPlayer({ col: 77, skill_slots: [{ skill_id: 'z', proficiency: 1 }] }));
  let d = stored(adapter);
  assert.equal(d.player.col, 77);
  assert.deepEqual(d.player.skill_slots, [{ skill_id: 'z', proficiency: 1 }]);
  assert.equal(d.save_meta.placeholder_player, true);
  await s.patch((w) => w.setPlayer({ level: 3, hp_max: 99 }));
  d = stored(adapter);
  assert.equal(d.player.level, 3);
  assert.equal(d.save_meta.placeholder_player, false);
});

// 既有技能槽有重複 skill_id 時的合併
const dupSlots = async (existing, input) => {
  const base = createDefault(24);
  base.player.skill_slots = existing;
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const r = await s.patch((w) => w.mergeSkillSlots(input));
  assert.equal(r.ok, true, r.reason);
  return { s, adapter, value: r.value, slots: stored(adapter).player.skill_slots };
};
const slot = (skill_id, proficiency, extra = {}) => ({ skill_id, proficiency, ...extra });

test('mergeSkillSlots：既有重複 ID 全部寫成最大值，順序和擴充欄位保留，重跑不變', async () => {
  for (const [a, b, input, top] of [[100, 900, 500, 900], [900, 100, 500, 900], [100, 900, 950, 950]]) {
    const { s, adapter, value, slots } = await dupSlots(
      [slot('a', a, { x_first: 1 }), slot('mid', 10), slot('a', b, { x_second: 'keep' })], [slot('a', input)]);
    const label = `[${a},${b}]+${input}`;
    assert.equal(value, true, label);
    assert.deepEqual(slots, [slot('a', top, { x_first: 1 }), slot('mid', 10), slot('a', top, { x_second: 'keep' })], label);
    assert.deepEqual(validate(stored(adapter)), [], label);
    const again = await s.patch((w) => w.mergeSkillSlots([slot('a', input)]));
    assert.equal(again.ok, true, again.reason);
    assert.equal(again.value, false, `${label} 重跑`);
    assert.deepEqual(stored(adapter).player.skill_slots, slots, `${label} 重跑`);
  }
});

test('mergeSkillSlots：重複項目都已是最大值就回 false', async () => {
  const existing = [slot('a', 900, { x: 1 }), slot('a', 900, { x: 2 })];
  const { value, slots } = await dupSlots(existing, [slot('a', 500)]);
  assert.equal(value, false);
  assert.deepEqual(slots, existing);
});

test('mergeSkillSlots：這批沒碰到的重複 ID 不動', async () => {
  const { value, slots } = await dupSlots(
    [slot('b', 1), slot('a', 100), slot('b', 700), slot('a', 900)], [slot('a', 500), slot('c', 3)]);
  assert.equal(value, true);
  assert.deepEqual(slots, [slot('b', 1), slot('a', 900), slot('b', 700), slot('a', 900), slot('c', 3)]);
});

test('mergeSkillSlots：同一批內重複加上既有重複，取全部的最大值', async () => {
  const { value, slots } = await dupSlots(
    [slot('a', 100), slot('a', 300)], [slot('a', 800), slot('a', 200), slot('n', 5), slot('n', 50)]);
  assert.equal(value, true);
  assert.deepEqual(slots, [slot('a', 800), slot('a', 800), slot('n', 50)]);
});

test('mergeSkillSlots：既有項目缺熟練度時，存檔本身不能寫；同一交易裡寫出的缺值不會變成 NaN', async () => {
  const bad = createDefault(24);
  bad.player.skill_slots = [{ skill_id: 'a' }];
  const raw = JSON.stringify(bad);
  const broken = session(24, { raw });
  const r = await broken.s.patch((w) => w.mergeSkillSlots([slot('a', 5)]));
  assert.equal(r.status, 'unusable');
  assert.equal(broken.adapter.map.get(SLOT), raw);

  const { adapter, s } = session(24, { raw: JSON.stringify(createDefault(24)) });
  const r2 = await s.patch((w) => {
    w.setPlayer({ skill_slots: [{ skill_id: 'a' }, slot('a', 900), { skill_id: 'a', proficiency: '950' }] });
    return w.mergeSkillSlots([slot('a', 500)]);
  });
  assert.equal(r2.ok, true, r2.reason);
  assert.deepEqual(stored(adapter).player.skill_slots, [slot('a', 900), slot('a', 900), slot('a', 900)]);
});

test('addCol／addExp：超過 Number.MAX_SAFE_INTEGER 回 false，欄位不變', async () => {
  const max = Number.MAX_SAFE_INTEGER;
  const base = createDefault(24);
  base.player.col = max - 1; base.player.exp = max - 1;
  const { adapter, s } = session(24, { raw: JSON.stringify(base) });
  const r = await s.patch((w) => [w.addCol(2), w.addExp(2), w.addCol(1e300), w.addCol(1), w.addExp(1), w.addCol(1), w.addExp(1)]);
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.value, [false, false, false, true, true, false, false]);
  assert.equal(stored(adapter).player.col, max);
  assert.equal(stored(adapter).player.exp, max);
});

test('Writer 回 false 不會取消整筆；要取消就在回呼裡丟錯', async () => {
  const { adapter, s } = session(24, { raw: JSON.stringify(createDefault(24)) });
  const r = await s.patch((w) => {
    w.addItem('potion', 1, { category: 'consumable' });
    return w.addCol(-1);
  });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.value, false);
  assert.equal(stored(adapter).inventory.items[0].item_id, 'potion');
  assert.equal(stored(adapter).player.col, 0);

  const before = adapter.map.get(SLOT);
  await rejected(s.patch((w) => {
    w.addItem('potion', 1, { category: 'consumable' });
    if (!w.addCol(-1)) throw new Error('insufficient Col');
  }), /insufficient Col/);
  assert.equal(adapter.map.get(SLOT), before);
});

test('佔位角色：先 raiseLevel 再寫 HP 上限；順序反過來，較低的真實等級會被拒', async () => {
  const base = createDefault(80);
  const real = base.player.level - 10;
  const good = session(80, { raw: JSON.stringify(base) });
  const r = await good.s.patch((w) => {
    const raised = w.raiseLevel(real);
    w.setPlayer({ hp_max: statsHpMax(w.get().player.level) });
    return raised;
  });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.value, true);
  assert.equal(stored(good.adapter).player.level, real);
  assert.equal(stored(good.adapter).player.hp_max, statsHpMax(real));

  const bad = session(80, { raw: JSON.stringify(base) });
  const r2 = await bad.s.patch((w) => {
    w.setPlayer({ hp_max: statsHpMax(real) });
    return w.raiseLevel(real);
  });
  assert.equal(r2.ok, true, r2.reason);
  assert.equal(r2.value, false);
  assert.equal(stored(bad.adapter).player.level, base.player.level);
});

// ---------- removeItemAt、可裝備的關鍵物品、equip 檢查 ----------
const KW = 'item-f099-story-blade';
const fresh = () => session(80, { raw: JSON.stringify(createDefault(80, 'T')) });
const gear = (w, id, durability) => w.addItem(id, 1, { category: 'equipment', durability });

test('removeItemAt：同名兩把不同耐久，只刪指定那一把', async () => {
  const { adapter, s } = fresh();
  await s.patch((w) => { gear(w, 'blade-x', 100); gear(w, 'blade-x', 200); });
  await okPatch(s, (w) => {
    const i = w.get().inventory.items.findIndex((it) => it.item_id === 'blade-x' && it.durability === 100);
    assert.equal(w.removeItemAt(i, { item_id: 'blade-x' }), true);
  });
  assert.deepEqual(stored(adapter).inventory.items.map((it) => it.durability), [200]);
});

test('removeItemAt：index 越界、item_id 不符回 false；qty 超過該格不跨格扣', async () => {
  const { adapter, s } = fresh();
  await s.patch((w) => { w.addItem('ore', 2, { category: 'material' }); w.addItem('ore', 1, { category: 'material', durability: 5 }); });
  await okPatch(s, (w) => {
    assert.equal(w.removeItemAt(9, { item_id: 'ore' }), false);
    assert.equal(w.removeItemAt(0, { item_id: 'other' }), false);
    assert.equal(w.removeItemAt(0, { item_id: 'ore', qty: 3 }), false, '不跨格');
    assert.equal(w.removeItemAt(0, { item_id: 'ore', qty: 1 }), true);
  });
  assert.deepEqual(stored(adapter).inventory.items.map((it) => it.qty), [1, 1]);
  await okPatch(s, (w) => assert.equal(w.removeItemAt(0, { item_id: 'ore', qty: 1 }), true));
  assert.equal(stored(adapter).inventory.items.length, 1, '歸 0 刪格');
});

test('removeItemAt：關鍵物品丟例外；參數型別錯丟 TypeError', async () => {
  const { s } = fresh();
  await s.patch((w) => w.addKeyItem({ item_id: KW, category: 'equipment' }));
  await rejected(s.patch((w) => w.removeItemAt(0, { item_id: KW })), /key item/);
  await okPatch(s, (w) => {
    assert.throws(() => w.removeItemAt(-1, { item_id: 'a' }), TypeError);
    assert.throws(() => w.removeItemAt(1.5, { item_id: 'a' }), TypeError);
    assert.throws(() => w.removeItemAt('0', { item_id: 'a' }), TypeError);
    assert.throws(() => w.removeItemAt(0), TypeError);
    assert.throws(() => w.removeItemAt(0, { item_id: '' }), TypeError);
    assert.throws(() => w.removeItemAt(0, { item_id: 'a', qty: 0 }), TypeError);
    assert.throws(() => w.removeItemAt(0, { item_id: 'a', qty: 1.5 }), TypeError);
  });
});

test('addKeyItem 帶 category：放進 inventory.items 並標 key_item，再加回 false，通過驗證', async () => {
  const { adapter, s } = fresh();
  await okPatch(s, (w) => {
    assert.equal(w.addKeyItem({ item_id: KW, name_zh: '劇情劍', category: 'equipment', indestructible: true }), true);
    assert.equal(w.addKeyItem({ item_id: KW, category: 'equipment' }), false);
    assert.equal(w.addKeyItem({ item_id: KW }), false, '不帶 category 也不搬動');
    assert.equal(w.hasKeyItem(KW), true);
  });
  const d = stored(adapter);
  assert.equal(d.key_items.length, 0);
  const it = d.inventory.items[0];
  assert.equal(it.qty, 1);
  assert.equal(it.key_item, true);
  assert.equal(it.category, 'equipment');
  assert.equal(it.indestructible, true);
  assert.equal(it.from_floor, 80);
  assert.equal(typeof it.obtained_at_iso, 'string');
  assert.deepEqual(validate(d), []);
  upstreamValid(d);
});

test('addKeyItem 帶 category：非法 category、extra 的保留欄位丟錯', async () => {
  const { s } = fresh();
  await okPatch(s, (w) => {
    assert.throws(() => w.addKeyItem({ item_id: 'k', category: 'key' }), TypeError);
    assert.throws(() => w.addKeyItem({ item_id: 'k', category: 'equipment', qty: 5 }), /not allowed/);
    assert.throws(() => w.addKeyItem({ item_id: 'k', category: 'equipment', key_item: false }), /not allowed/);
    assert.throws(() => w.addKeyItem({ item_id: 'k', category: 'equipment', bogus: 1 }), /not allowed/);
  });
});

test('addKeyItem 不帶 category：舊行為不變；過渡期無分類舊資料照搬，有分類的不搬', async () => {
  const doc = JSON.parse(FIXTURE);
  doc.inventory.items.push({ item_id: 'old-k', qty: 1, key_item: true });
  doc.inventory.items.push({ item_id: 'new-k', qty: 1, key_item: true, category: 'equipment' });
  const { adapter, s } = session(80, { raw: JSON.stringify(doc) });
  await okPatch(s, (w) => {
    assert.equal(w.addKeyItem({ item_id: 'old-k' }), true);
    assert.equal(w.addKeyItem({ item_id: 'new-k' }), false, '有分類的不搬');
  });
  const d = stored(adapter);
  assert.deepEqual(d.key_items.map((k) => k.item_id).filter((x) => x.endsWith('-k')), ['old-k']);
  assert.equal(d.inventory.items.some((it) => it.item_id === 'old-k'), false);
  assert.equal(d.inventory.items.some((it) => it.item_id === 'new-k'), true);
});

test('itemsByTab：無分類 key_item → key；有分類 key_item 留原分頁；無欄位無分類 → 未分類', () => {
  const tabs = itemsByTab({ key_items: [{ item_id: 'top', qty: 1 }], inventory: { items: [
    { item_id: 'a', qty: 1, key_item: true },
    { item_id: 'b', qty: 1, key_item: true, category: 'equipment' },
    { item_id: 'c', qty: 1 },
    { item_id: 'd', qty: 1, key_item: false },
  ] } });
  assert.deepEqual(tabs.key.map((k) => k.item_id), ['top', 'a']);
  assert.deepEqual(tabs.equipment.map((k) => k.item_id), ['b']);
  assert.deepEqual(tabs.uncategorized.map((k) => k.item_id), ['c', 'd']);
});

test('equip：只接受背包裡分類為 equipment 的物品；null 卸下', async () => {
  const { adapter, s } = fresh();
  await okPatch(s, (w) => {
    w.addKeyItem({ item_id: 'top-k' });
    w.addKeyItem({ item_id: KW, category: 'equipment' });
    w.addItem('potion', 1, { category: 'consumable' });
    w.addItem('old', 1);
    gear(w, 'blade-x', 10);
    assert.equal(w.equip('main_hand', 'nope'), false);
    assert.equal(w.equip('main_hand', 'top-k'), false, 'key_items[] 不能裝');
    assert.equal(w.equip('main_hand', 'potion'), false);
    assert.equal(w.equip('main_hand', 'old'), false, '無分類不能裝');
    assert.equal(w.get().inventory.equipped.main_hand, null);
    assert.equal(w.equip('main_hand', KW), true);
    assert.equal(w.equip('off_hand', 'blade-x'), true);
    assert.throws(() => w.equip('nope', 'blade-x'), TypeError);
    assert.throws(() => w.equip('boots', 42), TypeError);
  });
  assert.equal(stored(adapter).inventory.equipped.main_hand, KW);
  await okPatch(s, (w) => { assert.equal(w.equip('main_hand', null), true); assert.equal(w.equip('off_hand', undefined), true); });
  assert.equal(stored(adapter).inventory.equipped.main_hand, null);
});

test('裝上的劇情武器仍不能被 removeItem、removeItemAt 刪除', async () => {
  const { adapter, s } = fresh();
  await s.patch((w) => { w.addKeyItem({ item_id: KW, category: 'equipment' }); w.equip('main_hand', KW); });
  await rejected(s.patch((w) => w.removeItem(KW)), /key item/);
  await rejected(s.patch((w) => w.removeItemAt(0, { item_id: KW })), /key item/);
  assert.equal(stored(adapter).inventory.equipped.main_hand, KW);
  assert.equal(stored(adapter).inventory.items.length, 1);
});

// ---------- 移除後自動卸下 ----------
// 關掉 session，用同一個 adapter 重新開檔讀回
const reopen = async (s, adapter) => {
  s.close();
  return (await openSave({ floor: 80, adapter, legacy: null, channel: null, dev: false }).load()).doc;
};
const seededDoc = (items, extra = {}, equipped = {}) => {
  const d = createDefault(80, 'T');
  Object.assign(d, extra);
  d.inventory.items = items;
  Object.assign(d.inventory.equipped, equipped);
  return session(80, { raw: JSON.stringify(d) });
};
const sword = { category: 'equipment' };

test('移除最後一件裝備：指著它的欄位全部卸下，別的欄位不動，重新開檔仍是 null', async () => {
  for (const remove of [(w) => w.removeItem('blade-x'), (w) => w.removeItemAt(0, { item_id: 'blade-x' })]) {
    const { adapter, s } = fresh();
    await okPatch(s, (w) => {
      gear(w, 'blade-x', 10); gear(w, 'blade-y', 10);
      w.equip('main_hand', 'blade-x'); w.equip('off_hand', 'blade-x'); w.equip('boots', 'blade-y');
    });
    await okPatch(s, (w) => { assert.equal(remove(w), true); });
    const { equipped } = (await reopen(s, adapter)).inventory;
    assert.equal(equipped.main_hand, null);
    assert.equal(equipped.off_hand, null);
    assert.equal(equipped.boots, 'blade-y');
  }
});

test('還剩同 ID 的裝備時不卸下；最後一把移除才卸下', async () => {
  const { adapter, s } = fresh();
  await okPatch(s, (w) => {
    gear(w, 'blade-x', 10); gear(w, 'blade-x', 20);
    w.equip('main_hand', 'blade-x'); w.equip('off_hand', 'blade-x');
  });
  await okPatch(s, (w) => { assert.equal(w.removeItemAt(0, { item_id: 'blade-x' }), true); });
  assert.equal(stored(adapter).inventory.equipped.main_hand, 'blade-x');
  assert.equal(stored(adapter).inventory.equipped.off_hand, 'blade-x');
  await okPatch(s, (w) => { assert.equal(w.removeItem('blade-x'), true); });
  const { equipped } = (await reopen(s, adapter)).inventory;
  assert.equal(equipped.main_hand, null);
  assert.equal(equipped.off_hand, null);
});

test('裝備沒了、只剩同 ID 素材時卸下', async () => {
  const { adapter, s } = seededDoc([{ item_id: 'x', qty: 1, ...sword }, { item_id: 'x', qty: 2, category: 'material' }], {}, { main_hand: 'x' });
  await okPatch(s, (w) => { assert.equal(w.removeItemAt(0, { item_id: 'x' }), true); });
  const d = await reopen(s, adapter);
  assert.equal(d.inventory.equipped.main_hand, null);
  assert.equal(d.inventory.items.length, 1);
});

test('本來就不是裝備分類的舊欄位：扣一部分不動，全部移除才卸下', async () => {
  const { adapter, s } = seededDoc([{ item_id: 'x', qty: 2, category: 'material' }], {}, { accessory: 'x' });
  await okPatch(s, (w) => { assert.equal(w.removeItem('x'), true); });
  assert.equal(stored(adapter).inventory.equipped.accessory, 'x');
  await okPatch(s, (w) => { assert.equal(w.removeItem('x'), true); });
  assert.equal((await reopen(s, adapter)).inventory.equipped.accessory, null);
});

test('沒有真的移除（回 false 或整筆被拒絕）時裝備欄不動', async () => {
  const { adapter, s } = fresh();
  await okPatch(s, (w) => { gear(w, 'blade-x', 10); w.equip('main_hand', 'blade-x'); });
  await okPatch(s, (w) => {
    assert.equal(w.removeItem('blade-x', 2), false);
    assert.equal(w.removeItemAt(0, { item_id: 'blade-x', qty: 2 }), false);
    assert.equal(w.removeKeyItem('blade-x', { reason: 'story' }), false);
    assert.equal(w.get().inventory.equipped.main_hand, 'blade-x');
  });
  await rejected(s.patch((w) => { w.removeItem('blade-x'); throw new Error('stop'); }), /stop/);
  assert.equal(stored(adapter).inventory.equipped.main_hand, 'blade-x');
});

test('劇情武器 addKeyItem、equip、removeKeyItem 後卸下，重新開檔仍是 null', async () => {
  const { adapter, s } = fresh();
  await okPatch(s, (w) => {
    assert.equal(w.addKeyItem({ item_id: KW, category: 'equipment' }), true);
    assert.equal(w.equip('main_hand', KW), true);
  });
  await okPatch(s, (w) => { assert.equal(w.removeKeyItem(KW, { reason: 'story' }), true); });
  assert.equal((await reopen(s, adapter)).inventory.equipped.main_hand, null);
});

test('從 key_items[] 移除時，舊資料裝著的欄位也卸下', async () => {
  const { adapter, s } = seededDoc([], { key_items: [{ item_id: 'k', qty: 1 }] }, { main_hand: 'k' });
  await okPatch(s, (w) => { assert.equal(w.removeKeyItem('k', { reason: 'story' }), true); });
  assert.equal((await reopen(s, adapter)).inventory.equipped.main_hand, null);
});

test('舊資料裝著沒分類的物品：移除後只剩同 ID 素材就卸下，還有舊物品、劇情物品或裝備時不卸下', async () => {
  const old = { item_id: 'x', qty: 1 };
  const mat = { item_id: 'x', qty: 1, category: 'material', key_item: false };
  const key = [{ item_id: 'x', qty: 1 }];
  const hand = async (items, act, key_items = []) => {
    const { adapter, s } = seededDoc(structuredClone(items), { key_items: structuredClone(key_items) }, { main_hand: 'x' });
    await okPatch(s, (w) => { assert.equal(act(w), true); });
    return (await reopen(s, adapter)).inventory.equipped.main_hand;
  };
  const give = (w) => w.removeKeyItem('x', { reason: 'story' });
  const sell = (w) => w.removeItem('x'); // 先扣一般物品，和排列順序無關
  const first = (w) => w.removeItemAt(0, { item_id: 'x' });
  assert.equal(await hand([old, mat], give), null, '交出後只剩素材');
  assert.equal(await hand([{ ...old, key_item: true }, mat], give), null, '交出標記過的，只剩素材');
  assert.equal(await hand([mat, old], sell), 'x', '先扣素材，舊物品還在');
  assert.equal(await hand([old, mat], first), null, 'removeItemAt 移除後只剩素材');
  assert.equal(await hand([mat], give, key), null, '交出 key_items[] 那件，只剩素材');
  assert.equal(await hand([{ ...old, qty: 2 }, mat], give), 'x', '還有一件舊物品');
  assert.equal(await hand([old, mat], sell), 'x', '扣的是素材');
  assert.equal(await hand([old, mat], give, key), 'x', '移除 key_items[] 那件，舊物品還在');
  assert.equal(await hand([old, mat], (w) => w.addKeyItem({ item_id: 'x' })), 'x', '搬進 key_items[]，玩家仍持有');
  assert.equal(await hand([old, { ...mat, category: 'equipment' }], give), 'x', '還有裝備');
  assert.equal(await hand([{ ...mat, category: 'equipment' }, { ...mat, category: 'equipment', key_item: true }], first), 'x', '還有可裝備的劇情物品');
});

// ---------- 一般物品和舊劇情物品的區分 ----------
test('先有同 ID 一般裝備再發劇情物品（帶與不帶 category）：原裝備完整保留', async () => {
  const general = { item_id: KW, qty: 1, category: 'equipment', durability: 7, enhance_level: 3 };
  for (const items of [[general], [{ ...general, key_item: false }]]) {
    for (const category of ['equipment', undefined]) {
      const { adapter, s } = seededDoc(structuredClone(items), {}, { main_hand: KW });
      await okPatch(s, (w) => {
        assert.equal(w.hasKeyItem(KW), false);
        assert.equal(w.addKeyItem({ item_id: KW, category }), true);
        assert.equal(w.addKeyItem({ item_id: KW, category }), false);
      });
      const d = await reopen(s, adapter);
      assert.deepEqual(d.inventory.items[0], items[0]);
      assert.equal(d.inventory.equipped.main_hand, KW);
      assert.equal(hasKeyItem(d, KW), true);
      assert.equal(d.inventory.items.length, category ? 2 : 1);
      assert.equal(d.key_items.length, category ? 0 : 1);
      if (category) assert.equal(d.inventory.items[1].key_item, true);
    }
  }
});

test('removeItemAt：同 ID 有劇情物品時，一般那一格仍可移除；劇情那一格和舊候選照舊擋下', async () => {
  const items = [
    { item_id: 'x', qty: 1, key_item: false },
    { item_id: 'x', qty: 1, category: 'equipment' },
    { item_id: 'x', qty: 1 },
    { item_id: 'x', qty: 1, category: 'equipment', key_item: true },
  ];
  const { adapter, s } = seededDoc(items);
  await rejected(s.patch((w) => w.removeItemAt(3, { item_id: 'x' })), /key item/);
  await rejected(s.patch((w) => w.removeItemAt(2, { item_id: 'x' })), /key item/);
  await rejected(s.patch((w) => w.removeItem('x')), /key item/);
  await okPatch(s, (w) => {
    assert.equal(w.removeItemAt(1, { item_id: 'x' }), true);
    assert.equal(w.removeItemAt(0, { item_id: 'x' }), true);
  });
  assert.deepEqual((await reopen(s, adapter)).inventory.items, items.slice(2));
});

test('沒標記沒分類的舊資料帶 category 再發：升級一件，保留原欄位；疊著的只取一件', async () => {
  const old = { item_id: KW, qty: 1, durability: 9, enhance_level: 2, crafted_by: 'smith', name_zh: '舊名', x_note: 'keep' };
  for (const qty of [1, 3]) {
    const { adapter, s } = seededDoc([{ ...old, qty }]);
    await okPatch(s, (w) => { assert.equal(w.addKeyItem({ item_id: KW, category: 'equipment', name_en: 'New', enhance_level: 4 }), true); });
    const d = await reopen(s, adapter);
    const up = d.inventory.items.at(-1);
    const { obtained_at_iso, ...rest } = up;
    assert.equal(typeof obtained_at_iso, 'string');
    assert.deepEqual(rest, { ...old, enhance_level: 4, name_en: 'New', category: 'equipment', key_item: true, from_floor: 80 });
    assert.equal(d.inventory.items.length, qty === 1 ? 1 : 2);
    if (qty > 1) assert.deepEqual(d.inventory.items[0], { ...old, qty: 2 });
    assert.equal(d.key_items.length, 0);
  }
});

test('addItem 不併進舊候選：另開一筆，count 是總和', async () => {
  const old = { item_id: 'x', qty: 2, x_note: 'keep' };
  const { adapter, s } = seededDoc([old]);
  await okPatch(s, (w) => {
    w.addItem('x', 3, { category: 'material' });
    w.addItem('x', 1);
    assert.equal(w.count('x'), 6);
  });
  const d = await reopen(s, adapter);
  assert.deepEqual(d.inventory.items, [old, { item_id: 'x', qty: 4, category: 'material', key_item: false }]);
  assert.equal(hasKeyItem(d, 'x'), true);
});

test('已分類未標記的舊存檔：當一般物品，可堆疊並補 key_item: false，不會被搬走', async () => {
  const old = { item_id: 'x', qty: 2, category: 'material' };
  const { adapter, s } = seededDoc([old]);
  assert.equal(hasKeyItem(stored(adapter), 'x'), false);
  await okPatch(s, (w) => {
    assert.equal(w.removeKeyItem('x', { reason: 'story' }), false);
    assert.equal(w.addKeyItem({ item_id: 'x' }), true);
  });
  assert.deepEqual(stored(adapter).inventory.items, [old]);
  const other = seededDoc([old]);
  await okPatch(other.s, (w) => { w.addItem('x', 1); });
  assert.deepEqual((await reopen(other.s, other.adapter)).inventory.items, [{ ...old, qty: 3, key_item: false }]);
});

test('items 裡舊有的 from_floor、obtained_at_iso 不驗證型別，照樣讀寫', async () => {
  const old = { item_id: 'x', qty: 1, from_floor: 'town', obtained_at_iso: 0 };
  const { adapter, s } = seededDoc([old]);
  await okPatch(s, (w) => { w.setFlag('flag_f080_x', true); });
  assert.deepEqual((await reopen(s, adapter)).inventory.items, [old]);
});

// ---------- 暫存模式（startTemp）----------
// 舊鍵讀不到：getItem 丟例外；所有呼叫都記錄下來
const blockedLegacy = () => {
  const calls = [];
  return {
    calls,
    getItem: (k) => { calls.push(['get', k]); throw new Error('denied'); },
    setItem: (k) => { calls.push(['set', k]); throw new Error('denied'); },
    removeItem: (k) => { calls.push(['remove', k]); },
  };
};
// 記錄所有寫入的主檔後端
const spyAdapter = () => {
  const a = memoryAdapter();
  const writes = [];
  const update = a.update.bind(a);
  a.update = (fn, key) => update((raw) => { const o = fn(raw); for (const [k] of o?.puts || []) writes.push(k); return o; }, key);
  a.writes = writes;
  return a;
};
const tempSession = async (extra = {}) => {
  const legacy = blockedLegacy();
  const adapter = spyAdapter();
  const posts = [];
  let issues = 0;
  const s = openSave({ floor: 24, adapter, legacy, channel: { postMessage: (m) => posts.push(m), addEventListener() {}, removeEventListener() {} }, dev: false, storage: null, onStorageIssue: () => issues++, ...extra });
  return { legacy, adapter, posts, s, issues: () => issues };
};
const fakeDl = () => {
  let name = null;
  return {
    get name() { return name; },
    opts: {
      document: { createElement: () => { const a = { click() { name = a.download; }, remove() {} }; return a; }, body: { appendChild() {} } },
      URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
      Blob: class { constructor(p) { this.size = p.join('').length; this.parts = p; } },
    },
  };
};

test('暫存：startTemp 回傳暫存狀態，主檔不寫、舊鍵不碰、不廣播、不呼叫 onStorageIssue', async () => {
  const { legacy, adapter, posts, s, issues } = await tempSession();
  assert.equal((await s.load()).reason, 'legacy-unreadable');
  const before = legacy.calls.length;
  const t = await s.startTemp();
  assert.equal(typeof SAVE.TEMP_NOTICE?.zh, 'string');
  assert.equal(t.ok, true);
  assert.equal(t.status, 'empty');
  assert.equal(t.temp, true);
  assert.equal(t.backend, 'temp');
  assert.equal(t.persistent, false);
  assert.equal(t.notice, SAVE.TEMP_NOTICE);
  const l0 = await s.load();
  assert.equal(l0.status, 'empty');
  assert.equal(l0.temp, true);
  assert.equal(l0.notice, SAVE.TEMP_NOTICE);
  const r = await s.patch((w) => w.setFlag('flag_f024_x', true));
  assert.equal(r.ok, true);
  assert.equal(r.temp, true);
  assert.equal(r.persistent, false);
  assert.equal(r.notice, SAVE.TEMP_NOTICE);
  const r2 = await s.patch((w) => w.setFlag('flag_f024_y', true));
  assert.equal(r2.ok, true);
  const l = await s.load();
  assert.equal(l.status, 'ok');
  assert.equal(l.doc.world_flags.flag_f024_y, true);
  assert.equal(l.notice, SAVE.TEMP_NOTICE);
  const st = await s.storageStatus();
  assert.deepEqual([st.backend, st.persistent, st.temp, st.reason, st.notice], ['temp', false, true, 'legacy-unreadable', SAVE.TEMP_NOTICE]);
  const rep = await s.replace(null, { confirmed: true });
  assert.equal(rep.ok, true);
  assert.equal(rep.notice, SAVE.TEMP_NOTICE);
  await s.backupStatus();
  assert.equal((await s.exportFile(fakeDl().opts)).ok, true);
  assert.equal(legacy.calls.length, before, '暫存期間一次舊鍵呼叫都沒有');
  assert.equal(adapter.writes.length, 0, '正式主檔後端沒有任何寫入');
  assert.equal(adapter.map.size, 0);
  assert.equal(posts.length, 0);
  assert.equal(issues(), 0);
});

test('暫存：importFile 只換暫存內容，exportFile 預設檔名加 -temp，自訂檔名不改', async () => {
  const { legacy, adapter, s } = await tempSession();
  await s.load();
  await s.startTemp();
  await s.patch((w) => w.setFlag('flag_f024_x', true));
  const dl = fakeDl();
  const e = await s.exportFile(dl.opts);
  assert.match(e.filename, /-temp\.sao\.json$/);
  assert.equal(e.restorable, true);
  const dl2 = fakeDl();
  assert.equal((await s.exportFile({ ...dl2.opts, filename: 'mine.sao.json' })).filename, 'mine.sao.json');
  const n = legacy.calls.length;
  const imp = await s.importFile({ size: FIXTURE.length, text: async () => FIXTURE }, { confirmed: true });
  assert.equal(imp.ok, true);
  assert.equal(imp.temp, true);
  assert.equal(legacy.calls.length, n);
  assert.equal(adapter.map.size, 0);
});

test('暫存：前置條件', async () => {
  // 沒遇過 legacy-unreadable
  const a = openSave({ floor: 24, adapter: memoryAdapter(), legacy: fakeLocalStorage(), channel: null, dev: false });
  const ra = await a.startTemp();
  assert.deepEqual([ra.ok, ra.status, ra.reason], [false, 'rejected', 'not-needed']);
  // 主檔有內容
  const raw = JSON.stringify(createDefault(24));
  const b = openSave({ floor: 24, adapter: memoryAdapter(new Map([[SLOT, raw]])), legacy: blockedLegacy(), channel: null, dev: false });
  await b.load();
  assert.equal((await b.startTemp()).reason, 'not-needed');
  // 先遇過再有主檔：另一個分頁在這之間寫了主檔
  const m = new Map();
  const c = openSave({ floor: 24, adapter: memoryAdapter(m), legacy: blockedLegacy(), channel: null, dev: false });
  assert.equal((await c.load()).reason, 'legacy-unreadable');
  m.set(SLOT, raw);
  assert.equal((await c.startTemp()).reason, 'main-exists');
  // 已降級
  const d = openSave({ floor: 24, legacy: blockedLegacy(), channel: null, dev: false, storage: null, indexedDB: { open() { throw new Error('nope'); } } });
  await d.load();
  assert.equal((await d.startTemp()).reason, 'degraded');
  // 唯讀 session
  const e = openSave({ floor: 24, adapter: memoryAdapter(), legacy: blockedLegacy(), channel: null, dev: false, readOnly: true });
  await e.load();
  assert.equal((await e.startTemp()).reason, 'session');
});

test('暫存：重複呼叫不重置內容；舊鍵恢復後新 session 照常匯入，暫存內容不出現', async () => {
  const m = new Map();
  const ls = fakeLocalStorage();
  let blocked = true;
  const legacy = { getItem: (k) => { if (blocked) throw new Error('denied'); return ls.getItem(k); }, setItem: (k, v) => ls.setItem(k, v) };
  const s1 = openSave({ floor: 24, adapter: memoryAdapter(m), legacy, channel: null, dev: false });
  await s1.load();
  await s1.startTemp();
  await s1.patch((w) => w.setFlag('flag_f024_temp_only', true));
  assert.equal((await s1.startTemp()).ok, true);
  assert.equal((await s1.load()).doc.world_flags.flag_f024_temp_only, true);
  blocked = false;
  assert.equal((await s1.load()).temp, true, '同一個 session 仍是暫存');
  assert.equal(ls.m.size, 0, '舊鍵沒被寫');
  const old = createDefault(24); old.world_flags.flag_f024_old = true;
  ls.m.set(LEGACY_KEY, JSON.stringify(old));
  assert.equal(m.size, 0);
  const s2 = openSave({ floor: 24, adapter: memoryAdapter(m), legacy, channel: null, dev: false });
  const l = await s2.load();
  assert.equal(l.source, 'legacy');
  assert.equal(l.doc.world_flags.flag_f024_old, true);
  assert.equal(l.doc.world_flags.flag_f024_temp_only, undefined);
  assert.equal(l.temp, undefined);
});

// ---------- 暫存模式：切換和讀寫的順序、通知、結果欄位 ----------
const tick = () => new Promise((r) => setImmediate(r));
// 死結保護：逾時就失敗
const within = (p, ms = 2000) => {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('逾時（疑似死結）')), ms); })]).finally(() => clearTimeout(t));
};
// 可控制時序的後端：update 的回呼一律非同步才跑，可暫停；read 也可暫停或丟例外
const slowAdapter = () => {
  const base = memoryAdapter();
  const gate = () => {
    let open = null, wait = null;
    return { waiting: 0, hold() { wait = new Promise((r) => { open = r; }); }, release() { wait = null; open?.(); }, async pass() { if (wait) { this.waiting++; await wait; } } };
  };
  const a = {
    durable: true, map: base.map, updates: gate(), reads: gate(), failRead: false,
    async read(key) {
      await a.reads.pass();
      if (a.failRead) { a.failRead = false; throw new Error('read failed'); }
      return base.read(key);
    },
    async update(fn, key) { await null; await a.updates.pass(); return base.update(fn, key); },
  };
  return a;
};
const OLD_RAW = (() => { const d = createDefault(24, 'OLD'); d.world_flags.flag_f024_old = true; return JSON.stringify(d); })();
// 有舊進度、但暫時讀不到的舊鍵
const gatedLegacy = () => {
  const ls = fakeLocalStorage({ [LEGACY_KEY]: OLD_RAW });
  const l = {
    blocked: true,
    raw: () => ls.m.get(LEGACY_KEY),
    getItem: (k) => { if (l.blocked) throw new Error('denied'); return ls.getItem(k); },
    setItem: (k, v) => { if (l.blocked) throw new Error('denied'); ls.setItem(k, v); },
  };
  return l;
};
const gated = async (extra = {}) => {
  const adapter = slowAdapter();
  const legacy = gatedLegacy();
  const posts = [];
  let issues = 0;
  const s = openSave({ floor: 24, adapter, legacy, dev: false, storage: null, onStorageIssue: () => issues++, channel: { postMessage: (m) => posts.push(m), addEventListener() {}, removeEventListener() {} }, ...extra });
  assert.equal((await s.load()).reason, 'legacy-unreadable');
  return { adapter, legacy, posts, s, issues: () => issues };
};
const fileOf = (text) => ({ size: text.length, text: async () => text });
const IMPORTED = (() => { const d = createDefault(24, 'IMPORTED'); d.world_flags.flag_f024_new = true; return JSON.stringify(d); })();
// 三種寫入：run 回傳 promise，calls 是 patch 回呼次數，check 驗證暫存內容
const WRITERS = {
  patch: (s, c) => s.patch((w) => { c.calls++; w.setFlag('flag_f024_new', true); }),
  replace: (s) => s.replace(IMPORTED, { confirmed: true }),
  importFile: (s) => s.importFile(fileOf(IMPORTED), { confirmed: true }),
};
const assertTempResult = (r) => assert.deepEqual([r.ok, r.temp, r.backend, r.persistent, r.notice], [true, true, 'temp', false, SAVE.TEMP_NOTICE]);
// 切換後另開一般 session（舊鍵恢復可讀）：讀回舊進度，正常寫入後鏡像帶著舊進度
const assertOldProgressSurvives = async (adapter, legacy) => {
  assert.equal(adapter.map.size, 0, '正式主檔仍是空的');
  assert.equal(legacy.raw(), OLD_RAW, '舊鍵原文不動');
  legacy.blocked = false;
  const next = openSave({ floor: 24, adapter, legacy, channel: null, dev: false, storage: null });
  const l = await next.load();
  assert.equal(l.source, 'legacy');
  assert.equal(l.doc.world_flags.flag_f024_old, true);
  assert.equal((await markFlag(next)).ok, true);
  assert.equal(JSON.parse(legacy.raw()).world_flags.flag_f024_old, true);
};

for (const [name, write] of Object.entries(WRITERS)) {
  test(`切換前已開始的 ${name}：照正式庫規則檢查舊鍵，不把內容寫進正式主檔`, async () => {
    const { adapter, legacy, s } = await gated();
    const c = { calls: 0 };
    adapter.updates.hold();
    const op = write(s, c);
    await tick();
    assert.equal(adapter.updates.waiting, 1, '交易已排入');
    const sw = s.startTemp();
    await tick();
    adapter.updates.release();
    const [r, t] = await within(Promise.all([op, sw]));
    assert.equal(adapter.map.size, 0, '正式主檔仍是空的');
    assert.deepEqual([r.ok, r.status, r.reason, r.temp], [false, 'unavailable', 'legacy-unreadable', undefined]);
    assert.ok(c.calls <= 1);
    assert.equal(t.ok, true);
    const l = await s.load();
    assert.deepEqual([l.status, l.temp, l.backend, l.persistent], ['empty', true, 'temp', false]);
    await assertOldProgressSurvives(adapter, legacy);
  });

  for (const [when, during] of [['切換中', true], ['切換後', false]]) {
    test(`${when}呼叫 ${name}：寫進暫存`, async () => {
      const { adapter, legacy, s } = await gated();
      const c = { calls: 0 };
      let op, sw;
      if (during) {
        adapter.reads.hold();
        sw = s.startTemp();
        await tick();
        op = write(s, c);
        await tick();
        assert.equal(c.calls, 0, '切換完成前不執行');
        adapter.reads.release();
      } else {
        sw = s.startTemp();
        await sw;
        op = write(s, c);
      }
      const [r, t] = await within(Promise.all([op, sw]));
      assert.equal(t.ok, true);
      assertTempResult(r);
      const l = await s.load();
      assert.deepEqual([l.status, l.temp, l.backend, l.persistent], ['ok', true, 'temp', false]);
      assert.equal(l.doc.world_flags.flag_f024_new, true, '暫存讀得到');
      assert.equal(c.calls, name === 'patch' ? 1 : 0);
      await assertOldProgressSurvives(adapter, legacy);
    });
  }

  test(`切換前已開始的 ${name} 寫進正式主檔：startTemp 回 main-exists`, async () => {
    const { adapter, legacy, s, posts } = await gated();
    const c = { calls: 0 };
    adapter.updates.hold();
    const op = write(s, c);
    await tick();
    const sw = s.startTemp();
    await tick();
    legacy.blocked = false;
    adapter.updates.release();
    const [r, t] = await within(Promise.all([op, sw]));
    assert.deepEqual([r.ok, r.temp, r.backend, r.persistent], [true, undefined, 'custom', true]);
    assert.deepEqual([t.ok, t.reason], [false, 'main-exists']);
    assert.equal(stored(adapter).world_flags.flag_f024_new, true);
    const l = await s.load();
    assert.deepEqual([l.status, l.temp, l.backend, l.persistent], ['ok', undefined, 'custom', true]);
    assert.equal(l.doc.world_flags.flag_f024_new, true);
    assert.equal(posts.length, 1);
    assert.ok(c.calls <= 1);
  });
}

test('importFile 還在讀檔時切換：匯入先照正式流程做完，才切換', async () => {
  for (const readable of [false, true]) {
    const { adapter, legacy, s } = await gated();
    legacy.blocked = !readable;
    let done;
    const op = s.importFile({ size: 10, text: () => new Promise((r) => { done = r; }) }, { confirmed: true });
    const sw = s.startTemp();
    await tick();
    done(IMPORTED);
    const [r, t] = await within(Promise.all([op, sw]));
    if (readable) {
      assert.deepEqual([r.ok, r.temp, t.reason], [true, undefined, 'main-exists']);
      assert.equal(stored(adapter).player.handle, 'IMPORTED');
    } else {
      assert.deepEqual([r.ok, r.reason, r.temp, t.ok], [false, 'legacy-unreadable', undefined, true]);
      assertTempResult(await s.importFile(fileOf(IMPORTED), { confirmed: true }));
      await assertOldProgressSurvives(adapter, legacy);
    }
  }
});

test('存、存、切換、存：依呼叫順序，切換前送出的都照正式流程', async () => {
  for (const readable of [false, true]) {
    const { adapter, legacy, s } = await gated();
    legacy.blocked = !readable;
    const put = (n) => s.patch((w) => w.setFlag(`flag_f024_${n}`, true));
    const [a, b, t, c] = await within(Promise.all([put('a'), put('b'), s.startTemp(), put('c')]));
    if (readable) {
      assert.deepEqual([a, b, c].map((r) => [r.ok, r.temp]), Array(3).fill([true, undefined]));
      assert.equal(t.reason, 'main-exists');
      const f = stored(adapter).world_flags;
      assert.deepEqual([f.flag_f024_old, f.flag_f024_a, f.flag_f024_b, f.flag_f024_c], [true, true, true, true]);
    } else {
      assert.deepEqual([a.reason, b.reason, t.ok], ['legacy-unreadable', 'legacy-unreadable', true]);
      assertTempResult(c);
      assert.equal(adapter.map.size, 0);
    }
  }
});

test('切換中呼叫 load、exportFile、isUnlocked、第二個 startTemp 都會結束', async () => {
  const { adapter, s } = await gated();
  adapter.reads.hold();
  const sw = s.startTemp();
  await tick();
  const dl = fakeDl();
  const all = Promise.all([s.load(), s.exportFile(dl.opts), s.isUnlocked(1), s.startTemp(), s.exportJSON(), s.backupStatus()]);
  adapter.reads.release();
  const [t1, [l, e, u, t2, json, b]] = await within(Promise.all([sw, all]));
  assert.equal(t1.ok, true);
  assert.equal(t2.ok, true);
  assert.equal(l.temp, true);
  assert.equal(e.status, 'empty');
  assert.equal(u, true);
  assert.equal(json, null);
  assert.equal(b.persistent, false);
});

test('兩個 startTemp 中間夾寫入：都正常結束，暫存內容不重置', async () => {
  const { adapter, s } = await gated();
  adapter.reads.hold();
  const a = s.startTemp();
  const p = s.patch((w) => w.setFlag('flag_f024_new', true));
  const b = s.startTemp();
  await tick();
  adapter.reads.release();
  const [ra, rp, rb] = await within(Promise.all([a, p, b]));
  assert.deepEqual([ra.ok, rp.ok, rb.ok], [true, true, true]);
  assert.equal((await within(s.startTemp())).status, 'ok');
  assert.equal((await s.load()).doc.world_flags.flag_f024_new, true);
});

test('切換前已開始的 load 匯入時主檔已被別人寫入：內部重讀不死結', async () => {
  const { adapter, legacy, s } = await gated();
  legacy.blocked = false;
  adapter.updates.hold();
  const op = s.load();
  await tick();
  const sw = s.startTemp();
  await tick();
  adapter.map.set(SLOT, IMPORTED);
  adapter.updates.release();
  const [l, t] = await within(Promise.all([op, sw]));
  assert.equal(l.doc.player.handle, 'IMPORTED');
  assert.equal(t.reason, 'main-exists');
});

test('切換被拒：等待中的寫入照正式流程走，之後仍可操作', async () => {
  const { adapter, s } = await gated();
  adapter.map.set(SLOT, IMPORTED);
  adapter.reads.hold();
  const sw = s.startTemp();
  await tick();
  const op = markFlag(s);
  adapter.reads.release();
  const [t, r] = await within(Promise.all([sw, op]));
  assert.deepEqual([t.ok, t.reason], [false, 'main-exists']);
  assert.deepEqual([r.ok, r.temp, r.backend, r.persistent], [true, undefined, 'custom', true]);
  assert.equal(stored(adapter).world_flags.flag_f024_mark, true);
  assert.equal((await within(s.load())).status, 'ok');
});

test('切換時讀主檔丟例外：回 degraded，後續操作仍可用', async () => {
  const { adapter, s } = await gated();
  adapter.failRead = true;
  assert.equal((await within(s.startTemp())).reason, 'degraded');
  const r = await within(markFlag(s));
  assert.deepEqual([r.ok, r.backend, r.persistent], [true, 'memory', false]);
  assert.equal((await within(s.load())).doc.world_flags.flag_f024_mark, true);
});

// 甲的正式交易還沒跑，乙就送出，而且會讀取失敗：乙要等甲做完，才讓 session 降級
const degradeWhileQueued = async (write, readable) => {
  const ctx = await gated();
  const c = { calls: 0 };
  ctx.legacy.blocked = !readable;
  ctx.adapter.updates.hold();
  const op = write(ctx.s, c);
  await tick();
  assert.equal(ctx.adapter.updates.waiting, 1, '交易已排入');
  ctx.adapter.failRead = true;
  const next = ctx.s.exportJSON();
  await tick();
  assert.equal((await ctx.s.storageStatus()).persistent, true, '甲還沒做完，不能先降級');
  ctx.adapter.updates.release();
  const [r] = await within(Promise.all([op, next]));
  assert.equal((await ctx.s.storageStatus()).persistent, false);
  assert.ok(c.calls <= 1);
  assert.equal(ctx.issues(), 1);
  return { ...ctx, r };
};
for (const [name, write] of Object.entries(WRITERS)) {
  test(`後一個操作會降級時，先送出的 ${name} 仍要檢查舊鍵`, async () => {
    const { adapter, legacy, posts, r } = await degradeWhileQueued(write, false);
    assert.equal(adapter.map.size, 0, '舊鍵讀不到就不建立正式主檔');
    assert.equal(legacy.raw(), OLD_RAW, '沒寫入就不鏡像');
    assert.equal(posts.length, 0);
    assert.deepEqual([r.ok, r.reason], [false, 'legacy-unreadable']);
  });
  test(`後一個操作會降級時，先送出的 ${name} 照正式流程做完`, async () => {
    const { adapter, legacy, posts, r } = await degradeWhileQueued(write, true);
    assert.deepEqual([r.ok, r.backend, r.persistent, r.temp, r.notice], [true, 'custom', true, undefined, undefined]);
    assert.equal(stored(adapter).world_flags.flag_f024_new, true);
    assert.equal(JSON.parse(legacy.raw()).world_flags.flag_f024_new, true, '照常鏡像');
    assert.equal(posts.length, 1, '照常廣播');
    const kept = [...adapter.map.values()].filter((v) => v === OLD_RAW).length;
    if (name === 'patch') assert.equal(stored(adapter).world_flags.flag_f024_old, true, '舊進度有匯入');
    else assert.equal(kept, 1, '舊鍵原文有進隔離區');
  });
}
test('後一個操作會降級時，先送出的 load 照正式流程匯入', async () => {
  const { adapter, r } = await degradeWhileQueued((s) => s.load(), true);
  assert.deepEqual([r.status, r.source, r.backend, r.persistent, r.notice], ['ok', 'legacy', 'custom', true, undefined]);
  assert.equal(stored(adapter).world_flags.flag_f024_old, true);
});

// 共用的假頻道：和 BroadcastChannel 一樣，送出的訊息只給其他端
const fakeBus = () => {
  const ends = [];
  return () => {
    const handlers = new Set();
    const end = {
      handlers,
      postMessage: (data) => { for (const o of ends) if (o !== end) for (const h of o.handlers) h({ data }); },
      addEventListener: (_, h) => handlers.add(h),
      removeEventListener: (_, h) => handlers.delete(h),
      close: () => assert.fail('不能關掉外部頻道'),
    };
    ends.push(end);
    return end;
  };
};

test('一般分頁雙向通知、取消訂閱照舊；降級分頁照樣收通知', async () => {
  const bus = fakeBus();
  const m = memoryAdapter();
  const a = quiet(m, { channel: bus() });
  const b = quiet(m, { channel: bus() });
  const got = { a: 0, b: 0 };
  a.onChange(() => got.a++);
  const offB = b.onChange(() => got.b++);
  await markFlag(a);
  await markFlag(b);
  assert.deepEqual(got, { a: 1, b: 1 });
  offB();
  await markFlag(a);
  assert.equal(got.b, 1);
  let n = 0;
  const d = quiet(undefined, { channel: bus(), indexedDB: { open() { throw new Error('nope'); } } });
  d.onChange(() => n++);
  await d.load();
  await markFlag(a);
  assert.equal(n, 1);
  a.close(); b.close(); d.close();
});

test('暫存分頁不收正式分頁的通知，也不送出；進入前後註冊的都擋', async () => {
  const bus = fakeBus();
  const { s } = await gated({ channel: bus() });
  const other = quiet(memoryAdapter(), { channel: bus() });
  let temp = 0, normal = 0;
  s.onChange(() => temp++);
  other.onChange(() => normal++);
  await markFlag(other);
  assert.equal(temp, 1, '進入暫存前照常通知');
  assert.equal((await s.startTemp()).ok, true);
  const off = s.onChange(() => temp++);
  await markFlag(other);
  assert.equal(temp, 1);
  assert.equal((await markFlag(s)).ok, true);
  assert.equal(normal, 0);
  off(); s.close();
});

test('暫存中的成功和失敗結果都帶模式欄位', async () => {
  const { s } = await gated();
  await s.startTemp();
  const newer = JSON.stringify({ ...createDefault(24), schema_version: '2.0' });
  const cases = {
    'patch 參數無效': [() => s.patch(null), 'rejected', /needs a function/],
    'patch 寫別層旗標': [() => s.patch((w) => w.setFlag('flag_f025_x', true)), 'rejected', /may only write/],
    'patch 回呼丟錯': [() => s.patch(() => { throw new Error('boom'); }), 'rejected', /boom/],
    'patch 非同步回呼': [() => s.patch(async () => {}), 'rejected', /synchronous/],
    'replace 沒確認': [() => s.replace(null), 'rejected', /confirmation/],
    'replace 壞 JSON': [() => s.replace('{', { confirmed: true }), 'unusable', /./],
    'replace 較新主版本': [() => s.replace(newer, { confirmed: true }), 'readonly', /./],
    'importFile 沒確認': [() => s.importFile(fileOf(IMPORTED)), 'rejected', /confirmation/],
    'importFile 不是檔案': [() => s.importFile({}, { confirmed: true }), 'rejected', /not a file/],
    'importFile 太大': [() => s.importFile({ size: MAX_IMPORT_BYTES + 1, text: async () => '' }, { confirmed: true }), 'rejected', /too large/],
    'importFile 讀檔失敗': [() => s.importFile({ size: 1, text: async () => { throw new Error('io'); } }, { confirmed: true }), 'rejected', /io/],
    'importFile 壞內容': [() => s.importFile(fileOf('{'), { confirmed: true }), 'unusable', /./],
  };
  for (const [name, [run, status, reason]] of Object.entries(cases)) {
    const r = await run();
    assert.deepEqual([r.ok, r.status, r.temp, r.backend, r.persistent, r.notice], [false, status, true, 'temp', false, SAVE.TEMP_NOTICE], name);
    assert.match(r.reason, reason, name);
  }
});

test('非暫存的失敗結果和沒切換成功的 startTemp 不加模式欄位', async () => {
  const { s } = session(24);
  assert.deepEqual(await s.patch(null), { ok: false, status: 'rejected', reason: 'patch needs a function' });
  assert.deepEqual(await s.importFile({}, { confirmed: true }), { ok: false, status: 'rejected', reason: 'not a file' });
  assert.deepEqual(await s.startTemp(), { ok: false, status: 'rejected', reason: 'not-needed' });
});

// ---------- 建議的續玩位置 progression.resume ----------
// 同一個 adapter 開不同樓層的 session
const floorsOn = (adapter, ...floors) => floors.map((floor) => openSave({ floor, adapter, legacy: null, channel: null, dev: false }));
const resumeSetup = async () => {
  const adapter = memoryAdapter(new Map([[SLOT, FIXTURE]]));
  const [a, b] = floorsOn(adapter, 80, 81);
  assert.equal((await a.patch((w) => w.enterFloor({ scene: 'camp', safePoint: 'fire' }))).ok, true);
  assert.deepEqual(stored(adapter).progression.resume, { floor: 80, scene: 'camp', safe_point: 'fire' }, '前置：已記下安全點');
  return { adapter, a, b };
};

test('續玩位置：enterFloor 帶參數時和 current_floor 同一次寫入三個欄位', async () => {
  const { adapter } = await resumeSetup();
  const d = stored(adapter);
  assert.equal(d.progression.current_floor, 80);
  assert.deepEqual(d.progression.resume, { floor: 80, scene: 'camp', safe_point: 'fire' });
  assert.equal(d.save_meta.rev, 1, '只寫了一次');
  assert.deepEqual(diffPaths(JSON.parse(FIXTURE), d).sort(),
    ['key_items', 'progression.current_floor', 'progression.resume', 'save_meta', 'saved_at_iso']);
  upstreamValid(d);
});

test('續玩位置：同一層不帶參數再呼叫 enterFloor() 保留 resume', async () => {
  const { adapter, a } = await resumeSetup();
  for (const call of [(w) => w.enterFloor(), (w) => w.enterFloor({})]) {
    assert.equal((await a.patch(call)).ok, true);
    assert.deepEqual(stored(adapter).progression.resume, { floor: 80, scene: 'camp', safe_point: 'fire' });
  }
  upstreamValid(stored(adapter));
});

test('續玩位置：別的樓層不帶參數呼叫 enterFloor() 清掉 resume', async () => {
  for (const call of [(w) => w.enterFloor(), (w) => w.enterFloor({})]) {
    const { adapter, b } = await resumeSetup();
    assert.equal((await b.patch(call)).ok, true);
    const d = stored(adapter);
    assert.equal(d.progression.current_floor, 81);
    assert.equal('resume' in d.progression, false);
    upstreamValid(d);
  }
});

test('續玩位置：別的樓層帶參數呼叫時整個換掉', async () => {
  const { adapter, b } = await resumeSetup();
  assert.equal((await b.patch((w) => w.enterFloor({ scene: 'harbor' }))).ok, true);
  const d = stored(adapter);
  assert.equal(d.progression.current_floor, 81);
  assert.deepEqual(d.progression.resume, { floor: 81, scene: 'harbor', safe_point: null });
  upstreamValid(d);
});

test('續玩位置：只給 scene 或只給 safePoint，另一個是 null', async () => {
  const { adapter, a } = await resumeSetup();
  await a.patch((w) => w.enterFloor({ scene: 'tower' }));
  assert.deepEqual(stored(adapter).progression.resume, { floor: 80, scene: 'tower', safe_point: null });
  await a.patch((w) => w.enterFloor({ safePoint: 'gate' }));
  assert.deepEqual(stored(adapter).progression.resume, { floor: 80, scene: null, safe_point: 'gate' });
  upstreamValid(stored(adapter));
});

test('續玩位置：型別錯時 patch 回 rejected，整筆不寫', async () => {
  const { adapter, b } = await resumeSetup();
  const before = adapter.map.get(SLOT);
  for (const bad of [{ scene: 3 }, { safePoint: true }, { scene: 'ok', safePoint: {} }, null, 'camp', 5, []]) {
    await rejected(b.patch((w) => w.enterFloor(bad)), /enterFloor/);
    assert.equal(adapter.map.get(SLOT), before, JSON.stringify(bad));
  }
  // 樓層自己接住錯誤時，enterFloor 也不能只寫一半
  let caught;
  await b.patch((w) => { try { w.enterFloor({ scene: 3 }); } catch (e) { caught = e; } });
  assert.ok(caught instanceof TypeError);
  assert.equal(stored(adapter).progression.current_floor, 80);
  assert.deepEqual(stored(adapter).progression.resume, { floor: 80, scene: 'camp', safe_point: 'fire' });
});

test('resumePoint：對得上回副本，對不上、沒有 resume、doc 是 null 或缺欄位回 null', async () => {
  const { adapter } = await resumeSetup();
  const d = stored(adapter);
  const got = resumePoint(d);
  assert.deepEqual(got, { floor: 80, scene: 'camp', safe_point: 'fire' });
  got.scene = 'changed';
  assert.equal(d.progression.resume.scene, 'camp', '回傳的是副本');
  d.progression.current_floor = 81;
  assert.equal(resumePoint(d), null);
  for (const doc of [JSON.parse(FIXTURE), null, undefined, {}, { progression: {} }, { progression: { resume: {} } }, { progression: { resume: null, current_floor: 1 } }])
    assert.equal(resumePoint(doc), null, JSON.stringify(doc));
});

test('resumePoint：直接傳入不完整或型別錯的 resume 回 null，明確的 null 照常回傳', () => {
  const at = (resume) => resumePoint({ progression: { current_floor: 80, resume } });
  const good = { floor: 80, scene: 'camp', safe_point: 'fire' };
  for (const bad of [
    { floor: 80 }, { floor: 80, scene: 'camp' }, { floor: 80, safe_point: 'fire' }, { scene: 'camp', safe_point: 'fire' },
    { ...good, scene: 123 }, { ...good, safe_point: { id: 'fire' } }, { ...good, scene: undefined }, { ...good, floor: '80' }, [], 'camp',
  ]) assert.equal(at(bad), null, JSON.stringify(bad));
  assert.deepEqual(at({ floor: 80, scene: null, safe_point: null }), { floor: 80, scene: null, safe_point: null });
  assert.deepEqual(at({ ...good, extra: 1 }), good, '只回傳三個欄位');
});

// 直接執行 README 的範例函式，文件和測試不會各說各話
test('README 的 pickResume：跨層同名、不存在或繼承來的名稱都回入口', async () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const src = /^function pickResume\([\s\S]*?^\}/m.exec(readme.replace(/\r\n/g, '\n'))?.[0];
  assert.ok(src, 'README 要有 pickResume 範例');
  const pickResume = new Function(`${src}; return pickResume;`)();
  const scenes = { entrance: { safePoints: {} }, camp: { safePoints: { fire: {} } }, harbor: { safePoints: { dock: {} } } };
  const pick = (at, floor = 80) => pickResume(at, floor, scenes);
  const entrance = { scene: 'entrance', safePoint: null };
  const at = (scene, safe_point = null, floor = 80) => ({ floor, scene, safe_point });

  assert.deepEqual(pick(at('camp', 'fire')), { scene: 'camp', safePoint: 'fire' });
  assert.deepEqual(pick(at('camp')), { scene: 'camp', safePoint: null });
  assert.deepEqual(pick(at('camp', 'fire', 81)), entrance, '別層的同名場景');
  for (const bad of [null, at(null), at(null, 'fire'), at('gone', 'fire'), at('toString'), at('constructor'), at('__proto__')])
    assert.deepEqual(pick(bad), entrance, JSON.stringify(bad));
  for (const sp of ['gone', 'dock', 'toString']) assert.deepEqual(pick(at('camp', sp)), { scene: 'camp', safePoint: null }, sp);

  // 81 層記下 camp 後改開 80 層：存檔還停在 81 層，80 層不能用它
  const adapter = memoryAdapter(new Map([[SLOT, FIXTURE]]));
  const [a, b] = floorsOn(adapter, 80, 81);
  assert.equal((await b.patch((w) => w.enterFloor({ scene: 'camp', safePoint: 'fire' }))).ok, true);
  const p = resumePoint((await a.load()).doc);
  assert.equal(p.floor, 81);
  assert.deepEqual(pick(p), entrance);
  assert.deepEqual(pick(p, 81), { scene: 'camp', safePoint: 'fire' });
});

// 執行 README 載入時的那幾行；between 在 load() 之後、patch() 之前執行，模擬另一個分頁剛好存檔
test('README 的續玩範例：用寫入當下的位置，沒寫成功時用 load() 讀到的', async () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const pick = /^function pickResume\([\s\S]*?^\}/m.exec(readme)?.[0];
  const lines = /^const \{ doc \} = await save\.load\(\);\n[\s\S]*?(?=\n\n)/m.exec(readme)?.[0];
  assert.ok(pick && lines, 'README 要有續玩範例');
  const AsyncFunction = (async () => {}).constructor;
  const run = new AsyncFunction('save', 'resumePoint', 'FLOOR', 'scenes', `${pick}\n${lines}\nreturn start;`);
  const scenes = { entrance: { safePoints: {} }, camp: { safePoints: { fire: {}, well: {} } } };
  const start = (s, floor, between = async () => {}) => run({
    load: async () => { const r = await s.load(); await between(); return r; },
    patch: (fn) => s.patch(fn),
  }, resumePoint, floor, scenes);

  const { adapter, a, b } = await resumeSetup();
  const [other] = floorsOn(adapter, 80);
  assert.deepEqual(await start(a, 80), { scene: 'camp', safePoint: 'fire' });
  const moved = () => other.patch((w) => w.enterFloor({ scene: 'camp', safePoint: 'well' }));
  assert.deepEqual(await start(a, 80, moved), { scene: 'camp', safePoint: 'well' }, '另一個分頁剛存的安全點');
  assert.deepEqual(stored(adapter).progression.resume, { floor: 80, scene: 'camp', safe_point: 'well' }, '範例不會洗掉安全點');

  const viewer = openSave({ floor: 80, adapter, legacy: null, channel: null, readOnly: true });
  assert.deepEqual(await start(viewer, 80), { scene: 'camp', safePoint: 'well' }, '唯讀時用 load() 讀到的');

  const entrance = { scene: 'entrance', safePoint: null };
  // 別層還在用不認得 resume 的舊版模組：只改了目前樓層，沒清掉這一層的位置
  const old = stored(adapter);
  old.progression.current_floor = 81;
  const [mixed] = floorsOn(memoryAdapter(new Map([[SLOT, JSON.stringify(old)]])), 80);
  assert.deepEqual(await start(mixed, 80), entrance, '先讀位置，再呼叫 enterFloor()');
  assert.deepEqual(await start(b, 81), entrance, '從別層過來');
  assert.deepEqual(await start(session(80, {}).s, 80), entrance, '沒有存檔');
});

test('續玩位置：沒有 resume 的既有存檔照常讀寫，不會自動長出 resume', async () => {
  const { adapter, s } = session(80, { raw: FIXTURE });
  assert.equal((await s.load()).status, 'ok');
  await s.patch((w) => w.enterFloor());
  await s.patch((w) => w.setFlag('flag_f080_x', true));
  assert.equal('resume' in stored(adapter).progression, false);
  const fresh = session(80, {});
  await fresh.s.patch((w) => w.enterFloor());
  assert.equal('resume' in stored(fresh.adapter).progression, false);
  upstreamValid(stored(adapter));
});

test('續玩位置：validate() 接受與拒絕的結果和 save-schema 一致（案例同 test_save_schema.py）', () => {
  const ok = { floor: 80, scene: 'camp', safe_point: 'fire' };
  const good = [ok, { floor: 1, scene: null, safe_point: null }, { floor: 100, scene: '', safe_point: null }, { ...ok, x_note: 1 }];
  const bad = [
    { ...ok, floor: 0 }, { ...ok, floor: 101 }, { ...ok, floor: 1.5 }, { ...ok, floor: '80' },
    { scene: 'camp', safe_point: 'fire' }, { floor: 80, safe_point: 'fire' }, { floor: 80, scene: 'camp' },
    { ...ok, scene: 3 }, { ...ok, safe_point: false }, null, 'camp', [],
  ];
  const withResume = (resume) => {
    const d = createDefault(80);
    d.progression.resume = resume;
    return inspect(JSON.stringify(d)).status;
  };
  for (const r of good) assert.equal(withResume(r), 'ok', JSON.stringify(r));
  for (const r of bad) assert.equal(withResume(r), 'unusable', JSON.stringify(r));
});

// ---------- 轉不成文字的錯誤物件 ----------
// 後端、舊鍵、樓層回呼或檔案讀取丟出的東西，連轉成文字都會丟例外時，公開方法仍不丟例外，降級要做完
const oddErrors = {
  沒有原型: () => Object.create(null),
  getter丟錯: () => Object.defineProperties({}, { message: { get() { throw new Error('boom'); } }, name: { get() { throw new Error('boom'); } } }),
};
for (const [label, odd] of Object.entries(oddErrors)) {
  test(`後端丟出轉不成文字的錯誤（${label}）：降級做完，之後的寫入不寫進壞掉的後端`, async () => {
    const map = new Map();
    let failLeft = 2;
    const adapter = {
      async read(k = SLOT) { return map.get(k) ?? null; },
      async update(fn, k = SLOT) {
        if (failLeft > 0) { failLeft--; throw odd(); }
        const out = fn(map.get(k) ?? null);
        for (const [kk, v] of out?.puts || []) map.set(kk, v);
        return out?.result;
      },
    };
    const issues = [];
    const s = quiet(adapter, { onStorageIssue: (i) => issues.push(i) });
    const p1 = await s.patch((w) => w.setFlag('flag_f024_a', true));
    assert.equal(p1.ok, true);
    assert.equal(p1.persistent, false);
    assert.equal(p1.backend, 'memory');
    assert.equal(issues.length, 1);
    assert.equal(typeof issues[0].reason, 'string');
    const p2 = await s.patch((w) => w.setFlag('flag_f024_b', true));
    assert.equal(p2.ok, true);
    assert.equal(p2.persistent, false);
    assert.equal(map.has(SLOT), false, '降級後不再寫進原本的後端');
    const st = await s.storageStatus();
    assert.equal(st.backend, 'memory');
    assert.equal(typeof st.reason, 'string');
    const r = await s.load();
    assert.deepEqual(Object.keys(r.doc.world_flags).sort(), ['flag_f024_a', 'flag_f024_b']);
  });

  test(`樓層回呼、舊鍵、匯入檔丟出轉不成文字的錯誤（${label}）：回結果物件，不降級`, async () => {
    const issues = [];
    const s = quiet(memoryAdapter(), { onStorageIssue: (i) => issues.push(i) });
    const p = await s.patch(() => { throw odd(); });
    assert.equal(p.ok, false);
    assert.equal(p.status, 'rejected');
    assert.equal(typeof p.reason, 'string');
    assert.equal(issues.length, 0, '樓層的錯不算儲存裝置出問題');
    assert.equal((await s.storageStatus()).persistent, true);

    const leg = { getItem() { throw odd(); }, setItem() {} };
    const r = await quiet(memoryAdapter(), { legacy: leg }).load();
    assert.equal(r.status, 'unavailable');
    assert.equal(r.reason, 'legacy-unreadable');

    const im = await s.importFile({ size: 1, text: async () => { throw odd(); } }, { confirmed: true });
    assert.equal(im.ok, false);
    assert.equal(typeof im.reason, 'string');
  });
}

// ---------- 移除後自動卸下、一般物品和舊劇情物品的區分 ----------
// 回呼裡的 assert 失敗會被 patch 轉成 rejected，一定要在外面確認 ok
const seeded = (items = [], equipped = {}, key_items = []) => {
  const d = createDefault(80, 'T');
  d.inventory.items = items;
  d.key_items = key_items;
  Object.assign(d.inventory.equipped, equipped);
  return session(80, { raw: JSON.stringify(d) });
};
const story = { reason: 'story-turn-in' };

test('移除最後一件裝備：指著它的欄位全部卸下，別的欄位不動；還有同 ID 裝備時不卸下', async () => {
  const { adapter, s } = seeded();
  await okPatch(s, (w) => {
    for (const durability of [10, 20]) w.addItem('blade-x', 1, { category: 'equipment', durability });
    w.addItem('boots-y', 1, { category: 'equipment' });
    w.equip('main_hand', 'blade-x'); w.equip('off_hand', 'blade-x'); w.equip('boots', 'boots-y');
  });
  await okPatch(s, (w) => { assert.equal(w.removeItem('blade-x'), true); });
  assert.equal(stored(adapter).inventory.equipped.main_hand, 'blade-x', '還有一把');
  assert.equal(stored(adapter).inventory.equipped.off_hand, 'blade-x', '還有一把');
  await okPatch(s, (w) => {
    assert.equal(w.removeItem('blade-x', 2), false, '不夠就不扣');
    assert.equal(w.get().inventory.equipped.main_hand, 'blade-x', '沒扣就不卸下');
    assert.equal(w.removeItem('blade-x'), true);
  });
  const { equipped } = (await reopen(s, adapter)).inventory;
  assert.deepEqual([equipped.main_hand, equipped.off_hand, equipped.boots], [null, null, 'boots-y']);
});

test('裝備沒了、只剩同 ID 素材時卸下；本來就不是裝備的，全部移除才卸下', async () => {
  const mat = { item_id: 'x', qty: 2, category: 'material' };
  const a = seeded([mat, { item_id: 'x', qty: 1, category: 'equipment' }], { main_hand: 'x' });
  await okPatch(a.s, (w) => { assert.equal(w.removeItem('x'), true); });
  assert.deepEqual(stored(a.adapter).inventory.items, [mat]);
  assert.equal((await reopen(a.s, a.adapter)).inventory.equipped.main_hand, null);

  const b = seeded([mat], { accessory: 'x' });
  await okPatch(b.s, (w) => { assert.equal(w.removeItem('x'), true); });
  assert.equal(stored(b.adapter).inventory.equipped.accessory, 'x');
  await okPatch(b.s, (w) => { assert.equal(w.removeItem('x'), true); });
  assert.equal((await reopen(b.s, b.adapter)).inventory.equipped.accessory, null);
});

test('劇情物品裝備後交出去：卸下，重新開檔仍是 null；同 ID 還有一般裝備時不卸下', async () => {
  const { adapter, s } = seeded();
  await okPatch(s, (w) => { assert.equal(w.addKeyItem({ item_id: 'relic' }), true); w.equip('main_hand', 'relic'); });
  await okPatch(s, (w) => { assert.equal(w.removeKeyItem('relic', story), true); });
  assert.equal((await reopen(s, adapter)).inventory.equipped.main_hand, null);

  // 舊資料：還放在 items 裡的劇情物品
  const old = seeded([{ item_id: 'relic', qty: 1, key_item: true }], { main_hand: 'relic' });
  await okPatch(old.s, (w) => { assert.equal(w.removeKeyItem('relic', story), true); });
  assert.equal((await reopen(old.s, old.adapter)).inventory.equipped.main_hand, null);

  // 只剩同 ID 的素材，不算還能裝備
  const mat = seeded([{ item_id: 'relic', qty: 2, category: 'material' }], { main_hand: 'relic' }, [{ item_id: 'relic', qty: 1 }]);
  await okPatch(mat.s, (w) => { assert.equal(w.removeKeyItem('relic', story), true); });
  assert.equal((await reopen(mat.s, mat.adapter)).inventory.equipped.main_hand, null);

  const both = seeded([{ item_id: 'relic', qty: 1, category: 'equipment' }], { main_hand: 'relic' }, [{ item_id: 'relic', qty: 1 }]);
  await okPatch(both.s, (w) => { assert.equal(w.removeKeyItem('relic', story), true); });
  assert.equal((await reopen(both.s, both.adapter)).inventory.equipped.main_hand, 'relic');
});

test('removeItem 先扣一般物品，最後才扣沒標記也沒分類的舊物品（可能是劇情物品）', async () => {
  const old = { item_id: 'x', qty: 1 };
  const mat = { item_id: 'x', qty: 2, category: 'material', key_item: false };
  const gear = { item_id: 'x', qty: 1, category: 'equipment', durability: 80, key_item: false };
  const left = async (items, qty) => {
    const { adapter, s } = seeded(structuredClone(items));
    await okPatch(s, (w) => { assert.equal(w.removeItem('x', qty), true); });
    return (await reopen(s, adapter)).inventory.items.filter((it) => it.item_id === 'x');
  };
  for (const items of [[mat, old], [old, mat]]) {
    assert.deepEqual(await left(items, 2), [old], '一般物品扣完，舊物品還在');
    assert.deepEqual(await left(items, 3), [], '全部要扣時才扣到舊物品');
  }
  assert.deepEqual(await left([gear, old, mat], 3), [old], '分成多筆的一般物品都先扣');
  assert.deepEqual(await left([gear, { ...gear, durability: 5 }], 1), [gear], '同是一般物品時照舊從後面扣');
});

test('addItem 製作者不同就分開放，署名不會弄丟；同一個人做的照樣疊', async () => {
  const { adapter, s } = seeded();
  await okPatch(s, (w) => {
    for (const crafted_by of ['A', 'B', 'A', null, undefined]) w.addItem('x', 1, { category: 'equipment', ...(crafted_by === undefined ? {} : { crafted_by }) });
  });
  const items = (await reopen(s, adapter)).inventory.items.filter((it) => it.item_id === 'x');
  assert.deepEqual(items.map((it) => [it.crafted_by, it.qty]), [['A', 2], ['B', 1], [null, 2]]);
});

test('removeItem 同名裝備先扣強化等級低的，和排列順序無關；要扣到夠為止', async () => {
  const gear = (level, durability = 100) => ({ item_id: 'x', qty: 1, category: 'equipment', durability, key_item: false, ...(level == null ? {} : { enhance_level: level }) });
  const left = async (items, qty = 1) => {
    const { adapter, s } = seeded(structuredClone(items), { main_hand: 'x' });
    await okPatch(s, (w) => { assert.equal(w.removeItem('x', qty), true); });
    const { inventory } = await reopen(s, adapter);
    return [inventory.items.filter((it) => it.item_id === 'x'), inventory.equipped.main_hand];
  };
  const plain = gear(), plus3 = gear(3), plus10 = gear(10, 5);
  for (const items of [[plain, plus10], [plus10, plain]]) assert.deepEqual(await left(items), [[plus10], 'x']);
  for (const items of [[plus3, plain, plus10], [plus10, plus3, plain], [plain, plus10, plus3]]) assert.deepEqual(await left(items, 2), [[plus10], 'x']);
  assert.deepEqual(await left([plus10, plain], 2), [[], null], '全部要扣時照樣扣完');
  assert.deepEqual(await left([gear(0, 1), gear(null, 2)]), [[gear(0, 1)], 'x'], '沒寫等級和 0 一樣，從後面扣');
  assert.deepEqual(await left([{ ...plain, qty: 3 }, plus10], 2), [[plain, plus10], 'x'], '疊在一起的只扣數量');
  const old = { item_id: 'x', qty: 1 };
  assert.deepEqual(await left([old, plus10]), [[old], 'x'], '沒標記也沒分類的舊物品仍然最後扣');
});

test('裝著沒標記也沒分類的舊物品：移除後只剩同 ID 素材就卸下，還有舊物品、劇情物品或裝備時不卸下', async () => {
  const old = { item_id: 'x', qty: 1 };
  const mat = { item_id: 'x', qty: 1, category: 'material', key_item: false };
  const hand = async (items, remove, key_items) => {
    const { adapter, s } = seeded(structuredClone(items), { main_hand: 'x' }, key_items);
    await okPatch(s, (w) => { assert.equal(remove(w), true); });
    return (await reopen(s, adapter)).inventory.equipped.main_hand;
  };
  const give = (w) => w.removeKeyItem('x', story);
  const sell = (w) => w.removeItem('x'); // 先扣一般物品
  assert.equal(await hand([old, mat], give), null, '交出後只剩素材');
  assert.equal(await hand([mat, old], sell), 'x', '扣的是素材，舊物品還在');
  assert.equal(await hand([mat, old], (w) => w.removeItem('x', 2)), null, '全部扣完');
  assert.equal(await hand([{ ...old, qty: 2 }, mat], give), 'x', '還有一件舊物品');
  assert.equal(await hand([old, mat], sell), 'x', '扣的是素材');
  assert.equal(await hand([old, mat], give, [{ item_id: 'x', qty: 1 }]), 'x', '移除 key_items[] 那件，舊物品還在');
  assert.equal(await hand([old, { ...mat, category: 'equipment' }], give), 'x', '還有裝備');
});

test('addKeyItem 把裝著的舊資料搬進 key_items[]：玩家仍持有，不卸下', async () => {
  const { adapter, s } = seeded([{ item_id: 'relic', qty: 1 }], { main_hand: 'relic' });
  await okPatch(s, (w) => { assert.equal(w.addKeyItem({ item_id: 'relic' }), true); });
  const d = await reopen(s, adapter);
  assert.equal(d.inventory.items.length, 0);
  assert.equal(d.key_items.length, 1);
  assert.equal(d.inventory.equipped.main_hand, 'relic');
});

test('整筆被拒絕時裝備欄不動', async () => {
  const { adapter, s } = seeded([{ item_id: 'x', qty: 1, category: 'equipment' }], { main_hand: 'x' });
  await rejected(s.patch((w) => { w.removeItem('x'); throw new Error('stop'); }), /stop/);
  assert.equal(stored(adapter).inventory.equipped.main_hand, 'x');
});

test('addItem 新建的物品寫入 key_item: false，不算劇情物品', async () => {
  const { adapter, s } = seeded();
  await okPatch(s, (w) => {
    w.addItem('blade-x', 1, { category: 'equipment', durability: 43 });
    w.addItem('plain', 1);
    for (const id of ['blade-x', 'plain']) {
      assert.equal(w.hasKeyItem(id), false);
      assert.equal(w.removeKeyItem(id, story), false);
    }
  });
  const d = await reopen(s, adapter);
  assert.deepEqual(d.inventory.items.map((it) => it.key_item), [false, false]);
  upstreamValid(d);
});

test('先有同 ID 一般裝備再發劇情物品：原裝備的耐久、強化和裝備欄都保留', async () => {
  const general = { item_id: 'blade-x', qty: 1, category: 'equipment', durability: 43, enhance_level: 3 };
  for (const it of [general, { ...general, key_item: false }]) {
    const { adapter, s } = seeded([it], { main_hand: 'blade-x' });
    await okPatch(s, (w) => {
      assert.equal(w.hasKeyItem('blade-x'), false);
      assert.equal(w.removeKeyItem('blade-x', story), false);
      assert.equal(w.addKeyItem({ item_id: 'blade-x' }), true);
      assert.equal(w.addKeyItem({ item_id: 'blade-x' }), false);
    });
    const d = await reopen(s, adapter);
    assert.deepEqual(d.inventory.items, [it]);
    assert.equal(d.key_items.length, 1);
    assert.equal(d.inventory.equipped.main_hand, 'blade-x');
  }
});

test('addItem 不併進沒標記也沒分類的舊資料：另開一筆，count 是總和', async () => {
  const old = { item_id: 'x', qty: 2, x_note: 'keep' };
  const { adapter, s } = seeded([old]);
  await okPatch(s, (w) => {
    w.addItem('x', 3, { category: 'material' });
    w.addItem('x', 1);
    assert.equal(w.count('x'), 6);
  });
  const d = await reopen(s, adapter);
  assert.deepEqual(d.inventory.items, [old, { item_id: 'x', qty: 4, category: 'material', key_item: false }]);
  assert.equal(hasKeyItem(d, 'x'), true, '舊資料仍是劇情物品候選');
});

test('已分類未標記的舊資料：照常堆疊，補上 key_item: false 和缺的欄位', async () => {
  const { adapter, s } = seeded([{ item_id: 'x', qty: 2, category: 'material' }]);
  await okPatch(s, (w) => { w.addItem('x', 1, { name_zh: '礦石' }); });
  assert.deepEqual((await reopen(s, adapter)).inventory.items, [{ item_id: 'x', qty: 3, category: 'material', name_zh: '礦石', key_item: false }]);
});

// ---------- 匯出：延後撤銷、BOM、大小臨界 ----------
const exportEnv = () => {
  const ev = { events: [], file: null };
  const link = { click() { ev.events.push('click'); }, remove() {} };
  ev.env = {
    document: { body: { appendChild() {} }, createElement: () => link },
    URL: { createObjectURL(b) { ev.file = b; return 'blob:x'; }, revokeObjectURL(u) { ev.events.push(`revoke:${u}`); } },
    Blob,
  };
  return ev;
};

test('exportFile 點擊當下不撤銷網址，延後一段時間才撤銷', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ev = exportEnv();
  const { s } = session(80, { raw: FIXTURE });
  assert.equal((await s.exportFile(ev.env)).ok, true);
  t.mock.timers.tick(59999);
  assert.deepEqual(ev.events, ['click'], '還沒撤銷');
  t.mock.timers.tick(1);
  assert.deepEqual(ev.events, ['click', 'revoke:blob:x']);
});

test('主檔原文以 BOM 開頭：匯出回報可匯回，同一個 Blob 真的匯得進去', async () => {
  const ev = exportEnv();
  const { s } = session(80, { raw: `\uFEFF${FIXTURE}` });
  const r = await s.exportFile(ev.env);
  assert.equal(r.ok, true);
  assert.equal(r.restorable, true);
  assert.equal(r.bytes, Buffer.byteLength(`\uFEFF${FIXTURE}`), '大小仍是原始位元組');
  const back = await session(21, {}).s.importFile(ev.file, { confirmed: true });
  assert.equal(back.ok, true);
});

test('匯出大小臨界：剛好上限可匯回，多 1 位元組不能；中文大小等於實際 UTF-8 位元組', async () => {
  const a = memoryAdapter();
  const s = quiet(a);
  await s.patch((w) => w.setWorld({ text: '雲' }));
  const base = Buffer.byteLength(a.map.get(SLOT));
  for (const [extra, ok] of [[0, true], [1, false]]) {
    await s.patch((w) => w.setWorld({ text: '雲' + 'a'.repeat(MAX_IMPORT_BYTES - base + extra) }));
    const ev = exportEnv();
    const r = await s.exportFile(ev.env);
    assert.equal(r.bytes, MAX_IMPORT_BYTES + extra);
    assert.equal(r.bytes, Buffer.byteLength(a.map.get(SLOT)), 'bytes 等於實際 UTF-8 位元組數');
    assert.equal(r.restorable, ok);
    if (!ok) { assert.equal(r.reason, 'too large'); assert.equal(r.limit, MAX_IMPORT_BYTES); }
    const back = await quiet(memoryAdapter()).importFile(ev.file, { confirmed: true });
    assert.equal(back.ok, ok);
    if (!ok) assert.equal(back.reason, 'too large');
  }
});

// ---------- 別的分頁升級資料庫（versionchange） ----------
// 最小的假 indexedDB：close() 之後不能再開交易，進行中的交易照常完成（和瀏覽器一樣）
function fakeIDB(doc) {
  const data = new Map(doc ? [[SLOT, JSON.stringify(doc)]] : []);
  const conns = [];
  const ctl = { gate: null, opened: 0 }; // gate：讓已開始的交易先停在讀取，模擬前面還有別的交易
  const indexedDB = {
    open() {
      const conn = {
        closed: false,
        close() { conn.closed = true; },
        createObjectStore() {},
        transaction() {
          if (conn.closed) throw Object.assign(new Error('The database connection is closing.'), { name: 'InvalidStateError' });
          const tx = { abort: () => setImmediate(() => tx.onabort?.()) };
          const gate = ctl.gate;
          ctl.opened++;
          tx.objectStore = () => ({
            get(k) { const q = {}; Promise.resolve(gate).then(() => setImmediate(() => { q.result = data.get(k); q.onsuccess?.(); setImmediate(() => tx.oncomplete?.()); })); return q; },
            put(v, k) { data.set(k, v); },
          });
          return tx;
        },
      };
      conns.push(conn);
      const r = { result: conn };
      setImmediate(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  };
  return { indexedDB, data, conns, ctl, stored: () => data.get(SLOT), upgrade: () => conns.forEach((c) => c.onversionchange?.({ newVersion: 2 })) };
}
for (const fallback of ['memory', 'readonly']) for (const own of [true, false]) {
  test(`別的分頁升級資料庫：關掉舊連線，下一次寫入走降級流程（fallback: ${fallback}，${own ? '模組自己開' : '傳入 idbAdapter'}）`, async () => {
    const f = fakeIDB(sample());
    const issues = [];
    const src = own ? { indexedDB: f.indexedDB } : {};
    const s = quiet(own ? undefined : idbAdapter({ indexedDB: f.indexedDB }), { ...src, fallback, onStorageIssue: (i) => issues.push(i) });
    assert.equal((await s.load()).status, 'ok');
    f.upgrade();
    assert.deepEqual(f.conns.map((c) => c.closed), [true], '立刻關閉，不擋新版');
    const before = f.stored();
    const p = await markFlag(s);
    if (fallback === 'memory') { assert.equal(p.ok, true); assert.equal(p.persistent, false); } else assert.equal(p.status, 'readonly');
    assert.equal(f.stored(), before, '不再寫正式主檔');
    assert.equal((await s.load()).doc.player.handle, 'MAIN', '以讀到過的內容繼續');
    assert.equal(issues.length, 1);
  });
}
test('別的分頁升級資料庫時正在寫入：那一筆照常存進正式主檔，之後仍讀得到', async () => {
  const f = fakeIDB(sample());
  const s = quiet(undefined, { indexedDB: f.indexedDB });
  await s.load();
  const p = await s.patch((w) => { f.upgrade(); w.setFlag('flag_f024_x', true); });
  assert.equal(p.ok, true);
  assert.equal(p.persistent, true, '已存進正式主檔');
  assert.equal(JSON.parse(f.stored()).world_flags.flag_f024_x, true);
  assert.equal((await s.load()).doc.world_flags.flag_f024_x, true, '降級後仍以這份內容繼續');
});
// 第一筆的交易已開始、還沒讀到主檔時，別的分頁升級資料庫，接著又送出後面的操作
const duringUpgrade = async (f, first, ...rest) => {
  let release;
  f.ctl.gate = new Promise((ok) => { release = ok; });
  const before = f.ctl.opened;
  const jobs = [first()];
  while (f.ctl.opened === before) await new Promise(setImmediate);
  f.upgrade();
  jobs.push(...rest.map((go) => go()));
  for (let i = 0; i < 5; i++) await new Promise(setImmediate);
  release();
  return Promise.all(jobs);
};
for (const fallback of ['memory', 'readonly']) {
  test(`升級時第一筆還沒寫完就送出後面的讀寫：全部依序完成，進度不倒退（fallback: ${fallback}）`, async () => {
    const start = sample();
    start.player.col = 10;
    const f = fakeIDB(start);
    let issues = 0, ran = 0;
    const s = quiet(undefined, { indexedDB: f.indexedDB, fallback, onStorageIssue: () => issues++ });
    await s.load();
    const [quest, seen, plus, json] = await duringUpgrade(f,
      () => s.patch((w) => { ran++; w.setPlayer({ col: w.get().player.col + 500 }); w.addKeyItem({ item_id: 'quest' }); }),
      () => s.load(),
      () => s.patch((w) => { ran++; w.setPlayer({ col: w.get().player.col + 1 }); }),
      () => s.exportJSON());
    assert.equal(quest.ok, true);
    assert.equal(quest.persistent, true, '第一筆已存進正式主檔');
    assert.equal(seen.doc.player.col, 510);
    const main = JSON.parse(f.stored());
    assert.equal(main.player.col, 510);
    assert.equal(hasKeyItem(main, 'quest'), true);
    const mem = fallback === 'memory';
    if (mem) { assert.equal(plus.ok, true); assert.equal(plus.persistent, false); } else assert.equal(plus.status, 'readonly');
    for (const d of [JSON.parse(json), (await s.load()).doc]) {
      assert.equal(d.player.col, mem ? 511 : 510);
      assert.equal(hasKeyItem(d, 'quest'), true);
    }
    assert.equal(ran, mem ? 2 : 1, '每個回呼只跑一次');
    assert.equal(issues, 1);
  });
}
for (const [name, text, status] of [
  ['可以匯入', JSON.stringify(Object.assign(createDefault(15, 'OLD'), { world_flags: { flag_f015_a: true } })), 'ok'],
  ['讀不到', null, 'unavailable'], ['壞掉', '{broken', 'unusable'], ['版本太新', JSON.stringify({ ...createDefault(15), schema_version: '2.0' }), 'readonly'],
]) {
  const legacy = () => ({ getItem() { if (text === null) throw new Error('denied'); return text; }, setItem() {} });
  test(`首次建檔時遇到升級，舊鍵${name}：照樣先檢查舊鍵`, async () => {
    const f = fakeIDB();
    const s = quiet(undefined, { indexedDB: f.indexedDB, legacy: legacy() });
    await s.storageStatus();
    const [r] = await duringUpgrade(f, () => markFlag(s), () => s.load());
    assert.equal(r.status, status);
    if (status === 'ok') {
      const d = JSON.parse(f.stored());
      assert.equal(d.player.handle, 'OLD');
      assert.equal(d.world_flags.flag_f015_a, true);
    } else assert.equal(f.stored(), undefined, '不建立主檔');
  });
  test(`首次確認替換時遇到升級，舊鍵${name}：先保全舊鍵原文`, async () => {
    const f = fakeIDB();
    const s = quiet(undefined, { indexedDB: f.indexedDB, legacy: legacy() });
    await s.storageStatus();
    const [r] = await duringUpgrade(f, () => s.replace(null, { confirmed: true }), () => s.load());
    const kept = [...f.data].filter(([k]) => k.startsWith('quarantine-legacy')).map(([, v]) => v);
    if (text === null) { assert.equal(r.status, 'unavailable'); assert.equal(f.data.size, 0); }
    else { assert.equal(r.quarantined, true); assert.deepEqual(kept, [text]); assert.equal(r.persistent, true); }
  });
}
test('前一個操作失敗或被拒絕，不會擋住後面的操作', async () => {
  const s = quiet(mapOf(sample()));
  const r = await Promise.all([s.patch(() => { throw new Error('no'); }), s.importFile({ text: async () => '{' }, { confirmed: true }), markFlag(s), s.load()]);
  assert.deepEqual(r.map((x) => x.status), ['rejected', 'unusable', 'ok', 'ok']);
  // 頁面給的下載環境壞掉時 exportFile 會丟例外，後面照常
  const broken = s.exportFile({ document: { createElement() { throw new Error('no dom'); } }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob });
  const next = markFlag(s);
  await assert.rejects(broken, /no dom/);
  assert.equal((await next).ok, true);
});
test('importFile 呼叫時就排好順序：讀檔較慢，後面的讀寫仍作用在匯入的內容上', { timeout: 5000 }, async () => {
  const start = sample();
  start.player.col = 1;
  const next = sample('IMPORTED');
  next.player.col = 100;
  const add = (w) => w.setPlayer({ col: w.get().player.col + 1 });
  const slow = { text: () => new Promise((ok) => setTimeout(ok, 30, JSON.stringify(next))) };
  for (const file of [new Blob([JSON.stringify(next)]), slow]) {
    const a = mapOf(start);
    const s = quiet(a);
    const [, imported, patched, seen] = await Promise.all([s.patch(add), s.importFile(file, { confirmed: true }), s.patch(add), s.load()]);
    assert.equal(imported.ok, true);
    assert.equal(patched.doc.player.col, 101);
    assert.equal(seen.doc.player.col, 101);
    assert.equal(stored(a).player.col, 101);
    const kept = [...a.map].filter(([k]) => k.startsWith('quarantine')).map(([, v]) => JSON.parse(v).player.col);
    assert.deepEqual(kept, [2], '隔離區是匯入前的完整進度');
  }
  // 讀檔失敗只影響匯入，後面照常
  const s = quiet(mapOf(start));
  const [bad, ok] = await Promise.all([s.importFile({ text: async () => { throw new Error('gone'); } }, { confirmed: true }), s.patch(add)]);
  assert.equal(bad.status, 'rejected');
  assert.equal(ok.doc.player.col, 2);
});
test('主檔剛好被別的分頁先建立時，load() 重讀那一份，不會卡住', { timeout: 5000 }, async () => {
  const a = memoryAdapter();
  const update = a.update.bind(a);
  a.update = async (fn, key) => { if (!a.map.has(SLOT)) a.map.set(SLOT, JSON.stringify(sample('OTHER'))); return update(fn, key); };
  const s = quiet(a, { legacy: countingLegacy(JSON.stringify(createDefault(15, 'OLD'))) });
  assert.equal((await s.load()).doc.player.handle, 'OTHER');
});
test('同一個 ID、分類不同的一般物品分成兩筆，不併進第一種分類', async () => {
  for (const [a, b] of [['material', 'equipment'], ['equipment', 'material']]) {
    const { adapter, s } = seeded([]);
    await okPatch(s, (w) => { w.addItem('x', 1, { category: a }); w.addItem('x', 1, { category: b }); w.addItem('x', 2, { category: a }); w.addItem('x', 1); });
    const items = (await reopen(s, adapter)).inventory.items.filter((it) => it.item_id === 'x');
    assert.deepEqual(items.map((it) => [it.category, it.qty]), [[a, 4], [b, 1]]);
  }
});

// ---------- 正式主檔是空的時，匯出還沒匯入的舊鍵原文 ----------
const NEWER_MAJOR = JSON.stringify({ ...createDefault(15, 'OLD'), schema_version: '2.0' });
// 記下真正放進下載檔案的內容
const catchFile = () => {
  let blob = null;
  return {
    text: async () => (blob ? blob.text() : null),
    env: { document: { body: { appendChild() {} }, createElement: () => ({ click() {}, remove() {} }) }, URL: { createObjectURL(b) { blob = b; return 'blob:x'; }, revokeObjectURL() {} }, Blob },
  };
};

test('舊鍵壞掉或版本較新、主檔是空的：exportFile、exportJSON 給出舊鍵原文，什麼都不寫', async () => {
  for (const [raw, status, reason] of [['{broken 舊進度', 'unusable', 'unusable:json'], ['\uFEFF{broken', 'unusable', 'unusable:json'], [NEWER_MAJOR, 'readonly', 'newer-major']]) {
    for (const loadFirst of [true, false]) for (const readOnly of [false, true]) {
      const legacy = fakeLocalStorage({ [LEGACY_KEY]: raw });
      const { adapter, s } = session(80, { legacy, readOnly });
      if (loadFirst) { const l = await s.load(); assert.deepEqual([l.status, l.source], [status, 'legacy']); }
      const f = catchFile();
      const r = await s.exportFile(f.env);
      assert.deepEqual([r.ok, r.restorable, r.reason, r.source, r.persistent], [true, false, reason, 'legacy', true]);
      assert.equal(r.bytes, Buffer.byteLength(raw));
      if (!raw.startsWith('\uFEFF')) assert.equal(await f.text(), raw, '檔案內容就是舊鍵原文');
      assert.equal(await s.exportJSON(), raw);
      assert.equal(adapter.map.size, 0, '不建立主檔，也不留匯出紀錄');
      assert.deepEqual([...legacy.m], [[LEGACY_KEY, raw]], '舊鍵不動');
    }
  }
});

test('舊鍵能用但還沒匯入：匯出的是舊進度，之後 load() 照常匯入，備份提醒仍在', async () => {
  const raw = JSON.stringify(createDefault(15, 'OLD'));
  const { adapter, s } = session(80, { legacy: fakeLocalStorage({ [LEGACY_KEY]: raw }) });
  const f = catchFile();
  const r = await s.exportFile(f.env);
  assert.deepEqual([r.ok, r.restorable, r.source], [true, true, 'legacy']);
  assert.equal(await f.text(), raw);
  assert.equal(adapter.map.size, 0);
  assert.equal((await s.load()).doc.player.handle, 'OLD');
  assert.equal((await s.backupStatus()).changed_since_export, true);
  // 有主檔之後只匯出主檔，不帶 source
  const main = await s.exportFile(catchFile().env);
  assert.deepEqual([main.ok, main.source], [true, undefined]);
  assert.equal(await s.exportJSON(), adapter.map.get(SLOT));
});

test('舊鍵讀不到：exportFile 回 unavailable，不說成沒有存檔；沒有舊鍵才是 empty', async () => {
  const legacy = { getItem() { throw new Error('blocked'); }, setItem() { assert.fail('不能寫舊鍵'); } };
  const { adapter, s } = session(80, { legacy });
  const r = await s.exportFile(catchFile().env);
  assert.deepEqual(r, { ok: false, status: 'unavailable', reason: 'legacy-unreadable', source: 'legacy', notice: LEGACY_NOTICE });
  assert.equal(await s.exportJSON(), null);
  assert.equal(adapter.map.size, 0);
  for (const none of [null, fakeLocalStorage()]) {
    const e = session(80, { legacy: none }).s;
    assert.deepEqual(await e.exportFile(catchFile().env), { ok: false, status: 'empty', reason: 'empty' });
    assert.equal(await e.exportJSON(), null);
  }
});

test('有主檔、暫存中或已降級時，匯出不碰舊鍵', async () => {
  let reads = 0, broken = true;
  const legacy = { getItem(k) { if (k === LEGACY_KEY) reads++; if (broken) throw new Error('blocked'); return k === LEGACY_KEY ? '{broken' : null; }, setItem() {} };
  // 有主檔：主檔壞掉也只給主檔
  const main = session(80, { raw: '{main broken', legacy }).s;
  const f = catchFile();
  assert.deepEqual([(await main.exportFile(f.env)).source, await f.text(), await main.exportJSON()], [undefined, '{main broken', '{main broken']);
  assert.equal(reads, 0);
  // 暫存中
  const temp = session(80, { legacy }).s;
  await temp.load();
  assert.equal((await temp.startTemp()).ok, true);
  broken = false; reads = 0;
  assert.equal((await temp.exportFile(catchFile().env)).status, 'empty');
  assert.equal(await temp.exportJSON(), null);
  // 讀主檔出錯而降級
  const down = memoryAdapter();
  down.read = async () => { throw new Error('io'); };
  const s = openSave({ floor: 80, adapter: down, legacy, channel: null, dev: false });
  assert.equal((await s.exportFile(catchFile().env)).status, 'unavailable');
  assert.equal(await s.exportJSON(), null);
  assert.equal(reads, 0);
});

test('addKeyItem 把舊資料搬進 key_items[]：原本的名稱、備註、耐久和自訂欄位都保留', async () => {
  const rest = { name_zh: '舊笛', name_en: 'Old Flute', memo: '給妹妹的', durability: 7, enhance_level: 2, x_f021: { letters: ['a', 'b'] } };
  for (const mark of [{}, { key_item: true }]) for (const qty of [1, 2]) {
    const old = { item_id: 'x', qty, ...rest, ...mark };
    const { adapter, s } = seeded([old]);
    await okPatch(s, (w) => { assert.equal(w.addKeyItem({ item_id: 'x' }), true); });
    const d = await reopen(s, adapter);
    const { from_floor, obtained_at_iso, ...kept } = d.key_items[0];
    assert.deepEqual(kept, { item_id: 'x', qty: 1, ...rest }, `qty=${qty}`);
    assert.equal(from_floor, s.floor);
    assert.ok(obtained_at_iso);
    assert.deepEqual(d.inventory.items, qty === 1 ? [] : [{ ...old, qty: 1 }], '只搬一件，剩下的不變');
    upstreamValid(d);
  }
});

test('addKeyItem 搬舊資料時：這次給的名稱優先；沒有舊資料、只有一般物品時不帶別的欄位', async () => {
  const { adapter, s } = seeded([{ item_id: 'x', qty: 1, name_zh: '舊名', memo: 'm' }, { item_id: 'y', qty: 1, category: 'material', name_zh: '一般', memo: 'n' }]);
  await okPatch(s, (w) => { w.addKeyItem({ item_id: 'x', name_zh: '新名' }); w.addKeyItem({ item_id: 'y' }); w.addKeyItem({ item_id: 'z' }); });
  const d = await reopen(s, adapter);
  assert.deepEqual(d.key_items.map(({ from_floor, obtained_at_iso, ...k }) => k), [{ item_id: 'x', qty: 1, name_zh: '新名', memo: 'm' }, { item_id: 'y', qty: 1 }, { item_id: 'z', qty: 1 }]);
  assert.equal(d.inventory.items.length, 1, '同 ID 的一般物品留在原處');
});

// ---------- w.once：本層的舊進度只搬一次 ----------
const at = (floor, adapter, rest = {}) => openSave({ floor, adapter, legacy: null, channel: null, dev: false, ...rest });
const moveCol = (s, opts, name = 'old-save') => s.patch((w) => w.once(name, () => { w.addCol(100); }, opts));

test('once：第一次執行並在同一次寫入留下紀錄，之後不再執行', async () => {
  const a = memoryAdapter(), s = at(30, a);
  const r = await moveCol(s);
  assert.deepEqual([r.ok, r.value], [true, 'ran']);
  assert.deepEqual(stored(a).save_meta.moved_old, { f030: ['old-save'] });
  assert.equal((await moveCol(s)).value, 'already');
  assert.equal((await moveCol(at(30, a))).value, 'already', '換一個 session 也一樣');
  await s.patch((w) => w.setWorld({}));
  assert.equal((await moveCol(s)).value, 'already', '清掉本層狀態洗不掉紀錄');
  assert.equal(stored(a).player.col, 100);
  assert.equal('restarted_at' in stored(a).save_meta, false);
});

test('once：不同名稱、不同樓層各算一次', async () => {
  const a = memoryAdapter(), s = at(30, a);
  assert.equal((await moveCol(s, undefined, 'old-save')).value, 'ran');
  assert.equal((await s.patch((w) => w.once('casino', (same) => { assert.equal(same, w); same.addCol(100); }))).value, 'ran', '函式會收到同一個 w');
  assert.equal((await moveCol(at(85, a))).value, 'ran');
  assert.deepEqual(stored(a).save_meta.moved_old, { f030: ['old-save', 'casino'], f085: ['old-save'] });
  assert.equal(stored(a).player.col, 300);
});

test('once：兩個 session 同時呼叫，只有一個執行', async () => {
  const a = memoryAdapter(), p = at(30, a), q = at(30, a);
  await p.load(); await q.load();
  const values = (await Promise.all([moveCol(p), moveCol(q), moveCol(p)])).map((r) => r.value);
  assert.deepEqual(values.sort(), ['already', 'already', 'ran']);
  assert.equal(stored(a).player.col, 100);
});

test('once：函式丟錯、是非同步，或錯誤被呼叫端吃掉，都整筆不寫也不留紀錄', async () => {
  const a = memoryAdapter(), s = at(30, a);
  await s.patch((w) => w.enterFloor());
  const raw = a.map.get(SLOT);
  await rejected(s.patch((w) => w.once('old-save', () => { w.addCol(100); throw new Error('bad old save'); })), /bad old save/);
  await rejected(s.patch((w) => w.once('old-save', async () => { w.addCol(100); })), /synchronous/);
  await rejected(s.patch((w) => { try { w.once('old-save', () => { w.addCol(100); throw new Error('swallowed'); }); } catch { /* 樓層吃掉 */ } }), /swallowed/);
  await rejected(s.patch((w) => { w.once('old-save', () => w.addCol(100)); w.setFlag('flag_f094_x', true); }), /f094/);
  assert.equal(a.map.get(SLOT), raw);
  assert.equal((await moveCol(s)).value, 'ran', '下次可以再試');
});

test('MIGRATION 範例：好幾個舊鍵有一個讀不到，就整批不搬、不留紀錄；讀得到後完整搬一次', async () => {
  const guide = readFileSync(new URL('../MIGRATION.md', import.meta.url), 'utf8').replace(/\r/g, '');
  const readKey = /^function readKey\(key\) \{\n[\s\S]*?\n\}\n/m.exec(guide)[0];
  const readAll = /^  let col, bag;\n[\s\S]*?(?=\n  ```)/m.exec(guide)[0];
  const ls = fakeLocalStorage(), blocked = new Set();
  const view = { getItem: (k) => { if (blocked.has(k)) throw new Error('denied'); return ls.getItem(k); } };
  const readOld = new Function('localStorage', 'console', `${readKey}${readAll}\nreturn { col, bag };`);
  const move = async (s) => {
    const old = readOld(view, { warn() {} });
    if ('ok' in old) return old;
    return s.patch((w) => w.once('old-save', () => { if (old.col) w.addCol(old.col); if (old.bag) w.addCrystals('teleport', old.bag); }));
  };
  for (const key of ['f085.col', 'f085.bag']) {
    ls.setItem('f085.col', '700'); ls.setItem('f085.bag', '9');
    const a = memoryAdapter(), s = quiet(a, { floor: 85 });
    blocked.add(key);
    assert.deepEqual(await move(s), { ok: false, reason: 'old-unreadable' });
    assert.equal(a.map.size, 0, '讀不到時一個字都沒寫');
    blocked.clear();
    const before = createDefault(85, 'T').inventory.crystals.teleport ?? 0, r = await move(s);
    assert.deepEqual([r.value, r.doc.player.col, r.doc.inventory.crystals.teleport - before], ['ran', 700, 9]);
    assert.equal((await move(s)).value, 'already');
  }
  // 壞掉的鍵只略過那一個；全部沒有就不搬；0 算有
  ls.setItem('f085.col', '700'); ls.setItem('f085.bag', '{bad');
  assert.deepEqual(readOld(view, { warn() {} }), { col: 700, bag: null });
  assert.deepEqual(readOld({ getItem: () => null }, { warn() {} }), { ok: true });
  ls.setItem('f085.col', '0');
  assert.deepEqual(readOld(view, { warn() {} }), { col: 0, bag: null });
});

test('once：參數不對丟 TypeError', async () => {
  const s = at(30, memoryAdapter());
  for (const args of [[], [''], [1, () => {}], ['x'], ['x', 5], ['x', () => {}, null], ['x', () => {}, 'yes'], ['x', () => {}, { afterRestart: true }]]) await rejected(s.patch((w) => w.once(...args)), /once (needs|afterRestart)/);
});

test('once：依序呼叫兩個名稱各算一次；在 once 裡再呼叫 once 整筆不寫，錯誤被接住也一樣', async () => {
  const add = (w, n) => () => { w.addCol(n); };
  const a = memoryAdapter(), s = at(30, a);
  const both = (w) => [w.once('a', add(w, 10)), w.once('b', add(w, 25))];
  assert.deepEqual([(await s.patch(both)).value, (await at(30, a).patch(both)).value], [['ran', 'ran'], ['already', 'already']]);
  assert.deepEqual([stored(a).player.col, stored(a).save_meta.moved_old], [35, { f030: ['a', 'b'] }]);
  const raw = a.map.get(SLOT);
  const nest = {
    '不同名': (w) => w.once('c', () => { w.addCol(10); w.once('d', add(w, 25)); }),
    '同名': (w) => w.once('c', () => { w.addCol(10); w.once('c', add(w, 25)); }),
    '內層已經搬過': (w) => w.once('c', () => { w.addCol(10); w.once('a', add(w, 25)); }),
    '外層接住巢狀的錯': (w) => w.once('c', () => { w.addCol(10); try { w.once('d', add(w, 25)); } catch { /* 樓層吃掉 */ } }),
    '外層接住內層的錯': (w) => w.once('c', () => { w.addCol(10); try { w.once('d', () => { w.addCol(25); throw new Error('inner'); }); } catch { /* 樓層吃掉 */ } }),
  };
  for (const [what, fn] of Object.entries(nest)) {
    const r = await s.patch(fn);
    assert.deepEqual([r.ok, r.status, a.map.get(SLOT) === raw], [false, 'rejected', true], what);
    assert.match(r.reason, /inside another once/, what);
  }
  // 失敗後沒有留下紀錄：依序重試照常搬，各一次
  assert.equal((await moveCol(at(30, a), undefined, 'c')).value, 'ran');
  assert.equal((await moveCol(at(30, a), undefined, 'd')).value, 'ran');
  assert.equal(stored(a).player.col, 235);
});

test('once：等玩家回答時存檔被換掉（重新開始、匯入），舊的回答不算，要重問', async () => {
  const tick = () => new Promise((r) => setTimeout(r, 5)); // 重新開始的時間記到毫秒
  const other = createDefault(15, 'OTHER'); other.player.col = 110;
  const swaps = {
    restart: [(b) => b.replace(null, { confirmed: true }), 0],
    'import（沒有重新開始過的檔案）': [(b) => b.replace(JSON.stringify(other), { confirmed: true }), 110],
    'import（同一次重新開始之後的備份）': [(b, was) => b.replace(was, { confirmed: true }), 0],
  };
  for (const [what, [swap, col]] of Object.entries(swaps))
    for (const yes of [true, false]) {
      const a = memoryAdapter(), notices = [], s = at(30, a, { onReplaced: (n) => notices.push(n) }), b = at(15, a);
      await b.replace(null, { confirmed: true });
      const r = await moveCol(s), asked = r.doc.save_meta.restarted_at;
      assert.equal(r.value, 'restarted');
      await tick();
      assert.equal((await swap(b, a.map.get(SLOT))).ok, true, what);
      await s.load(); // 明確採用新進度，舊確認框仍須重問
      assert.equal(notices.length, 1);
      let ran = 0;
      const answer = (afterRestart) => s.patch((w) => w.once('old-save', () => { ran++; if (yes) w.addCol(100); }, { afterRestart }));
      const stale = await answer(asked);
      assert.deepEqual([stale.value, ran, stored(a).player.col, stored(a).save_meta.moved_old], ['restarted', 0, col, undefined], what);
      // 用新的那份再問一次
      assert.equal((await answer(stale.doc.save_meta.restarted_at)).value, 'ran', what);
      assert.deepEqual([ran, stored(a).player.col, (await moveCol(s)).value], [1, col + (yes ? 100 : 0), 'already'], what);
    }
  // 只是平常存檔，不用重問
  const a = memoryAdapter(), s = at(30, a), b = at(15, a);
  await b.replace(null, { confirmed: true });
  const asked = (await moveCol(s)).doc.save_meta.restarted_at;
  await b.patch((w) => w.addCol(2));
  assert.deepEqual([(await moveCol(s, { afterRestart: asked })).value, stored(a).player.col], ['ran', 102]);
});

test('MIGRATION 的搬移範例：等玩家回答時連續匯入兩份沒有重新開始過的備份，每一份都要重問', async (t) => {
  const md = readFileSync(new URL('../MIGRATION.md', import.meta.url), 'utf8');
  const code = [...md.matchAll(/```js\r?\n([\s\S]*?)```/g)].map((m) => m[1]).find((c) => c.includes('moveOldSave'));
  const { moveOldSave } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'sao_floor030_save' ? JSON.stringify({ col: 5680, exp: 24 }) : null) } });
  const file = (name, col) => { const d = createDefault(15, name); d.player.col = col; return JSON.stringify(d); };
  for (const [one, two] of [[['A', 110], ['B', 220]], [['B', 220], ['A', 110]]])
    for (const yes of [true, false]) {
      const a = memoryAdapter(), notices = [], s = at(30, a, { onReplaced: (n) => notices.push(n) }), b = at(15, a), asked = [];
      await b.replace(null, { confirmed: true });
      // 第一次、第二次詢問時各換一份；對最後那一份的回答是 yes，對前一份的相反
      const r = await moveOldSave(s, async () => {
        const n = asked.push(stored(a).player.handle);
        if (n < 3) {
          assert.equal((await b.replace(file(...[one, two][n - 1]), { confirmed: true })).ok, true);
          await s.load();
          assert.equal(notices.length, n);
        }
        return n === 2 ? !yes : yes;
      });
      assert.deepEqual([r.value, asked.slice(1), stored(a).player.col, stored(a).player.exp], ['ran', [one[0], two[0]], two[1] + (yes ? 680 : 0), yes ? 24 : 0]);
      assert.equal((await moveCol(at(30, a))).value, 'already');
    }
});

test('全部重新開始後，還沒搬過的樓層回 restarted，不自動搬；玩家同意才搬', async () => {
  const a = memoryAdapter();
  await at(80, a).patch((w) => w.enterFloor());
  assert.equal((await at(80, a).replace(null, { confirmed: true })).ok, true);
  assert.ok(!Number.isNaN(Date.parse(stored(a).save_meta.restarted_at)));
  const s = at(30, a);
  assert.deepEqual([(await moveCol(s)).value, stored(a).player.col], ['restarted', 0]);
  assert.equal((await moveCol(s)).value, 'restarted', '沒回答之前每次都一樣');
  const asked = stored(a).save_meta.restarted_at;
  assert.equal((await moveCol(s, { afterRestart: asked })).value, 'ran');
  assert.equal((await moveCol(s)).value, 'already');
  assert.equal(stored(a).player.col, 100);
  // 玩家不要：用空函式記下來，之後不再問
  const other = at(85, a);
  assert.equal((await other.patch((w) => w.once('old-save', () => {}, { afterRestart: asked }))).value, 'ran');
  assert.equal((await moveCol(other)).value, 'already');
  assert.equal(stored(a).player.col, 100);
});

test('全部重新開始時，搬過的樓層保留紀錄，不再問', async () => {
  const a = memoryAdapter(), s = at(30, a);
  await moveCol(s);
  await s.replace(null, { confirmed: true });
  assert.deepEqual([(await moveCol(s)).value, stored(a).player.col], ['already', 0]);
  assert.equal((await moveCol(at(85, a))).value, 'restarted');
  await s.replace(null, { confirmed: true });
  assert.deepEqual(stored(a).save_meta.moved_old, { f030: ['old-save'] }, '連續重新開始也留著');
});

test('主檔壞掉後重新開始：紀錄讀不出來，回 restarted，不會自動重搬', async () => {
  for (const raw of ['{broken', JSON.stringify({ ...createDefault(30, 'T'), schema_version: '2.0' })]) {
    const a = memoryAdapter(new Map([[SLOT, raw]])), s = at(30, a);
    assert.equal((await s.replace(null, { confirmed: true })).ok, true);
    assert.equal((await moveCol(s)).value, 'restarted');
  }
});

test('主檔是空的、舊鍵有內容時重新開始：沿用舊鍵裡的搬移紀錄', async () => {
  const old = createDefault(30, 'T'); old.save_meta.moved_old = { f030: ['old-save'] };
  const a = memoryAdapter(), legacy = fakeLocalStorage({ [LEGACY_KEY]: JSON.stringify(old) });
  const s = at(30, a, { legacy });
  assert.equal((await s.replace(null, { confirmed: true })).ok, true);
  assert.equal((await moveCol(s)).value, 'already');
  assert.equal((await moveCol(at(85, a, { legacy }))).value, 'restarted');
  assert.equal(legacy.m.get(LEGACY_KEY), a.map.get(SLOT), '鏡像的內容就是主檔');
});

test('匯入檔案以檔案的紀錄為準，不加 restarted_at', async () => {
  const a = memoryAdapter(), s = at(30, a);
  await s.patch((w) => w.enterFloor());
  const before = a.map.get(SLOT);
  await moveCol(s);
  const after = a.map.get(SLOT);
  assert.equal((await s.replace(before, { confirmed: true })).ok, true);
  assert.equal('restarted_at' in stored(a).save_meta, false);
  assert.equal((await moveCol(s)).value, 'ran', '搬移前的備份：再搬一次');
  assert.equal((await s.replace(after, { confirmed: true })).ok, true);
  assert.equal((await moveCol(s)).value, 'already', '搬移後的備份：不再搬');
  assert.equal(stored(a).player.col, 100);
});

test('搬移紀錄格式不對的存檔算壞掉，不寫入', async () => {
  for (const bad of [{ moved_old: [] }, { moved_old: { f30: ['x'] } }, { moved_old: { f030: 'x' } }, { moved_old: { f030: [1] } }, { moved_old: { f030: [''] } }, { restarted_at: 5 }]) {
    const d = createDefault(30, 'T'); Object.assign(d.save_meta, bad);
    assert.equal(inspect(JSON.stringify(d)).status, 'unusable', JSON.stringify(bad));
  }
  const d = createDefault(30, 'T'); Object.assign(d.save_meta, { moved_old: { f030: ['x'] }, restarted_at: new Date().toISOString() });
  assert.equal(inspect(JSON.stringify(d)).status, 'ok');
});

// ---------- 鏡像不蓋掉別的樓層直接寫進舊鍵的進度 ----------
// 還沒改用模組的樓層：讀舊鍵、改自己的進度、整份寫回（保留其他欄位）
const directWrite = (l, col) => { const d = JSON.parse(l.getItem(LEGACY_KEY)); d.player.col = col; d.floor015_world = { col }; l.setItem(LEGACY_KEY, JSON.stringify(d)); return l.getItem(LEGACY_KEY); };
const oldCol = (l) => JSON.parse(l.getItem(LEGACY_KEY)).player.col;
const legacyOf = (d) => fakeLocalStorage(d ? { [LEGACY_KEY]: JSON.stringify(d) } : {});
const flag16 = (a, l, v = true, opts = {}) => openSave({ floor: 16, adapter: a, legacy: l, channel: null, storage: null, dev: false, ...opts }).patch((w) => w.setFlag('flag_f016_x', v));
const quarantinedLegacy = (a) => [...a.map].filter(([k]) => k.startsWith('quarantine-legacy-')).map(([, v]) => v);
const muted = async (fn) => { const old = console.warn, seen = []; console.warn = (...x) => seen.push(x.join(' ')); try { await fn(seen); } finally { console.warn = old; } };

test('鏡像前發現別的樓層寫過舊鍵：不蓋掉，主檔照常寫入，每個 session 只警告一次', () => muted(async (seen) => {
  const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
  directWrite(l, 5000);
  assert.equal((await flag16(a, l)).ok, true);
  assert.equal(JSON.parse(l.getItem(LEGACY_KEY)).world_flags.flag_f016_x, true, '匯入過的舊鍵照常鏡像');
  assert.equal(oldCol(l), 5000);
  const kept = directWrite(l, 9000);
  const s = quiet(a, { legacy: l });
  for (const v of [1, 2]) assert.equal((await s.patch((w) => w.setFlag('flag_f024_n', v))).ok, true);
  assert.equal(l.getItem(LEGACY_KEY), kept, '一個位元組都沒變');
  assert.deepEqual([stored(a).world_flags.flag_f024_n, stored(a).player.col], [2, 5000]);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /sao_save_state/);
}));

test('沒有別的樓層寫入時，每次都照常鏡像；換 session、先 load 再 patch 也一樣', () => muted(async (seen) => {
  for (const first of [null, createDefault(15, 'P')]) {
    const a = memoryAdapter(), l = legacyOf(first);
    await quiet(a, { legacy: l }).load(); // 只匯入，不鏡像
    for (const v of [1, 2, 3]) {
      assert.equal((await flag16(a, l, v)).ok, true);
      assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
    }
  }
  assert.deepEqual(seen, []);
}));

test('升級當下沒有鏡像紀錄：舊鍵和主檔相同就照常鏡像，不同就保留', () => muted(async () => {
  const main = JSON.stringify(createDefault(16, 'P'));
  const same = legacyOf(JSON.parse(main)), a = mapOf(main);
  await flag16(a, same);
  assert.equal(same.getItem(LEGACY_KEY), a.map.get(SLOT));
  const other = legacyOf(JSON.parse(main)), b = mapOf(main), kept = directWrite(other, 9000);
  assert.equal((await flag16(b, other)).ok, true);
  assert.equal(other.getItem(LEGACY_KEY), kept);
}));

test('匯入舊鍵之後、鏡像之前別的樓層又寫了：不蓋掉', () => muted(async () => {
  for (const viaLoad of [true, false]) {
    const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
    let kept;
    const update = a.update.bind(a);
    a.update = async (...x) => { const r = await update(...x); kept ??= directWrite(l, 9000); return r; };
    const s = quiet(a, { legacy: l });
    if (viaLoad) await s.load();
    assert.equal((await markFlag(s)).ok, true);
    assert.equal(l.getItem(LEGACY_KEY), kept, `viaLoad=${viaLoad}`);
  }
}));

test('兩個分頁輪流或交錯寫入，不會把彼此的鏡像當成別的樓層', () => muted(async (seen) => {
  const a = memoryAdapter(), l = legacyOf(null);
  const gate = (m) => { let go; const held = new Promise((r) => { go = r; }); return [{ durable: true, read: (k) => m.read(k), update: async (...x) => { const r = await m.update(...x); await held; return r; } }, go]; };
  const [slow, go] = gate(a);
  const p = quiet(slow, { legacy: l }), q = quiet(a, { legacy: l });
  const late = p.patch((w) => w.setFlag('flag_f024_p', 1)); // 主檔先寫好，鏡像卡在後面
  while (!a.map.has(SLOT)) await null;
  for (const v of [1, 2]) await q.patch((w) => w.setFlag('flag_f024_q', v));
  go(); await late; // 較舊的內容後鏡像
  await q.patch((w) => w.setFlag('flag_f024_q', 3));
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT), '下一次寫入就對齊');
  assert.deepEqual(seen, []);
}));

test('舊鍵寫不進去（空間不足）一次之後，恢復時照常鏡像', () => muted(async (seen) => {
  const a = memoryAdapter(), l = legacyOf(null), set = l.setItem;
  await flag16(a, l, 1);
  l.setItem = () => { throw new Error('quota'); };
  for (const v of [2, 3]) assert.equal((await flag16(a, l, v)).ok, true);
  l.setItem = (k, v) => { if (k === LEGACY_KEY) throw new Error('quota'); set.call(l, k, v); };
  for (let v = 10; v < 22; v++) assert.equal((await flag16(a, l, v)).ok, true); // 比紀錄的份數多
  l.setItem = set;
  await flag16(a, l, 6);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  assert.deepEqual(seen, []);
}));

test('讀不到舊鍵時不鏡像，主檔照常寫入', async () => {
  const a = mapOf(createDefault(16, 'P')); let writes = 0;
  const l = { getItem() { throw new Error('denied'); }, setItem() { writes++; } };
  assert.equal((await flag16(a, l)).ok, true);
  assert.equal(writes, 0);
});

test('玩家確認重新開始或匯入：舊鍵裡別的樓層的進度先存進隔離區，再換成新內容', () => muted(async (seen) => {
  for (const next of [null, JSON.stringify(createDefault(16, 'IMPORTED'))]) {
    const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
    await flag16(a, l);
    const kept = directWrite(l, 9000), before = a.map.get(SLOT);
    const s = openSave({ floor: 16, adapter: a, legacy: l, channel: null, storage: null, dev: false });
    assert.equal((await s.replace(next, { confirmed: true })).ok, true);
    assert.deepEqual(quarantinedLegacy(a), [kept]);
    assert.ok([...a.map.values()].includes(before), '原主檔也在隔離區');
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
    await flag16(a, l, 2);
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT), '之後照常鏡像');
    // 舊鍵就是鏡像時，不多留一份
    await s.replace(null, { confirmed: true });
    assert.equal(quarantinedLegacy(a).length, 1);
  }
  assert.deepEqual(seen, []);
}));

test('確認重新開始的寫入途中別的樓層又寫了：不蓋掉', () => muted(async () => {
  const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
  await flag16(a, l);
  directWrite(l, 9000);
  const update = a.update.bind(a); let kept;
  a.update = async (...x) => { const r = await update(...x); kept ??= directWrite(l, 9500); return r; };
  assert.equal((await quiet(a, { legacy: l }).replace(null, { confirmed: true })).ok, true);
  assert.equal(l.getItem(LEGACY_KEY), kept);
}));

test('關掉鏡像時，重新開始不動舊鍵、也不多存隔離副本', async () => {
  const a = mapOf(createDefault(16, 'P')), l = legacyOf(createDefault(15, 'Q')), kept = l.getItem(LEGACY_KEY);
  assert.equal((await quiet(a, { legacy: l, mirror: false }).replace(null, { confirmed: true })).ok, true);
  assert.equal(l.getItem(LEGACY_KEY), kept);
  assert.deepEqual(quarantinedLegacy(a), []);
});

test('舊鍵停在模組很久以前寫的任何一版，都認得出來，下一次寫入就對齊', () => muted(async (seen) => {
  // 兩個分頁交錯時，舊鍵可能停在較早的一版，或只有其中一邊的寫入順序；不能靠另外記的清單辨認
  const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P')), history = [];
  for (let v = 0; v < 12; v++) { await flag16(a, l, v); history.push(a.map.get(SLOT)); }
  for (const old of history) {
    for (const k of [...l.m.keys()]) l.m.delete(k); // localStorage 裡沒有任何其他紀錄
    l.setItem(LEGACY_KEY, old);
    await flag16(a, l, 'x');
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  }
  assert.deepEqual(seen, []);
  assert.deepEqual([...l.m.keys()], [LEGACY_KEY], '不另外佔用 localStorage 的鍵');
}));

test('別的樓層改過任何一個值就認得出來，即使保留了模組寫的 save_meta', () => muted(async () => {
  for (const change of [(d) => { d.player.col = 1; }, (d) => { d.saved_at_iso = '2030-01-01T00:00:00.000Z'; }, (d) => { d.floor015_world = {}; }, (d) => { d.world_flags.flag_f015_x = true; }, (d) => { d.save_meta.rev = 99; }]) {
    const a = memoryAdapter(), l = legacyOf(null);
    await flag16(a, l);
    const d = JSON.parse(l.getItem(LEGACY_KEY)); change(d);
    const kept = JSON.stringify(d); l.setItem(LEGACY_KEY, kept);
    assert.equal((await flag16(a, l, 2)).ok, true);
    assert.equal(l.getItem(LEGACY_KEY), kept, String(change));
  }
}));

test('第一次匯入或升級時舊鍵寫不進去、或當時關著鏡像：之後恢復照常鏡像', () => muted(async (seen) => {
  const full = (l) => { const set = l.setItem; l.setItem = () => { throw new Error('quota'); }; return () => { l.setItem = set; }; };
  for (const raw of [null, JSON.stringify(createDefault(15, 'OLD'))]) { // null：第一次匯入；字串：升級前的主檔，沒有摘要
    const a = memoryAdapter(new Map(raw ? [[SLOT, raw]] : [])), l = legacyOf(createDefault(15, 'P'));
    if (raw) l.setItem(LEGACY_KEY, raw);
    const restore = full(l);
    for (const v of [1, 2]) assert.equal((await flag16(a, l, v)).ok, true);
    restore();
    await flag16(a, l, 3);
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  }
  const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
  await flag16(a, l, 1, { mirror: false });
  await flag16(a, l, 2);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  assert.deepEqual(seen, []);
}));

test('主檔壞掉時確認重新開始：舊鍵裡最後一份好的進度也存進隔離區', async () => {
  const a = memoryAdapter(), l = legacyOf(null);
  await flag16(a, l);
  const good = l.getItem(LEGACY_KEY);
  a.map.set(SLOT, '{broken');
  assert.equal((await quiet(a, { legacy: l }).replace(null, { confirmed: true })).ok, true);
  assert.deepEqual(quarantinedLegacy(a), [good]);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
});

test('重新開始後舊鍵寫不進去：原文已在隔離區，恢復後照常鏡像', () => muted(async (seen) => {
  const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
  await flag16(a, l);
  const kept = directWrite(l, 9000), set = l.setItem;
  l.setItem = () => { throw new Error('quota'); };
  assert.equal((await quiet(a, { legacy: l }).replace(null, { confirmed: true })).ok, true);
  l.setItem = set;
  await flag16(a, l, 2);
  assert.deepEqual(quarantinedLegacy(a), [kept]);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  assert.deepEqual(seen, []);
}));

test('讀寫後的主檔內容和自己的摘要一致，摘要格式不對算壞掉', async () => {
  const a = memoryAdapter(), s = quiet(a);
  await s.patch((w) => { w.setWorld({ b: 1, 10: 'x', 2: 'y', 名稱: '測試\u2028', n: -0, f: 0.1 }); });
  const l = legacyOf(null); l.setItem(LEGACY_KEY, a.map.get(SLOT));
  await quiet(a, { legacy: l }).patch((w) => w.setFlag('flag_f024_x', true));
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  for (const bad of [{ digest: 5 }, { legacy_digest: 5 }, { save_id: 5 }]) {
    const d = createDefault(24, 'P'); Object.assign(d.save_meta, bad);
    assert.equal(inspect(JSON.stringify(d)).status, 'unusable');
  }
});

test('搬過舊進度再全部重新開始：摘要包含搬移紀錄，之後照常鏡像', () => muted(async (seen) => {
  const a = memoryAdapter(), l = legacyOf(createDefault(15, 'P'));
  const s = quiet(a, { legacy: l });
  assert.equal((await s.patch((w) => w.once('old-save', () => {}))).value, 'ran');
  assert.equal((await s.replace(null, { confirmed: true })).ok, true);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  // 另一個分頁剛載入、主檔又往前走：舊鍵仍認得出是模組寫的
  const old = l.getItem(LEGACY_KEY);
  await flag16(a, l, 1);
  l.setItem(LEGACY_KEY, old);
  await flag16(a, l, 2);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  const meta = JSON.parse(a.map.get(SLOT)).save_meta;
  assert.ok(meta.restarted_at && Object.values(meta.moved_old).flat().includes('old-save'));
  assert.deepEqual(seen, []);
}));

// 進度留在舊鍵，或這份主檔的隔離區裡，才算沒有遺失
const stillHere = (a, l, raw) => l.getItem(LEGACY_KEY) === raw || [...a.map].some(([k, v]) => k.startsWith('quarantine') && v === raw);
const denyReads = (l, times) => { const get = l.getItem; let n = 0; l.getItem = (k) => { if (k === LEGACY_KEY && n++ < times) throw new Error('denied'); return get.call(l, k); }; return () => { l.getItem = get; }; };

test('主檔壞掉、舊鍵當時讀不到或沒有用：最後一份好的進度不會被之後的寫入蓋掉', () => muted(async () => {
  const backup = JSON.stringify(createDefault(16, 'IMPORTED'));
  for (const next of [null, backup]) for (const how of ['one', 'all', 'mirror', 'legacy']) {
    const a = memoryAdapter(), l = legacyOf(null);
    await quiet(a, { legacy: l }).patch((w) => w.addCol(9000));
    const good = l.getItem(LEGACY_KEY);
    a.map.set(SLOT, '{broken');
    const restore = how === 'one' ? denyReads(l, 1) : how === 'all' ? denyReads(l, Infinity) : () => {};
    const opts = how === 'mirror' ? { legacy: l, mirror: false } : { legacy: how === 'legacy' ? null : l };
    assert.equal((await quiet(a, opts).replace(next, { confirmed: true })).ok, true);
    restore();
    assert.ok(stillHere(a, l, good), `${how}：確認之後`);
    for (const v of [1, 2]) assert.equal((await flag16(a, l, v)).ok, true);
    assert.ok(stillHere(a, l, good), `${how}：再存檔之後`);
    if (how === 'mirror') assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT), '已經隔離，照常鏡像');
  }
}));

test('匯入檔帶來的處理紀錄不算數：這裡沒納入過的舊鍵進度要保留', () => muted(async () => {
  const src = memoryAdapter(), sl = legacyOf(createDefault(15, 'P')), x = directWrite(sl, 9000);
  await quiet(src, { legacy: sl }).replace(null, { confirmed: true }); // 來源那邊已經隔離 x
  const file = src.map.get(SLOT);
  assert.ok(JSON.parse(file).save_meta.legacy_digest);
  for (const how of ['mirror', 'legacy', 'one', 'normal']) {
    const a = memoryAdapter(), l = legacyOf(null);
    await flag16(a, l); // 這裡的主檔沒有處理過任何舊鍵進度
    l.setItem(LEGACY_KEY, x);
    const restore = how === 'one' ? denyReads(l, 1) : () => {};
    const opts = how === 'mirror' ? { legacy: l, mirror: false } : { legacy: how === 'legacy' ? null : l };
    assert.equal((await quiet(a, opts).replace(file, { confirmed: true })).ok, true);
    restore();
    await flag16(a, l, 1); await flag16(a, l, 2);
    assert.ok(stillHere(a, l, x), how);
  }
}));

test('另一份主檔寫的鏡像也保留：裡面可能有這份主檔沒有的進度', () => muted(async (seen) => {
  const a = memoryAdapter(), l = legacyOf(null);
  await flag16(a, l);
  directWrite(l, 9000);
  await flag16(memoryAdapter(), l); // 另一份主檔讀入舊鍵的進度，再鏡像出去
  const other = l.getItem(LEGACY_KEY);
  assert.equal(JSON.parse(other).player.col, 9000);
  assert.deepEqual(seen, []);
  assert.equal((await flag16(a, l, 2)).ok, true);
  assert.equal(l.getItem(LEGACY_KEY), other);
  assert.equal(seen.length, 1);
}));

test('主檔正常時重新開始或匯入，就算當時沒有更新舊鍵，之後也照常鏡像', () => muted(async (seen) => {
  for (const next of [null, JSON.stringify(createDefault(16, 'IMPORTED'))]) for (const how of ['mirror', 'legacy', 'all']) {
    const a = memoryAdapter(), l = legacyOf(null);
    await flag16(a, l);
    const id = JSON.parse(a.map.get(SLOT)).save_meta.save_id;
    const restore = how === 'all' ? denyReads(l, Infinity) : () => {};
    await quiet(a, how === 'mirror' ? { legacy: l, mirror: false } : { legacy: how === 'legacy' ? null : l }).replace(next, { confirmed: true });
    restore();
    await flag16(a, l, 2);
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT), how);
    assert.equal(JSON.parse(a.map.get(SLOT)).save_meta.save_id, id);
  }
  // 舊鍵早就納入主檔、只是還沒更新過：重新開始之後仍記得
  for (const old of [false, true]) {
    const l = legacyOf(createDefault(15, 'P')), a = old ? mapOf(l.getItem(LEGACY_KEY)) : memoryAdapter(); // true：升級前的主檔
    if (!old) await flag16(a, l, 1, { mirror: false });
    await quiet(a, { legacy: l, mirror: false }).replace(null, { confirmed: true });
    await flag16(a, l, 2);
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT), `old=${old}`);
  }
  assert.deepEqual(seen, []);
}));

// 舊版模組（沒有這些檢查）會把檔案或舊鍵裡的識別碼原樣帶進主檔，所以識別碼相同不代表本機有那份進度
const goldIn = (a, l) => [...a.map.values(), l.getItem(LEGACY_KEY)].filter((v) => { try { return JSON.parse(v).player.col === 9000; } catch { return false; } }).length;
const setCol = (a, l, col) => quiet(a, { legacy: l }).patch((w) => w.setPlayer({ col }));
const mirrorCopies = (a) => [...a.map.keys()].filter((k) => k.startsWith('quarantine-mirror-'));

test('主檔壞掉後用舊版模組匯回較早的備份：舊鍵裡最後一份進度不會因為識別碼相同而消失', () => muted(async () => {
  for (const next of ['patch', 'reset', 'import']) {
    const a = memoryAdapter(), l = legacyOf(null);
    await setCol(a, l, 5000);
    const backup = await quiet(a, { legacy: l }).exportJSON();
    await setCol(a, l, 9000);
    a.map.set(SLOT, JSON.stringify({ ...JSON.parse(backup), saved_at_iso: '2026-01-01T00:00:00.000Z' })); // 舊版匯入，當時鏡像沒寫成
    const r = next === 'patch' ? await flag16(a, l) : await quiet(a, { legacy: l }).replace(next === 'reset' ? null : backup, { confirmed: true });
    assert.equal(r.ok, true);
    assert.ok(goldIn(a, l), next);
    await flag16(a, l, 2);
    assert.ok(goldIn(a, l), `${next}：再存一次`);
    assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT), '保全之後照常鏡像');
  }
}));

test('兩份主檔的識別碼相同（舊版模組從舊鍵複製）：另一份寫進舊鍵的進度先存進隔離區才換掉', () => muted(async () => {
  for (const same of [true, false]) for (const next of ['patch', 'reset']) {
    const a = memoryAdapter(), l = legacyOf(null);
    await setCol(a, l, 5000);
    const doc = JSON.parse(l.getItem(LEGACY_KEY));
    if (!same) doc.save_meta.migrated_from = `localStorage:${LEGACY_KEY}`;
    await setCol(mapOf(same ? l.getItem(LEGACY_KEY) : JSON.stringify(doc)), l, 9000); // 另一份主檔寫完就不見了
    assert.equal(goldIn(a, l), 1);
    if (next === 'patch') { await setCol(a, l, 5100); await setCol(a, l, 5200); } else await quiet(a, { legacy: l }).replace(null, { confirmed: true });
    assert.ok(goldIn(a, l), `same=${same} ${next}`);
  }
}));

test('換掉落後的鏡像前先存一份：存不進去就保留舊鍵，主檔照常寫入、不降級', () => muted(async () => {
  const a = memoryAdapter(), l = legacyOf(null);
  await setCol(a, l, 9000);
  const old = l.getItem(LEGACY_KEY);
  await quiet(a, { legacy: null }).patch((w) => w.setPlayer({ col: 1 }));
  const full = { ...a, update: (fn, key) => (key?.startsWith('quarantine-mirror-') ? Promise.reject(new Error('full')) : a.update(fn, key)) };
  const s = quiet(full, { legacy: l });
  const r = await s.patch((w) => w.addCol(1));
  assert.equal(r.ok && r.persistent, true);
  assert.equal((await s.storageStatus()).persistent, true);
  assert.equal(l.getItem(LEGACY_KEY), old);
  // 存進隔離區的途中別的樓層又寫了：保留最新的
  const slow = { ...a, async update(fn, key) { const out = await a.update(fn, key); if (key?.startsWith('quarantine-mirror-')) directWrite(l, 7777); return out; } };
  assert.equal((await flag16(slow, l, 2)).ok, true);
  assert.equal(JSON.parse(l.getItem(LEGACY_KEY)).player.col, 7777);
}));

test('舊鍵一直寫不進去時，同一份落後的鏡像只留一份隔離副本；平常寫入不留', () => muted(async () => {
  const a = memoryAdapter(), l = legacyOf(null);
  for (let i = 0; i < 5; i++) await flag16(a, l, i);
  assert.deepEqual([...a.map.keys()], [SLOT]);
  const set = l.setItem;
  l.setItem = () => { throw new Error('quota'); };
  for (let i = 0; i < 6; i++) assert.equal((await flag16(a, l, i)).ok, true);
  assert.equal(mirrorCopies(a).length, 1);
  l.setItem = set;
  await flag16(a, l, 9);
  assert.equal(l.getItem(LEGACY_KEY), a.map.get(SLOT));
  assert.equal(mirrorCopies(a).length, 1);
}));

test('不確定關掉後還在的後端（分頁、記憶體、自訂）不換掉舊鍵裡沒處理過的進度：分頁都關掉後仍找得回', () => muted(async () => {
  for (const kind of ['session', 'frame', 'memory', 'custom']) for (const next of ['patch', 'reset', 'import']) {
    const l = legacyOf(null);
    const before = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
    const tab = (from) => {
      if (kind === 'memory') return tempAdapter(new Map(from?.map));
      if (kind === 'custom') { const t = tempAdapter(new Map(from?.map)); return { map: t.map, read: t.read, update: t.update }; }
      const ls = fakeLocalStorage(Object.fromEntries(from?.ls.m ?? []));
      // frame：子頁用主頁載入的模組時，同一份 sessionStorage 在兩個視窗是不同的物件
      Object.defineProperty(globalThis, 'sessionStorage', { value: kind === 'frame' ? { ...ls } : ls, configurable: true });
      return Object.assign(localStorageAdapter(ls), { ls });
    };
    try {
      const a = tab(); await setCol(a, l, 5000);
      const backup = await quiet(a, { legacy: l }).exportJSON();
      const b = tab(a); // window.open：新分頁的主檔和舊分頁逐字相同
      assert.ok(await a.read()); assert.equal(await b.read(), await a.read());
      await setCol(b, l, 9000);
      assert.equal(oldCol(l), 9000, '自己寫的照常鏡像');
      const s = quiet(a, { legacy: l });
      const r = next === 'patch' ? await flag16(a, l) : await s.replace(next === 'reset' ? null : backup, { confirmed: true });
      assert.equal(r.ok, true);
      await flag16(a, l, 2);
      assert.equal(oldCol(l), 9000, `${kind} ${next}：兩頁都關掉，只剩舊鍵`);
      const c = tab(); await quiet(c, { legacy: l }).load(); await setCol(c, l, 9100);
      assert.equal(oldCol(l), 9100, '從舊鍵接手後照常更新');
    } finally { if (before) Object.defineProperty(globalThis, 'sessionStorage', before); else delete globalThis.sessionStorage; }
  }
}));

// 兩層真正的存檔函式，走預設的 IndexedDB 和全域 localStorage；第 74 層一進場就存檔，第 15 層也用本模組。
// 最後放回一份第 15 層改用本模組前直接寫的舊鍵：兩層再存檔都不能蓋掉它
test('第 74 層和第 15 層輪流存檔：兩層的進度都在共用存檔，改用前留在舊鍵的進度不被蓋掉', () => muted(async () => {
  const idb = fakeIDB(), ls = fakeLocalStorage(), kept = {};
  const globals = { indexedDB: idb.indexedDB, localStorage: ls, sessionStorage: fakeLocalStorage(), BroadcastChannel: undefined };
  for (const [k, value] of Object.entries(globals)) {
    kept[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  }
  try {
    const { createProgress } = await import('../../../demos/floor-074/world/src/progress.mjs');
    const { openProgress } = await import('../../../demos/floor-015/progress.js');
    const { loadPersistedState, persistState } = await import('../../../demos/floor-015/world-data.js');
    const main = () => JSON.parse(idb.stored());
    const enter74 = async () => {
      const rev = JSON.parse(idb.stored() ?? 'null')?.save_meta?.rev ?? 0;
      const p = await createProgress();
      try {
        assert.equal(p.writable, true);
        assert.equal((await p.idle())?.ok, true);
        assert.equal(main().save_meta.rev, rev + 1);
        assert.equal(main().progression.current_floor, 74);
      } finally { p.dispose(); }
    };
    const save15 = async (col, chest) => {
      const st = loadPersistedState();
      const result = await persistState({ ...st, col, lv: 33, hasCoat: true,
        openedChests: { ...st.openedChests, [chest]: true } });
      assert.equal(result.ok, true);
      assert.equal(main().progression.current_floor, 15);
    };
    const has15 = (col, ...chests) => {
      const d = main();
      const expected = Object.fromEntries(chests.map(k => [k, true]));
      assert.deepEqual([d.player.col, d.player.level, d.floor015_world.hasCoat,
        d.floor015_world.openedChests], [col, 33, true, expected]);
      const st = loadPersistedState();
      assert.deepEqual([st.col, st.lv, st.hasCoat, st.openedChests], [col, 33, true, expected]);
    };
    await enter74();
    assert.equal(oldCol(ls), 0, '第 74 層進場就鏡像');
    assert.equal((await openProgress()).status, 'ok');
    await save15(9000, 'a');
    has15(9000, 'a');
    assert.equal(oldCol(ls), 9000, '第 15 層存檔也會鏡像');
    await enter74();
    has15(9000, 'a');

    const raw = directWrite(ls, 7777);
    await enter74();
    assert.equal(ls.getItem(LEGACY_KEY), raw, '第 74 層存檔：舊鍵一個字都沒變');
    has15(9000, 'a');
    await save15(9500, 'b');
    assert.equal(ls.getItem(LEGACY_KEY), raw, '第 15 層存檔：舊鍵一個字都沒變');
    has15(9500, 'a', 'b');
    await enter74();
    assert.equal(ls.getItem(LEGACY_KEY), raw);
    has15(9500, 'a', 'b');
  } finally {
    for (const [k, d] of Object.entries(kept)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
}));

test('只有 IndexedDB 和本視窗的 localStorage 標成關掉後還在', () => {
  assert.equal(idbAdapter({ indexedDB: null }).durable, true);
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), ls = fakeLocalStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
  try {
    assert.equal(localStorageAdapter().durable, true);
    assert.equal(localStorageAdapter({ ...ls }).durable, false);
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
  assert.notEqual(tempAdapter().durable, true);
});

test('每份主檔有自己的識別碼：不沿用舊鍵或匯入檔的', async () => {
  const id = (raw) => JSON.parse(raw).save_meta.save_id, ids = [];
  const l = legacyOf(null), a = memoryAdapter();
  await flag16(a, l); ids.push(id(a.map.get(SLOT)));
  const b = memoryAdapter(); await quiet(b, { legacy: l }).load(); ids.push(id(b.map.get(SLOT)));
  const c = memoryAdapter(); await quiet(c).replace(a.map.get(SLOT), { confirmed: true }); ids.push(id(c.map.get(SLOT)));
  const d = memoryAdapter(); await quiet(d).replace(null, { confirmed: true }); ids.push(id(d.map.get(SLOT)));
  for (const x of ids) assert.match(x, /^[0-9a-f]{16}$/);
  assert.equal(new Set(ids).size, ids.length);
});

// ---------- 玩家名稱讀不到 ----------
// getItem('sao_player_id') 在 fault.on 時丟例外，其他鍵照常
const nameStore = (init = { sao_player_id: 'KIRITO' }) => {
  const real = fakeLocalStorage(init), fault = { on: false };
  return { fault, ls: { getItem(k) { if (fault.on && k === 'sao_player_id') throw new Error('denied'); return real.getItem(k); }, setItem: (k, v) => real.setItem(k, v) } };
};
const nameOf = (adapter) => { const d = stored(adapter); return [d.player.handle, d.save_meta.placeholder_handle]; };

test('建立新存檔時讀不到玩家名稱：先用預設並記下來，讀得到後補上', async () => {
  const { ls, fault } = nameStore();
  const { adapter, s } = session(80, { legacy: ls });
  fault.on = true;
  assert.equal((await s.patch((w) => w.addCol(5))).ok, true, '名字讀不到不擋存檔');
  assert.deepEqual(nameOf(adapter), ['PLAYER', true]);
  upstreamValid(stored(adapter));
  await s.patch((w) => w.addCol(5));
  assert.deepEqual(nameOf(adapter), ['PLAYER', true], '還是讀不到就繼續等');
  fault.on = false;
  let seen;
  const r = await s.patch((w) => { seen = w.get().player.handle; w.addCol(5); });
  assert.equal(seen, 'KIRITO', '回呼裡就看得到補上的名字');
  assert.equal(r.doc.player.col, 15);
  assert.deepEqual(nameOf(adapter), ['KIRITO', undefined]);
});

test('全部重新開始時讀不到玩家名稱：沿用主檔的名字', async () => {
  const { ls, fault } = nameStore();
  const { adapter, s } = session(80, { legacy: ls });
  await s.patch((w) => w.addCol(5));
  fault.on = true;
  assert.equal((await s.replace(null, { confirmed: true })).ok, true);
  assert.deepEqual(nameOf(adapter), ['KIRITO', undefined]);
  assert.equal(stored(adapter).player.col, 0);
});

test('全部重新開始時讀不到玩家名稱：主檔的名字也是暫時的、或主檔壞掉，就繼續等', async () => {
  for (const broken of [false, true]) {
    const { ls, fault } = nameStore();
    const { adapter, s } = session(80, { legacy: ls, ...(broken ? { raw: '{壞' } : {}) });
    fault.on = true;
    if (!broken) await s.patch((w) => w.addCol(5));
    assert.equal((await s.replace(null, { confirmed: true })).ok, true);
    assert.deepEqual(nameOf(adapter), ['PLAYER', true]);
    fault.on = false;
    await s.patch((w) => w.addCol(1));
    assert.deepEqual(nameOf(adapter), ['KIRITO', undefined]);
  }
});

test('主檔是空的、舊鍵有名字時重新開始：讀不到玩家名稱就沿用舊鍵的', async () => {
  const old = JSON.parse(FIXTURE); old.player.handle = 'ASUNA';
  const { ls, fault } = nameStore({ sao_player_id: 'KIRITO', [LEGACY_KEY]: JSON.stringify(old) });
  const { adapter, s } = session(80, { legacy: ls });
  fault.on = true;
  assert.equal((await s.replace(null, { confirmed: true })).ok, true);
  assert.deepEqual(nameOf(adapter), ['ASUNA', undefined]);
});

test('已經確認的名字不會被改掉；沒有設定名字時不留記號', async () => {
  const { ls } = nameStore();
  const a = session(80, { legacy: ls });
  await a.s.patch((w) => w.addCol(1));
  ls.setItem('sao_player_id', 'OTHER');
  await a.s.patch((w) => w.addCol(1));
  assert.deepEqual(nameOf(a.adapter), ['KIRITO', undefined], '名字是玩家的資料，不跟著別的鍵變');
  const b = session(80, { legacy: nameStore({}).ls });
  await b.s.patch((w) => w.addCol(1));
  assert.deepEqual(nameOf(b.adapter), ['PLAYER', undefined]);
  // 樓層自己寫了名字，就不再補
  const c = nameStore(), d = session(80, { legacy: c.ls });
  c.fault.on = true;
  await d.s.patch((w) => w.setPlayer({ handle: 'SINON' }));
  c.fault.on = false;
  await d.s.patch((w) => w.addCol(1));
  assert.deepEqual(nameOf(d.adapter), ['SINON', undefined]);
});

test('placeholder_handle 不是布林的存檔不能用', () => {
  const d = createDefault(30, 'KIRITO');
  for (const ok of [true, false]) assert.deepEqual(validate({ ...d, save_meta: { ...d.save_meta, placeholder_handle: ok } }), []);
  for (const bad of ['false', 1, null]) assert.match(validate({ ...d, save_meta: { ...d.save_meta, placeholder_handle: bad } }).join(), /placeholder_handle/);
});

test('暫存遊玩匯出的存檔匯入後，名字會補上', async () => {
  const blocked = { getItem() { throw new Error('denied'); }, setItem() {} };
  const t = session(80, { legacy: blocked }).s;
  await t.load();
  assert.equal((await t.startTemp()).ok, true);
  await t.patch((w) => w.addCol(9));
  const text = await t.exportJSON();
  assert.equal(JSON.parse(text).save_meta.placeholder_handle, true);
  const { adapter, s } = session(80, { legacy: nameStore().ls });
  assert.equal((await s.replace(text, { confirmed: true })).ok, true);
  await s.patch((w) => w.addCol(1));
  assert.deepEqual(nameOf(adapter), ['KIRITO', undefined]);
  assert.equal(stored(adapter).player.col, 10);
});

test('patchOnce：讀取失敗降級至記憶體後重送同一筆操作會被擋下，不會在分頁記憶體多扣一次', async () => {
  const base = memoryAdapter();
  let failRead = false;
  const adapter = {
    ...base,
    durable: true,
    read(key, also) {
      if (failRead) return Promise.reject(new Error('disk read fault'));
      return base.read(key, also);
    },
  };
  const s = openSave({ floor: 10, adapter, legacy: null, channel: null, storage: null, dev: false, onStorageIssue() {} });
  try {
    assert.equal((await s.patch((w) => w.addCrystals('teleport', 2))).ok, true);
    const op = { id: 'op-read-fault-1', intent: 'use-teleport', expiresAt: Date.now() + 60_000 };
    let calls = 0;
    const spend = (w) => {
      calls++;
      if (!w.addCrystals('teleport', -1)) throw new Error('empty');
      return { left: w.get().inventory.crystals.teleport };
    };
    const first = await s.patchOnce(op, spend);
    assert.equal(first.ok, true);
    assert.equal(first.value.left, 1);
    assert.equal(calls, 1);

    failRead = true;
    const failedLoad = await s.load();
    assert.equal(failedLoad.persistent, false);
    assert.equal(failedLoad.doc.inventory.crystals.teleport, 1);

    const retry = await s.patchOnce(op, spend);
    assert.equal(retry.ok, false);
    assert.equal(retry.status, 'unavailable');
    assert.equal(retry.reason, 'operation-unconfirmed');
    assert.equal(calls, 1);
    assert.equal((await s.load()).doc.inventory.crystals.teleport, 1);
    assert.equal(stored(base).inventory.crystals.teleport, 1);
  } finally { s.close(); }
});

test('patchOnce：expectedSwap 與換檔序號不符時拒絕（含同 save_id 且已有回執），不影響新開記憶體與暫存模式', async () => {
  const base = memoryAdapter();
  const adapter = { ...base, durable: true };
  const s = openSave({ floor: 10, adapter, legacy: null, channel: null, storage: null, dev: false });
  const peer = openSave({ floor: 10, adapter, legacy: null, channel: null, storage: null, dev: false, onReplaced() {} });
  try {
    assert.equal((await s.patch((w) => w.addCrystals('teleport', 2))).ok, true);
    const loaded = await s.load();
    assert.equal(Number.isSafeInteger(loaded.swap), true);
    const op = { id: 'op-swap-check-1', intent: 'use-teleport', expiresAt: Date.now() + 60_000, expectedSwap: loaded.swap };
    assert.equal((await s.patchOnce(op, (w) => { w.addCrystals('teleport', -1); return true; })).ok, true);

    const replaced = await peer.replace(await s.exportJSON(), { confirmed: true });
    assert.equal(replaced.ok, true);
    const afterSwap = await peer.load();
    assert.equal(afterSwap.doc.save_meta.save_id, loaded.doc.save_meta.save_id);

    let ran = 0;
    const staleRetry = await peer.patchOnce(op, () => { ran++; return true; });
    assert.equal(staleRetry.ok, false);
    assert.equal(staleRetry.reason, 'save-changed');
    assert.equal(ran, 0);
    assert.equal(stored(base).inventory.crystals.teleport, 1);

    // 暫存模式與新開的記憶體實例仍可正常使用 patchOnce 並防重
    const blocked = { getItem() { throw new Error('denied'); }, setItem() {} };
    const temp = session(10, { legacy: blocked }).s;
    await temp.load();
    assert.equal((await temp.startTemp()).ok, true);
    const tempOp = { id: 'op-temp-1', intent: 'temp-spend', expiresAt: Date.now() + 60_000 };
    let tempRuns = 0;
    assert.equal((await temp.patchOnce(tempOp, (w) => { tempRuns++; w.addCol(5); return 5; })).value, 5);
    const tempDup = await temp.patchOnce(tempOp, (w) => { tempRuns++; w.addCol(5); return 5; });
    assert.equal(tempDup.duplicate, true);
    assert.equal(tempRuns, 1);
  } finally { s.close(); peer.close(); }
});

test('patchOnce：未接 onReplaced 的 session 被別頁換檔降級後，重送回 unavailable/replaced 且不重跑回呼', async () => {
  const base = memoryAdapter();
  const adapter = { ...base, durable: true };
  const s = openSave({ floor: 10, adapter, legacy: null, channel: null, storage: null, dev: false, onStorageIssue() {} });
  const peer = openSave({ floor: 10, adapter, legacy: null, channel: null, storage: null, dev: false, onReplaced() {} });
  try {
    assert.equal((await s.patch((w) => w.addCrystals('teleport', 2))).ok, true);
    const op = { id: 'op-replaced-1', intent: 'use-teleport', expiresAt: Date.now() + 60_000 };
    let calls = 0;
    assert.equal((await s.patchOnce(op, (w) => { calls++; w.addCrystals('teleport', -1); return true; })).ok, true);
    assert.equal((await peer.replace(await s.exportJSON(), { confirmed: true })).ok, true);
    const degradedLoad = await s.load();
    assert.equal(degradedLoad.persistent, false);
    const retry = await s.patchOnce(op, (w) => { calls++; w.addCrystals('teleport', -1); return true; });
    assert.equal(retry.ok, false);
    assert.equal(retry.status, 'unavailable');
    assert.equal(retry.reason, 'replaced');
    assert.equal(calls, 1);
    assert.equal(stored(base).inventory.crystals.teleport, 1);
  } finally { s.close(); peer.close(); }
});
