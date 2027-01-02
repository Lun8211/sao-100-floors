import * as T from 'three';
import { Kit,mat4,snowSlab } from './build.js';
import { districts,piers } from './outposts.js';
import { TAU,rng } from './util.js';

const timber='#69422c', slate='#344357', trim='#e3c696', brass='#d59f52', teal='#246774';
const palette=['#943e31','#356371','#ad7237','#437268','#793c30','#497283'];
function cabin(k,index,high){
  const paint=palette[index%palette.length],h=high?5.7:3.45;
  const box=(m,x,y,z,w,b,d,c,rz=0)=>k.box(m,w,b,d,mat4(x,y,z,0,0,rz),c);
  box('stone',0,-1,0,7.8,3.3,7.4,'#95877c');
  box('boards',0,h/2+.2,0,7.4,h-.4,7,paint);
  for(const a of [-1,1]){
    for(const b of [-1,1])box('wood',a*3.61,h/2,b*3.49,.29,h+.2,.27,timber);
    for(let j=0;j<9;j++)box('wood',a*3.73,.77+j*.29,0,.2,.19,7.5,j%2?'#906244':'#a17250');
    for(let j=0;j<(high?2:1);j++){
      const x=a*2.19,y=2.02+2.38*j;
      box('wood',x,y,3.56,1.65,1.79,.22,timber);
      box('glass',x,y,3.69,1.27,1.27,.1,trim);
      box('wood',x,y,3.78,1.4,.095,.1,trim);
      box('wood',x,y,3.78,.09,1.4,.1,trim);
      box('snow',x,y-.81,3.79,1.84,.16,.49,trim);
      for(const s of [-1,1])box('boards',x+s*.93,y,3.62,.36,1.47,.19,teal);
    }
    const angle=-a*(high?.78:.63);
    box('tile',a*2.05,h+1.22,0,high?6.24:5.56,.32,8.7,slate,angle);
    k.add('snow',snowSlab(high?6.32:5.64,8.86,.42,index+8,6,7),mat4(a*2.05,h+1.44,0,0,0,angle));
    k.beam('wood',[0,h+1.22+2.05*Math.tan(-a*angle),4.36],[a*4.14,h+1.22-2.09*Math.tan(-a*angle),4.36],.26,.2,trim);
  }
  const rise=high?3.25:2.71;
  const profile=new T.Shape();
  profile.moveTo(-3.7,h-.7);profile.lineTo(0,h+rise);profile.lineTo(3.7,h-.7);
  k.add('boards',new T.ExtrudeGeometry(profile,{depth:7,bevelEnabled:false}),mat4(0,0,-3.5),paint);
  box('wood',0,h-.6,0,7.65,.26,7.35,trim);
  box('wood',0,1.58,3.65,1.8,2.94,.34,timber);
  box('boards',0,1.53,3.86,1.39,2.6,.11,teal);
  box('iron',.44,1.48,3.96,.16,.18,.12,brass);
  box('wood',0,3.2,4.1,2.8,.23,1.55,timber);
  box('snow',0,3.37,4.1,2.86,.15,1.56,trim);
  for(let j=0;j<3;j++)box('stone',0,.28-j*.21,4.1+j*.46,2.45,.44,.56,'#82756a');
  k.lantern(1.17,2.65,4.48,1.48);k.lampAt(1.17,2.65,4.48);
  box('block',-2.2,h+1,-1.92,.97,5.7,1,slate);
  box('snow',-2.2,h+3.88,-1.92,1.15,.24,1.16,trim);
  k.smoke.push(new T.Vector3(-2.2,h+4,-1.92).applyMatrix4(k.m));
}
function windmill(W,k,x,y,z,yaw){
  const ring=(b,r,t,h,c,mat='stone')=>k.cyl(mat,r,t,h,mat4(0,b,0),c,12);
  ring(4.4,4.55,3.14,15.2,'#b9a38d');
  ring(11.5,3.54,3.54,3.1,teal,'boards');
  for(const b of [3,8.9,10.15,12.94])ring(b,4.35,4.35,.34,timber,'wood');
  ring(13.9,4.65,2.52,1.8,slate,'iron');
  ring(14.13,4.48,2.37,1.8,trim,'snow');
  ring(16.69,2.6,.11,3.86,teal,'iron');
  ring(18.82,.25,.09,1.41,brass,'iron');
  for(let i=0;i<12;i++)k.at(mat4(0,0,0,0,TAU*i/12),()=>{
    k.box('wood',.16,1.55,.16,mat4(0,9.6,4.14),timber);
    k.box('glass',.79,1.33,.28,mat4(0,11.56,3.49),trim);
    k.box('wood',.09,1.4,.13,mat4(0,11.56,3.68),timber);
    if(i%2)k.lantern(0,8.45,4.14,1.74);
  });
  k.box('wood',2.3,3.5,.49,mat4(0,1.5,4.18),timber);
  k.cyl('iron',.47,.58,2.4,mat4(0,10.8,4.31,Math.PI/2),brass,12);
  const rotor=new Kit();
  for(let i=0;i<4;i++)rotor.at(mat4(0,0,0,0,0,i*TAU/4),()=>{
    rotor.box('sail',.26,8.7,.3,mat4(0,4.35,0),timber);
    rotor.box('sail',1.84,6.53,.075,mat4(-.98,5.23,0,0,.13),'#f6e3bd');
    for(let q=0;q<=7;q++)rotor.box('sail',2.19,.11,.14,mat4(-.94,2+q*.93,.06,0,.13),q===7?brass:timber);
    rotor.box('sail',1.79,.52,.11,mat4(-.98,7.95,0,0,.13),'#ac462d');
  });
  rotor.cyl('sail',.73,.6,.83,mat4(0,0,0,Math.PI/2),brass,12);
  const pivot=new T.Group();
  pivot.position.set(x,y,z);pivot.rotation.y=yaw;
  const blades=rotor.build({sail:W.mats.cloth},{cast:false});
  blades.position.set(0,10.8,5.51);pivot.add(blades);W.g.add(pivot);
  W.rotors.push(blades);
}
export function settlements(W,k,flush){
  W.rotors=[];
  districts.forEach((rows,n)=>{
    rows.forEach(([x,z,yaw],i)=>{
      const y=W.ground(x,z),mill=i===0&&n<2;
      k.at(mat4(x,y,z,0,yaw),()=>{
        if(mill)windmill(W,k,x,y,z,yaw);
        else cabin(k,i+3*n,(n+i)%3===1);
      });
      if(!mill)garden(W,k,x,z,yaw,i+11*n);
      if(mill)W.col.circle(x,z,4.52,19);
      else W.col.box(x,z,7.8,7.45,yaw,10);
      W.lots.push([x,z,yaw,mill?9:7.8,mill?9:7.45,palette[i%6],mill?4:2]);
    });
    flush();
  });
  aqueduct(W,k);flush();
}

