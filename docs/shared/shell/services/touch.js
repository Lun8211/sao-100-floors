// 樓層模組的觸控操作：用共用觸控 HUD（aincrad-hud）把動作送進樓層交出的 dispatch。
// 樓層不用另外寫觸控；嵌入的舊頁照舊用自己的介面。
// HUD 和橋接器的程式只在觸控裝置上、真的有場景要接時才下載。

const HUD_CSS = new URL('../../aincrad-hud/hud.css', import.meta.url).href;
const INTERACT_LABEL = ['互動', 'Interact'];

async function defaultLoad() {
  const [hud, bridge] = await Promise.all([
    import('../../aincrad-hud/hud.js'),
    import('../../aincrad-hud/action-bridge.js'),
  ]);
  return { createTouchHud: hud.createTouchHud, createActionBridge: bridge.createActionBridge };
}

// 看主要指標而不是有沒有觸控點：有觸控螢幕的筆電若開 HUD，鋪滿畫面的觸控層會蓋掉場景的滑鼠操作
const defaultIsTouchDevice = () => globalThis.matchMedia?.('(pointer: coarse)').matches === true
  || new URLSearchParams(globalThis.location?.search).get('touch') === '1';

// HUD 一直顯示的 FPS 和輸入延遲是給開發看的，但它沒有關掉的選項，只能照內部類別名稱藏起來；
// HUD 若改了這個名稱，讀數會再出現。網址有 hudDebug=1 時保留。
function hideReadout(hud) {
  if (new URLSearchParams(globalThis.location?.search).get('hudDebug') === '1') return;
  const readout = hud.el.querySelector?.('.th-stats');
  if (readout) readout.style.display = 'none';
}

