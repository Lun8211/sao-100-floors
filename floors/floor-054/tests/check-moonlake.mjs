// MIT · ai_assisted: true · human_reviewed: false
import {register} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
  }
`));
const T=await import('three');
const {moonState}=await import('../../../docs/shared/sky/sky-core.js');
const {makeWhale}=await import(new URL('ball-sky.js',demo));
const {lakeSky}=await import(new URL('lake-night.js',demo));
const {CAST,CONTACT,PERIOD,passWeight,skim}=await import(new URL('skim.js',demo));
const {BREAK,GLASS}=await import(new URL('moonlight.js',demo));
const shore=-.68;
function pair(){
  const root=new T.Group();
  makeWhale(root,null,null,false,false,()=>.5);
  const glide=makeWhale(root,null,null,true,false,()=>.5);
  const pass=skim(root,shore);
  const calf=root.getObjectByName('白尾幼鯨');
  const spray=root.getObjectByName('碎銀・飛沫');
  function step(t,after){
    glide(pass.swim(t),25,6,8,.653,.12,1.23,.12);
    pass.update(t,after,1);
  }
  return {pass,calf,spray,step};
}

test('Lake uses S04 coordinates, weather, horizon and actual phase together',()=>{
  const full=Date.UTC(2026,2,4,12);
  const bright=lakeSky(full,'clear'),rain=lakeSky(full,'rain'),day=lakeSky(full-9*3600000,'clear');
  assert.deepEqual(bright.moon.dir,moonState(full).dir);
  assert.ok(bright.moon.illumination>.98&&bright.beam===1);
  assert.ok(rain.beam>0&&rain.beam<bright.beam*.1);
  assert.equal(day.beam,0);assert.equal(day.night,0);
  const below=lakeSky(Date.UTC(2026,2,20,13),'clear');
  assert.ok(below.moon.el<0&&below.night===1&&below.beam===0);
});

test('White vertex on the real fluke meets the quest reflection at every pass',()=>{
  const {calf,pass,step}=pair();
  const tails=calf.children.filter(o=>o.name==='尾鰭');
  const tip=new T.Vector3(),v=new T.Vector3();
  for(const tail of tails){
    const p=tail.geometry.getAttribute('position');
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      if(v.z>tip.z)tip.copy(v);
    }
  }
  assert.ok(tip.z>1.4);
  assert.equal(CAST+BREAK,CONTACT);assert.ok(GLASS>BREAK);
  for(const led of [false,true])for(let n=0;n<12;n++){
    const t=CONTACT+n*PERIOD;
    step(t,led);
    const phase=pass.swim(t);
    v.copy(tip);
    v.y+=.92*Math.sin(phase-3.1);v.z+=.32*Math.cos(phase-2.6);
    calf.localToWorld(v);
    assert.ok(v.distanceTo(pass.state.tip)<.00001);
    assert.ok(v.y<shore&&v.y>shore-.12);
    assert.ok(Math.abs(v.x-17.65)<.001&&Math.abs(v.z-(led?1.12:5.78))<.001);
    assert.equal(pass.state.skim,1);
  }
});

test('Spray is deterministic on rewind, lands, and leaves no idle draw',()=>{
  const {spray,step,pass}=pair();
  step(CAST,true);assert.ok(!spray.visible);
  step(CONTACT,true);
  const arr=spray.instanceMatrix.array.slice(0,spray.count*16);
  assert.ok(spray.visible&&spray.count>50);
  for(let i=13;i<arr.length;i+=16)assert.ok(arr[i]>=shore);
  step(CONTACT+1.3,true);assert.ok(!spray.visible);
  step(CONTACT+5,true);assert.equal(pass.state.skim,0);
  step(CONTACT,true);assert.deepEqual(spray.instanceMatrix.array.slice(0,spray.count*16),arr);
  assert.equal(passWeight(-4.3),0);assert.equal(passWeight(6),0);
});

test('At the pier the fluke travels across the light without a direction change',()=>{
  const {step,pass}=pair();
  for(const after of [false,true]){
    let z=Infinity,contacts=0;
    for(let j=-60;j<=60;j++){
      step(CONTACT+j/60,after);
      const tip=pass.state.tip;
      assert.ok(tip.z<z);z=tip.z;
      if(tip.y<shore)contacts++;
    }
    assert.ok(contacts>=14&&contacts<=45);
  }
});
