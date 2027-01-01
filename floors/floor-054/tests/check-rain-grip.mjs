// MIT · ai_assisted: true · human_reviewed: true
// Check every deformed right-hand triangle against the cylinder of the handle.
// Projection on XY is conservative, extending the shaft through both ends.
import {register} from 'node:module';
import assert from 'node:assert/strict';
const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx)}
`));
const T=await import('three');
const {fitHilt}=await import('../../../docs/demos/floor-054/rain-gloves.js');
const {articulate,gloves,gripSpecs}=await import('../../../docs/demos/floor-054/knight-hands.js');
const all=new T.Group(),links={};
function bone(parent,name,x,y,z){
 let b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);links[name]=b;return b;
}
const limbs=[-1,1].map(s=>({s,hand:bone(all,(s===1?'Left':'Right')+'Hand',.258*s,.868,.035)}));
const pose=articulate(limbs,bone,false,true);
all.updateMatrixWorld(true);
const inv=Object.fromEntries(Object.entries(links).map(([n,b])=>[n,b.matrixWorld.clone().invert()]));
const edges=[];
let g,tw;
gloves((m,mat,w)=>{g=m;tw=w},false,true);
const rest=g.attributes.position.array.slice();
const carry=fitHilt(g);
carry(true);
for(const grip of [0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1]){
 edges.length=0;
 pose({grip,weapon:true,shield:false});all.updateMatrixWorld(true);
 const tri=g.index.array,set=[],labels=[];
 for(let i=0;i<g.attributes.position.count;i++){
  const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i);
  const w=tw(0,0,0,i);const v=new T.Vector3();
  if(typeof w==='string')v.copy(p);
  else for(const [n,k] of Object.entries(w))v.addScaledVector(p.clone().applyMatrix4(inv[n]).applyMatrix4(links[n].matrixWorld),k);
  const a=v.sub(limbs[0].hand.position).multiplyScalar(1000);
  set.push(a);labels.push(typeof w==='string'?w:Object.keys(w)[1]);
 }
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i],b=tri[i+1],c=tri[i+2];
  if(set[a].x>100)continue;
  edges.push([set[a],set[b],set[c],labels[a]]);
 }
 const r=gripSpecs.radius*1000;
 const {nearest,counts}=clearance(-gripSpecs.x*1000,gripSpecs.y*1000);
 assert.ok(nearest>r&&nearest<r+1,'Rain hilt contact at tension '+grip);
 console.log(grip,'nearest surface clearance in mm',(nearest-r).toFixed(3));
 for(const digit of ['Thumb','Index','Middle','Ring','Little']){
   const near=counts['Right'+digit+'1'];
   assert.ok(near>r&&near<r+2.25,'Missing grip on '+digit+' at tension '+grip);
   if(digit==='Thumb')continue;
   // A lifted fingertip can graze the shaft while leaving its far side
   // exposed. The pad must reach the far side of the 24 mm cylinder.
   const pad=set.filter((p,j)=>labels[j]==='Right'+digit+'1'&&p.x>31);
   assert.ok(pad.some(p=>p.y>-93),digit+' did not curl over the hilt');
 }
}
function clearance(x,y){
 let range=1e6,counts={};
 for(const [a,b,c,id] of edges){
  let sum=0,m=1e6;
  for(const [v,w] of [[a,b],[b,c],[c,a]]){
   const dx=w.x-v.x,dy=w.y-v.y,rx=x-v.x,ry=y-v.y;
   sum+=Math.sign(dx*ry-dy*rx);
   const d=Math.max(0,Math.min(1,(dx*rx+dy*ry)/(dx*dx+dy*dy||1)));
   m=Math.min(m,(rx-d*dx)**2+(ry-d*dy)**2);
  }
  if(Math.abs(sum)===3)m=0;
  range=Math.min(range,m);
  counts[id]=Math.min(counts[id]??Infinity,Math.sqrt(m));
 }
 return {nearest:Math.sqrt(range),counts};
}
carry(false);
assert.deepEqual(g.attributes.position.array,rest,'Grip altered the resting mesh');
console.log('OK · all five fingers curl around the hilt at 11 tensions and release');
