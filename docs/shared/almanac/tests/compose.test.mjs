// 把天氣排程、節日和覆寫合成「現在的天氣和節日」的測試。只用 Node 內建測試。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

import { jstToMs } from '../../sky/sky-core.js';
import { weatherAt, seedFor, seasonAt, climateAt } from '../weather.js';
import { DEFAULT_HOLIDAYS } from '../calendar.js';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../compose.js');
const COMPOSE_URL = pathToFileURL(fileURLToPath(new URL('../compose.js', import.meta.url))).href;

const SEC = 1000;
const HOUR = 3600 * SEC;
const DAY = 24 * HOUR;
const FLOOR = 22;
const J = (y, mo, d, h = 0, mi = 0, s = 0) => jstToMs(y, mo, d, h, mi) + s * SEC;
const seed = (floor = FLOOR, towerSeed = 1) => seedFor(towerSeed, floor);

// 一般的日子：沒有任何節日
const PLAIN = J(2027, 8, 20, 15, 20, 7);
// 聖誕節（國曆 12/24 起 2 天，再延 1 天）中間
const XMAS = J(2026, 12, 24, 17, 23, 45);
const XMAS_CORE_END = J(2026, 12, 26); // 節日本身的結束
const XMAS_END = J(2026, 12, 27); // 整段的結束

const hday = (id, month, day, extra = {}) => ({
  id, date: { solar: [month, day] }, sky: null, priority: 0, tags: [], ...extra,
});

const pickTimes = (n, startMs, spanMs) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    let h = Math.imul(i + 1, 0x9e3779b1) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
    out.push(startMs + Math.floor((h / 4294967296) * spanMs));
  }
  return out;
};

const WEATHER_KEYS = ['fadeS', 'intensity', 'kind', 'shown', 'source', 'untilMs', 'visibilityM'];

// ─── 沒有設定 ─────────────────────────────────────────────────────────────────

test('沒有任何設定：天氣和排程的 weatherAt 一樣，source 是 schedule，shown 是 null', async () => {
  const c = await load();
  const snap = c.composeSnapshot(PLAIN, FLOOR);
  const expected = weatherAt(PLAIN, undefined, seed());
  assert.deepEqual(Object.keys(snap).sort(), ['floor', 'holidays', 'ms', 'season', 'v', 'weather']);
  assert.equal(snap.v, 1);
  assert.equal(snap.ms, PLAIN);
  assert.equal(snap.floor, FLOOR);
  assert.equal(snap.season, seasonAt(PLAIN));
  assert.deepEqual(snap.holidays, []);
  assert.deepEqual(Object.keys(snap.weather).sort(), WEATHER_KEYS);
  assert.deepEqual(snap.weather, {
    kind: expected.kind,
    shown: null,
    intensity: expected.intensity,
    fadeS: expected.fadeS,
    visibilityM: null,
    source: 'schedule',
    untilMs: expected.untilMs,
  });
});

test('塔的種子和層號會換掉天氣；同樣的輸入結果相同', async () => {
  const c = await load();
  const a = c.composeSnapshot(PLAIN, FLOOR);
  assert.deepEqual(a, c.composeSnapshot(PLAIN, FLOOR));
  assert.deepEqual(a, c.composeSnapshot(PLAIN, FLOOR, { towerSeed: 1 }));
  // 找一個晴雨不一樣的時刻，確認種子和層號真的有用到
  let seedDiffers = false;
  let floorDiffers = false;
  for (let i = 0; i < 400 && !(seedDiffers && floorDiffers); i++) {
    const ms = J(2027, 8, 20) + i * 20 * 60 * SEC;
    const base = c.composeSnapshot(ms, FLOOR).weather;
    if (c.composeSnapshot(ms, FLOOR, { towerSeed: 99 }).weather.kind !== base.kind) seedDiffers = true;
    if (c.composeSnapshot(ms, 23).weather.kind !== base.kind) floorDiffers = true;
  }
  assert.ok(seedDiffers, '換塔的種子後天氣完全沒變');
  assert.ok(floorDiffers, '換層號後天氣完全沒變');
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { towerSeed: 99 }).weather.untilMs !== undefined, true);
});

// ─── 五級優先序 ───────────────────────────────────────────────────────────────

const FIXED_CFG = { mode: 'fixed', fixed: { kind: 'storm', intensity: 0.9 } };
const STORY = { level: 'story', kind: 'fog', intensity: 0.5, fadeS: 7 };
const EVENT = { level: 'event', kind: 'clear', intensity: 0, fadeS: 3, visibilityM: 800 };

test('優先序第 5 級：季節氣候和排程（沒有別的東西時）', async () => {
  const c = await load();
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { config: { holidays: false } }).weather.source, 'schedule');
  // 聖誕節但節日被關掉，就退回排程
  const w = c.composeSnapshot(XMAS, FLOOR, { config: { holidays: false } }).weather;
  assert.equal(w.source, 'schedule');
  assert.deepEqual(w, c.composeSnapshot(XMAS, FLOOR, { holidayTable: [] }).weather);
});

test('優先序第 4 級：節日蓋過排程', async () => {
  const c = await load();
  const w = c.composeSnapshot(XMAS, FLOOR).weather;
  assert.deepEqual(w, {
    kind: 'snow', shown: null, intensity: 0.6, fadeS: 90, visibilityM: null, source: 'holiday', untilMs: XMAS_END,
  });
});

test('優先序第 3 級：樓層固定蓋過節日', async () => {
  const c = await load();
  const w = c.composeSnapshot(XMAS, FLOOR, { config: FIXED_CFG }).weather;
  assert.deepEqual(w, {
    kind: 'storm', shown: null, intensity: 0.9, fadeS: 90, visibilityM: null, source: 'floor', untilMs: null,
  });
  // 節日照樣列出來
  assert.deepEqual(c.composeSnapshot(XMAS, FLOOR, { config: FIXED_CFG }).holidays.map((h) => h.id), ['christmas']);
});

test('優先序第 2 級：劇情覆寫蓋過樓層固定和節日', async () => {
  const c = await load();
  const w = c.composeSnapshot(XMAS, FLOOR, { config: FIXED_CFG, overrides: [STORY] }).weather;
  assert.deepEqual(w, {
    kind: 'fog', shown: null, intensity: 0.5, fadeS: 7, visibilityM: null, source: 'story', untilMs: null,
  });
});

test('優先序第 1 級：全塔事件蓋過劇情覆寫（和陣列的順序無關）', async () => {
  const c = await load();
  for (const overrides of [[STORY, EVENT], [EVENT, STORY]]) {
    const w = c.composeSnapshot(XMAS, FLOOR, { config: FIXED_CFG, overrides }).weather;
    assert.deepEqual(w, {
      kind: 'clear', shown: null, intensity: 0, fadeS: 3, visibilityM: 800, source: 'event', untilMs: null,
    });
  }
  // 沒寫 fadeS 用 20
  const bare = c.composeSnapshot(PLAIN, FLOOR, { overrides: [{ level: 'event', kind: 'rain', intensity: 0.4 }] }).weather;
  assert.equal(bare.fadeS, 20);
});

test('覆寫的 fadeS 可以是 0：馬上切換、不淡入；負數、NaN、字串、Infinity 還是不行', async () => {
  const c = await load();
  for (const level of ['story', 'event']) {
    const w = c.composeSnapshot(PLAIN, FLOOR, { overrides: [{ level, kind: 'storm', intensity: 0.8, fadeS: 0 }] }).weather;
    assert.equal(w.fadeS, 0, level);
    assert.equal(w.kind, 'storm');
    assert.equal(w.intensity, 0.8);
    assert.equal(w.source, level);
  }
  for (const bad of [-1, Number.NaN, '3', Infinity, null]) {
    assert.throws(() => c.composeSnapshot(PLAIN, FLOOR, { overrides: [{ level: 'story', kind: 'rain', fadeS: bad }] }),
      (e) => e instanceof TypeError && /fadeS/.test(e.message), String(bad));
  }
  // 預報不受影響（覆寫不算進預報），0 也不會讓合成拿它當除數出錯
  assert.doesNotThrow(() => c.forecast(PLAIN, PLAIN + DAY, FLOOR, { overrides: [{ level: 'story', kind: 'rain', fadeS: 0 }] }));
  // 沒寫還是用 20
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { overrides: [{ level: 'story', kind: 'rain' }] }).weather.fadeS, 20);
});

test('覆寫：同一級有好幾筆用最後一筆；過期的不算', async () => {
  const c = await load();
  const a = { level: 'story', kind: 'rain', intensity: 0.4 };
  const b = { level: 'story', kind: 'snow', intensity: 0.7 };
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { overrides: [a, b] }).weather.kind, 'snow');
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { overrides: [b, a] }).weather.kind, 'rain');
  // 最後一筆已過期，就用前一筆還有效的
  const expired = { level: 'story', kind: 'fog', intensity: 0.2, untilMs: PLAIN - 1 };
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { overrides: [a, expired] }).weather.kind, 'rain');
});

