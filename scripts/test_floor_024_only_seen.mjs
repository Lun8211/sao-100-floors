import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { facing, onlySeen, patches, shaded, turnedAway } from '../docs/demos/floor-024/only-seen.js';

// Simplified: a plain stand-in for a Three.js geometry; what the renderer does with the list is checked in browser_floor_024_sunken.py.
const boxes = [[0,0,0],[9,0,3],[-14,2,20]], position = [], index = [];
for (const [x,y,z] of boxes) {
  const n = position.length/3;
  for (const h of [-1,1]) for (const d of [-1,1]) for (const w of [-1,1]) position.push(x+w,y+h,z+d);
  for (const [a,b,c,d] of [[0,1,5,4],[3,2,6,7],[2,0,4,6],[1,3,7,5],[4,5,7,6],[2,3,1,0]]) index.push(...[a,c,b,a,d,c].map(k => k+n));
}
const geometry = {attributes:{position:{getX:i => position[i*3],getY:i => position[i*3+1],getZ:i => position[i*3+2]}},index:{array:index}};
const at = i => position.slice(i*3,i*3+3), names = list => list.map(String).sort();
const triangles = list => names(Array.from({length:list.length/3},(_,t) => [...list.slice(t*3,t*3+3)]));
const normal = ([a,b,c]) => { const [p,q,r] = [at(a),at(b),at(c)], u = q.map((v,k) => v-p[k]), w = r.map((v,k) => v-p[k]); return [u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]; };
const whole = triangles(index), range = {from:0,to:index.length,hub:[0,0,0]};

test('every triangle lies in exactly one patch',() => {
  const {patches:all} = patches(geometry,[range]);
  assert.deepEqual(triangles(all.flatMap(p => [...p.list])),whole);
  for (const {list,middle,radius} of all) for (const i of list) assert.ok(Math.hypot(...at(i).map((v,k) => v-middle[k])) <= radius+1e-6);
});

test('nothing that turns its front to the camera is left out, wherever the camera goes within the slack',() => {
  const {patches:all} = patches(geometry,[range]);
  let left = 0;
  for (let k=0;k<400;k++) {
    const eye = {x:30*Math.sin(k*1.7),y:8*Math.sin(k*.9),z:30*Math.cos(k*2.3)}, list = [];
    let n = 0;
    for (const p of all) if (!turnedAway(p,eye,.4)) n = facing(p,eye,list,n,.4);
    const kept = new Set(triangles(list)), near = [eye.x+.22*Math.sin(k),eye.y+.22,eye.z+.22*Math.cos(k)];
    for (const name of whole) {
      const t = name.split(',').map(Number), m = normal(t), a = at(t[0]);
      if (m.reduce((sum,v,i) => sum+v*(near[i]-a[i]),0) > 1e-6) assert.ok(kept.has(name),`${name} from ${near}`);
    }
    left += whole.length-kept.size;
  }
  assert.ok(left/400 > whole.length*.4,'about half of a closed thing shows its back');
});

test('the shadow keeps every side turned away from the sun',() => {
  const {patches:all} = patches(geometry,[{...range,shade:true}]), to = {x:.6,y:.8,z:0}, list = [];
  let n = 0;
  for (const p of all) { assert.ok(p.shade); n = shaded(p,to,list,n); }
  const kept = new Set(triangles(list));
  for (const name of whole) if (normal(name.split(',').map(Number))[0]*.6+normal(name.split(',').map(Number))[1]*.8 <= 0) assert.ok(kept.has(name));
  assert.ok(n < index.length);
});

test('copies for near and far share their hub, and the faces of paving fade by how far they face up',() => {
  const {tiers,patches:all} = patches(geometry,[{...range,furthest:16},{...range,nearest:16}]);
  assert.deepEqual(tiers.map(t => [t.nearest,t.furthest]),[[0,16],[16,Infinity]]);
  assert.equal(all.reduce((sum,p) => sum+p.list.length,0),2*index.length);
  const paved = patches(geometry,[{...range,fades:[[.3,11],[.9,18]]}]).patches;
  for (const p of paved) assert.equal(p.limit,p.axis[1] > .9 ? Infinity : 11);
});

test('a turn sends only what the camera sees; the shadow goes out again with the light, on demand, and when it has not gone out yet',() => {
  const g = new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(position,3)).setIndex(index);
  const sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera(60,1,.1,200);
  sun.position.set(5,9,2); sun.shadow.camera.position.copy(sun.position); sun.shadow.camera.lookAt(0,0,0);
  Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40});
  sun.shadow.camera.updateProjectionMatrix(); sun.shadow.camera.updateMatrixWorld();
  const {group,mesh,again} = onlySeen(T,g,new T.MeshBasicMaterial(),[range,{...range,shade:true}],{sun}), list = g.index;
  mesh.castShadow = true;
  camera.position.set(0,2,25);
  const turn = (yaw, sent = true) => { camera.rotation.y = yaw; camera.updateMatrixWorld(); group.update(camera); const [from] = list.updateRanges; if (sent) list.clearUpdateRanges(); return from; };
  assert.equal(turn(0).start,0);
  const dark = g.drawRange.start, shadow = [...list.array.slice(0,dark)];
  assert.ok(dark > 0 && g.drawRange.count > 0);
  assert.equal(turn(.1).start,dark);
  assert.deepEqual([...list.array.slice(0,dark)],shadow);
  again();
  assert.equal(turn(.1,false).start,0);
  assert.equal(turn(.2).start,0,'the one before was never sent');
  assert.equal(turn(.3).start,dark);
  sun.shadow.camera.position.x += 3; sun.shadow.camera.updateMatrixWorld();
  assert.equal(turn(.3).start,0);
});

test('without a shadow the list stays as it is until the camera has moved, and lacks nothing until then',() => {
  const g = new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(position,3)).setIndex(index), step = .4, turn = .25;
  const sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera(48,844/390,.1,200), {group,again} = onlySeen(T,g,new T.MeshBasicMaterial(),[range],{sun,step,turn}), list = g.index;
  const frustum = new T.Frustum(), point = new T.Vector3();
  let seen = 0;
  for (let k=0;k<60;k++) {
    const yaw = k*2.4, x = 20*Math.sin(k*1.7), z = 20*Math.cos(k*2.3);
    camera.position.set(x,2+k%3,z); camera.rotation.set(0,yaw,0); camera.updateMatrixWorld();
    again(); group.update(camera);
    const {version} = list, kept = new Set(triangles([...list.array.slice(g.drawRange.start,g.drawRange.start+g.drawRange.count)]));
    sun.shadow.camera.position.x += 5; sun.shadow.camera.updateMatrixWorld();
    camera.position.x += .27*Math.sin(k); camera.position.z += .27*Math.cos(k); camera.rotation.y = yaw+(k%2 ? .24 : -.24); camera.updateMatrixWorld();
    group.update(camera);
    assert.equal(list.version,version,'nothing is chosen anew within the margin');
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const name of whole) {
      const t = name.split(',').map(Number), m = normal(t), a = at(t[0]), e = camera.position.toArray();
      if (m.reduce((sum,v,i) => sum+v*(e[i]-a[i]),0) <= 1e-6 || !t.some(i => frustum.containsPoint(point.fromArray(at(i))))) continue;
      seen++;
      assert.ok(kept.has(name),`${name} is missing in view ${k}`);
    }
  }
  assert.ok(seen > 200,`${seen} looked at`);
});
