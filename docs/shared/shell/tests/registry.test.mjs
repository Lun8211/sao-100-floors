// 登錄表：目的地的解讀，以及第 80 層描述檔。
// 執行：node --test docs/shared/shell/tests/registry.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as registry from '../registry.js';
import { FLOORS, resolveDestination, listDestinations } from '../registry.js';
import { checkFloorEntry } from '../descriptor.js';
import { register } from 'node:module';
import { createScope } from '../scope.js';
import { createLegacyFrameModule } from '../adapters/legacy-frame.js';

test('第 80 層三個場景都查得到', () => {
  for (const scene of ['town', 'arena', 'yard']) {
    assert.deepEqual(resolveDestination(80, scene), { floor: 80, scene });
    assert.deepEqual(resolveDestination('80', scene), { floor: 80, scene });
  }
  assert.deepEqual(scenesOf(80), ['town', 'arena', 'yard']);
});

test('沒給場景 ID：用這一層的預設場景', () => {
  for (const scene of [undefined, null, '']) {
    assert.deepEqual(resolveDestination(80, scene), { floor: 80, scene: 'town' }, String(scene));
  }
});

test('有給場景 ID 但沒登錄：回傳 null，不改成預設場景', () => {
  for (const scene of ['nope', 'Town', ' town', 'toString', '__proto__', 0]) {
    assert.equal(resolveDestination(80, scene), null, String(scene));
  }
});

test('樓層沒登錄：回傳 null', () => {
  for (const floor of [99, 'abc', undefined, null]) assert.equal(resolveDestination(floor, 'town'), null, String(floor));
});

test('第 80 層的描述檔通過掛載前檢查', () => {
  const result = checkFloorEntry(FLOORS[80], { available: ['input', 'frame', 'ui', 'save', 'settings', 'session', 'travel'] });
  assert.equal(result.ok, true, result.detail);
});

// 用假的框架和子頁掛載已登錄的城鎮。elements 是子頁裡找得到的元素。
async function mountTown(t, elements, { floor = 80, winProps = {} } = {}) {
  let onLoad;
  const win = { document: { getElementById: (id) => elements[id] ?? null, querySelectorAll: () => [] }, ...winProps };
  const frame = {
    contentWindow: win,
    contentDocument: win.document,
    addEventListener(type, fn) { if (type === 'load') onLoad = fn; },
    removeEventListener() {},
    remove() {},
  };
  const saved = { document: globalThis.document, location: globalThis.location };
  globalThis.document = { createElement: () => frame };
  globalThis.location = { href: 'http://localhost/shell/index.html', search: '' };
  const abort = new AbortController();
  t.after(() => {
    abort.abort(); // 測試失敗時讓還在等的迴圈停下來
    Object.assign(globalThis, saved);
  });
  const services = { input: { attachDocument: () => () => {} }, ui: { splash() {} } };
  const context = { signal: abort.signal, scope: createScope('test', { warn() {} }), log: { warn() {} } };
  const mod = await FLOORS[floor].scenes.town.load();
  return mod.mount({ appendChild: () => queueMicrotask(() => onLoad()) }, services, context);
}

const classes = (...names) => ({ classList: { contains: (name) => names.includes(name) } });
const LIMIT = { timeout: 3000 };

test('城鎮：原頁標成載入失敗時 mount 丟錯，帶出原頁的說明', LIMIT, async (t) => {
  const page = { f80Loading: classes('failed'), f80LoadingText: { textContent: '無法下載地形模型' } };
  await assert.rejects(mountTown(t, page), /無法下載地形模型/);
});

test('城鎮：失敗但沒有說明文字，一樣丟錯', LIMIT, async (t) => {
  const page = { f80Loading: classes('failed'), f80LoadingText: { textContent: '' } };
  await assert.rejects(mountTown(t, page), /子頁載入失敗/);
});

test('城鎮：沒有失敗標記、載入畫面收起，照常就緒', LIMIT, async (t) => {
  const page = { f80Loading: classes('done'), f80LoadingText: { textContent: '進場' } };
  assert.equal((await mountTown(t, page)).status, 'ready');
});

