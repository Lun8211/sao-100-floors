// 換層流程：掛載、卸載和目前場景的狀態。
// 不直接碰網頁的全域物件，需要的東西都由 deps 傳入，才能在沒有瀏覽器的環境裡測試。
//
// 寫這個檔案要守的兩條規則：
// 1. 先改狀態，才叫樓層的程式。階段（這一頁的 phase、一次掛載的 stage）一律先改，再撤授權、送取消訊號、卸載；
//    樓層的程式在被叫到的那一刻看到的，已經是新的狀態。
// 2. 叫完樓層的程式回來，只能做「現在的狀態還允許」的事。做不能回頭的事（寫安全點）之前，
//    如果剛同步叫過樓層的程式（例如讀它回傳物件的屬性），檢查之前要先隔一個 await：樓層同步叫的換層晚一個微任務才開始。

import { errorText } from './services/save.js';

const BEFORE_UNMOUNT_MS = 500; // 舊場景收尾最多等這麼久
const FRAME_FAILED_TEXT = '這個場景的畫面更新出錯了，畫面可能已經停住。';
// 寫安全點超過這麼久還沒回來，就告訴玩家（不中止：寫入已經開始，不能回頭）。建立控制器時可以用 commitSlowMs 換掉
export const COMMIT_SLOW_MS = 10000;
const COMMIT_SLOW_TEXT = '進度保存得比平常久。可以再等一下，或重新載入頁面（最後一筆進度可能沒存到）';
// 場景載入（load() 加 mount()）超過這麼久還沒回來，就蓋上一句話和按鈕（只是提示，不放棄，不中止）。建立控制器時可以用 mountSlowMs 換掉
export const MOUNT_SLOW_MS = 15000;
export const MOUNT_SLOW_TEXT = '這個場景載入得比平常久。可以再等一下，也可以改按下面的按鈕。';
// 收掉一次掛載的期限：只累計「頁面看得見、主執行緒有在轉」的時間，不是牆鐘秒數。用固定節拍的計時器累計，
// 每一拍加 min(實際過了多久, 一拍)：同步卡住幾秒、背景分頁被凍住，都只算一拍。建立控制器時可以用 retireLimitMs、retireTickMs 換掉
export const RETIRE_LIMIT_MS = 3000;
export const RETIRE_TICK_MS = 250;
// 收拾超過期限：場景的程式沒有在時間內收好，這一頁停下來（和「重新載入」一樣，這一頁不會再掛新的場景）
const HALTED_TEXT = '場景沒有在時間內收好，這一頁先停在這裡。請重新載入頁面；最後幾秒的進度可能沒有存到。';
const HALTED_WRITING_TEXT = '場景沒有在時間內收好，這一頁先停在這裡。有一筆進度正在保存，還不確定有沒有存到。請重新載入頁面。';
const LEAVING_TEXT = '正在重新載入…';
const LEAVE_FAILED_TEXT = '重新載入沒有成功，請再試一次';
const MENU_FAILED_TEXT = '選單現在開不了，請再試一次';
// 樓層回傳的物件上，選用的幾項和它們該有的型別
const OPTIONAL_MEMBERS = [['beforeUnmount', 'function'], ['activate', 'function'], ['focus', 'function'], ['debug', 'function'], ['kind', 'string'], ['crystalAllowed', 'function']];

// 讀樓層給的物件上的一個屬性，只讀這一次：屬性可以是 getter，每次讀到的可以不同，讀的時候也可以丟錯
// typeof 的結果換成玩家和樓主看得懂的中文
const TYPE_NAMES = { function: '函式', number: '數字', string: '字串', boolean: '布林值', symbol: '符號', bigint: '大整數', undefined: 'undefined' };
const typeName = (value) => (value === null ? 'null' : TYPE_NAMES[typeof value] ?? typeof value);

// 把網址的樓層和場景換成目的地，其他參數和 # 後面的部分照留。
// 回傳 { href, same }：same 表示換過之後的網址和現在的完全一樣（這時直接重新整理就好）
export function destinationUrl(currentHref, floor, scene) {
  const url = new URL(currentHref);
  url.searchParams.set('floor', String(floor));
  url.searchParams.set('scene', String(scene));
  return { href: url.href, same: url.href === new URL(currentHref).href };
}

// 「重新載入」怎麼做：現在的網址已經是目的地（或沒有目的地）就直接重新整理，不然用目的地的網址取代目前這一筆
export function reloadPlan(currentHref, target) {
  if (!target) return { kind: 'reload' };
  const next = destinationUrl(currentHref, target.floor, target.scene);
  return next.same ? { kind: 'reload' } : { kind: 'replace', href: next.href };
}

function readProp(object, name) {
  try { return { value: object[name] }; } catch (error) { return { failed: true, error }; }
}

// 包成「只會真的執行一次」的函式，呼叫時 this 是樓層原本的物件；再叫幾次都回同一份結果
function callOnce(fn, self, onError) {
  let done;
  return () => (done ??= (async () => {
    try { await fn.call(self); } catch (err) { onError(err); }
  })());
}

// 接手之後樓層沒有辦法再變動主程式手上的這一份：函式照原樣轉呼叫，this 是樓層原本的物件
const bound = (fn, self) => (...args) => fn.apply(self, args);

// 把換層入口收到的參數變成能放進紀錄的短文字：轉不成字串的（沒有原型的物件、Symbol、toString 會丟錯）
// 用固定的占位文字，太長的截短
const ARG_TEXT_MAX = 40;
function argText(value) {
  try {
    const text = typeof value === 'symbol' ? value.toString() : String(value);
    return text.length > ARG_TEXT_MAX ? `${text.slice(0, ARG_TEXT_MAX)}…` : text;
  } catch {
    return '（無法顯示）';
  }
}

