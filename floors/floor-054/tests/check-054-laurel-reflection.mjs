// MIT · ai_assisted: true · human_reviewed: true
// node --test floors/floor-054/tests/check-054-laurel-reflection.mjs
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const ink=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
globalThis.self=globalThis;
globalThis.Image=class{height=1;set src(url){queueMicrotask(()=>this.onload())}};
const T=await import('three');
const {createActor}=await import(new URL('actors.js',demo));
const {reflectedCast}=await import(new URL('reflected-cast.js',demo));
const {prepareSwordsman}=await import(new URL('swordsman.js',demo));

// Compare visible triangles in world space, including vertex colours. The
// batch may reorder or share vertices. Ignore unused buffer capacity.
function triangles(mesh){
  const {index,attributes,drawRange}=mesh.geometry,p=new T.Vector3(),c=new T.Color();
  const n=Math.min(index?.count??attributes.position.count,drawRange.start+drawRange.count);
  const result=[];
  for(let i=drawRange.start;i<n;i+=3){
    const face=[];
    for(let k=i;k<i+3;k++){
      const j=index?index.getX(k):k;
      mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(attributes.color,j).multiply(mesh.material.color);
      // Compare displayed hues independently of uniform reflection dimming.
      c.multiplyScalar(1/Math.max(c.r,c.g,c.b,1e-8));
      face.push([...p.toArray(),...c.toArray()].map(x=>Math.round(x*1e4)).join(','));
    }
    result.push(face.sort().join('|'));
  }
  return result.sort();
}

test('054 花冠倒影隨頭部與晨暮換色，背劍不受初始裝備順序影響',async t=>{
  const file=new URL('models/swordsman-v4.glb',demo),bytes=await readFile(file);
  t.mock.method(T.TextureLoader.prototype,'load',(url,done)=>done(new T.Texture({width:1024,height:1024})));
  t.mock.method(globalThis,'fetch',async url=>{assert.equal(url.href,file.href);return new Response(bytes)});
  await prepareSwordsman();
  const a=createActor('hero'),scene=new T.Scene(),group=new T.Group();
  scene.add(a.root);
  const ring=a.root.getObjectByName('V4_Laurel');
  assert.ok(ring,'V4 crown missing');
  const sourceDisposals=[];
  for(const item of [ring.geometry,ring.material])item.addEventListener('dispose',()=>sourceDisposals.push(item));
  a.update(.3,1/60,{sheathed:true});
  a.root.position.set(3,.1,-2);
  a.root.rotation.y=.44;
  const reference=new Map();
  for(const start of ['','dusk']){
    a.equip({crown:start});
    scene.updateMatrixWorld(true);
    const cast=reflectedCast(scene,group),mesh=cast.mesh,{index,attributes:{color}}=mesh.geometry;
    assert.ok(mesh.isSkinnedMesh&&!mesh.children.length);
    const resources=[mesh.geometry,mesh.material,mesh.skeleton.computeBoneTexture().boneTexture];
    const released=[];
    for(const item of resources)item.addEventListener('dispose',()=>released.push(item));
    for(const crown of [start,'dawn','dusk','','dawn','']){
      a.equip({crown});
      for(const sheathed of [true,false]){
        a.update(.3,1/60,{sheathed});
        ring.parent.rotation.set(.28,-.4,.2);
        scene.updateMatrixWorld(true);
        cast.update();
        const faces=triangles(mesh),state=crown+'/'+sheathed;
        if(crown){
          const seen=new Set(faces);
          assert.ok(triangles(ring).every(f=>seen.has(f)),state+' missing transformed or coloured petals');
        }
        if(reference.has(state)){
          const expected=reference.get(state);
          assert.equal(faces.length,expected.length,state+' triangle count changed after re-equipping');
          assert.ok(faces.every((f,i)=>f===expected[i]),state+' changed after re-equipping');
        }else reference.set(state,faces);
        const versions=[index.version,color.version];
        cast.update();
        assert.equal(mesh.geometry.index,index);
        assert.equal(mesh.geometry.attributes.color,color);
        assert.deepEqual([index.version,color.version],versions,'idle frame uploaded buffers');
      }
    }
    a.equip({crown:'dawn'});cast.update();
    const indexVersion=index.version,paintVersion=color.version;
    a.equip({crown:'dusk'});cast.update();
    assert.equal(index.version,indexVersion,'colour change uploaded topology');
    assert.ok(color.version>paintVersion,'new flower colour was not uploaded');
    a.root.visible=false;cast.update();
    assert.equal(mesh.geometry.drawRange.count,0,'hidden actor left a floating wreath');
    a.root.visible=true;
    assert.equal(released.length,0,'equipment change disposed a live reflection resource');
    cast.dispose();
    assert.equal(released.length,resources.length);
    assert.ok(resources.every(item=>released.includes(item)),'leaked reflection resource');
    assert.equal(sourceDisposals.length,0,'reflection disposed the live crown');
  }
  assert.ok(reference.get('/true').length>reference.get('/false').length);
  assert.equal(reference.get('dawn/false').length-reference.get('/false').length,triangles(ring).length);
  assert.ok(reference.get('dawn/false').some((f,i)=>f!==reference.get('dusk/false')[i]));
  a.dispose();
  assert.equal(sourceDisposals.length,2);
});
