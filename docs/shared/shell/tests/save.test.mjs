// 存檔服務：具名請求、換層提交、背包讀取。後面接真的共用存檔模組，儲存用它的 memoryAdapter。
// 執行：node --test docs/shared/shell/tests/save.test.mjs

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveService } from '../services/save.js';
import { memoryAdapter, openSave, createDefault } from '../../aincrad-save/save.js';
import { newCrystalOperation } from '../../items/crystals.mjs';

// 每個測試最多 5 秒：卡住的測試要變成失敗，不能拖住整批
const t = (name, fn) => test(name, { timeout: 5000 }, fn);

// 測試結束時關掉所有服務。測試用的服務一律傳 channel: null 或假的頻道，不開真的 BroadcastChannel（不關會讓程序不結束）
const opened = [];
after(() => { for (const s of opened) s.close?.(); });

// 可以暫停、可以記錄每次寫入內容的 adapter（包在真的 memoryAdapter 外面）
function hookedAdapter() {
  const base = memoryAdapter();
  const a = {
    map: base.map,
    beforeWrite: null,
    written: [],
    read: base.read,
    async update(fn, key) {
      await a.beforeWrite?.();
      return base.update((raw) => {
        const out = fn(raw);
        for (const [k, v] of out?.puts || []) if (k === 'main') a.written.push(JSON.parse(v));
        return out;
      }, key);
    },
  };
  return a;
}

const stored = (adapter) => JSON.parse(adapter.map.get('main'));

const routeFrom = { floor: 10, scene: 'town', safePoint: 'town-gate' };
const routeTo = { floor: 80, scene: 'town', safePoint: 'gate' };
const teleport = { item_id: 'item-crystal-teleport', crystal_kind: 'teleport', legacy_crystal_slot: true, status: 'active' };
const crystalCatalog = { items: { [teleport.item_id]: teleport }, aliases: {} };

async function paidRoute(adapter) {
  const save = createSaveService({ adapter, channel: null });
  opened.push(save);
  const unlock = openSave({ floor: 79, adapter, channel: null, legacy: null });
  try {
    const result = await unlock.patch(w => {
      w.clearBoss();
      w.addCrystals('teleport', 2);
      w.addItem('legacy-armor', 1, { category: 'equipment', durability: 17, durability_max: 39 });
      w.equip('coat_armor', 'legacy-armor');
      w.addKeyItem({ item_id: 'legacy-quest-key' });
    });
    assert.equal(result.ok, true, result.reason);
  } finally { unlock.close(); }
  return save;
}

t('付費換層確認到訪和解鎖，並在同一筆寫下結晶、續玩點與防重回執', async () => {
  const adapter = memoryAdapter();
  const save = await paidRoute(adapter);
  assert.equal(await save.crystalRoute(routeFrom, routeTo, crystalCatalog), null);
  assert.equal((await save.commitTravel(80, 'town', 'gate', true)).ok, true);
  assert.equal((await save.commitTravel(10, 'town', 'town-gate', true)).ok, true);
  const before = stored(adapter);
  const route = await save.crystalRoute(routeFrom, routeTo, crystalCatalog);
  const payment = { ...route, catalog: crystalCatalog, operation: newCrystalOperation() };
  const settle = () => save.commitCrystalTravel(routeTo, routeFrom, payment);
  assert.equal((await settle()).ok, true);
  const after = stored(adapter);
  assert.equal(after.inventory.crystals.teleport, 1);
  assert.equal(after.save_meta.rev, before.save_meta.rev + 1);
  assert.deepEqual(after.progression.resume, { floor: 80, scene: 'town', safe_point: 'gate' });
  assert.deepEqual(after.inventory.items, before.inventory.items);
  assert.deepEqual(after.inventory.equipped, before.inventory.equipped);
  assert.deepEqual(after.key_items, before.key_items);
  assert.equal((await settle()).ok, true); // 即使已到達，同一票據重送只回已提交結果
  assert.deepEqual(stored(adapter), after);
});

t('付費寫入連續失敗時，不能在記憶體扣結晶或回報已進場', async () => {
  const base = memoryAdapter();
  const adapter = {
    ...base,
    update(fn, key, also) {
      if (Array.isArray(also)) throw new Error('disk fault');
      return base.update(fn, key, also);
    },
  };
  const save = await paidRoute(adapter);
  assert.equal((await save.commitTravel(80, 'town', 'gate', true)).ok, true);
  assert.equal((await save.commitTravel(10, 'town', 'town-gate', true)).ok, true);
  const before = stored(adapter);
  const route = await save.crystalRoute(routeFrom, routeTo, crystalCatalog);
  const result = await save.commitCrystalTravel(routeTo, routeFrom, { ...route, catalog: crystalCatalog, operation: newCrystalOperation() });
  assert.equal(result.ok, false);
  assert.equal(result.uncertain, true);
  assert.deepEqual(stored(adapter), before);
  assert.equal(adapter.map.has('op_dedup'), false);
});

t('場景不能自行登記已到訪，載入途中被別的分頁換層也不扣物', async () => {
  const adapter = memoryAdapter();
  const save = await paidRoute(adapter);
  const town = save.forMount(routeTo);
  const resp = await town.api.request('flag.set', { name: 's40_crystal_town', value: true });
  town.revoke();
  assert.equal(resp.ok, false);
  assert.equal(await save.crystalRoute(routeFrom, routeTo, crystalCatalog), null);
  assert.equal((await save.commitTravel(80, 'town', 'gate', true)).ok, true);
  assert.equal((await save.commitTravel(10, 'town', 'town-gate', true)).ok, true);
  const route = await save.crystalRoute(routeFrom, routeTo, crystalCatalog);
  const peer = createSaveService({ adapter, channel: null });
  opened.push(peer);
  assert.equal((await peer.commitTravel(80, 'yard', 'yard-gate')).ok, true);
  const before = stored(adapter);
  const result = await save.commitCrystalTravel(routeTo, routeFrom, { ...route, catalog: crystalCatalog, operation: newCrystalOperation() });
  assert.equal(result.ok, false);
  assert.match(result.reason, /出發地已變動/);
  assert.deepEqual(stored(adapter), before);
});

