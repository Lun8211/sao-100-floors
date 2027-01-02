// ai_assisted: true · human_reviewed: false
// 原先的重試被「暫時無法核對」或排在前面的 load 打斷時，舊寫入仍可能正在排隊。
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSave, memoryAdapter, createDefault, SLOT, LEGACY_KEY } from '../save.js';

const seed = name => JSON.stringify({ ...createDefault(15, 'Test'), floor015_world: { name } });
function prepare(mode, empty = false) {
  const base = memoryAdapter(new Map(empty ? [] : [[SLOT, seed('old')]]));
  const seen = { calls: 0, storage: 0, replaced: 0, legacy: null, deny: false, fail: null };
  const legacy = {
    getItem(k) {
      if (k !== LEGACY_KEY) return null;
      if (seen.deny) { seen.deny = false; throw new Error('temporary'); }
      return seen.legacy;
    },
    setItem(k, value) { if (k === LEGACY_KEY) seen.legacy = value; },
  };
  const adapter = { ...base, async update(fn, key = SLOT, also) {
    if (!seen.fail) return base.update(fn, key, also);
    const { after, inject } = seen.fail;
    seen.fail = null;
    if (after) fn(base.map.get(key) ?? null, also && (base.map.get(also) ?? null));
    inject?.();
    throw new Error('abort');
  } };
  const a = openSave({ floor:15, handle:'Test', channel:null, dev:false, adapter, legacy,
    onStorageIssue: () => seen.storage++,
    ...(mode === 'guard' ? {onReplaced: () => seen.replaced++} : {}),
    ...(mode === 'readonly' ? {fallback:'readonly'} : {}) });
  const b = openSave({ floor:15, channel:null, dev:false, adapter:base, legacy:null });
  const old = () => a.patch(w => { seen.calls++; w.setWorld({ name:'old' }); });
  return { base, seen, a, b, old };
}

test('重試暫時讀不到舊鍵，排隊中的第二筆不能把別頁進度寫成舊畫面', async () => {
  for (const mode of ['guard','memory','readonly']) for (const after of [false,true]) {
    const {base, seen, a, old} = prepare(mode, true);
    assert.equal((await a.load()).status, 'empty');
    const newer = seed('new');
    seen.fail = { after, inject() { seen.legacy = newer; seen.deny = true; } };
    const [first, second, third] = await Promise.all([old(), old(), old()]);
    assert.equal(first.reason, 'legacy-unreadable');
    assert.equal(base.map.has(SLOT), false);
    assert.equal(seen.legacy, newer);
    for (const r of [second, third]) {
      if (mode === 'guard') assert.equal(r.reason, 'replaced');
      if (mode === 'memory') assert.deepEqual([r.ok, r.persistent], [true, false]);
      if (mode === 'readonly') assert.deepEqual([r.status, r.reason], ['readonly', 'storage']);
    }
    assert.deepEqual([seen.storage, seen.replaced], mode === 'guard' ? [0,1] : [1,0]);
    assert.equal(seen.calls, Number(after) + (mode === 'memory' ? 2 : 0));
  }
});

test('重試暫時讀不到舊鍵，恢復後原文沒變仍可正式寫入', async () => {
  for (const mode of ['guard','memory','readonly']) for (const after of [false,true]) {
    const {base, seen, a, old} = prepare(mode, true);
    await a.load();
    seen.fail = { after, inject() { seen.deny = true; } };
    const [first, next] = await Promise.all([old(), old()]);
    assert.equal(first.reason, 'legacy-unreadable');
    assert.deepEqual([next.ok, next.persistent, seen.storage, seen.replaced], [true, true, 0, 0]);
    assert.equal(JSON.parse(base.map.get(SLOT)).floor015_world.name, 'old');
  }
});

test('回呼前中止，重試讀到無法使用或較新版本的主檔，下一次仍須核對畫面', async () => {
  for (const mode of ['guard','memory','readonly']) for (const raw of ['bad','{"schema_version":"2.0"}']) {
    const {base, seen, a, old} = prepare(mode);
    await a.load();
    seen.fail = { after:false, inject() { base.map.set(SLOT, raw); } };
    assert.equal((await old()).status, raw === 'bad' ? 'unusable' : 'readonly');
    assert.equal(base.map.get(SLOT), raw);
    const fresh = seed('new');
    base.map.set(SLOT, fresh);
    const next = await old();
    assert.notEqual(next.persistent, true);
    assert.equal(base.map.get(SLOT), fresh);
  }
});

