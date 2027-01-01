// 介面文件與範例的檢查：名稱要出現、程式區塊要能通過語法檢查、
// 範例不引用 three.js、有標狀態的項目要帶上狀態字。
// 只用 Node 內建的測試，不連網路。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mount as mountMinimal } from '../examples/minimal-module.js';
import { createScope } from '../scope.js';
import { FLOORS } from '../registry.js';
import { SHARED_SYSTEMS } from '../descriptor.js';
import { DEFAULTS } from '../services/settings.js';

const here = dirname(fileURLToPath(import.meta.url));
const shellDir = join(here, '..');
const docPath = join(shellDir, 'INTERFACE.md');
const readmePath = join(shellDir, 'README.md');
const examplePaths = [
  join(shellDir, 'examples', 'minimal-module.js'),
  join(shellDir, 'examples', 'floor-entry.js'),
];

// 換行統一成 LF；取出的檔案可能是 CRLF
const normalize = (text) => text.replace(/\r\n/g, '\n');
const read = (file) => (existsSync(file) ? normalize(readFileSync(file, 'utf8')) : '');
const doc = read(docPath);

// 規格裡必須在文件中出現的名稱
const REQUIRED_NAMES = [
  'module_api', 'floor', 'title', 'renderer', 'zone_id', 'entry', 'scenes', 'safe_point',
  'required', 'optional', 'actions', 'hud_slots', 'shared',
  'mount', 'unmount', 'focus', 'beforeUnmount', 'deadlineMs',
  'bindCanvas', 'onFrame', 'toast', 'splash', 'snapshot', 'request', 'flag.set',
  'revoked', 'unsupported', 'rejected',
  'readyWhen', 'failedWhen', 'view-only', 'lastTravel', 'commit-failed', 'superseded',
  // 規格新增的項目
  'tick', 'owner', 'inventory.', 'reward.claim', 'playerId',
  'escMode', 'quality', 'observeMode', 'skipIntro', 'reduceMotion', 'minimap', 'audioMuted', 'audioEffects', 'audioAmbient',
  'scope.listen', 'scope.close', 'scenes[id].renderer', 'legacy-frame.js',
  'params', 'forward', 'progress', 'readyTimeoutMs',
];

// 狀態字：項目若標了狀態，同一行就要有其中一個
const STATUS_WORDS = ['尚未實作', '實作中', '草案', '預留'];

// 這些項目還沒有實作。出現在文字行（不含程式區塊）時，同一行必須帶狀態字。
// 某一項實作完成後，要從這裡拿掉，並更新文件第 8 節。
const STATUS_TERMS = [
  /inventory\.|reward\.claim/,
];

function fencedBlocks(text) {
  const out = [];
  const re = /^```([\w-]*)\n([\s\S]*?)^```$/gm;
  let m;
  while ((m = re.exec(normalize(text)))) out.push({ lang: m[1], code: m[2] });
  return out;
}

function proseLines(text) {
  let inFence = false;
  return normalize(text).split('\n').filter((line) => {
    if (line.startsWith('```')) { inFence = !inFence; return false; }
    return !inFence;
  });
}

// 用 node --check 檢查語法；寫到暫時資料夾的 .mjs，檢查完就刪
function checkSyntax(code, dir, name) {
  const file = join(dir, name);
  writeFileSync(file, code);
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
}

// 換行是 CRLF 時（例如 Windows 的自動換行設定取出的檔案），檢查要照樣正確
test('換行是 CRLF 時，程式區塊和文字行的檢查照樣正確', () => {
  const crlf = '```js\r\nconst a = 1;\r\n```\r\n\r\n- 狀態：草案\r\n';
  assert.equal(fencedBlocks(crlf).length, 1);
  assert.equal(fencedBlocks(crlf)[0].code, 'const a = 1;\n');
  assert.deepEqual(proseLines(crlf), ['', '- 狀態：草案', '']);
  assert.ok(fencedBlocks(doc.replace(/\n/g, '\r\n')).length > 0, '轉成 CRLF 後找不到程式區塊');
});

test('INTERFACE.md 存在', () => {
  assert.ok(existsSync(docPath), 'INTERFACE.md 不存在');
});

test('規格裡的名稱都出現在 INTERFACE.md', () => {
  const missing = REQUIRED_NAMES.filter((n) => !doc.includes(n));
  assert.deepEqual(missing, []);
});

test('INTERFACE.md 的 js 與 json 程式區塊語法正確', () => {
  const blocks = fencedBlocks(doc).filter((b) => b.lang === 'js' || b.lang === 'json');
  assert.ok(blocks.length > 0, '沒有找到 js 或 json 程式區塊');
  const dir = mkdtempSync(join(tmpdir(), 'shell-iface-'));
  try {
    blocks.forEach((b, i) => {
      if (b.lang === 'json') JSON.parse(b.code);
      else checkSyntax(b.code, dir, `block-${i}.mjs`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('兩個範例檔語法正確，而且沒有引用 three.js', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shell-example-'));
  try {
    for (const file of examplePaths) {
      assert.ok(existsSync(file), `${basename(file)} 不存在`);
      const text = readFileSync(file, 'utf8');
      assert.doesNotMatch(text, /three/i, `${basename(file)} 引用了 three.js`);
      checkSyntax(text, dir, `${basename(file, '.js')}.mjs`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('文件有實作狀態的章節，還沒做的項目有標出來', () => {
  // 進行中的項目做完後，文件裡可以沒有「實作中」；但只要還有沒做的項目，就要有「尚未實作」
  assert.ok(doc.includes('## 8. 實作狀態'), '文件沒有「實作狀態」這一節');
  assert.ok(doc.includes('尚未實作'), '文件沒有「尚未實作」');
});

test('帶狀態的項目，文字行上都有狀態字', () => {
  const bad = proseLines(doc).filter((line) =>
    STATUS_TERMS.some((re) => re.test(line)) && !STATUS_WORDS.some((w) => line.includes(w)));
  assert.deepEqual(bad, []);
});

test('README 連到 INTERFACE.md', () => {
  assert.ok(read(readmePath).includes('INTERFACE.md'), 'README 沒有連到 INTERFACE.md');
});

test('INTERFACE.md 的相對連結都指向存在的檔案', () => {
  const links = [...doc.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)].map((m) => m[1]);
  const missing = links
    .filter((href) => !/^[a-z]+:/i.test(href))
    .filter((href) => !existsSync(join(shellDir, href)));
  assert.deepEqual(missing, []);
});

// ---- 範例行為：用假服務掛載 minimal-module.js，走到門，按互動 ----
// 假的瀏覽器物件只給範例用到的部分；測完一律還原。

async function withBrowserStubs(fn) {
  const fakeCtx = { fillStyle: '', fillRect() {}, clearRect() {} };
  const fakeEl = () => ({ style: {}, tabIndex: 0, width: 0, height: 0, focus() {}, remove() {}, getContext: () => fakeCtx });
  globalThis.document = { createElement: fakeEl };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.innerWidth = 800;
  globalThis.innerHeight = 600;
  try {
    return await fn();
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
}

function fakeServices({ withSave, saveOk = true, saveStatus = 'rejected' }) {
  const calls = { travel: [], toast: [], saves: [] };
  const frame = { subs: [], onFrame(fn) { this.subs.push(fn); return () => {}; } };
  let handler = null;
  const input = {
    bindCanvas(_canvas, opts) {
      handler = opts;
      const release = () => {};
      release.tick = () => {};
      return release;
    },
  };
  const services = {
    input,
    frame,
    ui: { toast: (t) => calls.toast.push(t), splash() {} },
    travel: { request: (floor, scene) => { calls.travel.push([floor, scene]); return true; } },
  };
  if (withSave) {
    services.save = {
      request: async (name, payload) => {
        calls.saves.push([name, payload]);
        if (saveOk) return { ok: true, status: 'ok', persistent: false };
        return saveStatus === 'revoked' ? { ok: false, status: 'revoked' } : { ok: false, status: 'rejected', reason: '假的失敗' };
      },
    };
  }
  return { services, calls, frame, getHandler: () => handler };
}

// 走到門附近（門在 80,80，玩家從 200,200 開始），再按互動
async function walkToDoorAndInteract(env) {
  const h = env.getHandler();
  const step = (dt) => env.frame.subs.forEach((fn) => fn(dt, 0));
  const press = (id, phase) => h.dispatch({ id, phase, time: 0 });
  press('move.left', 'start'); for (let i = 0; i < 14; i++) step(0.05); press('move.left', 'stop');
  press('move.forward', 'start'); for (let i = 0; i < 14; i++) step(0.05); press('move.forward', 'stop');
  const result = h.dispatch({ id: 'world.interact', phase: 'fire', time: 0 });
  await new Promise((r) => setImmediate(r));   // 讓寫入的 Promise 跑完
  return result;
}

// activate：mount 回來之後是不是照主程式的做法叫一次 activate()（沒有就不叫）
async function mountExample({ activate = true, ...opts } = {}) {
  const env = fakeServices(opts);
  const scope = createScope('test');
  const host = { clientWidth: 800, clientHeight: 600, append() {} };
  const instance = await mountMinimal(host, env.services, {
    signal: new AbortController().signal, scope, floor: 999, scene: 'hall', safePoint: 'gate', log: console,
  });
  if (activate) instance.activate?.();
  return { ...env, instance };
}

test('範例：有 save 時先寫旗標，寫入成功才換層', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: true });
  try {
    assert.equal(await walkToDoorAndInteract(env), 'accepted');
    assert.deepEqual(env.calls.saves, [['flag.set', { name: 'door_used', value: true }]]);
    assert.deepEqual(env.calls.travel, [[80, 'town']]);
  } finally { await env.instance.unmount(); }
}));

test('範例：activate() 之前不開始更新，activate() 呼叫之後才訂閱 frame，只訂閱一次', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: false, activate: false });
  try {
    assert.equal(typeof env.instance.activate, 'function', '範例要示範 activate()');
    assert.equal(env.frame.subs.length, 0, 'mount 的時候不訂閱 frame');
    env.instance.activate();
    assert.equal(env.frame.subs.length, 1);
  } finally { await env.instance.unmount(); }
}));

test('範例：沒有 save 時也能換層', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: false });
  try {
    assert.equal(await walkToDoorAndInteract(env), 'accepted');
    assert.deepEqual(env.calls.travel, [[80, 'town']]);
  } finally { await env.instance.unmount(); }
}));

test('範例：寫入失敗時不換層，顯示提示', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: true, saveOk: false });
  try {
    await walkToDoorAndInteract(env);
    assert.deepEqual(env.calls.travel, []);
    assert.deepEqual(env.calls.toast, ['進度沒有寫入']);
  } finally { await env.instance.unmount(); }
}));

// ---- 對照程式：README 的表、網址參數、共用系統清單 ----

const readme = read(readmePath);
const URL_PARAMS = ['floor', 'scene', 'linkstart', 'esc', 'dev', 'touch', 'hudDebug', 'towerTime'];

// 列出目錄下所有檔案（相對路徑，用 / 分隔）
function listFiles(dir, rel = '') {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const next = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, next) : [next];
  });
}

const shellFiles = listFiles(shellDir).filter((f) => !f.startsWith('tests/') && !f.startsWith('examples/'));

test('README 的檔案表列到 docs/shared/shell/ 底下每一個程式檔，也列了 tests/ 和 examples/', () => {
  const programs = shellFiles.filter((f) => /\.(js|html)$/.test(f));
  assert.deepEqual(programs.filter((f) => !readme.includes(`\`${f}\``)), []);
  for (const dir of ['tests/', 'examples/']) {
    assert.ok(readme.includes(`\`${dir}\``), `README 沒有列 ${dir}`);
  }
});

test('README 的網址參數表列出每個參數', () => {
  const missing = URL_PARAMS.filter((p) => !new RegExp(`^\\|\\s*\`${p}\`\\s*\\|`, 'm').test(readme));
  assert.deepEqual(missing, []);
});

test('每個網址參數都有程式讀它', () => {
  const code = shellFiles.filter((f) => f.endsWith('.js')).map((f) => read(join(shellDir, f))).join('\n');
  assert.deepEqual(URL_PARAMS.filter((p) => !code.includes(`get('${p}')`)), []);
});

