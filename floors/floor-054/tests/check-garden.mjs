// MIT · ai_assisted: true · human_reviewed: false
// Localized encounters with seeded start points and no WebGL. Browser QA
// separately runs the real WASD, F, J, collision and quest code.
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
const load=file=>import(new URL(file,demo));
const {createBattle}=await load('combat.js');
const {machineRoom}=await load('machinery.js');
const {gardenVerge,archBeetle}=await load('garden-verge.js');
const {petalRun,curbs,createPetalRun}=await load('petal-run.js');
const {createFollowCamera}=await load('../../shared/camera/follow-camera.js');
const {streetPivot,streetCamera}=await load('street-camera.js');
const {createActor}=await load('actors.js');
const max=13444;
const fx={play:noop,mark:noop,number:noop,note:noop,win:noop,hurt:noop};
function field(t){
  const p=new T.Vector3(),g={zone:'outside',stats:{hp_max:max},hp:max,p,cool:0};
  const group=new T.Group(),outside=new T.Group(),hits=[];
  const battle=createBattle(g,{boss:{group,machines:machineRoom(group,'boss')},outside:{group:outside}},
    {has:()=>false},{...fx,hurt(d){hits.push(d);g.hp-=d}});
  t.after(()=>battle.dispose());
  let time=0;
  function start(x,z){
    time=0;g.hp=0;battle.reset();g.hp=max;p.set(x,0,z);hits.length=0;
  }
  function tick(n,dx=0,dz=0){
    for(let i=0;i<n;i++){
      p.x+=dx*4.5/60;p.z+=dz*4.5/60;
      time+=1/60;battle.update(time,1/60);
    }
  }
  return {battle,outside,p,hits,g,start,tick};
}

test('第二、三隻同距離等 33 格再退 28 格，第三隻走桂葉路可在背後出劍',t=>{
  const {battle,outside,p,hits,g,start,tick}=field(t);
  for(const [x,z] of [[2.6,-39],[-1.2,-56]]){
    start(x,z+1.7);tick(33);
    const warning=outside.children.find(m=>m.visible&&m.name==='ground-warn');
    assert.deepEqual(warning.scale.toArray(),[2.15,1,2.15]);
    assert.equal(warning.material.uniforms.uHalfAngle.value,Math.PI);
    assert.ok(battle.points().some(b=>b.z===z&&b.tag.includes('HP 100%')));
    tick(28,0,1);assert.ok(Math.abs(p.z-z-3.8)<1e-6);
    assert.equal(g.hp,max);
    start(x,z+1.7);tick(51);assert.deepEqual(hits,[]);
    tick(10);assert.deepEqual(hits,[950]);
    t.diagnostic('z '+z+' · S 28 = '+max+' / stay = '+g.hp);
  }
  start(-1.2,-54.3);tick(33);tick(19,1);
  assert.ok(p.distanceTo(new T.Vector3(-1.2,0,-56))>2.15);
  tick(9,1);
  const bug=outside.children.find(o=>o.isGroup&&o.position===battle.closest());
  const behind=p.clone().sub(bug.position).dot(bug.getWorldDirection(new T.Vector3()));
  assert.ok(behind<0,'the sidestep crosses behind the turned beetle');
  // J lands after 13 simulation ticks (0.48 s × 42%). Replay the same
  // sidestep twice: hit before the beetle turns, or continue to the gate.
  tick(13);
  assert.ok(p.clone().sub(bug.position).dot(bug.getWorldDirection(new T.Vector3()))<0);
  battle.strike(false);assert.equal(g.hp,max);
  assert.match(battle.points().find(m=>m.id==='bug2').tag,/HP 51%/);
  start(-1.2,-54.3);tick(33);tick(28,1);tick(34,0,-1);assert.ok(p.z<bug.position.z);
  battle.strike(false);assert.equal(g.hp,max);
  assert.match(battle.points().find(m=>m.id==='bug2').tag,/HP 51%/);
  t.diagnostic('D 28 + W 34 → x '+p.x.toFixed(2)+' z '+p.z.toFixed(2)+' HP '+g.hp);
});

test('花冠門北側的路面嵌花在預警下方，保留門洞、塔口和捷徑落點',()=>{
  const faces=[];
  gardenVerge({face(type,c,points){faces.push({type,points})}});
  for(const {type,points} of faces)for(const [x,y,z] of points){
    assert.ok(z< -49&&z> -59&&Number.isFinite(x+y+z));
    if(type==='iron')assert.ok(y>0&&y<.096);
    if(type==='leaf')assert.ok(x>1.6);
    assert.ok(Math.hypot(x-archBeetle.x,z-archBeetle.z)>2.15);
  }
});

