// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { field, FIELD_N, DISC_R } from './disc/field.js';
import { stitchSections } from './disc/rock-seams.js';
import { canopyCells } from './disc/canopy.js';
import { protectEdges } from './disc/rock-profile.js';
import { sceneCliffs, castSceneCliffs } from './disc/scene-cliffs.js';
import { KIT_INDEX } from './disc/kit-layers.js';
import { seatPans, panBase, deepenPan } from './disc/salt-terrace.js';

const lib=new URL('../floor-041/three.module.min.js',import.meta.url).href;
registerHooks({resolve:(s,ctx,next)=>next(s==='three'?lib:s,ctx)});
const { PerspectiveCamera }=await import(lib);
const { DiscTerrain }=await import('./disc/terrain.js');
const { buildTree }=await import('./disc/flora.js');

test('the perimeter closes at the UV seam and all chords stay inside the water skirt', async () => {
  const { perimeterGeometry } = await import('./disc/perimeter.js');
  const g=perimeterGeometry();
  const p=g.attributes.position, stride=g.parameters.radialSegments+1;
  for (let i=0; i<p.count; i++) {
    if (i%stride===0) {
      assert.ok(Math.abs(p.getX(i)-p.getX(i+stride-1))<.001);
      assert.ok(Math.abs(p.getZ(i)-p.getZ(i+stride-1))<.001);
      continue;
    }
    const x=p.getX(i), z=p.getZ(i);
    assert.ok(Math.hypot(x,z)<DISC_R-1);
    assert.ok(Math.hypot((x+p.getX(i-1))*.5,(z+p.getZ(i-1))*.5)>DISC_R-5);
  }
  g.dispose();
});

test('salt pans keep a flat walkable bed clear of the shore and retain their waterline', () => {
  const pan=[0,0,1,0,0,1], prop=[1,1,0,16,0,1];
  const h=(x,z)=>x<1 ? 1+z*.02 : 12;
  seatPans({names:['pan_low','boulder'],inst:[pan,prop]},h);
  assert.deepEqual(prop,[1,1,0,16,0,1]);
  assert.ok(pan[1]+4.85*pan[5]<1);
  const base=panBase();
  assert.equal(base.c.length,4);
  for (const v of base.w.flat()) assert.equal(v[1],.12);
  const part={off:[0,-.2,0],ext:[1,600,1],sc:65.535,nv:3};
  const positions=Uint16Array.of(0,0,0,0,0,320,0,0,0,600,0,0);
  deepenPan(part,positions,0);
  assert.ok(part.off[1]<-2);
  assert.ok(Math.abs(part.off[1]+positions[5]*.001-.12)<1e-6);
  assert.ok(Math.abs(part.off[1]+positions[9]*.001-.4)<1e-6);
});

test('camera hits the rotated overhang and its turf cap after upload, ignoring timber and far proxies', () => {
  // Local wall z=0, cap y=12. Cross three grid cells with a single face.
  const vertices = [[0,0,0],[24,0,0],[0,12,0], [0,12,0],[24,12,0],[0,12,16],
    [0,0,2],[24,0,2],[0,12,2], [0,0,3],[24,0,3],[0,12,3]];
  const position = {array:Uint16Array.from(vertices.flatMap(p=>[...p,0]))};
  const aKit = {array:Uint8Array.from(vertices.flatMap((_,i)=>
    [KIT_INDEX[['cliff_pale','grass_turf','timber_dark','cliff_dark'][i/3|0]],0,0,0]))};
  const index = {array:Uint32Array.from([0,0,0,...vertices.keys()])};
  const part = {off:[-10,0,0],sc:65535,lods:[null,{start:12,count:9}]};
  const models = new Map([['plaza', {kit1:part,'far-kit1':{...part,lods:[{start:48,count:3}]}}]]);
  const shell = sceneCliffs({models,geometry:{attributes:{position,aKit},index}},[400,32,-600,Math.PI/2]);
  index.array = position.array = aKit.array = null;
  assert.equal(shell.faces,2);
  const cast=(x,y,z,dx,dy,dz,far=20)=>castSceneCliffs(shell,{x,y,z},{x:dx,y:dy,z:dz},far);
  assert.equal(cast(405,3,-601,-1,0,0),5);
  assert.equal(cast(395,3,-601,1,0,0),5);
  assert.equal(cast(405,3,-601,-1,0,0,4),Infinity);
  assert.equal(cast(404,19,-597,0,-1,0),7);
  assert.equal(cast(405,10,-612,-1,0,0),Infinity);
  assert.equal(cast(405,3,-603,0,0,1),Infinity);
});