test('README 列出登錄的場景（照 registry.js 的標題）', () => {
  const titles = Object.values(FLOORS).flatMap((f) => Object.values(f.scenes).map((s) => s.title.replace(/（.*）$/, '')));
  assert.ok(titles.length >= 3, '登錄的場景太少，檢查方式可能失效');
  assert.deepEqual(titles.filter((t) => !readme.includes(t)), []);
});

test('README 寫了怎麼跑測試，也指向測試場景的測試資料夾', () => {
  assert.ok(readme.includes('node --test docs/shared/shell/tests/'), '沒有主程式測試的指令');
  assert.ok(readme.includes('docs/demos/floor-080/shell/tests'), '沒有測試場景的測試位置');
});

test('README 和 INTERFACE 沒有舊的接入編號 S23', () => {
  assert.ok(!readme.includes('S23') && !doc.includes('S23'));
});

test('INTERFACE 第 6 節的共用系統清單和 descriptor.js 的 SHARED_SYSTEMS 一模一樣', () => {
  const line = doc.split('\n').find((l) => l.startsWith('- 目前的共用系統清單'));
  assert.ok(line, '第 6 節沒有共用系統清單');
  const names = [...line.matchAll(/`([a-z][a-z-]*)`/g)].map((m) => m[1]);
  assert.deepEqual(names, SHARED_SYSTEMS);
});

test('INTERFACE 第 6 節提醒：路石的 travel 和主程式的 travel 服務不是同一件事', () => {
  const section = doc.slice(doc.indexOf('## 6.'), doc.indexOf('## 7.'));
  assert.ok(section.includes('路石') && section.includes('`travel`'));
});

test('INTERFACE 第 4.1 節寫了 touch=1 和 hudDebug=1', () => {
  assert.ok(doc.includes('`touch=1`') && doc.includes('`hudDebug=1`'));
});

test('描述檔範例通得過主程式的描述檔檢查', async () => {
  const { exampleFloor } = await import('../examples/floor-entry.js');
  const { checkFloorEntry } = await import('../descriptor.js');
  const result = checkFloorEntry(exampleFloor, { available: ['input', 'ui', 'frame', 'travel', 'save', 'settings', 'session'] });
  assert.equal(result.ok, true, result.detail);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.shared['quest-log'], false);
  assert.equal(result.shared.shop, false);
});

// ---- 設定與玩家名稱 ----

test('文件提到 audioVolume 的段落，都講到它已經拿掉', () => {
  const paragraphs = doc.split(/\n\s*\n/).filter((p) => p.includes('audioVolume'));
  assert.ok(paragraphs.length > 0, '文件沒有提到 audioVolume，檢查方式可能失效');
  assert.deepEqual(paragraphs.filter((p) => !p.includes('拿掉')), []);
});

test('INTERFACE 的設定鍵表，鍵的集合和 settings.js 的 DEFAULTS 完全一樣', () => {
  const lines = doc.split('\n');
  const start = lines.findIndex((l) => l.startsWith('| 鍵 |'));
  assert.ok(start >= 0, '文件沒有設定鍵表');
  const keys = [];
  for (let i = start + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const m = lines[i].match(/^\|\s*`([A-Za-z]+)`\s*\|/);
    if (m) keys.push(m[1]);
  }
  assert.deepEqual([...keys].sort(), Object.keys(DEFAULTS).sort());
});

// ---- 任務頁和地圖頁：描述檔欄位和實作狀態 ----

test('INTERFACE 描述檔欄位表有 quests 和 zones，都標草案', () => {
  const rows = doc.split('\n').filter((l) => /^\|\s*`(quests|zones)`\s*\|/.test(l));
  assert.equal(rows.length, 2, '描述檔欄位表沒有 quests 和 zones 兩列');
  for (const row of rows) assert.ok(row.includes('草案'), `缺少草案：${row}`);
});

test('INTERFACE 實作狀態表有 quests、zones 那一列，寫的是任務頁和地圖頁已接進選單（不再寫「還沒有接進選單」）', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('描述檔的 quests、zones'));
  assert.ok(row, '§8 沒有 quests、zones 那一列');
  assert.ok(row.includes('已接進選單'), 'quests、zones 那一列沒有寫任務頁和地圖頁已接進選單');
  assert.ok(!doc.includes('還沒有接進選單'), 'INTERFACE 還寫著「還沒有接進選單」');
});

// ── ui.menuOpen、ui.onMenuChange（草案）──

const MENU_NAMES = ['ui.menuOpen', 'ui.onMenuChange'];

test('ui 那一節提到 ui.menuOpen 和 ui.onMenuChange，每一條都標草案', () => {
  const start = doc.indexOf('### 4.3 `ui`');
  assert.ok(start >= 0, '找不到 ui 那一節');
  const end = doc.indexOf('\n### ', start + 1);
  // 一段 = 兩個空行之間連續的文字行（子項目算同一段）
  const paragraphs = proseLines(doc.slice(start, end < 0 ? undefined : end)).join('\n').split(/\n\s*\n/);
  for (const name of MENU_NAMES) {
    const hits = paragraphs.filter((p) => p.includes(name));
    assert.ok(hits.length > 0, `ui 那一節沒有提到 ${name}`);
    assert.ok(hits.every((p) => p.includes('草案')), `${name} 所在的那一段沒有「草案」`);
  }
});

test('ui 那一節寫清楚：只通知、主程式不替樓層暫停而樓層可以自己暫停、舊頁收不到，並附程式例子', () => {
  const start = doc.indexOf('### 4.3 `ui`');
  const end = doc.indexOf('\n### ', start + 1);
  const section = doc.slice(start, end < 0 ? undefined : end);
  assert.match(section, /不會(自己)?降低/, '沒有說主程式不會自己降低繪製');
  assert.match(section, /不會替樓層暫停/, '沒有說主程式不會替樓層暫停');
  assert.match(section, /要不要暫停由樓層自己決定/, '沒有說樓層可以自己決定暫停');
  assert.match(section, /照常每一幀呼叫/, '沒有說選單開著時每幀回呼照常');
  assert.match(section, /嵌入的舊頁[^\n]*postMessage/, '沒有說嵌入的舊頁怎麼收到選單開關的通知');
  const blocks = fencedBlocks(section).filter((b) => b.lang === 'js');
  assert.ok(blocks.some((b) => b.code.includes('onMenuChange') && b.code.includes('menuOpen')), '沒有附用法的程式例子');
});

test('實作狀態表有一列寫 ui.menuOpen、ui.onMenuChange 是草案', () => {
  const table = doc.slice(doc.indexOf('## 8. 實作狀態'));
  const rows = table.split('\n').filter((line) => line.startsWith('|') && MENU_NAMES.every((n) => line.includes(n)));
  assert.equal(rows.length, 1, '狀態表沒有 ui.menuOpen、ui.onMenuChange 這一列');
  assert.ok(rows[0].includes('草案'));
});

// ── services.almanac（曆書，草案）──

