// ai_assisted: true · human_reviewed: false
// The hero's fighting moves, as data. Clips come from the shared library; what makes each move its own is here:
// the timing (`warp`: slow in, fast through, slow out), the footwork and body (`body`), and when each blow lands (`hits`).
// Times inside a move run 0–1. `next` is the moment (0–1) from which the following move may start.

/** Seconds and damage of the plain hit these moves are measured against, so more moves do not mean more damage. */
export const BEAT = 0.34;

const body = (...keys) => keys;
const REST = { lunge: 0, drop: 0, lean: 0, twist: 0, tilt: 0, spin: 0, hop: 0 };
/* lunge: metres between the feet, front foot by `lead` · drop: hips down · lean: forward · twist: hips and chest to the left
 * tilt: to the left · spin: whole turns · hop: metres off the ground */
const slash = (from, to, { lunge = 0.45, drop = 0.09, lean = 0.12, tilt = 0, lead = 1 } = {}) => ({ lead, body: body(
  [0.24, { lunge: lunge * 0.35, drop: drop * 0.6, lean: -lean * 0.5, twist: from, tilt }],
  [0.46, { lunge, drop, lean, twist: to * 0.7, tilt: -tilt }],
  [0.66, { lunge, drop: drop * 0.9, lean: lean * 0.8, twist: to, tilt: -tilt }],
  [1, REST]) });
const SNAP = [[0, 0.06], [0.26, 0.3], [0.46, 0.54], [0.66, 0.66], [1, 0.96]]; // the cut itself takes a fifth of the time
const HEAVY = [[0, 0.02], [0.4, 0.33], [0.52, 0.56], [0.74, 0.66], [1, 0.97]];
const THRUST = [[0, 0.08], [0.24, 0.36], [0.4, 0.57], [0.64, 0.64], [1, 0.97]];

const LIGHT = {
  sword: [
    { clip: 'Slash1', dur: 0.46, next: 0.68, warp: SNAP, step: 0.9, hits: [[0.44, 0.92]], ...slash(0.4, -0.35) },
    { clip: 'Slash2', dur: 0.46, next: 0.68, warp: SNAP, step: 0.8, hits: [[0.42, 0.92]], ...slash(-0.45, 0.4, { lead: -1 }) },
    { clip: 'SkillSlant', dur: 0.5, next: 0.7, warp: SNAP, step: 1.0, hits: [[0.45, 1.03]], ...slash(0.45, -0.45, { drop: 0.14, tilt: 0.1 }) },
    { clip: 'SkillHorizontal', dur: 0.62, next: 0.84, warp: HEAVY, step: 1.3, hits: [[0.5, 1.53]], heavy: true, lead: -1, body: body(
      [0.28, { lunge: 0.25, drop: 0.16, twist: 0.5, lean: 0.05 }], [0.5, { lunge: 0.5, drop: 0.12, twist: -0.2, lean: 0.1, spin: 0.8 }], [0.68, { lunge: 0.55, drop: 0.12, twist: -0.4, lean: 0.08, spin: 1 }], [1, { ...REST, spin: 1 }]) }
  ],
  hammer: [
    { clip: 'SkillSlant', dur: 0.56, next: 0.76, warp: HEAVY, step: 0.8, hits: [[0.5, 1.25]], ...slash(0.5, -0.4, { drop: 0.16, lean: 0.2, lunge: 0.5 }) },
    { clip: 'Slash2', dur: 0.56, next: 0.76, warp: HEAVY, step: 0.8, hits: [[0.5, 1.25]], ...slash(-0.6, 0.55, { lead: -1, drop: 0.13, lunge: 0.5 }) },
    { clip: 'AxeHeavyCleave', dur: 0.78, next: 0.86, warp: HEAVY, step: 1.1, hits: [[0.5, 1.97]], heavy: true, lead: 1, body: body(
      [0.36, { lunge: 0.15, drop: 0, lean: -0.24, hop: 0.22 }], [0.52, { lunge: 0.6, drop: 0.26, lean: 0.42 }], [0.74, { lunge: 0.6, drop: 0.24, lean: 0.36 }], [1, REST]) }
  ],
  rapier: [
    { clip: 'SkillThrust', dur: 0.36, next: 0.7, warp: THRUST, step: 0.9, hits: [[0.4, 0.74]], ...slash(0.35, -0.4, { lunge: 0.6, drop: 0.12 }) },
    { clip: 'SkillThrust', dur: 0.34, next: 0.7, warp: THRUST, step: 0.7, hits: [[0.4, 0.7]], ...slash(0.15, -0.5, { lunge: 0.7, drop: 0.16, tilt: 0.12 }) },
    { clip: 'Slash1', dur: 0.4, next: 0.68, warp: SNAP, step: 0.5, hits: [[0.44, 0.8]], ...slash(0.4, -0.4, { lunge: 0.35, lead: -1 }) },
    { clip: 'RapierFlurry', dur: 0.56, next: 0.84, step: 0.9, hits: [[0.26, 0.42], [0.45, 0.42], [0.64, 0.54]], lead: 1, body: body(
      [0.2, { lunge: 0.5, drop: 0.12, lean: 0.14, twist: -0.3 }], [0.36, { lunge: 0.42, drop: 0.1, lean: 0.1, twist: 0.1 }], [0.48, { lunge: 0.58, drop: 0.14, lean: 0.16, twist: -0.35 }], [0.66, { lunge: 0.72, drop: 0.17, lean: 0.2, twist: -0.45 }], [1, REST]) }
  ]
};
LIGHT.falchion = LIGHT.sword;

