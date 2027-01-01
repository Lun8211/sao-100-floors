// 語言偏好與玩家進度分開。呼叫端可以注入儲存與網址，方便離線使用和測試。
export function resolveLocale(bundles, candidates, fallback = 'zh-Hant') {
  const locales = Object.keys(bundles);
  const findExact = (tag) => locales.find(key => key.toLowerCase() === tag);
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const locale = candidate.trim().replaceAll('_', '-').toLowerCase();
    if (!locale) continue;
    const exact = findExact(locale);
    if (exact) return exact;
    const parts = locale.split('-');
    const language = parts[0];
    if (language === 'zh') {
      const subtags = parts.slice(1);
      const isHans = subtags.some(s => s === 'hans' || s === 'cn' || s === 'sg' || s === 'my');
      const isHant = subtags.some(s => s === 'hant' || s === 'tw' || s === 'hk' || s === 'mo');
      if (isHans) {
        const hans = findExact('zh-hans');
        if (hans) return hans;
        continue;
      }
      if (isHant) {
        const hant = findExact('zh-hant');
        if (hant) return hant;
        continue;
      }
      const hant = findExact('zh-hant');
      if (hant) return hant;
    }
    const variants = locales.filter(key => key.toLowerCase().split('-')[0] === language);
    if (variants.length === 1) return variants[0];
  }
  return fallback;
}

export function interpolate(text, variables = {}) {
  return text.replace(/\{(\w+)\}/g, (token, key) =>
    variables && Object.hasOwn(variables, key) && variables[key] != null ? String(variables[key]) : token);
}

export function createI18n({
  bundles, fallback = 'zh-Hant', search = globalThis.location?.search, preference,
  browserLanguages, storage,
  storageKey = 'aincrad.locale.v1', onMissing,
}) {
  if (!Object.hasOwn(bundles, fallback)) throw new TypeError('Missing fallback locale');
  const getStorage = () => storage === undefined ? globalThis.localStorage : storage;
  let saved;
  try { saved = getStorage()?.getItem(storageKey); } catch { /* 仍可在此分頁切換 */ }
  const params = new URLSearchParams(search);
  const detected = browserLanguages ?? (
    globalThis.navigator?.languages?.length
      ? globalThis.navigator.languages
      : (globalThis.navigator?.language ? [globalThis.navigator.language] : [])
  );
  let locale = resolveLocale(bundles, [params.get('lang'), preference, saved, ...detected], fallback);
  const listeners = new Set();
  const missing = new Set();
  let notifyGen = 0;
  const t = (key, variables) => {
    const active = bundles[locale];
    const base = bundles[fallback];
    const primary = Object.hasOwn(active, key) && typeof active[key] === 'string' && active[key] ? active[key] : null;
    const secondary = Object.hasOwn(base, key) && typeof base[key] === 'string' && base[key] ? base[key] : null;
    const value = primary ?? secondary;
    if (value) return interpolate(value, variables);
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
    const gen = ++notifyGen;
    for (const listener of [...listeners]) {
      if (gen !== notifyGen) break;
      if (listeners.has(listener)) listener(locale);
    }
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
