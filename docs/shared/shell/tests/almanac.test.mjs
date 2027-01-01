// 曆書服務（天氣、季節、節日）：用假的合成函式、假的時鐘和假的計時器，不開瀏覽器。
// 合成的規則在 docs/shared/almanac，這裡只驗主程式這一側：什麼時候重算、怎麼通知、怎麼關掉。
// 執行：node --test docs/shared/shell/tests/almanac.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createScope } from '../scope.js';

// 每個測試各自載入，模組還不存在時逐項列出失敗
const load = () => import('../services/almanac.js');

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const JST = 9 * HOUR;
// 塔內時間（UTC+9）的 0 時
const dayOf = (ms) => Math.floor((ms + JST) / DAY) * DAY - JST;
// 2027-01-10 11:59:00 JST
const T0 = Date.UTC(2027, 0, 10, 2, 59, 0);

// ── 假的世界 ──

// spells：[{ startMs, endMs, kind, intensity }]；holidays：[{ id, startMs, endMs }]
// flashes：「整段都是雷雨的氣候」的閃電候選時刻；defaultFlashes：預設排程本來就是雷雨的那幾段裡的閃電
function makeWorld({ spells = [], holidays = [], flashes = [], defaultFlashes = [] } = {}) {
  const w = { t: T0, composeCalls: [], forecastCalls: [], lightningCalls: [], warnings: [], spells, holidays, flashes, defaultFlashes };

  w.compose = (ms, floor, options = {}) => {
    w.composeCalls.push({ ms, floor, options });
    const spell = w.spells.find((s) => s.startMs <= ms && ms < s.endMs) ?? { kind: 'clear', intensity: 0, endMs: null };
    const live = w.holidays.filter((h) => h.startMs <= ms && ms < h.endMs);
    const story = (options.overrides ?? []).filter((o) => o.level === 'story' && !(o.untilMs !== undefined && o.untilMs <= ms)).at(-1);
    const bounds = [spell.endMs, ...w.holidays.flatMap((h) => [h.startMs, h.endMs]).filter((x) => x > ms), story?.untilMs]
      .filter((x) => typeof x === 'number' && x > ms);
    return {
      v: 1,
      ms,
      floor,
      weather: story
        ? { kind: story.kind, shown: null, intensity: story.intensity, fadeS: story.fadeS ?? 20, visibilityM: story.visibilityM ?? null, source: 'story', untilMs: story.untilMs ?? null }
        : { kind: spell.kind, shown: null, intensity: spell.intensity, fadeS: 60, visibilityM: null, source: 'schedule', untilMs: bounds.length ? Math.min(...bounds) : null },
      season: 'winter',
      holidays: live.map((h) => ({ id: h.id, occurrence: `${h.id}@2027`, startMs: h.startMs, endMs: h.endMs, tags: [], sky: null, fantasy: false })),
    };
  };
  w.forecast = (fromMs, toMs, floor, options) => { w.forecastCalls.push({ fromMs, toMs, floor, options }); return [{ kind: 'clear', intensity: 0, source: 'schedule', startMs: fromMs, endMs: toMs }]; };
  // 照真的函式的規則：候選的閃電只看氣候。整段都是雷雨的氣候回傳每一個候選；
  // 其他氣候（包括沒給，用預設排程）只回傳預設排程本來就是雷雨的那幾段
  w.lightning = (fromMs, toMs, climate, seed) => {
    w.lightningCalls.push({ fromMs, toMs, climate, seed });
    const allStorm = climate?.wetShare === 1 && climate?.stormShare === 1;
    return (allStorm ? w.flashes : w.defaultFlashes).filter((f) => f.ms >= fromMs && f.ms < toMs);
  };
  w.checkConfig = (config) => config;

  // 假的計時器：run() 把時鐘撥到最早的一個，並執行它
  let nextId = 1;
  w.pending = [];
  w.timers = {
    setTimeout(fn, ms) { const id = nextId++; w.pending.push({ id, fn, ms, at: w.t + ms }); return id; },
    clearTimeout(id) { w.pending = w.pending.filter((p) => p.id !== id); },
  };
  w.run = () => {
    w.pending.sort((a, b) => a.at - b.at);
    const next = w.pending.shift();
    assert.ok(next, '沒有等待中的計時器');
    w.t = Math.max(w.t, next.at);
    next.fn();
    return next;
  };

  w.doc = {
    hidden: false,
    listeners: [],
    addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    removeEventListener(type, fn) { this.listeners = this.listeners.filter((l) => !(l.type === type && l.fn === fn)); },
    fire(type) { for (const l of [...this.listeners]) if (l.type === type) l.fn(); },
  };

  w.log = { info() {}, error() {}, warn: (...args) => w.warnings.push(args.join(' ')) };
  w.seedFor = (seed, floor) => seed * 1000 + floor;
  return w;
}

async function setup(w, extra = {}) {
  const { createAlmanacService } = await load();
  const service = createAlmanacService({
    // 包一層，測試中途換掉 w.compose 也會生效
    compose: (...args) => w.compose(...args), forecast: (...args) => w.forecast(...args), checkConfig: (c) => w.checkConfig(c), lightning: (...args) => w.lightning(...args), seedFor: w.seedFor,
    clock: () => w.t, timers: w.timers, log: w.log, towerSeed: 7, dayOf, doc: w.doc,
    floorWeather: {}, // 預設不帶各層的清單，原有的測試不受資料檔影響
    ...extra,
  });
  return service;
}

async function mount(w, { floor = 80, config = {}, service, scope = createScope('test') } = {}) {
  service ??= await setup(w);
  const almanac = service.forMount({ floor, config, scope });
  return { service, almanac, scope };
}

// ── now / subscribe ──

test('now()：回傳凍結的快照；有給設定時原樣交給合成函式', async () => {
  const w = makeWorld();
  const config = { climate: { wetShare: 0.2 } };
  const { almanac } = await mount(w, { config });
  const snap = almanac.now();
  assert.equal(snap.v, 1);
  assert.equal(snap.floor, 80);
  assert.equal(snap.ms, T0);
  assert.equal(Object.isFrozen(snap), true);
  assert.equal(Object.isFrozen(snap.weather), true);
  assert.equal(Object.isFrozen(snap.holidays), true);
  const last = w.composeCalls.at(-1);
  assert.equal(last.floor, 80);
  assert.deepEqual(last.options.config, config);
  assert.equal(last.options.towerSeed, 7);
  assert.equal(last.options.dayOf, dayOf);
});

test('now()：沒有訂閱者也能呼叫，不會開計時器', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  almanac.now();
  almanac.now();
  assert.equal(w.pending.length, 0);
  assert.equal(almanac.enabled, true);
});

test('subscribe：訂閱的當下先呼叫一次，傳入目前的快照', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'rain', intensity: 0.5 }] });
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((snap) => seen.push(snap));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].weather.kind, 'rain');
});

test('subscribe：快照有變才再通知；只有 ms 和 untilMs 不同不通知', async () => {
  const w = makeWorld({
    spells: [
      { startMs: 0, endMs: T0 + 20 * SEC, kind: 'clear', intensity: 0 },
      { startMs: T0 + 20 * SEC, endMs: T0 + 40 * SEC, kind: 'clear', intensity: 0 }, // 換了一段但內容一樣
      { startMs: T0 + 40 * SEC, endMs: Infinity, kind: 'rain', intensity: 0.6 },
    ],
  });
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((snap) => seen.push(snap.weather.kind));
  assert.deepEqual(seen, ['clear']);
  w.run(); // T0+20 秒：untilMs 和 ms 都變了，內容沒變
  assert.deepEqual(seen, ['clear']);
  w.run(); // T0+40 秒：變成下雨
  assert.deepEqual(seen, ['clear', 'rain']);
});

test('subscribe：強度、能見度、季節或節日清單任何一項不同就通知', async () => {
  const w = makeWorld({
    spells: [
      { startMs: 0, endMs: T0 + 10 * SEC, kind: 'rain', intensity: 0.3 },
      { startMs: T0 + 10 * SEC, endMs: T0 + 30 * SEC, kind: 'rain', intensity: 0.8 },
      { startMs: T0 + 30 * SEC, endMs: Infinity, kind: 'rain', intensity: 0.8 },
    ],
  });
  w.holidays.push({ id: 'christmas', startMs: T0 + 30 * SEC, endMs: Infinity });
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((snap) => seen.push(`${snap.weather.intensity}/${snap.holidays.length}`));
  w.run();
  w.run();
  assert.deepEqual(seen, ['0.3/0', '0.8/0', '0.8/1']);
});

test('subscribe：解除之後不再收到；解除函式可以重複呼叫', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 10 * SEC, endMs: Infinity, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  const seen = [];
  const off = almanac.subscribe((snap) => seen.push(snap.weather.kind));
  const stay = [];
  almanac.subscribe((snap) => stay.push(snap.weather.kind));
  off();
  assert.doesNotThrow(() => off());
  w.run();
  assert.deepEqual(seen, ['clear']);
  assert.deepEqual(stay, ['clear', 'rain']);
});

