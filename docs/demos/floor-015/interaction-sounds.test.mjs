// ai_assisted: true · human_reviewed: true
import assert from 'node:assert/strict';
import test from 'node:test';
import { DISC_QUESTS } from './disc/story.js';
import { detail, breakSound, DETAILS, questSound } from './interaction-sounds.js';
import { WaterMotion, poolSampler } from './water-motion.js';
import { TidalFoley } from './tidal-foley.js';
import { CUTS } from './sound-cuts.js';

function recorder() {
  const log=[];
  const mix={ctx:{state:'running',currentTime:0},lastCue:new Map(),layers(layers,opt){
    const key=Object.keys(DETAILS).find(k=>DETAILS[k]===layers);
    log.push({key,...opt});
    return true;
  }};
  return {mix,log,keys:()=>log.map(e=>e.key)};
}

test('all outer use steps have physical cues, with no dependence on locale',()=>{
  const use=DISC_QUESTS.flatMap(q=>q.steps).filter(s=>s.k==='use');
  assert.ok(use.length>=20);
  for(const d of use) assert.ok(DETAILS[questSound(d)],d.at);
  assert.equal(questSound({at:'cragshrine'}),'fill');
  assert.equal(questSound({at:'quenchyard',tide:'low'}),'salvage');
  assert.equal(questSound({at:'quenchyard'}),'kindle');
});

test('one nearby wooden impact and distinct spatial spills per swing',()=>{
  const audio=recorder(), engine={audio,camera:{matrixWorld:{elements:[1,0,0]}}};
  const item=(n,x)=>({n,x,z:0,h:.85});
  breakSound(engine,[item('barrel_water',2),item('crate',-.4),item('barrel_water',1),
    item('barrel_salt',-1),item('box_apple',.8)],{x:0,z:0});
  assert.deepEqual(audio.keys(),['crate','hoop','spill','scatter','tumble']);
  assert.ok(audio.log[0].pan<0 && audio.log[2].pan>0);
  breakSound(engine,[],{x:0,z:0});
  assert.equal(audio.log.length,5);
});

test('a deep entry sounds once at the crossing, not again at the bed',()=>{
  const a=recorder(), w=new WaterMotion(), p={x:0,z:0};
  const move=(y,v,dt=.016)=>{a.mix.ctx.currentTime+=dt;w.update(a,p,y,1,v,5,dt);};
  move(1.2,-9); move(.99,-10);w.step(a,5);
  move(.4,-7);move(.1,0);w.step(a,5);
  assert.deepEqual(a.keys(),['plunge']);
  move(-.1,0,.4);w.step(a,5);
  move(.7,0,.5);w.step(a,5);
  move(1.1,0,.32);
  assert.deepEqual(a.keys(),['plunge','swim','wade','ashore','drain']);
  assert.ok(a.log[1].pan*a.log[2].pan<0);
});

test('no entry burst on spawn, warp, standing tide changes or waves at the ankle',()=>{
  const a=recorder(),w=new WaterMotion(),p={x:0,z:0};
  for(const level of [.5,1.2,1.02,1.001,.98]) w.update(a,p,1,level,0,0,.1);
  p.x=20; w.update(a,p,0,1,-9,0,.02);
  assert.deepEqual(a.keys(),[]);
});

test('pool lookup follows real rotated geometry, rejecting dry corners, spray and overhead water',()=>{
  const model={off:[0,5,0],sc:4,lods:[{start:0,count:3}]};
  const lib={models:new Map([['pool',{water:model,waterfall:{...model,off:[0,5.5,0]}}]]),
    geometry:{attributes:{position:{array:[0,0,0,0,65535,0,0,0,0,0,65535,0]}},index:{array:[0,1,2]}}};
  const plane=poolSampler(lib,'pool',[10,0,-2,Math.PI/2]);
  assert.equal(plane({x:11,z:-3,y:4.9},1),5);
  assert.equal(plane({x:13,z:-5,y:4.9},1),1);
  assert.equal(plane({x:11,z:-3,y:0},1),1);
});

test('muting, disposal, repeat lockout and suspended audio do not enqueue late effects',()=>{
  const a=recorder();
  a.muted=true;assert.equal(detail(a,'fill'),false);
  a.muted=false;a.mix.ctx.state='suspended';assert.equal(detail(a,'fill'),false);
  a.mix.ctx.state='running';assert.ok(detail(a,'fill'));
  assert.equal(detail(a,'fill'),false);
  a.mix.ctx.currentTime=2;a.closed=true;assert.equal(detail(a,'fill'),false);
  assert.deepEqual(a.keys(),['fill']);
});

test('each cue has a playable local contact, bounded levels, no network requests and no stuck voices',()=>{
  const ctx={state:'running',currentTime:0,
    createBuffer(_,n,hz){const samples=new Float32Array(n);return {duration:n/hz,getChannelData:()=>samples}},
    createGain(){return {gain:{},connect(){},disconnect(){}}},
    createBufferSource(){return {playbackRate:{},connect(){},disconnect(){},start(){}}}};
  const mix=Object.assign(Object.create(TidalFoley.prototype),{ctx,voices:new Set(),lastCue:new Map()});
  for(const [key,layers] of Object.entries(DETAILS)) {
    for(const [id,gain] of layers) {
      assert.ok(id.startsWith('@')||CUTS[id],id);
      assert.ok(gain>0&&gain<=1);
    }
    assert.ok(detail({mix},key));
    assert.equal(mix.voices.size,1);
    const [v]=mix.voices, data=v.src.buffer.getChannelData(0);
    assert.ok(data.some(x=>Math.abs(x)>.02),key);
    assert.ok(data.every(x=>Number.isFinite(x)&&Math.abs(x)<=1),key);
    v.src.onended();assert.equal(mix.voices.size,0);
  }
  mix.voices=new Set(Array.from({length:28},(_,i)=>i));
  assert.equal(mix.layers(DETAILS.plunge,{group:'detail'}),false);
});
