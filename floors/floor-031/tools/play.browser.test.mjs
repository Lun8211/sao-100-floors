// node floors/floor-031/tools/play.browser.test.mjs : plays the start of Floor 31 in a real browser, as a player does
// 在真的瀏覽器裡玩第 31 層的開頭：轉移門 → 林默 → 試劍會 → 旅店 → 晚上的訪客。不需安裝套件，用電腦上的 Edge 或 Chrome。
//
// Real: the page, the clicks and the keys (W, Shift, F, J, T). Helped: the way is worked out from the walking map, and the
// camera is turned by script instead of by dragging. In the trial the script reads what the opponent does and answers with real keys and
// clicks, faster than a person. No teleport, no healing. It says nothing about balance, looks or speed.
// Needs Node 22+, Edge or Chrome (or CHROME_PATH), and the internet: the page loads three.js from a CDN.
// The browser's folder is kept between runs, so its graphics code is ready: about half a minute instead of more than one.
// FRESH=1 starts like a first visit. SHOTS=<folder> keeps a picture of every step. One run at a time.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const browserPath = [
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
].find((file) => file && existsSync(file));
if (!browserPath || typeof WebSocket === 'undefined') {
  console.log('SKIPPED, nothing was tested 已略過，沒有測試任何東西: needs Edge or Chrome (CHROME_PATH) and Node 22+');
  process.exit(0);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const site = createServer((request, response) => {
  const file = path.normalize(path.join(root, 'docs', decodeURIComponent(new URL(request.url, 'http://x').pathname)));
  if (!file.startsWith(path.join(root, 'docs')) || !existsSync(file) || !statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  response.end(readFileSync(file));
});
await new Promise((done) => site.listen(0, '127.0.0.1', done));

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// Changed with the trial that is really fought: the journal no longer hands out its result, so the old clicks on [data-action=trial-*] had nothing left to test.
const profile = path.join(tmpdir(), 'sao-floor31-play-test');   // holds only this test's browser; saved games never carry over, the port differs every time
if (process.env.FRESH) rmSync(profile, { recursive: true, force: true });
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=960,540', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let socket; let count = 0; const waiting = new Map(); const faults = [];

function send(method, params = {}) {
  const id = ++count;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((done, fail) => waiting.set(id, { done, fail }));
}
async function page(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}
async function until(expression, what, seconds = 10) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end && !faults.length; await wait(60)) if (await page(expression)) return;
  if (faults.length) throw new Error(`errors on the page while waiting for: ${what}\n${faults.join('\n')}`);
  throw new Error(`waited ${seconds} s for: ${what}`);
}
const KEYS = { KeyW: ['w', 87], KeyS: ['s', 83], KeyF: ['f', 70], KeyJ: ['j', 74], Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51], ShiftLeft: ['Shift', 16], Escape: ['Escape', 27], ArrowRight: ['ArrowRight', 39], KeyT: ['t', 84] };
const key = (type, code) => send('Input.dispatchKeyEvent', { type, code, key: KEYS[code][0], windowsVirtualKeyCode: KEYS[code][1] });
async function press(code) { await key('keyDown', code); await wait(60); await key('keyUp', code); }
// A click with the mouse in the middle of the element. Fails when something else lies on top of it.
async function click(selector) {
  const find = `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); return e === top || e.contains(top) ? { x, y } : null; })()`;
  await until(find, `a free ${selector} to click (missing, or something lies on top)`, 5);
  const spot = await page(find);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...spot, button: 'left', clickCount: 1 });
}
const game = (call) => page(`window.__FLOOR31_GAME__.${call}`);
const prompt = `(() => { const e = document.getElementById('use-prompt'); return e.checkVisibility() ? e.textContent : ''; })()`;

