import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SKINS, KEY, skinKey, DEFAULT_ACCENT, isSkin, inkOn, firstSkin, createUiSkin } from '../skin.js';
import { glyph, glyphNames } from '../glyphs.js';

import { filled, parseColour, shows, slides, taller, worstContrast } from '../check.js';
const css = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// Just enough of a page: <html>, its links, and the buttons the switch writes.
function page({ fail = false, hollow = '', links = [], saved = {}, search = '' } = {}) {
  const heard = {}, style = {}, all = [...links];
  const on = (o) => (type, fn) => { (heard[o + type] ??= new Set()).add(fn); };
  const off = (o) => (type, fn) => heard[o + type]?.delete(fn);
  const doc = {
    documentElement: { dataset: {}, style: { setProperty: (k, v) => { style[k] = v; }, getPropertyValue: (k) => style[k] ?? '', removeProperty: (k) => { delete style[k]; } } },
    head: { append(l) { all.push(l); l.sheet = { cssRules: hollow && l.href.endsWith(hollow) ? [] : [{}] }; queueMicrotask(() => ((typeof fail === 'string' ? l.href.endsWith(fail) : fail) ? l.onerror() : l.onload())); } },
    createElement: () => ({ dataset: {}, remove() { all.splice(all.indexOf(this), 1); } }),
    querySelectorAll: (q) => (q.startsWith('link') ? all : q === '[data-ui-skin-set]' ? doc.buttons : q === '[data-ui-skin-next]' ? [doc.orb] : q === '.us-skin-line' ? [...doc.lines] : []),
    orb: { dataset: {}, setAttribute(k, v) { this[k] = v; }, closest() { return this; } },
    buttons: SKINS.map((s) => ({ dataset: { uiSkinSet: s.id }, set: '', setAttribute(k, v) { this.set = v; }, closest() { return this; } })),
    addEventListener: on('doc:'), removeEventListener: off('doc:'),
    lines: [],
    defaultView: { location: { search }, addEventListener: on('win:'), removeEventListener: off('win:') }
  };
  const storage = { data: { ...saved }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
  return { document: doc, storage, style, all, tell: (what, e) => { for (const fn of heard[what] ?? []) fn(e); }, left: () => Object.values(heard).reduce((n, s) => n + s.size, 0) };
}

test('opens with the address bar, then the saved pick, then the floor default', () => {
  assert.equal(firstSkin({ search: '?skin=holo', saved: 'white' }), 'holo');
  assert.equal(firstSkin({ search: '?skin=nope', saved: 'holo' }), 'holo');
  assert.equal(firstSkin({ saved: 'gone', fallback: 'holo' }), 'holo');
  assert.equal(firstSkin({ fallback: 'gone' }), 'white');
});

test('lettering stays readable on light and dark accents', () => {
  for (const c of ['#f7a51c', '#4fd2f7', '#fff', 'ffd27a']) assert.notEqual(inkOn(c), '#ffffff');
  for (const c of ['#7a1020', '#143a8c', '#000']) assert.equal(inkOn(c), '#ffffff');
  assert.notEqual(inkOn('not a colour'), undefined);
});

test('turns on after its sheets load, steps the menu sheet aside, and switches', async () => {
  const menu = { href: 'https://x/shared/aincrad-ui/menu.css?v=1', disabled: false }, seen = [];
  const p = page({ links: [menu] });
  const skin = createUiSkin({ ...p, accent: { white: '#f7a51c', holo: '#4fd2f7' }, onChange: (id) => seen.push(id) });
  assert.equal(p.document.documentElement.dataset.uiSkin, undefined);
  assert.equal(await skin.ready, true);
  assert.equal(p.document.documentElement.dataset.uiSkin, 'white');
  assert.equal(p.document.documentElement.dataset.uiPanel, 'sheet');
  assert.equal(p.style['--us-accent'], '#f7a51c');
  assert.equal(menu.disabled, true);
  assert.equal(skin.use('holo'), true);
  assert.equal(p.style['--us-accent'], '#4fd2f7');
  assert.equal(p.storage.data[skinKey('page')], 'holo');
  assert.deepEqual(p.document.buttons.map((b) => b.set), ['false', 'true']);
  assert.equal(skin.use('holo'), false);
  assert.equal(skin.use('gone'), false);
  p.tell('doc:click', { target: p.document.buttons[0] });
  assert.equal(skin.id, 'white');
  assert.match(p.document.orb['aria-label'], /白色浮列/);
  p.tell('doc:click', { target: p.document.orb });
  assert.equal(skin.id, 'holo');
  skin.setLang('en');
  assert.match(p.document.orb.title, /Hologram/);
  assert.deepEqual(seen, ['holo', 'white', 'holo']);
});

test('a pick made in another tab arrives here; other keys do not matter', async () => {
  const p = page();
  const skin = createUiSkin(p); await skin.ready;
  p.tell('win:storage', { key: 'else', newValue: 'holo' }); assert.equal(skin.id, 'white');
  p.tell('win:storage', { key: skinKey('page'), newValue: 'holo' }); assert.equal(skin.id, 'holo');
});

test('each floor keeps its own pick, and two pages of one floor share it', async () => {
  const shared = page().storage;
  const at = (path, floor) => { const p = page(); p.document.defaultView.location.pathname = path; return { p, skin: createUiSkin({ ...p, storage: shared, floor }) }; };
  const f15 = at('/sao-100-floors/demos/floor-015/index.html'), f24 = at('/sao-100-floors/demos/floor-024/');
  await f15.skin.ready; await f24.skin.ready;
  f15.skin.use('holo');
  assert.deepEqual(shared.data, { [`${KEY}.015`]: 'holo' });
  f24.p.tell('win:storage', { key: skinKey(15), newValue: 'holo' });
  assert.equal(f24.skin.id, 'white');
  assert.equal(at('/sao-100-floors/demos/floor-024/').skin.id, 'white');
  assert.equal(at('/sao-100-floors/demos/floor-015/boss.html').skin.id, 'holo');
  assert.equal(at('/elsewhere/', '15').skin.id, 'holo');
  assert.equal(skinKey(7), skinKey('007'));
});

test('picking the skin shown by ?skin= keeps it for next time', async () => {
  const p = page({ search: '?skin=holo' });
  const skin = createUiSkin(p); await skin.ready;
  assert.equal(p.storage.data[skinKey('page')], undefined);
  skin.use('holo');
  assert.equal(p.storage.data[skinKey('page')], 'holo');
});

test('a sheet that does not load leaves the page as it was', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const menu = { href: 'https://x/shared/aincrad-ui/menu.css', disabled: false }, p = page({ fail: true, links: [menu] });
  const skin = createUiSkin(p);
  assert.equal(await skin.ready, false);
  assert.equal(skin.on, false);
  assert.equal(p.document.documentElement.dataset.uiSkin, undefined);
  assert.equal(menu.disabled, false);
  assert.equal(p.all.length, 1);
  assert.equal(console.warn.mock.callCount(), 1);
  assert.equal(p.left(), 0, 'nothing listens any more'); assert.equal(skin.use('holo'), false); assert.deepEqual(p.storage.data, {});
});

