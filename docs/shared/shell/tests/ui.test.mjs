// 主程式最上層介面：系統選單的開關、☰ 按鈕、錯誤畫面。用假的 document，不開瀏覽器。
// 選單裡面的內容在 menu.test.mjs 測；真的鍵盤操作和版面驗不到。
// 執行：node --test docs/shared/shell/tests/ui.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShellUi } from '../ui.js';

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
    if (k === 'value') this.value = String(v);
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
  fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target, preventDefault() {} }); }
}

const STATE = { where: '80F 赫利奧斯破雲站', floorLabel: '80', settings: {} };

// 共用選單換成什麼都不畫的假版本
const menuLib = { createMenu: () => ({ render() {} }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };

function setup(t, handlers) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  const root = new FakeElement('div');
  const ui = createShellUi({ root, menuLib });
  if (handlers) ui.setHandlers(handlers);
  const all = () => [...root.walk()];
  const open = () => ui.openMenu(STATE);
  const dialog = () => all().find((e) => e.tag === 'dialog');
  const button = (text) => all().find((e) => e.tag === 'button' && e.textContent === text);
  return { ui, root, all, open, dialog, button };
}

test('系統選單是一個 dialog.shell-menu，舊的自畫選單不在了', (t) => {
  const { all, dialog } = setup(t);
  assert.equal(dialog().className, 'shell-menu');
  assert.equal(all().filter((e) => e.className.split(' ').includes('shell-menu')).length, 1);
});

test('openMenu、closeMenu、menuOpen 照舊的名稱運作', (t) => {
  const { ui, open, dialog } = setup(t);
  assert.equal(ui.menuOpen, false);
  open();
  assert.equal(ui.menuOpen, true);
  assert.equal(dialog().open, true);
  ui.closeMenu();
  assert.equal(ui.menuOpen, false);
  assert.equal(dialog().open, false);
  assert.doesNotThrow(() => ui.closeMenu());
});

test('setHandlers 給的 onResume 會接到選單的關閉鍵', (t) => {
  let resumed = 0;
  const { open, dialog } = setup(t, { onResume: () => { resumed += 1; } });
  open();
  const close = { dataset: { action: 'close' }, closest: () => close };
  dialog().fire('click', close);
  assert.equal(resumed, 1);
});

test('☰ 按鈕：沒開時開選單，開著時返回', (t) => {
  const calls = [];
  const { open, button } = setup(t, { onMenu: (why) => calls.push(`menu ${why}`), onResume: () => calls.push('resume') });
  button('☰').fire('click');
  open();
  button('☰').fire('click');
  assert.deepEqual(calls, ['menu button', 'resume']);
});

// ── 錯誤畫面的鍵盤操作 ──

function trackFocus(t) {
  const focused = [];
  t.mock.method(FakeElement.prototype, 'focus', function focus() { focused.push(this); });
  return focused;
}

test('錯誤畫面出現時，焦點移到第一顆按鈕', (t) => {
  const { ui, button } = setup(t);
  const focused = trackFocus(t);
  ui.error('出錯了', [['重試', () => {}], ['開原本的單層網址', () => {}]]);
  assert.deepEqual(focused, [button('重試')]);
});

test('錯誤畫面沒有按鈕：不移焦點，也不出錯', (t) => {
  const { ui } = setup(t);
  const focused = trackFocus(t);
  assert.doesNotThrow(() => ui.error('出錯了'));
  assert.doesNotThrow(() => ui.error('出錯了', []));
  assert.deepEqual(focused, []);
});

test('只有「返回目前場景」帶著給 Esc 認的記號', (t) => {
  const { ui, button } = setup(t);
  ui.error('出錯了', [['返回目前場景', () => {}, { back: true }], ['開原本的單層網址', () => {}]]);
  assert.equal(button('返回目前場景').getAttribute('data-back'), '');
  assert.equal(button('開原本的單層網址').getAttribute('data-back'), null);
  // 換層流程要明講哪一顆是返回
  assert.match(readFileSync(new URL('../travel.js', import.meta.url), 'utf8'), /returnToCurrent, \{ back: true \}/);
});

