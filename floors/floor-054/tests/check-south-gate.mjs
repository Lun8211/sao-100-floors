// MIT · ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../docs/demos/floor-041/three.module.min.js';
import {southGate,gateLamp} from '../../../docs/demos/floor-054/south-gate.js';

function collect(){
  const bounds=new T.Box3(),parts=new Set(),lights=[],facets=[];
  let count=0,samples=0,section;
  function point(p){
    assert.equal(p.length,3);assert.ok(p.every(Number.isFinite));
    bounds.expandByPoint(new T.Vector3(...p));
  }
  function block(x,y,z,w,h,d,rx=0,ry=0,rz=0){
    assert.ok([w,h,d].every(n=>n>0));
    const shape=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3(w,h,d));
    shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')));
    bounds.union(shape.translate(new T.Vector3(x,y,z)));
  }
  southGate({
    lights,part(name){section=name;parts.add(name)},
    rand(){return (samples++%5)/5},
    groundShadow(){},
    box(t,c,...args){block(...args);count+=12},
    drum(t,c,x,y,z,w,h,style,rx){block(x,y,z,w,h,w,rx);count+=style==='cone'?24:40},
    strut(t,c,a,b,w,d=w){
      assert.notDeepEqual(a,b);
      for(const p of [a,b])block(...p,w+d,w+d,w+d);
      count+=12;
    },
    face(t,c,p,uv,wind,shade){
      assert.ok([3,4].includes(p.length));
      p.forEach(point);
      for(const attr of [uv,wind,shade])if(attr){
        assert.equal(attr.length,p.length);
        assert.ok(attr.flat().every(Number.isFinite));
      }
      for(let j=1;j<p.length-1;j++){
        const tri=[p[0],p[j],p[j+1]].map(a=>new T.Vector3(...a));
        assert.ok(new T.Triangle(...tri).getArea()>1e-9,'zero area in '+section+' '+t);
      }
      count+=p.length-2;
      facets.push({section,t,p,uv,wind});
    }
  });
  return {bounds,parts,lights,facets,count,samples};
}
const scene=collect();

test('南門分件留在 z=14 南界外，保留原拱石的隨機取樣數及兩翼空間',t=>{
  const {bounds,parts,count,samples}=scene;
  assert.deepEqual([...parts],['masonry','leaves','fanlight','portal','towers','lanterns','roofs','vanes']);
  assert.equal(samples,20,'changing the seed advances the cliffs and petals');
  assert.ok(bounds.min.z>16.8 && bounds.max.z<24);
  assert.ok(bounds.min.y>=-1e-6 && bounds.max.y<16.5);
  assert.ok(bounds.min.x>-9 && bounds.max.x<9);
  assert.ok(count<21000);
  t.diagnostic(count+' gate triangles, excluding contact shadows and wings');
});

test('半圓花窗頂端和側瓣接縫都有玻璃承接，沒有露天空的橫縫',()=>{
  const panels=scene.facets.filter(f=>f.section==='fanlight'&&f.t==='glow');
  // Project the glass into the plane of the doorway, including the lead seam overlaps.
  const triangles=panels.flatMap(({p})=>p.slice(2).map((v,i)=>
    new T.Triangle(...[p[0],p[i+1],v].map(([x,y])=>new T.Vector3(x,y,0)))));
  const probe=new T.Vector3();
  for(let i=0;i<79;i++)for(const r of [.55,1.26,1.88,2.46,2.96,3.19,3.37]){
    const a=(i+.5)*Math.PI/79;
    probe.set(r*Math.cos(a),4.54+r*Math.sin(a),0);
    assert.ok(triangles.some(t=>t.containsPoint(probe)),probe.toArray().join(','));
  }
});

test('門板順紋切料，旗幟頂邊固定、下緣在挑樓前，門燈光暈與玻璃同心',()=>{
  const planks=scene.facets.filter(({section,t,p})=>section==='leaves'&&t==='wood'&&Math.abs(p[0][0]-p[2][0])>.3);
  assert.equal(planks.length,16);
  for(const {uv,p} of planks){
    assert.ok(p[1][1]-p[0][1]>4 && uv[1][0]-uv[0][0]>2 && uv[1][1]===uv[0][1]);
  }
  const flag=scene.facets.filter(f=>f.t==='banner');
  assert.ok(flag.length);
  for(const {p,wind} of flag)p.forEach(([x,y,z],i)=>{
    if(y>6.45)assert.equal(wind[i],0);
    assert.ok(y>3.85 && Math.abs(x)<5.36 && z+wind[i]<18.12);
  });
  assert.equal(scene.lights.length,2);
  for(const s of [-1,1]){
    const glass=scene.facets.filter(f=>f.section==='lanterns' && f.t==='glow' && f.p[0][0]*s>0);
    const center=new T.Box3().setFromPoints(glass.flatMap(f=>f.p.map(p=>new T.Vector3(...p)))).getCenter(new T.Vector3());
    const [x,y,z]=scene.lights.find(p=>s*p[0]>0);
    assert.ok(center.distanceTo(new T.Vector3(x,y,z+.225))<1e-6);
    assert.deepEqual([Math.abs(x),y,z+.225],gateLamp);
  }
});
