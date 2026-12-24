// ai_assisted: true · human_reviewed: false
// How Crassus moves. The clips baked into boss_crassus.glb hold one still pose each, so the arena drives the 22 bones here:
//  - every move has its own keyed poses for the windup, the blow and the recovery, timed by the fight itself;
//  - eight legs with planted feet that step in two alternating groups, so the body can lean, sink and turn over them;
//  - weight on top: breathing, flinching when hit, leaning into turns, and a bronze chain that swings behind.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (k) => k * k * (3 - 2 * k);
const EASE = {
  io: smooth,
  in: (k) => k * k * k,
  out: (k) => 1 - (1 - k) ** 3,
  back: (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, // runs past the pose, then settles
  lin: (k) => k
};

/* ---------------------------------------------------------------- poses
 * A pose is 24 numbers. Angles are radians in the boss's own axes: pitch + tips forward/down, `out` + swings a claw away
 * from the body on either side, so one description serves both claws. */
const SIZE = 24, B = 0, R = 6, L = 12, LEG = 18, SPIN = 22, SHAKE = 23;
const GUARD = { b: [0, 0, 0, 0, 0, 0], R: [-0.18, 0.06, 0, -0.32, 0, 0], L: [-0.12, 0.04, 0, -0.26, 0, 0] };
/** legs: [lift of group A's front legs, lift of group B's, tuck 0–1, splay 0–1] */
function pose({ b = GUARD.b, R: r = GUARD.R, L: l = GUARD.L, legs = [0, 0, 0, 0], spin = 0, shake = 0 } = {}) {
  return Float32Array.from([...b, ...r, ...l, ...legs, spin, shake]);
}
const mirrorPose = (p) => {
  const q = p.slice();
  for (const i of [0, 4, 5]) q[B + i] = -p[B + i];
  q.set(p.subarray(L, L + 6), R); q.set(p.subarray(R, R + 6), L);
  q[LEG] = p[LEG + 1]; q[LEG + 1] = p[LEG]; q[SPIN] = -p[SPIN];
  return q;
};
const track = (...keys) => keys.map(([k, p, ease = 'io']) => ({ k, p: pose(p), ease: EASE[ease] }));
const mirrored = (m) => Object.fromEntries(Object.entries(m).map(([phase, keys]) => [phase, keys.map((key) => ({ ...key, p: mirrorPose(key.p) }))]));

const slam = {
  windup: track(
    [0.22, { b: [0.15, -0.35, 0.1, 0.1, 0.12, 0.05], R: [0.2, 0.3, 0, 0.1, 0, 0], L: [-0.2, 0.15, 0, -0.4, 0, 0] }],
    [0.68, { b: [0.35, 0.35, -0.65, -0.3, -0.22, 0.14], R: [-1.75, 0.2, 0, -0.75, 0, 0], L: [0.1, 0.35, 0, -0.1, 0, 0] }, 'out'],
    [1, { b: [0.4, 0.5, -0.8, -0.36, -0.26, 0.16], R: [-2.0, 0.12, 0, -0.95, 0, 0], L: [0.18, 0.4, 0, -0.1, 0, 0], shake: 0.35 }]),
  strike: track(
    [0.38, { b: [-0.3, -0.75, 1.15, 0.34, 0.2, -0.14], R: [0.42, -0.12, 0, 0.28, 0, 0], L: [-0.5, 0.45, 0, -0.5, 0, 0] }, 'in'],
    [0.62, { b: [-0.28, -0.6, 1.05, 0.29, 0.18, -0.12], R: [0.36, -0.12, 0, 0.2, 0, 0], L: [-0.42, 0.42, 0, -0.45, 0, 0] }, 'out'],
    [1, { b: [-0.28, -0.64, 1.0, 0.3, 0.18, -0.12], R: [0.38, -0.12, 0, 0.22, 0, 0], L: [-0.4, 0.4, 0, -0.4, 0, 0] }]),
  recover: track( // the claw is stuck in the mud: two pulls, then it comes free
    [0.22, { b: [-0.1, -0.25, 0.35, 0.1, 0.1, -0.2], R: [0.3, -0.05, 0, 0.32, 0, 0], shake: 0.3 }],
    [0.36, { b: [-0.26, -0.6, 0.9, 0.26, 0.16, -0.1], R: [0.36, -0.1, 0, 0.2, 0, 0] }],
    [0.56, { b: [0.05, -0.1, 0.05, 0.02, 0.05, -0.24], R: [0.24, 0.0, 0, 0.4, 0, 0], shake: 0.45 }],
    [0.7, { b: [0.25, 0.2, -0.45, -0.2, -0.1, 0.1], R: [-0.75, 0.2, 0, -0.5, 0, 0] }, 'back'],
    [1, {}])
};
const sweep = {
  windup: track(
    [0.45, { b: [0.3, -0.3, -0.25, 0.05, 0.5, -0.1], L: [0.2, 0.75, 0, 0.0, 0.35, 0], R: [-0.4, -0.1, 0, -0.5, 0, 0] }, 'out'],
    [1, { b: [0.45, -0.5, -0.4, 0.08, 0.78, -0.16], L: [0.28, 1.05, 0, 0.05, 0.5, 0], R: [-0.55, -0.15, 0, -0.6, 0, 0], shake: 0.15 }]),
  strike: track(
    [0.38, { b: [0, -0.35, 0.6, 0.12, -0.1, 0.05], L: [0.05, 0.05, 0, -0.1, -0.1, 0], R: [-0.2, 0.4, 0, -0.4, 0, 0] }, 'in'],
    [0.72, { b: [-0.45, -0.3, 0.35, 0.05, -0.85, 0.16], L: [-0.1, -0.95, 0, -0.2, -0.55, 0], R: [0.1, 0.7, 0, -0.2, 0, 0] }, 'out'],
    [1, { b: [-0.4, -0.3, 0.3, 0.05, -0.75, 0.14], L: [-0.1, -0.9, 0, -0.2, -0.5, 0], R: [0.1, 0.65, 0, -0.2, 0, 0] }]),
  recover: track([0.35, { b: [-0.25, -0.35, 0.05, 0.08, -0.5, 0.08], L: [0, -0.6, 0, -0.1, -0.3, 0] }], [1, {}])
};
const chain = (dir) => ({
  windup: track(
    [0.5, { b: [0, -0.4, 0, 0.05, 0, 0], R: [-0.3, -0.25, 0, -0.7, 0, 0], L: [-0.3, -0.25, 0, -0.7, 0, 0], legs: [0, 0, 0, 0.4], spin: -0.55 * dir }, 'out'],
    [1, { b: [0, -0.7, 0, 0.08, 0, 0], R: [-0.4, -0.35, 0, -0.9, 0, 0], L: [-0.4, -0.35, 0, -0.9, 0, 0], legs: [0, 0, 0, 0.7], spin: -0.95 * dir, shake: 0.25 }]),
  strike: track(
    [0.38, { b: [0, 0.1, 0, -0.06, 0, 0.1 * dir], R: [-0.5, 0.7, 0, -0.2, 0, 0], L: [-0.5, 0.7, 0, -0.2, 0, 0], legs: [0, 0, 0, 0.5], spin: 2.7 * dir }, 'in'],
    [1, { b: [0, -0.3, 0, 0.04, 0, 0], R: [-0.25, 0.4, 0, -0.2, 0, 0], L: [-0.25, 0.4, 0, -0.2, 0, 0], legs: [0, 0, 0, 0.6], spin: TAU * dir }, 'out']),
  recover: track([0.3, { b: [0.1, -0.55, 0, 0.12, 0, 0.12 * dir], R: [0.15, 0.3, 0, 0, 0, 0], L: [0.15, 0.3, 0, 0, 0, 0], spin: TAU * dir }], [1, { spin: TAU * dir }])
});
const high = { // reaches over the rail of the +5.5 m platforms
  windup: track(
    [0.55, { b: [0.3, 0.45, -0.3, -0.25, 0.5, -0.12], L: [-1.25, 0.6, 0, -0.55, 0.2, 0], R: [0.1, 0.2, 0, -0.2, 0, 0] }, 'out'],
    [1, { b: [0.4, 0.65, -0.45, -0.32, 0.72, -0.16], L: [-1.45, 0.85, 0, -0.65, 0.3, 0], R: [0.2, 0.25, 0, -0.2, 0, 0], shake: 0.2 }]),
  strike: track(
    [0.38, { b: [0, 0.6, 0.7, -0.12, 0, 0], L: [-1.1, 0.1, 0, -0.35, 0, 0], R: [0, 0.4, 0, -0.3, 0, 0] }, 'in'],
    [0.75, { b: [-0.4, 0.35, 0.5, -0.08, -0.7, 0.14], L: [-1.0, -0.8, 0, -0.35, -0.4, 0], R: [0.1, 0.6, 0, -0.2, 0, 0] }, 'out'],
    [1, { b: [-0.35, 0.3, 0.4, -0.06, -0.62, 0.12], L: [-0.95, -0.75, 0, -0.35, -0.4, 0], R: [0.1, 0.6, 0, -0.2, 0, 0] }]),
  recover: track([0.4, { b: [-0.2, 0.05, 0.1, 0.02, -0.35, 0.06], L: [-0.5, -0.45, 0, -0.3, -0.2, 0] }], [1, {}])
};
const both = (r, more) => ({ R: r, L: r, ...more });

export const BOSS_TRACKS = {
  slam,
  slam_left: mirrored(slam),
  saw_sweep: sweep,
  submerged_sweep: {
    windup: track(
      [0.5, { b: [0.4, -0.95, -0.2, 0.1, 0.55, -0.22], L: [0.25, 0.85, 0, 0.05, 0.3, 0], R: [-0.2, 0, 0, -0.5, 0, 0], legs: [0, 0, 0, 0.5] }, 'out'],
      [1, { b: [0.55, -1.25, -0.35, 0.14, 0.85, -0.28], L: [0.3, 1.1, 0, 0.05, 0.45, 0], R: [-0.3, 0, 0, -0.6, 0, 0], legs: [0, 0, 0, 0.8], shake: 0.12 }]),
    strike: track(
      [0.38, { b: [0, -1.1, 0.5, 0.1, -0.1, 0.05], L: [0.35, 0.1, 0, 0.1, 0, 0], R: [0.2, 0.5, 0, 0, 0, 0], legs: [0, 0, 0, 0.7] }, 'in'],
      [1, { b: [-0.5, -0.6, 0.3, 0, -1.0, 0.2], L: [-0.1, -0.95, 0, -0.1, -0.5, 0], R: [0.3, 0.9, 0, 0.1, 0.2, 0], legs: [0, 0, 0, 0.4] }, 'out']),
    recover: track([0.4, { b: [-0.2, -0.45, 0, 0.05, -0.4, 0.1] }], [1, {}])
  },
  slide_charge: {
    windup: track(
      [0.3, { b: [0, 0.3, -0.1, -0.12, 0, 0], ...both([-0.7, 0.35, 0, -0.5, 0, 0]) }, 'out'],
      [0.75, { b: [0, -1.05, -0.7, 0.06, 0, 0], ...both([-0.5, -0.32, 0, -1.0, -0.35, 0]), legs: [0, 0, 0.6, 0] }],
      [1, { b: [0, -1.2, -1.0, 0.1, 0, 0], ...both([-0.55, -0.4, 0, -1.1, -0.4, 0]), legs: [0, 0, 0.75, 0], shake: 0.5 }]),
    strike: track(
      [0.2, { b: [0, -1.25, 0.7, 0.2, 0, 0], ...both([-0.45, -0.42, 0, -1.05, -0.4, 0]), legs: [0, 0, 1, 0] }, 'out'],
      [0.85, { b: [0, -1.2, 0.5, 0.16, 0, 0.06], ...both([-0.45, -0.4, 0, -1.0, -0.4, 0]), legs: [0, 0, 1, 0], shake: 0.4 }],
      [1, { b: [0, -1.0, 0.2, 0.05, 0, 0], ...both([-0.4, -0.25, 0, -0.8, -0.3, 0]), legs: [0, 0, 0.6, 0] }]),
    recover: track([0.35, { b: [0, -0.7, -0.5, -0.12, 0, 0], ...both([0.1, 0.5, 0, 0, 0, 0]), legs: [0, 0, 0, 0.8] }, 'out'], [1, {}])
  },
  leg_stomp: {
    windup: track(
      [0.28, { b: [0.3, 0.35, -0.3, -0.16, 0, -0.1], ...both([-0.6, 0.4, 0, -0.3, 0, 0]), legs: [1, 0, 0, 0.2] }, 'out'],
      [0.42, { b: [0, -0.15, 0, 0.04, 0, 0], ...both([-0.45, 0.35, 0, -0.3, 0, 0]), legs: [0, 0.2, 0, 0.2] }, 'in'],
      [0.62, { b: [-0.3, 0.4, -0.3, -0.18, 0, 0.1], ...both([-0.7, 0.45, 0, -0.3, 0, 0]), legs: [0, 1.05, 0, 0.2] }, 'out'],
      [0.76, { b: [0, -0.15, 0, 0.04, 0, 0], ...both([-0.5, 0.4, 0, -0.3, 0, 0]), legs: [0.3, 0, 0, 0.2] }, 'in'],
      [1, { b: [0, 0.75, -0.75, -0.36, 0, 0], ...both([-1.0, 0.6, 0, -0.5, 0, 0]), legs: [1.5, 1.5, 0, 0.3] }, 'out']),
    strike: track(
      [0.38, { b: [0, -0.85, 0.35, 0.16, 0, 0], ...both([0.2, 0.55, 0, 0.1, 0, 0]), legs: [0, 0, 0, 0.7] }, 'in'],
      [1, { b: [0, -0.35, 0.1, 0.05, 0, 0], ...both([-0.05, 0.4, 0, -0.1, 0, 0]), legs: [0, 0, 0, 0.4] }, 'back']),
    recover: track([1, {}])
  },
  salt_fling: {
    windup: track(
      [0.4, { b: [0.5, -0.8, 0.35, 0.22, -0.55, 0.16], R: [0.22, 0.75, 0, 0.12, 0.2, 0], L: [-0.5, 0.1, 0, -0.5, 0, 0] }],
      [0.7, { b: [0.55, -0.85, 0.2, 0.2, -0.75, 0.2], R: [0.2, 0.95, 0, 0.1, 0.3, 0], L: [-0.6, 0.1, 0, -0.55, 0, 0], shake: 0.4 }],
      [1, { b: [0.6, -0.6, -0.2, 0.08, -0.9, 0.22], R: [0.2, 1.1, 0, 0.1, 0.35, 0], L: [-0.6, 0.15, 0, -0.55, 0, 0] }]),
    strike: track(
      [0.38, { b: [-0.1, 0.35, 0.5, -0.2, 0.25, -0.1], R: [-1.35, 0.05, 0, -0.5, -0.1, 0], L: [0, 0.45, 0, -0.2, 0, 0] }, 'in'],
      [1, { b: [-0.3, 0.1, 0.3, -0.08, 0.55, -0.14], R: [-1.2, -0.6, 0, -0.3, -0.3, 0], L: [0.1, 0.55, 0, -0.1, 0, 0] }, 'out']),
    recover: track([1, {}])
  },
  wave_wall: {
    windup: track(
      [0.4, { b: [0, 0.2, -0.3, -0.14, 0, 0], ...both([-0.75, 1.0, 0, -0.3, 0.2, 0]) }, 'out'],
      [0.8, { b: [0, 0.45, -0.75, -0.26, 0, 0], ...both([-0.95, 1.25, 0, -0.35, 0.3, 0]) }],
      [1, { b: [0, 0.5, -0.9, -0.3, 0, 0], ...both([-1.05, 1.3, 0, -0.4, 0.3, 0]), shake: 0.3 }]),
    strike: track(
      [0.38, { b: [0, -0.7, 1.1, 0.28, 0, 0], ...both([0.12, -0.22, 0, 0, -0.15, 0]) }, 'in'],
      [1, { b: [0, -0.45, 0.8, 0.18, 0, 0], ...both([0.1, -0.1, 0, 0, -0.1, 0]) }, 'out']),
    recover: track([1, {}])
  },
  chain_spin: chain(1),
  chain_back: chain(-1),
  claw_grab: {
    windup: track(
      [0.45, { b: [0, -0.35, -0.5, 0.02, 0, 0], ...both([-0.35, 0.75, 0, -0.45, 0.2, 0]) }, 'out'],
      [1, { b: [0, -0.6, -1.0, 0.06, 0, 0], ...both([-0.4, 0.95, 0, -0.55, 0.3, 0]), shake: 0.2 }]),
    strike: track(
      [0.38, { b: [0, -0.5, 1.5, 0.14, 0, 0], ...both([-0.1, 0.12, 0, -0.1, -0.2, 0]) }, 'in'],
      [0.6, { b: [0, -0.5, 1.4, 0.14, 0, 0], ...both([-0.1, -0.38, 0, -0.1, -0.4, 0]) }, 'out'],
      [1, { b: [0, -0.5, 1.1, 0.12, 0, 0], ...both([-0.1, -0.32, 0, -0.1, -0.35, 0]) }]),
    recover: track([0.3, { b: [0, -0.3, 0, 0, 0, 0], ...both([0.1, 0.5, 0, 0, 0, 0]) }, 'out'], [1, {}])
  },
  pillar_smash: {
    windup: track(
      [0.35, { b: [0, 0.3, -0.4, -0.2, 0, 0], ...both([-1.1, 0.7, 0, -0.5, 0, 0]) }, 'out'],
      [0.6, { b: [0, 0, 0.8, 0.06, 0, 0], ...both([-0.55, -0.2, 0, -0.35, -0.3, 0]) }],
      [1, { b: [0, 0.1, 0.5, -0.08, 0, 0], ...both([-0.65, -0.28, 0, -0.45, -0.35, 0]), shake: 0.9 }]),
    strike: track([0.38, { b: [0.2, -0.4, 1.4, 0.3, 0.2, 0.2], R: [0.3, -0.1, 0, 0.2, 0, 0], L: [-0.2, 0.5, 0, -0.3, 0, 0] }, 'in'], [1, {}]),
    recover: track([1, {}])
  },
  platform_sweep: high,
  platform_back: mirrored(high),
  cable_cut: {
    windup: track(
      [0.4, { b: [-0.2, 0.6, 0.2, -0.32, 0.2, -0.1], L: [-1.75, 0.25, 0, -0.75, 0, 0], R: [0.2, 0.3, 0, -0.1, 0, 0] }, 'out'],
      [0.62, { b: [-0.2, 0.75, 0.35, -0.36, 0.22, -0.12], L: [-1.9, 0.05, 0, -0.6, -0.25, 0], R: [0.25, 0.35, 0, -0.1, 0, 0], shake: 0.5 }],
      [1, { b: [-0.25, 0.55, 0.1, -0.3, 0.3, -0.2], L: [-1.85, 0.1, 0, -0.7, -0.3, 0], R: [0.3, 0.4, 0, -0.1, 0, 0], shake: 1 }]),
    strike: track([0.38, { b: [-0.4, -0.2, 0.2, 0.1, 0.5, -0.1], L: [-0.6, 0.6, 0, 0.1, 0.3, 0] }, 'in'], [1, { b: [-0.2, -0.3, 0, 0.1, 0.3, 0], L: [-0.2, 0.4, 0, 0, 0.2, 0] }]),
    recover: track([1, {}])
  },
  dive_burst: { // sinks out of sight, then comes up under its target
    windup: track(
      [0.25, { b: [0, 0.6, -0.2, -0.2, 0, 0], ...both([-0.9, 0.4, 0, -0.5, 0, 0]) }, 'out'],
      [0.55, { b: [0, -5.6, 0.3, 0.35, 0, 0], ...both([-0.6, -0.3, 0, -0.9, 0, 0]), legs: [0, 0, 1, 0] }, 'in'],
      [1, { b: [0, -6.4, 0, -0.3, 0, 0], ...both([-1.7, -0.1, 0, -0.9, 0, 0]), legs: [0, 0, 1, 0], shake: 0.3 }]),
    strike: track(
      [0.38, { b: [0, 2.3, 0, -0.42, 0, 0], ...both([-2.05, 0.3, 0, -0.5, 0, 0]), legs: [0, 0, 0.2, 0.3] }, 'out'],
      [1, { b: [0, 0.5, 0.3, -0.05, 0, 0], ...both([-1.0, 0.7, 0, -0.3, 0, 0]), legs: [0, 0, 0, 0.8] }]),
    recover: track([0.35, { b: [0, -0.8, 0.2, 0.12, 0, 0], ...both([0.1, 0.6, 0, 0, 0, 0]), legs: [0, 0, 0, 0.8] }], [1, {}])
  },
  dying_tidal: {
    windup: track(
      [0.3, { b: [0, -0.7, 0, 0.18, 0, 0], ...both([0.3, 0.4, 0, 0.1, 0, 0]) }],
      [0.75, { b: [0, 1.1, -0.9, -0.5, 0, 0], ...both([-1.95, 0.35, 0, -0.75, 0, 0]) }, 'out'],
      [1, { b: [0, 1.3, -1.05, -0.56, 0, 0], ...both([-2.15, 0.25, 0, -0.9, 0, 0]), shake: 0.6 }]),
    strike: track([0.38, { b: [0, -1.2, 1.2, 0.4, 0, 0], ...both([0.5, 0.15, 0, 0.3, 0, 0]) }, 'in'], [1, { b: [0, -1.0, 0.9, 0.3, 0, 0], ...both([0.4, 0.2, 0, 0.2, 0, 0]) }]),
    recover: track( // spent: floats belly up for the last window
      [0.2, { b: [0, -0.5, 0, -0.5, 0, 0.3], ...both([-0.6, 0.9, 0, -0.2, 0, 0]), legs: [0.5, 0.5, 0, 0.6] }],
      [0.8, { b: [0, -0.6, -0.2, -0.6, 0, 0.38], ...both([-0.7, 1.0, 0, -0.1, 0, 0]), legs: [0.4, 0.4, 0, 0.6] }], [1, {}])
  }
};
/** States that last as long as they last. `loop` seconds; without it the last pose is held. */
const HOLD = {
  stalk: { keys: track([1, {}]) },
  grab: { loop: 0.7, keys: track([0.5, { b: [0, -0.95, 1.2, 0.28, 0, 0.05], ...both([-0.05, -0.34, 0, 0, -0.35, 0]), shake: 0.4 }], [1, { b: [0, -0.7, 1.1, 0.2, 0, -0.05], ...both([0.02, -0.32, 0, 0.02, -0.35, 0]), shake: 0.4 }]) },
  stagger: { loop: 1.5, keys: track([0.5, { b: [0.25, -1.0, -0.4, 0.16, 0.12, 0.2], R: [0.35, 0.4, 0, 0.3, 0, 0], L: [0.42, 0.3, 0, 0.25, 0, 0], legs: [0, 0, 0, 0.9] }], [1, { b: [-0.25, -1.15, -0.35, 0.22, -0.1, -0.18], R: [0.42, 0.3, 0, 0.25, 0, 0], L: [0.35, 0.42, 0, 0.3, 0, 0], legs: [0, 0, 0, 0.9] }]) },
  claw_stuck: { loop: 0.95, keys: track(
    [0.35, { b: [0.3, -0.1, 0.1, -0.12, -0.2, 0.3], R: [0.2, -0.05, 0, 0.45, 0, 0], L: [-0.7, 0.7, 0, -0.3, 0, 0], shake: 0.7 }, 'out'],
    [1, { b: [0.1, -0.7, 1.0, 0.28, 0.1, 0.12], R: [0.4, -0.12, 0, 0.2, 0, 0], L: [-0.2, 0.5, 0, -0.2, 0, 0] }]) },
  flood_cast: { keys: track(
    [0.18, { b: [0, -0.8, 0.1, 0.2, 0, 0], ...both([0.3, 0.3, 0, 0.1, 0, 0]) }],
    [0.42, { b: [0, 0.95, -0.6, -0.48, 0, 0], ...both([-1.5, 0.95, 0, -0.35, 0.2, 0]), legs: [0.7, 0.7, 0, 0.4], shake: 0.9 }, 'back'],
    [0.75, { b: [0, 0.9, -0.55, -0.44, 0, 0], ...both([-1.4, 1.05, 0, -0.3, 0.2, 0]), legs: [0.6, 0.6, 0, 0.4], shake: 1 }], [1, {}]) },
  dead: { keys: track(
    [0.25, { b: [0, 0.8, -0.6, -0.5, 0.1, 0.1], ...both([-1.3, 0.9, 0, -0.2, 0, 0]), legs: [0.9, 0.9, 0, 0.3], shake: 0.8 }, 'out'],
    [0.62, { b: [0.3, -2.0, 0.2, 0.12, 0.15, 0.26], R: [-0.42, 0.75, 0, -0.1, 0, 0], L: [-0.5, 0.85, 0, -0.05, 0, 0], legs: [0, 0, 0, 1] }, 'in'],
    [0.74, { b: [0.3, -1.85, 0.2, 0.1, 0.15, 0.22], R: [-0.5, 0.75, 0, -0.16, 0, 0], L: [-0.58, 0.85, 0, -0.1, 0, 0], legs: [0, 0, 0, 1] }, 'out'],
    [1, { b: [0.3, -2.0, 0.2, 0.12, 0.15, 0.26], R: [-0.42, 0.77, 0, -0.08, 0, 0], L: [-0.5, 0.87, 0, -0.03, 0, 0], legs: [0, 0, 0, 1] }]) }
};

/** The pose of a list of keys at `k`, starting from `from` (the pose before the first key). */
export function sampleKeys(keys, k, from, out) {
  let a = from, ka = 0;
  for (const key of keys) {
    if (k <= key.k) {
      const e = key.ease(clamp01((k - ka) / Math.max(1e-4, key.k - ka)));
      for (let i = 0; i < SIZE; i++) out[i] = a[i] + (key.p[i] - a[i]) * e;
      return out;
    }
    a = key.p; ka = key.k;
  }
  out.set(a);
  return out;
}

/* ---------------------------------------------------------------- the rig */
const CLAWS = [['R', R, -1], ['L', L, 1]];
const FEET = ['L_1', 'R_2', 'L_3', 'R_4', 'R_1', 'L_2', 'R_3', 'L_4']; // first four step together, then the other four

export function createBossMotion(model, { scene = null, onStep = null, still = false } = {}) {
  const bones = {}, rest = {};
  let skin = null;
  model.updateWorldMatrix(true, true);
  const toModel = new THREE.Matrix4();
  model.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) skin = o; });
  if (!bones.Body || !bones.ClawR_Upper || !skin) return null;
  const base = bones.Root.parent; // the rig's own space: metres, +Z ahead
  toModel.copy(base.matrixWorld).invert();
  for (const [name, bone] of Object.entries(bones)) {
    const m = new THREE.Matrix4().multiplyMatrices(toModel, bone.matrixWorld);
    const r = rest[name] = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), local: bone.quaternion.clone(), at: bone.position.clone() };
    m.decompose(r.pos, r.quat, new THREE.Vector3());
  }

  // Tip of each leg: the lowest skin that follows its lower bone
  const tips = {};
  {
    const g = skin.geometry, idx = g.attributes.skinIndex, w = g.attributes.skinWeight, p = g.attributes.position;
    const names = skin.skeleton.bones.map((b) => b.name);
    for (let i = 0; i < p.count; i++) {
      if (w.getX(i) < 0.6) continue;
      const n = names[idx.getX(i)];
      if (!n?.startsWith('Leg') || !n.endsWith('Lower')) continue;
      if (!tips[n] || p.getY(i) < tips[n].y) tips[n] = new THREE.Vector3().fromBufferAttribute(p, i);
    }
  }
  // Outermost points of each claw, in the space of the bone that carries them, and the shell as an ellipsoid the pincers stay out of
  const hull = { R: [], L: [] }, shell = { c: new THREE.Vector3(), r: new THREE.Vector3() };
  {
    const g = skin.geometry, idx = g.attributes.skinIndex, w = g.attributes.skinWeight, p = g.attributes.position, list = skin.skeleton.bones;
    const box = new THREE.Box3(), at = new THREE.Vector3(), seen = new Map();
    for (let i = 0; i < p.count; i++) {
      let k = 0;
      for (let n = 1; n < 4; n++) if (w.getComponent(i, n) > w.getComponent(i, k)) k = n;
      const j = idx.getComponent(i, k), name = list[j].name;
      at.fromBufferAttribute(p, i).applyMatrix4(skin.bindMatrix).applyMatrix4(skin.skeleton.boneInverses[j]);
      if (name === 'Body') box.expandByPoint(at);
      if (!name.startsWith('Claw')) continue;
      for (let n = 0; n < 26; n++) { // 26 directions, the furthest point in each
        const c = n < 13 ? n : n + 1, d = at.x * (c % 3 - 1) + at.y * (Math.floor(c / 3) % 3 - 1) + at.z * (Math.floor(c / 9) - 1), key = name + n, best = seen.get(key);
        if (!best || d > best.d) seen.set(key, { d, bone: list[j], at: at.clone(), side: name[4], fore: name.endsWith('Fore') });
      }
    }
    for (const point of seen.values()) hull[point.side].push(point);
    box.getCenter(shell.c); box.getSize(shell.r).multiplyScalar(0.5);
    // The spines stand clear of the shell itself: shrink until the pincers at rest are outside
    const inv = new THREE.Matrix4().copy(bones.Body.matrixWorld).invert();
    let least = 1;
    for (const point of [...hull.R, ...hull.L]) if (point.fore) least = Math.min(least, at.copy(point.at).applyMatrix4(point.bone.matrixWorld).applyMatrix4(inv).sub(shell.c).divide(shell.r).length());
    shell.r.multiplyScalar(Math.min(0.8, least * 0.96));
  }
  const legs = FEET.map((id, i) => {
    const up = `Leg${id}_Upper`, low = `Leg${id}_Lower`, H = rest[up].pos, K = rest[low].pos, T = tips[low] || new THREE.Vector3(K.x * 1.1, 0, K.z);
    return {
      up: bones[up], low: bones[low], rUp: rest[up], rLow: rest[low], group: i < 4 ? 0 : 1, front: id.endsWith('1') || id.endsWith('2'), first: id.endsWith('1'),
      side: Math.sign(H.x), home: T.clone(), hip: H.clone(), a: H.distanceTo(K), b: K.distanceTo(T),
      frameUp: frame(new THREE.Vector3().subVectors(K, H), new THREE.Vector3().subVectors(T, H)).invert(),
      frameLow: frame(new THREE.Vector3().subVectors(T, K), new THREE.Vector3().subVectors(T, H)).invert(),
      foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, phase: i
    };
  });
  /** Orientation of a bone that runs along `dir`, with the leg's plane as the second axis. */
  function frame(dir, reach) {
    const y = dir.clone().normalize();
    const x = new THREE.Vector3().crossVectors(reach, UP).normalize();
    if (x.lengthSq() < 0.5) x.set(1, 0, 0);
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    x.crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  const cur = pose(), goal = pose(), start = pose(), slip = new Float32Array(SIZE), neutral = pose();
  const flinch = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 };
  const q = new THREE.Quaternion(), qBody = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const v = new THREE.Vector3(), hip = new THREE.Vector3(), knee = new THREE.Vector3(), foot = new THREE.Vector3(), reach = new THREE.Vector3(), pole = new THREE.Vector3(), bodyAt = new THREE.Vector3();
  const knee4 = new THREE.Matrix4();
  let key = '', slipLeft = 0, clock = 0, holdClock = 0, turn = 0, lastYaw = null, bob = 0, placed = false, stepping = -1, speed = 0, lastX = 0, lastZ = 0;
  const tail = scene ? createChain(scene) : null;

  const turnBone = (name, delta, parentQuat, bone) => { // delta is given in the boss's axes
    q.copy(parentQuat).invert().multiply(delta).multiply(parentQuat).multiply(rest[name].local);
    bone.quaternion.copy(q);
  };

  function setKey(next, startPose) {
    if (next === key) return;
    key = next;
    holdClock = 0;
    start.set(startPose);
  }

  /**
   * One frame. `s`: {state, move, k (0–1 inside the state), x, y, z, yaw, floating}.
   * `k` comes from the fight's own timer, so a blow lands on exactly the frame that hurts.
   */
  function update(dt, s) {
    clock += dt;
    const moves = BOSS_TRACKS[s.move];
    const phase = s.state === 'windup' || s.state === 'strike' || s.state === 'recover' ? s.state : null;
    const id = phase && moves ? `${s.move}:${phase}:${s.count || 0}` : s.state;
    if (id !== key) {
      // Whole turns are dropped, so a spin never has to unwind
      cur[SPIN] -= Math.round(cur[SPIN] / TAU) * TAU;
      const from = phase === 'strike' ? moves?.windup.at(-1).p : phase === 'recover' ? moves?.strike.at(-1).p : cur;
      setKey(id, from || cur);
      if (phase === 'recover') start[SPIN] = moves.strike.at(-1).p[SPIN];
      if (from && from !== cur) { for (let i = 0; i < SIZE; i++) slip[i] = cur[i] - from[i]; slip[SPIN] -= Math.round(slip[SPIN] / TAU) * TAU; slipLeft = 1; }
      else slipLeft = 0;
    }
    holdClock += dt;
    if (phase && moves) sampleKeys(moves[phase], s.k, start, goal);
    else {
      const h = HOLD[s.state] || HOLD.stalk;
      if (h.loop) {
        const t = holdClock / h.loop;
        sampleKeys(h.keys, t < 1 ? t : t % 1, t < 1 ? start : h.keys.at(-1).p, goal);
      } else if (s.state === 'flood_cast' || s.state === 'dead') sampleKeys(h.keys, s.k, start, goal);
      else sampleKeys(h.keys, clamp01(holdClock / 0.45), start, goal);
    }
    slipLeft = Math.max(0, slipLeft - dt / 0.14);
    const e2 = smooth(slipLeft);
    for (let i = 0; i < SIZE; i++) cur[i] = goal[i] + slip[i] * e2;

    // Weight: breath, the hit it just took, the turn it is making
    const yaw = s.yaw;
    if (lastYaw === null) { lastYaw = yaw; lastX = s.x; lastZ = s.z; }
    const dYaw = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
    lastYaw = yaw;
    const inv = dt > 1e-5 ? 1 / dt : 0;
    const vx = (s.x - lastX) * inv, vz = (s.z - lastZ) * inv;
    lastX = s.x; lastZ = s.z;
    const ease = 1 - Math.exp(-dt * 8);
    turn += (THREE.MathUtils.clamp(dYaw * inv, -3, 3) - turn) * ease;
    speed += (Math.min(12, Math.hypot(vx, vz)) - speed) * ease;
    for (let left = dt; left > 1e-6; left -= 1 / 120) { // stiff spring in small steps
      const h = Math.min(left, 1 / 120);
      for (const [p, w] of [['x', 'vx'], ['z', 'vz'], ['y', 'vy']]) { flinch[w] += (-150 * flinch[p] - 13 * flinch[w]) * h; flinch[p] += flinch[w] * h; }
    }
    bob *= Math.exp(-dt * 7);
    const quiet = s.state === 'stalk' ? 1 : 0.35;
    const breath = Math.sin(clock * 2.1) * 0.055 * quiet, shake = still ? 0 : cur[SHAKE] * 0.045;
    const jx = Math.sin(clock * 61) * shake, jz = Math.cos(clock * 53) * shake, jr = Math.sin(clock * 47) * shake * 0.5;

    bodyAt.set(cur[0] + flinch.x + jx, cur[1] + breath - bob + flinch.y, cur[2] + flinch.z + jz).add(rest.Body.pos);
    e.set(cur[3] + flinch.z * 0.35 + Math.min(0.12, speed * 0.012) * quiet, cur[4] + Math.sin(clock * 0.9) * 0.03 * quiet, cur[5] - flinch.x * 0.3 - turn * 0.05 + jr);
    qBody.setFromEuler(e);
    bones.Body.position.copy(bodyAt);
    bones.Body.quaternion.copy(qBody).multiply(rest.Body.local);
    base.rotation.y = cur[SPIN];

    for (const [n, at, side] of CLAWS) {
      const idle = Math.sin(clock * 1.7 + at) * 0.06 * quiet, snap = Math.max(0, Math.sin(clock * 0.8 + at * 2)) ** 12 * 0.22 * quiet;
      e.set(cur[at] + idle - speed * 0.012 * quiet, side * (cur[at + 1] + idle * 0.5), side * cur[at + 2]);
      qa.setFromEuler(e);
      turnBone(`Claw${n}_Upper`, qa, rest.Body.quat, bones[`Claw${n}_Upper`]);
      e.set(cur[at + 3] + Math.sin(clock * 1.7 + at - 0.9) * 0.07 * quiet - snap, side * (cur[at + 4] - snap), side * cur[at + 5]);
      qb.setFromEuler(e);
      turnBone(`Claw${n}_Fore`, qb, rest[`Claw${n}_Upper`].quat, bones[`Claw${n}_Fore`]);
    }

    base.updateWorldMatrix(true, false);
    bones.Body.updateWorldMatrix(false, true);
    const digs = (s.state === 'claw_stuck' || /^(slam|wave_wall|pillar)/.test(s.move || '')) && s.state !== 'windup' && s.state !== 'stalk';
    for (const [n] of CLAWS) clearClaw(n, s.floating || s.move === 'dive_burst' && phase === 'windup' ? -Infinity : s.y > 0.8 ? 0 : digs ? -0.16 : 0.03);
    moveLegs(dt, s, yaw + cur[SPIN], vx, vz, phase === 'strike' && Math.abs(goal[SPIN]) > 0.01);
    tail?.update(dt, model, base, bones.Body, s);
  }

  /** Turns a claw at the shoulder until it lies clear of the ground and of the shell. */
  function clearClaw(n, floor) {
    const upper = bones[`Claw${n}_Upper`];
    for (let pass = 0; pass < 12; pass++) {
      upper.getWorldPosition(hip);
      let most = 0.012, deep = 0;
      for (const point of hull[n]) {
        foot.copy(point.at).applyMatrix4(point.bone.matrixWorld);
        const lever = Math.max(0.6, foot.distanceTo(hip)), low = floor - foot.y;
        if (low / lever > most) { most = low / lever; deep = low; reach.copy(foot); pole.set(0, 1, 0); }
        if (!point.fore || pass > 8) continue;
        v.copy(foot).applyMatrix4(knee4.copy(bones.Body.matrixWorld).invert()).sub(shell.c);
        const f = v.clone().divide(shell.r).length();
        if (f >= 1) continue;
        const into = v.length() * (1 / Math.max(0.2, f) - 1);
        if (into / lever > most) { most = into / lever; deep = into; reach.copy(foot); pole.copy(v).divide(shell.r).divide(shell.r).transformDirection(bones.Body.matrixWorld); }
      }
      if (!deep) return;
      v.subVectors(reach, hip).normalize();
      knee.crossVectors(v, pole);
      if (knee.lengthSq() < 1e-5) return;
      qa.setFromAxisAngle(knee.normalize(), Math.min(0.45, Math.asin(Math.min(1, most)) * 1.05));
      upper.parent.getWorldQuaternion(qb);
      upper.quaternion.premultiply(q.copy(qb).invert().multiply(qa).multiply(qb));
      upper.updateWorldMatrix(false, true);
    }
  }

  function moveLegs(dt, s, heading, vx, vz, spinning) {
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const tuck = cur[LEG + 2], splay = cur[LEG + 3], loose = s.floating || tuck > 0.3 || spinning;
    const want = (leg, out, lead) => {
      const w = 1 - tuck * 0.38 + splay * 0.12, x = leg.home.x * w, z = leg.home.z * (1 - tuck * 0.2) + 0.55 * (1 - w);
      return out.set(s.x + x * cos + z * sin + vx * lead, 0, s.z - x * sin + z * cos + vz * lead);
    };
    if (!placed) { placed = true; for (const leg of legs) want(leg, leg.foot, 0); }

    if (loose) {
      const gain = 1 - Math.exp(-dt * (spinning ? 30 : 14));
      for (const leg of legs) {
        want(leg, v, 0);
        if (s.floating) { // swimming strokes, slower and wider than a walk
          const a = clock * (2.6 + speed * 0.35) + (leg.group ? Math.PI : 0) + leg.phase * 0.5;
          v.y = s.y + 0.25 + Math.max(0, Math.sin(a)) * 0.75;
          v.x += Math.sin(heading) * Math.cos(a) * 0.55; v.z += Math.cos(heading) * Math.cos(a) * 0.55;
        } else v.y = spinning ? Math.max(0, Math.sin(clock * 26 + (leg.group ? Math.PI : 0))) * 0.35 : tuck * 0.25;
        leg.foot.lerp(v, gain); leg.t = 1;
      }
      stepping = -1;
    } else {
      const moving = legs.some((l) => l.t < 1);
      if (!moving) {
        // The group that is further from where it should stand takes the next step
        const err = [0, 0];
        for (const leg of legs) { want(leg, v, 0); err[leg.group] = Math.max(err[leg.group], Math.hypot(v.x - leg.foot.x, v.z - leg.foot.z)); }
        const first = stepping === 0 ? 1 : 0, g = err[first] > 0.42 ? first : err[1 - first] > 0.42 ? 1 - first : -1;
        if (g >= 0) { stepping = g; for (const leg of legs) if (leg.group === g) { leg.from.copy(leg.foot); leg.t = 0; } }
      }
      const time = THREE.MathUtils.clamp(0.27 - speed * 0.014, 0.15, 0.27);
      let landed = null;
      for (const leg of legs) {
        if (leg.t < 1) {
          leg.t = Math.min(1, leg.t + dt / time);
          want(leg, leg.to, time * 0.7);
          const k = smooth(leg.t);
          leg.foot.lerpVectors(leg.from, leg.to, k);
          leg.foot.y = leg.from.y * (1 - k) + Math.sin(k * Math.PI) * (0.42 + speed * 0.03);
          if (leg.t >= 1) { leg.foot.y = 0; landed = leg; }
        } else leg.foot.y *= Math.exp(-dt * 20);
      }
      if (landed) { bob = Math.min(0.16, bob + 0.05 + speed * 0.008); onStep?.(landed.foot.x, landed.foot.z, speed); }
    }

    for (const leg of legs) {
      // World foot back into the rig, plus the lift a stomp asks for
      const dx = leg.foot.x - s.x, dz = leg.foot.z - s.z;
      foot.set(dx * cos - dz * sin, leg.foot.y - s.y, dx * sin + dz * cos);
      const lift = leg.front ? cur[LEG + leg.group] * (leg.first ? 1 : 0.7) : 0;
      if (lift) { foot.y += lift * 1.5; foot.z += lift * 0.55; }
      hip.copy(leg.hip).sub(rest.Body.pos).applyQuaternion(qBody).add(bodyAt);
      reach.subVectors(foot, hip);
      const max = (leg.a + leg.b) * 0.995, len = THREE.MathUtils.clamp(reach.length(), Math.abs(leg.a - leg.b) * 1.05 + 0.05, max);
      reach.setLength(len);
      foot.copy(hip).add(reach);
      const along = (leg.a * leg.a + len * len - leg.b * leg.b) / (2 * len), up = Math.sqrt(Math.max(0, leg.a * leg.a - along * along));
      pole.set(leg.side * 0.55, 1, 0);
      v.copy(reach).normalize();
      pole.addScaledVector(v, -pole.dot(v)).normalize();
      knee.copy(hip).addScaledVector(v, along).addScaledVector(pole, up);
      const qUp = frame(new THREE.Vector3().subVectors(knee, hip), reach).multiply(leg.frameUp).multiply(leg.rUp.quat);
      const qLow = frame(new THREE.Vector3().subVectors(foot, knee), reach).multiply(leg.frameLow).multiply(leg.rLow.quat);
      leg.up.quaternion.copy(q.copy(bones.Body.quaternion).invert().multiply(qUp));
      leg.low.quaternion.copy(q.copy(qUp).invert().multiply(qLow));
    }
  }

  return {
    update,
    /** A blow from (x, z) in the world; `power` about 1 for a normal hit, 3 for a finisher. */
    hit(x, z, power = 1) {
      const dx = lastX - x, dz = lastZ - z, len = Math.hypot(dx, dz) || 1, c = Math.cos(lastYaw || 0), n = Math.sin(lastYaw || 0), f = Math.min(3, power) * 1.5;
      flinch.vx += ((dx * c - dz * n) / len) * f; flinch.vz += ((dx * n + dz * c) / len) * f; flinch.vy -= f * 0.35;
    },
    /** Straight to a pose with the feet under it, for a new fight. */
    reset() { key = ''; cur.set(neutral); slip.fill(0); slipLeft = 0; placed = false; lastYaw = null; turn = speed = bob = 0; Object.keys(flinch).forEach((k) => { flinch[k] = 0; }); tail?.reset(); },
    get feet() { return legs.map((l) => l.foot); },
    show(on) { tail?.show(on); },
    dispose() { tail?.dispose(); }
  };
}
const UP = new THREE.Vector3(0, 1, 0);

