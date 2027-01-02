import test from 'node:test';
import assert from 'node:assert/strict';
import { openSave, memoryAdapter, SLOT, LEGACY_KEY, STORAGE_NOTICE, REPLACED_NOTICE } from '../save.js';

const session = (adapter, extra = {}) => openSave({ floor: 15, adapter, legacy: null, channel: null, dev: false, ...extra });
const colOf = (adapter) => JSON.parse(adapter.map.get(SLOT)).player.col;

// 畫面比主檔舊時：有接 onReplaced 就擋下、等 load()；沒接就降級並提示一次，之後（含已排隊的）都不再寫進主檔。
test('pre-callback retry on a changed screen: guarded rejects until load, unguarded falls back to memory; queued writes never reach main', async () => {
  for (const guarded of [false, true]) {
    const base = memoryAdapter();
    const other = session(base);
    await other.patch(w => w.addCol(10));
    let fail = false, notifications = 0, calls = 0;
    const issues = [];
    const adapter = { ...base, async update(...args) {
      if (fail) {
        fail = false;
        await other.patch(w => w.addCol(20));
        throw new Error('abort');
      }
      return base.update(...args);
    } };
    const s = session(adapter, { onStorageIssue: i => issues.push(i), ...(guarded ? { onReplaced: () => notifications++ } : {}) });
    await s.load();
    fail = true;
    const first = s.patch(w => { calls++; w.addCol(1); });
    const queued = s.patch(w => { calls++; w.addCol(1); });
    if (!guarded) {
      for (const r of [await first, await queued, await s.patch(w => { calls++; w.addCol(1); })]) {
        assert.equal(r.ok, true);
        assert.equal(r.persistent, false);
      }
      assert.equal(calls, 3, 'each callback runs once');
      assert.equal(issues.length, 1);
      assert.deepEqual(issues[0].notice, STORAGE_NOTICE);
      await s.load();
      assert.equal((await s.patch(w => w.addCol(1))).persistent, false);
      assert.equal(colOf(base), 30, 'main keeps the other tab');
      continue;
    }
    assert.equal((await first).reason, 'replaced');
    assert.equal((await queued).reason, 'replaced');
    assert.equal(issues.length, 0);
    await s.backupStatus();
    await s.isUnlocked(15);
    await s.exportJSON();
    assert.equal((await s.patch(w => { calls++; })).reason, 'replaced');
    assert.equal(calls, 0);
    assert.equal(notifications, 1);
    await s.load();
    assert.equal((await s.patch(w => w.addCol(1))).ok, true);
  }
});

test('unchanged retry works and ordinary patches merge across tabs', async () => {
  const base = memoryAdapter();
  let fail = false;
  const adapter = { ...base, async update(...args) {
    if (fail) { fail = false; throw new Error('abort'); }
    return base.update(...args);
  } };
  const s = session(adapter), other = session(base);
  await s.load();
  fail = true;
  assert.equal((await s.patch(w => w.addCol(10))).ok, true);
  await other.patch(w => w.addCol(20));
  const result = await s.patch(w => w.addCol(3));
  assert.equal(result.ok, true);
  assert.equal(result.doc.player.col, 33);
});

test('failed replacement checks screen and confirmation again in next transaction', async () => {
  for (const guarded of [false, true]) for (const timing of ['before', 'after', 'none']) {
    const base = memoryAdapter(), other = session(base);
    await other.patch(w => w.addCol(10));
    let fail = false;
    const adapter = { ...base, async update(...args) {
      if (fail) {
        fail = false;
        const [fn, key = SLOT, also] = args;
        const cur = also ? await base.read(key, also) : await base.read(key);
        if (also) fn(...cur); else fn(cur);
        throw new Error('abort');
      }
      return base.update(...args);
    } };
    const issues = [], told = [];
    const s = session(adapter, { onStorageIssue: i => issues.push(i), ...(guarded ? { onReplaced: i => told.push(i) } : {}) });
    await s.load();
    if (timing === 'before') await other.patch(w => w.addCol(20));
    fail = true;
    assert.equal((await s.replace(null, { confirmed: true })).status, 'unavailable');
    if (timing === 'after') await other.patch(w => w.addCol(20));
    assert.equal(issues.length, 0);
    let calls = 0;
    const [result, queued] = await Promise.all([s.patch(w => { calls++; w.addCol(1); }), s.patch(w => { calls++; w.addCol(1); })]);
    if (timing === 'none') {
      assert.equal(result.persistent, true);
      assert.equal(queued.persistent, true);
      assert.equal(colOf(base), 12);
      assert.equal(issues.length + told.length, 0);
      continue;
    }
    assert.equal(colOf(base), 30, 'main keeps the other tab');
    if (guarded) {
      assert.equal(result.reason, 'replaced');
      assert.equal(queued.reason, 'replaced');
      assert.deepEqual([calls, told.length, issues.length], [0, 1, 0]);
    } else {
      assert.deepEqual([result.ok, result.persistent, queued.ok, queued.persistent], [true, false, true, false]);
      assert.deepEqual([calls, issues.length], [2, 1]);
      assert.deepEqual(issues[0].notice, STORAGE_NOTICE);
    }
  }
});

