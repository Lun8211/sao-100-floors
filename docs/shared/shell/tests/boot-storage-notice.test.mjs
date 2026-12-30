// 開機提示時序。只用測試存檔和假的 DOM／UI，無瀏覽器或持久儲存。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOLATILE_NOTE, watchSaveStorage } from '../menu.js';
import { createSaveService } from '../services/save.js';
import { createTravelController, MOUNT_SLOW_MS } from '../travel.js';
import { createShellUi } from '../ui.js';
import { createScope } from '../scope.js';
import { createDefault, memoryAdapter, SLOT } from '../../aincrad-save/save.js';

function setup(t, adapter) {
  const save = createSaveService({ adapter, indexedDB: null, channel: null });
  t.after(() => save.close());
  const seen = [], changes = [];
  const ui = { toast: (...args) => seen.push(args), saveChanged: () => changes.push(save.persistent) };
  const notice = watchSaveStorage({ save, ui });
  return { save, seen, changes, notice };
}

test('開機讀取失敗，選單狀態立即更新，登入與掛載完才說明舊檔沒被改寫', async (t) => {
  const db = memoryAdapter();
  const before = JSON.stringify(createDefault(12, 'TEST'));
  db.map.set(SLOT, before);
  db.read = async () => { throw Error('read failed'); };
  const { save, seen, changes, notice } = setup(t, db);
  notice.afterRead(await save.resumeInfo(80));
  assert.deepEqual(changes, [false]);
  assert.deepEqual(seen, []);
  const result = await save.commitTravel(80, 'town', 'gate');
  assert.equal(result.persistent, false);
  assert.equal(db.map.get(SLOT), before);
  assert.deepEqual(seen, []);
  notice.afterTravel();
  notice.afterTravel();
  assert.equal(seen.length, 1);
  assert.match(seen[0][0], /讀不到上次的進度.*原存檔沒有被改寫/);
  assert.ok(seen[0][0].includes(VOLATILE_NOTE));
  assert.ok(seen[0][1] >= 6000);
});

test('沒有 IndexedDB 且場景只供檢視，最後一則同時說明讀不到和未確認載入', async (t) => {
  const { save, seen, notice } = setup(t);
  notice.afterRead(await save.resumeInfo(80));
  assert.deepEqual(seen, []);
  notice.afterTravel(true);
  assert.match(seen[0][0], /讀不到上次的進度.*還沒確認載入完成/);
});

test('確定空檔可以寫入時不嚇玩家，遊戲途中才失效仍即時提示一次', async (t) => {
  const db = memoryAdapter();
  const { save, seen, notice } = setup(t, db);
  notice.afterRead(await save.resumeInfo(80));
  assert.equal((await save.commitTravel(80, 'town', 'gate')).persistent, true);
  notice.afterTravel();
  assert.deepEqual(seen, []);
  db.update = async () => { throw Error('write failed'); };
  await save.commitTravel(80, 'yard', 'yard-gate');
  await save.commitTravel(80, 'town', 'gate');
  assert.deepEqual(seen, [[VOLATILE_NOTE]]);
});

test('讀取成功後首次寫入才失敗，不說上次進度讀不到', async (t) => {
  const db = memoryAdapter();
  db.map.set(SLOT, JSON.stringify(createDefault(80, 'TEST')));
  const { save, seen, notice } = setup(t, db);
  notice.afterRead(await save.resumeInfo(80));
  db.update = async () => { throw Error('write failed'); };
  await save.commitTravel(80, 'town', 'gate');
  assert.deepEqual(seen, []);
  notice.afterTravel();
  assert.deepEqual(seen, [[VOLATILE_NOTE]]);
});

test('網址明寫樓層、沒有試讀上次位置，記憶體模式只提示沒有保存', (t) => {
  const { seen, notice } = setup(t);
  notice.afterTravel();
  assert.deepEqual(seen, [[VOLATILE_NOTE]]);
});


// ── 與換層控制器與真實 toast 整合：開機提示只在第一次真正進場時決定、合併且不被短訊息蓋掉 ──

class FakeElement {
  constructor(tag) {
    Object.assign(this, { tag, attrs: {}, children: [], listeners: {}, className: '', hidden: false, disabled: false });
    const classes = new Set();
    this.classList = { add: (c) => { classes.add(c); }, remove: (c) => { classes.delete(c); }, contains: (c) => classes.has(c) };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
  }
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
}

