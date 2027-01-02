// 場景生命週期的六件事：
//   1. 場景正式進場之前，存檔請求不寫入
//   2. 選用的 activate()：正式進場、主程式要交出操作時呼叫
//   3. 更新迴圈裡的函式出錯，要顯示錯誤畫面
//   4. 換層不在別的呼叫中間開始（九個位置的重入）
//   5. 自動回退過一次之後，下一次換層成功之前又失敗，不再自動回退
//   6. 目前場景出過更新錯誤時，「返回目前場景」和 Esc 不交還操作
// 存檔用真的共用存檔模組接記憶體後端（外面包一層，測試可以讓寫入停住或失敗），計時器用假的，不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/lifecycle.test.mjs

import { test, after, afterEach } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createTravelController } from '../travel.js';
import { createScope } from '../scope.js';
import { createSaveService } from '../services/save.js';
import { createFrameService } from '../services/frame.js';
import { memoryAdapter } from '../../aincrad-save/save.js';

const OPTS = { timeout: 5000 };

// 讓流程停在某一步：entered 表示已經走到這裡，open() 放行
function gate() {
  let open;
  let arrive;
  const opened = new Promise((r) => { open = r; });
  const entered = new Promise((r) => { arrive = r; });
  return { entered, open: () => open(), pass: async () => { arrive(); await opened; } };
}

const flush = () => new Promise((r) => setImmediate(r));

// 假的計時器：只有手動觸發才會到。fire(ms) 只觸發等待時間是 ms 的那幾個
function fakeTimers() {
  const t = { list: [], next: 1 };
  t.setTimer = (fn, ms) => { const id = t.next++; t.list.push({ id, fn, ms }); return id; };
  t.clearTimer = (id) => { t.list = t.list.filter((x) => x.id !== id); };
  t.fire = (ms) => {
    const due = t.list.filter((x) => x.ms === ms);
    t.list = t.list.filter((x) => x.ms !== ms);
    for (const x of due) x.fn();
  };
  return t;
}

// 存檔後端：真的 memoryAdapter 外面包一層。beforeWrite(next) 可以讓寫入停在某一步，丟錯代表寫入被拒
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

// 續玩位置記在共用存檔的全域欄位；寫安全點的那一筆看得到場景換了
const sceneInDoc = (doc) => doc?.progression?.resume?.scene;
const flagIn = (doc, name) => doc?.world_flags?.[`flag_f080_${name}`];

const services = [];
after(() => { for (const s of services) s.close(); });

// 一個第 80 層，場景自己登記：
//   add(id, { onMount(svc, context, slot), instance, unmount, status })
//   instance：額外放進 mount() 回傳物件的成員（activate、beforeUnmount 等）
//   unmount：換掉預設的卸載（預設是關掉 scope）
//   events：進場相關的呼叫順序，例如 'town:activate'、'town:focus'
// manualDefer：services.travel.request 排的換層不走控制器預設的真計時器，改排進這個世界自己的佇列（w.deferred），
//   由 settleTimers(w) 送出。只有要等「場景自己要求換層」做完的測試開；其他測試照舊走預設的真計時器
function makeWorld({ controllerOptions = {}, frame = { onFrame: () => () => {} }, manualDefer = false } = {}) {
  const deferred = [];
  const backend = fakeBackend();
  const timers = fakeTimers();
  const log = {
    info() {}, warn(...args) { this.warns.push(args.join(' ')); }, error(...args) { this.errs.push(args.join(' ')); },
    timings: [], warns: [], errs: [],
  };
  const save = createSaveService({ adapter: backend, handle: () => 'Tester', log });
  services.push(save);
  const events = [];
  const ui = {
    errors: [],
    toasts: [],
    cleared: 0,
    toast(text) { this.toasts.push(text); },
    splashShown: false,
    splashes: 0,
    hides: 0,
    splash() { this.splashShown = true; this.splashes += 1; },
    hideSplash() { this.splashShown = false; this.hides += 1; },
    clearError() { this.cleared += 1; },
    error(text, actions, options) { this.errors.push({ text, actions, options, owner: input.owner }); },
  };
  const input = { owner: 'boot', setOwner(next) { this.owner = next; events.push(`owner:${next}`); } };
  const env = {
    urls: [],
    opened: [],
    reloads: [],
    setUrl(floor, scene) { this.urls.push(`${floor}/${scene}`); },
    setTitle() {},
    createSlot: () => ({ removed: false, remove() { this.removed = true; } }),
    openUrl(url) { this.opened.push(url); },
    reload(target) { this.reloads.push(target); },
    now: () => 0,
    // 舊場景收尾的期限用假時間：這裡不讓它到，只有場景自己做完才會往下走
    sleep: () => new Promise(() => {}),
  };
  const slots = [];
  const stats = {};
  const probes = {};
  const scenes = {};
  const add = (id, { onLoad, onMount, instance = {}, getters, unmount, status } = {}) => {
    const s = { mounts: 0, unmounts: 0, slot: null };
    stats[id] = s;
    probes[id] = { services: null, context: null };
    scenes[id] = {
      title: id,
      safe_point: id,
      load: async () => ({
        async mount(slot, svc, context) {
          s.mounts += 1;
          s.slot = slot;
          probes[id].services = svc;
          probes[id].context = context;
          await onMount?.(svc, context, slot);
          const members = {};
          for (const key of Object.keys(instance)) {
            const value = instance[key];
            members[key] = typeof value === 'function' ? (...args) => { events.push(`${id}:${key}`); return value.apply(members, args); } : value;
          }
          const returned = {
            ...(status ? { status } : {}),
            focus() { events.push(`${id}:focus`); },
            ...members,
            async unmount() {
              s.unmounts += 1;
              events.push(`${id}:unmount`);
              if (unmount) return unmount(context);
              return context.scope.close();
            },
          };
          // getters：放在回傳物件上的屬性（每次讀都會執行），測讀屬性的那一刻
          if (getters) Object.defineProperties(returned, Object.getOwnPropertyDescriptors(getters));
          return returned;
        },
      }),
    };
    // onLoad：載入模組的那一步，丟錯就是載入失敗
    if (onLoad) {
      const loadModule = scenes[id].load;
      scenes[id].load = async () => { await onLoad(); return loadModule(); };
    }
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
    host: { append: (el) => slots.push(el) },
    ui, input, save, log, env, createScope,
    frame, settings: { get() {}, set() {}, onChange: () => () => {} }, session: {},
    registry: { FLOORS, resolveDestination },
    legacyUrlFor: (floor) => `legacy/${floor}`,
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
    ...(manualDefer ? { deferRequest: (fn) => { deferred.push(fn); } } : {}),
    ...controllerOptions,
  });
  const where = () => controller.current && `${controller.current.floor}/${controller.current.scene}`;
  return { controller, backend, save, ui, input, env, log, stats, probes, timers, events, slots, add, where, deferred, manualDefer };
}

// ── 一、場景正式進場之前，存檔請求不寫入 ──

// 寫指定場景的安全點時停住：entered 表示寫入已經開始，open() 放行
function holdCommit(w, sceneId) {
  const g = gate();
  w.backend.beforeWrite = async (next) => { if (sceneInDoc(next) === sceneId) await g.pass(); };
  return g;
}

