import assert from 'node:assert/strict';
import test from 'node:test';
import { createSettings, defaults, rows, levels, quickSlots } from '../docs/demos/floor-024/settings.js';
import { createMenu } from '../docs/demos/floor-024/menu.js';
import { describe } from '../docs/demos/floor-024/item-info.js';
import { createItems } from '../docs/demos/floor-024/items.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { createActions } from '../docs/demos/floor-024/actions.js';
import { talkStory } from '../docs/demos/floor-024/story-talk.js';
import { initialQuality, sampleQuality } from '../docs/demos/floor-024/quality.js';
import { keys } from '../docs/demos/floor-024/store.js';

const memory = () => { const data = new Map(); return {getItem:k => data.get(k) ?? null,setItem:(k,v) => data.set(k,v),data}; };
function make(store = memory()) {
  const bag = createLocalBag({store}), settings = createSettings(store), vitals = createVitals({max:1000}), played = [], gone = [];
  const items = createItems({bag,vitals,sfx:{play:n => played.push(n)},say() {},warp:() => '',slots:() => settings.get('quick')});
  const keep = {id:'ledger',title:'帳冊',text:'一本帳冊',detail:'第三頁'};
  const menu = createMenu({bag,items,settings,sfx:{play:n => played.push(n)},story:{journal:() => [keep]},board:null,objective:() => '去廣場',go:to => gone.push(to)});
  return {store,bag,settings,vitals,items,menu,played,gone};
}

test('settings: defaults, clean values, steps and the record that survives a reload', () => {
  const m = make();
  assert.equal(m.settings.get('music'),1);
  assert.equal(m.settings.get('quality'),'auto');
  m.settings.step('music',-1);
  assert.ok(m.settings.get('music') < 1);
  m.settings.set('sensitivity',99);
  assert.ok(m.settings.get('sensitivity') <= 2);
  m.settings.set('quality','bogus');
  assert.equal(m.settings.get('quality'),'auto');
  m.settings.set('skipStory',true);
  const again = createSettings(m.store);
  assert.equal(again.get('skipStory'),true);
  assert.equal(again.get('music'),m.settings.get('music'));
  assert.deepEqual(Object.keys(defaults).sort(),['buzz','foeTurn','guided','music','quality','quick','sensitivity','shake','skipStory','sfx','sort'].sort());
  assert.equal(defaults.foeTurn,true);
  assert.ok(rows.some(row => row.key === 'foeTurn' && row.kind === 'toggle'));
  assert.ok(rows.length >= 5);
  assert.deepEqual(levels,{high:'laptop',mid:'phone',low:'low'});
  assert.equal(quickSlots,3);
});

test('settings: a broken record is kept as it is and the defaults are used', () => {
  const store = memory();
  store.setItem(keys.settings,'{broken');
  const settings = createSettings(store);
  assert.equal(settings.get('music'),1);
  assert.ok(settings.warning);
  settings.set('music',.5);
  assert.equal(store.getItem(keys.settings),'{broken');
});

test('settings: listeners hear the key that changed', () => {
  const m = make(), heard = [];
  m.settings.subscribe(k => heard.push(k));
  m.settings.set('sfx',.4);
  assert.deepEqual(heard,['sfx']);
});

test('the menu opens on the backpack, lists its eight pages and closes in one step', () => {
  const m = make();
  assert.equal(m.menu.view(),null);
  assert.ok(m.menu.toggle());
  assert.equal(m.menu.view().page,'bag');
  assert.deepEqual(m.menu.view().pages.map(e => e.page),['bag','log','gear','skills','map','guide','save','settings']);
  m.menu.show('settings');
  assert.equal(m.menu.view().page,'settings');
  m.menu.toggle();
  assert.equal(m.menu.opened,false);
});

test('the inventory key opens the backpack and a second press closes it', () => {
  const m = make();
  m.menu.bag();
  assert.equal(m.menu.view().page,'bag');
  m.menu.bag();
  assert.equal(m.menu.opened,false);
});

test('skills and the map close the menu and hand over', () => {
  const m = make();
  m.menu.open();
  assert.ok(m.menu.show('skills'));
  assert.equal(m.menu.opened,false);
  m.menu.open();
  m.menu.show('map');
  assert.deepEqual(m.gone,['skills','map']);
});

