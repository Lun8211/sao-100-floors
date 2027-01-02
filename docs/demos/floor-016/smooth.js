// 讓慢的裝置也順：自動畫質與解析度、載入進度、跳過登入、幀率顯示。兩層共用同一份寫法。
// ai_assisted: true，human_reviewed: false。動態解析度與幀率用共用模組（S25、S38）。
import { createDynres } from '../../shared/dynres/dynres.js';
import { createFpsMeter, fpsOn } from '../../shared/fps-meter/fps-meter.js';

const $ = id => document.getElementById(id);

/** 瀏覽器沒有用到顯示卡，全靠處理器算圖 */
export function software(renderer) {
  const gl = renderer.getContext(); let name = String(gl.getParameter(gl.RENDERER) || '');
  if (/^webkit/i.test(name)) { const x = gl.getExtension('WEBGL_debug_renderer_info'); if (x) name = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || ''); }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** 自動畫質：連續低於 30 幀就降為流暢；流暢還是慢，再逐步降低解析度，順了會慢慢調回。玩家自己選了畫質就完全不動 */
export function createPace({ off, start, soft, apply, rescale, lowered }) {
  let tier = soft ? 'low' : start, slow = 0, stall = 0; const res = createDynres({ high: 36, low: 24, floor: .6, pause: 4000, apply: rescale });
  return {
    get tier() { return tier; }, get scale() { return off() ? 1 : res.scale * (soft ? .5 : 1); },
    watch(now, sec) {
      if (off() || document.hidden) return; if (sec > .5) { if (++stall < 3) return; } else stall = 0; // 偶爾卡一下不算，連續才算
      if (tier === 'low') { res.sample(now, sec * 1e3); return; }
      slow = sec > .034 ? slow + sec * (sec > .1 ? 3 : 1) : Math.max(0, slow - sec * 2); if (slow > 5) { tier = 'low'; res.reset(now); apply(); lowered(); }
    },
  };
}

/** 讓出一次，瀏覽器才有空把進度畫出來；分頁在背景時不會等 */
export const breathe = () => new Promise(r => { const t = setTimeout(r, 80); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });
/** 載入進度，k 為 0 到 1 */
export function progress(k) { const b = $('load-bar'), n = Math.round(k * 100); if (!b) return breathe(); b.classList.add('on'); b.setAttribute('aria-valuenow', n); b.firstElementChild.style.transform = `scaleX(${k})`; $('load-pct').textContent = n + '%'; return breathe(); }

/** 登入畫面的按鍵：Esc 隨時跳過；填完名字後的過場，Enter 與空白鍵也能跳過 */
export function loginKeys(text) {
  const skip = document.querySelector('.sao-ls-skip'); let used = ''; if (skip && text) skip.textContent = text; const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  const down = e => {
    if (used) { if (e.code === used) stop(e); return; } // 按著不放，別讓同一個鍵接著打開選單
    const box = document.querySelector('.sao-ls-overlay'); if (!box || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const asking = box.querySelector('.sao-ls-login.show'), go = ['Enter', 'NumpadEnter', 'Space'].includes(e.code);
    if (e.code === 'Escape' || (go && !asking)) { used = e.code; stop(e); skip.click(); } else if (go && e.code !== 'Space' && !e.target.closest?.('input,button')) { stop(e); box.querySelector('#sao-ls-submit')?.click(); }
  };
  const up = e => { if (used && e.code === used) end(); }, end = () => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); };
  addEventListener('keydown', down, true); addEventListener('keyup', up, true); return () => { if (!used) end(); };
}

/** 幀率顯示：選單開關，或網址加 ?fps=1 */
export function createFps(scale) {
  let meter = null; return { tick(now) { meter?.tick(now); }, get on() { return !!meter; }, asked: fpsOn(location.search), set(on) { if (on === !!meter) return; if (on) meter = createFpsMeter({ search: '?fps=1', getScale: scale }); else { meter.dispose(); meter = null; } } };
}