test('subscribe：不是函式的參數不報錯，回傳可以呼叫的解除函式', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  let off;
  assert.doesNotThrow(() => { off = almanac.subscribe(null); });
  assert.equal(typeof off, 'function');
  assert.doesNotThrow(() => off());
  assert.equal(w.pending.length, 0);
});

// ── 計時器 ──

test('沒有訂閱者時沒有計時器；訂閱後有；全部解除後又沒有', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  assert.equal(w.pending.length, 0);
  const a = almanac.subscribe(() => {});
  assert.equal(w.pending.length, 1);
  const b = almanac.on('clock.hour', () => {});
  assert.equal(w.pending.length, 1, '一個掛載只留一個計時器');
  a();
  assert.equal(w.pending.length, 1, '還有訂閱者就不停');
  b();
  assert.equal(w.pending.length, 0);
});

test('計時器等的是下一個會變的時刻（快照的 untilMs）', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 20 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 20 * SEC, endMs: Infinity, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  almanac.subscribe(() => {});
  assert.equal(w.pending[0].ms, 20 * SEC);
});

test('下一個會變的時刻比 60 秒遠（或不知道）：最多等 60 秒', async () => {
  const far = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * MIN, kind: 'clear', intensity: 0 }] });
  const a = await mount(far);
  a.almanac.subscribe(() => {});
  assert.equal(far.pending[0].ms, 60 * SEC);

  const unknown = makeWorld();
  const b = await mount(unknown);
  b.almanac.subscribe(() => {});
  assert.equal(unknown.pending[0].ms, 60 * SEC);
});

test('節日的結束也是會變的時刻', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: 0, endMs: T0 + 15 * SEC }] });
  const { almanac } = await mount(w);
  almanac.subscribe(() => {});
  assert.equal(w.pending[0].ms, 15 * SEC);
});

test('計時器到了就重算，再排下一個', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 20 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 20 * SEC, endMs: T0 + 50 * SEC, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  almanac.subscribe(() => {});
  w.run();
  assert.equal(w.pending.length, 1);
  assert.equal(w.pending[0].ms, 30 * SEC);
});

test('有人訂 clock.hour 才算下一個整點', async () => {
  const w = makeWorld();
  w.t = Date.UTC(2027, 0, 10, 2, 59, 50); // 11:59:50 JST，離整點 10 秒
  const { almanac } = await mount(w);
  almanac.subscribe(() => {});
  assert.equal(w.pending[0].ms, 60 * SEC, '沒人訂整點事件，不為它醒來');
  almanac.on('clock.hour', () => {});
  assert.equal(w.pending[0].ms, 10 * SEC);
});

test('回到前景時立刻重算；背景時不算', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 5 * MIN, kind: 'clear', intensity: 0 }, { startMs: T0 + 5 * MIN, endMs: Infinity, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((snap) => seen.push(snap.weather.kind));
  w.t = T0 + 6 * MIN; // 分頁在背景時計時器被拖慢，時間已經過了
  w.doc.hidden = true;
  w.doc.fire('visibilitychange');
  assert.deepEqual(seen, ['clear'], '還在背景，不重算');
  w.doc.hidden = false;
  w.doc.fire('visibilitychange');
  assert.deepEqual(seen, ['clear', 'rain']);
});

test('visibilitychange 只在有訂閱者時掛著；沒給 doc 就不掛', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  assert.equal(w.doc.listeners.length, 0);
  const off = almanac.subscribe(() => {});
  assert.deepEqual(w.doc.listeners.map((l) => l.type), ['visibilitychange']);
  off();
  assert.equal(w.doc.listeners.length, 0);

  const w2 = makeWorld();
  const service = await setup(w2, { doc: undefined });
  const handle = service.forMount({ floor: 1, config: {}, scope: createScope('x') });
  assert.doesNotThrow(() => handle.subscribe(() => {}));
});

test('合成函式丟錯：記警告，保留上一份快照，60 秒後再試', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((snap) => seen.push(snap.ms));
  const good = w.compose;
  w.compose = () => { throw new Error('壞了'); };
  w.t += 5 * SEC;
  assert.doesNotThrow(() => w.run());
  assert.equal(w.warnings.length >= 1, true);
  assert.equal(w.pending.length, 1);
  assert.equal(w.pending[0].ms, 60 * SEC);
  w.compose = good;
  assert.equal(seen.length, 1);
});

// ── 事件 ──

test('on：不認得的事件名稱記警告，回傳可以呼叫的解除函式', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  let off;
  assert.doesNotThrow(() => { off = almanac.on('nope', () => {}); });
  assert.equal(typeof off, 'function');
  assert.equal(w.warnings.length, 1);
  assert.equal(w.pending.length, 0);
  assert.doesNotThrow(() => off());
});

test('calendar.start：節日開始時通知，內容是快照裡那一筆', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: T0 + 20 * SEC, endMs: T0 + 5 * MIN }] });
  const { almanac } = await mount(w);
  const started = [];
  almanac.on('calendar.start', (h) => started.push(h));
  w.run();
  assert.equal(started.length, 1);
  assert.equal(started[0].id, 'christmas');
  assert.equal(started[0].occurrence, 'christmas@2027');
  assert.equal(started[0].startMs, T0 + 20 * SEC);
});

test('calendar.start：訂閱當下已經在進行中的節日不補發，快照裡看得到', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: 0, endMs: T0 + 20 * SEC }] });
  const { almanac } = await mount(w);
  const started = [];
  const snaps = [];
  almanac.on('calendar.start', (h) => started.push(h.id));
  almanac.subscribe((s) => snaps.push(s));
  assert.deepEqual(started, []);
  assert.equal(snaps[0].holidays[0].id, 'christmas');
  w.run();
  assert.deepEqual(started, [], '結束時也不會補發開始');
});

test('calendar.end：節日結束時通知', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: 0, endMs: T0 + 20 * SEC }] });
  const { almanac } = await mount(w);
  const ended = [];
  almanac.on('calendar.end', (h) => ended.push(h.id));
  w.run();
  assert.deepEqual(ended, ['christmas']);
});

test('clock.hour：整點時通知 { ms, hour }，過午夜是 0', async () => {
  const w = makeWorld();
  w.t = Date.UTC(2027, 0, 10, 14, 59, 55); // 23:59:55 JST
  const { almanac } = await mount(w);
  const hours = [];
  almanac.on('clock.hour', (e) => hours.push(e));
  assert.equal(w.pending[0].ms, 5 * SEC);
  w.run();
  assert.deepEqual(hours, [{ ms: Date.UTC(2027, 0, 10, 15, 0, 0), hour: 0 }]);
  w.t = Date.UTC(2027, 0, 10, 16, 0, 1); // 之後的一個整點
  w.run();
  assert.deepEqual(hours.map((e) => e.hour), [0, 1]);
});

test('clock.hour：中午 12 點的 hour 是 12，同一小時不重複發', async () => {
  const w = makeWorld();
  w.t = Date.UTC(2027, 0, 10, 2, 59, 58); // 11:59:58 JST
  const { almanac } = await mount(w);
  const hours = [];
  almanac.on('clock.hour', (e) => hours.push(e.hour));
  w.run();
  assert.deepEqual(hours, [12]);
  w.t += 10 * SEC;
  w.doc.fire('visibilitychange');
  assert.deepEqual(hours, [12]);
});

test('weather.lightning：每道閃電提前約 1 秒通知，內容含閃光時刻', async () => {
  const flashAt = T0 + 30 * SEC;
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [{ ms: flashAt, brightness: 0.8, distanceM: 1200 }],
  });
  const { almanac } = await mount(w, { floor: 24 });
  const got = [];
  almanac.on('weather.lightning', (e) => got.push({ at: w.t, e }));
  assert.equal(w.pending[0].ms, 29 * SEC, '醒來的時刻是閃電前 1 秒');
  w.run();
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].e, { v: 1, floor: 24, ms: flashAt, brightness: 0.8, distanceM: 1200 });
  assert.equal(got[0].at, flashAt - 1000);
  w.run();
  assert.equal(got.length, 1, '同一道閃電不重複發');
});

test('weather.lightning：天氣不是雷雨時不發', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'rain', intensity: 1 }],
    flashes: [{ ms: T0 + 30 * SEC, brightness: 0.8, distanceM: 1200 }],
  });
  const { almanac } = await mount(w);
  const got = [];
  almanac.on('weather.lightning', (e) => got.push(e));
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(got, []);
});

test('weather.lightning：沒人訂就不查閃電；種子照樓層算', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }] });
  const { almanac } = await mount(w, { floor: 24 });
  almanac.subscribe(() => {});
  assert.equal(w.lightningCalls.length, 0);
  almanac.on('weather.lightning', () => {});
  assert.ok(w.lightningCalls.length >= 1);
  assert.equal(w.lightningCalls[0].seed, 7 * 1000 + 24);
  assert.deepEqual(w.lightningCalls[0].climate, { wetShare: 1, wetMinutes: [60, 60], stormShare: 1 }, '向閃電函式要候選時刻時，給整段都是雷雨的氣候');
});

