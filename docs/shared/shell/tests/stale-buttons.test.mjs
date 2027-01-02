// 換層控制器畫的有按鈕的畫面：畫面從畫面上換掉之後，它的按鈕再被呼叫一律不做事；還在畫面上時照常。
//   「換掉」是：畫另一張有按鈕的畫面、出現過場、收掉過場。只放開背景（ui.clearError()）不算。
//   主程式關閉（dispose）之後：會開新一趟換層的按鈕不做事；只是離開這一頁的按鈕在自己那一張還在畫面上時照常。
//   啟動和登入出錯的畫面不是換層控制器畫的，不在這裡。
// 存檔用真的共用存檔模組接記憶體後端；計時器、時鐘、介面都是假的，由測試決定先後。不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/stale-buttons.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as travelModule from '../travel.js';
import { createTravelController } from '../travel.js';
import { createShellUi } from '../ui.js';
import { VOLATILE_NOTE, watchSaveStorage } from '../menu.js';
import { createScope } from '../scope.js';
import { createSaveService } from '../services/save.js';
import { createDefault, memoryAdapter, SLOT } from '../../aincrad-save/save.js';

const OPTS = { timeout: 8000 };
const TICK = 250;
const HALT_TICK = 13; // 卸載期限：第 12 拍累計到、第 13 拍才判
const REJECT_TEXT = '描述檔不合格（測試用）';

const flush = () => new Promise((r) => setImmediate(r));
const never = () => new Promise(() => {});
// 有些換層會一直等（等寫安全點、等載入、這一頁已經不接受新的換層）：最多等這麼久，逾時就當它還沒結束
const soon = (p, ms = 150) => Promise.race([Promise.resolve(p), new Promise((r) => setTimeout(() => r('timeout'), ms))]);
const settled = (p) => soon(p).catch((err) => `丟錯：${err.message}`);

function gate() {
  let open;
  let arrive;
  const opened = new Promise((r) => { open = r; });
  const entered = new Promise((r) => { arrive = r; });
  return { entered, open: () => open(), pass: async () => { arrive(); await opened; } };
}

const services = [];
after(() => { for (const s of services) s.close(); });

function makeWorld({ save: customSave, onEntered, almanac } = {}) {
  const backend = memoryAdapter();
  const timers = { list: [], next: 1 };
  timers.setTimer = (fn, ms) => { const id = timers.next++; timers.list.push({ id, fn, ms }); return id; };
  timers.clearTimer = (id) => { timers.list = timers.list.filter((x) => x.id !== id); };
  timers.fire = (ms) => {
    const due = timers.list.filter((x) => x.ms === ms);
    timers.list = timers.list.filter((x) => x.ms !== ms);
    for (const x of due) x.fn();
  };
  const clock = { t: 0 };
  const log = { timings: [], warns: [], info() {}, warn(...a) { this.warns.push(a.join(' ')); this.onWarn?.(); }, error() {}, onWarn: null };
  const hold = { commit: null, mount: {}, fail: {}, frameBoom: false };
  const flags = { reject: false };
  const adapter = {
    map: backend.map,
    read: backend.read,
    async update(fn, key = 'main') {
      const out = fn(backend.map.get(key) ?? null);
      if (hold.commit && out?.puts?.some(([k]) => k === 'main')) await hold.commit.pass();
      for (const [k, v] of out?.puts || []) backend.map.set(k, v);
      return out?.result;
    },
  };
  const save = customSave ?? createSaveService({ adapter, handle: () => 'Tester', log });
  if (!customSave) services.push(save);
  const input = { owner: 'boot', why: '', setOwner(next, why) { if (this.failNext) { this.failNext = false; throw new Error('交操作出錯（測試用）'); } this.owner = next; this.why = why ?? ''; } };
  const fail = { menu: false, error: false, hide: false, splash: false };
  const ui = {
    errors: [], log: [], toasts: [], onError: null, onClear: null, onSplash: null, errorShown: false,
    toast(t) { this.toasts.push(t); },
    splash(t) {
      if (fail.splash) { fail.splash = false; throw new Error('過場畫不出來（測試用）'); }
      this.log.push(`splash:${t}`); this.errorShown = false;
      const hook = this.onSplash; // 過場一畫出來、還沒回來的當下，同步執行一次（模擬畫的當下舊按鈕被觸發）
      this.onSplash = null;
      hook?.(t);
    },
    hideSplash() {
      if (fail.hide) { fail.hide = false; throw new Error('收過場出錯（測試用）'); }
      this.log.push('hide'); this.errorShown = false;
    },
    clearError() { this.log.push('clear'); this.errorShown = false; this.onClear?.(); },
    closeMenu() { if (fail.menu) { fail.menu = false; throw new Error('收選單出錯（測試用）'); } },
    // onError：下一次 ui.error() 記錄完按鈕之後、回來之前同步執行一次（模擬畫面一出來，按鈕拿到焦點時同步觸發）
    error(text, actions, options) {
      if (fail.error) { fail.error = false; throw new Error('畫面畫不出來（測試用）'); }
      this.log.push(`error:${text}`);
      this.errors.push({ text, actions, options });
      const hook = this.onError;
      this.onError = null;
      this.errorShown = true;
      try { hook?.(text); } catch (err) { this.errorShown = false; throw err; }
    },
  };
  const env = {
    urls: [], opened: [], reloads: [],
    setUrl(f, s) { this.urls.push(`${f}/${s}`); }, setTitle() {}, createSlot: () => ({ remove() {} }),
    openUrl(u) { this.opened.push(u); }, reload(t) { this.reloads.push(t); }, now: () => clock.t, sleep: () => never(),
  };
  const frameFns = [];
  const stats = {};
  const scenes = {};
  const add = (id, { unmount, farewell, viewOnly = false } = {}) => {
    const s = { loads: 0, mounts: 0, unmounts: 0, focuses: 0 };
    stats[id] = s;
    scenes[id] = {
      title: id,
      safe_point: id,
      load: async () => {
        s.loads += 1;
        await hold.mount[id]?.load?.pass();
        return {
          async mount(slot, svc, context) {
            s.mounts += 1;
            hold.onMount?.(svc);
            svc.frame.onFrame(() => { if (hold.frameBoom) throw new Error('更新壞了（測試用）'); });
            await hold.mount[id]?.mount?.pass();
            if (hold.fail[id]?.(s.mounts)) throw new Error(`掛載失敗（測試用 ${id}）`);
            return {
              focus() { s.focuses += 1; },
              unmount() { s.unmounts += 1; return unmount ? unmount(context) : context.scope.close(); },
              ...(farewell ? { beforeUnmount: () => hold.farewell.pass() } : {}), // 換走它之前讓它收尾：卡在 hold.farewell 的閘門
              ...(viewOnly ? { status: 'view-only' } : {}),
            };
          },
        };
      },
    };
  };
  for (const id of ['town', 'arena', 'dock', 'extra', 'spare']) add(id);
  add('wedge', { unmount: never }); // 卸載永遠不回來：換走它的時候超過期限，這一頁停下來
  const badScenes = { town: { title: 'bad', safe_point: 'bad', load: async () => { throw new Error('描述檔不合格的層不該被載入'); } } };
  const FLOORS = { 80: { floor: 80, title: '測試層', entry: 'town', scenes }, 81: { floor: 81, title: '不合格的層', entry: 'town', bad: true, scenes: badScenes } };
  const resolveDestination = (floor, sceneId) => {
    const d = FLOORS[floor];
    if (!d) return null;
    if (sceneId == null) return { floor: Number(floor), scene: d.entry };
    return Object.hasOwn(d.scenes, sceneId) ? { floor: Number(floor), scene: sceneId } : null;
  };
  const controller = createTravelController({
    host: { append() {} }, ui, input, save, log, env, createScope, onEntered, almanac,
    frame: { onFrame: (fn) => { frameFns.push(fn); return () => {}; } }, settings: { get() {}, set() {}, onChange: () => () => {} }, session: {},
    registry: { FLOORS, resolveDestination },
    checkFloorEntry: (def) => (def.bad || flags.reject ? { ok: false, code: 'descriptor-invalid', detail: 'x', message: REJECT_TEXT } : { ok: true }),
    legacyUrlFor: (f) => `legacy/${f}`, setTimer: timers.setTimer, clearTimer: timers.clearTimer, deferRequest: (fn) => { fn(); },
  });
  const ticks = async (n) => { for (let i = 0; i < n; i++) { clock.t += TICK; timers.fire(TICK); await flush(); } };
  const ticksNow = (n) => { for (let i = 0; i < n; i++) { clock.t += TICK; timers.fire(TICK); } }; // 同步走拍：給「畫的當下」用
  // 看有沒有「做事」：畫面紀錄、操作權、開網址、重新載入、網址、載入次數、焦點、換層紀錄、目前場景，任何一項變了就是做事
  const snap = () => JSON.stringify({
    log: ui.log.length, errors: ui.errors.length, owner: `${input.owner}/${input.why}`, opened: env.opened.length, reloads: env.reloads.length,
    urls: env.urls.length, loads: Object.values(stats).reduce((a, s) => a + s.loads, 0), focuses: Object.values(stats).reduce((a, s) => a + s.focuses, 0),
    last: controller.lastTravel, where: controller.current && `${controller.current.floor}/${controller.current.scene}`,
  });
  return { controller, save, ui, env, input, log, hold, flags, fail, stats, timers, clock, add, ticks, ticksNow, snap, frameFns, travel: (f, s) => soon(controller.travel(f, s)) };
}