const almanacSection = () => {
  const start = doc.search(/^### 4\.7 .*almanac/m);
  assert.ok(start >= 0, '找不到曆書服務那一節（4.7）');
  const end = doc.indexOf('\n## ', start + 1);
  return doc.slice(start, end < 0 ? undefined : end);
};

test('曆書服務那一節提到 services.almanac，標題帶草案，也寫了四個事件', () => {
  const section = almanacSection();
  assert.ok(section.includes('services.almanac'));
  assert.match(section.split('\n')[0], /草案/);
  for (const name of ['calendar.start', 'calendar.end', 'clock.hour', 'weather.lightning']) {
    assert.ok(section.includes(name), `沒有提到 ${name}`);
  }
});

test('曆書服務那一節寫清楚：塔內時間（UTC+9）、只送資料不畫、舊頁收不到、怎麼關掉', () => {
  const section = almanacSection();
  assert.match(section, /塔內時間（UTC\+9）/);
  assert.match(section, /時區/);
  assert.match(section, /不畫|不會畫/);
  assert.match(section, /嵌入的舊頁[^\n]*(收不到|不會收到)/);
  assert.ok(section.includes('almanac: false'));
  assert.match(section, /shown`[^\n]*`null`/);
  assert.ok(section.includes('coreEndMs'), '曆書那一節沒有 coreEndMs（fantasy 已拿掉）');
});

test('曆書服務那一節附 js 例子，語法正確；每個方法名都有提到', () => {
  const section = almanacSection();
  const blocks = fencedBlocks(section).filter((b) => b.lang === 'js');
  assert.ok(blocks.length > 0, '沒有 js 例子');
  assert.ok(blocks.some((b) => b.code.includes('subscribe') && b.code.includes('services.almanac')));
  for (const name of ['enabled', 'now()', 'subscribe', 'on(', 'override', 'forecast']) {
    assert.ok(section.includes(name), `沒有提到 ${name}`);
  }
});

test('實作狀態表有一列寫 services.almanac 是草案', () => {
  const table = doc.slice(doc.indexOf('## 8. 實作狀態'));
  const rows = table.split('\n').filter((line) => line.startsWith('|') && line.includes('services.almanac'));
  assert.equal(rows.length, 1, '狀態表沒有 services.almanac 這一列');
  assert.ok(rows[0].includes('草案'));
});

// ---- 選單的四個分頁、存檔、第 7 層 ----

test('INTERFACE 的 save 那一節：snapshot 的 status，和存檔唯讀、壞掉、儲存出問題時的狀態值', () => {
  const start = doc.indexOf('### 4.4 `save`');
  const end = doc.indexOf('### 4.5');
  assert.ok(start >= 0 && end > start, '找不到 save 那一節');
  const section = doc.slice(start, end);
  for (const word of ['readonly', 'unusable', 'unavailable']) {
    assert.ok(section.includes(word), `save 那一節沒有 ${word}`);
  }
  assert.ok(section.includes('`status`'), 'save 那一節沒有說 snapshot 可能多帶 status');
});

test('README 的系統選單寫了四個分頁和開發分頁，而且不再寫舊的「只有設定頁」', () => {
  for (const word of ['物品', '任務', '地圖', '設定', '開發']) {
    assert.ok(readme.includes(word), `README 沒有提到 ${word}`);
  }
  assert.ok(!readme.includes('目前選單只有設定頁'), 'README 還寫著舊的「只有設定頁」');
});

test('README 不再登錄第 7 層：場景表沒有沃爾普塔，也沒有第 7 層（第 7 層是本機試驗，不放進上游版本）', () => {
  assert.ok(!readme.includes('沃爾普塔'), 'README 還寫著沃爾普塔');
  assert.ok(!readme.includes('第 7 層'), 'README 還提到第 7 層');
});

test('README 寫了存檔：另一個資料庫、不讀也不寫舊的存檔鍵、瀏覽器不能存時退回記憶體', () => {
  assert.ok(readme.includes('aincrad-shell-trial'), 'README 沒有寫試驗用的資料庫名稱');
  assert.ok(readme.includes('不讀也不寫舊的存檔鍵'), 'README 沒有寫不讀不寫舊的存檔鍵');
  assert.ok(readme.includes('只存在記憶體'), 'README 沒有寫退回記憶體');
});

test('README 寫了任務頁和地圖頁：第一次點才下載，而且是唯讀', () => {
  assert.ok(readme.includes('第一次點'), 'README 沒有寫第一次點才下載');
  assert.ok(readme.includes('唯讀'), 'README 沒有寫唯讀');
});

test('README 寫了開發分頁有加入測試物品，並寫了頁尾在橫向時藏起來', () => {
  assert.ok(readme.includes('加入測試物品'), 'README 沒有寫加入測試物品');
  assert.ok(readme.includes('頁尾') && readme.includes('橫向'), 'README 沒有寫頁尾在橫向時看不到');
});

test('INTERFACE 第 7 節的陷阱例子不再指名第 7 層（登錄表不再有它），但仍寫原頁沒有失敗記號時只能等逾時', () => {
  const start = doc.indexOf('## 7.');
  const end = doc.indexOf('## 8.');
  const section = doc.slice(start, end);
  assert.ok(!section.includes('第 7 層'), '§7 還用第 7 層當例子');
  assert.ok(section.includes('只能等'), '§7 沒有說只能等逾時');
});

test('範例：寫旗標時場景已經卸載（revoked）不是錯誤，不跳「沒有寫入」的提示，也不換層', () => withBrowserStubs(async () => {
  const env = await mountExample({ withSave: true, saveOk: false, saveStatus: 'revoked' });
  try {
    await walkToDoorAndInteract(env);
    assert.deepEqual(env.calls.toast, []);
    assert.deepEqual(env.calls.travel, []);
  } finally { await env.instance.unmount(); }
}));

// ---- 文件的易錯處。每項找一個關鍵的詞或名稱 ----

const section = (from, to) => { const a = doc.indexOf(from); const b = doc.indexOf(to, a + 1); return a < 0 ? '' : doc.slice(a, b < 0 ? undefined : b); };

test('ui.splash 只在掛載期間有效，進場之後呼叫不會有作用', () => {
  assert.match(section('- `ui.toast(text)`', '- `ui.menuOpen`'), /掛載期間/);
});

test('動作帶 source 和 pointerLocked，桌面沒鎖時也會收到 camera.look，寫了例子', () => {
  const s = section('### 4.1', '### 4.2');
  assert.ok(s.includes('source') && s.includes('pointerLocked'), '4.1 沒有寫 source 和 pointerLocked');
  assert.ok(s.includes('camera.look') && s.includes('沒鎖'), '4.1 沒有寫桌面沒鎖時的 camera.look');
  assert.ok(fencedBlocks(s).some((b) => b.lang === 'js' && b.code.includes('pointerLocked')), '4.1 沒有例子程式');
});

test('tick() 一定要每一幀呼叫，漏叫時觸控的互動提示不會出現', () => {
  assert.match(section('### 4.1', '### 4.2'), /漏叫[\s\S]*互動/);
});

test('revoked 是卸載後的正常結果，不是寫入失敗', () => {
  assert.match(section('### 4.4', '### 4.5'), /revoked[^\n]*不是錯誤/);
});

test('flag.set 的名稱：短名稱和帶本層前綴的完整名稱都收，讀回來是短名稱，別層的前綴會被拒', () => {
  const s = section('### 4.4', '### 4.5');
  assert.ok(s.includes('短名稱') && s.includes('前綴') && s.includes('讀回'), '4.4 沒有寫旗標名稱的三個規則');
  assert.ok(s.includes('別層'), '4.4 沒有寫別層的前綴會被拒');
});

test('卸載之後服務的函式失效；settings 只有 get 和 onChange', () => {
  const s = section('## 4. 服務', '### 4.1');
  assert.ok(s.includes('settings') && s.includes('get') && s.includes('onChange') && s.includes('只'), '服務段落沒有寫 settings 只有 get 和 onChange');
  assert.ok(s.includes('失效後'), '服務段落沒有寫各服務失效後的行為');
});

test('Esc 的規則寫清楚：rfc0004 和 menu-once 的差別，嵌入舊頁的情況', () => {
  const s = section('### 4.1', '### 4.2');
  assert.ok(s.includes('rfc0004') && s.includes('menu-once'), '4.1 沒有寫兩種 Esc 規則');
  assert.ok(s.includes('ui.back') && s.includes('取消'), '4.1 沒有寫沒鎖時的 ui.back 和輪盤取消');
  assert.ok(s.includes('舊頁'), '4.1 沒有寫嵌入舊頁的 Esc');
});

test('嵌入舊頁的網址要用 import.meta.url 產生完整網址，傳相對路徑會失敗', () => {
  const s = section('## 7.', '## 8.');
  assert.ok(s.includes('import.meta.url') && s.includes('相對'), '§7 沒有寫完整網址的寫法');
});

test('樓層編號要整數，整串數字的字串可以，其他字串或小數不行', () => {
  const s = section('## 2. 樓層描述檔', '## 3.');
  assert.ok(s.includes('字串') && s.includes('80abc'), '§2 沒有寫樓層編號的字串規則');
});

test('travel.request 回 true 只代表受理；測試用的 window.__shell.travel 回 Promise，要 await', () => {
  const s = section('## 5. 換層', '## 6.');
  assert.ok(s.includes('await') && s.includes('__shell.travel'), '§5 沒有寫 __shell.travel 要 await');
});

test('renderer 格式有檢查：要是非空字串，寫錯會被拒', () => {
  assert.ok(section('## 2. 樓層描述檔', '## 3.').includes('非空字串'), '§2 renderer 沒有寫格式檢查');
});

test('只供檢視的意思：主程式不記錄進度，玩家還是可以操作', () => {
  assert.ok(section('## 7.', '## 8.').includes('不記錄進度') || section('## 5. 換層', '## 6.').includes('不記錄進度'), '只供檢視沒有寫「不記錄進度」');
});

test('README 的網址參數表列出 loop=own，標明是量測用的例外', () => {
  const row = readme.split('\n').find((l) => l.includes('loop=own'));
  assert.ok(row && row.includes('量測'), 'README 沒有列 loop=own 或沒有標明是量測用');
});

// ---- 場景 ID、舊頁載入期間的按鍵、相對網址 ----

test('場景 ID 一定要是字串，數字或物件不會被接受', () => {
  const line = doc.split('\n').find((l) => l.startsWith('- 場景 ID 和安全點 ID'));
  assert.ok(line && line.includes('字串') && line.includes('數字'), '§2 的場景 ID 那一條沒有寫一定要是字串');
});

test('舊頁載入期間頁框是 inert，按鍵不會進到舊頁，焦點跑進去會被拿回', () => {
  const s = section('## 7.', '## 8.');
  assert.ok(s.includes('inert') && s.includes('按鍵') && s.includes('拿回'), '§7 沒有寫載入期間的按鍵和焦點');
});

test('傳相對網址會被拒絕，掛載失敗', () => {
  const s = section('## 7.', '## 8.');
  assert.ok(s.includes('相對') && s.includes('被拒絕'), '§7 沒有寫相對網址會被拒絕');
});

// ---- 加強的檢查，逐句對應四處文字 ----

test('Esc 段寫成「兩處不同」，不再說只有鎖著時一處不同，兩處都列出', () => {
  const s = section('### 4.1', '### 4.2');
  assert.ok(!s.includes('差別只在'), 'Esc 段還寫著「差別只在…」');
  assert.ok(s.includes('兩處不同'), 'Esc 段沒有寫兩種規則有兩處不同');
  assert.ok(s.includes('沒有原生樓層'), 'Esc 段沒有列出第二處（沒有原生樓層）');
});

test('輪盤或游標開著時，Esc 只取消它，不送 ui.back 給樓層，也不開選單', () => {
  const s = section('### 4.1', '### 4.2');
  const line = s.split('\n').find((l) => l.includes('輪盤') && l.includes('Esc'));
  assert.ok(line, 'Esc 段沒有寫輪盤或游標開著時的 Esc');
  assert.ok(line.includes('取消') && line.includes('不送') && line.includes('ui.back') && line.includes('不開選單'), '輪盤或游標那一條沒有寫清楚三件事');
  assert.ok(!s.includes("樓層回 `'accepted'`（例如輪盤或游標"), '還寫著輪盤開著時樓層回 accepted 的說法');
});

test('只供檢視那一列同時寫「不算確認就緒」和「不記錄進度」，並說玩家還是可以操作', () => {
  const row = doc.split('\n').find((l) => l.startsWith('| `view-only`'));
  assert.ok(row, '§7 找不到 view-only 那一列');
  assert.ok(row.includes('不算確認就緒') && row.includes('不記錄進度') && row.includes('還是可以操作'), 'view-only 那一列缺少其中一句');
  assert.ok(!row.includes('只是讓玩家看得到'), 'view-only 那一列還寫著「只是讓玩家看得到」');
});

test('dispatch 範例的註解不說「照常處理」，註解說明沒接的動作回 unsupported', () => {
  const s = section('### 4.1', '### 4.2');
  const block = fencedBlocks(s).find((b) => b.lang === 'js' && b.code.includes('camera.look'));
  assert.ok(block, '4.1 找不到 dispatch 範例');
  assert.ok(!block.code.includes('照常處理'), '範例註解還寫「照常處理」');
  assert.ok(/unsupported/.test(block.code) && /沒有接/.test(block.code), '範例沒有說明沒接的動作回 unsupported');
});

// ---- 換層、mount 回傳值、存檔、設定、網址的樓層格式 ----

const sec = (from, to) => { const a = doc.indexOf(from); const b = doc.indexOf(to, a + 1); return a < 0 ? '' : doc.slice(a, b < 0 ? undefined : b); };
const readmeLine = (needle) => readme.split('\n').find((l) => l.includes(needle)) ?? '';

test('換層一節寫明寫安全點是不能回頭的點，寫成功和寫失敗各怎麼處理', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('不能回頭'), '§5 沒有寫寫安全點不能回頭');
  assert.ok(s.includes('寫成功') && s.includes('寫失敗'), '§5 沒有寫寫成功和寫失敗');
  assert.ok(s.includes('mount') && s.includes('unmount') && s.includes('focus'), '§5 沒有寫被接手的場景收到 unmount、不收到 focus');
});

test('window.__shell.travel() 回 true 的範圍包括被後面的請求接手拆掉', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('被後面的請求接手'), '§5 沒有寫被接手也算');
});

test('mount 的回傳值要有 unmount()，status 只能是 ready、view-only 或不寫，不合格不寫安全點', () => {
  const s = sec('## 3. 樓層模組', '## 4. 服務');
  assert.ok(s.includes('unmount()') && s.includes('undefined') && s.includes('status') && s.includes('不寫安全點'), '§3 沒有寫回傳值的檢查');
});

test('travel.request 受理只代表排進去；到時候掛載已失效就不換，主程式記一筆警告', () => {
  const s = sec('### 4.5', '### 4.6');
  assert.ok(s.includes('排進去') && s.includes('不換') && s.includes('警告'), '§4.5 沒有寫受理之後不一定發動');
});

test('session 是唯讀的，寫入在嚴格模式下會丟錯', () => {
  const s = sec('### 4.6', '## 5. 換層');
  assert.ok(s.includes('唯讀') && s.includes('嚴格模式'), '§4.6 沒有寫 session 唯讀');
});

test('save.request 的內容只收一般資料，undefined、函式、Map、Set、Date、類別實例會被拒絕；旗標名稱可用短名稱或完整名稱', () => {
  const s = sec('### 4.4', '### 4.5');
  assert.ok(s.includes('一般物件') && s.includes('undefined') && s.includes('Map') && s.includes('Set') && s.includes('Date'), '§4.4 沒有寫內容的型別規則');
  assert.ok(s.includes('短名稱') && s.includes('完整名稱'), '§4.4 沒有寫旗標名稱兩種寫法');
});

test('失敗原因是文字；轉不成文字的錯誤顯示「沒有錯誤說明」', () => {
  assert.ok(doc.includes('沒有錯誤說明'), '文件沒有寫沒有錯誤說明');
  assert.ok(sec('## 5. 換層', '## 6.').includes('寫失敗') && sec('## 5. 換層', '## 6.').includes('新的請求'), '§5 的寫失敗沒有寫有新請求時的處理');
});

test('settings.get 的 constructor 等名稱回 undefined；onChange 通知時複製名單，通知途中取消的人仍會收到', () => {
  const s = sec('### 4.6', '## 5. 換層');
  assert.ok(s.includes('constructor') && s.includes('toString'), '§4.6 沒有寫 constructor、toString');
  assert.ok(s.includes('複製') && s.includes('通知途中'), '§4.6 沒有寫通知時複製名單');
});

test('travel.request 的樓層可以是整串數字的字串，80abc、80.0、有空白、小數都回 false；場景 ID 只收字串', () => {
  const s = sec('### 4.5', '### 4.6');
  assert.ok(s.includes("'80abc'") && s.includes("'80.0'") && s.includes('回傳 `false`'), '§4.5 沒有寫樓層字串的規則');
  assert.ok(s.includes('只收字串'), '§4.5 沒有寫場景 ID 只收字串');
});

test('README 的 floor 列寫明整串數字的規則，80abc 顯示「網址的樓層不對」', () => {
  const row = readmeLine('| `floor`');
  assert.ok(row.includes('80abc') && row.includes('網址的樓層不對'), 'README 的 floor 列沒有寫 80abc 的結果');
});

test('嵌入舊頁的 url 接受 http:、https:、file:，相對網址被拒絕', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('file:') && s.includes('http:'), '§7 沒有寫可接受的網址開頭');
});

test('舊頁就緒之後 inert 拿掉；子頁重新載入會重新接上攔截，但不再設回 inert，也不再顯示過場畫面', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('重新載入') && s.includes('不會再') && s.includes('inert'), '§7 沒有寫重新載入的行為');
  assert.ok(s.includes('不要依賴'), '§7 沒有寫子頁不要依賴載入階段自己聚焦');
});

test('README 的開發分頁寫明目的地清單的樓層編號是登錄表的鍵，不看描述檔的 floor', () => {
  const line = readme.split('\n').find((l) => l.includes('「開發」分頁') && l.includes('轉移門清單'));
  assert.ok(line && line.includes('登錄表的鍵'), 'README 的開發分頁沒有寫樓層編號是登錄表的鍵');
  assert.ok(!line.includes('描述檔的'), 'README 的開發分頁還寫著用描述檔的 floor');
});

// ---- 嵌入的舊頁收得到選單開關的通知（草案）----

test('README 和 INTERFACE 不再說嵌入的舊頁收不到選單開關的通知，改說 postMessage', () => {
  const line = readme.split('\n').find((l) => l.includes('選單開著的時候，主程式會通知場景'));
  assert.ok(line && line.includes('postMessage') && !line.includes('收不到這個通知'), 'README 系統選單那段還寫收不到，或沒說 postMessage');
  assert.ok(!doc.includes('嵌入的舊頁收不到這個通知'), 'INTERFACE 還有「嵌入的舊頁收不到這個通知」');
});

test('嵌入舊頁那一節有「選單開關的通知」段落，寫清格式、怎麼接、三件事，標草案', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('選單開關的通知'), '§7 沒有選單開關的通知段落');
  for (const word of ["'aincrad-shell'", 'event.origin', 'event.source', 'postMessage', '草案', '什麼都不會變', 'file:', '拿不到']) {
    assert.ok(s.includes(word), `§7 的選單開關段落沒有「${word}」`);
  }
});

test('實作狀態表有一列寫嵌入舊頁的選單開關通知，標草案', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('postMessage') && l.includes('草案'));
  assert.ok(row, '§8 沒有 postMessage 的草案列');
});

// ---- input.touchHud（草案）----

test('§4.1 寫了 input.touchHud 的 present 和 onChange，標草案，並說明什麼時候是 true 和 false', () => {
  const s = sec('### 4.1', '### 4.2');
  assert.ok(s.includes('touchHud') && s.includes('present') && s.includes('onChange'), '§4.1 沒有 input.touchHud 的 present 和 onChange');
  assert.ok(s.includes('草案') && s.includes('選單'), '§4.1 的 touchHud 沒有標草案或沒有說選單開著的情況');
});

test('實作狀態表有 input.touchHud 那一列，標草案', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('input.touchHud'));
  assert.ok(row && row.includes('草案'), '§8 沒有 input.touchHud 的草案列');
});

// ---- 順帶：角色頁進了選單，README 不能還寫四個分頁 ----

test('README 的系統選單寫了角色頁，不再寫「四個分頁」', () => {
  assert.ok(readme.includes('角色'), 'README 沒有提到角色頁');
  assert.ok(!readme.includes('四個分頁'), 'README 還寫著四個分頁');
});

test('README 的分頁順序和 menu.js 的 TAB_PAGES 一致（角色、物品、任務、地圖、設定）', () => {
  const menuJs = readFileSync(new URL('../menu.js', import.meta.url), 'utf8');
  assert.ok(/TAB_PAGES = \['profile', 'storage', 'journal', 'map', 'settings', 'dev'\]/.test(menuJs), 'menu.js 的 TAB_PAGES 順序變了，請先確認');
  assert.ok(readme.includes('角色、物品、任務、地圖、設定'), 'README 的分頁順序和 TAB_PAGES 不一樣');
});

test('README 檔案表有 pages/character.js，而且檔案存在', () => {
  assert.ok(readme.includes('`pages/character.js`'), 'README 檔案表沒有 pages/character.js');
  assert.ok(existsSync(new URL('../pages/character.js', import.meta.url)), 'pages/character.js 不存在');
});

test('INTERFACE 實作狀態表列分頁的那一列有角色頁', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('分頁') && l.includes('設定頁的存檔行'));
  assert.ok(row, '§8 沒有列分頁的那一列');
  assert.ok(row.includes('角色'), '§8 列分頁的那一列沒有角色頁（只寫了物品、任務、地圖）');
});

// ---- 樓層照做哪些設定：uses_settings、選單標示、嵌入舊頁 ----

test('§2 描述檔表有 uses_settings 那一列，標草案，寫明可以寫在樓層或場景', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('`uses_settings`'));
  assert.ok(row && row.includes('草案'), '§2 描述檔表沒有 uses_settings 的草案列');
  const s = sec('## 2. 樓層描述檔', '## 3.');
  assert.ok(s.includes('`scenes[id]`') && s.includes('uses_settings'), '§2 的場景欄位沒有 uses_settings');
  assert.ok(s.includes('空陣列') && s.includes('場景'), '§2 沒有寫場景有寫就用場景的（場景寫空陣列也算有寫）');
});

test('§2 寫出可以列的六個鍵（照程式的順序），以及不認得的鍵只提醒、格式錯檢查不過', () => {
  const s = sec('## 2. 樓層描述檔', '## 3.');
  assert.ok(s.includes('`quality`、`observeMode`、`minimap`、`audioMuted`、`audioEffects`、`audioAmbient`'), '§2 沒有照順序列出六個鍵');
  assert.ok(s.includes('skipIntro') && s.includes('reduceMotion') && s.includes('escMode'), '§2 沒有說主程式自己處理的三個不用列');
  assert.ok(s.includes('提醒') && s.includes('檢查不過'), '§2 沒有寫不認得的鍵只提醒、格式錯會檢查不過');
});

test('§4.6 寫清楚沒有用到的項目會變淡、加「這一層沒有用到」，值照樣可以改、照樣會存、照樣會通知', () => {
  const s = sec('### 4.6', '### 4.7');
  assert.ok(s.includes('這一層沒有用到'), '§4.6 沒有「這一層沒有用到」');
  assert.ok(s.includes('值照樣可以改') && s.includes('照樣會存') && s.includes('照樣會通知'), '§4.6 沒有寫值照樣改、存、通知');
});

test('§4.6 寫出永遠不標的是略過登入動畫和減少動態效果，以及為什麼（主程式自己照做）', () => {
  const s = sec('### 4.6', '### 4.7');
  assert.ok(s.includes('永遠不標'), '§4.6 沒有「永遠不標」');
  assert.ok(s.includes('略過登入動畫') && s.includes('減少動態效果'), '§4.6 沒有列出永遠不標的項目');
});

test('README 設定表有「選單會標嗎」一欄，略過登入動畫和減少動態效果寫不標，畫質寫會標', () => {
  assert.ok(readme.includes('選單會標'), 'README 設定表沒有「選單會標嗎」一欄');
  assert.ok(readmeLine('`skipIntro`').includes('不標'), 'README 的略過登入動畫那一列沒寫不標');
  assert.ok(readmeLine('`reduceMotion`').includes('不標'), 'README 的減少動態效果那一列沒寫不標');
  assert.ok(readmeLine('`quality`').includes('會標'), 'README 的畫質那一列沒寫會標');
});

test('§7 寫嵌入的舊頁拿不到設定、六項一律標、說明「這一頁用它自己的設定」，mount 回傳 kind: legacy-frame（草案）', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes('這一頁用它自己的設定'), '§7 沒有那一句說明');
  assert.ok(s.includes("kind: 'legacy-frame'") && s.includes('草案'), '§7 沒有寫 kind: legacy-frame（草案）');
  assert.ok(s.includes('拿不到設定') || s.includes('收不到主程式的設定'), '§7 沒有說嵌入的舊頁拿不到設定');
});

test('§4.6 有「樓層怎麼照做一個設定」的步驟，用畫質當例子，寫到讀值、訂閱、解除交給 scope、settings 是選用的', () => {
  const s = sec('### 4.6', '### 4.7');
  assert.ok(s.includes('樓層怎麼照做'), '§4.6 沒有「樓層怎麼照做」');
  assert.ok(s.includes('畫質') && s.includes('onChange') && s.includes('scope'), '§4.6 的例子沒有畫質、onChange、scope');
  assert.ok(s.includes('選用'), '§4.6 沒有說 settings 是選用的服務');
});

test('§8 實作狀態表有 uses_settings 和選單標示的草案列，還有 kind: legacy-frame 的草案列', () => {
  // 只看 §8 的表：§2 的 renderer 那一列也寫了 legacy-frame，不能拿來當 §8 的列
  const rows = sec('## 8. 實作狀態', '@@沒有這一段@@').split('\n').filter((l) => l.startsWith('|'));
  const usesRow = rows.find((l) => l.includes('uses_settings'));
  assert.ok(usesRow && usesRow.includes('草案'), '§8 沒有 uses_settings 的草案列');
  const legacyRow = rows.find((l) => l.includes('legacy-frame'));
  assert.ok(legacyRow && legacyRow.includes('草案'), '§8 沒有 kind: legacy-frame 的草案列');
});

test('README 系統選單那一段寫出設定頁會標出這一層沒有用到的項目', () => {
  const s = readme.slice(readme.indexOf('## 系統選單'), readme.indexOf('## ', readme.indexOf('## 系統選單') + 5));
  assert.ok(s.includes('這一層沒有用到'), 'README 的系統選單沒有提到「這一層沒有用到」');
});

// ---- 存檔位置、矮畫面的結果顯示 ----

test('存檔的場景和安全點不寫成 progression.scene、progression.safe_point，記在全域的 progression.resume，不再說放在世界資料底下', () => {
  assert.ok(!doc.includes('`progression.scene`'), 'INTERFACE 還寫著 progression.scene');
  assert.ok(!doc.includes('`progression.safe_point`'), 'INTERFACE 還寫著 progression.safe_point');
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('`progression.resume`'), '§5 沒有寫場景和安全點記在 progression.resume');
  assert.ok(!s.includes('`floor080_world.shell'), '§5 還寫著第 80 層的世界資料底下有 shell');
});

test('README 寫頁尾藏起來時結果改顯示在狀態列（內容區前面），不再寫看不到結果', () => {
  assert.ok(!readme.includes('看不到結果'), 'README 還寫著看不到結果');
  assert.ok(readme.includes('狀態列'), 'README 沒有寫頁尾藏起來時結果顯示在狀態列');
});

test('README 的開發分頁那一段寫了天氣和節日那一區', () => {
  assert.ok(readmeLine('轉移門清單').includes('天氣和節日'), 'README 開發分頁沒有寫天氣和節日');
});

test('§2 描述檔欄位表有 almanac 那一列，標草案', () => {
  const rows = sec('## 2. 樓層描述檔', '## 3.').split('\n').filter((l) => l.startsWith('|') && l.includes('`almanac`'));
  assert.ok(rows.length >= 1, '§2 的描述檔欄位表沒有 almanac');
  assert.ok(rows[0].includes('草案'), 'almanac 那一列沒有草案');
});

test('§4 卸載後的表有 almanac 的 now、subscribe、override 三列，寫明卸載後的行為', () => {
  const t = sec('## 4. 服務', '### 4.1');
  assert.ok(t.includes('`almanac.now()`'), '§4 的表沒有 almanac.now()');
  assert.ok(t.includes('`almanac.subscribe`'), '§4 的表沒有 almanac.subscribe');
  assert.ok(t.includes('`almanac.override`'), '§4 的表沒有 almanac.override');
});

// ---- Esc 的情況 ----

test('§4 的 Esc 寫了五種情況：組字或修飾鍵、畫布、樓層元素（可編輯與否）、容器外、場景容器是哪個元素', () => {
  const s = sec('- **Esc**：', '- 桌面上，畫布有焦點');
  for (const word of ['組字', 'Ctrl', 'Alt', 'Meta', '場景容器', '#scene-host', '焦點在場景容器外面', 'preventDefault', '核取方塊', '自己的面板']) {
    assert.ok(s.includes(word), `Esc 那一段沒有「${word}」`);
  }
});

test('Esc 那一段不再寫「畫布沒焦點時主程式直接開系統選單」這句舊話', () => {
  const s = sec('- **Esc**：', '- 桌面上，畫布有焦點');
  assert.ok(!s.includes('畫布沒焦點'), 'Esc 那一段還寫著畫布沒焦點');
  assert.ok(!s.includes('主程式直接開系統選單。') || s.includes('焦點在場景容器外面'), 'Esc 那一段還用舊的直接開選單寫法');
});

test('曆書的 override 寫了 fadeS：0 是馬上切換，沒寫用 20 秒，壞的值當沒寫並記警告', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('fadeS'), '§4.7 沒有 fadeS');
  assert.ok(s.includes('馬上切換'), '§4.7 沒有寫 0 是馬上切換');
  assert.ok(s.includes('20 秒'), '§4.7 沒有寫預設 20 秒');
  assert.ok(s.includes('警告'), '§4.7 沒有寫壞的值會記警告');
});