t('持久後端在出發與提交之間換檔（沿用 save_id 且出發條件不變），轉移結晶仍拒扣', async () => {
  const adapter = { ...memoryAdapter(), durable: true };
  const save = await paidRoute(adapter);
  assert.equal((await save.commitTravel(80, 'town', 'gate', true)).ok, true);
  assert.equal((await save.commitTravel(10, 'town', 'town-gate', true)).ok, true);
  const route = await save.crystalRoute(routeFrom, routeTo, crystalCatalog);
  assert.equal(Number.isSafeInteger(route.expectedSwap), true);
  const replacer = openSave({ floor: 10, adapter, channel: null, legacy: null });
  try {
    const exported = await replacer.exportJSON();
    assert.equal((await replacer.replace(exported, { confirmed: true })).ok, true);
  } finally { replacer.close(); }
  const before = stored(adapter);
  assert.equal(before.save_meta.save_id, route.saveId);
  const result = await save.commitCrystalTravel(routeTo, routeFrom, { ...route, catalog: crystalCatalog, operation: newCrystalOperation() });
  assert.equal(result.ok, false);
  assert.match(result.reason, /存檔或出發地已變動/);
  assert.deepEqual(stored(adapter), before);
});

// 假的頻道：同一個 bus 上的頻道互相收得到訊息（不含自己），訊息非同步送達
function fakeBus() {
  const all = [];
  const make = () => {
    const handlers = new Set();
    const ch = {
      closed: false,
      handlers,
      addEventListener(type, h) { if (type === 'message') handlers.add(h); },
      removeEventListener(type, h) { if (type === 'message') handlers.delete(h); },
      postMessage(data) {
        for (const other of all) if (other !== ch && !other.closed) queueMicrotask(() => { for (const h of [...other.handlers]) h({ data }); });
      },
      close() { ch.closed = true; },
    };
    all.push(ch);
    return ch;
  };
  return { make };
}

// 換上全域的 BroadcastChannel（undefined 代表這個環境沒有），測完還原。記下建立過的實例
async function withBroadcastChannel(impl, fn) {
  const saved = globalThis.BroadcastChannel;
  const instances = [];
  globalThis.BroadcastChannel = impl === undefined ? undefined : class {
    constructor(name) { this.name = name; this.closed = false; instances.push(this); }
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    close() { this.closed = true; }
  };
  try { return await fn(instances); } finally {
    if (saved === undefined) delete globalThis.BroadcastChannel; else globalThis.BroadcastChannel = saved;
  }
}

const OMIT = Symbol('不傳 channel');

function setup({ adapter = hookedAdapter(), handle = () => 'Tester', channel = null } = {}) {
  const warns = [];
  const calls = [];
  const open = (o) => { calls.push(o); return openSave(o); };
  const save = createSaveService({ adapter, handle, open, ...(channel === OMIT ? {} : { channel }), log: { warn: (...a) => warns.push(a) } });
  opened.push(save);
  const grant = save.forMount({ floor: 80, scene: 'town' });
  const set = (name, value) => grant.api.request('flag.set', { name, value });
  return { save, adapter, warns, calls, grant, set };
}

const OK = { ok: true, status: 'ok', persistent: true };

// ── 通知和寫入分開 ──

t('訂閱者丟錯：照樣回成功，其他訂閱者照樣收到，只寫一次', async () => {
  const { save, adapter, warns, set } = setup();
  const seen = [];
  save.onChange(() => { throw new Error('訂閱者壞了'); });
  save.onChange((e) => seen.push(e));
  assert.deepEqual(await set('seen', true), OK);
  assert.deepEqual(seen, [{ name: 'flag.set', floor: 80 }]);
  assert.equal(warns.length, 1);
  assert.equal(adapter.written.length, 1);
});

t('非同步訂閱者失敗：照樣回成功，錯誤記下來', async () => {
  const { save, warns, set } = setup();
  save.onChange(async () => { throw new Error('訂閱者壞了'); });
  assert.deepEqual(await set('seen', true), OK);
  await new Promise((r) => setImmediate(r));
  assert.equal(warns.length, 1);
});

t('存檔壞掉不能寫：回 rejected，帶上共用存檔給的狀態和原因，不通知訂閱者', async () => {
  const { save, adapter, set } = setup();
  adapter.map.set('main', '{壞掉的存檔');
  let calls = 0;
  save.onChange(() => { calls += 1; });
  const r = await set('seen', true);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.match(r.detail, /^unusable/);
  assert.match(r.reason, /損壞/);
  assert.equal(calls, 0);
  assert.equal(adapter.map.get('main'), '{壞掉的存檔');
  assert.equal(adapter.written.length, 0);
});

// ── 原本就該對的行為 ──

t('flag.set 的名稱或值不合格：回 rejected，資料沒變', async () => {
  const { adapter, grant } = setup();
  const bad = [
    { name: '', value: 1 },
    { name: 'a b', value: 1 },
    { name: 'x'.repeat(65), value: 1 },
    { name: 5, value: 1 },
    { name: 'Seen', value: 1 }, // 大寫
    { name: 'f007.seen', value: 1 }, // 有點
    { name: 'a-b', value: 1 },
    { name: 'ok', value: null },
    { name: 'ok', value: { a: 1 } },
    { name: 'ok', value: [1] },
    { name: 'ok' },
  ];
  for (const payload of bad) {
    const r = await grant.api.request('flag.set', payload);
    assert.equal(r.status, 'rejected', JSON.stringify(payload));
  }
  assert.equal((await grant.api.request('flag.set')).status, 'rejected');
  assert.equal(adapter.map.has('main'), false);
});

t('旗標寫進存檔：鍵是 flag_f080_名稱，snapshot 讀回來是名稱', async () => {
  const { adapter, grant, set } = setup();
  assert.deepEqual(await set('caravan_song_heard', true), OK);
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_caravan_song_heard: true });
  const snap = await grant.api.snapshot();
  assert.deepEqual(snap, { floor: 80, scene: 'town', flags: { caravan_song_heard: true }, persistent: true });
});

t('只能改本層的旗標；snapshot 看不到別層的旗標，而且是凍結的', async () => {
  const { save, adapter, grant, set } = setup();
  const other = save.forMount({ floor: 7, scene: 'x' });
  await other.api.request('flag.set', { name: 'seen', value: 'other' });
  await set('seen', 'mine');
  assert.deepEqual(stored(adapter).world_flags, { flag_f007_seen: 'other', flag_f080_seen: 'mine' });
  const snap = await grant.api.snapshot();
  assert.deepEqual(snap.flags, { seen: 'mine' });
  assert.deepEqual((await other.api.snapshot()).flags, { seen: 'other' });
  assert.equal(Object.isFrozen(snap), true);
});