test('the backpack has three tabs with counts, the story keepsakes sit under key items', () => {
  const m = make();
  m.bag.add('potion',2);
  m.bag.add('wood',3);
  m.menu.bag();
  const {tabs,list} = m.menu.view().bag;
  assert.deepEqual(tabs.map(t => t.id),['consumable','material','key']);
  assert.deepEqual(list.map(i => i.id),['potion']);
  m.menu.tab('material');
  assert.deepEqual(m.menu.view().bag.list.map(i => i.id),['wood']);
  m.menu.tab('key');
  const key = m.menu.view().bag;
  assert.equal(key.list[0].name,'帳冊');
  assert.equal(key.selected.use,false);
  assert.equal(key.selected.drop,false);
  assert.equal(m.menu.tab('nothing'),false);
});

test('sorting by name, count and newest changes the list order and is kept', () => {
  const m = make();
  m.bag.add('potion',1);
  m.bag.add('bun',5);
  m.bag.add('crystal-heal',3);
  m.menu.bag();
  const order = by => { m.menu.sort(by); return m.menu.view().bag.list.map(i => i.id); };
  assert.deepEqual(order('count'),['bun','crystal-heal','potion']);
  assert.deepEqual(order('new'),['crystal-heal','bun','potion']);
  assert.equal(createSettings(m.store).get('sort'),'new');
  assert.equal(m.menu.sort('nope'),false);
});

test('using a consumable from the page spends one and says what it did', () => {
  const m = make();
  m.bag.add('potion',2);
  m.vitals.hurt(500);
  m.menu.bag();
  assert.ok(m.menu.use('potion'));
  assert.equal(m.bag.count('potion'),1);
  assert.ok(m.menu.view().note);
  m.menu.tab('material');
  assert.equal(m.menu.use('potion'),false);
});

test('dropping asks first, takes one or all, and never touches key items', () => {
  const m = make();
  m.bag.add('wood',4);
  m.menu.bag();
  m.menu.tab('material');
  m.menu.drop('wood');
  assert.equal(m.bag.count('wood'),4);
  assert.match(m.menu.view().bag.selected.confirm,/1/);
  m.menu.drop('wood');
  assert.equal(m.bag.count('wood'),3);
  m.menu.drop('wood',true);
  assert.equal(m.bag.count('wood'),3);
  m.menu.drop('wood',true);
  assert.equal(m.bag.count('wood'),0);
  m.menu.tab('key');
  assert.equal(m.menu.drop('story:ledger'),false);
  assert.match(m.menu.view().note,/不能丟棄/);
});

test('quick slots: assigning, swapping, and the bar and the keys follow the slots', () => {
  const m = make();
  m.bag.add('potion',2);
  m.bag.add('crystal-heal');
  m.bag.add('bun');
  m.menu.bag();
  assert.deepEqual(m.menu.view().bag.slots.map(s => s.id),['potion','crystal-heal','potion-rich']);
  m.menu.select('bun');
  assert.ok(m.menu.assign(1,'bun'));
  assert.deepEqual(m.settings.get('quick'),['bun','crystal-heal','potion-rich']);
  assert.deepEqual(m.items.bar().map(b => b.id),['bun','crystal-heal']);
  assert.equal(m.items.slotItem(1),'bun');
  assert.ok(m.menu.assign(2,'bun'));
  assert.deepEqual(m.settings.get('quick'),['crystal-heal','bun','potion-rich']);
  assert.equal(m.menu.assign(4,'bun'),false);
  assert.equal(m.menu.assign(1,'wood'),false);
  assert.equal(m.menu.assign(1,'potion-rich'),false);
});

test('the settings page steps values and the page is closed to others', () => {
  const m = make();
  assert.equal(m.menu.setting('music',-1),false);
  m.menu.open('settings');
  const before = m.settings.get('music');
  assert.ok(m.menu.setting('music',-1));
  assert.ok(m.settings.get('music') < before);
  const rowsView = m.menu.view().settings.rows;
  assert.ok(rowsView.every(r => r.label && r.text !== undefined));
  assert.deepEqual(rowsView.map(r => r.key),rows.map(r => r.key));
});

test('the log page shows the goal and the keepsakes', () => {
  const m = make();
  m.menu.open('log');
  const log = m.menu.view().log;
  assert.equal(log.objective,'去廣場');
  assert.ok(log.sections.some(s => s.rows.some(r => r.title === '帳冊')));
});

test('item text comes from the data: where a material drops, what a consumable costs', () => {
  assert.equal(describe('potion').section,'consumable');
  assert.ok(describe('potion').facts.some(f => /Col/.test(f[1])));
  assert.equal(describe('wood').section,'material');
});

