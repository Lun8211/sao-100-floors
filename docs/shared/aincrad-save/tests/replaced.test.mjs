// AI-assisted（Claude Code），經 jeffery0103 校閱。
// 別的分頁重新開始或匯入之後，舊分頁不能把舊進度寫回來：openSave({ onReplaced })。
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSave, memoryAdapter as tempAdapter, SLOT, SWAP_KEY, LEGACY_KEY, REPLACED_NOTICE } from '../save.js';

const memoryAdapter = () => ({ ...tempAdapter(), durable: true });
const YES = { confirmed: true };
const at = (floor, adapter, rest = {}) => openSave({ floor, adapter, legacy: null, channel: null, dev: false, ...rest });
const stored = (adapter) => JSON.parse(adapter.map.get(SLOT));
// 同一個頻道的兩端；held 時先收著，由測試決定什麼時候送到
const bus = () => {
  const ends = [], wait = [];
  const make = () => {
    const hs = new Set();
    const end = { hs, addEventListener: (_, h) => hs.add(h), removeEventListener: (_, h) => hs.delete(h), postMessage(data) { const go = () => { for (const o of ends) if (o !== end) for (const h of [...o.hs]) h({ data }); }; if (make.held) wait.push(go); else go(); } };
    ends.push(end);
    return end;
  };
  make.flush = () => { make.held = false; for (const go of wait.splice(0)) go(); };
  return make;
};
// 開著的舊分頁：讀過、存過 910 Col
const oldTab = async (adapter, rest = {}) => {
  const calls = [];
  const s = at(30, adapter, { onReplaced: (e) => calls.push(e), ...rest });
  await s.load();
  assert.equal((await s.patch((w) => { w.addCol(910); w.setFlag('flag_f030_a', true); w.setWorld({ step: 9 }); })).ok, true);
  return { s, calls, save: () => s.patch((w) => { w.addCol(10); w.setFlag('flag_f030_a', true); w.setWorld({ step: 10 }); w.clearBoss(); }) };
};
const backup = async (col, restarted) => {
  const a = memoryAdapter(), s = at(30, a);
  if (restarted) await s.replace(null, YES);
  await s.patch((w) => w.addCol(col));
  return s.exportJSON();
};
// 不認得換檔序號的後端：只有 read(key)、update(fn, key)，和舊版模組一樣
const oldModule = (a) => ({ map: a.map, durable: true, read: (key) => a.read(key), update: (fn, key) => a.update((raw) => fn(raw), key) });
const refused = (r) => assert.deepEqual([r.ok, r.status, r.reason, r.notice], [false, 'rejected', 'replaced', REPLACED_NOTICE]);

test('別的分頁重新開始後，舊分頁整筆不寫、通知一次；沒有通知頻道也一樣', async () => {
  const a = memoryAdapter(), old = await oldTab(a);
  await at(15, a).replace(null, YES);
  const raw = a.map.get(SLOT);
  refused(await old.save());
  refused(await old.save());
  assert.equal(a.map.get(SLOT), raw);
  assert.deepEqual(old.calls, [{ notice: REPLACED_NOTICE }]);
  // 新進度繼續存，舊分頁還是擋著
  await at(15, a).patch((w) => w.addCol(5));
  refused(await old.save());
  assert.equal(stored(a).player.col, 5);
});

test('重新 load() 之後照新的進度繼續寫；再換一次會再通知', async () => {
  const a = memoryAdapter(), old = await oldTab(a), other = at(15, a);
  for (const n of [1, 2]) {
    await new Promise((r) => setTimeout(r, 3)); // 兩次重新開始不在同一毫秒
    await other.replace(null, YES);
    refused(await old.save());
    assert.equal(old.calls.length, n);
    assert.equal((await old.s.load()).doc.player.col, 0);
    assert.equal((await old.save()).ok, true);
    assert.equal(stored(a).player.col, 10);
  }
});

