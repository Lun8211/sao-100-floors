// MIT · ai_assisted: true · human_reviewed: true
// Model coordinates follow knight-head.js. +Z faces the viewer, Y starts at the chin.
import * as T from 'three';
import {strandStations} from './actor-skin.js';
const {PI,sin,cos,max,min,abs,exp}=Math;
const tau=2*PI;
const V=(...p)=>new T.Vector3(...p);
const clip=x=>min(1,max(0,x));

// Cubic B-spline for the centre, half width and depth of a lock. Continue the
// end tangents one span beyond the guides so the tapered tips hit their marks.
function strand(points){
 const path=points.map(([x,y,z,w,d=w*.46])=>[x,y,z,w,d]);
 const n=path.length-1,extend=(a,b)=>a.map((x,i)=>2*x-b[i]);
 path.push(extend(path[n],path[n-1]));
 path.unshift(extend(path[0],path[1]));
 return t=>{
   const i=min(n-1,Math.floor(n*t)),u=n*t-i,v=1-u;
   const a=v**3,b=4-6*u*u+3*u**3,c=4-6*v*v+3*v**3,d=u**3;
   return path[i].map((x,k)=>(x*a+path[i+1][k]*b+path[i+2][k]*c+path[i+3][k]*d)/6);
 };
}

