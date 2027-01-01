// 換層流程的測試。用假的畫面、輸入、場景和存檔後端，不開瀏覽器。
// 執行：node --test docs/shared/shell/tests/travel.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { checkFloorEntry } from '../descriptor.js';
import { FLOORS as REGISTERED, resolveDestination as resolveRegistered } from '../registry.js';
import { createTravelController, destinationUrl } from '../travel.js';
import { decideBootDestination } from '../boot-destination.js';
import { createScope } from '../scope.js';
import { createSaveService } from '../services/save.js';
import { createDefault, memoryAdapter } from '../../aincrad-save/save.js';

const OPTS = { timeout: 5000 };
const clone = (v) => JSON.parse(JSON.stringify(v));

// 讓流程停在某一步：entered 表示已經走到這裡，open() 放行
function gate() {
  let open;
  let arrive;
  const opened = new Promise((r) => { open = r; });
  const entered = new Promise((r) => { arrive = r; });
  return { entered, open: () => open(), pass: async () => { arrive(); await opened; } };
}

// 讓已經排好的非同步工作跑完，不靠計時
const flush = () => new Promise((r) => setImmediate(r));

// 存檔後端：真的 memoryAdapter 外面包一層。beforeWrite(next) 丟錯代表寫入被拒，文件不會更新。
// 被拒用「回報這次寫入沒成功」表示：adapter 本身丟例外時，共用存檔會降級成記憶體繼續，那不算寫入失敗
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

// 換層提交寫在共用存檔的續玩位置
const resumeOf = (doc) => doc?.progression?.resume; // 存檔裡的續玩位置：{ floor, scene, safe_point }
// 測試結束時關掉所有存檔服務，BroadcastChannel 不關會讓程序不結束
const services = [];
after(() => { for (const s of services) s.close(); });

const sceneInDoc = (doc) => resumeOf(doc)?.scene;
const failFor = (backend, sceneId) => {
  backend.beforeWrite = (next) => { if (sceneInDoc(next) === sceneId) throw new Error('寫入失敗'); };
};

// extra：覆蓋或追加傳給換層流程的依賴
function makeWorld(extra = {}) {
  const backend = fakeBackend();
  const log = { info() {}, warn() {}, errors: [], error(...args) { this.errors.push(args.join(' ')); }, timings: [] };
  const save = createSaveService({ adapter: backend, handle: () => 'Tester', log });
  services.push(save);
  const ui = {
    toasts: [],
    errors: [],
    toast(text) { this.toasts.push(text); },
    splashShown: false,
    order: [],          // hideSplash、操作權、焦點的先後
    locked: false,      // 錯誤畫面顯示期間，真的畫面會把背景鎖住（inert）
    splash() { this.splashShown = true; this.locked = false; },
    errorShown: false,
    hideSplash() { this.splashShown = false; this.errorShown = false; this.locked = false; this.order.push('hideSplash'); },
    clearError() { this.locked = false; },
    error(text, actions) { this.errors.push({ text, actions, owner: input.owner }); this.errorShown = true; this.locked = true; },
  };
  const input = { owner: 'boot', setOwner(next) { this.owner = next; ui.order.push(`owner:${next}`); } };
  const env = {
    urls: [],
    titles: [],
    setUrl(floor, scene) { this.urls.push(`${floor}/${scene}`); },
    setTitle(text) { this.titles.push(text); },
    createSlot: () => ({ removed: false, remove() { this.removed = true; } }),
    opened: [],
    openUrl(url) { this.opened.push(url); },
    reloads: 0,
    reloadTargets: [],
    reload(target) { this.reloads += 1; this.reloadTargets.push(target); },
    now: () => 0,
  };
  const slots = [];

  const stats = {};
  const scene = (id, safePoint) => {
    const s = {
      mounts: 0, unmounts: 0, focuses: 0, cleanups: 0, slot: null, signal: null,
      failMount: false, failFocus: false, obeySignal: false, status: undefined, shared: undefined,
      failMessage: '掛載失敗', beforeUnmount: null,
      mountGate: null, unmountGate: null, cleanupGate: null,
    };
    stats[id] = s;
    return {
      title: id,
      safe_point: safePoint,
      load: async () => ({
        async mount(slot, services, context) {
          s.mounts++;
          s.slot = slot;
          s.signal = context.signal;
          s.shared = context.shared;
          context.scope.defer(async () => { if (s.cleanupGate) await s.cleanupGate.pass(); s.cleanups++; });
          if (s.mountGate && s.obeySignal) {
            const aborted = new Promise((_, reject) => context.signal.addEventListener('abort', () => reject(context.signal.reason), { once: true }));
            await Promise.race([s.mountGate.pass(), aborted]);
          } else if (s.mountGate) await s.mountGate.pass();
          if (s.failMount) throw new Error(s.failMessage);
          return {
            status: s.status,
            ...(s.beforeUnmount ? { beforeUnmount: (options) => s.beforeUnmount(options) } : {}),
            focus() { s.focuses++; ui.order.push('focus'); if (s.failFocus) throw new Error('焦點失敗'); },
            async unmount() {
              s.unmounts++;
              if (s.unmountGate) await s.unmountGate.pass();
              return context.scope.close();
            },
          };
        },
      }),
    };
  };

  const FLOORS = {
    80: {
      floor: 80,
      title: '測試層',
      entry: 'town',
      scenes: { town: scene('town', 'gate'), arena: scene('arena', 'entrance'), dock: scene('dock', 'pier') },
    },
  };
  const resolveDestination = (floor, sceneId) => {
    // 和真的登錄表一樣：樓層只收數字或字串，場景只收字串或沒給；其他參數一律沒有這個目的地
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
    frame: {}, settings: {}, session: {},
    registry: { FLOORS, resolveDestination },
    legacyUrlFor: (floor) => `legacy/${floor}`,
    ...extra,
  });

  const where = () => controller.current && `${controller.current.floor}/${controller.current.scene}`;
  const lastGood = () => controller.lastGood && `${controller.lastGood.floor}/${controller.lastGood.scene}`;
  const liveSlots = () => slots.filter((s) => !s.removed).length;
  return { controller, backend, save, ui, input, env, log, FLOORS, stats, where, lastGood, liveSlots };
}

// ── 原本就對的行為 ──

test('正常換層：回 true，更新場景、網址、輸入和焦點', OPTS, async () => {
  const w = makeWorld();
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(w.where(), '80/town');
  assert.equal(w.lastGood(), '80/town');
  assert.deepEqual(w.env.urls, ['80/town']);
  assert.equal(w.env.titles.length, 1);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.stats.town.focuses, 1);
  assert.equal(w.liveSlots(), 1);
});

test('不存在的目的地：不卸載、不改網址', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(99, 'town'), false);
  assert.equal(w.where(), '80/town');
  assert.equal(w.stats.town.unmounts, 0);
  assert.deepEqual(w.env.urls, ['80/town']);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.toasts.length, 1);
});

test('掛載失敗：清掉半成品，回到最後成功的場景', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.failMount = true;
  await w.controller.travel(80, 'arena');
  assert.equal(w.where(), '80/town');
  assert.equal(w.stats.arena.slot.removed, true);
  assert.equal(w.env.urls.at(-1), '80/town');
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.liveSlots(), 1);
});

// ── 要修的問題 ──

test('提交失敗：回 false，網址不變，目前場景不變', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  failFor(w.backend, 'arena');
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(w.env.urls.includes('80/arena'), false);
  assert.equal(w.where(), '80/town');
  assert.equal(w.input.owner, 'scene');
});

test('提交失敗：卸載準備中的場景，之後的回退挑真正成功過的場景', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  failFor(w.backend, 'arena');
  await w.controller.travel(80, 'arena');
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.stats.arena.slot.removed, true);
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.where(), '80/town');
  assert.equal(w.lastGood(), '80/town');

  // 自動回退過一次之後，要有一趟從主程式這邊要求的（不是回退、不是場景自己要求的）換層成功，之後的失敗才會再自動回退
  assert.equal(await w.controller.travel(80, 'town'), true);
  w.stats.dock.failMount = true;
  await w.controller.travel(80, 'dock');
  assert.equal(w.where(), '80/town');
  assert.equal(w.liveSlots(), 1);
});

test('提交失敗而且沒有成功過的場景：顯示錯誤畫面', OPTS, async () => {
  const w = makeWorld();
  failFor(w.backend, 'arena');
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(w.where(), null);
  assert.equal(w.lastGood(), null);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.liveSlots(), 0);
  assert.deepEqual(w.env.urls, []);
  assert.notEqual(w.input.owner, 'scene');
  assert.equal(w.ui.errors.length, 1);
  assert.equal(w.ui.errors[0].actions.length, 2);
});

test('回退時提交也失敗：顯示錯誤畫面，不再繼續回退', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.backend.beforeWrite = () => { throw new Error('寫入失敗'); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(w.where(), null);
  assert.equal(w.liveSlots(), 0);
  assert.deepEqual(w.env.urls, ['80/town']);
  assert.equal(w.ui.errors.length, 1);
  assert.equal(w.stats.town.mounts, 2);
});

test('掛載失敗後回退成功：原本的請求仍然回 false', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.failMount = true;
  assert.equal(await w.controller.travel(80, 'arena'), false);
});

// A 已進場，B 掛載完、卡在提交時開始 C。寫安全點是不能回頭的點，C 要等 B 的結果才會往下走，
// 所以這裡只能等 C 排進去，C 的掛載要等 commit.open() 之後才到
async function startOverlap(w) {
  await w.controller.travel(80, 'town');
  const commit = gate();
  w.backend.beforeWrite = async (next) => { if (sceneInDoc(next) === 'arena') await commit.pass(); };
  const b = w.controller.travel(80, 'arena');
  await commit.entered;
  w.stats.dock.mountGate = gate();
  const c = w.controller.travel(80, 'dock');
  await flush();
  return { b, c, commit };
}

async function assertNewerWins(w, c) {
  w.stats.dock.mountGate.open();
  assert.equal(await c, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.lastGood(), '80/dock');
  assert.equal(w.env.urls.at(-1), '80/dock');
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.stats.dock.focuses, 1);
  assert.equal(w.liveSlots(), 1);
}

test('連按：寫安全點的請求不被取代，寫完正式進場，但不交出輸入、不搶焦點，由新的請求接手', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await startOverlap(w);
  commit.open();
  assert.equal(await b, true);
  await w.stats.dock.mountGate.entered; // 新的請求已經拆掉 B，正在掛載
  assert.deepEqual(w.env.urls, ['80/town', '80/arena']);
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(w.input.owner, 'travel');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.stats.arena.slot.removed, true);
  assert.equal(w.ui.errors.length, 0);
  await assertNewerWins(w, c);
});

test('連按：被取代的請求提交失敗時，不回退、不顯示錯誤', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  const commit = gate();
  w.backend.beforeWrite = async (next) => {
    if (sceneInDoc(next) !== 'arena') return;
    await commit.pass();
    throw new Error('寫入失敗');
  };
  const b = w.controller.travel(80, 'arena');
  await commit.entered;
  w.stats.dock.mountGate = gate();
  const c = w.controller.travel(80, 'dock');
  await flush(); // 新的請求在等 B 的寫入結果
  commit.open();
  assert.equal(await b, false);
  await w.stats.dock.mountGate.entered;
  assert.equal(w.stats.town.mounts, 1);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.input.owner, 'travel');
  await assertNewerWins(w, c);
});

test('續玩位置：樓層、場景 ID 和登錄的安全點分開存', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  assert.equal(w.backend.doc.progression.current_floor, 80);
  assert.deepEqual(resumeOf(w.backend.doc), { floor: 80, scene: 'town', safe_point: 'gate' });
  await w.controller.travel(80, 'arena');
  assert.equal(w.backend.doc.progression.current_floor, 80);
  assert.deepEqual(resumeOf(w.backend.doc), { floor: 80, scene: 'arena', safe_point: 'entrance' });
});

test('commitTravel：回報結果，失敗不拖累後面排隊的請求', OPTS, async () => {
  const w = makeWorld();
  failFor(w.backend, 'arena');
  const grant = w.save.forMount({ floor: 80, scene: 'town' });
  const failed = w.save.commitTravel(80, 'arena', 'entrance');
  const later = grant.api.request('flag.set', { name: 'seen', value: true });
  assert.deepEqual(await failed, { ok: false, reason: '寫入失敗', detail: 'rejected: 寫入失敗' });
  assert.equal((await later).ok, true);
  assert.deepEqual(await w.save.commitTravel(80, 'town', 'gate'), { ok: true, persistent: true });
});

test('lastTravel：成功、沒登錄、掛載失敗、提交失敗', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  assert.deepEqual(w.controller.lastTravel, { to: '80/town', status: 'ok' });
  await w.controller.travel(99, 'town');
  assert.deepEqual(w.controller.lastTravel, { to: '99/town', status: 'unknown-destination' });
  w.stats.arena.failMount = true;
  await w.controller.travel(80, 'arena');
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'mount-failed', reason: '掛載失敗' });
  failFor(w.backend, 'dock');
  await w.controller.travel(80, 'dock');
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'commit-failed', reason: '寫入失敗' });
});

test('lastTravel：寫完安全點的請求記 ok；掛載中被取代的記 superseded，晚結束也不蓋掉較新的結果', OPTS, async () => {
  const w = makeWorld();
  const first = await startOverlap(w);
  first.commit.open();
  await first.b;
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'ok' });
  await w.stats.dock.mountGate.entered;
  w.stats.dock.mountGate.open();
  await first.c;
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'ok' });

  // 舊請求停在掛載，較新的先完成
  w.backend.beforeWrite = null;
  w.stats.arena.mountGate = gate();
  const old = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  await w.controller.travel(80, 'town');
  w.stats.arena.mountGate.open();
  assert.equal(await old, false);
  assert.deepEqual(w.controller.lastTravel, { to: '80/town', status: 'ok' });
});

test('連按：卡在提交的舊場景不會被拆；寫完之後在新場景掛載前拆掉，而且只拆一次', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await startOverlap(w);
  assert.equal(w.stats.arena.unmounts, 0);
  assert.equal(w.stats.arena.slot.removed, false);
  assert.equal(w.stats.dock.mounts, 0);
  commit.open();
  assert.equal(await b, true);
  await w.stats.dock.mountGate.entered;
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.stats.arena.slot.removed, true);
  assert.equal(w.liveSlots(), 1);
  await assertNewerWins(w, c);
  assert.equal(w.stats.arena.unmounts, 1);
});

test('交出焦點時出錯：場景留著，視為進場成功', OPTS, async () => {
  const w = makeWorld();
  w.stats.arena.failFocus = true;
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.where(), '80/arena');
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(w.stats.arena.unmounts, 0);
  assert.equal(w.liveSlots(), 1);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.errors.length, 0);
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'ok' });
});

test('換層途中呼叫沒登錄的目的地：進行中的換層照常完成', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.mountGate = gate();
  const going = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  assert.equal(await w.controller.travel(99, 'x'), false);
  assert.deepEqual(w.controller.lastTravel, { to: '99/x', status: 'unknown-destination' });
  assert.equal(w.stats.arena.signal.aborted, false);
  assert.equal(w.input.owner, 'travel');
  assert.equal(w.ui.splashShown, true);
  w.stats.arena.mountGate.open();
  assert.equal(await going, true);
  assert.equal(w.where(), '80/arena');
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.splashShown, false);
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'ok' });
});

test('舊場景卸載慢時連按：清理完成才掛新場景', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.town.unmountGate = gate();
  const b = w.controller.travel(80, 'arena');
  await w.stats.town.unmountGate.entered;
  const c = w.controller.travel(80, 'dock');
  await flush();
  assert.equal(w.stats.dock.mounts, 0);
  w.stats.town.unmountGate.open();
  assert.equal(await c, true);
  assert.equal(await b, false);
  assert.equal(w.stats.arena.mounts, 0);
  assert.equal(w.stats.town.cleanups, 1);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.liveSlots(), 1);
});

test('掛載失敗的半成品清得慢：較新的請求等它清完才掛載', OPTS, async () => {
  const w = makeWorld();
  w.stats.arena.failMount = true;
  w.stats.arena.cleanupGate = gate();
  const b = w.controller.travel(80, 'arena');
  await w.stats.arena.cleanupGate.entered;
  const c = w.controller.travel(80, 'dock');
  await flush();
  assert.equal(w.stats.dock.mounts, 0);
  w.stats.arena.cleanupGate.open();
  assert.equal(await c, true);
  assert.equal(await b, false);
  assert.equal(w.where(), '80/dock');
});

test('掛載中被取代：signal 中止、半成品清掉；模組不理 signal 也不卡住、不提交', OPTS, async () => {
  const w = makeWorld();
  const written = [];
  w.backend.beforeWrite = (next) => { written.push(sceneInDoc(next)); };
  await w.controller.travel(80, 'town');
  w.stats.arena.mountGate = gate(); // 這個模組不理 signal
  const b = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.equal(w.stats.arena.signal.aborted, true);
  assert.equal(w.stats.arena.slot.removed, true);
  assert.equal(w.stats.arena.cleanups, 1);
  assert.equal(w.stats.arena.unmounts, 0);
  w.stats.arena.mountGate.open(); // 晚回傳的場景
  assert.equal(await b, false);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.deepEqual(written, ['town', 'dock']);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.env.urls.at(-1), '80/dock');
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.liveSlots(), 1);
});

test('掛載中被取代：理會 signal 的模組立刻結束', OPTS, async () => {
  const w = makeWorld();
  w.stats.arena.mountGate = gate();
  w.stats.arena.obeySignal = true;
  const b = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.equal(w.stats.arena.signal.aborted, true);
  assert.equal(await b, false); // 沒有放行 mountGate
  assert.equal(w.stats.arena.cleanups, 1);
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.where(), '80/dock');
});

// ── 掛載前檢查描述檔 ──

const AVAILABLE = ['input', 'frame', 'ui', 'save', 'settings', 'session', 'travel'];

// 假樓層補齊欄位，讓真的檢查函式過得了；addFloor 做一層壞掉的
function checkedWorld(extra = {}) {
  const w = makeWorld({ checkFloorEntry, availableServices: AVAILABLE, ...extra });
  Object.assign(w.FLOORS[80], { module_api: 1, renderer: 'test', zone_id: null, required: ['input', 'ui'] });
  w.addFloor = (n, patch) => { w.FLOORS[n] = { ...w.FLOORS[80], floor: n, ...patch }; };
  return w;
}

test('檢查不通過：原本的場景還在、還能操作，網址和啟動畫面不動', OPTS, async () => {
  const w = checkedWorld();
  await w.controller.travel(80, 'town');
  w.addFloor(81, { module_api: 2 });
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.where(), '80/town');
  assert.equal(w.stats.town.unmounts, 0);
  assert.equal(w.stats.town.signal.aborted, false);
  assert.equal(w.stats.town.mounts, 1);
  assert.equal(w.input.owner, 'travel', '錯誤畫面蓋著時操作權不在場景手上');
  assert.equal(w.ui.splashShown, false);
  assert.deepEqual(w.env.urls, ['80/town']);
  assert.equal(w.env.titles.length, 1);
  assert.equal(w.liveSlots(), 1);
  assert.equal(await w.controller.travel(80, 'arena'), true);
});

