// 居民故事的流程：接下、走到下一步、選擇、結局、旗標、存檔。文字都在 stories.js（流程沿用第 29 層 v0.55 的做法，改成跨區也能走）
// 狀態只有數字：n 是 0 沒接、1 起是進行到第幾步、steps.length+1 是做完；e 是選了哪個結局；v 是中途選的東西。
import {tales,taleById,spots} from './stories.js';
import {folkById} from './folkdata.js';
import {seas,charts} from './routes.js';
import {regions,stops,edgeOf} from './land.js';
import {plan} from './wayfind.js';
import {MAT,NAMES} from './data.js';
import {rumours} from './hearsay.js';
import {asides} from './voices.js';
const has=(P,need)=>Object.entries(need||{}).every(([k,n])=>P.mat[k]>=n);
export const listing=o=>Object.entries(o||{}).map(([k,n])=>MAT[k]+' ×'+n).join('、');
export const villager=id=>{const m=/^(\d)-(\d)$/.exec(id);return m?charts[+m[1]].find(q=>q.kind==='npc'&&q.n===+m[2]):null};
export const nameOf=id=>folkById[id]?.zh||villager(id)?.name||(NAMES[id]||id).split(' ').at(-1);
const far=m=>m>950?(m/1000).toFixed(1)+' 公里':Math.max(10,Math.round(m/10)*10)+' 公尺';
export class Tales{
 constructor(g){this.g=g;this.restore()}
 restore(d={}){
  d=d&&typeof d==='object'?d:{};
  this.s={};this.track=typeof d.track==='string'&&taleById[d.track]?d.track:'';this.heard={};
  if(d.heard&&typeof d.heard==='object')for(const [k,v] of Object.entries(d.heard))if(Number.isInteger(v)&&v>=0)this.heard[k]=v;
  this.rum=Object.fromEntries(rumours.map(r=>[r.id,Math.max(0,Math.min(2,(d.rum?.[r.id])|0))]));
  for(const t of tales){const a=d.s?.[t.id]||{},n=Number.isInteger(a.n)?Math.max(0,Math.min(t.steps.length+1,a.n)):0,v={};
   if(a.v&&typeof a.v==='object')for(const st of t.steps)if(st.pick&&st.pick.of.some(o=>o[2]===a.v[st.pick.key]))v[st.pick.key]=a.v[st.pick.key];
   const last=t.steps.at(-1).ends.length;this.s[t.id]={n,e:Number.isInteger(a.e)?Math.max(0,Math.min(last-1,a.e)):0,v}}
  if(this.track&&!this.active(taleById[this.track]))this.track='';
  this.hunt=null;this.way=null
 }
 dump(){const s={};for(const t of tales){const q=this.s[t.id];if(q.n)s[t.id]={n:q.n,e:q.e,v:{...q.v}}}return {s,track:this.track,heard:{...this.heard},rum:{...this.rum}}}
 done(id){return this.s[id].n>taleById[id].steps.length}
 active(t){const q=this.s[t.id];return q.n>0&&q.n<=t.steps.length}
 step(t){return t.steps[this.s[t.id].n-1]}
 end(id){return this.done(id)?taleById[id].steps.at(-1).ends[this.s[id].e]:null}
 get titles(){return tales.filter(t=>this.done(t.id)).map(t=>t.title)}
 get count(){return tales.filter(t=>this.done(t.id)).length}
 // 居民說話、物價和世界變化都看這一張表
 facts(){
  const g=this.g,W=g.W,C=g.crossing?.s,K=g.kills||{},n=k=>K[k]|0,f={q:g.Q.i,step:C?.step|0,stove:g.flag==='stove',cable:g.flag==='cable',night:(W?.night||0)>.45,haze:(W?.wx?.haze||0)>.5,cloud:(W?.wx?.cloud||0)>.5,wet:(W?.wx?.rain||0)>.5,gust:(W?.warn||0)>.3||(W?.gust||0)>.3,
   pages:g.pageN||0,roads:stops.filter(s=>g.wild?.seen[s.id]).length,straw:(g.book?.step?.straw|0)>=3?(g.book.end.straw===0?'forge':'stove'):'',bell:g.bellQ===2,end:C?.end||'',fallen:Object.keys(C?.fallen||{}).length,toads:n('toad'),crows:n('crow'),heard:Object.values(this.rum).filter(Boolean).length,crate:!!g.wild?.seen.crate};
  for(const t of tales)if(this.done(t.id))Object.assign(f,this.end(t.id)[2],t.flag?.(this.s[t.id].v)||{});
  return f
 }
 flags(){
  const o={},f=this.facts(),put=(k,v)=>{o['flag_f052_'+k]=!!v};
  for(const t of tales)put('tale_'+t.id+'_settled',this.done(t.id));
  put('half_measure_struck',f.half===true);put('dry_creek_flows',f.spring==='flow');put('frog_marsh_kept',f.spring==='marsh');put('nameless_hub_named',f.mule);put('cough_recipe_kept',f.mortar);
  put('eighth_lamp_listed',f.lamp8===true);put('shaft_bell_returned',f.bellhome===true);put('floor_scale_tilted',f.pawl);put('pawl_bar_removed',f.pawlkeep);put('weir_grain_shared',f.weir==='open');
  put('vice_granary_on_leave',f.cat===true);put('sail_sisters_spoke',!!f.twins);put('spare_wheel_bought',f.toll==='wheel');put('toll_returned',f.toll==='back');put('last_brick_laid',!!f.brick);put('long_lamp_letters_read',f.letters);put('firefly_count_closed',f.count);
  put('deep_shaft_sealed',f.shaft==='seal');put('deep_shaft_dug',f.shaft==='dig');put('last_sheaf_standing',f.sheaf==='mice');put('tenth_ledger_opened',f.ledger==='open');put('rumours_checked',Object.values(this.rum).every(v=>v===2));
  return o
 }
 // ── 位置 ──  zone −1 是城和高原的座標，0–7 是那一區自己的座標
 zoneOf(t,st=this.step(t)){return st.zone??t.zone}
 where(at,zone){
  const k=at[0],id=at.slice(1);
  if(k==='#'){const s=spots[id];return s?s():null}
  if(k==='!'){const h=this.g.npc?.[id];return h?{x:h.root.position.x,z:h.root.position.z}:null}
  if(k==='@')return this.g.folk?.at(id)||null;
  const m=villager(at);if(!m)return null;const p=this.g.crossing.i===zone?this.g.crossing.local.find(q=>q.id===m.id):null;return p||m
 }
 get here(){return this.g.place==='reach'?this.g.crossing.i:this.g.place==='field'?-1:-2}
 // 同一個地方就直接指，隔著幾百公尺就沿路網一段一段帶
 target(){
  const g=this.g,t=taleById[this.track];if(!t||!this.active(t)||this.here===-2)return null;
  const st=this.step(t),zone=this.zoneOf(t,st),p=this.where(st.at,zone);if(!p)return null;
  if(zone===this.here&&(zone>=0||Math.hypot(p.x-g.p.p.x,p.z-g.p.p.z)<120||edgeOf(p.x,p.z)<384&&edgeOf(g.p.p.x,g.p.p.z)<384))return {x:p.x,z:p.z,name:st.todo,kind:'tale'};
  const o=g.wild?.o||{x:0,z:0},x=g.p.p.x+o.x,z=g.p.p.z+o.z,h=regions[zone],goal=h?{x:h.x,z:h.z}:{x:p.x,z:p.z},key=t.id+this.s[t.id].n;
  if(this.way?.key!==key)this.way={key,road:plan(goal),t:0,s:null};const w=this.way;
  if(!w.s||g.time>w.t||Math.hypot(w.s.x-x,w.s.z-z)<14){w.s=w.road.lead(x,z);w.t=g.time+.6}
  return w.s?{x:w.s.x-o.x,z:w.s.z-o.z,name:st.todo+'　還有 '+far(w.s.left),kind:'tale'}:null
 }
 title(){const t=taleById[this.track];return t&&this.active(t)?this.step(t).todo:''}
 follow(id){const g=this.g;if(id)g.solo('tale');this.track=id;this.way=null;g.ui.quest(g)}
 open(t){return !this.s[t.id].n&&(!t.when||t.when(this.facts()))}
 // ── 找居民說話時，先看有沒有故事輪到這個人 ──
 turn(who,zone){
  for(const t of tales)if(this.active(t)){const st=this.step(t),a=st.at;if(this.zoneOf(t,st)===zone&&(a===who||a==='@'+who||a==='!'+who))return {t,l:st.l||t.zh}}
  for(const t of tales)if(t.zone===zone&&t.giver===who&&this.open(t))return {t,l:'有事相求',fresh:true};
  return null
 }
 // 有故事就接手，回傳 true
 hail(who,zone){const q=this.turn(who,zone);if(!q)return false;q.fresh?this.ask(q.t):this.run(q.t);return true}
 ask(t){
  const g=this.g,name=nameOf(t.giver);this.say([t.giver,...t.open],()=>g.ui.choice(t.zh+'　／　'+name+'\n'+t.blurb,[[t.accept,t.steps[0].todo,()=>{this.s[t.id].n=1;this.follow(t.id);g.snd.play('quest');g.ui.toast('故事　'+t.zh,3.4);g.save()}],['晚點再說','',()=>{}]]))
 }
 // 主要人物看到你做過的事，會先說一段新的；說過就不再重複
 pending(who){const f=this.facts(),m=this.heard['a:'+who]|0;return asides[who].some(([c],i)=>!(m>>i&1)&&c(f))}
 aside(who){const L=asides[who],f=this.facts(),m=this.heard['a:'+who]|0;for(let i=L.length-1;i>=0;i--)if(!(m>>i&1)&&L[i][0](f)){this.heard['a:'+who]=m|1<<i;this.say([who,...L[i][1]]);return true}return false}
 body(who){const g=this.g,m=/^(\d)-(\d)$/.exec(who||'');return m?g.crossing.i===+m[1]?g.crossing.people[+m[2]]:null:g.folk?.human(who)||(g.place==='field'?g.npc?.[who]:null)}
 say([who,...lines],cb){
  const g=this.g,h=who&&(who==='yandi'?g.ally.h:this.body(who)),P=g.p,m=who&&villager(who);g.mode='talk';P.v.set(0,0,0);
  if(h){h.talk=1;const q=h.root.position;P.yaw=Math.atan2(q.x-P.p.x,q.z-P.p.z);h.face=Math.atan2(P.p.x-q.x,P.p.z-q.z);g.talker=h}
  if(m&&g.crossing.i===+who[0])g.crossing.speaker=m.id;
  g.ui.talk(who?nameOf(who):null,lines,()=>{if(h)h.talk=0;g.talker=null;g.mode='play';cb?.()})
 }
 *inters(zone){
  for(const t of tales){
   if(!this.active(t))continue;const st=this.step(t);if(this.zoneOf(t,st)!==zone||st.at[0]!=='#'||this.hunt?.t===t)continue;
   const p=this.where(st.at,zone);if(p)yield {x:p.x,z:p.z,r:3.2,l:st.l,tale:t.id,f:()=>this.run(t)}
  }
  if(zone===-1)for(const r of rumours)if(this.rum[r.id]===1){const p=r.at(this.g);if(p)yield {x:p.x,z:p.z,r:3,l:r.l,f:()=>this.check(r)}}
 }
 // 聽來的事，走到現場可以自己看一眼；看完也只知道一部分
 hear(r){const g=this.g;this.say([r.by,...r.tell],()=>{if(!this.rum[r.id]){this.rum[r.id]=1;g.ui.toast('傳聞　'+r.zh+'　'+r.todo,4.5)}g.save()})}
 check(r){const g=this.g;if(r.need&&!has(g.p,r.need))return this.say([null,'身上要有'+listing(r.need)+'才能試。']);for(const [k,n] of Object.entries(r.need||{}))g.p.mat[k]-=n;this.say([null,...r.look(g)],()=>{this.rum[r.id]=2;g.p.gain(9000,260);g.snd.play('get');const n=rumours.filter(q=>this.rum[q.id]===2).length;g.ui.toast('親眼看過的傳聞　'+n+' / '+rumours.length,3.4);g.save()})}
 run(t){
  const g=this.g,q=this.s[t.id],st=this.step(t),P=g.p,zone=this.zoneOf(t,st);if(g.p.sack)return g.ui.toast('先放下糧袋',2);
  const who=st.at[0]==='#'?null:st.at.replace(/^[@!]/,'');
  if(st.need&&!has(P,st.need)){this.follow(t.id);return this.say([who,st.wait||'還差'+listing(st.need)+'。'])}
  if(st.dark&&!(g.W.night>.45))return g.ui.choice('天還亮著，現在看不出來。',[['坐下來等天黑','時間過到夜裡',()=>g.fade(()=>{g.W.tod=.91;g.W.setTime();if(g.place==='reach')g.crossing.air();g.folk?.settle();g.after(.3,()=>this.run(t))})],['晚點再來','',()=>{}]]);
  if(st.fight&&!this.hunt?.won){const f=st.fight(q.v);if(f){
   const p=this.where(st.at,zone),L=[];for(let i=0;i<f[1];i++){const a=i/f[1]*6.28+.6,m=g.spawn(f[0],p.x+Math.cos(a)*7,p.z+Math.sin(a)*7,{quest:'tale'});m.wake();L.push(m)}
   this.hunt={t,L,n:q.n};g.ui.toast(L[0].name+'擋在前面',2.4);return}}
  this.hunt=null;
  const say=typeof st.say==='function'?st.say(q.v):st.say;
  this.say(say,()=>{
   if(st.puzzle)return this.puzzle(st.puzzle,()=>this.finish(t));
   if(st.pick)return g.ui.choice(st.pick.q,[...st.pick.of.map(([a,b,v])=>[a,b,()=>{q.v[st.pick.key]=v;this.finish(t)}]),['再想想','先不決定',()=>{}]]);
   if(st.ends)return g.ui.choice(t.zh,[...st.ends.map(([a,b],k)=>[a,b,()=>this.finish(t,k)]),...(st.ends.length>1?[['再想想','先不決定',()=>{}]]:[])]);
   this.finish(t)
  })
 }
 puzzle(z,cb){const g=this.g;g.ui.choice(z.q,z.a.map((a,i)=>[a,'',()=>i===z.ok?this.say([null,z.yes],cb):this.say([null,z.hint],()=>this.puzzle(z,cb))]))}
 finish(t,e=0){
  const g=this.g,q=this.s[t.id],st=this.step(t),P=g.p;if(!st)return;
  for(const [k,n] of Object.entries(st.bring||{}))P.mat[k]-=n;
  q.n++;this.way=null;
  if(this.done(t.id)){
   q.e=e;const pay=t.pay;P.gain(pay.exp,pay.col);for(const [k,n] of Object.entries(pay.items))P.mat[k]+=n;
   if(this.track===t.id)this.track='';g.snd.play('quest');g.ui.toast('故事完成　'+t.zh+'　稱號「'+t.title+'」',4.5);
   this.say([null,st.ends[e][3],'收到 '+pay.col.toLocaleString()+' 珂爾、'+listing(pay.items)+'。']);g.folk?.settle?.();if(g.wild)g.wild.at=null;if(g.Q.i>=15)g.tell()
  }else{this.follow(t.id);g.snd.play('ui');g.ui.toast(this.step(t).todo,3.6)}
  g.ui.quest(g);g.save()
 }
 tick(){
  const H=this.hunt;if(!H)return;
  if(this.s[H.t.id].n!==H.n||this.here!==this.zoneOf(H.t)||this.g.p.dead){this.hunt=null;return}
  if(!H.won&&H.L.every(f=>!f.alive)){H.won=true;this.g.after(1.1,()=>{if(this.hunt===H)this.run(H.t)})}
 }
}
export {tales,taleById,spots};
