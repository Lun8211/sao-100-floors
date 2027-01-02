// MIT · ai_assisted: true · human_reviewed: true
// node check-054-swordsman.mjs [GAME_ROOT]
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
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
// Use the actual controllers, GLTFLoader and Meshopt. Only canvas painting
// and browser image decoding are replaced. No renderer or network is required.
const ink=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
globalThis.self=globalThis;
globalThis.Image=class{height=1;set src(url){queueMicrotask(()=>this.onload())}};
const T=await import('three');
const {createActor}=await import(new URL('actors.js',demo));
const {marksOf}=await import(new URL('photo.js',demo));
const {createDance}=await import(new URL('ball-dance.js',demo));
const {reflectedCast}=await import(new URL('reflected-cast.js',demo));
const {prepareSwordsman,swordsmanSource}=await import(new URL('swordsman.js',demo));

function budget(root){
  let triangles=0;
  root.traverseVisible(o=>{
    if(!o.isMesh||!o.material.visible)return;
    const g=o.geometry,n=g.index?.count??g.attributes.position.count;
    assert.ok(n>0&&n%3===0,root.name+' invalid triangle list');
    triangles+=n/3*(o.isInstancedMesh?o.count:1);
  });
  assert.ok(triangles>0&&triangles<=30000,root.name+' '+triangles);
  return triangles;
}

// Allocate the same bone textures as the renderer, including hidden equipment.
// The street atlas belongs to the page. The ballroom owns its cloned texture.
function watch(root,...extra){
  const resources=new Set(extra),rigs=new Set();
  root.traverse(o=>{
    if(o.isMesh){resources.add(o.geometry);resources.add(o.material)}
    if(o.isSkinnedMesh)rigs.add(o.skeleton);
  });
  for(const rig of rigs)resources.add(rig.computeBoneTexture().boneTexture);
  for(const resource of resources)resource.addEventListener('dispose',()=>resources.delete(resource));
  return ()=>{
    assert.equal(root.parent,null,root.name+' still attached');
    assert.equal(resources.size,0,root.name+' leaked '+[...resources].map(r=>r.type));
  };
}

function fallback(){
  assert.equal(swordsmanSource(),null);
  const a=createActor('hero');
  a.update(.2,1/60,{sheathed:true});
  assert.ok(!a.root.getObjectByName('SwordsmanV4'));
  assert.ok(a.root.children.some(o=>o.isSkinnedMesh&&o.visible&&o!==a.blade));
  budget(a.root);
  a.dispose();
}

function strike(a){
  const tips=[];
  for(const attack of [.19,.32,.42,.53,.77]){
    a.update(.5,1/60,{attack});
    a.root.updateMatrixWorld(true);
    const tip=a.tip.getWorldPosition(new T.Vector3()),p=new T.Vector3();
    let gap=Infinity;
    for(let i=0;i<a.blade.geometry.attributes.position.count;i++){
      a.blade.getVertexPosition(i,p).applyMatrix4(a.blade.matrixWorld);
      gap=Math.min(gap,p.distanceTo(tip));
    }
    assert.ok(gap<.001,'trail outside blade at '+attack);
    tips.push(tip);
  }
  assert.ok(tips[0].x<0&&tips[2].z>1&&tips[3].x>0,'missing slash across the reticle');
}

