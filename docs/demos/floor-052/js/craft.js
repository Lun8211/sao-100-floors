import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {accents} from './routes.js';
import {workshops} from './hosts.js';

const gold=0xf8b443,oak=0x86432a,pale=0xffe7ac,ink=0x263f4c;
const tau=Math.PI*2;
// 靜態桌面併入市集。每驛只有一組可動件，在附近才更新。
export function counter(w,i,zone,k){
 const x=-6.72,z=146.85,c=accents[i],a=new Kit();
 w.col.box(x,z,1.8,.86);
 k.at(M(x,0,z),()=>{
  for(const s of [-1,1]){
   for(const j of [-1,1])k.box('wood',.1,.92,.1,M(s*.76,.46,j*.32),oak);
   k.box('brass',.08,.09,.94,M(s*.78,.89,0),gold)
  }
  for(let j=-2;j<=2;j++)k.box('wood',1.87,.11,.18,M(0,.88,j*.188),j%2?oak:0xaa6439);
  k.box('cloth',1.46,.45,.035,M(0,.63,.405),c);
  for(let j=-4;j<=4;j++)k.box('cloth',.102,.102,.04,M(j*.16,.5,.416,0,0,.785),pale);
  k.box('wood',.085,2.13,.085,M(-.82,1.06,-.36),oak);
  k.box('wood',.53,.08,.08,M(-.66,2.12,-.36),ink);
  k.cyl('glow',.12,.105,.26,M(-.51,1.89,-.36),pale,8);
  for(const y of [1.74,2.05])k.cyl('brass',.14,.14,.055,M(-.51,y,-.36),gold);
  for(let j=0;j<3;j++)k.cyl('brass',.09,.11,.13,M(.48+.124*j,1.01,.26-j*.23),j===1?c:pale,10);
  if([1,2,4,7].includes(i))k.cyl('wood',.051,.046,.73,M(0,1.3,-.17),oak);
  if(i===0){
   a.cyl('wood',.31,.37,.112,null,oak,24);
   for(let n=0;n<52;n++)a.cyl('brass',.019,.015,.067,M(Math.sin(n*2.4)*Math.sqrt(n)*.041,.07,Math.cos(n*2.4)*Math.sqrt(n)*.041,1.4,n),n%3?gold:pale,5)
  }else if(i===1){
   for(let n=0;n<4;n++)a.at(M(0,0,0,0,0,n*tau/4),()=>{
    a.box('wood',.04,.44,.04,M(0,.21,0),oak);
    a.box('cloth',.16,.29,.04,M(.085,.26,0,0,.45),n%2?c:pale)
   })
  }else if(i===2){
   for(const r of [.31,.37])a.add('wood',new T.TorusGeometry(r,.036,6,28),null,r<.34?oak:c);
   for(let n=0;n<6;n++)a.box('wood',.034,.67,.04,M(0,0,0,0,0,n*Math.PI/6),n?pale:gold)
  }else if(i===3){
   k.cyl('iron',.32,.4,.18,M(0,1.03,0),ink,16);
   k.cyl('glow',.33,.31,.04,M(0,1.13,0),0xff7428);
   a.cyl('wood',.252,.247,.092,null,0xd28433,20);
   for(let n=-1;n<=1;n++)a.box('wood',.29,.012,.034,M(0,.046,n*.105,0,.32),pale)
  }else if(i===4){
   a.cyl('brass',.29,.115,.37,M(0,-.21,0),gold,18);
   a.cyl('brass',.31,.31,.05,M(0,-.41,0),oak,18);
   a.add('brass',new T.OctahedronGeometry(.086),M(0,-.46,0),gold)
  }else if(i===5){
   for(let n=0;n<6;n++)k.box('wood',.029,.69,.029,M(.25*Math.cos(n*tau/6),1.31,.25*Math.sin(n*tau/6)),oak);
   k.cyl('brass',.32,.06,.175,M(0,1.72,0),c,6);
   for(let n=0;n<14;n++)a.add('glow',new T.OctahedronGeometry(.028),M(.179*Math.cos(5*n),.037*n-.23,.179*Math.sin(n*5)),n%2?pale:0x66ffdc)
  }else if(i===6){
   for(const s of [-1,1])k.box('wood',.063,.98,.064,M(s*.42,1.4,0),oak);
   k.box('brass',.98,.08,.09,M(0,1.9,0),ink);
   a.cyl('brass',.17,.225,.24,null,0xb45a30,12);
   for(const s of [-1,1])a.beam('iron',[s*.2,.12,0],[0,.39,0],.023,.023,ink);
   a.add('brass',new T.TorusGeometry(.053,.013,6,12),M(0,.42,0),gold)
  }else{
   a.box('brass',1.06,.055,.075,null,gold);
   for(const s of [-1,1]){
    a.cyl('brass',.063,.166,.08,M(s*.437,-.304,0),gold,12);
    for(const j of [-1,1])a.beam('iron',[s*.437,0,0],[s*.437+j*.14,-.28,0],.012,.012,ink)
   }
  }
  if(i===1||i===2||i===7)a.cyl('brass',.068,.068,.22,M(0,0,0,Math.PI/2),gold,12);
 });
 const o=a.build(w.mats,{cast:false});zone.add(o);o.name=workshops[i][0];
 const y=[1.07,1.47,1.43,1.21,1.67,1.3,1.1,1.55][i];
 o.position.set(x,y,z);
 let line;
 if(i===6){
  line=new T.Mesh(new T.BoxGeometry(.023,1,.023),w.mats.iron);zone.add(line);line.position.set(x,1.7,z)
 }
 let time=0,left=0;
 w.demo=()=>{if(left>0)return false;left=4;return true};
 w.anim.push((dt,p)=>{
  if(!zone.visible||Math.hypot(p.x-x,p.z-z)>32){left=0;o.visible=false;if(line)line.visible=false;return}
  o.visible=true;left=Math.max(0,left-dt);
  const power=Math.sin(Math.PI*left/4)**2;
  time+=dt*(.23+power*2.9);
  const t=time*tau,beat=Math.sin(t);
  if(i===0){o.position.x=x+beat*.148*power;o.rotation.z=.18*power*Math.cos(t)}
  if(i===1||i===2)o.rotation.z=-t*(i===1?.63:.37);
  if(i===3){const u=Math.max(0,1-left/4);o.position.y=y+.39*Math.sin(u*Math.PI)**2;o.rotation.x=tau*u*u*(3-2*u)}
  if(i===4)o.rotation.z=beat*(.04+power*.74);
  if(i===5){o.rotation.y=t;o.position.y=y+beat*.056}
  if(i===6){o.position.y=y+.28*power;line.visible=true;line.scale.y=1.9-o.position.y-.44;line.position.y=1.9-line.scale.y/2}
  if(i===7)o.rotation.z=(.06+power*.35)*beat
 })
}
