// HUD 與鍵盤的回歸測試，在無頭 Chrome 裡跑（需要真的 DOM 與 PointerEvent）。
// node --test "docs/shared/aincrad-hud/tests/*.test.mjs"
// 找不到 Chrome 時自動略過；可用環境變數 CHROME_PATH 指定。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));   // docs/shared/aincrad-hud
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(p => p && existsSync(p));
const skip = !CHROME || typeof WebSocket === 'undefined' ? '找不到 Chrome 或 Node 沒有 WebSocket（需要 Node 22 以上）' : false;

let server, chrome, profile, ws, base, seq = 0;
const pending = new Map();
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css' };

function cdp(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}
// 在頁面裡執行一段情境（async 函式本體），回傳它的結果。
async function run(body) {
  const r = await cdp('Runtime.evaluate', { expression:`(async () => { ${PRELUDE}\n${body} })()`, awaitPromise:true, returnByValue:true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function freshPage(w = 941, h = 415) {
  await cdp('Emulation.setDeviceMetricsOverride', { width:w, height:h, deviceScaleFactor:1, mobile:false });
  await cdp('Page.navigate', { url:`${base}/tests/harness.html` });
  for (let i = 0; i < 100; i++) {
    const r = await cdp('Runtime.evaluate', { expression:'window.__ready === true', returnByValue:true });
    if (r.result?.value) return;
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('harness 沒有載入');
}

// 頁面端的小工具：建立 HUD、送合成的指標與鍵盤事件。
const PRELUDE = `
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
function mk(rule, opt = {}) {
  const log = [], resets = [];
  const bridge = H.createActionBridge({
    dispatch:e => { log.push(e.id + ':' + e.phase); return rule ? rule(e) : 'accepted'; },
    reset:r => resets.push(r),
  });
  const hud = H.createTouchHud({ bridge, storage:null, ...opt });
  return { bridge, hud, log, resets };
}
function ptr(type, x, y, id = 3, target) {
  const t = target || document.elementFromPoint(x, y) || document.body;
  t.dispatchEvent(new PointerEvent(type, { pointerId:id, clientX:x, clientY:y, bubbles:true, cancelable:true, pointerType:'touch', isPrimary:id === 3, button:0 }));
}
function key(type, code, init = {}, target = document.activeElement || document.body) {
  const e = new KeyboardEvent(type, { code, bubbles:true, cancelable:true, ...init });
  if (init.keyCode) Object.defineProperty(e, 'keyCode', { get:() => init.keyCode });
  target.dispatchEvent(e);
  return e.defaultPrevented;
}
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
`;

before(async () => {
  if (skip) return;
  server = createServer((req, res) => {
    const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!path.startsWith(ROOT) || !existsSync(path)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type':TYPES[extname(path)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(readFileSync(path));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  profile = mkdtempSync(join(tmpdir(), 'aincrad-hud-test-'));
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio:['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let buf = '';
    chrome.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    chrome.on('exit', () => rej(new Error('Chrome 啟動失敗')));
  });
  const port = new URL(wsUrl).port;
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result);
  };
  await cdp('Page.enable');
  await cdp('Emulation.setFocusEmulationEnabled', { enabled:true });   // 無頭頁面沒有視窗焦點，focus() 也要觸發 focusin
});
after(async () => {
  ws?.close();
  if (chrome) { chrome.kill(); await new Promise(r => setTimeout(r, 300)); }
  server?.close();
  if (profile) try { rmSync(profile, { recursive:true, force:true }); } catch {}
});

test('觸控預設：橫直向左上顯示地圖、選單和 HP，五位隊友在右側一欄', { skip }, async () => {
  for (const [w, h] of [[844, 390], [932, 430], [1280, 800], [390, 844]]) {
    await freshPage(w, h);
    const r = await run(`
      const { hud } = mk();
      const q = name => hud.el.querySelector(name);
      const box = node => node.getBoundingClientRect().toJSON();
      hud.setMinimap(document.createElement('div'));
      hud.setParty(Array.from({ length:5 }, (_, i) => ({ slot:i + 1, id:String(i), label:['隊友', 'Party'] })));
      const map = box(q('.th-minimap')), menu = box(q('.th-menu')), hp = box(q('.th-hp'));
      const party = [...hud.el.querySelectorAll('.th-pm')].map(box);
      const thumbs = [...hud.el.querySelectorAll('.th-attack,.th-skill,.th-jump,.th-dodge,.th-wheelbtn')].map(box);
      hud.showMinimap(false);
      const hidden = { map:q('.th-minimap').hidden, menu:box(q('.th-menu')), hp:box(q('.th-hp')) };
      hud.setParty([]);
      const noParty = hud.el.querySelectorAll('.th-pm').length;
      hud.destroy();
      return { map, menu, hp, party, thumbs, hidden, noParty };
    `);
    const label = `${w}×${h}`;
    assert.ok(r.map.left < w / 2 && r.map.right < r.menu.left, label);
    assert.ok(r.hp.top > r.map.bottom, label);
    assert.equal(r.party.length, 5, label);
    assert.ok(r.party.every((p, i) => p.left === r.party[0].left && p.left > w / 2
      && p.right <= w && p.top >= 0 && p.bottom <= h && p.width >= 48
      && (i === 0 || p.top >= r.party[i - 1].bottom)), label);
    for (const p of r.party) for (const b of r.thumbs) {
      assert.ok(p.right <= b.left || p.left >= b.right || p.bottom <= b.top || p.top >= b.bottom, label);
    }
    assert.equal(r.hidden.map, true, label);
    assert.ok(r.hidden.menu.left < r.menu.left && r.hidden.hp.top < r.hp.top, label);
    assert.equal(r.noParty, 0, label);
  }
});

test('版面 v1：舊地圖與選單保留錨點，旋轉時使用對應方向並可單獨恢復預設', { skip }, async () => {
  await freshPage(844, 390);
  const start = await run(`
    let saved = JSON.stringify({
      v:1,
      portrait:{ menu:{ dx:33, dy:9 } },
      landscape:{ menu:{ dx:100, dy:9 }, minimap:{ dx:-10, dy:6, scale:1.25 } },
    });
    const original = saved;
    const storage = { getItem:() => saved, setItem:(k, v) => { saved = v; }, removeItem:() => { saved = null; } };
    const { hud } = mk(null, { storage });
    hud.setMinimap(document.createElement('div'));
    const geometry = () => ({
      menu:mid(hud.el.querySelector('.th-menu')),
      map:mid(hud.el.querySelector('.th-minimap')),
      untouched:saved === original,
    });
    window.hudV1 = { hud, geometry };
    return geometry();
  `);
  assert.deepEqual(start, { menu:[139, 44], map:[760, 76], untouched:true });
  await cdp('Emulation.setDeviceMetricsOverride', { width:390, height:844, deviceScaleFactor:1, mobile:false });
  const portrait = await run(`await frames(2); return window.hudV1.geometry();`);
  assert.deepEqual(portrait.menu, [72, 44]);
  assert.equal(portrait.untouched, true);
  const reset = await run(`
    const { hud, geometry } = window.hudV1;
    hud.resetLayout('portrait');
    const after = geometry(), prefs = hud.layoutPrefs;
    hud.destroy();
    return { after, prefs };
  `);
  assert.ok(reset.after.menu[0] > reset.after.map[0]);
  assert.equal(reset.prefs.landscape.menu.dx, 100);
  assert.deepEqual(reset.prefs.portrait, {});
});

test('HP 和讀數：無圖沿用原版面，切換已掛入的地圖會復位並保留文字', { skip }, async () => {
  await freshPage(844, 390);
  const r = await run(`
    const { hud } = mk();
    const q = selector => hud.el.querySelector(selector);
    const position = el => { const r = el.getBoundingClientRect(); return [r.left, r.top]; };
    const geometry = () => ({ hp:position(q('.th-hp')), stats:position(q('.th-stats')), hidden:q('.th-minimap').hidden });
    hud.setHp(81, 100);
    await frames(8);
    const initial = geometry();
    hud.showMinimap(false);
    hud.setMinimap(document.createElement('div'));
    const mountedHidden = geometry();
    hud.showMinimap(true);
    const shown = geometry(), mapBottom = q('.th-minimap').getBoundingClientRect().bottom;
    hud.showMinimap(false);
    const hidden = geometry();
    hud.showMinimap(true);
    const reshown = geometry();
    hud.setMinimap(null);
    const removed = geometry();
    const text = { hp:q('.th-hp em').textContent, stats:q('.th-stats').textContent };
    const safe = hud.safeArea;
    hud.destroy();
    return { initial, mountedHidden, shown, mapBottom, hidden, reshown, removed, safe, text };
  `);
  const original = { hp:[r.safe.left + 76, r.safe.top + 10],
    stats:[r.safe.left + 76, r.safe.top + 44], hidden:true };
  for (const geometry of [r.initial, r.mountedHidden, r.hidden, r.removed]) assert.deepEqual(geometry, original);
  assert.deepEqual(r.shown, r.reshown);
  assert.equal(r.shown.hidden, false);
  assert.equal(r.shown.hp[0], r.safe.left + 14);
  assert.ok(r.shown.hp[1] > r.mapBottom);
  assert.equal(r.shown.stats[1], r.shown.hp[1] + 34);
  assert.equal(r.text.hp, '81 / 100');
  assert.match(r.text.stats, /FPS.*輸入/u);
});

test('HP 和讀數：有衝突時保留舊選單或舊小地圖的位置', { skip }, async () => {
  await freshPage(844, 390);
  const r = await run(`
    function make(landscape) {
      return mk(null, { storage:{ getItem:() => JSON.stringify({ v:1, landscape }) } }).hud;
    }
    const rect = (hud, selector) => hud.el.querySelector(selector).getBoundingClientRect().toJSON();
    const menuHud = make({ menu:{ dx:64 } });
    const menu = rect(menuHud, '.th-menu'), menuHp = rect(menuHud, '.th-hp');
    const menuPrefs = menuHud.layoutPrefs;
    menuHud.destroy();
    const mapHud = make({ minimap:{ dx:-620, dy:100 } });
    mapHud.setMinimap(document.createElement('div'));
    const map = rect(mapHud, '.th-minimap'), mapHp = rect(mapHud, '.th-hp');
    mapHud.showMinimap(false);
    const hiddenHp = rect(mapHud, '.th-hp');
    mapHud.destroy();
    return { menu, menuHp, menuPrefs, map, mapHp, hiddenHp };
  `);
  assert.equal(r.menu.left, 78);
  assert.equal(r.menuPrefs.landscape.menu.dx, 64);
  assert.ok(r.menuHp.top > r.menu.bottom);
  assert.equal(r.map.left, 114);
  assert.equal(r.map.top, 110);
  assert.ok(r.mapHp.top > r.map.bottom);
  assert.deepEqual([r.hiddenHp.left, r.hiddenHp.top], [76, 10]);
});

test('五位隊友留在右邊，移除隊伍時跳躍回位，已保存的跳躍位置照舊', { skip }, async () => {
  await freshPage(844, 390);
  const r = await run(`
    const members = Array.from({ length:5 }, (_, i) => ({ slot:i + 1, id:String(i), label:['隊友', 'Party'] }));
    const { hud } = mk();
    const jump = () => mid(hud.el.querySelector('.th-jump'));
    const initial = jump();
    hud.setParty(members);
    const shifted = jump();
    const party = [...hud.el.querySelectorAll('.th-pm')].map(node => node.getBoundingClientRect().toJSON());
    hud.setParty([]);
    const cleared = jump();
    hud.destroy();
    const legacy = mk(null, { storage:{ getItem:() => JSON.stringify({ v:1, landscape:{ jump:{ dx:4, dy:8 } } }) } }).hud;
    const savedBefore = mid(legacy.el.querySelector('.th-jump'));
    legacy.setParty(members);
    const savedAfter = mid(legacy.el.querySelector('.th-jump'));
    legacy.destroy();
    return { initial, shifted, cleared, party, savedBefore, savedAfter };
  `);
  assert.deepEqual(r.initial, r.cleared);
  assert.equal(r.initial[1], r.shifted[1]);
  assert.ok(r.initial[0] - r.shifted[0] > 30 && r.initial[0] - r.shifted[0] <= 45);
  assert.ok(r.party.every(rect => rect.left >= 844 - 90 && rect.width === 48));
  assert.deepEqual(r.savedBefore, r.savedAfter);
});

test('只改透明度保留自動版面，重掛 HUD 後仍避讓並配合地圖收合', { skip }, async () => {
  await freshPage(844, 390);
  const r = await run(`
    let saved = null;
    const storage = { getItem:() => saved, setItem:(_key, value) => { saved = value; }, removeItem:() => { saved = null; } };
    const members = Array.from({ length:5 }, (_, i) => ({ slot:i + 1, id:String(i), label:['隊友', 'Party'] }));
    const positions = hud => ({
      jump:mid(hud.el.querySelector('.th-jump')), menu:mid(hud.el.querySelector('.th-menu')),
      party:[...hud.el.querySelectorAll('.th-pm')].map(mid),
    });
    const ready = hud => {
      hud.setMinimap(document.createElement('div'));
      hud.setParty(members);
    };
    const { hud } = mk(null, { storage });
    const noParty = positions(hud);
    ready(hud);
    const defaults = positions(hud);
    hud.editLayout(true);
    const editor = hud.el.querySelector('.th-edit');
    editor.setPointerCapture = () => {};
    for (const control of ['.th-pm', '.th-jump', '.th-menu']) {
      const node = hud.el.querySelector(control), [x, y] = mid(node);
      ptr('pointerdown', x, y, 3, editor);
      ptr('pointerup', x, y, 3, editor);
      if (!node.classList.contains('th-sel')) throw Error('Cannot select ' + control);
      const input = editor.querySelector('input[data-k="opacity"]');
      input.value = '80';
      input.dispatchEvent(new Event('input', { bubbles:true }));
    }
    hud.editLayout(false);
    const styled = positions(hud), prefs = hud.layoutPrefs;
    hud.destroy();
    const restored = mk(null, { storage }).hud;
    ready(restored);
    const reloaded = positions(restored);
    restored.setParty([]);
    restored.showMinimap(false);
    const cleared = positions(restored);
    restored.showMinimap(true);
    restored.setParty(members);
    const rejoined = positions(restored);
    restored.destroy();
    return { noParty, defaults, styled, prefs, reloaded, cleared, rejoined };
  `);
  assert.deepEqual(r.styled, r.defaults);
  assert.deepEqual(r.reloaded, r.defaults);
  assert.deepEqual(r.cleared, r.noParty);
  assert.deepEqual(r.rejoined, r.defaults);
  for (const id of ['jump', 'menu', 'party']) {
    assert.deepEqual(r.prefs.landscape[id], { dx:0, dy:0, scale:1, opacity:.8, anchor:'auto' });
  }
});

test('橫向互動提示讓開技能鍵，按寶箱下緣只送互動', { skip }, async () => {
  for (const [w, h] of [[844, 390], [932, 430]]) {
    await freshPage(w, h);
    const r = await run(`
      const { hud, log } = mk();
      const box = name => hud.el.querySelector(name).getBoundingClientRect().toJSON();
      hud.setParty(Array.from({ length:3 }, (_, i) => ({ slot:i + 1, id:String(i), label:['隊友', 'Party'] })));
      hud.registerInteract({ id:'ladder', label:['爬上梯子', 'Climb'] });
      hud.registerInteract({ id:'chest', label:['打開寶箱', 'Open chest'] });
      hud.setAnchor(innerWidth / 2, innerHeight * .47);
      const chest = box('[data-target="chest"]');
      const skill = [...hud.el.querySelectorAll('.th-skill')][1].getBoundingClientRect().toJSON();
      const x = chest.right - 18, y = chest.bottom - 8;
      const hitChest = document.elementFromPoint(x, y)?.closest('button')?.dataset.target;
      ptr('pointerdown', x, y);
      ptr('pointerup', x, y);
      hud.destroy();
      return { chest, skill, hitChest, log };
    `);
    assert.ok(r.chest.right <= r.skill.left || r.chest.bottom <= r.skill.top);
    assert.equal(r.hitChest, 'chest');
    assert.ok(r.log.includes('world.interact:fire'));
    assert.ok(!r.log.includes('combat.burst:fire'));
  }
});

// ---------- 2. 放開座標再核對一次 ----------
test('互動鍵：按下後直接在 (1,1) 放開、中間沒有 pointermove，不送 world.interact', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const { hud, log } = mk();
    hud.registerInteract({ id:'ladder', label:['攀爬','Climb'], icon:'up' });
    hud.setAnchor(300, 200);
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-interact button'));
    ptr('pointerdown', x, y);
    ptr('pointerup', 1, 1, 3, window);
    const out = log.slice();
    // 對照：在按鈕內放開仍正常送出一次
    ptr('pointerdown', x, y, 4); ptr('pointerup', x, y, 4, window);
    return { out, ok:log.filter(s => s.startsWith('world.interact')) };`);
  assert.deepEqual(r.out, []);
  assert.deepEqual(r.ok, ['world.interact:fire']);
});

test('互動鍵：手指不動、提示跟著角色移走後放開，不送 world.interact', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const { hud, log } = mk();
    hud.registerInteract({ id:'chest', label:['開啟','Open'], icon:'up' });
    hud.setAnchor(300, 200);
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-interact button'));
    ptr('pointerdown', x, y);
    hud.setAnchor(300, 330);             // 角色往下走，提示跟著移開
    await frames(2);
    ptr('pointerup', x, y, 3, window);
    return log;`);
  assert.deepEqual(r, []);
});

test('互動鍵：滑出再滑回仍作廢', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const { hud, log } = mk();
    hud.registerInteract({ id:'door', label:['開門','Open'], icon:'up' });
    hud.setAnchor(300, 200);
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-interact button'));
    ptr('pointerdown', x, y);
    ptr('pointermove', x + 200, y, 3, window);
    ptr('pointermove', x, y, 3, window);
    ptr('pointerup', x, y, 3, window);
    return log;`);
  assert.deepEqual(r, []);
});

test('閃避鍵：在外面放開等同滑出（A 方案不送 tap）', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const { hud, bridge, log } = mk();
    bridge.setScheme('a');
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-dodge'));
    ptr('pointerdown', x, y);
    ptr('pointerup', 1, 1, 3, window);
    return log;`);
  assert.deepEqual(r, []);
});

