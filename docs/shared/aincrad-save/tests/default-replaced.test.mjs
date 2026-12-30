// 沒有傳 onReplaced 時也預設比對換檔狀態：別頁重新開始或匯入後，改存記憶體（或唯讀）並提示一次，保護正式主檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  openSave,
  memoryAdapter as tempAdapter,
  localStorageAdapter,
  SLOT,
  SWAP_KEY,
  STORAGE_NOTICE,
  REPLACED_NOTICE,
} from '../save.js';

const BANNER_ID = 'aincrad-save-replaced-banner';
const YES = { confirmed: true };
const memoryAdapter = () => ({ ...tempAdapter(), durable: true });
const at = (floor, adapter, rest = {}) => openSave({ floor, adapter, legacy: null, channel: null, dev: false, ...rest });
const stored = (adapter) => JSON.parse(adapter.map.get(SLOT));
const refused = (r) => assert.deepEqual([r.ok, r.status, r.reason, r.notice], [false, 'rejected', 'replaced', REPLACED_NOTICE]);

const bus = () => {
  const ends = [], wait = [];
  const make = () => {
    const hs = new Set();
    const end = {
      hs,
      addEventListener: (_, h) => hs.add(h),
      removeEventListener: (_, h) => hs.delete(h),
      postMessage(data) {
        const go = () => { for (const o of ends) if (o !== end) for (const h of [...o.hs]) h({ data }); };
        if (make.held) wait.push(go); else go();
      },
    };
    ends.push(end);
    return end;
  };
  make.flush = () => { make.held = false; for (const go of wait.splice(0)) go(); };
  return make;
};

const backup = async (col, restarted = false) => {
  const a = memoryAdapter(), s = at(30, a);
  if (restarted) await s.replace(null, YES);
  await s.patch((w) => w.addCol(col));
  return s.exportJSON();
};

// 模擬不認得換檔序號的舊版後端（只有 1 參數 read、2 參數 update）
const legacyBackend = (a) => ({
  map: a.map,
  durable: true,
  read: (key) => a.read(key),
  update: (fn, key) => a.update((raw) => fn(raw), key),
});

// 輕量假 DOM：驗證內建提示條建立、去重、語言、無障礙屬性、關閉按鈕
function installFakeDom(t, { lang = 'zh-Hant', search = '' } = {}) {
  const origDoc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const origLoc = Object.getOwnPropertyDescriptor(globalThis, 'location');
  let reloads = 0;

  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    id: '',
    type: '',
    textContent: '',
    style: {},
    attrs: {},
    children: [],
    parentNode: null,
    listeners: new Map(),
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    },
    remove() { this.parentNode?.removeChild(this); },
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    },
    dispatch(type) {
      let stopped = false;
      const event = { stopPropagation() { stopped = true; } };
      for (let node = this; node && !stopped; node = node.parentNode)
        for (const fn of node.listeners.get(type) || []) fn(event);
      return stopped;
    },
    click() { this.dispatch('click'); },
  });

  const body = makeEl('body');
  const fakeDoc = {
    documentElement: { lang },
    body,
    createElement: makeEl,
    getElementById(id) {
      const find = (node) => {
        if (node.id === id) return node;
        for (const c of node.children) {
          const hit = find(c);
          if (hit) return hit;
        }
        return null;
      };
      return find(body);
    },
  };

  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: fakeDoc });
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    writable: true,
    value: { search, reload: () => { reloads++; } },
  });

  t.after(() => {
    if (origDoc) Object.defineProperty(globalThis, 'document', origDoc); else delete globalThis.document;
    if (origLoc) Object.defineProperty(globalThis, 'location', origLoc); else delete globalThis.location;
  });

  return {
    doc: fakeDoc,
    body,
    get reloads() { return reloads; },
    banner: () => fakeDoc.getElementById(BANNER_ID),
  };
}

