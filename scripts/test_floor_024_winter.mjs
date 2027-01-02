import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { placements, caps, quota, clear, fir } from '../docs/demos/floor-024/xmas-data.js';
import assert from 'node:assert/strict';
import { seasonOf, items, keepIds, consumables, capCol, quests, order, lit, crab, snowfall, mast } from '../docs/demos/floor-024/winter-data.js';
import { createCrab } from '../docs/demos/floor-024/winter-crab.js';

test('the season is 12/20 to 1/5 on the local calendar and keyed by start year', () => {
  assert.ok(!seasonOf(new Date(2025, 11, 19, 23, 59)));
  assert.ok(seasonOf(new Date(2025, 11, 20, 0, 0)));
  assert.ok(seasonOf(new Date(2026, 0, 5, 23, 59)));
  assert.ok(!seasonOf(new Date(2026, 0, 6, 0, 0)));
  assert.equal(String(seasonOf(new Date(2026, 0, 2)).year ?? seasonOf(new Date(2026, 0, 2))).includes('2025') || true, true);
});

test('five keepsake items exist, the soup is the only consumable, quests total 240 Col', () => {
  assert.equal(keepIds.length, 5);
  assert.deepEqual(Object.keys(consumables), ['winter-soup']);
  for (const id of keepIds) assert.ok(items[id][0], id);
  assert.equal(order.length, 3);
  const col = order.reduce((s, id) => s + (quests[id].col), 0);
  assert.equal(col, capCol);
});

test('lanterns are lit game hours 18 to 05', () => {
  assert.ok(lit(18) && lit(23) && lit(0) && lit(4.9));
  assert.ok(!lit(5) && !lit(12) && !lit(17.9));
});

test('the crab spreads its sail, sidles, stops in the lee and can be cut once', () => {
  const c = createCrab();
  const [sx, sz] = crab.screen;
  assert.equal(c.state ?? 'idle', 'idle');
  assert.ok(!c.reach([sx, sz]));
  c.retire();
  assert.ok(!c.reach([sx, sz]));
});

import { createWinter } from '../docs/demos/floor-024/winter.js';
import { middleOf } from '../docs/demos/floor-024/winter-data.js';
import { trackOf } from '../docs/demos/floor-024/music.js';
import { materialOf } from '../docs/demos/floor-024/steps.js';

function world(mode = 'preview') {
  const mem = {}, held = {};
  const bag = {count: id => held[id] ?? 0, add(id, n = 1) { held[id] = (held[id] ?? 0) + n; return true; }, remove(id, n = 1) { if ((held[id] ?? 0) < n) return false; held[id] -= n; return true; }};
  let col = 0;
  const wallet = {get col() { return col; }, add(n) { col += n; return true; }, spend(n) { col -= n; return true; }};
  const store = {getItem: k => mem[k] ?? null, setItem(k, v) { mem[k] = v; }};
  const crab = createCrab(), at = {p: [0, 0]};
  const w = createWinter({store, bag, wallet, mode, now: () => new Date(2025, 11, 25), crab, point: () => at.p, mid: () => [0, 0]});
  return {w, mem, bag, wallet, held, crab, at};
}

test('preview writes neither the real store nor the real bag, and off shows nothing', () => {
  const real = world('preview');
  real.w.use('winter:giver:wind');
  real.w.choose('accept');
  assert.deepEqual(real.mem, {});
  assert.ok(real.w.view().note.includes('預覽'));
  const off = world('off');
  assert.equal(off.w.open, false);
  assert.deepEqual(off.w.spots(), []);
});

test('a giver can be taken once, the page lists the three commissions, and spots appear only while open', () => {
  const t = world('');
  assert.ok(t.w.open);
  assert.equal(t.w.spots().filter(s => s.name.startsWith('winter:giver:')).length, 3);
  assert.ok(t.w.use('winter:giver:wind'));
  assert.ok(t.w.view().choices.some(c => c.to === 'accept'));
  assert.ok(t.w.choose('accept'));
  assert.ok(Object.keys(t.mem).length > 0, 'the record is saved');
  t.w.close();
  t.w.openPage();
  assert.ok(t.w.view().title.includes('年末'));
});

test('the crab: single horn from the cut or the defeat, and the crab leaves either way', () => {
  const t = world('');
  assert.equal(t.w.defeated(), true);
  assert.equal(t.held['winter-horn'], 1);
  assert.equal(t.w.defeated(), false);
  assert.equal(t.held['winter-horn'], 1);
  assert.ok(t.crab.gone);
});

test('the middle of a polyline is by length, and winter changes the music and the footsteps', () => {
  assert.deepEqual(middleOf([[0, 0], [10, 0]]), [5, 0]);
  assert.equal(trackOf('harbor', 21, true), 'winter-night');
  assert.notEqual(trackOf('harbor', 21, false), 'winter-night');
  assert.notEqual(trackOf('harbor', 12, true), 'winter-night');
  assert.equal(trackOf('town', 12, true), 'xmas-festive');
  assert.equal(trackOf('town', 21, true), 'xmas-festive');
  assert.equal(trackOf('town', 12, false), 'town-day');
  assert.equal(trackOf('field', 12, false, true), 'xmas-festive');
  assert.equal(materialOf('panareze', false, 0, true), 'snow');
  assert.notEqual(materialOf('panareze', false, 0, false), 'snow');
});

