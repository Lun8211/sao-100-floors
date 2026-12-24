/**
 * SAO 100 Floors — Floor 015 Adaptive Tidal-Bell & Boss Web Audio Engine
 * Zero-dependency procedural Web Audio synthesizer honoring floors/floor-015/audio.md:
 * - Unified "Tidal-Bell Motif":
 *     Phase 1-2 (D minor): D4 -> A4 -> G4 -> F4 (126 -> 134 BPM)
 *     Phase 3   (E minor / E Dorian heroic punish): E4 -> B4 -> A4 -> F#4 (146 BPM)
 * - E2 (82.4 Hz) Bronze Harbor Bell with canyon delay echo
 * - Sluice Flood roar, Salt-Armor / Pillar crack rumble, High-pressure Water Wave,
 *   Anvil carapace clang, Parry sparks, Switch call, Polygon Shatter & E-Dorian Victory Cello.
 */

import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=1';
import { connectSharedSfx } from './shared-sfx.js';

export class Floor015AudioEngine {
  constructor() {
    this.ctx = null;
    this.shared = connectSharedSfx(this); // S09 files first, the synthesised sounds below as fallback
    this.bgm = new BgmCrossfader({
      tracks: {
        phase1: '../floor-001/audio/floor-001-field-combat.ogg',
        phase2: '../floor-001/audio/floor-001-boss-illfang.ogg',
        phase3: '../floor-001/audio/floor-001-boss-illfang.ogg'
      },
      baseVolumes: {
        phase1: 0.34,
        phase2: 0.42,
        phase3: 0.48
      },
      fadeInMs: 900,
      fadeOutMs: 800,
      onFallback: () => { this._startSynthBgm(this.bgmPhase); }
    });
    this.master = null;
    this.bgmBus = null;
    this.bgmFilter = null;
    this.sfxBus = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmPhase = 1;
    this.step = 0;
    this.duckUntil = 0;
    this.heroicUntil = 0;
    this._noiseBuf = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 3200;

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 0.28;
      this.bgmBus.connect(this.bgmFilter);
      this.bgmFilter.connect(this.master);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.85;
      this.sfxBus.connect(this.master);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(flag) {
    this.muted = !!flag;
    this.bgm?.setMuted?.(this.muted);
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
  playSaltCrack(isCollapse = false) {
    const ctx = this.ensure();
    if (!ctx) return;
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
    this.playSaltCrack(true);
    const ctx = this.ensure();
    if (!ctx) return;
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
    this.heroicUntil = now + 3.4;
  }

  /* Duck BGM briefly so 1.6s Pillar-Smash crack rumble cuts through cleanly */
  duckForTelegraph(sec = 1.6) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.duckUntil = ctx.currentTime + sec;
    if (this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(0.08, ctx.currentTime, 0.08);
      this.bgmBus.gain.setTargetAtTime(0.28, ctx.currentTime + sec, 0.18);
    }
    this.playSaltCrack(false);
  }

  /* Physical water suction + wave crash */
  playWaterWave(isSuction = false) {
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
    if (this.shared('anvil', { pitch: 0.94 + Math.random() * 0.12 })) return;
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

  playSlash(isSkill = false) {
    const ctx = this.ensure();
    if (!ctx) return;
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

  playHit(heavy = false, armored = false) {
    if (armored) {
      this.playAnvilClang();
      return;
    }
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.shared(heavy ? 'blunt' : 'hit', { pitch: 0.94 + Math.random() * 0.12 })) return;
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
    if (this.shared('parry', { pitch: 0.94 + Math.random() * 0.12 })) return;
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
  playVictoryChord() {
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
  startBgm(phase = 1) {
    this.bgmPhase = phase;
    if (this.bgm) {
      this._stopSynthBgm();
      this.bgm.unlock?.();
      this.bgm.play?.(`phase${phase}`, { fadeInMs: 900, fadeOutMs: 700 });
      this.bgm.setIntensity?.(phase === 3 ? 1.12 : (phase === 2 ? 1.04 : 0.96), 800);
      return;
    }
    this._startSynthBgm(phase);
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
    if (this.bgmPhase !== phase && this.bgmTimer) {
      this.startBgm(phase);
    }
  }

  _stopSynthBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  stopBgm() {
    this._stopSynthBgm();
    this.bgm?.stop?.({ fadeMs: 500 });
  }

  dispose() {
    this._stopSynthBgm();
    this.bgm?.destroy?.();
  }
}
