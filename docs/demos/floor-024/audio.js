import { playWhenSilent, pauseInBackground } from '../../shared/phone/sound.js';

// Original two-note harbor call. The third beat resolves on the second clue.
export function harborSound(player) {
  let on = true;
  let context, shore, filter;
  const volume = {music:1,sfx:1};
  function createLakeBed() {
    const buffer = context.createBuffer(1,context.sampleRate*4,context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i=0;i<samples.length;i++) {
      const phase = 2*Math.PI*i/samples.length;
      samples[i] = (Math.random()*2-1)*(.6+.25*Math.sin(phase*2)+.15*Math.cos(phase*5));
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = .65;
    shore = context.createGain();
    shore.gain.value = 0;
    source.connect(filter).connect(shore).connect(context.destination);
    source.start();
  }
  let buses = null;
  function mix() {
    if (!buses) return;
    for (const kind in buses) buses[kind].gain.value = volume[kind];
  }
  // 0..1 per bus; kept until the context exists.
  function level(kind, value) {
    if (!(kind in volume) || !Number.isFinite(value)) return;
    volume[kind] = Math.min(1,Math.max(0,value));
    mix();
  }
  // Browsers only start audio inside a player action, so the dispatcher calls this.
  function enable() {
    if (!on || !window.AudioContext) return;
    if (!context) {
      context = new AudioContext();
      // Every sound reaches `destination`, so it is swapped for the effects bus; music goes to its own bus.
      const out = context.destination, sfxBus = context.createGain(), musicBus = context.createGain();
      sfxBus.connect(out);
      musicBus.connect(out);
      Object.defineProperty(context,'destination',{value:sfxBus});
      context.musicOut = musicBus;
      buses = {sfx:sfxBus,music:musicBus};
      mix();
      createLakeBed();
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }
  function toggle() {
    on = !on;
    if (on) enable();
    else context?.suspend();
  }
  // The unlock on a tap is in hud.js.
  playWhenSilent();
  pauseInBackground({pause:() => context?.suspend(),resume:() => { if (context) enable(); },close:() => context?.close()});
  let next = 0;
  function ambience(wind) {
    if (!context || !on || context.currentTime < next) return;
    const near = Math.max(0, Math.min(1,(-player.x-390)/33));
    shore.gain.setTargetAtTime(.025 + near*.08,context.currentTime,.15);
    filter.frequency.setTargetAtTime(380+wind*56,context.currentTime,.2);
    next = context.currentTime+.12;
  }
  function chime(complete) {
    if (!on || !context || document.hidden) return;
    const notes = complete ? [392,494,587] : [392,494];
    notes.forEach((hz,i) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      const t = context.currentTime + i*.22;
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(.055,t+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.38);
      osc.connect(gain).connect(context.destination);
      osc.start(t);
      osc.stop(t+.4);
    });
  }
  return {chime,ambience,enable,toggle,level,get volume() { return {...volume}; },get on() { return on; },get line() { return on && context || null; }};
}