test('沒有頻道，舊分頁先 load() 再存檔：不擋，但會通知一次', async () => {
  const a = memoryAdapter(), old = await oldTab(a), other = at(15, a);
  await other.replace(null, YES);
  assert.equal((await old.s.load()).doc.player.col, 0);
  assert.deepEqual(old.calls, [{ notice: REPLACED_NOTICE }]);
  await old.s.load();
  assert.equal((await old.save()).ok, true);
  await other.patch((w) => w.addCol(1)); // 一般存檔不算換掉
  await old.s.load();
  assert.equal(old.calls.length, 1);
});

test('在通知裡 load()：不重複通知、不繞圈，之後可以寫', async () => {
  for (const first of ['load', 'patch', 'message']) {
    const a = memoryAdapter(), ch = bus(), done = [];
    const channel = first === 'message' ? ch() : null;
    const s = at(30, a, { channel, onReplaced: () => { done.push(s.load()); return done.at(-1); } });
    await s.load();
    await s.patch((w) => w.addCol(910));
    await at(15, a, { channel: first === 'message' ? ch() : null }).replace(null, YES);
    if (first === 'load') await s.load();
    if (first === 'patch') refused(await s.patch((w) => w.addCol(1)));
    assert.equal(done.length, 1, first);
    assert.equal((await done[0]).doc.player.col, 0);
    assert.equal((await s.patch((w) => w.addCol(2))).ok, true);
    await s.load();
    assert.deepEqual([done.length, stored(a).player.col], [1, 2], first);
  }
});

test('主檔被清掉後 load() 讀到空的，不算換掉', async () => {
  const a = memoryAdapter(), other = at(15, a);
  await other.replace(null, YES);
  const old = await oldTab(a);
  a.map.delete(SLOT);
  assert.equal((await old.s.load()).status, 'empty');
  assert.equal(old.calls.length, 0);
});

test('匯入：收到通知就停寫並馬上通知樓層；檔案有沒有 restarted_at 都一樣', async () => {
  for (const restarted of [false, true]) {
    const file = await backup(77, restarted), a = memoryAdapter(), ch = bus();
    const old = await oldTab(a, { channel: ch() });
    assert.equal((await at(15, a, { channel: ch() }).replace(file, YES)).ok, true);
    assert.equal(old.calls.length, 1); // 還沒存檔就通知了
    refused(await old.save());
    assert.equal(old.calls.length, 1);
    assert.equal(stored(a).player.col, 77);
    assert.equal(stored(a).floor030_world?.step, undefined);
  }
});

test('沒有頻道時，匯入帶著 restarted_at 的檔案仍擋得住', async () => {
  const file = await backup(77, true), a = memoryAdapter(), old = await oldTab(a);
  await at(15, a).replace(file, YES);
  refused(await old.save());
  assert.equal(stored(a).player.col, 77);
});

test('沒有給 onReplaced 的樓層預設改存記憶體並提示一次，不寫入新主檔', async () => {
  for (const onReplaced of [undefined, null]) {
    const a = memoryAdapter(), ch = bus(), issues = [];
    const old = await oldTab(a, { onReplaced, channel: ch(), onStorageIssue: (i) => issues.push(i) });
    await at(15, a, { channel: ch() }).replace(null, YES);
    const r = await old.save();
    assert.deepEqual([r.ok, r.persistent, r.notice], [true, false, REPLACED_NOTICE]);
    assert.deepEqual([stored(a).player.col, stored(a).progression.cleared_bosses], [0, []]);
    assert.deepEqual(issues, [{ backend: 'memory', reason: 'replaced', notice: REPLACED_NOTICE }]);
    await old.s.load();
    assert.equal((await old.save()).persistent, false);
    assert.deepEqual([stored(a).player.col, stored(a).progression.cleared_bosses], [0, []]);
  }
});

test('自己重新開始、自己匯入之後可以繼續寫，也不通知自己', async () => {
  const a = memoryAdapter(), ch = bus(), old = await oldTab(a, { channel: ch() });
  assert.equal((await old.s.replace(null, YES)).ok, true);
  assert.equal((await old.save()).ok, true);
  assert.equal((await old.s.replace(await backup(77), YES)).ok, true);
  assert.equal((await old.save()).ok, true);
  assert.equal(stored(a).player.col, 87);
  assert.equal(old.calls.length, 0);
});