test('曆書開著時，壞的暫時天氣會被拿掉（從最後加的那一筆開始），拿掉的那幾筆解除函式沒有作用，now() 不會因此變成 null', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('最後加的'), '§4.7 沒有寫從最後加的那一筆開始拿掉');
  assert.ok(s.includes('拿掉'), '§4.7 沒有寫拿掉');
  assert.ok(s.includes('解除函式') && s.includes('沒有作用'), '§4.7 沒有寫被拿掉的那幾筆解除函式沒有作用');
});

test('§4.7 寫了 now() 什麼時候是 null（關掉時，或算不出來而且還沒有算出過快照），範例讀快照前先檢查', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('還沒有算出過'), '§4.7 沒有寫算不出來且還沒有快照時 now() 是 null');
  assert.ok(s.includes('先檢查'), '§4.7 沒有寫讀 now() 的結果之前要先檢查');
  assert.ok(s.includes('if (!snap)'), '§4.7 的範例沒有先檢查 snap 是不是 null');
});

test('§4.7 寫了 window.__shell.almanac 和開發分頁讀目前場景的那一份，看得到劇情天氣，預報不把暫時天氣算進去', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('window.__shell.almanac'), '§4.7 沒有提 window.__shell.almanac');
  assert.ok(s.includes('開發分頁'), '§4.7 沒有提開發分頁');
  assert.ok(s.includes('劇情'), '§4.7 沒有寫來源顯示「劇情」');
  assert.ok(s.includes('不把暫時天氣'), '§4.7 沒有寫預報不把暫時天氣算進去');
});