export function coiffure({grid,C}){
 const ribbon=hairPigment();
 const wine=[0x190f15,0x37262b,0x573b40,0x966060].map(C);
 // Use a common tilted section for the gathered hair and its silk binding.
 // The strands fan out on either side of the cloth, clear of the selvedges.
 const knotY=231,knotZ=-79,tilt=.61,rise=Math.sqrt(1-tilt*tilt);
 const knotW=33,knotR=43;
 function gather(p){
   const y=p.y-knotY,z=p.z-knotZ;
   const axial=y*rise-z*tilt,radial=y*tilt+z*rise;
   const reach=.87+(max(0,abs(axial)-18)/20)**1.5;
   const ratio=Math.hypot(p.x/knotW,radial/knotR);
   if(ratio>reach){
     const f=reach/ratio;
     p.x*=f;
     p.y+=radial*tilt*(f-1);
     p.z+=radial*rise*(f-1);
   }
 }
 // Fitted underlayer. Keep its hairline behind the cloth.
 grid(20,7,(u,v)=>{
  const a=(u-.5)*tau,x=sin(a),z=cos(a);
  const low=-.18+.40*max(0,z)**.82-.74*max(0,-z)**.86-.065*max(-z,0)*sin(17*a);
  const b=low+(1.57-low)*v;
  const r=1+.006*sin(21*a+3*v);
  const p=V(x*cos(b)*96*r,133+113*sin(b),-8+z*cos(b)*(z>0?105:117)*r);
  gather(p);
  return [p.x,p.y,p.z,C(0x39272b).multiplyScalar(.54+.34*v+.22*sin(19*a-4*v))];
 },'Underhair',false,'Head',ribbon);
 // Narrow central fold under the part, darkening where it tucks under the temples.
 grid(18,6,(u,v,i,j)=>{
   const a=(u-.5)*3.19,x=sin(a)*(92+2.2*v),
   y=150+31*v-8*abs(sin(a))+1.1*sin(2*a+v)-1.5*cos(3*a+v*4);
   const z=(99+2*v+1.1*sin(v*PI*3))*cos(a);
   const shade=1-.52*abs(x/100)+.08*sin(8*a+3*v);
   return [x,y,z,C([0x46171c,0x982c29,0xb43931,0x952720,0xa8322c,0x932825,0x571b1d][j]).multiplyScalar(shade)];
 },'Ribbon');

 let count=0;
 const tail=(x,y,z)=>{
  const f=clip((-.084-z)/.08);
  return {Head:1-f,KnightTail:f};
 };
 function lock(points,normal=[0,0,1],sections=12,sides=6,hang=false,nape=false){
   const curve=strand(points),dir=V(...normal).normalize(),line=[],s=count++;
   const tied=hang&&points[0][2]>-120;
   const phase=.37+.09*sin(2.85*s),brightness=1.06+.15*sin(s*5);
   // A second, interrupted highlight follows the reverse bend below the tie.
   // Use the same texture and bone weights on the fine, tapered outer strands.
   // Keep the original rings at the nape, where three overlapping
   // strands on each side barely clear the dark underlayer.
   const extra=hang ? (sections>10 ? 6 : 0) : (points.length>=6&&sections<12 ? 4 : 0);
   const original=sections+extra;
   sections=nape?original:max(5,Math.round(sections*(hang ? .56 : .58)));
   const times=nape?Array.from({length:sections+1},(_,i)=>i/sections):strandStations(points,sections);
   // Parallel transport keeps the flattened section from flipping as the tip curls.
   let previous;
   for(let j=0;j<=sections;j++){
     const t=times[j],[x,y,z,w,d]=curve(t),P=V(x,y,z);
     const D=V(...curve(min(1,t+.0001))).sub(V(...curve(max(0,t-.0001)))).normalize();
     const ideal=V().crossVectors(D,dir),len=ideal.length();
     if(len<.01)ideal.copy(previous?.X||V(1,0,0));
     ideal.normalize();
     const X=ideal.clone();
     if(previous){
       X.copy(previous.X).applyQuaternion(new T.Quaternion().setFromUnitVectors(previous.D,D));
       if(X.dot(ideal)<0)ideal.negate();
       // Scale the angular correction by distance in the original guide.
       X.lerp(ideal,1-(1-.30*len)**((t-times[j-1])*original)).normalize();
     }
     const Z=V().crossVectors(X,D).normalize();
     line.push(previous={P,w,d,X,Z,D});
   }
   grid(sides,sections,(u,v,i,j)=>{
    const {P,w,d,X,Z}=line[j],a=(u-.5)*tau;
    const p=P.clone().addScaledVector(X,sin(a)*w).addScaledVector(Z,cos(a)*d);
    // The free lengths can cross back through the knot's plane well below the nape.
    if(hang?tied&&v<.35:P.y>190&&P.z<0)gather(p);
    const high=exp(-(((v-phase)/.14)**2))*clip(.65+.45*cos(1.55*a+sin(s*3)));
    const satin=clip(.74+.35*cos(a)+.14*sin(2*a+.5)-.51*(v-.5)**2);
    const c=wine[0].clone().lerp(wine[1],satin).lerp(wine[2],clip(.58*cos(a)-.11+high*.38));
    const glint=exp(-(((v-.72-.06*cos(s))/.071)**2))*clip(cos(a+.6));
    c.lerp(wine[3],high*(hang?.42:.57)+glint*(hang?.21:.085)).multiplyScalar(brightness*(.6+.33*sin(v*PI)));
    return [p.x,p.y,p.z,c];
   },'Locks',false,hang?tail:'Head',ribbon,.07*sin(s*6.898),times);
 }

 // Lower hairline and the overlapping sweeps drawn up from behind the ears.
 for(const s of [1,-1]){
   const side=[s,.12,-.15],front=[s*.65,.05,.8];
   const sweep=(path,n=10,r=5,norm=side)=>lock(path.map(([x,...p])=>[s*x,...p]),norm,n,r);
   const nape=(path,norm=side)=>lock(path.map(([x,...p])=>[s*x,...p]),norm,8,4,false,true);
   nape([[9,218,-82,5],[25,158,-118,24],[36,102,-115,30],[44,63,-90,23],[42,35,-58,16],[37,20,-46,6],[44,0,-41,.12]],[s*.3,0,-1]);
   nape([[20,219,-81,2],[63,186,-91,26],[81,131,-72,30],[76,82,-53,24],[61,55,-43,15],[49,32,-47,6],[57,15,-50,.12]]);
   nape([[18,225,-69,4],[74,182,-56,27],[97,131,-32,26],[88,89,-25,18],[67,61,-28,8],[54,43,-23,5],[54,22,-26,.1]]);
   sweep([[82,154,20,3],[98,113,8,14],[92,121,-42,19],[75,157,-78,18],[48,196,-97,16],[19,219,-85,4]]);
   sweep([[75,172,40,3],[96,133,36,14],[106,135,-15,19],[86,171,-57,17],[57,204,-80,14],[22,221,-75,4]],11);
   sweep([[69,184,52,4],[98,160,38,16],[106,157,-5,17],[86,192,-38,15],[58,219,-64,12],[20,225,-72,3]]);
   sweep([[46,204,63,5],[90,182,49,19],[103,179,8,17],[80,215,-21,17],[58,230,-55,13],[20,227,-69,3]],10,5,[s,.46,.12]);
   sweep([[34,212,67,5],[69,212,48,20],[93,196,14,20],[80,223,-15,19],[49,241,-40,16],[20,232,-63,4]],10,5,[s,.72,.22]);
   sweep([[79,86,-25,2],[65,52,-23,6],[49,40,-19,4],[43,23,-16,2],[48,13,-23,.1]],7,4);
   // Long S curl, a looser flyaway, and the short turn against the cheek.
   sweep([[68,166,56,3],[85,144,47,13],[85,113,45,11],[73,84,51,9],[80,60,58,8],[94,31,52,6],[85,10,45,4],[70,-6,42,2],[78,-24,49,.13]],17,6,front);
   sweep([[73,155,47,2],[93,124,38,9],[84,88,34,7],[90,65,41,5],[105,42,38,3.6],[100,21,30,2],[88,13,31,.1]],13,4,front);
   sweep([[75,146,55,1],[65,111,64,5],[64,87,70,4],[69,77,72,2.4],[77,72,65,.12]],8,4,front);
   sweep([[68,187,49,2],[94,157,42,9],[104,139,33,9],[120,114,21,6],[119,88+s*6,22,2.5],[109,80,28,.1]],12,5,front);
 }

 // The roots curve back into the silk at different heights. The central part
 // is deliberately off-axis, leaving room for the raised forelock.
 for(const s of [-1,1]){
   lock([[18,184,80,2],[44*s,215,81,21],[74*s,222,43,24],[72*s,224,4,23],[50*s,242,-26,18],[23*s,236,-61,5]],[s,.62,.1],10,5);
   lock([[16,182,83,1],[28*s,216,92,16],[46*s,235,58,19],[53*s,243,13,18],[39*s,245,-22,17],[16*s,238,-51,4]], [s*.38,1,.42],11,5);
   lock([[17,180,86,1],[18*s,216,88,13],[22*s,241,62,19],[28*s,251,16,17],[21*s,248,-24,14],[12*s,237,-51,4]], [s*.25,.88,.55],11,5);
 }
 lock([[15,181,86,2],[8,217,95,10],[-3,241,67,16],[-5,253,18,16],[1,250,-24,11],[0,237,-50,4]],[0,.86,.62],12,6);
 // Fringe. The two narrow strands share a covered root with the broad wave.
 lock([[18,183,89,1],[14,215,111,3.5],[-5,222,116,6],[-27,204,115,7],[-30,177,111,7],[-24,146,105,4.6],[-14,117,97,2.9],[-15,100,95,1.8],[-24,90,93,.1]],undefined,23,6);
 lock([[-27,194,107,1],[-23,165,111,4],[-19,136,104,2.7],[-4,119,98,.1]],undefined,9,4);
 lock([[20,177,89,1],[10,220,106,15],[-30,216,105,23],[-66,186,87,23],[-92,159,58,17],[-111,155,27,9],[-125,165,6,.1]],[-.22,.1,1],19,8);
 lock([[20,178,83,1],[14,221,94,12],[-19,235,83,16],[-65,215,72,13],[-90,186,47,9],[-106,178,19,4],[-110,187,2,.1]],[-.27,.15,1],14,6);
 // Lift the outer fringe off the eye line in the unadorned profile.
 lock([[-6,197,82,2],[-45,181,98,18],[-71,151,78,17],[-92,129,44,12],[-102,101,34,6],[-101,82,36,.1]],[-.4,0,1],14,6);
 lock([[-36,184,97,1],[-64,161,92,6],[-89,138,60,6],[-114,121,37,5],[-129,123,9,2.5],[-137,132,-9,.11]],[-.35,.03,1],13,5);
 lock([[-53,190,52,1],[-94,160,48,6],[-108,131,31,4],[-111,95,24,3],[-102,77,27,.1]],[-.4,0,1],12,4);
 // Opposite temple. One wide lock behind the laurel separates the gold from the red.
 lock([[16,176,88,2],[34,204,101,13],[60,201,90,19],[88,174,67,17],[103,162,37,8],[109,172,12,.1]],[.32,.1,1],13,6);
 lock([[19,177,94,3],[37,191,99,17],[65,169,89,20],[89,145,66,14],[114,133,40,8],[124,121,23,4],[121,100,15,.1]],[.38,.02,1],14,6);
 lock([[20,178,89,2],[41,161,90,9],[70,138,76,11],[104,125,56,8],[111,99,38,5],[100,76,34,.1]],[.38,.04,1],13,5);
 lock([[21,186,88,2],[35,221,92,8],[68,223,76,7],[99,202,57,5],[119,174,32,3],[120,143,20,.1]],[.23,.22,1],13,5);
 lock([[37,214,74,1],[53,235,76,4],[80,235,59,3],[104,210,36,2.4],[105,184,25,.1]],undefined,10,4);
 lock([[6,209,79,3],[16,230,84,7],[10,246,62,6],[-3,252,29,4],[-21,240,10,.1]],undefined,13,5);

 // The central mass emerges from the gathered section, expands under the
 // crest, then turns forward again below the nape. The tips are staggered.
 const spray=(path,normal,n=19,r=6)=>lock(path,normal,n,r,true);
 spray([[0,229,-78,17,26],[0,243,-106,24,25],[0,249,-142,37,26],[0,219,-165,57,34],[3,144,-178,48,32],[12,73,-182,30],[6,29,-182,.1]],[0,.3,-1],9,6);
 for(let j=0;j<6;j++){
   const a=tau*(j+.5)/6,s=sin(a),c=cos(a),bend=cos(1.73*j);
   // The rear centre falls lowest. The flanking locks turn away from it,
   // leaving staggered, curved tips in the profile as well as the rear view.
   const end=[-9,-60,-100,-87,-62,2][j];
   spray([[s*12,228+12*c,-74+17*c,8],[s*21,249+9*c,-104+16*c,17,13],
     [s*40,261+7*c,-144+26*c,20,14],[s*50-5,239+16*c,-171+35*c,28,20],
     [s*61+7,177+16*c,-197+39*c,33,21],[s*55+9,116+14*c,-204+43*c,32,20],
     [s*49-7,89+end*.36,-196+48*c+9*bend,27,17],[s*45-10,63+end*.64,-188+43*c+10*bend,23,14],
     [s*41+2,end+38,-183+35*c-5*bend,16,10],[s*38+12,end+11,-189+35*c-16*bend,9],
     [s*29+19,end,-206+36*c-18*bend,.12]], [s,.18,c],23,5);
 }
 // Open arcs at the crown and narrower curls grouping around the main fall.
 for(const s of [1,-1]){
   const arc=(path,n=15,r=5,normal=[s,.25,-.1])=>spray(path.map(([x,...p])=>[s*x,...p]),normal,n,r);
   arc([[6,239,-74,5],[15,272,-98,14],[41,293+s*4,-127,14],[73,267,-154,15],[94,236,-178,8],[103,197,-196,.1]],13,5,[0,.2,1]);
   arc([[3,233,-75,4],[14,261,-116,15],[43,282,-149,16],[71,259,-164,13],[92,232+s*3,-176,10],[114,224+s*4,-189,5],[127,238+s*4,-193,.1]],16,6,[0,.34,1]);
   arc([[13,239,-84,3],[31,272,-119,13],[62,264,-140,21],[86,227,-163,18],[96,183,-173,12],[104,148,-196,7],[96,118,-213,.1]],12,5);
   arc([[54,243,-147,3],[82,214,-170,16],[78,171,-193,18],[81,125+s*7,-222,14],[99,100+s*7,-251,8],[116,98+s*7,-274,4],[123,110+s*7,-286,.1]],13,5);
   arc([[20,268,-150,3],[52,257,-188,12],[77,210,-229,17],[84,162,-253,12],[72,114,-251,10],[55,72,-269,8],[66,48,-273,4],[75,36,-257,.1]],13,5,[s,0,-.8]);
   arc([[52,200,-170,3],[73,149,-166,14],[88,109,-164,15],[88,76,-172,12],[72,24,-197,11],[75,-5,-206,7],[91,-20,-202,3],[99,-12,-186,.1]],17);
 }
 spray([[-4,241,-67,3],[-10,277,-97,14],[-35,300,-121,11],[-70,292,-140,7],[-96,270,-159,3],[-101,248,-172,.12]],[-.12,.36,1],16,6);
 spray([[-1,244,-70,2],[4,281,-99,6],[28,304,-120,7],[52,309,-141,4],[65,291,-149,.12]],[0,.37,1],12,5);
 spray([[8,240,-62,2],[2,288,-97,8],[-22,311,-123,8],[-60,312,-140,5],[-90,297,-151,2.5],[-102,274,-162,.1]],[0,.2,1],16,5);

 // Thin curls separate from the hairline, crossing the larger waves before
 // tapering against the background. Anchor each root inside its parent lock.
 lock([[9,206,96,2],[-30,208,116,3.2],[-57,177,110,2.5],[-87,146,76,2],[-114,137,42,1.2],[-132,149,21,.06]],undefined,18,4);
 lock([[-52,202,78,1],[-81,188,84,3.3],[-98,164,74,2],[-124,159,48,1.2],[-134,171,34,.09]],undefined,12,4);
 lock([[-95,124,41,1.9],[-106,102,50,3.1],[-103,80,61,2.3],[-85,67,73,.15]],[-.7,0,1],11,4);
 lock([[72,177,72,1],[95,153,68,3],[116,141,51,1.6],[128,129,34,1],[130,114,24,.1]],[.6,0,1],12,4);
 lock([[84,120,47,1.1],[90,96,53,2.7],[87,70,63,2.2],[77,53,68,1.6],[81,39,64,.09]],[.6,0,1],14,4);
 lock([[25,188,85,2],[21,217,98,10],[0,234,107,11],[-17,229,114,6],[-21,211,117,.12]],[-.22,.36,1],14,6);
 lock([[23,192,93,2.1],[13,222,111,3],[-13,234,119,2.2],[-34,211,120,1.6],[-52,192,110,.08]],undefined,14,4);
 lock([[-76,124,51,1],[-84,99,62,4.4],[-81,67,66,4],[-89,41,60,2.3],[-101,22,57,1.7],[-94,7,49,.13]],[-1,0,1],16,5);
 lock([[76,120,52,2],[83,92,65,3],[77,72,64,2.8],[62,59,67,1.3],[61,53,65,.09]],[1,0,1],11,4);
 lock([[67,101,-25,4],[83,76,-14,4.6],[77,48,-7,3.8],[68,23,-10,2],[69,12,-24,.12]],[1,0,.4],13,4);
 for(const s of [-1,1]){
   const wisps=(path,n=12)=>spray(path.map(([x,...p])=>[s*x,...p]),[s,0,-.6],n,4);
   wisps([[38,255,-147,1],[68,245,-196,3.9],[99,200,-226,3.3],[105,159,-240,2.2],[94,138,-249,1.6],[97,125,-261,.1]]);
   wisps([[69,200,-193,2],[85,168,-209,4.8],[84,112,-232,4],[69,71,-234,2.8],[60,48,-245,1],[62,34,-256,.12]]);
   wisps([[28,118,-211,3],[57,70,-221,7],[56,25,-231,4.8],[40,-7,-227,3],[44,-38,-217,1.4],[58,-53,-225,.1]],15);
   wisps([[55,183,-165,3],[74,135,-147,8],[83,97,-149,8],[87,64,-169,6],[84,48,-178,2.7],[71,27,-188,.12]],14);
 }

 // Two overlapping locks sweep across the top of the fall. Part them
 // above the trailing silk so the ribbon emerges from under the curls.
 spray([[3,261,-138,4],[25,269,-174,16],[30,248,-212,18],[18,213,-243,20],
   [6,178,-254,16],[-11,136,-261,11],[-8,112,-264,6],[4,93,-262,.1]],[.23,.25,-1],19,6);
 spray([[-12,258,-153,3],[-26,264,-191,16],[-32,235,-226,17],[-26,205,-254,20],
   [-14,167,-273,22],[6,135,-279,17],[23,119,-271,7],[33,118,-262,.1]],[-.17,.2,-1],18,6);
 spray([[-36,249,-199,4],[-45,210,-234,14],[-40,179,-267,16],[-32,151,-277,15],
   [-13,125,-283,9],[8,113,-281,.1]],[-.14,.14,-1],16,5);
 spray([[37,201,-238,2],[27,153,-248,11],[15,108,-255,15],[12,66,-245,14],
   [20,29,-238,12],[49,-7,-236,6],[76,-13,-228,.1]],[.1,.15,-1],17,5);
 // Hair beneath the silk fills the gap between the two sets of swept roots.
 grid(12,5,(u,v,i,j)=>{
   const a=tau*u,h=[-27,-19,-12,12,19,33][j],r=[.68,.94,.91,.91,.94,.71][j];
   const z=knotR*r*cos(a);
   return [knotW*r*sin(a),knotY+z*tilt+h*rise,knotZ+z*rise-h*tilt,
     C(0x312125).multiplyScalar(.78+.17*cos(7*a+v))];
 },'Underhair',false,'Head',ribbon);
 // A bound cylinder with turned-in hems. Both ribbons share the tail weights.
 const silk=[0x57171c,0x982726,0xb9342c,0x9a2926,0x781e20,0xb6332a,0x5c1719];
 grid(18,6,(u,v,i,j)=>{
   const a=tau*u, r=sin(v*PI)*2+.65*sin(3*a);
   const y=(v-.5)*28+1.8*cos(a*2+v*4),z=(knotR+r)*cos(a);
   return [(knotW+r)*sin(a),knotY+z*tilt+rise*y,knotZ+z*rise-tilt*y,
     C(silk[j]).multiplyScalar(.89+.11*cos(a)+.09*sin(5*a))];
 },'SilkKnot');
 function sash(path,normal,n,shade,split=false){
   const curve=new T.CatmullRomCurve3(path.map(p=>V(...p.slice(0,3))));
   const direction=V(...normal).normalize();
   grid(10,n,(u,v,i)=>{
     const notch=split?[18,8,0,12,26,90,41,24,16,23,31][i]:[1,0,8,6,19,31,19,11,8,4,9][i];
     const t=v-notch/245*v**(split?2.45:8);
     const P=curve.getPoint(t),D=curve.getTangent(t);
     const axis=V().crossVectors(D,direction).normalize(),Z=V().crossVectors(axis,D).normalize();
     const r=t*(path.length-1),k=min(path.length-2,Math.floor(r));
     const w=T.MathUtils.lerp(path[k][3],path[k+1][3],r-k);
     const fold=split?sin(PI*t)*sin(7*u+4*t)*4:0;
     const crinkle=sin(10*u+4*t)*1.8+cos(5*u-5*t)+fold;
     P.addScaledVector(axis,w*(2*u-1)).addScaledVector(Z,crinkle);
     const shine=.69+.15*sin(9*u-4*t)+.17*sin(t*PI)+.07*cos(u*11+t*6)+.06*sin(42*u+4*t);
     return [P.x,P.y,P.z,C(i===0||i===10?0x601520:i===2||i===6?0xb1312c:0x9b2826).multiplyScalar(shade*shine)];
   },'SilkTail',false,tail);
 }
 sash([[-26,232,-76,9],[-48,219,-96,13],[-78,172,-123,14],[-89,125,-135,15],[-94,73,-137,15],[-116,30,-127,15],[-130,-6,-111,16],[-124,-29,-112,16]],[-1,.08,.93],12,1.06);
 // Run the trailing ribbon outside the widest ring, following its rear
 // tangent as the locks narrow. Keep the notched tips clear of the curls.
 sash([[8,225,-91,6],[9,238,-141,12],[5,230,-176,15],[-8,205,-198,16],[-20,161,-237,20],[-26,100,-279,24],[-18,38,-273,28],[-11,-14,-266,29],[-15,-63,-245,32]],[-.28,.2,-1],16,.98,true);

 // Laurel. The stem follows the temple lock. A raised midrib divides the
 // two gold planes, and the recessed edges read as a thin bronze outline.
 function laurel(x,y,X,Y,w,stem=false){
   const len=Math.hypot(X-x,Y-y);
   grid(6,stem?6:4,(u,v,i)=>{
     const spread=stem?w:w*(.025+.975*sin(v*PI)**.85);
     const d=[0,1,1,0,-1,-1,0][i]*spread;
     const a=x+(X-x)*v-d*(Y-y)/len,b=y+(Y-y)*v+d*(X-x)/len;
     const relief=[-1.1,-.8,0,2,0,-.8,-1.1][i];
     const z=112.6-.008*(a-20)**2+.21*(a+b-231)+.045*(a-60)+relief-(stem?1.3:2*(1-v)**2);
     const color=[0x5c2e19,0x672e14,0xb8691d,0xffdb76,0xe7992c,0x7a401c,0x5c2e19][i];
     return [a,b,z,C(color).multiplyScalar(.78+.33*sin(v*PI))];
   },'Locks');
 }
 laurel(46,186,85,145,1.45,true);
 for(const leaf of [[42,191,58,173,5.5],[58,188,68,163,5.1],[43,173,67,163,4.8],
                     [73,175,77,154,4.3],[56,158,77,154,4.1],[84,161,84,147,3]]){
   laurel(...leaf);
 }
}

