// 樓層描述檔的檢查。只用 Node 內建測試，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLOORS } from '../registry.js';
import { defineQuests as realDefineQuests } from '../../quest-log/quest-log.js';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../descriptor.js');

const AVAILABLE = ['input', 'ui', 'frame', 'travel', 'save', 'settings', 'session'];
const SYSTEMS = ['quest-log', 'exploration', 'interact', 'stats', 'status', 'shop',
  'forge', 'stall', 'life-skills', 'puzzles', 'minigames', 'audio', 'waystone-travel', 'burst'];
const all = (value) => Object.fromEntries(SYSTEMS.map((k) => [k, value]));

const makeEntry = () => ({
  floor: 7,
  module_api: 1,
  title: '第 7 層：測試',
  renderer: 'canvas2d',
  zone_id: null,
  entry: 'town',
  scenes: { town: { title: '城鎮', safe_point: 'gate', load: () => {} } },
  required: ['input', 'ui'],
  optional: ['save'],
  actions: ['move.forward'],
  hud_slots: ['objective'],
});

const check = async (entry, available = AVAILABLE) => (await load()).checkFloorEntry(entry, { available });
// 注入 defineQuests（呼叫端傳入的檢查函式）
const checkWith = async (entry, defineQuests) => (await load()).checkFloorEntry(entry, { available: AVAILABLE, defineQuests });

// ---- 通過 ----
test('匯出的版本和共用系統清單', async () => {
  const mod = await load();
  assert.deepEqual(mod.SUPPORTED_MODULE_API, [1]);
  assert.deepEqual(mod.SHARED_SYSTEMS, SYSTEMS);
});

test('現有登錄表的第 80 層通過', async () => {
  // 只有戰鬥試驗場照畫質調整，其他場景都沒有照做
  const expected = Object.fromEntries(Object.keys(FLOORS[80].scenes).map((id) => [id, id === 'arena' ? ['quality'] : []]));
  assert.deepEqual(await check(FLOORS[80]), { ok: true, missingOptional: [], shared: all(true), warnings: [], usesSettings: expected, legacySkipLogin: { linkstart: '0' } });
});

test('title_en 選填：樓層和場景都有寫且是非空字串，通過，結果和沒寫時一樣', async () => {
  const plain = await check(makeEntry());
  const entry = makeEntry();
  entry.title_en = 'Floor 7: Test';
  entry.scenes.town.title_en = 'Town';
  assert.deepEqual(await check(entry), plain);
  assert.equal(plain.ok, true);
});

test('title_en 選填：沒寫通過（樓層和場景都沒寫、只寫其中一邊）', async () => {
  assert.equal((await check(makeEntry())).ok, true);
  const onlyFloor = makeEntry();
  onlyFloor.title_en = 'Floor 7';
  assert.equal((await check(onlyFloor)).ok, true);
  const onlyScene = makeEntry();
  onlyScene.scenes.town.title_en = 'Town';
  assert.equal((await check(onlyScene)).ok, true);
});

test('現有登錄表的每一層、每個場景沒寫 title_en 也通過（沒寫不算錯）', async () => {
  for (const entry of Object.values(FLOORS)) {
    assert.equal(entry.title_en === undefined || typeof entry.title_en === 'string', true);
    assert.equal((await check(entry)).ok, true);
  }
});

test('ID 和安全點剛好 32 字、樓層 1 和 100 都通過', async () => {
  const id = 'a'.repeat(32);
  for (const floor of [1, 100]) {
    const entry = { ...makeEntry(), floor, entry: id, scenes: { [id]: { title: 'x', safe_point: id, load: () => {}, renderer: 'three-r170' } } };
    assert.equal((await check(entry)).ok, true);
  }
});

test('選填欄位都沒寫、zone_id 是字串也通過', async () => {
  const entry = makeEntry();
  delete entry.optional;
  delete entry.actions;
  delete entry.hud_slots;
  entry.zone_id = 'zone-a';
  assert.equal((await check(entry)).ok, true);
});

// ---- bad-entry ----
const scene = (patch) => (e) => { Object.assign(e.scenes.town, patch); };
const set = (patch) => (e) => { Object.assign(e, patch); };
const drop = (key) => (e) => { delete e[key]; };
const sceneId = (id) => (e) => { e.scenes = { [id]: e.scenes.town }; e.entry = id; };
const LONG = 'a'.repeat(33);