// ---- 換層的寫入階段、存檔欄位路徑、儲存出問題、嵌入舊頁的輸入 ----

test('§5 第 7 步不再寫「仍是最新的請求，才更新網址和標題」，只有交出操作和焦點才看是不是最新的', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(!s.includes('而且這仍然是最新的請求，才更新目前場景、網址、標題'), '§5 還寫著網址和標題要等最新的請求才更新');
  assert.ok(s.includes('才交出操作並嘗試聚焦'), '§5 沒有把交出操作和焦點單獨寫出來');
});

test('§5 分開寫寫入之前、寫入中（寫成功、寫失敗）的差別，被取代的那一列只限寫入之前', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const word of ['寫入之前', '寫入中', '寫成功', '寫失敗']) {
    assert.ok(s.includes(word), `§5 沒有「${word}」`);
  }
  const row = s.split('\n').find((l) => l.startsWith('|') && l.includes('被更新的請求取代'));
  assert.ok(row && row.includes('寫入之前'), '§5 的「被更新的請求取代」那一列沒有限定在寫入之前');
});

test('文件寫的續玩位置欄位和例子（第 80 層的小院），和換層提交實際寫進記憶體後端的一致', async () => {
  const { createSaveService } = await import('../services/save.js');
  const { memoryAdapter } = await import('../../aincrad-save/save.js');
  const adapter = memoryAdapter();
  const save = createSaveService({ adapter, handle: () => 'Tester', channel: null, log: { warn() {} } });
  try {
    assert.deepEqual(await save.commitTravel(80, 'yard', 'yard-gate'), { ok: true, persistent: true });
    const stored = JSON.parse(adapter.map.get('main'));
    assert.equal(stored.progression.current_floor, 80);
    assert.deepEqual(stored.progression.resume, { floor: 80, scene: 'yard', safe_point: 'yard-gate' });
    assert.equal(stored.floor080_world, undefined);
  } finally {
    save.close?.();
  }
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('`progression.resume`'), '§5 沒有寫 progression.resume');
  assert.ok(s.includes("`{ floor: 80, scene: 'yard', safe_point: 'yard-gate' }`"), '§5 的例子沒有寫第 80 層小院的完整內容');
});

test('§5 寫明續玩位置只有一格、網址沒有寫樓層時主程式開機才讀它、舊的 world.shell 不再更新也不讀不清', () => {
  const s = sec('## 5. 換層', '## 6.');
  const line = s.split('\n').find((l) => l.includes('`progression.resume`'));
  assert.ok(line, '§5 沒有講 progression.resume 的那一條');
  for (const word of ['只有一格', '不再寫樓層私有的', '網址沒有寫樓層時', '預設入口', '不再更新', '不讀', '不清']) {
    assert.ok(line.includes(word), `§5 續玩位置那一條沒有「${word}」`);
  }
  assert.ok(line.includes('`floor<樓層>_world.shell`'), '§5 沒有寫舊版的欄位路徑');
  assert.match(line.replaceAll('**', ''), /網址沒有寫樓層時才讀這個欄位和 `progression\.current_floor`/);
  for (const old of ['還不會讀', '讀取是還沒做的功能']) assert.ok(!line.includes(old), `§5 續玩位置那一條還寫著舊的說法「${old}」`);
  assert.ok(!line.includes('暫時的位置'), '§5 還寫著「暫時的位置」');
});

test('INTERFACE 整份不再說場景和安全點放在世界資料的 shell 底下；實作狀態表寫 progression.resume 已實作、開機時讀續玩位置也已實作', () => {
  assert.ok(!/世界資料的 `shell` 底下/.test(doc), 'INTERFACE 還寫著場景和安全點放在世界資料的 shell 底下');
  const rows = doc.split('\n').filter((l) => l.startsWith('|'));
  const written = rows.find((l) => l.includes('`progression.resume`'));
  assert.ok(written, '實作狀態表沒有 progression.resume 那一列');
  assert.ok(written.includes('已實作') && !written.includes('只寫'), '實作狀態表 progression.resume 那一列要寫已實作、不再寫只寫');
  const read = rows.find((l) => l.includes('開機時讀續玩位置'));
  assert.ok(read && read.includes('已實作') && read.includes('TRIAL_DEFAULT_FLOOR'), '實作狀態表沒有把「開機時讀續玩位置」列成已實作');
  assert.match(read, /網址沒有寫樓層時，照存檔的目前樓層和續玩位置進場.*沒有存檔進 `TRIAL_DEFAULT_FLOOR`/);
  assert.ok(!rows.some((l) => l.includes('續玩位置') && l.includes('尚未實作')), '實作狀態表還有續玩位置列成尚未實作');
  assert.ok(!doc.includes('一律進描述檔的 `entry`'), 'INTERFACE 還寫著沒指定場景一律進描述檔的 entry');
});

test('README 的存檔服務那一列：續玩位置記在 progression.resume、開機時網址沒有寫樓層才讀，兩份文件都不再說放在世界資料的 shell 底下', () => {
  for (const [name, text] of [['INTERFACE', doc], ['README', readme]]) {
    assert.ok(!/世界資料的 `shell` 底下/.test(text), `${name} 還寫著場景和安全點放在世界資料的 shell 底下`);
  }
  const row = readme.split('\n').find((l) => l.startsWith('|') && l.includes('`services/save.js`'));
  assert.ok(row, 'README 沒有 services/save.js 那一列');
  assert.ok(row.includes('`progression.resume`'), 'README 的 services/save.js 那一列沒有寫 progression.resume');
  assert.ok(row.includes('開機時') && row.includes('`resumeInfo`'), 'README 的 services/save.js 那一列沒有寫開機時讀續玩位置（resumeInfo）');
  assert.match(row, /開機時網址沒有寫樓層才讀它和目前樓層/);
  for (const old of ['還不會讀', '目前只寫']) assert.ok(!row.includes(old), `README 的 services/save.js 那一列還寫著舊的說法「${old}」`);
  assert.ok(!row.includes('暫時的做法'), 'README 的 services/save.js 那一列還寫著暫時的做法');
});

test('INTERFACE 和 README 都不再寫 progression.scene、progression.safe_point', () => {
  for (const [name, text] of [['INTERFACE', doc], ['README', readme]]) {
    assert.ok(!text.includes('progression.scene'), `${name} 還寫著 progression.scene`);
    assert.ok(!text.includes('progression.safe_point'), `${name} 還寫著 progression.safe_point`);
  }
});

test('README 寫頁尾藏起來時，結果顯示在內容區上方的狀態列', () => {
  assert.ok(readme.includes('內容區上方的狀態列'), 'README 沒有寫在內容區上方的狀態列');
});

test('README 寫登入畫面會照靜音設定', () => {
  assert.ok(readme.split('\n').some((l) => l.includes('登入') && l.includes('靜音')), 'README 沒有寫登入畫面會照靜音設定');
});

test('README 的換層說明有「已經開始寫安全點」的例外：寫入開始之後，新的請求不會中止它', () => {
  assert.ok(readme.includes('已經開始寫安全點'), 'README 沒有寫已經開始寫安全點的例外');
  assert.ok(readme.includes('不會中止'), 'README 沒有寫新的請求不會中止它');
});

test('§3 寫 mount 回傳不合格時，照一般的失敗流程清理一次（先撤授權、送取消、再 unmount 一次），不再寫「有 unmount 的先呼叫它」', () => {
  const s = sec('## 3. 樓層模組', '## 4.');
  assert.ok(!s.includes('有 `unmount` 的會先被呼叫'), '§3 還寫著有 unmount 的會先被呼叫');
  assert.ok(s.includes('照一般的失敗流程'), '§3 沒有寫照一般的失敗流程');
  assert.ok(s.includes('撤銷存檔授權') && s.includes('只呼叫一次'), '§3 沒有寫先撤銷存檔授權、unmount 只呼叫一次');
});

test('§5 寫測試用的換層入口對任何參數都回 true 或 false，不會被拒絕；不認得的目的地顯示提示，文字最長 40 字', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('任何參數') && s.includes('不會被拒絕'), '§5 沒有寫對任何參數都回布林、不會被拒絕');
  assert.ok(s.includes('這個目的地還沒登錄') && s.includes('unknown-destination'), '§5 沒有寫未登錄的提示和 unknown-destination');
  assert.ok(s.includes('40 字') && s.includes('（無法顯示）'), '§5 沒有寫文字最長 40 字和無法顯示的占位文字');
});

test('§4.4 寫儲存出問題時整個分頁改用同一份記憶體、persistent 變 false、玩家會看到提示，並寫出兩種通知的形狀', () => {
  const s = sec('### 4.4 `save`', '### 4.5');
  assert.ok(s.includes('整個分頁') && s.includes('記憶體'), '§4.4 沒有寫整個分頁改用記憶體');
  assert.ok(s.includes("`{ name: 'storage', floor: null, persistent: false }`"), '§4.4 沒有寫 storage 通知的形狀');
  assert.ok(s.includes("`{ name: 'external', floor: null }`"), '§4.4 沒有寫 external 通知的形狀');
  assert.ok(s.includes('主程式已經提示'), '§4.4 沒有寫樓層不用自己再提示');
});

test('README 寫匯出備份後，能不能還原要分開講，檔太大或版本不同時選單會明講', () => {
  assert.ok(readme.includes('太大') && readme.includes('沒辦法還原'), 'README 沒有寫檔太大時選單會明講不能還原');
});

test('§7 有「接入條件」一節：寫主程式保證什麼、不保證什麼，舊頁收 type input 的 active 通知，收到 false 就停手', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes("type: 'input'") && s.includes('active: false') && s.includes('active: true'), '§7 沒有寫 input 通知的格式');
  assert.ok(s.includes('接入條件'), '§7 沒有接入條件一節');
  assert.ok(s.includes('主程式保證') && s.includes('主程式不保證'), '§7 沒有分開寫保證和不保證');
  assert.ok(s.includes('主程式的畫面蓋著時'), '§7 沒有寫沒接通知的舊頁仍可能收到按鍵');
});

