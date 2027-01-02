// ai_assisted: true · human_reviewed: false
// Keep the score in the same Web Audio graph as the warning and HP filters.
// No second media clock or HTMLAudio element is left running behind the game.
export const SCORE = {
  town: ['harbor', 3.2, 1.08], field_low: ['march', .67, 1.15],
  field_surge: ['duel', .84, .91], labyrinth: ['vault', 2, 1.15],
  phase1: ['leviathan', .83, .9], phase2: ['breach', 1.2, .94],
  phase3: ['last', .47, 1], victory: ['dawn', 0, .91],
  coast: ['coast', 2.5, 1], cavern: ['cavern', 2, 1]
};

export function sceneFor({ zone, safe, waterY, fighting, previous }) {
  if (!safe && fighting) return 'field_surge';
  if (zone === 'labyrinth' || zone === 'disc_cave' || zone === 'quench_vault') return 'labyrinth';
  if (safe) return 'town';
  if (zone?.startsWith('disc_') || ['crustflat','rivet_hollow','fen','cliffline'].includes(zone)) {
    return waterY > (previous === 'field_surge' ? 2.05 : 2.35) ? 'field_surge' : 'field_low';
  }
  return 'town';
}

// Fold the tail onto the head in decoded PCM. Starting at the end of the
// overlap on subsequent laps avoids a second attack or MP3 padding at wrap.
export function seam(buffer, seconds) {
  const n = Math.min(Math.round(seconds * buffer.sampleRate), Math.floor(buffer.length / 3));
  if (!n) return 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const x = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const a = (i + 1) / n * Math.PI / 2, j = x.length - n + i;
      x[j] = Math.cos(a) * x[j] + Math.sin(a) * x[i];
    }
  }
  return n / buffer.sampleRate;
}

export async function decode(ctx, name, signal) {
  const url = new URL('./audio/floor-015-' + name + '.mp3', import.meta.url);
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('Unavailable audio ' + name);
  const raw = await r.arrayBuffer();
  signal.throwIfAborted?.();
  return ctx.decodeAudioData(raw);
}

function ramp(param, now, value, duration) {
  // Linear ramps also allow switching a second time during a crossfade.
  const current = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(current, now);
  param.linearRampToValueAtTime(value, now + duration);
}

export class Channel {
  constructor(ctx, output, read = decode) {
    this.ctx = ctx;
    this.output = output;
    this.read = read;
    this.active = null;
    this.request = null;
    this.disposed = false;
    this.level = 1;
  }

  async play(id, fade = 1) {
    if (this.disposed || this.request?.id === id) return;
    this.request?.cancel.abort();
    this.request = null;
    if (this.active?.id === id) return true;
    const job = this.request = { id, cancel: new AbortController() };
    const [file, overlap, gain] = SCORE[id];
    let buffer;
    try {
      buffer = await this.read(this.ctx, file, job.cancel.signal);
    } catch {
      if (job !== this.request) return;
      this.request = null;
      this.fadeOut(.4);
      return false;
    }
    if (job !== this.request) return;
    this.request = null;
    const ctx = this.ctx, source = ctx.createBufferSource(), trim = ctx.createGain();
    source.buffer = buffer;
    source.loop = !!overlap;
    if (overlap) source.loopStart = seam(buffer, overlap);
    source.connect(trim);
    trim.connect(this.output);
    trim.gain.value = 0;
    const now = ctx.currentTime;
    this.fadeOut(fade);
    const track = this.active = { id, source, trim, gain, cancel: job.cancel };
    source.onended = () => {
      source.disconnect();
      trim.disconnect();
      if (this.active?.source === source) this.active = null;
    };
    ramp(trim.gain, now, gain * this.level, fade);
    source.start(now);
    if (ctx.createChannelSplitter && ['duel','leviathan','breach','last'].includes(file)) {
      // Never delay the full score or stop it on a missing optional part.
      this.addParts(track, file, now).catch(() => {});
    }
    return true;
  }

  async addParts(track, file, epoch) {
    const ctx = this.ctx;
    const buffer = await this.read(ctx, file+'-parts', track.cancel.signal);
    if (this.active !== track || buffer.numberOfChannels !== 2) return;
    const main = track.source, length = main.buffer.duration;
    if (Math.abs(buffer.duration-length) > .08) return;
    const rate = buffer.duration / length;
    const src = ctx.createBufferSource(), split = ctx.createChannelSplitter(2);
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = true;
    seam(buffer, main.loopStart * rate);
    src.loopStart = main.loopStart * rate;
    src.connect(split);
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 165;
    const voices = [0,1,1].map((channel,i) => {
      const voice = ctx.createGain();
      voice.gain.value = 0;
      if (i === 2) split.connect(low,channel).connect(voice);
      else split.connect(voice,channel);
      voice.connect(track.trim);
      return voice;
    });
    // Decode may finish on any lap. Skip the intro only on later laps.
    const start = ctx.currentTime + .04, t = start-epoch;
    const offset = t < length ? t : main.loopStart + (t-length) % (length-main.loopStart);
    src.onended = () => {
      src.disconnect(); split.disconnect(); low.disconnect();
      for (const voice of voices) voice.disconnect();
    };
    src.start(start,offset*rate);
    track.parts = {src,voices};
    this.balance();
  }

  intensity(hits, hp, opening) {
    const rhythm = hits >= 6 ? .46 : hits >= 4 ? .32 : hits >= 2 ? .19 : 0;
    const danger = hp <= .18 ? .4 : hp <= .32 ? .23 : 0;
    const sustain = opening ? .35 : 0;
    if (this.levels && rhythm===this.levels[0] && sustain===this.levels[1] && danger===this.levels[2]) return;
    this.levels = [rhythm,sustain,danger];
    this.balance();
  }

  balance() {
    const parts = this.active?.parts;
    if (!parts || !this.levels) return;
    this.levels.forEach((v,i) => {
      if (v === parts.last?.[i]) return;
      parts.voices[i].gain.setTargetAtTime(v,this.ctx.currentTime,v ? .075 : .26);
    });
    parts.last = this.levels;
  }

  fadeOut(sec) {
    const old = this.active;
    if (!old) return;
    this.active = null;
    ramp(old.trim.gain, this.ctx.currentTime, 0, sec);
    old.cancel.abort();
    old.parts?.src.stop(this.ctx.currentTime + sec + .01);
    old.source.stop(this.ctx.currentTime + sec + .01);
  }

  stop(sec = .36) {
    this.request?.cancel.abort();
    this.request = null;
    this.fadeOut(sec);
  }

  dispose() {
    this.disposed = true;
    this.stop(.02);
  }
}
