// MIT · ai_assisted: true · human_reviewed: false
// Real rigs, procession and in-memory quest ledger. Coordinates and story
// events below are injected. They do not verify battle or route difficulty.
import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
globalThis.location=new URL('http://localhost/?practice=1');
const T=await import('three');
const demo='../../../docs/demos/floor-054/';
const {seamShift}=await import(demo+'seam-shift.js');
const {createPromenade}=await import(demo+'promenade.js');
const {createActor}=await import(demo+'actors.js');
const {journey}=await import(demo+'journey.js');
const {story}=await import(demo+'story.js');
const {canWalk}=await import(demo+'country.js');

function fixture(t,ending){
  const group=new T.Group();
  new T.Scene().add(group);
  const flags=new Set(ending?[ending]:[]);
  const journal={has:key=>flags.has(key)};
  const hemo=createActor('hemo'),baicen=createActor('baicen');
  const cast=[hemo,baicen],npcs={hemo,baicen};
  const split=ending==='split';
  hemo.root.position.set(...(split?[-3,0,1.8]:[3,0,-5]));
  baicen.root.position.set(...(split?[-3,0,.5]:[-3,0,-15]));
  hemo.root.rotation.y=split?2.8:-.45;
  baicen.root.rotation.y=split?.34:.45;
  for(const actor of cast){
    group.add(actor.root);actor.equip({shawl:split});
  }
  const before=cast.map(({root})=>[root.position.toArray(),root.rotation.toArray()]);
  const player=new T.Vector3(0,0,-13.6);
  const shift=seamShift(group,npcs,journal);
  const street=createPromenade(group);
  const update=(age,dt=1/60,phase='welcome',elapsed=12,available=true)=>{
    street.update(age,dt,player,cast,phase,elapsed,'spring',shift,available);
    for(const actor of cast)if(!shift.performing(actor))actor.update(age,dt);
    group.updateMatrixWorld(true);
    for(const [i,actor] of cast.entries()){
      assert.deepEqual([actor.root.position.toArray(),actor.root.rotation.toArray()],before[i],'F target and collision anchor');
      const world=actor.root.getWorldPosition(new T.Vector3());
      assert.ok(world.distanceTo(shift.feet(actor))<1e-6,'Contact shadows follow the visible boots');
    }
  };
  t.after(()=>{shift.dispose();street.dispose();cast.forEach(actor=>actor.dispose())});
  return {group,player,shift,flags,hemo,baicen,street,update};
}

test('整件交班，兩手同時握住衣領才放開，複用同一件衣、原役人與材質',t=>{
  const {group,shift,hemo,baicen,street,update}=fixture(t,'shared');
  let coat,error=0,low=Infinity,high=-Infinity;
  const v=new T.Vector3(),w=new T.Vector3();
  function measure(actor,name,x){
    actor.root.getObjectByName(name).getWorldPosition(v);
    coat.localToWorld(w.set(x,-.035,.107));
    error=Math.max(error,v.distanceTo(w));
  }
  for(let i=0;i<=600;i++){
    const age=i/60;
    update(age);
    assert.ok(shift.performing(hemo)&&shift.performing(baicen));
    coat??=group.getObjectByName('f054-coat-17');
    assert.equal(coat,group.getObjectByName('f054-coat-17'));
    assert.ok(coat.visible);
    const beat=Math.min(age,10-age);
    if(beat<=2.54)measure(hemo,'socket_weapon_r',-.145);
    if(beat>=1.62)measure(baicen,'socket_weapon_l',.145);
    low=Math.min(low,coat.position.x);high=Math.max(high,coat.position.x);
    if(i%10===0)assert.ok(new T.Box3().setFromObject(coat).min.y>.06,'Hem clears the paving');
  }
  t.diagnostic('Maximum palm gap '+(1000*error).toFixed(2)+' mm, lateral transfer '+(high-low).toFixed(2)+' m');
  assert.ok(error<.01);
  assert.ok(high-low>.33);
  assert.equal(coat.material,hemo.root.children.find(c=>c.isSkinnedMesh).material);
  street.contact({x:2,y:0,z:1});
  assert.equal(shift.performing(hemo),false);
  assert.equal(coat.visible,false);
  let freed=0;
  coat.geometry.addEventListener('dispose',()=>freed++);
  update(20,0,'home');
  assert.equal(coat.visible,true);
  assert.equal(freed,0);
  t.after(()=>assert.equal(freed,1));
});