test('menu events pass while the world is paused, and the camera turn follows the sensitivity', () => {
  let paused = true, hit = 0;
  const handlers = Object.fromEntries(['ui.menu','menu.page','menu.tab','menu.sort','menu.select','menu.use','menu.drop','menu.slot','menu.setting'].map(id => [id,() => { hit++; }]));
  let turn = 1;
  const actions = createActions({...handlers,'item.use':() => true},() => paused,() => {},0,() => turn);
  for (const id of Object.keys(handlers)) assert.equal(actions.dispatch({id}),'accepted',id);
  assert.equal(actions.dispatch({id:'item.use',slot:1}),'rejected');
  paused = false;
  actions.dispatch({id:'camera.look',dx:100});
  const a = actions.yaw;
  turn = 2;
  actions.dispatch({id:'camera.look',dx:100});
  assert.ok(Math.abs((actions.yaw - a) - 2*a) < 1e-9);
  assert.equal(hit,9);
});

test('the skip-story preset skips a scene as it starts and keeps its results', () => {
  const store = memory(), player = {x:0,y:0,z:0};
  const quest = {target:() => null,inspect:() => 'quest',close:() => 'closed',update:() => null,paused:() => false,view:() => ({prompt:null}),resetDamaged() {},pack:() => false};
  let skip = false;
  const talk = talkStory({store,player,idle:() => true,stone:() => false,ride() {},skipAll:() => skip},quest);
  talk.update(.1);
  const first = talk.paused();
  assert.equal(typeof first,'boolean');
  skip = true;
  talk.update(.1);
  talk.update(.1);
  assert.equal(talk.paused(),false);
});

test('the quality setting picks a tier, and the low tier is a choice as well as the last resort', () => {
  assert.equal(initialQuality(false,'low'),'low');
  assert.equal(initialQuality(true,'laptop'),'laptop');
  assert.equal(initialQuality(true,undefined),'phone');
  assert.equal(initialQuality(false,null),'laptop');
  assert.equal(sampleQuality('low',9999,100,true).level,'low');
});

test('gear page: both heroes, the pieces with why a hero cannot wear one, and wear or take off through the menu', async () => {
  const { createGear } = await import('../docs/demos/floor-024/gear.js');
  const { createWallet } = await import('../docs/demos/floor-024/wallet.js');
  const m = make(), wallet = createWallet(m.store);
  wallet.add(5000);
  const gear = createGear({store:m.store,bag:m.bag,wallet,level:() => 38});
  const menu = createMenu({gear,bag:m.bag,items:m.items,settings:m.settings,sfx:{play() {}},story:{journal:() => []},board:null,objective:() => '',go() {}});
  gear.buy('s1');
  menu.open('gear');
  const view = menu.view().gear;
  assert.deepEqual(view.heroes.map(h => h.id),['kirito','asuna']);
  assert.equal(view.pieces.length,1);
  assert.equal(view.pieces[0].can.kirito,'');
  assert.ok(view.pieces[0].can.asuna);
  assert.equal(menu.equip({hero:'asuna',uid:view.pieces[0].uid}),false);
  assert.ok(menu.equip({hero:'kirito',uid:view.pieces[0].uid}));
  assert.equal(menu.view().gear.heroes[0].slots[0].piece.name,'岸尺');
  assert.equal(menu.view().gear.pieces[0].can.kirito,'已穿戴');
  assert.ok(menu.equip({hero:'kirito',slot:'weapon'}));
  assert.equal(menu.view().gear.heroes[0].slots[0].piece,null);
  menu.show('bag');
  assert.equal(menu.equip({hero:'kirito',slot:'weapon'}),false);
});

test('the bag filter narrows every tab by part of a name, is not saved and needs the bag page open', () => {
  const m = make();
  assert.equal(m.menu.filter('藥'),false,'closed menu');
  m.bag.add('potion',2);
  m.bag.add('wood',3);
  m.menu.toggle();
  const all = m.menu.view().bag;
  const potion = all.list[0].name, part = potion.slice(0,1);
  assert.ok(m.menu.filter(part));
  const some = m.menu.view().bag;
  assert.equal(some.query,part);
  assert.ok(some.list.every(i => i.name.includes(part)) && some.list.length >= 1);
  assert.ok(m.menu.filter('沒有這種東西'));
  assert.equal(m.menu.view().bag.list.length,0);
  assert.match(m.menu.view().bag.empty,/沒有名稱含/);
  assert.ok(m.menu.filter(''));
  assert.equal(m.menu.view().bag.list.length,all.list.length);
  assert.equal(m.store.getItem(keys.settings)?.includes('沒有這種東西') ?? false,false);
});