const press = (screen, label) => screen.actions.find(([l]) => l === label)?.[1];
const labelsOf = (screen) => screen.actions.map(([l]) => l);
const SLOW_MS = travelModule.MOUNT_SLOW_MS;
const COMMIT_SLOW_MS = travelModule.COMMIT_SLOW_MS;

// 按一次，回傳「有沒有做事」（按鈕丟的錯也算做了事，連同錯誤一起回報）
async function pressed(w, screen, label) {
  const fn = press(screen, label);
  assert.ok(fn, `畫面上有「${label}」`);
  const before = w.snap();
  let threw = '';
  try { await soon(fn()); } catch (err) { threw = `丟錯：${err.message}`; }
  await flush();
  await flush();
  return { acted: w.snap() !== before, threw };
}

// ══ 每一種有按鈕的畫面：怎麼畫出來，上面有哪些按鈕，關閉之後每一顆是會開新一趟換層（travel）還是只離開這一頁（leave） ══

const SCREENS = {
  frameFailed: { labels: { 重試: 'travel', 開原本的單層網址: 'leave' }, async draw(w) {
    await w.travel(80, 'town');
    w.hold.frameBoom = true;
    try { w.frameFns[0](16, 16); } catch { /* 更新函式丟錯，由主程式接住 */ }
    w.hold.frameBoom = false;
    return w.ui.errors.at(-1);
  } },
  halted: { labels: { 重新載入: 'leave', 開原本的單層網址: 'leave' }, async draw(w) {
    await w.travel(80, 'wedge');
    const p = w.travel(80, 'arena');
    await flush();
    await w.ticks(HALT_TICK);
    await p;
    return w.ui.errors.at(-1);
  } },
  reloading: { labels: { 再試一次: 'leave' }, async draw(w) {
    w.hold.commit = gate();
    const p = w.travel(80, 'dock');
    await w.hold.commit.entered;
    w.timers.fire(COMMIT_SLOW_MS);
    press(w.ui.errors.at(-1), '重新載入')();
    w.hold.commit.open();
    await p;
    return w.ui.errors.at(-1);
  } },
  commitSlow: { labels: { 重新載入: 'leave' }, async draw(w) {
    w.hold.commit = gate();
    w.drawPromise = w.travel(80, 'dock');
    await w.hold.commit.entered;
    w.timers.fire(COMMIT_SLOW_MS);
    return w.ui.errors.at(-1);
  } },
  mountSlow: { labels: { 重試: 'travel', 回到上一個場景: 'travel', 開原本的單層網址: 'leave' }, async draw(w) {
    await w.travel(80, 'arena');
    w.hold.mount.dock = { mount: gate() };
    w.drawPromise = w.travel(80, 'dock');
    await w.hold.mount.dock.mount.entered;
    w.timers.fire(SLOW_MS);
    return w.ui.errors.at(-1);
  } },
  rejected: { labels: { 返回目前場景: 'travel', 開原本的單層網址: 'leave' }, async draw(w) {
    await w.travel(80, 'arena');
    await w.travel(81, 'town');
    return w.ui.errors.at(-1);
  } },
  rejectedNoScene: { labels: { 開原本的單層網址: 'leave' }, async draw(w) {
    await w.travel(81, 'town');
    return w.ui.errors.at(-1);
  } },
  loadFailed: { labels: { 重試: 'travel', 開原本的單層網址: 'leave' }, async draw(w) {
    w.hold.fail.dock = () => true;
    await w.travel(80, 'dock');
    return w.ui.errors.at(-1);
  } },
  loadFailedBack: { labels: { 重試: 'travel', 開原本的單層網址: 'leave', 回到上一個場景: 'travel' }, async draw(w) {
    await w.travel(80, 'arena');
    w.hold.fail.dock = () => true;
    await w.travel(80, 'dock'); // 自動回退到 arena
    w.hold.fail.extra = () => true;
    await w.travel(80, 'extra');
    return w.ui.errors.at(-1);
  } },
  bothFailed: { labels: { 重試: 'travel', 開原本的單層網址: 'leave', 回到上一個場景: 'travel' }, async draw(w) {
    await w.travel(80, 'arena');
    w.hold.fail.dock = () => true;
    w.hold.fail.arena = (n) => n >= 2;
    await w.travel(80, 'dock');
    return w.ui.errors.at(-1);
  } },
};

// ══ 讓畫面從畫面上換掉的幾種情況（畫面畫好之後、按鈕被按之前）。回 'ok'，做不出來回 'na:原因' ══

const STATES = {
  換成新的錯誤畫面: async (w) => {
    w.flags.reject = true;
    const n = w.ui.errors.length;
    await w.travel(81, 'town');
    w.flags.reject = false;
    return w.ui.errors.length > n ? 'ok' : 'na:這一頁不在 running，新的錯誤畫面畫不上去';
  },
  '換層進行中（出現過場）': async (w) => {
    w.hold.mount.spare = { load: gate() };
    w.flight = w.travel(80, 'spare');
    await w.hold.mount.spare.load.entered;
    return 'ok';
  },
  '換層完成進場（收掉過場）': async (w) => {
    w.hold.mount.spare = { load: gate() };
    w.flight = w.travel(80, 'spare');
    await w.hold.mount.spare.load.entered;
    w.hold.mount.spare.load.open();
    await w.flight;
    return 'ok';
  },
  這一頁停下來之後: async (w) => {
    await w.travel(80, 'wedge');
    const p = w.travel(80, 'spare');
    await flush();
    await w.ticks(HALT_TICK);
    await p;
    return w.controller.lastTravel?.status === 'halted' ? 'ok' : 'na:沒有停下來';
  },
  '按了「重新載入」、這一頁離開中': async (w) => {
    w.hold.commit = gate();
    const p = w.travel(80, 'spare');
    await w.hold.commit.entered;
    w.timers.fire(COMMIT_SLOW_MS);
    const b = press(w.ui.errors.at(-1), '重新載入');
    if (!b) return 'na:沒有寫太久的提示';
    b();
    w.hold.commit.open();
    await p;
    return w.controller.lastTravel?.status === 'leaving' ? 'ok' : 'na:沒有進入離開';
  },
  '提示所屬的那一趟結束（提示收掉、進場）': async (w) => {
    if (!w.drawPromise) return 'na:這張畫面不是提示';
    w.hold.commit?.open();
    w.hold.mount.dock?.mount?.open();
    await soon(w.drawPromise, 500);
    return 'ok';
  },
};

