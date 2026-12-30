// 卸載的期限、這一頁停下來、收回交給場景的綁定和訂閱。
//   期限只累計「頁面看得見、主執行緒有在轉」的時間：固定節拍的計時器，每拍加 min(實際過了多久, 一拍)；
//   累計到期限的那一拍不判，下一拍（看得見的）還沒收完才判。判逾時時：記成逾時、照清單解除、讓這一頁停下來。
// 存檔用真的共用存檔模組接記憶體後端；計時器、時鐘、頁面看不看得見都是假的，由測試決定先後。不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/unmount-limit.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { showStartupFailure } from '../boot-login.js';
import * as travelModule from '../travel.js';
import { createTravelController } from '../travel.js';
import { createScope } from '../scope.js';
import { createSaveService } from '../services/save.js';
import { memoryAdapter } from '../../aincrad-save/save.js';
import { createAlmanacService } from '../services/almanac.js';
import { composeSnapshot, forecast, checkConfig } from '../../almanac/compose.js';
import { lightningBetween } from '../../almanac/weather.js';

const OPTS = { timeout: 3000 };
const TICK = 250;
const LIMIT = 3000;
const HALT_TICK = 13; // 第 12 拍累計到 3000（達到、不判），第 13 拍還沒收完才判

const flush = () => new Promise((r) => setImmediate(r));
const never = () => new Promise(() => {});
const sceneInDoc = (doc) => doc?.progression?.resume?.scene;
const flagIn = (doc, name) => doc?.world_flags?.[`flag_f080_${name}`];

function gate() {
  let open;
  let arrive;
  const opened = new Promise((r) => { open = r; });
  const entered = new Promise((r) => { arrive = r; });
  return { entered, open: () => open(), pass: async () => { arrive(); await opened; } };
}

// 假的計時器：只有手動觸發才會到。fire(ms) 只觸發等待時間是 ms 的那幾個。記下節拍計時器同時最多幾支
function fakeTimers() {
  const t = { list: [], next: 1, maxTicks: 0, fired: 0, clock: null };
  t.setTimer = (fn, ms) => {
    const id = t.next++;
    t.list.push({ id, fn, ms, at: t.clock?.t ?? 0 });
    t.maxTicks = Math.max(t.maxTicks, t.list.filter((x) => x.ms === TICK).length);
    return id;
  };
  t.clearTimer = (id) => { t.list = t.list.filter((x) => x.id !== id); };
  t.fire = (ms) => {
    const due = t.list.filter((x) => x.ms === ms);
    t.list = t.list.filter((x) => x.ms !== ms);
    for (const x of due) x.fn();
  };
  t.ticksPending = () => t.list.filter((x) => x.ms === TICK).length;
  return t;
}

function fakeBackend() {
  const base = memoryAdapter();
  const a = {
    map: base.map,
    beforeWrite: null,
    read: base.read,
    get doc() { const raw = base.map.get('main'); return raw ? JSON.parse(raw) : null; },
    async update(fn, key = 'main') {
      const out = fn(base.map.get(key) ?? null);
      const put = out?.puts?.find(([k]) => k === 'main');
      if (put) {
        try { await a.beforeWrite?.(JSON.parse(put[1])); } catch (err) { return { ok: false, status: 'rejected', reason: err.message }; }
      }
      for (const [k, v] of out?.puts || []) base.map.set(k, v);
      return out?.result;
    },
  };
  return a;
}

// 假的輸入服務：記下現在綁著的畫布和文件，解除函式被叫幾次
function fakeInput(events) {
  const input = {
    owner: 'boot', active: new Set(), releaseCalls: 0, releaseOrder: [], onRelease: null,
    setOwner(next) { this.owner = next; events.push(`owner:${next}`); },
    escLog() { return []; },
    bind(kind) {
      const item = { kind };
      this.active.add(item);
      const release = () => { this.releaseCalls++; this.releaseOrder.push(kind); this.active.delete(item); this.onRelease?.(kind); };
      release.tick = () => {};
      return release;
    },
    bindCanvas() { return this.bind('canvas'); },
    attachDocument() { return this.bind('document'); },
  };
  return input;
}

// 假的畫面更新服務：push() 推一幀，每個訂閱的函式叫一次
function fakeFrame() {
  const subs = new Set();
  return { subs, onFrame(fn) { subs.add(fn); return () => subs.delete(fn); }, push(dt = 16) { for (const fn of [...subs]) fn(dt, 0); } };
}

const services = [];
after(() => { for (const s of services) s.close(); });

// 一個第 80 層，場景自己登記：
//   add(id, { onLoad, onMount(svc, context, slot), instance, unmount(context), bind })
//   bind：掛載時綁畫布、綁文件、訂閱每幀（解除函式都不自己呼叫）
function makeWorld({ controllerOptions = {} } = {}) {
  const backend = fakeBackend();
  const timers = fakeTimers();
  const clock = { t: 0 };
  timers.clock = clock;
  const vis = { visible: true, subs: new Set(), set(v) { this.visible = v; for (const fn of [...this.subs]) fn(v); } };
  const log = {
    info(...args) { this.infos.push(args.join(' ')); }, warn(...args) { this.warns.push(args.join(' ')); }, error(...args) { this.errs.push(args.join(' ')); },
    timings: [], infos: [], warns: [], errs: [],
  };
  const save = createSaveService({ adapter: backend, handle: () => 'Tester', log });
  services.push(save);
  const events = [];
  const settings = { subs: new Set(), get() {}, set() {}, onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn); } };
  const input = fakeInput(events);
  const frame = fakeFrame();
  const ui = {
    errors: [], toasts: [], cleared: 0, splashShown: false,
    toast(text) { this.toasts.push(text); },
    splash() { this.splashShown = true; },
    hideSplash() { this.splashShown = false; },
    clearError() { this.cleared += 1; },
    closeMenu() {},
    menuSubs: new Set(),
    onMenuChange(fn) { this.menuSubs.add(fn); return () => this.menuSubs.delete(fn); },
    error(text, actions) { events.push(`screen:${text.slice(0, 8)}`); this.errors.push({ text, actions, owner: input.owner }); },
  };
  const env = {
    urls: [], opened: [], reloads: [],
    setUrl(floor, scene) { this.urls.push(`${floor}/${scene}`); },
    setTitle() {},
    createSlot: () => ({ removed: false, removes: 0, remove() { this.removed = true; this.removes += 1; } }),
    openUrl(url) { this.opened.push(url); },
    reload(target) { this.reloads.push(target); },
    now: () => clock.t,
    sleep: () => never(),
    isVisible: () => vis.visible,
    onVisibleChange(fn) { vis.subs.add(fn); return () => vis.subs.delete(fn); },
  };
  const stats = {};
  const probes = {};
  const scenes = {};
  const add = (id, { onLoad, onMount, instance = {}, unmount, bind = false } = {}) => {
    const s = { mounts: 0, unmounts: 0, frames: 0, slot: null };
    stats[id] = s;
    probes[id] = { services: null, context: null };
    scenes[id] = {
      title: id,
      safe_point: id,
      load: async () => {
        await onLoad?.();
        return {
          async mount(slot, svc, context) {
            s.mounts += 1;
            s.slot = slot;
            probes[id].services = svc;
            probes[id].context = context;
            if (bind) {
              svc.input.bindCanvas({ id }, {});
              svc.input.attachDocument({ id }, {});
              svc.frame.onFrame(() => { s.frames += 1; });
            }
            await onMount?.(svc, context, slot);
            const members = {};
            for (const key of Object.keys(instance)) {
              const value = instance[key];
              members[key] = typeof value === 'function' ? (...args) => { events.push(`${id}:${key}`); return value.apply(members, args); } : value;
            }
            return {
              focus() { events.push(`${id}:focus`); },
              ...members,
              unmount() {
                s.unmounts += 1;
                events.push(`${id}:unmount`);
                if (unmount) return unmount(context);
                return context.scope.close();
              },
            };
          },
        };
      },
    };
  };
  const FLOORS = { 80: { floor: 80, title: '測試層', entry: 'town', scenes } };
  const resolveDestination = (floor, sceneId) => {
    if (typeof floor !== 'number' && typeof floor !== 'string') return null;
    if (sceneId !== undefined && sceneId !== null && typeof sceneId !== 'string') return null;
    const def = FLOORS[floor];
    if (!def) return null;
    if (sceneId === undefined || sceneId === null) return { floor: Number(floor), scene: def.entry };
    return Object.hasOwn(def.scenes, sceneId) ? { floor: Number(floor), scene: sceneId } : null;
  };
  const controller = createTravelController({
    host: { append() {} },
    ui, input, save, log, env, createScope,
    frame, settings, session: {},
    registry: { FLOORS, resolveDestination },
    legacyUrlFor: (floor) => `legacy/${floor}`,
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
    retireLimitMs: LIMIT, retireTickMs: TICK,
    ...controllerOptions,
  });
  const where = () => controller.current && `${controller.current.floor}/${controller.current.scene}`;
  return { controller, backend, save, ui, input, frame, settings, env, log, stats, probes, timers, clock, vis, events, add, where };
}

// 走 n 拍：每拍時鐘走 dt 毫秒，觸發節拍計時器，再讓微任務跑完
async function ticks(w, n = 1, dt = TICK) {
  for (let i = 0; i < n; i++) {
    w.clock.t += dt;
    w.timers.fire(TICK);
    await flush();
  }
}
const lastTravel = (w) => w.controller.lastTravel;
const halted = (w) => lastTravel(w)?.status === 'halted';
const lastScreen = (w) => w.ui.errors.at(-1);
const pressOf = (screen, label) => screen.actions.find(([l]) => l === label)?.[1];

const HALTED_TEXT = /場景沒有在時間內收好，這一頁先停在這裡/;
const HALTED_PLAIN = /請重新載入頁面；最後幾秒的進度可能沒有存到。$/;
// 定案的兩句，逐字
const HALTED_PLAIN_EXACT = '場景沒有在時間內收好，這一頁先停在這裡。請重新載入頁面；最後幾秒的進度可能沒有存到。';
const HALTED_WRITING_EXACT = '場景沒有在時間內收好，這一頁先停在這裡。有一筆進度正在保存，還不確定有沒有存到。請重新載入頁面。';
const HALTED_WRITING = /有一筆進度正在保存，還不確定有沒有存到。請重新載入頁面。$/;

// 讓寫指定場景的安全點時停住
function holdCommit(w, sceneId, { fail = false } = {}) {
  const g = gate();
  w.backend.beforeWrite = async (next) => {
    if (sceneInDoc(next) === sceneId) { await g.pass(); if (fail) throw new Error('寫入被拒'); }
  };
  return g;
}

// ── 這一頁停下來之後的八條不變式（每一格都跑）──
// opts.promises：測試手上還沒結束的換層；url、doc：期望的網址和存檔裡的續玩位置；
// opts.writing：停下來當下有一筆安全點正在寫；opts.phase：'halted'（預設）或 'leaving'（按了「重新載入」）；
// opts.alive：這一頁終止之後仍然是目前場景的 id（按「重新載入」的入口維持原本的行為，不收掉它）
async function assertEnded(w, { promises = [], url, doc, writing = false, phase = 'halted', alive = [] } = {}) {
  const status = phase;
  // 5. 每一趟換層的 Promise 都結束了
  const settled = await Promise.race([Promise.allSettled(promises).then(() => 'done'), new Promise((r) => setTimeout(() => r('stuck'), 400))]);
  assert.equal(settled, 'done', '還有換層一直在等');
  await flush();
  assert.equal(lastTravel(w).status, status, '8. lastTravel 的狀態');
  const before = { mounts: Object.fromEntries(Object.entries(w.stats).map(([k, v]) => [k, v.mounts])), frames: Object.fromEntries(Object.entries(w.stats).map(([k, v]) => [k, v.frames])), toasts: w.ui.toasts.length };
  const eventsBefore = w.events.length;
  // 1. 沒有場景能寫存檔
  const docBefore = JSON.stringify(w.backend.doc);
  for (const [id, probe] of Object.entries(w.probes)) {
    if (!probe.services || alive.includes(id)) continue;
    const res = await probe.services.save.request('flag.set', { name: `probe_${id}`, value: true });
    assert.notEqual(res?.ok, true, `1. ${id} 還能寫存檔`);
    assert.equal(flagIn(w.backend.doc, `probe_${id}`), undefined, `1. ${id} 的旗標寫進了存檔`);
    assert.equal(probe.services.travel.request(80, 'town'), false, `1. ${id} 還能要求換層`);
    assert.equal(probe.context.signal.aborted, true, `1. ${id} 的取消訊號沒有中止`);
  }
  assert.equal(JSON.stringify(w.backend.doc), docBefore, '1. 存檔內容變了');
  // 2. 沒有場景收得到畫面更新、提示
  w.frame.push();
  for (const [id, probe] of Object.entries(w.probes)) {
    if (!probe.services || alive.includes(id)) continue;
    probe.services.ui.toast(`probe ${id}`);
  }
  for (const id of Object.keys(w.stats)) if (!alive.includes(id)) assert.equal(w.stats[id].frames, before.frames[id], `2. ${id} 還收得到畫面更新`);
  assert.equal(w.ui.toasts.length, before.toasts, '2. 提示還能顯示');
  assert.equal(w.events.slice(eventsBefore).filter((e) => /:(activate|focus)$/.test(e)).length, 0, '2. 還有場景收到 activate 或 focus');
  // 3. 沒有新的掛載
  assert.equal(await w.controller.travel(80, 'town'), false, '3. 還能換層');
  for (const id of Object.keys(w.stats)) assert.equal(w.stats[id].mounts, before.mounts[id], `3. ${id} 多掛了一次`);
  // 4. 畫面是這一頁自己畫的那一張，按鈕有用
  const screen = lastScreen(w);
  if (phase === 'halted') {
    assert.equal(screen.text, writing ? HALTED_WRITING_EXACT : HALTED_PLAIN_EXACT, '4. 畫面的字逐字照定案的那兩句');
    assert.match(screen.text, HALTED_TEXT, '4. 畫面');
    assert.ok(!/繼續|保存的地方/.test(screen.text), '4. 畫面不保證重新載入之後從哪裡繼續');
    assert.match(screen.text, writing ? HALTED_WRITING : HALTED_PLAIN, writing ? '4. 有一筆正在寫的版本' : '4. 沒有正在寫的版本');
    assert.ok(pressOf(screen, '重新載入'), '4. 要有「重新載入」');
    assert.ok(pressOf(screen, '開原本的單層網址'), '4. 要有「開原本的單層網址」');
    const reloads = w.env.reloads.length;
    pressOf(screen, '重新載入')();
    pressOf(screen, '重新載入')();
    assert.equal(w.env.reloads.length, reloads + 2, '4. 「重新載入」一直有用');
  } else {
    assert.match(screen.text, /正在重新載入/);
  }
  // 6. 網址等於最後一筆寫成功的安全點（離開中是前往的目的地）
  assert.equal(w.env.urls.at(-1), url, '6. 網址');
  if (doc !== undefined) assert.equal(sceneInDoc(w.backend.doc), doc, '6. 存檔裡的續玩位置');
  // 7. 同一次掛載的 unmount() 最多一次；節拍計時器沒有留著
  for (const [id, s] of Object.entries(w.stats)) assert.ok(s.unmounts <= 1, `7. ${id} 的 unmount() 被叫了 ${s.unmounts} 次`);
  assert.equal(w.timers.ticksPending(), 0, '7. 停下來之後不該還有節拍計時器');
  // 8. 之後再叫換層，lastTravel 仍是這個狀態
  assert.equal(lastTravel(w).status, status);
}