test('兩領並肩向旅店，保持肩距、讓開主街、行人和掛燈亭',t=>{
  const {shift,hemo,baicen,group,player,update}=fixture(t,'split');
  const guests=group.children.filter(c=>c.name==='f054-guest');
  const distance=actor=>shift.feet(actor).distanceTo(new T.Vector3(6,0,7));
  let start,gap=Infinity;
  for(let i=0;i<=420;i++){
    update(i/60);
    assert.equal(shift.performing(hemo),true);
    assert.equal(shift.performing(baicen),true);
    start??=distance(hemo);
    assert.equal(group.getObjectByName('f054-coat-17'),undefined);
    assert.ok(Math.abs(shift.feet(hemo).distanceTo(shift.feet(baicen))-1.105)<.01);
    for(const actor of [hemo,baicen]){
      assert.equal(actor.root.getObjectByName('HalfShawl').scale.x,1);
      const p=shift.feet(actor);
      assert.ok(p.x< -1.45&&p.x> -4.6);
      for(const c of guests)if(c.visible)gap=Math.min(gap,p.distanceTo(c.position));
    }
  }
  t.diagnostic('Approach '+(start-distance(hemo)).toFixed(2)+' m, min. pedestrian gap '+gap.toFixed(2)+' m');
  assert.ok(start-distance(hemo)>4.5);
  assert.ok(gap>.85);
  player.copy(shift.feet(hemo));
  update(7.1);
  assert.ok(!shift.performing(hemo)&&!shift.performing(baicen));
});

test('未接、交班選擇衝突、迎賓、待還木栓、對話與回攤位均讓原作息優先',t=>{
  const {hemo,baicen,group,player,flags,shift,update}=fixture(t);
  const check=(expected,...args)=>{
    update(1,.01,...args);
    for(const actor of [hemo,baicen]){
      assert.equal(shift.performing(actor),expected);
      assert.equal(actor.root.parent===group,!expected);
    }
    assert.equal(!!group.getObjectByName('f054-coat-17')?.visible,expected);
  };
  check(false);
  flags.add('shared');flags.add('split');check(false);
  flags.delete('split');check(false,'preparation');check(false,'welcome',3.4);
  check(true);
  flags.add('folded');check(false);
  flags.add('sheet');check(true);
  check(false,'home',18,false);check(true,'home');
  hemo.root.position.x=2.91;
  shift.update(1,.01,player,[],true);
  assert.equal(shift.performing(hemo),false,'Changed schedules take priority over the scene');
  hemo.root.position.x=3;
  player.set(3,0,-5);check(false);
  player.set(0,0,-18);check(true);
  player.set(0,0,-33);check(false);
});

for(const ending of ['shared','split'])for(const at of ['before','during','after']){
  test(ending+' '+at+' 交票只領一次，守燈小徑與房價互斥',async t=>{
    const journal=await journey();
    t.after(()=>journal.close());
    const shortcut=()=>ending==='shared'&&journal.has('sample');
    let text;
    const g={zone:'outside',p:{x:-3,z:-18},npcs:{},site:{machines:{frames:[{z:-48}]}}};
    for(const k of ['shuo','hemo','baicen','partner','zhou'])g.npcs[k]={root:{position:{x:0,z:0}}};
    const plot=story(g,journal,{say(name,line){text=line}},{},()=>assert.fail('Unexpected write'),()=>assert.fail('Unexpected travel'));
    const check=()=>{
      g.zone='outside';
      assert.equal(plot.points().some(q=>q.id==='shortcut'),shortcut());
      assert.equal(canWalk(8,journal),shortcut());
      g.zone='inn';
      plot.points().find(q=>q.id==='rest').use();
      assert.ok(text.includes((journal.has('split')?2100:2400)+' Col'));
    };
    const deliver=async()=>{
      const col=journal.col;
      for(const key of ['receipt','short','long',ending])assert.equal(await journal.record(key),true);
      assert.equal(await journal.record(ending),false);
      assert.equal(await journal.record(ending==='shared'?'split':'shared'),false);
      assert.equal(journal.col,col+850);
      check();
    };
    check();
    if(at==='before')await deliver();
    await journal.record('brief',{invitation:true});
    await journal.record('dance',{firstDance:'rain'});
    await journal.record('teach');
    if(at==='during')await deliver();
    await journal.record('sample');
    await journal.record('cleared');
    if(at==='after')await deliver();
    assert.equal(journal.col,2050);
    check();
  });
}
