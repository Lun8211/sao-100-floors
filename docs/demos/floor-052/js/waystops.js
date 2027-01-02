// 路站的樣子：一間用舊糧斗改的避風棚、一盆火、一支指路牌，再放一件只有那裡有的東西
import * as T from 'three';
import {mat4 as M,heapGeo,sackGeo} from './build.js';
import {lantern} from './city.js';
import {sheaf,crate,barrel} from './street.js';
import {TAU} from './util.js';
const oak='#6f5640',pale='#a08a6c',stone='#a1978a',iron='#777a82',brass='#c9a24e',red='#a5382c',cream='#e6d9bd';
const spin=(n,f)=>{for(let i=0;i<n;i++)f(i/n*TAU,i)};
// 碰撞：[x, z, 半徑]，以路站為中心
export const SOLID=[[-3.1,-3.2,.35],[3.1,-3.2,.35],[-3.1,-6,.35],[3.1,-6,.35],[0,-6.1,1.2],[-2,-6.1,1.2],[2,-6.1,1.2],[2.6,-.6,.6],[-4.6,1.4,.3]];
function shelter(k){
 // 剖成一半的木糧斗當屋頂
 for(const s of [-1,1]){k.box('wood',.24,2.9,.24,M(s*3.1,1.45,-3.2),oak);k.box('wood',.24,2.5,.24,M(s*3.1,1.25,-6),oak)}
 for(let i=0;i<9;i++){const t=(i-4)/4,a=t*.95,y=2.35+Math.cos(a)*1.15,z=-4.6+Math.sin(a)*2.1;k.box('boards',6.8,.11,.56,M(0,y,z,a),i%2?'#8d7354':'#7d6349')}
 for(const x of [-3.3,0,3.3])k.add('iron',new T.TorusGeometry(2,.05,5,14,1.95),M(x,2.35,-4.6,0,Math.PI/2,.6,1,.6,1),iron);
 for(let i=0;i<7;i++)k.box('boards',.92,2.3,.08,M(-2.76+i*.92,1.15,-6.12),i%2?'#8d7354':'#7b6250');
 k.box('wood',5.2,.1,.62,M(0,.5,-5.5),pale);for(const x of [-2.2,0,2.2])k.box('wood',.14,.48,.5,M(x,.24,-5.5),oak);lantern(k,0,2.9,-3.4,1.2);
 // 火盆：一只舊秤盤
 spin(3,a=>k.beam('iron',[2.6+Math.sin(a)*.5,0,-.6+Math.cos(a)*.5],[2.6,.66,-.6],.05,.05,iron,6));k.cyl('brass',.34,.6,.3,M(2.6,.74,-.6),brass,14);k.cyl('glow',.5,.42,.1,M(2.6,.9,-.6),'#ff9a4a',12);spin(5,a=>k.cyl('wood',.05,.05,.6,M(2.6+Math.sin(a)*.14,.96,-.6+Math.cos(a)*.14,1.1,a),'#3a2a20',6));
 k.cyl('wood',.13,.1,3.1,M(-4.6,1.5,1.4),oak,8);k.cyl('brass',.16,.05,.22,M(-4.6,3.15,1.4),brass,8)
}
const sign=(k,a,i)=>k.at(M(-4.6,2.7-i*.42,1.4,0,a),q=>{q.box('boards',.07,.3,1.25,M(0,0,.62),i%2?'#a08a6c':'#b39b78');q.add('boards',new T.ConeGeometry(.21,.3,4).rotateX(Math.PI/2),M(0,0,1.36,0,0,Math.PI/4,.25,1,1),'#b39b78');q.box('plain',.075,.05,.8,M(0,.02,.6),'#4a3a2c')});
const EXTRA={
 shade:k=>{k.box('block',4.4,.3,2.6,M(-4.6,.1,-2.6,0,.2),stone);for(let i=0;i<7;i++)k.box('plain',.07,.04,2.3,M(-6.4+i*.6,.27,-2.6,0,.2),i===6?'#f0c060':'#5b5148');k.box('iron',.08,1.5,.5,M(-2.7,.9,-2.6,0,.2),iron)},
 scale:k=>{k.box('stone',1.2,.5,1.2,M(-4.6,.2,-2.8),stone);k.cyl('brass',.14,.1,2.6,M(-4.6,1.6,-2.8),brass,10);k.box('brass',3.6,.14,.16,M(-4.6,2.9,-2.8),brass);for(const s of [-1,1])for(const a of [-1,0,1])k.beam('iron',[-4.6+s*1.7,2.9,-2.8],[-4.6+s*1.7+a*.3,2.1,-2.8+(a?0:.3)],.02,.02,iron)},
 sail:k=>{for(const s of [-1,1])k.box('wood',.18,4,.18,M(-4.8+s*1.9,2,-2.8),oak);k.box('wood',4.1,.16,.16,M(-4.8,3.9,-2.8),pale);for(let i=0;i<12;i++)k.box('cloth',1.1,.95,.04,M(-6.1+(i%3)*1.25+(i*7%3)*.06,3.2-Math.floor(i/3)*.82,-2.8+(i%2)*.03,0,0,(i%5-2)*.03),['#d9c9a4','#c8b78f','#388480','#b9a57d',red][i*3%5])},
 hub:k=>{for(let j=0;j<4;j++)for(let i=0;i<4-j;i++)k.at(M(-5.9+i*.85+j*.42,.4+j*.72,-2.9,Math.PI/2),q=>{q.cyl('wood',.36,.36,.62,null,j%2?oak:pale,10);q.add('iron',new T.TorusGeometry(.36,.05,5,14),M(0,.2,0,Math.PI/2),iron);q.cyl('iron',.1,.1,.7,null,'#4f5258',8)})},
 brick:k=>{for(let j=0;j<5;j++)for(let i=0;i<7;i++)k.box('brick',.5,.2,.28,M(-6.6+i*.62,.12,-4.3+j*.5),(i*3+j)%4?'#b65e3f':'#c9805a');for(let i=0;i<14;i++)k.box('brick',.5,.2,.28,M(-2.6,.12+Math.floor(i/2)*.21,-3.1+(i%2)*.32),'#a74833');k.box('cloth',4.4,.03,2.7,M(-4.75,.02,-3.3),'#b9a06a')},
 listen:k=>{k.add('stone',new T.DodecahedronGeometry(1,1),M(-4.9,1,-2.9,.1,.3,.1,1,1.5,.8),stone);k.add('stone',new T.DodecahedronGeometry(1,1),M(-3.4,.7,-3.2,.2,1,0,.8,1,.7),'#8d8478');k.add('stone',new T.DodecahedronGeometry(1,1),M(-4.1,2.1,-3,.3,.7,.3,1.2,.6,.9),'#b0a596');k.cyl('brass',.34,.1,.6,M(-4.3,1.1,-2.05,Math.PI/2),brass,12)},
 watch:k=>{k.box('boards',4.2,.2,3.2,M(-4.8,1.1,-3),pale);for(const a of [-1,1])for(const b of [-1,1])k.box('wood',.2,1.2,.2,M(-4.8+a*1.9,.5,-3+b*1.4),oak);for(let i=0;i<9;i++){k.box('wood',.08,1,.08,M(-6.8+i*.5,1.7,-4.5),oak);if(i%2)k.cyl('brass',.08,.05,.14,M(-6.8+i*.5,1.9,-4.4),brass,8)}k.box('wood',4.2,.09,.12,M(-4.8,2.2,-4.5),pale);k.beam('brass',[-4.8,1.3,-3.6],[-4.8,2.5,-3.6],.06,.06,brass,8);k.cyl('brass',.16,.1,1,M(-4.8,2.6,-3.8,1.3),brass,10)},
 lamp:k=>{k.cyl('wood',.2,.12,5.4,M(-4.6,2.7,-2.8),oak,8);k.beam('wood',[-4.6,5.1,-2.8],[-3.5,5.4,-2.8],.1,.12,oak);lantern(k,-3.5,4.8,-2.8,2.4);k.box('brass',.5,.5,.04,M(-4.6,1.9,-2.6),brass);k.box('plain',.24,.05,.02,M(-4.6,2,-2.57),'#3a2c1c');k.box('plain',.05,.28,.02,M(-4.5,1.88,-2.57,0,0,-.25),'#3a2c1c')},
 bucket:k=>{k.cyl('iron',1.5,1.05,1.7,M(-4.6,.9,-3),'#8a6a52',10);for(const y of [.2,1.1])k.add('iron',new T.TorusGeometry(1.5-y*.25,.07,5,18),M(-4.6,y+.1,-3,Math.PI/2),iron);k.add('grain',heapGeo(1.3,.24,4,12,4),M(-3.4,.02,-1.8),'#d6b066');k.beam('iron',[-5.7,.4,-3],[-4.6,2.6,-3],.05,.05,iron,6);k.beam('iron',[-3.5,.4,-3],[-4.6,2.6,-3],.05,.05,iron,6)},
 field:k=>{for(let j=0;j<5;j++)for(let i=0;i<7;i++){const s=i<3?.55:1;k.beam('plain',[-7+i*.6,0,-4.4+j*.6],[-6.95+i*.6,1.15*s,-4.35+j*.6],.05,.05,i<3?'#a98a44':'#d8ac4a',4);k.cyl('plain',.07,.05,.3*s,M(-6.95+i*.6,1.25*s,-4.35+j*.6),'#e6c063',5)}k.box('plain',.06,.05,3.6,M(-5.5,.03,-3.2),'#3c3326')},
 pawl:k=>{k.at(M(-4.6,0,-3,0,.5),q=>{q.box('stone',1.3,2.4,1.1,M(0,1.1,0,0,0,.12),stone);q.box('stone',2.6,.8,1,M(1,2.5,0,0,0,-.35),'#b0a596');q.add('stone',new T.ConeGeometry(.55,1.1,4),M(2.2,1.8,0,0,0,Math.PI-.5),'#8d8478');for(let i=0;i<5;i++)q.box('stone',.7,.5,1,M(3.1-i*.05,.25+i*.5,0,0,0,.5),i%2?stone:'#8d8478')})},
 ring:k=>{for(let j=0;j<3;j++)k.add('grain',new T.TorusGeometry(1.1+j*.75,.1,4,30),M(-4.9,.05,-2.6,Math.PI/2),j%2?'#b99a52':'#cfae62');k.cyl('stone',.42,.5,1.3,M(-2.7,.5,-2.6,0,0,Math.PI/2),stone,10);k.beam('wood',[-2.7,.5,-2.6],[-4.9,.9,-2.6],.07,.07,oak);k.cyl('wood',.09,.07,1.4,M(-4.9,.7,-2.6),pale,8);sheaf(k,-6.9,0,-4)},
 loan:k=>{k.box('block',2.6,3.3,.5,M(-4.7,1.6,-3),stone);k.box('stone',3.2,.4,1,M(-4.7,.15,-3),'#8d8478');for(let j=0;j<9;j++){k.box('plain',1.5-(j%3)*.2,.05,.03,M(-4.9,2.8-j*.27,-2.73),'#4d463c');k.cyl('plain',.06,.06,.06,M(-3.75,2.8-j*.27,-2.73,Math.PI/2),j%4===2?'#d8ac4a':'#3a342c',8)}},
 weir:k=>{for(let j=0;j<4;j++)for(let i=0;i<6-j;i++)k.add('cloth',sackGeo(i+j*6),M(-6.5+i*.62+j*.3,.24+j*.36,-3,0,Math.PI/2+(i%3-1)*.1,0,1.2),['#b59a6c','#a88d60','#c3aa7c'][(i+j)%3]);k.box('wood',.16,2.4,.16,M(-2.6,1.2,-3),oak);k.box('boards',.9,.5,.06,M(-2.6,2,-2.9),pale);k.cyl('stone',.7,.7,1,M(-6.4,.4,-4.3,Math.PI/2),stone,12,true)},
 crow:k=>{k.cyl('wood',.5,.2,4.4,M(-4.8,2.1,-3,.06,0,.05),'#5f5146',8);for(let i=0;i<7;i++){const a=i*2.4,y=2.4+i*.35,x=-4.8+Math.sin(a)*(2-i*.14),z=-3+Math.cos(a)*(2-i*.14);k.beam('wood',[-4.8,y-.6,-3],[x,y+.5,z],.09,.09,'#5f5146',6);k.cyl('plain',.2,.36,.22,M(x,y+.6,z),'#7a5f3a',8);k.add('grain',heapGeo(.2,.1,i,8,3),M(x,y+.7,z),'#e0b04a')}k.box('boards',.9,.4,.06,M(-3,1.1,-2.2),pale);k.box('wood',.09,1.1,.09,M(-3,.5,-2.24),oak)},
 sun:k=>{k.box('boards',4.6,.1,3.4,M(-4.9,.05,-3),'#b9a06a');for(let j=0;j<6;j++)k.box('grain',4.2,.09,.34,M(-4.9,.13,-4.4+j*.56),j%2?'#e0b65a':'#cf9f48');k.beam('wood',[-3.1,.2,-1.8],[-2.5,1.7,-3.2],.05,.05,pale,6);k.box('wood',.9,.07,.3,M(-3.1,.16,-1.75),oak);k.cyl('brass',.5,.5,.05,M(-7.2,1.2,-3,.9),brass,16);k.box('wood',.1,1.2,.1,M(-7.2,.6,-3.05),oak)}
};
export function buildStop(Kit,s,arrows){const k=new Kit();shelter(k);EXTRA[s.kind]?.(k);arrows.forEach((a,i)=>sign(k,a,i));return k}
