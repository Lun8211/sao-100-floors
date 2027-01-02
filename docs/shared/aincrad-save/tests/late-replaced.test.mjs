// 換檔通知抵達時，正式交易可能仍在等待執行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSave, memoryAdapter, createDefault, SLOT } from '../save.js';

function gate() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

function doc(scene) {
  const d = createDefault(1, 'TEST');
  d.floor001_world = { scene };
  return d;
}

function bus() {
  const ends = [];
  return () => {
    const listeners = new Set();
    const end = {
      addEventListener: (_, f) => listeners.add(f),
      removeEventListener: (_, f) => listeners.delete(f),
      postMessage(data) {
        for (const other of ends) if (other !== end) other.deliver(data);
      },
      deliver(data) {
        for (const f of [...listeners]) f({ data });
      },
    };
    ends.push(end);
    return end;
  };
}

function setup(fallback = 'memory') {
  const base = { ...memoryAdapter(new Map([[SLOT, JSON.stringify(doc('OLD'))]])), durable: true };
  let pause = null;
  const adapter = {
    ...base,
    async update(...args) {
      if (pause) {
        const p = pause;
        pause = null;
        p.enter.resolve();
        await p.release.promise;
      }
      return base.update(...args);
    },
  };
  const channel = bus();
  const issues = [];
  const changes = [];
  const a = openSave({
    floor: 1, adapter, channel: channel(), legacy: null, mirror: false, fallback,
    onStorageIssue: (x) => issues.push(x),
  });
  const b = openSave({ floor: 1, adapter: base, channel: channel(), legacy: null, mirror: false });
  a.onChange((x) => changes.push(x));
  return {
    base, a, b, issues, changes,
    hold() {
      pause = { enter: gate(), release: gate() };
      return pause;
    },
  };
}

for (const fallback of ['memory', 'readonly']) {
  test('廣播降級後才執行正式交易：' + fallback, async () => {
    const x = setup(fallback);
    await x.a.load();
    await x.b.load();
    const g = x.hold();
    let calls = 0;
    const pending = x.a.patch((w) => {
      calls++;
      w.setWorld({ scene: 'OLD' });
    });
    await g.enter.promise;
    await x.b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
    const raw = x.base.map.get(SLOT);
    assert.equal((await x.a.storageStatus()).persistent, false);
    g.release.resolve();
    const result = await pending;
    assert.equal(x.base.map.get(SLOT), raw);
    assert.equal(x.issues.length, 1);
    assert.equal(x.changes.length, 1);
    assert.deepEqual([result.ok, calls], fallback === 'memory' ? [true, 1] : [false, 0]);
    if (result.ok) assert.deepEqual([result.persistent, result.doc.floor001_world.scene], [false, 'OLD']);
    assert.equal((await x.a.load()).doc.floor001_world.scene, 'OLD');
    x.a.close();
    x.b.close();
  });
}

for (const fallback of ['memory', 'readonly']) {
  test('自己這筆已寫成，等交易完成時才收到換檔通知：記憶體副本和匯出內容都留著這一筆：' + fallback, async () => {
    const base = { ...memoryAdapter(new Map([[SLOT, JSON.stringify(doc('OLD'))]])), durable: true };
    const channel = bus(), done = gate(), release = gate();
    let hold = false;
    const slow = {
      ...base,
      async update(...args) {
        const result = await base.update(...args); // 已經寫成，只是還沒回報完成
        if (hold) { hold = false; done.resolve(); await release.promise; }
        return result;
      },
    };
    const a = openSave({ floor: 1, adapter: slow, channel: channel(), legacy: null, mirror: false, fallback });
    const b = openSave({ floor: 1, adapter: base, channel: channel(), legacy: null, mirror: false });
    await a.load();
    await b.load();
    hold = true;
    const pending = a.patch((w) => w.setWorld({ scene: 'LAST' }));
    await done.promise;
    assert.equal(JSON.parse(base.map.get(SLOT)).floor001_world.scene, 'LAST');
    await b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
    const raw = base.map.get(SLOT);
    assert.equal((await a.storageStatus()).persistent, false);
    release.resolve();
    assert.equal((await pending).ok, true);
    assert.equal(JSON.parse(await a.exportJSON()).floor001_world.scene, 'LAST');
    assert.equal((await a.load()).doc.floor001_world.scene, 'LAST');
    assert.equal(base.map.get(SLOT), raw);
    a.close();
    b.close();
  });
}

test('換檔交易延遲時降級，只在記憶體完成自己的換檔', async () => {
  const x = setup();
  await x.a.load();
  await x.b.load();
  const g = x.hold();
  const pending = x.a.replace(JSON.stringify(doc('A')), { confirmed: true });
  await g.enter.promise;
  await x.b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
  const raw = x.base.map.get(SLOT);
  g.release.resolve();
  const result = await pending;
  assert.deepEqual([result.ok, result.persistent], [true, false]);
  assert.equal(x.base.map.get(SLOT), raw);
  assert.equal((await x.a.load()).doc.floor001_world.scene, 'A');
  x.a.close();
  x.b.close();
});

