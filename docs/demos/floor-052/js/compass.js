import {openGuide} from './lang-guide.mjs';
import {pen} from './lang.js';
import {fieldNotes} from './nature.js';
import {fitting} from './fitting.js';
import {bestiary} from './bestiary.js';
import {streetActions,seas,chiefs,techniques,charts,routes,enemyNames,jobs,distance} from './routes.js';
import {terrain,road} from './reaches.js';
import {floorMap} from './floormap.js';
import {goals,plan} from './wayfind.js';
import {stops,hamlets,sights,regions,ways} from './land.js';
import {passport,album,padControl,streetMark} from './passport.js';
import {tales,nameOf} from './tales.js';
import {rumours} from './hearsay.js';
import {describe} from './gazetteer.js';
import {MAUL} from './maul.js';
import {stallPage,stalls} from './shops.js';
const pages=[['bag','角色','Character','M12 3a4 4 0 1 0 .01 8A4 4 0 0 0 12 3M4 21v-2q0-5 8-5t8 5v2z'],['log','任務','Quests','M5 3h14v18H5zM9 3v18M12 8h4M12 12h4M12 16h2'],['map','地圖','Atlas','M2 5l7-2 6 2 7-2v16l-7 2-6-2-7 2zM9 3v16M15 5v16'],['moves','招式','Moves','M14 2L4 14h7l-1 8 10-13h-7z'],['set','設定','Settings','M10 2h4l1 3 3 1 3-1 2 4-3 2v3l2 2-2 4-3-1-3 1-1 3H9l-1-3-3-2-2 1-2-4 2-2v-3L1 8l2-4 3 1 3-1zM12 8a4 4 0 1 0 .01 8A4 4 0 0 0 12 8']];
function symbol(d){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',d);svg.append(p);return svg
}
const marks={street:['銅環','#995011'],vane:['風哨','#006656'],pass:['南北口','#b64920'],port:['驛站','#027daf'],story:['章節','#ffa616'],npc:['居民','#35746d'],box:['貨箱','#bd7200'],ore:['採集','#3685c5'],chief:['首領','#bd2e50'],foe:['野獸','#875194'],rune:['拓印','#6856a5'],letter:['信筒','#815c4e']};
const circle=(c,x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,7);c.fill()};
export function radar(g,c){
 const w=g.crossing,p=g.p.p;c.fillStyle='#282b32';c.fillRect(0,0,240,240);
 c.strokeStyle='#385767';for(let i of [40,80,118]){c.beginPath();c.arc(120,120,i,0,7);c.stroke()}
 for(const m of w.local.concat(w.gates||[],streetMark(w.i)))if(w.available(m)&&distance(p,m)<92)circle(c,120+(m.x-p.x)*1.28,120+(m.z-p.z)*1.28,5,marks[m.kind][1]);
 const q=w.guide();if(q){let s=Math.min(1.28,106/(distance(p,q)||1));circle(c,120+(q.x-p.x)*s,120+(q.z-p.z)*s,8,'#ffcc44')}
 g.ui.arrow(c,120,120,g.cam.yaw,10)
}
function moves(ui,h){
 const pick=h('select',{'aria-label':'選擇招式對象'}),panel=h('div',{cls:'skills'});
 const lists=[['守層首領',['司秤獸・鐵頷']],['野外首領',chiefs.slice(0,7)],['隱藏首領',chiefs.slice(7)],...seas.map((a,i)=>[a[1],enemyNames[i]])];
 let n=0;
 lists.forEach(([label,names])=>pick.append(h('optgroup',{label},names.map(name=>h('option',{value:String(n++)},name)))));
 const screen=h('canvas',{width:620,height:240,'aria-label':'俯視攻擊預警與閃避示意'}),note=h('p'),stamp=h('strong'),c=pen(screen.getContext('2d'));
 const scenes=[['拖鏈衝撞','直線','引牠衝向秤的輕側，在鐵鏈繃緊前往側面閃。',1.35,28],['頷剷','扇形','看到白光舉劍彈反，或繞向肩後。後面的階段會連剷。',.82,10.95],['重踏','圓形','前蹄抬起時退出紅圈。落地會把棘爪震快幾格。',1.15,6.4],['秤鏈橫掃','環形','貼著牠站，藍圈裡掃不到。',1.2,11.8],['甩落砝碼','圓形','第二階段起。一直走動，不要停在圈裡。',1.15,2.1],['重斗擺盪','直線','第三階段。重側的斗會盪過來，站到輕側去。',1.7,40],['後跳','圓形','第三階段。拉開距離，接著多半是衝撞。',.25,4],...Object.values(MAUL).map(m=>[m.zh,m.shape,(m.from>1?'第'+'二三'[m.from-2]+'階段起。':'')+m.hint,m.wind,m.r])];
 const book=bestiary(ui,h,pick);
 let start=0,selected,stopped=false,elapsed=0;
 function render(t){
  const [name,shape,hint,d,r]=selected;
  const a=Math.min(1,t/d),line=shape==='直線',sweep=shape==='扇形',hoop=shape==='環形';
  c.fillStyle='#34363e';c.fillRect(0,0,620,240);c.strokeStyle='#294860';c.lineWidth=1;
  for(let i=0;i<620;i+=30){c.beginPath();c.moveTo(i,0);c.lineTo(i,240);c.stroke();if(i<=240){c.beginPath();c.moveTo(0,i);c.lineTo(620,i);c.stroke()}}
  const x=line?142:sweep?238:310;
  c.fillStyle=t>=d&&t<d+.18?'#ffdc8a':'rgba(255,103,52,'+(.2+.39*a)+')';c.strokeStyle='#ff946c';c.lineWidth=3;c.beginPath();
  if(line)c.rect(x,86,350,68);else if(sweep){c.moveTo(x,120);c.arc(x,120,120,-1.24,1.24);c.closePath()}else c.arc(x,120,90,0,7);if(hoop){c.moveTo(x+38,120);c.arc(x,120,38,0,7,true)}
  c.fill();c.stroke();circle(c,x,120,19,'#ffb161');
  const shift=Math.max(0,Math.min(1,(a-.6)*3.1));
  circle(c,line?367:x+60+shift*(sweep?-96:87),120-(line?78:sweep?82:0)*shift,13,'#95eeff');
  c.fillStyle='#deefff';c.font='bold 18px sans-serif';c.fillText((t>=d?'出手':'預警')+'   '+Math.min(t,d).toFixed(2)+' s',18,30);c.fillText(r+' m',535,218);
  c.fillStyle='#ffd15e';c.fillRect(0,234,620*a,6)
 }
 function play(q){selected=q;stamp.textContent=q[0]+'　·　'+q[1];note.textContent=q[2];start=performance.now();elapsed=0;render(0)}
 function change(){const id=ui.moveId=pick.selectedIndex,items=id?[techniques[id<=10?id-1:(id-11)%10]]:scenes;
  book.update(id);
  panel.replaceChildren(...items.map(q=>h('button',{on:()=>play(q)},q[0],h('small',{},q[3]+' 秒　▶'))));play(items[0])
 }
 const pause=h('button',{cls:'chip',on:()=>{stopped=!stopped;if(!stopped)start=performance.now()-elapsed;pause.textContent=stopped?'繼續':'暫停'}},'暫停');
 pick.selectedIndex=ui.moveId||0;pick.onchange=change;change();
 function loop(now){if(!ui.pan||!screen.isConnected||screen.closest("[hidden]"))return;if(!stopped){elapsed=now-start;render(elapsed*.001%(selected[3]+1.25))}requestAnimationFrame(loop)}
 requestAnimationFrame(loop);
 return [book.head,pick,book.view,book.info,h('small',{},'橙色為攻擊範圍，藍點為閃避路線。'),panel,screen,h('div',{cls:'routeRow'},stamp,pause),note]
}
// 整層地圖：點一個地方，看路程，決定要走過去還是用傳送
export function floorPage(ui,h,btn){
 const g=ui.G,W=g.wild,info=h('div',{cls:'routeRow'}),o=g.place==='reach'?regions[g.crossing.i]:null,me=o?[g.p.p.x+o.x,g.p.p.z+o.z]:g.place==='field'?[g.p.p.x,g.p.p.z]:[0,-112];
 const pick=id=>{
  const q=goals().find(a=>a.id===id);if(!q)return;const n=q.zh||seas[q.sea][1],L=plan(q).lead(...me),far=L?(L.left>950?(L.left/1000).toFixed(1)+' 公里':Math.round(L.left/10)*10+' 公尺'):'',on=W.goal?.id===id,note=[...stops,...hamlets,...sights].find(s=>s.id===id);
  info.replaceChildren(...[h('span',{},n,h('small',{},'沿路走 '+far,note?W.seen[id]?' · 去過':' · 還沒去過':'')),describe(id)?h('p',{cls:'routeTip'},describe(id)):null,btn(on?'停止指路':'走過去',()=>{W.head(on?'':id);ui.close();if(!on)ui.toast('往'+n+'，跟著路上的光柱走',3);g.save()}),q.kind==='region'?btn('傳送',()=>g.crossing.go(routes[q.sea])):q.kind==='city'&&g.place!=='king'?btn('傳送',()=>{const p=g.points()[0];if(g.fight())return ui.toast('戰鬥中不能用轉移結晶');ui.close();g.travel(p)}):null].filter(Boolean))
 };
 const map=floorMap(ui,h,{pick}),list=h('select',{'aria-label':'選擇目的地'},h('option',{value:''},'選擇目的地'),h('optgroup',{label:'城和八區'},goals().filter(q=>q.kind==='city'||q.kind==='region').map(q=>h('option',{value:q.id},q.zh||seas[q.sea][1]))),h('optgroup',{label:'村子'},hamlets.map(s=>h('option',{value:s.id},s.zh))),h('optgroup',{label:'路站'},stops.map(s=>h('option',{value:s.id},s.zh))),h('optgroup',{label:'高原上的地方'},sights.map(s=>h('option',{value:s.id},s.zh))));
 list.onchange=()=>{if(list.value){map.select(list.value);pick(list.value)}};info.append(h('span',{},'點地圖上的標記，看怎麼去'));if(W.goal)pick(W.goal.id);
 const n=stops.filter(s=>W.seen[s.id]).length,m=hamlets.filter(s=>W.seen[s.id]).length,e=sights.filter(s=>W.seen[s.id]).length;
 return [h('div',{cls:'routeRow'},h('strong',{},'整層地圖'),btn('八區糧道',()=>ui.open('reachmap')),btn('懸穀城地圖',()=>ui.open('oldmap'))),h('div',{cls:'routeRow'},list,btn('−',()=>map.zoom(.7)),btn('＋',()=>map.zoom(1.45)),btn('定位',()=>map.home())),map.board,info,
  h('p',{},'圓盤直徑 4.9 公里，十六條路。路站 '+n+' / 16　·　村子 '+m+' / 8　·　高原上的地方 '+e+' / 12。'),h('details',{},h('summary',{},'十六條路'),h('ul',{cls:'src'},ways.map(w=>h('li',{},w.zh+'　'+w.from+' 到 '+w.to+'。'+describe(w.id+'-road')))))]
}
function mapPage(ui,h,btn){
 const g=ui.G,w=g.crossing,i=w.i,world=g.points().concat(routes),body=[];
 const next=w.chapter<8?w.chapter:0;
 body.push(h('div',{cls:'routeRow'},h('strong',{},'八區糧道'),i<0?btn('整層地圖',()=>ui.open('floor')):btn('返回懸穀城',()=>w.go(world[0]))));
 const jump=h('select',{'aria-label':'選擇傳送據點'},world.map((q,j)=>h('option',{value:String(j),disabled:!q.ok},q.n+(!q.ok?' · 主線解鎖':''))));
 const hubs=world.length-routes.length;
 jump.selectedIndex=hubs+(i<0?next:(w.chapter===i+1&&w.chapter<8?w.chapter:i));
 const tip=h('p',{cls:'routeTip'});function change(){const j=jump.selectedIndex-hubs;tip.textContent=j<0?'返回懸穀城原野':seas[j===8?6:j][4]}
 jump.onchange=change;change();
 body.push(h('div',{cls:'routeRow'},jump,btn('出發',()=>w.go(world[jump.selectedIndex]))),tip);
 const board=h('canvas',{width:680,height:510,'aria-label':'拖曳地圖，點標記追蹤'}),c=pen(board.getContext('2d')),info=h('div',{cls:'routeRow'}),tools=h('div',{cls:'routeRow'});
 let zoom=1,dx=0,dz=i>=0&&Math.abs(g.p.p.z)>225?-Math.sign(g.p.p.z)*72:0,filter='all',pins=[];
 const palette=['#eed9a9','#b4d4b7','#d9b48d','#dcac96','#c7e1f5','#bcc6e4','#b0b1ca','#e6d7bc'];
 const paper=document.createElement('canvas');paper.width=680;paper.height=510;
 const k=pen(paper.getContext('2d'));k.fillStyle='#34363e';k.fillRect(0,0,680,510);
 if(i>=0)for(let x=-250;x<=250;x+=4)for(let z=-250;z<=250;z+=4){
  const r=Math.hypot(x,z);if(r>250)continue;
  const y=terrain(i,x,z);k.fillStyle=palette[i];k.fillRect(340+x,255+z,4,4);
  k.fillStyle='rgba(37,75,105,'+(road(i,x,z)<4?.38:Math.abs(y%2)*.11)+')';k.fillRect(340+x,255+z,4,4)
 }
 function draw(){
  c.setTransform(1,0,0,1,0,0);c.fillStyle='#34363e';c.fillRect(0,0,680,510);pins=[];
  if(i<0){
   c.strokeStyle='#54798d';for(let r=60;r<350;r+=60){c.beginPath();c.arc(340,255,r,0,7);c.stroke()}
   c.beginPath();c.strokeStyle='#edc581';c.setLineDash([7,8]);
   seas.forEach((a,j)=>{const x=340+211*Math.sin(j*Math.PI/4),z=245-196*Math.cos(j*Math.PI/4);pins.push({x,z,j});c.lineTo(x,z)});c.stroke();c.setLineDash([]);
   c.textAlign='center';c.font='bold 26px sans-serif';c.fillStyle='#ffe5a6';c.fillText('八驛糧道',340,244);c.font='18px sans-serif';c.fillText('THE GRAIN ROAD',340,275);
   for(const {x,z,j} of pins){circle(c,x,z,14,j===next?'#ffb33c':w.s.seen[j]?'#9aebee':'#7794a7');c.font='bold 23px sans-serif';c.fillStyle='#fff';c.fillText(seas[j][1],x,z+40)}
   return
  }
  c.save();c.translate(340+dx,255+dz);c.scale(zoom,zoom);c.drawImage(paper,-340,-255);c.restore();
  const pos=p=>({x:340+dx+p.x*zoom,z:255+dz+p.z*zoom});
  c.fillStyle='#976832';
  for(const gate of w.gates){
   const a=pos(gate);
   c.fillRect(a.x-5*zoom,a.z+(gate.side<0?-54*zoom:0),10*zoom,(gate.to==null?6:54)*zoom)
  }
  for(const m of w.local.concat(w.gates||[],streetMark(w.i))){
   if(!w.available(m)||filter!=='all'&&filter!==m.kind)continue;
   const {x,z}=pos(m);pins.push({x,z,m});circle(c,x,z,11,'#fff');circle(c,x,z,8,marks[m.kind][1])
  }
  const target=w.guide();
  if(target){
   const t=pos(target),u=pos(g.p.p);
   c.strokeStyle='#67502c';c.setLineDash([5,7]);c.lineWidth=2;
   c.beginPath();c.moveTo(u.x,u.z);c.lineTo(t.x,t.z);c.stroke();c.setLineDash([]);
   c.strokeStyle='#fffbeb';c.lineWidth=4;c.beginPath();c.arc(t.x,t.z,15,0,7);c.stroke()
  }
  const q=pos(g.p.p);circle(c,q.x,q.z,13,'#153947');circle(c,q.x,q.z,7,'#66fff6')
 }
 let drag;
 board.onpointerdown=e=>{board.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,dx,dz]};
 board.onpointermove=e=>{if(!drag||i<0)return;const s=680/board.clientWidth;dx=Math.max(-240*zoom,Math.min(240*zoom,drag[2]+(e.clientX-drag[0])*s));dz=Math.max(-240*zoom,Math.min(240*zoom,drag[3]+(e.clientY-drag[1])*s));draw()};
 board.onpointercancel=()=>drag=null;
 board.onpointerup=e=>{
  if(!drag)return;const d=Math.hypot(e.clientX-drag[0],e.clientY-drag[1]);drag=null;if(d>7)return;
  const r=board.getBoundingClientRect(),x=(e.clientX-r.left)*680/r.width,z=(e.clientY-r.top)*510/r.height;
  const near=pins.sort((a,b)=>distance(a,{x,z})-distance(b,{x,z}))[0];if(!near||distance(near,{x,z})>(i<0?58:32))return;
  if(i<0){jump.selectedIndex=near.j+hubs;change();return}
  const m=near.m;info.replaceChildren(h('span',{},m.name+' · '+Math.round(distance(g.p.p,m))+' m'),btn('追蹤',()=>w.track(m)))
 };
 if(i>=0){
  const picker=h('select',{'aria-label':'標記篩選'},h('option',{value:'all'},'所有地標'),Object.entries(marks).map(([value,[label]])=>h('option',{value},label)));
  picker.onchange=()=>{filter=picker.value;draw()};
  tools.append(picker,btn('−',()=>{zoom=Math.max(1,zoom-1);dx=dz=0;draw()}),btn('＋',()=>{zoom=Math.min(5,zoom+1);draw()}),btn('定位',()=>{dx=-zoom*g.p.p.x;dz=-zoom*g.p.p.z;draw()}));
  info.append('點選標記可追蹤',btn('回章節',()=>w.track(null)))
 }
 if(i>=0)body.push(h('small',{},'驛牌往北，左側銅環可'+streetActions[i]+'。'));
 if(i>=0)body.push(h('div',{cls:'routeRow'},btn('追蹤 · '+w.vane.name,()=>w.track(w.vane)),h('span',{},'風印 '+w.seals+' / 8 · '+(w.s.marks[w.vane.id]?'本站已取得':'沿東支路到風哨放帆'))));
 if(i>=0)body.push(h('small',{},'出了口就接到外面的路。想走去別的地方，開整層地圖選目的地。'),h('div',{cls:'routeRow'},...w.gates.map(m=>btn('步行 · '+m.name,()=>w.track(m)))));
 draw();body.push(tools,board,info);
 if(i>=0)body.push(h('p',{},seas[i][1]+'　貨箱 '+w.boxes(i)+'/13　·　採集點 10 處'),
  h('div',{cls:'pinKey'},Object.values(marks).map(([name,paint])=>{
    const dot=h('i');dot.style.background=paint;return h('span',{},dot,name)
  })));
 return body
}
// 居民的故事：誰有事、在哪裡、走到第幾步。還沒遇到的只寫地方，不先說破
const whereOf=t=>t.zone>=0?seas[t.zone][1]:({tess:'懸穀城',ilse:'懸穀城'})[t.giver]||hamlets.find(s=>s.id==='h'+['tolm','hollis','marrow','oba','vesper','isa','odile','maud'].indexOf(t.giver))?.zh||'';
function talePage(ui,h,btn){
 const g=ui.G,T=g.tales,f=T.facts(),done=T.count,on=tales.filter(t=>T.active(t)),rest=tales.filter(t=>!T.s[t.id].n),over=tales.filter(t=>T.done(t.id));
 const row=t=>h('section',{},h('strong',{},t.zh),h('small',{},whereOf(t)+'　·　'+nameOf(t.giver)),h('p',{},T.step(t).todo+'（第 '+T.s[t.id].n+' 步，共 '+t.steps.length+' 步）'),btn(T.track===t.id?'停止追蹤':'追蹤',()=>{T.follow(T.track===t.id?'':t.id);g.save();ui.close()}));
 return [h('div',{cls:'routeRow'},h('strong',{},'居民的故事　'+done+' / '+tales.length),btn('八驛任務',()=>ui.open('log'))),
  on.length?h('div',{cls:'tales'},on.map(row)):h('p',{},'目前沒有進行中的故事。城裡、八個村子和八區的旅店，各有人有事想說。'),
  h('h3',{},'還沒聽過的'),h('ul',{cls:'src'},rest.map(t=>{const open=T.open(t);return h('li',{},whereOf(t)+'　·　'+nameOf(t.giver)+(open?'　「'+t.blurb+'」':'　'+(t.lock||'')))})),
  over.length?h('h3',{},'說完的'):null,...over.map(t=>{const e=T.end(t.id);return h('details',{},h('summary',{},'✓ '+t.zh+'　'+t.title),h('p',{},e[0]+'。'+e[3]))}),
  h('h3',{},'傳聞　'+rumours.filter(r=>T.rum[r.id]===2).length+' / '+rumours.length+' 則親眼看過'),h('ul',{cls:'src'},rumours.map(r=>h('li',{},T.rum[r.id]?r.zh+'　'+(T.rum[r.id]===2?'看過了，還是不完全知道':r.todo):'還沒聽過。秤心集的柯文喜歡說這些'))),
  h('p',{},'聽過的傳聞不保證是真的。走到現場，也只看得到一部分。')]
}
export function menu(ui,h,t){
 const g=ui.G,w=g.crossing,s=w.s,btn=(name,on)=>h('button',{cls:'chip',on},name),link=(k,n)=>btn(n,()=>ui.open(k));
 const sel=({floor:'map',help:'set',ver:'set',notes:'bag',album:'bag',fitting:'bag',gear:'bag',shop:'bag',stall:'bag',tales:'log',forge:'bag',freight:'log',oldmap:'map',reachmap:'map',travel:'map'})[t]||t;
 const tabs=h('nav',{cls:'compass'},pages.map(([k,n,,d])=>h('button',{cls:k===sel?'current':'',on:()=>ui.open(k)},symbol(d),n)));
 const i0=w.i;let body=[],title=pages.find(a=>a[0]===sel)||pages[0];
 if(t==='bag')body=[passport(ui,h),h('div',{cls:'routeRow'},link('gear','裝備強化'),link('album','八驛行旅簿'),link('map','八區糧道')),...ui.p_bag()];
 else if(t==='album')body=[btn('三語詞典',openGuide),link('notes','生態觀察簿'),...album(ui,h,btn)];
 else if(t==='notes')body=fieldNotes(ui,h,btn,routes);
 else if(t==='fitting')body=[fitting(ui,h,btn),link('gear','回裝備強化')];
 else if(t==='gear'||t==='freight'||t==='oldmap'){
  const links=t==='oldmap'?[link('floor','整層地圖'),link('reachmap','八區糧道'),link('freight','糧路簿')]:
    t==='gear'?[link('bag','回角色'),link('fitting','主角試穿'),link('freight','糧路簿')]:[link('log','八驛任務'),link('gear','裝備強化')];
  if(t!=='oldmap'&&g.place==='field')links.push(link('oldmap','懸穀城地圖'));
  body=[h('div',{cls:'routeRow'},links),...ui['p_'+t]()]
 }
 else if(t==='log'){
  const i=w.i>=0?w.i:Math.min(7,w.chapter);
  body=[h('div',{cls:'routeRow'},link('tales','居民的故事 '+g.tales.count+' / '+tales.length),link('freight','糧路簿'),link('map','糧道地圖')),h('h3',{},'糧道　'+Math.min(w.chapter,8)+' / 8　·　委託 '+Object.values(s.tasks).filter(x=>x===9).length+' / 40')];
  seas.forEach((a,j)=>{
   const d=h('details',{open:i===j},h('summary',{},(j<w.chapter?'✓ ':j===w.chapter?'◆ ':'◇ ')+(j+1)+'　'+a[3]+' · '+a[1]),h('p',{},a[4]));
   if(j===w.chapter)d.append(h('p',{},s.step%3===2?(j===7?'到驛站決定首批物資':'擊敗當地首領並返回驛站'):a[s.step%3?7:5]),btn(j===w.i?'繼續章節':'前往驛站',()=>j===w.i?w.track(null):w.go(routes[j])));
   if(j<w.chapter)d.append(h('p',{},a[8]+(j===7?(s.end==='bread'?'　麵粉先行。':'　種糧先行。'):'')));
   for(const m of charts[j].filter(m=>m.job)){
    const v=s.tasks[m.id];d.append(h('div',{cls:'routeRow'},h('span',{},m.job,h('small',{},m.name+' · '+jobs[m.n])),v===9?'已完成':btn(w.i!==j?'前往':v?'追蹤':'找人',()=>w.i===j?w.track(m):w.go({...routes[j],track:m.id}))))
   }
   body.push(d)
  })
 }else if(t==='tales')body=talePage(ui,h,btn);
 else if(t==='stall')body=stallPage(ui,h,ui.stallId);
 else if(t==='map')body=i0<0?floorPage(ui,h,btn):[h('div',{cls:'routeRow'},link('floor','整層地圖')),...mapPage(ui,h,btn)];
 else if(t==='floor')body=floorPage(ui,h,btn);
 else if(t==='reachmap')body=mapPage(ui,h,btn);
 else if(t==='moves')body=moves(ui,h);
 else if(t==='set')body=[h('div',{cls:'routeRow'},link('help','操作說明'),link('ver','版本與授權')),padControl(ui,h),...ui.p_set()];
 else body=ui['p_'+t]();
 const [name,en]=({tales:['居民的故事','Tales'],stall:stalls[ui.stallId]?[stalls[ui.stallId].zh,stalls[ui.stallId].en]:['店舖','Shop'],notes:['生態觀察簿','Field notes'],fitting:['裝備試穿','Fitting'],shop:['尼洛的帳桌','Supplies'],gear:['裝備強化','Equipment'],forge:['希格的鍛鏈坊','Smithy'],freight:['糧路簿','Journal'],oldmap:['懸穀城地圖','City map'],floor:['整層地圖','Floor map'],reachmap:['八區糧道','Grain road'],travel:['轉移門','Travel'],album:['八驛行旅簿','Collection'],help:['操作說明','Controls'],ver:['版本與授權','Credits']})[t]||title.slice(1);
 ui.panel(h('span',{},name,h('small',{},en.toUpperCase())),body,{tabs});
 const pane=document.querySelector('#panel .pn');pane.classList.add('silver');pane.prepend(tabs);
 pane.querySelector('header').prepend(symbol(title[3]));
}
