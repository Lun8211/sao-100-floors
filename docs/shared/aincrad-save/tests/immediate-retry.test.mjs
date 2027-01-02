// 驗證：匯入／重新開始寫入失敗不降級整個 session，以及 patch 正式交易中止時在同一次呼叫內立刻重試一次。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  openSave,
  memoryAdapter as tempAdapter,
  localStorageAdapter,
  createDefault,
  SLOT,
  SWAP_KEY,
  EXPORT_KEY,
  LEGACY_KEY,
  STORAGE_NOTICE,
  REPLACED_NOTICE,
  LEGACY_NOTICE,
  isRewardClaimed,
} from '../save.js';

const memoryAdapter = () => ({ ...tempAdapter(), durable: true });
const YES = { confirmed: true };
const at = (floor, adapter, rest = {}) => openSave({ floor, adapter, legacy: null, channel: null, dev: false, ...rest });
const stored = (adapter) => JSON.parse(adapter.map.get(SLOT));
const fakeLegacy = (initial) => {
  const m = new Map(initial === undefined ? [] : [[LEGACY_KEY, initial]]);
  return {
    m,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, v),
  };
};
const fileOf = (text) => ({ text: async () => text, size: Buffer.byteLength(text, 'utf8') });
const backupOf = async (mutate) => {
  const a = memoryAdapter();
  const s = at(15, a);
  await s.patch(mutate);
  return s.exportJSON();
};
const bus = () => {
  const ends = [];
  return () => {
    const hs = new Set();
    const end = {
      addEventListener: (_, h) => hs.add(h),
      removeEventListener: (_, h) => hs.delete(h),
      postMessage(data) {
        for (const o of ends) if (o !== end) for (const h of [...o.hs]) h({ data });
      },
      hs,
    };
    ends.push(end);
    return end;
  };
};

// ---------- 1. replace / importFile 寫入失敗不降級 ----------

test('replace 與 importFile 寫入失敗時不降級，原主檔保留，下一次 patch 正常寫正式後端', async () => {
  for (const mode of ['replace', 'import']) {
    const base = memoryAdapter();
    await at(15, base).patch((w) => {
      w.addCol(250);
      w.setWorld({ stage: 'ORIGINAL' });
    });
    const beforeRaw = base.map.get(SLOT);
    const leg = fakeLegacy(beforeRaw);
    let failOnce = true;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        if (failOnce) {
          failOnce = false;
          // 模擬交易在回呼後中止
          const cur = await base.read(key, also);
          if (also) fn(...cur); else fn(cur);
          throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
        }
        return base.update(fn, key, also);
      },
    };
    const issues = [];
    const s = at(15, adapter, { legacy: leg, onStorageIssue: (i) => issues.push(i) });
    await s.load();

    const imported = await backupOf((w) => {
      w.addCol(9999);
      w.setWorld({ stage: 'IMPORTED' });
    });
    const r = mode === 'replace'
      ? await s.replace(imported, YES)
      : await s.importFile(fileOf(imported), YES);

    assert.equal(r.ok, false, mode);
    assert.equal(r.status, 'unavailable', mode);
    assert.equal(issues.length, 0, `${mode}：不觸發 onStorageIssue`);
    const st = await s.storageStatus();
    assert.equal(st.persistent, true, `${mode}：仍維持正式存檔`);
    assert.equal(st.backend, 'custom', `${mode}：不切到 memory`);
    assert.equal(base.map.get(SLOT), beforeRaw, `${mode}：正式主檔未變`);

    // 下一次 patch 正常寫入正式後端
    const p = await s.patch((w) => w.addCol(50));
    assert.equal(p.ok, true, mode);
    assert.equal(p.persistent, true, mode);
    assert.equal(p.backend, 'custom', mode);
    assert.equal(stored(base).player.col, 300, mode);
    assert.equal(stored(base).floor015_world.stage, 'ORIGINAL', mode);
    assert.equal(issues.length, 0, mode);
  }
});

test('replace 確認主檔未變而不降級後，若儲存裝置隨後持續壞掉，下一次 patch 會照舊降級並提醒', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => w.addCol(100));
  let failReplaceOnce = true;
  let down = false;
  const adapter = {
    ...base,
    read: (...args) => (down ? Promise.reject(new Error('InvalidStateError')) : base.read(...args)),
    async update(fn, key = SLOT, also) {
      if (down) throw new Error('InvalidStateError');
      if (failReplaceOnce) {
        failReplaceOnce = false;
        const cur = await base.read(key, also);
        if (also) fn(...cur); else fn(cur);
        throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
      }
      return base.update(fn, key, also);
    },
  };
  const issues = [];
  const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
  await s.load();

  // replace 失敗但確認讀取主檔沒變：不降級
  const rep = await s.replace(null, YES);
  assert.equal(rep.ok, false);
  assert.equal(rep.status, 'unavailable');
  assert.equal(issues.length, 0);

  // 之後儲存裝置真的壞掉：下一次 patch 連試兩次都失敗並照舊降級
  down = true;
  const p = await s.patch((w) => w.addCol(20));
  assert.equal(p.ok, true);
  assert.equal(p.persistent, false);
  assert.equal(p.backend, 'memory');
  assert.equal(p.doc.player.col, 120);
  assert.equal(issues.length, 1);
});

// ---------- 2. patch 第一次中止、第二次成功 ----------