const BAD = [
  ['floor 沒寫', drop('floor'), 'floor'],
  ['floor 是 0', set({ floor: 0 }), 'floor'],
  ['floor 是 101', set({ floor: 101 }), 'floor'],
  ['floor 不是整數', set({ floor: 1.5 }), 'floor'],
  ['floor 是字串', set({ floor: '80' }), 'floor'],
  ['module_api 沒寫', drop('module_api'), 'module_api'],
  ['module_api 是字串', set({ module_api: '1' }), 'module_api'],
  ['module_api 不是整數', set({ module_api: 1.5 }), 'module_api'],
  ['title 沒寫', drop('title'), 'title'],
  ['title 是空字串', set({ title: '' }), 'title'],
  ['renderer 沒寫', drop('renderer'), 'renderer'],
  ['renderer 是空字串', set({ renderer: '' }), 'renderer'],
  ['title_en 是空字串', set({ title_en: '' }), 'title_en'],
  ['title_en 是數字', set({ title_en: 7 }), 'title_en'],
  ['title_en 是 null', set({ title_en: null }), 'title_en'],
  ['zone_id 沒寫', drop('zone_id'), 'zone_id'],
  ['zone_id 是數字', set({ zone_id: 3 }), 'zone_id'],
  ['entry 沒寫', drop('entry'), 'entry'],
  ['entry 是空字串', set({ entry: '' }), 'entry'],
  ['entry 不在 scenes 裡', set({ entry: 'nowhere' }), 'entry'],
  ['entry 是原型上的名稱', set({ entry: 'constructor' }), 'entry'],
  ['scenes 沒寫', drop('scenes'), 'scenes'],
  ['scenes 是 null', set({ scenes: null }), 'scenes'],
  ['scenes 是陣列', set({ scenes: [] }), 'scenes'],
  ['scenes 是空物件', set({ scenes: {} }), 'scenes'],
  ['場景 ID 有大寫', sceneId('Town'), 'scenes.Town'],
  ['場景 ID 有底線', sceneId('a_b'), 'scenes.a_b'],
  ['場景 ID 太長', sceneId(LONG), `scenes.${LONG}`],
  // entry 保持非空，才走得到場景 ID 的檢查
  ['場景 ID 是空字串', (e) => { e.scenes = { '': e.scenes.town }; }, '的 ID'],
  ['場景不是物件', set({ scenes: { town: null } }), 'scenes.town'],
  ['safe_point 沒寫', (e) => { delete e.scenes.town.safe_point; }, 'scenes.town.safe_point'],
  ['safe_point 有大寫', scene({ safe_point: 'Gate' }), 'scenes.town.safe_point'],
  ['safe_point 太長', scene({ safe_point: LONG }), 'scenes.town.safe_point'],
  ['場景 title 是空字串', scene({ title: '' }), 'scenes.town.title'],
  ['load 不是函式', scene({ load: './town.js' }), 'scenes.town.load'],
  ['場景 renderer 是空字串', scene({ renderer: '' }), 'scenes.town.renderer'],
  ['場景 renderer 不是字串', scene({ renderer: 2 }), 'scenes.town.renderer'],
  ['場景 title_en 是空字串', scene({ title_en: '' }), 'scenes.town.title_en'],
  ['場景 title_en 是數字', scene({ title_en: 7 }), 'scenes.town.title_en'],
  ['場景 title_en 是 null', scene({ title_en: null }), 'scenes.town.title_en'],
  ['required 沒寫', drop('required'), 'required'],
  ['required 不是陣列', set({ required: 'input' }), 'required'],
  ['required 裡有數字', set({ required: ['input', 1] }), 'required'],
  ['optional 不是陣列', set({ optional: 'save' }), 'optional'],
  ['optional 是 null', set({ optional: null }), 'optional'],
  ['actions 裡有數字', set({ actions: [1] }), 'actions'],
  ['hud_slots 不是陣列', set({ hud_slots: 'objective' }), 'hud_slots'],
  ['shared 是 true', set({ shared: true }), 'shared'],
  ['shared 的值不是布林', set({ shared: { shop: 'no' } }), 'shared'],
];

for (const [name, mutate, field] of BAD) {
  test(`bad-entry：${name}`, async () => {
    const entry = makeEntry();
    mutate(entry);
    const r = await check(entry);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'bad-entry');
    assert.ok(r.message.length > 0);
    assert.ok(r.detail.includes(field), `detail 要指出 ${field}，實際是：${r.detail}`);
  });
}

test('entry 不是物件也回 bad-entry，不丟例外', async () => {
  for (const entry of [null, undefined, 5, 'x', true, [], Symbol('x'), () => {}]) {
    const r = await check(entry);
    assert.equal(r.code, 'bad-entry', String(entry));
  }
});

test('欄位值很怪、讀取會出錯、沒給第二個參數，都不丟例外', async () => {
  const { checkFloorEntry } = await load();
  assert.equal((await check({ ...makeEntry(), floor: Symbol('x') })).code, 'bad-entry');
  assert.equal((await check({ ...makeEntry(), title: Object.create(null) })).code, 'bad-entry');
  assert.equal((await check({ ...makeEntry(), get floor() { throw new Error('讀不到'); } })).code, 'bad-entry');
  assert.equal(checkFloorEntry(makeEntry()).code, 'missing-service');
});

// ---- 版本、服務、順序 ----
test('module_api 2 回 api-unsupported', async () => {
  const r = await check({ ...makeEntry(), module_api: 2 });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'api-unsupported');
  assert.match(r.detail, /module_api.*2/);
});

test('required 有主程式沒有的服務回 missing-service', async () => {
  const r = await check({ ...makeEntry(), required: ['input', 'render', 'net'] });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'missing-service');
  assert.match(r.detail, /render/);
  assert.match(r.detail, /net/);
  assert.doesNotMatch(r.detail, /input/);
});

test('同時有多種問題時，回報順序在前的那一個', async () => {
  const both = { ...makeEntry(), module_api: 2, required: ['render'] };
  assert.equal((await check(both)).code, 'api-unsupported');
  assert.equal((await check({ ...both, title: '' })).code, 'bad-entry');
});