test('無頻道重讀發現換檔時保留舊畫面並拒絕已排隊寫入', async () => {
  const base = { ...memoryAdapter(new Map([[SLOT, JSON.stringify(doc('OLD'))]])), durable: true };
  const a = openSave({ floor: 1, adapter: base, channel: null, legacy: null, mirror: false });
  const b = openSave({ floor: 1, adapter: base, channel: null, legacy: null, mirror: false });
  await a.load();
  await b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
  const raw = base.map.get(SLOT);
  const loading = a.load();
  let calls = 0;
  const writing = a.patch(() => calls++);
  const result = await loading;
  assert.deepEqual([result.persistent, result.doc.floor001_world.scene], [false, 'OLD']);
  assert.equal((await writing).reason, 'replaced');
  assert.equal(calls, 0);
  assert.equal((await a.patch((w) => w.setWorld({ scene: 'MEM' }))).persistent, false);
  assert.equal(base.map.get(SLOT), raw);
  const fresh = openSave({ floor: 1, adapter: base, channel: null, legacy: null });
  assert.equal((await fresh.load()).doc.floor001_world.scene, 'NEW');
  assert.equal((await fresh.patch((w) => w.setWorld({ scene: 'FRESH' }))).persistent, true);
  a.close();
  b.close();
  fresh.close();
});

test('第二次交易執行前收到無序號換檔通知，保留新主檔且回呼只執行一次', async () => {
  const base = { ...memoryAdapter(new Map([[SLOT, JSON.stringify(doc('OLD'))]])), durable: true };
  const channel = bus();
  const enter = gate();
  const release = gate();
  let attempt = 0;
  let calls = 0;
  const legacy = {
    durable: true,
    read: (key) => base.read(key),
    update: (fn, key) => base.update((raw) => fn(raw), key),
  };
  const adapter = {
    ...legacy,
    async update(fn, key) {
      if (++attempt === 1) {
        await base.read(key).then((raw) => fn(raw));
        throw Error('aborted');
      }
      enter.resolve();
      await release.promise;
      return legacy.update(fn, key);
    },
  };
  const a = openSave({ floor: 1, adapter, channel: channel(), legacy: null, mirror: false });
  const b = openSave({ floor: 1, adapter: legacy, channel: channel(), legacy: null, mirror: false });
  await a.load();
  await b.load();
  const pending = a.patch((w) => {
    calls++;
    w.setWorld({ scene: 'OLD' });
  });
  await enter.promise;
  await b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
  const raw = base.map.get(SLOT);
  assert.equal((await a.storageStatus()).persistent, false);
  release.resolve();
  const result = await pending;
  assert.deepEqual([result.ok, result.persistent, calls], [true, false, 1]);
  assert.equal(base.map.get(SLOT), raw);
  assert.equal((await a.load()).doc.floor001_world.scene, 'OLD');
  a.close();
  b.close();
});

test('讀取延遲期間收到換檔通知，load 回傳記憶體舊進度', async () => {
  const base = { ...memoryAdapter(new Map([[SLOT, JSON.stringify(doc('OLD'))]])), durable: true };
  const channel = bus();
  const enter = gate();
  const release = gate();
  let hold = false;
  const adapter = {
    ...base,
    async read(...args) {
      if (hold) {
        hold = false;
        enter.resolve();
        await release.promise;
      }
      return base.read(...args);
    },
  };
  const a = openSave({ floor: 1, adapter, channel: channel(), legacy: null, mirror: false });
  const b = openSave({ floor: 1, adapter: base, channel: channel(), legacy: null, mirror: false });
  await a.load();
  await b.load();
  hold = true;
  const pending = a.load();
  await enter.promise;
  await b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
  const raw = base.map.get(SLOT);
  release.resolve();
  const result = await pending;
  assert.deepEqual([result.status, result.persistent, result.doc.floor001_world.scene], ['ok', false, 'OLD']);
  assert.equal(base.map.get(SLOT), raw);
  a.close();
  b.close();
});

test('舊鍵搬移交易延遲時收到換檔通知，不寫入正式主檔', async () => {
  const base = { ...memoryAdapter(new Map([[SLOT, JSON.stringify(doc('OLD'))]])), durable: true };
  const channel = bus();
  const enter = gate();
  const release = gate();
  let hold = false;
  const adapter = {
    ...base,
    async update(...args) {
      if (hold) {
        hold = false;
        enter.resolve();
        await release.promise;
      }
      return base.update(...args);
    },
  };
  const legacy = { getItem: () => JSON.stringify(doc('LEGACY')) };
  const a = openSave({ floor: 1, adapter, channel: channel(), legacy, mirror: false });
  const b = openSave({ floor: 1, adapter: base, channel: channel(), legacy: null, mirror: false });
  await a.load();
  await b.load();
  base.map.delete(SLOT);
  hold = true;
  const pending = a.load();
  await enter.promise;
  await b.replace(JSON.stringify(doc('NEW')), { confirmed: true });
  const raw = base.map.get(SLOT);
  release.resolve();
  assert.equal((await pending).persistent, false);
  assert.equal(base.map.get(SLOT), raw);
  a.close();
  b.close();
});
