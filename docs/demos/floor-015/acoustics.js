// ai_assisted: true · human_reviewed: true
import { Shoreline, SHORE } from './shoreline.js';
import { CUTS } from './sound-cuts.js';
import { field } from './disc/field.js';
import { decode, seam } from './tide-score.js';

export const PLACES = {
  pant:[.12,.81], breath:[1.05,1.05], huff:[2.22,.97], winded:[3.31,2.71],
  fold:[6.14,.93], strap:[7.19,1.03], hem:[8.34,.77], sheath:[9.23,1.22],
  dive:[10.93,4.66], iron:[15.71,2.65], quench:[18.48,4.08], cable:[22.68,3.75],
  timber:[26.55,4.21], thunder:[30.88,8.52], market:[39.52,12.03]
};

const clamp = n => Math.max(0,Math.min(1,n));
const dist = (p,q) => Math.hypot(q.x-p.x,q.z-p.z,(q.elev ?? q.y ?? p.y)-p.y);

export function touches(c,x,y,z) {
  if (y < (c.minY ?? c.y0) || y > (c.maxY ?? c.y1)) return false;
  const dx=x-c.x, dz=z-c.z;
  if (c.hx != null) {
    return Math.abs(dx*c._cos-dz*c._sin) <= c.hx+.12 &&
           Math.abs(dx*c._sin+dz*c._cos) <= c.hz+.12;
  }
  const u=(c.x2 ?? c.x)-c.x, v=(c.z2 ?? c.z)-c.z;
  const t=clamp((dx*u+dz*v)/(u*u+v*v || 1));
  return (dx-u*t)**2+(dz-v*t)**2 <= (c.r+.12)**2;
}

// Reuse the two collision grids. Ignore the listener and emitter's own
// footprints. The upper bound keeps the cost independent of map size.
export function blocked(p,q,grid,outer=field.cols) {
  const n=Math.min(96,Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)*2.5));
  let cell, out;
  for (let i=2;i<=n-2;i++) {
    const t=i/n, x=p.x+(q.x-p.x)*t, z=p.z+(q.z-p.z)*t;
    const y=p.y+1.42+((q.elev ?? q.y ?? p.y)-p.y)*t;
    const core=grid?.get(((Math.floor(x/16)+512)<<10)|(Math.floor(z/16)+512));
    if (core) for (const c of core) if (touches(c,x,y,z)) return true;
    const k=Math.floor(x/4)*8192+Math.floor(z/4);
    if(k!==cell) { cell=k; out=outer.get(k); }
    if (out) for (const c of out) if (touches(c,x,y,z)) return true;
  }
  return false;
}

export function behindPillar(p,b,pillars) {
  const dx=b.x-p.x, dz=b.z-p.z;
  return pillars?.some(c => {
    if (!c.intact) return false;
    const t=((c.x-p.x)*dx+(c.z-p.z)*dz)/(dx*dx+dz*dz || 1);
    return t>0 && t<1 && Math.hypot(c.x-p.x-t*dx,c.z-p.z-t*dz)<c.r;
  });
}

// Attack warnings keep a minimum level and more high frequencies than scenery.
export function locate(listener, source, camera, wall=false, height=0) {
  const dx = source.x-listener.x, dz = source.z-listener.z;
  const dy=(source.y ?? source.elev ?? listener.y ?? 0)+height-(listener.y ?? 0)-1.55;
  const d = Math.hypot(dx,dz,dy), m = camera.matrixWorld.elements;
  const dot = (dx*m[0]+dz*m[2]) / Math.max(1,d);
  return {
    anchor:{listener,source,camera,height},
    pan: Math.max(-.83,Math.min(.83,dot)),
    gain: Math.max(.47,(wall ? .72:1)/(1+.035*Math.max(0,d-5))),
    cutoff: wall ? 3600 : Math.max(5100,19000/(1+.034*d))
  };
}

export class Acoustics {
  constructor(mix, ambience) {
    this.mix=mix;
    this.ctx=mix.ctx;
    this.ambience=ambience;
    this.active=new Map();
    this.reset();
    if (!mix.hall && !mix.localOnly) {
      this.coast=new Shoreline(this,blocked,locate,field);
      this.shoreReady=decode(this.ctx,'shores',mix.abort.signal).then(buffer=>{
        if(!mix.closed) this.shore=buffer;
      }).catch(()=>{});
    }
    this.ready=mix.localOnly ? Promise.resolve() : decode(this.ctx,'places',mix.abort.signal).then(buffer=>{
      if (!mix.closed) this.bank=buffer;
    }).catch(()=>{}); // Optional detail. Core foley and the warning lane stay live.
  }

  reset() {
    for (const id of this.active.keys()) this.stop(id);
    this.next={};
    this.runStart=null;
    this.broken=false;
    this.openUntil=0;
    this.nextBoss=0;
    this.yorin=false;
    this.storm=null;
    this.exhausted=false;
    this.lastState=null;
    this.coast?.clear();
    this.mix.music.intensity(0,1,false);
  }

