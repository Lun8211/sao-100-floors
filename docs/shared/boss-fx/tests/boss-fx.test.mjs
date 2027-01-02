import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { CELLS, LEE, LEVELS, PATH, PUFFS, ROUND, STROKES, WAVES, besideView, capped, cost, crest, farSide, missing, near, sheltered, splashAt } from '../boss-fx-core.js';
import * as shaders from '../shaders.js';
import { surge } from '../big-water-shaders.js';
import { createBossFx } from '../boss-fx.js';

// As much of three.js as the module touches.
class V { constructor(...v) { this.set(...v); } set(x = 0,y = 0,z = 0,w = 0) { return Object.assign(this,{x,y,z,w}); } }
class Attribute { constructor(array, itemSize) { Object.assign(this,{array,itemSize,count:array.length/itemSize}); } setUsage() {} clearUpdateRanges() {} addUpdateRange() {}
  setXYZW(i,...v) { this.array.set(v,i*4); } setXYZ(i,...v) { this.array.set(v,i*3); } }
class Geometry { attributes = {}; index = null; constructor(...a) { this.args = a; this.attributes.position = new Attribute(new Float32Array(12),3); } setAttribute(n,a) { this.attributes[n] = a; } setIndex(i) { this.index = i; } translate() { return this; } dispose() { this.gone = true; } }
const made = [];
const T = {Vector3:V,Vector4:V,Color:class { constructor(c) { this.c = c; this.r = this.g = this.b = .5; } },TextureLoader:class { load(url) { const t = {url,dispose() { this.gone = true; }}; made.push(t); return t; } },
  InstancedBufferGeometry:Geometry,BufferGeometry:Geometry,BufferAttribute:Attribute,PlaneGeometry:Geometry,OctahedronGeometry:Geometry,InstancedBufferAttribute:Attribute,ShaderMaterial:class { constructor(o) { Object.assign(this,o); } dispose() { this.gone = true; } },
  Mesh:class { constructor(geometry,material) { Object.assign(this,{geometry,material}); } }};
const scene = () => ({children:[],add(o) { this.children.push(o); },remove(o) { this.children = this.children.filter(c => c !== o); }});
const eye = {x:0,y:3,z:6}, hero = {x:0,y:0,z:0};
const rowOf = (fx, name, row, i = 0) => [...fx.meshes.find(m => m.name.endsWith(name)).geometry.attributes[row].array.slice(i*4,i*4+4)];
const near4 = (a, b) => a.forEach((v,i) => assert.ok(Math.abs(v-b[i]) < 1e-5,`${a} is not ${b}`));

test('nothing is drawn until something is set, and nothing stays that is not set again', () => {
  const s = scene(), fx = createBossFx(T,s);
  fx.begin(.016,hero,eye); fx.end();
  assert.equal(fx.count().draws,0);
  fx.begin(.016,hero,eye);
  fx.ring(1,2,3,{radius:5,thick:.6,high:1.2}); fx.column(4,0,0,{radius:2.2,high:6}); fx.vortex(0,0,0,{radius:12,inner:3.9,strength:1,spin:0}); fx.jet(9,0,0,1,1); fx.lay('lane',0,0,0,{wide:4,long:32}); fx.ribbon((i,a,b) => { a.set(i,0,0); b.set(i,1,0); });
  fx.end();
  assert.equal(fx.count().draws,6);
  fx.begin(.016,hero,eye); fx.end();
  assert.equal(fx.count().draws,0);
  fx.dispose();
  assert.equal(s.children.length,0);
  assert.ok(made.every(t => t.gone));
});

