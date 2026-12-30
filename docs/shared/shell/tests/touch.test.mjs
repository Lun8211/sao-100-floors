// 樓層模組接共用觸控 HUD。只用 Node 內建測試，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const loadTouch = () => import('../services/touch.js');

// ---- 假物件 ----
function fakeDoc() {
  const el = () => ({ children: [], append(node) { this.children.push(node); node.onload?.(); } });
  return { head: el(), body: el(), createElement: (tag) => ({ tagName: tag.toUpperCase() }) };
}

function fakeModules({ realBridge } = {}) {
  const made = { loads: 0, huds: [], bridges: [] };
  const createActionBridge = realBridge ?? ((adapter) => {
    const bridge = { adapter, sent: [], send(msg) { bridge.sent.push(msg); if (msg.type === 'reset') adapter.reset(msg.reason); } };
    return bridge;
  });
  const createTouchHud = (options) => {
    const hud = {
      options,
      el: { style: {} },
      interacts: [],          // 目前登記著的互動目標
      registrations: 0,
      resets: [],
      destroyed: 0,
      registerInteract(item) { hud.registrations++; hud.interacts = [...hud.interacts.filter((i) => i.id !== item.id), item]; },
      unregisterInteract(id) { hud.interacts = hud.interacts.filter((i) => i.id !== id); },
      reset(reason) { hud.resets.push(reason); options.bridge.send({ type: 'reset', reason }); },
      destroy() { hud.destroyed++; },
    };
    made.huds.push(hud);
    return hud;
  };
  const load = async () => {
    made.loads++;
    return {
      createTouchHud,
      createActionBridge: (adapter, opt) => { const b = createActionBridge(adapter, opt); made.bridges.push(b); return b; },
    };
  };
  return { made, load };
}