test('第一隻的前足伸出後壓地，偏肩鏡頭讓出視線，離開路面回中',t=>{
  const {outside,p,start,tick}=field(t);
  start(-.1,-26);tick(9);
  const fore=outside.getObjectByName('花庭甲 · 前足'),high=fore.scale.y;
  tick(55);assert.ok(fore.scale.y<high);
  const hero=createActor('hero');
  t.after(()=>hero.dispose?.());
  hero.root.position.copy(p);hero.root.rotation.y=Math.PI;hero.update(5.8+64/60,1/60,{});
  hero.root.updateMatrixWorld(true);outside.updateMatrixWorld(true);
  const body=hero.root.children.find(o=>o.isSkinnedMesh&&o!==hero.blade);
  const arm=createFollowCamera({height:2.03,distance:6.15,follow:17,wallGap:.22});
  const cam=new T.PerspectiveCamera(51,960/540,.075,175);
  function visible(mode){
    const yaw=.14;
    arm.reset();arm.update(streetPivot(p,yaw,cam.aspect,mode),yaw,streetCamera(arm,p.z,cam.aspect,.308),.1);
    arm.apply(cam);cam.updateMatrixWorld();
    const v=new T.Vector3(),head=new T.Box2();
    const bones=body.skeleton.bones,idx=body.geometry.attributes.skinIndex;
    for(let i=0;i<idx.count;i++){
      if(bones[idx.getX(i)].name!=='Head')continue;
      body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld).project(cam);
      head.expandByPoint(v);
    }
    assert.ok(!head.isEmpty());
    let count=0;
    for(let i=0;i<fore.geometry.attributes.position.count;i++){
      fore.getVertexPosition(i,v).applyMatrix4(fore.matrixWorld).project(cam);
      if(Math.max(Math.abs(v.x),Math.abs(v.y))<1&&!head.containsPoint(v))count++;
    }
    return count;
  }
  const before=visible(),after=visible('wind');
  t.diagnostic('Projected front leg vertices outside the head bounding box '+before+' → '+after);
  assert.ok(after>before);
  assert.equal(streetPivot(p,0,.52,'wind'),p);
  assert.equal(streetPivot(p,Math.PI,1.78,'wind'),p);
  for(const z of [-21,-32,-39,-48,-56,-59]){
    p.z=z;assert.equal(streetPivot(p,0,1.78,'idle'),p);
  }
});

test('中線每球只傷一次，晚側閃不開殼，左右貼石和退戰重進',()=>{
  for(const hz of [30,60,120])for(const mode of ['middle','late',...curbs]){
    const hits=[],breaks=[];
    const p={x:-7.3,z:-37.75};
    const run=petalRun({...fx,hurt:n=>hits.push(n),break:b=>breaks.push(b.x),
      start:noop,release:noop,hit:noop,block:noop});
    const stone=typeof mode==='object';
    if(stone){p.x=mode.x;p.z=mode.z+mode.d/2+.341}
    const frames=Math.round(2.65*hz);
    for(let i=0;i<frames;i++){
      if(mode==='late'&&i/hz>=1.65)p.x+=Math.min(4.5/hz,-5.9-p.x);
      run.update(p,1/hz);
    }
    assert.deepEqual(hits,mode==='middle'?[950]:[]);
    assert.equal(run.m.state==='open',stone);
    assert.equal(breaks.length,+stone);
    if(stone){
      run.strike(p,1120,false);assert.equal(run.m.hp,2250);
      run.strike({x:-7.3,z:-40.5},1120,false);assert.equal(run.m.hp,1130);
    }
    run.update({x:-7.3,z:-35},1/hz);assert.equal(run.m.state,'idle');
    assert.equal(run.m.hp,stone?1130:2250);
    for(let i=0;i<frames;i++)run.update({x:-7.3,z:-37.75},1/hz);
    assert.deepEqual(hits,mode==='middle'?[950,950]:[950]);
    assert.equal(breaks.length,+stone);
  }
});

test('捲瓣甲抬爪、放手與亮出側腹連動，兩側都朝向坡下',()=>{
  for(const x of [-8.79,-7.3,-5.81]){
    const group=new T.Group(),p={x,z:-37.75};
    const run=createPetalRun({group,solids:curbs},p,fx);
    const claw=group.getObjectByName('捲瓣甲 · 抱爪');
    const belly=group.getObjectByName('捲瓣甲 · 側腹');
    const step=(a,b)=>{for(let i=a;i<=b;i++)run.update(i/60,1/60)};
    const rest=claw.rotation.x;
    step(1,84);assert.ok(claw.rotation.x<rest);assert.equal(belly.visible,false);
    // Both stones are 0.39 m beyond release after expanding by the
    // bundle radius. At 60 Hz contact is on tick 103, before tick 105.
    step(85,102);assert.ok(claw.scale.x>1.25);assert.equal(belly.visible,false);
    step(103,105);assert.ok(claw.scale.x>1.25);assert.equal(belly.visible,x!==-7.3);
    step(106,145);assert.equal(belly.visible,x!==-7.3);
    if(belly.visible){
      group.updateMatrixWorld(true);
      assert.ok(new T.Vector3(0,-1,0).transformDirection(belly.matrixWorld).z>.6);
    }
    p.z=-35;step(146,146);assert.equal(belly.visible,false);
  }
});
