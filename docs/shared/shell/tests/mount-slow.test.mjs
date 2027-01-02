// 場景載入太久的提示：load() 和 mount() 合計超過門檻，畫面蓋上一句話和按鈕。這是提示不是放棄：mount() 回來就收掉，照常往下走。
// 門檻、提示的字都是 travel.js 匯出的具名常數，測試只比對常數，不抄字；門檻也可以用 mountSlowMs 換掉。
// 存檔用真的共用存檔模組接記憶體後端；計時器、時鐘都是假的，由測試決定先後。不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/mount-slow.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as travelModule from '../travel.js';
import { createTravelController } from '../travel.js';
import { createScope } from '../scope.js';
import { createSaveService } from '../services/save.js';
import { memoryAdapter } from '../../aincrad-save/save.js';

const OPTS = { timeout: 3000 };
const TICK = 250;
const HALT_TICK = 13; // 卸載期限：第 12 拍累計到、第 13 拍才判
const SLOW_MS = travelModule.MOUNT_SLOW_MS;
const SLOW_TEXT = travelModule.MOUNT_SLOW_TEXT;

const flush = () => new Promise((r) => setImmediate(r));
const never = () => new Promise(() => {});

function gate() {
  let open;
  let arrive;
  const opened = new Promise((r) => { open = r; });
  const entered = new Promise((r) => { arrive = r; });
  return { entered, open: () => open(), pass: async () => { arrive(); await opened; } };
}

// 假的計時器：只有手動觸發才會到。fire(ms) 觸發等待時間是 ms 的全部；fireNth(ms, n) 只觸發其中第 n 個
function fakeTimers() {
  const t = { list: [], next: 1 };
  t.setTimer = (fn, ms) => { const id = t.next++; t.list.push({ id, fn, ms }); return id; };
  t.clearTimer = (id) => { t.list = t.list.filter((x) => x.id !== id); };
  t.fire = (ms) => {
    const due = t.list.filter((x) => x.ms === ms);
    t.list = t.list.filter((x) => x.ms !== ms);
    for (const x of due) x.fn();
  };
  t.fireNth = (ms, n) => {
    const due = t.list.filter((x) => x.ms === ms)[n];
    t.list = t.list.filter((x) => x !== due);
    due?.fn();
  };
  t.ticksPending = () => t.list.filter((x) => x.ms === TICK).length;
  return t;
}

const services = [];
after(() => { for (const s of services) s.close(); });

// 一個第 80 層，場景自己登記：add(id, { onLoad, onMount, unmount })；onLoad、onMount 每次載入、掛載都會叫，可以用閘門卡住
function makeWorld({ controllerOptions = {} } = {}) {
  const backend = memoryAdapter();
  const timers = fakeTimers();
  const clock = { t: 0 };
  const log = { info() {}, warn(...args) { this.warns.push(args.join(' ')); }, error() {}, timings: [], warns: [] };
  // 寫安全點可以卡住：hold.commit 是閘門，hold.fail 為真時放行之後寫入被拒
  const hold = { commit: null, fail: false };
  const flags = { reject: false }; // 為真時第 80 層的描述檔檢查也不合格
  const defers = []; // services.travel.request 排好的換層，由測試決定什麼時候送
  const adapter = {
    map: backend.map,
    read: backend.read,
    async update(fn, key = 'main') {
      const out = fn(backend.map.get(key) ?? null);
      if (hold.commit && out?.puts?.some(([k]) => k === 'main')) {
        await hold.commit.pass();
        if (hold.fail) return { ok: false, status: 'rejected', reason: '寫入被拒' };
      }
      for (const [k, v] of out?.puts || []) backend.map.set(k, v);
      return out?.result;
    },
  };
  const save = createSaveService({ adapter, handle: () => 'Tester', log });
  services.push(save);
  const input = { owner: 'boot', setOwner(next) { this.owner = next; }, bindCanvas: () => () => {}, attachDocument: () => () => {} };
  // ui.log 照順序記下和過場畫面有關的呼叫：splash、hide、clear、error
  const ui = {
    errors: [], toasts: [], log: [],
    toast(text) { this.toasts.push(text); },
    // errorShown：有按鈕的畫面現在在畫面上（和真的介面一樣：過場、收起、清掉錯誤都會讓它變假）
    errorShown: false,
    splash(text) { this.log.push(`splash:${text}`); this.errorShown = false; },
    hideSplash() { this.log.push('hide'); this.errorShown = false; },
    clearError() { this.log.push('clear'); this.errorShown = false; },
    closeMenu() {},
    // onError：測試給的一個函式，下一次 ui.error() 記錄完按鈕之後、回來之前同步執行一次（模擬畫面一出來，焦點移動、輸入框失焦等同步回呼）；它丟的錯就是 ui.error() 丟的錯
    onError: null,
    error(text, actions, options) {
      this.log.push(`error:${text}`);
      this.errors.push({ text, actions, options, owner: input.owner });
      const hook = this.onError;
      this.onError = null;
      // 內容畫完就算在畫面上：hook 是畫面一出來、焦點移動時同步執行的回呼；它丟錯的話，沒有畫好的畫面不算在畫面上
      this.errorShown = true;
      try { hook?.(text); } catch (err) { this.errorShown = false; throw err; }
    },
  };
  const env = {
    urls: [], opened: [], reloads: [], titles: [],
    setUrl(floor, scene) { this.urls.push(`${floor}/${scene}`); },
    setTitle(text) { this.titles.push(text); },
    createSlot: () => ({ remove() {} }),
    openUrl(url) { this.opened.push(url); },
    reload(target) { this.reloads.push(target); },
    now: () => clock.t,
    sleep: () => never(),
  };
  const stats = {};
  const probes = {};
  const scenes = {};
  const add = (id, { onLoad, onMount, unmount, titleGetter } = {}) => {
    const s = { loads: 0, mounts: 0, unmounts: 0 };
    stats[id] = s;
    probes[id] = { services: null, context: null };
    scenes[id] = {
      title: id,
      safe_point: id,
      load: async () => {
        s.loads += 1;
        await onLoad?.(s.loads);
        return {
          async mount(slot, svc, context) {
            s.mounts += 1;
            probes[id].services = svc;
            probes[id].context = context;
            await onMount?.(svc, context, s.mounts);
            return {
              focus() {},
              unmount() { s.unmounts += 1; return unmount ? unmount(context) : context.scope.close(); },
            };
          },
        };
      },
    };
    if (titleGetter) Object.defineProperty(scenes[id], 'title', { get: titleGetter, enumerable: true }); // 每次讀都叫 getter（不能用展開，展開只讀一次）
  };
  const badScenes = { town: { title: 'bad', safe_point: 'bad', load: async () => { throw new Error('描述檔不合格的層不該被載入'); } } };
  const FLOORS = { 80: { floor: 80, title: '測試層', entry: 'town', scenes }, 81: { floor: 81, title: '不合格的層', entry: 'town', bad: true, scenes: badScenes } };
  const resolveDestination = (floor, sceneId) => {
    const def = FLOORS[floor];
    if (!def) return null;
    if (sceneId === undefined || sceneId === null) return { floor: Number(floor), scene: def.entry };
    return Object.hasOwn(def.scenes, sceneId) ? { floor: Number(floor), scene: sceneId } : null;
  };
  const controller = createTravelController({
    host: { append() {} },
    ui, input, save, log, env, createScope,
    frame: { onFrame: () => () => {} }, settings: { get() {}, set() {}, onChange: () => () => {} }, session: {},
    registry: { FLOORS, resolveDestination },
    checkFloorEntry: (def) => (def.bad || flags.reject ? { ok: false, code: 'descriptor-invalid', detail: 'x', message: REJECT_TEXT } : { ok: true }),
    legacyUrlFor: (floor) => `legacy/${floor}`,
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
    deferRequest: (fn) => { defers.push(fn); },
    ...controllerOptions,
  });
  const where = () => controller.current && `${controller.current.floor}/${controller.current.scene}`;
  const runDefers = async () => { for (const fn of defers.splice(0)) fn(); await flush(); };
  return { controller, ui, env, log, input, hold, flags, stats, probes, timers, clock, add, where, runDefers };
}

// 走 n 拍卸載期限的節拍
async function ticks(w, n = 1) {
  for (let i = 0; i < n; i++) { w.clock.t += TICK; w.timers.fire(TICK); await flush(); }
}
const slowTimers = (w, ms = SLOW_MS) => w.timers.list.filter((x) => x.ms === ms);
const lastScreen = (w) => w.ui.errors.at(-1);
const pressOf = (screen, label) => screen.actions.find(([l]) => l === label)?.[1];
const labelsOf = (screen) => screen.actions.map(([l]) => l);
const SPLASH_TOWN = '前往 80F town…';
const REJECT_TEXT = '描述檔不合格（測試用）';

// 場景在 load() 或 mount() 裡等閘門：回傳兩個閘門
function slowScene(w, id, { load = false, mount = true, first = true } = {}) {
  const gl = gate();
  const gm = gate();
  w.add(id, {
    onLoad: (n) => (load && (!first || n === 1) ? gl.pass() : undefined),
    onMount: (svc, ctx, n) => (mount && (!first || n === 1) ? gm.pass() : undefined),
  });
  return { gl, gm };
}

// ══ 一、常數 ══

