// Every provider that systems.js may name has to pass the contract of its system. See floors/floor-024/system-modules.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { systems } from '../docs/demos/floor-024/systems.js';
import { sections } from '../docs/demos/floor-024/bag.js';
import { createSharedHud, translate } from '../docs/demos/floor-024/hud-shared.js';
import { keys } from '../docs/demos/floor-024/store.js';
import { heroes, slots } from '../docs/demos/floor-024/combat-data.js';
import { createActions } from '../docs/demos/floor-024/actions.js';
import { createLearned } from '../docs/demos/floor-024/learned.js';
import { createLoadout } from '../docs/demos/floor-024/loadout.js';
import { createMapState } from '../docs/demos/floor-024/map-state.js';
import { storedHero } from '../docs/demos/floor-024/heroes.js';

const read = file => readFileSync(new URL('../docs/demos/floor-024/'+file,import.meta.url),'utf8');
const memory = (data = {}) => ({data,getItem:key => data[key] ?? null,setItem(key,value) { data[key] = String(value); }});
// Puts something in place of globals for one run.
async function within(globals, run) {
  const before = Object.keys(globals).map(name => [name,Object.getOwnPropertyDescriptor(globalThis,name)]);
  for (const [name,value] of Object.entries(Object.getOwnPropertyDescriptors(globals))) Object.defineProperty(globalThis,name,{...value,configurable:true});
  try { await run(); }
  finally { for (const [name,value] of before) if (value) Object.defineProperty(globalThis,name,value); else delete globalThis[name]; }
}

test('the game gets its systems through systems.js only', () => {
  const direct = /from '\.\/(hud|hud-shared|skills|skill-system|skill-book|learned|loadout|bag|store|vitals)\.js'/;
  for (const file of ['main.js','fight.js']) assert.doesNotMatch(read(file),direct,file);
  for (const file of ['main.js','fight.js','heroes.js','quest.js','map-state.js','learned.js','loadout.js']) assert.doesNotMatch(read(file),/localStorage/,file);
});

test('store: keys keep their names, records come back, and a blocked browser only loses the record', async () => {
  assert.deepEqual(keys,{bells:'floor-024.bells',route:'floor-024.bells.map',hero:'floor-024:hero',map:'floor-024:map',learned:'floor-024:skills',loadout:'floor-024:loadout',flags:'floor-024:flags',story:'floor-024:story',growth:'floor-024:growth',bag:'floor-024:bag',board:'floor-024:board',wallet:'floor-024:wallet',shop:'floor-024:shop',settings:'floor-024:settings',mastery:'floor-024:mastery',winter:'floor-024:winter',gear:'floor-024:gear',herbs:'floor-024:herbs',chests:'floor-024:chests',ruler:'floor-024:ruler',pets:'floor-024:pets',stops:'floor-024:stops',fishing:'floor-024:fishing',mining:'floor-024:mining',life:'floor-024:life',questLog:'floor-024:quest-log',stall:'floor-024:stall'});
  const localStorage = memory();
  await within({localStorage},async () => {
    const store = await systems.store();
    assert.equal(store.getItem(keys.hero),null);
    store.setItem(keys.hero,'asuna');
    assert.equal(store.getItem(keys.hero),'asuna');
    assert.deepEqual(Object.keys(localStorage.data),['floor-024:save']);
    assert.equal(JSON.parse(localStorage.data['floor-024:save']).data[keys.hero],'asuna');
  });
  await within({get localStorage() { throw Error('blocked'); }},async () => {
    const store = await systems.store();
    assert.throws(() => store.getItem(keys.hero));
    assert.throws(() => store.setItem(keys.hero,'asuna'));
    assert.equal(storedHero(() => store).id,'kirito');
    assert.ok(createLearned(() => store).has('burst'));
    assert.equal(createLoadout(() => store).equip('kirito','slant').id,'slant');
    const map = createMapState({places:[],routes:[],yards:[]},() => store);
    map.chart([]);
    assert.match(map.warning,/未保存|不會儲存/);
  });
});