/** The skill each weapon already had: same total damage, now one blow per cut. `clips` play one after another. */
const SKILL = {
  sword: { dur: 0.86, step: 3.2, hits: [[0.17, 0.2], [0.38, 0.22], [0.58, 0.24], [0.8, 0.34]], heavy: true,
    clips: [[0, 'Slash1'], [0.24, 'Slash2'], [0.45, 'SkillSlant'], [0.64, 'SkillVertical']], lead: 1, body: body(
      [0.17, { lunge: 0.45, drop: 0.1, twist: -0.4, lean: 0.12 }], [0.38, { lunge: 0.4, drop: 0.1, twist: 0.42, lean: 0.12 }], [0.58, { lunge: 0.5, drop: 0.14, twist: -0.4, lean: 0.14 }],
      [0.7, { lunge: 0.2, drop: 0, lean: -0.18, hop: 0.24 }], [0.82, { lunge: 0.65, drop: 0.24, lean: 0.34 }], [0.92, { lunge: 0.65, drop: 0.22, lean: 0.3 }], [1, REST]) },
  hammer: { dur: 0.86, step: 3.4, hits: [[0.62, 1]], quake: true, heavy: true, clips: [[0, 'AxeHeavyCleave', [[0, 0], [0.5, 0.34], [0.64, 0.56], [0.85, 0.66], [1, 0.95]]]], lead: 1, body: body(
    [0.18, { lunge: 0.2, drop: 0.24, lean: 0.16 }], [0.46, { lunge: 0.1, drop: 0, lean: -0.34, hop: 0.85 }], [0.63, { lunge: 0.75, drop: 0.36, lean: 0.55 }], [0.84, { lunge: 0.72, drop: 0.33, lean: 0.48 }], [1, REST]) },
  rapier: { dur: 0.86, step: 2.8, hits: [[0.16, 0.13], [0.28, 0.13], [0.4, 0.14], [0.52, 0.14], [0.64, 0.14], [0.84, 0.32]], heavy: true,
    clips: [[0, 'RapierFlurry', [[0, 0.1], [1, 0.85]]], [0.36, 'RapierFlurry', [[0, 0.1], [1, 0.85]]], [0.69, 'SkillThrust', THRUST]], lead: 1, body: body(
      [0.16, { lunge: 0.5, drop: 0.12, twist: -0.35, lean: 0.14 }], [0.22, { lunge: 0.42, drop: 0.1, twist: 0.05, lean: 0.08 }], [0.28, { lunge: 0.52, drop: 0.13, twist: -0.4, lean: 0.14 }], [0.34, { lunge: 0.44, drop: 0.1, twist: 0.05, lean: 0.08 }],
      [0.4, { lunge: 0.54, drop: 0.13, twist: -0.4, lean: 0.16 }], [0.46, { lunge: 0.46, drop: 0.11, lean: 0.08 }], [0.52, { lunge: 0.56, drop: 0.14, twist: -0.42, lean: 0.16 }], [0.64, { lunge: 0.58, drop: 0.14, twist: -0.42, lean: 0.16 }],
      [0.73, { lunge: 0.2, drop: 0.2, twist: 0.5, lean: -0.05 }], [0.84, { lunge: 0.95, drop: 0.24, twist: -0.5, lean: 0.24 }], [0.92, { lunge: 0.92, drop: 0.23, twist: -0.48, lean: 0.22 }], [1, REST]) }
};
SKILL.falchion = SKILL.sword;

