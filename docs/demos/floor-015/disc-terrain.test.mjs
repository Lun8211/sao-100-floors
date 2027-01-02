// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { field, FIELD_N } from './disc/field.js';

const lib = new URL('../floor-041/three.module.min.js',import.meta.url).href;
registerHooks({resolve:(name,ctx,next)=>next(name==='three' ? lib : name,ctx)});
const { PerspectiveCamera } = await import(lib);
const { DiscTerrain } = await import('./disc/terrain.js');

test('terrain reuses unchanged patches and invalidates on eye, lens and LOD changes', () => {
  // Flat field, actual quadtree. No WebGL context needed.
  const previous=field.H;
  field.H=new Float32Array(FIELD_N*FIELD_N);
  let ground;
  try { ground=new DiscTerrain(null,{},{}); } finally { field.H=previous; }
  const camera=new PerspectiveCamera(56,1.6,.1,2600);
  camera.position.set(1555,72,500);
  camera.lookAt(1555,0,-100);
  const visit=ground._visit;
  let visits=0;
  ground._visit=function(...args){ visits++; return visit.apply(this,args); };
  ground.update(camera);
  assert.ok(ground.count>0 && visits>0);
  const version=ground.attr.version;
  visits=0;
  ground.update(camera);
  assert.equal(visits,0);
  camera.position.x+=1e-7;
  ground.update(camera);
  assert.ok(visits>0);
  assert.equal(ground.attr.version,version);
  assert.equal(ground.u.uEye.value.x,camera.position.x);
  camera.fov=32;
  camera.updateProjectionMatrix();
  ground.update(camera);
  assert.equal(ground.attr.version,version+1);
  ground.lod=4;
  ground.update(camera);
  assert.equal(ground.attr.version,version+2);
  camera.position.z-=400;
  ground.update(camera);
  assert.equal(ground.attr.version,version+3);
  assert.equal(ground.geo.instanceCount,ground.count);
  assert.equal(ground.attr.updateRanges[0].count,ground.count*4);
});

test('a cliff stays drawn when seen from above its foot', () => {
  // Real slope of the south shore: each cell is 19 m higher than the last, so a patch edge starts far below its own first cell
  const previous=field.H, H=new Float32Array(FIELD_N*FIELD_N), first=Math.floor((-622+4300)/4.19921875);
  for (let j=0;j<FIELD_N;j++) H.fill(Math.max(-6,Math.min(140,(j-first)*19)),j*FIELD_N,(j+1)*FIELD_N);
  field.H=H; let ground;
  try { ground=new DiscTerrain(null,{},{}); } finally { field.H=previous; }
  const L=ground.levels.at(-1), S=Math.sqrt(L.lo.length), k=FIELD_N/S;
  for (let b=1;b<S-1;b++) for (const i of [0,k-1]) for (const side of [-1,1]) {
    const row=b*k+i, next=Math.floor(row/k)===Math.floor((row+side)/k)?row:row+side, edge=(H[row*FIELD_N]+H[next*FIELD_N])/2;
    assert.ok(L.lo[b*S]<=edge && L.hi[b*S]>=edge, `patch row ${b}`);
  }
});

test('the rock face used by the camera is the one the shader draws', async () => {
  const { ramp, reliefMask, vn3, castCliff, shown } = await import('./disc/cliff.js');
  const { readFileSync } = await import('node:fs'), glsl=readFileSync(new URL('./disc/terrain.js',import.meta.url),'utf8');
  for (const part of ['sqrt(a1) * 8.0','sqrt(a2) * 3.2','led * 1.7','- 7.6']) assert.ok(glsl.includes(part), `${part} changed in terrain.js: update cliff.js too`);
  assert.equal(ramp(0,1,0.5),0.5); for (let i=0;i<200;i++) { const v=vn3(i*3.7,i*1.3,-i*2.1); assert.ok(v>=0&&v<=1); }
  // A 60 degree wall running east-west
  const keep=[field.H,field.C,field.relief], N=FIELD_N, H=new Float32Array(N*N), d=new Uint8Array(N*N*4), cell=8600/N, z0=2000;
  for (let j=0;j<N;j++) H.fill(Math.max(0,Math.min(200,((j+.5)*cell-4300-z0)*1.8)),j*N,(j+1)*N);
  for (let j=1;j<N-1;j++) { const g=(H[(j+1)*N]-H[(j-1)*N])/(2*cell), l=Math.hypot(g,1); for (let i=0;i<N;i++) { const k=(j*N+i)*4; d[k]=128; d[k+1]=(-g/l*.5+.5)*255; d[k+3]=255; } }
  field.H=H; reliefMask(H,d); field.C=new Uint8Array(N*N*4); field.relief=d;
  try {
    const v=[0,0,0]; shown(300,z0+40,v); assert.ok(Math.abs(v[2]-z0-40)<9);
    const hit=castCliff({x:300,y:50,z:z0-20},{x:0,y:0,z:1},90); assert.ok(hit>30 && hit<62, `hit at ${hit}`);
    assert.equal(castCliff({x:300,y:50,z:z0-20},{x:0,y:0,z:-1},90),Infinity);
    const mid=Math.floor((z0+50+4300)/cell), top=Math.floor((z0+110+4300)/cell); assert.ok(d[(mid*N+1100)*4+3]>200 && d[(top*N+1100)*4+3]<90, 'the lip is calmer than the wall');
  } finally { [field.H,field.C,field.relief]=keep; }
});