// A second provider with ten points and no healing of its own.
const createTinyVitals = () => { let now = 10; return {get now() { return now; },max:10,hurt(n) { now = Math.max(0,now-n/1000); },step() {},restore() { now = 10; }}; };
for (const [name,create] of [['own',systems.vitals],['tiny',createTinyVitals]]) test('vitals: '+name+' keeps the contract', () => {
  const v = create();
  assert.ok(v.max > 0 && v.now === v.max);
  v.hurt(1000);
  assert.ok(v.now < v.max);
  for (let i = 0; i < 60; i++) v.step(true);
  assert.ok(v.now < v.max,'a fight does not heal');
  v.hurt(1e9);
  assert.equal(v.now,0);
  v.restore();
  assert.equal(v.now,v.max);
});

test('bag: four sections, plain answers, and a listener that can leave', () => {
  const bag = systems.bag();
  assert.deepEqual(sections,['equipment','consumable','material','key']);
  for (const section of sections) assert.deepEqual(bag.items(section),[]);
  assert.equal(bag.add({item_id:'x',qty:1}),false);
  assert.equal(bag.remove('x',1),false);
  assert.equal(bag.hasKeyItem('x'),false);
  bag.subscribe(() => {})();
});

// A second provider, so that the contract is more than a description of the first: two skills for good, no guard, no energy, no book.
function createTinySkills({heroes}) {
  const all = {}, none = () => {};
  const make = hero => {
    const kit = heroes[hero].skills.slice(0,2), left = [0,0];
    let asked = -1;
    return {
      kit, guard:null, energy:0,
      ask(i) { if (!kit[i]) return '沒有這個技能'; if (left[i]) return '還在冷卻'; asked = i; return ''; },
      take() { const skill = kit[asked] ?? null; if (skill) left[asked] = 120; asked = -1; return skill; },
      forget() { asked = -1; },
      raise:() => false, release:none, lower:none, gain:none,
      meet:() => ({kind:'hit',factor:1}),
      step() { left.forEach((n,i) => { if (n) left[i]--; }); return false; },
      view:() => kit.map(({slot,name},i) => ({slot,name,locked:false,left:left[i]/120,seconds:Math.ceil(left[i]/60)}))
    };
  };
  return {rules:hero => all[hero] ??= make(hero),
    book:() => ({open:false,toggle:() => false,close:() => false,slot:() => false,pick:() => false,again:() => false,equip:() => false,demo:() => null,view:() => null})};
}
for (const [name,create] of [['own',systems.skills],['tiny',createTinySkills]]) test('skills: '+name+' keeps the contract', () => {
  const system = create({heroes,store:memory({'floor-024:map':'{}'})}); // a record of an earlier visit keeps every skill learned
  for (const hero in heroes) {
    const rules = system.rules(hero), {kit} = rules;
    assert.equal(system.rules(hero),rules,'the cooldowns of a hero are kept');
    kit.forEach((skill,i) => assert.ok(heroes[hero].skills.includes(skill) && skill.slot === slots[i]));
    for (const cell of rules.view()) {
      assert.ok(slots.includes(cell.slot) && cell.name && typeof cell.locked === 'boolean' && cell.left >= 0 && cell.left <= 1 && Number.isInteger(cell.seconds));
    }
    for (const i of slots.keys()) assert.equal(typeof rules.ask(i),'string');
    rules.forget();
    rules.release();
    assert.equal(rules.take(),null);
    assert.equal(rules.ask(1),'');
    assert.equal(rules.take(),kit[1]);
    assert.equal(rules.take(),null);
    assert.ok(rules.ask(1) && rules.view()[1].left > 0,'it cools down');
    for (let i = 0; i < 600; i++) assert.equal(typeof rules.step(),'boolean');
    assert.equal(rules.ask(1),'');
    rules.forget();
    assert.equal(rules.take(),null);
    rules.gain(5);
    assert.ok(Number.isFinite(rules.energy));
    assert.deepEqual([rules.guard,rules.meet(0)],[null,{kind:'hit',factor:1}]);
    rules.lower();
    if (!rules.raise()) continue;
    assert.ok(rules.guard);
  }
  const book = system.book(() => Infinity);
  assert.deepEqual([book.open,book.view('kirito'),book.demo('kirito'),book.close()],[false,null,null,false]);
  book.toggle('kirito');
  if (!book.open) return;
  assert.ok(book.view('kirito').skill.name && book.demo('kirito').skill);
  book.pick('kirito','slant');
  assert.notEqual(book.equip('kirito'),false);
  assert.equal(system.rules('kirito').kit[1].id,'slant','what the book puts on is in the fight at once');
  assert.ok(book.close());
});
test('skills: the own provider reads the records of earlier visits', () => {
  const store = memory({'floor-024:skills':'{"version":1,"learned":["main"]}','floor-024:loadout':'{"version":1,"kirito":{"main":"slant"}}'});
  const rules = systems.skills({heroes,store}).rules('kirito');
  assert.equal(rules.kit[1].id,'slant');
  assert.deepEqual(rules.view().map(s => s.locked),[true,false,true,true]);
});

