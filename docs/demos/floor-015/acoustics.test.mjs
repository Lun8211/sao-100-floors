// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { Acoustics, PLACES, blocked, behindPillar, locate } from './acoustics.js';
import { Channel } from './tide-score.js';
import { Floor015WorldAudio } from './world-audio.js';
import { Floor015AudioEngine } from './audio-engine.js';

const p={x:1,y:0,z:2}, q={x:9,y:0,z:2};
const camera={matrixWorld:{elements:[1,0,0]}};

test('separated tracks and non-overlapping places bank stay local',()=>{
  for (const id of ['places','duel-parts','last-parts','leviathan-parts','breach-parts']) {
    assert.ok(statSync(new URL('./audio/floor-015-'+id+'.mp3',import.meta.url)).size>500000);
  }
  let end=0;
  for (const [start,duration] of Object.values(PLACES)) {
    assert.ok(start-end>.1 && duration>0);
    end=start+duration;
  }
  assert.ok(end<=51.551);
});

test('core boxes, outer capsules and intact pillars shade the line to the listener',()=>{
  const wall={x:5,z:2,hx:1,hz:.12,_sin:1,_cos:0,minY:0,maxY:3};
  const grid=new Map([[(512<<10)|512,[wall]]]);
  assert.ok(blocked(p,q,grid));
  wall.minY=2;
  assert.equal(blocked(p,q,grid),false);
  const outer=new Map([[8192,[{x:5,z:0,x2:5,z2:4,r:.18,y0:1,y1:3}]]]);
  assert.ok(blocked(p,q,grid,outer));
  const pillar={x:5,z:2,r:1,intact:true};
  assert.ok(behindPillar(p,q,[pillar]));
  pillar.intact=false;
  assert.equal(behindPillar(p,q,[pillar]),false);
  const clear=locate(p,q,camera), dark=locate(p,q,camera,true);
  assert.ok(dark.cutoff<clear.cutoff && dark.gain<clear.gain && dark.gain>=.47);
  assert.ok(locate(p,{x:30,z:2},camera).cutoff<clear.cutoff);
});

test('evade beats wet roll, reward is conditional and the ladder does not call Switch',()=>{
  const seen=[];
  const a=Object.assign(Object.create(Floor015WorldAudio.prototype),{
    shared:key=>!!seen.push(key),ctx:{currentTime:2},
    mix:{space:{motion(){}},cue:key=>seen.push(key)}
  });
  a.shared.contact=key=>!!seen.push(key);
  a.playDodge(true,true); a.playDodge(false,true); a.block();
  a.jump(false,'wood',false); a.jump(true,'basalt',true);
  assert.equal(a.mix.nextFoot,2.145);
  a.draw('sword'); a.mine(); a.chest(false); a.chest(true);
  Floor015AudioEngine.prototype.ladder.call(a);
  assert.deepEqual(seen,['evade','wetRoll','block','step_wood','spring','step_water','land',
    'sword','mine','unlock','unlock','coins','ladder']);
});

test('character motion, a submerged target and a fracture use independent lanes',()=>{
  const cues=[], levels=[];
  const a=Object.assign(Object.create(Acoustics.prototype),{
    mix:{music:{intensity:(...v)=>levels.push(v)},cue:key=>cues.push(key)},
    next:{},active:new Map(),ctx:{currentTime:0},play:(id,key)=>{cues.push(key)}
  });
  a.hero('kirito'); a.motion('roll');
  assert.deepEqual(cues,[]);
  a.hero('swordswoman',true); a.ctx.currentTime=1.7; a.hero('swordswoman');
  a.motion('roll');
  assert.deepEqual(cues,['winded','fold','sheath','pant']);
  const b={...q,hp:18,hpMax:100,saltBroken:true,under:true};
  const hero={...p,hp:24,hpMax:100};
  a.boss(hero,b,camera,[],'swordswoman',4);
  assert.equal(cues.at(-1),'dive');
  assert.deepEqual(levels.at(-1),[4,.24,true]);
  b.under=false; b.attackType='dive_burst'; b.state='windup'; b.timer=1.2; b.windup=1.7;
  a.ctx.currentTime=2;
  a.boss(hero,b,camera,[],'swordswoman',4);
  assert.equal(cues.filter(k=>k==='dive').length,2);
  b.state='recover'; a.ctx.currentTime=6;
  a.boss(hero,b,camera,[],'swordswoman',0);
  assert.equal(cues.at(-1),'rasp');
  assert.deepEqual(levels.at(-1),[0,.24,false]);
});

test('late part decode joins lap two, follows intensity and is stopped with the dry score',async()=>{
  const starts=[],stops=[];
  const param=()=>({value:0,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},
    setTargetAtTime(value){this.value=value}});
  const node=()=>({connect:x=>x,disconnect(){},gain:param(),frequency:param(),playbackRate:param(),
    start(...v){starts.push(v)},stop(t){stops.push(t)}});
  const ctx={currentTime:0,createBufferSource:node,createGain:node,createChannelSplitter:node,createBiquadFilter:node};
  const buffer={duration:10,length:1000,sampleRate:100,numberOfChannels:2,getChannelData:()=>new Float32Array(1000)};
  let release;
  const c=new Channel(ctx,node(),(_,name)=>name.endsWith('-parts')?new Promise(r=>release=r):buffer);
  await c.play('phase1');
  c.intensity(6,.18,true);
  ctx.currentTime=12;
  release(buffer); await Promise.resolve();
  assert.ok(Math.abs(starts[1][1]-2.87)<.0001);
  assert.ok(c.active.parts.voices.every(v=>v.gain.value>0));
  c.intensity(0,1,false);
  assert.ok(c.active.parts.voices.every(v=>v.gain.value===0));
  c.stop();
  assert.equal(stops.length,2);
  assert.equal(stops[0],stops[1]);
  await c.play('phase2');
  c.dispose();
  release(buffer); await Promise.resolve();
  assert.equal(starts.length,3);
});
