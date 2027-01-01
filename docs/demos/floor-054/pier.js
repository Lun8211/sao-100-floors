// MIT · ai_assisted: true · human_reviewed: true
import {cast,lakeFish,creel} from './angling.js';
import {L,$} from './hud.js';

// One reading per frame drives the rod tip, the float, the line and the
// caption. The two limits are the ones S24 already plays by: its warning
// zone before a break, and its own rule for a line that has gone slack.
const TIGHT=.77,LOOSE=.1;
export function reading(s){
  if(s.phase==='cast')return 'charge';
  if(s.phase==='wait')return s.bobber>.2?'nibble':'drift';
  if(s.phase==='fight')return s.tension>TIGHT?'tight':s.tension<LOOSE&&s.mode!=='rest'?'loose':s.mode==='dart'?'dart':'reel';
  return s.phase;
}

// Where the rod and float are for a reading. dip is the angle of the tip
// section below level, in degrees. A raised rod is negative.
export function pose(s,cue=reading(s),wave=0,sway=0){
  const fight=s.phase==='fight',bend=fight?s.tension*110:0;
  let tip=[650-bend*.35,145+bend],shake=0;
  if(cue==='charge')tip=[650+60*s.power,145-90*s.power];
  if(cue==='nibble'){tip=[650,157+3*Math.sin(wave)];shake=2.5*Math.sin(wave*1.7)}
  if(cue==='bite')tip=[641,176];
  const knee=[720,150-bend*.25],water=297-s.distance*2;
  // Until the lure is in the water the float hangs from the tip.
  const afloat=s.phase!=='ready'&&s.phase!=='cast';
  // S24 moves the float one step after it opens the bite, and a quick
  // strike can hook before that. Draw the hooked float under from the first frame.
  const sink=afloat?24*(cue==='bite'||fight?1:s.bobber):0;
  const float=afloat?[475+(fight?sway*56:Math.sin(s.time)*9)+shake,water]:[tip[0]-3,tip[1]+74];
  const end=[float[0],float[1]+Math.min(sink,16)-16];
  return {tip,knee,bend,water,afloat,sink,float,end,dip:+(Math.atan2(tip[1]-knee[1],knee[0]-tip[0])*180/Math.PI).toFixed(1)};
}

// The line itself says which way the tension is wrong. Too tight is a
// thick straight line crossed by three ticks. Too slack is a dashed line
// hanging in bellies. Shapes, not colours, so they survive greyscale.
const n=v=>+v.toFixed(1);
export function strand(cue,[x,y],[ex,ey],bend=0,wave=0){
  const len=Math.hypot(ex-x,ey-y)||1,nx=(ey-y)/len,ny=(x-ex)/len;
  const at=t=>[x+(ex-x)*t,y+(ey-y)*t];
  if(cue==='tight'){
    const mark=[.3,.5,.7].map(t=>{const [px,py]=at(t);return `M${n(px-nx*8)} ${n(py-ny*8)}L${n(px+nx*8)} ${n(py+ny*8)}`}).join('');
    return {d:`M${n(x)} ${n(y)}L${n(ex)} ${n(ey)}`,width:2.8,dash:'',mark};
  }
  if(cue==='loose'){
    let d=`M${n(x)} ${n(y)}`;
    for(let i=1;i<=24;i++){
      const t=i/24,[px,py]=at(t),arch=Math.sin(Math.PI*t),curl=Math.sin(t*Math.PI*5+wave*.12)*10*arch;
      d+=`L${n(px+nx*curl)} ${n(py+ny*curl+arch*54)}`;
    }
    return {d,width:1.6,dash:'7 6',mark:''};
  }
  if(cue==='bite'||cue==='charge'||cue==='ready')return {d:`M${n(x)} ${n(y)}L${n(ex)} ${n(ey)}`,width:1.4,dash:'',mark:''};
  return {d:`M${n(x)} ${n(y)}Q${n(ex+50)} ${n((y+ey)/2+50-bend*.46)} ${n(ex)} ${n(ey)}`,width:1.4,dash:'',mark:''};
}