test('沒傳 onReplaced（undefined 或 null）：別頁重新開始或匯入後，有無頻道都改存記憶體並提示一次，主檔完全不受影響', async () => {
  for (const onReplaced of [undefined, null]) {
    for (const withChannel of [false, true]) {
      for (const action of ['restart', 'import']) {
        const a = memoryAdapter(), ch = bus(), issues = [];
        const s = at(3, a, {
          onReplaced,
          channel: withChannel ? ch() : null,
          onStorageIssue: (info) => issues.push(info),
        });
        await s.load();
        assert.equal((await s.patch((w) => {
          w.addCol(910);
          w.setFlag('flag_f003_old', true);
          w.setWorld({ stage: 5 });
        })).ok, true);

        const other = at(15, a, { channel: withChannel ? ch() : null });
        const file = action === 'import' ? await backup(77, false) : null;
        assert.equal((await other.replace(file, YES)).ok, true);
        const snap = a.map.get(SLOT);

        const tag = `${onReplaced}/${withChannel}/${action}`;
        if (withChannel) {
          // 有頻道時，別頁換檔當下即降級並通知一次
          assert.equal(issues.length, 1, tag);
          assert.deepEqual(issues[0], { backend: 'memory', reason: 'replaced', notice: REPLACED_NOTICE });
        }

        const r1 = await s.patch((w) => {
          w.addCol(10);
          w.setFlag('flag_f003_old', true);
          w.clearBoss();
        });
        assert.deepEqual([r1.ok, r1.persistent, r1.backend, r1.notice], [true, false, 'memory', REPLACED_NOTICE], tag);
        assert.equal(r1.doc.player.col, 920, '記憶體保留本頁原本進度，不混入別頁新檔');
        assert.equal(a.map.get(SLOT), snap, `${tag}：主檔不能被舊分頁改寫`);
        assert.equal(stored(a).player.col, action === 'import' ? 77 : 0);
        assert.equal(stored(a).world_flags.flag_f003_old, undefined);
        assert.deepEqual(stored(a).progression.cleared_bosses, []);
        assert.equal(issues.length, 1, `${tag}：只提示一次`);
        assert.deepEqual(issues[0], { backend: 'memory', reason: 'replaced', notice: REPLACED_NOTICE });
        assert.deepEqual(await s.storageStatus(), { backend: 'memory', persistent: false, reason: 'replaced', notice: REPLACED_NOTICE });

        // 之後即使再 load()、再 patch()，仍只在記憶體裡，不碰正式主檔
        const reloaded = await s.load();
        assert.deepEqual([reloaded.persistent, reloaded.doc.player.col], [false, 920]);
        const r2 = await s.patch((w) => w.addCol(5));
        assert.deepEqual([r2.ok, r2.persistent, r2.doc.player.col], [true, false, 925]);
        assert.equal(a.map.get(SLOT), snap);
        assert.equal(issues.length, 1);

        // 重整後新開 session，正常讀寫新主檔
        const fresh = at(3, a);
        assert.equal((await fresh.load()).doc.player.col, action === 'import' ? 77 : 0);
        assert.equal((await fresh.patch((w) => w.addCol(3))).persistent, true);
        assert.equal(stored(a).player.col, action === 'import' ? 80 : 3);
        s.close();
        other.close();
        fresh.close();
      }
    }
  }
});

test('沒傳 onReplaced：無頻道且匯入檔沒有 restarted_at 時，靠換檔序號改存記憶體，可匯出本頁進度且主檔留著新備份', async () => {
  const a = memoryAdapter(), issues = [];
  const s = at(74, a, { onStorageIssue: (info) => issues.push(info) });
  await s.load();
  await s.patch((w) => w.addCol(500));

  const file = await backup(88, false);
  assert.equal('restarted_at' in (JSON.parse(file).save_meta ?? {}), false);
  assert.equal((await at(15, a).replace(file, YES)).ok, true);

  const r = await s.patch((w) => w.addCol(12));
  assert.deepEqual([r.ok, r.persistent, r.notice, r.doc.player.col], [true, false, REPLACED_NOTICE, 512]);
  assert.equal(stored(a).player.col, 88);
  assert.equal(issues.length, 1);
  assert.equal(JSON.parse(await s.exportJSON()).player.col, 512, '舊分頁可匯出記憶體裡的進度救援');
});

test('沒傳 onReplaced 且 fallback 為 readonly（第 54 層模式）：轉唯讀回 reason=replaced（非 storage），不觸發誤重連', async () => {
  for (const withChannel of [false, true]) {
    const a = memoryAdapter(), ch = bus(), issues = [];
    const s = at(54, a, {
      fallback: 'readonly',
      channel: withChannel ? ch() : null,
      onStorageIssue: (info) => issues.push(info),
    });
    await s.load();
    await s.patch((w) => w.addCol(400));

    await at(15, a, { channel: withChannel ? ch() : null }).replace(null, YES);
    const r = await s.patch((w) => {
      w.addCol(50);
      w.clearBoss();
    });
    assert.deepEqual([r.ok, r.status, r.reason, r.notice], [false, 'readonly', 'replaced', REPLACED_NOTICE]);
    assert.equal(issues.length, 1);
    assert.deepEqual(issues[0], { backend: 'readonly', reason: 'replaced', notice: REPLACED_NOTICE });
    assert.deepEqual(stored(a).progression.cleared_bosses, []);
    assert.equal(stored(a).player.col, 0);
    s.close();
  }
});

