import {mantle} from './mantle.js';
import {duty,yieldsTo} from './shifts.js';
import {goods} from './wares.js';
import {patrol,period,chores} from './tending.js';
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {gardens} from './nature.js';

// 提籃以手骨為支點，籃身保持垂直，隨步幅輕擺。
function basket(w){
 const k=new Kit();
 for(let n=0;n<6;n++){
  const r=.112+n*.009;
  k.cyl('plain',r,r+.009,.029,M(0,-.303+n*.028,0),n%2?0x996133:0xd4a462,12)
 }
 k.add('plain',new T.TorusGeometry(.154,.012,5,14,Math.PI),M(0,-.154,0,0,Math.PI/2,0),0xb68141);
 goods(k,w.i);
 const o=k.build(w.g.W.mats,{cast:false});o.visible=false;w.scene.root.add(o);return o
}
// 兩個時段都觀察後，居民會記得旅人帶回的消息。
export const replies=[
 ['你畫的那窩蝶卵孵了！我把篩子挪到另一頭了。','昨晚我照著你的圖找，穗尖上真有一整串小燈。'],
 ['看了你記的風向，這匹青帆改掛到葦塘下風處了。','今晚水閘只開半扇，給螢群留一灣靜水。'],
 ['原來赤蝶全躲在輪印旁，今天試車改走石道。','你看，花坡那一段我用舊輪輻圍好了。'],
 ['早上那幾隻橙蝶又來了，我特意留了一塊暖磚。','我把夜班的餅放高一層，讓螢火照著回程。'],
 ['你記下的岩菊正好在轉彎處，我在那裡多打了一個結。','昨晚跟著你說的螢光，找回了掉在石縫裡的繩鉤。'],
 ['你看過的那朵月蕈旁邊，今天多了兩把小傘。','我熄了一盞燈。等眼睛習慣了，你看葉子底下。'],
 ['藍蝶落過的白花還在，我們把洗砂盤挪遠了。','按你教的，等它眨兩次眼。這回沒把螢火算進礦石。'],
 ['對過你畫的穗形，這袋種子就留給明春的高台。','昨夜白金蝶歇在藍封旁，我等到天亮才把袋口繫上。']
];
export function familiar(w){
 const id='garden-'+w.i,marks=w.s?.marks;
 return !!(marks?.[id+'-day']&&marks[id+'-night'])
}
function chatter(w,j){
 const night=w.g.W.night>.45;
 if(!w.caption||(w.voice===j&&(j<2||w.voiceNight===night)))return;
 w.voiceNight=night;
 w.voice=j;
 if(j>=4)w.caption.textContent=stalls[w.i][j-3]+'　'+stalls[w.i][j-1+(night?2:0)];
 else if(j===3)w.caption.textContent=stalls[w.i][1]+'　'+(night?'小傢伙們都睡了，輕一點。':'撒一小把就好，留些給後來的鳥。');
 else if(j===2)w.caption.textContent=stalls[w.i][2]+'　'+chores[w.i][night?3:2];
 else if(j>=0)w.caption.textContent=stalls[w.i][j+1]+'　'+gardens[w.i][3+j];
 w.caption.classList.toggle('active',j>=0)
}
// 街市居民從四種外觀中選兩人，不佔用八驛的永久任務鍵。
import {figure} from './dust.js';
import {Human} from './rig.js';
import {strideTime} from './hosts.js';
import {dampA} from './util.js';

