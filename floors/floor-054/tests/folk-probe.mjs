// MIT · ai_assisted: true · human_reviewed: true
// Shared by the check-folk*.mjs tests: the real actors with only painting
// stubbed, their skinned vertices per named part, and contact measurements.
// A part is what folk.js lists in root.userData.folkParts.
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export const root=process.argv[2]&&!process.argv[2].startsWith('-')?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../../',import.meta.url);
export const demo=new URL('docs/demos/floor-054/',root);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const ink=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
globalThis.location??=new URL('http://localhost/?practice=1');
export const T=await import('three');
export const load=name=>import(new URL(name,demo));

// Visible triangles, as the budget in 02-MODELING.md counts them.
export function triangles(parent){
  let n=0;
  parent.traverseVisible(m=>{
    if(m.isMesh&&m.material.visible!==false)n+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3*(m.isInstancedMesh?m.count:1);
  });
  return n;
}
export const skinOf=actor=>actor.root.children.find(m=>m.isSkinnedMesh&&m.name==='Folk_Skin');
// World positions of the sculpted skin after skinning and expressions.
// Call after the scene matrices are current.
const v=new T.Vector3();
export function pose(actor){
  const mesh=skinOf(actor),n=mesh.geometry.attributes.position.count,P=new Float32Array(3*n);
  mesh.skeleton.update();
  for(let i=0;i<n;i++){mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);P[3*i]=v.x;P[3*i+1]=v.y;P[3*i+2]=v.z}
  return {P,index:mesh.geometry.index.array,parts:actor.root.userData.folkParts};
}
// Triangles of the named parts as a flat list of corner coordinates.
export function faces(shape,...names){
  const out=[];
  for(const {name,start,count} of shape.parts)if(names.some(n=>name===n||n.endsWith('*')&&name.startsWith(n.slice(0,-1))))
    for(let i=start;i<start+count;i++){const k=3*shape.index[i];out.push(shape.P[k],shape.P[k+1],shape.P[k+2])}
  if(!out.length)throw Error('No such part: '+names);
  return new Float32Array(out);
}
// Triangles of any other mesh in world space.
export function meshFaces(mesh){
  const g=mesh.geometry,p=g.attributes.position,ix=g.index,n=ix?ix.count:p.count,out=new Float32Array(3*n);
  for(let i=0;i<n;i++){v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(mesh.matrixWorld);out[3*i]=v.x;out[3*i+1]=v.y;out[3*i+2]=v.z}
  return out;
}
function boxes(f){
  const n=f.length/9,b=new Float32Array(6*n);
  for(let t=0;t<n;t++)for(let k=0;k<3;k++){
    const a=f[9*t+k],c=f[9*t+3+k],d=f[9*t+6+k];
    b[6*t+k]=Math.min(a,c,d);b[6*t+3+k]=Math.max(a,c,d);
  }
  return b;
}
// Does segment p→q pass through triangle t of f? Möller–Trumbore.
function pierces(f,t,px,py,pz,qx,qy,qz){
  const o=9*t,ax=f[o],ay=f[o+1],az=f[o+2];
  const e1x=f[o+3]-ax,e1y=f[o+4]-ay,e1z=f[o+5]-az,e2x=f[o+6]-ax,e2y=f[o+7]-ay,e2z=f[o+8]-az;
  const dx=qx-px,dy=qy-py,dz=qz-pz;
  const hx=dy*e2z-dz*e2y,hy=dz*e2x-dx*e2z,hz=dx*e2y-dy*e2x,det=e1x*hx+e1y*hy+e1z*hz;
  if(Math.abs(det)<1e-14)return false;
  const sx=px-ax,sy=py-ay,sz=pz-az,u=(sx*hx+sy*hy+sz*hz)/det;
  if(u<0||u>1)return false;
  const qx2=sy*e1z-sz*e1y,qy2=sz*e1x-sx*e1z,qz2=sx*e1y-sy*e1x,w=(dx*qx2+dy*qy2+dz*qz2)/det;
  if(w<0||u+w>1)return false;
  const s=(e2x*qx2+e2y*qy2+e2z*qz2)/det;
  return s>=0&&s<=1;
}
// Pairs of triangles that cut each other: every edge of one against the other,
// both ways. `cut` also counts the distinct triangles of `b` that are cut, which
// stays comparable when `a` is remodelled at another density.
export function cut(a,b){
  const A=boxes(a),B=boxes(b),na=a.length/9,nb=b.length/9,struck=new Set();
  let pairs=0;
  for(let i=0;i<na;i++)for(let j=0;j<nb;j++){
    if(A[6*i]>B[6*j+3]||A[6*i+3]<B[6*j]||A[6*i+1]>B[6*j+4]||A[6*i+4]<B[6*j+1]||A[6*i+2]>B[6*j+5]||A[6*i+5]<B[6*j+2])continue;
    let hit=false;
    for(let e=0;e<3&&!hit;e++){
      const p=9*i+3*e,q=9*i+3*((e+1)%3),r=9*j+3*e,s=9*j+3*((e+1)%3);
      hit=pierces(b,j,a[p],a[p+1],a[p+2],a[q],a[q+1],a[q+2])||pierces(a,i,b[r],b[r+1],b[r+2],b[s],b[s+1],b[s+2]);
    }
    if(hit){pairs++;struck.add(j)}
  }
  return {pairs,struck:struck.size};
}
export const crossings=(a,b)=>cut(a,b).pairs;
// Closest approach of the corners of `a` to the corners of `b`, in metres.
export function gap(a,b){
  let best=Infinity;
  for(let i=0;i<a.length;i+=3)for(let j=0;j<b.length;j+=3){
    const d=(a[i]-b[j])**2+(a[i+1]-b[j+1])**2+(a[i+2]-b[j+2])**2;
    if(d<best)best=d;
  }
  return Math.sqrt(best);
}
// Closest corner of `a` to one point.
export function reach(a,[x,y,z]){
  let best=Infinity;
  for(let i=0;i<a.length;i+=3){const d=(a[i]-x)**2+(a[i+1]-y)**2+(a[i+2]-z)**2;if(d<best)best=d}
  return Math.sqrt(best);
}