test('optional 缺的服務列在 missingOptional，仍然通過', async () => {
  const r = await check({ ...makeEntry(), optional: ['save', 'audio', 'net'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.missingOptional, ['audio', 'net']);
});

test('通過時帶回 shared 和 warnings', async () => {
  const r = await check({ ...makeEntry(), shared: { shop: false, nope: true } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.shared, { ...all(true), shop: false });
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /nope/);
});

// ---- resolveShared ----
test('resolveShared：undefined 全開，false 全關', async () => {
  const { resolveShared } = await load();
  assert.deepEqual(resolveShared(undefined), { ok: true, shared: all(true), warnings: [] });
  assert.deepEqual(resolveShared(false), { ok: true, shared: all(false), warnings: [] });
});

test('resolveShared：物件照寫的值，沒列的是 true', async () => {
  const { resolveShared } = await load();
  assert.deepEqual(resolveShared({}), { ok: true, shared: all(true), warnings: [] });
  assert.deepEqual(resolveShared({ 'quest-log': false, shop: false, audio: true }),
    { ok: true, shared: { ...all(true), 'quest-log': false, shop: false }, warnings: [] });
});

test('resolveShared：不認得的鍵只警告，不放進結果', async () => {
  const { resolveShared } = await load();
  const r = resolveShared({ sky: false, shop: false });
  assert.equal(r.ok, true);
  assert.deepEqual(r.shared, { ...all(true), shop: false });
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /sky/);
});

test('resolveShared：值不是布林，或整個型別不對', async () => {
  const { resolveShared } = await load();
  for (const bad of [true, 'all', '', [], null, 0, 1, { shop: 'no' }, { shop: 0 }, { shop: undefined }, { shop: null }, { sky: 'no' }]) {
    const r = resolveShared(bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.detail.includes('shared'), r.detail);
  }
});

// ---- 路石快捷傳送：清單名稱是 waystone-travel，舊名字 travel 還認得並提醒 ----
const RENAMED = /travel.*已經改名為.*waystone-travel/;

test('resolveShared：waystone-travel 能開能關，沒有提醒', async () => {
  const { resolveShared } = await load();
  assert.deepEqual(resolveShared({ 'waystone-travel': false }), { ok: true, shared: { ...all(true), 'waystone-travel': false }, warnings: [] });
  assert.deepEqual(resolveShared({ 'waystone-travel': true }), { ok: true, shared: all(true), warnings: [] });
  assert.equal(resolveShared(false).shared['waystone-travel'], false);
  assert.equal(resolveShared(undefined).shared['waystone-travel'], true);
});

test('resolveShared：舊名字 travel 照舊的意思生效，結果裡沒有 travel，並提醒已經改名', async () => {
  const { resolveShared } = await load();
  for (const value of [false, true]) {
    const r = resolveShared({ travel: value, shop: false });
    assert.equal(r.ok, true);
    assert.equal(r.shared['waystone-travel'], value);
    assert.ok(!Object.hasOwn(r.shared, 'travel'), '結果裡不該有舊名字');
    assert.equal(r.shared.shop, false);
    assert.equal(r.warnings.length, 1, r.warnings.join('|'));
    assert.match(r.warnings[0], RENAMED);
  }
});

test('resolveShared：新舊名字都寫了、值不同：以新名字為準，提醒說明', async () => {
  const { resolveShared } = await load();
  for (const shared of [{ travel: false, 'waystone-travel': true }, { 'waystone-travel': true, travel: false }]) {
    const r = resolveShared(shared);
    assert.equal(r.shared['waystone-travel'], true, JSON.stringify(shared));
    assert.equal(r.warnings.length, 1, r.warnings.join('|'));
    assert.match(r.warnings[0], RENAMED);
    assert.match(r.warnings[0], /以.*waystone-travel.*為準/);
  }
  const off = resolveShared({ travel: true, 'waystone-travel': false });
  assert.equal(off.shared['waystone-travel'], false);
});

test('resolveShared：新名字是列舉不到的屬性時當成沒寫，舊名字的值照舊生效；新名字只讀一次', async () => {
  const { resolveShared } = await load();
  const hidden = (oldValue, newValue) => Object.defineProperty({ travel: oldValue }, 'waystone-travel', { value: newValue });
  for (const [oldValue, newValue] of [[false, false], [false, true], [true, false], [false, 'bad']]) {
    const r = resolveShared(hidden(oldValue, newValue));
    assert.equal(r.ok, true);
    assert.equal(r.shared['waystone-travel'], oldValue, `舊 ${oldValue}、列舉不到的新 ${newValue}`);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0], /已當成寫了「waystone-travel」/);
  }
  let reads = 0;
  const flip = { travel: false, get 'waystone-travel'() { reads += 1; return reads > 1; } };
  const r = resolveShared(flip);
  assert.equal(reads, 1, '新名字的值只讀一次');
  assert.equal(r.shared['waystone-travel'], false);
  assert.match(r.warnings[0], /請改寫新名字。$/);
  assert.doesNotMatch(r.warnings[0], /值不同/);
});

test('resolveShared：新舊名字都寫了、值相同：照寫的值，仍然提醒已經改名', async () => {
  const { resolveShared } = await load();
  for (const value of [true, false]) {
    const r = resolveShared({ travel: value, 'waystone-travel': value });
    assert.equal(r.shared['waystone-travel'], value);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0], RENAMED);
  }
});

test('resolveShared：舊名字 travel 的值不是布林：和其他名稱一樣被拒', async () => {
  const { resolveShared } = await load();
  const r = resolveShared({ travel: 'no' });
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes('shared.travel'), r.detail);
});

test('完整的描述檔檢查裡，shared 只解讀一次：每次讀到的值不同時，用的是第一次讀到的', async () => {
  let reads = 0;
  const entry = makeEntry();
  entry.shared = { travel: false, get 'waystone-travel'() { reads += 1; return reads > 1; } };
  const r = await check(entry);
  assert.equal(r.ok, true);
  assert.equal(reads, 1);
  assert.equal(r.shared['waystone-travel'], false);
  assert.ok(!r.warnings.some((text) => text.includes('值不同')), r.warnings.join('|'));
});

