// 配樂的播放。什麼時候放哪一首在 score-plan.js，這裡只管下載、接成循環、淡入淡出和把音樂悶下去。
import { createAssets } from '../../shared/assets/assets.js';
import { choose, roles, songs } from './score-plan.js';

const { min, max, sqrt, cos, sin, PI } = Math;
const tones = { full: [1, 18000], soft: [0.45, 18000], low: [0.45, 350], far: [0.4, 900], mute: [0, 350] };
// 走回三分鐘內聽過的地方，從剛才停下的地方接著放。
const BACK = 180;
// 在兩區交界來回走，要待滿幾秒才換探索曲。
const SETTLE = 3;
// 各首的錄音大小聲不同，解開以後量一次，調到一樣響。
const LEVEL = 0.12;
const phone = matchMedia('(pointer: coarse)').matches;

// 檔頭裡的循環點，一秒 48000 格。
function marks(data) {
  const text = new TextDecoder('latin1').decode(new Uint8Array(data, 0, min(8192, data.byteLength))),
    at = (k) => +(text.match(new RegExp(k + '=(\\d+)'))?.[1] ?? NaN) / 48000,
    [a, b] = [at('LOOPSTART'), at('LOOPEND')];
  return b - a > 5 ? [a, b] : null;
}
// 把尾巴和開頭疊在一起，第二圈起從疊好的地方接，聽不出接縫。傳回循環的起點和終點。
function knit(buffer, { end, tail, sum }) {
  const rate = buffer.sampleRate,
    from = Math.round(end * rate),
    n = min(Math.round(tail * rate), buffer.length - from);
  if (n <= 0) return [0, min(end, buffer.duration)];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const x = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const a = (((i + 1) / n) * PI) / 2;
      x[from + i] = sum ? x[from + i] + x[i] : cos(a) * x[from + i] + sin(a) * x[i];
    }
  }
  return [n / rate, (from + n) / rate];
}
function loudness(buffer) {
  const x = buffer.getChannelData(0);
  let s = 0,
    n = 0;
  for (let i = 0; i < x.length; i += 97) ((s += x[i] * x[i]), n++);
  return sqrt(s / max(1, n));
}