test('patch 第一次中止第二次成功（前置中止與提交中止）：差額只加一次、獎勵與 once 只做一次、不提醒無法保存', async () => {
  for (const timing of ['before-callback', 'after-callback']) {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.addCol(100));
    const leg = fakeLegacy(base.map.get(SLOT));
    const sent = [];
    let attempts = 0;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        attempts++;
        if (attempts === 1) {
          if (timing === 'after-callback') {
            const cur = await base.read(key, also);
            if (also) fn(...cur); else fn(cur);
          }
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        return base.update(fn, key, also);
      },
    };
    const issues = [];
    const s = at(15, adapter, {
      legacy: leg,
      channel: { addEventListener() {}, removeEventListener() {}, postMessage: (m) => sent.push(m) },
      onStorageIssue: (i) => issues.push(i),
      onReplaced: () => assert.fail('沒有被換檔'),
    });
    await s.load();

    let cbRuns = 0;
    const r = await s.patch((w) => {
      cbRuns++;
      w.addCol(40);
      const claimed = w.claimReward('chest-1', () => { w.addCol(60); });
      const migrated = w.once('old-15', () => { w.addCol(25); });
      return { claimed, migrated };
    });

    assert.equal(attempts, 2, timing);
    assert.equal(cbRuns, 1, `${timing}：回呼只跑一次`);
    assert.equal(r.ok, true, timing);
    assert.equal(r.persistent, true, timing);
    assert.equal(r.backend, 'custom', timing);
    assert.equal('notice' in r, false, `${timing}：不出現無法保存提醒`);
    assert.deepEqual(r.value, { claimed: true, migrated: 'ran' }, timing);
    assert.equal(r.doc.player.col, 225, `${timing}：100 + 40 + 60 + 25，差額只加一次`);
    assert.equal(stored(base).player.col, 225, timing);
    assert.equal(isRewardClaimed(stored(base), 15, 'chest-1'), true, timing);
    assert.equal(issues.length, 0, `${timing}：不觸發 onStorageIssue`);
    assert.equal(sent.length, 1, `${timing}：正式成功後有廣播`);
    assert.equal(JSON.parse(leg.m.get(LEGACY_KEY)).player.col, 225, `${timing}：舊鍵有鏡像`);
    assert.equal((await s.storageStatus()).persistent, true, timing);
  }
});

// ---------- 3. 兩次都中止：照舊降級，不試第三次 ----------

test('patch 連續兩次都中止：照舊降級並提醒一次，回呼只跑一次，不重試第三次', async () => {
  for (const fallback of ['memory', 'readonly']) {
    for (const timing of ['before-callback', 'after-callback']) {
      const base = memoryAdapter();
      await at(15, base).patch((w) => w.addCol(100));
      let attempts = 0;
      const adapter = {
        ...base,
        async update(fn, key = SLOT, also) {
          attempts++;
          if (attempts <= 2) {
            if (timing === 'after-callback') {
              const cur = await base.read(key, also);
              if (also) fn(...cur); else fn(cur);
            }
            throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
          }
          // 第三次若真的被叫到就會成功，用來確認最多只試兩次
          return base.update(fn, key, also);
        },
      };
      const issues = [];
      const s = at(15, adapter, { fallback, onStorageIssue: (i) => issues.push(i) });
      await s.load();

      let cbRuns = 0;
      const r = await s.patch((w) => {
        cbRuns++;
        w.addCol(50);
        return cbRuns;
      });

      assert.equal(attempts, 2, `${fallback}/${timing}：最多正式嘗試兩次`);
      assert.equal(issues.length, 1, `${fallback}/${timing}：提醒一次`);
      assert.deepEqual(issues[0].notice, STORAGE_NOTICE, `${fallback}/${timing}`);
      assert.equal(stored(base).player.col, 100, `${fallback}/${timing}：正式主檔未變`);

      if (fallback === 'memory') {
        assert.equal(cbRuns, 1, `${fallback}/${timing}`);
        assert.equal(r.ok, true, `${fallback}/${timing}`);
        assert.equal(r.persistent, false, `${fallback}/${timing}`);
        assert.equal(r.backend, 'memory', `${fallback}/${timing}`);
        assert.equal(r.doc.player.col, 150, `${fallback}/${timing}`);
      } else {
        assert.equal(cbRuns, timing === 'after-callback' ? 1 : 0, `${fallback}/${timing}`);
        assert.equal(r.ok, false, `${fallback}/${timing}`);
        assert.equal(r.status, 'readonly', `${fallback}/${timing}`);
      }
    }
  }
});

// ---------- 4. 不可重試的情況：回呼丟錯、唯讀、資料壞掉、版本太新 ----------

test('回呼丟錯、唯讀、資料壞掉、版本太新、舊鍵讀不到：一律不重試（含交易跟著中止的情況）', async () => {
  const cases = [
    {
      name: '回呼自己丟錯',
      setup: async (a) => { await at(15, a).patch((w) => w.addCol(10)); },
      fn: () => { throw new Error('callback boom'); },
      expectStatus: 'rejected',
    },
    {
      name: '資料壞掉（unusable）',
      setup: async (a) => { a.map.set(SLOT, '{not-json'); },
      fn: (w) => w.addCol(10),
      expectStatus: 'unusable',
    },
    {
      name: '版本太新（newer-major）',
      setup: async (a) => {
        const d = createDefault(15, 'FUTURE');
        d.schema_version = '2.0';
        a.map.set(SLOT, JSON.stringify(d));
      },
      fn: (w) => w.addCol(10),
      expectStatus: 'readonly',
    },
    {
      name: '舊鍵讀不到（legacy-unreadable）',
      setup: async () => {},
      legacy: { getItem() { throw new Error('denied'); }, setItem() {} },
      fn: (w) => w.addCol(10),
      expectStatus: 'unavailable',
    },
  ];

  for (const abortAfter of [false, true]) {
    for (const c of cases) {
      const base = memoryAdapter();
      await c.setup(base);
      let updates = 0;
      const adapter = {
        ...base,
        async update(fn, key = SLOT, also) {
          updates++;
          const cur = await base.read(key, also);
          const out = also ? fn(...cur) : fn(cur);
          if (abortAfter) throw new Error('AbortError');
          for (const [k, v] of out?.puts || []) base.map.set(k, v);
          return out?.result;
        },
      };
      const s = at(15, adapter, { ...(c.legacy ? { legacy: c.legacy } : {}) });
      const r = await s.patch(c.fn);
      assert.equal(r.ok, false, `${c.name} (abort=${abortAfter})`);
      assert.equal(r.status, c.expectStatus, `${c.name} (abort=${abortAfter})`);
      assert.equal(updates, 1, `${c.name} (abort=${abortAfter})：絕不重試第二次`);
    }
  }

  // 唯讀 session 連一次 update 都不會呼叫
  const base = memoryAdapter();
  let updates = 0;
  const s = at(15, { ...base, update: async () => { updates++; } }, { readOnly: true });
  const ro = await s.patch((w) => w.addCol(10));
  assert.equal(ro.status, 'readonly');
  assert.equal(updates, 0);
});

// ---------- 5. 第一次其實已經寫成功、只是回報錯誤 ----------