test('門檻和提示的字是具名常數：門檻大於 8 秒；預設的世界用的就是這個門檻，換掉用 mountSlowMs', OPTS, async () => {
  assert.equal(typeof travelModule.MOUNT_SLOW_MS, 'number');
  assert.ok(travelModule.MOUNT_SLOW_MS > 8000, '量到的最慢一次約 7.8 秒，門檻要比它大');
  assert.equal(typeof travelModule.MOUNT_SLOW_TEXT, 'string');
  assert.ok(travelModule.MOUNT_SLOW_TEXT.length > 0);
  // 定案的那一句，逐字（其他測試都比對常數）
  assert.equal(travelModule.MOUNT_SLOW_TEXT, '這個場景載入得比平常久。可以再等一下，也可以改按下面的按鈕。');
  assert.equal(travelModule.MOUNT_SLOW_MS, 15000);
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  assert.equal(slowTimers(w).length, 1, '預設用的是 MOUNT_SLOW_MS');
  gm.open();
  await p;
});

test('門檻可以從 deps 換掉：mountSlowMs 5000，計時器就是 5000，提示照樣出現', OPTS, async () => {
  const w = makeWorld({ controllerOptions: { mountSlowMs: 5000 } });
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  assert.equal(slowTimers(w, 5000).length, 1);
  assert.equal(slowTimers(w).length, 0, '預設的門檻沒有另外排');
  w.timers.fire(5000);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  gm.open();
  await p;
});

// ══ 二、沒超過門檻：沒有提示、沒有多出來的畫面變化，計時器清掉 ══

test('從 load() 開始就排了一個計時器，load() 回來之後沒有另外再排；成功之後計時器清掉，過場畫面的呼叫和以前一樣', OPTS, async () => {
  const w = makeWorld();
  const { gl, gm } = slowScene(w, 'town', { load: true });
  const p = w.controller.travel(80, 'town');
  await gl.entered;
  assert.equal(slowTimers(w).length, 1, 'load() 還沒回來就已經在算了');
  const id = slowTimers(w)[0].id;
  gl.open();
  await gm.entered;
  assert.deepEqual(slowTimers(w).map((x) => x.id), [id], 'load() 和 mount() 合在一起算，不是各算各的');
  gm.open();
  assert.equal(await p, true);
  assert.equal(slowTimers(w).length, 0, 'mount() 回來就清掉');
  assert.equal(w.ui.errors.length, 0);
  assert.deepEqual(w.ui.log, ['clear', `splash:${SPLASH_TOWN}`, 'hide'], '沒有多出來的畫面變化');
});

test('掛載失敗：計時器清掉，出來的是原本的載入失敗畫面，沒有多出別的畫面', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { onMount: async () => { assert.equal(slowTimers(w).length, 1); throw new Error('掛不起來'); } });
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(slowTimers(w).length, 0);
  assert.equal(w.ui.errors.length, 1);
  assert.match(lastScreen(w).text, /載入失敗：掛不起來/);
});

test('load() 丟錯：計時器清掉，出來的是原本的載入失敗畫面', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { onLoad: async () => { assert.equal(slowTimers(w).length, 1); throw new Error('下載失敗'); } });
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(slowTimers(w).length, 0);
  assert.equal(w.ui.errors.length, 1);
  assert.match(lastScreen(w).text, /載入失敗：下載失敗/);
});

test('被取代：舊的那一趟的計時器清掉，只剩新的那一趟的，沒有提示', OPTS, async () => {
  const w = makeWorld();
  const a = slowScene(w, 'town');
  const b = slowScene(w, 'arena');
  const toTown = w.controller.travel(80, 'town');
  await a.gm.entered;
  assert.equal(slowTimers(w).length, 1);
  const toArena = w.controller.travel(80, 'arena');
  await b.gm.entered;
  assert.equal(slowTimers(w).length, 1, '只剩新的那一趟的');
  w.timers.fire(SLOW_MS);
  assert.equal(lastScreen(w)?.text, SLOW_TEXT, '新的那一趟的提示照常出現');
  a.gm.open();
  assert.equal(await toTown, false);
  b.gm.open();
  assert.equal(await toArena, true);
  assert.equal(slowTimers(w).length, 0);
  assert.equal(w.ui.errors.length, 1, '舊的那一趟沒有自己的提示');
});

test('這一頁停下來：還在算的計時器清掉，沒有提示', OPTS, async () => {
  const w = makeWorld();
  const lateGate = gate();
  w.add('first', { onMount: () => lateGate.pass(), unmount: never });
  const b = slowScene(w, 'town');
  void w.controller.travel(80, 'first'); // 先掛著
  await lateGate.entered;
  const toTown = w.controller.travel(80, 'town'); // 取代它；town 的掛載在等
  await b.gm.entered;
  assert.equal(slowTimers(w).length, 1);
  lateGate.open(); // 第一個場景晚回來：補卸載，而且卸載一直不完成
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(await toTown, false, '這一頁停下來，等著的換層結束');
  assert.equal(slowTimers(w).length, 0, '停下來之後不該還有載入太久的計時器');
  assert.ok(!w.ui.errors.some((e) => e.text === SLOW_TEXT), '沒有出現載入太久的提示');
  assert.equal(w.controller.lastTravel.status, 'halted');
});

test('主程式關閉（dispose）：還沒觸發的計時器清掉', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  assert.equal(slowTimers(w).length, 1);
  w.controller.dispose();
  assert.equal(slowTimers(w).length, 0);
  gm.open();
  await p;
});

// ══ 三、超過門檻：出現那句話和按鈕 ══

test('mount() 卡住、超過門檻：蓋上那一句話，沒有上一個場景時只有「重試」和「開原本的單層網址」', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  assert.equal(w.ui.errors.length, 0);
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, 1);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  assert.deepEqual(labelsOf(lastScreen(w)), ['重試', '開原本的單層網址']);
  assert.equal(lastScreen(w).owner, 'travel', '蓋著提示的時候，操作權在主程式手上');
  gm.open();
  await p;
});

test('load() 卡住、超過門檻：照樣出現那句話和按鈕', OPTS, async () => {
  const w = makeWorld();
  const { gl } = slowScene(w, 'town', { load: true, mount: false });
  const p = w.controller.travel(80, 'town');
  await gl.entered;
  w.timers.fire(SLOW_MS);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  assert.deepEqual([...labelsOf(lastScreen(w))].sort(), ['重試', '開原本的單層網址'].sort());
  gl.open();
  assert.equal(await p, true, 'load() 回來照常往下走');
});

test('load() 用掉一部分、mount() 再用掉剩下的：load() 回來時還沒有提示，合計超過才出現', OPTS, async () => {
  const w = makeWorld();
  const { gl, gm } = slowScene(w, 'town', { load: true });
  const p = w.controller.travel(80, 'town');
  await gl.entered;
  gl.open();
  await gm.entered;
  assert.equal(w.ui.errors.length, 0, 'load() 回來了，還沒到門檻：沒有提示');
  assert.equal(slowTimers(w).length, 1);
  w.timers.fire(SLOW_MS);
  assert.equal(lastScreen(w).text, SLOW_TEXT, '合計超過門檻：出現');
  gm.open();
  assert.equal(await p, true);
});

test('有上一個成功的場景、而且不是同一個：多一顆「回到上一個場景」；是同一個就不給', OPTS, async () => {
  const w = makeWorld();
  w.add('arena');
  const { gm } = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  assert.deepEqual(labelsOf(lastScreen(w)), ['重試', '回到上一個場景', '開原本的單層網址'], '字和順序');
  gm.open();
  await p;
  // 現在最後成功的是 town；再去 town（一樣慢的那種）：上一個就是自己，不給
  const w2 = makeWorld();
  const g2 = gate();
  w2.add('town', { onMount: (svc, ctx, n) => (n === 2 ? g2.pass() : undefined) });
  assert.equal(await w2.controller.travel(80, 'town'), true);
  const p2 = w2.controller.travel(80, 'town');
  await g2.entered;
  w2.timers.fire(SLOW_MS);
  assert.deepEqual([...labelsOf(lastScreen(w2))].sort(), ['重試', '開原本的單層網址'].sort());
  g2.open();
  await p2;
});

test('繼續等、mount() 回來：提示收掉、過場文字放回去、照常進場', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.log.at(-1), `error:${SLOW_TEXT}`);
  gm.open();
  assert.equal(await p, true);
  assert.deepEqual(w.ui.log, ['clear', `splash:${SPLASH_TOWN}`, `error:${SLOW_TEXT}`, 'clear', `splash:${SPLASH_TOWN}`, 'hide']);
  assert.equal(w.where(), '80/town');
  assert.equal(w.input.owner, 'scene', '操作權交給場景');
  assert.equal(w.env.urls.at(-1), '80/town');
  assert.equal(w.controller.lastTravel.status, 'ok');
});

test('提示在的時候 mount() 回來才失敗：提示收掉，接著是原本的載入失敗畫面', OPTS, async () => {
  const w = makeWorld();
  const g = gate();
  w.add('town', { onMount: async () => { await g.pass(); throw new Error('最後還是沒掛成'); } });
  const p = w.controller.travel(80, 'town');
  await g.entered;
  w.timers.fire(SLOW_MS);
  g.open();
  assert.equal(await p, false);
  assert.match(lastScreen(w).text, /載入失敗：最後還是沒掛成/);
  assert.equal(w.ui.errors.length, 2);
  assert.equal(slowTimers(w).length, 0);
});

test('提示在畫面上的時候 load() 才丟錯：提示收掉、過場文字放回去，接著是原本的載入失敗畫面', OPTS, async () => {
  const w = makeWorld();
  const g = gate();
  w.add('town', { onLoad: async () => { await g.pass(); throw new Error('下載失敗'); } });
  const p = w.controller.travel(80, 'town');
  await g.entered;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.log.at(-1), `error:${SLOW_TEXT}`);
  g.open();
  assert.equal(await p, false);
  assert.deepEqual(w.ui.log.slice(0, 5), ['clear', `splash:${SPLASH_TOWN}`, `error:${SLOW_TEXT}`, 'clear', `splash:${SPLASH_TOWN}`]);
  assert.match(w.ui.log.at(-1), /^error:載入失敗：下載失敗/);
  assert.equal(w.timers.list.length, 0);
});

