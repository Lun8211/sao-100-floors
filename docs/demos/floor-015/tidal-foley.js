// ai_assisted: true · human_reviewed: true
import { SpatialField } from './spatial-field.js';
import { DETAILS } from './interaction-sounds.js';
import { ACTIONS } from './action-sounds.js';
import { Acoustics, locate } from './acoustics.js';
import { contactBuffer } from './contact-grains.js';
import { rooms } from './shoreline.js';
import { CUTS } from './sound-cuts.js';
import { decode, Channel } from './tide-score.js';
export { locate };

// Layer = sample, linear amplitude, playback ratio, onset in seconds.
// Leave the very bottom octave to the shell, a hammer or a breaking pillar.
export const FX = {
  ...ACTIONS,
  rasp: [['suck',.33,1.13],['snarl',.27,.57,.34],['grit',.29,.64,.47]],
  torn: [['snarl',.47,1.08],['bellow',.28,1.21,.058],['grit',.25,.79,.17]],
  recoil: [['bellow',.4,.81],['bite',.26,.78,.09],['snarl',.25,1.21,.2]],
  plate: [['clop',.47,1.26],['nick',.16,1.1,.025]],
  metal: [['steel',.34,1.3],['ring',.09,.65]],
  glint: [['draw',.36,1.52],['chime',.12,1.27,.1]],
  stamp: [['snap',.55,.89],['thud',.46,.8,.01]],
  swing: [['wide',.68,.84],['arc',.48,.85]],
  sweep: [['arc',.5,.72],['rush',.6,1.27,.06]],
  slam: [['dent',.62,.72],['boom',.87],['rock',.42,.8,.024]],
  slam_low: [['thud',.68,.61],['rattle',.46,.7,.09]],
  grind: [['rattle',.48,.8],['chain',.3,.66]],
  groan: [['snarl',.57,.8],['clop',.29,.67]],
  fall: [['rock',.62,.68],['carapace',.43,.7,.18],['boom',.44,.82,.21]],
  reel: [['bellow',.36,1.33],['rattle',.43,1.05,.12]],
  swell: [['suck',.62,.96],['pull',.38,1.27]],
  surge: [['foam',.41,.72],['rush',.6,.84]],
  splash: [['puddle',.48,.75],['foam',.36,1.32]],
  shell: [['carapace',.42,1.4],['bite',.53,.9],['thud',.36]],
  shell_heavy: [['dent',.6,.85],['snap',.46,.9],['thud',.6,.78]],
  deflect: [['steel',.5,1.26],['ring',.17,1.25],['chip',.23,.8,.043]],
  chain_hit: [['steel',.58,.72],['chain',.5,.7,.023],['boom',.54]],
  crit: [['glass',.38,1.22],['boom',.46,1.12],['ring',.21,1.08]],
  hurt: [['bite',.48,.7],['thud',.68,.74],['hide',.39,.75,.08]],
  hero_charge: [['grit',.33,.87],['lift',.42,1.12],['ring',.08,.58,.39]],
  crack: [['rock',.62,1.18],['glass',.48,.94]],
  hit: [['hide',.61],['thud',.52],['bite',.25,1.4,.03]],
  blunt: [['dent',.57,.84],['thud',.54,.74],['nick',.3,1.21,.04]],
  parry: [['steel',.61],['ring',.42],['thud',.42],['glass',.2,1.34,.045]],
  switch: [['rush',.42,1.1],['lift',.37,1.42],['draw',.49,1.44,.07]],
  dodge: [['spray',.23,.93],['arc',.44,1.34],['hide',.22,.8,.24]],
  shatter: [['glass',.45],['rock',.24,.95,.04],['chime',.14,1.25,.25]],
  safe: [['thud',.25,1.2],['chime',.23,.73],['spray',.14,.67]],
  quest: [['nick',.17],['chime',.18,.78],['draw',.15,1.32,.06]],
  heal: [['glass',.27,1.5],['lift',.22,1.3],['chime',.24,1.06,.12]],
  gate: [['pull',.23,1.45],['ring',.12,.45],['boom',.33,.84,.48]],
  anvil: [['steel',.55,.9],['ring',.25,.74]],
  warning: [['snap',.42],['jab',.38,1.13,.1]],
  winch: [['chain',.31,.81],['rattle',.28,.62,.25],['steel',.29,.66,.56]],
  ui: [['ping',.14],['nick',.048,1.73]],
};

