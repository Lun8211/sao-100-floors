import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { worstContrast } from '../../ui-skin/check.js';

const read = f => readFileSync(new URL(f,import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
const sheet = read('../frame-skin.css'), frame = read('../frame.css');
// [[selector,{property:value}]], with the rules inside @media among them
const rules = css => [...css.replace(/@import[^;]*;/g,'').matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([,selector,body]) =>
  [selector.trim(),Object.fromEntries(body.split(';').filter(d => d.includes(':')).map(d => [d.slice(0,d.indexOf(':')).trim(),d.slice(d.indexOf(':')+1).trim()]))]);
const all = rules(sheet);
// 'a, b' as ['a','b'], leaving the commas inside :is() alone
const parts = selector => selector.split(/,(?![^(]*\))/).map(s => s.trim());

test('frame.css brings the sheet along, before its own rules', () => {
  assert.match(frame.trim(),/^@import url\("frame-skin\.css"\);/);
  assert.equal(frame.match(/@import/g).length,1);
});

test('nothing acts without a skin on <html>', () => {
  assert.ok(all.length > 40);
  for (const [selector] of all) for (const one of parts(selector)) assert.match(one,/^(:root)?\[data-ui-skin/,one);
});

test('the skin goes before the colours a floor passes, which stand on <html> as inline variables', () => {
  const [,set] = all.find(([s]) => s === ':root[data-ui-skin]'), names = new Set([...frame.matchAll(/var\((--hf-[\w-]+)/g)].map(m => m[1]));
  const signs = ['--hf-poison','--hf-bleed','--hf-slow','--hf-stun']; // light colours of the effects, on a dark ground in both looks
  for (const name of names) if (!signs.includes(name)) assert.match(set[name] ?? '',/!important$/,name);
  for (const [k,v] of Object.entries(all.find(([s]) => s === ':root[data-ui-skin="holo"]')[1])) if (names.has(k)) assert.match(v,/!important$/,k);
});

test('looks only: outside the menu window no rule moves or sizes anything', () => {
  const layout = /^(position|inset|top|right|bottom|left|display|width|height|min-|max-|margin|padding|flex|grid|gap|transform|z-index|pointer-events|touch-action|font-size|line-height|letter-spacing|border-width|border|font)/;
  for (const [selector,body] of all) {
    if (/\.ac-menu|kbd$/.test(selector)) continue; // the ground of a key letter closes round the letter
    for (const name of Object.keys(body)) assert.ok(!layout.test(name) || /^(font-family|font-weight|border-(color|radius|left-color))$/.test(name),selector+' '+name);
  }
});

test('every colour it asks of the skins is one they have', () => {
  const skin = read('../../ui-skin/skin.css'), holo = read('../../ui-skin/holo.css'), has = (css, name) => new RegExp('(^|[\\s{;])'+name+':').test(css);
  for (const [selector,body] of all) for (const [,name] of Object.values(body).join(' ').matchAll(/var\((--us-[\w-]+)\)/g)) {
    const given = name === '--us-accent' || has(skin,name) || (/"holo"/.test(selector) && has(holo,name));
    assert.ok(given,selector+' '+name);
  }
});

test('the frame does not ask for the skins', () => {
  for (const f of ['../frame.js','../menu-frame.js','../status-hud.js','../boss-bar.js']) assert.doesNotMatch(readFileSync(new URL(f,import.meta.url),'utf8'),/import[^;]*ui-skin/);
  assert.doesNotMatch(frame+sheet,/url\([^)]*ui-skin/);
});

test('the page and the heading menu-frame.js names itself are covered', () => {
  const js = readFileSync(new URL('../menu-frame.js',import.meta.url),'utf8');
  for (const id of ['menuBody','menuTitle']) {
    assert.ok(js.includes(`'${id}'`));
    assert.ok(all.some(([s]) => s.includes('#'+id)),id);
  }
});

test('white words read on a key over a white and a black scene', () => {
  const [,set] = all.find(([s]) => s === ':root[data-ui-skin]');
  const [r,g,b,a] = set['--hf-key'].match(/[\d.]+/g).map(Number);
  assert.ok(worstContrast([255,255,255,1],[[r,g,b,a]]) >= 4.5);
  assert.ok(worstContrast([255,196,179,1],[[r,g,b,a]]) >= 3,'the mark of a switch that is off');
});