// ══ 四、三顆按鈕 ══

test('「重試」：就是一般的換層要求；還卡著的那一趟被取代，之後回來的實例補卸載一次', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const first = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  const retry = pressOf(lastScreen(w), '重試');
  const second = retry();
  assert.equal(await second, true);
  assert.equal(w.where(), '80/town');
  assert.equal(w.stats.town.mounts, 2);
  gm.open();
  assert.equal(await first, false, '舊的那一趟被取代');
  assert.equal(w.stats.town.unmounts, 1, '晚回來的實例補卸載一次');
  assert.equal(w.where(), '80/town');
});

test('「回到上一個場景」：去上一個成功的場景；還卡著的那一趟被取代', OPTS, async () => {
  const w = makeWorld();
  w.add('arena');
  const { gm } = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const first = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  assert.equal(await pressOf(lastScreen(w), '回到上一個場景')(), true);
  assert.equal(w.where(), '80/arena');
  gm.open();
  assert.equal(await first, false);
  assert.equal(w.stats.town.unmounts, 1);
  assert.equal(w.where(), '80/arena');
});

test('「開原本的單層網址」：交給環境開那一層原本的網址，不換層', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  pressOf(lastScreen(w), '開原本的單層網址')();
  assert.deepEqual(w.env.opened, ['legacy/80']);
  assert.equal(w.stats.town.mounts, 1);
  gm.open();
  await p;
});

test('提示收掉之後，舊的那三顆按鈕再被呼叫不做事', OPTS, async () => {
  const w = makeWorld();
  w.add('arena');
  const { gm } = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  const screen = lastScreen(w);
  gm.open();
  assert.equal(await p, true);
  const before = { opened: w.env.opened.length, mounts: { ...w.stats }, errors: w.ui.errors.length, log: w.ui.log.length, where: w.where(), urls: w.env.urls.length };
  for (const label of ['重試', '回到上一個場景', '開原本的單層網址']) {
    assert.ok(pressOf(screen, label), `提示上有「${label}」`);
    await pressOf(screen, label)();
  }
  await flush();
  assert.equal(w.env.opened.length, before.opened, '沒有離開頁面');
  assert.equal(w.stats.town.mounts, before.mounts.town.mounts, '沒有重新掛載');
  assert.equal(w.stats.arena.mounts, before.mounts.arena.mounts, '沒有回到上一個場景');
  assert.equal(w.where(), before.where);
  assert.equal(w.ui.errors.length, before.errors);
  assert.equal(w.ui.log.length, before.log, '畫面沒有任何變化');
  assert.equal(w.env.urls.length, before.urls);
});

// ══ 五、場景自己在掛載期間呼叫 ui.splash() ══

test('提示在畫面上的時候場景呼叫 ui.splash()：不蓋掉、不收掉提示；提示收掉之後放回去的是場景最後設的那一句', OPTS, async () => {
  const w = makeWorld();
  const g = gate();
  const g2 = gate();
  let sceneUi;
  w.add('town', { onMount: async (svc) => { sceneUi = svc.ui; svc.ui.splash('載入地圖…'); await g.pass(); svc.ui.splash('蓋房子…'); await g2.pass(); } });
  const p = w.controller.travel(80, 'town');
  await g.entered;
  assert.equal(w.ui.log.at(-1), 'splash:載入地圖…', '提示還沒出現的時候，場景的過場文字照常顯示');
  w.timers.fire(SLOW_MS);
  const shown = w.ui.log.length;
  g.open();
  await g2.entered;
  assert.equal(w.ui.log.length, shown, '提示在的時候，場景的 ui.splash() 沒有動到畫面，也沒有收掉提示');
  assert.equal(w.ui.log.at(-1), `error:${SLOW_TEXT}`);
  g2.open();
  assert.equal(await p, true);
  assert.deepEqual(w.ui.log.slice(shown), ['clear', 'splash:蓋房子…', 'hide'], '放回去的是場景最後設的那一句');
  assert.equal(typeof sceneUi.splash, 'function');
});

test('場景沒有自己設過過場文字：提示收掉之後放回去的是原本的「前往…」', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  gm.open();
  await p;
  const clearAt = w.ui.log.lastIndexOf('clear');
  assert.equal(w.ui.log[clearAt + 1], `splash:${SPLASH_TOWN}`);
});

// ══ 六、被取代的那一趟、兩趟都超過門檻 ══

test('被取代的那一趟：提示收掉、舊按鈕不做事；新的那一趟超過門檻有自己的提示；舊的那一趟晚回來不動新的提示', OPTS, async () => {
  const w = makeWorld();
  const a = slowScene(w, 'town');
  const b = slowScene(w, 'arena');
  const toTown = w.controller.travel(80, 'town');
  await a.gm.entered;
  w.timers.fire(SLOW_MS); // 第一趟的提示
  const oldScreen = lastScreen(w);
  const toArena = w.controller.travel(80, 'arena'); // 取代它
  await b.gm.entered;
  assert.equal(slowTimers(w).length, 1, '只剩第二趟的計時器');
  const errorsBefore = w.ui.errors.length;
  pressOf(oldScreen, '重試')();
  pressOf(oldScreen, '開原本的單層網址')();
  await flush();
  assert.equal(w.env.opened.length, 0, '第一趟的舊按鈕不做事');
  assert.equal(w.stats.town.mounts, 1, '第一趟的「重試」沒有重新掛載');
  assert.equal(w.ui.errors.length, errorsBefore);
  w.timers.fire(SLOW_MS); // 第二趟的提示
  const second = lastScreen(w);
  assert.equal(second.text, SLOW_TEXT);
  assert.notEqual(second, oldScreen);
  const logLen = w.ui.log.length;
  a.gm.open(); // 第一趟晚回來
  assert.equal(await toTown, false);
  assert.equal(w.stats.town.unmounts, 1, '補卸載一次');
  assert.equal(w.ui.log.length, logLen, '第一趟晚回來沒有動到第二趟的提示（沒有收掉、沒有改過場文字）');
  b.gm.open();
  assert.equal(await toArena, true);
  assert.equal(w.where(), '80/arena');
});

// ══ 七、這一頁停下來之後，已經出現的提示 ══

test('提示在畫面上的時候這一頁停下來：畫面換成停下來那一張，提示的舊按鈕不做事', OPTS, async () => {
  const w = makeWorld();
  const lateGate = gate();
  w.add('first', { onMount: () => lateGate.pass(), unmount: never });
  const b = slowScene(w, 'town');
  void w.controller.travel(80, 'first');
  await lateGate.entered;
  const toTown = w.controller.travel(80, 'town');
  await b.gm.entered;
  w.timers.fire(SLOW_MS);
  const hint = lastScreen(w);
  assert.equal(hint.text, SLOW_TEXT);
  lateGate.open();
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(await toTown, false);
  assert.equal(w.controller.lastTravel.status, 'halted');
  assert.notEqual(lastScreen(w), hint, '畫面換成這一頁自己的停下來畫面');
  const shownBefore = w.ui.errors.length;
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.equal(w.env.opened.length, 0, '提示的舊按鈕不讓這一頁離開');
  assert.equal(w.ui.errors.length, shownBefore);
  assert.equal(w.controller.lastTravel.status, 'halted');
});

// ══ 八、對照：沒有超過門檻的時候，畫面上的變化和沒有這個提示之前一模一樣 ══

test('對照：沒超過門檻、成功進場：過場畫面的呼叫只有蓋上和收起，沒有錯誤畫面', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.deepEqual(w.ui.log, ['clear', `splash:${SPLASH_TOWN}`, 'hide']);
  assert.equal(w.ui.errors.length, 0);
});

test('對照：沒超過門檻、掛載失敗：只有原本的載入失敗畫面一張', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { onMount: async () => { throw new Error('掛不起來'); } });
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.ui.errors.length, 1);
  assert.match(lastScreen(w).text, /載入失敗：掛不起來/);
  assert.deepEqual([...labelsOf(lastScreen(w))].sort(), ['重試', '開原本的單層網址'].sort());
});

test('對照：場景在掛載期間自己設過場文字，沒有提示的時候照常顯示、照原順序', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { onMount: async (svc) => { svc.ui.splash('蓋房子…'); } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.deepEqual(w.ui.log, ['clear', `splash:${SPLASH_TOWN}`, 'splash:蓋房子…', 'hide']);
});

// ══ 九、每一條路結束時，載入太久的計時器都不留（連同寫安全點的計時器，整個假計時器清單是空的）══

test('提交失敗：mount() 回來時載入的計時器已經清掉；失敗收尾之後整個計時器清單是空的', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  w.hold.fail = true;
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  assert.equal(slowTimers(w).length, 0, '寫入中不該還有載入太久的計時器');
  w.hold.commit.open();
  assert.equal(await p, false);
  assert.equal(w.timers.list.length, 0);
  assert.equal(w.ui.errors.some((e) => e.text === SLOW_TEXT), false);
});

test('這一頁離開（寫太久時按「重新載入」）：載入太久的計時器不在，結束時整個計時器清單是空的', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  assert.equal(slowTimers(w).length, 0);
  w.timers.fire(10000); // 寫太久的提示
  pressOf(lastScreen(w), '重新載入')();
  assert.equal(w.env.reloads.length, 1);
  assert.equal(slowTimers(w).length, 0);
  w.hold.commit.open();
  assert.equal(await p, false, '離開之後才寫完的場景不進場');
  assert.equal(w.timers.list.length, 0);
  assert.equal(w.ui.errors.some((e) => e.text === SLOW_TEXT), false);
});