export const stalls=[
 ['穗束分級架','揀穗師・阿粟','糧行學徒・小禾','最沉的穗放下層。明早磨粉，先挑這一排。','我留了半把金穗。等倉門一開，就送去育苗。','趁露水還沒落下，把最底層的麥穗翻過來吧。','夜班清點了三次，原來那半把是明年的種。'],
 ['染帆長廊','染匠・澄紗','引水員・白川','湖綠的布給北翼，曬乾後要逆著風捲。','水渠剛送來清水，先洗白帆，免得染上綠。','帆布收到棚下了。摸起來還有點潮。','我把引水口關小了，省得水聲吵醒學徒。'],
 ['車匠修理棚','輻匠・木策','驛使・赤尾','手指沿輪輻彈一圈，聲音悶的那根就鬆了。','回程空車最會跳，幫我再緊一遍車軸吧。','油燈下有道細裂紋，這輪子今晚得留下。','我替夜車借了個舊輪，天一亮就送回來。'],
 ['暖窯麵包舖','揉麵師・南杏','送餐人・糖栗','先掰一塊聽聽，餅皮響了才夠脆。','最小的兩塊留給西哨，他們剛換班。','把餅靠著磚牆排，夜裡還能再暖一會兒。','我多帶了條布，包緊了送到哨站還是熱的。'],
 ['隘口結繩站','繩匠・青結','護路員・嶺生','紅結隔五步一枚，霧裡摸著就能過隘口。','我巡到第三個結，山壁那段得再加一股繩。','今晚繩子繃得緊，風就快轉向了。','夜巡不用喊。拉兩下繩，對面便知道我到了。'],
 ['螢火花房','育苗員・月葵','守燈人・星砂','葉子底下有螢卵，澆水時得避開。','我把空燈罩帶來了。牠們入夜會自己飛進去。','看花瓣上的光。今晚不用舉燈也找得到路。','這一籠留條縫，讓小螢回去找同伴。'],
 ['銅砂選礦臺','選礦師・烏青','井口記工・赤硯','砂盤斜一點，最重的銅粒會留在溝底。','這批帶藍斑，我得另記一筆，不能混進廢石。','借盞燈，細銅砂在火光下像一層金粉。','最後一斗上來了，記完這一行就能收工。'],
 ['種糧封緘所','封印官・秋實','種糧信使・雲穗','紅封裝麵粉，藍封留種。兩枚印不能放錯。','裝車前我還要核一次提單，種袋怕壓。','夜裡蠟冷得快，印章得先捂熱。','我在封條旁繫了繩結，摸黑也分得清種袋。']
];
const ease=u=>u*u*(3-2*u);
// 先轉身再起步，兩人前後腳到攤前，交換手勢後再各自散開。
export function round(t,j,out={},stop=0,night=false){
 out.task=null;
 if(t>=16)return duty(stop,j,t,night,patrol(t,j,out,stop));
 const u=(t+16-j*.52)%16,s=j?1:-1;
 const progress=u<4?ease(u/4):u<9?1:u<13?1-ease((u-9)/4):0;
 const meeting=u>=4&&u<9;
 const yaw=u<8.35?(j?Math.PI:0):u<13.4?(j?0:Math.PI):u<15.35?-Math.PI/2:(j?Math.PI:0);
 out.x=-2.67-.38*progress+.68*progress*(1-progress);out.z=126+s*(4.24-3.38*progress);
 out.yaw=yaw;out.meeting=meeting;
 out.action=u<4?0:u<5.9?1:u<8.3?2:u<13.5?3:4;
 return out
}
export function openMarket(w){
 const g=w.g;
 w.cargo=(w.scene.cargo??=basket(w));w.cargo.visible=false;
 if(!w.caption){
  w.caption=document.createElement('div');w.caption.className='marketChatter';
  document.getElementById('hud').append(w.caption)
 }
 chatter(w,-1);
 w.pair?.forEach(h=>h.root.visible=false);
 w.pedestrians??={};
 const types=['marta','sig','osla','nilo'];
 const index=[[0,1],[2,0],[1,3],[3,2],[1,2],[0,3],[3,1],[2,1]][w.i];
 w.pair=index.map(id=>{
  const k=types[id];
  if(w.pedestrians[k])return w.pedestrians[k];
  const h=new Human(g.A.glb[k],{style:k,scale:[.97,1.025,.96,1.04][id]});
  const cloth=h.mesh.material.clone();cloth.userData={};figure(cloth);h.mesh.material=cloth;
  h.floorAt=(x,z)=>g.env.floorY(x,z);
  h.mantle=mantle();h.root.add(h.mantle.mesh);
  g.scene.add(h.root);w.pedestrians[k]=h;return h
 });
 w.marketTime=0;w.pace=0;w.turnDelay=0;w.chat=null;
 w.walkers=w.pair.map((h,j)=>{
  const a=round(0,j);
  const colors=[0xffe3ab,0xbbeaed,0xffb192,0xffcfaa,0xdbcee9,0xadf0d6,0xb5dafa,0xffebae];
  h.mantle.dye(gardens[w.i][5]);
  h.mesh.material.color.setHex(colors[(w.i+3*j)%8]);
  h.stop();h.talk=h.tw=h.look=0;h.root.visible=false;h.root.rotation.y=a.yaw;
  h.root.position.set(a.x,g.env.floorY(a.x,a.z),a.z);h.resetStride();
  const block=g.env.col.circle(-3,126,5);block.r=.33;block.x=a.x;block.z=a.z;
  return {h,j,sample:a,x:a.x,z:a.z,block,action:a.action,elapsed:0}
 })
}
export function updateMarket(w,dt){
 const g=w.g,p=g.p.p,night=g.W.night>.45;
 if(!w.walkers)return;
 if(Math.hypot(p.x+3,p.z-126)>(g.q.low?34:52)){
  chatter(w,-1);
  if(w.cargo)w.cargo.visible=false;
  for(const a of w.walkers){a.h.root.visible=false;a.elapsed=a.walked=0}
  return
 }
 // 共用緩起步時鐘。兩人同時到攤前，避讓玩家時不會漏掉交班。
 if(g.mode==='play')w.turnDelay=Math.max(0,w.turnDelay-dt);
 const playing=g.mode==='play'&&!w.turnDelay;
 // 先看前方半公尺。緩減速到最低步速，貼身才停，障礙物在身後時繼續離開。
 let clearance=1;
 for(const a of w.walkers){
  const q=round((w.marketTime+.48)%period,a.j,a.sample,w.i,night);
  const dx=q.x-a.x,dz=q.z-a.z;
  for(let n=0;n<2;n++){
   if(n&&!g.ally.on)continue;
   const who=n?g.ally.p:p,x=who.x-a.x,z=who.z-a.z;
   if(x*dx+z*dz>0)clearance=Math.min(clearance,Math.max(0,(Math.hypot(x,z)-.86)/.74))
  }
 }
 const rate=playing?(night?.78:1)*(.14+.86*ease(clearance)):0;
 w.pace+=(rate-w.pace)*(1-Math.exp(-8*dt));
 const next=(w.marketTime+dt*w.pace)%period;
 let move=playing;
 for(const a of w.walkers){
  const q=round(next,a.j,a.sample,w.i,night);
  if(yieldsTo(w,a,q.x,q.z,true)||Math.hypot(q.x-p.x,q.z-p.z)<.86||
    (g.ally.on&&Math.hypot(q.x-g.ally.p.x,q.z-g.ally.p.z)<.83))move=false
 }
 if(move)w.marketTime=next;
 else w.pace=0;
 const time=w.marketTime;
 const audible=playing&&move&&w.chat==null&&Math.hypot(p.x+3,p.z-126)<7.5;
 if(w.scene?.nature)w.scene.nature.working=time>=24&&time<26.3;
 const worker=w.walkers.find(a=>a.sample.task);
 chatter(w,audible&&worker?4+worker.j:audible&&time>=19&&time<21.75?3:audible&&time>=24&&time<26.3?2:audible&&time>=4.52&&time<8.7?(time<6.42?0:1):-1);
 for(const a of w.walkers){
  const {j,h}=a,b=move?a.sample:round(w.marketTime,j,a.sample,w.i,night);
  const speed=dt?Math.hypot(b.x-a.x,b.z-a.z)/dt:0;
  a.x=a.block.x=b.x;a.z=a.block.z=b.z;
  h.root.position.set(a.x,g.env.floorY(a.x,a.z),a.z);
  if(!h.root.visible){h.root.visible=true;h.resetStride()}
  const dx=p.x-a.x,dz=p.z-a.z,d=Math.hypot(dx,dz),speaking=w.chat===j;
  const u=strideTime(a,d,dt,g.q.low,speed);
  if(!u)continue;
  if(a.task!==b.task){a.task=b.task;if(b.task)h.play(b.task,1)}
  if(a.action!==b.action){
   a.action=b.action;
   if(b.action===6)h.play(chores[w.i][1],1.1);
   if(b.action===8)h.play(night?'yes':'give',1.28);
   if(b.action===10)h.play('give');
   if(b.action===9)h.play('yes');
   if(b.action===1&&!j)h.play(['give','wave','yes','give','wave','yes','give','yes'][w.i],1.05);
   if(b.action===2&&j)h.play(['yes','give','no','yes','give','wave','yes','give'][w.i],1.12);
   if(b.action===4&&!night&&!j)h.play('yes')
  }
  const tending=!j&&b.action===8;
  const look=speaking||(!tending&&!b.meeting&&b.action!==6&&speed<.15&&d<2.7);
  // 行進時略向彎道內側，交談轉頭時限制每秒轉角。
  const yaw=look?Math.atan2(dx,dz):tending?-1.21:b.yaw+(j?1:-1)*.112*Math.min(1,speed*2);
  const prev=h.root.rotation.y,delta=dampA(prev,yaw,7.6,u)-prev;
  h.root.rotation.y+=Math.max(-6*u,Math.min(6*u,delta));
  const glance=!tending&&!speaking&&!b.meeting&&d<3.8?Math.atan2(dx,dz):yaw;
  const aim=.41*Math.sin(glance-h.root.rotation.y);
  h.look=(h.look||0)+(aim-(h.look||0))*(1-Math.exp(-10*u));
  h.talk=speaking||w.voice===4+j||(!j&&w.voice===3)||(w.chat==null&&(b.meeting&&b.action===j+1||b.action===6))?1:0;
  const steps=Math.ceil(u/.05);
  for(let n=0;n<steps;n++)h.update(u/steps,a.strideSpeed);
  if(h.mantle){
   h.mantle.mesh.visible=d<18;
   if(d<18){h.mantle.anchor(h);h.mantle.update(u,a.strideSpeed,w.breeze||0,(h.root.rotation.y-prev)/u)}
  }
  if(j&&w.cargo){
   const o=w.cargo;
   o.visible=d<19;
   if(o.visible){
    h.b.HandL.getWorldPosition(o.position);
    o.rotation.y=h.root.rotation.y;
    const tilt=.12*a.strideSpeed*Math.sin(time*8);
    o.rotation.x+=(tilt-o.rotation.x)*(1-Math.exp(-9*u))
   }
  }
 }
}
export function* passers(w){
 const g=w.g,row=stalls[w.i];
 for(const a of w.walkers||[]){
  if(!a.h.root.visible)continue;
  const d=Math.hypot(g.p.p.x-a.x,g.p.p.z-a.z);
  if(d>3.1)continue;
  // 固定設施與任務使用實際距離；只有附近沒有更高優先項時才選行人。
  const j=a.j,name=row[j+1];
  yield {kind:'passer',x:a.x,z:a.z,r:3.1,d:100+d,l:'和'+name+'交談',f:()=>{
   chatter(w,-1);w.chat=j;g.talker=a.h;
   const known=familiar(w);
   a.h.play(known&&!j?'wave':'yes');w.pace=0;
   w.talk(name,[known?replies[w.i][j]:row[3+j+(g.W.night>.45?2:0)]],()=>{g.talker=null;w.chat=null;w.turnDelay=.34})
  }}
 }
}