test('進場之前：掛載中送出的存檔請求被拒，回 not-committed，旗標沒有寫進存檔', OPTS, async () => {
  const w = makeWorld();
  let early;
  w.add('town', { onMount: async (svc) => { early = await svc.save.request('flag.set', { name: 'early', value: true }); } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(early.ok, false);
  assert.equal(early.status, 'rejected');
  assert.equal(early.detail, 'not-committed');
  assert.match(early.reason, /[\u4e00-\u9fff]/, 'reason 是給玩家看的中文');
  assert.equal(flagIn(w.backend.doc, 'early'), undefined);
});

test('進場之前被拒的請求不通知存檔訂閱者', OPTS, async () => {
  const w = makeWorld();
  const notified = [];
  w.save.onChange((e) => notified.push(e.name));
  w.add('town', { onMount: async (svc) => { await svc.save.request('flag.set', { name: 'early', value: true }); } });
  await w.controller.travel(80, 'town');
  assert.deepEqual(notified, []);
});

test('進場之前：寫安全點的那段時間送出的請求也被拒；正式進場之後同一個介面就能寫', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  const svc = w.probes.arena.services;
  const during = await svc.save.request('flag.set', { name: 'during', value: true });
  assert.equal(during.status, 'rejected');
  assert.equal(during.detail, 'not-committed');
  commit.open();
  assert.equal(await toArena, true);
  const after = await svc.save.request('flag.set', { name: 'after', value: true });
  assert.equal(after.ok, true);
  assert.equal(flagIn(w.backend.doc, 'during'), undefined);
  assert.equal(flagIn(w.backend.doc, 'after'), true);
});

test('進場之前寫存檔、之後安全點寫失敗：旗標沒有留在存檔裡', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena', { onMount: async (svc) => { await svc.save.request('flag.set', { name: 'early', value: true }); } });
  await w.controller.travel(80, 'town');
  w.backend.beforeWrite = (next) => { if (sceneInDoc(next) === 'arena') throw new Error('寫入失敗'); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(flagIn(w.backend.doc, 'early'), undefined);
});

test('進場之前，save.snapshot 照常讀得到', OPTS, async () => {
  const w = makeWorld();
  let snap;
  w.add('town', { onMount: async (svc) => { snap = await svc.save.snapshot(); } });
  await w.controller.travel(80, 'town');
  assert.equal(snap.floor, 80);
  assert.equal(snap.scene, 'town');
  assert.equal(snap.status, undefined);
});

test('撤銷授權的規則不變：卸載之後回 revoked，不是 not-committed', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'arena');
  const late = await w.probes.town.services.save.request('flag.set', { name: 'late', value: true });
  assert.deepEqual(late, { ok: false, status: 'revoked' });
});

test('撤銷授權的規則不變：沒有進場就被拆掉的場景，之後的請求回 revoked', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena');
  await w.controller.travel(80, 'town');
  w.backend.beforeWrite = (next) => { if (sceneInDoc(next) === 'arena') throw new Error('寫入失敗'); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  const late = await w.probes.arena.services.save.request('flag.set', { name: 'late', value: true });
  assert.deepEqual(late, { ok: false, status: 'revoked' });
});

test('只供檢視的場景：不提交，但會正式進場；進場之前的請求被拒，進場之後照常能寫', OPTS, async () => {
  const w = makeWorld();
  let early;
  w.add('town');
  w.add('page', { status: 'view-only', onMount: async (svc) => { early = await svc.save.request('flag.set', { name: 'early', value: true }); } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'page'), true);
  assert.equal(early.detail, 'not-committed');
  assert.equal(sceneInDoc(w.backend.doc), 'town', '只供檢視：安全點沒有前進');
  const after = await w.probes.page.services.save.request('flag.set', { name: 'after', value: true });
  assert.equal(after.ok, true);
});

// 介面文件：換行統一成 LF 再比對
const docText = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const lineWith = (...needles) => docText.split('\n').find((l) => needles.every((n) => l.includes(n)));
const lineStarting = (prefix) => docText.split('\n').find((l) => l.startsWith(prefix));

test('介面文件：存檔請求在正式進場之前不寫入，回 rejected 和 not-committed', () => {
  const line = lineWith('`not-committed`', '`rejected`');
  assert.ok(line, '4.4 節沒有說明 not-committed');
  assert.ok(line.includes('正式進場'), '要說明是「正式進場之前」');
  assert.ok(line.includes('不寫入'), '要說明不寫入');
  assert.ok(line.includes('save.snapshot'), '要說明 save.snapshot 照常能讀');
});

test('介面文件：第 5 節說明提交成功才正式進場，進場之前存檔請求不寫入', () => {
  const step = lineWith('提交成功，就更新目前場景');
  assert.ok(step, '找不到第 5 節的第 7 步');
  assert.ok(step.includes('開放存檔請求') || step.includes('存檔請求才開始寫入'), '第 7 步要說明這時存檔請求才開始寫入');
});

// ── 二、選用的 activate() ──

const pressReload = (w) => w.ui.errors.at(-1).actions.find(([label]) => label === '重新載入')[1]();
const count = (events, name) => events.filter((e) => e === name).length;

test('activate：安全點寫成功、成為目前場景、操作交給場景之後，在 focus 之前呼叫', OPTS, async () => {
  const w = makeWorld();
  let seen;
  w.add('town');
  w.add('arena', {
    instance: {
      activate() { seen = { current: w.where(), saved: sceneInDoc(w.backend.doc), owner: w.input.owner }; },
    },
  });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.deepEqual(seen, { current: '80/arena', saved: 'arena', owner: 'scene' });
  const mine = w.events.filter((e) => e.startsWith('arena:'));
  assert.deepEqual(mine, ['arena:activate', 'arena:focus']);
});

test('activate：安全點還在寫的時候不叫；寫成功之後才叫，只叫一次', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena', { instance: { activate() {} } });
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  await flush();
  assert.equal(count(w.events, 'arena:activate'), 0);
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(count(w.events, 'arena:activate'), 1);
});

test('activate：每一次掛載各叫一次，同一個場景再進場是新的一次掛載', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { instance: { activate() {} } });
  w.add('arena', { instance: { activate() {} } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'arena');
  await w.controller.travel(80, 'town');
  assert.equal(count(w.events, 'town:activate'), 2);
  assert.equal(count(w.events, 'arena:activate'), 1);
});

test('activate：被後面的請求接手的場景不叫，也拿不到 focus；接手的那個正常叫', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena', { instance: { activate() {} } });
  w.add('dock', { instance: { activate() {} } });
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(await toDock, true);
  assert.equal(count(w.events, 'arena:activate'), 0);
  assert.equal(count(w.events, 'arena:focus'), 0);
  assert.equal(count(w.events, 'dock:activate'), 1);
  assert.equal(count(w.events, 'dock:focus'), 1);
  assert.equal(w.where(), '80/dock');
});

test('activate：只供檢視的場景（沒有提交）照叫，在 focus 之前', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('page', { status: 'view-only', instance: { activate() {} } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'page'), true);
  assert.equal(sceneInDoc(w.backend.doc), 'town', '沒有提交');
  const mine = w.events.filter((e) => e.startsWith('page:'));
  assert.deepEqual(mine, ['page:activate', 'page:focus']);
});

test('activate：這一頁正在重新載入時不叫，也不交出焦點', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena', { instance: { activate() {} } });
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  w.timers.fire(10000); // 寫太久的提示出現
  pressReload(w);
  commit.open();
  await toArena;
  await flush();
  assert.equal(count(w.events, 'arena:activate'), 0);
  assert.equal(count(w.events, 'arena:focus'), 0);
});

test('activate：提交失敗、沒有進場的場景不叫', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('arena', { instance: { activate() {} } });
  await w.controller.travel(80, 'town');
  w.backend.beforeWrite = (next) => { if (sceneInDoc(next) === 'arena') throw new Error('寫入失敗'); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(count(w.events, 'arena:activate'), 0);
});

test('activate 丟錯：記一筆警告，不影響進場，focus 照常交出', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { instance: { activate() { throw new Error('啟用失敗'); } } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(w.where(), '80/town');
  assert.equal(w.input.owner, 'scene');
  assert.equal(count(w.events, 'town:focus'), 1);
  assert.equal(w.log.warns.filter((m) => m.includes('activate')).length, 1);
});

test('activate 回傳被拒絕的 Promise：記一筆警告，不影響進場，也不是沒人處理的拒絕', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { instance: { async activate() { throw new Error('啟用失敗'); } } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  await flush();
  assert.equal(w.log.warns.filter((m) => m.includes('activate')).length, 1);
  assert.equal(count(w.events, 'town:focus'), 1);
});

test('activate 回傳一個永遠不完成的 Promise：不等它，照常進場', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { instance: { activate: () => new Promise(() => {}) } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(count(w.events, 'town:focus'), 1);
});

test('activate 不是函式：當成沒有提供，照常進場', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { instance: { activate: 'not a function' } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(count(w.events, 'town:focus'), 1);
});

test('介面文件：mount 回傳值的表有 activate()，說明呼叫的時機、不叫的情況和最多一次', () => {
  const row = lineWith('| `activate()`');
  assert.ok(row, '回傳值的表沒有 activate() 這一列');
  assert.ok(row.includes('`focus()`'), '要說明在 focus() 之前');
  assert.ok(row.includes('正式進場'), '要說明呼叫的時機');
  assert.ok(row.includes('接手'), '要說明被後面的請求接手時不叫');
  assert.ok(row.includes('重新載入'), '要說明正在重新載入時不叫');
  assert.ok(row.includes('一次'), '要說明同一次掛載最多一次');
});

