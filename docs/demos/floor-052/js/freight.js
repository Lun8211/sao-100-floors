// 麥路外倉。每排屋舍各自合批，只有受風的葉輪每幀轉動。
import {Kit,mat4 as M} from './build.js';
import {granary,barrel,crate} from './street.js';
import {seals,bins,nodes,stations} from './ledger.js';
import {rng} from './util.js';
const rows=[
 [-169,72,0,[-1,0,1]],[-149,147,Math.PI,[-1,0,1,2]],
 [126,139,Math.PI,[-2,-1,0,1,2]],[-162,-85,0,[-1,0,1,2]],[87,-132,0,[-1,0,1,2]]
];
const mills=[[-142,74],[165,115]];
const plots=rows.flatMap(([x,z,,lots])=>lots.map(n=>[x+n*11,z])).concat(mills);
const spots=[...nodes,...Object.values(stations)];
export const reserved=(x,z)=>plots.some(([a,b])=>Math.abs(x-a)<5.3&&Math.abs(z-b)<5.3)||spots.some(p=>Math.hypot(x-p.x,z-p.z)<2.3);
const gold='#e5b454',oak='#633e2c',wine='#ac3540',jade='#188486';
export function mill(W,g,k,x,z,i){
  const y=W.ground(x,z);
  k.at(M(x,y,z),()=>{
    k.cyl('stone',4.4,3.6,8,M(0,1,0),'#b5a793',12);
    k.cyl('plaster',3.6,2.6,10,M(0,10,0),'#efd6a6',12);
    k.cyl('slate',3.8,.2,5,M(0,17.5,0),i?jade:wine,12);
    for(const h of [5,10,15])k.cyl('wood',4.4-h*.1,4.4-h*.1,.45,M(0,h,0),oak,12);
    for(let j=0;j<12;j++)k.at(M(0,0,0,0,j*Math.PI/6),()=>{
      k.beam('wood',[0,5,3.55],[0,15,2.6],.21,.22,oak);
      k.box('glass',.65,1.55,.2,M(.73,7.6,3.19,-.1),'#ffcf74');
    });
    k.cyl('brass',.4,.4,5,M(0,12,2,Math.PI/2),gold,12);
  });
  W.col.circle(x,z,4.1);
  const b=new Kit();
  for(let j=0;j<6;j++)b.at(M(0,0,0,0,0,j*Math.PI/3),()=>{
    b.box('wood',.25,9,.27,M(0,4.5,0),oak);
    for(let a=0;a<6;a++){
      b.box('cloth',1.65,.97,.08,M(.87,3.35+a,0,0,.21),a===4?(i?jade:wine):'#fff0bb');
      b.box('wood',1.98,.08,.12,M(.87,3.85+a,.07,0,.21),oak);
    }
    b.beam('brass',[0,2,0],[1.7,3,-.1],.09,.1,gold);
  });
  b.cyl('brass',1,.52,.84,M(0,0,.36,Math.PI/2),gold,16);
  const hub=b.build(W.mats,{cast:false});hub.position.set(x,y+12,z+4.5);g.add(hub);
  W.anim.push(dt=>hub.rotation.z-=dt*(.24+W.gust*.5));
}
export function buildFreight(W,g,smoke,lantern){
  let id=0;
  for(const [a,z,r,lots] of rows){
    const k=new Kit();k.smoke=smoke;
    for(const n of lots){
      const x=a+11*n,y=W.ground(x,z),i=id++;
      k.at(M(x,y,z,0,r),()=>{
        k.box('stone',7.6,4,7.6,M(0,-1.88,0),'#978778');
        granary(k,{w:7,d:7,floors:1+i%3,seed:81+i,pal:i,gable:['step','bell','plain'][i%3]});
        barrel(k,2,0,4,.86);crate(k,2.8,0,4,.7);
        lantern(k,-2,2.6,4,1.28);
      });
      W.col.box(x,z,7.6,7.6,r,18);
      W.halo.push([x-2*Math.cos(r),y+2.6,z+4*Math.cos(r),1.15]);
    }
    g.add(k.build(W.mats,{still:true}));
  }
  const k=new Kit();
  mills.forEach(([x,z],i)=>mill(W,g,k,x,z,i));
  for(const p of [...seals,...bins]){
    const {x,z,mat}=p,y=W.floorY(x,z),h=mat?1.56:2.13;
    k.at(M(x,y,z),()=>{
      if(mat){
        crate(k,0,0,0);
        for(const a of [-.3,.3])k.box('cloth',.13,1.05,1.05,M(a,.51,0),jade);
      }else{
        k.cyl('stone',.39,.28,.6,M(0,.08,0),'#c6b69c',8);
        k.box('wood',.16,1.75,.16,M(0,.94,0),oak);
        k.box('cloth',.59,.85,.1,M(0,1.14,0),wine);
        k.box('brass',.78,.08,.16,M(0,1.56,0),gold);
      }
      for(const a of [0,Math.PI/2])k.at(M(0,h,0,0,a,Math.PI/4),()=>{
        for(const s of [-.3,.3]){
          k.box('brass',.66,.06,.06,M(0,s,0),gold);
          k.box('brass',.06,.66,.06,M(s,0,0),gold);
        }
      });
      k.box('glow',.26,.26,.26,M(0,h,0,.65,0,.78),mat?'#58ffed':'#ffd050');
    });
    W.halo.push([x,y+h,z,.86]);
  }
  // 採集點：一眼看得出是什麼材料，上方掛同一種菱形標記
  const r=rng(5307),mark=(h,color)=>{for(const a of [0,Math.PI/2])k.at(M(0,h,0,0,a,Math.PI/4),()=>{for(const s of [-.24,.24]){k.box('brass',.54,.05,.05,M(0,s,0),gold);k.box('brass',.05,.54,.05,M(s,0,0),gold);}});k.box('glow',.2,.2,.2,M(0,h,0,.65,0,.78),color);};
  for(const {x,z,mat} of nodes){const y=W.floorY(x,z);k.at(M(x,y,z,0,r()*6),()=>{
    if(mat==='awn'){for(let i=0;i<26;i++){const a=r()*6.283,t=.08+r()*.18;k.beam('grain',[Math.sin(a)*t*1.8,0,Math.cos(a)*t*1.8],[Math.sin(a)*(t+.28*r()),1.15+r()*.3,Math.cos(a)*(t+.28*r())],.035,.05,i%3?'#d8ab4c':'#b98a35');}k.cyl('cloth',.27,.27,.13,M(0,.55,0),wine,10);mark(1.95,'#ffd050');}
    else if(mat==='gum'){k.cyl('wood',.36,.27,1.15,M(0,.5,0),oak,9);k.cyl('wood',.24,.25,.05,M(0,1.09,0),'#c79a63',9);for(let i=0;i<5;i++){const a=i*.5-.9;k.box('glow',.11,.16+.12*r(),.1,M(Math.sin(a)*.33,.45+r()*.4,Math.cos(a)*.33,0,a),'#c9701c');}k.cyl('iron',.16,.12,.2,M(0,.16,.5),'#6d7078',10);mark(1.75,'#ff9a3c');}
    else{for(let i=0;i<6;i++){const a=i*1.05+r(),d=i?.42:0,s=i?.26+r()*.2:.6;k.box('stone',s*1.3,s,s*1.1,M(Math.sin(a)*d,s*.35,Math.cos(a)*d,r()*.6,r()*3,r()*.5),i%2?'#8b8378':'#a39786');}for(let i=0;i<9;i++){const a=r()*6.283,d=.25+r()*.4;k.box('brass',.10,.07,.09,M(Math.sin(a)*d,.22+r()*.32,Math.cos(a)*d,r(),r(),r()),'#d08a3a');}mark(1.45,'#7fe0c8');}
  });W.halo.push([x,y+1.6,z,.6]);}
  // 委託站點：帶篷的木牌、一只箱子和一盞燈
  for(const {x,z} of Object.values(stations)){const y=W.floorY(x,z);k.at(M(x,y,z,0,Math.atan2(-x,40-z)*.0),()=>{
    for(const a of [-.62,.62])k.box('wood',.13,2.0,.13,M(a,1,0),oak);k.box('wood',1.36,.86,.07,M(0,1.22,0),'#8a6242');k.box('cloth',.5,.6,.03,M(-.27,1.25,.05),'#f0e2bd');k.box('cloth',.42,.36,.03,M(.32,1.33,.05,0,0,.08),'#e4cf9b');k.box('brass',.07,.07,.04,M(-.27,1.52,.07),gold);
    for(const s of [-1,1])k.box('slate',1.7,.07,.46,M(0,2.06,s*.19,s*.55,0),jade);crate(k,1.05,0,.1,.62);lantern(k,-.78,1.72,.12,.8);
  });W.col.box(x,z,1.4,.3,0,4);W.halo.push([x-.78,y+1.72,z+.12,.95]);}
  // 委託裡那棵被風劈開的樹：兩半樹幹各自往外倒，中間用麻繩纏住
  {const {x,z}=stations.graft,tz=z-2.7,y=W.floorY(x,tz);k.at(M(x,y-.2,tz),()=>{
    for(const s of [-1,1]){const p=[[s*.16,0,0],[s*.24,1.5,0],[s*.85,3.2,.1],[s*1.55,4.9,-.1]];for(let i=0;i<3;i++)k.beam('wood',p[i],p[i+1],.42-i*.1,.44-i*.1,'#6a5140');
      for(let i=0;i<7;i++){const t=.35+i*.1,q=[s*(.5+t*1.05),2.1+t*2.7,0],a=i*2.4;k.beam('wood',q,[q[0]+s*(.5+.4*r()),q[1]+.7+.6*r(),Math.sin(a)*1.1],.10,.10,'#6a5140');for(let j=0;j<12;j++)k.box('cloth',.20,.012,.12,M(q[0]+s*(.3+.7*r()),q[1]+.4+.9*r(),Math.sin(a)*1.1*r()+(r()-.5)*.5,r()*3,r()*3,r()*3),['#b5742a','#c9912f','#94501f'][j%3]);}}
    for(let i=0;i<7;i++)k.cyl('cloth',.44,.44,.07,M(0,.85+i*.11,0,.06*(i%2?1:-1)),'#d8c08c',12);k.box('plain',.24,.15,.04,M(0,1.75,.24,0,0,.1),'#c9a266');
  });W.col.circle(x,tz,.6,5);}
  g.add(k.build(W.mats,{still:true}));
}