const FAKE_MENU_LIB = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };

function gate() {
  let open;
  let arrive;
  const opened = new Promise((r) => { open = r; });
  const entered = new Promise((r) => { arrive = r; });
  return { entered, open: () => open(), pass: async () => { arrive(); await opened; } };
}

function integratedWorld(t, { adapter, scenes: sceneSpecs = {}, aborted = () => false, armed = true } = {}) {
  const savedDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = savedDoc; });
  const toastTimers = new Map();
  let nextToastTimer = 1;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    const id = nextToastTimer++;
    toastTimers.set(id, { fn, ms });
    return id;
  });
  t.mock.method(globalThis, 'clearTimeout', (id) => { toastTimers.delete(id); });
  const expireToast = (ms) => {
    const due = [...toastTimers].filter(([, v]) => v.ms === ms);
    for (const [id, v] of due) {
      toastTimers.delete(id);
      v.fn();
    }
    return due.length;
  };

  const root = new FakeElement('div');
  const realUi = createShellUi({ root, menuLib: FAKE_MENU_LIB });
  const toastEl = () => root.querySelector('.shell-toast');
  const toastText = () => (toastEl().classList.contains('on') ? toastEl().textContent : '');

  const save = createSaveService({ adapter, indexedDB: null, channel: null, handle: () => 'Tester' });
  t.after(() => save.close());
  const allToasts = [];
  const noticeToasts = [];
  const errors = [];
  let saveChanges = 0;
  const noticeUi = {
    toast: (text, ms, options) => {
      noticeToasts.push([text, ms, options]);
      allToasts.push([text, ms, options]);
      realUi.toast(text, ms, options);
    },
    saveChanged: () => { saveChanges += 1; realUi.saveChanged(); },
  };
  const ui = {
    toast: (text, ms, options) => {
      allToasts.push([text, ms, options]);
      realUi.toast(text, ms, options);
    },
    splash() {},
    hideSplash() {},
    clearError() {},
    closeMenu() {},
    error: (text, actions, options) => errors.push({ text, actions, options }),
    saveChanged: noticeUi.saveChanged,
  };
  const notice = watchSaveStorage({ save, ui: noticeUi });
  let noticeOnEntry = armed ? notice.afterTravel : null;

  const timers = { list: [], next: 1 };
  timers.setTimer = (fn, ms) => { const id = timers.next++; timers.list.push({ id, fn, ms }); return id; };
  timers.clearTimer = (id) => { timers.list = timers.list.filter((x) => x.id !== id); };
  timers.fire = (ms) => {
    const due = timers.list.filter((x) => x.ms === ms);
    timers.list = timers.list.filter((x) => x.ms !== ms);
    for (const x of due) x.fn();
  };
  const scenes = {};
  const counts = {};
  const addScene = (id, spec = {}) => {
    counts[id] = { loads: 0, mounts: 0 };
    scenes[id] = {
      title: id,
      safe_point: id,
      load: async () => {
        counts[id].loads += 1;
        await spec.onLoad?.(counts[id].loads);
        return {
          async mount(_slot, svc, ctx) {
            counts[id].mounts += 1;
            const out = await spec.onMount?.(counts[id].mounts, svc, ctx);
            const viewOnly = typeof spec.viewOnly === 'function' ? spec.viewOnly(counts[id].mounts) : !!spec.viewOnly;
            return {
              focus() {},
              unmount: () => ctx.scope.close(),
              ...(viewOnly ? { status: 'view-only' } : {}),
              ...out,
            };
          },
        };
      },
    };
  };
  for (const [id, spec] of Object.entries(sceneSpecs)) addScene(id, spec);
  const FLOORS = { 80: { floor: 80, title: '測試層', entry: 'town', scenes } };
  const resolveDestination = (floor, sceneId) => {
    const def = FLOORS[floor];
    if (!def) return null;
    if (sceneId == null) return { floor: Number(floor), scene: def.entry };
    return Object.hasOwn(def.scenes, sceneId) ? { floor: Number(floor), scene: sceneId } : null;
  };
  const input = { owner: 'boot', setOwner(next) { this.owner = next; } };
  const env = {
    urls: [],
    setUrl(f, s) { this.urls.push(`${f}/${s}`); },
    setTitle() {},
    createSlot: () => ({ remove() {} }),
    openUrl() {},
    reload() {},
    now: () => 0,
    sleep: () => new Promise(() => {}),
  };
  const controller = createTravelController({
    host: { append() {} },
    ui,
    input,
    save,
    log: { info() {}, warn() {}, error() {}, timings: [] },
    env,
    createScope,
    frame: { onFrame: () => () => {} },
    settings: { get() {}, set() {}, onChange: () => () => {} },
    session: {},
    registry: { FLOORS, resolveDestination },
    legacyUrlFor: (f) => `legacy/${f}`,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    deferRequest: (fn) => { fn(); },
    onEntered: (viewOnly) => (aborted() ? undefined : noticeOnEntry?.(viewOnly)),
  });
  t.after(() => controller.dispose());
  return {
    save, ui, realUi, notice, controller, allToasts, noticeToasts, errors, timers, input, env, counts, addScene,
    toastEl, toastText, expireToast,
    armNotice: () => { noticeOnEntry = notice.afterTravel; },
    getSaveChanges: () => saveChanges,
  };
}