t('不認得的請求名稱回 unsupported；樓層不能送 travel.commit', async () => {
  const { adapter, grant } = setup();
  for (const name of ['inventory.add', 'travel.commit']) {
    assert.deepEqual(await grant.api.request(name, { floor: 1, scene: 'x' }), { ok: false, status: 'unsupported' }, name);
  }
  assert.equal(adapter.written.length, 0);
});

t('物件內建的名稱也算不認得', async () => {
  const { adapter, grant } = setup();
  for (const name of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
    assert.deepEqual(await grant.api.request(name, {}), { ok: false, status: 'unsupported' }, name);
  }
  assert.equal(adapter.written.length, 0);
});

t('授權收回之後回 revoked，收回時還在排隊的請求也一樣', async () => {
  const { adapter, grant, set } = setup();
  let release;
  let entered;
  const hit = new Promise((r) => { entered = r; });
  adapter.beforeWrite = () => new Promise((r) => { release = r; entered(); });
  const running = set('a', 1);
  const queued = set('b', 2);
  await hit; // 第一筆已經卡在寫入
  grant.revoke();
  release();
  assert.deepEqual(await running, OK); // 已經在寫的那一筆照常完成
  assert.deepEqual(await queued, { ok: false, status: 'revoked' });
  assert.deepEqual(await set('c', 3), { ok: false, status: 'revoked' });
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_a: 1 });
});

t('請求照送出的順序執行', async () => {
  const { adapter, set } = setup();
  let delay = 3;
  adapter.beforeWrite = async () => {
    for (let i = delay; i > 0; i -= 1) await new Promise((r) => setImmediate(r)); // 越早送的寫得越慢
    delay -= 1;
  };
  await Promise.all([set('n', 1), set('n', 2), set('n', 3)]);
  assert.deepEqual(adapter.written.map((d) => d.world_flags.flag_f080_n), [1, 2, 3]);
  assert.equal(stored(adapter).world_flags.flag_f080_n, 3);
});

t('名稱不是字串也送不了 travel.commit', async () => {
  const { adapter, grant } = setup();
  const r = await grant.api.request(['travel.commit'], { floor: 100, scene: 'x', safePoint: 'y' });
  assert.deepEqual(r, { ok: false, status: 'unsupported' });
  assert.equal(adapter.map.has('main'), false);
});

// ── 值、快照和送出當下的內容 ──

t('旗標值是 NaN 或無限大：回 rejected，資料沒變', async () => {
  const { adapter, set } = setup();
  await set('n', 1);
  for (const value of [NaN, Infinity, -Infinity]) {
    const r = await set('n', value);
    assert.equal(r.status, 'rejected', String(value));
  }
  assert.equal(stored(adapter).world_flags.flag_f080_n, 1);
  assert.equal(adapter.written.length, 1);
});

t('旗標值是日期、陣列或函式：回 rejected', async () => {
  const { adapter, set } = setup();
  for (const value of [new Date(0), [1], () => 1]) {
    assert.equal((await set('n', value)).status, 'rejected', String(value));
  }
  assert.equal(adapter.written.length, 0);
});

t('snapshot 的 flags 也是凍結的，改不動也不影響存檔', async () => {
  const { adapter, grant, set } = setup();
  await set('seen', 'yes');
  const snap = await grant.api.snapshot();
  assert.equal(Object.isFrozen(snap.flags), true);
  assert.throws(() => { snap.flags.seen = 'no'; }, TypeError);
  assert.throws(() => { snap.flags.extra = 1; }, TypeError);
  assert.equal(stored(adapter).world_flags.flag_f080_seen, 'yes');
});

t('送出之後改 payload：寫進去的是送出當下的內容', async () => {
  const { adapter, grant } = setup();
  const payload = { name: 'a', value: 1 };
  const sent = grant.api.request('flag.set', payload);
  payload.name = 'b';
  payload.value = 2;
  assert.deepEqual(await sent, OK);
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_a: 1 });
});

t('payload 轉不成 JSON：回 rejected，不丟例外', async () => {
  const { adapter, grant } = setup();
  const loop = { name: 'a', value: 1 };
  loop.self = loop;
  const bad = [loop, { name: 'a', value: 1, big: 1n }, { name: 'a', value: 1, toJSON() { throw new Error('壞了'); } }];
  for (const payload of bad) {
    let sent;
    assert.doesNotThrow(() => { sent = grant.api.request('flag.set', payload); });
    const r = await sent;
    assert.equal(r.status, 'rejected');
    assert.equal(typeof r.reason, 'string');
  }
  assert.equal(adapter.written.length, 0);
});

// ── 旗標名稱的前綴和完整名稱 ──

t('旗標名稱帶本層的完整前綴：當成完整名稱，不再加一次；兩種寫法寫進去的一樣，讀回來都是短名稱', async () => {
  const { adapter, grant, set } = setup();
  assert.deepEqual(await set('flag_f080_door_used', true), OK);
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_door_used: true });
  assert.deepEqual((await grant.api.snapshot()).flags, { door_used: true });
  assert.deepEqual(await set('door_used', false), OK); // 短名稱寫同一個旗標
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_door_used: false });
  assert.deepEqual((await grant.api.snapshot()).flags, { door_used: false });
});

t('旗標名稱帶別層的前綴：回 rejected，原因寫明只能改本層，不寫', async () => {
  const { adapter, set } = setup();
  const r = await set('flag_f007_door_used', true);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.match(r.reason, /本層/);
  assert.equal(adapter.map.has('main'), false);
});

t('旗標名稱只有前綴、或前綴後面又是前綴：回 rejected', async () => {
  const { adapter, set } = setup();
  for (const name of ['flag_f080_', 'flag_f080_flag_f080_x', 'flag_f080_Door', 'flag_f080_a-b']) {
    assert.equal((await set(name, true)).status, 'rejected', name);
  }
  assert.equal(adapter.map.has('main'), false);
});

t('不是前綴的名稱照舊：flag_f08_x、flag_f0801_x 只是普通的短名稱', async () => {
  const { adapter, set } = setup();
  assert.deepEqual(await set('flag_f08_x', 1), OK);
  assert.deepEqual(await set('flag_f0801_x', 2), OK);
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_flag_f08_x: 1, flag_f080_flag_f0801_x: 2 });
});

