// ai_assisted: true · human_reviewed: true
// Salt canyon mix. Retain the floor's procedural instruments for offline fallback.
import { jumpContact } from './action-sounds.js';
import { detail } from './interaction-sounds.js';
import { TidalFoley } from './tidal-foley.js';
import { connectSharedSfx } from './shared-sfx.js';
import { BOSS_SOUND_MAP, createBossSounds } from './boss-sounds.js';

export class Floor015AudioEngine {
  constructor() {
    this.ctx = null;
    this.shared = connectSharedSfx(this, BOSS_SOUND_MAP); // recorded files first, the synthesised sounds below as fallback
    this.boss = createBossSounds((name, how) => {
      if (name === 'toll') { this.playBronzeBell(); return true; }
      const pos = this.mix?.pos || {pan:0,gain:1};
      const torn = this.mix?.bank && this.mix.space.broken;
      const key = torn && name==='groan' ? 'torn' : torn && name==='reel' ? 'recoil' : name;
      return this.shared(key,{...how,...pos,gain:pos.gain*how.gain});
    }, {
      silence: () => this.mix?.hush('tell'),
      now: () => this.ctx?.currentTime ?? 0
    });
    this.closed = false;
    this.master = null;
    this.bgmBus = null;
    this.bgmFilter = null;
    this.sfxBus = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmPhase = null;
    this.step = 0;
    this.heroicUntil = 0;
    this._noiseBuf = null;
  }

  ensure() {
    if (this.closed) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 19000;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = .51;
      this.bgmBus.connect(this.bgmFilter);
      this.bgmFilter.connect(this.master);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1;
      // Several blows may land in the same instant: this keeps their sum from clipping
      const limit = this.ctx.createDynamicsCompressor();
      limit.threshold.value = -8; limit.knee.value = 6; limit.ratio.value = 8; limit.attack.value = 0.002; limit.release.value = 0.16;
      this.sfxBus.connect(limit);
      const level = this.ctx.createGain();
      level.gain.value = 0.72; // a web audio compressor turns its own output up by about 4 dB
      limit.connect(level);
      level.connect(this.master);
      this.ambBus = this.ctx.createGain();
      this.ambBus.gain.value = .43;
      this.ambBus.connect(this.master);
      this.mix = new TidalFoley(this,true);
    }
    if (!document.hidden && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(flag) {
    this.muted = !!flag;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  _getNoiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _noise(duration, { filterType = 'bandpass', freq = 1000, endFreq = null, q = 1.2, gain = 0.22, attack = 0.008, bus = null } = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    src.loop = duration > 1.2;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(bus || this.sfxBus);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /* E2 (82.41 Hz) Bronze Harbor Tide Bell with metallic overtones & fjord echo */
  playBronzeBell(baseHz = 82.41) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.mix?.cue('metal',{gain:.38,pitch:.68});
    const now = ctx.currentTime;
    const partials = [
      { ratio: 1.0,   amp: 0.24, decay: 2.8 },
      { ratio: 2.0,   amp: 0.16, decay: 2.2 },
      { ratio: 2.42,  amp: 0.11, decay: 1.6 },
      { ratio: 3.01,  amp: 0.08, decay: 1.3 },
      { ratio: 4.18,  amp: 0.05, decay: 0.9 }
    ];
    const echoes = [
      { delay: 0.0,  scale: 1.0 },
      { delay: 0.62, scale: 0.36 },
      { delay: 1.35, scale: 0.16 }
    ];
    for (const ec of echoes) {
      const t0 = now + ec.delay;
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseHz * p.ratio, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(p.amp * ec.scale, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.decay);
        osc.connect(g);
        g.connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + p.decay + 0.05);
      }
    }
  }

  /* Phase transition sluice crack + rushing saltwater surge */
  playSluiceFlood(heavy = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.boss.event('flood')) return;
    const now = ctx.currentTime;
    this.playBronzeBell(heavy ? 82.41 : 110.0);

