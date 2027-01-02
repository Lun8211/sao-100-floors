// MIT · ai_assisted: true · human_reviewed: false
import {createActionBridge} from '../../shared/aincrad-hud/action-bridge.js';

export function controls(canvas,audio,action,blocked,onSuspend=()=>{}){
  let inactive=false;
  const held=new Set(),buttons=new Map(),stick=document.querySelector('#stick');
  const abort=new AbortController();
  const on=(el,id,fn)=>el.addEventListener(id,fn,{signal:abort.signal});
  const bridge=createActionBridge({
    dispatch(e){
      // A release can coincide with a checkpoint write. Always release a held action.
      const direction=e.id.startsWith('move.')&&e.id!=='move.sprint';
      if(blocked(direction?'direction':null)&&e.phase!=='stop')return 'rejected';
      if(e.id==='camera.look')action('look',e);
      else if(e.id==='move.sprint'){
        if(e.phase==='tap') action('dodge');
        else if(e.phase==='hold')held.add('sprint');else held.delete('sprint');
      }else if(e.id.startsWith('move.')){
        const k=e.id.slice(5);
        if(e.phase==='start')held.add(k);else held.delete(k);
      }else action(e.id,e);
      return 'accepted';
    },
    reset(){
      held.clear();buttons.clear();stick.firstChild.style.transform='';
      document.querySelectorAll('.pressed').forEach(b=>b.classList.remove('pressed'));
    }
  },{scheme:'a'});
  const send=bridge.send, fire=id=>send({type:'fire',id});
  const reset=()=>send({type:'reset',reason:'focus'});
  const bindings={KeyV:'portrait',KeyB:'pastime',KeyG:'greet',KeyM:'map',KeyP:'photo',KeyE:'use',KeyF:'use',KeyH:'heal',KeyQ:'switch',KeyR:'north',Escape:'menu',
    KeyJ:'attack',KeyL:'heavy',KeyK:'guard',Space:'dodge',ArrowLeft:'turnL',ArrowRight:'turnR',KeyC:'lock',Tab:'lock'};
  const isHeld=k=>['attack','heavy','guard','turnL','turnR'].includes(k);
  const refocus=()=>canvas.focus({preventScroll:true});
  function key(e){
    const down=e.type==='keydown',code=e.code,direction=['KeyW','KeyA','KeyS','KeyD'].includes(code);
    if(down&&(e.target!==canvas||e.defaultPrevented||e.isComposing||e.keyCode===229||e.composedPath().some(el=>el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))||e.ctrlKey||e.altKey||e.metaKey||document.activeElement!==canvas||blocked(direction?'direction':null)))return;
    if(direction||code==='ShiftLeft'||code==='ShiftRight'){
      send({type:e.type,code:code==='ShiftRight'?'ShiftLeft':code,repeat:e.repeat,time:e.timeStamp});
    }else if(bindings[code]){
      const id=bindings[code];
      if(!down) held.delete(id);
      else if(!e.repeat){if(isHeld(id))held.add(id);fire(id)}
    }else return;
    if(down)e.preventDefault();
  }
  on(window,'keydown',key);on(window,'keyup',key);
  on(window,'keydown',audio.unlock);on(window,'pointerdown',audio.unlock);
  function suspend(){
    reset();onSuspend();
  }
  on(window,'blur',()=>{inactive=true;suspend();audio.pause(true)});
  on(window,'focus',()=>{inactive=false;audio.pause(false)});
  on(canvas,'blur',reset);
  on(document,'visibilitychange',()=>{if(document.hidden)suspend();else reset();audio.pause(document.hidden||inactive)});
  on(window,'pagehide',suspend);
  on(canvas,'contextmenu',e=>e.preventDefault());
  function pointer(e){
    if(blocked()||e.pointerType==='mouse'&&![0,2].includes(e.button))return;
    const el=e.currentTarget;refocus();e.preventDefault();
    const id=el===canvas?(e.button===2?'guard':'look'):el===stick?'stick':el.dataset.act;
    const b={id,start:e.timeStamp,x:e.clientX,y:e.clientY,el,drag:false,touch:e.pointerType!=='mouse'};
    buttons.set(e.pointerId,b);el.setPointerCapture(e.pointerId);
    if(id==='look')send({type:'touchstart',pointerId:e.pointerId,role:'look',x:b.x,y:b.y});
    else if(id==='stick'){
      const r=stick.getBoundingClientRect();b.x=r.left+r.width/2;b.y=r.top+r.height/2;
      send({type:'touchstart',pointerId:e.pointerId,role:'stick',x:0,y:0});move(e);
    } else {
      el.classList.add('pressed');if(b.touch&&id==='attack')held.add('touchHeavy');if(isHeld(id))held.add(id);fire(id);
    }
  }
  function move(e){
    const b=buttons.get(e.pointerId);if(!b)return;
    const x=e.clientX-b.x,y=e.clientY-b.y,d=Math.hypot(x,y);
    if(b.id==='stick'){
      const u=x/Math.max(42,d),v=y/Math.max(42,d);
      stick.firstChild.style.transform='translate('+u*34+'px,'+v*34+'px)';
      send({type:'touchmove',pointerId:e.pointerId,x:u,y:v});
      if(d>51)held.add('run');else held.delete('run');
    } else if(b.id==='look'){
      if(d>4)b.drag=true;
      if(b.drag)send({type:'touchmove',pointerId:e.pointerId,x:e.clientX,y:e.clientY});
    }
  }
  function release(e){
    const b=buttons.get(e.pointerId);if(!b)return;
    const cancel=e.type!=='pointerup';
    buttons.delete(e.pointerId);b.el.classList.remove('pressed');held.delete(b.id);if(b.id==='attack')held.delete('touchHeavy');
    if(b.id==='stick'){stick.firstChild.style.transform='';held.delete('run')}
    send({type:cancel?'touchcancel':'touchend',pointerId:e.pointerId});
    if(!cancel&&b.id==='look'&&!b.drag&&!b.touch&&!blocked())fire(e.timeStamp-b.start>=480?'charged':'attack');
  }
  for(const el of [canvas,stick,...document.querySelectorAll('[data-act]')]){
    on(el,'pointerdown',pointer);on(el,'pointermove',move);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])on(el,type,release);
    if(el.dataset.act)on(el,'click',e=>{if(!e.detail){refocus();fire(el.dataset.act)}});
  }
  for(const [id,k] of [['use','use'],['menu','menu'],['recenter','north']]){
    on(document.getElementById(id),'click',()=>{refocus();fire(k)});
  }
  return {get inactive(){return inactive},has:k=>held.has(k),reset,tick:()=>send({type:'tick'}),dispose:()=>abort.abort()};
}