test('別的分頁一般存檔、第一次建檔都不算換掉', async () => {
  const a = memoryAdapter(), ch = bus(), calls = [];
  const s = at(30, a, { channel: ch(), onReplaced: (e) => calls.push(e) });
  assert.equal((await s.load()).status, 'empty');
  const other = at(15, a, { channel: ch() });
  await other.patch((w) => w.addCol(1));
  assert.equal((await s.patch((w) => w.addCol(2))).ok, true);
  await other.patch((w) => w.addCol(4));
  assert.equal((await s.patch((w) => w.addCol(8))).ok, true);
  assert.deepEqual([stored(a).player.col, calls.length], [15, 0]);
});

test('讀到空的主檔之後，別的分頁重新開始：擋住', async () => {
  const a = memoryAdapter(), calls = [], s = at(30, a, { onReplaced: () => calls.push(1) });
  await s.load();
  await at(15, a).replace(null, YES);
  refused(await s.patch((w) => w.addCol(2)));
  assert.equal(calls.length, 1);
});

test('從沒讀過的 session 直接寫：以當時的主檔為準，之後才擋', async () => {
  const a = memoryAdapter(), s = at(30, a, { onReplaced() {} });
  await at(15, a).replace(null, YES);
  assert.equal((await s.patch((w) => w.addCol(1))).ok, true);
  await new Promise((r) => setTimeout(r, 3));
  await at(15, a).replace(null, YES);
  refused(await s.patch((w) => w.addCol(1)));
});

test('isUnlocked() 只是查詢，不通知，也不會讓舊分頁又可以寫', async () => {
  const a = memoryAdapter(), old = await oldTab(a);
  await at(15, a).replace(null, YES);
  assert.equal(await old.s.isUnlocked(1), true);
  assert.equal(old.calls.length, 0);
  refused(await old.save());
});

test('存檔已經被匯入換掉、通知在寫入途中才到：這一筆和下一筆都擋', async () => {
  const a = memoryAdapter(), ch = bus(), file = await backup(77);
  const old = await oldTab(a, { channel: ch() }), other = at(15, a, { channel: ch() });
  ch.held = true;
  await other.replace(file, YES);
  const late = old.save(); // 通知還沒到
  ch.flush();
  refused(await late);
  refused(await old.save());
  assert.equal(old.calls.length, 1);
});

test('讀取途中收到通知：分不出讀到哪一份，當成舊的', async () => {
  const a = memoryAdapter(), ch = bus(), sender = ch(), old = await oldTab(a, { channel: ch() });
  const reading = old.s.load();
  await Promise.resolve();
  sender.postMessage({ rev: 0, by: 'f015', replaced: true });
  await reading;
  assert.equal(old.calls.length, 1);
  refused(await old.save());
  await old.s.load();
  assert.equal((await old.save()).ok, true);
});

test('樓層的 onReplaced 出錯（同步或非同步）都不影響結果', async () => {
  for (const onReplaced of [() => { throw new Error('x'); }, async () => { throw new Error('x'); }]) {
    const a = memoryAdapter(), old = await oldTab(a, { onReplaced });
    await at(15, a).replace(null, YES);
    refused(await old.save());
  }
});

test('關掉 session 後不再聽通知；唯讀 session 只通知', async () => {
  const a = memoryAdapter(), ch = bus(), mine = ch(), old = await oldTab(a, { channel: mine });
  old.s.close();
  assert.equal(mine.hs.size, 0);
  const seen = [], view = at(30, a, { readOnly: true, channel: ch(), onReplaced: (e) => seen.push(e) });
  await view.load();
  await at(15, a, { channel: ch() }).replace(null, YES);
  assert.deepEqual([old.calls.length, seen.length], [0, 1]);
});

