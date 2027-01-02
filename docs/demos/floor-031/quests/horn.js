/** The brass horn that calls people to the arena (environment.yaml, hook_f031_trial_brass_horn), made on the spot: no sound file. ai_assisted: true */
let context = null;
const NOTES = [[0, 0.55, 146.8], [0.6, 2.1, 220]];   // start, length, pitch: a short call and a long one a fifth above
export function blowHorn(volume = 0.7) {
  try {
    context ??= new AudioContext(); if (context.state === 'suspended') context.resume();
    const t0 = context.currentTime + 0.05; const out = context.createGain(); out.gain.value = 0.16 * volume; out.connect(context.destination);
    for (const [at, long, pitch] of NOTES) {
      const t = t0 + at; const tone = context.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 1.2;
      tone.frequency.setValueAtTime(pitch * 1.5, t); tone.frequency.linearRampToValueAtTime(pitch * 6, t + 0.14); tone.frequency.linearRampToValueAtTime(pitch * 3, t + long);
      const loud = context.createGain(); loud.gain.setValueAtTime(0, t); loud.gain.linearRampToValueAtTime(1, t + 0.09); loud.gain.setValueAtTime(0.85, t + long * 0.7); loud.gain.linearRampToValueAtTime(0, t + long);
      tone.connect(loud).connect(out);
      for (const off of [-5, 4]) { const o = context.createOscillator(); o.type = 'sawtooth'; o.detune.value = off; o.frequency.setValueAtTime(pitch * 0.94, t); o.frequency.exponentialRampToValueAtTime(pitch, t + 0.1); o.connect(tone); o.start(t); o.stop(t + long + 0.05); }
    }
  } catch { /* no sound here: the notice says the same */ }
}
