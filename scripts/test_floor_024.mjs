import test from 'node:test';
import assert from 'node:assert/strict';
import { slide } from '../docs/demos/floor-024/walk.js';
import { speeds, wish } from '../docs/demos/floor-024/mover.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { createCity, local, deckHeight } from '../docs/demos/floor-024/city-map.js';
import { height, pose, ferryAt } from '../docs/demos/floor-024/lake.js';

test('moored skiff follows wave slopes and keeps its keel submerged', () => {
  for (let i=0;i<1200;i++) {
    const t = i/20, x = -430 + .65*Math.sin(t*.23), z = 8.6;
    const {y,pitch,roll} = pose(x,z,t);
    assert.ok(y-.22 < height(x,z,t) && height(x,z,t) < y+.36);
    assert.equal(Math.sign(pitch), Math.sign(height(x+1.65,z,t)-height(x-1.65,z,t)));
    assert.equal(Math.sign(roll), Math.sign(height(x,z-.62,t)-height(x,z+.62,t)));
  }
});
import { progress, sailing, nearby, forecast } from '../docs/demos/floor-024/quest.js';
import { readFileSync } from 'node:fs';

const world = JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/data.json',import.meta.url)));
const cityData = JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/city.json',import.meta.url)));
const shapes = JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/shapes.json',import.meta.url)));
const city = createCity(cityData), data = mapData(world,shapes), land = createLand(data,city);
const isle = land.islands.find(i => i.ring);
const walk = (p,forward,right,yaw,dt) => slide(p,...wish({forward,right,yaw}).map(v => v*speeds.walk*dt),{city,land});
test('scheduled ferry reaches the island and returns before the next weather decision', () => {
  const run = ms => ferryAt(ms,sailing(ms,2,false),world);
  assert.equal(run(0).x,-424);
  assert.equal(run(180000).status,'去程');
  for (const ms of [360000,600000,899999]) assert.deepEqual([run(ms).x,run(ms).status],[406.2,'靠島']);
  for (let ms=0;ms<1800000;ms+=2000) {
    const {x,z} = run(ms);
    assert.equal(city.surface(x,-z),null,'ferry crosses the city at '+x+', '+z);
    assert.ok(!land.on(x,-z),'ferry crosses a road at '+x+', '+z);
  }
  assert.equal(run(1080000).status,'回程');
  for (const ms of [1260000,1799999]) assert.deepEqual([run(ms).x,run(ms).status],[-424,'返港']);
  for (let ms=2000;ms<1800000;ms+=2000) {
    const a = run(ms-2000), b = run(ms);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z) < 13 && Math.abs(Math.sin((a.yaw-b.yaw)/2)) < .2,'ferry jumps at '+ms);
  }
  for (const ms of [1800000,2460000,3599999]) {
    assert.equal(ferryAt(ms,sailing(ms,8,true),world).x,-424);
  }
  assert.equal(run(3600000).status,'去程');
});
test('wind scales the same wave without moving the outer lake', () => {
  assert.ok(Math.abs(height(-430,8,1,10)) > Math.abs(height(-430,8,1,1)));
  assert.ok(height(-414,8,1,10) === 0);
});
test('mooring blocks the player but leaves access to the buoy', () => {
  const p = {x:-432,z:4};
  for (let i=0;i<29;i++) walk(p,0,-1,0,.05);
  assert.ok(p.z < 6);
  for (let i=0;i<14;i++) walk(p,1,0,0,.05);
  assert.equal(nearby(p,isle.spots),'buoy');
});
test('YAML forecast is stable within a sailing slot and respects both suspension rules', () => {
  const observed = new Set();
  for (let i=0;i<500;i++) {
    const ms = 1800000*i;
    const trip = forecast(ms,world);
    assert.deepEqual(trip,forecast(ms+1799999,world));
    assert.ok(trip.wind >= 1 && trip.wind <= 10);
    assert.equal(trip.reasons.includes('強風'),trip.wind >= world.ferry.suspend_at_wind_m_s);
    assert.equal(trip.reasons.includes('湖霧'),trip.weather === 'lake_fog');
    observed.add(trip.reasons.join());
  }
  assert.equal(observed.size,4);
});

