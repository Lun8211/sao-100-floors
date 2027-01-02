// 場景只讀章節與結局，入區時依存檔直接放到終點。
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {crate} from './street.js';
const wood=0x81472a,gold=0xe4ae51,red=0xad3722,paper=0xffe7ac,blue=0x216f83;
const ease=(x,a=0,b=1)=>T.MathUtils.smoothstep(x,a,b);
function box(k,key,x,y,z,w,h,d,color){
 k.box(key,w,h,d,M(x,y,z),color)
}
function ticket(k,color){
 box(k,'plain',0,0,0,.72,1.02,.045,paper);
 for(let j=0;j<5;j++)box(k,'plain',-.04,.32-j*.105,.027,j%2?.38:.49,.032,.012,wood);
 k.cyl('plain',.113,.113,.04,M(.14,-.3,.045,Math.PI/2),color,8)
}
function pulley(k,x,y,z,r){
 k.add('brass',new T.TorusGeometry(r,.075,6,24),M(x,y,z),gold);
 for(let j=0;j<4;j++)k.box('iron',r*2,.07,.09,M(x,y,z,0,0,j*Math.PI/4),wood)
}

export function surroundings(w,i,m,g,parent){
 const endPoint=m.kind==='port';
 const root=new T.Group(),base=new Kit(),actions=[];
 root.name=endPoint?'dispatch':'response';parent.add(root);
 const ground=(x,z)=>w.ground(m.x+x,m.z+z)-w.ground(m.x,m.z);
 const add=(k,x,y,z,name,fn)=>{
  const o=k.build(w.mats,{cast:false});root.add(o);o.position.set(x,y,z);o.name=name;
  actions.push((u,t)=>fn(o,u,t));return o
 };
 // 保留機關正面及兩側走道。貨籃高過頭頂，只有塔腳需要碰撞。
 const block=(x,z,a,b)=>w.col.box(m.x+x,m.z+z,a,b);
 const column=(x,z,top)=>{
  block(x,z,.24,.26);
  const foot=ground(x,z)-.45;
  box(base,'wood',x,(top+foot)/2,z,.23,top-foot,.26,wood);
  box(base,'brass',x,top,z,.36,.16,.36,gold)
 };
 const rail=(x1,x2,y,z)=>box(base,'wood',(x1+x2)/2,y,z,x2-x1+.4,.26,.27,wood);
 const k=new Kit();
 if(endPoint){
  // 主路兩側各一條裝運索，選到的貨籃往遠端塔架出發。
  for(const s of [-1,1]){
   const x=s*8;
   for(const z of [6,31]){
    for(const side of [-1,1])column(x+side*1.65,z,8);
    rail(x-1.65,x+1.65,7.8,z)
   }
   box(base,'iron',x,7.7,18.5,.075,.075,25,0x514439);
   const bin=new Kit();pulley(bin,0,0,0,.36);
   for(const a of [-1,1])bin.beam('iron',[0,-.16,0],[a*1.15,-2.6,0],.08,.08,gold);
   box(bin,'wood',0,-2.68,0,2.7,.24,1.85,wood);
   for(const a of [-1,1])crate(bin,a*.61,-2.58,0,1.06);
   box(bin,'cloth',0,-2.12,-.65,2.51,.64,.05,s<0?red:blue);
   const name=s<0?'bread':'seed';
   add(bin,x,7.7,6,name,(o,u)=>{
    const p=g.crossing?.s.end===name?u:0;
    o.position.z=6+25*p;o.position.y=7.7-.26*Math.sin(p*Math.PI);
    o.rotation.x=.13*Math.sin(2*Math.PI*p)
   })
  }
 }else if(i===0||i===5){
  // 收條從秤槽滑出，兩張提單則向兩側展開。
  const pair=i===5;
  for(const s of [-1,1])column(s*1.82,-1.8,3.8);
  rail(-1.82,1.82,3.55,-1.8);
  for(const s of pair?[-1,1]:[1]){
   const sheet=new Kit();ticket(sheet,s===1?red:blue);
   add(sheet,0,3.3,-1.46,'receipt'+s,(o,u,t)=>{
    o.visible=u>.02;o.position.set(s*u*1.28,3.37-.83*u,-1.46+.62*u);
    o.scale.setScalar(1.42*u);o.rotation.z=s*(.17*u+.04*Math.sin(t*1.9))
   })
  }
 }else if(i===1){
  // 汲水架、水槽與隨水向東移動的紅麻繩。
  block(0,-3.7,11,1.6);
  for(const x of [-5,0,5]){
   column(x,-3,1.9);column(x,-4.4,1.9)
  }
  for(const z of [-3,-4.4])box(base,'wood',0,1.45,z,11,.82,.18,wood);
  box(base,'wood',0,1.1,-3.7,11,.21,1.6,wood);
  column(-5,-3.7,4.7);rail(-5,-3.9,4.5,-3.7);
  box(k,'plain',0,0,0,10.7,.62,1.27,0x49b6c7);
  add(k,0,1.22,-3.7,'water',(o,u)=>{o.scale.y=Math.max(.001,u);o.position.y=1.21+.31*u;o.visible=u>0});
  const stream=new Kit();stream.cyl('plain',.17,.13,2.98,null,0x99e5ff,8);
  add(stream,-4,2.92,-3.7,'stream',(o,u,t)=>{o.visible=u>0;o.scale.x=o.scale.z=u*(1+.11*Math.sin(t*11))});
  const rope=new Kit();
  for(let n=0;n<4;n++)rope.add('plain',new T.TorusGeometry(.34,.055,5,22),M(0,.065*n,0,Math.PI/2),red);
  add(rope,-4,1.85,-3.7,'hemp',(o,u,t)=>{o.visible=u>.18;o.position.set(-4+8*ease(u,.18,1),1.25+.62*u+.035*Math.sin(t*4),-3.7)})
 }else if(i===2){
  // 過磅後空車駛離，輪子的轉角由行程除以半徑取得。
  block(0,-4.2,12,2.5);
  for(const z of [-3.2,-5.2])rail(-6,6,1.03,z);
  for(const x of [-5,-2,2,5])for(const z of [-3.2,-5.2])column(x,z,1);
  box(k,'wood',0,0,0,3,.23,2.24,wood);
  for(const s of [-1,1]){
   box(k,'wood',0,.43,s,3,.6,.17,wood);box(k,'brass',0,.73,s,3,.08,.21,gold)
  }
  const cart=add(k,-4,1.94,-4.2,'cart',(o,u)=>o.position.x=-4+8*u);
  for(const x of [-.91,.91])for(const z of [-1,1]){
   const wheel=new Kit();pulley(wheel,0,0,0,.58);
   const o=add(wheel,x,-.17,z,'wheel',(o,u)=>o.rotation.z=-8*u/.58);cart.add(o)
  }
 }else if(i===3){
  // 暖光從煤道閘板下透出。
  block(0,-4,6.2,1.55);
  for(const x of [-2.55,2.55])box(base,'stone',x,1.84,-4,1.12,5.7,1.42,0x805044);
  box(base,'stone',0,4.44,-4,6.58,.85,1.6,0xab5137);
  box(base,'glow',0,1.9,-4.3,4.2,4,.16,0xffba60);
  for(let n=0;n<8;n++)box(k,'wood',0,n*.52-.02,0,4.16,.53,.21,n%2?wood:0x6b4233);
  for(const x of [-1.47,1.47])box(k,'iron',x,1.83,.16,.19,4.11,.11,0x593632);
  add(k,0,-.1,-3.43,'shutter',(o,u)=>o.position.y=-.1+3.42*u)
 }else if(i===4){
  for(let n=0;n<7;n++){
   const x=(n-3)*2.26,z=-3.4-Math.abs(n-3)*.52,h=4.92-.16*Math.abs(n-3);
   column(x,z,h);box(base,'iron',x,h-.26,z+.4,.13,.13,1.1,gold);
   box(base,'wood',x,h-.55,z+.89,.88,.19,.86,red);
   box(base,'brass',x,h-1.59,z+.89,.65,.14,.64,gold);
   box(base,'plain',x,h-1.06,z+.89,.45,.91,.45,0x473224);
   const lamp=new Kit();box(lamp,'glow',0,0,0,.59,.94,.59,0xffcf61);
   add(lamp,x,h-1.06,z+.89,'lamp'+n,(o,u,t)=>{
    const q=ease(u,n/8,(n+1)/8);o.visible=q>0;o.scale.setScalar(q*(1+.035*Math.sin(5*t+n)))
   })
  }
 }else if(i===6){
  for(const x of [-4,4])column(x,-3,7.5);
  rail(-4,4,7.34,-3);
  for(const s of [-1,1]){
   const x=s*2.26;block(x,-3,2.25,2.25);pulley(base,x,7,-3,.56);
   const bin=new Kit(),line=new Kit();
   bin.cyl('brass',.65,1.17,1.28,null,gold,10);
   bin.cyl('wood',1.21,1.21,.15,M(0,.54,0),wood,10);
   for(const a of [-1,1])bin.beam('iron',[a, .57,0],[0,1.6,0],.09,.09,wood);
   box(line,'iron',0,-.5,0,.09,1,.09,wood);
   const height=u=>1.2+3.68*ease(u,s<0?0:.13,s<0?.87:1);
   add(bin,x,1.2,-3,'bucket'+s,(o,u)=>o.position.y=height(u));
   add(line,x,7,-3,'chain'+s,(o,u)=>o.scale.y=7-height(u)-1.58)
  }
 }else{
  for(const s of [-1,1]){
   const x=s*3.5;column(x,-2.6,6);
   rail(x-1,x+1,5.7,-2.6);
   const flag=new Kit();box(flag,'cloth',0,-1.75,0,1.79,3.5,.08,s<0?red:blue);
   flag.add('brass',new T.TorusGeometry(.57,.07,5,18),M(0,-1.52,.08),gold);
   for(let j=0;j<3;j++)box(flag,'brass',0,-2.7-j*.21,.06,1.41,.067,.05,paper);
   add(flag,x,5.6,-2.5,'flag'+s,(o,u,t)=>{o.scale.y=.04+.96*u;o.rotation.x=.11*Math.sin(t*2+s)*u})
  }
 }
 root.add(base.build(w.mats));
 const goal=()=>endPoint?Number(g.crossing?.s.step===24):Number(g.crossing?.s.step>3*i+1);
 let elapsed=0,progress=goal(),clock=0;
 function update(dt){
  const target=goal();
  if(!parent.visible){progress=target;elapsed=0}
  else if(target!==progress){
   elapsed+=dt;progress=target?ease(elapsed,.46,endPoint?5.8:3.6):0;
   if(progress===target)elapsed=0
  }
  clock+=dt;
  root.userData.progress=progress;
  if(parent.visible)for(const move of actions)move(progress,clock)
 }
 update(0);w.anim.push(update)
}