test('a skin.css the page linked itself, failed as Chrome shows it, leaves the menu its own sheet', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const own = (name, rules, sheet = { cssRules: rules }) => ({ href: new URL(`../${name}`, import.meta.url).href, sheet, disabled: false });
  const menu = { href: 'https://x/shared/aincrad-ui/menu.css', disabled: false };
  const skin = createUiSkin(page({ links: [menu, own('skin.css', []), own('holo.css', [{}])] }));
  assert.equal(await skin.ready, false); assert.equal(menu.disabled, false);
  for (const [href, ok] of [['https://x/skin.css', false], ['https://cdn/skin.css', true]]) { // rules that cannot be read
    const p = page({ links: [own('skin.css', 0, { href, get cssRules() { throw new Error('SecurityError'); } }), own('holo.css', [{}])] });
    p.document.defaultView.location.href = 'https://x/floor/'; p.document.defaultView.location.origin = 'https://x';
    assert.equal(await createUiSkin(p).ready, ok, href);
  }
  const answered = page({ hollow: 'skin.css' }); // the module asked for it: 200, and nothing in it
  assert.equal(await createUiSkin(answered).ready, false); assert.equal(answered.document.documentElement.dataset.uiSkin, undefined);
  const fine = createUiSkin(page({ links: [menu, own('skin.css', [{}]), own('holo.css', [{}])] }));
  assert.equal(await fine.ready, true); assert.equal(menu.disabled, true);
});

