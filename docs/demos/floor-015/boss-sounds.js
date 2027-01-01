// ai_assisted: true · human_reviewed: true
// What the Boss fight sounds like: every move of Crassus gets a warning, a swing and a landing of its own.
// The local Foley bank is primary. This S09 map keeps the existing cross-floor
// fallback when the bank cannot decode or has not loaded yet.

const F24 = '../../../../floor-024/sfx/combat/';
const takes = (id, n, gain, pitch = 1) => ({ files: Array.from({ length: n }, (_, i) => `${F24}${id}-${i + 1}.mp3`), gain, pitch });

/** Entries for the shared player. Gains were set by measured peaks, so a slam is the loudest thing in the hall. */
export const BOSS_SOUND_MAP = {
  plate: takes('boss-tick-plate', 3, 0.5), metal: takes('boss-tick-metal', 2, 0.55), glint: takes('boss-glint', 1, 1.1),
  stamp: takes('boss-stamp', 2, 0.8), swing: takes('boss-swing', 2, 0.95, 0.86), sweep: takes('boss-sweep', 2, 1.1),
  slam: takes('boss-slam', 2, 1.6, 0.92), grind: takes('boss-grind', 2, 1.1, 0.9), groan: takes('boss-groan', 1, 0.95),
  fall: takes('boss-fall', 1, 1.4), reel: takes('boss-reel', 1, 1.05), swell: takes('water-swell', 2, 0.7),
  surge: takes('water-surge', 1, 1.0), splash: takes('water-splash', 2, 0.75), toll: takes('bell-toll', 2, 1.0, 0.8),
  shell: takes('hit-chitin', 3, 0.85), shell_heavy: takes('hit-chitin-heavy', 2, 1.15), deflect: takes('hit-armor', 3, 0.7),
  chain_hit: takes('hit-armor-heavy', 2, 1.0, 0.85), crit: takes('crit', 3, 0.8), hurt: takes('hurt', 3, 0.95),
  hero_swing: takes('swing-kirito', 4, 0.55), hero_heavy: takes('swing-kirito-heavy', 2, 0.65), hero_thrust: takes('thrust', 3, 0.6),
  hero_charge: takes('skill-charge', 2, 0.55),
  crack: { file: 'combat-guard-break.ogg', gain: 1.1 },
  slam_low: { file: '../boss_slam.ogg', gain: 0.75, pitch: 0.8 }
};