test('shared 寫錯仍然排在 module_api 和缺服務之前回報', async () => {
  const entry = makeEntry();
  entry.shared = { shop: 'no' };
  entry.module_api = 999;
  entry.required = ['no-such-service'];
  const r = await check(entry);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'bad-entry');
  assert.match(r.detail, /shared\.shop/);
});

test('樓層描述檔寫舊名字 travel：通過、照舊生效、提醒走描述檔警告', async () => {
  const entry = makeEntry();
  entry.shared = { travel: false };
  const r = await check(entry);
  assert.equal(r.ok, true);
  assert.equal(r.shared['waystone-travel'], false);
  assert.ok(!Object.hasOwn(r.shared, 'travel'));
  assert.equal(r.warnings.filter((w) => RENAMED.test(w)).length, 1, r.warnings.join('|'));
  const clean = makeEntry();
  clean.shared = { 'waystone-travel': false };
  const c = await check(clean);
  assert.equal(c.shared['waystone-travel'], false);
  assert.deepEqual(c.warnings, []);
});

test('清單名稱對目錄名的對照表：只有一筆 waystone-travel → travel，名稱都在清單裡，目錄真的存在', async () => {
  const { SHARED_SYSTEMS, SHARED_DIR_NAMES } = await load();
  assert.deepEqual(SHARED_DIR_NAMES, { 'waystone-travel': 'travel' });
  for (const name of Object.keys(SHARED_DIR_NAMES)) assert.ok(SHARED_SYSTEMS.includes(name), name);
  const dirs = await sharedDirs();
  for (const dir of Object.values(SHARED_DIR_NAMES)) assert.ok(dirs.includes(dir), `docs/shared/${dir} 不存在`);
});

test('目錄比對：照對照表換回目錄名，waystone-travel 不算「不見了」、travel 目錄不算「沒分類」，兩種模式都過', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const result = compareSharedDirs([...dirOf(systems, dirNames), ...Object.keys(notMounted)], systems, notMounted, dirNames);
  assert.deepEqual(result, { undecided: [], missing: [] });
  for (const strict of [false, true]) {
    const t = fakeT();
    reportSharedDirs(t, result, strict);
    assert.deepEqual(t.lines, []);
  }
  // 真實的目錄：這兩個名字不能出現在提醒裡
  const real = compareSharedDirs(await sharedDirs(), systems, notMounted, dirNames);
  assert.ok(!real.missing.includes('waystone-travel') && !real.missing.includes('travel'), JSON.stringify(real));
  assert.ok(!real.undecided.includes('travel'), JSON.stringify(real));
});

// ---- 不改動輸入、限制 ----
test('凍結的輸入不出錯，內容沒被改', async () => {
  const entry = makeEntry();
  entry.shared = { shop: false, nope: false };
  const deepFreeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o); };
  deepFreeze(entry);
  const before = JSON.stringify(entry);
  const { load: sceneLoad } = entry.scenes.town;
  assert.equal((await check(entry)).ok, true);
  assert.equal(JSON.stringify(entry), before);
  assert.equal(entry.scenes.town.load, sceneLoad);
});

test('檢查模組是純函式，不碰頁面也不引用其他模組', () => {
  const src = readFileSync(new URL('../descriptor.js', import.meta.url), 'utf8');
  for (const word of ['document', 'window', 'import ']) assert.ok(!src.includes(word), word);
});

// ---- 清單要跟得上 docs/shared/ ----
const NOT_MOUNTED_NAMES = ['sky', 'near-weather', 'avatar', 'models', 'outline', 'anime', 'sword-trail', 'town-life', 'water', 'ground-warn', 'elite', 'group-photo', 'fps-meter', 'status-hud', 'feel', 'camera', 'dynres', 'seed-port', 'phone',
  'shell', 'aincrad-ui', 'aincrad-hud', 'aincrad-save', 'almanac', 'assets', 'desktop-input', 'acceptance', 'winter-christmas-pack'];

