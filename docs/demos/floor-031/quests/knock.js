/** Knuckles on the door of the guest room, or a tap on its window (night-visit.js), made on the spot: no sound file. ai_assisted: true */
let context = null;
const KNOCK = { door: { beats: [0, 0.2, 0.4], pitch: 118, ring: 900, long: 0.1 }, window: { beats: [0, 0.32], pitch: 1500, ring: 3600, long: 0.05 } };
export function knock(at = 'door', volume = 0.7) {
  try {
    context ??= new AudioContext(); if (context.state === 'suspended') context.resume();
    const { beats, pitch, ring, long } = KNOCK[at]; const t0 = context.currentTime + 0.03; const out = context.createGain(); out.gain.value = 0.55 * volume; out.connect(context.destination);
    const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.06), context.sampleRate); const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    beats.forEach((beat, i) => {
      const t = t0 + beat; const force = i ? 0.8 : 1;
      const body = context.createOscillator(); body.frequency.setValueAtTime(pitch * 1.5, t); body.frequency.exponentialRampToValueAtTime(pitch, t + 0.03);
      const loud = context.createGain(); loud.gain.setValueAtTime(0.0001, t); loud.gain.exponentialRampToValueAtTime(force, t + 0.004); loud.gain.exponentialRampToValueAtTime(0.0001, t + long); body.connect(loud).connect(out); body.start(t); body.stop(t + long + 0.02);
      const click = context.createBufferSource(); click.buffer = noise; const tone = context.createBiquadFilter(); tone.type = 'bandpass'; tone.frequency.value = ring; tone.Q.value = 1.4;
      const short = context.createGain(); short.gain.setValueAtTime(force * 0.6, t); short.gain.exponentialRampToValueAtTime(0.0001, t + 0.035); click.connect(tone).connect(short).connect(out); click.start(t);
    });
  } catch { /* no sound here: the words say the same */ }
}