test('檢查不通過：錯誤畫面顯示說明和單層網址，細節只進紀錄', OPTS, async () => {
  const w = checkedWorld();
  w.addFloor(81, { module_api: 2 });
  await w.controller.travel(81, 'town');
  assert.equal(w.ui.errors.length, 1);
  assert.equal(w.ui.errors[0].text, '這一層和主程式的版本對不上，暫時無法進入。');
  assert.deepEqual(w.ui.errors[0].actions.map(([label]) => label), ['開原本的單層網址']);
  w.ui.errors[0].actions[0][1]();
  assert.deepEqual(w.env.opened, ['legacy/81']);
  const { to, status, reason } = w.controller.lastTravel;
  assert.deepEqual({ to, status }, { to: '81/town', status: 'api-unsupported' });
  assert.match(reason, /module_api/);
  assert.ok(w.log.errors.some((line) => line.includes(reason)), '紀錄裡要有細節');
});

test('檢查不通過：缺服務和欄位寫錯各有自己的代碼', OPTS, async () => {
  const w = checkedWorld();
  w.addFloor(81, { required: ['input', 'teleport'] });
  w.addFloor(82, { title: '' });
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.controller.lastTravel.status, 'missing-service');
  assert.equal(await w.controller.travel(82, 'town'), false);
  assert.equal(w.controller.lastTravel.status, 'bad-entry');
  assert.equal(w.stats.town.mounts, 0);
});

test('檢查不通過不佔序號：進行中的換層照常完成', OPTS, async () => {
  const w = checkedWorld();
  w.addFloor(81, { module_api: 2 });
  w.stats.arena.mountGate = gate();
  const going = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.stats.arena.signal.aborted, false);
  assert.equal(w.input.owner, 'travel');
  w.stats.arena.mountGate.open();
  assert.equal(await going, true);
  assert.equal(w.where(), '80/arena');
});

test('檢查通過：共用系統開關的結果放進 context.shared', OPTS, async () => {
  const w = checkedWorld();
  w.FLOORS[80].shared = { shop: false };
  await w.controller.travel(80, 'town');
  assert.equal(w.stats.town.shared.shop, false);
  assert.equal(w.stats.town.shared['quest-log'], true);
});

test('描述檔新舊名字都關掉（含新名字列舉不到的寫法）：場景拿到的 waystone-travel 是 false，沒有 travel', OPTS, async () => {
  for (const shared of [
    { travel: false, 'waystone-travel': false },
    Object.defineProperty({ travel: false }, 'waystone-travel', { value: false }),
  ]) {
    const w = checkedWorld();
    w.FLOORS[80].shared = shared;
    assert.equal(await w.controller.travel(80, 'town'), true);
    assert.equal(w.stats.town.shared['waystone-travel'], false);
    assert.ok(!Object.hasOwn(w.stats.town.shared, 'travel'));
  }
});

test('一次換層掛載裡 shared 只解讀一次：每次讀到的值不同時，場景拿到的是第一次讀到的', OPTS, async () => {
  let reads = 0;
  const w = checkedWorld();
  w.FLOORS[80].shared = { travel: false, get 'waystone-travel'() { reads += 1; return reads > 1; } };
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(reads, 1);
  assert.equal(w.stats.town.shared['waystone-travel'], false);
  assert.ok(!Object.hasOwn(w.stats.town.shared, 'travel'));
});

test('檢查用的是傳入的服務清單', OPTS, async () => {
  const w = checkedWorld({ availableServices: ['input'] });
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.controller.lastTravel.status, 'missing-service');
});

test('沒給檢查函式：照原本的方式運作，context.shared 是 undefined', OPTS, async () => {
  const w = makeWorld();
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(w.stats.town.shared, undefined);
});

// ── 嵌入舊頁回報 view-only ──

const VIEW_ONLY_TOAST = '還沒確認載入完成，續玩位置不變';

test('view-only：照常進場，但不提交、不更新最後成功的場景', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.status = 'view-only';
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.where(), '80/arena');
  assert.equal(w.lastGood(), '80/town');
  assert.equal(resumeOf(w.backend.doc).scene, 'town');
  assert.equal(w.env.urls.at(-1), '80/arena');
  assert.equal(w.env.titles.length, 2);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.splashShown, false);
  assert.equal(w.stats.arena.focuses, 1);
  assert.deepEqual(w.ui.toasts, [VIEW_ONLY_TOAST]);
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'ok', viewOnly: true });
});

test('view-only：完全沒有呼叫提交，存檔壞掉也進得去', OPTS, async () => {
  const w = makeWorld();
  let writes = 0;
  w.backend.beforeWrite = () => { writes += 1; throw new Error('寫入失敗'); };
  w.stats.arena.status = 'view-only';
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(writes, 0);
  assert.equal(w.lastGood(), null);
  assert.equal(w.liveSlots(), 1);
});

test('view-only 之後換層失敗：回到真正成功過的場景', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.status = 'view-only';
  await w.controller.travel(80, 'arena');
  w.stats.dock.failMount = true;
  assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.equal(w.where(), '80/town');
});

test('view-only 的請求被取代：不進場、不提示', OPTS, async () => {
  const w = makeWorld();
  w.stats.arena.status = 'view-only';
  w.stats.arena.mountGate = gate();
  const old = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  assert.equal(await w.controller.travel(80, 'dock'), true);
  w.stats.arena.mountGate.open();
  assert.equal(await old, false);
  assert.deepEqual(w.ui.toasts, []);
  assert.equal(w.where(), '80/dock');
});

test('status 是 ready：照常提交，不提示', OPTS, async () => {
  const w = makeWorld();
  w.stats.arena.status = 'ready';
  await w.controller.travel(80, 'arena');
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(resumeOf(w.backend.doc).scene, 'arena');
  assert.deepEqual(w.ui.toasts, []);
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'ok' });
});

// ── 提交成功之後的收尾 ──

async function assertStillEntered(w) {
  assert.equal(w.where(), '80/arena');
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(w.stats.arena.unmounts, 0);
  assert.equal(w.stats.arena.focuses, 1);
  assert.equal(w.liveSlots(), 1);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.ui.splashShown, false);
  assert.equal(w.ui.errors.length, 0);
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'ok' });
}

test('更新網址丟錯：場景留著，標題照改', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.env.setUrl = () => { throw new Error('網址改不了'); };
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.env.titles.length, 2);
  await assertStillEntered(w);
});

test('更新標題丟錯：場景留著，網址照改', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.env.setTitle = () => { throw new Error('標題改不了'); };
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.env.urls.at(-1), '80/arena');
  await assertStillEntered(w);
});

test('拆場景的紀錄不累積：舊場景的清理結果可以被回收', OPTS, async () => {
  v8.setFlagsFromString('--expose-gc');
  const gc = vm.runInNewContext('gc');
  const results = [];
  // 清理結果換成可以追蹤的物件
  const trackedScope = (label, log) => {
    const scope = createScope(label, log);
    const close = scope.close;
    let once;
    scope.close = () => (once ??= close().then((errors) => {
      const result = [...errors];
      results.push(new WeakRef(result));
      return result;
    }));
    return scope;
  };
  const w = makeWorld({ createScope: trackedScope });
  for (const id of ['town', 'arena', 'dock', 'town', 'arena']) await w.controller.travel(80, id);
  assert.equal(results.length, 4);
  // 測試自己記著的 signal 和容器會間接抓住舊場景，先放掉，剩下的才是換層流程抓的
  for (const s of Object.values(w.stats)) { s.signal = null; s.slot = null; }
  await flush();
  gc();
  assert.equal(results.filter((r) => r.deref() !== undefined).length, 0);
});

// 模擬從系統選單出發：選單收掉時操作權還停在 'menu'
async function failedCheckFromMenu() {
  const w = checkedWorld();
  await w.controller.travel(80, 'town');
  w.addFloor(81, { module_api: 2 });
  w.input.setOwner('menu');
  await w.controller.travel(81, 'town');
  return w;
}

test('檢查不通過而且有目前場景：按「返回目前場景」就能繼續操作', OPTS, async () => {
  const w = await failedCheckFromMenu();
  const { actions } = w.ui.errors[0];
  assert.deepEqual(actions.map(([label]) => label), ['返回目前場景', '開原本的單層網址']);
  assert.equal(w.input.owner, 'travel', '按之前操作權不在場景手上');
  actions[0][1]();
  assert.equal(w.ui.errorShown, false);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.stats.town.focuses, 2);
  assert.equal(w.where(), '80/town');
  assert.equal(w.stats.town.unmounts, 0);
});

test('返回目前場景時 focus 丟錯：畫面照樣收掉', OPTS, async () => {
  const w = await failedCheckFromMenu();
  w.stats.town.failFocus = true;
  assert.doesNotThrow(() => w.ui.errors[0].actions[0][1]());
  assert.equal(w.ui.errorShown, false);
  assert.equal(w.input.owner, 'scene');
});

test('沒有目前場景：錯誤畫面沒有「返回目前場景」', OPTS, async () => {
  const w = checkedWorld();
  w.addFloor(81, { module_api: 2 });
  await w.controller.travel(81, 'town');
  assert.deepEqual(w.ui.errors[0].actions.map(([label]) => label), ['開原本的單層網址']);
});

// ── 換層前的收尾 beforeUnmount ──

// 假時間：sleep 只在 advance 走到時才完成
function fakeClock() {
  let now = 0;
  let timers = [];
  const asked = [];
  return {
    asked,
    sleep(ms) { asked.push(ms); return new Promise((resolve) => timers.push({ at: now + ms, resolve })); },
    async advance(ms) {
      await flush();
      now += ms;
      for (const t of timers.filter((x) => x.at <= now)) t.resolve();
      timers = timers.filter((x) => x.at > now);
      await flush();
    },
  };
}

const never = () => new Promise(() => {});

async function leavingWorld(beforeUnmount, extra) {
  const w = extra === 'checked' ? checkedWorld() : makeWorld();
  const clock = fakeClock();
  w.env.sleep = clock.sleep;
  const warns = [];
  w.log.warn = (...args) => warns.push(args);
  const calls = [];
  w.stats.town.beforeUnmount = (options) => {
    calls.push({ options, owner: w.input.owner, unmounts: w.stats.town.unmounts, splash: w.ui.splashShown });
    return beforeUnmount?.(clock);
  };
  await w.controller.travel(80, 'town');
  return { ...w, clock, calls, warns };
}

test('beforeUnmount：換層時呼叫一次，在接管輸入之後、卸載之前', OPTS, async () => {
  const w = await leavingWorld();
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.deepEqual(w.calls, [{ options: { deadlineMs: 500 }, owner: 'travel', unmounts: 0, splash: false }]);
  assert.equal(w.stats.town.unmounts, 1);
});

test('beforeUnmount：收尾時啟動畫面還沒蓋上，收完才蓋', OPTS, async () => {
  const w = await leavingWorld(never);
  w.stats.arena.mountGate = gate();
  const going = w.controller.travel(80, 'arena');
  await flush();
  assert.equal(w.ui.splashShown, false);
  await w.clock.advance(500);
  assert.equal(w.ui.splashShown, true);
  w.stats.arena.mountGate.open();
  assert.equal(await going, true);
});

test('beforeUnmount：100 毫秒做完就往下，不等滿 500', OPTS, async () => {
  const w = await leavingWorld((clock) => clock.sleep(100));
  const going = w.controller.travel(80, 'arena');
  await w.clock.advance(99);
  assert.equal(w.stats.town.unmounts, 0);
  await w.clock.advance(1);
  assert.equal(await going, true);
  assert.equal(w.stats.town.unmounts, 1);
});

test('beforeUnmount：一直不做完，500 毫秒後照常卸載', OPTS, async () => {
  const w = await leavingWorld(never);
  const going = w.controller.travel(80, 'arena');
  await w.clock.advance(499);
  assert.equal(w.stats.town.unmounts, 0);
  assert.equal(w.stats.arena.mounts, 0);
  await w.clock.advance(1);
  assert.equal(await going, true);
  assert.equal(w.stats.town.unmounts, 1);
  assert.deepEqual(w.clock.asked, [500]);
});

for (const [name, bad] of [
  ['丟錯', () => { throw new Error('收尾壞了'); }],
  ['回傳失敗的 Promise', () => Promise.reject(new Error('收尾壞了'))],
]) {
  test(`beforeUnmount ${name}：照常卸載，記 log.warn`, OPTS, async () => {
    const w = await leavingWorld(bad);
    assert.equal(await w.controller.travel(80, 'arena'), true);
    assert.equal(w.stats.town.unmounts, 1);
    assert.equal(w.warns.length, 1);
    assert.equal(w.ui.errors.length, 0);
  });
}

test('beforeUnmount：等待途中來了新請求，馬上停止等待，新請求不呼叫', OPTS, async () => {
  const w = await leavingWorld(never);
  const first = w.controller.travel(80, 'arena');
  await flush();
  const second = w.controller.travel(80, 'dock');
  // 假時間沒有往前走
  assert.equal(await second, true);
  assert.equal(await first, false);
  assert.equal(w.calls.length, 1);
  assert.equal(w.stats.town.unmounts, 1);
  assert.equal(w.stats.arena.mounts, 0);
  assert.equal(w.where(), '80/dock');
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'ok' });
});

test('beforeUnmount：舊的掛載卡著沒回來，不影響之後的換層呼叫', OPTS, async () => {
  const w = await leavingWorld();
  let calls = 0;
  w.stats.dock.beforeUnmount = () => { calls += 1; };
  w.stats.arena.mountGate = gate(); // 不理 signal，也不放行
  const stuck = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(calls, 1);
  w.stats.arena.mountGate.open();
  await stuck;
});

test('beforeUnmount：掛載失敗回退之後，下一次換層照樣呼叫', OPTS, async () => {
  const w = await leavingWorld();
  w.stats.arena.failMount = true;
  await w.controller.travel(80, 'arena'); // 卸載 town 一次，回退後重新掛上
  await w.controller.travel(80, 'dock');
  assert.equal(w.calls.length, 2);
});

test('beforeUnmount：連按時寫完安全點的場景被拆掉，也不呼叫', OPTS, async () => {
  const w = await leavingWorld();
  let calls = 0;
  w.stats.arena.beforeUnmount = () => { calls += 1; };
  const commit = gate();
  w.backend.beforeWrite = async (next) => { if (sceneInDoc(next) === 'arena') await commit.pass(); };
  const first = w.controller.travel(80, 'arena');
  await commit.entered;
  // 第二個請求等第一個的寫入結果
  const second = w.controller.travel(80, 'dock');
  await flush();
  commit.open();
  assert.equal(await first, true);
  assert.equal(await second, true);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(calls, 0);
});

test('beforeUnmount：場景沒有提供時不等待', OPTS, async () => {
  const w = makeWorld();
  const clock = fakeClock();
  w.env.sleep = clock.sleep;
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.deepEqual(clock.asked, []);
});

test('beforeUnmount：沒登錄、檢查沒過都不呼叫', OPTS, async () => {
  const w = await leavingWorld(never, 'checked');
  w.addFloor(81, { module_api: 2 });
  assert.equal(await w.controller.travel(99, 'town'), false);
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.calls.length, 0);
});

test('beforeUnmount 等待中檢查沒過的請求：不打斷等待，也沒有「返回目前場景」', OPTS, async () => {
  const w = await leavingWorld(never, 'checked');
  w.addFloor(81, { module_api: 2 });
  const going = w.controller.travel(80, 'arena');
  await w.clock.advance(100);
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.stats.town.unmounts, 0);
  assert.deepEqual(w.ui.errors[0].actions.map(([label]) => label), ['開原本的單層網址']);
  await w.clock.advance(400);
  assert.equal(await going, true);
  assert.equal(w.stats.town.unmounts, 1);
});

test('beforeUnmount：上一次留下的錯誤畫面先收掉', OPTS, async () => {
  const w = await leavingWorld(never, 'checked');
  w.addFloor(81, { module_api: 2 });
  await w.controller.travel(81, 'town');
  assert.equal(w.ui.errorShown, true);
  const going = w.controller.travel(80, 'arena');
  await flush();
  assert.equal(w.ui.errorShown, false);
  await w.clock.advance(500);
  assert.equal(await going, true);
});

// ── 錯誤畫面的文字 ──

test('子頁載入失敗的文字不重複加前綴', OPTS, async () => {
  for (const message of ['子頁載入失敗：無法下載地形模型', '子頁載入失敗']) {
    const w = makeWorld();
    w.stats.town.failMount = true;
    w.stats.town.failMessage = message;
    await w.controller.travel(80, 'town');
    assert.equal(w.ui.errors[0].text, message);
    assert.equal(w.controller.lastTravel.reason, message);
  }
});

test('其他錯誤照舊加「載入失敗」', OPTS, async () => {
  const w = makeWorld();
  w.stats.town.failMount = true;
  await w.controller.travel(80, 'town');
  assert.equal(w.ui.errors[0].text, '載入失敗：掛載失敗');
});

test('描述檔沒有 scenes：回報 bad-entry，不丟例外', OPTS, async (t) => {
  REGISTERED[81] = { floor: 81, module_api: 1, title: '壞掉的層', renderer: 'x', zone_id: null, entry: 'town', required: [] };
  t.after(() => delete REGISTERED[81]);
  const w = makeWorld({
    registry: { FLOORS: REGISTERED, resolveDestination: resolveRegistered },
    checkFloorEntry, availableServices: AVAILABLE,
  });
  assert.equal(await w.controller.travel(81), false);
  assert.equal(w.controller.lastTravel.status, 'bad-entry');
});

// ── 描述檔檢查的警告 ──

function warningWorld() {
  const w = checkedWorld();
  const warns = [];
  w.log.warn = (...args) => warns.push(args.join(' '));
  return { ...w, warns };
}

test('不認得的共用系統：log.warn 一句一筆，標明樓層，照常進場', OPTS, async () => {
  const w = warningWorld();
  w.FLOORS[80].shared = { questlog: false, shopp: true };
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.equal(w.where(), '80/town');
  assert.equal(w.warns.length, 2);
  assert.ok(w.warns.every((line) => line.includes('80F')), w.warns.join(' | '));
  assert.ok(w.warns[0].includes('questlog') && w.warns[1].includes('shopp'), w.warns.join(' | '));
});

test('同一層的同一句警告整個頁面只記一次；別層分開記', OPTS, async () => {
  const w = warningWorld();
  w.FLOORS[80].shared = { questlog: false };
  w.addFloor(81, {});
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'arena');
  await w.controller.travel(80, 'town');
  assert.equal(w.warns.length, 1);
  await w.controller.travel(81, 'town');
  await w.controller.travel(81, 'arena');
  assert.equal(w.warns.length, 2);
  assert.ok(w.warns[1].includes('81F'), w.warns[1]);
});

test('optional 裡主程式沒有的服務：每個記一次', OPTS, async () => {
  const w = warningWorld();
  w.FLOORS[80].optional = ['save', 'teleport', 'radio'];
  assert.equal(await w.controller.travel(80, 'town'), true);
  await w.controller.travel(80, 'arena');
  assert.equal(w.warns.length, 2);
  assert.ok(w.warns[0].includes('teleport') && w.warns[1].includes('radio'), w.warns.join(' | '));
  assert.ok(w.warns.every((line) => line.includes('80F')), w.warns.join(' | '));
});

test('描述檔沒問題：不記警告', OPTS, async () => {
  const w = warningWorld();
  await w.controller.travel(80, 'town');
  assert.deepEqual(w.warns, []);
});

// ── 返回按鈕明講自己是返回 ──

test('「返回目前場景」帶 { back: true }，其他按鈕沒有', OPTS, async () => {
  const w = await failedCheckFromMenu();
  const [back, legacy] = w.ui.errors[0].actions;
  assert.deepEqual(back[2], { back: true });
  assert.equal(legacy[2], undefined);
});

// ── 啟動時就被擋下的紀錄 ──

