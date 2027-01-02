// 紫藤城的工匠聲。走近哪一家，就聽見哪一家在做活：金街的鐘擺和銀器、水街的絞索和甩布、木街的刨子和木槌、火街的鐵砧、土街的鑿子和石磬。
// 全部現場合成，不下載檔案。一次最多兩家出聲，入夜以後收工，只剩鐘擺和石磬。花浪掃過頭頂時，簷鈴會響幾下。
import { index } from './town-plan.js';
import { breath } from './breath.js';

const { max, min, hypot, random, sin, cos, exp } = Math;
export const FAR = 44;
// 五聲音階，石磬和簷鈴都用它，和五口鐘合得起來。
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
// 一段是幾個音：{ at, hz, leaves } 是敲出來的，{ at, air } 是擦出來的。
const hit = (at, hz, leaves, k = 1) => ({ at, hz, leaves, k });
const rub = (at, from, to, q, len, k = 1, type = 'bandpass') => ({ at, air: [type, from, to, q, len], k });
const IRON = [[1, 0.13, 0.55], [2.76, 0.1, 0.9], [5.4, 0.06, 0.4], [8.9, 0.03, 0.18]],
  SILVER = [[1, 0.07, 0.7], [2.41, 0.045, 0.4], [4.2, 0.02, 0.2]],
  BLOCK = [[1, 0.3, 0.07], [2.3, 0.12, 0.045], [3.9, 0.05, 0.02]],
  ROCK = [[1, 0.14, 0.05], [1.9, 0.08, 0.035]],
  CHIME = [[1, 0.13, 2.8], [1.52, 0.05, 1.5], [2.9, 0.03, 0.7]],
  TICK = [[1, 0.17, 0.04], [1.7, 0.08, 0.025]];
const row = (n, gap, fn) => Array.from({ length: n }, (_, k) => fn(k * gap * (0.97 + 0.06 * random()), k));
// rest 是兩段之間歇多久。night 是入夜以後還響不響。
export const trades = {
  鐘錶: { rest: 0, night: true, play: () => [...row(4, 1, (t, k) => hit(t, k % 2 ? 1480 : 1960, TICK)), ...(random() < 0.12 ? [hit(0.5, 1320, SILVER, 0.7), hit(1, 1056, SILVER, 0.7)] : [])], long: 4 },
  銀器: { rest: 5, play: () => row(5 + ((random() * 4) | 0), 0.24, (t, k) => hit(t, 2100 + 160 * (k % 3), SILVER, 0.5 + 0.25 * (k % 2))), long: 2.4 },
  金工: { rest: 7, play: () => [...row(3, 0.5, (t) => rub(t, 5200, 3600, 3, 0.3, 0.16)), ...row(3, 0.3, (t) => hit(1.8 + t, 1750, SILVER, 0.6))], long: 3 },
  纜繩: { rest: 6, play: () => [...row(9, 0.19, (t, k) => hit(t, 620 + 30 * (k % 2), BLOCK, 0.34)), rub(0.1, 210, 320, 7, 1.7, 0.5)], long: 2.2 },
  帆布: { rest: 8, play: () => row(3, 0.9, (t) => rub(t, 900, 260, 0.8, 0.34, 0.5)), long: 3 },
  染坊: { rest: 5, play: () => [...row(3, 0.85, (t) => rub(t, 1500, 420, 0.8, 0.3, 0.55)), ...row(7, 0.16, (t, k) => hit(2.7 + t * (1 + 0.1 * k), 900 + 500 * random(), [[1, 0.05, 0.06]], 0.8))], long: 4 },
  木器: { rest: 4, play: () => [...row(4, 0.72, (t, k) => rub(t, 1500, 3100 + 200 * k, 1.1, 0.42, 0.42)), hit(3.3, 300, BLOCK, 0.5), hit(3.55, 270, BLOCK, 0.4)], long: 3.8 },
  木輪: { rest: 5, play: () => row(6, 0.42, (t, k) => hit(t, 205 + 22 * k, BLOCK, 0.75)), long: 2.7 },
  紙坊: { rest: 7, play: () => row(3, 1.1, (t) => rub(t, 700, 1700, 0.7, 0.7, 0.3)), long: 3.4 },
  刀具: {
    rest: 3.4,
    // 一重兩輕，偶爾淬一次火。
    play: () => [...row(4, 0.98, (t) => [hit(t, 520, IRON, 1), hit(t + 0.34, 690, IRON, 0.42), hit(t + 0.52, 690, IRON, 0.34)]).flat(), ...(random() < 0.35 ? [rub(4.1, 5200, 2100, 0.5, 1.5, 0.5, 'highpass')] : [])],
    long: 4.6,
  },
  鍋具: { rest: 6, play: () => row(6, 0.3, (t, k) => hit(t, 430 + 45 * (k % 3), SILVER, 0.9)), long: 2.2 },
  玻璃: { rest: 9, play: () => [rub(0, 380, 620, 1.4, 1.6, 0.3), hit(2, 2350, SILVER, 0.5), hit(2.5, 2820, SILVER, 0.35)], long: 3 },
  石器: {
    rest: 4,
    night: true,
    play: (dark) => (dark || random() < 0.4 ? row(4, 0.62, (t) => hit(t, 392 * SCALE[(random() * 5) | 0], CHIME, 0.8)) : row(8, 0.27, (t, k) => (k === 4 ? [] : [hit(t, 1250 + 90 * (k % 3), ROCK, 0.9), rub(t, 3200, 1800, 1.2, 0.05, 0.25)])).flat()),
    long: 2.8,
  },
};
export const makers = [...index.values()].filter((q) => !q.ghost && q.type === 0 && trades[q.name]).map((q) => ({ id: q.id, name: q.name, x: q.east + sin(q.angle) * (q.depth / 2), z: q.south + cos(q.angle) * (q.depth / 2) }));

