import {Score} from './score.js';
import { clamp, lerp } from './util.js';
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export class Sound {
  constructor(vol) { this.vol = vol; this.ok = false; this.mode = null; this.heat = 0; }
  unlock() {
    if (this.ok) { this.ac.state !== 'running' && this.ac.resume?.(); return; } const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
    try { const ac = this.ac = new AC(); this.master = ac.createGain(); const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 4; this.master.connect(cp).connect(ac.destination); this.sfx = ac.createGain(); this.mus = ac.createGain(); this.amb = ac.createGain(); [this.sfx, this.mus, this.amb].forEach(g => g.connect(this.master)); this.setVol();
      const n = ac.sampleRate * 2, nb = this.nb = ac.createBuffer(1, n, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const L = ac.sampleRate * 2.4, ir = ac.createBuffer(2, L, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < L; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); } this.rv = ac.createConvolver(); this.rv.buffer = ir; const rg = ac.createGain(); rg.gain.value = .32; this.rv.connect(rg).connect(this.master); this.send = ac.createGain(); this.send.gain.value = .5; this.send.connect(this.rv); this.mus.connect(this.send);
      const w = ac.createBufferSource(); w.buffer = nb; w.loop = true; const f = this.wf = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .7; const g = this.wg = ac.createGain(); g.gain.value = .05; w.connect(f).connect(g).connect(this.amb); w.start(); this.score=new Score(ac,this.mus); this.ok = true; this.next = ac.currentTime + .2; this.step = 0; ac.resume?.(); } catch (e) { this.ok = false; }
  }
  setVol(v) { if (v) Object.assign(this.vol, v); if (!this.master) return; this.master.gain.value = this.vol.on ? .9 : 0; this.sfx.gain.value = this.vol.sfx; this.mus.gain.value = this.vol.mus * .55; this.amb.gain.value = this.vol.sfx; }
  pause(p) { if (!this.ok) return; p ? this.ac.suspend?.() : this.ac.resume?.(); }
  // 雜訊與音調基本單位
  nz(t, d, f0, f1, q, g, type = 'bandpass', pan = 0, out = this.sfx) { const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.nb; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(.012, d * .2)); a.gain.exponentialRampToValueAtTime(.0001, t + d); let n = s.connect(f).connect(a); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(out); s.start(t, Math.random()); s.stop(t + d + .02); return a; }
  tn(t, d, f0, f1, g, type = 'sine', pan = 0, out = this.sfx, at = .004, rev = 0) { const ac = this.ac, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + d); const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + at); a.gain.exponentialRampToValueAtTime(.0001, t + d); let n = o.connect(a); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(out); if (rev) { const r = ac.createGain(); r.gain.value = rev; n.connect(r).connect(this.rv); } o.start(t); o.stop(t + d + .03); }
  at(p) { // 依世界座標算聲相與衰減
    if (!p || !this.ear) return [0, 1]; const dx = p.x - this.ear.x, dz = p.z - this.ear.z, d = Math.hypot(dx, dz); return [clamp((dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / Math.max(4, d) * -.8, -1, 1), 1 / (1 + d * d / 260)]; }
  play(n, p, v = 1) {
    if (!this.ok || !this.vol.on || this.ac.state !== 'running') return; const t = this.ac.currentTime + .002, [pan, k0] = this.at(p), k = k0 * v, r = Math.random; if (k < .015) return;
    switch (n) {
      case 'snow': this.nz(t, .11, 900 + r() * 500, 380, .8, .16 * k, 'bandpass', pan); this.nz(t + .03, .07, 2600, 1500, 1.2, .05 * k, 'bandpass', pan); break;
      case 'ice': this.nz(t, .05, 3200 + r() * 900, 1800, 1.5, .13 * k, 'bandpass', pan); this.tn(t, .06, 420 + r() * 80, 200, .07 * k, 'triangle', pan); break;
      case 'stone': this.nz(t, .055, 1500 + r() * 400, 700, 1.2, .15 * k, 'bandpass', pan); this.tn(t, .05, 190, 90, .08 * k, 'sine', pan); break;
      case 'jar': for (let i = 0; i < 7; i++) { this.nz(t + r() * .16, .05, 5200 + r() * 2600, 2600, 2.4, .22 * k); this.tn(t + r() * .14, .10, 1500 + r() * 1700, 1100, .06 * k, 'triangle', pan); } this.nz(t, .06, 1500, 500, 1, .4 * k); break;
      case 'timber': for (let i = 0; i < 5; i++) this.nz(t + i * .022 + r() * .03, .06, 2600 - i * 300, 800, 1.8, .34 * k); this.tn(t, .20, 175, 68, .42 * k, 'triangle'); this.nz(t + .07, .26, 1100, 380, .7, .15 * k); break;
      case 'wood': this.tn(t, .09, 170 + r() * 40, 90, .2 * k, 'triangle', pan); this.nz(t, .05, 800, 400, 1, .08 * k, 'bandpass', pan); break;
      case 'iron': this.tn(t, .12, 520 + r() * 120, 380, .06 * k, 'square', pan); this.nz(t, .05, 2200, 900, 1, .08 * k, 'bandpass', pan); break;
      case 'swing': this.nz(t, .20, 700 + r() * 200, 3200, 1.4, .24 * k, 'bandpass', pan); break;
      case 'swing2': this.nz(t, .34, 400, 3800, 1.1, .34 * k, 'bandpass', pan); this.tn(t, .3, 220, 700, .06 * k, 'sawtooth', pan); break;
      case 'hit': this.nz(t, .10, 3200, 500, .8, .42 * k, 'bandpass', pan); this.tn(t, .14, 190, 55, .42 * k, 'sine', pan); this.tn(t, .09, 1900 + r() * 700, 1300, .07 * k, 'triangle', pan, this.sfx, .002, .4); break;
      case 'crit': this.nz(t, .2, 4200, 400, .7, .55 * k, 'bandpass', pan); this.tn(t, .3, 150, 38, .6 * k, 'sine', pan); [2093, 3136, 4186].forEach((f, i) => this.tn(t + i * .012, .35, f, f * .98, .07 * k, 'sine', pan, this.sfx, .002, .8)); break;
      case 'clang': [1180, 1770, 2660, 3990].forEach((f, i) => this.tn(t, .5 - i * .08, f * (1 + r() * .01), f * .985, .13 * k / (1 + i * .5), i ? 'sine' : 'triangle', pan, this.sfx, .001, .9)); this.nz(t, .05, 6000, 2500, 1, .3 * k, 'highpass', pan); break;
      case 'glint': [3136, 4699, 6272].forEach((f, i) => this.tn(t + i * .018, .28, f, f * 1.01, .085 * k, 'sine', pan, this.sfx, .002, .9)); break;
      case 'hoof': this.tn(t, .26, 105, 34, .55 * k, 'sine', pan); this.nz(t, .10, 900, 200, .7, .32 * k, 'lowpass', pan); this.nz(t + .01, .07, 4600, 1900, 1.8, .10 * k, 'bandpass', pan); break;
      case 'hurt': this.tn(t, .22, 240, 75, .4 * k, 'sawtooth', pan); this.nz(t, .16, 900, 260, .7, .36 * k, 'lowpass', pan); break;
      case 'roll': this.nz(t, .3, 420, 900, .7, .2 * k, 'bandpass', pan); break;
      case 'skill': [523, 784, 1046, 1568].forEach((f, i) => this.tn(t + i * .035, .4, f, f * 1.01, .07 * k, 'triangle', pan, this.sfx, .01, .8)); break;
      case 'slam': this.tn(t, .55, 95, 26, .85 * k, 'sine', pan); this.nz(t, .4, 700, 90, .6, .6 * k, 'lowpass', pan); this.nz(t + .02, .3, 4200, 1500, .8, .2 * k, 'bandpass', pan); break;
      case 'crack': for (let i = 0; i < 4; i++) this.nz(t + i * .03 + r() * .03, .06, 5200 - i * 600, 1600, 2.2, .3 * k, 'bandpass', pan); this.boom(t, .5 * k, pan); break;
      case 'creak': this.nz(t, .05, 3600 + r() * 1500, 2000, 3, .17 * k, 'bandpass', pan); this.tn(t, .22, 1500 + r() * 800, 260, .05 * k, 'sine', pan, this.sfx, .002, .7); break;
      case 'break': for (let i = 0; i < 9; i++) this.nz(t + r() * .22, .12, 6000 * r() + 1500, 900, 2, .34 * k, 'bandpass', pan); this.tn(t, .5, 120, 32, .7 * k, 'sine', pan); this.nz(t + .12, .8, 700, 240, .6, .42 * k, 'lowpass', pan); break;
      case 'boom': this.boom(t, .8 * k, pan); break;
      case 'growl': this.tn(t, .7, 95, 68, .3 * k, 'sawtooth', pan); this.nz(t, .7, 320, 220, 2, .24 * k, 'bandpass', pan); break;
      case 'yelp': this.tn(t, .2, 620, 330, .16 * k, 'triangle', pan); break;
      case 'click': for (let i = 0; i < 5; i++) this.nz(t + i * .045, .03, 2600, 1800, 3, .2 * k, 'bandpass', pan); break;
      case 'roar': this.tn(t, 1.9, 72, 41, .7 * k, 'sawtooth', pan, this.sfx, .12, .6); this.tn(t + .05, 1.7, 109, 58, .4 * k, 'square', pan, this.sfx, .15, .6); this.nz(t, 1.9, 520, 190, .9, .6 * k, 'bandpass', pan); break;
      case 'snort': this.nz(t, .38, 700, 260, 1, .4 * k, 'bandpass', pan); break;
      case 'chain': for (let i = 0; i < 9; i++) this.tn(t + i * .055 + r() * .02, .09, 900 + r() * 1500, 700, .07 * k, 'square', pan, this.sfx, .001, .3); break;
      case 'winch': for (let i = 0; i < 12; i++) { this.tn(t + i * .19, .1, 260 + (i % 2) * 60, 170, .16 * k, 'square', pan); this.nz(t + i * .19, .06, 1700, 800, 2, .18 * k, 'bandpass', pan); } break;
      case 'gate': this.nz(t, 2.4, 160, 90, .8, .55 * k, 'lowpass', pan); this.tn(t, 2.4, 58, 44, .4 * k, 'sawtooth', pan); for (let i = 0; i < 14; i++) this.tn(t + i * .16, .1, 500 + r() * 400, 300, .07 * k, 'square', pan); break;
      case 'hammer': this.tn(t, .35, 1500, 1460, .16 * k, 'triangle', pan, this.sfx, .001, .6); this.tn(t, .5, 2870, 2850, .07 * k, 'sine', pan, this.sfx, .001, .6); this.nz(t, .04, 5000, 2000, 1, .2 * k, 'bandpass', pan); break;
      case 'stake': this.tn(t, .3, 220, 80, .5 * k, 'triangle', pan); this.tn(t, .5, 1240, 1200, .12 * k, 'sine', pan, this.sfx, .001, .6); this.nz(t, .12, 3800, 900, 1, .3 * k, 'bandpass', pan); break;
      case 'ui': this.tn(t, .09, 880, 1320, .07 * v, 'sine', 0, this.sfx, .003, .3); break;
      case 'talk': this.tn(t, .045, 420 + r() * 160, 380, .035 * v, 'triangle'); break;
      case 'get': [784, 988, 1318].forEach((f, i) => this.tn(t + i * .07, .4, f, f, .10 * v, 'triangle', 0, this.sfx, .004, .6)); break;
      case 'quest': [523, 659, 784, 1046].forEach((f, i) => this.tn(t + i * .10, .7, f, f, .10 * v, 'triangle', 0, this.sfx, .006, .8)); break;
      case 'level': [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tn(t + i * .08, .9, f, f, .10 * v, 'triangle', 0, this.sfx, .006, .9)); break;
      case 'heal': [660, 880, 1100].forEach((f, i) => this.tn(t + i * .09, .5, f, f * 1.02, .08 * v, 'sine', 0, this.sfx, .02, .7)); break;
      case 'shatter': for (let i = 0; i < 22; i++) this.tn(t + r() * .5, .3 + r() * .5, 1800 + r() * 5200, 1500 + r() * 3000, .05 * k, 'sine', pan + r() - .5, this.sfx, .002, .8); this.nz(t, .5, 7000, 2600, .7, .3 * k, 'highpass', pan); break;
      case 'win': if(this.score?.track?.mode==='harbour')break; [[0, 60], [0, 67], [.0, 72], [.45, 64], [.45, 71], [.45, 76], [.9, 65], [.9, 72], [.9, 77], [1.5, 67], [1.5, 74], [1.5, 79], [1.5, 84]].forEach(([d, m]) => { this.tn(t + d, 2.6, mtof(m), mtof(m), .10, 'triangle', 0, this.sfx, .02, .9); this.tn(t + d, 2.2, mtof(m - 12), mtof(m - 12), .06, 'sawtooth', 0, this.sfx, .06, .5); }); break;
      case 'dead': [[0, 57], [.5, 53], [1.0, 50], [1.6, 45]].forEach(([d, m]) => this.tn(t + d, 1.8, mtof(m), mtof(m) * .99, .15, 'triangle', 0, this.sfx, .03, .9)); break;
    }
  }
  boom(t, k, pan) { const f = 1500 + Math.random() * 900; this.tn(t, 1.1, f, 70, .11 * k, 'sine', pan, this.sfx, .002, 1); this.tn(t + .05, 1.3, f * .7, 48, .10 * k, 'sine', -pan, this.sfx, .002, 1); } // 冰面頻散鳴響：高音先到、低音後到
  // 配樂：每拍排一次
  update(dt, mode, wind = .5, reelTime) {
    if (!this.ok || this.ac.state !== 'running') return; const ac = this.ac, now = ac.currentTime; this.wg.gain.setTargetAtTime(.02 + .07 * wind, now, .8); this.wf.frequency.setTargetAtTime(300 + 380 * wind + 160 * Math.sin(now * .37), now, .6);
    if(mode?.startsWith('boss')||mode==='harbour')this.score.load();
    if(this.score.play(mode,reelTime))mode='orchestra';
    else if(mode==='boss3')mode='boss2';
    else if(mode==='harbour')mode='tower';
    if (mode !== this.mode) {
      const fight = /boss|fight|orchestra/.test(mode + this.mode), out = fight ? 1.1 : 2.4, into = fight ? .7 : 2.0; this.mode = mode; for (const v of this.voices ??= []) if (!v.end) { v.end = now + out; v.bus.gain.cancelScheduledValues(now); v.bus.gain.setTargetAtTime(0, now, out / 4); }
      if (SONG[mode]) { const bus = ac.createGain(); bus.gain.setValueAtTime(0, now); bus.gain.setTargetAtTime(1, now + .05, into / 4); bus.connect(this.mus); this.voices.push({ M: SONG[mode], step: 0, next: now + .15, bus, end: 0 }); }
    }
    for (const v of this.voices ??= []) { if (v.end && now > v.end) { if (now > v.end + 5) { v.bus.disconnect(); v.gone = true; } continue; } const sp = 60 / v.M.bpm / 2; if (v.next < now - .5) v.next = now + .05; this.song = v.bus; while (v.next < now + .22) { this.bar(v.M, v.step, v.next, sp); v.next += sp; v.step++; } } this.voices = this.voices.filter(v => !v.gone); this.song = null;
  }
  pluck(t, m, g, d = 1.4) { const f = mtof(m); this.tn(t, d, f, f, g, 'triangle', (m % 5 - 2) * .12, this.song, .004); this.tn(t, d * .45, f * 2.003, f * 2, g * .32, 'sine', (m % 5 - 2) * .12, this.song, .002); }
  pad(t, m, d, g, type = 'sawtooth') { const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(type === 'sawtooth' ? 900 : 700, t + d * .5); f.frequency.linearRampToValueAtTime(300, t + d); const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + d * .35); a.gain.linearRampToValueAtTime(0, t + d * 1.08); f.connect(a).connect(this.song); for (const x of [-.06, .05]) { const o = ac.createOscillator(); o.type = type; o.frequency.value = mtof(m + x); o.connect(f); o.start(t); o.stop(t + d * 1.1); } }
  bar(M, s, t, sp) {
    const n = M.len, i = s % (n * M.ch.length), c = M.ch[(i / n) | 0], b = i % n; if (b === 0) { c.forEach((m, q) => this.pad(t, m, sp * n, M.pg / (1 + q * .25), M.pt)); }
    const mel = M.mel[(s / n | 0) % M.mel.length][b]; if (mel != null) this.pluck(t, mel, M.mg, M.md); if (M.arp && b % M.arp === 0) this.pluck(t, c[(b / M.arp | 0) % c.length] + 12, M.mg * .4, .8);
    if (M.drum) { const d = M.drum[b % M.drum.length]; const h = 1 + this.heat * .4; if (d & 1) { this.tn(t, .28, 118, 38, .62 * h, 'sine', 0, this.song); this.nz(t, .05, 1800, 500, 1, .10, 'bandpass', 0, this.song); } if (d & 2) this.nz(t, .16, 1900, 900, .8, .26 * h, 'bandpass', .1, this.song); if (d & 4) this.nz(t, .04, 8200, 7000, 1.4, .07, 'highpass', -.2, this.song); if (d & 8) this.tn(t, .5, 74, 50, .5 * h, 'triangle', 0, this.song); const bs = c[0] - 12; if (b % 2 === 0) this.tn(t, sp * 1.7, mtof(bs), mtof(bs), .20, 'sawtooth', 0, this.song, .008); }
  }
}
const _ = null;
const SONG = {
  town: { bpm: 84, len: 12, pt: 'triangle', pg: .055, mg: .17, md: 1.6, arp: 2, ch: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 59, 62], [45, 52, 57, 61]], mel: [[78, _, 76, 74, _, _, 69, _, 71, 74, _, _], [73, _, 74, 71, _, _, 66, _, 69, 71, _, _], [74, _, 71, 67, _, 71, 74, _, 76, 78, _, _], [76, _, _, 73, _, 71, 69, _, _, _, _, _], [81, _, 79, 78, _, _, 74, _, 76, 78, _, _], [76, _, 74, 73, _, _, 71, _, _, 69, _, _], [71, _, 74, 79, _, 78, 76, _, 74, 71, _, _], [73, _, 69, 74, _, _, _, _, _, _, _, _]] },
  wild: { bpm: 66, len: 16, pt: 'triangle', pg: .06, mg: .13, md: 3.0, arp: 0, ch: [[45, 52, 59, 64], [41, 48, 57, 64], [38, 50, 57, 65], [40, 47, 56, 62]], mel: [[76, _, _, _, _, _, 71, _, _, _, 72, _, _, _, _, _], [_, _, 69, _, _, _, 76, _, _, _, _, _, 74, _, _, _], [77, _, _, _, 76, _, _, _, 72, _, _, _, _, _, _, _], [_, _, _, _, 71, _, 68, _, _, _, _, _, 64, _, _, _]] },
  fight: { bpm: 126, len: 8, pt: 'sawtooth', pg: .035, mg: .10, md: .5, arp: 1, ch: [[45, 52, 57, 60], [45, 52, 57, 60], [41, 48, 57, 60], [43, 50, 55, 59]], mel: [[69, _, 72, 71, _, 69, _, _], [_, _, 76, _, 74, _, 72, _], [72, _, 77, 76, _, 72, _, _], [71, _, 74, _, 71, _, 67, _]], drum: [1, 4, 2, 4, 1, 1, 2, 4] },
  tower: { bpm: 60, len: 16, pt: 'sawtooth', pg: .035, mg: .07, md: 3.2, arp: 0, ch: [[33, 45, 52], [32, 44, 51], [31, 43, 50], [32, 44, 47]], mel: [[_, _, _, _, 69, _, _, _, _, _, _, _, 68, _, _, _], [_, _, _, _, _, _, _, _, 63, _, _, _, _, _, _, _]] },
  boss1: { bpm: 138, len: 8, pt: 'sawtooth', pg: .045, mg: .11, md: .45, arp: 1, ch: [[38, 45, 53, 57], [38, 45, 53, 57], [34, 46, 53, 58], [36, 43, 52, 55]], mel: [[74, _, _, 77, _, 76, 74, _], [69, _, _, _, 72, _, 74, _], [77, _, _, 82, _, 81, 77, _], [76, _, 72, _, 79, _, 76, _]], drum: [9, 4, 2, 1, 1, 4, 2, 5] },
  boss2: { bpm: 152, len: 8, pt: 'sawtooth', pg: .055, mg: .13, md: .4, arp: 1, ch: [[38, 45, 53, 57], [41, 48, 53, 60], [34, 46, 53, 58], [33, 45, 52, 61]], mel: [[86, _, 84, 81, _, 77, 81, _], [84, _, 81, 77, _, 72, 77, _], [82, _, 81, 77, _, 74, 70, _], [81, _, 85, _, 88, _, 85, _]], drum: [9, 5, 3, 5, 9, 1, 3, 7] },
};