const sharedDirs = async () => {
  const { readdirSync } = await import('node:fs');
  return readdirSync(new URL('../../', import.meta.url), { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => d.name);
};

test('waystone-travel、burst 在開關清單裡，可以由樓層關掉；feel 不在；清單裡沒有舊名字 travel', async () => {
  const { SHARED_SYSTEMS, resolveShared } = await load();
  assert.ok(!SHARED_SYSTEMS.includes('travel'));
  for (const name of ['waystone-travel', 'burst']) {
    assert.ok(SHARED_SYSTEMS.includes(name), name);
    const r = resolveShared({ [name]: false });
    assert.equal(r.shared[name], false);
    assert.deepEqual(r.warnings, []);
  }
  assert.ok(!SHARED_SYSTEMS.includes('feel'));
});

test('明確不列的名單：內容和每一項的原因', async () => {
  const { NOT_MOUNTED } = await load();
  assert.deepEqual(Object.keys(NOT_MOUNTED).sort(), [...NOT_MOUNTED_NAMES].sort());
  for (const [name, reason] of Object.entries(NOT_MOUNTED)) {
    assert.ok(typeof reason === 'string' && reason.length > 0, name);
  }
});

// 比對 docs/shared/ 的目錄和兩份清單，只回傳結果、不丟錯：
// undecided 是目錄有、兩份清單都沒有的；missing 是清單有、目錄卻不存在的
// dirNames：清單名稱 → 目錄名的對照表；沒列在表裡的名稱，目錄名就是名稱本身
const compareSharedDirs = (dirs, systems, notMounted, dirNames = {}) => {
  const listed = [...systems.map((n) => dirNames[n] ?? n), ...Object.keys(notMounted)];
  return {
    undecided: dirs.filter((d) => !listed.includes(d)),
    missing: listed.filter((n) => !dirs.includes(n)),
  };
};

// 別人新增共用目錄不該讓主程式的測試變紅，所以預設只提醒；
// 改主程式的人在送出前設 SHELL_STRICT_SHARED_DIRS=1，同樣的情況才會失敗
const isStrictSharedDirs = (env) => env.SHELL_STRICT_SHARED_DIRS === '1';

const reportSharedDirs = (t, { undecided, missing }, strict) => {
  const lines = [];
  if (undecided.length) {
    lines.push(`docs/shared/ 有還沒分類的目錄：${undecided.join('、')}。主程式不會掛載它們；`
      + '要掛載請補進 docs/shared/shell/descriptor.js 的 SHARED_SYSTEMS，確定不掛載請補進同一個檔案的 NOT_MOUNTED。');
  }
  if (missing.length) {
    lines.push(`docs/shared/shell/descriptor.js 的 SHARED_SYSTEMS 或 NOT_MOUNTED 列了已經不存在的目錄：${missing.join('、')}。請從清單拿掉。`);
  }
  if (!lines.length) return;
  if (strict) assert.fail(lines.join('\n'));
  for (const line of lines) t.diagnostic(line);
};

test('docs/shared/ 的每個目錄都決定過：在清單或不列名單，恰好其中一個（預設只提醒）', async (t) => {
  const { SHARED_SYSTEMS, NOT_MOUNTED, SHARED_DIR_NAMES } = await load();
  const dirs = await sharedDirs();
  assert.ok(dirs.includes('shell'), '讀到的不是 docs/shared/');
  reportSharedDirs(t, compareSharedDirs(dirs, SHARED_SYSTEMS, NOT_MOUNTED, SHARED_DIR_NAMES ?? {}), isStrictSharedDirs(process.env));
  const listed = [...SHARED_SYSTEMS.map((n) => SHARED_DIR_NAMES?.[n] ?? n), ...Object.keys(NOT_MOUNTED)];
  assert.equal(new Set(listed).size, listed.length, '同一個名稱出現兩次');
});

// ---- 目錄比對：預設只提醒，嚴格模式才失敗 ----
const fakeT = () => {
  const lines = [];
  return { lines, diagnostic: (text) => lines.push(String(text)) };
};
const REAL_LISTS = async () => {
  const { SHARED_SYSTEMS, NOT_MOUNTED, SHARED_DIR_NAMES } = await load();
  return { systems: SHARED_SYSTEMS, notMounted: NOT_MOUNTED, dirNames: SHARED_DIR_NAMES ?? {} };
};
// 清單上每個名稱對應的目錄名
const dirOf = (systems, dirNames) => systems.map((n) => dirNames[n] ?? n);

test('目錄比對：多出一個沒分類的目錄，抓得到「多出來的」', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const dirs = [...dirOf(systems, dirNames), ...Object.keys(notMounted), 'brand-new-system'];
  assert.deepEqual(compareSharedDirs(dirs, systems, notMounted, dirNames), { undecided: ['brand-new-system'], missing: [] });
});

test('目錄比對：少了清單上有的目錄，抓得到「不見了的」', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const dirs = [...dirOf(systems, dirNames), ...Object.keys(notMounted)].filter((d) => d !== 'shop');
  assert.deepEqual(compareSharedDirs(dirs, systems, notMounted, dirNames), { undecided: [], missing: ['shop'] });
});

test('目錄比對：預設模式遇到多出來的目錄，通過並印出提醒（寫出目錄名和要補的檔案）', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const t = fakeT();
  const result = compareSharedDirs([...dirOf(systems, dirNames), ...Object.keys(notMounted), 'brand-new-system'], systems, notMounted, dirNames);
  reportSharedDirs(t, result, false);
  assert.equal(t.lines.length, 1);
  assert.match(t.lines[0], /brand-new-system/);
  assert.match(t.lines[0], /descriptor\.js/);
  assert.match(t.lines[0], /SHARED_SYSTEMS/);
  assert.match(t.lines[0], /NOT_MOUNTED/);
});

test('目錄比對：嚴格模式遇到多出來的目錄，失敗', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const result = compareSharedDirs([...dirOf(systems, dirNames), ...Object.keys(notMounted), 'brand-new-system'], systems, notMounted, dirNames);
  assert.throws(() => reportSharedDirs(fakeT(), result, true), /brand-new-system/);
});

test('目錄比對：預設模式遇到不見了的目錄，通過並印出提醒', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const t = fakeT();
  const result = compareSharedDirs([...dirOf(systems, dirNames), ...Object.keys(notMounted)].filter((d) => d !== 'shop'), systems, notMounted, dirNames);
  reportSharedDirs(t, result, false);
  assert.equal(t.lines.length, 1);
  assert.match(t.lines[0], /shop/);
  assert.match(t.lines[0], /descriptor\.js/);
});

