// s54-ui-skin.js — S54 介面風格接入：共用 ui-skin 兩款外觀（white 白色浮列／holo 全息投影），
// 切換開關放主選單「其他」列，選擇分層記住（aincrad-ui.skin.v1.007），?skin=holo 只預覽。
// 本層主選單是自製 #f007Menu，字色橋接在 index.html 的 [data-ui-skin] 規則（--us-* 變數）；
// S02 選單由模組自動換外觀，載入失敗保留原外觀（ready=false 時移除開關）。
import { createUiSkin } from '../../shared/ui-skin/skin.js';

// 本層主色：white 用沃爾普塔金飾金，holo 用海水青，兩款都配深色字。
export const SKIN_ACCENT = { white: '#d9a441', holo: '#63cdf2' };

export function initS54UiSkin() {
  const lang = window.__F007_MENU__?.lang === 'en' ? 'en' : 'zh';
  const skin = createUiSkin({ accent: SKIN_ACCENT, floor: 7, lang, lean: false });
  const host = document.querySelector('#f007Menu .other');
  const box = document.getElementById('f007MenuNotesBox');
  if (host && box && !document.getElementById('f007SkinLine')) {
    const wrap = document.createElement('div');
    wrap.id = 'f007SkinLine';
    wrap.innerHTML = skin.control();
    host.insertBefore(wrap, box);
    skin.ready.then((ok) => { if (!ok) wrap.remove(); });
  }
  window.__F007_S54__ = skin;
  return skin;
}
