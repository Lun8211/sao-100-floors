// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const lib = new URL('../floor-041/three.module.min.js',import.meta.url).href;
registerHooks({resolve: (s,ctx,next) => next(s === 'three' ? lib : s,ctx)});
const T = await import(lib);
const { KIT_INDEX: L } = await import('./disc/kit-layers.js');
const { KitBatch, KitLibrary } = await import('./disc/kit-batch.js');
const pack = {
  geometry: new T.BufferGeometry(),
  models: new Map([['arch',{wall:{
    sc:1, off:[0,0,0], c:[0,0,0], r:1,
    lods:[{start:0,count:480},{start:1920,count:120},{start:2400,count:30}]
  }}]])
};
const items = [-4,-9,-20,-60,-105].map((z,i) => ({
  m:new T.Matrix4().makeTranslation(i%2,0,z), n:'arch', cls:'wall'
}));
function inspect(batch) {
  return Object.values(batch.lists).map(({n,starts,counts,ids}) => [
    n, starts.slice(0,n), counts.slice(0,n), ids.image.data.slice(0,n)
  ]);
}

test('static main and shadow lists match full rebuilds after camera and quality changes', () => {
  const camera = new T.PerspectiveCamera(56,1.5,.05,150);
  const batch = new KitBatch(pack,null,items);
  const reference = new KitBatch(pack,null,items);
  for (let i=0;i<80;i++) {
    if (i%5===0) camera.rotation.y += .17;
    if (i%11===0) camera.position.z += .5;
    camera.updateMatrixWorld();
    if (i%9===0) {camera.fov+=2;camera.updateProjectionMatrix();}
    for (const b of [batch,reference]) {
      b.shadowR = i%7 ? 30 : 9;
      b.lodBias = i%4 ? 1 : 2;
      b.castShadow = i%6!==0;
      b.minPx = i%3 ? 2 : 10;
      b.quality = i%8 ? 1 : .6;
    }
    reference.main = null;
    const h = i%13 ? 800 : 410;
    reference.update(camera,h);
    batch.update(camera,h);
    const versions = () => Object.values(batch.lists).map(l=>l.ids.version);
    const old = versions();
    batch.onBeforeShadow();
    batch.update(camera,h);
    assert.equal(batch._indirectTexture,batch.lists.main.ids);
    assert.deepEqual(inspect(batch),inspect(reference));
    assert.equal(batch.visible,reference.visible);
    assert.deepEqual(versions(),old);
  }
});
test('moving props still get fresh LOD ranges and instance IDs under a static camera', () => {
  const batch = new KitBatch(pack,null,items,{dynamic:true});
  const camera = new T.PerspectiveCamera(56,1.5,.05,150);
  batch.update(camera,720);
  const main = batch.lists.main;
  const first = main.counts[0], version = main.ids.version;
  batch.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-12));
  batch.update(camera,720);
  assert.notEqual(first,main.counts[0]);
  assert.equal(main.ids.version,version);
  batch.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,5));
  batch.update(camera,720);
  assert.equal(main.n,items.length-1);
  assert.ok(main.ids.version>version);
});

test('moving sails and boats cross cells far from their initial transform', () => {
  const camera = new T.PerspectiveCamera(58,1.5,.1,5000);
  camera.position.set(2210,86,-2300);
  camera.updateMatrixWorld();
  const batch = new KitBatch(pack,null,items,{dynamic:true});
  batch.setMatrixAt(3,new T.Matrix4().makeTranslation(2210,86,-2320));
  batch.update(camera,720);
  assert.equal(batch.lists.main.n,1);
  assert.equal(batch.lists.main.ids.image.data[0],3);
  assert.equal(batch.lists.shadow.n,1);
  batch.setMatrixAt(3,new T.Matrix4().makeTranslation(2210,86,-2280));
  batch.update(camera,720);
  assert.equal(batch.lists.main.n,0);
  assert.equal(batch.lists.shadow.n,1);
});

test('hull surface stays local to the spar and insignia do not emit light', () => {
  const P=new Uint16Array([1300,2000,8500,0,1400,2400,8500,0,1400,2700,8600,0]);
  const layers=new Uint8Array([L.plain,0,0,0,L.canvas,0,0,0,L.plain,0,0,242]);
  const views=[P,new Int8Array(12),new Uint16Array(6),new Uint8Array(12),layers,new Uint32Array([0,1,2])];
  views[2].set([30000,33100]);
  const hull={label:'s_hullhouse',cls:'kit',lod:1,v0:0,i0:0,ni:3,nv:3,
    off:[0,0,0],sc:65.535,ext:[2000,3000,9000]};
  const lamp={...hull,label:'lamp_post',nv:0,ni:0,lod:2};
  const source={url:'test.glb',views,items:[hull,lamp]};
  const lib=new KitLibrary([source]);
  const k=lib.geometry.attributes.aKit.array;
  assert.equal(k[0],L.wood_weathered);
  assert.equal(k[4],L.canvas);
  assert.equal(k[8],L.plain);
  assert.equal(k[11],242);
  assert.equal(layers[0],L.plain);
  assert.equal(views[2][0],30000);
  assert.deepEqual([...lib.geometry.attributes.uv.array.slice(0,2)],[31384,33100]);
  assert.deepEqual(lib.urls,['test.glb']);
  assert.ok(lib.models.get('standard_grain').standard.lods[0].count>0);
  let flags=0;
  for(let i=12;i<k.length;i+=4) {
    assert.equal(k[i+3],0);
    if (k[i]===L.canvas) {
      assert.equal(k[i+1],1);
      flags++;
    }
  }
  assert.ok(flags>0);
});