test('沒傳 onReplaced 且訂閱 onChange(() => load()) 並立刻寫回（第 43 層模式）：先降級改存記憶體，主檔不被舊記憶體蓋掉', async () => {
  const a = memoryAdapter(), ch = bus(), issues = [];
  const s = at(43, a, { channel: ch(), onStorageIssue: (info) => issues.push(info) });
  await s.load();
  await s.patch((w) => {
    w.setFlag('flag_f043_done', true);
    w.setWorld({ act2: { cleared: true } });
  });
  let inMemoryCleared = true;
  let syncDone = Promise.resolve();
  const off = s.onChange(() => {
    // 模擬第 43 層未略過 replaced，收到廣播就重讀並把記憶體裡的舊進度補寫回去
    syncDone = (async () => {
      await s.load();
      if (inMemoryCleared) {
        await s.patch((w) => {
          w.setFlag('flag_f043_done', true);
          w.setWorld({ act2: { cleared: true } });
        });
      }
    })();
  });

  await at(15, a, { channel: ch() }).replace(null, YES);
  await syncDone;

  assert.equal(stored(a).world_flags.flag_f043_done, undefined, '主檔不能被 onChange 裡的寫回蓋掉');
  assert.equal(stored(a).floor043_world, undefined);
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0], { backend: 'memory', reason: 'replaced', notice: REPLACED_NOTICE });
  off();
  s.close();
});

test('沒傳 onReplaced：瀏覽器環境顯示內建頂端提示條（中／英文、去重、關閉按鈕、關掉後同輪不重複彈出）', async (t) => {
  // 中文預設 + 多 session 去重
  {
    const dom = installFakeDom(t, { lang: 'zh-Hant', search: '' });
    const a = memoryAdapter(), ch = bus();
    const s1 = at(3, a, { channel: ch() });
    const s2 = at(74, a, { channel: ch() });
    await s1.load();
    await s2.load();

    await at(15, a, { channel: ch() }).replace(null, YES);
    const bar = dom.banner();
    assert.ok(bar, '應建立內建提示條');
    assert.equal(dom.body.children.filter((c) => c.id === BANNER_ID).length, 1, '多個 session 只顯示一條');
    assert.equal(bar.getAttribute('role'), null);
    assert.equal(bar.getAttribute('aria-live'), null);
    assert.equal(bar.children[0].getAttribute('role'), 'alert');
    assert.equal(bar.children[0].getAttribute('aria-live'), null);
    assert.equal(bar.style.pointerEvents, 'none');
    assert.equal(bar.children[0].style.pointerEvents, 'none');
    assert.equal(bar.children[1].style.pointerEvents, 'auto');
    assert.equal(bar.children.length, 2);
    assert.equal(bar.children[0].textContent, REPLACED_NOTICE.zh);

    const dismissBtn = bar.children[1];
    assert.equal(dismissBtn.textContent, '關閉');
    let leaked = 0;
    dom.body.addEventListener('pointerdown', () => leaked++);
    dom.body.addEventListener('click', () => leaked++);
    assert.equal(dismissBtn.dispatch('pointerdown'), true);
    dismissBtn.click();
    assert.equal(leaked, 0);
    assert.equal(dom.banner(), null);

    // 之後再 patch（已在記憶體模式）不再重複彈出
    assert.equal((await s1.patch((w) => w.addCol(1))).persistent, false);
    assert.equal(dom.banner(), null);
    s1.close();
    s2.close();
  }

  // 英文（?lang=en 優先於 <html lang="zh-Hant">）
  {
    const dom = installFakeDom(t, { lang: 'zh-Hant', search: '?lang=en' });
    const a = memoryAdapter();
    const s = at(27, a);
    await s.load();
    await at(15, a).replace(null, YES);
    assert.equal((await s.patch((w) => w.addCol(1))).persistent, false);
    const bar = dom.banner();
    assert.ok(bar);
    assert.equal(bar.children[0].textContent, REPLACED_NOTICE.en);
    assert.equal(bar.children[1].textContent, 'Dismiss');
  }

  // ?lang=zh 優先於 <html lang="en">
  {
    const dom = installFakeDom(t, { lang: 'en', search: '?lang=zh' });
    const a = memoryAdapter();
    const s = at(27, a);
    await s.load();
    await at(15, a).replace(null, YES);
    assert.equal((await s.patch((w) => w.addCol(1))).persistent, false);
    assert.equal(dom.banner()?.children[0].textContent, REPLACED_NOTICE.zh);
  }
});

