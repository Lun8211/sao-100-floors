// 王戰使用原創管弦曲，城裡、高原、夜裡和塔裡用錄好的四首（band.js）。音效、戰鬥曲、起始畫面與載不到錄音時的備援由 Web Audio 合成。
import {Score} from './score.js';
import {Band} from './band.js';
import { clamp, lerp } from './util.js';
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export class Sound {
  constructor(vol) { this.vol = vol; this.ok = false; this.mode = null; this.heat = 0; }
  unlock() {
    if (this.ok) { this.ac.state !== 'running' && this.ac.resume?.(); return; } const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
    try { const ac = this.ac = new AC(); this.master = ac.createGain(); const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 4; this.master.connect(cp).connect(ac.destination); this.sfx = ac.createGain(); this.mus = ac.createGain(); this.score=new Score(ac,this.mus); this.band=new Band(ac,this.mus,()=>this.lite); this.amb = ac.createGain(); [this.sfx, this.mus, this.amb].forEach(g => g.connect(this.master)); this.setVol();
      const n = ac.sampleRate * 2, nb = this.nb = ac.createBuffer(1, n, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const L = ac.sampleRate * 2.4, ir = ac.createBuffer(2, L, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < L; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); } this.rv = ac.createConvolver(); this.rv.buffer = ir; const rg = this.rg = ac.createGain(); rg.gain.value = .32; this.rv.connect(rg).connect(this.master); this.send = ac.createGain(); this.send.gain.value = .5; this.send.connect(this.rv); this.mus.connect(this.send);
      const w = ac.createBufferSource(); w.buffer = nb; w.loop = true; const f = this.wf = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .7; const g = this.wg = ac.createGain(); g.gain.value = .05; w.connect(f).connect(g).connect(this.amb); w.start(); { const a = ac.createBiquadFilter(), b = ac.createBiquadFilter(), r = this.rainG = ac.createGain(); a.type = 'highpass'; a.frequency.value = 1900; b.type = 'lowpass'; b.frequency.value = 7200; r.gain.value = 0; w.connect(a).connect(b).connect(r).connect(this.amb); }
      // 鋼索的低鳴：風越大越響
      const h = this.hg = ac.createGain(); h.gain.value = 0; h.connect(this.amb); for (const [fr, a] of [[58, .5], [87.4, .3], [116.8, .22], [175.6, .08]]) { const o = ac.createOscillator(), q = ac.createGain(); o.type = 'sine'; o.frequency.value = fr; q.gain.value = a; o.connect(q).connect(h); o.start(); } this.ok = true; this.next = ac.currentTime + .2; this.step = 0; ac.resume?.(); } catch (e) { this.ok = false; }
  }
  setVol(v) { if (v) Object.assign(this.vol, v); if (!this.master) return; this.master.gain.value = this.vol.on ? .9 : 0; this.sfx.gain.value = this.vol.sfx; this.mus.gain.value = this.vol.mus * .55; this.amb.gain.value = this.vol.sfx; }
  pause(p) { if (!this.ok) return; p ? this.ac.suspend?.() : this.ac.resume?.(); }
  // 雜訊與音調基本單位
  nz(t, d, f0, f1, q, g, type = 'bandpass', pan = 0, out = this.bus || this.sfx) { const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.nb; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(.012, d * .2)); a.gain.exponentialRampToValueAtTime(.0001, t + d); let n = s.connect(f).connect(a); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(out); s.start(t, Math.random()); s.stop(t + d + .02); return a; }
  tn(t, d, f0, f1, g, type = 'sine', pan = 0, out = this.bus || this.sfx, at = .004, rev = 0) { const ac = this.ac, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + d); const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + at); a.gain.exponentialRampToValueAtTime(.0001, t + d); let n = o.connect(a); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(out); if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r).connect(this.rv); } o.start(t); o.stop(t + d + .03); }
  at(p) { // 依世界座標算聲相與衰減
    if (!p || !this.ear) return [0, 1]; const dx = p.x - this.ear.x, dz = p.z - this.ear.z, d = Math.hypot(dx, dz); return [clamp((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / Math.max(4, d) * -.8, -1, 1), 1 / (1 + d * d / 260)]; }
  play(n, p, v = 1) {
    if (p && !Number.isFinite(p.x + p.z)) p = null; // 座標缺一個就不定位，聲音出錯不能讓任務停下來
    if (!this.ok || !this.vol.on || this.ac.state !== 'running') return; const ac = this.ac, t = ac.currentTime + .002, [, k0] = this.at(p), k = k0 * v, r = Math.random, pan = 0; if (k < .015) return; let B = this.sfx; if (p && this.ear && ac.createPanner) { const e = this.ear, dx = p.x - e.x, dz = p.z - e.z, d = Math.max(1.6, Math.hypot(dx, dz)), c = Math.cos(e.yaw), q = Math.sin(e.yaw), n = ac.createPanner(); n.panningModel = this.lite ? 'equalpower' : 'HRTF'; n.rolloffFactor = 0; const X = -(dx * c - dz * q) / d, Z = -(dx * q + dz * c) / d; n.positionX ? (n.positionX.value = X * 2, n.positionY.value = 0, n.positionZ.value = Z * 2) : n.setPosition(X * 2, 0, Z * 2); n.connect(this.sfx); B = n; } this.bus = B; // 以真實座標定位
    switch (n) {
      case 'soil': this.nz(t, .10, 520 + r() * 260, 240, .8, .20 * k); this.nz(t + .02, .06, 1900, 1100, 1.2, .04 * k); break;
      case 'rye': this.nz(t, .16, 3400 + r() * 1200, 1700, .9, .12 * k); this.nz(t + .02, .09, 560, 260, .8, .13 * k); break;
      case 'pawl': this.nz(t, .025, 3600, 2200, 3, .30 * k); this.tn(t, .07, 1180 + r() * 60, 900, .10 * k, 'square', 0, B, .001, .5); this.tn(t, .09, 240, 170, .14 * k, 'triangle'); break;
      case 'clack': this.nz(t, .05, 2600, 900, 1.4, .5 * k); this.tn(t, .30, 210, 96, .55 * k, 'triangle', 0, B, .002, .8); this.tn(t, .55, 742, 720, .13 * k, 'sine', 0, B, .001, 1); this.tn(t + .05, .4, 1113, 1090, .06 * k, 'sine', 0, B, .001, 1); break;
      case 'hopper': this.tn(t, .42, 118, 46, .62 * k, 'triangle', 0, B, .003, .5); this.nz(t, .10, 900, 340, 1, .34 * k); this.nz(t + .04, .75, 2600, 900, .6, .20 * k); this.tn(t + .03, .3, 310, 240, .12 * k, 'square'); break;
      case 'sack': this.nz(t, .16, 700, 240, .7, .34 * k, 'lowpass'); this.tn(t, .15, 120, 58, .30 * k, 'sine'); this.nz(t + .03, .22, 4200, 2400, .7, .07 * k); break;
      case 'net': this.nz(t, .5, 900, 300, .8, .35 * k); for (let i = 0; i < 6; i++) this.tn(t + i * .05, .14, 200 - i * 14, 90, .13 * k, 'triangle'); break;
      case 'chirp': { const f = 3300 + r() * 1300, n = 1 + (r() * 3 | 0); for (let i = 0; i < n; i++) this.tn(t + i * .09, .06, f * (1 + r() * .1), f * .8, .045 * k, 'sine', 0, B, .006, .2); break; }
      case 'flap': for (let i = 0; i < 6; i++) this.nz(t + i * .055 + r() * .02, .05, 900 + r() * 500, 400, .9, .12 * k); break;
      case 'gust': this.nz(t, 3.2, 240, 780, .7, .30 * k); this.nz(t + .8, 2.6, 900, 1700, 1.6, .09 * k); break;
      case 'cable': this.tn(t, 1.6, 180 + r() * 90, 92, .05 * k, 'sawtooth', 0, B, .3, .9); this.nz(t, .9, 640, 420, 6, .10 * k); break;
      case 'taut': this.tn(t, 1.1, 96, 330, .26 * k, 'sawtooth', 0, B, .01, .9); this.tn(t + .03, 1.4, 1480, 1420, .12 * k, 'sine', 0, B, .001, 1); this.nz(t, .12, 5200, 1700, 1.5, .5 * k); break;
      case 'caw': for (let i = 0; i < 2; i++) { this.tn(t + i * .24, .17, 620 - i * 60, 380, .10 * k, 'sawtooth'); this.nz(t + i * .24, .16, 1500, 900, 2.4, .11 * k); } break;
      case 'chitter': for (let i = 0; i < 5; i++) this.tn(t + i * .055, .05, 1500 + r() * 600, 1000, .08 * k, 'square'); this.nz(t, .3, 1400, 900, 2, .10 * k); break;
      case 'chime': [1568, 2093, 2637].forEach((f, i) => this.tn(t + i * .16, 1.5 - i * .25, f, f * .999, .055 * k, 'sine', pan, B, .003, .9)); break;
      case 'bell': for (let j = 0; j < 3; j++) [392, 784, 1176, 1568].forEach((f, i) => this.tn(t + j * .85, 2.4 - i * .4, f, f * .998, .12 * k / (1 + i * .7), 'sine', 0, B, .003, 1)); break;
      case 'stone': this.nz(t, .055, 1500 + r() * 400, 700, 1.2, .15 * k, 'bandpass', pan); this.tn(t, .05, 190, 90, .08 * k, 'sine', pan); break;
      case 'wood': this.tn(t, .09, 170 + r() * 40, 90, .2 * k, 'triangle', pan); this.nz(t, .05, 800, 400, 1, .08 * k, 'bandpass', pan); break;
      case 'iron': this.tn(t, .12, 520 + r() * 120, 380, .06 * k, 'square', pan); this.nz(t, .05, 2200, 900, 1, .08 * k, 'bandpass', pan); break;
      case 'swing': this.nz(t, .20, 700 + r() * 200, 3200, 1.4, .24 * k, 'bandpass', pan); break;
      case 'swing2': this.nz(t, .34, 400, 3800, 1.1, .34 * k, 'bandpass', pan); this.tn(t, .3, 220, 700, .06 * k, 'sawtooth', pan); break;
      case 'hit': this.nz(t, .10, 3200, 500, .8, .42 * k, 'bandpass', pan); this.tn(t, .14, 190, 55, .42 * k, 'sine', pan); this.tn(t, .09, 1900 + r() * 700, 1300, .07 * k, 'triangle', pan, B, .002, .4); break;
      case 'crit': this.nz(t, .2, 4200, 400, .7, .55 * k, 'bandpass', pan); this.tn(t, .3, 150, 38, .6 * k, 'sine', pan); [2093, 3136, 4186].forEach((f, i) => this.tn(t + i * .012, .35, f, f * .98, .07 * k, 'sine', pan, B, .002, .8)); break;
      case 'glint': [2350, 3520, 4700].forEach((f, i) => this.tn(t + i * .012, .26 - i * .05, f, f * 1.01, .075 * k / (1 + i * .5), 'sine', pan, B, .001, .5)); break;
      case 'glintr': this.tn(t, .24, 420, 300, .12 * k, 'sawtooth', pan, B, .003, .4); this.tn(t, .20, 633, 450, .07 * k, 'triangle', pan, B, .003, .4); break;
      case 'clang': [1180, 1770, 2660, 3990].forEach((f, i) => this.tn(t, .5 - i * .08, f * (1 + r() * .01), f * .985, .13 * k / (1 + i * .5), i ? 'sine' : 'triangle', pan, B, .001, .9)); this.nz(t, .05, 6000, 2500, 1, .3 * k, 'highpass', pan); break;
      case 'hurt': this.tn(t, .22, 240, 75, .4 * k, 'sawtooth', pan); this.nz(t, .16, 900, 260, .7, .36 * k, 'lowpass', pan); break;
      case 'roll': this.nz(t, .3, 420, 900, .7, .2 * k, 'bandpass', pan); break;
      case 'skill': [523, 784, 1046, 1568].forEach((f, i) => this.tn(t + i * .035, .4, f, f * 1.01, .07 * k, 'triangle', pan, B, .01, .8)); break;
      case 'slam': this.tn(t, .55, 95, 26, .85 * k, 'sine', pan); this.nz(t, .4, 700, 90, .6, .6 * k, 'lowpass', pan); this.nz(t + .02, .3, 4200, 1500, .8, .2 * k, 'bandpass', pan); break;
      case 'crack': for (let i = 0; i < 4; i++) this.nz(t + i * .03 + r() * .03, .06, 5200 - i * 600, 1600, 2.2, .3 * k, 'bandpass', pan); this.boom(t, .5 * k, pan); break;
      case 'creak': this.nz(t, .05, 3600 + r() * 1500, 2000, 3, .17 * k, 'bandpass', pan); this.tn(t, .22, 1500 + r() * 800, 260, .05 * k, 'sine', pan, B, .002, .7); break;
      case 'break': for (let i = 0; i < 9; i++) this.nz(t + r() * .22, .12, 6000 * r() + 1500, 900, 2, .34 * k, 'bandpass', pan); this.tn(t, .5, 120, 32, .7 * k, 'sine', pan); this.nz(t + .12, .8, 700, 240, .6, .42 * k, 'lowpass', pan); break;
      case 'jar': for (let i = 0; i < 7; i++) { this.nz(t + r() * .16, .05, 5200 + r() * 2600, 2600, 2.4, .22 * k); this.tn(t + r() * .14, .10, 1500 + r() * 1700, 1100, .06 * k, 'triangle', 0, B, .001, .3); } this.nz(t, .06, 1500, 500, 1, .4 * k); break;
      case 'timber': for (let i = 0; i < 5; i++) this.nz(t + i * .022 + r() * .03, .06, 2600 - i * 300, 800, 1.8, .34 * k); this.tn(t, .20, 175, 68, .42 * k, 'triangle'); this.nz(t + .07, .26, 1100, 380, .7, .15 * k); break;
      case 'boom': this.boom(t, .8 * k, pan); break;
      case 'growl': this.tn(t, .7, 95, 68, .3 * k, 'sawtooth', pan); this.nz(t, .7, 320, 220, 2, .24 * k, 'bandpass', pan); break;
      case 'yelp': this.tn(t, .2, 620, 330, .16 * k, 'triangle', pan); break;
      case 'click': for (let i = 0; i < 5; i++) this.nz(t + i * .045, .03, 2600, 1800, 3, .2 * k, 'bandpass', pan); break;
      case 'roar': this.tn(t, 1.9, 72, 41, .7 * k, 'sawtooth', pan, B, .12, .6); this.tn(t + .05, 1.7, 109, 58, .4 * k, 'square', pan, B, .15, .6); this.nz(t, 1.9, 520, 190, .9, .6 * k, 'bandpass', pan); break;
      case 'snort': this.nz(t, .38, 700, 260, 1, .4 * k, 'bandpass', pan); break;
      case 'chain': for (let i = 0; i < 9; i++) this.tn(t + i * .055 + r() * .02, .09, 900 + r() * 1500, 700, .07 * k, 'square', pan, B, .001, .3); break;
      case 'winch': for (let i = 0; i < 12; i++) { this.tn(t + i * .19, .1, 260 + (i % 2) * 60, 170, .16 * k, 'square', pan); this.nz(t + i * .19, .06, 1700, 800, 2, .18 * k, 'bandpass', pan); } break;
      case 'gate': this.nz(t, 2.4, 160, 90, .8, .55 * k, 'lowpass', pan); this.tn(t, 2.4, 58, 44, .4 * k, 'sawtooth', pan); for (let i = 0; i < 14; i++) this.tn(t + i * .16, .1, 500 + r() * 400, 300, .07 * k, 'square', pan); break;
      case 'hammer': this.tn(t, .35, 1500, 1460, .16 * k, 'triangle', pan, B, .001, .6); this.tn(t, .5, 2870, 2850, .07 * k, 'sine', pan, B, .001, .6); this.nz(t, .04, 5000, 2000, 1, .2 * k, 'bandpass', pan); break;
      case 'stake': this.tn(t, .3, 220, 80, .5 * k, 'triangle', pan); this.tn(t, .5, 1240, 1200, .12 * k, 'sine', pan, B, .001, .6); this.nz(t, .12, 3800, 900, 1, .3 * k, 'bandpass', pan); break;
      case 'ui': this.tn(t, .09, 880, 1320, .07 * v, 'sine', 0, B, .003, .3); break;
      case 'talk': this.tn(t, .045, 420 + r() * 160, 380, .035 * v, 'triangle'); break;
      case 'get': [784, 988, 1318].forEach((f, i) => this.tn(t + i * .07, .4, f, f, .10 * v, 'triangle', 0, B, .004, .6)); break;
      case 'quest': [523, 659, 784, 1046].forEach((f, i) => this.tn(t + i * .10, .7, f, f, .10 * v, 'triangle', 0, B, .006, .8)); break;
      case 'level': [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tn(t + i * .08, .9, f, f, .10 * v, 'triangle', 0, B, .006, .9)); break;
      case 'heal': [660, 880, 1100].forEach((f, i) => this.tn(t + i * .09, .5, f, f * 1.02, .08 * v, 'sine', 0, B, .02, .7)); break;
      case 'shatter': for (let i = 0; i < 22; i++) this.tn(t + r() * .5, .3 + r() * .5, 1800 + r() * 5200, 1500 + r() * 3000, .05 * k, 'sine', pan + r() - .5, B, .002, .8); this.nz(t, .5, 7000, 2600, .7, .3 * k, 'highpass', pan); break;
      case 'win': [[0, 60], [0, 67], [.0, 72], [.45, 64], [.45, 71], [.45, 76], [.9, 65], [.9, 72], [.9, 77], [1.5, 67], [1.5, 74], [1.5, 79], [1.5, 84]].forEach(([d, m]) => { this.tn(t + d, 2.6, mtof(m), mtof(m), .10, 'triangle', 0, B, .02, .9); this.tn(t + d, 2.2, mtof(m - 12), mtof(m - 12), .06, 'sawtooth', 0, B, .06, .5); }); break;
      case 'dead': [[0, 57], [.5, 53], [1.0, 50], [1.6, 45]].forEach(([d, m]) => this.tn(t + d, 1.8, mtof(m), mtof(m) * .99, .15, 'triangle', 0, B, .03, .9)); break;
    }
    this.bus = null;
  }
  boom(t, k, pan) { const f = 1500 + Math.random() * 900; this.tn(t, 1.1, f, 70, .11 * k, 'sine', pan, this.sfx, .002, 1); this.tn(t + .05, 1.3, f * .7, 48, .10 * k, 'sine', -pan, this.sfx, .002, 1); } // 遠處鋼索的迴響
  // 配樂：每拍排一次
  update(dt, mode, wind = .5, place = 'field', reelTime) {
    if (!this.ok || this.ac.state !== 'running') return; const ac = this.ac, now = ac.currentTime; this.wg.gain.setTargetAtTime(.02 + .10 * wind, now, .35); this.rainG?.gain.setTargetAtTime(.055 * (this.rain || 0), now, .8); this.hg.gain.setTargetAtTime(place === 'king' ? .02 : .012 + .05 * wind, now, .5); if (this.pl !== place) { this.pl = place; this.rg.gain.setTargetAtTime({ field: .20, under: .34, gallery: .46, king: .62 }[place] ?? .3, now, .4); } this.wf.frequency.setTargetAtTime(300 + 380 * wind + 160 * Math.sin(now * .37), now, .6);
    if(this.score.play(mode,reelTime)){mode='orchestra';this.band.stop(1);}else if(this.band.play(mode))mode='band';
    if (mode !== this.mode) {
      const fight = /boss|fight/.test(mode + this.mode), out = fight ? 1.1 : 2.4, into = fight ? .7 : 2.0; this.mode = mode; for (const v of this.voices ??= []) if (!v.end) { v.end = now + out; v.bus.gain.cancelScheduledValues(now); v.bus.gain.setTargetAtTime(0, now, out / 4); }
      if (SONG[mode]) { const bus = ac.createGain(); bus.gain.setValueAtTime(0, now); bus.gain.setTargetAtTime(1, now + .05, into / 4); bus.connect(this.mus); this.voices.push({ M: SONG[mode], step: 0, next: now + .15, bus, end: 0 }); }
    }
    for (const v of this.voices ??= []) { if (v.end && now > v.end) { if (now > v.end + 5) { v.bus.disconnect(); v.gone = true; } continue; } const sp = 60 / v.M.bpm / 2; if (v.next < now - .5) v.next = now + .05; this.song = v.bus; while (v.next < now + .22) { this.bar(v.M, v.step, v.next, sp); v.next += sp; v.step++; } } this.voices = this.voices.filter(v => !v.gone); this.song = null;
  }
  pluck(t, m, g, d = 1.4) { const f = mtof(m); this.tn(t, d, f, f, g, 'triangle', (m % 5 - 2) * .12, this.song, .004); this.tn(t, d * .45, f * 2.003, f * 2, g * .32, 'sine', (m % 5 - 2) * .12, this.song, .002); }
  pad(t, m, d, g, type = 'sawtooth') { const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(type === 'sawtooth' ? 900 : 700, t + d * .5); f.frequency.linearRampToValueAtTime(300, t + d); const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + d * .35); a.gain.linearRampToValueAtTime(0, t + d * 1.08); f.connect(a).connect(this.song); for (const x of [-.06, .05]) { const o = ac.createOscillator(); o.type = type; o.frequency.value = mtof(m + x); o.connect(f); o.start(t); o.stop(t + d * 1.1); } }
  bar(M, s, t, sp) {
    const n = M.len, i = s % (n * M.ch.length), c = M.ch[(i / n) | 0], b = i % n; if (b === 0) { c.forEach((m, q) => this.pad(t, m, sp * n, M.pg / (1 + q * .25), M.pt)); }
    const mel = M.mel[(s / n | 0) % M.mel.length][b]; if (mel != null) this.pluck(t, mel, M.mg, M.md); if (M.arp && b % M.arp === 0) this.pluck(t, c[(b / M.arp | 0) % c.length] + 12, M.mg * .4, .8);
    if (M.tick && M.tick[b % M.tick.length]) { const q = M.tick[b % M.tick.length]; this.nz(t, .03, q > 1 ? 2600 : 4200, 2200, 3, .05 * q, 'bandpass', q > 1 ? -.25 : .25, this.song); this.tn(t, .05, q > 1 ? 620 : 930, 600, .025 * q, 'square', q > 1 ? -.25 : .25, this.song); }
    if (M.drum) { const d = M.drum[b % M.drum.length]; const h = 1 + this.heat * .4; if (d & 1) { this.tn(t, .28, 118, 38, .62 * h, 'sine', 0, this.song); this.nz(t, .05, 1800, 500, 1, .10, 'bandpass', 0, this.song); } if (d & 2) this.nz(t, .16, 1900, 900, .8, .26 * h, 'bandpass', .1, this.song); if (d & 4) this.nz(t, .04, 8200, 7000, 1.4, .07, 'highpass', -.2, this.song); if (d & 8) this.tn(t, .5, 74, 50, .5 * h, 'triangle', 0, this.song); const bs = c[0] - 12; if (b % 2 === 0) this.tn(t, sp * 1.7, mtof(bs), mtof(bs), .20, 'sawtooth', 0, this.song, .008); }
  }
}
const _ = null;
// 全曲共用「上去、停住、落回」的三音動機，加上棘爪的滴答聲
const SONG = {
  title: { bpm: 58, len: 12, pt: 'triangle', pg: .07, mg: .13, md: 3.4, arp: 0, tick: [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], ch: [[38, 50, 57, 65], [36, 48, 55, 64], [34, 46, 53, 62], [33, 45, 52, 61]], mel: [[69, _, _, 74, _, _, 72, _, _, _, _, _], [67, _, _, 72, _, _, 71, _, _, _, _, _], [65, _, _, 70, _, 69, 65, _, _, 62, _, _], [64, _, _, 69, _, _, 73, _, _, _, _, _]] },
  town: { bpm: 92, len: 12, pt: 'triangle', pg: .05, mg: .16, md: 1.5, arp: 3, tick: [2, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0], ch: [[50, 57, 62, 65], [48, 55, 60, 64], [43, 55, 58, 62], [45, 52, 57, 61], [50, 57, 62, 65], [53, 57, 60, 65], [46, 53, 58, 62], [45, 52, 57, 61]], mel: [[69, _, _, 74, _, 76, 77, _, 76, 74, _, _], [72, _, _, 67, _, 69, 72, _, _, 71, _, _], [70, _, _, 74, _, 72, 70, _, 69, 67, _, _], [69, _, _, _, _, 64, 69, _, 73, 76, _, _], [77, _, _, 74, _, 76, 77, _, 79, 81, _, _], [81, _, 79, 77, _, 72, 77, _, _, 76, _, _], [74, _, _, 70, _, 72, 74, _, 77, 74, _, _], [73, _, _, 76, _, _, 74, _, _, _, _, _]] },
  warm: { bpm: 76, len: 12, pt: 'triangle', pg: .06, mg: .15, md: 2.2, arp: 2, ch: [[46, 53, 58, 65], [45, 53, 57, 65], [43, 50, 58, 62], [41, 53, 57, 60]], mel: [[77, _, _, 74, _, _, 70, _, 72, 74, _, _], [72, _, _, 77, _, _, 76, _, _, _, _, _], [74, _, _, 70, _, _, 67, _, 69, 70, _, _], [69, _, _, 72, _, _, 65, _, _, _, _, _]] },
  wild: { bpm: 64, len: 16, pt: 'triangle', pg: .055, mg: .12, md: 3.2, arp: 0, ch: [[38, 45, 52, 60], [41, 48, 55, 64], [36, 43, 52, 59], [45, 52, 57, 64]], mel: [[_, _, 69, _, _, _, 74, _, _, _, _, _, 71, _, _, _], [_, _, _, _, 72, _, _, _, 67, _, _, _, _, _, _, _], [_, _, 67, _, _, _, 71, _, _, _, 74, _, _, _, _, _], [_, _, _, _, _, _, 69, _, 64, _, _, _, _, _, _, _]] },
  fight: { bpm: 132, len: 8, pt: 'sawtooth', pg: .035, mg: .10, md: .45, arp: 1, tick: [2, 0, 1, 0, 2, 0, 1, 1], ch: [[38, 45, 53, 57], [38, 45, 53, 57], [34, 46, 53, 58], [36, 43, 52, 55]], mel: [[74, _, _, 77, _, 74, _, 69], [_, _, 74, _, 76, _, 77, _], [77, _, _, 74, _, 70, _, _], [72, _, 76, _, 79, _, 76, _]], drum: [1, 4, 2, 1, 4, 1, 2, 4] },
  tower: { bpm: 56, len: 16, pt: 'sawtooth', pg: .034, mg: .07, md: 3.4, arp: 0, tick: [2, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], ch: [[38, 45, 50], [37, 44, 49], [34, 46, 53], [33, 45, 49]], mel: [[_, _, _, _, 74, _, _, _, _, _, _, _, 73, _, _, _], [_, _, _, _, _, _, _, _, 68, _, _, _, _, _, _, _], [_, _, _, _, 70, _, _, _, _, _, _, _, 69, _, _, _], [_, _, _, _, _, _, _, _, 64, _, _, _, _, _, _, _]] },
  boss1: { bpm: 126, len: 12, pt: 'sawtooth', pg: .045, mg: .11, md: .6, arp: 1, tick: [2, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0], ch: [[38, 45, 53, 57], [38, 45, 53, 57], [34, 46, 53, 58], [33, 45, 52, 61]], mel: [[69, _, _, 74, _, _, 77, _, 76, 74, _, _], [69, _, _, 74, _, _, 81, _, _, _, _, _], [70, _, _, 74, _, _, 77, _, 79, 77, _, _], [76, _, _, 73, _, _, 69, _, _, 73, _, 76]], drum: [9, 4, 4, 2, 4, 1, 1, 4, 4, 2, 4, 5] },
  boss2: { bpm: 138, len: 12, pt: 'sawtooth', pg: .05, mg: .12, md: .5, arp: 1, tick: [2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0], ch: [[36, 43, 51, 60], [39, 46, 51, 58], [32, 44, 51, 56], [31, 43, 50, 59]], mel: [[72, _, 75, _, 79, _, 77, _, 75, _, 74, _], [75, _, 79, _, 82, _, 79, _, 75, _, _, _], [80, _, 79, _, 75, _, 72, _, 75, _, 68, _], [71, _, 74, _, 79, _, 83, _, _, _, 79, _]], drum: [9, 4, 1, 2, 4, 1, 9, 1, 4, 2, 5, 1] },
  boss3: { bpm: 156, len: 8, pt: 'sawtooth', pg: .055, mg: .13, md: .4, arp: 1, ch: [[38, 45, 53, 57], [41, 48, 57, 60], [34, 46, 53, 58], [33, 45, 52, 61]], mel: [[86, _, 81, _, 84, 81, 77, _], [84, _, 81, 77, _, 79, 81, _], [82, _, 77, _, 81, 77, 74, _], [81, _, 85, _, 88, _, 85, 81]], drum: [9, 5, 3, 1, 9, 5, 3, 7] },
};
