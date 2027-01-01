// 開機讀取與第一次寫入之間的變動。只用記憶體測試後端和可手動放行的讀取。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefault, memoryAdapter, openSave, SLOT } from '../../aincrad-save/save.js';
import { createSaveService } from '../services/save.js';
import { readSavedForBoot, decideBootDestination } from '../boot-destination.js';
import { resolveDestination } from '../registry.js';

function raw(floor = 12, scene = 'hall') {
  const doc = createDefault(floor, 'TEST');
  doc.progression.resume = { floor, scene, safe_point: 'arrival' };
  doc.world_flags.flag_f080_visited = true;
  doc.player.col = 172;
  return JSON.stringify(doc);
}

function setup(t, text, open = openSave) {
  const db = memoryAdapter();
  if (text !== null) db.map.set(SLOT, text);
  const log = { reads: 0, updates: 0, puts: 0, warnings: [] };
  const adapter = {
    read(...args) { log.reads++; return db.read(...args); },
    update(fn, ...args) {
      log.updates++;
      return db.update((...v) => {
        const out = fn(...v);
        log.puts += (out.puts ?? []).length;
        return out;
      }, ...args);
    },
  };
  const service = createSaveService({ adapter, channel: null, open, log: { warn: (...a) => log.warnings.push(a) } });
  t.after(() => service.close());
  return { db, adapter, log, service };
}

const commit = (s) => s.commitTravel(80, 'town', 'gate');
const entered = (db) => JSON.parse(db.map.get(SLOT)).progression.resume;

function waiting(service) {
  const ui = { prompt: 0, closed: 0, reloads: 0, live: false };
  const result = readSavedForBoot({
    read: () => service.resumeInfo(80),
    setTimer: (fn) => { ui.fire = fn; ui.live = true; return 1; },
    clearTimer: () => { ui.live = false; },
    reload: () => { ui.reloads++; },
    showSlow: (_, actions) => { ui.prompt++; ui.press = actions[0][1]; },
    hideSlow: () => { ui.closed++; },
  });
  return { ui, result };
}

for (const empty of [false, true]) {
  const title = empty ? '確實空白，可建檔' : '已有其他樓層進度，保留原文';
  for (const mode of ['建立讀取實例失敗', '提示後讀取才拒絕', '讀取回報 unavailable']) {
    test(`${mode}，${title}`, { timeout: 5000 }, async (t) => {
      const before = empty ? null : raw();
      let first = true;
      const started = Promise.withResolvers(), gate = Promise.withResolvers();
      const { service, db, log } = setup(t, before, (opts) => {
        if (!first) return openSave(opts);
        first = false;
        if (mode === '建立讀取實例失敗') throw new Error('open failed');
        const reader = openSave(opts);
        return { ...reader, async load() {
          await reader.load();
          if (mode === '讀取回報 unavailable') return { status: 'unavailable', doc: null };
          started.resolve();
          return gate.promise;
        } };
      });
      const { ui, result } = waiting(service);
      if (mode === '提示後讀取才拒絕') {
        await started.promise;
        ui.fire();
        assert.deepEqual([ui.prompt, ui.closed, log.updates], [1, 0, 0]);
        gate.reject(new Error('read failed'));
      }
      const { saved } = await result;
      assert.equal(saved, null);
      assert.equal(ui.live, false);
      ui.press?.();
      assert.deepEqual([ui.closed, ui.reloads], [ui.prompt, 0]);
      assert.deepEqual(decideBootDestination({ saved, resolve: resolveDestination }), { ok: true, floor: 80, scene: 'town', from: 'default' });
      const r = await commit(service);
      assert.equal(r.ok, empty);
      assert.equal(service.bootConflict, !empty);
      if (empty) {
        assert.deepEqual(entered(db), { floor: 80, scene: 'town', safe_point: 'gate' });
        assert.equal(log.puts, 1);
      } else {
        assert.match(r.reason, /重新載入/);
        assert.equal(db.map.get(SLOT), before);
        assert.equal(log.puts, 0);
      }
    });
  }
}

for (const initial of [null, raw(80, 'yard')]) {
  test(`開機已讀到${initial ? '小院' : '空檔'}，提示還在時別頁匯入，第一次提交不得洗掉新檔`, { timeout: 5000 }, async (t) => {
    const got = Promise.withResolvers(), resume = Promise.withResolvers();
    let first = true;
    const { service, db, log } = setup(t, initial, (opts) => {
      const reader = openSave(opts);
      if (!first) return reader;
      first = false;
      return { ...reader, async load() {
        const result = await reader.load();
        got.resolve();
        await resume.promise;
        return result;
      } };
    });
    const { ui, result } = waiting(service);
    await got.promise;
    ui.fire();
    const other = openSave({ floor: 12, adapter: db, channel: null, legacy: null, mirror: false, dev: false });
    t.after(() => other.close());
    assert.equal((await other.replace(raw(), { confirmed: true })).ok, true);
    const before = [...db.map];
    assert.equal(log.updates, 0);
    resume.resolve();
    const { saved } = await result;
    assert.equal(saved?.resume?.scene ?? null, initial ? 'yard' : null);
    assert.deepEqual([ui.prompt, ui.closed, ui.live], [1, 1, false]);
    // 場景取得較新的快照也不該改掉這一頁開機時採用的原文。
    await service.forMount({ floor: 80, scene: 'town' }, { closed: true }).api.snapshot();
    assert.equal((await commit(service)).ok, false);
    assert.equal(service.bootConflict, true);
    assert.equal(log.puts, 0);
    assert.deepEqual([...db.map], before);
  });
}

