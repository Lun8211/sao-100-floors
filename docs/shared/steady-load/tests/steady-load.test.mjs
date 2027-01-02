import test from 'node:test';
import assert from 'node:assert/strict';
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
