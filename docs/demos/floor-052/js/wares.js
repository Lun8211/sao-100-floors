// 攤前招幌和提籃按同一工種配對。沿用攤位、提籃各自的合批材質。
import * as T from 'three';
import {mat4 as M} from './build.js';
const gold=0xffcb6a,ivory=0xffefbc,rust=0xb34c28,teal=0x39b7ae,ink=0x263846;
const tau=2*Math.PI;
export function emblem(k,i){
 const bar=(x,y,w,h,r=0,c=gold)=>k.box('brass',w,h,.046,M(x,y,.04,0,0,r),c);
 const oval=(x,y,w,h,r,c)=>k.add('brass',new T.SphereGeometry(1,8,5),M(x,y,.072,0,0,r,w,h,.044),c);
 const ring=(x,y,r)=>k.add('brass',new T.TorusGeometry(r,.026,5,20),M(x,y,.083),gold);
 switch(i){
 case 0:
  bar(0,-.04,.026,.54);
  for(const s of [-1,1])for(let n=0;n<4;n++)oval(.065*s,-.13+.102*n,.043,.092,-.67*s,n%2?ivory:gold);
  oval(0,.255,.046,.079,0,gold);break;
 case 1:
  for(let n=0;n<4;n++)k.at(M(0,0,0,0,0,Math.PI*.5*n),()=>{
   bar(.045,.19,.118,.23,-.08,ivory);bar(0,.14,.027,.32)
  });
  oval(0,0,.067,.067,0,gold);break;
 case 2:
  for(let n=0;n<5;n++)bar(0,0,.53,.024,n*Math.PI/5,ivory);
  ring(0,0,.255);oval(0,0,.073,.073,0,gold);break;
 case 3:
  oval(0,-.066,.294,.154,0,gold);
  for(let n=-1;n<=1;n++){
   k.box('brass',.027,.13,.02,M(.132*n,-.04,.116,0,0,-.48),rust);
   bar(.112*n,.184,.025,.132,-.32,ivory)
  }break;
 case 4:
  for(const s of [-1,1]){
   ring(.121*s,.055,.115);bar(.107*s,-.157,.052,.265,s*.52,ivory)
  }
  oval(0,0,.077,.075,0,gold);break;
 case 5:
  for(let n=0;n<6;n++)oval(.16*Math.sin(n*tau/6),.16*Math.cos(n*tau/6),.056,.12,-n*tau/6,teal);
  oval(0,0,.09,.09,0,ivory);break;
 case 6:
  for(const s of [-1,1,0])k.add('brass',new T.OctahedronGeometry(1),M(.138*s,-.045,.07,0,.45,-.46*s,.104,s?.194:.33,.11),s?gold:teal);
  break;
 case 7:
  bar(0,-.026,.034,.55);bar(0,.122,.614,.04);
  for(const s of [-1,1]){bar(.207*s,.012,.027,.21,0,ivory);oval(.207*s,-.092,.113,.053,0,gold)}
  oval(0,.236,.06,.06,0,gold)
 }
}
export function goods(k,i){
 const box=(x,y,z,a,b,d,c)=>k.box('plain',a,b,d,M(x,y,z),c);
 const ring=(x,y,r,c)=>k.add('plain',new T.TorusGeometry(r,.017,5,12),M(x,y,0),c);
 if(i===0||i===5){
  for(let n=0;n<7;n++){
   const x=.098*Math.cos(2.4*n),z=.082*Math.sin(2.4*n),h=.045+.033*(n%3);
   k.beam('plain',[x*.5,-.19,z*.5],[x,h,z],.012,.012,i?0x479556:gold);
   k.add('plain',new T.IcosahedronGeometry(1),M(x,h,z,0,0,-x*3,.034,i?.039:.086,.035),i?(n%2?ivory:teal):gold)
  }
 }else if(i===1){
  for(let n=-1;n<=1;n++)k.cyl('plain',.046,.046,.26,M(n*.084,-.076,0,.3*n),[ivory,teal,0x2879a1][n+1])
 }else if(i===2||i===4){
  ring(0,-.081,.104,i===2?ink:ivory);
  if(i===2)for(let n=0;n<4;n++)k.box('plain',.202,.018,.018,M(0,-.081,0,0,0,n*Math.PI/4),gold);
  else{ring(.034,-.082,.084,gold);box(0,-.086,0,.033,.221,.049,rust)}
 }else if(i===7){
  for(const s of [-1,1]){box(.056*s,-.12,0,.101,.14,.159,ivory);box(.056*s,-.12,0,.034,.145,.164,s<0?rust:teal)}
 }else for(let n=0;n<5;n++){
  const x=.078*Math.cos(n*2.4),z=.078*Math.sin(n*2.4);
  if(i===3)k.add('plain',new T.SphereGeometry(1,8,5),M(x,-.132+.012*n,z,0,n,.27,.058,.049,.082),n%2?gold:0xcd7732);
  else k.add('plain',new T.OctahedronGeometry(1),M(x,-.09,z,.2,n,x*5,.054,.117,.057),n%2?teal:0xe18148)
 }
}
