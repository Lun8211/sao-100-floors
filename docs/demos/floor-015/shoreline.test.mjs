// ai_assisted: true · human_reviewed: true
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHORE, Shoreline, outlets, nearestFlows, profile, roomFor, doppler } from './shoreline.js';
import { Acoustics, blocked, locate } from './acoustics.js';
import { DETAILS } from './interaction-sounds.js';
import { TidalFoley } from './tidal-foley.js';
import { debris, footwork, propTone, swingSurface } from './impact-sounds.js';
import { statSync } from 'node:fs';

const p={x:0,y:0,z:0},camera={matrixWorld:{elements:[1,0,0]}};
function listener() {
  const events=[],ctx={state:'running',currentTime:1};
  const mix={lastCue:new Map(),ctx,layers(l,o){
    events.push([Object.keys(DETAILS).find(k=>DETAILS[k]===l),o]);return true;
  }};
  return {audio:{mix},events,playerPos:p,camera,playerYaw:0,waterY:-5,waterMotion:{},onGround:true};
}

test('the stereo field reel has distinct cuts with guards and a complete tail',()=>{
  let end=0;
  for(const [at,sec] of Object.values(SHORE)) {
    assert.ok(at-end>.05 && sec>.8);
    end=at+sec;
  }
  const bytes=statSync(new URL('./audio/floor-015-shores.mp3',import.meta.url)).size;
  assert.ok(end<bytes/28000 && bytes/28000-end<.3);
  assert.equal(Object.keys(SHORE).length,12);
});

test('pan outlets use the spray transform, cache positions and reject distant layers',()=>{
  const scene={at:[21,-18],spray:{rotation:{y:Math.PI/2}},
    lib:{outlets:Array.from({length:12},(_,i)=>({centre:[i*4,5,3]}))}};
  const list=outlets(scene);
  assert.equal(outlets(scene),list);
  assert.equal(list[3].z,-30);
  assert.equal(list[3].x,24);
  assert.deepEqual(nearestFlows(list,{x:24,y:6,z:-29}).map(q=>q.i),[3,2]);
  assert.deepEqual(nearestFlows(list,{x:24,y:45,z:-29}),[undefined,undefined]);
});

test('muffling follows water, interior and roof in that order, cable rate is bounded',()=>{
  assert.equal(roomFor('disc_market',true,true,1),'submerged');
  assert.equal(roomFor('disc_cave',true,true,0),'cave');
  assert.equal(roomFor('disc_market',false,true,0),'roof');
  assert.equal(roomFor('disc_market',false,false,0),'lane');
  assert.equal(roomFor('disc_east',false,false,0),'open');
  assert.ok(doppler(-6)>1 && doppler(6)<1 && doppler(-200)<1.1);
  assert.equal(doppler(0),1);
  let queries=0;
  assert.equal(blocked(p,{...p,x:12},null,{get(){queries++;}}),false);
  assert.ok(queries<=3);
});

test('land, brake, debris impacts, splash and nearest tagged material',()=>{
  const w=listener();
  footwork(w,8,false,0,.016);
  footwork(w,1,false,0,.016);
  footwork(w,1,false,0,.016);
  footwork(w,1,true,-13,.016);
  w.waterMotion.wet=true;
  w.audio.mix.ctx.currentTime++;
  footwork(w,1,true,-13,.016);
  const c={x:1,y:.04,z:0,vy:-4,g:0};
  debris(w,[c,{...c,vy:-2},{...c,x:80}],.01);
  w.waterY=.06;
  debris(w,[c],.01);
  assert.ok(c.finished);
  w._colGrid=new Map([[(512<<10)|512,[
    {x:0,z:1.4,r:.15,y0:0,y1:1.3,tone:propTone('rock')},
    {x:0,z:.9,r:.18,y0:0,y1:1.3,tone:propTone('iron_gate')}
  ]]]);
  swingSurface(w,2);
  assert.deepEqual(w.events.map(e=>e[0]),['skid','heavyLand','chipFloor','chipWater','ironStrike']);
  assert.equal(propTone('cart_empty'),'woodStrike');
  assert.equal(propTone('stone_bridge'),'stoneStrike');
});

function rig() {
  const active=new Map(),calls=[];
  const space={active,next:{},ctx:{currentTime:1},point(){},stop(id){active.delete(id);},
    play(id,key,level,delay,ambient,pitch,loop){
      calls.push([id,key]);
      const v={key,src:{loop,playbackRate:{setTargetAtTime(){}}}};
      active.set(id,v);
      return v;
    }};
  const coast=new Shoreline(space,()=>false,locate,{});
  const w={...listener(),currentSurface:{zone:'disc_east'},disc:{},playerVel:p};
  const tick=()=>{space.ctx.currentTime+=.1;coast.tick(w,{},0,false,false,false);};
  return {w,coast,calls,active,tick};
}

