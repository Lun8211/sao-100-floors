// MIT · ai_assisted: true · human_reviewed: true
// Sculpting kit for the Laurel City residents. Everything is authored in the
// F054 bind pose: metres, +Y up, +Z forward, −X is the character's right.
import * as T from 'three';
const {sin,cos,PI,max,min,exp,hypot}=Math;
export const TAU=2*PI;
export const clip=(x,a=0,b=1)=>max(a,min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const ease=(a,b,x)=>{const t=clip((x-a)/(b-a));return t*t*(3-2*t)};
export const bell=(x,w)=>exp(-(x*x)/(w*w));
const paint=new T.Color();
// Colours travel as linear [r,g,b] so they can be mixed without allocation.
export const hue=c=>Array.isArray(c)?c:paint.set(c).toArray();
export const lit=(c,k)=>hue(c).map(v=>v*k);
export const tint=(a,b,t)=>{const p=hue(a),q=hue(b);t=clip(t);return p.map((v,i)=>v+(q[i]-v)*t)};

// Row of a sorted table at `y`, linearly interpolated.
export function at(rows,y){
  let j=1;while(j<rows.length-1&&y>rows[j][0])j++;
  const a=rows[j-1],b=rows[j],u=clip((y-a[0])/(b[0]-a[0]||1));
  return b.map((t,k)=>mix(a[k],t,u));
}
// Catmull–Rom through sparse control rows. Sections are drawn where the form
// turns and the curve fills in between, as on a pattern sheet.
export function refine(rows,fine=1){
  if(fine<=1||rows.length<3)return rows;
  const out=[],n=rows.length-1;
  for(let i=0;i<n;i++){
    const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(n,i+2)];
    for(let k=0;k<fine;k++){
      const t=k/fine,t2=t*t,t3=t2*t;
      out.push(b.map((_,j)=>typeof b[j]!=='number'?b[j]:
        .5*(2*b[j]+(c[j]-(a[j]??b[j]))*t+(2*(a[j]??b[j])-5*b[j]+4*c[j]-(d[j]??c[j]))*t2+(3*b[j]-(a[j]??b[j])-3*c[j]+(d[j]??c[j]))*t3)));
    }
  }
  out.push(rows[n]);
  return out;
}

const ZERO=[0,0,0];
// One named piece. Every vertex carries its colour and skin weights, and the
// face pieces add eyelid, smile and gaze offsets.
export function part(add,name){
  const P=[],K=[],I=[],W=[],B=[],S=[],G=[],A=[];
  let morph=false,gaze=false,talk=false;
  const me={
    name,
    get count(){return P.length/3},
    // `speak` is the offset of an open mouth. A piece that gives one keeps
    // talking apart from the smile (folk.js writes it over the derived shape).
    vert(p,color,weight,shut,smile,slide,speak){
      P.push(p[0],p[1],p[2]);K.push(...hue(color));W.push(weight);
      B.push(...(shut??ZERO));S.push(...(smile??ZERO));G.push(...(slide??ZERO));A.push(...(speak??ZERO));
      morph||=!!(shut||smile||speak);gaze||=!!slide;talk||=!!speak;
      return P.length/3-1;
    },
    tri(a,b,c){I.push(a,b,c)},
    // f(u,v,i,j) returns the arguments of vert(). `wrap` joins the last column to the first.
    grid(n,l,f,wrap=false){
      const start=P.length/3,cols=wrap?n:n+1;
      for(let j=0;j<=l;j++)for(let i=0;i<cols;i++)me.vert(...f(i/n,j/l,i,j));
      for(let j=1;j<=l;j++)for(let i=0;i<n;i++){
        const a=start+(j-1)*cols+i,b=start+(j-1)*cols+(i+1)%cols;
        I.push(a,b,a+cols,b,b+cols,a+cols);
      }
      return start;
    },
    // Close a ring of `n` vertices starting at `from` with a centre point.
    cap(from,n,p,color,weight){
      const c=me.vert(p,color,weight);
      for(let i=0;i<n;i++)I.push(from+i,from+(i+1)%n,c);
    },
    done(){
      if(!I.length)return;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(P,3));
      g.setAttribute('color',new T.Float32BufferAttribute(K,3));
      if(morph){
        g.morphTargetsRelative=true;
        g.morphAttributes.position=[B,S].map(a=>new T.Float32BufferAttribute(a,3));
      }
      if(gaze)g.setAttribute('gaze',new T.Float32BufferAttribute(G,3));
      if(talk)g.setAttribute('speak',new T.Float32BufferAttribute(A,3));
      g.setIndex(I);
      add(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),(_x,_y,_z,i)=>W[i],name);
    }
  };
  return me;
}
const pick=(value,...args)=>typeof value==='function'?value(...args):value;