test('覆寫過期就不算：untilMs 之前還有效，剛好到 untilMs 就失效', async () => {
  const c = await load();
  const until = PLAIN + 10 * 60 * SEC;
  const o = { level: 'event', kind: 'storm', intensity: 1, untilMs: until };
  const on = c.composeSnapshot(until - 1, FLOOR, { overrides: [o] }).weather;
  assert.equal(on.source, 'event');
  assert.equal(on.kind, 'storm');
  assert.equal(on.untilMs, until);
  const off = c.composeSnapshot(until, FLOOR, { overrides: [o] }).weather;
  assert.equal(off.source, 'schedule');
  assert.deepEqual(off, c.composeSnapshot(until, FLOOR).weather);
  // 過期的事件不會擋住還有效的劇情
  const story = { level: 'story', kind: 'rain', intensity: 0.5 };
  assert.equal(c.composeSnapshot(until, FLOOR, { overrides: [story, o] }).weather.source, 'story');
});

// ─── 節日的三種天氣寫法 ───────────────────────────────────────────────────────

test('節日固定天氣：聖誕節下雪，起訖和 occurrence 照節日模組', async () => {
  const c = await load();
  const snap = c.composeSnapshot(XMAS, FLOOR);
  assert.equal(snap.weather.kind, 'snow');
  assert.equal(snap.weather.intensity, 0.6);
  assert.equal(snap.weather.fadeS, 90);
  assert.equal(snap.holidays.length, 1);
  const h = snap.holidays[0];
  assert.deepEqual(Object.keys(h).sort(), ['coreEndMs', 'endMs', 'id', 'occurrence', 'sky', 'startMs', 'tags']);
  assert.equal(h.id, 'christmas');
  assert.equal(h.occurrence, 'christmas@2026');
  assert.equal(h.startMs, J(2026, 12, 24));
  assert.equal(h.coreEndMs, XMAS_CORE_END);
  assert.equal(h.endMs, XMAS_END);
  assert.deepEqual(h.tags, ['snow']);
  assert.equal(h.sky, null);
  // 清明：細雨加能見度
  const q = c.composeSnapshot(J(2027, 4, 5, 12), FLOOR).weather;
  assert.equal(q.kind, 'rain');
  assert.equal(q.intensity, 0.3);
  assert.equal(q.visibilityM, 300);
  assert.equal(q.source, 'holiday');
  // 沒寫強度的晴天：強度是 0
  const q2 = c.composeSnapshot(J(2026, 9, 25, 22), FLOOR); // 中秋的晚上
  assert.equal(q2.holidays[0].id, 'mid-autumn');
  assert.equal(q2.weather.kind, 'clear');
  assert.equal(q2.weather.intensity, 0);
});

test('節日換氣候參數：萬聖節用同一個種子，結果和直接把參數丟給 weatherAt 一樣', async () => {
  const c = await load();
  const climate = { wetShare: 0.4, wetMinutes: [6, 25], stormShare: 0.6 };
  const kinds = new Set();
  for (let t = J(2026, 10, 31, 0, 3); t < J(2026, 11, 2); t += 37 * 60 * SEC) {
    const w = c.composeSnapshot(t, FLOOR).weather;
    const s = weatherAt(t, climate, seed());
    assert.equal(w.kind, s.kind, `${t}`);
    assert.equal(w.intensity, s.intensity);
    assert.equal(w.fadeS, s.fadeS);
    assert.equal(w.source, 'holiday');
    assert.equal(w.visibilityM, null);
    kinds.add(w.kind);
  }
  assert.ok(kinds.size >= 2, '萬聖節整晚都沒有變化');
  const snap = c.composeSnapshot(J(2026, 10, 31, 20), FLOOR);
  assert.equal(snap.holidays[0].id, 'halloween');
  assert.equal(typeof snap.holidays[0].sky.moonTint, 'number', '萬聖節的血月');
});

test('節日 shuffle：愚人節每 120 秒一格，同一格內不變，同一刻問兩次相同', async () => {
  const c = await load();
  const t0 = J(2027, 4, 1, 10);
  const a = c.composeSnapshot(t0, FLOOR).weather;
  assert.equal(a.source, 'holiday');
  assert.equal(a.fadeS, 10);
  assert.equal(a.untilMs, t0 + 120 * SEC);
  for (const dt of [0, 1, 59 * SEC, 119 * SEC, 119999]) {
    const w = c.composeSnapshot(t0 + dt, FLOOR).weather;
    assert.equal(w.kind, a.kind);
    assert.equal(w.intensity, a.intensity);
    assert.equal(w.untilMs, t0 + 120 * SEC);
  }
  assert.deepEqual(c.composeSnapshot(t0 + 7000, FLOOR), c.composeSnapshot(t0 + 7000, FLOOR));
  // 一天 720 格：三種都會出現，也會連續兩格相同；強度在各種類的範圍內
  const kinds = new Map();
  let sameNext = 0;
  let prev = null;
  let differsAcrossFloors = false;
  for (let i = 0; i < 720; i++) {
    const w = c.composeSnapshot(J(2027, 4, 1) + i * 120 * SEC + 5 * SEC, FLOOR).weather;
    kinds.set(w.kind, (kinds.get(w.kind) ?? 0) + 1);
    if (w.kind === 'clear') assert.equal(w.intensity, 0);
    if (w.kind === 'rain') assert.ok(w.intensity >= 0.35 && w.intensity <= 0.8);
    if (w.kind === 'storm') assert.ok(w.intensity >= 0.7 && w.intensity <= 1);
    if (prev === w.kind) sameNext++;
    prev = w.kind;
    if (c.composeSnapshot(J(2027, 4, 1) + i * 120 * SEC + 5 * SEC, 23).weather.kind !== w.kind) differsAcrossFloors = true;
  }
  assert.deepEqual([...kinds.keys()].sort(), ['clear', 'rain', 'storm']);
  for (const n of kinds.values()) assert.ok(n > 150 && n < 330, `三種機率要差不多：${[...kinds]}`);
  assert.ok(sameNext > 100, '連續兩格相同的情況要有');
  assert.ok(differsAcrossFloors, '不同層的愚人節天氣要不一樣');
  // 愚人節的 shuffle 只在那一天
  assert.notEqual(c.composeSnapshot(J(2027, 4, 3, 10), FLOOR).weather.fadeS, 10); // 愚人節延長到 4/2 的 24 時，之後換回一般排程
});

// ─── 兩個節日同時 ─────────────────────────────────────────────────────────────

test('兩個節日同時：priority 大的決定天氣；同分取比較晚開始的；兩個都列在 holidays', async () => {
  const c = await load();
  const long = hday('long', 6, 10, { days: 3, priority: 1, weather: { kind: 'rain', intensity: 0.5 } });
  const short = (priority) => hday('short', 6, 11, { priority, weather: { kind: 'snow', intensity: 0.4 } });
  const at = J(2027, 6, 11, 12);

  // 同分：比較晚開始的（short）
  let snap = c.composeSnapshot(at, FLOOR, { holidayTable: [long, short(1)] });
  assert.equal(snap.weather.kind, 'snow');
  assert.deepEqual(snap.holidays.map((h) => h.id), ['long', 'short']);

  // priority 大的（long）
  snap = c.composeSnapshot(at, FLOOR, { holidayTable: [long, short(0)] });
  assert.equal(snap.weather.kind, 'rain');
  assert.deepEqual(snap.holidays.map((h) => h.id), ['long', 'short']);

  // short 的 priority 比較大
  snap = c.composeSnapshot(at, FLOOR, { holidayTable: [long, short(2)] });
  assert.equal(snap.weather.kind, 'snow');

  // 表裡的順序不影響結果
  const swapped = c.composeSnapshot(at, FLOOR, { holidayTable: [short(1), long] });
  assert.equal(swapped.weather.kind, 'snow');
  assert.deepEqual(swapped.holidays.map((h) => h.id), ['long', 'short']);
});

test('兩個節日同時：只有一個要改天氣，就用它；沒寫天氣的節日只列出、不改天氣', async () => {
  const c = await load();
  const plain = hday('plain', 6, 11, { priority: 9, days: 2 });
  const snowy = hday('snowy', 6, 11, { weather: { kind: 'snow', intensity: 0.4 } });
  const snap = c.composeSnapshot(J(2027, 6, 11, 12), FLOOR, { holidayTable: [plain, snowy] });
  assert.equal(snap.weather.kind, 'snow');
  assert.equal(snap.weather.source, 'holiday');
  assert.deepEqual(snap.holidays.map((h) => h.id).sort(), ['plain', 'snowy']);
  // 只有沒寫天氣的節日：天氣照排程
  const only = c.composeSnapshot(J(2027, 6, 11, 12), FLOOR, { holidayTable: [plain] });
  assert.equal(only.weather.source, 'schedule');
  assert.deepEqual(only.holidays.map((h) => h.id), ['plain']);
});

// ─── 樓層設定 ─────────────────────────────────────────────────────────────────