t('snapshot 排在已經送出的請求後面：送出寫入後不等它就讀，讀到新值', async () => {
  const { adapter, grant, set } = setup();
  adapter.beforeWrite = async () => { for (let i = 0; i < 3; i += 1) await new Promise((r) => setImmediate(r)); };
  const sent = set('visited', true); // 不等
  const snap = await grant.api.snapshot();
  assert.deepEqual(snap.flags, { visited: true });
  assert.deepEqual(await sent, OK);
});

t('inventory、backupStatus 也排在已經送出的寫入後面', async () => {
  const { save, adapter } = setup();
  adapter.beforeWrite = async () => { for (let i = 0; i < 3; i += 1) await new Promise((r) => setImmediate(r)); };
  const granted = save.grantTestItems(80); // 不等
  const inv = await save.inventory(80);
  assert.equal(inv.col, 100);
  assert.equal(inv.status, 'ok');
  const again = save.grantTestItems(80); // 不等
  const backup = await save.backupStatus(80);
  assert.ok(backup.rev >= 2, `rev ${backup.rev}`);
  await Promise.all([granted, again]);
});

t('記警告的函式自己丟錯：請求照樣回結果，後面的請求不卡、不失敗', async () => {
  const adapter = hookedAdapter();
  const save = createSaveService({ adapter, handle: () => 'Tester', channel: null, log: { warn() { throw new Error('記錄壞了'); } } });
  opened.push(save);
  const grant = save.forMount({ floor: 80, scene: 'town' });
  const r = await grant.api.request('flag.set', { name: 'Bad Name', value: 1 }); // 被拒時要記警告
  assert.equal(r.status, 'rejected');
  save.onChange(() => { throw new Error('訂閱者壞了'); }); // 通知出錯也要記警告
  assert.deepEqual(await grant.api.request('flag.set', { name: 'ok', value: 1 }), OK);
  adapter.map.set('main', '{壞掉的存檔'); // 換層提交失敗也要記警告
  const failed = await save.commitTravel(80, 'town', 'gate');
  assert.equal(failed.ok, false);
  adapter.map.delete('main');
  assert.deepEqual(await grant.api.request('flag.set', { name: 'after', value: 2 }), OK);
  assert.deepEqual((await grant.api.snapshot()).flags, { after: 2 });
});

t('payload 不是一般物件：null、陣列、字串、數字回 rejected 並寫明；沒給照舊當成空物件', async () => {
  const { adapter, grant } = setup();
  for (const payload of [null, [], ['a'], 'x', 5, true]) {
    const r = await grant.api.request('flag.set', payload);
    assert.equal(r.status, 'rejected', String(payload));
    assert.match(r.reason, /一般物件/, String(payload));
  }
  const none = await grant.api.request('flag.set');
  assert.equal(none.status, 'rejected');
  assert.doesNotMatch(none.reason, /一般物件/); // 當成 {}，是名稱不合格
  assert.equal(adapter.map.has('main'), false);
});

t('內容裡有 Map、Set、Date、RegExp、函式、類別的實例：回 rejected，不寫；巢狀裡的也一樣', async () => {
  class Box { constructor() { this.x = 1; } }
  const { adapter, grant } = setup();
  const odd = [new Map(), new Set(), new Date(0), /x/, () => 1, new Box(), new Uint8Array(2), Symbol('s'), 1n, NaN, Infinity, undefined];
  for (const extra of odd) {
    for (const payload of [{ name: 'a', value: 1, extra }, { name: 'a', value: 1, extra: { deep: [1, { extra }] } }]) {
      const r = await grant.api.request('flag.set', payload);
      assert.equal(r.status, 'rejected', String(extra));
    }
  }
  assert.equal(adapter.map.has('main'), false);
});

t('內容是一般物件、陣列、字串、有限的數字、布林、null 組成的：照收，包括沒有原型的物件', async () => {
  const { adapter, grant } = setup();
  const bare = Object.create(null);
  bare.name = 'a';
  bare.value = 1;
  bare.extra = { list: [1, 'x', null, true, { k: -2.5 }], none: null };
  assert.deepEqual(await grant.api.request('flag.set', bare), OK);
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_a: 1 });
});

t('有 getter 的物件：每個 getter 只讀一次，讀到的值就是寫進去的值', async () => {
  const { adapter, grant } = setup();
  let nameReads = 0;
  let valueReads = 0;
  const payload = { get name() { nameReads += 1; return nameReads === 1 ? 'first' : 'later'; }, get value() { valueReads += 1; return valueReads; } };
  assert.deepEqual(await grant.api.request('flag.set', payload), OK);
  assert.equal(nameReads, 1);
  assert.equal(valueReads, 1);
  assert.deepEqual(stored(adapter).world_flags, { flag_f080_first: 1 });
});

// ── 通知名單、轉不成文字的錯誤 ──

t('通知中取消自己再重新訂閱：同一次變更只收到一次', async () => {
  const { save, set } = setup();
  let calls = 0;
  let off;
  const fn = () => {
    calls += 1;
    off();
    if (calls < 5) off = save.onChange(fn); // 有上限，免得壞掉的實作無限迴圈
  };
  off = save.onChange(fn);
  assert.deepEqual(await set('x', 1), OK);
  assert.equal(calls, 1);
});

const weirdValues = [
  ['沒有原型的物件', () => Object.create(null)],
  ['null', () => null],
  ['undefined', () => undefined],
  ['message 的 getter 會丟錯', () => ({ get message() { throw new Error('getter 壞了'); } })],
];

for (const [label, make] of weirdValues) {
  t(`request 的內容裡有 getter 丟出「${label}」：回 rejected，不同步丟錯，後面的請求照常`, async () => {
    const { adapter, grant, set } = setup();
    const payload = { name: 'a', get value() { throw make(); } };
    let sent;
    assert.doesNotThrow(() => { sent = grant.api.request('flag.set', payload); });
    const r = await sent;
    assert.equal(r.status, 'rejected');
    assert.equal(typeof r.reason, 'string');
    assert.ok(r.reason.length > 0);
    assert.equal(adapter.written.length, 0);
    assert.deepEqual(await set('b', 2), OK);
  });

  t(`儲存後端用「${label}」拒絕寫入：commitTravel 回 { ok: false }，下一筆合法請求照常成功`, async () => {
    const base = hookedAdapter();
    let fail = true;
    const adapter = {
      map: base.map,
      read: base.read,
      async update(fn, key) {
        if (fail) { fail = false; throw make(); }
        return base.update(fn, key);
      },
    };
    const { save, grant } = setup({ adapter });
    const r = await save.commitTravel(80, 'town', 'gate').catch((err) => ({ rejected: err }));
    assert.equal(r.rejected, undefined, 'commitTravel 不能拒絕');
    assert.equal(typeof r.ok, 'boolean');
    if (!r.ok) { assert.equal(typeof r.reason, 'string'); assert.ok(r.reason.length > 0); }
    const next = await grant.api.request('flag.set', { name: 'after', value: 1 });
    assert.equal(next.ok, true);
  });
}

