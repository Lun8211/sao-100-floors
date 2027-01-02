// 曆書服務（草案）：把「現在的天氣、季節、節日」發給樓層。
// 計算的規則在 docs/shared/almanac（純函式）；這裡只管什麼時候重算、怎麼通知、怎麼關掉。
// 只送資料，不畫任何東西。時間只用毫秒數，不讀時區。
//
// 計時器只等下一個會變的時刻，最長 60 秒重算一次；分頁回到前景時立刻重算；
// 一個掛載沒有任何訂閱者時不留計時器。

import { jstMidnight } from '../../sky/sky-core.js';
import { seedFor as defaultSeedFor } from '../../almanac/weather.js';
import { FLOOR_WEATHER } from '../../almanac/floor-weather.js';
import { effectiveWeights, WEATHER_KINDS } from '../../almanac/cycle.js';

const MAX_WAIT_MS = 60_000;
const MIN_WAIT_MS = 20; // 計時器可能比時鐘早到一點，不要原地空轉
const LEAD_MS = 1000; // 閃電提前通知的時間
const HOUR_MS = 3_600_000;
const MAX_FORECAST_HOURS = 48;
const DEFAULT_FORECAST_HOURS = 6;
const MAX_ROUNDS = 10; // 訂閱者在回呼裡一直要求重算時，一次最多連續重算幾輪

// 閃電的候選時刻只由「塔的種子、樓層、那一秒」決定，和天氣是什麼無關。向閃電函式要候選時，給它一個整段都算雷雨的氣候，
// 再用合成後的實際天氣過濾：不管雷雨是排程、節日、樓層固定還是劇情覆寫來的，都有閃電；預設排程本來就是雷雨的時段，時刻和以前一樣
const ALL_STORM = Object.freeze({ wetShare: 1, wetMinutes: Object.freeze([60, 60]), stormShare: 1 });

const EVENTS = ['calendar.start', 'calendar.end', 'clock.hour', 'weather.lightning'];

