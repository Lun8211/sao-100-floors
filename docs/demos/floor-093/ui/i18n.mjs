// 介面雙語（接入索引 S07）。語言優先序：網址 ?lang= ＞ 偏好 ＞ 預設 zh-Hant。
// 缺英文時顯示中文；兩種語言都沒有的鍵是程式錯誤，畫面留空並寫進 Console，不把鍵名顯示給玩家。
import zh from '../i18n/zh-Hant.mjs';
import en from '../i18n/en.mjs';
import { createI18n as createSharedI18n, interpolate, resolveLocale } from '../../../shared/i18n/i18n.mjs';

export const LANGS = { 'zh-Hant': zh, en };
export const DEFAULT_LANG = 'zh-Hant';

// search 是 location.search，pref 是偏好裡存的語言
export function pickLang(search = '', pref = null) {
  const q = new URLSearchParams(search).get('lang');
  return resolveLocale(LANGS, [q, pref], DEFAULT_LANG);
}

// {name} 換成 vars.name
export const fill = interpolate;

export function createI18n(lang = DEFAULT_LANG) {
  const runtime = createSharedI18n({
    bundles: LANGS, preference: lang, search: '', browserLanguages: [], storage: null,
    onMissing: key => console.warn(`[floor-093] 缺少字串：${key}`),
  });
  return {
    t: runtime.t, apply: runtime.apply,
    get lang() { return runtime.locale; },
    set lang(value) { runtime.setLocale(value, { persist: false }); },
  };
}
