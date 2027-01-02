// 全層地圖的整個畫面：畫布、縮放按鈕、目標列、可前往的地方、圖例與關閉鈕。樓層只交出「底圖怎麼畫」和「現在有哪些標記」。
import { createFrame, pointAt } from './view.js';
import { paintMarks, INK } from './marks.js';
import { mapGestures } from './gestures.js';

const make = (tag, cls, words = '', more = {}) => { const e = Object.assign(document.createElement(tag), { textContent: words, ...more }); if (cls) e.className = cls; return e; };
const STEP = 1.6;      // 按一次 ＋ 或 － 放大縮小幾倍
const SPARE = 0.3;     // 底圖四周多畫幾成，拖動時不露白
const SETTLE = 140;    // 手停下幾毫秒後重畫清楚的底圖

/**
 * root：放地圖的元素（會加上 fm 這個類別；用 on 這個類別開關）。
 * frame：createFrame 的規則。extent：整層要放得下的點 [{x,y}]。
 * base(ctx, view, size)：畫底圖，單位是 CSS 像素。
 * marks()：paintMarks 要的標記，另加 line（目標列的字）。
 * places 的每一項另有 label（清單上的字）、can（能不能前往）、note（說明）。
 * onTravel(id)、onClose()。ratio：畫布解析度上限。legend：[{color, words, kind}]
 */