// 做不出來的格子（這一頁已經不接受新的換層、畫面本來就不是提示…）：不寫死原因的話，格子悄悄變成做不出來，測試就悄悄變少
const UNREACHABLE = new Set([
  '換成新的錯誤畫面|halted', '換成新的錯誤畫面|reloading',
  '換層進行中（出現過場）|halted', '換層進行中（出現過場）|reloading', '換層進行中（出現過場）|commitSlow',
  '換層完成進場（收掉過場）|halted', '換層完成進場（收掉過場）|reloading', '換層完成進場（收掉過場）|commitSlow',
  '這一頁停下來之後|halted', '這一頁停下來之後|reloading', '這一頁停下來之後|commitSlow',
  '按了「重新載入」、這一頁離開中|halted', '按了「重新載入」、這一頁離開中|reloading', '按了「重新載入」、這一頁離開中|commitSlow',
  ...Object.keys(SCREENS).filter((id) => id !== 'commitSlow' && id !== 'mountSlow').map((id) => `提示所屬的那一趟結束（提示收掉、進場）|${id}`),
]);
const unreached = new Set();

// ══ 一、還在畫面上：每一顆按鈕照常做事（對照） ══

for (const [sid, S] of Object.entries(SCREENS)) {
  for (const label of Object.keys(S.labels)) {
    test(`還在畫面上：${sid} 的「${label}」照常做事`, OPTS, async () => {
      const w = makeWorld();
      const screen = await S.draw(w);
      assert.ok(press(screen, label), '畫面畫出來了，上面有這顆按鈕');
      const result = await pressed(w, screen, label);
      assert.equal(result.acted, true, '做了事');
    });
  }
}

// ══ 二、被換掉之後：每一種畫面的每一顆按鈕 × 每一種換掉的情況，再被呼叫都不做事 ══

for (const [sid, S] of Object.entries(SCREENS)) {
  for (const [stateName, makeState] of Object.entries(STATES)) {
    test(`被換掉：${sid} 的按鈕，${stateName}之後再按，不做事`, OPTS, async () => {
      const w = makeWorld();
      const screen = await soon(S.draw(w), 1500);
      assert.notEqual(screen, 'timeout', '畫面畫得出來');
      if (sid === 'halted' && stateName === '這一頁停下來之後') { unreached.add(`${stateName}|${sid}`); return; } // 停下來那一張本身就是現在畫面上的那一張
      const st = await soon(makeState(w), 1500);
      await flush();
      if (st !== 'ok') {
        unreached.add(`${stateName}|${sid}`);
        assert.ok(UNREACHABLE.has(`${stateName}|${sid}`), `這一格本來應該做得出來：${st}`);
        return;
      }
      assert.ok(!UNREACHABLE.has(`${stateName}|${sid}`), '這一格原本列為做不出來，現在做得出來了：請改成要測的格子');
      for (const label of Object.keys(S.labels)) {
        const result = await pressed(w, screen, label);
        assert.deepEqual(result, { acted: false, threw: '' }, `「${label}」不做事`);
      }
      w.hold.mount.spare?.load?.open?.();
      w.hold.commit?.open?.();
    });
  }
}

test('做不出來的格子和列的一樣多，也一樣是哪幾格', () => {
  assert.deepEqual([...unreached].sort(), [...UNREACHABLE].sort());
});

// ══ 三、終點畫面的按鈕不綁號碼（刻意的例外）：「正在重新載入」那一張的「再試一次」、這一頁停下來那一張的兩顆 ══
// 它們是這一頁最後的出口：舊的那一顆再按，做的事和新的一樣，不能有任何情況下按了沒反應

test('刻意的例外：「再試一次」每按一次重畫一次，前一顆（已經不在畫面上）再按，仍然前往', OPTS, async () => {
  const w = makeWorld();
  const first = await SCREENS.reloading.draw(w);
  const before = w.env.reloads.length;
  assert.equal((await pressed(w, first, '再試一次')).acted, true);
  const second = w.ui.errors.at(-1);
  assert.notEqual(second, first, '重畫了一張');
  assert.equal((await pressed(w, first, '再試一次')).acted, true, '前一顆再按，仍然前往');
  assert.equal((await pressed(w, second, '再試一次')).acted, true, '現在畫面上的這一顆也照常');
  assert.equal(w.env.reloads.length, before + 3, '三次都前往');
});

test('刻意的例外：這一頁停下來那一張的按鈕，在這一頁離開中、主程式關閉之後都照常', OPTS, async () => {
  const w = makeWorld();
  const screen = await SCREENS.halted.draw(w);
  w.controller.dispose();
  assert.equal((await pressed(w, screen, '重新載入')).acted, true);
  assert.equal((await pressed(w, screen, '開原本的單層網址')).acted, true);
});

// ══ 四、主程式關閉（dispose）之後：會開新一趟換層的按鈕不做事；只離開這一頁的按鈕在自己那一張還在畫面上時照常 ══

for (const [sid, S] of Object.entries(SCREENS)) {
  for (const [label, kind] of Object.entries(S.labels)) {
    test(`關閉之後：${sid} 的「${label}」${kind === 'travel' ? '會開新一趟換層，不做事' : '只離開這一頁，照常'}`, OPTS, async () => {
      const w = makeWorld();
      const screen = await S.draw(w);
      w.controller.dispose();
      const result = await pressed(w, screen, label);
      assert.deepEqual(result, { acted: kind === 'leave', threw: '' });
    });
  }
}

// ══ 五、三個邊界 ══

test('邊界一（取號在 ui.error() 之前）：畫面一出來、按鈕拿到焦點的當下同步被觸發，照常做事', OPTS, async () => {
  const w = makeWorld();
  w.ui.onError = () => { w.ui.errors.at(-1).actions[0][1](); };
  await w.travel(81, 'town');
  assert.deepEqual(w.env.opened, ['legacy/81'], '畫的當下被觸發的按鈕做了事');
});

test('邊界一（取號在 ui.error() 之前）：會開新一趟換層的按鈕在畫的當下被觸發，也照常做事', OPTS, async () => {
  const w = makeWorld();
  w.hold.fail.dock = (n) => n === 1;
  w.ui.onError = (text) => { if (text !== REJECT_TEXT) { w.ui.errors.at(-1).actions[0][1](); } };
  await w.travel(80, 'dock');
  await flush();
  await flush();
  assert.equal(w.stats.dock.loads, 2, '「重試」在畫的當下被按，真的又載入了一次');
});

test('邊界一：畫的當下被觸發的那顆按鈕，畫面被換掉之後再叫一次，什麼都不做', OPTS, async () => {
  const w = makeWorld();
  await w.travel(81, 'town');
  const old = w.ui.errors.at(-1);
  await w.travel(81, 'town'); // 同一種畫面再畫一次：新的一張
  assert.notEqual(w.ui.errors.at(-1), old);
  assert.deepEqual(await pressed(w, old, '開原本的單層網址'), { acted: false, threw: '' });
});

test('邊界二（clearError() 不換號）：只放開背景的時候，畫面上還看得到的按鈕照常動作', OPTS, async () => {
  const w = makeWorld();
  await w.travel(80, 'arena');
  await w.travel(81, 'town');
  const screen = w.ui.errors.at(-1);
  let sibling = null;
  w.ui.onClear = () => { w.ui.onClear = null; sibling = press(screen, '開原本的單層網址'); sibling(); };
  press(screen, '返回目前場景')(); // 把畫面收掉：先放開背景，再收起過場
  assert.ok(sibling, '收掉的途中真的放開了背景');
  assert.deepEqual(w.env.opened, ['legacy/81'], '放開背景的當下，同一張畫面上的另一顆按鈕照常做事');
  assert.equal(w.input.owner, 'scene');
});