test('config.weather: false：天氣一律晴，source 是 floor；節日照列，節日的天氣不套用', async () => {
  const c = await load();
  const config = { weather: false };
  const w = c.composeSnapshot(PLAIN, FLOOR, { config }).weather;
  assert.deepEqual(w, { kind: 'clear', shown: null, intensity: 0, fadeS: 90, visibilityM: null, source: 'floor', untilMs: null });
  const x = c.composeSnapshot(XMAS, FLOOR, { config });
  assert.equal(x.weather.kind, 'clear');
  assert.equal(x.weather.source, 'floor');
  assert.deepEqual(x.holidays.map((h) => h.id), ['christmas']);
  // 劇情和全塔事件仍然蓋得過它
  assert.equal(c.composeSnapshot(XMAS, FLOOR, { config, overrides: [STORY] }).weather.source, 'story');
  // 季節不受設定影響
  assert.equal(x.season, seasonAt(XMAS));
});

test('config.holidays: false：沒有節日，節日的天氣也不套用', async () => {
  const c = await load();
  const snap = c.composeSnapshot(XMAS, FLOOR, { config: { holidays: false } });
  assert.deepEqual(snap.holidays, []);
  assert.equal(snap.weather.source, 'schedule');
  assert.deepEqual(snap.weather, weatherAtAsSchedule(XMAS));
  // 預報也一樣
  const f = c.forecast(J(2026, 12, 24), J(2026, 12, 26), FLOOR, { config: { holidays: false } });
  assert.ok(f.every((s) => s.source === 'schedule'));
});

function weatherAtAsSchedule(ms, floor = FLOOR) {
  const s = weatherAt(ms, undefined, seed(floor));
  return { kind: s.kind, shown: null, intensity: s.intensity, fadeS: s.fadeS, visibilityM: null, source: 'schedule', untilMs: s.endMs };
}

test('config.holidays.off：關掉個別節日，不列出、天氣也不套用，別的節日照常', async () => {
  const c = await load();
  const config = { holidays: { off: ['christmas'] } };
  const x = c.composeSnapshot(XMAS, FLOOR, { config });
  assert.deepEqual(x.holidays, []);
  assert.equal(x.weather.source, 'schedule');
  const h = c.composeSnapshot(J(2026, 10, 31, 20), FLOOR, { config });
  assert.deepEqual(h.holidays.map((v) => v.id), ['halloween']);
  assert.equal(h.weather.source, 'holiday');
});

test('config.holidays.add：加這一層自己的節日；也可以先 off 同一個 id 再加，等於換掉它', async () => {
  const c = await load();
  const founding = hday('founding', 6, 15, { weather: { kind: 'fog', intensity: 0.4, visibilityM: 500 }, tags: ['town'] });
  const at = J(2027, 6, 15, 12);
  const snap = c.composeSnapshot(at, FLOOR, { config: { holidays: { add: [founding] } } });
  assert.deepEqual(snap.holidays.map((h) => h.id), ['founding']);
  assert.deepEqual(snap.holidays[0].tags, ['town']);
  assert.equal(snap.holidays[0].occurrence, 'founding@2027');
  assert.equal(snap.weather.kind, 'fog');
  assert.equal(snap.weather.visibilityM, 500);
  assert.equal(snap.weather.source, 'holiday');
  // 別的節日不受影響
  assert.deepEqual(c.composeSnapshot(XMAS, FLOOR, { config: { holidays: { add: [founding] } } }).holidays.map((h) => h.id), ['christmas']);
  // 換掉聖誕節
  const mine = hday('christmas', 12, 24, { days: 1, weather: { kind: 'rain', intensity: 0.2 } });
  const swapped = c.composeSnapshot(XMAS, FLOOR, { config: { holidays: { off: ['christmas'], add: [mine] } } });
  assert.equal(swapped.weather.kind, 'rain');
  assert.equal(swapped.holidays[0].endMs, J(2026, 12, 25));
  // 和表裡已有的 id 重複又沒有 off，會丟錯
  assert.throws(() => c.composeSnapshot(XMAS, FLOOR, { config: { holidays: { add: [mine] } } }), /christmas|重複/);
});

test('config.mode: fixed：天氣固定，source 是 floor，沒有覆寫時 untilMs 是 null；強度沒寫時晴是 0、其他是 0.6', async () => {
  const c = await load();
  const mk = (fixed) => c.composeSnapshot(PLAIN, FLOOR, { config: { mode: 'fixed', fixed } }).weather;
  assert.deepEqual(mk({ kind: 'snow', intensity: 0.8, visibilityM: 250 }),
    { kind: 'snow', shown: null, intensity: 0.8, fadeS: 90, visibilityM: 250, source: 'floor', untilMs: null });
  assert.equal(mk({ kind: 'clear' }).intensity, 0);
  assert.equal(mk({ kind: 'fog' }).intensity, 0.6);
  // 固定的天氣不管什麼時候都一樣
  const a = c.composeSnapshot(PLAIN, FLOOR, { config: { mode: 'fixed', fixed: { kind: 'rain', intensity: 0.5 } } }).weather;
  const b = c.composeSnapshot(PLAIN + 3 * DAY, FLOOR, { config: { mode: 'fixed', fixed: { kind: 'rain', intensity: 0.5 } } }).weather;
  assert.deepEqual(a, b);
});

test('config.climate：這一層自己的氣候（固定參數或五季的表）', async () => {
  const c = await load();
  const always = { wetShare: 1, wetMinutes: [10, 20], stormShare: 0 };
  const never = { wetShare: 0, wetMinutes: [10, 20], stormShare: 0 };
  for (let i = 0; i < 30; i++) {
    const t = PLAIN + i * 97 * 60 * SEC;
    assert.equal(c.composeSnapshot(t, FLOOR, { config: { climate: always, holidays: false } }).weather.kind, 'rain');
    assert.equal(c.composeSnapshot(t, FLOOR, { config: { climate: never, holidays: false } }).weather.kind, 'clear');
  }
  // 固定參數：和直接丟給 weatherAt 一樣
  const mid = { wetShare: 0.5, wetMinutes: [20, 60], stormShare: 0.5 };
  for (let i = 0; i < 40; i++) {
    const t = PLAIN + i * 53 * 60 * SEC;
    const w = c.composeSnapshot(t, FLOOR, { config: { climate: mid } }).weather;
    const s = weatherAt(t, mid, seed());
    assert.equal(w.kind, s.kind);
    assert.equal(w.untilMs, s.endMs);
  }
  // 五季的表：照季節（含過渡）取參數，和 climateAt 一樣
  const table = {
    spring: { wetShare: 1, wetMinutes: [10, 20], stormShare: 0 },
    plum: { wetShare: 1, wetMinutes: [10, 20], stormShare: 1 },
    summer: { wetShare: 0, wetMinutes: [10, 20], stormShare: 0 },
    autumn: { wetShare: 0.5, wetMinutes: [10, 20], stormShare: 0 },
    winter: { wetShare: 0, wetMinutes: [10, 20], stormShare: 0 },
  };
  const june = J(2027, 6, 20, 9);
  assert.equal(seasonAt(june), 'plum');
  for (let i = 0; i < 20; i++) {
    const t = june + i * 41 * 60 * SEC;
    const w = c.composeSnapshot(t, FLOOR, { config: { climate: table }, holidayTable: [] }).weather;
    const s = weatherAt(t, (day) => climateAt(day, table), seed());
    assert.equal(w.kind, s.kind);
    assert.equal(w.kind, 'storm');
  }
  assert.equal(c.composeSnapshot(J(2027, 8, 1, 9), FLOOR, { config: { climate: table }, holidayTable: [] }).weather.kind, 'clear');
});

test('節日自己的氣候不受樓層氣候影響：萬聖節照節日的參數', async () => {
  const c = await load();
  const never = { wetShare: 0, wetMinutes: [10, 20], stormShare: 0 };
  const t = J(2026, 10, 31, 20);
  assert.deepEqual(c.composeSnapshot(t, FLOOR, { config: { climate: never } }).weather, c.composeSnapshot(t, FLOOR).weather);
});

test('季節：不受樓層設定影響', async () => {
  const c = await load();
  for (const config of [{}, { weather: false }, { holidays: false }, FIXED_CFG, { climate: { wetShare: 1, wetMinutes: [10, 20], stormShare: 0 } }]) {
    assert.equal(c.composeSnapshot(PLAIN, FLOOR, { config }).season, seasonAt(PLAIN));
  }
});

// ─── untilMs 的每一種來源 ─────────────────────────────────────────────────────

test('untilMs 來源 1：排程這一段的結束', async () => {
  const c = await load();
  const w = c.composeSnapshot(PLAIN, FLOOR).weather;
  assert.equal(w.untilMs, weatherAt(PLAIN, undefined, seed()).endMs);
  assert.ok(w.untilMs > PLAIN);
  // 在這一刻的前一毫秒問，答案一樣；在 untilMs 問，換成下一段
  assert.equal(c.composeSnapshot(w.untilMs - 1, FLOOR).weather.untilMs, w.untilMs);
  assert.ok(c.composeSnapshot(w.untilMs, FLOOR).weather.untilMs > w.untilMs);
});

test('untilMs 來源 2：目前套用的節日結束（固定天氣）', async () => {
  const c = await load();
  assert.equal(c.composeSnapshot(XMAS, FLOOR).weather.untilMs, XMAS_END);
  // 中秋：9/25 當天，延長到 9/26 的 24 時
  assert.equal(c.composeSnapshot(J(2026, 9, 25, 22), FLOOR).weather.untilMs, J(2026, 9, 27));
});

