// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
export const $=s=>document.querySelector(s);
let english=new URLSearchParams(location.search).get('lang')==='en';
export const L=(a,b)=>english?b:a;
const paths={
  crest:'M12 1 14 5 13 15 19 13 18 16 14 17 13 20 11 20 10 17 6 16 5 13 11 15 10 5Z M3 6 7 11 4 10 2 8 M21 6 17 11 20 10 22 8 M12 22v1',
  globe:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2Q3 12 12 22Q21 12 12 2',
  menu:'M3 5h18M3 12h18M3 19h18',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6M16 15l6-6',
  heal:'M9 2h6v3H9zM10 5v3L5 14q-3 7 4 8h6q7-1 4-8l-5-6V5M7 12h10M12 14v5M9.5 16.5h5',
  switch:'M2 9h16l-5-5M22 15H6l5 5M4 6l3-3M20 18l-3 3',
  guard:'M12 2 3 6v6q1 6 9 10 8-4 9-10V6ZM12 6v12M7 9h10',
  dodge:'M2 12h8L8 6 22 12 8 18l2-3M1 8h4M2 16h3',
  attack:'M8 14 17 4l5-2-2 5-10 9M4 11l9 9M8 16l-5 5-1-1 5-5M14 10l5-5',
  close:'M4 4l16 16M4 20 20 4',target:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v6M1 12h6M17 12h6M12 17v6'
};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const label=(el,name)=>{el.title=name;el.setAttribute('aria-label',name)};
const write=(s,t)=>{const el=$(s);if(el.textContent!==t)el.textContent=t};
export function createHud(journal,audio,reset,onLanguageChange=()=>{}){
  const team=document.createElement('div'),party=document.createElement('span'),focus=document.createElement('span');
  team.append(party,' ',focus);
  team.id='formation';team.hidden=true;$('#hud').append(team);
  const dialog=$('#dialog'),world=$('#world'),answers=$('#answers'),toast=$('#toast');
  let locked=false,msgTime=0,muted=false;
  document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
  function languages(){
    document.documentElement.lang=L('zh-Hant','en');
    document.title=L('第 054 層 ｜ 月桂城的候鯨夜','Floor 054 | The Starfin Ball');
    label(world,document.title);label($('#menu'),L('選單  Esc','Menu  Esc'));
    label($('#sound'),muted?L('開啟聲音','Enable audio'):L('靜音','Mute'));
    label($('#lang'),L('English','繁體中文'));label($('#recenter'),L('朝北','Face north'));
    label($('#close'),L('返回','Back'));
    const names=[L('藥水','Potion'),L('換手','Switch'),L('格擋','Guard'),L('閃避','Dodge'),L('斬擊 · 長按重斬','Slash · Hold for heavy strike')];
    document.querySelectorAll('[data-act]').forEach((b,i)=>label(b,names[i]));

    write('#handle',journal.name); write('#level','Lv. 73');
    write('#floor','FLOOR   054'+(journal.trial?L('  一命挑戰','  ONE LIFE'):journal.practice?L('  練習','  PRACTICE'):''));
  }
  languages();
  $('#sound').onclick=()=>{muted=!audio.toggle();$('#sound').innerHTML=icon(muted?'mute':'sound');languages();world.focus()};
  $('#lang').onclick=()=>{english=!english;languages();world.focus();onLanguageChange()};
  const marks=Array.from({length:48},(_,i)=>{
    const el=document.createElement('span');
    el.textContent=i%6?'':['N','NE','E','SE','S','SW','W','NW'][i/6];
    $('#scale').append(el);return el;
  });
  const coords=new T.Vector3(),tags=new Map(),numbers=[];
  function project(el,p,camera,y,clip=false,priority=null,precise=false){
    coords.set(p.x,y,p.z).project(camera);
    const behind=coords.z>1;
    // A distant recruitment diamond must stay over the NPC. Near the
    // edge the compass alone gives the direction, without a false anchor.
    if(precise&&(Math.abs(coords.x)>.77||Math.abs(coords.y)>.5)){el.hidden=true;return}
    const visible=clip||(!behind&&coords.z>-1&&Math.abs(coords.x)<1&&Math.abs(coords.y)<1.05);
    el.hidden=!visible;if(!visible)return;
    const x=behind?(coords.x>0?-.76:.76):T.MathUtils.clamp(coords.x,-.77,.77);
    const h=behind?0:precise?coords.y:T.MathUtils.clamp(coords.y,-.52,innerWidth<610?.3:.57);
    const px=(1+x)*innerWidth*.5;
    let py=(1-h)*innerHeight*.5;
    if(p.id==='shuo'&&p.distance<5)py+=12;
    // On a short landscape display, a peripheral name can otherwise
    // appear inside the two-line quest hint. Keep tracked targets visible.
    if(!clip&&!precise&&!priority&&innerHeight<=480&&px>innerWidth-216&&py<172){
      el.hidden=true;return;
    }
    // Offset the optional marker when its label would cover the main destination.
    // Work in projected coordinates so moving the camera never forces a DOM layout.
    if(priority&&Math.abs(priority.x-px)<142&&Math.abs(priority.y-py)<68)py=priority.y+60;
    // Keep the roller's HP above the lure / counter tip. Reserve its
    // two-line band in screen space without measuring the DOM each frame.
    if(p.id==='roller'&&!toast.hidden){
      const top=innerHeight*(innerWidth<=490?.24:innerHeight<=480?.23:innerWidth<=610?.31:.25);
      if(py<top+92)py=Math.min(py,top-8);
    }
    el.style.transform='translate('+px+'px,'+py+'px) translate(-50%,-100%)';
    if(clip)return {x:px,y:py};
  }
  // A permanent choice gets a fresh, non-actionable focus target. Reserve the
  // previous row (including wrapped buttons) so a second tap lands on a note.
  const decision=document.createElement('small');
  decision.tabIndex=-1;decision.autofocus=true;
  decision.setAttribute('aria-describedby','text');
  function clearDecision(){
    if(!decision.isConnected)return;
    decision.remove();dialog.style.minWidth='';$('#eyebrow').style.paddingInlineEnd='';
  }
  function close(){
    if(dialog.open)dialog.close();
    clearDecision();locked=false;world.focus({preventScroll:true});
  }
  function say(title,text,choices=[],kicker='054   /   '+L('交談','DIALOGUE'),must=false,{propose=false,confirm=null}={}){
    clearDecision();
    $('#atlas')?.remove();
    reset();locked=must;$('#plan').hidden=true;dialog.scrollTop=0;
    write('#speaker',title);write('#text',text);write('#eyebrow',kicker);$('#close').hidden=must;
    answers.replaceChildren();
    for(const [key,fn] of choices.length?choices:[[L('繼續','Continue')]]){
      const el=document.createElement('button');el.textContent=key;
      el.onclick=e=>{
        if((propose||confirm)&&(!dialog.open||!el.isConnected))return;
        // Native keyboard activation (Enter/Space) may use a different key, F,
        // for the next step. F/E below call .click(), so cannot arm themselves.
        const input=propose&&{height:answers.getBoundingClientRect().height,shortcut:e.isTrusted&&e.detail===0};
        audio.play('ui');close();
        if(propose)fn(input);else fn?.();
      };
      answers.append(el);
    }
    if(confirm){
      dialog.style.minWidth='min(320px,92vw)';$('#eyebrow').style.paddingInlineEnd='32px';
      decision.style.cssText='display:grid;place-items:center;text-align:center;padding-top:8px;color:#ffebbf;min-height:'+(confirm.height+12)+'px';
      decision.textContent=confirm.shortcut?L('F 確定交票　·　Esc 取消','F to confirm · Esc to cancel'):
        L('點選上方按鈕，或用方向鍵選擇後按 Enter。','Tap a button above, or use the arrow keys and Enter.');
      if(confirm.shortcut)answers.firstChild.setAttribute('aria-keyshortcuts','F');
      answers.after(decision);
    }
    if(!dialog.open)dialog.showModal();
    (confirm?decision:answers.firstChild).focus({preventScroll:true});
  }
  // Keep the diagram inside the normal focus-trapped, keyboard and touch dialog.
  function plan(state,title,text,choices){
    say(title,text,choices,L('退後一步　／　北門試劍','ONE STEP BACK   /   NORTH GATE'));
    const board=$('#plan'),safe=state==='safe',hit=state==='danger';
    board.dataset.step=state;
    write('.sweep b',L('北　阿斯特 ↓','N   Aster ↓'));
    write('.sweep i',hit?L('✕ 前衛','✕ Front'):'');
    write('#rail b',safe?L('劍路已空','Clear lane'):hit?L('收劍','Cancelled'):L('盾沿擋劍','Blocked'));
    write('#rail i',safe||hit?'':L('● 前衛','● Front'));
    write('#pegs b',L('南　小雨 ⚔','S   Rain ⚔'));
    write('#pegs i',safe?L('● 前衛','● Front'):'');
    board.hidden=false;
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!locked)close()});
  dialog.addEventListener('keydown',e=>{
    if(e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey||e.target.isContentEditable||e.target.matches('input,textarea,select'))return;
    if(e.repeat&&e.key==='Enter'){e.preventDefault();return}
    if(e.code==='KeyM'&&$('#atlas')){e.preventDefault();if(!e.repeat)close();return}
    const buttons=[...answers.children],i=buttons.indexOf(document.activeElement);
    if(decision.isConnected&&i<0&&document.activeElement!==$('#close')){
      if(['KeyF','KeyE','Space','Enter','NumpadEnter'].includes(e.code)){
        e.preventDefault();
        if(e.code==='KeyF'&&!e.repeat&&document.activeElement===decision&&buttons[0].getAttribute('aria-keyshortcuts')==='F')buttons[0].click();
        return;
      }
      if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.code)){
        e.preventDefault();buttons[/Up|Left/.test(e.code)?0:1].focus();return;
      }
    }
    if(e.code==='Tab'){
      const tabStops=[...dialog.querySelectorAll('button:not(:disabled):not([hidden])')];
      const j=tabStops.indexOf(document.activeElement);
      e.preventDefault();
      tabStops[(j+(e.shiftKey?-1:1)+tabStops.length)%tabStops.length]?.focus();
      return;
    }
    if(['KeyF','KeyE'].includes(e.code)){
      e.preventDefault();
      if(!e.repeat)(document.activeElement===$('#close')?$('#close'):buttons[Math.max(0,i)]).click();
    }
    if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.code)){
      e.preventDefault();buttons[(i+(/Up|Left/.test(e.code)?-1:1)+buttons.length)%buttons.length].focus();
    }
  });
  $('#close').onclick=close;
  function note(text,t=2.45){toast.textContent=text;toast.hidden=false;msgTime=t}
  function number(p,text,color='#fff5bc'){
    const el=document.createElement('div');el.className='number';el.textContent=text;el.style.color=color;
    $('#floats').append(el);numbers.push({el,x:p.x,z:p.z,age:0});
  }
  function update(g,camera,dt,points,quest,current,enemy,area){
    const {p,hp,stats,energy,yaw}=g;
    const combat=!!enemy;
    const r=enemy?.raid;
    team.hidden=!r;
    if(r){
      const counts=L('在場 ','Party ')+r.alive+' / '+r.size+'　'+L('搭檔 ','Ally ')+r.partnerHp+'%';
      const target=(r.rescue?L('接應中','Cover'):r.locked?L('已鎖定','Locked'):L('注視','Focus'))+'　'+r.target;
      if(party.textContent!==counts)party.textContent=counts;
      if(focus.textContent!==target)focus.textContent=target;
    }
    $('#boss').hidden=!combat;$('#quest').hidden=combat;
    $('#place').hidden=combat&&innerWidth<=610;
    if(combat){
      const state=enemy.armored?'armored':enemy.move==='stun'?'stun':'open';
      if($('#boss').dataset.state!==state)$('#boss').dataset.state=state;
      write('#boss em',enemy.armored?L('護甲','ARMOR'):enemy.move==='stun'?L('破甲 ×2','BREAK ×2'):L('露隙','OPEN'));
      write('#boss strong',L('王街槍騎・阿斯特','Aster, Laurel Knight')+'　'+['Ⅰ','Ⅱ','Ⅲ'][enemy.phase-1]);
      $('#boss i').style.transform='scaleX('+enemy.ratio+')';write('#boss span',enemy.cue+(g.stance?.shaky?L('　│　架勢不穩：先放開格擋，落點前再舉','   |   Unsteady: release guard, raise it just before impact'):''));
    }
    $('.hp').dataset.band=hp<stats.hp_max*.2?'red':hp<stats.hp_max*.5?'amber':'green';
    $('.hp i').style.transform='scaleX('+hp/stats.hp_max+')';$('.sp i').style.transform='scaleX('+energy.sp/stats.sp_max+')';
    write('#vitals',Math.round(hp).toLocaleString('en')+'  /  '+stats.hp_max.toLocaleString('en'));
    write('#potions',String(journal.world.potions??4));write('#cool',g.cool>0?String(Math.ceil(g.cool)):'');
    $('#red').style.opacity=String(Math.max(g.hit*.6,hp<stats.hp_max*.2?.4:0));
    write('#place b',area[0]);write('#place small',area[1]);
    write('#questTitle',L('退後一步','One Step Back'));
    $('#sideGoal').hidden=!quest.side;
    if(quest.side)write('#sideGoal',L('支線 · ','Side · ')+quest.side.text);
    $('#use').hidden=!current;
    $('#use').classList.toggle('hemo',current?.id==='hemo');
    // At the junction the arch is outside a north-facing camera. Use the
    // existing hints strip, never draw a second label across a passing face.
    const stairs=points.find(pt=>pt.id==='shore');
    const turn=stairs&&p.x<4.45&&p.x>-2.6&&Math.abs(p.z-stairs.z)<1.83;
    const side=turn?Math.cos(yaw)*(stairs.x-p.x)-Math.sin(yaw)*(stairs.z-p.z):0;
    // Hemo's conversation overlaps the turn. Keep the direction visible
    // alongside her interaction, but retire it at the actual stairs.
    const guide=!!turn&&current?.id!=='shore'&&Math.abs(side)>1.5;
    $('#hint').hidden=combat||(!guide&&!!current);
    $('#hint').classList.toggle('lake-turn',guide);
    const steps=L('宮苑石階 · 星降湖','Garden Steps · Starfall Lake');
    write('#hint',guide?(side>0?steps+'  →':'←  '+steps):
      L('WASD 移動　·　拖曳轉向　·　F 互動　·　M 地圖','WASD Move   ·   Drag to look   ·   F Interact   ·   M Map'));
    if(current)write('#use span',current.prompt);
    if((msgTime-=dt)<=0||dialog.open)toast.hidden=true;
    $('#markers').hidden=dialog.open;
    const angle=(r)=>Math.atan2(Math.sin(r),Math.cos(r));
    if(innerWidth>920)marks.forEach((el,i)=>{
      const offset=angle(i*Math.PI/24+yaw);el.hidden=Math.abs(offset)>1.3;
      if(!el.hidden)el.style.left=(50+offset*44)+'%';
    });
    const target=points.find(v=>v.id===quest.id);
    const quiet=target&&target.distance>7&&(g.zone==='outside'||g.zone==='lake');
    // Beyond speaking distance keep the central sky clear. Near a party
    // member, switch back to their named marker at its existing anchor.
    const street=g.zone==='outside'&&p.z>=-21;
    const distance=quiet?'  ·  '+Math.ceil(target.distance)+' m':'';
    const inHeader=street&&!quest.done&&innerHeight>480;
    $('#quest').classList.toggle('street',street);
    write('#questKicker',quest.done?'QUEST COMPLETE':'MAIN QUEST'+(inHeader?distance:''));
    write('#goal',quest.text+(inHeader?'':distance));
    $('#pin').hidden=!target;
    if(target)$('#pin').style.left=(50+T.MathUtils.clamp(angle(Math.atan2(target.x-p.x,p.z-target.z)+yaw)*44,-42,42))+'%';
    const seen=new Set();
    let priority;
    // Pin the active quest first, independently of the order of interaction targets.
    for(const pt of target&&quest.side?[target,...points.filter(v=>v!==target)]:points){
      const main=pt===target,side=pt.id===quest.side?.id;
      if(main&&current?.id===pt.id&&(!toast.hidden||pt.id==='answer'||pt.id==='rain'))continue;
      if(pt.id==='shore'&&!main&&!side)continue;
      if(!main&&!side&&(!pt.tag||pt.distance>(pt.rangeTag||5.7)))continue;
      const beacon=main&&street&&quiet&&pt.id==='rain';
      if(main&&!beacon&&(quiet||pt.id==='street'))continue;
      let el=tags.get(pt.id);
      if(!el){
        el=document.createElement('div');el.append(document.createElement('em'),document.createElement('span'));
        tags.set(pt.id,el);$('#markers').append(el);
      }
      if(beacon){
        el.className='tag beacon';
        el.firstChild.hidden=true;el.lastChild.hidden=false;
        el.lastChild.textContent=L('北門 · 小雨','Gate · Rain');
        project(el,pt,camera,pt.y??2.16,false,null,true);
        seen.add(pt.id);
        continue;
      }
      el.lastChild.hidden=false;
      el.className='tag '+(main?(pt.id==='answer'?'main approach':'main'):side?'side':pt.style||'');
      const far=main&&pt.id!=='answer'&&pt.distance>7;
      if(far)el.classList.add('far');
      el.firstChild.hidden=far||current?.id===pt.id||(!main&&!side&&pt.style!=='side');
      el.firstChild.textContent=main?'!':'?';
      el.lastChild.textContent=(far?'':(pt.tag||pt.prompt))+(main||side?'   '+Math.ceil(pt.distance)+' m':'');
      const anchor=project(el,pt,camera,pt.y??2.16,main,side?priority:null);
      if(main)priority=anchor;
      seen.add(pt.id);
    }
    for(const [id,el] of tags)if(!seen.has(id)){el.remove();tags.delete(id)}
    for(let i=numbers.length-1;i>=0;i--){
      const n=numbers[i];n.age+=dt;
      if(n.age>.94){n.el.remove();numbers.splice(i,1);continue}
      project(n.el,n,camera,1.5+n.age*1.7);n.el.style.opacity=Math.min(1,(1-n.age)*2);
    }
  }
  return {say,plan,close,note,number,update,
    restore(lang,quiet){
      english=lang==='en';
      if(quiet!==muted)muted=!audio.toggle();
      $('#sound').innerHTML=icon(muted?'mute':'sound');
      languages();world.focus({preventScroll:true});
    },
    get open(){return dialog.open}};
}