test('邊界二：收掉畫面（收起過場）之後，同一張畫面的按鈕失效', OPTS, async () => {
  const w = makeWorld();
  await w.travel(80, 'arena');
  await w.travel(81, 'town');
  const screen = w.ui.errors.at(-1);
  press(screen, '返回目前場景')();
  assert.deepEqual(await pressed(w, screen, '開原本的單層網址'), { acted: false, threw: '' });
});

// 畫的途中丟錯：原本還在畫面上的那一張，按鈕照舊有效
async function drawWithFailure(setup) {
  const w = makeWorld();
  await w.travel(81, 'town');
  const old = w.ui.errors.at(-1);
  setup(w);
  const out = await settled(w.travel(81, 'town')); // 想再畫一張，途中丟錯
  return { w, old, out };
}

for (const [name, setup] of [
  ['收選單丟錯', (w) => { w.fail.menu = true; }],
  ['收回操作權丟錯', (w) => { w.input.failNext = true; }],
  ['ui.error() 丟錯', (w) => { w.fail.error = true; }],
]) {
  test(`邊界三（畫的途中丟錯，沒有別人換過畫面）：${name}，原本那一張的按鈕照舊有效`, OPTS, async () => {
    const { w, old, out } = await drawWithFailure(setup);
    assert.match(String(out), /丟錯/, '這次想畫的那一張真的出錯了');
    assert.equal(w.ui.errors.length, 1, '沒有畫出新的一張');
    assert.equal((await pressed(w, old, '開原本的單層網址')).acted, true, '原本那一張還在畫面上，按鈕照常做事');
  });
}

test('邊界三：出錯之後再成功畫一張，原本那一張照常失效（號碼不會因為還回去而重複）', OPTS, async () => {
  const { w, old } = await drawWithFailure((x) => { x.fail.error = true; });
  await w.travel(81, 'town');
  const fresh = w.ui.errors.at(-1);
  assert.notEqual(fresh, old);
  assert.deepEqual(await pressed(w, old, '開原本的單層網址'), { acted: false, threw: '' });
  assert.equal((await pressed(w, fresh, '開原本的單層網址')).acted, true);
});

test('邊界三：收起過場（ui.hideSplash）丟錯：按鈕丟出錯誤，原本那一張的按鈕照舊有效，再按一次照常', OPTS, async () => {
  const w = makeWorld();
  await w.travel(80, 'arena');
  await w.travel(81, 'town');
  const screen = w.ui.errors.at(-1);
  w.fail.hide = true;
  const first = await pressed(w, screen, '返回目前場景');
  assert.match(first.threw, /收過場出錯/, '收起過場丟了錯');
  assert.notEqual(w.input.owner, 'scene', '這次沒有完成');
  const again = await pressed(w, screen, '返回目前場景');
  assert.deepEqual(again, { acted: true, threw: '' }, '畫面還在，再按一次做完');
  assert.equal(w.input.owner, 'scene');
});

test('邊界三：載入太久的提示收掉時過場畫不出來（ui.splash 丟錯）：提示還在畫面上，它的按鈕照舊有效', OPTS, async () => {
  const w = makeWorld();
  await SCREENS.mountSlow.draw(w);
  const hint = w.ui.errors.at(-1);
  w.fail.splash = true;
  let pressedOnce = false;
  w.log.onWarn = () => { // 過場畫不出來、警告記下的這一刻：畫面還是那張提示
    if (pressedOnce) return;
    pressedOnce = true;
    press(hint, '開原本的單層網址')();
  };
  w.hold.mount.dock.mount.open();
  await soon(w.drawPromise, 500);
  assert.ok(pressedOnce, '過場畫不出來，記了一筆警告');
  assert.deepEqual(w.env.opened, ['legacy/80'], '提示還在畫面上，按鈕照常做事');
});

test('舊場景收尾（beforeUnmount）的時候：更早的錯誤畫面已經收掉，它的按鈕不做事', OPTS, async () => {
  const w = makeWorld();
  w.add('town', { farewell: true });
  w.hold.farewell = gate();
  await w.travel(80, 'town');
  await w.travel(81, 'town'); // 目前場景還在：描述檔檢查沒過的畫面
  const screen = w.ui.errors.at(-1);
  const p = w.travel(80, 'arena');
  await w.hold.farewell.entered; // 收尾中：過場畫面這時是收起來的
  for (const label of Object.keys(SCREENS.rejected.labels)) {
    assert.deepEqual(await pressed(w, screen, label), { acted: false, threw: '' }, `「${label}」不做事`);
  }
  w.hold.farewell.open();
  assert.equal(await p, true);
});

// 換層開始（enter）等前一趟寫入結果時：不提前放開背景，錯誤畫面還在、按鈕照常；
// 寫入結束接手、呼叫 clearError() 放開背景的當下也不換號，直到換上過場（showSplash）之後舊按鈕才失效
test('邊界二（換層開始放開背景）：等待寫入期間維持錯誤畫面，接手放開背景的當下按鈕仍有效，換上過場後才失效', OPTS, async () => {
  const w = makeWorld();
  w.hold.commit = gate();
  const first = w.travel(80, 'dock'); // 這一趟開始寫安全點
  await w.hold.commit.entered;
  await w.travel(81, 'town'); // 描述檔檢查沒過的畫面
  const screen = w.ui.errors.at(-1);
  assert.equal(screen.text, REJECT_TEXT);
  const mark = w.ui.log.length;
  const third = w.travel(80, 'extra'); // 換層開始：等第一趟寫入，不提前放開背景
  await flush();
  assert.equal(w.ui.log.slice(mark).includes('clear'), false, '等待寫入期間不提前放開背景');
  assert.equal((await pressed(w, screen, '開原本的單層網址')).acted, true, '等待寫入期間畫面還在，按鈕照常做事');
  let actedAtClear = null;
  w.ui.onClear = () => {
    w.ui.onClear = null;
    const before = w.env.opened.length;
    press(screen, '開原本的單層網址')();
    actedAtClear = w.env.opened.length > before;
  };
  w.hold.commit.open();
  await soon(first);
  await soon(third);
  assert.equal(actedAtClear, true, '換層接手放開背景（clearError）的當下尚未換號，按鈕照常做事');
  assert.deepEqual(await pressed(w, screen, '開原本的單層網址'), { acted: false, threw: '' }, '換上過場進場之後，舊按鈕失效');
});

// 畫的途中被別人同步接手（焦點回呼裡按「返回目前場景」收掉這一張），接著畫的函式丟錯：不能把號碼還回去，更早那一張仍然失效
test('邊界三：畫的途中被同步接手、接著丟錯：號碼不還，更早那一張的按鈕仍然失效', OPTS, async () => {
  const w = makeWorld();
  await w.travel(80, 'arena');
  await w.travel(81, 'town');
  const earlier = w.ui.errors.at(-1);
  w.ui.onError = () => { // 新的一張畫出來、焦點回呼：按它的「返回目前場景」（收掉它），然後回呼丟錯
    w.ui.onError = null;
    press(w.ui.errors.at(-1), '返回目前場景')();
    throw new Error('焦點回呼丟錯（測試用）');
  };
  await settled(w.travel(81, 'town'));
  assert.deepEqual(await pressed(w, earlier, '開原本的單層網址'), { acted: false, threw: '' }, '更早那一張早就被換掉了，不能因為後面丟錯而復活');
});

// 進場收過場：換層進行中，別張錯誤畫面畫上來；進場、過場被收掉之後，那一張的按鈕失效
test('進場收過場：換層途中畫上來的錯誤畫面，進場之後它的按鈕不做事', OPTS, async () => {
  const w = makeWorld();
  w.hold.mount.spare = { load: gate() };
  const first = w.travel(80, 'spare');
  await w.hold.mount.spare.load.entered;
  await w.travel(81, 'town'); // 換層途中畫上來的畫面
  const screen = w.ui.errors.at(-1);
  w.hold.mount.spare.load.open();
  await soon(first, 500);
  assert.equal(w.controller.current?.scene, 'spare', '進場了');
  assert.deepEqual(await pressed(w, screen, '開原本的單層網址'), { acted: false, threw: '' }, '進場時這一張被收掉，按鈕不做事');
});