export function bladeStroke(weapon, skill, index, final) {
  const right = index % 2 === 0;
  const accent = [1,1.08,.91,1.15,.96,1.04][index%6];
  const layers = {
    hammer: [['wide',.7,.85],['rush',.32,.77,.11],['thud',.18,.86,.25]],
    rapier: [['jab',.54,(right?1.35:1.15)*accent],right?['draw',.17,1.63]:['nick',.15,1.35,.04]],
    falchion: [['arc',.62,.84],['wide',.38,1.22],['ring',.065,.7,.13]],
    sword: [[right?'cut':'arc',.64,right?1:1.18],['jab',.18,.87,.034]]
  };
  const stroke = layers[weapon] || layers.sword;
  if (skill && index>0 && !final) {
    stroke[0][1] *= right ? .82 : .74;
    stroke[0][2] *= accent;
    if (weapon==='sword' && index%3===2) stroke[0]=['wide',.46,1.34];
  }
  if (skill) stroke.push(['draw',.2,1.15 + Math.min(index,5)*.074]);
  if (final) stroke.push(['rush',.46,1.2],['ring',.14,.9,.12]);
  return stroke;
}

function bus(ctx, destination, level) {
  const b = ctx.createGain();
  b.gain.value = level;
  b.connect(destination);
  return b;
}

// Sparse stereo reflections with a short dry front. One shared convolution
// per page. Leave the UI and music out of the hall response.
function room(ctx, output, hall) {
  const fx = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate*(hall?1.72:.94)), ctx.sampleRate);
  let seed = 71015;
  for (let ch = 0; ch < 2; ch++) {
    const x = impulse.getChannelData(ch);
    for (let i = Math.floor(.029*ctx.sampleRate); i < x.length; i++) {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      x[i] = (seed/2147483648-1)*Math.exp(-6*i/x.length);
    }
    for (const t of [.034,.061,.104]) x[Math.floor((t+ch*.007)*ctx.sampleRate)] += 6;
  }
  fx.buffer = impulse;
  fx.connect(output);
  // A second, darker reflection off the far wall for interiors. Crossfade
  // the return instead of rebuilding a convolver at a zone boundary.
  const echo = bus(ctx, fx, hall ? .46 : .15);
  const delay = ctx.createDelay(.25), damping = ctx.createBiquadFilter();
  delay.delayTime.value = hall ? .139 : .091;
  damping.type = 'lowpass';
  damping.frequency.value = hall ? 2600 : 3800;
  const tail = bus(ctx,output,hall ? .32 : 0);
  fx.connect(delay).connect(damping).connect(tail);
  return {echo,tail,delay,damping};
}

export class TidalFoley {
  constructor(engine, hall) {
    this.ctx = engine.ctx;
    this.hall = hall;
    this.out = engine.sfxBus;
    this.voices = new Set();
    this.pos = {pan:0,gain:1};
    this.serial = 0;
    this.lastCue = new Map();
    this.abort = new AbortController();
    this.duck = bus(this.ctx,engine.bgmBus,1);
    this.music = new Channel(this.ctx,this.duck);
    this.localOnly = engine.shared.disabled;
    this.occlusion = this.localOnly || hall ? null : this.ctx.createBiquadFilter();
    if (this.occlusion) {
      this.occlusion.type='lowpass';
      this.occlusion.frequency.value=20000;
      this.occlusion.Q.value=-3;
      this.occlusion.connect(engine.ambBus);
    }
    this.air = bus(this.ctx, this.occlusion || engine.ambBus, hall ? .77 : 1);
    this.bed = new Channel(this.ctx, this.air);
    this.spatial = new SpatialField(this.ctx);
    this.space = new Acoustics(this,this.occlusion || engine.ambBus);
    if (this.localOnly) {
      this.ready = Promise.resolve();
      return;
    }
    const reflections = room(this.ctx, this.out, hall);
    this.echo = reflections.echo;
    this.tail = reflections.tail;
    this.room=reflections;
    engine.shared.steps();
    this.ready = decode(this.ctx,'foley',this.abort.signal).then(b => {
      if (!this.closed) this.bank = b;
    }).catch(() => { if (!this.closed) engine.shared.load(); });
    this.bed.play(hall?'cavern':'coast',1.7);
  }

