// Drops and thrown things: only what flies is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('data:text/javascript,'+encodeURIComponent(`export const resolve = (name, context, next) => next(name === 'three' ? ${JSON.stringify(new URL('../docs/demos/floor-041/three.module.min.js',import.meta.url).href)} : name, context);`));
const T = await import('three'), { createFoeFx } = await import('../docs/demos/floor-024/foe-fx.js');

test('the list holds what flies and nothing else, each in its own colour',() => {
  const scene = new T.Scene(), fx = createFoeFx(scene,() => .5), mesh = scene.children[0], foe = {yaw:0,spec:{height:1}}, colour = i => { const c = new T.Color(); mesh.getColorAt(i,c); return c.getHex(); };
  fx.update(1/60,[],1);
  assert.equal(mesh.visible,false);
  fx.emit('bubble',foe,0,0,0);
  fx.emit('clink',foe,0,1,0);
  const shot = {live:true,kind:'nut',px:0,py:1,pz:0,x:0,y:1,z:2,age:3,reach:.1};
  fx.update(1/60,[null,shot],.5);
  assert.equal(mesh.count,8);
  assert.deepEqual([0,1,2,3,7].map(colour),[0xa9763f,0xeffbff,0xeffbff,0xc9b48a,0xc9b48a]);
  const at = new T.Vector3(), m = new T.Matrix4(); mesh.getMatrixAt(0,m); at.setFromMatrixPosition(m);
  assert.deepEqual(at.toArray(),[0,1,1]);
  for (let i=0;i<120;i++) fx.update(1/60,[],1);
  assert.equal(mesh.visible,false);
  for (let i=0;i<9;i++) fx.emit('burst',foe,0,0,0);
  fx.update(1/60,Array.from({length:6},() => shot),1);
  assert.equal(mesh.count,186);
});