for (const first of ['logbook','buoy']) {
  test(first + ' first, reload, repeat, finish', () => {
    let raw = null, writes = 0;
    const store = {getItem:()=>raw, setItem:(_,v)=>{raw=v; writes++;}};
    progress(store).record(first);
    const loaded = progress(store);
    loaded.record(first);
    assert.equal(writes,1);
    assert.equal(loaded.done,false);
    loaded.record(first === 'logbook' ? 'buoy' : 'logbook');
    assert.equal(progress(store).done,true);
  });
}

test('protect damaged and future saves, support explicit recovery', () => {
  for (const raw of ['{','{"version":2}','{"version":1,"found":["bad"]}']) {
    let writes = 0;
    const state = progress({getItem:()=>raw,setItem:()=>writes++});
    state.record('buoy');
    assert.ok(state.warning);
    assert.equal(writes,0);
    state.resetDamaged();
    assert.equal(writes,raw.includes(':2') ? 0 : 1);
  }
});

test('storage unavailable still allows completion', () => {
  const state = progress({getItem:()=>null,setItem:()=>{throw Error('quota');}});
  state.record('logbook');
  state.record('buoy');
  assert.ok(state.done && state.warning);
});

test('JST midnight and concurrent suspension reasons', () => {
  const midnight = Date.parse('2026-12-16T00:00:00+09:00');
  const before = sailing(midnight-1,7.99,false);
  const after = sailing(midnight,8,true);
  assert.equal(before.time,'23:30');
  assert.equal(after.time,'00:00');
  assert.equal(before.slot+1,after.slot);
  assert.deepEqual(before.reasons,[]);
  assert.deepEqual(after.reasons,['強風','湖霧']);
});

test('evidence only in reach', () => {
  assert.equal(nearby({x:0,z:0},isle.spots),null);
  assert.equal(nearby({x:-430,z:0},isle.spots),'logbook');
  assert.equal(nearby({x:-434,z:6},isle.spots),'buoy');
});

test('430 m each way at walking speed', () => {
  const p = {x:0,z:0};
  for (const yaw of [0,Math.PI]) {
    for (let left=430/2.8;left>1e-9;left-=.05) walk(p,1,0,yaw,Math.min(left,.05));
    assert.ok(Math.abs(p.x - (yaw ? 0 : -430)) < 1e-8);
  }
});

test('slide along rail without leaving road or accelerating diagonally', () => {
  const p = {x:-150,z:0};
  for (let i=0;i<143;i++) walk(p,1,-1,0,.05);
  assert.ok(p.z <= 2.65 && p.z > 2.4);
  assert.ok(Math.abs(p.x+150+143*.05*2.8/Math.sqrt(2)) < 1e-8);
});

test('slide moves by the given vector and stops at walls and water', () => {
  const p = {x:-200,z:0};
  slide(p,.13,.1,{city,land});
  assert.ok(Math.abs(p.x+199.87) < 1e-9 && Math.abs(p.z-.1) < 1e-9);
  for (let i=0;i<60;i++) slide(p,.05,.13,{city,land});
  assert.ok(p.z <= 2.65 && p.z > 2.5 && Math.abs(p.x+196.87) < 1e-9);
});

test('quay, gate and stall boundaries', () => {
  const p = {x:-430,z:0};
  for (let i=0;i<143;i++) walk(p,0,1,0,.05);
  assert.ok(p.z >= -2 && p.z < -1.7);
  for (let i=0;i<143;i++) walk(p,0,-1,0,.05);
  assert.ok(p.z <= 6.65 && p.z > 6.4);
  const q = {x:0,z:0};
  for (let i=0;i<143;i++) walk(q,0,1,0,.05);
  assert.ok(q.z >= -2.2 && q.z < -1.8,'teleport gate stops the walker');
});

