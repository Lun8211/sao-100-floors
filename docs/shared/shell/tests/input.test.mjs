// 主程式的鍵盤路由：錯誤畫面和系統選單要能只用鍵盤操作。
// 輸入服務和介面用真的，文件和視窗用假的；瀏覽器實際怎麼移動焦點驗不到。
// 執行：node --test docs/shared/shell/tests/input.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputService } from '../services/input.js';
import { createTouchService } from '../services/touch.js';
import { createShellUi } from '../ui.js';

// 只認得這裡用得到的選擇器：#id、.class、tag、[attr]、:not([attr])、空格（後代）和逗號
function matchesOne(el, simple) {
  const parts = simple.match(/:not\(\[[\w-]+\]\)|\[[\w-]+\]|[#.]?[\w-]+/g) ?? [];
  return parts.every((p) => {
    if (p.startsWith(':not(')) return !el.has(p.slice(6, -2));
    if (p.startsWith('[')) return el.has(p.slice(1, -1));
    if (p.startsWith('#')) return el.attrs.id === p.slice(1);
    if (p.startsWith('.')) return el.className.split(' ').includes(p.slice(1));
    return el.tag === p;
  });
}
function matches(el, selector) {
  return selector.split(',').some((one) => {
    const chain = one.trim().split(/\s+/);
    if (!matchesOne(el, chain.pop())) return false;
    let node = el.parent;
    while (chain.length && node) {
      if (matchesOne(node, chain[chain.length - 1])) chain.pop();
      node = node.parent;
    }
    return !chain.length;
  });
}

class FakeElement {
  constructor(tag, attrs = {}) {
    Object.assign(this, { tag, attrs: {}, children: [], listeners: {}, className: '', parent: null });
    this.classList = { add() {}, remove() {} };
    for (const [k, v] of Object.entries(attrs)) this.setAttribute(k, v);
  }
  has(name) { return name in this.attrs; }
  get hidden() { return this.has('hidden'); }
  set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  adopt(kids) { for (const k of kids) if (typeof k !== 'string') k.parent = this; return kids; }
  append(...kids) { this.children.push(...this.adopt(kids)); }
  replaceChildren(...kids) { this.children = this.adopt([...kids]); }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this.children = [String(v)]; }
  *walk() { for (const c of this.children) if (typeof c !== 'string') { yield c; yield* c.walk(); } }
  querySelector(selector) { return [...this.walk()].find((e) => matches(e, selector)) ?? null; }
  closest(selector) { for (let e = this; e; e = e.parent) if (matches(e, selector)) return e; return null; }
  focus() { globalThis.document.activeElement = this; }
  get open() { return this.has('open'); }
  showModal() { this.setAttribute('open', ''); }
  close() { delete this.attrs.open; }
  click() { for (const fn of this.listeners.click ?? []) fn({ target: this }); }
}

function setup(t) {
  const listeners = new Map();
  const win = {
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn); },
  };
  const body = new FakeElement('body');
  const root = new FakeElement('div', { id: 'shell-ui' });
  body.append(root);
  const doc = {
    activeElement: body,
    pointerLockElement: null,
    createElement: (tag) => new FakeElement(tag),
    querySelector: (selector) => (matches(body, selector) ? body : body.querySelector(selector)),
    addEventListener() {},
    hasFocus: () => true,
  };
  const saved = { document: globalThis.document, window: globalThis.window, Element: globalThis.Element };
  Object.assign(globalThis, { document: doc, window: win, Element: FakeElement });
  t.after(() => Object.assign(globalThis, saved));

  const menuCalls = [];
  const touch = { setActive() {}, dispose() {} };
  const menuLib = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };
  const ui = createShellUi({ root, menuLib });
  const openMenu = () => ui.openMenu({ where: '某處', floorLabel: '80', settings: {} });
  const input = createInputService({ log: { info() {}, warn() {}, error() {} }, onSystemMenu: (why) => menuCalls.push(why), touch });

  // 按一個鍵；回傳有沒有被擋掉預設行為、有沒有被攔下不往下傳
  const press = (code, { target = doc.activeElement, shiftKey = false, repeat = false } = {}) => {
    const event = {
      code, target, shiftKey, repeat, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; },
      stopImmediatePropagation() { this.stopped = true; },
    };
    for (const fn of listeners.get('keydown') ?? []) { fn(event); if (event.stopped) break; }
    return event;
  };
  const clicked = [];
  // 返回那顆照換層流程的寫法帶 { back: true }
  const showError = (...labels) => ui.error('出錯了', labels.map((label) => [label, () => clicked.push(label), { back: label === BACK }]));
  // 模擬玩家點了畫面空白處，焦點回到頁面本體
  const blur = () => { doc.activeElement = body; };
  return { ui, input, body, root, doc, press, clicked, showError, blur, menuCalls, openMenu };
}

// 等到條件成立（每幾毫秒看一次，上限 2 秒）。不要靠固定跑幾次 setImmediate：
// 動態載入模組要多久因 Node 版本和機器而異，Node 22 上就曾經等不夠
async function waitFor(condition, { timeoutMs = 2000, stepMs = 5 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`等了 ${timeoutMs} 毫秒條件還是沒有成立`);
    await new Promise((resolve) => setTimeout(resolve, stepMs));
  }
}

const BACK = '返回目前場景';
const LEGACY = '開原本的單層網址';

test('錯誤畫面開著、焦點在頁面本體：Tab 和 Shift+Tab 沒有被擋，也不往下傳', (t) => {
  const s = setup(t);
  s.showError(LEGACY);
  s.blur();
  for (const shiftKey of [false, true]) {
    const e = s.press('Tab', { shiftKey });
    assert.equal(e.prevented, false, `shift=${shiftKey}`);
    assert.equal(e.stopped, true);
  }
});

test('同樣的情況下，其他按鍵仍然被擋', (t) => {
  const s = setup(t);
  s.showError(LEGACY);
  s.blur();
  for (const code of ['KeyW', 'Space', 'Enter', 'ArrowDown']) {
    const e = s.press(code);
    assert.equal(e.prevented, true, code);
    assert.equal(e.stopped, true, code);
  }
});

test('系統選單開著、焦點在頁面本體：Tab 沒有被擋', (t) => {
  const s = setup(t);
  s.input.setOwner('menu');
  s.openMenu();
  s.blur();
  assert.equal(s.press('Tab').prevented, false);
});

test('換層中的載入畫面沒有按鈕：Tab 照舊擋住', (t) => {
  const s = setup(t);
  s.input.setOwner('travel');
  s.ui.splash('前往…');
  assert.equal(s.press('Tab').prevented, true);
});

test('登入畫面：焦點在頁面本體時 Tab 的處理不變，焦點在登入畫面裡照常收鍵', (t) => {
  const s = setup(t);
  const overlay = new FakeElement('div');
  overlay.className = 'sao-ls-overlay';
  const field = new FakeElement('input');
  overlay.append(field);
  s.body.append(overlay);
  s.ui.hideSplash();
  assert.equal(s.press('Tab', { target: s.body }).prevented, true);
  const inside = s.press('Tab', { target: field });
  assert.deepEqual([inside.prevented, inside.stopped], [false, false]);
});

test('場景持有操作時：Tab 不擋也不攔，有沒有錯誤畫面都一樣', (t) => {
  const s = setup(t);
  s.input.setOwner('scene');
  s.ui.hideSplash();
  let e = s.press('Tab', { target: s.body });
  assert.deepEqual([e.prevented, e.stopped], [false, false]);
  s.showError(BACK, LEGACY);
  e = s.press('Tab', { target: s.body });
  assert.deepEqual([e.prevented, e.stopped], [false, false]);
});

for (const owner of ['scene', 'menu']) {
  test(`錯誤畫面有「返回目前場景」：Esc 等於按它（owner 是 ${owner}）`, (t) => {
    const s = setup(t);
    s.input.setOwner(owner);
    s.showError(BACK, LEGACY);
    const e = s.press('Escape');
    assert.deepEqual(s.clicked, [BACK]);
    assert.equal(e.prevented, true);
    assert.equal(e.stopped, true);
  });
}

test('焦點不在按鈕上時 Esc 一樣有效；按住重複不算', (t) => {
  const s = setup(t);
  s.input.setOwner('menu');
  s.showError(BACK, LEGACY);
  s.blur();
  s.press('Escape', { repeat: true });
  assert.deepEqual(s.clicked, []);
  s.press('Escape');
  assert.deepEqual(s.clicked, [BACK]);
});

test('錯誤畫面沒有「返回目前場景」：Esc 沒有作用', (t) => {
  const s = setup(t);
  s.showError('重試', LEGACY);
  s.press('Escape');
  assert.deepEqual(s.clicked, []);
  assert.deepEqual(s.menuCalls, []);
});

test('錯誤畫面收掉之後，Esc 不會再按到舊的按鈕', (t) => {
  const s = setup(t);
  s.input.setOwner('scene');
  s.showError(BACK, LEGACY);
  s.ui.hideSplash();
  s.press('Escape', { target: s.body });
  assert.deepEqual(s.clicked, []);
});

test('系統選單開著：Esc 照舊關選單，即使後面還有錯誤畫面', (t) => {
  const s = setup(t);
  s.showError(BACK, LEGACY);
  s.input.setOwner('menu');
  s.openMenu();
  const e = s.press('Escape');
  assert.deepEqual(s.menuCalls, ['back']);
  assert.deepEqual(s.clicked, []);
  assert.equal(e.prevented, true);
});

test('系統選單開著：按住 Esc 自動重複送出的按鍵不再觸發返回，但仍然擋下來', (t) => {
  const s = setup(t);
  s.input.setOwner('menu');
  s.openMenu();
  s.press('Escape');
  const e = s.press('Escape', { repeat: true });
  assert.deepEqual(s.menuCalls, ['back'], '重複的那一下不算');
  assert.equal(e.prevented, true);
  assert.equal(e.stopped, true);
});

test('按鈕換了文字，有 { back: true } 時 Esc 照樣按得到', (t) => {
  const s = setup(t);
  s.input.setOwner('scene');
  s.ui.error('出錯了', [['回去', () => s.clicked.push('回去'), { back: true }], [LEGACY, () => {}]]);
  s.press('Escape');
  assert.deepEqual(s.clicked, ['回去']);
});

// ---- 調整觸控按鍵位置 ----
// 和上面的 setup 一樣，但觸控服務換成可以指定的假物件
function setupWithTouch(t, touch) {
  const listeners = new Map();
  const win = { addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn); } };
  const body = new FakeElement('body');
  const doc = {
    activeElement: body,
    pointerLockElement: null,
    querySelector: () => null,
    addEventListener() {},
    hasFocus: () => true,
  };
  const saved = { document: globalThis.document, window: globalThis.window, Element: globalThis.Element };
  Object.assign(globalThis, { document: doc, window: win, Element: FakeElement });
  t.after(() => Object.assign(globalThis, saved));
  const menuCalls = [];
  const input = createInputService({
    log: { info() {}, warn() {}, error() {} },
    escMode: 'menu-once',
    onSystemMenu: (why) => menuCalls.push(why),
    // 不能用展開語法：getter 會在展開時就取值，之後狀態改了也看不到
    touch: Object.defineProperties({ setActive() {}, dispose() {} }, Object.getOwnPropertyDescriptors(touch)),
  });
  const escape = () => {
    const event = {
      code: 'Escape', target: body, repeat: false, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; },
    };
    for (const fn of listeners.get('keydown') ?? []) fn(event);
    return event;
  };
  return { input, menuCalls, escape };
}

test('touchLayout 把觸控服務的三樣轉出來', (t) => {
  const state = { editable: false, editing: false, edits: 0 };
  const s = setupWithTouch(t, {
    get layoutEditable() { return state.editable; },
    get layoutEditing() { return state.editing; },
    editLayout: () => { state.edits++; return state.editable; },
  });
  assert.equal(s.input.touchLayout.available, false);
  assert.equal(s.input.touchLayout.editing, false);
  assert.equal(s.input.touchLayout.edit(), false);
  Object.assign(state, { editable: true, editing: true });
  assert.equal(s.input.touchLayout.available, true);
  assert.equal(s.input.touchLayout.editing, true);
  assert.equal(s.input.touchLayout.edit(), true);
  assert.equal(state.edits, 2);
});

test('觸控服務沒有這三樣時，touchLayout 都是 false，不出錯', (t) => {
  const s = setupWithTouch(t, {});
  assert.equal(s.input.touchLayout.available, false);
  assert.equal(s.input.touchLayout.editing, false);
  assert.equal(s.input.touchLayout.edit(), false);
});

test('編輯按鍵位置時不開系統選單，編輯完照常', (t) => {
  const state = { editing: true };
  const s = setupWithTouch(t, { get layoutEditing() { return state.editing; } });
  s.input.setOwner('scene');
  s.escape();
  assert.deepEqual(s.menuCalls, []);
  state.editing = false;
  s.escape();
  assert.deepEqual(s.menuCalls, ['esc']);
});

test('選單開著：裡面的 Tab 照常移動，外面的其他鍵不傳給場景', (t) => {
  const s = setup(t);
  s.input.setOwner('menu');
  s.openMenu();
  const dialog = s.root.querySelector('#shell-ui dialog.shell-menu[open]');
  assert.ok(dialog, '找得到開著的選單');
  const button = new FakeElement('button');
  dialog.append(button);
  const tab = s.press('Tab', { target: button });
  assert.deepEqual([tab.prevented, tab.stopped], [false, false]);
  const move = s.press('KeyW', { target: s.body });
  assert.deepEqual([move.prevented, move.stopped], [true, true]);
});

test('選單關掉之後：焦點在頁面本體的 Tab 照舊擋住', (t) => {
  const s = setup(t);
  s.input.setOwner('menu');
  s.openMenu();
  s.ui.closeMenu();
  s.ui.hideSplash();
  s.blur();
  assert.equal(s.press('Tab').prevented, true);
});

test('menu-once 規則下編輯按鍵位置：Esc 不攔，讓編輯畫面收得到', (t) => {
  const state = { editing: true };
  const s = setupWithTouch(t, { get layoutEditing() { return state.editing; } });
  s.input.setOwner('scene');
  const during = s.escape();
  assert.deepEqual([during.prevented, during.stopped], [false, false]);
  state.editing = false;
  const after = s.escape();
  assert.deepEqual([after.prevented, after.stopped], [true, true]);
});

// 桌面輸入要的最小畫布：畫布取得焦點，事件掛在它的視窗上
function fakeCanvas() {
  const win = new EventTarget();
  const doc = new EventTarget();
  const canvas = new EventTarget();
  Object.assign(doc, { defaultView: win, activeElement: canvas, hasFocus: () => true });
  canvas.ownerDocument = doc;
  const send = (target, type, props) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
  return { canvas, win, doc, send };
}

test('編輯按鍵位置時，鍵盤和滑鼠不操作場景；編輯完照常', (t) => {
  const state = { editing: true };
  const s = setupWithTouch(t, {
    get layoutEditing() { return state.editing; },
    attach: () => Object.assign(() => {}, { tick() {} }),
  });
  const { canvas, win, send } = fakeCanvas();
  const got = [];
  const unbind = s.input.bindCanvas(canvas, { floor: 80, dispatch: (e) => { got.push(`${e.id}:${e.phase}`); return 'accepted'; } });
  t.after(unbind);
  s.input.setOwner('scene');
  send(win, 'keydown', { code: 'KeyW' });
  send(win, 'keyup', { code: 'KeyW' });
  send(canvas, 'mousedown', { button: 0 });
  send(win, 'mouseup', { button: 0 });
  assert.deepEqual(got, []);
  state.editing = false;
  send(win, 'keydown', { code: 'KeyW' });
  assert.deepEqual(got, ['move.forward:start']);
});

