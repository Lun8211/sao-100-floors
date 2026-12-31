// 語言偏好與玩家進度分開。呼叫端可以注入儲存與網址，方便離線使用和測試。
export function resolveLocale(bundles, candidates, fallback = 'zh-Hant') {
  const locales = Object.keys(bundles);
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const locale = candidate.toLowerCase();
    const exact = locales.find(key => key.toLowerCase() === locale);
    if (exact) return exact;
    const language = locale.split('-')[0];
    const variants = locales.filter(key => key.toLowerCase().split('-')[0] === language);
    if (variants.length === 1) return variants[0];
  }
  return fallback;
}

export function interpolate(text, variables = {}) {
  return text.replace(/\{(\w+)\}/g, (token, key) =>
    variables && Object.hasOwn(variables, key) ? String(variables[key]) : token);
}

export function createI18n({
  bundles, fallback = 'zh-Hant', search = globalThis.location?.search, preference,
  browserLanguages = globalThis.navigator?.languages ?? [], storage,
  storageKey = 'aincrad.locale.v1', onMissing,
}) {
  if (!Object.hasOwn(bundles, fallback)) throw new TypeError('Missing fallback locale');
  const getStorage = () => storage === undefined ? globalThis.localStorage : storage;
  let saved;
  try { saved = getStorage()?.getItem(storageKey); } catch { /* 仍可在此分頁切換 */ }
  const params = new URLSearchParams(search);
  let locale = resolveLocale(bundles, [params.get('lang'), preference, saved, ...browserLanguages], fallback);
  const listeners = new Set();
  const missing = new Set();
  const t = (key, variables) => {
    const active = bundles[locale];
    const base = bundles[fallback];
    const value = (Object.hasOwn(active, key) && active[key]) || (Object.hasOwn(base, key) && base[key]);
    if (typeof value === 'string' && value) return interpolate(value, variables);
    if (!missing.has(key)) {
      missing.add(key);
      onMissing?.(key);
    }
    return '';
  };
  function setLocale(next, { persist = true } = {}) {
    const resolved = resolveLocale(bundles, [next], null);
    if (!resolved) return false;
    if (persist) {
      try { getStorage()?.setItem(storageKey, resolved); } catch { /* 目前分頁仍會更新 */ }
    }
    if (resolved === locale) return false;
    locale = resolved;
    for (const listener of [...listeners]) if (listeners.has(listener)) listener(locale);
    return true;
  }
  function apply(root = globalThis.document) {
    if (!root) return;
    for (const [attribute, target] of [['data-i18n', 'textContent'], ['data-i18n-title', 'title'], ['data-i18n-label', 'aria-label'], ['data-i18n-placeholder', 'placeholder']]) {
      const selector = '[' + attribute + ']';
      const nodes = root.matches?.(selector) ? [root, ...root.querySelectorAll(selector)] : root.querySelectorAll(selector);
      for (const node of nodes) {
        const value = t(node.getAttribute(attribute));
        if (target === 'aria-label') node.setAttribute(target, value);
        else node[target] = value;
      }
    }
    if (root.documentElement) root.documentElement.lang = locale;
  }
  return {
    get locale() { return locale; }, t, setLocale, apply,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