test('換檔中止後，load 讀到其他分頁的普通存檔，不准已排隊的舊回呼改寫', async () => {
  for (const mode of ['guard','memory','readonly']) for (const timing of ['before','after','same']) {
    for (const method of ['replace','importFile']) {
      const {base, seen, a, b, old} = prepare(mode);
      const update = async () => assert.ok((await b.patch(w => w.setWorld({ name:'new' }))).persistent);
      await a.load();
      if (timing === 'before') await update();
      seen.fail = {after:true};
      const fail = method === 'replace'
        ? await a.replace(null, {confirmed:true})
        : await a.importFile(new Blob([seed('import')]), {confirmed:true});
      assert.equal(fail.status, 'unavailable');
      if (timing === 'after') await update();
      const before = base.map.get(SLOT);
      const [read, one, two] = await Promise.all([a.load(), old(), old()]);
      if (timing === 'same') {
        assert.deepEqual([one.persistent, two.persistent, seen.calls], [true,true,2]);
      } else {
        assert.equal(read.doc.floor015_world.name, 'new');
        assert.equal(base.map.get(SLOT), before);
        assert.deepEqual([one.reason, two.reason, seen.calls], ['replaced','replaced',0]);
      }
      assert.equal(seen.storage, 0);
      const fresh = await a.patch(w => w.addCol(7));
      assert.equal(fresh.persistent, true);
      assert.equal(fresh.doc.floor015_world.name, read.doc.floor015_world.name);
    }
  }
});

test('換檔中止後，別頁換進原文相同的進度，重讀仍靠換檔序號擋下已排隊的舊回呼', async () => {
  for (const mode of ['guard','memory','readonly']) {
    const {base, seen, a, old} = prepare(mode);
    base.map.set('main-swap', '3');
    await a.load();
    seen.fail = {after:true};
    assert.equal((await a.replace(null, {confirmed:true})).status, 'unavailable');
    base.map.set('main-swap', '4');
    const before = base.map.get(SLOT);
    const [, one, two] = await Promise.all([a.load(), old(), old()]);
    assert.deepEqual([one.reason, two.reason, seen.calls], ['replaced','replaced',0]);
    assert.equal(base.map.get(SLOT), before);
    const next = await old();
    if (mode === 'guard') {
      assert.deepEqual([next.ok, next.persistent, seen.calls, seen.storage, seen.replaced], [true, true, 1, 0, 1]);
    } else {
      assert.deepEqual([seen.storage, seen.replaced], [1, 0]);
      assert.equal(base.map.get(SLOT), before);
      if (mode === 'memory') assert.deepEqual([next.ok, next.persistent, seen.calls], [true, false, 1]);
      else assert.deepEqual([next.status, next.reason, seen.calls], ['readonly', 'replaced', 0]);
      assert.equal(base.map.get(SLOT), before);
      const fresh = openSave({ floor: 15, channel: null, adapter: base, legacy: null });
      const loaded = await fresh.load();
      assert.deepEqual([loaded.status, loaded.persistent], ['ok', true]);
      const written = await fresh.patch((w) => w.setWorld({ name: 'fresh' }));
      assert.deepEqual([written.ok, written.persistent], [true, true]);
      assert.equal(JSON.parse(base.map.get(SLOT)).floor015_world.name, 'fresh');
      fresh.close();
    }
  }
});