test('054 主角載入、回退、裝備、倒影、合照與舞會',async t=>{
  const path=new URL('models/swordsman-v4.glb',demo);
  const bytes=await readFile(path);
  const asset=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  assert.ok(asset.extensionsRequired.includes('EXT_meshopt_compression'));
  t.mock.method(T.TextureLoader.prototype,'load',(url,done)=>done(new T.Texture({width:1024,height:1024})));
  let offline=true;
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.href,path.href);
    return offline?new Response(null,{status:503}):new Response(bytes);
  });
  fallback();
  const warning=t.mock.method(console,'warn',()=>{});
  await prepareSwordsman();
  fallback();
  assert.match(warning.mock.calls[0].arguments.join(' '),/503/);
  warning.mock.restore();
  offline=false;
  await prepareSwordsman();
  const source=swordsmanSource();
  assert.ok(source?.clips.Run&&source.clips.Idle);
  const scene=new T.Scene(),a=createActor('hero'),photo=createActor('hero');
  scene.add(a.root);
  const skin=a.root.getObjectByName('SwordsmanV4'),copy=photo.root.getObjectByName('SwordsmanV4');
  const back=a.root.getObjectByName('SwordsmanV4_Back'),ring=a.root.getObjectByName('V4_Laurel');
  assert.equal(skin.geometry.index.count,29021*3);
  assert.equal(skin.skeleton.bones.length,46);
  assert.ok(skin.visible&&copy.visible);
  for(const key of ['geometry','skeleton','material','morphTargetInfluences'])assert.notEqual(skin[key],copy[key]);
  assert.equal(skin.material.map,copy.material.map);
  const leg=o=>o.skeleton.getBoneByName('ThighR').quaternion;
  const before=leg(skin).clone(),still=leg(copy).clone();
  for(let i=0;i<8;i++)a.update(i/60,1/60,{sheathed:true,speed:1});
  assert.ok(leg(skin).angleTo(before)>.05,'run clip did not move the leg');
  assert.ok(leg(copy).equals(still),'street animation moved the photo double');
  const atlas=t.mock.method(skin.material.map,'dispose');
  const released=watch(a.root),photoReleased=watch(photo.root);
  const mirror=reflectedCast(scene,new T.Group()),mirrorReleased=watch(mirror.mesh);
  const reflected=mirror.mesh.geometry,colors=reflected.attributes.color.array.slice();
  assert.ok(mirror.mesh.visible&&reflected.drawRange.count>0,'missing V4 reflection');
  assert.equal(mirror.mesh.skeleton.getBoneByName('Head'),skin.skeleton.getBoneByName('Head'));
  const mounted=reflected.drawRange.count;
  back.visible=false;mirror.update();
  assert.ok(reflected.drawRange.count>0&&reflected.drawRange.count<mounted,'back sword missing from reflection');
  back.visible=true;
  a.root.visible=false;mirror.update();
  assert.ok(!mirror.mesh.visible&&reflected.drawRange.count===0);
  a.root.visible=true;
  a.equip({cuffs:true});mirror.update();
  assert.ok(mirror.mesh.visible);
  assert.notDeepEqual(reflected.attributes.color.array,colors);
  const paint=o=>o.geometry.attributes.color.array;
  assert.notDeepEqual(paint(skin),paint(copy));
  assert.deepEqual(paint(copy),paint(source.body));
  a.equip({cuffs:false});
  assert.deepEqual(paint(skin),paint(copy));

  let dawn,peak=0;
  for(const crown of ['dawn','dusk',''])for(const cuffs of [true,false]){
    a.equip({crown,cuffs});
    assert.equal(ring.visible,!!crown);
    if(crown==='dawn')dawn=paint(ring).slice();
    if(crown==='dusk')assert.notDeepEqual(paint(ring),dawn);
    for(const state of [{sheathed:true},{speed:1,sheathed:true},{guard:true},{attack:.42},{hit:.8}]){
      a.update(.8,1/60,state);
      assert.equal(back.visible,!!state.sheathed);
      assert.equal(a.blade.visible,!back.visible);
      peak=Math.max(peak,budget(a.root));
    }
  }
  assert.equal(back.geometry.index.count,936*3);
  strike(a);
  for(const id of ['wave','heart','salute','cheer']){
    photo.pose({id},{since:1,time:2,slot:'center'});
    assert.ok(!photo.blade.visible&&photo.root.getObjectByName('SwordsmanV4_Back').visible);
    const marks=marksOf(photo.root);
    for(const [i,name] of ['HandR','HandL','ForearmR','ForearmL'].entries()){
      const joint=copy.skeleton.getBoneByName(name).getWorldPosition(new T.Vector3());
      assert.ok(marks[1+i].at.distanceTo(joint)<1e-6,id+' framing '+name);
    }
    peak=Math.max(peak,budget(photo.root));
  }
  assert.ok(a.blade.visible&&!back.visible);
  photo.dispose();photoReleased();

  const hall=new T.Scene(),dance=createDance(hall),guest=hall.getObjectByName('ball-guest');
  const head=guest.getObjectByName('SwordsmanV4_BallHead');
  assert.ok(head?.visible&&head.isSkinnedMesh);
  assert.equal(head.skeleton,guest.children.find(m=>m.isSkinnedMesh&&m!==head).skeleton);
  const links=new Set(Array.from(head.geometry.index.array,i=>
    head.skeleton.bones[head.geometry.attributes.skinIndex.getX(i)].name));
  assert.deepEqual(links,new Set(['Head','Eyes','Mouth']));
  assert.notEqual(head.material.map,skin.material.map);
  const hallReleased=watch(guest,head.material.map);
  let formal=0;
  for(const mode of ['rain','boat'])for(const time of [.5,1.48,3.5]){
    dance.update(time,mode,time);
    formal=Math.max(formal,budget(guest));
  }
  dance.dispose();hallReleased();
  mirror.dispose();mirrorReleased();
  a.dispose();released();
  assert.equal(atlas.mock.callCount(),0,'disposed shared street atlas');
  t.diagnostic('Peak triangles: street/photo '+peak+', ballroom '+formal);
});