test('§4.7 寫曆書的回呼規則：連續 10 輪的上限、同一輪的順序、哪些欄位變了會通知（含 fadeS、shown，不含 ms、untilMs）', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('連續 10 輪'), '§4.7 沒有寫連續 10 輪的上限');
  assert.ok(s.includes('同一輪') && s.includes('最新'), '§4.7 沒有寫同一輪的順序和最後一份是最新的');
  assert.ok(s.includes('`fadeS`') && s.includes('`shown`'), '§4.7 的會通知欄位沒有 fadeS 和 shown');
  assert.ok(s.includes('`ms`') && s.includes('`untilMs`') && s.includes('不通知'), '§4.7 沒有寫 ms、untilMs 變了不通知');
});

test('§8 實作狀態表有 type input 的操作權通知那一列，標草案', () => {
  const rows = sec('## 8. 實作狀態', '@@沒有這一段@@').split('\n').filter((l) => l.startsWith('|'));
  const row = rows.find((l) => l.includes("type: 'input'"));
  assert.ok(row && row.includes('草案'), '§8 沒有 type input 的草案列');
});

// ---- 文件不提第 7 層 ----

test('INTERFACE 全文不能出現「第 7 層」（登錄表已無第 7 層，PR 版只有第 80 層）', () => {
  assert.ok(!doc.includes('第 7 層'), 'INTERFACE 還提到第 7 層');
});

// ---- 登入靜音的說明一致，舊頁的接入要求 ----

const MUTE_SENTENCE = '主程式啟動登入畫面時會傳入靜音設定。遊戲內的聲音由各場景決定要不要照做，嵌入的舊頁用它自己的設定。';

test('README 和 INTERFACE 都寫同一句登入靜音的說明', () => {
  assert.ok(readme.includes(MUTE_SENTENCE), 'README 沒有統一的登入靜音說明');
  assert.ok(doc.includes(MUTE_SENTENCE), 'INTERFACE 沒有統一的登入靜音說明');
});

test('README 的靜音那一列不再只寫「只存、只通知」，INTERFACE 的「其他的鍵」段有登入靜音的例外', () => {
  const row = readmeLine('`audioMuted`');
  assert.ok(row && !row.includes('只存、只通知'), 'README 的靜音那一列還只寫「只存、只通知」');
  assert.ok(doc.includes('除了 `audioMuted`'), 'INTERFACE 的「其他的鍵主程式只存、只通知」沒有提登入靜音的例外');
});

test('§7 的舊頁配合寫成「要接入就必須做到」的接入要求', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes('要接入就必須做到'), '§7 沒有寫要接入就必須做到');
  assert.ok(s.includes('一開始就當作沒有操作權'), '§7 沒有寫一開始就當作沒有操作權');
  assert.ok(s.includes('頁面重新載入') && s.includes('沒有操作權'), '§7 沒有寫重新載入後一樣先當作沒有操作權');
});

test('§7 寫只接受來源、上層視窗、格式、版本都對的通知，以及 active false 和 true 各要做的事', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  for (const word of ['來源', '上層視窗', '版本', 'active: false', 'active: true', '按住']) {
    assert.ok(s.includes(word), `§7 的接入要求沒有「${word}」`);
  }
});

test('§7 寫清界線：主程式擋得住不搶焦點的舊頁；會一直搶焦點又不理通知的頁，主程式擋不住，維持獨立入口；這個通知不能拿來判斷離場或存檔', () => {
  const s = sec('## 7. 嵌入舊頁', '## 8.');
  assert.ok(s.includes('擋不住') && s.includes('維持獨立入口'), '§7 沒有寫擋不住的頁維持獨立入口');
  assert.ok(s.includes('不能拿來判斷'), '§7 沒有寫通知不能拿來判斷離場或存檔');
});

test('README 講接入舊頁的地方加一句指到 INTERFACE 的接入要求', () => {
  assert.ok(readme.includes('接入要求'), 'README 沒有指到接入要求');
});

test('§3 寫 mount() 回傳的物件只在回傳的那一刻讀一次，事後改屬性沒有用，讀不到的其他四個照常進場並記警告', () => {
  const s = sec('## 3. 樓層模組', '## 4.');
  assert.ok(s.includes('只在 `mount()` 回傳的那一刻讀一次'), '§3 沒有寫只在回傳那一刻讀一次');
  assert.ok(s.includes('事後改這些屬性沒有用'), '§3 沒有寫事後改屬性沒有用');
  for (const word of ['beforeUnmount', 'focus', 'debug', 'kind']) {
    assert.ok(s.includes(word), `§3 讀取清單沒有 ${word}`);
  }
  assert.ok(s.includes('照常進場') && s.includes('主控台'), '§3 沒有寫其他四個讀不到時照常進場並記警告');
});

test('§4 的 Esc 寫了 Shadow DOM 的兩種情況，以及整套規則只在呼叫過 bindCanvas 之後才適用', () => {
  const s = sec('- **Esc**：', '- 桌面上，畫布有焦點');
  for (const word of ['開放式', '封閉式', 'preventDefault', 'bindCanvas', '沒有綁畫布']) {
    assert.ok(s.includes(word), `§4 的 Esc 沒有「${word}」`);
  }
});

test('§5 寫 window.__shell.travel 只吃兩個參數，多的忽略；「任何參數」指的是這兩個', () => {
  const s = sec('## 5. 換層', '## 6.');
  assert.ok(s.includes('只吃兩個參數') && s.includes('多的忽略'), '§5 沒有寫只吃兩個參數、多的忽略');
});

test('測試檔結尾不能有多的空白行（git diff --check 會報）', async () => {
  const { readFileSync: read2 } = await import('node:fs');
  const text = read2(fileURLToPath(import.meta.url), 'utf8');
  assert.ok(!/\r?\n[ \t]*\r?\n$/.test(text), '測試檔結尾有多的空白行');
});

test('§4.6 的設定段只寫一次「舊頁用它自己的設定」，沒有重複的同義句', () => {
  const s = sec('### 4.6', '## 5.');
  const hits = s.match(/(用它自己的設定|它用自己的設定)/g) ?? [];
  assert.equal(hits.length, 1, `§4.6 出現了 ${hits.length} 次舊頁用自己設定的句子`);
});

test('嵌入舊頁那一節有「子頁自己回報載入完成」段落：訊息的樣子、readyMessage 怎麼開、範例、標草案', () => {
  const s = sec('## 7.', '## 8.');
  assert.ok(s.includes('子頁自己回報載入完成'), '§7 沒有這個段落');
  for (const word of ["'aincrad-shell-frame'", "type: 'ready'", 'readyMessage', 'readyMessage: true', 'window.parent.postMessage', "'*'", 'event.source', "'null'", '草案', 'failedWhen']) {
    assert.ok(s.includes(word), `§7 的這個段落沒有「${word}」`);
  }
  assert.ok(/readyMessage[^\n]*\|/.test(s), '§7 的參數表沒有 readyMessage 這一列');
});

test('實作狀態表有一列寫子頁用 postMessage 回報載入完成，標草案', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('readyMessage'));
  assert.ok(row && row.includes('草案'), '§8 沒有 readyMessage 的草案列');
});

test('子頁回報那一段寫清楚：來源要完全相符才算就緒、null 來源只供檢視不再等、failedWhen 丟錯先不下結論、三種來源的範例', () => {
  const s = sec('## 7.', '## 8.');
  for (const word of ['完全等於頁框網址的來源', '不算就緒，也不再等', '只供檢視', '這一輪不下結論', '同一個來源', '不同來源', '被隔離的頁面', 'SHELL_ORIGIN', '不是子頁自己的來源']) {
    assert.ok(s.includes(word), `§7 的子頁回報段落沒有「${word}」`);
  }
});

test('子頁回報那一段寫清楚：回報只對送出它的那份文件有效、重新整理後作廢、隔離頁知道來源時優先指定；不再有 load 之後再送的建議和不保證的說法', () => {
  const s = sec('## 7.', '## 8.');
  for (const word of ['回報只對送出它的那一份文件有效', '重新整理', '作廢', '第一次 `load` 之前', '優先指定', '只有同來源', '馬上確定「只供檢視」', '不記錄進度', '主程式和子頁之間另外的確認方式', '等第一次 `load` 再判定', '若先逾時', '不是它下載的檔案', '依來源分開']) {
    assert.ok(s.includes(word), `§7 的子頁回報段落沒有「${word}」`);
  }
  for (const word of ['在自己的 `load` 事件之後再送', '不保證是同一份文件', '來源變成 `null`）時，只能當成「只供檢視」']) {
    assert.ok(!s.includes(word), `§7 的子頁回報段落不該再有「${word}」`);
  }
  // 三種範例各自留著呼叫的那一行
  assert.equal((s.match(/^reportReady\(\);$/gm) ?? []).length, 3, '三個範例最後都要呼叫 reportReady()');
});

test('換層一節寫明按下「重新載入」之後這一頁的行為：不再接受換層、排隊的請求失效、寫入照常收尾但不交出操作權、有「再試一次」', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['正在重新載入', '不再接受換層', '排隊中的換層請求', '失效', '不交出操作權', '再試一次', '沒有取消']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
  assert.equal(s.includes('排隊中的換層請求會被丟掉'), false, '舊的說法（沒有真的做到）要改掉');
});

test('lastTravel 的狀態清單列了 leaving，並說明是按下「重新載入」之後', () => {
  const line = doc.split('\n').find((l) => l.includes('window.__shell.lastTravel') && l.includes('status'));
  assert.ok(line && line.includes("'leaving'"), 'lastTravel 的狀態清單沒有 leaving');
  assert.ok(line.includes('重新載入'), '沒有說明 leaving 是按下重新載入之後');
});