test('介面文件：被接手的場景拿不到 focus，也拿不到 activate', () => {
  const line = lineWith('被接手的場景會正常收到');
  assert.ok(line, '找不到被接手的場景那一條');
  assert.ok(line.includes('`activate()`'));
});

// ── 三、更新迴圈裡的函式出錯，要讓玩家看得見 ──

// 假的 requestAnimationFrame：一次一幀，由測試推進
const loop = { pending: new Map(), next: 0 };
const savedRaf = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
globalThis.requestAnimationFrame = (fn) => { loop.next += 1; loop.pending.set(loop.next, fn); return loop.next; };
globalThis.cancelAnimationFrame = (id) => { loop.pending.delete(id); };
after(() => { globalThis.requestAnimationFrame = savedRaf.raf; globalThis.cancelAnimationFrame = savedRaf.caf; });
const step = (ms = 16) => { const due = [...loop.pending.values()]; loop.pending.clear(); for (const fn of due) fn(ms); };

// 用真的畫面更新服務
function frameWorld() {
  loop.pending.clear();
  const frameLog = { errors: [], error(...args) { this.errors.push(args.join(' ')); } };
  const frame = createFrameService({ log: frameLog });
  const w = makeWorld({ frame });
  return Object.assign(w, { frame, frameLog });
}

const FRAME_ERROR = /畫面更新出錯/;
const labelsOf = (error) => error.actions.map(([label]) => label);
const boom = () => { throw new Error('更新壞了'); };

test('更新函式丟錯：顯示錯誤畫面（重試、開原本的單層網址），原本的處理照舊：移除訂閱、記一筆錯誤', OPTS, async () => {
  const w = frameWorld();
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(boom); } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(w.ui.errors.length, 0, '還沒出錯');
  step();
  assert.equal(w.ui.errors.length, 1);
  assert.match(w.ui.errors[0].text, FRAME_ERROR);
  assert.deepEqual(labelsOf(w.ui.errors[0]), ['重試', '開原本的單層網址']);
  assert.equal(w.input.owner, 'travel', '錯誤畫面蓋著的時候，操作不在場景手上');
  assert.equal(w.frame.size, 0, '出錯的訂閱被移除');
  assert.equal(w.frameLog.errors.length, 1, '記一筆錯誤');
});

test('更新函式出錯的畫面：是真的錯誤，不帶 busy，轉圈藏起來', OPTS, async () => {
  const w = frameWorld();
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(boom); } });
  assert.equal(await w.controller.travel(80, 'town'), true);
  step();
  assert.equal(w.ui.errors.length, 1);
  assert.match(w.ui.errors[0].text, FRAME_ERROR);
  assert.notEqual(w.ui.errors[0].options?.busy, true);
});

test('更新函式出錯的錯誤畫面：「開原本的單層網址」開單層頁；「重試」重新進這個場景', OPTS, async () => {
  const w = frameWorld();
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(boom); } });
  await w.controller.travel(80, 'town');
  step();
  const [retry, legacy] = w.ui.errors[0].actions;
  legacy[1]();
  assert.deepEqual(w.env.opened, ['legacy/80']);
  assert.equal(await retry[1](), true);
  assert.equal(w.stats.town.mounts, 2);
  assert.equal(w.stats.town.unmounts, 1);
  assert.equal(w.where(), '80/town');
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.errors.length, 1, '重新進場之後，新的掛載還沒出錯');
});

test('更新函式出錯：同一次掛載只顯示一次，其他訂閱照常執行', OPTS, async () => {
  const w = frameWorld();
  let calls = 0;
  w.add('town', {
    onMount: (svc) => {
      svc.frame.onFrame(() => boom());
      svc.frame.onFrame(() => boom());
      svc.frame.onFrame(() => { calls += 1; });
    },
  });
  await w.controller.travel(80, 'town');
  step();
  step();
  assert.equal(w.ui.errors.length, 1);
  assert.equal(calls, 2);
  assert.equal(w.frameLog.errors.length, 2, '兩個出錯的函式各記一筆');
});

test('更新函式出錯：每一次掛載各自顯示一次', OPTS, async () => {
  const w = frameWorld();
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(boom); } });
  await w.controller.travel(80, 'town');
  step();
  await w.ui.errors[0].actions[0][1]();
  step();
  assert.equal(w.ui.errors.length, 2);
});

test('同一個函式登記兩次：每一幀還是只叫一次', OPTS, async () => {
  const w = frameWorld();
  let calls = 0;
  const fn = () => { calls += 1; };
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(fn); svc.frame.onFrame(fn); } });
  await w.controller.travel(80, 'town');
  step();
  assert.equal(calls, 1);
  assert.equal(w.frame.size, 1);
});

test('更新函式出錯：場景正在卸載（已經不是目前場景）時不顯示錯誤畫面', OPTS, async () => {
  const w = frameWorld();
  const hold = gate();
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(boom); }, unmount: (/* 卸載卡著 */) => hold.pass() });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await hold.entered;
  step();
  assert.equal(w.ui.errors.length, 0);
  hold.open();
  assert.equal(await toArena, true);
  assert.equal(w.ui.errors.length, 0);
});

test('更新函式出錯：換層進行中（舊場景正在收尾）不顯示錯誤畫面', OPTS, async () => {
  const w = frameWorld();
  const hold = gate();
  w.add('town', { onMount: (svc) => { svc.frame.onFrame(boom); }, instance: { beforeUnmount: () => hold.pass() } });
  w.add('arena');
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await hold.entered;
  step();
  assert.equal(w.ui.errors.length, 0);
  hold.open();
  assert.equal(await toArena, true);
  assert.equal(w.ui.errors.length, 0);
});

test('更新函式在場景還沒正式進場時出錯：那時不顯示，正式進場之後才顯示', OPTS, async () => {
  const w = frameWorld();
  w.add('town');
  w.add('arena', { onMount: (svc) => { svc.frame.onFrame(boom); } });
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  step();
  assert.equal(w.ui.errors.length, 0, '安全點還在寫');
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(w.ui.errors.length, 1);
  assert.match(w.ui.errors[0].text, FRAME_ERROR);
});

test('更新函式在場景還沒正式進場時出錯、之後被後面的請求接手：不顯示', OPTS, async () => {
  const w = frameWorld();
  w.add('town');
  w.add('arena', { onMount: (svc) => { svc.frame.onFrame(boom); } });
  w.add('dock');
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  step();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  commit.open();
  await toArena;
  assert.equal(await toDock, true);
  assert.equal(w.ui.errors.length, 0);
});

test('介面文件：更新函式出錯會顯示錯誤畫面，同一次掛載只在第一次出錯時主動顯示，返回時再顯示同一張，不是目前場景時不顯示', () => {
  const line = lineStarting('- `fn` 丟出錯誤時');
  assert.ok(line, '4.2 節找不到這一條');
  assert.ok(line.includes('錯誤畫面'));
  assert.ok(line.includes('重試'));
  assert.ok(line.includes('開原本的單層網址'));
  assert.ok(line.includes('同一次掛載只在第一次更新出錯時主動顯示這張畫面；之後從別的錯誤畫面（例如目的地的描述檔檢查沒過）按「返回目前場景」或 Esc 回來時，會再顯示這一張，不交還操作'));
  assert.ok(!line.includes('最多顯示一次'), '和「返回時再顯示」字面上打架的舊說法');
  assert.ok(line.includes('沒有交出操作（被後面的請求接手、這一頁正在重新載入）就不顯示'), '進場時沒有交出操作的除外要寫');
  assert.ok(line.includes('目前場景'), '要說明不是目前場景時不顯示');
  assert.ok(line.includes('或這一頁正在重新載入（已經成為目前場景之後才出錯也一樣）時不顯示'), '正在重新載入時不顯示要寫');
});

test('介面文件：被接手的場景那一條不寫「一定」，說明不會收到 activate() 和 focus()', () => {
  const line = lineWith('被接手的場景會正常收到');
  assert.ok(line);
  assert.ok(!line.includes('一定'));
  assert.ok(line.includes('被接手的場景會正常收到 `unmount()`，但不會收到 `activate()` 和 `focus()`。樓層不要假設掛載之後會收到 `activate()` 或 `focus()`。'));
  assert.ok(!line.includes('仍會被呼叫'), '舊的說法會讓人以為每個場景都還會收到');
});

