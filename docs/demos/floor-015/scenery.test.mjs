// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createFollowCamera } from '../../shared/camera/follow-camera.js';
import assert from 'node:assert/strict';
import { Frustum, PerspectiveCamera, Matrix4, Vector3, InstancedBufferAttribute } from '../floor-041/three.module.min.js';
import { selectRocks } from './disc/rock-cells.js';
import { canopyCells } from './disc/canopy.js';
import { FoliageWindow } from './disc/foliage-window.js';
import { fittingsByTrade } from './disc/metalwork.js';
import { groundContact, resolution } from './disc/ground-contact.js';

test('vegetation windows preserve visible seeds across torus wraps, turns and density changes', () => {
  const levels = [];
  for (const l of [5,7,9]) levels[l] = {
    lo:new Float32Array(4**l).fill(-8), hi:new Float32Array(4**l).fill(30)
  };
  const camera = new PerspectiveCamera(56,1.6,.05,3600);
  const point = new Vector3();
  for (const [n,step,size] of [[164,.54,2],[148,1.55,2],[116,2.3,2],[90,3.4,2],[212,8,3],[262,24,3]]) {
    const outer=step===24;
    const data = size===3 ? canopyCells(n,outer) :
      Float32Array.from({length:n*n*2},(_,i)=> i%2 ? Math.floor(i/2/n) : (i/2)%n);
    const iC = new InstancedBufferAttribute(data,size);
    const geometry = {attributes:{iC}};
    const view = new FoliageWindow(geometry,step,n,outer);
    for (const [x,z,yaw,density] of [[-823.21,-105.1,0,1],[1,-.05,2,.6],[0,0,3,0],[855,96,-2,1]]) {
      camera.position.set(x,18,z);
      camera.lookAt(x+40*Math.sin(yaw),10,z+40*Math.cos(yaw));
      camera.updateMatrixWorld();
      const frustum = new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      view.update(camera.position,frustum,levels,density);
      const version = iC.version;
      view.update(camera.position,frustum,levels,density);
      assert.equal(iC.version,version);
      const key=(a,i)=>a[i]+1024*a[i+1]+(size===3 ? 1e6*a[i+2] : 0);
      const active=new Set();
      for(let i=0;i<geometry.instanceCount*size;i+=size) active.add(key(data,i));
      assert.equal(active.size,geometry.instanceCount);
      const count = Math.floor(view.count*density);
      if (count) assert.ok(active.size<count);
      let seen=0;
      const coord=(v,k)=>{
        const eye=Math.floor(Math.fround(Math.fround(v)/Math.fround(step)));
        return (k+(outer?eye:n*Math.floor((eye-k)/n+.5))+.5)*step;
      };
      for(let i=0;i<count*size;i+=size) {
        const a=view.source;
        point.set(coord(x,a[i]),12,coord(z,a[i+1]));
        // The vertex shader rejects the square's corners even if in view.
        // Include a full cell beyond the grass fade to allow for jitter.
        const reach = size===2 ? n*step*.49+step : n*step*.5-step;
        if (Math.hypot(x-point.x,z-point.z)<=reach && frustum.containsPoint(point)) {
          assert.ok(active.has(key(a,i)), JSON.stringify({n,x,z,point,range:Math.hypot(x-point.x,z-point.z),radius:n*step*.5}));
          seen++;
        }
        active.delete(key(a,i));
      }
      assert.equal(active.size,0,'no entries outside the density prefix');
      if (count) assert.ok(seen>0);
    }
  }
});

test('the tide compass faces upward, clear of the basin and within the paving', () => {
  let inlay=0;
  fittingsByTrade('s_barrowhall',{face(layer,a,b,c,d) {
    if (!d || a[1]!==b[1] || b[1]!==c[1] || c[1]!==d[1] || a[1]>.12) return;
    for (const [x,y,z] of [a,b,c,d]) {
      assert.ok(y>.1 && Math.hypot(x,z+1)>.7 && Math.hypot(x,z+1)<1.75);
    }
    assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>0);
    inlay++;
  }});
  assert.equal(inlay,104);
});

test('rail beds clear tufts at ground level and preserve vegetation under a bridge', () => {
  const mask = new Uint8Array(resolution**2);
  const rail={x:-1.5,z:0,x2:1.5,z2:0,y0:18,y1:20.7,r:.83};
  groundContact(mask,0,0,[rail],()=>20);
  const mid=(resolution+1)*resolution/2;
  assert.ok(mask[mid]>100 && mask[mid+2]>100);
  assert.equal(mask[mid+9],0);
  groundContact(mask,0,0,[rail],()=>14);
  assert.equal(mask[mid],0);
});

test('rock mask and frustum intersection refresh on cell transitions with a stationary camera', () => {
  const data=Float32Array.from({length:90*90*2},(_,i)=> i%2 ? Math.floor(i/180) : (i/2)%90);
  const geometry={attributes:{iC:new InstancedBufferAttribute(data,2)}};
  const window=new FoliageWindow(geometry,3.4,90);
  const eye={x:0,z:0},levels=[];
  levels[9]={lo:new Float32Array(512**2),hi:new Float32Array(512**2)};
  const mask=new Uint8Array(8100), reference=new Float32Array(data.length);
  for (const y of [17,70,-5,17]) {
    const n=selectRocks(window.source,8100,reference,0,0,()=>y);
    selectRocks(window.source,8100,null,0,0,()=>y,mask);
    window.setMask(mask);
    window.update(eye,{planes:[]},levels);
    const keys=a=>new Set(Array.from({length:n},(_,i)=>a[2*i]+90*a[2*i+1]));
    assert.equal(geometry.instanceCount,n);
    assert.deepEqual(keys(data),keys(reference));
  }
});

test('the local S21 settings retract before the lip of a close overhang', () => {
  const source=readFileSync(new URL('./world-engine.js',import.meta.url),'utf8');
  const options=source.split('this.followCam = createFollowCamera({')[1].split('});')[0];
  const number=k=>Number(options.match(new RegExp(k+': +([.0-9]+)'))[1]);
  let hit=Infinity;
  const cam=createFollowCamera({ minDistance:number('minDistance'), wallGap:number('wallGap'),
    distance:number('distance'), height:number('height'), cast:()=>hit });
  const step=()=>cam.update({x:0,y:0,z:0},0,.06,.016).arm;
  assert.equal(step(),number('distance'));
  for (hit of [1.15,.38,.065]) {
    const arm=step();
    assert.ok(arm>0 && arm<hit);
  }
  hit=Infinity;
  assert.ok(step()>number('minDistance') && cam.state.arm<number('distance'));
});