// One continuous, painted pigment sheet. Each lock samples it longitudinally
// with a small offset. The inner and outer faces have different brush marks.
let pigment;
function hairPigment(){
 if(pigment)return pigment;
 const paper=document.createElement('canvas');paper.width=paper.height=512;
 const c=paper.getContext('2d');
 c.scale(1,2/3);c.fillStyle='#eadbd9';c.fillRect(0,0,512,768);
 let seed=54;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function sliver(x0,y0,x1,y1,bend,w,fill){
   const X=(x0+x1)*.5+bend,Y=(y0+y1)*.5;
   c.beginPath();c.moveTo(x0,y0);c.quadraticCurveTo(X+w,Y,x1,y1);
   c.quadraticCurveTo(X-w,Y,x0,y0);c.closePath();c.fillStyle=fill;c.fill();
 }
 for(const u of [0,256,512]){
   const g=c.createLinearGradient(u-128,0,u+128,0);
   for(const [k,color] of [[0,'#594c4c'],[.055,'#b89f9a'],[.25,'#ece4e1'],[.47,'#fff9f2'],[.78,'#e4d7d8'],[.95,'#9d8888'],[1,'#594c4c']])g.addColorStop(k,color);
   c.fillStyle=g;c.fillRect(u-128,0,256,768);
   for(let i=-3;i<4;i++){
     const x=u+i*35+8*rnd();
     sliver(x-18,-15,x+24,797,-i*17-8,9+rnd()*8,'#31232b35');
     sliver(x-15,21,x+43,749,-i*14,2+rnd()*3,'#25192166');
     const y=227+i*19+rnd()*54;
     sliver(x-22,y,x+19,y+161,3,33,'#fff0ed82');
     sliver(x-17,y-35,x+8,y+110,3,10,'#fff6e9ef');
   }
   for(let i=0;i<28;i++){
     const q=(rnd()-.5)*243, x=u+q, y=rnd()*401-74;
     sliver(x,y,x+16,410+390*rnd(),-q*.3,1.2+rnd()*4,
       i%4===0?'#fff0df52':i%3===0?'#25132297':'#50233938');
   }
 }
 pigment=new T.CanvasTexture(paper);pigment.colorSpace=T.SRGBColorSpace;
 pigment.anisotropy=4;return pigment;
}
