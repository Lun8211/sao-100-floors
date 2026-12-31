// Shared preheat panel + warmup queue (S53).
//
// A floor supplies zone labels and warmup tasks (shader compile,
// texture upload, zone build); this module owns scheduling and the
// panel only. It does not download files (that is steady-load, S51),
// does not touch saves, and does not depend on three.js.
//
// Panel rules: zone cells light up as they become ready; the
// progress denominator is the current want set (zones near the
// player), not every zone, so standing still never reads as stuck.
// The panel never blocks play (pointer-events none except the skip
// button), fades after the first batch settles, and never returns —
// later warmups run silently. A task that exhausts its retries is
// counted as failed (and reported via onError) instead of leaving
// the panel stuck forever.
//
// Queue rules: priority order (lower first) among tasks that are
// ready to run, concurrency capped so a zone crossing cannot fire
// everything at once, failed tasks back off exponentially instead
// of retrying every tick without blocking ready lower-priority
// tasks, duplicate ids are refused while queued, running, or
// already ready. markReady removes a queued task with the same id;
// destroy cancels the single pending retry timer.

export const PREHEAT_DEFAULTS = Object.freeze({
  maxConcurrent: 2,
  maxAttempts: 4,
  fadeDelayMs: 1500,
  title: '地圖預熱中',
});

