// 開機時決定去哪裡。從 shell.js 抽出來是為了能單獨測：這裡是純函式，不碰網址、頁面和存檔，
// 網址參數、存檔讀到的內容和登錄表的查法都由呼叫的人傳進來。

// 沒有存檔時進的樓層（試驗用）。計畫書的規則是沒有存檔從第 1 層開始；原型在第 1 層接入之前，沒有存檔時進這一層
export const TRIAL_DEFAULT_FLOOR = 80;

const isObject = (v) => v !== null && typeof v === 'object';

// 輸入：
//   floorParam、sceneParam：網址的 floor、scene 參數，沒寫是 null
//   saved：存檔服務讀到的 { floor, resume }（目前樓層和續玩位置），沒有存檔、讀不到是 null
//   resolve(floor, scene)：登錄表查目的地，回 { floor, scene } 或 null
//   defaultFloor：沒有存檔時進的樓層
// 輸出（凍住的物件）：
//   { ok: true, floor, scene, from }：from 是 'url'、'save' 或 'default'，說明這個目的地是從哪裡來的
//   { ok: false, reason, floor, from }：去不了。floor 是要去的樓層編號，網址的樓層不是整串數字時是 null。
//     reason：'unknown-destination'（網址寫的樓層沒登錄或不是數字）、'unregistered-floor'（存檔或預設的樓層沒登錄）
export function decideBootDestination({ floorParam = null, sceneParam = null, saved = null, resolve, defaultFloor = TRIAL_DEFAULT_FLOOR } = {}) {
  const look = (floor, scene) => { try { return resolve(floor, scene) ?? null; } catch { return null; } };
  const ok = (want, from) => Object.freeze({ ok: true, floor: want.floor, scene: want.scene, from });
  const no = (reason, floor, from) => Object.freeze({ ok: false, reason, floor, from });
  const scene = typeof sceneParam === 'string' && sceneParam !== '' ? sceneParam : null;

  // 網址有寫樓層：照網址，不看存檔。樓層要整串都是數字；場景沒登錄就進這一層的預設入口
  if (floorParam !== null && floorParam !== undefined) {
    const text = String(floorParam);
    const n = /^\d+$/.test(text) ? Number(text) : NaN;
    if (!Number.isInteger(n)) return no('unknown-destination', null, 'url');
    const want = look(n, scene) ?? look(n);
    return want ? ok(want, 'url') : no('unknown-destination', n, 'url');
  }

  // 網址沒有寫樓層：照存檔的目前樓層；沒有存檔（或讀出來不是整數樓層）進試驗用的預設樓層
  const fromSave = isObject(saved) && Number.isInteger(saved.floor);
  const floor = fromSave ? saved.floor : defaultFloor;
  const from = fromSave ? 'save' : 'default';
  // 場景：網址有寫場景就套在這一層上（這一層沒有就進預設入口）；沒寫才看續玩位置，它要記在這一層、場景登錄過才算
  let want;
  if (scene !== null) {
    want = look(floor, scene) ?? look(floor);
  } else {
    const r = fromSave ? saved.resume : null;
    const remembered = isObject(r) && r.floor === floor && typeof r.scene === 'string' && r.scene !== '' ? r.scene : null;
    want = (remembered !== null ? look(floor, remembered) : null) ?? look(floor);
  }
  return want ? ok(want, from) : no('unregistered-floor', floor, from);
}

// ── 開機讀存檔的等待 ──

// 網址沒有寫樓層時，開機要先讀存檔才知道去哪裡。讀超過這個時間還沒回來，畫一張提示、繼續等（不進任何樓層、不寫存檔）；
// 讀取之後回來就把提示收掉、照結果走。和寫安全點太久的門檻（10000 毫秒）一樣
export const RESUME_READ_SLOW_MS = 10000;
// 開機讀取期間的提示與第一次寫入衝突時的說明。
export const RESUME_READ_SLOW_TEXT = '讀取進度比平常久。可以再等一下，或重新載入頁面。';
export const RESUME_READ_SLOW_BUTTON = '重新載入';
export const BOOT_CONFLICT_TEXT = '無法確認原本的進度，請重新載入頁面。';

// 等讀存檔。環境都由呼叫的人傳進來，所以能單獨測：
//   read()：讀存檔，回 { floor, resume } 或 null（存檔服務的 resumeInfo）
//   reload()：重新載入目前的網址；showSlow(text, actions, { busy: true })：畫提示；hideSlow()：收掉提示；warn(...)：記警告
//   slowMs、setTimer、clearTimer：門檻和計時器，測試可以換
// read 丟錯或被拒絕時，回傳的 failed 為真。非快取離頁則回傳 cancelled，不進場。
// 提示只在畫出來之後才收；收掉之後提示上的按鈕不再有作用；計時器一定清掉。畫面函式出錯只記警告，不擋開機
// signal 只結束這一頁的等待。底層讀取繼續由存檔佇列收尾，晚來的拒絕由 race 接住。
export async function readSavedForBoot({ read, reload, showSlow, hideSlow, signal, warn = () => {}, slowMs = RESUME_READ_SLOW_MS, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const cancelled = { saved: null, failed: false, cancelled: true };
  if (signal?.aborted) return cancelled;
  const say = (...args) => { try { warn(...args); } catch { /* 記錄壞了也不能擋開機 */ } };
  let shown = false;
  let live = true; // 提示上的按鈕只在提示還在時有作用
  const timer = setTimer(() => {
    if (!live || shown) return;
    shown = true;
    const press = () => {
      if (!live) return;
      try { reload?.(); } catch (err) { say('[shell] 重新載入出錯', err); }
    };
    try { showSlow(RESUME_READ_SLOW_TEXT, [[RESUME_READ_SLOW_BUTTON, press]], { busy: true }); } catch (err) { say('[shell] 畫讀存檔太久的提示出錯', err); }
  }, slowMs);
  const finish = () => {
    if (!live) return;
    live = false;
    clearTimer(timer);
    if (!shown) return;
    try { hideSlow(); } catch (err) { say('[shell] 收掉讀存檔太久的提示出錯', err); }
  };
  let abort;
  const stopped = signal && new Promise((resolve) => {
    abort = () => { finish(); resolve(null); };
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    const saved = stopped ? await Promise.race([read(), stopped]) : await read();
    return signal?.aborted ? cancelled : { saved: saved ?? null, failed: false };
  } catch (err) {
    if (signal?.aborted) return cancelled;
    say('[shell] 開機讀存檔失敗，當成沒有存檔', err);
    return { saved: null, failed: true };
  } finally {
    signal?.removeEventListener('abort', abort);
    finish();
  }
}
