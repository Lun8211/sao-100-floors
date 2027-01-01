// 開機讀存檔的等待：讀太久畫提示、繼續等；讀到了就收掉提示照結果走；讀取直接失敗當成沒有存檔。
// 執行：node --test docs/shared/shell/tests/boot-read-wait.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  readSavedForBoot, decideBootDestination, RESUME_READ_SLOW_MS, RESUME_READ_SLOW_TEXT, RESUME_READ_SLOW_BUTTON, TRIAL_DEFAULT_FLOOR,
} from '../boot-destination.js';
import { createSaveService } from '../services/save.js';
import { resolveDestination } from '../registry.js';
import { memoryAdapter, createDefault, openSave } from '../../aincrad-save/save.js';

const t = (name, fn) => test(name, { timeout: 5000 }, fn);
const opened = [];
after(() => { for (const s of opened) s.close?.(); });

// 可以手動觸發的假計時器
function fakeClock() {
  const timers = [];
  let next = 0;
  return {
    set(fn, ms) { const timer = { id: ++next, fn, ms, live: true }; timers.push(timer); return timer.id; },
    clear(id) { const timer = timers.find((x) => x.id === id); if (timer) timer.live = false; },
    fire() { for (const timer of timers.filter((x) => x.live)) { timer.live = false; timer.fn(); } },
    get live() { return timers.filter((x) => x.live).length; },
    get delays() { return timers.map((x) => x.ms); },
  };
}
const deferred = () => { let resolve; let reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const tick = () => new Promise((r) => setTimeout(r, 10));

// 假的畫面：記下畫了什麼提示、收掉幾次
function world(overrides = {}) {
  const w = {
    clock: fakeClock(), shown: [], hidden: 0, reloads: 0, warnings: [],
    showSlow: (text, actions, options) => { w.shown.push({ text, actions, options }); },
    hideSlow: () => { w.hidden += 1; },
    reload: () => { w.reloads += 1; },
    warn: (...a) => w.warnings.push(a.join(' ')),
    ...overrides,
  };
  w.run = (read, extra = {}) => readSavedForBoot({
    read, reload: w.reload, showSlow: w.showSlow, hideSlow: w.hideSlow, warn: w.warn,
    setTimer: (fn, ms) => w.clock.set(fn, ms), clearTimer: (id) => w.clock.clear(id), ...extra,
  });
  return w;
}
const pending = (p) => { let done = false; p.then(() => { done = true; }, () => { done = true; }); return tick().then(() => !done); };

t('門檻是具名常數 10000 毫秒；提示的文字和按鈕字也是具名常數', async () => {
  assert.equal(RESUME_READ_SLOW_MS, 10000);
  assert.equal(RESUME_READ_SLOW_TEXT, '讀取進度比平常久。可以再等一下，或重新載入頁面。');
  assert.equal(RESUME_READ_SLOW_BUTTON, '重新載入');
});

// ── 1. 讀取一直沒回應 ──

t('讀取一直沒回應：計時器設的是門檻；到了才畫提示（那句話、一顆重新載入、帶 busy）；之後一直等', async () => {
  const w = world();
  const gate = deferred();
  const run = w.run(() => gate.promise);
  assert.deepEqual(w.clock.delays, [RESUME_READ_SLOW_MS]);
  assert.deepEqual(w.shown, []);                     // 門檻之前什麼都沒畫
  w.clock.fire();
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0].text, RESUME_READ_SLOW_TEXT);
  assert.deepEqual(w.shown[0].actions.map(([label]) => label), [RESUME_READ_SLOW_BUTTON]);
  assert.deepEqual(w.shown[0].options, { busy: true });
  assert.equal(await pending(run), true);            // 一直等，沒有回結果
  assert.equal(w.hidden, 0);
  assert.equal(w.clock.live, 0);                     // 沒有別的計時器在轉（不會再畫第二次）
});

t('提示上的重新載入：按一下叫到重新載入一次', async () => {
  const w = world();
  w.run(() => new Promise(() => {}));
  w.clock.fire();
  w.shown[0].actions[0][1]();
  assert.equal(w.reloads, 1);
});

t('門檻可以從參數換掉', async () => {
  const w = world();
  w.run(() => new Promise(() => {}), { slowMs: 1234 });
  assert.deepEqual(w.clock.delays, [1234]);
});

t('卡住時從開機到提示：存檔完全沒有被寫，也不叫換層', async () => {
  const adapter = memoryAdapter();
  adapter.map.set('main', JSON.stringify(createDefault(43, 'KIRITO')));
  const before = JSON.stringify([...adapter.map.entries()].sort());
  let writes = 0;
  const counted = { map: adapter.map, read: adapter.read, async update(fn, key) { return adapter.update((raw) => { const out = fn(raw); if (out?.puts?.length || out?.deletes?.length) writes += 1; return out; }, key); } };
  const gate = deferred();
  const service = createSaveService({ log: { warn() {} }, channel: null, adapter: counted, open: (o) => { const real = openSave(o); return { ...real, load: async () => { await gate.promise; return real.load(); } }; } });
  opened.push(service);
  const w = world();
  const run = w.run(() => service.resumeInfo(TRIAL_DEFAULT_FLOOR));
  w.clock.fire();
  await tick();
  assert.equal(w.shown.length, 1);
  assert.equal(writes, 0);
  assert.equal(JSON.stringify([...adapter.map.entries()].sort()), before);
  gate.resolve();
  assert.deepEqual(await run, { saved: { floor: 43, resume: null }, failed: false });
  assert.equal(writes, 0);
  assert.equal(JSON.stringify([...adapter.map.entries()].sort()), before);
});

