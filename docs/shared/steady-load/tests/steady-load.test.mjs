import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { WORDS, createDownloads, createRetry } from '../steady-load.js';

const quiet = { warn() {} }, tick = (ms = 5) => new Promise(go => setTimeout(go, ms));

test('必要的檔案：自動再試一次，還是不行就等玩家；再試時只重抓失敗的那個', async () => {
  const waits = [], said = [], retry = createRetry({ sleep: async ms => { waits.push(ms); }, ...quiet });
  retry.onStuck = n => said.push(n);
  const asked = { good: 0, once: 0, bad: 0 };
  const read = async url => { asked[url]++; if (url === 'once' && asked.once < 2 || url === 'bad' && asked.bad < 4) throw Error('斷線'); return url; };
  const all = Promise.all(['good', 'once', 'bad'].map(url => retry.need(url, read)));
  await tick();
  assert.deepEqual([asked, retry.stuck, said, waits], [{ good: 1, once: 2, bad: 2 }, 1, [1], [1000, 1000]]);
  retry.retry();
  assert.deepEqual(await all, ['good', 'once', 'bad']);
  assert.deepEqual([asked, retry.stuck, said], [{ good: 1, once: 2, bad: 4 }, 0, [1, 0]]);
});

test('同一個檔案有兩處在等，只算一個', async () => {
  const retry = createRetry({ sleep: async () => {}, ...quiet });
  let open = false;
  const read = async url => { if (!open) throw Error('斷線'); return url; }, two = [retry.need('a', read), retry.need('a', read)];
  await tick();
  assert.equal(retry.stuck, 1);
  open = true; retry.retry();
  assert.deepEqual(await Promise.all(two), ['a', 'a']);
});

test('twice 只試兩次就丟出錯誤；patient 每次失敗後等 30 秒，不會連續要', async () => {
  const waits = [], retry = createRetry({ sleep: async ms => { waits.push(ms); }, ...quiet });
  let n = 0;
  await assert.rejects(retry.twice('x', async () => { n++; throw Error('斷線'); }));
  assert.deepEqual([n, waits.splice(0)], [2, [1000]]);
  n = 0;
  assert.equal(await retry.patient('x', async () => { if (++n < 4) throw Error('斷線'); return n; }), 4);
  assert.deepEqual([waits, retry.stuck], [[30000, 30000, 30000], 0]);
});

const answer = (data, { wait = 0, ok = true, type = 'model/gltf-binary' } = {}) => async (url, { signal }) => {
  await new Promise((go, no) => { const t = setTimeout(go, wait); signal.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }); });
  return new Response(data, { status: ok ? 200 : 404, headers: { 'content-type': type } });
};
const downloads = (fetch, more = {}) => createDownloads({ root: 'https://a.test/docs/', fetch, caches: null, localFirst: true, log: { warn() {}, error() {} }, ...more });

test('下載：算出收到多少，重抓時不倒退；只收指定資料夾裡的檔案', async () => {
  const said = [], asked = [], get = answer(new Uint8Array(1000)), box = downloads((url, init) => { asked.push(url); return get(url, init); }, { onState: s => said.push(s.got) });
  assert.equal((await box.bytes('demos/floor-024/town.glb')).byteLength, 1000);
  assert.equal((await box.bytes('https://a.test/docs/shared/../shared/a.glb?v=2')).byteLength, 1000);
  await box.bytes('demos/floor-024/town.glb');
  assert.deepEqual([box.state.got, box.state.active], [2000, 0]);
  assert.ok(said.every((n, i) => !i || n >= said[i - 1]));
  assert.deepEqual(asked.slice(0, 2), ['https://a.test/docs/demos/floor-024/town.glb', 'https://a.test/docs/shared/a.glb']);
  await assert.rejects(box.bytes('https://b.test/a.glb'), /不在/);
  assert.deepEqual(await downloads(answer('{"a":[1]}', { type: 'application/json' })).json('a.json'), { a: [1] });
});

test('停住的下載會放棄；很久沒有資料會說慢；找不到檔案或收到網頁都算失敗', async () => {
  const slow = [], box = downloads(answer('x', { wait: 5000 }), { stallMs: 60, slow: 15, onState: s => slow.push(s.quiet) });
  await assert.rejects(box.bytes('a.glb'));
  assert.ok(slow.includes(true) && slow.at(-1) === false);
  await assert.rejects(downloads(answer('x', { ok: false })).bytes('a.glb'));
  await assert.rejects(downloads(answer('<html>', { type: 'text/html' })).bytes('a.glb'));
});

test('給玩家的字：說出幾個檔案、不影響進度；大小用整數 MB', () => {
  assert.equal(WORDS.stuck(2), '有 2 個檔案沒有下載完，請檢查網路後再試一次。遊戲進度不受影響。');
  assert.equal(WORDS.got(12_900_000), '已收到 12 MB');
});

// ---- 有資產清單的資料夾

