// 主街入口保留中央通路，場景動件靠近驛站才更新，並可從西側的銅把手操作。
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {sheaf,crate,barrel} from './street.js';
import {lantern} from './city.js';

const brass=0xe0a345,oak=0x78422c,red=0xb93825,ivory=0xffedbf,jade=0x197b76;
const sides=[-1,1],tau=Math.PI*2;
export function district(w,i,zone,k){
 const motions=[];
 const block=(x,z,width,depth)=>w.col.box(x,z,width,depth);
 const ring=(kit,x,y,z,r,c=brass)=>kit.add('brass',new T.TorusGeometry(r,.055*r+.023,6,32),M(x,y,z),c);
 const beam=(a,b,r=.22,c=oak)=>k.beam('wood',a,b,r,r,c);
 const moving=(kit,x,y,z,fn)=>{
  const o=kit.build(w.mats,{cast:false});zone.add(o);o.position.set(x,y,z);
  motions.push((t,u)=>fn(o,t,u));return o
 };
 const post=(x,z,h,r=.24)=>{
  k.cyl('wood',r,r*.8,h,M(x,h/2,z),oak,8);
  k.cyl('stone',r*1.45,r*1.25,.72,M(x,.36,z),0xa5947f);
  for(const y of [1.1,h-.28])k.cyl('brass',r*1.09,r*1.09,.13,M(x,y,z),brass,8);
  block(x,z,r*2.6,r*2.6)
 };
 // 各驛的起動鈴在相同方位，避免操作點藏到裝飾後。
 // 東側公示板，三張告示分色封蠟。
 for(const x of [2.7,4.2])post(x,145,2.35,.11);
 k.box('wood',1.96,1.34,.16,M(3.45,1.57,145),oak);
 k.box('brass',2.14,.12,.46,M(3.45,2.3,145),brass);
 for(let j=-1;j<=1;j++){
  const x=3.45+j*.54;
  k.box('cloth',.46,.84,.04,M(x,1.56+.08*j,145.12,0,0,j*.075),ivory);
  for(let n=0;n<3;n++)k.box('wood',.28,.028,.02,M(x,1.66+.08*j-n*.1,145.15),oak);
  k.add('brass',new T.OctahedronGeometry(.072),M(x,1.87+.08*j,145.16),[red,jade,brass][j+1])
 }
 block(3.45,145,1.9,.22);
 post(-3.45,141,1.24,.18);ring(k,-3.45,1.68,141,.46);
 k.add('glow',new T.OctahedronGeometry(.22),M(-3.45,1.68,141),ivory);
 for(const s of sides){
  const x=s*5.67,z=135;
  if(i===0){
   // 圓筒穀倉、運糧吊臂與吊網。
   k.cyl('wood',2.18,2,7,M(x,3.5,z),0xb77b3d,16);
   k.cyl('cloth',2.52,.18,2.18,M(x,8,z),red,16);
   block(x,z,4,4);
   for(let j=0;j<5;j++)k.cyl('iron',2.23-j*.04,2.23-j*.04,.17,M(x,1+1.33*j,z),0x49332a,16);
   for(let j=0;j<6;j++)sheaf(k,x+(j%3-1)*.9,0,141.6+Math.floor(j/3)*1.1,1.3,j+3);
   block(x,142.15,2.8,1.9);
   beam([x,6.5,137],[s*2.7,6.5,137]);beam([x,4.7,137],[s*3,6.5,137]);
   const box=new Kit();crate(box,0,0,0,1.12);
   for(const a of sides)box.beam('iron',[a*.6,0,0],[0,1.7,0],.055,.055,brass);
   const cord=new Kit();cord.box('iron',.05,1,.05,M(0,-.5,0),oak);
   const lift=(t,u)=>3.05+.14*Math.sin(t+s)+1.48*u;
   moving(box,s*2.9,3,137,(o,t,u)=>o.position.y=lift(t,u));
   moving(cord,s*2.9,6.5,137,(o,t,u)=>o.scale.y=4.8-lift(t,u))
  }else if(i===1){
   // 一對逆向風帆，底下各有一條引水渠。
   k.cyl('stone',1.65,1.08,7.9,M(x,3.95,z),ivory,12);
   k.cyl('cloth',1.5,.13,1.7,M(x,8.56,z),jade,12);block(x,z,3.15,3.15);
   const sail=new Kit();
   for(let j=0;j<4;j++)sail.at(M(0,0,0,0,0,j*Math.PI/2),()=>{
    sail.box('wood',.14,4.18,.16,M(0,2.09,0),oak);
    for(let n=0;n<6;n++)sail.box('cloth',1.13,.48,.075,M(.54,1.38+n*.49,0,0,.21),n===4?jade:ivory)
   });
   ring(sail,0,0,.15,.48);sail.cyl('brass',.25,.25,.46,M(0,0,.12,Math.PI/2),brass);
   moving(sail,x,5.12,137,(o,t,u)=>o.rotation.z=s*t*.55+u*.8);
   for(const a of sides)k.box('stone',.19,.74,7,M(x+a*.85,.34,140.5),0x867e69);
   k.box('plain',1.62,.09,7,M(x,.54,140.5),0x43bfc9);block(x,140.5,1.8,7)
  }else if(i===2){
   // 車棚、輪圈與雙轍。
   for(const a of sides)post(x+a*1.74,135,4.45);
   for(let j=0;j<9;j++)k.box('cloth',.5,.2,5.6,M(x+(j-4)*.5,4.62-.08*Math.abs(j-4),135),j%2?red:ivory);
   for(let n=0;n<3;n++){
    const wheel=new Kit();ring(wheel,0,0,0,1.08,red);ring(wheel,0,0,.08,.19);
    for(let j=0;j<6;j++)wheel.box('wood',2,.08,.12,M(0,0,0,0,0,j*Math.PI/6),oak);
    moving(wheel,x+s*(n-1)*1.16,1.2+n*.63,138-n*.42,(o,t,u)=>o.rotation.z=s*(t*.05+u*2.7))
   }
   block(x,137.6,4.25,1.48);
   for(const a of sides)k.box('wood',.135,.035,34,M(s*2.1+a*.47,.02,131),0x5f3d2c)
  }else if(i===3){
   // 紅磚拱爐與分層火舌。
   k.cyl('brick',2.34,1.8,4.6,M(x,2.3,z),0x994232,14);
   k.cyl('brick',1.85,.87,2.6,M(x,5.8,z),0xb36339,12);
   k.cyl('brick',.88,.74,3.5,M(x,8.75,z),0x75352a,10);
   block(x,z,4.2,4.35);
   k.box('plain',2.9,2.6,.21,M(x,1.3,137.3),0x261114);
   for(let j=0;j<=12;j++){
    const a=Math.PI*j/12;
    k.box('stone',.53,.42,.6,M(x+1.48*Math.cos(a),1.24+1.48*Math.sin(a),137.51,0,0,a),j%2?0xad6748:0xcd8853)
   }
   const fire=new Kit();
   for(let j=-4;j<=4;j++)fire.add('glow',new T.OctahedronGeometry(1),M(.23*j,.58,0,0,0,.1*j,.22,.93-.12*Math.abs(j),.24),j%2?0xff6d16:0xffba26);
   moving(fire,x,.3,137.58,(o,t,u)=>o.scale.y=1+.15*Math.sin(t*8+x)+u*.58);
   for(let j=0;j<3;j++)barrel(k,x+j*.95-s,0,139,.94);
   block(x+.95-s,139,3,1.1)
  }else if(i===4){
   // 斷層石壁、斜撐及擺動的警鐘。
   for(let j=0;j<6;j++){
    const a=x+s*(j%3)*1.7;
    k.add('stone',new T.DodecahedronGeometry(1),M(a,1.55,135-Math.floor(j/3)*4,.16,j,.15*s,2.34,4.5+(j*7%4),2.45),j%2?0x6b7287:0x8e8276)
   }
   block(x+s*1.65,133,7.4,8);
   beam([s*3.25,0,137.5],[s*6,6.8,137.5],.48);beam([s*5,0,137.5],[s*2.85,5.7,137.5],.37);
   beam([s*6,5.9,137.5],[s*1.55,5.9,137.5],.42);
   const bell=new Kit();
   bell.cyl('brass',.66,.31,.99,M(0,-1.18,0),brass,10);
   bell.cyl('iron',.065,.065,1.9,M(0,-.96,0),oak);
   moving(bell,s*2,5.9,137.5,(o,t,u)=>o.rotation.z=s*Math.sin(t*3.3)*(.09+.58*u))
  }else if(i===5){
   // 螢燈樹廊。
   for(let j=0;j<3;j++){
    const a=x+s*(j%2)*1.4,b=136-j*9;
    k.cyl('wood',.75,.26,7.7,M(a,3.7,b,0,0,-s*.1),oak,9);block(a,b,1.5,1.5);
    beam([a,3,b],[s*1.8,6.8,b],.34);
    for(let n=0;n<5;n++)k.add('plain',new T.IcosahedronGeometry(1,1),M(a+Math.sin(n*4)*2.37,6.7+Math.cos(n*4),b+n*.45,0,n,.2,2.88,2,2.5),n%2?0x175459:0x2b847a);
    for(let n=0;n<3;n++){
     const lx=s*(2+n*1.05),h=3.66+.42*((n+j)%3);
     beam([lx,h,b],[lx,6.8,b],.034);
     lantern(k,lx,h,b,2.7)
    }
   }
   const swarm=new Kit();
   for(let j=0;j<42;j++)swarm.add('glow',new T.OctahedronGeometry(.055),M(Math.sin(j*7)*2,Math.cos(j*3)*1.77,Math.sin(j*13)*4),j%2?0x85ffff:0xffff8d);
   moving(swarm,s*3,2.45,136,(o,t,u)=>{o.position.y=2.6+.44*Math.sin(t+x)+1.5*u;o.rotation.y=t*.44})
  }else if(i===6){
   // 銅礦桁架，軌道上方的礦斗往返。
   for(const a of sides)post(x+a*1.12,135,7.7,.31);
   for(let j=0;j<4;j++)for(const a of sides)beam([x+a,2*j,135],[x-a,2*j+1.85,135],.16);
   ring(k,x,6.9,135.4,1.38,0xe87c39);
   for(const a of sides)k.box('iron',.13,.08,20,M(x+a*.71,.04,136),0x313642);
   if(s===1){
    beam([-7,6.92,135],[7,6.92,135],.29);
    const cart=new Kit();cart.cyl('brass',.77,1.22,1.3,M(0,-2.7,0),0xcf6831,8);
    for(const a of sides)cart.beam('iron',[0,0,0],[a,-2.12,0],.093,.093,oak);
    moving(cart,0,6.9,135.45,(o,t,u)=>o.position.x=4.35*Math.sin(.52*t+u))
   }
  }else{
   post(x,135,8.3,.46);k.cyl('brass',.82,.1,2.15,M(x,9,135),brass,8);
   k.box('cloth',1.8,6,.1,M(x,4.32,135.56),s<0?red:jade);
   ring(k,x,4.65,135.66,.66);
   if(s===1){
    const scale=new Kit();scale.box('brass',10,.26,.33,null,brass);ring(scale,0,0,.26,1.23);
    for(const a of sides){
     scale.beam('iron',[a*3.95,0,0],[a*3.95,-1.99,0],.075,.075,oak);
     scale.cyl('brass',.56,1.24,.68,M(a*3.95,-2.21,0),brass,12)
    }
    moving(scale,0,6.36,136.87,(o,t,u)=>o.rotation.z=.083*Math.sin(t*1.67)+u*.24)
   }
  }
 }
 let t=0,pulse=0;
 zone.userData.district=i;
 w.anim.push(dt=>{
  if(!zone.visible)return;
  pulse=Math.max(0,pulse-dt);
  const u=Math.sin(Math.PI*pulse/4)**2;
  t+=dt*(1+2*u);
  for(const move of motions)move(t,u)
 });
 return ()=>{pulse=4}
}