  environment(inside, gain, shape=inside?'cave':'open') {
    if (this.localOnly) return;
    if (this.inside !== inside) {
      this.inside = inside;
      this.bed.play(inside?'cavern':'coast',1.8);
    }
    if(shape!==this.shape) {
      this.shape=shape;
      const [early,late,delay,hz,cut]=rooms[shape],t=this.ctx.currentTime;
      this.echo.gain.setTargetAtTime(early,t,.18);
      this.tail.gain.setTargetAtTime(late,t,.18);
      this.room.delay.delayTime.setTargetAtTime(delay,t,.31);
      this.room.damping.frequency.setTargetAtTime(hz,t,.16);
      this.occlusion?.frequency.setTargetAtTime(cut,t,.095);
    }
    this.air.gain.setTargetAtTime(gain,this.ctx.currentTime,.45);
  }

  focus(sec, amount=.46) {
    const now = this.ctx.currentTime, a = this.duck.gain;
    this.until = Math.max(this.until || 0,now+sec);
    a.cancelScheduledValues(now);
    a.setTargetAtTime(amount,now,.034);
    a.setTargetAtTime(1,this.until,.23);
  }

  shell(key,pos) {
    this.layers(DETAILS[key],{...pos,group:'detail'});
  }

  // The sound source travels with the new rolling wall, independently of
  // Crassus. Only update its parameters at ~30Hz and fade before recycling.
  wave(wall, player, camera, alive=true) {
    if (!this.bank || this.closed) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const remaining = alive ? wall.life-(wall.t || 0) : 0;
    if (remaining <= 0) {
      const v = wall.audio;
      if (v) {
        wall.audio = null;
        v.volume.gain.setTargetAtTime(0,t,.009);
        v.src.stop(t+.045);
      }
      return;
    }
    if (ctx.state !== 'running') return;
    if (!wall.audio) {
      if (this.voices.size >= 36 || wall.audioEnded) return;
      const src = ctx.createBufferSource(), volume = ctx.createGain();
      const emitter = this.spatial?.create('wave');
      const pan = emitter ? null : ctx.createStereoPanner?.();
      volume.gain.value = 0;
      src.buffer = this.bank;
      src.playbackRate.value = .76;
      // A moving low shelf keeps the foam's own attack and phase intact.
      const bass = ctx.createBiquadFilter?.();
      if (bass) {
        bass.type='lowshelf';
        bass.frequency.value=148;
        src.connect(bass).connect(volume);
      } else src.connect(volume);
      if (emitter) volume.connect(emitter.node).connect(this.out);
      else if (pan) volume.connect(pan).connect(this.out);
      else volume.connect(this.out);
      const voice = {src,g:volume,group:'wave'};
      this.voices.add(voice);
      wall.audio = {src,volume,pan,bass,emitter,next:t};
      src.onended = () => {
        wall.audioEnded = true;
        wall.audio = null;
        this.voices.delete(voice);
        src.disconnect();
        bass?.disconnect();
        emitter?.release();
        volume.disconnect();
        pan?.disconnect();
      };
      src.start(t,...CUTS.foam);
    }
    const v = wall.audio;
    if (t < v.next) return;
    v.next = t+.032;
    const {x,z,dx=0,dz=0,half=0}=wall;
    const offset=Math.max(-half,Math.min(half,(player.x-x)*dz-(player.z-z)*dx));
    const crest={x:x+offset*dz,z:z-offset*dx};
    const {pan,anchor}=locate(player,crest,camera,false,1.35);
    v.emitter?.aim(anchor);
    const d=Math.hypot(crest.x-player.x,crest.z-player.z);
    v.bass?.gain.setTargetAtTime(8/(1+.045*d*d),t,.075);
    v.pan?.pan.setTargetAtTime(pan,t,.045);
    v.volume.gain.setTargetAtTime(.36*Math.min(1,remaining*5)/(1+.012*d*d),t,.043);
  }

  foot(surface, pitch=1, recorded=false) {
    this.space.motion('step');
    this.side = this.side > 0 ? -.11 : .11;
    const toe = {
      step_wood:['clop',.16,1.34], step_water:['puddle',.25,1.1],
      step_grass:['spray',.09,1.04], step_mud:['puddle',.16,.71],
      step_salt:['chip',.15,1.32], step_stone:['nick',.11,.86]
    }[surface];
    const layers = [['thud',recorded ? .065 : .17,1.37]];
    if (toe) layers.push([...toe,.034]);
    this.layers(layers,{pitch,pan:this.side});
  }

