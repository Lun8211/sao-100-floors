// 第 85 層商販：共用 createShop（#634）＋本層貨架、收購價、每日收購額與交易台詞。
import { createShop } from '../../shared/shop/shop.js';
import { TOOLS, toolOf } from './tools.js';
import { SHOP_DATA } from './shop-data.js';
import { itemIcon, iconAttrs, RARITY } from './drops.js';

export const COL_KEY = 'f085.col', SHOP_KEY = 'f085.shop', START_COL = 1620;
const BUY_PRICE = Object.fromEntries(SHOP_DATA.buy.map((e) => [e.id, e.price]));
// 每日 00:00（玩家本地時間）補貨並重置收購額
export const localDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// Col 錢包：存在本層存檔，損壞時回到起始金額
export function createWallet(store = null) {
  let col = START_COL;
  try { const v = Number(store?.getItem(COL_KEY)); if (store?.getItem(COL_KEY) != null && Number.isSafeInteger(v) && v >= 0) col = v; } catch {}
  return { col: () => col, add(n) { col += n; try { store?.setItem(COL_KEY, String(col)); } catch {} } };
}

// 教學鎖：支線借出的教學材料記在這裡，背包數量不超過鎖定數時不能賣（多出來的照常收購）
export const LOCK_KEY = 'f085.tutorialLock';
export function createTutorialLock(store = null, bag = null) {
  let lock = {};
  try { const o = JSON.parse(store?.getItem(LOCK_KEY) || '{}'); for (const k in o) if (/^[a-z0-9_]+$/.test(k) && Number.isInteger(o[k]) && o[k] > 0) lock[k] = o[k]; } catch {}
  const save = () => { try { store?.setItem(LOCK_KEY, JSON.stringify(lock)); } catch {} };
  const api = {
    add(id, n = 1) { lock[id] = (lock[id] || 0) + n; save(); },
    sub(id, n = 1) { if (!lock[id]) return; lock[id] = Math.max(0, lock[id] - n); if (!lock[id]) delete lock[id]; save(); },
    locked: (id) => lock[id] || 0,
    /** 教學材料被用掉（例如拋竿扣餌）後，鎖定數不超過背包現有數 */
    clamp(id, have) { if ((lock[id] || 0) > have) { if (have > 0) lock[id] = have; else delete lock[id]; save(); } },
  };
  // 背包扣物品時同步收緊鎖定數
  if (bag) { const rm = bag.remove.bind(bag); bag.remove = (id, n = 1) => { const r = rm(id, n); api.clamp(id, bag.count(id)); return r; }; }
  return api;
}

export function createVendorShop({ bag, wallet, store = null, now = Date.now, lock = null }) {
  const shelf = Object.fromEntries(SHOP_DATA.sell.map((e) => [e.id, { price: e.price, stock: e.stock }]));
  const shop = createShop({
    id: SHOP_DATA.id, shelf, restock: { mode: 'daily', dayOf: localDay }, buyBackBudget: SHOP_DATA.dailyBudget,
    basePrice: (id) => (lock && (lock.clamp(id, bag.count(id)), lock.locked(id) > 0) && bag.count(id) <= lock.locked(id) ? undefined : BUY_PRICE[id]), sellRatio: 1, now, wallet, inventory: bag,
    persist: (data) => { try { store?.setItem(SHOP_KEY, JSON.stringify(data)); return true; } catch { return false; } },
  });
  try { const d = JSON.parse(store?.getItem(SHOP_KEY) || 'null'); if (d) shop.load(d); } catch {}
  return shop;
}

