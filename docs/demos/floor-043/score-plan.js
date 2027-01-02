// 配樂的譜：什麼時候放哪一首、每一拍誰出聲。只有數字，不碰聲音，Node 可以直接測。
// 拍速、拍號、調式和轉段照 floors/floor-043/audio.md。旋律是本層自己寫的，用合成器現場演奏，沒有音檔。
const modes = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  dominant: [0, 1, 4, 5, 7, 8, 10],
  shang: [0, 2, 5, 7, 10],
};
// 音階的第 n 級換成 MIDI 音高。
export const pitch = (root, mode, n) => {
  const s = modes[mode],
    o = Math.floor(n / s.length);
  return root + s[n - o * s.length] + 12 * o;
};
export const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// 一格是一個八分音符。theme 每小節一列，每個音是 [第幾格, 第幾級, 幾格長]。
// chords 是每小節的根音級數。layers：voice 音色，at 哪幾格出聲（beats 是每組第一格），up 比根音高幾級，oct 移幾個八度。
const beats = 'beats',
  each = 'each';
const low = (voice, gain, at = beats, len = 2) => ({ voice, gain, at, len, up: [0], oct: -1 });
const chord = (voice, gain, len) => ({ voice, gain, at: [0], len, up: [0, 2, 4], oct: 0, stack: true });
const arp = (voice, gain, up, oct = 1) => ({ voice, gain, at: each, len: 1, up, oct });
const hit = (voice, gain, at = beats) => ({ voice, gain, at, len: 1, hit: true });
const lead = (voice, gain, oct = 1) => ({ voice, gain, oct, theme: true });