// ---------- 3. ui.wheel:start 沒被受理 ----------
for (const result of ['rejected', 'unsupported']) {
  test(`輪盤：ui.wheel:start 回 ${result} 時不展開、不送選到的動作`, { skip }, async () => {
    await freshPage();
    const r = await run(`
      const { hud, log } = mk(e => e.id === 'ui.wheel' ? '${result}' : 'accepted');
      hud.setWheel([{ dir:'up', id:'world.special', label:['特殊','Special'] }]);
      await frames(2);
      const [x, y] = mid(document.querySelector('.th-wheelbtn'));
      ptr('pointerdown', x, y);
      const open = document.querySelector('.th-wheel').classList.contains('open');
      ptr('pointermove', x, y - 80, 3, window);
      ptr('pointerup', x, y - 80, 3, window);
      return { open, log };`);
    assert.equal(r.open, false);
    assert.deepEqual(r.log, ['ui.wheel:start']);
  });
}

test('輪盤：受理時往上滑放開，world.special 只觸發一次', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const { hud, log } = mk();
    hud.setWheel([{ dir:'up', id:'world.special', label:['特殊','Special'] }]);
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-wheelbtn'));
    ptr('pointerdown', x, y);
    const open = document.querySelector('.th-wheel').classList.contains('open');
    ptr('pointermove', x, y - 80, 3, window);
    ptr('pointerup', x, y - 80, 3, window);
    ptr('pointerup', x, y - 80, 3, window);   // 重複的放開不再觸發
    return { open, log };`);
  assert.equal(r.open, true);
  assert.deepEqual(r.log, ['ui.wheel:start', 'ui.wheel:stop', 'world.special:fire']);
});

test('輪盤：上滑後直接在中心放開（中間沒有回中心的 pointermove）＝取消，只送一次 stop、不送 fire', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const { hud, bridge, log } = mk();
    const stops = [];
    bridge.onDispatch(e => { if (e.id === 'ui.wheel' && e.phase === 'stop') stops.push({ dir:e.dir, select:e.select }); });
    hud.setWheel([{ dir:'up', id:'world.special', label:['特殊','Special'] }]);
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-wheelbtn'));
    ptr('pointerdown', x, y);
    ptr('pointermove', x, y - 80, 3, window);
    const sel = document.querySelector('.th-wheel button.sel')?.dataset.dir ?? null;
    ptr('pointerup', x, y, 3, window);
    const open = document.querySelector('.th-wheel').classList.contains('open');
    return { sel, open, log, stops };`);
  assert.equal(r.sel, 'up');                 // 移動中確實選到上方
  assert.equal(r.open, false);
  assert.deepEqual(r.log, ['ui.wheel:start', 'ui.wheel:stop']);
  assert.deepEqual(r.stops, [{ dir:null, select:null }]);
});