export function createScore(volume) {
  const stores = new Map(),
    files = new Map(),
    discs = new Map(),
    // 下載不到或解不開的，這次就不再試，改放替補。
    dead = new Set(),
    left = new Map();
  let ctx = null,
    out = null,
    now = null,
    // 正在準備的那一首。準備好以前原本的繼續放。
    due = null,
    // 剛換到的地方，以及什麼時候換的。
    fresh = { id: null, t: 0 };
  function begin(context) {
    if (ctx) return;
    ctx = context;
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -12;
    press.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(press).connect(ctx.destination);
  }
  // 借別層的檔案，用那一層自己的清單。沒有清單的檔案就在站上。
  function store(floor) {
    if (!stores.has(floor)) stores.set(floor, createAssets({ base: new URL(`../floor-${floor}/`, import.meta.url), manifest: floor === '061' ? './asset-manifest.json' : undefined }));
    return stores.get(floor);
  }
  const fetchOf = (id) => {
    if (!files.has(id)) files.set(id, store(songs[id].floor).bytes(songs[id].file).catch((e) => (files.delete(id), Promise.reject(e))));
    return files.get(id);
  };
  async function press(id) {
    const data = await fetchOf(id),
      cue = songs[id].cue ?? (songs[id].loop ? null : marks(data)),
      // 手機解成取樣率低一些的，省記憶體。
      reader = phone ? new OfflineAudioContext(2, 1, 32000) : ctx,
      buffer = await reader.decodeAudioData(data);
    // 解開以後原檔就不能再用了。
    files.delete(id);
    return { buffer, loop: songs[id].loop ? knit(buffer, songs[id].loop) : (cue ?? [0, buffer.duration]), gain: min(1.8, max(0.25, LEVEL / max(0.01, loudness(buffer)))) };
  }
  // 一首解開以後有幾十 MB，只留最近用的幾首。
  function disc(id) {
    const o = discs.get(id) ?? press(id);
    discs.delete(id);
    discs.set(id, o);
    for (const k of discs.keys()) {
      if (discs.size <= (phone ? 2 : 3)) break;
      if (k !== id && k !== now?.id) discs.delete(k);
    }
    return o;
  }
  const real = (id) => (dead.has(id) ? (songs[id].spare && !dead.has(songs[id].spare) ? songs[id].spare : null) : id);
  function stop(sec) {
    if (!now) return;
    const t = ctx.currentTime,
      { bus, source, id, disc: d, since, from } = now;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + sec);
    source.stop(t + sec + 0.05);
    source.onended = () => bus.disconnect();
    const [a, b] = d.loop,
      at = from + t - since;
    left.set(id, { at: at < b ? at : a + ((at - a) % (b - a)), t });
    now = null;
  }
  function start(id, d, tone) {
    const role = roles[songs[id].role],
      t = ctx.currentTime,
      bus = ctx.createGain(),
      lid = ctx.createBiquadFilter(),
      hush = ctx.createGain(),
      source = ctx.createBufferSource(),
      was = left.get(id),
      from = songs[id].role === 'calm' && was && t - was.t < BACK ? was.at : 0;
    stop(role.fall);
    lid.type = 'lowpass';
    lid.frequency.value = tones[tone][1];
    hush.gain.value = tones[tone][0];
    source.buffer = d.buffer;
    source.loop = true;
    [source.loopStart, source.loopEnd] = d.loop;
    source.connect(lid).connect(hush).connect(bus).connect(out);
    bus.gain.setValueAtTime(0, t);
    bus.gain.linearRampToValueAtTime(role.gain * d.gain, t + role.rise);
    source.start(t, from);
    now = { id, bus, lid, hush, source, disc: d, tone, since: t, from };
  }
  return {
    begin,
    get playing() {
      return now && { id: now.id, tone: now.tone, loading: due };
    },
    // 每一格畫面叫一次。scene 見 choose()。
    update(scene) {
      if (!ctx) return;
      const t = ctx.currentTime,
        loud = volume();
      out.gain.setTargetAtTime(loud, t, 0.08);
      const want = loud > 0 && ctx.state === 'running' ? choose(scene) : null,
        id = want && real(want.id);
      if (!id) {
        due = null;
        if (now) stop(scene.egg || scene.dead ? 0.08 : 1.6);
        return;
      }
      if (now?.id === id) {
        due = null;
        fresh.id = id;
        if (now.tone !== want.tone) {
          const [gain, hz] = tones[(now.tone = want.tone)],
            fast = want.tone === 'mute' ? 0.01 : 0.05;
          now.lid.frequency.setTargetAtTime(hz, t, fast);
          now.hush.gain.setTargetAtTime(gain, t, fast);
        }
        return;
      }
      if (due === id) return;
      if (fresh.id !== id) fresh = { id, t };
      if (now && [now.id, id].every((k) => songs[k].role === 'calm') && t - fresh.t < SETTLE) return;
      due = id;
      disc(id).then(
        (d) => {
          // 準備的時候人已經走到別處，就不放了。
          if (due !== id) return;
          due = null;
          start(id, d, want.tone);
          // 出城以後先把戰鬥曲抓下來，開打才接得上。
          if (songs[id].role === 'calm' && !['day', 'dusk', 'night', 'harbor'].includes(id)) for (const k of ['battle', 'elite']) if (!discs.has(k) && !dead.has(k)) fetchOf(k).catch(() => {});
        },
        (e) => {
          console.warn('[floor-043] music', id, e);
          discs.delete(id);
          dead.add(id);
          if (due === id) due = null;
        },
      );
    },
    quit() {
      due = null;
      if (now) stop(0.6);
    },
  };
}