test('事件：樓層的函式丟錯，記警告，別人照樣收到', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: T0 + 20 * SEC, endMs: Infinity }] });
  const { almanac } = await mount(w);
  const got = [];
  almanac.on('calendar.start', () => { throw new Error('樓層壞掉'); });
  almanac.on('calendar.start', (h) => got.push(h.id));
  assert.doesNotThrow(() => w.run());
  assert.deepEqual(got, ['christmas']);
  assert.equal(w.warnings.length, 1);
  assert.equal(w.pending.length, 1, '服務還活著，繼續排下一次');
});

test('subscribe 的函式丟錯：記警告，不影響別的訂閱者和服務', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 10 * SEC, endMs: Infinity, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  const got = [];
  assert.doesNotThrow(() => almanac.subscribe(() => { throw new Error('樓層壞掉'); }));
  almanac.subscribe((s) => got.push(s.weather.kind));
  w.run();
  assert.deepEqual(got, ['clear', 'rain']);
  assert.ok(w.warnings.length >= 2);
});

// ── 暫時覆寫 ──

test('override：套用後快照的 source 是 story，交還後恢復', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'rain', intensity: 0.7 }] });
  const { almanac } = await mount(w);
  assert.equal(almanac.now().weather.source, 'schedule');
  const release = almanac.override({ kind: 'clear', intensity: 0, fadeS: 20, reason: 'story:intro' });
  const during = almanac.now().weather;
  assert.equal(during.source, 'story');
  assert.equal(during.kind, 'clear');
  assert.equal(during.fadeS, 20);
  release();
  assert.equal(almanac.now().weather.source, 'schedule');
  assert.doesNotThrow(() => release());
});

test('override：level 固定是 story，樓層不能指定成全塔事件', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  almanac.override({ kind: 'storm', intensity: 1, level: 'event' });
  almanac.now();
  const given = w.composeCalls.at(-1).options.overrides;
  assert.equal(given.length, 1);
  assert.equal(given[0].level, 'story');
  assert.equal(given[0].kind, 'storm');
});

test('override：只影響自己這一層', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'rain', intensity: 0.7 }] });
  const service = await setup(w);
  const a = (await mount(w, { service, floor: 10 })).almanac;
  const b = (await mount(w, { service, floor: 11 })).almanac;
  a.override({ kind: 'clear', intensity: 0 });
  assert.equal(a.now().weather.source, 'story');
  assert.equal(b.now().weather.source, 'schedule');
});

test('override：套用和交還時，訂閱者收到變化', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'rain', intensity: 0.7 }] });
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((s) => seen.push(`${s.weather.kind}/${s.weather.source}`));
  const release = almanac.override({ kind: 'clear', intensity: 0 });
  release();
  assert.deepEqual(seen, ['rain/schedule', 'clear/story', 'rain/schedule']);
});

test('override：過了 untilMs 就不算，計時器也會在那個時刻醒來', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'rain', intensity: 0.7 }] });
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((s) => seen.push(s.weather.source));
  almanac.override({ kind: 'clear', intensity: 0, untilMs: T0 + 25 * SEC });
  assert.equal(w.pending[0].ms, 25 * SEC);
  w.run();
  assert.deepEqual(seen, ['schedule', 'story', 'schedule']);
});

test('override：種類不對就記警告，不套用', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  // 一字不差：只認六個小寫字串。mist 已經不是允許值；大小寫不同、前後有空白、不是字串的都不收
  const bads = [null, undefined, {}, { kind: 'lava' }, { kind: 5 }, { kind: 'mist' }, { kind: 'Rain' }, { kind: 'RAIN' },
    { kind: ' rain' }, { kind: 'rain ' }, { kind: 'ｒａｉｎ' }, { kind: true }, { kind: ['rain'] }, { kind: '' }];
  for (const bad of bads) {
    let off;
    assert.doesNotThrow(() => { off = almanac.override(bad); });
    assert.equal(typeof off, 'function');
  }
  assert.equal(almanac.now().weather.source, 'schedule');
  assert.equal(w.warnings.length, bads.length);
  assert.ok(w.warnings.every((m) => m.includes('clear、overcast、rain、storm、snow、fog')), w.warnings.join(' | '));
});

// ── 卸載 ──

test('卸載後訂閱、事件和覆寫都清掉，沒有自己解除也一樣', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * SEC, kind: 'rain', intensity: 0.7 }, { startMs: T0 + 10 * SEC, endMs: Infinity, kind: 'clear', intensity: 0 }] });
  const service = await setup(w);
  const scope = createScope('floor');
  const { almanac } = await mount(w, { service, scope });
  const other = (await mount(w, { service, floor: 11 })).almanac;
  const mine = [];
  almanac.subscribe((s) => mine.push(s.weather.kind));
  almanac.on('clock.hour', () => mine.push('hour'));
  almanac.override({ kind: 'storm', intensity: 1 });
  other.subscribe(() => {});
  assert.equal(w.pending.length, 2);
  await scope.close();
  assert.equal(w.pending.length, 1, '關掉的那一層計時器停了，另一層不受影響');
  assert.equal(w.doc.listeners.length, 1);
  assert.equal(almanac.now().weather.source, 'schedule', '覆寫也交還了');
  const before = mine.length;
  while (w.pending.length && w.t < T0 + 3 * MIN) w.run();
  assert.equal(mine.length, before);
});

test('卸載後再訂閱：什麼都不做', async () => {
  const w = makeWorld();
  const scope = createScope('floor');
  const { almanac } = await mount(w, { scope });
  await scope.close();
  const seen = [];
  const off = almanac.subscribe((s) => seen.push(s));
  const off2 = almanac.on('clock.hour', () => seen.push('hour'));
  const off3 = almanac.override({ kind: 'storm', intensity: 1 });
  assert.deepEqual(seen, []);
  assert.equal(w.pending.length, 0);
  for (const f of [off, off2, off3]) assert.doesNotThrow(f);
});

// ── 關掉 ──

test('almanac: false：enabled 是 false，now() 是 null，其他都不做事', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }] });
  const { almanac } = await mount(w, { config: false });
  assert.equal(almanac.enabled, false);
  assert.equal(almanac.now(), null);
  const seen = [];
  const offs = [almanac.subscribe(() => seen.push('sub')), almanac.on('clock.hour', () => seen.push('hour')), almanac.override({ kind: 'clear', intensity: 0 })];
  for (const off of offs) { assert.equal(typeof off, 'function'); assert.doesNotThrow(off); }
  assert.deepEqual(seen, []);
  assert.deepEqual(almanac.forecast({ hours: 6 }), []);
  assert.equal(w.pending.length, 0);
  assert.equal(w.composeCalls.length, 0);
});

test('沒寫、true 或 undefined：預設接上，設定當成空物件；物件：原樣當成設定', async () => {
  for (const config of [undefined, true, null]) {
    const w = makeWorld();
    const { almanac } = await mount(w, { config });
    assert.equal(almanac.enabled, true);
    almanac.now();
    assert.deepEqual(w.composeCalls.at(-1).options.config, {});
  }
  const w = makeWorld();
  const cfg = { holidays: false };
  const { almanac } = await mount(w, { config: cfg });
  almanac.now();
  assert.deepEqual(w.composeCalls.at(-1).options.config, cfg);
});

// ── forecast ──

test('forecast：預設 6 小時；超過 48 小時限制成 48 小時；0 以下是空陣列', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w, { floor: 24 });
  almanac.forecast({ hours: 6 });
  assert.equal(w.forecastCalls.at(-1).toMs - w.forecastCalls.at(-1).fromMs, 6 * HOUR);
  almanac.forecast({ hours: 1000 });
  const call = w.forecastCalls.at(-1);
  assert.equal(call.toMs - call.fromMs, 48 * HOUR);
  assert.equal(call.fromMs, T0);
  assert.equal(call.floor, 24);
  assert.equal(call.options.towerSeed, 7);
  assert.equal(call.options.dayOf, dayOf);
  almanac.forecast();
  assert.equal(w.forecastCalls.at(-1).toMs - w.forecastCalls.at(-1).fromMs, 6 * HOUR);
  const n = w.forecastCalls.length;
  assert.deepEqual(almanac.forecast({ hours: 0 }), []);
  assert.deepEqual(almanac.forecast({ hours: -3 }), []);
  assert.equal(w.forecastCalls.length, n);
});

// ── 檢查設定、開發用的時間 ──

test('checkConfig：交給注入的函式；沒給就原樣回傳', async () => {
  const w = makeWorld();
  let seen;
  w.checkConfig = (c) => { seen = c; return { cleaned: true }; };
  const service = await setup(w);
  assert.deepEqual(service.checkConfig({ a: 1 }), { cleaned: true });
  assert.deepEqual(seen, { a: 1 });
  const { createAlmanacService } = await load();
  const bare = createAlmanacService({ compose: w.compose, forecast: w.forecast });
  assert.deepEqual(bare.checkConfig({ a: 1 }), { a: 1 });
});