test('暫存遊玩不受正式存檔換掉影響', async () => {
  const a = memoryAdapter(), ch = bus(), calls = [];
  const s = at(30, a, { legacy: { getItem() { throw new Error('denied'); }, setItem() {} }, channel: ch(), onReplaced: () => calls.push(1) });
  await s.load();
  assert.equal((await s.startTemp()).ok, true);
  await s.patch((w) => w.addCol(3));
  await at(15, a, { channel: ch() }).replace(null, YES);
  assert.equal((await s.patch((w) => w.addCol(4))).doc.player.col, 7);
  assert.equal(calls.length, 0);
});

test('從舊鍵匯入的進度也會擋', async () => {
  const m = new Map([[LEGACY_KEY, await backup(50)]]), ls = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const a = memoryAdapter(), s = at(30, a, { legacy: ls, onReplaced() {} });
  assert.equal((await s.load()).source, 'legacy');
  assert.equal((await s.patch((w) => w.addCol(1))).ok, true);
  await at(15, a, { legacy: ls }).replace(null, YES);
  refused(await s.patch((w) => w.addCol(1)));
});

// ---------- 換檔序號 ----------
// 時鐘停在同一毫秒：restarted_at 分不出兩次重新開始
const frozen = async (run) => {
  const Real = globalThis.Date, now = Real.UTC(2026, 0, 20, 9);
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  try { await run(); } finally { globalThis.Date = Real; }
};

test('沒有頻道，匯入前後都沒有 restarted_at：每一筆都擋', async () => {
  const a = memoryAdapter(), old = await oldTab(a);
  await at(15, a).replace(await backup(77), YES);
  refused(await old.save());
  refused(await old.save());
  assert.deepEqual([stored(a).player.col, old.calls.length], [77, 1]);
});

test('同一毫秒連續重新開始：仍然擋得住', () => frozen(async () => {
  const a = memoryAdapter(), other = at(15, a);
  await other.replace(null, YES);
  const old = await oldTab(a);
  await other.replace(null, YES);
  refused(await old.save());
  refused(await old.save());
  assert.deepEqual([stored(a).player.col, old.calls.length], [0, 1]);
}));

test('擋下之後，存檔再換成時間相同的另一份，沒重新讀取就一直擋', async () => {
  const a = memoryAdapter(), old = await oldTab(a), other = at(15, a);
  await other.replace(null, YES);
  refused(await old.save());
  await other.replace(await backup(77), YES);
  refused(await old.save());
  assert.equal(stored(a).player.col, 77);
  // 不記序號的舊版模組換的也一樣
  const b = memoryAdapter(), plain = oldModule(b), old2 = await oldTab(b);
  await at(15, plain).replace(null, YES);
  refused(await old2.save());
  await at(15, plain).replace(await backup(77), YES);
  refused(await old2.save());
  assert.equal(stored(b).player.col, 77);
});

test('通知晚到、但新進度已經讀進來：不重複通知，也不擋正常寫入', async () => {
  for (const how of ['load', 'patch', 'own']) {
    const a = memoryAdapter(), ch = bus(), old = await oldTab(a, { channel: ch() });
    ch.held = true;
    await at(15, a, { channel: ch() }).replace(null, YES);
    if (how === 'patch') refused(await old.save());
    if (how === 'own') await old.s.replace(null, YES);
    else await old.s.load();
    const before = old.calls.length;
    assert.equal(before, how === 'own' ? 0 : 1, how);
    ch.flush();
    assert.equal(old.calls.length, before, how);
    assert.equal((await old.s.patch((w) => w.addCol(3))).ok, true, how);
    assert.equal(stored(a).player.col, 3, how);
  }
});

test('讀取途中收到通知：讀到的就是那一次，直接可以寫；還有更新的一次就繼續擋', async () => {
  for (const newer of [false, true]) {
    const a = memoryAdapter(), ch = bus(), sent = [], sender = ch(), old = await oldTab(a, { channel: ch() });
    await at(15, a, { channel: { postMessage: (m) => sent.push(m) } }).replace(null, YES);
    const reading = old.s.load();
    await Promise.resolve();
    sender.postMessage(newer ? { ...sent[0], swap: sent[0].swap + 1 } : sent[0]);
    await reading;
    assert.equal(old.calls.length, 1);
    const r = await old.s.patch((w) => w.addCol(3));
    if (newer) refused(r); else assert.equal(r.ok, true);
  }
});