// ---------- 4. destroy() ----------
test('按住跳躍時銷毀：放開持有、不再送 stop；重建的新實例正常運作、舊實例不再收事件', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const log = [], resets = [];
    const bridge = H.createActionBridge({ dispatch:e => { log.push(e.id + ':' + e.phase); return 'accepted'; }, reset:r => resets.push(r) });
    const seen = [];
    bridge.onDispatch(e => seen.push(e.type || e.id));
    let hud = H.createTouchHud({ bridge, storage:null });
    await frames(2);
    const [x, y] = mid(document.querySelector('.th-jump'));
    ptr('pointerdown', x, y, 3);
    const heldBefore = bridge.holds(3);
    hud.destroy();
    const heldAfter = bridge.holds(3);
    const afterDestroy = log.length;
    ptr('pointerup', x, y, 3, window);          // 舊實例已卸載：同一個 pointerId 放開不送任何事件
    ptr('pointermove', x + 50, y, 3, window);
    await frames(3); await sleep(30);
    const leaked = log.slice(afterDestroy);
    const ticksBefore = seen.filter(t => t === 'tick').length;
    hud.destroy();                               // 可重複呼叫
    // 重建：新實例照常運作，舊實例沒有殘留監聽
    hud = H.createTouchHud({ bridge, storage:null });
    await frames(2);
    const [x2, y2] = mid(document.querySelector('.th-jump'));
    ptr('pointerdown', x2, y2, 5); ptr('pointerup', x2, y2, 5, window);
    const roots = document.querySelectorAll('.th-root').length;
    hud.destroy();
    return { heldBefore, heldAfter, resets, leaked, again:log.slice(afterDestroy), roots };`);
  assert.equal(r.heldBefore, true);
  assert.equal(r.heldAfter, false);
  assert.deepEqual(r.resets, ['destroy']);
  assert.deepEqual(r.leaked, []);
  assert.deepEqual(r.again, ['move.jump:start', 'move.jump:stop']);   // 只來自新實例，各一次
  assert.equal(r.roots, 1);
});

test('銷毀後不再送 tick（排程與 onDispatch 訂閱都已解除）', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const log = [];
    const bridge = H.createActionBridge({ dispatch:e => { log.push(e.id); return 'accepted'; }, reset() {} });
    const sent = [];
    const orig = bridge.send; bridge.send = m => { sent.push(m.type); return orig(m); };
    const hud = H.createTouchHud({ bridge, storage:null });
    await frames(3);
    const ticking = sent.includes('tick');
    hud.destroy();
    sent.length = 0;
    await frames(5); await sleep(50);
    return { ticking, after:sent };`);
  assert.equal(r.ticking, true);
  assert.deepEqual(r.after, []);
});