test('replay rejects a result computed from a newer tab after the screen was loaded', async () => {
  for (const guarded of [false, true]) for (const committed of [false, true]) {
    const base = memoryAdapter(), other = session(base);
    await other.patch(w => w.addCol(10));
    let fail = false, calls = 0;
    const adapter = { ...base, async update(fn, key = SLOT, also) {
      if (!fail) return base.update(fn, key, also);
      fail = false;
      if (committed) await base.update(fn, key, also);
      else { const cur = also ? await base.read(key, also) : await base.read(key); if (also) fn(...cur); else fn(cur); }
      throw new Error('abort');
    } };
    const issues = [];
    const s = session(adapter, { onStorageIssue: i => issues.push(i), ...(guarded ? { onReplaced() {} } : {}) });
    await s.load();
    await other.patch(w => w.addCol(20));
    fail = true;
    const r = await s.patch(w => { calls++; w.addCol(1); });
    assert.equal(calls, 1);
    if (!committed && !guarded) {
      assert.deepEqual([r.ok, r.persistent, issues.length], [true, false, 1]);
      await s.patch(w => w.addCol(1));
      assert.equal(colOf(base), 30, 'main keeps the other tab');
      continue;
    }
    assert.equal(committed ? r.ok : r.reason, committed ? true : 'replaced');
    assert.equal(issues.length, 0);
    await s.load();
    assert.equal((await s.patch(w => w.addCol(1))).persistent, true);
  }
});

test('unguarded: once a replay sees a newer write, it falls back with a notice and queued writes never reach main', async () => {
  const base = memoryAdapter(), other = session(base);
  await other.patch(w => w.addCol(10));
  let fail = false, calls = 0;
  const adapter = { ...base, async update(fn, key = SLOT, also) {
    if (!fail) return base.update(fn, key, also);
    fail = false;
    const cur = also ? await base.read(key, also) : await base.read(key);
    if (also) fn(...cur); else fn(cur);
    await other.patch(w => w.addCol(20));
    throw new Error('abort');
  } };
  const issues = [];
  const s = session(adapter, { onStorageIssue: i => issues.push(i) });
  await s.load();
  fail = true;
  const first = s.patch(w => { calls++; w.addCol(1); });
  const queued = s.patch(w => { calls++; w.addCol(1); });
  for (const r of [await first, await queued]) assert.deepEqual([r.ok, r.persistent], [true, false]);
  assert.equal(calls, 2, 'each callback runs once');
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0].notice, STORAGE_NOTICE);
  assert.equal(issues[0].backend, 'memory');
  await s.load();
  assert.equal((await s.patch(w => w.addCol(1))).persistent, false);
  assert.equal(colOf(base), 30, 'main keeps the other tab');
  // 新的 session（重新整理）讀到主檔，照常正式存檔
  const fresh = session(base);
  await fresh.load();
  assert.equal((await fresh.patch(w => w.addCol(1))).persistent, true);
  assert.equal(colOf(base), 31);
});

test('unguarded readonly fallback: a conflict reports readonly with a notice, queued writes stay out of main', async () => {
  for (const timing of ['pre-callback', 'post-callback', 'failed-import']) {
    const base = memoryAdapter(), other = session(base);
    await other.patch(w => w.addCol(10));
    let fail = false;
    const adapter = { ...base, async update(fn, key = SLOT, also) {
      if (!fail) return base.update(fn, key, also);
      fail = false;
      if (timing !== 'pre-callback') { const cur = also ? await base.read(key, also) : await base.read(key); if (also) fn(...cur); else fn(cur); }
      if (timing !== 'failed-import') await other.patch(w => w.addCol(20));
      throw new Error('abort');
    } };
    const issues = [];
    const s = session(adapter, { fallback: 'readonly', onStorageIssue: i => issues.push(i) });
    await s.load();
    fail = true;
    if (timing === 'failed-import') {
      assert.equal((await s.replace(null, { confirmed: true })).status, 'unavailable');
      await other.patch(w => w.addCol(20));
    }
    const all = await Promise.all([s.patch(w => w.addCol(1)), s.patch(w => w.addCol(1))]);
    for (const r of all) {
      assert.deepEqual([r.ok, r.status, r.reason], [false, 'readonly', 'storage'], timing);
      assert.deepEqual(r.notice, STORAGE_NOTICE);
    }
    assert.deepEqual([issues.length, issues[0].backend], [1, 'readonly']);
    assert.equal(colOf(base), 30, timing);
    // 樓層關掉這個 session 重開之後，照常正式存檔
    s.close();
    const again = session(adapter, { fallback: 'readonly' });
    assert.equal((await again.patch(w => w.addCol(1))).persistent, true);
    assert.equal(colOf(base), 31, timing);
  }
});