/** A second skill for each weapon, made for this floor. `cd` seconds between uses. */
const SECOND = {
  sword: { id: 'eddy_turn', name: '迴潮旋斬', en: 'Eddy Turn', cd: 7, dur: 0.92, step: 2.4, wide: true, heavy: true, hits: [[0.3, 0.3], [0.52, 0.32], [0.78, 0.5]],
    clips: [[0, 'SkillHorizontal', HEAVY], [0.42, 'SkillHorizontal', [[0, 0.3], [0.3, 0.56], [1, 0.75]]], [0.64, 'SkillSlant', SNAP]], lead: -1, body: body(
      [0.16, { lunge: 0.2, drop: 0.2, twist: 0.6 }], [0.34, { lunge: 0.45, drop: 0.2, twist: -0.2, spin: 0.7, lean: 0.1 }], [0.56, { lunge: 0.45, drop: 0.16, twist: -0.3, spin: 1.8, lean: 0.12 }], [0.68, { lunge: 0.25, drop: 0.05, twist: 0.4, spin: 2, hop: 0.12 }], [0.8, { lunge: 0.7, drop: 0.22, twist: -0.5, spin: 2, lean: 0.22 }], [1, { ...REST, spin: 2 }]) },
  hammer: { id: 'anchor_drop', name: '沉錨三震', en: 'Anchor Drop', cd: 9, dur: 1.3, step: 2.2, quake: true, heavy: true, hits: [[0.24, 0.3], [0.52, 0.32], [0.84, 0.62]],
    clips: [[0, 'SkillSlant', HEAVY], [0.33, 'Slash2', HEAVY], [0.6, 'AxeHeavyCleave', HEAVY]], lead: 1, body: body(
      [0.12, { lunge: 0.2, drop: 0.05, twist: 0.6, lean: -0.1 }], [0.25, { lunge: 0.5, drop: 0.24, twist: -0.4, lean: 0.34 }], [0.42, { lunge: 0.3, drop: 0.06, twist: -0.6, lean: -0.1 }], [0.53, { lunge: 0.5, drop: 0.24, twist: 0.5, lean: 0.34 }],
      [0.73, { lunge: 0.1, lean: -0.3, hop: 0.5 }], [0.85, { lunge: 0.75, drop: 0.36, lean: 0.55 }], [0.94, { lunge: 0.72, drop: 0.32, lean: 0.46 }], [1, REST]) },
  rapier: { id: 'mist_step', name: '穿霧疾步', en: 'Mist Step', cd: 6, dur: 0.78, step: 5.6, through: true, heavy: true, invuln: 0.3, hits: [[0.36, 0.4], [0.8, 0.62]],
    clips: [[0, 'SkillThrust', THRUST], [0.52, 'IaidoSlash', [[0, 0.12], [0.5, 0.5], [1, 0.9]]]], lead: 1, body: body(
      [0.16, { lunge: 0.25, drop: 0.28, twist: 0.5, lean: 0.25 }], [0.34, { lunge: 1.0, drop: 0.26, twist: -0.5, lean: 0.34 }], [0.54, { lunge: 0.8, drop: 0.24, twist: -0.4, lean: 0.24 }], [0.8, { lunge: 0.7, drop: 0.2, twist: 0.5, spin: 0.8, lean: 0.1 }], [1, { ...REST, spin: 1 }]) }
};
SECOND.falchion = SECOND.sword;

/** Held attack: charge while the button is down, let go to strike. Damage grows with the hold up to `full` seconds. */
const CHARGE = {
  hold: 0.24, full: 0.95, min: 1.1, max: 4.1, name: '蓄勢破浪', en: 'Breaker Blow',
  pose: { clip: 'SkillCharge', body: { lunge: 0.4, drop: 0.2, twist: 0.55, lean: 0.12 } },
  release: { clip: 'SkillVertical', dur: 0.62, next: 0.92, warp: [[0, 0.24], [0.28, 0.42], [0.42, 0.58], [0.72, 0.66], [1, 0.96]], step: 2.6, hits: [[0.4, 1]], heavy: true, lead: 1, body: body(
    [0.24, { lunge: 0.2, drop: 0.02, twist: 0.5, lean: -0.24, hop: 0.14 }], [0.42, { lunge: 0.85, drop: 0.28, twist: -0.4, lean: 0.38 }], [0.7, { lunge: 0.8, drop: 0.25, twist: -0.4, lean: 0.32 }], [1, REST]) }
};
/** Attack right after a dodge, and attack right after a perfect parry. `within` seconds. */
const COUNTER = { within: 0.42, name: '踏浪反斬', en: 'Wavestep Cut', clip: 'Slash2', dur: 0.48, next: 0.8, warp: SNAP, step: 2.6, hits: [[0.4, 1.6]], heavy: true, lead: -1, body: body(
  [0.16, { lunge: 0.4, drop: 0.28, twist: -0.6, lean: 0.24 }], [0.42, { lunge: 0.8, drop: 0.2, twist: 0.5, lean: 0.16, tilt: -0.14 }], [0.66, { lunge: 0.7, drop: 0.16, twist: 0.6, lean: 0.12 }], [1, REST]) };