// ══ 一、期限用的常數和算法 ══

test('期限和節拍是具名常數：預設 3000 毫秒、250 毫秒，建立控制器時可以換掉', OPTS, () => {
  assert.equal(travelModule.RETIRE_LIMIT_MS, 3000);
  assert.equal(travelModule.RETIRE_TICK_MS, 250);
});

// 只替換時鐘與計時器，讓控制器自己取預設值。第一拍少 1 毫秒時能分辨 2999 和 3000。
for (const firstMs of [250, 249]) {
  test(`控制器預設值：一拍 250、累計到 3000 後下一拍才判（首拍 ${firstMs}）`, OPTS, async () => {
    const w = makeWorld({ controllerOptions: { retireLimitMs: undefined, retireTickMs: undefined } });
    w.add('town');
    w.add('stuck', { unmount: never });
    await w.controller.travel(80, 'stuck');
    const toTown = w.controller.travel(80, 'town');
    await flush();
    assert.equal(w.timers.ticksPending(), 1, '第一支計時器應排在 250 毫秒');
    await ticks(w, 1, firstMs);
    await ticks(w, 11);
    if (firstMs === 249) {
      assert.equal(halted(w), false, '累計 2999，不得判定');
      await ticks(w, 1, 1);
    }
    assert.equal(halted(w), false, '剛累計到 3000，不得判定');
    assert.equal(w.timers.ticksPending(), 1, '還要等下一拍');
    await ticks(w);
    assert.equal(halted(w), true, '已滿 3000 的下一拍應判定');
    assert.equal(await toTown, false);
    assert.equal(w.timers.ticksPending(), 0);
  });
}

test('換掉期限和節拍：期限 1000、一拍 100，第 11 拍才判', OPTS, async () => {
  const w = makeWorld({ controllerOptions: { retireLimitMs: 1000, retireTickMs: 100 } });
  w.add('town', { unmount: never });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await flush();
  for (let i = 1; i <= 10; i++) { w.clock.t += 100; w.timers.fire(100); await flush(); }
  assert.equal(halted(w), false, '第 10 拍累計到 1000：只記下已經到了，不判');
  w.clock.t += 100; w.timers.fire(100); await flush();
  assert.equal(halted(w), true);
  assert.equal(await toArena, false);
});

// ══ 二、五組時序（舊場景的綁定和訂閱在期限到了之後都收回）══

// 場景綁畫布、綁文件、訂閱每幀，卸載時卡住
function stuckWorld({ unmount, onMount, bind = true } = {}) {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  w.add('dock');
  w.add('stuck', { bind, unmount, onMount });
  return w;
}
const bindingsLeft = (w) => ({ active: w.input.active.size, subs: w.frame.subs.size });

test('場景的 unmount() 不自己解除、也不回來：期限到了，畫布、文件、每幀訂閱都收回，推一幀舊場景的函式不再被叫，這一頁停下來', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  assert.deepEqual(bindingsLeft(w), { active: 2, subs: 1 });
  w.frame.push();
  assert.equal(w.stats.stuck.frames, 1);
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK - 1);
  assert.equal(halted(w), false, '期限還沒到');
  assert.deepEqual(bindingsLeft(w), { active: 2, subs: 1 }, '期限到之前不動它的綁定');
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  w.frame.push();
  assert.equal(w.stats.stuck.frames, 1, '推一幀，舊場景的更新函式不再被叫到');
  assert.equal(await toTown, false);
  assert.equal(w.stats.stuck.unmounts, 1);
  await assertEnded(w, { promises: [toTown], url: '80/stuck', doc: 'stuck' });
});

test('場景在 unmount() 裡自己先解除，之後才卡住：期限到了這一頁停下來，沒有東西要解除', OPTS, async () => {
  const w = stuckWorld({ unmount: async (ctx) => { await ctx.scope.close(); await never(); } });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 }, '自己先解除了');
  await ticks(w, HALT_TICK - 1);
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
  await assertEnded(w, { promises: [toTown], url: '80/stuck', doc: 'stuck' });
});

test('對照：正常卸載前後完全不變：綁定都收了、沒有逾時、沒有畫面、沒有節拍計時器留著', OPTS, async () => {
  const w = stuckWorld({});
  await w.controller.travel(80, 'stuck');
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  assert.equal(w.ui.errors.length, 0);
  assert.equal(lastTravel(w).status, 'ok');
  assert.equal(w.timers.ticksPending(), 0);
  assert.equal(w.stats.stuck.unmounts, 1);
  assert.equal(w.input.releaseCalls, 2, '每個綁定的解除函式只被叫一次');
  assert.equal(w.where(), '80/town');
});

// scope 裡的清理函式卡住。登記得早的最後才輪到，登記得晚的最先輪到
test('scope 裡比較早登記的清理卡住（它最後才輪到）：期限到了這一頁停下來，綁定在那之前就已經解除', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  // 場景自己的清理函式在綁定之前登記：比服務的解除函式早登記，最後才輪到
  w.add('stuck', { onMount: async (svc, ctx) => {
    ctx.scope.defer(() => never());
    svc.input.bindCanvas({}, {});
    svc.input.attachDocument({}, {});
    svc.frame.onFrame(() => {});
  } });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 }, '後登記的先清：綁定先解除了，卡住的最後才輪到');
  await ticks(w, HALT_TICK - 1);
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
  await assertEnded(w, { promises: [toTown], url: '80/stuck', doc: 'stuck' });
});

test('scope 裡比較晚登記的清理卡住（它最先輪到）：綁定輪不到，期限到了由主程式照清單收回，之後 scope 再解除也不重複', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  const hold = gate();
  w.add('stuck', { bind: true, onMount: async (svc, ctx) => { ctx.scope.defer(() => hold.pass()); } });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  assert.deepEqual(bindingsLeft(w), { active: 2, subs: 1 }, '卡住的最先輪到，後面的解除函式輪不到');
  w.frame.push();
  assert.equal(w.stats.stuck.frames, 1);
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  w.frame.push();
  assert.equal(w.stats.stuck.frames, 1, '推一幀，舊場景的函式不再被叫');
  assert.equal(w.input.releaseCalls, 2);
  assert.deepEqual(w.input.releaseOrder, ['document', 'canvas'], '清單照後登記的先解除');
  hold.open(); // 卡住的後來放行：scope 再把剩下的清一次
  await flush();
  assert.equal(w.input.releaseCalls, 2, '同一個解除函式被清單和 scope 各叫一次，只真的解除一次');
  assert.equal(await toTown, false);
  await assertEnded(w, { promises: [toTown], url: '80/stuck', doc: 'stuck' });
});

// ══ 三、另外三條進入收拾的路 ══

test('被取代、還在掛載中的場景：scope 當場關，mount() 之後才回來，補叫的 unmount() 卡住，期限到了這一頁停下來', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  const mounting = gate();
  w.add('late', { bind: true, onMount: async () => { await mounting.pass(); }, unmount: never });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await mounting.entered;
  const toArena = w.controller.travel(80, 'arena');
  await flush();
  assert.equal(await toArena, true, '被取代時 scope 當場關完，後面的請求不用等它的 mount()');
  mounting.open();
  await flush();
  assert.equal(w.stats.late.unmounts, 1, '晚回來的實例補叫一次 unmount()');
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toLate, false);
  await assertEnded(w, { promises: [toLate, toArena], url: '80/arena', doc: 'arena', alive: [] });
});

test('掛載失敗的收尾裡 scope 的清理卡住：期限到了這一頁停下來，那一趟回 false', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('bad', { onMount: async (svc, ctx) => { ctx.scope.defer(() => never()); throw new Error('掛載失敗了'); } });
  await w.controller.travel(80, 'town');
  const toBad = w.controller.travel(80, 'bad');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toBad, false);
  await assertEnded(w, { promises: [toBad], url: '80/town', doc: 'town' });
});

test('寫入失敗的收尾裡 unmount() 卡住：期限到了這一頁停下來，不再回退，那一趟回 false', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena', { unmount: never });
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena', { fail: true });
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  commit.open();
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toArena, false);
  assert.equal(w.stats.town.mounts, 1, '沒有自動回退到上一個場景');
  await assertEnded(w, { promises: [toArena], url: '80/town', doc: 'town' });
});

test('期限到的那一刻（同一個同步段裡）：存檔授權、輸入綁定、每幀訂閱都已經收回，畫面已經換成停下來的那一張', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const svc = w.probes.stuck.services;
  void w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK - 1);
  w.clock.t += TICK;
  w.timers.fire(TICK); // 不讓出事件迴圈：下面全是同一個同步段裡的狀態
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  assert.equal(halted(w), true);
  assert.match(lastScreen(w).text, HALTED_TEXT);
  const res = await svc.save.request('flag.set', { name: 'late', value: true });
  assert.equal(res.ok, false);
  assert.equal(res.status, 'revoked');
});

// ══ 四、期限的七列（假時鐘）══

test('期限一：unmount() 2000 毫秒，之後 scope 還沒關完：第 13 拍判', OPTS, async () => {
  const w = makeWorld();
  const slowUnmount = gate();
  const scopeHold = gate();
  w.add('town');
  w.add('arena');
  w.add('slow', { onMount: async (svc, ctx) => { ctx.scope.defer(() => scopeHold.pass()); }, unmount: async (ctx) => { await slowUnmount.pass(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'slow');
  const toArena = w.controller.travel(80, 'arena');
  await slowUnmount.entered;
  await ticks(w, 8); // 2000
  slowUnmount.open();
  await flush();
  await ticks(w, HALT_TICK - 8 - 1);
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toArena, false);
});

// 被取代的場景：mount() 還沒回來就被取代。scope 一開始就在關（卡在 scopeHold）
function supersededWorld({ scopeHold, unmount = never } = {}) {
  const w = makeWorld();
  w.mounting = gate();
  w.add('town');
  w.add('late', { onMount: async (svc, ctx) => { if (scopeHold) ctx.scope.defer(() => scopeHold.pass()); await w.mounting.pass(); }, unmount });
  w.add('arena', { bind: true });
  w.add('dock', { bind: true });
  return w;
}

test('期限二：被取代時 scope 開始關；實例 2000 回來、unmount() 開始；scope 2500 關完；unmount() 一直不完：scope 關完後最新的請求照常掛載進場；第 13 拍判，只逾時一次，進場的場景被收掉，所有換層結束', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  const toArena = w.controller.travel(80, 'arena');
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  await ticks(w, 8);
  w.mounting.open();
  await flush();
  assert.equal(w.stats.late.unmounts, 1);
  await ticks(w, 2);
  scopeHold.open(); // 2500：scope 關完，晚回來的實例的 unmount() 還在卡
  await flush();
  assert.equal(await toDock, true, '晚回來的補卸載還在卡、scope 已經關完：最新的請求照常掛載、進場');
  assert.equal(w.where(), '80/dock');
  assert.equal(w.stats.dock.mounts, 1);
  assert.equal(w.stats.arena.mounts, 0, '被最新的請求取代的那一個沒有掛載');
  assert.equal(halted(w), false);
  const svc = w.probes.dock.services;
  assert.equal(w.probes.dock.context.signal.aborted, false);
  await ticks(w, HALT_TICK - 10 - 1);
  assert.equal(halted(w), false, '期限還沒到');
  assert.equal(w.where(), '80/dock');
  await ticks(w, 1);
  assert.equal(halted(w), true, '第 13 拍判');
  assert.equal(w.where(), null, '已經進場的場景被收掉');
  assert.equal(w.stats.dock.unmounts, 1, '收到 unmount()');
  assert.equal(w.probes.dock.context.signal.aborted, true, '收到取消訊號');
  assert.equal((await svc.save.request('flag.set', { name: 'x', value: true })).status, 'revoked', '存檔請求回 revoked');
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 }, '綁定和訂閱都收回');
  assert.equal(await toArena, false, '被後面的請求取代');
  assert.equal(await toLate, false);
  assert.equal(w.log.warns.filter((m) => /沒有在時間內收好/.test(m)).length, 1, '只逾時一次、一筆警告');
  await assertEnded(w, { promises: [toLate, toArena, toDock], url: '80/dock', doc: 'dock' });
});

test('期限三：同上，scope 一直不放：第 13 拍判，後面的請求同時結束', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  const toArena = w.controller.travel(80, 'arena');
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  await ticks(w, 8);
  w.mounting.open();
  await flush();
  await ticks(w, HALT_TICK - 8 - 1);
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.deepEqual(await Promise.all([toLate, toArena, toDock]), [false, false, false]);
});

test('期限四：scope 逾時之後實例才回來、unmount() 卡住：不再有新的計時器，unmount() 被叫一次', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  void w.controller.travel(80, 'arena');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  w.mounting.open(); // 3200：實例才回來
  await flush();
  assert.equal(w.stats.late.unmounts, 1, '晚回來的實例照樣補卸載一次');
  assert.equal(w.timers.ticksPending(), 0, '不再有新的計時器');
  await ticks(w, 5);
  assert.equal(w.stats.late.unmounts, 1);
  assert.equal(w.ui.errors.filter((e) => HALTED_TEXT.test(e.text)).length, 1, '畫面只畫一次');
  assert.equal(await toLate, false);
});

test('期限五：同第二列，但後面只有取代它的那一個請求：scope 關完後它照常掛載進場；第 13 拍判，它被收掉（取消訊號、unmount()、revoked、綁定訂閱收回），沒有新的掛載和寫入', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  const toArena = w.controller.travel(80, 'arena');
  await flush();
  await ticks(w, 8);
  w.mounting.open();
  await flush();
  await ticks(w, 2);
  scopeHold.open();
  await flush();
  assert.equal(await toArena, true, 'scope 關完了、晚回來的實例還在卸載：下一個場景照常掛載進場');
  assert.equal(w.where(), '80/arena');
  assert.equal(w.stats.late.unmounts, 1, '這段時間晚回來的實例的 unmount() 還在跑：兩個場景的程式同時活著');
  assert.equal(w.stats.arena.mounts, 1);
  assert.equal(halted(w), false);
  const svc = w.probes.arena.services;
  await ticks(w, HALT_TICK - 10 - 1);
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(w.where(), null, '進場的場景被收掉');
  assert.equal(w.stats.arena.unmounts, 1, '收到 unmount()');
  assert.equal(w.probes.arena.context.signal.aborted, true, '收到取消訊號');
  assert.equal((await svc.save.request('flag.set', { name: 'x', value: true })).status, 'revoked');
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  assert.equal(await toLate, false);
  const mounts = w.stats.arena.mounts;
  assert.equal(await w.controller.travel(80, 'arena'), false, '停下來之後沒有新的掛載');
  assert.equal(w.stats.arena.mounts, mounts);
  await assertEnded(w, { promises: [toLate, toArena], url: '80/arena', doc: 'arena' });
});