export function createTouchService({
  log = console,
  onSystemMenu,
  isSceneActive = () => true,
  load = defaultLoad,
  isTouchDevice = defaultIsTouchDevice,
  doc = globalThis.document,
  minimap = () => true,
} = {}) {
  const bindings = new Set(); // 目前還沒解除的場景
  let loading = null;
  let styling = null;

  // 「現在有沒有掛著觸控介面」：有場景的介面建好了就是 true，包括選單開著、換層時暫時藏起來的時候。
  // 值變了才通知，通知時先複製名單，訂閱者出錯只記警告
  const hudSubs = new Set();
  let hudPresent = false;
  function refreshPresent() {
    const next = [...bindings].some((b) => b.hasHud());
    if (next === hudPresent) return;
    hudPresent = next;
    for (const fn of [...hudSubs]) {
      if (!hudSubs.has(fn)) continue; // 通知途中被取消的不再呼叫
      try { fn({ present: hudPresent }); } catch (err) { log.warn?.('[shell] 觸控介面狀態的訂閱者出錯', err); }
    }
  }
  const touchHud = {
    get present() { return hudPresent; },
    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      hudSubs.add(fn);
      return () => { hudSubs.delete(fn); };
    },
  };

  function loadOnce() {
    styling ??= new Promise((resolve, reject) => {
      const request = (retry) => {
        const link = doc.createElement('link');
        link.rel = 'stylesheet';
        link.href = HUD_CSS;
        link.onload = () => resolve();
        link.onerror = () => {
          link.remove();
          if (!retry && bindings.size) request(true);
          else reject(new Error('HUD stylesheet failed to load'));
        };
        doc.head.append(link);
      };
      request(false);
    }).catch((err) => { styling = null; throw err; });
    loading ??= load().catch((err) => { loading = null; throw err; }); // 載入失敗下次再試
    return Promise.all([loading, styling]).then(([modules]) => modules);
  }

  // 「顯示小地圖」設定交給 HUD。樓層有放小地圖進 HUD 時才看得到差別
  function applyMinimap(hud, on) {
    try {
      if (typeof hud.showMinimap !== 'function') { log.warn?.('[shell] 觸控介面沒有小地圖開關'); return; }
      hud.showMinimap(!!on());
    } catch (err) {
      log.error('[shell] 設定小地圖顯示時出錯', err);
    }
  }

  function attach({ dispatch, reset, getInteractTarget } = {}) {
    if (!isTouchDevice()) return Object.assign(() => {}, { tick() {} });

    let hud = null;
    let target;                 // HUD 上現在登記的互動目標
    let detached = false;       // 之後不再送動作
    let closed = false;         // HUD 拆完，之後連重設也不送
    let targetFailed = false;

    // 給橋接器的接收端：場景的錯誤不能往外傳到指標事件裡
    const adapter = {
      dispatch(event) {
        if (detached || !isSceneActive()) return 'rejected';
        try {
          // 複製一份再加欄位，不改橋接器送來的原物件；樓層靠 source 分得出動作是觸控來的，
          // 觸控沒有「滑鼠鎖在畫布上」這回事，pointerLocked 一律是 false
          const forScene = { ...event, source: 'touch', pointerLocked: false };
          if (event.id === 'ui.back') {
            if (hud?.editing) return 'accepted'; // 調整按鍵位置時由編輯畫面的「完成」離開
            // 先給樓層，樓層沒接手（回覆不是 'accepted'，或丟出錯誤）才開系統選單，和桌面一致
            let handled = false;
            try {
              handled = dispatch(forScene) === 'accepted';
            } catch (err) {
              log.error('[shell] 觸控動作處理出錯', err);
            }
            if (!handled) onSystemMenu?.('touch');
            return 'accepted';
          }
          return dispatch(forScene);
        } catch (err) {
          log.error('[shell] 觸控動作處理出錯', err);
          return 'rejected';
        }
      },
      reset(reason) {
        if (closed) return;
        try { reset?.(reason); } catch (err) { log.error('[shell] 觸控輸入清理失敗', err); }
      },
    };

    const binding = {
      // 可以進編輯畫面的 HUD；還在下載、已卸載、或 HUD 沒有這個功能時是 null
      editor: () => (typeof hud?.editLayout === 'function' ? hud : null),
      hasHud: () => hud !== null,
      setMinimap(on) { if (hud) applyMinimap(hud, () => on); },
      show(value) {
        if (!hud) return;
        if (!value) {
          // 編輯畫面畫在 HUD 上，先結束編輯，免得留在藏起來的介面裡
          if (hud.editing) {
            try { hud.editLayout?.(false); } catch (err) { log.error('[shell] 結束按鍵位置編輯時出錯', err); }
          }
          hud.reset('inactive'); // 清掉按住的手指和橋接器的狀態，場景會收到 reset
        }
        // 用 visibility 而不是 display：藏著時版面仍量得到尺寸，互動提示的位置才算得對
        hud.el.style.visibility = value ? '' : 'hidden';
      },
      detach() {
        if (detached) return;
        detached = true;
        bindings.delete(binding);
        try { hud?.destroy(); } catch (err) { log.error('[shell] 觸控介面卸載出錯', err); }
        closed = true;
        hud = null;
        refreshPresent();
      },
      tick() {
        if (!hud) return;
        let next;
        try {
          next = getInteractTarget?.() ?? undefined; // null 也當作沒有目標
        } catch (err) {
          if (!targetFailed) log.error('[shell] 取得互動目標出錯', err); // 每幀都會呼叫，只記一次
          targetFailed = true;
        }
        if (next === target) return;
        if (target !== undefined) hud.unregisterInteract(target);
        if (next !== undefined) hud.registerInteract({ id: next, label: INTERACT_LABEL });
        target = next;
      },
    };
    bindings.add(binding);

    loadOnce().then(({ createTouchHud, createActionBridge }) => {
      if (detached) return;
      // 閃避鍵用方案 a（和桌面一致）：按下不先送 tap，樓層沒有閃避時長按衝刺也不會讓鍵變淡
      hud = createTouchHud({ bridge: createActionBridge(adapter, { scheme: 'a' }), root: doc.body });
      try {
        hideReadout(hud);
        applyMinimap(hud, minimap);
        // 換層中就建好的 HUD 先藏著，等場景拿到操作再顯示
        if (!isSceneActive()) hud.el.style.visibility = 'hidden';
      } finally {
        refreshPresent(); // 介面已經建好，後面的設定出錯也不改變這件事
      }
    }).catch((err) => log.error('[shell] 觸控介面載入失敗', err));

    return Object.assign(() => binding.detach(), { tick: () => binding.tick() });
  }

  const editableHud = () => {
    for (const b of bindings) { const hud = b.editor(); if (hud) return hud; }
    return null;
  };

  return {
    attach,
    touchHud,
    get layoutEditable() { return !!editableHud(); },
    get layoutEditing() { return !!editableHud()?.editing; },
    // 打開 HUD 內建的按鍵位置編輯畫面；位置由 HUD 自己存。場景沒在操作時不開
    editLayout() {
      const hud = editableHud();
      if (!hud || !isSceneActive()) return false;
      try {
        hud.editLayout(true);
        return true;
      } catch (err) {
        log.error('[shell] 打開按鍵位置編輯時出錯', err);
        return false;
      }
    },
    setActive(active) { for (const b of bindings) b.show(active); },
    setMinimap(on) { for (const b of bindings) b.setMinimap(on); },
    dispose() { for (const b of [...bindings]) b.detach(); },
  };
}