test('第一次其實已經寫進主檔、只是交易回報錯誤：不重跑回呼、不重複加錢與領獎、不覆寫', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => w.addCol(100));
  const leg = fakeLegacy(base.map.get(SLOT));
  const sent = [];
  let attempts = 0;
  let retryPutCount = -1;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      attempts++;
      const cur = await base.read(key, also);
      const out = also ? fn(...cur) : fn(cur);
      if (attempts === 1) {
        // 模擬：底層其實已經提交成功，但仍丟出錯誤
        for (const [k, v] of out?.puts || []) base.map.set(k, v);
        throw new Error('post-commit error');
      }
      retryPutCount = (out?.puts || []).length;
      for (const [k, v] of out?.puts || []) base.map.set(k, v);
      return out?.result;
    },
  };
  const issues = [];
  const s = at(15, adapter, {
    legacy: leg,
    channel: { addEventListener() {}, removeEventListener() {}, postMessage: (m) => sent.push(m) },
    onStorageIssue: (i) => issues.push(i),
    onReplaced: () => assert.fail('沒有被換檔'),
  });
  await s.load();

  let cbRuns = 0;
  const r = await s.patch((w) => {
    cbRuns++;
    w.addCol(80);
    const got = w.claimReward('boss-15', () => { w.addCol(120); });
    return got;
  });

  assert.equal(attempts, 2);
  assert.equal(cbRuns, 1, '回呼只跑一次');
  assert.equal(retryPutCount, 0, '重試交易不再寫入任何資料');
  assert.equal(r.ok, true);
  assert.equal(r.persistent, true);
  assert.equal(r.value, true);
  assert.equal(r.doc.player.col, 300, '100 + 80 + 120，只加一次');
  assert.equal(stored(base).player.col, 300);
  assert.equal(isRewardClaimed(stored(base), 15, 'boss-15'), true);
  assert.equal(issues.length, 0);
  assert.equal(sent.length, 1);
  assert.equal(JSON.parse(leg.m.get(LEGACY_KEY)).player.col, 300);

  // 之後再領同一份獎勵：確認已領過不會重複給
  const again = await s.patch((w) => w.claimReward('boss-15', () => { w.addCol(120); }));
  assert.equal(again.value, false);
  assert.equal(stored(base).player.col, 300);
});

test('第一次其實已經寫進主檔，且在重試前別頁又寫了一筆：不能重跑回呼、不能寫回舊結果', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => w.addCol(100));
  const other = at(15, base);
  let attempts = 0;
  let retryPutCount = -1;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      attempts++;
      const cur = await base.read(key, also);
      const out = also ? fn(...cur) : fn(cur);
      if (attempts === 1) {
        for (const [k, v] of out?.puts || []) base.map.set(k, v);
        await other.patch((w) => w.addCol(500));
        throw new Error('post-commit error');
      }
      retryPutCount = (out?.puts || []).length;
      for (const [k, v] of out?.puts || []) base.map.set(k, v);
      return out?.result;
    },
  };
  const replacedCalls = [];
  const s = at(15, adapter, { onReplaced: (e) => replacedCalls.push(e) });
  await s.load();

  let cbRuns = 0;
  const r = await s.patch((w) => { cbRuns++; w.addCol(80); });
  assert.equal(attempts, 2);
  assert.equal(cbRuns, 1);
  assert.equal(retryPutCount, 0);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.equal(r.reason, 'replaced');
  assert.equal(replacedCalls.length, 1);
  assert.equal(stored(base).player.col, 680, '兩邊已提交的進度都保留，不被蓋掉');
});

// ---------- 6. 兩次之間主檔被別頁改掉（一般 patch） ----------

test('兩次之間主檔被別頁一般 patch 改掉：不寫舊結果、不重跑回呼、保留別頁進度；沒給 onReplaced 時降級並提醒', async () => {
  for (const withGuard of [true, false]) {
    const base = memoryAdapter();
    await at(15, base).patch((w) => {
      w.addCol(100);
      w.setWorld({ stage: 'INIT' });
    });
    const other = at(15, base);
    let attempts = 0;
    let retryPutCount = -1;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        attempts++;
        const cur = await base.read(key, also);
        const out = also ? fn(...cur) : fn(cur);
        if (attempts === 1) {
          // 第一次還沒寫進主檔就中止，同時別頁寫了較新進度
          await other.patch((w) => {
            w.addCol(700);
            w.setWorld({ stage: 'OTHER_TAB' });
          });
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        retryPutCount = (out?.puts || []).length;
        for (const [k, v] of out?.puts || []) base.map.set(k, v);
        return out?.result;
      },
    };
    const issues = [];
    const replacedCalls = [];
    const s = at(15, adapter, {
      onStorageIssue: (i) => issues.push(i),
      ...(withGuard ? { onReplaced: (e) => replacedCalls.push(e) } : {}),
    });
    await s.load();

    let cbRuns = 0;
    const r = await s.patch((w) => {
      cbRuns++;
      w.addCol(10);
      w.setWorld({ stage: 'STALE_WRITE' });
    });

    assert.equal(attempts, 2, `guard=${withGuard}`);
    assert.equal(cbRuns, 1, `guard=${withGuard}：不重跑回呼`);
    assert.equal(retryPutCount, 0, `guard=${withGuard}：重試不寫入`);
    assert.equal(stored(base).player.col, 800, `guard=${withGuard}：保留別頁進度`);
    assert.equal(stored(base).floor015_world.stage, 'OTHER_TAB', `guard=${withGuard}`);
    if (withGuard) {
      assert.equal(r.ok, false);
      assert.equal(r.status, 'rejected');
      assert.equal(r.reason, 'replaced');
      assert.deepEqual(r.notice, REPLACED_NOTICE);
      assert.equal(issues.length, 0, '不誤報儲存故障');
      assert.equal(replacedCalls.length, 1);
    } else {
      // 沒給 onReplaced 的樓層不會重讀：改存記憶體並提醒一次，不能一直存不進去又沒提示
      assert.equal(r.ok, true);
      assert.equal(r.persistent, false);
      assert.equal(issues.length, 1);
      assert.deepEqual(issues[0].notice, STORAGE_NOTICE);
      assert.equal(replacedCalls.length, 0);
    }

    // 有給 onReplaced：重新載入後照常寫進主檔。沒給：這個分頁之後都只存在記憶體，不會再碰主檔
    await s.load();
    const after = await s.patch((w) => w.addCol(5));
    assert.equal(after.ok, true, `guard=${withGuard}`);
    assert.equal(after.persistent, withGuard, `guard=${withGuard}`);
    assert.equal(stored(base).player.col, withGuard ? 805 : 800, `guard=${withGuard}`);
  }
});

// ---------- 7. 兩次之間別頁匯入或重新開始（含主檔原文剛好相同、僅換檔序號變動） ----------

