// ai_assisted: true · human_reviewed: false
// Her own way with the longsword: two stances and the six cuts the sword moves are built from.
// Every clip keeps the name, the length and the legs of the shared one, so timing, damage and footwork stay as they are;
// only trunk, arms and head are posed anew. Walking, running, dodging and everything else is the shared library untouched.
// Keys are written in her own axes, metres: x to her left, y up, z ahead.
import { AnimationClip, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';

const V = (a) => new Vector3().fromArray(a), POSED = ['Spine', 'Chest', 'Neck', 'Head', 'ArmR', 'ForearmR', 'TwistR', 'HandR', 'ArmL', 'ForearmL', 'HandL'];
const SHEATH = [0.235, 1.0, 0.1]; // the free hand lives by the mouth of the scabbard

/* u: 0–1 of the clip · grip: where the fist closes · blade: where the point looks · turn: chest to her left · bow: forward · off: the free wrist */
const key = (u, grip, blade, turn = 0, bow = 0, off = SHEATH) => ({ u, grip, blade, turn, bow, off });
const GUARD = [[-0.25, 1.02, 0.34], [0.1, 0.42, 0.9]], LOW = [[0.18, 0.98, 0.22], [0.86, -0.2, 0.3]];
export const CUTS = {
  // high right to low left
  Slash1: [key(0, ...GUARD, 0.12), key(0.2, [-0.36, 1.36, 0.14], [-0.3, 0.95, -0.05], -0.25, -0.04, [0.2, 1.2, 0.3]), key(0.33, [-0.36, 1.5, -0.02], [-0.34, 0.72, -0.6], -0.42, -0.08, [0.16, 1.24, 0.36]),
    key(0.43, [-0.32, 1.44, 0.26], [-0.34, 0.85, 0.42], -0.12, 0.02, [0.22, 1.16, 0.26]), key(0.52, [-0.04, 1.2, 0.48], [0.14, 0.16, 0.98], 0.2, 0.12, [0.3, 1.04, 0.06]), key(0.61, [0.16, 1.01, 0.31], [0.84, -0.34, 0.42], 0.4, 0.14, [0.33, 1.0, -0.08]),
    key(0.74, [0.2, 0.97, 0.22], [0.9, -0.3, -0.12], 0.44, 0.1, [0.34, 1.0, -0.1]), key(1, ...LOW, 0.3, 0.05)],
  // back across, left to right, rising a little
  Slash2: [key(0, ...LOW, 0.3, 0.05), key(0.2, [0.27, 1.02, 0.24], [0.86, 0.18, -0.2], 0.42, 0.04), key(0.33, [0.27, 1.12, 0.2], [0.72, 0.34, -0.6], 0.5, 0.02, [0.3, 0.98, 0.0]),
    key(0.43, [0.16, 1.14, 0.42], [0.82, 0.2, 0.5], 0.28, 0.05, [0.3, 1.02, 0.02]), key(0.52, [-0.1, 1.19, 0.47], [0.0, 0.14, 1], 0, 0.08, [0.3, 1.1, 0.06]), key(0.61, [-0.42, 1.24, 0.32], [-0.86, 0.2, 0.42], -0.3, 0.04, [0.34, 1.16, 0.1]),
    key(0.74, [-0.48, 1.26, 0.12], [-0.86, 0.34, -0.3], -0.38, 0, [0.34, 1.16, 0.14]), key(1, ...GUARD, 0.1)],
  // the steep one: from over the shoulder through to the left knee
  SkillSlant: [key(0, ...GUARD, 0.1), key(0.2, [-0.3, 1.5, 0.12], [-0.2, 0.98, -0.1], -0.3, -0.06, [0.2, 1.26, 0.3]), key(0.33, [-0.3, 1.6, 0.02], [-0.1, 0.5, -0.86], -0.46, -0.12, [0.14, 1.3, 0.36]),
    key(0.43, [-0.26, 1.56, 0.26], [-0.2, 0.9, 0.38], -0.1, 0.03, [0.22, 1.18, 0.24]), key(0.52, [-0.04, 1.2, 0.5], [0.1, 0.04, 1], 0.2, 0.16, [0.3, 1.04, 0.02]), key(0.61, [0.1, 0.96, 0.33], [0.62, -0.56, 0.56], 0.42, 0.22, [0.34, 1.02, -0.1]),
    key(0.74, [0.15, 0.94, 0.26], [0.82, -0.5, 0.2], 0.46, 0.2, [0.34, 1.02, -0.12]), key(1, ...LOW, 0.3, 0.06)],
  // flat and wide, the whole body behind it
  SkillHorizontal: [key(0, ...LOW, 0.2), key(0.2, [-0.36, 1.1, 0.16], [-0.8, 0.3, 0.3], -0.4, 0.02, [0.18, 1.14, 0.32]), key(0.33, [-0.44, 1.18, 0.0], [-0.72, 0.2, -0.66], -0.6, 0, [0.12, 1.2, 0.36]),
    key(0.43, [-0.4, 1.18, 0.3], [-0.86, 0.12, 0.45], -0.24, 0.05, [0.2, 1.14, 0.28]), key(0.52, [-0.04, 1.18, 0.5], [0.06, 0.04, 1], 0.2, 0.1, [0.32, 1.1, 0.04]), key(0.61, [0.26, 1.14, 0.36], [0.92, 0.04, 0.38], 0.5, 0.08, [0.4, 1.12, -0.1]),
    key(0.74, [0.3, 1.12, 0.24], [0.9, 0.1, -0.36], 0.56, 0.05, [0.4, 1.12, -0.12]), key(1, ...LOW, 0.3, 0.05)],
  // straight down
  SkillVertical: [key(0, ...GUARD, 0.1), key(0.2, [-0.2, 1.56, 0.16], [-0.05, 1, 0], -0.12, -0.08, [0.3, 1.3, 0.24]), key(0.33, [-0.14, 1.66, 0.06], [0.04, 0.42, -0.9], -0.16, -0.16, [0.36, 1.34, 0.2]),
    key(0.43, [-0.13, 1.6, 0.28], [0, 0.92, 0.4], -0.04, 0.02, [0.36, 1.2, 0.14]), key(0.52, [-0.07, 1.22, 0.52], [0, 0.02, 1], 0.08, 0.2, [0.36, 1.06, 0.0]), key(0.61, [-0.04, 0.96, 0.39], [0.04, -0.5, 0.86], 0.14, 0.3, [0.36, 1.02, -0.12]),
    key(0.74, [-0.04, 0.94, 0.36], [0.05, -0.5, 0.86], 0.14, 0.28, [0.36, 1.02, -0.14]), key(1, ...GUARD, 0.1)],
  // the point goes first, the shoulder follows
  SkillThrust: [key(0, ...GUARD, 0.1), key(0.2, [-0.34, 1.14, 0.08], [0.1, 0.05, 1], -0.4, -0.02, [0.12, 1.2, 0.36]), key(0.33, [-0.34, 1.18, -0.02], [0.14, 0.02, 1], -0.56, -0.02, [0.08, 1.22, 0.4]),
    key(0.45, [-0.22, 1.22, 0.3], [0.08, 0.02, 1], -0.1, 0.06, [0.2, 1.12, 0.2]), key(0.54, [-0.06, 1.25, 0.53], [0.02, 0.02, 1], 0.36, 0.14, [0.36, 1.1, -0.1]), key(0.66, [-0.06, 1.25, 0.53], [0.02, 0.03, 1], 0.38, 0.14, [0.36, 1.1, -0.12]), key(1, ...GUARD, 0.1)]
};
/* The stances breathe: `rise` is how far chest and sword lift with each breath, `breaths` how many fit one loop */
export const STANCES = {
  CombatIdle: { ...key(0, ...GUARD, 0.14, 0.05), rise: 0.008, breaths: 1 },
  Idle: { ...key(0, [-0.27, 0.84, 0.1], [-0.16, -0.86, 0.5], -0.05, -0.01), rise: 0.006, breaths: 1 }
};

const NAMES = ['grip', 'blade', 'off'];
/** Smooth path through the keys: no corner at any of them, no overshoot at the two ends. */
export function poseAt(keys, u, out = {}) {
  let i = 0; while (i + 2 < keys.length && u > keys[i + 1].u) i++;
  const a = keys[i], b = keys[i + 1], h = b.u - a.u, t = Math.min(1, Math.max(0, (u - a.u) / h)), p = keys[i - 1] || a, n = keys[i + 2] || b;
  const go = (A, B, P, N) => { const m0 = i ? (B - P) / (b.u - p.u) * h : 0, m1 = n === b ? 0 : (N - A) / (n.u - a.u) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * A + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * B + (t3 - t2) * m1; };
  for (const k of NAMES) out[k] = [0, 1, 2].map((j) => go(a[k][j], b[k][j], p[k][j], n[k][j]));
  for (const k of ['turn', 'bow']) out[k] = go(a[k], b[k], p[k], n[k]);
  return out;
}

/** `clips`: the fitted library; `rig`: her bone list with `palm`. Returns the library with her own clips put in. */
export function withYorinClips(clips, rig, rate = 60) {
  const flat = (n) => n.replace(/\./g, ''), names = rig.bones.map((b) => flat(b.name)), at = Object.fromEntries(names.map((n, i) => [n, i])), parent = rig.bones.map((b) => (b.parent ? at[flat(b.parent)] : -1));
  const local = rig.bones.map((b) => ({ p: V(b.t), q: new Quaternion().fromArray(b.r) })), world = rig.bones.map(() => ({ p: new Vector3(), q: new Quaternion() }));
  const bind = rig.bones.map((b) => { const p = new Vector3(), q = new Quaternion(); new Matrix4().fromArray(b.ibm).invert().decompose(p, q, new Vector3()); return { p, q }; });
  const stance = clips.find((c) => c.name === 'CombatIdle'), palmQ = new Quaternion().fromArray(rig.palm.turn), palmP = V(rig.palm.at), unpalm = palmQ.clone().invert();
  const put = (i) => { const w = world[i], l = local[i], up = parent[i]; if (up < 0) { w.p.copy(l.p); w.q.copy(l.q); return; } w.q.multiplyQuaternions(world[up].q, l.q); w.p.copy(l.p).applyQuaternion(world[up].q).add(world[up].p); };
  const set = (n, q) => { const i = at[n]; local[i].q.copy(world[parent[i]].q).invert().multiply(q).normalize(); put(i); };
  const q = new Quaternion(), q2 = new Quaternion(), a = new Vector3(), b = new Vector3(), c = new Vector3(), pole = new Vector3(), UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0);
  const lengths = ['L', 'R'].map((s) => [bind[at['Arm' + s]].p.distanceTo(bind[at['Forearm' + s]].p), bind[at['Forearm' + s]].p.distanceTo(bind[at['Hand' + s]].p)]);

  /** Bends one arm so its wrist reaches `to`; the elbow goes towards `hint`. */
  function arm(s, to, hint) {
    const [u, f] = lengths[s === 'L' ? 0 : 1], S = world[at['Arm' + s]].p; put(at['Arm' + s]);
    a.subVectors(to, S); const d = Math.min(a.length(), (u + f) * 0.985); a.normalize(); const x = (u * u + d * d - f * f) / (2 * d);
    pole.copy(hint).addScaledVector(a, -hint.dot(a)).normalize(); b.copy(S).addScaledVector(a, x).addScaledVector(pole, Math.sqrt(Math.max(0, u * u - x * x)));
    const wrist = c.copy(S).addScaledVector(a, d);
    for (const [n, tip, goal] of [['Arm' + s, 'Forearm' + s, b.clone()], ['Forearm' + s, 'Hand' + s, wrist.clone()]]) {
      put(at[n]); put(at[tip]); a.subVectors(world[at[tip]].p, world[at[n]].p).normalize(); pole.subVectors(goal, world[at[n]].p).normalize();
      set(n, q.setFromUnitVectors(a, pole).multiply(world[at[n]].q)); put(at[tip]);
    }
  }
  const sample = (clip, t) => { for (const tr of clip.tracks) { const [n, k] = tr.name.split('.'), i = at[n]; if (i === undefined) continue; const v = tr.createInterpolant(new Float32Array(tr.getValueSize())).evaluate(t); if (k === 'position') local[i].p.fromArray(v); else local[i].q.fromArray(v); } };
  const back = names.map((_, i) => ({ p: local[i].p.clone(), q: local[i].q.clone() }));

  function solve(pose, lift) {
    for (const i of names.keys()) if (!POSED.includes(names[i])) put(i); else { local[i].q.copy(back[i].q); put(i); }
    const face = new Quaternion(), yaw = (k) => q.setFromAxisAngle(UP, pose.turn * k).multiply(q2.setFromAxisAngle(RIGHT, pose.bow * k)).clone();
    // trunk, square to the way she faces, whatever the hips do
    set('Spine', yaw(0.5).multiply(bind[at.Spine].q)); for (const n of ['Chest']) set(n, yaw(1).multiply(bind[at[n]].q)); set('Neck', yaw(0.45).multiply(bind[at.Neck].q)); set('Head', yaw(0.12).multiply(bind[at.Head].q)); void face;
    for (const n of ['ClavicleR', 'ClavicleL', 'ArmR', 'ArmL']) put(at[n]);
    // the sword: the hand turns about the grip to where the wrist bends least
    const blade = V(pose.blade).normalize(), grip = V(pose.grip); grip.y += lift; const sh = world[at.ArmR].p.clone(), line = grip.clone().sub(sh).normalize();
    const turn = new Quaternion().setFromUnitVectors(UP, blade).multiply(unpalm), fist = new Vector3(0, 1, 0).applyQuaternion(turn), w1 = fist.clone().addScaledVector(blade, -fist.dot(blade)), w2 = line.clone().addScaledVector(blade, -line.dot(blade));
    if (w1.lengthSq() > 1e-6 && w2.lengthSq() > 1e-6) turn.premultiply(q.setFromAxisAngle(blade, Math.atan2(b.crossVectors(w1, w2).dot(blade), w1.dot(w2))));
    const wrist = grip.clone().sub(palmP.clone().applyQuaternion(turn));
    arm('R', wrist, new Vector3(-0.55, -0.8, -0.25)); set('HandR', turn);
    // the forearm takes half of the turn of the wrist
    const h = local[at.HandR].q, t = new Quaternion(0, h.y, 0, h.w); if (t.lengthSq() > 1e-6) { t.normalize(); local[at.TwistR].q.copy(back[at.TwistR].q).multiply(new Quaternion().slerp(t, 0.5)); }
    const off = V(pose.off); off.y += lift * 0.6; arm('L', off, new Vector3(0.75, -0.5, -0.45)); local[at.HandL].q.copy(back[at.HandL].q);
  }

  return clips.map((clip) => {
    const keys = CUTS[clip.name], rest = STANCES[clip.name]; if (!keys && !rest) return clip;
    const base = keys ? stance : clip; if (!base) return clip;
    const n = Math.max(2, Math.round(clip.duration * (keys ? rate : 20)) + 1), times = Float32Array.from({ length: n }, (_, i) => clip.duration * i / (n - 1)), out = Object.fromEntries(POSED.map((k) => [k, new Float32Array(n * 4)])), pose = {}, was = {};
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1); sample(base, keys ? 0 : times[i]); const breath = rest ? Math.sin(u * Math.PI * 2 * rest.breaths) : 0;
      if (keys) poseAt(keys, u, pose); else Object.assign(pose, rest, { bow: rest.bow - breath * 0.012 });
      solve(pose, rest ? breath * rest.rise : 0);
      for (const k of POSED) { const v = local[at[k]].q; if (was[k] && was[k].dot(v) < 0) v.set(-v.x, -v.y, -v.z, -v.w); (was[k] ??= new Quaternion()).copy(v); v.toArray(out[k], i * 4); }
    }
    const mine = new Set(POSED.map((k) => `${k}.quaternion`)), kept = (keys ? base.tracks.map((t) => { const k = t.clone(), s = k.getValueSize(); k.times = new Float32Array([0]); k.values = t.createInterpolant(new Float32Array(s)).evaluate(0).slice(0, s); return k; }) : base.tracks).filter((t) => !mine.has(t.name));
    return new AnimationClip(clip.name, clip.duration, [...kept, ...POSED.map((k) => new QuaternionKeyframeTrack(`${k}.quaternion`, times, out[k]))]);
  });
}