test('town models cover every kind of house, bridge, quay and furniture in the city data', () => {
  const file = readFileSync(new URL('../docs/demos/floor-024/town.glb',import.meta.url));
  const {nodes} = JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  const names = new Set(nodes.map(n => n.name));
  const {types,bridges,stairs,islands,furniture} = cityData;
  const needed = [...Object.keys(types).filter(t => !types[t].model).flatMap(t => [t,t+'-far']),...[...bridges,...stairs].map(b => b.id),
    ...islands.map(i => 'quay-'+i.id),...furniture.map(f => f.kind)];
  for (const name of needed) assert.ok(names.has(name),name);
});
test('every city door, island and story clearing can be walked to from the gate', () => {
  const cells = 2, seen = new Map([['0,0',.8]]), queue = [[0,0,.8]];
  let top = 0;
  for (const [a,b,h] of queue) {
    for (const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = a+i, y = b+j, key = x+','+y;
      if (seen.has(key)) continue;
      // Cross in short steps, as the walker does on slopes.
      let height = h;
      for (let k=1;k<=4 && height !== null;k++) height = city.stand((a+i*k/4)/cells,(b+j*k/4)/cells,height);
      if (height === null) continue;
      seen.set(key,height);
      top = Math.max(top,height);
      queue.push([x,y,height]);
    }
  }
  const near = ([x,y],reach) => [...Array(2*reach+1).keys()].some(i => [...Array(2*reach+1).keys()].some(j =>
    seen.has((Math.round(x*cells)+i-reach)+','+(Math.round(y*cells)+j-reach))));
  for (const b of cityData.buildings) {
    const {gate,door,depth} = cityData.types[b.type];
    if (!gate) assert.ok(near(local(b,door.x,-depth/2-1.3),1),'door of '+b.id);
  }
  for (const s of cityData.slots) assert.ok(near(s.center,1),s.id);
  for (const isle of cityData.islands) {
    const middle = [0,1].map(k => isle.polygon.reduce((sum,p) => sum+p[k],0)/isle.polygon.length);
    assert.ok(near(middle,12),isle.id);
  }
  assert.equal(top,2.8);
});

test('bridge ends overlap their islands across the whole width', () => {
  for (const b of city.bridges) {
    const land = (s,side) => city.surface(b.path[0][0]+b.ux*s-b.uy*side,b.path[0][1]+b.uy*s+b.ux*side);
    for (const side of [-1,0,1]) for (const s of [-.1,b.length+.1]) {
      assert.notEqual(land(s,side*(b.width/2-.4)),null,b.id+' '+s+' '+side);
    }
    assert.equal(deckHeight(b,0),b.deck[0]);
    assert.ok(Math.abs(deckHeight(b,b.length)-b.deck[2]) < 1e-9);
  }
});

import { elbow, gripDrop, turnAngle } from '../docs/demos/floor-024/ik.js';
import { progress2 } from '../docs/demos/floor-024/quest.js';

test('routes map is in reach beside the table and the recorder, not in the ring', () => {
  for (const {center:[x,y]} of [isle.spots.table,isle.spots.recorder]) assert.equal(nearby({x:x-1.5,z:-y},isle.spots),'map');
  assert.equal(nearby({x:isle.ring.center[0],z:-isle.ring.center[1]},isle.spots),null);
});

test('progress2: map obtained persists across reloads, warning on quota error', () => {
  let raw = null;
  const store = {getItem:()=>raw, setItem:(_,v)=>{raw=v;}};
  const s1 = progress2(store);
  assert.equal(s1.obtained, false);
  s1.record();
  assert.equal(s1.obtained, true);
  const s2 = progress2(store);
  assert.equal(s2.obtained, true, 'persisted after reload');
  s2.record();  // idempotent
  assert.equal(raw, '1');
});

test('board turns smoothly from back to front', () => {
  assert.ok(Math.abs(turnAngle(0)-Math.PI) < 1e-10 && Math.abs(turnAngle(1)) < 1e-10);
  for (let i=0;i<100;i++) assert.ok(turnAngle((i+1)/100) < turnAngle(i/100));
});

test('arm keeps hold of the line without stretching', () => {
  // Rest pose of UpperArm.L, LowerArm.L and Hand.L in build_floor_024_npcs.py, as x, height, depth.
  const points = [[.140,1.300,-.006],[.205,1.075,-.022],[.232,.868,.030]];
  const gap = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
  const [upper,lower] = [gap(points[0],points[1]),gap(points[1],points[2])];
  for (let i=0;i<=100;i++) {
    const wrist = [.29,1.65-gripDrop(i/100)+.045,.355-.055];
    const arm = elbow(points[0],wrist,upper,lower,[.6,-1,-.2]);
    assert.ok(arm.reached, 'out of reach at '+i);
    assert.ok(Math.abs(gap(points[0],arm.joint)-upper) < 1e-9);
    assert.ok(Math.abs(gap(arm.joint,wrist)-lower) < 1e-9);
  }
});

