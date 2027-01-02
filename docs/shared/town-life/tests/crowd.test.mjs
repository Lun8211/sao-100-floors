import { register } from 'node:module';
// Match the browser import map without copying the vendored module or requiring an npm install.
const three = new URL('../../../demos/floor-041/three.module.min.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  return s === 'three' ? {url:${JSON.stringify(three)},format:'module',shortCircuit:true} : next(s, c);
}`)}`);
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three');
const { bakeWalk, bakeCrowdModel, createTownCrowd } = await import('../crowd.js');
const { fit, routeFrom } = await import('../walk.js');

// A two-bone column 2 m tall whose upper bone swings, with a 'Walk' clip.
function tinyModel() {
  const geometry = new THREE.BoxGeometry(.4,2,.4,1,4,1);
  geometry.translate(0,1,0);
  const pos = geometry.attributes.position, idx = [], wt = [];
  for (let i=0;i<pos.count;i++) { idx.push(pos.getY(i) > 1 ? 1 : 0,0,0,0); wt.push(1,0,0,0); }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(idx,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(wt,4));
  const root = new THREE.Bone(), upper = new THREE.Bone();
  root.name = 'root'; upper.name = 'upper'; upper.position.y = 1; root.add(upper);
  const body = new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());
  body.name = 'Body';
  body.add(root);
  body.bind(new THREE.Skeleton([root,upper]));
  const scene = new THREE.Group();
  scene.add(body);
  const turn = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),a).toArray();
  const clip = new THREE.AnimationClip('Walk',1,[new THREE.QuaternionKeyframeTrack('upper.quaternion',[0,.5,1],[...turn(0),...turn(.6),...turn(0)])]);
  return {scene,animations:[clip]};
}

test('the walk is baked per frame and the top of the body is marked as head', () => {
  const g = tinyModel(), body = g.scene.children[0];
  const {vat,head,count,frames} = bakeWalk(g.scene,body,g.animations[0],{frames:4});
  assert.equal(vat.image.width,count); assert.equal(vat.image.height,4); assert.equal(frames,4);
  const top = [...head.keys()].find(i => head[i] === 1), x = f => vat.image.data[(f*count+top)*4];
  assert.ok(Math.abs(x(2)-x(0)) > .1,'the upper part moves');
  assert.ok(head.some(h => h === 0) && head.some(h => h === 1));
});

test('a baked model has no skin and carries the head mark; a model without the clip is refused', async () => {
  const kit = await bakeCrowdModel(tinyModel(),{frames:4});
  assert.equal(kit.geometry.attributes.skinIndex,undefined);
  assert.ok(kit.geometry.attributes.head);
  assert.equal(typeof kit.material.onBeforeCompile,'function');
  const shader = {uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};
  kit.material.onBeforeCompile(shader);
  assert.ok(shader.uniforms.vat && shader.vertexShader.includes('texelFetch') && shader.fragmentShader.includes('vHair'));
  await assert.rejects(bakeCrowdModel(tinyModel(),{clip:'Run'}));
});

test('the crowd draws at most its cap per device, with per-person clothes, and cleans up', async () => {
  const streets = [{id:'main',path:[[-30,0],[30,0]]}], free = (x, y) => Math.abs(y) < 3 && Math.abs(x) < 32;
  const routes = [routeFrom(streets,{streets:['main']})];
  for (const r of routes) fit(r,free);
  const scene = new THREE.Scene(), names = ['a','b','c'];
  const models = {laptop:names.map(n => ({name:n,url:n})),phone:[{name:'a',url:'a'}]};
  const crowd = createTownCrowd({scene,routes,models,load:async () => tinyModel(),caps:{laptop:6,phone:2},pool:20,rng:() => .5});
  const player = {x:0,z:0};
  crowd.update(player,12,.1,'laptop');
  await new Promise(r => setTimeout(r,20));
  crowd.update(player,12,.1,'laptop');
  assert.equal(crowd.meshes.size,3);
  const total = () => [...crowd.meshes.values()].reduce((n,m) => n+m.count,0);
  assert.equal(total(),6);
  assert.ok(crowd.looks() >= 6);
  const tint = crowd.meshes.get('a').geometry.attributes.clothLight;
  assert.ok(tint.getX(0) > 0);
  crowd.update(player,12,.1,'phone');
  assert.equal(total(),2);
  assert.equal(crowd.meshes.get('b').visible,false);
  crowd.dispose();
  assert.equal(scene.children.length,0);
});

