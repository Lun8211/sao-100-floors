// The lighter files of the monsters of the lake: skeleton, names and budget, and who is drawn with which body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { foes } from '../docs/demos/floor-024/foe-data.js';
import { filesOf, loadBodies, nearestOf, share } from '../docs/demos/floor-024/foe-bodies.js';

const base = new URL('../docs/demos/floor-024/',import.meta.url);
const read = file => { const b = readFileSync(new URL(file,base)), n = b.readUInt32LE(12); return {bytes:b.length,...JSON.parse(b.subarray(20,20+n))}; };
const triangles = g => g.nodes.filter(n => n.mesh !== undefined).flatMap(n => g.meshes[n.mesh].primitives).reduce((s,p) => s+g.accessors[p.indices].count/3,0);
const joints = g => g.skins[0].joints.map(i => g.nodes[i].name);
const small = spec => triangles(read(spec.file)) < 300; // the reed moth needs nothing lighter

for (const [id,spec] of Object.entries(foes)) if (!small(spec)) test(id+': the lighter files keep skeleton, nodes and materials',() => {
  const {near,far,shade,closed} = filesOf(spec), full = read(closed ? spec.far : spec.file), box = g => Math.max(...g.meshes.flatMap(m => m.primitives).map(p => g.accessors[p.attributes.POSITION].max[1]));
  const cast = read(shade);
  assert.deepEqual(joints(cast),joints(full));
  assert.ok(triangles(cast) <= 700,`${triangles(cast)} in the shadow`);
  assert.equal(cast.meshes.length,1);
  for (const [file,most] of [[near,3000],[far,closed ? 1300 : 1000]]) {
    if (!file?.startsWith('monster_')) continue;
    const g = read(file);
    assert.deepEqual(joints(g),joints(full));
    assert.deepEqual(g.nodes.map(n => n.name),full.nodes.map(n => n.name));
    assert.deepEqual(g.materials.map(m => m.name),full.materials.map(m => m.name));
    assert.ok(triangles(g) <= most,`${triangles(g)} in ${file}`);
    assert.ok(!g.images && !g.animations && g.bytes < 300_000);
    assert.ok(Math.abs(box(g)-box(full)) < .06,`${box(g)} high for ${box(full)}`);
  }
  assert.ok(triangles(read(far)) <= 1500,`${triangles(read(far))} afar`);
});

test('the nearest is always full, and who has the full body keeps it for a while',() => {
  const [a,b] = share([{away:5,full:90,near:10,shown:false},{away:4,full:90,near:10,shown:false}],100);
  assert.deepEqual([a.fine,b.fine],[false,true]);
  assert.deepEqual(share([{away:4,full:90,near:10,shown:false},{away:5,full:90,near:10,shown:true}],100).map(f => f.fine),[false,true]);
  assert.deepEqual(share([{away:4,full:900,near:10,shown:false}],100).map(f => f.fine),[true]);
});

test('two monsters at about the same distance do not take turns as the nearest',() => {
  const a = {at:5}, b = {at:6}, c = {at:30}, first = nearestOf([a,b,c]), dt = 1/60;
  let last = first(f => f.at,dt), changes = 0;
  assert.equal(last,a);
  for (let i=0;i<1200;i++) {
    a.at = 5+Math.sin(i*.2)*.7; b.at = 5-Math.sin(i*.2)*.7;
    const now = first(f => f.at,dt);
    if (now !== last) changes++;
    last = now;
  }
  assert.equal(changes,0);
  a.at = 9; b.at = 5;
  assert.equal(first(f => f.at,dt),b,'clearly nearer');
  a.at = 1;
  assert.equal(first(f => f.at,dt),b,'not back within a second');
  b.gone = true;
  assert.equal(first(f => f.at,dt),a,'at once when it is gone');
});

const body = (name, material, shift = 0) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array([0,0,shift,1,0,shift,0,1,shift]),3));
  g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(12),4));
  g.setAttribute('skinWeight',new T.BufferAttribute(new Uint8Array([255,0,0,0,255,0,0,0,255,0,0,0]),4,true));
  g.setIndex([0,1,2]);
  const m = Object.assign(new T.SkinnedMesh(g,Object.assign(new T.MeshStandardMaterial(),{name:material})),{name});
  m.bind(new T.Skeleton([Object.assign(new T.Bone(),{name:'root'})]));
  return new T.Group().add(m);
};
test('a light body wears the materials of the full one, and without the files the older ones serve',async () => {
  const spec = {file:'foe_mist_heron.glb',far:'foe_mist_heron_low.glb'};
  const scenes = {[spec.file]:body('Heron','Heron'),[spec.far]:body('Low','Low'),'monster_mist_heron_phone.glb':body('Heron','Heron'),'monster_mist_heron_far.glb':body('Heron','Heron'),'monster_mist_heron_shade.glb':body('Shade','',1)};
  const got = await loadBodies(T,async f => ({scene:scenes[f],animations:[]}),spec), [full,near,far] = [got.full,got.near,got.far].map(s => s.children[0]);
  assert.equal(near.material,full.material);
  assert.equal(far.material,full.material);
  assert.ok(got.light);
  const copy = new T.SkinnedMesh(near.geometry,near.material);
  got.dress(copy);
  copy.onBeforeShadow(); assert.equal(near.geometry.drawRange.start,3); copy.onAfterShadow(); assert.deepEqual(near.geometry.drawRange,{start:0,count:3});
  const old = await loadBodies(T,async f => { if (/_phone|_far|_shade/.test(f)) throw new Error('404'); return {scene:body('x','y'),animations:[]}; },spec);
  assert.equal(old.near,old.far);
  assert.equal(old.light,false);
});
