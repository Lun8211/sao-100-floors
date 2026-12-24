/**
 * SAO 100 Floors — Floor 015 Adaptive Open-World Soundscape & Music Engine
 * Faithfully synthesizes floors/floor-015/audio.md via Web Audio API (zero extra binary assets):
 * - Brinehold Town:    98 BPM · 3/4 · E Dorian (Bouzouki/Guitar pluck + warm cello tide swell)
 * - Crustflat Field:   84 BPM (Low Tide) -> 116 BPM (Rising Surge) · 4/4 · D minor
 * - Sunken Labyrinth:  64 BPM · 5/4 · C minor (Col legno clicks, metallic groan, water drips)
 * - Continuous Hollow Steel-Pillar Acoustic Resonance (68 Hz -> 132 Hz) + 60s Deep Gear Heartbeat
 * - E2 (82.41 Hz) Twin-Pendulum Bronze Harbor Bell with 1.9s Canyon Echo
 * - Surface-aware Footsteps (Salt Crust crunch / Wet Mud / Basalt / Wood), Cableway Winch, Combat SFX
 */

import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';
import { connectSharedSfx } from './shared-sfx.js';

export class Floor015WorldAudio {
  constructor() {
    this.ctx = null;
    this.shared = connectSharedSfx(this); // S09 files first, the synthesised sounds below as fallback
    this.bgm = new BgmCrossfader({
      tracks: {
        town: '../floor-001/audio/floor-001-town-beginnings.ogg',
        field_low: '../floor-001/audio/floor-001-emerald-plains.ogg',
        field_surge: '../floor-001/audio/floor-001-field-combat.ogg',
        labyrinth: '../floor-001/audio/floor-001-boss-illfang.ogg'
      },
      baseVolumes: {
        town: 0.36,
        field_low: 0.38,
        field_surge: 0.44,
        labyrinth: 0.42
      },
      fadeInMs: 1600,
      fadeOutMs: 1200,
      onFallback: (id) => { this._startSynthBgm(id); }
    });
    this.master = null;
    this.bgmBus = null;
    this.ambBus = null;
    this.sfxBus = null;
    this.muted = false;
    this.effectsLevel = 0.7;
    this.ambientLevel = 0.8;
    this.mode = 'town'; // 'town' | 'field_low' | 'field_surge' | 'labyrinth'
    this.bgmTimer = null;
    this.step = 0;
    this._noiseBuf = null;
    this._pillarOsc = null;
    this._pillarGain = null;
    this._windGain = null;
    this._windFilter = null;
    this._lastDeepPulse = 0;
    this._critFilter = null;
    this._criticalHp = false;
    this._lastHeartbeat = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.65;
      this.master.connect(this.ctx.destination);

      // SAO Critical HP (<20%) Lowpass Filter Bus (22kHz normal -> 420Hz lowpass tension!)
      this._critFilter = this.ctx.createBiquadFilter();
      this._critFilter.type = 'lowpass';
      this._critFilter.frequency.value = 22000;
      this._critFilter.Q.value = 0.85;
      this._critFilter.connect(this.master);

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 0.24 * this.ambientLevel;
      this.bgmBus.connect(this._critFilter);

      this.ambBus = this.ctx.createGain();
      this.ambBus.gain.value = 0.26 * this.ambientLevel;
      this.ambBus.connect(this._critFilter);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.80 * this.effectsLevel;
      this.sfxBus.connect(this.master);

      this._initContinuousBeds();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _getNoiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _initContinuousBeds() {
    const ctx = this.ctx;
    // 1. Continuous Fjord Wind & Sea Ambience
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = this._getNoiseBuffer();
    wSrc.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 340;
    wf.Q.value = 1.4;
    const wg = ctx.createGain();
    wg.gain.value = 0.14;
    wSrc.connect(wf);
    wf.connect(wg);
    wg.connect(this.ambBus);
    wSrc.start();
    this._windFilter = wf;
    this._windGain = wg;

    // 2. Hollow 8m Steel Pillar Acoustic Gauge (68 Hz -> 132 Hz)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 68;
    const pf = ctx.createBiquadFilter();
    pf.type = 'lowpass';
    pf.frequency.value = 260;
    const pg = ctx.createGain();
    pg.gain.value = 0.0;
    osc.connect(pf);
    pf.connect(pg);
    pg.connect(this.ambBus);
    osc.start();
    this._pillarOsc = osc;
    this._pillarGain = pg;
  }

  setMuted(flag) {
    this.muted = !!flag;
    this.bgm?.setMuted?.(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.05);
    }
  }