export function createTravelController(deps) {
  const { host, ui, input, save, frame, settings, session, log, registry, legacyUrlFor, createScope, env } = deps;
  const { checkFloorEntry, availableServices } = deps; // 沒給檢查函式就不檢查
  const commitSlowMs = deps.commitSlowMs ?? COMMIT_SLOW_MS;
  const mountSlowMs = deps.mountSlowMs ?? MOUNT_SLOW_MS;
  const retireLimitMs = deps.retireLimitMs ?? RETIRE_LIMIT_MS;
  const retireTickMs = deps.retireTickMs ?? RETIRE_TICK_MS;
  // 計時器可以換掉（測試用假的）；預設的不拖住 Node 的程序結束
  const setTimer = deps.setTimer ?? ((fn, ms) => { const id = setTimeout(fn, ms); id?.unref?.(); return id; });
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id));
  // services.travel.request 排的換層也可以換掉（測試用：自己決定排好的那一筆什麼時候送到）；沒給就晚一點自己送
  const deferRequest = deps.deferRequest ?? ((fn) => { setTimeout(fn); });
  const { FLOORS, resolveDestination } = registry;

  let lastUnmount = null;
  // 一次掛載的記錄：{ floor, scene, instance, scope, abort, saveGrant, stage, retiredFrom, almanac }
  // stage 是這次掛載現在在哪一步：preparing（載入、掛載中）→ committing（寫安全點中）→ entered（正式進場）→ retiring（收掉中）→ gone（收完）。
  // 準備中和寫入中的可以直接到 retiring（被取代、失敗）；retiredFrom 記下它是從哪一步開始收的。
  // 這次掛載現在能做什麼，從階段看，不另外記旗標
  let current = null;      // 目前場景的掛載記錄
  let lastGood = null;     // 最後一次提交成功的目的地
  let pending = null;      // 還沒提交的場景：掛載中，或掛載好在等提交
  let cleanup = Promise.resolve(); // 進行中的拆除工作，新的請求掛載前先等它們完成
  let lastTravel = null;
  let lastTravelSeq = 0;
  let travelSeq = 0;
  // 這一頁的階段：running → leaving 或 halted，只有 endPage() 會改，只改一次，不回頭。
  // leaving（按了「重新載入」之後）：不再接受換層、排隊的請求失效、已經開始的寫入照常收尾但不交出操作權
  let phase = 'running';
  let leavingTo = null; // 離開時前往的目的地 { floor, scene }。開機還在核對原文時保留 null，重新讀檔。
  // 自動回退過一次、之後還沒有一趟從主程式這邊要求的（選單、錯誤畫面上的按鈕、開頁、測試入口）換層成功提交並進場：
  // 失敗的那一趟沒有被更新的要求接手時，就不再自動回退，改顯示有按鈕的錯誤畫面
  // （場景自己要求去一個一直失敗的目的地時，不會沒有盡頭地回退、重掛、再要求）
  let fellBack = false;
  // 這一頁進入離開的當下通知：排隊等寫入結果的請求不必等寫入回來，先到的那個就讓它以 false 結束
  let signalLeaving = () => {};
  const leavingSignal = new Promise((resolve) => { signalLeaving = resolve; });
  let runningSeq = 0;      // 還沒結束的最新一次換層，0 代表沒有
  let stopWaiting = null;  // 正在等舊場景收尾時，用來提早結束等待
  const warned = new Set(); // 記過的描述檔提醒，整個頁面同一層同一句只記一次
  const slowWatches = new Set(); // 還在等寫安全點、等載入的監看，主程式關閉時一起清掉
  const mounts = new Set(); // 還沒收完的掛載（含被收拾卡住的），這一頁停下來的時候每一個都當場失效
  const clocks = new Set(); // 現在有節拍在走的掛載
  let latestTo = null; // 最新一趟換層的目的地，這一頁停下來時記進 lastTravel
  let hintOnScreen = null; // 載入太久的提示現在在畫面上的那一個監看（沒有就是 null）
  let disposed = false; // 主程式關閉（dispose）之後不再排載入太久的計時器、不再畫提示
  let screenSerial = 0; // 畫面的取號：只往上加，不重複
  let screenNo = 0;     // 現在畫面上那一張的號碼（過場、收掉過場、有按鈕的畫面，每換一次畫面取一個新號）
  // 頁面看不看得見（env 沒提供就當成一直看得見）；回到看得見時，節拍的「上一拍」設成現在，看不見的那一段不算
  const isVisible = () => env.isVisible?.() !== false;
  const offVisible = env.onVisibleChange?.((visible) => { if (visible) for (const target of clocks) { target.limit.last = env.now(); target.limit.justVisible = true; } });

  // 被取代的請求可能比較新的請求晚結束，不能蓋掉較新的結果
  function record(seq, result) {
    if (phase === 'halted') return; // 這一頁停下來之後，lastTravel 不再動（停下來那一筆由 settleHalt 直接寫）
    if (phase !== 'running' && result.status !== phase) return; // 離開中或停下來之後，紀錄停在 leaving 或 halted
    if (seq < lastTravelSeq) return;
    lastTravelSeq = seq;
    lastTravel = result;
  }

  // 還沒走到換層就被擋下（例如啟動時），一樣記進 lastTravel
  function noteRejected(to, status, reason) {
    record(travelSeq, reason === undefined ? { to, status } : { to, status, reason });
  }

  // 描述檔能用但有要提醒樓主的地方：不影響換層
  function warnDescriptor(floor, check) {
    const lines = [...(check.warnings ?? []), ...(check.missingOptional ?? []).map((name) => `選用服務「${name}」主程式沒有提供。`)];
    for (const text of lines) {
      const key = `${floor}:${text}`;
      if (warned.has(key)) continue;
      warned.add(key);
      log.warn(`[shell] ${floor}F 描述檔：${text}`);
    }
  }

  // 只記「做完了沒」，不留結果，舊場景的東西才回收得掉
  const track = (work) => { cleanup = Promise.all([cleanup, work]).then(() => {}); };

  async function unmountInstance(instance) {
    try { await instance?.unmount?.(); } catch (err) { log.warn('[shell] 卸載出錯', err); }
  }

  // 這次掛載已經在收了（或收完了）
  const isRetired = (target) => target.stage === 'retiring' || target.stage === 'gone';
  // 這次掛載已經開始寫安全點：寫入中，或寫入的結果出來之後正在收（寫失敗）。開始之後不能回頭，新的請求要等它的結果，不拆它
  const startedCommit = (target) => target.stage === 'committing' || target.retiredFrom === 'committing';

  // ── 收拾的期限：收拾工作、節拍、解除函式清單 ──

  // 這次掛載交出去的東西，期限到了直接收回：不經過 scope 的排隊（卡住的可能就是 scope 自己）。
  // 撤存檔授權、送取消訊號、照清單從後登記的先解除；每一個各自接住錯誤，之後 scope 再叫一次也無害
  function cut(target) {
    const note = (err) => { try { log.warn('[shell] 直接收回交給場景的東西時出錯', err); } catch { /* 記錄壞了也不能中斷後面的解除 */ } };
    try { target.saveGrant.revoke(); } catch (err) { note(err); }
    try { target.abort.abort(new DOMException('halted', 'AbortError')); } catch (err) { note(err); }
    for (let i = target.release.length - 1; i >= 0; i--) {
      try { const out = target.release[i](); if (typeof out?.then === 'function') out.then(undefined, note); } catch (err) { note(err); }
    }
  }

  function stopClock(target) {
    const clock = target.limit;
    if (clock.timer !== null) { clearTimer(clock.timer); clock.timer = null; }
    clocks.delete(target);
  }

  // 一件收拾工作開始：同一次掛載同時只有一組節拍。沒有收拾工作在跑的時候碼錶不走；
  // 累計（spent）留在這次掛載上，新的一段開始時「已經到了」的記號重來，第一拍只累計
  function startWork(target) {
    const clock = target.limit;
    clock.work += 1;
    if (clock.work > 1) return;
    clock.last = env.now();
    clock.reached = false;
    clock.graced = false;
    clock.justVisible = false;
    clocks.add(target);
    clock.timer = setTimer(() => tick(target), retireTickMs);
  }

  function endWork(target) {
    const clock = target.limit;
    clock.work -= 1;
    if (clock.work <= 0) stopClock(target);
  }

  // 判逾時只由節拍觸發：看得見才累計、才判；累計到期限的那一拍不判，下一拍還沒收完才判
  function tick(target) {
    const clock = target.limit;
    clock.timer = null;
    if (clock.work <= 0 || target.timedOut || phase === 'halted') { clocks.delete(target); return; }
    const now = env.now();
    if (isVisible()) {
      if (clock.reached) {
        // 已經到期限之後，原則上每一拍都判；但有兩種拍不判、只往下排：回到看得見之後的第一拍，
        // 和來晚的一拍（離上一拍超過兩拍的長度，主執行緒剛被卡住），後者同一段收拾工作只寬限一次
        const late = now - clock.last > 2 * retireTickMs;
        if (clock.justVisible) clock.justVisible = false;
        else if (late && !clock.graced) clock.graced = true;
        else { expire(target); return; }
      } else {
        clock.justVisible = false;
        clock.spent += Math.min(Math.max(now - clock.last, 0), retireTickMs);
        if (clock.spent >= retireLimitMs) clock.reached = true;
      }
    }
    clock.last = now;
    clock.timer = setTimer(() => tick(target), retireTickMs);
  }

  // 期限到了，在這一個同步段裡做完：記成逾時、照清單解除、讓這一頁停下來；之後不再等它
  function expire(target) {
    target.timedOut = true;
    stopClock(target);
    try { log.warn(`[shell] ${target.floor}F/${target.scene} 沒有在時間內收好，不再等它`); } catch { /* 記錄壞了也不能卡住 */ }
    cut(target);
    for (const resolve of target.waiters) resolve([]); // 在等它的人往下走
    endPage(null, 'halted', target);
  }

  // 收拾工作都經過這裡，算進這次掛載的期限。run(resolve, end)：做完時要呼叫 end()，結果交給 resolve（和原本的 Promise 在同一個時間點完成，
  // 整理前後的事件先後不變）。這一頁已經停下來、或這次掛載已經逾時之後才開始的：照做一次、不計時、沒有人等
  function timedWork(target, run) {
    if (phase === 'halted' || target.timedOut) {
      run(() => {}, () => {}).catch(() => {});
      return Promise.resolve([]);
    }
    return new Promise((resolve, reject) => {
      target.waiters.add(resolve); // 期限到了由 expire 先放行；之後工作自己做完，結果就不再算數
      startWork(target);
      // 結果是 Promise 時，用和「直接回傳那個 Promise」一樣多的微任務接上（先讓一個微任務，再接）。不直接 resolve(promise)：那樣之後 expire 的放行不會生效
      const settle = (value) => {
        if (typeof value?.then === 'function') Promise.resolve().then(() => value.then(resolve, reject));
        else resolve(value);
      };
      run(settle, () => endWork(target)).catch(reject);
    });
  }

  // 收掉一次掛載（目前場景、還沒提交的場景、被取代或失敗的場景都走這裡）。自己和較新的請求都可能來收同一次掛載，只收一次：
  // 先改階段，才叫樓層的程式。順序固定：撤存檔授權 → 送取消訊號 → 卸載 → 關 scope。取消訊號的監聽器裡再寫檔，拿到的已經是撤銷
  // abortReason 是取消訊號要帶的原因；沒給就用 reason 說明的中止
  // 掛載中被收掉的還沒有 instance；mount() 比收掉慢才回來的實例，在這裡補卸載一次（再叫一次 retire）
  function retire(target, reason, abortReason) {
    if (isRetired(target)) {
      if (target.instance === target.unmountedOf) return target.gone;
      target.unmountedOf = target.instance;
      const wait = timedWork(target, async (resolve, end) => {
        try { await target.instance?.unmount?.(); } catch (err) { log.warn('[shell] 卸載出錯', err); }
        end();
        resolve();
      });
      track(wait);
      return wait;
    }
    closeSlowMount(target, false);
    target.retiredFrom = target.stage;
    target.stage = 'retiring';
    target.unmountedOf = target.instance; // 這一刻手上的實例，由下面卸載；之後才回來的另外補
    target.gone = timedWork(target, async (resolve, end) => {
      target.saveGrant.revoke();
      target.abort.abort(abortReason ?? new DOMException(reason, 'AbortError'));
      await unmountInstance(target.unmountedOf);
      const closed = target.scope.close();
      closed.then(() => { target.stage = 'gone'; mounts.delete(target); end(); }, () => { target.stage = 'gone'; mounts.delete(target); end(); });
      resolve(closed);
    });
    track(target.gone);
    return target.gone;
  }

  async function unmountCurrent(reason) {
    if (!current) return;
    const c = current;
    current = null;
    const t0 = env.now();
    const errors = await retire(c, reason);
    if (c.timedOut) {
      // 逾時放行：還沒收完，只是不再等它
      lastUnmount = { from: `${c.floor}/${c.scene}`, timedOut: true };
      log.info(`[shell] ${c.floor}F/${c.scene} 卸載超過期限，不再等它（${(env.now() - t0).toFixed(0)} ms）`);
      return;
    }
    if (phase === 'halted' && c.stage !== 'gone') {
      // 別的掛載先逾時、這一頁停下來，這一次還沒收完的也一起放行：不是它自己逾時，也沒有收完
      lastUnmount = { from: `${c.floor}/${c.scene}`, released: true };
      log.info(`[shell] ${c.floor}F/${c.scene} 卸載還沒收完：別處的收拾逾時、這一頁停下來，不再等它（${(env.now() - t0).toFixed(0)} ms）`);
      return;
    }
    try { lastUnmount = { from: `${c.floor}/${c.scene}`, ...(c.instance?.debug?.() ?? {}) }; } catch { lastUnmount = { from: `${c.floor}/${c.scene}` }; }
    log.info(`[shell] 已卸載 ${c.floor}F/${c.scene}（${(env.now() - t0).toFixed(0)} ms，清理錯誤 ${errors.length}）`);
  }

  // 讓舊場景在被拆掉前收尾（例如淡出聲音）。做完、逾時或有較新的請求，就往下走
  async function farewell(instance) {
    const stopped = new Promise((resolve) => { stopWaiting = resolve; });
    const work = (async () => instance.beforeUnmount({ deadlineMs: BEFORE_UNMOUNT_MS }))()
      .catch((err) => log.warn('[shell] 換層前收尾出錯', err));
    await Promise.race([work, stopped, env.sleep(BEFORE_UNMOUNT_MS)]);
    stopWaiting = null;
  }

  // 把操作交給場景：交操作只有這一個地方。entering 是正式進場；不是的話是從錯誤畫面返回還在的場景。
  // 出過更新錯誤的場景，它的更新已經停了：從錯誤畫面返回時不把操作交回去，回到更新出錯的那張畫面（有「重試」）；
  // 正式進場時照常交，交完馬上顯示那張畫面
  function giveScene(target, { entering = false, viewOnly = false } = {}) {
    if (!entering && target?.frameFailed) { showFrameFailure(target); return; }
    if (entering) {
      try { hideSplash(); } catch (err) { log.warn('[shell] 收起過場畫面出錯', err); }
      try { input.setOwner('scene', 'enter'); } catch (err) { log.warn('[shell] 交出操作出錯', err); }
      // 到這裡已經進場；activate 和交出焦點出錯都只記下來，不拆場景。activate 在 focus 之前，同一次掛載只會走到這裡一次
      try {
        const started = target.instance.activate?.();
        if (typeof started?.then === 'function') started.then(undefined, (err) => log.warn('[shell] 場景的 activate 出錯', err));
      } catch (err) { log.warn('[shell] 場景的 activate 出錯', err); }
    } else {
      hintReplaced(); // 這裡把畫面清掉，載入太久的提示也跟著不在了
      ui.clearError();
      hideSplash();
      input.setOwner('scene', 'travel-rejected');
    }
    try { target?.instance?.focus?.(); } catch (err) { log.warn('[shell] 交出焦點出錯', err); }
    if (entering) {
      if (viewOnly && !disposed) ui.toast('還沒確認載入完成，續玩位置不變');
      if (target.frameFailed) showFrameFailure(target); // 進場之前更新函式就出錯了
      else if (!disposed && phase === 'running' && current === target) {
        // 玩家真正進場才交出提示。原請求失敗、被取代或還在等，都不替接手的場景消耗提示。
        try { deps.onEntered?.(viewOnly); } catch (err) {
          try { log.warn('[shell] 進場通知出錯', err); } catch { /* 提示失敗不能拆掉場景 */ }
        }
      }
    }
  }

  // 畫面上的按鈕：換層控制器畫的有按鈕的畫面（paint）上的每一顆，只在自己那一張還在畫面上時做事，畫面換掉之後再被呼叫什麼都不做。
  // 另外，主程式關閉（dispose）之後，會開新一趟換層、或把操作交回場景的按鈕不做事；只是離開這一頁的按鈕（開原本的單層網址、重新載入、再試一次）照常
  const startTravel = (floor, scene) => (disposed ? undefined : travel(floor, scene));

  // 從錯誤畫面回到還在的場景
  const returnToCurrent = () => { if (phase !== 'halted' && !disposed) giveScene(current); }; // 這一頁停下來、或主程式關閉之後，「返回目前場景」不動任何東西

  // 「開原本的單層網址」：這一頁停下來之後不再離開頁面（停下來那一張自己的按鈕直接叫 env.openUrl）
  const leaveTo = (floor) => () => { if (phase !== 'halted') env.openUrl(legacyUrlFor(floor)); };

  // 換畫面只有這一個地方：過場、收掉過場、有按鈕的畫面都經過它。先取號、再畫（畫的當下按鈕就可能被觸發，號碼要先有）；
  // 畫的函式丟錯，而且中間沒有別人再換過畫面，就把號碼還回去：原本那一張還在畫面上。只放開背景（ui.clearError()）不算換畫面
  function replaceScreen(draw) {
    const before = screenNo;
    const no = ++screenSerial;
    screenNo = no;
    try { draw(no); } catch (err) { if (screenNo === no) screenNo = before; throw err; }
    return no;
  }
  const showSplash = (text) => replaceScreen(() => ui.splash(text));
  const hideSplash = () => replaceScreen(() => ui.hideSplash());

  // 把有按鈕的畫面畫上去。先收選單，再把操作收回來（放開滑鼠鎖定、收起觸控介面、擋住場景和嵌入舊頁的按鍵），
  // 不然錯誤畫面蓋著的時候，鍵盤和滑鼠還在操作後面的場景。畫有按鈕的畫面只有這一個地方。
  // hint 是這一張如果是載入太久的提示，就是它的監看：先通知上一張被換掉，再在 ui.error() 之前登記「這一張在畫面上」。
  // ui.error() 還沒回來的時候，畫面可能已經叫回控制器（按鈕放進去之後焦點移動，場景輸入框的失焦處理函式同步更新過場文字），
  // 那時控制器就要知道提示在畫面上；回來之後不再碰登記，因為中間畫面可能已經被別人接手。
  // 畫的過程丟錯：只撤銷自己還持有的登記（目前在畫面上的還是自己才撤），還在等就和被換掉一樣重新計時，錯誤照樣丟出去
  // busy 為真的是載入或寫入其實還在進行的提示（載入太久、寫太久）：轉圈留著；其他有按鈕的畫面都不帶，轉圈照舊藏起來
  // 按鈕：每一顆包一層，號碼對不上（這一張已經從畫面上換掉）就不做事。號碼在交給 ui.error() 之前就取好、按鈕就包好：
  // 畫的當下按鈕拿到焦點，可能同步被觸發，那時這一張已經是畫面上的那一張。
  // last 為真的是終點畫面（「正在重新載入」、這一頁停下來）：按鈕不包。它們是這一頁最後的出口，舊的那一顆再按做的事和新的一樣，不能有任何情況下按了沒反應
  function paint(text, actions, hint = null, busy = false, last = false) {
    try {
      ui.closeMenu?.();
      input.setOwner('travel', 'error');
      hintReplaced(); // 載入太久的提示還在畫面上的話，這一張蓋上去它就不在了
      if (hint) { hint.shown = true; hintOnScreen = hint; }
      replaceScreen((no) => {
        const mine = last ? actions : actions.map(([label, fn, ...rest]) => [label, (...args) => (no === screenNo ? fn(...args) : undefined), ...rest]);
        const warnFocus = (err) => {
          try { log.warn('[shell] 按鈕已顯示，移動焦點失敗', err); } catch { /* 記錄失敗也不能讓畫面退號 */ }
        };
        // 沒有可玩的場景時，讓介面在第一次建立出口遇到 DOM 例外後再畫一次。
        const retryDraw = last || busy || !current || !!runningSeq || current.frameFailed === true;
        ui.error(text, mine, { busy, retryDraw }, warnFocus);
      });
    } catch (err) {
      if (hint) { if (hintOnScreen === hint) hintReplaced(); else armSlowMount(hint); }
      throw err;
    }
  }

  // 顯示錯誤畫面。這一頁不在 running（正在離開）時不畫：正在重新載入的畫面不能被別的錯誤畫面蓋掉；
  // 那一張由 endPage() 自己畫（goReload），不經過這裡
  function showError(text, actions, hint = null, busy = false) {
    if (phase !== 'running') return false;
    paint(text, actions, hint, busy);
    return true;
  }

  // 場景登記在畫面更新迴圈裡的函式丟了錯（畫面更新服務自己會移除那個訂閱、記一筆錯誤）：
  // 場景只剩這一個訂閱的話畫面就停住了，所以要讓玩家看得見。同一次掛載只處理一次。
  // 場景不是目前場景（卸載中、換層進行中、被取代、還沒正式進場）時不顯示；還沒正式進場的，進場之後再顯示
  function frameFailed(attempt) {
    if (attempt.frameFailed) return;
    attempt.frameFailed = true;
    if (current === attempt && !runningSeq) showFrameFailure(attempt);
  }
  function showFrameFailure(attempt) {
    try {
      showError(FRAME_FAILED_TEXT, [
        ['重試', () => startTravel(attempt.floor, attempt.scene)],
        ['開原本的單層網址', leaveTo(attempt.floor)],
      ]);
    } catch (err) { log.warn('[shell] 顯示畫面更新出錯的畫面出錯', err); }
  }

  // 只供檢視和只存在記憶體都可能正常進場。未確認主檔前，不能讓下次重載把暫定場景當成玩家指定的樓層。
  const keepBootUrl = () => save.bootWritePending || save.bootConflict;
  function updateUrl(dest) {
    if (keepBootUrl()) return;
    try { env.setUrl(dest.floor, dest.scene); } catch (err) { log.warn('[shell] 更新網址出錯', err); }
  }

  // 前往重新載入的目的地。環境丟錯時畫面改成「沒有成功」，「再試一次」還在；前往發出去了但頁面一直沒換，畫面也一直在
  function goReload() {
    let text = LEAVING_TEXT;
    try { env.reload?.(leavingTo && { ...leavingTo }); } catch (err) {
      log.warn('[shell] 重新載入沒有成功', err);
      text = LEAVE_FAILED_TEXT;
    }
    try { paint(text, [['再試一次', goReload]], null, false, true); } catch (err) { log.warn('[shell] 顯示重新載入的畫面出錯', err); }
  }

  // 讓這一頁結束（按下「重新載入」）：先讓這一頁進入離開的狀態（之後不回頭），再前往。只有第一次有用，之後靠「再試一次」
  // 前往之前先把網址換成目的地：玩家之後用瀏覽器自己的重新整理（包括先按停止再重新整理），載入的也是目的地，
  // 不會用舊場景進場、把剛存好的安全點蓋掉。網址換不成只記一筆警告，照常前往
  // 第二個入口是收拾超過期限（next 是 'halted'，stuck 是卡住的那一次掛載）：這一頁停下來，畫面和離開不同，不自動前往
  function endPage(dest, next = 'leaving', stuck = null) {
    if (phase !== 'running') return;
    phase = next;
    if (next === 'halted') { settleHalt(stuck); return; }
    // 開機首次寫入尚未成功時，不能把暫定目的地寫進網址。下一頁要重新讀取最新存檔。
    leavingTo = !dest || keepBootUrl() ? null : { floor: dest.floor, scene: dest.scene };
    record(travelSeq, { to: dest ? `${dest.floor}/${dest.scene}` : 'save', status: 'leaving' });
    if (leavingTo) updateUrl(dest);
    signalLeaving();
    goReload();
  }

  // 這一頁停下來（phase 已經是 halted）：每一次還活著的掛載當場失效（存檔授權、取消訊號、交出去的訂閱），
  // 還沒開始寫安全點的收掉（包括正在玩的場景）；正在寫的等它寫完再收。所有還在等的換層都結束
  function settleHalt(stuck) {
    const writing = [...mounts].some((m) => m.stage === 'committing');
    lastTravelSeq = travelSeq;
    lastTravel = { to: latestTo ?? (current ? `${current.floor}/${current.scene}` : ''), status: 'halted' };
    signalLeaving();
    stopWaiting?.();
    for (const early of [...unsettled]) early(); // 還沒結束的換層對外先回 false（包括卡在自己的 load()、mount()、寫入的）
    // 掛載的 scope 關完就離開 mounts，但之後補卸載還會進 clocks：兩邊的聯集才找得到所有還有收拾工作、還有人在等的掛載
    for (const m of new Set([...mounts, ...clocks])) {
      stopClock(m);
      cut(m);
      for (const resolve of m.waiters) resolve([]); // 也在收拾而且卡住的掛載：在等它的換層一起放行
      if (m.stage === 'committing' || isRetired(m)) continue;
      if (current === m) current = null;
      if (pending === m) pending = null;
      retire(m, 'halted');
    }
    const floor = stuck?.floor ?? lastGood?.floor;
    const reload = () => {
      try { env.reload?.(); } catch (err) { log.warn('[shell] 重新載入沒有成功', err); }
    };
    try {
      paint(writing ? HALTED_WRITING_TEXT : HALTED_TEXT, [['重新載入', reload], ['開原本的單層網址', () => env.openUrl(legacyUrlFor(floor))]], null, false, true);
    } catch (err) { log.warn('[shell] 顯示停下來的畫面出錯', err); }
  }

  // 寫安全點開始後計時：超過 commitSlowMs 還沒回來，蓋上一句話和「重新載入」的按鈕。
  // 回傳停止函式：寫入回來了（不管成功失敗）、或換層結束時呼叫，計時器清掉，出現過的那句話也收掉
  function watchSlowCommit(attempt, dest, splashText) {
    const watch = { timer: null, shown: false };
    // 描述檔錯誤可能在寫入提示之後蓋上來，兩張畫面的復原按鈕都只屬於這次寫入；寫入結束後即失效。
    // 主程式關閉之後，這顆只離開這一頁的按鈕在自己那一張還在畫面上時照常（畫面換掉由 paint 的號碼擋下）。
    watch.reload = () => { if (watch.shown && attempt.slow === watch) endPage(dest); };
    attempt.slow = watch;
    slowWatches.add(watch);
    // 主程式已經關閉：不排計時器，已經取出的回呼也不畫提示（和載入太久的提示一樣）
    if (!disposed) watch.timer = setTimer(() => {
      watch.timer = null;
      if (disposed || attempt.slow !== watch) return;
      watch.shown = true;
      try { showError(COMMIT_SLOW_TEXT, [['重新載入', watch.reload]], null, true); } catch (err) { log.warn('[shell] 顯示寫入太久的提示出錯', err); }
    }, commitSlowMs);
    return () => {
      if (watch.timer !== null) { clearTimer(watch.timer); watch.timer = null; }
      slowWatches.delete(watch);
      if (attempt.slow === watch) attempt.slow = null;
      if (!watch.shown) return;
      watch.shown = false;
      if (phase !== 'running') return; // 正在重新載入：畫面留著
      try { ui.clearError(); showSplash(splashText); } catch (err) { log.warn('[shell] 收掉寫入太久的提示出錯', err); }
    };
  }

  // 載入太久：從這一趟開始 load() 算起（load() 和 mount() 合在一起），超過 mountSlowMs 還沒回來，蓋上一句話和按鈕。
  // 只是提示：不中止、不放棄。mount() 回來（或這一趟被取代、失敗、這一頁離開或停下來）就收掉。
  // watch.shown 的意思是「提示現在在畫面上」：交給 ui.error() 前先設，畫到一半被取代或丟錯就撤銷自己的登記；別的畫面蓋上來（paint）或畫面被清掉時，標成被換掉；
  // 這一趟還在等就重新排一支計時器，到時提示再出現（按鈕是新的一組）。提示的按鈕和別的畫面一樣，只看自己那一張還在不在畫面上（paint 包的號碼）。
  // 提示在的時候，場景自己呼叫 ui.splash() 只記下那一句，不動畫面；提示自己收掉時放回去
  function watchSlowMount(attempt, dest, seq) {
    if (disposed) return; // 主程式已經關閉：不再排計時器
    const watch = { attempt, dest, seq, timer: null, shown: false };
    attempt.slowMount = watch;
    slowWatches.add(watch);
    armSlowMount(watch);
  }

  // 這一趟還在等（準備中、還是最新、這一頁還在跑、主程式還沒關閉）才排計時器
  function armSlowMount(watch) {
    const { attempt } = watch;
    if (disposed || phase !== 'running' || watch.seq !== travelSeq || attempt.stage !== 'preparing' || attempt.slowMount !== watch || watch.timer !== null) return;
    watch.timer = setTimer(() => showSlowMount(watch), mountSlowMs);
  }

  function showSlowMount(watch) {
    const { attempt, dest } = watch;
    watch.timer = null;
    if (disposed || phase !== 'running' || watch.seq !== travelSeq || attempt.stage !== 'preparing' || attempt.slowMount !== watch) return;
    const back = lastGood;
    // 順序：重試、回到上一個場景（有上一個成功進場的、而且不是同一個才有）、開原本的單層網址。每一次畫出來的按鈕各是一組（paint 各包一個號碼）
    const actions = attempt.crystalFrom
      ? [['取消轉移', () => travel(attempt.crystalFrom.floor, attempt.crystalFrom.scene, { kind: 'fallback', restore: true })]]
      : [['重試', () => startTravel(dest.floor, dest.scene)]];
    if (!attempt.crystalFrom) {
      if (back && (back.floor !== dest.floor || back.scene !== dest.scene)) actions.push(['回到上一個場景', () => startTravel(back.floor, back.scene)]);
      actions.push(['開原本的單層網址', leaveTo(dest.floor)]);
    }
    try {
      showError(MOUNT_SLOW_TEXT, actions, watch, true); // 這一頁不在跑就沒有畫；畫的時候 paint 負責登記（shown、hintOnScreen）
    } catch (err) { log.warn('[shell] 顯示載入太久的提示出錯', err); }
  }

  // 提示不在畫面上了，但監看還在（別的畫面蓋上來、或畫面被清掉）：舊按鈕失效；這一趟還在等就重新計時
  function hintReplaced() {
    const watch = hintOnScreen;
    if (!watch) return;
    hintOnScreen = null;
    watch.shown = false;
    armSlowMount(watch);
  }

  // 收掉載入太久的監看：計時器清掉；提示還在畫面上的話，restore 為真且這一趟還是最新、這一頁還在跑時，把畫面放回過場文字。
  // 提示已經被別的畫面換掉的，畫面是別人的：不清、不放回
  function closeSlowMount(target, restore) {
    const watch = target.slowMount;
    if (!watch) return;
    target.slowMount = null;
    if (watch.timer !== null) { clearTimer(watch.timer); watch.timer = null; }
    slowWatches.delete(watch);
    if (!watch.shown) return;
    watch.shown = false;
    if (hintOnScreen === watch) hintOnScreen = null;
    if (!restore || disposed || phase !== 'running' || watch.seq !== travelSeq) return;
    try { ui.clearError(); showSplash(target.splashText); } catch (err) { log.warn('[shell] 收掉載入太久的提示出錯', err); }
  }

  // 描述檔檢查沒過：場景和網址都不動，只蓋上錯誤畫面
  function showRejected(floor, message) {
    const actions = [['開原本的單層網址', leaveTo(floor)]];
    // 錯誤畫面蓋住整個頁面，場景還在的話要能收掉它
    // 換層進行中的舊場景正要被拆掉，不能把操作交回去
    if (current && !runningSeq) actions.unshift(['返回目前場景', returnToCurrent, { back: true }]);
    // 這一筆寫入還沒回來，原本的計時器已經觸發，不會再提醒。保留新錯誤和舊寫入的出口。
    if (!disposed && pending && startedCommit(pending) && pending.slow?.shown) {
      message = [message, COMMIT_SLOW_TEXT].join(' ');
      actions.push(['重新載入', pending.slow.reload]);
    }
    // 畫之前會先收走操作。如果原來是可玩的場景，畫失敗就沿用返回場景的流程。
    // 前一張還有按鈕、換層還在進行或別人已經換過畫面時，保留原來的交接規則。
    const target = current;
    const before = screenNo;
    const canResume = target && !runningSeq && !target.frameFailed && !ui.errorShown
      && (input.owner === 'scene' || input.owner === 'menu');
    try {
      showError(message, actions);
    } catch (err) {
      if (canResume && phase === 'running' && !disposed && !runningSeq && current === target
          && !target.frameFailed && screenNo === before && input.owner === 'travel') {
        try { giveScene(target); } catch (e) {
          try { log.warn('[shell] 恢復原場景操作失敗', e); } catch { /* 保留畫面錯誤 */ }
        }
      }
      throw err;
    }
  }

  // 失敗收尾：拆掉這次的半成品，能回退就回退，不能就顯示有按鈕的錯誤畫面。
  // 永遠回 false，不丟錯；收尾本身出錯時至少把序號和紀錄收乾淨
  // via 是這一趟是怎麼來的（見 travel）：回退那一趟自己失敗時看 origin，自動回退帶著原本那一串的 chain
  async function failTravel({ dest, to, seq, attempt, failure, error, done, via }) {
    const { origin, chain, crystal, restore } = via;
    try {
      if (attempt) {
        // 已經正式進場（current 指著它）之後才出錯：拆掉的就是目前場景，current 不能還指著它
        if (current === attempt) current = null;
        // 掛載失敗時取消訊號帶原本的錯誤；撤權、送訊號、卸載的順序都在 retire 裡
        const original = attempt.instance === undefined || attempt.invalid;
        await retire(attempt, seq === travelSeq ? failure : 'superseded', original ? error : undefined);
        if (pending === attempt) pending = null;
        attempt.settle?.(); // 在等這次結果的請求可以往下走了
      }
      if (seq !== travelSeq) { done('superseded'); return false; } // 被更新的請求取代，不顯示錯誤
      if (phase !== 'running') {
        // 正在重新載入：清理照做（上面已經做了），但不回退、不交出操作權、不換掉畫面
        try { log.error(`[shell] ${failure === 'commit-failed' ? '提交' : '掛載'} ${dest.floor}F/${dest.scene} 失敗（這一頁正在重新載入）`, error); } catch { /* 記錄壞了也不能卡住 */ }
        done(failure, { reason: errorText(error) });
        return false;
      }
      // 記錄函式自己出錯（例如把轉不成字串的錯誤接成文字）不能擋住後面的回退和錯誤畫面
      try { log.error(`[shell] ${failure === 'commit-failed' ? '提交' : '掛載'} ${dest.floor}F/${dest.scene} 失敗`, error); } catch { /* 記錄壞了也不能卡住 */ }
      const reason = errorText(error);
      done(failure, { reason });
      if (crystal) {
        if (error?.uncertain || attempt?.paidCommitted) {
          showError(reason, [['重新讀取存檔', () => endPage(null)]]);
        } else {
          ui.toast('轉移失敗，沒有消耗結晶');
          await travel(crystal.from.floor, crystal.from.scene, { kind: 'fallback', restore: true, chain });
        }
        return false;
      }
      if (restore) {
        showError(reason, [['回到上一個場景', () => travel(dest.floor, dest.scene, { kind: 'fallback', restore: true })]]);
        return false;
      }
      // 不先畫會重試舊目的地的按鈕。這一頁已確認存檔不同，只能重新讀檔。
      if (failure === 'commit-failed' && save.bootConflict) {
        if (!disposed) showError(reason, [['重新載入', () => { if (!disposed) endPage(dest); }]]);
        return false;
      }
      const canGoBack = lastGood && (lastGood.floor !== dest.floor || lastGood.scene !== dest.scene);
      if (via.kind !== 'fallback' && !fellBack && canGoBack) {
        fellBack = true;
        ui.toast('載入失敗，回到上一個安全點');
        await travel(lastGood.floor, lastGood.scene, { kind: 'fallback', origin: { floor: dest.floor, scene: dest.scene, reason }, chain });
        return false;
      }
      // 連回退也失敗：說明兩件事都失敗，按鈕指向玩家原本要去的地方
      if (origin) {
        const what = failure === 'commit-failed' ? '提交' : '掛載';
        const actions = [
          ['重試', () => startTravel(origin.floor, origin.scene)],
          ['開原本的單層網址', leaveTo(origin.floor)],
        ];
        if (origin.floor !== dest.floor || origin.scene !== dest.scene) actions.push(['回到上一個場景', () => startTravel(dest.floor, dest.scene)]);
        showError(`載入失敗（${origin.floor}F/${origin.scene}）：${origin.reason}。回到上一個場景（${dest.floor}F/${dest.scene}）的${what}也失敗：${reason}`, actions);
        return false;
      }
      // 有些訊息自己就以「載入失敗」開頭，不再重複加
      const actions = [
        ['重試', () => startTravel(dest.floor, dest.scene)],
        ['開原本的單層網址', leaveTo(dest.floor)],
      ];
      // 自動回退過一次了，這次不再自動回退：把回到上一個安全點的選擇交給玩家（一般的換層，成功就清掉旗標）
      if (fellBack && canGoBack) actions.push(['回到上一個場景', () => startTravel(lastGood.floor, lastGood.scene)]);
      showError(/^(子頁)?載入失敗/.test(reason) ? reason : `載入失敗：${reason}`, actions);
      return false;
    } catch (unexpected) {
      try { log.error(`[shell] 換層 ${to} 的失敗收尾也出錯`, unexpected); } catch { /* 記錄壞了也不能卡住 */ }
      attempt?.settle?.();
      if (runningSeq === seq) runningSeq = 0;
      try { done(failure, { reason: errorText(error) }); } catch { /* 同上 */ }
      return false;
    }
  }

  // 換層順序（RFC-0011 §2.4）：核對 → 停輸入 → 舊場景收尾（beforeUnmount）→ 卸載並等清理 → 掛載（準備中）
  // → 提交安全點 → 成功才改網址並顯示。舊頁回報 view-only 時不提交，照常進場
  // 寫安全點是不能回頭的點：場景一開始寫，這次換層就不中止；這時來了通過檢查的新請求，新請求等它的結果，不拆它。
  // 寫成功才正式進場，寫失敗就不進場
  // 沒有進入重新載入時，好幾個通過檢查的請求同時在等，只有最後一個會接手嘗試：前面的被取代，以 false 結束，不會一個一個照順序做
  // 回傳值只代表這次要求的目的地有沒有進得去；回到上一個場景不算成功
  // 第三個參數是這一趟是怎麼來的：
  //   kind 'start'：外面的入口、選單、錯誤畫面上的按鈕、開頁（開新的一串）；
  //   kind 'scene'：已經正式進場的場景用 services.travel.request 要求的（也開新的一串，但成功了不恢復自動回退）；
  //   kind 'relay'：還沒正式進場的場景要求的轉交（接在帶它來的那一串後面，chain 是那一串的名單）；
  //   kind 'fallback'：主程式自動回退（接在失敗的那一串後面，origin 是原本要去、失敗了的地方；不記進 lastTravel，自己失敗了不再回退）
  // 對外的結果是另外建的一個 Promise：換層本體在原本回傳的同一個位置把結果交給它（out），微任務數和原本一樣，正常路徑的先後不變；
  // 這一頁停下來（halted）時，還沒結束的先放行成 false，不用等它自己的 load()、mount()、寫入回來（本體照舊走完，之後交出的結果不再算數）
  const unsettled = new Set();
  function travel(floorN, sceneId, options) {
    let resolveOut;
    let rejectOut;
    const result = new Promise((resolve, reject) => { resolveOut = resolve; rejectOut = reject; });
    const early = () => resolveOut(false);
    unsettled.add(early);
    const out = (value) => { unsettled.delete(early); resolveOut(value); return value; };
    // 預期外的錯誤在丟出的當下就轉成對外的拒絕（不經過 .catch，那會比主線晚一個微任務）
    travelRun(floorN, sceneId, options, out, (err) => { unsettled.delete(early); rejectOut(err); });
    return result;
  }

  // 本體整個包在 try 裡，不重新縮排（diff 才小）；參數的解構也在 try 裡：第三個參數給 null 照樣丟 TypeError
  async function travelRun(floorN, sceneId, options, out, fail) {
  try {
    const { kind = 'start', chain = null, origin = null, crystal = null, restore = false } = options === undefined ? {} : options;
    const report = kind !== 'fallback';
    // 換層一律晚一個微任務才開始：外面的程式在主程式叫它的當下同步叫換層，不會在主程式這一段呼叫的中間開始
    await null;
    // 這一頁正在離開：不排隊、不掛載、不寫入
    if (phase !== 'running') {
      if (report) record(travelSeq, { to: `${argText(floorN)}/${sceneId == null ? '' : argText(sceneId)}`, status: phase });
      return out(false);
    }
    const dest = resolveDestination(floorN, sceneId);
    if (!dest) {
      // 沒登錄只提示：不佔序號，進行中的換層照常完成
      ui.toast('這個目的地還沒登錄');
      if (report) record(travelSeq, { to: `${argText(floorN)}/${sceneId == null ? '' : argText(sceneId)}`, status: 'unknown-destination' });
      return out(false);
    }
    const to = `${dest.floor}/${dest.scene}`;
    if (crystal && (runningSeq !== 0 || current !== crystal.from || !crystalAllowed(current)
        || !FLOORS[dest.floor]?.scenes?.[dest.scene]?.crystal_town
        || (dest.floor === current.floor && dest.scene === current.scene))) return out(false);
    // 一串：從外面的入口或已經正式進場的場景要求換層開始；之後「還沒正式進場的掛載的轉交」和「自動回退」都接在同一串後面。
    // asked 是這一串要求過的目的地。轉交（relay）要去這裡面的目的地不受理：到這裡再問一次（services.travel.request 提出的時候問過一次）
    const asked = chain ?? new Set();
    if (kind === 'relay' && asked.has(to)) return out(false);
    asked.add(to);
    const via = { kind, origin, chain: asked, crystal, restore };
    const def = FLOORS[dest.floor];
    let shared;
    if (checkFloorEntry) {
      const check = checkFloorEntry(def, { available: availableServices });
      if (!check.ok) {
        // 和沒登錄一樣不佔序號
        log.error(`[shell] ${to} 描述檔檢查沒過：${check.detail}`);
        if (report) record(travelSeq, { to, status: check.code, reason: check.detail });
        showRejected(dest.floor, check.message);
        return out(false);
      }
      shared = check.shared;
      warnDescriptor(dest.floor, check);
    }
    const seq = ++travelSeq;
    latestTo = to;
    stopWaiting?.(); // 前一個請求如果還在等舊場景收尾，不用等了
    const overlapping = runningSeq !== 0;
    runningSeq = seq;
    const done = (status, extra) => {
      if (runningSeq === seq) runningSeq = 0;
      if (report) record(seq, { to, status, ...extra });
      return status === 'ok';
    };
    const sceneDef = def.scenes[dest.scene];
    const t0 = env.now();
    const ctx = { attempt: null };

    // 佔了序號之後，不管中間哪裡丟出預期外的錯誤，都走失敗收尾：有紀錄、序號歸零、能回退就回退
    let value;
    try {
      value = await enter();
    } catch (unexpected) {
      value = await failTravel({ dest, to, seq, attempt: ctx.attempt, failure: 'mount-failed', error: unexpected, done, via });
    } finally {
      ctx.attempt?.settle?.();
    }
    return out(value);

    async function enter() {
      input.setOwner('travel');
      ui.closeMenu?.(); // 選單開著時換層，不能蓋在新場景上
      if (pending) {
        const target = pending;
        if (startedCommit(target)) {
          // 前一個請求已經開始寫安全點：不中止它，等待期間先維持原本的畫面和背景鎖定，寫完接手時再一起清
          await Promise.race([target.settled, leavingSignal]);
          if (seq !== travelSeq) return done('superseded');
          if (phase !== 'running') return done(phase); // 等的時候按了「重新載入」或這一頁停下來：排隊的請求失效
          hintReplaced();
          ui.clearError();
        } else {
          hintReplaced();
          ui.clearError();
          // 還沒提交的請求：馬上中止並拆掉。不等它的掛載回傳，模組不理 signal 也不會卡住這裡
          retire(target, 'superseded');
          pending = null;
        }
      } else {
        hintReplaced();
        ui.clearError();
      }
      // 連按時不讓舊場景收尾，直接拆
      const leaving = !overlapping && typeof current?.instance?.beforeUnmount === 'function' ? current.instance : null;
      if (leaving) {
        hideSplash(); // 啟動畫面不透明，等收尾完再蓋，場景的淡出才看得到
        await farewell(leaving);
        if (seq !== travelSeq) return done('superseded');
        if (phase === 'halted') return done('halted');
      }
      const splashText = `前往 ${dest.floor}F ${sceneDef.title}…`; // 組一次：畫給玩家看的和載入太久的提示收掉時放回去的是同一份
      showSplash(splashText);
      await unmountCurrent('travel');
      await cleanup;
      if (seq !== travelSeq) return done('superseded'); // 已經有更新的請求
      if (phase === 'halted') return done('halted'); // 收拾超過期限，這一頁停下來了：不再掛新的場景

      const abort = new AbortController();
      const scope = createScope(`${dest.floor}F/${dest.scene}`, log);
      const saveGrant = save.forMount(dest, { closed: true }); // 正式進場之前不開放寫入
      scope.defer(() => saveGrant.revoke());
      // 一建好就登記：後面任何一步出錯，失敗收尾都找得到它、收得乾淨
      const attempt = { ...dest, instance: undefined, scope, abort, saveGrant, stage: 'preparing', almanac: null };
      if (crystal) attempt.crystalFrom = crystal.from;
      attempt.settled = new Promise((resolve) => { attempt.settle = resolve; });
      ctx.attempt = attempt;
      attempt.limit = { work: 0, timer: null, last: 0, spent: 0, reached: false, graced: false, justVisible: false }; // 收拾的期限：工作數、節拍、累計
      attempt.waiters = new Set(); // 在等這次掛載收拾結果的人，期限到了一起放行
      attempt.release = []; // 交給場景的解除函式清單，期限到了直接收回
      attempt.slowMount = null; // 載入太久的監看（見 watchSlowMount）
      attempt.splashText = splashText; // 現在的過場文字：場景在掛載期間自己設的最後一句，提示收掉時放回去
      mounts.add(attempt);
      const slot = env.createSlot();
      host.append(slot);
      let slotGone = false; // 掛載點的移除：scope 和直接收回共用，只做一次
      const removeSlot = () => { if (slotGone) return; slotGone = true; slot.remove(); };
      scope.defer(removeSlot);
      attempt.release.push(removeSlot);

      // 交給樓層的服務都綁在這一次掛載上：被取代、卸載或掛載失敗（signal 中止或 scope 關閉）之後就失效
      const live = () => !abort.signal.aborted && !scope.closed;
      const stale = new Set();
      const warnOnce = (key, text) => {
        if (stale.has(key)) return;
        stale.add(key);
        log.warn(`[shell] ${to} ${text}`);
      };
      // 解除函式交給這一次的 scope，樓層自己再呼叫也只會解除一次
      const own = (off) => {
        let done = false;
        // 直接收回用的那一份拿得到解除函式回傳的結果（才接得住被拒絕的 Promise）；交給 scope 和樓層的那一份不回傳，
        // scope 不會多等一個 Promise。兩份共用同一個 done，解除只做一次
        const run = () => { if (done) return undefined; done = true; return off(); };
        const once = () => {
          const out = run();
          // 解除函式回傳被拒絕的 Promise：在呼叫的當下接住、記一筆警告，不留下沒人接的拒絕；這一份仍然不回傳東西，scope 不會多等
          try {
            if (typeof out?.then === 'function') out.then(undefined, (err) => { try { log.warn('[shell] 解除函式回傳的 Promise 被拒絕', err); } catch { /* 記錄壞了也不能再丟錯 */ } });
          } catch (err) { log.warn('[shell] 解除函式的回傳值讀取出錯', err); }
        };
        scope.defer(once);
        attempt.release.push(run);
        return once;
      };
      const idle = () => {};
      // 轉移只接受已登錄的目的地；離場後這份介面失效。受理之後晚一點才真的換層，
      // 到的時候這一次掛載已經失效（掛載失敗、被取代、已卸載）就不換，免得把回到上一個場景的玩家又送走
      // 同一次掛載同時只受理一個：第一個算數，它結束之前再呼叫一律回 false。無效的呼叫（沒登錄、已失效、離開中）不算受理，不佔用
      let requested = false;
      const travelApi = {
        request: (f, s) => {
          const want = resolveDestination(f, s);
          if (!live() || phase !== 'running' || !want) return false; // 離開期間不受理，也不排計時器
          if (requested) return false;
          // 場景還沒正式進場時提出的要求算轉交：同一串已經要求過的目的地不受理，不佔上面那一格，場景照常掛載完成
          const early = current !== attempt;
          if (early && asked.has(`${want.floor}/${want.scene}`)) {
            warnOnce('travel.request:asked', '還沒正式進場就要求去這一串已經要求過的目的地，沒有受理');
            return false;
          }
          requested = true;
          deferRequest(async () => {
            try {
              if (!live()) { warnOnce('travel.request', 'travel.request 排好的換層到的時候這一次掛載已經失效，已忽略'); return; }
              if (phase !== 'running') return; // 按下「重新載入」之後才到的舊排程：不碰 lastTravel，也不前往別處
              await travel(f, s, early ? { kind: 'relay', chain: asked } : { kind: 'scene' });
            } finally {
              // 沒成功、場景還在（被擋下、被別的來源取代）：解除，之後可以再要求。成功的話這個場景已經卸載，不用處理
              if (live()) requested = false;
            }
          });
          return true;
        },
      };
      // 觸控介面有沒有建好（它要先下載共用模組，所以晚一步才有）：樓層用它決定版面，不要自己去查畫面上的元素。
      // 失效之後一律是 false、訂閱不做事；輸入服務沒有這一項（舊的或測試用的）也當成沒有
      const sceneTouchHud = {
        get present() { return live() && input.touchHud?.present === true; },
        onChange(fn) {
          if (!live() || typeof fn !== 'function' || typeof input.touchHud?.onChange !== 'function') return idle;
          const off = input.touchHud.onChange(fn);
          return typeof off === 'function' ? own(off) : idle;
        },
      };
      // 輸入只交出兩個綁定函式、唯讀的 owner 和觸控介面狀態；主程式自己用的（setOwner、escLog 等）不交出去
      const sceneInput = {
        bindCanvas(...args) {
          if (!live()) {
            warnOnce('bindCanvas', '離場之後才呼叫輸入服務的 bindCanvas，已忽略');
            return Object.assign(idle, { tick: idle });
          }
          const release = input.bindCanvas(...args);
          return Object.assign(own(release), { tick: (...a) => release.tick?.(...a) });
        },
        attachDocument(...args) {
          if (!live()) {
            warnOnce('attachDocument', '離場之後才呼叫輸入服務的 attachDocument，已忽略');
            return idle;
          }
          return own(input.attachDocument(...args));
        },
        get owner() { return input.owner; },
        touchHud: sceneTouchHud,
      };
      // 交給畫面更新服務的是包過的函式：出錯時先通知換層控制器，再照原樣丟出去，讓畫面更新服務照原本的方式處理。
      // 同一個函式登記幾次都用同一份包裝，和畫面更新服務原本「同一個函式只算一個」的做法一樣
      const wrapped = new Map();
      const watched = (fn) => {
        if (!wrapped.has(fn)) {
          wrapped.set(fn, (dt, t) => {
            try { return fn(dt, t); } catch (err) { frameFailed(attempt); throw err; }
          });
        }
        return wrapped.get(fn);
      };
      const sceneFrame = { onFrame: (fn) => (live() ? own(frame.onFrame(watched(fn))) : idle) };
      // 設定只能讀和訂閱，不能改
      const sceneSettings = {
        get: (key) => settings.get(key),
        onChange: (fn) => (live() ? own(settings.onChange(fn)) : idle),
      };
      // 選單開關的通知：和 frame.onFrame、settings.onChange 一樣綁在這一次掛載上。
      // 失效之後（取消訊號已發出或已卸載）不訂閱；解除函式用 own() 包成只生效一次、並交給 scope，
      // 樓層忘了解除也會在卸載時清掉；訂閱者出錯只記警告
      const onMenuChange = (fn) => {
        if (!live() || typeof fn !== 'function' || typeof ui.onMenuChange !== 'function') return idle;
        return own(ui.onMenuChange((e) => {
          try { fn(e); } catch (err) { log.warn('[shell] 選單開關的訂閱者出錯', err); }
        }));
      };
      let mounting = true; // mount() 還沒完成
      const sceneUi = {
        toast: (text) => { if (live()) ui.toast(text); },
        // 過場畫面只在掛載期間可以蓋：進場之後樓層沒有辦法把它收掉
        splash: (t) => {
          if (seq !== travelSeq || !live()) return;
          if (!mounting) { warnOnce('splash', '掛載完成之後才呼叫 ui.splash，已忽略'); return; }
          attempt.splashText = t;
          if (attempt.slowMount?.shown) return; // 載入太久的提示在畫面上：不蓋掉它，等它收掉再放回去
          if (ui.errorShown === true) return; // 別的有按鈕的畫面在畫面上（例如描述檔檢查沒過）：不蓋掉它；進場時一起收起
          showSplash(t);
        },
        get menuOpen() { return !!ui.menuOpen; },
        onMenuChange,
      };
      // 曆書服務：描述檔寫 false 就關掉；物件先檢查設定，檢查丟錯時不擋這一層，記警告當成沒有設定。
      // 主程式沒有這個服務時，樓層拿到關著的介面：讀得到、呼叫不出錯，什麼都不做
      let almanac = { enabled: false, now: () => null, subscribe: () => () => {}, on: () => () => {}, override: () => () => {}, forecast: () => [] };
      if (deps.almanac) {
        let config = {};
        if (def.almanac === false) config = false;
        else if (def.almanac !== undefined && def.almanac !== true) {
          try { config = deps.almanac.checkConfig(def.almanac, dest.floor); } catch (err) { log.warn(`[shell] ${dest.floor}F 曆書設定有問題，當成沒有設定：${errorText(err)}`); }
        }
        // 交給曆書的還是這一次掛載的 scope，只是登記清理（defer）多經過 own()，它的清理也進「直接收回」的清單
        // （只做一次，之後 scope 再叫沒有作用）。用繼承的寫法：closed、label、errors、close() 都是原本那一個，listen() 裡呼叫的 this.defer 也經過清單。
        // defer 回傳不做事的函式：原本 defer 回傳的是「取消登記」，own() 回傳的是「現在就解除」，意思不同，不能交出去
        almanac = deps.almanac.forMount({ floor: dest.floor, config, scope: Object.create(scope, { defer: { value: (fn) => { if (typeof fn === 'function') own(fn); return () => {}; } } }) });
      }
      attempt.almanac = almanac; // 開發分頁和 window.__shell 讀目前場景的這一份
      // 玩家名稱只讀：樓層讀得到最新的，寫了沒有作用（嚴格模式下會丟錯），不能影響下一個場景
      const sceneSession = Object.freeze(Object.defineProperties({}, Object.fromEntries(
        Object.keys(session ?? {}).map((key) => [key, { get: () => session[key], enumerable: true }]),
      )));
      const services = { input: sceneInput, frame: sceneFrame, ui: sceneUi, save: saveGrant.api, settings: sceneSettings, session: sceneSession, travel: travelApi, almanac };
      const context = { signal: abort.signal, scope, floor: dest.floor, scene: dest.scene, safePoint: sceneDef.safe_point, log, shared };
      pending = attempt;
      let failure = 'mount-failed';
      let error;
      try {
        watchSlowMount(attempt, dest, seq);
        const mod = await sceneDef.load();
        abort.signal.throwIfAborted();
        if (typeof mod?.mount !== 'function') throw new Error('這個場景的模組沒有 mount 函式');
        let instance;
        try { instance = await mod.mount(slot, services, context); } finally { mounting = false; closeSlowMount(attempt, true); }
        // 接手：只在這一刻讀樓層回傳的物件，每個屬性只讀一次，讀成主程式自己的一份普通物件。
        // 往後主程式只用這一份，不再碰樓層手上的原物件（它的屬性可以是 getter，每次讀到的可以不同或丟錯）
        const mine = {};
        let problem = null;
        if (typeof instance === 'function') {
          // 回傳函式仍然算掛載失敗；但它身上可能有 unmount，場景掛的東西要拿得掉：讀一次，讀到函式就記下來
          problem = `mount 要回傳有 unmount() 的物件，但這次回傳的是${typeName(instance)}`;
          const got = readProp(instance, 'unmount');
          if (!got.failed && typeof got.value === 'function') {
            mine.unmount = callOnce(got.value, instance, (err) => log.warn('[shell] 卸載出錯', err));
            attempt.instance = mine;
          }
        } else if (typeof instance !== 'object' || instance === null) {
          problem = `mount 要回傳有 unmount() 的物件，但這次回傳的是${typeName(instance)}`;
        } else {
          // 先讀 unmount，讀到就馬上記下來：之後不管哪一步失敗，都卸載得到它
          const got = readProp(instance, 'unmount');
          if (got.failed) problem = `mount 回傳的物件讀 unmount 時出錯：${errorText(got.error)}`;
          else if (typeof got.value !== 'function') problem = 'mount 回傳的物件少了 unmount 函式';
          else {
            mine.unmount = callOnce(got.value, instance, (err) => log.warn('[shell] 卸載出錯', err));
            attempt.instance = mine;
          }
        }
        if (isRetired(attempt)) {
          // 掛載途中已經被拆掉：晚回傳的場景仍要卸載，而且不能提交
          if (mine.unmount) await retire(attempt);
          throw new DOMException('superseded', 'AbortError');
        }
        if (problem) {
          // 不合格的回傳值當成掛載失敗：不提交、不進場。有 unmount 的交給失敗收尾，
          // 和其他失敗路徑一樣先撤權、送出取消訊號，再卸載一次
          attempt.invalid = true;
          throw new Error(problem);
        }
        const state = readProp(instance, 'status');
        if (state.failed) {
          attempt.invalid = true;
          throw new Error(`mount 回傳的物件讀 status 時出錯：${errorText(state.error)}`);
        }
        if (state.value !== undefined && state.value !== 'ready' && state.value !== 'view-only') {
          attempt.invalid = true;
          throw new Error(`mount 回傳的 status 只能是 ready、view-only 或不寫，這次是 ${errorText(state.value)}`);
        }
        // 選用的場景成員讀不到時，照常進場。
        for (const [name, kind] of OPTIONAL_MEMBERS) {
          const read = readProp(instance, name);
          if (read.failed) {
            try { log.warn(`[shell] ${to} 場景回傳的 ${name} 讀取出錯，當成沒有提供：${errorText(read.error)}`); } catch { /* 記錄壞了也不能卡住 */ }
          } else if (kind === 'function' && typeof read.value === 'function') mine[name] = bound(read.value, instance);
          else if (kind === 'string' && typeof read.value === 'string') mine[name] = read.value;
        }
        // 讀屬性的時候樓層可以做任何事，包括叫下一趟換層：已經被拆掉的不能提交（卸載在拆它的人手上，只會做一次）
        // 換層晚一個微任務才開始，所以先讓出一個微任務，讓讀屬性期間叫到的換層先佔到序號，下面才看得到自己被取代
        await null;
        if (isRetired(attempt) || seq !== travelSeq) throw new DOMException('superseded', 'AbortError');

        // 嵌入的舊頁還沒確認載入完成：照常進場，但安全點不前進
        const viewOnly = state.value === 'view-only';
        if (crystal && viewOnly) throw new Error('未能確認目的地已就緒');
        if (!viewOnly && !restore) {
          // 交易期間重整要由 S06 取續玩點，網址不可把玩家送回出發地。
          if (crystal) env.clearDestination?.();
          attempt.stage = 'committing'; // 從這裡開始不能回頭：新的請求等這次的結果，不拆它
          const stopWatching = watchSlowCommit(attempt, crystal ? null : dest, `前往 ${dest.floor}F ${sceneDef.title}…`);
          let committed;
          try {
            if (crystal) {
              committed = await save.commitCrystalTravel({ ...dest, safePoint: sceneDef.safe_point }, crystal.from, crystal);
            } else if (sceneDef.crystal_town) {
              committed = await save.commitTravel(dest.floor, dest.scene, sceneDef.safe_point, true);
            } else {
              committed = await save.commitTravel(dest.floor, dest.scene, sceneDef.safe_point);
            }
          } finally { stopWatching(); }
          if (!committed.ok) {
            if (seq !== travelSeq) throw new DOMException('superseded', 'AbortError'); // 沒寫進去，不算進過場
            failure = 'commit-failed';
            throw Object.assign(new Error(committed.reason), { uncertain: committed.uncertain === true });
          }
          if (crystal) attempt.paidCommitted = true;
          if (phase !== 'running') {
            // 決定重讀存檔後就保持原網址，包括舊頁在離開時才寫完的情況。
            if (phase !== 'leaving' || leavingTo) updateUrl(dest);
            await retire(attempt, phase);
            if (pending === attempt) pending = null;
            attempt.settle();
            // 這一頁已經離開：離開之後提出的新要求有自己的紀錄，這裡不再記一筆蓋過它，只放掉自己還持有的序號
            if (runningSeq === seq) runningSeq = 0;
            return false;
          }
        }
        // 寫成功之後新的請求正在等：這個場景正式成為目前場景，但操作、焦點和過場畫面留給接手的那個
        const handOver = seq !== travelSeq;

        pending = null;
        current = attempt;
        attempt.stage = 'entered';
        saveGrant.open(); // 正式進場：存檔請求從這裡開始才會寫入
        // 恢復自動回退：不是回退、有提交新安全點、而且是從主程式這邊要求的（選單、錯誤畫面的按鈕、開頁、測試入口）。
        // 場景自己用 services.travel.request 要求的不算：主程式分不出那是玩家走進門還是場景自己發的；只供檢視的不提交，也不算
        if (kind === 'start' && !viewOnly) fellBack = false;
        if (!viewOnly) lastGood = dest;
        // 場景已經是目前場景；網址或標題改不了只記下來，不拆場景
        updateUrl(dest);
        try { env.setTitle(`${def.title}｜${sceneDef.title}（主程式雛形）`); } catch (err) { log.warn('[shell] 更新標題出錯', err); }
        const ms = env.now() - t0;
        log.timings.push({ to, ms: Math.round(ms) });
        log.info(`[shell] 進入 ${dest.floor}F/${dest.scene}（${ms.toFixed(0)} ms）`);
        // 離頁後寫完的場景已在上方收掉。這裡只在沒有新請求接手時才交出操作。
        if (!handOver && phase === 'running') giveScene(attempt, { entering: true, viewOnly });
        const result = done('ok', viewOnly ? { viewOnly: true } : undefined);
        attempt.settle(); // 在等這次結果的請求可以接手了
        return result;
      } catch (err) {
        error = err;
        closeSlowMount(attempt, true); // load() 就丟錯、或不是 mount() 丟的錯：提示和計時器也收掉
      }
      return failTravel({ dest, to, seq, attempt, failure, error, done, via });
    }
  } catch (err) { fail(err); }
  }

  function crystalAllowed(scene = current) {
    if (!scene || !FLOORS[scene.floor]?.scenes?.[scene.scene]?.crystal_town) return false;
    try { return scene.instance?.crystalAllowed?.() === true; } catch { return false; }
  }

  return {
    travel,
    crystalAllowed,
    noteRejected,
    unmountCurrent,
    get current() { return current; },
    get lastGood() { return lastGood; },
    get lastTravel() { return lastTravel; },
    get lastUnmount() { return lastUnmount; },
    // 主程式關閉時呼叫：還沒觸發的計時器清掉
    dispose() {
      disposed = true; // 之後不再排載入太久的計時器、不再畫提示；已經在畫面上的按鈕，會開新一趟換層的不做事，只離開這一頁的照常
      for (const watch of slowWatches) { if (watch.timer !== null) { clearTimer(watch.timer); watch.timer = null; } }
      slowWatches.clear();
      for (const target of [...clocks]) stopClock(target);
      if (typeof offVisible === 'function') offVisible();
    },
  };
}