// ---- Esc 和滑鼠鎖定的紀錄 ----
// 一個頁面的假文件和假視窗：可以觸發鎖定、解除和按鍵
function fakePage() {
  const onWin = new Map();
  const onDoc = new Map();
  // 記下是不是捕獲階段的監聽（addEventListener 的第三個參數是布林或 { capture }）
  const add = (map) => (type, fn, options) => {
    const capture = options === true || options?.capture === true;
    (map.get(type) ?? map.set(type, []).get(type)).push(Object.assign(fn, { capture, signal: options?.signal }));
  };
  const run = (map, type, event) => { for (const fn of map.get(type) ?? []) fn(event); };
  const doc = {
    activeElement: null,
    pointerLockElement: null,
    visibilityState: 'visible',
    hasFocus: () => true,
    querySelector: () => null,
    addEventListener: add(onDoc),
    exits: 0,
    exitPointerLock() { this.exits++; }, // 瀏覽器的解除事件是晚一步才到，測試自己觸發 unlock()
  };
  const win = { document: doc, addEventListener: add(onWin) };
  return {
    doc,
    win,
    // 這個頁面上目前掛著的監聽：capture 欄位是不是捕獲階段
    listeners: (target, type) => [...((target === 'doc' ? onDoc : onWin).get(type) ?? [])],
    // 把同一個事件物件依序送給視窗和文件的捕獲監聽（真的瀏覽器遇到沒被 stopImmediatePropagation 的事件就是這樣）
    deliverCapture(type, event) {
      for (const map of [onWin, onDoc]) for (const fn of (map.get(type) ?? []).filter((l) => l.capture && !l.signal?.aborted)) fn(event);
      return event;
    },
    lock() { doc.pointerLockElement = {}; run(onDoc, 'pointerlockchange', {}); },
    unlock() { doc.pointerLockElement = null; run(onDoc, 'pointerlockchange', {}); },
    esc(repeat = false) { run(onWin, 'keydown', { code: 'Escape', repeat, target: null, preventDefault() {}, stopImmediatePropagation() {} }); },
    // 送一個自己做好的事件給這個頁面上的監聽
    keydownEvent(event) {
      for (const fn of onWin.get('keydown') ?? []) { fn(event); if (event.stopped) break; }
      return event;
    },
    // 送一個按鍵給這個頁面上的監聽，回傳事件，看得到有沒有被擋下或攔下
    // 照瀏覽器的順序：視窗的捕獲監聽 → between（目標元素自己的處理）→ 視窗的冒泡監聽。
    // 捕獲階段被 stopImmediatePropagation 就到此為止；元素在 between 裡 stopPropagation，冒泡監聽就收不到
    // path：這一下按鍵的 composedPath()（由內往外）。照真的瀏覽器的限制，只在捕獲階段和目標元素處理時讀得到，
    // 冒泡回到視窗時已經是空陣列，所以判斷一定要在捕獲階段做
    keydown(code, { repeat = false, isComposing = false, keyCode = 0, ctrlKey = false, altKey = false, metaKey = false, between, after, path = [] } = {}) {
      let pathReadable = true;
      const event = {
        code, repeat, isComposing, keyCode, ctrlKey, altKey, metaKey, target: null,
        composedPath: () => (pathReadable ? [...path] : []),
        prevented: false, stopped: false, propagationStopped: false,
        get defaultPrevented() { return this.prevented; },
        preventDefault() { this.prevented = true; },
        stopImmediatePropagation() { this.stopped = true; this.propagationStopped = true; },
        stopPropagation() { this.propagationStopped = true; },
      };
      const listeners = onWin.get('keydown') ?? [];
      for (const fn of listeners.filter((l) => l.capture)) {
        fn(event);
        if (event.stopped) { if (!event.prevented) after?.(event); return event; }
      }
      between?.(event);
      pathReadable = false;
      if (!event.propagationStopped) {
        for (const fn of listeners.filter((l) => !l.capture)) { fn(event); if (event.stopped) break; }
      }
      // 事件跑完之後的預設動作：沒被 preventDefault 才會發生（例如瀏覽器對開著的對話框按 Esc 就關掉它）
      if (!event.prevented) after?.(event);
      return event;
    },
  };
}

function setupLog(t, { escMode = 'rfc0004', touch = {}, onMenu, sceneHost, log = { info() {}, warn() {}, error() {} } } = {}) {
  const top = fakePage();
  const saved = { document: globalThis.document, window: globalThis.window, Element: globalThis.Element };
  Object.assign(globalThis, { document: top.doc, window: top.win, Element: FakeElement });
  t.after(() => Object.assign(globalThis, saved));
  const input = createInputService({
    log,
    escMode,
    ...(sceneHost ? { sceneHost } : {}),
    onSystemMenu: (why) => onMenu?.(why, input),
    // 不能用展開語法：getter 會在展開時就取值，之後狀態改了也看不到
    touch: Object.defineProperties({ setActive() {}, dispose() {} }, Object.getOwnPropertyDescriptors(touch)),
  });
  const rows = () => input.escLog().map((r) => [r.event, r.detail, r.source]);
  return { input, top, rows };
}

test('紀錄：鎖定、玩家解除、主程式解除、操作權換人', (t) => {
  const s = setupLog(t);
  s.input.setOwner('scene');
  s.input.setOwner('scene'); // 沒有變，不記
  s.top.lock();
  s.top.unlock();
  s.top.lock();
  s.input.setOwner('menu');
  assert.equal(s.top.doc.exits, 1);
  s.top.unlock();
  assert.deepEqual(s.rows(), [
    ['owner', 'scene', 'top'],
    ['lock', '', 'top'],
    ['unlock', 'player', 'top'],
    ['lock', '', 'top'],
    ['owner', 'menu', 'top'],
    ['unlock', 'shell', 'top'],
  ]);
  for (const { t: at } of s.input.escLog()) assert.equal(at, Math.round(at * 10) / 10);
});

test('紀錄：Esc 鎖著和沒鎖、長按重複，被哪個分支處理掉都有記', (t) => {
  const s = setupLog(t);
  s.input.setOwner('scene');
  s.input.clearEscLog();
  s.top.lock();
  s.top.esc();
  s.top.esc(true);
  s.top.unlock();
  s.top.esc();
  s.top.esc(true);
  s.input.setOwner('travel'); // 換層中按鍵整個被擋掉
  s.top.esc();
  assert.deepEqual(s.rows(), [
    ['lock', '', 'top'],
    ['esc', 'locked', 'top'],
    ['esc', 'locked repeat', 'top'],
    ['unlock', 'player', 'top'],
    ['esc', 'unlocked', 'top'],
    ['esc', 'unlocked repeat', 'top'],
    ['owner', 'travel', 'top'],
    ['esc', 'unlocked', 'top'],
  ]);
});

test('紀錄：menu-once 規則下鎖著按 Esc，順序和事件發生的順序一樣', (t) => {
  const s = setupLog(t, { escMode: 'menu-once', onMenu: (why, input) => input.setOwner('menu') });
  s.input.setOwner('scene');
  s.input.clearEscLog();
  s.top.lock();
  s.top.esc();
  s.top.unlock();
  assert.deepEqual(s.rows(), [
    ['lock', '', 'top'],
    ['esc', 'locked', 'top'],
    ['unlock', 'player', 'top'],
    ['menu-open', 'unlock', 'top'],
    ['owner', 'menu', 'top'],
  ]);
});

test('紀錄：沒鎖時按 Esc 開選單記原因；沒有真的開就不記', (t) => {
  const s = setupLog(t, { escMode: 'menu-once' });
  s.input.setOwner('scene');
  s.input.clearEscLog();
  s.top.esc();
  s.top.esc(); // 太接近上一次，不再開
  assert.deepEqual(s.rows(), [
    ['esc', 'unlocked', 'top'],
    ['menu-open', 'esc', 'top'],
    ['esc', 'unlocked', 'top'],
  ]);
});

test('紀錄：嵌入的舊頁那邊 source 是 frame', (t) => {
  const s = setupLog(t, { escMode: 'menu-once' });
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  s.input.setOwner('scene');
  s.input.clearEscLog();
  frame.lock();
  frame.esc();
  frame.unlock();
  assert.deepEqual(s.rows(), [
    ['lock', '', 'frame'],
    ['esc', 'locked', 'frame'],
    ['unlock', 'player', 'frame'],
    ['menu-open', 'unlock', 'frame'],
  ]);
});

test('紀錄最多 40 筆，滿了丟最舊的', (t) => {
  const s = setupLog(t);
  const owners = Array.from({ length: 45 }, (_, i) => (i % 2 ? 'menu' : 'scene'));
  for (const owner of owners) s.input.setOwner(owner);
  const got = s.input.escLog().map((r) => r.detail);
  assert.equal(got.length, 40);
  assert.deepEqual(got, owners.slice(-40));
});

test('escLog 回傳副本，clearEscLog 清空', (t) => {
  const s = setupLog(t);
  s.input.setOwner('scene');
  const copy = s.input.escLog();
  copy[0].event = '改掉';
  copy.push({});
  assert.equal(s.input.escLog().length, 1);
  assert.equal(s.input.escLog()[0].event, 'owner');
  s.input.clearEscLog();
  assert.deepEqual(s.input.escLog(), []);
});

// ---- 小地圖開關 ----
test('setTouchMinimap 轉給觸控服務；沒有 setMinimap 也不出錯', (t) => {
  const calls = [];
  const s = setupLog(t, { touch: { setMinimap: (on) => calls.push(on) } });
  s.input.setTouchMinimap(false);
  s.input.setTouchMinimap(true);
  assert.deepEqual(calls, [false, true]);
  const plain = setupLog(t);
  assert.doesNotThrow(() => plain.input.setTouchMinimap(false));
});

test('minimap 選項轉給觸控服務：介面建好時照它顯示或藏起', async (t) => {
  // 共用觸控介面要真的頁面才建得起來，這裡換成只記呼叫的假物件
  const { register } = await import('node:module');
  const stub = `data:text/javascript,${encodeURIComponent(`export const createTouchHud = () => ({
    el: { style: {} }, registerInteract() {}, unregisterInteract() {}, reset() {}, destroy() {},
    showMinimap: (on) => globalThis.minimapCalls.push(on),
  });`)}`;
  register(`data:text/javascript,${encodeURIComponent(`export function resolve(specifier, context, next) {
    return specifier.endsWith('aincrad-hud/hud.js') ? { url: ${JSON.stringify(stub)}, shortCircuit: true } : next(specifier, context);
  }`)}`);
  const top = fakePage();
  Object.assign(top.doc, { head: { append(node) { node.onload?.(); } }, body: {}, createElement: () => ({}) });
  const values = { document: top.doc, window: top.win, Element: FakeElement, minimapCalls: [], matchMedia: () => ({ matches: true }) };
  const saved = Object.fromEntries(Object.keys(values).map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, values);
  t.after(() => Object.assign(globalThis, saved));
  const input = createInputService({ log: { info() {}, warn() {}, error() {} }, minimap: () => false });
  const page = { pointerLockElement: null, hidden: false, hasFocus: () => true, activeElement: null, addEventListener() {}, removeEventListener() {} };
  page.defaultView = { addEventListener() {}, removeEventListener() {} };
  const unbind = input.bindCanvas({ ownerDocument: page, addEventListener() {}, removeEventListener() {} }, { floor: 80, dispatch: () => 'accepted', reset() {} });
  await waitFor(() => values.minimapCalls.length > 0);
  assert.deepEqual(values.minimapCalls, [false]);
  unbind();
});

// ---- 主程式主動解鎖的記號：每一份文件各記各的 ----
// 換層時舊頁立刻被卸載，它的解除鎖定事件永遠不會來；記號不能留到下一個場景
function setupUnlock(t, escMode = 'menu-once') {
  const menus = [];
  const s = setupLog(t, { escMode, touch: { attach: () => Object.assign(() => {}, { tick() {} }) }, onMenu: (why, input) => { menus.push(why); input.setOwner('menu'); } });
  let cleared = 0;
  // 掛一個原生樓層模組，用它的 reset 被呼叫的次數看輸入有沒有被清掉
  // （嵌入頁框的失焦不算：那是「交出焦點」，不是「清掉按住的狀態」）
  const probe = fakeCanvas();
  const unbind = s.input.bindCanvas(probe.canvas, { floor: 80, dispatch: () => 'rejected', reset: () => { cleared++; } });
  t.after(unbind);
  return { ...s, menus, cleared: () => cleared };
}

test('舊頁鎖著滑鼠時換層、解除事件沒到就卸載：下一個場景的玩家解鎖照常處理', (t) => {
  const s = setupUnlock(t);
  const frame = fakePage();
  const release = s.input.attachDocument(frame.win, {});
  s.input.setOwner('scene');
  frame.lock();
  s.input.setOwner('travel');
  assert.equal(frame.doc.exits, 1, '主程式要求舊頁解鎖');
  release(); // 舊頁被卸載，解除事件不會來
  s.input.setOwner('scene');
  s.input.clearEscLog();
  s.top.lock();
  const before = s.cleared();
  s.top.unlock();
  assert.deepEqual(s.rows().filter((r) => r[0] === 'unlock'), [['unlock', 'player', 'top']]);
  assert.ok(s.cleared() > before, '玩家解鎖要清輸入');
  assert.deepEqual(s.menus, ['unlock'], 'menu-once 下要開選單');
});

test('兩份文件的記號互不影響：舊頁的記號還在時，主頁玩家自己解鎖不算主程式解的', (t) => {
  const s = setupUnlock(t);
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  s.input.setOwner('scene');
  frame.lock();
  s.input.setOwner('menu'); // 只有舊頁鎖著，只有它被要求解鎖
  assert.equal(frame.doc.exits, 1);
  assert.equal(s.top.doc.exits, 0);
  s.input.setOwner('scene');
  s.input.clearEscLog();
  s.top.lock();
  s.top.unlock();
  assert.deepEqual(s.rows().filter((r) => r[0] === 'unlock'), [['unlock', 'player', 'top']]);
  // 舊頁自己的解除事件晚到，照樣記成主程式解的（它的記號還在）
  frame.unlock();
  assert.deepEqual(s.rows().filter((r) => r[0] === 'unlock').at(-1), ['unlock', 'shell', 'frame']);
});

test('兩份文件都鎖著：各自收到解除事件時各清各的記號', (t) => {
  const s = setupUnlock(t, 'rfc0004');
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  s.input.setOwner('scene');
  s.top.lock();
  frame.lock();
  s.input.setOwner('menu');
  s.input.setOwner('scene');
  s.input.clearEscLog();
  // 操作權交回場景時，沒收到的記號都已經清掉，之後玩家自己解鎖不算主程式解的
  s.top.unlock();
  frame.unlock();
  assert.deepEqual(s.rows().filter((r) => r[0] === 'unlock'), [['unlock', 'player', 'top'], ['unlock', 'player', 'frame']]);
});

test('操作權交回場景時清掉所有留著的記號（解除事件一直沒來）', (t) => {
  const s = setupUnlock(t);
  s.input.setOwner('scene');
  s.top.lock();
  s.input.setOwner('menu');
  assert.equal(s.top.doc.exits, 1);
  s.input.setOwner('scene'); // 解除事件始終沒到
  s.input.clearEscLog();
  s.top.unlock();
  assert.deepEqual(s.rows().filter((r) => r[0] === 'unlock'), [['unlock', 'player', 'top']]);
});

test('主程式解鎖的事件有到：照舊記成主程式解的，不清輸入、不開選單，之後的玩家解鎖照常', (t) => {
  const s = setupUnlock(t);
  s.input.setOwner('scene');
  s.top.lock();
  const before = s.cleared();
  s.input.setOwner('menu');
  const afterOwner = s.cleared();
  s.top.unlock();
  assert.equal(s.cleared(), afterOwner, '主程式自己解的不再清一次');
  assert.ok(afterOwner > before);
  assert.deepEqual(s.menus, []);
  s.input.setOwner('scene');
  s.top.lock();
  s.input.clearEscLog();
  s.top.unlock();
  assert.deepEqual(s.rows().filter((r) => r[0] === 'unlock'), [['unlock', 'player', 'top']]);
  assert.deepEqual(s.menus, ['unlock']);
});

// ---- Esc：樓層模組交給共用輸入，沒人處理就開選單 ----
function setupNative(t, { escMode, scene = () => 'rejected', touch = {}, sceneHost, menuTakesOwner = false } = {}) {
  const menus = [];
  const s = setupLog(t, {
    escMode,
    sceneHost,
    touch: Object.defineProperties({ attach: () => Object.assign(() => {}, { tick() {} }) }, Object.getOwnPropertyDescriptors(touch)),
    // 真的主程式開選單時會把操作權換給選單
    onMenu: (why, input) => { menus.push(why); if (menuTakesOwner) input.setOwner('menu'); },
  });
  const page = fakeCanvas();
  const got = [];
  const unbind = s.input.bindCanvas(page.canvas, {
    floor: 80, reset() {},
    dispatch: (e) => { got.push(e); return scene(e); },
  });
  t.after(unbind);
  s.input.setOwner('scene');
  s.input.clearEscLog();
  // 一次按鍵：先給主程式在視窗上的捕獲監聽，沒被攔下才送到共用輸入
  const press = (code) => {
    const event = s.top.keydown(code);
    if (!event.stopped) page.send(page.win, 'keydown', { code });
    return event;
  };
  const release = (code) => page.send(page.win, 'keyup', { code });
  // 真的瀏覽器裡主程式和畫布在同一份文件上，鎖定和解除要兩邊的假文件一起動
  const lock = () => {
    page.doc.pointerLockElement = page.canvas;
    page.doc.dispatchEvent(new Event('pointerlockchange'));
    s.top.lock();
  };
  const unlock = () => {
    page.doc.pointerLockElement = null;
    page.doc.dispatchEvent(new Event('pointerlockchange'));
    s.top.unlock();
  };
  return { ...s, ...page, menus, got, press, release, unbind, lock, unlock };
}

