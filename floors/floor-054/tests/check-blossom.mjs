// ai_assisted: true · human_reviewed: false · MIT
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
const {createBattle}=await import(new URL('combat.js',demo));

function field(x,z){
  const p=new T.Vector3(x,0,z),g={zone:'outside',stats:{hp_max:13444},hp:13444,p,cool:0};
  const group=new T.Group(),outside=new T.Group(),hits=[];
  const battle=createBattle(g,{boss:{group,machines:machineRoom(group,'boss')},outside:{group:outside}},
    {has:()=>false},{play:noop,mark:noop,number:noop,note:noop,win:noop,hurt(d){hits.push(d);g.hp-=d}});
  battle.reset();
  let time=0;
  function tick(n=1,hz=60){
    for(let i=0;i<n;i++){time+=1/hz;battle.update(time,1/hz)}
  }
  return {battle,outside,hits,p,tick,g};
}

test('兩隻花庭甲展殼，撲身在 0.85 秒落地，圓外不受傷',()=>{
  for(const [x,z] of [[2.6,-39],[-1.2,-56]])for(const hz of [30,60,120]){
    const {battle,outside,hits,p,tick}=field(x,z+1.7);
    const bug=outside.children.find(o=>o.position.z===z);
    const petals=bug.children.find(o=>o.isInstancedMesh);
    const shell=bug.children[0];
    tick(1,hz);
    assert.ok(battle.points().some(q=>q.tag.includes('退開')));
    const frame=Math.ceil(.849*hz);
    let peak=0;
    for(let i=1;i<frame;i++){
      tick(1,hz);
      peak=Math.max(peak,shell.position.z);
    }
    assert.equal(petals.visible,true);assert.equal(petals.count,8);
    assert.deepEqual(hits,[]);
    p.z=z+(hz===30?2.16:2.14);
    tick(1,hz);
    assert.ok(shell.position.z>peak);
    assert.deepEqual(hits,hz===30?[]:[950]);
    tick(hz,hz);
    assert.equal(petals.visible,false);
    assert.ok(hits.length<=1);
    battle.dispose();
  }
});

test('鎖線時收攏甲片，直撲命中一次，繞開和白尾崖觀景無傷',()=>{
  for(const mode of ['stay','step','bluff','laundry']){
    const {battle,outside,hits,p,tick}=field(-.9,-26);
    const petals=outside.children.find(o=>o.position.z===-30).children.find(o=>o.isInstancedMesh);
    tick(45);
    assert.equal(petals.visible,true);assert.equal(petals.count,4);
    assert.equal(battle.garden,'wind');
    if(mode==='step')p.x=1;
    if(mode==='bluff')p.set(10.4,0,-33.5);
    if(mode==='laundry')p.set(-4,0,-32);
    tick(mode==='bluff'||mode==='laundry'?420:120);
    assert.deepEqual(hits,mode==='stay'?[1100]:[]);
    battle.dispose();
  }
});

const {petalRun,petalHeight,curbs,flowerSlope}=await import(new URL('petal-run.js',demo));
const {rushLine,charge}=await import(new URL('charge.js',demo));
function roll(solids){
  const events=[];
  const ops=['start','break','block','release','hit','hurt'];
  const run=petalRun(Object.fromEntries(ops.map(k=>[k,()=>events.push(k)])),solids);
  return {...run,events};
}

test('同一段花徑，同一時間橫移能躲直撲，但捲瓣甲不會因此破甲',()=>{
  for(const hz of [30,60,120]){
    const x=-7.3,z=-42.02,p={x,z:-36.97},run=roll();
    const b={pos:new T.Vector3(x,0,z),w:{land:noop,progress:noop}};
    b.rush={...rushLine(b.pos,p),age:0};
    let hits=0;
    for(let i=0;i<hz*2.6;i++){
      // Both moves target the same spot. A sideways dash begins just as the
      // first beetle closes in, then returns before the ball reaches the player.
      const t=i/hz;
      p.x=x+(t>1.45&&t<1.85?1.6:0);
      if(b.rush)charge(b,p,1/hz,{hurt(){hits++}});
      run.update(p,1/hz);
    }
    assert.equal(hits,0);
    assert.deepEqual(run.events,['start','release','hurt']);
    run.strike({x,z:-40.6},2080,true);
    assert.equal(run.m.hp,2250);assert.equal(run.events.at(-1),'block');
  }
});

test('鬆手後走開可避傷，提前左右引球才露出側腹，石緣截球一次',()=>{
  for(const hz of [30,60,120])for(const side of [-1,0,1]){
    const run=roll(),p={x:-7.3+side*1.48,z:-37.75};
    for(let i=0;i<hz*2.65;i++){
      if(!side&&i/hz>=1.67)p.x=-5.8;
      run.update(p,1/hz);
      assert.ok(run.bug.z< -42);
    }
    assert.deepEqual(run.events,side?['start','release','break']:['start','release']);
    run.strike({x:-7.3,z:-40.45},1120,false);
    assert.equal(run.m.hp,side?1130:2250);
    p.x=-7.3;
    for(let i=0;i<hz*3;i++)run.update(p,1/hz);
    assert.notEqual(run.m.state,'open');
    assert.equal(run.events.filter(e=>e==='break').length,side?1:0);
  }
});

test('坡道地形和兩座金紋石共用高度，通道可繞，不能穿牆反擊',()=>{
  const rocks=[];
  flowerSlope({face:noop,box:noop,drum:noop,solid:(x,z,w,d,h)=>rocks.push({x,z,w,d,h})});
  assert.equal(rocks.length,2);
  for(const [i,r] of rocks.entries()){
    assert.equal(r.x,curbs[i].x);
    assert.equal(r.h,curbs[i].h+petalHeight(r.x,r.z));
    assert.ok(Math.abs(r.x+7.3)>r.w/2+.34);
  }
  for(const [x,z] of [[0,-39],[-7,-48],[-4,-32],[10.4,-33.5]])assert.equal(petalHeight(x,z),0);
  assert.ok(petalHeight(-7,-42)>petalHeight(-7,-39));
  const run=roll(rocks.concat({x:-7.3,z:-39.6,w:4,d:.4,h:3}));
  const p={x:-7.3,z:-39.1};
  for(let i=0;i<160;i++)run.update(p,1/60);
  assert.deepEqual(run.events,['start','release','break']);
  run.strike(p,1120,false);assert.equal(run.m.hp,2250);
  p.z=-40.52;run.strike(p,1120,false);assert.equal(run.m.hp,1130);
});

test('退出坡道即清場，重新追擊、擊倒、換區與死亡重置沿用花庭甲規則',()=>{
  const {battle,p,tick,hits,g}=field(-5.8,-37.82);
  const tag=()=>battle.points().find(pt=>pt.id==='roller')?.tag;
  tick(98);assert.ok(battle.closest());
  p.set(-4.6,0,-37.8);tick(22);assert.equal(battle.closest(),null);
  p.set(-5.8,0,-37.82);tick(110);assert.match(tag(),/反擊/);
  p.set(-7.3,0,-40.52);battle.strike(true);assert.match(tag(),/8%/);
  battle.strike(false);assert.equal(battle.closest(),null);
  battle.reset();tick(20);assert.equal(tag(),undefined);
  g.hp=0;battle.reset();g.hp=13444;tick(5);assert.match(tag(),/100%/);
  p.set(-7.3,0,-46);tick(120);assert.equal(battle.closest(),null);
  assert.deepEqual(hits,[]);
  battle.dispose();
});