test('walk clip at rest is silent, moving guard changes footing, herd follows limb phase',()=>{
  const {w,tick,calls,active}=rig(), walker={wx:2,wy:0,wz:0,clip:'Walk',role:'guard'};
  w.disc.crowd={active:[walker]};
  w.disc.surface=()=>({footing:'wood'});
  tick();tick();
  assert.ok(!active.has('nearStep'));
  walker.wx+=.62;
  tick();
  assert.equal(active.get('nearStep').key,'clop');
  active.delete('nearStep');
  w.disc.surface=()=>({footing:'basalt'});
  walker.wx+=.62;
  const cow={...p,kind:'cow',mode:'shy',v:1,ph:.1};
  w.disc.herd={live:[cow]};
  tick();
  assert.equal(active.get('nearStep').key,'steel');
  assert.ok(active.has('startle'));
  active.delete('hooves');tick();
  assert.ok(!active.has('hooves'));
  cow.ph=.55;tick();
  assert.equal(calls.filter(([id])=>id==='hooves').length,2);
});

test('spatial slots cull by distance, then bound concurrent layers',()=>{
  const {coast,active,tick}=rig();
  tick();
  coast.point('far','birds',{...p,x:40},39,.1,0);
  assert.ok(!active.has('far'));
  for(let i=0;i<32;i++) coast.point('at'+i,'birds',p,25,.25,0);
  assert.equal(active.size,8);
  tick();
  assert.equal(active.size,1);
  assert.equal(profile('saltworks'),'salt');
  assert.equal(profile('pinevale'),'forest');
});

function node() {
  const param={value:0,setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;}};
  return {gain:{...param},frequency:{...param},playbackRate:{...param},Q:{},connect(n){return n;},
    disconnect(){},stop(){this.stopped=true;},start(){this.started=true;}};
}
test('crest passes at the near edge, bass falls with distance and stops on a cancelled act',()=>{
  const ctx={currentTime:0,state:'running',createGain:node,createBufferSource:node,createBiquadFilter:node};
  const m=Object.assign(Object.create(TidalFoley.prototype),{ctx,bank:{},voices:new Set()});
  const wall={x:7,z:0,half:10,dx:0,dz:1,t:.4,life:2.6};
  m.wave(wall,p,camera);
  const {bass,volume,src}=wall.audio;
  assert.equal(bass.gain.value,8);
  assert.equal(volume.gain.value,.36);
  wall.z=9;ctx.currentTime++;
  m.wave(wall,p,camera);
  assert.ok(bass.gain.value<2);
  wall.z=0;wall.t=2.58;ctx.currentTime++;
  m.wave(wall,p,camera);
  assert.ok(volume.gain.value<.05);
  m.wave(wall,p,camera,false);
  assert.ok(src.stopped);
  src.onended();
  assert.equal(m.voices.size,0);
});

test('full detail and combat budgets still leave a warning lane',()=>{
  const ctx={currentTime:0,state:'running',createGain:node,createBufferSource:node};
  const m=Object.assign(Object.create(TidalFoley.prototype),{ctx,bank:{},voices:new Set()});
  const s=Object.assign(Object.create(Acoustics.prototype),{ctx,mix:m,bank:{}});
  for(let i=0;i<36;i++) m.voices.add(i);
  assert.equal(s.play('bird','breath',1,1,true),undefined);
  assert.equal(m.layers(DETAILS.drag,{group:'detail'}),false);
  assert.ok(m.layers([['ring',.1],['steel',.2]],{group:'tell'}));
  assert.equal(m.voices.size,38);
});

test('rain schedules one delayed report, indoor zones and mute invalidate stale weather',()=>{
  const w={...listener(),state:{character:'swordswoman',hp:1,hpMax:1},playerVel:p,
    dodgeTimer:0,staminaState:{exhausted:false}};
  const ctx={currentTime:0},calls=[];
  const mix={ctx,localOnly:true,music:{intensity(){}}};
  const s=new Acoustics(mix,{});
  s.bank={};
  s.play=(id,key,level,delay)=>{
    if(ctx.currentTime<s.next[id]) return;
    s.next[id]=ctx.currentTime+delay;
    calls.push([id,key]);
    return {};
  };
  s.point=()=>{};
  const far={x:500,z:500};
  const places={plaza:far,west_bazaar:far,smithy:far,cableway_w:far,cliffline:far};
  const tick=(inside=false,ambient=true)=>s.world(w,places,0,true,inside,false,ambient);
  s.storm={x:686,z:0,time:0};
  ctx.currentTime=1.99;tick();
  assert.deepEqual(calls,[]);
  ctx.currentTime=2.01;tick();tick();
  assert.deepEqual(calls,[['storm','thunder']]);
  ctx.currentTime=60;tick();assert.ok(s.storm);
  tick(true);assert.equal(s.storm,null);
  w.staminaState.exhausted=true;
  tick();assert.ok(s.storm);
  assert.deepEqual(calls.at(-1),['breath','winded']);
  tick(false,false);assert.equal(s.storm,null);
  w.staminaState.exhausted=false;
  tick();
  assert.deepEqual(calls.at(-1),['breath','breath']);
});

test('stationary loops do not continually enqueue AudioParam ramps',()=>{
  const s=Object.create(Acoustics.prototype),updates=[];
  s.ctx={currentTime:1};
  const param={setTargetAtTime(x){updates.push(x);}};
  const v={level:.5,pan:{pan:param},g:{gain:param},filter:{frequency:param}};
  for(let i=0;i<100;i++) s.point(v,{pan:-.2},.3,1200);
  assert.deepEqual(updates,[-.2,.15,1200]);
  s.point(v,{pan:.4},.3,1200);
  assert.deepEqual(updates,[-.2,.15,1200,.4]);
});