// host：audio() 聲音環境、volume() 零到一、quiet() 要不要安靜。
export function createCraftSounds(host) {
  const next = new Map();
  let bus = null,
    grain = null,
    hush = 1,
    last = null;
  function open(ctx) {
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate),
      d = b.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = random() * 2 - 1;
    grain = b;
  }
  function say(ctx, notes, loud, side) {
    const g = ctx.createGain(),
      pan = ctx.createStereoPanner(),
      t0 = ctx.currentTime + 0.02;
    g.gain.value = loud;
    pan.pan.value = side;
    g.connect(pan).connect(bus);
    let end = 0;
    for (const o of notes) {
      const t = t0 + o.at;
      if (o.air) {
        const [type, a, b, q, len] = o.air,
          n = ctx.createBufferSource(),
          f = ctx.createBiquadFilter(),
          e = ctx.createGain();
        n.buffer = grain;
        n.loop = true;
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(a, t);
        f.frequency.exponentialRampToValueAtTime(b, t + len);
        e.gain.setValueAtTime(0.0001, t);
        e.gain.exponentialRampToValueAtTime(max(0.0002, 0.65 * o.k), t + len * 0.25);
        e.gain.exponentialRampToValueAtTime(0.0001, t + len);
        n.connect(f).connect(e).connect(g);
        n.start(t, random() * 0.5);
        n.stop(t + len + 0.02);
        end = max(end, o.at + len);
      } else
        for (const [n, v, len] of o.leaves) {
          const w = ctx.createOscillator(),
            e = ctx.createGain();
          w.frequency.value = o.hz * n;
          e.gain.setValueAtTime(0.0001, t);
          e.gain.exponentialRampToValueAtTime(max(0.0002, v * o.k), t + 0.003);
          e.gain.exponentialRampToValueAtTime(0.0001, t + len);
          w.connect(e).connect(g);
          w.start(t);
          w.stop(t + len + 0.02);
          end = max(end, o.at + len);
        }
    }
    setTimeout(() => pan.disconnect(), (end + 0.3) * 1000);
  }
  return {
    // at 是人站的地方，yaw 是鏡頭朝哪裡，dark 是不是入夜。
    update(at, yaw, dark) {
      const ctx = host.audio();
      if (!ctx || ctx.state !== 'running') return;
      if (!bus) open(ctx);
      const now = ctx.currentTime,
        want = host.quiet() || at.y > 30 ? 0 : host.volume();
      if (want !== hush) bus.gain.setTargetAtTime((hush = want), now, 0.15);
      if (!want) return void (last = null);
      const side = (x, z) => min(0.85, max(-0.85, ((x - at.x) * cos(yaw) - (z - at.z) * sin(yaw)) / 14));
      // 最近的兩家。
      let a = null,
        b = null;
      for (const o of makers) {
        const d = hypot(o.x - at.x, o.z - at.z);
        if (d > FAR || (dark && !trades[o.name].night)) continue;
        if (!a || d < a.d) ((b = a), (a = { o, d }));
        else if (!b || d < b.d) b = { o, d };
      }
      for (const q of [a, b]) {
        if (!q || now < (next.get(q.o.id) ?? 0)) continue;
        const w = trades[q.o.name];
        next.set(q.o.id, now + w.long + w.rest * (0.7 + 0.8 * random()));
        say(ctx, w.play(dark), (1 - q.d / FAR) ** 2 * (q === a ? 0.85 : 0.5), side(q.o.x, q.o.z));
      }
      // 花浪的前緣剛過頭頂。速度和 wisteria.js 的 uWave 一樣。
      const front = (breath.clock.value % 24) * 50 - 60 - hypot(at.x, at.z);
      if (last !== null && last < 0 && front >= 0 && front < 60) say(ctx, [rub(0, 420, 1500, 0.5, 2.6, 0.22), ...row(5, 0.27, (t, k) => hit(0.3 + t, 1046 * SCALE[(k * 2) % 5], [[1, 0.035, 1.8], [2.76, 0.012, 0.7]], 1 - k * 0.12))], 0.8, 0);
      last = front;
    },
  };
}
