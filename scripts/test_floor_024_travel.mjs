import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTravel } from '../docs/demos/floor-024/travel.js';
import { createActions } from '../docs/demos/floor-024/actions.js';
import { createMapState, mapData, inside } from '../docs/demos/floor-024/map-state.js';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { nearby, progress, progress2 } from '../docs/demos/floor-024/quest.js';
import { slide } from '../docs/demos/floor-024/walk.js';
import { field as sunkenTown } from '../docs/demos/floor-024/sunken-plan.js';
import { field as reedShore } from '../docs/demos/floor-024/reed-ground.js';
import { speeds, wish } from '../docs/demos/floor-024/mover.js';

// As main.js does it, at walking speed.
const walk = (p,forward,right,yaw,dt,ground) => slide(p,...wish({forward,right,yaw}).map(v => v*speeds.walk*dt),ground);
const read = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url)));
const world = read('data'), shapes = read('shapes'), city = createCity(read('city'));
const data = mapData(world,shapes), land = createLand(data,city,[sunkenTown,reedShore]), isle = land.islands.find(i => i.ring);
const place = id => data.places.find(p => p.id === id);
const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const key = 'floor-024:map';
const planned = ['bellback-arena'];

function memory(entries = {}) {
  const items = new Map(Object.entries(entries));
  return {items, writes:0, getItem:k => items.get(k) ?? null, setItem(k,v) { this.writes++; items.set(k,v); }};
}
function setup({saved, review, storage = memory(saved ? {[key]:saved} : {}), ...options} = {}) {
  const map = createMapState(data,() => storage,review), moves = [];
  const player = {point:[0,0],yaw:1.31};
  const travel = createTravel({map, at:() => player.point, move(p) {
    moves.push(p.id);
    player.point = p.arrive;
    player.yaw = p.yaw;
  }, ...options});
  return {map,travel,player,moves,storage};
}
const enter = ({map,player},id) => { player.point = place(id).arrive; map.update(player.point,.1); };
const settle = () => new Promise(setImmediate);
async function run(travel, seconds, dt = 1/60) {
  for (let t=0;t<seconds;t+=dt) { travel.step(dt); await settle(); }
}
const both = JSON.stringify({version:1,places:['panareze','dawn-harbor'],routes:['panareze--dawn-harbor'],charts:[]});

test('a stone works once its place has been walked to, not when only seen or on a chart', async () => {
  const game = setup(), {map,travel,player} = game, ids = () => travel.view().points.map(p => p.id);
  assert.deepEqual(ids(),['panareze','training-yard']);
  map.update([-300,0],.1);
  map.chart(['duel-island']);
  assert.deepEqual([map.level('dawn-harbor'),map.level('duel-island')],['seen','chart']);
  player.point = [-300,0];
  for (const id of ['dawn-harbor','duel-island']) assert.equal(travel.request(id),'還沒走到過這裡');
  travel.step(.1);
  assert.equal(travel.view().notice,'');
  enter(game,'dawn-harbor');
  travel.step(.1);
  assert.equal(travel.view().notice,'路石記住你了：晨曦漁港');
  await run(travel,4.1,.1);
  assert.equal(travel.view().notice,'');
  enter(game,'duel-island');
  assert.deepEqual(ids().sort(),['dawn-harbor','duel-island','panareze','training-yard']);
});

test('arrival spots are clear to stand on, near their stone and away from quest targets', () => {
  const opened = data.places.filter(p => p.open);
  assert.deepEqual(opened.filter(p => p.stone).map(p => p.id).sort(),['dawn-harbor','duel-island','mist-isles','old-sluice','panareze','reed-shore','sunken-town']);
  for (const {id,arrive:[x,y],stone,outline,level} of opened) {
    for (let i=0;i<40;i++) {
      const r = (i%4+1)/4, a = i*Math.PI/20, px = x+r*Math.cos(a), py = y+r*Math.sin(a);
      assert.notEqual(city.stand(px,py,level,land.on) ?? land.stand(px,py,level),null,id+' '+px+', '+py);
      assert.equal(nearby({x:px,z:-py},isle.spots),null,id);
    }
    assert.ok(inside([x,y],outline) && inside(stone,outline),id);
    const far = gap([x,y],stone);
    // The plaza uses its gate, 4.5 m ahead, so no prompt shows on every arrival there.
    const model = land.props.find(p => p.kind === 'travel-stone' && gap(p.center,stone) < .01);
    assert.deepEqual(model?.center,id === 'panareze' ? undefined : stone,id);
    if (model) assert.equal(land.stand(stone[0]+.8,stone[1],level),null,id+' can be walked through');
    assert.ok(id === 'panareze' ? far > 2.6 && far < 5 : far >= 1.5 && far <= 2.5,id+' '+far);
  }
});