// ── 後端換成共用存檔 ──

t('換層提交：current_floor 和全域的續玩位置都寫進去，樓層自己的世界資料原樣不動', async () => {
  const { save, adapter } = setup();
  // 先用共用存檔自己在 floor080_world 放一份資料
  const other = openSave({ floor: 80, adapter, legacy: null, mirror: false, dev: false });
  assert.equal((await other.patch((w) => w.setWorld({ quest: { step: 2 } }))).ok, true);
  other.close();
  assert.deepEqual(await save.commitTravel(80, 'town', 'gate'), { ok: true, persistent: true });
  const doc = stored(adapter);
  assert.equal(doc.progression.current_floor, 80);
  assert.deepEqual(doc.progression.resume, { floor: 80, scene: 'town', safe_point: 'gate' });
  assert.deepEqual(doc.floor080_world, { quest: { step: 2 } }, '主程式沒有寫樓層的世界資料');
  // 換到另一層：續玩位置只有一格，換成那一層的；兩層的世界資料都不是主程式寫的
  assert.deepEqual(await save.commitTravel(81, 'plaza', 'well'), { ok: true, persistent: true });
  const next = stored(adapter);
  assert.equal(next.progression.current_floor, 81);
  assert.deepEqual(next.progression.resume, { floor: 81, scene: 'plaza', safe_point: 'well' });
  assert.equal(next.floor081_world, undefined);
  assert.deepEqual(next.floor080_world, { quest: { step: 2 } });
});

t('換層提交失敗：回 ok:false 帶原因，後面排隊的請求照常跑', async () => {
  const { save, adapter, set } = setup();
  adapter.map.set('main', '{壞掉的存檔');
  const failed = save.commitTravel(80, 'arena', 'entrance');
  const r = await failed;
  assert.equal(r.ok, false);
  assert.equal(typeof r.reason, 'string');
  adapter.map.delete('main');
  assert.deepEqual(await set('after', 1), OK);
  assert.equal(stored(adapter).world_flags.flag_f080_after, 1);
});

t('兩個服務共用同一個 adapter：第一個寫的，第二個讀得到', async () => {
  const adapter = hookedAdapter();
  const a = setup({ adapter });
  const b = setup({ adapter });
  await a.set('seen', 'yes');
  assert.equal((await a.save.commitTravel(80, 'town', 'gate')).ok, true);
  assert.deepEqual((await b.grant.api.snapshot()).flags, { seen: 'yes' });
  assert.deepEqual((await b.save.inventory(80)).tabs.key, []);
});

t('開共用存檔的選項：不讀不寫舊鍵、不看網址的 dev、降級時記警告', async () => {
  const { adapter, calls, grant, save, set } = setup();
  await set('a', 1);
  await save.commitTravel(80, 'town', 'gate');
  await grant.api.snapshot();
  assert.equal(calls.length, 1, '同一層只開一次');
  const o = calls[0];
  assert.equal(o.floor, 80);
  // 交給共用存檔的是主程式包過的後端（儲存出問題時整個分頁一起改用同一份記憶體），不是傳進來的那一個；
  // 它讀寫的就是傳進來的後端，而且每一層拿到的是同一個
  assert.notEqual(o.adapter, adapter);
  assert.equal(await o.adapter.read('main'), adapter.map.get('main'));
  assert.equal(typeof o.adapter.update, 'function');
  assert.equal(o.handle, 'Tester');
  assert.equal(o.legacy, null);
  assert.equal(o.mirror, false);
  assert.equal(o.dev, false);
  assert.equal(o.fallback, 'memory');
  assert.equal(typeof o.onStorageIssue, 'function');
  await save.commitTravel(81, 'plaza', 'well');
  assert.deepEqual(calls.map((c) => c.floor), [80, 81]);
  assert.equal(calls[0].adapter, calls[1].adapter, '每一層共用同一個後端');
});

t('第一次建檔用 handle 的名字當角色名稱；handle 回傳 null 也能建檔', async () => {
  const a = setup();
  await a.set('x', 1);
  assert.equal(stored(a.adapter).player.handle, 'Tester');
  const b = setup({ handle: () => null });
  await b.set('x', 1);
  assert.equal(typeof stored(b.adapter).player.handle, 'string');
});

// 假的 indexedDB：只記下開的資料庫名稱，然後回報打不開
function fakeIndexedDB() {
  const names = [];
  return {
    names,
    open(name) {
      names.push(name);
      const r = {};
      setTimeout(() => { r.error = new Error('沒有 IndexedDB'); r.onerror?.(); }, 0);
      return r;
    },
  };
}

t('沒給 adapter：瀏覽器的資料庫名稱是 aincrad-shell-trial，打不開時降級並記警告', async () => {
  const indexedDB = fakeIndexedDB();
  const warns = [];
  const save = createSaveService({ log: { warn: (...a) => warns.push(a) }, indexedDB, channel: null, handle: () => 'Tester' });
  opened.push(save);
  assert.equal(save.persistent, true);
  const snap = await save.forMount({ floor: 80, scene: 'town' }).api.snapshot();
  assert.deepEqual(indexedDB.names, ['aincrad-shell-trial']);
  assert.equal(snap.status, 'unavailable');
  assert.deepEqual(snap.flags, {});
  assert.equal(snap.persistent, false);
  assert.equal(save.persistent, false);
  assert.ok(warns.length >= 1);
});

t('沒有 indexedDB：改用記憶體，照樣能讀寫，persistent 是 false', async () => {
  const save = createSaveService({ log: { warn() {} }, indexedDB: null, channel: null, handle: () => 'Tester' });
  opened.push(save);
  assert.equal(save.persistent, false);
  const grant = save.forMount({ floor: 80, scene: 'town' });
  assert.deepEqual(await grant.api.request('flag.set', { name: 'seen', value: true }), { ok: true, status: 'ok', persistent: false });
  assert.deepEqual((await grant.api.snapshot()).flags, { seen: true });
});