test('兩次之間別頁匯入或重新開始：不寫舊結果、觸發 onReplaced、保留新主檔', async () => {
  for (const action of ['import', 'restart']) {
    const base = memoryAdapter();
    await at(15, base).patch((w) => {
      w.addCol(100);
      w.setWorld({ stage: 'OLD' });
    });
    const other = at(15, base);
    const imported = await backupOf((w) => {
      w.addCol(555);
      w.setWorld({ stage: 'NEW_IMPORT' });
    });
    let attempts = 0;
    let retryPutCount = -1;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        attempts++;
        const cur = await base.read(key, also);
        const out = also ? fn(...cur) : fn(cur);
        if (attempts === 1) {
          if (action === 'import') await other.importFile(fileOf(imported), YES);
          else await other.replace(null, YES);
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        retryPutCount = (out?.puts || []).length;
        for (const [k, v] of out?.puts || []) base.map.set(k, v);
        return out?.result;
      },
    };
    const replacedCalls = [];
    const s = at(15, adapter, { onReplaced: (e) => replacedCalls.push(e) });
    await s.load();

    let cbRuns = 0;
    const r = await s.patch((w) => {
      cbRuns++;
      w.setWorld({ stage: 'STALE' });
    });

    assert.equal(attempts, 2, action);
    assert.equal(cbRuns, 1, action);
    assert.equal(retryPutCount, 0, action);
    assert.equal(r.ok, false, action);
    assert.equal(r.reason, 'replaced', action);
    assert.equal(replacedCalls.length, 1, action);
    if (action === 'import') {
      assert.equal(stored(base).player.col, 555);
      assert.equal(stored(base).floor015_world.stage, 'NEW_IMPORT');
    } else {
      assert.equal(stored(base).player.col, 0);
      assert.equal(stored(base).floor015_world, undefined);
    }
  }
});

test('兩次之間僅換檔序號變動（同一毫秒換成內容完全相同的主檔）：核對序號後仍擋下不寫', async (t) => {
  const Real = globalThis.Date;
  const fixedNow = Real.UTC(2026, 11, 30, 2, 0, 0);
  globalThis.Date = class extends Real {
    constructor(...args) { if (args.length) super(...args); else super(fixedNow); }
    static now() { return fixedNow; }
  };
  t.after(() => { globalThis.Date = Real; });

  const base = memoryAdapter();
  const other = at(15, base);
  await other.replace(null, YES);
  const rawBefore = base.map.get(SLOT);
  const swapBefore = base.map.get(SWAP_KEY);

  let attempts = 0;
  let retryPutCount = -1;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      attempts++;
      const cur = await base.read(key, also);
      const out = also ? fn(...cur) : fn(cur);
      if (attempts === 1) {
        // 同一毫秒再次重新開始：主檔原文與 rawBefore 完全一致，只有 SWAP_KEY 遞增
        await other.replace(null, YES);
        assert.equal(base.map.get(SLOT), rawBefore, '前置條件：主檔原文完全相同');
        assert.notEqual(base.map.get(SWAP_KEY), swapBefore, '前置條件：換檔序號已變大');
        throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
      }
      retryPutCount = (out?.puts || []).length;
      for (const [k, v] of out?.puts || []) base.map.set(k, v);
      return out?.result;
    },
  };

  const replacedCalls = [];
  const s = at(15, adapter, { onReplaced: (e) => replacedCalls.push(e) });
  await s.load();
  const r = await s.patch((w) => w.addCol(77));

  assert.equal(attempts, 2);
  assert.equal(retryPutCount, 0);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'replaced');
  assert.equal(replacedCalls.length, 1);
  assert.equal(stored(base).player.col, 0);
});

// ---------- 8. 兩次之間收到廣播換檔通知（stale） ----------

test('兩次之間收到別頁的換檔廣播通知：即使主檔與序號尚未核對出差異也不寫舊結果', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => w.addCol(100));
  const ch = bus();
  const sender = ch();
  let attempts = 0;
  let retryPutCount = -1;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      attempts++;
      const cur = await base.read(key, also);
      const out = also ? fn(...cur) : fn(cur);
      if (attempts === 1) {
        sender.postMessage({ rev: 0, by: 'f015', replaced: true });
        throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
      }
      retryPutCount = (out?.puts || []).length;
      for (const [k, v] of out?.puts || []) base.map.set(k, v);
      return out?.result;
    },
  };
  const replacedCalls = [];
  const s = at(15, adapter, { channel: ch(), onReplaced: (e) => replacedCalls.push(e) });
  await s.load();

  const r = await s.patch((w) => w.addCol(30));
  assert.equal(attempts, 2);
  assert.equal(retryPutCount, 0);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'replaced');
  assert.equal(replacedCalls.length, 1);
  assert.equal(stored(base).player.col, 100);
});

// ---------- 9. 空主檔在兩次之間出現舊鍵或舊鍵變不可讀 ----------

test('空主檔重試時若舊鍵在兩次之間被別頁寫入或變為不可讀：不覆寫也不忽略舊鍵', async () => {
  for (const change of ['appeared', 'unreadable']) {
    const base = memoryAdapter();
    let legText = null;
    let deny = false;
    const legacy = {
      getItem: (k) => {
        if (deny) throw new Error('denied');
        return k === LEGACY_KEY ? legText : null;
      },
      setItem: (k, v) => { if (k === LEGACY_KEY) legText = v; },
    };
    const oldDoc = createDefault(15, 'LEGACY_PLAYER');
    oldDoc.player.col = 888;
    let attempts = 0;
    let retryPutCount = -1;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        attempts++;
        const cur = await base.read(key, also);
        const out = also ? fn(...cur) : fn(cur);
        if (attempts === 1) {
          if (change === 'appeared') legText = JSON.stringify(oldDoc);
          else deny = true;
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        retryPutCount = (out?.puts || []).length;
        for (const [k, v] of out?.puts || []) base.map.set(k, v);
        return out?.result;
      },
    };
    const s = at(15, adapter, { legacy, onReplaced: () => {} });
    const r = await s.patch((w) => w.addCol(5));

    assert.equal(attempts, 2, change);
    assert.equal(retryPutCount, 0, change);
    assert.equal(r.ok, false, change);
    assert.equal(base.map.has(SLOT), false, `${change}：不可寫出空主檔蓋過舊鍵`);
    if (change === 'appeared') {
      assert.equal(r.reason, 'replaced');
    } else {
      assert.equal(r.status, 'unavailable');
      assert.equal(r.reason, 'legacy-unreadable');
      assert.deepEqual(r.notice, LEGACY_NOTICE);
    }
  }
});

