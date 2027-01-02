// 配樂的合成器。譜在 score-plan.js，這裡只管把每個音彈出來。
import { barOf, cell, choose, hertz, measure, songs } from './score-plan.js';

const { max } = Math;
const AHEAD = 0.3;
const tones = { full: [1, 18000], low: [0.45, 350], far: [0.4, 900], mute: [0, 350] };

export function createScore(volume) {
  let ctx = null,
    out = null,
    noise = null,
    crunch = null,
    // 正在放的那一首：id、part、bus、lid、bar、next（下一小節何時開始）。
    now = null;
  function begin(context) {
    if (ctx) return;
    ctx = context;
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -16;
    press.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(press).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    crunch = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 5));
  }
  // 一個音的外形：attack 起音，release 收尾。
  function env(at, len, gain, attack, release, hold = 0.7) {
    const g = ctx.createGain(),
      end = at + max(len, attack + 0.02);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.linearRampToValueAtTime(gain * hold, end);
    g.gain.linearRampToValueAtTime(0, end + release);
    return [g, end + release];
  }
  function filter(type, hz, q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  }
  function osc(type, hz, at, stop, to, detune = 0, vibrato = 0) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.detune.value = detune;
    if (vibrato) {
      const v = ctx.createOscillator(),
        d = ctx.createGain();
      v.frequency.value = 5.3;
      d.gain.setValueAtTime(0, at);
      d.gain.linearRampToValueAtTime(vibrato, at + 0.35);
      v.connect(d).connect(o.detune);
      v.start(at);
      v.stop(stop);
    }
    o.connect(to);
    o.start(at);
    o.stop(stop);
    return o;
  }
  // 敲下去就慢慢停的聲音。partials：[幾倍頻, 多大聲, 響多久]。
  function struck(bus, at, hz, gain, partials, type = 'sine') {
    for (const [k, loud, sec] of partials) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain * loud, at);
      g.gain.exponentialRampToValueAtTime(0.0004, at + sec);
      g.connect(bus);
      osc(type, hz * k, at, at + sec, g);
    }
  }
  function burst(bus, at, gain, sec, type, hz, q = 0.8) {
    const n = ctx.createBufferSource(),
      g = ctx.createGain();
    n.buffer = noise;
    n.loop = true;
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0004, at + sec);
    n.connect(filter(type, hz, q)).connect(g).connect(bus);
    n.start(at, Math.random() * 0.8);
    n.stop(at + sec);
  }
  function thump(bus, at, gain, from, to, sec) {
    const g = ctx.createGain(),
      o = ctx.createOscillator();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0004, at + sec);
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + sec * 0.4);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + sec);
  }
  // 拉長的聲音：幾個振盪器疊在一起，過一個濾波器。
  function held(bus, at, hz, len, gain, { type = 'sawtooth', spread = [-6, 6], cut = 2200, q = 0.7, kind = 'lowpass', attack = 0.06, release = 0.18, vibrato = 0, drive = false }) {
    const [g, stop] = env(at, len, gain / spread.length, attack, release),
      f = filter(kind, cut, q);
    let into = f;
    if (drive) {
      into = ctx.createWaveShaper();
      into.curve = crunch;
      into.connect(f);
    }
    f.connect(g).connect(bus);
    for (const d of spread) osc(type, hz, at, stop, into, d, vibrato);
  }
  const voices = {
    pluck: (b, at, hz, len, g) => struck(b, at, hz, g, [[1, 1, 0.9], [2, 0.35, 0.4], [3, 0.12, 0.2]], 'triangle'),
    zither: (b, at, hz, len, g) => struck(b, at, hz, g, [[1, 1, 0.7], [2, 0.5, 0.4], [4, 0.2, 0.15]], 'triangle'),
    piano: (b, at, hz, len, g) => (struck(b, at, hz, g, [[1, 1, 0.6], [2.02, 0.5, 0.3], [5.4, 0.2, 0.1]], 'triangle'), burst(b, at, g * 0.4, 0.04, 'highpass', 3000)),
    harpsichord: (b, at, hz, len, g) => struck(b, at, hz, g * 0.6, [[1, 1, 0.35], [2, 0.7, 0.25], [4, 0.4, 0.12]], 'sawtooth'),
    chime: (b, at, hz, len, g) => struck(b, at, hz, g, [[1, 1, 2.4], [2.76, 0.4, 1.1], [5.4, 0.18, 0.5]]),
    glass: (b, at, hz, len, g) => held(b, at, hz, len, g, { type: 'sine', spread: [-3, 4], cut: 6000, attack: 0.09, release: 0.7, vibrato: 6 }),
    bass: (b, at, hz, len, g) => held(b, at, hz, len, g, { type: 'triangle', spread: [0], cut: 700, attack: 0.02, release: 0.2 }),
    string: (b, at, hz, len, g) => held(b, at, hz, len * 0.7, g, { cut: 1300, attack: 0.015, release: 0.08 }),
    viola: (b, at, hz, len, g) => held(b, at, hz, len, g, { cut: 1500, attack: 0.16, release: 0.4, vibrato: 12 }),
    violin: (b, at, hz, len, g) => held(b, at, hz, len * 0.95, g, { cut: 3600, attack: 0.03, release: 0.12, vibrato: 14 }),
    brass: (b, at, hz, len, g) => held(b, at, hz, len, g, { cut: 900, spread: [-9, 0, 9], attack: 0.09, release: 0.25 }),
    organ: (b, at, hz, len, g) => (held(b, at, hz, len, g, { type: 'square', spread: [-3, 3], cut: 1500, attack: 0.05, release: 0.3 }), held(b, at, hz * 2, len, g * 0.4, { type: 'sine', spread: [0], cut: 6000, attack: 0.05, release: 0.3 })),
    choir: (b, at, hz, len, g) => held(b, at, hz, len, g * 2, { cut: 780, q: 2.2, kind: 'bandpass', spread: [-14, -4, 5, 13], attack: 0.28, release: 0.5, vibrato: 9 }),
    alto: (b, at, hz, len, g) => held(b, at, hz, len, g * 2, { cut: 950, q: 2.4, kind: 'bandpass', attack: 0.12, release: 0.3, vibrato: 18 }),
    soprano: (b, at, hz, len, g) => held(b, at, hz, len, g * 1.6, { cut: 1250, q: 1.6, kind: 'bandpass', attack: 0.12, release: 0.35, vibrato: 20 }),
    guitar: (b, at, hz, len, g) => held(b, at, hz, len * 0.85, g * 0.7, { cut: 1700, attack: 0.005, release: 0.06, drive: true }),
    flute: (b, at, hz, len, g) => (held(b, at, hz, len, g, { type: 'triangle', spread: [0], cut: 2600, attack: 0.05, release: 0.18, vibrato: 10 }), burst(b, at, g * 0.12, 0.09, 'bandpass', hz * 2, 3)),
    pipe: (b, at, hz, len, g) => (held(b, at, hz, len, g, { type: 'sine', spread: [0, 4], cut: 3000, attack: 0.1, release: 0.3, vibrato: 24 }), burst(b, at, g * 0.3, 0.22, 'bandpass', hz * 1.5, 2)),
    taiko: (b, at, hz, len, g) => (thump(b, at, g, 130, 46, 0.6), burst(b, at, g * 0.2, 0.05, 'lowpass', 1800)),
    kick: (b, at, hz, len, g) => thump(b, at, g, 150, 48, 0.16),
    sub: (b, at, hz, len, g) => thump(b, at, g, 62, 42, 0.7),
    wheel: (b, at, hz, len, g) => (thump(b, at, g, 95, 60, 0.22), burst(b, at, g * 0.14, 0.05, 'bandpass', 700)),
    hand: (b, at, hz, len, g) => (thump(b, at, g, 210, 150, 0.14), burst(b, at, g * 0.25, 0.04, 'bandpass', 1500)),
    snare: (b, at, hz, len, g) => (burst(b, at, g, 0.13, 'highpass', 1500), thump(b, at, g * 0.6, 210, 150, 0.08)),
    tap: (b, at, hz, len, g) => burst(b, at, g, 0.03, 'bandpass', 2400, 3),
    knock: (b, at, hz, len, g) => struck(b, at, 1174, g, [[1, 0.5, 0.2], [2.3, 0.4, 0.08]], 'triangle'),
    wood: (b, at, hz, len, g) => struck(b, at, 620, g, [[1, 1, 0.06], [2.6, 0.5, 0.04]], 'triangle'),
    bone: (b, at, hz, len, g) => struck(b, at, 1150, g, [[1, 1, 0.05], [1.7, 0.6, 0.04]], 'triangle'),
    tick: (b, at, hz, len, g) => struck(b, at, 2600, g, [[1, 1, 0.03]], 'square'),
    shard: (b, at, hz, len, g) => struck(b, at, 3300, g, [[1, 0.7, 0.18], [1.52, 0.5, 0.12]]),
    chain: (b, at, hz, len, g) => (burst(b, at, g, 0.09, 'bandpass', 3800, 4), burst(b, at + 0.07, g * 0.7, 0.08, 'bandpass', 4600, 4)),
    anvil: (b, at, hz, len, g) => struck(b, at, 1240, g, [[1, 0.8, 0.5], [1.48, 0.6, 0.35], [2.31, 0.4, 0.2]]),
    bowl: (b, at, hz, len, g) => struck(b, at, 392, g, [[1, 1, 4], [2.71, 0.4, 2.4]]),
  };
  function stop(sec) {
    if (!now) return;
    const { bus } = now,
      t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + sec);
    setTimeout(() => bus.disconnect(), sec * 1000 + 400);
    now = null;
  }
  function play({ id, part }, fresh) {
    const bus = ctx.createGain(),
      lid = filter('lowpass', 18000, 0.5),
      t = ctx.currentTime;
    bus.gain.setValueAtTime(0, t);
    // 首領的第一拍直接炸進來，探索曲慢慢浮上來。
    bus.gain.linearRampToValueAtTime(songs[id].gain, t + (fresh ? 0.04 : 2.5));
    lid.connect(bus).connect(out);
    now = { id, part, bus, lid, tone: null, bar: 0, next: t + 0.08 };
  }
  return {
    begin,
    get playing() {
      return now && { id: now.id, part: now.part, tone: now.tone, bar: now.bar };
    },
    // 每一格畫面叫一次。scene 見 choose()，o 見 measure()。
    update(scene, o) {
      if (!ctx) return;
      const t = ctx.currentTime,
        loud = volume();
      out.gain.setTargetAtTime(loud * 0.6, t, 0.08);
      const want = loud > 0 && ctx.state === 'running' ? choose(scene) : null;
      if (now && now.id !== want?.id) stop(scene.egg || scene.dead ? 0.08 : 1.4);
      if (!want) return;
      const song = songs[want.id];
      if (!now) play(want, !song.bars);
      if (now.tone !== want.tone) {
        const [gain, hz] = tones[(now.tone = want.tone)],
          fast = want.tone === 'mute' ? 0.01 : 0.05;
        now.lid.frequency.setTargetAtTime(hz, t, fast);
        now.bus.gain.cancelScheduledValues(t);
        now.bus.gain.setTargetAtTime(song.gain * gain, t, song.bars && now.bar < 1 ? 0.9 : fast);
      }
      // 分頁剛切回來時落後太多，從現在重新起拍。
      if (now.next < t - 0.1) now.next = t + 0.05;
      while (now.next < t + AHEAD) {
        // 轉段等到小節線。
        if (now.part !== want.part) (now.part = want.part), (now.bar = 0);
        const part = song.parts[now.part],
          sec = cell(part);
        for (const n of measure(song, part, now.bar, o)) voices[n.voice](now.lid, now.next + n.at * sec, n.midi === null ? 0 : hertz(n.midi), n.len * sec, n.gain);
        now.next += barOf(part, now.bar).reduce((a, b) => a + b, 0) * sec;
        now.bar++;
      }
    },
    quit() {
      if (now) stop(0.6);
    },
    names: Object.keys(voices),
  };
}