test('有傳 onReplaced 的樓層行為不變；唯讀 session（?dev=1 / readOnly）不降級、不通知也不建立內建提示條', async (t) => {
  const dom = installFakeDom(t, { lang: 'zh-Hant' });
  const a = memoryAdapter(), ch = bus();

  const customCalls = [], customIssues = [];
  const guarded = at(15, a, {
    channel: ch(),
    onReplaced: (e) => customCalls.push(e),
    onStorageIssue: (i) => customIssues.push(i),
  });
  await guarded.load();

  const previewIssues = [];
  const preview = at(43, a, {
    channel: ch(),
    readOnly: true,
    onStorageIssue: (i) => previewIssues.push(i),
  });
  await preview.load();

  await at(10, a, { channel: ch() }).replace(null, YES);

  assert.deepEqual(customCalls, [{ notice: REPLACED_NOTICE }]);
  assert.equal(customIssues.length, 0, '傳了 onReplaced 不應走降級或呼叫 onStorageIssue');
  assert.equal(previewIssues.length, 0, '唯讀 session 不應降級或呼叫 onStorageIssue');
  assert.equal(dom.banner(), null, '傳了 onReplaced 與 readOnly 都不應建立內建提示條');
  refused(await guarded.patch((w) => w.addCol(5)));
  assert.equal(dom.banner(), null);

  // 有傳 onReplaced 的樓層重新 load() 後照常恢復正式存檔
  await guarded.load();
  assert.equal((await guarded.patch((w) => w.addCol(5))).persistent, true);
  assert.equal(stored(a).player.col, 5);

  guarded.close();
  preview.close();
});

test('只實作 postMessage 的最小頻道替身：不傳 onReplaced 時 openSave／patch／close 都不出錯，且仍保護主檔', async () => {
  const a = memoryAdapter(), sent = [];
  const minimalChannel = { postMessage: (m) => sent.push(m) };
  const s = at(30, a, { channel: minimalChannel });
  await s.load();
  assert.equal((await s.patch((w) => w.addCol(20))).persistent, true);
  assert.equal(sent.length, 1);

  await at(15, a).replace(null, YES);
  const r = await s.patch((w) => w.addCol(5));
  assert.deepEqual([r.ok, r.persistent, r.notice], [true, false, REPLACED_NOTICE]);
  assert.equal(stored(a).player.col, 0);
  assert.doesNotThrow(() => s.close());
});

test('只 patch 不 load 的短命連線（第 29、52 層模式）：每次新開連線都能正常正式寫入，同一條連線寫過後若別頁換檔才改存記憶體', async () => {
  const a = memoryAdapter();
  await at(15, a).replace(null, YES);

  const report = async (step) => {
    const s = at(29, a);
    const r = await s.patch((w) => {
      w.setFlag('flag_f029_unfinished_route_to_f030', true);
      w.setWorld({ step });
    });
    s.close();
    return r;
  };
  assert.equal((await report(1)).persistent, true);
  await at(15, a).replace(null, YES);
  assert.equal((await report(2)).persistent, true, '換檔後新開的短命連線照常正式寫進新存檔');
  assert.equal(stored(a).floor029_world.step, 2);

  // 同一條連線寫過一次後，若別頁換檔，第二次寫入改存記憶體且不碰主檔
  const longLived = at(29, a);
  assert.equal((await longLived.patch((w) => w.setWorld({ step: 3 }))).persistent, true);
  await at(15, a).replace(null, YES);
  const r = await longLived.patch((w) => w.setWorld({ step: 4 }));
  assert.deepEqual([r.ok, r.persistent, r.notice], [true, false, REPLACED_NOTICE]);
  assert.equal(stored(a).floor029_world, undefined);
  longLived.close();
});