test('期限六：scope 很快關完，mount() 5000 毫秒才回來，unmount() 正常：不停，下一個場景照常進場，晚回來的實例被卸載一次', OPTS, async () => {
  const w = supersededWorld({ unmount: null });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  const toArena = w.controller.travel(80, 'arena');
  assert.equal(await toArena, true, '下一個場景照常進場');
  assert.equal(w.timers.ticksPending(), 0, '沒有收拾工作在跑的時候，碼錶不走');
  await ticks(w, 20); // 5000 毫秒過去了
  assert.equal(halted(w), false);
  w.mounting.open();
  await flush();
  assert.equal(await toLate, false);
  assert.equal(w.stats.late.unmounts, 1, '晚回來的實例被卸載一次');
  assert.equal(halted(w), false);
  assert.equal(lastTravel(w).status, 'ok');
  assert.equal(w.timers.ticksPending(), 0);
  assert.equal(w.where(), '80/arena');
});

test('期限七：兩個不同的掛載都卡住：各自的綁定都收回，畫面只畫一次，警告每次掛載最多一筆', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { bind: true, unmount: never });
  const mounting = gate();
  w.add('late', { bind: true, onMount: async (svc, ctx) => { await mounting.pass(); }, unmount: never });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await flush();
  await ticks(w, 2);
  const toArena = w.controller.travel(80, 'arena');
  mounting.open();
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(w.timers.ticksPending(), 0, '另一個掛載的節拍也停掉了');
  await ticks(w, 2);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  assert.equal(w.ui.errors.filter((e) => HALTED_TEXT.test(e.text)).length, 1, '畫面只畫一次');
  assert.ok(w.log.warns.filter((m) => /逾時|期限|沒有在時間內/.test(m)).length <= 2, '警告每次掛載最多一筆');
  await Promise.allSettled([toLate, toArena]);
});

// ══ 五、節拍的算法 ══