// 探索。whole 是打贏守層戰以後，第五聲補上了。
const flute = [62, 64, 69, 66];
export const songs = {
  market: {
    name: '少一拍的早市', root: 50, mode: 'major', gain: 0.5, bars: 32,
    parts: [{ bpm: 96, meters: [[2, 2, 2, 2]], chords: [0, 4, 5, 3, 0, 2, 3, 4], theme: null, layers: [arp('pluck', 0.3, [0, 4, 7, 4, 9, 7, 4, 2]), low('bass', 0.26, [0, 4], 3), hit('tap', 0.1, [2, 6])], calls: true }],
  },
  meadow: {
    name: '空車', root: 50, mode: 'major', gain: 0.45, bars: 32,
    parts: [{
      bpm: 80, pulse: 3, meters: [[3, 3]], chords: [0, 5, 3, 4, 0, 2, 3, 0],
      theme: [[[0, 4, 4], [4, 5, 2]], [[0, 7, 6]], [[0, 5, 3], [3, 4, 3]], [[0, 1, 6]], [[0, 2, 4], [4, 4, 2]], [[0, 6, 6]], [[0, 5, 2], [2, 4, 2], [4, 1, 2]], [[0, 0, 6]]],
      layers: [hit('wheel', 0.3, [0]), arp('pluck', 0.2, [0, 2, 4, 7, 4, 2]), hit('hand', 0.16, [0, 3, 5]), low('bass', 0.2, [0], 6), lead('viola', 0.2, 1)],
    }],
  },
  gengjun: {
    name: '萬鈞鑄罰', root: 38, mode: 'shang', gain: 0.62,
    parts: [
      { bpm: 76, meters: [[6, 4]], chords: [0, 0, 3, 1], theme: [[[0, 5, 4], [6, 7, 4]], [[0, 8, 6], [6, 7, 2], [8, 6, 2]], [[0, 5, 4], [6, 3, 4]], [[0, 6, 10]]], layers: [low('string', 0.34, each, 1), hit('taiko', 0.6), hit('anvil', 0.18, [6]), chord('brass', 0.14, 9), lead('chime', 0.36, 1)] },
      { bpm: 108, meters: [[2, 2, 2, 2]], chords: [0, 0, 3, 1], theme: [[[0, 5, 2], [2, 6, 2], [4, 7, 4]], [[0, 8, 3], [3, 7, 1], [4, 6, 4]], [[0, 5, 2], [2, 7, 2], [4, 9, 4]], [[0, 8, 2], [2, 6, 2], [4, 5, 4]]], layers: [low('string', 0.36, each, 1), hit('taiko', 0.55, [0, 3, 4, 6]), hit('anvil', 0.2, [2, 6]), chord('brass', 0.18, 7), chord('choir', 0.12, 8), lead('chime', 0.36, 1)] },
    ],
  },
  serentis: {
    name: '深海金繕組曲', root: 42, mode: 'dominant', gain: 0.8,
    parts: [
      { bpm: 150, meters: [[2, 2, 3], [2, 2, 2, 2]], chords: [0, 0, 1, 0], theme: [[[0, 7, 4], [4, 8, 3]], [[0, 9, 4], [4, 8, 4]], [[0, 11, 4], [4, 10, 3]], [[0, 9, 2], [2, 8, 2], [4, 7, 4]]], layers: [hit('sub', 0.4, [0]), arp('string', 0.16, [0, 4, 7, 4, 5, 4, 2, 1], 1), hit('shard', 0.12), lead('glass', 0.34, 1)] },
      { bpm: 150, meters: [[2, 2, 3], [2, 2, 2, 2]], chords: [0, 1, 5, 1], theme: [[[0, 11, 2], [2, 9, 2], [4, 8, 3]], [[0, 7, 2], [2, 8, 2], [4, 9, 4]], [[0, 12, 4], [4, 11, 3]], [[0, 9, 2], [2, 8, 2], [4, 7, 4]]], layers: [hit('sub', 0.45), arp('string', 0.2, [0, 4, 7, 9, 7, 4, 2, 1], 1), hit('shard', 0.16, each), chord('choir', 0.12, 7), lead('soprano', 0.26, 1)] },
    ],
  },
  canggu: {
    name: '朽木殘瓷', root: 38, mode: 'phrygian', gain: 0.6,
    parts: [
      { bpm: 75, meters: [[6, 4]], chords: [0, 1, 0, 6], theme: [[[0, 7, 8]], [[0, 8, 4], [6, 7, 4]], [[2, 4, 4], [6, 5, 4]], [[0, 7, 10]]], layers: [hit('taiko', 0.62), hit('wood', 0.2, [3, 8]), arp('piano', 0.14, [0, 4, 7, 4, 1, 4], 1), lead('pipe', 0.3, 2)] },
      { bpm: 90, meters: [[6, 4]], chords: [0, 1, 5, 6], theme: [[[0, 7, 3], [3, 8, 3], [6, 10, 4]], [[0, 11, 6], [6, 10, 2], [8, 8, 2]], [[0, 7, 3], [3, 5, 3], [6, 4, 4]], [[0, 8, 4], [4, 7, 6]]], layers: [hit('taiko', 0.6, [0, 3, 6, 8]), hit('wood', 0.22, each), arp('piano', 0.18, [0, 4, 7, 4, 1, 4], 1), chord('brass', 0.16, 9), chord('choir', 0.13, 10), lead('pipe', 0.32, 2)] },
    ],
  },
  kael: {
    name: '灰燼聖詠與折翼之刃', root: 38, mode: 'dominant', gain: 1.1,
    parts: [
      { bpm: 180, meters: [[2, 2, 3]], chords: [0, 0, 1, 0, 3, 3, 1, 1], theme: [[[0, 7, 2], [2, 8, 2], [4, 9, 3]], [[0, 11, 4], [4, 9, 3]], [[0, 8, 2], [2, 9, 2], [4, 8, 3]], [[0, 7, 7]], [[0, 10, 2], [2, 11, 2], [4, 12, 3]], [[0, 14, 4], [4, 12, 3]], [[0, 11, 2], [2, 9, 2], [4, 8, 3]], [[0, 8, 4], [4, 7, 3]]], layers: [arp('harpsichord', 0.17, [0, 2, 4, 7, 4, 2, 1], 2), low('guitar', 0.2), hit('kick', 0.42), hit('bone', 0.14, [2, 4]), lead('violin', 0.24, 1)] },
      { bpm: 195, meters: [[2, 2, 2, 2]], chords: [0, 5, 3, 1], theme: [[[0, 14, 6], [6, 12, 2]], [[0, 11, 4], [4, 12, 4]], [[0, 10, 4], [4, 9, 2], [6, 8, 2]], [[0, 8, 4], [4, 11, 4]]], layers: [arp('harpsichord', 0.18, [0, 4, 7, 4, 9, 7, 4, 2], 2), low('guitar', 0.24, each, 1), hit('kick', 0.4, each), hit('snare', 0.24, [2, 6]), chord('choir', 0.16, 8), lead('violin', 0.26, 1)] },
    ],
  },
  targon: {
    name: '縛岩重刑', root: 36, mode: 'dominant', gain: 0.75,
    parts: [
      { bpm: 66, meters: [[6, 4]], chords: [0, 0, 1, 0], theme: [[[0, 7, 6]], [[2, 8, 4], [6, 7, 4]], [[0, 5, 6], [6, 4, 4]], [[0, 7, 10]]], layers: [hit('taiko', 0.68), low('brass', 0.26, [0, 6], 4), hit('bowl', 0.16, [0]), hit('anvil', 0.12, [8]), lead('pipe', 0.24, 2)] },
      { bpm: 84, meters: [[2, 2, 2, 2]], chords: [0, 1, 3, 1], theme: [[[0, 7, 3], [3, 8, 1], [4, 9, 4]], [[0, 8, 6], [6, 7, 2]], [[0, 10, 3], [3, 9, 1], [4, 8, 4]], [[0, 7, 8]]], layers: [hit('taiko', 0.62, [0, 3, 4, 7]), low('brass', 0.26, beats, 2), hit('anvil', 0.16, [2, 6]), chord('choir', 0.15, 8), lead('alto', 0.24, 1)] },
    ],
  },
  gorgon: {
    name: '重枷', root: 38, mode: 'minor', gain: 0.6,
    parts: [
      { bpm: 60, meters: [[2, 2, 2, 2]], chords: [0, 5, 3, 4], theme: [[[0, 7, 4], [4, 9, 4]], [[0, 7, 8]], [[0, 10, 4], [4, 9, 2], [6, 8, 2]], [[0, 8, 8]]], layers: [chord('organ', 0.2, 8), low('organ', 0.26, [0], 8), hit('taiko', 0.6, [0, 4]), hit('chain', 0.16, [3, 7]), lead('soprano', 0.2, 1)] },
      { bpm: 75, meters: [[2, 2, 2, 2, 2, 2]], chords: [0, 5, 1, 4], theme: [[[0, 7, 4], [4, 8, 2], [6, 9, 6]], [[0, 12, 6], [6, 11, 3], [9, 9, 3]], [[0, 8, 6], [6, 10, 6]], [[0, 11, 4], [4, 8, 8]]], layers: [chord('organ', 0.2, 12), low('guitar', 0.24), hit('taiko', 0.55, [0, 3, 6, 9]), hit('anvil', 0.18, [4, 10]), chord('choir', 0.18, 12), lead('soprano', 0.24, 1)] },
    ],
  },
  seraphina: {
    name: '折光聖詠：無目之翼', root: 49, mode: 'minor', gain: 1,
    parts: [
      { bpm: 180, meters: [[2, 2, 3]], chords: [0, 3, 4, 0], theme: [[[0, 7, 2], [2, 9, 2], [4, 11, 3]], [[0, 10, 4], [4, 9, 3]], [[0, 8, 2], [2, 10, 2], [4, 8, 3]], [[0, 7, 7]]], layers: [hit('tick', 0.14), arp('harpsichord', 0.15, [0, 4, 7, 4, 9, 7, 4], 1), low('glass', 0.18, [0], 6), lead('violin', 0.2, 1)] },
      { bpm: 180, pulse: 2, meters: [[3, 3]], mode: 'phrygian', chords: [0, 1, 5, 1], theme: [[[0, 11, 3], [3, 9, 3]], [[0, 8, 2], [2, 9, 1], [3, 8, 3]], [[0, 12, 3], [3, 11, 3]], [[0, 8, 3], [3, 7, 3]]], layers: [hit('tick', 0.16, each), arp('harpsichord', 0.17, [0, 4, 7, 9, 7, 4], 1), low('glass', 0.2, [0], 5), lead('violin', 0.2, 1), lead('soprano', 0.14, 1)] },
    ],
  },
  azrael: {
    name: '五行墮神', root: 38, mode: 'minor', gain: 0.58, half: 0.55,
    parts: [
      { bpm: 150, meters: [[3, 2, 2]], chords: [0, 0, 5, 4], theme: [[[0, 7, 3], [3, 8, 2], [5, 9, 2]], [[0, 11, 5], [5, 9, 2]], [[0, 12, 3], [3, 11, 2], [5, 9, 2]], [[0, 8, 7]]], layers: [chord('organ', 0.16, 7), low('guitar', 0.22), hit('kick', 0.42), hit('taiko', 0.4, [0]), arp('zither', 0.13, [0, 2, 4, 7, 4, 2, 4], 2), lead('chime', 0.28, 1)] },
      { bpm: 175, meters: [[2, 2, 2, 2], [3, 2, 2]], mode: 'phrygian', chords: [0, 1, 5, 1, 0, 3, 1, 1], theme: [[[0, 14, 4], [4, 12, 4]], [[0, 11, 3], [3, 10, 2], [5, 9, 2]], [[0, 12, 4], [4, 11, 2], [6, 9, 2]], [[0, 8, 7]], [[0, 7, 2], [2, 9, 2], [4, 11, 4]], [[0, 10, 3], [3, 11, 2], [5, 12, 2]], [[0, 11, 4], [4, 8, 4]], [[0, 8, 5], [5, 7, 2]]], layers: [chord('organ', 0.16, 7), chord('choir', 0.18, 7), low('guitar', 0.25, each, 1), hit('kick', 0.4, each), hit('snare', 0.24, [2, 6]), arp('zither', 0.13, [0, 4, 7, 4, 9, 7, 4, 2], 2), lead('chime', 0.26, 1), lead('violin', 0.2, 1)] },
    ],
  },
};
// 鏡堤沿用花田那一首，最後八小節抽掉旋律。
songs.dike = { ...songs.meadow, name: '空車・鏡堤', quietFrom: 24 };