t('換層提交成功時帶 persistent：正常是 true；改用記憶體之後是 false', async () => {
  const { save } = setup();
  assert.deepEqual(await save.commitTravel(80, 'town', 'gate'), { ok: true, persistent: true });
  const volatileSave = createSaveService({ log: { warn() {} }, indexedDB: null, channel: null, handle: () => 'Tester' });
  opened.push(volatileSave);
  assert.deepEqual(await volatileSave.commitTravel(80, 'town', 'gate'), { ok: true, persistent: false });
});

t('別的分頁寫入（兩個服務接在同一個頻道上）：通知訂閱者 { name: external, floor: null }', async () => {
  const adapter = hookedAdapter();
  const bus = fakeBus();
  const a = setup({ adapter, channel: bus.make() });
  const b = setup({ adapter, channel: bus.make() });
  await b.grant.api.snapshot(); // 先開好這層的存檔，才聽得到廣播
  let got;
  const heard = new Promise((r) => { got = r; });
  b.save.onChange((e) => got(e));
  await a.set('seen', true);
  const timer = new Promise((_, rej) => setTimeout(() => rej(new Error('沒收到外部通知')), 3000).unref());
  assert.deepEqual(await Promise.race([heard, timer]), { name: 'external', floor: null });
});

t('自己寫入不會收到自己的 external 通知', async () => {
  const bus = fakeBus();
  const a = setup({ channel: bus.make() });
  const seen = [];
  a.save.onChange((e) => seen.push(e.name));
  await a.set('seen', true);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(seen, ['flag.set']);
});

// ── 通知頻道 ──

t('每一次 openSave 收到的選項都有 channel 這個鍵，傳 null 就是 null', async () => {
  const { save, calls, grant } = setup({ channel: null });
  await grant.api.snapshot();
  await save.commitTravel(81, 'plaza', 'well');
  assert.equal(calls.length, 2);
  for (const o of calls) {
    assert.equal('channel' in o, true, `樓層 ${o.floor} 的選項沒有 channel 鍵`);
    assert.equal(o.channel, null);
  }
});

t('傳進來的頻道：每一層都收到同一個（包過一層的）物件，它的收和關閉轉給傳進來的那一個，服務不會替它關', async () => {
  const bus = fakeBus();
  const mine = bus.make();
  const { save, calls, grant } = setup({ channel: mine });
  await grant.api.snapshot();
  await save.commitTravel(81, 'plaza', 'well');
  assert.equal(calls.length, 2);
  assert.ok(calls[0].channel);
  assert.equal(calls[0].channel, calls[1].channel);
  const handler = () => {};
  calls[0].channel.addEventListener('message', handler);
  assert.equal(mine.handlers.has(handler), true, '訂閱要掛在傳進來的頻道上');
  calls[0].channel.removeEventListener('message', handler);
  assert.equal(mine.handlers.has(handler), false);
  save.close();
  assert.equal(mine.closed, false);
  assert.equal(mine.handlers.size, 0, '訂閱要取消');
});

t('沒傳 channel、環境有 BroadcastChannel：只建立一次，名稱是 aincrad-shell-trial，每一層拿到同一個', async () => {
  await withBroadcastChannel(true, async (instances) => {
    const { save, calls, grant } = setup({ channel: OMIT });
    assert.equal(instances.length, 0, '用到才建立');
    await grant.api.snapshot();
    await save.commitTravel(81, 'plaza', 'well');
    assert.equal(instances.length, 1);
    assert.equal(instances[0].name, 'aincrad-shell-trial');
    assert.equal(calls.length, 2);
    for (const o of calls) { assert.equal('channel' in o, true); assert.equal(o.channel, calls[0].channel); assert.equal(o.channel.name, 'aincrad-shell-trial'); }
  });
});

t('沒傳 channel、環境沒有 BroadcastChannel：每一層收到 null，不出錯', async () => {
  await withBroadcastChannel(undefined, async () => {
    const { save, calls, grant, set } = setup({ channel: OMIT });
    assert.deepEqual(await set('seen', true), OK);
    await save.commitTravel(81, 'plaza', 'well');
    assert.deepEqual((await grant.api.snapshot()).flags, { seen: true });
    assert.equal(calls.length, 2);
    for (const o of calls) { assert.equal('channel' in o, true); assert.equal(o.channel, null); }
    assert.doesNotThrow(() => save.close());
  });
});

t('close()：關掉自己開的頻道，重複呼叫不出錯；之後沒有訂閱留在頻道上', async () => {
  await withBroadcastChannel(true, async (instances) => {
    const { save, grant } = setup({ channel: OMIT });
    await grant.api.snapshot();
    assert.equal(instances.length, 1);
    assert.equal(instances[0].name, 'aincrad-shell-trial');
    assert.equal(instances[0].closed, false);
    save.close();
    assert.equal(instances[0].closed, true);
    assert.doesNotThrow(() => save.close());
  });
});

t('close()：沒開過任何一層也不出錯，也不會去建立頻道', async () => {
  await withBroadcastChannel(true, async (instances) => {
    const { save } = setup({ channel: OMIT });
    assert.doesNotThrow(() => save.close());
    assert.equal(instances.length, 0);
  });
});

// ── 存檔狀態不能寫 ──

t('存檔是唯讀（版本太新）：request 回 rejected，snapshot 照回但帶 status 和空旗標', async () => {
  const { adapter, grant, set } = setup();
  const doc = createDefault(80, 'Tester');
  doc.schema_version = '2.0';
  doc.world_flags.flag_f080_seen = true;
  adapter.map.set('main', JSON.stringify(doc));
  const r = await set('x', 1);
  assert.equal(r.status, 'rejected');
  assert.match(r.detail, /^readonly/);
  assert.match(r.reason, /比較新的版本/);
  const snap = await grant.api.snapshot();
  assert.equal(snap.status, 'readonly');
  assert.deepEqual(snap.flags, {});
  assert.equal(adapter.map.get('main'), JSON.stringify(doc));
});

t('存檔壞掉：snapshot 帶 status unusable，flags 是空的', async () => {
  const { adapter, grant } = setup();
  adapter.map.set('main', '{壞掉的存檔');
  const snap = await grant.api.snapshot();
  assert.equal(snap.status, 'unusable');
  assert.deepEqual(snap.flags, {});
});

