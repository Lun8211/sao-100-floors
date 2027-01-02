// 街上的人：城、八區、八個村子一共六百多位。遠的用一個低面數的人一次畫完，走到身邊才換成完整的人物。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Human} from './rig.js';
import {figure} from './dust.js';
import {hamlets,fromHamlet,edgeOf,standY} from './land.js';
import {rng,dampA,wrapA} from './util.js';
import {street} from './streettalk.js';
const TAU=Math.PI*2,DYE=['#8f5a3c','#6f7f58','#4f6d80','#a5713f','#7a4a4a','#5d6a72','#b38a52','#6b5a7a','#8a7a5a','#47695e','#9c6a5a','#c0a070'],SKIN=['#e8bd98','#d9a27c','#c48a63','#f0cdb0'],HAIR=['#3a2a20','#6a4a2c','#1f1b1c','#8a6a42','#9a948c'];
// 每個地方有多少人、走哪裡。城裡照碰撞格找路，其他地方沿街走
export const PLACES=[{id:'town',n:150},...[0,1,2,3,4,5,6,7].map(i=>({id:'r'+i,n:45})),...[0,1,2,3,4,5,6,7].map(i=>({id:'h'+i,n:16}))];
export const headcount=PLACES.reduce((a,p)=>a+p.n,0);
// ── 低面數的人 ──  aSw：擺動方向、轉軸高度、衣服染色的程度
function body(skirt){
 const L=[],put=(g,c,sw=0,piv=0,dye=0)=>{g=g.index?g.toNonIndexed():g;for(const k of Object.keys(g.attributes))if(!['position','normal'].includes(k))g.deleteAttribute(k);const n=g.attributes.position.count,a=new Float32Array(n*3),b=new Float32Array(n*3),q=new T.Color(c);for(let i=0;i<n;i++){q.toArray(a,i*3);b[i*3]=sw;b[i*3+1]=piv;b[i*3+2]=dye}g.setAttribute('color',new T.BufferAttribute(a,3));g.setAttribute('aSw',new T.BufferAttribute(b,3));L.push(g)},
  tube=(r0,r1,y0,y1,x=0,z=0,s=6)=>new T.CylinderGeometry(r1,r0,y1-y0,s,1,true).translate(x,(y0+y1)/2,z),lathe=(P,s=9,sz=.68)=>new T.LatheGeometry(P.map(p=>new T.Vector2(...p)),s).scale(1,1,sz);
 for(const s of [-1,1]){
  if(!skirt){put(tube(.058,.082,.06,.84,s*.092),'#5b4a3c',s,.84);put(new T.BoxGeometry(.1,.09,.25).translate(s*.092,.045,.035),'#33261d',s,.84)}
  else put(new T.BoxGeometry(.09,.08,.22).translate(s*.08,.04,.04),'#33261d',s*.55,.9);
  put(tube(.04,.058,.86,1.4,s*.235,.0),'#ffffff',-s*.8,1.4,1);put(new T.IcosahedronGeometry(.048,0).translate(s*.238,.83,.01),'#d9a27c',-s*.8,1.4)
 }
 if(skirt){put(lathe([[.30,.10],[.25,.5],[.165,.96]],10,.82),'#ffffff',0,0,.92);put(lathe([[.17,.94],[.155,1.02],[.195,1.3],[.16,1.44],[.06,1.5]]),'#e9dcc4',0,0,.5);put(new T.BoxGeometry(.24,.5,.02).rotateX(-.1).translate(0,.72,.215),'#e6d6b4')}
 else{put(lathe([[.185,.78],[.16,.98],[.205,1.28],[.172,1.43],[.06,1.5]]),'#ffffff',0,0,1);put(lathe([[.172,.95],[.172,1.01]],9,.7),'#3c2c20')}
 put(tube(.048,.05,1.46,1.56),'#d9a27c');put(new T.SphereGeometry(.104,9,7).scale(.92,1.2,1).translate(0,1.645,.008),'#dcaa84');
 put(new T.SphereGeometry(.112,9,5,0,TAU,0,Math.PI*.56).scale(.98,1.2,1.04).rotateX(-.28).translate(0,1.662,-.012),skirt?'#6a4a30':'#3a2a20');
 if(skirt)put(new T.IcosahedronGeometry(.058,1).translate(0,1.66,-.12),'#6a4a30');
 for(const s of [-1,1])put(new T.BoxGeometry(.02,.014,.008).translate(s*.038,1.652,.108),'#241a16');
 return mergeGeometries(L)
}
function material(){
 const m=figure(new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0})),f=m.onBeforeCompile;
 m.onBeforeCompile=s=>{f(s);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aSw,aGo;').replace('#include <color_vertex>','vColor=color*mix(vec3(1.),instanceColor,aSw.z);').replace('#include <begin_vertex>','vec3 transformed=position; { float q_=sin(aGo.x)*aGo.y*aSw.x,c_=cos(q_),s_=sin(q_),y_=position.y-aSw.y; transformed.y=aSw.y+y_*c_-position.z*s_+abs(cos(aGo.x))*aGo.y*.05; transformed.z=y_*s_+position.z*c_; }')};
 m.customProgramCacheKey=()=>'throng';return m
}
export class Throng{
 constructor(g){
  this.g=g;const low=this.low=g.q.low,cap=this.cap=low?40:96;this.R=low?52:92;this.group=new T.Group();this.group.name='throng';g.scene.add(this.group);
  const mat=material();this.sets=[false,true].map(k=>{const m=new T.InstancedMesh(body(k),mat,cap);m.geometry.setAttribute('aGo',new T.InstancedBufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage));m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,new T.Color('#fff'));m.castShadow=!low;m.receiveShadow=!low;m.frustumCulled=false;m.count=0;this.group.add(m);return m});
  this.P=new Map();this.pool=[];this.M=new T.Matrix4();this.Q=new T.Quaternion();this.U=new T.Vector3(0,1,0);this.S=new T.Vector3();this.V=new T.Vector3();this.C=new T.Color()
 }
 // 一個地方的人，第一次走近才排
 people(id){
  let L=this.P.get(id);if(L)return L;const g=this.g,def=PLACES.find(p=>p.id===id),r=rng(id.charCodeAt(0)*131+(+id[1]||7)*977+5),crowd=g.crowd,V=id[0]==='h'?hamlets[+id[1]]:null;L=[];
  const town=id==='town',SP=[[-27,92],[-27,106],[27,91],[27,104],[27,112],[-27.6,78.4],[-9,156],[9.5,156],[-28,145],[28,146],[-12.4,143.2],[-14,126.5],[-7,90],[8,102],[-48,122.4],[48,126.4],[-40,99],[40,96.4],[-14,72],[15,74],[17,136],[-5,118],[0,110],[34,120],[-36,130],[20,160],[-20,160],[10,84],[-20,98]];
  const lane=()=>V?[(r()<.5?-1:1)*(1.9+r()*1.5),-38+r()*76]:[(r()<.5?-1:1)*(1.2+r()*2.3),88+r()*78];
  for(let n=0;n<def.n;n++){
   const still=n%5>2,q={n,id,sex:r()<.5,dye:DYE[r()*DYE.length|0],s:.93+r()*.13,ph:r()*6.28,sp:.95+r()*.45,wait:r()*6,out:r(),yaw:r()*6.28,k:0,v:0,say:r()*99|0};
   if(town){const a=SP[r()*SP.length|0];[q.x,q.z]=crowd.near(a[0]+(r()-.5)*9,a[1]+(r()-.5)*9);q.goals=SP}
   else if(still){const a=V?[(r()<.5?-1:1)*(4.4+r()*1.2),-32+r()*64]:[(r()<.5?-1:1)*(3.4+r()*1.4),92+r()*72];[q.x,q.z]=V?fromHamlet(V,...a):a}
   else{const a=lane(),b=lane();b[0]=a[0]+(r()-.5)*.8;q.ends=V?[fromHamlet(V,...a),fromHamlet(V,...b)]:[a,b];[q.x,q.z]=q.ends[0]}
   // 站著的人兩兩相對，像在說話
   if(still)for(let t=0;t<9&&L.some(p=>p.still&&Math.hypot(p.x-q.x,p.z-q.z)<1.7);t++){const w=V?[(r()<.5?-1:1)*(4.2+r()*1.4),-36+r()*72]:[(r()<.5?-1:1)*(3.3+r()*1.6),88+r()*78];[q.x,q.z]=town?crowd.near(SP[r()*SP.length|0][0]+(r()-.5)*11,SP[r()*SP.length|0][1]+(r()-.5)*11):V?fromHamlet(V,...w):w}
   q.still=still;if(still&&n%2&&L.length){const o=L.find(p=>p.still&&!p.pair);if(o){const a=r()*6.28;let x=o.x+Math.sin(a)*.95,z=o.z+Math.cos(a)*.95;if(town)[x,z]=crowd.near(x,z);q.x=x;q.z=z;o.pair=q.pair=true;o.yaw=Math.atan2(x-o.x,z-o.z);q.yaw=o.yaw+Math.PI}}
   L.push(q)
  }
  this.P.set(id,L);return L
 }
 get place(){const g=this.g,p=g.p.p;if(g.place==='reach')return 'r'+g.crossing.i;if(g.place!=='field')return '';if(edgeOf(p.x,p.z)<384)return Math.hypot(p.x,p.z-118)<150?'town':'';let b='',d=150;for(const h of hamlets){const e=Math.hypot(h.x-p.x,h.z-p.z);if(e<d){d=e;b=h.id}}return b}
 floor(x,z){return this.g.place==='reach'?this.g.env.floorY(x,z):edgeOf(x,z)>380?standY(x,z):this.g.W.floorY(x,z)}
 // 走一步：城裡照格子找路，其他地方來回走
 move(q,dt){
  const g=this.g;if(q.still||q.talk)return 0;if(q.wait>0){q.wait-=dt;return 0}
  if(!q.path){if(q.goals){if(this.routed)return 0;this.routed=true;const a=q.goals[(Math.random()*q.goals.length)|0];q.path=g.crowd.route([q.x,q.z],[a[0]+Math.random()*4-2,a[1]+Math.random()*4-2])||[];q.k=0}else{q.side=!q.side;q.path=[q.ends[+q.side]];q.k=0}}
  const t=q.path[q.k];if(!t){q.path=null;q.wait=2+Math.random()*7;return 0}
  const dx=t[0]-q.x,dz=t[1]-q.z,d=Math.hypot(dx,dz);if(d<.5){q.k++;return q.sp}
  q.yaw=dampA(q.yaw,Math.atan2(dx,dz)+(q.turn||0),5,dt);const o=this.V.set(q.x+Math.sin(q.yaw)*q.sp*dt,0,q.z+Math.cos(q.yaw)*q.sp*dt),y=q.y||0;(g.place==='reach'?g.env.col:edgeOf(q.x,q.z)>380?g.wild.col:g.W.col).resolve(o,.3,y);
  const go=Math.hypot(o.x-q.x,o.z-q.z);q.turn=go<q.sp*dt*.4?(q.turn||.9)*1:(q.turn||0)*Math.exp(-2*dt);if(go<q.sp*dt*.2&&(q.stuck=(q.stuck||0)+dt)>2){q.path=null;q.stuck=0;q.turn=0}q.x=o.x;q.z=o.z;return q.sp
 }
 update(dt){
  const g=this.g,id=this.place,P=g.p.p;this.routed=false;this.group.visible=!!id&&g.mode!=='load';if(!id){for(const s of this.sets)s.count=0;this.near=null;this.loan([],dt);return}
  const L=this.people(id),R=this.R,out=1-.5*(g.W.night||0),show=[];
  for(const q of L){if(q.out>out&&Math.hypot(q.x-P.x,q.z-P.z)>22){q.gone=true;continue}if(q.out<=out)q.gone=false;if(q.gone)continue;const d=q.d=Math.hypot(q.x-P.x,q.z-P.z);if(d<R)show.push(q);else if(d<R*2)this.move(q,Math.min(.2,dt*4))}
  show.sort((a,b)=>a.d-b.d);const n=[0,0],K=this.low?2:4,lend=[];
  for(const q of show){
   const v=this.move(q,dt);q.v+=((v||0)-q.v)*Math.min(1,dt*6);q.ph+=q.v*dt*4.6;if(q.y==null||v||g.time>(q.yt||0)){q.y=this.floor(q.x,q.z);q.yt=g.time+1}
   if(q.d<.7&&g.mode==='play'&&Math.abs(P.y-q.y)<2){const k=.7/(q.d||1);P.x=q.x+(P.x-q.x)*k;P.z=q.z+(P.z-q.z)*k}
   if(lend.length<K&&q.d<9.5&&g.mode!=='title'){lend.push(q);if(q.h)continue}
   const k=+q.sex,m=this.sets[k];if(n[k]>=this.cap)continue;const i=n[k]++;this.Q.setFromAxisAngle(this.U,q.yaw);m.setMatrixAt(i,this.M.compose(this.V.set(q.x,q.y,q.z),this.Q,this.S.setScalar(q.s)));m.setColorAt(i,this.C.set(q.dye));m.geometry.attributes.aGo.setXYZ(i,q.ph,.55*Math.min(1,q.v),0)
  }
  this.sets.forEach((m,k)=>{m.count=n[k];m.visible=n[k]>0;for(const a of [m.instanceMatrix,m.instanceColor,m.geometry.attributes.aGo]){a.clearUpdateRanges();a.addUpdateRange(0,n[k]*a.itemSize);a.needsUpdate=true}});
  this.near=lend[0]||null;this.loan(lend,dt)
 }
 // 身邊的幾個人換成完整的人物。人物重複使用，只換衣服的顏色
 loan(L,dt){
  const g=this.g,K=this.low?2:4;for(const s of this.pool)if(s.q&&!L.includes(s.q)){s.q.h=null;s.q=null;s.h.root.visible=false}
  for(const q of L){
   if(!q.h){let s=this.pool.find(s=>!s.q&&s.sex===q.sex);if(!s&&this.pool.length<K*2&&!this.made&&g.mode==='play'){this.made=true;const k=q.sex?'marta':['nilo','sig'][this.pool.length%2],h=new Human(g.A.glb[k],{style:k==='nilo'?'yandi':k}),m=h.mesh.material.clone();m.userData={};figure(m);h.mesh.material=m;h.root.visible=false;h.root.name='passer';g.scene.add(h.root);if(!this.low)g.W.gi?.attach(h.root);s={h,sex:q.sex,q:null};this.pool.push(s)}
    if(!s)continue;s.q=q;q.h=s.h;s.h.mesh.material.color.set('#fff').lerp(this.C.set(q.dye),.55);s.h.root.position.set(q.x,q.y,q.z);s.h.root.rotation.y=q.yaw;s.h.stop();s.h.resetStride();q.seen=false}
   const h=q.h,p=h.root.position,P=g.p.p,a=wrapA(Math.atan2(P.x-q.x,P.z-q.z)-q.yaw);h.root.visible=true;p.set(q.x,q.y,q.z);h.root.rotation.y=dampA(h.root.rotation.y,h.talk?h.face:q.yaw,7,dt);h.y.lod(this.low||q.d>6);h.y.cast(!this.low);h.look+=((q.d<5?Math.max(-1,Math.min(1,a)):0)-h.look)*Math.min(1,dt*4);if(!q.seen&&q.still&&q.d<4&&g.mode==='play'){q.seen=true;if(!h.act)h.play('yes')}h.update(dt,q.v,0)
  }
  this.made=false
 }
 *humans(){for(const s of this.pool)if(s.q)yield s.h}
 *inters(){const g=this.g,q=this.near;if(!q||!q.h||q.d>2.4||g.p.sack)return;yield {x:q.x,z:q.z,r:2.4,d:9,l:'跟路過的人說話',f:()=>this.chat(q)}}
 chat(q){
  const g=this.g,S=street[q.id],f=g.tales.facts(),hot=S.filter(([c])=>c&&c(f)),cold=S.filter(([c])=>!c);q.c=(q.c??q.say)+1;const t=hot.length&&q.c%2?hot[(q.c>>1)%hot.length]:cold[q.c%cold.length],h=q.h;
  g.mode='talk';g.p.v.set(0,0,0);q.talk=true;g.p.yaw=Math.atan2(q.x-g.p.p.x,q.z-g.p.p.z);if(h){h.talk=1;h.face=Math.atan2(g.p.p.x-q.x,g.p.p.z-q.z)}g.ui.talk(q.sex?'路過的婦人':'路過的人',[t[1]],()=>{q.talk=false;if(h)h.talk=0;g.mode='play'})
 }
}