test('排隊中的請求被取代：還沒開始載入就沒有計時器；接手之後只有自己的一支，結束時清單是空的', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  const g = gate();
  const b = slowScene(w, 'arena');
  w.hold.commit = g;
  const first = w.controller.travel(80, 'town');
  await g.entered; // 第一趟在寫安全點
  const second = w.controller.travel(80, 'arena'); // 排隊等它
  await flush();
  assert.equal(slowTimers(w).length, 0, '排隊中的還沒開始載入，沒有計時器');
  w.hold.commit = null;
  g.open();
  assert.equal(await first, true);
  await b.gm.entered;
  assert.equal(slowTimers(w).length, 1, '接手之後，只有自己的一支');
  b.gm.open();
  assert.equal(await second, true);
  assert.equal(w.timers.list.length, 0);
});

// ══ 十、介面文件 ══

const interfaceDoc = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8');
const docLine = (start) => interfaceDoc.split('\n').find((l) => l.startsWith(start));

test('介面文件：載入太久的提示（計時器的條件、字、按鈕、回到上一個場景的條件、過場文字什麼時候放回去、被換掉、控制器關閉）', () => {
  const line = docLine('- **載入太久的提示**：');
  assert.ok(line, '找不到這一條');
  assert.ok(line.includes(travelModule.MOUNT_SLOW_TEXT), '文件裡的那一句就是常數的字');
  assert.equal(interfaceDoc.split(travelModule.MOUNT_SLOW_TEXT).length - 1, 1, '那一句只寫在一個地方');
  for (const label of ['重試', '回到上一個場景', '開原本的單層網址']) assert.ok(line.includes(`「${label}」`), `按鈕「${label}」`);
  for (const text of [
    '開始 `load()` 時排一支計時器（預設 15000 毫秒，常數 `MOUNT_SLOW_MS`，建立控制器時可以用 `mountSlowMs` 換掉），`load()` 和 `mount()` 共用這一支',
    '計時器到的時候，這一趟還在等、還是最新、這一頁還在跑，才畫提示',
    '算的是實際經過的時間，頁面在背景時也在算；主執行緒被佔住或分頁被瀏覽器暫停時，計時器會晚到；`load()`、`mount()` 在計時器輪到之前就回來的話，這一次不會有提示；同步的工作一直不把主執行緒交出來，提示也出不來',
    '「回到上一個場景」去的是這一頁最後一次成功寫安全點並進場的場景（文件別處叫「最後成功的場景」）；沒有這筆紀錄，或它和這一趟的目的地相同，就沒有這顆按鈕；只供檢視（`view-only`）的場景會進場，但不更新這筆紀錄',
    '這只是提示，不是放棄：主程式不會中止這一趟，也沒有載入的期限',
    '`mount()` 回來或丟錯、`load()` 丟錯時，如果提示還在畫面上、這一趟還是最新、這一頁還在跑，才把提示收掉、放回過場文字（場景在掛載期間最後一次呼叫 `ui.splash()` 設的那一句，沒設過就是原本的「前往…」）',
    '這一趟被取代、這一頁離開或停下來、或提示被別的畫面換掉時，畫面由接手的那一方決定，不放回過場文字',
    '提示在畫面上的時候，場景呼叫 `ui.splash()` 只記下那一句，不會蓋掉提示',
    '**被別的畫面換掉**（例如場景要求去的目的地描述檔檢查沒過）：舊按鈕不做事；這一趟還在等就重新計時，再過一個門檻還沒回來，提示再出現（每被換掉一次、還在等就再排一次，按鈕是新的一組）',
    '**控制器關閉之後**（`dispose()`，網頁離開、不是被暫存時呼叫）：不再排載入太久的計時器、不再畫這個提示，已經在畫面上的提示，「重試」和「回到上一個場景」不做事，「開原本的單層網址」照常（見「畫面上的按鈕」那一條）',
    '提示收掉之後，舊的按鈕再被呼叫不做事',
    '按「重試」或「回到上一個場景」就是一般的換層要求：還卡著的那一趟被取代，之後才回來的實例補卸載一次，算在卸載的期限裡',
  ]) assert.ok(line.includes(text), `文件少了：${text}`);
  assert.ok(interfaceDoc.includes('如果是同步的工作一直不把主執行緒交出來，連提示也出不來'), '已知限制補上提示出不來的條件');
});

// ══ 十一、提示被別的畫面換掉：舊按鈕不做事、mount() 回來不清別人的畫面、還在等就重新計時 ══

// 先成功進過 arena，town 的 mount()（或 load()）卡住，提示出現。回傳提示那一張和閘門
async function hintOnScreen(w, { inLoad = false } = {}) {
  w.add('arena');
  const s = slowScene(w, 'town', { load: inLoad, mount: !inLoad });
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await (inLoad ? s.gl : s.gm).entered;
  w.timers.fire(SLOW_MS);
  const hint = lastScreen(w);
  assert.equal(hint.text, SLOW_TEXT);
  return { s, p, hint };
}
// 把提示換掉：mount() 期間場景自己要求去描述檔不合格的層；還在 load() 時從控制器直接要求
async function replaceHint(w, { inLoad = false } = {}) {
  if (inLoad) assert.equal(await w.controller.travel(81, 'town'), false);
  else { assert.equal(w.probes.town.services.travel.request(81, 'town'), true); await w.runDefers(); }
  assert.equal(lastScreen(w).text, REJECT_TEXT, '提示被描述檔不合格的畫面換掉了');
}
const snapshot = (w) => ({
  town: { ...w.stats.town }, arena: { ...w.stats.arena }, opened: w.env.opened.length, urls: w.env.urls.length,
  log: w.ui.log.length, errors: w.ui.errors.length, where: w.where(), slowTimers: slowTimers(w).length,
});

for (const label of ['重試', '回到上一個場景', '開原本的單層網址']) {
  for (const inLoad of [false, true]) {
    test(`提示被換掉之後（${inLoad ? 'load() 還在等' : 'mount() 還在等'}），舊的「${label}」不做事`, OPTS, async () => {
      const w = makeWorld();
      const { s, p, hint } = await hintOnScreen(w, { inLoad });
      await replaceHint(w, { inLoad });
      const before = snapshot(w);
      await pressOf(hint, label)();
      await flush();
      assert.deepEqual(snapshot(w), before, '沒有換層、沒有開網址、畫面沒有變');
      (inLoad ? s.gl : s.gm).open();
      await p;
    });
  }
}

// 一趟 town 在寫安全點時停住；提示出現與否、有沒有被換掉，都記下畫面呼叫的先後。回傳 mount() 回來那一刻之後的畫面呼叫
async function runUntilCommit(w, { withHint }) {
  w.add('arena');
  const s = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const g = gate();
  w.hold.commit = g;
  const p = w.controller.travel(80, 'town');
  await s.gm.entered;
  if (withHint) w.timers.fire(SLOW_MS);
  assert.equal(w.probes.town.services.travel.request(81, 'town'), true);
  await w.runDefers();
  const mark = w.ui.log.length;
  s.gm.open();
  await g.entered; // mount() 回來了，卡在寫安全點
  const after = w.ui.log.slice(mark);
  g.open();
  w.hold.commit = null;
  await p;
  return { after, all: w.ui.log.filter((e) => e !== `error:${SLOW_TEXT}`) };
}

test('提示被換掉之後 mount() 回來：別人的錯誤畫面留著，不清、不放回過場文字，事件和沒超過門檻時一樣', OPTS, async () => {
  const withHint = await runUntilCommit(makeWorld(), { withHint: true });
  const plain = await runUntilCommit(makeWorld(), { withHint: false });
  assert.ok(!withHint.after.includes('clear'), 'mount() 回來沒有清畫面');
  assert.ok(!withHint.after.some((e) => e.startsWith('splash:')), 'mount() 回來沒有放回過場文字');
  assert.deepEqual(withHint.all, plain.all, '整段畫面呼叫的先後和沒超過門檻時一樣（扣掉提示那一張）');
});

test('提示被換掉之後這一趟還在等：再過一個門檻，提示再出現；新的按鈕可用，前一組舊按鈕不做事', OPTS, async () => {
  const w = makeWorld();
  const { s, p, hint } = await hintOnScreen(w);
  await replaceHint(w);
  assert.equal(slowTimers(w).length, 1, '重新排了一支');
  w.timers.fire(SLOW_MS);
  const again = lastScreen(w);
  assert.equal(again.text, SLOW_TEXT, '同一句話');
  assert.notEqual(again, hint);
  assert.deepEqual(labelsOf(again), ['重試', '回到上一個場景', '開原本的單層網址'], '同樣的按鈕規則');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '前一組舊按鈕不做事');
  assert.equal(await pressOf(again, '重試')(), true, '新的那一組可用');
  s.gm.open();
  assert.equal(await p, false, '舊的那一趟被取代');
  assert.equal(w.where(), '80/town');
});

test('提示被換掉之後，這一趟在第二支計時器到之前回來：計時器清掉，沒有第二次提示', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await hintOnScreen(w);
  await replaceHint(w);
  assert.equal(slowTimers(w).length, 1, '重新排了一支');
  const errors = w.ui.errors.length;
  s.gm.open();
  assert.equal(await p, true);
  assert.equal(slowTimers(w).length, 0);
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, errors, '沒有第二次提示');
  assert.equal(w.timers.list.length, 0);
});