/* ---------------------------------------------------------------- the torn sluice chain */
function createChain(scene, { links = 16, gap = 0.44 } = {}) {
  const geo = new THREE.TorusGeometry(0.21, 0.062, 7, 14);
  geo.scale(0.72, 1.3, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a6a3c, roughness: 0.52, metalness: 0.88, emissive: 0x1c2a22, emissiveIntensity: 0.3 });
  const mesh = new THREE.InstancedMesh(geo, mat, links);
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.name = 'crassus_chain';
  scene.add(mesh);
  const at = Array.from({ length: links + 1 }, () => new THREE.Vector3()), was = at.map((p) => p.clone());
  const anchor = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3(), quat = new THREE.Quaternion(), twist = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  let fresh = true;
  return {
    update(dt, model, base, body, s) {
      if (!mesh.visible) return;
      base.updateWorldMatrix(true, false);
      body.updateMatrix();
      anchor.set(0.5, 1.35, -1.9).applyMatrix4(body.matrix).applyMatrix4(base.matrixWorld);
      if (fresh) { fresh = false; at.forEach((p, i) => { p.set(anchor.x - Math.sin(s.yaw) * i * gap * 0.8, Math.max(0.15, anchor.y - i * gap * 0.6), anchor.z - Math.cos(s.yaw) * i * gap * 0.8); was[i].copy(p); }); }
      const steps = Math.min(4, Math.max(1, Math.ceil(dt * 120))), h = dt / steps, floor = 0.12;
      for (let n = 0; n < steps && h > 0; n++) {
        for (let i = 1; i <= links; i++) {
          const p = at[i], o = was[i], keep = p.y <= floor + 0.02 ? 0.9 : 0.985;
          d.subVectors(p, o).multiplyScalar(keep);
          o.copy(p);
          p.add(d); p.y -= 22 * h * h;
          if (p.y < floor) p.y = floor;
        }
        at[0].copy(anchor); was[0].copy(anchor);
        for (let r = 0; r < 5; r++) for (let i = 1; i <= links; i++) {
          d.subVectors(at[i], at[i - 1]);
          const len = d.length() || 1e-3, off = (len - gap) / len;
          if (i === 1) at[i].addScaledVector(d, -off);
          else { at[i].addScaledVector(d, -off * 0.5); at[i - 1].addScaledVector(d, off * 0.5); }
        }
      }
      for (let i = 0; i < links; i++) {
        d.subVectors(at[i + 1], at[i]); mid.addVectors(at[i], at[i + 1]).multiplyScalar(0.5);
        quat.setFromUnitVectors(UP, d.lengthSq() > 1e-6 ? d.normalize() : UP).multiply(twist.setFromAxisAngle(UP, (i % 2) * Math.PI / 2));
        mesh.setMatrixAt(i, m.compose(mid, quat, one));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    reset() { fresh = true; },
    show(on) { mesh.visible = on; fresh ||= on; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); mesh.dispose(); }
  };
}
