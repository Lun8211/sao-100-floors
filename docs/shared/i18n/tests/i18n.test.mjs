import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../i18n.mjs';
import { COMMON_BUNDLES, COMMON_LOCALES } from '../common.mjs';

const bundles = { 'zh-Hant': { message: '你好 {name}', backup: '備用' }, en: { message: 'Hello {name}' } };

test('query overrides preference and supported browser variants resolve', () => {
  const storage = { getItem: () => 'zh-Hant' };
  assert.equal(createI18n({ bundles, search: '?lang=en-GB', storage }).locale, 'en');
  assert.equal(createI18n({ bundles, search: '?lang=xx', browserLanguages: ['en-US'], storage }).locale, 'zh-Hant');
  assert.equal(createI18n({ bundles, search: '', browserLanguages: ['en-US'], storage: null }).locale, 'en');
});

test('blocked storage still updates a mounted UI and a detached subscriber stays quiet', () => {
  const storage = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  const i18n = createI18n({ bundles, search: '', browserLanguages: [], storage });
  const observed = [];
  const el = { getAttribute: () => 'message', textContent: '' };
  const root = { documentElement: {}, querySelectorAll: selector => selector === '[data-i18n]' ? [el] : [] };
  const unsubscribe = i18n.subscribe(language => { observed.push(language); i18n.apply(root); });
  i18n.setLocale('en');
  assert.equal(el.textContent, 'Hello {name}');
  assert.equal(root.documentElement.lang, 'en');
  unsubscribe();
  i18n.setLocale('zh-Hant');
  assert.deepEqual(observed, ['en']);
});

test('blank or missing entries safely fall back and only report a missing key once', () => {
  const keys = [];
  const i18n = createI18n({ bundles, search: '?lang=en', storage: null, onMissing: key => keys.push(key) });
  assert.equal(i18n.t('message', { name: '<hello>' }), 'Hello <hello>');
  assert.equal(i18n.t('backup'), '備用');
  assert.equal(i18n.t('constructor'), '');
  assert.equal(i18n.t('constructor'), '');
  assert.deepEqual(keys, ['constructor']);
  assert.equal(COMMON_BUNDLES.en['common.menu.settings'], 'Settings');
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