for (const viewOnly of [false, true]) {
  test(`開機首次換層失敗時不在錯誤畫面提早提示，按重試進場（${viewOnly ? '只供檢視' : '一般場景'}）後才提示一次`, async (t) => {
    const db = memoryAdapter();
    const before = JSON.stringify(createDefault(12, 'TEST'));
    db.map.set(SLOT, before);
    db.read = async () => { throw new Error('read failed'); };
    const w = integratedWorld(t, {
      adapter: db,
      scenes: {
        town: {
          viewOnly,
          onLoad: async (n) => { if (n === 1) throw new Error('網路暫時中斷'); },
        },
        arena: {},
      },
    });
    w.notice.afterRead(await w.save.resumeInfo(80));
    assert.deepEqual(w.allToasts, []);

    assert.equal(await w.controller.travel(80, 'town'), false);
    assert.equal(w.errors.length, 1);
    assert.deepEqual(w.allToasts, [], '停在載入失敗錯誤畫面時不能把提示用掉');
    assert.equal(w.toastText(), '');

    const retry = w.errors[0].actions.find(([label]) => label === '重試')[1];
    assert.equal(await retry(), true);
    assert.equal(w.noticeToasts.length, 1, '重試真正進場後剛好提示一次');
    assert.equal(w.noticeToasts[0][2]?.storage, true);
    assert.ok(w.noticeToasts[0][1] >= 6000);
    const expected = viewOnly
      ? `目前讀不到上次的進度，原存檔沒有被改寫。還沒確認載入完成，續玩位置不變。這次的${VOLATILE_NOTE}。`
      : `目前讀不到上次的進度，原存檔沒有被改寫。這次的${VOLATILE_NOTE}。`;
    assert.equal(w.toastText(), expected, '畫面上只呈現一則完整句子，不重複也不互相蓋掉');
    if (viewOnly) {
      w.expireToast(2200);
      assert.equal(w.toastText(), expected, '短訊息到期後開機讀檔說明仍在');
    }
    assert.equal(db.map.get(SLOT), before);

    assert.equal(await w.controller.travel(80, 'arena'), true);
    assert.equal(w.noticeToasts.length, 1, '一次開機最多提示一次');
  });
}

test('開機首趟換層被「載入太久→重試」取代：過場期間不提早提示，第二趟只供檢視進場時合併提示且不被蓋掉', { timeout: 5000 }, async (t) => {
  const db = memoryAdapter();
  db.read = async () => { throw new Error('read failed'); };
  const firstMount = gate();
  const secondMount = gate();
  const w = integratedWorld(t, {
    adapter: db,
    scenes: {
      town: {
        viewOnly: true,
        onMount: async (n) => { await (n === 1 ? firstMount.pass() : secondMount.pass()); },
      },
    },
  });
  w.notice.afterRead(await w.save.resumeInfo(80));
  const first = w.controller.travel(80, 'town');
  try {
    await firstMount.entered;
    w.timers.fire(MOUNT_SLOW_MS);
    assert.deepEqual(w.allToasts, [], '載入太久提示出現時仍未進場，不先顯示儲存提示');

    const retry = w.errors.at(-1).actions.find(([label]) => label === '重試')[1];
    const second = retry();
    await secondMount.entered;
    firstMount.open();
    assert.equal(await first, false, '第一趟已被取代');
    assert.equal(w.controller.current, null);
    assert.deepEqual(w.allToasts, [], '第二趟還在過場載入時不能提前顯示');

    secondMount.open();
    assert.equal(await second, true);
    assert.equal(w.noticeToasts.length, 1);
    const expected = `目前讀不到上次的進度，原存檔沒有被改寫。還沒確認載入完成，續玩位置不變。這次的${VOLATILE_NOTE}。`;
    assert.equal(w.toastText(), expected, '只供檢視與開機儲存提示合成一則，不能互相蓋掉或重複');
    w.expireToast(2200);
    assert.equal(w.toastText(), expected);
  } finally {
    firstMount.open();
    secondMount.open();
  }
});

