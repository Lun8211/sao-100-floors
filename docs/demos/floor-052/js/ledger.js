// 糧路簿。每張收據和每一處料箱都有固定存檔鍵。只用遊戲內經過的秒數算補貨。
import { MAT,UP } from './data.js';
import { cap,level,readiness } from './temper.js';
import { jobs,stations } from './errands.js';
export { jobs,stations };
export const orders=[
 ['一袋少了三兩','沿著西路找出失重的那一段。','秤沒有壞。磨坊把每一袋的三兩麥留給了推車的人。尼洛在簿尾多添了一欄「腳力」。'],
 ['空車的回程','核對東路三張沒有貨重的回單。','空車上坐的是收割後回鄉的短工。最後一張回單背後，七個人按了七個手印。'],
 ['斷橋上的晚飯','沿斷橋兩岸找守橋人的值夜記錄。','南岸的湯鍋早已見底。北岸的回條卻寫著「收兩份」。原來有人每天都替下一班留一碗。'],
 ['最後一斗種麥','循北崖舊印找回春播的種麥帳。','最後一斗沒進塔。袋底縫著一張田契，明年第一茬麥仍要送回這片地。']
];
export const seals=[
 [-13,138,'西門短秤','用麻繩綁的第一張秤單，紙角還黏著三粒麥。'],
 [-76,114,'轍邊的秤砣','兩道車轍一樣深，少掉的重量一直都在車上。'],
 [-160,108,'磨坊飯票','票上寫著三兩粗麥，領票人是推車的老歐。'],
 [35,129,'空車牌','這塊牌沒有打孔，車把卻被七雙手磨亮了。'],
 [84,115,'歇腳的木凳','車夫把一段舊車軸鋸成了七個小木凳。'],
 [148,102,'歸鄉手印','紅泥指印一字排開，最後一枚只有半個拇指。'],
 [-182,83,'南岸湯勺','木柄上刻了兩道淺痕。'],
 [-207,57,'留飯竹筒','筒蓋內側結了白白的鹽霜。'],
 [-197,-38,'北岸值更牌','交班時刻往後推了一刻，剛好夠兩人一起吃完。'],
 [-106,-53,'雙斗封條','兩枚封蠟一新一舊，舊的印著一株幼芽。'],
 [-42,-103,'退倉單','退回一斗，理由欄只畫了三條田埂。'],
 [89,-81,'縫袋針','袋口的針腳刻意留了個能伸進手的缺口。']
].map(([x,z,name,note],i)=>({id:'d'+i,x,z,name,note,order:Math.floor(i/3)}));
export const bins=[[-28,118],[53,120],[-120,117],[112,101],[-175,99],[-207,74],[73,97],[-188,-43],[-119,-48],[-78,-54],[31,-68],[104,-77]]
.map(([x,z],i)=>{const mat=['tooth','shell','tooth','shell','tooth','shell','tooth','iron','shell','iron','iron','iron'][i];return {id:'b'+i,x,z,mat,name:MAT[mat]+'料箱'};});
// 野外採集點：麥田的麻、樹邊的樹脂、崖邊的銅砂
export const nodes=[[-150,92,'awn'],[-127,102,'awn'],[-176,112,'awn'],[-140,122,'awn'],[58,154,'gum'],[-68,129,'gum'],[120,80,'gum'],[-150,-60,'gum'],[14,-70,'ore'],[60,-84,'ore'],[-64,-77,'ore'],[127,-84,'ore']]
.map(([x,z,mat],i)=>({id:'g'+i,x,z,mat,wild:true,name:MAT[mat]}));
export const REFILL=90;
export const gear=[
 ['wlv','平衡者長劍','每階攻擊力 +14%',cap],
 ['vest','鉚釘護胸','每階受擊傷害減少 5%',cap],
 ['boots','巡倉短靴','前三階每階衝刺省力 8%，之後每階 4%',cap],
 ['band','搬運腕帶','每階耐力回復 +10%，前三階扛袋時另外多回 3 點',cap]
];
const stock=[...bins,...nodes],points=[...seals,...stock];
export function ledger(s={}){
  const next={};
  for(const b of stock)if(Number.isFinite(s?.next?.[b.id]))next[b.id]=s.next[b.id];
  const valid=['','forge',...points.map(p=>p.id),...orders.map((_,i)=>'o'+i),...gear.map(([k])=>'need-'+k),...jobs.map(j=>'job-'+j.id)];
  const state={next,book:seals.filter(p=>s?.book?.includes?.(p.id)).map(p=>p.id),track:valid.includes(s?.track)?s.track:'',step:{},end:{}};
  for(const j of jobs){const n=s?.step?.[j.id];state.step[j.id]=Number.isInteger(n)?Math.max(0,Math.min(j.steps.length,n)):0;state.end[j.id]=s?.end?.[j.id]===1?1:0;}
  for(const [k] of gear.slice(1))state[k]=level(s?.[k]);
  return state;
}
export const count=(G,i)=>seals.filter(p=>p.order===i&&G.book.book.includes(p.id)).length;
export const wait=(G,b)=>Math.max(0,Math.ceil((G.book.next[b.id]||0)-G.playT));
export function recipe(G,k){
  const lvl=k==='wlv'?G.p.wlv:G.book[k],max=gear.find(t=>t[0]===k)[3];
  if(lvl>=max)return null;
  // 舊配方不變。之後的精鍊用可以再採的材料，數量比照第 29 層
  if(lvl>=(k==='wlv'?5:3)){const [a,b]={wlv:['ore','gum'],vest:['gum','awn'],boots:['ore','awn'],band:['awn','ore']}[k],rank=lvl+1;return {need:{[a]:2,[b]:rank>10?3:rank>7?2:1},col:100*rank};}
  if(k==='wlv')return UP[lvl]||{need:{iron:lvl,shell:lvl+1,tooth:3},col:900*lvl};
  const mat={vest:'shell',boots:'tooth',band:'iron'}[k];
  return {need:{[mat]:2+lvl,...(lvl===2?{[k==='vest'?'iron':'shell']:2}:{})},col:450*(lvl+1)};
}
export const finished=(G,id)=>G.book.step[id]===jobs.find(j=>j.id===id).steps.length;
// 解鎖條件比照第 29 層
export function blocked(G,k){
  const lvl=k==='wlv'?G.p.wlv:G.book[k],n=G.book.book.length;
  if(k!=='wlv'&&lvl===2&&n<3)return '拓印 3 枚後解鎖';
  if(k==='wlv'&&lvl===3&&n<6)return '拓印 6 枚後解鎖';
  if(k==='wlv'&&lvl===4&&!jobs.some(j=>finished(G,j.id)))return '完成任一備料委託後解鎖';
  return '';
}
export function enough(G,u){
  return !!u&&G.p.col>=u.col&&Object.entries(u.need).every(([m,n])=>G.p.mat[m]>=n);
}
export function improve(G,k,expected){
  const P=G.p,S=k==='wlv'?P:G.book,u=recipe(G,k);
  if(S[k]!==expected||!enough(G,u)||blocked(G,k))return false;
  for(const [m,n] of Object.entries(u.need))P.mat[m]-=n;
  P.col-=u.col;S[k]++;
  if(G.book.track==='need-'+k)G.book.track='';
  G.save();return true;
}
export function goal(G){
  if(!G.book?.track||G.place!=='field')return null;
  const t=G.book.track,p=G.p.p,near=l=>l.sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
  if(t[0]==='o')return near(seals.filter(s=>s.order===Number(t.slice(1))&&!G.book.book.includes(s.id)));
  const seek=need=>{const todo=stock.filter(b=>G.p.mat[b.mat]<need[b.mat]);return todo.length?near(todo.filter(b=>!wait(G,b)))||todo.sort((a,b)=>wait(G,a)-wait(G,b))[0]:null;};
  if(t.startsWith('job-')){
    const j=jobs.find(j=>'job-'+j.id===t),q=j?.steps[G.book.step[j.id]];
    if(!q)return null;
    const s=stations[q[0]];return q[2]&&seek(q[2])||{...s,name:s.name+'　'+q[1]};
  }
  if(t.startsWith('need-')){
    const u=recipe(G,t.slice(5));
    if(!u)return null;
    const b=seek(u.need);if(b)return b;
  }
  if(t==='forge'||t.startsWith('need-')){
    const {x,z}=G.npc.sig.root.position;return {x,z,name:'希格的鍛鏈坊'};
  }
  return points.find(q=>q.id===t);
}
export function take(G,p){
  const s=G.book;
  if(p.mat){
    if(wait(G,p))return false;
    G.p.mat[p.mat]+=2;s.next[p.id]=G.playT+REFILL;
    G.ui.toast(MAT[p.mat]+' ×2　'+REFILL+' 秒後'+(p.wild?'可以再採':'補貨'),3);
  }else{
    if(s.book.includes(p.id))return false;
    s.book.push(p.id);
    const done=count(G,p.order)===3;
    if(done){
      G.p.col+=1600;G.p.pot+=2;
      if(s.track==='o'+p.order)s.track='';
    }
    G.ui.toast(p.note+(done?'　委託完成，獲得 1,600 珂爾與藥水 ×2。':''),6);
  }
  if(s.track===p.id)s.track='';
  G.snd.play('get');G.ui.quest(G);G.save();return true;
}
export function* actions(G){
  for(const p of points){
    if((p.mat?wait(G,p):G.book.book.includes(p.id)))continue;
    yield {...p,r:2.5,l:(p.wild?'採集 · ':p.mat?'取料 · ':'拓印 · ')+p.name,f:()=>take(G,p)};
  }
  for(const j of jobs){
    const i=G.book.step[j.id],q=j.steps[i];
    if(q)yield {...stations[q[0]],r:2.6,l:q[1],f:()=>visit(G,j,i)};
  }
}
const loot=o=>Object.entries(o).map(([k,n])=>k==='col'?n.toLocaleString()+' 珂爾':(k==='pot'?'回復藥水':MAT[k])+' ×'+n).join('　');
export const outcome=(G,j)=>j.ends?.[G.book.end[j.id]][2]||j.puzzle?.[3]||j.done;
export function visit(G,j,i){
  const s=G.book,[,,need,text]=j.steps[i];
  if(s.step[j.id]!==i)return false;
  const lack=need&&Object.entries(need).filter(([m,n])=>G.p.mat[m]<n);
  if(lack?.length){
    G.solo?.('book');s.track='job-'+j.id;G.ui.quest(G);G.save();
    G.ui.toast('還缺　'+lack.map(([m,n])=>MAT[m]+' '+G.p.mat[m]+'/'+n).join('　')+'　已標出採集點',4);
    return false;
  }
  const finish=(k=0)=>{
    // 對話期間可能重複觸發，材料和獎勵都只結算一次
    if(s.step[j.id]!==i||G.book!==s)return;
    for(const [m,n] of Object.entries(need||{}))G.p.mat[m]-=n;
    s.step[j.id]++;
    if(finished(G,j.id)){
      s.end[j.id]=k;const gift={...j.items,col:j.fee};
      for(const [m,n] of Object.entries(j.ends?.[k][3]||{}))gift[m]=(gift[m]||0)+n;
      for(const [m,n] of Object.entries(gift)){if(m==='col'||m==='pot')G.p[m]+=n;else G.p.mat[m]+=n;}
      if(s.track==='job-'+j.id)s.track='';
      G.snd.play('quest');G.ui.toast('委託完成　'+j.name+'　'+loot(gift),6);G.say([null,[outcome(G,j)]]);
    }else{
      if(!s.track||s.track==='job-'+j.id)s.track='job-'+j.id;
      G.snd.play('get');G.ui.toast('下一站　'+stations[j.steps[i+1][0]].name,3);
    }
    G.ui.quest(G);G.save();
  };
  const beat=n=>G.ui.choice('校鏈口訣　'+j.beats.split('').join(' · ')+'　第 '+(n+1)+' 下',[...['重','輕'].map(k=>[k,k==='重'?'掄滿再落錘':'用錘尖點一下',()=>{
    G.snd.play(k==='重'?'slam':'clang',G.p.p,.5);
    if(k!==j.beats[n])return G.say([null,['聲音悶住了。等鏈子停下來，從第一下重敲。']],()=>beat(0));
    if(n+1===j.beats.length)finish();else beat(n+1);
  }]),['先停手','稍後再來',()=>{}]]);
  G.say([null,text],()=>{
    if(i+1<j.steps.length)return finish();
    if(j.ends)return G.ui.choice(j.name,j.ends.map(([a,b],k)=>[a,b,()=>finish(k)]));
    if(j.beats)return beat(0);
    const [answers,right,hint]=j.puzzle;
    const ask=()=>G.ui.choice('最少要秤幾次？',answers.map((a,k)=>[a,'用天平試試',()=>k===right?finish():G.say([null,['這樣抓不準。'+hint]],ask)]));ask();
  });
  return true;
}
export function page(ui,h,section='jobs'){
  const forge=section==='forge';
  const G=ui.G,s=G.book;
  const btn=(t,fn)=>h('button',{on:fn},t);
  const track=id=>{if(id)G.solo?.('book');s.track=id;ui.quest(G);ui.close();G.save();};
  const cards=gear.map(([k,name,effect])=>{
    const lvl=k==='wlv'?G.p.wlv:s[k],u=recipe(G,k),lock=blocked(G,k),far=forge&&u&&!enough(G,u);
    const b=btn(far?'追蹤缺料':forge?'強化':enough(G,u)?'找希格':'追蹤缺料',()=>{
      if(!forge||far)return track('need-'+k);
      if(improve(G,k,lvl)){G.snd.play('hammer');ui.forge(G);}
    });
    b.disabled=!u||(forge&&!!lock&&!far)||(far&&Object.entries(u.need).every(([m,n])=>G.p.mat[m]>=n));
    const cost=u?Object.entries(u.need).map(([m,n])=>MAT[m]+' '+G.p.mat[m]+'/'+n).join(' · ')+'　'+u.col+' 珂爾':'已達最高階';
    return h('section',{},h('strong',{},name+' +'+lvl),h('p',{},effect),h('small',{},cost),lock?h('small',{},lock):null,u?b:null);
  });
  const top=h('div',{cls:'waybar'},h('b',{},'拓印 '+s.book.length+' / 12　'+G.p.col.toLocaleString()+' 珂爾'),btn(forge?'離開':'回主線',()=>forge?ui.close():track('')));
  const log=orders.map(([name,hint,end],i)=>{
    const n=count(G,i);
    return h('section',{},h('strong',{},name+'　'+n+'/3'),h('p',{},n===3?end:hint),
      ...seals.filter(q=>q.order===i&&s.book.includes(q.id)).map(q=>h('small',{},q.name+'　'+q.note)),
      n===3?h('b',{},'已領取 1,600 珂爾與藥水 ×2'):btn(s.track==='o'+i?'停止追蹤':'追蹤委託',()=>track(s.track==='o'+i?'':'o'+i)));
  });
  const errand=jobs.map(j=>{
    const i=s.step[j.id],q=j.steps[i],id='job-'+j.id;
    return h('section',{},h('strong',{},j.name+'　'+i+'/'+j.steps.length),h('p',{},q?j.note:outcome(G,j)),
      q?h('small',{},'下一步　'+stations[q[0]].name+' · '+q[1]+(q[2]?'　'+Object.entries(q[2]).map(([m,n])=>MAT[m]+' '+G.p.mat[m]+'/'+n).join(' · '):'')):h('b',{},'已完成'),
      q?h('small',{},'報酬　'+loot({...j.items,col:j.fee})+(j.ends?'，另依選擇加給':'')):null,
      q?btn(s.track===id?'停止追蹤':'追蹤委託',()=>track(s.track===id?'':id)):null);
  });
  return [top,h('p',{},'王戰　'+readiness(G)),...(section==='jobs'?[h('h3',{},'備料委託'),h('div',{cls:'waycards'},errand),h('h3',{},'糧運委託'),h('div',{cls:'waycards'},log)]:[h('h3',{},forge?'選擇要強化的裝備':'裝備強化 · 備料清單'),h('div',{cls:'waycards'},cards)])];
}
