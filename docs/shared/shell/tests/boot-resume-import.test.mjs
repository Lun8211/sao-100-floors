// 匯入存檔之後重新整理、網址沒有樓層：進匯入的那一份記的地方。
// 主程式本身沒有匯入的畫面；匯入走共用存檔的 importFile（玩家確認之後），這裡用同一個儲存後端模擬「匯入、重新整理」：
// 匯入用一個存檔實例做，「重新整理」就是用同一個儲存後端重新建一個主程式的存檔服務、再讀。
// 執行：node --test docs/shared/shell/tests/boot-resume-import.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveService } from '../services/save.js';
import { decideBootDestination, TRIAL_DEFAULT_FLOOR } from '../boot-destination.js';
import { resolveDestination } from '../registry.js';
import { openSave, memoryAdapter, createDefault } from '../../aincrad-save/save.js';

const t = (name, fn) => test(name, { timeout: 5000 }, fn);
const opened = [];
after(() => { for (const s of opened) s.close?.(); });

const file = (text) => ({ size: text.length, text: async () => text });
const importInto = async (adapter, doc) => {
  const save = openSave({ floor: 80, adapter, legacy: null, mirror: false, dev: false, channel: null, fallback: 'memory' });
  const r = await save.importFile(file(JSON.stringify(doc)), { confirmed: true });
  save.close?.();
  return r;
};
const refreshAndDecide = async (adapter, { floorParam = null, sceneParam = null } = {}) => {
  const s = createSaveService({ log: { warn() {} }, channel: null, adapter });
  opened.push(s);
  const saved = await s.resumeInfo(TRIAL_DEFAULT_FLOOR);
  return { saved, dest: decideBootDestination({ floorParam, sceneParam, saved, resolve: resolveDestination }) };
};
const imported = (floor, resume) => {
  const doc = createDefault(floor, 'IMPORTED');
  doc.progression.current_floor = floor;
  if (resume) doc.progression.resume = resume;
  return doc;
};

t('匯入一份停在第 80 層小院的存檔，重新整理、網址沒有樓層：進小院', async () => {
  const adapter = memoryAdapter();
  assert.equal((await importInto(adapter, imported(80, { floor: 80, scene: 'yard', safe_point: 'yard-gate' }))).ok, true);
  const { dest } = await refreshAndDecide(adapter);
  assert.deepEqual(dest, { ok: true, floor: 80, scene: 'yard', from: 'save' });
});

t('匯入的存檔蓋掉原本記在別處的存檔：照匯入的那一份', async () => {
  const adapter = memoryAdapter();
  assert.equal((await importInto(adapter, imported(80, { floor: 80, scene: 'arena', safe_point: 'entrance' }))).ok, true);
  assert.equal((await refreshAndDecide(adapter)).dest.scene, 'arena');
  assert.equal((await importInto(adapter, imported(80, { floor: 80, scene: 'yard', safe_point: 'yard-gate' }))).ok, true);
  assert.equal((await refreshAndDecide(adapter)).dest.scene, 'yard');
});

t('匯入的存檔記的樓層沒接入：去不了，帶樓層編號；存檔原文沒有被改寫', async () => {
  const adapter = memoryAdapter();
  assert.equal((await importInto(adapter, imported(12, { floor: 12, scene: null, safe_point: null }))).ok, true);
  const before = adapter.map.get('main');
  const { dest } = await refreshAndDecide(adapter);
  assert.deepEqual(dest, { ok: false, reason: 'unregistered-floor', floor: 12, from: 'save' });
  assert.equal(adapter.map.get('main'), before);
  assert.equal(JSON.parse(adapter.map.get('main')).progression.current_floor, 12);
});

t('存檔記的樓層沒接入：從讀存檔到決定去哪裡，儲存後端沒有任何寫入，所有鍵的內容都不變', async () => {
  const base = memoryAdapter();
  assert.equal((await importInto(base, imported(12, { floor: 12, scene: 'hall', safe_point: 'hall-gate' }))).ok, true);
  const writes = [];
  const adapter = { map: base.map, read: base.read, async update(fn, key) { return base.update((raw) => { const out = fn(raw); if (out?.puts?.length || out?.deletes?.length) writes.push(out); return out; }, key); } };
  const snapshot = () => JSON.stringify([...base.map.entries()].sort());
  const before = snapshot();
  const { saved, dest } = await refreshAndDecide(adapter);
  assert.deepEqual(saved, { floor: 12, resume: { floor: 12, scene: 'hall', safe_point: 'hall-gate' } });
  assert.deepEqual(dest, { ok: false, reason: 'unregistered-floor', floor: 12, from: 'save' });
  assert.deepEqual(writes, []);
  assert.equal(snapshot(), before);
});

t('網址有寫樓層時，匯入的存檔不影響去哪裡', async () => {
  const adapter = memoryAdapter();
  assert.equal((await importInto(adapter, imported(80, { floor: 80, scene: 'yard', safe_point: 'yard-gate' }))).ok, true);
  const { dest } = await refreshAndDecide(adapter, { floorParam: '80', sceneParam: 'arena' });
  assert.deepEqual(dest, { ok: true, floor: 80, scene: 'arena', from: 'url' });
});

t('匯入之前（沒有存檔）：進預設樓層', async () => {
  const { saved, dest } = await refreshAndDecide(memoryAdapter());
  assert.equal(saved, null);
  assert.deepEqual(dest, { ok: true, floor: 80, scene: 'town', from: 'default' });
});