test('開機首趟換層在 mount() 內轉交給另一場景：轉交過場中不提前提示，真正進場才合併顯示一次', { timeout: 5000 }, async (t) => {
  const db = memoryAdapter();
  db.read = async () => { throw new Error('read failed'); };
  const arenaMount = gate();
  const townHold = gate();
  const w = integratedWorld(t, {
    adapter: db,
    scenes: {
      town: {
        onMount: async (_n, svc) => {
          svc.travel.request(80, 'arena');
          await townHold.pass();
        },
      },
      arena: {
        viewOnly: true,
        onMount: async () => { await arenaMount.pass(); },
      },
    },
  });
  w.notice.afterRead(await w.save.resumeInfo(80));
  const first = w.controller.travel(80, 'town');
  try {
    await arenaMount.entered;
    townHold.open();
    assert.equal(await first, false, '第一趟被場景轉交取代');
    assert.deepEqual(w.allToasts, [], '轉交對象仍在載入過場，不提前提示');

    arenaMount.open();
    while (w.controller.current?.scene !== 'arena') await new Promise((r) => setImmediate(r));
    assert.equal(w.noticeToasts.length, 1);
    assert.equal(w.toastText(), `目前讀不到上次的進度，原存檔沒有被改寫。還沒確認載入完成，續玩位置不變。這次的${VOLATILE_NOTE}。`);
  } finally {
    townHold.open();
    arenaMount.open();
  }
});

test('開機首趟換層過場中被選單改選別的場景取代：過場期間不顯示，真正進場才顯示一次', { timeout: 5000 }, async (t) => {
  const db = memoryAdapter();
  db.read = async () => { throw new Error('read failed'); };
  const townMount = gate();
  const arenaMount = gate();
  const w = integratedWorld(t, {
    adapter: db,
    scenes: {
      town: { onMount: async () => { await townMount.pass(); } },
      arena: { onMount: async () => { await arenaMount.pass(); } },
    },
  });
  w.notice.afterRead(await w.save.resumeInfo(80));
  const first = w.controller.travel(80, 'town');
  try {
    await townMount.entered;
    const second = w.controller.travel(80, 'arena');
    await arenaMount.entered;
    townMount.open();
    assert.equal(await first, false);
    assert.deepEqual(w.allToasts, [], '第二趟仍在過場時不提前提示');

    arenaMount.open();
    assert.equal(await second, true);
    assert.equal(w.noticeToasts.length, 1);
    assert.equal(w.toastText(), `目前讀不到上次的進度，原存檔沒有被改寫。這次的${VOLATILE_NOTE}。`);
  } finally {
    townMount.open();
    arenaMount.open();
  }
});

test('網址明寫樓層、存檔只存在分頁且進入只供檢視場景：兩則提示合成一則，不互相蓋掉，之後不再重複儲存提示', async (t) => {
  const w = integratedWorld(t, {
    scenes: {
      preview: { viewOnly: true },
      preview2: { viewOnly: true },
    },
  });
  // 網址有寫樓層，不呼叫 afterRead
  assert.equal(await w.controller.travel(80, 'preview'), true);
  assert.equal(w.noticeToasts.length, 1);
  assert.equal(w.noticeToasts[0][2]?.storage, true);
  assert.ok(w.noticeToasts[0][1] >= 6000);
  const expected = `還沒確認載入完成，續玩位置不變。這次的${VOLATILE_NOTE}。`;
  assert.equal(w.toastText(), expected, '不能用分頁暫存蓋掉「還沒確認載入完成」，也不能重複');
  assert.ok(!/讀不到上次的進度/.test(w.toastText()), '沒有試讀舊進度，不能說讀不到上次進度');

  // 場景發短訊息不蓋掉這則合併說明；短訊息到期後合併說明仍在
  w.ui.toast('閃電預告');
  assert.equal(w.toastText(), `${expected}　閃電預告`);
  w.expireToast(2200);
  assert.equal(w.toastText(), expected);

  // 8 秒開機提示結束後，再進另一個只供檢視場景：只顯示一般的只供檢視提示，不再重覆開機儲存提示
  w.expireToast(8000);
  assert.equal(w.toastText(), '');
  assert.equal(await w.controller.travel(80, 'preview2'), true);
  assert.equal(w.noticeToasts.length, 1);
  assert.equal(w.toastText(), '還沒確認載入完成，續玩位置不變');
});