test('返回按鈕由呼叫端用 { back: true } 指定，和按鈕文字無關', (t) => {
  const { ui, button } = setup(t);
  ui.error('出錯了', [['回去', () => {}, { back: true }], ['返回目前場景', () => {}], ['重試', () => {}, { back: false }]]);
  assert.equal(button('回去').getAttribute('data-back'), '');
  assert.equal(button('返回目前場景').getAttribute('data-back'), null);
  assert.equal(button('重試').getAttribute('data-back'), null);
});

test('文字是「返回目前場景」但沒有帶 back: true：不加記號', (t) => {
  const { ui, button } = setup(t);
  ui.error('出錯了', [['返回目前場景', () => {}], ['開原本的單層網址', () => {}]]);
  assert.equal(button('返回目前場景').getAttribute('data-back'), null);
});

test('backMenu：子頁回 true，設定頁和沒開時回 false', (t) => {
  const { ui, open, dialog } = setup(t);
  assert.equal(ui.backMenu(), false);
  open();
  assert.equal(ui.backMenu(), false);
  const help = { dataset: { action: 'help' }, closest: () => help };
  dialog().fire('click', help);
  assert.equal(ui.backMenu(), true);
  assert.equal(ui.menuOpen, true);
  assert.equal(ui.backMenu(), false);
});

// ── 選單開關的通知（草案）──

function setupWithLog(t) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  const warnings = [];
  const log = { info() {}, warn: (...args) => warnings.push(args.join(' ')), error() {} };
  const ui = createShellUi({ root: new FakeElement('div'), menuLib, log });
  return { ui, warnings };
}

test('onMenuChange：開、關各通知一次，open 的值對', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  ui.onMenuChange((e) => seen.push(e.open));
  open();
  assert.deepEqual(seen, [true]);
  ui.closeMenu();
  assert.deepEqual(seen, [true, false]);
});

test('onMenuChange：連續開兩次只通知一次，關兩次也只通知一次', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  ui.onMenuChange((e) => seen.push(e.open));
  open();
  open();
  assert.deepEqual(seen, [true]);
  ui.closeMenu();
  ui.closeMenu();
  assert.deepEqual(seen, [true, false]);
});

test('onMenuChange：選單開著時進子頁、回上一頁，不通知', (t) => {
  const { ui, open, dialog } = setup(t);
  const seen = [];
  open();
  ui.onMenuChange((e) => seen.push(e.open));
  const help = { dataset: { action: 'help' }, closest: () => help };
  dialog().fire('click', help);
  assert.equal(ui.backMenu(), true);
  assert.deepEqual(seen, []);
});

test('onMenuChange：訂閱當下不會馬上呼叫', (t) => {
  const { ui, open } = setup(t);
  open();
  const seen = [];
  ui.onMenuChange((e) => seen.push(e.open));
  assert.deepEqual(seen, []);
});

test('onMenuChange：回傳的解除函式用過之後不再收到，重複呼叫不出錯', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  const off = ui.onMenuChange((e) => seen.push(e.open));
  open();
  off();
  assert.doesNotThrow(() => off());
  ui.closeMenu();
  assert.deepEqual(seen, [true]);
});

test('onMenuChange：訂閱者丟錯時記警告，選單照常開關，別的訂閱者照樣收到', (t) => {
  const { ui, warnings } = setupWithLog(t);
  const seen = [];
  ui.onMenuChange(() => { throw new Error('壞掉的訂閱者'); });
  ui.onMenuChange((e) => seen.push(e.open));
  assert.doesNotThrow(() => ui.openMenu(STATE));
  assert.equal(ui.menuOpen, true);
  assert.deepEqual(seen, [true]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /壞掉的訂閱者|選單/);
  ui.closeMenu();
  assert.equal(ui.menuOpen, false);
  assert.deepEqual(seen, [true, false]);
});

test('onMenuChange：通知進行中有人解除，不影響這一輪，也不會重複通知', (t) => {
  const { ui, open } = setup(t);
  const seen = [];
  const offB = ui.onMenuChange(() => seen.push('B'));
  ui.onMenuChange(() => { offB(); seen.push('A'); });
  open();
  assert.ok(seen.includes('A'));
  seen.length = 0;
  ui.closeMenu();
  assert.deepEqual(seen, ['A']);
});

