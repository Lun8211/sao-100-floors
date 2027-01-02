// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { sceneFor, SCORE, Channel, seam } from './tide-score.js';
import { CUTS } from './sound-cuts.js';
import { Floor015WorldAudio, pursuitActive } from './world-audio.js';
import { Floor015AudioEngine } from './audio-engine.js';
import { locate, bladeStroke, FX, TidalFoley } from './tidal-foley.js';
import { MOVE_SOUNDS, EVENT_SOUNDS, createBossSounds } from './boss-sounds.js';

test('all score, ambience and encounter layers resolve inside the floor', () => {
  for (const name of ['foley', ...Object.values(SCORE).map(v=>v[0])]) {
    assert.ok(statSync(new URL('./audio/floor-015-'+name+'.mp3',import.meta.url)).size>100000);
  }
  let end=0;
  for (const [offset,duration] of Object.values(CUTS)) {
    assert.ok(offset>end && duration>0);
    end=offset+duration;
  }
  assert.ok(end<35.175);
  for (const list of [...Object.values(MOVE_SOUNDS).flatMap(Object.values),...Object.values(EVENT_SOUNDS)]) {
    for (const [key] of list) assert.ok(key==='toll' || FX[key],key);
  }
  const blades=['sword','hammer','rapier','falchion'].map(w=>bladeStroke(w,true,1,true));
  assert.equal(new Set(blades.map(b=>JSON.stringify(b))).size,4);
  for (const list of [...Object.values(FX),...blades]) {
    for (const [key] of list) assert.ok(CUTS[key],key);
  }
});

test('tide hysteresis, outside disc, safe areas and combat precedence', () => {
  const s={zone:'crustflat',waterY:2.2};
  assert.equal(sceneFor(s),'field_low');
  assert.equal(sceneFor({...s,previous:'field_surge'}),'field_surge');
  assert.equal(sceneFor({...s,waterY:2.4}),'field_surge');
  assert.equal(sceneFor({...s,waterY:2.05,previous:'field_surge'}),'field_low');
  assert.equal(sceneFor({...s,waterY:2.051,previous:'field_surge'}),'field_surge');
  assert.equal(sceneFor({...s,fighting:pursuitActive(14.999,10)}),'field_surge');
  assert.equal(sceneFor({...s,fighting:pursuitActive(15,10)}),'field_low');
  assert.equal(sceneFor({...s,zone:'disc_west'}),'field_low');
  assert.equal(sceneFor({...s,zone:'disc_cave',safe:true}),'labyrinth');
  assert.equal(sceneFor({...s,zone:'labyrinth',fighting:true}),'field_surge');
  assert.equal(sceneFor({...s,safe:true,fighting:true}),'town');
});

test('crossfade reaches the next PCM sample on both channels', () => {
  const channels = [1,-1].map(sign=>Float32Array.from({length:100},(_,i)=>i*sign));
  const b={sampleRate:100,length:100,numberOfChannels:2,getChannelData:c=>channels[c]};
  assert.equal(seam(b,.2),.2);
  for (const x of channels) {
    assert.ok(Math.abs(x[99]-x[19])<.001);
    assert.equal(Math.abs(x[20]-x[99]),1);
    assert.equal(Math.abs(x[79]),79);
  }
});

test('stale decodes, retry, failed tracks and dispose cannot resume an old score', async () => {
  const jobs={}, starts=[], stops=[];
  const param = {value:0,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}};
  const c=new Channel({
    currentTime:1,
    createGain:()=>({gain:param,connect(){}}),
    createBufferSource:()=>({connect(){},start(){ starts.push(this.buffer.name); },stop(){ stops.push(this.buffer.name); }})
  },{},(_,name,signal)=>new Promise((resolve,reject)=>{
    jobs[name]={signal,ok:()=>resolve({length:0,sampleRate:44100,name}),reject};
  }));
  const a=c.play('phase1'), b=c.play('phase2');
  assert.ok(jobs.leviathan.signal.aborted);
  jobs.breach.ok(); await b;
  jobs.leviathan.ok(); await a;
  const pending=c.play('phase3');
  await c.play('phase2');
  jobs.last.ok(); await pending;
  assert.deepEqual(starts,['breach']);
  const failed=c.play('town');
  jobs.harbor.reject();
  assert.equal(await failed,false);
  assert.deepEqual(stops,['breach']);
  const late=c.play('victory');
  c.dispose();
  jobs.dawn.ok(); await late;
  assert.deepEqual(starts,['breach']);
});

test('camera-relative panning reverses and distant warnings remain audible', () => {
  const at={x:0,z:0}, other={x:47,z:0}, camera={matrixWorld:{elements:[1,0,0]}};
  const a=locate(at,other,camera);
  assert.ok(a.pan>0 && a.pan<1 && a.gain>=.47 && a.gain<1);
  camera.matrixWorld.elements[0]=-1;
  assert.equal(locate(at,other,camera).pan,-a.pan);
  assert.equal(locate(at,at,camera).gain,1);
});

test('a cancelled tell silences playing layers, a retry also clears death and flood tails', () => {
  const timers=new Set(), calls=[];
  const events=createBossSounds((key,options)=>{calls.push(options.group);return true;},{
    silence:()=>calls.push('silenced'),later:f=>{timers.add(f);return f;},cancel:f=>timers.delete(f)
  });
  events.tell('fell');
  assert.ok(calls.includes('tell') && timers.size>0);
  events.hush();
  assert.equal(calls.at(-1),'silenced');
  assert.equal(timers.size,0);
  events.event('flood');
  events.event('died');
  assert.ok(timers.size>1);
  events.reset();
  assert.equal(timers.size,0);
});

