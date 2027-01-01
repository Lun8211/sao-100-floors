// MIT · ai_assisted: true · human_reviewed: true
// Rain, second travel study. Cut each panel in the original 054 bind space,
// in millimetres, then grade the patterns around the joints of the actor.
import * as T from 'three';
import {panels,clothAtlas} from './rain-fabric.js';
const {sin,cos,PI,pow,abs,sign,max,min}=Math;
const TAU=2*PI,front=a=>max(cos(a),0);
const lerp=(a,b,t)=>a+(b-a)*t;
const rise=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const round=(x,f)=>sign(x)*pow(abs(x),f);
const gold=0xf1b553,ink=0x301920,jade=0x1d3e44,cream=0xffebd7;
function jacket(x,y){
 const hips=1-rise(1.067,1.145,y),chest=rise(1.145,1.288,y);
 return {Hips:hips,Spine:1-hips-chest,Chest:chest};
}
function seat(x,y){
 // Leave the embroidery at the waistband anchored. Below the hip,
 // translate each skirt panel gradually towards the advancing thigh.
 const k=.305*rise(0,.166,1.005-y),l=rise(-.115,.115,x)*k;
 return {Hips:1-k,LeftUpLeg:l,RightUpLeg:k-l};
}
function cape(x,y,z){
 const w=rise(.10,.22,abs(x))*(1-rise(1.298,1.448,y));
 const side=x<0?'Right':'Left';
 return {Chest:1-w,[side+'Shoulder']:.32*w,[side+'Arm']:.68*w};
}
export function costume(add){
 const atlas=clothAtlas();
 function panel(name,bind,tex,n,rows,cut){
   const cloth=panels[tex],vert=[],col=[],uv=[],faces=[];
   const tailored=bind==='Hips'||bind===seat||bind===jacket;
   const boot=bind==='LeftFoot'||bind==='RightFoot'||
     ['Laced riding boot','Leather boot straps','Calf fastener','Buckle stud'].includes(name);
   rows.forEach((row,j)=>{
     for(let i=0;i<=n;i++){
       const u=i/n,v=j/(rows.length-1);
       const [x,y,z,lit=1,a=u,b=v,dye=typeof tex==='number'?tex:0xffffff]=cut(row,u,v,i,j);
       // Lift the double belt and let the pleats hang below the outer panels.
       // Apply the same grade to the piping, lining, satchel and buckle.
       const waist=rise(858,1010,y)*(1-rise(1089,1258,y));
       const skirt=1-rise(850,1040,y);
       // Scale the whole boot, including its hardware, about the calf line.
       const px=tailored?x*(.90-.085*skirt):boot?x-(x-sign(x)*103)*(.075+.077*(1-rise(104,205,y))):x;
       const py=tailored?y+62*waist-(name==='Pleated underskirt'?40:14)*skirt:y;
       vert.push(px*.001,py*.001,z*(tailored?1-.147*skirt:boot?1-.116*(1-rise(85,162,y)):1)*.001);
       col.push(...new T.Color(dye).multiplyScalar(lit).toArray());
       if(cloth)uv.push((cloth[0]+a*cloth[2])/2048,1-(cloth[1]+b*cloth[3])/2048);
       const q=vert.length/3-1;
       if(i&&j)faces.push(q-n-2,q-1,q,q,q-n-1,q-n-2);
     }
   });
   const g=new T.BufferGeometry();
   g.setIndex(faces);
   g.setAttribute('position',new T.Float32BufferAttribute(vert,3));
   g.setAttribute('color',new T.Float32BufferAttribute(col,3));
   if(cloth)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   add(g,new T.MeshBasicMaterial({vertexColors:true,map:cloth?atlas:null,side:T.DoubleSide}),bind,name);
 }
 // Round patterns are measured in horizontal sections [height, radius X,
 // radius Z, centre X, centre Z, brightness, fraction down the pattern].
 function tube(name,bind,tex,n,rows,tailor){
   panel(name,bind,tex,n,rows,([y,w,d,x=0,z=0,l=1,t],u,v,i,j)=>{
     const a=(u-.5)*TAU;
     const p=[x+w*sin(a),y,z+d*cos(a),l*(.92+.08*cos(a)),u,t??v];
     if(tailor)tailor(p,a,i,j);
     return p;
   });
 }
 function jewel(name,bind,c,x,y,z,w,h,d,n=8){
   panel(name,bind,c,n,[[1,0,.64],[.85,.53,1],[.51,.88,1.13],[.03,1,1.2]],
     ([r,f,l],u)=>[x+w*r*sin(u*TAU),y+h*r*cos(u*TAU),z+d*f,l*(1+.33*cos(u*TAU+.57))]);
 }
 function beltRadius(y){
   return 108-.34*(y-1100)+max(1082-y,0)*.15+max(1048-y,0)*.26;
 }
 function beltFront(x,y){
   const radius=beltRadius(y);
   return (.734*radius+7)*Math.sqrt(max(0,1-(x/(radius+5))**2));
 }
 function buckle(bind,x,y,w,h,slope=0){
   panel('Hammered buckle',bind,gold,12,[0,1.57,3.14,4.71,TAU],(v,u)=>{
     const a=TAU*u,b=(h+4*cos(v))*round(cos(a),.29),r=(w+4*cos(v))*round(sin(a),.29);
     const py=y+b+r*slope;
     return [x+r,py,beltFront(x+r,py)+2+4*sin(v),1+.34*cos(a+.52)+.26*sin(v)];
   });
 }
 tube('Neck','Neck',0xffceaa,12,[[1513,37,34,0,-11,.57],[1469,35,37,0,-8,.83],[1401,45,47,0,-6,.73]]);
 // Funnel collar. The front widens toward the clasp and moves from neck
 // to chest weights gradually so that the cape cannot slice across the vine.
 const highNeck=(x,y)=>{
   const n=rise(1.38,1.456,y);
   return {Neck:n,Chest:1-n};
 };
 tube('Embroidered neckband',highNeck,'gorget',16,[
   [1466,38,43,0,-7,.68,0],[1469,51,57,0,-7,1,.015],
   [1446,56,72,0,-5,1.08,.195],[1421,63,91,0,-3,1,.43],
   [1395,74,112,0,-2,.95,.71],[1361,86,124,0,-2,.78,1]
 ],(p,a)=>{
   p[1]-=(12*front(a)+11*front(a)**18)*rise(1350,1450,p[1]);
   p[4]=.5+round(a/PI,.74)*.5;
 });
 const throat=[[1448,57,66,.845,.58],[1452,68,75,.796,1.24],
   [1445,73,83,.732,1],[1419,81,100,.504,.96],
   [1394,93,118,.292,.89],[1368,104,126,.103,.84]];
 function lapel([y,w,d,g,l],u,v,i,j){
   const a=lerp(g,TAU-g,u);
   return [w*sin(a),y-(1-v)*19*front(a),d*cos(a)-3,l,u,v,j===1?gold:jade];
 }
 panel('Stand collar',highNeck,jade,18,throat,lapel);
 for(const s of [-1,1]){
   panel('Gold lapel braid',highNeck,gold,2,throat,(row,u,v,i,j)=>{
     const [x,y,z]=lapel(row,.009*u,v,i,j);
     return [x*s,y,z+1.4,1.1-.34*v+.39*(i===1)];
   });
 }
 // Both the fitted vest and tucked ivory placket follow the same sections.
 const ribs=[
  [1399,75,61,-4,.7,0],[1382,149,89,0,.7,.086],[1358,163,102,1,.88,.18],
  [1308,157,112,6,.98,.32],[1272,154,116,8,1.09,.43],[1244,146,109,5,.97,.52],
  [1215,133,96,2,.74,.615],[1186,119,85,0,.93,.69],[1156,106,77,0,.99,.8],
  [1125,101,73,0,.92,.89],[1080,107,79,0,.74,1]
 ];
 function body([y,w,d,z,l,t],a,extra){
   const crest=front(a)*Math.exp(-(((t-.44)/.18)**2));
   return [sin(a)*(w+extra),y,z+cos(a)*(d+extra)+13*crest*sin(abs(a)*3.5),l*(.95+.043*cos(18*a))];
 }
 panel('Laurel doublet',jacket,'gilet',28,ribs,(row,u)=>[...body(row,(u-.5)*TAU,0),u,row[5]]);
 const darts=[.34,.35,.42,.526,.52,.46,.42,.33,.19,.012,.004];
 panel('Pintuck front',jacket,'shirt',16,ribs.slice(0,10),(row,u,v,i,j)=>{
   const a=(2*u-1)*darts[j],p=body(row,a,5);
   p[2]+=i%2===0?1:-.7;p[3]*=1+.046*cos(i*PI);
   return [...p,u,v];
 });
 // Two bias-cut panels. The neckline falls quite steeply at the brooch,
 // unlike the almost horizontal hem when seen from the side.
 const capeCut=[
   [1429,73,83,.56,.00,1],[1422,90,95,.453,.09,1.04],
   [1412,140,108,.189,.2,1],[1405,171,119,.032,.29,1.03],
   [1392,192,130,.061,.4,1],[1369,208,137,.138,.48,.99],
   [1337,217,147,.252,.59,1],[1305,226,151,.433,.73,.98],
   [1260,234,151,.61,.86,.99],[1243,239,152,.713,.939,1],
   [1237,240,153,.742,.991,1.15],[1240,237,148,.743,1,.43]
 ];
 function shoulder([y,w,d,g,t,l],u,inner=0){
   const a=lerp(g,PI,u),f=front(a),ridge=cos(a*12-t*.7)*2.75;
   const lift=-40*f*(1-t)+61*f*f*t*t-9*t*max(0,-cos(a));
   const fall=rise(.35,.95,Math.abs(sin(a)));
   const width=w*(1-.082*Math.sin(PI*t)-.025*t);
   return [(width+ridge*t-inner)*sin(a),y+lift+ridge*t-inner*.4+11*t-21*fall*t+6*f,(d+ridge-inner)*round(cos(a),.73)+f*t*14,
     l*(.95+.033*ridge),u,t];
 }
 for(const s of [-1,1]){
   panel('Laurel mantle',cape,'mantle',18,capeCut,(row,u)=>{
     const p=shoulder(row,u);p[0]*=s;return p;
   });
   // Backing the underside keeps petals off the visible lining when she waves.
   panel('Laurel mantle',cape,0x132c31,18,capeCut.slice(6,11),(row,u)=>{
     const p=shoulder(row,u,4.7);p[0]*=s;p[1]+=4;return p;
   });
 }
 for(const s of [-1,1]){
   jewel('Laurel brooch','Chest',gold,s*35,1369,132,25,9,8,6);
   jewel('Brooch inlay','Chest',jade,s*39,1369,140,10,4,3,5);
 }
 jewel('Bezel','Chest',0x82421c,0,1369,140,25,30,12);
 jewel('Gilt frame','Chest',0xffc567,0,1370,148,22,26,10);
 jewel('Amber drop','Chest',0xf97314,0,1371,156,16,19,10);
 jewel('Gleam','Chest',0xffefae,-4,1379,164,4,5,3,5);
 // Deep box pleats. A shorter decorated front pair emerges under the
 // saddle flaps. Gold piping follows the actual rolled edge of each panel.
 tube('Pleated underskirt',seat,'skirt',64,[
   [1074,104,78,0,0,.53,0],[1010,133,97,0,0,.62,.24],
   [948,162,125,0,0,.72,.53],[879,221,159,0,0,.81,.81],
   [848,239,174,0,0,.95,.935],[833,248,181,0,0,.71,1]
 ],(p,a,i,j)=>{
   const r=[-1,.76,1,.43][i%4]*j;
   p[0]+=r*sin(a)*1.35;p[2]+=r*cos(a)*1.23;p[3]*=.92+r*.081;
   p[1]+=j*1.2*front(a)+4*cos(a*5)-3*sin(3*a);
   p[3]*=.69+.28*cos(16*a);
 });
 const wrap=[
   [1053,125,92,.33,.0,.7],[1043,131,98,.35,.14,.8],[1026,145,109,.36,.27,.91],
   [987,173,130,.399,.43,.95],[948,207,152,.42,.57,1],[907,236,174,.47,.74,1],
   [874,267,193,.48,.9,.99],[860,276,201,.48,.96,1.07],[849,282,206,.48,.994,1],[852,278,202,.49,1,.48]
 ];
 for(const s of [-1,1]){
   panel('Split riding skirt',seat,'coat',18,wrap,([y,w,d,g,t,l],u)=>{
     const a=lerp(g,PI,u),flute=(3*cos(10*a+.4*t)+1.3*cos(5*a))*t;
     return [s*sin(a)*(w+flute),y+t*(flute-10*front(a)**3-2*cos(a)+11*sin(a)),cos(a)*(d+flute),
       l*(.96+.026*flute),u,t];
   });
   panel('Split riding skirt',seat,'turn',6,wrap.slice(0,8),([y,w,d,g,t,l],u,v)=>{
     const a=lerp(.082+.065*v,g+.154,u),tuck=rise(.255,.474,v);
     return [s*(w-4+(5+10*v)*tuck)*sin(a),y+v*(51-29*u),cos(a)*(d-5+(7+9*v)*tuck)-3*v,l,u,v];
   });
 }
 tube('Waistcoat lining','Hips',jade,14,[
   [1110,103,76],[1094,111,82],[1056,127,94],[1032,140,103],[1018,148,104]
 ]);
 for(const [height,tilt] of [[1100,8],[1051,11]]){
   // Grade thickness at each strap vertex's own height. A fixed-radius
   // belt on a sloping waist leaves one side of the return hanging in air.
   panel('Studded leather belt','Hips','belt',20,[
     [17,-8,.65,0],[16,5,1,.045],[-14,5,1,.94],[-17,-9,.47,1]
   ],([dy,pad,lum,t],u)=>{
     const a=(u-.5)*TAU,y=height+dy-tilt*sin(a);
     const waist=beltRadius(y);
     return [sin(a)*(waist+pad),y,cos(a)*(.734*waist+pad+2),lum,u,t];
   });
   buckle('Hips',-4,height,29,17,-tilt/118);
   jewel('Belt hook','Hips',gold,15,height,beltFront(15,height)+2,14,3,4,4);
 }
 // A doubled leather keeper wraps the lower belt. Two independent leaves
 // continue into the satchel. Its lock follows the pouch rather than the torso.
 for(const dx of [-1,1]){
   panel('Satchel strap','Hips',0x754026,8,[
     [101,1050,62,12,.7],[111,1057,72,9,1.2],[117,1054,79,11,1.05],
     [127,1037,91,13,.92],[138,1016,101,11,.67]
   ],([x,y,z,w,l],u)=>{
     const r=w*round(sin(TAU*u),.42)+dx*16,q=5*round(cos(TAU*u),.42);
     return [x+.68*r+.735*q,y,z-.735*r+.68*q,l*(1+.2*cos(TAU*u))];
   });
   jewel('Loop stud','Hips',gold,123+dx*11,1050,84-dx*12,4,5,4,4);
 }
 const leatherBag=[[0,29,16,.65],[5,47,26,.8],[17,51,29,1],[104,51,29,1],[117,48,27,.93],[122,33,18,.72],[124,1,1,.62]];
 panel('Belt pouch',seat,'bag',12,leatherBag,([dy,w,d,l],u)=>{
   const a=(u-.5)*TAU,r=round(sin(a),.49),q=round(cos(a),.58),x=r*w,z=q*d;
   return [132+.79*x+.61*z+.495*dy,1041-dy-.11*x,93-.61*x+.79*z+.472*dy,
     l*(.87+.13*cos(a)),.5+.49*r,dy/124];
 });
 jewel('Satchel fastening',seat,gold,184,974,149,13,15,7);
 jewel('Satchel button',seat,0x9e5a24,186,974,155,7,8,4,6);
 for(const s of [-1,1]){
   const side=s<0?'Right':'Left',arm=side+'Arm',fore=side+'ForeArm';
   const cuff=(x,y)=>{
     // Keep the head of the sleeve inside the mantle as the elbow rises.
     const f=1-rise(1.052,1.166,y),top=rise(1.238,1.334,y);
     return {[arm]:1-f-top,[fore]:f,[side+'Shoulder']:.56*top,Chest:.44*top};
   };
   tube('Balloon sleeve',cuff,'sleeves',16,[
     [1343,21,20,s*133,0,.47,0],[1287,30,35,s*155,0,.63,.14],
     [1241,31,42,s*173,0,.75,.28],[1212,36,46,s*187,0,.86,.44],
     [1169,51,59,s*217,0,.99,.59],[1130,69,65,s*225,1,1.06,.7],
     [1100,63,62,s*233,3,.97,.78],[1077,51,52,s*239,5,.93,.87],
     [1066,37,40,s*240,7,.68,.95],[1054,35,36,s*241,8,.61,1]
   ],(p,a,i,j)=>{
     const q=sin(a*7+2*sin(.47*j)),r=(q*5+cos(a*4)*3)*rise(1,6,j);
     p[0]+=r*sin(a);p[2]+=r*cos(a);
     p[1]+=s*sin(a)*9+.7*r;p[3]*=.97+.15*q;
   });
   tube('Ruched cuff',fore,cream,10,[
     [1083,36,41,s*239,4,.51],[1076,48,47,s*240,5],[1050,41,43,s*242,8,1.05],
     [1040,38,41,s*243,9,.7]
   ],(p,a)=>{p[1]+=s*7*sin(a);p[3]*=1+.13*cos(7*a)});
   tube('Vine bracer',fore,'bracer',12,[
     [1060,39,40,s*240,7,.5,0],[1063,48,50,s*240,7,1.05,.03],
     [1048,49,50,s*242,10,1.17,.105],[1044,47,49,s*242,10,.89,.115],
     [991,41,44,s*248,16,1,.45],[931,33,36,s*254,27,.97,.8],
     [909,36,40,s*256,30,1,.883],[895,39,42,s*258,33,1.16,.966],
     [891,29,32,s*258,34,.73,1]
   ],(p,a,i,j)=>{p[1]+=s*sin(a)*(13-1.65*j);p[4]=s<0?p[4]:1-p[4]});
   tube('Linen wrist',fore,cream,10,[
     [900,31,36,s*258,32,.69],[889,34,39,s*258,34,1],[878,33,38,s*258,35,.99],
     [869,30,31,s*258,35,.62],[863,22,22,s*258,35,.43]
   ]);
   const thigh=side+'UpLeg',calf=side+'Leg',foot=side+'Foot';
   const boot=(x,y)=>{
     const up=rise(.443,.564,y),toe=1-rise(.081,.153,y);
     return {[thigh]:up,[calf]:1-up-toe,[foot]:toe};
   };
   tube('Navy hosiery',boot,'hose',11,[
     [947,42,49,s*91,0,.31],[906,57,68,s*91,0,.51],[838,66,74,s*91,0,.71],
     [787,64,73,s*92,2,.99],[710,57,66,s*96,7,1.07],[642,51,57,s*96,9,1.06],
     [591,48,54,s*98,7,.92],[536,50,56,s*100,11,1.14],[488,51,53,s*102,13,.91],
     [449,46,47,s*103,10,.68]
   ],(p,a)=>{p[3]*=.92+.16*cos(a)+.15*cos(a*3)});
   const x=103*s;
   tube('Laced riding boot',boot,'boot',14,[
     [515,46,51,x,13,.66,0],[521,59,63,x,13,.95,.012],
     [500,60,65,x,11,1,.079],[465,66,70,x,10,1.02,.17],
     [454,67,72,x,9,1.11,.19],[456,58,64,x,9,.51,.20],
     [441,59,65,x,9,.78,.25],[407,58,60,x,6,.96,.333],
     [351,55,56,x,3,1,.45],[285,47,49,x,1,1.06,.585],
     [230,40,43,x,1,.94,.705],[197,42,45,x,0,1.04,.763],
     [181,39,41,x,0,.71,.8],[161,43,44,x,2,1.02,.856],
     [145,41,45,x,4,.89,.89],[117,47,59,x,15,1,.99],[102,44,55,x,18,.55,1]
   ],(p,a,i,j)=>{
     const wrinkle=rise(8,13,j)*sin(a*3+j*2.1);
     p[1]+=6*wrinkle+(s*6*sin(a)-6*cos(a)-12*front(a)**6)*(1-rise(3,7,j));
     p[2]+=3*wrinkle;p[3]*=.95+.22*wrinkle+.18*cos(3*a);
   });
   tube('Leather boot straps',boot,'belt',12,[
     [443,58,62,x,9,.62,0],[442,65,69,x,9,1,.05],[413,64,68,x,7,1,.95],[412,59,62,x,6,.52,1]
   ]);
   panel('Calf fastener',boot,gold,8,[0,1.57,3.14,4.71,TAU],(v,u)=>{
     const a=TAU*u,h=(14+3.25*cos(v))*round(cos(a),.31),r=(17+3.25*cos(v))*round(sin(a),.31);
     const z=3.2*sin(v);
     return [x+s*(46+.77*r+.67*z),427+h,57-.68*r+.74*z,1+.52*cos(a)+.31*sin(v)];
   });
   jewel('Buckle stud',boot,gold,x+38*s,426,66,6,3,5,4);
   tube('Cap toe',foot,'shoe',14,[
     [143,43,44,x,6,.77,0],[126,49,63,x,14,1,.15],
     [106,51,85,x,26,1,.32],[87,54,124,x,52,1.08,.54],
     [72,56,134,x,58,1.12,.66],[49,57,138,x,59,.77,.9],
     [34,54,132,x,59,.6,1]
   ],(p,a,i,j)=>{
     p[0]-=s*front(a)*4;p[1]-=(j<3?7:4)*front(a);
     p[3]*=.92+.18*cos(3*a);
   });
   tube('Leather sole',foot,ink,12,[
     [43,55,137,x,60,.78],[40,58,141,x,60,1.51],[35,59,141,x,60,.96],
     [6,58,141,x,60,.88],[3,54,138,x,60,.73],[3,1,1,x,60,.5]
   ],(p,a,i,j)=>{
     p[0]-=s*front(a)*4;
     if(j>2)p[1]+=16*rise(-.44,.45,-cos(a));
     p[1]-=j<3?7*front(a):0;
     p[3]*=j===1?1.38:1;
   });
   tube('Stacked heel',foot,0x432620,10,[
     [38,50,44,x,-37,1.17],[20,46,42,x,-39,1],[4,43,41,x,-38,.96],
     [0,43,41,x,-38,.58],[0,1,1,x,-38,.55]
   ]);
 }
}