// Just enough of a page for an interface to stand on.
function page() {
  const found = new Map(), listeners = {}, deaf = {addEventListener() {}};
  const element = () => ({
    ...deaf, dataset:{}, style:{setProperty() {}}, children:[], hidden:false, open:false, textContent:'',
    classList:{toggle() {},add() {}}, firstElementChild:{style:{},replaceWith() {},cloneNode:() => ({})}, content:{firstElementChild:{}},
    append(...nodes) { this.children.push(...nodes); }, replaceChildren(...nodes) { this.children = nodes; },
    setAttribute() {}, getAttribute:() => null, remove() {}, focus() {}, scrollIntoView() {}, setPointerCapture() {}, contains:() => false,
    querySelector(selector) { return find(selector); }, querySelectorAll:() => [],
    getBoundingClientRect:() => ({left:0,top:0,right:400,bottom:300,width:400,height:300}),
    showModal() { this.open = true; }, close() { this.open = false; }
  });
  const find = selector => {
    // The cells of the skills are filled by innerHTML, which has no meaning here.
    if (!found.has(selector)) found.set(selector,Object.assign(element(),selector.startsWith('[data-act') && {children:[element(),element(),element()]},
      selector === 'nav' && {children:Array.from({length:8},element)}));
    return found.get(selector);
  };
  const document = {...deaf,documentElement:element(),head:element(),body:element(),createElement:element,querySelector:find};
  return {find,canvas:element(),globals:{document,addEventListener(type,run) { (listeners[type] ??= []).push(run); },innerWidth:1280,innerHeight:720,setTimeout,clearTimeout},
    fire:(type,event = {}) => listeners[type].forEach(run => run({type,preventDefault() {},...event}))};
}
const scene = {board:'晴',objective:'找航簿',warning:'',canReset:false,prompt:{target:'logbook',label:'翻閱航簿'},dialog:null,place:'漁港',crossing:'',message:'',status:'',
  party:[{slot:1,id:'kirito',name:'桐人',active:true},{slot:2,id:'asuna',name:'亞絲娜',active:false}],
  combat:{ready:true,count:0,numbers:[],skills:[{slot:'dash',name:'音速衝擊',locked:false,left:0,seconds:0},{slot:'main',name:'垂直弧斬',locked:false,left:.5,seconds:2},
    {slot:'guard',name:'格擋',locked:false,left:0,seconds:0},{slot:'burst',name:'水平四方斬',locked:false,left:0,seconds:0,full:.42}]},
  book:null,sound:true,mapOpen:false,mapNote:'',ready:true,travel:{points:[],chosen:null,blocked:''}};
// Stands in for the files of the shared interface, which come with the main project.
function sharedParts(calls) {
  const note = name => (...values) => calls.push([name,...values]);
  return async () => ({
    createActionBridge:adapter => ({send(event) { if (event.type === 'reset') adapter.reset(event.reason); }}),
    createTouchHud:() => ({el:{classList:{toggle() {}}},...Object.fromEntries(
      ['setSkills','setWheel','setParty','setHp','setMinimap','showMinimap','registerInteract','clearInteract'].map(name => [name,note(name)]))})
  });
}
const interfaces = {own:systems.hud(null),bare:systems.hud('off'),shared:canvas => createSharedHud(canvas,sharedParts([])),
  'shared without its files':canvas => createSharedHud(canvas,async () => { throw Error('404'); })};
