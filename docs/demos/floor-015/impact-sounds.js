// ai_assisted: true · human_reviewed: true
import { detail } from './interaction-sounds.js';
import { locate, touches } from './acoustics.js';
import { field, collidersNear } from './disc/field.js';
import { surfaceAtFeet } from './water-motion.js';

// Use the creature/dummy itself, never a pooled FX vector that can move
// to another contact before this sound ends.
export function contact(w,target) {
  return w.camera?.matrixWorld && target ? locate(w.playerPos,target,w.camera,false,1.12) : {};
}

// Test only on a live swing frame. Thin rails are easy to miss on a single
// centre ray, so sample the leading half of the arc at weapon height.
export function propTone(name='') {
  if(/iron|steel|chain|anchor|metal|winch|anvil|gear|cannon|bronze|gate_bar/.test(name)) return 'ironStrike';
  if(/wood|post|rail|timber|mast|stall|cart|bench|fence|plank|barrel|crate|box_|tree/.test(name)) return 'woodStrike';
  if(/rock|stone|slab|wall|cliff|boulder/.test(name)) return 'stoneStrike';
}

export function swingSurface(w,reach) {
  if(!w.audio?.mix || w.audio.muted || w.audio.effectsLevel===0) return;
  const p=w.playerPos,limit=Math.min(2.55,reach), h=p.y+1.01;
  const cells=field.ready ? collidersNear(p.x,p.z,limit) : null;
  const zone=w.currentSurface?.zone||'';
  const hard=/labyrinth|rivet|quench|smithy|sluice/.test(zone);
  let best=Infinity,hit;
  for(const delta of [0,-.51,.51]) {
    const dx=Math.sin(w.playerYaw+delta),dz=Math.cos(w.playerYaw+delta);
    for(let d=.37;d<=limit && d<best;d+=.12) {
      const x=p.x+dx*d,z=p.z+dz*d;
      const group=w._colGrid?.get(((Math.floor(x/16)+512)<<10)|(Math.floor(z/16)+512));
      let c;
      if(group) for(const b of group) if(touches(b,x,h,z)){c=b;break;}
      if(!c && cells) for(const b of cells) if(touches(b,x,h,z)){c=b;break;}
      if(!c) continue;
      const thin=c.r!=null ? c.r<.36 : Math.min(c.hx,c.hz)<.26;
      const tone=c.tone || (thin ? (hard?'ironStrike':'woodStrike'):'stoneStrike');
      hit={tone,x,z};best=d;
    }
  }
  if(!hit && w.disc?.ready && w.disc.placer?.cameraLimit) {
    const dx=Math.sin(w.playerYaw),dz=Math.cos(w.playerYaw);
    const at=w.disc.placer.cameraLimit({x:p.x,y:h,z:p.z},{x:dx,y:0,z:dz},limit);
    if(at<limit) hit={tone:'stoneStrike',x:p.x+at*dx,z:p.z+at*dz};
  }
  if(hit) detail(w.audio,hit.tone,locate(p,hit,w.camera,false,1.01));
}

// Only the strongest new contact per material per frame is audible.
// Physical bounce speed controls the level. Drifting chips stop sounding.
export function debris(w,chips,dt) {
  if(!w.audio?.mix || w.audio.muted || w.audio.effectsLevel===0) return;
  let drop,knock;
  for(const c of chips) {
    const y=c.y+(c.vy-9.8*dt)*dt;
    if(c.finished || c.vy>=-.95) continue;
    if((w.playerPos.x-c.x)**2+(w.playerPos.z-c.z)**2>18**2) { c.finished=true;continue; }
    if(y<c.g+.021 || y<=w.waterY || w.disc?.placer?.scenes?.saltworks?.lib) {
      const level=surfaceAtFeet(w,c);
      if(level>c.g+.02 && y<=level) {
        if(!drop || c.vy<drop.vy) drop=c;
        c.finished=true;
      } else if(y<=c.g+.021 && (!knock||c.vy<knock.vy)) knock=c;
    }
  }
  for(const c of [knock,drop]) if(c) {
    const pos=locate(w.playerPos,c,w.camera);
    pos.gain*=Math.min(1,-c.vy/5);
    detail(w.audio,c===drop?'chipWater':'chipFloor',pos);
  }
}

export function footwork(w,speed,landed,vy,dt) {
  const state=w.waterMotion;
  if(!state) return;
  if(landed && !state.wet && vy< -9) {
    detail(w.audio,'heavyLand',{pitch:Math.max(.68,1+(.024*(vy+9))),gain:Math.min(1.15,-vy/14)});
  } else if(!state.wet && w.onGround && !w.ridingCage && state.runSpeed>5.4 && speed<2.6) {
    detail(w.audio,'skid',{pitch:w.currentSurface?.surface==='wood'?1.3:1});
  }
  if(speed>5.4 && w.onGround) { state.runSpeed=speed;state.brake=.24; }
  else if(!state.runSpeed || speed<2.6 || (state.brake-=dt)<=0) state.runSpeed=0;
}