test('unguarded: failed import, then another tab writes, then the next commit aborts too: falls back, main untouched', async () => {
  for (const abort of ['pre-callback', 'post-callback']) {
    const base = memoryAdapter(), other = session(base);
    await other.patch(w => w.addCol(10));
    let mode = null;
    const adapter = { ...base, async update(fn, key = SLOT, also) {
      if (!mode) return base.update(fn, key, also);
      const run = mode === 'post-callback';
      mode = null;
      if (run) { const cur = also ? await base.read(key, also) : await base.read(key); if (also) fn(...cur); else fn(cur); }
      throw new Error('abort');
    } };
    const issues = [];
    const s = session(adapter, { onStorageIssue: i => issues.push(i) });
    await s.load();
    mode = 'post-callback';
    assert.equal((await s.replace(null, { confirmed: true })).status, 'unavailable');
    await other.patch(w => w.addCol(20));
    mode = abort;
    let calls = 0;
    const r = await s.patch(w => { calls++; w.addCol(1); });
    assert.deepEqual([r.ok, r.persistent, calls, issues.length], [true, false, 1, 1], abort);
    assert.equal(colOf(base), 30, abort);
  }
});

test('legacy written by another tab before retry is not overwritten', async () => {
  for (const guarded of [false, true]) {
  const base = memoryAdapter(), source = session(memoryAdapter());
  await source.patch(w => w.addCol(20));
  const legacyRaw = await source.exportJSON();
  const values = new Map();
  const legacy = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
  let fail = false, calls = 0;
  const adapter = { ...base, async update(...args) {
    if (fail) { fail = false; legacy.setItem(LEGACY_KEY, legacyRaw); throw new Error('abort'); }
    return base.update(...args);
  } };
  const issues = [];
  const s = session(adapter, { legacy, onStorageIssue: i => issues.push(i), ...(guarded ? { onReplaced() {} } : {}) });
  await s.load();
  fail = true;
  const r = await s.patch(w => { calls++; w.addCol(1); });
  if (guarded) {
    assert.equal(r.reason, 'replaced');
    assert.deepEqual(r.notice, REPLACED_NOTICE);
    assert.deepEqual([calls, issues.length], [0, 0]);
  } else {
    assert.deepEqual([r.ok, r.persistent], [true, false]);
    assert.deepEqual([calls, issues.length], [1, 1]);
  }
  assert.equal(base.map.get(SLOT) ?? null, null);
  assert.equal(legacy.getItem(LEGACY_KEY), legacyRaw);
  }
});

test('no false conflict: after an own successful merge the next single abort still saves to main', async () => {
  for (const guarded of [false, true]) for (const kind of ['pre-callback', 'post-callback']) {
    const base = memoryAdapter(), other = session(base);
    await other.patch(w => w.addCol(10));
    let fail = false;
    const adapter = { ...base, async update(fn, key = SLOT, also) {
      if (!fail) return base.update(fn, key, also);
      fail = false;
      if (kind === 'post-callback') { const cur = also ? await base.read(key, also) : await base.read(key); if (also) fn(...cur); else fn(cur); }
      throw new Error('abort');
    } };
    const issues = [];
    const s = session(adapter, { onStorageIssue: i => issues.push(i), ...(guarded ? { onReplaced: i => issues.push(i) } : {}) });
    await s.load();
    await other.patch(w => w.addCol(20));
    await s.patch(w => w.addCol(1));
    fail = true;
    const r = await s.patch(w => w.addCol(1));
    assert.deepEqual([r.ok, r.persistent, issues.length], [true, true, 0], kind);
    assert.equal(colOf(base), 32, kind);
  }
});

test('failed replacement in a session that never loaded still notices a later write from another tab', async () => {
  for (const guarded of [false, true]) {
    const base = memoryAdapter(), other = session(base);
    await other.patch(w => w.addCol(10));
    let fail = true;
    const adapter = { ...base, async update(fn, key = SLOT, also) {
      if (!fail) return base.update(fn, key, also);
      fail = false;
      const cur = also ? await base.read(key, also) : await base.read(key);
      if (also) fn(...cur); else fn(cur);
      throw new Error('abort');
    } };
    const issues = [];
    const s = session(adapter, { onStorageIssue: i => issues.push(i), ...(guarded ? { onReplaced() {} } : {}) });
    assert.equal((await s.replace(null, { confirmed: true })).status, 'unavailable');
    await other.patch(w => w.addCol(20));
    const r = await s.patch(w => w.addCol(1));
    if (guarded) assert.equal(r.reason, 'replaced');
    else assert.deepEqual([r.ok, r.persistent, issues.length], [true, false, 1]);
    assert.equal(colOf(base), 30);
  }
});