// 北岸舊輸水道，橋墩之間可通行。逐塊拱石沿半圓切線排列。
function aqueduct(W,k){
  const r=rng(228),top=30;
  for(const [i,[x,z]] of piers.entries()){
    const y=W.ground(x,z);
    k.box('block',5.2,top-y+3,5.6,mat4(x,(top+y-3)/2,z),'#726c6c');
    W.col.box(x,z,6.7,7,0,33);
    for(const b of [y+.35,12.4,15,28.8,30.2])k.box('stone',6.6,1.03,6.8,mat4(x,b,z),'#afa599');
    if(i%2===0){
      k.cyl('stone',3.6,2.76,7,mat4(x,33.4,z),'#646174',8);
      k.cyl('glass',2.7,2.7,2.2,mat4(x,37.84,z),trim,8);
      k.cyl('iron',4,.16,5.7,mat4(x,41.68,z),teal,8);
      k.cyl('snow',3.9,.21,5.7,mat4(x,42,z),trim,8);
      for(let j=0;j<8;j++)k.box('wood',.32,2.4,.32,mat4(x+2.72*Math.sin(j*TAU/8),37.84,z+2.72*Math.cos(j*TAU/8)),timber);
    }
    if(!i)continue;
    for(let j=0;j<17;j++){
      const a=Math.PI*(j+.5)/17,u=x-12+10.69*Math.cos(a),v=15+10.69*Math.sin(a);
      k.box('block',2.58,2.25,5.3,mat4(u,v,z,0,0,a),r()>.5?'#928278':'#ae9e88');
      if(j%2)k.cyl('ice',.04,.34,1+r()*2,mat4(u,v-1.82,z+2.39),'#a5dbf2',5);
    }
    // 拱腹兩端的石牆沿圓弧收口。
    const wall=new T.Shape();
    wall.moveTo(-10.9,27);wall.lineTo(-10.9,15);
    for(let j=0;j<=20;j++){
      const a=Math.PI*(1-j/20);
      wall.lineTo(10.9*Math.cos(a),15+10.9*Math.sin(a));
    }
    wall.lineTo(10.9,27);wall.closePath();
    k.add('stone',new T.ExtrudeGeometry(wall,{depth:4.53,bevelEnabled:false}),mat4(x-12,0,z-2.265),'#756e67');
    k.box('stone',24,3.65,4.81,mat4(x-12,28.05,z),'#756f71');
    k.box('snow',24,.44,5.2,mat4(x-12,30.08,z),trim);
    for(const s of [-1,1]){
      k.box('wood',24,.25,.25,mat4(x-12,31.86,z+s*2.26),timber);
      for(let j=1;j<8;j++)k.box('stone',.48,1.9,.48,mat4(x-3*j,30.95,z+s*2.26),'#aa9485');
    }
  }
}