test('時鐘一次跳很遠（5000 毫秒）只算一拍：不判逾時；累計仍然要 12 拍才到，第 13 拍才判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 1, 5000);
  assert.equal(halted(w), false, '同步卡住 5 秒，只算一拍');
  await ticks(w, 10); // 共 11 拍
  assert.equal(halted(w), false);
  await ticks(w, 1); // 第 12 拍：累計 3000，只記下已經到了
  assert.equal(halted(w), false);
  await ticks(w, 1); // 第 13 拍：還沒收完才判
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('累計到期限的那一拍不判；下一拍之前收完就不算逾時（收尾的後續步驟會讓出事件迴圈）', OPTS, async () => {
  const w = makeWorld();
  const hold = gate();
  w.add('town');
  w.add('arena');
  // 卸載先卡在 hold，放行之後 scope 的清理還要讓出一次事件迴圈才完成
  w.add('slow', { onMount: async (svc, ctx) => { ctx.scope.defer(async () => { await flush(); }); }, unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'slow');
  const toArena = w.controller.travel(80, 'arena');
  await hold.entered;
  await ticks(w, 12); // 累計到 3000：達到，不判
  assert.equal(halted(w), false);
  hold.open();
  await flush();
  await flush();
  await ticks(w, 1);
  assert.equal(halted(w), false, '下一拍來的時候已經收完');
  assert.equal(await toArena, true);
  assert.equal(w.timers.ticksPending(), 0);
});

test('累計到期限之後、下一拍還沒收完：才判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 12);
  assert.equal(halted(w), false);
  assert.equal(w.timers.ticksPending(), 1, '同一次掛載同時只有一支計時器');
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('頁面看不見的時候不累計也不判；回到看得見的第一拍不把看不見的那一段算進去', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 11); // 2750
  w.vis.set(false);
  await ticks(w, 100); // 看不見：每拍照常來，不加、不判
  assert.equal(halted(w), false);
  w.clock.t += 600; // 看不見的時候又過了一段，計時器被凍住沒有來
  w.vis.set(true); // 回到看得見：上一拍的時間設成現在
  await ticks(w, 1, 10); // 回來的第一拍只過了 10 毫秒：加 10，累計 2760
  await ticks(w, 1); // 3010：達到，不判
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('累計到期限之後頁面轉到背景：背景的拍既不加也不判；回到前景之後下一個看得見的拍還沒收完才判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 12); // 3000：已到
  w.vis.set(false);
  await ticks(w, 10);
  assert.equal(halted(w), false, '看不見時既不加也不判');
  w.vis.set(true);
  assert.equal(halted(w), false, '回到看得見本身不判');
  await ticks(w, 1);
  assert.equal(halted(w), false, '回到看得見之後的第一拍不判');
  await ticks(w, 1);
  assert.equal(halted(w), true, '下一個看得見的拍還沒收完才判');
  assert.equal(await toTown, false);
});

test('收拾途中節拍被放慢（每拍隔 1 秒）和整個凍住很久再恢復：每拍最多算一拍，凍住的時間不算；恢復之後把剩下的時間用完才判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 4, 1000); // 放慢：每拍隔 1 秒，累計 1000
  w.clock.t += 60000; // 整個凍住一分鐘，計時器沒有來
  await ticks(w, 7); // 恢復：累計 2750（第一拍只算一拍）
  assert.equal(halted(w), false);
  await ticks(w, 1); // 第 12 拍：到 3000
  assert.equal(halted(w), false);
  await ticks(w, 1); // 第 13 拍
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('已經到期限的掛載收完之後又有新的收拾工作（晚回來的實例補卸載）：第一拍只累計不判，第二拍還沒收完才判；其間收完就不判', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  void w.controller.travel(80, 'arena');
  await flush();
  await ticks(w, 12); // scope 一直關不完：累計 3000，已到
  assert.equal(halted(w), false);
  scopeHold.open(); // 在下一拍之前收完
  await flush();
  assert.equal(w.timers.ticksPending(), 0);
  await ticks(w, 3);
  assert.equal(halted(w), false, '下一拍之前收完，不算逾時');
  w.mounting.open(); // 新的收拾工作開始：它是這一次掛載的第二段，卸載一直不完
  await flush();
  assert.equal(w.timers.ticksPending(), 1);
  await ticks(w, 1);
  assert.equal(halted(w), false, '新的一段第一拍不能直接判掉');
  await ticks(w, 1);
  assert.equal(halted(w), true, '也不能永遠不判');
  assert.equal(await toLate, false);
});


test('env 沒有提供頁面看不看得見的函式：當成一直看得見，照常累計、第 13 拍判', OPTS, async () => {
  const w = makeWorld();
  delete w.env.isVisible;
  delete w.env.onVisibleChange;
  w.add('town');
  w.add('arena');
  w.add('stuck', { unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK - 1);
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('主程式頁面把看得見和看不見接進 env：isVisible 讀 visibilityState、onVisibleChange 聽 visibilitychange', () => {
  const source = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  assert.ok(/isVisible\s*[:(]/.test(source), 'env 要有 isVisible');
  assert.ok(source.includes('visibilityState'));
  assert.ok(/onVisibleChange\s*[:(]/.test(source), 'env 要有 onVisibleChange');
  assert.ok(source.includes('visibilitychange'));
});
// ══ 六、期限之後才回來：不能再動到畫面、存檔、網址、lastTravel，也不能改變「這一頁已經停下來」══

async function snapshot(w) {
  return JSON.stringify({ errors: w.ui.errors.length, last: lastTravel(w), urls: w.env.urls, owner: w.input.owner, doc: w.backend.doc, toasts: w.ui.toasts, opened: w.env.opened, reloads: w.env.reloads.length, splash: w.ui.splashShown, cleared: w.ui.cleared });
}

async function haltedWith({ unmount, scopeHold, mounting } = {}) {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  w.add('stuck', { bind: true, unmount, onMount: async (svc, ctx) => { if (scopeHold) ctx.scope.defer(() => scopeHold.pass()); if (mounting) await mounting.pass(); } });
  return w;
}

test('期限之後 unmount() 才完成：畫面、存檔、網址、lastTravel、操作權都不變，這一頁仍然是停下來的', OPTS, async () => {
  const hold = gate();
  const w = await haltedWith({ unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  const before = await snapshot(w);
  const lastBefore = structuredClone(lastTravel(w));
  hold.open();
  await flush();
  await flush();
  assert.equal(await snapshot(w), before);
  assert.deepEqual(lastTravel(w), lastBefore, 'lastTravel 整筆不變');
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
  assert.equal(w.timers.ticksPending(), 0);
});

test('期限之後 unmount() 才丟錯：畫面、存檔、網址、lastTravel、操作權都不變，錯誤被接住', OPTS, async () => {
  const hold = gate();
  const w = await haltedWith({ unmount: async () => { await hold.pass(); throw new Error('卸載晚了又出錯'); } });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  const before = await snapshot(w);
  const lastBefore = structuredClone(lastTravel(w));
  hold.open();
  await flush();
  await flush();
  assert.equal(await snapshot(w), before);
  assert.deepEqual(lastTravel(w), lastBefore, 'lastTravel 整筆不變');
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('期限之後 scope 才關完：畫面、存檔、網址、lastTravel、操作權都不變', OPTS, async () => {
  const hold = gate();
  const w = await haltedWith({ scopeHold: hold });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  const before = await snapshot(w);
  const lastBefore = structuredClone(lastTravel(w));
  hold.open();
  await flush();
  await flush();
  assert.equal(await snapshot(w), before);
  assert.deepEqual(lastTravel(w), lastBefore, 'lastTravel 整筆不變');
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('期限之後晚回來的 mount()：照樣只補卸載一次；畫面、存檔、網址、lastTravel 都不變', OPTS, async () => {
  const w = makeWorld();
  const mounting = gate();
  const scopeHold = gate();
  w.add('town');
  w.add('arena');
  w.add('late', { onMount: async (svc, ctx) => { ctx.scope.defer(() => scopeHold.pass()); await mounting.pass(); }, bind: true });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await mounting.entered;
  void w.controller.travel(80, 'arena');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  const before = await snapshot(w);
  const lastBefore = structuredClone(lastTravel(w));
  mounting.open();
  await flush();
  await flush();
  assert.equal(w.stats.late.unmounts, 1, '晚回來的實例補卸載一次');
  assert.equal(await snapshot(w), before);
  assert.deepEqual(lastTravel(w), lastBefore, 'lastTravel 整筆不變');
  assert.equal(halted(w), true);
  assert.equal(await toLate, false);
});

// ══ 七、解除函式清單 ══

test('清單：其中一個解除函式丟錯，其他的照樣解除，這一頁照樣停下來', OPTS, async () => {
  const w = makeWorld();
  const hold = gate();
  w.add('town');
  w.add('arena');
  w.add('stuck', { bind: true, onMount: async (svc, ctx) => { ctx.scope.defer(() => hold.pass()); } });
  await w.controller.travel(80, 'stuck');
  let n = 0;
  w.input.onRelease = () => { n += 1; if (n === 1) throw new Error('解除時出錯'); }; // 清單照後登記先解除的順序，第一個叫到的會丟錯
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 }, '丟錯的那個之外，其他的也都解除了');
  assert.ok(w.log.warns.some((m) => /解除/.test(m)), '錯誤記一筆警告');
  assert.equal(await toTown, false);
});

test('清單：同一個解除函式被清單和 scope 各叫一次無害，只真的解除一次', OPTS, async () => {
  const w = stuckWorld({ unmount: async (ctx) => { await never(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(w.input.releaseCalls, 2);
  await w.probes.stuck.context.scope.close(); // scope 之後再關一次
  assert.equal(w.input.releaseCalls, 2);
  assert.equal(w.frame.subs.size, 0);
  assert.equal(await toTown, false);
});

test('清單：也收掉掛載點，存檔授權再撤一次無害', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const slot = w.stats.stuck.slot;
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(slot.removed, true, '掛載點移除了');
  const res = await w.probes.stuck.services.save.request('flag.set', { name: 'x', value: true });
  assert.equal(res.status, 'revoked');
  assert.equal(await toTown, false);
});

// ══ 八、重入：主程式同步叫到外面程式的位置，各在裡面同步叫一次換層 ══

async function assertReentered(w, ids) {
  await flush();
  await flush();
  for (const id of ids) assert.ok(w.stats[id].unmounts <= 1, `${id} 的 unmount() 最多一次`);
  assert.ok(w.timers.maxTicks <= 1, '同一次掛載同時最多一支節拍計時器');
  assert.equal(w.timers.ticksPending(), 0);
}

test('重入：取消訊號的監聽器裡同步叫換層：卸載一次、同時最多一支計時器', OPTS, async () => {
  const w = makeWorld();
  w.add('dock');
  w.add('arena');
  w.add('town', { onMount: async (svc, ctx) => { ctx.signal.addEventListener('abort', () => { void w.controller.travel(80, 'dock'); }); } });
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await toArena;
  await assertReentered(w, ['town']);
  assert.equal(w.where(), '80/dock');
});

test('重入：unmount() 的同步段裡叫換層：卸載一次、同時最多一支計時器', OPTS, async () => {
  const w = makeWorld();
  w.add('dock');
  w.add('arena');
  w.add('town', { unmount: (ctx) => { void w.controller.travel(80, 'dock'); return ctx.scope.close(); } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'arena');
  await assertReentered(w, ['town']);
  assert.equal(w.where(), '80/dock');
});

test('重入：scope 的清理函式裡叫換層：卸載一次、同時最多一支計時器', OPTS, async () => {
  const w = makeWorld();
  w.add('dock');
  w.add('arena');
  w.add('town', { onMount: async (svc, ctx) => { ctx.scope.defer(() => { void w.controller.travel(80, 'dock'); }); } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'arena');
  await assertReentered(w, ['town']);
  assert.equal(w.where(), '80/dock');
});

test('重入：期限到的那一刻，主程式叫的解除函式裡同步叫換層：沒有新的換層、畫面只畫一次、同時最多一支計時器', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  w.input.onRelease = () => { void w.controller.travel(80, 'dock'); };
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
  await flush();
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(w.ui.errors.filter((e) => HALTED_TEXT.test(e.text)).length, 1);
  assert.ok(w.timers.maxTicks <= 1);
  assert.equal(w.stats.stuck.unmounts, 1);
});

// ══ 九、真的計時器：假時鐘驗不到計時器和事件迴圈的真實先後 ══
// 這幾項都用控制器預設的計時器（setTimeout / clearTimeout）和 performance.now()，
// 不靠固定 sleep 猜節拍、也不拿實際花的秒數當通過條件的上限，機器很忙時也不會誤判

// 防止節拍停止時測試永遠等不到結果。這是整項測試的保護時間，不用它判斷卸載是否正確。
const REAL_TIMER_OPTS = { timeout: 60_000 };
const busy = (ms) => { const end = performance.now() + ms; while (performance.now() < end) { /* 同步忙，不讓出主執行緒 */ } };
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

function realWorld(controllerOptions = {}) {
  const w = makeWorld({
    controllerOptions: {
      setTimer: undefined,
      clearTimer: undefined,
      retireLimitMs: undefined,
      retireTickMs: undefined,
      ...controllerOptions,
    },
  });
  w.env.now = () => performance.now();
  return w;
}

test('真的計時器：unmount() 裡同步忙超過期限，之後讓出一次事件迴圈才完成：不算逾時，那一趟成功', REAL_TIMER_OPTS, async () => {
  const w = realWorld({ retireLimitMs: 600, retireTickMs: 150 });
  w.add('town');
  w.add('busy', { unmount: async (ctx) => { busy(1000); await sleepMs(0); return ctx.scope.close(); } });
  await w.controller.travel(80, 'busy');
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.notEqual(lastTravel(w).status, 'halted');
  assert.equal(w.ui.errors.length, 0);
});

test('真的計時器：先正常等到剛滿期限，再同步忙超過兩拍，再讓出一次才完成：也不算逾時', REAL_TIMER_OPTS, async () => {
  const limitMs = 600;
  const tickMs = 150;
  const w = realWorld({ retireLimitMs: limitMs, retireTickMs: tickMs });
  // 透過 env.now() 觀察控制器真的節拍，等到剛累計滿期限的那一拍才開始同步忙，避免靠固定等待秒數競速
  let lastNow = 0;
  let watching = false;
  let last = 0;
  let spent = 0;
  let ticks = 0;
  let reachedAt = null;
  let resolveReached;
  const reached = new Promise((r) => { resolveReached = r; });
  w.env.now = () => {
    const now = performance.now();
    lastNow = now;
    if (watching) {
      ticks += 1;
      if (reachedAt === null) {
        spent += Math.min(Math.max(now - last, 0), tickMs);
        last = now;
        if (spent >= limitMs) {
          reachedAt = ticks;
          resolveReached();
        }
      }
    }
    return now;
  };
  w.add('town');
  w.add('busy', {
    unmount: async (ctx) => {
      watching = true;
      last = lastNow;
      await reached;
      busy(2 * tickMs + 150);
      await sleepMs(0);
      watching = false;
      return ctx.scope.close();
    },
  });
  await w.controller.travel(80, 'busy');
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.notEqual(lastTravel(w).status, 'halted');
  assert.equal(w.ui.errors.length, 0);
  assert.ok(reachedAt !== null, '有等到累計滿期限的那一拍');
  assert.equal(ticks, reachedAt + 1, '已到期限後的下一拍真的來晚並獲寬限一次，未等到再下一拍就收完');
});

test('真的計時器：unmount() 永遠不完成、主執行緒是空的：至少滿預設期限後才觸發停下來並收回綁定（實際毫秒寫在輸出裡）', REAL_TIMER_OPTS, async (t) => {
  const w = realWorld();
  w.add('town');
  w.add('stuck', { bind: true, unmount: never });
  await w.controller.travel(80, 'stuck');
  const t0 = performance.now();
  const result = await w.controller.travel(80, 'town');
  const elapsed = performance.now() - t0;
  const took = Math.round(elapsed);
  t.diagnostic(`unmount() 一直不回來，實際 ${took} 毫秒後停下來`);
  assert.equal(halted(w), true);
  assert.equal(result, false);
  assert.ok(elapsed >= travelModule.RETIRE_LIMIT_MS, `觸發時間 ${took} 毫秒早於預設期限 ${travelModule.RETIRE_LIMIT_MS}`);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
});

// ══ 十、終止的原因 × 另一個掛載當時在哪（14 格）：每一格在終止之後跑同一組不變式 ══

const cell = (name, run) => test(`停下來之後的不變式：${name}`, OPTS, run);

// 被取代的 late：mount() 停在 w.mounting；補叫的 unmount() 一直不完成
function lateWorld(extra = () => {}) {
  const w = makeWorld();
  w.mounting = gate();
  w.add('town', { bind: true });
  w.add('late', { bind: true, onMount: async () => { await w.mounting.pass(); }, unmount: never });
  extra(w);
  return w;
}
async function startLate(w) {
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  return [toLate]; // 不能直接回傳 Promise：async 函式會去等它
}
// 讓 late 的 mount() 回來，補叫的 unmount() 卡住，走到期限
async function lateReturnsAndHalts(w) {
  w.mounting.open();
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
}

cell('目前場景的收拾卡住（換層途中），沒有排隊', async () => {
  const w = makeWorld();
  w.add('town', { bind: true, unmount: never });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await flush();
  await ticks(w, HALT_TICK);
  await assertEnded(w, { promises: [toArena], url: '80/town', doc: 'town' });
});

cell('目前場景的收拾卡住（換層途中），有一趟在等收拾', async () => {
  const w = makeWorld();
  w.add('town', { bind: true, unmount: never });
  w.add('arena');
  w.add('dock');
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await flush();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  await ticks(w, HALT_TICK);
  await assertEnded(w, { promises: [toArena, toDock], url: '80/town', doc: 'town' });
});

cell('被取代、晚回來的場景卡住：沒有別的掛載（掛載失敗的收尾裡 scope 卡住）', async () => {
  const w = makeWorld();
  w.add('town', { bind: true });
  w.add('bad', { bind: true, onMount: async (svc, ctx) => { ctx.scope.defer(() => never()); throw new Error('掛載失敗了'); } });
  await w.controller.travel(80, 'town');
  const toBad = w.controller.travel(80, 'bad');
  await flush();
  await ticks(w, HALT_TICK);
  await assertEnded(w, { promises: [toBad], url: '80/town', doc: 'town' });
});

cell('被取代、晚回來的場景卡住：另一個掛載還在載入', async () => {
  const loading = gate();
  const w = lateWorld((x) => x.add('arena', { bind: true, onLoad: () => loading.pass() }));
  const [toLate] = await startLate(w);
  const toArena = w.controller.travel(80, 'arena');
  await loading.entered;
  await lateReturnsAndHalts(w);
  loading.open();
  await flush();
  await assertEnded(w, { promises: [toLate, toArena], url: '80/town', doc: 'town' });
});

cell('被取代、晚回來的場景卡住：另一個掛載在掛載中', async () => {
  const mountingArena = gate();
  const w = lateWorld((x) => x.add('arena', { bind: true, onMount: async () => { await mountingArena.pass(); } }));
  const [toLate] = await startLate(w);
  const toArena = w.controller.travel(80, 'arena');
  await mountingArena.entered;
  await lateReturnsAndHalts(w);
  mountingArena.open();
  await flush();
  assert.equal(w.stats.arena.unmounts, 1, '晚回來的另一個實例也卸載一次');
  await assertEnded(w, { promises: [toLate, toArena], url: '80/town', doc: 'town' });
});

cell('被取代、晚回來的場景卡住：另一個掛載寫入中之後成功（當下有一筆安全點正在寫）', async () => {
  const w = lateWorld((x) => x.add('arena', { bind: true }));
  const [toLate] = await startLate(w);
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  await lateReturnsAndHalts(w);
  assert.match(lastScreen(w).text, HALTED_WRITING, '當下有一筆正在寫');
  assert.equal(w.probes.arena.context.signal.aborted, true, '正在寫的掛載當場收到取消訊號');
  assert.equal((await w.probes.arena.services.save.request('flag.set', { name: 'p', value: true })).status, 'revoked', '正在寫的掛載當場撤了存檔授權');
  commit.open();
  await flush();
  assert.equal(await toArena, false, '寫成功也不進場');
  assert.equal(w.stats.arena.unmounts, 1, '直接收掉');
  assert.equal(w.where(), null);
  await assertEnded(w, { promises: [toLate, toArena], url: '80/arena', doc: 'arena', writing: true });
});

cell('被取代、晚回來的場景卡住：另一個掛載寫入中之後成功，有一趟在等寫入', async () => {
  const w = lateWorld((x) => { x.add('arena', { bind: true }); x.add('dock'); });
  const [toLate] = await startLate(w);
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  await lateReturnsAndHalts(w);
  assert.equal(await toDock, false, '在等寫入的那一趟跟著結束');
  commit.open();
  await flush();
  await assertEnded(w, { promises: [toLate, toArena, toDock], url: '80/arena', doc: 'arena', writing: true });
});

cell('被取代、晚回來的場景卡住：另一個掛載寫入中之後失敗', async () => {
  const w = lateWorld((x) => x.add('arena', { bind: true }));
  const [toLate] = await startLate(w);
  const commit = holdCommit(w, 'arena', { fail: true });
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  await lateReturnsAndHalts(w);
  assert.equal(w.probes.arena.context.signal.aborted, true, '正在寫的掛載當場收到取消訊號');
  assert.equal((await w.probes.arena.services.save.request('flag.set', { name: 'p', value: true })).status, 'revoked');
  commit.open();
  await flush();
  assert.equal(await toArena, false);
  assert.equal(w.stats.town.mounts, 1, '不自動回退');
  await assertEnded(w, { promises: [toLate, toArena], url: '80/town', doc: 'town', writing: true });
});

cell('被取代、晚回來的場景卡住：另一個掛載已經進場、玩家正在玩', async () => {
  const w = lateWorld((x) => x.add('arena', { bind: true, instance: { activate() {} } }));
  const [toLate] = await startLate(w);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.where(), '80/arena');
  await lateReturnsAndHalts(w);
  assert.equal(w.where(), null, '正在玩的場景也收掉');
  assert.equal(w.stats.arena.unmounts, 1);
  await assertEnded(w, { promises: [toLate], url: '80/arena', doc: 'arena' });
});

cell('被取代、晚回來的場景卡住：另一個掛載已經進場，而且它的收尾正在等', async () => {
  const hold = gate();
  const w = lateWorld((x) => {
    x.add('arena', { bind: true, unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); } });
    x.add('dock');
  });
  const [toLate] = await startLate(w);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  w.mounting.open();
  await flush();
  const toDock = w.controller.travel(80, 'dock');
  await hold.entered;
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  hold.open();
  await flush();
  assert.equal(await toDock, false);
  await assertEnded(w, { promises: [toLate, toDock], url: '80/arena', doc: 'arena' });
});

// 按了「重新載入」：寫入途中「寫太久」的提示出現，玩家按下去。按鈕那個入口維持原本的行為（目前場景不收掉）
async function reloadWhileCommitting({ fail, queued }) {
  const w = makeWorld();
  w.add('town', { bind: true });
  w.add('arena', { bind: true });
  w.add('dock');
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena', { fail });
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  const toDock = queued ? w.controller.travel(80, 'dock') : null;
  await flush();
  w.timers.fire(10000); // 「寫太久」的提示
  pressOf(lastScreen(w), '重新載入')();
  commit.open();
  await flush();
  await assertEnded(w, { promises: [toArena, toDock].filter(Boolean), phase: 'leaving', url: '80/arena', doc: fail ? 'town' : 'arena', alive: ['town'] });
  assert.equal(await toArena, false);
}
cell('按了「重新載入」：寫入中之後成功，沒有排隊', () => reloadWhileCommitting({ fail: false, queued: false }));
cell('按了「重新載入」：寫入中之後成功，有一趟在等寫入', () => reloadWhileCommitting({ fail: false, queued: true }));
cell('按了「重新載入」：寫入中之後失敗，沒有排隊', () => reloadWhileCommitting({ fail: true, queued: false }));
cell('按了「重新載入」：寫入中之後失敗，有一趟在等寫入', () => reloadWhileCommitting({ fail: true, queued: true }));

// ══ 十一、這一頁停下來之後，換層控制器之前畫過的舊按鈕再被呼叫：畫面、網址、操作權、lastTravel 都不變，也不離開頁面 ══
// 不靠畫面號碼：停下來之後「返回目前場景」不動任何東西，換層一律回 false 也不改紀錄，「開原本的單層網址」也不離開頁面

const rejecting = { on: false };
function staleWorld() {
  const w = makeWorld({ controllerOptions: { checkFloorEntry: () => (rejecting.on ? { ok: false, code: 'descriptor-invalid', detail: 'x', message: '不合格' } : { ok: true }) } });
  w.flag = { on: false }; // 打開之後場景的 unmount() 不回來
  const addScene = (id, o = {}) => w.add(id, { unmount: (ctx) => (w.flag.on ? never() : ctx.scope.close()), ...o });
  return { w, addScene };
}
const stateOf = (w) => JSON.stringify({ errors: w.ui.errors.length, urls: w.env.urls, owner: w.input.owner, last: lastTravel(w), cleared: w.ui.cleared, splash: w.ui.splashShown, toasts: w.ui.toasts.length, mounts: Object.values(w.stats).map((s) => s.mounts), doc: w.backend.doc });
async function haltThen(w, toScene) {
  w.flag.on = true;
  void w.controller.travel(80, toScene);
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
}
async function assertOldButtonsInert(w, screens, expectLabels) {
  const seen = [];
  for (const screen of screens) {
    for (const [label, fn] of screen.actions) {
      seen.push(label);
      const before = stateOf(w);
      const opened = w.env.opened.length;
      const reloads = w.env.reloads.length;
      await fn();
      await flush();
      assert.equal(stateOf(w), before, `停下來之後按舊的「${label}」：畫面、網址、操作權、lastTravel 都不變`);
      assert.equal(w.env.reloads.length, reloads, `舊的「${label}」不會讓這一頁離開`);
      assert.equal(w.env.opened.length, opened, `停下來之後舊的「${label}」也不離開頁面`);
    }
  }
  for (const label of expectLabels) assert.ok(seen.includes(label), `這張畫面上要有「${label}」`);
  // 舊按鈕都按過之後，停下來那一張自己的按鈕還是有用
  const own = w.ui.errors.find((e) => HALTED_TEXT.test(e.text));
  const reloads = w.env.reloads.length;
  const opened = w.env.opened.length;
  pressOf(own, '重新載入')();
  pressOf(own, '重新載入')();
  assert.equal(w.env.reloads.length, reloads + 2, '「重新載入」一直有用');
  pressOf(own, '開原本的單層網址')();
  assert.equal(w.env.opened.length, opened + 1, '「開原本的單層網址」一直有用');
}

test('停下來之後的舊按鈕：描述檔檢查沒過的畫面（返回目前場景、開原本的單層網址）', OPTS, async () => {
  const { w, addScene } = staleWorld();
  addScene('town');
  addScene('arena');
  await w.controller.travel(80, 'town');
  rejecting.on = true;
  await w.controller.travel(80, 'arena');
  rejecting.on = false;
  const screens = [...w.ui.errors];
  await haltThen(w, 'arena');
  await assertOldButtonsInert(w, screens, ['返回目前場景', '開原本的單層網址']);
});

test('停下來之後的舊按鈕：更新函式出錯的畫面（重試、開原本的單層網址）', OPTS, async () => {
  const { w, addScene } = staleWorld();
  addScene('town', { onMount: async (svc) => { svc.frame.onFrame(() => { throw new Error('boom'); }); } });
  addScene('arena');
  await w.controller.travel(80, 'town');
  try { w.frame.push(); } catch { /* 更新函式丟的錯照樣丟出去 */ }
  const screens = [...w.ui.errors];
  assert.ok(screens.length >= 1);
  await haltThen(w, 'arena');
  await assertOldButtonsInert(w, screens, ['重試', '開原本的單層網址']);
});

test('停下來之後的舊按鈕：寫太久的提示（重新載入）', OPTS, async () => {
  const { w, addScene } = staleWorld();
  addScene('town');
  addScene('arena');
  addScene('dock');
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  w.timers.fire(10000);
  const screens = [...w.ui.errors];
  commit.open();
  await toArena;
  await haltThen(w, 'dock');
  await assertOldButtonsInert(w, screens, ['重新載入']);
});

test('停下來之後的舊按鈕：掛載失敗的畫面（重試、開原本的單層網址、回到上一個場景）', OPTS, async () => {
  const { w, addScene } = staleWorld();
  addScene('town');
  addScene('arena');
  addScene('bad', { onMount: async () => { throw new Error('壞了'); } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'bad'); // 自動回退一次
  await w.controller.travel(80, 'bad'); // 回退過了：畫面上有三顆
  const screens = [...w.ui.errors];
  await w.controller.travel(80, 'town');
  await haltThen(w, 'arena');
  await assertOldButtonsInert(w, screens, ['重試', '開原本的單層網址', '回到上一個場景']);
});

test('停下來之後這一頁自己畫的那一張：按鈕一直有用，「開原本的單層網址」去的是卡住的那一層的單層網址', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  const screen = lastScreen(w);
  pressOf(screen, '開原本的單層網址')();
  assert.deepEqual(w.env.opened, ['legacy/80']);
  for (let i = 0; i < 3; i++) pressOf(screen, '重新載入')();
  assert.equal(w.env.reloads.length, 3);
  assert.equal(await toTown, false);
});

// ══ 十二、其他訂閱也收回、load() 和 mount() 一直不回來的限制、介面文件 ══

test('清單：設定和選單開關的訂閱也在期限到的時候收回', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('stuck', { unmount: never, onMount: async (svc) => { svc.settings.onChange(() => {}); svc.ui.onMenuChange(() => {}); } });
  await w.controller.travel(80, 'stuck');
  assert.equal(w.settings.subs.size, 1);
  assert.equal(w.ui.menuSubs.size, 1);
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK - 1);
  assert.equal(w.settings.subs.size + w.ui.menuSubs.size, 2, '期限到之前不動它');
  await ticks(w, 1);
  assert.equal(w.settings.subs.size, 0);
  assert.equal(w.ui.menuSubs.size, 0);
  assert.equal(await toTown, false);
});

test('已知限制：load() 一直不回來，換層停在過場、沒有按鈕、沒有期限，這一頁不會停下來', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('slow', { onLoad: () => never() });
  await w.controller.travel(80, 'town');
  const toSlow = w.controller.travel(80, 'slow');
  await flush();
  assert.equal(w.timers.ticksPending(), 0, '沒有收拾工作在跑，沒有計時器');
  await ticks(w, 30);
  assert.equal(halted(w), false);
  assert.equal(w.ui.errors.length, 0, '畫面只有過場，沒有按鈕');
  assert.equal(w.ui.splashShown, true);
  void toSlow;
});

test('已知限制：mount() 一直不回來，同上；被後面的請求取代時，它的 scope 當場關，後面的請求照常進場', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('slow', { onMount: () => never() });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toSlow = w.controller.travel(80, 'slow');
  await flush();
  await ticks(w, 30);
  assert.equal(halted(w), false);
  assert.equal(w.ui.errors.length, 0);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  void toSlow; // 被取代的那一趟要等它的 mount() 回來才結束，這裡不會回來
  assert.equal(w.where(), '80/arena');
});

// 介面文件：每一句新寫的話都要有測試釘住（行為的測試在上面，這裡核對文件真的寫了）
const interfaceDoc = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const docLine = (start) => interfaceDoc.split('\n').find((l) => l.startsWith(start));

test('介面文件：期限的算法（累計、一拍最多算一拍、看不見不累計、到期限那一拍不判）不寫精確秒數', () => {
  const line = docLine('- **卸載超過期限，這一頁停下來**：');
  assert.ok(line, '找不到這一條');
  for (const text of [
    '包括場景的 `unmount()`、關 `scope`，和 `mount()` 比取代它的請求晚回來時補的那一次 `unmount()`',
    '頁面看得見、主執行緒有在轉的部分大約累計到 3 秒（常數 `RETIRE_LIMIT_MS`，3000 毫秒）還沒收完，就不再等它',
    '大約每 250 毫秒（常數 `RETIRE_TICK_MS`）一次的計時器：每一拍加上這一拍實際過了多久，最多算一拍',
    '主執行緒被同步卡住的那一段最多只算一拍；頁面看不見或被凍住的時候不累計',
    '累計到期限的那一拍先不判，下一拍（頁面看得見）還沒收完才判；已經到期限之後，來晚的一拍（離上一拍超過兩拍的長度，例如主執行緒剛被同步卡住）和頁面從看不見回到看得見之後的第一拍也不判，只往下排下一拍，來晚的寬限同一段收拾工作只有一次',
    '實際花的時間會比 3 秒長一些，不是精確的 3 秒',
    '同一次掛載同時只有一組計時器；沒有收拾工作在跑的時候不計時',
  ]) assert.ok(line.includes(text), `文件少了：${text}`);
  assert.ok(!line.includes('一定') && !line.includes('永遠'), '不寫保證不了的話');
});

test('介面文件：判定逾時的那一刻做什麼、這一頁停下來之後什麼樣、逾時之後才回來的卸載、已知限制', () => {
  const a = docLine('- 判定逾時的那一刻');
  assert.ok(a);
  assert.ok(a.includes('記成逾時、不再等它；照自己留的清單直接收回交給場景的東西（輸入的畫布和文件綁定、每幀訂閱、設定和選單開關的訂閱、曆書的訂閱、掛載點，再撤一次存檔授權），不經過 `scope` 的排隊，每一個各自接住錯誤；然後讓這一頁停下來'));
  assert.ok(a.includes('清單裡的解除函式之後被 `scope` 再叫一次沒有作用，樓層自己再叫也一樣'));
  const b = docLine('- **這一頁停下來之後**');
  assert.ok(b);
  for (const text of [
    '這一頁不再掛新的場景（之後的換層請求一律回 `false`），但不會自動前往別的地方',
    '畫面寫「場景沒有在時間內收好，這一頁先停在這裡。請重新載入頁面；最後幾秒的進度可能沒有存到。」，按鈕是「重新載入」和「開原本的單層網址」，一直有用',
    '停下來當下有一筆安全點正在寫的話，畫面改寫「場景沒有在時間內收好，這一頁先停在這裡。有一筆進度正在保存，還不確定有沒有存到。請重新載入頁面。」，不說進度已經存好。「重新載入」是重新載入目前的網址，進哪個場景看網址，畫面不保證從哪裡繼續',
    '撤權之後新送的存檔請求回 `revoked`（已經開始的那一筆寫入會做完），`travel.request` 回 `false`，提示和新的訂閱沒有作用，取消訊號中止',
    '還沒開始寫安全點的場景直接收掉，包括已經進場、玩家正在玩的場景；正在寫安全點的場景寫完之後不進場，網址仍然嘗試更新成它，場景直接收掉',
    '所有等著的換層都以 `false` 結束，包括自己的 `load()`、`mount()` 或安全點寫入還沒回來的那一趟：對外馬上回 `false`，裡面的流程照舊走完（`load()` 晚回來就到此為止、不掛載，`mount()` 晚回來而且有拿到實例的照樣只補卸載一次，都不動畫面、存檔、網址和 `lastTravel`；正在寫安全點的不提早卸載，寫成功網址跟上、場景收掉）。`load()`、`mount()` 單獨一直不回來、而這一頁沒有停下來的情況，仍然沒有期限，見下面已知限制。`lastTravel` 記 `halted`，之後不再改動',
    '停下來之前換層控制器畫的錯誤畫面上的按鈕（返回目前場景、重試、回到上一個場景、開原本的單層網址）在這一頁停下來之後再被呼叫，畫面、網址、操作權、`lastTravel` 都不變，也不會離開頁面（規則見「畫面上的按鈕」那一條）',
  ]) assert.ok(b.includes(text), `文件少了：${text}`);
  const c = docLine('- 逾時之後才回來的卸載');
  assert.ok(c.includes('逾時之後才回來的卸載（`unmount()` 才完成或丟錯、`scope` 才關完）和晚回來的 `load()`、`mount()` 不會再動到畫面、存檔、網址和 `lastTravel`，也不會改變這一頁已經停下來。`load()` 晚回來就到此為止，不掛載；`mount()` 晚回來而且有拿到實例，才補卸載一次'));
  assert.ok(interfaceDoc.includes('- **換層的已知限制**：'));
  for (const text of [
    '`unmount()` 或清理函式裡同步不還主執行緒的死迴圈，主程式救不了，節拍的計時器也到不了',
    '被取代的場景，補卸載還在跑、`scope` 已經關完時：新請求如果在補卸載加入之前就已經在等收拾，可以先進場，這段時間兩個場景的程式同時在跑；補卸載已經加入之後才來的新請求會等它。那個補卸載卡到期限，這一頁一樣會停下來，已經進場的場景也會被收掉',
    '`load()`、`mount()` 單獨一直不回來、而且沒有別的掛載讓這一頁停下來：超過載入太久的門檻之後畫面有提示和按鈕，但主程式仍然不會自己放棄這一趟，也沒有期限；這一頁不會停下來',
    '期限算的是頁面看得見、主執行緒有在轉的時間，不是牆鐘秒數。收拾的程式每次同步忙很久才讓出一下時，每一輪最多只算一拍，所以實際等的時間可以比期限長很多：例如清理每一步同步忙 2 秒、共 15 步，累計到期限之後來晚的一拍寬限一次，第 14 拍才判逾時，實測（真的計時器）牆鐘大約 28 到 30 秒。主程式沒有另外加牆鐘的上限',
  ]) assert.ok(interfaceDoc.includes(text), `文件少了：${text}`);
  assert.ok(!/最多等 ?3 ?秒/.test(interfaceDoc), '不寫牆鐘保證');
});

test('介面文件：換層順序第 4 步提到期限、樓層看到的訂閱會被收回、lastTravel 的狀態表有 halted', () => {
  assert.ok(interfaceDoc.includes('4. 卸載舊場景，等清理完成。這一步有期限，超過就不再等：見下面「卸載超過期限，這一頁停下來」。'));
  assert.ok(interfaceDoc.includes('- 這一頁停下來、或某一次掛載的卸載超過期限時，主程式會直接收回它交給場景的訂閱和綁定（畫布、文件、每幀、設定、選單開關、曆書），不等場景自己的清理函式輪到。解除函式本來就只生效一次，樓層不用改。'));
  assert.ok(interfaceDoc.includes('`\'halted\'`（卸載超過期限、這一頁停下來之後；之後 `lastTravel` 整筆不再改動）。兩者的差別：`\'leaving\'` 之後再叫換層，回 `false`，`lastTravel` 記那個新要求的目的地，狀態仍是 `leaving`；`\'halted\'` 之後再叫換層（包括 `window.__shell.travel()`、舊按鈕、場景早先排好的 `travel.request`），回 `false`，不掛載，`lastTravel` 一個字都不動。'));
});

// ══ 十三、停下來之後從測試入口再叫換層；「返回目前場景」在 leaving 時維持原本的行為（對照）；停下來那一筆只寫一次 ══

test('停下來之後從測試入口再叫換層：回 false，lastTravel 整筆不變，沒有新的掛載，畫面不變；沒登錄的目的地和亂傳的參數也一樣', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  void w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  const before = JSON.stringify({ last: lastTravel(w), errors: w.ui.errors.length, mounts: Object.values(w.stats).map((s) => s.mounts), toasts: w.ui.toasts.length, urls: w.env.urls });
  for (const args of [[80, 'arena'], [80, 'town'], [80, 'nope'], [99, 'town'], ['80', 'dock'], [null, undefined], [{}, []]]) {
    assert.equal(await w.controller.travel(...args), false, `停下來之後 travel(${String(args)}) 回 false`);
  }
  await flush();
  assert.equal(JSON.stringify({ last: lastTravel(w), errors: w.ui.errors.length, mounts: Object.values(w.stats).map((s) => s.mounts), toasts: w.ui.toasts.length, urls: w.env.urls }), before);
  assert.equal(lastTravel(w).status, 'halted');
});

test('對照：按了「重新載入」（leaving）之後再叫換層，新的要求有自己的紀錄（和停下來不同）', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  w.add('dock');
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  w.timers.fire(10000);
  pressOf(lastScreen(w), '重新載入')();
  assert.equal(lastTravel(w).status, 'leaving');
  assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.deepEqual(lastTravel(w), { to: '80/dock', status: 'leaving' }, '離開中：新的要求記自己的目的地');
  commit.open();
  await toArena;
});

test('leaving 時更早那張畫面上的「返回目前場景」：不做事，「正在重新載入」留著，操作權不交給場景', OPTS, async () => {
  const w = makeWorld({ controllerOptions: { checkFloorEntry: () => (rejecting.on ? { ok: false, code: 'descriptor-invalid', detail: 'x', message: '不合格' } : { ok: true }) } });
  w.add('town');
  w.add('arena');
  w.add('dock');
  await w.controller.travel(80, 'town');
  rejecting.on = true;
  await w.controller.travel(80, 'dock');
  rejecting.on = false;
  const back = pressOf(lastScreen(w), '返回目前場景');
  assert.ok(back);
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  w.timers.fire(10000);
  pressOf(lastScreen(w), '重新載入')();
  assert.equal(lastTravel(w).status, 'leaving');
  assert.equal(w.input.owner, 'travel');
  const cleared = w.ui.cleared;
  const errors = w.ui.errors.length;
  back();
  assert.equal(w.input.owner, 'travel', '操作權沒有交給場景');
  assert.equal(w.ui.cleared, cleared, '「正在重新載入」那一張留著，沒有被收掉');
  assert.equal(w.ui.errors.length, errors, '沒有畫別的畫面');
  commit.open();
  await toArena;
});

test('停下來之後，場景早先排好的換層請求才送到：不換層、不改 lastTravel、不動畫面', OPTS, async () => {
  const queued = [];
  const w = makeWorld({ controllerOptions: { deferRequest: (fn) => queued.push(fn) } });
  w.add('town');
  w.add('dock');
  w.add('stuck', { unmount: never, onMount: async (svc) => { svc.travel.request(80, 'dock'); } });
  await w.controller.travel(80, 'stuck');
  assert.equal(queued.length, 1, '場景提出的要求排進去了');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  const before = JSON.stringify({ last: lastTravel(w), errors: w.ui.errors.length, owner: w.input.owner, urls: w.env.urls });
  for (const fn of queued) await fn();
  await flush();
  assert.equal(JSON.stringify({ last: lastTravel(w), errors: w.ui.errors.length, owner: w.input.owner, urls: w.env.urls }), before);
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(await toTown, false);
});

// ══ 十四、斷斷續續卡住（有在前進、每一步同步忙一小段再讓出一下）：只釘「第幾拍判」，不釘牆鐘秒數 ══
// 假時鐘模擬真實計時器的先後：節拍計時器排在上一拍執行的時候，要過 250 毫秒才到期；
// 場景的清理每一步同步忙 busy 毫秒（時鐘往前走）、再讓出一次；讓出的時候到期的節拍才會跑。
// 預期值用「到期才跑、每拍最多算一拍、累計到期限的那一拍不判」另外算出來（不是從被測程式讀的）

function modelIntermittent(busy, steps) {
  let T = 0; let last = 0; let due = TICK; let spent = 0; let reached = false; let graced = false; let ticksRun = 0;
  for (let i = 0; i < steps; i++) {
    T += busy;
    if (T >= due) {
      ticksRun += 1;
      if (reached) {
        // 已經到期限之後來晚的一拍（離上一拍超過兩拍的長度）寬限一次，其餘都判
        if (T - last > 2 * TICK && !graced) graced = true;
        else return { ticks: ticksRun, spent, halted: true };
      } else {
        spent += Math.min(T - last, TICK);
        if (spent >= LIMIT) reached = true;
      }
      last = T; due = T + TICK;
    }
  }
  return { ticks: ticksRun, spent, halted: false };
}

// 時鐘走到 w.clock.t 的時候，到期的節拍計時器才跑
function runDueTicks(w) {
  const due = w.timers.list.filter((x) => x.ms === TICK && w.clock.t >= x.at + TICK);
  w.timers.list = w.timers.list.filter((x) => !due.includes(x));
  for (const x of due) { w.timers.fired += 1; x.fn(); }
}

async function runIntermittent(busy, steps) {
  const w = makeWorld();
  w.add('town');
  const seen = { ticksAtHalt: null };
  w.add('slow', { unmount: async (ctx) => {
    for (let i = 0; i < steps; i++) {
      w.clock.t += busy; // 同步忙
      runDueTicks(w);
      if (halted(w) && seen.ticksAtHalt === null) seen.ticksAtHalt = w.timers.fired;
      await flush(); // 讓出一下
    }
    return ctx.scope.close();
  } });
  await w.controller.travel(80, 'slow');
  const result = await w.controller.travel(80, 'town');
  return { w, result, seen };
}

for (const busy of [100, 200, 400]) {
  for (const steps of [10, 20]) {
    const want = modelIntermittent(busy, steps);
    const name = `斷斷續續：每步同步忙 ${busy} 毫秒、共 ${steps} 步：${want.halted ? `第 ${want.ticks} 拍判逾時（累計 ${want.spent}）` : `${want.ticks} 拍，累計 ${want.spent} 毫秒，不判逾時`}`;
    test(name, OPTS, async () => {
      const { w, result, seen } = await runIntermittent(busy, steps);
      if (want.halted) {
        assert.equal(halted(w), true);
        assert.equal(seen.ticksAtHalt, want.ticks, '第幾拍判');
        assert.equal(result, false);
      } else {
        assert.equal(halted(w), false);
        assert.equal(w.timers.fired, want.ticks, '共跑了幾拍');
        assert.equal(result, true);
      }
    });
  }
}

test('斷斷續續：每步同步忙 2000 毫秒、共 15 步：每拍都來得很晚，每拍只算一拍，第 12 拍累計到 3000（不判），第 13 拍來晚寬限一次，第 14 拍判', OPTS, async () => {
  const want = modelIntermittent(2000, 15);
  assert.deepEqual(want, { ticks: 14, spent: 3000, halted: true });
  const { w, result, seen } = await runIntermittent(2000, 15);
  assert.equal(halted(w), true);
  assert.equal(seen.ticksAtHalt, 14);
  assert.equal(result, false);
});

test('收拾開始到第一拍的那一段也照「最多算一拍」算：第一拍只過了一點點時間，只加那一點點', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  w.clock.t = 100000;
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 1, 10); // 第一拍只過了 10 毫秒：累計 10
  await ticks(w, 12); // 共 13 拍：累計 3010，達到，不判
  assert.equal(halted(w), false);
  await ticks(w, 1); // 第 14 拍才判
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('停下來的時候有一趟換層正在等舊場景的收尾（beforeUnmount）：不再蓋過場畫面、不再掛載', OPTS, async () => {
  const w = makeWorld();
  const hold = gate();
  const mounting = gate();
  w.add('town');
  w.add('late', { onMount: async () => { await mounting.pass(); }, unmount: never });
  w.add('x', { instance: { beforeUnmount: () => hold.pass() } });
  w.add('next');
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await mounting.entered;
  assert.equal(await w.controller.travel(80, 'x'), true, 'late 被取代，x 進場');
  mounting.open();
  await flush(); // late 晚回來，補卸載卡住
  const toNext = w.controller.travel(80, 'next');
  await hold.entered; // x 的 beforeUnmount 正在等
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toNext, false);
  assert.equal(w.stats.next.mounts, 0);
  assert.equal(w.ui.splashShown, false, '不再蓋過場畫面');
  assert.match(lastScreen(w).text, HALTED_TEXT);
  hold.open();
  await Promise.allSettled([toLate]);
});

// ══ 十五、判逾時的時機再補兩種「這一拍不判」：來晚的一拍寬限一次、回到看得見之後的第一拍 ══

test('已到期限之後來晚的一拍（離上一拍超過兩拍的長度，主執行緒剛被卡住）不判，只往下排；下一拍準時還沒收完才判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 12); // 累計 3000：已到
  await ticks(w, 1, 1500); // 同步卡了 1.5 秒，這一拍來晚
  assert.equal(halted(w), false, '來晚的一拍寬限一次');
  assert.equal(w.timers.ticksPending(), 1, '照樣排下一拍');
  await ticks(w, 1);
  assert.equal(halted(w), true, '下一拍準時、還沒收完：判');
  assert.equal(await toTown, false);
});

test('已到期限之後來晚的一拍獲寬限，在下一拍之前收完：不算逾時，那一趟成功', OPTS, async () => {
  const w = makeWorld();
  const hold = gate();
  w.add('town');
  w.add('arena');
  w.add('slow', { unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'slow');
  const toArena = w.controller.travel(80, 'arena');
  await hold.entered;
  await ticks(w, 12); // 累計 3000：已到
  await ticks(w, 1, 5000); // 同步卡 5 秒，這一拍來晚：寬限一次
  assert.equal(halted(w), false);
  hold.open();
  await flush();
  await flush();
  assert.equal(halted(w), false);
  assert.equal(await toArena, true);
  assert.equal(w.timers.ticksPending(), 0);
});

test('來晚的寬限同一段收拾工作只有一次：已到期限之後連續兩拍都來晚，第二拍判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 12);
  await ticks(w, 1, 1500);
  assert.equal(halted(w), false);
  await ticks(w, 1, 1500);
  assert.equal(halted(w), true, '寬限過之後，下一拍不管準不準時都判');
  assert.equal(await toTown, false);
});

test('離上一拍剛好兩拍的長度不算來晚（要超過）', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 12);
  await ticks(w, 1, 2 * TICK);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('回到看得見之後的第一拍不判，每次回來都給：來回兩次各給一次，之後的拍才判', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, 12);
  for (let round = 1; round <= 2; round++) {
    w.vis.set(false);
    await ticks(w, 2);
    w.vis.set(true);
    await ticks(w, 1);
    assert.equal(halted(w), false, `第 ${round} 次回來的第一拍不判`);
  }
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('新的一段收拾工作開始時，來晚的寬限重新給一次', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  void w.controller.travel(80, 'arena');
  await flush();
  await ticks(w, 12); // scope 一直關不完：累計 3000，已到
  await ticks(w, 1, 1500); // 來晚：寬限用掉
  assert.equal(halted(w), false);
  scopeHold.open();
  await flush(); // 這一段收完
  assert.equal(w.timers.ticksPending(), 0);
  w.mounting.open(); // 新的一段：晚回來的補卸載一直不完
  await flush();
  await ticks(w, 1); // 第一拍：到期限（累計早就滿了），只記下已到
  await ticks(w, 1, 1500); // 第二拍來晚：新的一段，寬限重新給
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toLate, false);
});

// ══ 十六、兩個掛載同時在收拾而且都卡住：等它們的換層都要結束；停下來當下正在寫安全點的場景寫完之前不卸載 ══

test('兩個掛載同時在收拾而且都卡住，一趟換層在等：其中一個到期限、這一頁停下來之後，所有換層都結束、回 false', OPTS, async () => {
  const w = makeWorld();
  const mounting = gate();
  w.add('town');
  w.add('late', { bind: true, onMount: async () => { await mounting.pass(); }, unmount: never });
  w.add('x', { bind: true, unmount: never });
  w.add('next');
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await mounting.entered;
  assert.equal(await w.controller.travel(80, 'x'), true, 'late 被取代，x 進場');
  mounting.open();
  await flush(); // late 晚回來，補卸載卡住（第一個卡住的掛載）
  const toNext = w.controller.travel(80, 'next'); // x 的卸載也卡住（第二個），next 在等收拾
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toNext, false, '在等收拾的換層結束了');
  assert.equal(w.stats.next.mounts, 0);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
  await assertEnded(w, { promises: [toLate, toNext], url: '80/x', doc: 'x' });
});

test('停下來的當下正在寫安全點的場景：寫入回來之前不卸載（unmount() 是 0 次），寫完之後收掉、網址跟上', OPTS, async () => {
  const w = lateWorld((x) => x.add('arena', { bind: true }));
  const [toLate] = await startLate(w);
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  await lateReturnsAndHalts(w);
  assert.equal(w.stats.arena.unmounts, 0, '寫入回來之前不卸載');
  assert.equal(w.stats.arena.mounts, 1);
  assert.equal(w.probes.arena.context.signal.aborted, true, '但已經當場失效');
  assert.notEqual(w.env.urls.at(-1), '80/arena', '網址還沒跟上');
  commit.open();
  await flush();
  assert.equal(await toArena, false);
  assert.equal(w.stats.arena.unmounts, 1, '寫完之後收掉');
  assert.equal(w.env.urls.at(-1), '80/arena', '網址跟上');
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
  await Promise.allSettled([toLate]);
});

// ══ 十七、曆書那一份也在期限到的時候收回（用真的曆書服務）；自己的 mount() 還沒回來的那一趟：對外馬上回 false，mount() 回來之後補卸載一次 ══

// 真的曆書服務：計時器和時鐘是假的，記下現在排著幾支；forMount 外面包一層，數登記進 scope 的清理被叫幾次
function almanacWorld() {
  const state = { cleanups: 0, almTimers: [], nowMs: 0, scopes: [] };
  const lg = { info() {}, warn() {}, error() {}, timings: [] };
  const real = createAlmanacService({
    compose: composeSnapshot, forecast, checkConfig, lightning: lightningBetween,
    clock: () => Date.UTC(2027, 2, 10, 5, 5) + state.nowMs,
    timers: { setTimeout: (fn) => { state.almTimers.push(fn); return state.almTimers.length; }, clearTimeout: (id) => { state.almTimers[id - 1] = null; } },
    log: lg,
  });
  const almanac = {
    ...real,
    forMount: (args) => {
      state.scopes.push(args.scope); // 交給曆書的 scope 本身，測試直接拿來檢查
      return real.forMount({ ...args, scope: { defer: (fn) => args.scope.defer(() => { state.cleanups += 1; return fn(); }) } });
    },
  };
  const w = makeWorld({ controllerOptions: { almanac } });
  state.liveTimers = () => state.almTimers.filter(Boolean).length;
  return { w, state };
}

test('曆書：卸載卡住、這一頁停下來之後，卡住的場景手上的曆書那一份收回了：原訂閱不再被叫、新的訂閱不會被叫、override() 沒有作用、排著的計時器是 0 支', OPTS, async () => {
  const { w, state } = almanacWorld();
  let calls = 0;
  w.add('town');
  w.add('stuck', { unmount: never, onMount: async (svc, ctx) => { ctx.scope.defer(svc.almanac.subscribe(() => { calls += 1; })); } });
  await w.controller.travel(80, 'stuck');
  const svc = w.probes.stuck.services;
  assert.equal(svc.almanac.enabled, true, '真的曆書服務');
  const atMount = calls;
  assert.ok(atMount >= 1, '掛載時訂閱被叫了');
  assert.ok(state.liveTimers() >= 1, '曆書替這次掛載排了計時器');
  const sourceBefore = svc.almanac.now()?.weather?.source;
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK - 1);
  assert.ok(state.liveTimers() >= 1, '期限到之前不動它');
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(state.liveTimers(), 0, '曆書替這次掛載排的計時器是 0 支');
  const afterHalt = calls;
  svc.almanac.override({ kind: 'rain', intensity: 0.5 });
  await flush();
  assert.equal(calls, afterHalt, 'override() 之後原本的訂閱不再被叫');
  assert.equal(svc.almanac.now()?.weather?.source, sourceBefore, '快照的來源不變，override() 沒有作用');
  let fresh = 0;
  svc.almanac.subscribe(() => { fresh += 1; });
  await flush();
  assert.equal(fresh, 0, '新的訂閱不會被叫');
  assert.equal(state.liveTimers(), 0);
  state.nowMs += 3600 * 1000; // 時鐘前進到下一個整點，曆書排著的計時器（如果還有）全部觸發
  for (const fn of state.almTimers) fn?.();
  await flush();
  assert.equal(calls, afterHalt, '時鐘前進到下一個整點，舊的回呼也不會被叫');
  assert.equal(fresh, 0, '新加的訂閱也不會被叫');
  assert.equal(await toTown, false);
});

