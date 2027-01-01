// MIT · ai_assisted: true · human_reviewed: true
// Experiment, off unless ?bosscue=1. One small spearhead at the frame edge
// while the living boss is outside the final camera view. It takes no input
// and no focus, and never moves the camera, the lock or the compass.
const WAIT=.15,SETTLE=.1;   // seconds off screen before it appears; seconds before it changes or hides
const INNER=.95;            // once shown, the chest must return inside 95% of the frame
const BEHIND=.7;            // tan 35°: this close to straight behind reads as "down"
const CHEST=2.1;

// Where a world point lies for a camera's final matrices (column-major arrays).
// null inside the frame, otherwise 'left' | 'right' | 'up' | 'down'.
export function sideOf(view,projection,x,y,z,previous=null){
  const vx=view[0]*x+view[4]*y+view[8]*z+view[12],vy=view[1]*x+view[5]*y+view[9]*z+view[13];
  const vz=view[2]*x+view[6]*y+view[10]*z+view[14];
  if(vz>=0){
    // Behind the eye a perspective divide mirrors left and right. Use the
    // view-space side, with a band around straight behind that holds its answer.
    const band=BEHIND*(previous==='down'?1.25:previous?.8:1);
    return Math.abs(vx)<band*vz?'down':vx<0?'left':'right';
  }
  const nx=(projection[0]*vx+projection[8]*vz)/-vz,ny=(projection[5]*vy+projection[9]*vz)/-vz;
  if(Math.abs(nx)>1)return nx<0?'left':'right';
  if(Math.abs(ny)>1)return ny<0?'down':'up';
  // The inner margin keeps a visible cue lit. It cannot start a new cue
  // or override a direction that really is outside the frame.
  if(previous&&Math.abs(nx)>INNER)return nx<0?'left':'right';
  if(previous&&Math.abs(ny)>INNER)return ny<0?'down':'up';
  return null;
}

// Debounce in game time. A paused frame passes dt=0 and holds the answer.
export function createFilter(){
  let shown=null,pending=null,held=0;
  return {
    step(raw,dt){
      // Before appearing, time continuous absence regardless of direction.
      // Once visible, time a stable replacement (including a return to view).
      const continuous=shown?raw===pending:raw!==null&&pending!==null;
      held=continuous?held+dt:0;
      pending=raw;
      if(pending!==shown&&held>=(shown?SETTLE:WAIT))shown=pending;
      return shown;
    },
    reset(){shown=pending=null;held=0}
  };
}

export function createBossCue(hud,params){
  if(params.get('bosscue')!=='1')return null;
  const el=document.createElement('div'),filter=createFilter();
  // Up and down live inside the boss plate and the prompt block, so they keep clear of both at every layout.
  const home={up:hud.querySelector('#boss'),down:hud.querySelector('#controls')};
  let side=null;
  el.id='bossCue';el.hidden=true;el.setAttribute('aria-hidden','true');
  el.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 1 18.5 14 12 11.5 5.5 14Z"/><path d="M11 11h2v11h-2Z"/></svg>';
  hud.append(el);
  // boss: {x,z} of the living knight while the fight is running, otherwise null.
  return function update(dt,camera,boss){
    if(!boss){side=null;filter.reset();el.hidden=true;return}
    const raw=sideOf(camera.matrixWorldInverse.elements,camera.projectionMatrix.elements,boss.x,CHEST,boss.z,side);
    side=filter.step(raw,dt);
    el.hidden=!side;
    if(side&&el.dataset.side!==side){el.dataset.side=side;(home[side]||hud).append(el)}
  };
}
