import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEE } from '../boss-fx-core.js';
import { BIG, SPOUTS, bigCost, edgeOf, foot, widest } from '../big-water-core.js';
import * as looks from '../big-water-shaders.js';
import { FORM, createBigWater } from '../big-water.js';

// As much of three.js as the module touches.
class V { constructor(...v) { this.set(...v); } set(x = 0,y = 0,z = 0,w = 0) { return Object.assign(this,{x,y,z,w}); } }
const gone = [];
class Geometry { constructor(...args) { this.args = args; this.index = {}; this.attributes = {position:{}}; } setAttribute(n,a) { this.attributes[n] = a; } setIndex(i) { this.index = i; } translate() { return this; } dispose() { gone.push(this); } }
const T = {Vector3:V,Vector4:V,Color:class { constructor(c) { this.c = c; } },PlaneGeometry:Geometry,InstancedBufferGeometry:Geometry,DoubleSide:2,
  ShaderMaterial:class { constructor(o) { Object.assign(this,o); } dispose() { gone.push(this); } },Mesh:class { constructor(geometry,material) { Object.assign(this,{geometry,material}); } }};
const scene = () => ({children:[],add(o) { this.children.push(o); },remove(o) { this.children = this.children.filter(c => c !== o); }});
const lent = () => Object.fromEntries(['uTime','uLight','uCalm','uNet','uHero','uEye','uSlabs','uDeep','uBody','uPale','uFoam'].map(n => [n,{value:n === 'uHero' ? new V(3,0,4) : n}]));
const lender = (level = 'laptop', calm = false) => ({level,calm,meshes:[{material:{uniforms:lent()}}]});
const of = (water, name) => water.meshes.find(m => m.name === 'Boss fx big '+name);

test('only the parts that are asked for are made, and nothing is drawn until it is set', () => {
  assert.deepEqual(createBigWater(T,scene(),lender()).meshes.map(m => m.name),['floor','surge','spout','small'].map(n => 'Boss fx big '+n));
  const s = scene(), water = createBigWater(T,s,lender(),{parts:['surge']});
  assert.equal(s.children.length,1);
  water.floor(0,0,0,{radius:9}); water.spout(0,0,0,{radius:1,high:9});
  assert.equal(water.count().draws,0);
  water.surge(0,0,0,{radius:5,thick:1,high:2});
  assert.equal(water.count().draws,1);
  water.begin();
  assert.equal(water.count().draws,0);
  water.dispose();
  assert.equal(s.children.length,0);
  assert.ok(gone.includes(water.meshes[0].material) && gone.includes(water.meshes[0].geometry));
});