test('every open stone can be reached on foot', () => {
  for (const {id,arrive:[x,y],stone,level} of data.places.filter(p => p.open)) {
    const p = {x,y:level,z:-y}, yaw = Math.atan2(y-stone[1],x-stone[0]);
    let best = Infinity;
    for (let i=0;i<172;i++) {
      walk(p,1,0,yaw,1/60,{city,land});
      best = Math.min(best,gap([p.x,-p.z],stone));
    }
    assert.ok(best < 2.6,id+' stops '+best+' m away');
  }
});

test('old map records unlock what they list and are left untouched', () => {
  const {travel,storage} = setup({saved:both});
  assert.deepEqual(travel.view().points.map(p => p.id).sort(),['dawn-harbor','panareze','training-yard']);
  travel.step(.1);
  assert.equal(travel.view().notice,'');
  assert.equal(storage.items.get(key),both);
  assert.equal(storage.writes,0);
  const blocked = {getItem() { throw Error(); },setItem() { throw Error(); }};
  for (const broken of [{saved:'{oops'},{storage:blocked}]) {
    const game = setup(broken);
    assert.deepEqual(game.travel.view().points.map(p => p.id),['panareze','training-yard']);
    enter(game,'dawn-harbor');
    assert.ok(game.travel.usable('dawn-harbor'));
  }
});

test('a trip lasts half a second at any frame rate and moves once in full darkness', async () => {
  for (const rate of [30,60,144]) {
    const {travel,moves} = setup({saved:both});
    assert.equal(travel.request('dawn-harbor'),'');
    let frames = 0, black = 0;
    while (travel.moving && frames < 999) {
      travel.step(1/rate);
      await settle();
      frames++;
      const {dark,phase} = travel.view();
      assert.ok(dark >= 0 && dark <= 1,phase+' '+dark);
      if (phase === 'hold') black++;
    }
    assert.ok(Math.abs(frames/rate-.5) <= 1/rate+1e-9,rate+' FPS: '+frames/rate);
    assert.ok(black/rate >= .1-1/rate-1e-9,rate+' FPS: black for '+black/rate);
    assert.equal(moves.length,1);
    assert.equal(moves[0],'dawn-harbor');
    assert.equal(travel.view().dark,0);
  }
});

test('the player is moved while the screen is black', async () => {
  const map = createMapState(data,() => memory({[key]:both}));
  let seen = null, last = 0;
  const travel = createTravel({map,at:() => [0,0],move() { seen = last; }});
  travel.request('dawn-harbor');
  for (let i=0;i<60;i++) { travel.step(1/60); await settle(); last = travel.view().dark; }
  assert.equal(seen,1);
});

test('every refusal gives its own text and leaves the player alone', () => {
  const texts = {duel:'決鬥中不能傳送',boss:'守層戰中不能傳送',trial:'先按 Esc 結束挑戰',down:'倒下時不能傳送',
    combat:'離開敵人 8 秒後再試',cargo:'現在不能傳送'};
  let code = '';
  const {travel,moves} = setup({saved:both,busy:() => code});
  const refused = (id,text) => {
    assert.equal(travel.request(id),text);
    assert.equal(travel.view().phase,'idle');
    assert.equal(moves.length,0);
  };
  for (code in texts) {
    refused('dawn-harbor',texts[code]);
    assert.equal(travel.view().blocked,texts[code]);
  }
  code = '';
  assert.equal(travel.view().blocked,'');
  refused('duel-island','還沒走到過這裡');
  refused('panareze','你已經在這裡');
  for (const id of [...planned,'nowhere',undefined]) refused(id,'這裡尚未開放');
  assert.equal(travel.request('dawn-harbor'),'');
  assert.equal(travel.request('dawn-harbor'),'正在傳送');
});

test('a slow place keeps the screen black, and a lost one gives up without moving', async () => {
  let finish, fail;
  const slow = setup({saved:both,prepare:() => new Promise((yes,no) => { finish = yes; fail = no; })});
  slow.travel.request('dawn-harbor');
  await run(slow.travel,3);
  assert.deepEqual([slow.travel.view().phase,slow.travel.view().dark,slow.moves.length],['hold',1,0]);
  finish();
  await settle();
  slow.travel.step(1/60);
  assert.equal(slow.moves.length,1);
  assert.ok(slow.travel.view().dark > .85,'fades in after a long wait');
  await run(slow.travel,.3);
  slow.player.point = [0,0];
  for (const end of [() => fail(Error('gone')),() => run(slow.travel,10)]) {
    assert.equal(slow.travel.request('dawn-harbor'),'');
    await run(slow.travel,.4);
    await end();
    await run(slow.travel,.3);
    assert.equal(slow.moves.length,1);
    assert.equal(slow.travel.view().notice,'那裡沒有下載完，請檢查網路後再試一次');
    assert.equal(slow.travel.moving,false);
  }
  finish(); // An answer after giving up must not count for the next trip.
  await settle();
  slow.travel.request('dawn-harbor');
  await run(slow.travel,1);
  assert.equal(slow.travel.view().phase,'hold');
});