// Each cue: [sound, seconds after the moment, gain, pitch]
const cues = (name, times, gain = 1, from = 1, step = 0) => times.map((t, i) => [name, t, gain, from + i * step]);
const crush = [['slam', 0], ['slam_low', 0], ['crack', 0.03, 0.8, 0.85]];
const scythe = { tell: [...cues('plate', [0, 0.12, 0.24, 0.36, 0.48], 1, 1.25, -0.09), ['glint', 0.66]], swing: [['sweep', 0], ['grind', 0.05, 0.7, 1.2]], land: [['plate', 0, 0.65]] };
const leap = { tell: [['groan', 0, 0.8, 0.9], ['stamp', 0.34, 1.2, 0.8], ['swell', 0.62, 0.6, 1.3]], swing: [['swing', 0, 1, 0.6]], land: [...crush, ['fall', 0.05, 0.8]] };
export const MOVE_SOUNDS = {
  maul: { tell: [['groan', 0, 0.7, 1.15], ['plate', 0.35], ['plate', 0.5], ['glint', 0.8, 0.8, 0.8]], swing: [['swing', 0]], land: crush },
  stab: { tell: [['plate', 0], ['metal', 0.14, 1, 1.2], ['glint', 0.52]], swing: [['sweep', 0, 1, 1.2]], land: [['slam', 0, 0.8, 1.2], ['chain_hit', 0, 0.6]] },
  scythe, scythe_back: { tell: [['glint', 0], ['metal', 0.21], ['plate', 0.45]], swing: [['sweep', 0, 1, 1.16]], land: [['stamp', 0]] },
  crash: { tell: [['groan', 0, 1, 0.8], ...cues('plate', [0.4, 0.55, 0.7], 1, 0.9, 0.1), ['groan', 0.95, 0.8, 1.2]], swing: [['swing', 0, 1.1, 0.65]], land: [...crush, ['fall', 0.05]] },
  charge: { tell: cues('stamp', [0, 0.34, 0.62, 0.84, 1.0], 1, 0.85, 0.05), swing: [['grind', 0, 1.2, 0.8], ['surge', 0, 0.6, 1.3], ['grind', 0.45, 1, 0.9]], land: [['slam_low', 0]] },
  uproot: { tell: [['grind', 0], ['crack', 0.4, 0.7, 0.8], ['grind', 0.62, 1.1, 1.15]], swing: [['swing', 0]], land: [['crack', 0], ['fall', 0.05, 0.7], ['swing', 0.1, 1, 0.7]] },
  fell: { tell: [['stamp', 0.0, 1, 0.8], ['slam_low', 0.95, 0.7], ['grind', 1.05], ['groan', 1.3, 0.9, 0.9], ['grind', 1.6, 1.3, 1.1]], swing: [['swing', 0, 1, 0.8]], land: [['slam', 0], ['crack', 0], ['fall', 0.1], ['groan', 0.5, 0.8, 0.6]] },
  snatch: { tell: [['groan', 0, 0.8], ...cues('plate', [0.45, 0.6, 0.72], 1, 1, 0.15)], swing: [['swing', 0, 1, 1.1]], land: [['shell_heavy', 0, 1, 0.8]] },
  tide_wall: { tell: [['swell', 0, 1, 0.8], ['swell', 0.55, 1.2, 0.95]], swing: [['surge', 0], ['sweep', 0, 0.8, 0.8]], land: [['splash', 0], ['slam_low', 0, 0.8], ['surge', 0.3, 0.9, 0.8]] },
  whirl: { tell: cues('metal', [0, 0.2, 0.38, 0.54, 0.68], 1, 0.8, 0.07), swing: [['swing', 0, 1, 0.75], ['sweep', 0.08, 0.8, 0.85], ['sweep', 0.4, 0.8, 0.7]], land: [['chain_hit', 0], ['slam_low', 0, 0.7]] },
  leap, leap_again: { ...leap, tell: [['groan', 0, 0.8, 1.15], ['stamp', 0.3, 1.2, 0.9], ['swell', 0.5, 0.6, 1.4]] },
  shears: { tell: [['plate', 0], ['metal', 0.2], ['glint', 0.5], ['glint', 0.72, 1, 1.2]], swing: [['sweep', 0], ['sweep', 0.05, 0.8, 1.2]], land: [['chain_hit', 0], ['shell_heavy', 0], ['glint', 0.02, 1, 0.8]] },
  ambush: { tell: [['splash', 0], ['swell', 0.35, 1, 0.75], ['swell', 1.0, 1.3, 0.95]], swing: [['surge', 0, 1.2]], land: [['slam', 0], ['splash', 0], ['slam_low', 0]] },
  last_tide: { tell: [['groan', 0, 1, 0.71], ['swell', 0.18], ['groan', 0.8, 1, 0.9], ['glint', 1.4]], swing: [['surge', 0], ['swing', 0, 1, 0.6]], land: [['fall', 0], ['slam', 0], ['splash', 0.1], ['slam_low', 0.85], ['slam_low', 1.7]] }
};
/** Moments outside a blow. */
export const EVENT_SOUNDS = {
  waking: [['grind', 0, 1, 0.7], ['crack', 0.5, 0.7], ['plate', 0.9], ['grind', 1.2, 1, 0.85], ['stamp', 1.7, 1, 0.7], ['stamp', 2.1, 1, 0.75]],
  roar: [['groan', 0, 1.4, 0.55], ['reel', 0.05, 1.3, 0.6], ['groan', 0.3, 1.2, 0.8], ['slam_low', 0.1, 0.8]],
  pillar_hit: [['slam', 0], ['crack', 0], ['fall', 0.06], ['reel', 0.45]],
  stuck: [['slam', 0], ['crack', 0], ['fall', 0.06], ['reel', 0.5]],
  armour_off: [['crack', 0], ['shell_heavy', 0], ['grind', 0.05], ['reel', 0.3]],
  flood: [['toll', 0], ['groan', 0.2, 1, 0.8], ['surge', 0.35], ['surge', 1.4, 0.8, 0.85]],
  salt: [['crack', 0, 0.8]], parried: [['reel', 0.12]], died: [['groan', 0, 1.2, 0.7], ['fall', 1.2], ['slam_low', 1.25]],
  bell: [['toll', 0]]
};

const WARNING_LEVEL = 0.5; // a warning is heard clearly, and still leaves the blow the louder of the two

/** `play(name, {gain, pitch})` answers false while a file is not there; `cue` then answers false too. */
export function createBossSounds(play, { later = (fn, sec) => setTimeout(fn, sec * 1000), cancel = clearTimeout, random = Math.random, silence = () => {}, now = () => performance.now() / 1000 } = {}) {
  let pending = [], lastStep = -1;
  const tails = new Set();
  const one = ([name, , gain = 1, pitch = 1], level, group) =>
    play(name, { group, gain: gain * level, pitch: pitch * (.96 + random() * .08) });
  function cue(list, warning = false) {
    let ok = true;
    for (const c of list) {
      const level = warning ? WARNING_LEVEL : 1;
      const group = warning ? 'tell' : 'action';
      if (c[1] <= 0) ok = one(c, level, group) && ok;
      else {
        const id = later(() => {
          tails.delete(id);
          if (!globalThis.document?.hidden) one(c, level, group);
        }, c[1]);
        if (warning) pending.push(id);
        else tails.add(id);
      }
    }
    return ok;
  }
  const hush = () => { pending.forEach(cancel); pending = []; silence(); };
  const reset = () => {
    hush();
    tails.forEach(cancel);
    tails.clear();
    lastStep = -1;
  };
  return {
    tell(move) { hush(); return cue(MOVE_SOUNDS[move]?.tell || [], true); },
    swing(move) { hush(); return cue(MOVE_SOUNDS[move]?.swing || []); },
    land: (move) => cue(MOVE_SOUNDS[move]?.land || []),
    event: (name) => cue(EVENT_SOUNDS[name] || []),
    /** Eight legs land more often than an ear can follow, so only some are heard, softer from afar. */
    step(distance, speed = 1) {
      const t = now();
      if (t - lastStep < 0.2) return;
      lastStep = t;
      play('stamp', { gain: Math.min(0.75, 0.3 + speed * 0.06) * Math.min(1, 7 / Math.max(3, distance)), pitch: 0.7 + random() * 0.12 });
    },
    hush, reset, dispose: reset
  };
}
