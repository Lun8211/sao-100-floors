// 活動舞台：釣魚、比賽這類活動共用的全畫面互動層。這裡只管輸入（滑鼠、觸控、鍵盤）、字幕、計分與成績單，
// 畫面與規則由各活動自己提供。活動物件的介面：update(dt)、press(x,y)、release()、move(x,y)、key(code,down)、hud(g,w,h)、leave()。
// ai_assisted: true，human_reviewed: false。
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent?.append(e); return e; };
export const PAL = { ivory: '#f3ebda', dim: 'rgba(243,235,218,.56)', gold: '#e8cb82', cyan: '#a4dcea', red: '#ea7350', green: '#a9d48a', ink: 'rgba(13,15,20,.72)' };
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif', TAU = Math.PI * 2;

export function createStage({ L, touch = false, reduce = () => false }) {
  const root = el('section', '', document.body); root.id = 'game'; root.hidden = true; root.setAttribute('aria-label', L('活動', 'Activity'));
  const cv = el('canvas', '', root), g = cv.getContext('2d'), head = el('header', '', root), title = el('b', '', head), steps = el('ol', '', head), score = el('div', 'g-score', root), big = el('div', 'g-big', root), tip = el('p', 'g-tip', root);
  tip.setAttribute('aria-live', 'polite'); const exit = el('button', 'g-exit', root, L('離開', 'Leave')); exit.type = 'button'; const card = el('div', 'g-card', root); card.hidden = true; card.setAttribute('role', 'dialog');
  const black = el('div', '', document.body); black.id = 'blackout'; let W = 1, H = 1, dpr = 1, bigT = 0, held = false, ev = null, onCard = null;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }; addEventListener('resize', () => api.on && size());
  const api = {
    on: false, touch, x: 0, y: 0, get held() { return held; }, get w() { return W; }, get h() { return H; },
    /** 開始一場活動：evt 為活動物件，names 為各回合名稱 */
    open(evt, name, names = []) { ev = evt; api.on = true; held = false; root.hidden = false; card.hidden = true; document.body.classList.add('playing'); size(); title.textContent = name; steps.replaceChildren(...names.map(n => el('li', '', null, n))); score.textContent = ''; tip.textContent = ''; big.textContent = ''; big.className = 'g-big'; root.style.cursor = ''; },
    close() { api.on = false; ev = null; held = false; root.hidden = true; card.hidden = true; document.body.classList.remove('playing'); },
    step(i) { [...steps.children].forEach((e, k) => { e.className = k < i ? 'done' : k === i ? 'now' : ''; }); },
    tip(s) { if (tip.textContent !== s) tip.textContent = s; }, score(s) { if (score.innerHTML !== s) score.innerHTML = s; },
    /** 中央大字；sec 秒後淡出，cls 可用 good／bad／cue */
    big(s, sub = '', sec = 1.2, cls = '') { big.replaceChildren(el('b', '', null, s)); if (sub) el('span', '', big, sub); big.className = 'g-big on ' + cls; bigT = sec; },
    cursor(s) { root.style.cursor = s; },
    /** 轉黑、換場、再亮起；mid 在全黑時執行 */
    cut(mid) { return new Promise(done => { black.className = 'on'; setTimeout(() => { try { mid(); } finally { setTimeout(() => { black.className = ''; done(); }, 90); } }, reduce() ? 60 : 300); }); },
    /** 成績單：rows 為 [[欄1, 欄2, …, 是否為玩家]]，buttons 為 [[文字, 函式]]，side 為靠右放（留出中間的畫面） */
    card({ title: t, medal = '', cols, rows = [], note = '', buttons, side = false }) {
      card.classList.toggle('side', side); card.replaceChildren(); el('h2', '', card, t); if (medal) el('p', 'g-medal', card, medal);
      if (rows.length) { const tb = el('table', '', card); if (cols) { const tr = el('tr', '', el('thead', '', tb)); cols.forEach(c => el('th', '', tr, c)); } const body = el('tbody', '', tb); for (const r of rows) { const me = r.at(-1) === true, tr = el('tr', me ? 'me' : '', body); r.slice(0, typeof r.at(-1) === 'boolean' ? -1 : undefined).forEach(c => el('td', '', tr, String(c))); } }
      if (note) el('p', 'g-note', card, note); const row = el('div', 'g-row', card); buttons.forEach(([s, fn], i) => { const b = el('button', i ? 'alt' : '', row, s); b.type = 'button'; b.onclick = () => { card.hidden = true; fn(); }; }); card.hidden = false; onCard = row.firstChild; setTimeout(() => onCard?.focus({ preventScroll: true }), 80); },
    get carded() { return !card.hidden; },
    frame(dt) { if (!api.on) return; if (bigT > 0 && (bigT -= dt) <= 0) big.className = big.className.replace(' on', ''); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (card.hidden) ev?.hud?.(g, W, H); },
  };
  const spot = e => { api.x = e.clientX / W * 2 - 1; api.y = 1 - e.clientY / H * 2; }, free = e => !e.target.closest('button,.g-card');
  root.addEventListener('pointerdown', e => { if (!free(e) || e.button) return; e.preventDefault(); try { root.setPointerCapture(e.pointerId); } catch { /* 模擬事件沒有指標可以抓 */ } spot(e); held = true; ev?.move?.(api.x, api.y, e.pointerType); ev?.press?.(api.x, api.y); });
  root.addEventListener('pointermove', e => { spot(e); ev?.move?.(api.x, api.y, e.pointerType); });
  const up = () => { if (!held) return; held = false; ev?.release?.(); }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); addEventListener('blur', up); root.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('wheel', e => { e.preventDefault(); ev?.wheel?.(Math.sign(e.deltaY)); }, { passive: false });
  exit.onclick = () => ev?.leave?.();
  // 鍵盤先由活動處理，不讓底下的走路與攻擊收到
  addEventListener('keydown', e => { if (!api.on || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (card.hidden) ev?.leave?.(); else card.querySelector('.g-row button:last-child')?.click(); return; } if (!card.hidden) { e.stopImmediatePropagation(); return; } if (e.target.closest?.('button') && ['Enter', 'Space', 'Tab'].includes(e.code)) return; e.stopImmediatePropagation(); if (['Space', 'Enter', 'KeyE'].includes(e.code)) { e.preventDefault(); if (!e.repeat && !held) { held = true; ev?.press?.(api.x, api.y, true); } return; } if (!e.repeat) ev?.key?.(e.code, true); if (e.code.startsWith('Arrow')) e.preventDefault(); }, true);
  addEventListener('keyup', e => { if (!api.on) return; e.stopImmediatePropagation(); if (['Space', 'Enter', 'KeyE'].includes(e.code)) up(); else ev?.key?.(e.code, false); }, true);
  return api;
}

// ── 畫布小工具：細金線、刻度與字 ──
export const draw = {
  text(g, s, x, y, size = 16, color = PAL.ivory, align = 'center', weight = 600) { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = Math.max(2.5, size * .17); g.strokeStyle = 'rgba(8,9,13,.72)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); },
  ring(g, x, y, r, a0 = 0, a1 = TAU, color = PAL.gold, w = 1.5) { g.beginPath(); g.arc(x, y, Math.max(0, r), a0, a1); g.strokeStyle = color; g.lineWidth = w; g.stroke(); },
  disc(g, x, y, r, color) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fillStyle = color; g.fill(); },
  /** 圓角底板，帶一條細金線 */
  plate(g, x, y, w, h, r = 8, line = 'rgba(232,203,130,.55)', fill = PAL.ink) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); } },
  bar(g, x, y, w, h, k, color = PAL.gold, back = 'rgba(243,235,218,.14)') { g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fillStyle = back; g.fill(); if (k > .001) { g.beginPath(); g.roundRect(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2); g.fillStyle = color; g.fill(); } },
  line(g, x0, y0, x1, y1, color = PAL.gold, w = 1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = color; g.lineWidth = w; g.stroke(); },
};