test('untilMs 來源 2：節日在排程段落中間結束（節日用氣候參數）', async () => {
  const c = await load();
  const climate = { wetShare: 0.4, wetMinutes: [6, 25], stormShare: 0.6 };
  // 預設的節日都在塔內 0 時結束，剛好是排程區塊的邊界，碰不到「在段落中間結束」。
  // 所以用樓層自己寫的節日（hours 寫到隔天 6 時）來驗這個情況
  const table = [{ id: 'night', date: { solar: [10, 31] }, hours: [0, 30], climate }];
  const end = J(2026, 11, 1, 6);
  let found = 0;
  for (let floor = 1; floor <= 60 && found < 3; floor++) {
    const before = end - SEC;
    const s = weatherAt(before, climate, seed(floor));
    if (s.endMs <= end) continue; // 這一層剛好在節日結束時換段，不是要找的情況
    found++;
    const w = c.composeSnapshot(before, floor, { holidayTable: table }).weather;
    assert.equal(w.untilMs, end, `第 ${floor} 層`);
    assert.ok(w.untilMs < s.endMs);
    // 節日結束後換回一般排程
    assert.equal(c.composeSnapshot(end, floor, { holidayTable: table }).weather.source, 'schedule');
  }
  assert.equal(found, 3, '找不到節日在排程段落中間結束的層');
});

test('untilMs 來源 3：下一個節日比排程段落先開始', async () => {
  const c = await load();
  // 這個節日從 6/20 的 12 時才開始，所以比排程段落的結束早
  const noon = hday('noon', 6, 20, { hours: [12, 36], weather: { kind: 'snow', intensity: 0.5 } });
  const at = J(2027, 6, 20, 11, 30);
  let found = 0;
  for (let floor = 1; floor <= 60 && found < 3; floor++) {
    const s = weatherAt(at, undefined, seed(floor));
    if (s.endMs <= J(2027, 6, 20, 12)) continue;
    found++;
    const w = c.composeSnapshot(at, floor, { holidayTable: [noon] }).weather;
    assert.equal(w.source, 'schedule');
    assert.equal(w.untilMs, J(2027, 6, 20, 12), `第 ${floor} 層`);
    assert.ok(w.untilMs < s.endMs);
    // 節日開始的那一刻換成節日的天氣
    assert.equal(c.composeSnapshot(w.untilMs, floor, { holidayTable: [noon] }).weather.source, 'holiday');
  }
  assert.equal(found, 3);
});

test('untilMs 來源 3：節日進行中，之後會開始 priority 不低於它的節日，就在那一刻改變；比它低的不算', async () => {
  const c = await load();
  const long = hday('long', 6, 10, { days: 3, priority: 1, weather: { kind: 'rain', intensity: 0.5 } });
  const later = (priority) => hday('later', 6, 11, { priority, weather: { kind: 'snow', intensity: 0.4 } });
  const at = J(2027, 6, 10, 12);
  assert.equal(c.composeSnapshot(at, FLOOR, { holidayTable: [long, later(1)] }).weather.untilMs, J(2027, 6, 11));
  assert.equal(c.composeSnapshot(at, FLOOR, { holidayTable: [long, later(5)] }).weather.untilMs, J(2027, 6, 11));
  assert.equal(c.composeSnapshot(at, FLOOR, { holidayTable: [long, later(0)] }).weather.untilMs, J(2027, 6, 13));
  // 後來的節日沒有改天氣的設定，也不算
  assert.equal(c.composeSnapshot(at, FLOOR, { holidayTable: [long, hday('quiet', 6, 11, { priority: 9 })] }).weather.untilMs, J(2027, 6, 13));
});

test('untilMs 來源 4：覆寫的 untilMs；沒有 untilMs 的覆寫是 null', async () => {
  const c = await load();
  const until = PLAIN + 3 * 60 * SEC;
  const w = c.composeSnapshot(PLAIN, FLOOR, { overrides: [{ level: 'story', kind: 'rain', intensity: 0.5, untilMs: until }] }).weather;
  assert.equal(w.untilMs, until);
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { overrides: [{ level: 'story', kind: 'rain', intensity: 0.5 }] }).weather.untilMs, null);
  // 樓層固定被有 untilMs 的覆寫蓋過時，也是覆寫的 untilMs
  const f = c.composeSnapshot(PLAIN, FLOOR, { config: FIXED_CFG, overrides: [{ level: 'event', kind: 'rain', untilMs: until }] }).weather;
  assert.equal(f.untilMs, until);
});

test('untilMs 來源 5：shuffle 的下一格；也不會超過節日結束', async () => {
  const c = await load();
  const t = J(2027, 4, 1, 10, 0, 30);
  assert.equal(c.composeSnapshot(t, FLOOR).weather.untilMs, J(2027, 4, 1, 10, 2));
  // 節日最後一格：結束時刻比格子早或一樣
  const last = c.composeSnapshot(J(2027, 4, 1, 23, 59, 30), FLOOR).weather;
  assert.equal(last.untilMs, J(2027, 4, 2));
  // 格子比節日長：以節日結束為準
  const odd = hday('odd', 6, 1, { shuffle: { everyS: 100000, fadeS: 5 } });
  const w = c.composeSnapshot(J(2027, 6, 1, 23, 59), FLOOR, { holidayTable: [odd] }).weather;
  assert.equal(w.source, 'holiday');
  assert.ok(w.untilMs <= J(2027, 6, 2));
});

test('untilMs 是 null 的情況：樓層固定又沒有覆寫、weather: false', async () => {
  const c = await load();
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { config: FIXED_CFG }).weather.untilMs, null);
  assert.equal(c.composeSnapshot(PLAIN, FLOOR, { config: { weather: false } }).weather.untilMs, null);
});

test('untilMs 一定比現在晚，照它再問一次會換一個答案或換一段', async () => {
  const c = await load();
  for (const t of pickTimes(60, J(2026, 10, 25), 70 * DAY)) {
    const w = c.composeSnapshot(t, FLOOR).weather;
    assert.ok(w.untilMs > t, `${t}`);
    const w2 = c.composeSnapshot(w.untilMs, FLOOR).weather;
    assert.ok(w2.untilMs > w.untilMs);
  }
});

// ─── 直接到位、預報 ───────────────────────────────────────────────────────────

test('節日中途、段落中途去問：答案直接到位，不需要先問過之前的時刻，也不受問的順序影響', async () => {
  const c = await load();
  const times = [XMAS, J(2026, 10, 31, 23, 41, 9), J(2027, 4, 1, 13, 7, 33), PLAIN, J(2026, 9, 26, 3, 15)];
  const direct = times.map((t) => c.composeSnapshot(t, FLOOR));
  // 反過來、夾著別的時刻問，結果都一樣
  const shuffled = [...times].reverse();
  for (const t of shuffled) {
    c.composeSnapshot(t - 5 * DAY, FLOOR);
    c.composeSnapshot(t + 3 * HOUR, 7);
    assert.deepEqual(c.composeSnapshot(t, FLOOR), direct[times.indexOf(t)]);
  }
  assert.equal(direct[0].holidays[0].startMs, J(2026, 12, 24));
  assert.equal(direct[4].holidays[0].id, 'mid-autumn');
  assert.equal(direct[4].weather.source, 'holiday');
});

test('forecast 和 composeSnapshot 一致：隨機抽 200 個時刻，天氣相同；段落頭尾相接', async () => {
  const c = await load();
  // 涵蓋萬聖節、跨年和聖誕
  const from = J(2026, 10, 20);
  const to = J(2027, 1, 10);
  const segs = c.forecast(from, to, FLOOR);
  assert.ok(segs.length > 100);
  assert.equal(segs[0].startMs, from);
  assert.equal(segs.at(-1).endMs, to);
  for (let i = 0; i < segs.length; i++) {
    assert.deepEqual(Object.keys(segs[i]).sort(), ['endMs', 'intensity', 'kind', 'shown', 'source', 'startMs']);
    assert.ok(segs[i].endMs > segs[i].startMs);
    if (i > 0) assert.equal(segs[i].startMs, segs[i - 1].endMs);
  }
  assert.ok(segs.some((s) => s.source === 'holiday') && segs.some((s) => s.source === 'schedule'));
  for (const t of pickTimes(200, from, to - from)) {
    const seg = segs.find((s) => s.startMs <= t && t < s.endMs);
    const w = c.composeSnapshot(t, FLOOR).weather;
    assert.equal(seg.kind, w.kind, `${t}`);
    assert.equal(seg.intensity, w.intensity);
    assert.equal(seg.source, w.source);
    assert.ok(w.untilMs >= seg.endMs || seg.endMs === to);
  }
});

test('forecast：愚人節一天 720 格，覆寫不算進預報，樓層設定要算', async () => {
  const c = await load();
  const day = c.forecast(J(2027, 4, 1), J(2027, 4, 2), FLOOR);
  assert.equal(day.length, 720);
  assert.ok(day.every((s) => s.source === 'holiday' && s.endMs - s.startMs === 120 * SEC));
  const withOverride = c.forecast(J(2027, 4, 1), J(2027, 4, 1, 6), FLOOR, { overrides: [EVENT] });
  assert.deepEqual(withOverride, day.slice(0, 180));
  // 樓層固定：整段只有一格
  const fixed = c.forecast(J(2027, 4, 1), J(2027, 4, 2), FLOOR, { config: FIXED_CFG });
  assert.deepEqual(fixed, [{ kind: 'storm', shown: null, intensity: 0.9, source: 'floor', startMs: J(2027, 4, 1), endMs: J(2027, 4, 2) }]);
});