export function createPreheat({
  zones = [],
  title = PREHEAT_DEFAULTS.title,
  maxConcurrent = PREHEAT_DEFAULTS.maxConcurrent,
  maxAttempts = PREHEAT_DEFAULTS.maxAttempts,
  fadeDelayMs = PREHEAT_DEFAULTS.fadeDelayMs,
  onError = null,
  doc = typeof document !== 'undefined' ? document : null,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  // Guards: a non-positive or non-finite cap would stall the queue
  // forever (panel never settles); fall back to the defaults.
  if (!Number.isFinite(maxConcurrent) || maxConcurrent < 1) {
    maxConcurrent = PREHEAT_DEFAULTS.maxConcurrent;
  }
  maxConcurrent = Math.floor(maxConcurrent);
  if (!Number.isFinite(maxAttempts) || maxAttempts < 1) {
    maxAttempts = PREHEAT_DEFAULTS.maxAttempts;
  }
  maxAttempts = Math.floor(maxAttempts);
  const seen = new Set();
  const zoneList = zones.filter((z) => z && z.id && !seen.has(z.id) && seen.add(z.id));
  const ready = new Set();
  const failed = new Set();
  const loading = new Set();
  let want = new Set(zoneList.map((z) => z.id));
  const queue = []; // {id, run, priority, attempts, nextAt}
  let running = 0;
  let done = false; // first batch settled or skipped: panel never returns
  let destroyed = false;
  let hideTimer = null;
  let retryTimer = null;
  let overlay = null;
  let styleEl = null;
  const reducedMotion = !!doc?.defaultView?.matchMedia?.(
    '(prefers-reduced-motion: reduce)').matches;

  function finish() {
    if (done) return;
    done = true;
    if (hideTimer !== null) clearTimer(hideTimer);
    hideTimer = null;
    overlay?.classList.add('done');
  }

  function clearRetry() {
    if (retryTimer !== null) clearTimer(retryTimer);
    retryTimer = null;
  }

  // One retry timer only, always aimed at the earliest queued
  // nextAt; rescheduling replaces the previous timer.
  function scheduleRetry() {
    clearRetry();
    if (destroyed || !queue.length || running >= maxConcurrent) return;
    const delay = Math.min(...queue.map((t) => t.nextAt)) - now();
    if (delay > 0) {
      retryTimer = setTimer(() => { retryTimer = null; pump(); }, delay);
    }
  }

  function buildOverlay() {
    if (!doc || overlay || destroyed) return;
    styleEl = doc.createElement('style');
    styleEl.textContent = `
#sao-preheat{position:fixed;right:16px;bottom:16px;width:min(300px,80vw);
 padding:12px;background:rgba(12,13,16,.86);color:#e8e2d4;
 font:13px system-ui,sans-serif;border:1px solid #4a4a52;border-radius:10px;
 z-index:40;pointer-events:none;transition:opacity .6s,visibility 0s .6s}
#sao-preheat.done{opacity:0;visibility:hidden}
#sao-preheat.done #sao-preheat-skip{pointer-events:none}
#sao-preheat .title{font-weight:700;letter-spacing:.06em;margin-bottom:8px}
#sao-preheat-zones{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:8px}
#sao-preheat-zones .zone{min-height:34px;font-size:12px;border:1px solid #4a4a52;
 border-radius:6px;display:flex;align-items:center;justify-content:center;
 color:#8b8b93;background:#17181d;transition:all .5s;text-align:center;padding:2px}
#sao-preheat-zones .zone.loading{border-color:#c9a86a;color:#c9a86a}
#sao-preheat-zones .zone.on{border-color:#c9a86a;color:#14151a;background:#c9a86a}
#sao-preheat-zones .zone.failed{border-color:#8a4a4a;color:#c98a8a}
#sao-preheat-barwrap{height:6px;background:#26272e;border-radius:3px;overflow:hidden;margin-bottom:6px}
#sao-preheat-bar{height:100%;width:0;background:#c9a86a;transition:width .4s}
#sao-preheat-skip{pointer-events:auto;float:right;background:none;
 border:1px solid #e8e2d4;border-radius:6px;color:#e8e2d4;
 font:12px system-ui,sans-serif;padding:4px 10px;cursor:pointer}
@media (prefers-reduced-motion:reduce){
 #sao-preheat,#sao-preheat-zones .zone,#sao-preheat-bar{transition:none}}`;
    doc.head.appendChild(styleEl);
    overlay = doc.createElement('div');
    overlay.id = 'sao-preheat';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    const head = doc.createElement('div');
    head.className = 'title';
    head.textContent = title;
    const skip = doc.createElement('button');
    skip.id = 'sao-preheat-skip';
    skip.type = 'button';
    skip.textContent = '跳過';
    skip.onclick = () => finish();
    head.appendChild(skip);
    const grid = doc.createElement('div');
    grid.id = 'sao-preheat-zones';
    for (const z of zoneList) {
      const cell = doc.createElement('div');
      cell.className = 'zone';
      cell.dataset.zone = z.id;
      cell.textContent = z.label ?? z.id;
      grid.appendChild(cell);
    }
    const barWrap = doc.createElement('div');
    barWrap.id = 'sao-preheat-barwrap';
    const bar = doc.createElement('div');
    bar.id = 'sao-preheat-bar';
    barWrap.appendChild(bar);
    const ptext = doc.createElement('div');
    ptext.id = 'sao-preheat-ptext';
    ptext.textContent = '準備中…';
    overlay.append(head, grid, barWrap, ptext);
    doc.body.appendChild(overlay);
  }

  function counts() {
    const total = want.size;
    let doneCount = 0;
    let failedCount = 0;
    for (const id of want) {
      if (ready.has(id)) doneCount++;
      else if (failed.has(id)) failedCount++;
    }
    return { done: doneCount, failed: failedCount, total };
  }

  // Fade follows the current want set only. Warmups for zones the
  // player has left keep running in the background (never cancelled
  // here) and must not hold the panel open once the current want
  // set has settled; unrelated completions also must not push the
  // fade deadline back, so an armed timer is left alone.
  function updateFadeByCurrentWant() {
    const { done: doneCount, failed: failedCount, total } = counts();
    const settled = total > 0 && doneCount + failedCount === total;
    if (!settled) {
      if (hideTimer !== null) clearTimer(hideTimer);
      hideTimer = null;
    } else if (hideTimer === null) {
      hideTimer = setTimer(finish, reducedMotion ? 0 : fadeDelayMs);
    }
  }

  function update() {
    if (done || destroyed) return;
    const { done: doneCount, failed: failedCount, total } = counts();
    if (overlay) {
      for (const el of overlay.querySelectorAll('.zone')) {
        const id = el.dataset.zone;
        el.className = 'zone' +
          (ready.has(id) ? ' on'
            : failed.has(id) ? ' failed'
            : loading.has(id) ? ' loading' : '');
      }
      overlay.querySelector('#sao-preheat-bar').style.width =
        (total ? ((doneCount + failedCount) / total) * 100 : 0) + '%';
      overlay.querySelector('#sao-preheat-ptext').textContent =
        `已預熱 ${doneCount}/${total} 區` +
        (failedCount ? `（${failedCount} 區失敗）` : '');
    }
    updateFadeByCurrentWant();
  }

  function pump() {
    if (destroyed) return;
    clearRetry();
    queue.sort((a, b) => a.priority - b.priority || a.nextAt - b.nextAt);
    while (running < maxConcurrent && queue.length) {
      // Highest priority among ready tasks; a task still backing
      // off must not block ready lower-priority tasks behind it.
      const idx = queue.findIndex((t) => t.nextAt <= now());
      if (idx === -1) break;
      const [task] = queue.splice(idx, 1);
      running++;
      loading.add(task.id);
      update();
      Promise.resolve()
        .then(task.run)
        .then(() => {
          if (destroyed) return;
          ready.add(task.id);
          failed.delete(task.id);
        })
        .catch((err) => {
          // Cancelled via destroy/markReady while running: do not
          // requeue, do not report, do not resurrect timers.
          if (destroyed || ready.has(task.id)) return;
          task.attempts++;
          if (task.attempts < maxAttempts) {
            task.nextAt = now() + Math.min(8000, 500 * 2 ** task.attempts);
            queue.push(task);
          } else {
            failed.add(task.id);
            onError?.(task.id, err);
          }
        })
        .finally(() => {
          running--;
          loading.delete(task.id);
          pump();
          update();
        });
    }
    scheduleRetry();
  }

  return {
    start() { buildOverlay(); update(); },
    // want = zones near the player now; denominator follows it.
    setWant(ids) {
      // Unknown ids (typos, stale zone lists) must not inflate the
      // progress denominator and block the fade forever. Ids known
      // via zones, the queue, or prior completion stay valid, so
      // dynamic enqueue-without-zones use still works.
      const known = new Set([
        ...zoneList.map((z) => z.id), ...ready, ...failed, ...loading,
        ...queue.map((t) => t.id),
      ]);
      want = new Set([...ids].filter((id) => known.has(id)));
      update();
    },
    enqueue(id, run, priority = 0) {
      if (!id || typeof run !== 'function') return false;
      if (destroyed || ready.has(id) || loading.has(id) ||
          queue.some((t) => t.id === id)) return false;
      failed.delete(id);
      queue.push({ id, run, priority, attempts: 0, nextAt: 0 });
      pump();
      update();
      return true;
    },
    markReady(id) {
      ready.add(id);
      failed.delete(id);
      loading.delete(id);
      // A queued (or backing-off) task with this id must not run.
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i].id === id) queue.splice(i, 1);
      }
      pump(); // re-aim the single retry timer at what remains
      update();
    },
    skip: finish,
    destroy() {
      destroyed = true;
      clearRetry();
      queue.length = 0;
      if (hideTimer !== null) clearTimer(hideTimer);
      hideTimer = null;
      overlay?.remove();
      styleEl?.remove();
      overlay = null;
      styleEl = null;
    },
    get done() { return done; },
    get progress() { return counts(); },
  };
}