// Runs in the page: a way over the walking map from the player to (x, z), then the camera looks along it while W is held.
const ROUTE = `(x, z, reach) => {
  const g = window.__FLOOR31_GAME__; const { ground: now, camera } = g.debug; const ground = now(); const S = .25; const from = g.getPosition();
  const id = (p) => Math.round((p.x - from.x) / S) + ',' + Math.round((p.z - from.z) / S);
  const came = new Map([[id(from), null]]); let line = [{ x: from.x, y: from.y, z: from.z }]; let last = null;
  while (line.length && !last) { const next = [];
    for (const p of line) { if (Math.hypot(p.x - x, p.z - z) < reach * .6) { last = p; break; }
      for (const [a, b] of [[S, 0], [-S, 0], [0, S], [0, -S]]) { const to = { x: p.x, y: p.y, z: p.z }; ground.move(to, a, b);
        if (Math.hypot(to.x - p.x - a, to.z - p.z - b) > .05 || came.has(id(to))) continue; came.set(id(to), p); next.push(to); } }
    line = next; if (came.size > 600000) break; }
  if (!last) return false;
  const way = []; for (let p = last; p; p = came.get(id(p))) way.unshift(p);
  let at = 0; clearInterval(window.__steer);
  window.__steer = setInterval(() => { const p = g.getPosition();
    for (let i = at; i < Math.min(way.length, at + 16); i++) if (Math.hypot(way[i].x - p.x, way[i].z - p.z) < .7) at = i + 1;
    const to = way[Math.min(at, way.length - 1)]; camera.yaw = Math.atan2(p.x - to.x, p.z - to.z); }, 16);
  return true; }`;
async function walkTo({ x, z }, what, { run = true, seconds = 40, reach = 1.4 } = {}) {
  assert.ok(await page(`(${ROUTE})(${x}, ${z}, ${reach})`), `no way on foot to ${what}`);
  if (run) await key('keyDown', 'ShiftLeft');
  await key('keyDown', 'KeyW');
  try { await until(`(() => { const p = window.__FLOOR31_GAME__.getPosition(); return Math.hypot(p.x - ${x}, p.z - ${z}) < ${reach}; })()`, `walking to ${what}`, seconds); }
  finally { await key('keyUp', 'KeyW'); if (run) await key('keyUp', 'ShiftLeft'); await page('clearInterval(window.__steer)'); }
}