test('forecast：範圍的頭尾不在段落交界時，第一段從 fromMs 開始、最後一段裁到 toMs', async () => {
  const c = await load();
  const ranges = [
    // 排程段落中間到排程段落中間
    [J(2027, 6, 20, 9, 13, 27), J(2027, 6, 21, 4, 41, 52)],
    // 節日（用氣候參數）中間到節日中間
    [J(2026, 10, 31, 10, 7, 3), J(2026, 10, 31, 22, 55, 41)],
    // 愚人節的 shuffle 格子中間
    [J(2027, 4, 1, 10, 0, 45), J(2027, 4, 1, 10, 9, 17)],
    // 從排程跨進節日，在節日中間結束
    [J(2026, 12, 23, 22, 31, 5), J(2026, 12, 24, 3, 9, 41)],
    // 很短，頭尾在同一段裡
    [J(2027, 8, 20, 15, 20, 7), J(2027, 8, 20, 15, 20, 8)],
  ];
  let trimmedTail = 0;
  for (const [from, to] of ranges) {
    const segs = c.forecast(from, to, FLOOR);
    assert.ok(segs.length >= 1);
    assert.equal(segs[0].startMs, from, `${from} 的第一段`);
    assert.equal(segs.at(-1).endMs, to, `${to} 的最後一段`);
    for (let i = 0; i < segs.length; i++) {
      assert.ok(segs[i].endMs > segs[i].startMs);
      if (i > 0) assert.equal(segs[i].startMs, segs[i - 1].endMs);
      // 每一段的內容，和在這一段開頭去問 composeSnapshot 一樣；結束不會超過它說的 untilMs
      const w = c.composeSnapshot(segs[i].startMs, FLOOR).weather;
      assert.equal(segs[i].kind, w.kind);
      assert.equal(segs[i].intensity, w.intensity);
      assert.equal(segs[i].source, w.source);
      assert.ok(segs[i].endMs <= w.untilMs);
    }
    // 最後一段的真正結束比 toMs 晚，就是被裁過的
    const last = segs.at(-1);
    if (c.composeSnapshot(last.startMs, FLOOR).weather.untilMs > to) trimmedTail++;
    // 最後一刻問到的天氣就是最後一段
    assert.equal(c.composeSnapshot(to - 1, FLOOR).weather.kind, last.kind);
  }
  assert.ok(trimmedTail >= 3, `要有不少範圍的尾端真的被裁過，只有 ${trimmedTail} 個`);
});

test('forecast：範圍不合理丟錯，空範圍是空陣列', async () => {
  const c = await load();
  assert.deepEqual(c.forecast(PLAIN, PLAIN, FLOOR), []);
  assert.throws(() => c.forecast(PLAIN + 1, PLAIN, FLOOR), RangeError);
  assert.throws(() => c.forecast(NaN, PLAIN, FLOOR), TypeError);
  assert.throws(() => c.forecast(PLAIN, '5', FLOOR), TypeError);
  assert.throws(() => c.forecast(PLAIN, PLAIN + DAY, 1.5), TypeError);
});

// ─── 選項 ─────────────────────────────────────────────────────────────────────

test('選項：holidayTable 預設是節日模組的 DEFAULT_HOLIDAYS；自訂的表照用', async () => {
  const c = await load();
  assert.deepEqual(c.composeSnapshot(XMAS, FLOOR, { holidayTable: DEFAULT_HOLIDAYS }), c.composeSnapshot(XMAS, FLOOR));
  assert.deepEqual(c.composeSnapshot(XMAS, FLOOR, { holidayTable: [] }).holidays, []);
  assert.throws(() => c.composeSnapshot(XMAS, FLOOR, { holidayTable: [{ id: 'bad' }] }), TypeError);
});

test('選項：dayOf 原樣轉給節日模組', async () => {
  const c = await load();
  const utcDay = (ms) => Math.floor(ms / DAY) * DAY;
  // 聖誕節 12/24 的 0 時：塔內時間（UTC+9）的 0 時，用 UTC 日界線就是塔內時間 9 時
  const early = J(2026, 12, 24, 5);
  assert.equal(c.composeSnapshot(early, FLOOR).holidays[0]?.id, 'christmas');
  assert.deepEqual(c.composeSnapshot(early, FLOOR, { dayOf: utcDay }).holidays, []);
  const later = J(2026, 12, 24, 10);
  assert.equal(c.composeSnapshot(later, FLOOR, { dayOf: utcDay }).holidays[0].startMs, Date.UTC(2026, 11, 24));
});

test('覆寫和輸入檢查：格式不對丟出說明清楚的錯誤', async () => {
  const c = await load();
  const bad = (options, re) => assert.throws(() => c.composeSnapshot(PLAIN, FLOOR, options), (e) => (e instanceof TypeError || e instanceof RangeError) && re.test(e.message));
  bad({ overrides: [{ level: 'floor', kind: 'rain' }] }, /level/);
  bad({ overrides: [{ level: 'story', kind: 'hail' }] }, /kind/);
  bad({ overrides: [{ level: 'story', kind: 'rain', intensity: 2 }] }, /intensity/);
  bad({ overrides: [{ level: 'story', kind: 'rain', fadeS: -1 }] }, /fadeS/);
  bad({ overrides: [{ level: 'story', kind: 'rain', untilMs: 'x' }] }, /untilMs/);
  bad({ overrides: 'rain' }, /overrides/);
  bad({ overrides: [null] }, /overrides/);
  bad({ towerSeed: 1.5 }, /towerSeed/);
  bad({ dayOf: 5 }, /dayOf/);
  bad({ config: { mode: 'sideways' } }, /mode/);
  assert.throws(() => c.composeSnapshot(NaN, FLOOR), (e) => e instanceof TypeError && /ms/.test(e.message));
  assert.throws(() => c.composeSnapshot(PLAIN, 'a'), (e) => e instanceof TypeError && /floor/.test(e.message));
  assert.throws(() => c.composeSnapshot(PLAIN, 2.5), TypeError);
});

// ─── checkConfig ──────────────────────────────────────────────────────────────

test('checkConfig：沒給或給空物件，回傳整理好的預設設定；整理過的再整理一次不變', async () => {
  const c = await load();
  const dflt = { weather: true, holidays: { off: [], add: [] }, mode: null, fixed: null, climate: null, season: false };
  assert.deepEqual(c.checkConfig(undefined), dflt);
  assert.deepEqual(c.checkConfig(null), dflt);
  assert.deepEqual(c.checkConfig({}), dflt);
  const full = c.checkConfig({
    weather: false,
    holidays: { off: ['christmas'], add: [hday('x', 6, 15, { weather: { kind: 'rain' } })] },
    mode: 'fixed',
    fixed: { kind: 'fog' },
    climate: { wetShare: 0.2, wetMinutes: [5, 9], stormShare: 0 },
  });
  assert.equal(full.weather, false);
  assert.deepEqual(full.holidays.off, ['christmas']);
  assert.equal(full.holidays.add[0].id, 'x');
  assert.deepEqual(full.fixed, { kind: 'fog', intensity: 0.6, visibilityM: null });
  assert.deepEqual(full.climate, { wetShare: 0.2, wetMinutes: [5, 9], stormShare: 0 });
  assert.deepEqual(c.checkConfig(full), full);
  assert.equal(c.checkConfig({ holidays: false }).holidays, false);
  assert.equal(c.checkConfig({ weather: true }).weather, true);
  // 不改傳進來的物件
  const input = { holidays: { off: ['a'] } };
  c.checkConfig(input);
  assert.deepEqual(input, { holidays: { off: ['a'] } });
});

