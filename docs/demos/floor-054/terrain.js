// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
import {createActor} from './actors.js';
import {L} from './hud.js';
import {links,places,pose,canWalk,here,door,exits,travel,advance,endpoint,loadTrail,clamp} from './country.js';
import {landscape} from './landscape.js';

const {abs,min,max,sin,cos,PI,hypot}=Math;
const name=k=>L(places[k][3],places[k][4]);
const season={spring:['春','Spring'],summer:['夏','Summer'],autumn:['秋','Autumn'],winter:['冬','Winter']};
const weather={rain:['雨','Rain'],overcast:['陰','Cloudy'],clear:['晴','Clear']};
const metres=x=>Math.round(x)+' m';
const leftAt=s=>s.sign>0?links[s.id].length-s.d:s.d;
const target=s=>s.sign>0?links[s.id].b:links[s.id].a;
const flip=s=>{s.sign=-s.sign};
const across=(id,at)=>links[id].a===at?links[id].b:links[id].a;

const keyFor=leg=>'laurel-054-walk-v1-'+(leg?'shore':'ridge');
function savedRoute(g,journal,leg=false){
 if(journal.practice)return null;
 try{return loadTrail(JSON.parse(sessionStorage.getItem(keyFor(leg))),here(g,leg),journal,leg)}
 catch{return null}
}
export function trailLabel(g,journal){
 const saved=savedRoute(g,journal);
 return saved?L('續走至','Resume to ')+name(target(saved))+' · '+metres(leftAt(saved)):L('步行全境・4.7 km','Walk the floor · 4.7 km');
}
function overlay(){
 const pane=document.createElement('aside');pane.id='range054';
 pane.style.cssText='position:fixed;inset:0;z-index:30;pointer-events:none;font:500 14px/1.5 system-ui,sans-serif;color:#fff;letter-spacing:.055em;text-shadow:0 1px 4px #061328;background:linear-gradient(#07192d77,transparent 16%,transparent 80%,#07192d88)';
 pane.innerHTML=`<div style="position:absolute;top:4%;left:3.5%;border-left:3px solid #f7c35f;padding-left:14px"><small style="font:600 11px monospace;letter-spacing:.17em;color:#ffdd93">FLOOR 054　 /　 4.7 KM</small><div id="walkName" style="font-size:21px;font-weight:600"></div><div id="walkWeather" style="font-size:13px"></div></div>
 <div style="position:absolute;right:3.5%;top:4%;text-align:right"><div id="walkNext" style="font-size:17px;color:#ffe2a3"></div><div style="height:3px;margin:7px 0;background:#17293e99;width:min(240px,28vw)"><div id="walkBar" style="height:100%;background:#ffcb7b"></div></div><div id="walkHeight" style="font-size:13px"></div></div>
 <div id="walkKeys" style="position:absolute;left:0;right:0;bottom:5%;text-align:center">
 <div style="display:inline-block;background:#102338c7;border:1px solid #dab7788a;padding:5px 19px;color:#ffe1a4;margin-bottom:8px;font-size:15px" id="walkHint"></div>
 <div style="font-size:13px">${L('WASD 走動　拖曳轉頭　R 看向前方　Shift 快跑　T 沿路行進　M 選路　Esc 返回','WASD Move · Drag to look · R Face path · Shift Run · T Follow road · M Paths · Esc Back')}</div></div>
 <div id="walkSign" hidden></div>
 <div id="walkPanel" role="dialog" aria-modal="true" hidden></div>`;
 document.body.append(pane);return pane;
}