test('noteRejected：記成和換層時被擋一樣的格式', OPTS, async () => {
  const w = makeWorld();
  w.controller.noteRejected('80/town', 'bad-entry', 'title 要是非空字串');
  assert.deepEqual(w.controller.lastTravel, { to: '80/town', status: 'bad-entry', reason: 'title 要是非空字串' });
  w.controller.noteRejected('7/', 'unknown-destination');
  assert.deepEqual(w.controller.lastTravel, { to: '7/', status: 'unknown-destination' });
});

test('noteRejected 之後正常換層，紀錄照常更新', OPTS, async () => {
  const w = makeWorld();
  w.controller.noteRejected('80/town', 'bad-entry', '壞了');
  await w.controller.travel(80, 'town');
  assert.deepEqual(w.controller.lastTravel, { to: '80/town', status: 'ok' });
});

// ── 換層時收掉系統選單 ──

test('換層開始時呼叫 ui.closeMenu，在舊場景卸載之前', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  const calls = [];
  w.ui.closeMenu = () => calls.push({ owner: w.input.owner, unmounts: w.stats.town.unmounts });
  await w.controller.travel(80, 'arena');
  assert.deepEqual(calls, [{ owner: 'travel', unmounts: 0 }]);
});

test('目的地沒登錄只跳提示：不收選單', OPTS, async () => {
  const w = checkedWorld();
  await w.controller.travel(80, 'town');
  let closed = 0;
  w.ui.closeMenu = () => { closed += 1; };
  await w.controller.travel(99, 'town');
  assert.equal(closed, 0);
  assert.equal(w.ui.errors.length, 0);
});

test('ui 沒有 closeMenu 時換層照常完成', OPTS, async () => {
  const w = makeWorld();
  delete w.ui.closeMenu;
  assert.equal(await w.controller.travel(80, 'town'), true);
});

test('描述檔檢查沒過：顯示錯誤畫面之前先收選單', OPTS, async () => {
  const w = checkedWorld();
  await w.controller.travel(80, 'town');
  w.addFloor(81, { module_api: 2 });
  const order = [];
  const show = w.ui.error.bind(w.ui);
  w.ui.closeMenu = () => order.push('closeMenu');
  w.ui.error = (...args) => { order.push('error'); show(...args); };
  await w.controller.travel(81, 'town');
  assert.deepEqual(order, ['closeMenu', 'error']);
});

test('檢查沒過而 ui 沒有 closeMenu：錯誤畫面照樣顯示', OPTS, async () => {
  const w = checkedWorld();
  delete w.ui.closeMenu;
  w.addFloor(81, { module_api: 2 });
  assert.equal(await w.controller.travel(81, 'town'), false);
  assert.equal(w.ui.errors.length, 1);
});

// ── 選單開關通知場景（草案）──

// 給假的 ui 加上選單開關：setMenu(open) 模擬主程式的選單開或關，通知所有訂閱者
function withMenu(w) {
  const subs = new Set();
  w.ui.menuOpen = false;
  w.ui.onMenuChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
  w.ui.setMenu = (open) => { w.ui.menuOpen = open; for (const fn of [...subs]) fn({ open }); };
  w.ui.subs = subs;
  return w;
}

// 加一個把 services 記下來的場景；subscribe 為 true 時掛載時訂閱，而且不自己解除
function addProbeScene(w, id, { subscribe = true } = {}) {
  const probe = { services: null, seen: [], unmounts: 0 };
  w.FLOORS[80].scenes[id] = {
    title: id,
    safe_point: id,
    load: async () => ({
      async mount(_slot, services, context) {
        probe.services = services;
        if (subscribe) services.ui.onMenuChange((e) => probe.seen.push(e.open));
        return { focus() {}, async unmount() { probe.unmounts++; return context.scope.close(); } };
      },
    }),
  };
  return probe;
}

test('services.ui.menuOpen 跟著主程式的選單狀態變', OPTS, async () => {
  const w = withMenu(makeWorld());
  const probe = addProbeScene(w, 'probe');
  await w.controller.travel(80, 'probe');
  assert.equal(probe.services.ui.menuOpen, false);
  w.ui.setMenu(true);
  assert.equal(probe.services.ui.menuOpen, true);
  w.ui.setMenu(false);
  assert.equal(probe.services.ui.menuOpen, false);
});

test('services.ui.onMenuChange：場景收到開、關的通知', OPTS, async () => {
  const w = withMenu(makeWorld());
  const probe = addProbeScene(w, 'probe');
  await w.controller.travel(80, 'probe');
  w.ui.setMenu(true);
  w.ui.setMenu(false);
  assert.deepEqual(probe.seen, [true, false]);
});

test('services.ui.onMenuChange：自己解除之後不再收到', OPTS, async () => {
  const w = withMenu(makeWorld());
  const probe = addProbeScene(w, 'probe', { subscribe: false });
  await w.controller.travel(80, 'probe');
  const off = probe.services.ui.onMenuChange((e) => probe.seen.push(e.open));
  w.ui.setMenu(true);
  off();
  w.ui.setMenu(false);
  assert.deepEqual(probe.seen, [true]);
});

test('場景卸載後不再收到通知，樓層沒有自己解除也一樣', OPTS, async () => {
  const w = withMenu(makeWorld());
  const probe = addProbeScene(w, 'probe');
  await w.controller.travel(80, 'probe');
  assert.equal(w.ui.subs.size, 1);
  await w.controller.travel(80, 'town');
  assert.equal(probe.unmounts, 1);
  assert.equal(w.ui.subs.size, 0, '卸載後訂閱還留在主程式的選單上');
  w.ui.setMenu(true);
  assert.deepEqual(probe.seen, []);
});

test('場景掛載失敗：已經訂閱的通知也清掉', OPTS, async () => {
  const w = withMenu(makeWorld());
  w.FLOORS[80].scenes.broken = {
    title: 'broken',
    safe_point: 'broken',
    load: async () => ({ async mount(_s, services) { services.ui.onMenuChange(() => {}); throw new Error('掛載失敗'); } }),
  };
  await w.controller.travel(80, 'broken');
  assert.equal(w.ui.subs.size, 0);
});

test('訂閱者丟錯：記一筆警告，其他訂閱者照常收到', OPTS, async () => {
  const w = withMenu(makeWorld());
  const warnings = [];
  w.log.warn = (...args) => warnings.push(args.join(' '));
  w.FLOORS[80].scenes.thrower = {
    title: 'thrower',
    safe_point: 'thrower',
    load: async () => ({
      async mount(_s, services, context) {
        services.ui.onMenuChange(() => { throw new Error('訂閱者壞了'); });
        services.ui.onMenuChange((e) => w.seen.push(e.open));
        return { focus() {}, unmount: () => context.scope.close() };
      },
    }),
  };
  w.seen = [];
  await w.controller.travel(80, 'thrower');
  assert.doesNotThrow(() => w.ui.setMenu(true));
  assert.deepEqual(w.seen, [true]);
  assert.equal(warnings.some((m) => m.includes('訂閱者壞了') || m.includes('選單')), true);
});

// 數主程式那一側的解除被呼叫幾次
function countMenuOffs(w) {
  const stats = { subscribed: 0, offs: 0 };
  const inner = w.ui.onMenuChange;
  w.ui.onMenuChange = (fn) => { stats.subscribed += 1; const off = inner(fn); return () => { stats.offs += 1; off(); }; };
  return stats;
}

test('services.ui.onMenuChange：卸載之後才訂閱：不訂、收不到通知，解除函式呼叫也不出錯', OPTS, async () => {
  const w = withMenu(makeWorld());
  const stats = countMenuOffs(w);
  const probe = addProbeScene(w, 'probe', { subscribe: false });
  await w.controller.travel(80, 'probe');
  await w.controller.travel(80, 'town');
  const seen = [];
  let off;
  assert.doesNotThrow(() => { off = probe.services.ui.onMenuChange((e) => seen.push(e.open)); });
  assert.equal(stats.subscribed, 0, '失效之後不該對主程式訂閱');
  assert.equal(w.ui.subs.size, 0);
  w.ui.setMenu(true);
  assert.deepEqual(seen, []);
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); off(); });
});

test('services.ui.onMenuChange：取消訊號發出之後（被新請求取代、還沒卸載完）才訂閱：不訂、收不到通知', OPTS, async () => {
  const w = withMenu(makeWorld());
  const stats = countMenuOffs(w);
  const gateB = gate();
  const gateC = gate();
  const seen = [];
  let off;
  w.FLOORS[80].scenes.b = {
    title: 'b',
    safe_point: 'b',
    load: async () => ({
      async mount(_s, services) {
        await gateB.pass();
        off = services.ui.onMenuChange((e) => seen.push(e.open)); // 被取代之後才訂的
        return { focus() {}, unmount: async () => {} };
      },
    }),
  };
  w.FLOORS[80].scenes.c = { title: 'c', safe_point: 'c', load: async () => ({ async mount() { await gateC.pass(); return { focus() {}, unmount: async () => {} }; } }) };
  await w.controller.travel(80, 'town');
  const toB = w.controller.travel(80, 'b');
  await gateB.entered;
  const toC = w.controller.travel(80, 'c');
  await gateC.entered;
  gateB.open();
  await flush();
  assert.equal(stats.subscribed, 0, '取消之後不該對主程式訂閱');
  assert.equal(w.ui.subs.size, 0);
  w.ui.setMenu(true);
  assert.deepEqual(seen, []);
  assert.doesNotThrow(() => { off(); off(); });
  gateC.open();
  await toC;
  await toB;
});

test('services.ui.onMenuChange：解除函式呼叫兩次、之後卸載，主程式那一側只解除一次', OPTS, async () => {
  const w = withMenu(makeWorld());
  const stats = countMenuOffs(w);
  const probe = addProbeScene(w, 'probe', { subscribe: false });
  await w.controller.travel(80, 'probe');
  const seen = [];
  const off = probe.services.ui.onMenuChange((e) => seen.push(e.open));
  w.ui.setMenu(true);
  off();
  off();
  assert.equal(stats.offs, 1, '自己呼叫兩次只生效一次');
  w.ui.setMenu(false);
  assert.deepEqual(seen, [true]);
  await w.controller.travel(80, 'town');
  assert.equal(stats.offs, 1, '卸載時不會再解除一次');
});

test('services.ui.onMenuChange：沒自己解除，卸載時主程式那一側剛好解除一次', OPTS, async () => {
  const w = withMenu(makeWorld());
  const stats = countMenuOffs(w);
  addProbeScene(w, 'probe');
  await w.controller.travel(80, 'probe');
  assert.equal(stats.subscribed, 1);
  await w.controller.travel(80, 'town');
  assert.equal(stats.offs, 1);
  assert.equal(w.ui.subs.size, 0);
});

test('舊的 ui（沒有 onMenuChange）：場景照常掛載，訂閱回傳可呼叫的函式', OPTS, async () => {
  const w = makeWorld();
  const probe = addProbeScene(w, 'probe', { subscribe: false });
  assert.equal(await w.controller.travel(80, 'probe'), true);
  assert.equal(probe.services.ui.menuOpen, false);
  let off;
  assert.doesNotThrow(() => { off = probe.services.ui.onMenuChange(() => {}); });
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => off());
});

// ── 交給樓層的服務 ──

test('樓層拿到的 services 只有這幾個：input、frame、ui、save、settings、session、travel、almanac', OPTS, async () => {
  const w = makeWorld();
  const seen = [];
  w.FLOORS[80].scenes.probe = {
    title: 'probe',
    safe_point: 'probe',
    load: async () => ({
      async mount(_slot, services, context) {
        seen.push(Object.keys(services).sort());
        return { focus() {}, unmount: () => context.scope.close() };
      },
    }),
  };
  assert.equal(await w.controller.travel(80, 'probe'), true);
  assert.deepEqual(seen, [['almanac', 'frame', 'input', 'save', 'session', 'settings', 'travel', 'ui']]);
});

// ── 曆書服務（services.almanac，草案）──

// 記下 forMount 收到什麼的假服務
function fakeAlmanac({ checkConfig } = {}) {
  const calls = { forMount: [], checkConfig: [], checkFloors: [] };
  return {
    calls,
    checkConfig: (config, floor) => { calls.checkConfig.push(config); calls.checkFloors.push(floor); return checkConfig ? checkConfig(config) : config; },
    forMount(args) { calls.forMount.push(args); return { enabled: args.config !== false, tag: `almanac-${args.floor}` }; },
  };
}

// 加一個把 services 記下來的場景
function addServicesProbe(w, id = 'probe') {
  const probe = { services: null };
  w.FLOORS[80].scenes[id] = {
    title: id,
    safe_point: id,
    load: async () => ({
      async mount(_slot, services, context) {
        probe.services = services;
        return { focus() {}, unmount: () => context.scope.close() };
      },
    }),
  };
  return probe;
}

test('services.almanac：每次掛載拿到 forMount 給的介面，交的是這一次的樓層和 scope', OPTS, async () => {
  const almanac = fakeAlmanac();
  const w = makeWorld({ almanac });
  const probe = addServicesProbe(w);
  await w.controller.travel(80, 'probe');
  assert.equal(probe.services.almanac.tag, 'almanac-80');
  assert.equal(almanac.calls.forMount.length, 1);
  const { floor, config, scope } = almanac.calls.forMount[0];
  assert.equal(floor, 80);
  assert.deepEqual(config, {});
  assert.equal(scope.closed, false);
  await w.controller.travel(80, 'town');
  assert.equal(scope.closed, true, '換層時那一次掛載的 scope 關掉');
});

test('services.almanac：這一次掛載的曆書介面也記在場景的紀錄上，換場景之後是新的那一份', OPTS, async () => {
  const almanac = fakeAlmanac();
  const w = makeWorld({ almanac });
  const probe = addServicesProbe(w);
  addServicesProbe(w, 'second');
  await w.controller.travel(80, 'probe');
  const first = w.controller.current;
  assert.equal(first.almanac, probe.services.almanac, '紀錄上的和交給樓層的是同一份');
  assert.equal(first.almanac.tag, 'almanac-80');
  assert.equal(await w.controller.travel(80, 'second'), true);
  const second = w.controller.current;
  assert.notEqual(second.almanac, first.almanac, '換場景之後是這一次掛載的新介面');
  assert.equal(almanac.calls.forMount.length, 2);
  // 關掉曆書的樓層：紀錄上是關著的介面
  const off = makeWorld({ almanac: fakeAlmanac() });
  off.FLOORS[80].almanac = false;
  addServicesProbe(off);
  await off.controller.travel(80, 'probe');
  assert.equal(off.controller.current.almanac.enabled, false);
  // 主程式沒有曆書服務：也有一份關著的介面
  const none = makeWorld();
  addServicesProbe(none);
  await none.controller.travel(80, 'probe');
  assert.equal(none.controller.current.almanac.enabled, false);
  assert.equal(none.controller.current.almanac.now(), null);
});

test('services.almanac：描述檔寫 almanac: false，交給 forMount 的設定是 false', OPTS, async () => {
  const almanac = fakeAlmanac();
  const w = makeWorld({ almanac });
  w.FLOORS[80].almanac = false;
  const probe = addServicesProbe(w);
  await w.controller.travel(80, 'probe');
  assert.equal(almanac.calls.forMount[0].config, false);
  assert.equal(probe.services.almanac.enabled, false);
  assert.deepEqual(almanac.calls.checkConfig, [], '關掉時不用檢查設定');
});

test('services.almanac：描述檔寫的是物件，先經 checkConfig 整理再交出去', OPTS, async () => {
  const almanac = fakeAlmanac({ checkConfig: (c) => ({ ...c, cleaned: true }) });
  const w = makeWorld({ almanac });
  w.FLOORS[80].almanac = { holidays: false };
  addServicesProbe(w);
  await w.controller.travel(80, 'probe');
  assert.deepEqual(almanac.calls.checkConfig, [{ holidays: false }]);
  assert.deepEqual(almanac.calls.forMount[0].config, { holidays: false, cleaned: true });
});

test('services.almanac：checkConfig 丟錯時不擋下這一層，記警告，當成沒有設定', OPTS, async () => {
  const almanac = fakeAlmanac({ checkConfig: () => { throw new Error('climate 格式不對'); } });
  const w = makeWorld({ almanac });
  const warnings = [];
  w.log.warn = (...args) => warnings.push(args.join(' '));
  w.FLOORS[80].almanac = { climate: 'bad' };
  const probe = addServicesProbe(w);
  assert.equal(await w.controller.travel(80, 'probe'), true);
  assert.equal(w.where(), '80/probe');
  assert.deepEqual(almanac.calls.forMount[0].config, {});
  assert.equal(probe.services.almanac.tag, 'almanac-80');
  assert.equal(warnings.some((m) => m.includes('climate 格式不對')), true);
});

test('services.almanac：檢查描述檔的曆書設定時，把樓層一起交給 checkConfig', OPTS, async () => {
  const almanac = fakeAlmanac();
  const w = makeWorld({ almanac });
  w.FLOORS[80].almanac = { holidays: false };
  addServicesProbe(w);
  await w.controller.travel(80, 'probe');
  assert.deepEqual(almanac.calls.checkFloors, [80]);
});

test("services.almanac：用真的服務，描述檔寫 mode: 'cycle' 而這一層沒有清單，換層時就被檢查擋下：記警告、當成沒有設定、場景照常進", OPTS, async () => {
  const { createAlmanacService } = await import('../services/almanac.js');
  const composed = [];
  const compose = (ms, floor, options) => {
    composed.push(options.config);
    return { v: 1, ms, floor, weather: { kind: 'clear', shown: null, intensity: 0, fadeS: 60, visibilityM: null, source: 'schedule', untilMs: null }, season: 'winter', holidays: [] };
  };
  const warnings = [];
  const log = { warn: (...args) => warnings.push(args.join(' ')) };
  const almanac = createAlmanacService({ compose, forecast: () => [], checkConfig: (c) => c, floorWeather: {}, clock: () => 1_800_000_000_000, log });
  const w = makeWorld({ almanac });
  w.log.warn = log.warn;
  w.FLOORS[80].almanac = { mode: 'cycle', season: true };
  const probe = addServicesProbe(w);
  assert.equal(await w.controller.travel(80, 'probe'), true);
  assert.equal(w.where(), '80/probe');
  probe.services.almanac.now();
  assert.deepEqual(composed.at(-1), {}, '當成沒有設定');
  assert.equal(warnings.length, 1, warnings.join('\n'));
  assert.match(warnings[0], /80F 曆書設定有問題，當成沒有設定/, '是換層時的檢查擋下的，不是服務事後才發現');
});

test('services.almanac：描述檔沒寫或寫 true，設定是空物件', OPTS, async () => {
  for (const value of [undefined, true]) {
    const almanac = fakeAlmanac();
    const w = makeWorld({ almanac });
    if (value !== undefined) w.FLOORS[80].almanac = value;
    addServicesProbe(w);
    await w.controller.travel(80, 'probe');
    assert.deepEqual(almanac.calls.forMount[0].config, {}, String(value));
  }
});

test('services.almanac：主程式沒有曆書服務時，樓層拿到的是關著的介面，不出錯', OPTS, async () => {
  const w = makeWorld();
  const probe = addServicesProbe(w);
  assert.equal(await w.controller.travel(80, 'probe'), true);
  const a = probe.services.almanac;
  assert.equal(a.enabled, false);
  assert.equal(a.now(), null);
  assert.equal(typeof a.subscribe(() => {}), 'function');
  assert.equal(typeof a.on('clock.hour', () => {}), 'function');
  assert.equal(typeof a.override({ kind: 'clear', intensity: 0 }), 'function');
  assert.deepEqual(a.forecast({ hours: 6 }), []);
});