test('onMenuChange：不是函式的參數不報錯，回傳可以呼叫的解除函式', (t) => {
  const { ui, open } = setup(t);
  let off;
  assert.doesNotThrow(() => { off = ui.onMenuChange(null); });
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => { off(); open(); });
});

// ── 錯誤畫面鎖住背景、焦點留在按鈕之間 ──

function lockSetup(t, { targets } = {}) {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag), activeElement: null };
  t.mock.method(FakeElement.prototype, 'focus', function focus() { globalThis.document.activeElement = this; });
  t.after(() => { globalThis.document = saved; });
  const root = new FakeElement('div');
  const background = [new FakeElement('div'), new FakeElement('iframe')];
  const calls = { targets: 0 };
  const ui = createShellUi({ root, menuLib, inertTargets: targets ?? (() => { calls.targets += 1; return background; }) });
  const menuBtn = [...root.walk()].find((e) => e.tag === 'button' && e.textContent === '☰');
  const splash = [...root.walk()].find((e) => e.className === 'shell-splash');
  const button = (text) => [...root.walk()].find((e) => e.tag === 'button' && e.textContent === text);
  const press = (shiftKey) => {
    const event = { code: 'Tab', key: 'Tab', shiftKey, prevented: false, preventDefault() { this.prevented = true; } };
    for (const fn of splash.listeners.keydown ?? []) fn(event);
    return event;
  };
  return { ui, background, menuBtn, splash, button, press, calls };
}

test('錯誤畫面出現：傳進來的背景和 ☰ 按鈕都鎖住（inert）', (t) => {
  const s = lockSetup(t);
  assert.ok(s.background.every((el) => !el.inert) && !s.menuBtn.inert);
  s.ui.error('出錯了', [['重試', () => {}]]);
  assert.ok(s.background.every((el) => el.inert === true));
  assert.equal(s.menuBtn.inert, true);
});

for (const [name, leave] of [
  ['hideSplash', (ui) => ui.hideSplash()],
  ['splash', (ui) => ui.splash('前往…')],
  ['clearError', (ui) => ui.clearError()],
]) {
  test(`離開錯誤畫面：${name} 之後全部解鎖`, (t) => {
    const s = lockSetup(t);
    s.ui.error('出錯了', [['重試', () => {}]]);
    leave(s.ui);
    assert.ok(s.background.every((el) => el.inert === false));
    assert.equal(s.menuBtn.inert, false);
  });
}

test('錯誤畫面連續出現兩次再離開：一樣全部解鎖', (t) => {
  const s = lockSetup(t);
  s.ui.error('第一個', [['重試', () => {}]]);
  s.ui.error('第二個', [['重試', () => {}]]);
  s.ui.hideSplash();
  assert.ok(s.background.every((el) => el.inert === false) && s.menuBtn.inert === false);
});

test('背景在錯誤畫面出現時才查（之後換了新的元素也鎖得到），查不到或出錯不影響錯誤畫面', (t) => {
  const warns = [];
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  for (const targets of [undefined, () => { throw new Error('壞了'); }, () => [null, undefined]]) {
    const root = new FakeElement('div');
    const ui = createShellUi({ root, menuLib, log: { warn: (...a) => warns.push(a) }, ...(targets ? { inertTargets: targets } : {}) });
    assert.doesNotThrow(() => ui.error('出錯了', [['重試', () => {}]]));
    const menuBtn = [...root.walk()].find((e) => e.tag === 'button' && e.textContent === '☰');
    assert.equal(menuBtn.inert, true, '☰ 按鈕自己的鎖不依賴傳進來的東西');
  }
});