const noop = () => {};
const errorMessage = (err) => { try { return String(err?.message ?? err); } catch { return '原因不明'; } };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function deepFreeze(value) {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

// 快照有沒有變：天氣的種類、這一層實際的樣子（shown）、強度、淡入秒數、來源、能見度，季節，節日的清單。
// ms 和 untilMs 不算：它們隨時間或下一個邊界移動，內容沒變時不該吵醒訂閱者
function sameSnapshot(a, b) {
  if (!a || !b) return false;
  const wa = a.weather;
  const wb = b.weather;
  return wa.kind === wb.kind && wa.shown === wb.shown && wa.intensity === wb.intensity && wa.fadeS === wb.fadeS
    && wa.source === wb.source && wa.visibilityM === wb.visibilityM
    && a.season === b.season && JSON.stringify(a.holidays) === JSON.stringify(b.holidays);
}

const holidayKey = (h) => h.occurrence ?? h.id;

// compose、forecast、checkConfig：docs/shared/almanac/compose.js 的三個函式；lightning：天氣模組的 lightningBetween
// clock：回傳現在的毫秒數；timers：{ setTimeout, clearTimeout }；doc：用來掛 visibilitychange
// dayOf：原樣轉給合成函式；整點事件拿它算當天的 0 時，沒給就用塔內時間（UTC+9）的 0 時
// floorWeather：各層的天氣清單（樓層 → [{ state, weight, kind }]），預設是資料檔；有清單的樓層照清單抽天氣
export function createAlmanacService({
  compose, forecast, checkConfig, lightning, seedFor = defaultSeedFor, floorWeather = FLOOR_WEATHER,
  clock = Date.now,
  timers = { setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms), clearTimeout: (id) => globalThis.clearTimeout(id) },
  log = console, towerSeed = 1, dayOf, doc,
} = {}) {
  const dayStart = dayOf ?? jstMidnight;
  const warn = (...args) => log.warn?.(...args);

  // 這一層的天氣清單：沒有清單回 { list: null }；形狀不對（例如有人手改了資料檔）也當成沒有，並說明原因，
  // 那一層改用季節排程，不能讓整個曆書壞掉
  function listFor(floor) {
    if (!isObject(floorWeather) || !Object.hasOwn(floorWeather, floor)) return { list: null, problem: null };
    const raw = floorWeather[floor];
    try {
      effectiveWeights(raw);
      return { list: raw, problem: null };
    } catch (err) {
      return { list: null, problem: `${floor} 層的天氣清單形狀不對，這一層改用季節排程：${errorMessage(err)}` };
    }
  }

  function forMount({ floor, config, scope } = {}) {
    const enabled = config !== false;
    if (!enabled) {
      return { enabled: false, now: () => null, subscribe: () => noop, on: () => noop, override: () => noop, forecast: () => [] };
    }
    const { list: cycleList, problem } = listFor(floor);
    if (problem) warn(`[shell] ${problem}`);
    let cfg = isObject(config) ? config : {};
    if (cfg.mode === 'cycle' && cycleList === null) {
      warn(`[shell] ${floor} 層的曆書設定寫了 mode: 'cycle'，但這一層沒有天氣清單，當成沒有設定`);
      cfg = {};
    }
    if (cfg.season === true && (cfg.mode ?? (cycleList === null ? 'tower' : 'cycle')) !== 'cycle') {
      warn(`[shell] ${floor} 層的曆書設定寫了 season，但這一層不是照清單抽天氣，已忽略`);
    }
    const cycleOption = cycleList === null ? {} : { cycle: cycleList };

    let dead = false;
    let running = false;
    let timer = null;
    let ticking = false;     // 一輪重算和通知正在進行
    let again = false;       // 通知進行中，又有人要求重算
    let againLoud = false;   // 其中有沒有「要通知」的要求（只有靜默的要求才不通知）
    let last = null; // 上一次算出來的快照
    let lastHourStart = null;
    // 同一掛載中只記真正預告過的閃光。時鐘可能往回撥，較早的候選未必送過。
    const announcedFlashes = new Set();
    // 每一次登記是一筆 { fn, addedAt }：同一個函式登記兩次是兩筆，取消再重訂也是新的一筆。
    // addedAt 是登記當下的時間，事件只送給「事情發生之前就已經在」的登記
    const changeSubs = new Set();
    const handlers = new Map(EVENTS.map((name) => [name, new Set()]));
    const register = (set, fn) => {
      const entry = { fn, addedAt: clock() };
      set.add(entry);
      return entry;
    };
    const overrides = [];

    // 同一次掛載裡，同一種警告只記一次
    const warned = new Set();
    const warnOnce = (key, ...args) => {
      if (warned.has(key)) return;
      warned.add(key);
      warn(...args);
    };

    const composeWith = (ms, list) => compose(ms, floor, { towerSeed, config: cfg, overrides: list, dayOf, ...cycleOption });
    // 合成：曆書開著的時候不能因為一筆奇怪的覆寫就算不出來。
    // 丟錯時先確認是不是覆寫的問題（不帶覆寫算得出來才是）；是的話從最後加進來的一筆開始，
    // 一筆一筆拿掉直到算得出來。拿掉的覆寫就此作廢，它們的解除函式之後沒有作用。
    // 不是覆寫的問題就照原樣丟出去，由呼叫端處理（不白白丟掉玩家的覆寫）。
    const compute = (ms) => {
      try {
        return composeWith(ms, overrides.slice());
      } catch (err) {
        if (!overrides.length) throw err;
        try { composeWith(ms, []); } catch { throw err; }
        let dropped = 0;
        while (overrides.length) {
          overrides.pop();
          dropped += 1;
          try {
            const snap = composeWith(ms, overrides.slice());
            warnOnce('override', `[shell] 曆書合成不接受暫時天氣的內容，已拿掉 ${dropped} 筆：${err?.message ?? err}`);
            return snap;
          } catch { /* 再拿掉一筆 */ }
        }
        throw err;
      }
    };
    const listenerCount = () => changeSubs.size + [...handlers.values()].reduce((n, set) => n + set.size, 0);
    const call = (fn, arg) => {
      try { fn(arg); } catch (err) { warn('[shell] 曆書的訂閱者出錯', err); }
    };
    // 通知一群訂閱者：先複製名單，走到每一個之前再確認那一筆登記還在（前面的回呼可能把它取消了；
    // 取消再用同一個函式重訂的是新的一筆，不在這份舊名單裡，已經在重訂當下收過了）。
    // eventMs 是事件發生的時刻：登記得比它晚的人不補收（從快照讀現況）；沒給就是每一筆都送（快照變化）
    const notify = (set, arg, eventMs) => {
      for (const entry of [...set]) {
        if (!set.has(entry)) continue;
        if (eventMs !== undefined && !(entry.addedAt < eventMs)) continue;
        call(entry.fn, arg);
      }
    };

    // 現在的快照；合成函式出錯時記警告，回傳上一份
    const snapshotNow = () => {
      try { return deepFreeze(compute(clock())); } catch (err) {
        warn('[shell] 曆書合成出錯', err);
        return last;
      }
    };

    const hourStartOf = (ms) => {
      const day0 = dayStart(ms);
      return day0 + Math.floor((ms - day0) / HOUR_MS) * HOUR_MS;
    };

    const clearTimer = () => {
      if (timer !== null) { timers.clearTimeout(timer); timer = null; }
    };

    function onVisibility() {
      if (doc?.hidden === true || doc?.visibilityState === 'hidden') return;
      tick();
    }

    function stop() {
      if (!running) return;
      running = false;
      clearTimer();
      doc?.removeEventListener?.('visibilitychange', onVisibility);
    }

    // 重算一次：通知有變的訂閱者、發事件，再排下一次。silent 表示剛開始跑，只記下現況，不通知。
    // 訂閱者在回呼裡可能又要求重算（改天氣、取消、訂閱）：不能馬上重入，不然裡層先把新的送給所有人，
    // 外層回來又把手上的舊快照送給還沒收到的人。通知進行中收到的要求只記下來，這一輪送完再用最新的狀態算一次，
    // 所以每個人收到的順序一樣，最後一份一定是最新的。連續要求超過上限就停下來，免得兩邊互相改個沒完
    function tick(silent = false) {
      if (dead || !running) return;
      if (ticking) { again = true; againLoud = againLoud || !silent; return; }
      ticking = true;
      let result = null;
      try {
        let rounds = 0;
        let quiet = silent;
        for (;;) {
          again = false;
          againLoud = false;
          result = runRound(quiet);
          rounds += 1;
          if (!again || dead || !running) break;
          if (rounds >= MAX_ROUNDS) {
            again = false;
            warnOnce('reentry', `[shell] 曆書的訂閱者連續 ${MAX_ROUNDS} 輪在回呼裡要求重算，已停下來（可能是兩邊互相改天氣）`);
            break;
          }
          quiet = !againLoud;
        }
      } finally {
        ticking = false;
      }
      // 排下一次之前重新確認：回呼裡可能把最後一個訂閱者取消了，或整個服務已經離場。任何時候最多一個計時器
      if (dead || !running || !listenerCount()) return;
      clearTimer();
      if (!result || result.failed) { timer = timers.setTimeout(onTimer, MAX_WAIT_MS); return; }
      schedule(result.snap, result.nowMs, result.nextFlash);
    }

    // 一輪：算快照、更新「已經送過」的記號、再通知。記號一定在通知之前更新，這一輪不會被重送
    function runRound(silent) {
      clearTimer();
      const nowMs = clock();
      // 回撥時，原本就在場的閃電訂閱從新的現在起仍有效。這一輪回呼才加入的仍用登記時間。
      for (const entry of handlers.get('weather.lightning')) {
        if (entry.addedAt > nowMs) entry.addedAt = nowMs;
      }
      let snap;
      try { snap = deepFreeze(compute(nowMs)); } catch (err) {
        warn('[shell] 曆書合成出錯', err);
        return { failed: true };
      }
      const prev = last;
      last = snap;
      const hourStart = hourStartOf(nowMs);
      const prevHour = lastHourStart;
      lastHourStart = hourStart;

      if (!silent) {
        if (!sameSnapshot(prev, snap)) notify(changeSubs, snap);
        if (prev) {
          const before = new Set(prev.holidays.map(holidayKey));
          const after = new Set(snap.holidays.map(holidayKey));
          for (const h of snap.holidays) if (!before.has(holidayKey(h))) notify(handlers.get('calendar.start'), h, h.startMs);
          for (const h of prev.holidays) if (!after.has(holidayKey(h))) notify(handlers.get('calendar.end'), h, h.endMs);
        }
        if (prevHour !== null && hourStart !== prevHour) {
          const hour = Math.round((hourStart - dayStart(hourStart)) / HOUR_MS);
          notify(handlers.get('clock.hour'), Object.freeze({ ms: hourStart, hour }), hourStart);
        }
      }

      const nextFlash = handlers.get('weather.lightning').size ? dispatchLightning(nowMs) : null;
      return { snap, nowMs, nextFlash };
    }

    // 查接下來一分多鐘的閃電：該通知的（離閃光不到 1 秒）現在發，回傳下一道要醒來的時刻
    function dispatchLightning(nowMs) {
      if (typeof lightning !== 'function') return null;
      let flashes;
      try { flashes = lightning(nowMs, nowMs + MAX_WAIT_MS + 2 * LEAD_MS, ALL_STORM, seedFor(towerSeed, floor)); } catch (err) {
        warn('[shell] 曆書查閃電出錯', err);
        return null;
      }
      let wake = null;
      const lightningSubs = handlers.get('weather.lightning');
      for (const f of flashes) {
        if (!lightningSubs.size) return null;
        if (!isNum(f?.ms) || f.ms < nowMs || announcedFlashes.has(f.ms)) continue;
        // 先看那一刻合成後的天氣是不是雷雨：不是就不發，也不拿它當醒來的時刻，
        // 不然晴天有人訂閱閃電時，計時器每隔十幾秒就被候選時刻叫醒一次
        let stormy = false;
        try { stormy = compute(f.ms).weather.kind === 'storm'; } catch (err) { warn('[shell] 曆書合成出錯', err); }
        if (!stormy) continue;
        if (f.ms - LEAD_MS > nowMs) {
          wake = wake === null ? f.ms - LEAD_MS : Math.min(wake, f.ms - LEAD_MS);
          continue;
        }
        // 只在有收件人的時候記下來，並在進入回呼前完成，避免同一輪重訂時重送。
        if (![...lightningSubs].some((entry) => entry.addedAt < f.ms)) continue;
        announcedFlashes.add(f.ms);
        const event = Object.freeze({ v: 1, floor, ms: f.ms, brightness: f.brightness, distanceM: f.distanceM });
        notify(lightningSubs, event, f.ms);
      }
      return wake;
    }

    // 訂閱當下的第一次通知，和之後的通知用同一套保護：回呼裡要求重算（改天氣等）只記下來，
    // 這次回呼結束之後再算一輪，所有訂閱者（包括這一個）都收到最新的那一份。
    // 在別人的回呼裡訂閱的，當下收一次目前的快照，這一輪不重複收，也不多算一輪
    function firstNotice(fn) {
      const snap = last ?? snapshotNow();
      if (last === null) {
        // 最後一人取消後又有人重訂，同一輪的訂閱者共用這份快照。
        last = snap;
        // 若回呼期間換了天氣，讓已排定的重算比對快照並通知訂閱者。
        if (ticking && again) againLoud = true;
      }
      if (ticking) { call(fn, snap); return; }
      ticking = true;
      again = false;
      againLoud = false;
      try { call(fn, snap); } finally { ticking = false; }
      if (again && !dead && running) tick(!againLoud);
    }

    function schedule(snap, nowMs, nextFlash) {
      clearTimer();
      let at = nowMs + MAX_WAIT_MS;
      const consider = (t) => { if (isNum(t) && t > nowMs && t < at) at = t; };
      consider(snap.weather.untilMs);
      for (const h of snap.holidays) consider(h.endMs);
      for (const o of overrides) consider(o.untilMs);
      if (handlers.get('clock.hour').size) consider(hourStartOf(nowMs) + HOUR_MS);
      consider(nextFlash);
      timer = timers.setTimeout(onTimer, Math.max(at - nowMs, MIN_WAIT_MS));
    }

    function onTimer() {
      timer = null;
      tick();
    }

    // 第一個訂閱者出現時開始跑
    function ensureRunning() {
      if (dead || running || !listenerCount()) return;
      running = true;
      doc?.addEventListener?.('visibilitychange', onVisibility);
      last = null;
      lastHourStart = null;
      tick(true);
    }

    // 訂閱者增減後：重算一次，讓等待的時刻跟著更新；沒人了就停
    function refresh() {
      if (!listenerCount()) { stop(); return; }
      if (running) tick(); else ensureRunning();
    }

    const makeOff = (set, entry) => {
      let done = false;
      return () => {
        if (done) return;
        done = true;
        set.delete(entry);
        if (!dead) refresh();
      };
    };

    const api = {
      enabled: true,

      now() {
        return snapshotNow();
      },

      subscribe(fn) {
        if (dead || typeof fn !== 'function') return noop;
        if (running && !ticking) tick(); // 在別人的回呼裡訂閱時不用重算：訂閱者增加不會改變快照
        const entry = register(changeSubs, fn);
        ensureRunning();
        firstNotice(fn);
        return makeOff(changeSubs, entry);
      },

      on(event, fn) {
        if (dead || typeof fn !== 'function') return noop;
        const set = handlers.get(event);
        if (!set) {
          warn(`[shell] 曆書沒有「${String(event)}」這個事件`);
          return noop;
        }
        const entry = register(set, fn);
        refresh();
        return makeOff(set, entry);
      },

      override(spec) {
        if (dead) return noop;
        if (!isObject(spec) || !WEATHER_KINDS.includes(spec.kind)) {
          warn(`[shell] 曆書的暫時天氣要給 kind（${WEATHER_KINDS.join('、')} 其中之一）`);
          return noop;
        }
        const entry = {
          level: 'story', // 樓層只能下劇情用的覆寫，不能指定成全塔事件
          kind: spec.kind,
          intensity: isNum(spec.intensity) ? Math.min(1, Math.max(0, spec.intensity)) : (spec.kind === 'clear' ? 0 : 1),
        };
        // fadeS 是 0 以上的秒數，0 是馬上切換；壞的值當成沒有給（用預設的淡入）
        if (isNum(spec.fadeS) && spec.fadeS >= 0) entry.fadeS = spec.fadeS;
        else if (spec.fadeS !== undefined) warnOnce('fadeS', '[shell] 曆書的暫時天氣 fadeS 要是 0 以上的秒數，這一筆改用預設的淡入');
        if (isNum(spec.visibilityM) && spec.visibilityM > 0) entry.visibilityM = spec.visibilityM;
        if (isNum(spec.untilMs)) entry.untilMs = spec.untilMs;
        if (typeof spec.reason === 'string') entry.reason = spec.reason;
        overrides.push(entry);
        if (running) tick();
        let released = false;
        return () => {
          if (released) return;
          released = true;
          const i = overrides.indexOf(entry);
          if (i >= 0) overrides.splice(i, 1);
          if (!dead && running) tick();
        };
      },

      forecast(options) {
        // 不是物件（null、數字、字串…）當成沒給
        const hours = isObject(options) ? options.hours : undefined;
        const h = isNum(hours) ? hours : DEFAULT_FORECAST_HOURS;
        if (h <= 0) return [];
        const from = clock();
        try {
          return forecast(from, from + Math.min(h, MAX_FORECAST_HOURS) * HOUR_MS, floor, { towerSeed, config: cfg, dayOf, ...cycleOption });
        } catch (err) {
          warn('[shell] 曆書預報出錯', err);
          return [];
        }
      },
    };

    // 卸載時一次清掉：計時器、訂閱、事件、覆寫
    scope?.defer?.(() => {
      dead = true;
      stop();
      changeSubs.clear();
      for (const set of handlers.values()) set.clear();
      announcedFlashes.clear();
      overrides.length = 0;
    });
    return api;
  }

  const optionFor = (floor) => {
    const { list } = listFor(floor);
    return list === null ? {} : { cycle: list };
  };

  return {
    forMount,
    // 開發入口和 window.__shell 用：不經掛載，直接算這一層現在的快照和預報
    snapshot: (floor, config) => compose(clock(), floor, { towerSeed, config: isObject(config) ? config : {}, overrides: [], dayOf, ...optionFor(floor) }),
    forecast: (floor, config, hours = DEFAULT_FORECAST_HOURS) => {
      const from = clock();
      return forecast(from, from + Math.min(Math.max(isNum(hours) ? hours : DEFAULT_FORECAST_HOURS, 0), MAX_FORECAST_HOURS) * HOUR_MS, floor, { towerSeed, config: isObject(config) ? config : {}, dayOf, ...optionFor(floor) });
    },
    // 給了樓層時，寫 mode: 'cycle' 而這一層沒有清單也要擋（設定檢查本身只看形狀）
    checkConfig: (config, floor) => {
      const out = typeof checkConfig === 'function' ? checkConfig(config) : config;
      if (floor !== undefined && out?.mode === 'cycle' && listFor(floor).list === null) {
        throw new TypeError(`mode 是 'cycle' 時，這一層（${floor} 層）要有天氣清單，這一層沒有清單`);
      }
      return out;
    },
  };
}

