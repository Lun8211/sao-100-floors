import {gardenMark,observe} from './nature.js';
import {openMarket,updateMarket,passers} from './market.js';
import {workshops,welcome,strideTime,showCraft} from './hosts.js';
import {streetMark} from './passport.js';
import {crown,shock,windup,inStrike} from './crests.js';
import * as T from 'three';
import {Human} from './rig.js';
import {grainGate,buildReach,prepareReach} from './reaches.js';
import {streetActions,southGate,charts,seas,IN,OUT,passages,errands,stroll,accents,chiefHP,chiefs,beasts,techniques,distance,fresh,jobs,goods,goodsName} from './routes.js';
import {regions,nearest} from './land.js';
import {voices,more} from './voices.js';
const types=['rat','weevil','guard'];
const nav=(m,name)=>({...m,name:name||m.name});
const prize=[2,1,1,2,2],FOG=new T.Color();
export class Crossing{
 constructor(g){this.g=g;this.i=-1;this.s=fresh();this.people=[];this.delay={}}
 get local(){return this.scene?.markers||charts[this.i]||[]}
 get chapter(){return Math.floor(this.s.step/3)}
 boxes(i){return charts[i].filter(m=>m.kind==='box'&&this.s.boxes[m.id]).length}
 available(m){
  if(m.kind==='foe')return !(this.delay[m.id]>this.g.playT);
  if(m.kind==='ore')return !(this.s.stock[m.id]>this.g.playT);
  if(m.kind==='box')return !this.s.boxes[m.id];
  if(m.kind==='chief')return !this.s.fallen[m.n]&&(m.n<7||this.boxes(this.i)>=4);
  return true
 }
 leave(){
  this.drop();if(this.i<0)return;
  const g=this.g;this.scene.dispose();this.scene=null;
  g.W.tod=this.tod;this.close();g.W.setTime();g.zone=null;g.ui.quest(g)
 }
 // 離開一區：人、燈、路人收起來，鏡頭外的世界換回主城
 close(){
  const g=this.g;this.i=-1;this.slide=null;
  this.people.forEach(h=>h.root.visible=false);
  this.pair?.forEach(h=>h.root.visible=false);this.walkers=null;
  this.caption?.remove();this.caption=this.cargo=null;this.voice=-1;
  g.W.pool[0].distance=16;g.W.pool[0].color.setHex(0xffb060);
  g.place='field';g.env=g.envs.field;g.W.room='field';g.W.snow.visible=true;g.W.outdoor();g.wild?.frame();
  g.shade.dirty=true;for(const h of Object.values(g.npc))h.root.visible=true
 }
 open(i,scene){
  const g=this.g,h=regions[i];this.tod=g.W.tod;this.scene=scene;this.i=i;this.delay={};
  scene.root.position.set(0,0,0);scene.root.visible=true;
  g.W.room=g.place='reach';g.W.snow.visible=false;g.W.hallLights([]);g.env=scene.env;g.shade.dirty=true;g.W.gi?.use('');
  g.W.lamps=g.wild?.base||g.W.lamps;g.wild?.frame(h.x,h.y,h.z);
  for(const n of Object.values(g.npc))n.root.visible=false
 }
 enter(q){
  const g=this.g,i=q.sea;
  g.clearFoes();g.p.lock=null;g.fx.clear();
  const ready=this.ghost?.i===i?this.finish():null;if(ready)this.ghost=null;this.leave();
  this.open(i,ready||buildReach(g,i));
  g.p.place(q.x,q.z,q.a);g.cam.pitch=.15;g.cam.yaw=q.a;g.camSnap=true;g.p.inv=2;if(g.wild)g.wild.warped=true;
  if(g.ally.on){g.ally.drop();g.ally.warp()}
  this.marketHour([.69,.39,.31,.765,.5,.865,.825,.732][i]);
  this.settle();
  if(!q.resume)this.s.track=q.track||'';this.nextSlide=9;g.ui.area([seas[i][1],seas[i][2]]);if(!q.resume)g.arrive('r'+i,seas[i][1]);g.ui.quest(g);this.tick(0)
 }
 marketHour(hour){const g=this.g;g.W.tod=hour;g.W.setTime();this.air();g.shade.dirty=true}
 // 區裡的霧色：林場偏藍，深井偏紅，其餘是淡淡的灰
 air(){
  const g=this.g,i=this.i;if(g.W.cine)return;
  g.scene.fog.density=(i===5?.0046:.0030)*(1+.6*g.W.night);
  g.scene.fog.color.lerp(FOG.setHex(i===5?0x313c56:i===6?0x947766:0xbac6d1),.35*(1-g.W.night))
 }
 settle(){
  const g=this.g,i=this.i;
  this.scene.markers??=charts[i].map(m=>m.kind==='npc'?{...m,phase:(m.n*3+i)%13}:m);
  this.speaker=null;this.residents=this.local.filter(m=>m.kind==='npc');
  openMarket(this);
  for(const m of this.residents){

   if(m.n===7&&this.people[7])this.people[7].root.visible=false;
   const variant=m.n===7?[3,0,1,2,1,3,2,0][i]:m.n%4;
   this.hosts??=[];
   let h=m.n===7?this.hosts[variant]:this.people[m.n];
   if(!h){
    const k=['marta','sig','osla','nilo'][variant];
    h=this.people[m.n]=new Human(g.A.glb[k],{style:k});g.scene.add(h.root);
    h.floorAt=(x,z)=>g.env.floorY(x,z)
   }
   if(m.n===7){this.hosts[variant]=h;this.people[7]=h}
   h.stop();h.talk=0;h.tw=0;h.look=0;m.elapsed=0;m.met=false;
   if(m.job&&!m.block)m.z=errands(m.n,m.phase).z;
   h.root.position.set(m.x,g.env.floorY(m.x,m.z),m.z);h.root.rotation.y=Math.atan2(-m.x,122-m.z);h.resetStride();h.root.visible=true;if(!m.block){
    // 讓巡走的碰撞體在沿途每個空間格都能查到。
    m.block=g.env.col.circle(m.x,m.z,m.job?8:.38);m.block.r=.38
   }
  }
  this.s.seen[i]=1;
  this.surge=0;this.breeze=0;
  this.vane=this.local.find(m=>m.kind==='vane');
  this.gates=passages(i)
 }
 // ── 走進走出 ──  快走到時先把那一區備好，貼在它真正的位置上；跨過口子才換座標原點，人、隊友和鏡頭一起移
 finish(){const q=this.ghost;if(!q)return null;if(q.steps){let r;while(!(r=q.steps.next()).done);this.raise(r.value)}return q.scene}
 raise(scene){
  const q=this.ghost,g=this.g,h=regions[q.i];q.steps=null;q.scene=scene;q.show=0;scene.root.position.set(h.x,h.y,h.z);scene.root.updateMatrixWorld(true);
  for(const c of scene.root.children){c.userData.was=c.visible;c.visible=false}for(const [,o] of scene.near)o.visible=false
 }
 drop(){const q=this.ghost;if(!q)return;if(q.steps)this.finish();q.scene?.dispose();this.ghost=null;this.g.shade.dirty=true}
 approach(){
  const g=this.g,P=g.p.p;if(!g.wild)return;this.gateLights();
  const {q,d}=nearest(P.x,P.z),R=g.q.low?470:620;let o=this.ghost;
  if(o&&(o.i!==q.i||d>R+170)){this.drop();o=null}
  if(!o&&d<R&&(g.mode==='play'||g.mode==='talk')){this.ghost={i:q.i,steps:prepareReach(g,q.i),scene:null,ready:false,show:0};return}
  if(!o)return;
  if(o.steps){if(d<IN+16)this.finish();else{const r=o.steps.next();if(r.done)this.raise(r.value)}if(o.steps)return}
  const S=o.scene,L=S.root.children;
  if(!o.ready){for(let n=0;n<(d<IN+16?999:2)&&o.show<L.length;n++){const c=L[o.show++];c.visible=c.userData.was}if(o.show>=L.length){o.ready=true;g.shade.dirty=true}}
  if(o.ready){const h=regions[o.i],p=this.lp??=new T.Vector3();S.animate(g.time,p.set(P.x-h.x,P.y-h.y,P.z-h.z));for(const [m,b] of S.near)b.visible=this.available(m)&&distance(p,m)<(g.q.low?62:94)}
  if(d<IN&&g.mode==='play'&&!g.p.dead)this.walkIn(q.i)
 }
 // 人、隊友、鏡頭一起移到新的原點
 rebase(x,y,z){
  const g=this.g,p=g.p,a=g.ally,mv=v=>{v.x+=x;v.y+=y;v.z+=z};
  for(const q of a.on?[p,a]:[p]){mv(q.p);q.y+=y;if(q.safe)mv(q.safe);q.h.shift(x,y,z);q.h.root.updateMatrixWorld(true)}
  for(const t of a.trail){t.x+=x;t.z+=z}if(p.sack)for(const k of ['x','y','z'])if(Number.isFinite(p.sack[k]))p.sack[k]+={x,y,z}[k];
  if(g.cam.f)mv(g.cam.f);mv(g.camera.position);g.camera.updateMatrixWorld();g.fx.clear();g.shade.dirty=true
 }
 walkIn(i){
  const g=this.g,h=regions[i],scene=this.finish();this.ghost=null;if(g.p.sack)g.p.dropSack();g.clearFoes();g.p.lock=null;
  for(const c of scene.root.children)if(c.userData.was)c.visible=true;
  this.open(i,scene);this.rebase(-h.x,-h.y,-h.z);this.settle();this.s.track='';this.nextSlide=9;
  g.ui.area([seas[i][1],seas[i][2]]);g.arrive('r'+i,seas[i][1]);g.ui.quest(g);g.save()
 }
 walkOut(){
  const g=this.g,i=this.i,h=regions[i],S=this.scene;g.clearFoes();g.p.lock=null;this.scene=null;this.s.track='';
  this.close();S.root.position.set(h.x,h.y,h.z);S.root.updateMatrixWorld(true);this.ghost={i,steps:null,scene:S,ready:true,show:1e9};
  this.rebase(h.x,h.y,h.z);g.W.setTime();g.zone=null;g.ui.quest(g);g.save()
 }
 // 城南門的金色麥粒
 gateLights(){const g=this.g;this.lights??=grainGate(g.W,g.W.g,true);this.lights(g.time,g.p.p,g.W.g.visible)}
 go(q){
  const g=this.g;
  if(!q?.ok||g.p.sack||g.fight()||!['field','reach'].includes(g.place)||g.p.dead||g.p.state!=='free')return g.ui.toast('放下糧袋，在野外脫離戰鬥並站穩後再出發');
  if(g.ui.pan)g.ui.close();
  if(q.sea==null)return g.travel(q);
  g.fade(()=>{this.enter(q);g.save()})
 }
 guide(){
  const s=this.s,i=this.i;if(i<0)return null;
  const way=this.g.wild?.target();if(way)return way;
  if(s.track===gardenMark(i).id)return gardenMark(i);
  if(s.track===streetMark(i).id)return streetMark(i);
  const list=this.local,find=k=>list.find(m=>m.kind===k);
  const m=this.gates?.find(a=>a.id===s.track)||s.track&&list.find(a=>a.id===s.track&&this.available(a));
  if(m){
   if(m.kind==='pass'&&m.side*this.g.p.p.z>241)return {...m,z:m.side*300};
   if(!m.job)return m;
   const n=m.n,t=s.tasks[m.id];
   if(!t||t>=prize[n]+1)return nav(m,m.name+' · '+m.job);
   const next=list.filter(a=>a.kind===['ore','rune','letter','foe','box'][n]&&this.available(a)&&!(this.delay[a.id]>this.g.playT))
    .sort((a,b)=>distance(a,this.g.p.p)-distance(b,this.g.p.p))[0];
   return next?nav(next,m.job+' · '+jobs[n]):m
  }
  if(this.chapter!==i)return nav(find('port'),this.chapter>=8?'糧道完結 · 回到驛站':'下一站 · '+seas[this.chapter][1]);
  const n=s.step%3;
  if(n===2)return i===7||s.fallen[i]?nav(find('port'),i===7?'選擇首批貨物':'校準斗秤'):find('chief');
  return list.find(a=>a.kind==='story'&&a.n===n)
 }
 save(){this.g.ui.quest(this.g);this.g.save()}
 track(m){this.g.solo('reach');this.s.track=m?.id||'';if(this.g.ui.pan)this.g.ui.close();this.save()}
 progress(n){
  const m=this.local.find(m=>m.job&&m.n===n);if(!m)return;
  const tasks=this.s.tasks,t=tasks[m.id];
  if(t>=1&&t<=prize[n]){tasks[m.id]++;this.g.ui.toast(m.job+'　'+t+' / '+prize[n]+(t===prize[n]?'　回報 '+m.name:''),3)}
 }
 talk(name,lines,cb){
  const g=this.g;g.mode='talk';g.p.v.set(0,0,0);g.ui.talk(name,lines,()=>{g.mode='play';cb?.()})
 }
 // 每個人白天、夜裡、這一區的事解決以後，說的話都不一樣；輪著說，不會兩次一樣
 voice1(m){
  const g=this.g,[day,night,after]=voices[this.i][m.n],[when,extra]=more[this.i][m.n],now=g.W.night>.45?night:day,H=g.tales.heard,key='m'+this.i+m.n;
  if(H&&!H[key]&&when(g.tales.facts())){H[key]=1;return extra}
  const L=this.chapter>this.i&&after?[after,now]:[now],k=(this.turns??={})[m.id]=((this.turns[m.id]??-1)+1);return L[k%L.length]
 }
 person(m){
  const g=this.g,n=m.n,t=this.s.tasks[m.id]||0,i=this.i;
  if(g.tales.hail(i+'-'+n,i))return;
  this.speaker=m.id;
  const host=this.people[n],local=workshops[this.i];
  if(host){m.met=true;host.play(t>prize[n]&&t!==9?'give':'yes')}
  if(n===5)return this.talk(m.name,[this.voice1(m)],()=>g.ui.forge(g));
  if(n===6)return this.talk(m.name,[this.voice1(m)],()=>g.folk.stall('r'+i));
  if(n===7){
   const hint=local[g.W.night>.45?2:1],ring=streetMark(this.i);
   return g.ui.choice(m.name+' · '+seas[this.i][1],[
    ['聊聊',g.W.night>.45?'爐子旁邊還有位子':'客人還沒到，正好有空',()=>this.talk(m.name,[this.voice1(m)])],
    ['看示範 · '+local[0],hint,()=>{
     if(this.scene.demo()){showCraft(g,host)}
     else g.ui.toast('稍等，這一輪還沒結束。')
    }],
    ['指路 · '+ring.name,this.s.marks[ring.id]?'已收驛印，仍可再試':'追蹤街口銅環',()=>this.track(ring)],
    [g.W.night>.45?'等到早市':'等到夜市','沿主街向北，過銅環後看左邊的掛旗',()=>{
     const morning=g.W.night>.45;
     g.fade(()=>{this.marketHour(morning?.39:.865);g.ui.toast(morning?'早市開張了':'夜市亮燈了',2)})
    }],
    ['歇一晚','免費回復體力與生命',()=>{g.p.heal(1);g.p.st=100;g.ui.toast('爐火又暖了起來')}],
    ['聽傳聞','隱藏首領',()=>this.talk(m.name,['煙瓦舊窯、螢麥林場、銅斗深井各有一頭藏起來的怪物。','在當地打開四只封蠟貨箱，牠就會在西北方現身。'])]
   ])
  }
  if(t===9)return this.talk(m.name,[this.voice1(m)]);
  if(t>prize[n]){
   this.s.tasks[m.id]=9;this.s.track='';g.p.gain(5600,680+this.i*60);g.p.pot++;this.save();
   return this.talk(m.name,[['繩子夠牢了。這次一件貨也不會少。','原來是第三車隊的旗。父親沒走錯路。','謝謝。遠處的哨燈剛才向我閃了兩下。','今天輪到我守夜，可以放心讓孩子出門了。','封蠟上有村子的印。這兩件貨明天就能裝車。'][n],voices[i][n][3],'收到珂爾與回復藥水 ×1。'])
  }
  const take=()=>{if(!t)this.s.tasks[m.id]=n===4?1+Math.min(2,this.boxes(this.i)):1;this.track(m)};
  this.talk(m.name,[this.voice1(m)],()=>g.ui.choice(m.name+'　／　'+m.job+'\n'+local[3+n],[[t?'繼續追蹤':'接受委託',jobs[n],take],['稍後再談','',()=>{}]]))
 }
 get seals(){return charts.reduce((n,a)=>n+Number(this.s.marks[a.find(m=>m.kind==='vane').id]===1),0)}
 wind(dt){
  if(this.g.mode!=='play')return;
  this.surge=Math.max(0,(this.surge||0)-dt);
  const t=this.surge;
  const wave=Math.max(0,Math.sin(this.g.playT*.52+this.i))**4;
  this.breeze=Math.max(.35*wave,Math.min(1,t/2,(6-t)*1.6))
 }
 use(m){
  const g=this.g,s=this.s,n=m.n,i=this.i,row=seas[i];
  if(!this.available(m))return;
  if(m.kind==='vane'){
   if(this.surge>0)return;
   this.surge=6;s.track='';
   if(s.marks[m.id]===1){g.ui.toast('再放風帆 · 已取得此地風印');return}
   s.marks[m.id]=1;
   const count=this.seals,qty=count===8?6:2,k=i%goods.length;
   g.p.mat[goods[k]]+=qty;
   g.snd.play('get');g.ui.gain2(goodsName[k],qty);
   g.ui.toast((count===8?'八驛風印集齊':'風印 '+count+' / 8')+' · '+m.name,4);
   this.save();return
  }
  if(m.kind==='npc')return this.person(m);
  if(m.kind==='port'){
   if(this.chapter===i&&s.step%3===2&&(i===7||s.fallen[i])){
    const finish=choice=>{s.step++;s.end=choice;s.track='';g.p.gain(16000,1800);this.save();
     this.talk(row[3],[row[8],choice?(choice==='bread'?'窯村趕上了晚飯。第二天，孩子們上山幫忙補種。':'種子趕上了山雨。天還沒亮，播種人就把自家的麵包分給窯村。'):'獲得 1,800 珂爾。下一站 · '+seas[i+1][1]],()=>g.ui.open('map'))};
    if(i===7)return g.ui.choice(row[6],[['先送麵粉','紅籃 · 讓窯村趕上晚飯',()=>finish('bread')],['先送種糧','藍籃 · 趕上最後一場雨',()=>finish('seed')]]);
    return finish('')
   }
   return g.ui.open('map')
  }
  if(m.kind==='story'){
   if(s.step!==i*3+n)return this.talk(row[1],[s.step>i*3+n?row[n===0?6:8]:'先循著前一站留下的線索走。']);
   s.step++;s.track='';this.save();return this.talk(row[3],n===0?[row[4],row[6]]:[row[7],i===7?row[6]:s.fallen[i]?'守衛已倒下，回驛站校準斗秤。':'前方傳來沉重的腳步聲。擊敗'+chiefs[i]+'，回驛站校準斗秤。'])
  }
  if(m.kind==='rune'||m.kind==='letter'){
   this.progress(m.kind==='rune'?1:2);g.ui.toast(m.kind==='rune'?'拓下第三車隊的車印':'信筒的銅片落了下去')
  }else{
   const box=m.kind==='box',k=(i+n)%6,qty=box?3:i===6&&k===3?6:2;
   if(box){s.boxes[m.id]=1;g.p.gain(700,240);this.progress(4)}
   else{s.stock[m.id]=Math.ceil(g.playT)+90;this.progress(0)}
   g.p.mat[goods[k]]+=qty;g.ui.gain2(goodsName[k],qty);g.snd.play('get');
   if(box&&this.boxes(i)===4&&[3,5,6].includes(i))g.ui.toast('西北方傳來異響，隱藏首領現身！',4)
  }
  if(m.id===s.track)s.track='';this.save()
 }
 *inters(){
  yield* passers(this);
  const flower=gardenMark(this.i);
  yield {...flower,r:2.72,l:'觀察 · '+flower.name,f:()=>observe(this)};
  yield {x:3.45,z:145,r:2.7,l:'查看本驛委託',f:()=>this.g.ui.open('log')};
  const ring=streetMark(this.i);
  yield {...ring,r:3.4,l:streetActions[this.i],f:()=>{
   this.scene.activate();this.g.snd.play('ui');
   const first=!this.s.marks[ring.id],tracking=this.s.track===ring.id;
   this.s.marks[ring.id]=1;if(tracking)this.s.track='';
   if(first||tracking)this.save();
   this.g.ui.toast((first?'取得驛印 · ':'')+ring.name,1.6)
  }};
  for(const m of this.local)if(!['chief','foe'].includes(m.kind)&&this.available(m)){
   const label=m.kind==='vane'?(this.surge>0?'風帆轉動中':this.s.marks[m.id]?'再放風帆':'放帆取風印'):m.kind==='npc'?m.name+' · '+(this.g.tales.turn(this.i+'-'+m.n,this.i)?.l||m.job||['鍛造','補給','旅店'][m.n-5]):m.kind==='port'&&this.guide()?.kind==='port'?this.guide().name:m.name;
   yield {...m,r:3.6,l:label,f:()=>this.use(m)}
  }
 }
 kill(f){
  const m=f.route;if(!m)return;
  this.delay[m.id]=this.g.playT+70;
  if(m.kind==='chief'){this.s.fallen[m.n]=1;this.g.ui.toast('討伐完成　'+m.name,4)}
  else this.progress(3);
  if(this.s.track===m.id)this.s.track='';this.save()
 }
 spawn(m){
  const g=this.g,b=m.kind==='chief',j=m.n%4,type=b?beasts[m.n]:types[(j===3?this.i: j)%3],k=b?m.n:(this.i*4+j)%10;
  const f=g.spawn(type,m.x,m.z),scale=b?1.55+.06*(m.n%4):.9+j*.09;
  f.route=m;f.name=m.name;f.D={...f.D,lv:68+this.i+(b?4:0),col:b?2500:180+this.i*33,exp:b?48000:13000,h:f.D.h*scale,dmg:b?.155+m.n*.006:.06+.007*this.i+.006*j};
  f.max=f.hp=b?chiefHP(m.n):Math.round(f.max*(1+this.i*.12+j*.07));f.r*=scale;f.hy*=scale;f.m.scale.multiplyScalar(scale);
  f.big=b||f.big;f.mats.forEach(mat=>mat.color?.lerp(new T.Color(b?0xe28a40:accents[this.i]),b?.38:.12+j*.07));
  if(b)f.crown=crown(f,m.n);f.special={k,wait:b?.35:1.1+j*.35};return f
 }
 skill(f,dt){
  const g=this.g,S=f.special;if(!S||!f.alive||g.mode!=='play')return;
  if(S.cast){
   if(f.st!=='chase'||f.down){S.cast.warn.end();f.crown?.motion.cancel();S.cast=null;return}
   const c=S.cast;c.left=Math.max(0,c.left-dt);
   if(c.left>1e-8)return;
   c.left=0;c.warn.end();
   const {x,z}=c;
   if(inStrike(c,g.p.p))g.p.hurt(f.D.dmg*1.2,c,{knock:6});
   if(f.crown){f.crown.impact();shock(g,c,S.k)}g.fx.chunk(new T.Vector3(x,c.y,z),14,4,.6,4);g.snd.play('slam',f.p);S.cast=null;return
  }
  if(!f.aware||f.st!=='chase'||(S.wait-=dt)>0||distance(g.p.p,f.p)>techniques[S.k][4]+1)return;
  const [name,shape,,d,r]=techniques[S.k],a=Math.atan2(g.p.p.x-f.p.x,g.p.p.z-f.p.z);
  const c={x:f.p.x,z:f.p.z,y:f.p.y,a,r,w:shape==='直線'?3:0,ang:shape==='扇形'?1.25:0,d,left:d};
  c.warn=g.fx.telegraph(c,g.env.floorY);S.cast=c;S.wait=f.route.kind==='chief'?(f.hp<f.max/2?2:3.8):6;
  f.yaw=a;f.cd=d+.35;f.v.set(0,0,0);if(f.crown)windup(f,d);else f.an({rat:'growl',weevil:'threat',guard:'alert'}[f.base]);g.ui.toast(f.name+' · '+name,d)
 }
 tick(dt){
  const g=this.g,P=g.p.p,W=g.W,i=this.i;if(i<0)return this.approach();
  if(Math.hypot(P.x,P.z)>OUT&&g.mode==='play'&&!g.p.dead)return this.walkOut();
  this.wind(dt);this.scene.animate(g.time,P);
  updateMarket(this,dt);
  W.mats.glass.emissiveIntensity=.8+2*W.night;
  if(i===4&&g.mode==='play'&&!g.p.dead){
   const s=this.slide;
   if(s){
    if((s.d-=dt)<=0){
     const point=new T.Vector3(s.x,s.y,s.z);
     g.fx.dust(point,34,6);g.fx.chunk(point,36,7,.9,9);g.snd.play('slam',point);
     if(distance(P,s)<s.r)g.p.hurt(.14,s,{knock:9});
     this.slide=null
    }
   }else if(P.z<60&&P.z>-207&&(this.nextSlide-=dt)<=0){
    this.slide={x:P.x,y:P.y,z:P.z,d:2.4,r:5.6};this.nextSlide=13;
    g.fx.telegraph(this.slide);g.ui.toast('碎石崩落 · 離開紅圈',2)
   }
  }
  W.sunT.copy(P);W.sunP.copy(P).addScaledVector(W.su.uSun.value,145);
  W.sunP.y=Math.max(P.y+44,W.sunP.y);
  if(W.night>.35){
   W.hemi.intensity=1.86;W.sun.intensity=1.35;W.sun.color.setHex(0xffdfb4);
   W.pool.forEach((light,n)=>{
    // 這段主街沒有橋燈，重用第一盞光源。切回橋區前漸暗。
    if(n===0&&P.z>106){
     light.position.set(-2.5,2.92,126);light.distance=10;
     light.color.setHex(i===5?0xa7f8ff:0xffca85);
     light.intensity=13*Math.max(0,Math.min(1,(20-Math.hypot(P.x+3,P.z-126))/8));
     return
    }
    if(n===0){light.color.setHex(0xffb060);light.distance=16}
    const z=83-14*Math.round((83-P.z)/14)+14*(n-1);
    light.position.set(0,g.env.floorY(0,z)+3,z);
    light.intensity=z>0&&z<90?28+3*Math.sin(3*g.time+n):0
   })
  }
  else for(const light of W.pool)light.intensity=0;
  for(const [m,o] of this.scene.near)o.visible=this.available(m)&&distance(P,m)<(g.q.low?62:94);
  if(g.mode!=='talk')this.speaker=null;
  for(const m of this.residents){
   const h=this.people[m.n],d=distance(m,P);
   const visible=d<(g.q.low?42:66);
   if(visible&&!h.root.visible)h.resetStride();
   h.root.visible=visible;
   if(m.job){
    const pin=this.scene.pins[m.n],t=this.s.tasks[m.id]||0;
    pin.visible=t!==9&&d<32&&d>2&&g.mode==='play';
    if(pin.visible){
     pin.position.set(m.x,g.env.floorY(m.x,m.z)+2.28+.052*Math.sin(g.time*3+m.n),m.z);
     pin.material=this.scene.tones[t>prize[m.n]?2:t?1:0];
     pin.rotation.y=g.time*1.45
    }
   }
   const pose=m.job?stroll(m,g,dt):null;
   if(pose)h.root.position.set(m.x,g.env.floorY(m.x,m.z),m.z);
   if(!h.root.visible){m.met=false;m.elapsed=m.walked=0;continue}
   const talking=this.speaker===m.id&&g.mode==='talk';
   h.talk=talking?1:0;
   if(g.mode==='play'){
    const greet=welcome(m,d,W.night>.45,dt);
    if(greet&&!h.act)h.play(greet,.93+.035*m.n)
   }
   const elapsed=strideTime(m,d,dt,g.q.low,pose?.speed||0);
   if(!elapsed)continue;
   const a=g.cut?.craft&&m.n===7?-.59:talking?Math.atan2(P.x-m.x,P.z-m.z):pose?.yaw??(d<4.5?Math.atan2(P.x-m.x,P.z-m.z):Math.atan2(-m.x,122-m.z));
   const delta=a-h.root.rotation.y,angle=Math.atan2(Math.sin(delta),Math.cos(delta));
   h.root.rotation.y+=Math.max(-6*elapsed,Math.min(6*elapsed,angle*(1-Math.exp(-9*elapsed))));
   h.look+=(Math.max(-.55,Math.min(.55,angle))-h.look)*(1-Math.exp(-13*elapsed));
   // 低幀率下把過長的一步拆開，保留動作時間。
   const steps=Math.ceil(elapsed/.05);
   for(let n=0;n<steps;n++)h.update(elapsed/steps,m.strideSpeed)
  }
  for(const f of g.foes)if(f.route&&!f.gone){
   if(f.alive&&distance(f.p,P)>72)f.dispose();else {this.skill(f,dt);f.crown?.update(g.time,dt)}
  }
  g.foes=g.foes.filter(f=>!f.gone);
  if(g.mode==='play'&&!g.p.dead)for(const m of this.local){
   if((m.kind==='foe'||m.kind==='chief')&&distance(P,m)<44&&this.available(m)&&!(this.delay[m.id]>g.playT)&&!g.foes.some(f=>f.route===m))this.spawn(m)
  }
 }
}