// ---------- 1. 鍵盤焦點規則 ----------
const KB = `
  const log = [];
  const bridge = H.createActionBridge({ dispatch:e => { log.push(e.id + ':' + e.phase); return 'accepted'; }, reset() {} });
  let enabled = true;
  const unbind = H.bindKeyboard(bridge, { getInteractTarget:() => 'door', isEnabled:() => enabled });
`;
test('鍵盤：Ctrl／Meta／Alt 組合鍵不攔截、不送動作（Ctrl+F 留給瀏覽器）', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    const prevented = [key('keydown', 'KeyF', { ctrlKey:true }), key('keydown', 'KeyW', { metaKey:true }), key('keydown', 'Space', { altKey:true })];
    key('keyup', 'KeyF'); key('keyup', 'KeyW'); key('keyup', 'Space');
    return { prevented, log };`);
  assert.deepEqual(r.prevented, [false, false, false]);
  assert.deepEqual(r.log, []);
});

test('鍵盤：按著 W 時按 Ctrl+F、Alt+鍵、Meta+鍵，W 不會被放開，組合鍵不攔截、不送動作', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    key('keydown', 'KeyW', {}, document.body);
    const prevented = [
      key('keydown', 'KeyF', { ctrlKey:true }), key('keydown', 'Digit1', { altKey:true }),
      key('keydown', 'KeyD', { altKey:true }), key('keydown', 'KeyR', { metaKey:true }),
    ];
    ['KeyF', 'Digit1', 'KeyD', 'KeyR'].forEach(c => key('keyup', c));
    const moving = bridge.activeMoves();
    key('keyup', 'KeyW', {}, document.body);
    return { prevented, moving, log };`);
  assert.deepEqual(r.prevented, [false, false, false, false]);
  assert.deepEqual(r.moving, ['move.forward']);
  assert.deepEqual(r.log, ['move.forward:start', 'move.forward:stop']);   // 沒有 world.interact，W 放開時才停
});