// 放回過場的那一刻（過場畫上去的當下）：被它換掉的提示，按鈕已經失效
test('寫入太久的提示收掉、放回過場：畫的當下，提示上的按鈕已經失效', OPTS, async () => {
  const w = makeWorld();
  w.hold.commit = gate();
  const p = w.travel(80, 'dock');
  await w.hold.commit.entered;
  w.timers.fire(COMMIT_SLOW_MS);
  const hint = w.ui.errors.at(-1);
  let acted = null;
  w.ui.onSplash = () => { const before = w.snap(); press(hint, '重新載入')(); acted = w.snap() !== before; };
  w.hold.commit.open();
  await p;
  await flush();
  assert.equal(acted, false, '過場畫上去的當下，舊提示的「重新載入」不做事');
  assert.deepEqual(w.env.reloads, [], '沒有重新載入');
});

test('載入太久的提示收掉、放回過場：畫的當下，提示上的每一顆按鈕都已經失效', OPTS, async () => {
  const w = makeWorld();
  await w.travel(80, 'arena');
  w.hold.mount.dock = { mount: gate() };
  const p = w.travel(80, 'dock');
  await w.hold.mount.dock.mount.entered;
  w.timers.fire(SLOW_MS);
  const hint = w.ui.errors.at(-1);
  const acted = {};
  w.ui.onSplash = () => { for (const label of labelsOf(hint)) { const before = w.snap(); try { press(hint, label)(); } catch { /* 丟錯也算做了事 */ } acted[label] = w.snap() !== before; } };
  w.hold.mount.dock.mount.open();
  await p;
  await flush();
  assert.deepEqual(Object.keys(acted).sort(), ['回到上一個場景', '重試', '開原本的單層網址'].sort(), '三顆按鈕都按過');
  assert.deepEqual(Object.values(acted), [false, false, false], '過場畫上去的當下，舊提示的按鈕都不做事');
  assert.deepEqual(w.env.opened, [], '沒有離開這一頁');
});

// ══ 七、介面文件：舊按鈕只寫成一條規則 ══

const interfaceDoc = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8');
const docLine = (start) => interfaceDoc.split('\n').find((l) => l.startsWith(start));

test('介面文件：「畫面上的按鈕」一條講清楚什麼時候算換掉、換掉之後不做什麼、終點畫面的例外、關閉之後、不在範圍的畫面', () => {
  const line = docLine('- **畫面上的按鈕**：');
  assert.ok(line, '找不到這一條');
  for (const text of [
    '每一顆按鈕，只在自己那一張還在畫面上的時候做事',
    '畫另一張有按鈕的畫面、出現過場、收掉過場；只是放開背景（解除後面場景的鎖定）不算',
    '什麼都不做：不開新的換層、不把操作交回場景、不開網址、不讓這一頁離開',
    '按鈕拿到焦點時同步被觸發，照常做事',
    '畫的途中丟錯、而且沒有別的畫面接手時，原本那一張還在畫面上，它的按鈕照舊',
    '內容和按鈕都已經換好之後，如果只是移動焦點失敗，主程式記一筆警告，畫面和按鈕仍以當時顯示的那一張為準',
    '**終點畫面不受這條限制**：「正在重新載入…」那一張的「再試一次」，和這一頁停下來那一張的按鈕',
    '會開新一趟換層、或把操作交回場景的按鈕（重試、回到上一個場景、返回目前場景）不做事',
    '只是離開這一頁的按鈕（開原本的單層網址、重新載入、再試一次）在自己那一張還在畫面上時照常做事',
    '主程式啟動失敗、登入出錯的畫面和系統選單裡的按鈕不是換層控制器畫的，不在這條範圍內',
  ]) assert.ok(line.includes(text), `文件少了：${text}`);
  assert.equal(interfaceDoc.split('- **畫面上的按鈕**：').length - 1, 1, '只寫在一個地方');
});

test('介面文件：講舊按鈕的其他地方都指回那一條規則，說法一致', () => {
  for (const start of ['- **載入太久的提示**：', '- **這一頁停下來之後**：']) {
    assert.ok(docLine(start).includes('（見「畫面上的按鈕」那一條）') || docLine(start).includes('（規則見「畫面上的按鈕」那一條）'), `${start} 沒有指回規則`);
  }
});

// ══ 八、接真的介面：按鈕換好之後移動焦點失敗，不退回舊按鈕；換內容前就失敗才退回；焦點回呼已接手則兩張都不復活 ══

class FakeDomElement {
  constructor(tag) {
    Object.assign(this, { tag, attrs: {}, children: [], listeners: {}, className: '', hidden: false, disabled: false });
    const classes = new Set();
    this.classList = { add: (c) => { classes.add(c); }, remove: (c) => { classes.delete(c); }, contains: (c) => classes.has(c) };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden') this.hidden = true; if (k === 'disabled') this.disabled = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  append(...kids) { this.children.push(...kids); }
  replaceChildren(...kids) { this.children = [...kids]; }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this.children = [String(v)]; }
  *walk() { for (const c of this.children) if (typeof c !== 'string') { yield c; yield* c.walk(); } }
  querySelector(selector) { return [...this.walk()].find((e) => e.className.split(' ').includes(selector.slice(1))) ?? null; }
  querySelectorAll(selector) { return [...this.walk()].filter((e) => (selector === 'button' ? e.tag === 'button' : false)); }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target, preventDefault() {} }); }
}

function setupRealUiWorld(t) {
  const savedDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeDomElement(tag) };
  t.after(() => { globalThis.document = savedDoc; });
  const root = new FakeDomElement('div');
  const menuLib = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };
  const realUi = createShellUi({ root, menuLib });
  const w = makeWorld();
  Object.assign(w.ui, { error: realUi.error, clearError: realUi.clearError, hideSplash: realUi.hideSplash, splash: realUi.splash });
  const button = (text) => [...root.walk()].find((e) => e.tag === 'button' && e.textContent === text);
  return { w, root, realUi, button };
}

test('替換按鈕後移動焦點失敗：記一筆警告，新按鈕照常可用、舊按鈕失效、可返回場景', OPTS, async (t) => {
  const { w, realUi, button } = setupRealUiWorld(t);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(await w.controller.travel(81, 'town'), false);
  const prevUrlBtn = button('開原本的單層網址');
  const origFocus = FakeDomElement.prototype.focus;
  t.after(() => { FakeDomElement.prototype.focus = origFocus; });
  FakeDomElement.prototype.focus = function broken() { throw new Error('焦點移動失敗'); };

  assert.equal(await settled(w.controller.travel(81, 'town')), false);
  const nextUrlBtn = button('開原本的單層網址');
  assert.notEqual(prevUrlBtn, nextUrlBtn);
  assert.equal(realUi.errorShown, true);
  assert.ok(w.log.warns.some((m) => m.includes('移動焦點失敗')));

  nextUrlBtn.fire('click');
  assert.deepEqual(w.env.opened, ['legacy/81'], '新網址按鈕正常導覽一次');
  prevUrlBtn.fire('click');
  assert.deepEqual(w.env.opened, ['legacy/81'], '已移除的舊按鈕不做事');
  button('返回目前場景').fire('click');
  assert.equal(w.input.owner, 'scene', '新返回按鈕把操作交回場景');
});