test('在通知裡直接存檔：不論誰先發現都不會寫進新進度', async () => {
  for (const first of ['load', 'patch', 'message']) {
    const a = memoryAdapter(), ch = bus(), late = [];
    const s = at(30, a, { channel: first === 'message' ? ch() : null, onReplaced: () => { late.push(s.patch((w) => w.setWorld({ step: 99 }))); } });
    await s.load();
    await s.patch((w) => w.addCol(910));
    await at(15, a, { channel: first === 'message' ? ch() : null }).replace(null, YES);
    if (first === 'load') await s.load();
    if (first === 'patch') await s.patch((w) => w.addCol(1));
    assert.equal(late.length, 1, first);
    refused(await late[0]);
    assert.equal(stored(a).floor030_world, undefined, first);
    await s.load();
    assert.equal((await s.patch((w) => w.addCol(2))).ok, true, first);
    assert.equal(late.length, 1, first);
  }
});

test('load() 還沒回來就排進去的舊寫入：讀到換過的進度時一起擋下；平常的不受影響', async () => {
  const a = memoryAdapter(), old = await oldTab(a);
  old.s.load();
  assert.equal((await old.save()).ok, true);
  await at(15, a).replace(null, YES);
  const reading = old.s.load(), queued = old.save();
  assert.equal((await reading).doc.player.col, 0);
  refused(await queued);
  assert.deepEqual([stored(a).player.col, old.calls.length], [0, 1]);
  assert.equal((await old.save()).ok, true);
});

test('主檔被清掉後直接存檔：建出新檔，之後照常寫', async () => {
  const a = memoryAdapter();
  await at(15, a).replace(null, YES);
  const old = await oldTab(a);
  a.map.delete(SLOT);
  assert.equal((await old.save()).ok, true);
  assert.equal((await old.save()).ok, true);
  assert.deepEqual([stored(a).player.col, old.calls.length], [20, 0]);
});

test('沒有給 onReplaced：預設比對換檔序號，寫出的內容和 onChange 通知不變，換檔後改存記憶體不蓋新主檔', async () => {
  const a = memoryAdapter(), ch = bus(), asked = [], heard = [];
  const spy = { ...a, read: (key, also) => { asked.push(also); return a.read(key, also); }, update: (fn, key, also) => { asked.push(also); return a.update(fn, key, also); } };
  const s = at(30, spy, { channel: ch() });
  s.onChange((m) => heard.push(m));
  await s.load();
  await s.patch((w) => w.addCol(1));
  assert.deepEqual([...new Set(asked)], [SWAP_KEY]);
  assert.deepEqual([...a.map.keys()], [SLOT]);
  const other = at(15, a, { channel: ch() });
  await other.patch((w) => w.addCol(1));
  await other.replace(null, YES);
  assert.deepEqual(heard, [{ rev: 2, by: 'f015' }, { rev: 0, by: 'f015', replaced: true }]);
  const r = await s.patch((w) => w.addCol(5));
  assert.deepEqual([r.ok, r.persistent, r.notice], [true, false, REPLACED_NOTICE]);
  assert.equal(stored(a).player.col, 0);
});

test('換檔序號不進存檔和匯出檔', async () => {
  const a = memoryAdapter(), plain = memoryAdapter(), s = at(30, a, { onReplaced() {} }), old = at(30, oldModule(plain));
  const shape = (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : typeof v);
  for (const x of [s, old]) { await x.replace(null, YES); await x.patch((w) => w.addCol(1)); }
  const file = await s.exportJSON();
  assert.equal(file, a.map.get(SLOT));
  assert.deepEqual(shape(JSON.parse(file)), shape(JSON.parse(await old.exportJSON())));
  assert.equal(file.includes(a.map.get(SWAP_KEY)), false);
  assert.equal(plain.map.has(SWAP_KEY), false);
});