test('鍵盤：輸入法組字中（isComposing、keyCode 229）不移動', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    const a = key('keydown', 'KeyW', { isComposing:true });
    const b = key('keydown', 'KeyW', { keyCode:229 });
    key('keyup', 'KeyW');
    return { prevented:[a, b], log };`);
  assert.deepEqual(r.prevented, [false, false]);
  assert.deepEqual(r.log, []);
});

test('鍵盤：焦點在文字輸入類（input、textarea、select、slider、contenteditable）時不處理遊戲鍵', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    document.body.insertAdjacentHTML('beforeend',
      '<input id="i"><textarea id="t"></textarea><select id="s"><option>1</option></select>' +
      '<div id="r" role="slider" tabindex="0"></div><div id="c" contenteditable="true">x</div>');
    const res = {};
    for (const id of ['i', 't', 's', 'r', 'c']) {
      const el = document.getElementById(id);
      el.focus();
      res[id] = [key('keydown', 'KeyW', {}, el), key('keydown', 'Space', {}, el), key('keydown', 'Escape', {}, el)];
      key('keyup', 'KeyW', {}, el); key('keyup', 'Space', {}, el); key('keyup', 'Escape', {}, el);
    }
    return { res, log };`);
  for (const v of Object.values(r.res)) assert.deepEqual(v, [false, false, false]);
  assert.deepEqual(r.log, []);   // 連全域選單鍵 Esc 也不送
});