    // Metallic hull groan (68 Hz -> 132 Hz steel pillar resonance)
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 132 : 102, now + 1.8);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 2.7);

    // Surging physical ocean torrent
    this._noise(heavy ? 3.2 : 2.4, {
      filterType: 'bandpass',
      freq: 220,
      endFreq: 980,
      q: 0.75,
      gain: heavy ? 0.42 : 0.32,
      attack: 0.28
    });
  }

  /* Salt crust armor shatter or pillar-crack warning */
  playSaltCrack(isCollapse = false, event = isCollapse ? 'armour_off' : 'salt') {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.boss.event(event)) return;
    const now = ctx.currentTime;
    const shards = isCollapse ? 10 : 6;
    for (let i = 0; i < shards; i++) {
      const t = now + i * (isCollapse ? 0.045 : 0.025);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400 + Math.random() * 2400, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.14);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.18);
    }
    this._noise(isCollapse ? 0.85 : 0.35, {
      filterType: 'lowpass',
      freq: isCollapse ? 460 : 900,
      endFreq: 95,
      q: 1.0,
      gain: isCollapse ? 0.44 : 0.24,
      attack: 0.01
    });
  }

  /* Right Crusher Claw trapped in collapsed salt pillar -> 3.2s punish horn */
  playClawStuck() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.heroicUntil = ctx.currentTime + 3.4;
    this.mix?.cue('crit',{gain:.68});
    this.mix?.focus(.25,.52);
    if (this.boss.event('stuck')) return;
    this.playSaltCrack(true);
    const now = ctx.currentTime;
    // Heroic E-Dorian brass callout: E4 -> B4 -> F#5
    [329.63, 493.88, 739.99].forEach((hz, idx) => {
      const t = now + 0.14 + idx * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1750;
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  /* Duck BGM briefly so 1.6s Pillar-Smash crack rumble cuts through cleanly */
  duckForTelegraph(sec = 1.6) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.mix?.focus(sec,.23);
  }

  /* Physical water suction + wave crash */
  playWaterWave(isSuction = false) {
    if (!this.ensure() || this.shared(isSuction ? 'swell' : 'surge', this.mix?.pos)) return;
    this._noise(isSuction ? 0.95 : 0.72, {
      filterType: 'bandpass',
      freq: isSuction ? 260 : 1250,
      endFreq: isSuction ? 1350 : 210,
      q: isSuction ? 2.4 : 0.9,
      gain: isSuction ? 0.24 : 0.38,
      attack: isSuction ? 0.35 : 0.02
    });
  }

  /* Armored salt-crust metallic deflection */
  playAnvilClang() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('deflect', { ...this.mix?.pos, pitch: 0.94 + Math.random() * 0.12 }) || this.shared('anvil', { pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    [980, 1540, 2320].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(hz, now);
      g.gain.setValueAtTime(0.11 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  /** `weapon` picks the kind of swing: a rapier stabs, a hammer drags the air along. */
  beginStroke(kind, weapon, move) {
    this.charging = kind !== 'light' && move.hits[0][0] * move.dur > .28;
    if (this.charging) this.playCharge();
    else this.playSlash(kind !== 'light',weapon);
  }

  followStroke(weapon, index, final, move) {
    // Use the actual hit windows. Hit-stop and cancels can shift these in real time.
    if (index > 0 || this.charging) {
      this.playSlash(true,weapon,index,final);
    }
    if (move.quake) this.mix?.cue('slam_low',{gain:final ? .91 : .53});
  }

  warn(id, duration) {
    if (id !== 'pillar_smash') this.mix?.focus(duration,.58);
  }

  finishFight() {
    this.finishTimer = setTimeout(() => this.playVictoryChord(),420);
  }

  playSlash(isSkill = false, weapon = '', index, final=false) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.mix.stroke(weapon,isSkill,index,final)) return;
    const swing = weapon === 'rapier' ? 'hero_thrust' : isSkill || weapon === 'hammer' ? 'hero_heavy' : 'hero_swing';
    if (this.shared(swing, { pitch: 0.95 + Math.random() * 0.1 })) { if (isSkill) this.shared('skill', { gain: 0.8 }); return; }
    if (this.shared(isSkill ? 'skill' : 'slash', { pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    this._noise(isSkill ? 0.34 : 0.17, {
      filterType: 'bandpass',
      freq: isSkill ? 2400 : 1550,
      endFreq: 520,
      q: isSkill ? 1.8 : 1.1,
      gain: isSkill ? 0.34 : 0.20
    });
    if (isSkill) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.32);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  /** The hero is struck. */
  playHurt() {
    if (!this.ensure()) return;
    if (this.shared('hurt')) this.shared('blunt', { gain: 0.8 });
    else this.playHit(true);
  }

  playCharge() {
    if (this.ensure() && !this.shared('hero_charge')) this.playParryClang();
  }

  playStep(wet) {
    if (this.closed || this.ctx?.state !== 'running' || this.ctx.currentTime < this.mix?.nextFoot) return;
    if (!this.shared(wet ? 'step_water' : 'step_stone', { pitch: 0.95 + Math.random() * 0.1 })) {
      this._noise(wet ? .17 : .09,{freq:wet ? 1200 : 470,endFreq:170,gain:.12});
    }
  }

  playDodge(wet=false) {
    if (!this.ensure()) return;
    this.mix.space.motion('roll');
    detail(this,'shoulder');
    if (wet && this.shared('wetRoll')) return;
    if (!this.shared('dodge', { gain: 1.3 })) this.playSlash(false);
  }

  jump(landing,wet) { jumpContact(this,landing,'basalt',wet); }
  ladder() { if (!this.shared('ladder')) this.playStep(false); }
  draw(key) { if (!this.shared(key)) this.playSlash(false,key); }

  playHit(heavy = false, armored = false, opening = false) {
    if (armored) {
      this.playAnvilClang();
      return;
    }
    const ctx = this.ensure();
    if (!ctx) return;
    this.hits = ctx.currentTime-this.lastHit < 2.25 ? this.hits+1 : 1;
    this.lastHit = ctx.currentTime;
    if (this.shared(heavy ? 'shell_heavy' : 'shell', { ...this.mix?.pos, pitch: 0.94 + Math.random() * 0.12 })) { if (opening) this.shared('crit',this.mix?.pos); return; }
    if (this.shared(heavy ? 'blunt' : 'hit', { ...this.mix?.pos, pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 148 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (heavy ? 0.22 : 0.13));
    g.gain.setValueAtTime(heavy ? 0.44 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.24 : 0.14));
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.26);
    this._noise(0.09, { freq: 2600, q: 1.5, gain: heavy ? 0.22 : 0.14 });
  }

  playParryClang() {
    const ctx = this.ensure();
    if (!ctx) return;
    detail(this,'afterRing');
    this.mix?.focus(.26,.53);
    if (this.shared('parry', { gain: 1.14, pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    [1318, 1976, 2637, 3520].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.56);
      g.gain.setValueAtTime(0.20 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.60);
    });
    this._noise(0.12, { filterType: 'highpass', freq: 3400, gain: 0.28 });
  }

  playSwitchCall() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('switch')) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 987.77].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.052);
      g.gain.setValueAtTime(0.0001, now + idx * 0.052);
      g.gain.linearRampToValueAtTime(0.20, now + idx * 0.052 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.052 + 0.32);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + idx * 0.052);
      osc.stop(now + idx * 0.052 + 0.34);
    });
  }

  playCrystalHeal() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('heal')) return;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66, 1760].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      g.gain.setValueAtTime(0.0001, now + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.16, now + idx * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.6);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.64);
    });
  }

  playPolygonShatter() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('shatter')) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 16; i++) {
      const delay = i * 0.044 + Math.random() * 0.02;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const base = 1040 + Math.random() * 2100;
      osc.frequency.setValueAtTime(base, now + delay);
      osc.frequency.exponentialRampToValueAtTime(base * 1.4, now + delay + 0.34);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(0.11, now + delay + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.42);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + delay);
      osc.stop(now + delay + 0.44);
    }
    this._noise(0.58, { filterType: 'highpass', freq: 2400, gain: 0.24 });
  }

  /* E2 single bronze bell + calm draining water + warm E-Dorian solo cello chord */
  async playVictoryChord() {
    if (!this.mix || this.closed || await this.mix.music.play('victory',.12) !== false) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playBronzeBell(82.41);
    this._noise(2.8, { filterType: 'lowpass', freq: 640, endFreq: 160, q: 0.8, gain: 0.16, attack: 0.2 });
    [164.81, 246.94, 329.63, 369.99, 493.88].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      osc.frequency.setValueAtTime(f, now + 0.35);
      g.gain.setValueAtTime(0.0001, now + 0.35);
      g.gain.linearRampToValueAtTime(0.10, now + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + 0.35);
      osc.stop(now + 3.3);
    });
  }

  /* Adaptive 3-Phase Boss BGM: Phase 1 (126 BPM D minor), Phase 2 (134 BPM water LPF), Phase 3 (146 BPM E minor) */
  spatial(player,boss,camera,pillars,hero) {
    if (!this.mix || this.closed) return;
    const hits = this.ctx.currentTime-this.lastHit < 2.25 ? this.hits : 0;
    this.mix.space.boss(player,boss,camera,pillars,hero,hits);
  }

  async startBgm(phase = 1) {
    if (!this.ensure()) return;
    this._stopSynthBgm();
    clearTimeout(this.finishTimer);
    this.boss.reset();
    this.mix.hush();
    this.hits = 0;
    this.mix.space.reset();
    this.mix.lastCue.clear();
    this.mix.until = 0;
    this.mix.focus(0,1);
    this.mix.music.stop(.08);
    await this.scorePhase(phase);
  }

  async scorePhase(phase) {
    this.bgmPhase = phase;
    this._stopSynthBgm();
    const t = this.ctx.currentTime;
    this.bgmFilter.frequency.setTargetAtTime(phase===2?5600:19000,t,.44);
    this.ambBus.gain.setTargetAtTime(phase===1 ? .43 : .64,t,.69);
    if (await this.mix.music.play('phase'+phase,phase===1 ? .43 : 1.08) === false) {
      this._startSynthBgm(phase);
    }
  }

  _startSynthBgm(phase = 1) {
    this._stopSynthBgm();
    const ctx = this.ensure();
    if (!ctx) return;
    this.bgmPhase = phase;
    this.step = 0;

    // Phase 2 applies underwater pressure low-pass warmth; Phase 3 opens crisp high strings
    const cutoff = phase === 2 ? 1650 : (phase === 3 ? 4400 : 3000);
    this.bgmFilter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.25);

    const bpm = phase === 3 ? 146 : (phase === 2 ? 134 : 126);
    const stepMs = (60 / bpm / 2) * 1000; // 8th-note grid

    // Canon Tidal-Bell Motif: D4-A4-G4-F4 (P1/P2) -> E4-B4-A4-F#4 (P3)
    const bassSeq = phase === 3
      ? [82.41, 82.41, 98.00, 82.41, 110.00, 98.00, 73.42, 82.41]
      : [73.42, 73.42, 87.31, 73.42, 98.00, 87.31, 65.41, 73.42];
    const leadSeq = phase === 3
      ? [329.63, 0, 493.88, 440.00, 369.99, 0, 392.00, 493.88, 659.25, 0, 493.88, 440.00, 369.99, 329.63, 293.66, 329.63]
      : [293.66, 0, 440.00, 392.00, 349.23, 0, 329.63, 392.00, 440.00, 0, 523.25, 440.00, 392.00, 349.23, 329.63, 293.66];

    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const s = this.step++;
      const isHeroic = now < this.heroicUntil;

      // Driving low string ostinato
      const bassHz = bassSeq[s % bassSeq.length];
      const bOsc = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassHz, now);
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.linearRampToValueAtTime(this.bgmPhase >= 2 ? 0.24 : 0.19, now + 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      bOsc.connect(bGain);
      bGain.connect(this.bgmBus);
      bOsc.start(now);
      bOsc.stop(now + 0.23);

      // Heavy war drum + anvil metallic accent on strong beats
      if (s % 4 === 0 || (this.bgmPhase >= 2 && s % 4 === 2)) {
        const kOsc = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(this.bgmPhase === 3 ? 124 : 108, now);
        kOsc.frequency.exponentialRampToValueAtTime(36, now + 0.13);
        kGain.gain.setValueAtTime(0.42, now);
        kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        kOsc.connect(kGain);
        kGain.connect(this.bgmBus);
        kOsc.start(now);
        kOsc.stop(now + 0.16);
      }
      if (s % 8 === 4) {
        // Metallic anvil strike simulating salt-crust hammering
        const aOsc = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        aOsc.type = 'square';
        aOsc.frequency.setValueAtTime(this.bgmPhase === 3 ? 1318 : 1175, now);
        aGain.gain.setValueAtTime(0.045, now);
        aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        aOsc.connect(aGain);
        aGain.connect(this.bgmBus);
        aOsc.start(now);
        aOsc.stop(now + 0.10);
      }

      // Tidal-Bell Lead Motif (switches to soaring E-Dorian brass during Claw-Stuck punish!)
      const lHz = leadSeq[s % leadSeq.length];
      if (lHz > 0) {
        const lOsc = this.ctx.createOscillator();
        const lGain = this.ctx.createGain();
        lOsc.type = isHeroic ? 'sawtooth' : (this.bgmPhase === 3 ? 'sawtooth' : 'triangle');
        lOsc.frequency.setValueAtTime(isHeroic ? lHz * 1.122 : lHz, now);
        lGain.gain.setValueAtTime(0.0001, now);
        lGain.gain.linearRampToValueAtTime(isHeroic ? 0.22 : (this.bgmPhase === 3 ? 0.15 : 0.11), now + 0.02);
        lGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
        lOsc.connect(lGain);
        lGain.connect(this.bgmBus);
        lOsc.start(now);
        lOsc.stop(now + 0.26);
      }
    }, stepMs);
  }

  setPhase(phase) {
    if (this.mix && !this.closed && this.bgmPhase != null && this.bgmPhase !== phase) return this.scorePhase(phase);
  }

  _stopSynthBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  stopBgm() {
    this.bgmPhase = null;
    this._stopSynthBgm();
    this.mix?.music.stop(.23);
    this.mix?.hush('wave');
    this.mix?.hush('rasp');
    this.mix?.space.reset();
    this.boss.hush();
  }

  dispose() {
    this._stopSynthBgm();
    clearTimeout(this.finishTimer);
    this.closed = true;
    this.boss?.dispose();
    this.mix?.dispose();
    this.ctx?.close().catch(() => {});
  }
}