test('介面文件：第 5 節第 7 步提到 activate()，不叫的情況有兩種：被接手、重新載入', () => {
  const step = lineStarting('7. 提交成功');
  assert.ok(step, '找不到第 7 步');
  assert.ok(step.includes('沒有其他請求接手、也沒有進入重新載入時，才交出操作，先呼叫 `activate()`（有的話），再嘗試聚焦（呼叫 `focus()`）'));
});

// ── 四、換層不在別人的呼叫中間開始 ──
// 主程式同步叫到外面的程式時，外面的程式當場同步叫了控制器的 travel()（測試直接叫控制器，等同頁面上的測試入口）。
// 每一個位置都斷言：town 的事件是「掛載 →（activate → focus）→ 卸載」，各最多一次，卸載之後沒有再收到 activate 或 focus；
// 最後的目前場景、安全點和網址是後叫的那一趟的目的地

// 讓測試能在 mount() 回傳的物件上放 getter：getters 裡的屬性原樣放上去，每次讀都會執行
function reentryWorld({ town = {}, arena = {} } = {}) {
  const w = makeWorld();
  let toDock = null;
  // 只叫一次：第一次叫的時候，下一趟換層從這裡開始
  const reenter = () => { toDock ??= w.controller.travel(80, 'dock'); };
  w.add('town', typeof town === 'function' ? town({ reenter, w }) : town);
  w.add('arena', typeof arena === 'function' ? arena({ reenter, w }) : arena);
  w.add('dock', { instance: { activate() {} } });
  return { w, reenter, dock: () => toDock };
}

const eventsOf = (w, id) => w.events.filter((e) => e.startsWith(`${id}:`));

async function assertReentered({ w, dock }, townEvents) {
  await flush(); // 換層晚一個微任務才開始：先讓先叫的那一趟走到外面程式叫換層的那一步
  assert.ok(dock(), '同步叫的那一趟換層有開始');
  assert.equal(await dock(), true, '後叫的那一趟換層成功');
  await flush();
  assert.deepEqual(eventsOf(w, 'town'), townEvents, 'town 的事件順序');
  const lastTown = w.events.findLastIndex((e) => e.startsWith('town:'));
  const firstDock = w.events.findIndex((e) => e.startsWith('dock:'));
  assert.ok(lastTown < firstDock, 'town 的事件都在 dock 的事件之前');
  assert.deepEqual(eventsOf(w, 'dock'), ['dock:activate', 'dock:focus']);
  for (const id of ['town', 'arena']) assert.equal(w.stats[id].mounts, w.stats[id].unmounts, `${id} 掛載幾次就卸載幾次`);
  assert.equal(w.stats.town.mounts, 1);
  assert.equal(w.stats.dock.mounts, 1);
  assert.equal(w.stats.dock.unmounts, 0);
  assert.equal(w.where(), '80/dock');
  assert.equal(sceneInDoc(w.backend.doc), 'dock');
  assert.equal(w.env.urls.at(-1), '80/dock');
}

const ENTERED = ['town:activate', 'town:focus', 'town:unmount'];