test('鍵盤：焦點在非模態按鈕類（button、連結、role=button／tab）時移動不停，W 照常送', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    document.body.insertAdjacentHTML('beforeend',
      '<button id="b">b</button><a id="a" href="#">a</a><div id="rb" role="button" tabindex="0"></div><div id="rt" role="tab" tabindex="0"></div>');
    key('keydown', 'KeyW', {}, document.body);
    const res = {};
    for (const id of ['b', 'a', 'rb', 'rt']) {
      const el = document.getElementById(id);
      el.focus();
      res[id] = bridge.activeMoves();
    }
    key('keyup', 'KeyW', {}, document.activeElement);
    document.getElementById('b').focus();
    const pressed = key('keydown', 'KeyD', {}, document.activeElement);
    const moving = bridge.activeMoves();
    key('keyup', 'KeyD', {}, document.activeElement);
    return { res, pressed, moving, log };`);
  for (const v of Object.values(r.res)) assert.deepEqual(v, ['move.forward']);
  assert.equal(r.pressed, true);
  assert.deepEqual(r.moving, ['move.right']);
  assert.deepEqual(r.log, ['move.forward:start', 'move.forward:stop', 'move.right:start', 'move.right:stop']);
});

test('鍵盤：焦點在按鈕上時 Space、Enter、Tab 留給按鈕（不送 move.jump／world.interact、不 preventDefault）', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    document.body.insertAdjacentHTML('beforeend', '<button id="b">b</button>');
    const b = document.getElementById('b');
    b.focus();
    key('keydown', 'KeyW', {}, b);
    const prevented = ['Space', 'Enter', 'Tab'].map(c => key('keydown', c, {}, b));
    ['Space', 'Enter', 'Tab'].forEach(c => key('keyup', c, {}, b));
    const moving = bridge.activeMoves();
    key('keyup', 'KeyW', {}, b);
    return { prevented, moving, log };`);
  assert.deepEqual(r.prevented, [false, false, false]);
  assert.deepEqual(r.moving, ['move.forward']);
  assert.deepEqual(r.log, ['move.forward:start', 'move.forward:stop']);
});

test('鍵盤：停用時（模態面板）Space 不送 move.jump，全域選單鍵 Esc 也不送', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    enabled = false;
    const sp = key('keydown', 'Space'); key('keyup', 'Space');
    const esc = key('keydown', 'Escape'); key('keyup', 'Escape');
    enabled = true;
    key('keydown', 'Escape'); key('keyup', 'Escape');
    return { sp, esc, log };`);
  assert.equal(r.sp, false);
  assert.equal(r.esc, false);
  assert.deepEqual(r.log, ['ui.back:fire']);   // 只有啟用時那一次
});

test('鍵盤：HUD 編輯模式時 Space 不送 move.jump；Esc＝完成編輯，不送 ui.back', { skip }, async () => {
  await freshPage();
  const r = await run(`
    const log = [];
    const bridge = H.createActionBridge({ dispatch:e => { log.push(e.id + ':' + e.phase); return 'accepted'; }, reset() {} });
    const hud = H.createTouchHud({ bridge, storage:null });
    H.bindKeyboard(bridge, { isEnabled:() => !hud.editing });
    hud.editLayout(true);
    key('keydown', 'Space', {}, document.body); key('keyup', 'Space', {}, document.body);
    const during = log.slice();
    key('keydown', 'Escape', {}, document.body); key('keyup', 'Escape', {}, document.body);
    const stillEditing = hud.editing;
    const afterEsc = log.slice();
    key('keydown', 'Space', {}, document.body); key('keyup', 'Space', {}, document.body);
    return { during, stillEditing, afterEsc, after:log.slice(afterEsc.length) };`);
  assert.deepEqual(r.during, []);
  assert.equal(r.stillEditing, false);
  assert.deepEqual(r.afterEsc, []);
  assert.deepEqual(r.after, ['move.jump:start', 'move.jump:stop']);
});

test('鍵盤：按著 W 時焦點移到控制項，放開所有來源，不會卡鍵', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    document.body.insertAdjacentHTML('beforeend', '<input id="i">');
    key('keydown', 'KeyW', {}, document.body);
    const moving = bridge.activeMoves();
    document.getElementById('i').focus();
    const after = bridge.activeMoves();
    key('keyup', 'KeyW', {}, document.getElementById('i'));
    return { moving, after, log };`);
  assert.deepEqual(r.moving, ['move.forward']);
  assert.deepEqual(r.after, []);
  assert.deepEqual(r.log, ['move.forward:start', 'move.forward:stop']);
});