test('存檔損壞或版本太新、開機落回預設樓層並進入只供檢視場景：進場時合併說明原因與原存檔未改寫，且不覆寫舊檔', async (t) => {
  for (const [label, raw, expected] of [
    ['損壞存檔', '{壞掉的存檔', '存檔格式有誤，無法接續進度。原檔未改動。還沒確認載入完成，續玩位置不變。'],
    ['較新主版本存檔', JSON.stringify({ ...createDefault(12, 'TEST'), schema_version: '2.0' }), '存檔版本較新，無法接續進度。原檔未改動。還沒確認載入完成，續玩位置不變。'],
  ]) {
    const db = memoryAdapter();
    db.map.set(SLOT, raw);
    const w = integratedWorld(t, {
      adapter: db,
      scenes: { preview: { viewOnly: true }, preview2: { viewOnly: true } },
    });
    const saved = await w.save.resumeInfo(80);
    assert.equal(saved, null, label);
    w.notice.afterRead(saved);
    assert.deepEqual(w.allToasts, [], `${label}：進場前不先提示`);

    assert.equal(await w.controller.travel(80, 'preview'), true);
    assert.equal(w.noticeToasts.length, 1, `${label}：進場時只發一則合併提示`);
    assert.equal(w.noticeToasts[0][2]?.storage, true, label);
    assert.ok(w.noticeToasts[0][1] >= 6000, label);
    assert.equal(w.toastText(), expected, label);
    assert.equal(db.map.get(SLOT), raw, `${label}：原存檔不能被改寫`);

    // 場景短訊息不會蓋掉這則合併說明
    w.ui.toast('閃電預告');
    assert.equal(w.toastText(), `${expected}　閃電預告`, label);
    w.expireToast(2200);
    assert.equal(w.toastText(), expected, label);

    // 8 秒後再進另一個只供檢視場景，不再重複開機原因
    w.expireToast(8000);
    assert.equal(await w.controller.travel(80, 'preview2'), true);
    assert.equal(w.noticeToasts.length, 1, label);
    assert.equal(w.toastText(), '還沒確認載入完成，續玩位置不變', label);
  }
});

test('進場前離開頁面或登入失敗不顯示提示', async (t) => {
  // 1. 登入失敗（尚未啟用 onEntered，也沒有進入換層）
  {
    const db = memoryAdapter();
    db.read = async () => { throw new Error('read failed'); };
    const w = integratedWorld(t, { adapter: db, armed: false, scenes: { town: {} } });
    w.notice.afterRead(await w.save.resumeInfo(80));
    assert.deepEqual(w.allToasts, []);
    assert.equal(w.toastText(), '');
  }
  // 2. 換層途中離開頁面（bootLife 中止且控制器 dispose，一般場景與只供檢視都不提示）
  for (const viewOnly of [false, true]) {
    const db = memoryAdapter();
    db.read = async () => { throw new Error('read failed'); };
    let left = false;
    const hold = gate();
    const w = integratedWorld(t, {
      adapter: db,
      aborted: () => left,
      scenes: { town: { viewOnly, onMount: async () => { await hold.pass(); } } },
    });
    w.notice.afterRead(await w.save.resumeInfo(80));
    const entering = w.controller.travel(80, 'town');
    await hold.entered;
    left = true;
    w.controller.dispose();
    hold.open();
    await entering;
    assert.deepEqual(w.allToasts, [], `進場前已離頁（viewOnly=${viewOnly}），不顯示提示`);
    assert.equal(w.toastText(), '');
  }
  // 3. 僅 bootLife 中止（尚未呼叫 dispose）也不觸發開機存檔提示
  {
    const db = memoryAdapter();
    db.read = async () => { throw new Error('read failed'); };
    let left = false;
    const hold = gate();
    const w = integratedWorld(t, {
      adapter: db,
      aborted: () => left,
      scenes: { town: { onMount: async () => { await hold.pass(); } } },
    });
    w.notice.afterRead(await w.save.resumeInfo(80));
    const entering = w.controller.travel(80, 'town');
    await hold.entered;
    left = true;
    hold.open();
    await entering;
    assert.deepEqual(w.noticeToasts, [], 'bootLife 已中止，不顯示開機存檔提示');
    assert.equal(w.toastText(), '');
  }
});

