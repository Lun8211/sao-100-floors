// ai_assisted: true · human_reviewed: false · MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bowlResponse} from '../../../docs/demos/floor-054/south-window.js';

function scene(mute){
  const events=[],taps=[],glints=[];
  let frame=0;
  const cue=bowlResponse({
    play(){if(!mute)taps.push(frame)},
    stop(){},
    caption(place,n){events.push([place,n,frame])},
    motion(t,k){if(k>.7)glints.push(frame)}
  });
  const step=n=>{for(let i=0;i<n;i++){frame++;cue.advance(.1)}};
  return {cue,events,taps,glints,step};
}

test('拿到木栓前沒呼叫就沒有播放。街上首輪結束自動隱藏',()=>{
  const {cue,events,taps,step}=scene(false);
  step(20);assert.deepEqual(events,[]);
  cue.start('outside');step(10);assert.deepEqual(taps,[]);
  step(30);assert.equal(cue.place,null);
  assert.deepEqual(events.map(([k,n])=>[k,n]),[['outside',0],['outside',1],['outside',2],[null,0]]);
  assert.deepEqual(taps,events.slice(1,3).map(e=>e[2]));
});

for(const muted of [false,true])test('首聲後離場即停，連按重聽只跑一輪，靜音 '+muted,()=>{
  const {cue,events,taps,glints,step}=scene(muted);
  cue.start('inn');step(14);cue.cancel();step(30);
  assert.deepEqual(events.map(e=>e[1]),[0,1,0]);
  cue.start('inn');step(3);cue.start('inn');step(52);
  const shown=events.filter(e=>e[1]>0);
  assert.deepEqual(shown.map(e=>e[1]),[1,1,2]);
  assert.deepEqual(glints,shown.map(e=>e[2]));
  assert.deepEqual(taps,muted?[]:glints);
  cue.cancel();assert.equal(cue.place,null);
});