test('鍵盤：按著時停用，下一個按鍵事件放開先前的來源', { skip }, async () => {
  await freshPage();
  const r = await run(KB + `
    key('keydown', 'KeyW', {}, document.body);
    enabled = false;
    key('keydown', 'KeyD', {}, document.body);
    return { moves:bridge.activeMoves(), log };`);
  assert.deepEqual(r.moves, []);
  assert.deepEqual(r.log, ['move.forward:start', 'move.forward:stop']);
});

// ---------- 停用時取消鍵盤持有的閃避來源（A 方案，停用後不再按其他鍵） ----------
const SPRINT = `
  const log = [];
  const bridge = H.createActionBridge({ dispatch:e => { log.push(e.id + ':' + e.phase); return 'accepted'; }, reset() {} }, { scheme:'a' });
  const hud = H.createTouchHud({ bridge, storage:null });
  let enabled = true;
  const kb = H.bindKeyboard(bridge, { isEnabled:() => enabled });
  await frames(2);
  const sprints = () => log.filter(s => s.startsWith('move.sprint'));
`;
test('鍵盤：按住 Shift 後停用、180 ms 內放開，不送 tap', { skip }, async () => {
  await freshPage();
  const r = await run(SPRINT + `
    key('keydown', 'ShiftLeft', {}, document.body);
    enabled = false;
    key('keyup', 'ShiftLeft', {}, document.body);       // 立刻放開：還沒經過任何一幀
    const quick = sprints();
    enabled = true;
    key('keydown', 'ShiftLeft', {}, document.body);
    enabled = false;
    await sleep(60);                                     // 停用後經過幾幀，仍在 180 ms 內放開
    key('keyup', 'ShiftLeft', {}, document.body);
    return { quick, all:sprints() };`);
  assert.deepEqual(r.quick, []);
  assert.deepEqual(r.all, []);
});

test('鍵盤：按住 Shift 後停用並繼續按住 320 ms，不送 hold，放開也不補 tap', { skip }, async () => {
  await freshPage();
  const r = await run(SPRINT + `
    key('keydown', 'ShiftLeft', {}, document.body);
    enabled = false;
    await sleep(320);
    const held = sprints();
    key('keyup', 'ShiftLeft', {}, document.body);
    await frames(2);
    return { held, all:sprints() };`);
  assert.deepEqual(r.held, []);
  assert.deepEqual(r.all, []);
});

test('鍵盤：停用只取消鍵盤來源，同時按著的觸控閃避鍵保留', { skip }, async () => {
  await freshPage();
  const r = await run(SPRINT + `
    const [x, y] = mid(document.querySelector('.th-dodge'));
    ptr('pointerdown', x, y);
    key('keydown', 'ShiftLeft', {}, document.body);
    enabled = false;
    await sleep(320);
    const touchHeld = bridge.holds(3);
    const mid1 = sprints();
    key('keyup', 'ShiftLeft', {}, document.body);
    ptr('pointerup', x, y, 3, window);
    return { touchHeld, mid1, all:sprints() };`);
  assert.equal(r.touchHeld, true);
  assert.deepEqual(r.mid1, ['move.sprint:hold']);     // 觸控來源照常長按
  assert.deepEqual(r.all, ['move.sprint:hold', 'move.sprint:stop']);
});

test('鍵盤：模態面板開啟時呼叫 release()，立刻取消，之後放開不送 tap／hold', { skip }, async () => {
  await freshPage();
  const r = await run(SPRINT + `
    key('keydown', 'ShiftLeft', {}, document.body);
    key('keydown', 'KeyW', {}, document.body);
    enabled = false; kb.release();
    const moves = bridge.activeMoves();
    await sleep(250);
    key('keyup', 'ShiftLeft', {}, document.body); key('keyup', 'KeyW', {}, document.body);
    return { moves, log };`);
  assert.deepEqual(r.moves, []);
  assert.deepEqual(r.log, ['move.forward:start', 'move.forward:stop']);
});