test('無序號後端接獲換檔通知後採用新進度，仍可正式讀寫且不改序號', async () => {
  const a = memoryAdapter(), notices = [];
  const old = at(30, oldModule(a), { onReplaced: (n) => notices.push(n) });
  assert.equal((await old.patch((w) => w.addCol(1))).persistent, true);
  assert.equal((await at(15, a).replace(null, YES)).persistent, true);
  const no = a.map.get(SWAP_KEY);
  assert.ok(Number(no) > 0);
  const loaded = await old.load();
  assert.deepEqual([loaded.status, loaded.persistent, loaded.doc.player.col], ['ok', true, 0]);
  assert.equal(notices.length, 1);
  const written = await old.patch((w) => w.addCol(2));
  assert.deepEqual([written.ok, written.persistent], [true, true]);
  assert.equal((await old.backupStatus()).rev, 1);
  const replaced = await old.replace(await old.exportJSON(), YES);
  assert.deepEqual([replaced.ok, replaced.persistent], [true, true]);
  assert.equal(stored(a).player.col, 2);
  assert.equal(a.map.get(SWAP_KEY), no);
  assert.equal(notices.length, 1);
});

test('換檔沒寫成：序號不變、不發通知，別的分頁照常寫', async () => {
  const a = memoryAdapter(), ch = bus();
  await at(15, a).replace(null, YES);
  const old = await oldTab(a, { channel: ch() }), no = a.map.get(SWAP_KEY);
  const full = { ...a, update: async (fn, ...rest) => { fn(...(await a.read(...rest))); throw new Error('QuotaExceededError'); } };
  assert.equal((await at(15, full, { channel: ch() }).replace(null, YES)).status, 'unavailable');
  assert.equal(a.map.get(SWAP_KEY), no);
  assert.equal((await old.save()).ok, true);
  assert.equal(old.calls.length, 0);
});

test('資料庫整個清掉重建，或序號壞掉：不用回舊號碼，仍然擋得住', async () => {
  for (const bad of [null, 'x', '-1', '1e999']) {
    const a = memoryAdapter(), other = at(15, a);
    await other.replace(null, YES);
    const old = await oldTab(a), no = Number(a.map.get(SWAP_KEY));
    await new Promise((r) => setTimeout(r, 3));
    a.map.clear();
    if (bad) a.map.set(SWAP_KEY, bad);
    await other.replace(await backup(77), YES);
    assert.ok(Number(a.map.get(SWAP_KEY)) > no);
    refused(await old.save());
    assert.equal((await old.s.load()).status, 'ok');
    assert.equal((await old.save()).ok, true);
  }
});

test('資料庫整個清掉，時鐘又往回撥：序號變小也擋得住', async (t) => {
  const a = memoryAdapter(), other = at(15, a);
  await other.replace(await backup(1), YES);
  const old = await oldTab(a), no = Number(a.map.get(SWAP_KEY)), real = Date.now;
  t.after(() => { Date.now = real; });
  a.map.clear();
  Date.now = () => real() - 86400000;
  await other.replace(await backup(77), YES);
  Date.now = real;
  assert.ok(Number(a.map.get(SWAP_KEY)) < no);
  assert.equal('restarted_at' in (stored(a).save_meta ?? {}), false); // 只能靠序號分辨
  refused(await old.save());
  refused(await old.save());
  assert.deepEqual([stored(a).player.col, old.calls.length], [77, 1]);
  assert.equal((await old.s.load()).status, 'ok');
  assert.equal((await old.save()).ok, true);
});

