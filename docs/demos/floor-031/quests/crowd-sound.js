/** The stands after the final: cheers and clapping, or boos. Made on the spot from noise and voices, no sound file. ai_assisted: true */
let context = null; let noise = null;
export function crowdSound(mood, volume = 0.7, long = 5.5) {
  try {
    context ??= new AudioContext(); if (context.state === 'suspended') context.resume();
    if (!noise) { noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate); const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; }
    const t0 = context.currentTime + 0.05; const out = context.createGain(); out.connect(context.destination);
    out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(0.16 * volume, t0 + 0.5); out.gain.setValueAtTime(0.16 * volume, t0 + long * 0.55); out.gain.linearRampToValueAtTime(0, t0 + long);
    const hiss = (freq, q, loud) => { const s = context.createBufferSource(); s.buffer = noise; s.loop = true; const f = context.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = context.createGain(); g.gain.value = loud; s.connect(f).connect(g).connect(out); s.start(t0, Math.random()); s.stop(t0 + long); };
    hiss(mood > 0 ? 1100 : 380, 0.8, mood > 0 ? 0.5 : 0.6); if (mood > 0) hiss(2300, 1.2, 0.2);
    for (let i = 0; i < 16; i++) {   // voices: "yeah" goes up and opens, "boo" stays low and closed
      const o = context.createOscillator(); o.type = 'sawtooth'; const f = context.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; const g = context.createGain(); const t = t0 + Math.random() * long * 0.5; const l = mood > 0 ? 0.7 + Math.random() * 0.7 : 1.3 + Math.random() * 0.9; const p = (i % 2 ? 125 : 215) * (0.85 + Math.random() * 0.35);
      if (mood > 0) { o.frequency.setValueAtTime(p * 1.1, t); o.frequency.linearRampToValueAtTime(p * 1.7, t + l * 0.35); o.frequency.linearRampToValueAtTime(p * 1.2, t + l); f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(1150, t + l * 0.4); }
      else { o.frequency.setValueAtTime(p, t); o.frequency.linearRampToValueAtTime(p * 0.82, t + l); f.frequency.value = 360; }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + l * 0.2); g.gain.linearRampToValueAtTime(0, t + l); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + l);
    }
    if (mood > 0) for (let i = 0; i < 130; i++) {
      const t = t0 + 0.2 + Math.random() * (long - 0.8); const s = context.createBufferSource(); s.buffer = noise; const f = context.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1600; f.Q.value = 1.1; const g = context.createGain(); g.gain.setValueAtTime(0.5 + Math.random() * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 1.8, 0.06);
    }
  } catch { /* no sound here: the pictures say the same */ }
}