test('焦點在錯誤畫面的按鈕之間繞圈：最後一顆按 Tab 回第一顆，第一顆按 Shift+Tab 到最後一顆', (t) => {
  const s = lockSetup(t);
  s.ui.error('出錯了', [['一', () => {}], ['二', () => {}], ['三', () => {}]]);
  globalThis.document.activeElement = s.button('三');
  let e = s.press(false);
  assert.equal(e.prevented, true);
  assert.equal(globalThis.document.activeElement, s.button('一'));
  e = s.press(true);
  assert.equal(e.prevented, true);
  assert.equal(globalThis.document.activeElement, s.button('三'));
});

test('在中間的按鈕按 Tab：交給瀏覽器，不攔', (t) => {
  const s = lockSetup(t);
  s.ui.error('出錯了', [['一', () => {}], ['二', () => {}], ['三', () => {}]]);
  globalThis.document.activeElement = s.button('二');
  assert.equal(s.press(false).prevented, false);
  assert.equal(s.press(true).prevented, false);
});

test('只有一顆按鈕：Tab 和 Shift+Tab 都留在那一顆', (t) => {
  const s = lockSetup(t);
  s.ui.error('出錯了', [['唯一', () => {}]]);
  globalThis.document.activeElement = s.button('唯一');
  assert.equal(s.press(false).prevented, true);
  assert.equal(s.press(true).prevented, true);
  assert.equal(globalThis.document.activeElement, s.button('唯一'));
});

test('沒有按鈕的畫面（載入中、錯誤畫面沒有按鈕）：Tab 不攔', (t) => {
  const s = lockSetup(t);
  s.ui.splash('前往…');
  assert.equal(s.press(false).prevented, false);
  s.ui.error('沒有按鈕');
  assert.equal(s.press(false).prevented, false);
});

test('ui.saveChanged：轉給選單；選單沒開時不出錯、什麼都不做', (t) => {
  const saved = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeElement(tag) };
  t.after(() => { globalThis.document = saved; });
  const modes = [];
  const lib = { createMenu: () => ({ render() {}, mode: (text) => modes.push(text) }), settingsPanel: () => '', syncSettings() {}, paintVolume() {} };
  const ui = createShellUi({ root: new FakeElement('div'), menuLib: lib });
  let persistent = true;
  ui.setHandlers({ isPersistent: () => persistent });
  assert.equal(typeof ui.saveChanged, 'function');
  assert.doesNotThrow(() => ui.saveChanged());
  assert.deepEqual(modes, []);
  ui.openMenu({ ...STATE, persistent: true, saveNote: '試驗用' });
  persistent = false;
  ui.saveChanged();
  assert.equal(modes.at(-1), '進度只存在這個分頁，重新整理或關掉就沒了');
});

test('錯誤畫面預設藏起轉圈；帶 busy 時轉圈留著（前一張藏著的也放出來），之後不帶的又藏起來', (t) => {
  const { ui, all } = setup(t);
  const ring = () => all().find((e) => e.className === 'ring');
  ui.error('出錯了', [['重試', () => {}]]);
  assert.equal(ring().hidden, true, '不帶選項：藏起來');
  ui.error('還在等', [['重試', () => {}]], { busy: true });
  assert.equal(ring().hidden, false, '帶 busy：轉圈在（不能只是不去藏）');
  ui.error('又出錯了', [['重試', () => {}]]);
  assert.equal(ring().hidden, true, '再不帶：藏起來');
  ui.error('還在等', [['重試', () => {}]], { busy: false });
  assert.equal(ring().hidden, true, 'busy 是假的：藏起來');
});

test('錯誤畫面的 busy 選項和 top 選項各自獨立', (t) => {
  const { ui, all } = setup(t);
  const ring = () => all().find((e) => e.className === 'ring');
  ui.error('還在等', [], { busy: true, top: true });
  assert.equal(ring().hidden, false);
  ui.error('出錯了', [], { top: true });
  assert.equal(ring().hidden, true);
});

// ── 忙碌狀態（轉圈）和置頂（蓋過登入遮罩）：四種組合，以及各個離開錯誤畫面的出口 ──

const TOP = 'shell-ui-top';

