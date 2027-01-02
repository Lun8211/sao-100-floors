// MIT · ai_assisted: true · human_reviewed: true
// Hair for the residents: a scalp shell first, then locks laid along the skull
// of folk-head.js. A station is [heading°, height, lift, half width, half
// thickness] in workshop mm, heading 0 at the brow and positive to the left.
import {part,sweep,lit,clip,mix} from './folk-form.js';
const {sin,cos,PI,pow,min}=Math,RAD=PI/180;

// Shell from the hairline `line(a)` to the crown. It hides the scalp between
// locks. Below `floor` it leaves the skull and hangs, spreading by `flare` mm.
export function cap(add,K,{color,line,lift=2.6,n=28,l=7,name='HairCap',streak=9,floor=0,flare=0}){
  const S=part(add,name);
  S.grid(n,l,(u,v)=>{
    const a=(2*u-1)*PI,y=mix(line(a),231.5,pow(v,.85));
    return [K.surf(a,y,lift+flare*clip((floor-y)/(floor||1)),floor),lit(color,.78+.12*sin(streak*a+v*3)+.1*v),'Head'];
  });
  S.done();
}
// One lock. The root is buried in the shell and the tip closes to a point.
// `floor` is the height below which it leaves the skull and hangs.
export function lock(S,K,stations,{color,n=6,fine=2,floor=84,weight='Head',glow=1}={}){
  const path=stations.map(([a,y,lift,w,t=w*.42])=>[...K.surf(a*RAD,y,lift,floor),w*K.unit,t*K.unit]);
  const a=stations[stations.length>>1][0]*RAD;
  sweep(S,path,{n,fine,up:[sin(a),.3,cos(a)],weight,
    color:(p,q,v)=>lit(color,glow*(.74+.32*sin(PI*min(1,v*1.2))**2)*(.92+.08*cos(2*q)))});
}
// A row of locks sharing one flow: `from` and `to` are stations lists for the
// first and last lock and the rest are blended. `jitter` staggers the tips.
export function sheaf(add,K,name,count,from,to,{jitter=0,...look}={}){
  const S=part(add,name);
  for(let i=0;i<count;i++){
    const t=count>1?i/(count-1):0,odd=i%2?1:-1;
    lock(S,K,from.map((a,j)=>a.map((x,k)=>mix(x,to[j][k]??x,t)+(k===1&&j===from.length-1?jitter*odd:0))),look);
  }
  S.done();
}
export {RAD,clip};