// Excursions are independent of the quest/Col transaction. Only an adjacent
// road can be chosen. Entering the boss uses the normal gallery door.
export async function walkFloor({renderer,canvas,g,journal,climate=()=>({}),legOnly=false}){
 // Experiment, off unless ?wayhome=1. Load before any overlay exists so a failed import leaves nothing behind.
 const plan=new URLSearchParams(location.search).get('wayhome')==='1'?(await import('./wayhome.js')).route:null;
 const home=here(g,legOnly),valid=()=>exits(home,journal,legOnly).find(x=>x.open);
 const first=valid();
 if(!first)return null;
 const storeKey=keyFor(legOnly);
 let route=savedRoute(g,journal,legOnly)||travel(first.id,first.forward);
 const old=document.getElementById('hud'),prior=old?.hidden;
 const state=()=>climate()||{season:'spring',hour:11,weather:'clear'};
 const sky=state(),world=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.085,4200);
 let currentSeason=sky.season,env=landscape(world,sky,legOnly,!!journal.world.firstDance);
 const hero=createActor('hero');hero.equip({cuffs:journal.equipped});world.add(hero.root);
 const pane=overlay(),field=id=>pane.querySelector('#walk'+id),panel=field('Panel');
 // Keep road labels separate on narrow screens, also when guidance is disabled.
 pane.classList.add('walkGuide');
 field('Name').parentElement.classList.add('walkPlace');
 field('Next').parentElement.classList.add('walkStats');
 if(old)old.hidden=true;
 let last=performance.now(),t=0,raf=0,drag=null,auto=false,closed=false;
 const abort=new AbortController(),keys=new Set();
 const on=(obj,type,fn)=>obj.addEventListener(type,fn,{signal:abort.signal});
 const diagnostic=new URLSearchParams(location.search).has('diagnostics');
 let travelled=0,yaw=0,pitch=.20,saved=0,preview=null;
 // Guidance home belongs to this walk. It is never stored and never moves the player.
 let homeward=false,notice='';
 // Replan at each junction from the live journal. No road list survives between junctions.
 function homeRoads(at,peek){
  if(!homeward||!at)return null;
  const roads=plan(at,'hall',journal,legOnly);
  if(roads?.length)return roads;
  if(peek)return null;
  homeward=false;
  notice=roads?L('已到月桂城，回城指引結束。','You have reached Laurel City. Guidance ended.'):
   L('沒有開放的路回月桂城，回城指引已撤掉。','No open road leads to Laurel City. Guidance withdrawn.');
  return null;
 }
 const sign=field('Sign'),projected=new T.Vector3();
 // Preview is a camera cue only. Commit the actual road only on confirmation.
 function previewExit(exit){
   preview=exit;
   sign.hidden=!exit;
   if(!exit)return;
   const road=links[exit.id],pt=pose(road,exit.forward?28:road.length-28);
   projected.set(pt.x,pt.y+9.6,pt.z);
   sign.textContent=name(exit.key)+'　·　'+metres(road.length);
 }
 function dismiss(){
   previewExit(null);panel.hidden=true;field('Keys').hidden=false;
   canvas.focus({preventScroll:true});
 }
 function remember(){
  if(journal.practice)return;
  try{sessionStorage.setItem(storeKey,JSON.stringify({...route,home}))}catch{}
 }
 function choose(exit,suggested){
  if(!exit.open||!endpoint(route))return;
  if(plan){
   // The list is a snapshot even after cancelling guidance. Recheck manual choices too.
   const guiding=homeward;
   notice='';
   const now=homeRoads(endpoint(route)),shut=!canWalk(exit.id,journal);
   if(shut||(guiding&&!now)||(suggested&&now?.[0]!==exit.id)){
    notice=(shut?L('這條路已關閉。','That road has closed. '):suggested?L('路況變了，舊建議已撤掉。','Conditions changed. The old suggestion was withdrawn. '):'')+notice;
    return paths(true);
   }
  }
  notice='';
  route=travel(exit.id,exit.forward);
  auto=false;yaw=0;pitch=.20;travelled=0;
  dismiss();remember();
 }
 function pause(){
  keys.clear();auto=false;drag=null;
 }
 function paths(repaint){
  pause();pane.style.visibility='';
  if(!panel.hidden&&repaint!==true){dismiss();return}
  const at=endpoint(route),ls=at?exits(at,journal,legOnly):[];
  panel.hidden=false;field('Keys').hidden=true;
  const title=at?name(at):name(links[route.id].a)+' · '+name(links[route.id].b);
  panel.setAttribute('aria-label',title);
  panel.replaceChildren();
  const heading=document.createElement('strong');
  heading.textContent=title;panel.append(heading);
  function button(label,cb,exit){
   const b=document.createElement('button');
   b.textContent=label;b.onclick=cb;b.disabled=!!exit&&!exit.open;
   b.onfocus=()=>previewExit(exit);
   const hover=()=>{if(!b.disabled&&document.activeElement!==b)b.focus({preventScroll:true})};
   // Repainting the list under a stationary pointer must not steal the new suggestion's focus.
   if(plan)b.onpointermove=hover;else b.onpointerenter=hover;
   panel.append(b);return b;
  }
  let selected,toHome,toggle;
  const roads=plan&&homeRoads(at);
  if(at){
   for(const q of ls){
    const lock=q.id===7?L('須通過兩扇金扉','Open both gates'):q.id===8?L('長衣輪穿與花冠門','Shared coat + arch'):L('須通過花冠門','Open Laurel Arch');
    const road=links[q.id],start=pose(road,q.forward?0:road.length),end=pose(road,q.forward?28:road.length-28);
    const oct=(Math.round(Math.atan2(end.x-start.x,start.z-end.z)*4/PI)+8)%8;
    const compass=L('北 東北 東 東南 南 西南 西 西北','N NE E SE S SW W NW').split(' ')[oct];
    const suggested=roads?.[0]===q.id;
    const b=button((q.open?compass:'×')+'　'+name(q.key)+' · '+(q.open?metres(road.length):lock),()=>choose(q,suggested),q);
    if(q.id===route.id&&q.open&&leftAt(route)>3)selected=b;
    // Its own line, so the mark never wraps mid-phrase and stays readable when the status below is scrolled out.
    if(suggested){toHome=b;b.append(document.createElement('br'),L('→ 回城，還有 ','→ Home, ')+roads.length+L(' 段',roads.length>1?' roads':' road'))}
   }
   if(plan)toggle=button(homeward?L('取消回城指引','Cancel guidance home'):L('帶我回月桂城','Take me back to Laurel City'),()=>{
    notice='';homeward=!homeward;paths(true);
   });
   // Below the toggle, so the roads and the toggle stay where the pointer left them.
   if(roads||plan&&notice){
    const status=document.createElement('div');
    status.id='walkHome';status.setAttribute('role','status');
    status.style.cssText='margin:6px 0 2px;padding:5px 9px;border:1px dashed #8ae8fa;color:#c9f6ff;font-size:13px;letter-spacing:0;white-space:pre-line';
    const total=roads?.reduce((sum,id)=>sum+links[id].length,0);
    status.textContent=notice+(notice&&roads?'\n':'')+(roads?L('回月桂城　下一站 ','To Laurel City · Next: ')+name(across(roads[0],at))+
     L('\n還有 ','\n')+roads.length+L(' 段',roads.length>1?' roads left':' road left')+'　·　'+metres(total):'');
    panel.append(status);
   }
  }else button(L('折返','Turn around'),()=>{flip(route);yaw=0;remember();dismiss()});
  button(L('繼續步行　M','Close  M'),paths);
  const tip=document.createElement('small');
  tip.textContent=L('↑ ↓ 看向路口　Enter 確認　Esc 取消','↑ ↓ Preview · Enter Select · Esc Cancel');
  panel.append(tip);
  (toHome||(repaint===true&&toggle)||selected||panel.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
  // In a short window the list scrolls. Keep the suggested road or the toggle in view.
  if(toHome||repaint===true)document.activeElement.scrollIntoView({block:'nearest'});
 }
 return new Promise((resolve,reject)=>{
  function end(place=null,err=null,preserve=false){
   if(closed)return;closed=true;cancelAnimationFrame(raf);
   if(!journal.practice)try{
    if(preserve)remember();else sessionStorage.removeItem(storeKey);
   }catch{}
   abort.abort();pane.remove();if(old)old.hidden=prior;
   hero.root.removeFromParent();hero.dispose();env.dispose();delete canvas.dataset.walk;
   if(err)reject(err);else resolve(place);
  }
  on(window,'pagehide',event=>{if(!event.persisted)end(null,null,true);else{remember();pause()}});
  on(window,'blur',()=>{remember();pause()});
  on(document,'visibilitychange',()=>{last=performance.now();remember();pause()});
  on(window,'keydown',e=>{
   if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.keyCode===229||e.defaultPrevented)return;
   const k=e.code;
   if(!panel.hidden){
    if(!panel.contains(document.activeElement))return;
    if(k==='Escape'||k==='KeyM'){e.preventDefault();if(!e.repeat)paths()}
    else if(['ArrowDown','ArrowUp','Tab'].includes(k)){
     e.preventDefault();const bs=[...panel.querySelectorAll('button:not(:disabled)')];
     bs[(bs.indexOf(document.activeElement)+(k==='ArrowDown'||k==='Tab'&&!e.shiftKey?1:-1)+bs.length)%bs.length]?.focus();
    }
    return;
   }
   if(e.target!==canvas||document.activeElement!==canvas)return;
   if(!['KeyR','KeyM','KeyP','KeyF','KeyE','KeyT','KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','Escape'].includes(k))return;
   e.preventDefault();if(e.repeat)return;
   if(k==='Escape')return end();
   if(k==='KeyM')return paths();
   if(k==='KeyP'){pane.style.visibility=pane.style.visibility?'':'hidden';return}
   if(k==='KeyR'){yaw=0;pitch=.20}
   if(k==='KeyF'||k==='KeyE'){
    const node=endpoint(route),out=node&&door(node,journal);
    if(out&&canWalk(route.id,journal))end(out);
    return;
   }
   if(k==='KeyT'){
    if(leftAt(route)<.01){flip(route);yaw=0}
    auto=!auto;
   }
   if(['KeyW','KeyA','KeyS','KeyD'].includes(k))auto=false;
   keys.add(k);
  });
  on(window,'keyup',e=>keys.delete(e.code));
  if(plan){
   // Clicking scenery or panel padding must not blur the current road. Keep
   // native button clicks, and never reclaim focus from outside this panel.
   const keepChoice=e=>{
    if(e.button===0&&!panel.hidden&&panel.contains(document.activeElement)&&!e.target.closest('button'))e.preventDefault();
   };
   on(canvas,'mousedown',keepChoice);
   on(panel,'mousedown',keepChoice);
  }
  on(canvas,'pointerdown',e=>{if(panel.hidden&&e.button===0){canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}});
  on(canvas,'pointermove',e=>{
   if(!drag)return;
   yaw+=(e.clientX-drag[0])*.004;pitch=clamp(pitch+(e.clientY-drag[1])*.004,-.07,.72);
   drag=[e.clientX,e.clientY];
  });
  on(canvas,'pointerup',()=>drag=null);on(canvas,'pointercancel',()=>drag=null);
  const held=k=>Number(keys.has(k));
  function step(now){
   try{
    const dt=panel.hidden&&!document.hidden?clamp((now-last)*.001,0,.22):0;last=now;t+=dt;
    const r=links[route.id],start=route.d;
    yaw+=dt*1.52*(held('ArrowLeft')-held('ArrowRight'));
    const u=auto?1:held('KeyW')-held('KeyS'),v=auto?0:held('KeyA')-held('KeyD');
    const speed=held('ShiftLeft')||held('ShiftRight')?auto?54:13:6;
    const norm=dt*speed/max(1,hypot(u,v))*route.sign;
    const dx=auto?-clamp(route.offset,-dt*3,dt*3):(v*cos(yaw)+u*sin(yaw))*norm;
    const q=advance(route,auto?norm:(u*cos(yaw)-v*sin(yaw))*norm,dx);
    if(auto&&leftAt(route)<.001)auto=false;
    const diff=abs(route.d-start);
    travelled+=diff;
    const moving=diff>.0001||abs(dx)>.0001;
    if(t-saved>2){saved=t;remember()}
    const p=hero.root.position;p.copy(q);
    const dir=q.yaw+(route.sign<0?PI:0);
    const look=preview?Math.atan2(projected.x-q.x,projected.z-q.z):dir+yaw;
    hero.root.rotation.y=dir+(moving&&!auto?Math.atan2(v,u)+yaw:0);
    hero.update(t,dt,{speed:moving?1:0,sheathed:true});
    const distance=5.92;
    const rise=pose(r,route.d+3).y-pose(r,route.d-3).y;
    const inclination=preview?.08:pitch-.76*route.sign*cos(yaw)*Math.atan2(rise,6);
    cam.aspect=canvas.clientWidth/max(1,canvas.clientHeight);cam.updateProjectionMatrix();
    cam.position.set(q.x-sin(look)*distance,q.y+1.16+sin(inclination)*distance,q.z-cos(look)*distance);
    cam.lookAt(q.x,q.y+1.03,q.z);
    if(preview){
      cam.updateMatrixWorld();
      const v=projected.clone().project(cam);
      sign.style.left=((v.x+1)*50)+'%';
      sign.style.top=clamp((1-v.y)*50,18,65)+'%';
    }
    const c=state();
    if(c.season!==currentSeason){
     hero.root.removeFromParent();env.dispose();
     currentSeason=c.season;
     env=landscape(world,c,legOnly,!!journal.world.firstDance);
     world.add(hero.root);
    }
    env.update(t,p,c);
    renderer.info.reset();renderer.render(world,cam);
    const at=endpoint(route),remain=leftAt(route),to=target(route),from=route.sign>0?r.a:r.b;
    const spec=season[c.season]||season.spring,wet=weather[c.weather]||weather.clear;
    field('Name').textContent=at?name(at):name(from)+' → '+name(to);
    field('Weather').textContent=L(...spec)+'　/　'+L(...wet)+'　·　'+L('山脊全境','Highland trail');
    field('Next').textContent=name(to)+'　'+metres(remain);
    field('Height').textContent=L('高度 ','Elevation ')+metres(q.y)+'　·　'+L('已走 ','Travelled ')+metres(travelled);
    field('Bar').style.width=(100*(1-remain/r.length))+'%';
    let hint=at?(door(at,journal)?L('F 進入','F Enter ')+name(at)+L('　／　M 選路','　/　M Choose route'):L('M 選路　／　T 折返','M Choose route　/　T Return')):auto?L('沿路行進　·　再次按 T 停下','Following path　·　T Stop'):L('Shift ＋ T　疾行至下一個路口','Shift + T　Fast travel on foot');
    if(plan){
     if(!at)notice='';
     // The open list is a snapshot. Only look while it is open, so its notice changes when the player confirms or closes it.
     const roads=homeRoads(at,!panel.hidden);
     hint=roads?hint+L('　／　回城下一站 ','　/　Home via ')+name(across(roads[0],at)):notice?notice.replace(/[。.]\s*$/,'')+'　／　'+hint:hint;
    }
    field('Hint').textContent=hint;
    if(diagnostic)canvas.dataset.walk=JSON.stringify({t,at,id:route.id,next:to,preview:preview?.key,auto,remain,d:route.d,length:r.length,x:q.x,y:q.y,z:q.z,travelled,loaded:env.loaded,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,season:c.season,weather:c.weather,error:renderer.getContext().getError(),...(plan&&{homeward,notice})});
    raf=requestAnimationFrame(step);
   }catch(error){end(null,error)}
  }
  canvas.focus({preventScroll:true});step(last);
 });
}