test('換層一節寫明按下「重新載入」先嘗試把網址換成目的地；更新成功後瀏覽器重新整理也去目的地，更新失敗時請按「再試一次」', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['先嘗試把目前網址換成目的地', '網址更新成功後', '用瀏覽器重新整理', '若網址更新失敗', '請按畫面上的「再試一次」']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

test('換層一節寫明按下「重新載入」的當下排隊的請求就失效', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['按下的當下']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

test('換層一節寫明離開期間樓層呼叫 travel.request 回 false、不排計時器', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['`services.travel.request` 直接回 `false`', '不排計時器']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

test('換層一節寫明已經收掉的「重新載入」按鈕不能再讓這一頁離開', () => {
  const s = sec('## 5. 換層', '## 6.');
  for (const phrase of ['已經收掉的「重新載入」按鈕']) {
    assert.ok(s.includes(phrase), `§5 沒有寫「${phrase}」`);
  }
});

// ---- legacy_skip_login：登入出錯時單層網址帶的參數 ----
test('§2 描述檔表有 legacy_skip_login 那一列，標草案，寫明只用在登入出錯的畫面、沒宣告的樓層網址不變', () => {
  const row = doc.split('\n').find((l) => l.startsWith('|') && l.includes('`legacy_skip_login`'));
  assert.ok(row && row.includes('草案'), '§2 描述檔表沒有 legacy_skip_login 的草案列');
  const s = sec('## 2. 樓層描述檔', '## 3.');
  const at = s.indexOf('- `legacy_skip_login`');
  assert.ok(at >= 0, '§2 沒有 legacy_skip_login 的說明段');
  const para = s.slice(at);
  assert.ok(para.includes('登入出錯') && para.includes('開原本的單層網址'), '§2 沒有寫只用在登入出錯的畫面');
  assert.ok(para.includes('沒宣告') && para.includes('不變'), '§2 沒有寫沒宣告的樓層網址不變');
  assert.ok(para.includes('非空字串') && para.includes('檢查不過'), '§2 沒有寫形狀規則');
});

test('§8 實作狀態表有 legacy_skip_login 的草案列', () => {
  const rows = sec('## 8. 實作狀態', '@@沒有這一段@@').split('\n').filter((l) => l.startsWith('|'));
  const row = rows.find((l) => l.includes('legacy_skip_login'));
  assert.ok(row && row.includes('草案'), '§8 沒有 legacy_skip_login 的草案列');
});

test('README 的 boot-login.js 那一列寫出登入出錯時單層網址套用樓層宣告的參數', () => {
  const row = readme.split('\n').find((l) => l.startsWith('|') && l.includes('`boot-login.js`'));
  assert.ok(row && row.includes('legacy_skip_login'), 'README 沒有寫 legacy_skip_login');
});

test('frame.onFrame：dt 上限寫 0.05，不再寫 0.1；說明給的是實際經過的時間、固定步長由樓層自己做', () => {
  const part = section('### 4.2 `frame`', '### 4.3');
  assert.ok(part.includes('0.05'), '§4.2 沒有寫 0.05');
  assert.ok(!part.includes('0.1'), '§4.2 還有 0.1');
  assert.match(part, /實際經過的時間/);
  assert.match(part, /固定步長的物理由樓層自己做/);
});

test('描述檔的 title_en：樓層和場景各有一列，寫明選填、主程式現在還沒有拿它顯示任何東西', () => {
  const part = section('## 2. 樓層描述檔', '## 3.');
  const floorRow = part.split('\n').find((l) => l.startsWith('| `title_en`'));
  const sceneLine = part.split('\n').find((l) => l.trim().startsWith('- `title_en`'));
  for (const [label, line] of [['樓層', floorRow], ['場景', sceneLine]]) {
    assert.ok(line, `§2 沒有${label}層級的 title_en`);
    assert.match(line, /還沒有拿它顯示任何東西/, `${label}的 title_en 沒寫還沒有用來顯示`);
    assert.match(line, /非空字串/, `${label}的 title_en 沒寫格式`);
  }
  assert.match(floorRow, /\|\s*否\s*\|/, '樓層的 title_en 要標選填');
  assert.match(sceneLine, /選用/, '場景的 title_en 要標選用');
});

test('INTERFACE 第 6 節：路石快捷傳送的清單名稱是 waystone-travel，對照表在 SHARED_DIR_NAMES，舊名字 travel 還認得並提醒', () => {
  const section = doc.slice(doc.indexOf('## 6.'), doc.indexOf('## 7.'));
  assert.ok(section.includes('`waystone-travel`'), '沒寫新名字');
  assert.ok(section.includes('SHARED_DIR_NAMES'), '沒寫對照表');
  const old = section.split('\n').find((l) => l.includes('舊名字') && l.includes('`travel`'));
  assert.ok(old, '沒寫舊名字 travel');
  assert.match(old, /認得/);
  assert.match(old, /提醒/);
});

test('共用系統分三類：玩法和資料型的要樓層有放資料才接上；系統選單是固定的那幾頁，樓層的商店不佔頁籤', () => {
  const doc = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8');
  assert.ok(doc.includes('樓層有放對應的資料才接上'), '沒有寫玩法和資料型系統要樓層有放資料才接上');
  assert.ok(!doc.includes('預設都接上') && !doc.includes('就是清單上的全部接上'), '還留著「預設都接上」的舊說法');
  assert.ok(doc.includes('系統選單是固定的那幾頁，每一層都一樣。'), '沒有寫系統選單是固定的那幾頁');
  assert.ok(doc.includes('不佔選單的頁籤') && doc.includes('提供玩法邏輯，不含畫面。入口和畫面由樓層自己做。'), '沒有寫樓層的商店不佔頁籤、共用模組不含畫面');
});

test('切回分頁時 dt 怎麼重新起算寫了；改名之後 context.shared 只有新名字也寫了', () => {
  const doc = readFileSync(new URL('../INTERFACE.md', import.meta.url), 'utf8');
  assert.ok(doc.includes('收到切回來的通知之後，第一幀的 `dt` 是 0。瀏覽器如果在通知之前就先送出幀，那些幀照常算，各不超過 0.05。'), '沒有寫通知之前先送出幀的情況');
  assert.ok(!doc.includes('不保證把隱藏期間算進去'), '還留著舊的說法');
  assert.ok(doc.includes('交給場景的 `context.shared` 裡只有 `waystone-travel`，沒有 `travel`'), '沒有寫 context.shared 只有新名字');
  assert.ok(doc.includes('系統選單固定的那幾頁不看這些開關'), '沒有寫固定的選單頁不看開關');
});

test('§4.2 frame.onFrame：dt 的上下限和壞時間戳寫了；第二個參數照原樣交出', () => {
  const part = section('### 4.2 `frame`', '### 4.3');
  assert.match(part, /在 0 到 0\.05 之間/);
  assert.match(part, /不會是負的/);
  assert.match(part, /時間戳倒退或不是有限的數字時，那一幀的 `dt` 是 0/);
  assert.match(part, /照原樣交給訂閱者/);
});

test('§8 實作狀態的表有 title_en 那一列：檢查已實作、主程式還沒有拿它顯示任何東西', () => {
  const part = doc.slice(doc.indexOf('## 8.'));
  const row = part.split('\n').find((l) => l.startsWith('|') && l.includes('`title_en`'));
  assert.ok(row, '§8 的表沒有 title_en');
  assert.match(row, /非空字串/);
  assert.match(row, /還沒有拿它顯示任何東西/);
});

test('範例描述檔的 shared 註解寫明 waystone-travel 是鍵名、目錄是 docs/shared/travel/', () => {
  const src = readFileSync(new URL('../examples/floor-entry.js', import.meta.url), 'utf8');
  const line = src.split('\n').find((l) => l.includes('鍵名用共用目錄名'));
  assert.ok(line, '範例沒有鍵名的註解');
  assert.match(line, /鍵名是 `waystone-travel`，目錄是 `docs\/shared\/travel\/`/);
});

test('§4.7 回呼規則第一條不再說「這些動作等這一輪通知全部送完才生效」，改成改天氣排到下一輪、取消馬上生效、新訂閱當下收到快照', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('這些動作等這一輪通知全部送完才生效'), '§4.7 還寫著所有動作都等這一輪送完才生效');
  assert.ok(s.includes('等這一輪通知送完之後才算進下一輪'), '§4.7 沒有寫改天氣的效果排到下一輪');
  assert.ok(s.includes('取消訂閱馬上生效'), '§4.7 沒有寫取消訂閱馬上生效');
  assert.ok(s.includes('新訂閱的人當下收到一次目前的快照'), '§4.7 沒有寫新訂閱的人當下收到一次快照');
});

// ---- 介面文件跟上曆書的新規則 ----

test('INTERFACE 和 README 不再寫「塔的時間」「日本時間」，改寫塔內時間（UTC+9）', () => {
  for (const [name, text] of [['INTERFACE', doc], ['README', readme]]) {
    assert.ok(!text.includes('塔的時間'), `${name} 還寫著塔的時間`);
    assert.ok(!text.includes('日本時間'), `${name} 還寫著日本時間`);
  }
});

test('INTERFACE 第一次提到時間，寫出艾恩葛朗特標準時間（Aincrad Standard Time）和塔內時間（UTC+9）', () => {
  assert.ok(doc.includes('艾恩葛朗特標準時間（Aincrad Standard Time）'), 'INTERFACE 沒有寫正式名稱');
  assert.ok(doc.includes('塔內時間（UTC+9）'), 'INTERFACE 沒有寫塔內時間（UTC+9）');
});

test('§4.7 快照的節日欄位照程式：有 coreEndMs，沒有 fantasy（INTERFACE 和 README 都不再提 fantasy）', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('coreEndMs'), '§4.7 的快照格式沒有 coreEndMs');
  for (const [name, text] of [['INTERFACE', doc], ['README', readme]]) {
    assert.ok(!text.includes('fantasy'), `${name} 還提到 fantasy`);
  }
});

test('§4.7 寫節日的長度規則：從當天塔內 0 時開始，到最後一天的隔天 24 時結束，寫出理由和 UTC-12 到 UTC+14 的範圍', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  for (const word of ['隔天 24 時', '塔內 0 時', 'UTC-12', 'UTC+9', 'UTC+10', 'UTC+14', '1 到 5 小時']) {
    assert.ok(s.includes(word), `§4.7 的節日長度規則沒有「${word}」`);
  }
});

test('§4.7 列出九個預設節日的名稱（跨年、春節、清明、愚人節、端午、七夕、中秋、萬聖節、聖誕）', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  for (const name of ['跨年', '春節', '清明', '愚人節', '端午', '七夕', '中秋', '萬聖節', '聖誕']) {
    assert.ok(s.includes(name), `§4.7 沒有列出「${name}」`);
  }
});

test('§4.7 寫跨年煙火以塔內 1 月 1 日 0 時為準，不跟著延長', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('煙火') && s.includes('不跟著延長'), '§4.7 沒有寫跨年煙火不跟著延長');
});

test('§4.7 寫樓層自己加的節日不自動套延長規則，建議加 afterDays: 1', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('樓層自己加的節日') && s.includes('afterDays: 1'), '§4.7 沒有寫樓層自己加的節日的建議');
});

test('§4.7 寫萬聖節的月亮是暗紅色（sky.moonTint，血月），怎麼畫由天空決定', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('萬聖節') && s.includes('暗紅') && s.includes('moonTint'), '§4.7 沒有寫萬聖節血月');
});

test('README 的開發分頁和 INTERFACE 的 towerTime 說明，用詞跟著改成塔內時間', () => {
  assert.ok(readmeLine('天氣和節日').includes('塔內時間'), 'README 開發分頁的天氣和節日那一句沒有塔內時間');
  const tower = doc.split('\n').find((l) => l.startsWith('網址參數 `towerTime`'));
  assert.ok(tower && tower.includes('塔內時間'), 'INTERFACE 的 towerTime 說明沒有塔內時間');
});

test('曆書和天氣的程式註解不再寫日本時間（只改註解，檔案內容其他部分照舊）', () => {
  const files = [
    join(shellDir, 'services', 'almanac.js'),
    join(shellDir, '..', 'almanac', 'weather.js'),
    join(shellDir, '..', 'almanac', 'calendar.js'),
    join(shellDir, '..', 'almanac', 'compose.js'),
    join(shellDir, '..', 'almanac', 'lunar-table.js'),
  ];
  for (const file of files) {
    assert.ok(!readFileSync(file, 'utf8').includes('日本時間'), `${basename(file)} 的註解還寫著日本時間`);
  }
});

test('§4.7 事件那一段寫了：睡眠或背景期間已經開始又結束的節日和錯過的整點不補發，醒來只通知一次最新的狀態', () => {
  const section = almanacSection();
  const line = section.split('\n').find((l) => l.includes('睡眠')) ?? '';
  assert.ok(line, '4.7 要有一句講電腦睡眠或分頁在背景');
  assert.ok(line.includes('不會補發'), line);
  assert.ok(line.includes('節日') && line.includes('整點'), line);
  assert.ok(line.includes('最新的狀態'), line);
  assert.ok(line.includes('clock.hour'), '提醒不要拿 clock.hour 累計離線時數');
  assert.ok(section.indexOf(line) > section.indexOf('事件偵測的精度'), '放在事件那一段');
});

test('§4.7 事件：只送給事情發生之前就已經在的監聽者，晚加入的人從快照讀現況；同一個函式訂閱兩次是兩次登記', () => {
  const section = almanacSection();
  const rule = section.split('\n').find((l) => l.includes('晚加入')) ?? '';
  assert.ok(rule, '要有一句講晚加入的監聽者');
  assert.ok(rule.includes('之前就已經在') && rule.includes('快照') && rule.includes('不補'), rule);
  assert.ok(rule.includes('回呼裡'), '在回呼裡才新增的也一樣');
  const twice = section.split('\n').find((l) => l.includes('兩次登記')) ?? '';
  assert.ok(twice.includes('同一個函式') && twice.includes('取消'), '同一個函式訂閱兩次、取消再重訂的規則');
});

test('§4.7 節日的長度：寫了 hours 的自訂節日，coreEndMs 等於 endMs；UTC+9 以東含不是整點的時區', () => {
  const section = almanacSection();
  const hours = section.split('\n').find((l) => l.includes('hours') && l.includes('coreEndMs')) ?? '';
  assert.ok(hours, '要有一句講 hours 和 coreEndMs');
  assert.ok(/等於|就是/.test(hours) && hours.includes('endMs'), hours);
  assert.ok(section.includes('UTC+9:30'), '提到不是整點的 UTC+9:30');
});