test('曆書：scope 裡較晚登記的清理卡住（它最先輪到）：期限到了曆書那一份也收回（新訂閱、舊回呼含下一個整點、天氣覆寫、計時器四樣）', OPTS, async () => {
  const { w, state } = almanacWorld();
  let calls = 0;
  w.add('town');
  w.add('stuck', { onMount: async (svc, ctx) => { ctx.scope.defer(svc.almanac.subscribe(() => { calls += 1; })); ctx.scope.defer(() => never()); } });
  await w.controller.travel(80, 'stuck');
  const svc = w.probes.stuck.services;
  assert.ok(state.liveTimers() >= 1, '曆書替這次掛載排了計時器');
  const sourceBefore = svc.almanac.now()?.weather?.source;
  const toTown = w.controller.travel(80, 'town');
  await flush();
  assert.ok(state.liveTimers() >= 1, '卡住的先輪到，曆書的清理輪不到');
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(state.liveTimers(), 0, '計時器 0 支');
  const afterHalt = calls;
  svc.almanac.override({ kind: 'snow', intensity: 0.5 });
  await flush();
  assert.equal(calls, afterHalt, '覆寫之後原訂閱不再被叫');
  assert.equal(svc.almanac.now()?.weather?.source, sourceBefore, '天氣覆寫沒有作用');
  let fresh = 0;
  svc.almanac.subscribe(() => { fresh += 1; });
  await flush();
  assert.equal(fresh, 0, '新的訂閱不會被叫');
  state.nowMs += 3600 * 1000;
  for (const fn of state.almTimers) fn?.();
  await flush();
  assert.equal(calls, afterHalt, '下一個整點舊的回呼也不會被叫');
  assert.equal(fresh, 0);
  assert.equal(await toTown, false);
});