test('介面文件：第 5 節說明換層不會在別的呼叫中間開始', () => {
  const line = lineStarting('換層不會在別的呼叫中間開始');
  assert.ok(line, '第 5 節開頭找不到這一句');
  assert.ok(line.includes('同步要求換層'));
  assert.ok(line.includes('主程式這一段呼叫結束之後才開始'));
  for (const promised of ['一定', '都會', '永遠']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('重入：activate() 裡同步叫換層，town 的順序是 activate、focus、卸載', OPTS, async () => {
  const r = reentryWorld({ town: ({ reenter }) => ({ instance: { activate: reenter } }) });
  await r.w.controller.travel(80, 'town');
  await assertReentered(r, ENTERED);
});

test('重入：focus() 裡同步叫換層，town 的順序是 activate、focus、卸載', OPTS, async () => {
  const r = reentryWorld({ town: ({ reenter }) => ({ instance: { activate() {}, focus: reenter } }) });
  await r.w.controller.travel(80, 'town');
  await assertReentered(r, ENTERED);
});

test('重入：輸入服務通知操作權換人的訂閱者裡同步叫換層，town 的順序是 activate、focus、卸載', OPTS, async () => {
  const r = reentryWorld({
    town: ({ reenter, w }) => ({
      onMount: (svc) => { svc.input.attachDocument({}, { onActiveChange: (active) => { if (active) reenter(); } }); },
      instance: { activate() {} },
    }),
  });
  // 和真的輸入服務一樣：操作權在「場景」和「不是場景」之間換的時候，同步通知訂閱者
  const { w } = r;
  const subs = new Set();
  const setOwner = w.input.setOwner.bind(w.input);
  w.input.setOwner = (next, reason) => {
    const was = w.input.owner === 'scene';
    setOwner(next, reason);
    const now = w.input.owner === 'scene';
    if (was !== now) for (const sub of [...subs]) sub(now);
  };
  w.input.attachDocument = (_win, { onActiveChange } = {}) => { subs.add(onActiveChange); return () => subs.delete(onActiveChange); };
  await w.controller.travel(80, 'town');
  await assertReentered(r, ENTERED);
});

test('重入：取消訊號的監聽器裡同步叫換層（目前場景被拆的時候），town 只卸載一次', OPTS, async () => {
  const r = reentryWorld({
    town: ({ reenter }) => ({
      onMount: (_svc, context) => { context.signal.addEventListener('abort', reenter); },
      instance: { activate() {} },
    }),
  });
  await r.w.controller.travel(80, 'town');
  const toArena = r.w.controller.travel(80, 'arena');
  await assertReentered(r, ENTERED);
  await toArena;
  assert.equal(r.w.stats.arena.mounts, 0, '先叫的 arena 被後叫的 dock 取代，沒有掛載');
});

test('重入：取消訊號的監聽器裡同步叫換層（準備中的場景被取代的時候），arena 只卸載一次', OPTS, async () => {
  const hold = gate();
  const r = reentryWorld({
    arena: ({ reenter }) => ({
      onMount: async (_svc, context) => { context.signal.addEventListener('abort', reenter); await hold.pass(); },
    }),
  });
  const { w } = r;
  w.add('extra');
  await w.controller.travel(80, 'town');
  const toArena = w.controller.travel(80, 'arena');
  await hold.entered;
  const toExtra = w.controller.travel(80, 'extra');
  hold.open();
  await flush();
  assert.ok(r.dock(), '同步叫的那一趟換層有開始');
  assert.equal(await r.dock(), true);
  await Promise.all([toArena, toExtra]);
  await flush();
  assert.equal(w.stats.arena.mounts, 1);
  assert.equal(w.stats.arena.unmounts, 1, 'arena 只卸載一次');
  assert.deepEqual(eventsOf(w, 'arena'), ['arena:unmount']);
  assert.equal(w.stats.extra.mounts, w.stats.extra.unmounts);
  assert.equal(w.where(), '80/dock');
  assert.equal(sceneInDoc(w.backend.doc), 'dock');
  assert.equal(w.env.urls.at(-1), '80/dock');
});

test('重入：mount() 回傳物件的 getter 裡同步叫換層，這一趟被後叫的取代，沒有進場；town 只卸載一次，沒有收到 activate 或 focus', OPTS, async () => {
  const r = reentryWorld({ town: ({ reenter }) => ({ instance: { activate() {} }, getters: { get kind() { reenter(); return 'hall'; } } }) });
  assert.equal(await r.w.controller.travel(80, 'town'), false, '被後叫的取代，不進場');
  await assertReentered(r, ['town:unmount']);
});

test('重入：unmount() 的同步段裡叫換層，town 只卸載一次，最後到後叫的 dock', OPTS, async () => {
  const r = reentryWorld({
    town: ({ reenter }) => ({
      instance: { activate() {} },
      unmount: (context) => { reenter(); return context.scope.close(); },
    }),
  });
  await r.w.controller.travel(80, 'town');
  const toArena = r.w.controller.travel(80, 'arena');
  await assertReentered(r, ENTERED);
  await toArena;
  assert.equal(r.w.stats.arena.mounts, 0, '先叫的 arena 被後叫的 dock 取代，沒有掛載');
});

test('重入：scope 的清理函式裡同步叫換層，town 只卸載一次，最後到後叫的 dock', OPTS, async () => {
  const r = reentryWorld({
    town: ({ reenter }) => ({
      onMount: (_svc, context) => { context.scope.defer(reenter); },
      instance: { activate() {} },
    }),
  });
  await r.w.controller.travel(80, 'town');
  const toArena = r.w.controller.travel(80, 'arena');
  await assertReentered(r, ENTERED);
  await toArena;
  assert.equal(r.w.stats.arena.mounts, 0, '先叫的 arena 被後叫的 dock 取代，沒有掛載');
});

test('重入：選單開關的訂閱者裡同步叫換層（換層開頭收起選單的時候），town 只卸載一次，最後到後叫的 dock', OPTS, async () => {
  const r = reentryWorld({
    town: ({ reenter }) => ({
      onMount: (svc) => { svc.ui.onMenuChange(() => reenter()); },
      instance: { activate() {} },
    }),
  });
  const { w } = r;
  const subs = new Set();
  w.ui.onMenuChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
  w.ui.closeMenu = () => {
    if (!w.ui.menuOpen) return;
    w.ui.menuOpen = false;
    for (const fn of [...subs]) fn({ open: false });
  };
  await w.controller.travel(80, 'town');
  w.ui.menuOpen = true; // 玩家開著系統選單的時候換層
  const toArena = w.controller.travel(80, 'arena');
  await assertReentered(r, ENTERED);
  await toArena;
  assert.equal(w.stats.arena.mounts, 0, '先叫的 arena 被後叫的 dock 取代，沒有掛載');
});

test('重入：beforeUnmount() 的同步段裡叫換層，town 只卸載一次，最後到後叫的 dock', OPTS, async () => {
  const r = reentryWorld({ town: ({ reenter }) => ({ instance: { activate() {}, beforeUnmount: reenter } }) });
  await r.w.controller.travel(80, 'town');
  const toArena = r.w.controller.travel(80, 'arena');
  await assertReentered(r, ['town:activate', 'town:focus', 'town:beforeUnmount', 'town:unmount']);
  await toArena;
  assert.equal(r.w.stats.arena.mounts, 0, '先叫的 arena 被後叫的 dock 取代，沒有掛載');
});

// ── 五、自動回退過一次之後，下一次換層成功之前又失敗：不再自動回退 ──
// 場景自己要求去一個一直失敗的目的地：主程式回退過一次之後，再失敗就停在有按鈕的錯誤畫面，不會沒有盡頭地回退、重掛、再要求

// 等這個世界裡場景自己要求的換層都做完。世界要用 manualDefer 建：services.travel.request 排的換層放在 w.deferred，不靠真的計時器，
// 所以機器再忙也不會因為計時器晚到而超過時限。每一輪先讓出一次事件迴圈（setImmediate 在所有微任務之後，換層本身只靠微任務），
// 再把排著的換層一個一個送出去；連續 SETTLE_QUIET_ROUNDS 輪沒有東西可送就結束。
// 為什麼夠：一次換層（含失敗之後的回退、重掛）從頭到尾只靠微任務，一次 flush 就跑完；它做完之後場景才可能排下一個要求，
// 所以每一輪最多接上一個要求。場景自己發出的要求在每個世界裡總共不超過 MAX_ASKS（6）次，連鎖最多 6 輪，
// 再加 SETTLE_QUIET_ROUNDS 輪確認沒有新的排進來；SETTLE_MAX_ROUNDS 比這個多很多。
// 輪數用完還有東西在送，代表換層沒有盡頭，直接丟錯，不會悄悄通過
const SETTLE_QUIET_ROUNDS = 3;
const SETTLE_MAX_ROUNDS = 200;
async function settleTimers(w) {
  if (!w.manualDefer) throw new Error('settleTimers 只能用在 manualDefer 的世界');
  let quiet = 0;
  for (let round = 0; round < SETTLE_MAX_ROUNDS; round += 1) {
    await flush();
    const due = w.deferred.splice(0);
    for (const fn of due) fn();
    quiet = due.length === 0 ? quiet + 1 : 0;
    if (quiet >= SETTLE_QUIET_ROUNDS) return;
  }
  throw new Error(`settleTimers：${SETTLE_MAX_ROUNDS} 輪之後還有換層在排，沒有盡頭`);
}
const THREE_BUTTONS = ['重試', '開原本的單層網址', '回到上一個場景'];
const MAX_ASKS = 6; // 測試自己的保險：每個測試世界裡，場景自己發出的要求超過這個次數就不再發，免得壞掉的程式讓測試跑不完
// 場景自己要求換層，一律包在這裡：總數有上限，測試結束之後也不再發新的（排著的計時器就不會再生出新的）
const askGuards = new Set();
afterEach(() => { for (const guard of askGuards) guard.stop(); askGuards.clear(); });
function newAskGuard() {
  const state = { asked: 0, over: false };
  const tryAsk = (go) => {
    if (state.over || state.asked >= MAX_ASKS) return;
    state.asked += 1;
    go();
  };
  tryAsk.count = () => state.asked;
  tryAsk.stop = () => { state.over = true; };
  askGuards.add(tryAsk);
  return tryAsk;
}

// town 是第一站；b 每次正式進場之後（activate）都要求去 d；d 照 fail 的方式失敗。dFails.on 可以中途關掉，讓 d 成功
// 要求寫在 activate() 裡，不寫在 mount() 裡：mount() 途中提出的要求算轉交，另外有格子測；這裡測的是進場之後自己要求
function chainWorld({ fail = 'load', ask = 'request' } = {}) {
  const w = makeWorld({ manualDefer: true });
  const tries = { d: 0 };
  const dFails = { on: true };
  const tryAsk = newAskGuard();
  w.add('town');
  w.add('b', {
    instance: { activate() { tryAsk(() => (ask === 'request' ? w.probes.b.services.travel.request(80, 'd') : w.controller.travel(80, 'd'))); } },
  });
  w.add('d', {
    onLoad: async () => { tries.d += 1; if (fail === 'load' && dFails.on) throw new Error('d 載入壞了'); },
    onMount: async () => { if (fail === 'mount' && dFails.on) throw new Error('d 掛載壞了'); },
  });
  if (fail === 'commit') w.backend.beforeWrite = (next) => { if (dFails.on && sceneInDoc(next) === 'd') throw new Error('寫入失敗'); };
  return { w, tries, dFails, tryAsk };
}

const lastError = (w) => w.ui.errors.at(-1);
const pressLabel = (w, label) => lastError(w).actions.find(([l]) => l === label)[1]();

for (const fail of ['load', 'mount', 'commit']) {
  for (const ask of ['request', 'activate']) {
    test(`場景進場之後自己要求去一直失敗的目的地（${fail} 失敗、在 activate() 裡 ${ask === 'request' ? 'services.travel.request' : '叫 travel()'}）：回退一次之後停在三顆按鈕的錯誤畫面`, OPTS, async () => {
      const { w, tries } = chainWorld({ fail, ask });
      await w.controller.travel(80, 'town');
      await w.controller.travel(80, 'b');
      await settleTimers(w);
      assert.equal(tries.d, 2, 'd 只試兩次：原本一次，回退之後 b 再要求的一次');
      assert.equal(w.stats.b.mounts, 2, 'b 掛載兩次');
      assert.equal(w.ui.errors.length, 1, '只有一張錯誤畫面');
      assert.ok(lastError(w).text.startsWith('載入失敗'), lastError(w).text);
      assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
      assert.equal(w.where(), null, '沒有目前場景');
      assert.equal(w.input.owner, 'travel');
      assert.equal(w.env.urls.at(-1), '80/b', '網址在 b');
      assert.equal(sceneInDoc(w.backend.doc), 'b', '安全點在 b');
    });
  }
}

// 回退重掛的場景用別的路要求換層：在 focus()、更新函式、取消訊號的監聽器裡，或兩個場景互相要求，都有盡頭
function askingWorld(how) {
  const w = makeWorld({ frame: createFrameService({ log: { error() {} } }), manualDefer: true });
  const tries = { d: 0 };
  const tryAsk = newAskGuard();
  w.add('town');
  const sceneB = {
    focus: { instance: { focus() { tryAsk(() => w.controller.travel(80, 'd')); } } },
    frame: { onMount: (svc) => { let once = false; svc.frame.onFrame(() => { if (once) return; once = true; tryAsk(() => w.controller.travel(80, 'd')); }); } },
    abort: {
      onMount: (_svc, context) => { context.signal.addEventListener('abort', () => { tryAsk(() => w.controller.travel(80, 'd')); }); },
      instance: { activate() { tryAsk(() => w.probes.b.services.travel.request(80, 'd')); } },
    },
  }[how];
  w.add('b', sceneB);
  w.add('d', {
    onLoad: async () => { tries.d += 1; throw new Error('d 載入壞了'); },
  });
  return { w, tries };
}

// 兩個場景互相要求對方：b 每次進場之後都要求去 d，d 進場之後就要求回 b；b 只有第一次載得進來，之後一直失敗
test('兩個場景互相要求對方、其中一個之後一直失敗：嘗試的次數有上限，最後停在三顆按鈕的錯誤畫面', OPTS, async () => {
  const w = makeWorld({ manualDefer: true });
  const tries = { b: 0, d: 0 };
  const tryAsk = newAskGuard();
  w.add('town');
  w.add('b', {
    onLoad: async () => { tries.b += 1; if (tries.b > 1) throw new Error('b 載入壞了'); },
    instance: { activate() { tryAsk(() => w.probes.b.services.travel.request(80, 'd')); } },
  });
  w.add('d', {
    onLoad: async () => { tries.d += 1; },
    instance: { activate() { tryAsk(() => w.probes.d.services.travel.request(80, 'b')); } },
  });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'b');
  await settleTimers(w);
  assert.ok(tryAsk.count() < MAX_ASKS, `沒有碰到測試的保險上限（b ${tries.b} 次、d ${tries.d} 次）`);
  assert.deepEqual(labelsOf(lastError(w)), THREE_BUTTONS);
  assert.equal(w.where(), null);
});

for (const how of ['focus', 'frame', 'abort']) {
  test(`場景在 ${{ focus: 'focus()', frame: '更新函式', abort: '取消訊號的監聽器' }[how]} 裡要求去一直失敗的目的地：回退一次之後停在三顆按鈕的錯誤畫面，沒有循環`, OPTS, async () => {
    const { w, tries } = askingWorld(how);
    await w.controller.travel(80, 'town');
    await w.controller.travel(80, 'b');
    for (let i = 0; i < 8; i += 1) { step(); await settleTimers(w); }
    assert.equal(tries.d, 2, 'd 只試兩次：原本一次，回退之後 b 再要求的一次');
    assert.deepEqual(labelsOf(lastError(w)), THREE_BUTTONS);
    assert.equal(w.where(), null);
  });
}

// 只供檢視的場景進場不提交、不更新最後成功的場景：不算「有新的安全點」，不清自動回退的旗標
test('一般場景要求只供檢視的場景，它再要求一直失敗的目的地：回退一次之後停在三顆按鈕的錯誤畫面，嘗試的次數有上限', OPTS, async () => {
  const w = makeWorld({ manualDefer: true });
  const tries = { b: 0 };
  const tryAsk = newAskGuard();
  w.add('town');
  w.add('c', { onMount: (svc) => { tryAsk(() => svc.travel.request(80, 'e')); } });
  w.add('e', { status: 'view-only', instance: { activate() { tryAsk(() => w.controller.travel(80, 'b')); } } });
  w.add('b', { onLoad: async () => { tries.b += 1; throw new Error('b 載入壞了'); } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'c');
  await settleTimers(w);
  assert.equal(tries.b, 2, 'b 只試兩次：原本一次，回退之後再一次');
  assert.deepEqual(labelsOf(lastError(w)), THREE_BUTTONS);
  assert.equal(w.where(), null);
});

test('回退過一次之後，只供檢視的場景進場不清旗標：下一次失敗不自動回退；有提交的換層成功才清', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('view', { status: 'view-only' });
  w.add('c');
  w.add('bad', { onLoad: async () => { throw new Error('bad 載入壞了'); } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'bad'); // 自動回退到 town，旗標設起來
  assert.equal(w.where(), '80/town');
  assert.equal(await w.controller.travel(80, 'view'), true); // 只供檢視：沒有新的安全點
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), null, '旗標還在，不自動回退');
  assert.deepEqual(labelsOf(lastError(w)), THREE_BUTTONS);
  assert.equal(await w.controller.travel(80, 'c'), true); // 有提交的換層成功：旗標清掉
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), '80/c', '又可以自動回退一次');
});

