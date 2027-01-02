// LINK START 過場的聲音。全部由程式算出來：不用下載，也不用等遊戲載完。
// 原本借用遊戲的音效包，可是那包要等載完才有，輸出又要等按過「進入第 93 層」才建立，所以從頭到尾沒有聲音（層主 2026-12-27）。
// 登入畫面一出現，就用離線的聲音裝置在背後先算好（不需要手指准許）；播的時候只放現成的，手機一邊載入也不吃力。
// 音高照接著響起的城裡音樂（D 大調）：五感往上走到 A，衝進去時停在 A 的和弦上越來越滿，到了落在 D。
import { context } from './context.mjs';

const { random, exp, min } = Math,
  RATE = 44100,
  LATE = 300, // 毫秒
  [A5, B5, D6, E6, FS6, A6, D7] = [880, 987.77, 1174.66, 1318.51, 1479.98, 1760, 2349.32],
  SENSES = [A5, B5, D6, E6, A6],
  // 光柱掠過的叮聲輪流用這幾個音，都在同一個調裡，再密也不會打架
  SPARKS = [A5, D6, E6, A6, FS6, D7, B5, A6];

const noise = (ac, sec, sides, f) => {
  const b = ac.createBuffer(sides, sec * RATE, RATE);
  for (let c = 0; c < sides; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = f(i / RATE);
  }
  return b;
};
// 一張工作檯：在離線的裝置上，從第 from 秒開始擺音源。
// 曲線寫成 [第幾秒, 值, 第幾秒, 值, …]，中間照倍數變，所以不能寫 0，最小寫 1e-4
function bench(ac, room, hiss, from) {
  const gain = (v, to) => {
      const g = ac.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    },
    curve = (param, t, list) => {
      param.setValueAtTime(list[1], t + list[0]);
      for (let i = 2; i < list.length; i += 2) param.exponentialRampToValueAtTime(list[i + 1], t + list[i]);
    },
    // 往左右偏 pan，送 wet 到回音
    side = (pan, wet) => {
      const p = ac.createStereoPanner();
      p.pan.value = pan;
      p.connect(ac.destination);
      if (wet) p.connect(gain(wet, room));
      return p;
    },
    // 一個音源照 amp 變大變小，可以先過 filter（種類、頻率曲線、Q）
    put = (source, amp, t, to, filter) => {
      const g = gain(0, to);
      curve(g.gain, t, amp);
      if (filter) {
        const f = ac.createBiquadFilter();
        f.type = filter[0];
        f.Q.value = filter[2] ?? 0.7;
        curve(f.frequency, t, filter[1]);
        source.connect(f).connect(g);
      } else source.connect(g);
      source.stop(t + amp.at(-2) + 0.02);
    },
    osc = (type, freq, amp, t, to, filter) => {
      const s = ac.createOscillator();
      s.type = type;
      curve(s.frequency, t, freq);
      s.start(t);
      put(s, amp, t, to, filter);
    };
  return {
    tone: (type, freq, amp, { at = 0, pan = 0, wet = 0.34, filter = null } = {}) =>
      osc(type, freq, amp, from + at, side(pan, wet), filter),
    // 玻璃鐘：幾個泛音疊起來，越高的越快消失
    bell(f, power, long, { at = 0, pan = 0, wet = 0.34 } = {}) {
      const to = side(pan, wet);
      for (const [k, g, d] of [
        [1, 1, 1],
        [2.003, 0.4, 0.55],
        [3.01, 0.2, 0.35],
        [5.43, 0.1, 0.15],
      ])
        osc('sine', [0, f * k], [0, 1e-4, 0.004, power * g, long * d, 1e-4], from + at, to);
    },
    // 風：雜訊過一個會移動的濾波器
    wind(filter, amp, { at = 0, pan = 0, wet = 0.17 } = {}) {
      const s = ac.createBufferSource();
      s.buffer = hiss;
      s.loop = true;
      s.start(from + at, random() * 1.5);
      put(s, amp, from + at, side(pan, wet), filter);
    },
  };
}