test('services.almanac：用真的服務，場景卸載後訂閱清掉（樓層沒有自己解除）', OPTS, async () => {
  const { createAlmanacService } = await import('../services/almanac.js');
  const pending = [];
  let id = 0;
  const timers = {
    setTimeout: (fn, ms) => { pending.push({ id: ++id, fn, ms }); return id; },
    clearTimeout: (n) => { const i = pending.findIndex((p) => p.id === n); if (i >= 0) pending.splice(i, 1); },
  };
  const compose = (ms, floor) => ({ v: 1, ms, floor, weather: { kind: 'clear', shown: null, intensity: 0, fadeS: 60, visibilityM: null, source: 'schedule', untilMs: null }, season: 'winter', holidays: [] });
  const almanac = createAlmanacService({ compose, forecast: () => [], checkConfig: (c) => c, clock: () => 1_800_000_000_000, timers, log: { warn() {} } });
  const w = makeWorld({ almanac });
  const seen = [];
  w.FLOORS[80].scenes.listener = {
    title: 'listener',
    safe_point: 'listener',
    load: async () => ({
      async mount(_slot, services, context) {
        services.almanac.subscribe((snap) => seen.push(snap.floor));
        return { focus() {}, unmount: () => context.scope.close() };
      },
    }),
  };
  await w.controller.travel(80, 'listener');
  assert.deepEqual(seen, [80]);
  assert.equal(pending.length, 1);
  await w.controller.travel(80, 'town');
  assert.equal(pending.length, 0, '卸載後計時器停了');
});

// ── 錯誤畫面要收回操作、鎖住背景 ──

// 讓換層走到各種錯誤畫面。回傳之後 ui.errors 最後一筆是那次的
const errorRoutes = {
  描述檔檢查沒過: async () => {
    const w = checkedWorld();
    await w.controller.travel(80, 'town');
    w.addFloor(81, { module_api: 2 });
    await w.controller.travel(81, 'town');
    return w;
  },
  掛載失敗且沒有上一個場景: async () => {
    const w = makeWorld();
    w.stats.arena.failMount = true;
    await w.controller.travel(80, 'arena');
    return w;
  },
  提交失敗且沒有上一個場景: async () => {
    const w = makeWorld();
    failFor(w.backend, 'arena');
    await w.controller.travel(80, 'arena');
    return w;
  },
  回不到上一個場景: async () => {
    const w = makeWorld();
    await w.controller.travel(80, 'town');
    w.backend.beforeWrite = () => { throw new Error('寫入失敗'); };
    await w.controller.travel(80, 'arena');
    return w;
  },
};

for (const [name, run] of Object.entries(errorRoutes)) {
  test(`${name}：錯誤畫面顯示的那一刻，操作權不在場景手上，背景鎖住`, OPTS, async () => {
    const w = await run();
    const shown = w.ui.errors.at(-1);
    assert.ok(shown, '有顯示錯誤畫面');
    assert.notEqual(shown.owner, 'scene');
    assert.equal(shown.owner, 'travel');
    assert.equal(w.input.owner, 'travel');
  });
}

test('描述檔檢查沒過時選單開著：先收選單、操作權收回，才顯示錯誤畫面', OPTS, async () => {
  const w = checkedWorld();
  await w.controller.travel(80, 'town');
  w.addFloor(81, { module_api: 2 });
  w.input.setOwner('menu');
  const order = [];
  w.ui.closeMenu = () => order.push('closeMenu');
  const show = w.ui.error.bind(w.ui);
  w.ui.error = (...args) => { order.push(`error@${w.input.owner}`); show(...args); };
  await w.controller.travel(81, 'town');
  assert.deepEqual(order, ['closeMenu', 'error@travel']);
});

test('按「返回目前場景」：先收掉錯誤畫面，才把操作交還場景，最後才叫場景取得焦點', OPTS, async () => {
  const w = await errorRoutes.描述檔檢查沒過();
  w.ui.order.length = 0;
  w.ui.errors.at(-1).actions[0][1]();
  assert.deepEqual(w.ui.order, ['hideSplash', 'owner:scene', 'focus']);
  assert.equal(w.ui.locked, false);
  assert.equal(w.input.owner, 'scene');
});

test('錯誤畫面蓋著時操作權不是 scene，所以主程式的 openMenu 開不了選單', OPTS, async () => {
  // shell.js 的 openMenu 只在 input.owner 是 'scene' 時才開；這裡守住前半
  for (const run of Object.values(errorRoutes)) {
    const w = await run();
    assert.notEqual(w.input.owner, 'scene');
  }
});

test('離開錯誤畫面的每一條路都會解除背景鎖：返回、重試成功、換到別的場景、場景自己的 splash', OPTS, async () => {
  // 返回目前場景
  let w = await errorRoutes.描述檔檢查沒過();
  w.ui.errors.at(-1).actions[0][1]();
  assert.equal(w.ui.locked, false, '返回目前場景');

  // 重試成功：第一次掛載失敗，第二次成功
  w = makeWorld();
  w.stats.arena.failMount = true;
  await w.controller.travel(80, 'arena');
  assert.equal(w.ui.locked, true);
  w.stats.arena.failMount = false;
  const retry = w.ui.errors.at(-1).actions.find(([label]) => label === '重試')[1];
  assert.equal(await retry(), true);
  assert.equal(w.ui.locked, false, '重試成功');
  assert.equal(w.where(), '80/arena');

  // 換到別的場景
  w = await errorRoutes.描述檔檢查沒過();
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(w.ui.locked, false, '換到別的場景');

  // 重試又失敗：仍然鎖著，之後成功才解開
  w = makeWorld();
  w.stats.arena.failMount = true;
  await w.controller.travel(80, 'arena');
  await w.ui.errors.at(-1).actions.find(([label]) => label === '重試')[1]();
  assert.equal(w.ui.locked, true, '重試又失敗');
});

test('選單開著時直接換層（開發分頁的轉移門）：選單由換層自己收，操作權直接進 travel，沒有先交還場景', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.input.setOwner('menu');
  const closed = [];
  w.ui.closeMenu = () => closed.push(w.input.owner);
  w.ui.order.length = 0;
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.deepEqual(closed, ['travel']);
  assert.equal(w.input.owner, 'scene');
  assert.equal(w.where(), '80/arena');
  assert.ok(!w.ui.order.includes('owner:scene') || w.ui.order.indexOf('owner:scene') > w.ui.order.indexOf('owner:travel'), '中間沒有先交還場景');
  assert.deepEqual(w.ui.toasts, [], '沒有「點一下畫面」之類的提示');
});

test('開發分頁換層被擋下：選單也收掉，看得到錯誤畫面', OPTS, async () => {
  const w = checkedWorld();
  await w.controller.travel(80, 'town');
  w.addFloor(81, { module_api: 2 });
  w.input.setOwner('menu');
  let closed = 0;
  w.ui.closeMenu = () => { closed += 1; };
  await w.controller.travel(81, 'town');
  assert.equal(closed, 1);
  assert.equal(w.ui.errorShown, true);
  assert.deepEqual(w.ui.toasts, []);
});

// ── 交給樓層的服務要跟著那一次掛載失效 ──

// 假的輸入服務：整個頁面同時只能綁一個畫布，跟真的一樣會丟錯
function fakeInput() {
  const input = {
    owner: 'scene', mounted: null, bindCalls: 0, attachCalls: 0, released: 0, ticks: 0,
    setOwner(next) { this.owner = next; },
    escLog() { return []; },
    bindCanvas(canvas) {
      this.bindCalls++;
      if (this.mounted) throw new Error('Desktop input already mounted');
      this.mounted = canvas;
      const release = () => { this.mounted = null; this.released++; };
      release.tick = () => { this.ticks++; };
      return release;
    },
    attachDocument() {
      this.attachCalls++;
      const release = () => { this.released++; };
      return release;
    },
  };
  return input;
}

function fakeFrame() {
  return { subs: new Set(), onFrame(fn) { this.subs.add(fn); return () => this.subs.delete(fn); } };
}

function fakeSettings() {
  return {
    values: { quality: 'auto' }, subs: new Set(),
    get(key) { return this.values[key]; },
    set(key, value) { this.values[key] = value; for (const fn of [...this.subs]) fn(key, value); },
    onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  };
}

// 世界加上這些假服務；回傳 capture(id, mount)：登記一個場景，mount 收到 (services, context, slot)
function serviceWorld(extra = {}) {
  const input = fakeInput();
  const frame = fakeFrame();
  const settings = fakeSettings();
  const w = makeWorld({ input, frame, settings, ...extra });
  w.svc = { input, frame, settings };
  w.warnings = [];
  w.log.warn = (...args) => w.warnings.push(args.join(' '));
  w.ui.toastCount = () => w.ui.toasts.length;
  w.capture = (id, mount) => {
    const probe = { services: null, context: null };
    w.FLOORS[80].scenes[id] = {
      title: id,
      safe_point: id,
      load: async () => ({
        async mount(slot, services, context) {
          probe.services = services;
          probe.context = context;
          const extra = await mount?.(services, context, slot);
          return { focus() {}, unmount: () => context.scope.close(), ...extra };
        },
      }),
    };
    return probe;
  };
  return w;
}

test('連按 A → B → C：B 被取代後才綁畫布，不能佔住輸入，C 要掛載成功', OPTS, async () => {
  const w = serviceWorld();
  const gateB = gate();
  const gateC = gate();
  w.capture('b', async (services) => { await gateB.pass(); services.input.bindCanvas({ name: 'b' }, {}); });
  w.capture('c', async (services) => { await gateC.pass(); services.input.bindCanvas({ name: 'c' }, {}); });
  await w.controller.travel(80, 'town');
  const toB = w.controller.travel(80, 'b');
  await gateB.entered;
  const toC = w.controller.travel(80, 'c');
  await gateC.entered;
  gateB.open(); // B 晚一步才綁
  await flush();
  assert.equal(w.svc.input.mounted, null, '被取代的 B 不該綁到畫布');
  assert.ok(w.warnings.some((m) => m.includes('輸入')), '要記一筆警告');
  gateC.open();
  assert.equal(await toC, true);
  assert.equal(await toB, false);
  assert.equal(w.where(), '80/c');
  assert.deepEqual(w.svc.input.mounted, { name: 'c' });
  assert.equal(w.controller.lastTravel.status, 'ok');
});

test('有效時：bindCanvas 的解除函式自動交給 scope，樓層沒解除，卸載後也解開了', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s', async (services) => { services.input.bindCanvas({ name: 's' }, {}); });
  await w.controller.travel(80, 's');
  assert.deepEqual(w.svc.input.mounted, { name: 's' });
  await w.controller.travel(80, 'town');
  assert.equal(w.svc.input.mounted, null);
  assert.equal(w.svc.input.released, 1);
  assert.ok(probe.services);
});

test('有效時：解除函式的 tick 照常用；解除兩次不出錯，只解開一次', OPTS, async () => {
  const w = serviceWorld();
  let release;
  w.capture('s', async (services) => { release = services.input.bindCanvas({ name: 's' }, {}); });
  await w.controller.travel(80, 's');
  release.tick();
  release.tick();
  assert.equal(w.svc.input.ticks, 2);
  release();
  assert.doesNotThrow(() => release());
  assert.equal(w.svc.input.released, 1);
  await w.controller.travel(80, 'town');
  assert.equal(w.svc.input.released, 1, '卸載時 scope 再解一次也不會重複');
});

test('有效時：attachDocument 的解除函式也自動交給 scope', OPTS, async () => {
  const w = serviceWorld();
  w.capture('s', async (services) => { services.input.attachDocument({ document: {} }, {}); });
  await w.controller.travel(80, 's');
  assert.equal(w.svc.input.attachCalls, 1);
  assert.equal(w.svc.input.released, 0);
  await w.controller.travel(80, 'town');
  assert.equal(w.svc.input.released, 1);
});

test('失效之後：bindCanvas 不綁，回傳什麼都不做的解除函式（有 tick），記一筆警告', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  await w.controller.travel(80, 'town');
  const calls = w.svc.input.bindCalls;
  const release = probe.services.input.bindCanvas({ name: 'late' }, {});
  assert.equal(w.svc.input.bindCalls, calls, '沒有呼叫到主程式的輸入服務');
  assert.equal(w.svc.input.mounted, null);
  assert.equal(typeof release, 'function');
  assert.equal(typeof release.tick, 'function');
  assert.doesNotThrow(() => { release.tick(); release(); release(); });
  assert.equal(w.warnings.filter((m) => m.includes('輸入')).length >= 1, true);
});

test('失效之後：attachDocument 不掛，回傳什麼都不做的解除函式', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  await w.controller.travel(80, 'town');
  const release = probe.services.input.attachDocument({ document: {} }, {});
  assert.equal(w.svc.input.attachCalls, 0);
  assert.equal(typeof release, 'function');
  assert.doesNotThrow(() => release());
  assert.equal(w.warnings.some((m) => m.includes('輸入')), true);
});

test('frame.onFrame：有效時解除函式自動交給 scope；失效後不訂閱，回傳空的解除函式', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s', async (services) => { services.frame.onFrame(() => {}); });
  await w.controller.travel(80, 's');
  assert.equal(w.svc.frame.subs.size, 1);
  await w.controller.travel(80, 'town');
  assert.equal(w.svc.frame.subs.size, 0);
  const off = probe.services.frame.onFrame(() => {});
  assert.equal(w.svc.frame.subs.size, 0);
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); off(); });
});

test('settings.onChange：有效時解除函式自動交給 scope；失效後不訂閱', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s', async (services) => { services.settings.onChange(() => {}); });
  await w.controller.travel(80, 's');
  assert.equal(w.svc.settings.subs.size, 1);
  await w.controller.travel(80, 'town');
  assert.equal(w.svc.settings.subs.size, 0);
  const off = probe.services.settings.onChange(() => {});
  assert.equal(w.svc.settings.subs.size, 0);
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); off(); });
});

test('settings.get：有效和失效之後都能讀', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  assert.equal(probe.services.settings.get('quality'), 'auto');
  await w.controller.travel(80, 'town');
  w.svc.settings.set('quality', 'smooth');
  assert.equal(probe.services.settings.get('quality'), 'smooth');
});

test('ui.toast：有效時顯示，失效之後不顯示', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  probe.services.ui.toast('進場後的提示');
  assert.deepEqual(w.ui.toasts, ['進場後的提示']);
  await w.controller.travel(80, 'town');
  probe.services.ui.toast('離場之後的提示');
  assert.deepEqual(w.ui.toasts, ['進場後的提示']);
});

test('樓層拿到的 settings 只有 get 和 onChange，input 沒有主程式自己用的函式', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  const { settings, input } = probe.services;
  assert.deepEqual(Object.keys(settings).sort(), ['get', 'onChange']);
  assert.equal('set' in settings, false);
  assert.equal('setOwner' in input, false);
  assert.equal('escLog' in input, false);
  assert.deepEqual(Object.keys(input).sort(), ['attachDocument', 'bindCanvas', 'owner', 'touchHud']);
  assert.equal(input.owner, 'scene');
  w.svc.input.owner = 'menu';
  assert.equal(input.owner, 'menu', 'owner 唯讀，跟著主程式變');
  assert.throws(() => { 'use strict'; input.owner = 'travel'; }, TypeError);
});

test('掛載失敗的場景：已經綁上的服務也收乾淨，之後再呼叫也不會綁', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('boom', async (services) => {
    services.input.bindCanvas({ name: 'boom' }, {});
    services.frame.onFrame(() => {});
    throw new Error('掛載失敗');
  });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'boom');
  assert.equal(w.svc.input.mounted, null);
  assert.equal(w.svc.frame.subs.size, 0);
  probe.services.input.bindCanvas({ name: 'late' }, {});
  assert.equal(w.svc.input.mounted, null);
});

// ── 連回退也失敗時，錯誤畫面指向原本要去的地方 ──

function addFloor81(w) {
  const s = { mounts: 0, fail: false };
  w.FLOORS[81] = {
    floor: 81,
    title: '第二層',
    entry: 'x',
    scenes: {
      x: {
        title: 'x',
        safe_point: 'x',
        load: async () => ({
          async mount(_slot, _services, context) {
            s.mounts++;
            if (s.fail) throw new Error('第 81 層掛不起來');
            return { focus() {}, unmount: () => context.scope.close() };
          },
        }),
      },
    },
  };
  return s;
}

// 在 80/town，要去 81/x 失敗，退回 80/town 時提交也失敗
async function bothFail() {
  const w = makeWorld();
  const s81 = addFloor81(w);
  await w.controller.travel(80, 'town');
  s81.fail = true;
  w.backend.beforeWrite = () => { throw new Error('存檔壞了'); };
  assert.equal(await w.controller.travel(81, 'x'), false);
  const error = w.ui.errors.at(-1);
  return { w, s81, error, labels: error.actions.map((a) => a[0]) };
}

test('連回退也失敗：說明寫明兩件事都失敗了，三顆按鈕', OPTS, async () => {
  const { error, labels } = await bothFail();
  assert.match(error.text, /第 81 層掛不起來/);
  assert.match(error.text, /回到上一個場景/);
  assert.match(error.text, /存檔壞了|提交|寫入/);
  assert.deepEqual(labels, ['重試', '開原本的單層網址', '回到上一個場景']);
});

test('連回退也失敗：「重試」再試原本要去的目的地', OPTS, async () => {
  const { w, s81, error } = await bothFail();
  const before = s81.mounts;
  w.backend.beforeWrite = null;
  s81.fail = false;
  await error.actions[0][1]();
  assert.equal(s81.mounts, before + 1);
  assert.equal(w.where(), '81/x');
});

test('連回退也失敗：「開原本的單層網址」開的是原本要去的那一層', OPTS, async () => {
  const { w, error } = await bothFail();
  error.actions[1][1]();
  assert.deepEqual(w.env.opened, ['legacy/81']);
});

test('連回退也失敗：「回到上一個場景」再試退回的目標', OPTS, async () => {
  const { w, error } = await bothFail();
  w.backend.beforeWrite = null;
  const mounts = w.stats.town.mounts;
  await error.actions[2][1]();
  assert.equal(w.stats.town.mounts, mounts + 1);
  assert.equal(w.where(), '80/town');
});

test('沒有退回的目標（要去的就是上一個成功的場景）：只有兩顆按鈕，指向它自己', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.town.failMount = true;
  assert.equal(await w.controller.travel(80, 'town'), false);
  const error = w.ui.errors.at(-1);
  assert.deepEqual(error.actions.map((a) => a[0]), ['重試', '開原本的單層網址']);
  error.actions[1][1]();
  assert.deepEqual(w.env.opened, ['legacy/80']);
});

// ── ui.splash 只在掛載期間有效 ──

test('ui.splash：掛載中呼叫有效；掛載完成之後呼叫不蓋過場畫面，記警告，同一次掛載只記一次', OPTS, async () => {
  const w = serviceWorld();
  w.ui.splashTexts = [];
  w.ui.splash = function splash(text) { this.splashShown = true; this.splashTexts.push(text); };
  const probe = w.capture('s', async (services) => { services.ui.splash('載入子區…'); });
  await w.controller.travel(80, 's');
  assert.ok(w.ui.splashTexts.includes('載入子區…'), '掛載中的呼叫有效');
  assert.equal(w.ui.splashShown, false, '進場後過場畫面已收起');
  const before = w.ui.splashTexts.length;
  probe.services.ui.splash('進場後又蓋上');
  probe.services.ui.splash('再蓋一次');
  assert.equal(w.ui.splashTexts.length, before, '不做事');
  assert.equal(w.ui.splashShown, false);
  assert.equal(w.warnings.filter((m) => m.includes('splash')).length, 1);
});

