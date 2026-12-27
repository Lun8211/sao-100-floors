/**
 * Unified SAO Floor 001 Procedural Web Audio Engine (`SaoAudioCore`).
 * Combines Town/Plains pastoral soundscape + Boss Rotunda combat SFX & 2-phase BGM.
 * - Single lazy AudioContext with Master Gain -> DynamicsCompressor -> Destination (zero clipping)
 * - Pre-baked seamless brown-noise loop & white-noise burst buffers (0 B/swing GC!)
 * - True `ctx.suspend()` & scheduler pause when muted or tab hidden (0% background CPU/battery)
 * - Proximity-throttled fountain audio updates (eliminates 60 Hz AudioParam spam)
 * - Mode switching (`'town' | 'boss' | 'silent'`) with BPM configurable from `floor-001.json`
 */

/** @typedef {import('./types.js').AudioMode} AudioMode */
/** @typedef {import('./types.js').FloorAudioSpec} FloorAudioSpec */

const TOWN_HARP_NOTES = [
  293.66, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 369.99,
  246.94, 369.99, 440.0, 493.88, 587.33, 493.88, 440.0, 369.99
];
const PLAINS_LEAD_NOTES = [587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 440.0];
const BOSS_BASS_P1 = [73.42, 73.42, 87.31, 82.41, 73.42, 73.42, 98.0, 82.41];
const BOSS_BASS_P2 = [82.41, 82.41, 98.0, 110.0, 82.41, 98.0, 123.47, 110.0];

export class SaoAudioCore {
  /**
   * @param {Partial<FloorAudioSpec>} [audioSpec]
   */
  constructor(audioSpec = {}) {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.masterGain = null;
    /** @type {DynamicsCompressorNode | null} */
    this.compressor = null;

    /** @type {AudioBuffer | null} */
    this._brownNoiseBuf = null;
    /** @type {AudioBuffer | null} */
    this._whiteNoiseBuf = null;

    /** @type {AudioBufferSourceNode | null} */
    this._windSrc = null;
    /** @type {GainNode | null} */
    this._windGain = null;
    /** @type {AudioBufferSourceNode | null} */
    this._waterSrc = null;
    /** @type {GainNode | null} */
    this._waterGain = null;

    /** @type {AudioMode} */
    this.mode = 'silent';
    /** @type {'town' | 'plains'} */
    this.townZone = 'town';
    this.bossPhase = 1;
    this.muted = false;
    this.pageHidden = false;

    this.townBpm = audioSpec.townBpm || 98;
    this.plainsBpm = audioSpec.plainsBpm || 118;
    this.bossBpm = audioSpec.bossBpm || 140;

    /** @type {ReturnType<typeof setTimeout> | null} */
    this._bgmTimer = null;
    this._bgmActive = false;
    this._step = 0;

    this._fountainProx = 0.3;
    this._lastAppliedFountainProx = -1;
    this._lastFountainUpdateMs = 0;
  }

  /**
   * Update BPM configuration from compiled `floor-001.json`.
   * @param {Partial<FloorAudioSpec>} audioSpec
   */
  configure(audioSpec) {
    if (!audioSpec) return;
    if (typeof audioSpec.townBpm === 'number' && audioSpec.townBpm > 20) this.townBpm = audioSpec.townBpm;
    if (typeof audioSpec.plainsBpm === 'number' && audioSpec.plainsBpm > 20) this.plainsBpm = audioSpec.plainsBpm;
    if (typeof audioSpec.bossBpm === 'number' && audioSpec.bossBpm > 20) this.bossBpm = audioSpec.bossBpm;
  }

  /**
   * Lazily initialize or unlock AudioContext on a user gesture.
   * @returns {boolean}
   */
  init() {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();

      // Master bus: MasterGain -> DynamicsCompressor -> Destination (prevents clipping on 14-osc shatter)
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.9;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.15;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this._bakeNoiseBuffers();
      this._setupAmbientLoops();
    }

