// 存檔服務的唯讀讀法：開機時用來決定進哪一層。讀不到、讀壞了、只在記憶體都回 null；讀取不寫存檔。
// 執行：node --test docs/shared/shell/tests/save-resume.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveService } from '../services/save.js';
import { memoryAdapter, createDefault, openSave } from '../../aincrad-save/save.js';

const t = (name, fn) => test(name, { timeout: 5000 }, fn);
const opened = [];
after(() => { for (const s of opened) s.close?.(); });
const service = (opts = {}) => {
  const log = { warnings: [], warn: (...a) => log.warnings.push(a.join(' ')) };
  const s = createSaveService({ log, channel: null, ...opts });
  opened.push(s);
  return { s, log };
};
// 包住真的 memoryAdapter，記下有沒有寫入
function countingAdapter() {
  const base = memoryAdapter();
  const a = { map: base.map, writes: 0, read: base.read, async update(fn, key) { return base.update((raw) => { const out = fn(raw); if (out?.puts?.length) a.writes += 1; return out; }, key); } };
  return a;
}

t('有存檔：交出目前樓層和續玩位置', async () => {
  const adapter = memoryAdapter();
  const first = service({ adapter }).s;
  assert.equal((await first.commitTravel(80, 'yard', 'yard-gate')).ok, true);
  const { s } = service({ adapter });
  assert.deepEqual(await s.resumeInfo(80), { floor: 80, resume: { floor: 80, scene: 'yard', safe_point: 'yard-gate' } });
});

t('有存檔但續玩位置記的是別層：續玩位置是 null，目前樓層照給', async () => {
  const adapter = memoryAdapter();
  const doc = createDefault(80, 'KIRITO');
  doc.progression.current_floor = 80;
  doc.progression.resume = { floor: 43, scene: 'main', safe_point: 'main-gate' };
  adapter.map.set('main', JSON.stringify(doc));
  assert.deepEqual(await service({ adapter }).s.resumeInfo(80), { floor: 80, resume: null });
});

t('存檔沒有續玩位置：續玩位置是 null', async () => {
  const adapter = memoryAdapter();
  adapter.map.set('main', JSON.stringify(createDefault(43, 'KIRITO')));
  assert.deepEqual(await service({ adapter }).s.resumeInfo(80), { floor: 43, resume: null });
});

t('沒有存檔：null', async () => {
  assert.equal(await service({ adapter: memoryAdapter() }).s.resumeInfo(80), null);
});

t('儲存只在記憶體（沒有 indexedDB）：null，也沒有警告', async () => {
  const { s, log } = service({ indexedDB: null });
  assert.equal(await s.resumeInfo(80), null);
  assert.deepEqual(log.warnings, []);
});

t('存檔壞掉（讀不出來、格式不對）：null', async () => {
  for (const raw of ['{壞掉的存檔', '{}', JSON.stringify({ schema_version: '1.0' }), '[]']) {
    const adapter = memoryAdapter();
    adapter.map.set('main', raw);
    assert.equal(await service({ adapter }).s.resumeInfo(80), null, raw);
  }
});

t('讀取丟錯：回 null，記一筆警告，不往外丟', async () => {
  const { s, log } = service({ adapter: memoryAdapter(), open: () => ({ load: async () => { throw new Error('讀爆了'); }, onChange: () => () => {}, close() {} }) });
  assert.equal(await s.resumeInfo(80), null);
  assert.equal(log.warnings.length, 1);
  assert.match(log.warnings[0], /讀爆了/);
});

t('讀取時存檔完全沒有被動到：沒有任何寫入，原文不變', async () => {
  const adapter = countingAdapter();
  adapter.map.set('main', JSON.stringify({ ...createDefault(80, 'KIRITO'), progression: { current_floor: 80, unlocked_floors: [1], cleared_bosses: [], resume: { floor: 80, scene: 'arena', safe_point: 'entrance' } } }));
  const before = adapter.map.get('main');
  const keysBefore = [...adapter.map.keys()].sort();
  const { s } = service({ adapter });
  assert.equal((await s.resumeInfo(80)).resume.scene, 'arena');
  assert.equal(adapter.writes, 0);
  assert.equal(adapter.map.get('main'), before);
  assert.deepEqual([...adapter.map.keys()].sort(), keysBefore);
  const empty = countingAdapter();
  assert.equal(await service({ adapter: empty }).s.resumeInfo(80), null);
  assert.equal(empty.writes, 0);
  assert.equal(empty.map.size, 0);
});