// 把建築腳下、樹根及橋墩的遮蔽烘入地形共用頂點。低細節地形直接重用該屬性。
export function contact(W){
  const {position,splat,shade}=W.terrainMesh.children[0].geometry.attributes;
  const n=Math.round(Math.sqrt(position.count)), step=position.getX(1)-position.getX(0);
  function mark(x,z,r,dark,paved=0){
    const u=(x-position.getX(0))/step,v=(z-position.getZ(0))/step,b=r/step;
    for(let i=Math.max(0,Math.ceil(u-b));i<=Math.min(n-1,u+b);i++)
      for(let j=Math.max(0,Math.ceil(v-b));j<=Math.min(n-1,v+b);j++){
        const w=Math.max(0,1-((i-u)**2+(j-v)**2)/(b*b)),index=j*n+i;
        shade.setX(index,Math.max(shade.getX(index),dark*w*w));
        if(paved)splat.setZ(index,Math.max(splat.getZ(index),paved*w));
      }
  }
  for(const [x,z] of W.trees)mark(x,z,5.8,.43);
  for(const [x,z] of piers)mark(x,z,8,.68);
  for(const [x,z,angle,w,d] of W.lots){
    mark(x,z,Math.max(w,d)*1.17,.69);
    mark(x+2,z-2,Math.max(w,d),.52);
  }
  for(const [x,z,yaw] of districts.flat()){
    for(let j=0;j<4;j++)mark(x+Math.sin(yaw)*(4+j*3),z+Math.cos(yaw)*(4+j*3),5.8,0,.87-j*.11);
  }
}

function garden(W,k,x,z,yaw,index){
  const r=rng(index*119+420),c=Math.cos(yaw),s=Math.sin(yaw);
  const at=(a,b,fn)=>{
    const u=x+c*a+s*b,v=z-s*a+c*b;
    k.at(mat4(u,W.ground(u,v),v,0,yaw),fn);
  };
  // 雪道兩側的繩燈、劈柴架與矮籬。沿小路一側留出通口。
  at(-3.43,5.45,()=>{
    k.cyl('wood',.14,.11,2.84,mat4(0,1.3,0),timber,7);
    k.box('wood',1.18,.14,.17,mat4(.31,2.63,0),timber);
    k.beam('iron',[0,1.92,0],[.54,2.6,0],.08,.08,brass);
    k.lantern(.78,2.21,0,1.42);
    k.box('snow',1.24,.16,.25,mat4(.31,2.77,0),trim);
  });
  at(2.99,4.32,()=>{
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)
      k.cyl('wood',.16,.16,1.23,mat4((i-1.5)*.32,.1+j*.31,r()*.16,Math.PI/2),i%2?'#a87955':'#815639',6);
    k.add('snow',snowSlab(1.48,1.45,.23,index,4,4),mat4(0,.86,0));
  });
  for(let i=0;i<3;i++){
    const b=5.32+i*1.67;
    at(3.52,b,()=>{
      k.box('wood',.18,1.66,.18,mat4(0,.55,0),timber);
      k.box('snow',.27,.19,.27,mat4(0,1.39,0),trim);
      if(i===2)return;
      const dy=W.ground(x+c*3.52+s*(b+1.67),z-s*3.52+c*(b+1.67))-W.ground(x+c*3.52+s*b,z-s*3.52+c*b);
      for(const h of [.5,1.07])k.beam('wood',[0,h,0],[0,h+dy,1.67],.12,.16,'#906944');
      k.beam('snow',[0,1.18,0],[0,1.18+dy,1.67],.16,.1,trim);
    });
  }
}