test('提示被換掉之後，這一趟被新的請求取代：第二支計時器清掉', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await hintOnScreen(w);
  await replaceHint(w);
  assert.equal(slowTimers(w).length, 1);
  const next = w.controller.travel(80, 'arena');
  assert.equal(await next, true);
  assert.equal(slowTimers(w).length, 0);
  const errors = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, errors);
  s.gm.open();
  assert.equal(await p, false);
  assert.equal(w.timers.list.length, 0);
});

test('提示被換掉之後，這一頁停下來：第二支計時器清掉，不再出現提示', OPTS, async () => {
  const w = makeWorld();
  const lateGate = gate();
  w.add('first', { onMount: () => lateGate.pass(), unmount: never });
  const b = slowScene(w, 'town');
  void w.controller.travel(80, 'first');
  await lateGate.entered;
  const toTown = w.controller.travel(80, 'town');
  await b.gm.entered;
  w.timers.fire(SLOW_MS);
  await replaceHint(w);
  assert.equal(slowTimers(w).length, 1);
  lateGate.open();
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(await toTown, false);
  assert.equal(w.controller.lastTravel.status, 'halted');
  assert.equal(slowTimers(w).length, 0);
  const errors = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, errors);
});

test('單層的情況：提示上按「重試」，同一層的描述檔檢查沒過：提示被換掉，舊按鈕不做事，這一趟還在等就重新計時', OPTS, async () => {
  const w = makeWorld();
  const { s, p, hint } = await hintOnScreen(w);
  w.flags.reject = true;
  assert.equal(await pressOf(hint, '重試')(), false, '描述檔檢查沒過，不換層');
  assert.equal(lastScreen(w).text, REJECT_TEXT);
  assert.equal(w.stats.town.loads, 1, '沒有重新載入');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '舊按鈕不做事');
  assert.equal(slowTimers(w).length, 1, '還在等，重新排了一支');
  w.flags.reject = false;
  s.gm.open();
  assert.equal(await p, true);
  assert.equal(slowTimers(w).length, 0);
});

test('提示在畫面上時，更早那張畫面上的「返回目前場景」被呼叫：不做事，畫面沒有被清掉，提示和它的按鈕照舊有效，沒有重新計時', OPTS, async () => {
  const w = makeWorld();
  w.add('arena');
  const s = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(await w.controller.travel(81, 'town'), false); // 目前場景還在：不合格的畫面帶「返回目前場景」
  const old = lastScreen(w);
  assert.ok(pressOf(old, '返回目前場景'));
  const p = w.controller.travel(80, 'town');
  await s.gm.entered;
  w.timers.fire(SLOW_MS);
  const hint = lastScreen(w);
  assert.equal(hint.text, SLOW_TEXT);
  const before = snapshot(w);
  const owner = w.input.owner;
  for (const label of labelsOf(old)) await pressOf(old, label)(); // 更早那張畫面已經被換掉：兩顆按鈕都不做事
  await flush();
  assert.deepEqual(snapshot(w), before, '畫面沒有被清掉、沒有開網址、沒有重新計時');
  assert.equal(w.input.owner, owner, '操作權沒有動');
  assert.equal(slowTimers(w).length, 0, '提示還在畫面上，不用重新計時');
  await pressOf(hint, '開原本的單層網址')();
  assert.deepEqual(w.env.opened, ['legacy/80'], '提示的按鈕照舊有效');
  s.gm.open();
  assert.equal(await p, true);
});

// ══ 十二、主程式關閉（dispose）之後：不再排載入太久的計時器、不再畫提示、已經在畫面上的提示按鈕不做事 ══

// 關閉之後的共同斷言：沒有載入太久的計時器、時間走過門檻也沒有提示
function assertNoHintAfterDispose(w, errorsBefore) {
  assert.equal(slowTimers(w).length, 0, '沒有新排的載入太久的計時器');
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, errorsBefore, '時間走過門檻也沒有提示');
}

test('開始換層之前就關閉：換層照常做完，沒有載入太久的計時器，沒有提示', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  w.controller.dispose();
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  assertNoHintAfterDispose(w, 0);
  gm.open();
  assert.equal(await p, true);
});

test('travel() 之後同一個同步段就關閉：沒有載入太久的計時器，沒有提示', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  w.controller.dispose();
  await gm.entered;
  assertNoHintAfterDispose(w, 0);
  gm.open();
  assert.equal(await p, true);
});

test('等舊場景收拾的時候關閉：放行之後新場景載入，沒有載入太久的計時器，沒有提示', OPTS, async () => {
  const w = makeWorld();
  const g = gate();
  w.add('arena', { unmount: async (ctx) => { await g.pass(); return ctx.scope.close(); } });
  const { gm } = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await g.entered; // 舊場景正在收拾
  w.controller.dispose();
  g.open();
  await gm.entered;
  assertNoHintAfterDispose(w, 0);
  gm.open();
  assert.equal(await p, true);
});

test('計時器已經排好才關閉：計時器清掉，之後沒有提示', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  assert.equal(slowTimers(w).length, 1);
  w.controller.dispose();
  assertNoHintAfterDispose(w, 0);
  gm.open();
  assert.equal(await p, true);
});

test('提示已經出現、關閉之後提示被別的畫面換掉：不新排計時器，再走過一個門檻也沒有提示，舊按鈕不做事', OPTS, async () => {
  const w = makeWorld();
  const { s, p, hint } = await hintOnScreen(w);
  w.controller.dispose();
  await replaceHint(w); // 場景要求去描述檔檢查沒過的層：畫面換成別人的錯誤畫面
  assert.equal(w.timers.list.length, 0, '沒有新排的計時器（載入太久、寫太久、節拍都沒有）');
  const errors = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, errors, '再走過一個門檻也沒有提示');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '舊按鈕不做事');
  s.gm.open();
  assert.equal(await p, true);
  assert.equal(w.timers.list.length, 0);
});

test('提示已經出現、關閉之後 mount() 回來：不清畫面、不放回過場文字；進場時提示隨過場畫面一起收起，畫面上沒有留下按鈕沒有用的提示', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await hintOnScreen(w);
  w.controller.dispose();
  const mark = w.ui.log.length;
  s.gm.open();
  assert.equal(await p, true, '照常進場');
  assert.equal(w.where(), '80/town');
  // 關閉之後 mount() 回來的實際事件：只有進場時收起過場畫面（錯誤畫面和過場文字共用同一個畫面元素，一起收起）
  assert.deepEqual(w.ui.log.slice(mark), ['hide']);
  const lastError = w.ui.log.map((e, i) => (e.startsWith('error:') ? i : -1)).filter((i) => i >= 0).at(-1);
  assert.ok(w.ui.log.lastIndexOf('hide') > lastError, '最後一個畫面動作是收起，提示不會留在已進場的場景上面');
  assert.equal(w.input.owner, 'scene', '操作權交給場景');
  assert.equal(w.timers.list.length, 0);
});

test('已經取出、準備要到的計時器回呼，在關閉之後才被呼叫：不畫提示', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  const due = slowTimers(w)[0].fn; // 計時器已經到了、回呼已經在手上
  w.controller.dispose();
  due();
  assert.equal(w.ui.errors.length, 0, '關閉之後到的回呼不畫提示');
  gm.open();
  assert.equal(await p, true);
});

test('提示已經出現才關閉：會開新一趟換層的兩顆按鈕不做事，只離開這一頁的「開原本的單層網址」照常；mount() 回來也不再動畫面', OPTS, async () => {
  const w = makeWorld();
  const { s, p, hint } = await hintOnScreen(w);
  w.controller.dispose();
  const before = snapshot(w);
  for (const label of ['重試', '回到上一個場景']) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '沒有換層、沒有開網址、畫面沒有變');
  await pressOf(hint, '開原本的單層網址')();
  assert.deepEqual(w.env.opened, ['legacy/80'], '提示還在畫面上，離開這一頁的按鈕照常');
  s.gm.open();
  await p;
  const tail = w.ui.log.slice(before.log);
  assert.ok(!tail.includes('clear') && !tail.some((e) => e.startsWith('splash:')), 'mount() 回來時不清畫面、不放回過場文字');
  assertNoHintAfterDispose(w, before.errors);
});

// ══ 十三、場景標題：沒超過門檻時，讀的次數和沒有這個提示之前一樣 ══

// 一趟成功的換層（從沒有場景開始）讀場景標題的次數：3 次。這個數字是在沒有載入太久提示的主線上，
// 用同一份測試世界、同一個會數次數的 getter 量到的：蓋過場畫面時讀 1 次、寫安全點太久的提示記過場文字時讀 1 次、
// 進場後設網頁標題時讀 1 次。載入太久的提示要記過場文字，用的是蓋過場畫面時已經組好的那一份，不能再多讀一次
const MAIN_TITLE_READS = 3;

test('場景標題的 getter：一趟成功的換層讀的次數和沒有提示的主線一樣，最後顯示的是最後一次讀到的', OPTS, async () => {
  const w = makeWorld();
  let reads = 0;
  w.add('town', { titleGetter: () => `B-${++reads}` });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(reads, MAIN_TITLE_READS);
  assert.ok(w.env.titles.at(-1).includes(`B-${reads}`), '網頁標題用的是最後一次讀到的');
});

test('場景標題只在舊場景卸載完到新場景開始載入之間讀不到：照樣進場（過場文字用的是一開始組好的那一份）', OPTS, async () => {
  const w = makeWorld();
  let readable = true;
  w.add('arena', { unmount: async (ctx) => { await ctx.scope.close(); readable = false; } });
  w.add('town', {
    titleGetter: () => { if (!readable) throw new Error('標題暫時讀不到'); return 'B'; },
    onLoad: () => { readable = true; },
  });
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(w.where(), '80/town');
  assert.ok(!w.ui.errors.length, '沒有載入失敗的畫面');
});

