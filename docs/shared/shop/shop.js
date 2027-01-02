// 商店共用核心（#411 商店、#410 物價與收購）：報價、買賣、庫存、補貨。純 ES module，不依賴 three.js 或 DOM。
// 不含樓層資料：貨架、價格、倍率由樓層傳入。時間由呼叫端注入（毫秒），存檔用 toJSON()／load()。
// 錢包與背包由樓層提供轉接：
//   wallet:    { col(): number, add(n): void }            （n 可為負）
//   inventory: { count(id), add(id,n): bool|void（false 表示放不下）, remove(id,n): bool（僅 true 視為成功）, canAdd?(id,n): bool }

export const VERSION = 1;
export const DEFAULT_SELL_RATIO = 0.5;   // #386 維護者建議「基準價 × 倍率」；#410 例子為 0.4 與 0.6，預設取中間
const ROUNDING = { floor: Math.floor, round: Math.round, ceil: Math.ceil };
const DONE_LIMIT = 200;                 // 記住最近幾筆交易編號，防連按與讀檔重複

// 金額一律為有限、非負的安全整數。
const money = (v) => Number.isSafeInteger(v) && v >= 0;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * 建立一間店。
 * shelf: { [itemId]: { price, stock?:number|null } }   stock 省略或 null 代表無限供應
 * restock: null | { mode:'daily', dayOf?(ms)=>string } | { mode:'interval', everyMs }；加 forward:true 時時鐘往回調不補貨（dayOf 的文字要能依先後排序，如 2026-01-31）
 * sellRatio: 收購倍率；basePrice(id) 查基準價（建議接 #409 物品索引）；isKey(id) 關鍵物品拒收
 * buyBackBudget: 每個補貨週期可付出的收購總額（省略為不限）
 * persist(state): 成交後同步呼叫；丟出錯誤、回傳 false 或回傳 Promise（第一版不支援非同步）時整筆還原
 * subsidy: 同店同物品收購價高於售價時預設拒收；要刻意補貼需設 { limit }（每週期可補貼收購的件數）
 */