test('input is let go during a trip and the camera turns to the planned heading', async () => {
  const {travel} = setup({saved:both});
  const actions = createActions({'travel.to':e => travel.request(e.place) === ''},() => travel.moving,() => {},1.31);
  actions.dispatch({id:'move.forward',phase:'start'});
  assert.equal(actions.dispatch({id:'travel.to',place:'dawn-harbor'}),'accepted');
  assert.equal(actions.forward,0);
  assert.equal(actions.dispatch({id:'move.forward',phase:'start'}),'rejected');
  assert.equal(actions.dispatch({id:'travel.to',place:'dawn-harbor'}),'rejected');
  actions.face(place('dawn-harbor').yaw);
  assert.equal(actions.yaw,-.29);
});

test('a trip changes neither quest records nor the map record', async () => {
  const storage = memory({[key]:both}), first = progress(storage), second = progress2(storage);
  first.record('logbook'); second.record();
  const before = [...storage.items], game = setup({storage});
  game.travel.request('dawn-harbor');
  await run(game.travel,.6);
  game.map.update(game.player.point,.1);
  assert.equal(game.moves.length,1);
  assert.deepEqual([...storage.items],before);
});

test('review opens all eight stones and never saves', async () => {
  const {travel,map,moves,player,storage} = setup({review:true});
  assert.equal(travel.view().points.length,9);
  for (const id of [...planned,'old-sluice','reed-shore','sunken-town','duel-island','dawn-harbor','mist-isles','panareze']) {
    assert.equal(travel.request(id),'',id);
    await run(travel,.6);
    map.update(player.point,.1);
  }
  assert.equal(moves.length,8);
  assert.equal(storage.writes,0);
});
test('the training yard can be travelled to without having been walked to', async () => {
  const game = setup(), {travel,moves} = game, [yard] = data.yards;
  assert.equal(travel.request('training-yard'),'');
  await run(travel,2);
  assert.equal(moves.at(-1),'training-yard');
  assert.equal(city.stand(...yard.arrive,yard.level),yard.level);
  assert.ok(Math.hypot(yard.arrive[0]-yard.stone[0],yard.arrive[1]-yard.stone[1]) < 2.6);
});

// The phone checklist: every scene has a stone; ?travel=all opens them all; in normal play each waits until visited.
import { stops, checklist, allOpen } from '../docs/demos/floor-024/travel-stops.js';
import { field as lockChamber } from '../docs/demos/floor-024/chamber-plan.js';
const fullLand = createLand(data,city,[sunkenTown,reedShore,lockChamber]);
const tour = (options = {}) => {
  let here = [0,0];
  const storage = options.storage ?? memory(), map = createMapState(data,() => storage,false);
  const travel = createTravel({map,stops,store:storage,at:() => here,move:() => {},...options});
  return {travel,map,storage,go:p => { here = p; map.update(p,.1); travel.step(.1); }};
};

test('every scene of the phone checklist has a travel stone that stands on ground', () => {
  const {travel} = tour({all:true});
  const ids = travel.points().map(p => p.place.id);
  for (const [name,id] of Object.entries(checklist)) {
    assert.ok(ids.includes(id),name);
    const p = travel.place(id);
    if (p.stop) assert.notEqual(fullLand.stand(p.arrive[0],p.arrive[1],p.level),null,name+' arrival is walkable');
  }
});

test('?travel=all opens every stone and lists it on the map', () => {
  assert.equal(allOpen('?travel=all'),true);
  assert.equal(allOpen('?travel=1'),false);
  const {travel} = tour({all:true});
  for (const id of Object.values(checklist)) assert.ok(travel.usable(id),id);
  assert.deepEqual(new Set(travel.view().points.map(p => p.id)),new Set(travel.points().map(p => p.place.id)));
  assert.equal(travel.request('bellback-arena'),'');
});

test('in normal play a stone must be visited first, and a visited stop is remembered', () => {
  const t = tour();
  for (const id of ['dawn-harbor','channel-causeway','bellback-arena','mist-isles']) assert.equal(t.travel.usable(id),false,id);
  assert.equal(t.travel.request('channel-causeway'),'還沒走到過這裡');
  t.go(stops[0].arrive);
  assert.equal(t.travel.usable('channel-causeway'),true);
  assert.equal(t.travel.usable('bellback-arena'),false);
  const again = tour({storage:t.storage});
  assert.equal(again.travel.usable('channel-causeway'),true);
  assert.equal(again.travel.usable('bellback-arena'),false);
});