test('ui.splash：另一次掛載有自己的警告次數', OPTS, async () => {
  const w = serviceWorld();
  const a = w.capture('a');
  const b = w.capture('b');
  await w.controller.travel(80, 'a');
  a.services.ui.splash('x');
  await w.controller.travel(80, 'b');
  b.services.ui.splash('y');
  b.services.ui.splash('z');
  assert.equal(w.warnings.filter((m) => m.includes('splash')).length, 2);
});

// ── 寫安全點是不能回頭的點 ──

const savedScene = (w) => resumeOf(w.backend.doc)?.scene;

// A 已進場；B（arena）掛載完、寫安全點卡住；這時又要去 C（dock），C 在等 B 的結果
async function overlapAtCommit(w, beforeC) {
  await w.controller.travel(80, 'town');
  const commit = gate();
  w.backend.beforeWrite = async (next) => { if (sceneInDoc(next) === 'arena') await commit.pass(); };
  const b = w.controller.travel(80, 'arena');
  await commit.entered;
  beforeC?.();
  const c = w.controller.travel(80, 'dock');
  await flush();
  return { b, c, commit };
}

// 每一種情況都要成立的事：畫面上只有一個容器、B 沒有拿到過焦點和輸入
const sceneOwners = (w) => w.ui.order.filter((x) => x === 'owner:scene').length;

test('C 在等 B 寫安全點的結果，沒有先拆 B；B 寫成功就正式進場，再換 C', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await overlapAtCommit(w);
  assert.equal(w.stats.arena.unmounts, 0, 'B 還沒被拆');
  assert.equal(w.stats.dock.mounts, 0, 'C 還沒開始掛載');
  commit.open();
  assert.equal(await b, true);
  assert.equal(await c, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.lastGood(), '80/dock');
  assert.equal(savedScene(w), 'dock');
  assert.deepEqual(w.env.urls, ['80/town', '80/arena', '80/dock']);
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(sceneOwners(w), 2, '操作只交給過 A 和 C');
  assert.equal(w.liveSlots(), 1);
  assert.equal(w.ui.errors.length, 0);
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'ok' });
});

test('B 寫成功之後 C 只供檢視：畫面是 C，lastGood 和存檔都是 B', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await overlapAtCommit(w, () => { w.stats.dock.status = 'view-only'; });
  commit.open();
  assert.equal(await b, true);
  assert.equal(await c, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(savedScene(w), 'arena');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(sceneOwners(w), 2);
  assert.equal(w.liveSlots(), 1);
});

test('B 寫成功之後 C 掛載失敗：回到 B，lastGood 和存檔都是 B', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await overlapAtCommit(w, () => { w.stats.dock.failMount = true; });
  commit.open();
  assert.equal(await b, true);
  assert.equal(await c, false);
  assert.equal(w.where(), '80/arena');
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(savedScene(w), 'arena');
  assert.equal(w.stats.arena.mounts, 2, '回退重新掛一次');
  assert.equal(w.stats.arena.focuses, 1, '只有回退後的 B 拿到焦點');
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.liveSlots(), 1);
});

test('C 失敗、回 B 也失敗：錯誤畫面有按鈕，lastGood 和存檔仍是 B', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await overlapAtCommit(w, () => {
    w.stats.dock.failMount = true;
    w.stats.arena.failMount = true; // B 第一次已經掛好，回退那次才會失敗
  });
  commit.open();
  assert.equal(await b, true);
  assert.equal(await c, false);
  assert.equal(w.where(), null);
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(savedScene(w), 'arena');
  assert.equal(w.ui.errors.length, 1);
  assert.ok(w.ui.errors[0].actions.length >= 2);
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.liveSlots(), 0);
});

test('B 還在掛載（沒開始寫）就被 C 取代，C 只供檢視：lastGood 和存檔都還是 A', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.mountGate = gate();
  const b = w.controller.travel(80, 'arena');
  await w.stats.arena.mountGate.entered;
  w.stats.dock.status = 'view-only';
  assert.equal(await w.controller.travel(80, 'dock'), true);
  w.stats.arena.mountGate.open();
  assert.equal(await b, false);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.lastGood(), '80/town');
  assert.equal(savedScene(w), 'town');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.stats.arena.slot.removed, true);
  assert.equal(w.liveSlots(), 1);
});

test('B 寫入失敗時被 C 取代，C 只供檢視：不回退、不顯示錯誤，lastGood 和存檔都還是 A', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  const commit = gate();
  w.backend.beforeWrite = async (next) => {
    if (sceneInDoc(next) !== 'arena') return;
    await commit.pass();
    throw new Error('寫入失敗');
  };
  const b = w.controller.travel(80, 'arena');
  await commit.entered;
  w.stats.dock.status = 'view-only';
  const c = w.controller.travel(80, 'dock');
  await flush();
  commit.open();
  assert.equal(await b, false);
  assert.equal(await c, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.lastGood(), '80/town');
  assert.equal(savedScene(w), 'town');
  assert.equal(w.ui.errors.length, 0);
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(sceneOwners(w), 2, '操作只交給過 A 和 C，B 沒有');
  assert.equal(w.liveSlots(), 1);
});

test('存檔後端很慢：C 一直等到 B 的寫入有結果，結果和 B 寫得快時一樣', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await overlapAtCommit(w, () => { w.stats.dock.status = 'view-only'; });
  for (let i = 0; i < 50; i += 1) await flush();
  assert.equal(w.stats.arena.unmounts, 0);
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(savedScene(w), 'town', '寫入還沒完成');
  commit.open();
  assert.equal(await b, true);
  assert.equal(await c, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.lastGood(), '80/arena');
  assert.equal(savedScene(w), 'arena');
  assert.equal(w.stats.arena.focuses, 0);
});

test('C 等 B 的時候又來了 D：只有最新的繼續，C 回被取代，C 沒有掛載', OPTS, async () => {
  const w = makeWorld();
  const { b, c, commit } = await overlapAtCommit(w);
  const d = w.controller.travel(80, 'town');
  await flush();
  commit.open();
  assert.equal(await b, true);
  assert.equal(await c, false);
  assert.equal(await d, true);
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(w.where(), '80/town');
  assert.equal(w.lastGood(), '80/town');
  assert.equal(savedScene(w), 'town');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.stats.arena.unmounts, 1);
  assert.equal(w.liveSlots(), 1);
  assert.deepEqual(w.controller.lastTravel, { to: '80/town', status: 'ok' });
});

test('B 掛載時送出 flag.set：正式進場之前不寫入，存檔訂閱者沒有收到通知，換層照常完成', OPTS, async () => {
  const w = serviceWorld();
  let result;
  w.capture('b', async (services) => { result = await services.save.request('flag.set', { name: 'seen', value: true }); });
  await w.controller.travel(80, 'town');
  const notified = [];
  w.save.onChange((e) => notified.push(e.name));
  assert.equal(await w.controller.travel(80, 'b'), true);
  assert.equal(result.status, 'rejected');
  assert.equal(result.detail, 'not-committed');
  assert.deepEqual(notified, []);
  assert.equal(w.where(), '80/b');
  assert.equal(w.lastGood(), '80/b');
  assert.equal(savedScene(w), 'b');
  assert.equal(w.backend.doc.world_flags?.flag_f080_seen, undefined);
  assert.equal(w.liveSlots(), 1);
});

// ── 離場之後排好的換層不會發動 ──

const settle = () => new Promise((r) => setTimeout(r, 15)); // services.travel.request 用計時器，等它過去

test('掛載途中呼叫 travel.request，之後 mount 丟錯：回到上一個場景後不會又被送走，只記一筆警告', OPTS, async () => {
  const w = serviceWorld();
  const accepted = [];
  w.capture('b', async (services) => {
    accepted.push(services.travel.request(80, 'dock'), services.travel.request(80, 'dock'));
    throw new Error('掛載失敗');
  });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), false);
  assert.deepEqual(accepted, [true, false], '同一次掛載已經有一個請求，後面的不受理');
  await settle();
  assert.equal(w.stats.dock.mounts, 0, '排好的換層不能發動');
  assert.equal(w.where(), '80/town');
  assert.equal(w.warnings.filter((m) => m.includes('travel')).length, 1, '同一次掛載只記一次');
});

test('卸載途中（收到取消訊號之後）呼叫 travel.request 回 false；完全卸載後也回 false', OPTS, async () => {
  const w = serviceWorld();
  let during;
  const probe = w.capture('b', async (services, context) => ({
    unmount() { during = services.travel.request(80, 'dock'); return context.scope.close(); },
  }));
  await w.controller.travel(80, 'b');
  await w.controller.travel(80, 'town');
  assert.equal(during, false);
  assert.equal(probe.services.travel.request(80, 'dock'), false);
  await settle();
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(w.where(), '80/town');
});

test('場景在場時呼叫 travel.request：照常換層', OPTS, async () => {
  const w = serviceWorld();
  const probe = w.capture('b');
  await w.controller.travel(80, 'b');
  assert.equal(probe.services.travel.request(80, 'dock'), true);
  await settle();
  assert.equal(w.where(), '80/dock');
  assert.deepEqual(w.warnings.filter((m) => m.includes('travel')), []);
});

// ── 錯誤轉不成文字也不能卡住 ──

const weirdErrors = {
  '沒有原型的物件': () => Object.create(null),
  'null': () => null,
  'undefined': () => undefined,
  'message 的 getter 會丟錯': () => ({ get message() { throw new Error('getter 壞了'); } }),
  '一般 Error': () => new Error('一般錯誤'),
};

function addScene(w, id, mount) {
  w.FLOORS[80].scenes[id] = { title: id, safe_point: id, load: async () => ({ mount }) };
}

for (const [label, make] of Object.entries(weirdErrors)) {
  test(`mount 丟出「${label}」，有上一個場景：travel 不拒絕，記 mount-failed，回到上一個場景，之後的換層正常`, OPTS, async () => {
    const w = makeWorld();
    addScene(w, 'weird', async () => { throw make(); });
    await w.controller.travel(80, 'town');
    const result = await w.controller.travel(80, 'weird');
    assert.equal(result, false);
    assert.equal(w.controller.lastTravel.status, 'mount-failed');
    assert.equal(typeof w.controller.lastTravel.reason, 'string');
    assert.ok(w.controller.lastTravel.reason.length > 0);
    assert.equal(w.where(), '80/town');
    assert.equal(w.ui.errors.length, 0);
    assert.equal(await w.controller.travel(80, 'dock'), true);
    assert.equal(w.where(), '80/dock');
  });

  test(`mount 丟出「${label}」，目的地和上一站都失敗：顯示有按鈕的錯誤畫面`, OPTS, async () => {
    const w = makeWorld();
    addScene(w, 'weird', async () => { throw make(); });
    await w.controller.travel(80, 'town');
    w.stats.town.failMount = true;
    assert.equal(await w.controller.travel(80, 'weird'), false);
    assert.equal(w.ui.errors.length, 1);
    assert.ok(w.ui.errors[0].actions.length >= 2);
    assert.equal(typeof w.ui.errors[0].text, 'string');
    w.stats.town.failMount = false;
    assert.equal(await w.controller.travel(80, 'dock'), true);
  });
}

test('轉不成文字的錯誤，說明文字用固定的一句', OPTS, async () => {
  const w = makeWorld();
  addScene(w, 'weird', async () => { throw Object.create(null); });
  await w.controller.travel(80, 'weird');
  assert.match(w.controller.lastTravel.reason, /沒有錯誤說明/);
  assert.match(w.ui.errors[0].text, /沒有錯誤說明/);
});

test('換層流程中間丟出預期外的錯誤（建立容器失敗）：travel 不拒絕，有 lastTravel，序號歸零，能回退就回退', OPTS, async () => {
  const w = makeWorld();
  const clock = fakeClock();
  w.env.sleep = clock.sleep;
  let beforeUnmounts = 0;
  w.stats.town.beforeUnmount = () => { beforeUnmounts += 1; };
  await w.controller.travel(80, 'town');
  const createSlot = w.env.createSlot;
  let failures = 1;
  w.env.createSlot = () => { if (failures-- > 0) throw new Error('建立容器失敗'); return createSlot(); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(w.controller.lastTravel.status, 'mount-failed');
  assert.match(w.controller.lastTravel.reason, /建立容器失敗/);
  assert.equal(w.where(), '80/town', '回退');
  // 序號歸零：下一次換層是一般換層，舊場景有收尾
  beforeUnmounts = 0;
  const next = w.controller.travel(80, 'dock');
  await flush();
  await clock.advance(10);
  assert.equal(await next, true);
  assert.equal(beforeUnmounts, 1);
});

test('預期外的錯誤而且不能回退：顯示有按鈕的錯誤畫面', OPTS, async () => {
  const w = makeWorld();
  w.env.createSlot = () => { throw new Error('建立容器失敗'); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(w.controller.lastTravel.status, 'mount-failed');
  assert.equal(w.ui.errors.length, 1);
  assert.ok(w.ui.errors[0].actions.length >= 2);
});

// ── mount 回傳不合格的東西 ──

const badMounts = {
  'undefined': [() => undefined, /回傳/],
  'null': [() => null, /回傳/],
  '空物件': [() => ({}), /unmount/],
  '字串': [() => 'ok', /回傳/],
  'unmount 不是函式': [() => ({ unmount: 'x' }), /unmount/],
};

for (const [label, [make, pattern]] of Object.entries(badMounts)) {
  test(`mount 回傳${label}：當成掛載失敗，不寫安全點、不動 lastGood，說明少了什麼`, OPTS, async () => {
    const w = makeWorld();
    addScene(w, 'bad', async () => make());
    await w.controller.travel(80, 'town');
    let writes = 0;
    w.backend.beforeWrite = () => { writes += 1; };
    assert.equal(await w.controller.travel(80, 'bad'), false);
    assert.equal(w.controller.lastTravel.status, 'mount-failed');
    assert.match(w.controller.lastTravel.reason, pattern);
    assert.equal(w.lastGood(), '80/town');
    assert.equal(w.where(), '80/town', '回退到 A');
    assert.equal(writes, 1, '只有回退那一次寫入，壞掉的那個沒寫');
    assert.equal(savedScene(w), 'town');
    assert.equal(w.liveSlots(), 1);
  });
}

test('有 unmount 函式但 status 不合格：先呼叫它的 unmount 再當失敗', OPTS, async () => {
  const w = makeWorld();
  let unmounted = 0;
  addScene(w, 'bad', async (slot, services, context) => ({ status: 'failed', unmount() { unmounted += 1; return context.scope.close(); } }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(unmounted, 1);
  assert.match(w.controller.lastTravel.reason, /status/);
  assert.equal(w.lastGood(), '80/town');
  assert.equal(w.liveSlots(), 1);
});

test('沒有目前場景時 mount 回傳不合格：錯誤畫面，不寫安全點', OPTS, async () => {
  const w = makeWorld();
  addScene(w, 'bad', async () => undefined);
  let writes = 0;
  w.backend.beforeWrite = () => { writes += 1; };
  assert.equal(await w.controller.travel(80, 'bad'), false);
  assert.equal(writes, 0);
  assert.equal(w.lastGood(), null);
  assert.equal(w.ui.errors.length, 1);
  assert.equal(w.where(), null);
});

test('合格的照常進場：沒寫 status、ready、view-only，不要求有畫布', OPTS, async () => {
  const w = makeWorld();
  addScene(w, 'plain', async () => ({ unmount() {} }));
  addScene(w, 'ready', async () => ({ unmount() {}, status: 'ready' }));
  addScene(w, 'view', async () => ({ unmount() {}, status: 'view-only' }));
  assert.equal(await w.controller.travel(80, 'plain'), true);
  assert.equal(w.lastGood(), '80/plain');
  assert.equal(await w.controller.travel(80, 'ready'), true);
  assert.equal(w.lastGood(), '80/ready');
  assert.equal(await w.controller.travel(80, 'view'), true);
  assert.equal(w.lastGood(), '80/ready', 'view-only 不動 lastGood');
  assert.equal(w.where(), '80/view');
});

// ── 交給樓層的 session 是唯讀的 ──

test('樓層拿到的 session 讀得到最新的 playerId，寫了沒有作用，也不是主程式自己的物件', OPTS, async () => {
  const session = { playerId: 'p1' };
  const w = serviceWorld({ session });
  const probe = w.capture('b');
  await w.controller.travel(80, 'b');
  const mine = probe.services.session;
  assert.notEqual(mine, session);
  assert.equal(mine.playerId, 'p1');
  assert.throws(() => { mine.playerId = 'hack'; }, TypeError);
  assert.throws(() => { mine.extra = 1; }, TypeError);
  assert.throws(() => { delete mine.playerId; }, TypeError);
  assert.equal(session.playerId, 'p1');
  session.playerId = 'p2';
  assert.equal(mine.playerId, 'p2', '主程式改了，樓層讀得到最新的');
  assert.equal(Object.isFrozen(mine), true);
});

// ── 觸控介面有沒有建好：交給樓層，跟著那一次掛載失效 ──

// 假的觸控介面狀態：和主程式輸入服務的 touchHud 一樣有 present 和 onChange
function fakeTouchHud() {
  const hud = {
    present: false, subs: new Set(), offs: 0,
    onChange(fn) { hud.subs.add(fn); return () => { hud.offs++; hud.subs.delete(fn); }; },
    set(value) { hud.present = value; for (const fn of [...hud.subs]) fn({ present: value }); },
  };
  return hud;
}

function touchWorld() {
  const w = serviceWorld();
  w.hud = fakeTouchHud();
  w.svc.input.touchHud = w.hud;
  return w;
}

test('touchHud：present 跟著輸入服務變，onChange 收得到', OPTS, async () => {
  const w = touchWorld();
  const seen = [];
  const probe = w.capture('s', async (services) => { services.input.touchHud.onChange((e) => seen.push(e.present)); });
  await w.controller.travel(80, 's');
  assert.equal(probe.services.input.touchHud.present, false);
  w.hud.set(true);
  assert.equal(probe.services.input.touchHud.present, true);
  w.hud.set(false);
  assert.deepEqual(seen, [true, false]);
});

test('touchHud：卸載後 present 是 false、不再收到通知，解除函式只被呼叫一次（樓層沒解除、自己又解除都一樣）', OPTS, async () => {
  const w = touchWorld();
  const seen = [];
  let off;
  const probe = w.capture('s', async (services) => { off = services.input.touchHud.onChange((e) => seen.push(e.present)); });
  await w.controller.travel(80, 's');
  w.hud.set(true);
  await w.controller.travel(80, 'town');
  assert.equal(w.hud.subs.size, 0);
  assert.equal(w.hud.offs, 1);
  assert.equal(probe.services.input.touchHud.present, false, '卸載後就算輸入服務說有，也回 false');
  w.hud.set(false);
  w.hud.set(true);
  assert.deepEqual(seen, [true]);
  assert.doesNotThrow(() => { off(); off(); });
  assert.equal(w.hud.offs, 1, '再解除也不會重複');
});

test('touchHud：失效之後才訂閱：不訂、回空的解除函式', OPTS, async () => {
  const w = touchWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  await w.controller.travel(80, 'town');
  const off = probe.services.input.touchHud.onChange(() => {});
  assert.equal(w.hud.subs.size, 0);
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); off(); });
});

test('touchHud：掛載失敗的那一次，已經訂的收乾淨，之後 present 是 false', OPTS, async () => {
  const w = touchWorld();
  const probe = w.capture('boom', async (services) => {
    services.input.touchHud.onChange(() => {});
    throw new Error('掛載失敗');
  });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'boom');
  assert.equal(w.hud.subs.size, 0);
  w.hud.set(true);
  assert.equal(probe.services.input.touchHud.present, false);
});