// 交易結果 → 台詞事件
const EVENT = { not_enough_col: 'insufficient', bag_full: 'full', budget_exhausted: 'limit' };
export function tradeLine(event) { const l = SHOP_DATA.lines.find((x) => x.event === event); return l ? ['商販', l.text, l.tone] : null; }
export const resultEvent = (r, kind) => (r.ok ? kind : EVENT[r.reason] || null);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 面板 HTML：上半買、下半賣（只列背包裡能賣的）
export function shopHTML(shop, bag, wallet, tools = null) {
  const buy = SHOP_DATA.sell.map((e) => {
    const q = shop.quote(e.id);
    return `<li data-buy="${e.id}" title="${esc(e.description)}"><img alt="" ${iconAttrs(e.id)}><span>${esc(e.name)}<small>庫存 ${q.stock}</small></span><button ${q.buyReason ? 'disabled' : ''}>${q.buy} Col</button></li>`;
  }).join('');
  const own = bag.list().map((it) => ({ it, q: shop.quote(it.id) })).filter(({ q }) => q.sell != null && !q.sellReason);
  const sell = own.length ? own.map(({ it, q }) => `<li data-sell="${it.id}"><img alt="" style="border-color:${RARITY[it.rarity]?.color}" ${iconAttrs(it.id)}><span>${esc(it.name)}<small>×${it.n}</small></span><button>${q.sell} Col</button></li>`).join('') : '<li class="rw">背包裡沒有這裡收的東西。</li>';
  // 修理：持有的採集工具，費用＝缺少耐久 × 每點費用（損壞 1.5 倍）
  const rep = tools ? Object.keys(TOOLS).filter((k) => tools.owned(k)).map((k) => { const c = tools.repairCost(k);
    return `<li data-repair="${k}"><img alt="" ${iconAttrs(TOOLS[k].id)}><span>${esc(TOOLS[k].name)}<small>${tools.label(k)}${tools.broken(k) ? '（損壞）' : ''}</small></span><button ${c ? '' : 'disabled'}>${c ? `修理 ${c} Col` : '完好'}</button></li>`; }).join('') : '';
  return `<p class="col">持有 <b>${wallet.col()}</b> Col　今日收購額剩 ${shop.budgetLeft()} Col</p><h3>購買</h3><ul class="shop">${buy}</ul><h3>出售</h3><ul class="shop">${sell}</ul>` + (rep ? `<h3>修理</h3><ul class="shop">${rep}</ul>` : '');
}

export class ShopUI {
  constructor({ shop, bag, wallet, sfx, onClose, tools = null }) {
    Object.assign(this, { shop, bag, wallet, sfx, onClose, tools });
    this.el = document.getElementById('shop'); this.list = document.getElementById('shoplist');
    this.line = document.getElementById('shopline'); this.pic = document.getElementById('shopportrait'); this.pic.onerror = () => { this.pic.style.visibility = 'hidden'; }; this.pic.onload = () => { this.pic.style.visibility = ''; };
    document.getElementById('closeshop').onclick = () => this.toggle(false);
    this.list.onclick = (ev) => {
      const li = ev.target.closest('button') && ev.target.closest('li'); if (!li) return;
      if (li.dataset.buy) this.trade('buy', li.dataset.buy); else if (li.dataset.sell) this.trade('sell', li.dataset.sell); else if (li.dataset.repair) this.repair(li.dataset.repair);
    };
  }
  get open() { return this.el.classList.contains('on'); }
  say(event) {
    const l = tradeLine(event); if (!l) return;
    this.line.textContent = l[1]; this.pic.src = `./portraits/vendor_${l[2] || 'none'}.webp`;
  }
  repair(k) {
    const r = this.tools.repair(k, this.wallet);
    this.sfx?.play(r.ok ? 'pickup' : 'click');
    if (r.ok) this.line.textContent = `修好了，收你 ${r.cost} Col。`; else if (r.reason === 'not_enough_col') this.say('insufficient');
    this.paint(); return r;
  }
  trade(kind, id) {
    const r = this.shop[kind](id, 1, { txId: `${kind}:${id}:${Date.now()}:${Math.random()}` });
    if (r.ok && kind === 'buy' && toolOf(id)) this.tools?.gained(toolOf(id));
    this.sfx?.play(r.ok ? 'pickup' : 'click');
    const ev = resultEvent(r, kind); if (ev) this.say(ev); else this.line.textContent = '這筆做不成。';
    this.paint(); return r;
  }
  paint() { this.list.innerHTML = shopHTML(this.shop, this.bag, this.wallet, this.tools); }
  toggle(on = !this.open) {
    if (!on && this.open) { this.el.classList.remove('on'); this.onClose?.(tradeLine('bye')); return; }
    if (on) { this.line.textContent = '要點什麼？'; this.pic.src = './portraits/vendor_smile.webp'; this.paint(); }
    this.el.classList.toggle('on', on);
  }
}