export const cell = (part) => 60 / part.bpm / (part.pulse ?? 2);
export const barOf = (part, n) => part.meters[n % part.meters.length];
const sum = (l) => l.reduce((a, b) => a + b, 0);
// 第 n 小節誰在什麼時候出聲。at 和 len 都是幾格。o：hour 時段、whole 第五聲補上了、near 早市的笛子就在旁邊吹。
export function measure(song, part, n, { hour = 0, whole = false, near = false } = {}) {
  const groups = barOf(part, n),
    cells = sum(groups),
    firsts = groups.map((_, i) => sum(groups.slice(0, i))),
    mode = part.mode ?? song.mode,
    root = part.chords[n % part.chords.length],
    bar = song.bars ? n % song.bars : n,
    out = [];
  const add = (voice, at, len, gain, midi = null) => at < cells && out.push({ voice, at, len: Math.min(len, cells - at + 0.5), gain, midi });
  for (const l of part.layers) {
    // 傍晚撤掉手鼓，夜裡只留中提琴。
    if (song.bars && part.pulse === 3 && ((hour >= 1 && l.voice === 'hand') || (hour === 2 && l.voice !== 'viola'))) continue;
    if (l.theme) {
      if (song.quietFrom && bar >= song.quietFrom) continue;
      // 探索曲每唱八小節歇八小節。
      if (song.bars && hour !== 2 && Math.floor(bar / 8) % 2) continue;
      for (const [at, degree, len] of part.theme[n % part.theme.length]) add(l.voice, at, len, l.gain, pitch(song.root, mode, degree) + 12 * (l.oct - 1) + (song.root < 45 ? 12 : 0));
      continue;
    }
    const at = l.at === beats ? firsts : l.at === each ? Array.from({ length: cells }, (_, k) => k) : l.at;
    for (const k of at) {
      if (l.hit) add(l.voice, k, l.len, l.gain * (k ? 0.75 : 1));
      else if (l.stack) for (const u of l.up) add(l.voice, k, Math.min(l.len, cells), l.gain, pitch(song.root, mode, root + u) + 12 + 12 * l.oct);
      else add(l.voice, k, l.len, l.gain * (k ? 0.85 : 1), pitch(song.root, mode, root + l.up[k % l.up.length]) + 12 * l.oct);
    }
  }
  // 早市：每四小節吹四聲。第五聲的位置留給街上的敲打聲，通關以後才吹得到。
  if (part.calls && !near) {
    if (bar % 4 === 2) flute.forEach((m, k) => add('flute', k * 2, 1.8, 0.2, m));
    if (bar % 4 === 3) whole ? add('flute', 0, 5, 0.22, 74) : add('knock', 0, 1, 0.2);
  }
  return out;
}

// 現在該放什麼。s：zone、indoors 在塔裡、room 在房間裡、boss { kind, share, move, t }、egg 蛋殼、over 守層戰打完、dead。
export function choose(s) {
  if (s.dead || s.egg) return null;
  if (s.boss && songs[s.boss.kind]) return { id: s.boss.kind, part: s.boss.share <= (songs[s.boss.kind].half ?? 0.5) ? 1 : 0, tone: tension(s.boss) };
  // 塔裡只留腳步聲。軸木林和山地有自己的風聲、汽笛和礦車聲。
  if (s.indoors || s.quiet) return null;
  if (s.zone === 'city') return { id: 'market', part: 0, tone: s.room ? 'far' : 'full' };
  if (s.zone === 'W02') return { id: 'dike', part: 0, tone: 'full' };
  return /^F/.test(s.zone ?? '') ? { id: 'meadow', part: 0, tone: 'full' } : null;
}
// 大招蓄力時音樂悶下去，落下前的一瞬間完全沒有聲音，落下時整個回來。
export const HUSH = 0.3;
export function tension({ move, t }) {
  if (!move?.last || !move.open) return 'full';
  if (t < move.open[0] - HUSH) return 'low';
  return t < move.open[0] ? 'mute' : 'full';
}
