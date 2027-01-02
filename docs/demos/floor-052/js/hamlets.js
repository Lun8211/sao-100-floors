// 路邊八個小村的房子和中央那件東西。房屋、攤位、燈用懸穀城原有的零件，中央的東西一村一件
import * as T from 'three';
import {mat4 as M,heapGeo,sackGeo} from './build.js';
import {granary,stall,barrel,crate,sheaf} from './street.js';
import {lantern} from './city.js';
import {hamlets,fromHamlet,road} from './land.js';
import {TAU,rng} from './util.js';
const oak='#6f5640',pale='#a08a6c',stone='#a1978a',iron='#777a82',brass='#c9a24e',red='#a5382c',cream='#ffe7ac';
// 房子站在路的兩側；有別條路穿過的位置就空下來
const SEATS=[[-15,-27],[15.5,-25],[-16,-6.5],[16,-5],[-15.5,14],[15,16],[-15,33],[16,35]];
const cache=new Map();
export function plots(h){
 if(cache.has(h.id))return cache.get(h.id);const n=hamlets.indexOf(h),L=[];
 SEATS.forEach(([x,z],j)=>{const [u,v]=fromHamlet(h,x,z);if(road(u,v).d<8.4)return;L.push({x,z,a:-Math.sign(x)*Math.PI/2,j,floors:1+(n+j*2)%3,pal:n+j,gable:['step','bell','plain'][(n+j)%3]})});
 const S=[];for(const [x,z] of [[-6.6,-14],[6.6,6],[-6.6,22],[6.6,-15]]){const [u,v]=fromHamlet(h,x,z);if(S.length<2&&road(u,v).d>5.4)S.push({x,z,a:-Math.sign(x)*Math.PI/2})}
 // 中央的東西放在路邊，不擋路
 let c=[8.5,1];for(const q of [[8.5,1],[-8.5,1],[8.5,-1],[9,-9],[-9,-9],[0,9]]){const [u,v]=fromHamlet(h,...q);if(road(u,v).d>6.6){c=q;break}}
 const o={houses:L.filter(p=>Math.hypot(p.x-c[0],p.z-c[1])>9.5),stalls:S,c};cache.set(h.id,o);return o
}
// 碰撞：[x, z, 寬, 深, 轉角]，寬 0 就是圓柱 [x, z, 0, 半徑]
export function BLOCKS(h){const p=plots(h);return [...p.houses.map(q=>[q.x,q.z,7.1,8.2,q.a]),...p.stalls.map(q=>[q.x,q.z,3.6,2.3,q.a]),[p.c[0],p.c[1],0,2.1]]}
const CENTER=[
 k=>{ // 半只大糧斗，倒過來當集水槽
  k.cyl('wood',1.2,2.3,2.1,M(0,1.5,0),'#8d7354',12,true);k.cyl('wood',1.15,1.2,.14,M(0,.5,0),oak,12);for(const y of [.8,1.6,2.45])k.add('iron',new T.TorusGeometry(1.35+y*.36,.06,5,20),M(0,y,0,Math.PI/2),iron);for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;k.beam('wood',[Math.sin(a)*2.2,0,Math.cos(a)*2.2],[Math.sin(a)*1.7,1.5,Math.cos(a)*1.7],.18,.18,oak)}k.cyl('glass',2.1,2.1,.05,M(0,2.2,0),'#9fc0c8',14)},
 k=>{ // 水尺和小水車
  k.box('stone',1.1,.6,1.1,M(0,.2,0),stone);k.box('wood',.34,6,.34,M(0,3.2,0),pale);for(let i=0;i<14;i++)k.box('plain',.36,.05,i%5?.2:.42,M(.01,.9+i*.36,.1),i%5?'#3a4a52':red);k.at(M(1.7,1.5,0),q=>{for(let i=0;i<10;i++)q.at(M(0,0,0,0,0,i*TAU/10),b=>{b.box('wood',.08,1.3,.09,M(0,.65,0),oak);b.box('wood',.5,.34,.8,M(0,1.3,0),pale)});q.add('wood',new T.TorusGeometry(1.15,.06,5,18),null,oak)});lantern(k,0,6.3,0,1.6)},
 k=>{ // 三只大輪子立成的門
  for(const [x,y,r,z] of [[-1.5,1.5,1.5,0],[1.5,1.5,1.5,0],[0,3.9,1.15,.05]])k.at(M(x,y,z),q=>{q.add('wood',new T.TorusGeometry(r,.13,6,22),null,oak);q.add('iron',new T.TorusGeometry(r+.1,.05,5,22),null,iron);for(let i=0;i<8;i++)q.box('wood',.09,r,.1,M(Math.sin(i*TAU/8)*r/2,Math.cos(i*TAU/8)*r/2,0,0,0,-i*TAU/8),pale);q.cyl('iron',.2,.2,.3,M(0,0,0,Math.PI/2),'#5d6068',10)});lantern(k,0,5.4,0,1.3)},
 k=>{ // 大石臼
  k.cyl('stone',1.25,1.9,1.5,M(0,.75,0),stone,12);k.cyl('stone',1.95,1.95,.24,M(0,1.55,0),'#b9ae9f',14);k.cyl('grain',1.4,1.3,.1,M(0,1.58,0),'#d6a653',12);for(const s of [-1,1])k.beam('wood',[s*2,0,-1.4],[s*.7,4.6,-.4],.17,.17,oak);k.beam('wood',[-1,4.5,-.4],[1,4.5,-.4],.16,.16,oak);k.beam('wood',[0,4.4,-.4],[0,1.7,0],.16,.16,pale,8);k.cyl('stone',.36,.3,1.1,M(0,1.9,0),'#8d8478',10)},
 k=>{ // 罩子朝下的燈
  k.box('stone',1.5,.5,1.5,M(0,.2,0),stone);k.cyl('wood',.24,.15,6.2,M(0,3.2,0),oak,8);k.beam('wood',[0,6,0],[1.5,6.4,0],.14,.16,oak);k.add('iron',new T.ConeGeometry(.85,.9,10,1,true),M(1.5,5.6,0),'#4c5058');k.cyl('glow',.3,.34,.24,M(1.5,5.3,0),'#ffcf86',10);for(let i=0;i<5;i++)k.box('cloth',.3,.5,.03,M(-.1+i*.34,5.6+i*.05,.02),i%2?red:'#e7d6b4')},
 k=>{ // 銅鈴架
  for(const s of [-1,1])k.box('wood',.26,4.4,.26,M(s*1.7,2.2,0),oak);k.box('wood',4.2,.26,.34,M(0,4.45,0),pale);for(let i=0;i<5;i++){const x=-1.3+i*.65,r=.2+.05*i;k.box('iron',.03,.5,.03,M(x,4.1,0),iron);k.cyl('brass',r,r*.4,r*1.9,M(x,3.7-i*.06,0),brass,12);k.add('iron',new T.SphereGeometry(.06,6,5),M(x,3.4-i*.1,0),'#444')}k.box('stone',4.4,.3,1,M(0,.1,0),stone)},
 k=>{ // 一整根橫梁的大秤
  k.cyl('stone',1.7,.9,2.2,M(0,1.1,0),stone,8);k.box('brass',.5,.7,.5,M(0,2.5,0),brass);k.box('wood',9.4,.4,.5,M(0,3,0,0,0,.03),pale);for(const s of [-1,1]){for(const a of [-1,1])k.beam('iron',[s*4.4,3+s*.13,0],[s*4.4+a*.7,1.3+s*.13,0],.04,.04,iron);k.cyl('brass',.9,.95,.16,M(s*4.4,1.25+s*.13,0),brass,14);k.add('grain',heapGeo(.7,.36,s+3,12,4),M(s*4.4,1.34+s*.13,0),'#d6a653')}lantern(k,0,3.7,0,1.5)},
 k=>{ // 水門和絞盤
  for(const s of [-1,1])k.box('stone',.9,3.4,1.1,M(s*1.7,1.5,0),stone);k.box('boards',2.5,1.9,.18,M(0,1.9,0),oak);k.box('wood',4.4,.3,.5,M(0,3.3,0),pale);k.cyl('wood',.24,.24,3,M(0,3.9,0,0,0,Math.PI/2),pale,10);for(const s of [-1,1])for(let i=0;i<6;i++)k.box('wood',.07,1.2,.07,M(s*1.6,3.9,0,i*Math.PI/6),oak);for(const s of [-.6,.6])k.beam('iron',[s,3.8,.1],[s,2.8,.1],.05,.05,iron,6)}
];
export function buildHamlet(Kit,h){const s=hamletSteps(Kit,h);let r;do{r=s.next()}while(!r.done);return r.value}
// 一步蓋一間，走近的時候分幾格做完，畫面才不會頓
export function* hamletSteps(Kit,h){
 const k=new Kit(),n=hamlets.indexOf(h),p=plots(h),r=rng(900+n);
 for(const q of p.houses){k.at(M(q.x,0,q.z,0,q.a),()=>{granary(k,{floors:q.floors,seed:700+n*10+q.j,pal:q.pal,gable:q.gable});barrel(k,2.45,0,4.7);if(q.j%2)crate(k,1.6,0,4.9,.74);lantern(k,-2,2.8,4.48,1.5)});yield}
 p.stalls.forEach((q,j)=>k.at(M(q.x,0,q.z,0,q.a),()=>stall(k,{kind:(n+j)%3,c:['#7c2b2b','#388480','#a7672c','#4e5f8a'][(n+j)%4],seed:800+n*3+j})));
 yield;
 k.at(M(p.c[0],0,p.c[1],0,-Math.sign(p.c[0])*Math.PI/2),()=>CENTER[n](k));
 // 村口的牌子、麥束、糧袋
 for(const s of [-1,1]){const z=s*41;k.box('wood',.18,3.1,.18,M(5.2*s,1.5,z),oak);k.box('boards',2.1,.52,.1,M(5.2*s,2.6,z),pale);k.box('plain',1.6,.08,.03,M(5.2*s,2.6,z+s*.07),'#4a3a2c');lantern(k,5.2*s+1.3,2.9,z,1.2)}
 for(let i=0;i<9;i++){const a=r()*TAU,d=18+r()*20,x=Math.sin(a)*d,z=Math.cos(a)*d,[u,v]=fromHamlet(h,x,z);if(road(u,v).d<5||p.houses.some(q=>Math.hypot(q.x-x,q.z-z)<7))continue;i%3?sheaf(k,x,0,z):k.add('cloth',sackGeo(i+2),M(x,.2,z,0,a,0,1.1),'#b59a6c')}
 yield;
 // 橫過街上的小旗
 for(const z of [-18,10])for(let i=0;i<9;i++){const t=i/8,x=-9+18*t,y=5-1.1*Math.sin(t*Math.PI);k.box('cloth',.34,.5,.03,M(x,y-.3,z),[red,cream,'#388480'][i%3]);if(i)k.beam('iron',[x-2.25,5-1.1*Math.sin((t-.125)*Math.PI),z],[x,y,z],.02,.02,iron)}
 return k
}