test('竹取町：使用原頁就緒標記、實際角色位置與 HUD 生命值', LIMIT, async (t) => {
  const position = { x: 0, z: 47 };
  const health = { textContent: 'HP 100 / 100　SP 100 / 100' };
  const town = await mountTown(t, {}, {
    floor: 10,
    winProps: {
      document: {
        documentElement: { dataset: { floor010Demo: 'ready' } },
        querySelector: () => health,
        querySelectorAll: () => [],
      },
      __demo: { scene: { getObjectByName: (name) => name === 'floor010-player' ? { position } : null } },
    },
  });
  assert.equal(town.status, 'ready');
  assert.equal(town.crystalAllowed(), true);
  position.z = 60;
  assert.equal(town.crystalAllowed(), false);
  position.z = 47;
  health.textContent = 'HP 0 / 100';
  assert.equal(town.crystalAllowed(), false);
  await town.unmount();
  assert.equal(town.crystalAllowed(), false);
});

// 暫時在登錄表多放一層壞掉的描述檔
function withFloor(t, n, entry) {
  FLOORS[n] = entry;
  t.after(() => delete FLOORS[n]);
}

test('描述檔缺 scenes：不丟例外，照樣回傳目的地', (t) => {
  for (const scenes of [undefined, null, 'x', 5, []]) {
    withFloor(t, 81, { entry: 'town', scenes });
    assert.deepEqual(resolveDestination(81, 'arena'), { floor: 81, scene: 'arena' }, String(scenes));
    for (const none of [undefined, null, '']) {
      assert.deepEqual(resolveDestination(81, none), { floor: 81, scene: 'town' }, String(scenes));
    }
  }
});

test('缺 scenes 又缺 entry：場景是空字串', (t) => {
  withFloor(t, 82, {});
  assert.deepEqual(resolveDestination(82), { floor: 82, scene: '' });
});

// ── 描述檔壞掉時的目的地清單 ──

const scenesOf = (floorNo) => listDestinations().filter((d) => d.floor === floorNo).map((d) => d.scene);
const GOOD_80 = ['town', 'arena', 'yard'];

test('清單：scenes 壞掉的樓層整層略過，好的照樣在', (t) => {
  for (const scenes of [undefined, null, 'ab', 5, [{ title: '陣列裡的' }]]) {
    withFloor(t, 81, { floor: 81, scenes });
    assert.deepEqual(scenesOf(81), [], String(scenes));
    assert.deepEqual(scenesOf(80), GOOD_80, String(scenes));
  }
});

test('清單：樓層本身不是物件也略過', (t) => {
  for (const entry of [null, undefined, 'x']) {
    withFloor(t, 81, entry);
    assert.deepEqual(scenesOf(81), [], String(entry));
    assert.deepEqual(scenesOf(80), GOOD_80, String(entry));
    assert.deepEqual(scenesOf(10), ['town'], String(entry));
  }
});

test('清單：壞掉或缺 title 的場景那一筆略過', (t) => {
  withFloor(t, 81, {
    floor: 81,
    scenes: { a: null, b: 'x', c: [], d: {}, e: { title: '' }, f: { title: 5 }, ok: { title: '好場景' } },
  });
  assert.deepEqual(listDestinations().filter((d) => d.floor === 81), [{ floor: 81, scene: 'ok', title: '81F 好場景' }]);
});

test('清單：樓層缺 floor 時用登錄表的鍵', (t) => {
  withFloor(t, 82, { scenes: { hall: { title: '大廳' } } });
  assert.deepEqual(listDestinations().at(-1), { floor: 82, scene: 'hall', title: '82F 大廳' });
});

// ── 登入畫面的樓層名稱 ──

test('loginTitleFor：拿掉前面的「第 N 層：」', () => {
  assert.equal(registry.loginTitleFor(80), '雲層穿破點');
});

test('loginTitleFor：沒有這個開頭就原樣回傳', (t) => {
  withFloor(t, 81, { title: '沒有前綴的層' });
  assert.equal(registry.loginTitleFor(81), '沒有前綴的層');
});

test('loginTitleFor：title 不是字串、缺 title、樓層壞掉或沒登錄都回空字串', (t) => {
  for (const entry of [{ title: 5 }, { title: null }, { title: {} }, {}, null]) {
    withFloor(t, 81, entry);
    assert.equal(registry.loginTitleFor(81), '', JSON.stringify(entry));
  }
  assert.equal(registry.loginTitleFor(99), '');
});