// ---------- 10. 衝突後第二次交易本身也中止：不可把舊結果寫進記憶體 ----------

test('兩次之間主檔被別頁改掉且第二次交易本身也中止：降級後不可把舊結果寫進記憶體', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => {
    w.addCol(100);
    w.setWorld({ stage: 'INIT' });
  });
  const other = at(15, base);
  let attempts = 0;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      attempts++;
      const cur = await base.read(key, also);
      if (also) fn(...cur); else fn(cur);
      if (attempts === 1) {
        await other.patch((w) => {
          w.addCol(400);
          w.setWorld({ stage: 'NEWER' });
        });
      }
      throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
    },
  };
  const replacedCalls = [];
  const issues = [];
  const s = at(15, adapter, {
    onReplaced: (e) => replacedCalls.push(e),
    onStorageIssue: (i) => issues.push(i),
  });
  await s.load();

  const r = await s.patch((w) => {
    w.addCol(10);
    w.setWorld({ stage: 'STALE' });
  });
  assert.equal(attempts, 2);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'replaced');
  assert.equal(replacedCalls.length, 1);
  assert.equal(issues.length, 1);
  assert.equal(stored(base).floor015_world.stage, 'NEWER');
  // 降級後的記憶體保留較新的主檔，沒有被舊結果蓋掉
  assert.equal((await s.load()).doc.floor015_world.stage, 'NEWER');
});

// ---------- 11. 跨分頁匯入後經 backupStatus / isUnlocked 的兩條路徑 ----------

test('跨分頁匯入後經 backupStatus 查詢：遭遇暫時寫入中止時別頁新進度仍在且觸發 onReplaced；若查詢階段降級也不會寫回主檔', async () => {
  // 情境 A：backupStatus 正常完成，隨後 patch 遇到一次前置中止 -> 立刻重試正式交易，辨識出換檔序號並觸發 onReplaced
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let abortFirstPatch = true;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        if (abortFirstPatch) {
          abortFirstPatch = false;
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        return base.update(fn, key, also);
      },
    };
    const replacedCalls = [];
    const issues = [];
    const tab1 = at(15, adapter, {
      onReplaced: (e) => replacedCalls.push(e),
      onStorageIssue: (i) => issues.push(i),
    });
    assert.equal((await tab1.load()).doc.floor015_world.stage, 'OLD_A');

    // 別頁匯入無 restarted_at 的較新備份，且無廣播頻道
    const tab2 = at(15, base);
    const docB = await backupOf((w) => w.setWorld({ stage: 'NEW_B' }));
    assert.equal((await tab2.importFile(fileOf(docB), YES)).ok, true);
    assert.equal('restarted_at' in (stored(base).save_meta ?? {}), false);

    // 舊分頁執行 backupStatus（只查詢、未重載畫面）
    await tab1.backupStatus();

    // 舊分頁存檔遇一次暫時中止：立即重試正式交易，必須擋下並觸發 onReplaced
    const p = await tab1.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p.ok, false);
    assert.equal(p.status, 'rejected');
    assert.equal(p.reason, 'replaced');
    assert.deepEqual(p.notice, REPLACED_NOTICE);
    assert.equal(replacedCalls.length, 1);
    assert.equal(issues.length, 0);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B');
  }

  // 情境 B：backupStatus 讀 EXPORT_KEY 時就出錯降級 -> 降級期間 load 再 patch，永久留在記憶體、絕不寫回正式主檔
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let failExportKey = false;
    const adapter = {
      ...base,
      async read(key = SLOT, also) {
        if (failExportKey && key === EXPORT_KEY) {
          failExportKey = false;
          throw new Error('InvalidStateError');
        }
        return base.read(key, also);
      },
    };
    const tab1 = at(15, adapter, { onReplaced: () => {} });
    await tab1.load();

    const docB = await backupOf((w) => w.setWorld({ stage: 'NEW_B' }));
    assert.equal((await at(15, base).importFile(fileOf(docB), YES)).ok, true);

    failExportKey = true;
    const bs = await tab1.backupStatus();
    assert.equal(bs.persistent, false);
    await tab1.load();
    const p = await tab1.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p.persistent, false);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B', '降級後絕不把舊進度寫回正式主檔');
  }
});

test('跨分頁匯入後經 isUnlocked 查詢：遭遇暫時寫入中止時別頁新進度仍在且觸發 onReplaced；連續兩次中止降級也不會寫回主檔', async () => {
  // 情境 A：isUnlocked 後 patch 遇一次前置中止 -> 立刻重試正式交易，辨識出換檔序號並觸發 onReplaced
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let abortFirstPatch = true;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        if (abortFirstPatch) {
          abortFirstPatch = false;
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        return base.update(fn, key, also);
      },
    };
    const replacedCalls = [];
    const issues = [];
    const tab1 = at(15, adapter, {
      onReplaced: (e) => replacedCalls.push(e),
      onStorageIssue: (i) => issues.push(i),
    });
    assert.equal((await tab1.load()).doc.floor015_world.stage, 'OLD_A');

    const docB = await backupOf((w) => w.setWorld({ stage: 'NEW_B' }));
    assert.equal((await at(15, base).importFile(fileOf(docB), YES)).ok, true);
    assert.equal('restarted_at' in (stored(base).save_meta ?? {}), false);

    // 舊分頁查 isUnlocked（不重載樓層畫面）
    await tab1.isUnlocked(16);

    const p = await tab1.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p.ok, false);
    assert.equal(p.status, 'rejected');
    assert.equal(p.reason, 'replaced');
    assert.deepEqual(p.notice, REPLACED_NOTICE);
    assert.equal(replacedCalls.length, 1);
    assert.equal(issues.length, 0);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B');
  }

  // 情境 B：isUnlocked 後 patch 連兩次中止降級 -> load 後再 patch，仍留在記憶體、絕不寫回正式主檔
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let failCount = 2;
    const adapter = {
      ...base,
      async update(fn, key = SLOT, also) {
        if (failCount > 0) {
          failCount--;
          throw Object.assign(new Error('AbortError'), { name: 'AbortError' });
        }
        return base.update(fn, key, also);
      },
    };
    const tab1 = at(15, adapter, { onReplaced: () => {} });
    await tab1.load();

    const docB = await backupOf((w) => w.setWorld({ stage: 'NEW_B' }));
    assert.equal((await at(15, base).importFile(fileOf(docB), YES)).ok, true);

    await tab1.isUnlocked(16);
    const p1 = await tab1.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p1.persistent, false);
    await tab1.load();
    const p2 = await tab1.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p2.persistent, false);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B', '降級後絕不把舊進度寫回正式主檔');
  }
});

