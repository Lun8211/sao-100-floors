// MIT · ai_assisted: true · human_reviewed: true
// The full-scale walk uses the existing batched primitives. Local x is to
// the traveller's left, local z follows the outbound tangent (+s).
import {links,pose,places} from './country.js';
const {sin,cos,PI,floor}=Math;
const gold=0xeab357,light=0xffd581,iron=0x203d53,navy=0x18475d,
 cream=0xe5d4b2,slate=0x445463,umber=0x663e31,glass=0xffbc69,teal=0x047a8a;
const masonry=[0xd6be95,0xead7b1,0xc4af96,0xe7c894,0xceaf80];

function framed(put,x,y,z,az=0){
 const nx=cos(az),nz=-sin(az);
 return (k,c,u,v,w,a,b,h,yaw=0,tilt=0,lean=0)=>
  put(k,c,x+u*nx-w*nz,y+v,z+u*nz+w*nx,a,b,h,az+yaw,tilt,lean);
}
function base(put,r,d){
 const q=pose(r,d);
 return framed(put,q.x,q.y,q.z,q.yaw);
}
// Iron posts, milky amber glass and a perforated cap. Repeated parts share
// the batches of the parent bridge so an extra lamp costs no draw call.
export function beacon(add,x,z=0,y=0){
 add('shaft',iron,x,y+1.46,z,.136,3.13,.136);
 for(const [h,w,b,c] of [[.22,.42,.5,iron],[.49,.31,.12,gold],[2.47,.32,.09,gold],
  [2.58,.56,.19,iron],[2.68,.55,.06,light],[3.35,.77,.105,iron],[3.45,.69,.09,gold]]){
  add('shaft',c,x,y+h,z,w,b,w);
 }
 add('shaft',glass,x,y+3.01,z,.46,.68,.46);
 for(let i=0;i<6;i++)add('box',iron,x+.233*sin(i*PI/3),y+3.02,z+.233*cos(i*PI/3),.044,.63,.044);
 add('spire',navy,x,y+3.78,z,.82,.65,.82);
 add('sphere',gold,x,y+4.14,z,.15,.22,.15);
}
// One emblem can be read from either side. Compass, eight laurel leaves and
// the lozenge echo the brass motif on the inner gate of Laurel City.
function compass(add,x,h,z,size,colour){
 for(const [w,b,c] of [[1.14,.18,iron],[1.06,.22,gold],[.96,.26,colour]]){
  add('shaft',c,x,h,z,size*w,size*b,size*w,0,PI*.5);
 }
 for(let j=0;j<8;j++){
  const a=j*.25*PI;
  add('box',j%2?gold:light,x+.27*size*sin(a),h+.27*size*cos(a),z,.085*size,.26*size,.282*size,0,0,-a+.28);
 }
 add('box',cream,x,h,z,.18*size,.18*size,.3*size,0,0,PI/4);
}
function swag(add,w,y,z,dip){
 for(let i=0;i<18;i++){
  const t=(i+.5)/9-1,h=y-dip*(1-t*t),lean=Math.atan(2*dip*t/w);
  add('box',umber,t*w,h,z,2*w/17/cos(lean),.043,.048,0,0,lean);
  if(i%2){
   add('box',gold,t*w,h-.072,z,.034,.16,.034);
   add('sphere',glass,t*w,h-.26,z,.205,.27,.205);
  }
 }
}
function tower(add,x,z,h,r,roof){
 const d=r*2;
 add('shaft',0x856f60,x,-15,z,d*1.125,31,d*1.125);
 add('shaft',0xc0ad94,x,h*.48,z,d,h*1.06,d);
 for(const y of [.32,h*.48,h*.87,h]){
  add('shaft',slate,x,y,z,d*1.12,.36,d*1.12);
  add('shaft',y===h?gold:cream,x,y+.24,z,d*1.16,.15,d*1.16);
 }
 for(let i=0;i<10;i++){
  const a=i*PI/5;
  for(const [f,b] of [[.32,.24],[.69,.24]]){
   const gap=r*.44;
   for(const [w,c,dr] of [[1,iron,.021],[.68,glass,.048]]){
    add('box',c,x+sin(a)*(r+dr),h*f,z+cos(a)*(r+dr),gap*w,h*b*w,.13,a);
   }
   add('box',iron,x+sin(a)*(r+.079),h*f,z+cos(a)*(r+.079),.09,h*b,.088,a);
  }
 }
 const cap=h*.62;
 add('spire',roof,x,h+cap*.5+.4,z,d*1.43,cap,d*1.43);
 for(let i=0;i<10;i++){
  const a=i*PI/5,dx=1.43*r;
  add('box',gold,x+.5*dx*sin(a),h+.5*cap+.4,z+.5*dx*cos(a),.09,Math.hypot(cap,dx),.09,a,-Math.atan(dx/cap));
 }
 add('shaft',iron,x,h+cap+1.3,z,.13,2.32,.13);
 add('sphere',gold,x,h+cap+.49,z,.71,.74,.71);
 add('box',0xb53649,x+.89,h+cap+2,z,1.82,.8,.082);
}
function gateway(add,w,colour){
 const archY=5.09,rise=w*.75;
 for(const s of [-1,1]){
  for(let i=0;i<10;i++)add('box',masonry[(i+1)%5],s*w,.25+.502*i,0,.89,.498,1.11);
  for(const y of [.38,4.79]){
   add('box',iron,w*s,y,0,1.17,.37,1.33);
   for(const t of [-.22,.22])add('box',gold,w*s,y+t,0,1.14,.089,1.27);
  }
  add('box',colour,s*(w-.85),3.54,0,.8,2.71,.09);
  add('box',light,s*(w-.85),4.89,0,1,.08,.16);
  compass(add,s*(w-.85),3.77,0,.53,colour);
  add('box',gold,s*w,5.1,0,1.43,.23,1.49);
  add('spire',navy,s*(w+.15),5.85,0,.68,1.69,.68);
  add('sphere',gold,s*(w+.15),6.74,0,.23,.23,.23);
 }
 for(let j=0;j<21;j++){
  const a=PI*(j+.5)/21,lean=Math.atan2(w*sin(a),rise*cos(a));
  for(const [dr,c,h,z] of [[0,masonry[(j+1)%5],.59,1.14],[.29,iron,.236,1.21],[-.34,navy,.16,1.15],[-.408,gold,.061,1.29]]){
   const length=PI/21*(Math.hypot(w*sin(a),rise*cos(a))+dr)+.066;
   add('box',c,(w+dr)*cos(a),archY+(rise+dr)*sin(a),0,h,length,z,0,0,lean);
  }
 }
 compass(add,0,archY+rise,0,1.6,colour);
 swag(add,w-.48,4.76,.33,.72);
}
function openHall(add){
 // The pavilion is visible across the bay from the end of the bridge.
 const x=0,z=0,r=8.3;
 for(const [h,w,c,b] of [[-2.3,20.8,slate,4],[-.24,20.4,gold,.13],[-.05,20.1,cream,.28],
    [6.18,18.7,iron,.57],[6.62,19.6,cream,.39],[6.89,20.8,gold,.17]])add('shaft',c,x,h,z,w,b,w);
 for(let j=0;j<10;j++){
  const a=j*PI/5,dx=r*sin(a),dz=r*cos(a);
  add('shaft',cream,dx,3.1,dz,.63,6.24,.63);
  for(const h of [.33,5.84]){
   add('shaft',gold,dx,h,dz,1,.24,1);
   add('shaft',iron,dx,h+.15,dz,.92,.12,.92);
  }
  const b=a+.1*PI;
  for(const s of [-1,1])add('box',umber,dx+s*cos(a)*.72,5.25,dz-s*sin(a)*.72,2.58,.22,.34,a,0,.73*s);
  add('box',gold,7.89*sin(b),5.37,7.89*cos(b),.052,1.67,.052);
  add('sphere',glass,7.89*sin(b),4.4,7.89*cos(b),.66,1.08,.66);
  add('box',light,5.47*sin(a),10.17,5.47*cos(a),.105,12.53,.127,a,-1.043);
 }
 add('spire',navy,0,10.13,0,22,6.36,22);
 add('shaft',gold,0,13.93,0,.34,2.4,.34);
 add('sphere',light,0,15.09,0,.95,.95,.95);
 for(const x of [-3,3])beacon(add,x,-7);
}
function breakwater(put){
 const [x,y,z]=places.lake;
 openHall(framed(put,x+39,y,z+19,-.48));
 // The arc of the old mooring traces the lip of the lake. Vertical piles
 // continue down to the lakebed; inset amber panes repeat the dance windows.
 for(let i=0;i<=30;i++){
  const a=-.72+i*.051,dx=x+57+cos(a)*57,dz=z-19+sin(a)*57;
  const add=framed(put,dx,y,dz,PI/2-a);
  add('box',umber,0,-.72,0,3.27,.49,3.24);
  add('shaft',iron,-1.28,-2.8,0,.35,5.11,.35);
  add('box',gold,-1.28,-.3,0,.48,.081,.48);
  if(i%5===0)beacon(add,-1.28,0,-.4);
 }
 for(const s of [-1,1])tower(framed(put,x+178,y,z-17),0,39*s,24,5,navy);
 const quay=framed(put,x+24,y,z+10,1.1);
 for(let j=-5;j<=5;j++){
  quay('box',0x865539,0,-.27,2*j,3.6,.46,2.08);
  for(let k=0;k<4;k++)quay('box',j%3?0xb38256:0x9b6641,0,-.036,2*j+.5*k-.75,3.68,.046,.477);
  for(const s of [-1,1]){
   quay('shaft',umber,s*1.68,-2,2*j,.24,5.4,.24);
   quay('box',iron,s*1.68,.44,2*j,.11,.14,2.15);
   if(!(j%3))beacon(quay,s*1.68,2*j);
  }
 }
}
function bridgeGate(add){
 for(const s of [-1,1]){
  for(const dx of [4.91,5.97]){
   add('shaft',iron,s*dx,1.19,0,.73,28,.73);
   for(const h of [1.1,6.3,11.5,14.2])add('shaft',gold,s*dx,h,0,1.15,.19,1.15);
   add('spire',navy,s*dx,15.3,0,1.13,1.67,1.13);
   add('sphere',gold,s*dx,16.27,0,.3,.37,.3);
  }
  for(let j=0;j<12;j++)add('box',gold,s*5.44,j*1.1+.55,0,.13,1.61,.13,0,0,j%2?.764:-.764);
  for(const dir of [-1,1]){
   add('box',iron,s*4.87,7.1,dir*10,.17,.2,23.6,0,.574*dir);
   for(let j=1;j<7;j++){
    const y=13.56-(j*3)*.646;
    add('shaft',gold,s*4.87,y*.5,dir*3*j,.08,y,.08);
   }
  }
 }
 for(const y of [9.5,10.7])add('box',iron,0,y,0,10.1,.5,.5);
 for(let j=0;j<10;j++)add('box',gold,4.5-j,10.1,0,.14,1.42,.18,0,0,j%2?.78:-.78);
 compass(add,0,10.1,0,1.97,teal);
 swag(add,4.84,9.32,0,2.16);
}
// Whale wheel from the transom of the near south gate. One drum runs through
// the wall so both faces share it. The amber flukes light with the lamps.
function whaleWheel(add,y,half,size){
 for(const [w,c,t] of [[1,0x25303a,0],[.92,gold,.12],[.84,0x205474,.24]]){
  add('shaft',c,0,y,0,size*w,2*half+t,size*w,0,PI/2);
 }
 for(const face of [-1,1]){
  const z=face*(half+.2);
  add('box',glass,0,y-.2*size,z,.07*size,.34*size,.1);
  for(const s of [-1,1]){
   add('rock',glass,s*.17*size,y+.06*size,z,.36*size,.15*size,.12,0,0,s*.6);
   add('rock',light,s*.27*size,y+.15*size,z,.2*size,.1*size,.12,0,0,s*.25);
  }
 }
}
// Laurel City's south gate at the scale of the outer road. Twin lantern
// towers stand above the low amber wings, as they do from the main street.
// The arch is open scenery. The plaza keeps the only entrance.
function cityGate(add){
 const W=4.62,spring=5.9,R=W+.55,granite=0x887d76,ash=0xc7b49d,pale=0xf3ddba;
 for(const s of [-1,1]){
  add('box',granite,s*5.55,2.75,0,1.9,13.5,3.3);
  for(const [y,h,c] of [[.4,.8,pale],[spring-.25,.5,pale],[spring+.1,.2,gold]])add('box',c,s*5.55,y,0,2.1,h,3.5);
  add('box',ash,s*4.9,10.5,0,3.2,2.2,3);
  for(const z of [-1.72,1.72])add('box',0x1c5463,s*5.55,7.6,z,1.3,2.71,.09);
  const x=s*8.2;
  add('shaft',granite,x,-1.4,0,5.7,5.2,5.7);
  add('shaft',ash,x,5.1,0,5.1,8.2,5.1);
  for(const y of [1.4,4.1,8.3]){
   add('shaft',iron,x,y,0,5.4,.3,5.4);
   add('shaft',gold,x,y+.2,0,5.48,.09,5.48);
  }
  add('shaft',pale,x,9.3,0,6.1,.45,6.1);
  add('shaft',0xc5ae91,x,11.3,0,5.6,3.6,5.6);
  for(let i=0;i<8;i++){
   const a=i*PI/4;
   add('box',iron,x+sin(a)*2.78,11.2,cos(a)*2.78,1.3,2.2,.14,a);
   add('box',glass,x+sin(a)*2.82,11.2,cos(a)*2.82,.9,1.8,.14,a);
  }
  add('shaft',pale,x,13.2,0,6.2,.34,6.2);
  // The lantern galleries share the near gate's cornice. A taller roof
  // on the lake side gives the distant pair a directional silhouette.
  const rise=s>0?2.6:0;
  add('spire',0x2b5a70,x,16.4+rise/2,0,6.9,6.1+rise,6.9);
  add('sphere',gold,x,19.6+rise,0,.6,.6,.6);
  add('shaft',gold,x,20.3+rise,0,.1,1.4,.1);
  // Amber gallery against the tower, a third of its height.
  const u=s*14.1;
  add('box',granite,u,-.4,0,7,7.2,3);
  add('box',pale,u,3.3,0,7.2,.25,3.2);
  add('box',glass,u,4.55,0,6.4,2.3,2.7);
  for(let j=-2;j<=2;j++)add('box',ash,u+1.6*j,4.55,0,.5,2.4,3);
  add('box',0xf0dab1,u,6.2,0,7,1,2.9);
  add('box',0x235663,u,6.95,0,7.5,.5,3.8);
  add('box',0x235663,u,7.4,0,7.1,.5,2.2);
 }
 for(let j=0;j<15;j++){
  const a=PI*(j+.5)/15,length=PI/15*(R+.55)+.05;
  add('box',j===7?pale:masonry[j%5],R*cos(a),spring+R*sin(a),0,1.1,length,3.4,0,0,a);
  add('box',pale,(W-.03)*cos(a),spring+(W-.03)*sin(a),0,.1,length*.8,3.5,0,0,a);
 }
 add('box',ash,0,11.35,0,13,1.5,3);
 add('box',gold,0,12.16,0,13.2,.12,3.2);
 add('box',pale,0,12.36,0,13.4,.3,3.4);
 for(const x of [-6,-4.6,-3.2,3.2,4.6,6])add('box',ash,x,12.9,0,.9,.8,3.2);
 whaleWheel(add,13,1.75,4);
}
// Two street fronts at the compass, facing each other as on the main street.
// Local z points at the plaza. Each is a few dozen boxes, not the near model.
function innMark(add){
 const h=7.2,f=3.5,timber=0x57322b,stucco=0xe9d3a8,ink=0x182e43;
 add('box',0xbda993,0,-.4,0,9,7.2,7);
 add('box',stucco,0,5.2,0,8.8,4,6.8);
 add('box',timber,0,3.25,0,9.3,.3,7.3);
 // A square set on its corner closes the gable behind the two roof slopes.
 add('box',stucco,0,h,0,6.2,6.2,6.7,0,0,PI/4);
 for(const s of [-1,1]){
  add('box',timber,s*4.3,5.2,f,.4,4,.3);
  add('box',0x23505a,s*2.37,h+2.37,0,7.4,.4,8,0,0,-s*PI/4);
  add('box',glass,s*2.6,1.9,f+.05,1.6,1.5,.15);
  add('box',glass,s*2.6,5.3,f-.05,1.3,1.6,.15);
  add('shaft',0x8a4b32,s*3.9,.4,f+2.3,.22,5.6,.22);
 }
 // Attic rose window in both gables, so the landing road reads it too.
 for(const s of [-1,1]){
  for(const [w,c,t] of [[2.9,timber,.5],[2.5,gold,.62],[2.1,glass,.74]])add('shaft',c,0,8.7,s*(f-.2),w,t,w,0,PI/2);
  for(let j=0;j<4;j++)add('box',ink,0,8.7,s*(f+.19),.08,2.1,.06,0,0,j*PI/4);
 }
 add('box',0x2d5969,0,3.75,f+1.25,8.6,.2,2.7,0,.3);
 add('box',gold,0,3.37,f+2.52,8.6,.1,.1);
 add('box',0x8a4b32,0,1.3,f+.05,1.6,2.6,.2);
 // The round sign hangs across the pavement, towards the compass.
 add('box',timber,3.2,5.75,f+1.3,.14,.14,2.6);
 add('shaft',gold,3.2,4.85,f+2,1.5,.16,1.5,0,0,PI/2);
 add('shaft',ink,3.2,4.85,f+2,1.25,.22,1.25,0,0,PI/2);
}
function floristMark(add){
 const h=6.6,f=3.5,jade=0x196355,lime=0xd6ba94,blue=0x254a57;
 add('box',lime,0,(h-4)/2,0,9,h+4,7);
 add('box',0xfbe4b9,0,3.3,0,9.2,.3,7.2);
 add('box',blue,0,h+.15,0,9.5,.3,7.5);
 add('box',lime,0,h,0,8.8,4.95,4.95,0,PI/4);
 for(const s of [-1,1]){
  add('box',blue,0,h+1.95,s*1.95,9.6,.35,5.6,0,s*PI/4);
  add('box',jade,s*1.25,1.5,f+.03,.25,3,.2);
  add('box',glass,s*2.9,1.7,f,1.9,1.6,.12);
  // Split canopies leave the fanlight and the green door in view.
  for(let i=0;i<6;i++)add('box',i%2?0xffdfbc:0xb63053,s*(1.65+.5*i),3.55,f+1.05,.5,.12,2.3,0,.38);
 }
 for(const [w,c,t] of [[2.9,0xfbe4b9,.25],[2.5,jade,.3],[2.1,glass,.4]])add('shaft',c,0,3,f-.1,w,t,w,0,PI/2);
 add('box',jade,0,1.5,f+.06,2.2,3,.2);
 add('box',gold,0,1.5,f+.17,.06,3,.04);
 for(const x of [-2.6,0,2.6])add('box',glass,x,5.2,f,1.2,1.5,.12);
}
// The lawn lies three metres below the plaza. Each front gets a terrace at
// its threshold and a lane that runs in under the top course of the compass
// plinth. Toward is the sign of local x on the plaza side.
function forecourt(add,toward){
 const f=3.5,stone=0xaa8464,paving=0x68838a,u=toward*6.08;
 add('box',stone,0,-2.2,f+1.6,9.4,3.6,3.2);
 add('box',paving,0,-.18,f+1.6,9.6,.3,3.4);
 add('box',stone,u,-2.2,6.08,3.6,3.6,3.6,toward*PI/4);
 add('box',paving,u,-.2,6.08,3.8,.3,3.8,toward*PI/4);
}
// Kerb finials between the city and the lake, every 48 m and twice at each
// mouth. Fluke and teal flag stand on the right going to the lake, laurel
// medal and claret flag on the right coming back. d is a multiple of four.
export const kerbMark=(d,length,lakeward)=>lakeward?d%48===20||d===36
 :d%48===44||[5,7].includes(floor((length-d)/4));
