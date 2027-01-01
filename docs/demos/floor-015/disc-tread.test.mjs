// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const lib = new URL('../floor-041/three.module.min.js',import.meta.url).href;
registerHooks({resolve:(name,ctx,next)=>next(name==='three' ? lib : name,ctx)});
const { Vector4 } = await import(lib);
const { Tread, recover, BODIES, TRAIL, NONE } = await import('./disc/tread.js');
const fresh = () => new Tread(Array.from({length:BODIES+TRAIL},()=>new Vector4(0,0,0,NONE)));
const walk = (t,from,to,speed,fps=60) => { for (let s=from;s<to;s+=1/fps) t.update({x:s*speed,y:5,z:0},s); };

test('grass lies flat underfoot, springs back just past upright and comes to rest without a jump',()=>{
  assert.equal(recover(0),1);
  assert.ok(recover(.4)>.3 && recover(.4)<.8);
  let low=0, step=0;
  for (let a=0;a<2;a+=1/60) { low=Math.min(low,recover(a)); step=Math.max(step,Math.abs(recover(a)-recover(a+1/60))); }
  assert.ok(low<-.02 && low>-.25, `overshoot ${low}`);
  assert.ok(step<.08, `largest change in one frame ${step}`);
  assert.ok(Math.abs(recover(1.55))<1e-9);
});

test('the path behind a runner stays pressed without gaps and the oldest mark has recovered before it is dropped',()=>{
  const t=fresh(); walk(t,0,4,12.6);
  const trail=t.slots.slice(BODIES);
  assert.ok(trail.every(p=>p.w>NONE));
  for (let i=1;i<trail.length;i++) assert.ok(trail[i-1].x>=trail[i].x && trail[i-1].x-trail[i].x<3.2);
  assert.ok(Math.abs(trail.at(-1).w)<.06, `last mark ${trail.at(-1).w}`);
});

test('a jump across the map leaves no pressed line between the two places',()=>{
  const t=fresh(); walk(t,0,2,8);
  t.update({x:900,y:5,z:40},2.02);
  for (const p of t.slots.slice(BODIES)) assert.ok(p.w===NONE || p.x===900);
});

test('people nearby press the grass too and a missing one frees the place',()=>{
  const t=fresh(), p={x:0,y:0,z:0};
  t.update(p,0,[{x:1,y:0,z:2}]);
  assert.deepEqual([t.slots[1].x,t.slots[1].z],[1,2]); assert.equal(t.slots[2].w,NONE);
  t.update(p,.1,[]); assert.equal(t.slots[1].w,NONE);
});

test('no plant on land sways by itself',()=>{
  for (const f of ['disc/flora.js','disc/crowns.js','world-flora.js']) assert.doesNotMatch(readFileSync(new URL(f,import.meta.url),'utf8'),/uWind|sin\(\s*uTime/,f);
});

test('turf and the ground below it carry the mark that keeps the contact shade from speckling between blades',async()=>{
  const { bladeClump, TURF_MARK } = await import('./disc/blades.js');
  assert.match(TURF_MARK('1.0'),/gl_FragColor\.a = 1\.0 - 0\.5/);
  const src=f=>readFileSync(new URL(f,import.meta.url),'utf8');
  for (const f of ['disc/flora.js','disc/terrain.js','world-flora.js']) assert.match(src(f),/'#include <opaque_fragment>', TURF_MARK\(/,f);
  assert.match(src('world-post.js'),/ao = mix\(ao, max\(ao, 0\.90\), turf\)/);
  const g=bladeClump(26,.4), a=g.attributes.aV, p=g.attributes.position;
  assert.equal(p.count,26*5); assert.equal(g.index.count,26*9);
  for (let i=0;i<p.count;i+=5) { assert.equal(a.getZ(i),-a.getZ(i+1)); assert.equal(a.getZ(i+4),0); assert.equal(p.getY(i),0); }
});
