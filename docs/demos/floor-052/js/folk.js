// 城裡和八個村子的三十位居民：白天上工、夜裡換地方或回家。走近了才把人叫出來，走遠就收起來（做法沿用第 29 層 v0.55 的 neighbors.js）
import {folks,KNOCK} from './folkdata.js';
import {innWeather} from './voices.js';
import {rumours} from './hearsay.js';
import {stalls,price,eat} from './shops.js';
import {hamlets,fromHamlet,edgeOf} from './land.js';
import {Human,hammerMesh,ladleMesh} from './rig.js';
import {figure} from './dust.js';
import {wrapA,damp,dampA} from './util.js';
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),OUT=384;
export const shiftAt=h=>{h=(h%24+24)%24;return h<6||h>=20?'night':'day'};
// 村子的座標轉成整層的座標
export const spotOf=(r,p)=>{if(r.place==='town')return {x:p[0],z:p[1],yaw:p[2]||0};const s=hamlets[+r.place[1]],[x,z]=fromHamlet(s,p[0],p[1]);return {x,z,yaw:(p[2]||0)+s.a}};
export class Folk{
 constructor(g){
  this.g=g;this.T=0;this.low=g.q.low;
  this.L=folks.map(r=>({r,h:null,x:0,z:0,yaw:0,act:'yes',inside:true,walk:null,wait:3+Math.random()*6,town:r.place==='town'}));
  this.settle()
 }
 goal(q){const r=q.r,p=r.at[shiftAt(this.g.W.tod*24)];if(p)return {...spotOf(r,p),act:p[3]||'yes',inside:false};const d=r.door||(r.at.day||r.at.night);return {...spotOf(r,d),act:'yes',inside:true}}
 settle(){this.facts=this.g.tales.facts();for(const q of this.L)this.put(q,this.goal(q))}
 floor(x,z){return this.g.envs.field.floorY(x,z)}
 get col(){const P=this.g.p.p;return edgeOf(P.x,P.z)>OUT-4?this.g.wild.col:this.g.W.col}
 put(q,a){Object.assign(q,a);q.walk=null;if(q.h){q.h.root.position.set(q.x,this.floor(q.x,q.z),q.z);q.h.root.rotation.y=q.yaw;q.h.resetStride();if(q.inside)q.h.root.visible=false}}
 find(id){return this.L.find(q=>q.r.id===id)}
 pos(q){return q.h&&q.walk?q.h.root.position:q}
 at(id){const q=this.find(id);if(!q)return null;const p=this.pos(q);return {x:p.x,z:p.z}}
 human(id){const q=this.find(id);return q?.h?.root.visible?q.h:null}
 // 沒說過的新話先說，都說過就照順序輪
 line(q){
  const f=this.facts=this.g.tales.facts(),H=this.g.tales.heard,key=q.r.id,S=q.r.say;let m=H[key]|0,c=-1;
  for(let i=S.length-1;i>=0;i--)if(!(m>>i&1)&&S[i][0]&&S[i][0](f)){c=i;break}
  if(c<0)for(let i=0;i<S.length;i++)if(!(m>>i&1)&&!S[i][0]){c=i;break}
  if(c<0){const open=S.map((s,i)=>i).filter(i=>!S[i][0]||S[i][0](f));q.turn=((q.turn??-1)+1)%open.length;c=open[q.turn]}
  H[key]=m|1<<c;return S[c][1]
 }
 talk(q){
  const g=this.g,r=q.r;if(g.p.sack)return g.ui.toast('先放下糧袋',2);if(g.tales.hail(r.id,-1))return;
  g.tales.say([r.id,...this.line(q)],r.inn?()=>this.inn(q):r.shop?()=>this.stall(r.shop):r.tell?()=>this.gossip(q):null)
 }
 stall(id){const g=this.g,S=stalls[id];if(S.night&&!(g.W.night>.45))return;g.ui.stallId=id;g.ui.open('stall')}
 knock(q){const g=this.g,r=q.r,t=g.tales.turn(r.id,-1);g.snd.play('clack',g.p.p,.6);if(t&&!t.fresh)return g.tales.say([null,'你敲了三下。門開了一條縫，'+r.zh+'提著燈站在裡面。'],()=>g.tales.run(t.t));g.tales.say([null,...[].concat(r.knock||KNOCK)])}
 // 三則傳聞一則一則講；都聽過了，就照順序再講一次
 gossip(q){
  const g=this.g,T=g.tales,next=rumours.find(r=>!T.rum[r.id]),left=rumours.find(r=>T.rum[r.id]===1);
  g.ui.choice(q.r.zh+'的板凳',[[next?'再聽一則':'把三則重聽一遍',next?'「'+next.zh+'」':'都聽過了，可是他講得每次都不太一樣',()=>{const r=next||rumours[this.again=((this.again??-1)+1)%rumours.length];T.hear(r)}],...(left?[['去看過了沒有','「'+left.zh+'」還沒有親眼看過',()=>T.say([q.r.id,'聽來的跟看來的，是兩種東西。',left.todo+'。看完不用告訴我對不對，你自己知道就好。'])]]:[]),['今天先這樣','',()=>{}]])
 }
 inn(q){
  const g=this.g,P=g.p,f=g.tales.facts(),c=price(g,'bed',1,f),sky=f.haze?innWeather.haze:f.wet?innWeather.wet:f.cloud?innWeather.cloud:null;
  g.ui.choice('旅店「歇秤」　／　佩兒'+(sky?'\n'+sky[g.W.tod*8%sky.length|0]:''),[['住一晚，'+c.col+' 珂爾',(c.why?c.why+'。':'')+'體力全滿，睡到天亮，附一碗早粥',()=>{if(P.col<c.col)return g.tales.say(['pell','珂爾不夠？那你睡爐子旁邊，不收錢。','早粥沒有。……好啦，半碗。'],()=>this.sleep(0));P.col-=c.col;this.sleep(1)}],
   ['聽樓下的客人聊天','一碗茶的時間',()=>{const r=rumours.find(r=>!g.tales.rum[r.id]);if(r)return g.tales.say([null,'靠窗那桌在小聲說話，說的是「'+r.zh+'」。','佩兒把杯子放下：「這種事要聽柯文講，他在東邊的秤心集。不過你都聽到了。」'],()=>{g.tales.rum[r.id]=1;g.ui.toast('傳聞　'+r.zh+'　'+r.todo,4.5);g.save()});g.tales.say([null,'今晚的客人都在說別的：誰家的貓回來了，哪條路好走。','那三則傳聞，大家已經改口說「聽說有人去看過」。'])}],['坐一下就走','',()=>{}]])
 }
 sleep(meal){const g=this.g,P=g.p;g.fade(()=>{g.W.tod=.27;g.W.setTime();P.hp=P.max;P.st=100;if(meal)eat(g,'porridge');this.settle();g.shade.dirty=true;if(!meal)g.ui.toast('天亮了',3);g.save()})}
 *inters(){
  const P=this.g.p.p;for(const q of this.L){const p=this.pos(q);if(Math.abs(p.x-P.x)>4||Math.abs(p.z-P.z)>4)continue;if(q.inside&&!q.walk){yield {x:q.x,z:q.z,r:2.6,l:'敲'+q.r.zh+'的門',f:()=>this.knock(q)};continue}const t=this.g.tales.turn(q.r.id,-1);yield {x:p.x,z:p.z,r:2.8,l:t?q.r.zh+' · '+t.l:'和'+q.r.zh+'說話',f:()=>this.talk(q)}}
 }
 summon(q){
  const g=this.g,r=q.r,k=r.base,h=q.h=new Human(g.A.glb[k],{style:k==='nilo'?'yandi':k==='osla'?'sig':k,scale:r.scale||1,prop:Object.values(r.at).some(p=>p?.[3]==='forge')?hammerMesh():Object.values(r.at).some(p=>p?.[3]==='stir')?ladleMesh():null}),m=h.mesh.material.clone();
  m.userData={};m.color.set(r.tint||'#fff');figure(m);h.mesh.material=m;if(h.y.faceMesh)h.y.faceMesh.material.color.set('#ffffff').lerp(m.color.clone().set(r.tint||'#fff'),.35);
  h.root.name='folk-'+r.id;g.scene.add(h.root);if(!this.low)g.W.gi?.attach(h.root);h.root.position.set(q.x,this.floor(q.x,q.z),q.z);h.root.rotation.y=q.yaw;h.resetStride();return h
 }
 hide(){for(const q of this.L)if(q.h)q.h.root.visible=false}
 *humans(){for(const q of this.L)if(q.h)yield q.h}
 update(dt){
  const g=this.g,P=g.p.p,R=this.low?44:70;if(g.place!=='field'||g.cut&&g.mode==='cut'&&!g.p){this.hide();return}
  let made=false;if((this.T-=dt)<=0){this.T=.6;this.facts=null;for(const q of this.L){const a=this.goal(q),b=q.walk||q;if(b.x===a.x&&b.z===a.z&&b.inside===a.inside)continue;const d=gap(this.pos(q),P);if(d>R-6||gap(q,a)>40||!q.h){this.put(q,a);continue}q.walk={...a,t:0,a:0,s:0};q.inside=false}}
  const near=this.L.filter(q=>!q.inside||q.walk).map(q=>[gap(this.pos(q),P),q]).filter(([d])=>d<R).sort((a,b)=>a[0]-b[0]).slice(0,this.low?5:10).map(a=>a[1]),col=this.col;
  for(const q of this.L){
   const on=near.includes(q);if(!on){if(q.h)q.h.root.visible=false;if(q.walk)this.put(q,q.walk);continue}
   if(!q.h){if(made||g.mode!=='play')continue;made=true;this.summon(q)}
   const h=q.h,p=h.root.position,d=gap(p,P);h.root.visible=true;h.y.lod(this.low||d>13);h.y.cast(!this.low&&d<g.W.shR);let v=0,face=q.yaw;
   if(q.walk){
    const w=q.walk,dx=w.x-p.x,dz=w.z-p.z,e=Math.hypot(dx,dz);w.t+=dt;if(e<.3||w.t>34){this.put(q,{x:w.x,z:w.z,yaw:w.yaw,act:w.act,inside:w.inside});continue}
    if(d>1.5&&!h.talk){if(w.s>0)w.s-=dt;else w.a=0;face=Math.atan2(dx,dz)+w.a;v=Math.min(1.15,e*2+.3);const a=h.root.rotation.y,sp=v*Math.max(0,Math.cos(wrapA(face-a))),o={x:p.x+Math.sin(a)*sp*dt,z:p.z+Math.cos(a)*sp*dt};col.resolve(o,.34,p.y);const moved=Math.hypot(o.x-p.x,o.z-p.z);if(moved<sp*dt*.35&&w.s<=0){w.side=-(w.side||-1);w.a=w.side*1.15;w.s=1.1}p.x=o.x;p.z=o.z}
   }else{
    // 站著的人：手上有活就做，有人走近就抬頭打招呼；玩家不會穿過他們
    if((q.wait-=dt)<0&&!h.talk&&!h.act&&g.mode==='play'){q.wait=5+Math.random()*7;h.play(q.act)}
    if(d<6.5&&!h.seen&&!h.talk){h.seen=true;if(!h.act)h.play('wave')}if(d>26)h.seen=false;
    if(d<.72&&g.mode==='play'&&Math.abs(P.y-p.y)<2){const k=.72/(d||1);P.x=p.x+(P.x-p.x)*k;P.z=p.z+(P.z-p.z)*k}
   }
   p.y=this.floor(p.x,p.z);const a=wrapA(Math.atan2(P.x-p.x,P.z-p.z)-h.root.rotation.y);h.look=damp(h.look,d<7?Math.max(-1,Math.min(1,a)):0,4,dt);
   h.root.rotation.y=dampA(h.root.rotation.y,h.talk?h.face:face,4,dt);h.update(dt,v,0)
  }
 }
}
export {folks};
