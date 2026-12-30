// 介面文件和說明、shell.js 的接線要和「沒有網址時照存檔進場」一致。
// 執行：node --test docs/shared/shell/tests/boot-destination-doc.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RESUME_READ_SLOW_MS, RESUME_READ_SLOW_TEXT } from '../boot-destination.js';

const read = (name) => readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), 'utf8');
const doc = read('INTERFACE.md');
const readme = read('README.md');
const shell = read('shell.js');
const OPTS = { timeout: 5000 };

test('INTERFACE：不再說主程式不讀續玩位置；寫了網址沒有樓層時照存檔進場', OPTS, () => {
  assert.equal(doc.includes('主程式現在還不會讀這個欄位'), false);
  for (const phrase of ['網址沒有寫樓層時', '`progression.resume`', '`progression.current_floor`']) assert.ok(doc.includes(phrase), phrase);
});

test('INTERFACE：照實寫沒有存檔時進試驗用的預設樓層，計畫書的規則是從第 1 層開始', OPTS, () => {
  for (const phrase of ['`TRIAL_DEFAULT_FLOOR`', '從第 1 層開始', '沒有存檔']) assert.ok(doc.includes(phrase), phrase);
});

test('INTERFACE：存檔記的樓層沒接入時顯示「還沒接入」那一張，而且不改寫存檔', OPTS, () => {
  assert.ok(doc.includes('不改寫存檔'));
  assert.ok(/存檔記的樓層(不在登錄表|還沒接入)/.test(doc));
});

test('INTERFACE：網址有寫樓層時不看存檔', OPTS, () => {
  assert.ok(doc.includes('網址有寫樓層') && doc.includes('不看存檔'));
});

test('README 的 floor 參數：不再說「沒給就是 80」，改寫照存檔、沒有存檔才是預設樓層', OPTS, () => {
  const row = readme.split('\n').find((l) => /^\|\s*`floor`\s*\|/.test(l));
  assert.ok(row, '找不到 floor 那一列');
  assert.equal(row.includes('沒給就是 80'), false);
  for (const phrase of ['存檔', '沒有存檔', '第 80 層']) assert.ok(row.includes(phrase), phrase);
  assert.match(row, /沒給時照存檔記的樓層進.*網址有寫時照網址，不看存檔/);
});

test('shell.js 的開機：只呼叫決定去哪裡的函式和存檔服務的讀法，不再自己寫死第 80 層', OPTS, () => {
  assert.ok(shell.includes("from './boot-destination.js'"));
  assert.ok(shell.includes('decideBootDestination('));
  assert.ok(shell.includes('resumeInfo('));
  assert.equal(shell.includes("qs.get('floor') ?? '80'"), false);
});

test('shell.js：只有網址完全沒有 floor 才讀存檔，?floor=（空字串）算有寫，不被吃掉', OPTS, () => {
  assert.ok(shell.includes("qs.get('floor') === null ? await readSavedForBoot("));
  assert.ok(shell.includes("floorParam: qs.get('floor')"));
});

test('shell.js：決定去哪裡在描述檔檢查和登入之前', OPTS, () => {
  const at = (needle) => shell.indexOf(needle);
  assert.ok(at('decideBootDestination({') > 0);
  assert.ok(at('decideBootDestination({') < at('checkFloorEntry(FLOORS[want.floor]'));
  assert.ok(at('checkFloorEntry(FLOORS[want.floor]') < at('runLoginStep({'));
});

test('shell.js：存檔讀到的內容和網址的場景參數都交給決定去哪裡的函式', OPTS, () => {
  assert.ok(/decideBootDestination\(\{[^}]*sceneParam: qs\.get\('scene'\), saved, resolve: resolveDestination/.test(shell));
});

test('INTERFACE：換層的已知限制寫了開機讀存檔太久會畫提示繼續等，和讀存檔失敗當成沒有存檔的後果', OPTS, () => {
  const lines = doc.split('\n');
  const start = lines.findIndex((l) => l.startsWith('- **換層的已知限制**'));
  assert.ok(start >= 0);
  let end = start + 1;
  while (end < lines.length && lines[end].startsWith('  ')) end += 1;
  const block = lines.slice(start, end).join('\n');
  assert.match(block, /讀取失敗時只准建新檔，讀取成功後存檔有變動也不覆寫/);
  assert.match(block, /若尚未寫入試驗主檔，進場也保留原網址/);
  for (const phrase of ['`RESUME_READ_SLOW_MS`', `${RESUME_READ_SLOW_MS / 1000} 秒`, '畫提示', '繼續等', '不進任何樓層', '不寫存檔', '當成沒有存檔', '同一筆交易核對原文', '只准建新檔', '不覆寫']) assert.ok(block.includes(phrase), phrase);
});

test('提示那一句只放在具名常數裡：INTERFACE、README、shell.js 都沒有把它抄一份', OPTS, () => {
  for (const [name, text] of [['INTERFACE', doc], ['README', readme], ['shell.js', shell]]) assert.equal(text.includes(RESUME_READ_SLOW_TEXT), false, name);
});

test('shell.js：只有網址完全沒有 floor 才等讀存檔；畫提示帶 busy、收提示用 clearError 加回啟動中的文字；讀取失敗的原因不另外畫畫面', OPTS, () => {
  assert.ok(shell.includes("qs.get('floor') === null ? await readSavedForBoot("));
  assert.ok(shell.includes('read: () => save.resumeInfo(TRIAL_DEFAULT_FLOOR)'));
  assert.ok(/showSlow:[^\n]*ui\.error\(text, actions, options\)/.test(shell)); // busy 在等待函式裡帶，shell.js 照傳
  assert.ok(/hideSlow:[^\n]*ui\.clearError\(\)/.test(shell));
});

test('shell.js：讀存檔等待的接線：重新載入、收提示放回啟動中的文字、警告都接上', OPTS, () => {
  assert.ok(shell.includes('const reloadThisPage = () => location.reload();'));
  assert.ok(shell.includes('reload: reloadThisPage,'));
  assert.ok(/hideSlow:[^\n]*ui\.clearError\(\);[^\n]*ui\.splash\(/.test(shell));
  assert.ok(/readSavedForBoot\(\{[\s\S]*?warn: \(\.\.\.a\) => log\.warn\(\.\.\.a\),[\s\S]*?\}\) : \{ saved: null \}/.test(shell));
});

test('等存檔時擋住測試入口，沒接入的樓層要用實際的那一層做紀錄', OPTS, () => {
  assert.ok(shell.includes('readingForBoot || bootLife.signal.aborted ? Promise.resolve(false)'));
  assert.ok(shell.includes("dest.from === 'url' ? floorParam : dest.floor"));
  assert.ok(shell.includes('if (!e.persisted) bootLife.abort()'));
  assert.ok(shell.includes('signal: bootLife.signal'));
});