test('核對中的重讀仍是原文，另一頁在舊寫入交易前推進，不能改回舊位置', async () => {
  for (const mode of ['guard','memory','readonly']) for (const method of ['replace','importFile','legacy']) {
    for (const step of [1,2]) {
      const {base,seen,a,b,old} = prepare(mode, method === 'legacy');
      await a.load();
      if (method === 'legacy') {
        seen.fail = {after:false, inject() { seen.deny = true; }};
        assert.equal((await old()).reason, 'legacy-unreadable');
      } else {
        seen.fail = {after:true};
        const failed = method === 'replace'
          ? await a.replace(null, {confirmed:true})
          : await a.importFile(new Blob([seed('import')]), {confirmed:true});
        assert.equal(failed.status, 'unavailable');
      }
      // 兩筆已在重讀後排隊。讓乙的交易剛好在甲的第 step 筆寫入之前完成。
      const update = base.update.bind(base);
      let left = step, saved;
      base.update = async (...args) => {
        if (--left === 0) {
          assert.ok((await b.patch(w => w.setWorld({name:'new'}))).persistent);
          saved = base.map.get(SLOT);
        }
        return update(...args);
      };
      const [read,one,two] = await Promise.all([a.load(),old(),old()]);
      assert.equal(read.status, method === 'legacy' ? 'empty' : 'ok');
      assert.equal(read.doc?.floor015_world?.name, method === 'legacy' ? undefined : 'old');
      assert.equal(JSON.parse(saved).floor015_world.name, 'new');
      assert.equal(base.map.get(SLOT), saved);
      if (step === 2) assert.equal(one.persistent, true);
      for (const r of [one,two].slice(step - 1)) {
        if (mode === 'guard') assert.equal(r.reason, 'replaced');
        if (mode === 'memory') assert.deepEqual([r.ok,r.persistent],[true,false]);
        if (mode === 'readonly') assert.deepEqual([r.status,r.reason],['readonly','storage']);
      }
      assert.deepEqual([seen.replaced,seen.storage],mode === 'guard' ? [1,0] : [0,1]);
      assert.equal(seen.calls,mode === 'memory' ? 2 : step - 1);
    }
  }
});

test('核對只延至當時已排隊的寫入，新送出的差額可以合併', async () => {
  for (const mode of ['guard','memory','readonly']) for (const count of [0,1,2]) {
    const {a,b,old,seen} = prepare(mode);
    await a.load();
    seen.fail = {after:true};
    assert.equal((await a.replace(null, {confirmed:true})).status, 'unavailable');
    const [read,...prior] = await Promise.all([a.load(),...Array.from({length:count},old)]);
    assert.equal(read.status, 'ok');
    assert.ok(prior.every(r => r.persistent));
    assert.ok((await b.patch(w => w.setWorld({name:'new'}))).persistent);
    const res = await a.patch(w => w.addCol(7));
    assert.ok(res.persistent);
    assert.equal(res.doc.floor015_world.name, 'new');
    assert.deepEqual([seen.replaced,seen.storage],[0,0]);
  }
});

test('重讀仍是原文，已排隊的寫入在交易裡也要核對換檔序號', async () => {
  for (const mode of ['guard','memory','readonly']) {
    const {base,a,old,seen} = prepare(mode);
    base.map.set('main-swap', '3');
    await a.load();
    seen.fail = {after:true};
    assert.equal((await a.replace(null, {confirmed:true})).status,'unavailable');
    const update = base.update.bind(base);
    const before = base.map.get(SLOT);
    base.update = async (...args) => {
      base.map.set('main-swap', '4');
      return update(...args);
    };
    const [read,one,two] = await Promise.all([a.load(),old(),old()]);
    assert.equal(read.status,'ok');
    assert.equal(base.map.get(SLOT), before);
    assert.ok(!one.persistent && !two.persistent);
  }
});

test('待核對時已排隊的寫入，前一筆存成後仍要核對，之後的新操作照常合併', async () => {
  for (const mode of ['guard','memory','readonly']) for (const method of ['replace','importFile']) for (const early of [false,true]) {
    const {base,seen,a,b,old} = prepare(mode);
    await a.load();
    seen.fail = {after:true};
    const swap = () => method === 'replace'
      ? a.replace(null, {confirmed:true})
      : a.importFile(new Blob([seed('import')]), {confirmed:true});
    // early：兩筆在換檔失敗之前就排好了
    const failed = early ? swap() : await swap();
    const update = base.update.bind(base);
    let left = 2, saved;
    base.update = async (...args) => {
      if (--left === 0) {
        assert.ok((await b.patch(w => w.setWorld({name:'new'}))).persistent);
        saved = base.map.get(SLOT);
      }
      return update(...args);
    };
    const [one,two] = await Promise.all([old(),old()]);
    assert.equal((await failed).status, 'unavailable');
    assert.equal(one.persistent, true);
    assert.notEqual(two.persistent, true);
    assert.equal(JSON.parse(saved).floor015_world.name, 'new');
    assert.equal(base.map.get(SLOT), saved);
    assert.deepEqual([seen.replaced,seen.storage], mode === 'guard' ? [1,0] : [0,1]);
  }
  for (const mode of ['guard','memory','readonly']) {
    const {seen,a,b,old} = prepare(mode);
    await a.load();
    seen.fail = {after:true};
    await a.replace(null, {confirmed:true});
    assert.ok((await Promise.all([old(),old()])).every(r => r.persistent));
    await b.patch(w => w.setWorld({name:'new'}));
    const r = await a.patch(w => w.addCol(7));
    assert.deepEqual([r.persistent, r.doc.floor015_world.name, seen.replaced, seen.storage], [true,'new',0,0]);
  }
});