test('超過門檻、提示收掉之後放回去的過場文字，就是一開始畫給玩家看的那一句（同一份）', OPTS, async () => {
  const w = makeWorld();
  let reads = 0;
  const { gm } = (() => {
    const g = gate();
    w.add('town', { titleGetter: () => `B-${++reads}`, onMount: () => g.pass() });
    return { gm: g };
  })();
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  const first = w.ui.log.find((e) => e.startsWith('splash:'));
  w.timers.fire(SLOW_MS);
  gm.open();
  assert.equal(await p, true);
  const clearAt = w.ui.log.lastIndexOf('clear');
  assert.equal(w.ui.log[clearAt + 1], first, '放回去的和最先畫的是同一句');
});

// ══ 十四、提示正在畫的時候（ui.error() 還沒回來），場景或別的來源同步叫回控制器 ══
// 真的畫面把按鈕放進去之後會把焦點移到第一顆按鈕，場景輸入框的失焦處理函式在 focus() 回來之前同步執行；
// 場景在裡面更新過場文字的話，控制器要已經知道「提示在畫面上」。假的畫面用 ui.onError 模擬這一段

const MID_TEXT = '更新進度 80%';
const sceneSplash = (w, text) => w.probes.town.services.ui.splash(text);

// 先成功進過 arena（才有「回到上一個場景」），town 的 mount() 卡住，還沒到門檻
async function townWaiting(w) {
  w.add('arena');
  const s = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await s.gm.entered;
  return { s, p };
}

for (const again of [false, true]) {
  const when = again ? '被換掉之後再出現的那一次' : '第一次出現';
  test(`提示畫的同時場景更新過場文字（${when}）：只記下，提示和三顆按鈕還在，mount() 回來放回那一句`, OPTS, async () => {
    const w = makeWorld();
    const { s, p } = await townWaiting(w);
    if (again) {
      w.timers.fire(SLOW_MS);
      await replaceHint(w);
      assert.equal(slowTimers(w).length, 1, '還在等，重新計時');
    }
    w.ui.onError = () => sceneSplash(w, MID_TEXT);
    const mark = w.ui.log.length;
    const shown = w.ui.errors.length;
    w.timers.fire(SLOW_MS);
    const hint = lastScreen(w);
    assert.equal(hint.text, SLOW_TEXT);
    assert.equal(w.ui.errors.length, shown + 1);
    assert.deepEqual(w.ui.log.slice(mark), [`error:${SLOW_TEXT}`], '畫面動作只有提示本身，場景的過場文字沒有把它蓋掉');
    assert.deepEqual(labelsOf(hint), ['重試', '回到上一個場景', '開原本的單層網址']);
    assert.equal(w.timers.list.length, 0, '沒有多排計時器');
    await pressOf(hint, '開原本的單層網址')();
    assert.equal(w.env.opened.length, 1, '按鈕可用');
    s.gm.open();
    assert.equal(await p, true);
    assert.deepEqual(w.ui.log.slice(mark), [`error:${SLOW_TEXT}`, 'clear', `splash:${MID_TEXT}`, 'hide'], 'mount() 回來：收掉提示，放回場景最後設的那一句');
  });

  for (const label of ['重試', '回到上一個場景']) {
    test(`提示畫的同時場景更新過場文字（${when}）：「${label}」可以用`, OPTS, async () => {
      const w = makeWorld();
      const { s, p } = await townWaiting(w);
      if (again) {
        w.timers.fire(SLOW_MS);
        await replaceHint(w);
      }
      w.ui.onError = () => sceneSplash(w, MID_TEXT);
      w.timers.fire(SLOW_MS);
      const hint = lastScreen(w);
      const loads = { town: w.stats.town.loads, arena: w.stats.arena.loads };
      await pressOf(hint, label)();
      await flush();
      const target = label === '重試' ? 'town' : 'arena';
      assert.equal(w.stats[target].loads, loads[target] + 1, `按「${label}」換層要求送出去了`);
      s.gm.open();
      await p;
    });
  }
}

test('提示畫的同時，畫面被描述檔檢查沒過的樓層接手：這一張的三顆按鈕不做事，沒有把自己登記回去；還在等就重新計時，只有一支', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaiting(w);
  w.ui.onError = () => { void w.controller.travel(81, 'town'); };
  w.timers.fire(SLOW_MS);
  const hint = lastScreen(w);
  assert.equal(hint.text, SLOW_TEXT);
  await flush();
  assert.equal(lastScreen(w).text, REJECT_TEXT, '畫面換成別人的錯誤畫面');
  assert.equal(slowTimers(w).length, 1, '還在等：重新計時，只有一支');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '舊按鈕不做事');
  s.gm.open();
  assert.equal(await p, true);
  const tail = w.ui.log.slice(before.log);
  assert.ok(!tail.includes('clear') && !tail.some((e) => e.startsWith('splash:')), 'mount() 回來不清別人的畫面');
});

test('提示畫的同時，這一趟被新的換層取代：舊按鈕不做事，沒有這一趟的計時器，新的那一趟照常', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaiting(w);
  let next;
  w.ui.onError = () => { next = w.controller.travel(80, 'arena'); };
  w.timers.fire(SLOW_MS);
  const hint = lastScreen(w);
  assert.equal(await next, true, '新的那一趟照常進場');
  assert.equal(w.where(), '80/arena');
  assert.equal(w.timers.list.length, 0, '沒有任何計時器（這一趟的、新的那一趟的都已經收掉）');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '舊按鈕不做事');
  s.gm.open();
  assert.equal(await p, false, '被取代的那一趟以 false 結束');
  const shown = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, shown, '之後沒有提示');
});

test('提示畫的同時，這一頁停下來：畫面是停下來那一張，提示的三顆按鈕不做事，沒有計時器', OPTS, async () => {
  const w = makeWorld();
  const lateGate = gate();
  w.add('first', { onMount: () => lateGate.pass(), unmount: never });
  const b = slowScene(w, 'town');
  void w.controller.travel(80, 'first');
  await lateGate.entered;
  const toTown = w.controller.travel(80, 'town');
  await b.gm.entered;
  lateGate.open();
  await flush();
  // 提示正在畫的時候，卸載期限到了
  w.ui.onError = () => { for (let i = 0; i < HALT_TICK; i++) { w.clock.t += TICK; w.timers.fire(TICK); } };
  w.timers.fire(SLOW_MS);
  const hint = w.ui.errors.find((e) => e.text === SLOW_TEXT);
  assert.ok(hint, '提示出現過');
  assert.equal(w.controller.lastTravel.status, 'halted');
  assert.notEqual(lastScreen(w), hint, '畫面是這一頁自己的停下來畫面');
  assert.equal(slowTimers(w).length, 0);
  const shown = w.ui.errors.length;
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.equal(w.env.opened.length, 0);
  assert.equal(w.ui.errors.length, shown);
  assert.equal(await toTown, false);
});

test('ui.error() 丟錯：沒有「提示在畫面上」的假狀態；場景更新過場文字直接生效，mount() 回來不清畫面；還在等，之後再出現一次', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaiting(w);
  w.ui.onError = () => { throw new Error('畫面出錯（測試用）'); };
  w.timers.fire(SLOW_MS);
  assert.ok(w.log.warns.some((x) => x.includes('顯示載入太久的提示出錯')), '記了一筆警告');
  const mark = w.ui.log.length;
  sceneSplash(w, MID_TEXT);
  assert.deepEqual(w.ui.log.slice(mark), [`splash:${MID_TEXT}`], '提示不算在畫面上：更新過場文字直接生效');
  assert.equal(slowTimers(w).length, 1, '這一趟還在等：和被換掉一樣，重新計時');
  // 再過一個門檻：提示再出現，這一次畫成功，按鈕是新的一組
  const shown = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, shown + 1);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  s.gm.open();
  assert.equal(await p, true);
});

test('ui.error() 丟錯之後 mount() 回來：沒有提示在畫面上，不叫 ui.clearError()，不放回過場文字', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaiting(w);
  w.ui.onError = () => { throw new Error('畫面出錯（測試用）'); };
  w.timers.fire(SLOW_MS);
  const mark = w.ui.log.length;
  s.gm.open();
  assert.equal(await p, true);
  assert.deepEqual(w.ui.log.slice(mark), ['hide'], '只有進場時收起過場畫面');
  assert.equal(w.timers.list.length, 0);
});

test('提示畫好之後才更新過場文字（下一個微任務）：只記下，不動畫面', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaiting(w);
  w.timers.fire(SLOW_MS);
  const mark = w.ui.log.length;
  await Promise.resolve();
  sceneSplash(w, MID_TEXT);
  assert.deepEqual(w.ui.log.slice(mark), [], '沒有 splash');
  s.gm.open();
  assert.equal(await p, true);
  assert.deepEqual(w.ui.log.slice(mark), ['clear', `splash:${MID_TEXT}`, 'hide']);
});

test('畫提示之前收選單丟錯：提示沒有畫出來，不留「在畫面上」的假狀態；還在等就重新計時，之後再出現一次', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaiting(w);
  let boom = true;
  w.ui.closeMenu = () => { if (boom) { boom = false; throw new Error('收選單出錯（測試用）'); } };
  const shown = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, shown, '提示沒有畫出來');
  assert.ok(w.log.warns.some((x) => x.includes('顯示載入太久的提示出錯')), '記了一筆警告');
  const mark = w.ui.log.length;
  sceneSplash(w, MID_TEXT);
  assert.deepEqual(w.ui.log.slice(mark), [`splash:${MID_TEXT}`], '提示不算在畫面上：更新過場文字直接生效');
  assert.equal(slowTimers(w).length, 1, '還在等，重新計時，只有一支');
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, shown + 1);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  s.gm.open();
  assert.equal(await p, true);
});

