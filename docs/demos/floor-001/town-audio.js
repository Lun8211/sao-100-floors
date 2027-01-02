/**
 * SAO 100 Floors — Floor 001 Spatial Web Audio & Adaptive BGM Engine
 * Combines compressed Ogg Vorbis zone/combat themes (with equal-power crossfades)
 * and Web Audio API spatial ambience & UI SFX:
 * - Safe Area (Town of Beginnings / Black Iron Palace): `floor-001-town-beginnings.ogg`
 * - Outer Field (Emerald Plains): `floor-001-emerald-plains.ogg`
 * - Field Monster Combat (loaded on the first fight): `floor-001-field-combat.ogg`
 * - Fallback procedural D-major harp + wind/water loops if audio streaming fails
 */

import { BgmCrossfader } from '../../shared/audio/bgm-player.js?v=2';
import { Floor001SfxBank } from './sfx-bank.js?v=2';

const STEP_GROUPS = {
  cobble: ['step_cobble_01', 'step_cobble_02', 'step_cobble_03'],
  marble: ['step_marble_01', 'step_marble_02', 'step_marble_03'],
  bridge: ['step_bridge_01', 'step_bridge_02', 'step_bridge_03'],
  grass: ['step_grass_01', 'step_grass_02', 'step_grass_03'],
  water: ['step_water_01', 'step_water_02'],
  snow: ['step_snow_01', 'step_snow_02', 'step_snow_03'],
};

const STEP_GAINS = {
  cobble: 0.42,
  marble: 0.38,
  bridge: 0.42,
  grass: 0.34,
  water: 0.46,
  snow: 0.42,
};

const TOWN_TRACKS = { town: './audio/floor-001-town-beginnings.ogg', christmas: './audio/bgm-christmas.ogg' };

