import assert from 'node:assert/strict';
import test from 'node:test';
import { steps, stepAt, hint } from '../docs/demos/floor-024/guide-data.js';
import { sampleQuality, trimOf, maxTrim } from '../docs/demos/floor-024/quality.js';
import { createSettings } from '../docs/demos/floor-024/settings.js';
import { createMenu } from '../docs/demos/floor-024/menu.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createItems } from '../docs/demos/floor-024/items.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v)}; };

test('guide: five steps, each with keyboard and touch lines, and a clamped index', () => {
  assert.deepEqual(steps.map(s => s.id),['move','attack','skills','bag','map']);
  for (const s of steps) assert.ok(s.keys && s.touch && s.tip);
  assert.equal(stepAt(-3).at,0);
  assert.equal(stepAt(99).at,4);
  assert.equal(stepAt('x').at,0);
  assert.ok(hint.includes('教學'));
});

// Letters of keys, and words that only make sense with a keyboard or a mouse.
const onKeys = /[A-Z]|鍵盤|方向鍵|滑鼠|左鍵|右鍵|←|→/;
test('guide: under a finger the page names buttons on the screen and no key, with a keyboard the keys', () => {
  for (let i = 0; i < steps.length; i++) {
    const touch = stepAt(i,true), desk = stepAt(i,false);
    assert.doesNotMatch((touch.how+touch.tip).replaceAll('HP',''),onKeys);
    assert.equal(touch.how,steps[i].touch);
    assert.match(desk.how,onKeys);
    assert.equal(desk.how,steps[i].keys);
  }
});

test('guide: the menu page opens, pages through the steps and marks the tutorial as seen', () => {
  const store = memory(), settings = createSettings(store), bag = createLocalBag({store}), vitals = createVitals({max:100});
  const items = createItems({bag,vitals,sfx:{play() {}},say() {},warp:() => '',slots:() => settings.get('quick')});
  const menu = createMenu({bag,items,settings,sfx:{play() {}},story:{journal:() => []},board:null,objective:() => '',go() {}});
  assert.equal(settings.get('guided'),false);
  menu.open('guide');
  assert.equal(menu.view().page,'guide');
  assert.equal(menu.view().guide.at,0);
  assert.ok(menu.guide(3));
  assert.equal(menu.view().guide.id,'bag');
  assert.equal(settings.get('guided'),true);
  assert.equal(createSettings(store).get('guided'),true);
  menu.guide(40);
  assert.equal(menu.view().guide.at,4);
});

test('quality: slow frames cost trim steps first, then a level; trim resets with the level', () => {
  let s = {level:'laptop',slow:0,trim:0};
  const run = () => { s = sampleQuality(s.level,s.slow,100,true,s.trim); };
  const seen = [];
  for (let i = 0; i < 400; i++) { const before = JSON.stringify([s.level,s.trim]); run(); if (before !== JSON.stringify([s.level,s.trim])) seen.push([s.level,s.trim]); }
  assert.deepEqual(seen,[['laptop',1],['laptop',2],['phone',0],['phone',1],['phone',2],['low',0],['low',1],['low',2]]);
  assert.equal(s.level,'low');
  assert.equal(s.trim,maxTrim);
  assert.deepEqual(sampleQuality('laptop',0,10,true,1),{level:'laptop',slow:0,trim:1});
});

test('quality: trims only ever lower snow and shadow, and the last one turns the sun shadow off', () => {
  assert.deepEqual(trimOf(0),{snow:1,shadow:1,near:false,cast:true});
  for (let i = 1; i <= maxTrim; i++) { assert.ok(trimOf(i).snow <= trimOf(i-1).snow); assert.ok(trimOf(i).shadow <= trimOf(i-1).shadow); }
  assert.equal(trimOf(maxTrim).cast,false);
  assert.equal(trimOf(99).cast,false);
});