t('儲存裝置讀寫都出錯：snapshot 帶 status unavailable，persistent 變 false，記一筆警告', async () => {
  const broken = { async read() { throw new Error('讀不到'); }, async update() { throw new Error('寫不進'); } };
  const { save, grant, warns } = setup({ adapter: broken });
  assert.equal(save.persistent, true);
  const snap = await grant.api.snapshot();
  assert.equal(snap.status, 'unavailable');
  assert.deepEqual(snap.flags, {});
  assert.equal(save.persistent, false);
  assert.ok(warns.length >= 1);
});

t('儲存裝置寫不進去：共用存檔改存在記憶體繼續，換層提交和請求照樣成功，persistent 變 false', async () => {
  const broken = { async read() { throw new Error('讀不到'); }, async update() { throw new Error('寫不進'); } };
  const { save, grant, warns } = setup({ adapter: broken });
  assert.deepEqual(await save.commitTravel(80, 'town', 'gate'), { ok: true, persistent: false });
  assert.equal(save.persistent, false);
  assert.ok(warns.length >= 1);
  assert.deepEqual(await grant.api.request('flag.set', { name: 'seen', value: true }), { ok: true, status: 'ok', persistent: false });
  assert.deepEqual((await grant.api.snapshot()).flags, { seen: true });
});

// ── 只給主程式用的函式 ──

t('inventory、backupStatus、exportBackup、grantTestItems 不在樓層拿到的 api 上', () => {
  const { save, grant } = setup();
  for (const name of ['inventory', 'backupStatus', 'exportBackup', 'grantTestItems']) {
    assert.equal(typeof save[name], 'function', `主程式要有 ${name}`);
    assert.equal(name in grant.api, false, name);
  }
  assert.deepEqual(Object.keys(grant.api).sort(), ['request', 'snapshot']);
});

t('inventory：空存檔時每一類都是空的，col 是 0', async () => {
  const { save } = setup();
  const inv = await save.inventory(80);
  assert.equal(inv.status, 'empty');
  assert.equal(inv.col, 0);
  assert.deepEqual(inv.equipped, {});
  assert.deepEqual(inv.tabs, { equipment: [], consumable: [], material: [], uncategorized: [], key: [], crystals: {} });
});

t('grantTestItems：每一類的數量、col 和結晶都對', async () => {
  const { save } = setup();
  assert.deepEqual(await save.grantTestItems(80), OK);
  const inv = await save.inventory(80);
  assert.equal(inv.status, 'ok');
  assert.equal(inv.col, 100);
  assert.deepEqual(inv.tabs.equipment.map(({ item_id, qty, name_zh, durability }) => ({ item_id, qty, name_zh, durability })),
    [{ item_id: 'item-shell-test-sword', qty: 1, name_zh: '測試用單手劍', durability: 100 }]);
  assert.deepEqual(inv.tabs.consumable.map(({ item_id, qty }) => [item_id, qty]), [['item-shell-test-potion', 3]]);
  assert.deepEqual(inv.tabs.material.map(({ item_id, qty }) => [item_id, qty]), [['item-shell-test-ore', 5]]);
  assert.deepEqual(inv.tabs.uncategorized.map(({ item_id, qty, name_zh }) => [item_id, qty, name_zh]), [['item-shell-test-misc', 1, '測試用雜物']]);
  assert.deepEqual(inv.tabs.key.map(({ item_id, name_zh }) => [item_id, name_zh]), [['item-shell-test-key', '測試用通行證']]);
  assert.deepEqual(inv.tabs.crystals, { healing: 2, teleport: 1 });
});

t('grantTestItems：存檔不能寫時回 rejected', async () => {
  const { save, adapter } = setup();
  adapter.map.set('main', '{壞掉的存檔');
  const r = await save.grantTestItems(80);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'rejected');
  assert.match(r.detail, /^unusable/);
  assert.match(r.reason, /損壞/);
});

t('inventory 回傳的是副本：改它不影響存檔', async () => {
  const { save, adapter } = setup();
  await save.grantTestItems(80);
  const inv = await save.inventory(80);
  inv.tabs.equipment[0].qty = 99;
  inv.tabs.equipment.length = 0;
  inv.tabs.crystals.healing = 99;
  inv.tabs.key.length = 0;
  inv.equipped.main_hand = 'x';
  inv.col = 1;
  const again = await save.inventory(80);
  assert.equal(again.tabs.equipment[0].qty, 1);
  assert.equal(again.tabs.crystals.healing, 2);
  assert.equal(again.tabs.key.length, 1);
  assert.equal(again.col, 100);
  assert.equal(stored(adapter).inventory.crystals.healing, 2);
});

t('backupStatus：轉呼叫共用存檔，多帶 trial: true；exportBackup 下載備份並記下', async () => {
  const { save } = setup();
  await save.grantTestItems(80);
  const before = await save.backupStatus(80);
  assert.equal(before.trial, true);
  assert.equal(before.changed_since_export, true);
  assert.equal(before.persistent, true);
  assert.ok(before.rev >= 1);
  // exportFile 要用到 document；Node 沒有，換上最簡單的
  const clicks = [];
  const saved = globalThis.document;
  globalThis.document = { createElement: () => ({ click: () => clicks.push(1), remove() {} }), body: { appendChild() {} } };
  try {
    const exported = await save.exportBackup(80);
    assert.equal(exported.ok, true);
    assert.match(exported.filename, /\.sao\.json$/);
    assert.equal(exported.restorable, true);
    assert.equal(clicks.length, 1);
  } finally {
    if (saved === undefined) delete globalThis.document; else globalThis.document = saved;
  }
  const afterExport = await save.backupStatus(80);
  assert.equal(afterExport.trial, true);
  assert.equal(afterExport.changed_since_export, false);
});

// 底層那一份已經回報 persistent: false、服務還沒降級：結果不能被蓋回 true
function setupUnderlyingVolatile(patch) {
  const warns = [];
  const open = (o) => { const real = openSave(o); return new Proxy(real, { get: (target, key) => (key in patch ? patch[key](target) : target[key]) }); };
  const save = createSaveService({ adapter: hookedAdapter(), handle: () => 'Tester', open, channel: null, log: { warn: (...a) => warns.push(a) } });
  opened.push(save);
  return save;
}

t('backupStatus：底層回報 persistent: false 時，服務還沒降級也不蓋回 true', async () => {
  const save = setupUnderlyingVolatile({ backupStatus: (real) => async () => ({ ...(await real.backupStatus()), persistent: false }) });
  assert.equal(save.persistent, true, '服務自己還沒降級');
  const r = await save.backupStatus(80);
  assert.equal(r.persistent, false);
  assert.equal(r.trial, true);
});

