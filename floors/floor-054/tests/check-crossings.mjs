// AI-assisted · human_reviewed: false
// Unit tests use the Demo's own Three.js, ground warnings and combat. In place of
// rendering, Canvas texture writes are discarded. Actions, coordinates and HP
// are supplied directly, so these are independent of browser acceptance.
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
const noop=()=>{};
const canvas={
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createRadialGradient:()=>({addColorStop:noop}),putImageData:noop,fillRect:noop,
};
globalThis.document={createElement:()=>({getContext:()=>canvas})};
globalThis.location={search:''};
const T=await import('three');
const {machineRoom}=await import(new URL('machinery.js',demo));
const {PASS_TIME,crossing}=await import(new URL('rescue.js',demo));
const {galleryRelay}=await import(new URL('relay.js',demo));
const {story}=await import(new URL('story.js',demo));
const {createBattle}=await import(new URL('combat.js',demo));

test('三種地面指示在無色時仍可分辨，最長迴廊不截斷，重置不留箭頭',()=>{
  for(const west of [true,false]){
    const group=new T.Group(),lane=crossing(group,west?-3.8:-1.76,'cue',west);
    const cue=group.getObjectByName('cue'),geo=cue.geometry;
    const shape=()=>{
      const count=geo.drawRange.count;
      assert.ok(count&&count<=geo.attributes.position.count);
      const points=geo.attributes.position.array.slice(0,count*3);
      assert.ok(points.every(Number.isFinite));return points;
    };
    lane.show(west?4.78:1.9);const start=shape();
    lane.through(0);const first=shape();lane.through(1);const last=shape();
    assert.notDeepEqual(start,first);assert.notDeepEqual(last,first);
    lane.brake();const stop=shape();
    lane.clear();assert.notDeepEqual(stop,shape());
    lane.hide();assert.equal(cue.visible,false);assert.equal(cue.userData.signal,null);
    lane.dispose();assert.equal(group.children.length,0);
  }
});

for(const partner of ['raid','teach'])for(const side of [-1,1]){
 test(partner+' '+side+' 花冠門與王房逐格同步，早回有交叉，破甲與撞擊同幀才向內',()=>{
  assert.equal(PASS_TIME,.65);
  for(const early of [true,false]){
    const p=new T.Vector3(0,0,-46.6),q=new T.Vector3(0,0,.35);
    const group=new T.Group(),pit=new T.Group(),machines=machineRoom(group,'outside');
    const g={p,zone:'outside',site:{group,machines},npcs:{}};
    for(const k of ['shuo','hemo','baicen','partner','zhou'])g.npcs[k]={root:{position:{x:0,z:0}}};
    const journal={has:k=>k===partner,world:{}},latch=[],clang=[];
    const main=story(g,journal,{note:noop},{play:s=>latch.push(s)},noop,noop);
    const fight=createBattle({zone:'boss',stats:{hp_max:13444},hp:13444,p:q,cool:0},
      {boss:{group:pit},outside:{group:new T.Group()}},journal,
      {play:s=>clang.push(s),note:noop,hurt:noop,mark:noop,number:noop,win:noop});
    fight.reset();main.reset();main.points().find(x=>x.id==='arch').use();fight.swap();
    const boss=pit.getObjectByName('Aster · sword lane');
    const gate=group.children.find(a=>a.userData.signal==='yield');
    assert.equal(boss.userData.signal,gate.userData.signal);
    for(let frame=0;frame<=39;frame++){
      p.x=q.x=side*(early&&frame>=21?.5:1.9);p.z=-45;q.z=1.95;
      main.update(1/60);fight.update(frame/60,1/60);
      const expect=early&&frame>=21?'stop':frame===39?'return':'passing';
      assert.equal(gate.userData.signal,expect,'arch frame '+frame);
      assert.equal(boss.userData.signal,expect,'boss frame '+frame);
      assert.equal(latch.includes('parry'),expect==='return');
      assert.equal(clang.includes('parry'),expect==='return');
    }
    main.dispose();fight.dispose();
  }
 });
}

test('迴廊往南只標一條退路，未退不開門、早回可再叫、過線才允許回身',()=>{
 const group=new T.Group(),p=new T.Vector3(1.75,0,-9.2);
 const g={p,site:{group,machines:{frames:[{wet:false}]}}};
 let commits=0;
 const relay=galleryRelay(g,()=>false,{note:noop},{play:noop},finish=>{commits++;finish();return true});
 const lane=group.getObjectByName('Gallery · partner lane');
 const step=n=>{for(let i=0;i<n;i++)relay.update(1/60)};
 relay.start();step(182);assert.equal(relay.stage,'idle');assert.equal(lane.visible,false);
 relay.start();assert.equal(lane.userData.signal,'yield');
 p.z=-8;step(9);assert.equal(lane.userData.signal,'passing');
 p.z=-9.7;step(1);assert.equal(relay.stage,'idle');assert.equal(commits,0);assert.equal(lane.userData.signal,'stop');
 relay.start();p.z=-8;step(78);assert.equal(lane.userData.signal,'return');
 p.z=-10;step(180);assert.equal(commits,1);assert.equal(lane.visible,false);
 relay.dispose();assert.ok(!lane.parent);
});
