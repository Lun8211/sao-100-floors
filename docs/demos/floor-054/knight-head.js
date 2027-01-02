// MIT · ai_assisted: true · human_reviewed: true
// The front, chin and profile are independently lofted. Model units in this
// workshop are 0.94 mm from chin, with the front of the skull towards +Z.
import * as T from 'three';
import {gazeReach} from './actor-skin.js';
import {coiffure} from './knight-hair.js';
const {sin,cos,sqrt,PI,abs,exp,pow,max,min}=Math, tau=2*PI;
const lerp=(a,b,u)=>a+(b-a)*u,clamp=(u)=>max(0,min(1,u));
const bell=(x,w)=>exp(-((x/w)**2)), col=x=>new T.Color(x);
function at(rows,y){
 let j=1;while(j<rows.length-1&&y>rows[j][0])j++;
 const a=rows[j-1],b=rows[j],u=clamp((y-a[0])/(b[0]-a[0]));
 return b.map((t,k)=>lerp(a[k],t,u));
}
// y, face radius, cheek plane, temple plane, occiput, nose and lips
// The short arc under the chin rolls back into the jaw before it reaches
// the neck. Keep the dimple below the lip separate from this arc.
const skull=[[4.9,6.2,68.2,65.5,62,0],[6,11.4,73.8,59,48,0],[8.6,17.8,77.8,51,34,0],
[12,23.2,79.9,42,20,0],
[17,30.2,80.8,31,6,0],[24,39.7,80.56,21,-5,0],[30,46.8,79.8,14,-15,.36],
[34,51.5,80.5,12,-22,1.89],[38,55.1,82.65,10,-29,3.62],[42,58.2,83.5,9,-36,3.57],[45,60.6,84,7,-45,3.7],
[52,65,84.8,7,-62,3.5],[59,69.1,85,6,-74,4.55],[64,71.6,86,5,-83,8.8],
[69,73.5,87,4,-90,15.6],[73,75.4,87,4,-93,18.7],[77,77,88,3,-96,16.5],
[85,80,89,2,-100,10.4],[97,83,89,2,-104,5.5],[108,84,88,1,-107,4],
[118,85,87,0,-108,4],[128,85,90,0,-109,3],[137,86,91,0,-110,1.7],
[150,87,91,0,-109,0],[167,87,89,0,-105,0],[180,84,83,0,-98,0],
[194,79,72,0,-89,0],[211,68,61,0,-76,0],[222,50,46,0,-55,0],[235,8,9,0,-6,0]];
function shaping(x,y,r){
 const width=lerp(9.35,14,clamp(abs(y-73)/22));
 return r[5]*bell(x,width)+1.75*bell(abs(x)-8,4)*bell(y-66,4.5)+2.5*bell(abs(x)-44,24)*bell(y-86,16)
    -2.9*bell(abs(x)-39,22)*bell(y-113,12)+2.1*bell(x,24)*bell(y-44,15);
}
function depth(x,y){
 const r=at(skull,y),c=sqrt(max(0,1-(x/r[1])**2));
 return r[3]+(r[2]-r[3])*pow(c,.75)+shaping(x,y,r);
}
export function portrait(add,ball){
 const scale=.00094,origin=1.462+(ball?-.006:0);
 const C=col;
 function grid(n,l,f,name='Face',morph=false,link='Head',map=null,phase=0,times=null){
  const p=[],c=[],uv=[],idx=[],bl=[],sm=[],gz=[];
  const painted=['Face','Mouth','Smile','Lines','Lids'].includes(name);
  let normals;
  for(let j=0;j<=l;j++)for(let i=0;i<=n;i++){
   const t=times?times[j]:j/l;
   const [x,y,z,color,shut,smile,slide]=f(i/n,t,i,j);
   if(slide)gz.push(...slide.map(t=>t*scale));
   if(map)uv.push(i/n,1-(.09+phase+t*.82));
   // The bridge, nostrils, pigment and lip contours share one light field.
   // The broad, planar highlight stays fixed to the head during a turn.
   if(painted&&z>65&&abs(x)<40&&y>20&&y<100){
    normals??=new Float32Array((n+1)*(l+1)*3);
    const bridge=bell(y-76,15);
    const nx=x*(.011+.048*bell(x,10)*bridge);
    const ny=-.06+.22*bridge*Math.tanh((y-74)/5)+.08*Math.tanh((y-43)/4)*bell(y-42,8);
    // Ease back into the cheek and chin planes before the patch ends.
    const weight=clamp((40-abs(x))/22)*clamp((y-20)/17)*clamp((100-y)/15)*clamp((z-65)/12);
    const dx=weight===1?nx:(depth(x-2,y)-depth(x+2,y))*.25;
    const dy=weight===1?ny:(depth(x,y-2)-depth(x,y+2))*.25;
    normals.set([lerp(dx,nx,weight),lerp(dy,ny,weight),1],p.length);
   }
   p.push(x*scale,origin+y*scale,z*scale);
   c.push(...(color?.isColor?color:C(color)).toArray());
   if(morph)for(const [a,buf] of [[shut,bl],[smile,sm]])buf.push(...(a??[0,0,0]).map(t=>t*scale));
   const k=j*(n+1)+i;
   // The innermost ring of a painted spot is a single point. Emit
   // only its fan, retaining per-sector colours and expression offsets.
   if(i&&j){
    const a=k-n-2,b=a+1;
    if(j>1||p[3*a]!==p[3*b]||p[3*a+1]!==p[3*b+1]||p[3*a+2]!==p[3*b+2])idx.push(a,b,k);
    idx.push(a,k,k-1);
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  if(morph){
   g.morphTargetsRelative=true;
   g.morphAttributes.position=[bl,sm].map(a=>new T.Float32BufferAttribute(a,3));
  }
  if(normals)g.setAttribute('portraitNormal',new T.BufferAttribute(normals,3));
  if(map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(gz.length)g.setAttribute('gaze',new T.Float32BufferAttribute(gz,3));
  g.setIndex(idx);
  add(g,new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide}),link,name);
 }
 function ell(x,y,z,w,h,d,color,n=12,l=7){
  grid(n,l,(u,v)=>{
   const a=u*tau,b=(v-.5)*PI;
   return [x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b),typeof color==='function'?color(u,v):color];
  });
 }
 // The cheek and the pigment on it must move together.
 function cheek(x,y){
  const lift=bell(abs(x)-44,22)*bell(y-85,13);
  return [0,3.2*lift,.52*lift];
 }
 grid(38,skull.length-1,(u,v,i,j)=>{
  // A finer sampling around the nose keeps its profile at oblique angles.
  // The front keeps the original 30 intervals, including both temples.
  // The covered arc behind each ear needs only four intervals.
  const column=i-19;
  const t=(column+Math.sign(column)*max(0,abs(column)-15))/23,a=PI*t*(.53+.47*abs(t));
  const r=skull[j],y=r[0],x=r[1]*sin(a),k=cos(a);
  const z=k>0?depth(x,y):r[3]+(r[3]-r[4])*k;
  const xx=abs(x);
  // Keep the scalp behind the band and cap in every rotated view.
  if(y>=167)return [x*.98,y,k>0?z*.98:z,0x291924];
  const shadow=clamp((y-111)/38)*.46+clamp((.48-k)*1.9)*.58+.32*bell(y-127,8)*bell(xx-36,28);
  const base=C(0xcf7e50).lerp(C(0x773227),clamp(shadow));
  base.lerp(C(0xc45735),.4*bell(xx-46,23)*bell(y-87,15));
  base.lerp(C(0x8b3e25),.38*bell(y-65,3.1)*bell(x,9));
  base.lerp(C(0x853c28),.74*bell(x+5,5.3)*bell(y-84,22));
  base.lerp(C(0xfca66f),.19*bell(x-5,5)*bell(y-76,11));
  base.lerp(C(0x56221b),clamp((.21-abs(k))/.16)*clamp((78-y)/23)+.66*bell(y-skull[0][0],1.57)*clamp(k));
  base.lerp(C(0xaa4d33),.53*bell(y-114,15)*bell(xx-20,12));
  base.lerp(C(0x723021),.42*bell(y-123,7)*bell(xx-37,24));
  return [x,y,z,base,null,k>0?cheek(x,y):null];
 },'Face',true);
 // Small relief strokes, laid over the contour, also follow eyelid closure.
 function ink(s,pts,color,raise=1,n=14,end=null){
  const pick=(t,v,path)=>{
   const r=at(path,t),x=s*r[1],y=r[2]+(v-.5)*r[3];
   return [x,y,depth(x,y)+raise+(r[4]??0)];
  };
  grid(n,1,(t,v)=>{
   const a=pick(t,v,pts),diff=arr=>arr?pick(t,v,arr).map((q,i)=>q-a[i]):[0,0,0];
   return [...a,typeof color==='function'?color(t,v):color,diff(end?.b),diff(end?.s)];
  },'Lines',!!end);
 }
 for(const s of [-1,1]){
  // Cross sections run from the deep concha over the rolled helix
  // and back into the temple. The top leans back, the lobe turns forward.
  const pinna=[
   [0,0,85,0x61221c],[.32,.31,86,0x803128],[.47,.5,91,0xd47a49],
   [.61,.66,88,0x803424],[.76,.79,94,0xe39461],[.95,.96,93,0xda8455],
   [1,1,90,0x6c2a23],[.93,.93,83,0x963f30],[.72,.78,70,0x6b3027]
  ];
  grid(16,pinna.length-1,(u,v,i,j)=>{
   const [w,h,r,color]=pinna[j],a=u*tau,t=h*cos(a),q=w*sin(a)*(1+.18*t);
   // Offset the ear canal and pinch the ridge under the tragus.
   const notch=bell(t-.1,.15)*clamp(q*4);
   const fold=bell(q+.05,.19)*clamp(t*4);
   const f=clamp((4-j)*.5);
   const x=r+3*t-5*q+f*(3.8*notch-1.6*fold);
   const z=9+16*q-4*t+f*(2.7-5.9*notch+1.8*fold);
   const lobe=clamp((-t-.18)*2.2);
   const tint=C(color).lerp(C(0x612623),clamp(f*(fold+.76*notch)));
   return [s*x,94+25*t-2*f,z,tint.lerp(C(j===6?0x703020:0xcf7950),lobe)];
  });
  // A domed gold stud seated in the lobe, with a dark bezel.
  grid(10,3,(u,v,i,j)=>{
   const a=u*tau,r=[0,2.7,3.6,4.2][j],d=[3.8,2.8,2,-.6][j];
   const c=C([0xffed9b,0xe69a38,0x8f491b,0x4a211c][j]);
   return [s*(90+d-.38*r*sin(a)),76+r*cos(a),13+r*sin(a)+.38*d,c.lerp(C(0xfff9c8),j===1?clamp(cos(a+.5))**3:0)];
  });
  // Ink freckles follow the actual curvature of the nose bridge and cheeks.
  for(let k=0;k<19;k++){
   const x=s*(1.65+((k*19.73+(s+2)*4.38)%50.8)),y=93+7.1*sin(k*4.71+k*k*3.3+s)+.056*abs(x);
   const w=.26+.52*(.5+.5*cos(k*1.53+s));
   grid(5,1,(u,v)=>{const xx=x+w*v*sin(u*tau),yy=y+1.18*w*v*cos(u*tau);return [xx,yy,depth(xx,yy)+.54,k%3?0x924428:0xac5f3b,null,cheek(xx,yy)]},'Face',true);
  }
  // Almond-shaped cornea. The iris never scales. Skin sweeps over it.
  const top=[[0,105.6],[.12,111.4],[.26,114.55],[.42,116.03],[.61,116.47],[.78,115.9],[.92,114.75],[1,113.9]];
  const low=[[0,105.6],[.15,105.4],[.36,103.85],[.56,103.8],[.74,104.8],[.89,108.9],[1,113.9]];
  const h=(t,p)=>at(p,t)[1],xx=t=>s*(18+42*t),lid=t=>105.6+8.3*t-5.8*sin(PI*t);
  // Smile and Wink are added independently by the rig. Translate the two
  // rims, lash roots and wing as one arc so the closed seam stays coincident.
  const lift=t=>2.55*sin(PI*t);
  const joy=(t,v=0)=>[0,lift(t)*(1-v),.36*sin(PI*t)*(1-v)];
  // Seat the canthi under the eyelids, including at grazing angles.
  grid(20,4,(t,v)=>{
   // Leave the cornea under the upper lid for the full upward smile travel.
   const x=xx(t),y=lerp(h(t,low),h(t,top)+lift(t),v);
   const inset=1.8*(bell(t,.062)+bell(1-t,.086));
   return [x,y,depth(x,y)+1.15+1.5*sin(PI*t)-inset,C(0xfde4c2).lerp(C(0x855142),.86*v**2.3)];
  });
  // Layered iris rings, slit pupil, and warm lower reflection. Fixed even at half blink.
  const cx=38.7;
  const travel=gazeReach/scale,surface=(x,y)=>depth(x,y)+1.15+1.5*sin(PI*clamp((abs(x)-18)/42));
  function spot(cx,cy,rx,ry,bias,paint,n=20,rows=1){
   grid(n,rows,(u,v)=>{
    const a=tau*u,x=s*(cx+rx*v*sin(a)),y=cy+ry*v*cos(a);
    const t=clamp((abs(x)-18)/42),yh=max(h(t,low),min(y,h(t,top)+lift(t)));
    // Sideways along the cornea, so the iris neither sinks into it nor lifts off.
    return [x,yh,surface(x,yh)+bias,typeof paint==='function'?paint(a,v):paint,null,null,
      [travel,0,(surface(x+travel,yh)-surface(x-travel,yh))/2]];
   });
  }
  spot(cx,110.8,9.98,10.66,.36,(a,r)=>{
   // The brow shades the upper half. A band of striated amber catches
   // light beneath the pupil, inside the darker limbal ring.
   const t=.26-r*cos(a),fibres=.068*cos(17*a+2*r)+.041*cos(9*a-r);
   return C(0x361915).lerp(C(0x9e481a),clamp(t+.06+fibres))
     .lerp(C(0xf4a639),clamp((t-.43)*1.55+fibres))
     .lerp(C(0x281312),clamp(6.8*(r-.84)));
  },34,7);
  spot(cx,111.5,4.24,5.34,.61,(a,r)=>C(0x1d1011).lerp(C(0x522314),clamp(-.51*r*cos(a))),20,2);
  spot(cx-4.1*s,112.12,1.57,1.17,.81,(a,r)=>C(0xffffe4).lerp(C(0xffbf6c),r*r),12,2);
  spot(cx+4.5*s,106.76,1.32,.77,.79,0xffc86c,9);
  spot(cx+6.8*s,108.24,.57,.55,.72,0xffdb8c,7);
  // Upper and lower eyelids move independently to the line of closure.
  for(const upper of [true,false]){
   // Broader return at the corners masks the iris even at full lateral gaze.
   const edge=t=>h(t,upper?top:low),outside=t=>edge(t)+(upper?1:-1)*(6.35+1.35*sin(PI*t));
   // Wrap both corners into the face so the far eye stays covered in profile.
   grid(26,2,(u,v,i)=>{
    const t=clamp((i-1)/24),side=i===0?-1:i===26?1:0;
    const x=xx(t)+s*side*2.1,y=lerp(edge(t),outside(t),v);
    const z=depth(x,y)+(side?-1.7:1.9+2.35*sin(PI*t)-v*1.45);
    // Keep the middle row over the cornea and bury the rim at full blink.
    // At full inward gaze the upper iris reaches the return of the lid.
    // Hold that fold forward until it has crossed the iris at closure.
    const dy=lerp(lid(t),outside(t),v===.5 ? (upper ? .925 : .86) : v)-y;
    const dz=depth(x,y+dy)-depth(x,y)+(v===1 ? -4.2 : .85);
    return [x,y,z,upper?C(0x8d3f27).lerp(C(0xc47144),v):C(0xc77749),[0,dy,dz],joy(t,v)];
   },'Lids',true);
   grid(22,1,(t,v)=>{
    const x=xx(t),w=upper?.62+4.52*sin(t*2.36)**.83:.42+1.07*sin(PI*t);
    const y=edge(t)+(v-.18)*w,cy=lid(t)+(v-.5)*(upper?3.55:1.2)*sin(PI*t)**.67;
    return [x,y,depth(x,y)+3.1+2.3*sin(PI*t)-.54*bell(t,.08),upper?0x190e10:0x4c1f16,[0,cy-y,depth(x,cy)-depth(x,y)-(upper?0:.5)],joy(t)];
   },'Lash',true);
  }
  ink(s,[[0,49,116.2,2],[.55,58,115.5,5.4],[1,68.5,119.6,0]],0x1e0f10,3.8,8,{
   b:[[0,49,107.5,.45],[.55,58,112.8,2.6],[1,67.5,116.6,0]],
   s:[[0,49,118,2],[.55,58,115.9,5.4],[1,68.5,119.6,0]]});
  // The short lower lashes follow the outside third of the lid.
  for(const t of [.71,.79,.86]){
   const x=abs(xx(t)),strokes=y=>[[0,x,y,1.38],[1,x+3.2,y-1.9,0]];
   ink(s,strokes(h(t,low)),0x351818,4.6,3,{b:strokes(lid(t)),s:strokes(h(t,low)+lift(t))});
  }
  // The folded lid bridges the eye socket. Its centre sits further forward
  // than the relaxed crease. Last column is the local clearance above it.
  ink(s,[[0,15,109,.1,-3.62],[.3,24,116.9,1.1,-1.49],[.62,37,121.65,1.23,0],[.82,46,122,.91,0],[1,55,120.6,0,0]],0x612618,5.12,16,{
   b:[[0,15,109,.1,-3.62],[.3,24,113,.7,-.87],[.49,31,115.3,.98,1.71],[.67,39,116.94,1.04,2.24],[.82,46,117.6,.78,1.64],[1,55,117.4,0,0]]});
  ink(s,[[0,10.2,119.5+s*.84,.12,-.54],[.1,13.5,123.1+s*.94,7.4,0],[.25,22,125.8+s*.95,9.16],[.56,39,130.9+s*.81,8.4],[.74,50,133.5+s*.49,6.5],[.85,56,133.2,4.3],[1,66,129,.1]],
    (u,v)=>C(v?0x39201d:0x1c1010),1.12,22,{s:[[0,10.7,127,.1,-.48],[.1,14.5,130,6.4,0],[.25,22,132,7.8],[.56,39,136.9,7.4],[.74,50,137,6],[.85,56,136,4],[1,66,131,.1]]});
  ink(s,[[0,2.6,64.55,0],[.28,4.9,66.4,1.62],[.49,6.25,66.9,1.73],[.74,7.65,66.75,1.34],[1,9.38,65.7,0]],0x582418,1.08,10);
 }
 ink(-1,[[0,.47,62.2,0],[.25,3.6,65.4,2.65],[.5,6.75,71.3,9.5],[.71,6.4,77.5,11],[1,2.7,93,0]],(u,v)=>C(v?0xa65633:0xae5d38),.72,24);
 ink(1,[[0,1.1,76,0],[.5,2,75.4,2],[1,3,74.5,.1]],0xffc086,.58,6);
 // Sample every strip on the same lip arc, including the teeth. The
 // smile opens more at the centre and lifts the right corner slightly.
 function lip(t,v,happy){
  const q=t*2-1,x=q*(happy?25.4:20.8),span=1-q*q;
  const line=happy?42.6+6.05*q*q+1.6*q+1.18*q**6:44.6-2.95*q*q-.38*q-.68*bell(q,.17);
  const y=line+(v-.5)*(happy?13.2:1.59)*span**(happy?.79:.42);
  // In profile the sides of the opening sit ahead of the incisors.
  const z=depth(x,y)+.62;
  const fold=happy?clamp((1-abs(q))/.36):0;
  return [x,y,lerp(z,depth(0,y)+.53+1.5*q*q,fold)];
 }
 function mouthStrip(n,rows,name,shape){
  grid(n,rows,(t,v,i,j)=>{
   const [a,b,c]=shape(t,v,j);
   return [...a,c,null,b.map((z,k)=>z-a[k])];
  },name,true);
 }
 mouthStrip(22,3,'Mouth',(t,v,j)=>[lip(t,v,false),lip(t,v,true),[0x5f201c,0x983e2c,0x321316,0x341619][j]]);
 mouthStrip(18,1,'Smile',(t,v)=>{
  const u=t*.697+.1515,taper=clamp(5*min(t,1-t));
  const p=lip(u,.5,false),q=lip(u,.915-.331*(1-v)*taper,true);
  p[2]-=.94;
  q[2]+=.28;
  return [p,q,C(0xa96349).lerp(C(v?0xffefd2:0xffd9b5),taper)];
 });
 for(const upper of [true,false]){
  mouthStrip(22,5,'Mouth',(t,v)=>{
   const q=t*2-1;
   function edge(happy){
    const p=lip(t,upper?1:0,happy);
    const base=depth(p[0],p[1]),span=1-q*q;
    p[1]+=v*span*(upper?4.3-1.4*bell(q,.14):-5.18);
    const roll=(upper?1.35:1.71)*span*sin(PI*v)**.77;
    p[2]=depth(p[0],p[1])+lerp(p[2]-base,.08,v)+roll;
    return p;
   }
   const pigment=upper?C(0x883c24).lerp(C(0xae5837),clamp(v*1.86)):
      C(0xd38051).lerp(C(0xe4925b),sin(PI*v));
   return [edge(false),edge(true),pigment.lerp(C(0xce7c50),clamp((v-.62)/.38))];
  });
 }
 ink(1,[[0,-9.45,34.8,0],[.29,-5.4,34.4,1.91],[.49,0,34,2.57],[.76,5.7,34.4,1.83],[1,9.23,34.8,0]],0xa85533,.5,14,{
  s:[[0,-10.3,29.5,0],[.45,-1,28.8,1.86],[1,10.2,29.5,0]]});
 coiffure({grid,ell,ink,depth,C,at,ball});
}