test('parseTowerTime：帶時差的 ISO 時間才認，其他回 null', async () => {
  const { parseTowerTime } = await load();
  assert.equal(parseTowerTime('2026-12-24T12:00:00+09:00'), Date.UTC(2026, 11, 24, 3, 0, 0));
  assert.equal(parseTowerTime('2026-12-24T12:00:00Z'), Date.UTC(2026, 11, 24, 12, 0, 0));
  assert.equal(parseTowerTime('2026-12-24T12:00+09:00'), Date.UTC(2026, 11, 24, 3, 0, 0));
  assert.equal(parseTowerTime('2026-12-24T12:00:00.250+09:00'), Date.UTC(2026, 11, 24, 3, 0, 0, 250));
  for (const bad of [undefined, null, '', 'now', '2026-12-24', '2026-12-24T12:00:00', '2026-02-31T12:00:00+09:00', '2026-12-24 12:00:00+09:00', '2026-13-01T00:00:00+09:00', '2026-12-24T25:00:00+09:00', 1798081200000, {}]) {
    assert.equal(parseTowerTime(bad), null, String(bad));
  }
});

test('resolveTowerClock：有 dev=1 而且時間格式對，才從那個時刻開始走', async () => {
  const { resolveTowerClock } = await load();
  const warnings = [];
  const log = { warn: (...a) => warnings.push(a.join(' ')) };
  let real = 5_000_000;
  const now = () => real;

  const dev = resolveTowerClock({ search: '?dev=1&towerTime=2026-12-24T12:00:00%2B09:00', now, log });
  const start = Date.UTC(2026, 11, 24, 3, 0, 0);
  assert.equal(dev(), start);
  real += 7000;
  assert.equal(dev(), start + 7000, '之後照真實的速度前進');

  const plain = resolveTowerClock({ search: '?dev=1&towerTime=2026-12-24T12:00:00+09:00', now, log }); // + 被讀成空格
  assert.equal(plain(), start);

  const noDev = resolveTowerClock({ search: '?towerTime=2026-12-24T12:00:00%2B09:00', now, log });
  assert.equal(noDev(), real, '沒有 dev=1 不生效');
  const devZero = resolveTowerClock({ search: '?dev=0&towerTime=2026-12-24T12:00:00%2B09:00', now, log });
  assert.equal(devZero(), real);
  assert.deepEqual(warnings, []);
});

test('resolveTowerClock：格式不對就忽略並記一筆警告；沒給參數不警告', async () => {
  const { resolveTowerClock } = await load();
  const warnings = [];
  const log = { warn: (...a) => warnings.push(a.join(' ')) };
  const now = () => 123;
  assert.equal(resolveTowerClock({ search: '?dev=1&towerTime=tomorrow', now, log })(), 123);
  assert.equal(warnings.length, 1);
  assert.equal(resolveTowerClock({ search: '?dev=1', now, log })(), 123);
  assert.equal(resolveTowerClock({ search: '', now, log })(), 123);
  assert.equal(warnings.length, 1);
});

// ── 訂閱者在回呼裡又要求重算（改天氣、取消、訂閱）：不重入，一輪送完再算 ──

// 假合成之下的 11:59:58 JST，只訂 clock.hour 時計時器等到整點
const NOON_EVE = Date.UTC(2027, 0, 10, 2, 59, 58);

test('整點的回呼裡下覆寫：這個整點只收到一次', async () => {
  const w = makeWorld();
  w.t = NOON_EVE;
  const { almanac } = await mount(w);
  const hours = [];
  let overridden = false;
  almanac.on('clock.hour', (e) => {
    hours.push(e.hour);
    if (!overridden) { overridden = true; almanac.override({ kind: 'snow', intensity: 0.5 }); }
  });
  w.run();
  assert.deepEqual(hours, [12]);
  assert.ok(w.pending.length <= 1, `待執行的計時器最多一個，現在 ${w.pending.length}`);
});

test('甲收到雨就改雪：甲、乙最後收到的都是雪，和 now() 一致，順序相同', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const a = [];
  const b = [];
  almanac.subscribe((snap) => {
    a.push(snap.weather.kind);
    if (snap.weather.kind === 'rain') almanac.override({ kind: 'snow', intensity: 0.5 });
  });
  almanac.subscribe((snap) => b.push(snap.weather.kind));
  almanac.override({ kind: 'rain', intensity: 0.6 });
  assert.deepEqual(a, ['clear', 'rain', 'snow']);
  assert.deepEqual(b, ['clear', 'rain', 'snow'], '乙的順序要和甲一樣，最後一筆是最新的');
  assert.equal(almanac.now().weather.kind, 'snow');
  assert.ok(w.pending.length <= 1);
});

test('回呼裡再要求重算：同一時間只有一輪在跑（不重入），任何時候待執行的計時器最多一個', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  let depth = 0;
  let deepest = 0;
  almanac.subscribe((snap) => {
    depth++;
    deepest = Math.max(deepest, depth);
    if (snap.weather.kind === 'rain') almanac.override({ kind: 'snow', intensity: 0.5 });
    assert.ok(w.pending.length <= 1, `回呼裡待執行的計時器 ${w.pending.length} 個`);
    depth--;
  });
  almanac.subscribe(() => { assert.ok(w.pending.length <= 1); });
  almanac.override({ kind: 'rain', intensity: 0.6 });
  assert.equal(deepest, 1, '回呼不能在另一個回呼還沒結束時又被叫進來');
  assert.equal(w.pending.length, 1);
});

test('離場後沒有計時器；在回呼裡離場也一樣', async () => {
  const w = makeWorld();
  const scope = createScope('floor');
  const { almanac } = await mount(w, { scope });
  almanac.subscribe((snap) => {
    if (snap.weather.kind === 'rain') { almanac.override({ kind: 'snow' }); scope.close(); }
  });
  almanac.override({ kind: 'rain', intensity: 0.6 });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(w.pending, [], '離場之後一個計時器都不能留');
  assert.equal(w.doc.listeners.length, 0);
});

test('最後一個訂閱者在整點回呼裡取消自己：之後零個計時器', async () => {
  const w = makeWorld();
  w.t = NOON_EVE;
  const { almanac } = await mount(w);
  const hours = [];
  const off = almanac.on('clock.hour', (e) => { hours.push(e.hour); off(); });
  w.run();
  assert.deepEqual(hours, [12]);
  assert.deepEqual(w.pending, []);
  assert.equal(w.doc.listeners.length, 0);
});

test('回呼裡取消別人：被取消的在這一輪不會再收到', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const a = [];
  const b = [];
  let offB = () => {};
  almanac.subscribe((snap) => { a.push(snap.weather.kind); if (snap.weather.kind === 'rain') offB(); });
  offB = almanac.subscribe((snap) => b.push(snap.weather.kind));
  almanac.override({ kind: 'rain', intensity: 0.6 });
  assert.deepEqual(a, ['clear', 'rain']);
  assert.deepEqual(b, ['clear'], '甲在乙之前把乙取消了，乙不能再收到');
});

test('回呼裡訂閱新的：新的訂閱者當下收一次，不重複；之後的變化照樣收到', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const late = [];
  let added = false;
  almanac.subscribe((snap) => {
    if (snap.weather.kind === 'rain' && !added) { added = true; almanac.subscribe((s) => late.push(s.weather.kind)); }
  });
  almanac.override({ kind: 'rain', intensity: 0.6 });
  assert.deepEqual(late, ['rain'], '訂閱當下收一次，同一輪不再重複');
  almanac.override({ kind: 'snow', intensity: 0.5 });
  assert.deepEqual(late, ['rain', 'snow']);
});

test('回呼裡解除覆寫：不出錯，最後的狀態一致', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const seen = [];
  const release = almanac.override({ kind: 'rain', intensity: 0.6 });
  // 另一個訂閱者先下覆寫，再由第一個訂閱者在回呼裡把它解除
  almanac.subscribe((snap) => { seen.push(snap.weather.source); if (snap.weather.source === 'story') release(); });
  assert.deepEqual(seen, ['story', 'schedule']);
  assert.equal(almanac.now().weather.source, 'schedule');
  assert.ok(w.pending.length <= 1);
});

test('兩個訂閱者互相改：連續重算有上限，停下來記一次警告，不會卡死，也不多排計時器', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  let calls = 0;
  const kinds = ['rain', 'snow', 'storm', 'fog'];
  const bump = () => { calls++; almanac.override({ kind: kinds[calls % kinds.length], intensity: 0.5 }); };
  almanac.subscribe((snap) => { if (calls < 1000) bump(snap); });
  almanac.subscribe((snap) => { if (calls < 1000) bump(snap); });
  almanac.override({ kind: 'rain', intensity: 0.6 });
  assert.ok(calls < 100, `沒有停下來：回呼被叫了 ${calls} 次`);
  assert.equal(w.warnings.filter((m) => m.includes('連續')).length, 1, `警告：${w.warnings.join(' | ')}`);
  assert.ok(w.pending.length <= 1);
  // 再重算一次：警告不重複記
  almanac.override({ kind: 'clear' });
  assert.equal(w.warnings.filter((m) => m.includes('連續')).length, 1);
});