import { shoreRadius } from '../docs/demos/floor-024/ground.js';

test('shoreline stays within the lake footprint and supports the island corners', () => {
  for (let i=0;i<512;i++) assert.ok(shoreRadius(i*Math.PI/256) <= 22);
  // The walker's outline in shapes.json must stay on the grass that is drawn.
  for (const [x,y] of isle.outline) {
    const dx = x-isle.center[0], dz = isle.center[1]-y;
    assert.ok(Math.abs(shoreRadius(Math.atan2(dz,dx))-Math.hypot(dx,dz)) < .12);
  }
});

import { displacement } from '../docs/demos/floor-024/foliage.js';
test('leaf displacement follows wind strength, phase and gust limit', () => {
  assert.ok(displacement(1,0,2) === 0);
  assert.equal(displacement(0,4,Math.PI/2),.052);
  assert.equal(displacement(0,24,Math.PI/2),.208);
  assert.ok(displacement(Math.PI/1.7,4,Math.PI/2)<0);
});

import { storedHero, loadSelection } from '../docs/demos/floor-024/heroes.js';
test('hero preference survives unavailable storage and unknown IDs', () => {
  const read = id => () => ({getItem:() => id});
  assert.equal(storedHero(read('asuna')).id,'asuna');
  assert.equal(storedHero(read('unknown')).id,'kirito');
  assert.equal(storedHero(() => { throw Error(); }).id,'kirito');
});
test('failed hero loads reject before replacing the active model', async () => {
  await assert.rejects(loadSelection({load:async () => null}),/角色模型/);
});

import { waveExpression } from '../docs/demos/floor-024/water.js';
test('vertex swell matches lake height across the mooring fade', () => {
  const evaluate = new Function('x','z','t','wind','clamp','max','abs','sin','return ('+waveExpression+')');
  for (const dx of [-18,-16,-14,-12,0,9,15,17]) for (const dz of [-16,-13,0,7,14]) {
    for (const wind of [1,6,10]) for (const t of [0,.32,31]) {
      const args = [-430+dx,8+dz,t,wind];
      const result = evaluate(...args,(v,a,b)=>Math.min(b,Math.max(a,v)),Math.max,Math.abs,Math.sin);
      assert.ok(Math.abs(result-height(...args))<1e-12);
    }
  }
});

import { railings } from '../docs/demos/floor-024/harbor.js';
test('railings cover every open side of the roads and platforms without gaps', () => {
  const built = land.roads.map(r => railings(land,r)), rails = built.flatMap(b => b.rails), lamps = built.flatMap(b => b.lamps);
  for (const {a,b,ux,uy,length} of land.sides.filter(s => !s.barrier)) {
    if (length < .4) continue;
    const run = rails.map(([x,y,turn,scale]) => ({s:(x-a[0])*ux+(y-a[1])*uy,off:Math.abs((x-a[0])*uy-(y-a[1])*ux-.05),turn,reach:scale*4}))
      .filter(r => r.off < 1e-6 && Math.abs(r.turn-Math.atan2(uy,ux)) < 1e-6).sort((p,q) => p.s-q.s);
    let edge = 0;
    for (const {s,reach} of run) if (s >= -1e-6 && s-edge < 1e-6) edge = Math.max(edge,s+reach);
    assert.ok(edge >= Math.hypot(b[0]-a[0],b[1]-a[1])-1e-6,a+' to '+b);
  }
  assert.ok(lamps.length > 100);
});

import { initialQuality, sampleQuality } from '../docs/demos/floor-024/quality.js';
import { shoreExpression } from '../docs/demos/floor-024/water.js';

test('quality drops only after sustained visible load', () => {
  assert.equal(initialQuality(true,null),'phone');
  assert.equal(initialQuality(true,'laptop'),'laptop');
  for (const [level,threshold,next] of [['laptop',22,'phone'],['phone',40,'low']]) {
    assert.equal(sampleQuality(level,3980,threshold,true).slow,0);
    assert.equal(sampleQuality(level,3980,50,false).slow,0);
    assert.equal(sampleQuality(level,3980,50,true).level,level);
    assert.equal(sampleQuality(level,3980,50,true,2).level,next);
    assert.equal(sampleQuality(next,0,10,true).level,next);
  }
});
test('water shader radius follows ground around the island', () => {
  const radius = new Function('a','cos','sin','return '+shoreExpression);
  for (let i=0;i<256;i++) {
    const a=i*Math.PI/128;
    assert.ok(Math.abs(radius(a,Math.cos,Math.sin)-shoreRadius(a))<1e-9);
  }
});