test('what is drawn has the numbers it was given; a wave ends where it strikes, whichever way it runs', () => {
  const water = createBigWater(T,scene(),lender());
  water.floor(1,2,3,{radius:18,turn:.5,warn:{show:1,reach:14.35,passed:6}});
  water.surge(1,2,3,{radius:10,thick:.7,high:2.2});
  const {uniforms:f} = of(water,'floor').material, {uniforms:u} = of(water,'surge').material;
  assert.deepEqual([{...f.uPlace.value},{...f.uWarn.value},f.uTurn.value],[{x:1,y:2,z:3,w:18},{x:1,y:14.35,z:6,w:0},.5]);
  assert.deepEqual([u.uEdge.value,u.uHigh.value,u.uWay.value],[10.35,2.2,1]);
  assert.ok(Math.abs(u.uToward.value-Math.atan2(2,1)) < 1e-9,'finer where the hero is');
  water.surge(0,0,0,{radius:10,thick:.7,high:2,way:-1,end:9});
  assert.deepEqual([u.uEdge.value,u.uWay.value,u.uEnd.value],[9,-1,9]);
  assert.deepEqual([edgeOf(10,1),edgeOf(10,1,-1)],[10.5,9.5]);
  // The foremost point of its outline is that edge.
  const outline = [...looks.surge.vertex.matchAll(/p\[\d\]=vec2\((-?[\d.]+),/g)].map(m => Number(m[1]));
  assert.equal(outline.length,8);
  assert.equal(Math.max(...outline),.42);
  assert.match(looks.surge.vertex,/q=vec2\(min\(q\.x,\.42\)/,'the round line between its points goes no farther either');
  assert.match(looks.surge.vertex,/uEdge\+uWay\*\(q\.x-\.42\)\*high/);
  water.floor(0,0,0,{radius:5});
  assert.equal(f.uWarn.value.x,0,'a warning that is not set again is gone');
});

test('one tall spout and four small ones; at the height of a body none is wider than it strikes', () => {
  const water = createBigWater(T,scene(),lender('phone'));
  for (let i = 0; i < 9; i++) { water.spout(i,0,0,{radius:2,high:8,small:true}); water.spout(i,0,0,{radius:4,high:14}); }
  assert.deepEqual([water.count().spout,water.count().small],[1,SPOUTS]);
  assert.deepEqual([of(water,'spout').geometry.instanceCount,of(water,'small').geometry.instanceCount],[BIG.phone.spout[1],SPOUTS*BIG.phone.small[1]]);
  assert.deepEqual({...of(water,'small').material.uniforms.uAt.value[1]},{x:1,y:0,z:2,w:8});
  water.begin();
  water.spout(0,0,0,{radius:2,high:8,fall:1}); water.spout(0,0,0,{radius:2,high:8,grow:0});
  assert.equal(water.count().draws,0);
  assert.equal(widest(3,0),3); assert.equal(widest(3,foot.clear),3); assert.ok(widest(3,9) > 3);
  assert.ok(looks.spout.vertex.includes(`most=S.z+max(0.,p.y-uGround-${foot.clear.toFixed(4)})*${foot.out.toFixed(4)}; if (far>most)`),'the shader keeps to the same rule');
});

test('strands grow thin and open before a point only while that is asked for; a form of its own changes only what it names', () => {
  const water = createBigWater(T,scene(),lender(),{form:{small:{spill:.1}}}), u = of(water,'spout').material.uniforms, small = of(water,'small').material.uniforms;
  water.spout(0,0,0,{radius:3,high:9,thin:.5,see:{x:1,y:2,z:3,show:.7}});
  assert.deepEqual([u.uThin.value,{...u.uSee.value}],[.5,{x:1,y:2,z:3,w:.7}]);
  water.begin(); water.spout(0,0,0,{radius:3,high:9});
  assert.deepEqual([u.uThin.value,u.uSee.value.w],[0,0]);
  assert.deepEqual({...small.uForm.value},{x:FORM.small.waist,y:FORM.small.top,z:FORM.small.opens,w:.1});
  assert.ok(FORM.spout.spill === 0 && FORM.small.spill > 0,'the tops of the small ones turn over');
  assert.deepEqual([u.uFine.value,small.uFine.value],[1,0],'metres wide, the coarse foam of a small one would be white sheets');
});

test('the dry ground behind a slab is the one of boss-fx: on the floor and for the wave', () => {
  for (const text of [looks.floor.fragment,looks.surge.vertex]) assert.ok(text.includes(`along<far+${LEE.toFixed(4)}`) && text.includes('along>far'));
  assert.match(looks.floor.fragment,/across-s\.z\*along\/far/);
  assert.match(looks.surge.vertex,/if \(uWay<0\.\) return open/);
});

test('it borrows light, clock and colours; a palette of its own does not change the lender; dark water is off unless asked for', () => {
  const fx = lender(), from = fx.meshes[0].material.uniforms, plain = createBigWater(T,scene(),fx), other = createBigWater(T,scene(),fx,{palette:{deep:'#100818',rim:'#c9b8ff'},bright:.7,swallow:.8});
  const u = plain.meshes[0].material.uniforms, v = other.meshes[0].material.uniforms;
  for (const name of ['uTime','uLight','uHero','uSlabs','uDeep','uFoam']) assert.equal(u[name],from[name]);
  assert.deepEqual([v.uDeep.value.c,v.uBody,from.uDeep.value],['#100818',from.uBody,'uDeep']);
  assert.deepEqual([u.uSwallow.value,u.uBright.value,v.uSwallow.value,v.uBright.value,v.uRim.value.c],[0,1,.8,.7,'#c9b8ff']);
  other.swallow = 1; other.bright = 2;
  assert.ok(other.meshes.every(m => m.material.uniforms.uSwallow.value === 1 && m.material.uniforms.uBright.value === 2) && u.uSwallow.value === 0);
  for (const look of Object.values(looks)) assert.match(look.fragment,/mix\(c,mix\(uVoid,uRim,clamp\(white,0\.,1\.\)\),uSwallow\)/,'one place where the colour leaves');
});

test('reduced motion: the water does not turn, waves and spouts are lower', () => {
  const water = createBigWater(T,scene(),lender('laptop',true));
  water.floor(0,0,0,{radius:9,turn:4}); water.spout(0,0,0,{radius:2,high:9,turn:4});
  assert.equal(of(water,'floor').material.uniforms.uTurn.value,0);
  assert.equal(of(water,'spout').material.uniforms.uRun.value[0].z,0);
  assert.match(looks.surge.vertex,/mix\(1\.,\.5,uCalm\)/);
  assert.match(looks.spout.vertex,/mix\(1\.,\.45,uCalm\)/);
});

test('what it costs', () => {
  assert.ok(bigCost('phone',{floor:1,surge:1,spout:1}) <= 1100);
  assert.ok(bigCost('phone',{floor:1,small:4}) <= 600);
  assert.ok(bigCost('laptop',{floor:1,surge:1,spout:1,small:4}) <= 4600);
});

test('every uniform of a shader is handed over, and no number of one floor is written into it', () => {
  const water = createBigWater(T,scene(),lender());
  for (const m of water.meshes) for (const text of [m.material.vertexShader,m.material.fragmentShader])
    for (const [,names] of text.matchAll(/uniform \w+ ([^;]+);/g)) for (const n of names.split(',')) assert.ok(m.material.uniforms[n.trim().replace(/\[\d\]/,'')],`${m.name}: ${n}`);
  const text = ['../big-water.js','../big-water-core.js','../big-water-shaders.js','../README.md'].map(f => readFileSync(new URL(f,import.meta.url),'utf8')).join('');
  assert.doesNotMatch(text,/demos\/floor-|chamber|HALL|WHIRL/);
  assert.doesNotMatch(text,new RegExp(['魔','法'].join('')+'|'+['咒','語'].join('')));
});