function fakeBinding() {
  const scene = { events: [], resets: [], target: undefined, result: 'accepted' };
  const binding = {
    dispatch: (e) => { scene.events.push(e); return scene.result; },
    reset: (reason) => { scene.resets.push(reason); },
    getInteractTarget: () => scene.target,
  };
  return { scene, binding };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

async function setup({ touch = true, active = true, realBridge } = {}) {
  const { createTouchService } = await loadTouch();
  const { made, load } = fakeModules({ realBridge });
  const doc = fakeDoc();
  const state = { active, menus: [], errors: [] };
  const service = createTouchService({
    log: { info() {}, warn() {}, error: (...a) => state.errors.push(a) },
    onSystemMenu: (why) => state.menus.push(why),
    isSceneActive: () => state.active,
    load,
    isTouchDevice: () => touch,
    doc,
  });
  return { service, made, doc, state };
}

// 掛上一個場景並等模組載完
async function attached(options) {
  const env = await setup(options);
  const { scene, binding } = fakeBinding();
  const detach = env.service.attach(binding);
  await flush();
  return { ...env, scene, binding, detach, hud: env.made.huds[0], adapter: env.made.bridges[0]?.adapter };
}

// ---- 載入 ----
test('不是觸控裝置：不載入、不加樣式表，detach 和 tick 可以呼叫', async () => {
  const t = await attached({ touch: false });
  assert.equal(t.made.loads, 0);
  assert.equal(t.doc.head.children.length, 0);
  assert.equal(t.made.huds.length, 0);
  t.detach.tick();
  t.detach();
  t.detach();
});

test('樣式下載中不掛 HUD，暫時失敗後以同一份樣式重試', async () => {
  const {service, doc, made} = await setup();
  const links = [];
  doc.head.append = (link) => {
    links.push(link);
    link.remove = () => { link.removed = true; };
  };
  const one = service.attach(fakeBinding().binding);
  await flush();
  assert.equal(made.huds.length, 0);
  links[0].onerror();
  assert.equal(links[0].removed, true);
  assert.equal(links.length, 2);
  links[1].onload();
  await flush();
  assert.equal(made.huds.length, 1);
  one();
});

test('樣式連續兩次下載失敗：移除兩個失敗節點、記一次錯，下一次換場景再掛可成功', async () => {
  const { service, doc, made, state } = await setup();
  const links = [];
  doc.head.append = (link) => {
    links.push(link);
    link.remove = () => { link.removed = true; };
  };
  const first = service.attach(fakeBinding().binding);
  await flush();
  links[0].onerror();
  links[1].onerror();
  await flush();
  assert.equal(links.length, 2);
  assert.equal(links[0].removed, true);
  assert.equal(links[1].removed, true);
  assert.equal(made.huds.length, 0);
  assert.equal(service.touchHud.present, false);
  assert.equal(state.errors.length, 1);
  first();

  const second = service.attach(fakeBinding().binding);
  await flush();
  assert.equal(links.length, 3);
  links[2].onload();
  await flush();
  assert.equal(made.huds.length, 1);
  assert.equal(service.touchHud.present, true);
  second();
});

test('樣式首次下載途中場景離開才失敗：不再發起第二次重試', async () => {
  const { service, doc, made } = await setup();
  const links = [];
  doc.head.append = (link) => {
    links.push(link);
    link.remove = () => { link.removed = true; };
  };
  const detach = service.attach(fakeBinding().binding);
  await flush();
  detach();
  links[0].onerror();
  await flush();
  assert.equal(links[0].removed, true);
  assert.equal(links.length, 1);
  assert.equal(made.huds.length, 0);
  assert.equal(service.touchHud.present, false);
});

test('樣式重試途中場景離開才載入完成：不建立孤兒 HUD', async () => {
  const { service, doc, made } = await setup();
  const links = [];
  doc.head.append = (link) => {
    links.push(link);
    link.remove = () => { link.removed = true; };
  };
  const detach = service.attach(fakeBinding().binding);
  await flush();
  links[0].onerror();
  assert.equal(links.length, 2);
  detach();
  links[1].onload();
  await flush();
  assert.equal(made.huds.length, 0);
  assert.equal(service.touchHud.present, false);
});

test('兩個場景同時掛載遇上首次樣式失敗：共用同一輪重試，head 只留一個樣式節點', async () => {
  const { service, doc, made } = await setup();
  const activeLinks = [];
  const allLinks = [];
  doc.head.append = (link) => {
    activeLinks.push(link);
    allLinks.push(link);
    link.remove = () => {
      link.removed = true;
      const i = activeLinks.indexOf(link);
      if (i >= 0) activeLinks.splice(i, 1);
    };
  };
  const a = service.attach(fakeBinding().binding);
  const b = service.attach(fakeBinding().binding);
  await flush();
  assert.equal(allLinks.length, 1);
  allLinks[0].onerror();
  assert.equal(allLinks.length, 2);
  assert.equal(activeLinks.length, 1);
  allLinks[1].onload();
  await flush();
  assert.equal(activeLinks.length, 1);
  assert.equal(made.huds.length, 2);
  assert.equal(service.touchHud.present, true);
  a();
  b();
});

test('觸控裝置：兩次 attach 只載入一次、樣式表只加一次', async () => {
  const t = await attached();
  t.detach();
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.equal(t.made.loads, 1);
  assert.equal(t.doc.head.children.length, 1);
  const [link] = t.doc.head.children;
  assert.equal(link.tagName, 'LINK');
  assert.equal(link.rel, 'stylesheet');
  assert.match(link.href, /shared\/aincrad-hud\/hud\.css$/);
  assert.equal(t.made.huds.length, 2);
});

test('attach 後建立 HUD，掛在 body；detach 後 destroy 一次，重複 detach 不出錯', async () => {
  const t = await attached();
  assert.equal(t.made.huds.length, 1);
  assert.equal(t.hud.options.root, t.doc.body);
  assert.equal(t.hud.options.bridge, t.made.bridges[0]);
  t.detach();
  t.detach();
  assert.equal(t.hud.destroyed, 1);
});

test('載入完成前就 detach：不建立 HUD', async () => {
  const t = await setup();
  const detach = t.service.attach(fakeBinding().binding);
  detach();
  await flush();
  assert.equal(t.made.huds.length, 0);
});

test('載入失敗：記錯誤、不往外丟，下次 attach 再試', async () => {
  const { createTouchService } = await loadTouch();
  const errors = [];
  let loads = 0;
  const service = createTouchService({
    log: { error: (...a) => errors.push(a) },
    isSceneActive: () => true,
    isTouchDevice: () => true,
    doc: fakeDoc(),
    load: async () => { loads++; throw new Error('斷線'); },
  });
  service.attach(fakeBinding().binding);
  await flush();
  service.attach(fakeBinding().binding);
  await flush();
  assert.equal(loads, 2);
  assert.equal(errors.length, 2);
});

// ---- 預設的觸控判斷（不傳 isTouchDevice） ----
// 暫時換掉瀏覽器的全域值，做完還原
async function loadsByDefault({ coarse, search = '', maxTouchPoints = 0 }) {
  const { createTouchService } = await loadTouch();
  const { made, load } = fakeModules();
  const queries = [];
  const fakes = {
    navigator: { maxTouchPoints },
    location: { search },
    // coarse 沒給＝環境沒有 matchMedia
    matchMedia: coarse === undefined ? undefined : (q) => { queries.push(q); return { matches: q === '(pointer: coarse)' && coarse }; },
  };
  const saved = Object.fromEntries(Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  try {
    for (const [k, value] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    const service = createTouchService({ log: { error() {} }, isSceneActive: () => true, load, doc: fakeDoc() });
    service.attach(fakeBinding().binding);
    await flush();
    return made.loads === 1;
  } finally {
    for (const [k, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete globalThis[k];
    }
  }
}

test('預設判斷：主要指標是手指才載入', async () => {
  assert.equal(await loadsByDefault({ coarse: true, maxTouchPoints: 5 }), true);
  assert.equal(await loadsByDefault({ coarse: true }), true);
});

test('預設判斷：主要指標不是手指，有觸控螢幕也不載入', async () => {
  assert.equal(await loadsByDefault({ coarse: false, maxTouchPoints: 10 }), false);
});

test('預設判斷：網址有 touch=1 就載入', async () => {
  assert.equal(await loadsByDefault({ coarse: false, search: '?touch=1' }), true);
  assert.equal(await loadsByDefault({ search: '?floor=80&touch=1' }), true);
  assert.equal(await loadsByDefault({ coarse: false, search: '?touch=0' }), false);
});

test('預設判斷：沒有 matchMedia 就不當成觸控裝置', async () => {
  assert.equal(await loadsByDefault({ maxTouchPoints: 5 }), false);
});

// ---- 動作 ----
test('動作送到場景，回傳值照場景的', async () => {
  const t = await attached();
  const event = { id: 'move.forward', phase: 'start', time: 1 };
  assert.equal(t.adapter.dispatch(event), 'accepted');
  t.scene.result = 'unsupported';
  assert.equal(t.adapter.dispatch({ id: 'combat.attack', phase: 'fire', time: 2 }), 'unsupported');
  assert.deepEqual(t.scene.events[0], { ...event, source: 'touch', pointerLocked: false });
  assert.equal(t.scene.events.length, 2);
});

test('送給場景的動作多帶 source 和 pointerLocked，不改共用輸入送來的原物件', async () => {
  const t = await attached();
  const event = Object.freeze({ id: 'camera.look', phase: 'fire', time: 1, dx: 5, dy: 6 });
  assert.equal(t.adapter.dispatch(event), 'accepted');
  const [got] = t.scene.events;
  assert.notEqual(got, event);
  assert.deepEqual(got, { id: 'camera.look', phase: 'fire', time: 1, dx: 5, dy: 6, source: 'touch', pointerLocked: false });
  assert.equal('source' in event, false);
  assert.equal('pointerLocked' in event, false);
});

test('觸控的 pointerLocked 一律是 false，即使來源物件自己帶了別的值', async () => {
  const t = await attached();
  t.adapter.dispatch({ id: 'camera.look', phase: 'fire', time: 1, dx: 1, dy: 1, source: 'desktop', pointerLocked: true });
  assert.deepEqual([t.scene.events[0].source, t.scene.events[0].pointerLocked], ['touch', false]);
});

test('場景沒有持有操作時回 rejected，場景沒收到', async () => {
  const t = await attached();
  t.state.active = false;
  assert.equal(t.adapter.dispatch({ id: 'move.forward', phase: 'start' }), 'rejected');
  assert.equal(t.adapter.dispatch({ id: 'ui.back', phase: 'fire' }), 'rejected');
  assert.equal(t.scene.events.length, 0);
  assert.equal(t.state.menus.length, 0);
});

test('ui.back 先給樓層：樓層回 accepted 就不開系統選單', async () => {
  const t = await attached();
  assert.equal(t.adapter.dispatch({ id: 'ui.back', phase: 'fire' }), 'accepted');
  assert.deepEqual(t.state.menus, []);
  assert.deepEqual(t.scene.events.map((e) => [e.id, e.source, e.pointerLocked]), [['ui.back', 'touch', false]]);
});

test('ui.back 樓層回的不是 accepted：開系統選單一次，對橋接器回 accepted', async () => {
  const t = await attached();
  for (const result of ['rejected', 'unsupported']) {
    t.scene.result = result;
    t.state.menus.length = 0;
    assert.equal(t.adapter.dispatch({ id: 'ui.back', phase: 'fire' }), 'accepted', result);
    assert.deepEqual(t.state.menus, ['touch'], result);
  }
  assert.equal(t.scene.events.length, 2, '兩次都先給了樓層');
});

test('ui.back 樓層丟錯：當成沒處理，照樣開選單，記一筆錯誤', async () => {
  const t = await setup();
  t.service.attach({ dispatch: () => { throw new Error('壞了'); }, reset() {} });
  await flush();
  const { adapter } = t.made.bridges[0];
  assert.equal(adapter.dispatch({ id: 'ui.back', phase: 'fire' }), 'accepted');
  assert.deepEqual(t.state.menus, ['touch']);
  assert.equal(t.state.errors.length, 1);
});

test('ui.back 給樓層的動作帶 source 和 pointerLocked，不改原物件', async () => {
  const t = await attached();
  const event = Object.freeze({ id: 'ui.back', phase: 'fire', time: 3 });
  t.adapter.dispatch(event);
  assert.deepEqual(t.scene.events[0], { ...event, source: 'touch', pointerLocked: false });
  assert.equal('source' in event, false);
});

test('場景丟錯：回 rejected、記 log.error、不往外丟', async () => {
  const t = await setup();
  t.service.attach({ dispatch: () => { throw new Error('壞了'); }, reset: () => { throw new Error('也壞了'); } });
  await flush();
  const { adapter } = t.made.bridges[0];
  assert.equal(adapter.dispatch({ id: 'move.forward', phase: 'start' }), 'rejected');
  assert.equal(t.state.errors.length, 1);
  assert.doesNotThrow(() => adapter.reset('blur'));
  assert.equal(t.state.errors.length, 2);
});

test('橋接器的 reset 轉給場景', async () => {
  const t = await attached();
  t.adapter.reset('blur');
  assert.deepEqual(t.scene.resets, ['blur']);
});

test('detach 之後不再送任何動作給場景', async () => {
  const t = await attached();
  t.detach();
  assert.equal(t.adapter.dispatch({ id: 'move.forward', phase: 'start' }), 'rejected');
  t.adapter.reset('late');
  assert.equal(t.scene.events.length, 0);
  assert.equal(t.scene.resets.length, 0);
});

test('destroy 過程中的整體重設仍會轉給場景', async () => {
  const t = await attached();
  t.hud.destroy = () => { t.hud.destroyed++; t.hud.options.bridge.send({ type: 'reset', reason: 'destroy' }); };
  t.detach();
  assert.deepEqual(t.scene.resets, ['destroy']);
});

// ---- 互動提示 ----
test('互動目標改變時更新 HUD，沒變不重複登記', async () => {
  const t = await attached();
  const ids = () => t.hud.interacts.map((i) => i.id);
  t.detach.tick();
  assert.deepEqual(ids(), []);
  t.scene.target = 'gate';
  t.detach.tick();
  t.detach.tick();
  assert.deepEqual(ids(), ['gate']);
  assert.equal(t.hud.registrations, 1);
  assert.deepEqual(t.hud.interacts[0].label, ['互動', 'Interact']);
  t.scene.target = 'exit';
  t.detach.tick();
  assert.deepEqual(ids(), ['exit']);
  assert.equal(t.hud.registrations, 2);
  t.scene.target = undefined;
  t.detach.tick();
  assert.deepEqual(ids(), []);
});

test('互動目標是 null 也當作沒有', async () => {
  const t = await attached();
  t.scene.target = null;
  t.detach.tick();
  assert.equal(t.hud.registrations, 0);
  t.scene.target = 'gate';
  t.detach.tick();
  t.scene.target = null;
  t.detach.tick();
  assert.deepEqual(t.hud.interacts, []);
});

test('沒給 getInteractTarget 或它丟錯，tick 不出錯', async () => {
  const t = await setup();
  const plain = t.service.attach({ dispatch: () => 'accepted', reset() {} });
  const broken = t.service.attach({ dispatch: () => 'accepted', reset() {}, getInteractTarget: () => { throw new Error('壞了'); } });
  await flush();
  assert.doesNotThrow(() => { plain.tick(); broken.tick(); broken.tick(); });
  assert.equal(t.state.errors.length, 1);
});

// ---- 顯示和隱藏 ----
test('setActive(false) 藏起 HUD 並清空按住的狀態；true 顯示回來', async () => {
  const t = await attached();
  t.state.active = false;
  t.service.setActive(false);
  assert.equal(t.hud.el.style.visibility, 'hidden');
  assert.equal(t.scene.resets.length, 1);
  assert.ok(t.made.bridges[0].sent.some((m) => m.type === 'reset'));
  t.state.active = true;
  t.service.setActive(true);
  assert.equal(t.hud.el.style.visibility, '');
  assert.equal(t.scene.resets.length, 1);
});

test('場景還沒拿到操作時建好的 HUD 先藏著', async () => {
  const t = await attached({ active: false });
  assert.equal(t.hud.el.style.visibility, 'hidden');
  t.state.active = true;
  t.service.setActive(true);
  assert.equal(t.hud.el.style.visibility, '');
});

test('dispose 拆掉目前的 HUD，載入中的也不再建立', async () => {
  const t = await attached();
  t.service.dispose();
  t.service.dispose();
  assert.equal(t.hud.destroyed, 1);
  const pending = await setup();
  pending.service.attach(fakeBinding().binding);
  pending.service.dispose();
  await flush();
  assert.equal(pending.made.huds.length, 0);
});

test('接真的橋接器：搖桿推動送到場景，清空後可以重新推', async () => {
  const { createActionBridge } = await import('../../aincrad-hud/action-bridge.js');
  const t = await attached({ realBridge: createActionBridge });
  const bridge = t.made.bridges[0];
  bridge.send({ type: 'touchstart', pointerId: 1, role: 'stick', x: 0, y: -1, time: 1 });
  assert.deepEqual(t.scene.events.map((e) => `${e.id} ${e.phase}`), ['move.forward start']);
  t.state.active = false;
  t.service.setActive(false);
  assert.equal(t.scene.resets.length, 1);
  assert.deepEqual(bridge.activeMoves(), []);
});

// ---- 接進輸入服務 ----
function fakeTarget(extra = {}) {
  return { addEventListener() {}, removeEventListener() {}, ...extra };
}

async function inputService() {
  globalThis.window ??= fakeTarget();
  globalThis.document ??= fakeTarget({ pointerLockElement: null, hidden: false });
  const { createInputService } = await import('../services/input.js');
  const calls = { active: [], attached: [], detached: 0, ticks: 0, disposed: 0 };
  const touch = {
    attach(binding) {
      calls.attached.push(binding);
      return Object.assign(() => { calls.detached++; }, { tick: () => { calls.ticks++; } });
    },
    setActive: (value) => calls.active.push(value),
    dispose: () => { calls.disposed++; },
  };
  const service = createInputService({ log: { info() {}, warn() {}, error() {} }, onSystemMenu() {}, touch });
  return { service, calls };
}

test('input.setOwner 會切換觸控 HUD', async () => {
  const { service, calls } = await inputService();
  service.setOwner('travel');
  service.setOwner('scene');
  service.setOwner('scene');
  service.setOwner('menu');
  service.setOwner('scene');
  assert.deepEqual(calls.active, [false, true, false, true]);
  service.dispose();
  assert.equal(calls.disposed, 1);
});

test('input.bindCanvas 同時接桌面和觸控，解除和 tick 兩邊都做', async () => {
  const { service, calls } = await inputService();
  const doc = fakeTarget({ pointerLockElement: null, hidden: false, hasFocus: () => true, activeElement: null });
  doc.defaultView = fakeTarget();
  const canvas = fakeTarget({ ownerDocument: doc });
  const resets = [];
  const binding = { floor: 80, dispatch: () => 'accepted', reset: (why) => resets.push(why), getInteractTarget: () => 'gate' };
  const unbind = service.bindCanvas(canvas, binding);
  assert.equal(calls.attached.length, 1);
  // 主程式會把樓層的函式包一層（丟錯只影響那一下），所以不是同一個函式，但呼叫下去要轉給樓層、結果照回
  assert.equal(calls.attached[0].dispatch({ id: 'move.forward' }), 'accepted');
  calls.attached[0].reset('touch-check');
  assert.deepEqual(resets, ['touch-check']);
  resets.length = 0;
  assert.equal(calls.attached[0].getInteractTarget(), 'gate');
  unbind.tick();
  assert.equal(calls.ticks, 1);
  unbind();
  assert.equal(calls.detached, 1);
  assert.equal(resets.length, 1); // 桌面輸入也解除了
  assert.doesNotThrow(() => service.bindCanvas(canvas, binding)()); // 解除後同一頁可以再接
});

// ---- 閃避鍵方案 ----
test('觸控的橋接器用方案 a：按下不送 tap，長按送 hold、放開送 stop，短按放開才送 tap', async () => {
  const { createActionBridge } = await import('../../aincrad-hud/action-bridge.js');
  const t = await attached({ realBridge: createActionBridge });
  const bridge = t.made.bridges[0];
  assert.equal(bridge.scheme, 'a');
  const sent = () => t.scene.events.filter((e) => e.id === 'move.sprint').map((e) => e.phase);

  bridge.send({ type: 'touchstart', pointerId: 1, role: 'sprint', time: 1000 });
  assert.deepEqual(sent(), []);
  bridge.send({ type: 'tick', time: 1200 });
  bridge.send({ type: 'touchend', pointerId: 1, time: 1300 });
  assert.deepEqual(sent(), ['hold', 'stop']);

  bridge.send({ type: 'touchstart', pointerId: 2, role: 'sprint', time: 2000 });
  bridge.send({ type: 'touchend', pointerId: 2, time: 2050 });
  assert.deepEqual(sent(), ['hold', 'stop', 'tap']);
});

// ---- HUD 的效能讀數 ----
// 掛上一個場景，回傳 HUD 裡讀數那一格
async function readoutWith(search) {
  const { createTouchService } = await loadTouch();
  const { load } = fakeModules();
  const stats = { style: {} };
  const withStats = async () => {
    const mods = await load();
    return {
      ...mods,
      createTouchHud: (options) => {
        const hud = mods.createTouchHud(options);
        hud.el.querySelector = (selector) => (selector === '.th-stats' ? stats : null);
        return hud;
      },
    };
  };
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'location');
  try {
    Object.defineProperty(globalThis, 'location', { value: { search }, configurable: true, writable: true });
    const service = createTouchService({ log: { error() {} }, isSceneActive: () => true, isTouchDevice: () => true, load: withStats, doc: fakeDoc() });
    service.attach(fakeBinding().binding);
    await flush();
    return stats;
  } finally {
    if (saved) Object.defineProperty(globalThis, 'location', saved);
    else delete globalThis.location;
  }
}

test('效能讀數預設藏起來', async () => {
  assert.equal((await readoutWith('?floor=80')).style.display, 'none');
  assert.equal((await readoutWith('?hudDebug=0')).style.display, 'none');
});

test('網址有 hudDebug=1 才顯示效能讀數', async () => {
  assert.equal((await readoutWith('?floor=80&hudDebug=1')).style.display, undefined);
});

test('共用 HUD 的讀數還是用這個類別名稱（改名時要跟著改）', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../aincrad-hud/hud.js', import.meta.url), 'utf8');
  assert.ok(src.includes('class="th-stats"'));
});

// ---- 調整觸控按鍵位置 ----
// 在假的 HUD 上補編輯功能。legacy：舊版沒有 editLayout；fail：呼叫時丟錯
async function layoutService({ touch = true, legacy = false, fail = false } = {}) {
  const { createTouchService } = await loadTouch();
  const { made, load } = fakeModules();
  const calls = []; // editLayout 和整體重設的順序
  const withEditor = async () => {
    const mods = await load();
    return {
      ...mods,
      createTouchHud: (options) => {
        const hud = mods.createTouchHud(options);
        const reset = hud.reset;
        hud.reset = (reason) => { calls.push(`reset:${reason}`); reset(reason); };
        if (legacy) return hud;
        hud.editing = false;
        hud.editLayout = (on) => {
          calls.push(`edit:${on}`);
          if (fail) throw new Error('編輯畫面壞了');
          hud.editing = on;
        };
        return hud;
      },
    };
  };
  const state = { active: true, menus: [], errors: [] };
  const service = createTouchService({
    log: { error: (...a) => state.errors.push(a) },
    onSystemMenu: (why) => state.menus.push(why),
    isSceneActive: () => state.active,
    isTouchDevice: () => touch,
    load: withEditor,
    doc: fakeDoc(),
  });
  const { scene, binding } = fakeBinding();
  const attach = () => service.attach(binding);
  return { service, made, state, scene, calls, attach };
}

async function layoutAttached(options) {
  const t = await layoutService(options);
  const detach = t.attach();
  await flush();
  return { ...t, detach, hud: t.made.huds[0], adapter: t.made.bridges[0]?.adapter };
}

test('桌面：沒有版面可調，edit 回 false，也不下載', async () => {
  const t = await layoutAttached({ touch: false });
  assert.equal(t.service.layoutEditable, false);
  assert.equal(t.service.layoutEditing, false);
  assert.equal(t.service.editLayout(), false);
  assert.equal(t.made.loads, 0);
});

test('觸控介面建好之前還不能調，建好之後可以', async () => {
  const t = await layoutService();
  assert.equal(t.service.layoutEditable, false);
  t.attach();
  assert.equal(t.service.layoutEditable, false);
  assert.equal(t.service.editLayout(), false);
  await flush();
  assert.equal(t.service.layoutEditable, true);
  assert.equal(t.service.layoutEditing, false);
  assert.equal(t.service.editLayout(), true);
  assert.deepEqual(t.calls, ['edit:true']);
  assert.equal(t.service.layoutEditing, true);
});

test('場景沒有在操作時 edit 回 false，沒有呼叫', async () => {
  const t = await layoutAttached();
  t.state.active = false;
  assert.equal(t.service.editLayout(), false);
  assert.deepEqual(t.calls, []);
});

test('卸載之後不能調', async () => {
  const t = await layoutAttached();
  t.service.editLayout();
  t.detach();
  assert.equal(t.service.layoutEditable, false);
  assert.equal(t.service.layoutEditing, false);
  assert.equal(t.service.editLayout(), false);
});

test('編輯中 ui.back 不開選單，編輯完照常', async () => {
  const t = await layoutAttached();
  t.service.editLayout();
  assert.equal(t.adapter.dispatch({ id: 'ui.back', phase: 'fire' }), 'accepted');
  assert.deepEqual(t.state.menus, []);
  assert.equal(t.scene.events.length, 0);
  t.hud.editing = false;
  t.scene.result = 'unsupported';
  t.adapter.dispatch({ id: 'ui.back', phase: 'fire' });
  assert.deepEqual(t.state.menus, ['touch']);
});

test('編輯中場景失去操作：先結束編輯，再清空和藏起來', async () => {
  const t = await layoutAttached();
  t.service.editLayout();
  t.calls.length = 0;
  t.service.setActive(false);
  assert.deepEqual(t.calls, ['edit:false', 'reset:inactive']);
  assert.equal(t.service.layoutEditing, false);
  assert.equal(t.hud.el.style.visibility, 'hidden');
});

test('沒在編輯時失去操作：不呼叫 editLayout', async () => {
  const t = await layoutAttached();
  t.service.setActive(false);
  assert.deepEqual(t.calls, ['reset:inactive']);
});

test('舊版觸控介面沒有 editLayout：不能調，不出錯', async () => {
  const t = await layoutAttached({ legacy: true });
  assert.equal(t.service.layoutEditable, false);
  assert.equal(t.service.layoutEditing, false);
  assert.equal(t.service.editLayout(), false);
  assert.doesNotThrow(() => t.service.setActive(false));
  assert.equal(t.state.errors.length, 0);
});

test('editLayout 丟錯：edit 回 false，記一筆錯誤', async () => {
  const t = await layoutAttached({ fail: true });
  assert.equal(t.service.editLayout(), false);
  assert.equal(t.state.errors.length, 1);
});

test('結束編輯時丟錯：照樣清空和藏起來', async () => {
  const t = await layoutAttached({ fail: true });
  t.hud.editing = true;
  assert.doesNotThrow(() => t.service.setActive(false));
  assert.equal(t.state.errors.length, 1);
  assert.equal(t.hud.el.style.visibility, 'hidden');
});

// ---- 小地圖開關 ----
// 在假的 HUD 上補 showMinimap。legacy：舊版沒有；fail：呼叫時丟錯
async function minimapService({ touch = true, legacy = false, fail = false, minimap } = {}) {
  const { createTouchService } = await loadTouch();
  const { made, load } = fakeModules();
  const calls = [];
  const logs = [];
  const withMap = async () => {
    const mods = await load();
    return {
      ...mods,
      createTouchHud: (options) => {
        const hud = mods.createTouchHud(options);
        if (!legacy) hud.showMinimap = (on) => { calls.push(on); if (fail) throw new Error('小地圖壞了'); };
        return hud;
      },
    };
  };
  const service = createTouchService({
    log: { warn: (...a) => logs.push(a), error: (...a) => logs.push(a) },
    isSceneActive: () => true,
    isTouchDevice: () => touch,
    load: withMap,
    doc: fakeDoc(),
    ...(minimap ? { minimap } : {}),
  });
  const detach = service.attach(fakeBinding().binding);
  await flush();
  return { service, made, calls, logs, detach };
}

test('小地圖：建好時用當時的設定呼叫一次，沒給就是顯示', async () => {
  assert.deepEqual((await minimapService()).calls, [true]);
  assert.deepEqual((await minimapService({ minimap: () => false })).calls, [false]);
});

test('小地圖：setMinimap 轉給建好的介面，卸載後不再呼叫', async () => {
  const t = await minimapService();
  t.service.setMinimap(false);
  t.service.setMinimap(1);
  assert.deepEqual(t.calls, [true, false, true]);
  t.detach();
  t.service.setMinimap(false);
  assert.deepEqual(t.calls, [true, false, true]);
});

test('小地圖：桌面不呼叫，也不下載觸控介面', async () => {
  const t = await minimapService({ touch: false });
  t.service.setMinimap(false);
  assert.deepEqual(t.calls, []);
  assert.equal(t.made.loads, 0);
});

test('小地圖：舊版沒有 showMinimap 不出錯，記一筆', async () => {
  const t = await minimapService({ legacy: true });
  assert.equal(t.logs.length, 1);
  assert.doesNotThrow(() => t.service.setMinimap(false));
  assert.equal(t.made.huds.length, 1);
});

test('小地圖：showMinimap 丟錯不往外傳，記一筆，介面照常', async () => {
  const t = await minimapService({ fail: true });
  assert.equal(t.logs.length, 1);
  assert.doesNotThrow(() => t.service.setMinimap(false));
  assert.equal(t.logs.length, 2);
  assert.equal(t.made.huds[0].destroyed, 0);
});

// ---- touchHud：現在有沒有掛著觸控介面（草案）----

// 和 setup 一樣，但載入模組的時機由測試控制；記下 touchHud 的通知
async function hudEnv({ touch = true, load } = {}) {
  const { createTouchService } = await loadTouch();
  const { made, load: normalLoad } = fakeModules();
  const state = { active: true, errors: [], warns: [] };
  const service = createTouchService({
    log: { info() {}, warn: (...a) => state.warns.push(a), error: (...a) => state.errors.push(a) },
    isSceneActive: () => state.active,
    load: load ? () => load(normalLoad) : normalLoad,
    isTouchDevice: () => touch,
    doc: fakeDoc(),
  });
  const seen = [];
  const off = service.touchHud.onChange((e) => seen.push(e.present));
  return { service, made, state, seen, off };
}

const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

test('touchHud：不是觸控裝置時一直是 false，沒有通知', async () => {
  const t = await hudEnv({ touch: false });
  assert.equal(t.service.touchHud.present, false);
  const detach = t.service.attach(fakeBinding().binding);
  await flush();
  assert.equal(t.service.touchHud.present, false);
  detach();
  t.service.dispose();
  assert.deepEqual(t.seen, []);
});

test('touchHud：觸控裝置，載入前是 false，建好後變 true 並通知一次', async () => {
  const t = await hudEnv();
  assert.equal(t.service.touchHud.present, false);
  t.service.attach(fakeBinding().binding);
  assert.equal(t.service.touchHud.present, false, '共用模組還沒載入');
  assert.deepEqual(t.seen, []);
  await flush();
  assert.equal(t.service.touchHud.present, true);
  assert.deepEqual(t.seen, [true]);
});

test('touchHud：選單開著、換層時介面藏起來，present 還是 true，沒有通知', async () => {
  const t = await hudEnv();
  t.service.attach(fakeBinding().binding);
  await flush();
  t.state.active = false;
  t.service.setActive(false);
  assert.equal(t.service.touchHud.present, true);
  t.state.active = true;
  t.service.setActive(true);
  assert.equal(t.service.touchHud.present, true);
  assert.deepEqual(t.seen, [true]);
});

test('touchHud：卸載後變 false 並通知一次；下一個場景又重來一次', async () => {
  const t = await hudEnv();
  const detach = t.service.attach(fakeBinding().binding);
  await flush();
  detach();
  assert.equal(t.service.touchHud.present, false);
  assert.deepEqual(t.seen, [true, false]);
  detach();
  assert.deepEqual(t.seen, [true, false], '重複解除不再通知');
  t.service.attach(fakeBinding().binding);
  assert.equal(t.service.touchHud.present, false);
  await flush();
  assert.equal(t.service.touchHud.present, true);
  assert.deepEqual(t.seen, [true, false, true]);
});

test('touchHud：dispose 也會變 false 並通知', async () => {
  const t = await hudEnv();
  t.service.attach(fakeBinding().binding);
  await flush();
  t.service.dispose();
  assert.equal(t.service.touchHud.present, false);
  assert.deepEqual(t.seen, [true, false]);
});

test('touchHud：建到一半就卸載，卸載之後沒有任何 true 的通知', async () => {
  const gate = deferred();
  const t = await hudEnv({ load: async (normal) => { await gate.promise; return normal(); } });
  const detach = t.service.attach(fakeBinding().binding);
  detach();
  gate.resolve();
  await flush();
  await flush();
  assert.equal(t.service.touchHud.present, false);
  assert.deepEqual(t.seen, []);
  assert.equal(t.made.huds.length, 0, '卸載後不會才把介面建起來');
});

test('touchHud：觸控介面建立失敗，維持 false，不通知，原本的錯誤處理不變', async () => {
  const t = await hudEnv({ load: async () => { throw new Error('下載失敗'); } });
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.equal(t.service.touchHud.present, false);
  assert.deepEqual(t.seen, []);
  assert.equal(t.state.errors.length, 1);
  assert.match(String(t.state.errors[0][0]), /觸控介面載入失敗/);
});

test('touchHud：建介面時出錯（createTouchHud 丟錯），維持 false，不通知', async () => {
  const t = await hudEnv({ load: async () => ({ createTouchHud() { throw new Error('建不起來'); }, createActionBridge: () => ({}) }) });
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.equal(t.service.touchHud.present, false);
  assert.deepEqual(t.seen, []);
  assert.equal(t.state.errors.length, 1);
});

test('touchHud：訂閱者丟錯只記警告，別人照樣收到，介面照常運作', async () => {
  const t = await hudEnv();
  const others = [];
  t.service.touchHud.onChange(() => { throw new Error('訂閱者壞了'); });
  t.service.touchHud.onChange((e) => others.push(e.present));
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.deepEqual(others, [true]);
  assert.equal(t.service.touchHud.present, true);
  // 假的介面沒有小地圖開關，主程式本來就會為這個記一筆警告，所以只數訂閱者那一筆
  assert.equal(t.state.warns.filter((w) => String(w[0]).includes('訂閱者')).length, 1);
  assert.equal(t.made.huds[0].destroyed, 0);
});

test('touchHud：通知中取消訂閱：自己之後收不到，別人這一次照樣收到，每人只收到一次', async () => {
  const t = await hudEnv();
  const a = [];
  const b = [];
  let offA;
  offA = t.service.touchHud.onChange((e) => { a.push(e.present); offA(); });
  t.service.touchHud.onChange((e) => b.push(e.present));
  const detach = t.service.attach(fakeBinding().binding);
  await flush();
  detach();
  assert.deepEqual(a, [true]);
  assert.deepEqual(b, [true, false]);
});

test('touchHud：通知中被別人取消的訂閱者，這一次不再被呼叫', async () => {
  const t = await hudEnv();
  const late = [];
  let offLate;
  t.service.touchHud.onChange(() => offLate());
  offLate = t.service.touchHud.onChange((e) => late.push(e.present));
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.deepEqual(late, []);
});

test('touchHud：解除函式可以重複呼叫；onChange 傳的不是函式時回傳什麼都不做的函式', async () => {
  const t = await hudEnv();
  const got = [];
  const off = t.service.touchHud.onChange((e) => got.push(e.present));
  off();
  assert.doesNotThrow(() => off());
  for (const bad of [undefined, null, 5, 'x', {}]) {
    let noop;
    assert.doesNotThrow(() => { noop = t.service.touchHud.onChange(bad); });
    assert.equal(typeof noop, 'function');
    assert.doesNotThrow(() => noop());
  }
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.deepEqual(got, []);
});

test('touchHud：調整按鍵位置（編輯畫面）開關時 present 不變，不通知', async () => {
  const t = await hudEnv();
  t.service.attach(fakeBinding().binding);
  await flush();
  const hud = t.made.huds[0];
  hud.editLayout = (on) => { hud.editing = on; };
  assert.equal(t.service.editLayout(), true);
  assert.equal(hud.editing, true);
  assert.equal(t.service.touchHud.present, true);
  hud.editLayout(false);
  t.service.setActive(false); // 選單打開時會結束編輯
  assert.equal(t.service.touchHud.present, true);
  assert.deepEqual(t.seen, [true]);
});

test('touchHud：同一次變化每個訂閱者只收到一次，內容是 { present }', async () => {
  const t = await hudEnv();
  const events = [];
  t.service.touchHud.onChange((e) => events.push(e));
  t.service.touchHud.onChange((e) => events.push(e));
  t.service.attach(fakeBinding().binding);
  await flush();
  assert.equal(events.length, 2);
  assert.deepEqual(events.map((e) => Object.keys(e)), [['present'], ['present']]);
  assert.deepEqual(events.map((e) => e.present), [true, true]);
});
