// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { SpatialField, relative } from './spatial-field.js';
import { locate, Acoustics } from './acoustics.js';
import { TidalFoley } from './tidal-foley.js';
import { Floor015WorldAudio } from './world-audio.js';

const listener={x:30,y:8,z:50};
const camera=()=>({matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,300,120,480,1]}});
function position(x,y,z) {
  return locate(listener,{x:30+x,y:8+y,z:50+z},camera(),false,1.55);
}
const rounded=p=>Object.values(p).map(v=>Math.round(v*1000)/1000 || 0);

test('right, left, front, rear, above and below are distinct at the head, independent of camera boom',()=>{
  for(const xyz of [[5,0,0],[-5,0,0],[0,0,-5],[0,0,5],[0,5,0],[0,-5,0]]) {
    const a=position(...xyz).anchor;
    assert.deepEqual(rounded(relative(a)),xyz);
    a.camera.matrixWorld.elements[14]=990;
    assert.deepEqual(rounded(relative(a)),xyz);
  }
  assert.deepEqual(rounded(relative(position(0,0,0).anchor)),[0,0,-1]);
  assert.ok(position(0,30,0).gain<position(0,2,0).gain);
  assert.equal(relative({...position(1,2,3).anchor,camera:null}),null);
});

function setup() {
  const writes=[],sources=[],oscillators=[];
  const param=()=>({value:0,setValueAtTime(x){this.value=x;},linearRampToValueAtTime(){},
    exponentialRampToValueAtTime(){},setTargetAtTime(x){this.value=x;writes.push(x);}});
  const node=()=>({links:[],gain:param(),frequency:param(),playbackRate:param(),pan:param(),Q:param(),
    start(){},stop(){},connect(dst){this.links.push(dst);return dst;},disconnect(){this.links=[];}});
  const ctx={currentTime:0,state:'running',createPanner:()=>({...node(),positionX:param(),positionY:param(),positionZ:param()}),
    createGain:node,createBiquadFilter:node,createStereoPanner:node,
    createBufferSource(){const s=node();sources.push(s);return s;},
    createOscillator(){const s=node();oscillators.push(s);return s;}};
  const spatial=new SpatialField(ctx);
  const mix=Object.assign(Object.create(TidalFoley.prototype),{
    ctx,spatial,out:node(),echo:node(),voices:new Set(),bank:{},lastCue:new Map(),focus(){}
  });
  return {ctx,sources,oscillators,spatial,mix,writes};
}

test('the same live source follows yaw, pitch and motion, no steady ramps',()=>{
  const {spatial,writes}=setup();
  const a=position(3,2,-4).anchor;
  const v=spatial.create('place',a);
  assert.equal(v.node.panningModel,'HRTF');
  assert.equal(v.node.rolloffFactor,0);
  for(let i=0;i<100;i++) v.update();
  assert.equal(writes.length,0);
  a.camera.matrixWorld.elements=[-1,0,0,0,0,1,0,0,0,0,-1];
  v.update();assert.deepEqual(rounded(v.last),[-3,2,4]);
  a.camera.matrixWorld.elements=[1,0,0,0,0,0,1,0,0,-1,0];
  a.source.x+=2;
  v.update();assert.deepEqual(rounded(v.last),[5,-4,-2]);
  v.release();v.release();
  assert.equal(spatial.live.size,0);
});

test('a multi-layer tell gets one filter, released only after the last scheduled sound',()=>{
  const {mix,spatial,sources}=setup();
  const pos=position(4,0,-1);
  mix.layers([['ring',.2],['chain',.25,1,.2]],{...pos,group:'tell'});
  assert.equal(spatial.live.size,1);
  const [v]=spatial.live;
  assert.deepEqual(v.node.links,[mix.out,mix.echo]);
  assert.equal(sources.length,2);
  sources[1].onended();
  assert.equal(spatial.live.size,1);
  sources[0].onended();
  assert.equal(spatial.live.size,0);
  assert.equal(v.node.links.length,0);
  mix.layers([['ring',.2]],{...pos,dry:true});
  mix.layers([['ring',.2]],{pan:.3});
  assert.equal(spatial.live.size,0);
});

test('ambient saturation leaves room for contacts and warnings; overflow stays audible in stereo',()=>{
  const {mix,spatial,sources}=setup();
  const pos=position(-1,0,-1);
  for(let i=0;i<8;i++) assert.ok(spatial.create('place',pos.anchor));
  assert.equal(spatial.create('place'),null);
  for(let i=0;i<2;i++) assert.ok(spatial.create('detail',pos.anchor));
  assert.equal(spatial.create('detail'),null);
  assert.ok(spatial.create('wave',pos.anchor));
  assert.ok(spatial.create('tell',pos.anchor));
  assert.equal(spatial.live.size,12);
  mix.layers([['ring',.3]],{...pos,group:'tell'});
  const pan=sources[0].links[0].links[0].links[0];
  assert.equal(pan.pan.value,pos.pan);
  assert.ok(pan.links.includes(mix.out));
  spatial.dispose();
  assert.equal(spatial.live.size,0);
  assert.equal(spatial.create('tell'),null);
});

test('unsupported PannerNode remains stereo and does not retry for every step',()=>{
  const {ctx,spatial,mix}=setup();
  let tries=0;
  ctx.createPanner=()=>{tries++;throw new Error('unavailable');};
  Object.assign(mix,{localOnly:true,music:{intensity(){}}});
  const s=new Acoustics(mix,mix.out);
  for(const id of ['foot','hoof']) {
    const v=s.play(id,'clop',.4,0,true);
    const pos=position(3,0,0);
    s.point(v,pos,.7,9000);
    assert.equal(v.pan.pan.value,pos.pan);
    v.src.onended();
  }
  assert.equal(tries,1);
  assert.equal(spatial.live.size,0);
});

test('port bell direct partials share one elevated source; echoes stay diffuse',()=>{
  const {mix,spatial,oscillators,ctx}=setup();
  const a=Object.assign(Object.create(Floor015WorldAudio.prototype),{
    ensure:()=>ctx,mix,bell:position(-3,8,5).anchor,sfxBus:mix.out
  });
  a.playBronzeBell(2);
  const [v]=spatial.live;
  assert.equal(spatial.live.size,1);
  assert.ok(v.last.y>0);
  const direct=oscillators.filter(o=>o.onended);
  assert.equal(direct.length,8);
  assert.equal(oscillators.length,24);
  for(const o of direct) o.onended();
  assert.equal(spatial.live.size,0);
});