// ── 已登錄的結晶城鎮 ──

test('結晶轉移由第 10、80 層城鎮接入', () => {
  assert.deepEqual(resolveDestination(10), { floor: 10, scene: 'town' });
  assert.deepEqual(listDestinations().filter(({ floor, scene }) => FLOORS[floor].scenes[scene].crystal_town)
    .map(({ floor, scene }) => [floor, scene]), [[10, 'town'], [80, 'town']]);
  const check = checkFloorEntry(FLOORS[10], { available: ['input', 'ui'] });
  assert.equal(check.ok, true, check.detail);
});

// ── 有第二層時的一般行為（用假的登錄表，不依賴真的登錄表放了哪些樓層）──

const fakeFloor = (floor, overrides = {}) => ({
  floor,
  module_api: 1,
  title: `第 ${floor} 層：假的`,
  renderer: 'canvas2d',
  zone_id: null,
  entry: 'main',
  scenes: {
    main: { title: '主場景', safe_point: 'gate', load: async () => ({}) },
    side: { title: '側場景', safe_point: 'side', load: async () => ({}) },
  },
  required: ['input', 'ui'],
  ...overrides,
});

test('第二層：預設場景和指定場景都查得到，沒登錄的場景是 null，第 80 層的三個場景不受影響', (t) => {
  withFloor(t, 7, fakeFloor(7));
  assert.deepEqual(resolveDestination(7), { floor: 7, scene: 'main' });
  assert.deepEqual(resolveDestination('7', 'side'), { floor: 7, scene: 'side' });
  assert.equal(resolveDestination(7, 'nope'), null);
  for (const scene of ['town', 'arena', 'yard']) assert.deepEqual(resolveDestination(80, scene), { floor: 80, scene });
});

test('第二層：目的地清單照樓層編號由小到大，名稱是「NF 標題」，第 80 層的三筆還在', (t) => {
  withFloor(t, 7, fakeFloor(7));
  assert.deepEqual(listDestinations().map((d) => `${d.floor}/${d.scene}`), ['7/main', '7/side', '10/town', '80/town', '80/arena', '80/yard']);
  assert.deepEqual(listDestinations().filter((d) => d.floor === 7).map((d) => d.title), ['7F 主場景', '7F 側場景']);
});

test('第二層：登入畫面的樓層名稱拿掉「第 N 層：」，描述檔通過掛載前檢查', (t) => {
  withFloor(t, 7, fakeFloor(7));
  assert.equal(registry.loginTitleFor(7), '假的');
  assert.equal(registry.loginTitleFor(80), '雲層穿破點');
  const result = checkFloorEntry(FLOORS[7], { available: ['input', 'frame', 'ui', 'save', 'settings', 'session', 'travel'] });
  assert.equal(result.ok, true, result.detail);
});

test('destinationsOf：兩層的假登錄表，鍵是樓層編號，由小到大', () => {
  const fake = { 80: fakeFloor(80), 7: fakeFloor(7) };
  assert.deepEqual(registry.destinationsOf(fake).map((d) => d.floor), [7, 7, 80, 80]);
});

// ── 嵌入舊頁的場景，網址一定指到同一層自己的資料夾 ──

// 場景引用的 3D 函式庫換成只夠載入模組的假物件（這裡只要知道場景的種類和網址，不執行場景）
register(`data:text/javascript,${encodeURIComponent(`
  const stub = 'export class Vector3 {}';
  export function resolve(specifier, context, next) {
    return specifier === 'three' ? { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true } : next(specifier, context);
  }`)}`);