// Short captions beside the float or the line, so nothing depends on sound.
export const signs={
  nibble:['試咬　先等','Nibble · wait'],
  bite:['沉了　按！','Sunk · press!'],
  tight:['過緊　放開','Too tight · let go'],
  loose:['過鬆　按住收線','Too slack · hold to reel'],
  dart:['衝刺　放開','Dashing · let go'],
  run:['衝刺　讓牠游','Dashing · let it run'],
  snap:['斷線','Line broke'],slack:['脫鉤','Hook slipped'],spooked:['魚嚇跑了','Spooked'],missed:['錯過揚竿','Missed'],
  'line-out':['線放盡了','Out of line'],'no-fish':['沒有魚','No fish'],escaped:['脫鉤','Escaped']
};
// One thing to do differently next cast, per way of losing the fish.
export const counsel={
  snap:['下次：魚一衝刺或張力條轉橘就放開，等牠停下再收。','Next cast: let go when it dashes or the bar turns orange. Reel once it rests.'],
  slack:['下次：魚在游時別放太久，線一垂下就按住收線。','Next cast: do not leave the line limp while it swims. Hold to reel as soon as it sags.'],
  spooked:['下次：輕顫不要按，等浮標整顆沉下再按一次。','Next cast: leave the shivers alone. Press once when the float goes right under.'],
  missed:['下次：浮標一沉就按空白鍵，大約一秒內。','Next cast: press Space as soon as the float sinks, within about a second.'],
  'line-out':['下次：魚停下時按住收線，別讓線一直放出去。','Next cast: hold to reel whenever it rests, before the line runs out.'],
  'no-fish':['下次：換個拋距再試。','Next cast: try another distance.'],
  escaped:['下次：魚停下時收線，衝刺時放開。','Next cast: reel while it rests, let go when it dashes.']
};
const titles={snap:['魚線斷了','Line broke'],slack:['線太鬆，魚脫鉤了','Too slack · the hook slipped'],
  spooked:['搶提三次，魚跑了','Struck early three times · spooked'],missed:['錯過揚竿三次','Missed the strike three times']};

// This cast and the fish it can reach, as one row. Species that need a
// longer cast are listed with their distance on the row below.
export function castRow(school,d,fixed,pick=L){
  const near=school.filter(f=>d>=(f.minCast||0)),far=school.filter(f=>d<(f.minCast||0)).sort((a,b)=>a.minCast-b.minCast);
  return {ids:near.map(f=>f.id).join(' '),
    row:pick('星降湖　／　','STARFALL LAKE　／　')+(fixed?pick('本竿 ','This cast '):pick('預估 ','Aim '))+d.toFixed(1)+' m　▸　'+near.map(f=>pick(f.name,f.en)).join(' · '),
    far:far.length?pick('再遠才有　','Farther out　')+far.map(f=>pick(f.name,f.en)+' '+f.minCast+' m').join(' · '):
      pick('此刻湖裡的魚都到得了','Every fish in the lake right now is in reach')};
}

// Esc can arrive while the reeling key is still down. The rest of that
// key press belongs to the pier. Keep its repeats and its release away
// from the street and from whichever button the pier menu focuses next.
function hush(){
  const gate=new AbortController(),off=()=>gate.abort();
  const eat=e=>{
    if(e.code!=='Space')return;
    if(e.type==='keydown'&&!e.repeat)return off();
    e.stopImmediatePropagation();e.preventDefault();
    if(e.type==='keyup')off();
  };
  for(const type of ['keydown','keyup'])window.addEventListener(type,eat,{capture:true,signal:gate.signal});
  window.addEventListener('blur',off,{signal:gate.signal});
}