export function createFloorMap({ root, frame: rules, extent, base, marks, onTravel, onClose, title = '全層地圖', listTitle = '傳送', legend = [], note = '', ratio = 2, ink = {} }) {
  const F = createFrame(rules);
  root.classList.add('fm'); root.tabIndex = -1; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', title);
  const canvas = make('canvas', 'fm-canvas'); canvas.setAttribute('role', 'img');
  const head = make('div', 'fm-head'), h2 = make('h2', '', title), shut = make('button', 'fm-close', '', { type: 'button' });
  shut.append('關閉', make('kbd', '', 'Esc')); shut.setAttribute('aria-label', '關閉地圖'); head.append(h2, shut);
  const goal = make('p', 'fm-goal'); goal.setAttribute('role', 'status');
  const list = make('div', 'fm-list'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', listTitle);
  const keys = make('ul', 'fm-legend'); keys.setAttribute('aria-label', '圖例');
  for (const l of legend) { const li = make('li', '', l.words), i = make('i', `fm-key ${l.kind ?? ''}`); i.style.setProperty('--key', l.color); i.setAttribute('aria-hidden', 'true'); li.prepend(i); keys.append(li); }
  const tools = make('div', 'fm-tools'); tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', '地圖範圍');
  const tool = (words, label, act, cls) => { const b = make('button', cls, words, { type: 'button', onclick: act }); b.setAttribute('aria-label', label); tools.append(b); return b; };
  const buttons = {
    me: tool('我的位置', '我的位置', () => go('me')), goal: tool('目標', '看目標', () => go('goal')), all: tool('全層', '看整層', () => go('all')),
    out: tool('－', '縮小', () => zoom(1 / STEP), 'fm-zoom'), in: tool('＋', '放大', () => zoom(STEP), 'fm-zoom'),
  };
  const sheet = make('div', 'fm-sheet'); sheet.append(canvas, tools);
  const side = make('div', 'fm-side'); side.append(list, keys); if (note) side.append(make('p', 'fm-note', note));
  root.replaceChildren(head, goal, sheet, side);

  const ctx = canvas.getContext('2d'), back = document.createElement('canvas'), bctx = back.getContext('2d');
  let view = null, drawn = null, chosen = null, raf = 0, settle = 0, last = { labels: [], places: [] }, before = null, now = null, stale = true, shown = 1;
  const size = () => ({ width: canvas.clientWidth || 600, height: canvas.clientHeight || 400 });
  const widest = () => F.whole(extent, size()).span;
  const isOpen = () => root.classList.contains('on');
  const scale = () => Math.min(ratio, globalThis.devicePixelRatio || 1);

  // 底圖比畫面大一圈，拖動時只搬移；停下來或超出範圍才重畫
  function paintBase(s) {
    const r = scale(), big = { width: Math.round(s.width * (1 + 2 * SPARE)), height: Math.round(s.height * (1 + 2 * SPARE)) };
    if (back.width !== Math.round(big.width * r) || back.height !== Math.round(big.height * r)) { back.width = Math.round(big.width * r); back.height = Math.round(big.height * r); }
    const wide = { ...view, span: view.span * big.width / s.width };
    bctx.setTransform(r, 0, 0, r, 0, 0); base(bctx, wide, big);
    drawn = { ...wide, big }; stale = false;
  }
  function covers(s) {
    if (!drawn || stale) return false;
    const h = view.span * s.height / s.width, H = drawn.span * drawn.big.height / drawn.big.width, z = drawn.span / view.span / (1 + 2 * SPARE);
    return z > 0.8 && z < 1.7 && Math.abs(view.x - drawn.x) + view.span / 2 <= drawn.span / 2 + 0.01 && Math.abs(view.y - drawn.y) + h / 2 <= H / 2 + 0.01;
  }
  function blocked() {
    const c = canvas.getBoundingClientRect();
    return Object.values(buttons).filter((b) => !b.hidden).map((b) => b.getBoundingClientRect()).map((b) => ({ x0: b.left - c.left - 4, y0: b.top - c.top - 4, x1: b.right - c.left + 4, y1: b.bottom - c.top + 4 }));
  }
  function draw(sharp = false) {
    raf = 0; if (!isOpen() || !view) return;
    const s = size(), r = scale();
    if (canvas.width !== Math.round(s.width * r) || canvas.height !== Math.round(s.height * r)) { canvas.width = Math.round(s.width * r); canvas.height = Math.round(s.height * r); stale = true; }
    if (sharp || !covers(s)) paintBase(s);
    const w = drawn.span / view.span * s.width, h = w * drawn.big.height / drawn.big.width, k = s.width / view.span;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.drawImage(back, s.width / 2 + (drawn.x - view.x) * k - w / 2, s.height / 2 - (drawn.y - view.y) * k - h / 2, w, h);
    now ??= marks(); shown = s.width;
    last = paintMarks(ctx, view, s, now, { blocked: blocked(), ink, chosen });
    canvas.dataset.view = [view.x, view.y, view.span].map((v) => +v.toFixed(2)).join(' ');
  }
  function show(next) {
    view = next; raf ||= requestAnimationFrame(() => draw());
    clearTimeout(settle); settle = setTimeout(() => draw(true), SETTLE);
  }
  const zoom = (factor, u = 0.5, v = 0.5) => show(F.zoomed(view, factor, u, v, size(), widest()));
  const pan = (dx, dy) => show(F.panned(view, dx, dy, widest()));
  const main = () => (now?.goals ?? []).find((g) => !g.side) ?? now?.goals?.[0];
  function go(where) {
    now = marks(); const s = size(), g = main();
    if (where === 'all') return show(F.whole(extent, s));
    if (where === 'goal' && g) { const near = F.near(g, s); return show(F.hold({ ...near, span: Math.min(near.span, view?.span ?? near.span) }, widest())); }
    return show(now.hero ? F.near(now.hero, s) : F.whole(extent, s));
  }
  function pick(u, v) {
    const s = size(), x = u * s.width, y = v * s.height;
    const hit = last.places.map((p) => ({ p, d: Math.hypot(p.x - x, p.y - y) })).filter((h) => h.d < 26).sort((a, b) => a.d - b.d)[0];
    choose(hit?.p.id ?? null, true);
  }
  // 點地圖上的石碑只是選起來；要前往還是按清單上的按鈕
  function choose(id, focus = false) {
    chosen = id;
    for (const b of list.children) { const on = b.dataset.place === id; b.setAttribute('aria-pressed', String(on)); if (on && focus) { b.scrollIntoView({ block: 'nearest' }); if (!b.disabled) b.focus({ preventScroll: true }); } }
    raf ||= requestAnimationFrame(() => draw());
  }
  function fill() {
    now = marks(); if (goal.textContent !== (now.line ?? '')) goal.textContent = now.line ?? ''; goal.hidden = !now.line; buttons.goal.hidden = !now.goals?.length;
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.place : null;
    list.replaceChildren(...(now.places ?? []).map((p) => {
      const b = make('button', '', '', { type: 'button', disabled: !p.can }); b.dataset.place = b.dataset.node = p.id; b.setAttribute('aria-pressed', String(p.id === chosen));
      b.append(make('b', p.found ? '' : 'fm-unknown', String(p.n)), make('span', '', p.label), make('small', '', p.note ?? ''));
      b.onclick = () => { close(); onTravel(p.id); };
      b.onfocus = () => { if (chosen !== p.id) choose(p.id); };
      return b;
    }));
    if (focused) [...list.children].find((b) => b.dataset.place === focused)?.focus({ preventScroll: true });
    canvas.setAttribute('aria-label', `${title}。${now.line ?? ''}`);
  }
  function open() {
    if (isOpen()) return;
    before = document.activeElement; chosen = null; root.classList.add('on'); fill();
    view = null; go('me'); draw(true); root.focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen()) return;
    root.classList.remove('on'); hand.release(); clearTimeout(settle); cancelAnimationFrame(raf); raf = 0;
    if (before?.isConnected && before !== document.body && before.getClientRects().length) before.focus({ preventScroll: true }); else if (root.contains(document.activeElement)) document.activeElement.blur();
    onClose?.();
  }
  shut.onclick = close;
  const hand = mapGestures(canvas, (m) => { if (!view) return; if (m.do === 'pan') pan(m.dx, m.dy); else if (m.do === 'zoom') zoom(m.factor, m.x, m.y); else pick(m.x, m.y); });
  // 面板裡用到的按鍵留在面板裡，不會同時操作主角；其他按鍵（例如地圖鍵 M）照樣交給遊戲
  const arrows = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] };
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const all = [shut, ...list.children, ...tools.children].filter((b) => !b.disabled && !b.hidden), i = all.indexOf(document.activeElement);
      e.preventDefault(); all[i < 0 ? (e.shiftKey ? all.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    } else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (arrows[e.key]) { e.preventDefault(); pan(...arrows[e.key]); }
    else if (e.key === '+' || e.key === '=') zoom(STEP); else if (e.key === '-') zoom(1 / STEP);
    else if (e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation();
  });
  root.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  // 轉向或改變視窗大小：正中的點與放大程度不變
  addEventListener('resize', () => { if (!isOpen()) return; const w = size().width; stale = true; show(F.hold({ ...view, span: view.span * w / shown }, widest())); shown = w; });

  return {
    open, close, zoom, pan, go, choose,
    toggle: (on = !isOpen()) => (on ? open() : close()),
    /** 標記或底圖變了 */
    refresh({ base: again = false } = {}) { if (again) stale = true; if (!isOpen()) return; fill(); raf ||= requestAnimationFrame(() => draw()); },
    get isOpen() { return isOpen(); }, get view() { return view && { ...view }; }, get labels() { return last.labels; }, get marks() { return last.places; }, get hero() { return last.hero; },
    pointAt: (u, v) => pointAt(view, u, v, size()),
    parts: { canvas, list, close: shut, goal, tools, side, buttons },
  };
}
export { INK };
