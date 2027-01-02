// 程式合成的環境音：林風、樹根摩擦、換位低鳴、腳步。
export function createSound() {
  let ctx,
    out,
    noise,
    volume = 0.6;
  function start() {
    if (ctx) {
      ctx.resume();
      return;
    }
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(),
      lp = ctx.createBiquadFilter(),
      g = ctx.createGain(),
      lfo = ctx.createOscillator(),
      depth = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    g.gain.value = 0.05;
    lfo.frequency.value = 0.09;
    depth.gain.value = 0.025;
    lfo.connect(depth).connect(g.gain);
    src.connect(lp).connect(g).connect(out);
    src.start();
    lfo.start();
  }
  function burst(when, dur, freq, q, gain, pan = 0) {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain(),
      p = ctx.createStereoPanner();
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    p.pan.value = pan;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f).connect(g).connect(p).connect(out);
    s.start(when, Math.random() * 2, dur + 0.05);
  }
  function tone(when, dur, from, to, gain, type = 'sine') {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, when);
    o.frequency.exponentialRampToValueAtTime(to, when + dur);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(out);
    o.start(when);
    o.stop(when + dur + 0.05);
  }
  const now = () => ctx.currentTime,
    on =
      (f) =>
      (...a) => {
        if (ctx && a[0] !== 0) f(...a);
      };
  // 猿人：g 是遠近音量，p 是左右。壺聲是悶悶的水聲。
  const ape = {
    slosh: on((g, p, n = 2, faster = false) => {
      let t = now();
      for (let i = 0; i < n; i++) {
        burst(t, 0.2, 210 + Math.random() * 130, 5, 0.75 * g, p);
        tone(t, 0.15, 170 + Math.random() * 60, 95, 0.2 * g);
        t += faster ? 0.27 - i * 0.03 : 0.24;
      }
    }),
    roar: on((g, p) => {
      const t = now();
      tone(t, 0.75, 150, 62, 0.42 * g, 'sawtooth');
      burst(t, 0.75, 420, 1.4, 0.95 * g, p);
      for (let i = 1; i < 5; i++) burst(t + i * 0.13, 0.12, 95, 2, 0.9 * g, p);
    }),
    windup: on((g, p) => {
      const t = now();
      burst(t, 0.12, 260, 5, 0.8 * g, p);
      tone(t + 0.2, 0.62, 70, 145, 0.34 * g, 'sawtooth');
    }),
    scrape: on((g, p) => {
      const t = now();
      for (let i = 0; i < 3; i++) burst(t + i * 0.27, 0.22, 850, 1.1, 0.55 * g, p);
    }),
    gulp: on((g, p) => {
      const t = now();
      for (let i = 0; i < 6; i++) {
        tone(t + i * 0.45, 0.16, 240, 110, 0.3 * g);
        burst(t + i * 0.45, 0.14, 300, 4, 0.5 * g, p);
      }
    }),
    empty: on((g, p) => {
      const t = now();
      tone(t, 0.5, 330, 300, 0.2 * g);
      burst(t, 0.3, 700, 8, 0.4 * g, p);
    }),
    whoosh: on((g, p) => burst(now(), 0.32, 480, 0.8, 0.8 * g, p)),
    thud: on((g, p) => {
      const t = now();
      tone(t, 0.4, 88, 30, 0.75 * g);
      burst(t, 0.28, 180, 0.8, 0.9 * g, p);
    }),
    fall: on((g, p) => {
      const t = now();
      tone(t, 0.9, 135, 45, 0.34 * g, 'sawtooth');
      burst(t + 0.75, 0.4, 110, 0.9, 0.9 * g, p);
    }),
    shatter: on((g, p) => {
      const t = now();
      for (let i = 0; i < 7; i++) burst(t + Math.random() * 0.18, 0.13, 1900 + Math.random() * 2600, 7, 0.45 * g, p);
    }),
  };
  // 音樂盒：C 小調 3/4 拍、每分鐘 72 拍的原創短曲（audio.md 第 5 節）。戰鬥越後面越走音，最後只剩十秒獨奏。
  const midi = (n) => 440 * 2 ** ((n - 69) / 12),
    SONG = [
      [72, 1],
      [75, 1],
      [74, 1],
      [72, 1],
      [67, 2],
      [68, 1],
      [72, 1],
      [71, 1],
      [67, 3],
      [72, 1],
      [75, 1],
      [79, 1],
      [77, 1],
      [74, 2],
      [75, 1],
      [74, 1],
      [71, 1],
      [72, 3],
    ],
    BASS = [36, 43, 44, 43, 36, 41, 43, 36];
  let quiet = false,
    song = { mode: '', wreck: 0 },
    songAt = 0,
    songI = 0,
    bar = 0,
    bassAt = 0,
    songTimer;
  function pluck(when, f, gain) {
    for (const [k, g, d] of [
      [1, 1, 1.5],
      [3.01, 0.22, 0.5],
      [6.2, 0.07, 0.2],
    ]) {
      const o = ctx.createOscillator(),
        a = ctx.createGain();
      o.frequency.value = f * k;
      a.gain.setValueAtTime(gain * g, when);
      a.gain.exponentialRampToValueAtTime(0.0001, when + d);
      o.connect(a).connect(out);
      o.start(when);
      o.stop(when + d + 0.05);
    }
  }
  function brass(when, f, gain) {
    const o = ctx.createOscillator(),
      l = ctx.createBiquadFilter(),
      a = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = f;
    l.type = 'lowpass';
    l.frequency.setValueAtTime(140, when);
    l.frequency.linearRampToValueAtTime(420, when + 0.25);
    a.gain.setValueAtTime(0, when);
    a.gain.linearRampToValueAtTime(gain, when + 0.12);
    a.gain.exponentialRampToValueAtTime(0.0001, when + 1.9);
    o.connect(l).connect(a).connect(out);
    o.start(when);
    o.stop(when + 2);
  }
  function playSong() {
    if (!ctx || !song.mode) return;
    if (quiet) {
      songAt = bassAt = ctx.currentTime + 0.2;
      return;
    }
    const beat = 60 / 72,
      w = song.wreck;
    while (songAt < ctx.currentTime + 0.35) {
      const [n, len] = SONG[songI++ % SONG.length],
        off = (Math.random() - 0.5) * (0.18 + w * 0.5);
      if (Math.random() > w * 0.08)
        pluck(songAt + Math.random() * w * 0.09, midi(n + 12 + off - 0.12), song.mode === 'fight' ? 0.075 : 0.11);
      songAt += len * beat * (1 + (Math.random() - 0.4) * w * 0.12);
    }
    while (song.mode === 'fight' && bassAt < ctx.currentTime + 0.35) {
      const n = BASS[bar++ % BASS.length];
      brass(bassAt, midi(n), 0.2);
      for (const k of [1, 2]) burst(bassAt + k * beat, 0.1, 5200, 6, 0.05 + w * 0.03);
      bassAt += beat * 3;
    }
  }
  const yule = {
    hush(on) {
      quiet = on;
    }, // 開選單時音樂停下
    music(mode, wreck = 0) {
      if (mode !== song.mode) {
        songI = bar = 0;
        songAt = bassAt = (ctx?.currentTime ?? 0) + (mode === 'ten' ? 0.05 : 0.6);
      }
      song = { mode, wreck };
      clearInterval(songTimer);
      if (mode && ctx) songTimer = setInterval(playSong, 110);
    },
    bell() {
      if (!ctx) return;
      const t = now();
      for (let i = 0; i < 6; i++) {
        const f = [659, 523, 587, 392, 523, 392][i],
          w = t + i * 0.5;
        for (const [k, g, d] of [
          [0.5, 0.35, 2.6],
          [1, 1, 2.2],
          [1.19, 0.45, 1.4],
          [2, 0.5, 1.1],
          [2.74, 0.28, 0.7],
          [5.4, 0.1, 0.3],
        ]) {
          const o = ctx.createOscillator(),
            a = ctx.createGain();
          o.frequency.value = f * k;
          a.gain.setValueAtTime(0.11 * g, w);
          a.gain.exponentialRampToValueAtTime(0.0001, w + d);
          o.connect(a).connect(out);
          o.start(w);
          o.stop(w + d + 0.05);
        }
      }
    },
    drag: on((g, p) => {
      const t = now();
      for (let i = 0; i < 9; i++) {
        burst(t + i * 0.105, 0.2, 700 + i * 130, 0.9, (0.3 + i * 0.07) * g, p);
        if (i % 2) burst(t + i * 0.105, 0.1, 3400 + Math.random() * 900, 14, 0.4 * g, p);
      }
    }),
    scuff: on((g, p) => {
      const t = now();
      burst(t, 0.34, 620, 0.8, 0.4 * g, p);
      burst(t + 0.1, 0.16, 3300, 16, 0.2 * g, p);
    }),
    rustle: on((g, p) => {
      const t = now();
      for (let i = 0; i < 6; i++) burst(t + i * 0.18, 0.16, 1100 + Math.random() * 700, 0.8, 0.5 * g, p);
    }),
    burstSnow: on((g, p) => {
      const t = now();
      burst(t, 0.7, 320, 0.6, 1.1 * g, p);
      burst(t, 0.35, 2600, 0.7, 0.6 * g, p);
      tone(t, 0.3, 95, 40, 0.5 * g);
    }),
    snowfall: on((g, p) => {
      const t = now();
      burst(t, 0.9, 240, 0.5, 1.2 * g, p);
      burst(t + 0.05, 0.6, 1200, 0.6, 0.45 * g, p);
      tone(t, 0.35, 70, 32, 0.6 * g);
    }),
  };
  const mine = {
    swing: (heavy) => {
      if (ctx) burst(now(), heavy ? 0.3 : 0.2, heavy ? 1100 : 1700, 1, 0.3);
    },
    hit: (heavy) => {
      if (!ctx) return;
      const t = now();
      burst(t, 0.09, 2600, 1.2, 0.55);
      burst(t, 0.16, 260, 1, heavy ? 0.9 : 0.55);
      if (heavy) tone(t, 0.22, 130, 52, 0.4);
    },
    hurt: () => {
      if (!ctx) return;
      const t = now();
      tone(t, 0.28, 120, 42, 0.6);
      burst(t, 0.2, 340, 0.9, 0.8);
    },
    potion: () => {
      if (ctx) for (let i = 0; i < 3; i++) tone(now() + 0.2 + i * 0.17, 0.1, 420, 260, 0.13);
    },
  };
  return {
    start,
    ...ape,
    ...yule,
    ...mine,
    setVolume(v) {
      volume = v;
      if (out) out.gain.value = v;
    },
    creak(seconds) {
      if (!ctx) return;
      for (let t = 0; t < seconds; t += 0.16 + Math.random() * 0.2) {
        burst(
          ctx.currentTime + t,
          0.22 + Math.random() * 0.3,
          130 + Math.random() * 260,
          9,
          0.5 + (t / seconds) * 0.5,
          Math.random() * 1.6 - 0.8,
        );
      }
      tone(ctx.currentTime, seconds, 38, 58, 0.25);
    },
    warp() {
      if (!ctx) return;
      tone(ctx.currentTime, 1.5, 92, 31, 0.6);
      burst(ctx.currentTime, 0.9, 300, 0.8, 0.45);
    },
    step() {
      if (!ctx) return;
      burst(ctx.currentTime, 0.11, 500 + Math.random() * 350, 1.2, 0.13);
    },
    coin() {
      if (!ctx) return;
      [1760, 2350, 2090].forEach((f, i) => tone(ctx.currentTime + i * 0.06, 0.22, f, f * 0.99, 0.09));
    },
    crystal() {
      if (!ctx) return;
      tone(ctx.currentTime, 1.1, 900, 1500, 0.12);
      tone(ctx.currentTime + 0.08, 1.1, 1350, 2100, 0.08);
    },
    arrive() {
      if (!ctx) return;
      [523, 659, 784].forEach((f, i) => tone(ctx.currentTime + i * 0.18, 1.6, f, f * 1.001, 0.14));
    },
  };
}
