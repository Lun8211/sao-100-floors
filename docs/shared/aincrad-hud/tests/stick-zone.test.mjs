// 搖桿自訂位置與左／右半邊分流測試：以極簡假 DOM 直接執行真實 createTouchHud 與 createActionBridge（不開瀏覽器）。
// node --test docs/shared/aincrad-hud/tests/stick-zone.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createActionBridge } from '../action-bridge.js';
import { createTouchHud } from '../hud.js';
import { STORAGE_KEY } from '../layout-prefs.js';

function makeNode(cls = '') {
  const classes = new Set(cls ? cls.split(/\s+/) : []);
  const listeners = new Map();
  const styleProps = new Map();
  const style = new Proxy({ transform: '', width: '', height: '', margin: '', cssText: '' }, {
    get(target, prop) {
      if (prop === 'setProperty') return (k, v) => styleProps.set(k, String(v));
      if (prop === 'getPropertyValue') return (k) => styleProps.get(k) ?? '';
      return target[prop];
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  return {
    style,
    hidden: false,
    offsetWidth: 0,
    offsetHeight: 0,
    children: [],
    dataset: {},
    isConnected: true,
    firstElementChild: null,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
      contains: (c) => classes.has(c),
    },
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) { const list = listeners.get(type); if (list) { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); } },
    dispatch(type, evt) { for (const fn of [...(listeners.get(type) ?? [])]) fn(evt); },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = [...kids]; },
    remove() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
  };
}

function setupHud(t, { width = 856, height = 393, saved = null } = {}) {
  const winListeners = new Map();
  const docListeners = new Map();
  const root = makeNode('body');
  const zone = makeNode('th-zone');
  const stick = makeNode('th-stick');
  stick.firstElementChild = makeNode('knob');
  const wheel = makeNode('th-wheel');
  const skills = [makeNode('th-skill'), makeNode('th-skill')];
  const nodes = {
    '.th-zone': zone,
    '.th-stick': stick,
    '.th-interact': makeNode('th-interact'),
    '.th-wheel': wheel,
    '.th-stats': makeNode('th-stats'),
    '.th-attack': makeNode('th-attack'),
    '.th-dodge': makeNode('th-dodge'),
    '.th-jump': makeNode('th-jump'),
    '.th-wheelbtn': makeNode('th-wheelbtn'),
    '.th-menu': makeNode('th-menu'),
    '.th-minimap': makeNode('th-minimap'),
    '.th-party': makeNode('th-party'),
    '.th-hp': makeNode('th-hp'),
  };
  let rootEl = null;
  const fakeDoc = {
    hidden: false,
    body: root,
    createElement() {
      const node = makeNode();
      node.querySelector = (sel) => nodes[sel] ?? null;
      node.querySelectorAll = (sel) => (sel === '.th-skill' ? skills : []);
      if (!rootEl) rootEl = node;
      return node;
    },
    addEventListener(type, fn) { (docListeners.get(type) ?? docListeners.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) { const list = docListeners.get(type); if (list) { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); } },
  };
  const globals = {
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    document: fakeDoc,
    getComputedStyle: () => ({ paddingTop: '0', paddingRight: '0', paddingBottom: '0', paddingLeft: '0' }),
    addEventListener: (type, fn) => { (winListeners.get(type) ?? winListeners.set(type, []).get(type)).push(fn); },
    removeEventListener: (type, fn) => { const list = winListeners.get(type); if (list) { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); } },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    MessageChannel: class { constructor() { this.port1 = { onmessage: null, close() {} }; this.port2 = { postMessage() {}, close() {} }; } },
  };
  const backup = Object.fromEntries(Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  Object.assign(globalThis, globals);

  const events = [];
  const bridge = createActionBridge({
    dispatch(e) { events.push(e); return 'accepted'; },
    reset() {},
  });
  const storage = saved === null
    ? null
    : { getItem: (k) => (k === STORAGE_KEY ? JSON.stringify(saved) : null), setItem() {}, removeItem() {} };
  const hud = createTouchHud({ bridge, root, storage });
  t.after(() => {
    hud.destroy();
    for (const [k, desc] of Object.entries(backup)) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete globalThis[k];
    }
  });

  let timeStamp = 100;
  const makeEvt = (pointerId, clientX, clientY, isPrimary = pointerId === 1) => ({
    pointerId, clientX, clientY, pointerType: 'touch', isPrimary, button: 0,
    timeStamp: (timeStamp += 16), preventDefault() {}, stopPropagation() {},
  });
  const down = (id, x, y, primary) => zone.dispatch('pointerdown', makeEvt(id, x, y, primary));
  const move = (id, x, y, primary) => {
    for (const fn of [...(winListeners.get('pointermove') ?? [])]) fn(makeEvt(id, x, y, primary));
  };
  const up = (id, x, y, primary) => {
    for (const fn of [...(winListeners.get('pointerup') ?? [])]) fn(makeEvt(id, x, y, primary));
  };
  const stickXY = () => {
    const m = stick.style.transform.match(/translate3d\(([-\d.]+)px,([-\d.]+)px,0\)/);
    return m ? [Number(m[1]), Number(m[2])] : null;
  };
  return { hud, events, down, move, up, stickXY };
}