test('what is drawn has the numbers it was given', () => {
  const fx = createBossFx(T,scene());
  fx.begin(.016,hero,eye);
  fx.ring(1,2,3,{radius:5,thick:.6,high:1.2,seed:2});
  fx.front(4,5,6,{yaw:1,wide:36,thick:.4,high:1.6});
  fx.column(7,0,8,{radius:2.2,high:6});
  fx.lay('lane',1,0,2,{yaw:.5,wide:4,long:32});
  fx.end();
  near4(rowOf(fx,'waves','aAt'),[1,2,3,0]); near4(rowOf(fx,'waves','aRun'),[5,1.2,.6,2]);
  near4(rowOf(fx,'waves','aAt',1),[4,5,6,1]); near4(rowOf(fx,'waves','aRun',1),[18,1.6,.4,0]);
  near4(rowOf(fx,'columns','aAt'),[7,0,8,2.2]);
  near4(rowOf(fx,'ground','aSize'),[4,32,3,0]);
  assert.match(shaders.wave.vertex,/ahead=\(q\.x-\.36\)\*high\+aRun\.z\*\.5/,'the foremost point of the crest is half the thickness ahead');
  for (let i = 0; i < 9; i++) fx.ring(0,0,0,{radius:1,thick:1,high:1});
  fx.end();
  assert.equal(fx.count().waves,WAVES);
});

test('pools hold their size, forget what is over, and never drop what is set for this picture', () => {
  for (const level of ['laptop','phone']) {
    const fx = createBossFx(T,scene(),{level}), most = LEVELS[level];
    fx.begin(0,hero,eye);
    for (let i = 0; i < 200; i++) { fx.splash('tall',i%9+4,0,-5,2,3); fx.ground('crack',i,0,0,{wide:2}); fx.stones(9,0,0,0); fx.stones(9,0,0,0,{flat:true}); fx.sparks(9,0,0,0); }
    for (let i = 0; i < 4; i++) fx.jet(8,0,i,1,1.1);
    fx.lay('wet',0,0,0,{wide:3});
    fx.begin(.05,hero,eye);
    for (let i = 0; i < 4; i++) fx.jet(8,0,i,1,1.1);
    fx.end();
    const n = fx.count();
    assert.ok(n.cards <= most.cards && n.cards > most.cards-5 && n.grounds <= most.grounds && n.stones === most.stones && n.shards === most.shards,JSON.stringify(n));
    for (let i = 0; i < 90; i++) { fx.begin(.05,hero,eye); fx.end(); }
    assert.equal(fx.count().draws,0);
  }
});

test('one move stays within the storyboard: a phone draws at most 1,500 triangles', () => {
  assert.ok(cost('phone',{waves:3,cards:12,stones:12,grounds:4}) <= 1500);
  assert.ok(cost('phone',{vortex:1,waves:1,cards:16,grounds:3}) <= 1500);
  assert.ok(cost('phone',{columns:4,cards:26,grounds:8,waves:3}) <= 1500);
  assert.ok(cost('phone',{waves:3,cards:16,shards:9,sparks:12,grounds:4}) <= 1500);
  assert.ok(cost('laptop',{waves:3,columns:4,cards:56,stones:44,sparks:44,grounds:20}) <= 6000);
});

test('water stays low beside the hero and between him and the camera', () => {
  assert.equal(capped(4,0),near.low);
  assert.equal(capped(4,near.to),4);
  assert.equal(capped(.3,0),.3);
  assert.equal(besideView(0,3,hero,eye),0,'on the way to the camera');
  assert.equal(besideView(0,-3,hero,eye),3,'behind him');
  const fx = createBossFx(T,scene());
  fx.begin(0,hero,eye);
  fx.splash('tall',.5,0,.5,3,4,{life:10});
  fx.begin(3.2,hero,eye); fx.end();
  assert.ok(rowOf(fx,'splashes','aSize')[1] <= near.low+1e-6);
});