for (const [busy, top] of [[false, false], [true, false], [false, true], [true, true]]) {
  test(`錯誤畫面 busy=${busy}、top=${top}：轉圈${busy ? '留著' : '藏起來'}，${top ? '有' : '沒有'}置頂的類別`, (t) => {
    const { ui, root, all } = setup(t);
    const ring = all().find((e) => e.className === 'ring');
    ui.error('出錯了', [], { busy, top });
    assert.equal(ring.hidden, !busy);
    assert.equal(root.classList.contains(TOP), top);
  });
}

test('置頂和忙碌各換各的：前一張置頂，下一張只帶 busy，置頂拿掉、轉圈在；再換成只帶 top，置頂回來、轉圈藏起來', (t) => {
  const { ui, root, all } = setup(t);
  const ring = all().find((e) => e.className === 'ring');
  ui.error('出錯了', [], { top: true });
  assert.equal(root.classList.contains(TOP), true);
  assert.equal(ring.hidden, true);
  ui.error('還在等', [], { busy: true });
  assert.equal(root.classList.contains(TOP), false, '沒帶 top：前一張的置頂拿掉');
  assert.equal(ring.hidden, false);
  ui.error('出錯了', [], { top: true });
  assert.equal(root.classList.contains(TOP), true);
  assert.equal(ring.hidden, true);
});

test('置頂的錯誤畫面：過場、收起、清掉錯誤，每個出口都把置頂拿掉', (t) => {
  const { ui, root } = setup(t);
  for (const leave of [() => ui.splash('前往…'), () => ui.hideSplash(), () => ui.clearError()]) {
    ui.error('出錯了', [], { top: true });
    assert.equal(root.classList.contains(TOP), true);
    leave();
    assert.equal(root.classList.contains(TOP), false);
  }
});

test('讀檔說明與場景提示各自到期，換層提示不會取消讀檔說明', (t) => {
  const { ui, root } = setup(t);
  const el = root.querySelector('.shell-toast');
  const timers = new Map();
  let id = 0;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { timers.set(++id, { fn, ms }); return id; });
  t.mock.method(globalThis, 'clearTimeout', (n) => timers.delete(n));
  const expire = (ms) => {
    const pairs = [...timers].filter(([, v]) => v.ms === ms);
    assert.equal(pairs.length, 1);
    const [n, v] = pairs[0];
    timers.delete(n);
    v.fn();
  };
  ui.toast('只供檢視');
  ui.toast('讀不到進度。只供檢視。', 8000, { storage: true });
  assert.equal(el.textContent, '讀不到進度。只供檢視。');
  ui.toast('前一則');
  ui.toast('閃電預告');
  assert.match(el.textContent, /讀不到進度.*閃電預告/);
  assert.doesNotMatch(el.textContent, /前一則/);
  expire(2200);
  assert.equal(el.textContent, '讀不到進度。只供檢視。');
  assert.equal(el.classList.contains('on'), true);
  ui.toast('載入失敗，回到上一個安全點');
  expire(8000);
  assert.equal(el.textContent, '載入失敗，回到上一個安全點');
  assert.equal(el.classList.contains('on'), true);
  expire(2200);
  assert.equal(el.classList.contains('on'), false);
  assert.equal(timers.size, 0);
});

test('errorShown：一開始是假；錯誤畫面在時是真；過場、收起、清掉錯誤之後又是假', (t) => {
  const { ui } = setup(t);
  assert.equal(ui.errorShown, false);
  for (const leave of [() => ui.splash('前往…'), () => ui.hideSplash(), () => ui.clearError()]) {
    ui.error('出錯了', [['重試', () => {}]]);
    assert.equal(ui.errorShown, true);
    leave();
    assert.equal(ui.errorShown, false);
  }
});

test('errorShown：連著畫兩張錯誤畫面仍然是真；還在等的提示（busy）也算錯誤畫面在畫面上', (t) => {
  const { ui } = setup(t);
  ui.error('還在等', [], { busy: true });
  assert.equal(ui.errorShown, true);
  ui.error('出錯了', []);
  assert.equal(ui.errorShown, true);
});

