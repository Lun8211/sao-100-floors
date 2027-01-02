// 主城和八區之間的黑麥高原：一張直徑 4.9 公里、走得到任何一區的地。
// 四元樹地形的做法學自 SAO 100 Floors 第 15 層的圓盤地形和第 29 層 v0.55 的雪原（MIT，SAO 100 Floors Contributors）：近處格子細、遠處格子粗，只畫鏡頭看得到的那幾塊。
// 地面材質跟主城同一份，走出城界顏色不會斷。
import {Critters} from './critters.js';
import {Marks} from './marks.js';
import * as T from 'three';
import {FLOOR_R,MID,CORE,STEP,CELL,PACK,RIVER,SPRING,regions,stops,hamlets,sights,roads,road,landH,groundY,standY,slopeAt,outside,nearest,dress,packAt,oreAt,fromStop,fromHamlet,fromSight,prepare,gully,ryeL,stony,edgeOf,fromMid,gates,VILLAGE,deep} from './land.js';
import {gz,gw} from './world.js';
import {Kit,mat4} from './build.js';
import {buildStop,SOLID} from './waystops.js';
import {buildSight,BLOCK} from './sights.js';
import {hamletSteps,BLOCKS} from './hamlets.js';
import {treeGeo} from './hedgerow.js';
import {lantern} from './city.js';
import {Colliders,clamp,lerp,smooth,hash2,rng,TAU} from './util.js';
import {seas,accents} from './routes.js';
import {MAT} from './data.js';
import {goals,plan} from './wayfind.js';
const SIZE=7680,DEEP=7,N=16,X0=MID.x-SIZE/2,Z0=MID.z-SIZE/2;
// 看得到的高度：主城和八區裡面有自己的地，壓低一點讓位
export function faceH(x,z){const h=landH(x,z),e=edgeOf(x,z);if(e<396)return h-3*(1-smooth(384,394,e));const {d}=nearest(x,z);return d<270?h-3.2*(1-smooth(257,268,d)):h}
const leaf=[['#bd862e','#a8662c','#d9a93a'],['#8f9a45','#b0963a','#6f8a4a'],['#b5502a','#c9762e','#8f4322'],['#8a5a34','#a8662c','#6f4a30'],['#7d7a55','#958a60','#5f6a50'],['#3f6a52','#58866b','#2f5a50'],['#7a7f4c','#a06a38','#5f7a5a'],['#d9a93a','#e3b94c','#b98a30']].map(l=>l.map(c=>new T.Color(c)));
// 外面的地全部放在同一個網格：每一塊佔一格位置，換塊的時候只改索引，一次繪製就送完
const SLOTS=320,VERTS=(N+1)*(N+5);
class Ground{
 constructor(mat){
  const g=new T.BufferGeometry(),A=(k,n)=>{const a=new T.BufferAttribute(new Float32Array(SLOTS*VERTS*n),n);a.setUsage(T.DynamicDrawUsage);g.setAttribute(k,a);return a};
  this.a=[A('position',3),A('normal',3),A('splat',4)];this.i=new T.BufferAttribute(new Uint32Array(0),1);g.setIndex(this.i);g.setDrawRange(0,0);
  this.m=new T.Mesh(g,mat);this.m.receiveShadow=true;this.m.frustumCulled=false;this.m.name='ryeland';this.slots=Array.from({length:SLOTS},(_,i)=>SLOTS-1-i);this.base=null;this.key=''
 }
 put(...L){const s=this.slots.pop();if(s===undefined)throw Error('ground slots full');this.base??=Uint16Array.from(L[3]);this.a.forEach((a,k)=>{const o=s*VERTS*a.itemSize;a.array.set(L[k],o);a.addUpdateRange(o,L[k].length);a.needsUpdate=true});return s}
 free(s){this.slots.push(s)}
 show(set){
  const L=[...set].map(n=>n.slot).sort((a,b)=>a-b),k=L.join();if(k===this.key)return;this.key=k;const B=this.base,c=B?.length||0,n=L.length*c,g=this.m.geometry;
  if(this.i.count<n){this.i=new T.BufferAttribute(new Uint32Array(Math.ceil(n*1.5/3)*3),1);this.i.setUsage(T.DynamicDrawUsage);g.setIndex(this.i)}
  const I=this.i.array;let p=0;for(const s of L){const o=s*VERTS;for(let j=0;j<c;j++)I[p++]=o+B[j]}this.i.clearUpdateRanges();this.i.addUpdateRange(0,n);this.i.needsUpdate=true;g.setDrawRange(0,n);this.m.visible=n>0
 }
}
export class Expanse{
 constructor(g){
  prepare();this.g=g;this.low=g.q.low;this.FAR=this.low?1150:g.q.high?3300:2700;this.K=this.low?1.15:g.q.high?2.2:1.7;
  this.group=new T.Group();this.group.name='expanse';g.scene.add(this.group);
  this.props=new T.Group();this.props.name='wilds';g.scene.add(this.props);
  this.nodes=new Map();this.queue=[];this.c=new T.Vector3();this.o={x:0,y:0,z:0};this.at=null;this.on=false;this.col=new Colliders(8);this.col.ground=standY;this.seen={};this.took={};this.ores=[];this.packs=new Map();this.stopM=new Map();this.stat={nodes:0,built:0};this.inner=-1;
  this.mat=g.W.groundMat;this.ground=new Ground(this.mat);this.group.add(this.ground.m);
  this.arrows=new Map(stops.map(s=>[s.id,roads().filter(({way})=>way.p.some(p=>Math.hypot(p[0]-s.x,p[1]-s.z)<3)).flatMap(({line})=>{let b=0,d=1e9;line.forEach((p,i)=>{const e=Math.hypot(p[0]-s.x,p[2]-s.z);if(e<d){d=e;b=i}});return [-3,3].map(k=>line[clamp(b+k,0,line.length-1)]).filter(p=>Math.hypot(p[0]-s.x,p[2]-s.z)>9).map(p=>Math.atan2(p[0]-s.x,p[2]-s.z))})]));
  // 路燈：每 50 公尺一支，左右輪流
  this.poles=[];for(const {line} of roads()){let left=24,side=1;for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[2]-a[2]);if(l<.01)continue;for(;left<l;left+=50){const t=left/l,x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t,nx=(b[2]-a[2])/l,nz=-(b[0]-a[0])/l;side=-side;if(edgeOf(x,z)>372&&!stops.some(s=>Math.hypot(s.x-x,s.z-z)<16)&&!hamlets.some(s=>Math.hypot(s.x-x,s.z-z)<VILLAGE)&&!regions.some(q=>Math.hypot(q.x-x,q.z-z)<304))this.poles.push([x+nx*side*4.9,z+nz*side*4.9,Math.atan2(-nx*side,-nz*side)])}left-=l}}
  this.kit();this.critters=new Critters(this.props,this.low);this.marks=new Marks(this)
 }
 // ── 地形 ──
 build(id,l,i,j){
  const size=SIZE/2**l,s=size/N,x0=X0+i*size,z0=Z0+j*size,M=N+3,H=new Float32Array(M*M);
  for(let b=0;b<M;b++)for(let a=0;a<M;a++)H[b*M+a]=faceH(x0+(a-1)*s,z0+(b-1)*s);
  const R=N+1,cnt=R*R+4*R,pos=new Float32Array(cnt*3),nor=new Float32Array(cnt*3),sp=new Float32Array(cnt*4),idx=[];
  const put=(k,a,b,drop)=>{const x=x0+a*s,z=z0+b*s,c=(b+1)*M+a+1,y=H[c]-drop,nx=(H[c-1]-H[c+1])/(2*s),nz=(H[c-M]-H[c+M])/(2*s),q=1/Math.hypot(nx,1,nz);pos.set([x,y,z],k*3);nor.set([nx*q,q,nz*q],k*3);
   if(drop){const f=b*R+a;sp.set(sp.subarray(f*4,f*4+4),k*4);return}
   const rd=road(x,z).d;let cob=0;for(const h of hamlets){const t=Math.hypot(x-h.x,z-h.z);if(t<20)cob=1-smooth(9,18,t)}
   sp.set([s>32?0:1-smooth(1.8,5.6+s*.22,rd),Math.max(smooth(4,-2,gully(x,z))*deep(x),.75*stony(x,z)*smooth(.55,1.1,Math.hypot(nx,nz))),cob,ryeL(x,z)],k*4)};
  for(let b=0;b<R;b++)for(let a=0;a<R;a++)put(b*R+a,a,b,0);
  for(let b=0;b<N;b++)for(let a=0;a<N;a++){const k=b*R+a;idx.push(k,k+R,k+1,k+1,k+R,k+R+1)}
  // 邊緣往下折一圈，粗細兩塊相接才不會漏光
  let k=R*R;const drop=2+s*.55,side=(f,flip)=>{const at=k;for(let t=0;t<R;t++)put(k++,...f(t),drop);for(let t=0;t<N;t++){const [a,b]=f(t),[c,d]=f(t+1),p=b*R+a,q=d*R+c,u=at+t,v=u+1;flip?idx.push(p,q,u,u,q,v):idx.push(p,u,q,q,u,v)}};
  side(t=>[t,0],false);side(t=>[t,N],true);side(t=>[0,t],true);side(t=>[N,t],false);
  const n={l,used:this.tickN||0,slot:this.ground.put(pos,nor,sp,idx)};this.nodes.set(id,n);this.stat.built++;return n
 }
 skip(x,z,h){const far=h*Math.SQRT2;if(edgeOf(x,z)+far<382||fromMid(x,z)-far>FLOOR_R+30)return true;const r=regions[this.inner];return !!r&&Math.hypot(x-r.x,z-r.z)+far<252}
 // 該畫哪幾塊：夠近就往下分，四塊小的都備妥才換掉大的
 choose(l,i,j,show){
  const size=SIZE/2**l,x=X0+(i+.5)*size,z=Z0+(j+.5)*size,h=size/2;if(this.skip(x,z,h))return;
  const d=Math.hypot(Math.max(0,Math.abs(this.c.x-x)-h),Math.max(0,Math.abs(this.c.z-z)-h));if(d>this.far)return;
  const id=l*1e6+i*1000+j,want=l<3||l<DEEP&&d<size*this.k;
  if(want){let ready=true;const kids=[[0,0],[1,0],[0,1],[1,1]];if(l>=3)for(const [a,b] of kids){const ci=i*2+a,cj=j*2+b,cs=size/2,cx=X0+(ci+.5)*cs,cz=Z0+(cj+.5)*cs;if(this.skip(cx,cz,cs/2))continue;const cd=Math.hypot(Math.max(0,Math.abs(this.c.x-cx)-cs/2),Math.max(0,Math.abs(this.c.z-cz)-cs/2));if(cd>this.far)continue;const cid=(l+1)*1e6+ci*1000+cj;if(!this.nodes.has(cid)){ready=false;this.queue.push([cd,cid,l+1,ci,cj])}}
   if(ready||l<3){for(const [a,b] of kids)this.choose(l+1,i*2+a,j*2+b,show);return}}
  const n=this.nodes.get(id);if(n){n.used=this.tickN;show.add(n);return}this.queue.push([d-1e4,id,l,i,j])
 }
 terrain(budget){
  // 在城裡、在區裡面，外面的地畫粗一點
  const e=edgeOf(this.c.x,this.c.z),r=regions[this.g.crossing.i];let u=smooth(220,400,e);if(r)u=Math.min(u,smooth(150,262,Math.hypot(this.c.x-r.x,this.c.z-r.z)));
  this.k=lerp(this.low?.42:.8,this.K,u);this.far=this.FAR*lerp(this.low?.8:.85,1,u);
  this.queue.length=0;const show=new Set();this.choose(0,0,0,show);
  this.ground.show(show);this.stat.nodes=show.size;
  // 位置快用完就先收掉最久沒畫的。剛傳送到別處時一次會要很多塊，沒在畫的都可以收
  const want=this.queue.length+24,room=this.ground.slots.length;if(room<Math.min(want,60)){const old=[...this.nodes].filter(([,n])=>n.used<this.tickN).sort((a,b)=>a[1].used-b[1].used).slice(0,Math.max(40,want-room));for(const [id,n] of old){this.ground.free(n.slot);this.nodes.delete(id)}}
  this.queue.sort((a,b)=>a[0]-b[0]);const t=performance.now();let made=0;for(const [,id,l,i,j] of this.queue){if(this.nodes.has(id))continue;if(!this.ground.slots.length)break;this.build(id,l,i,j);if(++made>=budget||performance.now()-t>(this.low?5:7)&&budget<99)break}
  this.pending=this.queue.length;
 }
 // ── 物件 ──
 kit(){
  const W=this.g.W,low=this.low,M=new T.Matrix4(),Q=new T.Quaternion(),U=new T.Vector3(0,1,0),P=new T.Vector3(),S=new T.Vector3();
  const many=(parent,group,n,name)=>group.children.map(m=>{const o=new T.InstancedMesh(m.geometry,m.material,n);o.castShadow=false;o.receiveShadow=true;o.frustumCulled=false;o.count=0;o.name=name;parent.add(o);return o});
  // 路燈：一根木樁、一只小糧斗改的燈
  const k=new Kit();k.cyl('wood',.13,.10,3.3,mat4(0,1.5,0),'#7b6348',7);k.beam('wood',[0,3,0],[0,3.16,.85],.09,.1,'#7b6348');lantern(k,0,2.78,.82,1.35);k.box('cloth',.05,.42,.5,mat4(.09,2.35,0),'#a5382c');this.pole=many(this.props,k.build(W.mats),low?24:56,'poles');
  // 樹：沿用田埂那兩種，近的葉片多、遠的葉片少
  const mat=W.orchardMaterial;this.cap=low?[46,300]:[150,900];this.tree=[];for(let d=0;d<2;d++)for(let q=0;q<2;q++){const o=new T.InstancedMesh(treeGeo(q,d?(low?16:26):(low?52:110),d*8+q*5+3),mat,this.cap[d]);o.frustumCulled=false;o.count=0;o.castShadow=!low&&!d;o.name=d?'trees-far':'trees-near';this.props.add(o);this.tree.push(o)}
  const g=new T.DodecahedronGeometry(1,low?0:1),p=g.attributes.position,c=[];for(let i=0;i<p.count;i++){const s=1+.24*Math.sin(p.getX(i)*5+p.getZ(i)*7);p.setXYZ(i,p.getX(i)*s,p.getY(i)*.72,p.getZ(i)*s)}g.computeVertexNormals();for(let i=0;i<p.count;i++){const u=g.attributes.normal.getY(i);c.push(...(u>.5?[.40,.36,.24]:[.31,.28,.245]))}g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  const one=(geo,m,n,name)=>{const o=new T.InstancedMesh(geo,m,n);o.receiveShadow=true;o.frustumCulled=false;o.count=0;o.name=name;this.props.add(o);return o};
  this.rock=one(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.94,flatShading:low}),low?90:300,'rocks');
  // 麥堆：割下來的麥束靠成一座小帳篷
  const rk=new Kit();for(let i=0;i<7;i++){const a=i/7*TAU;rk.beam('plain',[Math.sin(a)*.62,0,Math.cos(a)*.62],[Math.sin(a)*.12,1.45,Math.cos(a)*.12],.26,.26,i%2?'#c8963f':'#b27f31',5);rk.cyl('plain',.16,.30,.5,mat4(Math.sin(a)*.2,1.6,Math.cos(a)*.2,Math.cos(a)*.4,0,-Math.sin(a)*.4),i%2?'#dcb25a':'#cf9f48',6)}rk.add('plain',new T.TorusGeometry(.34,.05,5,12),mat4(0,1.12,0,Math.PI/2),'#8a5a2a');this.rick=many(this.props,rk.build(W.mats),low?40:110,'ricks')[0];
  this.ore=one(new T.OctahedronGeometry(.5),new T.MeshStandardMaterial({roughness:.3,metalness:.2,emissive:'#c98a3a',emissiveIntensity:.3}),48,'ores');
  // 腳邊的麥：一叢一叢，跟著人換位置
  const V=[],CC=[],R=rng(512);for(let n=0;n<(low?22:54);n++){const x=R()*3.6-1.8,z=R()*3.6-1.8,h=.55+R()*.55;for(let j=0;j<2;j++){const a=R()*3.14,u=.085*Math.cos(a),v=.085*Math.sin(a);V.push(x-u,0,z-v,x+u,0,z+v,x+.08,h,z);CC.push(.30,.21,.08,.46,.31,.10,.95,.80,.33)}}
  const bg=new T.BufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute(V,3));bg.setAttribute('color',new T.Float32BufferAttribute(CC,3));bg.computeVertexNormals();
  const straw=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});straw.onBeforeCompile=s=>{s.uniforms.uT=W.su.uT;s.uniforms.uG=W.wu.uG;s.vertexShader='uniform float uT,uG;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec2 at_=(modelMatrix*instanceMatrix[3]).xz; float q_=position.y*position.y; transformed.xz+=vec2(.42,.907)*q_*(.10+.14*sin(dot(at_,vec2(.31,.24))-uT*2.1)+uG*(.5+.12*sin(at_.x*.3-uT*5.)));')};
  this.straw=one(bg,straw,low?420:1500,'straw');
  // 遠處認方向用的剪影：司秤塔、懸穀城、八區各一座糧塔
  const s=this.sky=new T.Group(),sk=new Kit(),ir='#6b6760';sk.cyl('iron',33,31,150,mat4(0,75,-150),ir,14);sk.cyl('iron',26,24,120,mat4(0,205,-150),'#726d65',14);sk.cyl('iron',19,16,66,mat4(0,298,-150),ir,12);sk.cyl('iron',60,60,2,mat4(0,330,-150),'#55524c',24);for(let i=0;i<9;i++){const a=i*.7,r=18+i%3*12;sk.box('stone',9,13+i%4*4,9,mat4(Math.sin(a)*r,12,134+Math.cos(a)*r,0,a),'#8f8678')}
  s.add(sk.build({iron:new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.15}),stone:new T.MeshStandardMaterial({vertexColors:true,roughness:.9})},{cast:false}));s.visible=false;this.group.add(s);
  const bk=new Kit();bk.cyl('a',5.4,4.2,30,mat4(0,15,0),'#a7977d',10);bk.cyl('a',6.4,.3,9,mat4(0,34,0),'#5f5a55',10);for(let i=0;i<4;i++)bk.box('a',1.6,18,.3,mat4(0,30,5.2,0,0,i*Math.PI/2).multiply(mat4(0,9,0)),'#c9b48a');const bg2=bk.build({a:new T.MeshStandardMaterial({vertexColors:true,roughness:.9})},{cast:false}).children[0];
  this.beacons=new T.InstancedMesh(bg2.geometry,bg2.material,8);this.beacons.name='beacons';this.beacons.frustumCulled=false;this.group.add(this.beacons);this.beaconKey='';
  // 樓層外緣的鋼骨：大跨距尖拱
  const L=44,RR=FLOOR_R+6,w=TAU*RR/L,rb=new Kit();rb.box('a',13,620,20,mat4(-w/2,200,0),'#8a8d95');rb.box('a',22,26,28,mat4(-w/2,40,0),'#7d8088');let u=null,v=null;for(let j=0;j<=8;j++){const t=j/8,e=Math.pow(Math.sin(t*Math.PI/2),.8),y=110+e*200,A=[-w/2+w*t*.5,y,0],B=[w/2-w*t*.5,y,0];if(u){rb.beam('a',u,A,7,9,'#7f828a');rb.beam('a',v,B,7,9,'#7f828a')}u=A;v=B}rb.beam('a',[-w/2,52,0],[w/2,52,0],6,9,'#74777f');rb.box('b',w,46,9,mat4(0,14,0),'#a59d92');for(let j=0;j<12;j++)rb.box('b',w/12*.52,9,10,mat4(-w/2+w*(j+.5)/12,41,0),'#b0a89c');
  const rim=rb.build({a:new T.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.35}),b:new T.MeshStandardMaterial({vertexColors:true,roughness:.92})},{cast:false});this.ribs=rim.children.map(m=>{const o=new T.InstancedMesh(m.geometry,m.material,L);for(let i=0;i<L;i++){const a=i/L*TAU;o.setMatrixAt(i,M.compose(P.set(800+Math.sin(a)*RR,20,-906+Math.cos(a)*RR),Q.setFromAxisAngle(U,a),S.set(1,1,1)))}o.computeBoundingSphere();o.name='ribs';this.group.add(o);return o});
  // 河：主城那一段往兩頭接下去
  if(W.riverMat){const Pn=[],Bk=[],I=[];let n=0;for(const [a,b] of [[-1440,-416],[416,SPRING]]){const c=Math.round((b-a)/18);for(let i=0;i<=c;i++){const x=a+(b-a)*i/c,z=gz(x),hw=gw(x)*lerp(.28,1,deep(x))*1.02+4;for(let j=0;j<=4;j++){const t=j/2-1;Pn.push(x,0,z+hw*t);Bk.push(t,x)}if(i)for(let j=0;j<4;j++){const p=n+(i-1)*5+j,q=p+5;I.push(p,p+1,q,q,p+1,q+1)}}n+=(c+1)*5}
   const q=new T.BufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(Pn,3));q.setAttribute('bank',new T.Float32BufferAttribute(Bk,2));q.setIndex(I);this.river=new T.Mesh(q,W.riverMat);this.river.position.y=RIVER;this.river.name='river-far';this.group.add(this.river)}
 }
 refill(x,z){
  const o=this.o,low=this.low,R=low?200:360,out={trees:[],rocks:[],ricks:[]},a=Math.floor((x-R)/CELL),b=Math.floor((x+R)/CELL),c=Math.floor((z-R)/CELL),d=Math.floor((z+R)/CELL);
  const town=edgeOf(x,z)<250;if(!town)for(let i=a;i<=b;i++)for(let j=c;j<=d;j++){if(((i+.5)*CELL-x)**2+((j+.5)*CELL-z)**2>R*R)continue;dress(i,j,out)}
  const near=p=>(p[0]-x)**2+(p[2]-z)**2,sort=L=>L.sort((p,q)=>near(p)-near(q)),M=new T.Matrix4(),Q=new T.Quaternion(),U=new T.Vector3(0,1,0),P=new T.Vector3(),S=new T.Vector3(),E=new T.Euler(),col0=new T.Color();
  sort(out.trees);const n=[0,0,0,0],nearR=(low?34:70)**2;for(const t of out.trees){const q=t[5]>.55?1:0,f=near(t)<nearR&&n[q]<this.cap[0]?0:1,k=f*2+q,m=this.tree[k];if(n[k]>=this.cap[f])continue;m.setMatrixAt(n[k],M.compose(P.set(t[0]-o.x,t[1]-o.y,t[2]-o.z),Q.setFromAxisAngle(U,t[4]),S.set(t[3],t[3]*(.9+t[5]*.25),t[3])));const L=leaf[nearest(t[0],t[2]).q.i];m.setColorAt(n[k]++,L[Math.floor(t[4]*7)%3])}
  this.tree.forEach((m,k)=>{m.count=n[k];m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true});
  const lay=(m,L,f)=>{sort(L);const c=Math.min(L.length,m.instanceMatrix.count);for(let i=0;i<c;i++)m.setMatrixAt(i,f(L[i]));m.count=c;m.instanceMatrix.needsUpdate=true};
  lay(this.rock,out.rocks,([u,y,v,s,r])=>M.compose(P.set(u-o.x,y+s*.15-o.y,v-o.z),Q.setFromEuler(E.set(r*.1,r,0)),S.set(s,s*.9,s*1.15)));
  lay(this.rick,out.ricks,([u,y,v,s,r])=>M.compose(P.set(u-o.x,y-.05-o.y,v-o.z),Q.setFromAxisAngle(U,r),S.set(s,s,s)));
  const cap=this.pole[0].instanceMatrix.count,L=this.poles.filter(p=>(p[0]-x)**2+(p[1]-z)**2<(low?160:300)**2).sort((p,q)=>(p[0]-x)**2+(p[1]-z)**2-(q[0]-x)**2-(q[1]-z)**2).slice(0,cap);L.forEach(([u,v,r],i)=>{M.compose(P.set(u-o.x,groundY(u,v)-.1-o.y,v-o.z),Q.setFromAxisAngle(U,r),S.set(1,1,1));for(const m of this.pole)m.setMatrixAt(i,M)});for(const m of this.pole){m.count=L.length;m.instanceMatrix.needsUpdate=true}
  // 腳邊的麥
  {const r=low?46:84,c=this.straw.instanceMatrix.count;let k=0;if(!town)for(let u=Math.floor((x-r)/3.5);u<=(x+r)/3.5&&k<c;u++)for(let v=Math.floor((z-r)/3.5);v<=(z+r)/3.5&&k<c;v++){const X=(u+.5+.5*hash2(u+5,v+9))*3.5,Z=(v+.5+.5*hash2(v+7,u+3))*3.5;if((X-x)**2+(Z-z)**2>r*r||edgeOf(X,Z)<372||nearest(X,Z).d<300||ryeL(X,Z)<.45)continue;const h=.7+.55*hash2(u+1,v+2);this.straw.setMatrixAt(k,M.compose(P.set(X-o.x,groundY(X,Z)-.08-o.y,Z-o.z),Q.identity(),S.set(1,h,1)));this.straw.setColorAt(k++,col0.setRGB(.92+.2*h,.86+.16*h,.7))}this.straw.count=k;this.straw.instanceMatrix.needsUpdate=true;if(this.straw.instanceColor)this.straw.instanceColor.needsUpdate=true}
  // 碰撞只算身邊的
  const col=this.col=new Colliders(8);col.ground=standY;for(const t of out.trees)if(near(t)<8100)col.circle(t[0],t[2],.42*t[3],7);for(const r of out.rocks)if(r[3]>.8&&near(r)<8100)col.circle(r[0],r[2],r[3]*.9,r[3]*.9,r[1]);for(const r of out.ricks)if(near(r)<8100)col.circle(r[0],r[2],.6,1.6,r[1]);for(const [u,v] of L)col.circle(u,v,.16).thin=true;
  for(const s of stops)if(Math.hypot(s.bx-x,s.bz-z)<130)for(const [u,v,r] of SOLID)col.circle(...fromStop(s,u,v),r);
  for(const s of sights)if(Math.hypot(s.x-x,s.z-z)<120)for(const [u,v,r] of BLOCK[s.kind])col.circle(...fromSight(s,u,v),r);
  for(const s of hamlets)if(Math.hypot(s.x-x,s.z-z)<170)for(const [u,v,w,e,t] of BLOCKS(s))w?col.box(...fromHamlet(s,u,v),w,e,s.a+(t||0)):col.circle(...fromHamlet(s,u,v),e);
  for(const q of regions)if(Math.hypot(q.x-x,q.z-z)<420)for(const sd of gates(q.i))for(const u of [-6.15,6.15])col.box(q.x+u,q.z+sd*246,2.4,2.8);
  // 夜裡的燈
  const B=this.g.W;this.base??=B.lamps;B.lamps=!o.x&&!o.z?this.base.concat(edgeOf(x,z)>300?L.slice(0,14).map(([u,v,r])=>({x:u+Math.sin(r)*.82,y:groundY(u,v)+2.6,z:v+Math.cos(r)*.82,i:12,r:15})):[],stops.filter(s=>Math.hypot(s.x-x,s.z-z)<90).map(s=>{const [u,v]=fromStop(s,2.6,-.6);return {x:u,y:s.y+1.5,z:v,i:16,r:17,c:'#ff9a4a'}}),hamlets.filter(s=>Math.hypot(s.x-x,s.z-z)<120).flatMap(s=>[[0,7.5],[7,-3],[-7,-3]].map(([a,b])=>{const [u,v]=fromHamlet(s,a,b);return {x:u,y:s.y+3,z:v,i:18,r:18}}))):this.base;
  this.at={x,z};this.fillN=(this.fillN||0)+1;this.g.shade&&(this.g.shade.dirty=true)
 }
 // 路站和村子：走近了才蓋
 showPlaces(x,z){
  const o=this.o,W=this.g.W,RS=this.low?230:400;
  for(const s of stops){const d=Math.hypot(s.x-x,s.z-z);let m=this.stopM.get(s.id);if(!m&&d<RS){m=buildStop(Kit,s,(this.arrows.get(s.id)||[]).map(a=>a-s.a)).build(W.mats,{cast:!this.low});m.rotation.y=s.a;this.props.add(m);this.stopM.set(s.id,m)}if(m){m.visible=d<RS+40;m.position.set(s.bx-o.x,s.y-o.y-.06,s.bz-o.z)}}
  for(const s of sights){const d=Math.hypot(s.x-x,s.z-z),R=this.low?150:280;let m=this.stopM.get(s.id);if(!m&&d<R){m=buildSight(Kit,s).build(W.mats,{cast:!this.low});m.rotation.y=s.a;this.props.add(m);this.stopM.set(s.id,m)}if(m){m.visible=d<R+30;m.position.set(s.x-o.x,s.y-o.y-.05,s.z-o.z)}}
  for(const s of hamlets){const d=Math.hypot(s.x-x,s.z-z),R=this.low?300:520;const m=this.stopM.get(s.id);if(!m&&d<R+120&&!this.site)this.site={s,steps:hamletSteps(Kit,s)};if(!m&&d<90)this.work(true);const q=this.stopM.get(s.id);if(q){q.visible=d<R+40;q.position.set(s.x-o.x,s.y-o.y,s.z-o.z)}}
 }
 // 蓋到一半的村子，一格做一步
 work(all=false){const q=this.site;if(!q)return;let r;do{r=q.steps.next()}while(all&&!r.done);if(!r.done)return;const m=r.value.build(this.g.W.mats,{cast:!this.low}),o=this.o;m.rotation.y=q.s.a;m.position.set(q.s.x-o.x,q.s.y-o.y,q.s.z-o.z);this.props.add(m);this.stopM.set(q.s.id,m);this.site=null;this.g.shade.dirty=true}
 // 八座糧塔剪影：人在哪一區、哪一區已經搭好，那一座就收起來
 pins(){const o=this.o,k=this.inner+','+this.g.crossing.i+','+(this.c.x/200|0)+','+(this.c.z/200|0);if(k===this.beaconKey)return;this.beaconKey=k;const M=new T.Matrix4();let n=0;for(const q of regions){if(q.i===this.inner||q.i===this.g.crossing.i||Math.hypot(q.x-this.c.x,q.z-this.c.z)<430)continue;M.makeTranslation(q.x,q.y+2,q.z+122);this.beacons.setMatrixAt(n++,M)}this.beacons.count=n;this.beacons.instanceMatrix.needsUpdate=true}
 // 載入時先備好起始畫面看得到的那一圈，再把路站、村子畫過一次
 rehearse(x=0,z=145){this.tickN=1;this.c.set(x,0,z);for(let n=0;n<14;n++){this.terrain(400);if(this.pending<=0)break}this.on=true}
 // 換了座標原點（走進、走出一區）：東西照原樣移過去，人感覺不到
 frame(x=0,y=0,z=0){if(this.o.x===x&&this.o.z===z&&this.o.y===y)return;this.o={x,y,z};this.g.W.landO.value.set(x,y,z);this.group.position.set(-x,-y,-z);this.at=null;this.beaconKey='';this.group.updateMatrixWorld()}
 // 走遠了主城整個收起來，只留剪影
 stage(far){const W=this.g.W;if(W.g.visible===far){W.g.visible=!far;this.g.shade.dirty=true}this.sky.visible=far}
 hide(){if(!this.group.visible)return;this.group.visible=this.props.visible=false;if(this.base)this.g.W.lamps=this.base;this.at=null;this.on=false}
 tick(dt){
  const g=this.g,P=g.p.p,o=this.o,x=P.x+o.x,z=P.z+o.z,reach=g.place==='reach';this.tickN=(this.tickN||0)+1;
  if(g.place!=='field'&&!reach){this.hide();return}
  this.inner=reach?g.crossing.i:g.crossing.ghost?.ready?g.crossing.ghost.i:-1;this.c.set(x,0,z);
  const first=this.warped||!this.on;this.on=true;this.warped=false;const moved=!this.seenAt||Math.hypot(this.seenAt.x-x,this.seenAt.z-z)>6;
  if(first||moved||this.pending>0||this.was!==this.inner){this.was=this.inner;this.seenAt={x,z};this.terrain(first?400:this.low?1:2);if(first)for(let n=0;n<14&&this.pending>0;n++)this.terrain(400)}
  this.group.visible=this.props.visible=true;this.stage(reach||edgeOf(x,z)>760);this.pins();
  if(!this.at||Math.hypot(this.at.x-x,this.at.z-z)>(this.low?26:34)){this.refill(x,z);this.showPlaces(x,z);this.marks.show(x,z)}
  this.work();if(reach||!outside(x,z))this.critters?.clear()
 }
 // ── 活物和採集 ──
 life(dt,x,z){
  const g=this.g;if(!outside(x,z))return;if(this.critters&&g.mode!=='menu')this.critters.update(g,dt,x,z,this.poles);const a=Math.floor(x/PACK),b=Math.floor(z/PACK);
  if(g.mode==='play'&&!g.p.dead)for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){const q=packAt(i,j);if(!q)continue;const d=Math.hypot(q.x-x,q.z-z),s=this.packs.get(q.id);
   if(!s?.up&&d<78&&d>20&&!(s?.cd>g.playT)){const up={q,up:true,cd:0};this.packs.set(q.id,up);for(let n=0;n<q.n;n++){const r=n/q.n*TAU+i,f=g.spawn(q.t,q.x+Math.cos(r)*3*(q.n>1),q.z+Math.sin(r)*3*(q.n>1));f.wild=up;f.D={...f.D,lv:f.D.lv+Math.min(5,q.q)};f.max=f.hp=Math.round(f.max*(1+q.q*.09));f.mats.forEach(m=>m.color?.lerp(new T.Color(accents[q.q]),.10))}}}
  for(const s of this.packs.values())if(s.up){const d=Math.hypot(s.q.x-x,s.q.z-z),alive=g.foes.filter(f=>f.wild===s&&f.alive);if(!alive.length){s.up=false;s.cd=g.playT+180}else if(d>118){alive.forEach(f=>f.dispose());s.up=false}}
  if(this.oreN!==this.fillN){this.oreN=this.fillN;this.ores=[];for(let i=a-2;i<=a+2;i++)for(let j=b-2;j<=b+2;j++){const q=oreAt(i,j);if(q&&Math.hypot(q.x-x,q.z-z)<330)this.ores.push(q)}}
  const M=new T.Matrix4(),col=new T.Color();let n=0;for(const q of this.ores){if(this.took[q.id]>g.playT||n>=46)continue;M.makeRotationY(q.x);M.setPosition(q.x,groundY(q.x,q.z)+.5,q.z);this.ore.setMatrixAt(n,M);this.ore.setColorAt(n++,col.set({awn:'#e0b45a',gum:'#c98a4a',ore:'#d98a5a',iron:'#9aa4b0',tooth:'#e8e0cc',shell:'#8a6a9a'}[q.m]))}this.ore.count=n;this.ore.instanceMatrix.needsUpdate=true;if(this.ore.instanceColor)this.ore.instanceColor.needsUpdate=true
 }
 *inters(){
  const g=this.g,P=g.p.p;if(!outside(P.x,P.z))return;if(g.p.sack)return;
  if(this.critters)yield* this.critters.inters(g,P.x,P.z);
  for(const s of stops)if(Math.hypot(s.x-P.x,s.z-P.z)<30){const [a,b]=fromStop(s,2.6,1.1),[c,d]=fromStop(s,-4.6,-.4);yield {x:a,z:b,r:2.6,l:'在'+s.zh+'烤火',f:()=>this.rest(s)};yield {x:c,z:d,r:2.6,l:'細看'+s.zh,f:()=>{this.found(s);g.say([null,s.text,s.zh])}}}
  for(const s of sights)if(Math.hypot(s.x-P.x,s.z-P.z)<14){const [a,b]=fromSight(s,0,3);yield {x:a,z:b,r:3.6,l:'細看'+s.zh,f:()=>this.look(s)}}
  for(const q of this.ores||[])if(!(this.took[q.id]>g.playT)&&Math.hypot(q.x-P.x,q.z-P.z)<4)yield {x:q.x,z:q.z,r:2.4,l:'採集'+MAT[q.m],f:()=>{this.took[q.id]=g.playT+600;g.p.mat[q.m]+=2;g.ui.gain2(MAT[q.m],2);g.snd.play('get');g.save()}}
 }
 rest(s){const g=this.g;this.found(s);g.p.heal(1);g.p.st=100;g.snd.play('quest');g.ui.toast('手腳暖了，體力全滿。倒下的話會回到這裡',4);g.save()}
 found(s){if(this.seen[s.id])return;const g=this.g,[m,n]=s.gift;this.seen[s.id]=1;g.p.mat[m]+=n;g.p.gain(2200,120);g.ui.gain2(MAT[m],n);const c=stops.filter(q=>this.seen[q.id]).length;g.ui.toast(c===stops.length?'十六處路站都走到了。送信的人說，這張圖可以給你畫了':'路站　'+s.zh+'　'+c+' / '+stops.length,4);if(c===stops.length)g.p.gain(24000,1500);g.save()}
 // 高原上的地方：第一次細看記在地圖上。某件事發生以後會多一句
 look(s){const g=this.g;if(!this.seen[s.id]){this.seen[s.id]=1;g.p.gain(1600,90);const c=sights.filter(q=>this.seen[q.id]).length;g.ui.toast(c===sights.length?'十二處都看過了。高原上沒有人住的地方，也有人記得':'高原　'+s.zh+'　'+c+' / '+sights.length,4);if(c===sights.length)g.p.gain(18000,1200);g.save()}g.say([null,s.more&&s.more[0](g.tales.facts())?[...s.text,s.more[1]]:s.text,s.zh])}
 // 現在在哪：村子、路站、路名，離開路就是麥田
 spot(x,z){const h=hamlets.find(s=>Math.hypot(s.x-x,s.z-z)<VILLAGE);if(h)return {id:h.id,zh:h.zh,en:h.en,safe:true,kind:'hamlet'};const s=stops.find(s=>Math.hypot(s.x-x,s.z-z)<26);if(s)return {id:s.id,zh:s.zh,en:s.en,safe:true,kind:'stop'};const e=sights.find(s=>Math.hypot(s.x-x,s.z-z)<20);if(e)return {id:e.id,zh:e.zh,en:e.en,kind:'sight'};const q=road(x,z),{q:r,d}=nearest(x,z);if(d<345&&q.d<26)return {id:'gate'+r.i,zh:seas[r.i][1]+(z>r.z?'　南口':'　北口'),en:seas[r.i][2]+(z>r.z?' · South Gate':' · North Gate')};
  if(q.d<26&&q.way)return {id:q.way.id+'-road',zh:q.way.zh,en:q.way.en,kind:'way'};return {id:'wild',zh:'黑麥高原',en:'The Rye Plateau',kind:'wild'}}
 // 倒下之後回到哪：最近、去過的路站；都沒去過就回最近的城口
 back(x,z){const L=[...stops,...hamlets].filter(s=>this.seen[s.id]).map(s=>[s.x,s.z]);L.push([6,372],[380,122],[-390,110],[20,-400]);L.sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z));const [u,v]=L[0];return [u,v,Math.atan2(x-u,z-v)]}
 // ── 指路 ──  選一個地方，光柱就沿著路往前亮一段
 head(id){const g=this.g,q=goals().find(a=>a.id===id);this.route=q?plan(q):null;this.goal=q?{...q,zh:q.zh||seas[q.sea][1]}:null;this.leadT=0;this.step=null;if(q)g.solo?.('walk');g.ui.quest(g)}
 target(){
  const g=this.g,q=this.goal;if(!q)return null;const o=this.o,x=g.p.p.x+o.x,z=g.p.p.z+o.z;
  if(q.kind==='region'?Math.hypot(q.x-x,q.z-z)<250:q.kind==='city'?Math.hypot(x,z-134)<62:Math.hypot(q.x-x,q.z-z)<24){const n=q.zh;this.head('');g.ui.toast('到了　'+n,3);return null}
  if(!this.step||g.time>this.leadT||Math.hypot(this.step.x-x,this.step.z-z)<14){this.step=this.route.lead(x,z);this.leadT=g.time+.6}
  const s=this.step;return s?{x:s.x-o.x,z:s.z-o.z,name:'往'+q.zh+'　還有 '+(s.left>950?(s.left/1000).toFixed(1)+' 公里':Math.round(s.left/10)*10+' 公尺')}:null
 }
 flags(){const S=this.seen;return {flag_f052_waystations_all_visited:stops.every(q=>S[q.id]),flag_f052_caravan_crate_seen:!!S.crate}}
 rye(x,z){return ryeL(x,z)>.45}
 dump(){return {seen:Object.keys(this.seen),...(this.goal?{go:this.goal.id}:{})}}
 restore(s){this.seen={};if(Array.isArray(s?.seen))for(const id of s.seen)if(id==='crate'||[...stops,...hamlets,...sights].some(q=>q.id===id))this.seen[id]=1;this.took={};this.packs.clear();this.head(typeof s?.go==='string'?s.go:'')}
}
export {outside,groundY,standY,slopeAt,regions,nearest,edgeOf};
