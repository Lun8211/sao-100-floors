// AI-assisted. The floor's only door to the shared Aincrad save (docs/shared/aincrad-save, S06).
// Both entries (world and boss arena) open it here. ?dev=1 keeps its own copy in this tab and never writes the real one.
import { openSave, localStorageAdapter } from '../../shared/aincrad-save/save.js';

export const FLOOR = 15;
/** The claim that stands for this floor's starting money, when the arena handed it out. */
export const START_CLAIM = 'start.money';
const DEV_KEY = 'floor-015:dev:save';
export const devMode = new URLSearchParams(globalThis.location?.search).get('dev') === '1';

let save = null; // the open session
let doc = null; // last content read or written, for the synchronous readers
let status = 'closed';
let tail = Promise.resolve();
let waiting = null; // a world snapshot that has not started writing yet
let frozen = false; // the whole save was swapped (here or in another tab): what this page holds is old and must not be written

/** Opens the save and reads it once. When another tab starts over or imports a save, this page stops writing and reloads. `onNotice({zh, en}, status)` is called when progress cannot be kept or read. */
export async function openProgress({ onNotice, waitMs = 5000, trialFrom = {}, reload = () => location.reload(), ...options } = {}) {
  const tell = (notice, why) => { try { onNotice?.(notice, why); } catch { /* the notice must not stop the game */ } };
  if (save) return { status, doc };
  if (devMode && !options.adapter) {
    // Start a trial from the real progress, read only.
    try {
      if (!sessionStorage.getItem(DEV_KEY)) {
        const real = openSave({ floor: FLOOR, readOnly: true, channel: null, ...trialFrom });
        const first = await within(real.load(), waitMs);
        if (first?.status === 'ok') sessionStorage.setItem(DEV_KEY, JSON.stringify(first.doc));
      }
    } catch { /* no copy: the trial starts fresh */ }
    options = { adapter: localStorageAdapter(sessionStorage, DEV_KEY), legacy: null, mirror: false, channel: null, ...options };
  }
  const onReplaced = ({ notice }) => { frozen = true; tell(notice, 'replaced'); reload(); };
  save = openSave({ floor: FLOOR, dev: false, onReplaced, onStorageIssue: ({ notice }) => tell(notice, 'storage'), ...options });
  const first = await within(save.load(), waitMs);
  // 'slow' and 'legacy-unreadable' may still hide real progress, so nothing is written this time.
  status = !first ? 'slow' : first.reason === 'legacy-unreadable' ? first.reason : first.status;
  doc = first?.doc ?? null;
  if (!first) tell(SLOW, 'slow');
  else if (status === 'unusable' || status === 'readonly') tell(status === 'readonly' ? NEWER : BROKEN, status);
  else if (status === 'legacy-unreadable') tell(first.notice, status);
  return { status, doc };
}

const SLOW = { zh: '存檔讀取太久，這次先用新的進度遊玩，不會寫入原存檔。', en: 'The save took too long to open. Playing with fresh progress; the saved one is left alone.' };
const BROKEN = { zh: '存檔內容無法讀取，已保留原檔。可在「設定」匯出、匯入或重新開始。', en: 'The save could not be read and was left as it is. Export, import or start over in Settings.' };
const NEWER = { zh: '存檔來自較新的版本，這次只能讀取，不會寫入。', en: 'The save comes from a newer version, so it is read only for now.' };

function within(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((done) => { timer = setTimeout(done, ms, null); })]).finally(() => clearTimeout(timer));
}

/** The whole save as last seen by this page, or null. Treat it as read only. */
export const readProgress = () => doc;
export const progressStatus = () => status;

/** Runs `fn(writer)` in one transaction on the newest save. Resolves to the module's result; never rejects. */
export function patchProgress(fn) {
  const run = tail.then(async () => {
    if (frozen) return { ok: false, status: 'rejected', reason: 'replaced' };
    // Content we could not read is never written over.
    if (!save || (status !== 'ok' && status !== 'empty' && status !== 'unavailable')) return { ok: false, status };
    const result = await save.patch(fn);
    if (result.ok) { doc = result.doc; status = 'ok'; }
    return result;
  }).catch((error) => ({ ok: false, status: 'rejected', reason: String(error?.message ?? error) }));
  tail = run;
  return run;
}

/** Like patchProgress, but calls made while one is still waiting share its turn: only the newest `fn` runs. */
export function patchLatest(fn, done) {
  if (waiting) { waiting.fn = fn; waiting.done = done; return waiting.run; }
  const turn = waiting = { fn, done, run: null };
  turn.run = patchProgress((w) => { waiting = null; return turn.fn(w); }).then((r) => {
    if (waiting === turn) waiting = null;
    if (r.ok) turn.done?.(r);
    return r;
  });
  return turn.run;
}

/** No floor has paid this player yet, so a floor may hand out its starting money. A placeholder character alone does not prove that. */
export const unpaid = (d) => d.save_meta?.placeholder_player === true && !d.player.col && !d.player.exp;

/** Resolves once everything asked for so far is written, or after `ms`. Await it before leaving the page. */
export const progressSettled = (ms = 1500) => within(tail, ms);

export const exportProgress = () => (save ? save.exportFile() : Promise.resolve({ ok: false, reason: 'closed' }));
/** Both replace the whole save (the old one goes to the module's quarantine): ask the player first, and reload the page after success. */
export const importProgress = (file) => swap(() => save.importFile(file, { confirmed: true }));
export const restartProgress = () => swap(() => save.replace(null, { confirmed: true }));
/** Nothing may be written from the start of a swap until the reload, or leaving the page would put the old progress back. */
async function swap(run) {
  if (!save) return { ok: false, reason: 'closed' };
  await tail;
  const was = frozen;
  frozen = true;
  let done = false;
  try {
    // Kept in memory only, the new save would be gone after the reload: say so and leave this page's progress alone
    if (!(await save.storageStatus()).persistent) return { ok: false, status: 'unavailable', reason: 'memory' };
    const r = await run();
    done = !!r?.ok && r.persistent !== false;
    return r?.ok && !done ? { ...r, ok: false, reason: 'memory' } : r;
  } finally { if (!done) frozen = was; }
}

export function floorQuery(lang) {
  const params = new URLSearchParams();
  if (lang === 'en') params.set('lang', 'en');
  if (devMode) params.set('dev', '1');
  return params.size ? '?' + params : '';
}