// 畫提示的途中，這一頁因為別的掛載卸載逾時而停下來：停下來的畫面是在 ui.error() 還沒回來的時候同步畫上去的。
// 做法：一個場景的 mount() 比被取代的速度慢才回來，補卸載一個永遠不回來的 unmount()，節拍開始走；
// 這時另一趟的載入太久提示出現，畫面一出來（ui.error() 還沒回來），把節拍同步走到期限
async function townWaitingWithLateRetire(w) {
  const gl = gate();
  w.add('late', { onMount: async (svc, ctx, n) => { if (n === 1) await gl.pass(); }, unmount: never });
  const s = slowScene(w, 'town');
  const toLate = w.controller.travel(80, 'late');
  await gl.entered;
  const p = w.controller.travel(80, 'town'); // 取代它：late 還沒有實例，馬上收完
  await s.gm.entered;
  gl.open(); // late 的 mount() 晚回來：補卸載，卸載一直不回來，期限的節拍開始走
  await flush();
  assert.equal(w.timers.ticksPending(), 1, '補卸載的節拍在走');
  return { s, p, toLate };
}
const ticksSync = (w, n) => { for (let i = 0; i < n; i++) { w.clock.t += TICK; w.timers.fire(TICK); } };

test('提示畫的途中這一頁停下來：停下來的那一張在畫面上，提示的按鈕都不做事，沒有計時器，停下來那一張的按鈕有效', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaitingWithLateRetire(w);
  w.ui.onError = (text) => { if (text === SLOW_TEXT) ticksSync(w, HALT_TICK); };
  w.timers.fire(SLOW_MS);
  const hint = w.ui.errors.at(-2);
  assert.equal(hint.text, SLOW_TEXT);
  const halted = lastScreen(w);
  assert.notEqual(halted.text, SLOW_TEXT, '畫提示的途中，這一頁停下來，畫面是停下來那一張');
  assert.equal(w.controller.lastTravel.status, 'halted');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '整組提示的按鈕不做事');
  assert.equal(slowTimers(w).length, 0, '這一頁停下來了，不再排提示的計時器');
  const errors = w.ui.errors.length;
  w.timers.fire(SLOW_MS);
  assert.equal(w.ui.errors.length, errors, '沒有再出現一次提示');
  await pressOf(halted, '開原本的單層網址')();
  assert.deepEqual(w.env.opened, ['legacy/80'], '停下來那一張的按鈕有效');
  assert.equal(await p, false, '這一頁停下來，換層結束');
  s.gm.open();
  await flush();
  assert.equal(w.timers.list.length, 0, '沒有留下計時器');
});

test('提示畫的途中這一頁停下來、接著畫的函式丟錯：記一筆警告，停下來的那一張照舊在畫面上、按鈕有效，提示的按鈕不做事，沒有計時器', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await townWaitingWithLateRetire(w);
  w.ui.onError = (text) => {
    if (text !== SLOW_TEXT) return;
    ticksSync(w, HALT_TICK);
    throw new Error('畫面出錯（測試用）');
  };
  w.timers.fire(SLOW_MS);
  const hint = w.ui.errors.at(-2);
  assert.equal(hint.text, SLOW_TEXT);
  const halted = lastScreen(w);
  assert.notEqual(halted.text, SLOW_TEXT);
  assert.ok(w.log.warns.some((x) => x.includes('顯示載入太久的提示出錯')), '記了一筆警告');
  const before = snapshot(w);
  for (const label of labelsOf(hint)) await pressOf(hint, label)();
  await flush();
  assert.deepEqual(snapshot(w), before, '整組提示的按鈕不做事');
  assert.equal(slowTimers(w).length, 0, '沒有計時器');
  await pressOf(halted, '重新載入')();
  assert.equal(w.env.reloads.length, 1, '畫的函式丟錯，沒有把號碼還回去：停下來那一張的按鈕有效');
  assert.equal(await p, false);
  s.gm.open();
});

// ══ 十五、還在等的提示畫的時候轉圈留著，真的錯誤畫面不帶（ui.error() 第三個參數的 busy） ══

const busyOf = (screen) => screen.options?.busy === true;

test('載入太久的提示：轉圈留著（帶 busy）', OPTS, async () => {
  const w = makeWorld();
  const { gm } = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await gm.entered;
  w.timers.fire(SLOW_MS);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  assert.equal(busyOf(lastScreen(w)), true);
  gm.open();
  await p;
});

test('寫太久的提示：轉圈留著（帶 busy）', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  w.timers.fire(travelModule.COMMIT_SLOW_MS);
  assert.equal(w.ui.errors.length, 1);
  assert.equal(busyOf(lastScreen(w)), true);
  w.hold.commit.open();
  await p;
});

test('載入失敗的畫面：不帶 busy', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { onLoad: () => { throw new Error('載入壞了（測試用）'); } });
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.ui.errors.length, 1);
  assert.equal(busyOf(lastScreen(w)), false);
});

test('描述檔檢查沒過的畫面：不帶 busy', OPTS, async () => {
  const w = makeWorld();
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(lastScreen(w).text, REJECT_TEXT);
  assert.equal(busyOf(lastScreen(w)), false);
});

test('這一頁停下來的畫面：不帶 busy', OPTS, async () => {
  const w = makeWorld();
  const lateGate = gate();
  w.add('first', { onMount: () => lateGate.pass(), unmount: never });
  const b = slowScene(w, 'town');
  void w.controller.travel(80, 'first');
  await lateGate.entered;
  const toTown = w.controller.travel(80, 'town');
  await b.gm.entered;
  lateGate.open();
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(await toTown, false);
  assert.equal(w.controller.lastTravel.status, 'halted');
  assert.equal(busyOf(lastScreen(w)), false);
});

test('寫太久的提示上按「重新載入」之後那張「正在重新載入」的畫面：不帶 busy', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  w.timers.fire(travelModule.COMMIT_SLOW_MS);
  const shown = w.ui.errors.length;
  pressOf(lastScreen(w), '重新載入')();
  assert.equal(w.ui.errors.length, shown + 1);
  assert.equal(busyOf(lastScreen(w)), false);
  w.hold.commit.open();
  await p;
});

test('提示被描述檔錯誤畫面換掉：換上去的那一張不帶 busy，提示再出現時又帶', OPTS, async () => {
  const w = makeWorld();
  const { s, p } = await hintOnScreen(w);
  assert.equal(busyOf(lastScreen(w)), true);
  await replaceHint(w);
  assert.equal(busyOf(lastScreen(w)), false, '描述檔錯誤畫面不帶');
  w.timers.fire(SLOW_MS);
  assert.equal(lastScreen(w).text, SLOW_TEXT);
  assert.equal(busyOf(lastScreen(w)), true, '提示再出現：帶');
  s.gm.open();
  assert.equal(await p, true);
});

test('介面文件：給樓層的建議，掛載完成之前不要先開原生的模態對話框，主程式不處理這件事', OPTS, async () => {
  const line = docLine('- **掛載完成之前不要開模態對話框**');
  assert.ok(line, '文件有這一條');
  for (const text of [
    '`dialog.showModal()`',
    '模態對話框會蓋在主程式的畫面上面',
    '載入太久的提示出現時，按鈕會被它擋住，焦點也移不過去',
    '`activate()`',
    '讓玩家關得掉',
    '主程式不會替樓層擋住，也不會幫忙關',
  ]) assert.ok(line.includes(text), `文件少了：${text}`);
  assert.ok(!/一定|永遠/.test(line), '不寫絕對的話');
});

// ══ 十六、掛載途中已經有別的錯誤畫面：場景呼叫 ui.splash() 不蓋掉它 ══

test('掛載途中畫面上是描述檔錯誤畫面：場景呼叫 ui.splash() 不蓋掉它，只記下那一句；進場時照常收起', OPTS, async () => {
  const w = makeWorld();
  w.add('arena');
  const s = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await s.gm.entered;
  assert.equal(w.probes.town.services.travel.request(81, 'town'), true);
  await w.runDefers();
  assert.equal(lastScreen(w).text, REJECT_TEXT, '描述檔錯誤畫面在畫面上');
  const mark = w.ui.log.length;
  sceneSplash(w, MID_TEXT);
  assert.deepEqual(w.ui.log.slice(mark), [], '沒有 splash：錯誤畫面和它的按鈕還在');
  assert.equal(w.ui.errorShown, true);
  s.gm.open();
  assert.equal(await p, true);
  assert.equal(w.ui.log.at(-1), 'hide', '進場時收起');
});