// 掛載一下，拿到嵌入舊頁實際要開的網址；不是嵌入舊頁的場景回傳 null
async function legacyUrlOf(scene) {
  const mod = await scene.load();
  if (mod?.kind !== 'legacy-frame') return null;
  const abort = new AbortController();
  let src = null;
  const frame = {
    set src(value) { src ??= value; }, // 之後卸載時會改成空白頁，只留第一個
    get src() { return src; },
    addEventListener() {}, removeEventListener() {}, remove() {},
    contentWindow: null, contentDocument: null,
  };
  const saved = { document: globalThis.document, location: globalThis.location };
  globalThis.document = { createElement: () => frame };
  globalThis.location = { href: 'http://localhost/shell/index.html', search: '' };
  try {
    // 網址在框架掛上去之前就設好了；掛上去時馬上中止，不用等子頁
    const services = { input: { attachDocument: () => () => {} }, ui: {} };
    const context = { signal: abort.signal, scope: createScope('url', { warn() {} }), log: { warn() {} } };
    await mod.mount({ appendChild: () => abort.abort() }, services, context).catch(() => {});
  } finally {
    Object.assign(globalThis, saved);
  }
  return src;
}

// 回傳每個不對的地方的說明；全部都對就是空陣列
async function legacyUrlProblems(floors) {
  const problems = [];
  for (const [key, floor] of Object.entries(floors)) {
    for (const [id, scene] of Object.entries(floor.scenes)) {
      const url = await legacyUrlOf(scene);
      if (url === null) continue;
      const path = new URL(url).pathname;
      const folder = /\/demos\/floor-(\d{3})\//.exec(path)?.[1];
      if (folder === undefined || Number(folder) !== Number(key)) problems.push(`${key}F/${id} 的嵌入舊頁指到 ${path}，不是第 ${key} 層自己的資料夾`);
    }
  }
  return problems;
}

const legacyScene = (folder) => ({
  title: '舊頁',
  safe_point: 'gate',
  load: async () => createLegacyFrameModule({ url: new URL(`../../demos/floor-${folder}/index.html`, 'http://localhost/docs/shared/shell/x.js').href }),
});

test('登錄表裡每一層用嵌入舊頁掛的場景，網址都指到同一層自己的資料夾', async () => {
  assert.deepEqual(await legacyUrlProblems(FLOORS), []);
  // 檢查本身要真的看得到嵌入舊頁：第 80 層的城鎮是嵌入舊頁，戰鬥試驗場不是
  assert.match(await legacyUrlOf(FLOORS[80].scenes.town), /\/demos\/floor-080\/index\.html/);
  assert.equal(await legacyUrlOf(FLOORS[80].scenes.arena), null);
});

test('網址檢查：指到別層資料夾的嵌入舊頁會被抓到，指到自己那層的不會', async () => {
  const mine = { 7: fakeFloor(7, { scenes: { main: legacyScene('007') } }) };
  assert.deepEqual(await legacyUrlProblems(mine), []);
  const foreign = { 80: fakeFloor(80, { scenes: { main: legacyScene('007') } }) };
  const problems = await legacyUrlProblems(foreign);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /80F\/main/);
  assert.match(problems[0], /floor-007/);
});

// ── 樓層編號只收整數和整串都是數字的字串 ──

test('樓層編號：整數和整串數字照常，其餘當成沒有這個目的地', () => {
  const ok = [80, '80', '080', 80.0];
  for (const value of ok) assert.deepEqual(resolveDestination(value, 'town'), { floor: 80, scene: 'town' }, String(value));
  const bad = ['80abc', 80.9, '80.9', '80.0', ' 80 ', '80 ', ' 80', '-80', '+80', '1e2', '0x50', '８０', '', true, [80], { valueOf: () => 80 }, NaN, Infinity];
  for (const value of bad) assert.equal(resolveDestination(value, 'town'), null, String(value));
});

test('樓層編號：沒給場景時也一樣嚴格', () => {
  assert.deepEqual(resolveDestination('80'), { floor: 80, scene: 'town' });
  assert.equal(resolveDestination('80abc'), null);
  assert.equal(resolveDestination(80.9), null);
});

// ── 場景參數只收字串 ──

test('場景參數：陣列、物件、數字、布林、有 toString 的物件都是 null', () => {
  const bad = [
    ['arena'], { toString: () => 'arena' }, { valueOf: () => 'arena' }, new String('arena'), {}, [], 0, 1, true, false, NaN, Symbol('arena'), () => 'arena',
  ];
  for (const value of bad) assert.equal(resolveDestination(80, value), null, String(typeof value === 'symbol' ? 'symbol' : JSON.stringify(value) ?? typeof value));
});