test('目錄比對：嚴格模式遇到不見了的目錄，失敗', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const result = compareSharedDirs([...dirOf(systems, dirNames), ...Object.keys(notMounted)].filter((d) => d !== 'shop'), systems, notMounted, dirNames);
  assert.throws(() => reportSharedDirs(fakeT(), result, true), /shop/);
});

test('目錄比對：兩種模式遇到齊全的目錄都不印提醒、不失敗', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const result = compareSharedDirs([...dirOf(systems, dirNames), ...Object.keys(notMounted)], systems, notMounted, dirNames);
  for (const strict of [false, true]) {
    const t = fakeT();
    reportSharedDirs(t, result, strict);
    assert.deepEqual(t.lines, []);
  }
});

test('目錄比對：現在真實的目錄，預設模式一定通過；嚴格模式通過的條件是清單齊全', async () => {
  const { systems, notMounted, dirNames } = await REAL_LISTS();
  const result = compareSharedDirs(await sharedDirs(), systems, notMounted, dirNames);
  // 別人新增目錄時清單會暫時不齊，這項測試本身不能因此變紅，所以不寫死「現在是齊的」。
  // 這裡用假的 t：真的提醒由上面檢查真實目錄的那一項印，這一項再印一次只會讓同一句提醒出現兩次
  assert.doesNotThrow(() => reportSharedDirs(fakeT(), result, false));
  const incomplete = result.undecided.length > 0 || result.missing.length > 0;
  if (incomplete) assert.throws(() => reportSharedDirs(fakeT(), result, true));
  else assert.doesNotThrow(() => reportSharedDirs(fakeT(), result, true));
});

test('嚴格模式只看環境變數 SHELL_STRICT_SHARED_DIRS 是不是 1', () => {
  assert.equal(isStrictSharedDirs({}), false);
  assert.equal(isStrictSharedDirs({ SHELL_STRICT_SHARED_DIRS: '' }), false);
  assert.equal(isStrictSharedDirs({ SHELL_STRICT_SHARED_DIRS: '0' }), false);
  assert.equal(isStrictSharedDirs({ SHELL_STRICT_SHARED_DIRS: '1' }), true);
});

test('原因寫「主程式直接使用」的目錄，主程式的程式裡真的有引用', async () => {
  const { readdirSync } = await import('node:fs');
  const { NOT_MOUNTED } = await load();
  const root = new URL('../', import.meta.url);
  // 只看主程式自己的程式；測試、範例和名單本身不算
  const sources = ['', 'services/', 'adapters/'].flatMap((dir) => readdirSync(new URL(dir, root))
    .filter((name) => name.endsWith('.js') && name !== 'descriptor.js')
    .map((name) => readFileSync(new URL(dir + name, root), 'utf8')));
  const claimed = Object.keys(NOT_MOUNTED).filter((name) => NOT_MOUNTED[name].includes('主程式直接使用'));
  assert.ok(claimed.length > 0);
  for (const name of claimed) {
    // 要是引號裡的相對路徑（import 或資源網址），只在註解裡提到名稱不算
    const path = new RegExp(`['"\`](\\.\\./)+${name}/`);
    assert.ok(sources.some((src) => path.test(src)), `${name} 寫著主程式直接使用，但沒有引用`);
  }
});

// ---- 任務頁和地圖頁的資料：quests 和 zones 是選填，外形錯才擋 ----

const QUEST = { floor: 7, id: 'first-errand', title: '第一件差事', steps: [{ id: 'accept' }, { id: 'report' }] };

test('quests 和 zones 沒寫：照常通過', async () => {
  const r = await check(makeEntry());
  assert.equal(r.ok, true, r.detail);
});

test('quests 外形對：通過', async () => {
  const r = await check({ ...makeEntry(), quests: [QUEST] });
  assert.equal(r.ok, true, r.detail);
});

test('quests 不是陣列：bad-entry', async () => {
  const r = await check({ ...makeEntry(), quests: { id: 'first-errand' } });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'bad-entry');
  assert.match(r.detail, /quests/);
});

test('quests 的一筆不是物件：bad-entry', async () => {
  const r = await check({ ...makeEntry(), quests: ['first-errand'] });
  assert.equal(r.code, 'bad-entry');
  assert.match(r.detail, /quests\[0\]/);
});

test('quests 的 id 不是非空字串（空字串或缺少）：bad-entry', async () => {
  assert.equal((await check({ ...makeEntry(), quests: [{ ...QUEST, id: '' }] })).code, 'bad-entry');
  assert.equal((await check({ ...makeEntry(), quests: [{ title: '沒有 ID', steps: [] }] })).code, 'bad-entry');
});

test('quests 的 title 有寫但不是字串、steps 有寫但不是陣列：bad-entry', async () => {
  assert.equal((await check({ ...makeEntry(), quests: [{ ...QUEST, title: 3 }] })).code, 'bad-entry');
  assert.equal((await check({ ...makeEntry(), quests: [{ ...QUEST, steps: 'accept' }] })).code, 'bad-entry');
});

test('quests 的細部格式不在這裡檢查：步驟內容錯也只看外形（留給任務頁）', async () => {
  const r = await check({ ...makeEntry(), quests: [{ id: 'x', steps: [{}] }] });
  assert.equal(r.ok, true, r.detail);
});

test('zones 寫對：通過', async () => {
  const r = await check({ ...makeEntry(), zones: { 'town-a': '南門鎮', 'cave-b': '東側礦坑' } });
  assert.equal(r.ok, true, r.detail);
});