export function waymark(add,x,lakeward,post){
 const out=Math.sign(x),c=lakeward?teal:claret;
 if(post){
  add('box',cream,x,.31,0,.45,1.52,.54);
  add('box',umber,x,1.04,0,.53,.14,.59);
 }
 // Taller than the stall canopies and the lamps beside it.
 add('shaft',iron,x,2.6,0,.13,3,.13);
 add('box',c,x+out*.62,3.3,0,1.1,.8,.07);
 add('box',gold,x+out*.62,3.74,0,1.14,.08,.09);
 add('sphere',gold,x,4.15,0,.26,.26,.26);
 if(lakeward){
  add('box',light,x,4.5,0,.12,.5,.1);
  for(const s of [-1,1])add('rock',light,x+s*.42,4.85,0,.95,.32,.16,0,0,s*.55);
 }else{
  add('shaft',gold,x,4.85,0,1.15,.1,1.15,0,PI/2);
  add('shaft',0x2d6752,x,4.85,0,.9,.16,.9,0,PI/2);
 }
}
// Closing post where a parapet meets a plaza. The last rails ended in the air.
export function newel(add,x,colour=cream){
 add('box',colour,x,.45,0,.62,1.8,.72);
 add('box',umber,x,1.4,0,.74,.16,.8);
 add('sphere',gold,x,1.68,0,.4,.52,.4);
}
export function coast(put){
 const road=links[0];
 const [near,...slender]=shore.rampart,twin=base(put,road,near);
 for(const side of [-1,1]){
  tower(twin,side*11.63,0,10.1,3.73,navy);
  tower(twin,side*26.2,27,21,5.72,slate);
 }
 // A succession of increasingly slender ramparts at the western end
 // remains visible on the return journey, past the immediate shop fronts.
 for(const s of [-1,1]){
  tower(base(put,road,slender[0]),s*14.6,0,26,4.35,navy);
  tower(base(put,road,slender[1]),s*15,0,18,3.21,teal);
 }
 for(const d of shore.lighthouse){
  const light=base(put,road,d);
  tower(light,11,0,11.83,2.55,slate);
  tower(light,-42,29,14.9,3.47,teal);
 }
 for(const d of shore.bridgeGate)bridgeGate(base(put,road,d));
 breakwater(put);
 // The far batch carries the gate and both fronts, so the skyline is the
 // same from the lake road as from the compass.
 const south=links[1],[x,y,z]=places.hall,north=pose(links[3],0).yaw;
 cityGate(base(put,south,south.length-28));
 // Left and right of a walker who faces the north road, as at the compass
 // in town. Both fronts open half way towards the north and lake roads.
 const front=side=>framed(put,x+21*sin(north+side*PI/2),y,z+21*cos(north+side*PI/2),north-side*PI/4);
 floristMark(front(1));
 innMark(front(-1));
 for(const side of [1,-1])forecourt(front(side),-side);
}
// Each procession has its own roofline. Place the decorations at the
// tangent of their own post, even on the rising bends of the spiral.
function column(add,x,h,z,r,colour){
 add('shaft',cream,x,h*.43,z,2*r,h*1.2,2*r);
 for(const b of [.3,h-.35]){
  add('shaft',colour,x,b,z,2.9*r,.57,2.9*r);
  for(const side of [-1,1])add('shaft',gold,x,b+.27*side,z,3.03*r,.094,3.03*r);
 }
}
function pendant(add,x,y,z,u,tint){
 add('shaft',gold,x,y-u*.35,z,.054,.75*u,.054);
 add('sphere',tint,x,y-u*1.18,z,.77*u,1.01*u,.77*u);
 for(const v of [.78,1.58]){
  add('shaft',iron,x,y-u*v,z,.65*u,.064*u,.65*u);
  add('shaft',light,x,y-u*(v+.053),z,.58*u,.068*u,.58*u);
 }
 for(let j=0;j<4;j++)add('box',gold,x+sin(j*PI/2)*u*.36,y-u*1.19,z+cos(j*PI/2)*u*.36,.039,.77*u,.039);
 add('spire',0xba4246,x,y-u*1.92,z,.26*u,u*.61,.26*u);
}
function arcade(add,tint){
 for(const side of [-1,1]){
  column(add,side*5,7,0,.44,tint);
  add('box',iron,side*4.12,5.74,0,.31,3.29,.34,0,0,.79*side);
  add('box',tint,side*2.65,7.91,0,6.54,.51,1.83,0,0,-.34*side);
  add('box',gold,side*2.65,8.15,0,6.54,.084,1.9,0,0,-.34*side);
 }
 for(const [y,c,h] of [[6.83,iron,.29],[7.08,gold,.13],[7.23,cream,.18]])add('box',c,0,y,0,11.42,h,1.33);
 for(let j=-6;j<=6;j++)add('box',cream,.68*j,7.94-.11*Math.abs(j),0,.53,1.49-.22*Math.abs(j),.9);
 compass(add,0,7.66,0,2.19,tint);
}
function lanterns(add,tint,wide){
 const h=wide?8.18:7.33;
 for(const side of [-1,1]){
  const x=side*4.89;
  column(add,x,h,0,.37,tint);
  add('spire',tint,x,h+.9,0,1.46,2,1.46);
  add('sphere',gold,x,h+1.96,0,.34,.34,.34);
  for(const s of [-1,1])add('box',iron,x-s*.68,h-.89,0,.18,2.01,.23,0,0,-s*.78);
 }
 for(const s of [-1,1])add('box',iron,3.16*s,h,0,6.74,.28,.3,0,0,.082*s);
 add('box',gold,0,h-.39,0,10.49,.135,.47);
 for(let j=-3;j<=3;j++)pendant(add,1.25*j,h-.44,0,j===0?1.47:j%2?.77:1.05,wide&&j%2?0xe86d47:glass);
}
function bloom(add,x,y,z,tint,u){
 for(let i=0;i<6;i++){
  const a=i*PI/3;
  add('rock',tint,x+u*.28*sin(a),y+u*.28*cos(a),z,.38*u,.51*u,.41*u,0,0,-a);
 }
 add('sphere',light,x,y,z,.42*u,.42*u,.55*u);
}
function trellis(add,tint){
 for(const side of [-1,1]){
  for(const z of [-.7,.7])column(add,4.97*side,4.54,z,.206,cream);
  for(let i=0;i<6;i++)add('box',i%2?navy:gold,4.97*side,.64+.67*i,0,.1,1.67,.088,0,i%2?1.1:-1.1);
 }
 for(let i=0;i<21;i++){
  const a=PI*(i+.5)/21,x=4.95*cos(a),h=4.5+3.64*sin(a),lean=Math.atan2(4.95*sin(a),3.64*cos(a));
  for(const side of [-1,1])add('box',cream,x,h,.7*side,.24,.82,.24,0,0,lean);
  add('box',0x2d6752,x,h,0,.182,.156,1.88,0,0,lean);
  for(let j=0;j<3;j++)add('rock',j%2?0x568253:0x326d4b,x+.18*sin(j+i),h-.23, (j-1)*.66,.77,.58,.78,a,.33*j,.28*i);
  if(i%2===0)for(const side of [-1,1])bloom(add,x,h-.36,.96*side,i%4===0?tint:cream,i===10?1.61:.98);
 }
}
function crown(add,tint,spiral){
 const w=spiral?3.6:4.8;
 for(const s of [-1,1]){
  for(const r of [w,w+1.41]){
   const h=r===w?9.47:6.9;
   add('shaft',iron,s*r,h*.43,0,.76,h*1.4,.76);
   for(let j=0;j<=4;j++)add('shaft',j%2===0?light:gold,s*r,.26+j*.24*h,0,1.11,.18,1.11);
   add('spire',gold,s*r,h+1.73,0,1.11,3,1.11);
  }
  for(let j=0;j<6;j++)add('box',gold,s*(w+.7),.8+1.09*j,0,.119,1.86,.126,0,0,j%2?.81:-.81);
  const angle=Math.atan2(2.75,w);
  for(const [dy,c,h] of [[.62,gold,.13],[0,tint,1.08],[-.62,gold,.13]]){
   add('box',c,s*w*.5,8.44+dy,0,Math.hypot(2.75,w)+.6,h,.67,0,0,s*angle);
  }
  pendant(add,s*(w-.86),8.16,0,.88,glass);
 }
 for(let i=-2;i<=2;i++)add('spire',i%2===0?gold:tint,i*.83,9.41,0,.86,i===0?5.58:3.84,.92);
 compass(add,0,8.1,0,2.43,tint);
}
const rose=0xd45166,claret=0x9c3447;
const routeTints=[teal,claret,0xc35824,0xb32b3e,0x206748,rose,navy,iron,0x653979];
// The lake road carries three kinds of mark, in order from the city. coast()
// builds from this table and survey() names from it.
const shore={rampart:[53,86,158],lighthouse:[337,434],bridgeGate:[520,619,774]};
// Readable in both directions; tighten spacing for the two garden tunnels.
const landmarks=[[],[132,143,154,439,684],[129,318,451,463],[128,140,435,622,839],
 [128,276,530,664],[128,136,144,384,665,827,852,867],[131,413,679,904],
 [126,268,421,573,715],[131,423,711,977,1229,1408,1717]];