t('backupStatus：底層沒有給 persistent 欄位時，照服務的', async () => {
  const save = setupUnderlyingVolatile({ backupStatus: () => async () => ({ rev: 1, changed_since_export: true }) });
  const r = await save.backupStatus(80);
  assert.equal(r.persistent, true);
  assert.equal(r.trial, true);
  assert.equal(r.rev, 1);
});

t('exportBackup：底層回報 persistent: false 時，成功的結果不蓋回 true', async () => {
  const save = setupUnderlyingVolatile({ exportFile: () => async () => ({ ok: true, filename: 'x.sao.json', bytes: 1, restorable: true, persistent: false }) });
  const r = await save.exportBackup(80);
  assert.equal(r.ok, true);
  assert.equal(r.persistent, false);
});

t('exportBackup：底層沒有給 persistent 欄位時照服務的；失敗的結果原樣回傳、不加欄位', async () => {
  const ok = setupUnderlyingVolatile({ exportFile: () => async () => ({ ok: true, filename: 'x.sao.json', bytes: 1, restorable: true }) });
  assert.equal((await ok.exportBackup(80)).persistent, true);
  const failed = { ok: false, status: 'unavailable' };
  const bad = setupUnderlyingVolatile({ exportFile: () => async () => failed });
  const r = await bad.exportBackup(80);
  assert.deepEqual(r, { ok: false, status: 'unavailable' });
  assert.equal('persistent' in r, false);
});

// ── 角色頁用的讀取：只給主程式用 ──

t('character 不在樓層拿到的 api 上，主程式要有', () => {
  const { save, grant } = setup();
  assert.equal(typeof save.character, 'function');
  assert.equal('character' in grant.api, false);
  assert.deepEqual(Object.keys(grant.api).sort(), ['request', 'snapshot']);
});

t('character：有存檔時 status 是 ok，doc 只帶 player 和 save_meta', async () => {
  const { save } = setup();
  await save.grantTestItems(80);
  const r = await save.character(80);
  assert.equal(r.status, 'ok');
  assert.deepEqual(Object.keys(r.doc).sort(), ['player', 'save_meta']);
  assert.equal(r.doc.player.col, 100);
  assert.equal(r.doc.player.handle, 'Tester');
  assert.equal(typeof r.doc.save_meta, 'object');
  assert.ok(!('inventory' in r.doc) && !('world_flags' in r.doc), '物品和旗標不交出去');
});

t('character：沒有存檔時 status 是 empty，doc 是 null', async () => {
  const { save } = setup();
  assert.deepEqual(await save.character(80), { status: 'empty', doc: null });
});

t('character：存檔壞掉回 unusable 和 null', async () => {
  const { save, adapter } = setup();
  adapter.map.set('main', '{壞掉的存檔');
  assert.deepEqual(await save.character(80), { status: 'unusable', doc: null });
});

t('character：讀取丟錯也不往外丟，回 unusable 和 null，記一筆警告', async () => {
  const warns = [];
  const open = () => ({ load: async () => { throw new Error('壞了'); }, onChange: () => () => {}, close() {} });
  const save = createSaveService({ adapter: hookedAdapter(), open, channel: null, log: { warn: (...a) => warns.push(a) } });
  opened.push(save);
  assert.deepEqual(await save.character(80), { status: 'unusable', doc: null });
  assert.equal(warns.length, 1);
  // 同步丟錯（load 本身就丟）也一樣
  const open2 = () => ({ load() { throw new Error('壞了'); }, onChange: () => () => {}, close() {} });
  const save2 = createSaveService({ adapter: hookedAdapter(), open: open2, channel: null });
  opened.push(save2);
  assert.deepEqual(await save2.character(80), { status: 'unusable', doc: null });
});

t('character 回傳的是副本：改它不影響存檔，也不影響下一次讀', async () => {
  const { save, adapter } = setup();
  await save.grantTestItems(80);
  const r = await save.character(80);
  r.doc.player.col = 1;
  r.doc.player.handle = 'x';
  r.doc.save_meta.extra = 1;
  delete r.doc.player.level;
  const again = await save.character(80);
  assert.equal(again.doc.player.col, 100);
  assert.equal(again.doc.player.handle, 'Tester');
  assert.ok(typeof again.doc.player.level === 'number');
  assert.ok(!('extra' in again.doc.save_meta));
  assert.equal(stored(adapter).player.col, 100);
});

t('character 排在已經送出的寫入後面，讀得到剛寫的', async () => {
  const { save, adapter } = setup();
  adapter.beforeWrite = async () => { for (let i = 0; i < 3; i += 1) await new Promise((r) => setImmediate(r)); };
  const granted = save.grantTestItems(80); // 不等
  const r = await save.character(80);
  assert.equal(r.status, 'ok');
  assert.equal(r.doc.player.col, 100);
  await granted;
});

// 換層只記位置，不該碰背包；主程式不認得的欄位（例如樓層自己加在物品上的外觀資料）要原樣留著
t('換層提交前後背包完全一樣，物品上不認得的欄位和最上層不認得的欄位都原樣保留', async () => {
  const adapter = memoryAdapter();
  const first = createSaveService({ adapter, channel: null, indexedDB: null });
  opened.push(first);
  await first.grantTestItems(80);
  await first.commitTravel(80, 'yard', 'yard-gate');
  first.close?.();
  const doc = JSON.parse(adapter.map.get('main'));
  assert.ok(doc.inventory.items.length > 0, '測試前提：背包裡要有物品');
  doc.inventory.items[0].appearance = { skin: 'test-skin', tint: '#abcdef' };
  doc.inventory.items[0].x_unknown = 42;
  doc.x_top_unknown = { keep: true };
  adapter.map.set('main', JSON.stringify(doc));
  const save = createSaveService({ adapter, channel: null, indexedDB: null });
  opened.push(save);
  const before = JSON.parse(adapter.map.get('main'));
  assert.deepEqual(await save.commitTravel(80, 'arena', 'entrance'), { ok: true, persistent: true });
  const after = JSON.parse(adapter.map.get('main'));
  assert.deepEqual(after.inventory, before.inventory, '換層不該改到背包');
  assert.deepEqual(after.inventory.items[0].appearance, { skin: 'test-skin', tint: '#abcdef' });
  assert.equal(after.inventory.items[0].x_unknown, 42);
  assert.deepEqual(after.x_top_unknown, { keep: true });
  assert.deepEqual(after.key_items, before.key_items);
  assert.deepEqual(after.player, before.player);
});