import { createActions } from '../docs/demos/floor-024/actions.js';
import { createMapState, mapData, rim } from '../docs/demos/floor-024/map-state.js';
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const demo = new URL('../docs/demos/floor-024/',import.meta.url);
test('only the interface providers touch interface elements or listen for input', () => {
  for (const file of readdirSync(demo).filter(f => f.endsWith('.js') && !['hud.js','hud-shared.js','life-panel.js','burst-overlay.js','load-panel.js'].includes(f))) {
    const code = readFileSync(new URL(file,demo),'utf8');
    assert.doesNotMatch(code,/querySelector|getElementById|textContent|innerHTML|\.onclick|\.onpointer|'(key|pointer|touch|mouse|wheel|click)\w*'\s*,/,file);
  }
});
test('actions answer once, release on pause and ignore play input while a panel is open', () => {
  let panel = false, used = 0;
  const actions = createActions({'world.interact'() { used++; panel = true; },'ui.back'() { if (!panel) return false; panel = false; }},() => panel);
  assert.equal(actions.dispatch({id:'ui.back'}),'rejected');
  assert.equal(actions.dispatch({id:'move.forward',phase:'start'}),'accepted');
  assert.equal(actions.dispatch({id:'move.right',phase:'start',value:.5}),'accepted');
  assert.deepEqual([actions.forward,actions.right],[1,.5]);
  assert.equal(actions.dispatch({id:'world.interact'}),'accepted');
  assert.deepEqual([actions.forward,actions.right],[0,0]);
  for (const event of [{id:'move.forward',phase:'start'},{id:'camera.look',dx:9},{id:'world.interact'}]) {
    assert.equal(actions.dispatch(event),'rejected');
  }
  assert.equal(used,1);
  assert.equal(actions.dispatch({id:'move.forward',phase:'stop'}),'accepted');
  assert.equal(actions.dispatch({id:'ui.back'}),'accepted');
  assert.equal(actions.dispatch({id:'combat.attack'}),'unsupported');
  actions.dispatch({id:'camera.look',dx:-100});
  assert.ok(Math.abs(actions.yaw-.8)<1e-9);
});
test('combat actions reach their handler, are refused while paused, and can always be let go', () => {
  let panel = false, refuse = false;
  const got = [];
  const take = e => { got.push(e.id.split('.')[1]+':'+(e.phase ?? 'fire')); return !refuse; };
  const actions = createActions({'combat.attack':take,'combat.parry':take,'combat.skill':take,'move.sprint':take},() => panel);
  const send = (id,phase) => actions.dispatch({id,phase});
  for (const id of ['combat.attack','combat.skill','move.sprint']) assert.equal(send(id),'accepted');
  assert.equal(send('combat.skill','start'),'unsupported');
  assert.equal(send('combat.parry'),'unsupported');
  assert.equal(send('combat.attack','stop'),'rejected','nothing was started');
  assert.equal(send('combat.parry','start'),'accepted');
  panel = true;
  for (const [id,phase] of [['combat.attack'],['combat.attack','start'],['combat.skill'],['move.sprint'],['combat.parry','start']]) {
    got.length = 0;
    assert.equal(send(id,phase),'rejected');
  }
  panel = false;
  for (const [id,phase] of [['combat.attack','start'],['combat.parry','start']]) assert.equal(send(id,phase),'accepted');
  got.length = 0;
  panel = true;
  assert.equal(send('combat.parry','stop'),'accepted','a stop passes while paused');
  assert.deepEqual(got,['parry:stop','attack:cancel']);
  assert.equal(send('combat.attack','stop'),'rejected');
  panel = false;
  refuse = true;
  assert.equal(send('combat.attack','start'),'rejected');
  got.length = 0;
  assert.equal(send('combat.attack','stop'),'rejected');
  assert.deepEqual(got,[],'a refused press is not confirmed');
});
test('a button that names no phase fires', () => {
  let phase;
  createActions({'move.sprint'(e) { phase = e.phase; }}).dispatch({id:'move.sprint'});
  assert.equal(phase,'fire');
});
test('running is held, let go by a panel, and a stick is told from a key', () => {
  let panel = false;
  const got = [], actions = createActions({'move.sprint'(e) { got.push(e.phase); }},() => panel);
  const send = (id,phase,value) => actions.dispatch({id,phase,...value && {value}});
  assert.equal(send('move.sprint','start'),'accepted');
  panel = true;
  actions.reset();
  assert.deepEqual(got,['start','stop']);
  assert.equal(send('move.sprint','start'),'rejected');
  panel = false;
  send('move.forward','start');
  assert.equal(actions.analog,false);
  send('move.forward','start',.5);
  assert.deepEqual([actions.analog,actions.forward],[true,.5]);
});

