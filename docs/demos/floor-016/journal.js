// 冒險日誌：任務與情報各一頁，共用一個對話框；另附依序出現的通知卡。內容由 pages 提供，這裡只管開關與換頁。
// 第 16、33 層共用同一份。ai_assisted: true，human_reviewed: false。
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

/** 通知卡：同時來好幾張就排隊，一張看完才換下一張 */
export function createCards(parent = document.body) {
  const root = el('section', '', parent), small = el('small', '', root), text = el('p', '', root), sub = el('em', '', root); root.id = 'card'; root.setAttribute('role', 'status'); const line = []; let left = 0, gap = 0;
  const show = () => { const q = line.shift(); if (!q) return; small.textContent = q.title; text.textContent = q.text; sub.textContent = q.sub || ''; sub.hidden = !q.sub; root.className = 'on ' + q.cls; left = line.length ? Math.min(q.sec, 4.5) : q.sec; };
  return { root, get busy() { return left > 0 || line.length > 0; },
    push(title, words, more = '', sec = 5, cls = '') { if (line.length > 5) line.shift(); line.push({ title, text: words, sub: more, sec, cls }); if (left > 3.4) left = 3.4; },
    clear() { line.length = 0; left = 0; root.className = ''; },
    update(dt) { if (left > 0) { if ((left -= dt) <= 0) { root.className = root.className.replace('on', '').trim(); gap = .35; } } else if (line.length && (gap -= dt) <= 0) show(); } };
}

/**
 * @param {object} o
 * @param {(zh:string, en:string) => string} o.L
 * @param {Array<{id:string, name:string, draw:(root:HTMLElement, again:()=>void)=>void}>} o.pages
 */
export function createJournal({ L, pages, onOpen, onClose }) {
  const d = el('dialog', '', document.body), head = el('header', '', d), tabs = el('div', 'tabs', head), body = el('div', '', d); d.id = 'journal'; d.setAttribute('aria-label', L('冒險日誌', 'Journal')); tabs.setAttribute('role', 'tablist'); let now = pages[0].id;
  const x = el('button', 'alt', head, L('合上', 'Close')); x.type = 'button'; x.onclick = () => d.close(); const btn = pages.map(p => { const b = el('button', '', tabs, p.name); b.type = 'button'; b.setAttribute('role', 'tab'); b.onclick = () => turn(p.id); return [p, b]; });
  function turn(id) { now = id; for (const [p, b] of btn) { const on = p.id === id; b.setAttribute('aria-selected', on); b.className = on ? '' : 'alt'; } const p = pages.find(q => q.id === id), top = d.scrollTop; body.className = ''; p.draw(body, () => { turn(id); d.scrollTop = top; }); }
  d.addEventListener('close', () => onClose?.()); d.addEventListener('keydown', e => { if (e.code === 'KeyJ' || e.code === 'KeyM') { e.preventDefault(); e.stopPropagation(); d.close(); return; } const s = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0; if (s && !e.target.closest('input,select')) { e.preventDefault(); const i = pages.findIndex(p => p.id === now), p = pages[(i + s + pages.length) % pages.length]; turn(p.id); btn.find(q => q[0] === p)[1].focus(); } });
  return { dialog: d, get open() { return d.open; }, turn, show(id = now) { if (d.open) return; onOpen?.(); turn(id); d.showModal(); btn.find(q => q[0].id === id)[1].focus({ preventScroll: true }); } };
}