// ---------- 12. 後端拋出 null / undefined 等假值錯誤 ----------

test('後端拋出 null 或 undefined：單次失敗可立刻重試成功；連兩次失敗也安全降級不拋例外', async () => {
  for (const odd of [null, undefined]) {
    for (const failTimes of [1, 2]) {
      const base = memoryAdapter();
      await at(15, base).patch((w) => w.addCol(10));
      let n = 0;
      const adapter = {
        ...base,
        async update(fn, key = SLOT, also) {
          if (++n <= failTimes) throw odd;
          return base.update(fn, key, also);
        },
      };
      const issues = [];
      const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
      await s.load();
      const r = await s.patch((w) => w.addCol(5));
      assert.equal(r.ok, true, `${String(odd)}/${failTimes}`);
      assert.equal(r.persistent, failTimes === 1, `${String(odd)}/${failTimes}`);
      assert.equal(r.doc.player.col, 15, `${String(odd)}/${failTimes}`);
      assert.equal(issues.length, failTimes === 1 ? 0 : 1, `${String(odd)}/${failTimes}`);
    }
  }
});

// ---------- 13. replace／importFile 拋錯時先確認主檔的三種情況 ----------

test('匯入其實已寫進主檔、只是回報錯誤（有換檔序號且已載入）：視為成功並補完鏡像與廣播', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
  const leg = fakeLegacy(base.map.get(SLOT));
  const sent = [];
  let failAfterCommit = false;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      const res = await base.update(fn, key, also);
      if (failAfterCommit) {
        failAfterCommit = false;
        throw new Error('post-commit');
      }
      return res;
    },
  };
  const issues = [];
  const s = at(15, adapter, {
    legacy: leg,
    channel: { addEventListener() {}, removeEventListener() {}, postMessage: (m) => sent.push(m) },
    onReplaced: () => assert.fail('自己匯入成功不應誤觸發 onReplaced'),
    onStorageIssue: (i) => issues.push(i),
  });
  await s.load();

  const docB = await backupOf((w) => { w.addCol(9999); w.setWorld({ stage: 'NEW_B' }); });
  failAfterCommit = true;
  const r = await s.importFile(fileOf(docB), YES);

  assert.equal(r.ok, true);
  assert.equal(r.persistent, true);
  assert.equal(issues.length, 0);
  assert.equal(stored(base).floor015_world.stage, 'NEW_B');
  assert.equal(JSON.parse(leg.m.get(LEGACY_KEY)).floor015_world.stage, 'NEW_B', '鏡像已更新為新檔');
  assert.equal(sent.length, 1, '廣播已送出');
  assert.equal(sent[0].replaced, true);
  assert.ok(Number(sent[0].swap) > 0);
});

test('匯入其實已寫進主檔（localStorageAdapter 無換檔序號＋onReplaced）：確認相符則回成功，確認讀不到則降級且舊畫面絕不蓋掉新檔', async () => {
  const docB = await backupOf((w) => { w.addCol(9999); w.setWorld({ stage: 'NEW_B' }); });

  // 情況 1：確認讀取成功 -> 認出就是新檔，回 ok: true
  {
    const m = new Map();
    const ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
    const base = localStorageAdapter(ls, 'floor-015:dev:save');
    await at(15, base, { mirror: false }).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let failAfterCommit = false;
    const adapter = {
      ...base,
      async update(fn, k) {
        const res = await base.update(fn, k);
        if (failAfterCommit) { failAfterCommit = false; throw new Error('post-commit'); }
        return res;
      },
    };
    const issues = [];
    const s = at(15, adapter, { mirror: false, onReplaced() {}, onStorageIssue: (i) => issues.push(i) });
    await s.load();
    failAfterCommit = true;
    const r = await s.importFile(fileOf(docB), YES);
    assert.equal(r.ok, true);
    assert.equal(r.persistent, true);
    assert.equal(issues.length, 0);
    assert.equal(JSON.parse(ls.getItem('floor-015:dev:save')).floor015_world.stage, 'NEW_B');
  }

  // 情況 3：確認讀取也失敗 -> 照原版降級，後續舊畫面 patch 只存在記憶體，正式儲存保留 NEW_B
  {
    const m = new Map();
    const ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
    const base = localStorageAdapter(ls, 'floor-015:dev:save');
    await at(15, base, { mirror: false }).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let failAfterCommit = false;
    let failRead = false;
    const adapter = {
      ...base,
      async read(k) {
        if (failRead) { failRead = false; throw new Error('read-broken'); }
        return base.read(k);
      },
      async update(fn, k) {
        const res = await base.update(fn, k);
        if (failAfterCommit) { failAfterCommit = false; failRead = true; throw new Error('post-commit'); }
        return res;
      },
    };
    const issues = [];
    const s = at(15, adapter, { mirror: false, onReplaced() {}, onStorageIssue: (i) => issues.push(i) });
    await s.load();
    failAfterCommit = true;
    const r = await s.importFile(fileOf(docB), YES);
    assert.equal(r.ok, false);
    assert.equal(r.status, 'unavailable');
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
    const p = await s.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p.persistent, false);
    assert.equal(JSON.parse(ls.getItem('floor-015:dev:save')).floor015_world.stage, 'NEW_B', '降級後不蓋掉剛匯入的新進度');
  }
});

