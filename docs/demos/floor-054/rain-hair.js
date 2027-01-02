// MIT · ai_assisted: true · human_reviewed: true
// Guides in portrait millimetres. Fourth value is half-width, fifth is relief.
// The side ponytail and its smaller overlapping curls share a shoulder path.
import * as T from 'three';
import {strandStations} from './actor-skin.js';
const V=(...a)=>new T.Vector3(...a), Y=V(0,1,0), Z=V(0,0,1);
const {sin,cos,PI,max,min,pow}=Math,turn=2*PI;
const mix=(a,b,t)=>a*(1-t)+b*t;
const smooth=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
// Cubic B-spline with an extrapolated guide at either end. Interpolate
// all coordinates together so widths and highlights turn with the hair.
function spline(rows){
 const extend=(a,b)=>a.map((x,i)=>2*x-b[i]);
 const p=[extend(rows[0],rows[1]),...rows,extend(rows.at(-1),rows.at(-2))];
 return v=>{
  const s=v*(rows.length-1),k=min(rows.length-2,Math.floor(s)),u=s-k,t=1-u;
  const a=t*t*t,b=4-6*u*u+3*u*u*u,c=4-6*t*t+3*t*t*t,d=u*u*u;
  return p[k].map((x,i)=>(x*a+p[k+1][i]*b+p[k+2][i]*c+p[k+3][i]*d)/6);
 };
}

