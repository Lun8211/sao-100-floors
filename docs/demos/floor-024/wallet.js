// The player's Col, kept in the browser under floor-024:wallet. No DOM and no Three.js here.
import { keys } from './store.js';

export const most = 99999999;
export const startCol = 500;

export function createWallet(store) {
  let col = startCol, warning = '', listeners = [];
  try {
    const data = JSON.parse(store?.getItem(keys.wallet) ?? 'null');
    if (data !== null) {
      if (data?.version !== 1 || !Number.isInteger(data.col) || data.col < 0) throw Error();
      col = Math.min(most,data.col);
    }
  } catch { col = 0; warning = 'Col 紀錄無法讀取，錢包暫時是空的'; }
  const text = amount => JSON.stringify({version:1,col:amount}), plus = amount => Math.min(most,col+amount);
  function changed() {
    try { store?.setItem(keys.wallet,text(col)); } catch { warning = '本次 Col 紀錄未保存'; }
    listeners.forEach(run => run());
  }
  return {
    get col() { return col; },
    get warning() { return warning; },
    add(amount) {
      if (!Number.isInteger(amount) || amount < 1) return false;
      col = plus(amount);
      changed();
      return true;
    },
    // The record as add(amount) would leave it, for a write that has to hold more than the Col.
    after:amount => text(plus(amount)),
    // False and no change when there is not enough.
    spend(amount) {
      if (!Number.isInteger(amount) || amount < 0 || amount > col) return false;
      col -= amount;
      changed();
      return true;
    },
    subscribe(run) { listeners.push(run); return () => { listeners = listeners.filter(r => r !== run); }; }
  };
}