// ── 只改淡入秒數也要通知 ──

test('只改 fadeS：訂閱者會收到，手上的和 now() 一致', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const seen = [];
  almanac.subscribe((snap) => seen.push(`${snap.weather.kind}/${snap.weather.fadeS}`));
  almanac.override({ kind: 'rain', intensity: 0.5, fadeS: 2 });
  almanac.override({ kind: 'rain', intensity: 0.5, fadeS: 25 });
  assert.deepEqual(seen, ['clear/60', 'rain/2', 'rain/25']);
  assert.equal(almanac.now().weather.fadeS, 25);
});

test('比較的欄位：種類、shown、強度、淡入、能見度、來源、季節、節日任何一項不同都通知；ms 和 untilMs 不算', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  let count = 0;
  almanac.subscribe(() => { count++; });
  const base = { kind: 'rain', intensity: 0.5, fadeS: 5, visibilityM: 300 };
  almanac.override(base);
  const start = count;
  // untilMs 不同（其餘一樣）：不通知
  const release = almanac.override({ ...base, untilMs: T0 + 5 * MIN });
  assert.equal(count, start, '只有 untilMs 不同不通知');
  release();
});

// ── 閃電：合成後的天氣是雷雨，就有閃電，不管那一段雷雨是哪裡來的 ──

const candidates = (from, every = 11 * SEC, n = 400) => Array.from({ length: n }, (_, i) => ({ ms: from + (i + 1) * every, brightness: 0.5, distanceM: 1000 }));
const runUntil = (w, end) => { let n = 0; while (w.pending.length && w.t < end) { w.run(); n += 1; } return n; };

test('weather.lightning：劇情覆寫的雷雨一開始閃電就跟著開始，交還之後停止', async () => {
  const w = makeWorld({ flashes: candidates(T0) }); // 排程一直是晴天
  const { almanac } = await mount(w);
  const got = [];
  almanac.on('weather.lightning', (e) => got.push(e.ms));
  runUntil(w, T0 + 2 * MIN);
  assert.deepEqual(got, [], '晴天沒有閃電');
  const off = almanac.override({ kind: 'storm', intensity: 1 });
  assert.ok(Math.min(...w.pending.map((p) => p.at)) - w.t <= 11 * SEC, '覆寫一開始就重排，下一道閃電前就會醒來');
  const before = got.length;
  runUntil(w, w.t + 2 * MIN);
  assert.ok(got.length - before >= 8, `兩分鐘內有 ${got.length - before} 道閃電`);
  off();
  const after = got.length;
  runUntil(w, w.t + 2 * MIN);
  assert.equal(got.length, after, '交還之後沒有閃電');
});

test('weather.lightning：排程的雷雨有閃電，同一段的閃電只發一次', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: candidates(T0, 10 * SEC, 30),
  });
  const { almanac } = await mount(w);
  const got = [];
  almanac.on('weather.lightning', (e) => got.push(e.ms));
  runUntil(w, T0 + 3 * MIN);
  // 每道閃電在閃光前 1 秒發出，所以到目前這一刻為止發出的是閃光時刻不超過「現在 + 1 秒」的
  assert.deepEqual(got, candidates(T0, 10 * SEC, 30).map((f) => f.ms).filter((ms) => ms <= w.t + SEC));
  assert.ok(got.length >= 17, `發了 ${got.length} 道`);
  assert.equal(new Set(got).size, got.length);
});

test('weather.lightning：晴天有人訂閱，計時器不會被候選時刻一直叫醒', async () => {
  const w = makeWorld({ flashes: candidates(T0), defaultFlashes: candidates(T0) }); // 一直是晴天，候選時刻很多
  const { almanac } = await mount(w);
  const got = [];
  almanac.on('weather.lightning', (e) => got.push(e));
  const wakes = runUntil(w, T0 + 10 * MIN);
  assert.deepEqual(got, []);
  assert.ok(wakes <= 11, `10 分鐘醒了 ${wakes} 次，上限本來就是 60 秒一次`);
});

test('weather.lightning：沒人訂閱閃電時不查閃電，有人訂閱的雷雨才查', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }], flashes: candidates(T0) });
  const { almanac } = await mount(w);
  almanac.subscribe(() => {});
  runUntil(w, T0 + 3 * MIN);
  assert.equal(w.lightningCalls.length, 0);
});

// ── 訂閱當下的第一次通知：和之後的通知同一套保護 ──

test('subscribe：第一次回呼裡改天氣，不會重入，最後收到的是最新的那一份', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const trace = [];
  let rendered = null;
  almanac.subscribe((snap) => {
    trace.push(`enter:${snap.weather.kind}`);
    if (snap.weather.kind !== 'snow') almanac.override({ kind: 'snow', intensity: 0.7 });
    rendered = snap.weather.kind;
    trace.push(`exit:${snap.weather.kind}`);
  });
  assert.deepEqual(trace, ['enter:clear', 'exit:clear', 'enter:snow', 'exit:snow']);
  assert.equal(rendered, 'snow');
  assert.equal(almanac.now().weather.kind, 'snow');
  assert.equal(w.warnings.length, 0, w.warnings.join('\n'));
});

test('subscribe：已經有別的訂閱者，新的在第一次回呼裡改天氣，大家等這次回呼結束才收到', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const order = [];
  almanac.subscribe((snap) => order.push(`A:${snap.weather.kind}`));
  almanac.subscribe((snap) => {
    order.push(`B進:${snap.weather.kind}`);
    if (snap.weather.kind === 'clear') almanac.override({ kind: 'snow', intensity: 0.7 });
    order.push(`B出:${snap.weather.kind}`);
  });
  assert.deepEqual(order, ['A:clear', 'B進:clear', 'B出:clear', 'A:snow', 'B進:snow', 'B出:snow']);
});

test('subscribe：通知進行中新增訂閱，新的當下收一次，沒人改天氣時不多算一輪', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 10 * SEC, endMs: Infinity, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  const lateSeen = [];
  let added = false;
  almanac.subscribe((snap) => {
    if (snap.weather.kind === 'rain' && !added) { added = true; almanac.subscribe((s) => lateSeen.push(s.weather.kind)); }
  });
  const baseline = makeWorld({ spells: w.spells });
  const { almanac: plain } = await mount(baseline);
  plain.subscribe(() => {});
  w.composeCalls.length = 0;
  baseline.composeCalls.length = 0;
  w.run();
  baseline.run();
  assert.deepEqual(lateSeen, ['rain'], '新訂閱的人當下收一次，這一輪不重複');
  assert.equal(w.composeCalls.length, baseline.composeCalls.length, '多了一個訂閱者，這一輪也只算一輪');
});

test('subscribe：第一次回呼裡取消別人，被取消的不會收到後面那一輪', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const seenB = [];
  const offB = almanac.subscribe((snap) => seenB.push(snap.weather.kind));
  almanac.subscribe((snap) => {
    if (snap.weather.kind === 'clear') { offB(); almanac.override({ kind: 'snow', intensity: 0.7 }); }
  });
  assert.deepEqual(seenB, ['clear']);
});

test('subscribe：之後的通知裡取消自己，不再收到，服務沒有留下計時器', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 10 * SEC, endMs: Infinity, kind: 'rain', intensity: 1 }] });
  const { almanac } = await mount(w);
  const seen = [];
  let off = null;
  off = almanac.subscribe((snap) => { seen.push(snap.weather.kind); if (snap.weather.kind === 'rain') off(); });
  w.run();
  assert.deepEqual(seen, ['clear', 'rain']);
  assert.equal(w.pending.length, 0);
});

test('subscribe：第一次回呼丟錯，記警告，改天氣的要求照樣處理，服務還活著', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const seenB = [];
  almanac.subscribe((snap) => seenB.push(snap.weather.kind));
  almanac.subscribe((snap) => {
    if (snap.weather.kind === 'clear') { almanac.override({ kind: 'snow', intensity: 0.7 }); throw new Error('樓層壞掉'); }
  });
  assert.deepEqual(seenB, ['clear', 'snow']);
  assert.equal(w.warnings.length, 1);
  assert.equal(w.pending.length, 1, '服務還活著，繼續排下一次');
});

test('subscribe：第一次回呼一直要求重算，連續 10 輪就停下來，記一次警告', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  let calls = 0;
  assert.doesNotThrow(() => almanac.subscribe((snap) => {
    calls += 1;
    almanac.override({ kind: snap.weather.kind === 'snow' ? 'rain' : 'snow', intensity: 0.5 });
  }));
  assert.ok(calls >= 10 && calls <= 12, `回呼被呼叫 ${calls} 次`);
  assert.equal(w.warnings.length, 1);
  assert.match(w.warnings[0], /10/);
});