const RIPOSTE = { within: 1.1, name: '回鋒穿隙', en: 'Seam Riposte', clip: 'SkillThrust', dur: 0.58, next: 0.86, warp: THRUST, step: 2.8, hits: [[0.38, 2.4]], heavy: true, lead: 1, body: body(
  [0.18, { lunge: 0.2, drop: 0.22, twist: 0.7, lean: -0.08 }], [0.38, { lunge: 1.0, drop: 0.28, twist: -0.55, lean: 0.3 }], [0.68, { lunge: 0.95, drop: 0.26, twist: -0.5, lean: 0.26 }], [1, REST]) };

/** Dodges by the way the player leans: towards the facing, back, left, right. Same length and speed for all. */
const DODGE = {
  forward: { clip: 'DodgeRoll', dur: 0.42, body: null },
  back: { clip: 'DodgeBackstep', dur: 0.4, lead: 1, body: body([0.3, { lunge: 0.5, drop: 0.12, lean: -0.14, hop: 0.16 }], [0.7, { lunge: 0.5, drop: 0.16, lean: 0.1 }], [1, REST]) },
  left: { clip: 'DodgeLeft', dur: 0.4, lead: 1, body: body([0.3, { drop: 0.14, tilt: 0.3, hop: 0.12, lunge: 0.2 }], [0.7, { drop: 0.18, tilt: -0.1, lunge: 0.35 }], [1, REST]) },
  right: { clip: 'DodgeRight', dur: 0.4, lead: -1, body: body([0.3, { drop: 0.14, tilt: -0.3, hop: 0.12, lunge: 0.2 }], [0.7, { drop: 0.18, tilt: 0.1, lunge: 0.35 }], [1, REST]) }
};

/** Body work for clips the world asks for by name, so its skills share the same footing. */
export const CLIP_BODY = {
  SkillHorizontal: { warp: SNAP, ...slash(0.5, -0.45, { lunge: 0.5, drop: 0.13 }) },
  SkillSlant: { warp: SNAP, ...slash(0.45, -0.45, { drop: 0.14, tilt: 0.1 }) },
  SkillVertical: { warp: SNAP, ...slash(0.1, -0.1, { drop: 0.18, lean: 0.28, lunge: 0.55 }) },
  SkillThrust: { warp: THRUST, ...slash(0.45, -0.5, { lunge: 0.8, drop: 0.18 }) },
  AxeHeavyCleave: { warp: SNAP, ...slash(0.1, 0, { drop: 0.26, lean: 0.4, lunge: 0.6 }) },
  Slash1: LIGHT.sword[0], Slash2: LIGHT.sword[1],
  Slash3: { warp: SNAP, ...slash(0.35, -0.4, { drop: 0.14, lean: 0.18 }) }
};

export const HERO_MOVES = { light: LIGHT, skill: SKILL, second: SECOND, charge: CHARGE, counter: COUNTER, riposte: RIPOSTE, dodge: DODGE };

/** Value of a `[[t, v], …]` curve at `k`. */
export function curve(points, k) {
  if (!points) return k;
  let a = points[0];
  for (const p of points) { if (k <= p[0]) return p[0] === a[0] ? p[1] : a[1] + (p[1] - a[1]) * ((k - a[0]) / (p[0] - a[0])); a = p; }
  return a[1];
}
/** Body pose at `k`, eased between keys. Writes into `out`. */
export function bodyAt(keys, k, out) {
  let a = REST, ka = 0;
  for (const [kb, raw] of keys || []) {
    if (k <= kb) {
      const u = Math.max(0, (k - ka) / Math.max(1e-4, kb - ka)), e = u * u * (3 - 2 * u);
      for (const n in REST) out[n] = (a[n] || 0) + ((raw[n] || 0) - (a[n] || 0)) * e;
      return out;
    }
    a = raw; ka = kb;
  }
  for (const n in REST) out[n] = a[n] || 0;
  return out;
}
/** Which clip of a move plays at `k`: [clip, start, end, warp, index]. */
export function clipAt(move, k) {
  if (!move.clips) return [move.clip, 0, 1, move.warp, 0];
  let i = 0;
  while (i + 1 < move.clips.length && k >= move.clips[i + 1][0]) i++;
  return [move.clips[i][1], move.clips[i][0], move.clips[i + 1]?.[0] ?? 1, move.clips[i][2] || SNAP, i];
}
/** Blows that land between two moments of a move. */
export const hitsBetween = (move, from, to) => move.hits.filter(([k]) => k > from && k <= to);
export const chargeMult = (held) => CHARGE.min + (CHARGE.max - CHARGE.min) * Math.min(1, Math.max(0, (held - CHARGE.hold) / (CHARGE.full - CHARGE.hold)));
export function dodgeWay(forward, right) {
  if (Math.hypot(forward, right) < 0.2) return 'back';
  if (Math.abs(right) > Math.abs(forward) * 1.2) return right > 0 ? 'right' : 'left';
  return forward > 0 ? 'forward' : 'back';
}