  stop(id) {
    const v=this.active.get(id);
    if (!v) return;
    this.active.delete(id);
    v.g.gain.setTargetAtTime(0,this.ctx.currentTime,.035);
    v.src.stop(this.ctx.currentTime+.18);
  }

  // One voice per emitter. Fast footsteps, multi-hit moves and phase changes
  // cannot queue up overlapping breaths or forge cycles.
  play(id,key,level,delay,ambient=false,pitch=1,loop=false) {
    const ctx=this.ctx, mix=this.mix, now=ctx.currentTime;
    const cut=SHORE[key]||PLACES[key]||CUTS[key];
    const buffer=SHORE[key]?this.shore:PLACES[key]?this.bank:mix.bank;
    if (!cut || !buffer || mix.voices.size>=(ambient?24:32) || mix.closed || ctx.state!=='running' || now<this.next[id] || this.active.has(id)) return;
    const src=ctx.createBufferSource(), g=ctx.createGain();
    const emitter=ambient || key==='dive' ? mix.spatial?.create(ambient?'place':'boss') : null;
    const pan=emitter ? null : ctx.createStereoPanner?.(), filter=ctx.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.value=18000;
    filter.Q.value=-3;
    if(!loop) src.buffer=buffer;
    src.playbackRate.value=pitch*(.96+Math.random()*.08);
    src.connect(filter).connect(g);
    const out=emitter ? g.connect(emitter.node) : pan ? g.connect(pan) : g;
    out.connect(ambient ? this.ambience : mix.out);
    if (!ambient) out.connect(mix.echo);
    g.gain.value=ambient ? 0 : level;
    const voice={src,g,key,group:ambient?'place':'body',filter,pan,level,emitter};
    this.active.set(id,voice);
    mix.voices.add(voice);
    this.next[id]=now+delay;
    src.onended=()=>{
      if (this.active.get(id)===voice) this.active.delete(id);
      mix.voices.delete(voice);
      src.disconnect(); filter.disconnect(); g.disconnect(); pan?.disconnect(); emitter?.release();
    };
    if (key==='dive') {
      g.gain.value=0;
      g.gain.setTargetAtTime(level,now,.03);
    }
    if(loop) {
      // Crossfade a copy, so single shots still retain their original attack.
      const loops=this.loops ??= new Map();
      if(!loops.has(key)) {
        const start=Math.round(cut[0]*buffer.sampleRate), len=Math.floor(cut[1]*buffer.sampleRate);
        const b=ctx.createBuffer(buffer.numberOfChannels,len,buffer.sampleRate);
        for(let i=0;i<b.numberOfChannels;i++) b.copyToChannel(buffer.getChannelData(i).subarray(start,start+len),i);
        loops.set(key,{b,at:seam(b,.19)});
      }
      const item=loops.get(key);
      src.buffer=item.b;src.loop=true;src.loopStart=item.at;src.loopEnd=src.buffer.duration;
      src.start(now,item.at+Math.random()*(src.loopEnd-item.at));
    } else src.start(now,...cut);
    return voice;
  }

  point(v,pos,level,cutoff) {
    const now=this.ctx.currentTime;
    v.emitter?.aim(pos.anchor);
    // A stationary listener needs no new automation on a steady loop.
    if(v.lastPan!==pos.pan) {
      v.pan?.pan.setTargetAtTime(pos.pan,now,.06);
      v.lastPan=pos.pan;
    }
    if(v.lastLevel!==level) {
      v.g.gain.setTargetAtTime(v.level*level,now,.095);
      v.lastLevel=level;
    }
    if(v.lastCut!==cutoff) {
      v.filter.frequency.setTargetAtTime(cutoff,now,.1);
      v.lastCut=cutoff;
    }
  }

  hero(id,running=false) {
    const now=this.ctx.currentTime;
    this.yorin=id==='swordswoman';
    if (!this.yorin) {
      this.stop('breath'); this.stop('cloth'); this.stop('gear');
      this.runStart=null;
      return;
    }
    if (running) {
      this.runStart ??= now;
      if (now-this.runStart>2.4) this.play('breath','breath',.16,2.65);
    } else if (this.runStart!==null) {
      if (now-this.runStart>1.1 && !this.active.has('breath')) {
        this.next.breath=0;
        this.play('breath','winded',.21,3);
      }
      this.runStart=null;
    }
  }

  motion(kind) {
    if (!this.yorin) return;
    const step=kind==='step', roll=kind==='roll';
    this.play('cloth',roll?'fold':step?'hem':'strap',step ? .17:.33,step?1.38:.63);
    if (roll || step) this.play('gear','sheath',step ? .085:.19,step?2.25:1.24);
    if (!step) this.play('breath',roll?'pant':'huff',roll ? .22:.18,1.52+Math.random()*.75,false,roll?1:1.12);
  }