test('a body without a light twin is the only file loaded and is worn at every distance', async () => {
  const routes = [routeFrom([{id:'main',path:[[-30,0],[30,0]]}],{streets:['main']})];
  for (const r of routes) fit(r,(x, y) => Math.abs(y) < 3 && Math.abs(x) < 32);
  const loaded = [], scene = new THREE.Scene();
  const crowd = createTownCrowd({scene,routes,models:{laptop:[{name:'a',url:'a'}],phone:[{name:'a',url:'a'}]},load:async url => { loaded.push(url); return tinyModel(); },caps:{laptop:4,phone:4},pool:8,rng:() => .5});
  for (const x of [0,25,60]) {
    crowd.update({x,z:0},12,.1,'laptop');
    await new Promise(r => setTimeout(r,20));
    crowd.update({x,z:0},12,.1,'laptop');
    assert.deepEqual([loaded,[...crowd.meshes.keys()]],[['a'],['a']]);
    assert.ok(crowd.meshes.get('a').count > 0,`nobody at ${x}`);
  }
  crowd.dispose();
});

test('when only one device has light twins, a change to the other leaves none of them standing', async () => {
  const routes = [routeFrom([{id:'main',path:[[-30,0],[30,0]]}],{streets:['main']})];
  for (const r of routes) fit(r,(x, y) => Math.abs(y) < 3 && Math.abs(x) < 32);
  const heavy = {name:'a',url:'a'}, light = {...heavy,low:'a_low'}, wait = () => new Promise(r => setTimeout(r,20));
  for (const [first,then,models] of [['laptop','phone',{laptop:[light],phone:[heavy]}],['phone','laptop',{laptop:[heavy],phone:[light]}]]) {
    const crowd = createTownCrowd({scene:new THREE.Scene(),routes,models,load:async () => tinyModel(),caps:{laptop:4,phone:4},pool:8,detail:0,rng:() => .5});
    for (let i = 0; i < 3; i++) { crowd.update({x:0,z:0},12,.1,first); await wait(); }
    const twin = crowd.meshes.get('a~low');
    assert.ok(twin.visible && twin.count > 0,'the twins are on show at first');
    crowd.update({x:0,z:0},12,.1,then);
    assert.deepEqual([twin.visible,twin.count],[false,0]);
    assert.ok(crowd.meshes.get('a').count > 0,'the street is not empty');
    crowd.update({x:0,z:0},12,.1,first);
    assert.ok(twin.visible && twin.count > 0,'and they come back');
    crowd.dispose();
  }
});

test('`fine` keeps the full body for the nearest few, and only where there is a light twin', async () => {
  const routes = [routeFrom([{id:'main',path:[[-30,0],[30,0]]}],{streets:['main']})];
  for (const r of routes) fit(r,(x, y) => Math.abs(y) < 3 && Math.abs(x) < 32);
  const heavy = {name:'a',url:'a'}, light = {...heavy,low:'a_low'}, wait = () => new Promise(r => setTimeout(r,20));
  const counts = async (entry, fine) => {
    const crowd = createTownCrowd({scene:new THREE.Scene(),routes,models:{laptop:[entry],phone:[entry]},load:async () => tinyModel(),caps:{laptop:6,phone:6},pool:8,detail:60,fine,rng:() => .5});
    for (let i = 0; i < 3; i++) { crowd.update({x:0,z:0},12,.1,'phone'); await wait(); }
    const full = crowd.meshes.get('a'), near = crowd.crowd.members.filter(m => !m.away && !m.light).map(m => Math.hypot(m.x,m.y));
    const out = [full.count,crowd.meshes.get('a~low')?.count ?? 0], lights = crowd.crowd.members.filter(m => m.light).map(m => Math.hypot(m.x,m.y));
    crowd.dispose();
    if (lights.length) assert.ok(Math.min(...lights)+1.01 >= [...near].sort((x,y) => x-y)[out[0]-1],'the nearest keep theirs');
    return out;
  };
  const all = (await counts(light,Infinity))[0];
  assert.ok(all > 2);
  assert.deepEqual(await counts(light,2),[2,all-2]);
  assert.deepEqual(await counts(light,level => level === 'phone' ? 1 : 9),[1,all-1]);
  assert.deepEqual(await counts(heavy,2),[all,0]);
});