test('錯誤畫面畫的當下（按鈕拿到焦點、場景同步呼叫 ui.splash()）：也不蓋掉它', OPTS, async () => {
  const w = makeWorld();
  w.add('arena');
  const s = slowScene(w, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  const p = w.controller.travel(80, 'town');
  await s.gm.entered;
  const mark = w.ui.log.length;
  w.ui.onError = () => sceneSplash(w, MID_TEXT); // 畫面一出來、ui.error() 還沒回來，場景就同步更新過場文字
  assert.equal(w.probes.town.services.travel.request(81, 'town'), true);
  await w.runDefers();
  assert.equal(lastScreen(w).text, REJECT_TEXT);
  assert.deepEqual(w.ui.log.slice(mark), [`error:${REJECT_TEXT}`], '錯誤畫面之後沒有 splash');
  assert.equal(w.ui.errorShown, true);
  s.gm.open();
  assert.equal(await p, true);
  assert.equal(w.ui.log.at(-1), 'hide', '進場時收起');
});

test('掛載途中沒有錯誤畫面：場景呼叫 ui.splash() 照常生效（對照）', OPTS, async () => {
  const w = makeWorld();
  const s = slowScene(w, 'town');
  const p = w.controller.travel(80, 'town');
  await s.gm.entered;
  const mark = w.ui.log.length;
  sceneSplash(w, MID_TEXT);
  assert.deepEqual(w.ui.log.slice(mark), [`splash:${MID_TEXT}`]);
  s.gm.open();
  assert.equal(await p, true);
});

// ══ 十七、主程式關閉（dispose）之後：「寫太久」的計時器不再觸發 ══

const commitTimers = (w) => w.timers.list.filter((x) => x.ms === travelModule.COMMIT_SLOW_MS);

test('關閉之後才開始寫安全點：不排「寫太久」的計時器，時間走過門檻也沒有提示，寫完照常進場', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  w.controller.dispose();
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  assert.equal(commitTimers(w).length, 0, '沒有新排的計時器');
  w.timers.fire(travelModule.COMMIT_SLOW_MS);
  assert.equal(w.ui.errors.length, 0, '時間走過門檻也沒有提示');
  w.hold.commit.open();
  assert.equal(await p, true);
  assert.equal(w.where(), '80/town');
});

test('寫入已經開始、計時器已經排好才關閉：計時器清掉，之後沒有提示', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  assert.equal(commitTimers(w).length, 1);
  w.controller.dispose();
  assert.equal(commitTimers(w).length, 0);
  w.timers.fire(travelModule.COMMIT_SLOW_MS);
  assert.equal(w.ui.errors.length, 0);
  w.hold.commit.open();
  assert.equal(await p, true);
});

test('「寫太久」的計時器回呼已經在手上，關閉之後才被呼叫：不畫提示', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.hold.commit = gate();
  const p = w.controller.travel(80, 'town');
  await w.hold.commit.entered;
  const due = commitTimers(w)[0].fn;
  w.controller.dispose();
  due();
  assert.equal(w.ui.errors.length, 0, '關閉之後到的回呼不畫提示');
  w.hold.commit.open();
  assert.equal(await p, true);
});

// ══ 十八、還在等的提示以外的畫面都不帶 busy：存檔服務建立失敗 ══

test('存檔服務建立失敗的畫面（shell.js 的啟動）：不帶 busy', OPTS, () => {
  const source = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  // 取出整個 ui.error(…) 陳述（括號配對到結尾），換行寫的選項也看得到
  const start = source.indexOf('ui.error(saveFailure.text');
  assert.ok(start >= 0, '找不到存檔服務建立失敗的錯誤畫面');
  let depth = 0;
  let end = start;
  for (let i = source.indexOf('(', start); i < source.length; i++) {
    if (source[i] === '(') depth += 1;
    if (source[i] === ')') { depth -= 1; if (depth === 0) { end = i; break; } }
  }
  const statement = source.slice(start, end + 1);
  assert.ok(statement.endsWith(')') && statement.length > 'ui.error(saveFailure.text'.length, '沒取到完整的陳述');
  assert.doesNotMatch(statement, /busy/);
});

// 寫太久之後再收到不合格的目的地，原寫入仍在等，提示中的復原動作不能一起消失。
async function heldWriteWithRejectedTrip() {
  const w = makeWorld();
  w.add('town');
  w.add('next');
  const held = gate();
  w.hold.commit = held;
  const entering = w.controller.travel(80, 'town');
  await held.entered;
  w.timers.fire(travelModule.COMMIT_SLOW_MS);
  const slow = lastScreen(w);
  assert.deepEqual(labelsOf(slow), ['重新載入']);
  const svc = w.probes.town.services;
  assert.equal(svc.travel.request(81, 'town'), true);
  await w.runDefers();
  const rejected = lastScreen(w);
  assert.match(rejected.text, /描述檔不合格/);
  assert.ok(labelsOf(rejected).includes('開原本的單層網址'));
  return { w, held, entering, slow, rejected };
}

test('寫太久之後描述檔沒過：再等五輪仍能看見進度警告，能重載正在寫的場景並讓排隊的請求失效', OPTS, async () => {
  const { w, held, entering, rejected } = await heldWriteWithRejectedTrip();
  const next = w.controller.travel(80, 'next');
  await flush();
  for (let i = 0; i < 5; i++) {
    w.timers.fire(travelModule.COMMIT_SLOW_MS);
    w.timers.fire(SLOW_MS);
    await flush();
  }
  assert.equal(w.stats.next.mounts, 0);
  assert.equal(lastScreen(w), rejected);
  assert.match(rejected.text, /最後一筆進度可能沒存到/);
  const reload = pressOf(rejected, '重新載入');
  assert.equal(typeof reload, 'function');
  reload();
  reload();
  assert.deepEqual(w.env.reloads, [{ floor: 80, scene: 'town' }]);
  assert.equal(await next, false);
  held.open();
  assert.equal(await entering, false);
  assert.equal(w.where(), null);
  assert.equal(w.stats.next.mounts, 0);
  w.controller.dispose();
});

for (const fail of [false, true]) {
  test('寫太久之後描述檔沒過：等到寫入' + (fail ? '失敗' : '成功') + '，新舊重載按鈕都失效', OPTS, async () => {
    const { w, held, entering, slow, rejected } = await heldWriteWithRejectedTrip();
    const reload = pressOf(rejected, '重新載入');
    assert.equal(typeof reload, 'function');
    w.hold.fail = fail;
    held.open();
    assert.equal(await entering, !fail);
    assert.equal(w.where(), fail ? null : '80/town');
    assert.equal(w.ui.errorShown, fail);
    if (fail) assert.ok(labelsOf(lastScreen(w)).includes('重試'));
    pressOf(slow, '重新載入')();
    reload();
    assert.deepEqual(w.env.reloads, []);
    w.controller.dispose();
  });
}

test('寫入提示已經在畫面上才關閉：還在畫面上時只離開這一頁的「重新載入」照常，寫入先結束收掉後才失效', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  const held = gate();
  w.hold.commit = held;
  const entering = w.controller.travel(80, 'town');
  await held.entered;
  w.timers.fire(travelModule.COMMIT_SLOW_MS);
  const reload = pressOf(lastScreen(w), '重新載入');
  w.controller.dispose();
  held.open();
  assert.equal(await entering, true);
  assert.equal(w.where(), '80/town');
  reload();
  assert.deepEqual(w.env.reloads, [], '寫入結束收掉提示後，舊按鈕不再重載');

  // 還在畫面上時按「重新載入」：只離開這一頁，照常重載正在寫的場景
  const w2 = makeWorld();
  w2.add('town');
  const held2 = gate();
  w2.hold.commit = held2;
  const entering2 = w2.controller.travel(80, 'town');
  await held2.entered;
  w2.timers.fire(travelModule.COMMIT_SLOW_MS);
  const reload2 = pressOf(lastScreen(w2), '重新載入');
  w2.controller.dispose();
  reload2();
  assert.deepEqual(w2.env.reloads, [{ floor: 80, scene: 'town' }]);
  held2.open();
  assert.equal(await entering2, false);
});

test('寫入先結束才執行已取出的回呼：不能再畫寫入提示或收走操作權', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  const held = gate();
  w.hold.commit = held;
  const entering = w.controller.travel(80, 'town');
  await held.entered;
  const late = slowTimers(w, travelModule.COMMIT_SLOW_MS)[0].fn;
  held.open();
  assert.equal(await entering, true);
  late();
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.where(), '80/town');
  w.controller.dispose();
});

test('寫安全點未滿門檻先遇到描述檔錯誤再排入有效換層：等待期間不提前清除錯誤畫面，寫完接手才清', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('next');
  const held = gate();
  w.hold.commit = held;
  const entering = w.controller.travel(80, 'town');
  await held.entered;

  const svc = w.probes.town.services;
  assert.equal(svc.travel.request(81, 'town'), true);
  await w.runDefers();
  assert.equal(w.ui.errorShown, true);
  assert.match(lastScreen(w).text, /描述檔不合格/);

  const mark = w.ui.log.length;
  const next = w.controller.travel(80, 'next');
  await flush();
  assert.equal(w.stats.next.loads, 0, '寫入未完前新場景還未開始載入');
  assert.equal(w.ui.errorShown, true, '等待寫入期間不可提前清除錯誤畫面與背景鎖定');
  assert.equal(w.ui.log.slice(mark).includes('clear'), false, '等待寫入期間不可提前呼叫 clearError');

  held.open();
  assert.equal(await entering, true);
  assert.equal(await next, true);
  assert.equal(w.where(), '80/next');
  const afterLog = w.ui.log.slice(mark);
  assert.ok(afterLog.includes('clear'), '寫完接手時才清除舊錯誤');
  assert.ok(afterLog.includes('splash:前往 80F next…'), '接手後換上新過場');
  assert.equal(w.ui.errorShown, false);
  w.controller.dispose();
});

test('寫安全點未滿門檻先排入有效換層再遇到描述檔錯誤：等待期間維持錯誤畫面，寫完接手才清除並換上過場', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('next');
  const held = gate();
  w.hold.commit = held;
  const entering = w.controller.travel(80, 'town');
  await held.entered;

  const next = w.controller.travel(80, 'next');
  await flush();
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.ui.errorShown, true);

  const mark = w.ui.log.length;
  held.open();
  assert.equal(await entering, true);
  assert.equal(await next, true);
  assert.equal(w.where(), '80/next');
  const afterLog = w.ui.log.slice(mark);
  assert.ok(afterLog.includes('clear'));
  assert.ok(afterLog.includes('splash:前往 80F next…'));
  assert.equal(w.ui.errorShown, false);
  w.controller.dispose();
});