test('errorShown：按鈕拿到焦點的那一刻就已經是真（場景可能在這時同步呼叫過場）', (t) => {
  const { ui } = setup(t);
  const focus = FakeElement.prototype.focus;
  t.after(() => { FakeElement.prototype.focus = focus; });
  const seen = [];
  FakeElement.prototype.focus = function focused() { seen.push(ui.errorShown); };
  ui.error('出錯了', [['重試', () => {}]]);
  assert.deepEqual(seen, [true]);
});

test('errorShown：畫的過程丟錯（焦點移動時丟錯）：錯誤照樣丟出去，旗標不留在真', (t) => {
  const { ui } = setup(t);
  const focus = FakeElement.prototype.focus;
  t.after(() => { FakeElement.prototype.focus = focus; });
  FakeElement.prototype.focus = function broken() { throw new Error('焦點出錯（測試用）'); };
  assert.throws(() => ui.error('出錯了', [['重試', () => {}]]), /焦點出錯/);
  assert.equal(ui.errorShown, false);
});

test('errorShown：前一張還在時，下一張畫到一半丟錯：旗標不留在真，之後的過場照常出來', (t) => {
  const { ui, all } = setup(t);
  ui.error('第一張', [['重試', () => {}]]);
  const focus = FakeElement.prototype.focus;
  t.after(() => { FakeElement.prototype.focus = focus; });
  FakeElement.prototype.focus = function broken() { throw new Error('焦點出錯（測試用）'); };
  assert.throws(() => ui.error('第二張', [['重試', () => {}]]));
  assert.equal(ui.errorShown, false);
  FakeElement.prototype.focus = focus;
  ui.splash('前往…');
  assert.equal(all().find((e) => e.className === 'msg').textContent, '前往…');
});

test('errorShown：前一張還在時，下一張在放按鈕之前就丟錯（動作清單壞掉）：旗標不留在真', (t) => {
  const { ui } = setup(t);
  ui.error('第一張', [['重試', () => {}]]);
  assert.equal(ui.errorShown, true);
  assert.throws(() => ui.error('第二張', [null]));
  assert.equal(ui.errorShown, false);
});

test('重畫移除舊按鈕時同步呼叫過場，背景和選單仍鎖住', (t) => {
  const { ui, root } = setup(t);
  const msg = root.querySelector('.msg');
  const menu = root.querySelector('.shell-menu-btn');
  ui.error('載入太久', [['重試', () => {}]], { busy: true });
  const seen = [];
  const replace = msg.replaceChildren.bind(msg);
  msg.replaceChildren = (...kids) => {
    // 模擬舊按鈕被移除時的 focusout。這時 travel.js 已撤下舊的慢載入提示。
    seen.push(ui.errorShown);
    if (ui.errorShown !== true) ui.splash('場景同步更新');
    replace(...kids);
  };
  ui.error('描述檔檢查沒過', [['開原本的單層網址', () => {}]]);
  assert.deepEqual([seen, menu.inert, ui.errorShown], [[true], true, true]);
  assert.equal(msg.querySelectorAll('button').length, 1);
  ui.hideSplash();
  assert.equal(ui.errorShown, false);
  assert.equal(menu.inert, false);
});

test('不帶 busy 的錯誤畫面直接切回過場時，轉圈會恢復顯示並解開背景', (t) => {
  const { ui, root } = setup(t);
  const ring = root.querySelector('.ring');
  const msg = root.querySelector('.msg');
  const menu = root.querySelector('.shell-menu-btn');
  ui.error('描述檔檢查沒過', [['開原本的單層網址', () => {}]]);
  assert.equal(ring.hidden, true);
  assert.equal(menu.inert, true);
  assert.equal(ui.errorShown, true);
  ui.splash('前往 80F 赫利奧斯破雲站…');
  assert.equal(ring.hidden, false);
  assert.equal(menu.inert, false);
  assert.equal(ui.errorShown, false);
  assert.equal(msg.textContent, '前往 80F 赫利奧斯破雲站…');
});