test('主檔壞成陣列：不管有沒有給 onReplaced 都回 unusable，只讀一次、不匯入舊鍵', async () => {
  const old = await backup(500);
  for (const rest of [{}, { onReplaced() {} }]) {
    const a = memoryAdapter(), bad = [];
    a.map.set(SLOT, bad);
    let reads = 0, writes = 0;
    const adapter = { ...a, read: (...k) => { if (++reads > 4) throw new Error('read again and again'); return a.read(...k); }, update: (...k) => { writes++; return a.update(...k); } };
    const legacy = { getItem: (k) => (k === LEGACY_KEY ? old : null), setItem: () => assert.fail('不能動舊鍵'), removeItem: () => assert.fail('不能動舊鍵') };
    const r = await at(30, adapter, { legacy, ...rest }).load();
    assert.deepEqual([r.status, reads, writes, a.map.get(SLOT) === bad], ['unusable', 1, 0, true]);
  }
});

test('換檔序號壞成物件：照常讀取、寫進正式主檔，也能換檔', async () => {
  const a = memoryAdapter();
  await at(15, a).patch((w) => w.addCol(42));
  a.map.set(SWAP_KEY, { toString: 'bad' });
  const s = at(30, a, { onReplaced: () => assert.fail('沒有換檔') });
  assert.deepEqual((({ status, doc }) => [status, doc.player.col])(await s.load()), ['ok', 42]);
  const r = await s.patch((w) => w.addCol(10));
  assert.deepEqual([r.ok, r.persistent, stored(a).player.col], [true, true, 52]);
  a.map.set(SWAP_KEY, { toString: 'bad' });
  const other = at(15, a), done = await other.replace(await backup(77), YES);
  assert.deepEqual([done.ok, done.persistent, stored(a).player.col], [true, true, 77]);
  assert.ok(Number.isSafeInteger(Number(a.map.get(SWAP_KEY))));
});

test('換檔序號到上限：不會變成不安全的整數，舊分頁仍然擋得住', async () => {
  const a = memoryAdapter(), other = at(15, a);
  await other.replace(await backup(1), YES);
  a.map.set(SWAP_KEY, String(Number.MAX_SAFE_INTEGER));
  const old = await oldTab(a);
  for (let i = 0, last = 0; i < 2; i++) {
    await other.replace(await backup(77), YES);
    const no = Number(a.map.get(SWAP_KEY));
    assert.ok(Number.isSafeInteger(no) && no > last && no < Number.MAX_SAFE_INTEGER);
    last = no;
    refused(await old.save());
    assert.equal(stored(a).player.col, 77);
  }
});

test('自己換檔後沒等結果就接著存：照常寫進新進度', async () => {
  const a = memoryAdapter(), old = await oldTab(a);
  old.s.replace(null, YES);
  assert.equal((await old.s.patch((w) => w.addCol(4))).ok, true);
  assert.deepEqual([stored(a).player.col, old.calls.length], [4, 0]);
});

test('換檔後儲存裝置才出問題：改存記憶體，不會誤報成被換掉', async () => {
  const a = memoryAdapter();
  assert.equal((await at(15, a).replace(null, YES)).quarantined, false); // 序號不算隔離副本
  let down = false;
  const flaky = { ...a, read: (...x) => (down ? Promise.reject(new Error('gone')) : a.read(...x)), update: (...x) => (down ? Promise.reject(new Error('gone')) : a.update(...x)) };
  const old = await oldTab(flaky);
  down = true;
  assert.equal((await old.save()).persistent, false);
  assert.equal((await old.s.load()).persistent, false);
  assert.equal((await old.save()).ok, true);
  assert.equal(old.calls.length, 0);
});

test('被擋下之後改玩暫存進度：可以寫', async () => {
  const a = memoryAdapter(), calls = [];
  let locked = false;
  const legacy = { getItem() { if (locked) throw new Error('denied'); return null; }, setItem() {} };
  const s = at(30, a, { legacy, onReplaced: () => calls.push(1) });
  await s.load();
  await at(15, a).replace(null, YES);
  refused(await s.patch((w) => w.addCol(1)));
  a.map.clear();
  locked = true;
  assert.equal((await s.load()).status, 'unavailable');
  assert.equal((await s.startTemp()).ok, true);
  assert.equal((await s.patch((w) => w.addCol(3))).ok, true);
  assert.equal(calls.length, 1);
});