// ---------- 5. 搖桿自訂位置與左／右半邊分流 ----------
for (const [label, storageExpr] of [
  ['預設版面（未移動搖桿）', 'null'],
  ['只改搖桿大小與透明度但未改位置', `{ getItem:() => JSON.stringify({ v:1, landscape:{ stick:{ dx:0, dy:0, scale:1.2, opacity:.7 } }, portrait:{} }), setItem() {}, removeItem() {} }`],
]) {
  test(`搖桿（${label}）：左半邊任意處按下推動送移動，右半邊空白處滑動送轉鏡頭`, { skip }, async () => {
    await freshPage(856, 393);
    const r = await run(`
      const { hud, log } = mk(null, { storage:${storageExpr} });
      await frames(2);
      const zone = hud.el.querySelector('.th-zone');
      ptr('pointerdown', 200, 200, 3, zone);
      ptr('pointermove', 260, 200, 3, window);
      ptr('pointerup', 260, 200, 3, window);
      const leftLog = log.slice();
      log.length = 0;
      ptr('pointerdown', 520, 200, 4, zone);
      ptr('pointermove', 580, 200, 4, window);
      ptr('pointerup', 580, 200, 4, window);
      const rightLog = log.slice();
      hud.destroy();
      return { leftLog, rightLog };
    `);
    assert.ok(r.leftLog.includes('move.right:start'));
    assert.ok(!r.leftLog.includes('camera.look:fire'));
    assert.ok(r.rightLog.includes('camera.look:fire'));
    assert.ok(!r.rightLog.some(s => s.startsWith('move.')));
  });
}

test('搖桿移到右半邊後，未按搖桿時在左半邊滑動送轉鏡頭，不把搖桿吸回左邊也不送移動', { skip }, async () => {
  await freshPage(856, 393);
  const r = await run(`
    const storage = { getItem:() => JSON.stringify({ v:1, landscape:{ stick:{ dx:443, dy:-6, scale:1, opacity:1 } }, portrait:{} }), setItem() {}, removeItem() {} };
    const { hud, log } = mk(null, { storage });
    await frames(2);
    const zone = hud.el.querySelector('.th-zone');
    const stick = hud.el.querySelector('.th-stick');
    const before = mid(stick);
    ptr('pointerdown', 200, 200, 3, zone);
    ptr('pointermove', 260, 200, 3, window);
    const during = mid(stick);
    ptr('pointerup', 260, 200, 3, window);
    hud.destroy();
    return { before, during, log };
  `);
  assert.ok(r.before[0] >= 856 / 2);
  assert.deepEqual(r.during, r.before);
  assert.ok(r.log.includes('camera.look:fire'));
  assert.ok(!r.log.some(s => s.startsWith('move.')));
});

test('搖桿移到右半邊後，雙指操作先落左指轉鏡頭、後落右指推搖桿，兩指不對調', { skip }, async () => {
  await freshPage(856, 393);
  const r = await run(`
    const storage = { getItem:() => JSON.stringify({ v:1, landscape:{ stick:{ dx:443, dy:-6, scale:1, opacity:1 } }, portrait:{} }), setItem() {}, removeItem() {} };
    const { hud, log } = mk(null, { storage });
    await frames(2);
    const zone = hud.el.querySelector('.th-zone');
    const [sx, sy] = mid(hud.el.querySelector('.th-stick'));
    ptr('pointerdown', 200, 200, 3, zone);
    ptr('pointerdown', sx, sy, 4, zone);
    ptr('pointermove', sx, sy - 65, 4, window);
    const afterStick = log.slice();
    ptr('pointermove', 260, 200, 3, window);
    const afterLook = log.slice(afterStick.length);
    ptr('pointerup', sx, sy - 65, 4, window);
    ptr('pointerup', 260, 200, 3, window);
    hud.destroy();
    return { sx, afterStick, afterLook };
  `);
  assert.ok(r.sx >= 856 / 2);
  assert.ok(r.afterStick.includes('move.forward:start'));
  assert.ok(!r.afterStick.includes('camera.look:fire'));
  assert.ok(r.afterLook.includes('camera.look:fire'));
});

test('搖桿貼近右緣時，單純點在圓圈右半側尚未推動，按下當下不誤送 move.right', { skip }, async () => {
  await freshPage(856, 393);
  const r = await run(`
    const storage = { getItem:() => JSON.stringify({ v:1, landscape:{ stick:{ dx:900, dy:-6, scale:1, opacity:1 } }, portrait:{} }), setItem() {}, removeItem() {} };
    const { hud, log } = mk(null, { storage });
    await frames(2);
    const zone = hud.el.querySelector('.th-zone');
    const [sx, sy] = mid(hud.el.querySelector('.th-stick'));
    ptr('pointerdown', 830, sy, 3, zone);
    const onDown = log.slice();
    ptr('pointermove', 780, sy, 3, window);
    const afterPush = log.slice();
    ptr('pointerup', 780, sy, 3, window);
    hud.destroy();
    return { sx, onDown, afterPush };
  `);
  assert.equal(Math.round(r.sx), 798);
  assert.deepEqual(r.onDown, []);
  assert.ok(r.afterPush.includes('move.left:start'));
});