let copper;
function glaze(){
 if(copper)return copper;
 const paper=document.createElement('canvas');paper.width=paper.height=512;
 const g=paper.getContext('2d');
 // The two sides of a coil each receive a wash, broken bands of light,
 // a dark contour at the fold and a second, fine edge of reflected light.
 const stem=(x,y,dx,dy,bow,w,col)=>{
  const mid=x+dx*.5+bow;
  g.beginPath();g.moveTo(x,y);
  g.quadraticCurveTo(mid-w,y+dy*.42,x+dx,y+dy);
  g.quadraticCurveTo(mid+w,y+dy*.48,x,y);g.closePath();
  g.fillStyle=col;g.fill();
 };
 for(const x of [0,256,512]){
  const wash=g.createLinearGradient(x-128,0,x+128,0);
  for(const [p,c] of [[0,'#411810'],[.057,'#471608'],[.081,'#8e4122'],[.13,'#873016'],[.30,'#ad4625'],[.51,'#cb6133'],[.71,'#ba5028'],[.91,'#89311a'],[.965,'#a34728'],[1,'#411810']])wash.addColorStop(p,c);
  g.fillStyle=wash;g.fillRect(x-128,0,256,512);
  g.save();g.beginPath();g.rect(x-128,0,256,512);g.clip();
  for(let i=0;i<11;i++){
   const a=x-108+21*i+7*sin(i*2),bend=13*sin(i*3+.1);
   stem(a-16,-42,27,622,bend,8+i%3*4,i%2?'#77251140':'#f18a4324');
   stem(a-10,-22,16,570,bend,1.6+i%3,'#591b1450');
   if(i%4===1)stem(a+6,-46,10,592,bend+4,2,'#52190ab2');
   const y=131+14*cos(i*1.4)+6*i;
   stem(a,y,13,44+22*sin(i),-18,31,'#ffb75d53');
   stem(a+4,y+9,10,19+6*(i%4),-10,15,'#ffdf9344');
   stem(a-3,291+20*sin(1.7*i)-4*i,-12,83,-8,16,'#ff89573b');
   if(i%3)stem(a-2,340+7*i,-23,76,17,11,'#ffb06645');
  }
  // Tapered strokes are long enough to read through texture filtering.
  stem(x+53,-11,-24,358,42,9,'#6c2115be');
  stem(x+55,8,-20,316,39,3,'#ea895055');
  stem(x-67,109,21,411,-52,5,'#4b150da5');
  stem(x-60,161,5,327,-38,5,'#ffb45663');
  // Copper filaments follow the lock rather than the screen. Separate
  // fine shadow lines and reflected edges with two broken bars of light.
  for(const [dx,drift,bow,width] of [[-92,19,-26,6],[-68,9,22,9],[-30,-9,29,5],
      [3,26,-25,7],[28,9,33,4],[58,-22,35,6],[93,-6,-33,11]]){
    stem(x+dx,0,drift,512,bow,width,'#5016088c');
    stem(x+dx+5,6,drift,491,bow,width*.56,'#ffc07885');
    const shade=dx>0?'#ffb56287':'#f980424b';
    const y=183+33*cos(.069*dx);
    stem(x+dx,y,drift*.4,62+14*sin(dx),bow*.34,11,shade);
    stem(x+dx+4,370-y*.17,drift*.42,86,bow*.54,5,shade);
  }
  g.restore();
 }
 copper=new T.CanvasTexture(paper);copper.name='RainCopper';
 copper.colorSpace=T.SRGBColorSpace;copper.anisotropy=4;return copper;
}
export function coiffure({grid,C,ball}){
 const pigment=glaze();
 const scale=.00094,base=1.462-(ball?.006:0);
 // The same knot carries both the loose rear ends and the over-shoulder
 // lengths. A gradual handoff to Chest prevents sweeping through the chin.
 function over(x,y,z){
  const u=(base-y)/scale;
  const c=smooth(u,-32,73),p=.085*smooth(u,36,289);
  return {Head:(1-c)*(1-p),Chest:c*(1-p),Ponytail:p};
 }
 // Route the formal curls over the raised lapel, shoulder and bodice.
 // The lower turn needs its own forward offset through the chest twist.
 function drape(p){
   if(!ball)return;
   const lift=smooth(p.z,18,104)*(1-smooth(-p.y,90,202));
   const chest=smooth(-p.y,135,222);
   p.z+=27*lift+44*chest;
   const collar=(1-smooth(p.z,14,185))*smooth(p.z,-93,10)*(1-smooth(-p.y,70,148));
   p.x+=.4*max(0,-p.x-114)*max(collar,.32*(1-smooth(-p.y,148,194)));
   // Bend the outer locks over the high sleeve when the right arm lifts.
   // Keep the inside of the curl clear of the collar on the downward turn.
   const turnIn=smooth(-p.x,84,155)*(1-smooth(-p.y,90,196));
   p.x+=34*turnIn;
   p.y+=8*lift+74*collar;
   p.z+=30*turnIn;
   // Keep the swept waves and loose wisp together as the elbow turns.
   p.x+=18*smooth(p.z,45,115)*(1-smooth(-p.y,45,100));
 }
 function trail(x,y,z){
  // Follow Chest at the mantle and let the hanging ends swing free again.
  const u=(base-y)/scale,p=smooth(u,-25,50),pull=.16+.46*smooth(u,52,210);
  // Anchor the lower lengths to the bodice as the head turns. The
  // tied roots still follow the head and the tips retain their sway.
  const follow=ball ? .55*smooth(u,-34,-5) : 0;
  return {Head:(1-p)*(1-follow),Ponytail:pull*p*(1-follow),Chest:follow+(1-pull)*p*(1-follow)};
 }
 // The shoulder and loose end have different clearance from the mantle.
 // Sample the lifted profile as height / depth correction / drop.
 const rail=[[5.0,0,0.1],[-21.24,8.64,4.05],[-48.0,14.0,8.0],[-80.02,10.22,5.5],[-112.0,4.0,3.0],[-145.49,2.64,2.5],[-179.0,4.0,2.0],[-203.64,5.95,3.0],[-228.0,10.0,4.0],[-254.42,18.42,5.0],[-281.0,26.0,6.0],[-309.9,27.67,7.5],[-339.0,27.0,9.0]];
 function settle(p,frontCurl=false){
   if(ball||p.y>rail[0][0])return p;
   let k=1;while(k<rail.length-1&&p.y<rail[k][0])k++;
   const a=rail[k-1],b=rail[k],t=min(1,(p.y-a[0])/(b[0]-a[0]));
   const side=smooth(-p.x,146,214),y=-p.y;
   const contact=smooth(p.z,24,119),tip=smooth(y,201,267);
   const lift=smooth(y,-25,16)*(1-smooth(y,103,177));
   const near=mix(a[1],b[1],t),rim=mix(a[2],b[2],t);
   p.z+=contact*(near*.27+14*side*(1-tip)-12*tip);
   p.y+=lift*(15+rim*.3)*smooth(p.z,-58,19);
   if(frontCurl){
     // Round the inside crest where the front lock turns above the clasp.
     p.x-=8*smooth(y,18,82)*(1-smooth(y,186,246));
     const upper=smooth(p.x,-137,-84)*(1-smooth(y,82,137));
     p.z+=10*upper*contact-18*contact*smooth(y,104,170)*(1-smooth(y,209,262));
     p.x-=12*smooth(y,5,51)*(1-smooth(y,107,148));
   }else{
     // The shoulder lock lies on the opening of the mantle.
     p.x-=8*side*smooth(y,-16,51)*(1-smooth(y,176,243));
     const shade=smooth(y,41,80)*(1-smooth(y,157,217));
     p.x+=6*shade;
     p.z-=2*smooth(-p.x,145,183)*smooth(y,-8,63)*(1-smooth(y,127,218))+7*shade;
   }
   p.y-=9*smooth(p.z,5,68)*(1-smooth(y,52,142));
   const bend=smooth(y,-12,48)*(1-smooth(y,122,210));
   if(frontCurl){
     p.x-=20*bend;
     p.z-=28*bend*smooth(p.z,31,164);
   }else{
     const taper=smooth(y,-21,31)*(1-smooth(y,148,225));
     p.x-=10*taper*smooth(p.z,18,105);
     p.z-=36*taper*smooth(p.z,41,193);
   }
   // Short return just above the belt, leaving the clasp visible in front.
   const end=smooth(y,218,288);
   p.z-=end*13*smooth(p.z,53,129);
   p.y+=end*11;
   p.x-=end*6;
   return p;
 }
 let serial=0;
 function strand(name,P,normal=Z,n=6,l=10,light=1,link='Head',preserve=false){
  serial++;
  // Keep full sampling where wraps skim the crown and where short
  // ends pass over the raised ballroom sleeve.
  if(!preserve)l=max(6,Math.round(l*.70));
  const times=preserve?Array.from({length:l+1},(_,i)=>i/l):strandStations(P,l);
  const guide=spline(P.map(([x,y,z,w,h=w*.48])=>[x,y,z,w,h]));
  const samples=Array.from({length:l+1},(_,j)=>{
   const t=times[j],[x,y,z,r,d]=guide(t);
   const position=v=>V(...guide(v).slice(0,3));
   const tangent=position(min(1,t+.001)).sub(position(max(0,t-.001))).normalize();
   return {point:V(x,y,z),tangent,r:max(.06,r),d:max(.06,d)};
  });
  let across,front,gloss,limits;
  grid(n,l,(u,v,i,j)=>{
   const {point,tangent,r,d}=samples[j];
   if(!i){
    limits=[];
    for(const step of [-1,1]){
     const next=samples[j+step];
     if(!next)continue;
     const plane=next.tangent.clone().multiplyScalar(step);
     limits.push([plane,max(.02,.78*next.point.clone().sub(point).dot(plane))]);
    }
    const aim=typeof normal==='function'?normal(point,v):normal;
    const w=aim.clone().cross(tangent);
    if(across){
     across.addScaledVector(tangent,-across.dot(tangent)).normalize();
     if(w.dot(across)<0)w.negate();
     across.lerp(w,.52).normalize();
    }else across=w.normalize();
    front=tangent.clone().cross(across).normalize();
    gloss=light*(.52+.53*sin(PI*pow(v,.71))+.16*v+.11*cos(2*turn*v+serial*3.7));
   }
   const a=(u-.5)*turn;
   const arc=name.startsWith('Crown arc');
   const q=across.clone().multiplyScalar(r*sin(a)).addScaledVector(front,d*cos(a)*(arc?.68:1));
   for(const [plane,limit] of limits){
    const crossing=plane.dot(q);
    if(crossing>limit)q.multiplyScalar(limit/crossing);
   }
   q.add(point);
   if(link===over)drape(q);
   if(!ball&&(link===over||name==='Shoulder flick'||name==='Copper return')){
     const h=-q.y,f=smooth(q.z,22,129);
     q.z-=f*(18+10*smooth(h,75,135))*(1-smooth(h,183,302));
     q.y+=.105*h+9*(1-smooth(h,155,257));
   }
   if(link===over||name==="Shoulder flick"||name==="Copper return")settle(q,link===over);
   return [q.x,q.y,q.z,C(0xffffff).multiplyScalar(gloss*(.85+.16*cos(a))*
    (arc?(.38+.69*smooth(cos(a),.22,.85))*(.87+.29*smooth(sin(v*8+serial),.38,.60)):1))];
  },'Hair / '+name,false,link,pigment,.077*sin(serial*5.1),times);
 }
 const brow=V(0,.28,1), browR=V(-.65,.16,.75),browL=V(.65,.16,.75);
 // Fitted hairline. Its lower edge passes through the temples, behind the
 // earrings and up to the nape. Outlying pieces branch from this foundation.
 grid(28,8,(u,v)=>{
  const a=(u-.5)*turn,t=cos(a),s=sin(a);
  const edge=t>0?-.38+.86*pow(t,1.18)+.054*sin(3*a)+.045*pow(t,6):-.34+.91*t;
  // Leave room for each ear under the swept locks.
  const hairline=mix(edge,-.04,smooth(t,-.12,.09)*(1-smooth(t,.34,.6))*(1-smooth(v,0,.39)));
  const b=mix(hairline,PI*.5-.012,v);
  const temple=smooth(t,.25,.52)*(1-smooth(t,.71,.95))*smooth(b,.07,.35)*(1-smooth(b,.62,.95));
  const r=cos(b)*(1+.018*sin(9*a-4*v)+.088*temple);
  return [99*s*r,130+118*sin(b),-7+(t>0?104:116)*t*r,C(0x8f341d).multiplyScalar(.51+.28*v+.21*sin(15*a-4*v))];
 },'Hair / Base crown');
 const scalp=p=>V(p.x,p.y-130,p.z+7).normalize();
 // Locks wrap from the part around the crown into a single low side tie.
 const occipital=[
 [[6,211,66,9],[-15,245,20,24],[-35,243,-39,32],[-54,202,-93,31],[-45,140,-116,39],[-63,78,-92,31],[-91,42,-60,15]],
 [[4,232,52,9],[27,249,5,29],[31,232,-60,35],[19,194,-106,39],[-6,123,-123,40],[-56,70,-97,24],[-90,41,-60,12]],
 [[2,223,40,8],[43,237,11,27],[68,198,-55,34],[57,159,-99,41],[11,104,-119,31],[-37,62,-100,26],[-88,37,-61,12]],
 [[3,226,44,9],[66,218,28,23],[94,166,-33,31],[76,115,-84,33],[39,86,-105,29],[-15,60,-108,20],[-85,42,-65,13]],
 [[71,186,15,14],[99,140,-10,21],[86,94,-49,24],[62,64,-75,20],[11,39,-88,19],[-54,33,-82,18],[-90,40,-60,9]],
 [[65,106,-31,8],[73,66,-24,20],[53,28,-51,21],[4,19,-67,18],[-54,24,-75,17],[-93,43,-59,7]],
 [[2,222,57,7],[-56,230,22,23],[-90,183,-30,27],[-93,124,-56,34],[-95,73,-54,27],[-90,38,-61,8]],
 [[-32,212,35,6],[-81,194,29,21],[-98,147,-6,28],[-98,102,-28,21],[-87,65,-25,14],[-88,38,-55,8]],
 [[-37,215,-50,8],[-60,187,-101,13],[-52,140,-110,20],[-66,104,-104,20],[-94,48,-63,10]]
 ];
 // A darker underlayer is visible between the crossing upper sweeps.
 occipital.forEach((p,i)=>strand('Wrap '+i,p,scalp,6,10,[.76,.59,.63,.8,.74,.51,.78,.63,.65][i],'Head',true));
 // Sampled from the crown curves in the editable Blender file. The blunt
 // roots turn under the next lock. Keep the tips tapered when re-sampling.
 const locks=[
 [[53.64,217.0,-49.17,3.0],[54.32,214.97,-81.23,9.0],[45.17,209.0,-98.94,15.0],[36.68,194.72,-113.96,18.0],[24.67,178.0,-125.39,21.0],[10.58,165.69,-133.9,19.0],[-6.79,156.0,-133.82,17.0],[-26.81,148.3,-131.73,12.5],[-47.67,147.0,-128.11,8.0],[-61.7,153.3,-118.49,4.1],[-71.01,163.0,-102.91,0.2]],
 [[6.44,232.0,-74.71,2.0],[-14.01,226.94,-68.22,7.0],[-36.8,218.0,-95.67,12.0],[-54.29,202.43,-106.43,14.0],[-65.4,181.0,-111.68,16.0],[-70.77,161.78,-114.29,15.5],[-70.43,142.0,-118.4,15.0],[-61.55,124.86,-124.74,13.0],[-46.11,110.0,-124.89,11.0],[-31.33,94.98,-124.47,5.6],[-14.93,81.0,-117.59,0.2]],
 [[95.75,159.0,-23.15,3.0],[98.96,141.17,-52.09,8.5],[93.56,124.0,-78.14,14.0],[82.85,112.42,-95.68,16.0],[66.54,103.0,-109.6,18.0],[48.07,96.96,-117.31,16.5],[29.04,92.0,-122.5,15.0],[7.4,85.93,-124.56,12.0],[-14.3,79.0,-124.89,9.0],[-32.32,70.29,-113.22,4.59],[-48.47,61.0,-98.83,0.17]],
 [[84.72,106.0,-54.62,3.0],[85.34,94.38,-66.3,5.5],[80.87,83.0,-75.88,8.0],[65.45,68.5,-86.71,10.0],[45.98,58.0,-94.62,12.0],[27.74,52.93,-100.04,10.5],[8.14,52.0,-104.06,9.0],[-17.62,53.58,-107.58,4.62],[-43.3,57.0,-100.07,0.23]],
 [[73.12,203.0,-45.0,3.0],[79.39,184.94,-72.06,8.0],[78.13,165.0,-93.32,13.0],[74.31,149.98,-103.82,12.5],[64.62,136.0,-111.23,12.0],[48.04,122.65,-122.1,11.0],[27.42,115.0,-129.25,10.0],[9.78,111.7,-131.99,7.5],[-7.69,115.0,-133.56,5.0],[-17.78,123.26,-131.9,2.59],[-25.42,134.0,-125.19,0.18]]
 ];
 locks.forEach((p,i)=>strand('Crown arc '+i,p,scalp,6,i>=3?8:10,[1.06,.94,1.04,.84,.93][i],'Head',true));
 // A lifted part, a cascade along the right brow and a shorter outward
 // flick on the other temple. The last few guides echo the largest curls.
 const fringe=[
 [[7,174,81,4],[8,198,95,10],[-13,212,107,18],[-27,192,110,20],[-27,161,111,20],[-22,134,111,11],[-8,114,109,5],[15,106,98,.14]],
 [[5,177,88,4],[-7,192,107,9],[-10,173,118,5],[-5,153,124,2.8],[-6,131,117,1.6],[-18,118,104,.14]],
 [[2,185,76,5],[-6,222,84,19],[-33,226,90,25],[-59,198,84,28],[-79,160,78,24],[-112,134,61,14],[-140,128,52,6],[-154,145,39,2.6],[-146,167,32,.15]],
 [[-14,221,79,6],[-39,207,103,11],[-55,169,104,11],[-71,143,99,7],[-99,119,86,4],[-122,125,76,.2]],
 [[-5,219,76,2],[-29,217,102,8],[-43,195,116,9],[-44,169,123,7],[-33,154,125,5],[-13,147,116,2.2],[6,140,106,.14]],
 [[4,184,79,6],[18,219,89,16],[45,215,95,24],[63,181,86,26],[79,145,78,22],[107,124,60,15],[128,100,54,10],[127,76,47,4.5],[104,62,43,.14]],
 [[7,177,86,3],[15,202,99,8],[34,192,108,9],[43,165,105,7],[42,145,102,4],[35,126,97,.13]],
 [[5,209,68,6],[26,241,65,20],[68,219,56,31],[96,183,41,29],[105,139,20,18],[129,124,-4,7],[122,109,-31,.23]],
 [[2,211,73,4],[-20,247,58,18],[-59,239,50,24],[-90,207,49,24],[-110,179,52,10],[-132,180,47,5],[-141,195,38,2],[-134,212,33,.15]],
 [[11,196,80,4],[35,211,101,7],[55,179,102,7],[70,143,92,5],[94,123,77,4],[121,120,64,2],[135,135,52,.15]],
 [[6,223,56,4],[5,255,42,10],[-29,277,16,7],[-79,271,-13,3],[-116,243,5,2],[-119,222,50,5],[-102,208,70,3],[-78,214,81,.15]]
 ];
 fringe.forEach((p,i)=>strand('Bangs '+i,p,[2,8].includes(i)?browR:[5,7].includes(i)?browL:brow,[8,4,8,5,6,8,5,6,6,4,5][i],i===10?23:p.length*2+3,.94+.12*sin(i*7)));
 for(const s of [-1,1]){
  const name=s>0?'Left':'Right',face=V(s*.58,.1,.81);
  const wisp=(part,p,n=5,l=10,gloss=.88)=>strand(name+' '+part,p.map(([x,...rest])=>[x*s,...rest]),face,n,l,gloss);
  wisp('swept temple',[[39,209,51,9],[72,190,61,21],[91,163,58,27],[105,144,34,23],[107,133,4,15],[99,125,-27,8],[96,117,-53,.16]],6,13,.77);
  wisp('temple',[[65,153,64,11],[91,137,51,14],[90,108,42,9],[80,91,49,5],[71,81,58,2],[59,79,68,.12]],6,11);
  wisp('jaw',[[81,135,52,5],[87,115,42,9],[85,86,43,6],[76,68,45,3],[74,57,53,.25]],5,12,.66);
  wisp('whorl',[[78,175,31,9],[111,164,37,19],[123,133,2,14],[119,114,-32,10],[110,85,-43,6],[98,69,-37,3],[92,60,-22,.15]],6,13);
  wisp('strand',[[90,183,12,1],[112,163,3,3],[120,139,-5,3],[116,118,-20,2],[110,105,-34,.15]],4,9,1.24);
  wisp('wisps',[[42,75,-53,3],[59,44,-31,7],[66,25,0,4],[64,15,7,2],[54,13,15,.14]],4,10,.64);
 }
 strand('Left curl behind ear',[[85,113,-20,4],[95,74,-25,9],[96,46,1,6],[113,21,16,4.6],[112,-6,27,3],[96,-21,38,1.8],[80,-16,47,.12]],browL,5,12,.94);

 // Gentle secondary planes under the part and a soft undercurl.
 strand('Right part line',[[5,170,86,1],[-4,192,97,8],[-23,181,101,10],[-48,153,92,8],[-69,127,78,3],[-87,121,68,.12]],Z,5,11,.66);
 strand('Left part line',[[4,172,87,1],[17,184,93,9],[34,170,91,10],[51,143,86,.1]],Z,5,9,.82);
 strand('Right fan',[[-34,213,94,2],[-62,191,104,7],[-82,165,115,4],[-107,162,99,2.7],[-118,171,76,.15]],Z,5,12,1.04);
 strand('Right arc',[[-90,165,26,3],[-115,142,33,5],[-121,122,13,4],[-114,123,-12,.23]],browR,4,9,1.05);
 strand('Left arc',[[13,232,44,3],[44,250,59,3.4],[87,224,56,2.8],[111,189,41,1.7],[114,153,35,.15]],browL,4,10,1.02);

 // The section rolls from the shoulder to the chest. One broad core
 // carries three ridges. Their angles follow the same rings through both
 // bends, so the leading lock can cross the others without a floating root.
 // x, y, z, width, depth, shoulder pitch, roll, angle of the front ridge.
 const path=spline([
  [-92,47,-64,14,12,.72,-.43,-.93],[-121,11,-45,28,20,.59,-.38,-1.32],
  [-144,-18,-16,33,20,1.01,-.16,-1.18],[-146,-34,27,37,17,1.31,-.04,-.84],
  [-137,-43,77,41,15,1.18,.10,-.53],[-119,-56,126,44,17,.86,.23,-.24],
  [-103,-76,161,42,18,.47,.32,.04],[-91,-102,174,39,16,.12,.17,.38],
  [-92,-126,179,37,14,-.02,-.22,.34],[-109,-146,178,40,14,-.04,-.42,.03],
  [-138,-165,176,40,14,-.15,-.44,-.41],[-153,-187,175,34,19,-.12,-.17,-.45],
  [-152,-211,168,33,20,-.74,.20,-.13],[-136,-231,132,34,17,-.73,.46,.18],
  [-111,-249,112,31,16,.19,.46,.38],[-98,-269,130,23,18,.46,.13,.28],
  [-98,-289,154,19,18,.03,-.19,-.06],[-109,-318,143,14,13,-.72,-.64,-.38],
  [-129,-331,108,6,6,-1.2,-1.36,-.51],[-148,-315,97,.24,.14,-1.6,-2.21,-.75]
 ]);
 // Travel silhouette from the three editable shoulder curves. The fine
 // wisps taper along the same path. Formal hair keeps its raised lapel fit.
 const cascade=ball?null:spline([
  [-106.0,41.0,-60.0,12.0,6.84],[-112.46,28.39,-56.47,15.0,8.7],[-118.23,17.07,-53.48,18.0,10.62],[-124.0,7.0,-46.0,21.0,12.6],
  [-129.72,0.0,-32.81,24.33,13.71],[-133.33,-2.25,-18.51,27.67,14.57],[-135.0,-4.0,-2.0,31.0,15.19],[-134.57,-5.51,15.88,33.0,15.84],
  [-131.79,-5.74,31.81,35.0,16.45],[-127.0,-8.0,49.0,37.0,17.02],[-119.66,-12.76,67.03,36.67,16.87],[-111.44,-18.73,81.9,36.33,16.71],
  [-104.0,-28.0,98.0,36.0,16.56],[-97.89,-39.5,114.86,36.0,16.44],[-94.09,-51.79,128.84,36.0,16.32],[-94.0,-68.0,142.0,36.0,16.2],
  [-97.08,-82.45,150.83,35.0,15.63],[-102.72,-96.0,156.12,34.0,15.07],[-111.0,-111.0,159.0,33.0,14.52],[-124.24,-126.07,158.77,32.0,14.83],
  [-137.86,-138.22,155.19,31.0,15.09],[-146.0,-155.0,151.0,30.0,15.3],[-144.95,-171.62,148.72,30.0,15.7],[-138.11,-185.9,146.96,30.0,16.1],
  [-129.0,-201.0,144.0,30.0,16.5],[-118.91,-214.22,138.88,28.33,15.49],[-108.46,-224.77,133.43,26.67,14.49],[-100.0,-239.0,130.0,25.0,13.5],
  [-96.71,-249.92,131.09,22.67,12.39],[-95.87,-260.08,133.77,20.33,11.25],[-98.0,-271.0,134.0,18.0,10.08],[-103.84,-284.71,129.98,15.0,8.9],
  [-111.93,-294.39,123.77,12.0,7.52],[-123.0,-299.0,115.0,9.0,5.94],[-131.61,-296.69,108.04,6.1,3.82],[-138.37,-289.67,102.38,3.19,1.89],
  [-146.0,-282.0,96.0,0.29,0.16]
 ]);
 const ringCount=33;
 const rings=Array.from({length:ringCount+1},(_,j)=>{
  const [x,y,z,w,d,pitch,roll,angle]=path(j/ringCount);
  const wide=V(cos(roll),sin(roll),0);
  const face=V(-sin(roll)*sin(pitch),cos(roll)*sin(pitch),cos(pitch));
  if(!ball){
     const [cx,cy,cz,cw,cd]=cascade(j/ringCount);
     return {center:V(cx,cy,cz),wide,face,w:cw,d:cd,angle};
   }
   return {center:V(x,y,z),wide,face,w,d,angle};
 });
 // Shape the inner coil in its own moving frame. Hold the root clear
 // of the collar and let the outside strand roll out across the shoulder.
 if(!ball){
   const settled=rings.map(r=>settle(r.center.clone(),true));
   // Smooth the centreline after allowing for collar clearance. Keep
   // endpoints fixed. This removes the elbow where the braid changes bones.
   const centreline=settled.map((pt,i)=>{
     const mean=pt.clone().multiplyScalar(6);
     for(const k of [-2,-1,1,2])mean.addScaledVector(settled[min(ringCount,max(0,i+k))],Math.abs(k)===2?1:4);
     const v=i/ringCount;
     return pt.clone().lerp(mean.multiplyScalar(1/16),smooth(v,.02,.19)*(1-smooth(v,.81,1)));
   });
   const turns=centreline.map((_,i)=>centreline[min(i+2,ringCount)].clone()
     .sub(centreline[max(0,i-2)]).normalize());
   for(const [i,r] of rings.entries()){
     r.delta=centreline[i].clone().sub(settled[i]);
     const t=i/ringCount,h=smooth(t,.15,.38)*(1-smooth(t,.71,.95));
     const tangent=turns[i],side=V(1,0,0);
     side.addScaledVector(tangent,-side.dot(tangent)).normalize();
     const facing=tangent.clone().cross(side).normalize();
     r.wide.lerp(side,h*0.84).normalize();
     r.face.lerp(facing,h*0.84).normalize();
   }
 }
 function wave(id,n,bias,light){
  grid(n,ringCount,(u,v,i,j)=>{
   const {center,wide,face,w,d,angle}=rings[j];
   const a=(u-.5)*turn,f=sin(PI*v);
   const sweep=angle+bias+(ball ? .12 : .30)*sin(v*turn*2+id*3);
   const b=id?sweep+((ball ? .41 : .24)+.21*f)*sin(a):a;
   const relief=id?(.20+f)*min(w,d)*((ball ? .28 : .39)*cos(a)-.032):0;
   const pt=center.clone().addScaledVector(wide,(w+relief)*sin(b))
     .addScaledVector(face,(d+relief)*cos(b));
    drape(pt);settle(pt,true);
    if(!ball){
      // Roll the top edge over into the first turn below the bow.
      const rise=smooth(v,.06,.22)*(1-smooth(v,.31,.42));
      const shift=smooth(pt.z,26,113);
      pt.add(rings[j].delta);
      pt.y+=rise*(5-12*shift);
      pt.x-=rise*(12-6*shift);
      pt.z+=rise*7*shift;
      const curl=smooth(v,.18,.4)*(1-smooth(v,.4,.57));
      pt.y-=curl*(pt.x+106)*.35;
      pt.x-=curl*7;
      // Keep the bottom coil away from the leather belt.
      pt.x-=12*smooth(v,.57,.7)*(1-smooth(v,.77,.94));
    }
   // Vary the reflected strand edge along the twist and narrow the
   // bright ridge as each strand turns underneath the ponytail.
   const gloss=(.57+.52*f+.13*v+.12*cos(v*turn*3+id*2))*(.88+.12*cos(a))*(ball?1:(id?1:.75));
   return [...pt.toArray(),C(0xffffff).multiplyScalar(light*gloss*(ball||!id?1:(.70+.55*cos(a))*(.95+.18*sin(8*PI*v+id))))];
  },'Hair / Chest wave '+id,false,over,pigment,.076*sin(id*2.2));
 }
 wave(0,8,0,.62);
 wave(1,6,0,ball?1.15:1.1);
 wave(2,6,ball?1.34:1.21,ball ? .78 : .62);
 wave(3,6,ball?-1.32:-1.24,ball ? .91 : .83);
 const right=V(-.72,.05,.7);
 // Loose shapes extend beyond the ridged surface. Bury their first rings
 // and taper the tips independently to break up the lower silhouette.
 strand('Face of curl',ball?[[-134,-39,84,2],[-161,-46,117,5],[-159,-63,151,9],[-142,-76,174,8],[-110,-85,186,7],[-81,-107,192,4],[-76,-135,185,.14]]:
   [[-132,-16,42,2],[-153,-41,104,7],[-154,-70,159,11],[-140,-94,179,12],[-136,-119,186,8],[-152,-153,183,4],[-184,-173,174,.14]],right,5,16,1.04,over);
 strand('Loop',[[-150,-29,84,1],[-171,-45,133,3],[-182,-67,157,5],[-185,-94,164,6],[-183,-119,175,4],[-193,-143,174,4],[-211,-142,177,2],[-217,-126,169,.14]],right,4,15,1.07,over);
 strand('Wisp',ball?[[-133,-5,1,1],[-166,-5,36,3],[-190,-15,83,3],[-195,-39,125,2],[-186,-70,155,1.2],[-163,-89,164,.1]]:
   [[-133,-5,1,1],[-166,-5,36,3],[-205,-22,86,2.6],[-216,-47,123,2.3],[-201,-78,158,1.3],[-181,-87,162,.12]],right,4,13,1.18,over);
 strand('Teardrop',[[-107,-128,179,2],[-159,-151,172,4],[-185,-178,164,4],[-201,-209,149,3],[-194,-247,122,2],[-169,-256,113,.16]],Z,4,14,1.05,over);
 strand('Narrow cascade',[[-120,-53,119,1],[-78,-63,151,4],[-49,-82,171,4],[-43,-112,184,3],[-57,-139,186,1.5],[-84,-152,184,.1]],Z,4,13,1.08,over);
 strand('Lower hook',[[-150,-189,167,2],[-172,-216,155,10],[-154,-249,140,12],[-131,-275,139,10],[-124,-304,117,7],[-143,-318,91,4],[-165,-301,82,.1]],Z,5,16,1.03,over);
 strand('Lower tip',[[-121,-225,136,3],[-103,-248,135,9],[-78,-263,130,11],[-66,-290,156,7],[-71,-317,139,4],[-94,-337,102,2],[-110,-331,100,.14]],Z,5,15,1.13,over);
 // The outer strands brush the mantle. Follow the shoulder as the arm
 // lifts, then hand the tips back to the tail before they leave the cape.
 function along(x,y){
   const h=(base-y)/scale;
   const w=smooth(-x,.10,.22)*smooth(h,8,148)*(1-smooth(h,196,273));
   if(h<48){
     const head=(1-w)*(1-smooth(h,-32,48));
     return {Chest:1-w-head,RightShoulder:.32*w,RightArm:.68*w,Head:head};
   }
   const p=.075*smooth(h,196,290);
   return {Chest:1-w-p,RightShoulder:.32*w,RightArm:.68*w,Ponytail:p};
 }
 if(!ball){
   const flow=spline([
  [-122.0,30.0,-52.0,9.0,5.4],[-131.61,17.73,-44.91,11.67,6.65],[-140.23,6.72,-38.73,14.33,7.74],[-148.0,-3.0,-28.0,17.0,8.67],
  [-153.39,-9.12,-11.93,18.33,9.23],[-155.59,-11.05,4.62,19.67,9.77],[-158.0,-14.0,23.0,21.0,10.29],[-161.61,-19.14,43.42,21.0,10.36],
  [-164.62,-24.28,61.47,21.0,10.43],[-168.0,-32.0,81.0,21.0,10.5],[-170.99,-39.5,100.18,21.0,10.64],[-173.58,-47.53,116.65,21.0,10.78],
  [-177.0,-62.0,129.0,21.0,10.92],[-179.22,-73.7,132.13,20.33,11.12],[-181.02,-85.03,130.52,19.67,11.28],[-183.0,-97.0,126.0,19.0,11.4],
  [-185.87,-107.98,116.11,20.0,11.47],[-188.3,-116.03,104.39,21.0,11.48],[-189.0,-128.0,99.0,22.0,11.44],[-187.82,-145.23,107.98,21.0,11.48],
  [-184.56,-156.04,125.82,20.0,11.47],[-177.0,-170.0,141.0,19.0,11.4],[-170.92,-178.73,144.93,18.67,11.2],[-164.09,-186.39,145.98,18.33,11.0],
  [-157.0,-195.0,144.0,18.0,10.8],[-150.11,-204.57,136.87,16.33,10.34],[-145.37,-211.93,127.17,14.67,9.78],[-140.0,-222.0,119.0,13.0,9.1],
  [-136.64,-230.22,115.59,11.0,7.88],[-133.9,-238.15,114.1,9.0,6.6],[-130.0,-246.0,116.0,7.0,5.25],[-127.49,-249.06,119.12,4.74,3.32],
  [-125.38,-250.42,123.33,2.48,1.61],[-123.0,-252.0,128.0,0.22,0.13]
 ]);
   // The shoulder tangent turns through two planes at once. Keep the
   // cross-section level as it bends so the inside edge never creases over.
   grid(8,32,(u,v)=>{
     const [x,y,z,w,d]=flow(v),a=turn*(u-.5),lift=1-smooth(v,.12,.34);
     const body=sin(PI*v);
     const t=w*(1+.22*body)*sin(a),f=d*(1+.52*body)*cos(a);
     const light=.77+.3*sin(PI*v)+.12*cos(5*PI*v);
     const underside=6*smooth(v,.14,.32)*(1-smooth(v,.6,.88))*max(0,-sin(a));
     return [...settle(V(x-f,y+lift*t,z+t*(1-lift)+.26*f-underside+5*body)).toArray(),C(0xffffff).multiplyScalar(light*(.81+.21*cos(a)))];
   },'Hair / Outer curl',false,along,pigment,.02);

   // The second, flatter turn sits outside the upper arm. The broad axis
   // rotates from vertical above the shoulder to fore-aft down the sleeve.
   const side=spline([
  [-117.0,29.0,-58.0,8.0,4.8],[-132.41,19.58,-54.91,11.0,6.6],[-146.23,11.15,-52.36,14.0,8.4],[-159.0,3.0,-44.0,17.0,10.2],
  [-167.51,-2.34,-28.87,18.33,11.06],[-170.85,-4.68,-12.0,19.67,11.93],[-174.96,-9.6,6.0,21.0,12.81],[-182.54,-19.83,25.73,22.67,13.07],
  [-189.37,-31.18,42.06,24.33,13.22],[-196.0,-45.0,60.0,26.0,13.26],[-198.09,-52.06,71.14,26.08,12.61],[-199.34,-58.78,80.96,26.16,11.95],
  [-203.1,-68.55,87.06,26.24,11.28],[-208.94,-77.71,86.89,26.83,11.71],[-214.85,-85.22,82.23,27.41,12.15],[-219.6,-94.0,76.0,28.0,12.6],
  [-222.31,-103.55,67.58,27.33,12.21],[-222.77,-111.84,58.97,26.67,11.82],[-222.0,-123.0,55.0,26.0,11.44],[-220.49,-135.28,58.25,24.67,11.35],
  [-218.15,-144.39,66.41,23.33,11.2],[-215.0,-153.0,77.0,22.0,11.0],[-211.27,-163.04,93.71,22.33,10.94],[-207.53,-169.16,110.31,22.67,10.88],
  [-199.0,-177.0,126.0,23.0,10.81],[-191.94,-181.33,133.14,22.0,10.56],[-184.09,-185.12,137.78,21.0,10.29],[-176.0,-191.0,138.0,20.0,10.0],
  [-168.95,-200.09,130.05,18.0,9.3],[-166.89,-207.06,117.35,16.0,8.53],[-163.0,-216.0,105.0,14.0,7.7],[-158.56,-222.82,98.38,12.33,6.99],
  [-153.94,-229.29,93.53,10.67,6.22],[-148.0,-237.0,92.0,9.0,5.4],[-140.95,-247.43,95.88,7.67,4.47],[-135.38,-255.4,103.86,6.33,3.59],
  [-127.0,-261.0,113.0,5.0,2.75],[-123.4,-261.5,115.54,3.42,1.82],[-119.91,-260.77,117.64,1.83,0.95],[-116.0,-260.0,120.0,0.25,0.12]
 ]);
   const sleeve=(x,y)=>along(x,y-.033*(1-smooth(base-y,.055,.125)));
   function ripple(name,n,shade,slice=0){
    grid(n,34,(u,v)=>{
     const [x,y,z,w,d]=side(v),a=turn*(u-.5),rise=1-smooth(v,.16,.36);
     const bend=.53*cos(5*PI*v-.26)-.17*v;
     const angle=slice?bend+.36*sin(a):a;
     // Keep the oval normal to the falling curl as it rolls over the shoulder.
     const cut=w*sin(angle),depth=d*(cos(angle)+(slice?.32*cos(a):0));
     const phi=(1-rise)*PI*.5;
     const light=shade*(.77+.26*cos(a)+.23*sin(PI*v)-.15*cos(6*PI*v));
     const turnY=3*sin(2*angle)*sin(PI*v)+9*max(0,-sin(angle))*(1-smooth(v,.18,.29))*smooth(v,.08,.18);
     // The crest rolls towards the back of the mantle before it falls.
     // Offset the outer section only, leaving the inner lock above the clasp.
     const p=settle(V(x-depth,y+cos(phi)*cut+turnY,z+cut*sin(phi)+.25*depth));
     const bridge=smooth(v,.035,.21)*(1-smooth(v,.216,.37));
     const under=.5-.5*sin(angle);
     p.x-=3*bridge;
     p.y-=22*bridge*(.63+.60*under);
     p.z-=34*bridge*(.16+.84*under);
     return [...p.toArray(),C(0xffffff).multiplyScalar(light)];
    },'Hair / '+name,false,sleeve,pigment,slice?.033:-.045);
   }
   ripple('Side mantle',8,.79);
   ripple('Shoulder ridge',5,1.22,1);
   const sideView=V(-1,0,.16);
   strand('Shoulder flick',[[-191,-45,65,3],[-220,-58,100,9],[-232,-80,112,12],[-230,-104,98,12],
      [-240,-123,71,9],[-241,-129,42,6],[-235,-119,26,3],[-224,-104,22,.13]],sideView,5,22,1.21,sleeve);
   strand('Copper return',[[-229,-139,70,2],[-242,-155,96,6],[-242,-178,147,9],
      [-220,-202,169,9],[-190,-222,149,5],[-177,-234,130,3],[-172,-228,146,.16]],sideView,5,17,.94,sleeve);
 }
 strand('Right temple streak',[[-44,214,63,3],[-81,181,76,15],[-96,145,69,11],[-114,131,44,5],[-112,121,14,.14]],browR,5,11,.69);
 const short=[
 [[-93,51,-50,11],[-101,16,-80,28],[-146,-32,-76,34],[-168,-65,-87,31],[-149,-105,-113,24],[-168,-142,-120,11],[-193,-129,-118,.2]],
 [[-97,47,-55,7],[-112,12,-69,17],[-147,-26,-83,25],[-163,-81,-94,19],[-137,-109,-109,8],[-127,-135,-117,.16]],
 [[-94,42,-54,6],[-123,7,-72,12],[-151,-38,-69,15],[-170,-71,-67,12],[-193,-118,-63,7],[-181,-145,-77,.14]],
 [[-102,38,-55,4],[-139,9,-78,7],[-175,-48,-80,5],[-181,-100,-80,3],[-168,-119,-72,.22]]
 ];
 short.forEach((p,i)=>strand('Short tail '+i,p.map(([x,y,z,w])=>[ball?x:x-8*smooth(-y,0,52),y,z-(ball?136:65)*smooth(-y,-9,100),w]),V(-.41,0,-.92),6,15,.82+.13*i,trail,ball));

 // Fine clumps sit on the lofted crown, then lift clear of the part.
 for(const s of [-1,1]){
   const towards=V(s*.92,.1,.35);
   strand('Swept wisp '+s,ball?
     [[94*s,165,26,1.6],[108*s,152,-11,3],[114*s,123,-47,3],[104*s,91,-48,2],[91*s,76,-28,.12]]:
     [[28*s,234,37,2],[65*s,238,14,3.1],[96*s,206,-21,3.5],
     [122*s,164,-49,3],[128*s,119,-48,1.8],[104*s,79,-27,.15]],towards,4,16,1.16);
   strand('Ear curl '+s,[[96*s,165,40,2],[104*s,139,45,4.5],[106*s,119,30,3.6],
     [94*s,99,40,2.3],[90*s,81,44,1.7],[92*s,73,53,.14]],towards,4,14,1.02);
   strand('Temple arc '+s,ball?
     [[54*s,206,86,1],[84*s,193,83,3],[101*s,163,63,3],[121*s,143,63,2],[125*s,150,68,.12]]:
     [[51*s,213,76,1],[78*s,218,74,2.7],[110*s,191,63,2.1],
     [131*s,152,49,1.8],[132*s,127,37,1.2],[123*s,111,36,.14]],towards,4,12,1.13);
 }
 strand('Nape curl',[[-51,196,-86,5],[-84,180,-82,7],[-109,141,-100,6],
   [-122,99,-111,3.6],[-128,81,-89,2],[-115,96,-77,.12]],scalp,5,18,1.06);
 strand('Reverse sweep',ball?
     [[-63,179,-79,6],[-87,153,-95,16],[-102,124,-96,17],[-104,90,-85,8],[-96,69,-64,.14]]:
     [[-49,235,-45,4],[-82,215,-56,14],[-104,180,-69,18],
   [-106,145,-80,19],[-99,112,-91,15],[-88,90,-90,6],[-84,74,-78,.14]],scalp,7,17,.93);
 strand('Rift',ball?
     [[-72,178,-74,3],[-94,147,-98,5],[-110,119,-94,4],[-108,89,-74,.14]]:
     [[-32,235,-24,1],[-81,217,-32,5],[-100,173,-57,7],[-114,141,-74,5],
   [-116,116,-81,2],[-114,84,-72,.14]],scalp,4,15,1.19);
 strand('Part flyaway',ball?
     [[4,224,58,2],[-42,244,69,2.5],[-76,230,64,2.2],[-112,214,58,1.4],[-125,193,57,.15]]:
     [[3,227,49,2],[-36,244,47,2.3],[-66,235,51,2.1],[-93,219,52,1.5],
   [-107,196,53,1.1],[-105,175,39,.15]],browR,4,17,1.14);

 // Bridge the narrow part above the right temple, under the high flick.
 strand('Temple feather',[[-49,224,53,2],[-71,212,41,13],[-80,201,37,15],
   [-88,189,37,12],[-95,175,36,10],[-103,158,22,6],[-101,144,4,.16]],scalp,6,16,.91);

 // Silk accessories and laurel pin.
 decorations({grid,C,trail,ball});
}
function decorations({grid,C,trail,ball}){
 const pin=ball?V(-117,43,-87):V(-128.0,44.0,-56.0);
 const linen=0xffebd4,peach=0xb18467,cream=0xfff6e6;
 function bead(name,center,radii,colour,n=8,m=5,axis=Z){
  const width=Y.clone().cross(axis).normalize();
  grid(n,m,(u,v,i,j)=>{
   const a=u*turn,b=(v-.5)*3.12;
   const p=center.clone().addScaledVector(width,radii[0]*sin(a)*cos(b)).addScaledVector(Y,radii[1]*sin(b)).addScaledVector(axis,radii[2]*cos(a)*cos(b));
   return [...p.toArray(),C(typeof colour==='function'?colour(i,j):colour).multiplyScalar(.73+v*.37)];
  },name);
 }
 // Spread the folded silk from a pinched waist. A narrow return at the
 // far rim folds back into the underside, which stays darker in profile.
 function loop(name,span,rise,width,lift){
  const out=span.clone().normalize().cross(Y);
  // A pinched valley runs through each face of the silk. Curve the
  // underside back up inside the loop and shade it with the warm lining.
  grid(12,8,(u,v,i)=>{
   const a=(u-.5)*turn,edge=sin(a),f=sin(v*PI);
   const r=8+width*(1.46*v-.57*pow(v,5));
   const d=(4+v*17+6*f)*(1-pow(v,9));
   const crease=pow(max(0,1-Math.abs(edge+.14-.22*v)*1.36),3);
   const p=pin.clone().addScaledVector(span,v-.085*edge*edge*v-.05*sin(a*2)*f);
   p.addScaledVector(Y,r*edge+rise*v+lift*f-3*v*edge*edge+6*f*cos(a));
   p.addScaledVector(out,(d-f*11*crease)*cos(a)+f*(5*sin(3*a)+2)+v*9*edge+v*v*4*cos(a));
   // Keep the forward fold above the crossing tail at the nape.
   if(!ball&&span.z>0)p.add(V(-19*f,8*f,13*f));
   const hem=smooth(v,.85,1);
   const shade=ball?.33+.67*smooth(v,0,.69)-.44*crease*f-.33*max(0,-edge)-.14*hem:
     .38+.60*smooth(v,0,.58)-.61*crease*f-.27*max(0,-edge)-.095*hem;
   const colour=C(cream).lerp(C(0xb6815d),.79*crease*f+.32*max(0,-edge)+.23*hem);
   if(!ball){p.z-=8*v;p.x+=6*v;}
   return [...p.toArray(),colour.multiplyScalar(shade+.08*f*sin(a*3))];
  },'Bow / '+name);
 }
 if(ball)loop('outer silk',V(-73,0,-47),21,28,5);
 loop('inner silk',ball?V(57,0,-48):V(58,0,-51),ball?-9:-14,ball?25:27,3);
 if(ball)loop('rolled edge',V(-22,0,61),11,15,2);
 else{
   // Fold both sides over the binding. Keep the recessed lining darker than the fold.
   const edges=[[[-128.0,44.0,-54.0,8.0],[-135.78,47.19,-61.2,13.5],[-144.0,50.0,-68.0,19.0],[-154.9,52.78,-74.49,22.5],[-166.0,54.0,-81.0,26.0],[-180.29,52.28,-92.2,27.5],[-194.0,49.0,-104.0,29.0]],
    [[-132.0,45.0,-53.0,9.0],[-128.08,40.87,-38.62,12.0],[-123.0,36.0,-25.0,15.0],[-117.06,31.53,-16.66,18.0],[-111.0,26.0,-9.0,21.0],[-107.17,19.75,-1.48,23.5],[-104.0,13.0,6.0,26.0]]];
   for(const [id,P] of edges.entries()){
     const path=spline(P);
     grid(12,8,(u,v)=>{
       const [x,y,z,r]=path(v),a=(u-.5)*turn,h=sin(a),side=cos(a),f=sin(v*PI);
       const w=r*h,fold=pow(max(0,1-Math.abs(h+.15-v*.32)),4);
       const roll=side*((id?8:10)+(id?6:10)*f+5*v-9*f*fold)*(1-pow(v,8));
       const hem=v*v*h*h;
       const p=V(x+(id?-5:4)*hem+(id?-.81:-.51)*roll+(id?-.15:.08)*w+f*(id?-3:1),
          y+w*(id?.86:.91)+v*(id?0:2)-3*hem,
          z+(id?.77:.85)*roll+w*(id?.43:.1)+(id?-7:6)*hem+(id?5*f:0));
       const line=pow(max(0,1-Math.abs(h+.39-.34*v)*2),2);
       const ridge=Math.pow(max(0,1-Math.abs(h+.5)*2.18),2);
       const lit=.9+.09*side+.13*h;
       const shade=.38*line*f+.75*ridge*smooth(v,.04,.71)+.47*(1-smooth(v,0,.78))+.04*(1-side)+.29*max(0,-h)+.31*smooth(v,.84,1);
       return [...p.toArray(),C(cream).lerp(C(0x74432b),min(.92,shade)).multiplyScalar(lit)];
     },'Bow / '+(id?'placket':'turned loop'));
   }
 }
 // A satin strip crosses the bunched silk on the bias. The doubled
 // edge sits on the return fold and the narrow valley catches its shadow.
 grid(ball?16:12,10,(u,v,i,j)=>{
   const a=turn*u,b=2*v-1,edge=[.01,.74,.92,1,.96,.92,1,1,.95,.72,.01][j];
   const r=(ball?20:21)*edge,h=r*sin(a),d=r*cos(a),bias=(ball?14:16)*b+.46*h;
   const p=pin.clone().add(ball?V(.22*d-bias-5,h+.12*d,.95*d+.22*bias-12):
     V(.32*d-bias-4,h+.12*d,1.24*d+.32*bias-1));
   const dye=[0xf5d6b7,linen,0xc78b65,cream,0xfff6de,0xc48a60,cream,linen,cream,0xb88868,linen][j];
   return [...p.toArray(),C(dye).multiplyScalar(.85+.19*sin(a)+.1*sin(2*a+v))];
 },'Bow / tie');
 function ribbon(s){
  const span=ball?246:307;
  grid(4,13,(u,v,i,j)=>{
   const edge=2*u-1,flare=smooth(v,0,.52),swing=sin(v*PI);
   const angle=.43*s+.54*sin(v*5+s)*swing;
   const half=8+9*smooth(v,0,.33);
   const x=pin.x+(ball?14:29)*flare+s*(8+(ball?23:31)*flare)+8*sin(5*v)*swing+edge*half*cos(angle);
   const z=pin.z-(ball?157:132)*sin(min(1,v*1.8)*PI*.5)-14*swing
    +8*sin(6*v+s)*swing+edge*half*sin(angle)+3*edge*edge;
   const y=pin.y-(span-s*8)*v+(j===13?16*(1-Math.abs(edge))-3*edge*s:0);
   const c=C([0xb78871,linen,cream,0xffeedb,0xd0ab8e][i]);
   return [x,y,z,c.multiplyScalar(.56+.38*smooth(v,0,.23)+.08*sin(7*v+s))];
  },s===1?'Bow / left ribbon':'Bow / right ribbon',false,trail);
 }
 ribbon(-1);ribbon(1);
 // The left temple carries three enamel blossoms, each laid over a
 // separately modelled, chased brass stem and a small hanging cabochon.
 const axis=V(.66,.07,.78).normalize(),h=Y.clone().cross(axis).normalize();
 const place=(p,x,y,d)=>p.clone().addScaledVector(h,x).addScaledVector(Y,y).addScaledVector(axis,d);
 const pinC=V(88,168,87);
 // Seat the pin on the swept temple, including the hanging jewel.
 bead('Pin / setting',place(pinC,1,0,-5),[15,17,7],0xb15b22,7,4,axis);
 function blade(name,p,angle,len,w,col,turns=3){
  const x=cos(angle),y=sin(angle);
  grid(2,turns,(u,v,i,j)=>{
   const edge=2*u-1,r=w*pow(sin(v*3.11+.01),.58)*(.6+v*.75);
   const s=len*v;
   const pt=place(p,x*s-y*edge*r,y*s+x*edge*r,(i===1?1.75:.35)*sin(v*PI)+.21*s);
   return [...pt.toArray(),C(col[i]).multiplyScalar(.74+.26*v)];
  },'Pin / '+name);
 }
 const gilt=[0x8b431d,0xffcf67,0xca7622];
 for(const [n,x,y,a,l,w] of [[0,5,-7,.19,43,1.8],[1,13,-4,1.37,32,4],[2,19,-3,.84,30,4.3],[3,20,-4,.02,29,4.5],[4,19,-6,-.52,24,4.8],[5,4,-9,-2.48,26,4.2],[6,-7,8,2.26,25,5],[7,-9,5,2.67,18,4.3],[8,6,-5,-1.22,23,2.8]]){
  blade('leaf '+n,place(pinC,x,y,-4),a,l,w,gilt,4);
 }
 function daisy(id,x,y,d,size){
  const p=place(pinC,x,y,d);
  for(let j=0;j<5;j++){
   const angle=j*turn/5+.23*id;
   grid(2,4,(u,v,i)=>{
    const side=(2*u-1)*size*.44*pow(sin(.03+v*3.09),.47)*(.58+.7*v);
    const d=size*v;
    const pt=place(p,d*cos(angle)-side*sin(angle),d*sin(angle)+side*cos(angle),
     3*v*v+sin(v*PI)*(i===1?2.4:.4));
    return [...pt.toArray(),C([0xe6c1a0,cream,0xfff9ef][i]).multiplyScalar(.66+.42*v)];
   },'Pin / petal '+id+'-'+j);
  }
  bead('Pin / gold '+id,place(p,0,0,2),[3.6,3.6,3.3],0xffb737,6,3,axis);
 }
 daisy(0,-3,12,2,12);daisy(1,-13,-4,3,14);daisy(2,9,-10,3,12);
 bead('Pin / bezel',place(pinC,14,-28,3),[6.7,8.6,3],0xe7a437,8,4,axis);
 bead('Pin / glass',place(pinC,14,-28,6),[5.5,7.4,4],(i,j)=>j===3&&i===7?cream:[0x183a32,0x10b8a4,0x007778,0x164647,0x1c4146][j],8,4,axis);
}