// 主程式對外的幾個入口：開選單、除錯用的換層和讀狀態。
// 不碰網頁的全域物件，需要的東西由參數傳入，才測得到。
// buildMenuState 組出選單要的內容；log 要有 error 和 warn
export function createShellEntries({ controller, input, ui, buildMenuState, log }) {
  // 把焦點交給目前的場景；場景的 focus() 丟錯時由呼叫的人接住
  const focusScene = () => controller.current?.instance?.focus?.();

  // 先組好選單要的內容，再把操作權交給選單，最後才開。
  // 任何一步丟錯：記錯誤，操作權和焦點還給場景，玩家可以再按一次，不會卡在選單的操作權上
  function openMenu() {
    if (input.owner !== 'scene') return;
    let state;
    // 用滑鼠點選單鈕時，焦點已經移到按鈕上：任何一步失敗，焦點都要還給場景，不然之後的按鍵場景收不到
    const giveFocusBack = () => {
      try { focusScene(); } catch (inner) { log.warn('[shell] 交出焦點出錯', inner); }
    };
    // 玩家按了選單卻什麼都沒發生，要讓他知道可以再試；提示自己出錯也不能讓 openMenu 丟錯
    const tell = () => {
      try { ui.toast(MENU_FAILED_TEXT); } catch (inner) { log.warn('[shell] 顯示選單開不了的提示出錯', inner); }
    };
    try {
      state = buildMenuState();
    } catch (err) {
      log.error('[shell] 組選單的內容出錯，選單沒有開', err);
      giveFocusBack(); // 操作權還沒交出去，不用動
      tell();
      return;
    }
    try {
      input.setOwner('menu');
      ui.openMenu(state);
    } catch (err) {
      log.error('[shell] 開選單出錯，操作權還給場景', err);
      try { ui.closeMenu?.(); } catch { /* 選單沒開成，關不掉也不影響交還 */ }
      try { input.setOwner('scene', 'menu-failed'); } catch (inner) { log.error('[shell] 交還操作權出錯', inner); }
      giveFocusBack();
      tell();
    }
  }

  return {
    openMenu,
    focusScene,
    // 除錯入口只轉交樓層和場景兩個參數，多傳的忽略（換層的選項不開放給外面）
    travel: (floor, scene) => controller.travel(floor, scene),
    debug() {
      try { return controller.current?.instance?.debug?.() ?? null; } catch (err) { log.warn('[shell] 讀場景的除錯資料出錯', err); return null; }
    },
  };
}
