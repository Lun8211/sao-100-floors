// 本層存檔 ↔ #386 共用存檔（aincrad-save）的轉接層。由 store.js 經 save-adapter.js 開啟。
// 介面與 save.js 相同（saveKey / format / version / problem / openSave），呼叫端改 import 即可切換。
//
// 開關：useSharedSave(true) 且 connectSharedSave(共用模組的 openSave) 之後，openSave() 才走共用存檔；
// 任一條件不成立，或共用存檔讀不到、毀損、來自較新版本，都退回本層存檔（save.js），info().backend 說明走哪一邊。
//
// 本層原有資料仍放在 floor024_world.kv。野怪獎勵與共用物品的投影另透過同筆交易更新。
// 寫入走 session.patch，由共用模組的 checkInvariants 再把關一次。
//
// 已知問題的防護（參考實作 save.js 的 pick()）：
// - 舊鍵 sao_save_state 被當成「另一份完整副本」，若時間戳較新就整份蓋過 IndexedDB，連帶把較新的 key_items 蓋回舊的。
//   這裡預設 legacy:null 開啟 session，不讓舊快照參與挑選；呼叫端硬要傳 legacy 時 info().warning 會記下。
// - 開啟時若讀到的 key_items 比上次見到的少（另一分頁或舊快照造成），本次只讀並記 warning，不再寫入。
// - 獎勵寫入途中本機又改了同一筆（經驗、背包）時，兩邊的增減都要算：patchShared 完成時合併進 data，
//   排隊中的寫入輪到時才取 data 的現值，不帶著排隊當下的舊內容回去蓋掉獎勵。
// - 共用寫入是非同步的：setItem 先改記憶體、再排隊寫入；失敗不丟例外（無法同步丟），記在 info().error，flush() 可等結果。
import * as local from './save.js';
import { settleText } from './save-merge.js';

export const { saveKey, format, version, problem } = local;
const prefix = 'floor-024';

let enabled = false, sharedOpen = null;
// 開關。回傳目前狀態。
export function useSharedSave(on = true) { enabled = !!on; return enabled; }
export const sharedSaveOn = () => enabled && typeof sharedOpen === 'function';
// 接上共用模組的 openSave（或 null 拔掉）。
export function connectSharedSave(open) { sharedOpen = typeof open === 'function' ? open : null; }

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const kvOf = doc => {
  const kv = doc?.floor024_world?.kv;
  if (!plain(kv)) return {};
  return Object.fromEntries(Object.entries(kv).filter(([k, v]) => k.startsWith(prefix) && k !== saveKey && typeof v === 'string'));
};
const keyCount = doc => Array.isArray(doc?.key_items) ? doc.key_items.length : 0;
const bagKey = 'floor-024:bag';
const bagRows = (text) => {
  try { return JSON.parse(text ?? '{}').items ?? []; } catch { return []; }
};
const count = (rows, item) => rows.find(row => row.id === item)?.count ?? 0;

// A floor reward that was mirrored into the old bag is only one item.
// Keep changes to that portion in the same transaction as the old bag write.
function applyFieldBag(w, world, kv, before, after) {
  const fieldBag = { ...world.fieldBag };
  const latest = new Map(bagRows(world.kv?.[bagKey]).map(row => [row.id, { ...row }]));
  const old = bagRows(before), next = bagRows(after);
  for (const localId of new Set([...old, ...next].map(row => row.id))) {
    const change = count(next, localId) - count(old, localId);
    if (!change) continue;
    const row = latest.get(localId) ?? { ...next.find(item => item.id === localId), count: 0 };
    const total = row.count + change;
    if (total < 0 || total > 99) throw Error('背包內容已改變');
    const tracked = fieldBag[localId];
    if (tracked && change < 0) {
      const use = Math.min(tracked.qty, -change);
      if (use && !w.removeItem(tracked.itemId, use)) throw Error('全塔背包的材料不足');
      if (tracked.qty === use) delete fieldBag[localId];
      else fieldBag[localId] = { ...tracked, qty: tracked.qty - use };
    }
    if (total) latest.set(localId, { ...row, count: total });
    else latest.delete(localId);
  }
  kv[bagKey] = JSON.stringify({ version: 1, items: [...latest.values()] });
  return fieldBag;
}