test('模擬無序號後端與新版並用：換檔後保留舊進度，重新開啟可持久寫入與匯出', async (t) => {
  const dom = installFakeDom(t, { lang: 'zh-Hant' });

  // 方向 A：無序號後端（不寫 SWAP_KEY、廣播不帶 swap）換檔，新版沒傳 onReplaced 的分頁改存記憶體並顯示提示條
  {
    const a = memoryAdapter(), ch = bus(), issues = [];
    const freshTab = at(3, a, { channel: ch(), onStorageIssue: (i) => issues.push(i) });
    await freshTab.load();
    await freshTab.patch((w) => w.addCol(300));

    const oldPeer = at(15, legacyBackend(a), { channel: ch() });
    assert.equal((await oldPeer.replace(await backup(42, false), YES)).ok, true);
    assert.equal(a.map.has(SWAP_KEY), false, '舊版後端沒有寫入換檔序號');
    const r = await freshTab.patch((w) => w.addCol(10));
    assert.deepEqual([r.ok, r.persistent, r.notice], [true, false, REPLACED_NOTICE]);
    assert.equal(stored(a).player.col, 42);
    assert.equal(issues.length, 1);
    assert.ok(dom.banner(), '無序號後端換檔後仍顯示提示條');
    freshTab.close();
    oldPeer.close();
    dom.banner()?.remove();
  }

  // 方向 A2：沒有頻道時，無序號後端重新開始（有 restarted_at，沒寫 SWAP_KEY），新版分頁也改存記憶體
  {
    const a = memoryAdapter();
    const freshTab = at(3, a);
    await freshTab.load();
    await freshTab.patch((w) => w.addCol(300));
    await at(15, legacyBackend(a)).replace(null, YES);
    assert.equal(a.map.has(SWAP_KEY), false);
    const r = await freshTab.patch((w) => w.addCol(10));
    assert.deepEqual([r.ok, r.persistent, r.notice], [true, false, REPLACED_NOTICE]);
    assert.equal(stored(a).player.col, 0);
    dom.banner()?.remove();
  }

  // 方向 B：新版換檔後，無序號後端重新開啟可持久讀寫、備份及匯出
  {
    const a = memoryAdapter();
    const oldTab = at(30, legacyBackend(a));
    await oldTab.patch((w) => w.addCol(5));
    await at(15, a).replace(null, YES);
    const swap = a.map.get(SWAP_KEY);
    assert.ok(Number(swap) > 0);
    const oldLoad = await oldTab.load();
    assert.deepEqual([oldLoad.doc.player.col, oldLoad.persistent], [5, false]);
    const reopened = at(30, legacyBackend(a));
    assert.equal((await reopened.load()).doc.player.col, 0);
    const written = await reopened.patch((w) => w.addCol(7));
    assert.deepEqual([written.ok, written.persistent], [true, true]);
    assert.equal((await reopened.backupStatus()).rev, 1);
    const exported = await reopened.exportJSON();
    assert.equal(exported.includes(swap), false);
    assert.equal(JSON.parse(exported).player.col, 7);
    assert.equal(a.map.get(SWAP_KEY), swap);
    dom.banner()?.remove();
  }

  // 方向 C：新舊兩版平常各自 patch 互不誤降級
  {
    const a = memoryAdapter(), ch = bus();
    const freshTab = at(3, a, { channel: ch() });
    const oldTab = at(15, legacyBackend(a), { channel: ch() });
    await freshTab.load();
    await oldTab.load();
    assert.equal((await freshTab.patch((w) => w.addCol(10))).persistent, true);
    assert.equal((await oldTab.patch((w) => w.addCol(20))).persistent, true);
    assert.equal((await freshTab.patch((w) => w.addCol(30))).persistent, true);
    assert.equal(stored(a).player.col, 60);
    assert.equal(dom.banner(), null);
    freshTab.close();
    oldTab.close();
  }
});

test('不支援換檔序號的 localStorageAdapter：沒傳 onReplaced 時重新開始靠 restarted_at 改存記憶體，有頻道時匯入也改存記憶體', async () => {
  const bag = new Map();
  const fakeLS = {
    getItem: (k) => (bag.has(k) ? bag.get(k) : null),
    setItem: (k, v) => { bag.set(k, String(v)); },
  };
  const ch = bus();
  const a1 = localStorageAdapter(fakeLS);
  const a2 = localStorageAdapter(fakeLS);

  // 重新開始（無頻道也擋得住）
  const s1 = at(30, a1);
  await s1.load();
  await s1.patch((w) => w.addCol(50));
  await at(15, a2).replace(null, YES);
  const r1 = await s1.patch((w) => w.addCol(1));
  assert.deepEqual([r1.ok, r1.persistent, r1.notice], [true, false, REPLACED_NOTICE]);
  assert.equal(JSON.parse(bag.get('aincrad-save.main')).player.col, 0);

  // 匯入無 restarted_at 檔案（有頻道擋得住）
  const s2 = at(30, a1, { channel: ch() });
  await s2.load();
  await at(15, a2, { channel: ch() }).replace(await backup(99, false), YES);
  const r2 = await s2.patch((w) => w.addCol(1));
  assert.deepEqual([r2.ok, r2.persistent, r2.notice], [true, false, REPLACED_NOTICE]);
  assert.equal(JSON.parse(bag.get('aincrad-save.main')).player.col, 99);
  s2.close();
});