  world(w,places,wind,rain,inside,roof,ambient=true) {
    const p=w.playerPos, camera=w.camera;
    this.grid=w._colGrid;
    const speed=Math.hypot(w.playerVel.x,w.playerVel.z);
    this.hero(w.state.character,w.onGround && !w.ridingCage && w.dodgeTimer<=0 && speed>9.2);
    this.mix.music.intensity(w.comboHits,w.state.hp/w.state.hpMax,false);
    const exhausted=!!w.staminaState?.exhausted;
    if(this.yorin && exhausted!==this.exhausted) {
      this.stop('breath'); this.next.breath=0;
      this.play('breath',exhausted?'winded':'breath',exhausted ? .33:.2,2.7);
    }
    this.exhausted=exhausted;
    if(this.yorin && exhausted) this.play('breath','pant',.26,1.14);
    if(!ambient) {
      if(!this.quiet) {
        this.coast?.clear();
        for(const id of ['crowd','forge','bridge','storm']) this.stop(id);
        this.storm=null;
      }
      this.quiet=true;
      return;
    }
    this.quiet=false;
    if(this.coast && w.currentSurface) this.coast.tick(w,places,wind,rain,inside,roof);
    if (!this.bank) return;
    const emit=(id,key,q,radius,level,delay,pitch=1)=>{
      const d=dist(p,q);
      if (d>=radius) { this.stop(id); return; }
      const v=this.active.get(id) || this.play(id,key,level,delay,true,pitch);
      if (!v) return;
      if(v.origin!==q || !(this.ctx.currentTime<v.nextWall)) {
        v.origin=q;
        v.wall=blocked(p,q,this.grid);
        v.nextWall=this.ctx.currentTime+.22;
      }
      const wall=v.wall, pos=locate(p,q,camera,wall,id==='bridge'?3:1.3);
      this.point(v,pos,(1-d/radius)**1.55*(wall ? .41:1)*(inside ? .36:1),wall?1250:16500/(1+.095*d));
    };
    const nearer=(a,b)=>dist(p,a)<dist(p,b)?a:b;
    emit('crowd','market',nearer(places.plaza,places.west_bazaar),35,.31,12.6);
    const quench=this.forging===2;
    const working=this.active.has('forge');
    emit('forge',quench?'quench':'iron',places.smithy,31,quench ? .22:.56,4.6+Math.random()*2.7);
    if (!working && this.active.has('forge')) this.forging=quench?0:(this.forging||0)+1;
    const bridge=nearer(places.cableway_w,places.cliffline);
    emit('bridge',Math.random()<.5?'cable':'timber',bridge,36,.12+wind*.017,12-wind*.4,.77+wind*.024);
    // The weather system has no bolt coordinates. Give each distant
    // discharge a fixed origin and let sound travel from it to the listener.
    if (rain && !inside) {
      const now=this.ctx.currentTime;
      if(!this.storm && !(now<this.next.storm)) {
        const a=Math.random()*6.283, r=440+Math.random()*2150;
        this.storm={x:p.x+r*Math.cos(a),y:p.y+260+r*.15,z:p.z+r*Math.sin(a),time:now};
      }
      const q=this.storm;
      if(q && now-q.time>=dist(p,q)/343) {
        const v=this.play('storm','thunder',.46,22+Math.random()*29,true,.89);
        if(v) {
          this.point(v,locate(p,q,camera),1/(1+dist(p,q)/1800),5400/(1+dist(p,q)/900));
          this.storm=null;
        }
      }
    } else {
      this.stop('storm'); this.next.storm=0; this.storm=null;
    }
  }

  boss(p,b,camera,pillars,hero,hits) {
    const now=this.ctx.currentTime;
    if (now<this.nextBoss) return;
    this.nextBoss=now+.08;
    this.hero(hero);
    const pos=this.mix.pos=locate(p,b,camera,behindPillar(p,b,pillars),b.under ? -.6:2.85);
    if (b.saltBroken && !this.broken) {
      this.openUntil=now+3.2;
      if(this.mix.bank && b.hp>0) this.mix.shell('fragments',pos);
    }
    this.broken=b.saltBroken;
    if(this.mix.bank && b.hp>0 && this.lastState!==b.state) {
      if(b.state==='windup' || b.state==='claw_stuck') this.mix.shell('joint',pos);
      if(b.state==='recover' && !b.under) this.mix.shell('drag',pos);
    }
    this.lastState=b.state;
    const opening=now<this.openUntil || b.state==='stagger' || b.state==='claw_stuck';
    this.mix.music.intensity(hits,p.hp/p.hpMax,opening);
    // Start the bow wave as Crassus accelerates, before it fully submerges.
    // The submerged portion alone lasts less than one second.
    const plunging=(b.attackType==='ambush'||b.attackType==='dive_burst') && b.state==='windup' && b.timer<.8*b.windup;
    if ((plunging || b.under) && b.hp>0) {
      const dive=this.active.get('dive') || this.play('dive','dive',.48,4);
      if (dive) this.point(dive,pos,pos.gain,Math.min(1700,pos.cutoff*.22));
    } else {
      this.stop('dive'); this.next.dive=0;
      if (b.hp>0 && b.hp/b.hpMax<=.23 && b.state!=='windup' && !(now<this.next.rasp)) {
        this.mix.cue('rasp',{...pos,gain:pos.gain*.57,group:'rasp'});
        this.next.rasp=now+4+Math.random()*2.4;
      }
    }
  }
}