test('開機讀到壞檔後匯入救援（seen 為 null）：已寫入回成功、確認讀不到降級護主檔、確認沒寫入則不降級可再試', async () => {
  const docB = await backupOf((w) => { w.addCol(9999); w.setWorld({ stage: 'NEW_B' }); });

  // 情況 1：其實已寫進主檔 -> 認出就是新檔，回 ok: true、補鏡像與廣播
  {
    const base = memoryAdapter();
    base.map.set(SLOT, '{broken-json');
    const leg = fakeLegacy('{broken-json');
    const sent = [];
    let failAfterCommit = false;
    const adapter = {
      ...base,
      async update(fn, k, also) {
        const res = await base.update(fn, k, also);
        if (failAfterCommit) { failAfterCommit = false; throw new Error('post-commit'); }
        return res;
      },
    };
    const s = at(15, adapter, {
      legacy: leg,
      channel: { addEventListener() {}, removeEventListener() {}, postMessage: (m) => sent.push(m) },
      onReplaced() {},
    });
    assert.equal((await s.load()).status, 'unusable');
    failAfterCommit = true;
    const r = await s.importFile(fileOf(docB), YES);
    assert.equal(r.ok, true);
    assert.equal(r.persistent, true);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B');
    assert.equal(JSON.parse(leg.m.get(LEGACY_KEY)).floor015_world.stage, 'NEW_B');
    assert.equal(sent.length, 1);
  }

  // 情況 3：其實已寫進主檔但確認時讀不到 -> 降級，後續 patch 不蓋掉剛救回的 NEW_B
  {
    const base = memoryAdapter();
    base.map.set(SLOT, '{broken-json');
    let failAfterCommit = false;
    let failRead = false;
    const adapter = {
      ...base,
      async read(...args) {
        if (failRead) { failRead = false; throw new Error('read-broken'); }
        return base.read(...args);
      },
      async update(fn, k, also) {
        const res = await base.update(fn, k, also);
        if (failAfterCommit) { failAfterCommit = false; failRead = true; throw new Error('post-commit'); }
        return res;
      },
    };
    const issues = [];
    const s = at(15, adapter, { onReplaced() {}, onStorageIssue: (i) => issues.push(i) });
    assert.equal((await s.load()).status, 'unusable');
    failAfterCommit = true;
    const r = await s.importFile(fileOf(docB), YES);
    assert.equal(r.ok, false);
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
    const p = await s.patch((w) => w.setWorld({ stage: 'OLD_DEFAULT' }));
    assert.equal(p.ok, false);
    assert.equal(p.status, 'unusable');
    assert.equal(stored(base).floor015_world.stage, 'NEW_B', '降級後不蓋掉剛救回的新主檔');
  }

  // 情況 2：壞檔匯入真的沒寫進去（確認主檔仍是原本壞檔）-> 不降級，再次匯入可正式成功
  {
    const base = memoryAdapter();
    base.map.set(SLOT, '{broken-json');
    let failOnce = true;
    const adapter = {
      ...base,
      async update(fn, k, also) {
        if (failOnce) {
          failOnce = false;
          const cur = await base.read(k, also);
          if (also) fn(...cur); else fn(cur);
          throw new Error('QuotaExceededError');
        }
        return base.update(fn, k, also);
      },
    };
    const issues = [];
    const s = at(15, adapter, { onReplaced() {}, onStorageIssue: (i) => issues.push(i) });
    assert.equal((await s.load()).status, 'unusable');
    const r1 = await s.importFile(fileOf(docB), YES);
    assert.equal(r1.ok, false);
    assert.equal(r1.status, 'unavailable');
    assert.equal(issues.length, 0);
    assert.equal((await s.storageStatus()).persistent, true);
    assert.equal(base.map.get(SLOT), '{broken-json');
    const r2 = await s.importFile(fileOf(docB), YES);
    assert.equal(r2.ok, true);
    assert.equal(r2.persistent, true);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B');
  }
});

test('未傳 onReplaced 時匯入其實已寫進主檔卻拋錯：確認相符則回成功，確認讀不到則降級且舊畫面不蓋新檔', async () => {
  const docB = await backupOf((w) => { w.addCol(9999); w.setWorld({ stage: 'NEW_B' }); });

  // 情況 1：確認讀取成功 -> 回 ok: true、補鏡像與廣播
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    const leg = fakeLegacy(base.map.get(SLOT));
    const sent = [];
    let failAfterCommit = false;
    const adapter = {
      ...base,
      async update(fn, k, also) {
        const res = await base.update(fn, k, also);
        if (failAfterCommit) { failAfterCommit = false; throw new Error('post-commit'); }
        return res;
      },
    };
    const s = at(15, adapter, {
      legacy: leg,
      channel: { addEventListener() {}, removeEventListener() {}, postMessage: (m) => sent.push(m) },
    });
    await s.load();
    failAfterCommit = true;
    const r = await s.importFile(fileOf(docB), YES);
    assert.equal(r.ok, true);
    assert.equal(r.persistent, true);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B');
    assert.equal(JSON.parse(leg.m.get(LEGACY_KEY)).floor015_world.stage, 'NEW_B');
    assert.equal(sent.length, 1);
  }

  // 情況 3：確認讀取失敗 -> 降級，後續舊畫面 patch 只存在記憶體，不蓋掉 NEW_B
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'OLD_A' }));
    let failAfterCommit = false;
    let failRead = false;
    const adapter = {
      ...base,
      async read(...args) {
        if (failRead) { failRead = false; throw new Error('read-broken'); }
        return base.read(...args);
      },
      async update(fn, k, also) {
        const res = await base.update(fn, k, also);
        if (failAfterCommit) { failAfterCommit = false; failRead = true; throw new Error('post-commit'); }
        return res;
      },
    };
    const issues = [];
    const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
    await s.load();
    failAfterCommit = true;
    const r = await s.importFile(fileOf(docB), YES);
    assert.equal(r.ok, false);
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
    const p = await s.patch((w) => w.setWorld({ stage: 'OLD_A' }));
    assert.equal(p.persistent, false);
    assert.equal(stored(base).floor015_world.stage, 'NEW_B');
  }
});