test('touchHud：被取代的那一次（掛載途中來了新請求）不留訂閱，present 是 false', OPTS, async () => {
  const w = touchWorld();
  const gateB = gate();
  const gateC = gate();
  const probeB = w.capture('b', async (services) => {
    services.input.touchHud.onChange(() => {});
    await gateB.pass();
    services.input.touchHud.onChange(() => {}); // 被取代之後才訂的
  });
  w.capture('c', async () => { await gateC.pass(); });
  await w.controller.travel(80, 'town');
  const toB = w.controller.travel(80, 'b');
  await gateB.entered;
  const toC = w.controller.travel(80, 'c');
  await gateC.entered;
  gateB.open();
  await flush();
  assert.equal(w.hud.subs.size, 0, 'B 的訂閱都要收掉');
  w.hud.set(true);
  assert.equal(probeB.services.input.touchHud.present, false);
  gateC.open();
  assert.equal(await toC, true);
  assert.equal(await toB, false);
});

test('touchHud：輸入服務沒有 touchHud（舊的或測試用的）：present 是 false，onChange 不出錯、回空的解除函式', OPTS, async () => {
  const w = serviceWorld(); // fakeInput 沒有 touchHud
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  const { touchHud } = probe.services.input;
  assert.equal(touchHud.present, false);
  let off;
  assert.doesNotThrow(() => { off = touchHud.onChange(() => {}); });
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); off(); });
});

test('touchHud：onChange 傳的不是函式：不訂閱、不出錯', OPTS, async () => {
  const w = touchWorld();
  const probe = w.capture('s');
  await w.controller.travel(80, 's');
  assert.doesNotThrow(() => probe.services.input.touchHud.onChange(null));
  assert.equal(w.hud.subs.size, 0);
});

// ── 場景已經正式進場之後的步驟出錯：current 不能指著已經拆掉的場景 ──

test('進場之後的步驟丟錯：失敗收尾拆掉場景，current 也跟著清掉；下一次換層正常', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  const info = w.log.info;
  w.log.info = (...args) => { if (String(args[0]).includes('進入')) throw new Error('記錄壞了'); info.apply(w.log, args); };
  assert.equal(await w.controller.travel(80, 'arena'), false);
  assert.equal(w.stats.arena.unmounts, 1, '失敗收尾把進了場的 arena 拆掉');
  assert.equal(w.controller.current, null, 'current 不能指著已經拆掉的場景');
  w.log.info = info;
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.stats.arena.unmounts, 1, '不會再拆一次已經拆掉的');
  assert.equal(w.input.owner, 'scene');
});

test('進場之後的步驟丟錯：被拆掉的不是 current 時（掛載中的新請求）不動 current', OPTS, async () => {
  const w = makeWorld();
  await w.controller.travel(80, 'town');
  w.stats.arena.failMount = true;
  await w.controller.travel(80, 'arena');
  assert.equal(w.where(), '80/town', '掛載失敗回到原本的場景，current 還是 town');
});

// ── 失敗的場景要先撤權、再卸載 ──

const wait200 = () => new Promise((r) => setTimeout(r, 200));

// 卸載時盡量去用手上的服務的場景：記下取消訊號的狀態，呼叫換層、寫檔、提示、每幀、輸入、設定
function unmountProbe(w, id, extra = {}) {
  const probe = { unmounts: 0 };
  w.capture(id, async (services, context) => ({
    ...extra,
    async unmount() {
      probe.unmounts += 1;
      probe.aborted = context.signal.aborted;
      probe.travel = services.travel.request(80, 'trap');
      probe.save = await services.save.request('flag.set', { name: 'cancelled', value: true });
      services.ui.toast('不該出現');
      services.frame.onFrame(() => {});
      services.input.bindCanvas({ name: id }, {});
      services.settings.onChange(() => {});
      return context.scope.close();
    },
  }));
  return probe;
}

// 每一條路都要成立：卸載那一刻訊號已中止、授權已撤銷；之後什麼都沒發生
async function assertRevokedBeforeUnmount(w, probe, trap, { stayAt, saved }) {
  await wait200();
  assert.equal(probe.unmounts, 1, 'unmount 剛好一次');
  assert.equal(probe.aborted, true, '卸載時取消訊號已中止');
  assert.equal(probe.travel, false, '換層回 false');
  assert.equal(probe.save.status, 'revoked', '寫檔回 revoked');
  assert.equal(w.ui.toasts.includes('不該出現'), false, '沒有提示');
  assert.equal(w.svc.frame.subs.size, 0, '沒有新增每幀訂閱');
  assert.equal(w.svc.settings.subs.size, 0, '沒有新增設定訂閱');
  assert.equal(w.svc.input.bindCalls, 0, '沒有綁輸入');
  assert.equal(trap.services, null, '排好的換層沒有發動');
  assert.equal(w.where(), stayAt);
  assert.equal(savedScene(w), saved);
  assert.equal(w.backend.doc.world_flags.flag_f080_cancelled, undefined, '沒有寫進存檔');
}

test('mount 回傳不合格（status 不是 ready 或 view-only）：卸載時已經撤權，只卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const trap = w.capture('trap');
  const probe = unmountProbe(w, 'bad', { status: 'failed' });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  await assertRevokedBeforeUnmount(w, probe, trap, { stayAt: '80/town', saved: 'town' });
});

test('寫安全點失敗：卸載時已經撤權，只卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const trap = w.capture('trap');
  const probe = unmountProbe(w, 'b');
  await w.controller.travel(80, 'town');
  failFor(w.backend, 'b');
  assert.equal(await w.controller.travel(80, 'b'), false);
  await assertRevokedBeforeUnmount(w, probe, trap, { stayAt: '80/town', saved: 'town' });
});

test('提交丟出例外：卸載時已經撤權，只卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const trap = w.capture('trap');
  const probe = unmountProbe(w, 'b');
  await w.controller.travel(80, 'town');
  const commit = w.save.commitTravel.bind(w.save);
  let first = true;
  w.save.commitTravel = (...args) => { if (first) { first = false; return Promise.reject(new Error('提交壞了')); } return commit(...args); };
  assert.equal(await w.controller.travel(80, 'b'), false);
  await assertRevokedBeforeUnmount(w, probe, trap, { stayAt: '80/town', saved: 'town' });
});

test('掛載途中被取代、晚回來的場景：卸載時已經撤權，只卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const trap = w.capture('trap');
  const gateB = gate();
  const probe = unmountProbe(w, 'b');
  const inner = w.FLOORS[80].scenes.b.load;
  w.FLOORS[80].scenes.b.load = async () => {
    const mod = await inner();
    return { mount: async (...args) => { const instance = await mod.mount(...args); await gateB.pass(); return instance; } };
  };
  await w.controller.travel(80, 'town');
  const toB = w.controller.travel(80, 'b');
  await gateB.entered;
  w.stats.dock.status = 'view-only';
  assert.equal(await w.controller.travel(80, 'dock'), true);
  gateB.open();
  assert.equal(await toB, false);
  await assertRevokedBeforeUnmount(w, probe, trap, { stayAt: '80/dock', saved: 'town' });
});

test('正常離場：卸載時已經撤權，只卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const trap = w.capture('trap');
  const probe = unmountProbe(w, 'b');
  await w.controller.travel(80, 'b');
  assert.equal(await w.controller.travel(80, 'dock'), true);
  await assertRevokedBeforeUnmount(w, probe, trap, { stayAt: '80/dock', saved: 'dock' });
});

test('寫安全點時被接手：被接手的場景卸載時已經撤權，只卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const trap = w.capture('trap');
  const probe = unmountProbe(w, 'b');
  await w.controller.travel(80, 'town');
  const commit = gate();
  w.backend.beforeWrite = async (next) => { if (sceneInDoc(next) === 'b') await commit.pass(); };
  const toB = w.controller.travel(80, 'b');
  await commit.entered;
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  commit.open();
  assert.equal(await toB, true);
  assert.equal(await toDock, true);
  await assertRevokedBeforeUnmount(w, probe, trap, { stayAt: '80/dock', saved: 'dock' });
});

// ── 換層入口收到怪參數也不能讓 Promise 被拒絕 ──

const weirdArgs = {
  '沒有原型的物件': () => Object.create(null),
  'Symbol': () => Symbol('id'),
  'toString 會丟錯的物件': () => ({ toString() { throw new Error('toString 壞了'); } }),
  '函式': () => () => 1,
  'NaN': () => NaN,
  '非常長的字串': () => 'x'.repeat(100000),
};

for (const [label, make] of Object.entries(weirdArgs)) {
  for (const position of ['樓層', '場景']) {
    test(`${position}參數是${label}：回 false，記「沒有這個目的地」，不丟錯，目前場景和操作權不變`, OPTS, async () => {
      const w = makeWorld();
      await w.controller.travel(80, 'town');
      const toasts = w.ui.toasts.length;
      const result = await (position === '樓層' ? w.controller.travel(make(), 'town') : w.controller.travel(80, make()));
      assert.equal(result, false);
      assert.equal(w.controller.lastTravel.status, 'unknown-destination');
      assert.equal(typeof w.controller.lastTravel.to, 'string');
      assert.ok(w.controller.lastTravel.to.length < 200, '紀錄裡的文字不能跟著參數無限長');
      assert.doesNotThrow(() => JSON.stringify(w.controller.lastTravel));
      assert.equal(w.ui.toasts.length, toasts + 1);
      assert.equal(w.ui.toasts.at(-1), '這個目的地還沒登錄');
      assert.equal(w.where(), '80/town');
      assert.equal(w.input.owner, 'scene');
      assert.equal(w.liveSlots(), 1);
    });
  }
}

test('登錄表對這些參數也不丟錯，一律回 null；字串 080 仍然對得上', OPTS, async () => {
  for (const make of Object.values(weirdArgs)) {
    assert.doesNotThrow(() => resolveRegistered(80, make()));
    assert.equal(resolveRegistered(80, make()), null);
    assert.doesNotThrow(() => resolveRegistered(make(), 'yard'));
    assert.equal(resolveRegistered(make(), 'yard'), null);
  }
  assert.equal(resolveRegistered('080', 'yard')?.floor, 80);
});

// ── 場景回傳的物件只在回傳那一刻讀一次；失敗一律先撤權、再中止、再卸載 ──

// 屬性是 getter 的物件：每讀一次記一筆，值由 fns[名稱](第幾次讀) 決定
function getterObject(fns) {
  const reads = {};
  const obj = {};
  for (const [name, fn] of Object.entries(fns)) {
    Object.defineProperty(obj, name, {
      enumerable: true,
      configurable: true,
      get() { reads[name] = (reads[name] ?? 0) + 1; return fn(reads[name]); },
    });
  }
  return { obj, reads };
}

// 登記一個場景，mount 回傳 getter 物件。預設 unmount 讀幾次都是同一個函式；make 傳回的屬性會蓋過它
function hostileScene(w, id, make = () => ({})) {
  const probe = { unmounts: 0, thisOk: null, reads: {}, obj: null, services: null, context: null };
  addScene(w, id, async (slot, services, context) => {
    probe.services = services;
    probe.context = context;
    const unmount = async function unmount() {
      probe.unmounts += 1;
      probe.thisOk = this === probe.obj;
      return context.scope.close();
    };
    const { obj, reads } = getterObject({ unmount: () => unmount, ...make({ unmount, services, context, probe }) });
    probe.obj = obj;
    probe.reads = reads;
    return obj;
  });
  return probe;
}

test('status 第一次讀是 view-only、第二次讀是 ready：只讀一次，當成只供檢視，不寫安全點', OPTS, async () => {
  const w = serviceWorld();
  const probe = hostileScene(w, 'b', () => ({ status: (n) => (n === 1 ? 'view-only' : 'ready') }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), true);
  assert.equal(probe.reads.status, 1, 'status 只讀一次');
  assert.equal(w.where(), '80/b');
  assert.equal(savedScene(w), 'town', '只供檢視：安全點不前進');
  assert.equal(w.controller.lastTravel.viewOnly, true);
});

test('讀 status 丟錯：掛載失敗，已經看得到的 unmount 被呼叫一次', OPTS, async () => {
  const w = serviceWorld();
  const probe = hostileScene(w, 'b', () => ({ status: () => { throw new Error('status 壞了'); } }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), false);
  assert.equal(probe.unmounts, 1, '卸載一次');
  assert.equal(w.controller.lastTravel.status, 'mount-failed');
  assert.ok(w.controller.lastTravel.reason.includes('status'), w.controller.lastTravel.reason);
  assert.equal(w.where(), '80/town');
  assert.equal(savedScene(w), 'town');
  assert.equal(w.liveSlots(), 1);
});

test('unmount 第一次讀是函式、第二次讀是 undefined：只讀一次，離場時真的卸載', OPTS, async () => {
  const w = serviceWorld();
  const probe = hostileScene(w, 'b', ({ unmount }) => ({ unmount: (n) => (n === 1 ? unmount : undefined) }));
  await w.controller.travel(80, 'b');
  assert.equal(w.where(), '80/b');
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.equal(probe.reads.unmount, 1, 'unmount 只讀一次');
  assert.equal(probe.unmounts, 1, '卸載一次');
});

test('讀 unmount 丟錯：沒有東西可以卸載，掛載失敗，回到上一個場景', OPTS, async () => {
  const w = serviceWorld();
  const probe = hostileScene(w, 'b', () => ({ unmount: () => { throw new Error('unmount 壞了'); } }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), false);
  assert.equal(probe.unmounts, 0);
  assert.equal(w.controller.lastTravel.status, 'mount-failed');
  assert.ok(w.controller.lastTravel.reason.includes('unmount'), w.controller.lastTravel.reason);
  assert.equal(w.where(), '80/town');
  assert.equal(w.liveSlots(), 1);
});

for (const name of ['beforeUnmount', 'focus', 'debug', 'kind']) {
  test(`讀 ${name} 丟錯：照常進場，記一次警告，當成沒有提供；之後換層正常`, OPTS, async () => {
    const w = serviceWorld();
    const probe = hostileScene(w, 'b', () => ({ [name]: () => { throw new Error(`${name} 壞了`); } }));
    await w.controller.travel(80, 'town');
    assert.equal(await w.controller.travel(80, 'b'), true);
    assert.equal(w.where(), '80/b');
    assert.equal(savedScene(w), 'b');
    assert.equal(w.controller.current.instance[name], undefined, '主程式手上的那份沒有這一項');
    assert.equal(await w.controller.travel(80, 'dock'), true);
    assert.equal(w.where(), '80/dock');
    assert.equal(probe.reads[name], 1, '只讀一次');
    assert.equal(probe.unmounts, 1);
    const mine = w.warnings.filter((m) => m.includes(name) && m.includes('讀取出錯'));
    assert.equal(mine.length, 1, `警告 ${JSON.stringify(w.warnings)}`);
  });
}

test('選用的四項、status 和 unmount 都只讀一次，用的是同一份；呼叫時 this 是樓層原本的物件', OPTS, async () => {
  const w = serviceWorld();
  w.env.sleep = never; // 離場前有收尾時會用到計時，這裡永遠不逾時
  const seen = { before: 0, focus: 0, debug: 0, thisOk: [] };
  const probe = hostileScene(w, 'b', () => ({
    status: () => 'ready',
    kind: () => 'legacy-frame',
    beforeUnmount: () => function beforeUnmount() { seen.before += 1; seen.thisOk.push(this === probe.obj); },
    focus: () => function focus() { seen.focus += 1; seen.thisOk.push(this === probe.obj); },
    debug: () => function debug() { seen.debug += 1; seen.thisOk.push(this === probe.obj); return { marker: 'b' }; },
  }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), true);
  assert.equal(w.controller.current.instance.kind, 'legacy-frame');
  assert.equal(w.controller.current.instance.kind, 'legacy-frame');
  assert.equal(await w.controller.travel(80, 'dock'), true);
  assert.deepEqual(probe.reads, { unmount: 1, status: 1, kind: 1, beforeUnmount: 1, focus: 1, debug: 1 });
  assert.equal(probe.thisOk === null, false);
  assert.equal(seen.before, 1);
  assert.equal(seen.focus, 1);
  assert.equal(seen.debug, 1);
  assert.equal(probe.unmounts, 1);
  assert.equal(probe.thisOk, true, 'unmount 的 this 是原本的物件');
  assert.deepEqual(seen.thisOk, [true, true, true]);
  assert.equal(w.controller.lastUnmount.marker, 'b');
  assert.equal(w.warnings.some((m) => m.includes('讀取出錯')), false);
});

test('不是函式的選用項當成沒有提供；kind 不是字串也一樣', OPTS, async () => {
  const w = serviceWorld();
  hostileScene(w, 'b', () => ({ beforeUnmount: () => 1, focus: () => 'x', debug: () => ({}), kind: () => 5 }));
  await w.controller.travel(80, 'b');
  const mine = w.controller.current.instance;
  assert.equal(mine.beforeUnmount, undefined);
  assert.equal(mine.focus, undefined);
  assert.equal(mine.debug, undefined);
  assert.equal(mine.kind, undefined);
  assert.equal(await w.controller.travel(80, 'dock'), true);
});

test('讀 status 的時候場景同步叫了下一趟換層：這一趟被取代，卸載一次，不寫安全點', OPTS, async () => {
  const w = serviceWorld();
  let nested = null;
  const probe = hostileScene(w, 'b', () => ({
    status: (n) => { if (n === 1) nested = w.controller.travel(80, 'dock'); return 'ready'; },
  }));
  await w.controller.travel(80, 'town');
  const toB = w.controller.travel(80, 'b');
  assert.equal(await toB, false, '被取代的這一趟不能回 true');
  assert.equal(await nested, true);
  assert.equal(probe.unmounts, 1, '卸載剛好一次');
  assert.equal(w.where(), '80/dock');
  assert.equal(savedScene(w), 'dock');
  assert.equal(w.liveSlots(), 1);
  assert.equal(w.controller.lastTravel.status, 'ok');
  assert.equal(w.controller.lastTravel.to, '80/dock');
});

// 讀屬性的時候場景同步叫了下一趟換層，下一趟的目的地失敗：這一趟被取代、沒有寫安全點，失敗之後回到更早的場景，不會循環
// d 的失敗點：load() 丟錯、mount() 丟錯、提交失敗
for (const [label, setup] of Object.entries({
  'load() 丟錯': (w, attempts) => { w.FLOORS[80].scenes.d = { title: 'd', safe_point: 'd', load: async () => { attempts.n += 1; throw new Error('d 載入壞了'); } }; },
  'mount() 丟錯': (w, attempts) => { addScene(w, 'd', async () => { attempts.n += 1; throw new Error('d 掛載壞了'); }); },
  '提交失敗': (w, attempts) => {
    addScene(w, 'd', async (_slot, _services, context) => { attempts.n += 1; return { focus() {}, unmount: () => context.scope.close() }; });
    failFor(w.backend, 'd');
  },
})) {
  test(`讀 status 的時候場景同步叫去會失敗的目的地（${label}）：這一趟被取代，沒有寫安全點，目的地只試一次，回到更早的場景並有操作權`, OPTS, async () => {
    const w = serviceWorld();
    const attempts = { n: 0 };
    const written = [];
    const failing = w.backend.beforeWrite;
    setup(w, attempts);
    const fail = w.backend.beforeWrite ?? failing;
    w.backend.beforeWrite = (next) => { written.push(sceneInDoc(next)); return fail?.(next); };
    let nested = null;
    // 只叫一次：之後重新掛載的 b 不再叫，測試才收得了尾
    const probe = hostileScene(w, 'b', () => ({
      status: (n) => { if (n === 1 && !nested) nested = w.controller.travel(80, 'd'); return 'ready'; },
    }));
    await w.controller.travel(80, 'town');
    assert.equal(await w.controller.travel(80, 'b'), false, '被取代的這一趟回 false');
    assert.equal(await nested, false, 'd 失敗');
    await flush();
    assert.equal(attempts.n, 1, 'd 只試一次');
    assert.equal(probe.unmounts, 1, 'b 卸載一次');
    assert.ok(!written.includes('b'), `b 沒有寫安全點：${written.join('、')}`);
    assert.equal(w.where(), '80/town');
    assert.equal(w.svc.input.owner, 'scene', '回到更早的場景，操作權在場景');
    assert.equal(w.env.urls.at(-1), '80/town');
    assert.equal(savedScene(w), 'town');
  });
}

