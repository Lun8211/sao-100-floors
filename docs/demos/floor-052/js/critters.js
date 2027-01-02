// 高原上不打人的三種：麥秧雞、石磨牛、風鳶（做法沿用第 29 層 v0.55 的 critters.js：位置由座標算出來，每次來都在同一個地方）
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {groundY,road,slopeAt,outside,stops,hamlets,fromHamlet,ryeL,nearest,edgeOf,prepare} from './land.js';
import {clamp,smooth} from './util.js';
const TAU=Math.PI*2,CELL=120,h2=(i,j,k=0)=>{const s=Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453;return s-Math.floor(s)};
const paint=(g,f)=>{const q=g.index?g.toNonIndexed():g,p=q.attributes.position,c=new Float32Array(p.count*3),k=new T.Color();q.deleteAttribute('uv');for(let i=0;i<p.count;i++)k.set(f(p.getX(i),p.getY(i),p.getZ(i))).toArray(c,i*3);q.setAttribute('color',new T.BufferAttribute(c,3));return q};
const ball=(x,y,z,a,b,c,f,n=8)=>paint(new T.SphereGeometry(1,n,Math.max(5,n-2)).scale(a,b,c).translate(x,y,z),f),rod=(x,y,z,r,l,f,tx=0,tz=0)=>paint(new T.CylinderGeometry(r,r*.9,l,5).rotateX(tx).rotateZ(tz).translate(x,y,z),f);
// 麥秧雞朝 +z：灰褐身體、黑條紋、橘嘴
const crake=()=>{const b=(x,y,z)=>Math.sin(x*70+z*26)>.45&&y>.14?'#4a3b2a':y<.13?'#cdbb96':'#8f744a',L=[ball(0,.17,-.02,.085,.085,.15,b),ball(0,.27,.12,.045,.05,.055,()=>'#8a8478'),ball(0,.2,-.18,.03,.04,.06,()=>'#5d4a33',6),paint(new T.ConeGeometry(.014,.05,4).rotateX(Math.PI/2).translate(0,.265,.19),()=>'#d98a34')];for(const s of [-1,1])L.push(rod(s*.035,.05,0,.008,.11,()=>'#b88a4e'),ball(s*.03,.285,.155,.009,.009,.007,()=>'#1b1512',5));return mergeGeometries(L)};
// 石磨牛：肩膀高、角短、背上搭一塊麻布。頭的部分在著色器裡點頭
const ox=()=>{const b=(x,y,z)=>y<.62?'#6b5442':Math.sin(x*9+z*7)>.7?'#a88f74':'#8a6f57',L=[ball(0,1.02,-.1,.44,.44,.86,b,12),ball(0,1.22,.46,.38,.36,.42,b,10),ball(0,1.16,1.16,.19,.21,.3,b,9),ball(0,1.07,1.42,.145,.13,.12,()=>'#c9b39a',8),paint(new T.BoxGeometry(.86,.03,.72).translate(0,1.47,-.2),(x,y,z)=>Math.abs(z+.2)>.28?'#c65a3a':'#d8c49a')];for(const s of [-1,1]){L.push(paint(new T.BoxGeometry(.03,.34,.72).rotateZ(s*.18).translate(s*.45,1.31,-.2),(x,y,z)=>Math.abs(z+.2)>.28?'#c65a3a':'#d8c49a'),ball(s*.25,1.28,1.1,.1,.045,.06,b,6),paint(new T.ConeGeometry(.045,.3,6).rotateZ(-s*1.05).translate(s*.27,1.42,1.12),()=>'#e6dcc2'),ball(s*.15,1.22,1.34,.022,.026,.018,()=>'#17110d',5));for(const z of [-.66,.46])L.push(rod(s*.22,.38,z,.1,.76,(x,y)=>y<.12?'#2f2620':'#7a604a'))}L.push(rod(0,.85,-.98,.025,.7,()=>'#5b4636',.14),ball(0,.5,-1.04,.05,.09,.05,()=>'#3a2c22',5));return mergeGeometries(L)};
// 風鳶：長翅、叉尾，翅膀在著色器裡拍
const kite=()=>{const w=s=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,.14,0,0,-.13,s*.55,.02,.10, s*.55,.02,.10,0,0,-.13,s*.52,.02,-.10, s*.55,.02,.10,s*.52,.02,-.10,s*1.12,.03,-.06],3));g.computeVertexNormals();return paint(g,x=>Math.abs(x)>.8?'#2f2a28':Math.abs(x)>.4?'#8f5a3a':'#a8683f')},tail=new T.BufferGeometry();tail.setAttribute('position',new T.Float32BufferAttribute([0,0,-.2,-.16,0,-.56,0,0,-.42, 0,0,-.2,0,0,-.42,.16,0,-.56],3));tail.computeVertexNormals();return mergeGeometries([ball(0,0,0,.075,.07,.24,(x,y)=>y<0?'#d9c3a0':'#7a4c31'),ball(0,.03,.24,.055,.055,.07,()=>'#d8d2c6'),paint(tail,()=>'#a8683f'),w(-1),w(1)])};
export const CRITTERS=[
 {id:'crake',zh:'麥秧雞',en:'Rye Crake',home:'路邊的黑麥田，離路十到四十公尺',habit:'一隻大的帶三到五隻小的。看到人先蹲下，十公尺內才鑽進麥子裡，走遠了會再出來。',diet:'落在地上的麥粒、麥蛾的幼蟲'},
 {id:'ox',zh:'石磨牛',en:'Millstone Ox',home:'八個村子，每村一頭，拴在街尾',habit:'背上的麻布是村子的顏色。推磨的時候不叫，休息才叫。',diet:'麥稈、麩皮，偶爾有人給的鹽塊'},
 {id:'kite',zh:'風鳶',en:'Gale Kite',home:'十六個路站上空',habit:'一直繞圈，幾乎不拍翅。陣風來之前會先降下來，比路標的布條早一點。',diet:'食穗鼠、蛙，還有旅人掉的乾糧'}
];
// 村子的朝向要等路鋪好才知道，用到的時候再算
let OX=null;export const oxen=()=>OX||=(prepare(),hamlets.map((s,i)=>{const [x,z]=fromHamlet(s,i%2?-7.4:7.4,-39);return {i,x,z,a:s.a+(i%2?1.2:-1.2)}}));
// 有麥田、離路不太遠、不太陡的格子才有麥秧雞
export function covey(i,j){if(h2(i,j)<.42)return null;const x=(i+.25+.5*h2(i,j,1))*CELL,z=(j+.25+.5*h2(i,j,2))*CELL;if(!outside(x,z)||edgeOf(x,z)<420||Math.hypot(x-800,z+906)>2300||nearest(x,z).d<320||ryeL(x,z)<.42||slopeAt(x,z)>.5)return null;if(stops.some(s=>Math.hypot(s.x-x,s.z-z)<34)||hamlets.some(s=>Math.hypot(s.x-x,s.z-z)<60))return null;const d=road(x,z).d;return d<9||d>70?null:{id:i+','+j,x,z,n:4+(h2(i,j,3)*3|0),a:h2(i,j,4)*TAU}}
export class Critters{
 constructor(parent,low){
  const mat=(key,body)=>{const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:key==='kite'?T.DoubleSide:T.FrontSide});if(body){m.onBeforeCompile=s=>{s.uniforms.uF=this.beat;s.vertexShader='uniform float uF;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+body)};m.customProgramCacheKey=()=>'cr52'+key}return m};this.beat={value:0};
  const one=(g,m,n,name)=>{const o=new T.InstancedMesh(g,m,n);o.name=name;o.count=0;o.frustumCulled=false;o.castShadow=name==='oxen'&&!low;o.receiveShadow=true;parent.add(o);return o};
  this.birds=one(crake(),mat('crake'),low?12:24,'crakes');this.ox=one(ox(),mat('ox','float n_=smoothstep(.55,1.2,position.z)*(.5+.5*sin(uF*.7))*.34;transformed.y-=n_*position.z*.55;transformed.z-=n_*.12;'),2,'oxen');this.kites=one(kite(),mat('kite','transformed.y+=abs(position.x)*(.16+.20*max(0.,sin(uF*.55))*sin(uF*5.));'),low?4:9,'kites');
  this.R=low?64:96;this.sets=new Map();this.M=new T.Matrix4();this.Q=new T.Quaternion();this.E=new T.Euler();this.P=new T.Vector3();this.S=new T.Vector3();this.drop=0
 }
 clear(){for(const m of [this.birds,this.ox,this.kites]){m.count=0;m.visible=false}this.list=[]}
 set(m,i,x,y,z,a,s=1,pitch=0,roll=0){m.setMatrixAt(i,this.M.compose(this.P.set(x,y,z),this.Q.setFromEuler(this.E.set(pitch,a,roll,'YXZ')),this.S.setScalar(s)))}
 update(g,dt,x,z){
  const t=g.time,R=this.R,a=Math.floor(x/CELL),b=Math.floor(z/CELL),W=g.W;this.beat.value=t;let n=0;this.list=[];
  const v=this.was&&dt>0?Math.hypot(x-this.was[0],z-this.was[1])/dt:0;this.was=[x,z];this.fast=(this.fast||0)+(Math.min(v,12)-(this.fast||0))*Math.min(1,dt*6);
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
   let q=this.sets.get(i+','+j);if(q===undefined){const c=covey(i,j);q=c&&{...c,run:0,hide:0,walk:0};this.sets.set(i+','+j,q)}if(!q)continue;const D=Math.hypot(q.x-x,q.z-z);if(D>R)continue;this.list.push(q);
   // 慢慢走可以靠得比較近。受驚就往麥子深處跑，跑完就看不到
   if(!q.run&&D<(this.fast>4?15:8)){q.run=t;q.ra=Math.atan2(q.x-x,q.z-z)}if(q.run&&t-q.run>45&&D>40)q.run=0;
   const e=q.run?t-q.run:0;if(e>2.6)continue;const go=q.run?e*5.2:0,tight=this.fast>4||D<16;
   for(let k=0;k<q.n&&n<this.birds.instanceMatrix.count;k++){const lag=k*.34,A=q.run?q.ra+Math.sin(e*4+k)*.3:q.a+Math.sin(t*.11+q.a)*1.2,u=t*.35+q.a,X=q.run?q.x+Math.sin(q.ra)*Math.max(0,go-lag)-Math.cos(q.ra)*lag*.4:q.x+Math.cos(u)*2.2-Math.sin(A)*lag,Z=q.run?q.z+Math.cos(q.ra)*Math.max(0,go-lag)+Math.sin(q.ra)*lag*.4:q.z+Math.sin(u)*2.2-Math.cos(A)*lag,peck=!q.run&&!tight&&(t*.5+k*.37)%1>.6?.55:0;this.set(this.birds,n++,X,groundY(X,Z)-(tight&&!q.run?.07:0)+(q.run?Math.abs(Math.sin(t*22+k))*.04:0),Z,q.run?A:-u,(k?.52:1)*clamp((2.6-e)*2,.01,1)*1.5,peck)}
  }
  let o=0;for(const s of oxen()){const d=Math.hypot(s.x-x,s.z-z);if(d>R+20||o>1)continue;this.set(this.ox,o++,s.x,groundY(s.x,s.z),s.z,s.a,1.05);if(d<1.3&&g.mode==='play'){const k=1.3/(d||1);g.p.p.x=s.x+(x-s.x)*k;g.p.p.z=s.z+(z-s.z)*k}}
  // 陣風前先往下掉：看到風鳶降下來，就該找地方站穩
  this.drop+=((W.warn>0||W.gust>.1?1:0)-this.drop)*Math.min(1,dt*1.6);let w=0;
  for(const s of stops){const d=Math.hypot(s.x-x,s.z-z);if(d>R*2)continue;for(let k=0;k<3&&w<this.kites.instanceMatrix.count;k++){const r=13+k*5,u=t*(.24-.03*k)+k*2.1+s.x,y=s.y+lerp(21+k*4,8+k*2.4,this.drop);this.set(this.kites,w++,s.x+Math.cos(u)*r,y+Math.sin(t*.6+k)*1.2,s.z+Math.sin(u)*r,-u,1.25,0,-.32)}}
  for(const [m,c] of [[this.birds,n],[this.ox,o],[this.kites,w]]){m.count=c;m.visible=c>0;m.instanceMatrix.needsUpdate=c>0}
  if(this.sets.size>90)this.sets.clear()
 }
 *inters(g,x,z){
  const T=g.tales,note=id=>{const b=1<<CRITTERS.findIndex(c=>c.id===id),o=T.heard.critter|0;if(!(o&b)){T.heard.critter=o|b;g.ui.toast('生態觀察簿　多了一頁',3);g.save()}};
  for(const s of oxen())if(Math.hypot(s.x-x,s.z-z)<3.4)yield {x:s.x,z:s.z,r:3.2,l:'摸摸石磨牛',f:()=>{note('ox');T.say([null,'牛的脖子很暖，皮底下的肉一抽一抽的。','牠把頭低下來，用角輕輕推了推你的口袋，知道裡面有麥子。',T.facts().mule?'旁邊的人說，空輪集那頭騾子有了名字以後，這頭牛就常常往那邊看。':'背上那塊麻布縫著村子的名字，洗到看不太清楚了。'])}};
  for(const q of this.list||[])if(!q.run&&Math.hypot(q.x-x,q.z-z)<12)yield {x:q.x,z:q.z,r:12,d:8.5,l:'蹲下來看麥秧雞',f:()=>{note('crake');T.say([null,'你蹲下來。大的那隻停住，脖子伸得很直，小的全部變成石頭。','數到十，牠們又開始走。一隻跟一隻，走在收割的人留下來的那條空行裡。'])}};
  for(const s of stops)if(Math.hypot(s.x-x,s.z-z)<16)yield {x:s.x,z:s.z,r:16,d:8.7,l:'抬頭看風鳶',f:()=>{note('kite');T.say([null,'三隻風鳶在路站上頭繞圈，翅膀幾乎不動。',this.drop>.4?'牠們正在往下掉。下一口氣，風就到了。':'送信的人說，牠們往下掉的時候，就該把帽子按住。'])}}
 }
}
function lerp(a,b,k){return a+(b-a)*k}