// Horizontal sections from hem to collar: [y, x radius, z radius, centre z, centre x].
// `arc` [from,to] leaves the loop open (bib, placket). `warp` may move the
// point and return a brightness. Caps close the first and last ring.
export function loft(S,rows,{n=16,fine=1,arc,warp,color=0xffffff,weight='Hips',top=false,bottom=false}={}){
  rows=refine(rows,fine);
  const [a0,a1]=arc??[0,TAU],wrap=!arc,l=rows.length-1;
  const start=S.grid(n,l,(u,v,i,j)=>{
    const [y,rx,rz,cz=0,cx=0]=rows[j],a=a0+(a1-a0)*u;
    const p=[cx+rx*sin(a),y,cz+rz*cos(a)];
    const glow=warp?.(p,a,v,j)??1;
    return [p,lit(pick(color,p,a,v),glow),pick(weight,p,a,v)];
  },wrap);
  if(wrap)for(const [on,j] of [[bottom,0],[top,l]])if(on){
    const [y,,,cz=0,cx=0]=rows[j],p=[cx,y,cz];
    S.cap(start+j*n,n,p,pick(color,p,0,j/l),pick(weight,p,0,j/l));
  }
  return start;
}
// A tube along a path: [x,y,z,w,h=w]. `up` seeds the frame: w is measured
// across it and h along it. Used for straps, fingers, handles and locks.
export function sweep(S,path,{n=8,fine=1,up=[0,0,1],color=0xffffff,weight='Hips',caps=true,warp}={}){
  path=refine(path,fine);
  const l=path.length-1,axis=new T.Vector3(...up),frames=[];
  let side;
  for(let k=0;k<=l;k++){
    const a=path[max(0,k-1)],b=path[min(l,k+1)];
    const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    if(!side){
      side=new T.Vector3().crossVectors(axis,dir);
      if(side.lengthSq()<1e-4)side.crossVectors(new T.Vector3(1,0,0),dir);
    }
    const face=new T.Vector3().crossVectors(side,dir).normalize();
    side=new T.Vector3().crossVectors(dir,face).normalize();
    frames.push([side,face]);
  }
  const start=S.grid(n,l,(u,v,i,j)=>{
    const [x,y,z,w,h=w]=path[j],a=TAU*u,[sx,fc]=frames[j];
    const p=[x+sx.x*sin(a)*w+fc.x*cos(a)*h,y+sx.y*sin(a)*w+fc.y*cos(a)*h,z+sx.z*sin(a)*w+fc.z*cos(a)*h];
    const glow=warp?.(p,a,v,j)??1;
    return [p,lit(pick(color,p,a,v),glow),pick(weight,p,a,v)];
  },true);
  if(caps)for(const j of [0,l])if(path[j][3]>.0015){
    const p=path[j].slice(0,3);
    S.cap(start+j*n,n,p,pick(color,p,0,j/l),pick(weight,p,0,j/l));
  }
  return start;
}
// Ellipsoid with `w,h,d` as radii.
export function ball(S,[x,y,z],[w,h,d],{n=10,l=6,color=0xffffff,weight='Hips',warp}={}){
  return S.grid(n,l,(u,v)=>{
    const a=TAU*u,b=(v-.5)*PI;
    const p=[x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b)];
    const glow=warp?.(p,a,v)??1;
    return [p,lit(pick(color,p,a,v),glow),pick(weight,p,a,v)];
  },true);
}
// Flat-sided block, one colour per face so the corners stay crisp.
export function box(S,[x,y,z],[w,h,d],{color=0xffffff,weight='Hips',turn=0}={}){
  const c=cos(turn),s=sin(turn);
  const at=(i,j,k)=>[x+i*w*c+k*d*s,y+j*h,z-i*w*s+k*d*c];
  for(const [axis,sign] of [[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){
    const corner=(u,v)=>{const q=[0,0,0];q[axis]=sign;q[(axis+1)%3]=u;q[(axis+2)%3]=v;return at(...q)};
    const glow=axis===1?(sign>0?1.06:.8):axis===2?(sign>0?1:.86):.92;
    S.grid(1,1,(u,v)=>{const p=corner(2*u-1,2*v-1);return [p,lit(pick(color,p),glow),pick(weight,p)]});
  }
}

// Skin weights for the shared skeleton. Blends always sum to one.
const pair=(a,b,t)=>t<=0?a:t>=1?b:{[a]:1-t,[b]:t};
const sideOf=s=>s<0?'Right':'Left';
export const rig={
  pair,
  // Hips, spine and chest up the trunk.
  torso(y){
    if(y<1.09)return pair('Hips','Spine',ease(.95,1.07,y));
    if(y<1.36)return pair('Spine','Chest',ease(1.15,1.28,y));
    return pair('Chest','Neck',ease(1.45,1.5,y));
  },
  // Shoulder cap, upper arm, a soft elbow, forearm, wrist.
  arm(s,y){
    const S=sideOf(s);
    if(y>1.25)return pair(S+'Arm',S+'Shoulder',ease(1.39,1.44,y));
    if(y>.98)return pair(S+'ForeArm',S+'Arm',ease(1.06,1.15,y));
    return pair(S+'Hand',S+'ForeArm',ease(.862,.9,y));
  },
  leg(s,y){
    const S=sideOf(s);
    if(y>.7)return pair(S+'UpLeg','Hips',ease(.9,.99,y));
    if(y>.3)return pair(S+'Leg',S+'UpLeg',ease(.45,.535,y));
    return pair(S+'Foot',S+'Leg',ease(.09,.135,y));
  },
  // A skirt hangs from the hips and follows the thigh under it. `f` runs
  // from 0 at the waist to 1 at the hem, `a` is the ring angle.
  skirt(a,f,grip=1){
    const t=grip*ease(.22,.78,f),left=ease(-.5,.5,sin(a));
    return t<=0?'Hips':{Hips:1-t,LeftUpLeg:t*left,RightUpLeg:t*(1-left)};
  }
};
export {hypot};
