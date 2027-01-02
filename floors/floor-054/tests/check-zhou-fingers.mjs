// MIT · ai_assisted: true · human_reviewed: true
import {register} from 'node:module';
import assert from 'node:assert/strict';
const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx)}
`));
const T=await import('three');
const {fitHilt}=await import('../../../docs/demos/floor-054/rain-gloves.js');
const {articulate,gloves,gripSpecs}=await import('../../../docs/demos/floor-054/knight-hands.js');

// Each hand is a separate connected component. Filter adjacent faces that
// intentionally share a vertex before testing surface crossings.
for(const rain of [false,true])for(const ball of [false,true])for(const right of [false,true]){
const all=new T.Group(),links={};
function bone(parent,name,x,y,z){
 let b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);links[name]=b;return b;
}
const limbs=[-1,1].map(s=>({s,hand:bone(all,(s===1?'Left':'Right')+'Hand',(ball?(rain?.182:.190):.258)*s,ball?.847:.868,ball?0:.035)}));
const pose=articulate(limbs,bone,ball,rain);
all.updateMatrixWorld(true);
const inv=Object.fromEntries(Object.entries(links).map(([n,b])=>[n,b.matrixWorld.clone().invert()]));
let g,tw;
gloves((m,mat,w)=>{g=m;tw=w},ball,rain);

// Flood-fill the hand mesh. Separate, overlapping digits are a regression.
const half=g.attributes.position.count/2,offset=right?0:half;
const linksByVertex=Array.from({length:half},()=>new Set());
const start=right?0:g.index.count/2;
for(let k=start;k<start+g.index.count/2;k+=3){
 const tri=[0,1,2].map(i=>g.index.getX(k+i)-offset);
 for(const id of tri)for(const other of tri)linksByVertex[id].add(other);
}
const seen=new Set([0]);
for(const id of seen)for(const next of linksByVertex[id])seen.add(next);
assert.equal(seen.size,half,'Finger detached from the palm');
const carry=rain&&!ball?fitHilt(g):null;
let checks=0,fail=0;
function stats(mode) {
  carry?.(!!mode.weapon);
  pose(mode);all.updateMatrixWorld(true);
  const points=[];
  const off=right?0:g.attributes.position.count/2;
  for(let i=off;i<off+g.attributes.position.count/2;i++){
    const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i);
    const w=tw(0,0,0,i);const v=new T.Vector3();
    if(typeof w==='string')v.copy(p);
    else for(const [n,k] of Object.entries(w))v.addScaledVector(p.clone().applyMatrix4(inv[n]).applyMatrix4(links[n].matrixWorld),k);
    points.push(v.sub(limbs[right?0:1].hand.position).multiplyScalar(1000));
  }
  const cut=g.index.count/2;
  const tris=[];
  for(let n=right?0:cut;n<(right?1:2)*cut;n+=3){
    const ids=[0,1,2].map(j=>g.index.array[n+j]-off);
    const p=ids.map(i=>points[i]);
    const b=new T.Box3().setFromPoints(p);
    tris.push({ids,p,b,name:n/3});
  }
  const result={},ray=new T.Ray(),hit=new T.Vector3();
  function touch(a,b){
   for(let i=0;i<3;i++){
    const p=a.p[i], q=a.p[(i+1)%3];
    ray.origin.copy(p);ray.direction.subVectors(q,p).normalize();
    if(ray.intersectTriangle(...b.p,false,hit)&&p.distanceToSquared(hit)<p.distanceToSquared(q))return true;
   }
   return false;
  }
  for(let i=0;i<tris.length;i++)for(let j=i+1;j<tris.length;j++){
    const a=tris[i],b=tris[j];
    if(!a.b.intersectsBox(b.b)||a.ids.some(k=>b.ids.includes(k)))continue;
    if(touch(a,b)||touch(b,a)){
      const key=a.name+'-'+b.name;
      result[key]=(result[key]||0)+1;
    }
  }
  checks++;if(Object.keys(result).length){fail++;console.log(mode,result);}
}
for(let i=0;i<=10;i++) {
  let t=i/10;
  if(!rain&&!ball&&!right)stats({shield:true,grip:t});
  if(rain&&!ball&&right)stats({shield:false,weapon:true,grip:t});
  stats({shield:false,grip:t,time:t*6});
  stats({shield:false,open:t,time:t*6});
  stats({shield:false,open:1-t,grip:.4*t,time:t*6});
}
console.log(rain?"Rain":"Zhou",ball?"ball":"battle", right?"right":"left", {checks,fail,triangles:g.index.count/3});
if(fail)process.exitCode=1;
}