test('換掉內容前就失敗（replaceChildren 丟錯）：不吞錯，原本那張畫面的舊按鈕仍能用', OPTS, async (t) => {
  const { w, root, button } = setupRealUiWorld(t);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(await w.controller.travel(81, 'town'), false);
  const prevUrlBtn = button('開原本的單層網址');
  const msg = root.querySelector('.msg');
  const origReplace = msg.replaceChildren.bind(msg);
  msg.replaceChildren = () => { throw new Error('替換內容失敗'); };
  try {
    const out = await settled(w.controller.travel(81, 'town'));
    assert.match(String(out), /替換內容失敗/);
  } finally {
    msg.replaceChildren = origReplace;
  }
  prevUrlBtn.fire('click');
  assert.deepEqual(w.env.opened, ['legacy/81'], '內容未換掉，原本按鈕照舊可用');
});

test('焦點回呼已先返回場景、接著移動焦點丟錯：記警告，新舊兩張錯誤按鈕都不復活', OPTS, async (t) => {
  const { w, realUi, button } = setupRealUiWorld(t);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(await w.controller.travel(81, 'town'), false);
  const prevUrlBtn = button('開原本的單層網址');
  const origFocus = FakeDomElement.prototype.focus;
  t.after(() => { FakeDomElement.prototype.focus = origFocus; });
  FakeDomElement.prototype.focus = function handoffThenFail() {
    button('返回目前場景')?.fire('click');
    throw new Error('焦點回呼後丟錯');
  };

  assert.equal(await settled(w.controller.travel(81, 'town')), false);
  const nextUrlBtn = button('開原本的單層網址');
  assert.equal(w.input.owner, 'scene', '已交回場景');
  assert.equal(realUi.errorShown, false, '錯誤畫面已收起，不可被覆寫回真');
  prevUrlBtn.fire('click');
  nextUrlBtn?.fire('click');
  assert.deepEqual(w.env.opened, [], '兩張錯誤畫面的按鈕都不復活');
});

// ══ 九、重畫中斷時，操作、背景與實際看得到的按鈕一致 ══

for (const returned of [false, true]) {
  test('重畫中斷：' + (returned ? '按返回後再畫' : '進場後第一次畫') + '失敗，仍能操作場景', OPTS, async (t) => {
    const { w, root, realUi, button } = setupRealUiWorld(t);
    t.after(() => w.controller.dispose());
    assert.equal(await w.controller.travel(80, 'arena'), true);
    if (returned) {
      assert.equal(await w.controller.travel(81, 'town'), false);
      button('返回目前場景').fire('click');
    }
    assert.equal(w.input.owner, 'scene');
    const old = button('開原本的單層網址');
    t.mock.method(root.querySelector('.msg'), 'replaceChildren', () => { throw new Error('替換失敗'); });
    await assert.rejects(w.controller.travel(81, 'town'), /替換失敗/);
    assert.equal(w.input.owner, 'scene');
    assert.equal(root.querySelector('.shell-splash').hidden, true);
    assert.equal(root.querySelector('.shell-menu-btn').inert, false);
    assert.equal(realUi.errorShown, false);
    old?.fire('click');
    assert.deepEqual(w.env.opened, []);
    assert.equal(w.stats.arena.mounts, 1);
  });
}

test('重畫中斷：前一張仍可見，掛載進度不得蓋掉它', OPTS, async (t) => {
  const { w, root, realUi, button } = setupRealUiWorld(t);
  t.after(() => w.controller.dispose());
  Object.defineProperty(w.ui, 'errorShown', { get: () => realUi.errorShown });
  let scene;
  w.hold.onMount = (svc) => { scene = svc; };
  const m = gate();
  w.hold.mount.dock = { mount: m };
  const p = w.controller.travel(80, 'dock');
  try {
    await m.entered;
    assert.equal(await w.controller.travel(81, 'town'), false);
    const old = button('開原本的單層網址');
    t.mock.method(root.querySelector('.msg'), 'replaceChildren', () => { throw new Error('替換失敗'); });
    await assert.rejects(w.controller.travel(81, 'town'), /替換失敗/);
    scene.ui.splash('場景載入 75%');
    assert.equal(realUi.errorShown, true);
    assert.equal(root.querySelector('.shell-menu-btn').inert, true);
    assert.equal(button('開原本的單層網址'), old);
    old.fire('click');
    assert.deepEqual(w.env.opened, ['legacy/81']);
  } finally {
    m.open();
    await p;
  }
  assert.equal(w.input.owner, 'scene');
  assert.equal(realUi.errorShown, false);
});

test('建立新按鈕時丟錯，掛載進度不蓋掉上一張，上一張的出口還能用', OPTS, async (t) => {
  const { w, root, realUi, button } = setupRealUiWorld(t);
  t.after(() => w.controller.dispose());
  Object.defineProperty(w.ui, 'errorShown', { get: () => realUi.errorShown });
  const hold = gate();
  let scene;
  w.hold.onMount = (svc) => { scene = svc; };
  w.hold.mount.dock = { mount: hold };
  const moving = w.controller.travel(80, 'dock');
  try {
    await hold.entered;
    assert.equal(await w.controller.travel(81, 'town'), false);
    const prior = button('開原本的單層網址');
    t.mock.method(document, 'createElement', () => { throw Error('按鈕建立中斷'); }, { times: 1 });
    await assert.rejects(w.controller.travel(81, 'town'), /按鈕建立中斷/);
    scene.ui.splash('進度 75%');
    assert.equal(realUi.errorShown, true);
    assert.equal(root.querySelector('.shell-menu-btn').inert, true);
    assert.equal(button('開原本的單層網址'), prior);
    prior.fire('click');
    assert.deepEqual(w.env.opened, ['legacy/81']);
  } finally {
    hold.open();
    await moving;
  }
  assert.equal(w.input.owner, 'scene');
});

for (const cause of ['mount', 'frame', 'slow-mount', 'slow-commit']) {
  test(`沒有可返回的場景（${cause}），首次替換失敗仍能操作出口，不重做交易`, OPTS, async (t) => {
    const { w, root, realUi, button } = setupRealUiWorld(t);
    t.after(() => w.controller.dispose());
    const blocker = gate();
    const msg = root.querySelector('.msg');
    const replace = msg.replaceChildren.bind(msg);
    let count = 0;
    t.mock.method(msg, 'replaceChildren', (...kids) => {
      if (++count === 1) throw new Error('只失敗一次');
      return replace(...kids);
    });
    if (cause === 'mount') w.hold.fail.arena = () => true;
    if (cause === 'slow-mount') w.hold.mount.arena = { mount: blocker };
    if (cause === 'slow-commit') w.hold.commit = blocker;
    const trip = w.controller.travel(80, 'arena');
    try {
      if (cause === 'mount') assert.equal(await trip, false);
      if (cause === 'frame') {
        assert.equal(await trip, true);
        w.hold.frameBoom = true;
        assert.throws(() => w.frameFns[0](16, 16), /更新壞了/);
      }
      if (cause.startsWith('slow-')) {
        await blocker.entered;
        w.timers.fire(cause === 'slow-mount' ? SLOW_MS : COMMIT_SLOW_MS);
      }
      assert.equal(count, 2);
      assert.equal(w.stats.arena.mounts, 1);
      assert.equal(realUi.errorShown, true);
      assert.equal(root.querySelector('.shell-menu-btn').inert, true);
      if (cause === 'slow-commit') {
        assert.ok(button('重新載入'));
        assert.deepEqual(w.env.reloads, []);
      } else {
        assert.ok(button('重試'));
        button('開原本的單層網址').fire('click');
        assert.deepEqual(w.env.opened, ['legacy/80']);
      }
    } finally {
      blocker.open();
      await trip;
    }
    if (cause.startsWith('slow-')) {
      assert.equal(w.input.owner, 'scene');
      assert.equal(realUi.errorShown, false);
      assert.equal(root.querySelector('.shell-menu-btn').inert, false);
      assert.deepEqual(w.env.urls, ['80/arena']);
    }
  });
}