test('曆書：直接收回之後 scope 晚一點才關完：曆書的清理不做第二次、不丟錯', OPTS, async () => {
  const { w, state } = almanacWorld();
  const hold = gate();
  w.add('town');
  w.add('stuck', { unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); }, onMount: async () => {} });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(state.cleanups, 1, '期限到的時候直接收回，曆書的清理做了一次');
  hold.open(); // scope 晚一點才關完
  await flush();
  await flush();
  assert.equal(state.cleanups, 1, 'scope 之後再叫到沒有作用，沒有做第二次');
  assert.equal(w.log.errs.length, 0);
  assert.equal(await toTown, false);
});

test('曆書：沒有卡住時，卸載之後曆書的清理做一次，計時器收乾淨（和原本一樣）', OPTS, async () => {
  const { w, state } = almanacWorld();
  w.add('town');
  w.add('arena', { onMount: async (svc, ctx) => { ctx.scope.defer(svc.almanac.subscribe(() => {})); } });
  await w.controller.travel(80, 'arena');
  assert.ok(state.liveTimers() >= 1);
  assert.equal(state.cleanups, 0, '還活著的時候曆書的清理一次都沒做');
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(state.cleanups, 1, 'arena 卸載之後曆書的清理做了一次；還活著的 town 沒有被動到');
  assert.equal(state.liveTimers(), 0, '計時器收乾淨');
  assert.equal(halted(w), false);
});