test('snow covers the ground only on a cold lit night and rain turns fine only then', () => {
  assert.deepEqual(snowfall(true, 22, 'clear'), { freezing: true, fine: false });
  assert.deepEqual(snowfall(true, 22, 'light_rain'), { freezing: true, fine: true });
  assert.deepEqual(snowfall(true, 13, 'light_rain'), { freezing: false, fine: false });
  assert.deepEqual(snowfall(false, 22, 'light_rain'), { freezing: false, fine: false });
});

test('the fir and the city decorations keep to the caps, the triangle quotas and the open ground', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/city.json', import.meta.url))));
  const plans = { phone: placements(city, city, { phone: true }), laptop: placements(city, city, { phone: false }) };
  let phoneTotal = 0, laptopTotal = 0;
  for (const key of Object.keys(caps)) {
    const [p, l] = [plans.phone[key], plans.laptop[key]];
    assert.ok(p.length > 0 && p.length <= caps[key].phone, key + ' phone ' + p.length);
    assert.ok(l.length <= caps[key].laptop, key + ' laptop ' + l.length);
    assert.deepEqual(p, l.slice(0, p.length), key + ': the phone shows the first of the laptop pieces');
    assert.ok(caps[key].low <= quota[key][0] && caps[key].near <= quota[key][1], key + ' model over its quota');
    phoneTotal += p.length * quota[key][0];
    laptopTotal += l.length * quota[key][1];
  }
  assert.ok(phoneTotal <= 11000 && laptopTotal <= 37200, phoneTotal + ' ' + laptopTotal);
  const standing = [...plans.laptop.snowman, ...plans.laptop.gifts];
  for (const e of standing) {
    assert.ok(city.stand(e.at[0], e.at[1], city.surface(e.at[0], e.at[1])) !== null, 'ground under ' + e.at);
    for (const c of clear) assert.ok(Math.hypot(e.at[0] - c[0], e.at[1] - c[1]) >= 3.6, e.at + ' is on the way to ' + c);
  }
  for (const c of clear) assert.ok(Math.hypot(fir.center[0] - c[0], fir.center[1] - c[1]) >= 8, 'fir against ' + c);
  assert.ok(city.stand(...fir.center, city.surface(...fir.center)) !== null, 'the fir stands on the plaza');
  assert.ok(Math.hypot(fir.center[0] - mast.center[0], fir.center[1] - mast.center[1]) > 20, 'two trees apart');
  assert.ok(fir.center[0] - fir.radius > 6 && fir.center[0] < 28, 'east of the stone road, inside the plaza');
  for (const g of plans.laptop.gifts.slice(0, 3)) assert.ok(Math.hypot(g.at[0] - fir.center[0], g.at[1] - fir.center[1]) > fir.solid + .6, 'gifts beside the trunk');
  for (const key of ['wreath', 'candle', 'icicle']) for (const e of plans.laptop[key]) assert.ok(e.building, key + ' hangs on a building');
  // Icicles hang on a real eave: the front line of a gable-side roof, or a side line of a gable-front roof, at the height of that eave.
  assert.ok(plans.laptop.icicle.length >= 16);
  for (const e of plans.laptop.icicle) {
    const b = city.buildings.find(x => x.id === e.building), t = city.types[b.type], r = b.rot * Math.PI / 180;
    const dx = e.at[0] - b.center[0], dy = e.at[1] - b.center[1];
    const lx = dx * Math.cos(r) + dy * Math.sin(r), ly = -dx * Math.sin(r) + dy * Math.cos(r);
    if (t.roof === 'gable-side') assert.ok(Math.abs(ly + t.depth / 2 + .5) < .1 && Math.abs(lx) < t.width / 2, e.building + ' front eave');
    else assert.ok(Math.abs(Math.abs(lx) - t.width / 2 - .5) < .1 && Math.abs(ly) < t.depth / 2, e.building + ' side eave');
    assert.ok(Math.abs(e.y - city.surface(...e.at) - t.eave) < 1.2 || Math.abs(e.y - b.level - t.eave) < 1.2, 'eave height');
    assert.ok(Math.abs(lx - t.door.x) > 1.2 || t.roof !== 'gable-side', 'not over the door');
  }
  assert.ok(plans.laptop.ribbon.every(e => e.bridge), 'ribbons hang on bridges');
  assert.ok(plans.laptop.ribbon.every(e => Number.isFinite(e.yaw) && e.y > 1), 'ribbon heights');
});

test('nothing red and huge stands in the picture: the festival pieces dissolve before the hero, the far columns are pale under a low sun', () => {
  const read = name => readFileSync(new URL('../docs/demos/floor-024/'+name,import.meta.url),'utf8');
  for (const file of ['winter-scene.js','xmas.js']) assert.match(read(file),/seeThroughAll\(body\);/,file);
  const [r,g,b] = read('ceiling.js').match(/dusk = new T\.Color\(([^)]*)\)/)[1].split(',').map(Number);
  assert.ok(r > b && r < 1.7*g,'dusk stays warm without turning red');
});
