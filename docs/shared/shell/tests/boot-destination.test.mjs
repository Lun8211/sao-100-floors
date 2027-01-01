// 開機時決定去哪裡：網址有寫樓層照網址；沒有就照存檔；都沒有進試驗用的預設樓層。純函式，不開頁面。
// 執行：node --test docs/shared/shell/tests/boot-destination.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideBootDestination, TRIAL_DEFAULT_FLOOR } from '../boot-destination.js';
import { resolveDestination } from '../registry.js';

const OPTS = { timeout: 5000 };

// 假的登錄表：鍵是樓層，值是 { entry, scenes }。查法和 registry.js 的 resolveDestination 一樣：
// 樓層只收整數；沒給場景用預設入口；給了沒登錄的場景是 null
const TABLE = {
  12: { entry: 'hall', scenes: ['hall'] },
  43: { entry: 'main', scenes: ['main'] },
  80: { entry: 'town', scenes: ['town', 'arena', 'yard'] },
};
const resolve = (floor, scene) => {
  const f = TABLE[floor];
  if (!f) return null;
  const omitted = scene === undefined || scene === null || scene === '';
  if (omitted) return { floor, scene: f.entry };
  return f.scenes.includes(scene) ? { floor, scene } : null;
};
const decide = (input) => decideBootDestination({ floorParam: null, sceneParam: null, saved: null, resolve, ...input });
const saved = (floor, resume = null) => ({ floor, resume });
const here = (floor, scene, from) => ({ ok: true, floor, scene, from });

test('試驗用的預設樓層是第 80 層', OPTS, () => {
  assert.equal(TRIAL_DEFAULT_FLOOR, 80);
});

// ── 網址有寫樓層：和以前完全一樣，不看存檔 ──

test('網址有樓層有場景：照網址，存檔記的是別的地方也不看', OPTS, () => {
  const s = saved(43, { floor: 43, scene: 'main', safe_point: 'main-gate' });
  assert.deepEqual(decide({ floorParam: '80', sceneParam: 'arena', saved: s }), here(80, 'arena', 'url'));
});

test('網址只有樓層：進那一層的預設入口，存檔的續玩位置也不看', OPTS, () => {
  const s = saved(80, { floor: 80, scene: 'yard', safe_point: 'yard-gate' });
  assert.deepEqual(decide({ floorParam: '80', saved: s }), here(80, 'town', 'url'));
});

test('網址的樓層寫成 080：當成第 80 層', OPTS, () => {
  assert.deepEqual(decide({ floorParam: '080', sceneParam: 'yard' }), here(80, 'yard', 'url'));
});

test('網址有樓層、場景沒登錄：進那一層的預設入口', OPTS, () => {
  assert.deepEqual(decide({ floorParam: '80', sceneParam: 'nope', saved: saved(43) }), here(80, 'town', 'url'));
});

test('網址的樓層沒登錄：去不了，帶樓層編號，不看存檔', OPTS, () => {
  const r = decide({ floorParam: '12345', sceneParam: 'x', saved: saved(80) });
  assert.deepEqual(r, { ok: false, reason: 'unknown-destination', floor: 12345, from: 'url' });
  assert.deepEqual(decide({ floorParam: '7', saved: saved(80) }), { ok: false, reason: 'unknown-destination', floor: 7, from: 'url' });
});

test('網址的樓層不是整串數字：去不了，樓層是 null', OPTS, () => {
  for (const bad of ['80abc', '80.5', ' 80', '80 ', '', '-1', '1e2', 'abc', '８０']) {
    assert.deepEqual(decide({ floorParam: bad, saved: saved(80) }), { ok: false, reason: 'unknown-destination', floor: null, from: 'url' }, JSON.stringify(bad));
  }
});

// ── 網址沒有寫樓層：照存檔 ──

test('存檔的目前樓層登錄了，續玩位置是同一層而且場景登錄了：進那個場景', OPTS, () => {
  assert.deepEqual(decide({ saved: saved(80, { floor: 80, scene: 'yard', safe_point: 'yard-gate' }) }), here(80, 'yard', 'save'));
  assert.deepEqual(decide({ saved: saved(80, { floor: 80, scene: 'arena', safe_point: null }) }), here(80, 'arena', 'save'));
});

test('續玩位置記的是別層：不用它，進存檔目前樓層的預設入口', OPTS, () => {
  assert.deepEqual(decide({ saved: saved(80, { floor: 43, scene: 'main', safe_point: 'main-gate' }) }), here(80, 'town', 'save'));
});

test('沒有續玩位置、續玩位置的場景是 null：進存檔目前樓層的預設入口', OPTS, () => {
  assert.deepEqual(decide({ saved: saved(80, null) }), here(80, 'town', 'save'));
  assert.deepEqual(decide({ saved: saved(80, { floor: 80, scene: null, safe_point: null }) }), here(80, 'town', 'save'));
});

test('續玩位置的場景已經不在登錄表：進存檔目前樓層的預設入口', OPTS, () => {
  assert.deepEqual(decide({ saved: saved(80, { floor: 80, scene: 'removed', safe_point: 'x' }) }), here(80, 'town', 'save'));
});

test('續玩位置格式壞掉（不是物件、場景不是字串）：當成沒有，進預設入口', OPTS, () => {
  for (const resume of ['yard', 5, [], { floor: 80, scene: 7 }, { floor: 80, scene: { a: 1 } }, { scene: 'yard' }]) {
    assert.deepEqual(decide({ saved: saved(80, resume) }), here(80, 'town', 'save'), JSON.stringify(resume));
  }
});