test('zones 是陣列：bad-entry', async () => {
  const r = await check({ ...makeEntry(), zones: ['南門鎮'] });
  assert.equal(r.code, 'bad-entry');
  assert.match(r.detail, /zones/);
});

test('zones 的鍵不合格（大寫）：bad-entry，說明點名那個鍵', async () => {
  const r = await check({ ...makeEntry(), zones: { 'Town-A': '南門鎮' } });
  assert.equal(r.code, 'bad-entry');
  assert.match(r.detail, /Town-A/);
});

test('zones 的值不是字串或是空字串：bad-entry', async () => {
  assert.equal((await check({ ...makeEntry(), zones: { 'town-a': 3 } })).code, 'bad-entry');
  assert.equal((await check({ ...makeEntry(), zones: { 'town-a': '' } })).code, 'bad-entry');
});

// ---- 不認得的頂層欄位：不檢查，也不擋 ----
test('描述檔多寫了不認得的頂層欄位：不擋，也不影響結果', async () => {
  for (const extra of ['x', true, 3, { a: 1 }, null]) {
    const result = await check({ ...makeEntry(), made_up_field: extra });
    assert.equal(result.ok, true, JSON.stringify(extra));
    assert.deepEqual(result.warnings, [], JSON.stringify(extra));
  }
});

// ---- almanac 欄位：只檢查外形（曆書服務的開關和設定）----
test('almanac 欄位：沒寫、布林、物件都通過', async () => {
  for (const almanac of [undefined, true, false, {}, { holidays: false }]) {
    const entry = { ...makeEntry(), almanac };
    if (almanac === undefined) delete entry.almanac;
    assert.equal((await check(entry)).ok, true, JSON.stringify(almanac));
  }
});

test('almanac 欄位：不是布林也不是物件，回 bad-entry 並指出欄位', async () => {
  for (const almanac of [null, 0, 1, 'off', [], () => {}]) {
    const result = await check({ ...makeEntry(), almanac });
    assert.equal(result.ok, false, String(almanac));
    assert.equal(result.code, 'bad-entry');
    assert.match(result.detail, /almanac/);
  }
});

test('descriptor.js 不引用其他模組', () => {
  const source = readFileSync(new URL('../descriptor.js', import.meta.url), 'utf8');
  assert.deepEqual(source.match(/^\s*import\s.*$/gm) ?? [], []);
});

// ---- uses_settings：樓層列出「我有照做的設定」----
const withUses = (floorLevel, ...sceneLevels) => {
  const entry = makeEntry();
  entry.scenes = { town: { ...entry.scenes.town }, arena: { title: '競技場', safe_point: 'gate', load: () => {} } };
  if (floorLevel !== undefined) entry.uses_settings = floorLevel;
  const [town, arena] = sceneLevels;
  if (town !== undefined) entry.scenes.town.uses_settings = town;
  if (arena !== undefined) entry.scenes.arena.uses_settings = arena;
  return entry;
};

test('uses_settings：可以列的六個鍵匯出', async () => {
  const mod = await load();
  assert.deepEqual(mod.SETTING_KEYS, ['quality', 'observeMode', 'minimap', 'audioMuted', 'audioEffects', 'audioAmbient']);
});

test('uses_settings：兩邊都沒寫，每個場景都是空陣列（都沒有照做）', async () => {
  const r = await check(withUses());
  assert.equal(r.ok, true);
  assert.deepEqual(r.usesSettings, { town: [], arena: [] });
  assert.deepEqual(r.warnings, []);
});

test('uses_settings：寫在樓層，每個場景都用它', async () => {
  const r = await check(withUses(['quality', 'audioMuted']));
  assert.deepEqual(r.usesSettings, { town: ['quality', 'audioMuted'], arena: ['quality', 'audioMuted'] });
});

test('uses_settings：寫在場景，只有那個場景用，別的場景是空陣列', async () => {
  const r = await check(withUses(undefined, ['minimap']));
  assert.deepEqual(r.usesSettings, { town: ['minimap'], arena: [] });
});

test('uses_settings：兩邊都有，場景優先；場景寫空陣列也算有寫', async () => {
  const r = await check(withUses(['quality', 'minimap'], ['audioMuted'], []));
  assert.deepEqual(r.usesSettings, { town: ['audioMuted'], arena: [] });
  const r2 = await check(withUses(['quality'], ['observeMode']));
  assert.deepEqual(r2.usesSettings, { town: ['observeMode'], arena: ['quality'] });
});

test('uses_settings：格式錯回 bad-entry，指出是哪一個欄位', async () => {
  for (const bad of ['quality', {}, 5, null, true, [1], ['quality', null], [['quality']], [undefined]]) {
    const r = await check(withUses(bad));
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.equal(r.code, 'bad-entry');
    assert.match(r.detail, /^uses_settings 要是字串陣列，收到 /, JSON.stringify(bad));
    const s = await check(withUses(undefined, bad));
    assert.equal(s.ok, false, JSON.stringify(bad));
    assert.match(s.detail, /^scenes\.town\.uses_settings 要是字串陣列，收到 /, JSON.stringify(bad));
  }
  // 陣列的空位也要抓到
  const holes = [];
  holes[1] = 'quality';
  assert.equal((await check(withUses(holes))).ok, false);
});

test('uses_settings：不認得的鍵不擋，放進提醒，也不會出現在結果裡', async () => {
  const r = await check(withUses(['quality', 'sparkle', 'minimap']));
  assert.equal(r.ok, true);
  assert.deepEqual(r.usesSettings, { town: ['quality', 'minimap'], arena: ['quality', 'minimap'] });
  assert.deepEqual(r.warnings, ['uses_settings 列了不認得的設定「sparkle」，已忽略。']);
});

