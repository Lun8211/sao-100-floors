// The rules by which far things leave the picture (far-view.js): size on the screen, slack at the edge, and what stands behind houses.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { casting, close, createFarView, createLightBodies, fullest, lookouts, midFile, reachOf, smallest, talking, within } from '../docs/demos/floor-024/far-view.js';

test('a thing leaves the picture when it is smaller than three pixels, later on a finer screen', () => {
  const far = reachOf(1.8,900,48);
  assert.ok(Math.abs(1.8*900/(2*Math.tan(24*Math.PI/180)*far)-smallest) < 1e-9);
  assert.ok(far > 550 && far < 650,`a person ${far.toFixed()} m`);
  assert.ok(reachOf(1.8,1800,48) > 1.9*far);
});

test('what is shown stays a little longer, so nothing flickers on the line', () => {
  assert.equal(within(101,100,true),true);
  assert.equal(within(101,100,false),false);
  assert.equal(within(106,100,true),false);
  let shown = true, changes = 0;
  for (let i=0;i<200;i++) { const next = within(102+2*Math.sin(i),100,shown); if (next !== shown) changes++; shown = next; }
  assert.ok(changes <= 1,`${changes} changes`);
});

test('close by the full body, then the phone\'s, then the one for afar; shadows reach past the sun\'s 13 m', async () => {
  assert.ok(talking >= 12 && casting >= 13);
  assert.ok(close >= 5 && close < talking);
  assert.equal(midFile('./folk_baker.glb'),'./folk_baker_low.glb');
  assert.equal(midFile('./folk_baker_low.glb'),null);
  const person = n => { const body = new T.SkinnedMesh(new T.BoxGeometry(1,1,1,n,n,n),new T.MeshBasicMaterial()), bone = new T.Bone(); body.add(bone); body.bind(new T.Skeleton([bone])); return body; };
  const files = {mid:person(2),far:person(1)}, lights = createLightBodies(T,async f => ({scene:files[f]}),x => x), body = person(3), near = [body.geometry,body.material];
  new T.Group().add(body);
  await lights.add(body,'far',{mid:'mid'});
  const at = d => { lights.update(new T.Vector3(d,0,0)); return body.geometry === near[0] ? 'full' : body.geometry === files.mid.geometry ? 'mid' : 'far'; };
  // Out and back again: each change comes back later than it went, so nobody flickers on the line.
  assert.deepEqual([4,6,7,12,16,18,16,14,6,4].map(at),['full','full','mid','mid','mid','far','far','mid','mid','full']);
  // On a phone the change to the body for afar comes at 7 m, and back at 5.5; whoever is being talked to keeps the better one.
  const phone = (d,hold) => { lights.update(new T.Vector3(d,0,0),{phone:true,hold}); return body.geometry === files.far.geometry; };
  assert.deepEqual([4,6.5,7.5,6,5].map(d => phone(d)),[false,false,true,true,false]);
  assert.equal(phone(8,true),false);
  assert.equal(phone(8,false),true);
  at(12);
  assert.equal(body.material,near[1]); // the same picture, so no new texture
});

test('on a phone only the nearest two of those in sight wear the full body, and none changes back and forth', async () => {
  const person = n => { const body = new T.SkinnedMesh(new T.BoxGeometry(1,1,1,n,n,n),new T.MeshBasicMaterial()), bone = new T.Bone(); body.add(bone); body.bind(new T.Skeleton([bone])); return body; };
  const low = person(1), lights = createLightBodies(T,async () => ({scene:low}),x => x), bodies = [1,2,3,3.4].map(x => { const body = person(3), g = new T.Group(); g.position.set(x,0,0); g.add(body); return body; });
  for (const body of bodies) await lights.add(body,'far');
  const full = (x, options = {phone:true}) => { for (const body of bodies) body.parent.updateMatrixWorld(true); lights.update(new T.Vector3(x,0,0),options); return bodies.map(b => b.geometry === low.geometry ? 0 : 1).join(''); };
  assert.equal(fullest,2);
  assert.equal(full(0,{}),'1111');
  assert.equal(full(0),'1100');
  assert.equal(full(2.1),'1100'); // the third is nearer than the first now, but not by a metre
  assert.equal(full(2.8),'0110');
  bodies[1].parent.visible = false;
  assert.equal(full(2.8),'0011');
  bodies[1].parent.visible = true;
  assert.equal(full(2.8,{phone:true,most:0}),'0000');
  assert.equal(full(2.8,{most:0}),'1111'); // on a laptop who has no body between keeps the full one
  full(2.8);
  full(3.4);
  assert.equal(full(0,{phone:true,hold:true}),'0011'); // who is being talked to keeps his
});

test('the lookouts enclose the thing with room to spare on every side', () => {
  const box = {min:{x:-3,y:.8,z:-7},max:{x:3,y:6.8,z:-2}}, points = lookouts(box), side = k => points.map(p => p[k]);
  assert.ok(Math.min(...side(0)) <= box.min.x-1 && Math.max(...side(0)) >= box.max.x+1);
  assert.ok(Math.min(...side(2)) <= box.min.z-1 && Math.max(...side(2)) >= box.max.z+1);
  assert.ok(Math.max(...side(1)) >= box.max.y+1 && Math.min(...side(1)) < 1.1);
});

test('a heap of small pieces far from its origin stays while one stands beside it, and goes across the lake', () => {
  const view = createFarView(T), heap = new T.Mesh(new T.BoxGeometry(4,1,1).translate(-430,1,-3)), camera = new T.PerspectiveCamera(48,1.8,.1,9000);
  view.add(heap,{detail:.5});
  for (const [x,shown] of [[-421,true],[0,false]]) {
    camera.position.set(x,2,0); camera.updateMatrixWorld();
    view.update(camera,900);
    assert.equal(heap.visible,shown);
  }
});

test('someone out of the picture or wholly behind a house far off is not drawn; one near or half in sight is', () => {
  const view = createFarView(T), camera = new T.PerspectiveCamera(48,1.8,.1,9000);
  camera.position.set(0,3,0); camera.updateMatrixWorld(); // looks along -z
  // A wall at z = -10 from x = -5 to 5.
  const wall = (from,[x,,z]) => z < -10 && Math.abs(from.x+(x-from.x)*(from.z+10)/(from.z-z)) < 5;
  const seen = view.person(camera,wall), any = view.person(camera);
  assert.equal(seen(0,0,-40),false);
  assert.equal(any(0,0,-40),true);
  assert.equal(seen(0,0,-15),true);  // his shadow may still fall into the picture
  assert.equal(seen(20.5,0,-40),true); // one shoulder past the end of the wall
  assert.equal(seen(0,0,40),false);
});
