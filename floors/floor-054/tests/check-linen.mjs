// MIT · ai_assisted: true · human_reviewed: false
// Render-free regression tests: use the live story and shared interaction selector.
// Keep the normal transaction callback deferred so a failed write can be retried.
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
globalThis.location=new URL('http://localhost/?dev=1');
const {story}=await import(new URL('story.js',demo));
const {hamper,net,pegs}=await import(new URL('linen-rail.js',demo));
const {createInteractTargets}=await import('../../../docs/shared/interact/target.js');
function setup(world={}){
  let choices;
  const flags=new Set(),writes=[];
  const journal={world,has:k=>flags.has(k)};
  const npcs=Object.fromEntries(['shuo','hemo','baicen','partner','zhou'].map(k=>[k,{root:{position:{x:0,z:0}}}]));
  const linen={snagged:false};
  const g={npcs,zone:'outside',site:{site:{linen}},p:{x:-6.45,z:-32}};
  const save=(key,patch,done)=>writes.push(()=>{if(key)flags.add(key);Object.assign(world,patch);done?.()});
  const script=story(g,journal,{say(name,text,answers){choices=answers},note(){}},{},save,()=>assert.fail('travel'));
  const select=index=>{const callback=choices[index][1];choices=null;callback?.()};
  const targets=createInteractTargets({margin:.22});
  const near=(x,z)=>{if(x!=null)Object.assign(g.p,{x,z});return targets.update(script.points())?.id};
  const use=id=>{assert.equal(near(),id);targets.dispatch({id:'world.interact',target:targets.getInteractTarget()})};
  return {g,writes,linen,world,select,script,near,use,flags,get options(){return choices.map(a=>a[0])}};
}

test('Bilingual quest anchors use model coordinates and the original approach remains playable',()=>{
  const a=setup();
  for(const [id,at] of [['linen',hamper],['pocket',pegs]]){
    const {x,z}=a.script.points().find(q=>q.id===id);
    assert.deepEqual({x,z},at);
  }
  for(const x of [-4,-6.45])assert.equal(a.near(x,-32),'linen');
  assert.equal(a.near(7.1,-36.5),'pocket');
});

test('A wrong clip never saves. Walk to the net, retrieve, then return to the bench',()=>{
  const a=setup();
  a.use('linen');assert.match(a.options[0],/左夾/);assert.match(a.options[1],/右夾/);
  a.select(1);assert.ok(a.linen.snagged);a.select(0);
  assert.equal(a.near(),undefined);
  const {x,z}=a.script.points().find(p=>p.id==='linenNet');
  assert.deepEqual({x,z},net);
  assert.equal(a.near(-6.45,-30),'linenNet');a.use('linenNet');
  assert.ok(!a.linen.snagged);
  assert.equal(a.writes.length,0);
  assert.equal(a.near(-6.45,-32),'linen');
  a.use('linen');a.select(0);
  assert.equal(a.writes.length,1);assert.deepEqual(a.world,{});
  assert.equal(a.near(),'linen','no committed save yet');
  a.writes[0]();assert.deepEqual(a.world,{laundry:true});
  for(const s of [a,setup({...a.world})]){
    assert.equal(s.near(),undefined);
    assert.equal(s.near(4.7,4),'window');
    assert.equal(s.flags.size,0);
  }
});

test('The high peg, low peg, snagged glove and retry cost no Col or flags',()=>{
  const a=setup();
  a.near(7,-38);a.use('pocket');
  a.select(0);a.select(1);a.select(0);
  assert.deepEqual(a.options,['沿外縫推木片','直接撈到底']);
  assert.equal(a.writes.length,0);a.select(0);a.writes[0]();
  assert.deepEqual([...a.flags],['lining']);assert.deepEqual(a.world,{});
  assert.equal(a.near(),undefined);
});

test('Reduced motion keeps the direction legible. The old west lane and inner risk route stay open',async t=>{
  const T=await import('three');
  const {createLinen}=await import(new URL('linen-rail.js',demo));
  const noop=()=>{};
  const oldDocument=globalThis.document,oldMotion=globalThis.matchMedia;
  globalThis.document={
    createElement:()=>({getContext:()=>({fillRect:noop,translate:noop,scale:noop,save:noop,restore:noop})}),
    getElementById:()=>null
  };
  globalThis.matchMedia=()=>({matches:true});
  t.after(()=>{
    if(oldDocument)globalThis.document=oldDocument;else delete globalThis.document;
    if(oldMotion)globalThis.matchMedia=oldMotion;else delete globalThis.matchMedia;
  });
  const group=new T.Group(),blocks=[],journal={world:{}};
  const rail=createLinen(group,{box:noop,strut:noop,face:noop,drum:noop,groundShadow:noop,
    solid(x,z,w,d){blocks.push({x,z,w,d})}},journal);
  for(const x of [-6.45,-4.125,-4])for(let z=-23.3;z>=-32;z-=.075){
    assert.ok(!blocks.some(b=>Math.abs(x-b.x)<.34+.5*b.w&&Math.abs(z-b.z)<.34+.5*b.d));
  }
  const mesh=group.getObjectByName('054-drying-sheet');
  rail.update(0);
  const p=mesh.geometry.attributes.position,rest=p.array.slice();
  assert.ok(p.getY(p.count-37)>p.getY(p.count-1)+.15,'Loose left hem is visibly higher');
  rail.update(1.5);assert.deepEqual(p.array,rest);
  rail.snagged=true;rail.update(2);assert.equal(mesh.position.z,net.z);
  assert.ok(mesh.visible);
  rail.snagged=false;rail.update(3);
  assert.deepEqual(p.array,rest);
  journal.world.laundry=true;rail.update(3);
  assert.ok(!mesh.visible);
});

test('Same live encounter on both routes. West pause 2.27 s plus 7 s, inner route takes one 1,100 hit',async t=>{
  // Fixed positions at game walking speed. The Playwright run separately uses
  // the real keyboard, follow camera and collider checks at these coordinates.
  const old=globalThis.document,noop=()=>{};
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient:()=>({addColorStop:noop}),putImageData:noop,fillRect:noop};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document});
  const T=await import('three');
  const {machineRoom}=await import(new URL('machinery.js',demo));
  const {createBattle}=await import(new URL('combat.js',demo));
  for(const west of [true,false]){
    const a=setup(),g=a.g,hits=[];
    const p=g.p=new T.Vector3(0,0,-16.7);
    Object.assign(g,{stats:{hp_max:13444},hp:13444,cool:0});
    const group=new T.Group();
    const battle=createBattle(g,{boss:{group,machines:machineRoom(group,'boss')},outside:{group:new T.Group()}},
      {has:()=>false},{play:noop,mark:noop,number:noop,note:noop,win:noop,hurt(d){hits.push(d);g.hp-=d}});
    t.after(()=>battle.dispose());
    battle.reset();
    let clock=5.8;
    function step(n,dx=0,dz=0,dt=1/60){
      for(let i=0;i<n;i++){
        p.x+=dx*4.5*dt;p.z+=dz*4.5*dt;
        clock+=dt;battle.update(clock,dt);
      }
    }
    step(west?88:74,0,-1);
    step(west?86:55,-1);
    if(west){
      step(56,0,-1);step(136);step(1,0,0,1/300);step(60,0,-1);
    }else step(111,0,-1);
    step(420);
    t.diagnostic([p.x.toFixed(3),p.z.toFixed(3),a.near(),g.hp].join(' '));
    assert.equal(a.near(),'linen');
    assert.deepEqual(hits,west?[]:[1100]);
    assert.equal(g.hp,west?13444:12344);
  }
});
