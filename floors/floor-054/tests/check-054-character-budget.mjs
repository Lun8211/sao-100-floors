// MIT · ai_assisted: true · human_reviewed: true
// node check-054-character-budget.mjs [GAME_ROOT]
// Measure the visible geometry built by the real controllers. Only painting
// and image loading are stubbed. Scene-wide render passes have a separate test.
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';

const root=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../../',import.meta.url);
const demo=new URL('docs/demos/floor-054/',root);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const ink=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
const T=await import('three');
const {createActor}=await import(new URL('actors.js',demo));
const {createDance}=await import(new URL('ball-dance.js',demo));
const {prepareZhou,selectZhou}=await import(new URL('zhou.js',demo));
const {selectRain}=await import(new URL('rain.js',demo));

// Count once per visible mesh, including both the sword and shield, the
// retained formal dress, and even the three contact-shadow planes on stage.
// Hidden fallback bodies do not draw. A tiny bone scale still submits indices.
function triangles(parent,who,styled,formal){
  let total=0,skin=false,bodies=0;
  parent.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.material.visible===false)return;
    const g=mesh.geometry,n=g.index?.count??g.attributes.position.count;
    assert.ok(n>0&&n%3===0,who+' triangle list');
    total+=n/3*(mesh.isInstancedMesh?mesh.count:1);
    if(mesh.isSkinnedMesh)bodies++;
    if(mesh.name===who+'_Skin')skin=true;
  });
  assert.equal(skin,styled,who+' skin selection');
  assert.ok(bodies>=(styled&&formal?2:1),who+' missing body or dress');
  return total;
}

test('舟與小雨含裝備、合照、舞衣及回退造型每人不超過 30,000 三角面',async t=>{
  t.mock.method(globalThis,'fetch',async()=>({ok:true,blob:async()=>new Blob()}));
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture({width:1536,height:1024}));
  await prepareZhou();
  const cast={Zhou:createActor('zhou'),Rain:createActor('partner')};
  const scene=new T.Scene(),dance=createDance(scene);
  const stage={};
  t.after(()=>{
    dance.dispose();
    for(const actor of Object.values(cast))actor.dispose();
  });
  const peaks=new Map();
  let samples=0,over=0;
  function check(parent,who,mode,formal=false,styled=true){
    const count=triangles(parent,who,styled,formal);
    const group=who+(formal?' dance':' street')+(styled?'':' fallback');
    const last=peaks.get(group);
    if(!last||count>last.count)peaks.set(group,{mode,count});
    samples++;
    if(count>30000)over++;
  }
  for(const [who,actor] of Object.entries(cast)){
    stage[who]=scene.getObjectByName(who+'_Skin').parent;
    const poses={drawn:{},sheathed:{sheathed:true},run:{speed:1},attack:{attack:.43},
      guard:{guard:true},hurt:{hit:.5},pack:{pack:1}};
    for(const [mode,state] of Object.entries(poses)){
      actor.update(.6,1/60,state);
      assert.equal(actor.blade.visible,!state.sheathed,who+' '+mode);
      if(who==='Zhou')assert.ok(actor.root.getObjectByName('Zhou_Shield').visible);
      check(actor.root,who,mode);
    }
    for(const id of ['wave','heart','salute','cheer']){
      actor.pose({id},{since:1,time:2,slot:'right'});
      assert.ok(!actor.blade.visible);
      check(actor.root,who,id);
    }
  }
  for(const mode of ['boat','rain'])for(const time of [.5,1,1.6,5]){
    dance.update(time,mode,time);
    for(const [who,parent] of Object.entries(stage))check(parent,who,mode+' '+time,true);
  }
  selectZhou('original');
  selectRain('original');
  for(const [who,actor] of Object.entries(cast)){
    actor.update(.6,1/60,{});
    check(actor.root,who,'drawn',false,false);
    check(stage[who],who,'gown',true,false);
  }
  const totals=[...peaks].map(([key,{count}])=>key+' '+count).join(', ');
  t.diagnostic(samples+' samples, '+over+' over budget. Peak triangles: '+totals);
  assert.equal(over,0,totals);
});