// 參數同 save.js，多出：shared（直接給共用 openSave，優先於 connectSharedSave）、adapter / legacy（傳給共用 session）。
export async function openSave({floor = 24, storage, now = () => new Date(), shared, adapter, legacy = null, seen = null} = {}) {
  if (floor !== 24) throw new Error('這是第 24 層的存檔');
  const open = shared ?? (enabled ? sharedOpen : null);
  const fallback = async why => {
    const save = await local.openSave({floor, ...(storage ? {storage} : {}), now});
    const info = save.info;
    return {...save, info:() => ({...info(), backend:'local', fallback:why}), flush:async () => true};
  };
  if (typeof open !== 'function') return fallback(enabled ? '共用存檔未接上' : '');

  let session, loaded, replaced = false;
  try {
    session = open({floor:24, adapter, legacy, channel:null, storage:null, dev:false, onReplaced: () => { replaced = true; }});
    loaded = await session.load();
  } catch (e) { return fallback('共用存檔無法開啟：'+(e?.message || e)); }
  if (loaded.status === 'memory' ||
      (loaded.status === 'unavailable' && loaded.backend === 'memory' && loaded.reason === 'storage')) {
    return fallback('IndexedDB 無法使用');
  }
  if (loaded.status === 'unusable') return fallback('共用存檔毀損');

  let doc = loaded.doc, data = kvOf(doc), savedAt = doc?.saved_at_iso ?? null, error = '', moved = 0;
  let warning = legacy ? '共用 session 帶了 legacy，舊快照可能蓋過較新的 key_items' : '';
  let readOnly = loaded.status === 'readonly';
  if (readOnly) warning = '共用存檔來自較新的版本，本次只讀';
  if (seen && Number.isInteger(seen.keyItems) && keyCount(loaded.doc) < seen.keyItems) {
    readOnly = true; warning = '共用存檔的關鍵物品比上次少，疑被舊快照覆蓋，本次只讀';
  }

  let queue = Promise.resolve(true), whole = 0;
  const push = key => {
    if (readOnly || replaced) throw new Error(warning || '共用存檔只讀');
    if (key === undefined) whole++;
    queue = queue.then(async () => {
      try {
        const snap = {...data}, before = kvOf(doc)[key];
        const r = await session.patch(w => {
          const world = w.world() ?? {};
          const kv = key === undefined ? snap : { ...world.kv };
          if (key !== undefined) {
            if (Object.hasOwn(snap, key)) kv[key] = snap[key];
            else delete kv[key];
          }
          const fieldBag = key === bagKey && world.fieldBag
            ? applyFieldBag(w, world, kv, before, snap[key]) : world.fieldBag;
          w.setWorld({ ...world, kv, ...(fieldBag ? { fieldBag } : {}) });
        });
        if (!r?.ok) { error = '共用存檔拒絕寫入：'+(r?.status || '')+(r?.reason ? '/'+r.reason : ''); return false; }
        doc = r.doc;
        savedAt = doc?.saved_at_iso ?? now().toISOString(); error = '';
        return true;
      } catch (e) { error = String(e?.message || e); return false; }
      finally { if (key === undefined) whole--; }
    });
    return queue;
  };

  // 第一次開啟、共用裡還沒有本層資料：把本層存檔的內容搬進來一次（本層存檔保留不刪，可退回）。
  if (!readOnly && !Object.keys(data).length && !loaded.doc?.floor024_world?.migrated) {
    try {
      const old = JSON.parse((await local.openSave({floor, ...(storage ? {storage} : {}), now})).exportText()).data;
      data = {...old}; moved = Object.keys(old).length;
      const snap = {...data};
      const r = await session.patch(w => {
        const world = w.world() ?? {};
        if (!world.migrated && !Object.keys(world.kv ?? {}).length) w.setWorld({ ...world, kv: snap, migrated: true });
      });
      if (!r?.ok) { readOnly = r?.status === 'readonly'; error = '搬入共用存檔失敗'; moved = 0; }
      else { doc = r.doc; data = kvOf(doc); savedAt = doc?.saved_at_iso ?? savedAt; }
    } catch (e) { error = '搬入共用存檔失敗：'+(e?.message || e); moved = 0; }
  }

  const receipts = doc?.floor024_world?.fieldBag;
  const missing = (item) => doc.inventory.items.reduce((n, row) => n + (row.item_id === item.itemId ? row.qty : 0), 0) < item.qty;
  if (!readOnly && Object.values(receipts ?? {}).some(missing)) {
    const r = await session.patch(w => {
      const world = w.world();
      const fieldBag = { ...world.fieldBag };
      const items = bagRows(world.kv?.[bagKey]);
      for (const [key, item] of Object.entries(fieldBag)) {
        const available = Math.min(item.qty, w.count(item.itemId));
        const row = items.find(entry => entry.id === key);
        if (row) row.count = Math.max(0, row.count - (item.qty - available));
        if (available) fieldBag[key] = { ...item, qty: available };
        else delete fieldBag[key];
      }
      const kv = { ...world.kv, [bagKey]: JSON.stringify({ version: 1, items: items.filter(item => item.count) }) };
      w.setWorld({ ...world, kv, fieldBag });
    });
    if (r.ok) { doc = r.doc; data = kvOf(doc); savedAt = doc?.saved_at_iso ?? savedAt; }
    else { readOnly = true; warning = '共用背包尚未同步，本次只讀'; }
  }

  const own = key => { if (!String(key).startsWith(prefix) || key === saveKey) throw new Error('不屬於本層的鍵：'+key); };
  return {
    getItem:key => data[key] ?? null,
    setItem(key, value) { own(key); if (readOnly || replaced) throw new Error(warning); data[key] = String(value); push(key); },
    removeItem(key) { if (readOnly || replaced) throw new Error(warning); if (key in data) { delete data[key]; push(key); } },
    readShared: () => doc,
    // onCommit 在寫入成功、data 更新之後馬上同步執行，讓遊戲裡的經驗和背包跟上，中間不留空檔。
    patchShared(fn, onCommit) {
      const enqueued = queue.then(async () => {
        if (readOnly || replaced) return { ok: false, status: replaced ? 'replaced' : 'readonly' };
        const r = await session.patch(fn);
        if (!r.ok) return r;
        const base = kvOf(doc);
        doc = r.doc;
        savedAt = doc?.saved_at_iso ?? savedAt;
        // 匯入或重設還在排隊，整份以本機為準。
        if (whole) return r;
        for (const [key, value] of Object.entries(kvOf(doc))) {
          const next = settleText(key, base[key], data[key], value);
          if (next !== undefined) data[key] = next;
        }
        // 已經存好了。畫面沒跟上只記下來，不能回報成寫入失敗。
        try { onCommit?.(); } catch (e) { error = String(e?.message || e); }
        return r;
      }).catch(error => ({ ok: false, status: 'rejected', reason: String(error) }));
      queue = enqueued.then(r => r.ok);
      return enqueued;
    },
    info:() => ({savedAt, damaged:'', moved, keys:Object.keys(data).length, version, backend:'shared', readOnly, warning, error}),
    exportText:() => JSON.stringify({format, version, floor:24, savedAt, data}),
    importText(text) {
      let parsed;
      try { parsed = JSON.parse(text); } catch { return {ok:false, reason:'文字不是有效的 JSON'}; }
      const why = problem(parsed);
      if (why) return {ok:false, reason:why};
      if (readOnly) return {ok:false, reason:warning};
      data = {...parsed.data}; push();
      return {ok:true};
    },
    reset(keep = ['floor-024:settings']) {
      if (readOnly) throw new Error(warning);
      data = Object.fromEntries(keep.filter(k => k in data).map(k => [k, data[k]]));
      savedAt = null; push();
    },
    // 等排隊中的寫入結束；true 表示最後一次寫入成功。
    flush:() => queue,
  };
}