test('uses_settings：場景裡的提醒指出是哪個場景', async () => {
  const r = await check(withUses(undefined, ['sparkle']));
  assert.equal(r.ok, true);
  assert.deepEqual(r.usesSettings.town, []);
  assert.deepEqual(r.warnings, ['scenes.town.uses_settings 列了不認得的設定「sparkle」，已忽略。']);
});

test('uses_settings：主程式自己處理的三個不用列，列了進提醒、不算照做', async () => {
  const r = await check(withUses(['skipIntro', 'reduceMotion', 'escMode', 'audioMuted']));
  assert.equal(r.ok, true);
  assert.deepEqual(r.usesSettings.town, ['audioMuted']);
  assert.deepEqual(r.warnings, [
    'uses_settings 列了「skipIntro」，這一項由主程式自己處理，不用列，已忽略。',
    'uses_settings 列了「reduceMotion」，這一項由主程式自己處理，不用列，已忽略。',
    'uses_settings 列了「escMode」，這一項由主程式自己處理，不用列，已忽略。',
  ]);
});

test('uses_settings：重複的鍵去掉，順序照第一次出現；重複不算提醒', async () => {
  const r = await check(withUses(['audioMuted', 'quality', 'audioMuted', 'quality']));
  assert.deepEqual(r.usesSettings.town, ['audioMuted', 'quality']);
  assert.deepEqual(r.warnings, []);
  // 同一個不認得的鍵重複，提醒只有一筆
  const r2 = await check(withUses(['x', 'x']));
  assert.equal(r2.warnings.length, 1);
});

test('uses_settings：不改動描述檔，結果是新的陣列', async () => {
  const entry = withUses(['quality', 'quality', 'x']);
  const before = [...entry.uses_settings];
  const r = await check(entry);
  assert.deepEqual(entry.uses_settings, before);
  r.usesSettings.town.push('minimap');
  assert.notEqual(r.usesSettings.town, r.usesSettings.arena);
  assert.deepEqual(r.usesSettings.arena, ['quality']);
  assert.deepEqual((await check(entry)).usesSettings.town, ['quality']);
});

test('uses_settings：場景 ID 取名叫 constructor 也查得到，不會碰到物件本身的東西', async () => {
  const entry = makeEntry();
  entry.entry = 'constructor';
  entry.scenes = { constructor: { title: 'x', safe_point: 'gate', load: () => {}, uses_settings: ['quality'] } };
  const r = await check(entry);
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.usesSettings), ['constructor']);
  assert.deepEqual(r.usesSettings.constructor, ['quality']);
});

// ---- legacy_skip_login：單層頁用什麼參數略過登入（選填，樓層層級）----
const withSkip = (value) => ({ ...makeEntry(), legacy_skip_login: value });

test('legacy_skip_login：沒寫就是沒有（結果是 null）', async () => {
  assert.equal((await check(makeEntry())).legacySkipLogin, null);
});

test('legacy_skip_login：合格的形狀收，結果是複製出來的物件', async () => {
  const entry = withSkip({ linkstart: '0' });
  const r = await check(entry);
  assert.equal(r.ok, true);
  assert.deepEqual(r.legacySkipLogin, { linkstart: '0' });
  assert.notEqual(r.legacySkipLogin, entry.legacy_skip_login, '不和描述檔共用');
  r.legacySkipLogin.linkstart = 'x';
  assert.equal(entry.legacy_skip_login.linkstart, '0');
  assert.deepEqual((await check(withSkip({ nolinkstart: '1', mode: 'plain' }))).legacySkipLogin, { nolinkstart: '1', mode: 'plain' });
  assert.deepEqual((await check(withSkip({}))).legacySkipLogin, {});
});

test('legacy_skip_login：形狀不對回 bad-entry，指出是這個欄位', async () => {
  const sparse = []; sparse[1] = 'x';
  for (const bad of ['linkstart=0', 0, 5, null, true, [], ['linkstart', '0'], sparse, () => {}]) {
    const r = await check(withSkip(bad));
    assert.equal(r.ok, false, String(bad));
    assert.equal(r.code, 'bad-entry', String(bad));
    assert.match(r.detail, /^legacy_skip_login 要是物件，收到 /, String(bad));
  }
});

test('legacy_skip_login：值不是非空字串（空字串、數字、null、布林、物件）回 bad-entry，指出是哪一個鍵', async () => {
  for (const bad of ['', 0, 1, null, undefined, true, {}, ['0']]) {
    const r = await check(withSkip({ linkstart: bad }));
    assert.equal(r.ok, false, String(bad));
    assert.equal(r.code, 'bad-entry');
    assert.match(r.detail, /^legacy_skip_login\.linkstart 要是非空字串，收到 /, String(bad));
  }
});

test('legacy_skip_login：鍵是空字串回 bad-entry', async () => {
  const r = await check(withSkip({ '': '0' }));
  assert.equal(r.ok, false);
  assert.equal(r.code, 'bad-entry');
  assert.match(r.detail, /^legacy_skip_login 的鍵要是非空字串/);
});

test('legacy_skip_login：寫在場景裡不算數（只有樓層層級）', async () => {
  const entry = makeEntry();
  entry.scenes.town.legacy_skip_login = { linkstart: '0' };
  assert.equal((await check(entry)).legacySkipLogin, null);
});
