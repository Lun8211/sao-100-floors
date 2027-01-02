// ai_assisted: true · human_reviewed: true
// The interface of both pages: what the scripts reach for is on the page, and both looks of the shared skins hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ACCENT } from './floor-skin.js';
import { SKINS } from '../../shared/ui-skin/skin.js';
import { glyphNames } from '../../shared/ui-skin/glyphs.js';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const world = read('index.html'), boss = read('boss.html'), script = read('world-ui.js');
const ids = (text) => new Set([...text.matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]));

test('the ids the scripts look up are written somewhere', () => {
  for (const [name, code, known] of [['world-ui.js', script, ids(world + script + read('disc/map.js'))], ['boss.html', boss, ids(boss)]]) {
    const wanted = new Set([...code.matchAll(/(?<![\w.])\$\('([\w-]+)'\)(?!\?)/g)].map((m) => m[1]));
    assert.ok(wanted.size > 20, `${name}: ids found`);
    assert.deepEqual([...wanted].filter((id) => !known.has(id)), [], name);
  }
});

test('no id is written twice on a page', () => {
  for (const [name, text] of [['index.html', world], ['boss.html', boss]]) {
    const all = [...text.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]);
    assert.deepEqual(all.filter((id, i) => all.indexOf(id) !== i), [], name);
  }
});

test('both pages load the shared skins in order, then the floor sheets, and every sheet exists', () => {
  for (const text of [world, boss]) {
    const sheets = [...text.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1].split('?')[0]).filter((h) => !h.startsWith('http'));
    const at = (end) => sheets.findIndex((h) => h.endsWith(end));
    assert.ok(at('ui-skin/skin.css') >= 0 && at('ui-skin/skin.css') < at('ui-skin/holo.css') && at('ui-skin/holo.css') < at('ui-base.css'));
    for (const h of sheets) assert.ok(existsSync(new URL(h, import.meta.url)), h);
    assert.match(text, /<html[^>]*data-ui-skin="white"[^>]*data-ui-panel="open"/);
  }
});

test('each look has a colour, each pictogram exists, and both pages have a switch', () => {
  for (const s of SKINS) assert.match(ACCENT[s.id], /^#[\da-f]{6}$/i);
  for (const [, g] of (world + boss + script).matchAll(/data-glyph="([a-z]+)"/g)) assert.ok(glyphNames.includes(g), g);
  assert.match(script, /skin\.control\(\)/);
  assert.match(boss, /data-ui-skin-next/);
});

test('every colour name the floor sheets use is one the skins or the floor define', () => {
  // One look at a time: a name only holo.css sets would leave the white look without it
  const skins = read('../../shared/ui-skin/skin.css'), onlyHolo = read('../../shared/ui-skin/holo.css').split('[data-ui-skin="holo"] {')[1].split('}')[0];
  const mine = ['ui-base.css', 'world-ui.css', 'boss-ui.css', 'place-titles.css'].map(read).join('\n');
  const set = (text) => new Set([...text.matchAll(/(--us-[\w-]+)\s*:/g)].map((m) => m[1]));
  const known = new Set([...set(skins), ...set(mine), '--us-accent', '--us-on-accent']), holo = set(onlyHolo);
  const used = [...mine.matchAll(/var\((--us-[\w-]+)\s*(,)?/g)].filter(([, v, rest]) => !known.has(v) && !(rest && holo.has(v)));
  assert.deepEqual(used.map((m) => m[1]), []);
});

test('the boss page buttons, the skin switch among them, lie above its start and end screens', () => {
  const css = read('boss-ui.css'), z = (sel) => Number(new RegExp(`^\\${sel} \\{[^}]*z-index: (\\d+)`, 'm').exec(css)?.[1]);
  assert.ok(boss.indexOf('class="util-bar"') > boss.indexOf('</main>'), 'inside <main> the touch controls would cover them');
  assert.ok(z('.util-bar') > z('.modal-backdrop'), `${z('.util-bar')} over ${z('.modal-backdrop')}`);
});

test('conversations wear the shared looks, and what stands near them makes way', () => {
  const css = read('world-ui.css'), talk = read('../../shared/ui-skin/talk.css');
  assert.ok(world.indexOf('ui-skin/talk.css') > world.indexOf('ui-skin/holo.css'));
  for (const [, names] of read('talk-view.js').matchAll(/class(?:Name = `|=")(us-[\w -]+)/g)) assert.ok(talk.includes(`.${names.trim().split(' ')[0]}`), names);
  // on a phone the stick leaves with the buttons, and the thumb on it lets go
  assert.match(css, /body\.talking \.th-root :is\([^{]*\.th-stick\) \{[^}]*visibility: hidden/); assert.match(css, /body\.talking \.th-zone \{[^}]*pointer-events: none/); assert.match(read('world-ui.js'), /classList\.add\('talking'\);\s*if \([^\n]*has-touch[^\n]*touchHud\?\.reset\('talk'\)/);
  assert.match(css, /#interact-prompt\.talk \{[^}]*bottom/); assert.match(css, /body\.talking #toast-feed \{[^}]*top/);
});