const FLOOR = 'https://a.test/docs/demos/floor-024/', data = new Uint8Array(1000).fill(7), rev = 'a'.repeat(40), store = `https://s.test/${rev}/floor-024/town.glb`;
const entry = { revision: rev, bytes: 1000, sha256: createHash('sha256').update(data).digest('hex'), license: 'CC0-1.0', author: 'test' };
/** routes：網址 -> () => Response；沒列出的當作斷線 */
function listed(files, routes, more = {}) {
  const asked = [], lists = [];
  const box = downloads(async url => { asked.push(url); if (!routes[url]) throw TypeError('斷線'); return routes[url](); }, { localFirst: false, mirrors: ['https://s.test/{revision}/{path}'],
    listed: { folder: 'demos/floor-024/', list: async () => { lists.push(1); return { schema_version: 1, prefix: 'floor-024/', files }; } }, ...more });
  return { box, asked, lists };
}
const file = (body = data) => () => new Response(body), tooMany = seconds => () => new Response(null, { status: 429, headers: { 'retry-after': String(seconds) } });

test('清單是空的：要的網址和沒有清單時一樣；清單只讀一次，json 不等它', async () => {
  const { box, asked, lists } = listed({}, { [FLOOR + 'town.glb']: file(), 'https://a.test/docs/shared/a.glb': file(), [FLOOR + 'world.json']: file('{"a":1}') });
  assert.deepEqual(await box.json(FLOOR + 'world.json'), { a: 1 });
  await box.bytes('shared/a.glb');
  assert.equal(lists.length, 0);
  await box.bytes(FLOOR + 'town.glb'); await box.bytes(FLOOR + 'town.glb?v=2');
  assert.deepEqual([asked, lists.length, box.state.wait], [[FLOOR + 'world.json', 'https://a.test/docs/shared/a.glb', FLOOR + 'town.glb', FLOOR + 'town.glb'], 1, 0]);
});

test('清單讀不到時這個檔案算失敗，下一次會再讀清單', async () => {
  let n = 0;
  const { box } = listed({}, { [FLOOR + 'town.glb']: file() }, { listed: { folder: FLOOR, list: async () => { if (!n++) throw Error('斷線'); return { schema_version: 1, prefix: 'floor-024/', files: {} }; } } });
  await assert.rejects(box.bytes(FLOOR + 'town.glb'), /斷線/);
  assert.equal((await box.bytes(FLOOR + 'town.glb')).byteLength, 1000);
  assert.throws(() => downloads(file(), { listed: { folder: 'https://b.test/', list() {} } }), /不在/);
});

test('登記過的檔案讀資產倉；內容不符、連不上或被限流時改讀還在主倉的原檔', async () => {
  const good = listed({ 'town.glb': entry }, { [store]: file(), [FLOOR + 'town.glb']: file() });
  await good.box.bytes(FLOOR + 'town.glb');
  assert.deepEqual(good.asked, [store]);
  for (const answer of [file(new Uint8Array(1000)), undefined, tooMany(40)]) {
    const { box, asked } = listed({ 'town.glb': entry }, { [store]: answer, [FLOOR + 'town.glb']: file() });
    assert.deepEqual(new Uint8Array(await box.bytes(FLOOR + 'town.glb')), data);
    assert.deepEqual([asked, box.state.wait, box.state.got], [[store, FLOOR + 'town.glb'], 0, 1000]);
  }
});

test('原檔已刪：內容不符或連不上就失敗，走「再試一次」那條路', async () => {
  for (const answer of [file(new Uint8Array(1000)), undefined]) {
    const { box } = listed({ 'town.glb': entry }, { [store]: answer });
    await assert.rejects(box.bytes(FLOOR + 'town.glb'));
    assert.deepEqual([box.state.wait, box.state.active], [0, 0]);
  }
});

test('原檔已刪又被限流：等得起就等並說還要多久，等不起就失敗，也說多久後再試', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const flush = async () => { for (let i = 0; i < 50; i++) await new Promise(go => setImmediate(go)); };
  let open = false;
  const said = [], answer = () => open ? file()() : tooMany(100)();
  const { box } = listed({ 'town.glb': entry }, { [store]: answer }, { maxWaitMs: 330000, onState: s => said.push([s.wait, s.quiet]) }), got = box.bytes(FLOOR + 'town.glb');
  await flush();
  assert.ok(box.state.wait >= 100 && box.state.wait <= 102, String(box.state.wait));
  for (let i = 0; i < 10; i++) t.mock.timers.tick(5000);
  assert.ok(said.at(-1)[0] <= 52 && said.every(s => !s[1]), '一直說還要多久，不說網路慢');
  open = true;
  for (let i = 0; i < 12; i++) { t.mock.timers.tick(5000); await flush(); }
  assert.equal((await got).byteLength, 1000);
  assert.equal(box.state.wait, 0);
  const never = listed({ 'town.glb': entry }, { [store]: tooMany(100) }, { maxWaitMs: 0 }).box;
  await assert.rejects(never.bytes(FLOOR + 'town.glb'), /429/);
  assert.ok(never.state.wait >= 100);
  assert.equal(WORDS.queue(61), '下載人數過多，約 2 分鐘後自動繼續');
  assert.equal(WORDS.full(60), '下載人數過多，約 1 分鐘後再試一次。遊戲進度不受影響。');
});