// ── 2. 過了提示才回應：收掉提示，照讀到的走（三種結果）──

const saved80yard = { floor: 80, resume: { floor: 80, scene: 'yard', safe_point: 'yard-gate' } };
for (const [name, value, expected] of [
  ['照存檔進場', saved80yard, { ok: true, floor: 80, scene: 'yard', from: 'save' }],
  ['存檔記的樓層沒接入', { floor: 12, resume: null }, { ok: false, reason: 'unregistered-floor', floor: 12, from: 'save' }],
  ['真的沒有存檔', null, { ok: true, floor: 80, scene: 'town', from: 'default' }],
]) {
  t(`過了提示才回應（${name}）：提示收掉一次，照讀到的結果走，舊的重新載入按鈕不做事，沒有殘留的計時器`, async () => {
    const w = world();
    const gate = deferred();
    const run = w.run(() => gate.promise);
    w.clock.fire();
    const oldButton = w.shown[0].actions[0][1];
    gate.resolve(value);
    const result = await run;
    assert.deepEqual(result, { saved: value, failed: false });
    assert.equal(w.hidden, 1);
    assert.deepEqual(decideBootDestination({ floorParam: null, sceneParam: null, saved: result.saved, resolve: resolveDestination }), expected);
    oldButton();
    assert.equal(w.reloads, 0);
    assert.equal(w.clock.live, 0);
    assert.deepEqual(w.warnings, []);
  });
}

// ── 3. 讀取直接失敗 ──

t('讀取直接失敗（被拒絕）：當成沒有存檔，記一筆警告，沒有提示，計時器清掉', async () => {
  const w = world();
  const result = await w.run(() => Promise.reject(new Error('讀爆了')));
  assert.deepEqual(result, { saved: null, failed: true });
  assert.equal(w.warnings.length, 1);
  assert.match(w.warnings[0], /讀爆了/);
  assert.deepEqual(w.shown, []);
  assert.equal(w.hidden, 0);
  assert.equal(w.clock.live, 0);
  assert.deepEqual(decideBootDestination({ floorParam: null, sceneParam: null, saved: result.saved, resolve: resolveDestination }), { ok: true, floor: 80, scene: 'town', from: 'default' });
});

t('讀取同步丟錯：一樣當成讀取失敗', async () => {
  const w = world();
  const result = await w.run(() => { throw new Error('同步丟錯'); });
  assert.deepEqual(result, { saved: null, failed: true });
  assert.equal(w.warnings.length, 1);
  assert.equal(w.clock.live, 0);
});

t('讀取失敗當成沒有存檔，嘗試進預設樓層時不能覆寫已存在的存檔', async () => {
  const adapter = memoryAdapter();
  adapter.map.set('main', JSON.stringify({ ...createDefault(43, 'KIRITO'), progression: { current_floor: 43, unlocked_floors: [1], cleared_bosses: [], resume: { floor: 43, scene: 'main', safe_point: 'main-gate' } } }));
  let opens = 0;
  const service = createSaveService({ log: { warn() {} }, channel: null, adapter, open: (o) => { opens += 1; if (opens === 1) throw new Error('第一次讀就壞了'); return openSave(o); } });
  opened.push(service);
  const w = world();
  const result = await w.run(() => service.resumeInfo(TRIAL_DEFAULT_FLOOR)); // 存檔服務自己接住讀取失敗、記警告、回 null
  assert.equal(result.saved, null);
  const dest = decideBootDestination({ floorParam: null, sceneParam: null, saved: result.saved, resolve: resolveDestination });
  assert.deepEqual(dest, { ok: true, floor: 80, scene: 'town', from: 'default' });
  const before = adapter.map.get('main');
  assert.equal((await service.commitTravel(dest.floor, dest.scene, 'gate')).ok, false);
  assert.equal(service.bootConflict, true);
  assert.equal(adapter.map.get('main'), before);
});

// ── 4. 門檻之前回來 ──

t('門檻之前回來：沒有提示，計時器清掉，結果照給', async () => {
  const w = world();
  const result = await w.run(async () => saved80yard);
  assert.deepEqual(result, { saved: saved80yard, failed: false });
  assert.deepEqual(w.shown, []);
  assert.equal(w.hidden, 0);
  assert.equal(w.clock.live, 0);
  w.clock.fire();                                     // 計時器已經清掉，再觸發也不會畫
  assert.deepEqual(w.shown, []);
});

// ── 5. 提示在的時候讀取才失敗 ──