const watch = setTimeout(() => { console.error(`NOT OK: no end after 5 minutes, ${steps} steps played`); browser.kill(); process.exit(1); }, 300000);
let steps = 0;
async function step(name, act) {
  const start = Date.now(); await act(); steps++;
  if (process.env.SHOTS) writeFileSync(path.join(process.env.SHOTS, `play-${steps}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  assert.deepEqual(faults, [], `errors on the page during: ${name}`);
  console.log(`  ok - ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
}

try {
  const address = await new Promise((done, fail) => {
    let text = '';
    browser.stderr.on('data', (data) => { text += data; const found = text.match(/DevTools listening on (ws:\/\/\S+)/); if (found) done(found[1]); });
    browser.on('error', fail); browser.on('exit', () => fail(new Error(`the browser did not start\n${text}`)));
  });
  const tab = (await (await fetch(`http://127.0.0.1:${new URL(address).port}/json/list`)).json()).find((one) => one.type === 'page');
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  const asked = new Map();
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data);
    if (id) { const one = waiting.get(id); waiting.delete(id); if (error) one.fail(new Error(error.message)); else one.done(result); return; }
    if (method === 'Runtime.exceptionThrown') faults.push(`error: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') faults.push(`console: ${params.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (method === 'Network.requestWillBeSent') asked.set(params.requestId, params.request.url);
    if (method === 'Network.responseReceived' && params.response.status >= 400 && !params.response.url.endsWith('/favicon.ico')) faults.push(`${params.response.status} ${params.response.url}`);
    if (method === 'Network.loadingFailed' && !params.canceled) faults.push(`not loaded: ${asked.get(params.requestId)} ${params.errorText}`);
  };
  for (const domain of ['Page', 'Runtime', 'Network']) await send(`${domain}.enable`);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${site.address().port}/demos/floor-031/index.html` });

  await step('LINK START puts the player at the teleport gate 從轉移門開始', async () => {
    await until('!!window.__FLOOR31_VIEWER__ && document.readyState === "complete"', 'the page', 90);
    await page('window.__FLOOR31_VIEWER__.ready.then(() => true)');
    await click('#link-start');
    await until(`!!document.querySelector('.sao-ls-skip')`, 'the login screen');
    await click('.sao-ls-skip');
    await until('!!window.__FLOOR31_GAME__ && !document.querySelector(".sao-ls-overlay")', 'the game', 90);
    const at = await game('getPosition()');
    assert.ok(Math.hypot(at.x, at.z - 41) < 9 && at.room === null, JSON.stringify(at));
    assert.ok(await page(`document.getElementById('load-error').hidden`), 'an error message is shown');
  });
  await step('the opening film can be skipped 開場影片可以略過', async () => {
    await until(`!document.getElementById('film').hidden`, 'the film'); await click('#film button');
    await until(`document.getElementById('film').hidden && document.getElementById('notice').classList.contains('visible')`, 'the notice after the film');
    assert.deepEqual(await page(`(() => { const v = window.__FLOOR31_VIEWER__; return [v.getStoryTime(), v.getSky().lighting.night, v.getClock().following]; })()`), ['morning', 0, true], 'the player comes in the morning, and the tower clock is left alone');
  });
  await step('no trial before one has met Lin Mo 沒見過林默，不能選結果', async () => {
    await press('KeyJ'); await until(`!!document.querySelector('dialog[open] [data-action="film"]')`, 'the journal');
    assert.equal(await page(`document.querySelectorAll('[data-action^="trial-"]').length`), 0, 'the journal must not hand out the result');
    const { outcome, morality } = await game('getState()'); assert.deepEqual([outcome, morality], [null, 0]);
    await press('Escape'); await until(`!document.querySelector('dialog[open]')`, 'the journal to close');
  });
  await step('Lin Mo speaks to the player at the gate and leads the way 林默上前搭話並帶路', async () => {
    const guide = 'window.__FLOOR31_GAME__.debug.guide.me';
    const meet = await page(`({ x: ${guide}.x, z: ${guide}.z })`); await walkTo(meet, 'Lin Mo', { reach: 2.2 });
    await until(`['talk', 'ask'].includes(${guide}.mode)`, 'Lin Mo to speak', 25);
    await until(`[...document.querySelectorAll('.visible')].some((e) => e.textContent.startsWith('林默：'))`, 'his words on the screen');
    for (let i = 0; i < 12 && ['talk', 'ask'].includes(await page(`${guide}.mode`)); i++) { await until(`${prompt}.startsWith('F')`, 'the prompt to go on'); await press('KeyF'); await wait(300); }
    assert.equal(await page(`${guide}.mode`), 'lead');
  });
  await step('he stops and the camera shows the inn 林默停下來介紹旅宿，鏡頭帶到旅宿', async () => {
    await walkTo({ x: 4.6, z: 28.5 }, 'the place where he stops', { reach: 1.6 });
    await until('window.__FLOOR31_GAME__.debug.hero() > 1', 'the shot of the inn', 20);
    assert.ok(await page(`!document.getElementById('film').hidden && document.querySelector('#film p').textContent.includes('灰石旅宿')`), 'his words are not on the screen');
    await press('KeyF'); await until(`window.__FLOOR31_GAME__.debug.hero() === null && document.getElementById('film').hidden`, 'F to end the shot'); assert.equal(await page('window.__FLOOR31_GAME__.debug.guide.me.mode'), 'lead');
  });
  await step('the player runs to Lin Mo in the arena and talks 跑到演武場與林默交談', async () => {
    const { LIN_MO } = await page(`import('./world-engine.js').then(({ LIN_MO }) => ({ LIN_MO }))`);
    await walkTo(LIN_MO, 'Lin Mo', { reach: 2, run: false, seconds: 60 });
    await until(`window.__FLOOR31_GAME__.debug.guide.me.mode === 'host'`, 'Lin Mo to arrive', 40);
    if (!(await game('getState()')).linmoSeen) { await until(`${prompt}.includes('林默')`, 'the prompt to talk to Lin Mo'); await press('KeyF'); }
    await until(`${prompt}.includes('四強賽')`, 'the prompt to start the trial');   // 2026-12-29: the trial has two bouts now, a semi-final and a final (quests/tournament.js), so the prompt names the bout
  });
  // One bout, from the list of the last eight to its end. The list stands before each since 2026-12-29.
  const bout = async (name) => {
    await until(`!document.getElementById('list').hidden && document.querySelector('#list h2').textContent.includes('${name}')`, 'the list of the last eight'); await wait(150);
    await press('KeyF'); await until('!!window.__FLOOR31_GAME__.debug.duel()', 'the duel', 20);
    await press('KeyF'); await wait(3300); await press('KeyF');   // F again and again must not throw sand
    const see = () => page(`(() => { const d = window.__FLOOR31_GAME__.debug.duel(); const turn = d && window.__FLOOR31_GAME__.debug.camera.yaw - Math.atan2(d.me.x - d.foe.x, d.me.z - d.foe.z); return d && { mode: d.foe.mode, attack: d.foe.attack, struck: d.foe.struck, left: d.foe.left, far: Math.hypot(d.foe.x - d.me.x, d.foe.z - d.me.z), over: d.result, dirty: d.dirty, aside: Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) }; })()`);
    const mouse = async (button) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 300, y: 300, button, clickCount: 1 }); };
    let walking = null; const walk = async (way) => { if (way === walking) return; if (walking) await key('keyUp', walking); walking = way; if (way) await key('keyDown', way); };
    let last = null; let aside = 0; const end = Date.now() + 90000;
    for (let now = await see(); now && Date.now() < end; now = await see()) {
      last = now; if (!now.over) aside = Math.max(aside, now.aside); if (now.over) { await walk(null); await wait(100); continue; }
      // 2026-12-29: he has a sweep that no parry stops (quests/duel.js), so the player steps back from it, as a person has to
      const sweeps = now.attack === 'sweep' && ['windup', 'sweep'].includes(now.mode);
      await walk(sweeps ? (now.far < 2.9 ? 'KeyS' : null) : now.far > 1.8 ? 'KeyW' : null);
      if (sweeps) { await wait(20); continue; }
      if (now.mode === 'lunge' || (now.mode === 'cut' && !now.struck) || (now.mode === 'windup' && now.left < 0.16)) await mouse('right'); else if (['stagger', 'recover', 'winded'].includes(now.mode) && now.far < 2.1) await mouse('left');
      await wait(20);
    }
    await walk(null);
    assert.ok(last?.over?.win && !last.dirty, `the bout was not won: ${JSON.stringify(last)}`); assert.ok(aside < 1.3, `the camera stood ${Math.round(aside * 57.3)} degrees round the player instead of behind`); return last;
  };
  // 2026-12-30, by the floor keeper: no more line of arrows on the ground, the way is drawn on the small map. So the test asks for the map and the way on it.
  await step('The small map shows the goal, and T draws the way on it 小地圖與按 T 顯示路線', async () => {
    assert.deepEqual(await page(`window.__FLOOR31_GAME__.getState().goals.map(({ id, sign, secret }) => id + sign + (secret ? ' secret' : ''))`), ['main?', 'drain! secret'], 'the story is under way; the quest of the black market is open, but nobody has told the player');
    await walkTo({ x: 0.5, z: 3 }, 'the middle of the ring', { reach: 1 }); await until(`document.querySelector('#mini .disc').checkVisibility()`, 'the small map'); assert.equal(await page('window.__FLOOR31_GAME__.debug.route()'), null, 'no way before one asks'); await press('KeyT'); await until('window.__FLOOR31_GAME__.debug.route()?.points.length > 2', 'the way on the map', 3); await until(`!document.getElementById('way').hidden`, 'the mark in the picture', 3);
    await walkTo(await page(`import('./world-engine.js').then(({ LIN_MO }) => ({ x: LIN_MO.x, z: LIN_MO.z }))`), 'Lin Mo', { reach: 2, run: false }); await until(`${prompt}.includes('四強賽')`, 'the prompt');
  });
  await step('the semi-final leads to the final and gives nothing yet 四強賽：贏了進決賽，還沒有獎金', async () => {
    await press('KeyF'); await bout('四強賽'); await until(`!document.getElementById('list').hidden`, 'the list after the bout', 20);
    const { outcome, morality, col, round } = await game('getState()'); assert.deepEqual([outcome, morality, col, round], [null, 0, 0, 'final']);
  });
  await step('the final, won with sword and parry, then the trophy: karma +20, no side yet 決賽與頒獎：善惡值 +20，還沒有加入勢力', async () => {
    const last = await bout('決賽');
    // 2026-12-29: the winner first gets the trophy before the whole arena (quests/award.js); the prize is counted when that film ends or is skipped.
    await until('window.__FLOOR31_GAME__.debug.award()?.shot === "cup"', 'the film of the trophy', 40); assert.equal((await game('getState()')).outcome, null);
    assert.ok(await page(`document.querySelector('#film p').textContent.startsWith('陸衡山：')`)); await press('KeyF'); await until(`window.__FLOOR31_GAME__.debug.award() === null && document.getElementById('film').hidden`, 'F to end the film');
    // 2026-12-30, by the floor keeper: `faction` is the side that likes the way the player has won; `joined` is the one they have joined, and at night only (the last step of this test).
    const { outcome, morality, faction, joined } = await game('getState()'); assert.deepEqual([outcome, morality, faction, joined], last.over.by === 'out' ? ['tactical', 0, 'Neutral', null] : ['honorable', 20, 'Order', null]);
    assert.equal(await page(`window.__FLOOR31_GAME__.debug.settleTrial('dirty')`), false, 'a second result must change nothing');
    // 2026-12-30: Lin Mo asks where the winner wants to sleep; here the inn, by its key.
    await until(`!document.getElementById('choice').hidden`, 'Lin Mo to ask about the night', 20); assert.match(await page(`document.getElementById('choice').textContent`), /灰石旅宿.*要塞景觀上房.*貧民窟通鋪.*城外營地/); await wait(150); await press('Digit1'); await until(`document.getElementById('choice').hidden`, 'the inn to be taken'); assert.equal((await game('getState()')).lodging, 'inn');
    await press('KeyJ'); await until(`document.querySelector('dialog[open]')?.textContent.includes('已完成')`, 'the journal to say it is done');
    await press('Escape'); await until(`!document.querySelector('dialog[open]')`, 'the journal to close');
  });
  await step('into the inn and out again through its door 走進旅店再出來', async () => {
    const door = await page(`(() => { const { spot } = window.__FLOOR31_GAME__.debug.doors.find((d) => d.room === 'greystone-inn'); return { x: spot.x, z: spot.z }; })()`);
    await walkTo(door, 'the inn', { reach: 0.9 });
    await until(`${prompt}.includes('進入')`, 'the prompt to enter');
    await press('KeyF'); await until(`window.__FLOOR31_GAME__.getPosition().room === 'greystone-inn'`, 'the room of the inn', 20);
    await until(`${prompt}.includes('離開')`, 'the prompt to leave');
    // 2026-12-29: guests with a skeleton sit in the hall, and after a while somebody gets up by themselves (rooms/inn-guests.js)
    const hall = 'window.__FLOOR31_GAME__.debug.room().interior.machine.guests'; assert.ok(await page(`${hall}.people.filter((one) => one.sit === 1 && one.rig.bones.leftUpperLeg.rotation.x < -1).length >= 5`), 'nobody sits in the inn');
    await until(`${hall}.people.some((one) => one.tasks.length && one.sit < 1)`, 'a guest to get up or come in', 25);
    await press('KeyF'); await until('window.__FLOOR31_GAME__.getPosition().room === null', 'the street', 20);
    const at = await game('getPosition()'); assert.ok(Math.hypot(at.x - door.x, at.z - door.z) < 1.5, `came out somewhere else: ${JSON.stringify(at)}`);
  });
  await step('a room for the winner, a knock at night, and a side joined 贏家住一晚，有人敲門，加入勢力', async () => {
    const say = async (words, what) => { await until(`${prompt}.includes('${words}')`, what, 15); await press('KeyF'); };
    const answer = async () => { await until(`!document.getElementById('choice').hidden`, 'the answers', 20); await wait(150);
      const no = (await game('getState()')).joined ? await page(`[...document.querySelectorAll('#choice button')].findIndex((one) => one.textContent.includes('拒絕'))`) : -1;   // 2026-12-30: the merchants still ask whoever has joined the Order; here they are turned down
      const before = await page(`document.getElementById('choice').textContent`); await press(`Digit${no < 0 ? 1 : no + 1}`); await until(`document.getElementById('choice').hidden || document.getElementById('choice').textContent !== ${JSON.stringify(before)}`, 'the answer to be taken'); };
    const stage = () => page('window.__FLOOR31_GAME__.debug.night.stage'); const room = (id) => until(`window.__FLOOR31_GAME__.getPosition().room === '${id}'`, `the room ${id}`, 20);
    const { outcome } = await game('getState()'); const side = outcome === 'honorable' ? 'Order' : 'Neutral';
    await say('進入', 'the prompt to enter'); await room('greystone-inn');
    await walkTo({ x: -2.2, z: -0.9 }, 'the bar', { run: false, reach: 0.8 }); await say('白小滿', 'the prompt to talk to Bai Xiaoman'); await answer(); assert.equal(await stage(), 'booked'); assert.equal((await game('getState()')).col, 2400);
    // 2026-12-29: the floor keeper wants a board one can leaf through, a paid room, and to walk upstairs without a key; before, F at the stairs led straight into the room.
    await walkTo({ x: 4.2, z: 3.6 }, 'the notice board', { run: false, reach: 0.8 }); await say('佈告欄', 'the prompt to read'); await until(`document.querySelector('#board .spots.ready')`, 'the board', 8);
    await press('ArrowRight'); await until(`document.querySelector('#board h2').textContent === '一年一度試劍會'`, 'the next notice'); await press('KeyF'); await until('window.__FLOOR31_GAME__.debug.board() === null', 'the hall again');
    await walkTo({ x: 4.6, z: 3.2 }, 'the stairs', { run: false, reach: 0.4 }); assert.ok(await page(`(${ROUTE})(4.6, 1.35, .5)`), 'no way up the stairs'); await key('keyDown', 'KeyW'); await room('inn-upstairs'); await key('keyUp', 'KeyW'); await page('clearInterval(window.__steer)');   // no key: the stairs themselves lead up
    await walkTo({ x: -1.2, z: -3.35 }, 'the door of room 3', { run: false, reach: 0.5 }); await say('打開 3 號房', 'the prompt to unlock'); await room('guest-room'); await until('window.__FLOOR31_VIEWER__.getStoryTime() === "night"', 'the night', 5);
    for (let guests = outcome === 'honorable' ? 2 : 1; guests; guests--) {
      await until(`window.__FLOOR31_GAME__.debug.night.stage === 'knock'`, 'the knock', 15);
      await walkTo({ x: -1.35, z: 2.6 }, 'the door of the room', { run: false, reach: 0.8 }); await say('開門', 'the prompt to open');
      for (const end = Date.now() + 40000; Date.now() < end && ['knock', 'visit'].includes(await stage()); await wait(120)) { if (await page('window.__FLOOR31_GAME__.debug.night.asking')) await answer(); else if ((await page(prompt)).includes('繼續')) await press('KeyF'); }
    }
    assert.equal(await stage(), 'quiet'); assert.equal((await game('getState()')).joined, side);
    await walkTo({ x: 1.4, z: -1.6 }, 'the bed', { run: false, reach: 0.9 }); await say('睡覺', 'the prompt to sleep'); await room('greystone-inn'); assert.equal(await stage(), 'done'); assert.equal(await page('window.__FLOOR31_VIEWER__.getStoryTime()'), 'morning');
    await press('KeyJ'); await until(`document.querySelector('dialog[open]')?.textContent.includes('你加入了')`, 'the journal to name the side');
  });
  // 2026-12-30: the floor keeps its state in the shared save.
  await step('the page opened again: the same state, no film, no second prize 重新整理後進度相同，不再領賞', async () => {
    const facts = async () => { const { outcome, morality, col, joined, considering, lodging, night, round } = await game('getState()'); return { outcome, morality, col, joined, considering, lodging, night, round }; };
    const doc = () => page(`import('../../shared/aincrad-save/save.js').then(async ({ openSave }) => { const s = openSave({ floor: 31, readOnly: true }); const { doc } = await s.load(); s.close(); return { col: doc.player.col, exp: doc.player.exp, claims: doc.reward_claims, flags: Object.keys(doc.world_flags).sort() }; })`);
    const before = await facts(); await wait(300); const kept = await doc(); assert.deepEqual([kept.col, kept.exp, kept.claims.f031], [2400, 6000, ['trial-of-swords']]); assert.ok(kept.flags.includes(`flag_f031_trial_${before.outcome}_win`) && kept.flags.some((flag) => flag.startsWith('flag_f031_side_')));
    await page('window.__OLD__ = true'); await send('Page.reload'); await until('!window.__OLD__ && !!window.__FLOOR31_VIEWER__ && document.readyState === "complete"', 'the page again', 90); await page('window.__FLOOR31_VIEWER__.ready.then(() => true)'); await page(`document.getElementById('link-start').click()`);
    await until(`!!window.__FLOOR31_GAME__ || !!document.querySelector('.sao-ls-skip')`, 'the login', 20); await page(`document.querySelector('.sao-ls-skip')?.click()`); await until('!!window.__FLOOR31_GAME__', 'the floor again', 60);
    assert.equal(await page('window.__FLOOR31_GAME__.debug.film()'), null, 'whoever has met Lin Mo needs no introduction'); assert.deepEqual(await facts(), before); assert.equal(await page(`window.__FLOOR31_GAME__.debug.settleTrial('dirty')`), false); await wait(300); assert.deepEqual(await doc(), kept);
  });
  console.log(`${steps} steps played`);
} catch (error) {
  console.error(`NOT OK after ${steps} steps:`, error.message); process.exitCode = 1;
  if (process.env.SHOTS && socket?.readyState === 1) writeFileSync(path.join(process.env.SHOTS, 'play-failed.png'), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
} finally {
  if (socket?.readyState === 1) await Promise.race([send('Browser.close').catch(() => {}), wait(2000)]);
  browser.removeAllListeners('exit'); browser.kill(); site.closeAllConnections(); site.close(); clearTimeout(watch);
}