test('steep neighbouring terrain patches agree at every shared edge and retain full coverage',()=>{
  const H=new Float32Array(FIELD_N**2), previous=field.H;
  for(let z=0;z<FIELD_N;z++) H.fill(z%18<9?2:144,z*FIELD_N,(z+1)*FIELD_N);
  field.H=H;
  let terrain;
  try {terrain=new DiscTerrain(null,{},{});} finally {field.H=previous;}
  const camera=new PerspectiveCamera(68,1.7,.1,11000);
  // Inspect the complete quadtree, even patches behind the lens.
  terrain._f.intersectsBox=()=>true;
  for(const lod of [4,4.6,6.5]) for(const [x,z] of [[405,-623],[804,3777],[-2077.4,1],[1751,1161]]) {
    camera.position.set(x,30,z);
    terrain.lod=lod;
    terrain.update(camera);
    assert.ok(terrain.count<terrain.nodes.length/4);
    const sides=new Map();
    const edge=(start,axis,fixed,length,range)=>{
      const key=axis+':'+fixed;
      if(!sides.has(key))sides.set(key,[]);
      const points=[];
      for(let i=0;i<=16;i++){
        const along=start+length*i/16;
        const d=Math.hypot(along-(axis?z:x),fixed-(axis?x:z));
        const low=terrain.u.uMorphStart.value;
        let f=Math.min(1,Math.max(0,(d/range-low)/(.99-low)));
        f=f*f*(3-2*f);
        points.push(along-(i%2)*length/16*f);
      }
      const other=sides.get(key);
      for(const b of other) {
        const lo=Math.max(start,b[0]),hi=Math.min(start+length,b[16]);
        if(lo>=hi)continue;
        const clipped=a=>[...new Set(a.filter(v=>v>=lo && v<=hi))];
        assert.deepEqual(clipped(points),clipped(b));
      }
      other.push(points);
    };
    for(let i=0;i<terrain.count*4;i+=4) {
      const [a,b,s,r]=terrain.nodes.subarray(i,i+4);
      edge(a,0,b,s,r);edge(a,0,b+s,s,r);
      edge(b,1,a,s,r);edge(b,1,a+s,s,r);
    }
    assert.ok(sides.size>30 && terrain.nodes[0]>=-DISC_R);
  }
});

test('relief at a cliff foot is damped without flattening the interior or exceeding the authored mask',()=>{
  const n=24, h=new Float32Array(n*n), d=new Uint8Array(n*n*4).fill(255);
  for(let j=0;j<n;j++) h.fill(Math.max(0,j-7)*10,j*n,(j+1)*n);
  const alpha=j=>4*(j*n+11)+3;
  d[alpha(13)]=60;
  protectEdges(h,d,n,4);
  assert.equal(d[alpha(7)],0);
  assert.equal(d[4*(n*12+1)+3],0);
  assert.ok(d[4*(n*12+2)+3]<d[alpha(12)]);
  assert.equal(d[alpha(12)],255);
  assert.equal(d[alpha(13)],60);
  assert.ok(d.every((v,i)=>i%4===3 || v===255));
});

test('close trees ground their flared roots and all species have valid lower detail meshes',()=>{
  for(let s=0;s<4;s++)for(const lod of [0,1]){
    const tree=buildTree(s,lod), p=tree.attributes.position;
    assert.ok(tree.index.array.every(v=>v<p.count));
    assert.ok(Object.values(tree.attributes).every(a=>a.array.every(Number.isFinite)));
    if(!lod){
      let roots=0;
      for(let i=0;i<p.count;i++)if(p.getY(i)<-.2 && Math.hypot(p.getX(i),p.getZ(i))>.33)roots++;
      assert.ok(roots>=15);
    }
  }
});

test('the two forest rings cover their blend ranges within the original instance budgets',()=>{
  const near=canopyCells(212,false), far=canopyCells(262,true);
  assert.equal(near.length,3*212*212);
  assert.ok(far.length<=3*262*262);
  const coords=new Set();
  for(let i=0;i<far.length;i+=3)coords.add(far[i]+','+far[i+1]+','+far[i+2]);
  assert.equal(coords.size,far.length/3);
  for(let layer=0;layer<2;layer++) {
    const radius=(layer ? 1510 : 3096)/24 + Math.SQRT2;
    for(let z=-131;z<=131;z++)for(let x=-131;x<=131;x++){
      if(Math.hypot(x,z)<=radius)assert.ok(coords.has(x+','+z+','+layer));
    }
  }
});

test('gorge sections meet exactly across UV splits without welding unrelated nearby ledges',()=>{
  const part=(points,index)=>({
    attributes:{position:{array:new Float32Array(points.flat())}},index:{array:index}
  });
  const a=part([[0,1,0],[1,1,0],[0,2,0],[1,1,0]],[0,1,2]);
  const b=part([[1.007,1,.002],[0,.999,.001],[0,0,0]],[0,1,2]);
  const ledge=part([[0,1,.01],[4,1,0],[5,2,1]],[0,1,2]);
  const original=ledge.attributes.position.array.slice();
  assert.equal(stitchSections([a,b,ledge]),1);
  const p=a.attributes.position.array,q=b.attributes.position.array;
  assert.deepEqual(p.slice(0,3),q.slice(3,6));
  assert.deepEqual(p.slice(3,6),q.slice(0,3));
  assert.deepEqual(p.slice(9,12),q.slice(0,3));
  assert.deepEqual(ledge.attributes.position.array,original);
  assert.deepEqual(a.index.array,[0,1,2]);
});

test('a camera ray hits an undistorted wall even when nearby relief is completely suppressed',async()=>{
  const {castCliff}=await import('./disc/cliff.js');
  const {CELL,DISC_R}=await import('./disc/field.js');
  const {H,C,relief}=field;
  const N=FIELD_N;
  field.H=new Float32Array(N*N);
  field.C=new Uint8Array(N*N*4);
  field.relief=new Uint8Array(N*N*4);
  const wall=1500;
  try {
    for(let j=0;j<N;j++) field.H.fill(Math.max(0,Math.min(120,40+(j-wall)*CELL*2)),j*N,(j+1)*N);
    for(let k=0;k<N*N;k++) {
      field.relief[4*k]=128;
      field.relief[4*k+1]=14;
    }
    const z=(wall+.5)*CELL-DISC_R;
    const hit=castCliff({x:40,y:40,z:z-8},{x:0,y:0,z:1},16);
    assert.ok(Math.abs(hit-8)<.01,'flat relief must retain the wall');
    field.relief=new Uint8Array(N*N*4).fill(127);
    field.H.fill(0);
    assert.equal(castCliff({x:40,y:40,z:z-8},{x:0,y:0,z:1},16),Infinity);
  } finally {
    Object.assign(field,{H,C,relief});
  }
});