test('replace 拋錯但無法確認主檔狀態（回呼沒跑、確認讀失敗、確認前別頁寫入、無序號且新舊內容相同）：一律降級', async (t) => {
  // 1) 回呼根本沒跑（不知道舊檔與新檔內容），即使讀得到也降級
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.addCol(100));
    const adapter = {
      ...base,
      async update() { throw new Error('InvalidStateError'); },
    };
    const issues = [];
    const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
    await s.load();
    const r = await s.replace(null, YES);
    assert.equal(r.ok, false);
    assert.equal(r.status, 'unavailable');
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
  }

  // 2) 確認時讀取失敗（沒寫入但讀不到）-> 降級（且不重複觸發兩次 onStorageIssue）
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.addCol(100));
    let failRead = false;
    const adapter = {
      ...base,
      async read(...args) {
        if (failRead) throw new Error('read-failed');
        return base.read(...args);
      },
      async update(fn, k, also) {
        const cur = await base.read(k, also);
        if (also) fn(...cur); else fn(cur);
        failRead = true;
        throw new Error('AbortError');
      },
    };
    const issues = [];
    const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
    await s.load();
    const r = await s.replace(null, YES);
    assert.equal(r.ok, false);
    assert.equal(r.status, 'unavailable');
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
  }

  // 3) 確認前別頁又寫了一筆 -> 既不是新檔也不是舊檔 -> 降級並保留別頁進度
  {
    const base = memoryAdapter();
    await at(15, base).patch((w) => w.setWorld({ stage: 'INIT' }));
    const other = at(15, base);
    const adapter = {
      ...base,
      async update(fn, k, also) {
        const cur = await base.read(k, also);
        if (also) fn(...cur); else fn(cur);
        await other.patch((w) => w.setWorld({ stage: 'OTHER_TAB' }));
        throw new Error('AbortError');
      },
    };
    const issues = [];
    const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
    await s.load();
    const r = await s.replace(null, YES);
    assert.equal(r.ok, false);
    assert.equal(r.status, 'unavailable');
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');
    const p = await s.patch((w) => w.setWorld({ stage: 'STALE' }));
    assert.equal(p.persistent, false);
    assert.equal(stored(base).floor015_world.stage, 'OTHER_TAB', '正式主檔保留別頁寫入');
  }

  // 4) 有換檔序號後端：主檔原文在凍結時鐘下相同，但確認前別頁又換檔導致序號不同 -> 降級
  {
    const Real = globalThis.Date;
    const fixedNow = Real.UTC(2026, 11, 30, 3, 0, 0);
    globalThis.Date = class extends Real {
      constructor(...args) { if (args.length) super(...args); else super(fixedNow); }
      static now() { return fixedNow; }
    };
    t.after(() => { globalThis.Date = Real; });

    const base = memoryAdapter();
    const other = at(15, base);
    await other.replace(null, YES);
    const rawBefore = base.map.get(SLOT);
    const adapter = {
      ...base,
      async update(fn, k, also) {
        const cur = await base.read(k, also);
        if (also) fn(...cur); else fn(cur);
        // 連換兩次，使序號跳過本次欲寫的 no，但主檔原文仍相同
        await other.replace(null, YES);
        await other.replace(null, YES);
        assert.equal(base.map.get(SLOT), rawBefore);
        throw new Error('AbortError');
      },
    };
    const issues = [];
    const s = at(15, adapter, { onStorageIssue: (i) => issues.push(i) });
    await s.load();
    const r = await s.replace(null, YES);
    assert.equal(r.ok, false);
    assert.equal(issues.length, 1);
    assert.equal((await s.storageStatus()).backend, 'memory');

    // 5) 無換檔序號且 durable 的後端（如真瀏覽器 localStorageAdapter）在凍結時鐘下新舊內容逐位元組相同 -> 分不清是否已寫，保守降級
    const m = new Map();
    const ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
    const lsBase = { ...localStorageAdapter(ls, 'floor-015:dev:save'), durable: true };
    await at(15, lsBase, { mirror: false }).replace(null, YES);
    const rawSame = ls.getItem('floor-015:dev:save');
    const lsAdapter = {
      ...lsBase,
      async update(fn, k) {
        const out = fn(await lsBase.read(k));
        assert.equal(out.puts.find(([kk]) => kk === SLOT)[1], rawSame, '前置條件：新舊內容逐位元組相同');
        throw new Error('AbortError');
      },
    };
    const issues2 = [];
    const s2 = at(15, lsAdapter, { mirror: false, onStorageIssue: (i) => issues2.push(i) });
    await s2.load();
    const r2 = await s2.replace(null, YES);
    assert.equal(r2.ok, false);
    assert.equal(issues2.length, 1);
    assert.equal((await s2.storageStatus()).backend, 'memory');
  }
});

test('localStorageAdapter 無換檔序號時 replace 確認主檔沒變：不降級，下一次 patch 正常寫入', async () => {
  const m = new Map();
  const ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  const base = localStorageAdapter(ls, 'floor-015:dev:save');
  await at(15, base, { mirror: false }).patch((w) => w.setWorld({ stage: 'ORIGINAL' }));
  const docB = await backupOf((w) => w.setWorld({ stage: 'IMPORTED' }));
  let failOnce = true;
  const adapter = {
    ...base,
    async update(fn, k) {
      if (failOnce) {
        failOnce = false;
        fn(await base.read(k));
        throw new Error('QuotaExceededError');
      }
      return base.update(fn, k);
    },
  };
  const issues = [];
  const s = at(15, adapter, { mirror: false, onStorageIssue: (i) => issues.push(i) });
  await s.load();

  const r = await s.importFile(fileOf(docB), YES);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'unavailable');
  assert.equal(issues.length, 0);
  assert.equal((await s.storageStatus()).persistent, true);

  const p = await s.patch((w) => w.addCol(33));
  assert.equal(p.ok, true);
  assert.equal(p.persistent, true);
  assert.equal(JSON.parse(ls.getItem('floor-015:dev:save')).player.col, 33);
  assert.equal(JSON.parse(ls.getItem('floor-015:dev:save')).floor015_world.stage, 'ORIGINAL');
});

// ---------- 14. fallback readonly 雙次中止不倒退快照 ----------

test('fallback readonly 第一次已寫成並拋錯、第二次重試讀到新檔後又拋錯：降級後 load 保留新檔快照不倒退', async () => {
  const base = memoryAdapter();
  await at(15, base).patch((w) => w.addCol(100));
  let attempts = 0;
  const adapter = {
    ...base,
    async update(fn, key = SLOT, also) {
      attempts++;
      const cur = await base.read(key, also);
      const out = also ? fn(...cur) : fn(cur);
      if (attempts === 1) {
        for (const [k, v] of out?.puts || []) base.map.set(k, v);
        throw new Error('post-commit-1');
      }
      throw new Error('abort-2');
    },
  };
  const issues = [];
  const s = at(15, adapter, { fallback: 'readonly', onStorageIssue: (i) => issues.push(i) });
  await s.load();

  const p = await s.patch((w) => w.addCol(80));
  assert.equal(attempts, 2);
  assert.equal(p.ok, false);
  assert.equal(p.status, 'readonly');
  assert.equal(issues.length, 1);
  // 降級後的快照必須維持重試時讀到的 180，不能倒退回 100
  const after = await s.load();
  assert.equal(after.status, 'ok');
  assert.equal(after.doc.player.col, 180);
});