test('這一頁因為別的掛載停下來時，自己的 mount() 還沒回來的那一趟：對外馬上回 false；mount() 回來之後補卸載一次', OPTS, async () => {
  const mountingArena = gate();
  const w = lateWorld((x) => x.add('arena', { bind: true, onMount: async () => { await mountingArena.pass(); } }));
  const [toLate] = await startLate(w);
  const toArena = w.controller.travel(80, 'arena');
  await mountingArena.entered;
  await lateReturnsAndHalts(w);
  assert.deepEqual(await settledOrPending([toArena]), [false], '對外馬上回 false，不用等自己的流程回來（裡面照舊走完）');
  assert.equal(w.stats.arena.unmounts, 0, 'mount() 還沒回來，還沒有實例可以卸載');
  mountingArena.open();
  await flush();
  assert.equal(await toArena, false, '回來之後那一趟回 false');
  assert.equal(w.stats.arena.unmounts, 1, '補卸載一次');
  await Promise.allSettled([toLate]);
});

test('交給 forMount 的 scope 還是這一次掛載的 scope：closed 跟著真的 scope 變；用它的 listen() 加的監聽，期限到了也會被收回', OPTS, async () => {
  const { w, state } = almanacWorld();
  const hold = gate();
  w.add('town');
  w.add('stuck', { unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'stuck');
  const given = state.scopes[0];
  assert.ok(given, '曆書拿到了 scope');
  assert.equal(given.closed, false);
  assert.equal(given.label, w.probes.stuck.context.scope.label, '其他成員（label）也是真的 scope 的');
  const removed = [];
  const target = { addEventListener() {}, removeEventListener(type) { removed.push(type); } };
  given.listen(target, 'ping', () => {});
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.deepEqual(removed, ['ping'], '期限到了，經過 listen() 加的監聽也被收回');
  hold.open(); // scope 晚一點才關完
  await flush();
  await flush();
  assert.equal(given.closed, true, 'closed 跟著真的 scope 變');
  assert.deepEqual(removed, ['ping'], '不會收回第二次');
  assert.equal(await toTown, false);
});

test('對交給 forMount 的 scope 呼叫 defer()：回傳值是「取消登記」，呼叫它不會把清理提早做掉，期限到了才收回', OPTS, async () => {
  const { w, state } = almanacWorld();
  w.add('town');
  w.add('stuck', { unmount: never });
  await w.controller.travel(80, 'stuck');
  const given = state.scopes[0];
  let cleaned = 0;
  const back = given.defer(() => { cleaned += 1; });
  assert.equal(typeof back, 'function');
  back();
  back();
  assert.equal(cleaned, 0, '呼叫回傳值不會把清理提早做掉');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(cleaned, 1, '期限到了照清單收回，做一次');
  assert.equal(await toTown, false);
});

// ══ 十八、收拾逾時的補強：全部有收拾工作的掛載、解除函式的失敗、頁面暫存、舊畫面的出口、存檔界線、診斷紀錄 ══

const settledOrPending = (promises, ms = 300) => Promise.race([Promise.all(promises), new Promise((r) => setTimeout(() => r('pending'), ms))]);

// ── 停下來時拿得到所有還有收拾工作在跑、或還有人在等的掛載 ──
function b1World() {
  const w = makeWorld();
  w.gates = { a: gate(), b: gate() };
  w.add('town');
  w.add('a', { bind: true, onMount: async () => { await w.gates.a.pass(); }, unmount: never });
  w.add('b', { bind: true, onMount: async () => { await w.gates.b.pass(); }, unmount: never });
  w.add('x', { bind: true, unmount: never });
  w.add('next');
  return w;
}
// a（被取代、scope 關完，之後補卸載才卡住）；x 取代它並進場；x 的卸載也卡住，去下一個場景的那一趟在等
async function b1Start(w, { withB = false } = {}) {
  await w.controller.travel(80, 'town');
  const toA = w.controller.travel(80, 'a');
  await w.gates.a.entered;
  const toB = withB ? w.controller.travel(80, 'b') : null;
  if (withB) await w.gates.b.entered;
  assert.equal(await w.controller.travel(80, 'x'), true, 'x 進場，a（和 b）被取代、scope 關完');
  return { toA, toB };
}
async function b1Expect(w, promises) {
  // 先斷言所有換層的結果都已經是 false，才放開測試裡卡住的閘門
  assert.equal(halted(w), true);
  const results = await settledOrPending(promises);
  assert.notEqual(results, 'pending', '停下來之後還有換層一直在等');
  assert.deepEqual(results, promises.map(() => false), '所有換層都回 false');
  w.gates.a.open();
  w.gates.b.open();
  await flush();
}

test('補卸載先到、主卸載後到：停下來之後所有換層都結束（false），閘門放開之前就結束', OPTS, async () => {
  const w = b1World();
  const { toA } = await b1Start(w);
  w.gates.a.open();
  await flush(); // a 的補卸載先開始、卡住
  const toNext = w.controller.travel(80, 'next'); // x 的卸載也卡住
  await flush();
  await ticks(w, HALT_TICK);
  await b1Expect(w, [toA, toNext]);
});

test('主卸載先到、補卸載晚一拍才開始：停下來之後所有換層都結束（false）', OPTS, async () => {
  const w = b1World();
  const { toA } = await b1Start(w);
  const toNext = w.controller.travel(80, 'next'); // x 的卸載先卡住
  await flush();
  await ticks(w, 1);
  w.gates.a.open(); // 一拍之後 a 才回來，補卸載也卡住（它的 scope 早就關完、已經不在 mounts 裡）
  await flush();
  await ticks(w, HALT_TICK - 1);
  await b1Expect(w, [toA, toNext]);
});

test('主卸載先到、補卸載在快到期限時才開始：停下來之後所有換層都結束（false）', OPTS, async () => {
  const w = b1World();
  const { toA } = await b1Start(w);
  const toNext = w.controller.travel(80, 'next');
  await flush();
  await ticks(w, HALT_TICK - 2);
  w.gates.a.open();
  await flush();
  await ticks(w, 2);
  await b1Expect(w, [toA, toNext]);
});

test('三個掛載：兩個補卸載都已經關完 scope、主卸載先到：停下來之後所有換層都結束（false）', OPTS, async () => {
  const w = b1World();
  const { toA, toB } = await b1Start(w, { withB: true });
  const toNext = w.controller.travel(80, 'next');
  await flush();
  await ticks(w, 1);
  w.gates.a.open();
  w.gates.b.open();
  await flush();
  await ticks(w, HALT_TICK - 1);
  await b1Expect(w, [toA, toB, toNext]);
});

// ── 停下來時卡在自己的 load()、mount()、已送出的安全點寫入的那一趟：對外馬上回 false，裡面的流程照舊走完 ──
test('停下來的時候另一趟卡在自己的 load()：那一趟對外馬上回 false；放它回來之後沒有掛載，畫面和 lastTravel 不動', OPTS, async () => {
  const loading = gate();
  const w = lateWorld((x) => x.add('arena', { bind: true, onLoad: () => loading.pass() }));
  const [toLate] = await startLate(w);
  const toArena = w.controller.travel(80, 'arena');
  await loading.entered;
  await lateReturnsAndHalts(w);
  assert.deepEqual(await settledOrPending([toArena]), [false], '對外馬上回 false，不用等自己的流程回來（裡面照舊走完）');
  const before = await snapshot(w);
  loading.open();
  await flush();
  assert.equal(await toArena, false);
  assert.equal(w.stats.arena.mounts, 0);
  assert.equal(await snapshot(w), before, '畫面和 lastTravel 不動');
  await Promise.allSettled([toLate]);
});

test('停下來的時候另一趟卡在自己的 mount()：那一趟對外馬上回 false；放它回來之後補卸載一次（unmount() 一次），畫面和 lastTravel 不動', OPTS, async () => {
  const mountingArena = gate();
  const w = lateWorld((x) => x.add('arena', { bind: true, onMount: async () => { await mountingArena.pass(); } }));
  const [toLate] = await startLate(w);
  const toArena = w.controller.travel(80, 'arena');
  await mountingArena.entered;
  await lateReturnsAndHalts(w);
  assert.deepEqual(await settledOrPending([toArena]), [false], '對外馬上回 false，不用等自己的 mount() 回來（裡面照舊走完）');
  assert.equal(w.stats.arena.unmounts, 0, 'mount() 還沒回來，還沒有實例可以卸載');
  const before = await snapshot(w);
  mountingArena.open();
  await flush();
  assert.equal(await toArena, false);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(await snapshot(w), before);
  await Promise.allSettled([toLate]);
});

test('停下來的時候另一趟卡在已經送出的安全點寫入：那一趟對外馬上回 false，排在它後面的那一趟也是；寫入回來之前不提早卸載，回來之後網址跟上、收掉、不動畫面和 lastTravel', OPTS, async () => {
  const w = lateWorld((x) => { x.add('arena', { bind: true }); x.add('dock'); });
  const [toLate] = await startLate(w);
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  await lateReturnsAndHalts(w);
  assert.equal(await toDock, false, '排在它後面的那一趟已經結束');
  assert.deepEqual(await settledOrPending([toArena]), [false], '對外馬上回 false，不用等自己的流程回來（裡面照舊走完）');
  assert.equal(w.stats.arena.unmounts, 0, '正在寫的實例寫入回來之前不提早卸載');
  const last = structuredClone(lastTravel(w));
  commit.open();
  await flush();
  assert.equal(await toArena, false);
  assert.equal(w.env.urls.at(-1), '80/arena', '寫入成功，網址跟上');
  assert.equal(w.stats.arena.unmounts, 1);
  assert.deepEqual(lastTravel(w), last, 'lastTravel 不動');
  await Promise.allSettled([toLate]);
});

test('停下來的時候 a 的 mount() 和它自己的 scope 清理各卡一道，b 取代它造成清理逾時：b 回 false；a 那一趟對外也馬上回 false，mount() 回來之後補卸載一次', OPTS, async () => {
  const w = makeWorld();
  const mountingA = gate();
  w.add('town');
  w.add('a', { onMount: async (svc, ctx) => { ctx.scope.defer(() => never()); await mountingA.pass(); } });
  w.add('b');
  await w.controller.travel(80, 'town');
  const toA = w.controller.travel(80, 'a');
  await mountingA.entered;
  const toB = w.controller.travel(80, 'b');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.deepEqual(await settledOrPending([toB]), [false], 'b 回 false');
  assert.deepEqual(await settledOrPending([toA]), [false], '對外馬上回 false，不用等自己的流程回來（裡面照舊走完）');
  mountingA.open();
  await flush();
  assert.equal(await toA, false);
  assert.equal(w.stats.a.unmounts, 1);
});

test('新請求在補卸載加入之後才來：要等它，不先進場；卡到期限這一頁停下來，那一趟回 false、沒有掛載', OPTS, async () => {
  const scopeHold = gate();
  const w = supersededWorld({ scopeHold });
  await w.controller.travel(80, 'town');
  const toLate = w.controller.travel(80, 'late');
  await w.mounting.entered;
  void w.controller.travel(80, 'dock'); // 取代 late；scope 關不完
  await flush();
  scopeHold.open(); // scope 關完
  await flush();
  w.mounting.open(); // late 的 mount() 回來，補卸載開始、卡住
  await flush();
  assert.equal(w.stats.late.unmounts, 1);
  const toArena = w.controller.travel(80, 'arena'); // 補卸載加入之後才來
  await flush();
  await ticks(w, 3);
  assert.equal(w.stats.arena.mounts, 0, '補卸載加入之後才來的新請求等它，沒有先進場');
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.equal(await toArena, false);
  assert.equal(w.stats.arena.mounts, 0);
  await Promise.allSettled([toLate]);
});

// ── 上一頁快取（頁面被暫存再還原）不能把節拍清掉 ──
test('主程式頁面：pagehide 只有真的離開才 dispose，被暫存（persisted）時不清節拍和可見性監聽', () => {
  const source = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  assert.ok(/addEventListener\('pagehide', \(e\) => \{ if \(!e\.persisted\) controller\.dispose\(\); \}\);/.test(source));
});

test('頁面被暫存再還原：節拍照常繼續，還原後第一拍照規則處理，可見性監聽沒有重複註冊', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  assert.equal(w.vis.subs.size, 1);
  await ticks(w, 5);
  w.vis.set(false); // 暫存：計時器被凍住
  w.clock.t += 60000;
  w.vis.set(true); // 還原
  assert.equal(w.vis.subs.size, 1, '沒有重複註冊');
  await ticks(w, 7); // 共 12 拍：累計 3000，已到
  assert.equal(halted(w), false);
  await ticks(w, 1);
  assert.equal(halted(w), true);
  assert.equal(await toTown, false);
});

test('真的離開頁面（dispose）：節拍和可見性監聽都清掉', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  void w.controller.travel(80, 'town');
  await flush();
  w.controller.dispose();
  assert.equal(w.timers.ticksPending(), 0);
  assert.equal(w.vis.subs.size, 0);
  await ticks(w, 100);
  assert.equal(halted(w), false);
});

// ── 存檔界線：撤權之後新的請求回 revoked，已經開始的那一筆寫入會做完 ──
test('存檔界線：停下來的當下已經開始的一筆寫入會做完；排在它後面的和停下來之後新送的都回 revoked', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const svc = w.probes.stuck.services;
  const hold = gate();
  w.backend.beforeWrite = async (next) => { if (flagIn(next, 'first') !== undefined && flagIn(next, 'second') === undefined) await hold.pass(); };
  const first = svc.save.request('flag.set', { name: 'first', value: true });
  await hold.entered; // 第一筆已經開始寫
  const second = svc.save.request('flag.set', { name: 'second', value: true }); // 排在它後面
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  const third = await svc.save.request('flag.set', { name: 'third', value: true });
  assert.equal(third.status, 'revoked', '停下來之後新送的回 revoked');
  hold.open();
  assert.equal((await first).ok, true, '已經開始的那一筆做完');
  assert.equal((await second).status, 'revoked', '排在後面、還沒開始的那一筆回 revoked');
  assert.equal(flagIn(w.backend.doc, 'first'), true);
  assert.equal(flagIn(w.backend.doc, 'second'), undefined);
  assert.equal(flagIn(w.backend.doc, 'third'), undefined);
  assert.equal(await toTown, false);
});

// ── 停下來之前舊的「開原本的單層網址」照常能用（對照）──
test('對照：還沒停下來時，描述檔沒過的畫面上「開原本的單層網址」照常離開', OPTS, async () => {
  const { w, addScene } = staleWorld();
  addScene('town');
  addScene('arena');
  await w.controller.travel(80, 'town');
  rejecting.on = true;
  await w.controller.travel(80, 'arena');
  rejecting.on = false;
  pressOf(lastScreen(w), '開原本的單層網址')();
  assert.deepEqual(w.env.opened, ['legacy/80']);
});