for (const escMode of ['rfc0004', 'menu-once']) {
  test(`${escMode}：沒鎖滑鼠按 Esc，樓層不處理 ui.back，主程式開選單一次`, (t) => {
    const s = setupNative(t, { escMode });
    const e = s.press('Escape');
    assert.equal(e.stopped, false, '主程式不攔樓層模組的 Esc');
    assert.deepEqual(s.got.map((x) => x.id), ['ui.back']);
    assert.deepEqual(s.menus, ['esc']);
    assert.ok(s.rows().some((r) => r[0] === 'esc' && r[1] === 'unlocked'));
    assert.ok(s.rows().some((r) => r[0] === 'menu-open' && r[1] === 'esc'));
  });

  test(`${escMode}：樓層回 accepted 就不開選單；樓層回 unsupported 也開`, (t) => {
    let answer = 'accepted';
    const s = setupNative(t, { escMode, scene: () => answer });
    s.press('Escape');
    s.release('Escape');
    assert.deepEqual(s.menus, []);
    answer = 'unsupported';
    s.press('Escape');
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：開著輪盤時按 Esc 只取消輪盤，不送 ui.back，也不開選單`, (t) => {
    const s = setupNative(t, { escMode });
    s.press('Tab');
    const e = s.press('Escape');
    assert.equal(e.stopped, false);
    assert.deepEqual(s.got.filter((x) => x.id === 'ui.back'), []);
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：滑鼠鎖著時 Esc 只解鎖，不送 ui.back`, (t) => {
    const s = setupNative(t, { escMode });
    s.lock();
    const e = s.press('Escape');
    assert.equal(e.stopped, false);
    assert.deepEqual(s.got.filter((x) => x.id === 'ui.back'), []);
    assert.deepEqual(s.menus, [], 'Esc 這一下不開，等失鎖事件');
  });
}

test('滑鼠鎖著被解鎖：rfc0004 不開選單，menu-once 開一次', (t) => {
  const a = setupNative(t, { escMode: 'rfc0004' });
  a.lock();
  a.press('Escape');
  a.unlock();
  assert.deepEqual(a.menus, []);
  assert.deepEqual(a.got.filter((x) => x.id === 'ui.back'), []);
  const b = setupNative(t, { escMode: 'menu-once' });
  b.lock();
  b.press('Escape');
  b.unlock();
  assert.deepEqual(b.menus, ['unlock']);
  assert.deepEqual(b.got.filter((x) => x.id === 'ui.back'), []);
});

test('menu-once：沒有掛樓層模組的主頁（嵌入舊頁的場景）上仍然攔 Esc 開選單', (t) => {
  const s = setupLog(t, { escMode: 'menu-once', onMenu: (why, input) => { menus.push(why); input.setOwner('menu'); } });
  const menus = [];
  s.input.setOwner('scene');
  const e = s.top.keydown('Escape');
  assert.equal(e.stopped, true);
  assert.deepEqual(menus, ['esc']);
});

test('menu-once：嵌入的舊頁上照舊攔 Esc 開選單；rfc0004 不攔', (t) => {
  const menus = [];
  const on = setupLog(t, { escMode: 'menu-once', onMenu: (why) => menus.push(why) });
  const frameOn = fakePage();
  on.input.attachDocument(frameOn.win, {});
  on.input.setOwner('scene');
  const stopped = frameOn.keydown('Escape');
  assert.equal(stopped.stopped, true);
  assert.deepEqual(menus, ['esc']);

  const off = setupLog(t, { escMode: 'rfc0004', onMenu: (why) => menus.push(why) });
  const frameOff = fakePage();
  off.input.attachDocument(frameOff.win, {});
  off.input.setOwner('scene');
  const passed = frameOff.keydown('Escape');
  assert.equal(passed.stopped, false);
  assert.deepEqual(menus, ['esc'], 'rfc0004 沒有再開');
});

test('選單開著時 Esc 仍然是返回上一頁，不送給樓層', (t) => {
  const s = setupNative(t, { escMode: 'menu-once' });
  s.input.setOwner('menu');
  const e = s.top.keydown('Escape');
  assert.equal(e.stopped, true);
  assert.deepEqual(s.menus, ['back']);
  assert.deepEqual(s.got, []);
});

test('樓層模組解除之後，主頁又回到 menu-once 攔 Esc', (t) => {
  const s = setupNative(t, { escMode: 'menu-once' });
  s.unbind();
  const e = s.top.keydown('Escape');
  assert.equal(e.stopped, true);
  assert.deepEqual(s.menus, ['esc']);
});

// ---- 樓層分得出動作從哪裡來 ----
test('桌面送給樓層的動作帶 source: desktop 和當下有沒有鎖在這個畫布上', (t) => {
  const s = setupNative(t, { escMode: 'rfc0004', scene: () => 'accepted' });
  s.send(s.canvas, 'mousemove', { movementX: 3, movementY: -4 });
  s.doc.pointerLockElement = s.canvas;
  s.send(s.canvas, 'mousemove', { movementX: 5, movementY: 6 });
  s.doc.pointerLockElement = {}; // 鎖在別的元素上，不算鎖在這個畫布
  s.send(s.canvas, 'mousemove', { movementX: 1, movementY: 1 });
  s.doc.pointerLockElement = null;
  s.send(s.win, 'keydown', { code: 'KeyW' });
  const rows = s.got.map((e) => [e.id, e.source, e.pointerLocked]);
  assert.deepEqual(rows, [
    ['camera.look', 'desktop', false],
    ['camera.look', 'desktop', true],
    ['camera.look', 'desktop', false],
    ['move.forward', 'desktop', false],
  ]);
  assert.deepEqual([s.got[0].dx, s.got[0].dy, s.got[1].dx, s.got[1].dy], [3, -4, 5, 6], '原來的欄位照舊');
});

// ---- 焦點不在畫布上的 Esc：共用輸入不會處理，主程式自己開選單 ----
// 共用輸入看的是 document.activeElement 有沒有落在畫布上，不是按鍵事件的目標
for (const escMode of ['rfc0004', 'menu-once']) {
  test(`${escMode}：焦點在畫布外按 Esc，主程式開選單一次，原因記 esc，這一下不再送給共用輸入`, (t) => {
    const s = setupNative(t, { escMode });
    s.doc.activeElement = {};
    const e = s.press('Escape');
    assert.deepEqual(s.menus, ['esc']);
    assert.equal(e.stopped, true);
    assert.equal(e.prevented, true);
    assert.deepEqual(s.got.filter((x) => x.id === 'ui.back'), [], '畫布外開的選單，不能再走 ui.back 開第二次');
    assert.deepEqual(s.rows().filter((r) => r[0] === 'esc' || r[0] === 'menu-open'),
      [['esc', 'unlocked', 'top'], ['menu-open', 'esc', 'top']]);
  });

  test(`${escMode}：焦點在畫布上按 Esc、樓層不處理：只開一次（走 ui.back，主程式不搶）`, (t) => {
    const s = setupNative(t, { escMode });
    const e = s.press('Escape');
    assert.equal(e.stopped, false);
    assert.deepEqual(s.got.filter((x) => x.id === 'ui.back').length, 1);
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：焦點在畫布上、樓層回 accepted：不開`, (t) => {
    const s = setupNative(t, { escMode, scene: () => 'accepted' });
    s.press('Escape');
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：焦點在畫布外時，長按重複的 Esc 不算，也不會因為重複再開`, (t) => {
    const s = setupNative(t, { escMode });
    s.doc.activeElement = {};
    const repeated = s.top.keydown('Escape', { repeat: true });
    assert.equal(repeated.stopped, false);
    assert.deepEqual(s.menus, []);
    s.top.keydown('Escape');
    s.top.keydown('Escape', { repeat: true });
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：焦點在畫布外、滑鼠鎖著：照原本，Esc 只解鎖（menu-once 解鎖後才開）`, (t) => {
    const s = setupNative(t, { escMode });
    s.lock();
    s.doc.activeElement = {};
    const e = s.press('Escape');
    assert.equal(e.stopped, false);
    assert.deepEqual(s.menus, []);
    s.unlock();
    assert.deepEqual(s.menus, escMode === 'menu-once' ? ['unlock'] : []);
  });

  test(`${escMode}：焦點在畫布外、調整觸控按鍵位置時不開選單，也不攔`, (t) => {
    const state = { editing: true };
    const s = setupNative(t, { escMode, touch: { get layoutEditing() { return state.editing; } } });
    s.doc.activeElement = {};
    const e = s.top.keydown('Escape');
    assert.equal(e.stopped, false);
    assert.deepEqual(s.menus, []);
    state.editing = false;
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：選單開著時 Esc 仍然只是返回；焦點在不在畫布上都一樣`, (t) => {
    const s = setupNative(t, { escMode });
    s.input.setOwner('menu');
    s.doc.activeElement = {};
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, ['back']);
  });

  test(`${escMode}：按鍵已經被別人擋下（defaultPrevented）時共用輸入不會處理，主程式接手開選單`, (t) => {
    const s = setupNative(t, { escMode });
    // 在主程式之前就有人擋下這一下：共用輸入看到 defaultPrevented 會直接不理
    const event = {
      code: 'Escape', repeat: false, target: null, defaultPrevented: true, prevented: true, stopped: false,
      preventDefault() {}, stopImmediatePropagation() { this.stopped = true; },
    };
    s.top.keydownEvent(event);
    if (!event.stopped) { // 沒被攔下的話，共用輸入那邊也會收到同一下
      const real = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape' });
      real.preventDefault();
      s.win.dispatchEvent(real);
    }
    assert.deepEqual(s.menus, ['esc']);
    assert.deepEqual(s.got.filter((x) => x.id === 'ui.back'), []);
  });
}

test('焦點在畫布外按 Esc 開了選單之後，操作權換人，下一下 Esc 是選單的返回，不會再開第二個', (t) => {
  const s = setupNative(t, { escMode: 'rfc0004' });
  s.doc.activeElement = {};
  s.press('Escape');
  assert.deepEqual(s.menus, ['esc']);
  s.input.setOwner('menu');
  s.top.keydown('Escape');
  assert.deepEqual(s.menus, ['esc', 'back']);
});

// ---- touchHud：把觸控服務的「現在有沒有觸控介面」轉出來（草案）----

test('input.touchHud：present 和 onChange 轉自觸控服務', (t) => {
  const state = { present: false, subs: new Set() };
  const s = setupWithTouch(t, {
    touchHud: {
      get present() { return state.present; },
      onChange(fn) { state.subs.add(fn); return () => state.subs.delete(fn); },
    },
  });
  assert.equal(s.input.touchHud.present, false);
  const seen = [];
  const off = s.input.touchHud.onChange((e) => seen.push(e.present));
  state.present = true;
  for (const fn of state.subs) fn({ present: true });
  assert.equal(s.input.touchHud.present, true);
  assert.deepEqual(seen, [true]);
  off();
  assert.equal(state.subs.size, 0);
});

test('input.touchHud：觸控服務沒有這項時，present 是 false，onChange 回傳可以呼叫的函式', (t) => {
  const s = setupWithTouch(t, {});
  assert.equal(s.input.touchHud.present, false);
  const off = s.input.touchHud.onChange(() => {});
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => off());
});

test('input.touchHud：整個物件換不掉，present 唯讀', (t) => {
  const s = setupWithTouch(t, {});
  const hud = s.input.touchHud;
  assert.equal(s.input.touchHud, hud, '每次拿到同一個物件');
  assert.throws(() => { 'use strict'; hud.present = true; }, TypeError);
  assert.equal(s.input.touchHud.present, false);
});

// ---- 樓層自己的輸入框、按鈕、面板在用的時候：主程式不搶 Esc ----
// 場景容器是主程式交給場景的那個元素。容器裡除了畫布，樓層還可能放自己的輸入框和面板
function fakeHost() {
  const kids = [];
  const host = {
    kids,
    contains: (n) => n === host || kids.includes(n),
    // 只認得 dialog：容器裡所有 tagName 是 DIALOG 的元素（開著與否由測試和程式自己判斷）
    querySelectorAll: (selector) => (/dialog/i.test(selector) ? kids.filter((k) => k.tagName === 'DIALOG') : []),
  };
  const add = (tag, extra = {}) => { const el = { tagName: tag, isContentEditable: false, ...extra }; kids.push(el); return el; };
  return { host, add };
}

function setupScene(t, { escMode = 'rfc0004', scene, menuTakesOwner = false } = {}) {
  const container = fakeHost();
  const s = setupNative(t, { escMode, scene, sceneHost: container.host, menuTakesOwner });
  // 真的瀏覽器裡主程式和畫布在同一份文件上，焦點兩邊的假文件要一起動
  const focus = (el) => { s.doc.activeElement = el; s.top.doc.activeElement = el; };
  const outside = { tagName: 'BUTTON', isContentEditable: false }; // 場景容器外面，例如主程式的 ☰ 鈕
  return { ...s, ...container, focus, outside };
}

const BOTH = ['rfc0004', 'menu-once'];

for (const escMode of BOTH) {
  test(`${escMode}：容器裡的 <input> 有焦點：Esc 不攔，輸入框收得到，選單沒開，樓層沒收到 ui.back`, (t) => {
    const s = setupScene(t, { escMode });
    const input = s.add('INPUT');
    s.focus(input);
    let seen = false;
    const e = s.top.keydown('Escape', { between: () => { seen = true; } });
    assert.equal(seen, true, '輸入框收得到');
    assert.equal(e.stopped, false);
    assert.equal(e.prevented, false);
    assert.deepEqual(s.menus, []);
    assert.deepEqual(s.got.filter((x) => x.id === 'ui.back'), []);
  });

  for (const [name, el] of [['textarea', { tagName: 'TEXTAREA' }], ['select', { tagName: 'SELECT' }], ['contenteditable', { tagName: 'DIV', isContentEditable: true }]]) {
    test(`${escMode}：容器裡的 ${name} 有焦點：不開選單`, (t) => {
      const s = setupScene(t, { escMode });
      s.focus(s.add(el.tagName, { isContentEditable: !!el.isContentEditable }));
      const e = s.top.keydown('Escape');
      assert.equal(e.stopped, false);
      assert.equal(e.prevented, false, '主程式不動這一下按鍵');
      assert.deepEqual(s.menus, []);
    });
  }

  test(`${escMode}：容器裡的 <button>（不可編輯）有焦點、樓層沒擋：開系統選單一次，原因記 esc`, (t) => {
    const s = setupScene(t, { escMode });
    s.focus(s.add('BUTTON'));
    let elementSaw = false;
    const e = s.top.keydown('Escape', { between: () => { elementSaw = true; } });
    assert.equal(elementSaw, true, '捕獲階段不攔：按鈕和樓層先收到這一下');
    assert.equal(e.prevented, true, '要開選單了，這一下在冒泡階段被吃掉（見下一個測試的原因）');
    assert.deepEqual(s.menus, ['esc']);
    assert.equal(s.rows().filter((r) => r[0] === 'menu-open').length, 1);
    assert.deepEqual(s.rows().filter((r) => r[0] === 'esc'), [['esc', 'unlocked', 'top']]);
  });

  test(`${escMode}：容器裡的 <button> 開了選單之後，這一下 Esc 已經被吃掉，瀏覽器的預設動作（關掉剛開的對話框）不會發生`, (t) => {
    const s = setupScene(t, { escMode, menuTakesOwner: true });
    s.focus(s.add('BUTTON'));
    const defaultActions = [];
    // 瀏覽器對開著的對話框，Esc 的預設動作是關掉它；對話框是在這一下 keydown 處理途中才開的
    const e = s.top.keydown('Escape', { after: () => { if (s.input.owner === 'menu') defaultActions.push('關掉對話框'); } });
    assert.deepEqual(s.menus, ['esc'], '選單開了一次，沒有被接著關掉');
    assert.equal(e.prevented, true, '這一下按鍵要先被 preventDefault');
    assert.deepEqual(defaultActions, []);
    assert.equal(s.input.owner, 'menu');
  });

  test(`${escMode}：容器裡的 <button> 開選單：這一下按鍵到此為止，選單的返回要等下一下 Esc`, (t) => {
    const s = setupScene(t, { escMode, menuTakesOwner: true });
    s.focus(s.add('BUTTON'));
    const e = s.top.keydown('Escape');
    // 開選單的這一下按鍵到此為止：只開不關（選單開著時 Esc 的返回處理是下一下才輪到）
    assert.deepEqual(s.menus, ['esc']);
    assert.equal(e.stopped, true, '同一下按鍵不再往下傳');
    // 下一下 Esc 才是選單的返回
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, ['esc', 'back']);
  });

  test(`${escMode}：容器裡的 <button>：樓層自己 preventDefault 了：不開`, (t) => {
    const s = setupScene(t, { escMode });
    s.focus(s.add('BUTTON'));
    s.top.keydown('Escape', { between: (e) => e.preventDefault() });
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：容器裡的 <button>：樓層 stopPropagation（冒泡到不了視窗）：不開`, (t) => {
    const s = setupScene(t, { escMode });
    s.focus(s.add('BUTTON'));
    const e = s.top.keydown('Escape', { between: (x) => x.stopPropagation() });
    assert.equal(e.prevented, false, '主程式不動這一下按鍵');
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：輸入框自己的處理把焦點移走（關掉對話框）：照按下去那一刻的焦點算，不開選單`, (t) => {
    const s = setupScene(t, { escMode });
    s.focus(s.add('INPUT'));
    const e = s.top.keydown('Escape', { between: () => s.focus(null) });
    assert.equal(e.prevented, false, '主程式不動這一下按鍵');
    assert.deepEqual(s.menus, []);
  });

  for (const [name, pick] of [['頁面本身', () => null], ['☰ 鈕', (s) => s.outside]]) {
    test(`${escMode}：容器外面（${name}）有焦點：和之前一樣，主程式攔下來開選單一次`, (t) => {
      const s = setupScene(t, { escMode });
      s.add('INPUT'); // 容器裡有輸入框，但焦點不在裡面
      s.focus(pick(s));
      const e = s.top.keydown('Escape');
      assert.equal(e.stopped, true);
      assert.equal(e.prevented, true);
      assert.deepEqual(s.menus, ['esc']);
    });
  }

  test(`${escMode}：焦點在畫布上：和之前一樣，主程式不搶（共用輸入處理）`, (t) => {
    const s = setupScene(t, { escMode });
    s.add('INPUT');
    const e = s.press('Escape');
    assert.equal(e.stopped, false);
    assert.equal(s.got.filter((x) => x.id === 'ui.back').length, 1);
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：按住不放（repeat）：容器裡的按鈕不重複開，也不在容器外重複開`, (t) => {
    const s = setupScene(t, { escMode });
    const button = s.add('BUTTON');
    s.focus(button);
    s.top.keydown('Escape');
    s.top.keydown('Escape', { repeat: true });
    s.top.keydown('Escape', { repeat: true });
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：調整觸控按鍵位置時，容器裡的按鈕按 Esc 也不開選單`, (t) => {
    const state = { editing: true };
    const container = fakeHost();
    const s = setupNative(t, { escMode, sceneHost: container.host, touch: { get layoutEditing() { return state.editing; } } });
    const button = container.add('BUTTON');
    s.doc.activeElement = button;
    s.top.doc.activeElement = button;
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, []);
  });

  // 輸入法組字、修飾鍵：不管焦點在哪裡都什麼都不做、不攔
  const FOCUS_SPOTS = {
    畫布: (s) => s.focus(s.canvas),
    容器裡的輸入框: (s) => s.focus(s.add('INPUT')),
    容器外: (s) => s.focus(s.outside),
  };
  const GUARDS = {
    組字中: { isComposing: true },
    'keyCode 229': { keyCode: 229 },
    Ctrl: { ctrlKey: true },
    Alt: { altKey: true },
    Meta: { metaKey: true },
  };
  for (const [spotName, focusAt] of Object.entries(FOCUS_SPOTS)) {
    for (const [guardName, guard] of Object.entries(GUARDS)) {
      test(`${escMode}：${guardName}、焦點在${spotName}：主程式什麼都不做，不攔`, (t) => {
        const s = setupScene(t, { escMode });
        focusAt(s);
        const e = s.top.keydown('Escape', guard);
        assert.equal(e.stopped, false);
        assert.equal(e.prevented, false);
        assert.deepEqual(s.menus, []);
        assert.deepEqual(s.rows().filter((r) => r[0] === 'menu-open'), []);
      });
    }
  }
}

test('沒有傳場景容器：焦點在畫布以外的元素時，行為和以前一樣（攔下來開選單）', (t) => {
  const s = setupNative(t, { escMode: 'rfc0004' }); // 沒有 sceneHost
  s.doc.activeElement = { tagName: 'INPUT' };
  s.top.doc.activeElement = s.doc.activeElement;
  const e = s.top.keydown('Escape');
  assert.equal(e.stopped, true);
  assert.deepEqual(s.menus, ['esc']);
});

// ---- 操作權通知（給嵌入的舊頁轉接器用）、舊頁的攔截層級 ----

test('waitFor：條件成立就回來；逾時丟出說明清楚的錯誤', async () => {
  let n = 0;
  await waitFor(() => ++n >= 3);
  assert.ok(n >= 3);
  await assert.rejects(waitFor(() => false, { timeoutMs: 30, stepMs: 5 }), /條件還是沒有成立/);
});

test('attachDocument 的 onActiveChange：操作權在「場景」和「不是場景」之間切換時才通知，同一個狀態不重複', (t) => {
  const s = setupLog(t);
  const frame = fakePage();
  const calls = [];
  s.input.attachDocument(frame.win, { onActiveChange: (active) => calls.push(active) });
  s.input.setOwner('travel');
  s.input.setOwner('menu');
  assert.deepEqual(calls, [], '一直不是場景，不通知');
  s.input.setOwner('scene');
  s.input.setOwner('scene');
  assert.deepEqual(calls, [true]);
  s.input.setOwner('menu');
  s.input.setOwner('travel');
  assert.deepEqual(calls, [true, false]);
  s.input.setOwner('scene');
  s.input.setOwner('boot');
  assert.deepEqual(calls, [true, false, true, false]);
});

test('attachDocument 的 onActiveChange：解除之後不再通知；回呼丟錯記警告，不擋其他回呼和操作權切換', (t) => {
  const warnings = [];
  const top = fakePage();
  const saved = { document: globalThis.document, window: globalThis.window, Element: globalThis.Element };
  Object.assign(globalThis, { document: top.doc, window: top.win, Element: FakeElement });
  t.after(() => Object.assign(globalThis, saved));
  const input = createInputService({ log: { info() {}, warn: (...a) => warnings.push(a.join(' ')), error() {} }, touch: { setActive() {}, dispose() {} } });
  const a = [];
  const b = [];
  const releaseA = input.attachDocument(fakePage().win, { onActiveChange: (v) => { a.push(v); throw new Error('回呼壞了'); } });
  input.attachDocument(fakePage().win, { onActiveChange: (v) => b.push(v) });
  input.setOwner('scene');
  assert.deepEqual(a, [true]);
  assert.deepEqual(b, [true], '前一個回呼丟錯，後一個照樣收到');
  assert.equal(input.owner, 'scene');
  assert.ok(warnings.some((w) => w.includes('輸入')), warnings.join('\n'));
  releaseA();
  releaseA(); // 重複解除不出錯
  input.setOwner('menu');
  assert.deepEqual(a, [true], '解除之後不再通知');
  assert.deepEqual(b, [true, false]);
  // 不是函式的回呼當作沒有
  assert.doesNotThrow(() => input.attachDocument(fakePage().win, { onActiveChange: 'x' }));
  assert.doesNotThrow(() => input.setOwner('scene'));
});

test('舊頁的攔截：視窗和文件兩個層級都在捕獲階段接上，同一個事件只處理一次', (t) => {
  const s = setupLog(t, { escMode: 'menu-once', onMenu: (why, input) => input.setOwner('menu') });
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  const types = ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel', 'touchstart'];
  for (const type of types) {
    assert.ok(frame.listeners('win', type).some((l) => l.capture), `視窗的 ${type} 捕獲監聽`);
    assert.ok(frame.listeners('doc', type).some((l) => l.capture), `文件的 ${type} 捕獲監聽`);
  }
  // 操作權不在場景：同一個事件送給視窗再送給文件，只被攔一次（被攔下的事件文件那一層不再處理）
  s.input.setOwner('travel');
  const stops = [];
  const event = { code: 'KeyW', target: null, repeat: false, preventDefault() { stops.push('prevent'); }, stopImmediatePropagation() { stops.push('stop'); } };
  frame.deliverCapture('keydown', event);
  assert.equal(stops.filter((x) => x === 'stop').length, 1, `同一個事件被處理了不只一次：${stops}`);
  assert.equal(stops.filter((x) => x === 'prevent').length, 1, `同一個事件被處理了不只一次：${stops}`);
  // Esc 的紀錄也只記一次
  s.input.setOwner('scene');
  s.input.clearEscLog();
  frame.deliverCapture('keydown', { code: 'Escape', target: null, repeat: false, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(s.rows().filter((r) => r[0] === 'esc').length, 1, JSON.stringify(s.rows()));
});

test('舊頁的攔截：只掛在文件那一層時一樣攔得住（視窗那一層的監聽沒有先處理這個事件）', (t) => {
  const s = setupLog(t);
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  s.input.setOwner('travel');
  const calls = [];
  const event = { code: 'KeyW', target: null, repeat: false, preventDefault() { calls.push('prevent'); }, stopImmediatePropagation() { calls.push('stop'); } };
  for (const fn of frame.listeners('doc', 'keydown').filter((l) => l.capture)) fn(event);
  assert.deepEqual(calls.sort(), ['prevent', 'stop']);
});

test('舊頁的攔截：解除之後視窗和文件兩層都不再處理', (t) => {
  const s = setupLog(t);
  const frame = fakePage();
  const release = s.input.attachDocument(frame.win, {});
  s.input.setOwner('travel');
  release();
  // 假的文件不會真的移除監聽；瀏覽器會在 signal 被取消時移除，這裡的 deliverCapture 照同樣的規則略過
  const calls = [];
  const event = { code: 'KeyW', target: null, repeat: false, preventDefault() { calls.push('prevent'); }, stopImmediatePropagation() { calls.push('stop'); } };
  frame.deliverCapture('keydown', event);
  assert.deepEqual(calls, []);
  for (const type of ['keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel', 'touchstart']) {
    const left = [...frame.listeners('win', type), ...frame.listeners('doc', type)].filter((l) => !l.signal?.aborted);
    assert.deepEqual(left, [], `${type} 還有沒解除的監聽`);
  }
});

// 三個時點：不搶焦點的舊頁，在這些時候收不到鍵盤
function legacyKeyProbe(s) {
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  const received = [];
  // 照瀏覽器的順序送一個按鍵給舊頁：主程式的捕獲攔截先處理；沒被攔下才輪到舊頁自己的元素（between）和冒泡監聽
  const press = (code) => {
    const bubble = [];
    const event = frame.keydown(code, { between: () => received.push(`${code}:target`) });
    return { event, received: received.filter((x) => x.startsWith(code)), bubble };
  };
  return { frame, press, received };
}

test('不搶焦點的舊頁：錯誤畫面蓋著時收不到鍵盤（W、Enter、空白、方向鍵、Tab 都被攔下）', (t) => {
  const s = setup(t);
  const probe = legacyKeyProbe(s);
  s.input.setOwner('travel');
  s.showError(LEGACY);
  for (const code of ['KeyW', 'Enter', 'Space', 'ArrowDown', 'Tab']) {
    const r = probe.press(code);
    assert.equal(r.event.stopped, true, code);
    assert.deepEqual(r.received, [], `${code} 不該到舊頁`);
  }
});

test('不搶焦點的舊頁：系統選單開著時收不到鍵盤', (t) => {
  const s = setup(t);
  const probe = legacyKeyProbe(s);
  s.input.setOwner('scene');
  s.input.setOwner('menu');
  s.openMenu();
  for (const code of ['KeyW', 'Enter', 'Space', 'ArrowLeft', 'Tab']) {
    const r = probe.press(code);
    assert.equal(r.event.stopped, true, code);
    assert.deepEqual(r.received, [], `${code} 不該到舊頁`);
  }
});

test('不搶焦點的舊頁：換層中（寫安全點、沒有錯誤畫面）收不到鍵盤；操作權交回場景之後才收得到', (t) => {
  const s = setup(t);
  const probe = legacyKeyProbe(s);
  s.input.setOwner('travel');
  for (const code of ['KeyW', 'Enter', 'Space']) {
    const r = probe.press(code);
    assert.equal(r.event.stopped, true, code);
    assert.deepEqual(r.received, [], code);
  }
  s.input.setOwner('scene');
  const r = probe.press('KeyW');
  assert.equal(r.event.stopped, false);
  assert.deepEqual(r.received, ['KeyW:target'], '對照：操作權在場景時舊頁收得到');
});

test('不搶焦點的舊頁：滑鼠和滾輪在這三個時點一樣被擋，場景手上時不擋', (t) => {
  const s = setup(t);
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  const send = (type) => {
    const calls = [];
    const event = { type, target: null, preventDefault() { calls.push('prevent'); }, stopImmediatePropagation() { calls.push('stop'); } };
    for (const fn of frame.listeners('win', type).filter((l) => l.capture)) fn(event);
    return calls;
  };
  for (const owner of ['travel', 'menu', 'boot']) {
    s.input.setOwner(owner);
    for (const type of ['pointerdown', 'mousedown', 'keyup', 'keypress']) assert.ok(send(type).includes('stop'), `${owner} ${type}`);
  }
  s.input.setOwner('scene');
  for (const type of ['pointerdown', 'mousedown', 'keyup', 'keypress']) assert.deepEqual(send(type), [], type);
});

// ---- 開放式 Shadow DOM：輸入框包在裡面時，主文件的 activeElement 是外面的容器元素 ----
// 開放式：容器的 shadowRoot.activeElement 是真正握有焦點的元素，按鍵事件的 composedPath() 由內往外列出路徑。
// 封閉式：容器的 shadowRoot 是 null，路徑從外面看只到容器為止
const shadowHostOf = (s, inner, { tag = 'DIV' } = {}) => s.add(tag, { shadowRoot: { activeElement: inner } });
const pathOf = (inner, ...hosts) => [inner, { nodeType: 11 }, ...hosts]; // 中間那個是 #document-fragment

for (const escMode of BOTH) {
  for (const [name, inner] of [
    ['input', { tagName: 'INPUT', isContentEditable: false }],
    ['textarea', { tagName: 'TEXTAREA', isContentEditable: false }],
    ['可編輯區塊', { tagName: 'DIV', isContentEditable: true }],
  ]) {
    test(`${escMode}：開放式 Shadow DOM 裡的 ${name} 有焦點：不開選單，不動這一下按鍵`, (t) => {
      const s = setupScene(t, { escMode });
      const host = shadowHostOf(s, inner);
      s.focus(host);
      let seen = false;
      const e = s.top.keydown('Escape', { path: pathOf(inner, host), between: () => { seen = true; } });
      assert.equal(seen, true, '裡面的元素收得到');
      assert.equal(e.stopped, false);
      assert.equal(e.prevented, false, '主程式不動這一下按鍵');
      assert.deepEqual(s.menus, []);
      assert.deepEqual(s.rows().filter((r) => r[0] === 'menu-open'), []);
    });

    test(`${escMode}：開放式 Shadow DOM 裡的 ${name}：只靠 composedPath 認得（活動元素查不到裡面）也不開`, (t) => {
      const s = setupScene(t, { escMode });
      const host = s.add('DIV'); // 沒有可讀的 shadowRoot
      s.focus(host);
      s.top.keydown('Escape', { path: pathOf(inner, host) });
      assert.deepEqual(s.menus, []);
    });
  }

  test(`${escMode}：開放式 Shadow DOM 裡的 input：只靠往下找焦點認得（路徑讀不到）也不開`, (t) => {
    const s = setupScene(t, { escMode });
    const inner = { tagName: 'INPUT', isContentEditable: false };
    s.focus(shadowHostOf(s, inner));
    s.top.keydown('Escape'); // 沒有路徑
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：兩層巢狀的開放式 Shadow DOM 裡的 input：不開選單`, (t) => {
    const s = setupScene(t, { escMode });
    const inner = { tagName: 'INPUT', isContentEditable: false };
    const middle = { tagName: 'DIV', isContentEditable: false, shadowRoot: { activeElement: inner } };
    const outer = shadowHostOf(s, middle);
    s.focus(outer);
    const e = s.top.keydown('Escape', { path: pathOf(inner, middle, outer) });
    assert.equal(e.prevented, false);
    assert.deepEqual(s.menus, []);
    // 只靠往下找也要找得到兩層
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：開放式 Shadow DOM 裡的按鈕：照原本的規則開選單一次，而且這一下按鍵要吃掉`, (t) => {
    const s = setupScene(t, { escMode, menuTakesOwner: true });
    const inner = { tagName: 'BUTTON', isContentEditable: false };
    const host = shadowHostOf(s, inner);
    s.focus(host);
    const defaultActions = [];
    const e = s.top.keydown('Escape', {
      path: pathOf(inner, host),
      after: () => { if (s.input.owner === 'menu') defaultActions.push('關掉對話框'); },
    });
    assert.deepEqual(s.menus, ['esc']);
    assert.equal(e.prevented, true);
    assert.equal(e.stopped, true);
    assert.deepEqual(defaultActions, []);
  });

  test(`${escMode}：開放式 Shadow DOM 裡的按鈕：樓層自己 preventDefault 了就不開`, (t) => {
    const s = setupScene(t, { escMode });
    const inner = { tagName: 'BUTTON', isContentEditable: false };
    const host = shadowHostOf(s, inner);
    s.focus(host);
    s.top.keydown('Escape', { path: pathOf(inner, host), between: (e) => e.preventDefault() });
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：開放式 Shadow DOM 裡的 input：輸入法組字中、帶修飾鍵的 Esc 一樣什麼都不做`, (t) => {
    const s = setupScene(t, { escMode });
    const inner = { tagName: 'INPUT', isContentEditable: false };
    const host = shadowHostOf(s, inner);
    s.focus(host);
    for (const guard of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const e = s.top.keydown('Escape', { ...guard, path: pathOf(inner, host) });
      assert.equal(e.stopped, false);
      assert.equal(e.prevented, false);
    }
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：封閉式 Shadow DOM 裡的 input 自己 preventDefault：不開選單（元件要自己這樣做）`, (t) => {
    const s = setupScene(t, { escMode });
    const host = s.add('DIV', { shadowRoot: null }); // 封閉式：從外面讀不到 shadowRoot
    s.focus(host);
    const e = s.top.keydown('Escape', { path: [host], between: (x) => x.preventDefault() });
    assert.equal(e.prevented, true, '是元件自己擋的，不是主程式');
    assert.deepEqual(s.menus, []);
    assert.deepEqual(s.rows().filter((r) => r[0] === 'menu-open'), []);
  });

  test(`${escMode}：封閉式 Shadow DOM 裡的 input 沒有 preventDefault：從外面看不出是輸入框，照一般元素規則開一次（文件要寫明）`, (t) => {
    const s = setupScene(t, { escMode });
    const host = s.add('DIV', { shadowRoot: null });
    s.focus(host);
    s.top.keydown('Escape', { path: [host] });
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：捕獲階段就記下是不是輸入框：焦點在 Shadow DOM 裡，元素處理時把焦點移走也照按下去那一刻算`, (t) => {
    const s = setupScene(t, { escMode });
    const inner = { tagName: 'INPUT', isContentEditable: false };
    const host = shadowHostOf(s, inner);
    s.focus(host);
    const e = s.top.keydown('Escape', { path: pathOf(inner, host), between: () => s.focus(null) });
    assert.equal(e.prevented, false);
    assert.deepEqual(s.menus, []);
  });

  test(`${escMode}：同一個 Shadow DOM 裡先按輸入框、再按按鈕：兩下各照各的算，不留上一下的判斷`, (t) => {
    const s = setupScene(t, { escMode });
    const input = { tagName: 'INPUT', isContentEditable: false };
    const button = { tagName: 'BUTTON', isContentEditable: false };
    const host = s.add('DIV', { shadowRoot: { activeElement: input } });
    s.focus(host);
    s.top.keydown('Escape', { path: pathOf(input, host) });
    assert.deepEqual(s.menus, []);
    host.shadowRoot.activeElement = button;
    s.top.keydown('Escape', { path: pathOf(button, host) });
    assert.deepEqual(s.menus, ['esc']);
  });
}

test('開放式 Shadow DOM：shadowRoot 在往下找的路上出怪（讀取丟錯、循環）：不當機、當作不是輸入框', (t) => {
  const s = setupScene(t, { escMode: 'rfc0004' });
  const loop = { tagName: 'DIV', isContentEditable: false };
  loop.shadowRoot = { activeElement: loop }; // 自己指自己
  const bad = s.add('DIV');
  Object.defineProperty(bad, 'shadowRoot', { get() { throw new Error('讀取失敗'); } });
  s.focus(s.add('DIV', { shadowRoot: { activeElement: loop } }));
  assert.doesNotThrow(() => s.top.keydown('Escape'));
  s.focus(bad);
  assert.doesNotThrow(() => s.top.keydown('Escape', { path: [bad] }));
});

test('沒有 composedPath 的事件（舊版瀏覽器、合成事件）：照往下找焦點的結果判斷，不丟錯', (t) => {
  const s = setupScene(t, { escMode: 'rfc0004' });
  const inner = { tagName: 'INPUT', isContentEditable: false };
  s.focus(shadowHostOf(s, inner));
  const original = s.top.keydown;
  assert.doesNotThrow(() => {
    // 直接送一個沒有 composedPath 的事件
    s.top.keydownEvent({ code: 'Escape', repeat: false, target: null, defaultPrevented: false, preventDefault() {}, stopImmediatePropagation() {} });
  });
  assert.ok(original);
  assert.deepEqual(s.menus, []);
});

test('開放式 Shadow DOM：兩個元素的 shadowRoot 互相指來指去也不會卡住，最後照找到的元素判斷', { timeout: 5000 }, (t) => {
  const s = setupScene(t, { escMode: 'rfc0004' });
  const a = { tagName: 'DIV', isContentEditable: false };
  const b = { tagName: 'DIV', isContentEditable: false };
  a.shadowRoot = { activeElement: b };
  b.shadowRoot = { activeElement: a };
  s.focus(s.add('DIV', { shadowRoot: { activeElement: a } }));
  assert.doesNotThrow(() => s.top.keydown('Escape'));
  assert.deepEqual(s.menus, ['esc'], '兩個都不是輸入框：照一般元素開一次');
});

test('事件的 composedPath() 讀取丟錯：不當機，照往下找焦點的結果判斷', (t) => {
  const s = setupScene(t, { escMode: 'rfc0004' });
  const inner = { tagName: 'INPUT', isContentEditable: false };
  s.focus(s.add('DIV', { shadowRoot: { activeElement: inner } }));
  let events = 0;
  const send = () => s.top.keydownEvent({
    code: 'Escape', repeat: false, target: null, defaultPrevented: false,
    composedPath() { events++; throw new Error('讀取失敗'); },
    preventDefault() {}, stopImmediatePropagation() {},
  });
  assert.doesNotThrow(send);
  assert.deepEqual(s.menus, [], '往下找已經找到輸入框');
  s.focus(s.add('DIV'));
  assert.doesNotThrow(send);
  assert.ok(events >= 1);
  assert.deepEqual(s.menus, ['esc'], '兩邊都不是：照一般元素開一次');
});

// ---- 沒有綁畫布的場景：「只開一次選單」規則也要避開輸入框、組字和系統組合鍵 ----
// 整個場景是表單、或嵌入的舊頁，都走這一條路
function setupUnbound(t, { escMode = 'menu-once' } = {}) {
  const container = fakeHost();
  const menus = [];
  const s = setupLog(t, { escMode, sceneHost: container.host, onMenu: (why) => menus.push(why) });
  s.input.setOwner('scene');
  const focus = (el) => { s.top.doc.activeElement = el; };
  return { ...s, ...container, menus, focus };
}

const UNBOUND_TYPING = {
  '<input>': () => ({ tagName: 'INPUT', isContentEditable: false }),
  '<textarea>': () => ({ tagName: 'TEXTAREA', isContentEditable: false }),
  contenteditable: () => ({ tagName: 'DIV', isContentEditable: true }),
};

for (const [name, make] of Object.entries(UNBOUND_TYPING)) {
  test(`沒綁畫布、menu-once：焦點在 ${name}：不攔、不開選單，讓它自己處理`, (t) => {
    const s = setupUnbound(t);
    s.focus(s.add(make().tagName, make()));
    let seen = false;
    const e = s.top.keydown('Escape', { between: () => { seen = true; } });
    assert.equal(seen, true, '輸入框收得到這一下');
    assert.equal(e.stopped, false);
    assert.equal(e.prevented, false);
    assert.deepEqual(s.menus, []);
    assert.deepEqual(s.rows().filter((r) => r[0] === 'menu-open'), []);
  });
}

test('沒綁畫布、menu-once：開放式 Shadow DOM 裡的輸入框：不攔、不開選單', (t) => {
  const s = setupUnbound(t);
  const inner = { tagName: 'INPUT', isContentEditable: false };
  const host = shadowHostOf(s, inner);
  s.focus(host);
  const e = s.top.keydown('Escape', { path: pathOf(inner, host) });
  assert.equal(e.stopped, false);
  assert.equal(e.prevented, false);
  assert.deepEqual(s.menus, []);
});

for (const [name, guard] of [['組字中', { isComposing: true }], ['keyCode 229', { keyCode: 229 }], ['Ctrl', { ctrlKey: true }], ['Alt', { altKey: true }], ['Meta', { metaKey: true }]]) {
  test(`沒綁畫布、menu-once：${name}：不攔、不開選單（焦點在按鈕或頁面本體也一樣）`, (t) => {
    const s = setupUnbound(t);
    for (const el of [s.add('BUTTON'), null]) {
      s.focus(el);
      const e = s.top.keydown('Escape', guard);
      assert.equal(e.stopped, false);
      assert.equal(e.prevented, false);
    }
    assert.deepEqual(s.menus, []);
  });
}

test('沒綁畫布、menu-once：焦點在一般按鈕或頁面本體：和以前一樣，攔下來開一次選單', (t) => {
  for (const pick of [(s) => s.add('BUTTON'), () => null, () => ({ tagName: 'BODY', isContentEditable: false })]) {
    const s = setupUnbound(t);
    s.focus(pick(s));
    const e = s.top.keydown('Escape');
    assert.equal(e.stopped, true);
    assert.equal(e.prevented, true);
    assert.deepEqual(s.menus, ['esc']);
  }
});

test('沒綁畫布、rfc0004：什麼都不做（和以前一樣）', (t) => {
  const s = setupUnbound(t, { escMode: 'rfc0004' });
  s.focus(s.add('INPUT'));
  const e = s.top.keydown('Escape');
  assert.equal(e.stopped, false);
  assert.deepEqual(s.menus, []);
});

test('嵌入的舊頁（子頁的鍵盤事件）、menu-once：輸入框、組字、Ctrl 都不攔；一般元素照舊攔下開一次', (t) => {
  const menus = [];
  const s = setupLog(t, { escMode: 'menu-once', onMenu: (why) => menus.push(why) });
  const frame = fakePage();
  s.input.attachDocument(frame.win, {});
  s.input.setOwner('scene');
  for (const [name, el] of [['input', { tagName: 'INPUT' }], ['textarea', { tagName: 'TEXTAREA' }], ['contenteditable', { tagName: 'DIV', isContentEditable: true }]]) {
    frame.doc.activeElement = el;
    const e = frame.keydown('Escape');
    assert.equal(e.stopped, false, name);
    assert.equal(e.prevented, false, name);
  }
  const inner = { tagName: 'INPUT', isContentEditable: false };
  frame.doc.activeElement = { tagName: 'DIV', isContentEditable: false, shadowRoot: { activeElement: inner } };
  assert.equal(frame.keydown('Escape', { path: pathOf(inner, frame.doc.activeElement) }).stopped, false, 'Shadow DOM 裡的輸入框');
  frame.doc.activeElement = { tagName: 'DIV', isContentEditable: false };
  for (const guard of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
    assert.equal(frame.keydown('Escape', guard).stopped, false, JSON.stringify(guard));
  }
  assert.deepEqual(menus, []);
  const e = frame.keydown('Escape');
  assert.equal(e.stopped, true);
  assert.equal(e.prevented, true);
  assert.deepEqual(menus, ['esc']);
});

// ---- 場景容器裡開著原生的模態對話框：Esc 留給瀏覽器關它 ----
const dialogEl = ({ modal = true, open = true, matchesThrows = false } = {}) => ({
  tagName: 'DIALOG',
  isContentEditable: false,
  open,
  modal,
  matches(selector) {
    if (matchesThrows) throw new SyntaxError(`'${selector}' is not a valid selector`);
    return selector === ':modal' ? this.open && this.modal : false;
  },
});

for (const escMode of BOTH) {
  test(`${escMode}：有綁畫布：場景容器裡有開著的模態 dialog，焦點在裡面的按鈕：Esc 主程式完全不插手`, (t) => {
    const s = setupScene(t, { escMode });
    s.add('DIALOG', dialogEl());
    s.focus(s.add('BUTTON'));
    let seen = false;
    const e = s.top.keydown('Escape', { between: () => { seen = true; } });
    assert.equal(seen, true, '對話框裡的元素收得到這一下');
    assert.equal(e.stopped, false);
    assert.equal(e.prevented, false, '不 preventDefault：瀏覽器才會用 Esc 關掉對話框');
    assert.deepEqual(s.menus, []);
    assert.deepEqual(s.rows().filter((r) => r[0] === 'menu-open'), []);
  });

  test(`${escMode}：有綁畫布：dialog 是用 show() 開的（不是模態）或已經關了：照原本的規則開一次`, (t) => {
    for (const opts of [{ modal: false }, { open: false }]) {
      const s = setupScene(t, { escMode });
      s.add('DIALOG', dialogEl(opts));
      s.focus(s.add('BUTTON'));
      s.top.keydown('Escape');
      assert.deepEqual(s.menus, ['esc'], JSON.stringify(opts));
    }
  });

  test(`${escMode}：有綁畫布：環境不認得 :modal（matches 丟錯）：照原本的規則，不出錯`, (t) => {
    const s = setupScene(t, { escMode });
    s.add('DIALOG', dialogEl({ matchesThrows: true }));
    s.focus(s.add('BUTTON'));
    assert.doesNotThrow(() => s.top.keydown('Escape'));
    assert.deepEqual(s.menus, ['esc']);
  });

  test(`${escMode}：有綁畫布：主程式自己的選單開著（操作權在選單）：Esc 仍然是返回，即使場景裡也有模態 dialog`, (t) => {
    const s = setupScene(t, { escMode });
    s.add('DIALOG', dialogEl());
    s.input.setOwner('menu');
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, ['back']);
  });

  test(`${escMode}：有綁畫布：dialog 關掉之後，下一下 Esc 又照原本的規則`, (t) => {
    const s = setupScene(t, { escMode });
    const dlg = s.add('DIALOG', dialogEl());
    s.focus(s.add('BUTTON'));
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, []);
    dlg.open = false;
    s.top.keydown('Escape');
    assert.deepEqual(s.menus, ['esc']);
  });
}

test('menu-once：沒綁畫布：場景容器裡有開著的模態 dialog：Esc 主程式完全不插手', (t) => {
  const s = setupUnbound(t);
  s.add('DIALOG', dialogEl());
  s.focus(s.add('BUTTON'));
  const e = s.top.keydown('Escape');
  assert.equal(e.stopped, false);
  assert.equal(e.prevented, false);
  assert.deepEqual(s.menus, []);
});

test('menu-once：沒綁畫布：dialog 不是模態、已關、或 matches 丟錯：照原本的規則攔下開一次', (t) => {
  for (const opts of [{ modal: false }, { open: false }, { matchesThrows: true }]) {
    const s = setupUnbound(t);
    s.add('DIALOG', dialogEl(opts));
    s.focus(s.add('BUTTON'));
    let e;
    assert.doesNotThrow(() => { e = s.top.keydown('Escape'); });
    assert.equal(e.stopped, true, JSON.stringify(opts));
    assert.deepEqual(s.menus, ['esc'], JSON.stringify(opts));
  }
});

test('場景容器查 dialog 時出怪（querySelectorAll 丟錯）：不當機，照原本的規則', (t) => {
  const s = setupScene(t, { escMode: 'rfc0004' });
  s.host.querySelectorAll = () => { throw new Error('壞了'); };
  s.focus(s.add('BUTTON'));
  assert.doesNotThrow(() => s.top.keydown('Escape'));
  assert.deepEqual(s.menus, ['esc']);
});

// ---- 樓層的輸入處理函式（dispatch、reset、present、getInteractTarget）丟錯 ----
// 原則：只影響那一下，主程式記一次錯誤，之後照常；ui.back 丟錯當成樓層沒接手（Esc 照樣開得了選單）
function setupFaulty(t, { escMode = 'rfc0004', dispatch, reset, present, getInteractTarget, withTouch = false, hooks, logError } = {}) {
  const errors = [];
  const warnings = [];
  const log = { info() {}, warn: (...a) => warnings.push(a), error: (...a) => (logError ? logError(...a) : errors.push(a)) };
  const menus = [];
  const calls = { dispatch: [], reset: [], present: 0, target: 0 };
  const floorFns = {
    floor: 80,
    dispatch: (e) => { calls.dispatch.push(e); return dispatch ? dispatch(e) : 'accepted'; },
    reset: (why) => { calls.reset.push(why); reset?.(why); },
    present: () => { calls.present++; present?.(); },
    getInteractTarget: () => { calls.target++; return getInteractTarget ? getInteractTarget() : undefined; },
  };
  const ref = {};
  let touch = { attach: () => Object.assign(() => {}, { tick() {} }) };
  const made = { huds: [], bridges: [], destroyed: 0 };
  if (withTouch) {
    const load = async () => ({
      createActionBridge: (adapter) => { const b = { adapter, send(msg) { if (msg.type === 'reset') adapter.reset(msg.reason); } }; made.bridges.push(b); return b; },
      createTouchHud: () => {
        const hud = { el: { style: {} }, registerInteract() {}, unregisterInteract() {}, reset() {}, destroy() { made.destroyed++; } };
        made.huds.push(hud);
        return hud;
      },
    });
    touch = createTouchService({
      log, load, isTouchDevice: () => true,
      doc: { head: { append(node) { node.onload?.(); } }, body: {}, createElement: () => ({}) },
      onSystemMenu: (why) => menus.push(why),
      isSceneActive: () => ref.input?.owner === 'scene',
    });
  }
  const s = setupLog(t, {
    escMode, log, touch,
    // 開系統選單：鍵鼠那邊由輸入服務呼叫，觸控那邊由觸控服務自己呼叫，都記在同一份
    onMenu: (why) => menus.push(why),
  });
  ref.input = s.input;
  const page = fakeCanvas();
  // hooks：整個換成自己做的物件（例如屬性是 getter 的），測綁定時怎麼讀
  const unbind = s.input.bindCanvas(page.canvas, hooks ?? floorFns);
  t.after(() => { try { unbind(); } catch {} });
  s.input.setOwner('scene');
  const press = (code) => page.send(page.win, 'keydown', { code });
  const release = (code) => page.send(page.win, 'keyup', { code });
  // 一次完整的 Esc：先給主程式的捕獲監聽，沒被攔下才送到共用輸入
  const esc = () => {
    const event = s.top.keydown('Escape');
    if (!event.stopped) page.send(page.win, 'keydown', { code: 'Escape' });
    return event;
  };
  const touchSend = async (event) => {
    await waitFor(() => made.bridges.length > 0);
    return made.bridges[0].adapter.dispatch(event);
  };
  // 回傳值包一層：async 函式回傳東西時會去讀它的 then，樓層回傳的怪物件（讀 then 會丟錯、或本身是 Promise）會被它吞掉
  const touchSendRaw = async (event) => ({ result: (await waitFor(() => made.bridges.length > 0), made.bridges[0].adapter.dispatch(event)) });
  return { ...s, ...page, errors, warnings, menus, calls, press, release, esc, unbind, made, touchSend, touchSendRaw, floorFns };
}

const boom = (message = '樓層壞了') => () => { throw new Error(message); };

test('鍵鼠：dispatch 丟錯：記一次錯誤；這一下之後鍵盤照樣送得進樓層', (t) => {
  let n = 0;
  const s = setupFaulty(t, { dispatch: (e) => { if (e.id === 'move.forward' && n++ === 0) throw new Error('第一下壞了'); return 'accepted'; } });
  s.press('KeyW');
  assert.equal(s.errors.length, 1, '記一次');
  s.release('KeyW');
  s.press('KeyW');
  assert.deepEqual(s.calls.dispatch.map((e) => `${e.id}:${e.phase}`).filter((x) => x.startsWith('move.forward')), ['move.forward:start', 'move.forward:start'], '第二下送得到');
  assert.equal(s.errors.length, 1, '第二下沒壞，不再記');
});

test('鍵鼠：dispatch 丟錯之後 Esc 仍然開得了選單，操作權還在場景', (t) => {
  const s = setupFaulty(t, { dispatch: (e) => { if (e.id === 'move.forward') throw new Error('壞了'); return 'rejected'; } });
  s.press('KeyW');
  s.release('KeyW');
  s.esc();
  assert.deepEqual(s.menus, ['esc']);
  assert.equal(s.input.owner, 'scene');
});

test('鍵鼠：ui.back 的 dispatch 丟錯：當成樓層沒接手，開系統選單一次，記一次錯誤', (t) => {
  const s = setupFaulty(t, { dispatch: (e) => { if (e.id === 'ui.back') throw new Error('back 壞了'); return 'accepted'; } });
  s.esc();
  assert.deepEqual(s.menus, ['esc']);
  assert.equal(s.errors.length, 1);
});

test('鍵鼠：reset 丟錯（視窗失焦）：記一次錯誤，之後鍵盤照樣送得進樓層', (t) => {
  const s = setupFaulty(t, { reset: boom('reset 壞了') });
  s.send(s.win, 'blur', {});
  assert.ok(s.errors.length >= 1, '有記下來');
  s.press('KeyW');
  assert.ok(s.calls.dispatch.some((e) => e.id === 'move.forward'), '失焦之後下一個輸入還送得到');
});

test('鍵鼠：present 丟錯（開輪盤時畫面更新）：記一次錯誤，之後鍵盤照樣送得進樓層', (t) => {
  const s = setupFaulty(t, { present: boom('present 壞了') });
  s.press('Tab');
  assert.ok(s.errors.length >= 1);
  s.press('KeyW');
  assert.ok(s.calls.dispatch.some((e) => e.id === 'move.forward'));
});

test('鍵鼠：getInteractTarget 丟錯（按互動鍵）：記一次錯誤，之後鍵盤照樣送得進樓層', (t) => {
  const s = setupFaulty(t, { getInteractTarget: boom('target 壞了') });
  s.press('KeyF');
  assert.ok(s.errors.length >= 1);
  s.press('KeyW');
  assert.ok(s.calls.dispatch.some((e) => e.id === 'move.forward'));
});

test('鍵鼠：換層時樓層的 reset 丟錯：卸載不丟錯、不擋換層，觸控介面照樣拆掉', (t) => {
  const s = setupFaulty(t, { reset: boom('reset 壞了'), withTouch: true });
  assert.doesNotThrow(() => s.unbind());
  assert.ok(s.errors.length >= 1);
});

test('觸控：dispatch 丟錯：只影響那一下，之後的動作照樣送得到', async (t) => {
  let n = 0;
  const s = setupFaulty(t, { withTouch: true, dispatch: () => { if (n++ === 0) throw new Error('壞了一下'); return 'accepted'; } });
  assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected', '壞的那一下回 rejected');
  assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'accepted');
  assert.equal(s.errors.length, 1);
});

test('觸控：ui.back 的 dispatch 丟錯：當成沒接手，開系統選單', async (t) => {
  const s = setupFaulty(t, { withTouch: true, dispatch: boom('back 壞了') });
  await s.touchSend({ id: 'ui.back', phase: 'fire' });
  assert.deepEqual(s.menus, ['touch']);
  assert.equal(s.errors.length, 1);
});

test('觸控：reset 丟錯：記一次錯誤，之後動作照樣送得到', async (t) => {
  const s = setupFaulty(t, { withTouch: true, reset: boom('reset 壞了') });
  await waitFor(() => s.made.bridges.length > 0);
  s.made.bridges[0].send({ type: 'reset', reason: 'inactive' });
  assert.ok(s.errors.length >= 1);
  assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'accepted');
});

test('觸控：getInteractTarget 丟錯（每幀都呼叫）：連續丟錯只記一次，介面不壞', async (t) => {
  const s = setupFaulty(t, { withTouch: true, getInteractTarget: boom('target 壞了') });
  await waitFor(() => s.made.huds.length > 0);
  for (let i = 0; i < 30; i++) assert.doesNotThrow(() => s.unbind.tick(0));
  assert.equal(s.errors.length, 1);
});

test('同一個錯連續發生：短時間內只記一次，隔一段時間再發生會再記；不同訊息各記各的', async (t) => {
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  let message = '同一個錯';
  const s = setupFaulty(t, { withTouch: true, dispatch: () => { throw new Error(message); } });
  for (let i = 0; i < 50; i++) await s.touchSend({ id: 'move.forward', phase: 'update' });
  assert.equal(s.errors.length, 1, '五十個一樣的錯只記一次');
  clock += 60_000;
  await s.touchSend({ id: 'move.forward', phase: 'update' });
  assert.equal(s.errors.length, 2, '隔了很久再發生，再記一次');
  message = '另一個錯';
  await s.touchSend({ id: 'move.forward', phase: 'update' });
  assert.equal(s.errors.length, 3, '不同訊息各記各的');
});

test('樓層丟出來的東西不是 Error（字串、null、物件）：照樣處理，不當機', async (t) => {
  for (const thrown of ['字串', null, { code: 1 }, undefined, Object.create(null)]) { // 最後一個連轉成字串都會丟錯
    const s = setupFaulty(t, { withTouch: true, dispatch: () => { throw thrown; } });
    assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected');
    assert.ok(s.errors.length >= 1);
  }
  // 鍵鼠那條路沒有別人擋著：記錄錯誤的地方自己出錯，就會讓共用輸入把桌面輸入拆掉
  for (const thrown of ['字串', null, Object.create(null)]) {
    const s = setupFaulty(t, { dispatch: () => { throw thrown; } });
    s.press('KeyW');
    s.release('KeyW');
    s.press('KeyW');
    assert.equal(s.calls.dispatch.filter((e) => e.id === 'move.forward').length, 2, '第二下還送得到');
    assert.equal(s.errors.length, 1);
  }
});

test('樓層沒有給 present 和 getInteractTarget：照樣能用', (t) => {
  const page = fakeCanvas();
  const s = setupLog(t, { touch: { attach: () => Object.assign(() => {}, { tick() {} }) } });
  const unbind = s.input.bindCanvas(page.canvas, { floor: 80, dispatch: () => 'accepted' });
  t.after(unbind);
  s.input.setOwner('scene');
  assert.doesNotThrow(() => { page.send(page.win, 'keydown', { code: 'KeyF' }); page.send(page.win, 'keydown', { code: 'Tab' }); });
});

// ---- 場景容器裡有好幾個 dialog：要全部看過才能下結論 ----
// 樓層常把好幾個 <dialog> 一直放在 DOM 裡，平常都關著，只有其中一個 showModal()
const TWO_DIALOGS = [
  ['第一個關著、第二個是開著的模態', [{ open: false }, {}], true],
  ['第一個用 show() 開（非模態）、第二個是開著的模態', [{ modal: false }, {}], true],
  ['第一個是模態、第二個關著', [{}, { open: false }], true],
  ['三個，只有最後一個是模態', [{ open: false }, { modal: false }, {}], true],
  ['兩個都關著', [{ open: false }, { open: false }], false],
  ['兩個都是 show() 開的非模態', [{ modal: false }, { modal: false }], false],
];

for (const [name, dialogs, leftAlone] of TWO_DIALOGS) {
  test(`有綁畫布、menu-once：場景裡有多個 dialog，${name}：${leftAlone ? 'Esc 主程式完全不插手' : '照原本的規則開一次'}`, (t) => {
    const s = setupScene(t, { escMode: 'menu-once' });
    for (const opts of dialogs) s.add('DIALOG', dialogEl(opts));
    s.focus(s.add('BUTTON'));
    const e = s.top.keydown('Escape');
    assert.deepEqual(s.menus, leftAlone ? [] : ['esc']);
    assert.equal(e.prevented, !leftAlone);
  });

  test(`沒綁畫布、menu-once：場景裡有多個 dialog，${name}：${leftAlone ? 'Esc 主程式完全不插手' : '照原本的規則攔下開一次'}`, (t) => {
    const s = setupUnbound(t);
    for (const opts of dialogs) s.add('DIALOG', dialogEl(opts));
    s.focus(s.add('BUTTON'));
    const e = s.top.keydown('Escape');
    assert.deepEqual(s.menus, leftAlone ? [] : ['esc']);
    assert.equal(e.stopped, !leftAlone);
    assert.equal(e.prevented, !leftAlone);
  });
}

test('重複記錯：不同函式丟出同一句訊息，各記各的（鑰匙是函式加訊息）', async (t) => {
  const s = setupFaulty(t, {
    withTouch: true,
    dispatch: () => { throw new Error('同一句'); },
    reset: boom('同一句'),
  });
  await s.touchSend({ id: 'move.forward', phase: 'update' });
  await waitFor(() => s.made.bridges.length > 0);
  s.made.bridges[0].send({ type: 'reset', reason: 'inactive' });
  assert.equal(s.errors.length, 2, 'dispatch 和 reset 各記一次');
  await s.touchSend({ id: 'move.forward', phase: 'update' });
  s.made.bridges[0].send({ type: 'reset', reason: 'inactive' });
  assert.equal(s.errors.length, 2, '各自的重複照樣不再記');
});

// ---- dispatch 回傳不合法的值：共用輸入只認得 accepted、rejected、unsupported，回傳別的會把桌面輸入拆掉 ----
const BAD_RESULTS = [['undefined（忘了 return）', undefined], ['null', null], ['數字', 42], ['不認得的字串', 'ok'], ['布林', true], ['物件', { accepted: true }]];

for (const [name, bad] of BAD_RESULTS) {
  test(`鍵鼠：dispatch 回傳${name}：當成 rejected，記一次看得懂的錯，之後的輸入照常送到`, (t) => {
    const s = setupFaulty(t, { dispatch: () => bad });
    s.press('KeyW');
    s.release('KeyW');
    s.press('KeyW');
    s.release('KeyW');
    s.press('KeyA');
    assert.deepEqual(s.calls.dispatch.filter((e) => e.phase === 'start').map((e) => e.id), ['move.forward', 'move.forward', 'move.left'], '桌面輸入沒被拆掉');
    // 訊息寫出是哪個動作，所以同一個動作（W 兩次）只記一次，另一個動作（A）另記一次
    assert.equal(s.errors.length, 2, '同一個動作重複只記一次，不同動作各記一次');
  });
}

test('鍵鼠：dispatch 回傳不合法的值：錯誤訊息講明是哪個值、合法的有哪幾個', (t) => {
  const s = setupFaulty(t, { dispatch: () => undefined });
  s.press('KeyW');
  assert.equal(s.errors.length, 1);
  const text = s.errors[0].map((x) => String(x)).join(' ');
  assert.match(text, /undefined/);
  for (const word of ['accepted', 'rejected', 'unsupported']) assert.ok(text.includes(word), word);
});

test('鍵鼠：dispatch 回傳合法的值：原樣通過，沒有錯誤', (t) => {
  for (const ok of ['accepted', 'rejected', 'unsupported']) {
    const s = setupFaulty(t, { dispatch: () => ok });
    s.press('KeyW');
    s.release('KeyW');
    s.press('KeyW');
    assert.equal(s.calls.dispatch.filter((e) => e.id === 'move.forward' && e.phase === 'start').length, 2, ok);
    assert.deepEqual(s.errors, [], ok);
  }
});

test('鍵鼠：ui.back 的 dispatch 回傳不合法的值：當成沒接手，Esc 照樣開系統選單', (t) => {
  for (const [name, bad] of BAD_RESULTS) {
    const s = setupFaulty(t, { dispatch: () => bad });
    s.esc();
    assert.deepEqual(s.menus, ['esc'], name);
    s.press('KeyW');
    s.release('KeyW');
    s.press('KeyW');
    assert.equal(s.calls.dispatch.filter((e) => e.id === 'move.forward' && e.phase === 'start').length, 2, `${name}：桌面輸入還活著`);
  }
});

test('觸控：dispatch 回傳不合法的值：交給橋接器的是 rejected，不會拆掉東西，之後的動作照常；ui.back 當成沒接手開選單', async (t) => {
  const s = setupFaulty(t, { withTouch: true, dispatch: () => undefined });
  // 橋接器會把 accepted、rejected 以外的值當成 unsupported（按鍵變暗），所以主程式要先改成 rejected
  assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected');
  await s.touchSend({ id: 'move.forward', phase: 'start' });
  assert.equal(s.calls.dispatch.length, 2, '第二個動作還送得到');
  await s.touchSend({ id: 'ui.back', phase: 'fire' });
  assert.deepEqual(s.menus, ['touch']);
});

test('觸控：合法的三種值原樣交給橋接器（unsupported 不會被改成 rejected）', async (t) => {
  for (const ok of ['accepted', 'rejected', 'unsupported']) {
    const s = setupFaulty(t, { withTouch: true, dispatch: () => ok });
    assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), ok);
    assert.deepEqual(s.errors, [], ok);
  }
});

for (const [name, bad] of BAD_RESULTS) {
  test(`觸控：dispatch 回傳${name}：交給橋接器的是 rejected，記一次錯、請樓層 reset；ui.back 照樣開選單`, async (t) => {
    const s = setupFaulty(t, { withTouch: true, dispatch: () => bad });
    assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected');
    assert.equal(s.errors.length, 1);
    assert.deepEqual(s.calls.reset, ['dispatch-error']);
    assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected', '之後的動作照常');
    assert.equal(s.calls.dispatch.length, 2);
    await s.touchSend({ id: 'ui.back', phase: 'fire' });
    assert.deepEqual(s.menus, ['touch'], 'ui.back 不是 accepted，開系統選單');
  });
}

test('觸控：dispatch 是 async 函式：交給橋接器的是 rejected，之後才丟的錯照樣記下來，沒有未處理的拒絕', async (t) => {
  const unhandled = watchUnhandled(t);
  const s = setupFaulty(t, { withTouch: true, dispatch: async () => { await null; throw new Error('晚一步才壞'); } });
  assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected');
  await settle();
  assert.equal(s.errors.length, 2, '一筆是回傳了不認得的值，一筆是之後才丟錯');
  assert.deepEqual(unhandled, []);
});

test('觸控：dispatch 丟錯：交給橋接器的是 rejected（原本就是）', async (t) => {
  const s = setupFaulty(t, { withTouch: true, dispatch: boom() });
  assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected');
  assert.equal(s.errors.length, 1);
});

// ---- 四個函式在綁定的那一刻各讀一次 ----
// 屬性可能是每次讀都不一樣的東西：第一次讀到什麼就用什麼
function hooksWithGetters(overrides = {}) {
  const reads = { dispatch: 0, reset: 0, present: 0, getInteractTarget: 0, floor: 0 };
  const calls = [];
  const real = {
    floor: 80,
    dispatch: (e) => { calls.push(['dispatch', e.id]); return 'accepted'; },
    reset: (why) => { calls.push(['reset', why]); },
    present: () => { calls.push(['present']); },
    getInteractTarget: () => { calls.push(['target']); return undefined; },
    ...overrides,
  };
  const hooks = {};
  for (const name of Object.keys(reads)) {
    Object.defineProperty(hooks, name, {
      enumerable: true,
      get() {
        reads[name]++;
        if (reads[name] > 1) {
          // 第二次讀：丟錯（dispatch、reset）或給另一個函式（其他），用了就會露出馬腳
          if (name === 'dispatch' || name === 'reset') throw new Error(`${name} 第二次讀`);
          return () => { calls.push(['被換掉的', name]); };
        }
        return real[name];
      },
    });
  }
  return { hooks, reads, calls };
}

test('綁定時四個屬性各只讀一次；之後輸入、失焦清理、互動鍵、卸載都用第一次讀到的那一份', (t) => {
  const h = hooksWithGetters();
  const s = setupFaulty(t, { hooks: h.hooks });
  s.press('KeyW');
  s.release('KeyW');
  s.press('Tab');
  s.press('KeyF');
  s.send(s.win, 'blur', {});
  s.unbind.tick(0);
  s.unbind();
  assert.deepEqual(h.reads, { dispatch: 1, reset: 1, present: 1, getInteractTarget: 1, floor: 1 }, '每個屬性只讀 1 次');
  assert.ok(h.calls.some(([k]) => k === 'dispatch'));
  assert.ok(h.calls.some(([k]) => k === 'reset'));
  assert.ok(h.calls.some(([k]) => k === 'present'));
  assert.deepEqual(h.calls.filter(([k]) => k === '被換掉的'), [], '沒有用到第二次讀到的東西');
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.warnings, []);
});

test('綁定時四個屬性各只讀一次：觸控那條路一樣', async (t) => {
  const h = hooksWithGetters();
  const s = setupFaulty(t, { withTouch: true, hooks: h.hooks });
  await s.touchSend({ id: 'move.forward', phase: 'start' });
  await s.touchSend({ id: 'ui.back', phase: 'fire' });
  s.unbind.tick(0);
  assert.deepEqual(h.reads, { dispatch: 1, reset: 1, present: 1, getInteractTarget: 1, floor: 1 });
  assert.deepEqual(h.calls.filter(([k]) => k === '被換掉的'), []);
});

test('dispatch 讀取丟錯：記一次錯，這次綁定每個輸入都當成 rejected，解除函式照常可以呼叫；Esc 開得了選單', (t) => {
  const hooks = { floor: 80, reset() {}, present() {}, getInteractTarget() {} };
  Object.defineProperty(hooks, 'dispatch', { enumerable: true, get() { throw new Error('讀不到 dispatch'); } });
  const s = setupFaulty(t, { hooks });
  assert.equal(s.errors.length, 1, '綁定時就記一次，不用等到第一個輸入');
  s.press('KeyW');
  s.press('KeyA');
  s.esc();
  assert.equal(s.errors.length, 1, '之後的輸入不再記');
  assert.deepEqual(s.menus, ['esc']);
  assert.doesNotThrow(() => s.unbind());
});

test('dispatch 不是函式（沒給、字串）：記一次錯，每個輸入當成 rejected，解除函式照常可以呼叫', (t) => {
  for (const bad of [undefined, 'dispatch', 42, null, {}]) {
    const s = setupFaulty(t, { hooks: { floor: 80, reset() {}, present() {}, dispatch: bad } });
    assert.equal(s.errors.length, 1, String(bad));
    s.press('KeyW');
    s.esc();
    assert.equal(s.errors.length, 1, `${String(bad)}：輸入之後不再記`);
    assert.deepEqual(s.menus, ['esc'], String(bad));
    assert.doesNotThrow(() => s.unbind());
  }
});

test('reset、present、getInteractTarget 讀取丟錯：各記一次警告，當成沒給，輸入照常', (t) => {
  const calls = [];
  const hooks = { floor: 80, dispatch: (e) => { calls.push(e.id); return 'accepted'; } };
  for (const name of ['reset', 'present', 'getInteractTarget']) {
    Object.defineProperty(hooks, name, { enumerable: true, get() { throw new Error(`讀不到 ${name}`); } });
  }
  const s = setupFaulty(t, { hooks });
  assert.equal(s.warnings.length, 3, '三個各一筆警告');
  assert.deepEqual(s.errors, []);
  s.press('KeyW');
  s.press('Tab');
  s.press('KeyF');
  s.send(s.win, 'blur', {});
  assert.ok(calls.includes('move.forward'));
  assert.equal(s.warnings.length, 3, '之後不再記');
  assert.doesNotThrow(() => s.unbind());
});

test('reset、present、getInteractTarget 不是函式（字串、數字）：記一次警告，當成沒給', (t) => {
  const s = setupFaulty(t, { hooks: { floor: 80, dispatch: () => 'accepted', reset: 'x', present: 42, getInteractTarget: {} } });
  assert.equal(s.warnings.length, 3);
  s.press('KeyW');
  s.press('Tab');
  s.press('KeyF');
  s.send(s.win, 'blur', {});
  assert.deepEqual(s.errors, []);
  assert.equal(s.warnings.length, 3);
  assert.doesNotThrow(() => s.unbind());
});

test('樓層沒有給 reset、present、getInteractTarget（undefined）：不算錯，不記警告', (t) => {
  const s = setupFaulty(t, { hooks: { floor: 80, dispatch: () => 'accepted' } });
  s.press('KeyW');
  assert.deepEqual(s.warnings, []);
  assert.deepEqual(s.errors, []);
});

test('bindCanvas 的第二個參數是 null 或沒給：不丟錯，當成沒有 dispatch', (t) => {
  for (const hooks of [null, undefined]) {
    const page = fakeCanvas();
    const errors = [];
    const s = setupLog(t, { log: { info() {}, warn() {}, error: (...a) => errors.push(a) }, touch: { attach: () => Object.assign(() => {}, { tick() {} }) } });
    let unbind;
    assert.doesNotThrow(() => { unbind = s.input.bindCanvas(page.canvas, hooks); });
    assert.equal(typeof unbind, 'function');
    assert.doesNotThrow(() => unbind());
  }
});

// ---- 樓層的 dispatch 出錯之後，主程式請樓層清掉按住的狀態 ----
// 共用輸入看到「開始」被拒絕，放開時就不送「停止」；「停止」那一下丟錯，之後也不會再補。
// 樓層如果先記成「按住」才出錯，角色會一直走。主程式在 dispatch 出錯時呼叫一次樓層的 reset，請它清掉
const MOVE_IDS = ['move.forward', 'move.left', 'move.back', 'move.right'];

// 一個會自己記「哪些方向按著」的樓層：onStart／onStop 用來做出不合約定的寫法
function heldFloor({ onStart, onStop } = {}) {
  const held = new Set();
  return {
    held,
    dispatch: (e) => {
      if (!MOVE_IDS.includes(e.id)) return 'accepted';
      if (e.phase === 'start') { held.add(e.id); return onStart ? onStart(e) : 'accepted'; }
      if (e.phase === 'stop') { onStop?.(e); held.delete(e.id); }
      return 'accepted';
    },
    reset: () => held.clear(),
  };
}

const fault = () => { throw new Error('樓層壞了'); };
const errorText = (s, i = 0) => s.errors[i].map((x) => String(x?.message ?? x)).join(' ');

test('鍵鼠：樓層先記成按住才忘了回傳：主程式請樓層 reset（原因 dispatch-error），角色不會一直走', (t) => {
  const f = heldFloor({ onStart: () => undefined });
  const s = setupFaulty(t, { dispatch: f.dispatch, reset: f.reset });
  s.press('KeyW');
  assert.deepEqual(s.calls.reset, ['dispatch-error']);
  assert.equal(f.held.size, 0, '樓層收到 reset 之後沒有按住的方向');
  s.release('KeyW');
  assert.equal(f.held.size, 0);
});

test('鍵鼠：「停止」那一下丟錯：主程式請樓層 reset，之後改按 D 只剩 D', (t) => {
  const f = heldFloor({ onStop: fault });
  const s = setupFaulty(t, { dispatch: f.dispatch, reset: f.reset });
  s.press('KeyW');
  s.release('KeyW');
  assert.deepEqual(s.calls.reset, ['dispatch-error']);
  s.press('KeyD');
  assert.deepEqual([...f.held], ['move.right'], 'W 沒有留著');
});

test('觸控：樓層先記成按住才忘了回傳：主程式請樓層 reset', async (t) => {
  const f = heldFloor({ onStart: () => undefined });
  const s = setupFaulty(t, { withTouch: true, dispatch: f.dispatch, reset: f.reset });
  await s.touchSend({ id: 'move.forward', phase: 'start' });
  assert.deepEqual(s.calls.reset, ['dispatch-error']);
  assert.equal(f.held.size, 0);
});

test('觸控：「停止」那一下丟錯：主程式請樓層 reset，之後改按別的方向只剩那一個', async (t) => {
  const f = heldFloor({ onStop: fault });
  const s = setupFaulty(t, { withTouch: true, dispatch: f.dispatch, reset: f.reset });
  await s.touchSend({ id: 'move.forward', phase: 'start' });
  await s.touchSend({ id: 'move.forward', phase: 'stop' });
  assert.deepEqual(s.calls.reset, ['dispatch-error']);
  await s.touchSend({ id: 'move.right', phase: 'start' });
  assert.deepEqual([...f.held], ['move.right']);
});

test('dispatch 回傳合法的值、沒有出錯：不會多叫 reset（鍵鼠和觸控各三種）', async (t) => {
  for (const ok of ['accepted', 'rejected', 'unsupported']) {
    const k = setupFaulty(t, { dispatch: () => ok });
    k.press('KeyW');
    k.release('KeyW');
    k.press('KeyF');
    assert.deepEqual(k.calls.reset, [], `鍵鼠 ${ok}`);
    const c = setupFaulty(t, { withTouch: true, dispatch: () => ok });
    await c.touchSend({ id: 'move.forward', phase: 'start' });
    await c.touchSend({ id: 'move.forward', phase: 'stop' });
    assert.deepEqual(c.calls.reset, [], `觸控 ${ok}`);
  }
});

test('出錯之後呼叫的 reset 自己也丟錯：不影響，記一次，之後的輸入照常送到', (t) => {
  const s = setupFaulty(t, { dispatch: (e) => (e.id === 'move.forward' ? undefined : 'accepted'), reset: boom('reset 壞了') });
  assert.doesNotThrow(() => s.press('KeyW'));
  s.release('KeyW');
  assert.equal(s.errors.length, 2, 'dispatch 的錯和 reset 的錯各一次');
  assert.doesNotThrow(() => s.press('KeyA'));
  assert.ok(s.calls.dispatch.some((e) => e.id === 'move.left'), '桌面輸入沒被拆掉');
});

test('樓層的 reset 裡又觸發輸入而且又出錯：不會一直 reset 下去（只叫一次）', (t) => {
  let s;
  let depth = 0;
  s = setupFaulty(t, {
    dispatch: () => undefined,
    reset: () => { if (++depth < 20) s.press('KeyD'); },
  });
  assert.doesNotThrow(() => s.press('KeyW'));
  assert.equal(s.calls.reset.length, 1);
});

test('觸控：連續的 camera.look 都出錯：每下都請樓層 reset，但錯誤只記一次、不會連環', async (t) => {
  const s = setupFaulty(t, { withTouch: true, dispatch: fault });
  for (let i = 0; i < 30; i++) await s.touchSend({ id: 'camera.look', phase: 'fire', dx: 1, dy: 0 });
  assert.equal(s.calls.reset.length, 30);
  assert.ok(s.calls.reset.every((why) => why === 'dispatch-error'));
  assert.equal(s.errors.length, 1);
});

test('ui.back 的 dispatch 丟錯：先請樓層 reset，再開系統選單', (t) => {
  const s = setupFaulty(t, { dispatch: (e) => { if (e.id === 'ui.back') throw new Error('back 壞了'); return 'accepted'; } });
  s.esc();
  // 共用輸入自己在送 ui.back 時會先 reset('escape')；這裡看主程式的那一次有叫，而且在開選單（reset('menu')）之前
  const why = s.calls.reset;
  assert.ok(why.includes('dispatch-error'), why.join());
  assert.ok(why.indexOf('dispatch-error') < why.indexOf('menu'), why.join());
  assert.deepEqual(s.menus, ['esc']);
});

test('樓層沒有給可以呼叫的 dispatch：沒有出錯的那一下，不會每個輸入都叫 reset', (t) => {
  const resets = [];
  const s = setupFaulty(t, { hooks: { floor: 80, reset: (why) => resets.push(why) } });
  s.press('KeyW');
  s.release('KeyW');
  assert.deepEqual(resets, []);
});

// ---- 第一次的錯誤訊息要查得到是哪一層、哪個動作 ----
test('dispatch 丟錯：訊息寫出樓層編號、動作 id 和階段', (t) => {
  const s = setupFaulty(t, { dispatch: fault });
  s.press('KeyW');
  assert.equal(s.errors.length, 1);
  const text = errorText(s);
  assert.match(text, /80/);
  assert.match(text, /move\.forward/);
  assert.match(text, /start/);
});

test('dispatch 回傳不合法的值：訊息也寫出樓層編號、動作 id 和階段', (t) => {
  const s = setupFaulty(t, { dispatch: () => undefined });
  s.press('KeyA');
  assert.equal(s.errors.length, 1);
  const text = errorText(s);
  assert.match(text, /80/);
  assert.match(text, /move\.left/);
  assert.match(text, /start/);
});

test('觸控：訊息一樣寫出樓層編號和動作 id', async (t) => {
  const s = setupFaulty(t, { withTouch: true, dispatch: fault });
  await s.touchSend({ id: 'world.interact', phase: 'fire' });
  const text = errorText(s);
  assert.match(text, /80/);
  assert.match(text, /world\.interact/);
});

test('dispatch 寫成 async（回傳 Promise）：訊息說明要同步回傳、不能是 async 函式', (t) => {
  const s = setupFaulty(t, { dispatch: async () => 'accepted' });
  s.press('KeyW');
  assert.equal(s.errors.length, 1);
  const text = errorText(s);
  assert.match(text, /同步/);
  assert.match(text, /async/);
  assert.match(text, /move\.forward/);
});

test('同樣的錯不同動作：各記一次；同一個動作重複：只記一次', (t) => {
  const s = setupFaulty(t, { dispatch: fault });
  s.press('KeyW');
  s.release('KeyW');
  s.press('KeyW');
  s.release('KeyW');
  assert.equal(s.errors.length, 1, '同一個動作重複只記一次');
  s.press('KeyA');
  assert.equal(s.errors.length, 2, '另一個動作各記一次');
});

// ---- 嵌入的舊頁：清掉按住的鍵，和把焦點從頁框拿走，是兩件事 ----
// 主程式把焦點交給頁框時，外層視窗會收到 blur；那一下不能把剛交出去的焦點又收回來。
// 頁框只在主程式接手操作權（選單、換層、登入）時才失焦
function setupFrameFocus(t, { escMode = 'menu-once' } = {}) {
  const menus = [];
  const s = setupLog(t, { escMode, onMenu: (why, input) => { menus.push(why); input.setOwner('menu'); } });
  const frame = fakePage();
  let blurs = 0;
  const release = s.input.attachDocument(frame.win, { frame: { blur() { blurs++; } } });
  t.after(release);
  s.input.setOwner('scene');
  const topBlur = () => { for (const fn of s.top.listeners('win', 'blur')) fn({}); };
  const hide = () => { s.top.doc.hidden = true; for (const fn of s.top.listeners('doc', 'visibilitychange')) fn({}); s.top.doc.hidden = false; };
  return { ...s, frame, release, menus, blurs: () => blurs, topBlur, hide };
}

test('嵌入的舊頁：外層視窗失焦（焦點交給頁框時就會發生）：頁框不被收回焦點', (t) => {
  const s = setupFrameFocus(t);
  s.topBlur();
  assert.equal(s.blurs(), 0);
});

test('嵌入的舊頁：子頁自己的視窗失焦：頁框不被收回焦點', (t) => {
  const s = setupFrameFocus(t);
  for (const fn of s.frame.listeners('win', 'blur')) fn({});
  assert.equal(s.blurs(), 0);
});

test('嵌入的舊頁：分頁被切走（visibilitychange、文件隱藏）：頁框不被收回焦點', (t) => {
  const s = setupFrameFocus(t);
  s.hide();
  assert.equal(s.blurs(), 0);
});

test('嵌入的舊頁：玩家按 Esc 放開子頁的滑鼠鎖定：頁框不被收回焦點', (t) => {
  for (const escMode of ['rfc0004', 'menu-once']) {
    const s = setupFrameFocus(t, { escMode });
    s.frame.lock();
    s.frame.unlock();
    // menu-once 會開選單，那時主程式接手操作權、頁框才失焦；這裡只看放開鎖定本身有沒有把焦點收走
    assert.equal(s.blurs(), s.menus.length, escMode);
  }
});

test('嵌入的舊頁：主程式接手操作權（選單、換層）：頁框失焦一次', (t) => {
  for (const owner of ['menu', 'travel']) {
    const s = setupFrameFocus(t);
    s.input.setOwner(owner);
    assert.equal(s.blurs(), 1, owner);
    s.input.setOwner(owner); // 沒有換人，不再做一次
    assert.equal(s.blurs(), 1, `${owner} 重複`);
  }
});

test('嵌入的舊頁：操作權從場景變成登入（boot）：目前掛著的頁框失焦一次，已解除的不碰', (t) => {
  const s = setupFrameFocus(t);
  // 再掛一個頁框，立刻解除；只有第一個（還掛著的）會被要求失焦
  const other = fakePage();
  let otherBlurs = 0;
  s.input.attachDocument(other.win, { frame: { blur() { otherBlurs++; } } })();
  s.input.setOwner('boot');
  assert.equal(s.blurs(), 1);
  assert.equal(otherBlurs, 0, '已解除的頁框不被呼叫');
  s.input.setOwner('boot'); // 沒有換人，不再做一次
  assert.equal(s.blurs(), 1, 'boot 重複');
  assert.equal(s.input.owner, 'boot');
});

test('嵌入的舊頁：Esc 開系統選單（menu-once）：選單接手時頁框失焦', (t) => {
  const s = setupFrameFocus(t);
  s.frame.keydown('Escape');
  assert.deepEqual(s.menus, ['esc']);
  assert.ok(s.blurs() >= 1);
  assert.equal(s.input.owner, 'menu');
});

test('嵌入的舊頁：解除之後主程式接手操作權：不再碰那個頁框', (t) => {
  const s = setupFrameFocus(t);
  s.release();
  s.input.setOwner('menu');
  assert.equal(s.blurs(), 0);
});

test('輸入服務整個關掉之後：主程式接手操作權也不再碰頁框', (t) => {
  const s = setupFrameFocus(t);
  s.input.dispose();
  s.input.setOwner('menu');
  assert.equal(s.blurs(), 0);
});

test('原生樓層模組：視窗失焦、分頁隱藏、玩家放開鎖定時照樣收到 reset（按住的狀態還是會清）', (t) => {
  const s = setupLog(t, { escMode: 'rfc0004', touch: { attach: () => Object.assign(() => {}, { tick() {} }) } });
  const page = fakeCanvas();
  const why = [];
  t.after(s.input.bindCanvas(page.canvas, { floor: 80, dispatch: () => 'accepted', reset: (r) => why.push(r) }));
  s.input.setOwner('scene');
  for (const fn of s.top.listeners('win', 'blur')) fn({});
  assert.ok(why.includes('blur'), why.join());
  s.top.doc.hidden = true;
  for (const fn of s.top.listeners('doc', 'visibilitychange')) fn({});
  s.top.doc.hidden = false;
  assert.ok(why.includes('hidden'), why.join());
  s.top.lock();
  s.top.unlock();
  assert.ok(why.includes('pointer-unlock'), why.join());
});

test('嵌入的舊頁整段流程：進場交出焦點、外層失焦、開選單、關選單、外層再失焦', (t) => {
  const s = setupFrameFocus(t);
  s.topBlur(); // 進場：焦點交給頁框，外層視窗失焦
  assert.equal(s.blurs(), 0, '剛交出去的焦點沒被收回');
  s.frame.keydown('Escape'); // 開選單
  assert.equal(s.input.owner, 'menu');
  assert.equal(s.blurs(), 1, '選單接手，頁框失焦一次');
  s.input.setOwner('scene'); // 關選單，操作權交回、焦點再交給頁框
  s.input.setEscMode('rfc0004'); // 放開鎖定不要再開選單，這裡只看有沒有把焦點收走
  s.topBlur();
  s.hide();
  s.frame.lock();
  s.frame.unlock();
  assert.equal(s.blurs(), 1, '之後的外層失焦、隱藏、放開鎖定都沒有再收回焦點');
});

// ---- 樓層回傳奇怪的物件：判斷是不是 Promise 的讀取也要在保護範圍裡 ----
// 讀它的 then 會丟錯的物件，不能讓錯誤傳進共用輸入（那會把整個桌面輸入拆掉）
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((resolve) => setImmediate(resolve)); };
const thenThrows = () => ({ get then() { throw new Error('讀 then 壞了'); } });

// 開著監聽未處理的拒絕，回傳收到的清單
function watchUnhandled(t) {
  const seen = [];
  const on = (reason) => seen.push(reason);
  process.on('unhandledRejection', on);
  t.after(() => process.off('unhandledRejection', on));
  return seen;
}

test('鍵鼠：第一次 W 回傳讀 then 會丟錯的物件：之後的 D、W、Esc 都照常，選單開得了', (t) => {
  let first = true;
  const s = setupFaulty(t, { dispatch: (e) => {
    if (e.id === 'move.forward' && e.phase === 'start' && first) { first = false; return thenThrows(); }
    return e.id === 'ui.back' ? 'rejected' : 'accepted';
  } });
  assert.doesNotThrow(() => s.press('KeyW'));
  s.release('KeyW');
  s.press('KeyD');
  s.release('KeyD');
  s.press('KeyW');
  s.release('KeyW');
  assert.deepEqual(s.calls.dispatch.filter((e) => e.phase === 'start').map((e) => e.id), ['move.forward', 'move.right', 'move.forward'], '桌面輸入沒被拆掉');
  s.esc();
  assert.deepEqual(s.menus, ['esc']);
  assert.equal(s.errors.length, 1, '讀 then 丟錯只記一次');
  assert.equal(s.calls.reset.filter((why) => why === 'dispatch-error').length, 1, '照不合格的回傳值處理：請樓層 reset 一次');
});

test('鍵鼠：第一次 Esc 回傳讀 then 會丟錯的物件：當成沒接手開選單，之後的輸入照常', (t) => {
  let first = true;
  const s = setupFaulty(t, { dispatch: (e) => {
    if (e.id === 'ui.back' && first) { first = false; return thenThrows(); }
    return 'accepted';
  } });
  assert.doesNotThrow(() => s.esc());
  assert.deepEqual(s.menus, ['esc']);
  s.press('KeyW');
  s.release('KeyW');
  s.press('KeyD');
  assert.deepEqual(s.calls.dispatch.filter((e) => e.phase === 'start').map((e) => e.id), ['move.forward', 'move.right']);
  assert.equal(s.errors.length, 1);
});

test('觸控：回傳讀 then 會丟錯的物件：不丟錯、記一次、請樓層 reset，交給橋接器的是 rejected', async (t) => {
  const bad = thenThrows();
  const s = setupFaulty(t, { withTouch: true, dispatch: () => bad });
  assert.equal((await s.touchSendRaw({ id: 'move.forward', phase: 'start' })).result, 'rejected');
  assert.equal(s.errors.length, 1);
  assert.match(errorText(s), /move\.forward/);
  assert.deepEqual(s.calls.reset, ['dispatch-error']);
});

test('回傳的物件 then 不是函式（數字、字串、null）：當成一般不合格的回傳值，不說 async', (t) => {
  for (const then of [42, 'x', null, {}]) {
    const s = setupFaulty(t, { dispatch: () => ({ then }) });
    s.press('KeyW');
    assert.equal(s.errors.length, 1, String(then));
    assert.doesNotMatch(errorText(s), /async/, String(then));
  }
});

test('回傳的物件 then 的 getter 只讀一次（不管讀到的是不是函式）', async (t) => {
  for (const value of [undefined, () => {}]) {
    let reads = 0;
    const s = setupFaulty(t, { dispatch: () => ({ get then() { reads++; return value; } }) });
    s.press('KeyW');
    await settle();
    assert.equal(reads, 1, String(value));
  }
});

test('async 的 dispatch 之後被拒絕、而記錄錯誤的地方自己也出錯：不會變成未處理的拒絕', async (t) => {
  const unhandled = watchUnhandled(t);
  const s = setupFaulty(t, {
    dispatch: async () => { throw new Error('async 裡面壞了'); },
    logError: (text) => { if (String(text).includes('之後才丟錯')) throw new Error('記錄壞了'); },
  });
  s.press('KeyW');
  await settle();
  assert.deepEqual(unhandled, []);
});

// ---- dispatch 寫成 async：之後被拒絕的 Promise 不能變成未處理的拒絕 ----
test('鍵鼠：async 的 dispatch 之後丟錯：沒有未處理的拒絕，錯誤記一次、帶樓層和動作', async (t) => {
  const unhandled = watchUnhandled(t);
  const s = setupFaulty(t, { dispatch: async () => { throw new Error('async 裡面壞了'); } });
  s.press('KeyW');
  s.release('KeyW');
  s.press('KeyW');
  await settle();
  assert.deepEqual(unhandled, [], '沒有未處理的拒絕');
  const texts = s.errors.map((_, i) => errorText(s, i));
  const rejection = texts.filter((x) => x.includes('async 裡面壞了'));
  assert.equal(rejection.length, 1, '同一個動作的同一個拒絕只記一次');
  assert.match(rejection[0], /80/);
  assert.match(rejection[0], /move\.forward/);
  assert.match(rejection[0], /async/);
});

test('觸控：async 的 dispatch 之後丟錯：沒有未處理的拒絕，錯誤看得到', async (t) => {
  const unhandled = watchUnhandled(t);
  const s = setupFaulty(t, { withTouch: true, dispatch: async () => { throw new Error('async 裡面壞了'); } });
  await s.touchSendRaw({ id: 'world.interact', phase: 'fire' });
  await settle();
  assert.deepEqual(unhandled, []);
  assert.ok(s.errors.some((_, i) => /async 裡面壞了/.test(errorText(s, i)) && /world\.interact/.test(errorText(s, i))));
});

test('async 的 dispatch 之後成功：不多記錯誤（只有「要同步回傳」那一則）', async (t) => {
  const unhandled = watchUnhandled(t);
  const s = setupFaulty(t, { dispatch: async () => 'accepted' });
  s.press('KeyW');
  await settle();
  assert.equal(s.errors.length, 1);
  assert.match(errorText(s), /同步/);
  assert.deepEqual(s.calls.reset, ['dispatch-error']);
  assert.deepEqual(unhandled, []);
});

test('回傳的 thenable：呼叫它的 then 丟錯、或立刻用怪東西拒絕：都不會出事，輸入照常', async (t) => {
  const unhandled = watchUnhandled(t);
  for (const make of [
    () => ({ then() { throw new Error('then 壞了'); } }),
    () => ({ then(_ok, no) { no(Object.create(null)); } }),
    () => ({ then(_ok, no) { no(undefined); no(undefined); } }),
  ]) {
    const s = setupFaulty(t, { dispatch: make });
    assert.doesNotThrow(() => s.press('KeyW'));
    s.release('KeyW');
    s.press('KeyD');
    await settle();
    assert.deepEqual(s.calls.dispatch.filter((e) => e.phase === 'start').map((e) => e.id), ['move.forward', 'move.right'], '桌面輸入沒被拆掉');
  }
  assert.deepEqual(unhandled, []);
});

// ---- 樓層交來的 floor、動作的 id 和 phase 轉不成文字：組錯誤訊息時不能丟錯 ----
// 訊息是在 catch 裡組的；這裡丟錯會一路傳回共用桌面輸入，把整個桌面輸入拆掉
const UNPRINTABLE_FLOORS = [
  ['Symbol', () => Symbol('x'), /第 Symbol\(x\) 層的 move\.forward（start）/],
  ['沒有原型的物件', () => Object.create(null), /第 object 層的 move\.forward（start）/],
  ['toString 會丟錯的物件', () => ({ toString() { throw new Error('toString 壞了'); } }), /第 object 層的 move\.forward（start）/],
];
// 第一次 W 的 dispatch 怎麼出事：丟錯、回傳不合格的值、回傳的東西讓「接上拒絕處理」那一步失敗
const FIRST_FAULTS = [
  ['丟錯', () => { throw new Error('壞了'); }],
  ['回傳不合格的值', () => undefined],
  ['回傳的物件呼叫 then 會丟錯', () => ({ then() { throw new Error('then 壞了'); } })],
];
const textOfLog = (list) => list.map((a) => a.map((x) => String(x?.message ?? x)).join(' ')).join('\n');

function faultyFloorHooks(floor, fault) {
  let first = true;
  const calls = [];
  return {
    calls,
    hooks: {
      floor,
      dispatch: (e) => {
        calls.push(`${e.id}:${e.phase}`);
        if (first && e.id === 'move.forward' && e.phase === 'start') { first = false; return fault(); }
        return 'accepted';
      },
      reset() {},
    },
  };
}

for (const [floorName, makeFloor, pattern] of UNPRINTABLE_FLOORS) {
  for (const [faultName, fault] of FIRST_FAULTS) {
    test(`鍵鼠：floor 是${floorName}、dispatch ${faultName}：不拆桌面輸入，錯誤有記到，訊息看得出樓層欄位`, (t) => {
      const f = faultyFloorHooks(makeFloor(), fault);
      const s = setupFaulty(t, { hooks: f.hooks });
      assert.doesNotThrow(() => s.press('KeyW'));
      s.release('KeyW');
      s.press('KeyW');
      assert.equal(f.calls.filter((c) => c === 'move.forward:start').length, 2, '第二次按 W 還送得到樓層');
      assert.ok(s.errors.length >= 1, '錯誤有記到');
      assert.match(textOfLog([...s.errors, ...s.warnings]), pattern);
    });

    test(`觸控：floor 是${floorName}、dispatch ${faultName}：交給橋接器的是 rejected，之後的動作照常，訊息看得出樓層欄位`, async (t) => {
      const f = faultyFloorHooks(makeFloor(), fault);
      const s = setupFaulty(t, { withTouch: true, hooks: f.hooks });
      assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'rejected');
      assert.equal(await s.touchSend({ id: 'move.forward', phase: 'start' }), 'accepted');
      assert.ok(s.errors.length >= 1, '錯誤有記到');
      assert.match(textOfLog([...s.errors, ...s.warnings]), pattern);
    });
  }
}

test('鍵鼠：樓層在 dispatch 裡把 e.id、e.phase 改成 Symbol 再丟錯：訊息用的是呼叫樓層之前讀到的值', (t) => {
  let first = true;
  const s = setupFaulty(t, { hooks: {
    floor: 80,
    dispatch: (e) => {
      if (first && e.id === 'move.forward' && e.phase === 'start') { first = false; e.id = Symbol('改過'); e.phase = Symbol('也改過'); throw new Error('壞了'); }
      return 'accepted';
    },
    reset() {},
  } });
  assert.doesNotThrow(() => s.press('KeyW'));
  assert.equal(s.errors.length, 1);
  assert.match(errorText(s), /第 80 層的 move\.forward（start）/);
  assert.doesNotMatch(errorText(s), /Symbol|改過/);
});

test('鍵鼠：async 的 dispatch 先把 e.id 改掉、之後才被拒絕：那一筆紀錄寫的還是呼叫之前的動作', async (t) => {
  const unhandled = watchUnhandled(t);
  const s = setupFaulty(t, { hooks: {
    floor: 80,
    dispatch: async (e) => { e.id = Symbol('改過'); e.phase = { toString() { throw new Error('壞了'); } }; await null; throw new Error('晚一步才壞'); },
    reset() {},
  } });
  s.press('KeyW');
  await settle();
  assert.equal(s.errors.length, 2, '回傳了不認得的值一筆、之後才丟錯一筆');
  assert.match(errorText(s, 1), /async/);
  assert.match(errorText(s, 1), /第 80 層的 move\.forward（start）/);
  assert.deepEqual(unhandled, []);
});

test('觸控：動作的 id、phase 是 Symbol、toString 會丟錯的物件：dispatch 出錯時不丟錯，訊息寫得出來', async (t) => {
  const weird = { toString() { throw new Error('toString 壞了'); } };
  for (const event of [{ id: Symbol('s'), phase: 'start' }, { id: weird, phase: 'start' }, { id: 'move.forward', phase: Symbol('p') }, { id: 'move.forward', phase: weird }, { id: Object.create(null), phase: Object.create(null) }]) {
    const s = setupFaulty(t, { withTouch: true, dispatch: boom() });
    assert.equal(await s.touchSend(event), 'rejected');
    assert.equal(s.errors.length, 1);
    assert.match(errorText(s), /樓層的輸入處理（dispatch）在處理 .* 時出錯/, '記的是主程式自己的那一筆，不是觸控服務接住例外之後記的');
  }
});

test('floor: 80 和沒有 id、沒有 phase 的動作：訊息和原本逐字相同', async (t) => {
  const s = setupFaulty(t, { withTouch: true, dispatch: boom() });
  await s.touchSend({ id: 'move.forward', phase: 'start' });
  await s.touchSend({});
  assert.equal(s.errors[0][0], '[shell] 樓層的輸入處理（dispatch）在處理 第 80 層的 move.forward（start） 時出錯，只影響這一下，之後照常；已請樓層清掉按住的狀態（reset）');
  assert.equal(s.errors[1][0], '[shell] 樓層的輸入處理（dispatch）在處理 第 80 層的 （沒有 id）（沒有階段） 時出錯，只影響這一下，之後照常；已請樓層清掉按住的狀態（reset）');
  const none = setupFaulty(t, { withTouch: true, hooks: { dispatch: boom(), reset() {} } });
  await none.touchSend({ id: 'move.forward', phase: 'start' });
  assert.match(none.errors[0][0], /第 ？ 層的 move\.forward（start）/);
});

test('floor 只在綁定時轉成文字一次；沒出錯時不組訊息（id、phase 的 toString 不會被呼叫）', async (t) => {
  let floorReads = 0;
  let idReads = 0;
  const floor = { toString() { floorReads++; return '八十'; } };
  const s = setupFaulty(t, { withTouch: true, hooks: { floor, dispatch: (e) => (e.phase === 'start' && e.fail ? (() => { throw new Error('壞了'); })() : 'accepted'), reset() {} } });
  assert.equal(floorReads, 1, '綁定時讀一次');
  const id = { toString() { idReads++; return 'move.forward'; } };
  for (let i = 0; i < 20; i++) await s.touchSend({ id, phase: { toString() { idReads++; return 'update'; } } });
  assert.equal(idReads, 0, '沒出錯就不組字串');
  await s.touchSend({ id: 'move.forward', phase: 'start', fail: true });
  await s.touchSend({ id: 'move.right', phase: 'start', fail: true });
  assert.equal(floorReads, 1, '出錯時用綁定時轉好的那一份，不再轉');
  assert.match(errorText(s, 0), /第 八十 層的 move\.forward（start）/);
  assert.match(errorText(s, 1), /第 八十 層的 move\.right（start）/);
});
