// S54 接入測試：主色格式、共用介面函式、index 載入與橋接接線。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SKIN_ACCENT } from '../s54-ui-skin.js';
import { inkOn, isSkin, skinKey, firstSkin } from '../../../shared/ui-skin/skin.js';

test('主色兩款皆為 hex 且配深色字', () => {
  for (const id of ['white', 'holo']) {
    assert.match(SKIN_ACCENT[id], /^#[0-9a-f]{6}$/i);
    assert.equal(inkOn(SKIN_ACCENT[id]), '#1d1503');
    assert.ok(isSkin(id));
  }
});

test('選擇分層記住、?skin 只預覽', () => {
  assert.equal(skinKey(7), 'aincrad-ui.skin.v1.007');
  assert.equal(firstSkin({ search: '?skin=holo', saved: 'white' }), 'holo');
  assert.equal(firstSkin({ search: '', saved: 'holo' }), 'holo');
  assert.equal(firstSkin({ search: '?skin=nope', saved: null }), 'white');
});

test('index 載入 s54、橋接 --us-*、最近更新置頂', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("import('./s54-ui-skin.js')"));
  assert.ok(html.includes('html[data-ui-skin] #f007Menu .box{background:var(--us-sheet)'));
  assert.ok(html.indexOf("['S54'") < html.indexOf("['S11'"));
  assert.ok(html.includes('window.__F007_S54__?.setLang(lang)'));
});