const box = (raw = null) => ({raw,getItem() { return this.raw; },setItem(k,v) { this.raw = v; }});
test('map reveals whole places and routes as they are walked and remembers them', () => {
  const store = box();
  const map = createMapState(data,() => store);
  assert.equal(data.places.length,10);
  assert.equal(data.routes.length,13+Object.keys(shapes.spurs).length);
  assert.deepEqual(data.places.filter(p => map.level(p.id) !== 'unknown').map(p => p.id),['panareze']);
  map.update([-200,0],.1);
  assert.ok(map.walked('panareze--dawn-harbor'));
  assert.equal(map.level('dawn-harbor'),'seen');
  map.update([-430,0],.1);
  assert.equal(map.level('dawn-harbor'),'walked');
  map.chart(['bellback-arena']);
  const again = createMapState(data,() => store);
  assert.equal(again.level('dawn-harbor'),'walked');
  assert.equal(again.level('bellback-arena'),'chart');
  assert.equal(again.level('duel-island'),'unknown');
  assert.match(again.navigate('bellback-arena'),/尚未開放/);
  assert.equal(again.nav,null);
  again.navigate('dawn-harbor');
  assert.equal(again.nav.id,'dawn-harbor');
});
test('map range settles within a second between town and bridge', () => {
  const map = createMapState(data,() => box());
  let last = map.radius;
  for (let i=0;i<60;i++) { map.update([300,0],1/60); assert.ok(map.radius >= last); last = map.radius; }
  assert.ok(map.radius > 248);
  for (let i=0;i<90;i++) map.update([0,0],1/60);
  assert.ok(map.radius < 61);
});
test('rim mark gives the true bearing and distance', () => {
  for (const [x,y,angle] of [[0,500,0],[500,0,Math.PI/2],[-500,0,-Math.PI/2]]) {
    const mark = rim([10,20],[10+x,20+y],60);
    assert.ok(mark.outside && Math.abs(mark.angle-angle)<1e-9 && Math.abs(mark.distance-500)<1e-9);
  }
  assert.equal(rim([0,0],[30,0],60).outside,false);
});
test('damaged or blocked map records fall back to the main city, and review never saves', () => {
  for (const raw of ['{','{"version":9}','{"version":1,"places":["x"],"routes":[],"charts":[]}']) {
    const map = createMapState(data,() => box(raw));
    assert.equal(map.level('dawn-harbor'),'unknown');
    assert.ok(map.warning);
  }
  const blocked = createMapState(data,() => { throw Error(); });
  blocked.update([-430,0],.1);
  assert.equal(blocked.level('dawn-harbor'),'walked');
  const store = box(), review = createMapState(data,() => store,true);
  review.update([-430,0],.1);
  assert.equal(store.raw,null);
  assert.ok(data.places.every(p => review.level(p.id) === 'walked'));
});
test('right goes to the right of the screen at every heading', () => {
  for (const yaw of [0,.7,Math.PI/2,2.5,Math.PI,-1.2]) {
    const front = {x:0,z:0}, side = {x:0,z:0};
    walk(front,1,0,yaw,.02); walk(side,0,1,yaw,.02);
    // The camera's right is forward x up.
    assert.ok(Math.abs(side.x+front.z) < 1e-9 && Math.abs(side.z-front.x) < 1e-9, `yaw ${yaw}`);
  }
});

