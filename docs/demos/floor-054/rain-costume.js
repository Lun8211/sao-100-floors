// MIT · ai_assisted: true · human_reviewed: true
// Rain, third travel study. Cut each panel in the original 054 bind space,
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
 const k=.60*rise(0,.166,1.005-y),l=rise(-.115,.115,x)*k;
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
       const waist=rise(840,1025,y)*(1-rise(1088,1305,y));
       const skirt=1-rise(850,1040,y);
       // Scale the whole boot, including its hardware, about the calf line.
       let px=tailored?x*(.91-.052*waist-.056*skirt):boot?x-(x-sign(x)*103)*(.075+.077*(1-rise(104,205,y))):x;
       // Both hems grow out of the same high waist. Keep the narrow pleat
       // returns slightly below the two embroidered panels even in profile.
       let py=tailored?y+97*waist+(name==='Pleated underskirt'?8:13)*skirt:y;
       let pz=z*(tailored?1-.147*skirt:boot?1-.116*(1-rise(85,162,y)):1);
       if(boot){
         // Grade the whole boot rather than stretching the upper rim alone.
         // Laces, hardware and the leg must share one centre line in motion.
         const upper=rise(118,495,y),shaft=rise(53,227,y)*(1-rise(332,444,y));
         px-=sign(x)*(12-5*upper)+(x-sign(x)*103)*(.068*shaft+.073*(1-rise(89,130,y)));
         py+=18*upper;
         pz-=15*rise(0,178,y)+23*rise(255,500,y);
       }
       vert.push(px*.001,py*.001,pz*.001);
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
 function tube(name,bind,tex,n,rows,tailor,phase=0){
   panel(name,bind,tex,n,rows,([y,w,d,x=0,z=0,l=1,t],u,v,i,j)=>{
     const a=(u-.5)*TAU+phase;
     const p=[x+w*sin(a),y,z+d*cos(a),l*(.92+.08*cos(a)),u,t??v];
     if(tailor)tailor(p,a,i,j,w);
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
   [1418,88,111,.292,.89],[1394,104,121,.103,.84]];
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
 panel('Laurel doublet',jacket,'gilet',24,ribs,(row,u)=>[...body(row,(u-.5)*TAU,0),u,row[5]]);
 const darts=[.34,.35,.42,.526,.52,.46,.42,.33,.21,.065,.004];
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
   const angle=g+.15*rise(.41,.95,t);
   const a=lerp(angle,PI,u),f=front(a),ridge=cos(a*12-t*.7)*2.2;
   const lift=-40*f*(1-t)+61*f*f*t*t-9*t*max(0,-cos(a))+19*t*t;
   const fall=rise(.35,.95,Math.abs(sin(a)));
   // A short sloping shoulder, round at the arm and flared at the hem.
   const curve=rise(.12,.49,t),flare=rise(.50,.99,t);
   const slope=(22-34*curve+16*flare)*fall;
   const width=w*(1-.058*Math.sin(PI*t)-.025*t)-fall*curve*(10-4*flare);
   // The two panels join in a low point on the back. Arch the
   // rolled binding across the arm before it turns under the collar.
   const back=max(0,-cos(a)),arch=rise(.32,.97,t);
   const offset=(a-1.65)/.44,side=Math.exp(-offset*offset);
   const hem=arch*(11*fall+3*back**3+4*sin(2*a-.82)-5*f-18*side-13*back**7);
   const edge=rise(.59,1,t);
   const z=(d+ridge-inner)*round(cos(a),.83)+f*t*14;
   const close=1-0.39*(1-.45*max(0,-cos(a)))*(.42+.58*fall)*rise(.15,.74,t);
   const join=19*f**4*(1-rise(.41,.91,t))-30*f*f*rise(.38,.98,t);
   const tilt=-3*rise(.46,1,t)*rise(.42,.92,max(0,-cos(a)));
   return [(width+ridge*t*(1-.67*edge)+edge*(2+7*fall)-inner)*sin(a),y+lift+ridge*t*(1-.92*edge)-inner*.4+11*t-21*fall*t+6*f+slope+hem+join+tilt,z*close*(1-.14*edge*back)+2*f*f*t-7*fall*f*rise(.2,.6,t)-4*side*edge,
     l*(.97+.028*ridge),u,t];
 }
 for(const s of [-1,1]){
   panel('Laurel mantle',cape,'mantle',18,capeCut,(row,u)=>{
     const p=shoulder(row,u);p[0]*=s;return p;
   });
   // Backing the underside keeps petals off the visible lining when she waves.
   panel('Laurel mantle',cape,0x132c31,18,[capeCut[6],capeCut[8],capeCut[10]],(row,u)=>{
     const p=shoulder(row,u,4.7);p[0]*=s;p[1]+=4;return p;
   });
 }
 for(const s of [-1,1]){
   jewel('Laurel brooch','Chest',gold,s*35,1395,132,25,9,8,6);
   jewel('Brooch inlay','Chest',jade,s*39,1395,140,10,4,3,5);
 }
 jewel('Bezel','Chest',0x82421c,0,1395,140,25,30,12);
 jewel('Gilt frame','Chest',0xffc567,0,1396,148,22,26,10);
 jewel('Amber drop','Chest',0xf97314,0,1397,156,16,19,10);
 jewel('Gleam','Chest',0xffefae,-4,1405,164,4,5,3,5);
 // Deep box pleats. A shorter decorated front pair emerges under the
 // saddle flaps. Gold piping follows the actual rolled edge of each panel.
 tube('Pleated underskirt',seat,'skirt',64,[
   [1074,104,78,0,0,.53,0],[1010,133,97,0,0,.62,.24],
   [948,162,125,0,0,.72,.53],[879,221,159,0,0,.81,.81],
   [845,237,171,0,0,.98,.96],[833,241,174,0,0,.81,1]
 ],(p,a,i,j)=>{
   // A blade has a recessed root, steep return, broad face and a short lip.
   // Change the projected width of each face, not just its painted value.
   const k=i%4,t=rise(0,5,j),flute=t*(1+.1*sin(a*5));
   const r=[-16,5,9,5][k]*flute,side=[0,-13,-8,9][k]*t;
   p[0]+=r*sin(a)+side*cos(a);p[2]+=.81*r*cos(a)-side*sin(a);
   p[1]+=t*([3,-1,-2,-1][k]+3*cos(4*a)-3*sin(a*3));
   p[3]*=[.46,.86,1.13,.90][k]*(1-.09*cos(3*a));
 },PI/16); // Centre the face of the front pleat under the buckles.
 const wrap=[
   [1053,125,92,.33,.0,.7],[1043,131,98,.35,.14,.8],[1026,145,109,.36,.27,.91],
   [987,173,130,.399,.43,.95],[948,207,152,.42,.57,1],[907,236,174,.47,.74,1],
   [874,267,193,.48,.9,.99],[860,276,201,.48,.96,1.07],[849,282,206,.48,.994,1],[852,278,202,.49,1,.48]
 ];
 for(const s of [-1,1]){
   panel('Split riding skirt',seat,'coat',18,wrap,([y,w,d,g,t,l],u)=>{
     const a=lerp(g+.052*t,PI,u),flute=(4*cos(10*a+.4*t)+1.85*cos(5*a))*t;
     const edge=rise(.58,.97,t);
     // Taper under the passing wrist, preserving the centre-back train
     // and keeping the falling sides outside the pleated lining.
     const width=w+flute-28*edge*sin(a)**3;
     return [s*sin(a)*width,y+edge*(.66*flute-6*front(a)**3-2*cos(a)+18*sin(a)),cos(a)*(d+flute),
       l*(.96+.023*flute),u,t];
   });
   panel('Split riding skirt',seat,'turn',6,wrap.slice(0,8),([y,w,d,g,t,l],u,v)=>{
     const a=lerp(.062+.116*v,g+.156,u),tuck=rise(.255,.474,v);
     return [s*(w-4+(5+10*v)*tuck)*sin(a),y+v*(48-23*u),cos(a)*(d-5+(7+9*v)*tuck)-3*v,l,u,v];
   });
 }
 tube('Waistcoat lining','Hips',jade,12,[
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
   return [132+.79*x+.61*z+.394*dy,1041-.77*dy-.11*x,93-.61*x+.79*z+.393*dy,
     l*(.87+.13*cos(a)),.5+.49*r,dy/124];
 });
 jewel('Satchel fastening',seat,gold,178,989,144,11,13,7);
 jewel('Satchel button',seat,0x9e5a24,180,989,150,6,7,4,6);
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
   ],(p,a,i,j,width)=>{
     const q=sin(a*7+2*sin(.47*j)),r=(q*5+cos(a*4)*3)*rise(1,6,j);
     // Gather the sleeve into the cuff without burying the inner side in
     // the belt when the upper arm drops towards the waist.
     const gather=rise(1,5,j)*(1-rise(7,9,j));
     const taper=1-0.145*gather;
     p[0]-=sin(a)*width*(1-taper);
     p[0]+=r*sin(a);p[2]=(p[2]+r*cos(a))*(.35+.65*taper);
     p[1]+=s*sin(a)*9+.7*r;p[3]*=.97+.15*q;
   });
   tube('Ruched cuff',fore,cream,10,[
     [1083,36,41,s*239,4,.51],[1076,48,47,s*240,5],[1050,41,43,s*242,8,1.05],
     [1040,38,41,s*243,9,.7]
   ],(p,a)=>{p[1]+=s*7*sin(a);p[3]*=1+.13*cos(7*a)});
   tube('Vine bracer',fore,'bracer',12,[
     [1060,38,40,s*240,7,.5,0],[1063,45,48,s*240,7,1.05,.03],
     [1048,46,48,s*242,10,1.17,.105],[1044,44,46,s*242,10,.89,.115],
     [997,36,40,s*248,16,1,.45],[945,28,32,s*254,27,.97,.8],
     [925,30,34,s*256,30,1,.883],[914,32,36,s*258,33,1.16,.966],
     [910,25,28,s*258,34,.73,1]
   ],(p,a,i,j)=>{p[1]+=s*sin(a)*(13-1.65*j);p[4]=s<0?p[4]:1-p[4]});
   // Thin linen reveal between the gilt edge and the rolled leather cuff.
   // The wrist still pivots under this rim, independently of the bracer.
   const wrist=(x,y)=>{
     const bend=1-rise(.866,.892,y);
     return {[fore]:1-bend,[side+'Hand']:bend};
   };
   tube('Linen wrist',wrist,cream,10,[
     [918,24,29,s*258,33,.64],[902,24,29,s*258,34,.98],[900,29,34,s*258,35,.65],
     [878,28,33,s*258,35,1.09],[864,16,20,s*258,35,.52]
   ],(p,a,i,j)=>{if(j>=2)p[6]=0x6e3c29;p[3]*=.89+.11*cos(a*2)});
   const thigh=side+'UpLeg',calf=side+'Leg',foot=side+'Foot';
   const boot=(x,y)=>{
     const up=rise(.443,.564,y),toe=1-rise(.140,.218,y);
     return {[thigh]:up,[calf]:1-up-toe,[foot]:toe};
   };
   tube('Navy hosiery',boot,'hose',11,[
     [947,42,49,s*91,0,.31],[906,57,68,s*91,0,.51],[838,66,74,s*91,0,.71],
     [787,63,73,s*87,2,.99],[710,55,66,s*85,7,1.05],[647,46,55,s*79,5,1.03],
     [610,44,53,s*79,-1,1.01],[575,44,52,s*82,-8,.89],[508,48,53,s*92,-25,.99],
     [449,46,47,s*96,-26,.68]
   ],(p,a,i,j)=>{
     // More change in plane over the kneecap than in the hollow behind it.
     p[2]+=[0,0,0,0,0,3,4,1,0,0][j]*front(a)**3;
     p[3]*=(.92+.16*cos(a)+.15*cos(a*3))*(1+(j===6?.08:j===7?-.05:0)*front(a)**2);
   });
   const x=103*s;
   tube('Laced riding boot',boot,'boot',14,[
     [496,48,51,x,13,.66,0],[504,64,62,x,13,.95,.012],
     [448,69,68,x,10,1.02,.17],[441,70,69,x,9,1.11,.19],[443,58,62,x,9,.51,.20],
     [426,59,63,x,9,.78,.25],[397,58,61,x,6,.96,.333],
     [345,55,55,x,3,1,.45],[282,48,49,x,1,1.06,.575],
     [222,40,41,x,1,.89,.70],[191,45,46,x,0,1.17,.762],
     [177,39,39,x,0,.54,.80],[157,48,48,x,2,1.19,.855],
     [146,41,42,x,4,.62,.896],[132,46,50,x,8,1.07,.96],[112,42,48,x,10,.68,1]
   ],(p,a,i,j)=>{
     const fold=rise(8,10,j)*(1-rise(12,15,j));
     // Leather gathers at the side and back. Leave the laced tongue taut.
     const ridge=fold*(sin(a*3+.53*j)+.35*sin(a*5+1.8*j))*(1-.74*front(a)**3);
     p[0]+=2.4*ridge*sin(a);
     p[1]+=4.5*ridge+(s*4*sin(a)-5*cos(a)-2*front(a)**7)*(1-rise(2,6,j));
     p[2]+=3*ridge*cos(a);
     p[3]*=.98+.22*ridge+.11*cos(3*a)-.09*fold*(1-front(a));
   });
   tube('Leather boot straps',boot,'belt',12,[
     [430,58,62,x,9,.62,0],[429,65,69,x,9,1,.05],[400,64,68,x,7,1,.95],[399,59,62,x,6,.52,1]
   ]);
   panel('Calf fastener',boot,gold,8,[0,1.57,3.14,4.71,TAU],(v,u)=>{
     const a=TAU*u,h=(14+3.25*cos(v))*round(cos(a),.31),r=(17+3.25*cos(v))*round(sin(a),.31);
     const z=3.2*sin(v);
     return [x+s*(61+.43*r+.90*z),414+h,36-.90*r+.43*z,1+.52*cos(a)+.31*sin(v)];
   });
   jewel('Buckle stud',boot,gold,x+61*s,414,43,4,3,11,4);
   // Fit the welt and upper to one last. Ease the waist in from the
   // instep and let the toe box fan out before it rolls over the welt.
   const arch=z=>1-rise(-19,85,z);
   const spring=z=>9*rise(106,179,z);
   function last(p,a,width,flare){
     const z=p[2],ball=rise(-33,107,z),sn=sin(a);
     const seat=1-rise(-25,17,z),swell=1+.022*ball+.19*seat-.09*rise(-49,18,z)*(1-rise(18,96,z));
     p[0]=x+width*lerp(sn,swell*round(sn,.92-.21*ball-.23*seat),flare)-s*4*front(a);
   }
   tube('Cap toe',foot,'shoe',14,[
     [144,41,43,x,6,.76,0],[123,47,56,x,10,1,.12],
     [101,51,75,x,18,1.13,.23],[78,53,96,x,31,.98,.36],
     [63,55,110,x,43,1.18,.50],[51,56,119,x,50,1.16,.64],
     [33,57,124,x,52,.91,.81],[9,55,123,x,53,.62,1]
   ],(p,a,i,j,w)=>{
     const z=p[2],roll=rise(1,6,j),dome=rise(1,4,j)*(1-rise(5,7,j));
     last(p,a,w,roll);
     // Round the crown of the toe and ease down to the side seams.
     p[1]+=[0,3,8,18,28,32,39,51][j]*arch(z)+spring(z)*roll;
     p[1]-=dome*(13*sin(a)**2+6*rise(117,176,z))-6*roll*rise(89,147,z)*(1-rise(153,177,z));
     p[3]*=.98+.18*cos(3*a)+.05*sin(4*a)+.08*dome*front(a);
   });
   tube('Leather sole',foot,0x492b21,14,[
     [17,57,124,x,53,.70],[15,60,126,x,53,1.77],[11,61,127,x,53,.83],
     [4,60,127,x,53,.92],[0,56,124,x,53,.54],[0,0,124,x,53,.42]
   ],(p,a,i,j,w)=>{
     // The final ring closes along the centreline at each depth station.
     last(p,a,w,1);
     p[1]+=47*arch(p[2])+spring(p[2])*(1-.24*rise(1,4,j));
     p[3]*=j===1?1.6:1+.15*cos(3*a);
   });
   // The heel counter narrows into the leather stack. Inset the dark
   // rubber lift on all sides and rake its rear edge towards the arch.
   tube('Stacked heel',foot,0x664232,10,[
     [58,43,34,x,-33,.79],[44,41,33,x,-33,1.31],[8,39,31,x,-32,1.02],
     [0,36,28,x,-32,.29],[0,1,1,x,-32,.35]
   ],(p,a,i,j)=>{
     const side=sin(a);
     if(j<4)p[0]+=(3-.45*j)*round(side,.9);
     p[1]+=j<3?2.8*side**2:0;
     p[3]*=.99+.36*cos(2*a-.49)+.16*cos(3*a+.7);
   });
 }
}