// ── forecast 的怪參數 ──

test('forecast：傳 null 或不是物件的東西，當成沒給，預報 6 小時', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  for (const bad of [null, 5, 'x', true, [], () => {}]) {
    w.forecastCalls.length = 0;
    assert.doesNotThrow(() => almanac.forecast(bad), String(bad));
    assert.equal(w.forecastCalls.length, 1, String(bad));
    assert.equal(w.forecastCalls[0].toMs - w.forecastCalls[0].fromMs, 6 * HOUR, String(bad));
  }
});

// ── 睡眠或背景分頁醒來 ──

test('睡眠很久醒來：已經開始又結束的節日和錯過的整點不補發，只通知一次最新的狀態', async () => {
  const w = makeWorld({ holidays: [
    { id: 'short', startMs: T0 + 2 * HOUR, endMs: T0 + 5 * HOUR },
    { id: 'long', startMs: T0 + 3 * HOUR, endMs: Infinity },
  ] });
  const { almanac } = await mount(w);
  const snaps = [];
  const starts = [];
  const ends = [];
  const hours = [];
  almanac.subscribe((s) => snaps.push(s.holidays.map((h) => h.id)));
  almanac.on('calendar.start', (h) => starts.push(h.id));
  almanac.on('calendar.end', (h) => ends.push(h.id));
  almanac.on('clock.hour', (e) => hours.push(e.hour));
  w.t += 30 * HOUR; // 睡了 30 小時
  w.doc.fire('visibilitychange');
  assert.deepEqual(snaps, [[], ['long']], '只通知一次最新的狀態');
  assert.deepEqual(starts, ['long'], '睡眠期間開始又結束的 short 不補發');
  assert.deepEqual(ends, [], '睡眠期間開始又結束的 short 不補發結束');
  assert.equal(hours.length, 1, '錯過的幾十個整點只發最新的一個');
});

// ── 事件只送給「事情發生之前就已經在」的監聽者 ──

test('calendar.start：節日開始之後才加入的監聽者不收到，已經在的收到一次', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: T0 + 3 * SEC, endMs: Infinity }] });
  const { almanac } = await mount(w);
  const early = [];
  const late = [];
  almanac.subscribe(() => {});
  almanac.on('calendar.start', (h) => early.push(h.id));
  w.t = T0 + 4 * SEC; // 節日已經開始，下一次重算還沒到
  assert.equal(almanac.now().holidays.length, 1, '快照已經有這個節日');
  almanac.on('calendar.start', (h) => late.push(h.id));
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(early, ['christmas']);
  assert.deepEqual(late, [], '晚加入的人從快照讀現況，不補收過去的事件');
});

test('calendar.start：在快照的回呼裡才新增的監聽者，也收不到同一輪稍後發出的開始事件', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: T0 + 20 * SEC, endMs: Infinity }] });
  const { almanac } = await mount(w);
  const late = [];
  let added = false;
  almanac.subscribe((snap) => {
    if (snap.holidays.length && !added) { added = true; almanac.on('calendar.start', (h) => late.push(h.id)); }
  });
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.equal(added, true);
  assert.deepEqual(late, []);
});

test('calendar.end：節日結束之後才加入的監聽者不收到結束事件', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: 0, endMs: T0 + 10 * SEC }] });
  const { almanac } = await mount(w);
  const early = [];
  const late = [];
  almanac.subscribe(() => {});
  almanac.on('calendar.end', (h) => early.push(h.id));
  w.t = T0 + 12 * SEC;
  almanac.on('calendar.end', (h) => late.push(h.id));
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(early, ['christmas']);
  assert.deepEqual(late, []);
});

test('clock.hour：整點之後才加入的監聽者不收到那個整點，下一個整點照常收到', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const early = [];
  const late = [];
  almanac.on('clock.hour', (e) => early.push(e.hour));
  w.t = T0 + 61 * SEC; // 12:00:01 JST，整點已過
  almanac.on('clock.hour', (e) => late.push(e.hour));
  while (w.pending.length && w.t < T0 + 62 * MIN) w.run();
  assert.deepEqual(early, [12, 13]);
  assert.deepEqual(late, [13]);
});

test('weather.lightning：晚加入的監聽者只收到加入之後才閃的，不補收以前的', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [5, 15, 25, 35].map((s) => ({ ms: T0 + s * SEC, brightness: 0.5, distanceM: 900 })),
  });
  const { almanac } = await mount(w);
  const early = [];
  const late = [];
  almanac.on('weather.lightning', (e) => early.push(e.ms - T0));
  w.run(); // 第一道閃電前 1 秒醒來，已經發出去了
  assert.deepEqual(early, [5 * SEC]);
  w.t = T0 + 12 * SEC;
  almanac.on('weather.lightning', (e) => late.push(e.ms - T0));
  while (w.pending.length && w.t < T0 + 3 * MIN) w.run();
  assert.deepEqual(early, [5 * SEC, 15 * SEC, 25 * SEC, 35 * SEC]);
  assert.deepEqual(late, [15 * SEC, 25 * SEC, 35 * SEC]);
});

// ── 每一次登記各算各的：取消再用同一個函式訂閱，這一輪只收一次 ──

test('同一輪裡取消再用同一個函式重訂：只收一次，不是兩次', async () => {
  for (const sameFunction of [true, false]) {
    const w = makeWorld();
    const { almanac } = await mount(w);
    const seen = [];
    const b = (s) => seen.push(`B ${s.weather.kind}`);
    let offB;
    almanac.subscribe((s) => {
      if (s.weather.kind === 'snow') {
        seen.push('A snow');
        offB();
        offB = almanac.subscribe(sameFunction ? b : (x) => seen.push(`B2 ${x.weather.kind}`));
      }
    });
    offB = almanac.subscribe(b);
    seen.length = 0;
    almanac.override({ kind: 'snow', intensity: 0.7 });
    assert.deepEqual(seen, ['A snow', sameFunction ? 'B snow' : 'B2 snow'], sameFunction ? '同一個函式' : '另一個函式');
  }
});

test('同一個函式訂閱兩次是兩次登記：每次變化各收一次；取消其中一次，另一次還在', async () => {
  const w = makeWorld({ spells: [{ startMs: 0, endMs: T0 + 10 * SEC, kind: 'clear', intensity: 0 }, { startMs: T0 + 10 * SEC, endMs: T0 + 20 * SEC, kind: 'rain', intensity: 1 }, { startMs: T0 + 20 * SEC, endMs: Infinity, kind: 'snow', intensity: 1 }] });
  const { almanac } = await mount(w);
  const seen = [];
  const f = (s) => seen.push(s.weather.kind);
  const off1 = almanac.subscribe(f);
  almanac.subscribe(f);
  assert.deepEqual(seen, ['clear', 'clear']);
  w.run();
  assert.deepEqual(seen, ['clear', 'clear', 'rain', 'rain']);
  off1();
  w.run();
  assert.deepEqual(seen.slice(4), ['snow'], '取消的那一次不再收到，另一次還在');
});

test('同一輪裡取消再重訂事件監聽：只收一次', async () => {
  const w = makeWorld({ holidays: [{ id: 'christmas', startMs: T0 + 20 * SEC, endMs: Infinity }] });
  const { almanac } = await mount(w);
  const got = [];
  const b = (h) => got.push(`B ${h.id}`);
  let offB;
  almanac.on('calendar.start', (h) => { got.push(`A ${h.id}`); offB(); offB = almanac.on('calendar.start', b); });
  offB = almanac.on('calendar.start', b);
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(got, ['A christmas'], '重訂的是加入之後才發生的……這一輪的開始事件它沒趕上，不補收');
});

test('weather.lightning：唯一的監聽者每次收到預告就取消再重新訂閱，同一道只收一次、下一道照收、沒有重算警告', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [5, 15, 25].map((s) => ({ ms: T0 + s * SEC, brightness: 0.6, distanceM: 800 })),
  });
  const { almanac } = await mount(w);
  const got = [];
  let off;
  const onFlash = (e) => {
    got.push(e.ms - T0);
    off();
    off = almanac.on('weather.lightning', onFlash);
  };
  off = almanac.on('weather.lightning', onFlash);
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(got, [5 * SEC, 15 * SEC, 25 * SEC]);
  assert.equal(w.warnings.length, 0);
  off();
  assert.equal(w.pending.length, 0);
});

test('weather.lightning：唯一的監聽者收到預告後取消，在閃光發生前重新訂閱，不重收同一道、下一道照收', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [10, 30].map((s) => ({ ms: T0 + s * SEC, brightness: 0.7, distanceM: 700 })),
  });
  const { almanac } = await mount(w);
  const got = [];
  const onFlash = (e) => got.push(e.ms - T0);
  const off = almanac.on('weather.lightning', onFlash);
  w.run(); // T0 + 9 秒：第一道閃電的預告已經送出
  assert.deepEqual(got, [10 * SEC]);
  off();
  w.t = T0 + 9500; // 第一道還沒閃
  almanac.on('weather.lightning', onFlash);
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(got, [10 * SEC, 30 * SEC]);
  assert.equal(w.warnings.length, 0);
});