export class TownAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.running = false;
    this.ambienceStarted = false;
    this.christmasMode = false;
    this.zone = 'town'; // 'town' | 'plains'
    this.inCombat = false;
    this.fountainProx = 0.3;
    this.bgmTimer = null;
    this._combatTimer = null;
    this.step = 0;
    this.windGain = null;
    this.waterGain = null;
    this.sfx = new Floor001SfxBank();
    this.bgm = new BgmCrossfader({
      tracks: {
        ...TOWN_TRACKS,
        plains: './audio/floor-001-emerald-plains.ogg',
      },
      baseVolumes: {
        town: 0.44,
        christmas: 0.44,
        plains: 0.48,
        combat: 0.52,
      },
      fadeInMs: 1800,
      fadeOutMs: 1400,
      onFallback: () => this._startProceduralBgmFallback(),
    });
  }

  setChristmasMode(flag) {
    this.christmasMode = !!flag;
    // 解鎖播放時，清單上的每一首都會整首下載。只留這一趟會聽到的城鎮曲。
    Object.assign(this.bgm.trackUrls, TOWN_TRACKS);
    delete this.bgm.trackUrls[this.christmasMode ? 'town' : 'christmas'];
    if (this.christmasMode && this.ctx) {
      this.sfx.preloadGroup('christmas');
    }
    if (this.ambienceStarted && !this.inCombat && this.zone === 'town') {
      this.bgm.play(this._trackForZone(), { fadeInMs: 1800, fadeOutMs: 1400 });
    }
  }

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.effects = this.ctx.createGain();
        this.ambient = this.ctx.createGain();
        this.effects.connect(this.ctx.destination);
        this.ambient.connect(this.ctx.destination);
        this.setLevels();
        this._setupAmbientLoops();
      }
    }
    if (this.ctx) {
      this.sfx.attach(this.ctx, this.effects);
      this.sfx.preloadGroup('ui');
      this.sfx.preloadGroup('world');
      if (this.christmasMode) this.sfx.preloadGroup('christmas');
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }
    this.bgm.unlock();
  }

  setLevels(effects = this.effectLevel ?? 0.7, ambient = this.ambientLevel ?? 0.8) {
    this.effectLevel = effects;
    this.ambientLevel = ambient;
    this.bgm.setMasterVolume(ambient);
    if (!this.ctx) return;
    this.effects.gain.setTargetAtTime(this.muted ? 0 : effects, this.ctx.currentTime, 0.025);
    this.ambient.gain.setTargetAtTime(this.muted ? 0 : ambient, this.ctx.currentTime, 0.025);
  }

  setMuted(flag) {
    this.muted = !!flag;
    this.bgm.setMuted(this.muted, 240);
    this.setLevels();
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(this.muted ? 0 : (this.zone === 'plains' ? 0.085 : 0.02), this.ctx.currentTime, 0.25);
    }
    if (this.waterGain && this.ctx) {
      this.waterGain.gain.setTargetAtTime(this.muted ? 0 : this.fountainProx * 0.065, this.ctx.currentTime, 0.2);
    }
  }

  _clearCombatTimer() {
    if (this._combatTimer) {
      clearTimeout(this._combatTimer);
      this._combatTimer = null;
    }
  }

  _trackForZone(zone = this.zone) {
    if (zone === 'plains') return 'plains';
    return this.christmasMode ? 'christmas' : 'town';
  }

  setZone(zone) {
    const normalized = zone === 'plains' ? 'plains' : 'town';
    const zoneChanged = this.zone !== normalized;
    this.zone = normalized;

    // Entering Town Safe Zone ends wild combat music immediately and crossfades back to town theme.
    if (normalized === 'town' && this.inCombat) {
      this.inCombat = false;
      this._clearCombatTimer();
    }

    if (this.windGain && this.ctx && !this.muted) {
      this.windGain.gain.setTargetAtTime(normalized === 'plains' ? 0.085 : 0.02, this.ctx.currentTime, 0.6);
    }

    const trackId = this._trackForZone(normalized);
    if (this.ambienceStarted && !this.inCombat && (zoneChanged || this.bgm.activeId !== trackId)) {
      this.bgm.play(trackId, { fadeInMs: 1800, fadeOutMs: 1400 });
    }
  }

  /**
   * Crossfades to Emerald Plains monster/combat BGM (`floor-001-field-combat.ogg`)
   * and restores the ambient zone track cleanly after inactivity.
   */
  enterCombat(durationMs = 18000) {
    this.init();
    this.ambienceStarted = true;
    this.inCombat = true;
    this.bgm.trackUrls.combat = './audio/floor-001-field-combat.ogg';   // 真的開打才下載
    this._clearCombatTimer();
    this.bgm.play('combat', { fadeInMs: 900, fadeOutMs: 1100 });
    if (durationMs > 0) {
      this._combatTimer = setTimeout(() => {
        this.exitCombat({ fadeInMs: 1800, fadeOutMs: 1600 });
      }, durationMs);
    }
  }

  exitCombat({ fadeInMs = 1800, fadeOutMs = 1500 } = {}) {
    this._clearCombatTimer();
    if (!this.inCombat) return;
    this.inCombat = false;
    if (this.ambienceStarted) {
      this.bgm.play(this._trackForZone(), { fadeInMs, fadeOutMs });
    }
  }

  fadeOutBgm(fadeMs = 450) {
    this._clearCombatTimer();
    this.bgm.stop({ fadeMs });
  }

  playFieldSlash() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const dur = 0.22;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.4);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, t);
    bp.frequency.exponentialRampToValueAtTime(420, t + dur);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp).connect(g).connect(this.effects);
    src.start(t);
  }

  playFootstep(surface = 'cobble', { sprint = false, pan = 0 } = {}) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const keys = STEP_GROUPS[surface] || STEP_GROUPS.cobble;
    const baseGain = STEP_GAINS[surface] ?? 0.40;
    this.sfx.play(keys, {
      gain: baseGain * (sprint ? 1.24 : 1.0),
      rate: sprint ? 1.08 : 0.98,
      rateJitter: 0.045,
      pan,
      minIntervalMs: sprint ? 160 : 210,
      groupTag: `step_${surface}`,
    });
  }

  playJump() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    this.sfx.play('jump_whoosh', { gain: 0.44, rateJitter: 0.04, minIntervalMs: 180 });
  }

  playLand(surface = 'cobble', impactSpeed = 5.0) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const gain = Math.max(0.34, Math.min(0.72, 0.25 + impactSpeed * 0.065));
    const key = surface === 'grass' || surface === 'snow' ? 'land_grass' : 'land_stone';
    this.sfx.play(key, { gain, rateJitter: 0.035, minIntervalMs: 120 });
    if (surface === 'water') {
      this.sfx.play(STEP_GROUPS.water, { gain: gain * 0.72, rateJitter: 0.05, groupTag: 'step_water_land' });
    } else if (surface === 'snow') {
      this.sfx.play(STEP_GROUPS.snow, { gain: gain * 0.68, rateJitter: 0.05, groupTag: 'step_snow_land' });
    }
  }

  playEquipWeapon() {
    this.init();
    if (!this.ctx || this.muted) return;
    if (!this.sfx.play('equip_weapon', { gain: 0.60, rateJitter: 0.025 })) {
      this.playNpcPing();
    }
  }

  playTeleportSeal() {
    this.init();
    if (!this.ctx || this.muted) return;
    if (!this.sfx.play('teleport_seal', { gain: 0.56, rateJitter: 0.02 })) {
      this.playNpcPing();
    }
  }

  playSkillSlash(slotIndex = 0) {
    this.init();
    if (!this.ctx || this.muted) return;
    const key = `skill_slash_${(Math.abs(slotIndex | 0) % 3) + 1}`;
    if (!this.sfx.play(key, { gain: 0.56, rateJitter: 0.03 })) {
      this.playFieldSlash();
    }
  }

  setFountainProximity(p) {
    this.fountainProx = Math.max(0, Math.min(1, p));
    if (this.waterGain && this.ctx && !this.muted) {
      this.waterGain.gain.setTargetAtTime(this.fountainProx * 0.065, this.ctx.currentTime, 0.25);
    }
  }

  _setupAmbientLoops() {
    // 2-second seamless noise buffer for wind & fountain water
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      ch[i] = last * 3.2;
    }

    // Wind Loop (low-mid sweeping pastoral breeze)
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.001;
    windSrc.connect(windFilter).connect(this.windGain).connect(this.ambient);
    windSrc.start();

    // Fountain Water Trickle (high sparkly bandpass)
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = buf;
    waterSrc.loop = true;
    const waterFilter = this.ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 1850;
    waterFilter.Q.value = 2.4;
    this.waterGain = this.ctx.createGain();
    this.waterGain.gain.value = 0.001;
    waterSrc.connect(waterFilter).connect(this.waterGain).connect(this.ambient);
    waterSrc.start();
  }

  playLinkStart() {
    this.init();
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Crystalline NerveGear ascending neural chime + harmonic rush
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

      osc.connect(g).connect(this.effects);
      osc.start(st);
      osc.stop(st + 0.9);
    });
  }

  playTeleportArrive() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const chord = [293.66, 440.0, 587.33, 739.99, 1174.66]; // Luminous D Major 9
    chord.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065 / (1 + i * 0.18), t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 2.4);
      osc.connect(g).connect(this.effects);
      osc.start(t);
      osc.stop(t + 2.45);
    });
  }

  playNpcPing() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [880, 1318.5].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const st = t + idx * 0.06;
      osc.frequency.setValueAtTime(f, st);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075, st);
      g.gain.exponentialRampToValueAtTime(0.0006, st + 0.24);
      osc.connect(g).connect(this.effects);
      osc.start(st);
      osc.stop(st + 0.26);
    });
  }

  /**
   * Canon Episode 1 Town of Beginnings Cathedral Bell synthesis (inharmonic bronze partials!)
   * omen = false -> sunlit distant chime on arrival; omen = true -> deep Episode 1 Kayaba toll!
   */
  playCathedralBell(omen = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = omen ? 98.0 : 293.66; // Deep G2 omen toll vs sunlit D4 town bell
    const partials = [
      { mult: 1.0,  amp: omen ? 0.14 : 0.075, dur: omen ? 4.8 : 3.2 },
      { mult: 2.0,  amp: omen ? 0.09 : 0.050, dur: omen ? 3.8 : 2.6 },
      { mult: 2.4,  amp: omen ? 0.065 : 0.032, dur: omen ? 3.1 : 2.0 },
      { mult: 3.0,  amp: omen ? 0.045 : 0.022, dur: omen ? 2.4 : 1.5 },
      { mult: 4.18, amp: omen ? 0.030 : 0.015, dur: omen ? 1.8 : 1.1 }
    ];
    partials.forEach(p => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * p.mult, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(p.amp, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0004, t + p.dur);
      osc.connect(g).connect(this.effects);
      osc.start(t);
      osc.stop(t + p.dur + 0.05);
    });
  }

  startAmbience() {
    this.init();
    this.ambienceStarted = true;

    if (this.ctx && !this.muted) {
      this.windGain?.gain.setTargetAtTime(this.zone === 'plains' ? 0.085 : 0.02, this.ctx.currentTime, 0.4);
      this.waterGain?.gain.setTargetAtTime(this.fountainProx * 0.065, this.ctx.currentTime, 0.4);
    }

    const target = this.inCombat ? 'combat' : this._trackForZone();
    if (!this.bgm.play(target, { fadeInMs: 2200, fadeOutMs: 1200 })) {
      this._startProceduralBgmFallback();
    }
  }

  _startProceduralBgmFallback() {
    if (this.running || !this.ctx) return;
    this.running = true;

    // Gentle SAO Aincrad Pastoral Harp & String Motifs (D Major / B Minor)
    const townHarp = [293.66, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 369.99,
                      246.94, 369.99, 440.0, 493.88, 587.33, 493.88, 440.0, 369.99];
    const plainsLead = [587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 440.0];

    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const note = townHarp[this.step % townHarp.length];

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(520, t + 0.85);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(this.zone === 'town' ? 0.048 : 0.026, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.92);
      osc.connect(lp).connect(g).connect(this.ambient);
      osc.start(t);
      osc.stop(t + 0.95);

      if (this.step % 4 === 0) {
        const padFreq = this.zone === 'plains'
          ? plainsLead[(this.step / 4) % plainsLead.length] * 0.5
          : (this.step % 16 < 8 ? 146.83 : 123.47);
        const pad = this.ctx.createOscillator();
        pad.type = 'sine';
        pad.frequency.setValueAtTime(padFreq, t);
        const pg = this.ctx.createGain();
        pg.gain.setValueAtTime(0.001, t);
        pg.gain.linearRampToValueAtTime(this.zone === 'plains' ? 0.055 : 0.032, t + 0.45);
        pg.gain.exponentialRampToValueAtTime(0.0008, t + 2.3);
        pad.connect(pg).connect(this.ambient);
        pad.start(t);
        pad.stop(t + 2.35);
      }

      this.step++;
    }, 520);
  }
}