test('重畫中斷：新按鈕已顯示，轉圈圖示失敗也不能退號', OPTS, async (t) => {
  const { w, root, realUi, button } = setupRealUiWorld(t);
  t.after(() => w.controller.dispose());
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(await w.controller.travel(81, 'town'), false);
  const old = button('開原本的單層網址');
  const ring = root.querySelector('.ring');
  const prior = Object.getOwnPropertyDescriptor(ring, 'hidden');
  Object.defineProperty(ring, 'hidden', { configurable: true, set() { throw new Error('圖示失敗'); } });
  try {
    assert.equal(await w.controller.travel(81, 'town'), false);
  } finally {
    Object.defineProperty(ring, 'hidden', prior);
  }
  assert.equal(realUi.errorShown, true);
  const fresh = button('開原本的單層網址');
  assert.notEqual(fresh, old);
  fresh.fire('click');
  assert.deepEqual(w.env.opened, ['legacy/81']);
  old.fire('click');
  assert.deepEqual(w.env.opened, ['legacy/81']);
  button('返回目前場景').fire('click');
  assert.equal(w.input.owner, 'scene');
});

// ══ 十、開機讀取失敗延後提示與重畫中斷交會 ══

function setupBootNoticeRealUiWorld(t, { onEntry = false, almanac } = {}) {
  const realSetTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
    const id = realSetTimeout(fn, ms, ...args);
    id?.unref?.();
    return id;
  });
  const savedDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeDomElement(tag) };
  t.after(() => { globalThis.document = savedDoc; });
  const root = new FakeDomElement('div');
  const menuLib = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };
  const realUi = createShellUi({ root, menuLib });

  const db = memoryAdapter();
  const before = JSON.stringify(createDefault(12, 'TEST'));
  db.map.set(SLOT, before);
  db.read = async () => { throw new Error('read failed'); };
  const save = createSaveService({ adapter: db, indexedDB: null, channel: null, handle: () => 'Tester' });
  t.after(() => save.close());

  const toastCalls = [];
  let saveChanges = 0;
  const uiBridge = {
    toast: (text, ms, options) => { toastCalls.push([text, ms]); realUi.toast(text, ms, options); },
    saveChanged: () => { saveChanges += 1; realUi.saveChanged(); },
  };
  const notice = watchSaveStorage({ save, ui: uiBridge });
  const w = makeWorld({ save, almanac, onEntered: onEntry ? notice.afterTravel : undefined });
  t.after(() => w.controller.dispose());
  Object.assign(w.ui, {
    error: realUi.error,
    clearError: realUi.clearError,
    hideSplash: realUi.hideSplash,
    splash: realUi.splash,
    toast: uiBridge.toast,
  });
  Object.defineProperty(w.ui, 'errorShown', { get: () => realUi.errorShown });
  const toastEl = () => root.querySelector('.shell-toast');
  return { w, root, realUi, db, before, save, notice, toastCalls, getSaveChanges: () => saveChanges, toastEl };
}

test('開機讀取失敗、登入並進場後顯示提示，緊接著換層重畫中斷：操作還給場景，提示仍留著且不重複', OPTS, async (t) => {
  const { w, root, realUi, db, before, save, notice, toastCalls, getSaveChanges, toastEl } = setupBootNoticeRealUiWorld(t);
  // 模擬開機讀取失敗、登入前不先彈提示，只更新選單狀態
  notice.afterRead(await save.resumeInfo(80));
  assert.ok(getSaveChanges() >= 1);
  assert.deepEqual(toastCalls, []);
  assert.equal(toastEl().classList.contains('on'), false);

  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.input.owner, 'scene');
  assert.deepEqual(toastCalls, [], '進場完成交給開機收尾之前不先提示');
  assert.deepEqual(w.env.urls, [], '尚未寫入持久主檔前保留原網址');
  assert.equal(db.map.get(SLOT), before, '原存檔未被改寫');

  notice.afterTravel(w.controller.lastTravel?.viewOnly);
  assert.equal(toastCalls.length, 1);
  assert.equal(toastEl().classList.contains('on'), true);
  assert.match(toastEl().textContent, /讀不到上次的進度.*原存檔沒有被改寫/);
  assert.ok(toastEl().textContent.includes(VOLATILE_NOTE));

  // 玩家再嘗試切換到不合格樓層，錯誤畫面重畫失敗：恢復原場景操作，不蓋掉剛顯示的開機提示
  t.mock.method(root.querySelector('.msg'), 'replaceChildren', () => { throw new Error('替換失敗'); });
  await assert.rejects(w.controller.travel(81, 'town'), /替換失敗/);
  assert.equal(w.input.owner, 'scene');
  assert.equal(root.querySelector('.shell-splash').hidden, true);
  assert.equal(root.querySelector('.shell-menu-btn').inert, false);
  assert.equal(realUi.errorShown, false);
  assert.equal(w.stats.arena.mounts, 1);
  assert.equal(toastEl().classList.contains('on'), true, '還給場景操作時不應收掉開機提示');
  assert.match(toastEl().textContent, /讀不到上次的進度.*原存檔沒有被改寫/);
  assert.equal(toastCalls.length, 1, '恢復操作後不重複彈提示');
  assert.deepEqual(w.env.urls, []);
  assert.equal(db.map.get(SLOT), before);

  await save.commitTravel(80, 'dock', 'dock');
  assert.equal(toastCalls.length, 1, '後續只存在記憶體的寫入不再重複提示');
});

test('開機讀取失敗且進入只供檢視場景，進場後顯示合併提示，接著重畫中斷：操作還給場景且合併提示仍在', OPTS, async (t) => {
  const { w, root, realUi, save, notice, toastCalls, toastEl } = setupBootNoticeRealUiWorld(t);
  w.add('preview', { viewOnly: true });
  notice.afterRead(await save.resumeInfo(80));
  assert.deepEqual(toastCalls, []);

  assert.equal(await w.controller.travel(80, 'preview'), true);
  assert.equal(w.controller.lastTravel?.viewOnly, true);
  notice.afterTravel(w.controller.lastTravel?.viewOnly);
  assert.match(toastEl().textContent, /讀不到上次的進度.*原存檔沒有被改寫.*還沒確認載入完成/);
  assert.ok(toastEl().textContent.includes(VOLATILE_NOTE));
  const countBefore = toastCalls.length;

  t.mock.method(root.querySelector('.msg'), 'replaceChildren', () => { throw new Error('替換失敗'); });
  await assert.rejects(w.controller.travel(81, 'town'), /替換失敗/);
  assert.equal(w.input.owner, 'scene');
  assert.equal(root.querySelector('.shell-splash').hidden, true);
  assert.equal(root.querySelector('.shell-menu-btn').inert, false);
  assert.equal(realUi.errorShown, false);
  assert.equal(toastEl().classList.contains('on'), true);
  assert.match(toastEl().textContent, /讀不到上次的進度.*原存檔沒有被改寫.*還沒確認載入完成/);
  assert.equal(toastCalls.length, countBefore);
});

test('開機讀取失敗、進場後尚未收尾就遇到重畫中斷：先還操作給場景且不提前提示，收尾後才提示一次', OPTS, async (t) => {
  const { w, root, realUi, save, notice, toastCalls, toastEl } = setupBootNoticeRealUiWorld(t);
  notice.afterRead(await save.resumeInfo(80));
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.deepEqual(toastCalls, []);

  t.mock.method(root.querySelector('.msg'), 'replaceChildren', () => { throw new Error('替換失敗'); });
  await assert.rejects(w.controller.travel(81, 'town'), /替換失敗/);
  assert.equal(w.input.owner, 'scene');
  assert.equal(root.querySelector('.shell-splash').hidden, true);
  assert.equal(root.querySelector('.shell-menu-btn').inert, false);
  assert.equal(realUi.errorShown, false);
  assert.deepEqual(toastCalls, [], '重畫失敗恢復操作期間，尚未收尾仍不提前彈提示');

  notice.afterTravel();
  assert.equal(toastCalls.length, 1);
  assert.equal(toastEl().classList.contains('on'), true);
  assert.match(toastEl().textContent, /讀不到上次的進度.*原存檔沒有被改寫/);
  assert.ok(toastEl().textContent.includes(VOLATILE_NOTE));
  assert.equal(w.input.owner, 'scene');
  assert.equal(root.querySelector('.shell-menu-btn').inert, false);
});