const kinds=['','arcade','lanterns','lanterns','trellis','trellis','crown','crown','crown'];
// Survey table: the first two things a walker can name from either end of
// each road, with the kerb finials of the lake road listed separately.
export function survey(){
 return links.map((r,i)=>{
  const named=i?landmarks[i].map(d=>[d,kinds[i]]):Object.entries(shore).flatMap(([kind,ds])=>ds.map(d=>[d,kind]));
  const marks=[[28,'arch'],...named,[r.length-28,i===1?'cityGate':'arch']];
  const at=(d,kind,forward)=>{const q=pose(r,d);return {kind,d:forward?d:r.length-d,x:q.x,y:q.y,z:q.z}};
  const row={id:i,a:r.a,b:r.b,length:r.length,tint:routeTints[i],
   forward:marks.slice(0,2).map(m=>at(...m,true)),reverse:marks.slice(-2).reverse().map(m=>at(...m,false))};
  if(i===0){
   const ds=[];for(let d=16;d<=r.length-16;d+=4)ds.push(d);
   row.kerb={forward:at(ds.find(d=>kerbMark(d,r.length,true)),'fluke',true),
    reverse:at(ds.findLast(d=>kerbMark(d,r.length,false)),'laurel',false)};
  }
  return row;
 });
}
export function portico(put,r,from,to){
 station(put,r,from,to);
 const i=links.indexOf(r),tint=routeTints[i];
 // The map marker and all arches use the same road tangent at 28 m.
 // The landing road ends at the city gate in the far batch instead.
 for(const d of [28,r.length-28])if(d>=from&&d<to&&(i!==1||d===28)){
  gateway(base(put,r,d),r.spiral?3.56:4.62,tint);
 }
 if(i===0)return;
 for(const d of landmarks[i])if(d>=from&&d<to){
  const add=base(put,r,d);
  if(i===1)arcade(add,tint);
  if(i===2||i===3)lanterns(add,tint,i===3);
  if(i===4||i===5)trellis(add,i===4?0xfab950:tint);
  if(i>=6)crown(add,tint,r.spiral);
 }
}
// The tower shares one set of columns across 222 m of stairs. Give the
// stair foot a readable base, and turn the same pillars into peaked kiosks
// at the top. The shafts themselves stay in the foundation batch.
export function gallery(put,x,z,angle){
 const add=framed(put,x,0,z,3*PI/2-angle);
 for(const y of [64,286]){
  for(const dy of [.75,1.83,7.47]){
   add('shaft',iron,0,y+dy,0,6.5,.69,6.5);
   for(const s of [-1,1])add('shaft',gold,0,y+dy+.36*s,0,6.76,.15,6.76);
  }
  add('box',navy,0,y+4.6,2.61,2.24,4.73,.37);
  for(const side of [-1,1])add('box',gold,side*1.081,y+4.6,2.64,.113,4.8,.47);
  compass(add,0,y+4.68,2.88,1.78,iron);
 }
 add('shaft',cream,0,291,0,5,7,5);
 add('spire',navy,0,300,0,11,13,11);
 add('shaft',gold,0,306.8,0,.13,2.73,.13);
 add('sphere',light,0,307.95,0,.53,.53,.53);
}
function dais(put,key,angle,r){
 const [x,y,z]=places[key],a=angle*PI/180;
 return framed(put,x+r*sin(a),y,z+r*cos(a),a);
}
function belvedere(add,tint,garden){
 add('shaft',slate,0,-23,0,17,45,17);
 for(const [y,r,h,c] of [[-.67,18,.31,iron],[-.47,18.8,.18,gold],[-.28,18.4,.27,cream],
     [6.57,17.78,.82,tint],[7,18.58,.31,gold],[7.19,19.34,.22,iron]]){
  add('shaft',c,0,y,0,r,h,r);
 }
 for(let i=0;i<10;i++){
  const a=i*PI/5,b=a+PI/10;
  column(add,7.3*sin(a),6.44,7.3*cos(a),.33,tint);
  pendant(add,7.37*sin(b),6.14,7.37*cos(b),1.24,glass);
  add('box',gold,4.85*sin(a),10.37,4.85*cos(a),.12,11.54,.11,a,-1);
  if(garden){
   const x=7.16*sin(a),z=7.16*cos(a);
   for(let j=0;j<6;j++){
    add('rock',j%2?0x34644d:0x4b8050,x+sin(j)*.5,1+j*.83,z+cos(j)*.54,1.07,1.52,1.16,1.7*j);
    bloom(add,x+sin(j)*.5,1+j*.83,z-.58,j%3?rose:cream,.81);
   }
  }
 }
 add('spire',tint,0,10.46,0,19.6,6.32,19.6);
 add('spire',iron,0,14.69,0,3.06,4.55,3.06);
 add('sphere',gold,0,17.17,0,.81,1.09,.81);
}
function trophy(add){
 // Crown and crossed blades open to the sky. No imitation entrance.
 add('shaft',slate,0,-3.8,0,16,7.56,16);
 for(const [h,w,c] of [[.12,13,navy],[.63,12,gold],[1.14,11,cream],[1.64,10,iron]])add('shaft',c,0,h,0,w,.51,w);
 for(const s of [-1,1]){
  column(add,s*6.2,9,0,.78,iron);
  add('spire',navy,s*6.2,11.34,0,2.81,5.7,2.81);
  add('box',iron,s*1.04,5.26,0,.78,8.33,.2,0,0,-s*.79);
  add('box',light,s*1.04,5.26,0,.25,8.33,.24,0,0,-s*.79);
  add('box',gold,s*3.96,8.2,0,2.21,.49,.59,0,0,-s*.79);
  add('box',umber,s*4.49,8.73,0,.55,1.63,.55,0,0,-s*.79);
 }
 add('shaft',iron,0,3.07,0,5.5,2.31,5.5);
 add('shaft',gold,0,4.42,0,6,.47,6);
 for(let i=0;i<10;i++)add('spire',gold,2.37*sin(i*PI/5),5.57,2.37*cos(i*PI/5),1.67,i%2?2.19:4.49,1.67);
 compass(add,0,3.79,-2.98,2.71,claret);
}
function station(put,r,from,to){
 if(from===0){
  if(r.a==='landing'){
   for(const a of [89,177])tower(dais(put,'landing',a,22),0,0,10.6,3.17,claret);
  }else if(r.a==='pegs'&&r.b==='fields'){
   for(const a of [-155,144])belvedere(dais(put,'pegs',a,36),a<0?claret:0xc4582b,false);
  }else if(r.a==='fields'&&r.b==='shed'){
   for(const a of [79,173])belvedere(dais(put,'fields',a,34),0x236c69,true);
  }
 }
 if(to===r.length){
  if(r.b==='shed'){
   const garden=dais(put,'shed',31,36);
   belvedere(garden,claret,true);
   for(const side of [-1,1]){
    for(let i=0;i<4;i++){
     const a=31+(21+i*19)*side,r=38-i*2.3;
     const q=dais(put,'shed',a,r);
     q('shaft',slate,0,-20,0,10.67,40,10.67);
     q('shaft',gold,0,-.11,0,10.74,.31,10.74);
     trellis(q,rose);
    }
   }
  }
  if(r.spiral)trophy(dais(put,'press',-90,24));
 }
}