test('回退之後停在錯誤畫面：按「回到上一個場景」是一趟一般的換層，之後的嘗試有上限，不會沒有盡頭', OPTS, async () => {
  const { w, tries } = chainWorld({ fail: 'load', ask: 'request' });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'b');
  await settleTimers(w);
  for (let round = 1; round <= 2; round += 1) {
    const before = tries.d;
    assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
    await pressLabel(w, '回到上一個場景');
    await settleTimers(w);
    assert.equal(tries.d - before, 2, `第 ${round} 次按：b 進場、要求 d 失敗、回退一次、再要求一次失敗，然後停下`);
  }
  assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
  assert.equal(w.where(), null);
});

test('停在錯誤畫面之後按「重試」而且目的地這次成功：正常進去，之後那裡再去別處失敗時，照常自動回退', OPTS, async () => {
  const { w, tries, dFails, tryAsk } = chainWorld({ fail: 'load', ask: 'request' });
  let asked = false;
  w.add('e', { onLoad: async () => { throw new Error('e 載入壞了'); } });
  w.add('d', {
    onLoad: async () => { tries.d += 1; if (dFails.on) throw new Error('d 載入壞了'); },
    onMount: async (svc) => { if (!dFails.on && !asked) { asked = true; tryAsk(() => svc.travel.request(80, 'e')); } },
    instance: {},
  });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'b');
  await settleTimers(w);
  assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
  dFails.on = false;
  const errorsBefore = w.ui.errors.length;
  assert.equal(await pressLabel(w, '重試'), true, 'd 這次成功');
  await settleTimers(w);
  // d 進場之後去 e 失敗：旗標已經清掉，自動回退到 d
  assert.equal(w.where(), '80/d');
  assert.equal(w.ui.errors.length, errorsBefore, '沒有新的錯誤畫面');
  assert.equal(w.input.owner, 'scene');
});

test('一般情況不變：town → bad 失敗自動回到 town；之後去 c 成功；再去 bad 失敗，仍然自動回到 c', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('c');
  w.add('bad', { onLoad: async () => { throw new Error('bad 載入壞了'); } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), '80/town');
  assert.equal(w.ui.errors.length, 0);
  assert.equal(await w.controller.travel(80, 'c'), true);
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), '80/c', '又自動回到 c');
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.input.owner, 'scene');
});

test('town → bad 失敗自動回到 town；玩家馬上再去 bad 又失敗：這次不自動回退，停在三顆按鈕的錯誤畫面，按「回到上一個場景」回到 town', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('bad', { onLoad: async () => { throw new Error('bad 載入壞了'); } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), '80/town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), null, '這次不自動回退');
  assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
  assert.equal(w.input.owner, 'travel');
  assert.equal(await pressLabel(w, '回到上一個場景'), true);
  assert.equal(w.where(), '80/town');
  assert.equal(w.input.owner, 'scene');
});

test('回退過一次之後，沒登錄的目的地不動旗標：之後再失敗仍然不自動回退', OPTS, async () => {
  const w = makeWorld();
  w.add('town');
  w.add('bad', { onLoad: async () => { throw new Error('bad 載入壞了'); } });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'bad'); // 自動回退，旗標設起來
  assert.equal(await w.controller.travel(80, 'nowhere'), false); // 沒登錄：不佔序號，不動旗標
  assert.equal(w.where(), '80/town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.where(), null, '旗標還在，不自動回退');
  assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
});

