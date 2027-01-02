// ai_assisted: true · human_reviewed: false · MIT
// Scene state and envelope checks, independent of clocks and camera coordinates.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
const file=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(k,c,r){return k==='three'?{url:${JSON.stringify(file.href)},shortCircuit:true}:r(k,c)}
`));
const T=await import('three');
const {changeRack}=await import('../../../docs/demos/floor-054/pockets.js');
test('櫃檯只讀 pocket。剛交件才搖動，重讀只還原陳設',()=>{
  const setup=()=>{
    const g=new T.Group(),skip=()=>{};
    const refresh=changeRack(g,{mat:new T.MeshBasicMaterial()},()=>({pot:skip,bar:skip,orb:skip,block:skip,ring:skip,finish:skip}));
    const [tray,samples,money]=g.children[0].children;
    return {tray,samples,money,update:(t,...keys)=>refresh(t,{},k=>keys.includes(k))};
  };
  const a=setup();
  for(const flags of [[],['lining'],['lining','split','receipt']]){
    a.update(0,...flags);
    assert.ok(a.tray.visible&&!a.samples.visible&&!a.money.visible);
  }
  a.update(1,'pocket');
  a.update(1.1,'pocket');
  assert.ok(!a.tray.visible&&a.samples.visible&&a.money.visible);
  assert.ok(a.money.position.y>a.samples.position.y);
  assert.notEqual(a.money.rotation.z,0);
  a.update(4,'pocket');
  assert.equal(a.money.rotation.z,0);
  const b=setup();
  b.update(0,'pocket');
  assert.equal(b.money.rotation.z,0);
  assert.ok(!b.tray.visible&&b.samples.visible&&b.money.visible);
  for (const q of [b.samples,b.money]) assert.ok(q.children[0].geometry.attributes.position.array.every(Number.isFinite));
});
