// 整層地圖（做法沿用第 29 層 v0.55）：底圖由 land.js 的高度現算，跟走的地面是同一份；路、路站、八區和自己的位置都畫在上面
import { pen } from './lang.js';
import {FLOOR_R,CORE,regions,stops,hamlets,sights,roads,landH,stony,ryeL,gully,RIVER} from './land.js';
import {seas} from './routes.js';
const S=900,K=S/(FLOOR_R*2+260),MX=800,MZ=-906,tint=['#e8c98a','#b9cf9a','#d9a98a','#cf9a78','#b9b4a6','#9dbf9f','#b3a8ac','#e6c676'];
const circle=(c,x,y,r,f,e,w=3)=>{c.beginPath();c.arc(x,y,r,0,7);if(f){c.fillStyle=f;c.fill()}if(e){c.strokeStyle=e;c.lineWidth=w;c.stroke()}};
export const at=(x,z)=>[S/2+(x-MX)*K,S/2+(z-MZ)*K];
function paper(){
 const n=225,q=document.createElement('canvas');q.width=q.height=n;const x=pen(q.getContext('2d')),im=x.createImageData(n,n),st=S/n/K,H=new Float32Array(n*n),P=i=>(i+.5-n/2)*st;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)H[j*n+i]=Math.hypot(P(i),P(j))<FLOOR_R?landH(P(i)+MX,P(j)+MZ):0;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const r=Math.hypot(P(i),P(j)),a=P(i)+MX,b=P(j)+MZ,k=j*n+i,o=k*4;if(r>=FLOOR_R){im.data[o+3]=0;continue}
  const dx=H[k]-(H[k-1]??H[k]),dz=H[k]-(H[k-n]??H[k]),v=Math.max(.62,Math.min(1.25,1+(dx+dz)*.014)),g=stony(a,b),y=ryeL(a,b);let c=[206,186,138];c=c.map((e,t)=>e+([228,190,104][t]-e)*y);c=c.map((e,t)=>e+([176,166,150][t]-e)*g);if(H[k]<RIVER+4&&gully(a,b)<0)c=[104,132,142];im.data.set([c[0]*v,c[1]*v,c[2]*v,255],o)}
 x.putImageData(im,0,0);
 const c=document.createElement('canvas');c.width=c.height=S;const y=pen(c.getContext('2d'));circle(y,S/2,S/2,FLOOR_R*K+6,'#4a4038');y.drawImage(q,0,0,S,S);circle(y,S/2,S/2,FLOOR_R*K+3,null,'#9a8d7c',8);
 regions.forEach(r=>{const [u,v]=at(r.x,r.z);circle(y,u,v,270*K,tint[r.i],'#6e5f4a',2)});{const [u,v]=at(CORE.x,CORE.z);circle(y,u,v,CORE.r*K,'#cfae76','#6e5f4a',2)}
 y.lineJoin=y.lineCap='round';for(const [w,col] of [[7,'#6b5844'],[4,'#fbeec6']]){y.lineWidth=w;y.strokeStyle=col;for(const {line} of roads()){y.beginPath();line.forEach(([a,,b],i)=>{const p=at(a,b);i?y.lineTo(...p):y.moveTo(...p)});y.stroke()}}
 return c
}
export function floorMap(ui,h,{pick=()=>{},onPlace=()=>{}}={}){
 const g=ui.G,W=g.wild,board=h('canvas',{width:S,height:S,id:'floormap','aria-label':'整層地圖，拖曳移動，點標記看怎麼去'}),c=pen(board.getContext('2d')),base=ui.floorPaper||=paper();
 let zoom=1,dx=0,dz=0,pins=[],sel=null;const o=g.place==='reach'?regions[g.crossing.i]:null,me=o?{x:g.p.p.x+o.x,z:g.p.p.z+o.z}:g.place==='field'?g.p.p:{x:0,z:-150};
 const pos=(x,z)=>{const [u,v]=at(x,z);return [S/2+(u-S/2)*zoom+dx,S/2+(v-S/2)*zoom+dz]};
 const text=(t,x,y,f)=>{c.font='700 '+f+'px system-ui,sans-serif';c.textAlign='center';c.lineWidth=7;c.strokeStyle='#2b2018';c.strokeText(t,x,y);c.fillStyle='#fff';c.fillText(t,x,y)};
 function draw(){
  c.fillStyle='#2a241f';c.fillRect(0,0,S,S);c.drawImage(base,S/2-S/2*zoom+dx,S/2-S/2*zoom+dz,S*zoom,S*zoom);pins=[];
  const G=W.goal;
  for(const s of stops){const [x,y]=pos(s.x,s.z),on=!!W.seen[s.id];pins.push({x,y,id:s.id,s});circle(c,x,y,zoom>1.5?13:9,on?'#ffcf6b':'#dfe6ea','#22394a',4);if(zoom>1.7)text(s.zh,x,y-20,26)}
  for(const s of sights){const [x,y]=pos(s.x,s.z),r=zoom>1.5?11:8;pins.push({x,y,id:s.id,s});c.fillStyle=W.seen[s.id]?'#ffcf6b':'#dfe6ea';c.strokeStyle='#22394a';c.lineWidth=3;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();c.fill();c.stroke();if(zoom>2)text(s.zh,x,y-18,24)}
  for(const s of hamlets){const [x,y]=pos(s.x,s.z);pins.push({x,y,id:s.id,s});c.fillStyle=W.seen[s.id]?'#ffcf6b':'#e9dcc0';c.strokeStyle='#4a3626';c.lineWidth=4;c.beginPath();c.rect(x-10,y-10,20,20);c.fill();c.stroke();if(zoom>1.25)text(s.zh,x,y+36,26)}
  for(const r of regions){const [x,y]=pos(r.x,r.z);pins.push({x,y,id:'r'+r.i,r});circle(c,x,y,17,g.crossing.s.seen[r.i]?'#e08a3c':'#a89a86','#fff',4);text(seas[r.i][1],x,y+52,34)}
  {const [x,y]=pos(0,60);pins.push({x,y,id:'town'});circle(c,x,y,17,'#b0584a','#fff',4);text('懸穀城',x,y+52,34)}
  if(G){const p=pins.find(p=>p.id===G.id);if(p){c.strokeStyle='#e0402f';c.lineWidth=6;c.beginPath();c.arc(p.x,p.y,28,0,7);c.stroke()}}
  if(sel){const p=pins.find(p=>p.id===sel);if(p)circle(c,p.x,p.y,24,null,'#ffe59a',5)}
  ui.arrow(c,...pos(me.x,me.z),g.place==='field'||o?g.p.yaw:Math.PI,20);
  circle(c,S-54,54,32,'#12283add','#ffdfaa',3);text('北',S-54,64,28);const m=zoom>2.4?500:1000,w=m*K*zoom;c.fillStyle='#12283add';c.fillRect(20,S-66,w+30,48);c.fillStyle='#ffd58a';c.fillRect(35,S-32,w,5);text(m===500?'500 m':'1 km',35+w/2,S-40,22)
 }
 const clampPan=()=>{const m=S/2*(zoom-1)+60;dx=Math.max(-m,Math.min(m,dx));dz=Math.max(-m,Math.min(m,dz))};
 const set=z=>{const q=Math.max(1,Math.min(6,z));dx*=q/zoom;dz*=q/zoom;zoom=q;clampPan();draw()};
 const T=new Map();let moved=false,start,gap0=0;const xy=e=>{const r=board.getBoundingClientRect();return [(e.clientX-r.left)*S/r.width,(e.clientY-r.top)*S/r.height]},gap=()=>{const [a,b]=T.values();return Math.hypot(a[0]-b[0],a[1]-b[1])};
 board.onpointerdown=e=>{board.setPointerCapture?.(e.pointerId);start=xy(e);T.set(e.pointerId,start);moved=T.size>1;if(T.size>1)gap0=gap()};
 board.onpointermove=e=>{const q=T.get(e.pointerId);if(!q)return;const p=xy(e);if(!moved&&Math.hypot(p[0]-start[0],p[1]-start[1])<12)return;moved=true;T.set(e.pointerId,p);if(T.size>1){const n=gap();set(zoom*n/(gap0||n));gap0=n}else{dx+=p[0]-q[0];dz+=p[1]-q[1];clampPan();draw()}};
 board.onpointercancel=e=>T.delete(e.pointerId);
 board.onpointerup=e=>{T.delete(e.pointerId);if(moved)return;const [a,b]=xy(e),q=pins.sort((u,v)=>Math.hypot(u.x-a,u.y-b)-Math.hypot(v.x-a,v.y-b))[0];if(!q||Math.hypot(q.x-a,q.y-b)>60)return;sel=q.id;draw();pick(q.id)};
 board.onwheel=e=>{e.preventDefault();set(zoom*(e.deltaY>0?.8:1.25))};
 draw();
 return {board,draw,zoom:k=>set(zoom*k),home(){const [u,v]=at(me.x,me.z);zoom=3.2;dx=-(u-S/2)*zoom;dz=-(v-S/2)*zoom;clampPan();draw()},select(id){sel=id;draw()}}
}
// 城外的小地圖：只畫附近的路、路站和要去的方向
export function pathRadar(g,c){
 const W=g.wild,p=g.p.p,R=190,k=112/R,N=240;c.fillStyle='#c9b184';c.fillRect(0,0,N,N);const at=(x,z)=>[120+(x-p.x)*k,120+(z-p.z)*k];c.lineJoin=c.lineCap='round';
 for(const r of regions){const [x,y]=at(r.x,r.z);if(Math.hypot(x-120,y-120)<270*k+170)circle(c,x,y,270*k,tint[r.i],'#6e5f4a',3)}{const [x,y]=at(CORE.x,CORE.z);if(Math.hypot(x-120,y-120)<CORE.r*k+170)circle(c,x,y,CORE.r*k,'#b89a66','#6e5f4a',3)}
 for(const [w,col] of [[11,'#6b5844'],[7,'#fbeec6']]){c.lineWidth=w;c.strokeStyle=col;for(const {line} of roads()){c.beginPath();let on=false;for(const [a,,b] of line){if(Math.abs(a-p.x)>R+60||Math.abs(b-p.z)>R+60){on=false;continue}const q=at(a,b);on?c.lineTo(...q):c.moveTo(...q);on=true}c.stroke()}}
 const dot=(o,col,s,clip)=>{let [x,y]=at(o.x,o.z),d=Math.hypot(x-120,y-120);if(d>108){if(!clip)return;x=120+(x-120)*106/d;y=120+(y-120)*106/d}circle(c,x,y,s,col,'#14181d',2.5)};
 for(const s of hamlets)dot(s,W.seen[s.id]?'#ffcf6b':'#fff',11);for(const s of stops)dot(s,W.seen[s.id]?'#ffcf6b':'#fff',8);for(const s of sights)dot(s,W.seen[s.id]?'#ffcf6b':'#dfe6ea',6);for(const q of W.ores||[])if(!(W.took[q.id]>g.playT))dot(q,'#2f8f86',5);g.foes.forEach(f=>f.alive&&dot(f.p,f.aware?'#e0402f':'#a8604f',6));if(g.ally.on)dot(g.ally.p,'#8fd0b0',6);const t=g.target();if(t)dot(t,'#e0402f',10,true);
 g.ui.arrow(c,120,120,g.p.yaw,13);c.fillStyle='#fff';c.font='700 24px Barlow Condensed,sans-serif';c.textAlign='center';c.lineWidth=5;c.strokeStyle='#14181d';c.strokeText('北',120,27);c.fillText('北',120,27)
}