export function fishingPier(practice,climate,seed,bag=creel(practice)){
  return function fish(close){
    const box=document.createElement('dialog'),hud=$('#hud'),prev=hud.hidden;
    hud.hidden=true;box.id='casting';box.setAttribute('aria-label',L('釣台','Fishing pier'));
    // The shared dialog rule lifts every dialog 8% off the bottom, this
    // full-view one included. Keep that layout, the float stays clear of the
    // panel on short windows. Only let the rod's grip run on past the lifted
    // edge, and drop the focus ring that used to draw a line across the lake.
    box.style.cssText='outline:0;overflow:visible';
    const tagStyle='position:absolute;transform:translate(-50%,-100%);font-style:normal;white-space:nowrap;pointer-events:none;padding:3px 11px;background:#0c2336ee;color:#fff';
    box.innerHTML=`<svg viewBox="0 0 960 540" aria-hidden="true" preserveAspectRatio="none" style="overflow:visible">
      <path data-p="rod" stroke="#392730" stroke-width="8"/><path data-p="gold" stroke="#e0ab62" stroke-width="4"/>
      <path data-p="shade" stroke="#0b1b29" opacity=".5"/><path data-p="line" stroke="#fff4ca"/><path data-p="mark" stroke="#fff4ca" stroke-width="2.4"/>
      <ellipse data-p="aim" cx="475" rx="21" ry="5.5" stroke="#ddffff" stroke-width="1.6" stroke-dasharray="5 4"/>
      <g data-p="bob"><ellipse data-p="wake" rx="42" ry="10.5" stroke="#ddffff" stroke-width="1.6"/><ellipse data-p="ring" rx="24" ry="6" stroke="#ddffff" stroke-width="2"/>
      <g data-p="float"><ellipse cy="-6" rx="6" ry="10" fill="#ff7844" stroke="white" stroke-width="2"/><path d="M-5 -4H5" stroke="#193353" stroke-width="4"/></g></g></svg>
      <em hidden style="${tagStyle}"></em>
      <section style="max-width:calc(100vw - 24px);box-sizing:border-box"><small></small><small style="opacity:.78"></small><strong role="status"></strong><div><i></i></div><span></span><br>
      <button type="button"></button><button type="button">Esc　${L('收竿','Leave')}</button></section>`;
    const part=k=>box.querySelector(`[data-p=${k}]`);
    const [retry,quit]=box.querySelectorAll('button'),bar=box.querySelector('i'),tag=box.querySelector('em');
    const status=box.querySelector('span'),title=box.querySelector('strong'),[label,beyond]=box.querySelectorAll('small');
    const svg=box.querySelector('svg'),rod=part('rod'),gold=part('gold'),shade=part('shade'),line=part('line'),mark=part('mark');
    const aim=part('aim'),bob=part('bob'),wake=part('wake'),ring=part('ring'),float=part('float');
    const still=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const events=new AbortController();
    let game,climateAtCast,ticket,school,xp,last=0,raf,pressed='',settled=false,credit='',closed=false;
    let lastRow='',distance=0,ending='',owed=false,waiting=false,keyDown=false,stale=false,slip='',wave=0,swim=0;
    const set=(el,k,v)=>{if(el.getAttribute(k)!==v)el.setAttribute(k,v)};
    function preview(d,fixed=false){
      // The S24 reel changes line length after the strike. Keep the
      // eligibility list tied to the original cast, not to the fish's run.
      const {ids,row,far}=castRow(school,d,fixed);
      if(lastRow===row)return;
      lastRow=row;label.textContent=row;beyond.textContent=far;
      box.dataset.school=ids;
    }
    function requestTicket(){
      // Issue when the lure hits the water, not on entering the dialog.
      // Keep this promise even if two input events arrive in one frame.
      return ticket??=bag.issue().catch(()=>null);
    }
    function discard(){
      ticket?.then(id=>id&&bag.cancel(id)).catch(()=>{ /* No reward on cancel. */ });
      ticket=null;
    }
    function begin(){
      climateAtCast=climate();
      ticket=null;pressed='';distance=0;ending='';slip='';stale=false;
      xp='…';school=lakeFish(climateAtCast);
      bag.balance().then(v=>{xp=v}).catch(()=>{xp='—'});
      game=cast(climateAtCast,seed??(Math.random()*0xffffffff>>>0));settled=false;credit='';
      // S24 reports each early strike and each missed bite. The caption
      // names the latest one and how many are left before the fish goes.
      game.on('spooked',()=>{slip='spooked'});game.on('miss',()=>{slip='missed'});
      preview(1);
      // On a short window the second row would push the panel over the float.
      beyond.style.display=innerHeight<480?'none':'block';
      retry.textContent=L('輔助上岸','Assist');
      box.dataset.credit='';
      box.focus();
    }
    function leave(force){
      if(closed)return;
      // A catch is being written. Stay until the player has seen whether it
      // was stored. A second request leaves at once. The write is atomic.
      if(owed&&force!==true&&!waiting){waiting=true;return}
      if(!settled)discard();
      closed=true;events.abort();cancelAnimationFrame(raf);game.abort();hud.hidden=prev;
      if(keyDown)hush();
      if(box.open)box.close();
      box.remove();close();
    }
    function finish(){
      settled=true;
      const r=game.result(),f=school.find(x=>x.id===r.species);
      const grade={poor:L('粗糙','Poor'),normal:L('普通','Normal'),good:L('良好','Good'),perfect:L('極品','Perfect')};
      retry.textContent=L('再下竿','Cast again');
      if(!f){
        // Nothing to settle. The next cast is available at once.
        discard();
        ending=counsel[r.reason]?r.reason:'escaped';
        title.textContent=L(...(titles[r.reason]||signs[ending]));
        status.textContent=credit=L(...counsel[ending]);box.dataset.credit='none';
        return;
      }
      const caught=L(f.name,f.en)+'　'+r.size+' cm　'+grade[r.quality];
      title.textContent=caught;
      // Chromium otherwise drops focus to BODY when the active button is disabled.
      const returnToRetry=document.activeElement===retry;
      if(returnToRetry)box.focus();
      retry.disabled=true;owed=true;
      // Shown with the title, not a frame later. The assist button calls this outside the frame loop.
      status.textContent=credit=L('結算未完成，稍候…','Not settled yet · one moment…');box.dataset.credit='pending';
      let stub;
      requestTicket().then(id=>{
        if(!id)throw Error('No cast ticket');
        return bag.land(stub=id,r);
      }).then(ok=>{
        if(!ok){
          title.textContent=L('未入簍　','Not stored　')+caught;
          credit=L('✕ 此竿已結算或失效，沒有再入簍','✕ This cast was already settled or expired · nothing added');
          box.dataset.credit='void';
          return false;
        }
        // The catch is in. The total is read afterwards. A total that cannot
        // be read is not a failed catch, and nobody waits for it to leave.
        const stored='✓ '+(r.status==='skipped'?L('輔助完成，已入簍','Assisted catch stored'):L('收進魚簍','In the creel'));
        credit=stored;box.dataset.credit=r.status==='skipped'?'assist':'landed';
        bag.balance().catch(()=>'—').then(v=>{if(credit===stored){xp=v;credit=stored+L('　熟練度 ','　XP ')+v}});
        return true;
      },()=>{
        // The write did not happen. Hand the ticket back, as leaving would.
        if(stub)bag.cancel(stub).catch(()=>{ /* The ledger bounds open tickets itself. */ });
        title.textContent=L('未入簍　','Not stored　')+caught;
        credit=L('✕ 魚簍無法儲存，這條魚沒有入簍','✕ Creel unavailable · this fish was not stored');
        box.dataset.credit='failed';
        return false;
      }).then(ok=>{
        owed=false;retry.disabled=false;
        if(waiting&&ok)leave(true);
        else if(returnToRetry&&!closed&&box.open&&document.activeElement===box)retry.focus();
        waiting=false;
      });
    }
    function draw(s,cue,dt){
      wave+=dt*38;swim+=dt*({rest:1.5,swim:4,dart:10,run:7}[s.mode]||0);
      const lost=game.done&&ending;
      svg.style.opacity=game.done&&!ending?0:1;
      const p=pose(lost?{...s,bobber:0,power:0}:s,cue,still?0:wave,Math.sin(swim));
      let [x,y]=p.tip,at=p.float,look=cue,sign=signs[cue==='dart'&&!s.holding?'run':cue],spot=[at[0],p.water-34];
      if(lost){
        look=ending==='slack'?'loose':'rest';sign=signs[ending];
        if(ending==='snap'){[x,y]=[657,134];spot=[x-58,y+86]}
      }else if(cue==='tight')spot=[(x+p.end[0])/2,(y+p.end[1])/2-16];
      else if(cue==='loose')spot=[x+(p.end[0]-x)*.62,y+(p.end[1]-y)*.62-26];
      for(const a of [rod,gold])set(a,'d',`M940 636L905 559Q${p.knee[0]} ${n(p.knee[1])} ${n(x)} ${n(y)}`);
      let wire=strand(look,[x,y],p.end,p.bend,still?0:wave);
      if(ending==='snap'&&lost){
        // The two ends no longer meet. One curls under the tip, the other
        // lies on the water by the float.
        wire={d:`M${x} ${y}q-12 24 1 43q9 13 -6 23`,width:1.4,dash:'',
          mark:`M${n(p.end[0])} ${n(p.end[1])}q14 -16 30 -3t26 9`};
      }
      for(const a of [shade,line]){set(a,'d',wire.d);set(a,'stroke-dasharray',wire.dash)}
      set(line,'stroke-width',''+wire.width);set(shade,'stroke-width',''+(wire.width+2.2));
      set(mark,'d',wire.mark);set(mark,'stroke-width',ending==='snap'&&lost?'1.4':'2.4');
      set(bob,'transform',`translate(${n(at[0])} ${n(at[1])})`);
      set(float,'transform',`translate(0 ${n(p.sink)})`);
      // Above the water the float is solid. Pulled under, it is a pale shape
      // inside a wide double ring.
      const under=p.sink>12;
      set(float,'opacity',under?'.4':'1');
      set(ring,'visibility',p.afloat?'visible':'hidden');
      set(ring,'rx',cue==='nibble'&&!lost?''+n(17+3*Math.sin(wave*.5)):'24');
      set(wake,'visibility',!lost&&(cue==='bite'||cue==='dart'||cue==='tight')||ending==='spooked'&&lost?'visible':'hidden');
      set(aim,'visibility',s.phase==='cast'||s.phase==='ready'?'visible':'hidden');
      set(aim,'cy',''+n(297-Math.max(1,s.aimDistance||0)*2));
      const text=sign?L(...sign):'';
      tag.hidden=!text;
      if(text){
        if(tag.textContent!==text)tag.textContent=text;
        const loud=cue==='bite'&&!lost;
        tag.style.left=n(spot[0]/9.6)+'%';tag.style.top=n(spot[1]/5.4)+'%';
        tag.style.font=(loud?'700 19px':cue==='nibble'&&!lost?'400 14px':'700 15px')+' system-ui';
        tag.style.background=loud?'#fff8dc':'#0c2336ee';tag.style.color=loud?'#0c2336':'#fff';
        tag.style.border=look==='loose'?'2px dashed #fff':cue==='nibble'&&!lost?'1px dotted #fff':(cue==='tight'&&!lost?'3px':'2px')+' solid #fff';
      }
      box.dataset.cue=lost?'lost':cue;box.dataset.dip=p.dip;box.dataset.sign=text;
    }
    function step(now){
      if(closed)return;
      const dt=last&&document.hasFocus()&&!document.hidden?Math.min(.1,(now-last)/1000):0;
      last=now;
      const s=game.step(dt),cue=reading(s),pull=s.phase==='fight',reel=cue==='tight';
      if(!distance&&s.distance>0){
        distance=s.distance;
        preview(distance,true);requestTicket();
      }
      if(s.phase==='cast')preview(Math.max(1,s.aimDistance));
      if(game.done&&!settled)finish();
      if(!game.done){
        const left=count=>'（'+count+'/3）';
        title.textContent=({ready:L('按住空白鍵蓄力，放開拋竿','Hold Space, release to cast'),cast:L('放開拋竿','Release to cast'),
          wait:slip==='spooked'?L('提早了'+left(s.spooks)+'，等浮標整顆沉下','Too soon ('+s.spooks+'/3) · wait for a deep dip'):
            slip==='missed'?L('慢了'+left(s.misses)+'，浮標一沉就按','Too late ('+s.misses+'/3) · press as it sinks'):
            L('輕顫是試咬，等浮標沉下','Ignore nibbles · wait for a deep dip'),
          bite:L('揚竿！按空白鍵','Strike! Press Space'),
          fight:stale?L('已暫停。放開後再按住收線','Paused · let go, then hold again to reel'):
            reel||s.mode==='dart'?L('放手，讓牠游','Release now'):
            cue==='loose'?L('線垂了，按住空白鍵收線','Line is slack · hold Space to reel'):L('按住空白鍵收線','Hold Space to reel')})[s.phase];
      }
      const meter=pull?s.tension:s.power;
      bar.style.width=game.done?0:Math.min(100,meter*100)+'%';bar.style.background=reel?'#ff8564':'#66ecd9';
      retry.style.opacity=retry.disabled?.45:1;
      // The row above keeps this cast's distance. During the fight the
      // number here is the line still out, next to the unchanged tension.
      status.textContent=game.done?(waiting?L('結算未完成，存好後自動收竿。再按一次 Esc 直接離開','Not settled yet · leaving once stored. Press Esc again to leave now'):credit):
        ((s.phase==='ready'?L('近拋 1 m 起','Near cast · 1 m min'):
        (pull?L('線長 ','Line '):'')+(s.phase==='cast'?Math.max(1,s.aimDistance):s.distance).toFixed(1)+' m')+'　'+(pull?L('張力 ','Tension ')+Math.round(s.tension*100)+'%':L('熟練度 ','XP ')+xp));
      draw(s,cue,dt);
      box.dataset.phase=s.phase;box.dataset.result=game.result().reason||game.result().status;box.dataset.mode=s.mode||'';
      box.dataset.bob=s.bobber;box.dataset.tension=s.tension;box.dataset.distance=s.distance;
      box.dataset.cast=distance;box.dataset.held=pressed;
      raf=requestAnimationFrame(step);
    }
    function pause(){
      last=0;
      if(pressed){
        if(game.phase==='cast')begin();
        else{game.release();stale=game.phase==='fight'}
      }
      pressed='';
    }
    try{
      document.body.append(box);box.showModal();
      window.addEventListener('blur',pause,{signal:events.signal});
      document.addEventListener('visibilitychange',pause,{signal:events.signal});
      retry.onclick=()=>{
        if(owed)return;
        if(settled){begin();return}
        if(!game.done){
          game.autoComplete();pressed='';
          preview(distance||game.state.distance,true);
          finish();
        }
      };
      quit.onclick=()=>leave();box.oncancel=e=>{e.preventDefault();leave()};
      // Chromium closes a dialog on a second Esc without asking. Never leave
      // the world waiting for a pier that is no longer on screen.
      box.onclose=()=>leave(true);
      box.onkeydown=box.onkeyup=e=>{
        e.stopPropagation();
        // Focus stays inside the native modal, as in the group photo. Space
        // only reaches this handler while the focus is in the pier.
        if(e.key==='Tab'){
          if(e.type!=='keydown')return;
          const buttons=[retry,quit].filter(b=>!b.disabled),pos=buttons.indexOf(document.activeElement);
          if(pos<0||pos===(e.shiftKey?0:buttons.length-1)){
            e.preventDefault();
            buttons[e.shiftKey?buttons.length-1:0].focus();
          }
          return;
        }
        if(e.code!=='Space')return;
        e.preventDefault();
        const down=e.type==='keydown';
        keyDown=down;
        if(e.repeat)return;
        stale=false;
        if(down){pressed='Space';game.press()}
        else if(pressed==='Space'){game.release();pressed=''}
      };
      box.onpointerdown=e=>{if(e.button===0&&!e.target.closest('section')){box.setPointerCapture(e.pointerId);stale=false;pressed='mouse';game.press()}};
      box.onpointerup=box.onpointercancel=()=>{if(pressed==='mouse'){game.release();pressed=''}};
      begin();raf=requestAnimationFrame(step);
    }catch(e){
      // The street must get its controls back even if the pier cannot open.
      closed=true;events.abort();hud.hidden=prev;box.remove();close();
      throw e;
    }
  };
}