test('讀 status 的時候場景同步叫了下一趟換層，這一趟是只供檢視的場景：被取代，不進場，下一趟接手', OPTS, async () => {
  const w = serviceWorld();
  let nested = null;
  const probe = hostileScene(w, 'b', () => ({
    status: (n) => { if (n === 1) nested = w.controller.travel(80, 'dock'); return 'view-only'; },
  }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'b'), false, '被取代的這一趟回 false');
  assert.equal(await nested, true);
  assert.equal(probe.unmounts, 1, '卸載剛好一次');
  assert.equal(w.where(), '80/dock');
  assert.equal(savedScene(w), 'dock');
});

// 取消訊號的監聽器裡立刻去寫檔：撤權要在送出取消訊號之前
for (const [label, setup] of Object.entries({
  'mount 丟錯': () => ({ mount: ({ listen }) => { listen(); throw new Error('掛載壞了'); } }),
  '回傳的 status 不合格': () => ({ mount: ({ listen, context }) => { listen(); return { status: 'failed', unmount: () => context.scope.close() }; } }),
  '寫安全點失敗': () => ({ mount: ({ listen, context }) => { listen(); return { unmount: () => context.scope.close() }; }, failCommit: true }),
})) {
  test(`${label}：取消訊號的監聽器裡寫檔拿到 revoked，payload 的 getter 沒有被讀`, OPTS, async () => {
    const w = serviceWorld();
    const out = { result: null, reads: 0, reason: undefined, sawAbort: false };
    const spec = setup();
    addScene(w, 'b', async (slot, services, context) => {
      const listen = () => context.signal.addEventListener('abort', () => {
        out.sawAbort = true;
        out.reason = context.signal.reason;
        out.result = services.save.request('flag.set', { get name() { out.reads += 1; return 'cancelled'; }, value: true });
      });
      return spec.mount({ listen, context });
    });
    await w.controller.travel(80, 'town');
    if (spec.failCommit) failFor(w.backend, 'b');
    assert.equal(await w.controller.travel(80, 'b'), false);
    assert.equal(out.sawAbort, true);
    assert.equal((await out.result).status, 'revoked');
    assert.equal(out.reads, 0, 'payload 的 getter 沒被讀');
    assert.equal(w.backend.doc.world_flags?.flag_f080_cancelled, undefined);
    assert.equal(w.where(), '80/town');
  });
}

test('掛載失敗時，取消訊號帶的原因是 mount 丟出的那個錯誤', OPTS, async () => {
  const w = serviceWorld();
  const boom = new Error('掛載壞了');
  let reason;
  addScene(w, 'b', async (slot, services, context) => { context.signal.addEventListener('abort', () => { reason = context.signal.reason; }); throw boom; });
  await w.controller.travel(80, 'town');
  await w.controller.travel(80, 'b');
  assert.equal(reason, boom);
});

// ── 一般的 status 和 view-only 照常處理 ──

test('一般的 status: failed 仍然是掛載失敗，回退到上一個安全點，卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const probe = unmountProbe(w, 'bad', { status: 'failed' });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'bad'), false);
  await wait200();
  assert.equal(probe.unmounts, 1);
  assert.equal(w.where(), '80/town');
  assert.equal(savedScene(w), 'town');
});

test('一般的 view-only 照常進場，不寫安全點', OPTS, async () => {
  const w = serviceWorld();
  w.capture('legacy', async () => ({ status: 'view-only' }));
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'legacy'), true);
  assert.equal(w.where(), '80/legacy');
  assert.equal(savedScene(w), 'town');
  assert.equal(w.lastGood(), '80/town');
});

test('連按三次，停在最後一個，前兩個各卸載一次', OPTS, async () => {
  const w = serviceWorld();
  const a = hostileScene(w, 'a');
  const b = hostileScene(w, 'b');
  const c = hostileScene(w, 'c');
  await w.controller.travel(80, 'town');
  const results = await Promise.all([w.controller.travel(80, 'a'), w.controller.travel(80, 'b'), w.controller.travel(80, 'c')]);
  assert.deepEqual(results, [false, false, true]);
  assert.equal(w.where(), '80/c');
  assert.equal(savedScene(w), 'c');
  assert.equal(a.unmounts <= 1 && b.unmounts <= 1 && c.unmounts === 0, true);
  assert.equal(w.liveSlots(), 1);
});

// ── 回傳「帶卸載方法的函式」：仍然是掛載失敗，但要把它的 unmount 呼叫一次 ──

// 回傳函式，身上有 unmount（getter，記錄讀了幾次）；場景一開始在 target 上掛了事件，unmount 會拿掉它
function functionScene(w, id, { unmountProp = 'getter' } = {}) {
  const probe = { reads: 0, unmounts: 0, thisOk: null, fn: null, hits: 0, target: new EventTarget() };
  addScene(w, id, async (slot, services, context) => {
    const handler = () => { probe.hits += 1; };
    probe.target.addEventListener('ping', handler);
    const fn = () => {};
    probe.fn = fn;
    const unmount = function unmount() {
      probe.unmounts += 1;
      probe.thisOk = this === fn;
      probe.target.removeEventListener('ping', handler);
      return context.scope.close();
    };
    if (unmountProp === 'getter') Object.defineProperty(fn, 'unmount', { get() { probe.reads += 1; return unmount; } });
    else if (unmountProp === 'throws') Object.defineProperty(fn, 'unmount', { get() { probe.reads += 1; throw new Error('unmount 壞了'); } });
    else if (unmountProp === 'not-function') fn.unmount = 5;
    return fn;
  });
  return probe;
}

test('mount 回傳帶 unmount 的函式：仍然掛載失敗，回到上一個場景；unmount 只讀一次、只執行一次，場景掛的事件收不到了', OPTS, async () => {
  const w = serviceWorld();
  const probe = functionScene(w, 'fn');
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'fn'), false);
  await flush();
  assert.equal(w.controller.lastTravel.status, 'mount-failed');
  assert.ok(w.controller.lastTravel.reason.includes('但這次回傳的是函式'), w.controller.lastTravel.reason);
  assert.equal(probe.reads, 1, 'unmount 只讀一次');
  assert.equal(probe.unmounts, 1, 'unmount 只執行一次');
  assert.equal(probe.thisOk, true, 'this 是原本那個函式');
  probe.target.dispatchEvent(new Event('ping'));
  assert.equal(probe.hits, 0, '事件已經拿掉');
  assert.equal(w.where(), '80/town');
  assert.equal(savedScene(w), 'town');
  assert.equal(w.liveSlots(), 1);
});

test('回傳帶 unmount 的函式：卸載時存檔權已撤、取消訊號已中止（和其他失敗路徑同一個順序）', OPTS, async () => {
  const w = serviceWorld();
  const seen = {};
  addScene(w, 'fn', async (slot, services, context) => {
    const fn = () => {};
    fn.unmount = async () => {
      seen.aborted = context.signal.aborted;
      seen.save = await services.save.request('flag.set', { name: 'late', value: true });
      return context.scope.close();
    };
    return fn;
  });
  await w.controller.travel(80, 'town');
  assert.equal(await w.controller.travel(80, 'fn'), false);
  await flush();
  assert.equal(seen.aborted, true);
  assert.equal(seen.save.status, 'revoked');
});

for (const [label, mode] of [['沒有 unmount', 'none'], ['unmount 不是函式', 'not-function'], ['讀 unmount 會丟錯', 'throws']]) {
  test(`回傳的函式${label}：一樣掛載失敗，不丟錯，卸載 0 次`, OPTS, async () => {
    const w = serviceWorld();
    const probe = functionScene(w, 'fn', { unmountProp: mode });
    await w.controller.travel(80, 'town');
    assert.equal(await w.controller.travel(80, 'fn'), false);
    await flush();
    assert.equal(w.controller.lastTravel.status, 'mount-failed');
    assert.equal(probe.unmounts, 0);
    assert.equal(probe.reads, mode === 'throws' ? 1 : 0);
    assert.equal(w.where(), '80/town');
    assert.equal(await w.controller.travel(80, 'dock'), true);
  });
}

for (const [label, make, typeName] of [['數字', () => 5, '數字'], ['字串', () => 'x', '字串'], ['null', () => null, 'null'], ['undefined', () => undefined, 'undefined']]) {
  test(`回傳${label}：不讀任何屬性，行為不變（掛載失敗，回到上一個場景）`, OPTS, async () => {
    const w = serviceWorld();
    addScene(w, 'odd', async () => make());
    await w.controller.travel(80, 'town');
    assert.equal(await w.controller.travel(80, 'odd'), false);
    assert.equal(w.controller.lastTravel.status, 'mount-failed');
    assert.ok(w.controller.lastTravel.reason.includes(`但這次回傳的是${typeName}`), w.controller.lastTravel.reason);
    assert.equal(w.where(), '80/town');
  });
}

// ── 模組沒有 mount 函式：訊息是中文 ──

for (const [label, make] of [['模組是空物件', () => ({})], ['mount 不是函式', () => ({ mount: 5 })], ['模組是 null', () => null]]) {
  test(`${label}：掛載失敗，訊息是中文的「這個場景的模組沒有 mount 函式」，回到上一個場景`, OPTS, async () => {
    const w = serviceWorld();
    w.FLOORS[80].scenes.broken = { title: 'broken', safe_point: 'broken', load: async () => make() };
    await w.controller.travel(80, 'town');
    assert.equal(await w.controller.travel(80, 'broken'), false);
    assert.equal(w.controller.lastTravel.status, 'mount-failed');
    assert.equal(w.controller.lastTravel.reason, '這個場景的模組沒有 mount 函式');
    assert.equal(w.where(), '80/town');
  });
}

// ── 寫安全點太久：告訴玩家，給一條路 ──

// 假的計時器：只記下排了什麼，fireAll 才觸發
function fakeTimers() {
  const t = { list: [], next: 1 };
  t.setTimer = (fn, ms) => { const id = t.next++; t.list.push({ id, fn, ms }); return id; };
  t.clearTimer = (id) => { t.list = t.list.filter((x) => x.id !== id); };
  t.fireAll = () => { const due = t.list; t.list = []; for (const x of due) x.fn(); };
  return t;
}

// 已在 town，再去 arena，arena 的安全點寫入卡在 commit 這道閘門；fail 表示放行後寫入失敗
async function slowCommitWorld({ fail = false } = {}) {
  const timers = fakeTimers();
  const w = serviceWorld({ setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  await w.controller.travel(80, 'town');
  assert.equal(timers.list.length, 0, '一般換層結束後沒有留下計時器');
  const commit = gate();
  w.backend.beforeWrite = async (next) => {
    if (sceneInDoc(next) === 'arena') { await commit.pass(); if (fail) throw new Error('寫入失敗'); }
  };
  return { w, timers, commit };
}

const SLOW_TEXT = '進度保存得比平常久。可以再等一下，或重新載入頁面（最後一筆進度可能沒存到）';

test('寫安全點在 10 秒內回來：沒有出現過提示，計時器清掉', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  assert.equal(timers.list.length, 1);
  assert.equal(timers.list[0].ms, 10000);
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(w.ui.errors.length, 0);
  assert.equal(timers.list.length, 0);
});

test('寫安全點超過 10 秒還沒回來：出現一次提示，附「重新載入」按鈕', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  timers.fireAll();
  assert.equal(w.ui.errors.length, 1);
  assert.equal(w.ui.errors[0].text, SLOW_TEXT);
  assert.deepEqual(w.ui.errors[0].actions.map(([label]) => label), ['重新載入']);
  assert.equal(w.stats.arena.unmounts, 0, '不拆它，也不中止');
  commit.open();
  assert.equal(await toArena, true);
});

test('提示出現之後寫入成功：提示收掉，場景正常顯示', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  assert.equal(w.ui.locked, true);
  let cleared = 0;
  const clearError = w.ui.clearError.bind(w.ui);
  w.ui.clearError = () => { cleared += 1; clearError(); };
  commit.open();
  assert.equal(await toArena, true);
  assert.ok(cleared >= 1, '寫入一回來就把提示收掉，不是等後面的流程順便蓋掉');
  assert.equal(w.ui.locked, false, '提示收掉了');
  assert.equal(w.ui.splashShown, false);
  assert.equal(w.where(), '80/arena');
  assert.equal(w.ui.errors.length, 1, '只出現過那一次');
  assert.equal(timers.list.length, 0);
});

test('提示出現之後寫入失敗：提示收掉，走原本的提交失敗流程（回到上一個場景）', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld({ fail: true });
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  let cleared = 0;
  const clearError = w.ui.clearError.bind(w.ui);
  w.ui.clearError = () => { cleared += 1; clearError(); };
  commit.open();
  assert.equal(await toArena, false);
  assert.ok(cleared >= 1, '寫入一回來就把提示收掉');
  assert.equal(w.controller.lastTravel.status, 'commit-failed');
  assert.equal(w.where(), '80/town');
  assert.equal(w.ui.locked, false);
  assert.equal(w.ui.errors.length, 1, '只有那一次寫太久的提示，沒有多出別的錯誤畫面');
  assert.equal(timers.list.length, 0);
});

test('提示出現之後按「重新載入」：呼叫重新載入', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  assert.equal(w.env.reloads, 0);
  w.ui.errors[0].actions[0][1]();
  assert.equal(w.env.reloads, 1);
  commit.open();
  await toArena;
});

test('提示出現的期間來了新的換層請求：等它的結果，不拆它，提示也不被清掉', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  assert.equal(w.ui.locked, true, '提示還在');
  assert.equal(w.stats.arena.unmounts, 0);
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(await toDock, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.ui.locked, false);
});

test('主程式關閉（dispose）：還沒觸發的計時器清掉，之後不會再出現提示', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  assert.equal(timers.list.length, 1);
  w.controller.dispose();
  assert.equal(timers.list.length, 0);
  commit.open();
  await toArena;
  assert.equal(w.ui.errors.length, 0);
});

// ── 「重新載入」要去這次換層的目的地，不是舊網址 ──

test('寫太久時按「重新載入」：環境收到的是這次正在寫的目的地（樓層和場景），不是原本所在的場景', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  w.ui.errors[0].actions[0][1]();
  assert.deepEqual(w.env.reloadTargets, [{ floor: 80, scene: 'arena' }]);
  commit.open();
  await toArena;
});

test('寫太久時又來了新的換層請求（排隊等著）：按「重新載入」去的是正在寫的那一個', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  w.ui.errors[0].actions[0][1]();
  assert.deepEqual(w.env.reloadTargets, [{ floor: 80, scene: 'arena' }], '不是排隊的 dock，也不是原本的 town');
  commit.open();
  await toArena;
  await toDock;
});

// ── 按下「重新載入」之後，這一頁不再讓玩家操作、不再換場 ──

const LEAVING_TEXT = '正在重新載入…';
const LEAVE_FAILED_TEXT = '重新載入沒有成功，請再試一次';
const pressReload = (w) => w.ui.errors.at(-1).actions.find(([label]) => label === '重新載入')[1]();
const labelsOf = (w) => w.ui.errors.at(-1).actions.map(([label]) => label);

// 計算送進存檔的寫入次數（只算有帶續玩位置的那幾次，才分得出是哪個場景）
function countWrites(w) {
  const seen = [];
  const before = w.backend.beforeWrite;
  w.backend.beforeWrite = async (next) => { seen.push(sceneInDoc(next)); await before?.(next); };
  return seen;
}

test('按「重新載入」之後寫入才成功：操作權不交回場景、不聚焦、畫面還在；之後的換層一律回 false，不掛載、不寫入', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const writes = countWrites(w);
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  pressReload(w);
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  assert.deepEqual(labelsOf(w), ['再試一次']);
  // 寫入還沒回來，這一頁就已經不接受換層
  assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.equal(w.controller.lastTravel.status, 'leaving');
  commit.open();
  await toArena; // 已經開始的寫入照常收尾，結果是寫進去了
  assert.notEqual(w.svc.input.owner, 'scene', '操作權不交回場景');
  assert.equal(w.stats.arena.focuses, 0, '不聚焦場景');
  assert.equal(w.ui.locked, true, '蓋著的畫面還在');
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  assert.equal(w.ui.splashShown, true);
  const writesBefore = writes.length;
  assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.stats.dock.mounts, 0, '沒有掛載 dock');
  assert.equal(w.stats.town.mounts, 1, 'town 沒有再掛載');
  assert.equal(writes.length, writesBefore, '存檔沒有再被寫');
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
  assert.equal(w.controller.lastTravel.status, 'leaving');
  assert.notEqual(w.svc.input.owner, 'scene');
});

test('排隊的請求：B 在寫、C 在排隊、按「重新載入」、寫入成功：C 以 false 結束，沒有掛載、沒有寫入', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const writes = countWrites(w);
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  pressReload(w);
  commit.open();
  await toArena;
  assert.equal(await toDock, false);
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(writes.includes('dock'), false);
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
  assert.equal(w.controller.lastTravel.status, 'leaving');
  assert.notEqual(w.svc.input.owner, 'scene');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.ui.locked, true);
});

test('按下之後寫入失敗：不顯示提交失敗的畫面、不回到上一個場景、不交出操作權；準備中的場景清理一次', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld({ fail: true });
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  pressReload(w);
  const shown = w.ui.errors.length;
  commit.open();
  assert.equal(await toArena, false);
  assert.equal(w.ui.errors.length, shown, '沒有新的錯誤畫面蓋掉「正在重新載入」');
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  assert.equal(w.ui.locked, true);
  assert.notEqual(w.svc.input.owner, 'scene');
  assert.equal(w.stats.town.mounts, 1, '沒有走回退');
  assert.equal(w.stats.arena.unmounts, 1, '準備中的場景卸載一次');
  assert.equal(w.stats.arena.cleanups, 1);
  assert.equal(w.ui.toasts.includes('載入失敗，回到上一個安全點'), false);
});

test('按下之後寫入一直不回來：畫面和按鈕一直在，之後的換層都被擋下', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  pressReload(w);
  for (let i = 0; i < 3; i += 1) assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  assert.deepEqual(labelsOf(w), ['再試一次']);
  assert.equal(w.stats.dock.mounts, 0);
  commit.open();
  await toArena;
});

test('環境的前往函式丟錯：畫面是「沒有成功」那一句，「再試一次」還在，按了會再呼叫一次', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  let calls = 0;
  let fail = true;
  w.env.reload = () => { calls += 1; if (fail) throw new Error('前往失敗'); };
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  pressReload(w);
  assert.equal(calls, 1);
  assert.equal(w.ui.errors.at(-1).text, LEAVE_FAILED_TEXT);
  assert.deepEqual(labelsOf(w), ['再試一次']);
  assert.ok(w.warnings.some((line) => line.includes('前往失敗')), '記了警告');
  fail = false;
  w.ui.errors.at(-1).actions[0][1]();
  assert.equal(calls, 2);
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  commit.open();
  await toArena;
  assert.notEqual(w.svc.input.owner, 'scene');
});