test('§4.7 事件偵測的精度：60 秒是正常執行時的上限；睡眠醒來只比較最近兩份狀態、跨整段不補、時鐘倒退再跨可能重發', () => {
  const section = almanacSection();
  const precision = section.split('\n').find((l) => l.includes('事件偵測的精度')) ?? '';
  assert.ok(precision.includes('正常執行'), precision);
  const sleep = section.split('\n').find((l) => l.includes('睡眠')) ?? '';
  assert.ok(sleep.includes('最近兩份') || sleep.includes('睡前最後一份'), sleep);
  const back = section.split('\n').find((l) => l.includes('往回撥')) ?? '';
  assert.ok(back.includes('occurrence') && back.includes('重'), '時鐘往回撥再跨過邊界，同一個 occurrence 可能再發一次，領獎要自己記');
});

// ---- 曆書照樓層的天氣清單抽天氣 ----

test('§4.7 開頭：相同的時刻、樓層、種子、清單、設定和覆寫，每台電腦算出來一樣；不同樓層的天氣不一定相同，不再寫「所有人同時看到同樣的節日和天氣」', () => {
  const section = almanacSection();
  assert.ok(!section.includes('所有人同時看到同樣的節日和天氣'));
  const line = section.split('\n').find((l) => l.includes('相同的時刻')) ?? '';
  assert.ok(line.includes('相同的時刻') && line.includes('每台電腦') && line.includes('不同樓層的天氣不一定相同'), line);
});

test('§4.7 快照：kind 可能是 null，先看 kind、是 null 就看 shown 自己決定畫面；source 多一個 cycle（樓層清單）', () => {
  const section = almanacSection();
  const kind = section.split('\n').find((l) => l.startsWith('- `weather.kind`')) ?? '';
  assert.ok(kind.includes('`null`'), kind);
  const shown = section.split('\n').find((l) => l.startsWith('- `weather.shown`')) ?? '';
  assert.ok(shown.includes('原名') && shown.includes('`kind`') && shown.includes('`null`'), shown);
  assert.ok(!shown.includes('一律是 `null`'), 'shown 不再一律是 null');
  const source = section.split('\n').find((l) => l.startsWith('- `weather.source`')) ?? '';
  assert.ok(source.includes('`cycle`') && source.includes('樓層清單') && source.includes('`schedule`'), source);
  assert.ok(section.includes('先看 `kind`'), '寫清楚樓層該怎麼讀');
});

test('§4.7 天氣怎麼來：有清單的樓層照清單（30 分鐘一格），沒有的照季節排程，季節排程只排出晴、雨、雷雨', () => {
  const section = almanacSection();
  const line = section.split('\n').find((l) => l.includes('30 分鐘')) ?? '';
  assert.ok(line.includes('清單') && line.includes('季節排程') && line.includes('晴、雨、雷雨'), line);
  assert.ok(line.includes('雪') && line.includes('霧'), '雪和霧來自節日、樓層設定或劇情');
});

test('§4.7 設定：mode 的 tower、fixed、cycle 和預設，season 預設關；怎麼關', () => {
  const section = almanacSection();
  const mode = section.split('\n').find((l) => l.includes('mode') && l.includes('cycle') && l.includes('tower')) ?? '';
  assert.ok(mode.includes('預設') && mode.includes('fixed'), mode);
  const season = section.split('\n').find((l) => l.includes('season') && l.includes('預設')) ?? '';
  assert.ok(season.includes('關') && season.includes('true') && season.includes('倍'), season);
});

test('§4.7 愚人節：整段 4/1 0 時到 4/2 24 時每 2 分鐘換一次；有清單的樓層在自己的清單裡等機率跳，沒有的在晴、雨、雷雨之間跳；怎麼關', () => {
  const section = almanacSection();
  const line = section.split('\n').find((l) => l.includes('每兩分鐘重抽')) ?? '';
  assert.ok(line.includes('4/1') && line.includes('4/2') && line.includes('等機率') && line.includes('清單'), line);
  assert.ok(line.includes('晴、雨、雷雨') && line.includes('關'), line);
});

test('§4.7 指到 CYCLE.md 和曆書的 README；第 80 層登錄的是嵌入的城鎮頁加兩個測試場景', () => {
  const section = almanacSection();
  assert.ok(section.includes('docs/shared/almanac/CYCLE.md') && section.includes('docs/shared/almanac/README.md'));
  const line = section.split('\n').find((l) => l.includes('第 80 層')) ?? '';
  assert.ok(line.includes('城鎮') && line.includes('嵌入') && line.includes('收不到') && line.includes('兩個測試場景'), line);
});

test('§4.7 weather: false 的說法：不是只關節日的天氣，而是這一層整個變成固定的晴（連清單也不用）；要只關節日用 holidays', () => {
  const section = almanacSection();
  const lines = section.split('\n').filter((l) => l.includes('`weather: false`'));
  assert.ok(lines.length >= 1);
  assert.ok(lines.some((l) => l.includes('固定的晴') && l.includes('清單')), lines.join('\n'));
  // 「關掉節日」的那兩句不能再把 weather: false 當成只關節日的天氣的做法
  const holiday = section.split('\n').find((l) => l.startsWith('- 節日在清單之上')) ?? '';
  const fools = section.split('\n').find((l) => l.includes('每兩分鐘重抽')) ?? '';
  for (const line of [holiday, fools]) {
    assert.ok(line.includes('holidays'), line);
    assert.ok(!/(或|、)\s*`weather: false`\s*(關掉節日的天氣|。)/.test(line.replace('不是只關節日', '')), line);
  }
  assert.ok(fools.includes('強度'), '愚人節在清單裡抽到的強度用該種類的預設');
});

test('§4.7 適用條件：同一時刻大家算出來一樣要限定條件；劇情覆寫交還後回到當時該有的天氣；預報不看劇情和事件', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('同一時刻、同一層、同樣的設定，每台電腦算出來一樣'), '§4.7 還說同一時刻大家算出來一樣（沒限定條件）');
  assert.ok(s.includes('相同的時刻、樓層、種子、清單、設定和覆寫'), '§4.7 沒有限定條件');
  assert.ok(s.includes('解除覆寫後依當時仍生效的規則重算'), '§4.7 沒有寫解除覆寫後依當時仍生效的規則重算');
  assert.ok(s.includes('預報不計暫時覆寫'), '§4.7 沒有寫預報不計暫時覆寫');
});

test('§4.7 快照：節日指定天氣時 kind 有值、shown 是空值；愚人節從清單抽到的 source 也是 holiday，shown 有值、kind 可能是空值', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('節日指定一種天氣時'), '§4.7 沒有寫節日指定天氣時的 kind 和 shown');
  assert.ok(s.includes('愚人節從清單抽到的'), '§4.7 沒有寫愚人節從清單抽到的來源');
  assert.ok(!s.includes('來源是節日時'), '§4.7 還有「來源是節日時」這句（說法錯）');
});

test('§4.7 怎麼關掉：weather: false 寫成不用季節排程的天氣，不再寫「不要排程」', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('這一層不要排程的天氣'), '§4.7 還有「不要排程的天氣」');
  assert.ok(s.includes('不用季節排程的天氣'), '§4.7 沒有寫 weather: false 是不用季節排程的天氣');
});

test('§4.7 說明：端午和萬聖節只調整季節排程，六個預設節日合計 16 天會指定天氣，可能給出清單外的種類', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('端午和萬聖節只調整季節排程，照清單抽的樓層不受影響'), '§4.7 沒有寫端午和萬聖節的範圍');
  assert.ok(s.includes('指的是照清單抽的樓層（預設）') && s.includes("有清單但寫了 `mode: 'tower'` 的樓層，和沒有清單的樓層一樣"), '§4.7 沒有說明「有清單的樓層」指的是照清單抽的樓層');
  assert.ok(s.includes('六個預設節日合計 16 天會指定天氣，可能給出清單外的種類'), '§4.7 沒有寫 16 天的說明');
});

test('§4.7 訂閱者最後收到的那一份：取消又馬上重訂的唯一訂閱者也收得到之後的改變，不再寫成已知的例外', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('最後收到的一定是最新的那一份'));
  assert.ok(s.includes('通常最後收到的是最新的那一份'), '§4.7 沒有寫「通常最後收到的是最新的那一份」');
  assert.ok(!s.includes('已知的例外'), '§4.7 還有「已知的例外」');
  assert.ok(!s.includes('改變之後的那一份不會再送給它'), '§4.7 還說重訂的那一筆收不到之後的改變');
  assert.ok(s.includes('唯一的訂閱者在回呼裡取消又馬上重新訂閱也一樣：新的那一筆在第一次回呼裡要求的改變，之後也會送給它'), '§4.7 沒有寫重訂的那一筆也收得到之後的改變');
});

test('§4.7 最終快照：第 80 層的清單項目種類和強度都是空值；最終快照還要看節日、設定和覆寫；解除覆寫後重算；預報不計暫時覆寫', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('它的快照 `kind` 一直是 `null`'), '§4.7 還說第 80 層的 kind 一直是 null（與實測相反）');
  assert.ok(s.includes('第 80 層從現有清單抽到的項目，種類和強度都是空值。最終快照還要看節日、設定和覆寫。解除覆寫後依當時仍生效的規則重算。預報不計暫時覆寫。'), '§4.7 沒有寫指定的那一段');
});

test('§4.7 覆寫：解除後不回到「節日期間就是節日的天氣」，而是依當時仍生效的規則重算', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('節日期間就是節日的天氣'), '§4.7 還有「節日期間就是節日的天氣」');
  assert.ok(s.includes('解除覆寫後依當時仍生效的規則重算'), '§4.7 沒有寫解除覆寫後的規則');
});

test('§4.7 固定的晴：只在沒有更高優先的覆寫或固定天氣時成立（weather: false 的三處都限定）', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  const n = s.split('沒有更高優先的覆寫或固定天氣時').length - 1;
  assert.ok(n >= 3, `§4.7 限定條件只寫了 ${n} 次，應該在節日、愚人節、almanac 設定三處都有`);
});

test('§4.7 預報：有暫時覆寫時不和快照一致；沒有暫時覆寫時才一致', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(!s.includes('和同一時刻的快照一致'), '§4.7 還說預報和同一時刻的快照一致（有暫時覆寫時不對，應該刪掉）');
});

test('§4.7 第三部分：每兩分鐘重抽；強度只在有 kind 時用預設；schedule 含 tower 的樓層；萬聖節不寫比例；8／100 的說法；預設表年份範圍；訂閱的重入說法', () => {
  const s = sec('### 4.7 `almanac`', '## 5.');
  assert.ok(s.includes('2026～2040 年預設表內，六個預設節日合計 16 天會指定天氣'), '§4.7 的 16 天沒有加年份範圍');
  assert.ok(s.includes('層主寫 8% 就是 8%'), '§4.7 的 8% 說法要留著');
  assert.ok(s.includes('每兩分鐘重抽，可連續相同'), '§4.7 沒有寫每兩分鐘重抽，可連續相同');
  assert.ok(s.includes('有 `kind` 的，強度用該種類的預設（晴 0，其他 0.6）') && s.includes('沒指定 `kind` 時強度是空值'), '§4.7 強度的說法沒有限定 kind');
  assert.ok(s.includes('或有清單但設定 `mode: \'tower\'` 的樓層'), '§4.7 的 schedule 沒有包含有清單但設定 tower 的樓層');
  assert.ok(s.includes('照季節排程的樓層，萬聖節期間氣候偏雷雨，仍留有放晴的時段。'), '§4.7 萬聖節沒有限定照季節排程的樓層（對照清單抽的樓層不成立）');
  assert.ok(!s.includes('至少佔四成') && !s.includes('每一年，放晴的時間'), '§4.7 還有萬聖節的比例數字');
  assert.ok(s.includes('新訂閱的人當下收到一次目前的快照'), '§4.7 的訂閱說法應還原');
  assert.ok(s.includes('照清單抽的整數算法') && s.includes('不保證最後一位相同'), '§4.7 的跨引擎保證沒有限定範圍');
});

test('服務說明：計時器最多約 60 秒就重算一次（shell README）', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const line = readme.split('\n').find((l) => l.includes('services/almanac.js')) ?? '';
  assert.ok(line.includes('計時器只等下一個會變的時刻'), '計時器那一句要留著');
  assert.ok(!line.includes('最多約 60 秒'), line);
});

test('系統整合索引：有寫天氣清單的樓層預設照清單抽（systems/integration/README.md）', () => {
  const readme = readFileSync(new URL('../../../../systems/integration/README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes('有寫天氣清單的樓層預設照清單抽'), '沒有加「預設」');
});