// ── 從目前場景讀 ──

// 開發分頁和 window.__shell.almanac 用：讀目前場景自己的那一份曆書介面（換層流程記在場景紀錄的 almanac），
// 看得到樓層的暫時天氣，描述檔設定有問題時也和場景裡一致。沒有場景、場景關掉曆書時回 null 和空陣列，出錯也只是 null。
export function readAlmanacNow(scene, { log = console } = {}) {
  const a = scene?.almanac;
  if (!a || a.enabled !== true || typeof a.now !== 'function') return null;
  try { return a.now() ?? null; } catch (err) { log.warn?.('[shell] 曆書快照出錯', err); return null; }
}

export function readAlmanacForecast(scene, hours, { log = console } = {}) {
  const a = scene?.almanac;
  if (!a || a.enabled !== true || typeof a.forecast !== 'function') return [];
  try {
    const result = a.forecast({ hours });
    return Array.isArray(result) ? result : [];
  } catch (err) { log.warn?.('[shell] 曆書預報出錯', err); return []; }
}

// ── 開發用的時間 ──

const TOWER_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/;

// '2026-12-24T12:00:00+09:00' 這種帶時差的格式才認；回傳毫秒數，不合格回 null
export function parseTowerTime(text) {
  if (typeof text !== 'string') return null;
  const m = TOWER_TIME.exec(text);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number);
  const s = m[6] === undefined ? 0 : Number(m[6]);
  const ms = m[7] === undefined ? 0 : Number(`${m[7]}00`.slice(0, 3));
  const utc = Date.UTC(y, mo - 1, d, h, mi, s, ms);
  const back = new Date(utc);
  // 超出範圍的日期會被 Date 自動進位（例如 2 月 31 日），換回來不一樣就是不合法
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d
    || back.getUTCHours() !== h || back.getUTCMinutes() !== mi || h > 23 || mi > 59 || s > 59) return null;
  let offset = 0;
  if (m[8] !== 'Z') {
    const [oh, om] = m[8].slice(1).split(':').map(Number);
    if (oh > 23 || om > 59) return null;
    offset = (m[8][0] === '-' ? -1 : 1) * (oh * 60 + om) * 60_000;
  }
  return utc - offset;
}

// 網址有 dev=1 而且帶 towerTime 時，時鐘從那個時刻開始走（之後照真實的速度）；其他情況用真實時鐘。
// 網址裡的 + 會被讀成空格，所以時差前面的空格當成 +
export function resolveTowerClock({ search = '', now = Date.now, log = console } = {}) {
  const params = new URLSearchParams(search);
  const raw = params.get('towerTime');
  if (params.get('dev') !== '1' || raw === null) return now;
  const start = parseTowerTime(raw.replace(/ (\d{2}:\d{2})$/, '+$1'));
  if (start === null) {
    log.warn?.(`[shell] towerTime 的格式不對，已忽略：${raw}`);
    return now;
  }
  const base = now();
  return () => start + (now() - base);
}