test('without holo.css the white look still works and is the only one', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const own = (name, sheet) => ({ href: new URL(`../${name}`, import.meta.url).href, sheet, disabled: false });
  for (const p of [page({ fail: 'holo.css', search: '?skin=holo' }), page({ links: [own('skin.css', {}), own('holo.css', null)], search: '?skin=holo' }), page({ hollow: 'holo.css' }), Object.assign(page({ fail: 'holo.css' }), { skins: ['holo'] })]) {
    line(p);
    const skin = createUiSkin(p);
    assert.equal(await skin.ready, true);
    assert.equal(skin.id, 'white');
    assert.equal(p.document.documentElement.dataset.uiSkin, 'white');
    assert.equal(skin.control(), '', 'nothing to switch'); assert.equal(p.document.lines.length, 0);
    assert.match(p.document.orb['aria-label'], /白色浮列/);
    assert.equal(skin.next(), false);
    p.tell('win:storage', { key: skinKey('page'), newValue: 'holo' });
    assert.equal(skin.id, 'white');
    assert.equal(p.storage.data[skinKey('page')], undefined);
  }
  assert.equal(console.warn.mock.callCount(), 4);
});

test('dispose gives everything back, also before the sheets have loaded', async () => {
  const menu = { href: 'https://x/shared/aincrad-ui/menu.css', disabled: false }, p = page({ links: [menu] });
  const skin = createUiSkin(p); await skin.ready;
  skin.dispose(); skin.dispose();
  assert.deepEqual([menu.disabled, p.all.length, p.left(), p.style['--us-accent'], p.document.documentElement.dataset.uiSkin], [false, 1, 0, undefined, undefined]);
  assert.equal(skin.use('holo'), false);
  const early = page(), other = createUiSkin(early); other.dispose();
  assert.equal(await other.ready, false);
  assert.equal(early.document.documentElement.dataset.uiSkin, undefined);
});

test('works without storage and when storage throws', async () => {
  const none = createUiSkin({ ...page(), storage: null }); await none.ready;
  assert.equal(none.next(), true); assert.equal(none.id, 'holo');
  const apart = page(), alone = createUiSkin({ ...apart, storage: null }); await alone.ready;
  apart.tell('win:storage', { key: skinKey('page'), newValue: 'holo' }); assert.equal(alone.id, 'white', 'keeps nothing, so other tabs do not reach it');
  const locked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const skin = createUiSkin({ ...page(), storage: locked }); await skin.ready;
  assert.equal(skin.next(), true); assert.equal(skin.id, 'holo');
});

test('the switch names both skins in both languages and marks the one on', () => {
  const skin = createUiSkin({ ...page(), fallback: 'holo' });
  assert.match(skin.control(), /介面風格/); assert.match(skin.control(), /data-ui-skin-set="holo" aria-pressed="true"/);
  assert.doesNotMatch(skin.control(), /\bac-/, 'floors and syncSettings() take the first .ac-* they find for the shared settings');
  skin.setLang('en');
  assert.match(skin.control(), /Interface style/); for (const s of SKINS) assert.ok(skin.control().includes(s.name[1]));
});