for (const [label, saved] of [
  ['預設版面（未移動搖桿）', null],
  ['只改搖桿大小與透明度但未改位置', { v: 1, landscape: { stick: { dx: 0, dy: 0, scale: 1.2, opacity: 0.7 } }, portrait: {} }],
]) {
  test(`${label}：左半邊任意處按下推動送移動，右半邊空白處滑動送轉鏡頭`, (t) => {
    const { events, down, move, up } = setupHud(t, { saved });
    down(1, 200, 200, true);
    move(1, 260, 200, true);
    up(1, 260, 200, true);
    assert.ok(events.some((e) => e.id === 'move.right' && e.phase === 'start'));
    assert.ok(!events.some((e) => e.id === 'camera.look'));

    events.length = 0;
    down(2, 520, 200, true);
    move(2, 580, 200, true);
    up(2, 580, 200, true);
    assert.ok(events.some((e) => e.id === 'camera.look' && e.phase === 'fire' && e.dx > 0));
    assert.ok(!events.some((e) => e.id.startsWith('move.')));
  });
}

test('搖桿移到右半邊後，未按搖桿時在左半邊滑動應送轉鏡頭，不把搖桿吸回左半邊也不送移動', (t) => {
  const { events, down, move, up, stickXY } = setupHud(t, {
    saved: { v: 1, landscape: { stick: { dx: 443, dy: -6, scale: 1, opacity: 1 } }, portrait: {} },
  });
  const rest = stickXY();
  assert.ok(rest[0] >= 856 / 2, '確認搖桿待機中心在右半邊');
  down(1, 200, 200, true);
  move(1, 260, 200, true);
  assert.deepEqual(stickXY(), rest, '左半邊滑動不可把搖桿吸回左邊');
  up(1, 260, 200, true);
  assert.ok(events.some((e) => e.id === 'camera.look' && e.phase === 'fire' && e.dx > 0));
  assert.ok(!events.some((e) => e.id.startsWith('move.')));
});

test('搖桿移到右半邊後，雙指操作先落左指轉鏡頭、後落右指推搖桿，兩指各司其職不對調', (t) => {
  const { events, down, move, up, stickXY } = setupHud(t, {
    saved: { v: 1, landscape: { stick: { dx: 443, dy: -6, scale: 1, opacity: 1 } }, portrait: {} },
  });
  const [sx, sy] = stickXY();
  assert.ok(sx >= 856 / 2);
  // 左拇指先在左半邊按下準備轉鏡頭
  down(1, 200, 200, true);
  // 右拇指接著按在右側搖桿上並往上推
  down(2, sx, sy, false);
  move(2, sx, sy - 65, false);
  assert.ok(events.some((e) => e.id === 'move.forward' && e.phase === 'start'), '右指推搖桿應送前進');
  assert.ok(!events.some((e) => e.id === 'camera.look'), '右指推搖桿不可被當成轉鏡頭');
  // 左指滑動應轉鏡頭
  move(1, 260, 200, true);
  assert.ok(events.some((e) => e.id === 'camera.look' && e.phase === 'fire' && e.dx > 0), '左指滑動應送轉鏡頭');
  up(2, sx, sy - 65, false);
  up(1, 260, 200, true);
});

test('搖桿拖到貼近螢幕右緣時，單純點在搖桿圓圈右半側尚未推動，按下當下不誤送移動', (t) => {
  const { events, down, move, up, stickXY } = setupHud(t, {
    saved: { v: 1, landscape: { stick: { dx: 900, dy: -6, scale: 1, opacity: 1 } }, portrait: {} },
  });
  const [sx, sy] = stickXY();
  assert.equal(sx, 798, '確認搖桿貼齊右側可用邊界 (856 - 2 - 56)');
  // 單純點在圓圈右半側 (830, sy)，距離圓心 32 <= 56，尚未推動
  down(1, 830, sy, true);
  assert.deepEqual(events, [], '按下當下尚未推動，不可誤送 move.right');
  // 接著往左推才開始送 move.left
  move(1, 780, sy, true);
  assert.ok(events.some((e) => e.id === 'move.left' && e.phase === 'start'));
  up(1, 780, sy, true);
});