test('舊寫入還沒做完就送出的新操作，不跟著核對，差額照常合併', async () => {
  for (const mode of ['guard','memory','readonly']) {
    const {base,seen,a,b,old} = prepare(mode);
    await a.load();
    seen.fail = {after:true};
    await a.replace(null, {confirmed:true});
    // 兩筆舊寫入排在重讀後面。重讀完成時再送兩筆新操作，乙在第一筆新操作之前存檔
    const update = base.update.bind(base);
    let left = 3;
    base.update = async (...args) => {
      if (--left === 0) assert.ok((await b.patch(w => w.setWorld({name:'new'}))).persistent);
      return update(...args);
    };
    const fresh = a.load().then(() => Promise.all([a.patch(w => w.addCol(7)), a.patch(w => w.addCol(7))]));
    const prior = await Promise.all([old(),old()]);
    assert.ok(prior.every(r => r.persistent));
    for (const r of await fresh) assert.deepEqual([r.persistent, r.doc.floor015_world.name], [true,'new']);
    assert.deepEqual([seen.replaced,seen.storage], [0,0]);
  }
});

test('核對到一半又中止且讀不到舊鍵，之後送出的寫入也要核對', async () => {
  for (const mode of ['guard','memory','readonly']) {
    const {base,seen,a,old} = prepare(mode, true);
    await a.load();
    const broken = () => ({after:false, inject() { seen.deny = true; }});
    seen.fail = broken();
    assert.equal((await old()).reason, 'legacy-unreadable');
    const read = a.load().then(() => { seen.fail = broken(); });
    const one = old().then(r => { seen.deny = true; return r; });
    const two = old();
    await read;
    assert.equal((await one).reason, 'legacy-unreadable');
    assert.equal((await two).reason, 'legacy-unreadable');
    const fresh = seed('new');
    seen.legacy = fresh;
    assert.notEqual((await old()).persistent, true);
    assert.equal(base.map.has(SLOT), false);
    assert.equal(seen.legacy, fresh);
  }
});

test('普通 patch 中止後重試成功，重試時已經排隊的舊寫入也要核對到最後一筆', async () => {
  for (const mode of ['guard','memory','readonly']) for (const after of [false,true]) {
    for (const slot of [2,3]) {
      const {base,seen,a,b,old} = prepare(mode);
      await a.load();
      seen.fail = {after};
      // 第一次嘗試由 prepare 中止。真正的更新從重試算起，乙插在第二或第三筆之前。
      const update = base.update.bind(base);
      let left = slot, saved;
      base.update = async (...args) => {
        if (--left === 0) {
          assert.equal((await b.patch(w => w.setWorld({name:'new'}))).persistent, true);
          saved = base.map.get(SLOT);
        }
        return update(...args);
      };
      const result = await Promise.all([old(), old(), old()]);
      assert.equal(JSON.parse(saved).floor015_world.name, 'new');
      assert.equal(base.map.get(SLOT), saved, '乙推進後，正式存檔不能被舊畫面蓋掉');
      assert.ok(result.slice(0, slot - 1).every(r => r.persistent));
      for (const r of result.slice(slot - 1)) {
        if (mode === 'guard') assert.equal(r.reason, 'replaced');
        if (mode === 'memory') assert.deepEqual([r.ok,r.persistent], [true,false]);
        if (mode === 'readonly') assert.deepEqual([r.status,r.reason], ['readonly','storage']);
      }
      assert.deepEqual([seen.replaced,seen.storage], mode === 'guard' ? [1,0] : [0,1]);
      assert.equal(seen.calls, mode === 'memory' ? 3 : slot - 1);
    }
  }
});

