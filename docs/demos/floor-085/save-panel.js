import { LOST_NOTICE } from '../../shared/aincrad-save/notices.js';

// 日誌的「存檔」分頁：保存狀態、匯出、匯入、重新開始（要按兩次）；別的分頁有較新的進度時，匯入也要按兩次。
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class SavePanel {
  constructor(store, { reload = () => location.reload(), busy = () => false } = {}) { Object.assign(this, { store, reload, busy, note: '', sure: '', text: '' }); }
  reset() { this.note = ''; this.sure = ''; this.text = ''; }
  html() {
    if (!this.busy()) this.store.flush();
    const at = this.store.info().savedAt, problem = this.store.problem();
    return `<section class="save"><p>${problem ? `<b>${esc(problem)}</b>` : at ? `上次保存　${esc(new Date(at).toLocaleString('zh-TW', { hour12: false }))}` : '還沒有存檔'}</p>
      <p class="rw">進度會自動保存。Boss 戰中不保存，戰鬥結束後才寫入。</p>
      <textarea rows="4" aria-label="存檔文字" placeholder="匯出的文字會出現在這裡；要匯入時把文字貼上">${esc(this.text)}</textarea>
      <p><button data-save="export">匯出</button> <button data-save="import">${this.sure.startsWith('import') ? '確定匯入' : '匯入'}</button> <button data-save="reset">${this.sure.startsWith('reset') ? '確定重新開始' : '重新開始'}</button></p>
      <p role="status">${esc(this.note)}</p></section>`;
  }
  /** 按鈕；回傳後由日誌重畫 */
  act(kind, text) {
    if (kind === 'export') {
      this.sure = ''; this.text = this.store.exportText();
      this.note = this.store.info().lost ? LOST_NOTICE.zh.exported : '已產生存檔文字，請全選複製保存';
      return;
    }
    this.text = text;
    // 另一個分頁在這之後存過，或暫時無法確認：先說清楚會蓋掉什麼，再問一次
    const other = this.store.elsewhere(), ask = kind + (other ? '+' + other : '');
    if ((other || kind === 'reset') && this.sure !== ask) {
      this.sure = ask;
      this.note = ({ tab: '另一個分頁有較新的進度，會一起被蓋掉；要保留的話，請改為重新整理頁面。', unsure: '暫時讀不到存檔，無法確認有沒有較新的進度，繼續的話可能會蓋掉它；建議先重新整理頁面。' }[other] ?? '') + (kind === 'reset' ? '再按一次會清除本層全部進度（音樂與日夜設定保留）' : '再按一次會用貼上的文字取代');
      return;
    }
    this.sure = '';
    const r = kind === 'reset' ? this.store.reset() : this.store.importText(text.trim());
    this.note = r.ok ? '完成，正在重新載入' : `沒有完成：${r.reason}`;
    if (r.ok) this.reload();
  }
}