// 每一段：佔幾秒（連餘音）、怎麼畫
const CLIPS = {
  // 按下登入：認得你了
  press: [
    1.8,
    k => {
      k.tone('sine', [0, 210, 0.11, 92], [0, 1e-4, 0.006, 0.36, 0.2, 1e-4], { wet: 0.1 });
      k.bell(D6, 0.2, 0.8);
      k.bell(A6, 0.18, 1.1, { at: 0.09 });
    },
  ],
  // 五感一項一項接上：一聲比一聲高，由左走到右
  ...Object.fromEntries(
    SENSES.map((f, i) => {
      const pan = (i - 2) * 0.28;
      return [
        `sense${i}`,
        [
          1.9,
          k => {
            k.wind(['bandpass', [0, 5200], 1.4], [0, 0.2, 0.035, 1e-4], { pan, wet: 0 });
            k.bell(f, 0.27 - i * 0.012, 1.2, { pan });
          },
        ],
      ];
    }),
  ),
  // LINK START：字跳出來一聲，接著風越來越急、和弦越來越滿、兩旁的光一道一道掠過，到白光那一下（1.18 秒）放開
  dive: [
    2.9,
    k => {
      k.tone('sine', [0, 160, 0.16, 62], [0, 1e-4, 0.006, 0.36, 0.5, 1e-4], { wet: 0.12 });
      for (const [f, pan] of [
        [A5, -0.4],
        [E6, 0.4],
      ])
        k.bell(f, 0.17, 0.9, { pan });
      for (const pan of [-0.75, 0.75])
        k.wind(
          ['bandpass', [0, 300, 1.18, pan < 0 ? 3600 : 4700, 2, 700], 0.9],
          [0, 0.05, 0.3, 0.09, 1.18, 0.8, 1.34, 0.2, 2, 1e-4],
          { pan },
        );
      for (const [i, f] of [110, 164.81, 220, 246.94, 329.63, 440].entries())
        for (const bend of [0.996, 1.004])
          k.tone('sawtooth', [0, f * bend], [0, 0.004, 0.25, 0.014, 1.16, 0.12, 1.24, 1e-4], {
            pan: (i % 2 ? 1 : -1) * (bend > 1 ? 0.55 : 0.25),
            filter: ['lowpass', [0, 260, 1.18, 6400], 1.2],
          });
      k.tone('triangle', [0, 55, 1.18, 110], [0, 0.03, 1.12, 0.2, 1.28, 1e-4], { wet: 0 });
      for (let i = 0; i < 18; i++) {
        const p = i / 18;
        k.bell(SPARKS[i % 8] * (i % 3 ? 1 : 2), 0.045 + 0.085 * p, 0.22, {
          at: 0.1 + 1.06 * p ** 0.62,
          pan: (i % 2 ? 1 : -1) * (0.35 + 0.6 * p),
        });
      }
    },
  ],
  // 到了：低低一聲落地，風往後散開，D 大調的鐘與和弦慢慢淡掉，接上城裡的音樂
  welcome: [
    4.6,
    k => {
      k.tone('sine', [0, 150, 0.3, 73.42], [0, 1e-4, 0.008, 0.36, 1.2, 1e-4], { wet: 0.08 });
      k.tone('triangle', [0, 300, 0.22, 146.83], [0, 1e-4, 0.006, 0.16, 0.6, 1e-4], { wet: 0.14 });
      for (const pan of [-0.6, 0.6]) k.wind(['lowpass', [0, 9000, 1.5, 420], 0.5], [0, 0.2, 1.7, 1e-4], { pan });
      for (const [i, f] of [146.83, 220, 293.66, 369.99, 440, 659.26].entries())
        for (const bend of [0.998, 1.002])
          k.tone('triangle', [0, f * bend], [0, 1e-4, 0.08, 0.062, 1.2, 0.04, 2.4, 0.013, 3.8, 1e-4], {
            pan: (i % 2 ? 1 : -1) * (bend > 1 ? 0.6 : 0.2),
          });
      [D6, A6, FS6, D7].forEach((f, i) => k.bell(f, 0.21 - i * 0.025, 2.6, { at: i * 0.1, pan: [-0.3, 0.35, -0.55, 0.6][i] }));
    },
  ],
};

// volume、muted：玩家上次的設定，和遊戲的音效同一個算法
export function createLoginSound({
  volume = 70,
  muted = false,
  device = context,
  Off = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext,
} = {}) {
  const level = muted ? 0 : volume / 100,
    clips = {}; // 名稱 → { buffer, at 第幾秒, sec 幾秒 }
  let out = null,
    owed = null; // 聲音還沒算好就按了登入：[哪一聲, 最晚補到什麼時候]
  // 分兩張算：按下登入與五感先要用到。每一張只建一次回音，建一次主程式就要卡十幾毫秒
  const bake = async () => {
    const names = Object.keys(CLIPS),
      late = names.indexOf('dive');
    let hiss, echo;
    for (const page of [names.slice(0, late), names.slice(late)]) {
      const ac = new Off(2, RATE * page.reduce((n, k) => n + CLIPS[k][0], 0), RATE),
        room = ac.createConvolver();
      let y = 0,
        at = 0;
      hiss ??= noise(ac, 2, 1, () => random() * 2 - 1);
      // 回音：一片很大的空白，越晚越悶、越小聲
      echo ??= noise(
        ac,
        1.6,
        2,
        s => (y += (random() * 2 - 1 - y) * (0.12 + 0.6 * exp(-s * 5))) * exp(-s * 3.8) * min(1, s / 0.012),
      );
      room.buffer = echo;
      room.connect(ac.destination);
      const spots = page.map(k => {
        const [sec, draw] = CLIPS[k];
        draw(bench(ac, room, hiss, at));
        return [k, { at: (at += sec) - sec, sec }];
      });
      const buffer = await ac.startRendering();
      for (const [k, spot] of spots) clips[k] = { ...spot, buffer };
      // 晚一點點還來得及，再晚就和下一聲疊在一起
      if (owed && performance.now() < owed[1]) play(owed[0]);
      owed = null;
    }
  };
  const play = name => {
    const c = clips[name];
    if (!c) {
      owed = [name, performance.now() + LATE];
      return;
    }
    const ac = device(),
      s = ac.createBufferSource();
    if (!out) {
      out = ac.createGain();
      out.gain.value = level;
      out.connect(ac.destination);
    }
    s.buffer = c.buffer;
    s.connect(out);
    s.start(ac.currentTime, c.at, c.sec);
  };
  return {
    // 沒有聲音的裝置：過場照播
    ready: level && Off ? bake().catch(() => {}) : Promise.resolve(),
    press: () => play('press'),
    sense: i => play(`sense${i}`),
    dive: () => play('dive'),
    welcome: () => play('welcome'),
    // 按了略過：很快收掉。播完的話讓餘音自己放完
    hush() {
      if (!out) return;
      const t = out.context.currentTime;
      out.gain.setValueAtTime(level, t);
      out.gain.linearRampToValueAtTime(0, t + 0.14);
    },
  };
}
