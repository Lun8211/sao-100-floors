// The parts of the far shore, the ceiling and the causeway that are drawn (in-view.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { facingRun, onlyFacing, onlyInView, runOf } from '../docs/demos/floor-024/in-view.js';

test('the run holds every part in sight, across the end of a ring too', () => {
  const y = true, n = false;
  assert.deepEqual(runOf([n,y,y,n],false),[1,2]);
  assert.deepEqual(runOf([y,n,n,y],false),[0,4]);
  assert.deepEqual(runOf([y,n,n,y],true),[3,2]);
  assert.deepEqual(runOf([y,y,y],true),[0,3]);
  assert.deepEqual(runOf([n,n],true),[0,0]);
  assert.deepEqual(runOf([n,y,n,n,n],true),[1,1]);
});

test('every triangle in the picture is drawn, from anywhere and in every direction, and most others are not', () => {
  const mesh = new T.Mesh(new T.CylinderGeometry(3000,3000,300,192,1,true),new T.MeshBasicMaterial({side:T.DoubleSide}));
  const before = mesh.geometry.index.count;
  onlyInView(T,mesh,{ring:true});
  const at = mesh.geometry.attributes.position, camera = new T.PerspectiveCamera(48,1.8,.1,9000), p = new T.Vector3();
  let most = 0;
  for (const [x,z] of [[0,0],[1000,-1900],[-430,0]]) for (let a=0;a<24;a++) {
    camera.position.set(x,3,z); camera.lookAt(x+Math.cos(a*Math.PI/12),3,z+Math.sin(a*Math.PI/12)); camera.updateMatrixWorld();
    mesh.onBeforeRender(null,null,camera);
    const {start,count} = mesh.geometry.drawRange, drawn = new Set(mesh.geometry.index.array.slice(start,start+count));
    for (let i=0;i<at.count;i++) {
      p.fromBufferAttribute(at,i).project(camera);
      if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1) assert.ok(drawn.has(i),`corner ${i} at ${a}`);
    }
    most = Math.max(most,count/before);
  }
  assert.ok(most < .6,String(most));
});

test('a part marked as hidden is left out', () => {
  const mesh = new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial()), camera = new T.PerspectiveCamera(48,1.8,.1,100);
  onlyInView(T,mesh,{parts:2});
  camera.position.set(0,0,9); camera.updateMatrixWorld();
  mesh.onBeforeRender(null,null,camera);
  assert.equal(mesh.geometry.drawRange.count,36);
  mesh.userData.pieces[0].hidden = 1;
  mesh.onBeforeRender(null,null,camera);
  assert.deepEqual([mesh.geometry.drawRange.start,mesh.geometry.drawRange.count],[18,18]);
});

test('of a round thing the side towards the eye is drawn, and the foot whole', () => {
  for (const eye of [-Math.PI,-1,0,2,Math.PI]) {
    const [first,count] = facingRun(eye,24,.5), middle = ((first+count/2)/24-.5)*2*Math.PI, off = Math.abs(((eye-middle)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);
    assert.ok(first >= 0 && first < 24 && off < 2*Math.PI/24,`${eye} ${first} ${off}`);
  }
  const shape = () => new T.ConeGeometry(2,8,24,8,true).translate(3,4,0), camera = new T.PerspectiveCamera(48,1.8,.1,100), p = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const mesh = new T.Mesh(shape(),new T.MeshBasicMaterial()), before = mesh.geometry.index.count, below = onlyFacing(T,mesh,{foot:1,axis:[3,0]});
  assert.ok(below.geometry.index.count > 0 && below.geometry.index.count < before);
  for (let k=0;k<12;k++) {
    camera.position.set(3+15*Math.cos(k*Math.PI/6),2,15*Math.sin(k*Math.PI/6)); camera.updateMatrixWorld();
    mesh.onBeforeRender(null,null,camera);
    const {geometry} = mesh, {start,count} = geometry.drawRange, index = geometry.index.array, at = geometry.attributes.position, key = i => [index[i],index[i+1],index[i+2]].join();
    const drawn = new Set(); for (let i=start;i<start+count;i+=3) drawn.add(key(i));
    for (let i=0;i<index.length;i+=3) {
      a.fromBufferAttribute(at,index[i]); b.fromBufferAttribute(at,index[i+1]).sub(a); c.fromBufferAttribute(at,index[i+2]).sub(a);
      if (b.cross(c).dot(p.copy(camera.position).sub(a)) > 0) assert.ok(drawn.has(key(i)),`a face towards the eye is missing at ${k}`);
    }
    assert.ok(count < before*.65);
  }
});