// A switch already drawn: its title, its group and its two buttons.
function line(p) {
  const title = { textContent: '' }, group = { setAttribute(k, v) { this[k] = v; } }, buttons = SKINS.map((s) => ({ dataset: { uiSkinSet: s.id }, textContent: '' }));
  const l = { title, group, buttons, querySelector: (q) => (q === '.us-choice' ? group : title), querySelectorAll: () => buttons, remove() { p.document.lines = p.document.lines.filter((x) => x !== l); } };
  p.document.lines.push(l);
  return l;
}

test('a switch already on the page follows the language, and goes when the skin goes', async (t) => {
  const p = page(), skin = createUiSkin(p); await skin.ready;
  const l = line(p);
  skin.setLang('en');
  assert.deepEqual([l.title.textContent, l.group['aria-label'], ...l.buttons.map((b) => b.textContent)], ['Interface style', 'Interface style', 'White bars', 'Hologram']);
  skin.setLang('zh');
  assert.equal(l.title.textContent, '介面風格');
  skin.dispose();
  assert.equal(p.document.lines.length, 0); assert.equal(skin.control(), '');

  t.mock.method(console, 'warn', () => {});
  const broken = page({ fail: true }), none = createUiSkin(broken); line(broken);
  assert.equal(await none.ready, false);
  assert.equal(broken.document.lines.length, 0); assert.equal(none.control(), '');
});

test('the main page keeps the floors apart by ?floor=', () => {
  const keep = (pathname, search) => { const p = page(); Object.assign(p.document.defaultView.location, { pathname, search }); createUiSkin(p).use('holo'); return Object.keys(p.storage.data); };
  assert.deepEqual(keep('/docs/shared/shell/index.html', '?floor=80&scene=arena'), [skinKey(80)]);
  assert.deepEqual(keep('/docs/shared/shell/index.html', '?scene=arena&floor=7'), [skinKey(7)]);
  assert.deepEqual(keep('/docs/demos/floor-015/', '?floor=80'), [skinKey(15)]);
  assert.deepEqual(keep('/docs/shared/shell/index.html', '?floor=x'), [skinKey('page')]);
});

test('lean: false keeps the panes straight and is given back', async () => {
  const p = page(), d = p.document.documentElement.dataset, skin = createUiSkin({ ...p, lean: false }); await skin.ready;
  assert.equal(d.uiLean, 'off');
  skin.dispose(); assert.equal(d.uiLean, undefined);
  const q = page(), usual = createUiSkin(q); await usual.ready;
  assert.equal(q.document.documentElement.dataset.uiLean, undefined);
  for (const [rule] of css('holo.css').matchAll(/^.*rotateY.*$/gm)) assert.match(rule, /data-ui-lean="off"/);
});

