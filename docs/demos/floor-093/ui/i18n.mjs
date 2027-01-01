// 介面雙語（接入索引 S07）。語言優先序：網址 ?lang= ＞ 偏好 ＞ 預設 zh-Hant。
// 缺英文時顯示中文；兩種語言都沒有的鍵是程式錯誤，畫面留空並寫進 Console，不把鍵名顯示給玩家。
import zh from '../i18n/zh-Hant.mjs';
import en from '../i18n/en.mjs';

export const LANGS = { 'zh-Hant': zh, en };
export const DEFAULT_LANG = 'zh-Hant';

// search 是 location.search，pref 是偏好裡存的語言
export function pickLang(search = '', pref = null) {
  const q = new URLSearchParams(search).get('lang');
  for (const v of [q, pref]) if (v && Object.hasOwn(LANGS, v)) return v;
  return DEFAULT_LANG;
}

// {name} 換成 vars.name
export const fill = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

export function createI18n(lang = DEFAULT_LANG) {
  let cur = LANGS[lang] ? lang : DEFAULT_LANG;
  const t = (key, vars) => {
    const s = LANGS[cur][key] ?? zh[key];
    if (s === undefined) { console.warn(`[floor-093] 缺少字串：${key}`); return ''; }   // sd-api §4：英文沒有就用中文，兩邊都沒有回空字串並警告
    return vars ? fill(s, vars) : s;
  };
  // 把 [data-i18n="鍵"] 的文字、[data-i18n-title] 的提示換成目前語言
  const apply = (root = document) => {
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
    if (root === document) document.documentElement.lang = cur;
  };
  return { t, apply, get lang() { return cur; }, set lang(v) { if (LANGS[v]) cur = v; } };
}