for (const [name,create] of Object.entries(interfaces)) test('hud: '+name+' keeps the contract', async t => {
  t.mock.method(console,'warn',() => {});
  const {canvas,globals,find,fire} = page();
  await within(globals,async () => {
    const hud = await create(canvas), sent = [], resets = [];
    hud.setMinimap({});
    hud.setMap({...canvas});
    hud.connect({dispatch(event) { sent.push(event); return 'accepted'; },reset(reason) { resets.push(reason); }});
    hud.render(scene);
    hud.tick(.016);
    for (const [code,id] of [['KeyF','world.interact'],['KeyM','ui.map'],['KeyC','ui.character'],['KeyB','ui.inventory'],['KeyQ','combat.dash'],['KeyE','combat.skill'],['KeyT','combat.burst']]) {
      fire('keydown',{code});
      assert.equal(sent.pop().id,id);
    }
    fire('keydown',{code:'KeyW'});
    assert.deepEqual(sent.pop(),{id:'move.forward',phase:'start'});
    fire('blur');
    assert.ok(resets.includes('blur'));
    hud.render({...scene,mapOpen:true});
    await null;
    assert.ok(name === 'bare' ? sent.some(e => e.id === 'ui.back') : find('#menu').open,'a panel is shown or closed again');
    const {x,y,share} = hud.stage();
    assert.ok([x,y,share].every(Number.isFinite));
    if (name.endsWith('files')) assert.match(find('#heroMessage').textContent,/共用介面沒有載入/);
  });
});
test('hud: the shared buttons, the wheel and the prompt get their names, and only when something has changed', async () => {
  const {canvas,globals} = page(), calls = [];
  await within(globals,async () => {
    const hud = await createSharedHud(canvas,sharedParts(calls));
    hud.render(scene);
    const got = Object.fromEntries(calls.map(([name,...values]) => [name,values[0]]));
    assert.deepEqual(got.setSkills.map(s => s.label),[['垂直弧斬','2 秒'],['水平四方斬','42%']]);
    assert.deepEqual(got.setWheel.map(s => [s.dir,s.id,s.label[0]]),[['up','combat.parry','格擋'],['right','combat.dash','音速衝擊'],['left','ui.map','地圖'],['down','ui.character','技能書']]);
    assert.deepEqual(got.registerInteract,{id:'logbook',label:['翻閱航簿',''],icon:'hand'});
    assert.deepEqual(got.setParty.map(p => [p.slot,p.active]),[[1,true],[2,false]]);
    assert.ok(!('setHp' in got));
    calls.length = 0;
    hud.render({...scene});
    assert.deepEqual(calls,[]);
    hud.render({...scene,hp:{now:50,max:100},prompt:null,combat:null});
    assert.deepEqual(calls.map(([name]) => name),['setSkills','setWheel','clearInteract','setHp']);
  });
});
test('hud: the shared bridge speaks to the actions of this floor', () => {
  const got = [];
  let fighting = false;
  const take = ({id,phase}) => { got.push(id.split('.')[1]+':'+phase); };
  const actions = createActions(Object.fromEntries(['move.sprint','combat.attack','combat.skill','combat.burst','combat.dash','combat.parry','world.interact','ui.map'].map(id => [id,take])));
  const words = translate(actions.dispatch,() => fighting), say = (id,phase = 'fire') => words.dispatch({id,phase,time:1});
  for (const id of ['combat.attack','combat.skill','combat.burst','combat.dash','world.interact','ui.map','ui.wheel']) assert.equal(say(id),'accepted',id);
  assert.equal(say('move.jump','start'),'unsupported');
  assert.equal(say('move.left','start'),'accepted');
  assert.equal(actions.right,-1);
  assert.equal(say('move.left','stop'),'accepted');
  got.length = 0;
  for (const phase of ['tap','hold','stop']) assert.equal(say('move.sprint',phase),'accepted');
  fighting = true;
  assert.equal(say('move.sprint','tap'),'accepted');
  assert.equal(say('move.sprint','hold'),'unsupported');
  assert.deepEqual(got.splice(0),['sprint:fire','sprint:start','sprint:stop','sprint:fire']);
  // The wheel cannot be held, so a guard comes down by itself after a second.
  assert.equal(say('combat.parry'),'accepted');
  for (let i = 0; i < 59; i++) words.tick(1/60);
  assert.deepEqual(got,['parry:start']);
  words.tick(1/30);
  assert.deepEqual(got,['parry:start','parry:stop']);
});