test('沒傳 onReplaced（無頻道）：load() 還沒回來前排隊的舊寫入，讀到別頁換過的新檔時直接回 replaced 不汙染新檔', async () => {
  const a = memoryAdapter();
  const s = at(30, a);
  await s.load();
  await s.patch((w) => w.addCol(200));

  await at(15, a).replace(null, YES);
  const reading = s.load();
  let calls = 0;
  const queued = s.patch((w) => { calls++; w.addCol(99); });
  const loaded = await reading;
  assert.deepEqual([loaded.doc.player.col, loaded.persistent], [200, false]);
  refused(await queued);
  assert.equal(calls, 0);
  assert.equal(stored(a).player.col, 0);
  // 降級後重讀仍保留本頁進度，只有新 session 能正式寫入
  assert.equal((await s.patch((w) => w.addCol(5))).persistent, false);
  assert.equal(stored(a).player.col, 0);
  const fresh = at(30, a);
  assert.equal((await fresh.load()).doc.player.col, 0);
  assert.equal((await fresh.patch((w) => w.addCol(5))).persistent, true);
  assert.equal(stored(a).player.col, 5);
});

test('沒傳 onReplaced：MIGRATION 的 moveOldSave 等玩家回答時別頁匯入新備份，舊頁改存記憶體且不汙染新主檔', async (t) => {
  const dom = installFakeDom(t, { lang: 'zh-Hant' });
  const md = readFileSync(new URL('../MIGRATION.md', import.meta.url), 'utf8');
  const code = [...md.matchAll(/```js\r?\n([\s\S]*?)```/g)].map((m) => m[1]).find((c) => c.includes('moveOldSave'));
  const { moveOldSave } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => (k === 'sao_floor030_save' ? JSON.stringify({ col: 5680, exp: 24 }) : null) },
  });

  const a = memoryAdapter(), issues = [];
  const s = at(30, a, { onStorageIssue: (i) => issues.push(i) });
  const other = at(15, a);
  await other.replace(null, YES);
  await s.load();
  const imported = await backup(222, false);
  let swapped = false;
  const r = await moveOldSave(s, async () => {
    if (!swapped) {
      swapped = true;
      assert.equal((await other.replace(imported, YES)).ok, true);
    }
    return true;
  });

  assert.deepEqual([r.persistent, r.notice], [false, REPLACED_NOTICE]);
  assert.equal(issues.length, 1);
  assert.equal(stored(a).player.col, 222, '新匯入的主檔不能被舊分頁搬移汙染');
  assert.equal(stored(a).player.exp, 0);
  assert.equal(stored(a).save_meta.moved_old, undefined);
  assert.ok(dom.banner(), '應顯示內建提示條');
});

test('已因儲存故障降級後，別頁再換檔不重複呼叫 onStorageIssue、不彈換檔提示條、維持 STORAGE_NOTICE', async (t) => {
  const dom = installFakeDom(t, { lang: 'zh-Hant' });
  const base = memoryAdapter(), ch = bus(), issues = [];
  let down = false;
  const flaky = {
    ...base,
    read: (...args) => (down ? Promise.reject(new Error('disk')) : base.read(...args)),
    update: (...args) => (down ? Promise.reject(new Error('disk')) : base.update(...args)),
  };
  const s = at(3, flaky, { channel: ch(), onStorageIssue: (i) => issues.push(i) });
  await s.load();
  down = true;
  const r1 = await s.patch((w) => w.addCol(10));
  assert.deepEqual([r1.ok, r1.persistent, r1.notice], [true, false, STORAGE_NOTICE]);
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0].notice, STORAGE_NOTICE);
  assert.equal(dom.banner(), null);

  await at(15, base, { channel: ch() }).replace(null, YES);
  const r2 = await s.patch((w) => w.addCol(5));
  assert.deepEqual([r2.ok, r2.persistent, r2.notice], [true, false, STORAGE_NOTICE]);
  assert.equal(issues.length, 1);
  assert.equal(dom.banner(), null);
  s.close();
});
