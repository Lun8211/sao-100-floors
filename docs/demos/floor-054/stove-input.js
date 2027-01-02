// MIT · ai_assisted: true · human_reviewed: true
// Experiment, off unless ?onepress=1. One place decides what a press on the burner means,
// for hold and for one-press alike. It keeps nothing and never reaches the basket.

// work: the shared cooking model. Only the heat step reads the burner.
export function stoveInput(work){
  let tap=false,lit=false,began=null,presses=0,phase=work.phase;
  const set=on=>{lit=on;if(on)work.press();else work.release()};
  // The burner never stays on across a change of step.
  function sync(){
    if(phase===work.phase)return false;
    phase=work.phase;set(false);return true;
  }
  return {
    get tap(){return tap},get lit(){return lit},sync,
    // A pointer or key goes down on the burner. The step it began in owns the whole press.
    down(){
      sync();began=work.phase;
      if(began==='heat')set(tap?!lit:true);
      return ++presses;
    },
    // Hold cools on every release. One-press keeps its state unless the press was dragged off.
    up(kept=true){if(!tap||!kept)set(false)},
    // The activation a browser sends after a press, or alone from assistive input.
    click(){
      // An assistive click has no down(). The previous cut may have changed phase in this frame.
      sync();
      const from=began;began=null;
      if(from==='heat')return;   // already used when it went down, even if the step has changed since
      if(work.phase==='chop'){work.press();work.release()}
      else if(work.phase==='serve')work.choose({serve:true});
      else if(work.phase==='heat'&&tap)set(!lit);
    },
    // No activation followed that press. A late call must not forget a newer press.
    idle(press){if(press===presses)began=null},
    cancel(){began=null;set(false)},
    mode(next){began=null;set(false);tap=!!next}
  };
}

// Wires one burner button and adds the mode button beside it. Replaces the hold-only handlers.
export function stoveControls({work,fire,tap,L,remember}){
  const stove=stoveInput(work),page=fire.ownerDocument.documentElement;
  const mode=fire.ownerDocument.createElement('button');   // carries no job, so the dialog never trades on it
  mode.type='button';mode.className='quiet';
  fire.parentElement.append(mode);
  stove.mode(tap);
  let lang,key=null,pointer=null,clickTarget=null;
  const later=press=>setTimeout(()=>stove.idle(press));
  const state=on=>(on?'● ':'○ ')+L(on?'開':'關',on?'On':'Off');
  function show(){
    lang=page.lang;
    mode.textContent=L('單按模式','One-press mode')+'　'+state(stove.tap);
    mode.setAttribute('aria-label',L('單按模式','One-press mode'));
    mode.setAttribute('aria-pressed',stove.tap);
    if(stove.tap&&work.phase==='heat'){
      fire.setAttribute('aria-label',L('爐火','Burner'));
      fire.setAttribute('aria-pressed',stove.lit);
    }else{fire.removeAttribute('aria-label');fire.removeAttribute('aria-pressed')}
  }
  const keys=['Space','Enter','NumpadEnter'];
  // A late release must never turn a cancelled press into a fresh activation.
  function cancel(){
    pointer=key=clickTarget=null;
    stove.cancel();show();
  }
  const ownsPointer=e=>pointer&&(e?.pointerId==null||pointer.id===e.pointerId);
  fire.onpointerdown=e=>{
    if(e.button!==0||e.isPrimary===false||pointer||key)return;
    clickTarget=null;
    pointer={id:e.pointerId,phase:work.phase,press:stove.down()};
    if(work.phase==='heat')fire.setPointerCapture(e.pointerId);
    show();
  };
  fire.onpointerup=e=>{
    if(!ownsPointer(e))return;
    const r=fire.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return cancel();
    // Touch activation can arrive after idle(). Only non-heat steps need a click.
    if(pointer.phase!=='heat')clickTarget=pointer;
    stove.up();later(pointer.press);pointer=null;show();
  };
  // A normal release also loses the capture. Only a loss without a release is a cancel.
  fire.onlostpointercapture=fire.onpointercancel=e=>{if(ownsPointer(e))cancel()};
  // Chop and serve do not capture, so releasing outside will never reach this button.
  fire.onpointerleave=e=>{if(ownsPointer(e)&&pointer.phase!=='heat')cancel()};
  fire.onblur=cancel;
  fire.onkeydown=e=>{
    if(!keys.includes(e.code))return;
    if(e.repeat||pointer||key){e.preventDefault();return}
    clickTarget=null;
    key={code:e.code,press:stove.down()};show();
  };
  fire.onkeyup=e=>{
    if(!keys.includes(e.code))return;
    if(key?.code!==e.code){e.preventDefault();return}
    stove.up();later(key.press);key=null;show();
  };
  fire.onclick=e=>{
    if(e.detail>0||e.pointerType){
      const target=clickTarget;clickTarget=null;
      if(!target||target.phase!==work.phase||e.pointerId!=null&&e.pointerId!==target.id)return;
    }
    stove.click();show();
  };
  mode.onclick=e=>{
    if(e.detail>1)return;
    pointer=key=clickTarget=null;
    stove.mode(!stove.tap);remember(stove.tap);show();
  };
  show();
  return {
    // Changes whenever the hint under the title must be rewritten.
    get key(){return (stove.tap?' tap ':' hold ')+page.lang},
    text:()=>stove.tap?L('爐火','Burner')+'　'+state(stove.lit):'',
    note:()=>stove.tap?L('按一下開火，再按一下關火。指針留在青色區內 0.8 秒。',
      'Press once to heat, press again to cool. Stay in the mint zone for 0.8 s.'):'',
    // After each model step. A repaint in another language starts with the burner off.
    sync(){
      if(lang!==page.lang)cancel();
      else if(stove.sync())show();
    },
    cancel
  };
}