test('the crest is uneven and broken at places, but never beside the hero', () => {
  const at = away => Array.from({length:400},(_,i) => crest(i/400*4*Math.PI,1.7,2,away,[])), far = at(20), close = at(3);
  assert.ok(Math.max(...far.map(c => c[0])) > .9 && Math.max(...far.map(c => c[0])) < 1.08,'as high as asked for');
  assert.ok(far.filter(c => c[1] > .8).length > 20 && far.filter(c => c[1] > .8).length < 160);
  assert.ok(close.every(c => c[1] === 0 && c[0] > .35));
  const turn = [0,4*Math.PI].map(t => crest(t,1.7,2,20,[])[0]);
  assert.ok(Math.abs(turn[0]-turn[1]) < 1e-9,'a ring closes');
  assert.match(shaders.wave.vertex,/smoothstep\(\.7,\.95,sin\(turn\+seed\*7\.\+\.8\*sin\(turn\*\.5\+seed\*3\.\)\)\)\*smoothstep\(4\.,7\./,'the shader breaks it at the same places');
});

test('the pattern of a ring closes: every look-up runs a whole number of pictures round it, and is as it was before the hero', () => {
  for (const turn of [0,.5,-1,1]) assert.equal(Math.abs(farSide(turn)),0);
  assert.ok(Math.abs(farSide(Math.PI)-.5) < 1e-12 && Math.abs(farSide(-Math.PI)+.5) < 1e-12);
  // No kink where it begins and none where the ends meet.
  const steep = t => (farSide(t+1e-4)-farSide(t-1e-4))/2e-4;
  assert.ok(steep(1) < 1e-3 && Math.abs(steep(Math.PI-2e-4)-steep(-Math.PI+2e-4)) < 1e-6 && Math.abs(steep(Math.PI-2e-4)-steep(Math.PI-.05)) < .01);
  assert.match(shaders.far,/k=clamp\(\(abs\(turn\)-1\.\)\/2\.14159265,0\.,1\.\); return sign\(turn\)\*k\*k\*\(\.75-\.25\*k\)/,'the shader has the same line');
  const numbers = (text, line) => text.match(line).slice(1).map(Number), whole = v => assert.ok(Math.abs(v-Math.round(v)) < 1e-4,`${v} pictures round the ring`);
  for (const [name,look,web,round] of [['wave',shaders.wave,'web',1.5915494*9],['surge',surge,'at',4.2971835]]) {
    const r = ROUND[name], text = look.fragment;
    // The numbers of the core are those of the shader.
    assert.ok(Math.abs(round*2*Math.PI-r.long) < 1e-4 && look.vertex.includes(name === 'wave' ? 'vAlong=angle*1.5915494*9.' : 'vAlong=a*4.2971835'));
    assert.deepEqual(numbers(text,/flow=vec2\([^,]*vAlong\*([.\d]+),vAlong\*([.\d]+)/),r.flow);
    assert.deepEqual(numbers(text,new RegExp(web+'=vec2\\(vAlong\\*([.\\d]+)')),[r.web]);
    assert.deepEqual(numbers(text,/slow=net\(vec2\(vAlong\*([.\d]+)/),[r.slow]);
    assert.deepEqual([...text.matchAll(new RegExp('net\\('+web+'\\*([.\\d]+)','g'))].map(m => Number(m[1])),r.webs);
    assert.deepEqual(numbers(text,/float wide=runs\(p\*vec2\(([.\d]+),([.\d]+)\)/),STROKES.wide);
    assert.deepEqual(numbers(text,/some=runs\(p\.yx\*vec2\(([.\d]+),([.\d]+)\)/),STROKES.some);
    // What the shader adds from one end to the other, on top of what the look-up runs by itself.
    const [x,y] = r.flow, {wide,some} = STROKES, adds = t => [...t.matchAll(/vec2\((-?[.\d]+),(-?[.\d]+)\)\*vFar/g)].map(m => [Number(m[1]),Number(m[2])]), ends = shaders.closes(name);
    const runs = [[x*wide[0],y*wide[1]],[x,y],[y*some[0],x*some[1]],[r.web,0],[r.slow,0],...r.webs.map(n => [r.web*n,0])], added = [...adds(ends.strokes),...adds(ends.web),...adds(ends.slow),...ends.webs.flatMap(adds)];
    assert.equal(added.length,runs.length);
    runs.forEach((share,i) => share.forEach((v,k) => { whole(v*r.long+added[i][k]); assert.ok(Math.abs(missing(v,r.long)) <= .5); }));
    assert.equal(adds(text).length,runs.length,'every look-up of the shader has its own');
    for (const t of [ends.strokes,ends.web,ends.slow,...ends.webs]) assert.ok(text.includes(t));
  }
});

test('a wave throws spray and leaves foam, a pillar bursts at its top; with reduced motion they stand alone', () => {
  for (const calm of [false,true]) {
    const fx = createBossFx(T,scene(),{calm});
    fx.begin(.5,{x:0,y:0,z:40},eye); fx.ring(0,0,-20,{radius:12,thick:.6,high:1.2}); fx.end();
    assert.equal(fx.count().cards > 5,!calm);
    assert.deepEqual([fx.count().grounds,rowOf(fx,'ground','aSize')[2]],[1,6]);
    fx.begin(.5,{x:0,y:0,z:40},eye); fx.column(0,0,-20,{radius:2.2,high:6}); fx.end();
    assert.equal(fx.count().cards > 5,!calm);
  }
});

test('a slab shelters only what stands behind it, from a ring and from a front', () => {
  const slabs = [{x:12,z:0,half:1,on:true}], ring = {x:0,z:0}, front = {dx:1,dz:0,x:0,z:0};
  assert.equal(sheltered(slabs,13,0,ring),true);
  assert.equal(sheltered(slabs,11,0,ring),false,'before it');
  assert.equal(sheltered(slabs,13,1.6,ring),false,'beside it');
  assert.equal(sheltered(slabs,12.1+LEE,0,ring),false,'too far behind');
  assert.equal(sheltered(slabs,13,.9,front),true);
  assert.equal(sheltered(slabs,11,.9,front),false);
  assert.equal(sheltered([{...slabs[0],on:false}],13,0,ring),false);
  assert.match(shaders.wave.vertex,new RegExp(`along<start\\+${LEE}`),'the drawn wave uses the same reach');
});

test('a splash rises quickly, sinks and is gone; its pictures lie inside the sheet', () => {
  const at = k => splashAt(k,[]);
  assert.ok(at(.3)[1] > .9 && at(0)[1] < .2 && at(1)[1] < .6);
  assert.deepEqual([at(.4)[2],at(1)[2],at(.4)[3],at(.6)[3]],[0,1,0,1]);
  for (const [x,y,w,h] of [...Object.values(CELLS).flat(),...PUFFS]) assert.ok(x >= 0 && y >= 0 && x+w <= 1 && y+h <= 1);
});

test('reduced motion: half the wave stays, no stones, no sparks, a still vortex', () => {
  const fx = createBossFx(T,scene(),{calm:true});
  fx.begin(.016,hero,eye);
  fx.stones(9,0,0,0); fx.sparks(9,0,0,0); fx.vortex(0,0,0,{radius:9,inner:3,strength:1,spin:4}); fx.ribbon(() => {});
  fx.end();
  const n = fx.count(), whirl = fx.meshes.find(m => m.name.endsWith('vortex')).material.uniforms;
  assert.deepEqual([n.stones,n.sparks,n.ribbons,whirl.uSpin.value],[0,0,1,0]);
  assert.equal(whirl.uCalm.value,1);
});

test('pictures stay small, and the module makes no rings of light', () => {
  for (const name of ['splash','foam','ground']) assert.ok(statSync(new URL(`../art/${name}.webp`,import.meta.url)).size <= 500_000);
  assert.equal(PATH,12);
  const text = ['../boss-fx.js','../boss-fx-core.js','../shaders.js','../README.md'].map(f => readFileSync(new URL(f,import.meta.url),'utf8')).join('');
  assert.doesNotMatch(text,new RegExp(['魔','法'].join('')+'|'+['咒','語'].join('')));
});
