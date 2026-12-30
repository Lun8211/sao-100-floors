// 原創 WebAudio 合成音效：草地腳步、拾取、介面點擊、希爾文、雨聲；第一次操作後才建立 AudioContext。
// 石、泥、水的腳步與揮劍、命中、彈開、格擋、受傷用第 24 層的音效檔（floor-024/sfx/），兩層聽起來一樣；檔案還沒到時先用這裡合成的。
// 跟配樂共用靜音開關（Music.muted）。
import { voice } from '../floor-024/sfx.js';
import { createStrikeSound } from '../floor-024/strike-sound.js';
import { bankOf, play as playTake } from '../floor-024/combat-sfx.js';
import { heightAt, routeDist, dirtShown, onPaving, signedDist, LAKE, WATER_LEVEL } from './data.js';
import { groundAt } from './ground.js';

export const SFX_KINDS = ['step-grass', 'step-mud', 'step-stone', 'step-water', 'hit', 'pickup', 'click', 'syl-whoosh', 'syl-flap', 'syl-call'];

export class Sfx {
  constructor(music = null) { this.music = music; this.ctx = null; this.noise = null; this.count = 0; this.steps = {}; this.lastStep = 0; this.strike = createStrikeSound(() => this.line()); }
  // 現在可以發聲的 AudioContext；靜音或切到背景時是 null
  line() { if (this.music?.muted || this.music?.away) return null; const c = this.ensure(); if (!c || c.state === 'closed') return null; this.wake(c); return c; }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
    this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.gain.value = 0.35; this.out.connect(this.ctx.destination);
    // 第 24 層的打擊音效直接接到 destination，這裡換成一條壓低的匯流排，才不會蓋過本層的配樂
    const bus = this.ctx.createGain(); bus.gain.value = TAKES; bus.connect(this.ctx.destination); Object.defineProperty(this.ctx, 'destination', { value: bus });
    const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, n), d = b.getChannelData(0);
    let seed = 7; for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; }
    this.noise = b; bankOf(this.ctx); // 打擊音效先下載好，第一劍就有聲音
    for (const kind of ['mud', 'stone', 'water']) for (const i of [1, 2, 3]) fetch(new URL(`../floor-024/sfx/footstep-${kind}-${i}.json`, import.meta.url)).then((r) => r.json()).then((s) => (this.steps[`step-${kind}`] ??= []).push(s)).catch(() => {});
    return this.ctx;
  }
  // 由 phone.js 的 startSound 呼叫。iOS 只在點擊當下允許啟用，不能等到第一個音效才建立
  unlock() { if (!this.music?.muted) this.wake(this.ensure()); }
  wake(c) { if (c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); }
  pause() { this.ctx?.suspend().catch(() => {}); }
  resume() { this.wake(this.ctx); }
  close() { this.ctx?.close().catch(() => {}); }
  burst(t, dur, type, freq, q, gain, sweep = 1) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  tone(t, dur, wave, f0, f1, gain) {
    const c = this.ctx, o = c.createOscillator(); o.type = wave; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  play(kind) {
    if (this.music?.muted || this.music?.away || !SFX_KINDS.includes(kind)) return false;
    const c = this.ensure(); if (!c || c.state === 'closed') return false;
    this.wake(c);
    const t = c.currentTime + 0.005, v = 0.85 + Math.random() * 0.3, own = this.steps[kind];
    if (own?.length === 3) { // 三種輪著播，不連續重複
      this.lastStep = (this.lastStep + 1 + Math.floor(Math.random() * 2)) % 3; voice(c, own[this.lastStep], t, this.stepBus(kind), this.noise, 0.95 + Math.random() * 0.1);
      this.count++; return true;
    }
    switch (kind) {
      case 'step-grass': this.burst(t, 0.09, 'bandpass', 2600 * v, 0.8, 0.25, 0.6); break;
      case 'step-mud': this.burst(t, 0.1, 'lowpass', 900 * v, 0.8, 0.4, 0.5); break;
      case 'step-stone': this.burst(t, 0.05, 'bandpass', 1400 * v, 2.5, 0.4, 0.8); this.tone(t, 0.04, 'triangle', 180 * v, 120, 0.15); break;
      case 'step-water': this.burst(t, 0.16, 'lowpass', 1800 * v, 1, 0.3, 0.3); this.tone(t + 0.02, 0.08, 'sine', 500 * v, 900, 0.08); break;
      case 'hit': this.burst(t, 0.12, 'highpass', 3000, 1, 0.5, 1.5); this.tone(t, 0.18, 'sawtooth', 1100 * v, 700, 0.12); this.tone(t, 0.1, 'square', 160, 70, 0.15); break;
      case 'pickup': this.tone(t, 0.09, 'triangle', 880, 900, 0.2); this.tone(t + 0.08, 0.16, 'triangle', 1320, 1340, 0.2); break;
      // 希爾文：俯衝風聲（由低到高再回落）、振翅（低沉布面拍擊）、停棲低鳴（咕嚕）
      case 'syl-whoosh': this.burst(t, 1.6, 'bandpass', 500 * v, 1.2, 0.35, 5); this.burst(t + 1.1, 1.0, 'bandpass', 2200 * v, 1.5, 0.25, 0.35); break;
      case 'syl-flap': for (let i = 0; i < 3; i++) { this.burst(t + i * 0.32, 0.14, 'lowpass', 420 * v, 0.7, 0.45, 0.6); this.tone(t + i * 0.32, 0.1, 'sine', 90 * v, 60, 0.12); } break;
      case 'syl-call': this.tone(t, 0.5, 'triangle', 170 * v, 120, 0.18); this.tone(t + 0.55, 0.22, 'triangle', 150 * v, 135, 0.14); this.tone(t + 0.82, 0.22, 'triangle', 150 * v, 130, 0.12); break;
      case 'click': this.tone(t, 0.035, 'square', 1500, 1200, 0.07); break;
    }
    this.count++; return true;
  }
  // 腳步檔的音量調到和原本合成的差不多響
  stepBus(kind) { return (this.buses ??= {})[kind] ??= (() => { const g = this.ctx.createGain(); g.gain.value = STEP_GAIN[kind]; g.connect(this.out); return g; })(); }
  // 打中魔物：聲音看牠是什麼做的（第 24 層的分類）。m 是傷害倍率：不到 1 是被螯擋下，超過 1 是打中弱點
  hit(kind, m = 1) {
    const c = this.line(); if (!c) return;
    if (!bankOf(c).buffers['hit-flesh']) { this.play('hit'); return; }
    if (m < 1) this.strike.block(); else this.strike.hit(m > 1, MATTER[kind], m > 1);
    this.count++;
  }
  fell() { const c = this.line(); if (c) playTake(c, 'kill'); }
  // 雨聲：amount 0..1，每幀給一次；沒下雨時不發聲
  rain(amount) {
    const on = amount > 0.02 && !!this.ctx && !!this.line();
    if (!on && !this.wet) return;
    if (!this.wet) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.35; g.gain.value = 0;
      s.connect(f).connect(g).connect(this.out); s.start(); this.wet = { s, g };
    }
    this.wet.g.gain.setTargetAtTime(on ? amount * RAIN : 0, this.ctx.currentTime, 0.4);
    if (on) this.wet.quiet = 0; else if ((this.wet.quiet = (this.wet.quiet || 0) + 1) > 240) { this.wet.s.stop(); this.wet.g.disconnect(); this.wet = null; }
  }
}
const RAIN = 0.16, TAKES = 0.5, STEP_GAIN = { 'step-stone': 2.2, 'step-mud': 1.7, 'step-water': 0.6 };
// 第 24 層按魔物種類分材質；這裡挑質地最像的：樹人是木頭（不給種類）、蕈菇是軟的、蟹是甲殼、三頭漩渦是濕的
const MATTER = { treefolk: undefined, mushroom: 'slime', crab: 'crab', freshcrab: 'crab', boss: 'perch' };

// 腳步地面：水中、石面（城鎮鋪面、迴廊、石窟）或草地
export function stepSurface(nodeId, inWater) {
  if (inWater) return 'step-water';
  return ['nidrat', 'passage', 'grotto', 'sluice', 'hall'].includes(nodeId) ? 'step-stone' : 'step-grass';
}

// 腳下這一點的地面。廣場、橋面、石窟與圓廳是石面，土路與湖岸是泥沙，其餘是草地
export function stepAt(x, y, nodeId) {
  if (heightAt(x, y) < WATER_LEVEL - 0.1 && signedDist(x, y, LAKE) < 4) return 'step-water'; // 別處的低地沒有水
  if (onPaving(x, y) || (nodeId === 'passage' && groundAt(x, y) - heightAt(x, y) > 0.3)) return 'step-stone'; // 引道、踏階與橋面
  const open = nodeId === 'nidrat' ? Math.hypot(x, y) > 27 : nodeId === 'passage';
  if (!open && stepSurface(nodeId, false) === 'step-stone') return 'step-stone';
  return (routeDist(x, y) < 2.6 && dirtShown(x, y) > 0.5) || Math.abs(signedDist(x, y, LAKE)) < 6 ? 'step-mud' : 'step-grass';
}