test('普通 patch 重試成功，已排隊的寫入若沒有衝突照常存成，之後的新差額照常合併', async () => {
  for (const mode of ['guard','memory','readonly']) for (const after of [false,true]) {
    const {base,seen,a,b,old} = prepare(mode);
    await a.load();
    seen.fail = {after};
    const update = base.update.bind(base);
    let remaining = 3;
    base.update = async (...args) => {
      if (--remaining === 0) assert.ok((await b.patch(w => w.setWorld({name:'new'}))).persistent);
      return update(...args);
    };
    // 前兩筆在重試時已排隊。第三筆在第一筆成功的回呼裡才送出。
    const first = old();
    const second = old();
    const fresh = first.then(() => a.patch(w => w.addCol(7)));
    assert.ok((await first).persistent);
    assert.ok((await second).persistent);
    const result = await fresh;
    assert.deepEqual([result.persistent, result.doc.floor015_world.name], [true,'new']);
    assert.deepEqual([seen.calls,seen.replaced,seen.storage], [2,0,0]);
  }
});

// 規則：正式讀寫失敗過一次，當時已經在排隊的寫入都要核對過才寫進主檔。每條失敗的路徑都列在這裡，新增路徑時請一起補
const paths = [
  ['patch 回呼前中止，重試成功', 'patch', 'before'],
  ['patch 回呼後中止，重試成功', 'patch', 'after'],
  ['patch 已經寫成才報錯', 'patch', 'committed'],
  ['patch 重試時回呼被拒', 'bad', 'before'],
  ['patch 回呼被拒後中止', 'bad', 'after', 'degraded'],
  ['patch 連續兩次中止', 'patch', 'twice', 'degraded'],
  ['patch 重試讀不到舊鍵', 'patch', 'deny'],
  ['replace 沒寫成', 'replace', 'after'],
  ['replace 已經寫成才報錯', 'replace', 'committed'],
  ['replace 回呼前中止', 'replace', 'before', 'degraded'],
  ['replace 讀回也失敗', 'replace', 'noread', 'degraded'],
  ['importFile 沒寫成', 'importFile', 'after'],
  ['importFile 已經寫成才報錯', 'importFile', 'committed'],
  ['importFile 回呼前中止', 'importFile', 'before', 'degraded'],
  ['replace 沒寫成，接著 replace 成功', 'replaceTwice', 'after'],
  ['replace 沒寫成，接著 patch 被拒', 'replaceBad', 'after'],
  ['load 讀取失敗', 'load', 'read', 'degraded'],
  ['exportJSON 讀取失敗', 'exportJSON', 'read', 'degraded'],
];
for (const [title, op, kind, degraded] of paths) test(`失敗時已排隊的舊寫入都要核對：${title}`, async () => {
  for (const mode of ['guard','memory','readonly']) for (const slot of [1,2]) for (const moved of [true,false]) {
    const base = memoryAdapter(kind === 'deny' ? undefined : new Map([[SLOT, seed('old')]]));
    let fail = null, left = 0, deny = false, legacyRaw = null, saved = null;
    const legacy = {
      getItem(k) { if (k !== LEGACY_KEY) return null; if (deny) { deny = false; throw new Error('temporary'); } return legacyRaw; },
      setItem(k, v) { if (k === LEGACY_KEY) legacyRaw = v; },
    };
    const b = openSave({ floor:15, channel:null, dev:false, adapter:base, legacy:null });
    const advance = async () => {
      if (moved && base.map.has(SLOT)) assert.ok((await b.patch(w => w.setWorld({ name:'new' }))).persistent);
      else if (moved) legacyRaw = seed('new');
      saved = { main: base.map.get(SLOT), legacy: legacyRaw };
    };
    const adapter = { ...base,
      async read(key = SLOT, also) {
        if (fail === 'read' && key === SLOT) { fail = null; throw new Error('read'); }
        return base.read(key, also);
      },
      async update(fn, key = SLOT, also) {
        if (key !== SLOT || !fail || fail === 'read') {
          if (key === SLOT && left > 0 && --left === 0) await advance();
          return base.update(fn, key, also);
        }
        const now = fail;
        fail = { twice:'before', noread:'read' }[now] ?? null;
        if (now === 'after' || now === 'noread') fn(base.map.get(key) ?? null, also && (base.map.get(also) ?? null));
        if (now === 'committed') await base.update(fn, key, also);
        if (now === 'deny') deny = true;
        throw new Error('abort');
      } };
    const seen = { storage:0, replaced:0 };
    const a = openSave({ floor:15, handle:'Test', channel:null, dev:false, adapter, legacy, onStorageIssue: () => seen.storage++,
      ...(mode === 'guard' ? { onReplaced: () => seen.replaced++ } : {}), ...(mode === 'readonly' ? { fallback:'readonly' } : {}) });
    await a.load();
    const old = () => a.patch(w => { w.setWorld({ name:'old' }); });
    const bad = () => a.patch(w => { w.setWorld({ name:'old' }); throw new Error('no'); });
    const swap = () => a.replace(null, { confirmed:true });
    const start = { patch:old, bad, replace:swap, load: () => a.load(), exportJSON: () => a.exportJSON(),
      importFile: () => a.importFile(new Blob([seed('import')]), { confirmed:true }),
      replaceTwice: () => (swap(), swap()), replaceBad: () => (swap(), bad()) };
    fail = kind;
    const first = start[op]().then(() => { left = slot; });
    const queued = [old(), old()];
    await first;
    const res = await Promise.all(queued);
    if (left > 0) { left = 0; await advance(); }
    const at = `${mode}，乙在第 ${slot} 筆前`;
    if (moved) {
      assert.equal(base.map.get(SLOT), saved.main, at);
      if (saved.main === undefined) assert.equal(legacyRaw, saved.legacy, at);
      assert.ok(res.slice(slot - 1).every(r => r.persistent !== true), at);
      assert.deepEqual([seen.replaced, seen.storage], degraded || mode !== 'guard' ? [0,1] : [1,0], at);
    } else if (!degraded) {
      assert.ok(res.every(r => r.persistent === true), at);
      assert.deepEqual([seen.replaced, seen.storage], [0,0], at);
    }
  }
});