// 十一、開機第一趟失敗或仍然卡著時，提示交給真正成功進場的那一趟。
for (const first of ['failed', 'finished-early', 'still-pending']) {
  test(`讀不到原進度後按重試（${first}）：只在成功交操作後提示一次`, OPTS, async (t) => {
    const { w, root, db, before, save, notice, toastCalls, toastEl } = setupBootNoticeRealUiWorld(t, { onEntry: true });
    notice.afterRead(await save.resumeInfo(80));
    const old = gate();
    const next = gate();
    const click = () => root.querySelector('.msg').querySelectorAll('button').find((b) => b.textContent === '重試').fire('click');
    if (first === 'failed') w.hold.fail.town = (count) => count === 1;
    else w.hold.mount.town = { mount: old };
    const initial = w.controller.travel(80, 'town');
    try {
      if (first === 'failed') assert.equal(await initial, false);
      else {
        await old.entered;
        w.timers.fire(SLOW_MS);
      }
      assert.deepEqual(toastCalls, []);
      w.hold.mount.town = { mount: next };
      click();
      await next.entered;
      if (first === 'finished-early') {
        old.open();
        assert.equal(await initial, false);
      }
      assert.equal(w.input.owner, 'travel');
      assert.deepEqual(toastCalls, [], '還在等第二趟，提示不開始倒數');
      next.open();
      await flush();
      assert.equal(w.input.owner, 'scene');
      assert.equal(w.controller.current?.scene, 'town');
      assert.equal(toastCalls.length, 1, '進場就提示，不等第一次請求回來');
      assert.equal(toastEl().classList.contains('on'), true);
      assert.match(toastEl().textContent, /讀不到上次的進度.*原存檔沒有被改寫/);
      assert.ok(toastCalls[0][1] >= 6000);
      old.open();
      assert.equal(await initial, false);
      assert.equal(await w.controller.travel(80, 'dock'), true);
      assert.equal(toastCalls.length, 1);
      assert.equal(db.map.get(SLOT), before);
      assert.deepEqual(w.env.urls, []);
    } finally {
      old.open();
      next.open();
      await initial;
    }
  });
}

test('進場回報以交操作的場景為準，能保留只供檢視。通知本身出錯也不拆場景', OPTS, async (t) => {
  const seen = [];
  const w = makeWorld({ onEntered: (viewOnly) => {
    seen.push([w.input.owner, w.controller.current?.scene, viewOnly]);
    throw new Error('進場通知故障');
  } });
  t.after(() => w.controller.dispose());
  w.add('visit', { viewOnly: true });
  assert.equal(await w.controller.travel(80, 'visit'), true);
  assert.deepEqual(seen, [['scene', 'visit', true]]);
  assert.equal(w.input.owner, 'scene');
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.deepEqual(seen[1], ['scene', 'dock', false]);
  assert.equal(w.controller.current.scene, 'dock');
});

// 交會測試只推進時鐘，實際的曆書、換層、存檔、提示與閃電排程都走原模組。
import { createAlmanacService as newStormService } from '../services/almanac.js';
import { composeSnapshot, forecast, checkConfig } from '../../almanac/compose.js';
import { lightningBetween, seedFor } from '../../almanac/weather.js';

function makeStormClock() {
  const start = Date.UTC(2027, 7, 20, 6);
  const fixed = { mode: 'fixed', fixed: { kind: 'storm', intensity: 1 } };
  const storm = { wetShare: 1, wetMinutes: [60, 60], stormShare: 1 };
  const flashes = lightningBetween(start, start + 300000, storm, seedFor(1, 80)).map((x) => x.ms);
  assert.ok(flashes.length >= 4);
  let now = flashes[0] - 2000;
  const queue = new Map();
  let id = 0;
  const service = newStormService({
    compose: (ms, floor, opt) => composeSnapshot(ms, floor, { ...opt, config: fixed }),
    forecast, checkConfig, lightning: lightningBetween, floorWeather: {}, clock: () => now,
    timers: {
      setTimeout(fn, ms) { queue.set(++id, { ms, fn }); return id; },
      clearTimeout(k) { queue.delete(k); },
    },
  });
  const at = (ms) => {
    now = ms;
    for (const [k, work] of [...queue]) if (queue.delete(k)) work.fn();
  };
  return { service, flashes, queue, at };
}

test('換層失敗後回到安全點，閃電不重發，卸載的訂閱收回，舊主檔與原網址不受影響', OPTS, async (t) => {
  const { service, flashes: f, queue, at } = makeStormClock();
  const { w, notice, save, db, before, toastEl } = setupBootNoticeRealUiWorld(t, { almanac: service });
  const all = [];
  w.hold.onMount = (svc) => {
    const events = [];
    all.push(events);
    const listener = (e) => events.push(e.ms);
    svc.almanac.on('weather.lightning', listener);
    svc.almanac.on('weather.lightning', listener);
  };
  notice.afterRead(await save.resumeInfo(80));
  assert.equal(await w.controller.travel(80, 'arena'), true);
  notice.afterTravel();
  at(f[0] - 900);
  assert.equal(await w.controller.travel(81, 'town'), false);
  at(f[1] - 800);
  at(f[0] - 800);
  assert.deepEqual(all, [[f[0], f[0], f[1], f[1]]]);
  const hold = gate();
  w.hold.mount.dock = { mount: hold };
  w.hold.fail.dock = () => true;
  const move = w.controller.travel(80, 'dock');
  try {
    await hold.entered;
    at(f[2] - 700);
    assert.deepEqual(all[1], [f[0], f[2], f[2]]);
  } finally { hold.open(); }
  assert.equal(await move, false);
  assert.equal(w.controller.current?.scene, 'arena');
  assert.equal(w.input.owner, 'scene');
  at(f[3] - 500);
  assert.deepEqual(all, [[f[0], f[0], f[1], f[1]], [f[0], f[2], f[2]], [f[2], f[3], f[3]]]);
  assert.equal(db.map.get(SLOT), before);
  assert.deepEqual(w.env.urls, []);
  assert.equal(queue.size, 1);
  const shown = toastEl().textContent;
  await w.controller.unmountCurrent('test');
  assert.equal(queue.size, 0);
  assert.match(shown, /載入失敗/);
  assert.match(shown, /讀不到上次的進度/);
});

test('閃電回呼呼叫場景提示時，開機讀不到進度的說明仍在', OPTS, async (t) => {
  const { service, flashes: f, queue, at } = makeStormClock();
  const { w, notice, save, db, before, toastEl, toastCalls } = setupBootNoticeRealUiWorld(t, { almanac: service });
  const hits = [];
  w.hold.onMount = (svc) => {
    svc.almanac.on('weather.lightning', (e) => { hits.push(e.ms); svc.ui.toast('閃電預告'); });
  };
  notice.afterRead(await save.resumeInfo(80));
  assert.equal(await w.controller.travel(80, 'town'), true);
  notice.afterTravel();
  assert.match(toastEl().textContent, /讀不到上次的進度/);
  at(f[0] - 600);
  at(f[0] - 450);
  assert.deepEqual(hits, [f[0]]);
  assert.equal(toastCalls.length, 2);
  assert.deepEqual(w.env.urls, []);
  assert.equal(db.map.get(SLOT), before);
  const visible = toastEl().textContent;
  await w.controller.unmountCurrent('test');
  assert.equal(queue.size, 0);
  assert.match(visible, /閃電預告/);
  assert.match(visible, /讀不到上次的進度/);
});