t('提示在的時候讀取才失敗：收掉提示，當成沒有存檔，記一筆警告，舊的重新載入按鈕不做事', async () => {
  const w = world();
  const gate = deferred();
  const run = w.run(() => gate.promise);
  w.clock.fire();
  const oldButton = w.shown[0].actions[0][1];
  gate.reject(new Error('晚了才壞'));
  assert.deepEqual(await run, { saved: null, failed: true });
  assert.equal(w.hidden, 1);
  assert.equal(w.warnings.length, 1);
  oldButton();
  assert.equal(w.reloads, 0);
  assert.equal(w.clock.live, 0);
});

// ── 畫面函式出錯不能擋住開機 ──

t('畫提示或收提示的函式丟錯：記一筆警告，照樣等、照樣給結果', async () => {
  const w = world({ showSlow: () => { throw new Error('畫不出來'); }, hideSlow: () => { throw new Error('收不掉'); } });
  const gate = deferred();
  const run = w.run(() => gate.promise);
  w.clock.fire();
  gate.resolve(saved80yard);
  assert.deepEqual(await run, { saved: saved80yard, failed: false });
  assert.equal(w.warnings.length >= 1, true);
});

t('只回應一次：晚來的第二次結果不會讓提示收兩次', async () => {
  const w = world();
  const gate = deferred();
  const run = w.run(() => gate.promise);
  w.clock.fire();
  gate.resolve(null);
  await run;
  gate.resolve(saved80yard);
  await tick();
  assert.equal(w.hidden, 1);
});

t('計時器清掉之後才（因為已經排進去）觸發：不畫提示', async () => {
  let queued = null;
  const w = world();
  const result = await w.run(async () => saved80yard, { setTimer: (fn) => { queued = fn; return 1; }, clearTimer: () => {} });
  assert.deepEqual(result.saved, saved80yard);
  queued();
  assert.deepEqual(w.shown, []);
});

t('計時器的函式被叫兩次：提示只畫一次', async () => {
  let queued = null;
  const w = world();
  const gate = deferred();
  w.run(() => gate.promise, { setTimer: (fn) => { queued = fn; return 1; }, clearTimer: () => {} });
  queued();
  queued();
  assert.equal(w.shown.length, 1);
});

t('讀取回傳 undefined：當成沒有存檔（null）', async () => {
  assert.deepEqual(await world().run(async () => undefined), { saved: null, failed: false });
});

t('離頁取消等待，舊按鈕、已取出的計時器和晚到的拒絕都不能重畫', async () => {
  const gate = deferred();
  const w = world();
  const abort = new AbortController();
  let fire;
  const run = w.run(() => gate.promise, { signal: abort.signal, setTimer: (fn) => { fire = fn; return 1; } });
  fire();
  const press = w.shown[0].actions[0][1];
  abort.abort();
  press();
  fire();
  assert.equal((await run).cancelled, true);
  gate.reject(new Error('離頁後才拒絕'));
  await tick();
  assert.equal(w.shown.length, 1);
  assert.equal(w.hidden, 1);
  assert.equal(w.reloads, 0);
  assert.deepEqual(w.warnings, []);
});

t('門檻之前關頁要清計時器，取消後不再讀，留在快取的頁面由呼叫端保留', async () => {
  const w = world();
  const abort = new AbortController();
  const run = w.run(() => new Promise(() => {}), { signal: abort.signal });
  abort.abort();
  assert.equal(w.clock.live, 0);
  assert.equal((await run).cancelled, true);
  let reads = 0;
  const next = await w.run(() => { reads += 1; }, { signal: abort.signal });
  assert.equal(next.cancelled, true);
  assert.equal(reads, 0);
  assert.equal(w.shown.length, 0);
});

t('開機到提交之間另頁換檔，後到的進場和重試都不能覆蓋新位置', async () => {
  for (const empty of [true, false]) {
    const adapter = memoryAdapter();
    const service = createSaveService({ adapter, channel: null });
    opened.push(service);
    if (!empty) await service.commitTravel(80, 'yard', 'yard-gate');
    await service.resumeInfo(TRIAL_DEFAULT_FLOOR);
    const other = openSave({ floor: 80, adapter, channel: null, legacy: null, mirror: false, dev: false });
    opened.push(other);
    assert.equal((await other.replace(JSON.stringify(createDefault(12)), { confirmed: true })).ok, true);
    const before = [...adapter.map.entries()];
    for (let k = 0; k < 2; k++) {
      assert.equal((await service.commitTravel(80, 'town', 'gate')).ok, false);
      assert.equal(service.bootConflict, true);
      assert.deepEqual([...adapter.map.entries()], before);
    }
  }
});

t('空檔第一次進場、之後正常換層都能寫', async () => {
  const service = createSaveService({ adapter: memoryAdapter(), channel: null });
  opened.push(service);
  assert.equal(await service.resumeInfo(TRIAL_DEFAULT_FLOOR), null);
  assert.equal((await service.commitTravel(80, 'town', 'gate')).ok, true);
  assert.equal((await service.commitTravel(80, 'yard', 'yard-gate')).ok, true);
  assert.equal(service.bootConflict, false);
  assert.equal((await service.resumeInfo(TRIAL_DEFAULT_FLOOR)).resume.scene, 'yard');
});