// ── 解除函式回傳的拒絕、記警告再丟錯、掛載點共用一次 ──
test('解除函式回傳被拒絕的 Promise：接住、記一筆警告，沒有 unhandledRejection，其餘照常收回', OPTS, async () => {
  const w = makeWorld();
  w.settings.onChange = () => () => Promise.reject(new Error('解除被拒'));
  w.add('town');
  w.add('stuck', { bind: true, unmount: never, onMount: async (svc) => { svc.settings.onChange(() => {}); } });
  await w.controller.travel(80, 'stuck');
  const seen = [];
  const onRejection = (reason) => seen.push(reason);
  process.on('unhandledRejection', onRejection);
  try {
    const toTown = w.controller.travel(80, 'town');
    await flush();
    await ticks(w, HALT_TICK);
    await flush();
    await flush();
    assert.equal(halted(w), true);
    assert.equal(seen.length, 0, '拒絕被接住了');
    assert.ok(w.log.warns.some((m) => /收回/.test(m)), '記一筆警告');
    assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 });
    assert.equal(await toTown, false);
  } finally { process.off('unhandledRejection', onRejection); }
});

test('解除函式同步丟錯，而且記警告的函式也丟錯：後面的解除和放行照樣做完，畫面畫出來，換層結束', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  w.input.onRelease = (kind) => { if (kind === 'document') throw new Error('解除時丟錯'); };
  const toTown = w.controller.travel(80, 'town');
  await flush();
  w.log.warn = () => { throw new Error('記錄函式壞了'); };
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  assert.deepEqual(bindingsLeft(w), { active: 0, subs: 0 }, '丟錯的之後的解除也做完了');
  assert.match(lastScreen(w).text, HALTED_TEXT, '畫面畫出來了');
  assert.equal(await toTown, false);
});

test('掛載點：逾時當下直接收回，晚一點 scope 才關完，也只移除一次', OPTS, async () => {
  const w = makeWorld();
  const hold = gate();
  w.add('town');
  w.add('stuck', { unmount: async (ctx) => { await hold.pass(); return ctx.scope.close(); } });
  await w.controller.travel(80, 'stuck');
  const slot = w.stats.stuck.slot;
  const toTown = w.controller.travel(80, 'town');
  await hold.entered;
  await ticks(w, HALT_TICK);
  assert.equal(slot.removes, 1, '逾時當下移除了一次');
  hold.open();
  await flush();
  await flush();
  assert.equal(slot.removes, 1, 'scope 之後關完也沒有再移除');
  assert.equal(await toTown, false);
});

test('對照：解除函式回傳一個永遠不完成的 Promise，正常卸載照樣結束（scope 沒有多等它）', OPTS, async () => {
  const w = makeWorld();
  w.settings.onChange = () => () => never();
  w.add('town');
  w.add('plain', { onMount: async (svc) => { svc.settings.onChange(() => {}); } });
  await w.controller.travel(80, 'plain');
  assert.equal(await Promise.race([w.controller.travel(80, 'town'), new Promise((r) => setTimeout(() => r('卡住'), 300))]), true);
});

// ── 低優先：逾時放行之後的診斷紀錄分成「收完了」和「不再等它」──
test('逾時放行之後，診斷紀錄說「不再等它」，不說「已卸載」', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const toTown = w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  await toTown;
  assert.ok(w.log.infos.some((m) => /80F\/stuck.*不再等/.test(m)), '記「不再等它」');
  assert.ok(!w.log.infos.some((m) => /已卸載 80F\/stuck/.test(m)), '沒有記「已卸載」');
});

test('對照：正常卸載的診斷紀錄照舊記「已卸載」', OPTS, async () => {
  const w = stuckWorld({});
  await w.controller.travel(80, 'stuck');
  await w.controller.travel(80, 'town');
  assert.ok(w.log.infos.some((m) => /已卸載 80F\/stuck/.test(m)));
});

// ══ 十九、換層自己丟出預期外的錯誤時，拒絕的時間點要和主線一樣；正常回傳的時間點也不變 ══
// 量法：先排一個一直重排自己的微任務計數器，再呼叫 travel()，Promise 一落定就記下當時的計數；
// 另外在同一個任務裡讓對外的 Promise 和「只經過一次 .then 的標記」競速。
// 下面的數字是在整理前的主線上用同一份量法量的。

async function microCases() {
  const closers = [];
  const build = (o = {}, boom = null) => {
    const adapter = memoryAdapter();
    const backend = {
      map: adapter.map, read: adapter.read,
      async update(fn, key = 'main') {
        const out = fn(adapter.map.get(key) ?? null);
        if (o.failWrite && out?.puts?.some(([k]) => k === 'main')) return { ok: false, status: 'rejected', reason: '寫入被拒' };
        for (const [k, v] of out?.puts || []) adapter.map.set(k, v);
        return out?.result;
      },
    };
    const log = { info() {}, warn() {}, error() {}, timings: [] };
    const save = createSaveService({ adapter: backend, handle: () => 'T', log });
    closers.push(save);
    services.push(save); // 測試結束時一起關
    const ui = { toast() { if (o.toastThrows) throw boom; }, splash() {}, hideSplash() {}, clearError() {}, closeMenu() {}, error() {} };
    const input = { owner: 'boot', setOwner(n) { this.owner = n; }, bindCanvas: () => () => {}, attachDocument: () => () => {} };
    const env = { setUrl() {}, setTitle() {}, createSlot: () => ({ remove() {} }), openUrl() {}, reload() {}, now: () => { if (o.nowThrows) throw boom; return 0; }, sleep: () => new Promise(() => {}) };
    const mk = (id) => ({
      title: id, safe_point: id,
      load: async () => {
        if (o.scene === 'loadFails') throw new Error('載入丟錯');
        return {
          async mount(slot, svc, ctx) {
            if (o.scene === 'mountFails') throw new Error('掛載丟錯');
            return { ...(o.scene === 'viewonly' ? { status: 'view-only' } : {}), focus() {}, unmount: () => ctx.scope.close() };
          },
        };
      },
    });
    const scenes = { town: mk('town'), arena: mk('arena') };
    const FLOORS = { 80: { floor: 80, title: 't', entry: 'town', get scenes() { if (o.scenesThrows) throw boom; return scenes; } } };
    const ids = new Set(['town', 'arena']);
    const resolveDestination = (f, s) => {
      if (o.resolveThrows) throw boom;
      return Number(f) === 80 && (s == null ? { floor: 80, scene: 'town' } : (ids.has(s) ? { floor: 80, scene: s } : null));
    };
    const extra = {};
    if (o.checkMode) {
      extra.checkFloorEntry = () => {
        if (o.checkMode === 'throws') throw boom;
        if (o.checkMode === 'reject') return { ok: false, code: 'descriptor-invalid', detail: 'x', message: '不合格' };
        return { ok: true };
      };
    }
    return createTravelController({ host: { append() {} }, ui, input, save, log, env, createScope, frame: { onFrame: () => () => {} }, settings: { get() {}, set() {}, onChange: () => () => {} }, session: {}, registry: { FLOORS, resolveDestination }, legacyUrlFor: () => 'x', setTimer: () => 0, clearTimer: () => {}, ...extra });
  };
  // 呼叫 call() 之後，Promise 在第幾個微任務落定；boom 給的話，順便記拒絕帶的是不是同一個錯誤物件
  const when = (call, boom = null) => new Promise((resolve) => {
    let n = 0; let done = false; let p;
    const pump = () => { n += 1; if (!done && n < 2000) queueMicrotask(pump); else if (!done) { done = true; resolve({ at: null, kind: 'never' }); } };
    queueMicrotask(pump);
    try { p = call(); } catch (err) { done = true; resolve({ at: 'sync', kind: 'throw', error: err.constructor.name }); return; }
    p.then(
      (v) => { if (!done) { done = true; resolve({ at: n, kind: 'resolve', value: v }); } },
      (err) => { if (!done) { done = true; resolve({ at: n, kind: 'reject', error: err?.constructor?.name, ...(boom ? { same: err === boom } : {}) }); } },
    );
  });
  // 競速的量法：拿 [ p.then(→'result', →'error'), 標記 ] 來比。p 的結果要先經過這一個 .then 才變成 'result' 或 'error'，
  // 比標記晚一個微任務，所以同一個錯誤在這裡可能記成標記先到；直接拿 p 本身去競速（Promise.race([p, 標記])）則是錯誤先到。
  // 兩種量法在主線和這一版各自一致；這裡釘的是同一種寫法在兩邊的結果相同
  const race = async (call) => {
    let p;
    try { p = call(); } catch { return 'throw'; }
    return Promise.race([p.then(() => 'result', () => 'error'), Promise.resolve().then(() => 'marker')]);
  };
  const out = {};
  const rejections = [
    ['描述檔檢查器丟錯', { checkMode: 'throws' }, (c) => c.travel(80, 'town')],
    ['目的地解析丟錯', { resolveThrows: true }, (c) => c.travel(80, 'town')],
    ['顯示提示丟錯（目的地沒登錄）', { toastThrows: true }, (c) => c.travel(80, 'nope')],
    ['取時鐘丟錯', { nowThrows: true }, (c) => c.travel(80, 'town')],
    ['內部選項的 getter 丟錯', {}, (c, boom) => c.travel(80, 'town', { get kind() { throw boom; } })],
    ['讀登錄表裡的場景表時丟錯', { scenesThrows: true }, (c) => c.travel(80, 'town')],
  ];
  for (const [name, opts, call] of rejections) {
    const boom = new Error(`故意丟的：${name}`);
    out[`拒絕｜${name}`] = { ...(await when(() => call(build(opts, boom), boom), boom)), 競速: await race(() => call(build(opts, boom), boom)) };
  }
  out['拒絕｜第三個參數給 null'] = { ...(await when(() => build().travel(80, 'town', null))), 競速: await race(() => build().travel(80, 'town', null)) };
  const normals = [
    ['沒登錄', {}, (c) => c.travel(80, 'nope')],
    ['重複轉交', {}, (c) => c.travel(80, 'town', { kind: 'relay', chain: new Set(['80/town']) })],
    ['描述檔不合', { checkMode: 'reject' }, (c) => c.travel(80, 'town')],
    ['成功', {}, (c) => c.travel(80, 'town')],
    ['只供檢視', { scene: 'viewonly' }, (c) => c.travel(80, 'town')],
    ['載入丟錯', { scene: 'loadFails' }, (c) => c.travel(80, 'town')],
    ['掛載丟錯', { scene: 'mountFails' }, (c) => c.travel(80, 'town')],
    ['提交失敗', { failWrite: true }, (c) => c.travel(80, 'town')],
    ['明確給 undefined 當第三個參數', {}, (c) => c.travel(80, 'town', undefined)],
  ];
  for (const [name, opts, call] of normals) out[`正常｜${name}`] = await when(() => call(build(opts)));
  const c2 = build();
  await c2.travel(80, 'town');
  out['正常｜再換到另一個場景'] = await when(() => c2.travel(80, 'arena'));
  for (const s of closers) s.close();
  return out;
}


// 主線上量到的
const MICRO_MAIN = {
  "拒絕｜描述檔檢查器丟錯": {
    "at": 2,
    "kind": "reject",
    "error": "Error",
    "same": true,
    "競速": "marker"
  },
  "拒絕｜目的地解析丟錯": {
    "at": 2,
    "kind": "reject",
    "error": "Error",
    "same": true,
    "競速": "marker"
  },
  "拒絕｜顯示提示丟錯（目的地沒登錄）": {
    "at": 2,
    "kind": "reject",
    "error": "Error",
    "same": true,
    "競速": "marker"
  },
  "拒絕｜取時鐘丟錯": {
    "at": 2,
    "kind": "reject",
    "error": "Error",
    "same": true,
    "競速": "marker"
  },
  "拒絕｜內部選項的 getter 丟錯": {
    "at": 1,
    "kind": "reject",
    "error": "Error",
    "same": true,
    "競速": "error"
  },
  "拒絕｜讀登錄表裡的場景表時丟錯": {
    "at": 2,
    "kind": "reject",
    "error": "Error",
    "same": true,
    "競速": "marker"
  },
  "拒絕｜第三個參數給 null": {
    "at": 1,
    "kind": "reject",
    "error": "TypeError",
    "競速": "error"
  },
  "正常｜沒登錄": {
    "at": 2,
    "kind": "resolve",
    "value": false
  },
  "正常｜重複轉交": {
    "at": 2,
    "kind": "resolve",
    "value": false
  },
  "正常｜描述檔不合": {
    "at": 2,
    "kind": "resolve",
    "value": false
  },
  "正常｜成功": {
    "at": 21,
    "kind": "resolve",
    "value": true
  },
  "正常｜只供檢視": {
    "at": 8,
    "kind": "resolve",
    "value": true
  },
  "正常｜載入丟錯": {
    "at": 15,
    "kind": "resolve",
    "value": false
  },
  "正常｜掛載丟錯": {
    "at": 16,
    "kind": "resolve",
    "value": false
  },
  "正常｜提交失敗": {
    "at": 31,
    "kind": "resolve",
    "value": false
  },
  "正常｜明確給 undefined 當第三個參數": {
    "at": 21,
    "kind": "resolve",
    "value": true
  },
  "正常｜再換到另一個場景": {
    "at": 31,
    "kind": "resolve",
    "value": true
  }
};

test('換層丟出預期外的錯誤：拒絕的時間點、競速誰先到、同一個錯誤物件、TypeError 都和主線一樣', OPTS, async () => {
  const got = await microCases();
  const names = Object.keys(MICRO_MAIN).filter((k) => k.startsWith('拒絕｜'));
  assert.equal(names.length, 7, '七種：檢查器、解析、提示、時鐘、選項 getter、登錄表、null');
  for (const name of names) assert.deepEqual(got[name], MICRO_MAIN[name], name);
  assert.equal(got['拒絕｜第三個參數給 null'].error, 'TypeError', '給 null 不是安靜當成沒給');
  for (const name of names.filter((k) => k !== '拒絕｜第三個參數給 null')) assert.equal(got[name].same, true, `${name}：拒絕帶的是同一個錯誤物件`);
});

test('對照：正常回傳（false、true）的時間點和主線一樣；只有明確給 undefined 才當成沒給', OPTS, async () => {
  const got = await microCases();
  const names = Object.keys(MICRO_MAIN).filter((k) => k.startsWith('正常｜'));
  assert.equal(names.length, 10);
  for (const name of names) assert.deepEqual(got[name], MICRO_MAIN[name], name);
});

// ══ 二十、舊按鈕的保證只講換層控制器畫的錯誤畫面：主程式啟動失敗的畫面和系統選單不在範圍裡 ══

test('主程式啟動失敗的畫面：這一頁停下來之後，程式留著的舊按鈕再呼叫，仍然照原本的作用執行（離開頁面）', OPTS, async () => {
  const w = stuckWorld({ unmount: never });
  await w.controller.travel(80, 'stuck');
  const shown = [];
  const opened = [];
  showStartupFailure({ ui: { error: (text, actions) => shown.push({ text, actions }) }, log: { error() {} }, openUrl: (url) => opened.push(url), reload() {}, retryUrl: 'retry', towerUrl: 'tower', err: new Error('啟動失敗') });
  void w.controller.travel(80, 'town');
  await flush();
  await ticks(w, HALT_TICK);
  assert.equal(halted(w), true);
  pressOf(shown[0], '返回百層觀測塔')();
  assert.deepEqual(opened, ['tower']);
});

test('系統選單的「離開」：交給選單的是主程式頁面自己的 onHome，不問換層控制器', () => {
  const source = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  assert.ok(/onHome: \(\) => location\.assign\(new URL\('\.\.\/\.\.\/index\.html', import\.meta\.url\)\.href\),/.test(source));
});