test('第一筆寫入在交易內比對原文，別頁只改旗標也擋住，重試或改用記憶體都不放行', async (t) => {
  const { service, adapter, db, log } = setup(t, raw(80, 'yard'));
  await service.resumeInfo(80);
  const next = JSON.parse(db.map.get(SLOT));
  next.world_flags.flag_f080_new = true;
  const changed = JSON.stringify(next);
  const update = adapter.update;
  adapter.update = (...args) => { db.map.set(SLOT, changed); return update(...args); };
  assert.equal((await commit(service)).ok, false);
  assert.equal(service.bootConflict, true);
  assert.equal(log.reads, 1);
  assert.equal(log.puts, 0);
  adapter.update = () => { throw new Error('storage unavailable'); };
  assert.equal((await commit(service)).ok, false);
  assert.equal(db.map.get(SLOT), changed);
});

test('讀取的後端失效只在記憶體繼續，原始資料與寫入次數不變', async (t) => {
  const before = raw();
  const { adapter, service, db, log } = setup(t, before);
  adapter.read = () => { throw new Error('storage unavailable'); };
  assert.equal(await service.resumeInfo(80), null);
  assert.equal(service.backend, 'memory');
  assert.deepEqual(await commit(service), { ok: true, persistent: false });
  assert.equal(db.map.get(SLOT), before);
  assert.equal(log.updates, 0);
});

test('第一次提交成功後解除比對，下一次換層保留別頁新增的旗標', async (t) => {
  const { service, db } = setup(t, null);
  assert.equal(await service.resumeInfo(80), null);
  assert.equal((await commit(service)).ok, true);
  const other = openSave({ floor: 80, adapter: db, channel: null, legacy: null, mirror: false, dev: false });
  t.after(() => other.close());
  assert.equal((await other.patch((w) => w.setFlag('flag_f080_new', true))).ok, true);
  assert.equal((await service.commitTravel(80, 'yard', 'yard-gate')).ok, true);
  assert.equal(entered(db).scene, 'yard');
  assert.equal(JSON.parse(db.map.get(SLOT)).world_flags.flag_f080_new, true);
  assert.equal(service.bootConflict, false);
});

for (const when of ['讀取交易前', '算好寫入內容後']) {
  test(`首次寫入在${when}失敗，降級只改記憶體並保留原檔`, async (t) => {
    const before = raw(80, 'yard');
    const { adapter, service, db } = setup(t, before);
    assert.equal((await service.resumeInfo(80)).resume.scene, 'yard');
    let calls = 0;
    adapter.update = async (fn) => {
      calls++;
      if (when === '算好寫入內容後') fn(db.map.get(SLOT));
      throw new Error('transaction failed');
    };
    assert.deepEqual(await commit(service), { ok: true, persistent: false });
    assert.equal(calls, 1);
    assert.equal(service.backend, 'memory');
    assert.equal(db.map.get(SLOT), before);
    assert.equal((await service.resumeInfo(80)).resume.scene, 'town');
  });
}

test('第一次提交時別頁已移除原檔，不能用已讀到的舊進度重建', async (t) => {
  const { db, service, log } = setup(t, raw(80, 'yard'));
  assert.equal((await service.resumeInfo(80)).resume.scene, 'yard');
  db.map.delete(SLOT);
  const r = await commit(service);
  assert.equal(r.ok, false);
  assert.equal(service.bootConflict, true);
  assert.equal(log.puts, 0);
  assert.equal(db.map.has(SLOT), false);
});

for (const [label, broken, expectedDetail, reasonPattern] of [
  ['損壞的 JSON 存檔', '{壞掉的存檔', 'unusable: json', /損壞/],
  ['結構不合格式的存檔', '{}', 'unusable: schema_version', /版本標記看不懂|不符合格式/],
  ['較新主版本的存檔', JSON.stringify({ ...createDefault(12, 'TEST'), schema_version: '2.0' }), 'readonly: newer-major', /比較新的版本/],
]) {
  test(`開機讀到${label}：不誤判衝突、回報真正原因、不寫入主檔且維持保護`, async (t) => {
    const { db, service, log } = setup(t, broken);
    assert.equal(await service.resumeInfo(80), null);
    assert.equal(service.bootWritePending, true);
    const r = await commit(service);
    assert.equal(r.ok, false);
    assert.equal(r.detail, expectedDetail);
    assert.match(r.reason, reasonPattern);
    assert.equal(service.bootConflict, false);
    assert.equal(service.bootWritePending, true);
    assert.equal(log.puts, 0);
    assert.equal(db.map.get(SLOT), broken);
  });
}

test('開機讀到壞檔後另一頁換入好的存檔：拒絕寫入、標記衝突且不寫入主檔', async (t) => {
  const { db, service, log } = setup(t, '{壞掉的存檔');
  assert.equal(await service.resumeInfo(80), null);
  const good = raw(12, 'hall');
  db.map.set(SLOT, good);
  const r = await commit(service);
  assert.equal(r.ok, false);
  assert.equal(service.bootConflict, true);
  assert.match(r.reason, /重新載入/);
  assert.equal(log.puts, 0);
  assert.equal(db.map.get(SLOT), good);
});