test('checkConfig：格式不對丟出說明清楚的錯誤（欄位名稱在訊息裡）', async () => {
  const c = await load();
  const bad = (config, field) => assert.throws(() => c.checkConfig(config),
    (e) => (e instanceof TypeError || e instanceof RangeError) && e.message.includes(field),
    `${JSON.stringify(config)} 應該丟出提到 ${field} 的錯誤`);
  bad(5, 'config');
  bad([], 'config');
  bad('x', 'config');
  bad({ weather: 'no' }, 'weather');
  bad({ weather: 0 }, 'weather');
  bad({ holidays: 'off' }, 'holidays');
  bad({ holidays: [] }, 'holidays');
  bad({ holidays: { off: 'christmas' } }, 'off');
  bad({ holidays: { off: [1] } }, 'off');
  bad({ holidays: { add: {} } }, 'add');
  bad({ holidays: { add: [{ id: 'x' }] } }, 'add');
  bad({ holidays: { add: [hday('x', 6, 15), hday('x', 6, 16)] } }, 'add');
  bad({ mode: 'sideways' }, 'mode');
  bad({ mode: 'fixed' }, 'fixed');
  bad({ mode: 'fixed', fixed: { kind: 'hail' } }, 'fixed');
  bad({ mode: 'fixed', fixed: { kind: 'rain', intensity: 3 } }, 'fixed');
  bad({ mode: 'fixed', fixed: { kind: 'rain', visibilityM: 0 } }, 'fixed');
  bad({ mode: 'fixed', fixed: 'rain' }, 'fixed');
  bad({ fixed: { kind: 'rain' } }, 'fixed');
  bad({ mode: 'tower', fixed: { kind: 'rain' } }, 'fixed');
  bad({ climate: 5 }, 'climate');
  bad({ climate: { wetShare: 2, wetMinutes: [6, 25], stormShare: 0 } }, 'wetShare');
  bad({ climate: { wetShare: 0.1, wetMinutes: [30, 6], stormShare: 0 } }, 'wetMinutes');
  bad({ climate: { wetShare: 0.1, wetMinutes: [6, 25], stormShare: -1 } }, 'stormShare');
  bad({ climate: {} }, 'climate');
  // 五季的表要五季都有，每一季都要檢查
  const ok = { wetShare: 0.1, wetMinutes: [6, 25], stormShare: 0.1 };
  bad({ climate: { spring: ok, plum: ok, summer: ok, autumn: ok } }, 'winter');
  bad({ climate: { spring: ok, plum: ok, summer: { ...ok, wetShare: 9 }, autumn: ok, winter: ok } }, 'summer');
});

// ─── 和時區無關 ───────────────────────────────────────────────────────────────

test('和時區無關：四種 TZ 各跑一次，合成和預報的輸出逐字相同', async () => {
  const code = `
    const c = await import(${JSON.stringify(COMPOSE_URL)});
    const J = (y, m, d, h = 0) => Date.UTC(y, m - 1, d, h) - 9 * 3600000;
    const times = [J(2026, 12, 24, 17), J(2026, 10, 31, 23), J(2027, 4, 1, 10), J(2027, 4, 5, 12), J(2026, 9, 25, 22), J(2027, 8, 20, 15), J(2027, 2, 5, 3)];
    const out = {
      snaps: times.flatMap((t) => [c.composeSnapshot(t, 22), c.composeSnapshot(t, 5, { towerSeed: 77 })]),
      forecast: c.forecast(J(2026, 12, 23), J(2026, 12, 27), 22),
      aprilFools: c.forecast(J(2027, 4, 1), J(2027, 4, 1, 3), 22),
    };
    process.stdout.write(JSON.stringify({ off: new Date(0).getTimezoneOffset(), data: out }));
  `;
  const expectOffset = { UTC: 0, 'Asia/Hong_Kong': -480, 'Asia/Tokyo': -540, 'America/Los_Angeles': 480 };
  const results = {};
  for (const tz of Object.keys(expectOffset)) {
    const raw = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    });
    const parsed = JSON.parse(raw);
    assert.equal(parsed.off, expectOffset[tz], `TZ=${tz} 沒有生效`);
    results[tz] = JSON.stringify(parsed.data);
  }
  const base = JSON.parse(results.UTC);
  assert.ok(base.snaps.some((s) => s.holidays.length > 0), '測試資料裡要有節日');
  assert.ok(base.forecast.length > 5);
  assert.equal(base.aprilFools.length, 90);
  for (const tz of Object.keys(results)) assert.equal(results[tz], results.UTC, `TZ=${tz} 和 UTC 不同`);
});

test('checkConfig：自己加的節日和預設節日撞 id，沒有先關掉預設的，就是設定有錯', async () => {
  const c = await load();
  assert.throws(() => c.checkConfig({ holidays: { add: [hday('christmas', 12, 25)] } }),
    (e) => e instanceof TypeError && e.message.includes('christmas') && e.message.includes('add') && e.message.includes('重複'));
  // 關掉的那一個不是別的 id：還是撞
  assert.throws(() => c.checkConfig({ holidays: { off: ['halloween'], add: [hday('christmas', 12, 25)] } }), /christmas/);
  // 先關掉預設的，再自己加同樣的 id：可以
  const ok = c.checkConfig({ holidays: { off: ['christmas'], add: [hday('christmas', 12, 25)] } });
  assert.deepEqual(ok.holidays.off, ['christmas']);
  assert.equal(ok.holidays.add[0].id, 'christmas');
  // 新的 id、沒有節日設定、整個關掉：都可以
  assert.doesNotThrow(() => c.checkConfig({ holidays: { add: [hday('summer-fair', 7, 20)] } }));
  assert.doesNotThrow(() => c.checkConfig({ holidays: { off: ['christmas'] } }));
  assert.doesNotThrow(() => c.checkConfig({ holidays: false }));
  assert.doesNotThrow(() => c.checkConfig({}));
});

test('checkConfig：撞 id 的設定整理過一次再整理，結果不變；通過檢查的設定算得出快照', async () => {
  const c = await load();
  const config = { holidays: { off: ['christmas'], add: [hday('christmas', 12, 25)] } };
  const once = c.checkConfig(config);
  assert.deepEqual(c.checkConfig(once), once);
  assert.doesNotThrow(() => c.composeSnapshot(Date.UTC(2027, 11, 24, 12, 0, 0), 80, { towerSeed: 1, config, overrides: [] }));
});

// ─── 照樓層的天氣清單抽天氣 ───────────────────────────────────────────────────

const CYCLE_LIST = [
  { state: 'clear_sky', weight: 50, kind: 'clear' },
  { state: 'cloud_deck_surge', weight: 30, kind: null },
  { state: 'squall_line', weight: 20, kind: 'storm' },
];
const WET_LIST = [
  { state: 'clear_sky', weight: 40, kind: 'clear' },
  { state: 'drizzle', weight: 25, kind: 'rain' },
  { state: 'thunder', weight: 10, kind: 'storm' },
  { state: 'powder', weight: 10, kind: 'snow' },
  { state: 'haze', weight: 15, kind: null },
];
const loadCycle = () => import('../cycle.js');
const intensityOf = (kind) => (kind === null ? null : kind === 'clear' ? 0 : 0.6);

test('有清單、沒寫 mode：照清單抽。source 是 cycle，shown 是清單裡的名稱，淡入 90 秒，和 cycleWeatherAt 一致', async () => {
  const c = await load();
  const y = await loadCycle();
  let nulls = 0;
  for (const ms of pickTimes(300, J(2027, 3, 1), 200 * DAY)) {
    const snap = c.composeSnapshot(ms, FLOOR, { config: { holidays: false }, cycle: CYCLE_LIST });
    const w = y.cycleWeatherAt(ms, CYCLE_LIST, seed());
    assert.deepEqual(snap.weather, { kind: w.kind, shown: w.state, intensity: intensityOf(w.kind), fadeS: 90, visibilityM: null, source: 'cycle', untilMs: w.endMs }, String(ms));
    if (w.kind === null) nulls += 1;
  }
  assert.ok(nulls > 30, `kind 是 null 的項目抽到 ${nulls} 次`);
});

test('kind 是 null 的項目：kind 和 intensity 都是 null，不當成晴；shown 還是原名', async () => {
  const c = await load();
  const y = await loadCycle();
  const ms = pickTimes(400, J(2027, 3, 1), 200 * DAY).find((t) => y.cycleWeatherAt(t, CYCLE_LIST, seed()).kind === null);
  const w = c.composeSnapshot(ms, FLOOR, { config: { holidays: false }, cycle: CYCLE_LIST }).weather;
  assert.equal(w.kind, null);
  assert.equal(w.intensity, null);
  assert.equal(w.shown, 'cloud_deck_surge');
  assert.equal(w.source, 'cycle');
});

test('沒有清單的樓層：和以前完全一樣（有沒有給 cycle 欄位、給 undefined 或 null 都一樣）', async () => {
  const c = await load();
  for (const ms of [PLAIN, XMAS, J(2027, 4, 1, 12), J(2027, 10, 31, 8), ...pickTimes(40, J(2027, 1, 1), 300 * DAY)]) {
    const base = c.composeSnapshot(ms, FLOOR);
    assert.deepEqual(c.composeSnapshot(ms, FLOOR, { cycle: undefined }), base);
    assert.deepEqual(c.composeSnapshot(ms, FLOOR, { cycle: null }), base);
    assert.equal(base.weather.shown, null);
    assert.notEqual(base.weather.source, 'cycle');
  }
});

test("mode: 'tower'：有清單也不用，照季節排程，和沒有清單時一樣", async () => {
  const c = await load();
  for (const ms of [PLAIN, XMAS, ...pickTimes(60, J(2027, 1, 1), 300 * DAY)]) {
    assert.deepEqual(c.composeSnapshot(ms, FLOOR, { config: { mode: 'tower' }, cycle: CYCLE_LIST }), c.composeSnapshot(ms, FLOOR), String(ms));
  }
});