test('還沒讀過檔就遇到中止，重試時回呼被拒：沒有變動照常存，已改變就不寫', async () => {
  for (const mode of ['guard','memory','readonly']) for (const moved of [false,true]) {
    const {base,seen,a,b,old} = prepare(mode);
    seen.fail = {after:false};
    const update = base.update.bind(base);
    let left = 2, saved;
    base.update = async (...args) => {
      if (--left === 0 && moved) {
        assert.ok((await b.patch(w => w.setWorld({name:'new'}))).persistent);
        saved = base.map.get(SLOT);
      }
      return update(...args);
    };
    const [no,one,two] = await Promise.all([a.patch(() => { throw new Error('no'); }), old(), old()]);
    assert.deepEqual([no.ok, no.status], [false,'rejected']);
    if (moved) {
      assert.equal(base.map.get(SLOT), saved);
      assert.ok(!one.persistent && !two.persistent);
    } else assert.deepEqual([one.persistent, two.persistent, seen.replaced, seen.storage], [true,true,0,0]);
  }
});

test('沒有先 load 且主檔為空，重試回呼被拒後，排隊的寫入仍須核對舊鍵', async () => {
  for (const mode of ['guard', 'memory', 'readonly']) for (const initial of [null, seed('old')]) for (const moved of [false, true]) {
    const { base, seen, a, old } = prepare(mode, true);
    seen.legacy = initial;
    seen.fail = { after: false };
    const update = base.update.bind(base);
    const other = seed('new');
    let turn = 0;
    base.update = async (...args) => {
      if (++turn === 2 && moved) seen.legacy = other;
      return update(...args);
    };
    const [no, one, two] = await Promise.all([a.patch(() => { throw new Error('no'); }), old(), old()]);
    assert.equal(no.status, 'rejected');
    if (moved) {
      assert.equal(base.map.has(SLOT), false);
      assert.equal(seen.legacy, other);
      assert.ok(!one.persistent && !two.persistent);
      assert.deepEqual([seen.replaced, seen.storage], mode === 'guard' ? [1, 0] : [0, 1]);
    } else assert.deepEqual([one.persistent, two.persistent, seen.replaced, seen.storage], [true, true, 0, 0]);
  }
});