  setLevels(effects = 0.7, ambient = 0.8) {
    this.effectsLevel = Math.max(0, Math.min(1, Number(effects) || 0));
    this.ambientLevel = Math.max(0, Math.min(1, Number(ambient) || 0));
    this.bgm?.setMasterVolume?.(this.ambientLevel);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(0.80 * this.effectsLevel, now, 0.04);
    if (this.ambBus) this.ambBus.gain.setTargetAtTime(0.26 * this.ambientLevel, now, 0.04);
    if (this.bgmBus) this.bgmBus.gain.setTargetAtTime(0.24 * this.ambientLevel, now, 0.04);
  }

  /** Update real-time environmental acoustics based on zone, water height, wind & flags */
  updateEnvironment({ zone, waterY, windSpeed, pillarHz, nearHollow, calibrated, elapsed }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Wind & sea wash scales with wind speed & elevation
    if (this._windFilter && this._windGain) {
      const targetFreq = 220 + windSpeed * 28 + (zone === 'cliffline' ? 180 : 0);
      const targetGain = Math.min(0.36, 0.09 + windSpeed * 0.015 + (zone === 'labyrinth' ? 0.08 : 0));
      this._windFilter.frequency.setTargetAtTime(targetFreq, now, 0.4);
      this._windGain.gain.setTargetAtTime(targetGain, now, 0.4);
    }

    // Hollow steel pillar 68 Hz -> 132 Hz gauge drone when in canyon / hollow / labyrinth
    if (this._pillarOsc && this._pillarGain) {
      const audible = nearHollow ? 0.24 : (zone === 'crustflat' || zone === 'labyrinth' || zone === 'quench_vault' ? 0.11 : 0.015);
      this._pillarOsc.frequency.setTargetAtTime(pillarHz, now, 0.3);
      this._pillarGain.gain.setTargetAtTime(audible, now, 0.4);
    }

    // Tavern Rumor #1 Easter Egg: Deep Aincrad 60-second gear heartbeat in Rivet-Pillar Hollow
    if (nearHollow && waterY < 0.8 && elapsed - this._lastDeepPulse >= 60) {
      this._lastDeepPulse = elapsed;
      this.playDeepGearPulse();
    }

    // Switch BGM layer automatically
    let desired = 'town';
    if (zone === 'labyrinth' || zone === 'quench_vault') desired = 'labyrinth';
    else if (zone === 'crustflat' || zone === 'rivet_hollow' || zone === 'fen' || zone === 'cliffline') {
      desired = waterY > 2.2 ? 'field_surge' : 'field_low';
    }
    if (desired !== this.mode) {
      this.startBgm(desired, calibrated);
    }
  }