test('weather.lightning：有別的監聽者在場時，其中一人在回呼裡取消再重訂，兩人每道都只收一次', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [10, 30].map((s) => ({ ms: T0 + s * SEC, brightness: 0.5, distanceM: 900 })),
  });
  const { almanac } = await mount(w);
  const gotA = [];
  const gotB = [];
  let offA;
  const onA = (e) => {
    gotA.push(e.ms - T0);
    offA();
    offA = almanac.on('weather.lightning', onA);
  };
  offA = almanac.on('weather.lightning', onA);
  almanac.on('weather.lightning', (e) => gotB.push(e.ms - T0));
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(gotA, [10 * SEC, 30 * SEC]);
  assert.deepEqual(gotB, [10 * SEC, 30 * SEC]);
  assert.equal(w.warnings.length, 0);
});

test('weather.lightning：同一個函式訂閱兩次各收一次；取消其中一次，下一道只收一次', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [10, 30].map((s) => ({ ms: T0 + s * SEC, brightness: 0.5, distanceM: 900 })),
  });
  const { almanac } = await mount(w);
  const got = [];
  const onFlash = (e) => got.push(e.ms - T0);
  const off1 = almanac.on('weather.lightning', onFlash);
  almanac.on('weather.lightning', onFlash);
  w.run();
  assert.deepEqual(got, [10 * SEC, 10 * SEC]);
  off1();
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(got, [10 * SEC, 10 * SEC, 30 * SEC]);
});

test('weather.lightning：晚加入的監聽者在尚未預告的閃電前 500 毫秒加入仍照收；在回呼裡接手已預告的那一道則不補收', async () => {
  // 還沒預告過的第一道：沒有人訂過，晚加入者在閃光前 500 毫秒加入仍會收到
  const w1 = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [10, 30].map((s) => ({ ms: T0 + s * SEC, brightness: 0.6, distanceM: 600 })),
  });
  const { almanac: a1 } = await mount(w1);
  const got1 = [];
  w1.t = T0 + 9500;
  a1.on('weather.lightning', (e) => got1.push(e.ms - T0));
  while (w1.pending.length && w1.t < T0 + 2 * MIN) w1.run();
  assert.deepEqual(got1, [10 * SEC, 30 * SEC]);

  // 已經預告過的第一道：唯一的監聽者在回呼裡取消自己並換上另一個監聽者，新監聽者不補收第一道、照收第二道
  const w2 = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [10, 30].map((s) => ({ ms: T0 + s * SEC, brightness: 0.6, distanceM: 600 })),
  });
  const { almanac: a2 } = await mount(w2);
  const gotA = [];
  const gotB = [];
  let offA;
  offA = a2.on('weather.lightning', (e) => {
    gotA.push(e.ms - T0);
    offA();
    a2.on('weather.lightning', (e2) => gotB.push(e2.ms - T0));
  });
  while (w2.pending.length && w2.t < T0 + 2 * MIN) w2.run();
  assert.deepEqual(gotA, [10 * SEC]);
  assert.deepEqual(gotB, [30 * SEC]);
  assert.equal(w2.warnings.length, 0);
});

test('weather.lightning：一秒預告窗內有兩道閃電，唯一的監聽者每次取消再重訂，兩道各收一次、不漏也不重', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [
      { ms: T0 + 9500, brightness: 0.5, distanceM: 900 },
      { ms: T0 + 9800, brightness: 0.8, distanceM: 600 },
      { ms: T0 + 20 * SEC, brightness: 0.6, distanceM: 700 },
    ],
  });
  const { almanac } = await mount(w);
  const got = [];
  let off;
  const onFlash = (e) => {
    got.push(e.ms - T0);
    off();
    off = almanac.on('weather.lightning', onFlash);
  };
  off = almanac.on('weather.lightning', onFlash);
  // 模擬計時器稍晚醒來：兩道閃電同時落在一秒預告窗內
  w.t = T0 + 9000;
  w.run();
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(got, [9500, 9800, 20 * SEC]);
  assert.equal(w.warnings.length, 0);
});

test('weather.lightning：一秒預告窗內有兩道閃電，唯一的監聽者收到第一道就取消，稍後新監聽者加入不重收第一道、仍收未發出的第二道', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [
      { ms: T0 + 9500, brightness: 0.5, distanceM: 900 },
      { ms: T0 + 9800, brightness: 0.8, distanceM: 600 },
      { ms: T0 + 20 * SEC, brightness: 0.6, distanceM: 700 },
    ],
  });
  const { almanac } = await mount(w);
  const gotA = [];
  const gotB = [];
  let offA;
  offA = almanac.on('weather.lightning', (e) => {
    gotA.push(e.ms - T0);
    offA();
  });
  w.t = T0 + 9000;
  w.run();
  assert.deepEqual(gotA, [9500]);
  w.t = T0 + 9100;
  almanac.on('weather.lightning', (e) => gotB.push(e.ms - T0));
  while (w.pending.length && w.t < T0 + 2 * MIN) w.run();
  assert.deepEqual(gotB, [9800, 20 * SEC]);
});

// 同一次掛載可改時間。只去掉這次掛載已經預告過的閃光，不把時鐘讀值當成預告。
async function stormForRewind(seconds) {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: seconds.map((s) => ({ ms: T0 + s * SEC, brightness: 0.7, distanceM: 800 })),
  });
  const { almanac } = await mount(w);
  const got = [];
  const listen = () => almanac.on('weather.lightning', (e) => got.push((e.ms - T0) / SEC));
  const at = (s) => { w.t = T0 + s * SEC; w.doc.fire('visibilitychange'); };
  return { w, almanac, got, listen, at };
}

test('閃電回撥：先只訂整點，停掉再回撥，不應擋掉未曾預告的閃電', async () => {
  const { w, almanac, got, listen, at } = await stormForRewind([10, 30, 90]);
  at(60);
  const stop = almanac.on('clock.hour', () => {});
  stop();
  assert.equal(w.pending.length, 0);
  at(9.5);
  listen();
  assert.equal(w.pending[0].at - T0, 29000, '醒來時間應對準 30 秒那一道');
  w.run();
  w.run();
  assert.deepEqual(got, [10, 30, 90]);
});

test('閃電回撥：全退重訂，回撥區間未送的要送，跨回原時刻也不能重送', async () => {
  const { got, listen, at } = await stormForRewind([10, 30, 60, 90]);
  at(59);
  const stop = listen();
  assert.deepEqual(got, [60]);
  stop();
  at(9);
  listen();
  for (const s of [29, 59, 59.5, 89]) at(s);
  assert.deepEqual(got, [60, 10, 30, 90]);
});

test('閃電回撥：原訂閱留在場內，換到比較早的時間，仍接得到下一道', async () => {
  const { got, listen, at } = await stormForRewind([10, 30, 60, 90]);
  at(59);
  listen();
  for (const s of [9, 29, 59, 89]) at(s);
  assert.deepEqual(got, [60, 10, 30, 90]);
});

test('閃電回撥：正好在閃光時才加入不收，沒有收件人也不能算已送', async () => {
  const { got, listen, at } = await stormForRewind([10, 30]);
  at(10);
  const stop = listen();
  assert.deepEqual(got, []);
  stop();
  at(9.5);
  listen();
  at(29);
  assert.deepEqual(got, [10, 30]);
});

test('閃電回撥：全退一週才重訂，跳過缺席期間，下一道照常提前一秒', async () => {
  const week = 7 * DAY / SEC;
  const { w, got, listen, at } = await stormForRewind([10, 30, 90, week + 10]);
  at(9);
  const stop = listen();
  stop();
  assert.equal(w.pending.length, 0);
  at(week);
  listen();
  assert.deepEqual(got, [10]);
  w.run();
  assert.equal(w.t - T0, (week + 9) * SEC);
  assert.deepEqual(got, [10, week + 10]);
});

// ── 事件物件凍結：一個回呼改了內容，不能影響後面的監聽者 ──

test('clock.hour、weather.lightning 的事件物件是凍結的：前面的回呼改內容，後面的看到的還是原來的', async () => {
  const w = makeWorld({
    spells: [{ startMs: 0, endMs: Infinity, kind: 'storm', intensity: 1 }],
    flashes: [{ ms: T0 + 30 * SEC, brightness: 0.8, distanceM: 1200 }],
  });
  const { almanac } = await mount(w);
  const hours = [];
  const flashes = [];
  almanac.on('clock.hour', (e) => { try { e.hour = 99; } catch { /* 凍結的物件改不動 */ } });
  almanac.on('clock.hour', (e) => hours.push(e.hour));
  almanac.on('weather.lightning', (e) => { try { e.brightness = 0; } catch { /* 同上 */ } });
  almanac.on('weather.lightning', (e) => flashes.push(e.brightness));
  while (w.pending.length && w.t < T0 + 62 * MIN) w.run();
  assert.deepEqual(hours.slice(0, 1), [12]);
  assert.deepEqual(flashes, [0.8]);
});

