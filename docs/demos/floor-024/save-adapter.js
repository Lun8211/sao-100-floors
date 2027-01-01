// 本層存檔的單一入口：一個開關在「本層存檔（save.js）」與「#386 共用存檔（aincrad-save）」之間切換。
// 介面同 save.js（saveKey / format / version / problem / openSave），另加 close()。
//
// 開關：SHARED。false（預設）一律走 save.js。true 時載入共用模組 sharedPath 的 openSave，經 save-386.js 轉接；
// 模組還沒合併、載入失敗、共用存檔毀損或讀不到，都退回本層存檔，info().backend 說明實際走哪一邊、info().fallback 說明原因。
//
// 對應 #386 定案：
// - 舊鍵 sao_save_state 只單向鏡像、不回讀：開 session 一律 legacy:null（save-386.js 已如此）。
// - 守門失敗回 {ok:false,status:'rejected',reason}：不丟例外，記在 info().error。
// - 換層要呼叫 close()，轉給共用 session 關掉 BroadcastChannel。
// - IndexedDB 不能用時共用模組降級為記憶體或唯讀：status 'readonly' 照只讀處理，'memory' 退回本層存檔（本層存檔仍寫得進 localStorage）。
//
// 已接上遊戲：store.js 由此匯入 openSave（原為 ./save.js）。
import * as local from './save.js';
import * as bridge from './save-386.js';

export const SHARED = false; // ← 一鍵切換
export const sharedPath = '../../shared/aincrad-save/save.js';
export const { saveKey, format, version, problem } = local;

// 測試或除錯時可以直接給 shared（共用模組的 openSave）與 on（覆寫 SHARED）。
export async function openSave({on = SHARED, shared, load = path => import(path), ...rest} = {}) {
  if (!on) return wrap(await local.openSave(pass(rest)), 'local', '');
  let open = shared;
  if (typeof open !== 'function') {
    try { open = (await load(sharedPath))?.openSave; } catch { open = null; }
    if (typeof open !== 'function') return wrap(await local.openSave(pass(rest)), 'local', '共用存檔模組尚未提供');
  }
  // 'memory' 代表瀏覽器存不了，退回本層存檔比只存在記憶體好。
  const guarded = opts => {
    const session = open(opts);
    return {
      load:async () => { const r = await session.load(); return r?.status === 'memory' ? {status:'unusable'} : r; },
      patch:fn => session.patch(fn),
      close:() => session.close?.()
    };
  };
  let session = null;
  const tracked = opts => (session = guarded(opts));
  const save = await bridge.openSave({...rest, shared:tracked, legacy:null});
  return {...save, close:() => { try { session?.close?.(); } catch { /* 已關閉 */ } }};
}

const pass = ({floor, storage, now}) => ({...(floor !== undefined ? {floor} : {}), ...(storage ? {storage} : {}), ...(now ? {now} : {})});
function wrap(save, backend, fallback) {
  const info = save.info;
  return {...save, info:() => ({...info(), backend, fallback}), flush:async () => true, close() {}};
}