test('shell.js 接線：開機提示只在登入完成後掛上換層控制器的 onEntered，離頁中止時不觸發，不在 boot() 尾端直接呼叫', () => {
  const source = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  assert.match(source, /onEntered\s*:\s*\(viewOnly\)\s*=>\s*\(bootLife\.signal\.aborted\s*\?\s*undefined\s*:\s*noticeOnEntry\?\.\(viewOnly\)\)/);
  assert.equal(/\bonEnter\s*:/.test(source), false, '不能同時留下兩套進場通知接線');
  const bootSection = source.slice(source.indexOf('async function boot()'));
  assert.match(bootSection, /if\s*\(bootLife\.signal\.aborted\)\s*return;\s*\r?\n\s*noticeOnEntry\s*=\s*storageNotice\.afterTravel;\s*\r?\n\s*await\s+travel\(/);
  assert.equal(/storageNotice\.afterTravel\(/.test(bootSection), false, 'boot() 尾端不再無條件呼叫 afterTravel');
});

test('開機首趟在寫安全點途中被下一趟接手（handOver）：不在接手過場顯示，等接手那趟真正進場才合併提示', { timeout: 5000 }, async (t) => {
  const base = memoryAdapter();
  const commitGate = gate();
  let holdFirstCommit = true;
  const db = {
    map: base.map,
    read: async () => { throw new Error('read failed'); },
    async update(fn, key = SLOT) { return base.update(fn, key); },
  };
  const arenaMount = gate();
  const w = integratedWorld(t, {
    adapter: db,
    scenes: {
      town: {},
      arena: { viewOnly: true, onMount: async () => { await arenaMount.pass(); } },
    },
  });
  const origCommit = w.save.commitTravel.bind(w.save);
  w.save.commitTravel = async (...args) => {
    if (holdFirstCommit) {
      holdFirstCommit = false;
      await commitGate.pass();
    }
    return origCommit(...args);
  };
  w.notice.afterRead(await w.save.resumeInfo(80));
  const first = w.controller.travel(80, 'town');
  try {
    await commitGate.entered;
    const second = w.controller.travel(80, 'arena');
    commitGate.open();
    await arenaMount.entered;
    assert.equal(await first, true, '第一趟寫完但交由下一趟接手');
    assert.deepEqual(w.allToasts, [], '接手那趟仍在掛載過場，不得提前提示');

    arenaMount.open();
    assert.equal(await second, true);
    assert.equal(w.noticeToasts.length, 1);
    assert.equal(w.toastText(), `目前讀不到上次的進度，原存檔沒有被改寫。還沒確認載入完成，續玩位置不變。這次的${VOLATILE_NOTE}。`);
  } finally {
    commitGate.open();
    arenaMount.open();
  }
});

test('存檔損壞時先進入一般場景寫入失敗不發 toast；之後改進只供檢視場景才提示一次，途中儲存失效仍另行提示一次', { timeout: 5000 }, async (t) => {
  const db = memoryAdapter();
  const raw = '{壞掉的存檔';
  db.map.set(SLOT, raw);
  const w = integratedWorld(t, {
    adapter: db,
    scenes: { town: {}, preview: { viewOnly: true } },
  });
  w.notice.afterRead(await w.save.resumeInfo(80));
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.errors.length, 1);
  assert.deepEqual(w.allToasts, [], '寫入失敗停在錯誤畫面時不先消耗進場提示');
  assert.equal(db.map.get(SLOT), raw);

  assert.equal(await w.controller.travel(80, 'preview'), true);
  assert.equal(w.noticeToasts.length, 1);
  assert.equal(w.toastText(), '存檔格式有誤，無法接續進度。原檔未改動。還沒確認載入完成，續玩位置不變。');
  assert.equal(db.map.get(SLOT), raw);

  // 原本儲存仍屬持久模式，之後遊戲途中真的儲存失效時，仍能即時提示只存在分頁一次
  w.expireToast(2200);
  w.expireToast(8000);
  db.update = async () => { throw new Error('disk full'); };
  await w.save.commitTravel(80, 'town', 'town');
  await w.save.commitTravel(80, 'town', 'town');
  assert.equal(w.noticeToasts.length, 2);
  assert.deepEqual(w.noticeToasts[1], [VOLATILE_NOTE, undefined, undefined]);
  assert.equal(w.toastText(), VOLATILE_NOTE);
});

test('首次進入一般場景後再進只供檢視場景，之後途中儲存失效只顯示一般分頁暫存提示，不誤帶只供檢視文字', { timeout: 5000 }, async (t) => {
  const db = memoryAdapter();
  const w = integratedWorld(t, {
    adapter: db,
    scenes: { town: {}, preview: { viewOnly: true } },
  });
  w.notice.afterRead(await w.save.resumeInfo(80));
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.deepEqual(w.noticeToasts, []);

  assert.equal(await w.controller.travel(80, 'preview'), true);
  assert.deepEqual(w.noticeToasts, []);
  w.expireToast(2200);

  db.update = async () => { throw new Error('disk full'); };
  await w.save.commitTravel(80, 'town', 'town');
  assert.equal(w.noticeToasts.length, 1);
  assert.deepEqual(w.noticeToasts[0], [VOLATILE_NOTE, undefined, undefined]);
  assert.equal(w.toastText(), VOLATILE_NOTE);
});

test('存檔的版本標記無效時，說明格式問題，不能誤報分頁暫存或一概認定資料損壞', async (t) => {
  const db = memoryAdapter();
  const raw = JSON.stringify({ ...createDefault(80, 'TEST'), schema_version: '?' });
  db.map.set(SLOT, raw);
  const { save, seen, notice } = setup(t, db);
  notice.afterRead(await save.resumeInfo(80));
  assert.equal(save.bootReadProblem, 'unusable');
  notice.afterTravel(true);
  assert.deepEqual(seen, [['存檔格式有誤，無法接續進度。原檔未改動。還沒確認載入完成，續玩位置不變。', 8000, { storage: true }]]);
  assert.equal(db.map.get(SLOT), raw);
});

test('相同主版本的較新次版本能接續也能保存，進場不提示舊檔有問題', async (t) => {
  const db = memoryAdapter();
  const raw = JSON.stringify({ ...createDefault(80, 'TEST'), schema_version: '1.99' });
  db.map.set(SLOT, raw);
  const { save, seen, notice } = setup(t, db);
  const saved = await save.resumeInfo(80);
  assert.equal(saved.floor, 80);
  assert.equal(save.bootReadProblem, null);
  notice.afterRead(saved);
  assert.equal((await save.commitTravel(80, 'yard', 'yard-gate')).persistent, true);
  notice.afterTravel(false);
  assert.deepEqual(seen, []);
  const stored = JSON.parse(db.map.get(SLOT));
  assert.equal(stored.schema_version, '1.99');
  assert.equal(stored.progression.resume.scene, 'yard');
});

test('較新主版本仍能讀出角色資料，但不採用舊位置，原檔和開機提示各自保留', async (t) => {
  const db = memoryAdapter();
  const data = createDefault(80, 'TEST');
  data.player.col = 731;
  const raw = JSON.stringify({ ...data, schema_version: '2.0' });
  db.map.set(SLOT, raw);
  const { save, seen, notice } = setup(t, db);
  const saved = await save.resumeInfo(80);
  assert.equal(saved, null);
  assert.equal(save.bootReadProblem, 'readonly');
  const character = await save.character(80);
  assert.equal(character.status, 'readonly');
  assert.equal(character.doc.player.col, 731);
  notice.afterRead(saved);
  notice.afterTravel(true);
  assert.deepEqual(seen, [['存檔版本較新，無法接續進度。原檔未改動。還沒確認載入完成，續玩位置不變。', 8000, { storage: true }]]);
  assert.equal(db.map.get(SLOT), raw);
});
