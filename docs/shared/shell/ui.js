// 主程式的最上層介面：啟動畫面、系統選單、錯誤畫面與提示。
// 系統選單用共用選單（aincrad-ui），轉接在 menu.js；其他的雛形自己畫。

import { createShellMenu } from './menu.js';

const $ = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids) el.append(k);
  return el;
};

// menuLib：測試時換掉共用選單；log：訂閱者出錯時記警告，沒給就用 console
// inertTargets：回傳錯誤畫面顯示時要鎖住的元素（場景的容器、觸控介面…）。每次顯示時才呼叫，所以後來新建的也鎖得到
export function createShellUi({ root, menuLib, log = console, inertTargets, locale }) {
  const splash = $('div', { class: 'shell-splash', role: 'status' }, $('div', { class: 'ring' }), $('p', { class: 'msg' }, '主程式啟動中…'));
  const toast = $('div', { class: 'shell-toast', 'aria-live': 'polite' });
  const menuBtn = $('button', { class: 'shell-menu-btn', type: 'button', 'aria-label': '系統選單' }, '☰');
  const labelMenu = () => menuBtn.setAttribute('aria-label', locale.t('common.menu.label'));
  if (locale) {
    labelMenu();
    locale.subscribe(labelMenu);
  }
  root.append(splash, toast, menuBtn);
  const shellMenu = createShellMenu({ root, lib: menuLib, locale });

  let handlers = {};
  let errorShown = false; // 有按鈕的畫面現在在畫面上；過場、收起、清掉錯誤都會讓它變假

  // 讀不到原進度的說明和場景短訊息各自到期。短訊息彼此仍以最後一筆為準。
  const storageToast = { timer: 0, text: '' };
  const sceneToast = { timer: 0, text: '' };
  const renderToast = () => {
    const saved = storageToast.text;
    const scene = sceneToast.text;
    if (!saved && !scene) { toast.classList.remove('on'); return; }
    // 只供檢視的文字也可能已經在讀檔說明裡，不重複顯示。
    toast.textContent = saved && scene && !saved.includes(scene) ? saved + '　' + scene : saved || scene;
    toast.classList.add('on');
  };
  const showToast = (text, ms = 2200, { storage = false } = {}) => {
    const item = storage ? storageToast : sceneToast;
    const value = String(text);
    clearTimeout(item.timer);
    item.text = value;
    item.timer = setTimeout(() => { item.text = ''; renderToast(); }, ms);
    renderToast();
  };

  // 選單開關的通知：只在開或關真的變了才通知，進子頁、換分頁不算
  const menuListeners = new Set();
  let notifiedOpen = false;
  const notifyMenu = () => {
    const open = shellMenu.isOpen;
    if (open === notifiedOpen) return;
    notifiedOpen = open;
    for (const fn of [...menuListeners]) {
      if (!menuListeners.has(fn)) continue; // 這一輪裡已經被解除的不再呼叫
      try { fn({ open }); } catch (err) { log.warn?.('[shell] 選單開關的訂閱者出錯', err); }
    }
  };

  // 錯誤畫面蓋著時，後面的東西不能操作也不能取得焦點。離開錯誤畫面的每一個出口都要解鎖，
  // 漏掉的話整個畫面會變成不能操作
  // 錯誤畫面要蓋過登入遮罩時（error 的 top 選項）：主程式介面加一個類別，樣式在 index.html
  const TOP_CLASS = 'shell-ui-top';
  const setTop = (on) => { if (on) root.classList.add(TOP_CLASS); else root.classList.remove(TOP_CLASS); };
  let errorRevision = 0;
  const locked = new Set();
  const lockBackground = () => {
    let targets = [];
    try { targets = inertTargets?.() ?? []; } catch (err) { log.warn?.('[shell] 找不到要鎖住的背景', err); }
    for (const el of [...targets, menuBtn]) {
      if (!el || locked.has(el)) continue;
      el.inert = true;
      locked.add(el);
    }
  };
  const unlockBackground = () => {
    for (const el of locked) el.inert = false;
    locked.clear();
  };

  // 錯誤畫面上的焦點留在按鈕之間：最後一顆按 Tab 回第一顆，第一顆按 Shift+Tab 到最後一顆
  splash.addEventListener('keydown', (e) => {
    if (e.code !== 'Tab' && e.key !== 'Tab') return;
    const buttons = [...splash.querySelectorAll('button')];
    if (!buttons.length) return;
    const at = buttons.indexOf(document.activeElement);
    if (e.shiftKey ? at <= 0 : at === buttons.length - 1) {
      e.preventDefault();
      buttons[e.shiftKey ? buttons.length - 1 : 0].focus();
    }
  });

  menuBtn.addEventListener('click', () => (shellMenu.isOpen ? handlers.onResume?.() : handlers.onMenu?.('button')));

  return {
    setHandlers(h) { handlers = h; shellMenu.setHandlers(h); },
    splash(text) { errorShown = false; unlockBackground(); setTop(false); splash.hidden = false; splash.querySelector('.ring').hidden = false; splash.querySelector('.msg').textContent = text; },
    hideSplash() { errorShown = false; unlockBackground(); setTop(false); splash.hidden = true; },
    // 畫面上現在是不是有按鈕的畫面（錯誤、還在等的提示都算）：場景呼叫過場時，主程式用它判斷不能蓋掉
    get errorShown() { return errorShown; },
    // top: true 時，錯誤畫面蓋到比登入遮罩更上面（登入模組是別人的，遮罩層級比主程式介面高）；其他錯誤畫面維持原本的層級
    // busy: true 是載入或寫入其實還在進行的提示（載入太久、寫太久）：轉圈留著；沒給或是假的，轉圈藏起來（其他有按鈕的畫面都是這樣）
    error(text, actions = [], { top = false, busy = false, retryDraw = top || busy } = {}, onFocusError) {
      // 先解析動作清單，格式錯誤保留原本的拒絕行為。DOM 例外則以仍在畫面上的內容為準。
      const revision = ++errorRevision;
      const previous = errorShown;
      const wasHidden = splash.hidden;
      const wasTop = root.classList.contains?.(TOP_CLASS) ?? false;
      const wasLocked = new Set(locked);
      errorShown = true; // 移除焦點會同步觸發 focusout，整段都要擋住場景的過場。
      let specs;
      try {
        specs = actions.map(([label, fn, { back } = {}]) => ({ label, fn, back }));
      } catch (err) {
        if (revision === errorRevision) errorShown = false;
        throw err;
      }
      let buttons;
      for (let attempt = 0; ; attempt++) {
        try {
          buttons = specs.map(({ label, fn, back }) => $('button', {
            type: 'button', on: { click: fn },
            ...(back ? { 'data-back': '' } : {}),
          }, label));
          const message = $('span', {}, text);
          lockBackground();
          setTop(top);
          splash.hidden = false;
          splash.querySelector('.msg').replaceChildren(message, ...buttons);
          break;
        } catch (err) {
          // 畫面已經被接手，不能撤掉別人的鎖或把舊按鈕帶回來。
          if (revision !== errorRevision || !errorShown) throw err;
          // 沒有可以返回的畫面時，只重畫一次。不再執行換層、寫入或按鈕的動作。
          if (retryDraw && !previous && attempt === 0) continue;
          errorShown = previous;
          for (const el of locked) {
            if (wasLocked.has(el)) continue;
            try { el.inert = false; locked.delete(el); } catch { /* 保留原例外 */ }
          }
          try { splash.hidden = wasHidden; } catch { /* 保留原例外 */ }
          try { setTop(wasTop); } catch { /* 保留原例外 */ }
          throw err;
        }
      }
      // 內容已換好。轉圈圖示出錯不能讓控制器退回舊畫面號碼。
      try { splash.querySelector('.ring').hidden = !busy; } catch (err) {
        try { log.warn?.('[shell] 更新轉圈圖示失敗', err); } catch { /* 保留新按鈕 */ }
      }
      try {
        buttons[0]?.focus(); // 只用鍵盤的玩家按 Enter 就能操作
      } catch (err) {
        if (!onFocusError) { errorShown = false; throw err; }
        onFocusError(err);
      }
    },
    clearError() { errorShown = false; unlockBackground(); setTop(false); splash.querySelector('.ring').hidden = false; },
    openMenu(state) { shellMenu.open(state); notifyMenu(); },
    closeMenu() { shellMenu.close(); notifyMenu(); },
    onMenuChange(fn) {
      if (typeof fn !== 'function') return () => {};
      menuListeners.add(fn);
      return () => { menuListeners.delete(fn); };
    },
    backMenu() { return shellMenu.back(); },
    saveChanged() { shellMenu.saveChanged(); },
    get menuOpen() { return shellMenu.isOpen; },
    toast: showToast,
  };
}