// 甲在重讀完成前排進兩筆舊寫入，重讀看到乙的新進度，之後才遇到故障
const lateFault = async ({ mode, kind, slot = 1, moved = true, own = false }) => {
  const base = memoryAdapter(new Map([[SLOT, seed('old')]])), seen = { storage:0, replaced:0 };
  let fault = null, left = 0;
  const adapter = { ...base, async update(fn, key = SLOT, also) {
    if (key !== SLOT || !fault || --left > 0) return base.update(fn, key, also);
    const now = fault; fault = null;
    if (now === 'after') fn(base.map.get(key) ?? null, also && (base.map.get(also) ?? null));
    if (now === 'committed') await base.update(fn, key, also);
    throw new Error('abort');
  } };
  const b = openSave({ floor:15, channel:null, dev:false, adapter:base, legacy:null });
  const a = openSave({ floor:15, handle:'Test', channel:null, dev:false, adapter, legacy:null, onStorageIssue: () => seen.storage++,
    ...(mode === 'guard' ? { onReplaced: () => seen.replaced++ } : {}), ...(mode === 'readonly' ? { fallback:'readonly' } : {}) });
  await a.load();
  if (own) assert.ok((await a.patch(w => w.setWorld({ name:'old', own:1 }))).persistent);
  if (moved) assert.ok((await b.patch(w => w.setWorld({ name:'new' }))).persistent);
  const old = () => a.patch(w => { w.setWorld({ name:'old' }); });
  const reload = a.load();
  const swap = kind === 'swap' ? a.replace(null, { confirmed:true }) : null;
  const bad = kind === 'bad' ? a.patch(() => { throw new Error('no'); }) : null;
  const queued = [old(), old()];
  await reload;
  if (kind) { fault = { swap:'after', bad:'before' }[kind] ?? kind; left = slot; }
  await Promise.all([swap, bad]);
  const res = await Promise.all(queued);
  return { a, res, seen, name: JSON.parse(base.map.get(SLOT)).floor015_world.name };
};

test('重讀看到別頁的新進度之後才遇到故障：重讀前排好的舊寫入不會蓋回去', async () => {
  for (const mode of ['guard','memory','readonly']) for (const kind of ['before','after','swap','bad']) {
    const { a, res, seen, name } = await lateFault({ mode, kind });
    const at = `${mode} ${kind}`;
    assert.equal(name, 'new', at);
    assert.ok(res.every(r => r.persistent !== true), at);
    assert.deepEqual([seen.replaced, seen.storage], mode === 'guard' ? [1,0] : [0,1], at);
    if (mode !== 'guard') continue;
    await a.load();
    assert.equal((await a.patch(w => w.setWorld({ name:'next' }))).persistent, true, at); // 重讀後的新操作照常存
  }
});

test('重讀看到新進度之後，前一筆其實已經寫成才報錯：下一筆舊寫入不再寫', async () => {
  for (const mode of ['guard','memory','readonly']) {
    const { res, seen } = await lateFault({ mode, kind:'committed' });
    assert.equal(res[0].persistent, true, mode);
    assert.notEqual(res[1].persistent, true, mode);
    assert.deepEqual([seen.replaced, seen.storage], mode === 'guard' ? [1,0] : [0,1], mode);
  }
});

test('重讀沒有看到新進度，或只看到自己存的：之後遇到中止照常再試一次', async () => {
  for (const mode of ['guard','memory','readonly']) for (const kind of ['before','after','swap','committed']) for (const own of [false,true]) for (const slot of [1,2]) {
    if (kind === 'swap' && slot === 2) continue;
    const { res, seen } = await lateFault({ mode, kind, slot, own, moved:false });
    assert.ok(res.every(r => r.persistent === true), `${mode} ${kind} ${own} ${slot}`);
    assert.deepEqual([seen.replaced, seen.storage], [0,0]);
  }
});

test('重讀看到新進度但沒有故障：已排隊的寫入照舊合併，不會被取消', async () => {
  for (const mode of ['guard','memory','readonly']) {
    const { res, seen } = await lateFault({ mode, kind:null });
    assert.ok(res.every(r => r.persistent === true), mode);
    assert.deepEqual([seen.replaced, seen.storage], [0,0]);
  }
});
