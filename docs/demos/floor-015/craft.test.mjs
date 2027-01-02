// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { field,siteAt } from './disc/field.js';
import { markOf, mountFor, standardsPack } from './disc/standards.js';
import { fittings } from './disc/harbor-fittings.js';
import { roofCaps } from './disc/metalwork.js';
import { KIT_INDEX as K } from './disc/kit-layers.js';
import { rockGrid,rockSeed,spacing,selectRocks } from './disc/rock-cells.js';

const data = n=>JSON.parse(readFileSync(new URL('./disc/data/'+n+'.json',import.meta.url)));
const meta = data('meta');

test('every named area has a mark and a real mounting point',()=>{
  field.meta=meta;
  const p=data('place'), anchors=new Set();
  for (const [k,x,,z] of p.inst) {
    const id = siteAt(x,z);
    const a = mountFor(id,p.names[k],0);
    if (a) {
      assert.ok(a.size>0 && a.y>0);
      assert.equal(mountFor(id,p.names[k],a.limit),null);
      anchors.add(id);
    }
  }
  for (const k of Object.keys(meta.scenes)) {
    if (data('scene_'+k).i.some(([n])=>n==='lamp_post')) anchors.add(k);
  }
  assert.deepEqual([...anchors].sort(),Object.keys(markOf).sort());
  const pack=standardsPack();
  assert.equal(pack.items.length,2*new Set(Object.values(markOf)).size);
  for (const item of pack.items) {
    const m=fittings(item,true,pack.views);
    assert.ok(m.indices.every(i=>i>=0 && i<m.vertices.length));
    assert.ok(m.vertices.every(v=>v.normal.every(Number.isFinite)));
    assert.ok(m.vertices.some(v=>v.layer===K.canvas && v.normal[2]>0));
    assert.ok(m.vertices.some(v=>v.layer===K.canvas && v.normal[2]<0));
    assert.ok(m.vertices.some(v=>v.layer===K.bronze));
    assert.deepEqual(m,fittings(item,false,pack.views));
  }
});

test('ridge detection joins split spans and leaves the internal tile seam bare',()=>{
  const P=[],N=[],L=[],I=[];
  for (let x=1;x<=5;x+=2) for (let j=0;j<3;j++) {
    P.push(x*1000,2000+j*1000,1000+j*1000,0);
    N.push(0,90,-90,0); L.push(K.roof_slate,0,0,0);
  }
  for (const k of [0,1,3,4]) I.push(k,k+1,k+3,k+1,k+4,k+3);
  const faces=[];
  const item={v0:0,i0:0,ni:I.length,sc:65.535,ext:[6000,6000,6000],off:[0,0,0]};
  roofCaps(item,[P,N,null,null,L,I],{face:(l,...v)=>faces.push(...v)});
  assert.ok(faces.some(([x,y])=>x<1.3 && y>4));
  assert.ok(faces.some(([x,y])=>x>4.7 && y>4));
  assert.ok(faces.every(([,y])=>Math.abs(y-3)>.8));
});

// Independent uint arithmetic matches GLSL, including negative map coordinates.
function glSeed(x,z) {
  const mask=0xffffffffn;
  let n=((BigInt(x)+68467n)*374761393n+(BigInt(z)+68467n)*668265263n)&mask;
  n=((n^(n>>13n))*1274126177n)&mask;
  return Number((n^(n>>16n))&mask);
}

test('rock preselection preserves every potentially visible cell and quality prefix',()=>{
  const order=new Float32Array(rockGrid**2*2);
  for(let i=0;i<order.length/2;i++){
    const j=(i*113)%8100;
    order[2*i]=j%90;order[2*i+1]=Math.floor(j/90);
  }
  for (const [cx,cz,y,q] of [[-910,830,64,1],[104,-267,19.3,.8],[0,-1,-5,.45],[1,0,21.01,.8]]) {
    const out=new Float32Array(order.length), count=Math.floor(q*8100);
    const n=selectRocks(order,count,out,cx,cz,()=>y);
    assert.ok(n<count);
    const ids=new Set();
    for (let i=0;i<n;i++) ids.add(out[i*2]+90*out[i*2+1]);
    assert.equal(ids.size,n);
    for(let i=0;i<count;i++) {
      const u=order[2*i],v=order[2*i+1];
      const x=u+90*Math.floor((cx-u)/90+.5),z=v+90*Math.floor((cz-v)/90+.5);
      const seed=glSeed(x,z);
      assert.equal(rockSeed(x,z),seed);
      const rx=(seed&255)/255,rz=((seed>>>8)&255)/255;
      const maxDensity=y<=-3.5 ? 0 : y>=21 ? .335 : .935;
      for (const f of [0,.499,.999]) {
        const d=Math.hypot(x+rx-cx-f,z+rz-cz-(1-f))*spacing;
        if (rx<=maxDensity && d<.98*153) assert.ok(ids.has(u+90*v));
      }
    }
  }
});