  stroke(weapon,skill,index,final) {
    if (!index) this.space.motion('slash');
    const i = index ?? this.serial++;
    const pan = (i%2 ? -.22 : .22);
    return this.layers(bladeStroke(weapon,skill,i,final),{pan:-pan,endPan:pan});
  }

  cue(name, options = {}) {
    // Several enemies can share a single contact frame. Keep one attack
    // transient rather than multiplying its amplitude by the number of targets.
    if (this.bank && ['hit','blunt','crit','shell_heavy','reel','recoil','deflect'].includes(name)) {
      const now = this.ctx.currentTime;
      if (now-(this.lastCue.get(name) ?? -1) < (name==='reel' || name==='recoil' ? .46 : .06)) return true;
      this.lastCue.set(name,now);
    }
    return this.layers(FX[name],{...options,dry:name==='ui'});
  }

  layers(layers, {gain=1,pitch=1,pan=0,endPan=pan,group='',dry=false,cutoff=0,anchor}={}) {
    if (!layers || this.closed || this.ctx.state !== 'running') return false;
    if (!this.bank) {
      if (group!=='detail') return false;
      layers=layers.filter(([name])=>name.startsWith('@'));
    }
    // Keep room for combat, including rapid consecutive attacks.
    if (group==='detail' && this.voices.size+layers.length>28) return false;
    const ctx = this.ctx, start = ctx.currentTime;
    // Keep the warning lane available through six-hit thrusts and crowds.
    if (this.voices.size + layers.length > (group==='tell' ? 44 : 36)) return true;
    if (!dry && group!=='tell' && this.shape==='submerged') cutoff=Math.min(cutoff||18000,1350);
    // All layers of a physical event share a single binaural filter. Keep
    // authored weapon sweeps and non-diegetic UI on their stereo path.
    const emitter=anchor && !dry && layers.length ? this.spatial?.create(group,anchor) : null;
    let pending=layers.length;
    if(emitter) {
      emitter.node.connect(this.out);
      if(this.echo) emitter.node.connect(this.echo);
    }
    const variation = dry ? 1 : .965+Math.random()*.07;
    for (const [name,amp,ratio=1,delay=0,from=pan,to=endPan,cap] of layers) {
      const local=name.startsWith('@');
      const buffer=local ? contactBuffer(this,name.slice(1)) : this.bank;
      const [offset,length] = local ? [0,buffer.duration] : CUTS[name];
      const src = ctx.createBufferSource(), g = ctx.createGain();
      const t = start+delay;
      src.buffer = buffer;
      src.playbackRate.value = ratio*pitch*variation;
      src.connect(g);
      g.gain.value = gain*amp;
      const duration = Math.min(cap ?? Infinity,length/src.playbackRate.value);
      if (cap && duration===cap) {
        g.gain.setValueAtTime(gain*amp,t+cap-.035);
        g.gain.linearRampToValueAtTime(0,t+cap);
      }
      let last = g, filter;
      if (cutoff) {
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cutoff;
        filter.Q.value = -3;
        last = g.connect(filter);
      }
      if (!emitter && (from || to) && ctx.createStereoPanner) {
        last = last.connect(ctx.createStereoPanner());
        last.pan.setValueAtTime(from,t);
        if (from !== to) last.pan.linearRampToValueAtTime(to,t+duration);
      }
      last.connect(emitter?.node ?? this.out);
      if (!emitter && !dry && this.echo) last.connect(this.echo);
      const voice = {src,g,group};
      this.voices.add(voice);
      src.onended = () => {
        this.voices.delete(voice);
        src.disconnect();
        g.disconnect();
        filter?.disconnect();
        if (last !== g && last !== filter) last.disconnect();
        if(emitter && --pending===0) emitter.release();
      };
      src.start(t,offset,length);
      if (cap) src.stop(t+duration);
    }
    return true;
  }

  hush(group) {
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      if (group && group !== v.group) continue;
      v.g.gain.cancelScheduledValues(now);
      v.g.gain.setTargetAtTime(0,now,.006);
      v.src.stop(now+.03);
    }
  }

  dispose() {
    this.closed = true;
    this.abort.abort();
    this.music.dispose();
    this.bed.dispose();
    this.hush();
    this.spatial?.dispose();
    this.space.active.clear();
    this.space.bank = null;
    this.space.shore=null;
    this.space.loops?.clear();
    this.space.coast?.slots.clear();
    this.occlusion?.disconnect();
    this.voices.clear();
    this.contactBuffers?.clear();
    this.bank = null;
  }
}