test('the sheets touch nothing outside the module and the shared interface', () => {
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const f of ['skin.css', 'holo.css', 'talk.css']) {
    const text = strip(css(f));
    assert.equal((text.match(/{/g) || []).length, (text.match(/}/g) || []).length, `${f}: braces`);
    // selectors only: what stands before each innermost {
    for (const [, sel] of text.matchAll(/(?:^|[{}])\s*([^{}@]+){(?=[^{}]*})/g)) {
      if (/^(from|to|\d+%[\d%, ]*)\s*$/.test(sel.trim())) continue;
      assert.match(sel, /\[data-ui-|\.us-|\.glyph/, `${f}: ${sel.trim().slice(0, 90)}`);
    }
  }
  // both skins define the same names
  const names = (s, block) => new Set([...strip(css(s)).split(block)[1].split('}')[0].matchAll(/(--us-[\w-]+):/g)].map((m) => m[1]));
  const white = names('skin.css', '[data-ui-skin="white"] {'), holo = names('holo.css', '[data-ui-skin="holo"] {');
  for (const n of white) assert.ok(holo.has(n), `holo lacks ${n}`);
  const every = new Set([...(css('skin.css') + css('holo.css')).matchAll(/(--us-[\w-]+):/g)].map((m) => m[1]).concat('--us-accent', '--us-on-accent'));
  for (const [, n, rest] of (css('skin.css') + css('holo.css') + css('talk.css')).matchAll(/var\((--us-[\w-]+)(,)?/g)) assert.ok(rest || every.has(n), `${n} is used but never set`);
});

// The colours of a look, worked out from its sheet for an accent: [r, g, b, alpha]
const reader = (look) => {
  const sheet = css(look === 'white' ? 'skin.css' : 'holo.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const set = Object.fromEntries([...sheet.split(`[data-ui-skin="${look}"] {`)[1].split('}')[0].matchAll(/(--us-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
  const hex = (h) => (h.length === 4 ? [...h.slice(1)].map((c) => c + c) : h.slice(1).match(/../g)).map((c) => parseInt(c, 16));
  return function colour(text, accent) {
    if (text === 'var(--us-accent)') return [...hex(accent), 1];
    if (/^rgba?\(/.test(text)) return parseColour(text);
    const v = /^var\((--us-[\w-]+)\)$/.exec(text); if (v) return colour(set[v[1]], accent);
    const m = /^color-mix\(in srgb, (var\([\w-]+\)) (\d+)%, (.+)\)$/.exec(text);
    if (!m) { assert.match(text, /^#[\da-f]{3,6}$/i); return [...hex(text), 1]; }
    const a = colour(m[1], accent), p = m[2] / 100;
    if (m[3] === 'transparent') return [...a.slice(0, 3), p];
    const b = colour(m[3], accent); return [0, 1, 2].map((i) => a[i] * p + b[i] * (1 - p)).concat(1);
  };
};
const readable = (look, accent, pairs) => {
  const colour = reader(look);
  for (const [text, ground] of pairs) {
    const r = worstContrast(colour(text, accent), [colour(ground, accent)]);
    assert.ok(r >= 4.5, `${look}: ${text} on ${ground}, accent ${accent}: ${r.toFixed(2)}`);
  }
};
const v = (name) => `var(--us-${name})`;

test('holo: text on the see-through panes reads over a white scene and a black one, whatever the accent', () => {
  for (const accent of ['#4fd2f7', '#f7a51c', '#143a8c', '#7a1020', '#4e6b2a', '#e8f4ff', '#ffe95c'])
    readable('holo', accent, [['ink', 'glass'], ['ink', 'sheet'], ['ink-2', 'sheet'], ['ink-2', 'window'], ['mark-ink', 'sheet'], ['mark-ink', 'window'], ['on', 'hot']].map((p) => p.map(v)));
});

test('the accents the README offers read in both looks', () => {
  const table = css('README.md').split('## 主色參考')[1].split('\n## ')[0], accents = table.match(/#[\da-f]{6}/g);
  assert.equal(accents.length, 10);
  for (const accent of accents) {
    readable('white', accent, [['ink', 'sheet'], ['ink-2', 'sheet'], ['ink-2', 'inset'], ['mark-ink', 'sheet']].map((p) => p.map(v)));
    readable('white', accent, [[inkOn(accent), v('hot')]]);
    readable('holo', accent, [['ink', 'sheet'], ['mark-ink', 'sheet'], ['on', 'hot']].map((p) => p.map(v)));
  }
});

test('a floor can offer one look only', async () => {
  const p = page({ search: '?skin=holo' }), skin = createUiSkin({ ...p, skins: ['white'] }); await skin.ready;
  assert.equal(skin.id, 'white'); assert.equal(skin.control(), '');
  assert.equal(skin.use('holo'), false); assert.equal(skin.next(), false); assert.equal(skin.id, 'white');
  p.tell('win:storage', { key: skinKey('page'), newValue: 'holo' }); assert.equal(skin.id, 'white');
  assert.equal(firstSkin({ saved: 'white', skins: ['holo'] }), 'holo');
  assert.equal(firstSkin({ saved: 'holo', skins: ['nope'] }), 'holo', 'a list of nothing known means both');
});

test('the page check reads colours and tells corner marks from pictures', () => {
  assert.deepEqual(parseColour('rgb(1, 2, 3)'), [1, 2, 3, 1]);
  assert.deepEqual(parseColour('rgba(1, 2, 3, 0.5)'), [1, 2, 3, 0.5]);
  assert.deepEqual(parseColour('color(srgb 1 0 0 / 0.25)'), [255, 0, 0, 0.25]);
  assert.deepEqual(parseColour('rgb(100% 0% 40% / 25%)').map((n) => +n.toFixed(2)), [255, 0, 102, 0.25]);
  assert.deepEqual(parseColour('color(srgb 100% 0 0)'), [255, 0, 0, 1]); assert.equal(parseColour('rgb(1 2 3 / none)'), null);
  assert.equal(parseColour('oklch(0.5 0.1 20)'), null);
  assert.equal(worstContrast([255, 255, 255, 1], [[0, 0, 0, 1]]), 21);
  assert.equal(worstContrast([255, 255, 255, 1], []), 1);
  const line = 'linear-gradient(rgb(1, 2, 3), rgb(1, 2, 3))';
  assert.equal(filled({ backgroundImage: `${line}, ${line}, none`, backgroundSize: '28px 2px, 28px 2px, auto' }), false);
  assert.equal(filled({ backgroundImage: `${line}, ${line}`, backgroundSize: '28px 2px, auto' }), true);
});

test('the page check also sees what shows where checkVisibility() is missing', () => {
  const el = (look, parentElement = null, rects = 1) => ({ look: { visibility: 'visible', opacity: '1', ...look }, parentElement, getClientRects: () => Array(rects) }), styleOf = (e) => e.look;
  assert.equal(shows(el({}), styleOf), true);
  assert.equal(shows(el({}, null, 0), styleOf), false);
  assert.equal(shows(el({ visibility: 'hidden' }), styleOf), false);
  assert.equal(shows(el({}, el({ opacity: '0' })), styleOf), false);
  assert.equal(shows({ checkVisibility: () => false }), false);
});

test('the page check leaves the slider of a switch to the eye, and measures what the skin adds to a height', () => {
  const s = { content: '""', position: 'absolute', zIndex: '-1', backgroundColor: 'rgb(1, 2, 3)', backgroundImage: 'none' };
  assert.equal(slides(s), true);
  for (const other of [{ content: 'none' }, { zIndex: 'auto' }, { position: 'static' }, { backgroundColor: 'rgba(0, 0, 0, 0)' }]) assert.equal(slides({ ...s, ...other }), false, JSON.stringify(other));
  const root = { dataset: { uiSkin: 'holo' } }, bar = { getBoundingClientRect: () => ({ height: root.dataset.uiSkin ? 54 : 43 }) };
  assert.equal(taller(bar, root), 11); assert.equal(root.dataset.uiSkin, 'holo', 'the look is back');
  delete root.dataset.uiSkin; assert.equal(taller(bar, root), 0);
});

test('a boss bar is as tall on phones as without a skin, and its words have a ground that moves nothing', () => {
  const plain = readFileSync(new URL('../../status-hud/boss-bar.css', import.meta.url), 'utf8'), text = css('skin.css');
  const phone = /@media \(pointer: coarse\), \(max-width: 640px\) \{ \[data-ui-skin\] \.sh-boss-line \{ box-sizing: content-box; height: (\d+)px; padding: 1px; \} \}/.exec(text);
  assert.ok(phone && phone.index > text.indexOf('.sh-boss-line { height: 15px'), 'after the rule for wide screens, which it replaces');
  assert.match(plain, new RegExp(`\\.sh-boss-line[^{]*\\{[^}]*height: ?${phone[1]}px`), 'the height of boss-bar.css on phones');
  const ground = /\[data-ui-skin\] \.sh-boss :is\(\.sh-boss-name[^{]*\{([^}]*)\}/.exec(text)[1];
  assert.doesNotMatch(ground, /padding|margin|border|font/);
});

test('holo: an open menu on a narrow window has one even ground, the fade is for wide ones', () => {
  const rule = '[data-ui-skin="holo"] dialog.ac-menu { background: ', [plain, wide] = css('holo.css').split(rule).slice(1);
  assert.match(plain, /^color-mix\(in srgb, var\(--us-dusk\) 80%, transparent\)/);
  assert.match(wide, /^linear-gradient/); assert.match(plain, /@media \(min-width: 1081px\) \{ $/);
});

test('holo conversation: the words keep no ground of their own, and nothing but a ::before keeps moving', () => {
  const text = css('talk.css').replace(/\/\*[\s\S]*?\*\//g, ''), rule = (sel) => text.split(sel + ' {')[1].split('}')[0];
  assert.doesNotMatch(rule('[data-ui-skin="holo"] .us-talk:not(.us-talk-panel) .us-talk-line'), /--us-(sheet|window|glass|deep)|background-color/);
  for (const [, sel] of text.matchAll(/([^{}]+)\{[^{}]*infinite/g)) assert.match(sel, /::before\s*$/, 'body.still and prefers-reduced-motion stop ::before');
});

test('conversation: it keeps its own names, layer and colours on a floor that knows nothing of it', () => {
  const text = css('talk.css').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, name] of text.replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([a-z][\w-]*)/gi)) assert.match(name, /^(us-[\w-]+|talking|in|on|quiet)$/, `.${name} is a name floors use too`);
  assert.ok(Number(/z-index: var\(--us-talk-z, (\d+)\)/.exec(text)[1]) > 41, 'over the touch keys (40) and the status over them (41)');
  const plain = text.split('[data-ui-skin="holo"]')[0];
  for (const [all, end] of plain.matchAll(/var\(--us-[\w-]+(.)/g)) assert.equal(end, ',', `${all} has no value without a skin`);
  for (const [, name] of plain.matchAll(/animation: ([\w-]+)/g)) if (name !== 'none') assert.match(text, new RegExp(`@keyframes ${name} `));
  assert.doesNotMatch(plain, /small \{[^}]*display: none/, 'what an answer costs is shown on phones too');
});

test('conversation: the name on the band reads in both looks, whatever the accent', () => {
  assert.match(css('talk.css'), /--talk-name: color-mix\(in srgb, var\(--us-mark-ink, var\(--talk-ink\)\) 50%, var\(--talk-ink\)\)/);
  for (const look of ['white', 'holo']) for (const accent of ['#4fd2f7', '#f7a51c', '#143a8c', '#7a1020', '#4e6b2a', '#e8f4ff', '#ffe95c']) {
    const colour = reader(look), [a, b] = [colour(v('mark-ink'), accent), colour(v('ink'), accent)], name = [0, 1, 2].map((i) => (a[i] + b[i]) / 2).concat(1);
    const r = worstContrast(name, [colour(v('window'), accent)]);
    assert.ok(r >= 4.5, `${look}, accent ${accent}: ${r.toFixed(2)}`);
  }
});

test('the bridge acts only under a skin', () => {
  const text = css('bridge.css').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, sel] of text.matchAll(/(?:^|})\s*([^{}]+){/g)) assert.match(sel.trim(), /^\[data-ui-skin\]/);
});

test('text for a picked thing never lies on the bare accent', () => {
  for (const f of ['skin.css', 'holo.css']) assert.doesNotMatch(css(f), /color: var\(--us-on\);[^{}]*background: var\(--us-accent\)/);
});

test('every pictogram draws', () => { for (const n of glyphNames) assert.match(glyph(n), /<path/); for (const n of ['none', 'toString', 'constructor']) assert.equal(glyph(n), glyph('burst')); assert.ok(isSkin('white') && DEFAULT_ACCENT); });