test('場景參數：沒給（undefined、null、空字串）用預設場景，字串照常', () => {
  for (const scene of [undefined, null, '']) assert.deepEqual(resolveDestination(80, scene), { floor: 80, scene: 'town' });
  assert.deepEqual(resolveDestination(80, 'arena'), { floor: 80, scene: 'arena' });
});

test('回傳的 scene 一定是字串，物件每次都是新的，改它不影響下一次', () => {
  const a = resolveDestination(80, 'arena');
  const b = resolveDestination(80, 'arena');
  assert.notEqual(a, b);
  assert.equal(typeof a.scene, 'string');
  a.scene = 'yard';
  a.floor = 7;
  assert.deepEqual(resolveDestination(80, 'arena'), { floor: 80, scene: 'arena' });
  assert.equal(typeof resolveDestination(80).scene, 'string');
});

test('傳陣列進來再改它：先前的回傳值（沒有目的地）不變，登錄表也沒被動到', () => {
  const param = ['arena'];
  const result = resolveDestination(80, param);
  param[0] = 'yard';
  assert.equal(result, null);
  assert.deepEqual(resolveDestination(80, 'arena'), { floor: 80, scene: 'arena' });
});

test('描述檔壞到沒有 scenes：場景參數也只收字串，回傳的 scene 是字串', (t) => {
  withFloor(t, 81, { entry: 'town', scenes: undefined });
  for (const value of [['arena'], { toString: () => 'x' }, 5, true]) assert.equal(resolveDestination(81, value), null, JSON.stringify(value));
  assert.deepEqual(resolveDestination(81, 'arena'), { floor: 81, scene: 'arena' });
  assert.deepEqual(resolveDestination(81), { floor: 81, scene: 'town' });
  withFloor(t, 82, { entry: ['town'], scenes: undefined });
  assert.deepEqual(resolveDestination(82), { floor: 82, scene: '' });
  withFloor(t, 83, { entry: ['town'], scenes: { town: { title: 'x' } } });
  assert.equal(typeof resolveDestination(83).scene, 'string');
});

test("樓層編號 '080' 當成第 80 層（整串都是數字）", () => {
  assert.deepEqual(resolveDestination('080', 'town'), { floor: 80, scene: 'town' });
  assert.deepEqual(resolveDestination('080'), { floor: 80, scene: 'town' });
});

// ── 清單用登錄表的鍵當樓層編號 ──

test('登錄表裡每一筆的鍵都等於它自己的 floor', () => {
  for (const [key, entry] of Object.entries(FLOORS)) assert.equal(entry.floor, Number(key), `第 ${key} 筆寫的 floor 是 ${entry.floor}`);
});

test('清單：鍵是 81、floor 寫成 80 時，清單裡是 81，和換層用的編號一致', (t) => {
  withFloor(t, 81, { floor: 80, entry: 'a', scenes: { a: { title: '甲' } } });
  assert.deepEqual(listDestinations().filter((d) => d.scene === 'a'), [{ floor: 81, scene: 'a', title: '81F 甲' }]);
  assert.deepEqual(resolveDestination(81, 'a'), { floor: 81, scene: 'a' });
});

test('destinationsOf：用假的登錄表算清單，鍵優先於 floor', () => {
  const fake = {
    81: { floor: 80, scenes: { a: { title: '甲' }, bad: { title: '' } } },
    9: { floor: 9, scenes: { x: { title: '乙' } } },
    abc: { floor: 1, scenes: { z: { title: '不是樓層編號的鍵' } } },
    10: null,
  };
  assert.deepEqual(registry.destinationsOf(fake), [
    { floor: 9, scene: 'x', title: '9F 乙' },
    { floor: 81, scene: 'a', title: '81F 甲' },
  ]);
  assert.deepEqual(registry.destinationsOf({}), []);
});

test('第 80 層登錄了單層頁略過登入的參數，描述檔檢查原樣交出', () => {
  assert.deepEqual(FLOORS[80].legacy_skip_login, { linkstart: '0' });
  const r = checkFloorEntry(FLOORS[80], { available: ['input', 'frame', 'ui', 'save', 'settings', 'session', 'travel'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.legacySkipLogin, { linkstart: '0' });
});
