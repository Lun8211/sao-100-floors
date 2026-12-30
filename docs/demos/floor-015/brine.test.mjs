// ai_assisted: true · human_reviewed: false
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { atlasSize, span, chartFlows, traceOutlets, poolContacts } from './disc/brine.js';
import { guardEye } from './disc/scene-cliffs.js';
const lib = new URL('../floor-041/three.module.min.js',import.meta.url).href;
registerHooks({resolve:(s,ctx,next)=>next(s==='three'?lib:s,ctx)});
const { Vector3, Matrix4, Frustum, PerspectiveCamera }=await import(lib);
const { stoneRanges, emitStoneRanges }=await import('./disc/stone-ranges.js');

test('split the flume from the falling ribbon and put spray only at the lower lip',()=>{
  const P=[], U=[], K=new Uint8Array(32), outlets=[];
  for(const [x,y,z,u] of [[0,16,0,-2],[0,12,0,2],[1,16,0,-2],[1,12,0,2],
    [0,16,2,-4],[8,15,2,4],[0,16,3,-4],[8,15,3,4]]) {
    P.push(x,y,z,0);
    U.push(32768+512,32768+u*1024);
  }
  chartFlows({off:[0,0,0],sc:65535,lod:0},P,U,K,[0,1,2,2,1,3,4,5,6,6,5,7],0,12,outlets);
  assert.equal(K[0],0);
  assert.equal(K[4],255);
  assert.equal(K[3],1);
  assert.equal(K[19],2);
  assert.equal(outlets.length,1);
  assert.deepEqual(outlets[0].centre,[.5,12,0]);
  const mask=new Uint8Array(atlasSize**2*4);
  traceOutlets(mask,outlets);
  const pixel=(x,z)=>4*(Math.floor((z/span+.5)*atlasSize)*atlasSize+Math.floor((x/span+.5)*atlasSize));
  assert.ok(mask[pixel(.5,0)]>200);
  assert.equal(mask[pixel(.5,0)+2],48);
  assert.equal(mask[pixel(8,2)],0);
  traceOutlets(mask,[]);
  assert.equal(mask.some(Boolean),false);
});

test('short boom clears the wall after shake and cannot cross the opposite face',()=>{
  const pivot=new Vector3(0,2,0);
  for (const [front,rear] of [[.065,2],[.12,1],[.04,.08],[.4,1],[1.2,.2]]) {
    const eye=new Vector3(0,2,.22);
    guardEye(eye,pivot,(_p,v)=>v.z>0?front:rear,new Vector3());
    assert.ok(eye.z<front && eye.z>-rear);
    assert.ok(front-eye.z>=Math.min(.16,(front+rear)/2)-1e-6);
    assert.deepEqual(pivot.toArray(),[0,2,0]);
  }
});

test('visible runs in a transformed cliff are coalesced with original index offsets and winding',()=>{
  const indices=new Uint32Array(6+128*3*4),positions=new Uint16Array(4*4);
  for(let i=0;i<4;i++) {
    indices.fill(i,6+384*i,6+384*(i+1));
    positions[i*4+2]=i===2 ? 65535 : 0;
  }
  const mesh={attributes:{position:{array:positions}},index:{array:indices}};
  const model=new Matrix4().makeRotationY(Math.PI/2).scale(new Vector3(40,40,40)).setPosition(0,0,-8);
  const ranges=stoneRanges(mesh,{start:24,count:1536},model);
  const camera=new PerspectiveCamera(55,1,.1,100);
  const frustum=new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const runs={starts:[],counts:[],n:0,tris:0},ids=[];
  assert.ok(emitStoneRanges(ranges,frustum,runs,ids,9));
  assert.deepEqual(ids,[9,9]);
  assert.deepEqual(runs.starts,[24,24+384*4*3]);
  assert.deepEqual(runs.counts,[768,384]);
  assert.equal(runs.tris,384);
  runs.n=runs.tris=0;
  assert.equal(emitStoneRanges(ranges,frustum,runs,ids,9),false);
});

test('water contacts land on receiver triangles, not adjacent cliff or a pool on another tier',()=>{
  const P=[0,5,0,0, 10,5,0,0, 0,5,10,0], I=[0,1,2];
  const model={off:[-5,18,2],sc:65535,ext:[10,5,10],lods:[{start:0,count:3}]};
  const falls=[[-4,22.8,3],[3,23,10],[-4,26.1,3],[-9,23,3]];
  const hits=poolContacts(falls.map(centre=>({centre,width:.5})),{water0:model},P,I);
  assert.deepEqual(hits,[{centre:[-4,23,3],width:.5}]);
  assert.deepEqual(poolContacts(hits,{waterfall0:model},P,I),[]);
});

test('camera guard leaves an unobstructed view unchanged',()=>{
  const eye=new Vector3(.4,2.1,.8),original=eye.clone();
  guardEye(eye,new Vector3(0,2,0),()=>Infinity,new Vector3());
  assert.deepEqual(eye.toArray(),original.toArray());
});

test('east timber outlet keeps its crest, clears the stair and reaches the lower pool at each LOD',()=>{
  for(const lod of [0,1,2]) {
    const m={off:[-24,22.65,-21.56],sc:48,ext:[0,0,0],lod};
    const P=[],U=[],K=new Uint8Array(16),out=[];
    for (const [x,y,z,v] of [[14.6,31.4,-21.5,-2],[14.6,31.4,-20.5,-2],
      [15.1,26.3,-21.3,3.1],[15.1,26.3,-20.7,3.1]]) {
      P.push(...[x,y,z].map((a,k)=>Math.round((a-m.off[k])*65535/48)),0);
      U.push(32768,32768+v*1024);
    }
    const crest=P.slice(0,8);
    chartFlows(m,P,U,K,[0,1,2,1,2,3],0,6,out);
    assert.deepEqual(P.slice(0,8),crest);
    assert.ok(Math.abs(P[8]*48/65535-24-12.5)<.01);
    assert.ok(P[10]*48/65535-21.56>-19.2);
    assert.equal(out.length,lod===0?1:0);
  }
});