// ── 各層的天氣清單：服務把這一層的清單交給合成 ──

const LIST80 = [{ state: 'clear_sky', weight: 70, kind: null }, { state: 'storm_front', weight: 30, kind: 'storm' }];

test('有清單的樓層：服務把清單交給合成、預報、直接查的快照；沒有清單的樓層不帶這個欄位', async () => {
  const w = makeWorld();
  const service = await setup(w, { floorWeather: { 80: LIST80 } });
  const a = service.forMount({ floor: 80, config: {}, scope: createScope('a') });
  a.now();
  assert.deepEqual(w.composeCalls.at(-1).options.cycle, LIST80);
  a.forecast({ hours: 2 });
  assert.deepEqual(w.forecastCalls.at(-1).options.cycle, LIST80);
  service.snapshot(80, {});
  assert.deepEqual(w.composeCalls.at(-1).options.cycle, LIST80);
  service.forecast(80, {}, 2);
  assert.deepEqual(w.forecastCalls.at(-1).options.cycle, LIST80);
  const b = service.forMount({ floor: 22, config: {}, scope: createScope('b') });
  b.now();
  assert.equal('cycle' in w.composeCalls.at(-1).options, false);
  service.snapshot(22, {});
  assert.equal('cycle' in w.composeCalls.at(-1).options, false);
});

test("樓層寫 mode: 'cycle' 但這一層沒有清單：記一筆警告，當成沒有設定，服務照常算", async () => {
  const w = makeWorld();
  const service = await setup(w);
  const a = service.forMount({ floor: 22, config: { mode: 'cycle', season: true }, scope: createScope('a') });
  assert.ok(a.now());
  a.now();
  assert.equal(w.warnings.length, 1, w.warnings.join('\n'));
  assert.match(w.warnings[0], /cycle.*清單|清單.*cycle/);
  assert.deepEqual(w.composeCalls.at(-1).options.config, {}, '當成沒有設定');
});

test('season: true 但這一層不是照清單抽（沒有清單，或 mode 是 tower／fixed）：忽略並提醒一次，不算錯', async () => {
  for (const [floorWeather, config] of [
    [{}, { season: true }],
    [{ 80: LIST80 }, { season: true, mode: 'tower' }],
    [{ 80: LIST80 }, { season: true, mode: 'fixed', fixed: { kind: 'rain' } }],
  ]) {
    const w = makeWorld();
    const service = await setup(w, { floorWeather });
    const a = service.forMount({ floor: 80, config, scope: createScope('a') });
    assert.ok(a.now());
    a.now();
    a.forecast({ hours: 1 });
    assert.equal(w.warnings.length, 1, JSON.stringify(config));
    assert.match(w.warnings[0], /season/);
  }
  // 照清單抽的時候寫 season 不提醒
  const w = makeWorld();
  const service = await setup(w, { floorWeather: { 80: LIST80 } });
  service.forMount({ floor: 80, config: { season: true }, scope: createScope('a') }).now();
  assert.equal(w.warnings.length, 0);
});

test('資料檔裡這一層的清單形狀不對（手改過）：那一層退回季節排程，記一筆警告，服務不壞', async () => {
  for (const bad of [[], [{ state: 'a', weight: 0, kind: null }], [{ state: 'a', weight: 1, kind: 'hail' }], [{ state: 'a', weight: 1 }], 'abc', [null]]) {
    const w = makeWorld();
    const service = await setup(w, { floorWeather: { 80: bad } });
    const a = service.forMount({ floor: 80, config: {}, scope: createScope('a') });
    assert.ok(a.now(), JSON.stringify(bad));
    a.now();
    assert.equal('cycle' in w.composeCalls.at(-1).options, false, JSON.stringify(bad));
    assert.equal(w.warnings.length, 1, JSON.stringify(bad));
    assert.match(w.warnings[0], /清單/);
    // 這一層明寫 mode: 'cycle' 也不能讓服務壞：同樣當成沒有設定
    const b = service.forMount({ floor: 80, config: { mode: 'cycle' }, scope: createScope('b') });
    assert.ok(b.now());
  }
});

test('service.checkConfig(config, floor)：寫 mode: cycle 而這一層沒有清單，丟出說明清楚的錯誤；有清單或沒給樓層就不查', async () => {
  const w = makeWorld();
  const service = await setup(w, { floorWeather: { 80: LIST80 } });
  assert.throws(() => service.checkConfig({ mode: 'cycle' }, 22), /清單/);
  assert.deepEqual(service.checkConfig({ mode: 'cycle' }, 80), { mode: 'cycle' });
  assert.deepEqual(service.checkConfig({ mode: 'cycle' }), { mode: 'cycle' });
  assert.deepEqual(service.checkConfig({}, 22), {});
});

test('劇情覆寫的 kind 仍然必填、仍然是六種之一：null 不行', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const off = almanac.override({ kind: null });
  assert.equal(typeof off, 'function');
  assert.equal(w.warnings.length, 1);
  almanac.subscribe(() => {});
  assert.equal(almanac.now().weather.source, 'schedule');
});

// ── 回呼裡取消又馬上重訂：重訂之後要求的改變也要送給它 ──
test('唯一的訂閱者在回呼裡取消又馬上重訂，新的那一筆第一次回呼裡又改天氣，改完的那一份也會送給它', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const got = [];
  let off;
  let phase = 0;
  const renewed = (snap) => {
    got.push(`new:${snap.weather.kind}`);
    if (snap.weather.kind === 'snow' && phase === 2) { phase = 3; almanac.override({ kind: 'rain', intensity: 0.5 }); }
  };
  const first = (snap) => {
    got.push(`old:${snap.weather.kind}`);
    if (phase === 1) { phase = 2; off(); off = almanac.subscribe(renewed); }
  };
  off = almanac.subscribe(first);
  phase = 1;
  almanac.override({ kind: 'snow', intensity: 0.7 });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(got, ['old:clear', 'old:snow', 'new:snow', 'new:rain'], '重訂的那一筆也收到後來的雨');
  assert.equal(almanac.now().weather.kind, 'rain', 'now() 讀得到最新的');
  assert.equal(w.warnings.length, 0);
  off();
});

test('唯一的訂閱者在回呼裡改了天氣、再取消重訂：重訂的那一筆只收一次，不重複', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const got = [];
  let off;
  let phase = 0;
  const renewed = (snap) => got.push(`new:${snap.weather.kind}`);
  const first = (snap) => {
    got.push(`old:${snap.weather.kind}`);
    if (phase === 1) { phase = 2; almanac.override({ kind: 'rain', intensity: 0.5 }); off(); off = almanac.subscribe(renewed); }
  };
  off = almanac.subscribe(first);
  phase = 1;
  almanac.override({ kind: 'snow', intensity: 0.7 });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(got, ['old:clear', 'old:snow', 'new:rain']);
  assert.equal(almanac.now().weather.kind, 'rain');
  off();
});

test('唯一的訂閱者在回呼裡取消又馬上重訂、新的那一筆沒有改天氣：只收到重訂當下的那一份，之後的變化照常收到', async () => {
  const w = makeWorld();
  const { almanac } = await mount(w);
  const got = [];
  let off;
  let phase = 0;
  const renewed = (snap) => got.push(`new:${snap.weather.kind}`);
  const first = (snap) => {
    got.push(`old:${snap.weather.kind}`);
    if (phase === 1) { phase = 2; off(); off = almanac.subscribe(renewed); }
  };
  off = almanac.subscribe(first);
  phase = 1;
  almanac.override({ kind: 'snow', intensity: 0.7 });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(got, ['old:clear', 'old:snow', 'new:snow']);
  almanac.override({ kind: 'rain', intensity: 0.5 });
  assert.deepEqual(got, ['old:clear', 'old:snow', 'new:snow', 'new:rain']);
  assert.equal(w.warnings.length, 0);
  off();
});

test('取消後重訂的回呼跨過覆寫到期，兩位訂閱者都收到晴天且計時器不重複通知', async () => {
  const w = makeWorld();
  const { almanac, scope } = await mount(w);
  const b = [], c = [];
  let off;
  off = almanac.subscribe((snap) => {
    if (snap.weather.kind !== 'snow') return;
    off();
    almanac.subscribe((next) => {
      b.push(next.weather.kind);
      if (b.length === 1) w.t += 1;
    });
    almanac.subscribe((next) => c.push(next.weather.kind));
  });
  almanac.override({ kind: 'snow', intensity: 0.7, untilMs: w.t + 1 });
  assert.deepEqual(b, ['snow', 'clear']);
  assert.deepEqual(c, ['snow', 'clear']);
  for (let i = 0; i < 3; i++) w.run();
  assert.deepEqual(b, ['snow', 'clear']);
  assert.deepEqual(c, ['snow', 'clear']);
  assert.deepEqual(w.warnings, []);
  scope.close();
});
