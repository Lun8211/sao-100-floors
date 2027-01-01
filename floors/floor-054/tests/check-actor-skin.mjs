// MIT · ai_assisted: true · human_reviewed: true
// The stitched knight and travel styles: draw batches, the eyes of the native
// rig reaching the new faces, and the shield slot. The canvas is a stand-in;
// pixels are checked by check-054-budget.py and the GPU captures.
import {register} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx)}
`));
const ink=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
globalThis.fetch=async()=>({ok:true,blob:async()=>({})});
URL.createObjectURL=()=>'blob:f054';URL.revokeObjectURL=()=>{};
const T=await import('three');
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture({width:1536,height:1024});
const demo='../../../docs/demos/floor-054/';
const {prepareZhou}=await import(demo+'zhou.js');
const {createActor}=await import(demo+'actors.js');
const {gazeReach}=await import(demo+'actor-skin.js');
const {shieldCentre}=await import(demo+'knight-hands.js');
await prepareZhou();
const stitched=a=>a.root.children.filter(o=>o.isSkinnedMesh&&/^(Zhou|Rain)_/.test(o.name));
const bone=(a,name)=>a.root.getObjectByName(name);

test('每人一個主體批次，舟的盾另一個；貼圖座標都落在圖集內',()=>{
  const zhou=createActor('zhou'),rain=createActor('partner');
  assert.equal(zhou.root.userData.zhou,'knight');
  assert.equal(rain.root.userData.rain,'laurel');
  assert.deepEqual(stitched(zhou).map(m=>m.name).sort(),['Zhou_Shield','Zhou_Skin']);
  assert.deepEqual(stitched(rain).map(m=>m.name),['Rain_Skin']);
  for(const m of [...stitched(zhou),...stitched(rain)]){
    assert.ok(m.visible&&m.castShadow);
    const uv=m.geometry.attributes.uv;
    assert.equal(uv.count,m.geometry.attributes.position.count);
    for(let i=0;i<uv.count;i++)assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1,m.name+' uv '+i);
  }
  // Both actors of a kind share one atlas, so a second actor adds no texture.
  assert.equal(stitched(zhou)[0].material.map,stitched(zhou)[1].material.map);
  assert.equal(stitched(createActor('zhou'))[0].material.map,stitched(zhou)[0].material.map);
  // The native body is kept for the original style and hidden meanwhile. Only the sword stays.
  for(const a of [zhou,rain])
    assert.deepEqual(a.root.children.filter(o=>o.isSkinnedMesh&&o.visible&&!/^(Zhou|Rain)_/.test(o.name)),[a.blade]);
});

for(const kind of ['zhou','partner'])test(kind+'：原骨架的視線與單眼眨眼會傳到新臉',()=>{
  const actor=createActor(kind),[skin]=stitched(actor);
  const d=skin.morphTargetDictionary,w=skin.morphTargetInfluences,morph=skin.geometry.morphAttributes.position;
  assert.deepEqual(Object.keys(d),['Blink','Smile','Wink','Gaze','Speech','Hurt']);
  const x=skin.geometry.attributes.position;
  let winks=0,looks=0;
  for(let i=0;i<x.count;i++){
    const blink=new T.Vector3().fromBufferAttribute(morph[d.Blink],i),wink=new T.Vector3().fromBufferAttribute(morph[d.Wink],i);
    if(x.getX(i)<0)assert.ok(wink.equals(blink));else assert.equal(wink.lengthSq(),0);
    if(wink.lengthSq()>0)winks++;
    const slide=morph[d.Gaze].getX(i);
    if(slide){looks++;assert.ok(slide>0&&slide<=gazeReach+1e-9)}
  }
  assert.ok(winks>20&&looks>40,`right-lid vertices ${winks}, sliding iris vertices ${looks}`);
  // Left and right irises both slide: some gaze vertices on each side.
  const side=[0,0];
  for(let i=0;i<x.count;i++)if(morph[d.Gaze].getX(i))side[x.getX(i)<0?0:1]++;
  assert.ok(side[0]>20&&side[1]>20);
  for(const look of [-1,0,.5,1]){
    for(const name of ['PupilL','PupilR'])bone(actor,name).position.x=gazeReach*look;
    actor.face({});
    assert.ok(Math.abs(w[d.Gaze]-look)<1e-9,'gaze '+look);
    assert.equal(w[d.Wink],0);
  }
  actor.face({blink:1,smile:1});
  assert.ok(w[d.Wink]>.99&&w[d.Blink]<.01&&w[d.Smile]>.99,'portrait wink closes one eye only');
  actor.face({blink:1});
  assert.ok(w[d.Blink]>.99&&w[d.Wink]<.01,'a plain blink closes both');
  // In play the gaze follows the attention system through update().
  actor.update(0,1/60,{sheathed:true});
  assert.ok(Math.abs(w[d.Gaze]-bone(actor,'PupilL').position.x/gazeReach)<1e-9);
});

for(const kind of ['zhou','partner'])test(kind+'：對話開合嘴唇，受擊嘴角下垂，笑時只衰減一次眨眼',()=>{
  const actor=createActor(kind),[skin]=stitched(actor);
  const d=skin.morphTargetDictionary,w=skin.morphTargetInfluences;
  const p=skin.geometry.attributes.position,shapes=skin.geometry.morphAttributes.position;
  // Evaluate the visible mesh before skeletal motion. Head turns must not
  // count as speech or hurt. Find the lip centre, a corner and an eyelid.
  const dy=i=>T.Mesh.prototype.getVertexPosition.call(skin,i,new T.Vector3()).y-p.getY(i);
  let centre=-1,corner=-1,lid=-1;
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    if(y>1.49&&y<1.52&&shapes[d.Smile].getY(i)>.003){
      if(x<.004)centre=i;
      if(x>.016)corner=i;
    }
    if(y>1.54&&Math.abs(shapes[d.Blink].getY(i))>.004)lid=i;
  }
  assert.ok(centre>=0&&corner>=0&&lid>=0,'expected animated mouth and eyelid vertices');
  actor.face({smile:.5,blink:1},false);
  assert.equal(w[d.Blink],.5);
  assert.equal(w[d.Wink],0);
  actor.face({hurt:1,blink:1});
  assert.equal(w[d.Blink],0);
  assert.ok(dy(corner)<-.001&&Math.abs(dy(lid))>.002,'hurt lowers corners and squints');
  actor.face({});
  assert.equal(dy(corner),0);
  const samples=[];
  for(let i=0;i<=48;i++){
    actor.update(i/60,1/60,{talk:true,sheathed:true});
    if(w[d.Smile]===1)samples.push(dy(centre));
  }
  assert.ok(Math.max(...samples)-Math.min(...samples)>.001,'speech moves lips during a held smile');
  actor.update(.85,1/60,{hit:1});
  actor.update(.95,1/60,{hit:1});
  assert.equal(w[d.Hurt],1);
  assert.ok(dy(corner)<-.001);
  actor.dispose();
});

test('盾的共用插槽不動，新盾掛在握把上的子節點',()=>{
  const zhou=createActor('zhou'),hand=bone(zhou,'LeftHand'),slot=bone(zhou,'Shield'),mount=bone(zhou,'ShieldMount');
  assert.equal(mount.parent,slot);
  assert.ok(!bone(zhou,'Ponytail')&&bone(zhou,'KnightTail'),'Ponytail stays the mark of Rain');
  const p=new T.Vector3();
  for(const state of [{sheathed:true},{sheathed:true,pack:1},{sheathed:false,guard:true},{sheathed:false}]){
    for(let f=0;f<40;f++)zhou.update(f/60,1/60,state);
    zhou.root.updateMatrixWorld(true);
    assert.deepEqual(slot.position.toArray().map(v=>+v.toFixed(4)),[.075,-.03,.14]);
    assert.equal(slot.scale.x,1);
    // Whatever the slot's heading, the mount pivots on the grip bar in the fist.
    hand.worldToLocal(mount.getWorldPosition(p));
    assert.ok(p.distanceTo(new T.Vector3(...shieldCentre))<1e-6,JSON.stringify(state)+' '+p.toArray());
  }
  // The guest trainee keeps the legacy shield and has no mount.
  assert.ok(!bone(createActor('zhou',{trainee:true,palette:['#364e77','#172345','#d5bf76','#6c472c']}),'ShieldMount'));
});

test('小雨握劍只改手套那一段頂點',()=>{
  const rain=createActor('partner'),[skin]=stitched(rain),pos=skin.geometry.attributes.position;
  rain.fingers({weapon:false});
  const rest=pos.array.slice();
  rain.fingers({weapon:true});
  let first=-1,last=-1;
  for(let i=0;i<pos.count;i++)if([0,1,2].some(k=>pos.array[i*3+k]!==rest[i*3+k])){if(first<0)first=i;last=i}
  assert.ok(first>0&&last-first<627,`changed ${first}–${last} of ${pos.count}`);
  // Right glove only: every moved vertex is on the sword side.
  for(let i=first;i<=last;i++)if(pos.array[i*3]!==rest[i*3])assert.ok(rest[i*3]<0);
  rain.fingers({weapon:false});
  assert.deepEqual(pos.array,rest);
});

test('舞廳離場時釋放兩位主舞的圖集，舊的繪圖環境才收得掉',async()=>{
  const {createDance}=await import(demo+'ball-dance.js');
  const scene=new T.Scene(),dance=createDance(scene),maps=new Set();
  scene.traverse(o=>{if(o.isSkinnedMesh&&/^(Zhou|Rain)_/.test(o.name))maps.add(o.material.map)});
  assert.equal(maps.size,2,'one atlas for Rain and one for the boat');
  let freed=0;
  for(const m of maps)m.addEventListener('dispose',()=>freed++);
  dance.dispose();
  assert.ok(freed>=2);
  // Street actors share the long-lived renderer and keep theirs.
  const zhou=createActor('zhou'),[skin]=stitched(zhou);
  let kept=true;skin.material.map.addEventListener('dispose',()=>kept=false);
  zhou.dispose();assert.ok(kept);
});

test('舟拔劍後掌心握住劍柄，防禦與揮劍都不脫手，收劍恢復插槽',()=>{
  const a=createActor('zhou'),hand=bone(a,'RightHand'),hilt=bone(a,'socket_weapon_r');
  const axis=new T.Vector3(),palm=new T.Vector3();
  for(const state of [{guard:true},{attack:.15},{attack:.5},{attack:.75},{attack:.5,heavy:true},{speed:2},{}]){
    for(let i=0;i<12;i++)a.update(i/60,1/60,{sheathed:false,...state});
    a.root.updateMatrixWorld(true);
    assert.ok(a.blade.visible);
    hand.worldToLocal(hilt.getWorldPosition(palm));
    assert.ok(palm.distanceTo(new T.Vector3(.019,-.080,0))<1e-6,JSON.stringify(state));
    axis.set(0,0,1).applyQuaternion(hilt.quaternion);
    assert.ok(axis.z>.99999,'hilt axis matches the closed fingers');
  }
  for(let i=0;i<40;i++)a.update(i/60,1/60,{sheathed:true});
  assert.ok(!a.blade.visible);
  assert.deepEqual(hilt.position.toArray(),[-.003,-.061,.026]);
  a.dispose();
});

test('舞會合照退場只釋放替身的貼圖，街上圖集可繼續共用',async()=>{
  const {standIn}=await import(demo+'photo.js');
  const scene=new T.Scene();
  for(const kind of ['partner','zhou']){
    const live=createActor(kind),shared=stitched(live)[0].material.map;
    let streetFreed=0;
    shared.addEventListener('dispose',()=>streetFreed++);
    for(const ball of [true,true,false]){
      const double=standIn(scene,kind,{},null,ball);
      const maps=stitched({root:double.object}).map(m=>m.material.map);
      assert.equal(maps.length,kind==='zhou'?2:1);
      assert.equal(new Set(maps).size,1,'shield and body share one texture');
      const [map]=maps;
      if(ball)assert.notEqual(map,shared,'ballroom renderer must not retain the street texture');
      else assert.equal(map,shared);
      assert.equal(map.image,shared.image,'reuse the painted canvas');
      let freed=0;
      map.addEventListener('dispose',()=>freed++);
      // Group photo calls leave on exit. The floor also calls release on cleanup.
      double.leave();double.release();
      assert.equal(freed,ball?1:0);
      assert.equal(scene.children.length,0);
    }
    const visit=new Map();
    let released=0;
    for(let i=0;i<2;i++){
      const double=standIn(scene,kind,{},null,true,null,null,visit);
      const local=stitched({root:double.object})[0].material.map;
      assert.equal(visit.size,1);
      assert.equal(local,visit.get(shared));
      if(!i)local.addEventListener('dispose',()=>released++);
      double.leave();double.release();
      assert.equal(released,0,'leave the cached copy alive until the last draw');
    }
    for(const map of visit.values())map.dispose();
    assert.equal(released,1);
    live.dispose();
    assert.equal(streetFreed,0);
  }
});
