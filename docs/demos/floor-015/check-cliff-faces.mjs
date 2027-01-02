// ai_assisted: true · human_reviewed: false
// node docs/demos/floor-015/check-cliff-faces.mjs [local asset mirror root]
// Mesh audit for the outer disc. Tests static levels, not interpolated frames.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { registerHooks } from 'node:module';
import { field, fieldHeight, decodeHeight, decodeControl, supportPaving, CELL, FIELD_N, DISC_R } from './disc/field.js';
import { shown } from './disc/cliff.js';
import { seatPans } from './disc/salt-terrace.js';

const lib=new URL('../floor-041/three.module.min.js',import.meta.url).href;
registerHooks({resolve:(name,ctx,next)=>next(name==='three'?lib:name,ctx)});
const {buildFieldTextures}=await import('./disc/terrain.js');
const json=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const files=json('./asset-manifest.json').files;
function input(name) {
  const path='disc/data/'+name+'.bin';
  const b=readFileSync(process.argv[2] ? resolve(process.argv[2],path) : new URL(path,import.meta.url));
  if (createHash('sha256').update(b).digest('hex')!==files[path].sha256) throw Error('Wrong asset revision: '+path);
  return gunzipSync(b);
}
field.H=decodeHeight(input('height'));
field.C=decodeControl(input('control'));
supportPaving(field.H,json('./disc/data/meta.json').scenes);
buildFieldTextures({capabilities:{getMaxAnisotropy:()=>1}});

// Survey the bed and all four retaining walls on a denser grid than the
// placement algorithm. The bed is .12 m high, the foundation reaches -2.15.
const place=json('./disc/data/place.json');
seatPans(place,fieldHeight);
let pans=0;
for(const [id,x,y,z,angle,size] of place.inst) {
  if (place.names[id]!=='pan_low') continue;
  const c=Math.cos(angle)*size,s=Math.sin(angle)*size;
  for(let i=0;i<=97;i++)for(let j=0;j<=77;j++){
    const u=i/10-4.85,v=j/10-3.85;
    const h=fieldHeight(x+u*c+v*s,z+v*c-u*s);
    if (h>y+.12*size || h<y-2.15*size) throw Error('Exposed or buried pan at '+x+','+z);
  }
  pans++;
}
console.log({pans});

// A displaced vertex needs slope > .85. A linear blend cannot have a
// longer XZ normal than its longest input. Only visit quads touching such
// a texel, including the full bilinear support on all four sides.
const D=field.relief;
function candidates(stride) {
  const count=FIELD_N*4/stride, cells=new Set();
  for(let j=0;j<FIELD_N;j++) for(let i=0;i<FIELD_N;i++) {
    const k=(j*FIELD_N+i)*4;
    if ((D[k]-127.5)**2+(D[k+1]-127.5)**2<82**2) continue;
    const x=(i*4+2)/stride,z=(j*4+2)/stride,r=4/stride;
    for(let b=Math.max(0,Math.ceil(z-r)-1);b<=Math.min(count-1,z+r);b++)
      for(let a=Math.max(0,Math.ceil(x-r)-1);a<=Math.min(count-1,x+r);a++) cells.add(b*count+a);
  }
  return cells;
}
const p=new Float64Array(12),h=new Float64Array(4);
function normal(i,j,k) {
  const a=j*3,b=k*3,c=i*3;
  const x=p[a]-p[c],y=p[a+1]-p[c+1],z=p[a+2]-p[c+2];
  const u=p[b]-p[c],v=p[b+1]-p[c+1],w=p[b+2]-p[c+2];
  const dx=(j&1)-(i&1), dz=(j>>1)-(i>>1), dy=h[j]-h[i];
  const du=(k&1)-(i&1), dw=(k>>1)-(i>>1), dv=h[k]-h[i];
  return (y*w-z*v)*(dy*dw-dz*dv)+(z*u-x*w)*(dz*du-dx*dw)+(x*v-y*u)*(dx*dv-dy*du);
}
for(const stride of [1,2,4,8,16,32,64,128,256,512]) {
  const step=CELL*stride/4, count=FIELD_N*4/stride;
  let faces=0, reversed=0;
  for(const key of candidates(stride)) {
    const a=key%count,b=Math.floor(key/count),x=a*step-DISC_R,z=b*step-DISC_R;
    if (Math.hypot(x+step/2,z+step/2)>DISC_R+step) continue;
    let active=0;
    for(let i=0;i<4;i++) {
      const u=x+(i&1)*step, v=z+(i>>1)*step;
      h[i]=fieldHeight(u,v)/step;
      active+=shown(u,v,p,3*i);
    }
    if(!active) continue;
    const odd=(a+b)&1;
    if (!(normal(0,2,odd?1:3)>0 && normal(odd?1:0,odd?2:3,odd?3:1)>0)) {
      if (reversed<3) console.error('Check cliff quad',x,z);
      reversed++;
    }
    faces+=2;
  }
  console.log({stride,faces,reversedQuads:reversed});
  if(reversed) process.exitCode=1;
}