test('error 帶 onFocusError：按鈕已換好後移動焦點失敗，只呼叫回呼、不丟錯、新按鈕仍可用', (t) => {
  const { ui, button } = setup(t);
  const hits = [];
  const warnings = [];
  ui.error('第一張', [['舊', () => hits.push('舊')]]);
  const focus = FakeElement.prototype.focus;
  t.after(() => { FakeElement.prototype.focus = focus; });
  FakeElement.prototype.focus = function broken() { throw new Error('焦點移動失敗'); };
  assert.doesNotThrow(() => ui.error('第二張', [['新', () => hits.push('新')]], undefined, (err) => warnings.push(err.message)));
  assert.deepEqual(warnings, ['焦點移動失敗']);
  assert.equal(ui.errorShown, true);
  assert.equal(button('舊'), undefined);
  button('新').fire('click');
  assert.deepEqual(hits, ['新']);
});

test('error 帶 onFocusError：換掉按鈕之前就失敗（動作清單壞掉），照常重設旗標並丟錯', (t) => {
  const { ui } = setup(t);
  const warnings = [];
  ui.error('第一張', [['舊', () => {}]]);
  assert.throws(() => ui.error('第二張', [null], undefined, (err) => warnings.push(err.message)));
  assert.deepEqual(warnings, []);
  assert.equal(ui.errorShown, false);
});

for (const site of ['button', 'classList', 'hidden']) {
  test(`重畫在替換內容前中斷（${site}），前一張的旗標、置頂和背景鎖一起保留`, (t) => {
    const { ui, root, button } = setup(t);
    let hits = 0;
    ui.error('第一張', [['仍然可用', () => { hits++; }]], { top: true });
    const first = button('仍然可用');
    const splash = root.querySelector('.shell-splash');
    const stop = () => { throw new Error('重畫中斷'); };
    if (site === 'button') t.mock.method(document, 'createElement', stop, { times: 1 });
    if (site === 'classList') t.mock.method(root.classList, 'remove', stop, { times: 1 });
    if (site === 'hidden') {
      let v = splash.hidden, once = true;
      Object.defineProperty(splash, 'hidden', {
        configurable: true, get: () => v,
        set(value) { if (once) { once = false; stop(); } v = value; },
      });
    }
    assert.throws(() => ui.error('下一張', [['新', () => {}]], { busy: true }), /重畫中斷/);
    assert.equal(ui.errorShown, true);
    assert.equal(splash.hidden, false);
    assert.equal(root.classList.contains('shell-ui-top'), true);
    assert.equal(root.querySelector('.shell-menu-btn').inert, true);
    assert.equal(button('仍然可用'), first);
    first.fire('click');
    assert.equal(hits, 1);
  });
}

test('沒有舊畫面，兩次都畫不出來就還原背景鎖和遮罩，不繼續重試', (t) => {
  const { ui, background, menuBtn, splash } = lockSetup(t);
  ui.hideSplash();
  let draws = 0;
  t.mock.method(splash.querySelector('.msg'), 'replaceChildren', () => { draws++; throw new Error('仍然失敗'); });
  assert.throws(() => ui.error('失敗', [['重試', () => {}]], { top: true }), /仍然失敗/);
  assert.equal(draws, 2);
  assert.equal(ui.errorShown, false);
  assert.equal(splash.hidden, true);
  assert.equal(menuBtn.inert, false);
  assert.ok(background.every((el) => el.inert === false));
});

test('重畫失敗前別的畫面已接手，不重試、不解開新畫面的鎖', (t) => {
  const { ui, root, button } = setup(t);
  ui.hideSplash();
  const msg = root.querySelector('.msg');
  const replace = msg.replaceChildren.bind(msg);
  let count = 0;
  t.mock.method(msg, 'replaceChildren', (...nodes) => {
    if (++count === 1) {
      ui.error('接手', [['新的出口', () => {}]], { top: true });
      throw new Error('外層重畫失敗');
    }
    return replace(...nodes);
  });
  assert.throws(() => ui.error('第一張', [['舊的出口', () => {}]], { busy: true }), /外層重畫失敗/);
  assert.equal(count, 2);
  assert.ok(button('新的出口'));
  assert.equal(button('舊的出口'), undefined);
  assert.equal(root.classList.contains('shell-ui-top'), true);
  assert.equal(root.querySelector('.shell-menu-btn').inert, true);
  assert.equal(ui.errorShown, true);
});