export function createShop({
  id, shelf = {}, restock = null, sellRatio = DEFAULT_SELL_RATIO, rounding = 'floor',
  basePrice = () => undefined, isKey = () => false, buyBackBudget = null,
  now, wallet, inventory, persist = null, subsidy = null,
}) {
  if (!id) throw new Error('shop id required');
  if (typeof now !== 'function') throw new Error('now() required');
  const round = ROUNDING[rounding];
  if (!round) throw new Error(`unknown rounding: ${rounding}`);
  const subsidyLimit = subsidy == null ? 0 : subsidy.limit;
  if (!money(subsidyLimit)) throw new Error('subsidy.limit must be a non-negative safe integer');
  if (restock && restock.mode === 'interval' && !(Number.isFinite(restock.everyMs) && restock.everyMs > 0))
    throw new Error('restock.everyMs must be a positive finite number');

  const full = () => Object.fromEntries(Object.entries(shelf)
    .filter(([, s]) => Number.isFinite(s.stock)).map(([k, s]) => [k, s.stock]));
  const periodOf = (ms) => {
    if (!restock) return 'once';
    if (restock.mode === 'daily') return (restock.dayOf || utcDay)(ms);
    if (restock.mode === 'interval') return String(Math.floor(ms / restock.everyMs));
    throw new Error(`unknown restock mode: ${restock.mode}`);
  };

  let stock = full();
  let period = periodOf(now());
  let paidOut = 0;         // 本週期已付出的收購額
  let subsidized = 0;      // 本週期已補貼收購的件數
  let done = [];           // [[txId, result]]

  function tick() {
    const p = periodOf(now());
    if (p === period) return;
    const back = restock?.mode === 'interval' ? Number(p) < Number(period) : p < period;
    if (!(restock?.forward && back)) { period = p; stock = full(); paidOut = 0; subsidized = 0; }
  }
  const left = (item) => (item in stock ? stock[item] : Infinity);
  const priceOfBase = (item) => {
    const b = basePrice(item);
    return b ?? shelf[item]?.base;
  };

  /** 報價：不更動任何狀態（補貨週期除外）。 */
  function quote(item) {
    tick();
    const s = shelf[item];
    const base = priceOfBase(item);
    const q = { item, buy: null, sell: null, base: money(base) ? base : null,
      ratio: sellRatio, rounding, stock: s ? left(item) : 0, buyReason: null, sellReason: null };
    if (!s) q.buyReason = 'not_sold';
    else if (!money(s.price)) q.buyReason = 'bad_price';
    else if (left(item) <= 0) { q.buy = s.price; q.buyReason = 'out_of_stock'; }
    else q.buy = s.price;
    const offer = money(base) && Number.isFinite(sellRatio) && sellRatio >= 0 ? round(base * sellRatio) : NaN;
    if (isKey(item)) q.sellReason = 'key_item';
    else if (base === undefined || base === null) q.sellReason = 'no_price';
    else if (!money(offer)) q.sellReason = 'bad_price';
    else if (s && money(s.price) && offer > s.price) {
      q.sell = offer;
      q.subsidyLeft = subsidyLimit - subsidized;
      if (q.subsidyLeft <= 0) q.sellReason = subsidyLimit ? 'subsidy_exhausted' : 'buyback_above_price';
    } else q.sell = offer;
    return q;
  }

  function seen(txId) {
    if (txId == null) return null;
    const hit = done.find(([t]) => t === txId);
    return hit ? { ...hit[1], duplicate: true } : null;
  }
  function remember(txId, result) {
    if (txId == null) return;
    done.push([txId, result]);
    if (done.length > DONE_LIMIT) done = done.slice(-DONE_LIMIT);
  }
  // 先改狀態，persist 失敗則照 undo 還原。apply() 回傳失敗結果時代表尚未改動任何狀態。
  function commit(apply, undo, txId, result) {
    const before = { stock: { ...stock }, paidOut, subsidized, done: done.slice() };
    const fail = apply();
    if (fail) return fail;
    remember(txId, result);
    let reason = null;
    if (persist) {
      try {
        const r = persist(toJSON());
        if (r && typeof r.then === 'function') reason = 'async_persist_unsupported';
        else if (r === false) reason = 'save_failed';
      } catch { reason = 'save_failed'; }
    }
    if (reason) {
      undo();
      stock = before.stock; paidOut = before.paidOut; subsidized = before.subsidized; done = before.done;
      return { ok: false, reason };
    }
    return result;
  }

  function buy(item, n = 1, { txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    if (!(Number.isInteger(n) && n > 0)) return { ok: false, reason: 'bad_amount' };
    const q = quote(item);
    if (q.buyReason === 'not_sold' || q.buyReason === 'bad_price') return { ok: false, reason: q.buyReason, item };
    if (left(item) < n) return { ok: false, reason: 'out_of_stock', stock: left(item) };
    const cost = q.buy * n;
    if (!money(cost)) return { ok: false, reason: 'bad_price', item };
    if (wallet.col() < cost) return { ok: false, reason: 'not_enough_col', cost };
    if (inventory.canAdd && !inventory.canAdd(item, n)) return { ok: false, reason: 'bag_full' };
    const result = { ok: true, item, n, cost };
    return commit(() => {
      wallet.add(-cost);
      // 背包沒有 canAdd 時以 add() 回傳 false 判斷放不下：退回 Col，庫存、存檔與 txId 都不動，可用同一 txId 重試。
      if (inventory.add(item, n) === false) { wallet.add(cost); return { ok: false, reason: 'bag_full', item }; }
      if (item in stock) stock[item] -= n;
      return null;
    }, () => { inventory.remove(item, n); wallet.add(cost); }, txId, result);
  }

  function sell(item, n = 1, { txId } = {}) {
    const dup = seen(txId); if (dup) return dup;
    if (!(Number.isInteger(n) && n > 0)) return { ok: false, reason: 'bad_amount' };
    const q = quote(item);
    if (q.sellReason) return { ok: false, reason: q.sellReason, item };
    if (inventory.count(item) < n) return { ok: false, reason: 'not_enough_items' };
    const gain = q.sell * n;
    if (!money(gain)) return { ok: false, reason: 'bad_price', item };
    const sub = q.subsidyLeft != null ? n : 0;
    if (sub > q.subsidyLeft) return { ok: false, reason: 'subsidy_exhausted', item, subsidyLeft: q.subsidyLeft };
    if (buyBackBudget != null && paidOut + gain > buyBackBudget)
      return { ok: false, reason: 'budget_exhausted', budgetLeft: buyBackBudget - paidOut };
    const result = { ok: true, item, n, gain };
    return commit(() => {
      // 先確認扣物成功才付款；失敗時尚未動到錢包、收購額與交易編號，可用同一 txId 重試。
      if (inventory.remove(item, n) !== true) return { ok: false, reason: 'remove_failed', item };
      wallet.add(gain); paidOut += gain; subsidized += sub;
      return null;
    }, () => { wallet.add(-gain); inventory.add(item, n); }, txId, result);
  }

  function toJSON() {
    return { version: VERSION, shop: id, period, stock: { ...stock }, paidOut, subsidized, done: done.slice() };
  }
  /** 讀檔：版本或店名不符時回報並保留目前狀態。讀完再依時間判斷是否補貨。 */
  function load(data) {
    if (!data || data.version !== VERSION) return { ok: false, reason: 'unknown_version' };
    if (data.shop !== id) return { ok: false, reason: 'wrong_shop' };
    const fresh = full();
    stock = {};
    for (const k of Object.keys(fresh)) {
      const v = data.stock?.[k];
      stock[k] = Number.isFinite(v) ? Math.max(0, Math.min(v, fresh[k])) : fresh[k];
    }
    period = String(data.period);
    paidOut = money(data.paidOut) ? data.paidOut : 0;
    subsidized = money(data.subsidized) ? data.subsidized : 0;
    done = Array.isArray(data.done) ? data.done.slice(-DONE_LIMIT) : [];
    tick();
    return { ok: true };
  }

  return {
    id, quote, buy, sell, toJSON, load,
    stock: (item) => { tick(); return left(item); },
    budgetLeft: () => { tick(); return buyBackBudget == null ? Infinity : buyBackBudget - paidOut; },
  };
}
