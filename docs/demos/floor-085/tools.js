// 採集工具耐久與修理（life-gaps-spec 三）。耐久存在本層存檔；0＝損壞，工具仍在背包。
export const TOOLS = {
  shears: { id: 'f085_vendor_shears', name: '彎口草剪', max: 40, rate: 9, method: 'cut', required: false, handMul: 0.75 },
  spade: { id: 'f085_vendor_spade', name: '分根窄鏟', max: 40, rate: 11, method: 'dig', required: false, handMul: 0.5 },
  pick: { id: 'f085_vendor_pick', name: '短柄探礦鎬', max: 30, rate: 22, required: true },
};
export const TOOLS_KEY = 'f085.tools';
export const toolOf = (itemId) => Object.keys(TOOLS).find((k) => TOOLS[k].id === itemId) || null;
export const toolForMethod = (method) => Object.keys(TOOLS).find((k) => TOOLS[k].method === method) || null;

export function createTools({ bag, store = null }) {
  let dur = {};
  try { const o = JSON.parse(store?.getItem(TOOLS_KEY) || '{}'); for (const k in TOOLS) if (Number.isInteger(o[k]) && o[k] >= 0 && o[k] <= TOOLS[k].max) dur[k] = o[k]; } catch {}
  const save = () => { try { store?.setItem(TOOLS_KEY, JSON.stringify(dur)); } catch {} };
  const api = {
    owned: (k) => bag.count(TOOLS[k].id) > 0,
    /** 耐久：持有但沒紀錄時視為全新 */
    dur: (k) => (api.owned(k) ? (dur[k] ?? TOOLS[k].max) : 0),
    broken: (k) => api.owned(k) && api.dur(k) <= 0,
    usable: (k) => api.owned(k) && api.dur(k) > 0,
    /** 完成一次採集扣 1；回傳 {left, broke} */
    wear(k) { if (!api.usable(k)) return null; dur[k] = api.dur(k) - 1; save(); return { left: dur[k], broke: dur[k] === 0 }; },
    /** 新取得（購買或支線獎勵）：沒有紀錄才設成全新 */
    gained(k) { if (dur[k] == null) { dur[k] = TOOLS[k].max; save(); } },
    repairCost(k) { if (!api.owned(k)) return 0; const miss = TOOLS[k].max - api.dur(k); return Math.round(miss * TOOLS[k].rate * (api.broken(k) ? 1.5 : 1)); },
    repair(k, wallet) {
      const cost = api.repairCost(k);
      if (!api.owned(k)) return { ok: false, reason: 'not_owned' };
      if (cost <= 0) return { ok: false, reason: 'full', cost: 0 };
      if (wallet.col() < cost) return { ok: false, reason: 'not_enough_col', cost };
      wallet.add(-cost); dur[k] = TOOLS[k].max; save(); return { ok: true, cost };
    },
    label: (k) => `耐久 ${api.dur(k)}/${TOOLS[k].max}`,
  };
  return api;
}