test('`afar` gives the farther members a coarse copy over the same vertices, made of the lightest body', async () => {
  const routes = [routeFrom([{id:'main',path:[[-30,0],[30,0]]}],{streets:['main']})];
  for (const r of routes) fit(r,(x, y) => Math.abs(y) < 3 && Math.abs(x) < 32);
  const wait = () => new Promise(r => setTimeout(r,20)), scene = new THREE.Scene(), asked = [], loaded = [];
  const index = geometry => { asked.push(geometry.attributes.skinIndex !== undefined); return new THREE.BufferAttribute(new Uint32Array([0,1,2]),1); };
  const entry = {name:'a',url:'a',low:'a_low'}, afar = {from:level => level === 'phone' ? 8 : Infinity,index};
  const crowd = createTownCrowd({scene,routes,models:{laptop:[entry],phone:[entry]},load:async url => { loaded.push(url); return tinyModel(); },caps:{laptop:8,phone:8},pool:12,detail:3,afar,rng:() => .5});
  // Everybody starts by the origin; the player looks from ten metres.
  for (let i = 0; i < 3; i++) { crowd.update({x:0,z:10},12,.01,'phone'); await wait(); }
  const shape = crowd.meshes.get('a~afar'), low = crowd.meshes.get('a~low');
  assert.deepEqual([asked,loaded.sort()],[[true],['a','a_low']]); // made once, from the light body with its bones, and no file more
  assert.equal(shape.geometry.attributes.position,low.geometry.attributes.position);
  assert.equal(shape.material,low.material);
  assert.notEqual(shape.geometry.attributes.cycle,low.geometry.attributes.cycle);
  assert.deepEqual([shape.count,low.count],[8,0]);
  crowd.update({x:0,z:10},12,.01,'laptop');
  assert.deepEqual([shape.count,low.count],[0,8]);
  crowd.update({x:0,z:0},12,.01,'phone');
  assert.equal(shape.count,0);
  // `most`: where they stand close together only the nearest keep theirs.
  afar.most = 3;
  crowd.update({x:0,z:0},12,.01,'phone');
  assert.deepEqual([shape.count,low.count+crowd.meshes.get('a').count],[5,3]);
  crowd.dispose();
  assert.equal(scene.children.length,0);
});

test('a file that fails is asked for once per 30 s; its people stay away and leave their places to the others', async () => {
  const routes = [routeFrom([{id:'main',path:[[-30,0],[30,0]]}],{streets:['main']})];
  for (const r of routes) fit(r,(x, y) => Math.abs(y) < 3 && Math.abs(x) < 32);
  const wait = () => new Promise(r => setTimeout(r,5)), asked = [], errors = [], broken = new Set(['b','a_low']);
  let time = 0;
  const list = [{name:'a',url:'a',low:'a_low'},{name:'b',url:'b'}];
  const crowd = createTownCrowd({scene:new THREE.Scene(),routes,models:{laptop:list,phone:list},caps:{laptop:4,phone:4},pool:12,detail:0,rng:() => .5,now:() => time,onError:e => errors.push(e.message),
    load:async url => { asked.push(url); if (broken.has(url)) throw Error(url); return tinyModel(); }});
  const run = async n => { for (let i=0;i<n;i++) { crowd.update({x:0,z:0},12,.01,'laptop'); if (i < 5) await wait(); } await wait(); }, times = url => asked.filter(u => u === url).length;
  await run(300);
  assert.deepEqual([times('a'),times('b'),times('a_low'),errors.sort()],[1,1,1,['a_low','b']]);
  assert.deepEqual([crowd.meshes.has('b'),crowd.meshes.get('a').count,crowd.around()],[false,4,4]);
  time = 29999; await run(50);
  assert.deepEqual([times('b'),times('a_low')],[1,1]);
  time = 30001; await run(50);
  assert.deepEqual([times('b'),times('a_low')],[2,2]);
  broken.clear(); time = 61000; await run(50);
  assert.deepEqual([times('a'),times('b'),times('a_low')],[1,3,3]);
  assert.ok(crowd.meshes.get('b').count > 0 && crowd.meshes.get('a~low').count > 0,'they come back');
  time = 200000; await run(50);
  assert.equal(asked.length,7);
  crowd.dispose();
});