test('回退過一次之後，描述檔檢查沒過的目的地不動旗標：原場景不重掛，按「返回目前場景」之後再失敗仍然不自動回退', OPTS, async () => {
  const gate = { reject: false };
  const w = makeWorld({
    controllerOptions: {
      checkFloorEntry: () => (gate.reject ? { ok: false, code: 'missing-service', detail: '缺服務', message: '這個目的地需要的服務還沒有' } : { ok: true }),
      availableServices: {},
    },
  });
  w.add('town');
  w.add('c');
  w.add('d', { onLoad: async () => { throw new Error('d 載入壞了'); } });
  w.add('k', { onLoad: async () => { throw new Error('k 載入壞了'); } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'd'), false); // 自動回退到 town，旗標設起來
  assert.equal(w.where(), '80/town');
  const townMounts = w.stats.town.mounts;
  gate.reject = true;
  assert.equal(await w.controller.travel(80, 'c'), false); // 已登錄，但描述檔檢查沒過
  gate.reject = false;
  assert.equal(w.controller.lastTravel.status, 'missing-service', '拒絕的代碼');
  assert.equal(w.stats.c.mounts, 0, 'c 沒有掛載');
  assert.equal(w.stats.town.mounts, townMounts, '原場景沒有被重新掛載');
  assert.equal(w.where(), '80/town');
  assert.deepEqual(labelsOf(lastError(w)), ['返回目前場景', '開原本的單層網址']);
  await lastError(w).actions[0][1]();
  assert.equal(w.input.owner, 'scene');
  assert.equal(await w.controller.travel(80, 'k'), false);
  assert.equal(w.where(), null, '旗標還在，不自動回退');
  assert.deepEqual(labelsOf(lastError(w)), THREE_BUTTONS);
  assert.equal(w.stats.town.mounts, townMounts, '原場景沒有被重新掛載');
});

test('回退那一趟自己也失敗：照原本，顯示兩件事都失敗的畫面（三顆按鈕）', OPTS, async () => {
  const w = makeWorld();
  let townMounts = 0;
  let badLoads = 0;
  w.add('town', { onMount: async () => { townMounts += 1; if (townMounts > 1) throw new Error('town 掛載壞了'); } });
  w.add('bad', { onLoad: async () => { badLoads += 1; throw new Error('bad 載入壞了'); } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(w.ui.errors.length, 1);
  assert.ok(lastError(w).text.includes('也失敗'), lastError(w).text);
  assert.deepEqual(lastError(w).actions.map(([l]) => l), THREE_BUTTONS);
  // 「重試」再去原本要去的目的地；「回到上一個場景」再試一次回退。每一顆都在當時新建的畫面上按
  const badBefore = badLoads;
  await lastError(w).actions[0][1]();
  assert.equal(badLoads, badBefore + 1, '「重試」去的是原本要去的 bad');
  assert.deepEqual(labelsOf(lastError(w)), THREE_BUTTONS, '重試之後新建的畫面');
  const townBefore = townMounts;
  await pressLabel(w, '回到上一個場景');
  assert.equal(townMounts, townBefore + 1, '「回到上一個場景」再試一次回退到 town');
});

test('自動回退過一次之後，下一趟要去的就是最後成功的場景而且這次失敗：畫面只有「重試」和「開原本的單層網址」兩顆，沒有「回到上一個場景」', OPTS, async () => {
  const w = makeWorld();
  let townFails = false;
  w.add('town', { onMount: async () => { if (townFails) throw new Error('town 掛載壞了'); } });
  w.add('bad', { onLoad: async () => { throw new Error('bad 載入壞了'); } });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false); // 自動回退到 town，旗標設起來
  assert.equal(w.where(), '80/town');
  townFails = true;
  assert.equal(await w.controller.travel(80, 'town'), false); // 要去的就是最後成功的 town，這次失敗
  assert.equal(w.where(), null);
  assert.deepEqual(labelsOf(lastError(w)), ['重試', '開原本的單層網址']);
  townFails = false;
  assert.equal(await pressLabel(w, '重試'), true, '兩顆時按「重試」就是回去');
  assert.equal(w.where(), '80/town');
});

test('介面文件：自動回退過一次之後，失敗的那一趟沒有被更新的要求接手才顯示復原按鈕；已有新要求接手、描述檔檢查沒過、進場回呼改道的情況照實寫；按鈕不是固定三顆', () => {
  const line = lineStarting('- 主程式自動回退過一次之後');
  assert.ok(line, '第 5 節找不到這一條');
  assert.ok(line.includes('直到從主程式這邊（選單、錯誤畫面上的按鈕、開頁、測試入口）要求的一趟換層成功提交安全點並進場為止，這一頁還沒進入重新載入時，載入、掛載或提交失敗的那一趟只要沒有被更新的要求接手，就顯示復原按鈕，不再自動回退'));
  assert.ok(line.includes('若已有新要求接手，原寫入失敗時仍由新要求接手。描述檔檢查未通過也不會中止原本正在進行的換層。進場回呼自動改道時，這些情況仍可能重複'));
  assert.ok(!line.includes('之後的載入、掛載或提交失敗都不再自動回退'), '舊的說法寫得太滿，沒有限定是哪一趟失敗');
  assert.ok(line.includes('場景自己用 `services.travel.request` 要求的換層成功，不算。從主程式這邊要求去的場景如果在掛載時又轉交出去，看它自己有沒有先進場：它先提交進場，算；它還沒提交就被轉交的那一趟取代、最後進場的是轉交的目的地，不算（那一趟是場景要求的）'));
  assert.ok(line.includes('玩家只用樓層裡的傳送門換層的話，這一頁還沒進入重新載入時，之後失敗的那一趟只要沒有被更新的要求接手，就不會自動回退，會停在有「重試」和「開原本的單層網址」的錯誤畫面（最後成功的場景和這次失敗的目的地不同時，另外有「回到上一個場景」）；從選單換層、按「重試」或按「回到上一個場景」成功之後才恢復'));
  assert.ok(line.includes('復原按鈕是「重試」和「開原本的單層網址」'));
  assert.ok(line.includes('最後成功的場景和這次失敗的目的地不同時，另外有「回到上一個場景」；兩者相同時按「重試」就是回去'));
  assert.ok(line.includes('「回到上一個場景」是一趟一般的換層'));
  assert.ok(line.includes('回退那一趟自己失敗時的畫面除外：畫面說明兩件事都失敗，按鈕是「重試」（再去原本要去的目的地）、「開原本的單層網址」和「回到上一個場景」（再試一次回退）'));
  assert.ok(line.includes('只供檢視的場景進場不提交，不算'));
  assert.ok(line.includes('這一頁已經進入重新載入時，失敗的那一趟不回退、不顯示這些按鈕，見「寫安全點太久」那一條'));
  assert.ok(!line.includes('照上表處理'), '上面的表沒有重新載入那一列，不能指向它');
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：失敗表的「掛載失敗」那一列指向自動回退的條件，不讓人讀成每次都回退', () => {
  const row = lineStarting('| 掛載失敗 |');
  assert.ok(row, '失敗表找不到「掛載失敗」那一列');
  assert.ok(row.includes('自動回退過一次之後，在從主程式這邊要求的換層成功之前不再回退，條件和例外見這張表下面「主程式自動回退過一次之後」那一條'));
  assert.ok(row.includes('不再回退'), '要說清楚是不再回退，不是會回退');
});

test('介面文件：4.5 節說明還沒進場提出的要求算轉交；進場的分界是主程式把這一次掛載設為目前場景', () => {
  const line = lineStarting('- 場景還沒正式進場時');
  assert.ok(line, '4.5 節找不到這一條');
  assert.ok(line.includes('（`mount()` 途中、寫安全點期間）提出的要求算轉交'));
  assert.ok(line.includes('`travel.request` 回 `false`，主程式記警告'));
  assert.ok(line.includes('沒有受理的話，場景照常掛載完成'));
  assert.ok(line.includes('從主程式把這一次掛載設為目前場景起（這時可能還沒呼叫 `activate()`）提出的要求不受這一條限制'));
  assert.ok(!line.includes('從 `activate()` 起'), '分界不是 activate()：操作權換人的通知可能比 activate() 早');
  assert.ok(!line.includes('請在這時丟錯'), '純轉交那一句換成新的寫法');
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：4.5 節純轉交的場景：mount() 還沒回傳時被拒可以讓這次掛載失敗，受理不保證會到，寫安全點期間丟錯不會讓掛載失敗', () => {
  const line = lineStarting('- 純轉交的場景在 `mount()` 還沒回傳時');
  assert.ok(line, '4.5 節找不到這一條');
  assert.ok(line.includes('要求如果被拒，可以讓這次掛載失敗'));
  assert.ok(line.includes('受理也不保證會到：來源如果還是會進場，請保留可以用的內容或返回的操作'));
  assert.ok(line.includes('寫安全點期間 `mount()` 已經回傳，在別的非同步回呼裡丟錯，不會讓這次掛載失敗'));
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：4.5 節被限制的是同一串裡由還沒進場的場景提出的轉交；自動回退帶著名單，但回退本身不受名單限制', () => {
  const line = lineStarting('- 被限制的是');
  assert.ok(line, '4.5 節找不到這一條');
  assert.ok(line.includes('同一串裡由還沒進場的場景提出的轉交'));
  assert.ok(line.includes('帶玩家來到這個場景的那一次換層、它之前的轉交、和中間的自動回退，要求過的目的地都不再受理'));
  assert.ok(line.includes('自動回退帶著同一份名單，但主程式自己的回退不受名單限制，仍然可以回到名單上的場景'));
  assert.ok(line.includes('場景 B 已經提交成為最後的安全點、目的地 D 又失敗時，回退重新掛載的 B 在掛載時再轉交 D 會被拒'));
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：4.5 節轉交算不算看的是提出的時候，但最後安全點在哪裡、來源有沒有被重新掛載會隨送達的時機不同', () => {
  const line = lineStarting('- 轉交算不算');
  assert.ok(line, '4.5 節找不到這一條');
  assert.ok(line.includes('看的是要求提出的時候'));
  assert.ok(line.includes('最後安全點在哪裡、來源有沒有被重新掛載，仍然會隨排好的要求什麼時候送到而不同'));
  assert.ok(!line.includes('不受掛載快慢影響'));
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：4.5 節還留著的限制：一圈裡只要有一個場景是進場之後才要求、沒有一趟以失敗結束，主程式不會擋', () => {
  const line = lineStarting('- 一圈裡只要有一個場景是正式進場之後才要求的');
  assert.ok(line, '4.5 節找不到這一條');
  assert.ok(line.includes('而且沒有一趟以失敗結束（被取代之後才丟錯的不算），主程式不會擋'));
  assert.ok(!line.includes('而且都不失敗'), '被取代之後才丟錯的，主程式不算失敗');
  assert.ok(line.includes('A 掛載時轉去 B、B 進場之後又要求回 A：B 每一圈都真的拿到操作，分不出是玩家走過去還是場景自己要求的'));
  assert.ok(!line.includes('每一趟都有場景真的拿到操作'), '一圈裡的 A 從來沒有拿到操作');
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：4.5 節純轉交場景「回到上一個場景」回到哪裡：成功提交且仍是最後成功的場景就回到它，提交前被取代或提交失敗就回到較早的安全點', () => {
  const line = lineStarting('- 純轉交場景若也成功提交安全點');
  assert.ok(line, '4.5 節找不到這一條');
  assert.ok(line.includes('純轉交場景若也成功提交安全點，且仍是最後成功的場景，按「回到上一個場景」會回到它'));
  assert.ok(line.includes('若它在提交前被取代或提交失敗，會回到較早的安全點'));
  assert.ok(!line.includes('主程式照樣會寫它的安全點'), '舊的說法沒有講提交前被取代的情況');
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

test('介面文件：場景不要在自己的回呼裡呼叫測試入口 window.__shell.travel()', () => {
  const line = lineStarting('- 場景不要在自己的回呼裡呼叫');
  assert.ok(line, '第 5 節找不到這一條');
  assert.ok(line.includes('呼叫 `window.__shell.travel()`'), '要直接寫出測試入口的名稱，不用「它」');
  assert.ok(line.includes('用它互相要求換層可能停不下來，主程式不會擋'));
  for (const promised of ['一定', '永遠', '只記一筆']) assert.ok(!line.includes(promised), `不能寫「${promised}」`);
});

// ── 六、目前場景出過更新錯誤：「返回目前場景」和 Esc 不交還操作 ──
// 更新出錯的畫面（有「重試」）被描述檔檢查沒過的畫面蓋掉之後，按「返回目前場景」（Esc 走同一個函式）回到的還是更新出錯的畫面

const REJECT_TEXT = '這個目的地需要的服務還沒有';
const backAction = (w) => lastError(w).actions.find(([, , options]) => options?.back)[1];

// b 的更新函式第一次被呼叫時，先要求去一個描述檔檢查不過的目的地，再丟錯（rejectFirst 為 false 就只丟錯）
function frameRejectWorld({ rejectFirst = true, manualDefer = false } = {}) {
  loop.pending.clear();
  const frameLog = { errors: [], error(...args) { this.errors.push(args.join(' ')); } };
  const frame = createFrameService({ log: frameLog });
  const gateState = { reject: false };
  const w = makeWorld({
    frame,
    manualDefer,
    controllerOptions: { checkFloorEntry: () => (gateState.reject ? { ok: false, code: 'missing-service', detail: '缺服務', message: REJECT_TEXT } : { ok: true }), availableServices: {} },
  });
  let first = true;
  w.add('town');
  w.add('dock');
  w.add('b', {
    onMount: (svc) => {
      svc.frame.onFrame(() => {
        if (!first) return;
        first = false;
        if (rejectFirst) { gateState.reject = true; svc.travel.request(80, 'dock'); }
        throw new Error('更新壞了');
      });
    },
  });
  return Object.assign(w, { gateState });
}

async function frameThenRejected(options) {
  const w = frameRejectWorld({ ...options, manualDefer: true });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), true);
  step();
  assert.match(lastError(w).text, FRAME_ERROR, '先出現更新出錯的畫面');
  await settleTimers(w);
  return w;
}

test('更新函式出錯之後，排好的換層被描述檔檢查擋下：按「返回目前場景」（Esc 同一個動作）回到更新出錯的畫面，不交還操作', OPTS, async () => {
  const w = await frameThenRejected();
  assert.equal(lastError(w).text, REJECT_TEXT, '畫面被換成描述檔檢查沒過的那一張');
  assert.deepEqual(labelsOf(lastError(w)), ['返回目前場景', '開原本的單層網址']);
  const errorsBefore = w.ui.errors.length;
  backAction(w)();
  assert.equal(w.ui.errors.length, errorsBefore + 1, '重新顯示一張錯誤畫面');
  assert.match(lastError(w).text, FRAME_ERROR);
  assert.deepEqual(labelsOf(lastError(w)), ['重試', '開原本的單層網址']);
  assert.equal(w.input.owner, 'travel', '操作還在主程式');
});

test('場景沒有出過更新錯誤：「返回目前場景」照原本交還操作', OPTS, async () => {
  const w = frameRejectWorld({ rejectFirst: false });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'b');
  w.gateState.reject = true;
  assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.equal(lastError(w).text, REJECT_TEXT);
  const errorsBefore = w.ui.errors.length;
  backAction(w)();
  assert.equal(w.ui.errors.length, errorsBefore, '沒有新的錯誤畫面');
  assert.equal(w.input.owner, 'scene');
});