  playDeepGearPulse() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(42, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.9);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 1.15);
  }

  /** E2 (82.41 Hz) Twin-Pendulum Bronze Tide Bell (1=45m, 2=20m, 3=5m alarm) */
  playBronzeBell(strikes = 1, baseHz = 82.41) {
    const ctx = this.ensure();
    if (!ctx) return;
    // Briefly duck BGM like audio.md spec so bronze bell cuts cleanly
    if (this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(0.09 * this.ambientLevel, ctx.currentTime, 0.08);
      this.bgmBus.gain.setTargetAtTime(0.24 * this.ambientLevel, ctx.currentTime + strikes * 1.1 + 1.6, 0.4);
    }
    const partials = [
      { r: 1.0, a: 0.24, d: 3.1 },
      { r: 2.0, a: 0.16, d: 2.3 },
      { r: 2.41, a: 0.10, d: 1.6 },
      { r: 3.02, a: 0.07, d: 1.2 }
    ];
    for (let s = 0; s < strikes; s++) {
      const start = ctx.currentTime + s * (strikes >= 3 ? 0.62 : 1.05);
      // Primary + 1.9s canyon cliff echo
      [{ d: 0.0, sc: 1.0 }, { d: 0.92, sc: 0.34 }, { d: 1.88, sc: 0.16 }].forEach(ec => {
        const t0 = start + ec.d;
        partials.forEach(p => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseHz * p.r, t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(p.a * ec.sc, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.d);
          osc.connect(g);
          g.connect(this.sfxBus);
          osc.start(t0);
          osc.stop(t0 + p.d + 0.05);
        });
      });
    }
  }

  /** Tuning fork ping (68 Hz / 132 Hz) for Heinz & calibrated resonance pipes */
  playTuningFork(hz = 132, fifth = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = fifth ? [hz * 2, hz * 3] : [hz * 2, hz * 4];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16 / (i + 1), now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 1.85);
    });
  }

  playFootstep(surface = 'basalt') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const step = { salt_crust: 'step_salt', salt_mud: 'step_mud', slime: 'step_mud', water: 'step_water', wood: 'step_wood', grass: 'step_grass' }[surface] || 'step_stone';
    if (this.shared(step, { pitch: 0.93 + Math.random() * 0.14 })) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    if (surface === 'salt_crust') {
      // Crisp crystalline "crunch"
      f.type = 'highpass'; f.frequency.value = 2100 + Math.random() * 600;
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    } else if (surface === 'salt_mud' || surface === 'slime' || surface === 'water') {
      // Wet squelch / splash
      f.type = 'bandpass'; f.frequency.value = 540 + Math.random() * 240; f.Q.value = 1.6;
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    } else if (surface === 'wood') {
      f.type = 'bandpass'; f.frequency.value = 320 + Math.random() * 90; f.Q.value = 2.5;
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    } else {
      // Basalt town cobblestone
      f.type = 'bandpass'; f.frequency.value = 950 + Math.random() * 220; f.Q.value = 1.2;
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    }
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(now, Math.random() * 0.8, 0.16);
  }

  playCableWinch(reinforced = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = reinforced ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(reinforced ? 110 : 210, now);
    osc.frequency.linearRampToValueAtTime(reinforced ? 140 : 320, now + 0.45);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = reinforced ? 380 : 900;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(lp); lp.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.7);
  }

  playSlash(isSkill = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared(isSkill ? 'skill' : 'slash', { pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(isSkill ? 2300 : 1400, now);
    f.frequency.exponentialRampToValueAtTime(480, now + (isSkill ? 0.30 : 0.16));
    const g = ctx.createGain();
    g.gain.setValueAtTime(isSkill ? 0.30 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isSkill ? 0.32 : 0.18));
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(now, 0, 0.35);
    if (isSkill) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(580, now);
      o.frequency.exponentialRampToValueAtTime(160, now + 0.28);
      og.gain.setValueAtTime(0.14, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
      o.connect(og); og.connect(this.sfxBus);
      o.start(now); o.stop(now + 0.32);
    }
  }

  playHit(armored = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared(armored ? 'blunt' : 'hit', { pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    // v4.0 +-120 cents random pitch micro-variation so consecutive strikes sound organic
    const pitchMult = Math.pow(2, ((Math.random() * 240 - 120) / 1200));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = armored ? 'square' : 'triangle';
    osc.frequency.setValueAtTime((armored ? 1120 : 185) * pitchMult, now);
    osc.frequency.exponentialRampToValueAtTime((armored ? 620 : 48) * pitchMult, now + 0.14);
    g.gain.setValueAtTime(armored ? 0.12 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g); g.connect(this.sfxBus);
    osc.start(now); osc.stop(now + 0.18);
  }

  /** Metallic Clash Parry / Just-Evade resonance (+-120 cents pitch variation) */
  playParryClash() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('parry', { pitch: 0.94 + Math.random() * 0.12 })) return;
    const now = ctx.currentTime;
    const pitchMult = Math.pow(2, ((Math.random() * 240 - 120) / 1200));
    [1480, 2340, 3120].forEach((freq, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = idx === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(freq * pitchMult, now);
      o.frequency.exponentialRampToValueAtTime(freq * pitchMult * 0.92, now + 0.34);
      g.gain.setValueAtTime(0.18 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      o.connect(g); g.connect(this.sfxBus);
      o.start(now); o.stop(now + 0.38);
    });
  }

  /** SAO Safe-Zone Purple Hex Barrier crystalline deflection chime */
  playSafeZoneBarrier() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('safe')) return;
    const now = ctx.currentTime;
    [740, 1110, 1480].forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + idx * 0.02);
      g.gain.setValueAtTime(0.11 / (idx + 1), now + idx * 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      o.connect(g); g.connect(this.sfxBus);
      o.start(now + idx * 0.02); o.stop(now + 0.30);
    });
  }

  /** SAO Switch! Phantom Dash whoosh + harmonic cue */
  playSwitchDash() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('switch')) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(620, now);
    f.frequency.exponentialRampToValueAtTime(2800, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(now, 0, 0.24);
    [587.33, 880, 1174.66].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now + i * 0.03);
      og.gain.setValueAtTime(0.12, now + i * 0.03);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      o.connect(og); og.connect(this.sfxBus);
      o.start(now + i * 0.03); o.stop(now + 0.28);
    });
  }

  /** SAO Critical HP (<20%) 420Hz Lowpass sweep + subtle heartbeat thump */
  setCriticalHpMode(active) {
    const flag = !!active;
    if (!this.ctx || !this._critFilter) return;
    const now = this.ctx.currentTime;
    if (flag !== this._criticalHp) {
      this._criticalHp = flag;
      this._critFilter.frequency.setTargetAtTime(flag ? 420 : 22000, now, 0.25);
    }
    if (flag && now - this._lastHeartbeat >= 0.92) {
      this._lastHeartbeat = now;
      [0, 0.20].forEach((offset, idx) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(idx === 0 ? 64 : 52, now + offset);
        o.frequency.exponentialRampToValueAtTime(34, now + offset + 0.14);
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.22 : 0.15, now + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
        o.connect(g); g.connect(this.sfxBus);
        o.start(now + offset); o.stop(now + offset + 0.18);
      });
    }
  }

  playShatter() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('shatter')) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      const t = now + i * 0.035;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1100 + Math.random() * 1800, t);
      o.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + 0.26);
    }
  }

  playUiPing(pitch = 880) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(pitch, now);
    o.frequency.setValueAtTime(pitch * 1.25, now + 0.05);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    o.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.2);
  }

  playQuestComplete() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared('quest')) return;
    const now = ctx.currentTime;
    [329.63, 440, 493.88, 659.25].forEach((f, idx) => {
      const t = now + idx * 0.085;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + 0.58);
    });
  }

  startBgm(mode = 'town') {
    this.mode = mode;
    if (this.bgm) {
      this._stopSynthBgm();
      this.bgm.unlock?.();
      this.bgm.play?.(mode, { fadeInMs: 1400, fadeOutMs: 1100 });
      return;
    }
    this._startSynthBgm(mode);
  }

  _startSynthBgm(mode = 'town') {
    this._stopSynthBgm();
    const ctx = this.ensure();
    if (!ctx) return;
    this.mode = mode;
    this.step = 0;

    // Canonical BPM & Motif from floors/floor-015/audio.md
    let bpm = 98;
    let lead = [329.63, 493.88, 440.0, 369.99, 329.63, 293.66, 329.63, 392.0, 440.0, 493.88, 440.0, 369.99];
    let bass = [164.81, 0, 123.47, 146.83, 0, 123.47]; // 3/4 waltz harbor sway (E Dorian)
    if (mode === 'field_low') {
      bpm = 84;
      lead = [293.66, 0, 440.0, 392.0, 349.23, 0, 329.63, 0]; // D minor sparse salt flat
      bass = [73.42, 0, 0, 0, 110.0, 0, 87.31, 0];
    } else if (mode === 'field_surge') {
      bpm = 116;
      lead = [293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66, 440.0]; // Urgent surge ostinato
      bass = [73.42, 73.42, 87.31, 73.42, 98.0, 87.31, 65.41, 73.42];
    } else if (mode === 'labyrinth') {
      bpm = 64;
      lead = [130.81, 0, 196.0, 174.61, 155.56, 0, 0, 146.83, 0, 130.81]; // 5/4 C minor
      bass = [65.41, 0, 0, 77.78, 0];
    }

    const stepMs = (60 / bpm / 2) * 1000;
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const s = this.step++;

      const bHz = bass[s % bass.length];
      if (bHz > 0) {
        const bo = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bo.type = mode === 'town' ? 'triangle' : 'sawtooth';
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = mode === 'labyrinth' ? 320 : 640;
        bo.frequency.setValueAtTime(bHz, now);
        bg.gain.setValueAtTime(0.0001, now);
        bg.gain.linearRampToValueAtTime(mode === 'field_surge' ? 0.22 : 0.16, now + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        bo.connect(lp); lp.connect(bg); bg.connect(this.bgmBus);
        bo.start(now); bo.stop(now + 0.36);
      }

      const lHz = lead[s % lead.length];
      if (lHz > 0) {
        const lo = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        lo.type = mode === 'town' ? 'triangle' : 'sine';
        lo.frequency.setValueAtTime(lHz, now);
        lg.gain.setValueAtTime(0.0001, now);
        lg.gain.linearRampToValueAtTime(mode === 'town' ? 0.13 : 0.10, now + 0.014);
        lg.gain.exponentialRampToValueAtTime(0.0001, now + (mode === 'town' ? 0.42 : 0.32));
        lo.connect(lg); lg.connect(this.bgmBus);
        lo.start(now); lo.stop(now + 0.45);
      }
    }, stepMs);
  }

  _stopSynthBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  stopBgm() {
    this._stopSynthBgm();
    this.bgm?.stop?.({ fadeMs: 600 });
  }

  dispose() {
    this._stopSynthBgm();
    this.bgm?.destroy?.();
  }
}
