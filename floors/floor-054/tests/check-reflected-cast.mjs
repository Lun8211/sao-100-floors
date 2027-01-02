// MIT · ai_assisted: true · human_reviewed: true
import {register} from 'node:module';
import assert from 'node:assert/strict';
const three = new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const {createActor}=await import('../../../docs/demos/floor-054/actors.js');
const {reflectedCast}=await import('../../../docs/demos/floor-054/reflected-cast.js');
const scene=new T.Scene(),group=new T.Group(),mirror=new T.Scene();
const hero=createActor('hero'),recruit=createActor('zhou',{trainee:true});
scene.add(hero.root,group);
const visitors=Array.from({length:8},(_,i)=>createActor(i%2?'baicen':'hemo',{height:.9}));
const windowHost=createActor('shuo',{height:.938});
windowHost.root.name='f054-south-window';
const cast=[hero,...visitors,windowHost,...['shuo','hemo','baicen','partner','zhou'].map(k=>createActor(k)),recruit];
for(const [i,a] of cast.entries()){
  if(i)group.add(a.root);
  a.root.position.set(i-3,.2,-i);
}
const bodies=cast.map(a=>a.root.children.find(o=>o.isSkinnedMesh));
const reflected=reflectedCast(scene,group),{mesh}=reflected;
mirror.add(mesh);
const {geometry:g,skeleton}=mesh;
assert.ok(mesh.isSkinnedMesh&&mesh.material.isMeshBasicMaterial&&mesh.material.vertexColors);
assert.equal(mesh.frustumCulled,false);
assert.ok(g.index.count/3<22000);
assert.ok(g.attributes.position.count<65536);
const palette=bodies.flatMap(b=>b.skeleton.bones),inverses=bodies.flatMap(b=>b.skeleton.boneInverses);
assert.equal(skeleton.bones.length,palette.length);
palette.forEach((b,i)=>{
  assert.equal(skeleton.bones[i],b);
  assert.equal(skeleton.boneInverses[i],inverses[i]);
});
const visibleCount=()=>g.drawRange.count/3;
const full=visibleCount();
const {skinIndex,position,color}=g.attributes;
const faces=new Set(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
for(let i=0;i<g.index.count;i+=3){
  const [u,v,w]=g.index.array.slice(i,i+3).sort();
  a.fromBufferAttribute(position,u);
  b.fromBufferAttribute(position,v).sub(a);
  c.fromBufferAttribute(position,w).sub(a);
  assert.ok(b.cross(c).lengthSq()>0);
  faces.add([u,v,w].join(','));
}
assert.equal(faces.size,full);
const bones=new Set();
for(const i of g.index.array){
  assert.ok(i<position.count);
  bones.add(palette[skinIndex.getX(i)]);
}
for(const b of bodies)assert.ok(bones.has(b.skeleton.getBoneByName('Head')));
const checkVertex=(body,name)=>{
  const bone=body.skeleton.getBoneByName(name);
  const i=g.index.array.find(k=>palette[skinIndex.getX(k)]===bone);
  assert.ok(i!==undefined,name);
  const at=new T.Vector3().fromBufferAttribute(position,i);
  const sample=new T.Vector3().fromBufferAttribute(color,i);
  const {position:p,color:c}=body.geometry.attributes;
  const v=new T.Vector3();
  for(let k=0;k<p.count;k++){
    if(!v.fromBufferAttribute(p,k).equals(at)||!v.fromBufferAttribute(c,k).equals(sample))continue;
    const world=body.getVertexPosition(k,v).applyMatrix4(body.matrixWorld);
    if(mesh.getVertexPosition(i,at.clone()).distanceTo(world)<1e-6)return world.clone();
  }
  assert.fail('Skin mismatch '+name);
};
function frame(night){
  scene.updateMatrixWorld(true);
  reflected.update(night);
  mirror.updateMatrixWorld(true);
  skeleton.update();
}
frame(0);
const ankle=checkVertex(bodies[0],'RightFoot'),day=mesh.material.color.clone();
const before=color.array.slice(),version=g.index.version;
hero.root.rotation.y=Math.PI;
hero.update(.53,.2,{attack:.52});
hero.equip({crown:'dusk'});
frame(1);
assert.ok(checkVertex(bodies[0],'RightFoot').distanceTo(ankle)>.08);
for(const b of bodies)checkVertex(b,'Head');
checkVertex(bodies[0],'RightHand');
assert.notDeepEqual(color.array,before);
assert.ok(day.r>mesh.material.color.r);
assert.equal(version,g.index.version);
hero.root.visible=false;
recruit.root.visible=false;
frame(0);
const hidden=visibleCount();
assert.ok(hidden>0&&hidden<full);
for(const i of g.index.array.subarray(0,g.drawRange.count)){
  const bone=palette[skinIndex.getX(i)];
  assert.ok(!bodies[0].skeleton.bones.includes(bone)&&!bodies.at(-1).skeleton.bones.includes(bone));
}
hero.root.visible=recruit.root.visible=true;
frame(0);
assert.equal(visibleCount(),full);
let sourceDisposals=0;
for(const b of bodies){
  b.geometry.addEventListener('dispose',()=>sourceDisposals++);
  b.material.addEventListener('dispose',()=>sourceDisposals++);
  b.skeleton.computeBoneTexture();
}
reflected.dispose();
assert.equal(sourceDisposals,0);
assert.ok(bodies.every(b=>b.skeleton.boneTexture));
assert.equal(mirror.children.length,0);

// A stitched jacket can store Hips, Spine, Chest in that order even
// when only Chest moves the vertex. These points share a spatial cell
// but must stay separate because their dominant joints differ.
{
  const rig=bodies.at(-1).skeleton;
  const slots=['Hips','Spine','Chest','RightHand'].map(name=>rig.bones.indexOf(rig.getBoneByName(name)));
  assert.ok(slots.every(i=>i>=0));
  const cloth=new T.BufferGeometry();
  cloth.setAttribute('position',new T.Float32BufferAttribute([.01,.01,0, .06,.01,0, .01,.06,0],3));
  cloth.setAttribute('tone',new T.Float32BufferAttribute([1,0,0, 0,1,0, 0,0,1],3));
  cloth.setAttribute('skinIndex',new T.Uint16BufferAttribute([...slots,...slots,...slots],4));
  cloth.setAttribute('skinWeight',new T.Float32BufferAttribute([0,0,1,0, 1,0,0,0, .1,.2,.25,.45],4));
  cloth.setIndex([0,1,2]);
  const patch=new T.SkinnedMesh(cloth,bodies.at(-1).material);
  patch.bind(rig,new T.Matrix4());
  recruit.root.add(patch);
  const test=reflectedCast(scene,group),copy=test.mesh;
  recruit.update(.42,.15,{attack:.55});
  scene.updateMatrixWorld(true);
  const {index,drawRange}=copy.geometry;
  assert.equal(drawRange.count,full*3+3,'distinct dominant joints must not collapse');
  for(let i=0;i<3;i++){
    const source=patch.getVertexPosition(i,new T.Vector3()).applyMatrix4(patch.matrixWorld);
    const result=copy.getVertexPosition(index.getX(drawRange.count-3+i),new T.Vector3());
    assert.ok(result.distanceTo(source)<1e-6,'stitched skin mismatch at vertex '+i);
  }
  test.dispose();
  patch.removeFromParent();
  cloth.dispose();
}
console.log('OK stitched mirror: dominant joint and all four skin weights');
console.log({actors:cast.length,bones:palette.length,originalTriangles:bodies.reduce((n,b)=>n+b.geometry.index.count/3,0),full,hidden});
console.log('OK turn, attack, colour, palette, visibility, source ownership');
for(const actor of cast)actor.dispose();
