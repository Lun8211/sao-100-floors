import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, interpolate, resolveLocale } from '../i18n.mjs';
import { COMMON_BUNDLES, COMMON_LOCALES } from '../common.mjs';

const bundles = { 'zh-Hant': { message: '你好 {name}', backup: '備用' }, en: { message: 'Hello {name}' } };

test('query overrides preference, storage, and browser languages in priority order', () => {
  const storage = { getItem: () => 'zh-Hant' };
  assert.equal(createI18n({ bundles, search: '?lang=en-GB', preference: 'zh-Hant', storage }).locale, 'en');
  assert.equal(createI18n({ bundles, search: '?lang=xx', preference: 'en', storage }).locale, 'en');
  assert.equal(createI18n({ bundles, search: '?lang=xx', browserLanguages: ['en-US'], storage }).locale, 'zh-Hant');
  assert.equal(createI18n({ bundles, search: '', browserLanguages: ['en_US'], storage: null }).locale, 'en');
  assert.equal(createI18n({ bundles, search: '', browserLanguages: ['  zh_TW  '], storage: null }).locale, 'zh-Hant');
  assert.equal(createI18n({ bundles, search: '', browserLanguages: ['zh-CN', 'en'], storage: null }).locale, 'en');
  assert.equal(resolveLocale({ ...bundles, 'zh-Hans': { message: '你好' } }, ['zh-TW', 'en']), 'zh-Hant');
  assert.equal(resolveLocale({ ...bundles, 'zh-Hans': { message: '你好' } }, ['zh-CN', 'en']), 'zh-Hans');
  assert.equal(resolveLocale({ ...bundles, 'zh-Hans': { message: '你好' } }, ['zh', 'en']), 'zh-Hant');
  assert.throws(() => createI18n({ bundles, fallback: 'fr', storage: null }), TypeError);
});

test('interpolate handles nullish, falsy primitives, prototype keys, and single-pass replacement', () => {
  assert.equal(interpolate('Hi {name} #{n} {ok} {missing} {toString} {a}', {
    name: undefined, n: 0, ok: false, a: '{b}', b: 'boom',
  }), 'Hi {name} #0 false {missing} {toString} {b}');
  assert.equal(interpolate('Null {x}', { x: null }), 'Null {x}');
});

test('blocked storage still updates a mounted UI, covers data-i18n-* attrs, and guards re-entrancy', () => {
  const saved = [];
  const storage = { getItem() { throw Error('blocked'); }, setItem(k, v) { saved.push([k, v]); throw Error('blocked'); } };
  const i18n = createI18n({ bundles, search: '', browserLanguages: [], storage });
  const observed = [];
  const attrNodes = {
    '[data-i18n]': [{ getAttribute: () => 'message', textContent: '' }],
    '[data-i18n-title]': [{ getAttribute: () => 'backup', title: '' }],
    '[data-i18n-label]': [{ getAttribute: () => 'backup', setAttribute(k, v) { this[k] = v; } }],
    '[data-i18n-placeholder]': [{ getAttribute: () => 'backup', placeholder: '' }],
  };
  const root = {
    documentElement: {},
    matches: (sel) => sel === '[data-i18n]',
    getAttribute: () => 'backup',
    textContent: '',
    querySelectorAll: selector => attrNodes[selector] ?? [],
  };
  const unsubscribe = i18n.subscribe(language => {
    observed.push(language);
    if (language === 'en') i18n.setLocale('zh-Hant', { persist: false });
    i18n.apply(root);
  });
  const second = [];
  i18n.subscribe(language => second.push(language));
  assert.equal(i18n.setLocale('invalid'), false);
  assert.equal(i18n.setLocale('zh-Hant', { persist: false }), false);
  assert.equal(saved.length, 0);
  assert.equal(i18n.setLocale('en'), true);
  assert.equal(saved.length, 1);
  assert.deepEqual(observed, ['en', 'zh-Hant']);
  assert.deepEqual(second, ['zh-Hant']);
  assert.equal(root.textContent, '備用');
  assert.equal(attrNodes['[data-i18n]'][0].textContent, '你好 {name}');
  assert.equal(attrNodes['[data-i18n-title]'][0].title, '備用');
  assert.equal(attrNodes['[data-i18n-label]'][0]['aria-label'], '備用');
  assert.equal(attrNodes['[data-i18n-placeholder]'][0].placeholder, '備用');
  assert.equal(root.documentElement.lang, 'zh-Hant');
  unsubscribe();
  i18n.setLocale('en', { persist: false });
  assert.deepEqual(observed, ['en', 'zh-Hant']);
});

test('blank, non-string, or missing entries safely fall back and only report a missing key once', () => {
  const keys = [];
  const mixed = {
    'zh-Hant': { message: '你好 {name}', backup: '備用', bad: '正常' },
    en: { message: 'Hello {name}', bad: 123 },
  };
  const i18n = createI18n({ bundles: mixed, search: '?lang=en', storage: null, onMissing: key => keys.push(key) });
  assert.equal(i18n.t('message', { name: '<hello>' }), 'Hello <hello>');
  assert.equal(i18n.t('backup'), '備用');
  assert.equal(i18n.t('bad'), '正常');
  assert.equal(i18n.t('constructor'), '');
  assert.equal(i18n.t('constructor'), '');
  assert.deepEqual(keys, ['constructor']);
  assert.equal(COMMON_BUNDLES.en['common.menu.settings'], 'Settings');
  assert.deepEqual(Object.keys(COMMON_LOCALES).sort(), Object.keys(COMMON_BUNDLES).sort());
});

test('Japanese regional preference, runtime switching and Chinese fallback use the same catalog', () => {
  const { ja } = COMMON_BUNDLES;
  assert.equal(COMMON_LOCALES.ja, '日本語');
  const i18n = createI18n({
    bundles: { ...COMMON_BUNDLES, ja: { ...ja, 'common.menu.profile': '' } },
    search: '?lang=ja-JP', storage: null,
  });
  assert.equal(i18n.locale, 'ja');
  assert.equal(i18n.t('common.menu.storage'), 'アイテム');
  assert.equal(i18n.t('common.menu.profile'), '角色');
  assert.equal(i18n.setLocale('en'), true);
  assert.equal(i18n.t('common.menu.storage'), 'Items');
});