test("mode: 'cycle' 沒有清單：丟出說明清楚的錯誤；有清單可以；mode: 'fixed' 照舊蓋過清單", async () => {
  const c = await load();
  assert.throws(() => c.composeSnapshot(PLAIN, FLOOR, { config: { mode: 'cycle' } }), (e) => e instanceof TypeError && /cycle/.test(e.message) && /清單/.test(e.message));
  assert.throws(() => c.forecast(PLAIN, PLAIN + HOUR, FLOOR, { config: { mode: 'cycle' } }), /清單/);
  assert.doesNotThrow(() => c.composeSnapshot(PLAIN, FLOOR, { config: { mode: 'cycle' }, cycle: CYCLE_LIST }));
  const fixed = c.composeSnapshot(PLAIN, FLOOR, { config: FIXED_CFG, cycle: CYCLE_LIST }).weather;
  assert.equal(fixed.source, 'floor');
  assert.equal(fixed.kind, 'storm');
  // checkConfig 只看形狀，不知道這一層有沒有清單
  assert.equal(c.checkConfig({ mode: 'cycle' }).mode, 'cycle');
  assert.equal(c.checkConfig({ mode: 'tower' }).mode, 'tower');
  assert.equal(c.checkConfig({}).mode, null);
});

test('清單的形狀不對：合成丟出說明清楚的錯誤', async () => {
  const c = await load();
  for (const cycle of [[], 'x', [{ state: 'a', weight: 0, kind: null }], [{ state: 'a', weight: 1, kind: 'hail' }], [5]]) {
    assert.throws(() => c.composeSnapshot(PLAIN, FLOOR, { cycle }), TypeError, JSON.stringify(cycle));
  }
});

test('season：預設關，完全照清單的權重；寫 true 才乘季節倍數；沒有清單或 mode 不是 cycle 時寫了也不影響', async () => {
  const c = await load();
  const y = await loadCycle();
  const times = pickTimes(400, J(2027, 6, 8), 20 * DAY); // 梅雨
  let differ = 0;
  for (const ms of times) {
    const off = c.composeSnapshot(ms, FLOOR, { config: { holidays: false }, cycle: WET_LIST }).weather;
    const on = c.composeSnapshot(ms, FLOOR, { config: { holidays: false, season: true }, cycle: WET_LIST }).weather;
    assert.equal(off.shown, y.cycleWeatherAt(ms, WET_LIST, seed()).state, '關：照清單');
    assert.equal(on.shown, y.cycleWeatherAt(ms, WET_LIST, seed(), { season: true }).state, '開：乘季節倍數');
    if (on.shown !== off.shown) differ += 1;
  }
  assert.ok(differ > 0, '開了之後有些時刻的天氣不一樣');
  for (const ms of times.slice(0, 50)) {
    assert.deepEqual(c.composeSnapshot(ms, FLOOR, { config: { season: true } }), c.composeSnapshot(ms, FLOOR), '沒有清單：寫了 season 也一樣');
    assert.deepEqual(c.composeSnapshot(ms, FLOOR, { config: { season: true, mode: 'tower' }, cycle: WET_LIST }), c.composeSnapshot(ms, FLOOR, { config: { mode: 'tower' } }), 'tower：寫了 season 也一樣');
  }
});

test('checkConfig：season 要是 true 或 false', async () => {
  const c = await load();
  assert.equal(c.checkConfig({ season: true }).season, true);
  assert.equal(c.checkConfig({}).season, false);
  for (const bad of ['yes', 1, null, {}]) assert.throws(() => c.checkConfig({ season: bad }), (e) => e instanceof TypeError && e.message.includes('season'), String(bad));
  const full = c.checkConfig({ mode: 'cycle', season: true });
  assert.deepEqual(c.checkConfig(full), full);
});

// 一個明天才有的節日：6/15 全天
const DAY_OF = J(2027, 6, 15, 10, 7, 13);
const holidayCfg = (extra) => ({ holidayTable: [hday('special', 6, 15, { days: 1, afterDays: 0, ...extra })], cycle: CYCLE_LIST });

test('節日指定天氣：在清單之上，source 是 holiday，shown 是 null；關掉節日、關掉個別節日之後回到清單；weather: false 就是樓層固定的晴', async () => {
  const c = await load();
  const y = await loadCycle();
  const withHoliday = c.composeSnapshot(DAY_OF, FLOOR, holidayCfg({ weather: { kind: 'snow', intensity: 0.5 } }));
  assert.deepEqual({ kind: withHoliday.weather.kind, shown: withHoliday.weather.shown, source: withHoliday.weather.source }, { kind: 'snow', shown: null, source: 'holiday' });
  assert.equal(withHoliday.holidays.length, 1);
  const back = (config) => c.composeSnapshot(DAY_OF, FLOOR, { ...holidayCfg({ weather: { kind: 'snow', intensity: 0.5 } }), config }).weather;
  const w = y.cycleWeatherAt(DAY_OF, CYCLE_LIST, seed());
  assert.equal(back({ holidays: false }).shown, w.state);
  assert.equal(back({ holidays: false }).source, 'cycle');
  assert.equal(back({ holidays: { off: ['special'] } }).source, 'cycle');
  const noWeather = back({ weather: false });
  assert.deepEqual({ kind: noWeather.kind, source: noWeather.source }, { kind: 'clear', source: 'floor' });
});

test('節日只改氣候：在 cycle 下不改天氣，節日還是出現在快照的 holidays 裡；在季節排程下照舊會改', async () => {
  const c = await load();
  const y = await loadCycle();
  const climate = { wetShare: 1, wetMinutes: [30, 60], stormShare: 1 };
  const cfg = holidayCfg({ climate });
  const snap = c.composeSnapshot(DAY_OF, FLOOR, cfg);
  const w = y.cycleWeatherAt(DAY_OF, CYCLE_LIST, seed());
  assert.equal(snap.weather.source, 'cycle');
  assert.equal(snap.weather.shown, w.state);
  assert.equal(snap.weather.untilMs, w.endMs, '只改氣候的節日不會讓清單的段落提早結束');
  assert.deepEqual(snap.holidays.map((h) => h.id), ['special']);
  const tower = c.composeSnapshot(DAY_OF, FLOOR, { holidayTable: cfg.holidayTable });
  assert.equal(tower.weather.source, 'holiday');
  assert.equal(tower.weather.kind, 'storm');
});

test('愚人節（shuffle）：在清單裡等機率跳，每 everyS 秒一格，source 是 holiday，kind 和 shown 照抽到的那一項，淡入照節日設定', async () => {
  const c = await load();
  const y = await loadCycle();
  const cfg = holidayCfg({ shuffle: { everyS: 120, fadeS: 10 } });
  const states = new Set();
  for (let i = 0; i < 400; i++) {
    const ms = J(2027, 6, 15, 0, 0, 30) + i * 7 * 60 * SEC / 2;
    const snap = c.composeSnapshot(ms, FLOOR, cfg);
    const slot = y.shuffleSlotOf(ms, 120000);
    const item = CYCLE_LIST[y.shuffleIndex(CYCLE_LIST, seed(), slot)];
    const slotEnd = y.slotStartMs(0) + (slot + 1) * 120000;
    assert.deepEqual(
      { kind: snap.weather.kind, shown: snap.weather.shown, intensity: snap.weather.intensity, fadeS: snap.weather.fadeS, source: snap.weather.source, untilMs: snap.weather.untilMs },
      { kind: item.kind, shown: item.state, intensity: intensityOf(item.kind), fadeS: 10, source: 'holiday', untilMs: Math.min(slotEnd, J(2027, 6, 16)) },
      String(ms),
    );
    states.add(item.state);
  }
  assert.equal(states.size, 3, '清單的每一項都抽得到');
  // 只有一項的清單：一直是那一項
  const one = [{ state: 'only', weight: 5, kind: null }];
  for (let i = 0; i < 50; i++) {
    const w = c.composeSnapshot(J(2027, 6, 15, 1) + i * 97 * SEC, FLOOR, { ...cfg, cycle: one }).weather;
    assert.deepEqual({ shown: w.shown, kind: w.kind, source: w.source }, { shown: 'only', kind: null, source: 'holiday' });
  }
});

test('愚人節（shuffle）那一格的結束時間，不會越過格子中間才開始、而且會接手天氣的節日：清單和季節排程都一樣，預報和快照一致', async () => {
  const c = await load();
  const shuffle = hday('shuffle', 6, 15, { days: 1, afterDays: 0, shuffle: { everyS: 120, fadeS: 10 } });
  const startsAt = J(2027, 6, 15, 0, 0, 40); // 第一格（0～120 秒）的中間
  const hours = [(40 / 3600), 5];
  for (const priority of [0, 5]) {
    const later = hday('later', 6, 15, { days: 1, afterDays: 0, hours, weather: { kind: 'snow', intensity: 0.5 }, priority });
    for (const withList of [true, false]) {
      const cfg = { holidayTable: [shuffle, later], ...(withList ? { cycle: CYCLE_LIST } : {}) };
      const label = `priority ${priority}，${withList ? '有清單' : '沒有清單'}`;
      const before = c.composeSnapshot(J(2027, 6, 15, 0, 0, 10), FLOOR, cfg).weather;
      assert.equal(before.source, 'holiday', label);
      assert.equal(before.untilMs, startsAt, `${label}：這一格在後面那個節日開始的那一刻結束`);
      const after = c.composeSnapshot(startsAt, FLOOR, cfg).weather;
      assert.deepEqual({ kind: after.kind, source: after.source }, { kind: 'snow', source: 'holiday' }, label);
      const segs = c.forecast(J(2027, 6, 15, 0, 0, 0), J(2027, 6, 15, 0, 5, 0), FLOOR, cfg);
      assert.equal(segs.some((seg) => seg.startMs < startsAt && seg.endMs > startsAt), false, `${label}：預報沒有一段橫跨節日開始`);
    }
  }
});