test('更新函式出錯之後再被描述檔檢查擋下：從那一張畫面按「重試」，照原本重新進這個場景', OPTS, async () => {
  const w = await frameThenRejected();
  backAction(w)();
  w.gateState.reject = false;
  assert.equal(await pressLabel(w, '重試'), true);
  assert.equal(w.where(), '80/b');
  assert.equal(w.stats.b.mounts, 2);
  assert.equal(w.input.owner, 'scene');
});

test('更新函式出錯之後再被描述檔檢查擋下：一趟有效的換層照常成功', OPTS, async () => {
  const w = await frameThenRejected();
  w.gateState.reject = false;
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.input.owner, 'scene');
});

test('這一頁正在重新載入的時候寫完的場景不進場，它的更新函式不會再被叫到：「正在重新載入」的畫面不被蓋掉', OPTS, async () => {
  const w = frameRejectWorld({ rejectFirst: false });
  w.add('dock', { onMount: (svc) => { svc.frame.onFrame(() => { throw new Error('更新壞了'); }); } });
  await w.controller.travel(80, 'town');
  const commit = holdCommit(w, 'dock');
  const toDock = w.controller.travel(80, 'dock');
  await commit.entered;
  await flush();
  w.timers.fire(10000); // 寫太久的提示出現
  pressReload(w);
  const shown = lastError(w).text;
  const errorsBefore = w.ui.errors.length;
  commit.open();
  await toDock;
  step(); // dock 沒有進場，這一幀不會叫到它
  assert.equal(w.ui.errors.length, errorsBefore, '沒有新的錯誤畫面');
  assert.equal(lastError(w).text, shown, '正在重新載入的畫面還在');
  assert.notEqual(w.input.owner, 'scene', '不交出操作');
});