function withGlobal(t,key,value) {
  const old=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{ if (old) Object.defineProperty(globalThis,key,old); else delete globalThis[key]; });
}

function gainNode() {
  return {gain:{value:1,setTargetAtTime(v){this.value=v;}},connect(node){return node;},disconnect(){}};
}

test('local mode skips recordings and shared preload, including direct steps and weapon strokes', async t=>{
  withGlobal(t,'location',{search:'?sfx=local'});
  const requests=[];
  withGlobal(t,'fetch',async url=>{requests.push(url);return {ok:false};});
  for (const Audio of [Floor015WorldAudio,Floor015AudioEngine]) {
    const a=new Audio();
    a.ctx={currentTime:1,state:'running',createGain:gainNode};
    const mix=a.mix=new TidalFoley(a,Audio===Floor015AudioEngine);
    await Promise.all([mix.ready,mix.space.ready,a.shared.steps()]);
    mix.environment(true,1);
    a.shared.load();
    assert.equal(a.shared('hit'),false);
    assert.equal(a.shared('step_water'),false);
    assert.equal(a.shared.contact('step_wood'),false);
    assert.equal(mix.stroke('rapier',true,1),false);
    assert.equal(mix.cue('winch'),false);
    assert.equal(mix.voices.size,0);
    mix.dispose();
  }
  assert.deepEqual(requests,[]);
});

test('foley still decoding does not preload combat recordings or decode shared steps twice',async t=>{
  const requests=[];
  withGlobal(t,'fetch',async url=>{requests.push(url.pathname);return {ok:false};});
  const a=new Floor015WorldAudio();
  a.ctx={state:'running'};
  a.mix={cue:()=>false};
  await a.shared.steps();
  assert.equal(requests.length,18);
  assert.equal(a.shared('hit'),false);
  assert.equal(requests.length,18);
  a.shared.load();
  assert.ok(requests.length>18);
  assert.equal(requests.filter(path=>path.includes('footstep-')).length,18);
  assert.equal(new Set(requests).size,requests.length);
});

test('suspended and over-budget waves stay silent, expiration stops even while suspended',()=>{
  const starts=[],stops=[];
  const ctx={currentTime:2,state:'suspended',createGain:gainNode,
    createBufferSource:()=>({...gainNode(),playbackRate:{},start(){starts.push(this);},stop(t){stops.push(t);}})};
  const mix=Object.assign(Object.create(TidalFoley.prototype),{ctx,bank:{},voices:new Set()});
  const wall={life:2.3,x:4,z:0}, p={x:0,z:0}, camera={matrixWorld:{elements:[1,0,0]}};
  const tick=()=>mix.wave(wall,p,camera);
  tick();
  ctx.state='running';
  for (let i=0;i<36;i++) mix.voices.add(i);
  tick();
  assert.equal(starts.length,0);
  mix.voices.clear();
  tick(); tick();
  assert.equal(starts.length,1);
  const {src,volume}=wall.audio;
  assert.ok(volume.gain.value>0);
  wall.life=0;
  ctx.state='suspended';
  tick();tick();
  assert.equal(volume.gain.value,0);
  assert.deepEqual(stops,[2.045]);
  assert.equal(wall.audio,null);
  src.onended();
  assert.equal(mix.voices.size,0);
});

test('same-area restart, zero levels, hidden suspension and world disposal',async t=>{
  withGlobal(t,'document',{hidden:true});
  const a=new Floor015WorldAudio(), events=[];
  const ctx=a.ctx={state:'suspended',currentTime:0,resume(){events.push('resume');return Promise.resolve();},
    close(){events.push('close');return Promise.resolve();}};
  a.ensure();
  assert.deepEqual(events,[]);
  ctx.state='running';
  a.mix={environment(){},dispose(){events.push('dispose');},music:{
    play:async id=>{events.push(id);return true;},stop(){events.push('stop');}}};
  a.master=gainNode();a.sfxBus=gainNode();a.bgmBus=gainNode();a.ambBus=gainNode();
  a.rain=gainNode();a.fifth=gainNode();
  const tick=()=>a.updateEnvironment({zone:'brinehold',waterY:1,safe:true,windSpeed:8,elapsed:2});
  await a.startBgm('town');
  tick();
  a.stopBgm();
  ctx.currentTime=2;
  tick();tick();
  assert.deepEqual(events,['town','stop','town']);
  a.setLevels(0,0);a.setMuted(true);
  for (const n of [a.master,a.sfxBus,a.bgmBus,a.ambBus]) assert.equal(n.gain.value,0);
  a.dispose();
  tick();await a.startBgm('town');
  assert.deepEqual(events,['town','stop','town','dispose','close']);
  assert.equal(a.mode,null);
  assert.equal(a.bgmTimer,null);
});

test('stopped Boss score ignores phase changes, including during victory',()=>{
  const a=new Floor015AudioEngine(), phases=[];
  a.mix={music:{stop(){}},hush(){},space:{reset(){}}};
  a.scorePhase=n=>phases.push(n);
  a.setPhase(2);
  a.bgmPhase=1;
  a.setPhase(2);
  a.stopBgm();
  a.setPhase(3);
  assert.deepEqual(phases,[2]);
});

test('unfamiliar step surfaces keep the contact without a missing toe sample',()=>{
  const mix={space:{motion(){}},layers:layers=>assert.deepEqual(layers,[['thud',.17,1.37]])};
  TidalFoley.prototype.foot.call(mix,'step_sand');
});
