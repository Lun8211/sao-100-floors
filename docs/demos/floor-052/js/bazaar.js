import {emblem} from './wares.js';
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {sheaf,barrel,crate} from './street.js';
import {accents} from './routes.js';

const oak=0x82422d,trim=0xf7d289,brass=0xe6a135,deep=0x253942,brick=0xba4528,blue=0x23859c;
const sides=[-1,1];
export function bazaar(w,i,zone){
 const stall=new T.Group(),k=new Kit(),c=accents[i];
 stall.name='marketStall'+i;zone.add(stall);
 stall.position.set(-5.86,0,126);stall.rotation.y=Math.PI/2;
 w.col.box(-5.86,126,2.54,4.62);
 const box=(x,y,z,a,b,d,color=oak,key='wood',roll=0)=>k.box(key,a,b,d,M(x,y,z,0,0,roll),color);
 const ring=(x,y,z,r,color=brass,t=.038)=>k.add('brass',new T.TorusGeometry(r,t,6,24),M(x,y,z),color);
 const ball=(x,y,z,r,h,d,color,key='plain')=>k.add(key,new T.SphereGeometry(1,10,7).scale(r,h,d),M(x,y,z),color);
 const mast=i===1||i===5;
 for(const s of sides){
  for(const z of [-.98,1.04]){
   box(s*2.06,1.67,z,.126,3.34,.126);
   for(const y of [.22,2.76,3.25])box(s*2.06,y,z,.166,.102,.166,brass,'brass');
   box(s*1.79,2.97,z,.79,.098,.1,oak,'wood',-s*.78)
  }
  for(let j=0;j<3;j++)box(s*1.72,.46,.45+j*.21,.13,.9,.12);
  box(s*1.95,2.54,1.09,.035,.66,.035,deep,'iron');
  ball(s*1.95,2.22,1.09,.15,.23,.15,i===5?0x7dffda:0xffc472,'glow');
  for(const y of [2,2.44])k.cyl('brass',.129,.129,.064,M(s*1.95,y,1.09),brass,8)
 }
 box(0,3.25,1.04,4.57,.13,.18);
 for(let j=-6;j<=6;j++){
  const col=(j+6)%3?c:trim,y=3.33+(mast?.72:.22)*(1-Math.abs(j/6));
  k.box('cloth',.38,.095,2.75,M(j*.363,y,0,.17),col);
  box(j*.363,y-.34,1.34,.36,.26,.04,col,'cloth');
  box(j*.363,y-.47,1.34,.234,.234,.03,col,'cloth',Math.PI/4)
 }
 for(let j=-5;j<=5;j++)box(j*.352,.46,1.01,.338,.91,.1,j%2?oak:0xa36541,'boards');
 box(0,.96,.64,3.96,.119,1.12,0xca8657);
 box(0,.28,1.09,3.86,.079,.072,brass,'brass');
 for(let j=-3;j<=3;j++)box(j*.51,.61,1.09,.18,.18,.04,c,'cloth',.785);
 if(i===0){
  for(let j=-3;j<=3;j++)sheaf(k,j*.51,1.02,.36,.59+.08*Math.cos(j*2),j+5);
  for(let j=-2;j<=2;j++){
   k.cyl('wood',.21,.262,.18,M(j*.62,1.1,.91),oak,14);
   ball(j*.62,1.2,.91,.242,.14,.23,[trim,0xf5b138,0xe27930,0xffda61,0xd69058][j+2],'grain')
  }
  for(let j=-1;j<=1;j++)crate(k,j,0,-.51,.91)
 }else if(i===1){
  for(let j=-4;j<=4;j++){
   const dye=[0x174760,0x1e8585,0xf1deaf,0x6cc1a0,0xd76d40][(j+4)%5];
   box(j*.418,2,-.43,.412,2+.3*Math.cos(j),.048,dye,'cloth');
   for(let n=0;n<3;n++)box(j*.418,1.47+n*.14,-.397,.406,.036,.018,trim,'cloth');
   k.cyl('cloth',.171,.171,.84,M(j*.406,1.204,.677,Math.PI/2),dye,12)
  }
 }else if(i===2){
  for(let j=-1;j<=1;j++){
   const x=j*1.22,y=j?1.59:2;
   ring(x,y,0,.56,brick,.072);ring(x,y,.02,.49,trim);
   for(let n=0;n<6;n++)box(x,y,.02,1,.046,.052,oak,'wood',n*Math.PI/6);
   k.cyl('brass',.109,.109,.31,M(x,y,.062,Math.PI/2),brass,10)
  }
  for(let n=-5;n<=5;n++)k.cyl('iron',.086,.064,.176,M(n*.286,1.11,.91),deep)
 }else if(i===3){
  for(let j=0;j<9;j++){
   const t=j*Math.PI/8;
   box(.89*Math.cos(t),1.18+.89*Math.sin(t),-.24,.34,.39,.64,j%2?brick:0xd17b49,'brick',t-1.57)
  }
  ball(0,1.14,-.37,.79,.8,.16,0x692521);
  for(let j=-2;j<=2;j++)ball(j*.23,1.21,-.09,.137,.32-.07*Math.abs(j),.16,0xff9e32,'glow');
  for(let j=-3;j<=3;j++)for(let s=0;s<2;s++){
   const x=j*.51,z=.57+s*.39;
   ball(x,1.14,z,.227,.127,.17,j%2?0xda7024:0xf6a949,'grain');
   for(const a of sides)box(x+.055*a,1.26,z,.03,.019,.145,trim,'grain')
  }
 }else if(i===4){
  for(let j=-2;j<=2;j++){
   const x=j*.73;
   box(x,2.41,.07,.04,.94,.04,trim);
   for(let n=0;n<4;n++)ring(x,1.86,.082*n,.295,n===1?brick:trim,.044);
   box(x,1.89,.344,.101,.77,.06,brick,'cloth');
   for(let n=0;n<3;n++)k.cyl('wood',.097,.097,.31,M(x+n*.18-.18,1.18,.85),n%2?brick:oak)
  }
 }else if(i===5){
  for(let j=-4;j<=4;j++){
   const x=j*.41;
   k.cyl('brick',.124,.189,.29,M(x,1.16,.68),0xc77750,10);
   for(let n=0;n<5;n++){
    const y=1.5+.139*Math.sin(n+j*3);
    k.beam('wood',[x,1.28,.68],[x+.16*Math.cos(n),y,.68+.15*Math.sin(n)],.02,.017,0x437b57);
    ball(x+.16*Math.cos(n),y,.68+.15*Math.sin(n),.077,.084,.077,n%2?0x63dabc:0xffc772,n===1?'glow':'cloth')
   }
  }
  for(let j=-2;j<=2;j++){box(j*.675,2.76,0,.02,.71,.02);ring(j*.675,2.23,0,.19);ball(j*.675,2.22,0,.116,.142,.116,0x8dffdc,'glow')}
 }else if(i===6){
  for(const s of sides)barrel(k,s*1.37,1.033,.52,.73);
  for(let j=-2;j<=2;j++)for(let n=0;n<4;n++){
   const x=j*.37+.06*Math.sin(n),y=1.17+.29*Math.cos(j)*Math.sin(n)+.22;
   k.add('brass',new T.OctahedronGeometry(.248).scale(.78,1.63,.79),M(x,y,.26+n*.192,0,n,.38*Math.cos(j+n)),[0x1a948a,0x914925,0xf7ac64,0xaeddd0][n])
  }
  for(let j=-1;j<=1;j++)box(j*.52,2.23,-.42,.054,1.46,.067,oak,'wood',-.31)
 }else{
  for(let j=-3;j<=3;j++)for(let n=0;n<3-Math.abs(j%2);n++){
   const x=j*.51,y=1.19+.344*n,color=j<0?brick:blue;
   box(x,y,.54,.48,.323,.74,trim,'boards');
   box(x,y,.54,.063,.335,.749,color,'cloth');
   box(x,y,.918,.139,.139,.027,color,'cloth',.785)
  }
 }
 // 斗篷形掛旗與流蘇用同一個轉軸，靠近時才更新。
 const pennant=new Kit();
 pennant.box('cloth',.66,.689,.038,M(0,-.344,0),c);
 pennant.box('cloth',.458,.458,.038,M(0,-.679,0,0,0,.785),c);
 pennant.box('brass',.766,.76,.045,M(0,-.43,.039,0,0,.785),brass);
 pennant.box('brass',.694,.69,.048,M(0,-.43,.066,0,0,.785),deep);
 pennant.at(M(0,-.43,.09),()=>emblem(pennant,i));
 for(let j=-2;j<=2;j++)pennant.box('cloth',.024,.154,.03,M(j*.052,-1.047+.045*Math.abs(j),0),brass);
 const flag=pennant.build(w.mats,{cast:false});flag.position.set(0,mast?3.59:3.21,1.421);
 stall.add(k.build(w.mats),flag);
 let t=i;
 w.anim.push((dt,p)=>{
  stall.visible=zone.visible&&Math.hypot(p.x+5.86,p.z-126)<55;
  if(stall.visible){t+=dt;flag.rotation.x=.12*Math.sin(t*1.9)+.046*Math.sin(t*4.2);flag.rotation.z=.07*Math.sin(t*1.65)}
 })
}