test('愚人節在季節排程下（沒有清單）：行為完全不變', async () => {
  const c = await load();
  const tableOnly = { holidayTable: [hday('special', 6, 15, { days: 1, afterDays: 0, shuffle: { everyS: 120, fadeS: 10 } })] };
  for (let i = 0; i < 60; i++) {
    const ms = J(2027, 6, 15, 2) + i * 311 * SEC;
    const snap = c.composeSnapshot(ms, FLOOR, tableOnly);
    assert.equal(snap.weather.source, 'holiday');
    assert.equal(snap.weather.shown, null);
    assert.ok(['clear', 'rain', 'storm'].includes(snap.weather.kind));
  }
});

test('劇情覆寫和全塔事件在清單之上；交還之後回到清單', async () => {
  const c = await load();
  const cfg = { config: { holidays: false }, cycle: CYCLE_LIST };
  const base = c.composeSnapshot(PLAIN, FLOOR, cfg).weather;
  assert.equal(base.source, 'cycle');
  const story = c.composeSnapshot(PLAIN, FLOOR, { ...cfg, overrides: [{ level: 'story', kind: 'rain', intensity: 0.5 }] }).weather;
  assert.deepEqual({ kind: story.kind, shown: story.shown, source: story.source }, { kind: 'rain', shown: null, source: 'story' });
  const event = c.composeSnapshot(PLAIN, FLOOR, { ...cfg, overrides: [{ level: 'story', kind: 'rain' }, { level: 'event', kind: 'snow' }] }).weather;
  assert.deepEqual({ kind: event.kind, source: event.source }, { kind: 'snow', source: 'event' });
  assert.deepEqual(c.composeSnapshot(PLAIN, FLOOR, { ...cfg, overrides: [] }).weather, base);
});

test('預報（有清單）：頭尾相接、覆蓋整段，每一段的 kind、shown、source 等於那一段起點和結束前一毫秒的快照；每段都有 shown', async () => {
  const c = await load();
  for (const [name, cfg, from] of [
    ['清單', { config: { holidays: false }, cycle: WET_LIST }, J(2027, 6, 20)],
    ['清單加愚人節', holidayCfg({ shuffle: { everyS: 120, fadeS: 10 } }), J(2027, 6, 14, 23, 30)],
    ['清單加指定天氣的節日', holidayCfg({ weather: { kind: 'snow', intensity: 0.5 } }), J(2027, 6, 14, 20)],
    ['沒有清單', {}, J(2027, 6, 20)],
  ]) {
    const to = from + 6 * HOUR;
    const segs = c.forecast(from, to, FLOOR, cfg);
    assert.ok(segs.length >= 1, name);
    assert.equal(segs[0].startMs, from, name);
    assert.equal(segs.at(-1).endMs, to, name);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      assert.ok('shown' in s, `${name}：預報每一段都有 shown`);
      if (i) assert.equal(s.startMs, segs[i - 1].endMs, `${name}：頭尾相接`);
      for (const t of [s.startMs, s.endMs - 1]) {
        const w = c.composeSnapshot(t, FLOOR, cfg).weather;
        assert.deepEqual({ kind: s.kind, shown: s.shown, source: s.source, intensity: s.intensity }, { kind: w.kind, shown: w.shown, source: w.source, intensity: w.intensity }, `${name}：${t}`);
      }
    }
  }
});

// ─── 預報和快照一致：跨過節日開始的邊界 ───────────────────────────────────────

// 預設節日表。聖誕（12/24 起）指定天氣，愚人節（4/1 起）是 shuffle，萬聖節（10/31 起）只改氣候
const checkAgainstSnapshots = (c, segs, cfg, name) => {
  assert.ok(segs.length >= 1, name);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (i) assert.equal(s.startMs, segs[i - 1].endMs, `${name}：頭尾相接`);
    for (const t of [s.startMs, s.startMs + Math.floor((s.endMs - s.startMs) / 2), s.endMs - 1]) {
      const w = c.composeSnapshot(t, FLOOR, cfg).weather;
      assert.deepEqual({ kind: s.kind, shown: s.shown, source: s.source, intensity: s.intensity }, { kind: w.kind, shown: w.shown, source: w.source, intensity: w.intensity }, `${name}：${t}`);
    }
  }
};

test('預報（有清單）跨過「指定天氣的節日開始」：清單那一段在節日開始時結束，每一段的快照都一致', async () => {
  const c = await load();
  const y = await loadCycle();
  const cfg = { cycle: WET_LIST };
  // 找一年，聖誕開始前後兩格抽到同一個索引：清單的那一段本來會橫跨節日開始，最能抓到「沒被節日截斷」的錯
  let year = null;
  for (let candidate = 2026; candidate <= 2040 && year === null; candidate++) {
    const at = J(candidate, 12, 24);
    if (y.pickIndex(WET_LIST, seed(), y.slotOf(at - 1)) === y.pickIndex(WET_LIST, seed(), y.slotOf(at))) year = candidate;
  }
  assert.ok(year !== null, '2026 到 2040 年裡找不到清單那一段橫跨聖誕開始的年份');
  const start = J(year, 12, 24); // 聖誕開始
  const direct = y.cycleWeatherAt(start - 15 * 60 * SEC, WET_LIST, seed());
  assert.ok(direct.endMs > start, '清單那一段本來比節日開始還長');
  const segs = c.forecast(start - 4 * HOUR, start + 9 * HOUR, FLOOR, cfg);
  checkAgainstSnapshots(c, segs, cfg, `${year} 聖誕`);
  const before = segs.filter((s) => s.startMs < start);
  const after = segs.filter((s) => s.startMs >= start);
  assert.ok(before.length >= 1 && before.every((s) => s.source === 'cycle'));
  assert.equal(before.at(-1).endMs, start, '清單的最後一段在節日開始的那一刻結束');
  assert.equal(after[0].startMs, start);
  assert.equal(after[0].source, 'holiday', '節日開始之後就是節日的天氣');
  const w = c.composeSnapshot(start - 15 * 60 * SEC, FLOOR, cfg).weather;
  assert.equal(w.source, 'cycle');
  assert.equal(w.untilMs, start, `untilMs 在節日開始的那一刻，不是清單那一段的結束 ${direct.endMs}`);
});

test('預報（有清單）跨過愚人節開始：清單那一段在 4/1 0 時結束，之後每 2 分鐘一格，快照一致', async () => {
  const c = await load();
  const cfg = { cycle: WET_LIST };
  const start = J(2027, 4, 1);
  const segs = c.forecast(J(2027, 3, 31, 23, 20), J(2027, 4, 1, 0, 30), FLOOR, cfg);
  checkAgainstSnapshots(c, segs, cfg, '愚人節');
  const before = segs.filter((s) => s.startMs < start);
  assert.ok(before.every((s) => s.source === 'cycle'));
  assert.equal(before.at(-1).endMs, start);
  assert.ok(segs.filter((s) => s.startMs >= start).every((s) => s.source === 'holiday' && s.endMs - s.startMs <= 120 * SEC));
});

test('預報（有清單）跨過只改氣候的節日開始（萬聖節）：清單的段落不會被切開，和關掉節日時完全一樣', async () => {
  const c = await load();
  const from = J(2026, 10, 30, 20);
  const to = J(2026, 11, 1, 8);
  const withHoliday = c.forecast(from, to, FLOOR, { cycle: WET_LIST });
  const without = c.forecast(from, to, FLOOR, { cycle: WET_LIST, config: { holidays: false } });
  assert.deepEqual(withHoliday, without);
  assert.ok(withHoliday.every((s) => s.source === 'cycle'));
  const start = J(2026, 10, 31);
  const around = withHoliday.find((s) => s.startMs < start && s.endMs > start);
  // 如果剛好有一段橫跨節日開始，它的結束沒有被節日提早
  if (around) assert.ok(around.endMs > start);
  const snap = c.composeSnapshot(J(2026, 10, 30, 23, 45), FLOOR, { cycle: WET_LIST });
  const plain = c.composeSnapshot(J(2026, 10, 30, 23, 45), FLOOR, { cycle: WET_LIST, config: { holidays: false } });
  assert.equal(snap.weather.untilMs, plain.weather.untilMs, '只改氣候的節日不會讓 untilMs 提早');
});

test('清單的形狀不對：合成丟出的錯誤說明前面有「cycle：」，說明是哪個參數', async () => {
  const c = await load();
  assert.throws(() => c.composeSnapshot(PLAIN, FLOOR, { cycle: [] }), (e) => e instanceof TypeError && e.message.startsWith('cycle：') && e.message.includes('不能是空的'));
  assert.throws(() => c.forecast(PLAIN, PLAIN + HOUR, FLOOR, { cycle: 'x' }), (e) => e.message.startsWith('cycle：'));
});