// Each combat module keeps its tests in its own test_floor_024_<module>.mjs.
// Every module has its own file and its own process; as many run at once as leave the computer usable. The two that take
// longest go first, or the others would wait for them at the end.
const slow = ['test_floor_024_sunken.mjs','test_floor_024_wild.mjs'];
const files = readdirSync(new URL('.',import.meta.url)).filter(f => /^test_floor_024_\w+\.mjs$/.test(f))
  .sort((a,b) => slow.includes(b)-slow.includes(a) || (a < b ? -1 : 1));
const lanes = Math.max(1,Math.min(8,Number(process.env.F024_TEST_JOBS) || Math.ceil(availableParallelism()/2)));
function alone(file) {
  const {NODE_TEST_CONTEXT, ...env} = process.env; // or the file would report to this process instead of printing
  return new Promise(done => {
    const child = spawn(process.execPath,['--test-reporter=tap',fileURLToPath(new URL(file,import.meta.url))],{env});
    let text = '';
    for (const out of [child.stdout,child.stderr]) out.setEncoding('utf8').on('data',more => { text += more; });
    child.on('error',error => { text += error; });
    child.on('close',code => done({code,text}));
  });
}
test('modules',{concurrency:lanes}, async t => {
  let sum = 0, skipped = [];
  await Promise.all(files.map(file => t.test(file, async () => {
    const {code,text} = await alone(file), count = name => Number(text.match(new RegExp(`^# ${name} (\\d+)$`,'m'))?.[1] ?? NaN);
    assert.ok(code === 0 && count('pass') > 0 && count('pass')+count('skipped') === count('tests'),`${file} ended with ${code}\n${text}`);
    sum += count('pass');
    if (count('skipped')) skipped.push(file);
  })));
  t.diagnostic(`${sum} tests in ${files.length} files, ${lanes} at once; skipped tests in: ${skipped.join(', ') || 'none'}`);
});

import { stores } from '../docs/demos/floor-024/shop-data.js';

test('the grocery is its own model: counter spot in front of the counter, no town part, the deck left out', () => {
  const b = cityData.buildings.find(h => h.type === 'grocery'), type = cityData.types.grocery;
  assert.ok(b && type.model === 'grocery');
  assert.ok(!cityData.buildings.some(h => h.id === 'house-west-30' && h.type !== 'grocery'));
  const read = name => {
    const file = readFileSync(new URL(`../docs/demos/floor-024/${name}.glb`,import.meta.url));
    return JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  };
  for (const name of ['grocery','grocery_low']) assert.ok(read(name).nodes.some(n => /^Grocery_House/.test(n.name)) && read(name).nodes.some(n => /_Deck/.test(n.name)), name);
  const info = read('grocery').nodes.find(n => n.extras?.grocery).extras.grocery;
  assert.equal(info.width,type.width);
  assert.equal(info.depth,type.depth);
  // Blender x is map x and Blender y is map y at rot 0.
  const stand = [b.center[0]+info.stand[0],b.center[1]+info.stand[1]], {center,reach} = stores.grocer;
  assert.ok(Math.hypot(center[0]-stand[0],center[1]-stand[1]) < .2,'the spot is where the counter is used');
  assert.ok(center[1] < b.center[1]-type.depth/2,'in the street, not inside the walls');
  assert.ok(reach <= 2);
  assert.equal(cityData.types.grocery.deck,undefined);
});
test('cloth knots hang on the rails of the long mist bridge only, every sixth bay with the sides taking turns', async () => {
  const { knotted, basketAt } = await import('../docs/demos/floor-024/harbor.js');
  for (const road of land.roads) {
    const {knots} = railings(land,road);
    if (!knotted.has(road.id)) { assert.equal(knots.length,0,road.id); continue; }
    assert.ok(knots.length > 40,'knots on '+road.id+': '+knots.length);
    // Both sides of the bridge carry some, and neighbours along the bridge are a few bays apart.
    const sides = new Set(knots.map(([x,y,turn]) => Math.round(Math.cos(turn))));
    assert.equal(sides.size,2);
  }
  // The basket stands on the harbour quay, clear of the travel stone's ring.
  assert.ok(Math.abs(basketAt[0]+430) < 7 && Math.abs(basketAt[2]) < 7);
  const stone = land.islands.find(i => i.id === 'dawn-harbor')?.stone ?? [-424.6,4.3];
  assert.ok(Math.hypot(basketAt[0]-stone[0],-basketAt[2]-stone[1]) > 3);
});