test('連按：「重新載入」只前往一次；「再試一次」每按一次前往一次', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const button = w.ui.errors.at(-1).actions[0][1];
  button();
  button();
  assert.equal(w.env.reloads, 1, '舊的那顆按鈕按第二次不再前往');
  const retry = w.ui.errors.at(-1).actions[0][1];
  retry();
  retry();
  assert.equal(w.env.reloads, 3);
  assert.deepEqual(w.env.reloadTargets, Array(3).fill({ floor: 80, scene: 'arena' }));
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  commit.open();
  await toArena;
});

test('對照組：只是繼續等、沒按「重新載入」：B 成功之後排隊的 C 照常執行，兩個都是 true，操作權回到場景', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(await toDock, true);
  assert.equal(w.where(), '80/dock');
  assert.equal(w.svc.input.owner, 'scene');
  assert.equal(w.controller.lastTravel.status, 'ok');
  assert.equal(w.env.reloads, 0);
});

// 開機沒指定樓層時，「重新載入」要讓下一頁重新讀檔。
for (const changed of [true, false]) {
  test('照存檔進場，首次寫入尚未完成就重新載入，' + (changed ? '別頁換檔會擋下' : '原交易仍可完成'), OPTS, async () => {
    const timers = fakeTimers();
    const w = serviceWorld({ setTimer: timers.setTimer, clearTimer: timers.clearTimer });
    assert.equal(await w.save.resumeInfo(80), null);
    const other = serviceWorld();
    assert.equal((await other.save.commitTravel(80, 'arena', 'entrance')).ok, true);
    const next = other.backend.map.get('main');
    const start = gate();
    const update = w.backend.update;
    w.backend.update = async (...args) => { await start.pass(); return update(...args); };
    const pending = w.controller.travel(80, 'town');
    await start.entered;
    if (changed) w.backend.map.set('main', next);
    timers.fireAll();
    pressReload(w);
    w.ui.errors.at(-1).actions[0][1]();
    start.open();
    assert.equal(await pending, false);
    assert.deepEqual(w.env.reloadTargets, [null, null]);
    assert.deepEqual(w.env.urls, []);
    assert.equal(w.controller.current, null);
    assert.equal(w.save.bootConflict, changed);
    if (changed) assert.equal(w.backend.map.get('main'), next);
    else assert.equal(sceneInDoc(w.backend.doc), 'town');
    assert.deepEqual(labelsOf(w), ['再試一次']);
  });
}

test('照存檔進場，第一次寫入發現衝突只畫一次重新載入，網址不加樓層', OPTS, async () => {
  const w = serviceWorld();
  await w.save.resumeInfo(80);
  const other = serviceWorld();
  assert.equal((await other.save.commitTravel(80, 'arena', 'entrance')).ok, true);
  const next = other.backend.map.get('main');
  w.backend.map.set('main', next);
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.save.bootConflict, true);
  assert.deepEqual(w.ui.errors.map((e) => e.actions.map(([text]) => text)), [['重新載入']]);
  assert.match(w.ui.errors[0].text, /無法確認原本的進度/);
  const retry = w.ui.errors[0].actions[0][1];
  retry();
  retry();
  assert.deepEqual(w.env.urls, []);
  assert.deepEqual(w.env.reloadTargets, [null]);
  assert.equal(w.backend.map.get('main'), next);
});

for (const [label, broken, msgPattern] of [
  ['損壞的存檔', '{壞掉的存檔', /損壞/],
  ['較新版本的存檔', JSON.stringify({ ...createDefault(12, 'Tester'), schema_version: '2.0' }), /比較新的版本/],
]) {
  test(`照存檔進場遇見${label}：顯示原因與單層網址出口，不困在重新載入、不改網址、不寫主檔`, OPTS, async () => {
    const w = serviceWorld();
    w.backend.map.set('main', broken);
    assert.equal(await w.save.resumeInfo(80), null);
    assert.equal(await w.controller.travel(80, 'town'), false);
    assert.equal(w.save.bootConflict, false);
    assert.equal(w.save.bootWritePending, true);
    assert.match(w.ui.errors[0].text, msgPattern);
    assert.deepEqual(labelsOf(w), ['重試', '開原本的單層網址']);
    assert.deepEqual(w.env.urls, []);
    assert.equal(w.backend.map.get('main'), broken);
  });
}

test('照存檔進場讀到壞檔後另一頁換入好的存檔：進場寫入擋下並顯示重新載入，不改網址、不寫主檔', OPTS, async () => {
  const w = serviceWorld();
  w.backend.map.set('main', '{壞掉的存檔');
  assert.equal(await w.save.resumeInfo(80), null);
  const other = serviceWorld();
  assert.equal((await other.save.commitTravel(80, 'arena', 'entrance')).ok, true);
  const good = other.backend.map.get('main');
  w.backend.map.set('main', good);
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.save.bootConflict, true);
  assert.deepEqual(labelsOf(w), ['重新載入']);
  assert.match(w.ui.errors[0].text, /無法確認原本的進度/);
  assert.deepEqual(w.env.urls, []);
  assert.equal(w.backend.map.get('main'), good);
});

test('照存檔進場，後端算出新內容但拒絕寫入，再試時仍要檢查原文', OPTS, async () => {
  const w = serviceWorld();
  await w.save.resumeInfo(80);
  failFor(w.backend, 'town');
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.save.bootConflict, false);
  assert.equal(w.backend.map.has('main'), false);
  w.backend.beforeWrite = null;
  const other = serviceWorld();
  assert.equal((await other.save.commitTravel(80, 'arena', 'entrance')).ok, true);
  const next = other.backend.map.get('main');
  w.backend.map.set('main', next);
  assert.equal(await w.controller.travel(80, 'town'), false);
  assert.equal(w.save.bootConflict, true);
  assert.equal(w.backend.map.get('main'), next);
});

// 模擬瀏覽器重新整理。下一頁只能拿到網址和真正留下的主檔，不能沿用前一頁的記憶體。
for (const mode of ['讀取例外', '無 IndexedDB', '提交例外', '只供檢視']) {
  test(`照存檔進場，${mode}時不把暫定場景帶到下一頁`, OPTS, async () => {
    const noDB = mode === '無 IndexedDB';
    const local = noDB ? createSaveService({ indexedDB: null, channel: null }) : null;
    if (local) services.push(local);
    const w = serviceWorld(local ? { save: local } : {});
    const first = local ?? w.save;
    const data = createDefault(12, 'Tester');
    data.progression.resume = { floor: 12, scene: 'hall', safe_point: 'entry' };
    data.player.col = 172;
    const preserved = JSON.stringify(data);
    if (noDB || mode === '讀取例外') w.backend.map.set('main', preserved);
    if (mode === '讀取例外') w.backend.read = async () => { throw new Error('read failed'); };
    assert.equal(await first.resumeInfo(80), null);
    // 後兩例在讀完空檔後才有另一頁換入進度。
    if (mode === '提交例外') w.backend.update = async () => { throw new Error('write failed'); };
    if (mode === '只供檢視') w.stats.town.status = 'view-only';
    w.backend.map.set('main', preserved);
    const start = 'https://example.invalid/shell/?linkstart=0#start';
    let url = start;
    w.env.setUrl = (floor, scene) => { url = destinationUrl(url, floor, scene).href; };
    assert.equal(await w.controller.travel(80, 'town'), true);
    assert.equal(first.persistent, mode === '只供檢視');
    if (!first.persistent) assert.equal(await w.controller.travel(80, 'arena'), true);
    assert.equal(w.backend.map.get('main'), preserved);

    const next = serviceWorld();
    next.backend.map.set('main', preserved);
    const qs = new URL(url).searchParams;
    const floorParam = qs.get('floor');
    const saved = floorParam === null ? await next.save.resumeInfo(80) : null;
    const dest = decideBootDestination({ floorParam, sceneParam: qs.get('scene'), saved, resolve: resolveRegistered });
    if (dest.ok) await next.controller.travel(dest.floor, dest.scene);
    assert.equal(next.backend.map.get('main'), preserved);
    assert.equal(dest.reason, 'unregistered-floor');
    assert.equal(dest.floor, 12);
    assert.equal(url, start);
  });
}

test('照存檔進場，先只供檢視，真正存成安全點後才換網址', OPTS, async () => {
  const w = serviceWorld();
  await w.save.resumeInfo(80);
  w.stats.town.status = 'view-only';
  assert.equal(await w.controller.travel(80, 'town'), true);
  assert.deepEqual(w.env.urls, []);
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.deepEqual(w.env.urls, ['80/arena']);
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
});

test('網址原已明寫樓層，只有記憶體仍維持明確換層規則', OPTS, async () => {
  const save = createSaveService({ indexedDB: null, channel: null });
  services.push(save);
  const w = serviceWorld({ save });
  assert.equal(await w.controller.travel(80, 'arena'), true);
  assert.equal(save.persistent, false);
  assert.deepEqual(w.env.urls, ['80/arena']);
});

test('照存檔進場成功後，下一次寫入等太久仍回到這次的目的地', OPTS, async () => {
  const timers = fakeTimers();
  const w = serviceWorld({ setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  await w.save.resumeInfo(80);
  assert.equal(await w.controller.travel(80, 'town'), true);
  const start = gate();
  w.backend.beforeWrite = () => start.pass();
  const pending = w.controller.travel(80, 'arena');
  await start.entered;
  timers.fireAll();
  pressReload(w);
  start.open();
  assert.equal(await pending, false);
  assert.deepEqual(w.env.reloadTargets, [{ floor: 80, scene: 'arena' }]);
  assert.equal(w.env.urls.at(-1), '80/arena');
});

// ── 按下「重新載入」：先把網址換成目的地，再前往 ──

// 記下環境收到網址、前往的先後
function trackEnvOrder(w) {
  const events = [];
  const { setUrl, reload } = w.env;
  w.env.setUrl = function (floor, scene) { events.push(`url:${floor}/${scene}`); return setUrl.call(this, floor, scene); };
  w.env.reload = function (target) { events.push(`reload:${target.floor}/${target.scene}`); return reload.call(this, target); };
  return events;
}

test('按「重新載入」：環境先收到網址換成目的地，之後才前往；「再試一次」不再換網址', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const events = trackEnvOrder(w);
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  assert.deepEqual(events, [], '還沒按之前網址不動');
  pressReload(w);
  assert.deepEqual(events, ['url:80/arena', 'reload:80/arena'], '先換網址，再前往');
  assert.equal(w.env.urls.at(-1), '80/arena', '寫入還沒回來，網址已經是目的地');
  w.ui.errors.at(-1).actions[0][1]();
  assert.deepEqual(events.slice(2), ['reload:80/arena'], '再試一次只前往，網址已經換過');
  commit.open();
  await toArena;
});

test('寫太久時又排了別的請求：按下之後換的網址是正在寫的那一個', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const events = trackEnvOrder(w);
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  pressReload(w);
  assert.deepEqual(events, ['url:80/arena', 'reload:80/arena']);
  commit.open();
  await toArena;
  await toDock;
});

test('換網址丟錯：只記一筆警告，照常前往，畫面和「再試一次」正常', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  w.env.setUrl = () => { throw new Error('換網址失敗'); };
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const before = w.warnings.length;
  pressReload(w);
  assert.equal(w.warnings.length - before, 1, '只記一筆警告');
  assert.ok(w.warnings.at(-1).includes('換網址失敗'));
  assert.equal(w.env.reloads, 1, '照常前往');
  assert.deepEqual(w.env.reloadTargets, [{ floor: 80, scene: 'arena' }]);
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
  assert.deepEqual(labelsOf(w), ['再試一次']);
  w.ui.errors.at(-1).actions[0][1]();
  assert.equal(w.env.reloads, 2, '「再試一次」照樣前往');
  commit.open();
  await toArena;
});

test('只是繼續等、沒按「重新載入」：寫入成功之前網址不動，成功才換', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const events = trackEnvOrder(w);
  const urlsBefore = [...w.env.urls];
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const toDock = w.controller.travel(80, 'dock');
  await flush();
  assert.deepEqual(w.env.urls, urlsBefore, '提示出現了、請求排著，網址還是舊的');
  assert.deepEqual(events, []);
  commit.open();
  assert.equal(await toArena, true);
  assert.equal(await toDock, true);
  assert.deepEqual(events, ['url:80/arena', 'url:80/dock'], '寫成功一個才換一個');
  assert.equal(w.env.reloads, 0);
});

// ── 按下之後，排隊中的請求馬上結束 ──

test('排了三個請求、寫入不回來、按「重新載入」：三個馬上都是 false；之後放行寫入，沒有額外的掛載或寫入', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const writes = countWrites(w);
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const results = [];
  const queued = [w.controller.travel(80, 'dock'), w.controller.travel(80, 'town'), w.controller.travel(80, 'dock')]
    .map((p, i) => p.then((v) => { results[i] = v; }));
  await flush();
  assert.deepEqual(results, [], '按之前都還在等');
  pressReload(w);
  await flush();
  assert.deepEqual(results, [false, false, false], '寫入還沒回來，排隊的請求已經結束');
  assert.equal(w.controller.lastTravel.status, 'leaving');
  const writesBefore = writes.length;
  const dockMounts = w.stats.dock.mounts;
  commit.open();
  await toArena;
  await Promise.all(queued);
  assert.equal(w.stats.dock.mounts, dockMounts, '沒有掛載');
  assert.equal(w.stats.town.mounts, 1);
  assert.equal(writes.length, writesBefore, '沒有多出寫入（原本那一次在按之前就已經開始）');
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
  assert.notEqual(w.svc.input.owner, 'scene');
  assert.equal(w.stats.arena.focuses, 0);
  assert.equal(w.ui.errors.at(-1).text, LEAVING_TEXT);
});

// ── 離開期間，樓層呼叫 services.travel.request ──

test('按下之後，還活著的場景呼叫 travel.request：回 false，不排計時器，也沒有換層', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const probe = w.capture('arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  // 按之前：受理、排一個計時器（對照）
  const realSetTimeout = globalThis.setTimeout;
  let scheduled = 0;
  globalThis.setTimeout = (...args) => { scheduled += 1; return realSetTimeout(...args); };
  try {
    assert.equal(probe.services.travel.request(80, 'dock'), true, '對照：還沒按時照常受理');
    assert.equal(scheduled, 1);
    scheduled = 0;
    pressReload(w);
    assert.equal(probe.services.travel.request(80, 'dock'), false);
    assert.equal(probe.services.travel.request(80, 'nowhere'), false);
    assert.equal(scheduled, 0, '沒有排任何計時器');
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  commit.open();
  await toArena;
  await settle();
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
});

// ── 按下之前排好的 travel.request 計時器 ──

test('按下之前受理的 travel.request，計時器在離開期間才到：lastTravel 仍是重新載入的那一筆，不掛載、不寫入、不前往別處', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const writes = countWrites(w);
  const probe = w.capture('arena');
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  assert.equal(probe.services.travel.request(80, 'dock'), true, '按之前照常受理，計時器排好了');
  pressReload(w);
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'leaving' });
  const writesBefore = writes.length;
  const reloadsBefore = w.env.reloads;
  await settle(); // 舊的計時器在這裡到
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'leaving' }, '沒有被舊排程的目的地蓋掉');
  assert.equal(w.stats.dock.mounts, 0, '沒有掛載別處');
  assert.equal(writes.length, writesBefore, '沒有寫入');
  assert.equal(w.env.reloads, reloadsBefore, '沒有多前往一次');
  commit.open();
  await toArena;
  await settle();
  assert.deepEqual(w.controller.lastTravel, { to: '80/arena', status: 'leaving' });
  assert.equal(w.stats.dock.mounts, 0);
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
  // 不變的：離開期間直接換層照舊回 false 並記 leaving
  assert.equal(await w.controller.travel(80, 'dock'), false);
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'leaving' });
});

// ── 已經收掉的按鈕不能再啟動「離開」 ──

test('寫入回來、提示收掉之後呼叫舊的「重新載入」按鈕：什麼都不做', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const oldButton = w.ui.errors.at(-1).actions.find(([label]) => label === '重新載入')[1];
  commit.open();
  assert.equal(await toArena, true);
  const events = trackEnvOrder(w); // 正常進場自己換網址已經過了，從這裡開始算
  const shown = w.ui.errors.length;
  const lastTravel = { ...w.controller.lastTravel };
  oldButton();
  assert.deepEqual(events, [], '沒有換網址也沒有前往');
  assert.equal(w.env.reloads, 0);
  assert.deepEqual(w.controller.lastTravel, lastTravel, 'lastTravel 不變');
  assert.equal(w.ui.errors.length, shown, '沒有新的畫面');
  assert.equal(w.svc.input.owner, 'scene', '操作權還在場景');
  assert.equal(await w.controller.travel(80, 'dock'), true, '還能換層');
  assert.equal(w.where(), '80/dock');
});

test('寫入失敗、提示收掉之後呼叫舊的按鈕：什麼都不做', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld({ fail: true });
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  const oldButton = w.ui.errors.at(-1).actions.find(([label]) => label === '重新載入')[1];
  commit.open();
  assert.equal(await toArena, false);
  const lastTravel = { ...w.controller.lastTravel };
  oldButton();
  assert.equal(w.env.reloads, 0);
  assert.deepEqual(w.env.reloadTargets, []);
  assert.deepEqual(w.controller.lastTravel, lastTravel);
  assert.equal(lastTravel.status, 'commit-failed');
  assert.equal(await w.controller.travel(80, 'dock'), true);
});

// ── 按下「重新載入」之後，寫入放行之前又直接換層：最後的紀錄不被舊的寫入蓋回去 ──

test('按「重新載入」之後、寫入放行之前又從測試入口換層：放行、收尾都結束之後，最後的紀錄仍是後來要求的目的地', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  pressReload(w);
  assert.equal(await w.controller.travel(80, 'dock'), false, '離開之後的新要求直接回 false');
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'leaving' }, '離開之後直接提出的要求有紀錄');
  commit.open();
  await toArena;
  await flush();
  await flush();
  assert.deepEqual(w.controller.lastTravel, { to: '80/dock', status: 'leaving' }, '舊的寫入收尾不把紀錄蓋回寫的那個場景');
  assert.equal(w.stats.dock.mounts, 0);
});

test('按「重新載入」之後、寫入放行之前又從測試入口換層：寫的那一趟回 false，場景收掉一次、存檔請求回 revoked，網址和安全點是寫的那個場景', OPTS, async () => {
  const { w, timers, commit } = await slowCommitWorld();
  let unmounts = 0;
  const arena = w.capture('arena', (svc, ctx) => ({ unmount() { unmounts += 1; return ctx.scope.close(); } }));
  const toArena = w.controller.travel(80, 'arena');
  await commit.entered;
  timers.fireAll();
  pressReload(w);
  assert.equal(await w.controller.travel(80, 'dock'), false);
  commit.open();
  assert.equal(await toArena, false, '寫的那一趟回 false');
  await flush();
  assert.equal(unmounts, 1, '場景收掉一次');
  const late = await arena.services.save.request('flag.set', { name: 'late', value: true });
  assert.deepEqual([late.ok, late.status], [false, 'revoked']);
  assert.equal(w.env.urls.at(-1), '80/arena', '網址跟上寫好的安全點');
  assert.equal(sceneInDoc(w.backend.doc), 'arena');
  assert.equal(w.stats.dock.mounts, 0);
  assert.notEqual(w.svc.input.owner, 'scene');
});