t('交出的是副本：改它不影響下一次讀', async () => {
  const adapter = memoryAdapter();
  assert.equal((await service({ adapter }).s.commitTravel(80, 'arena', 'entrance')).ok, true);
  const { s } = service({ adapter });
  const a = await s.resumeInfo(80);
  a.resume.scene = '被改掉';
  assert.equal((await s.resumeInfo(80)).resume.scene, 'arena');
});

t('排在已經送出的寫入後面：剛換層寫的馬上讀得到', async () => {
  const { s } = service({ adapter: memoryAdapter() });
  const writing = s.commitTravel(80, 'yard', 'yard-gate');
  const reading = s.resumeInfo(80);
  assert.equal((await writing).ok, true);
  assert.deepEqual(await reading, { floor: 80, resume: { floor: 80, scene: 'yard', safe_point: 'yard-gate' } });
});

t('登入之前讀過：不會把還沒有名字的狀態留在後面的存檔實例上，第一次建檔用登入後的玩家名稱', async () => {
  let name = null;
  const adapter = memoryAdapter();
  const { s } = service({ adapter, handle: () => name });
  assert.equal(await s.resumeInfo(80), null); // 開機時、登入之前
  name = 'KIRITO';                            // 登入
  assert.equal((await s.commitTravel(80, 'town', 'gate')).ok, true);
  assert.equal(JSON.parse(adapter.map.get('main')).player.handle, 'KIRITO');
});

t('主版本比較新的存檔（只能讀不能寫）：格式看不懂，當成沒有，不拿它的樓層', async () => {
  const adapter = memoryAdapter();
  const doc = createDefault(80, 'KIRITO');
  doc.schema_version = '2.0';
  doc.progression.current_floor = 43;
  adapter.map.set('main', JSON.stringify(doc));
  assert.equal(await service({ adapter }).s.resumeInfo(80), null);
});

// ── 讀完要關掉讀取用的實例（資源沒收）；開實例就失敗也當成讀存檔出錯 ──

t('讀完就關讀取用的實例：有存檔、沒有存檔、讀取丟錯三種都關一次', async () => {
  const closes = [];
  const withClose = (load) => () => ({ load, onChange: () => () => {}, close() { closes.push(1); } });
  await service({ adapter: memoryAdapter(), open: withClose(async () => ({ status: 'ok', doc: createDefault(43, 'KIRITO') })) }).s.resumeInfo(80);
  await service({ adapter: memoryAdapter(), open: withClose(async () => ({ status: 'empty', doc: null })) }).s.resumeInfo(80);
  await service({ adapter: memoryAdapter(), open: withClose(async () => { throw new Error('讀爆了'); }) }).s.resumeInfo(80);
  assert.equal(closes.length, 3);
});

t('開實例就丟錯：一樣當成讀存檔出錯，回 null、一筆警告，不丟錯給呼叫端', async () => {
  const { s, log } = service({ adapter: memoryAdapter(), open: () => { throw new Error('開不起來'); } });
  assert.equal(await s.resumeInfo(80), null);
  assert.equal(log.warnings.length, 1);
});

t('讀取卡住時，後面的請求照樣排在它後面（佇列不插隊）；放行之後讀取先回、後面的請求才執行', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const adapter = memoryAdapter();
  const order = [];
  const { s } = service({ adapter, open: (o) => { const real = openSave(o); return { ...real, load: async () => { await gate; return real.load(); } }; } });
  const reading = s.resumeInfo(80).then((v) => { order.push('read'); return v; });
  const writing = s.commitTravel(80, 'town', 'gate').then((v) => { order.push('write'); return v; });
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(order, []);
  release();
  await Promise.all([reading, writing]);
  assert.deepEqual(order, ['read', 'write']);
});
