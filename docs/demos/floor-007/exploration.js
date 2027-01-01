// exploration.js — 第 7 層探索最小驗證：一觀景點＋一隱藏情報點（純邏輯，無 Three/DOM 依賴）
// 迴圈：站上 港區山城山脊觀景點 → 地圖點亮情報點 → 走到巷弄末端取得情報。
// 情報零數值：只揭露賠率判讀提示並寫入本層發現紀錄；不改賠率、不發錢、不動經濟閉環。
// 狀態只存本層鍵（共用探索存檔定案前不寫入）；已有自製互動/地圖沿用，不另造通用系統。

export const EXPLORE_VIEWPOINT = {
  id: 'lectio-viewpoint', x: 292, z: -1, r: 3.5,
  label_zh: '🔭 山城觀景點', label_en: '🔭 Harbour Hill Viewpoint',
};
export const EXPLORE_INTEL = {
  id: 'lectio-alley-intel', x: 282, z: 29, r: 3.2,
  label_zh: '📜 調查巷尾情報', label_en: '📜 Investigate the alley intel',
  text_zh: '📜 情報：賠率牌的偏差不在數字本身——下注前先對照異常聲浪與機關狀態，聲浪偏向哪邊，哪邊的賠率就被壓低。讀懂聲浪，再決定押哪邊。',
  text_en: '📜 Intel: the bias is not in the numbers themselves — before betting, compare the anomaly buzz with the mechanism state; whichever side the buzz favours has its odds pressed down. Read the buzz, then decide.',
};
export const EXPLORE_STORAGE_KEY = 'f007_explore_v1';

// 狀態機：hidden（未發現，地圖無圖標、情報不可互動）→ revealed（站上觀景點點亮）
// → collected（取得情報，寫入發現紀錄）。重複觸發不重複登錄。
export function createExplorationLoop({ storage = null } = {}) {
  let state = 'hidden';
  try {
    const raw = storage?.getItem?.(EXPLORE_STORAGE_KEY);
    if (raw === 'revealed' || raw === 'collected') state = raw;
  } catch { /* 儲存不可用時只用記憶體狀態，玩法照常 */ }
  const save = () => { try { storage?.setItem?.(EXPLORE_STORAGE_KEY, state); } catch { /* 同上 */ } };
  const within = (p, x, z) => Math.hypot(x - p.x, z - p.z) <= p.r;
  return {
    state: () => state,
    // 站上觀景點即點亮（不需停留/互動）；回傳是否為首次點亮。
    visitViewpoint(x, z) {
      if (state !== 'hidden' || !within(EXPLORE_VIEWPOINT, x, z)) return false;
      state = 'revealed'; save(); return true;
    },
    // 未點亮前情報點不可取得（無圖標、無提示、無互動）。
    canCollect(x, z) { return state === 'revealed' && within(EXPLORE_INTEL, x, z); },
    collect(x, z) {
      if (!this.canCollect(x, z)) return null;
      state = 'collected'; save();
      return { text_zh: EXPLORE_INTEL.text_zh, text_en: EXPLORE_INTEL.text_en, record: this.record() };
    },
    // 發現紀錄：只計數登錄，不附任何數值獎勵。
    record() { return { count: state === 'collected' ? 1 : 0, total: 1 }; },
  };
}