test('存檔的目前樓層不在登錄表：去不了，原因是還沒接入，帶樓層編號，來源是存檔', OPTS, () => {
  assert.deepEqual(decide({ saved: saved(55, { floor: 55, scene: 'main', safe_point: null }) }), { ok: false, reason: 'unregistered-floor', floor: 55, from: 'save' });
});

test('存檔的目前樓層不在登錄表時，帶了場景參數也不改去別的樓層', OPTS, () => {
  assert.deepEqual(decide({ sceneParam: 'town', saved: saved(55) }), { ok: false, reason: 'unregistered-floor', floor: 55, from: 'save' });
});

// ── 沒有存檔 ──

test('沒有存檔：進試驗用的預設樓層的預設入口，來源是預設', OPTS, () => {
  assert.deepEqual(decide({}), here(80, 'town', 'default'));
  assert.deepEqual(decide({ saved: null }), here(80, 'town', 'default'));
});

test('存檔的樓層不是整數（讀壞了）：當成沒有存檔', OPTS, () => {
  for (const floor of [undefined, null, NaN, '80', 80.5, Infinity, {}]) {
    assert.deepEqual(decide({ saved: { floor, resume: null } }), here(80, 'town', 'default'), String(floor));
  }
  assert.deepEqual(decide({ saved: 'x' }), here(80, 'town', 'default'));
});

test('預設樓層自己也不在登錄表：去不了，來源是預設', OPTS, () => {
  const r = decide({ defaultFloor: 99 });
  assert.deepEqual(r, { ok: false, reason: 'unregistered-floor', floor: 99, from: 'default' });
});

test('預設樓層可以換（測試用）', OPTS, () => {
  assert.deepEqual(decide({ defaultFloor: 43 }), here(43, 'main', 'default'));
});

// ── 只有場景參數、沒有樓層 ──

test('只有場景參數、有存檔：套在存檔的樓層上，蓋過續玩位置的場景', OPTS, () => {
  assert.deepEqual(decide({ sceneParam: 'arena', saved: saved(80, { floor: 80, scene: 'yard', safe_point: null }) }), here(80, 'arena', 'save'));
});

test('只有場景參數、那一層沒有這個場景：進預設入口，不用續玩位置的場景', OPTS, () => {
  assert.deepEqual(decide({ sceneParam: 'nope', saved: saved(80, { floor: 80, scene: 'yard', safe_point: null }) }), here(80, 'town', 'save'));
});

test('只有場景參數、沒有存檔：套在預設樓層上；套不上就進預設入口', OPTS, () => {
  assert.deepEqual(decide({ sceneParam: 'yard' }), here(80, 'yard', 'default'));
  assert.deepEqual(decide({ sceneParam: 'nope' }), here(80, 'town', 'default'));
});

test('場景參數是空字串：當成沒給', OPTS, () => {
  assert.deepEqual(decide({ sceneParam: '', saved: saved(80, { floor: 80, scene: 'yard', safe_point: null }) }), here(80, 'yard', 'save'));
});

// ── 其他 ──

test('不改傳進來的資料，同樣的輸入每次同樣的結果，回傳的物件凍住', OPTS, () => {
  const s = Object.freeze({ floor: 80, resume: Object.freeze({ floor: 80, scene: 'yard', safe_point: 'yard-gate' }) });
  const a = decide({ saved: s });
  const b = decide({ saved: s });
  assert.deepEqual(a, b);
  assert.equal(Object.isFrozen(a), true);
  assert.deepEqual(s, { floor: 80, resume: { floor: 80, scene: 'yard', safe_point: 'yard-gate' } });
});

test('登錄表查目的地的函式丟錯：不往外丟，當成查不到', OPTS, () => {
  const boom = () => { throw new Error('壞了'); };
  assert.deepEqual(decideBootDestination({ floorParam: '80', sceneParam: null, saved: null, resolve: boom }), { ok: false, reason: 'unknown-destination', floor: 80, from: 'url' });
});

test('用真的登錄表：沒有樓層、沒有存檔進第 80 層城鎮；存檔停在第 80 層小院進小院', OPTS, () => {
  const real = (input) => decideBootDestination({ floorParam: null, sceneParam: null, saved: null, resolve: resolveDestination, ...input });
  assert.deepEqual(real({}), here(80, 'town', 'default'));
  assert.deepEqual(real({ saved: saved(80, { floor: 80, scene: 'yard', safe_point: 'yard-gate' }) }), here(80, 'yard', 'save'));
  assert.deepEqual(real({ saved: saved(12, { floor: 12, scene: null, safe_point: null }) }), { ok: false, reason: 'unregistered-floor', floor: 12, from: 'save' });
});

test('登錄表查法比較寬鬆（什麼場景都收）時，續玩位置的場景不是字串一樣不用它', OPTS, () => {
  const lenient = (floor, scene) => ({ floor, scene: scene ?? 'entry' });
  for (const scene of [7, { a: 1 }, true, ['yard']]) {
    const r = decideBootDestination({ floorParam: null, sceneParam: null, saved: { floor: 80, resume: { floor: 80, scene, safe_point: null } }, resolve: lenient });
    assert.deepEqual(r, here(80, 'entry', 'save'), JSON.stringify(scene));
  }
});
