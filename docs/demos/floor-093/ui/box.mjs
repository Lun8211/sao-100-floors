// 換花燈時打開的木箱：六格，每一格刻著記號，亮著的還有花瓣。玩家挑和窗台上一樣的那一格（規則在 quest/marks.mjs）。
// 鍵盤用數字鍵、方向鍵加 F；滑鼠與手指直接點。回傳選了第幾格，close() 之後回傳 null
import { pathOf } from '../quest/marks.mjs';
const KEYS = new Set(['KeyF', 'KeyJ', 'Enter', 'NumpadEnter', 'Space']),
  COLS = 3;

export function createBox({ t }) {
  const box = document.createElement('div');
  box.id = 'box';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.innerHTML = '<div class="case"><p></p><div class="cells"></div></div>';
  document.body.append(box);
  const head = box.querySelector('p'),
    grid = box.querySelector('.cells');
  let done = null,
    since = 0,
    back = 0;
  const finish = v => {
      const f = done;
      done = null;
      f?.(v);
    },
    fresh = () => performance.now() - since < 280,
    all = () => [...grid.children];
  for (const k of ['pointerdown', 'touchstart', 'mousedown', 'click']) box.addEventListener(k, e => e.stopPropagation(), { passive: true });
  const key = e => {
    if (box.hidden || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = /^(Digit|Numpad)([1-6])$/.exec(e.code),
      step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -COLS, KeyW: -COLS, ArrowDown: COLS, KeyS: COLS }[e.code],
      b = all(),
      i = b.indexOf(document.activeElement);
    if (step) {
      // 往那個方向找下一格還有花瓣的
      for (let k = i + step; k >= 0 && k < b.length; k += step)
        if (!b[k].disabled) {
          b[k].focus();
          break;
        }
    } else if (n) b[n[2] - 1]?.click();
    else if (KEYS.has(e.code)) !e.repeat && b[i]?.click();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  addEventListener('keydown', key, true);
  return {
    get open() {
      return !box.hidden;
    },
    // cells：[{ mark, full }]（marks.mjs 的 cells()）
    pick(cells) {
      finish(null);
      // 剛拿錯的提醒要留著，不要馬上蓋掉
      if (box.hidden) head.textContent = t('q.box');
      box.setAttribute('aria-label', t('q.box'));
      grid.replaceChildren(
        ...cells.map((c, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.disabled = !c.full;
          b.dataset.mark = c.mark;
          b.setAttribute('aria-label', t('q.cell', { n: i + 1 }));
          b.innerHTML = `<svg viewBox="-14 -6 128 112" aria-hidden="true"><path d="${pathOf(c.mark)}"/></svg><i>${i + 1}</i>`;
          b.onclick = () => !fresh() && finish(i);
          return b;
        }),
      );
      box.hidden = false;
      document.body.classList.add('talking');
      since = performance.now();
      all().find(b => !b.disabled)?.focus({ preventScroll: true });
      return new Promise(r => (done = r));
    },
    // 拿錯了：那一格晃一下，標題換成一句提醒
    shake(i, text) {
      const b = all()[i];
      if (!b) return;
      head.textContent = text;
      clearTimeout(back);
      back = setTimeout(() => (head.textContent = t('q.box')), 1500);
      b.classList.remove('no');
      void b.offsetWidth;
      b.classList.add('no');
    },
    close() {
      box.hidden = true;
      if (document.querySelector('#talk')?.hidden !== false) document.body.classList.remove('talking');
      finish(null);
    },
  };
}
