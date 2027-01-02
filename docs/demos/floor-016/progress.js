// 第 16 層的本層進度，以及把通關寫進共用存檔。不碰畫面，Node 測試見 progress.test.mjs。ai_assisted: true，human_reviewed: false。
export const start = () => ({ step: 0, croc: 0, frog: 0, gates: [], salve: 0, cleared: false });
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const usable = d => isObj(d) && (d.step === undefined || (Number.isInteger(d.step) && d.step >= 0 && d.step <= 6)) && (d.gates === undefined || Array.isArray(d.gates));

/** 「沒有存檔」和「讀不出來」分開：後者 blocked = true，玩家確認重來（restart）之前都不寫入，原資料留著。 */
export function openRun(key, { dev = false, store } = {}) {
  const run = {
    data: start(), blocked: false, failed: false,
    save() {
      if (dev) return true;
      if (run.blocked) return false;
      try { (store ?? globalThis.localStorage).setItem(key, JSON.stringify(run.data)); run.failed = false; } catch { run.failed = true; }
      return !run.failed;
    },
    restart() { run.blocked = false; },
  };
  if (dev) return run;
  try {
    const raw = (store ?? globalThis.localStorage).getItem(key);
    if (raw !== null) { const d = JSON.parse(raw); if (usable(d)) Object.assign(run.data, d); else run.blocked = true; }
  } catch { run.blocked = true; }
  return run;
}

const idOf = doc => doc?.save_meta?.save_id ?? '';
/**
 * 把 run.data.pendingClear 寫進共用存檔，確定存到裝置裡（ok 且 persistent）才清掉標記。
 * fresh：剛擊破。先記下當時是哪一份共用存檔，之後補寫時比對；換過或當時讀不到，就由 confirm 問玩家。
 */
export async function syncClear(store, run, la, { fresh = false, confirm = async () => false } = {}) {
  const mark = run.data.pendingClear; if (!mark) return 'none';
  const st = await store.load(); if (st.status !== 'ok' && st.status !== 'empty') return st.status;
  if (st.persistent === false) return 'not-persistent';
  if (fresh) { mark.save = idOf(st.doc); run.save(); } else if (mark.save !== idOf(st.doc) && !await confirm()) return 'declined';
  const r = await store.patch(w => {
    if (fresh) w.enterFloor(); // 補寫時不動玩家目前的位置
    w.setFlag('flag_f016_labyrinth_sluice_open', true); w.setFlag('flag_f016_water_ledger_to_f017', true); w.clearBoss();
    // 登記過就不再發：玩家把王牙用掉後重試也不會多一顆
    if (w.addLastAttackBonus(la.id) && !w.count(la.id)) w.addItem(la.id, 1, { category: 'material', name_zh: la.zh, name_en: la.en });
  });
  if (!r.ok) return r.reason ?? r.status; if (!r.persistent) return 'not-persistent';
  delete run.data.pendingClear; run.save(); return 'done';
}