    if (!this.muted && !this.pageHidden && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  /**
   * Pre-bake 1 seamless looping brown-noise buffer (with wrap crossfade)
   * and 1 white-noise burst buffer so combat SFX allocate 0 AudioBuffers per swing.
   */
  _bakeNoiseBuffers() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;

    // 1. Seamless 2-second brown noise with 0.15s equal-power wrap crossfade (zero loop seam click)
    const brownLen = sr * 2;
    const xfLen = Math.floor(sr * 0.15);
    const rawLen = brownLen + xfLen;
    const raw = new Float32Array(rawLen);
    let last = 0;
    for (let i = 0; i < rawLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      raw[i] = Math.max(-1, Math.min(1, last * 3.0));
    }
    const brownBuf = this.ctx.createBuffer(1, brownLen, sr);
    const bCh = brownBuf.getChannelData(0);
    for (let i = 0; i < brownLen; i++) {
      bCh[i] = raw[i];
    }
    for (let i = 0; i < xfLen; i++) {
      const t = i / xfLen;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      bCh[i] = raw[i] * fadeIn + raw[brownLen + i] * fadeOut;
    }
    this._brownNoiseBuf = brownBuf;

    // 2. Shared 0.4s white noise buffer for slashes, dodges, footsteps, slam rubble
    const whiteLen = Math.floor(sr * 0.4);
    const whiteBuf = this.ctx.createBuffer(1, whiteLen, sr);
    const wCh = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      wCh[i] = Math.random() * 2 - 1;
    }
    this._whiteNoiseBuf = whiteBuf;
  }

  _setupAmbientLoops() {
    if (!this.ctx || !this.masterGain || !this._brownNoiseBuf) return;

    // Wind Loop (pastoral breeze)
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this._brownNoiseBuf;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.0;
    windSrc.connect(windFilter).connect(windGain).connect(this.masterGain);
    windSrc.start();
    this._windSrc = windSrc;
    this._windGain = windGain;

    // Fountain Water Trickle (high sparkly bandpass)
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = this._brownNoiseBuf;
    waterSrc.loop = true;
    const waterFilter = this.ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 1850;
    waterFilter.Q.value = 2.4;
    const waterGain = this.ctx.createGain();
    waterGain.gain.value = 0.0;
    waterSrc.connect(waterFilter).connect(waterGain).connect(this.masterGain);
    waterSrc.start();
    this._waterSrc = waterSrc;
    this._waterGain = waterGain;
  }

  /** @returns {boolean} */
  _canPlay() {
    return !!(this.ctx && this.masterGain && !this.muted && !this.pageHidden && this.ctx.state === 'running');
  }

  /**
   * Mute or unmute audio. Actually suspends `AudioContext` and stops BGM timers when muted.
   * @param {boolean} muted
   */
  setMuted(muted) {
    const next = !!muted;
    if (this.muted === next) return;
    this.muted = next;
    this._syncPowerState();
  }

  /**
   * Pause/resume audio on `document.visibilitychange`. Suspends `AudioContext` when hidden.
   * @param {boolean} hidden
   */
  setPageHidden(hidden) {
    const next = !!hidden;
    if (this.pageHidden === next) return;
    this.pageHidden = next;
    this._syncPowerState();
  }

  _syncPowerState() {
    const shouldSleep = this.muted || this.pageHidden;
    if (shouldSleep) {
      this._stopScheduler();
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        if (this.masterGain) {
          this.masterGain.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.06);
        }
      }
      this._applyAmbientTargets();
      if (this.mode === 'town' || this.mode === 'boss') {
        this._startScheduler();
      }
    }
  }

  /**
   * Cleanly switch audio mode between `'town'`, `'boss'`, and `'silent'`.
   * Stops any previous BGM timer before starting the new mode.
   *
   * @param {AudioMode} mode
   * @param {Partial<FloorAudioSpec> & { zone?: 'town' | 'plains', bossPhase?: number }} [opts]
   */
  enterMode(mode, opts = {}) {
    this.configure(opts);
    if (opts.zone === 'town' || opts.zone === 'plains') {
      this.townZone = opts.zone;
    }
    if (typeof opts.bossPhase === 'number') {
      this.bossPhase = opts.bossPhase;
    }

    this._stopScheduler();
    this.mode = mode;
    this._step = 0;

    if (mode !== 'silent') {
      this.init();
    }

    this._applyAmbientTargets();
    if (!this.muted && !this.pageHidden && (mode === 'town' || mode === 'boss')) {
      this._startScheduler();
    }
  }

  /**
   * Crossfade Town Safe-Area vs Emerald Plains ambience.
   * @param {'town' | 'plains'} zone
   */
  setZone(zone) {
    if (this.townZone === zone) return;
    this.townZone = zone;
    this._applyAmbientTargets();
  }

  /**
   * Proximity-throttled fountain trickle gain update (only updates on delta > 0.015 or > 100ms).
   * @param {number} norm
   */
  setFountainProximity(norm) {
    const clamped = Math.max(0, Math.min(1, norm));
    this._fountainProx = clamped;
    if (this.mode !== 'town' || !this._waterGain || !this.ctx || this.muted || this.pageHidden) {
      return;
    }
    const nowMs = performance.now();
    if (
      Math.abs(clamped - this._lastAppliedFountainProx) <= 0.015 &&
      nowMs - this._lastFountainUpdateMs < 100
    ) {
      return;
    }
    this._lastAppliedFountainProx = clamped;
    this._lastFountainUpdateMs = nowMs;
    this._waterGain.gain.setTargetAtTime(clamped * 0.065, this.ctx.currentTime, 0.25);
  }

  /**
   * Set Boss encounter phase (`1` or `2`).
   * @param {number} phase
   */
  setBossPhase(phase) {
    this.bossPhase = phase >= 2 ? 2 : 1;
  }

  /** @param {number} phase */
  setPhase(phase) {
    this.setBossPhase(phase);
  }

  _applyAmbientTargets() {
    if (!this.ctx || !this._windGain || !this._waterGain) return;
    const t = this.ctx.currentTime;
    if (this.mode === 'town' && !this.muted && !this.pageHidden) {
      const windLvl = this.townZone === 'plains' ? 0.095 : 0.026;
      this._windGain.gain.setTargetAtTime(windLvl, t, 0.45);
      this._waterGain.gain.setTargetAtTime(this._fountainProx * 0.065, t, 0.35);
      this._lastAppliedFountainProx = this._fountainProx;
      this._lastFountainUpdateMs = performance.now();
    } else {
      this._windGain.gain.setTargetAtTime(0.0, t, 0.2);
      this._waterGain.gain.setTargetAtTime(0.0, t, 0.2);
    }
  }

  _stopScheduler() {
    this._bgmActive = false;
    if (this._bgmTimer !== null) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _startScheduler() {
    if (this._bgmActive || !this.ctx) return;
    this._bgmActive = true;

    const tick = () => {
      if (!this._bgmActive) return;
      if (this.muted || this.pageHidden || this.mode === 'silent') {
        this._stopScheduler();
        return;
      }

      if (this._canPlay()) {
        if (this.mode === 'town') {
          this._playTownBeat();
        } else if (this.mode === 'boss') {
          this._playBossBeat();
        }
      }
      this._step++;

      let intervalMs = 520;
      if (this.mode === 'town') {
        const bpm = this.townZone === 'plains' ? this.plainsBpm : this.townBpm;
        // Eighth-note pastoral harp pulse (clamped sensibly around ~420-620ms)
        intervalMs = Math.max(300, Math.round(60000 / bpm));
      } else if (this.mode === 'boss') {
        const baseBpm = this.bossBpm || 140;
        const effectiveBpm = this.bossPhase === 2 ? baseBpm * 1.18 : baseBpm;
        // Sixteenth-note driving percussion/string pulse (~180-245ms)
        intervalMs = Math.max(160, Math.round(30000 / effectiveBpm));
      }
      this._bgmTimer = setTimeout(tick, intervalMs);
    };

    tick();
  }

  _playTownBeat() {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const note = TOWN_HARP_NOTES[this._step % TOWN_HARP_NOTES.length];

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(note, t);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, t);
    lp.frequency.exponentialRampToValueAtTime(520, t + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(this.townZone === 'town' ? 0.048 : 0.026, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0006, t + 0.92);
    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.95);

    if (this._step % 4 === 0) {
      const padFreq = this.townZone === 'plains'
        ? PLAINS_LEAD_NOTES[(this._step >> 2) % PLAINS_LEAD_NOTES.length] * 0.5
        : (this._step % 16 < 8 ? 146.83 : 123.47);
      const pad = this.ctx.createOscillator();
      pad.type = 'sine';
      pad.frequency.setValueAtTime(padFreq, t);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.001, t);
      pg.gain.linearRampToValueAtTime(this.townZone === 'plains' ? 0.055 : 0.032, t + 0.45);
      pg.gain.exponentialRampToValueAtTime(0.0008, t + 2.3);
      pad.connect(pg).connect(this.masterGain);
      pad.start(t);
      pad.stop(t + 2.35);
    }
  }

  _playBossBeat() {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const seq = this.bossPhase === 2 ? BOSS_BASS_P2 : BOSS_BASS_P1;
    const freq = seq[this._step % seq.length];

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(this.bossPhase === 2 ? 420 : 280, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);

    if (this.bossPhase === 2 && this._step % 4 === 0) {
      const lead = this.ctx.createOscillator();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(freq * 4, t);
      const lg = this.ctx.createGain();
      lg.gain.setValueAtTime(0.045, t);
      lg.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      lead.connect(lg).connect(this.masterGain);
      lead.start(t);
      lead.stop(t + 0.34);
    }
  }

  /* =========================================================
   * TOWN, EXPLORATION & UI SFX
   * ========================================================= */

  playLinkStart() {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted || this.pageHidden) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const st = t + idx * 0.085;
      osc.frequency.setValueAtTime(freq, st);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, st);
      g.gain.linearRampToValueAtTime(0.11 / (1 + idx * 0.14), st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, st + 0.85);

      osc.connect(g).connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.9);
    });
  }

  playTeleportArrive() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const chord = [293.66, 440.0, 587.33, 739.99, 1174.66];
    chord.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065 / (1 + i * 0.18), t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 2.4);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 2.45);
    });
  }

  /**
   * Subtle procedural footstep reusing pre-baked white-noise buffer (0 GC).
   * @param {'cobble' | 'grass'} [surface='cobble']
   */
  playFootstep(surface = 'cobble') {
    if (!this._canPlay() || !this._whiteNoiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._whiteNoiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const isGrass = surface === 'grass';
    filter.frequency.setValueAtTime(isGrass ? 1100 + Math.random() * 250 : 620 + Math.random() * 140, t);
    filter.Q.value = isGrass ? 1.2 : 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isGrass ? 0.032 : 0.045, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (isGrass ? 0.075 : 0.055));

    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t, Math.random() * 0.15, 0.08);
  }

  playNpcChime() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    [880, 1318.5].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const st = t + idx * 0.06;
      osc.frequency.setValueAtTime(f, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075, st);
      g.gain.exponentialRampToValueAtTime(0.0006, st + 0.24);
      osc.connect(g).connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.26);
    });
  }

  playNpcPing() {
    this.playNpcChime();
  }

  playGatePortal() {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted || this.pageHidden) return;
    const t = this.ctx.currentTime;
    // Deep bronze door groan + luminous portal harmonic shimmer
    const low = this.ctx.createOscillator();
    low.type = 'sawtooth';
    low.frequency.setValueAtTime(92, t);
    low.frequency.exponentialRampToValueAtTime(48, t + 0.65);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.22, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    low.connect(lp).connect(lg).connect(this.masterGain);
    low.start(t);
    low.stop(t + 0.72);

    [440, 659.25, 880, 1318.5].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const st = t + 0.08 + i * 0.06;
      osc.frequency.setValueAtTime(f, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.065, st + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0006, st + 0.85);
      osc.connect(g).connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.88);
    });
  }

  /* =========================================================
   * COMBAT & BOSS ENCOUNTER SFX
   * ========================================================= */

  /**
   * Blade air whoosh using pre-baked white noise buffer (0 B/swing GC).
   * @param {boolean} [heavy=false]
   */
  playSlash(heavy = false) {
    if (!this._canPlay() || !this._whiteNoiseBuf) return;
    const t = this.ctx.currentTime;
    const dur = heavy ? 0.24 : 0.14;

    const src = this.ctx.createBufferSource();
    src.buffer = this._whiteNoiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 1400 : 2100, t);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 380 : 620, t + dur);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.34 : 0.21, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(t, 0, dur);
  }

  playSkillCharge() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f * 0.85, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.22);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09 / (idx + 1), t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /**
   * @param {boolean} [heavy=false]
   */
  playHit(heavy = false) {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 190 : 140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.32 : 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = heavy ? 900 : 520;

    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playParry() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const partials = [1180, 1790, 2640, 3920];
    partials.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, t + 0.48);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);

      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  playParryClang() {
    this.playParry();
  }

  playBossTelegraph() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.26);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  playBossSlam() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.48);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.38, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    sub.connect(sg).connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 0.54);

    if (this._whiteNoiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._whiteNoiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(780, t);
      lp.frequency.exponentialRampToValueAtTime(160, t + 0.35);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.26, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      src.connect(lp).connect(ng).connect(this.masterGain);
      src.start(t, 0, 0.38);
    }
  }

  playDodge() {
    if (!this._canPlay() || !this._whiteNoiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._whiteNoiseBuf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(280, t + 0.16);
    bp.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);

    src.connect(bp).connect(g).connect(this.masterGain);
    src.start(t, 0.05, 0.18);
  }

  playHealCrystal() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((n, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n, t + i * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.13, t + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.45);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.46);
    });
  }

  playCrystalHeal() {
    this.playHealCrystal();
  }

  playSwitch() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(1040, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  playSwitchCue() {
    this.playSwitch();
  }

  playPhase2Unsheathe() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const boom = this.ctx.createOscillator();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(110, t);
    boom.frequency.exponentialRampToValueAtTime(36, t + 0.75);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.35, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    boom.connect(lp).connect(bg).connect(this.masterGain);
    boom.start(t);
    boom.stop(t + 0.82);

    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(2200, t + 0.25);
    ring.frequency.exponentialRampToValueAtTime(3400, t + 0.65);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, t + 0.25);
    rg.gain.linearRampToValueAtTime(0.14, t + 0.35);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
    ring.connect(rg).connect(this.masterGain);
    ring.start(t + 0.25);
    ring.stop(t + 1.0);
  }

  playPolygonShatter() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 14; i++) {
      const delay = i * 0.038 + Math.random() * 0.02;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const freq = 950 + Math.random() * 2400;
      osc.frequency.setValueAtTime(freq, t + delay);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + delay + 0.32);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, t + delay);
      g.gain.exponentialRampToValueAtTime(0.0008, t + delay + 0.34);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + delay);
      osc.stop(t + delay + 0.36);
    }
  }

  playVictoryFanfare() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const chord = [293.66, 369.99, 440.0, 587.33, 739.99];
    chord.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075 / (1 + idx * 0.15), t + 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 3.3);
    });
  }

  playVictoryChord() {
    this.playVictoryFanfare();
  }

  playDefeatTone() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const notes = [293.66, 261.63, 220.0, 146.83];
    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const st = t + idx * 0.18;
      osc.frequency.setValueAtTime(f, st);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.07, st + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 1.1);
      osc.connect(lp).connect(g).connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 1.15);
    });
  }

  dispose() {
    this._stopScheduler();
    try {
      if (this._windSrc) this._windSrc.stop();
      if (this._waterSrc) this._waterSrc.stop();
    } catch {
      // Already stopped.
    }
    this._windSrc = null;
    this._waterSrc = null;
    this._windGain = null;
    this._waterGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.compressor = null;
  }
}
